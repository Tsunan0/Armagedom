import React, { useEffect, useRef, useState } from 'react';
import {
  BookOpen,
  CircleDot,
  Crosshair,
  Crown,
  Flame,
  FlaskConical,
  Gem,
  HardHat,
  Heart,
  Shield,
  Skull,
  Sparkles,
  Sword,
  Swords,
  Wand2,
} from 'lucide-react';
import { ELEMENT_META } from '../game/elements';
import {
  AMULETS,
  ARMORS,
  EQUIPMENT_SETS,
  HELMETS,
  MAIN_HAND_WEAPONS,
  OFF_HAND_ITEMS,
  RINGS,
} from '../game/equipment';
import { MONSTER_SUBCLASSES } from '../game/monsters';
import { PROFESSION_DEFINITIONS, resolveProfessionId } from '../game/professions';
import {
  getConsumableSpriteKey,
  getEquipmentSpriteKey,
  getMonsterSpriteKey,
  getSkillSpriteKey,
  getStatusSpriteKey,
} from '../game/spriteCatalog';
import {
  AnalyzedSpriteSheet,
  analyzeSpriteSheetUrl,
  CameraDir8,
  cameraDir8ToResolved,
  getCachedAnalyzedSheet,
  getCachedLoadedImage,
  getSpriteSheetEnvelope,
  selectSpriteSheetFrame,
  SpriteAnimState,
  SpriteSheetMode,
} from '../game/spriteSheetAnalyzer';
import {
  DEFAULT_HEAD_OFFSET,
  HeadAnchorOffset,
  HeadAnimationOffsets,
  resolveHeadOffsetForAnim,
  SpriteResolutionSource,
  useSpriteStore,
  useSpriteStoreVersion,
} from '../game/spriteStore';
import {
  AmuletId,
  ArmorId,
  ConsumableId,
  ElementType,
  EquipmentSlotKey,
  HelmetId,
  HeroGender,
  ItemRarity,
  MainHandId,
  MonsterSubclassId,
  OffHandId,
  ProfessionId,
  RingId,
  UnitLoadout,
} from '../game/types';

export function useResolvedSpriteUrl(
  primaryKey: string,
  fallbackKey?: string,
): { url: string | null; source: SpriteResolutionSource; pixelated: boolean } {
  const { resolve, spriteSmoothing } = useSpriteStore();
  const primary = resolve(primaryKey);
  if (primary.url) {
    return {
      url: primary.url,
      source: primary.source,
      pixelated: spriteSmoothing === 'pixelated',
    };
  }
  if (fallbackKey) {
    const fb = resolve(fallbackKey);
    if (fb.url) {
      return {
        url: fb.url,
        source: fb.source,
        pixelated: spriteSmoothing === 'pixelated',
      };
    }
  }
  return {
    url: null,
    source: 'missing',
    pixelated: spriteSmoothing === 'pixelated',
  };
}

export function useAnalyzedSpriteSheet(
  url: string | null,
  mode: SpriteSheetMode = 'body',
  rowIndex?: number,
): AnalyzedSpriteSheet | null {
  const version = useSpriteStoreVersion();
  const [sheet, setSheet] = useState<AnalyzedSpriteSheet | null>(() =>
    url ? getCachedAnalyzedSheet(url, mode, rowIndex) : null,
  );

  useEffect(() => {
    if (!url) {
      setSheet((prev) => (prev === null ? prev : null));
      return;
    }
    const cached = getCachedAnalyzedSheet(url, mode, rowIndex);
    if (cached) {
      setSheet((prev) => (prev === cached ? prev : cached));
      return;
    }
    let alive = true;
    void analyzeSpriteSheetUrl(url, mode, rowIndex).then((res) => {
      if (alive) setSheet((prev) => (prev === res ? prev : res));
    });
    return () => {
      alive = false;
    };
  }, [url, mode, rowIndex, version]);

  return sheet;
}

/**
 * Renders a cleanly cropped single frame (or live animation) from a Ragnarok-style
 * sprite sheet, with optional layered Head/Hair composition over the body's neck anchor.
 */
