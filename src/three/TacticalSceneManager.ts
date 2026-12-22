import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { getSpawnZones } from '../game/mapGenerator';
import {
  ArenaBiome,
  CombatContractRuntime,
  CombatObjectiveRuntime,
  CombatUnit,
  GridCoord,
  MapSize,
  TileData,
  VisualEvent,
  WeatherType,
} from '../game/types';
import {
  buildBarrelMesh,
  buildCarMesh,
  buildCornerMesh,
  buildCrateMesh,
  buildFallenLogMesh,
  buildForestTreeMesh,
  buildHayBaleMesh,
  buildLavaPitMesh,
  buildMineCartMesh,
  buildMossyRockMesh,
  buildPitMesh,
  buildSacredBarrierMesh,
  buildMagicNullifyZoneMesh,
  buildStonePillarMesh,
  buildUnitTokenMesh,
  buildWallMesh,
} from './models';
import { createProceduralTextures, ProceduralTextures } from './textures';
import {
  buildSewerBridgeMesh,
  buildSewerCanalRimMesh,
  buildThematicPropMesh,
} from './thematicProps';
import {
  AnalyzedSpriteSheet,
  analyzeSpriteSheetUrl,
  CameraDir8,
  getCachedAnalyzedSheet,
  getCachedLoadedImage,
  resolveDirectionFromAngles,
  selectSpriteSheetFrame,
  SpriteAnimState,
  SpriteFrameBox,
} from '../game/spriteSheetAnalyzer';

export interface UnitBillboardSpriteSpec {
  bodyUrl: string | null;
  bodyMode: 'body' | 'monster';
  headUrl?: string | null;
  headAtlasRow?: number;
  headOffset?: { x: number; y: number; scale: number };
  headOffsetsByAnim?: Partial<
    Record<
      SpriteAnimState,
      Partial<Record<CameraDir8, { x: number; y: number; scale: number }>>
    >
  >;
}

export interface HighlightState {
  moveTiles: Set<string>;
  attackTiles: Set<string>;
  healTiles: Set<string>;
  blastTiles: Set<string>;
  hoveredTile: GridCoord | null;
  pathPreview: GridCoord[];
}

export interface ProjectedUnitPos {
  id: string;
  screenX: number;
  screenY: number;
}

export interface AimLineState {
  from: GridCoord;
  to: GridCoord;
  status: 'clear' | 'half' | 'blocked';
}

interface ActiveProjectile {
  mesh: THREE.Object3D;
  from: THREE.Vector3;
  to: THREE.Vector3;
  elapsed: number;
  duration: number;
  arcHeight: number;
  trailColor: number;
  trailAccum: number;
  style: 'arrow' | 'bullet' | 'dart' | 'radiant';
}

interface ActiveSlash {
  group: THREE.Group;
  elapsed: number;
  duration: number;
  startAngle: number;
  endAngle: number;
}

interface ActiveRing {
  mesh: THREE.Mesh;
  elapsed: number;
  duration: number;
  maxScale: number;
}

interface ActiveParticle {
  mesh: THREE.Mesh;
  vel: THREE.Vector3;
  elapsed: number;
  duration: number;
  gravity: number;
  initialScale?: number;
  endScale?: number;
  initialOpacity?: number;
  drag?: number;
}

interface UnitReaction {
  dirX: number;
  dirZ: number;
  sideX: number;
  sideZ: number;
  isHit: boolean;
  elapsed: number;
  duration: number;
}

interface AttackerLunge {
  dirX: number;
  dirZ: number;
  elapsed: number;
  duration: number;
}

interface CachedFlashMat {
  mat: THREE.MeshStandardMaterial;
  baseEmissive: THREE.Color;
  baseIntensity: number;
}

interface MoveAnimState {
  unitId: string;
  waypoints: THREE.Vector3[];
  currentSeg: number;
  segProgress: number;
  onStep?: () => void;
  onDone?: () => void;
}

interface DyingUnitAnim {
  mesh: THREE.Group;
  elapsed: number;
  duration: number;
  materials: Array<{ mat: THREE.Material; baseOpacity: number }>;
}

// Pre-allocated scratch helpers (Zero GC in render loop)
const _vec3A = new THREE.Vector3();
const _vec3B = new THREE.Vector3();
const _projVec = new THREE.Vector3();
const _ndcMouse = new THREE.Vector2();
const _raycaster = new THREE.Raycaster();
const _groundPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
const _hitPoint = new THREE.Vector3();
const _weatherDummy = new THREE.Object3D();

function detectSoftwareWebGL(): boolean {
  try {
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl2');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param));
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return false;
  }
}

function disposeObjectTree(root: THREE.Object3D): void {
  root.traverse((obj) => {
    if (obj instanceof THREE.Mesh || obj instanceof THREE.Line || obj instanceof THREE.Points) {
      obj.geometry.dispose();
      if (Array.isArray(obj.material)) {
        obj.material.forEach((m) => m.dispose());
      } else if (obj.material) {
        obj.material.dispose();
      }
    }
  });
}

export class TacticalSceneManager {
  private container: HTMLElement;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.OrthographicCamera;
  private textures: ProceduralTextures;
  private isSoftwareGl: boolean;
  private envRenderTarget: THREE.WebGLRenderTarget;
  private keyLight!: THREE.DirectionalLight;
  private hemiLight!: THREE.HemisphereLight;
  private rimLight!: THREE.DirectionalLight;

  private boardGroup = new THREE.Group();
  private obstacleGroup = new THREE.Group();
  private contractGroup = new THREE.Group();
  private highlightGroup = new THREE.Group();
  private unitsGroup = new THREE.Group();
  private vfxGroup = new THREE.Group();
  private intentOverlayGroup = new THREE.Group();

  private mapWidth = 9;
  private mapHeight = 9;
  private currentBiome: ArenaBiome = 'default';
  private unitMeshes = new Map<string, THREE.Group>();
  private unitFootprintMarkers = new Map<string, THREE.Group>();
  private obstacleMeshes = new Map<string, THREE.Object3D>();
  private tileMeshes = new Map<
    string,
    {
      mesh: THREE.Mesh;
      biome: ArenaBiome;
      variant: 0 | 1 | 2 | 3;
      scorchMark: boolean;
      isIce: boolean;
      isFire: boolean;
      isThrone: boolean;
      isTrail: boolean;
      isWaterCanal: boolean;
    }
  >();
  private tileElevations = new Map<string, number>();
  private tileMaterials = new Map<string, THREE.MeshStandardMaterial>();
  private tileGeo: THREE.BoxGeometry | null = null;
  private pathLine: THREE.Line | null = null;
  private aimLine: THREE.Line | null = null;
  private aimTargetRing: THREE.Mesh | null = null;
  private activeHalo: THREE.Group;
  private turnArrow: THREE.Group;
  private turnArrowTarget = new THREE.Vector3(0, 1.5, 0);
  private turnArrowActive = false;

  private projectiles: ActiveProjectile[] = [];
  private slashes: ActiveSlash[] = [];
  private rings: ActiveRing[] = [];
  private particles: ActiveParticle[] = [];
  private hitFlashTimers = new Map<string, { left: number; color: THREE.Color }>();
  private unitReactions = new Map<string, UnitReaction>();
  private attackerLunges = new Map<string, AttackerLunge>();
  private unitActionAnims = new Map<
    string,
    { state: 'attack' | 'skill'; elapsed: number; duration: number }
  >();
  private dyingUnits = new Map<string, DyingUnitAnim>();
  private moveAnim: MoveAnimState | null = null;
  private currentWeather: WeatherType = 'clear';
  private readonly WEATHER_COUNT = 320;
  private weatherFlakeGeo: THREE.IcosahedronGeometry;
  private weatherStreakGeo: THREE.CylinderGeometry;
  private weatherMesh: THREE.InstancedMesh;
  private weatherCoords: Float32Array;
  private weatherSeeds: Float32Array;

  // Isometric camera state with smooth damping
  private camTarget = new THREE.Vector3(0, 0, 0);
  private desiredCamTarget = new THREE.Vector3(0, 0, 0);
  private camYaw = Math.PI / 4; // 45 deg isometric
  private desiredCamYaw = Math.PI / 4;
  private camZoom = 1.0;
  private desiredCamZoom = 1.0;
  private camPitch = Math.atan(1 / Math.SQRT2); // Classic isometric ~35.264 deg
  private camDist = 26;
  private frustumBase = 11.5;
  private setupOrbit = true;
  private cameraFollowLocked = true;
  private shakeIntensity = 0;
  private timeScale: 0.5 | 1 | 2 | 4 = 1;
  private combatPaused = false;
  private simElapsed = 0;

  // Toggleable 2.5D Ragnarok-style Billboard Sprite Mode (falls back seamlessly to 3D when missing)
  private arenaRenderMode: 'billboard_25d' | 'models_3d' = 'billboard_25d';
  private spriteSmoothing: 'pixelated' | 'smooth' = 'pixelated';
  private spriteAnimSpeed = 1;
  private spriteResolver: ((unit: CombatUnit) => UnitBillboardSpriteSpec | null) | null = null;
  private spriteTextureLoader = new THREE.TextureLoader();
  private spriteTextureCache = new Map<string, THREE.Texture>();
  private lastActiveUnitId: string | undefined = undefined;

  // Input state
  private keysHeld = new Set<string>();
  private isPanning = false;
  private panMoved = false;
  private pointerDownPos = { x: 0, y: 0 };
  private lastPanPos = { x: 0, y: 0 };
  private lastHoverTile: GridCoord | null = null;
  private lastHoverCheck = 0;

  // Loop & callbacks
  private frameId = 0;
  private timer = new THREE.Timer();
  private disposed = false;
  private onTileHoverCb?: (coord: GridCoord | null) => void;
  private onTileClickCb?: (coord: GridCoord, clickedUnitId?: string | null) => void;
  private onProjectUnitsCb?: (positions: ProjectedUnitPos[]) => void;
  private trackedUnits: CombatUnit[] = [];
  private lastProjectedSnapshot = '';

  constructor(
    container: HTMLElement,
    callbacks: {
      onTileHover?: (coord: GridCoord | null) => void;
      onTileClick?: (coord: GridCoord, clickedUnitId?: string | null) => void;
      onProjectUnits?: (positions: ProjectedUnitPos[]) => void;
    },
  ) {
    this.container = container;
    this.onTileHoverCb = callbacks.onTileHover;
    this.onTileClickCb = callbacks.onTileClick;
    this.onProjectUnitsCb = callbacks.onProjectUnits;

    this.isSoftwareGl = detectSoftwareWebGL();

    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.12;
    this.renderer.setPixelRatio(
      this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2),
    );
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.timer.connect(document);
    this.renderer.setSize(container.clientWidth || 1280, container.clientHeight || 720);
    this.renderer.domElement.style.display = 'block';
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    const bgColor = new THREE.Color(0x0c0b0e);
    this.scene.background = bgColor;
    this.scene.fog = new THREE.FogExp2(0x0c0b0e, 0.016);

    const aspect = (container.clientWidth || 1280) / (container.clientHeight || 720);
    this.camera = new THREE.OrthographicCamera(
      (-this.frustumBase * aspect) / 2,
      (this.frustumBase * aspect) / 2,
      this.frustumBase / 2,
      -this.frustumBase / 2,
      0.1,
      120,
    );

    // Mandatory studio environment reflection (RoomEnvironment)
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.envRenderTarget = pmrem.fromScene(new RoomEnvironment(), 0.04);
    this.scene.environment = this.envRenderTarget.texture;
    pmrem.dispose();

    // 3-Point Warm/Cool Studio Lighting Rig
    const hemi = new THREE.HemisphereLight(0x93c5fd, 0x1e1b24, 0.72);
    this.hemiLight = hemi;
    this.scene.add(hemi);

    const keyLight = new THREE.DirectionalLight(0xfff3e0, 1.9);
    keyLight.position.set(12, 22, 10);
    keyLight.castShadow = !this.isSoftwareGl;
    keyLight.shadow.mapSize.width = 2048;
    keyLight.shadow.mapSize.height = 2048;
    keyLight.shadow.camera.near = 2;
    keyLight.shadow.camera.far = 55;
    keyLight.shadow.camera.left = -12;
    keyLight.shadow.camera.right = 12;
    keyLight.shadow.camera.top = 12;
    keyLight.shadow.camera.bottom = -12;
    keyLight.shadow.bias = -0.0005;
    keyLight.shadow.normalBias = 0.02;
    this.keyLight = keyLight;
    this.scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(0x60a5fa, 0.55);
    rimLight.position.set(-14, 12, -12);
    this.rimLight = rimLight;
    this.scene.add(rimLight);

    this.textures = createProceduralTextures(this.renderer);
    this.initTileMaterials();

    this.scene.add(this.boardGroup);
    this.scene.add(this.obstacleGroup);
    this.scene.add(this.contractGroup);
    this.scene.add(this.highlightGroup);
    this.scene.add(this.unitsGroup);
    this.scene.add(this.vfxGroup);
    this.scene.add(this.intentOverlayGroup);

