import React from 'react';
import { Pause, Play } from 'lucide-react';

export type CombatSpeed = 1 | 2 | 4;

interface CombatSpeedControlsBoxProps {
  combatPaused: boolean;
  combatSpeed: CombatSpeed;
  onTogglePause: () => void;
  onSelectSpeed: (speed: CombatSpeed) => void;
}

const SPEED_OPTIONS: CombatSpeed[] = [1, 2, 4];

export const CombatSpeedControlsBox: React.FC<CombatSpeedControlsBoxProps> = ({
  combatPaused,
  combatSpeed,
  onTogglePause,
  onSelectSpeed,
}) => {
  return (
    <div
      className="pointer-events-auto fixed bottom-3 left-3 z-20 rounded-xl border border-[#4a3723] bg-[#14100d]/95 backdrop-blur-sm p-1.5 shadow-2xl"
      role="group"
      aria-label="Controles de Pausa e Velocidade do Combate"
    >
      <div className="flex items-center gap-1">
        <button
          type="button"
          onClick={onTogglePause}
          aria-pressed={combatPaused}
          aria-label={combatPaused ? 'Retomar combate' : 'Pausar combate'}
          title={
            combatPaused
              ? 'Retomar combate (Atalho: P)'
              : 'Pausar combate, animações e dados (Atalho: P)'
          }
          className={`flex h-8 items-center gap-1.5 rounded-lg border px-2.5 text-xs font-semibold transition cursor-pointer whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400/70 ${
            combatPaused
              ? 'border-amber-400/80 bg-amber-500/25 text-amber-100 hover:bg-amber-500/35'
              : 'border-[#3a2b1d] bg-[#1b1511] text-[#d6cbb8] hover:border-amber-500/60 hover:text-amber-300'
          }`}
        >
          {combatPaused ? (
            <>
              <Play className="w-3.5 h-3.5 text-amber-300 shrink-0" />
              <span>Retomar</span>
            </>
          ) : (
            <>
              <Pause className="w-3.5 h-3.5 text-amber-300 shrink-0" />
              <span>Pausa</span>
            </>
          )}
        </button>

        <span className="mx-0.5 h-5 w-px bg-[#3a2b1d] shrink-0" />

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
                speed === 1
                  ? 'Velocidade normal (1x) — movimento, dados e animações'
                  : `Velocidade ${speed}x — acelera movimento, dados e animações`
              }
              className={`flex h-8 min-w-[34px] items-center justify-center rounded-lg border px-2 font-mono text-xs font-bold tabular-nums transition cursor-pointer shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400/70 ${
                isActiveRunning
                  ? 'border-amber-500/75 bg-amber-500/20 text-amber-200 hover:bg-amber-500/30'
                  : isSelected
                    ? 'border-amber-500/45 bg-amber-500/10 text-amber-300/80 hover:border-amber-500/70 hover:text-amber-200'
                    : 'border-[#3a2b1d] bg-[#1b1511] text-[#d6cbb8] hover:border-amber-500/60 hover:text-amber-300'
              }`}
            >
              {speed}x
            </button>
          );
        })}
      </div>
    </div>
  );
};
