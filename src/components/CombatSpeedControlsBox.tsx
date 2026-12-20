import React from 'react';
import { Crosshair, Pause, Play, ShieldAlert, Wrench } from 'lucide-react';

export type CombatSpeed = 0.5 | 1 | 2 | 4;

interface CombatSpeedControlsBoxProps {
  combatPaused: boolean;
  combatSpeed: CombatSpeed;
  showIntentOverlay: boolean;
  autoPauseEnabled: boolean;
  debugManualMode: boolean;
  onTogglePause: () => void;
  onSelectSpeed: (speed: CombatSpeed) => void;
  onToggleIntentOverlay: () => void;
  onToggleAutoPause: () => void;
  onToggleDebugManualMode: () => void;
}

const SPEED_OPTIONS: CombatSpeed[] = [0.5, 1, 2, 4];

export const CombatSpeedControlsBox: React.FC<CombatSpeedControlsBoxProps> = ({
  combatPaused,
  combatSpeed,
  showIntentOverlay,
  autoPauseEnabled,
  debugManualMode,
  onTogglePause,
  onSelectSpeed,
  onToggleIntentOverlay,
  onToggleAutoPause,
  onToggleDebugManualMode,
}) => {
  return (
    <div
      className="pointer-events-auto ro-hud-bar fixed bottom-3 left-3 z-20 rounded-xl p-1.5"
      role="group"
      aria-label="Controles de Pausa, Velocidade e Legibilidade do Combate"
    >
      <div className="flex flex-wrap items-center gap-1">
        <button
          type="button"
          onClick={onTogglePause}
          aria-pressed={combatPaused}
          aria-label={combatPaused ? 'Retomar combate' : 'Pausar combate'}
          title={
            combatPaused
              ? 'Retomar simulação (Atalho: Espaço ou P)'
              : 'Pausar simulação em tempo real (Atalho: Espaço ou P)'
          }
          className={`flex h-8 items-center gap-1.5 rounded-lg border px-2.5 text-xs font-semibold transition cursor-pointer whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#f4cc6c]/70 ${
            combatPaused
              ? 'border-[#f4cc6c]/80 bg-[#263f6e] text-[#fde6a8] hover:bg-[#31508a]'
              : 'border-[#33507f] bg-[#162745] text-[#cfe0f8] hover:border-[#f4cc6c]/65 hover:text-[#f4cc6c]'
          }`}
        >
          {combatPaused ? (
            <>
              <Play className="w-3.5 h-3.5 text-[#f4cc6c] shrink-0" />
              <span>Retomar</span>
            </>
          ) : (
            <>
              <Pause className="w-3.5 h-3.5 text-[#f4cc6c] shrink-0" />
              <span>Pausa</span>
            </>
          )}
        </button>

        <span className="mx-0.5 h-5 w-px bg-[#2b446e] shrink-0" />

        {SPEED_OPTIONS.map((speed) => {
          const isSelected = combatSpeed === speed;
          const isActiveRunning = isSelected && !combatPaused;
          return (
            <button
              key={speed}
              type="button"
              onClick={() => onSelectSpeed(speed)}
              aria-pressed={isActiveRunning}
              aria-label={`Velocidade ${speed}x`}
              title={
                speed === 0.5
                  ? 'Câmera lenta (0.5x) para leitura tática (Atalho: 1)'
                  : speed === 1
                    ? 'Velocidade normal (1x) (Atalho: 2)'
                    : `Velocidade acelerada (${speed}x) (Atalho: ${speed === 2 ? '3' : '4'})`
              }
              className={`flex h-8 min-w-[34px] items-center justify-center rounded-lg border px-2 font-mono text-xs font-bold tabular-nums transition cursor-pointer shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#f4cc6c]/70 ${
                isActiveRunning
                  ? 'border-[#f4cc6c]/80 bg-[#263f6e] text-[#fde6a8] hover:bg-[#31508a]'
                  : isSelected
                    ? 'border-[#f4cc6c]/45 bg-[#1c3054] text-[#fde6a8]/80 hover:border-[#f4cc6c]/75 hover:text-[#fde6a8]'
                    : 'border-[#33507f] bg-[#162745] text-[#cfe0f8] hover:border-[#f4cc6c]/65 hover:text-[#f4cc6c]'
              }`}
            >
              {speed}x
            </button>
          );
        })}

        <span className="mx-0.5 h-5 w-px bg-[#2b446e] shrink-0" />

        <button
          type="button"
          onClick={onToggleIntentOverlay}
          aria-pressed={showIntentOverlay}
          aria-label="Alternar overlay de intenção"
          title="Overlay de Intenção (Atalho: I) — Vermelho: Ataque · Âmbar: Conjuração · Verde: Cura/Suporte · Azul: Movimento"
          className={`flex h-8 items-center gap-1 rounded-lg border px-2 text-[11px] font-semibold transition cursor-pointer whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#f4cc6c]/70 ${
            showIntentOverlay
              ? 'border-[#38bdf8]/75 bg-[#16365c] text-[#bae6fd] hover:bg-[#1c4472]'
              : 'border-[#33507f] bg-[#162745] text-[#9fb8de] hover:border-[#38bdf8]/55 hover:text-[#e0f2fe]'
          }`}
        >
          <Crosshair className="w-3.5 h-3.5 shrink-0" />
          <span>Intenção</span>
          <span className="rounded bg-[#0d1c35] px-1 py-0.5 font-mono text-[9px] text-[#94a3b8]">
            I
          </span>
        </button>

        <button
          type="button"
          onClick={onToggleAutoPause}
          aria-pressed={autoPauseEnabled}
          aria-label="Alternar auto-pausa em eventos"
          title="Auto-pausa em evento-gatilho: pausa automaticamente na 1ª morte, skill de chefe e mudança de fase do MVP"
          className={`flex h-8 items-center gap-1 rounded-lg border px-2 text-[11px] font-semibold transition cursor-pointer whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#f4cc6c]/70 ${
            autoPauseEnabled
              ? 'border-[#f4cc6c]/70 bg-[#2b3759] text-[#fde6a8] hover:bg-[#35446d]'
              : 'border-[#33507f] bg-[#162745] text-[#9fb8de] hover:border-[#f4cc6c]/55 hover:text-[#fde6a8]'
          }`}
        >
          <ShieldAlert className="w-3.5 h-3.5 shrink-0" />
          <span>Auto-Pausa</span>
        </button>

        <button
          type="button"
          onClick={onToggleDebugManualMode}
          aria-pressed={debugManualMode}
          aria-label="Modo manual de depuração"
          title="Depuração (Decisão 1): permite clicar em um herói e comandar movimento, ataque ou skill manualmente para testar a sala"
          className={`flex h-8 items-center gap-1 rounded-lg border px-2 text-[11px] font-medium transition cursor-pointer whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#f4cc6c]/70 ${
            debugManualMode
              ? 'border-[#f59e0b]/80 bg-[#3d2914] text-[#fde68a] hover:bg-[#4e3418]'
              : 'border-[#2b4269] bg-[#12203a] text-[#7f9bc4] hover:border-[#f59e0b]/55 hover:text-[#fde68a]'
          }`}
        >
          <Wrench className="w-3 h-3 shrink-0" />
          <span>Dep.</span>
        </button>
      </div>
    </div>
  );
};