export const CroppedSpriteCanvas: React.FC<{
  bodyUrl: string;
  bodyMode?: SpriteSheetMode;
  bodyRowIndex?: number;
  overrideSheet?: AnalyzedSpriteSheet | null;
  headUrl?: string | null;
  headRowIndex?: number;
  headOffset?: HeadAnchorOffset;
  headOffsetsByAnim?: HeadAnimationOffsets;
  fallbackHeadOffset?: HeadAnchorOffset;
  animState?: SpriteAnimState;
  dir8?: CameraDir8;
  animated?: boolean;
  animSpeed?: number;
  pinnedFrameIndex?: number | null;
  pinTarget?: 'body' | 'head';
  onFrameChange?: (frameIndex: number, frameCount: number) => void;
  pixelated?: boolean;
  canvasSize?: number;
  className?: string;
}> = ({
  bodyUrl,
  bodyMode = 'body',
  bodyRowIndex,
  overrideSheet = null,
  headUrl = null,
  headRowIndex,
  headOffset,
  headOffsetsByAnim,
  fallbackHeadOffset = DEFAULT_HEAD_OFFSET,
  animState = 'idle',
  dir8 = 'S',
  animated = false,
  animSpeed = 1,
  pinnedFrameIndex = null,
  pinTarget = 'body',
  onFrameChange,
  pixelated = true,
  canvasSize = 160,
  className = 'w-full h-full',
}) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const startTimeRef = useRef<number>(performance.now());
  const lastReportedRef = useRef<{ idx: number; count: number }>({ idx: -1, count: -1 });
  const onFrameChangeRef = useRef(onFrameChange);
  onFrameChangeRef.current = onFrameChange;

  const storeVersion = useSpriteStoreVersion();
  const analyzedBodySheet = useAnalyzedSpriteSheet(bodyUrl, bodyMode, bodyRowIndex);
  const bodySheet = overrideSheet ?? analyzedBodySheet;
  const headSheet = useAnalyzedSpriteSheet(headUrl, 'head', headRowIndex);
  const effectiveHeadOffset =
    headOffset ??
    resolveHeadOffsetForAnim(headOffsetsByAnim, animState, dir8, fallbackHeadOffset);

  useEffect(() => {
    startTimeRef.current = performance.now();
  }, [bodyUrl, animState, dir8]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !bodySheet) return;
    const bodyDrawable: CanvasImageSource | null =
      bodySheet.processedCanvas ?? getCachedLoadedImage(bodyUrl);
    if (!bodyDrawable) return;
    const headDrawable: CanvasImageSource | null = headSheet
      ? (headSheet.processedCanvas ?? (headUrl ? getCachedLoadedImage(headUrl) : null))
      : null;

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const dir = cameraDir8ToResolved(dir8);

    const isPinned = pinnedFrameIndex !== null && pinnedFrameIndex !== undefined;
    const bodyForcedIndex = isPinned ? pinnedFrameIndex : undefined;
    const headForcedIndex = isPinned ? pinnedFrameIndex : undefined;

    const drawAt = (tSec: number) => {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      ctx.imageSmoothingEnabled = !pixelated;

      const bodyPick = selectSpriteSheetFrame(bodySheet, animState, dir, tSec, undefined, {
        forcedFrameIndex: bodyForcedIndex,
      });
      const bf = bodyPick.frame;

      // Single uniform scale across the entire sprite sheet so wide leap/attack/cast frames
      // never shrink relative to standing frames (consistent for all monsters and heroes).
      const sheetEnvelope = getSpriteSheetEnvelope(bodySheet);
      const padBottom = Math.round(canvas.height * 0.08);
      const padTop =
        bodyMode === 'head'
          ? Math.round(canvas.height * 0.1)
          : headSheet
            ? Math.round(canvas.height * 0.28)
            : Math.round(canvas.height * 0.08);
      const availH = Math.max(16, canvas.height - padBottom - padTop);
      const availW = Math.max(16, canvas.width * 0.88);
      const scaleBySheetH = availH / Math.max(1, sheetEnvelope.maxHeightPx);
      const scaleBySheetW = availW / Math.max(1, sheetEnvelope.maxWidthPx);
      const scale = Math.min(scaleBySheetH, scaleBySheetW);

      const drawW = bf.w * scale;
      const drawH = bf.h * scale;
      const standingH = bodySheet.baseHeightPx * scale;
      // Reduce walk lateral foot-sway displacement by 30% for a steadier, centered stride
      const lateralDamp = animState === 'walk' ? 0.7 : 1;
      const footOffsetX =
        bodyMode === 'head'
          ? 0
          : (0.5 - bf.footXNorm) * drawW * (bodyPick.flipX ? -1 : 1) * lateralDamp;
      const centeredX = (canvas.width - drawW) / 2;
      const minDrawX = Math.min(2, centeredX);
      const maxDrawX = Math.max(canvas.width - drawW - 2, centeredX);
      const drawX = Math.max(minDrawX, Math.min(maxDrawX, centeredX + footOffsetX));
      const drawY =
        bodyMode === 'head'
          ? (canvas.height - drawH) / 2
          : canvas.height - padBottom - drawH;

      ctx.save();
      if (bodyPick.flipX) {
        ctx.translate(drawX + drawW / 2, 0);
        ctx.scale(-1, 1);
        ctx.drawImage(bodyDrawable, bf.x, bf.y, bf.w, bf.h, -drawW / 2, drawY, drawW, drawH);
      } else {
        ctx.drawImage(bodyDrawable, bf.x, bf.y, bf.w, bf.h, drawX, drawY, drawW, drawH);
      }
      ctx.restore();

      let reportedIdx = bodyPick.frameIndex;
      let reportedCount = bodyPick.frameCount;

      // Composite Head/Hair layer anchored onto the body's collar/neck
      const headHasFallen = headSheet ? headSheet.deadFront[0] !== headSheet.previewFrame : false;
      if (headSheet && headDrawable && bodyMode === 'body' && (!bf.isFallenPose || headHasFallen)) {
        const headPick = selectSpriteSheetFrame(headSheet, animState, dir, tSec, undefined, {
          forcedFrameIndex: headForcedIndex,
        });
        if (pinTarget === 'head') {
          reportedIdx = headPick.frameIndex;
          reportedCount = headPick.frameCount;
        }
        const hf = headPick.frame;
        const bodyAnchors = bodySheet.anchors;
        const headAnchors = headSheet.anchors;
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

        const headBaseH = Math.max(1, headSheet.baseHeightPx || hf.h);
        const bodyBaseH = Math.max(1, bodySheet.baseHeightPx);
        const rawRatio = headBaseH / bodyBaseH;
        const is2xHeadOnSmallerBody =
          !hasMetaHeadContract &&
          bodyBaseH <= 142 &&
          headBaseH >= 52 &&
          rawRatio > 0.46;
        const isMatchedPixelDensity =
          !is2xHeadOnSmallerBody && rawRatio >= 0.25 && rawRatio <= 0.76;
        const useExplicitContractScale =
          hasExplicitHeadMeta || typeof metaHeadScale === 'number';
        const effectiveMetaScale = metaHeadScale ?? 1;
        const headScale = useExplicitContractScale
          ? (standingH * skullTopRatio * effectiveMetaScale * effectiveHeadOffset.scale) / headBaseH
          : isMatchedPixelDensity
            ? scale * effectiveHeadOffset.scale
            : is2xHeadOnSmallerBody
              ? (standingH / 166) * effectiveHeadOffset.scale
              : (standingH * skullTopRatio * effectiveHeadOffset.scale) / headBaseH;
        const hDrawW = hf.w * headScale;
        const hDrawH = hf.h * headScale;

        // Anchor relative to the skull top so long ponytails drape down the back without floating up
        const skullH = Math.min(
          hDrawH,
          standingH * skullTopRatio * effectiveMetaScale * effectiveHeadOffset.scale,
        );
        const signedMetaOffsetX =
          headPick.flipX && headSheet.mirrorRightViaFlipX !== false
            ? -metaHeadOffsetX
            : metaHeadOffsetX;
        const totalOffsetX = effectiveHeadOffset.x + signedMetaOffsetX;
        const totalOffsetY = effectiveHeadOffset.y + metaHeadOffsetY;
        const neckXLocal = bodyPick.flipX ? 1 - bf.neckXNorm : bf.neckXNorm;
        const anchorX = drawX + neckXLocal * drawW + totalOffsetX * standingH;
        const anchorY =
          drawY +
          (1 - bf.neckYFromBottomNorm) * drawH -
          totalOffsetY * standingH;

        const hx = anchorX - hDrawW / 2;
        const hy = bf.isFallenPose
          ? drawY + drawH * 0.16 - totalOffsetY * standingH
          : anchorY - skullH * skullTopAboveNeckFactor;

        ctx.save();
        if (headPick.flipX) {
          ctx.translate(hx + hDrawW / 2, 0);
          ctx.scale(-1, 1);
          ctx.drawImage(headDrawable, hf.x, hf.y, hf.w, hf.h, -hDrawW / 2, hy, hDrawW, hDrawH);
        } else {
          ctx.drawImage(headDrawable, hf.x, hf.y, hf.w, hf.h, hx, hy, hDrawW, hDrawH);
        }
        ctx.restore();
      } else if (pinTarget === 'head' && headSheet) {
        const headPick = selectSpriteSheetFrame(headSheet, animState, dir, tSec, undefined, {
          forcedFrameIndex: headForcedIndex,
        });
        reportedIdx = headPick.frameIndex;
        reportedCount = headPick.frameCount;
      }

      if (
        onFrameChangeRef.current &&
        (lastReportedRef.current.idx !== reportedIdx ||
          lastReportedRef.current.count !== reportedCount)
      ) {
        lastReportedRef.current = { idx: reportedIdx, count: reportedCount };
        onFrameChangeRef.current(reportedIdx, reportedCount);
      }
    };

    if (!animated || isPinned) {
      drawAt(0);
      return;
    }

    let rafId = 0;
    const safeSpeed = Math.max(0.05, animSpeed);
    const loop = (now: number) => {
      drawAt(((now - startTimeRef.current) / 1000) * safeSpeed);
      rafId = requestAnimationFrame(loop);
    };
    rafId = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(rafId);
  }, [
    bodySheet,
    headSheet,
    bodyUrl,
    headUrl,
    bodyMode,
    effectiveHeadOffset.x,
    effectiveHeadOffset.y,
    effectiveHeadOffset.scale,
    animState,
    dir8,
    animated,
    animSpeed,
    pinnedFrameIndex,
    pinTarget,
    pixelated,
    storeVersion,
  ]);

  return (
    <canvas
      ref={canvasRef}
      width={canvasSize}
      height={canvasSize}
      className={`${className} object-contain ${pixelated ? 'sprite-pixelated' : ''}`}
    />
  );
};