    // Active Unit Floor Halo (Double-Ring Tactical Aura + Rotating Compass Ticks)
    this.activeHalo = new THREE.Group();
    const innerHaloMat = new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.94,
      depthWrite: false,
    });
    const innerHalo = new THREE.Mesh(new THREE.RingGeometry(0.415, 0.468, 36), innerHaloMat);
    innerHalo.rotation.x = -Math.PI / 2;
    innerHalo.name = 'active_halo_inner';
    this.activeHalo.add(innerHalo);

    const outerHaloMat = new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.42,
      depthWrite: false,
    });
    const outerHalo = new THREE.Mesh(new THREE.RingGeometry(0.49, 0.545, 36), outerHaloMat);
    outerHalo.rotation.x = -Math.PI / 2;
    outerHalo.name = 'active_halo_outer';
    this.activeHalo.add(outerHalo);

    const haloTicks = new THREE.Group();
    haloTicks.name = 'active_halo_ticks';
    const tickMat = new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.85,
      depthWrite: false,
    });
    for (let i = 0; i < 4; i++) {
      const a = (i * Math.PI) / 2;
      const tick = new THREE.Mesh(new THREE.PlaneGeometry(0.055, 0.055), tickMat);
      tick.rotation.x = -Math.PI / 2;
      tick.rotation.z = Math.PI / 4;
      tick.position.set(Math.cos(a) * 0.52, 0.002, Math.sin(a) * 0.52);
      haloTicks.add(tick);
    }
    this.activeHalo.add(haloTicks);
    this.activeHalo.position.y = 0.03;
    this.activeHalo.visible = false;
    this.scene.add(this.activeHalo);

    // Floating 3D Turn Indicator Arrow ("seta") above active token
    this.turnArrow = new THREE.Group();
    const arrowMat = new THREE.MeshStandardMaterial({
      color: 0x38bdf8,
      emissive: 0x0284c7,
      emissiveIntensity: 0.95,
      roughness: 0.25,
      metalness: 0.3,
    });
    const arrowCone = new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.24, 4), arrowMat);
    arrowCone.rotation.x = Math.PI; // point downward
    arrowCone.name = 'turn_arrow_cone';
    this.turnArrow.add(arrowCone);
    const arrowStem = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, 0.14, 8), arrowMat);
    arrowStem.position.y = 0.15;
    this.turnArrow.add(arrowStem);
    this.turnArrow.visible = false;
    this.scene.add(this.turnArrow);

    // Pooled Volumetric 3D Weather Particles via InstancedMesh (Zero per-frame GC)
    this.weatherCoords = new Float32Array(this.WEATHER_COUNT * 3);
    this.weatherSeeds = new Float32Array(this.WEATHER_COUNT);
    for (let i = 0; i < this.WEATHER_COUNT; i++) {
      this.weatherCoords[i * 3] = (Math.random() - 0.5) * 19;
      this.weatherCoords[i * 3 + 1] = 0.2 + Math.random() * 8.5;
      this.weatherCoords[i * 3 + 2] = (Math.random() - 0.5) * 19;
      this.weatherSeeds[i] = Math.random();
    }
    this.weatherFlakeGeo = new THREE.IcosahedronGeometry(0.085, 0);
    this.weatherStreakGeo = new THREE.CylinderGeometry(0.024, 0.032, 0.66, 5);
    const weatherMat = new THREE.MeshBasicMaterial({
      color: 0xf0f9ff,
      transparent: true,
      opacity: 0.9,
      depthWrite: false,
    });
    this.weatherMesh = new THREE.InstancedMesh(
      this.weatherFlakeGeo,
      weatherMat,
      this.WEATHER_COUNT,
    );
    this.weatherMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.weatherMesh.frustumCulled = false;
    this.weatherMesh.visible = false;
    this.scene.add(this.weatherMesh);

    this.updateCameraTransform(0);

    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }

    this.bindEvents();
    this.startLoop();
  }

  private getTileTopY(gx: number, gz: number): number {
    return (this.tileElevations.get(`${gx},${gz}`) ?? 0) * 0.22;
  }

  private gridToWorld(gx: number, gz: number, out = new THREE.Vector3()): THREE.Vector3 {
    const halfX = (this.mapWidth - 1) / 2;
    const halfZ = (this.mapHeight - 1) / 2;
    return out.set(gx - halfX, this.getTileTopY(gx, gz), gz - halfZ);
  }

  private footprintAnchorToWorld(
    gx: number,
    gz: number,
    footprintSize = 1,
    out = new THREE.Vector3(),
  ): THREE.Vector3 {
    const s = footprintSize === 3 ? 3 : footprintSize === 2 ? 2 : 1;
    const halfX = (this.mapWidth - 1) / 2;
    const halfZ = (this.mapHeight - 1) / 2;
    const offset = (s - 1) * 0.5;
    const sampleX = Math.round(gx);
    const sampleZ = Math.round(gz);
    let maxY = this.getTileTopY(sampleX, sampleZ);
    if (s > 1) {
      for (let dz = 0; dz < s; dz++) {
        for (let dx = 0; dx < s; dx++) {
          const ty = this.getTileTopY(sampleX + dx, sampleZ + dz);
          if (ty > maxY) maxY = ty;
        }
      }
    }
    return out.set(gx + offset - halfX, maxY, gz + offset - halfZ);
  }

  private buildFootprintMarker(footprintSize: 2 | 3, isBoss: boolean): THREE.Group {
    const group = new THREE.Group();
    const span = footprintSize - 0.08;
    const thickness = footprintSize === 3 ? 0.09 : 0.075;
    const edgeColor = isBoss || footprintSize === 3 ? 0xf59e0b : 0xf43f5e;

    const fillMesh = new THREE.Mesh(
      new THREE.PlaneGeometry(span, span),
      new THREE.MeshBasicMaterial({
        color: edgeColor,
        transparent: true,
        opacity: footprintSize === 3 ? 0.16 : 0.14,
        side: THREE.DoubleSide,
        depthWrite: false,
      }),
    );
    fillMesh.rotation.x = -Math.PI / 2;
    fillMesh.position.y = 0.022;
    group.add(fillMesh);

    const edgeMat = new THREE.MeshBasicMaterial({
      color: edgeColor,
      transparent: true,
      opacity: 0.85,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const half = span / 2;
    const horizGeo = new THREE.PlaneGeometry(span, thickness);
    const vertGeo = new THREE.PlaneGeometry(thickness, span);

    const north = new THREE.Mesh(horizGeo, edgeMat);
    north.rotation.x = -Math.PI / 2;
    north.position.set(0, 0.028, -half + thickness / 2);
    group.add(north);

    const south = new THREE.Mesh(horizGeo, edgeMat);
    south.rotation.x = -Math.PI / 2;
    south.position.set(0, 0.028, half - thickness / 2);
    group.add(south);

    const west = new THREE.Mesh(vertGeo, edgeMat);
    west.rotation.x = -Math.PI / 2;
    west.position.set(-half + thickness / 2, 0.028, 0);
    group.add(west);

    const east = new THREE.Mesh(vertGeo, edgeMat);
    east.rotation.x = -Math.PI / 2;
    east.position.set(half - thickness / 2, 0.028, 0);
    group.add(east);

    group.userData.footprintSig = `${footprintSize}_${isBoss ? 'b' : 'e'}`;
    return group;
  }

  private configureWeatherInstances(weather: WeatherType): void {
    const isRain = weather === 'storm';
    const targetGeo = isRain ? this.weatherStreakGeo : this.weatherFlakeGeo;
    if (this.weatherMesh.geometry !== targetGeo) {
      this.weatherMesh.geometry = targetGeo;
    }
    for (let i = 0; i < this.WEATHER_COUNT; i++) {
      const seed = this.weatherSeeds[i];
      _weatherDummy.position.set(
        this.weatherCoords[i * 3],
        this.weatherCoords[i * 3 + 1],
        this.weatherCoords[i * 3 + 2],
      );
      if (isRain) {
        _weatherDummy.rotation.set(0.11, 0, -0.26);
        const thickness = 0.95 + seed * 0.45;
        _weatherDummy.scale.set(thickness, 0.9 + seed * 0.45, thickness);
      } else if (weather === 'blizzard') {
        _weatherDummy.rotation.set(seed * Math.PI, seed * 2.1, 0);
        const s = 0.8 + seed * 0.7;
        _weatherDummy.scale.setScalar(s);
      } else if (weather === 'sunny') {
        _weatherDummy.rotation.set(seed * Math.PI, seed * 1.4, 0);
        const s = 0.65 + seed * 0.55;
        _weatherDummy.scale.setScalar(s);
      } else {
        _weatherDummy.rotation.set(0, 0, 0);
        const s = 0.45 + seed * 0.35;
        _weatherDummy.scale.setScalar(s);
      }
      _weatherDummy.updateMatrix();
      this.weatherMesh.setMatrixAt(i, _weatherDummy.matrix);
    }
    this.weatherMesh.instanceMatrix.needsUpdate = true;
  }

  private applyBiomeLighting(biome: ArenaBiome): { bgHex: number; fogHex: number; fogDensity: number } {
    if (biome === 'prontera_meadow') {
      this.keyLight.color.setHex(0xfff7dc);
      this.keyLight.intensity = 2.2;
      this.hemiLight.color.setHex(0xbfe4ff);
      this.hemiLight.groundColor.setHex(0x3a5228);
      this.hemiLight.intensity = 0.92;
      this.rimLight.color.setHex(0xfde68a);
      this.rimLight.intensity = 0.45;
      return { bgHex: 0x1a281d, fogHex: 0x263b2a, fogDensity: 0.011 };
    }
    if (biome === 'prontera_woods') {
      this.keyLight.color.setHex(0xdff2cc);
      this.keyLight.intensity = 1.62;
      this.hemiLight.color.setHex(0x86efac);
      this.hemiLight.groundColor.setHex(0x162415);
      this.hemiLight.intensity = 0.72;
      this.rimLight.color.setHex(0x4ade80);
      this.rimLight.intensity = 0.42;
      return { bgHex: 0x0d1710, fogHex: 0x16261a, fogDensity: 0.019 };
    }
    if (biome === 'prontera_sewers') {
      this.keyLight.color.setHex(0xffcb8c);
      this.keyLight.intensity = 1.5;
      this.hemiLight.color.setHex(0x649488);
      this.hemiLight.groundColor.setHex(0x131d1b);
      this.hemiLight.intensity = 0.65;
      this.rimLight.color.setHex(0x2dd4bf);
      this.rimLight.intensity = 0.48;
      return { bgHex: 0x0c1414, fogHex: 0x142221, fogDensity: 0.022 };
    }
    if (biome === 'climax_sanctuary') {
      this.keyLight.color.setHex(0xfffbeb);
      this.keyLight.intensity = 2.25;
      this.hemiLight.color.setHex(0xfef3c7);
      this.hemiLight.groundColor.setHex(0x4b4235);
      this.hemiLight.intensity = 0.96;
      this.rimLight.color.setHex(0xfbbf24);
      this.rimLight.intensity = 0.6;
      return { bgHex: 0x1f1b16, fogHex: 0x332c22, fogDensity: 0.012 };
    }
    if (biome === 'climax_profane') {
      this.keyLight.color.setHex(0xd8b4fe);
      this.keyLight.intensity = 1.52;
      this.hemiLight.color.setHex(0x9333ea);
      this.hemiLight.groundColor.setHex(0x140b24);
      this.hemiLight.intensity = 0.7;
      this.rimLight.color.setHex(0xc084fc);
      this.rimLight.intensity = 0.92;
      return { bgHex: 0x11091f, fogHex: 0x261240, fogDensity: 0.024 };
    }
    if (biome === 'payon_fields' || biome === 'payon_clearing') {
      const isClearing = biome === 'payon_clearing';
      this.keyLight.color.setHex(isClearing ? 0xfff0cc : 0xffe4bc);
      this.keyLight.intensity = isClearing ? 2.05 : 1.85;
      this.hemiLight.color.setHex(0xcbd5e1);
      this.hemiLight.groundColor.setHex(0x3b2618);
      this.hemiLight.intensity = 0.84;
      this.rimLight.color.setHex(0xf59e0b);
      this.rimLight.intensity = 0.46;
      return {
        bgHex: isClearing ? 0x1c1712 : 0x181412,
        fogHex: isClearing ? 0x32281e : 0x2d2623,
        fogDensity: isClearing ? 0.014 : 0.019,
      };
    }
    if (biome === 'payon_cave') {
      this.keyLight.color.setHex(0xcfe4ff);
      this.keyLight.intensity = 1.52;
      this.hemiLight.color.setHex(0x64748b);
      this.hemiLight.groundColor.setHex(0x131922);
      this.hemiLight.intensity = 0.65;
      this.rimLight.color.setHex(0x38bdf8);
      this.rimLight.intensity = 0.56;
      return { bgHex: 0x0d121a, fogHex: 0x16202e, fogDensity: 0.022 };
    }
    if (biome === 'payon_temple') {
      this.keyLight.color.setHex(0xffd2a8);
      this.keyLight.intensity = 1.62;
      this.hemiLight.color.setHex(0x94a3b8);
      this.hemiLight.groundColor.setHex(0x1f151a);
      this.hemiLight.intensity = 0.68;
      this.rimLight.color.setHex(0x38bdf8);
      this.rimLight.intensity = 0.68;
      return { bgHex: 0x140e14, fogHex: 0x241721, fogDensity: 0.02 };
    }
    // Classic default lighting
    this.keyLight.color.setHex(0xfff3e0);
    this.keyLight.intensity = 1.9;
    this.hemiLight.color.setHex(0x93c5fd);
    this.hemiLight.groundColor.setHex(0x1e1b24);
    this.hemiLight.intensity = 0.72;
    this.rimLight.color.setHex(0x60a5fa);
    this.rimLight.intensity = 0.55;
    return { bgHex: 0x0c0b0e, fogHex: 0x0c0b0e, fogDensity: 0.016 };
  }

  public setWeather(weather: WeatherType): void {
    this.currentWeather = weather;
    const mat = this.weatherMesh.material as THREE.MeshBasicMaterial;
    const fogScale = Math.min(1, 26 / Math.max(26, this.camDist));
    const biomeAtmo = this.applyBiomeLighting(this.currentBiome);

    if (this.currentBiome === 'climax_profane') {
      // Deviling arena always preserves eerie purple mist
      this.scene.fog = new THREE.FogExp2(0x281242, 0.025 * fogScale);
      (this.scene.background as THREE.Color).setHex(0x11091f);
      this.weatherMesh.visible = false;
      return;
    }

    if (weather === 'fog') {
      const fogColor =
        this.currentBiome === 'payon_fields' || this.currentBiome === 'payon_clearing'
          ? 0x3b3634
          : 0x475569;
      this.scene.fog = new THREE.FogExp2(fogColor, 0.028 * fogScale);
      (this.scene.background as THREE.Color).setHex(
        this.currentBiome === 'payon_fields' ? 0x1a1715 : 0x131a26,
      );
      this.weatherMesh.visible = false;
    } else if (weather === 'darkness') {
      this.scene.fog = new THREE.FogExp2(0x030712, 0.044 * fogScale);
      (this.scene.background as THREE.Color).setHex(0x050811);
      this.weatherMesh.visible = false;
    } else if (weather === 'blizzard') {
      this.scene.fog = new THREE.FogExp2(0x1e293b, 0.026 * fogScale);
      (this.scene.background as THREE.Color).setHex(0x0f172a);
      this.weatherMesh.visible = true;
      mat.color.setHex(0xf0f9ff);
      mat.opacity = 0.92;
      this.configureWeatherInstances(weather);
    } else if (weather === 'storm') {
      this.scene.fog = new THREE.FogExp2(0x16222c, 0.024 * fogScale);
      (this.scene.background as THREE.Color).setHex(0x101c24);
      this.weatherMesh.visible = true;
      mat.color.setHex(0xbae6fd);
      mat.opacity = 0.78;
      this.configureWeatherInstances(weather);
    } else if (weather === 'sunny') {
      this.scene.fog = new THREE.FogExp2(0x3b1f14, 0.02 * fogScale);
      (this.scene.background as THREE.Color).setHex(0x21110b);
      this.weatherMesh.visible = true;
      mat.color.setHex(0xfb923c);
      mat.opacity = 0.82;
      this.configureWeatherInstances(weather);
    } else if (weather === 'cave') {
      this.scene.fog = new THREE.FogExp2(biomeAtmo.fogHex, Math.max(0.022, biomeAtmo.fogDensity) * fogScale);
      (this.scene.background as THREE.Color).setHex(biomeAtmo.bgHex);
      this.weatherMesh.visible = true;
      mat.color.setHex(this.currentBiome === 'prontera_sewers' ? 0x99f6e4 : 0xd6d3d1);
      mat.opacity = 0.38;
      this.configureWeatherInstances(weather);
    } else {
      this.scene.fog = new THREE.FogExp2(biomeAtmo.fogHex, biomeAtmo.fogDensity * fogScale);
      (this.scene.background as THREE.Color).setHex(biomeAtmo.bgHex);
      this.weatherMesh.visible = false;
    }
  }

  private worldToGrid(wx: number, wz: number): GridCoord | null {
    const halfX = (this.mapWidth - 1) / 2;
    const halfZ = (this.mapHeight - 1) / 2;
    const gx = Math.round(wx + halfX);
    const gz = Math.round(wz + halfZ);
    if (gx < 0 || gx >= this.mapWidth || gz < 0 || gz >= this.mapHeight) return null;
    return { x: gx, z: gz };
  }

  public setSetupOrbit(enabled: boolean): void {
    this.setupOrbit = enabled;
    if (!enabled) {
      // Snap desired yaw to nearest 45-deg isometric angle
      const quarter = Math.PI / 2;
      const offset = Math.PI / 4;
      const idx = Math.round((this.desiredCamYaw - offset) / quarter);
      this.desiredCamYaw = offset + idx * quarter;
    }
  }

  public rotateCameraStep(dir: 1 | -1): void {
    this.desiredCamYaw += dir * (Math.PI / 2);
  }

  public zoomCamera(delta: number): void {
    const maxDim = Math.max(this.mapWidth, this.mapHeight);
    const maxZoom = Math.max(2.4, maxDim / 6.5);
    this.desiredCamZoom = THREE.MathUtils.clamp(this.desiredCamZoom + delta, 0.55, maxZoom);
  }

  public centerCamera(): void {
    this.desiredCamTarget.set(0, 0, 0);
    const maxDim = Math.max(this.mapWidth, this.mapHeight);
    this.desiredCamZoom = maxDim >= 20 ? Math.min(2.6, Math.max(1.2, maxDim / 15)) : maxDim >= 13 ? 0.92 : 1.08;
  }

  public focusTile(gx: number, gz: number, footprintSize = 1): void {
    this.footprintAnchorToWorld(gx, gz, footprintSize, _vec3A);
    this.desiredCamTarget.set(_vec3A.x, 0, _vec3A.z);
  }

  public setCameraFollowLocked(locked: boolean): void {
    this.cameraFollowLocked = locked;
  }

  public setPlaybackState(speed: 0.5 | 1 | 2 | 4, paused: boolean): void {
    this.timeScale = speed;
    this.combatPaused = paused;
  }

  private initTileMaterials(): void {
    const configs: Record<
      string,
      { color: number; emissive: number; emissiveIntensity: number }
    > = {
      normal: { color: 0xffffff, emissive: 0x000000, emissiveIntensity: 0 },
      move: { color: 0xbae6fd, emissive: 0x0284c7, emissiveIntensity: 0.48 },
      moveHover: { color: 0xe0f2fe, emissive: 0x38bdf8, emissiveIntensity: 0.88 },
      attack: { color: 0xfecaca, emissive: 0xdc2626, emissiveIntensity: 0.54 },
      attackHover: { color: 0xfee2e2, emissive: 0xef4444, emissiveIntensity: 0.92 },
      heal: { color: 0xa7f3d0, emissive: 0x059669, emissiveIntensity: 0.48 },
      healHover: { color: 0xd1fae5, emissive: 0x10b981, emissiveIntensity: 0.85 },
      blast: { color: 0xfed7aa, emissive: 0xea580c, emissiveIntensity: 0.58 },
      blastHover: { color: 0xffedd5, emissive: 0xf97316, emissiveIntensity: 0.95 },
      hover: { color: 0xe2e8f0, emissive: 0x475569, emissiveIntensity: 0.42 },
      spawnBlue: { color: 0xbfdbfe, emissive: 0x2563eb, emissiveIntensity: 0.42 },
      spawnRed: { color: 0xfecaca, emissive: 0xdc2626, emissiveIntensity: 0.42 },
    };

    const biomes: ArenaBiome[] = [
      'default',
      'forest',
      'snow',
      'cavern',
      'volcanic',
      'prontera_meadow',
      'prontera_woods',
      'prontera_sewers',
      'climax_sanctuary',
      'climax_profane',
      'payon_fields',
      'payon_clearing',
      'payon_cave',
      'payon_temple',
    ];
    for (const biome of biomes) {
      const quad = this.textures.biomeFloors[biome];
      const roughness =
        biome === 'forest' || biome === 'prontera_meadow' || biome === 'prontera_woods' || biome === 'payon_fields' || biome === 'payon_clearing'
          ? 0.92
          : biome === 'climax_sanctuary'
            ? 0.56
            : biome === 'prontera_sewers' || biome === 'payon_cave'
              ? 0.78
              : biome === 'snow'
                ? 0.84
                : 0.86;
      const metalness = biome === 'climax_sanctuary' || biome === 'climax_profane' ? 0.14 : 0.06;

      for (let v = 0; v < 4; v++) {
        const tex = quad[v];
        for (const [stateKey, cfg] of Object.entries(configs)) {
          let tileColor = cfg.color;
          let tileEmissive = cfg.emissive;
          let tileEmissiveIntensity = cfg.emissiveIntensity;
          if (biome === 'snow' || biome === 'climax_sanctuary') {
            if (stateKey === 'move') {
              tileColor = 0x1d4ed8;
              tileEmissive = 0x1e3a8a;
              tileEmissiveIntensity = 0.54;
            } else if (stateKey === 'moveHover') {
              tileColor = 0x2563eb;
              tileEmissive = 0x1d4ed8;
              tileEmissiveIntensity = 0.82;
            } else if (stateKey === 'spawnBlue') {
              tileColor = 0x1e40af;
              tileEmissive = 0x1e3a8a;
              tileEmissiveIntensity = 0.48;
            } else if (stateKey === 'hover') {
              tileEmissive = 0x0ea5e9;
              tileEmissiveIntensity = 0.34;
            }
          }
          const mat = new THREE.MeshStandardMaterial({
            map: tex,
            color: new THREE.Color(tileColor),
            emissive: tileEmissive,
            emissiveIntensity: tileEmissiveIntensity,
            roughness,
            metalness,
          });
          this.tileMaterials.set(`${biome}_v${v}_${stateKey}`, mat);
        }
      }
    }

    const specialBases: Array<{
      key: 'scorch' | 'ice' | 'vines' | 'fire' | 'throne' | 'trail' | 'sewer_water';
      map: THREE.Texture | null;
      baseColor: number;
      roughness: number;
      metalness: number;
    }> = [
      {
        key: 'scorch',
        map: null,
        baseColor: 0x292524,
        roughness: 0.96,
        metalness: 0.02,
      },
      {
        key: 'ice',
        map: this.textures.frozenWater,
        baseColor: 0xe0f2fe,
        roughness: 0.16,
        metalness: 0.28,
      },
      {
        key: 'vines',
        map: this.textures.forestVines,
        baseColor: 0xd9f99d,
        roughness: 0.88,
        metalness: 0.04,
      },
      {
        key: 'fire',
        map: null,
        baseColor: 0x9a3412,
        roughness: 0.72,
        metalness: 0.05,
      },
      {
        key: 'throne',
        map: null,
        baseColor: 0x581c87,
        roughness: 0.32,
        metalness: 0.48,
      },
      {
        key: 'trail',
        map: this.textures.dirtTrail,
        baseColor: 0xe7d6bd,
        roughness: 0.94,
        metalness: 0.02,
      },
      {
        key: 'sewer_water',
        map: this.textures.sewerWater,
        baseColor: 0x86c7b4,
        roughness: 0.18,
        metalness: 0.24,
      },
    ];

    for (const b of specialBases) {
      for (const [stateKey, cfg] of Object.entries(configs)) {
        const tint = new THREE.Color(b.baseColor).multiply(new THREE.Color(cfg.color));
        const isNormalFire = b.key === 'fire' && stateKey === 'normal';
        const isNormalThrone = b.key === 'throne' && stateKey === 'normal';
        const isNormalIce = b.key === 'ice' && stateKey === 'normal';
        const isNormalVines = b.key === 'vines' && stateKey === 'normal';
        const isNormalSewerWater = b.key === 'sewer_water' && stateKey === 'normal';
        const mat = new THREE.MeshStandardMaterial({
          map: b.map,
          color: tint,
          emissive: isNormalFire
            ? 0xea580c
            : isNormalThrone
              ? 0x7e22ce
              : isNormalIce
                ? 0x0369a1
                : isNormalVines
                  ? 0x166534
                  : isNormalSewerWater
                    ? 0x115e59
                    : cfg.emissive,
          emissiveIntensity:
            isNormalFire || isNormalThrone
              ? 0.55
              : isNormalIce
                ? 0.16
                : isNormalVines
                  ? 0.14
                  : isNormalSewerWater
                    ? 0.18
                    : cfg.emissiveIntensity,
          roughness: b.roughness,
          metalness: b.metalness,
        });
        this.tileMaterials.set(`${b.key}_${stateKey}`, mat);
      }
    }
  }

  private getTileVariant(x: number, z: number): 0 | 1 | 2 | 3 {
    const h =
      (((x + 11) * 73856093) ^ ((z + 23) * 19349663) ^ ((x * z + 7) * 83492791)) >>> 0;
    return (h % 4) as 0 | 1 | 2 | 3;
  }

  private getTileMaterial(
    biome: ArenaBiome,
    variant: 0 | 1 | 2 | 3,
    scorchMark: boolean,
    isIce: boolean,
    isFire: boolean,
    isThrone: boolean,
    stateKey: string,
    isTrail = false,
    isWaterCanal = false,
  ): THREE.MeshStandardMaterial {
    if (isWaterCanal) {
      return (
        this.tileMaterials.get(`sewer_water_${stateKey}`) ??
        this.tileMaterials.get('default_v0_normal')!
      );
    }
    if (isFire) {
      return (
        this.tileMaterials.get(`fire_${stateKey}`) ??
        this.tileMaterials.get('default_v0_normal')!
      );
    }
    if (scorchMark) {
      return (
        this.tileMaterials.get(`scorch_${stateKey}`) ??
        this.tileMaterials.get('default_v0_normal')!
      );
    }
    if (isThrone) {
      return (
        this.tileMaterials.get(`throne_${stateKey}`) ??
        this.tileMaterials.get('default_v0_normal')!
      );
    }
    if (isIce) {
      const hazardKey = biome === 'forest' ? `vines_${stateKey}` : `ice_${stateKey}`;
      return (
        this.tileMaterials.get(hazardKey) ??
        this.tileMaterials.get('default_v0_normal')!
      );
    }
    if (isTrail) {
      return (
        this.tileMaterials.get(`trail_${stateKey}`) ??
        this.tileMaterials.get('default_v0_normal')!
      );
    }
    return (
      this.tileMaterials.get(`${biome}_v${variant}_${stateKey}`) ??
      this.tileMaterials.get('default_v0_normal')!
    );
  }

  public syncBoard(
    grid: TileData[][],
    mapSize: MapSize,
    showSpawnZones = false,
    biome: ArenaBiome = 'default',
  ): void {
    this.mapHeight = grid.length || mapSize;
    this.mapWidth = grid[0]?.length ?? mapSize;
    this.currentBiome = biome;
    const maxDim = Math.max(this.mapWidth, this.mapHeight);
    this.frustumBase = Math.max(10.5, maxDim * 1.18);
    this.camDist = Math.max(26, maxDim * 1.45);
    this.camera.far = Math.max(160, this.camDist * 3.5 + maxDim * 2);
    const maxZoom = Math.max(2.4, maxDim / 6.5);
    this.desiredCamZoom = showSpawnZones
      ? maxDim >= 13
        ? 0.95
        : 1.05
      : maxDim >= 20
        ? Math.min(maxZoom, Math.max(1.25, maxDim / 14.5))
        : maxDim >= 13
          ? 0.95
          : 1.05;
    this.desiredCamTarget.set(0, 0, 0);

    // Expand key light shadow volume cleanly to cover large 3x boards
    const shadowHalf = Math.max(12, maxDim * 0.72);
    this.keyLight.position.set(
      Math.max(12, maxDim * 0.65),
      Math.max(22, maxDim * 1.15),
      Math.max(10, maxDim * 0.55),
    );
    this.keyLight.shadow.camera.left = -shadowHalf;
    this.keyLight.shadow.camera.right = shadowHalf;
    this.keyLight.shadow.camera.top = shadowHalf;
    this.keyLight.shadow.camera.bottom = -shadowHalf;
    this.keyLight.shadow.camera.far = Math.max(60, maxDim * 3.4);
    this.keyLight.shadow.camera.updateProjectionMatrix();

    // Re-apply fog scaling for updated camDist
    this.setWeather(this.currentWeather);
    this.updateCameraProjection();

    // Rebuild board tiles + plinth (preserve shared tileMaterials)
    this.tileMeshes.clear();
    this.tileElevations.clear();
    while (this.boardGroup.children.length > 0) {
      const c = this.boardGroup.children.pop()!;
      if (c instanceof THREE.Mesh && !c.userData.sharedTileMat) {
        c.geometry.dispose();
        if (Array.isArray(c.material)) c.material.forEach((m) => m.dispose());
        else c.material.dispose();
      }
    }
    while (this.highlightGroup.children.length > 0) {
      const c = this.highlightGroup.children.pop()!;
      disposeObjectTree(c);
    }
    while (this.contractGroup.children.length > 0) {
      const c = this.contractGroup.children.pop()!;
      disposeObjectTree(c);
    }
    this.pathLine = null;

    const biomePalette =
      biome === 'prontera_meadow'
        ? { plinth: 0x263d1e, rim: 0x7c5b2b, elev: 0x5c7c3e }
        : biome === 'prontera_woods'
          ? { plinth: 0x142214, rim: 0x4b3822, elev: 0x52524a }
          : biome === 'prontera_sewers'
            ? { plinth: 0x141f21, rim: 0x3f524c, elev: 0x3b484d }
            : biome === 'climax_sanctuary'
              ? { plinth: 0x383229, rim: 0xd4af37, elev: 0xcbc2ae }
              : biome === 'climax_profane'
                ? { plinth: 0x170f24, rim: 0x9333ea, elev: 0x3b2c52 }
                : biome === 'payon_fields' || biome === 'payon_clearing'
                  ? { plinth: 0x2a1b12, rim: 0x9a5b2c, elev: 0x705139 }
                  : biome === 'payon_cave'
                    ? { plinth: 0x141b24, rim: 0x475569, elev: 0x485666 }
                    : biome === 'payon_temple'
                      ? { plinth: 0x1c151c, rim: 0x991b1b, elev: 0x4b4352 }
                      : biome === 'forest'
                        ? { plinth: 0x162415, rim: 0x4d3b22, elev: 0x3b5234 }
                        : biome === 'snow'
                          ? { plinth: 0x182536, rim: 0x64748b, elev: 0x8ea4bc }
                          : biome === 'cavern'
                            ? { plinth: 0x1c140e, rim: 0x5c432d, elev: 0x574334 }
                            : biome === 'volcanic'
                              ? { plinth: 0x1e0e0d, rim: 0x7c2d12, elev: 0x45211d }
                              : { plinth: 0x161210, rim: 0x78562b, elev: 0x475569 };

    // Tabletop diorama plinth
    const plinthGeo = new THREE.BoxGeometry(this.mapWidth + 0.7, 0.6, this.mapHeight + 0.7);
    const plinthMat = new THREE.MeshStandardMaterial({
      color: biomePalette.plinth,
      roughness: 0.78,
      metalness: 0.22,
    });
    const plinth = new THREE.Mesh(plinthGeo, plinthMat);
    plinth.position.y = -0.34;
    plinth.receiveShadow = true;
    this.boardGroup.add(plinth);

    const rimTrimGeo = new THREE.BoxGeometry(this.mapWidth + 0.78, 0.08, this.mapHeight + 0.78);
    const rimTrimMat = new THREE.MeshStandardMaterial({
      color: biomePalette.rim,
      roughness: 0.36,
      metalness: 0.78,
    });
    const rimTrim = new THREE.Mesh(rimTrimGeo, rimTrimMat);
    rimTrim.position.y = -0.075;
    this.boardGroup.add(rimTrim);

    if (this.tileGeo) {
      this.tileGeo.dispose();
    }
    const tileGeo = new THREE.BoxGeometry(0.97, 0.06, 0.97);
    this.tileGeo = tileGeo;

    const elevStepGeo = new THREE.BoxGeometry(0.96, 0.22, 0.96);
    const elevStepGeo2 = new THREE.BoxGeometry(0.96, 0.44, 0.96);
    const elevStepMat = new THREE.MeshStandardMaterial({
      color: biomePalette.elev,
      roughness: 0.84,
      metalness: 0.12,
    });

    const spawnZones = showSpawnZones ? getSpawnZones(this.mapWidth, this.mapHeight) : null;
    const blueSet = new Set(spawnZones?.blue.map((c) => `${c.x},${c.z}`) ?? []);
    const redSet = new Set(spawnZones?.red.map((c) => `${c.x},${c.z}`) ?? []);

    for (let z = 0; z < this.mapHeight; z++) {
      for (let x = 0; x < this.mapWidth; x++) {
        const tile = grid[z][x];
        const key = `${x},${z}`;
        this.tileElevations.set(key, tile.elevation ?? 0);
        const pos = this.gridToWorld(x, z, _vec3A);
        const variant = this.getTileVariant(x, z);

        let stateKey = 'normal';
        if (showSpawnZones) {
          if (blueSet.has(key)) stateKey = 'spawnBlue';
          else if (redSet.has(key)) stateKey = 'spawnRed';
        }

        const isPit = tile.obstacle === 'pit' && !tile.destroyed;
        const isWaterCanal = tile.obstacle === 'water_canal' && !tile.destroyed;
        const isIce = tile.terrainEffect === 'ice' && tile.obstacle === 'floor';
        const isThrone = tile.terrainEffect === 'profane_throne';
        const isFire = (tile.fireTurns ?? 0) > 0;
        const isTrail = Boolean(tile.isTrail) && tile.obstacle === 'floor' && !tile.isBridge;
        const scorchMark = Boolean(tile.scorchMark) || (isPit && biome !== 'volcanic');
        const topY = pos.y;

        if (tile.elevation > 0) {
          const stepMesh = new THREE.Mesh(
            tile.elevation >= 2 ? elevStepGeo2 : elevStepGeo,
            elevStepMat,
          );
          stepMesh.position.set(pos.x, topY / 2 - 0.03, pos.z);
          stepMesh.castShadow = true;
          stepMesh.receiveShadow = true;
          this.boardGroup.add(stepMesh);
        }

        const mat = this.getTileMaterial(
          biome,
          variant,
          scorchMark,
          isIce,
          isFire,
          isThrone,
          stateKey,
          isTrail,
          isWaterCanal,
        );
        const tileMesh = new THREE.Mesh(tileGeo, mat);
        tileMesh.userData.sharedTileMat = true;
        tileMesh.position.set(pos.x, isWaterCanal ? topY - 0.085 : topY - 0.03, pos.z);
        tileMesh.receiveShadow = true;
        this.boardGroup.add(tileMesh);
        this.tileMeshes.set(key, {
          mesh: tileMesh,
          biome,
          variant,
          scorchMark,
          isIce,
          isFire,
          isThrone,
          isTrail,
          isWaterCanal,
        });
      }
    }

    this.syncObstacles(grid);
  }

  public syncObstacles(grid: TileData[][]): void {
    this.obstacleMeshes.forEach((obj) => disposeObjectTree(obj));
    this.obstacleMeshes.clear();
    while (this.obstacleGroup.children.length > 0) {
      this.obstacleGroup.remove(this.obstacleGroup.children[0]);
    }

    const biome = this.currentBiome;

    // Refresh fire & scorch states on existing tile meshes
    for (let z = 0; z < this.mapHeight; z++) {
      for (let x = 0; x < this.mapWidth; x++) {
        const tile = grid[z]?.[x];
        const entry = this.tileMeshes.get(`${x},${z}`);
        if (tile && entry) {
          const isFire = (tile.fireTurns ?? 0) > 0;
          const isPit = tile.obstacle === 'pit' && !tile.destroyed;
          const scorch = Boolean(tile.scorchMark) || (isPit && biome !== 'volcanic');
          if (entry.isFire !== isFire || entry.scorchMark !== scorch) {
            entry.isFire = isFire;
            entry.scorchMark = scorch;
            entry.mesh.material = this.getTileMaterial(
              entry.biome,
              entry.variant,
              entry.scorchMark,
              entry.isIce,
              entry.isFire,
              entry.isThrone,
              'normal',
              entry.isTrail,
              entry.isWaterCanal,
            );
          }
        }
      }
    }

    const renderedCarGroups = new Set<string>();

    for (let z = 0; z < this.mapHeight; z++) {
      for (let x = 0; x < this.mapWidth; x++) {
        const tile = grid[z][x];
        const key = `${x},${z}`;
        const worldPos = this.gridToWorld(x, z, new THREE.Vector3());

        // Narrow wooden/stone bridge over sewer canal (walkable floor tile)
        if (tile.isBridge && tile.obstacle === 'floor') {
          const bridge = buildSewerBridgeMesh(this.textures);
          bridge.position.copy(worldPos);
          bridge.rotation.y = tile.rotation;
          this.obstacleGroup.add(bridge);
          this.obstacleMeshes.set(`${key}_bridge`, bridge);
        }

        if ((tile.sacredBarrierTurns ?? 0) > 0) {
          const barrier = buildSacredBarrierMesh();
          barrier.position.copy(worldPos);
          this.obstacleGroup.add(barrier);
          this.obstacleMeshes.set(`${key}_sacred_barrier`, barrier);
        }

        if ((tile.magicNullifyZoneTurns ?? 0) > 0) {
          const magicZone = buildMagicNullifyZoneMesh();
          magicZone.position.copy(worldPos);
          this.obstacleGroup.add(magicZone);
          this.obstacleMeshes.set(`${key}_magic_nullify_zone`, magicZone);
        }

        if ((tile.tempPillarTurns ?? 0) > 0 && tile.obstacle === 'floor') {
          const pillar = buildStonePillarMesh(this.textures);
          pillar.position.copy(worldPos);
          this.obstacleGroup.add(pillar);
          this.obstacleMeshes.set(`${key}_pillar`, pillar);
          continue;
        }

        if (tile.obstacle === 'floor' || tile.destroyed) continue;

        if (tile.obstacle === 'water_canal') {
          const isWaterOrBridge = (nx: number, nz: number): boolean => {
            if (nx < 0 || nz < 0 || nx >= this.mapWidth || nz >= this.mapHeight) return true;
            const nt = grid[nz][nx];
            return nt.obstacle === 'water_canal' || Boolean(nt.isBridge);
          };
          const bankSides = {
            n: !isWaterOrBridge(x, z - 1),
            s: !isWaterOrBridge(x, z + 1),
            e: !isWaterOrBridge(x + 1, z),
            w: !isWaterOrBridge(x - 1, z),
          };
          const canalRim = buildSewerCanalRimMesh(this.textures, bankSides);
          canalRim.position.set(worldPos.x, worldPos.y - 0.05, worldPos.z);
          this.obstacleGroup.add(canalRim);
          this.obstacleMeshes.set(key, canalRim);
          continue;
        }

        if (tile.propVariant) {
          const isStructuralWall =
            tile.propVariant === 'sewer_wall' || tile.propVariant === 'temple_wall';
          let wallNeighbors: { n: boolean; s: boolean; e: boolean; w: boolean } | undefined;
          let accentTorch = false;
          if (isStructuralWall) {
            const connectsWall = (nx: number, nz: number): boolean => {
              if (nx < 0 || nz < 0 || nx >= this.mapWidth || nz >= this.mapHeight) return false;
              const nt = grid[nz][nx];
              if (nt.destroyed) return false;
              return (
                nt.propVariant === 'sewer_wall' ||
                nt.propVariant === 'temple_wall' ||
                nt.propVariant === 'sewer_pillar' ||
                nt.propVariant === 'temple_pillar' ||
                nt.obstacle === 'wall' ||
                nt.obstacle === 'pillar'
              );
            };
            wallNeighbors = {
              n: connectsWall(x, z - 1),
              s: connectsWall(x, z + 1),
              e: connectsWall(x + 1, z),
              w: connectsWall(x - 1, z),
            };
            accentTorch = (x * 3 + z * 5) % 5 === 0;
          }
          const prop = buildThematicPropMesh(
            tile.propVariant,
            this.textures,
            biome,
            wallNeighbors,
            accentTorch,
          );
          if (tile.propVariant === 'tree_2x2_origin') {
            prop.position.set(worldPos.x + 0.5, worldPos.y, worldPos.z + 0.5);
          } else {
            prop.position.copy(worldPos);
          }
          prop.rotation.y = isStructuralWall ? 0 : tile.rotation;
          this.obstacleGroup.add(prop);
          this.obstacleMeshes.set(key, prop);
          continue;
        }

        if (tile.obstacle === 'wall') {
          const wall =
            biome === 'forest'
              ? buildForestTreeMesh('wall', this.textures)
              : buildWallMesh(this.textures);
          wall.position.copy(worldPos);
          wall.rotation.y = tile.rotation;
          this.obstacleGroup.add(wall);
          this.obstacleMeshes.set(key, wall);
        } else if (tile.obstacle === 'corner') {
          const corner =
            biome === 'forest'
              ? buildForestTreeMesh('corner', this.textures)
              : buildCornerMesh(this.textures);
          corner.position.copy(worldPos);
          corner.rotation.y = tile.rotation;
          this.obstacleGroup.add(corner);
          this.obstacleMeshes.set(key, corner);
        } else if (tile.obstacle === 'pillar') {
          const pillar =
            biome === 'forest'
              ? buildForestTreeMesh('pillar', this.textures)
              : buildStonePillarMesh(this.textures);
          pillar.position.copy(worldPos);
          pillar.rotation.y = tile.rotation;
          this.obstacleGroup.add(pillar);
          this.obstacleMeshes.set(key, pillar);
        } else if (tile.obstacle === 'explosive_barrel') {
          const barrel = buildBarrelMesh(true, this.textures);
          barrel.position.copy(worldPos);
          barrel.rotation.y = tile.rotation;
          this.obstacleGroup.add(barrel);
          this.obstacleMeshes.set(key, barrel);
        } else if (tile.obstacle === 'barrel') {
          const prop =
            biome === 'forest'
              ? buildFallenLogMesh(this.textures)
              : buildBarrelMesh(false, this.textures);
          prop.position.copy(worldPos);
          prop.rotation.y = tile.rotation;
          this.obstacleGroup.add(prop);
          this.obstacleMeshes.set(key, prop);
        } else if (tile.obstacle === 'hay_bale') {
          const hay = buildHayBaleMesh(this.textures);
          hay.position.copy(worldPos);
          hay.rotation.y = tile.rotation;
          this.obstacleGroup.add(hay);
          this.obstacleMeshes.set(key, hay);
        } else if (tile.obstacle === 'crate') {
          const prop =
            biome === 'forest'
              ? (x * 3 + z) % 2 === 0
                ? buildMossyRockMesh(this.textures)
                : buildFallenLogMesh(this.textures)
              : buildCrateMesh(this.textures);
          prop.position.copy(worldPos);
          prop.rotation.y = tile.rotation;
          this.obstacleGroup.add(prop);
          this.obstacleMeshes.set(key, prop);
        } else if (tile.obstacle === 'pit') {
          const pit =
            biome === 'volcanic'
              ? buildLavaPitMesh(this.textures)
              : buildPitMesh();
          pit.position.copy(worldPos);
          pit.rotation.y = tile.rotation;
          this.obstacleGroup.add(pit);
          this.obstacleMeshes.set(key, pit);
        } else if (tile.obstacle === 'car') {
          const gid = tile.carGroupId ?? key;
          if (renderedCarGroups.has(gid)) continue;
          renderedCarGroups.add(gid);

          let partner: TileData | undefined;
          for (let pz = 0; pz < this.mapHeight; pz++) {
            for (let px = 0; px < this.mapWidth; px++) {
              const cand = grid[pz][px];
              if (
                cand.carGroupId === gid &&
                (cand.x !== x || cand.z !== z)
              ) {
                partner = cand;
              }
            }
          }

          const isTwoTile = Boolean(partner);
          const car =
            biome === 'cavern'
              ? buildMineCartMesh(isTwoTile, this.textures)
              : buildCarMesh(isTwoTile, this.textures);
          if (partner) {
            const pWorld = this.gridToWorld(partner.x, partner.z, new THREE.Vector3());
            car.position.set(
              (worldPos.x + pWorld.x) / 2,
              0,
              (worldPos.z + pWorld.z) / 2,
            );
            const dx = partner.x - x;
            const dz = partner.z - z;
            car.rotation.y = Math.atan2(dx, dz);
          } else {
            car.position.copy(worldPos);
            car.rotation.y = tile.rotation;
          }
          this.obstacleGroup.add(car);
          this.obstacleMeshes.set(key, car);
        }
      }
    }
  }

  public setSpriteConfig(
    mode: 'billboard_25d' | 'models_3d',
    smoothing: 'pixelated' | 'smooth',
    resolver: (unit: CombatUnit) => UnitBillboardSpriteSpec | null,
    animSpeed = 1,
  ): void {
    const smoothingChanged = this.spriteSmoothing !== smoothing;
    this.arenaRenderMode = mode;
    this.spriteSmoothing = smoothing;
    this.spriteAnimSpeed = Math.max(0.1, animSpeed);
    this.spriteResolver = resolver;

    if (smoothingChanged) {
      for (const tex of this.spriteTextureCache.values()) {
        tex.magFilter =
          smoothing === 'pixelated' ? THREE.NearestFilter : THREE.LinearFilter;
        tex.minFilter =
          smoothing === 'pixelated'
            ? THREE.NearestFilter
            : THREE.LinearMipmapLinearFilter;
        tex.generateMipmaps = smoothing !== 'pixelated';
        const img = tex.image as
          | { complete?: boolean; naturalWidth?: number; width?: number }
          | undefined;
        if (
          img &&
          ((img.naturalWidth ?? img.width ?? 0) > 0) &&
          (img.complete === undefined || img.complete)
        ) {
          tex.needsUpdate = true;
        }
      }
    }

    if (this.trackedUnits.length > 0) {
      this.syncUnits(this.trackedUnits, this.lastActiveUnitId, false);
    }
  }

  private getOrLoadSpriteTexture(url: string): THREE.Texture {
    const cached = this.spriteTextureCache.get(url);
    if (cached) return cached;

    const tex = this.spriteTextureLoader.load(url);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.wrapS = THREE.ClampToEdgeWrapping;
    tex.wrapT = THREE.ClampToEdgeWrapping;
    tex.magFilter =
      this.spriteSmoothing === 'pixelated'
        ? THREE.NearestFilter
        : THREE.LinearFilter;
    tex.minFilter =
      this.spriteSmoothing === 'pixelated'
        ? THREE.NearestFilter
        : THREE.LinearMipmapLinearFilter;
    tex.generateMipmaps = this.spriteSmoothing !== 'pixelated';
    this.spriteTextureCache.set(url, tex);
    return tex;
  }

  private applyFrameToBillboardMesh(
    mesh: THREE.Mesh,
    frame: SpriteFrameBox,
    flipX: boolean,
    width: number,
    height: number,
  ): void {
    const uLeft = flipX ? frame.u1 : frame.u0;
    const uRight = flipX ? frame.u0 : frame.u1;
    const uvAttr = mesh.geometry.getAttribute('uv') as THREE.BufferAttribute | undefined;
    if (uvAttr) {
      uvAttr.setXY(0, uLeft, frame.vTop);
      uvAttr.setXY(1, uRight, frame.vTop);
      uvAttr.setXY(2, uLeft, frame.vBottom);
      uvAttr.setXY(3, uRight, frame.vBottom);
      uvAttr.needsUpdate = true;
    }
    mesh.scale.set(Math.max(0.05, width), Math.max(0.05, height), 1);
  }

  private updateBillboardTokenVisual(
    token: THREE.Group,
    state: SpriteAnimState,
    animTime: number,
    progress01?: number,
    breathPhase = 0,
  ): void {
    const billboardPivot = token.userData.billboardPivot as THREE.Object3D | null | undefined;
    if (!billboardPivot) return;

    // Keep 2.5D Ragnarok billboard facing the isometric camera regardless of unit facing or Q/E rotation
    billboardPivot.rotation.y = this.camYaw - token.rotation.y;

    const bodySheet = token.userData.bodySheet as AnalyzedSpriteSheet | undefined;
    const bodyMesh = token.userData.billboardMesh as THREE.Mesh | null | undefined;
    if (!bodySheet || !bodyMesh) return;

    bodyMesh.visible = true;
    const dir = resolveDirectionFromAngles(token.rotation.y, this.camYaw);
    const effectiveAnimTime = animTime * this.spriteAnimSpeed;
    const { frame, flipX } = selectSpriteSheetFrame(
      bodySheet,
      state,
      dir,
      effectiveAnimTime,
      progress01,
    );

    const baseH = (token.userData.baseBillboardHeight as number | undefined) ?? 0.966;
    const scaleRatio = Math.max(
      0.32,
      Math.min(1.48, frame.h / Math.max(1, bodySheet.baseHeightPx)),
    );
    const worldH = baseH * scaleRatio;
    const worldW = worldH * Math.max(0.25, Math.min(2.4, frame.aspect));

    const bodyAnchors = bodySheet.anchors;
    const bodyBottomY =
      !frame.isFallenPose && typeof bodyAnchors?.footYOffset === 'number'
        ? bodyAnchors.footYOffset
        : frame.isFallenPose
          ? -0.11
          : -0.06;
    const footNorm = flipX ? 1 - frame.footXNorm : frame.footXNorm;
    // Reduce walk lateral foot-sway displacement by 30% for a steadier, centered stride
    const lateralDamp = state === 'walk' ? 0.7 : 1;
    const bodyPosX = (0.5 - footNorm) * worldW * lateralDamp;
    const bodyPosY = bodyBottomY + worldH * 0.5;

    this.applyFrameToBillboardMesh(bodyMesh, frame, flipX, worldW, worldH);
    bodyMesh.position.set(bodyPosX, bodyPosY, 0);

    // Subtle idle breathing ONLY when standing still (zero squash during walk/attack/hit/dead)
    if (state === 'idle') {
      const breath = Math.sin(effectiveAnimTime * 2.4 + breathPhase);
      billboardPivot.position.y = Math.max(0, breath) * 0.02;
      billboardPivot.scale.y = 1 + breath * 0.012;
    } else {
      billboardPivot.position.y = 0;
      billboardPivot.scale.y = 1;
    }

    // Layered Head / Hair mesh anchored onto the body's collar/neck point
    const headMesh = token.userData.billboardHeadMesh as THREE.Mesh | null | undefined;
    const headSheet = token.userData.headSheet as AnalyzedSpriteSheet | undefined;
    if (headMesh && headSheet) {
      const hasFallenHeadFrame =
        headSheet.deadFront[0] !== undefined &&
        headSheet.deadFront[0] !== headSheet.previewFrame;
      if (frame.isFallenPose && !hasFallenHeadFrame) {
        headMesh.visible = false;
      } else {
        headMesh.visible = true;
        const headAnchors = headSheet.anchors;
        const offsetsByAnim = token.userData.headOffsetsByAnim as
          | Partial<
              Record<
                SpriteAnimState,
                Partial<Record<CameraDir8, { x: number; y: number; scale: number }>>
              >
            >
          | undefined;
        const fallbackOffset =
          (token.userData.headOffset as { x: number; y: number; scale: number } | undefined) ?? {
            x: 0,
            y: 0,
            scale: 1,
          };
        const headOffset =
          offsetsByAnim?.[state]?.[dir.dir8] ??
          offsetsByAnim?.idle?.[dir.dir8] ??
          fallbackOffset;
        const headSel = selectSpriteSheetFrame(
          headSheet,
          state,
          dir,
          effectiveAnimTime,
          progress01,
        );

        const hasExplicitHeadMeta =
          headSheet.metaSource === 'meta_json' ||
          typeof headAnchors?.headScale === 'number' ||
          typeof headAnchors?.skullTopRatio === 'number' ||
          typeof headAnchors?.headOffsetX === 'number' ||
          typeof headAnchors?.headOffsetY === 'number';
        const hasMetaHeadContract =
          hasExplicitHeadMeta ||
          typeof bodyAnchors?.headScale === 'number' ||
          bodySheet.metaSource === 'meta_json';

        const metaHeadScale = headAnchors?.headScale ?? bodyAnchors?.headScale;
        const metaHeadOffsetX = (headAnchors?.headOffsetX ?? 0) + (bodyAnchors?.headOffsetX ?? 0);
        const metaHeadOffsetY = (headAnchors?.headOffsetY ?? 0) + (bodyAnchors?.headOffsetY ?? 0);
        const skullTopRatio =
          headAnchors?.skullTopRatio ?? bodyAnchors?.skullTopRatio ?? 0.44;
        const skullTopAboveNeckFactor =
          headAnchors?.skullTopAboveNeckFactor ??
          bodyAnchors?.skullTopAboveNeckFactor ??
          0.8;

        // Honor explicit `*.meta.json` head contract (`headScale`, `skullTopRatio`, `headOffsetX/Y`)
        // strictly and bypass legacy `is2xHeadOnSmallerBody` compensation whenever present.
        const headBaseH = Math.max(1, headSheet.baseHeightPx || headSel.frame.h);
        const bodyBaseH = Math.max(1, bodySheet.baseHeightPx);
        const rawRatio = headBaseH / bodyBaseH;
        const is2xHeadOnSmallerBody =
          !hasMetaHeadContract &&
          bodyBaseH <= 142 &&
          headBaseH >= 52 &&
          rawRatio > 0.46;
        const isMatchedPixelDensity =
          !is2xHeadOnSmallerBody && rawRatio >= 0.25 && rawRatio <= 0.76;
        const pxToWorld = baseH / bodyBaseH;
        const useExplicitContractScale =
          hasExplicitHeadMeta || typeof metaHeadScale === 'number';
        const effectiveMetaScale = metaHeadScale ?? 1;
        const headScale = useExplicitContractScale
          ? (baseH * skullTopRatio * effectiveMetaScale * headOffset.scale) / headBaseH
          : isMatchedPixelDensity
            ? pxToWorld * headOffset.scale
            : is2xHeadOnSmallerBody
              ? (baseH / 166) * headOffset.scale
              : (baseH * skullTopRatio * headOffset.scale) / headBaseH;
        const rawHeadH = headSel.frame.h * headScale;
        const headH = Math.max(baseH * 0.22, Math.min(baseH * 1.05, rawHeadH));
        const headW = headH * Math.max(0.35, Math.min(2.0, headSel.frame.aspect));

        const neckNormX = flipX ? 1 - frame.neckXNorm : frame.neckXNorm;
        const neckLocalX = bodyPosX + (neckNormX - 0.5) * worldW;
        const neckLocalY = bodyBottomY + frame.neckYFromBottomNorm * worldH;

        // Anchor relative to the skull top (or explicit meta neck/skull anchors) with 1:1 Studio parity
        const skullH = Math.min(
          headH,
          baseH * skullTopRatio * effectiveMetaScale * headOffset.scale,
        );
        const signedMetaOffsetX =
          headSel.flipX && headSheet.mirrorRightViaFlipX !== false
            ? -metaHeadOffsetX
            : metaHeadOffsetX;
        const totalOffsetX = headOffset.x + signedMetaOffsetX;
        const totalOffsetY = headOffset.y + metaHeadOffsetY;
        const headTopY =
          neckLocalY + skullH * skullTopAboveNeckFactor + totalOffsetY * baseH;
        const headPosY = frame.isFallenPose
          ? bodyBottomY + worldH * 0.62 + totalOffsetY * baseH
          : headTopY - headH * 0.5;
        const headPosX = neckLocalX + totalOffsetX * baseH;

        this.applyFrameToBillboardMesh(headMesh, headSel.frame, headSel.flipX, headW, headH);
        headMesh.position.set(headPosX, headPosY, 0.018);
      }
    }
  }

  private buildBillboardUnitToken(
    unit: CombatUnit,
    spec: UnitBillboardSpriteSpec,
  ): THREE.Group {
    const root = new THREE.Group();
    const spriteUrl = spec.bodyUrl!;

    const fpScale = unit.footprintSize === 3 ? 2.35 : unit.footprintSize === 2 ? 1.72 : 1;

    // Soft dark ground contact shadow (classic Ragnarok oval shadow beneath sprite, proportioned to 70% sprite scale)
    const shadowGeo = new THREE.CircleGeometry(0.33 * fpScale, 28);
    const shadowMat = new THREE.MeshBasicMaterial({
      color: 0x050811,
      transparent: true,
      opacity: 0.44,
      depthWrite: false,
    });
    const shadow = new THREE.Mesh(shadowGeo, shadowMat);
    shadow.rotation.x = -Math.PI / 2;
    shadow.position.y = 0.025;
    root.add(shadow);

    // Crisp faction ring on the tile floor
    const ringColor = unit.isBoss
      ? 0xf59e0b
      : unit.team === 'blue'
        ? 0x38bdf8
        : 0xf43f5e;
    const ringGeo = new THREE.RingGeometry(0.37 * fpScale, 0.43 * fpScale, 32);
    const ringMat = new THREE.MeshBasicMaterial({
      color: ringColor,
      transparent: true,
      opacity: 0.72,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const ring = new THREE.Mesh(ringGeo, ringMat);
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.035;
    root.add(ring);

    // Figure container (participates in lunges, hit shake, stealth translucency & death fade)
    const figureGroup = new THREE.Group();
    figureGroup.name = 'token_figure';
    figureGroup.position.y = 0.14;

    const billboardPivot = new THREE.Group();
    billboardPivot.name = 'billboard_pivot';

    const SPRITE_GLOBAL_SCALE = 0.7; // -30% scale across ALL 2.5D sprites
    const computeBillboardBaseH = (sheet?: AnalyzedSpriteSheet | null): number => {
      if (unit.footprintSize === 3) return 2.15 * SPRITE_GLOBAL_SCALE;
      if (unit.footprintSize === 2) {
        // Wide 2x2 winged/round bosses like Angeling fill their 2x2 footprint majestically
        const aspect = sheet?.previewFrame.aspect ?? 1;
        return (aspect >= 1.35 ? 1.44 : 1.72) * SPRITE_GLOBAL_SCALE;
      }
      if (unit.isBoss) return 1.56 * SPRITE_GLOBAL_SCALE;
      if (spec.bodyMode === 'monster' && sheet && sheet.baseHeightPx > 0 && sheet.baseHeightPx <= 58) {
        return Math.max(0.68, Math.min(1.28, (sheet.baseHeightPx / 70) * 1.38)) * SPRITE_GLOBAL_SCALE;
      }
      return 1.38 * SPRITE_GLOBAL_SCALE;
    };

    const isCompositedVariant = spriteUrl.includes('#');
    const cachedLoadedImg = isCompositedVariant ? getCachedLoadedImage(spriteUrl) : null;
    const makeTextureFromSource = (
      source: HTMLImageElement | HTMLCanvasElement,
      cacheKey = spriteUrl,
    ): THREE.Texture => {
      const existing = this.spriteTextureCache.get(cacheKey);
      if (existing && existing.image === source) return existing;
      if (existing) existing.dispose();
      const tex = new THREE.Texture(source);
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.magFilter =
        this.spriteSmoothing === 'pixelated' ? THREE.NearestFilter : THREE.LinearFilter;
      tex.minFilter =
        this.spriteSmoothing === 'pixelated'
          ? THREE.NearestFilter
          : THREE.LinearMipmapLinearFilter;
      tex.generateMipmaps = this.spriteSmoothing !== 'pixelated';
      if (
        source instanceof HTMLCanvasElement ||
        (source.complete && source.naturalWidth > 0)
      ) {
        tex.needsUpdate = true;
      }
      this.spriteTextureCache.set(cacheKey, tex);
      return tex;
    };

    const cachedBodySheet = getCachedAnalyzedSheet(spriteUrl, spec.bodyMode);
    const baseHeight = computeBillboardBaseH(cachedBodySheet);
    root.userData.baseBillboardHeight = baseHeight;
    root.userData.headOffset = spec.headOffset ?? { x: 0, y: 0, scale: 1 };
    root.userData.headOffsetsByAnim = spec.headOffsetsByAnim ?? {};

    const bodyPlaneGeo = new THREE.PlaneGeometry(1, 1);
    const bodyTex = cachedBodySheet?.processedCanvas
      ? makeTextureFromSource(cachedBodySheet.processedCanvas, `${spriteUrl}::processed`)
      : isCompositedVariant
        ? cachedLoadedImg
          ? makeTextureFromSource(cachedLoadedImg)
          : null
        : this.getOrLoadSpriteTexture(spriteUrl);

    // Calibrated sprite brightness (-30% perceptual luminance vs previous overexposed lighting + emissive)
    const SPRITE_ALBEDO_TINT = 0xb0b0b0;
    const SPRITE_EMISSIVE_INTENSITY = 0.22;
    const SPRITE_ENV_MAP_INTENSITY = 0.28;

    // MeshStandardMaterial with calibrated emissiveMap keeps rich RO colors without overexposure AND supports hit-flash!
    const bodyMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color(SPRITE_ALBEDO_TINT),
      map: bodyTex,
      emissive: new THREE.Color(0xffffff),
      emissiveMap: bodyTex,
      emissiveIntensity: SPRITE_EMISSIVE_INTENSITY,
      envMapIntensity: SPRITE_ENV_MAP_INTENSITY,
      roughness: 0.96,
      metalness: 0.0,
      transparent: true,
      alphaTest: 0.22,
      side: THREE.DoubleSide,
    });

    const spriteMesh = new THREE.Mesh(bodyPlaneGeo, bodyMat);
    spriteMesh.name = 'billboard_sprite_mesh';
    spriteMesh.position.y = baseHeight * 0.5 - 0.06;

    // Slice sprite sheet once (cached globally across all instances of the same URL)
    if (cachedBodySheet && bodyTex) {
      root.userData.bodySheet = cachedBodySheet;
      const f = cachedBodySheet.previewFrame;
      const worldH = baseHeight * Math.max(0.35, Math.min(1.45, f.h / Math.max(1, cachedBodySheet.baseHeightPx)));
      this.applyFrameToBillboardMesh(spriteMesh, f, false, worldH * f.aspect, worldH);
      spriteMesh.visible = true;
    } else {
      // Hide for ~10ms until alpha-island auto-slicer (or Angeling wing compositor) finishes
      spriteMesh.visible = false;
      void analyzeSpriteSheetUrl(spriteUrl, spec.bodyMode).then((sheet) => {
        if (!sheet) return;
        if (sheet.processedCanvas) {
          const procTex = makeTextureFromSource(
            sheet.processedCanvas,
            `${spriteUrl}::processed`,
          );
          bodyMat.map = procTex;
          bodyMat.emissiveMap = procTex;
          bodyMat.needsUpdate = true;
        } else if (isCompositedVariant) {
          const compImg = getCachedLoadedImage(spriteUrl);
          if (compImg) {
            const compTex = makeTextureFromSource(compImg);
            bodyMat.map = compTex;
            bodyMat.emissiveMap = compTex;
            bodyMat.needsUpdate = true;
          }
        }
        const resolvedBaseH = computeBillboardBaseH(sheet);
        root.userData.baseBillboardHeight = resolvedBaseH;
        root.userData.bodySheet = sheet;
        const f = sheet.previewFrame;
        const worldH = resolvedBaseH * Math.max(0.35, Math.min(1.45, f.h / Math.max(1, sheet.baseHeightPx)));
        this.applyFrameToBillboardMesh(spriteMesh, f, false, worldH * f.aspect, worldH);
        spriteMesh.visible = true;
        this.updateBillboardTokenVisual(root, 'idle', 0, undefined, 0);
      });
    }

    billboardPivot.add(spriteMesh);

    // Optional layered Head / Hair billboard mesh for heroes
    if (spec.headUrl && spec.bodyMode === 'body') {
      const headPlaneGeo = new THREE.PlaneGeometry(1, 1);
      const headTex = this.getOrLoadSpriteTexture(spec.headUrl);
      const headMat = new THREE.MeshStandardMaterial({
        color: new THREE.Color(SPRITE_ALBEDO_TINT),
        map: headTex,
        emissive: new THREE.Color(0xffffff),
        emissiveMap: headTex,
        emissiveIntensity: SPRITE_EMISSIVE_INTENSITY,
        envMapIntensity: SPRITE_ENV_MAP_INTENSITY,
        roughness: 0.96,
        metalness: 0.0,
        transparent: true,
        alphaTest: 0.22,
        side: THREE.DoubleSide,
      });
      const headMesh = new THREE.Mesh(headPlaneGeo, headMat);
      headMesh.name = 'billboard_head_mesh';
      headMesh.position.set(0, baseHeight * 0.85, 0.018);

      const cachedHeadSheet = getCachedAnalyzedSheet(
        spec.headUrl,
        'head',
        spec.headAtlasRow,
      );
      if (cachedHeadSheet) {
        root.userData.headSheet = cachedHeadSheet;
        const hf = cachedHeadSheet.previewFrame;
        const initialRatio = cachedHeadSheet.anchors?.skullTopRatio ?? 0.42;
        const initialMetaScale = cachedHeadSheet.anchors?.headScale ?? 1;
        const hScale = baseHeight * initialRatio * initialMetaScale * (spec.headOffset?.scale ?? 1);
        this.applyFrameToBillboardMesh(headMesh, hf, false, hScale * hf.aspect, hScale);
        headMesh.visible = true;
      } else {
        headMesh.visible = false;
        void analyzeSpriteSheetUrl(spec.headUrl, 'head', spec.headAtlasRow).then(
          (sheet) => {
            if (!sheet) return;
            root.userData.headSheet = sheet;
            const hf = sheet.previewFrame;
            const initialRatio = sheet.anchors?.skullTopRatio ?? 0.42;
            const initialMetaScale = sheet.anchors?.headScale ?? 1;
            const hScale = baseHeight * initialRatio * initialMetaScale * (spec.headOffset?.scale ?? 1);
            this.applyFrameToBillboardMesh(headMesh, hf, false, hScale * hf.aspect, hScale);
            headMesh.visible = true;
            this.updateBillboardTokenVisual(root, 'idle', 0, undefined, 0);
          },
        );
      }

      billboardPivot.add(headMesh);
    }

    figureGroup.add(billboardPivot);
    root.add(figureGroup);

    // Status visual indicators matching 3D token node names
    const bulwarkGeo = new THREE.TorusGeometry(0.46, 0.032, 8, 28);
    const bulwarkMat = new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.78,
    });
    const bulwarkNode = new THREE.Mesh(bulwarkGeo, bulwarkMat);
    bulwarkNode.name = 'status_bulwark';
    bulwarkNode.rotation.x = Math.PI / 2;
    bulwarkNode.position.y = 0.34;
    bulwarkNode.visible = false;
    root.add(bulwarkNode);

    const blessedGeo = new THREE.TorusGeometry(0.32, 0.024, 8, 24);
    const blessedMat = new THREE.MeshBasicMaterial({
      color: 0xfacc15,
      transparent: true,
      opacity: 0.86,
    });
    const blessedNode = new THREE.Mesh(blessedGeo, blessedMat);
    blessedNode.name = 'status_blessed';
    blessedNode.rotation.x = Math.PI / 2;
    blessedNode.position.y = baseHeight + 0.14;
    blessedNode.visible = false;
    root.add(blessedNode);

    const markedGeo = new THREE.OctahedronGeometry(0.11, 0);
    const markedMat = new THREE.MeshBasicMaterial({ color: 0xf97316 });
    const markedNode = new THREE.Mesh(markedGeo, markedMat);
    markedNode.name = 'status_marked';
    markedNode.position.y = baseHeight + 0.28;
    markedNode.visible = false;
    root.add(markedNode);

    return root;
  }

  public syncUnits(
    units: CombatUnit[],
    activeUnitId?: string,
    emitProjection = true,
  ): void {
    this.trackedUnits = units;
    this.lastActiveUnitId = activeUnitId;
    const activeOrCorpseIds = new Set(
      units.filter((u) => u.alive).map((u) => u.id),
    );
    const unitById = new Map(units.map((u) => [u.id, u]));

    // If resetting arena (no units), clear any ongoing death fade-outs immediately
    if (units.length === 0) {
      for (const [id, dying] of this.dyingUnits.entries()) {
        this.unitsGroup.remove(dying.mesh);
        disposeObjectTree(dying.mesh);
        this.dyingUnits.delete(id);
      }
    }

    // Transition newly slain non-corpse units into a 1s fade-out, or immediately dispose stale meshes
    for (const [id, mesh] of this.unitMeshes.entries()) {
      if (!activeOrCorpseIds.has(id)) {
        if (this.moveAnim && this.moveAnim.unitId === id) {
          this.moveAnim = null;
        }
        const fpMarker = this.unitFootprintMarkers.get(id);
        if (fpMarker) {
          this.unitsGroup.remove(fpMarker);
          disposeObjectTree(fpMarker);
          this.unitFootprintMarkers.delete(id);
        }
        this.unitMeshes.delete(id);
        this.unitReactions.delete(id);
        this.attackerLunges.delete(id);
        this.unitActionAnims.delete(id);
        this.hitFlashTimers.delete(id);

        const record = unitById.get(id);
        if (record && !record.alive) {
          // Hide floating status rings/marks during death fade-out
          for (const nodeName of ['status_bulwark', 'status_blessed', 'status_marked']) {
            const node = mesh.getObjectByName(nodeName);
            if (node) node.visible = false;
          }
          // Immediately snap 2.5D billboard sprite to its authentic RO fallen/dead pose
          if (mesh.userData.billboardPivot) {
            this.updateBillboardTokenVisual(mesh, 'dead', 0, 1, 0);
          }
          const materials: Array<{ mat: THREE.Material; baseOpacity: number }> = [];
          mesh.traverse((obj) => {
            if (obj instanceof THREE.Mesh) {
              const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
              for (const m of mats) {
                if (m) {
                  const baseOpacity = m.opacity ?? 1;
                  m.transparent = true;
                  m.depthWrite = false;
                  materials.push({ mat: m, baseOpacity });
                }
              }
            }
          });
          this.dyingUnits.set(id, {
            mesh,
            elapsed: 0,
            duration: 1.0,
            materials,
          });
        } else {
          this.unitsGroup.remove(mesh);
          disposeObjectTree(mesh);
        }
      }
    }

    for (const u of units) {
      if (!u.alive) continue;
      const isCorpse = false;
      const fpSize: 1 | 2 | 3 = u.footprintSize === 3 ? 3 : u.footprintSize === 2 ? 2 : 1;
      const baseFpScale = fpSize === 3 ? 2.28 : fpSize === 2 ? 1.62 : 1;
      const unitScale = Math.max(u.visualScale ?? 1, baseFpScale);
      const activeTempImbue =
        (u.status.tempImbueTurns ?? 0) > 0 ? u.status.tempImbueElement : undefined;
      const resolvedSpec =
        this.arenaRenderMode === 'billboard_25d' && this.spriteResolver
          ? this.spriteResolver(u)
          : null;
      const hasBillboard = Boolean(resolvedSpec && resolvedSpec.bodyUrl);
      const renderTag = hasBillboard
        ? `25d|${this.spriteSmoothing}|${resolvedSpec!.bodyMode}|${resolvedSpec!.bodyUrl}|${resolvedSpec!.headUrl ?? ''}|r${resolvedSpec!.headAtlasRow ?? ''}`
        : '3d';
      const meshSig = `${renderTag}_${u.unitClass}_${u.team}_${u.profession ?? ''}_${u.gender ?? 'male'}_${u.headSpriteId ?? ''}_${u.loadout.mainHand}_${u.loadout.offHand}_${u.loadout.armor}_${u.loadout.helmet ?? 'none'}_${u.loadout.mainHandRefine ?? 0}_${u.loadout.armorRefine ?? 0}_${u.loadout.mainHandRarity ?? 'common'}_${u.loadout.armorRarity ?? 'common'}_${u.loadout.imbuedElement ?? ''}_${activeTempImbue ?? ''}_${u.monsterSubclass ?? ''}_${unitScale}_${fpSize}`;
      let token = this.unitMeshes.get(u.id);
      if (token && token.userData.meshSig !== meshSig) {
        this.unitsGroup.remove(token);
        disposeObjectTree(token);
        this.unitMeshes.delete(u.id);
        token = undefined;
      }
      if (token && hasBillboard && resolvedSpec) {
        token.userData.headOffset = resolvedSpec.headOffset ?? { x: 0, y: 0, scale: 1 };
        token.userData.headOffsetsByAnim = resolvedSpec.headOffsetsByAnim ?? {};
      }
      if (!token) {
        token = hasBillboard
          ? this.buildBillboardUnitToken(u, resolvedSpec!)
          : buildUnitTokenMesh(
              u.unitClass,
              u.team,
              this.textures,
              u.monsterSubclass,
              u.profession,
              u.loadout,
              activeTempImbue,
            );
        token.userData.meshSig = meshSig;
        if (unitScale !== 1) {
          token.scale.setScalar(unitScale);
        }
        this.footprintAnchorToWorld(u.x, u.z, fpSize, token.position);
        token.rotation.y = u.facing;

        // Deterministic per-unit idle animation phase offset + cached sub-part refs (Zero-GC render loop)
        let phaseSeed = 0;
        for (let i = 0; i < u.id.length; i++) {
          phaseSeed = (phaseSeed * 31 + u.id.charCodeAt(i)) % 628;
        }
        token.userData.idlePhase = phaseSeed / 100;
        token.userData.billboardPivot = token.getObjectByName('billboard_pivot') ?? null;
        token.userData.billboardMesh = token.getObjectByName('billboard_sprite_mesh') ?? null;
        token.userData.billboardHeadMesh = token.getObjectByName('billboard_head_mesh') ?? null;
        token.userData.animUpperBody = token.getObjectByName('token_upper_body') ?? null;
        token.userData.animCape = token.getObjectByName('token_cape') ?? null;
        token.userData.animRightArm = token.getObjectByName('token_right_arm') ?? null;
        token.userData.animHalo = token.getObjectByName('token_halo') ?? null;
        token.userData.animOrb = token.getObjectByName('cleric_orb') ?? null;
        token.userData.animMark = token.getObjectByName('status_marked') ?? null;
        token.userData.cargoPack = token.getObjectByName('token_cargo_pack') ?? null;

        // Cache figure materials so hit flash & stealth opacity can animate cleanly per-unit
        const flashMaterials: CachedFlashMat[] = [];
        const opacityMaterials: Array<{
          mat: THREE.Material;
          baseOpacity: number;
          baseTransparent: boolean;
        }> = [];
        const fig = token.getObjectByName('token_figure');
        if (fig) {
          token.userData.baseFigScaleY = fig.scale.y;
          fig.traverse((obj) => {
            if (obj instanceof THREE.Mesh) {
              const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
              for (const m of mats) {
                if (!m) continue;
                opacityMaterials.push({
                  mat: m,
                  baseOpacity: m.opacity ?? 1,
                  baseTransparent: m.transparent,
                });
                if (m instanceof THREE.MeshStandardMaterial) {
                  flashMaterials.push({
                    mat: m,
                    baseEmissive: m.emissive.clone(),
                    baseIntensity: m.emissiveIntensity,
                  });
                }
              }
            }
          });
        }
        token.userData.unitId = u.id;
        token.userData.flashMaterials = flashMaterials;
        token.userData.opacityMaterials = opacityMaterials;
        this.unitsGroup.add(token);
        this.unitMeshes.set(u.id, token);
      }

      // If not currently executing a stepped path animation, update target pos smoothly (supports 20 Hz continuous rt worldX/worldZ)
      if (!this.moveAnim || this.moveAnim.unitId !== u.id) {
        const wx = u.rt ? u.rt.worldX : u.x;
        const wz = u.rt ? u.rt.worldZ : u.z;
        const targetPos = this.footprintAnchorToWorld(wx, wz, fpSize, _vec3A);
        if (token.userData.targetPos instanceof THREE.Vector3) {
          token.userData.targetPos.copy(targetPos);
        } else {
          token.userData.targetPos = targetPos.clone();
        }
        token.userData.targetFacing = u.facing;
        token.userData.rtDriven = Boolean(u.rt);
        token.userData.rtIsMoving = Boolean(u.rt?.isMoving);
      }

      token.userData.isCorpse = isCorpse;
      if (isCorpse) {
        token.userData.rtIsMoving = false;
        this.unitReactions.delete(u.id);
        this.attackerLunges.delete(u.id);
        this.unitActionAnims.delete(u.id);
        this.hitFlashTimers.delete(u.id);
      }

      // Maintain grid-aligned tactical footprint border for 2x2 Grande and 3x3 Enorme living units
      const existingMarker = this.unitFootprintMarkers.get(u.id);
      if (!isCorpse && (fpSize === 2 || fpSize === 3)) {
        const wantSig = `${fpSize}_${u.isBoss ? 'b' : 'e'}`;
        if (!existingMarker || existingMarker.userData.footprintSig !== wantSig) {
          if (existingMarker) {
            this.unitsGroup.remove(existingMarker);
            disposeObjectTree(existingMarker);
          }
          const marker = this.buildFootprintMarker(fpSize, Boolean(u.isBoss));
          marker.position.copy(token.position);
          this.unitsGroup.add(marker);
          this.unitFootprintMarkers.set(u.id, marker);
        } else if (!this.moveAnim || this.moveAnim.unitId !== u.id) {
          existingMarker.position.copy(token.position);
        }
      } else if (existingMarker) {
        this.unitsGroup.remove(existingMarker);
        disposeObjectTree(existingMarker);
        this.unitFootprintMarkers.delete(u.id);
      }

      // Toggle strapped extraction cargo pack on back when unit carries cargo
      const cargoPack = token.userData.cargoPack as THREE.Object3D | null | undefined;
      if (cargoPack) {
        cargoPack.visible = !isCorpse && (u.cargoCarriedCount ?? 0) > 0;
      }

      // Apply standing vs fallen corpse posture and stealth/corpse translucency cleanly
      const figNode = token.getObjectByName('token_figure');
      if (figNode) {
        const baseScaleY = (token.userData.baseFigScaleY as number | undefined) ?? 1;
        if (isCorpse) {
          figNode.scale.y = baseScaleY * 0.85;
          figNode.position.y = 0.04;
          figNode.rotation.x = Math.PI * 0.42;
          figNode.rotation.z = 0;
        } else {
          figNode.scale.y = baseScaleY;
          figNode.position.y = 0.14;
          figNode.rotation.x = 0;
        }
      }
      if (isCorpse && token.userData.billboardPivot) {
        this.updateBillboardTokenVisual(token, 'dead', 0, 1, 0);
      }
      const opacityMats = token.userData.opacityMaterials as
        | Array<{ mat: THREE.Material; baseOpacity: number; baseTransparent: boolean }>
        | undefined;
      if (opacityMats) {
        const isHidden = !isCorpse && (u.status.hiddenTurns ?? 0) > 0;
        for (const entry of opacityMats) {
          if (isCorpse) {
            entry.mat.transparent = true;
            entry.mat.opacity = entry.baseOpacity * 0.56;
          } else if (isHidden) {
            entry.mat.transparent = true;
            entry.mat.opacity = entry.baseOpacity * 0.28;
          } else {
            entry.mat.transparent = entry.baseTransparent;
            entry.mat.opacity = entry.baseOpacity;
          }
        }
      }

      // Toggle status visual indicators (hidden on corpses)
      const bulwarkNode = token.getObjectByName('status_bulwark');
      if (bulwarkNode) {
        bulwarkNode.visible =
          !isCorpse &&
          (u.status.bulwarkTurns > 0 ||
            u.status.guardStanceTurns > 0 ||
            u.status.shieldBlockActive ||
            u.status.fortressTurns > 0 ||
            u.status.vigorTurns > 0 ||
            u.status.magicShieldTurns > 0 ||
            u.status.preparedReaction);
      }
      const blessedNode = token.getObjectByName('status_blessed');
      if (blessedNode) {
        blessedNode.visible =
          !isCorpse &&
          (u.status.blessedTurns > 0 ||
            u.status.blessingTurns > 0 ||
            u.status.agiUpTurns > 0 ||
            u.status.concentrateTurns > 0);
      }
      const markedNode = token.getObjectByName('status_marked');
      if (markedNode) markedNode.visible = Boolean(u.status.markedByUnitId);

      // Territorial passive indicator ring (cool muted slate ring while territorial monster is not yet engaged)
      const isPassiveTerritorial =
        u.isMonster && u.aiProfile === 'territorial' && !u.territorialEngaged;
      let passiveRing = token.userData.passiveRing as THREE.Mesh | undefined;
      if (isPassiveTerritorial && !passiveRing) {
        const ringGeo = new THREE.RingGeometry(0.36, 0.43, 28);
        ringGeo.rotateX(-Math.PI / 2);
        const ringMat = new THREE.MeshBasicMaterial({
          color: 0x94a3b8,
          transparent: true,
          opacity: 0.55,
          depthWrite: false,
          side: THREE.DoubleSide,
        });
        passiveRing = new THREE.Mesh(ringGeo, ringMat);
        passiveRing.position.y = 0.035;
        token.add(passiveRing);
        token.userData.passiveRing = passiveRing;
      }
      if (passiveRing) {
        passiveRing.visible = isPassiveTerritorial;
      }
    }

    // Active / Inspected halo & floating 3D Turn Arrow (arrow hidden in 20 Hz real-time mode)
    const isRealtimeMode = units.some((u) => Boolean(u.rt));
    const activeUnit = units.find((u) => u.id === activeUnitId && u.alive);
    if (activeUnit) {
      this.activeHalo.visible = true;
      const hex = activeUnit.team === 'blue' ? 0x38bdf8 : 0xf97316;
      this.activeHalo.traverse((obj) => {
        if (obj instanceof THREE.Mesh && obj.material instanceof THREE.MeshBasicMaterial) {
          obj.material.color.setHex(hex);
        }
      });
      const activeFp = activeUnit.footprintSize === 3 ? 3 : activeUnit.footprintSize === 2 ? 2 : 1;
      const activeScale = Math.max(
        activeUnit.visualScale ?? 1,
        activeFp === 3 ? 2.28 : activeFp === 2 ? 1.62 : 1,
      );
      this.activeHalo.scale.setScalar(activeFp === 3 ? 2.55 : activeFp === 2 ? 1.75 : 1);
      const ax = activeUnit.rt ? activeUnit.rt.worldX : activeUnit.x;
      const az = activeUnit.rt ? activeUnit.rt.worldZ : activeUnit.z;
      this.footprintAnchorToWorld(ax, az, activeFp, _vec3A);
      this.activeHalo.position.set(_vec3A.x, _vec3A.y + 0.03, _vec3A.z);

      if (isRealtimeMode) {
        this.turnArrow.visible = false;
        this.turnArrowActive = false;
      } else {
        this.turnArrowTarget.set(_vec3A.x, _vec3A.y + 1.52 + (activeScale - 1) * 0.92, _vec3A.z);
        if (!this.turnArrowActive) {
          this.turnArrow.position.copy(this.turnArrowTarget);
          this.turnArrowActive = true;
        }
        this.turnArrow.visible = true;
        const cone = this.turnArrow.getObjectByName('turn_arrow_cone') as THREE.Mesh | undefined;
        if (cone && cone.material instanceof THREE.MeshStandardMaterial) {
          cone.material.color.setHex(hex);
          cone.material.emissive.setHex(activeUnit.team === 'blue' ? 0x0284c7 : 0xea580c);
        }
      }
    } else {
      this.activeHalo.visible = false;
      this.turnArrow.visible = false;
      this.turnArrowActive = false;
    }

    if (emitProjection) {
      this.emitProjectedPositions(false);
    }
  }

  public syncContractObjects(
    contractRuntime?: CombatContractRuntime | null,
    units: CombatUnit[] = [],
    objectiveRuntime?: CombatObjectiveRuntime | null,
  ): void {
    while (this.contractGroup.children.length > 0) {
      const child = this.contractGroup.children.pop()!;
      disposeObjectTree(child);
    }

    // 0. Canonical Objective Zones (Defesa de Ponto, Retirada, Evacuação, Caçada)
    if (objectiveRuntime && objectiveRuntime.zoneTiles.length > 0) {
      const skipEscapeBecauseContractDrawsIt =
        objectiveRuntime.zoneKind === 'escape_edge' &&
        Boolean(contractRuntime && contractRuntime.safeZoneTiles.length > 0);
      if (!skipEscapeBecauseContractDrawsIt) {
        const fillHex =
          objectiveRuntime.zoneKind === 'control_point'
            ? 0x2563eb
            : objectiveRuntime.zoneKind === 'hunt_exit'
              ? 0xd97706
              : 0x10b981;
        const borderHex =
          objectiveRuntime.zoneKind === 'control_point'
            ? 0xf4cc6c
            : objectiveRuntime.zoneKind === 'hunt_exit'
              ? 0xfb7185
              : 0x34d399;
        for (const tile of objectiveRuntime.zoneTiles) {
          const pos = this.gridToWorld(tile.x, tile.z, new THREE.Vector3());
          const pad = new THREE.Mesh(
            new THREE.PlaneGeometry(0.88, 0.88),
            new THREE.MeshBasicMaterial({
              color: fillHex,
              transparent: true,
              opacity: 0.32,
              side: THREE.DoubleSide,
              depthWrite: false,
            }),
          );
          pad.rotation.x = -Math.PI / 2;
          pad.position.set(pos.x, pos.y + 0.024, pos.z);
          this.contractGroup.add(pad);

          const border = new THREE.Mesh(
            new THREE.RingGeometry(0.36, 0.44, 4),
            new THREE.MeshBasicMaterial({
              color: borderHex,
              transparent: true,
              opacity: 0.88,
              side: THREE.DoubleSide,
              depthWrite: false,
            }),
          );
          border.rotation.x = -Math.PI / 2;
          border.rotation.z = Math.PI / 4;
          border.position.set(pos.x, pos.y + 0.032, pos.z);
          this.contractGroup.add(border);
        }
      }
    }

    // 0b. Hunt Fugitive target ring (Caçada)
    if (objectiveRuntime?.id === 'hunt' && objectiveRuntime.huntTargetUnitId) {
      const fugitive = units.find((u) => u.id === objectiveRuntime.huntTargetUnitId && u.alive);
      if (fugitive) {
        const fx = fugitive.rt?.worldX ?? fugitive.x;
        const fz = fugitive.rt?.worldZ ?? fugitive.z;
        const pos = this.gridToWorld(fx, fz, new THREE.Vector3());
        const halo = new THREE.Mesh(
          new THREE.RingGeometry(0.42, 0.54, 28),
          new THREE.MeshBasicMaterial({
            color: 0xf4cc6c,
            side: THREE.DoubleSide,
            transparent: true,
            opacity: 0.92,
            depthWrite: false,
          }),
        );
        halo.rotation.x = -Math.PI / 2;
        halo.position.set(pos.x, pos.y + 0.04, pos.z);
        this.contractGroup.add(halo);
      }
    }

    if (!contractRuntime) return;

    // 1. Safe Zone emerald extraction/escort pads
    for (const tile of contractRuntime.safeZoneTiles) {
      const pos = this.gridToWorld(tile.x, tile.z, new THREE.Vector3());
      const pad = new THREE.Mesh(
        new THREE.PlaneGeometry(0.86, 0.86),
        new THREE.MeshBasicMaterial({
          color: 0x10b981,
          transparent: true,
          opacity: 0.34,
          side: THREE.DoubleSide,
          depthWrite: false,
        }),
      );
      pad.rotation.x = -Math.PI / 2;
      pad.position.set(pos.x, pos.y + 0.025, pos.z);
      this.contractGroup.add(pad);

      const border = new THREE.Mesh(
        new THREE.RingGeometry(0.36, 0.44, 4),
        new THREE.MeshBasicMaterial({
          color: 0x34d399,
          transparent: true,
          opacity: 0.85,
          side: THREE.DoubleSide,
          depthWrite: false,
        }),
      );
      border.rotation.x = -Math.PI / 2;
      border.rotation.z = Math.PI / 4;
      border.position.set(pos.x, pos.y + 0.032, pos.z);
      this.contractGroup.add(border);
    }

    // 2. Uncollected Extraction Cargo packages (gold supply crates)
    for (const node of contractRuntime.cargoNodes ?? []) {
      if (node.collected || node.destroyed) continue;
      const pos = this.gridToWorld(node.x, node.z, new THREE.Vector3());
      const g = new THREE.Group();
      const box = new THREE.Mesh(
        new THREE.BoxGeometry(0.46, 0.36, 0.46),
        new THREE.MeshStandardMaterial({
          color: 0xd97706,
          emissive: 0x92400e,
          emissiveIntensity: 0.45,
          roughness: 0.45,
          metalness: 0.35,
        }),
      );
      box.position.y = 0.18;
      box.castShadow = true;
      g.add(box);
      const strap = new THREE.Mesh(
        new THREE.BoxGeometry(0.49, 0.08, 0.14),
        new THREE.MeshStandardMaterial({ color: 0xfef08a, metalness: 0.7, roughness: 0.25 }),
      );
      strap.position.y = 0.26;
      g.add(strap);
      const ring = new THREE.Mesh(
        new THREE.RingGeometry(0.34, 0.42, 24),
        new THREE.MeshBasicMaterial({
          color: 0xfbbf24,
          side: THREE.DoubleSide,
          transparent: true,
          opacity: 0.85,
          depthWrite: false,
        }),
      );
      ring.rotation.x = -Math.PI / 2;
      ring.position.y = 0.03;
      g.add(ring);
      g.position.copy(pos);
      this.contractGroup.add(g);
    }

    // 3. Undestroyed Sabotage Targets (crimson egg/crystal spires)
    for (const target of contractRuntime.sabotageTargets ?? []) {
      if (target.destroyed) continue;
      const pos = this.gridToWorld(target.x, target.z, new THREE.Vector3());
      const g = new THREE.Group();
      const spire = new THREE.Mesh(
        new THREE.OctahedronGeometry(0.34, 0),
        new THREE.MeshStandardMaterial({
          color: 0xf43f5e,
          emissive: 0x9f1239,
          emissiveIntensity: 0.75,
          roughness: 0.25,
          metalness: 0.4,
        }),
      );
      spire.scale.set(0.85, 1.45, 0.85);
      spire.position.y = 0.52;
      spire.castShadow = true;
      g.add(spire);
      const ring = new THREE.Mesh(
        new THREE.RingGeometry(0.36, 0.45, 24),
        new THREE.MeshBasicMaterial({
          color: 0xfb7185,
          side: THREE.DoubleSide,
          transparent: true,
          opacity: 0.88,
          depthWrite: false,
        }),
      );
      ring.rotation.x = -Math.PI / 2;
      ring.position.y = 0.03;
      g.add(ring);
      g.position.copy(pos);
      this.contractGroup.add(g);
    }

    // 4. Undestroyed Defense Supply Crates (fortified amber crates)
    for (const crate of contractRuntime.defenseCrates ?? []) {
      if (crate.destroyed) continue;
      const pos = this.gridToWorld(crate.x, crate.z, new THREE.Vector3());
      const g = new THREE.Group();
      const crateMesh = new THREE.Mesh(
        new THREE.BoxGeometry(0.62, 0.52, 0.62),
        new THREE.MeshStandardMaterial({
          color: 0xb45309,
          emissive: 0x78350f,
          emissiveIntensity: 0.35,
          roughness: 0.6,
          metalness: 0.25,
        }),
      );
      crateMesh.position.y = 0.26;
      crateMesh.castShadow = true;
      g.add(crateMesh);
      const ring = new THREE.Mesh(
        new THREE.RingGeometry(0.38, 0.46, 24),
        new THREE.MeshBasicMaterial({
          color: 0x38bdf8,
          side: THREE.DoubleSide,
          transparent: true,
          opacity: 0.85,
          depthWrite: false,
        }),
      );
      ring.rotation.x = -Math.PI / 2;
      ring.position.y = 0.03;
      g.add(ring);
      g.position.copy(pos);
      this.contractGroup.add(g);
    }

    // 5. Golden escort halo under living allied NPCs
    for (const npc of units) {
      if (!npc.alive || !npc.isEscortNpc) continue;
      const pos = this.gridToWorld(npc.x, npc.z, new THREE.Vector3());
      const ring = new THREE.Mesh(
        new THREE.RingGeometry(0.42, 0.5, 28),
        new THREE.MeshBasicMaterial({
          color: npc.npcRescued ? 0x34d399 : 0xfbbf24,
          side: THREE.DoubleSide,
          transparent: true,
          opacity: 0.9,
          depthWrite: false,
        }),
      );
      ring.rotation.x = -Math.PI / 2;
      ring.position.set(pos.x, pos.y + 0.035, pos.z);
      this.contractGroup.add(ring);
    }

    // 6. Rescue enemy-half alert perimeter line (amber before alert, crimson once triggered)
    if (contractRuntime.kind === 'rescue' && this.mapWidth >= 2 && this.mapHeight >= 2) {
      const splitVertical = this.mapHeight > this.mapWidth;
      const axisLen = splitVertical ? this.mapHeight : this.mapWidth;
      const midline = Math.floor(axisLen / 2);
      const alarmed = Boolean(contractRuntime.rescueAlarmTriggered);
      const lineColor = alarmed ? 0xef4444 : 0xf59e0b;
      const lineOpacity = alarmed ? 0.52 : 0.88;
      const edgeOpacity = alarmed ? 0.1 : 0.22;
      const halfX = (this.mapWidth - 1) / 2;
      const halfZ = (this.mapHeight - 1) / 2;

      if (!splitVertical) {
        const borderWorldX = midline - this.mapWidth / 2;
        for (let gz = 0; gz < this.mapHeight; gz++) {
          const yLeft = this.getTileTopY(Math.max(0, midline - 1), gz);
          const yRight = this.getTileTopY(Math.min(this.mapWidth - 1, midline), gz);
          const topY = Math.max(yLeft, yRight) + 0.04;
          const worldZ = gz - halfZ;

          const strip = new THREE.Mesh(
            new THREE.PlaneGeometry(0.11, 0.94),
            new THREE.MeshBasicMaterial({
              color: lineColor,
              transparent: true,
              opacity: lineOpacity,
              side: THREE.DoubleSide,
              depthWrite: false,
            }),
          );
          strip.rotation.x = -Math.PI / 2;
          strip.position.set(borderWorldX, topY, worldZ);
          this.contractGroup.add(strip);

          // Subtle edge tint inside the first enemy-half column so crossing is unmistakable
          const edgeGlow = new THREE.Mesh(
            new THREE.PlaneGeometry(0.24, 0.94),
            new THREE.MeshBasicMaterial({
              color: lineColor,
              transparent: true,
              opacity: edgeOpacity,
              side: THREE.DoubleSide,
              depthWrite: false,
            }),
          );
          edgeGlow.rotation.x = -Math.PI / 2;
          edgeGlow.position.set(borderWorldX + 0.18, yRight + 0.028, worldZ);
          this.contractGroup.add(edgeGlow);
        }
      } else {
        const borderWorldZ = midline - this.mapHeight / 2;
        for (let gx = 0; gx < this.mapWidth; gx++) {
          const yTop = this.getTileTopY(gx, Math.max(0, midline - 1));
          const yBot = this.getTileTopY(gx, Math.min(this.mapHeight - 1, midline));
          const topY = Math.max(yTop, yBot) + 0.04;
          const worldX = gx - halfX;

          const strip = new THREE.Mesh(
            new THREE.PlaneGeometry(0.94, 0.11),
            new THREE.MeshBasicMaterial({
              color: lineColor,
              transparent: true,
              opacity: lineOpacity,
              side: THREE.DoubleSide,
              depthWrite: false,
            }),
          );
          strip.rotation.x = -Math.PI / 2;
          strip.position.set(worldX, topY, borderWorldZ);
          this.contractGroup.add(strip);

          const edgeGlow = new THREE.Mesh(
            new THREE.PlaneGeometry(0.94, 0.24),
            new THREE.MeshBasicMaterial({
              color: lineColor,
              transparent: true,
              opacity: edgeOpacity,
              side: THREE.DoubleSide,
              depthWrite: false,
            }),
          );
          edgeGlow.rotation.x = -Math.PI / 2;
          edgeGlow.position.set(worldX, yBot + 0.028, borderWorldZ + 0.18);
          this.contractGroup.add(edgeGlow);
        }
      }
    }
  }

  public animateUnitMove(
    unitId: string,
    path: GridCoord[],
    onStep?: () => void,
    onDone?: () => void,
  ): void {
    const token = this.unitMeshes.get(unitId);
    if (!token || path.length === 0) {
      onDone?.();
      return;
    }
    const movingUnit = this.trackedUnits.find((u) => u.id === unitId);
    const fpSize = movingUnit?.footprintSize ?? 1;
    const waypoints = [token.position.clone()];
    for (const c of path) {
      waypoints.push(this.footprintAnchorToWorld(c.x, c.z, fpSize, new THREE.Vector3()));
    }
    this.moveAnim = {
      unitId,
      waypoints,
      currentSeg: 0,
      segProgress: 0,
      onStep,
      onDone,
    };
  }

  public setHighlights(hl: HighlightState): void {
    for (const [key, entry] of this.tileMeshes.entries()) {
      const isHovered =
        hl.hoveredTile && `${hl.hoveredTile.x},${hl.hoveredTile.z}` === key;

      let stateKey = 'normal';
      if (hl.blastTiles.has(key)) {
        stateKey = isHovered ? 'blastHover' : 'blast';
      } else if (hl.attackTiles.has(key)) {
        stateKey = isHovered ? 'attackHover' : 'attack';
      } else if (hl.healTiles.has(key)) {
        stateKey = isHovered ? 'healHover' : 'heal';
      } else if (hl.moveTiles.has(key)) {
        stateKey = isHovered ? 'moveHover' : 'move';
      } else if (isHovered) {
        stateKey = 'hover';
      }

      const targetMat = this.getTileMaterial(
        entry.biome,
        entry.variant,
        entry.scorchMark,
        entry.isIce,
        entry.isFire,
        entry.isThrone,
        stateKey,
        entry.isTrail,
        entry.isWaterCanal,
      );
      if (entry.mesh.material !== targetMat) {
        entry.mesh.material = targetMat;
      }
    }

    // Update path preview line
    if (this.pathLine) {
      this.highlightGroup.remove(this.pathLine);
      this.pathLine.geometry.dispose();
      (this.pathLine.material as THREE.Material).dispose();
      this.pathLine = null;
    }

    if (hl.pathPreview.length >= 2) {
      const pts = hl.pathPreview.map((c) => {
        const w = this.gridToWorld(c.x, c.z, new THREE.Vector3());
        w.y += 0.08;
        return w;
      });
      const geo = new THREE.BufferGeometry().setFromPoints(pts);
      const mat = new THREE.LineBasicMaterial({
        color: 0x7dd3fc,
        transparent: true,
        opacity: 0.92,
      });
      this.pathLine = new THREE.Line(geo, mat);
      this.highlightGroup.add(this.pathLine);
    }
  }

  public setAimLine(aim: AimLineState | null): void {
    if (this.aimLine) {
      this.vfxGroup.remove(this.aimLine);
      this.aimLine.geometry.dispose();
      (this.aimLine.material as THREE.Material).dispose();
      this.aimLine = null;
    }
    if (this.aimTargetRing) {
      this.vfxGroup.remove(this.aimTargetRing);
      this.aimTargetRing.geometry.dispose();
      (this.aimTargetRing.material as THREE.Material).dispose();
      this.aimTargetRing = null;
    }

    if (!aim || (aim.from.x === aim.to.x && aim.from.z === aim.to.z)) return;

    const fromWorld = this.gridToWorld(aim.from.x, aim.from.z, new THREE.Vector3());
    const toWorld = this.gridToWorld(aim.to.x, aim.to.z, new THREE.Vector3());
    const toBaseY = toWorld.y;
    fromWorld.y += 0.56;
    toWorld.y += 0.44;

    const colorHex =
      aim.status === 'clear'
        ? 0x34d399
        : aim.status === 'half'
          ? 0xfbbf24
          : 0xf43f5e;

    const mid = new THREE.Vector3().lerpVectors(fromWorld, toWorld, 0.5);
    mid.y += aim.status === 'blocked' ? 0.05 : 0.24;

    const curve = new THREE.QuadraticBezierCurve3(fromWorld, mid, toWorld);
    const pts = curve.getPoints(18);
    const geo = new THREE.BufferGeometry().setFromPoints(pts);

    if (aim.status === 'blocked') {
      const mat = new THREE.LineDashedMaterial({
        color: colorHex,
        dashSize: 0.22,
        gapSize: 0.14,
        transparent: true,
        opacity: 0.9,
      });
      this.aimLine = new THREE.Line(geo, mat);
      this.aimLine.computeLineDistances();
    } else {
      const mat = new THREE.LineBasicMaterial({
        color: colorHex,
        transparent: true,
        opacity: 0.88,
      });
      this.aimLine = new THREE.Line(geo, mat);
    }
    this.vfxGroup.add(this.aimLine);

    const ringGeo = new THREE.RingGeometry(0.34, 0.43, 24);
    ringGeo.rotateX(-Math.PI / 2);
    const ringMat = new THREE.MeshBasicMaterial({
      color: colorHex,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.85,
      depthWrite: false,
    });
    this.aimTargetRing = new THREE.Mesh(ringGeo, ringMat);
    this.aimTargetRing.position.set(toWorld.x, toBaseY + 0.04, toWorld.z);
    this.vfxGroup.add(this.aimTargetRing);
  }

  public syncIntentOverlay(
    units: CombatUnit[],
    enabled: boolean,
    pinnedUnitId?: string,
  ): void {
    // Clean up previous frame's intent geometry & materials
    while (this.intentOverlayGroup.children.length > 0) {
      const child = this.intentOverlayGroup.children[0];
      this.intentOverlayGroup.remove(child);
      if (child instanceof THREE.Line || child instanceof THREE.Mesh) {
        child.geometry.dispose();
        if (Array.isArray(child.material)) {
          child.material.forEach((m) => m.dispose());
        } else {
          (child.material as THREE.Material).dispose();
        }
      }
    }

    if (!enabled) return;

    const aliveById = new Map<string, CombatUnit>();
    for (const u of units) {
      if (u.alive) aliveById.set(u.id, u);
    }

    const colorForIntent = (kind: string): number => {
      switch (kind) {
        case 'attack':
          return 0xf87171; // rose-red: attack
        case 'cast':
          return 0xfbbf24; // amber-gold: casting / skill
        case 'heal_support':
          return 0x34d399; // emerald: heal / support / buff
        case 'move':
          return 0x38bdf8; // sky-blue: tactical movement
        default:
          return 0x94a3b8;
      }
    };

    for (const u of units) {
      if (!u.alive || !u.rt) continue;
      const kind = u.rt.intentKind;
      if (!kind || kind === 'idle') continue;

      const fromGx = u.rt.worldX ?? u.x;
      const fromGz = u.rt.worldZ ?? u.z;
      const fromWorld = this.footprintAnchorToWorld(
        fromGx,
        fromGz,
        u.footprintSize ?? 1,
        new THREE.Vector3(),
      );

      let toWorld: THREE.Vector3 | null = null;
      let toBaseY = 0;

      if (u.rt.intentTargetId && u.rt.intentTargetId !== u.id) {
        const targetUnit = aliveById.get(u.rt.intentTargetId);
        if (targetUnit) {
          toWorld = this.footprintAnchorToWorld(
            targetUnit.rt?.worldX ?? targetUnit.x,
            targetUnit.rt?.worldZ ?? targetUnit.z,
            targetUnit.footprintSize ?? 1,
            new THREE.Vector3(),
          );
          toBaseY = toWorld.y;
        }
      }

      if (!toWorld && u.rt.intentTargetCoord) {
        toWorld = this.gridToWorld(
          u.rt.intentTargetCoord.x,
          u.rt.intentTargetCoord.z,
          new THREE.Vector3(),
        );
        toBaseY = toWorld.y;
      }

      if (!toWorld) continue;

      const horizDist = Math.hypot(toWorld.x - fromWorld.x, toWorld.z - fromWorld.z);
      if (horizDist < 0.16) continue;

      fromWorld.y += 0.56;
      toWorld.y += 0.36;

      const isPinned = Boolean(pinnedUnitId && pinnedUnitId === u.id);
      const baseOpacity = pinnedUnitId
        ? isPinned
          ? 0.96
          : 0.32
        : u.team === 'blue'
          ? 0.78
          : 0.56;
      const colorHex = colorForIntent(kind);

      const mid = new THREE.Vector3().lerpVectors(fromWorld, toWorld, 0.5);
      mid.y += kind === 'cast' ? 0.58 : kind === 'move' ? 0.16 : 0.34;

      const curve = new THREE.QuadraticBezierCurve3(fromWorld, mid, toWorld);
      const pts = curve.getPoints(14);
      const lineGeo = new THREE.BufferGeometry().setFromPoints(pts);

      if (kind === 'move') {
        const lineMat = new THREE.LineDashedMaterial({
          color: colorHex,
          dashSize: 0.18,
          gapSize: 0.12,
          transparent: true,
          opacity: baseOpacity,
          depthWrite: false,
        });
        const line = new THREE.Line(lineGeo, lineMat);
        line.computeLineDistances();
        this.intentOverlayGroup.add(line);
      } else {
        const lineMat = new THREE.LineBasicMaterial({
          color: colorHex,
          transparent: true,
          opacity: baseOpacity,
          depthWrite: false,
        });
        const line = new THREE.Line(lineGeo, lineMat);
        this.intentOverlayGroup.add(line);
      }

      // Target endpoint marker ring on floor
      const ringGeo = new THREE.RingGeometry(
        isPinned ? 0.16 : 0.12,
        isPinned ? 0.24 : 0.19,
        14,
      );
      ringGeo.rotateX(-Math.PI / 2);
      const ringMat = new THREE.MeshBasicMaterial({
        color: colorHex,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: Math.min(0.95, baseOpacity + 0.12),
        depthWrite: false,
      });
      const ring = new THREE.Mesh(ringGeo, ringMat);
      ring.position.set(toWorld.x, toBaseY + 0.045, toWorld.z);
      this.intentOverlayGroup.add(ring);
    }
  }

  private buildArrowProjectileMesh(colorStr: string): THREE.Group {
    const g = new THREE.Group();
    const shaftMat = new THREE.MeshStandardMaterial({
      color: 0xd97706,
      roughness: 0.5,
      metalness: 0.2,
    });
    const tipMat = new THREE.MeshStandardMaterial({
      color: 0xf8fafc,
      emissive: new THREE.Color(colorStr),
      emissiveIntensity: 0.7,
      roughness: 0.2,
      metalness: 0.85,
    });
    const fletchMat = new THREE.MeshBasicMaterial({
      color: colorStr,
      side: THREE.DoubleSide,
    });

    const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.62, 6), shaftMat);
    shaft.rotation.x = Math.PI / 2;
    g.add(shaft);

    const tip = new THREE.Mesh(new THREE.ConeGeometry(0.065, 0.18, 6), tipMat);
    tip.rotation.x = Math.PI / 2;
    tip.position.z = 0.36;
    g.add(tip);

    for (let i = 0; i < 3; i++) {
      const fin = new THREE.Mesh(new THREE.PlaneGeometry(0.11, 0.16), fletchMat);
      fin.position.z = -0.26;
      fin.rotation.y = Math.PI / 2;
      fin.rotation.x = (i * Math.PI * 2) / 3;
      g.add(fin);
    }

    return g;
  }

  private buildBulletProjectileMesh(colorStr: string): THREE.Group {
    const g = new THREE.Group();
    const leadMat = new THREE.MeshStandardMaterial({
      color: 0xe2e8f0,
      roughness: 0.2,
      metalness: 0.9,
    });
    const brassMat = new THREE.MeshStandardMaterial({
      color: 0xd97706,
      emissive: 0xb45309,
      emissiveIntensity: 0.4,
      roughness: 0.3,
      metalness: 0.85,
    });
    const wakeMat = new THREE.MeshBasicMaterial({
      color: colorStr,
      transparent: true,
      opacity: 0.85,
    });

    const nose = new THREE.Mesh(new THREE.ConeGeometry(0.048, 0.14, 10), leadMat);
    nose.rotation.x = Math.PI / 2;
    nose.position.z = 0.08;
    g.add(nose);

    const casing = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.045, 0.13, 10), brassMat);
    casing.rotation.x = Math.PI / 2;
    casing.position.z = -0.04;
    g.add(casing);

    const wake = new THREE.Mesh(new THREE.ConeGeometry(0.052, 0.24, 8), wakeMat);
    wake.rotation.x = -Math.PI / 2;
    wake.position.z = -0.2;
    g.add(wake);

    return g;
  }

  private buildDartProjectileMesh(colorStr: string): THREE.Group {
    const g = new THREE.Group();
    const shaftMat = new THREE.MeshStandardMaterial({
      color: 0x334155,
      roughness: 0.35,
      metalness: 0.7,
    });
    const tipMat = new THREE.MeshStandardMaterial({
      color: colorStr,
      emissive: new THREE.Color(colorStr),
      emissiveIntensity: 0.8,
      roughness: 0.25,
    });
    const finMat = new THREE.MeshBasicMaterial({
      color: colorStr,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.9,
    });

    const needle = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 0.42, 6), shaftMat);
    needle.rotation.x = Math.PI / 2;
    g.add(needle);

    const tip = new THREE.Mesh(new THREE.ConeGeometry(0.046, 0.14, 6), tipMat);
    tip.rotation.x = Math.PI / 2;
    tip.position.z = 0.26;
    g.add(tip);

    for (let i = 0; i < 2; i++) {
      const fin = new THREE.Mesh(new THREE.PlaneGeometry(0.09, 0.14), finMat);
      fin.position.z = -0.18;
      fin.rotation.y = Math.PI / 2;
      fin.rotation.x = i * (Math.PI / 2);
      g.add(fin);
    }

    return g;
  }

  private spawnMuzzleSmoke(fromWorld: THREE.Vector3, toWorld: THREE.Vector3): void {
    const dir = new THREE.Vector3().subVectors(toWorld, fromWorld);
    dir.y = 0;
    if (dir.lengthSq() < 0.0001) dir.set(0, 0, 1);
    dir.normalize();
    const side = new THREE.Vector3(-dir.z, 0, dir.x);
    const muzzlePos = fromWorld.clone().addScaledVector(dir, 0.34);
    muzzlePos.y += 0.04;

    // Bright muzzle flash spark
    const flashGeo = new THREE.SphereGeometry(0.14, 8, 8);
    const flashMat = new THREE.MeshBasicMaterial({
      color: 0xfde047,
      transparent: true,
      opacity: 0.95,
    });
    const flashMesh = new THREE.Mesh(flashGeo, flashMat);
    flashMesh.position.copy(muzzlePos);
    this.vfxGroup.add(flashMesh);
    this.particles.push({
      mesh: flashMesh,
      vel: dir.clone().multiplyScalar(0.8),
      elapsed: 0,
      duration: 0.16,
      gravity: 0,
      initialScale: 1.15,
      endScale: 0.15,
      initialOpacity: 0.95,
    });

    // Gunpowder smoke puffs drifting out from the barrel
    for (let i = 0; i < 7; i++) {
      const smokeGeo = new THREE.IcosahedronGeometry(0.095 + Math.random() * 0.04, 0);
      const smokeMat = new THREE.MeshBasicMaterial({
        color: i % 2 === 0 ? 0xe2e8f0 : 0x94a3b8,
        transparent: true,
        opacity: 0.62,
      });
      const smokeMesh = new THREE.Mesh(smokeGeo, smokeMat);
      smokeMesh.position
        .copy(muzzlePos)
        .addScaledVector(dir, Math.random() * 0.16)
        .addScaledVector(side, (Math.random() - 0.5) * 0.12);
      this.vfxGroup.add(smokeMesh);

      const forwardSpeed = 0.75 + Math.random() * 1.15;
      const spreadSide = (Math.random() - 0.5) * 0.65;
      const vel = dir
        .clone()
        .multiplyScalar(forwardSpeed)
        .addScaledVector(side, spreadSide);
      vel.y = 0.38 + Math.random() * 0.34;

      this.particles.push({
        mesh: smokeMesh,
        vel,
        elapsed: 0,
        duration: 0.72 + Math.random() * 0.42,
        gravity: -0.15,
        initialScale: 0.65,
        endScale: 2.5,
        initialOpacity: 0.62,
        drag: 2.4,
      });
    }
  }

  private buildEnergyBoltMesh(colorStr: string): THREE.Group {
    const g = new THREE.Group();
    const coreMat = new THREE.MeshBasicMaterial({ color: 0xe0f2fe });
    const auraMat = new THREE.MeshBasicMaterial({
      color: colorStr,
      transparent: true,
      opacity: 0.9,
    });

    const core = new THREE.Mesh(new THREE.OctahedronGeometry(0.13, 0), coreMat);
    core.scale.set(0.85, 0.85, 1.85);
    g.add(core);

    const halo = new THREE.Mesh(new THREE.TorusGeometry(0.16, 0.028, 8, 18), auraMat);
    g.add(halo);

    const tail = new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.42, 8), auraMat);
    tail.rotation.x = -Math.PI / 2;
    tail.position.z = -0.24;
    g.add(tail);

    return g;
  }

  public playVisualEvents(events: VisualEvent[]): void {
    for (const ev of events) {
      const toWorld = this.gridToWorld(ev.to.x, ev.to.z, new THREE.Vector3());

      const resolveEventCasterId = (): string | undefined => {
        if (ev.attackerUnitId) return ev.attackerUnitId;
        if (ev.from) {
          const match = this.trackedUnits.find(
            (u) => u.alive && u.x === ev.from!.x && u.z === ev.from!.z,
          );
          if (match) return match.id;
        }
        return undefined;
      };

      if (ev.type === 'projectile' && ev.from) {
        const casterId = resolveEventCasterId();
        if (casterId) {
          this.unitActionAnims.set(casterId, {
            state: ev.style === 'radiant' ? 'skill' : 'attack',
            elapsed: 0,
            duration: 0.65,
          });
        }
        const fromWorld = this.gridToWorld(ev.from.x, ev.from.z, new THREE.Vector3());
        fromWorld.y = 0.56;
        toWorld.y = 0.44;
        const projStyle: ActiveProjectile['style'] =
          ev.style === 'bullet'
            ? 'bullet'
            : ev.style === 'dart'
              ? 'dart'
              : ev.style === 'arrow'
                ? 'arrow'
                : 'radiant';

        const mesh =
          projStyle === 'bullet'
            ? this.buildBulletProjectileMesh(ev.color)
            : projStyle === 'dart'
              ? this.buildDartProjectileMesh(ev.color)
              : projStyle === 'arrow'
                ? this.buildArrowProjectileMesh(ev.color)
                : this.buildEnergyBoltMesh(ev.color);

        mesh.position.copy(fromWorld);
        mesh.lookAt(toWorld);
        this.vfxGroup.add(mesh);

        if (projStyle === 'bullet') {
          this.spawnMuzzleSmoke(fromWorld, toWorld);
        }

        const duration =
          projStyle === 'bullet'
            ? 0.45
            : projStyle === 'dart'
              ? 0.72
              : projStyle === 'arrow'
                ? 0.4
                : 0.96;
        const arcHeight =
          projStyle === 'bullet' || projStyle === 'arrow'
            ? 0.04
            : projStyle === 'dart'
              ? 0.22
              : 0.18;

        this.projectiles.push({
          mesh,
          from: fromWorld,
          to: toWorld,
          elapsed: 0,
          duration,
          arcHeight,
          trailColor: new THREE.Color(ev.color).getHex(),
          trailAccum: 0,
          style: projStyle,
        });
      } else if (ev.type === 'slash') {
        const slashCasterId = resolveEventCasterId();
        if (slashCasterId) {
          this.unitActionAnims.set(slashCasterId, {
            state: 'attack',
            elapsed: 0,
            duration: 0.72,
          });
        }
        // Attacker short forward lunge (+30% speed)
        if (ev.attackerUnitId && ev.from) {
          const dx = ev.to.x - ev.from.x;
          const dz = ev.to.z - ev.from.z;
          const len = Math.hypot(dx, dz) || 1;
          this.attackerLunges.set(ev.attackerUnitId, {
            dirX: dx / len,
            dirZ: dz / len,
            elapsed: 0,
            duration: 1.0,
          });
        }

        // Larger, dramatic dual-layer 3D slash arc over attacked token
        const slashGroup = new THREE.Group();
        slashGroup.position.set(toWorld.x, 0.46, toWorld.z);

        const isShield = ev.style === 'shield';
        const outerGeo = new THREE.RingGeometry(
          isShield ? 0.32 : 0.4,
          isShield ? 0.68 : 0.76,
          24,
          1,
          -Math.PI * 0.46,
          Math.PI * 0.92,
        );
        outerGeo.rotateX(-Math.PI / 2);
        const outerMat = new THREE.MeshBasicMaterial({
          color: ev.color,
          side: THREE.DoubleSide,
          transparent: true,
          opacity: 0.96,
          depthWrite: false,
        });
        const outerArc = new THREE.Mesh(outerGeo, outerMat);
        slashGroup.add(outerArc);

        const innerGeo = new THREE.RingGeometry(
          0.48,
          0.62,
          20,
          1,
          -Math.PI * 0.36,
          Math.PI * 0.72,
        );
        innerGeo.rotateX(-Math.PI / 2);
        const innerMat = new THREE.MeshBasicMaterial({
          color: isShield ? 0xfef08a : 0x38bdf8,
          side: THREE.DoubleSide,
          transparent: true,
          opacity: 0.92,
          depthWrite: false,
        });
        const innerArc = new THREE.Mesh(innerGeo, innerMat);
        innerArc.position.y = 0.03;
        slashGroup.add(innerArc);

        // Tilt slash plane so it looks crisp in isometric view
        const baseYaw = ev.from
          ? Math.atan2(ev.to.x - ev.from.x, ev.to.z - ev.from.z)
          : 0;
        slashGroup.rotation.order = 'YXZ';
        slashGroup.rotation.y = baseYaw;
        slashGroup.rotation.z = isShield ? 0.12 : 0.38;
        slashGroup.rotation.x = -0.25;

        this.vfxGroup.add(slashGroup);
        this.slashes.push({
          group: slashGroup,
          elapsed: 0,
          duration: 1.08, // +30% speed (was 1.4s)
          startAngle: baseYaw - 0.75,
          endAngle: baseYaw + 0.85,
        });
      } else if (ev.type === 'hit_reaction') {
        const victim = ev.targetUnitId
          ? this.trackedUnits.find((u) => u.id === ev.targetUnitId)
          : this.trackedUnits.find(
              (u) => u.alive && u.x === ev.to.x && u.z === ev.to.z,
            );
        if (victim) {
          let dx = 0;
          let dz = 1;
          if (ev.from && (ev.from.x !== ev.to.x || ev.from.z !== ev.to.z)) {
            dx = ev.to.x - ev.from.x;
            dz = ev.to.z - ev.from.z;
          } else {
            dx = Math.sin(victim.facing);
            dz = Math.cos(victim.facing);
          }
          const len = Math.hypot(dx, dz) || 1;
          const nx = dx / len;
          const nz = dz / len;
          const sx = -nz;
          const sz = nx;

          const isHit = ev.isHit !== false;
          this.unitReactions.set(victim.id, {
            dirX: nx,
            dirZ: nz,
            sideX: sx,
            sideZ: sz,
            isHit,
            elapsed: 0,
            duration: isHit ? 1.31 : 2.15, // +30% speed (was 1.7s / 2.8s)
          });

          if (isHit) {
            this.hitFlashTimers.set(victim.id, {
              left: 0.77, // +30% speed (was 1.0s)
              color: new THREE.Color(ev.isCrit ? 0xfbbf24 : 0xffffff),
            });
            this.shakeIntensity = Math.max(this.shakeIntensity, ev.isCrit ? 0.16 : 0.09);
          }
        }
      } else if (ev.type === 'heal_ring' || ev.type === 'buff_ring') {
        const buffCasterId = resolveEventCasterId();
        if (buffCasterId) {
          this.unitActionAnims.set(buffCasterId, {
            state: 'skill',
            elapsed: 0,
            duration: 0.7,
          });
        }
        const ringGeo = new THREE.RingGeometry(0.28, 0.42, 24);
        ringGeo.rotateX(-Math.PI / 2);
        const mat = new THREE.MeshBasicMaterial({
          color: ev.color,
          side: THREE.DoubleSide,
          transparent: true,
          opacity: 0.95,
          depthWrite: false,
        });
        const mesh = new THREE.Mesh(ringGeo, mat);
        mesh.position.set(toWorld.x, 0.08, toWorld.z);
        this.vfxGroup.add(mesh);
        this.rings.push({ mesh, elapsed: 0, duration: 1.85, maxScale: 1.85 }); // +30% speed
      } else if (ev.type === 'explosion') {
        const expCasterId = resolveEventCasterId();
        if (expCasterId) {
          this.unitActionAnims.set(expCasterId, {
            state: 'skill',
            elapsed: 0,
            duration: 0.7,
          });
        }
        this.shakeIntensity = Math.max(this.shakeIntensity, 0.22);
        const ringGeo = new THREE.RingGeometry(0.3, 0.65, 28);
        ringGeo.rotateX(-Math.PI / 2);
        const ringMat = new THREE.MeshBasicMaterial({
          color: 0xf97316,
          side: THREE.DoubleSide,
          transparent: true,
          opacity: 0.95,
          depthWrite: false,
        });
        const ringMesh = new THREE.Mesh(ringGeo, ringMat);
        ringMesh.position.set(toWorld.x, 0.1, toWorld.z);
        this.vfxGroup.add(ringMesh);
        this.rings.push({ mesh: ringMesh, elapsed: 0, duration: 1.73, maxScale: 3.1 }); // +30% speed

        for (let i = 0; i < 16; i++) {
          const pGeo = new THREE.BoxGeometry(0.12, 0.12, 0.12);
          const pMat = new THREE.MeshBasicMaterial({
            color: i % 2 === 0 ? 0xfb923c : 0xfacc15,
            transparent: true,
            opacity: 1,
          });
          const pMesh = new THREE.Mesh(pGeo, pMat);
          pMesh.position.set(toWorld.x, 0.35, toWorld.z);
          this.vfxGroup.add(pMesh);
          const angle = (i / 16) * Math.PI * 2 + Math.random() * 0.4;
          const speed = (1.8 + Math.random() * 2.8) * 0.26;
          this.particles.push({
            mesh: pMesh,
            vel: new THREE.Vector3(
              Math.cos(angle) * speed,
              (2.5 + Math.random() * 2.5) * 0.26,
              Math.sin(angle) * speed,
            ),
            elapsed: 0,
            duration: ((0.45 + Math.random() * 0.2) * 5) / 1.3,
            gravity: 9.5 * 0.04 * 1.69,
          });
        }
      } else if (ev.type === 'hit_flash') {
        const victim = this.trackedUnits.find(
          (u) => u.alive && u.x === ev.to.x && u.z === ev.to.z,
        );
        if (victim) {
          this.hitFlashTimers.set(victim.id, {
            left: 0.77,
            color: new THREE.Color(0xffffff),
          });
          this.shakeIntensity = Math.max(this.shakeIntensity, 0.08);
        }
      }
    }
  }

  private updateCameraProjection(): void {
    const w = this.container.clientWidth || 1280;
    const h = this.container.clientHeight || 720;
    const aspect = w / h;
    const halfH = this.frustumBase / (2 * this.camZoom);
    const halfW = halfH * aspect;
    this.camera.left = -halfW;
    this.camera.right = halfW;
    this.camera.top = halfH;
    this.camera.bottom = -halfH;
    this.camera.updateProjectionMatrix();
  }

  private updateCameraTransform(dt: number, simDt = dt): void {
    const lambda = 10;
    const followLambda =
      this.cameraFollowLocked && this.moveAnim && !this.setupOrbit
        ? lambda * this.timeScale
        : lambda;
    if (this.setupOrbit) {
      this.desiredCamYaw += dt * 0.12;
    }

    // Keyboard pan (scales smoothly with visible viewport frustum on large 3x maps)
    const panSpeed =
      Math.max(9, (this.frustumBase / Math.max(0.55, this.camZoom)) * 0.85) * dt;
    if (this.keysHeld.has('KeyW') || this.keysHeld.has('ArrowUp')) {
      this.desiredCamTarget.x -= Math.sin(this.camYaw) * panSpeed;
      this.desiredCamTarget.z -= Math.cos(this.camYaw) * panSpeed;
    }
    if (this.keysHeld.has('KeyS') || this.keysHeld.has('ArrowDown')) {
      this.desiredCamTarget.x += Math.sin(this.camYaw) * panSpeed;
      this.desiredCamTarget.z += Math.cos(this.camYaw) * panSpeed;
    }
    if (this.keysHeld.has('KeyA') || this.keysHeld.has('ArrowLeft')) {
      this.desiredCamTarget.x -= Math.cos(this.camYaw) * panSpeed;
      this.desiredCamTarget.z += Math.sin(this.camYaw) * panSpeed;
    }
    if (this.keysHeld.has('KeyD') || this.keysHeld.has('ArrowRight')) {
      this.desiredCamTarget.x += Math.cos(this.camYaw) * panSpeed;
      this.desiredCamTarget.z -= Math.sin(this.camYaw) * panSpeed;
    }

    const boundX = this.mapWidth * 0.6;
    const boundZ = this.mapHeight * 0.6;
    this.desiredCamTarget.x = THREE.MathUtils.clamp(this.desiredCamTarget.x, -boundX, boundX);
    this.desiredCamTarget.z = THREE.MathUtils.clamp(this.desiredCamTarget.z, -boundZ, boundZ);

    if (dt > 0) {
      this.camTarget.x = THREE.MathUtils.damp(this.camTarget.x, this.desiredCamTarget.x, followLambda, dt);
      this.camTarget.z = THREE.MathUtils.damp(this.camTarget.z, this.desiredCamTarget.z, followLambda, dt);
      this.camYaw = THREE.MathUtils.damp(this.camYaw, this.desiredCamYaw, lambda, dt);
      const prevZoom = this.camZoom;
      this.camZoom = THREE.MathUtils.damp(this.camZoom, this.desiredCamZoom, lambda, dt);
      if (Math.abs(this.camZoom - prevZoom) > 0.0005) {
        this.updateCameraProjection();
      }
    }

    const horizDist = this.camDist * Math.cos(this.camPitch);
    const vertDist = this.camDist * Math.sin(this.camPitch);

    let sx = 0;
    let sy = 0;
    if (this.shakeIntensity > 0.001 && simDt > 0) {
      sx = (Math.random() - 0.5) * this.shakeIntensity;
      sy = (Math.random() - 0.5) * this.shakeIntensity;
      this.shakeIntensity = Math.max(0, this.shakeIntensity - simDt * 0.18);
    }

    this.camera.position.set(
      this.camTarget.x + Math.sin(this.camYaw) * horizDist + sx,
      vertDist + sy,
      this.camTarget.z + Math.cos(this.camYaw) * horizDist,
    );
    this.camera.lookAt(this.camTarget.x + sx, 0, this.camTarget.z);
    if (this.weatherMesh) {
      this.weatherMesh.position.set(this.camTarget.x, 0, this.camTarget.z);
    }
  }

  private emitProjectedPositions(force = false): void {
    if (!this.onProjectUnitsCb) return;
    const w = this.container.clientWidth || 1280;
    const h = this.container.clientHeight || 720;

    const results: ProjectedUnitPos[] = [];
    let hash = '';

    for (const u of this.trackedUnits) {
      if (!u.alive) continue;
      const token = this.unitMeshes.get(u.id);
      if (!token) continue;
      const fpSize = u.footprintSize === 3 ? 3 : u.footprintSize === 2 ? 2 : 1;
      const unitScale = Math.max(u.visualScale ?? 1, fpSize === 3 ? 2.28 : fpSize === 2 ? 1.62 : 1);
      _projVec.set(
        token.position.x,
        token.position.y + 1.38 + (unitScale - 1) * 1.06,
        token.position.z,
      );
      _projVec.project(this.camera);
      const sx = Math.round((( _projVec.x + 1 ) / 2) * w);
      const sy = Math.round(((-_projVec.y + 1) / 2) * h);
      results.push({ id: u.id, screenX: sx, screenY: sy });
      hash += `${u.id}:${sx},${sy};`;
    }

    if (force || hash !== this.lastProjectedSnapshot) {
      this.lastProjectedSnapshot = hash;
      this.onProjectUnitsCb(results);
    }
  }

  private stepAnimations(dt: number, elapsed: number): void {
    if (dt <= 0) return;

    // 1. Stepped movement animation
    if (this.moveAnim) {
      const token = this.unitMeshes.get(this.moveAnim.unitId);
      if (!token) {
        const done = this.moveAnim.onDone;
        this.moveAnim = null;
        done?.();
      } else {
        const speedPerTile = 2.26; // +30% speed (was 1.74)
        this.moveAnim.segProgress += dt * speedPerTile;
        let steppedThisFrame = false;
        while (this.moveAnim && this.moveAnim.segProgress >= 1) {
          this.moveAnim.segProgress -= 1;
          this.moveAnim.currentSeg += 1;
          if (!steppedThisFrame) {
            steppedThisFrame = true;
            this.moveAnim.onStep?.();
          }
          if (this.moveAnim.currentSeg >= this.moveAnim.waypoints.length - 1) {
            const finalPt = this.moveAnim.waypoints[this.moveAnim.waypoints.length - 1];
            token.position.copy(finalPt);
            token.userData.targetPos = finalPt.clone();
            const fpMarkerDone = this.unitFootprintMarkers.get(this.moveAnim.unitId);
            if (fpMarkerDone) fpMarkerDone.position.copy(finalPt);
            if (this.cameraFollowLocked && !this.setupOrbit) {
              this.desiredCamTarget.set(finalPt.x, 0, finalPt.z);
            }
            const done = this.moveAnim.onDone;
            this.moveAnim = null;
            done?.();
            break;
          }
        }
        if (this.moveAnim) {
          const p0 = this.moveAnim.waypoints[this.moveAnim.currentSeg];
          const p1 = this.moveAnim.waypoints[this.moveAnim.currentSeg + 1];
          const t = this.moveAnim.segProgress;
          token.position.lerpVectors(p0, p1, t);
          const groundY = THREE.MathUtils.lerp(p0.y, p1.y, t);
          const is25DBillboard = Boolean(token.userData.billboardPivot);
          // Smooth classic Ragnarok stride for 2.5D animated sprites vs playful hop for 3D figurines
          token.position.y = groundY + Math.sin(t * Math.PI) * (is25DBillboard ? 0.04 : 0.22);
          const desiredAngle = Math.atan2(p1.x - p0.x, p1.z - p0.z);
          token.rotation.y = desiredAngle;
          token.userData.targetFacing = desiredAngle;
          if (is25DBillboard) {
            const walkPhase = (token.userData.idlePhase as number | undefined) ?? 0;
            this.updateBillboardTokenVisual(token, 'walk', elapsed + walkPhase, undefined, walkPhase);
          }
          const fpMarkerWalk = this.unitFootprintMarkers.get(this.moveAnim.unitId);
          if (fpMarkerWalk) fpMarkerWalk.position.set(token.position.x, groundY, token.position.z);
          if (this.cameraFollowLocked && !this.setupOrbit) {
            this.desiredCamTarget.set(token.position.x, 0, token.position.z);
          }
        }
      }
    }

    // 2. Smooth token idle/push interpolation, Hit Knockback+Flash, Dodge Knockback+Pause, Attacker Lunge & Turn Arrow
    if (this.turnArrowActive && this.turnArrow.visible) {
      this.turnArrow.position.x = THREE.MathUtils.damp(
        this.turnArrow.position.x,
        this.turnArrowTarget.x,
        3.2,
        dt,
      );
      this.turnArrow.position.z = THREE.MathUtils.damp(
        this.turnArrow.position.z,
        this.turnArrowTarget.z,
        3.2,
        dt,
      );
      this.turnArrow.position.y = this.turnArrowTarget.y + Math.sin(elapsed * 1.1) * 0.06;
      this.turnArrow.rotation.y = elapsed * 0.58;
    }

    // Subtle double-ring pulse & compass rotation on active unit floor halo
    if (this.activeHalo.visible) {
      const pulse = 0.5 + 0.5 * Math.sin(elapsed * 2.8);
      const outer = this.activeHalo.getObjectByName('active_halo_outer') as THREE.Mesh | undefined;
      if (outer) {
        const s = 1 + pulse * 0.075;
        outer.scale.set(s, s, 1);
        if (outer.material instanceof THREE.MeshBasicMaterial) {
          outer.material.opacity = 0.28 + pulse * 0.28;
        }
      }
      const ticks = this.activeHalo.getObjectByName('active_halo_ticks');
      if (ticks) {
        ticks.rotation.y = elapsed * 0.45;
      }
    }

    // 2b. Death fade-out animations (1s fade-out + authentic RO fallen pose for 2.5D billboards)
    for (const [id, dying] of this.dyingUnits.entries()) {
      dying.elapsed += dt;
      const t = Math.min(1, dying.elapsed / dying.duration);
      const alphaFactor = 1 - t;
      if (dying.mesh.userData.billboardPivot) {
        this.updateBillboardTokenVisual(dying.mesh, 'dead', elapsed, 1, 0);
      }
      for (const entry of dying.materials) {
        entry.mat.opacity = entry.baseOpacity * alphaFactor;
      }
      if (t > 0.35) {
        dying.mesh.traverse((obj) => {
          if (obj instanceof THREE.Mesh) {
            obj.castShadow = false;
          }
        });
      }
      if (t >= 1) {
        this.unitsGroup.remove(dying.mesh);
        disposeObjectTree(dying.mesh);
        this.dyingUnits.delete(id);
      }
    }

    for (const [id, token] of this.unitMeshes.entries()) {
      if (this.moveAnim && this.moveAnim.unitId === id) continue;
      const isCorpseToken = Boolean(token.userData.isCorpse);
      const targetPos = token.userData.targetPos as THREE.Vector3 | undefined;
      if (isCorpseToken) {
        if (targetPos) {
          token.position.x = THREE.MathUtils.damp(token.position.x, targetPos.x, 12, dt);
          token.position.z = THREE.MathUtils.damp(token.position.z, targetPos.z, 12, dt);
          token.position.y = THREE.MathUtils.damp(token.position.y, targetPos.y, 12, dt);
        }
        if (token.userData.billboardPivot) {
          this.updateBillboardTokenVisual(token, 'dead', 0, 1, 0);
        }
        continue;
      }
      const isRtDriven = Boolean(token.userData.rtDriven);
      const isRtMoving = Boolean(token.userData.rtIsMoving);
      const posLambda = isRtDriven ? 18 : 4.2;
      if (targetPos) {
        token.position.x = THREE.MathUtils.damp(token.position.x, targetPos.x, posLambda, dt);
        token.position.z = THREE.MathUtils.damp(token.position.z, targetPos.z, posLambda, dt);
        const phaseForStride = (token.userData.idlePhase as number | undefined) ?? 0;
        const is25D = Boolean(token.userData.billboardPivot);
        const strideLift = isRtMoving
          ? Math.abs(Math.sin(elapsed * 8.5 + phaseForStride)) * (is25D ? 0.035 : 0.14)
          : 0;
        token.position.y = THREE.MathUtils.damp(
          token.position.y,
          targetPos.y + strideLift,
          posLambda,
          dt,
        );
        const fpMarkerIdle = this.unitFootprintMarkers.get(id);
        if (fpMarkerIdle) {
          fpMarkerIdle.position.set(token.position.x, targetPos.y, token.position.z);
        }
      }
      const targetFacing = token.userData.targetFacing as number | undefined;
      if (isRtDriven && typeof targetFacing === 'number') {
        let diff = targetFacing - token.rotation.y;
        while (diff > Math.PI) diff -= Math.PI * 2;
        while (diff < -Math.PI) diff += Math.PI * 2;
        token.rotation.y += diff * (1 - Math.exp(-14 * dt));
      }

      const fig = token.getObjectByName('token_figure');
      let figOffX = 0;
      let figOffZ = 0;
      let figTiltZ = 0;
      let figTiltX = 0;

      // Hit vs Dodge Knockback Reaction on token_figure
      const react = this.unitReactions.get(id);
      if (react) {
        react.elapsed += dt;
        const p = Math.min(1, react.elapsed / react.duration);
        if (react.isHit) {
          // Short knockback + rapid return (peak at t=0.30)
          const curve = p < 0.3 ? p / 0.3 : 1 - (p - 0.3) / 0.7;
          const dist = curve * 0.28;
          figOffX += react.dirX * dist;
          figOffZ += react.dirZ * dist;
        } else {
          // Dodge: extended knockback (0..0.28), brief pause at max distance (0.28..0.64), smooth return (0.64..1.0)
          let curve = 0;
          if (p < 0.28) {
            const k = p / 0.28;
            curve = 1 - (1 - k) * (1 - k);
          } else if (p < 0.64) {
            curve = 1.0; // Pause briefly at max dodge distance!
          } else {
            const k = (p - 0.64) / 0.36;
            curve = 1 - k * k;
          }
          const dist = curve * 0.5;
          figOffX += (react.dirX * 0.88 + react.sideX * 0.32) * dist;
          figOffZ += (react.dirZ * 0.88 + react.sideZ * 0.32) * dist;
          figTiltZ = curve * 0.16;
        }
        if (react.elapsed >= react.duration) {
          this.unitReactions.delete(id);
        }
      }

      // Attacker Lunge (forward shift + dynamic attack lean)
      const lunge = this.attackerLunges.get(id);
      if (lunge) {
        lunge.elapsed += dt;
        const p = Math.min(1, lunge.elapsed / lunge.duration);
        const curve = p < 0.35 ? p / 0.35 : 1 - (p - 0.35) / 0.65;
        figOffX += lunge.dirX * curve * 0.28;
        figOffZ += lunge.dirZ * curve * 0.28;
        figTiltX = curve * 0.22;
        if (lunge.elapsed >= lunge.duration) {
          this.attackerLunges.delete(id);
        }
      }

      // Emissive Hit Flash (ONLY on Hit, NEVER on Dodge!)
      const flashInfo = this.hitFlashTimers.get(id);
      const flashMats = token.userData.flashMaterials as CachedFlashMat[] | undefined;
      if (flashInfo) {
        flashInfo.left = Math.max(0, flashInfo.left - dt);
        const strength = flashInfo.left / 0.77;
        figOffX += Math.sin(elapsed * 15) * 0.04 * strength;
        if (flashMats) {
          for (const fm of flashMats) {
            fm.mat.emissive.copy(flashInfo.color);
            fm.mat.emissiveIntensity = 1.35 * strength;
          }
        }
        if (flashInfo.left <= 0) {
          this.hitFlashTimers.delete(id);
          if (flashMats) {
            for (const fm of flashMats) {
              fm.mat.emissive.copy(fm.baseEmissive);
              fm.mat.emissiveIntensity = fm.baseIntensity;
            }
          }
        }
      }

      if (fig) {
        fig.position.x = figOffX;
        fig.position.z = figOffZ;
        fig.rotation.z = figTiltZ;
        fig.rotation.x = figTiltX;
      }

      // Advance 2.5D combat action clip (Attack / Skill)
      const actionAnim = this.unitActionAnims.get(id);
      if (actionAnim) {
        actionAnim.elapsed += dt;
        if (actionAnim.elapsed >= actionAnim.duration) {
          this.unitActionAnims.delete(id);
        }
      }

      // Subtle zero-GC idle life micro-animations + 8-direction 2.5D RO sprite-sheet playback
      const phase = (token.userData.idlePhase as number | undefined) ?? 0;
      const billboardPivot = token.userData.billboardPivot as THREE.Object3D | null | undefined;
      if (billboardPivot) {
        let animState: SpriteAnimState = isRtMoving ? 'walk' : 'idle';
        let animProgress: number | undefined = undefined;
        if (flashInfo) {
          animState = 'hit';
          animProgress = Math.max(0, Math.min(1, 1 - flashInfo.left / 0.77));
        } else if (actionAnim && actionAnim.elapsed < actionAnim.duration) {
          animState = actionAnim.state;
          animProgress = Math.max(0, Math.min(1, actionAnim.elapsed / actionAnim.duration));
        } else if (lunge && lunge.elapsed < lunge.duration) {
          animState = 'attack';
          animProgress = Math.max(0, Math.min(1, lunge.elapsed / lunge.duration));
        }
        this.updateBillboardTokenVisual(token, animState, elapsed + phase, animProgress, phase);
      }
      const upperBody = token.userData.animUpperBody as THREE.Object3D | null | undefined;
      if (upperBody) {
        const breath = Math.sin(elapsed * 2.1 + phase);
        upperBody.position.y = 0.26 + breath * 0.008;
        upperBody.scale.y = 1 + breath * 0.018;
      }
      const cape = token.userData.animCape as THREE.Object3D | null | undefined;
      if (cape) {
        cape.rotation.x = Math.sin(elapsed * 2.6 + phase) * 0.075;
      }
      const rightArm = token.userData.animRightArm as THREE.Object3D | null | undefined;
      if (rightArm) {
        rightArm.rotation.x = Math.sin(elapsed * 2.1 + phase + 0.65) * 0.05;
      }
      const halo = token.userData.animHalo as THREE.Object3D | null | undefined;
      if (halo) {
        halo.rotation.z = elapsed * 0.55 + phase;
      }

      // Spin marked diamond & cleric orb gently
      const mark = token.userData.animMark as THREE.Object3D | null | undefined;
      if (mark && mark.visible) {
        mark.rotation.y = elapsed * 0.62;
        mark.position.y = 1.08 + Math.sin(elapsed * 0.9) * 0.05;
      }
      const orb = token.userData.animOrb as THREE.Object3D | null | undefined;
      if (orb) {
        orb.rotation.y = elapsed * 0.85;
      }
    }

    // 3. Projectiles + Luminous Trails (+30% speed)
    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const p = this.projectiles[i];
      p.elapsed += dt;
      const t = Math.min(1, p.elapsed / p.duration);
      _vec3A.lerpVectors(p.from, p.to, t);
      _vec3A.y += Math.sin(t * Math.PI) * p.arcHeight;

      // Orient along velocity tangent
      const nextT = Math.min(1, t + 0.05);
      _vec3B.lerpVectors(p.from, p.to, nextT);
      _vec3B.y += Math.sin(nextT * Math.PI) * p.arcHeight;
      p.mesh.position.copy(_vec3A);
      if (nextT > t) {
        p.mesh.lookAt(_vec3B);
      }

      // Spawn luminous trail motes along projectile trajectory
      p.trailAccum += dt;
      const trailInterval = p.style === 'bullet' ? 0.022 : 0.035;
      if (p.trailAccum >= trailInterval) {
        p.trailAccum = 0;
        const radius =
          p.style === 'bullet'
            ? 0.038
            : p.style === 'dart'
              ? 0.036
              : p.style === 'arrow'
                ? 0.045
                : 0.075;
        const tGeo = new THREE.SphereGeometry(radius, 6, 6);
        const tMat = new THREE.MeshBasicMaterial({
          color: p.style === 'bullet' ? 0xcbd5e1 : p.trailColor,
          transparent: true,
          opacity: p.style === 'bullet' ? 0.55 : 0.85,
        });
        const tMesh = new THREE.Mesh(tGeo, tMat);
        tMesh.position.copy(_vec3A);
        this.vfxGroup.add(tMesh);
        this.particles.push({
          mesh: tMesh,
          vel: new THREE.Vector3(0, p.style === 'bullet' ? 0.12 : 0.04, 0),
          elapsed: 0,
          duration: p.style === 'bullet' ? 0.42 : 0.58,
          gravity: 0,
          initialScale: 1,
          endScale: p.style === 'bullet' ? 1.85 : 0.35,
          initialOpacity: p.style === 'bullet' ? 0.55 : 0.85,
        });
      }

      if (t >= 1) {
        this.vfxGroup.remove(p.mesh);
        disposeObjectTree(p.mesh);
        this.projectiles.splice(i, 1);
      }
    }

    // 3b. Melee Slash Arcs
    for (let i = this.slashes.length - 1; i >= 0; i--) {
      const s = this.slashes[i];
      s.elapsed += dt;
      const t = Math.min(1, s.elapsed / s.duration);
      s.group.rotation.y = THREE.MathUtils.lerp(s.startAngle, s.endAngle, t);
      const scale = 0.85 + Math.sin(t * Math.PI) * 0.45;
      s.group.scale.setScalar(scale);
      s.group.traverse((obj) => {
        if (obj instanceof THREE.Mesh && obj.material instanceof THREE.MeshBasicMaterial) {
          obj.material.opacity = (1 - t) * 0.95;
        }
      });
      if (t >= 1) {
        this.vfxGroup.remove(s.group);
        disposeObjectTree(s.group);
        this.slashes.splice(i, 1);
      }
    }

    // 4. Expanding rings
    for (let i = this.rings.length - 1; i >= 0; i--) {
      const r = this.rings[i];
      r.elapsed += dt;
      const t = Math.min(1, r.elapsed / r.duration);
      const scale = 1 + (r.maxScale - 1) * t;
      r.mesh.scale.setScalar(scale);
      (r.mesh.material as THREE.MeshBasicMaterial).opacity = (1 - t) * 0.9;
      if (t >= 1) {
        this.vfxGroup.remove(r.mesh);
        disposeObjectTree(r.mesh);
        this.rings.splice(i, 1);
      }
    }

    // 5. Particles (Explosions + Gunpowder Smoke + Projectile Trails)
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const pt = this.particles[i];
      pt.elapsed += dt;
      const t = Math.min(1, pt.elapsed / pt.duration);
      if (pt.drag) {
        const damping = Math.max(0, 1 - pt.drag * dt);
        pt.vel.multiplyScalar(damping);
      }
      pt.vel.y -= pt.gravity * dt;
      pt.mesh.position.addScaledVector(pt.vel, dt);
      if (pt.initialScale !== undefined && pt.endScale !== undefined) {
        pt.mesh.scale.setScalar(THREE.MathUtils.lerp(pt.initialScale, pt.endScale, t));
      } else if (pt.gravity > 0) {
        pt.mesh.rotation.x += dt * 1.4;
        pt.mesh.rotation.z += dt * 1.0;
      } else {
        pt.mesh.scale.setScalar(1 - t * 0.65);
      }
      const baseOp = pt.initialOpacity ?? 1;
      (pt.mesh.material as THREE.MeshBasicMaterial).opacity = baseOp * (1 - t);
      if (t >= 1) {
        this.vfxGroup.remove(pt.mesh);
        disposeObjectTree(pt.mesh);
        this.particles.splice(i, 1);
      }
    }

    // 6. Pooled Volumetric Biome Weather Particles (InstancedMesh)
    if (this.weatherMesh.visible) {
      const coords = this.weatherCoords;
      const matArr = this.weatherMesh.instanceMatrix.array as Float32Array;
      for (let i = 0; i < this.WEATHER_COUNT; i++) {
        const idx = i * 3;
        if (this.currentWeather === 'blizzard') {
          coords[idx] -= (1.5 + Math.sin(elapsed * 0.9 + i) * 0.45) * dt;
          coords[idx + 1] -= 2.7 * dt;
          coords[idx + 2] += 0.85 * dt;
        } else if (this.currentWeather === 'storm') {
          coords[idx] -= 2.4 * dt;
          coords[idx + 1] -= 9.2 * dt;
          coords[idx + 2] += 0.95 * dt;
        } else if (this.currentWeather === 'sunny') {
          coords[idx] += Math.sin(elapsed * 1.4 + i) * 0.35 * dt;
          coords[idx + 1] += 1.15 * dt;
          coords[idx + 2] += Math.cos(elapsed * 1.1 + i) * 0.25 * dt;
        } else {
          // cave dust motes
          coords[idx] += Math.sin(elapsed * 0.6 + i) * 0.14 * dt;
          coords[idx + 1] += (-0.18 + Math.sin(elapsed * 0.8 + i) * 0.12) * dt;
        }

        if (coords[idx + 1] < 0.15) coords[idx + 1] = 8.6;
        else if (coords[idx + 1] > 8.6) coords[idx + 1] = 0.15;

        if (coords[idx] < -9.5) coords[idx] += 19;
        else if (coords[idx] > 9.5) coords[idx] -= 19;

        if (coords[idx + 2] < -9.5) coords[idx + 2] += 19;
        else if (coords[idx + 2] > 9.5) coords[idx + 2] -= 19;

        const mOff = i * 16;
        matArr[mOff + 12] = coords[idx];
        matArr[mOff + 13] = coords[idx + 1];
        matArr[mOff + 14] = coords[idx + 2];
      }
      this.weatherMesh.instanceMatrix.needsUpdate = true;
    }
  }

  private startLoop(): void {
    const afterDraw = (cb: () => void) => {
      const gl = this.renderer.getContext() as WebGL2RenderingContext;
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        if (this.disposed) {
          if (sync) gl.deleteSync(sync);
          return;
        }
        const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (state === gl.UNSIGNALED) {
          this.frameId = window.setTimeout(poll, 5);
        } else {
          if (sync) gl.deleteSync(sync);
          this.frameId = window.setTimeout(cb, 80);
        }
      };
      this.frameId = window.setTimeout(poll, 5);
    };

    const tick = () => {
      if (this.disposed) return;
      this.timer.update();
      const rawDt = this.timer.getDelta();
      const dt = Math.min(rawDt, 0.05);
      const simDt =
        !this.setupOrbit && this.combatPaused
          ? 0
          : dt * (this.setupOrbit ? 1 : this.timeScale);
      this.simElapsed += simDt;

      this.updateCameraTransform(dt, simDt);
      this.stepAnimations(simDt, this.simElapsed);
      this.renderer.render(this.scene, this.camera);
      this.emitProjectedPositions();

      if (this.isSoftwareGl) {
        afterDraw(tick);
      } else {
        this.frameId = requestAnimationFrame(tick);
      }
    };

    if (this.isSoftwareGl) {
      tick();
    } else {
      this.frameId = requestAnimationFrame(tick);
    }
  }

  private raycastGroundTile(clientX: number, clientY: number): GridCoord | null {
    const rect = this.renderer.domElement.getBoundingClientRect();
    if (rect.width === 0 || rect.height === 0) return null;
    _ndcMouse.x = ((clientX - rect.left) / rect.width) * 2 - 1;
    _ndcMouse.y = -((clientY - rect.top) / rect.height) * 2 + 1;
    _raycaster.setFromCamera(_ndcMouse, this.camera);
    const hit = _raycaster.ray.intersectPlane(_groundPlane, _hitPoint);
    if (!hit) return null;
    return this.worldToGrid(_hitPoint.x, _hitPoint.z);
  }

  private raycastUnitToken(clientX: number, clientY: number): string | null {
    if (this.unitMeshes.size === 0) return null;
    const rect = this.renderer.domElement.getBoundingClientRect();
    if (rect.width === 0 || rect.height === 0) return null;
    _ndcMouse.x = ((clientX - rect.left) / rect.width) * 2 - 1;
    _ndcMouse.y = -((clientY - rect.top) / rect.height) * 2 + 1;
    _raycaster.setFromCamera(_ndcMouse, this.camera);

    const targets = Array.from(this.unitMeshes.values());
    const hits = _raycaster.intersectObjects(targets, true);
    for (const hit of hits) {
      let cur: THREE.Object3D | null = hit.object;
      while (cur) {
        const uid = cur.userData?.unitId as string | undefined;
        if (uid) return uid;
        cur = cur.parent;
      }
    }
    return null;
  }

  private onPointerDown = (e: PointerEvent) => {
    this.pointerDownPos = { x: e.clientX, y: e.clientY };
    if (e.button === 2 || e.button === 1 || e.shiftKey) {
      this.isPanning = true;
      this.panMoved = false;
      this.lastPanPos = { x: e.clientX, y: e.clientY };
    }
  };

  private onPointerMove = (e: PointerEvent) => {
    if (this.isPanning) {
      const dx = e.clientX - this.lastPanPos.x;
      const dy = e.clientY - this.lastPanPos.y;
      if (Math.hypot(dx, dy) > 2) this.panMoved = true;
      this.lastPanPos = { x: e.clientX, y: e.clientY };

      const scale = (this.frustumBase / this.camZoom) / (this.container.clientHeight || 720);
      // Screen-space pan mapped to isometric yaw
      const worldDx = -dx * scale;
      const worldDy = -dy * scale * 1.45;
      this.desiredCamTarget.x +=
        worldDx * Math.cos(this.camYaw) + worldDy * Math.sin(this.camYaw);
      this.desiredCamTarget.z +=
        -worldDx * Math.sin(this.camYaw) + worldDy * Math.cos(this.camYaw);
      return;
    }

    const now = performance.now();
    if (now - this.lastHoverCheck < 28) return;
    this.lastHoverCheck = now;

    const coord = this.raycastGroundTile(e.clientX, e.clientY);
    if (
      coord?.x !== this.lastHoverTile?.x ||
      coord?.z !== this.lastHoverTile?.z
    ) {
      this.lastHoverTile = coord;
      this.onTileHoverCb?.(coord);
    }
  };

  private onPointerUp = (e: PointerEvent) => {
    if (this.isPanning) {
      this.isPanning = false;
      if (this.panMoved) return;
    }
    if (e.button !== 0) return;
    const dist = Math.hypot(
      e.clientX - this.pointerDownPos.x,
      e.clientY - this.pointerDownPos.y,
    );
    if (dist > 6) return;

    const hitUnitId = this.raycastUnitToken(e.clientX, e.clientY);
    if (hitUnitId) {
      const matched = this.trackedUnits.find((u) => u.id === hitUnitId && u.alive);
      if (matched) {
        this.onTileClickCb?.({ x: matched.x, z: matched.z }, hitUnitId);
        return;
      }
    }

    const coord = this.raycastGroundTile(e.clientX, e.clientY);
    if (coord) {
      this.onTileClickCb?.(coord, null);
    }
  };

  private onWheel = (e: WheelEvent) => {
    e.preventDefault();
    this.zoomCamera(e.deltaY < 0 ? 0.14 : -0.14);
  };

  private onContextMenu = (e: MouseEvent) => {
    e.preventDefault();
  };

  private onKeyDown = (e: KeyboardEvent) => {
    this.keysHeld.add(e.code);
    if (e.code === 'KeyQ') this.rotateCameraStep(-1);
    if (e.code === 'KeyE') this.rotateCameraStep(1);
    if (e.code === 'KeyC') this.centerCamera();
  };

  private onKeyUp = (e: KeyboardEvent) => {
    this.keysHeld.delete(e.code);
  };

  private onWindowBlur = () => {
    this.keysHeld.clear();
    this.isPanning = false;
  };

  private onResize = () => {
    if (this.disposed) return;
    const w = this.container.clientWidth || window.innerWidth;
    const h = this.container.clientHeight || window.innerHeight;
    this.renderer.setSize(w, h);
    this.updateCameraProjection();
    this.emitProjectedPositions(true);
  };

  private bindEvents(): void {
    const dom = this.renderer.domElement;
    dom.addEventListener('pointerdown', this.onPointerDown);
    window.addEventListener('pointermove', this.onPointerMove);
    window.addEventListener('pointerup', this.onPointerUp);
    dom.addEventListener('wheel', this.onWheel, { passive: false });
    dom.addEventListener('contextmenu', this.onContextMenu);
    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', this.onKeyUp);
    window.addEventListener('blur', this.onWindowBlur);
    window.addEventListener('resize', this.onResize);
  }

  public dispose(): void {
    this.disposed = true;
    this.timer.dispose();
    cancelAnimationFrame(this.frameId);
    clearTimeout(this.frameId);

    const dom = this.renderer.domElement;
    dom.removeEventListener('pointerdown', this.onPointerDown);
    window.removeEventListener('pointermove', this.onPointerMove);
    window.removeEventListener('pointerup', this.onPointerUp);
    dom.removeEventListener('wheel', this.onWheel);
    dom.removeEventListener('contextmenu', this.onContextMenu);
    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('keyup', this.onKeyUp);
    window.removeEventListener('blur', this.onWindowBlur);
    window.removeEventListener('resize', this.onResize);

    disposeObjectTree(this.scene);
    this.weatherFlakeGeo.dispose();
    this.weatherStreakGeo.dispose();
    this.dyingUnits.clear();
    this.unitActionAnims.clear();
    this.unitFootprintMarkers.clear();
    if (this.tileGeo) {
      this.tileGeo.dispose();
      this.tileGeo = null;
    }
    this.tileMaterials.forEach((m) => m.dispose());
    this.tileMaterials.clear();
    this.spriteTextureCache.forEach((tex) => tex.dispose());
    this.spriteTextureCache.clear();
    this.textures.dispose();
    this.envRenderTarget.dispose();
    this.renderer.dispose();
    if (dom.parentElement === this.container) {
      this.container.removeChild(dom);
    }
  }
}
