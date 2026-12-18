import React, { useEffect, useRef, useState } from 'react';
import { Dices, Flame, Shield, Sparkles, Swords } from 'lucide-react';
import { DicePopupEvent } from '../game/types';
import { CombatSpeed } from './CombatSpeedControlsBox';

interface DiceRollPopupProps {
  popup: DicePopupEvent | null;
  durationMs?: number;
  rollLockMs?: number;
  speed?: CombatSpeed;
  paused?: boolean;
}

export const DiceRollPopup: React.FC<DiceRollPopupProps> = ({
  popup,
  durationMs = 3150,
  rollLockMs = 650,
  speed = 1,
  paused = false,
}) => {
  const [rollingFaces, setRollingFaces] = useState<number[]>([]);
  const [revealed, setRevealed] = useState<boolean>(false);
  const progressBarRef = useRef<HTMLDivElement | null>(null);
  const speedRef = useRef<CombatSpeed>(speed);
  speedRef.current = speed;
  const pausedRef = useRef<boolean>(paused);
  pausedRef.current = paused;

  useEffect(() => {
    if (!popup) {
      setRollingFaces((prev) => (prev.length === 0 ? prev : []));
      setRevealed((prev) => (prev ? false : prev));
      return;
    }

    setRevealed(false);
    const sides = popup.kind === 'heal' ? 6 : 20;
    const count = Math.max(1, popup.rolledValues.length);
    const makeRandomFaces = () =>
      Array.from({ length: count }, () => 1 + Math.floor(Math.random() * sides));

    setRollingFaces(makeRandomFaces());
    if (progressBarRef.current) {
      progressBarRef.current.style.transform = 'scaleX(1)';
    }

    let elapsedSimMs = 0;
    let lastFaceSwapSimMs = 0;
    let isRevealed = false;
    let lastNow = performance.now();
    let rafId = 0;
    const safeDuration = Math.max(1, durationMs);

    const tick = (now: number) => {
      const rawDtMs = Math.min(Math.max(0, now - lastNow), 50);
      lastNow = now;

      if (!pausedRef.current) {
        elapsedSimMs += rawDtMs * speedRef.current;

        if (progressBarRef.current) {
          const remainingFrac = Math.max(0, 1 - elapsedSimMs / safeDuration);
          progressBarRef.current.style.transform = `scaleX(${remainingFrac})`;
        }

        if (!isRevealed) {
          if (elapsedSimMs >= rollLockMs) {
            isRevealed = true;
            setRollingFaces(popup.rolledValues);
            setRevealed(true);
          } else if (elapsedSimMs - lastFaceSwapSimMs >= 85) {
            lastFaceSwapSimMs = elapsedSimMs;
            setRollingFaces(makeRandomFaces());
          }
        }
      }

      if (elapsedSimMs < safeDuration) {
        rafId = window.requestAnimationFrame(tick);
      }
    };

    rafId = window.requestAnimationFrame(tick);

    return () => {
      window.cancelAnimationFrame(rafId);
    };
  }, [popup, durationMs, rollLockMs]);

  if (!popup) return null;

  const teamAccent =
    popup.team === 'blue'
      ? 'border-sky-500/70'
      : popup.team === 'red'
        ? 'border-rose-500/70'
        : 'border-amber-500/70';

  const outcomeBadgeClass = (() => {
    switch (popup.outcome) {
      case 'crit':
        return 'bg-amber-400 text-[#140e09]';
      case 'hit':
      case 'save_pass':
      case 'heal':
        return 'bg-emerald-400 text-[#0d140e]';
      case 'miss':
      case 'save_fail':
        return 'bg-rose-500 text-white';
      default:
        return 'bg-sky-400 text-[#0b131e]';
    }
  })();

  const displayedFaces = revealed ? popup.rolledValues : rollingFaces;

  return (
    <div className="pointer-events-none fixed left-0 top-1/2 -translate-y-1/2 z-30">
      <div
        key={popup.id}
        style={{
          animationDuration: `${Math.round(350 / speed)}ms`,
          animationPlayState: paused ? 'paused' : 'running',
        }}
        className={`animate-dice-pop relative w-[278px] sm:w-[305px] overflow-hidden rounded-r-xl rounded-l-none border-2 border-l-0 bg-[#14100d]/95 px-3 py-2.5 shadow-2xl ${teamAccent}`}
      >
        {/* Header */}
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <div className="flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider text-[#b7ab98]">
              <Dices className="w-3 h-3 text-amber-400 shrink-0" />
              <span className="truncate">{popup.title}</span>
            </div>
            <div className="font-display mt-0.5 text-xs font-bold text-[#f7f1e3] truncate">
              {popup.subtitle}
            </div>
          </div>
          <span className="shrink-0 font-mono text-[10px] font-bold text-amber-300 tabular-nums">
            {popup.diceLabel}
          </span>
        </div>

        {/* Initiative Roll List OR Standard Dice Breakdown */}
        {popup.kind === 'initiative' && popup.initiativeEntries ? (
          <div className="mt-2 space-y-1">
            <div className="grid grid-cols-1 gap-1 max-h-48 overflow-y-auto tactical-scroll">
              {popup.initiativeEntries.map((entry, idx) => {
                const shownRoll = revealed
                  ? entry.roll
                  : displayedFaces[idx] ?? entry.roll;
                const shownTotal = revealed
                  ? entry.total
                  : shownRoll + entry.mod;
                const isBlue = entry.team === 'blue';
                return (
                  <div
                    key={`${entry.name}_${idx}`}
                    className={`flex items-center justify-between rounded-md border px-2 py-1 text-[11px] ${
                      idx === 0 && revealed
                        ? 'border-amber-400/70 bg-amber-950/35 text-white'
                        : 'border-[#322519] bg-[#1a1410] text-[#e7ded0]'
                    }`}
                  >
                    <div className="flex items-center gap-1.5 min-w-0">
                      <span className="w-4 font-mono text-[9px] font-bold text-[#9f917c] tabular-nums">
                        #{idx + 1}
                      </span>
                      <span
                        className={`h-2 w-2 rounded-full shrink-0 ${
                          isBlue ? 'bg-sky-400' : 'bg-rose-500'
                        }`}
                      />
                      <span className="truncate font-semibold">{entry.name}</span>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0 font-mono tabular-nums">
                      <span className="text-[10px] text-[#9f917c]">
                        {shownRoll}+{entry.mod}
                      </span>
                      <span className="font-extrabold text-amber-300">
                        {shownTotal}
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        ) : (
          <div className="mt-2 flex items-center justify-between gap-2 rounded-lg border border-[#36281b] bg-[#1a1410] px-2.5 py-2">
            {/* Left: Rolled Dice Face(s) + Bonuses */}
            <div className="flex items-center gap-2 min-w-0">
              <div className="flex items-center gap-1 shrink-0">
                {displayedFaces.map((val, i) => {
                  const isChosen =
                    !revealed ||
                    displayedFaces.length === 1 ||
                    val === popup.chosenValue;
                  return (
                    <div
                      key={i}
                      className={`flex h-9 w-9 items-center justify-center rounded-lg border-2 font-mono text-base font-black tabular-nums transition-colors ${
                        !revealed
                          ? 'border-amber-400/70 bg-[#251d15] text-amber-200'
                          : isChosen
                            ? popup.outcome === 'crit'
                              ? 'border-amber-400 bg-amber-600/20 text-amber-300'
                              : 'border-sky-400 bg-sky-600/15 text-white'
                            : 'border-[#3a2b1d] bg-[#120e0b] text-[#7a6d5c] line-through'
                      }`}
                    >
                      {val}
                    </div>
                  );
                })}
              </div>

              <div className="min-w-0 space-y-0.5">
                {popup.bonuses.length > 0 && (
                  <div className="flex flex-wrap items-center gap-1">
                    {popup.bonuses.map((b, idx) => (
                      <span
                        key={idx}
                        className="font-mono text-[10px] font-semibold text-sky-300 tabular-nums"
                      >
                        {b.label} {b.value}
                      </span>
                    ))}
                  </div>
                )}
                <div className="text-[11px] font-bold text-[#d6cbb8] font-mono tabular-nums">
                  Total:{' '}
                  <span className="text-sm font-black text-white">
                    {revealed ? popup.totalValue : displayedFaces[0] ?? 0}
                  </span>
                </div>
              </div>
            </div>

            {/* Right: Target DC / CD */}
            {popup.defenseValue !== undefined && (
              <div className="flex flex-col items-end shrink-0 border-l border-[#36281b] pl-2 text-right">
                <span className="flex items-center gap-1 text-[9px] font-bold uppercase tracking-wider text-[#9f917c]">
                  <Shield className="w-2.5 h-2.5 text-amber-400" />
                  {popup.defenseLabel ?? 'DC'}
                </span>
                <span className="font-mono text-base font-black text-amber-300 tabular-nums leading-tight">
                  {popup.defenseValue}
                </span>
                {popup.defenseDetail && (
                  <span className="text-[9px] text-[#9f917c] max-w-[92px] truncate">
                    {popup.defenseDetail}
                  </span>
                )}
              </div>
            )}
          </div>
        )}

        {/* Verdict Row */}
        <div className="mt-2 flex items-center justify-between gap-2 min-h-[26px]">
          <span
            className={`inline-flex flex-wrap items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-black leading-snug tracking-wide transition-opacity duration-150 ${outcomeBadgeClass} ${
              revealed ? 'opacity-100' : 'opacity-50'
            }`}
          >
            {popup.kind === 'heal' ? (
              <Sparkles className="w-3.5 h-3.5 shrink-0" />
            ) : (
              <Swords className="w-3.5 h-3.5 shrink-0" />
            )}
            <span>{revealed ? popup.outcomeText : 'Rolando dados...'}</span>
          </span>
        </div>

        {/* Full Damage Breakdown Panel */}
        {revealed && popup.damageSummary && (
          <div className="mt-1.5 rounded-lg border border-amber-500/55 bg-amber-950/40 px-2.5 py-1.5">
            <div className="flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider text-amber-300">
              <Flame className="w-3 h-3 text-amber-400 shrink-0" />
              Dano Aplicado
            </div>
            <div className="mt-0.5 font-mono text-xs font-black text-amber-100 tabular-nums break-words">
              {popup.damageSummary}
            </div>
          </div>
        )}

        {/* Countdown Bar */}
        <div className="mt-2 h-1 w-full overflow-hidden rounded-full bg-[#2a2017]">
          <div
            ref={progressBarRef}
            className="h-full w-full origin-left bg-amber-400 will-change-transform"
            style={{ transform: 'scaleX(1)' }}
          />
        </div>
      </div>
    </div>
  );
};