export const SpriteImage: React.FC<{
  spriteKey: string;
  fallbackKey?: string;
  alt: string;
  className?: string;
  fallback: React.ReactNode;
}> = ({ spriteKey, fallbackKey, alt, className = 'w-full h-full object-contain', fallback }) => {
  const { url, pixelated } = useResolvedSpriteUrl(spriteKey, fallbackKey);
  if (!url) return <>{fallback}</>;
  return (
    <img
      src={url}
      alt={alt}
      draggable={false}
      className={`${className} ${pixelated ? 'sprite-pixelated' : ''}`}
    />
  );
};

export const UnitAvatarFrame: React.FC<{
  isMonster?: boolean;
  profession?: ProfessionId | string;
  gender?: HeroGender;
  headSpriteId?: string;
  monsterSubclass?: MonsterSubclassId;
  team?: 'blue' | 'red';
  size?: 'xs' | 'sm' | 'md' | 'lg' | 'xl';
  active?: boolean;
  isBoss?: boolean;
  name?: string;
  className?: string;
}> = ({
  isMonster = false,
  profession,
  gender = 'male',
  headSpriteId,
  monsterSubclass,
  team = 'blue',
  size = 'md',
  active = false,
  isBoss = false,
  name = '',
  className = '',
}) => {
  const profId = resolveProfessionId(profession);
  const profDef = PROFESSION_DEFINITIONS[profId];
  const monsterSub = monsterSubclass ? MONSTER_SUBCLASSES[monsterSubclass] : undefined;

  const { resolve, resolveHeroLayers, spriteSmoothing } = useSpriteStore();
  const pixelated = spriteSmoothing === 'pixelated';

  const monsterUrl =
    isMonster && monsterSubclass
      ? resolve(getMonsterSpriteKey(monsterSubclass)).url
      : null;
  const heroLayers = !isMonster
    ? resolveHeroLayers(profId, gender, headSpriteId, name || profId)
    : null;

  const dimClass =
    size === 'xs'
      ? 'w-7 h-7 rounded-md'
      : size === 'sm'
        ? 'w-9 h-9 rounded-lg'
        : size === 'md'
          ? 'w-12 h-12 rounded-lg'
          : size === 'lg'
            ? 'w-16 h-16 rounded-xl'
            : 'w-24 h-24 rounded-xl';

  const borderClass = active
    ? 'border-[#f4cc6c] shadow-[0_0_12px_rgba(244,204,108,0.45)]'
    : isBoss
      ? 'border-amber-400/90 shadow-[0_0_10px_rgba(251,191,36,0.3)]'
      : team === 'blue'
        ? 'border-[#4f8ef7]/80'
        : 'border-rose-400/80';

  const bgClass =
    team === 'blue'
      ? 'bg-gradient-to-b from-[#1e3a6e] to-[#11203d]'
      : 'bg-gradient-to-b from-[#4a1c2a] to-[#231018]';

  const accentHex = isMonster
    ? monsterSub
      ? (ELEMENT_META[monsterSub.element]?.colorHex ?? '#f43f5e')
      : '#f43f5e'
    : profDef.colorHex;

  const iconDim =
    size === 'xs'
      ? 'w-3.5 h-3.5'
      : size === 'sm'
        ? 'w-4 h-4'
        : size === 'md'
          ? 'w-5 h-5'
          : size === 'lg'
            ? 'w-7 h-7'
            : 'w-10 h-10';

  const canvasPx =
    size === 'xs' ? 56 : size === 'sm' ? 72 : size === 'md' ? 96 : size === 'lg' ? 128 : 160;

  return (
    <div
      className={`relative shrink-0 overflow-hidden border-2 ${dimClass} ${borderClass} ${bgClass} flex items-center justify-center ${className}`}
    >
      {/* Subtle classic RPG inner top highlight */}
      <div className="pointer-events-none absolute inset-x-0 top-0 h-1/3 bg-gradient-to-b from-white/12 to-transparent" />
      {isMonster && monsterUrl ? (
        <CroppedSpriteCanvas
          bodyUrl={monsterUrl}
          bodyMode="monster"
          pixelated={pixelated}
          canvasSize={canvasPx}
          className="relative z-10 w-full h-full p-0.5"
        />
      ) : !isMonster && heroLayers?.portraitUrl ? (
        <img
          src={heroLayers.portraitUrl}
          alt={name || profDef.name}
          draggable={false}
          className={`relative z-10 w-full h-full object-contain p-0.5 ${pixelated ? 'sprite-pixelated' : ''}`}
        />
      ) : !isMonster && heroLayers?.bodyUrl ? (
        <CroppedSpriteCanvas
          bodyUrl={heroLayers.bodyUrl}
          bodyMode="body"
          headUrl={heroLayers.headUrl}
          headRowIndex={heroLayers.headAtlasRow}
          headOffsetsByAnim={heroLayers.headOffsetsByAnim}
          fallbackHeadOffset={heroLayers.headOffset}
          pixelated={pixelated}
          canvasSize={canvasPx}
          className="relative z-10 w-full h-full p-0.5"
        />
      ) : (
        <div
          className="relative z-10 flex items-center justify-center"
          style={{ color: accentHex }}
        >
          {isMonster ? (
            isBoss ? (
              <Crown className={iconDim} />
            ) : (
              <Skull className={iconDim} />
            )
          ) : profId === 'swordsman' ? (
            <Shield className={iconDim} />
          ) : profId === 'archer' || profId === 'gunslinger' ? (
            <Crosshair className={iconDim} />
          ) : profId === 'mage' ? (
            <Flame className={iconDim} />
          ) : profId === 'acolyte' ? (
            <Sparkles className={iconDim} />
          ) : profId === 'thief' ? (
            <Sword className={iconDim} />
          ) : profId === 'merchant' ? (
            <Gem className={iconDim} />
          ) : (
            <Swords className={iconDim} />
          )}
        </div>
      )}
      {isBoss && (
        <span
          title="Chefe / MVP"
          className="absolute bottom-0 inset-x-0 z-20 bg-gradient-to-r from-amber-600/95 via-yellow-400/95 to-amber-600/95 text-[8px] font-black tracking-wider text-[#1a1004] text-center leading-tight"
        >
          MVP
        </span>
      )}
    </div>
  );
};

