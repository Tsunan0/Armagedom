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
      className="pointer-events-auto ro-hud-bar fixed bottom-3 left-3 z-20 rounded-xl p-1.5"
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
                speed === 1
                  ? 'Velocidade normal (1x) — movimento, dados e animações'
                  : `Velocidade ${speed}x — acelera movimento, dados e animações`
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
      </div>
    </div>
  );
};
