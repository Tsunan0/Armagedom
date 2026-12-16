import React from 'react';
import { Sparkles } from 'lucide-react';
import {
  computeActiveEquipmentSets,
  EQUIPMENT_SETS,
  EquipmentSetDefinition,
  getItemSetId,
} from '../game/equipment';
import { getEquipmentSetSpriteKey } from '../game/spriteCatalog';
import {
  Act1MarketOffer,
  EquipmentSlotKey,
  RunRewardOption,
  UnitLoadout,
} from '../game/types';
import { SpriteImage } from './SpriteVisuals';

export function getItemSetDef(
  slot: EquipmentSlotKey,
  itemId?: string,
): EquipmentSetDefinition | null {
  if (!itemId) return null;
  const setId = getItemSetId(slot, itemId);
  return setId ? EQUIPMENT_SETS[setId] : null;
}

export function getOfferOrRewardSetDef(
  item: Pick<
    Act1MarketOffer | RunRewardOption,
    'kind' | 'mainHandId' | 'offHandId' | 'armorId' | 'ringId' | 'amuletId'
  >,
): EquipmentSetDefinition | null {
  if (item.kind === 'weapon' && item.mainHandId) {
    return getItemSetDef('mainHand', item.mainHandId);
  }
  if (item.kind === 'offhand' && item.offHandId) {
    return getItemSetDef('offHand', item.offHandId);
  }
  if (item.kind === 'armor' && item.armorId) {
    return getItemSetDef('armor', item.armorId);
  }
  if (item.kind === 'ring' && item.ringId) {
    return getItemSetDef('ring', item.ringId);
  }
  if (item.kind === 'amulet' && item.amuletId) {
    return getItemSetDef('amulet', item.amuletId);
  }
  return null;
}

interface EquipmentSetSynergyListProps {
  loadout: UnitLoadout;
  compact?: boolean;
}

/**
 * Displays equipped Equipment Set progress and unlocked 2-piece / 3-piece synergies
 * in clean Ragnarok-inspired royal-emerald framing with optional set emblem sprites.
 */
export const EquipmentSetSynergyList: React.FC<EquipmentSetSynergyListProps> = ({
  loadout,
  compact = false,
}) => {
  const sets = computeActiveEquipmentSets(loadout);
  if (sets.length === 0) return null;

  return (
    <div
      className={`rounded-xl border border-emerald-400/50 bg-gradient-to-b from-[#133538]/90 to-[#0e2329]/95 ${
        compact ? 'p-2.5 space-y-2' : 'p-3.5 space-y-2.5'
      }`}
    >
      <div className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-emerald-300">
        <Sparkles className="w-3.5 h-3.5 text-emerald-300 shrink-0" />
        Sinergias de Conjunto
      </div>
      <div className="space-y-2">
        {sets.map((s) => (
          <div
            key={s.setId}
            className="rounded-lg border border-emerald-500/30 bg-[#0b1b21]/80 p-2 space-y-1 text-[11px]"
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <div className="w-6 h-6 rounded border border-emerald-400/50 bg-[#122e33] flex items-center justify-center shrink-0 overflow-hidden">
                  <SpriteImage
                    spriteKey={getEquipmentSetSpriteKey(s.setId)}
                    alt={s.def.name}
                    className="w-full h-full object-contain p-0.5"
                    fallback={<Sparkles className="w-3 h-3 text-emerald-300" />}
                  />
                </div>
                <span className="font-bold text-emerald-100 truncate">{s.def.name}</span>
              </div>
              <span className="font-mono text-[10px] font-bold tabular-nums text-[#f4cc6c] shrink-0">
                {s.equippedCount}/{s.totalPieces} peças
              </span>
            </div>
            <div
              className={
                s.active2pc
                  ? 'text-emerald-300 font-semibold leading-snug'
                  : 'text-[#89a5c7] leading-snug'
              }
            >
              <span className="font-mono text-[10px] uppercase">
                {s.active2pc ? '✓ 2p:' : '· 2p:'}
              </span>{' '}
              {s.def.tier2Label}
            </div>
            {s.def.tier3Label && (
              <div
                className={
                  s.active3pc
                    ? 'text-emerald-300 font-semibold leading-snug'
                    : 'text-[#89a5c7] leading-snug'
                }
              >
                <span className="font-mono text-[10px] uppercase">
                  {s.active3pc ? '✓ 3p:' : '· 3p:'}
                </span>{' '}
                {s.def.tier3Label}
              </div>
            )}
          </div>
        ))}
      </div>
    </div>
  );
};