function getRarityFrameClasses(rarity?: ItemRarity, hasSet?: boolean): string {
  if (rarity === 'epic') {
    return 'border-purple-400/90 bg-gradient-to-b from-[#331c54] to-[#1a1030] shadow-[inset_0_1px_0_rgba(233,213,255,0.28),0_0_10px_rgba(168,85,247,0.28)]';
  }
  if (rarity === 'rare') {
    return 'border-sky-400/85 bg-gradient-to-b from-[#17395c] to-[#0f223b] shadow-[inset_0_1px_0_rgba(186,230,253,0.25),0_0_8px_rgba(56,189,248,0.22)]';
  }
  if (hasSet) {
    return 'border-emerald-400/80 bg-gradient-to-b from-[#143d35] to-[#0d2420] shadow-[inset_0_1px_0_rgba(167,243,208,0.22)]';
  }
  return 'border-[#4a6b9c]/85 bg-gradient-to-b from-[#1e3254] to-[#132038] shadow-[inset_0_1px_0_rgba(255,255,255,0.14)]';
}

function renderFallbackEquipIcon(
  slot: EquipmentSlotKey,
  itemId: string,
  iconClass: string,
): React.ReactNode {
  if (slot === 'mainHand') {
    const w = MAIN_HAND_WEAPONS[itemId as MainHandId];
    if (w?.weaponCategory === 'longbow_2h' || w?.weaponCategory === 'crossbow_1h' || w?.weaponCategory === 'pistol_1h' || w?.weaponCategory === 'rifle_2h') {
      return <Crosshair className={`${iconClass} text-amber-300`} />;
    }
    if (w?.isMagic) {
      return <Wand2 className={`${iconClass} text-cyan-300`} />;
    }
    return <Swords className={`${iconClass} text-amber-200`} />;
  }
  if (slot === 'offHand') {
    const o = OFF_HAND_ITEMS[itemId as OffHandId];
    if (o?.offHandCategory === 'tome') return <BookOpen className={`${iconClass} text-sky-300`} />;
    if (o?.isWeapon) return <Sword className={`${iconClass} text-amber-200`} />;
    return <Shield className={`${iconClass} text-sky-300`} />;
  }
  if (slot === 'armor') {
    return <Shield className={`${iconClass} text-indigo-200`} />;
  }
  if (slot === 'helmet') {
    return <HardHat className={`${iconClass} text-amber-200`} />;
  }
  if (slot === 'ring') {
    return <CircleDot className={`${iconClass} text-emerald-300`} />;
  }
  return <Gem className={`${iconClass} text-purple-300`} />;
}

