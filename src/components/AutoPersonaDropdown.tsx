import React, { useEffect, useRef, useState } from 'react';
import { Bot, Check, ChevronDown, Gamepad2 } from 'lucide-react';
import {
  AI_PERSONAS,
  AI_PERSONA_LIST,
  AiPersonaId,
} from '../game/aiPersonas';

interface AutoPersonaDropdownProps {
  heroName: string;
  professionName: string;
  selectedPersonaId?: AiPersonaId | null;
  recommendedPersonaId?: AiPersonaId;
  disabled?: boolean;
  disabledTitle?: string;
  subtitle?: string;
  resetKey?: string | number | boolean;
  menuAlign?: 'left' | 'right';
  fullWidth?: boolean;
  onSelectPersona: (personaId: AiPersonaId) => void;
  onDisableAuto?: () => void;
  onOpenChange?: (open: boolean) => void;
}

export const AutoPersonaDropdown: React.FC<AutoPersonaDropdownProps> = ({
  heroName,
  professionName,
  selectedPersonaId,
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
  const onOpenChangeRef = useRef(onOpenChange);
  onOpenChangeRef.current = onOpenChange;

  const selectedPersona = selectedPersonaId
    ? AI_PERSONAS[selectedPersonaId]
    : undefined;

  useEffect(() => {
    setMenuOpen(false);
  }, [resetKey, disabled]);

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
        title={
          disabled
            ? disabledTitle
            : selectedPersona
              ? `${heroName} em Automático (${selectedPersona.name}) — clique para trocar persona ou voltar a Manual`
              : `Definir persona de IA Automática para ${heroName}`
        }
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
              <span className={fullWidth ? 'truncate' : 'max-w-[140px] truncate'}>
                Auto · {selectedPersona.shortName}
              </span>
            </>
          ) : (
            <>
              <Bot className="w-3.5 h-3.5 text-sky-300 shrink-0" />
              <span>{fullWidth ? 'Manual (Escolher IA)' : 'Automático'}</span>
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
          } top-full mt-2 z-50 w-[372px] max-w-[calc(100vw-24px)] rounded-lg border border-[#5a432b] bg-[#14100d]/96 backdrop-blur-md shadow-2xl overflow-hidden text-left`}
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
              return (
                <button
                  key={persona.id}
                  type="button"
                  role="menuitemradio"
                  aria-checked={isSelected}
                  onClick={() => {
                    onSelectPersona(persona.id);
                    setMenuOpen(false);
                  }}
                  className={`w-full px-4 py-2.5 text-left transition cursor-pointer focus-visible:outline-none focus-visible:bg-[#2a2016] ${
                    isSelected
                      ? 'bg-amber-950/45 text-amber-50'
                      : 'hover:bg-[#211912] text-[#ece4d8]'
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
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
};
