import React, { useEffect, useRef, useState } from 'react';
import { Bot, Check, ChevronDown, Gamepad2, Shield, Users } from 'lucide-react';
import {
  AI_PERSONAS,
  AI_PERSONA_LIST,
  AiPersonaId,
  personaRequiresTargetAlly,
  personaSupportsTargetAlly,
} from '../game/aiPersonas';

export interface AllyTargetOption {
  id: string;
  name: string;
  professionName: string;
  isDefeated?: boolean;
}

interface AutoPersonaDropdownProps {
  heroName: string;
  professionName: string;
  selectedPersonaId?: AiPersonaId | null;
  selectedTargetAllyId?: string | null;
  allyCandidates?: AllyTargetOption[];
  recommendedPersonaId?: AiPersonaId;
  disabled?: boolean;
  disabledTitle?: string;
  subtitle?: string;
  resetKey?: string | number | boolean;
  menuAlign?: 'left' | 'right';
  fullWidth?: boolean;
  onSelectPersona: (personaId: AiPersonaId, targetAllyId?: string | null) => void;
  onDisableAuto?: () => void;
  onOpenChange?: (open: boolean) => void;
}

export const AutoPersonaDropdown: React.FC<AutoPersonaDropdownProps> = ({
  heroName,
  professionName,
  selectedPersonaId,
  selectedTargetAllyId,
  allyCandidates = [],
  recommendedPersonaId,
  disabled = false,
  disabledTitle = 'Modo Automático disponível apenas durante o turno de um personagem aliado',
  subtitle = 'Escolha a doutrina tática para este personagem nesta batalha.',
  resetKey,
  menuAlign = 'right',
  fullWidth = false,
  onSelectPersona,
  onDisableAuto,
  onOpenChange,
}) => {
  const dropdownRef = useRef<HTMLDivElement>(null);
  const [menuOpen, setMenuOpen] = useState(false);
  const [expandedPersonaId, setExpandedPersonaId] = useState<AiPersonaId | null>(null);
  const onOpenChangeRef = useRef(onOpenChange);
  onOpenChangeRef.current = onOpenChange;

  const selectedPersona = selectedPersonaId
    ? AI_PERSONAS[selectedPersonaId]
    : undefined;
  const selectedTargetAlly =
    selectedTargetAllyId && personaSupportsTargetAlly(selectedPersonaId)
      ? allyCandidates.find((a) => a.id === selectedTargetAllyId)
      : undefined;
  const livingCandidates = allyCandidates.filter((a) => !a.isDefeated);

  useEffect(() => {
    setMenuOpen(false);
    setExpandedPersonaId(null);
  }, [resetKey, disabled]);

  useEffect(() => {
    if (menuOpen && personaSupportsTargetAlly(selectedPersonaId)) {
      setExpandedPersonaId(selectedPersonaId ?? null);
    } else if (!menuOpen) {
      setExpandedPersonaId(null);
    }
  }, [menuOpen, selectedPersonaId]);

  useEffect(() => {
    onOpenChangeRef.current?.(menuOpen && !disabled);
  }, [menuOpen, disabled]);

  useEffect(() => {
    return () => {
      onOpenChangeRef.current?.(false);
    };
  }, []);

  useEffect(() => {
    if (!menuOpen) return;
    const handlePointerDown = (e: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target as Node)) {
        setMenuOpen(false);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setMenuOpen(false);
      }
    };
    window.addEventListener('mousedown', handlePointerDown);
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('mousedown', handlePointerDown);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [menuOpen]);

  const triggerPersonaLabel = selectedPersona
    ? selectedTargetAlly
      ? `Auto · ${selectedPersona.shortName} (${selectedTargetAlly.name})`
      : `Auto · ${selectedPersona.shortName}`
    : fullWidth
      ? 'Manual (Escolher IA)'
      : 'Automático';

  const triggerTitle = disabled
    ? disabledTitle
    : selectedPersona
      ? selectedTargetAlly
        ? `${heroName} em Automático (${selectedPersona.name} → ${selectedTargetAlly.name}${selectedTargetAlly.isDefeated ? ' · caído, fallback ativo' : ''}) — clique para alterar`
        : `${heroName} em Automático (${selectedPersona.name}) — clique para trocar persona ou voltar a Manual`
      : `Definir persona de IA Automática para ${heroName}`;

  return (
    <div ref={dropdownRef} className={fullWidth ? 'relative w-full' : 'relative'}>
      <button
        type="button"
        disabled={disabled}
        aria-haspopup="menu"
        aria-expanded={menuOpen}
        onClick={() => {
          if (disabled) return;
          setMenuOpen((prev) => !prev);
        }}
        title={triggerTitle}
        className={`flex items-center ${
          fullWidth ? 'w-full justify-between px-2.5 py-1.5' : 'px-2.5 py-1'
        } gap-1.5 rounded text-xs font-semibold border transition whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400/70 ${
          disabled
            ? 'border-[#33261a] bg-[#1a1410]/70 text-[#7d705e] cursor-not-allowed opacity-60'
            : selectedPersona
              ? 'border-amber-500/60 bg-amber-600/25 text-amber-100 hover:bg-amber-600/35 cursor-pointer'
              : 'border-sky-500/45 bg-sky-950/45 text-sky-100 hover:bg-sky-900/55 cursor-pointer'
        }`}
      >
        <span className="flex items-center gap-1.5 min-w-0">
          {selectedPersona ? (
            <>
              <Bot className="w-3.5 h-3.5 text-amber-300 shrink-0" />
              <span className={fullWidth ? 'truncate' : 'max-w-[185px] truncate'}>
                {triggerPersonaLabel}
              </span>
            </>
          ) : (
            <>
              <Bot className="w-3.5 h-3.5 text-sky-300 shrink-0" />
              <span>{triggerPersonaLabel}</span>
            </>
          )}
        </span>
        <ChevronDown
          className={`w-3.5 h-3.5 shrink-0 transition-transform duration-150 ${
            menuOpen ? 'rotate-180' : ''
          }`}
        />
      </button>

      {menuOpen && !disabled && (
        <div
          role="menu"
          aria-label={`Personas automáticas para ${heroName}`}
          className={`absolute ${
            menuAlign === 'left' ? 'left-0' : 'right-0'
          } top-full mt-2 z-50 w-[388px] max-w-[calc(100vw-24px)] rounded-lg border border-[#5a432b] bg-[#14100d]/96 backdrop-blur-md shadow-2xl overflow-hidden text-left`}
        >
          <div className="px-4 py-3 border-b border-[#34261a] bg-[#1a1410]/90">
            <div className="flex items-center justify-between gap-2">
              <span className="text-sm font-semibold text-[#f4efe6] truncate">
                {heroName}
              </span>
              <span className="text-xs text-[#b5a792] whitespace-nowrap shrink-0">
                {professionName}
              </span>
            </div>
            <p className="mt-0.5 text-xs text-[#a3947f]">{subtitle}</p>

            {selectedPersona && onDisableAuto && (
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  onDisableAuto();
                  setMenuOpen(false);
                }}
                className="mt-2.5 w-full flex items-center justify-center gap-2 rounded-md border border-sky-500/50 bg-sky-950/60 px-3 py-2 text-xs font-semibold text-sky-100 hover:bg-sky-900/70 transition cursor-pointer"
              >
                <Gamepad2 className="w-3.5 h-3.5 text-sky-300" />
                Desativar Automático (Controle Manual)
              </button>
            )}
          </div>

          <div className="max-h-[64vh] overflow-y-auto tactical-scroll divide-y divide-[#291e14]">
            {AI_PERSONA_LIST.map((persona) => {
              const isSelected = selectedPersonaId === persona.id;
              const isRecommended = recommendedPersonaId === persona.id;
              const supportsTarget = personaSupportsTargetAlly(persona.id);
              const requiresTarget = personaRequiresTargetAlly(persona.id);
              const followerUnavailable = requiresTarget && livingCandidates.length === 0;
              const isExpanded =
                supportsTarget &&
                !followerUnavailable &&
                (expandedPersonaId === persona.id) &&
                (allyCandidates.length > 0 || requiresTarget);

              return (
                <div
                  key={persona.id}
                  className={isSelected ? 'bg-amber-950/45' : ''}
                >
                  <button
                    type="button"
                    role="menuitemradio"
                    aria-checked={isSelected}
                    disabled={followerUnavailable}
                    onClick={() => {
                      if (followerUnavailable) return;
                      if (supportsTarget && allyCandidates.length > 0) {
                        setExpandedPersonaId((prev) =>
                          prev === persona.id ? null : persona.id,
                        );
                        return;
                      }
                      onSelectPersona(persona.id, null);
                      setMenuOpen(false);
                    }}
                    className={`w-full px-4 py-2.5 text-left transition focus-visible:outline-none focus-visible:bg-[#2a2016] ${
                      followerUnavailable
                        ? 'opacity-50 cursor-not-allowed text-[#8f816d]'
                        : isSelected
                          ? 'text-amber-50 cursor-pointer'
                          : 'hover:bg-[#211912] text-[#ece4d8] cursor-pointer'
                    }`}
                  >
                    <div className="flex items-baseline justify-between gap-2">
                      <span className="text-xs font-semibold leading-snug">
                        <span className="font-mono text-[#a8967c] tabular-nums mr-1.5">
                          {persona.order}.
                        </span>
                        <span className={isSelected ? 'text-amber-200' : 'text-[#f4efe6]'}>
                          {persona.name}
                        </span>
                      </span>
                      <span className="flex items-center gap-1.5 shrink-0">
                        {isRecommended && !isSelected && (
                          <span className="text-[11px] font-medium text-emerald-300">
                            Sugerida
                          </span>
                        )}
                        {supportsTarget && !followerUnavailable && allyCandidates.length > 0 && (
                          <span className="text-[10px] font-medium text-[#b5a792] flex items-center gap-0.5">
                            {persona.id === 'protective_bulwark' ? (
                              <Shield className="w-3 h-3 text-amber-300/80" />
                            ) : (
                              <Users className="w-3 h-3 text-sky-300/80" />
                            )}
                            <ChevronDown
                              className={`w-3 h-3 transition-transform ${
                                isExpanded ? 'rotate-180' : ''
                              }`}
                            />
                          </span>
                        )}
                        {isSelected && (
                          <Check className="w-3.5 h-3.5 text-amber-300" />
                        )}
                      </span>
                    </div>
                    <div className="mt-0.5 text-[11px] text-[#c4b59e]">
                      {persona.focus}
                    </div>
                    <p className="mt-1 text-[11px] leading-relaxed text-[#9e8f7a]">
                      “{persona.directive}”
                    </p>
                    {followerUnavailable && (
                      <p className="mt-1 text-[10px] text-amber-300/80">
                        Requer outro aliado ativo na equipe para escolher um líder.
                      </p>
                    )}
                    {isSelected && supportsTarget && (
                      <div className="mt-1.5 inline-flex items-center gap-1 rounded border border-amber-500/35 bg-[#1a140f] px-2 py-0.5 text-[10px] font-semibold text-amber-200">
                        {persona.id === 'protective_bulwark' ? (
                          <>
                            <Shield className="w-3 h-3 text-amber-300 shrink-0" />
                            <span>
                              Protegendo:{' '}
                              {selectedTargetAlly
                                ? `${selectedTargetAlly.name}${selectedTargetAlly.isDefeated ? ' (caído · fallback)' : ''}`
                                : 'Automático (mais frágil)'}
                            </span>
                          </>
                        ) : (
                          <>
                            <Users className="w-3 h-3 text-sky-300 shrink-0" />
                            <span>
                              Seguindo:{' '}
                              {selectedTargetAlly
                                ? `${selectedTargetAlly.name}${selectedTargetAlly.isDefeated ? ' (caído · fallback)' : ''}`
                                : 'Selecione um líder'}
                            </span>
                          </>
                        )}
                      </div>
                    )}
                  </button>

                  {isExpanded && (
                    <div className="px-4 pb-3 pt-1.5 bg-[#120e0b]/95 border-t border-[#2c2117] space-y-1.5">
                      <div className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-[#b5a792]">
                        {persona.id === 'protective_bulwark' ? (
                          <>
                            <Shield className="w-3 h-3 text-amber-300" />
                            <span>Escolher aliado protegido</span>
                          </>
                        ) : (
                          <>
                            <Users className="w-3 h-3 text-sky-300" />
                            <span>Escolher líder a seguir</span>
                          </>
                        )}
                      </div>

                      <div className="flex flex-col gap-1">
                        {persona.id === 'protective_bulwark' && (
                          <button
                            type="button"
                            onClick={() => {
                              onSelectPersona('protective_bulwark', null);
                              setMenuOpen(false);
                            }}
                            className={`flex items-center justify-between gap-2 rounded border px-2.5 py-1.5 text-[11px] font-semibold transition cursor-pointer ${
                              isSelected && !selectedTargetAllyId
                                ? 'border-amber-400/70 bg-amber-600/25 text-amber-100'
                                : 'border-[#3a2c1e] bg-[#1a1410] text-[#e5dccd] hover:border-amber-500/50 hover:bg-[#241b13]'
                            }`}
                          >
                            <span>Automático (aliado mais frágil)</span>
                            {isSelected && !selectedTargetAllyId && (
                              <Check className="w-3.5 h-3.5 text-amber-300 shrink-0" />
                            )}
                          </button>
                        )}

                        {allyCandidates.map((ally) => {
                          const allyPicked =
                            isSelected && selectedTargetAllyId === ally.id;
                          return (
                            <button
                              key={ally.id}
                              type="button"
                              disabled={ally.isDefeated}
                              onClick={() => {
                                if (ally.isDefeated) return;
                                onSelectPersona(persona.id, ally.id);
                                setMenuOpen(false);
                              }}
                              className={`flex items-center justify-between gap-2 rounded border px-2.5 py-1.5 text-[11px] transition ${
                                ally.isDefeated
                                  ? 'border-[#2b2117] bg-[#15110d] text-[#6e6252] cursor-not-allowed'
                                  : allyPicked
                                    ? 'border-amber-400/70 bg-amber-600/25 text-amber-100 font-semibold cursor-pointer'
                                    : 'border-[#3a2c1e] bg-[#1a1410] text-[#e5dccd] hover:border-amber-500/50 hover:bg-[#241b13] cursor-pointer'
                              }`}
                            >
                              <span className="truncate">
                                <span className="font-semibold">{ally.name}</span>
                                <span className="ml-1.5 text-[10px] text-[#a3947f]">
                                  {ally.professionName}
                                </span>
                              </span>
                              <span className="flex items-center gap-1 shrink-0">
                                {ally.isDefeated && (
                                  <span className="text-[10px] text-rose-400/80 font-semibold">
                                    Caído
                                  </span>
                                )}
                                {allyPicked && (
                                  <Check className="w-3.5 h-3.5 text-amber-300" />
                                )}
                              </span>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
};