export const EquipmentSlotTile: React.FC<{
  slot: EquipmentSlotKey;
  itemId: string;
  rarity?: ItemRarity;
  refineLevel?: number;
  imbuedElement?: ElementType;
  isSetItem?: boolean;
  size?: 'xs' | 'sm' | 'md' | 'lg';
  selected?: boolean;
  emptyLabel?: string;
  title?: string;
  onClick?: () => void;
  className?: string;
}> = ({
  slot,
  itemId,
  rarity = 'normal',
  refineLevel = 0,
  imbuedElement,
  isSetItem = false,
  size = 'md',
  selected = false,
  emptyLabel,
  title,
  onClick,
  className = '',
}) => {
  const isEmpty = !itemId || itemId === 'none';
  const spriteKey = !isEmpty ? getEquipmentSpriteKey(slot, itemId) : '';
  const { url, pixelated } = useResolvedSpriteUrl(spriteKey);

  const dimClass =
    size === 'xs'
      ? 'w-7 h-7 rounded-md'
      : size === 'sm'
        ? 'w-9 h-9 rounded-lg'
        : size === 'md'
          ? 'w-12 h-12 rounded-lg'
          : 'w-14 h-14 rounded-xl';

  const iconClass =
    size === 'xs'
      ? 'w-3.5 h-3.5'
      : size === 'sm'
        ? 'w-4 h-4'
        : size === 'md'
          ? 'w-5 h-5'
          : 'w-6 h-6';

  const frameClass = isEmpty
    ? 'border-[#30476e]/70 bg-[#0d1729]/80 border-dashed'
    : getRarityFrameClasses(rarity, isSetItem);

  const selectedRing = selected
    ? 'ring-2 ring-[#f4cc6c] ring-offset-1 ring-offset-[#0e182b]'
    : '';

  const elemColor = imbuedElement ? ELEMENT_META[imbuedElement]?.colorHex : undefined;

  const content = (
    <>
      {isEmpty ? (
        <span className="text-[9px] font-semibold uppercase tracking-wider text-[#5f7aa6] select-none">
          {emptyLabel ?? '—'}
        </span>
      ) : url ? (
        <img
          src={url}
          alt={title ?? itemId}
          draggable={false}
          className={`w-full h-full object-contain p-1 ${pixelated ? 'sprite-pixelated' : ''}`}
        />
      ) : (
        renderFallbackEquipIcon(slot, itemId, iconClass)
      )}

      {!isEmpty && refineLevel > 0 && (
        <span
          className={`absolute -top-1 -right-1 rounded px-1 py-px font-mono text-[9px] font-extrabold leading-none tabular-nums shadow ${
            refineLevel >= 7
              ? 'bg-gradient-to-r from-amber-300 to-yellow-200 text-[#1b1103] border border-amber-500'
              : 'bg-[#12213d] text-amber-300 border border-amber-400/70'
          }`}
        >
          +{refineLevel}
        </span>
      )}

      {!isEmpty && elemColor && (
        <span
          title={`Imbuído: ${imbuedElement}`}
          className="absolute bottom-0.5 left-0.5 w-2 h-2 rounded-full border border-[#0b1322]"
          style={{ backgroundColor: elemColor }}
        />
      )}

      {!isEmpty && isSetItem && (
        <span
          title="Peça de Conjunto"
          className="absolute bottom-0.5 right-0.5 w-2 h-2 rounded-sm bg-emerald-400 border border-[#0b1322]"
        />
      )}
    </>
  );

  if (onClick) {
    return (
      <button
        type="button"
        onClick={onClick}
        title={title}
        className={`relative shrink-0 border-2 flex items-center justify-center transition duration-150 hover:brightness-115 cursor-pointer ${dimClass} ${frameClass} ${selectedRing} ${className}`}
      >
        {content}
      </button>
    );
  }

  return (
    <div
      title={title}
      className={`relative shrink-0 border-2 flex items-center justify-center ${dimClass} ${frameClass} ${selectedRing} ${className}`}
    >
      {content}
    </div>
  );
};

