import * as THREE from 'three';
import { ArenaBiome } from '../game/types';

export type FloorTextureQuad = [
  THREE.CanvasTexture,
  THREE.CanvasTexture,
  THREE.CanvasTexture,
  THREE.CanvasTexture,
];

export interface ProceduralTextures {
  floorLight: THREE.CanvasTexture;
  floorDark: THREE.CanvasTexture;
  biomeFloors: Record<ArenaBiome, FloorTextureQuad>;
  dirtTrail: THREE.CanvasTexture;
  sewerWater: THREE.CanvasTexture;
  frozenWater: THREE.CanvasTexture;
  forestVines: THREE.CanvasTexture;
  moltenLava: THREE.CanvasTexture;
  barkWood: THREE.CanvasTexture;
  mossyStone: THREE.CanvasTexture;
  stoneWall: THREE.CanvasTexture;
  barrelWood: THREE.CanvasTexture;
  barrelHazard: THREE.CanvasTexture;
  wagonWood: THREE.CanvasTexture;
  hayStraw: THREE.CanvasTexture;
  contactShadow: THREE.CanvasTexture;
  dispose: () => void;
}

function makeCanvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  return [canvas, ctx];
}

function createRng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function finalizeColorTexture(
  canvas: HTMLCanvasElement,
  maxAniso: number,
  repeatX = 1,
  repeatY = 1,
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAniso;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.needsUpdate = true;
  return tex;
}

