import React from 'react';
import {
  computeActiveEquipmentSets,
  EQUIPMENT_SETS,
  EquipmentSetDefinition,
  getItemSetId,
} from '../game/equipment';
import {
  Act1MarketOffer,
  EquipmentSlotKey,
  RunRewardOption,
  UnitLoadout,
} from '../game/types';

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
 * using crisp unboxed typography (Zero-Pill discipline).
 */
export const EquipmentSetSynergyList: React.FC<EquipmentSetSynergyListProps> = ({
  loadout,
  compact = false,
}) => {
  const sets = computeActiveEquipmentSets(loadout);
  if (sets.length === 0) return null;

  return (
    <div
      className={`rounded-lg border border-emerald-700/45 bg-emerald-950/20 ${
        compact ? 'p-2.5 space-y-1.5' : 'p-3 space-y-2'
      }`}
    >
      <div className="text-[11px] font-bold uppercase tracking-wider text-emerald-300">
        Sinergias de Conjunto
      </div>
      <div className="space-y-2">
        {sets.map((s) => (
          <div
            key={s.setId}
            className="border-l-2 border-emerald-500/60 pl-2.5 space-y-0.5 text-[11px]"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="font-bold text-emerald-200">{s.def.name}</span>
              <span className="font-mono text-[10px] font-bold tabular-nums text-emerald-300 shrink-0">
                {s.equippedCount}/{s.totalPieces} peças
              </span>
            </div>
            <div
              className={
                s.active2pc
                  ? 'text-emerald-300 font-semibold leading-snug'
                  : 'text-[#8b7d69] leading-snug'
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
                    : 'text-[#8b7d69] leading-snug'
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