export const ConsumableIconTile: React.FC<{
  consumableId: ConsumableId;
  count?: number;
  size?: 'xs' | 'sm' | 'md';
  className?: string;
}> = ({ consumableId, count, size = 'sm', className = '' }) => {
  const { url, pixelated } = useResolvedSpriteUrl(getConsumableSpriteKey(consumableId));
  const dimClass =
    size === 'xs'
      ? 'w-7 h-7 rounded-md'
      : size === 'sm'
        ? 'w-9 h-9 rounded-lg'
        : 'w-11 h-11 rounded-lg';

  const tintClass =
    consumableId === 'potion' || consumableId === 'greater_potion'
      ? 'border-rose-400/75 from-[#4a1829] to-[#260d17] text-rose-300'
      : consumableId === 'mana_herb'
        ? 'border-sky-400/75 from-[#15355a] to-[#0c1f38] text-sky-300'
        : consumableId === 'antidote'
          ? 'border-emerald-400/75 from-[#144033] to-[#0b241d] text-emerald-300'
          : consumableId === 'elemental_oil'
            ? 'border-amber-400/75 from-[#472d12] to-[#261708] text-amber-300'
            : 'border-indigo-400/75 from-[#252759] to-[#131533] text-indigo-300';

  return (
    <div
      className={`relative shrink-0 border bg-gradient-to-b flex items-center justify-center ${dimClass} ${tintClass} ${className}`}
    >
      {url ? (
        <img
          src={url}
          alt={consumableId}
          draggable={false}
          className={`w-full h-full object-contain p-1 ${pixelated ? 'sprite-pixelated' : ''}`}
        />
      ) : consumableId === 'potion' || consumableId === 'greater_potion' ? (
        <Heart className="w-4 h-4" />
      ) : (
        <FlaskConical className="w-4 h-4" />
      )}
      {count !== undefined && (
        <span className="absolute -bottom-1 -right-1 rounded bg-[#0c1628] border border-[#4a6b9c] px-1 font-mono text-[9px] font-bold text-[#f4f7ff] tabular-nums leading-tight">
          {count}
        </span>
      )}
    </div>
  );
};