function createBiomeFloorTexture(
  biome: ArenaBiome,
  variant: number,
  baseHex: string,
  seamHex: string,
  maxAniso: number,
): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(256, 256);
  const rng = createRng(0x9e3779b9 ^ (variant * 2654435761) ^ biome.charCodeAt(0) * 97);

  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, 256, 256);

  // Organic multi-tone blotches so no tile feels like a flat uniform square
  for (let i = 0; i < 16; i++) {
    const cx = rng() * 256;
    const cy = rng() * 256;
    const rad = 18 + rng() * 44;
    const alpha = 0.045 + rng() * 0.06;
    const light = rng() > 0.45;
    const grad = ctx.createRadialGradient(cx, cy, 2, cx, cy, rad);
    grad.addColorStop(
      0,
      light ? `rgba(255,255,255,${alpha})` : `rgba(0,0,0,${alpha * 1.15})`,
    );
    grad.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 256, 256);
  }

  if (biome === 'forest' || biome === 'prontera_meadow' || biome === 'prontera_woods') {
    const isMeadow = biome === 'prontera_meadow';
    const isWoods = biome === 'prontera_woods';
    // Grass tufts, moss speckles, wildflowers (meadow), or shaded forest humus (woods)
    for (let i = 0; i < (isMeadow ? 460 : 420); i++) {
      const gx = rng() * 256;
      const gy = rng() * 256;
      const alpha = 0.09 + rng() * 0.15;
      ctx.strokeStyle = isMeadow
        ? rng() > 0.35
          ? `rgba(190, 242, 100, ${alpha})`
          : `rgba(54, 108, 38, ${alpha * 1.15})`
        : isWoods
          ? rng() > 0.45
            ? `rgba(74, 148, 72, ${alpha})`
            : `rgba(18, 34, 18, ${alpha * 1.35})`
          : rng() > 0.38
            ? `rgba(134, 239, 172, ${alpha})`
            : `rgba(20, 45, 22, ${alpha * 1.25})`;
      ctx.lineWidth = 1.4 + rng() * 1.2;
      ctx.beginPath();
      ctx.moveTo(gx, gy);
      ctx.lineTo(gx + (rng() - 0.5) * 9, gy - 5 - rng() * 8);
      ctx.stroke();
    }
    for (let i = 0; i < (isMeadow ? 28 : 52); i++) {
      const lx = rng() * 256;
      const ly = rng() * 256;
      ctx.fillStyle = isMeadow
        ? rng() > 0.5
          ? 'rgba(254, 249, 195, 0.42)'
          : 'rgba(132, 204, 22, 0.25)'
        : rng() > 0.5
          ? 'rgba(133, 94, 52, 0.32)'
          : 'rgba(54, 96, 44, 0.28)';
      ctx.beginPath();
      ctx.ellipse(lx, ly, 2.2 + rng() * 3, 1.5 + rng() * 2, rng() * Math.PI, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (biome === 'payon_fields' || biome === 'payon_clearing') {
    // Reddish oriental mountain earth scattered with golden-ochre dry leaves & pine needles
    for (let i = 0; i < 620; i++) {
      const x = rng() * 256;
      const y = rng() * 256;
      const a = 0.05 + rng() * 0.09;
      ctx.fillStyle =
        rng() > 0.45 ? `rgba(217, 155, 96, ${a})` : `rgba(58, 28, 16, ${a * 1.35})`;
      ctx.fillRect(x, y, 2 + rng() * 3, 2 + rng() * 3);
    }
    for (let i = 0; i < 65; i++) {
      const lx = 8 + rng() * 240;
      const ly = 8 + rng() * 240;
      ctx.fillStyle =
        rng() > 0.45 ? 'rgba(217, 119, 6, 0.34)' : 'rgba(101, 163, 45, 0.26)';
      ctx.beginPath();
      ctx.ellipse(lx, ly, 3 + rng() * 4, 1.5 + rng() * 2, rng() * Math.PI, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (biome === 'prontera_sewers') {
    // Damp underground brick masonry cobbles with dark moss mortar
    const rows = 4;
    const cols = 4;
    const rw = 256 / cols;
    const rh = 256 / rows;
    for (let r = 0; r < rows; r++) {
      const off = r % 2 === 0 ? 0 : rw * 0.5;
      for (let c = -1; c <= cols; c++) {
        const bx = c * rw + off;
        const by = r * rh;
        const shade = 52 + Math.floor(rng() * 18);
        ctx.fillStyle = `rgb(${shade}, ${shade + 8}, ${shade + 10})`;
        ctx.fillRect(bx + 3, by + 3, rw - 6, rh - 6);
        ctx.strokeStyle = 'rgba(20, 48, 30, 0.55)';
        ctx.lineWidth = 3;
        ctx.strokeRect(bx + 2, by + 2, rw - 4, rh - 4);
      }
    }
    for (let i = 0; i < 20; i++) {
      const mx = rng() * 256;
      const my = rng() * 256;
      const g = ctx.createRadialGradient(mx, my, 2, mx, my, 14 + rng() * 20);
      g.addColorStop(0, 'rgba(63, 128, 52, 0.32)');
      g.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, 256, 256);
    }
  } else if (biome === 'climax_sanctuary' || biome === 'climax_profane') {
    const isSanctuary = biome === 'climax_sanctuary';
    // Carved marble sanctuary flagstones (bright ivory/gold vs dark obsidian/violet)
    for (let i = 0; i < 420; i++) {
      const x = rng() * 256;
      const y = rng() * 256;
      ctx.fillStyle = isSanctuary
        ? rng() > 0.5
          ? 'rgba(255, 255, 255, 0.14)'
          : 'rgba(180, 155, 110, 0.1)'
        : rng() > 0.5
          ? 'rgba(168, 85, 247, 0.11)'
          : 'rgba(8, 4, 18, 0.2)';
      ctx.fillRect(x, y, 2 + rng() * 3, 2 + rng() * 3);
    }
    // Delicate marble veins / profane rift lines
    for (let i = 0; i < 6; i++) {
      let vx = rng() * 256;
      let vy = rng() * 256;
      ctx.strokeStyle = isSanctuary
        ? 'rgba(212, 175, 55, 0.24)'
        : 'rgba(168, 85, 247, 0.28)';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(vx, vy);
      for (let s = 0; s < 4; s++) {
        vx += (rng() - 0.5) * 55;
        vy += (rng() - 0.5) * 55;
        ctx.lineTo(vx, vy);
      }
      ctx.stroke();
    }
    // Ornamental inner border inlay
    ctx.strokeStyle = isSanctuary ? 'rgba(212, 175, 55, 0.36)' : 'rgba(147, 51, 234, 0.32)';
    ctx.lineWidth = 2.5;
    ctx.strokeRect(18, 18, 220, 220);
  } else if (biome === 'payon_cave' || biome === 'payon_temple') {
    const isTemple = biome === 'payon_temple';
    for (let i = 0; i < 680; i++) {
      const x = rng() * 256;
      const y = rng() * 256;
      const a = 0.05 + rng() * 0.08;
      ctx.fillStyle =
        rng() > 0.45 ? `rgba(186, 204, 224, ${a})` : `rgba(12, 16, 24, ${a * 1.4})`;
      ctx.fillRect(x, y, 2 + rng() * 3, 2 + rng() * 3);
    }
    if (isTemple) {
      // Cracked oriental temple flagstone border & faded vermilion/bronze rune frame
      ctx.strokeStyle = 'rgba(153, 27, 27, 0.28)';
      ctx.lineWidth = 3;
      ctx.strokeRect(16, 16, 224, 224);
      for (let i = 0; i < 5; i++) {
        let cx = 24 + rng() * 208;
        let cy = 24 + rng() * 208;
        ctx.strokeStyle = 'rgba(10, 14, 20, 0.45)';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.moveTo(cx, cy);
        for (let s = 0; s < 3; s++) {
          cx += (rng() - 0.5) * 44;
          cy += (rng() - 0.5) * 44;
          ctx.lineTo(cx, cy);
        }
        ctx.stroke();
      }
    } else {
      for (let i = 0; i < 26; i++) {
        const px = 12 + rng() * 232;
        const py = 12 + rng() * 232;
        ctx.fillStyle = 'rgba(100, 116, 139, 0.34)';
        ctx.beginPath();
        ctx.ellipse(px, py, 3 + rng() * 5, 2 + rng() * 3.5, rng() * Math.PI, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  } else if (biome === 'snow') {
    // Wind-swept snowdrift ripples and subtle frost glints
    for (let i = 0; i < 18; i++) {
      const sx = rng() * 220;
      const sy = rng() * 256;
      const len = 35 + rng() * 75;
      ctx.strokeStyle =
        rng() > 0.45 ? 'rgba(255, 255, 255, 0.34)' : 'rgba(148, 178, 206, 0.28)';
      ctx.lineWidth = 3 + rng() * 4;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(sx, sy);
      ctx.quadraticCurveTo(sx + len * 0.5, sy + (rng() - 0.5) * 14, sx + len, sy + (rng() - 0.5) * 8);
      ctx.stroke();
    }
    for (let i = 0; i < 320; i++) {
      const x = rng() * 256;
      const y = rng() * 256;
      ctx.fillStyle =
        rng() > 0.4 ? 'rgba(255, 255, 255, 0.26)' : 'rgba(125, 162, 196, 0.16)';
      ctx.fillRect(x, y, 2 + rng() * 2.5, 2 + rng() * 2.5);
    }
  } else if (biome === 'cavern') {
    // Cavern earth grain, pebbles, and damp mineral flecks
    for (let i = 0; i < 750; i++) {
      const x = rng() * 256;
      const y = rng() * 256;
      const a = 0.05 + rng() * 0.09;
      ctx.fillStyle =
        rng() > 0.45 ? `rgba(214, 178, 140, ${a})` : `rgba(20, 12, 8, ${a * 1.4})`;
      ctx.fillRect(x, y, 2 + rng() * 3.5, 2 + rng() * 3.5);
    }
    for (let i = 0; i < 28; i++) {
      const px = 12 + rng() * 232;
      const py = 12 + rng() * 232;
      ctx.fillStyle =
        rng() > 0.4 ? 'rgba(120, 92, 68, 0.38)' : 'rgba(46, 32, 22, 0.42)';
      ctx.beginPath();
      ctx.ellipse(px, py, 3 + rng() * 5, 2 + rng() * 3.5, rng() * Math.PI, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (biome === 'volcanic') {
    // Basalt grain, charred ash, and subtle dark-red ember veins
    for (let i = 0; i < 720; i++) {
      const x = rng() * 256;
      const y = rng() * 256;
      const a = 0.05 + rng() * 0.09;
      ctx.fillStyle =
        rng() > 0.55 ? `rgba(248, 113, 113, ${a * 0.75})` : `rgba(12, 6, 6, ${a * 1.4})`;
      ctx.fillRect(x, y, 2 + rng() * 3, 2 + rng() * 3);
    }
    for (let i = 0; i < 7; i++) {
      let vx = rng() * 256;
      let vy = rng() * 256;
      ctx.strokeStyle =
        rng() > 0.45 ? 'rgba(220, 68, 38, 0.24)' : 'rgba(20, 10, 10, 0.45)';
      ctx.lineWidth = 1.6 + rng() * 1.6;
      ctx.beginPath();
      ctx.moveTo(vx, vy);
      for (let s = 0; s < 4; s++) {
        vx += (rng() - 0.5) * 44;
        vy += (rng() - 0.5) * 44;
        ctx.lineTo(vx, vy);
      }
      ctx.stroke();
    }
  } else {
    // Default stone slab grain & hairline cracks
    for (let i = 0; i < 820; i++) {
      const x = rng() * 256;
      const y = rng() * 256;
      const alpha = 0.035 + rng() * 0.06;
      ctx.fillStyle =
        rng() > 0.5 ? `rgba(255,255,255,${alpha})` : `rgba(0,0,0,${alpha * 1.15})`;
      ctx.fillRect(x, y, 2 + rng() * 3, 2 + rng() * 3);
    }
    for (let i = 0; i < 4; i++) {
      let cx = 20 + rng() * 216;
      let cy = 20 + rng() * 216;
      ctx.strokeStyle = 'rgba(10, 15, 24, 0.32)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      for (let s = 0; s < 3; s++) {
        cx += (rng() - 0.5) * 46;
        cy += (rng() - 0.5) * 46;
        ctx.lineTo(cx, cy);
      }
      ctx.stroke();
    }
  }

  // Soft beveled border seam matching biome
  ctx.strokeStyle = seamHex;
  ctx.lineWidth =
    biome === 'forest' || biome === 'snow' || biome === 'prontera_meadow' || biome === 'prontera_woods'
      ? 5
      : 7;
  ctx.strokeRect(3, 3, 250, 250);

  ctx.strokeStyle =
    biome === 'snow' || biome === 'climax_sanctuary'
      ? 'rgba(255,255,255,0.28)'
      : 'rgba(255,255,255,0.055)';
  ctx.lineWidth = 2;
  ctx.strokeRect(8, 8, 240, 240);

  return finalizeColorTexture(canvas, maxAniso);
}

function createDirtTrailTexture(maxAniso: number): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(256, 256);
  const rng = createRng(0xa17a4d22);
  ctx.fillStyle = '#9c7850';
  ctx.fillRect(0, 0, 256, 256);

  for (let i = 0; i < 540; i++) {
    const x = rng() * 256;
    const y = rng() * 256;
    const a = 0.06 + rng() * 0.1;
    ctx.fillStyle = rng() > 0.45 ? `rgba(235, 205, 165, ${a})` : `rgba(68, 44, 24, ${a * 1.3})`;
    ctx.fillRect(x, y, 2 + rng() * 4, 2 + rng() * 4);
  }
  for (let i = 0; i < 24; i++) {
    const px = 12 + rng() * 232;
    const py = 12 + rng() * 232;
    ctx.fillStyle = 'rgba(92, 68, 44, 0.35)';
    ctx.beginPath();
    ctx.ellipse(px, py, 3 + rng() * 4, 2 + rng() * 3, rng() * Math.PI, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.strokeStyle = 'rgba(78, 56, 34, 0.45)';
  ctx.lineWidth = 5;
  ctx.strokeRect(2.5, 2.5, 251, 251);
  return finalizeColorTexture(canvas, maxAniso);
}

function createSewerWaterTexture(maxAniso: number): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(256, 256);
  const rng = createRng(0x1f4e4588);
  const grad = ctx.createLinearGradient(0, 0, 0, 256);
  grad.addColorStop(0, '#163d34');
  grad.addColorStop(0.5, '#1d4d42');
  grad.addColorStop(1, '#12312a');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 256);

  // Murky ripples & sluggish current streaks
  for (let i = 0; i < 24; i++) {
    const sx = rng() * 256;
    const sy = rng() * 256;
    ctx.strokeStyle =
      rng() > 0.4 ? 'rgba(134, 239, 172, 0.18)' : 'rgba(5, 20, 16, 0.32)';
    ctx.lineWidth = 2 + rng() * 3;
    ctx.beginPath();
    ctx.moveTo(sx, sy);
    ctx.quadraticCurveTo(sx + (rng() - 0.5) * 28, sy + 24, sx + (rng() - 0.5) * 16, sy + 52);
    ctx.stroke();
  }
  // Olive moss scum patches along edges
  for (let i = 0; i < 14; i++) {
    const cx = rng() * 256;
    const cy = rng() * 256;
    const rad = 10 + rng() * 22;
    const g = ctx.createRadialGradient(cx, cy, 2, cx, cy, rad);
    g.addColorStop(0, 'rgba(101, 163, 13, 0.28)');
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 256, 256);
  }
  ctx.strokeStyle = 'rgba(15, 36, 30, 0.72)';
  ctx.lineWidth = 8;
  ctx.strokeRect(4, 4, 248, 248);
  return finalizeColorTexture(canvas, maxAniso);
}

function createFrozenWaterTexture(maxAniso: number): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(256, 256);
  const rng = createRng(0x41a29b11);

  const grad = ctx.createLinearGradient(0, 0, 256, 256);
  grad.addColorStop(0, '#0c6b8e');
  grad.addColorStop(0.5, '#1588b3');
  grad.addColorStop(1, '#095574');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 256);

  // Translucent frozen water depth swells
  for (let i = 0; i < 18; i++) {
    const cx = rng() * 256;
    const cy = rng() * 256;
    const rad = 24 + rng() * 52;
    const g = ctx.createRadialGradient(cx, cy, 4, cx, cy, rad);
    g.addColorStop(
      0,
      rng() > 0.45 ? 'rgba(186, 230, 253, 0.24)' : 'rgba(7, 45, 70, 0.28)',
    );
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 256, 256);
  }

  // Crisp ice fracture veins over frozen water
  for (let i = 0; i < 14; i++) {
    let x = rng() * 256;
    let y = rng() * 256;
    ctx.strokeStyle =
      rng() > 0.35 ? 'rgba(224, 242, 254, 0.62)' : 'rgba(255, 255, 255, 0.78)';
    ctx.lineWidth = 1.2 + rng() * 1.6;
    ctx.beginPath();
    ctx.moveTo(x, y);
    for (let s = 0; s < 4; s++) {
      x += (rng() - 0.5) * 58;
      y += (rng() - 0.5) * 58;
      ctx.lineTo(x, y);
    }
    ctx.stroke();
  }

  // Frosted shoreline rim
  ctx.strokeStyle = 'rgba(224, 242, 254, 0.65)';
  ctx.lineWidth = 10;
  ctx.strokeRect(5, 5, 246, 246);

  return finalizeColorTexture(canvas, maxAniso);
}

function createMoltenLavaTexture(maxAniso: number): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(256, 256);
  const rng = createRng(0xf9731619);

  ctx.fillStyle = '#ea580c';
  ctx.fillRect(0, 0, 256, 256);

  // Hot yellow-orange magma currents
  for (let i = 0; i < 20; i++) {
    const cx = rng() * 256;
    const cy = rng() * 256;
    const rad = 22 + rng() * 48;
    const g = ctx.createRadialGradient(cx, cy, 3, cx, cy, rad);
    g.addColorStop(0, 'rgba(254, 240, 138, 0.75)');
    g.addColorStop(0.5, 'rgba(249, 115, 22, 0.45)');
    g.addColorStop(1, 'rgba(153, 27, 27, 0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 256, 256);
  }

  // Dark cooled basalt crust islands
  for (let i = 0; i < 24; i++) {
    const cx = rng() * 256;
    const cy = rng() * 256;
    ctx.fillStyle = 'rgba(41, 16, 14, 0.72)';
    ctx.beginPath();
    ctx.ellipse(cx, cy, 8 + rng() * 18, 5 + rng() * 12, rng() * Math.PI, 0, Math.PI * 2);
    ctx.fill();
  }

  return finalizeColorTexture(canvas, maxAniso);
}

function createBarkTexture(maxAniso: number): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(256, 256);
  const rng = createRng(0x5c3a1e91);
  ctx.fillStyle = '#4a311e';
  ctx.fillRect(0, 0, 256, 256);

  for (let i = 0; i < 160; i++) {
    const x = rng() * 256;
    const y = rng() * 256;
    const h = 24 + rng() * 64;
    ctx.fillStyle =
      rng() > 0.45 ? 'rgba(24, 14, 8, 0.42)' : 'rgba(120, 82, 52, 0.25)';
    ctx.fillRect(x, y, 2 + rng() * 4, h);
  }

  return finalizeColorTexture(canvas, maxAniso);
}

function createMossyStoneTexture(maxAniso: number): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(256, 256);
  const rng = createRng(0x3f621277);
  ctx.fillStyle = '#57534e';
  ctx.fillRect(0, 0, 256, 256);

  for (let i = 0; i < 480; i++) {
    const x = rng() * 256;
    const y = rng() * 256;
    ctx.fillStyle =
      rng() > 0.45 ? 'rgba(255,255,255,0.06)' : 'rgba(0,0,0,0.12)';
    ctx.fillRect(x, y, 3 + rng() * 4, 3 + rng() * 4);
  }
  for (let i = 0; i < 24; i++) {
    const cx = rng() * 256;
    const cy = rng() * 256;
    const g = ctx.createRadialGradient(cx, cy, 2, cx, cy, 18 + rng() * 24);
    g.addColorStop(0, 'rgba(63, 128, 52, 0.52)');
    g.addColorStop(1, 'rgba(63, 128, 52, 0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 256, 256);
  }

  return finalizeColorTexture(canvas, maxAniso);
}

function createStoneWallTexture(maxAniso: number): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(256, 256);
  const rng = createRng(0x4b556301);
  ctx.fillStyle = '#4b5563';
  ctx.fillRect(0, 0, 256, 256);

  const rows = 4;
  const rowH = 256 / rows;
  for (let r = 0; r < rows; r++) {
    const offset = r % 2 === 0 ? 0 : 64;
    const cols = 3;
    const colW = 256 / cols;
    for (let c = -1; c <= cols; c++) {
      const bx = c * colW + offset;
      const by = r * rowH;
      const shade = 68 + Math.floor(rng() * 22);
      ctx.fillStyle = `rgb(${shade}, ${shade + 5}, ${shade + 12})`;
      ctx.fillRect(bx + 3, by + 3, colW - 6, rowH - 6);
      ctx.strokeStyle = 'rgba(15, 23, 42, 0.55)';
      ctx.lineWidth = 3;
      ctx.strokeRect(bx + 2, by + 2, colW - 4, rowH - 4);
    }
  }
  return finalizeColorTexture(canvas, maxAniso);
}

function createBarrelTexture(explosive: boolean, maxAniso: number): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(256, 256);
  ctx.fillStyle = explosive ? '#7f1d1d' : '#6b4423';
  ctx.fillRect(0, 0, 256, 256);

  for (let i = 0; i < 12; i++) {
    const x = (i * 256) / 12;
    ctx.fillStyle = i % 2 === 0 ? 'rgba(0,0,0,0.12)' : 'rgba(255,255,255,0.05)';
    ctx.fillRect(x, 0, 256 / 12, 256);
    ctx.fillStyle = 'rgba(0,0,0,0.28)';
    ctx.fillRect(x, 0, 2, 256);
  }

  if (explosive) {
    ctx.fillStyle = '#f59e0b';
    ctx.fillRect(0, 102, 256, 52);
    ctx.fillStyle = '#111827';
    for (let x = -64; x < 320; x += 32) {
      ctx.beginPath();
      ctx.moveTo(x, 102);
      ctx.lineTo(x + 16, 102);
      ctx.lineTo(x + 36, 154);
      ctx.lineTo(x + 20, 154);
      ctx.closePath();
      ctx.fill();
    }
  }

  return finalizeColorTexture(canvas, maxAniso);
}

function createContactShadowTexture(): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(128, 128);
  const grad = ctx.createRadialGradient(64, 64, 6, 64, 64, 60);
  grad.addColorStop(0, 'rgba(0, 0, 0, 0.55)');
  grad.addColorStop(0.6, 'rgba(0, 0, 0, 0.22)');
  grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 128, 128);
  const tex = new THREE.CanvasTexture(canvas);
  tex.needsUpdate = true;
  return tex;
}

