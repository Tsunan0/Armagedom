import React, { useMemo, useState } from 'react';
import { Archive, CheckSquare, Shield, Sparkles, Square, X } from 'lucide-react';
import {
  findEquippedHeroForInstance,
  formatItemInstanceLabel,
  getRarityBonusSummary,
} from '../game/itemInstances';
import { OwnedItemInstance, RunState } from '../game/types';

interface RetireAdventurersModalProps {
  run: RunState;
  currentChestCount: number;
  isTpk?: boolean;
  onCancel: () => void;
  onConfirmRetire: (selectedItemUids: number[]) => void;
}

const RARITY_BADGE_STYLE: Record<string, string> = {
  normal: 'text-[#d6cbb8] border-[#3d2e20]',
  rare: 'text-sky-300 border-sky-500/45',
  epic: 'text-purple-300 border-purple-500/50',
};

const SLOT_LABEL: Record<string, string> = {
  mainHand: 'Mão Principal',
  offHand: 'Mão Secundária',
  armor: 'Armadura',
  helmet: 'Capacete',
  ring: 'Anel',
  amulet: 'Amuleto',
};

export const RetireAdventurersModal: React.FC<RetireAdventurersModalProps> = ({
  run,
  currentChestCount,
  isTpk = false,
  onCancel,
  onConfirmRetire,
}) => {
  const sortedItems = useMemo(() => {
    const rank = (inst: OwnedItemInstance) => {
      const rarityWeight = inst.rarity === 'epic' ? 300 : inst.rarity === 'rare' ? 200 : 100;
      const apprenticePenalty = inst.itemId.startsWith('apprentice_') ? -150 : 0;
      return rarityWeight + (inst.refineLevel ?? 0) * 15 + apprenticePenalty;
    };
    return [...run.itemInstances].sort((a, b) => rank(b) - rank(a));
  }, [run.itemInstances]);

  const [selectedUids, setSelectedUids] = useState<number[]>(() =>
    sortedItems
      .filter((inst) => !inst.itemId.startsWith('apprentice_'))
      .map((inst) => inst.uid),
  );

  const selectedSet = useMemo(() => new Set(selectedUids), [selectedUids]);

  const toggleUid = (uid: number) => {
    setSelectedUids((prev) =>
      prev.includes(uid) ? prev.filter((id) => id !== uid) : [...prev, uid],
    );
  };

  const selectNonApprentice = () => {
    setSelectedUids(
      sortedItems.filter((i) => !i.itemId.startsWith('apprentice_')).map((i) => i.uid),
    );
  };

  const selectAll = () => {
    setSelectedUids(sortedItems.map((i) => i.uid));
  };

  const clearSelection = () => {
    setSelectedUids([]);
  };

  const getItemLocationLabel = (inst: OwnedItemInstance): string => {
    const equippedBy = findEquippedHeroForInstance(run.reserveSquad, inst);
    if (equippedBy) {
      return `Equipado em ${equippedBy.label.split(',')[0]}`;
    }
    const carrier = run.reserveSquad.find((h) =>
      (h.backpack ?? []).some(
        (e) => e.kind === 'item' && e.itemUid === inst.uid,
      ),
    );
    if (carrier) {
      return `Mochila de ${carrier.label.split(',')[0]}`;
    }
    return 'Baú da Expedição';
  };

  return (
    <div className="pointer-events-auto fixed inset-0 z-50 flex items-center justify-center bg-[#090706]/85 p-4">
      <div className="w-full max-w-2xl max-h-[88vh] flex flex-col rounded-xl border border-amber-500/50 bg-[#14100d] shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="flex items-start justify-between gap-3 border-b border-[#3a2b1d] bg-[#1a140f] px-5 py-4">
          <div className="space-y-1">
            <h2 className="font-display text-base font-bold text-[#f7f1e3] flex items-center gap-2">
              <Archive className="w-4 h-4 text-amber-300" />
              Aposentar Aventureiros &amp; Guardar no Baú Espiritual
            </h2>
            <p className="text-xs text-[#b7ab98] leading-snug">
              {isTpk
                ? 'Sua companhia caiu em TPK. Escolha quais itens da expedição deseja preservar no Baú Espiritual antes de iniciar uma nova Run.'
                : 'Encerra a Run atual com segurança, transfere os itens escolhidos para o Baú Espiritual permanente e inicia uma nova Run.'}
            </p>
          </div>
          <button
            type="button"
            onClick={onCancel}
            className="rounded-lg border border-[#4a3723] bg-[#1e1813] p-1.5 text-[#c9beab] hover:text-white cursor-pointer"
            title="Fechar"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Toolbar */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#2e2217] bg-[#120e0b] px-5 py-2.5 text-xs">
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={selectNonApprentice}
              className="rounded border border-amber-500/40 bg-amber-950/35 px-2.5 py-1 text-[11px] font-semibold text-amber-200 hover:bg-amber-900/45 cursor-pointer"
            >
              Selecionar Não-Aprendiz
            </button>
            <button
              type="button"
              onClick={selectAll}
              className="rounded border border-[#4a3723] bg-[#1d1712] px-2.5 py-1 text-[11px] font-semibold text-[#e2d7c5] hover:bg-[#292018] cursor-pointer"
            >
              Todos ({sortedItems.length})
            </button>
            <button
              type="button"
              onClick={clearSelection}
              className="rounded border border-[#4a3723] bg-[#1d1712] px-2.5 py-1 text-[11px] font-semibold text-[#b7ab98] hover:bg-[#292018] cursor-pointer"
            >
              Limpar
            </button>
          </div>
          <div className="font-mono text-[11px] text-amber-300 tabular-nums">
            Selecionados: {selectedUids.length} · Baú Espiritual atual: {currentChestCount}
          </div>
        </div>

        {/* Item List */}
        <div className="flex-1 overflow-y-auto tactical-scroll p-4 space-y-2">
          {sortedItems.length === 0 ? (
            <div className="rounded-lg border border-[#32261a] bg-[#18130f] p-6 text-center text-xs text-[#9c8f7d]">
              Nenhum equipamento disponível nesta expedição para transferir ao Baú Espiritual.
            </div>
          ) : (
            sortedItems.map((inst) => {
              const checked = selectedSet.has(inst.uid);
              const isApprentice = inst.itemId.startsWith('apprentice_');
              const rarity = inst.rarity ?? 'normal';
              const bonusSummary = getRarityBonusSummary(
                inst.slot,
                inst.itemId,
                rarity,
                inst.rarePassive,
                inst.epicTrigger,
              );
              const location = getItemLocationLabel(inst);

              return (
                <button
                  key={inst.uid}
                  type="button"
                  onClick={() => toggleUid(inst.uid)}
                  className={`w-full flex items-center justify-between gap-3 rounded-lg border px-3.5 py-2.5 text-left transition cursor-pointer ${
                    checked
                      ? 'border-amber-400/70 bg-amber-950/30'
                      : 'border-[#33261b] bg-[#17120e] hover:border-[#4c3927]'
                  }`}
                >
                  <div className="flex items-start gap-2.5 min-w-0">
                    {checked ? (
                      <CheckSquare className="w-4 h-4 text-amber-300 shrink-0 mt-0.5" />
                    ) : (
                      <Square className="w-4 h-4 text-[#7c6f5e] shrink-0 mt-0.5" />
                    )}
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span
                          className={`text-xs font-bold truncate ${
                            rarity === 'epic'
                              ? 'text-purple-300'
                              : rarity === 'rare'
                                ? 'text-sky-300'
                                : 'text-[#f7f1e3]'
                          }`}
                        >
                          {formatItemInstanceLabel(inst)}
                        </span>
                        <span
                          className={`rounded border px-1.5 py-0.5 text-[9px] font-mono uppercase ${
                            RARITY_BADGE_STYLE[rarity] ?? RARITY_BADGE_STYLE.normal
                          }`}
                        >
                          {SLOT_LABEL[inst.slot] ?? inst.slot}
                        </span>
                        {isApprentice && (
                          <span className="rounded border border-[#4a3c2d] bg-[#1f1913] px-1.5 py-0.5 text-[9px] text-[#9b8d7a]">
                            Aprendiz
                          </span>
                        )}
                      </div>
                      <div className="text-[11px] text-[#a99c89] mt-0.5 truncate">
                        {location}
                        {bonusSummary ? ` · ${bonusSummary}` : ''}
                      </div>
                    </div>
                  </div>
                  <Shield className="w-3.5 h-3.5 text-[#7f705c] shrink-0" />
                </button>
              );
            })
          )}
        </div>

        {/* Footer */}
        <div className="flex flex-wrap items-center justify-end gap-2 border-t border-[#3a2b1d] bg-[#18130f] px-5 py-3.5">
          <button
            type="button"
            onClick={onCancel}
            className="rounded-lg border border-[#4a3723] bg-[#1e1813] px-4 py-2 text-xs font-semibold text-[#e7ded0] hover:bg-[#29211a] cursor-pointer"
          >
            Cancelar
          </button>
          <button
            type="button"
            onClick={() => onConfirmRetire(selectedUids)}
            className="inline-flex items-center gap-1.5 rounded-lg bg-amber-500 px-4 py-2 text-xs font-bold text-[#140e09] hover:bg-amber-400 transition cursor-pointer"
          >
            <Sparkles className="w-3.5 h-3.5" />
            Aposentar &amp; Iniciar Nova Run ({selectedUids.length} no Baú Espiritual)
          </button>
        </div>
      </div>
    </div>
  );
};