export const SkillIconTile: React.FC<{
  skillId: string;
  name: string;
  accentHex?: string;
  cooldown?: number;
  isPassive?: boolean;
  size?: 'sm' | 'md';
  fallbackIcon?: React.ReactNode;
}> = ({
  skillId,
  name,
  accentHex = '#38bdf8',
  cooldown = 0,
  isPassive = false,
  size = 'sm',
  fallbackIcon,
}) => {
  const { url, pixelated } = useResolvedSpriteUrl(getSkillSpriteKey(skillId));
  const dim = size === 'sm' ? 'w-8 h-8 rounded-md' : 'w-10 h-10 rounded-lg';

  return (
    <div
      className={`relative shrink-0 ${dim} border overflow-hidden flex items-center justify-center ${
        isPassive
          ? 'border-amber-400/50 bg-[#192845]'
          : 'border-[#4a6ea6]/80 bg-gradient-to-b from-[#203963] to-[#11203b]'
      }`}
    >
      {url ? (
        <img
          src={url}
          alt={name}
          draggable={false}
          className={`w-full h-full object-contain p-0.5 ${pixelated ? 'sprite-pixelated' : ''} ${
            cooldown > 0 ? 'opacity-40 grayscale' : ''
          }`}
        />
      ) : (
        <span
          style={{ color: accentHex }}
          className={cooldown > 0 ? 'opacity-45' : ''}
        >
          {fallbackIcon ?? <Sparkles className="w-4 h-4" />}
        </span>
      )}
      {cooldown > 0 && (
        <span className="absolute inset-0 flex items-center justify-center bg-[#09111f]/75 font-mono text-xs font-extrabold text-amber-300 tabular-nums">
          {cooldown}
        </span>
      )}
    </div>
  );
};

export const StatusIconChip: React.FC<{
  statusId: string;
  label: string;
  badgeClass: string;
  title?: string;
}> = ({ statusId, label, badgeClass, title }) => {
  const { url, pixelated } = useResolvedSpriteUrl(getStatusSpriteKey(statusId));
  return (
    <span
      title={title}
      className={`inline-flex items-center gap-1 rounded border px-1.5 py-0.5 text-[10px] font-bold ${badgeClass}`}
    >
      {url && (
        <img
          src={url}
          alt={label}
          draggable={false}
          className={`w-3.5 h-3.5 object-contain ${pixelated ? 'sprite-pixelated' : ''}`}
        />
      )}
      {label}
    </span>
  );
};

/**
 * Classic Ragnarok Alt+Q inspired 6-slot Paperdoll panel.
 * Displays the hero portrait/sprite centered among Helmet, MainHand, Armor, OffHand, Ring & Amulet.
 */