function createWagonWoodTexture(maxAniso: number): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(256, 256);
  const rng = createRng(0x5b3a2211);
  ctx.fillStyle = '#5b3a22';
  ctx.fillRect(0, 0, 256, 256);

  const planks = 6;
  const plankH = 256 / planks;
  for (let p = 0; p < planks; p++) {
    const y = p * plankH;
    const tone = 78 + Math.floor(rng() * 24);
    ctx.fillStyle = `rgb(${tone + 18}, ${Math.floor(tone * 0.68)}, ${Math.floor(tone * 0.42)})`;
    ctx.fillRect(0, y + 2, 256, plankH - 4);

    for (let g = 0; g < 18; g++) {
      const gy = y + 4 + rng() * (plankH - 8);
      ctx.fillStyle = rng() > 0.5 ? 'rgba(0,0,0,0.14)' : 'rgba(255,220,180,0.06)';
      ctx.fillRect(0, gy, 256, 1.5);
    }

    ctx.fillStyle = 'rgba(15, 10, 6, 0.55)';
    ctx.fillRect(0, y, 256, 2.5);
  }

  return finalizeColorTexture(canvas, maxAniso);
}

function createHayStrawTexture(maxAniso: number): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(256, 256);
  const rng = createRng(0xca9a3844);
  ctx.fillStyle = '#ca9a38';
  ctx.fillRect(0, 0, 256, 256);

  for (let i = 0; i < 650; i++) {
    const x = rng() * 256;
    const y = rng() * 256;
    const len = 10 + rng() * 22;
    const angle = (rng() - 0.5) * 0.45;
    ctx.strokeStyle =
      rng() > 0.45 ? 'rgba(253, 224, 71, 0.35)' : 'rgba(113, 63, 18, 0.32)';
    ctx.lineWidth = 1.4 + rng() * 1.4;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + Math.cos(angle) * len, y + Math.sin(angle) * len);
    ctx.stroke();
  }

  return finalizeColorTexture(canvas, maxAniso);
}