export const HeroPaperdoll: React.FC<{
  heroName: string;
  profession: ProfessionId;
  gender?: HeroGender;
  headSpriteId?: string;
  loadout: UnitLoadout;
  level?: number;
  selectedSlot?: EquipmentSlotKey | null;
  onSelectSlot?: (slot: EquipmentSlotKey) => void;
  compact?: boolean;
}> = ({
  heroName,
  profession,
  gender = 'male',
  headSpriteId,
  loadout,
  level,
  selectedSlot = null,
  onSelectSlot,
  compact = false,
}) => {
  const profDef = PROFESSION_DEFINITIONS[resolveProfessionId(profession)];
  const mainDef = MAIN_HAND_WEAPONS[loadout.mainHand];
  const offDef = OFF_HAND_ITEMS[loadout.offHand];
  const armorDef = ARMORS[loadout.armor];
  const helmId = (loadout.helmet ?? 'none') as HelmetId;
  const helmDef = HELMETS[helmId];
  const ringDef = RINGS[loadout.ring];
  const amuletDef = AMULETS[loadout.amulet];

  const slotSize = compact ? 'sm' : 'md';

  const makeSlotMeta = (slot: EquipmentSlotKey) => {
    if (slot === 'helmet') {
      return {
        label: 'Cabeça',
        itemId: helmId,
        name: helmId === 'none' ? 'Vazio' : helmDef?.name ?? helmId,
        rarity: loadout.helmetRarity ?? 'normal',
        refine: loadout.helmetRefine ?? 0,
        setId: undefined,
      };
    }
    if (slot === 'mainHand') {
      return {
        label: 'Arma',
        itemId: loadout.mainHand,
        name: mainDef?.name ?? loadout.mainHand,
        rarity: loadout.mainHandRarity ?? 'normal',
        refine: loadout.mainHandRefine ?? 0,
        imbued: loadout.imbuedElement,
        setId: mainDef?.setId,
      };
    }
    if (slot === 'offHand') {
      return {
        label: 'Secund.',
        itemId: loadout.offHand,
        name: loadout.offHand === 'none' ? 'Vazio' : offDef?.name ?? loadout.offHand,
        rarity: loadout.offHandRarity ?? 'normal',
        refine: loadout.offHandRefine ?? 0,
        setId: offDef?.setId,
      };
    }
    if (slot === 'armor') {
      return {
        label: 'Armadura',
        itemId: loadout.armor,
        name: armorDef?.name ?? loadout.armor,
        rarity: loadout.armorRarity ?? 'normal',
        refine: loadout.armorRefine ?? 0,
        imbued: loadout.armorElement,
        setId: armorDef?.setId,
      };
    }
    if (slot === 'ring') {
      return {
        label: 'Anel',
        itemId: loadout.ring,
        name: loadout.ring === 'none' ? 'Vazio' : ringDef?.name ?? loadout.ring,
        rarity: loadout.ringRarity ?? 'normal',
        refine: loadout.ringRefine ?? 0,
        setId: ringDef?.setId,
      };
    }
    return {
      label: 'Amuleto',
      itemId: loadout.amulet,
      name: loadout.amulet === 'none' ? 'Vazio' : amuletDef?.name ?? loadout.amulet,
      rarity: loadout.amuletRarity ?? 'normal',
      refine: loadout.amuletRefine ?? 0,
      setId: amuletDef?.setId,
    };
  };

  const renderSlotCell = (slot: EquipmentSlotKey, align: 'left' | 'right' | 'center' = 'center') => {
    const m = makeSlotMeta(slot);
    const setName = m.setId ? EQUIPMENT_SETS[m.setId]?.name : undefined;
    const tooltip = `${m.label}: ${m.name}${m.refine > 0 ? ` (+${m.refine})` : ''}${setName ? ` · Conjunto ${setName}` : ''}`;
    return (
      <div
        className={`flex flex-col ${
          align === 'left' ? 'items-start' : align === 'right' ? 'items-end' : 'items-center'
        } gap-1`}
      >
        <EquipmentSlotTile
          slot={slot}
          itemId={m.itemId}
          rarity={m.rarity}
          refineLevel={m.refine}
          imbuedElement={m.imbued}
          isSetItem={Boolean(m.setId)}
          size={slotSize}
          selected={selectedSlot === slot}
          emptyLabel={m.label.slice(0, 3)}
          title={tooltip}
          onClick={onSelectSlot ? () => onSelectSlot(slot) : undefined}
        />
        <span className="text-[10px] font-medium text-[#b9cce8] max-w-[82px] truncate leading-tight">
          {m.name}
        </span>
      </div>
    );
  };

  return (
    <div className="ro-subpanel rounded-xl p-3">
      <div className="flex items-center justify-between gap-2 pb-2 mb-2.5 border-b border-[#2b446e]">
        <div className="min-w-0">
          <div className="font-display text-xs font-bold tracking-wide text-[#f7e7ba] truncate">
            {heroName}
          </div>
          <div className="text-[10px] text-[#9cb6db]">
            {profDef.name}
            {level !== undefined ? ` · Nv ${level}` : ''}
          </div>
        </div>
        <span className="font-mono text-[10px] font-semibold uppercase tracking-wider text-[#7fa4d8]">
          Equipamento
        </span>
      </div>

      {/* Classic 3-column symmetric Paperdoll grid */}
      <div className="grid grid-cols-3 items-center gap-2">
        {/* Top Row: Empty / Helmet / Empty */}
        <div />
        {renderSlotCell('helmet', 'center')}
        <div />

        {/* Middle Row: MainHand / Hero Showcase / OffHand */}
        {renderSlotCell('mainHand', 'center')}
        <div className="flex flex-col items-center justify-center py-1">
          <UnitAvatarFrame
            profession={profession}
            gender={gender}
            headSpriteId={headSpriteId}
            team="blue"
            size={compact ? 'lg' : 'xl'}
            active
            name={heroName}
          />
        </div>
        {renderSlotCell('offHand', 'center')}

        {/* Bottom Row: Ring / Armor / Amulet */}
        {renderSlotCell('ring', 'center')}
        {renderSlotCell('armor', 'center')}
        {renderSlotCell('amulet', 'center')}
      </div>
    </div>
  );
};