function createForestVinesTexture(maxAniso: number): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(256, 256);
  const rng = createRng(0x2f6a31b9);

  // Deep mossy forest floor base
  ctx.fillStyle = '#1f3b1e';
  ctx.fillRect(0, 0, 256, 256);

  // Organic soil & moss blotches
  for (let i = 0; i < 60; i++) {
    const x = rng() * 256;
    const y = rng() * 256;
    const r = 14 + rng() * 34;
    const grad = ctx.createRadialGradient(x, y, 2, x, y, r);
    const tone =
      rng() > 0.45 ? 'rgba(54, 108, 42, 0.45)' : 'rgba(28, 46, 22, 0.52)';
    grad.addColorStop(0, tone);
    grad.addColorStop(1, 'rgba(31, 59, 30, 0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }

  // Thick tall grass tufts
  for (let i = 0; i < 240; i++) {
    const x = rng() * 256;
    const y = rng() * 256;
    const len = 8 + rng() * 16;
    const angle = -Math.PI / 2 + (rng() - 0.5) * 1.1;
    ctx.strokeStyle =
      rng() > 0.5 ? 'rgba(101, 163, 45, 0.55)' : 'rgba(63, 122, 46, 0.52)';
    ctx.lineWidth = 1.4 + rng() * 1.4;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + Math.cos(angle) * len, y + Math.sin(angle) * len);
    ctx.stroke();
  }

  // Intertwined creeping vines (cipós) crossing the tile
  for (let v = 0; v < 12; v++) {
    const vertical = v % 2 === 0;
    const startX = vertical ? 16 + rng() * 224 : 0;
    const startY = vertical ? 0 : 16 + rng() * 224;
    const endX = vertical ? startX + (rng() - 0.5) * 80 : 256;
    const endY = vertical ? 256 : startY + (rng() - 0.5) * 80;
    const cp1x = (startX + endX) * 0.33 + (rng() - 0.5) * 70;
    const cp1y = (startY + endY) * 0.33 + (rng() - 0.5) * 70;
    const cp2x = (startX + endX) * 0.66 + (rng() - 0.5) * 70;
    const cp2y = (startY + endY) * 0.66 + (rng() - 0.5) * 70;

    // Vine shadow
    ctx.strokeStyle = 'rgba(12, 26, 12, 0.68)';
    ctx.lineWidth = 6.5;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(startX + 2, startY + 2);
    ctx.bezierCurveTo(cp1x + 2, cp1y + 2, cp2x + 2, cp2y + 2, endX + 2, endY + 2);
    ctx.stroke();

    // Vine stem
    ctx.strokeStyle = v % 3 === 0 ? '#4d7c0f' : '#3f6212';
    ctx.lineWidth = 4.2;
    ctx.beginPath();
    ctx.moveTo(startX, startY);
    ctx.bezierCurveTo(cp1x, cp1y, cp2x, cp2y, endX, endY);
    ctx.stroke();

    // Vine highlight
    ctx.strokeStyle = 'rgba(163, 230, 53, 0.45)';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(startX - 1, startY - 1);
    ctx.bezierCurveTo(cp1x - 1, cp1y - 1, cp2x - 1, cp2y - 1, endX - 1, endY - 1);
    ctx.stroke();
  }

  // Leaf clusters & thorns along the vines
  for (let l = 0; l < 64; l++) {
    const lx = 12 + rng() * 232;
    const ly = 12 + rng() * 232;
    const rot = rng() * Math.PI * 2;
    const rx = 4.5 + rng() * 4;
    const ry = 2.2 + rng() * 2;
    ctx.save();
    ctx.translate(lx, ly);
    ctx.rotate(rot);
    ctx.fillStyle = rng() > 0.4 ? '#65a30d' : '#4d7c0f';
    ctx.beginPath();
    ctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  // Subtle tile border framing
  ctx.strokeStyle = 'rgba(20, 42, 18, 0.65)';
  ctx.lineWidth = 5;
  ctx.strokeRect(2.5, 2.5, 251, 251);

  return finalizeColorTexture(canvas, maxAniso);
}

export function createProceduralTextures(renderer: THREE.WebGLRenderer): ProceduralTextures {
  const maxAniso = Math.min(8, renderer.capabilities.getMaxAnisotropy());

  const defaultQuad: FloorTextureQuad = [
    createBiomeFloorTexture('default', 0, '#323c4e', '#1c232f', maxAniso),
    createBiomeFloorTexture('default', 1, '#2b3343', '#181e29', maxAniso),
    createBiomeFloorTexture('default', 2, '#242b38', '#151a24', maxAniso),
    createBiomeFloorTexture('default', 3, '#374256', '#1e2532', maxAniso),
  ];

  const forestQuad: FloorTextureQuad = [
    createBiomeFloorTexture('forest', 0, '#2e542a', '#1d381b', maxAniso),
    createBiomeFloorTexture('forest', 1, '#365f2f', '#223f1e', maxAniso),
    createBiomeFloorTexture('forest', 2, '#264624', '#182e17', maxAniso),
    createBiomeFloorTexture('forest', 3, '#3f6b35', '#274821', maxAniso),
  ];

  const snowQuad: FloorTextureQuad = [
    createBiomeFloorTexture('snow', 0, '#dce7f2', '#adc1d6', maxAniso),
    createBiomeFloorTexture('snow', 1, '#d1dfec', '#a2b7cd', maxAniso),
    createBiomeFloorTexture('snow', 2, '#e6eff8', '#b8cae0', maxAniso),
    createBiomeFloorTexture('snow', 3, '#c5d6e6', '#98aec5', maxAniso),
  ];

  const cavernQuad: FloorTextureQuad = [
    createBiomeFloorTexture('cavern', 0, '#4f3a29', '#2e2015', maxAniso),
    createBiomeFloorTexture('cavern', 1, '#443122', '#281c12', maxAniso),
    createBiomeFloorTexture('cavern', 2, '#5a432f', '#362619', maxAniso),
    createBiomeFloorTexture('cavern', 3, '#3a291d', '#22170f', maxAniso),
  ];

  const volcanicQuad: FloorTextureQuad = [
    createBiomeFloorTexture('volcanic', 0, '#54221d', '#31110e', maxAniso),
    createBiomeFloorTexture('volcanic', 1, '#461b17', '#290e0c', maxAniso),
    createBiomeFloorTexture('volcanic', 2, '#602821', '#381410', maxAniso),
    createBiomeFloorTexture('volcanic', 3, '#3a1614', '#220b0a', maxAniso),
  ];

  const pronteraMeadowQuad: FloorTextureQuad = [
    createBiomeFloorTexture('prontera_meadow', 0, '#5a8f3d', '#3e6929', maxAniso),
    createBiomeFloorTexture('prontera_meadow', 1, '#669c46', '#46732f', maxAniso),
    createBiomeFloorTexture('prontera_meadow', 2, '#508236', '#385e24', maxAniso),
    createBiomeFloorTexture('prontera_meadow', 3, '#6ea54b', '#4d7c33', maxAniso),
  ];

  const pronteraWoodsQuad: FloorTextureQuad = [
    createBiomeFloorTexture('prontera_woods', 0, '#2a4626', '#192b17', maxAniso),
    createBiomeFloorTexture('prontera_woods', 1, '#344c29', '#203219', maxAniso),
    createBiomeFloorTexture('prontera_woods', 2, '#243a21', '#152414', maxAniso),
    createBiomeFloorTexture('prontera_woods', 3, '#3c4d2b', '#26341a', maxAniso),
  ];

  const pronteraSewersQuad: FloorTextureQuad = [
    createBiomeFloorTexture('prontera_sewers', 0, '#364147', '#1d2729', maxAniso),
    createBiomeFloorTexture('prontera_sewers', 1, '#2f3a3f', '#192224', maxAniso),
    createBiomeFloorTexture('prontera_sewers', 2, '#3d494d', '#222d2f', maxAniso),
    createBiomeFloorTexture('prontera_sewers', 3, '#2b3539', '#161e20', maxAniso),
  ];

  const climaxSanctuaryQuad: FloorTextureQuad = [
    createBiomeFloorTexture('climax_sanctuary', 0, '#ded7c8', '#b0a48c', maxAniso),
    createBiomeFloorTexture('climax_sanctuary', 1, '#d4ccb9', '#a69a82', maxAniso),
    createBiomeFloorTexture('climax_sanctuary', 2, '#e6e0d2', '#b9ae97', maxAniso),
    createBiomeFloorTexture('climax_sanctuary', 3, '#ccc3af', '#9c9078', maxAniso),
  ];

  const climaxProfaneQuad: FloorTextureQuad = [
    createBiomeFloorTexture('climax_profane', 0, '#2c2438', '#171122', maxAniso),
    createBiomeFloorTexture('climax_profane', 1, '#251e30', '#120d1b', maxAniso),
    createBiomeFloorTexture('climax_profane', 2, '#342a42', '#1d152a', maxAniso),
    createBiomeFloorTexture('climax_profane', 3, '#20192b', '#0f0a17', maxAniso),
  ];

  const payonFieldsQuad: FloorTextureQuad = [
    createBiomeFloorTexture('payon_fields', 0, '#6e4a31', '#472d1b', maxAniso),
    createBiomeFloorTexture('payon_fields', 1, '#7a5438', '#503420', maxAniso),
    createBiomeFloorTexture('payon_fields', 2, '#62412b', '#3f2818', maxAniso),
    createBiomeFloorTexture('payon_fields', 3, '#835b3d', '#583923', maxAniso),
  ];

  const payonClearingQuad: FloorTextureQuad = [
    createBiomeFloorTexture('payon_clearing', 0, '#7c5d3a', '#533c23', maxAniso),
    createBiomeFloorTexture('payon_clearing', 1, '#876741', '#5c4327', maxAniso),
    createBiomeFloorTexture('payon_clearing', 2, '#6e5232', '#49351e', maxAniso),
    createBiomeFloorTexture('payon_clearing', 3, '#726038', '#4c3e23', maxAniso),
  ];

  const payonCaveQuad: FloorTextureQuad = [
    createBiomeFloorTexture('payon_cave', 0, '#3a4552', '#222933', maxAniso),
    createBiomeFloorTexture('payon_cave', 1, '#323c48', '#1d232b', maxAniso),
    createBiomeFloorTexture('payon_cave', 2, '#434f5e', '#28303b', maxAniso),
    createBiomeFloorTexture('payon_cave', 3, '#2c3540', '#181d24', maxAniso),
  ];

  const payonTempleQuad: FloorTextureQuad = [
    createBiomeFloorTexture('payon_temple', 0, '#3d3942', '#221f26', maxAniso),
    createBiomeFloorTexture('payon_temple', 1, '#35313a', '#1d1a21', maxAniso),
    createBiomeFloorTexture('payon_temple', 2, '#47414d', '#29242e', maxAniso),
    createBiomeFloorTexture('payon_temple', 3, '#302c34', '#18151b', maxAniso),
  ];

  const biomeFloors: Record<ArenaBiome, FloorTextureQuad> = {
    default: defaultQuad,
    forest: forestQuad,
    snow: snowQuad,
    cavern: cavernQuad,
    volcanic: volcanicQuad,
    prontera_meadow: pronteraMeadowQuad,
    prontera_woods: pronteraWoodsQuad,
    prontera_sewers: pronteraSewersQuad,
    climax_sanctuary: climaxSanctuaryQuad,
    climax_profane: climaxProfaneQuad,
    payon_fields: payonFieldsQuad,
    payon_clearing: payonClearingQuad,
    payon_cave: payonCaveQuad,
    payon_temple: payonTempleQuad,
  };

  const dirtTrail = createDirtTrailTexture(maxAniso);
  const sewerWater = createSewerWaterTexture(maxAniso);
  const frozenWater = createFrozenWaterTexture(maxAniso);
  const forestVines = createForestVinesTexture(maxAniso);
  const moltenLava = createMoltenLavaTexture(maxAniso);
  const barkWood = createBarkTexture(maxAniso);
  const mossyStone = createMossyStoneTexture(maxAniso);
  const stoneWall = createStoneWallTexture(maxAniso);
  const barrelWood = createBarrelTexture(false, maxAniso);
  const barrelHazard = createBarrelTexture(true, maxAniso);
  const wagonWood = createWagonWoodTexture(maxAniso);
  const hayStraw = createHayStrawTexture(maxAniso);
  const contactShadow = createContactShadowTexture();

  return {
    floorLight: defaultQuad[0],
    floorDark: defaultQuad[2],
    biomeFloors,
    dirtTrail,
    sewerWater,
    frozenWater,
    forestVines,
    moltenLava,
    barkWood,
    mossyStone,
    stoneWall,
    barrelWood,
    barrelHazard,
    wagonWood,
    hayStraw,
    contactShadow,
    dispose: () => {
      Object.values(biomeFloors).forEach((quad) => quad.forEach((t) => t.dispose()));
      dirtTrail.dispose();
      sewerWater.dispose();
      frozenWater.dispose();
      forestVines.dispose();
      moltenLava.dispose();
      barkWood.dispose();
      mossyStone.dispose();
      stoneWall.dispose();
      barrelWood.dispose();
      barrelHazard.dispose();
      wagonWood.dispose();
      hayStraw.dispose();
      contactShadow.dispose();
    },
  };
}
