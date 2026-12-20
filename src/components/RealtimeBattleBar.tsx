import React, { useState } from 'react';
import {
  Flag,
  RotateCcw,
  ScrollText,
  Shield,
  Swords,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { RT_ROUND_DURATION_SEC } from '../game/realtimeEngine';
import { CombatUnit } from '../game/types';
import { UnitAvatarFrame } from './SpriteVisuals';

interface RealtimeBattleBarProps {
  round: number;
  rtElapsedSec: number;
  combatPaused: boolean;
  runLabel?: string | null;
  units: CombatUnit[];
  inspectedUnitId: string | null;
  muted: boolean;
  showLog: boolean;
  onSelectUnit: (unit: CombatUnit) => void;
  onToggleMute: () => void;
  onToggleLog: () => void;
  onRetreat: () => void;
  onReturnToSetup: () => void;
}

function formatBattleTime(sec: number): string {
  const total = Math.max(0, Math.floor(sec));
  const mins = Math.floor(total / 60);
  const rem = total % 60;
  return `${String(mins).padStart(2, '0')}:${String(rem).padStart(2, '0')}`;
}

export const RealtimeBattleBar: React.FC<RealtimeBattleBarProps> = ({
  round,
  rtElapsedSec,
  combatPaused,
  runLabel,
  units,
  inspectedUnitId,
  muted,
  showLog,
  onSelectUnit,
  onToggleMute,
  onToggleLog,
  onRetreat,
  onReturnToSetup,
}) => {
  const [confirmRetreat, setConfirmRetreat] = useState(false);

  const blueUnits = units.filter((u) => u.team === 'blue' && !u.npcEscaped);
  const redUnits = units.filter((u) => u.team === 'red');
  const blueAlive = blueUnits.filter((u) => u.alive).length;
  const redAlive = redUnits.filter((u) => u.alive).length;

  const cycleProgressPct = Math.min(
    100,
    ((rtElapsedSec % RT_ROUND_DURATION_SEC) / RT_ROUND_DURATION_SEC) * 100,
  );

  const renderUnitChip = (u: CombatUnit) => {
    const isInspected = inspectedUnitId === u.id;
    const hpPct = u.alive ? Math.max(0, Math.min(100, (u.hp / Math.max(1, u.maxHp)) * 100)) : 0;
    const pmPct = u.alive && u.maxPm > 0 ? Math.max(0, Math.min(100, (u.pm / u.maxPm) * 100)) : 0;
    const atkPct =
      u.alive && u.rt && u.rt.attackIntervalSec > 0
        ? Math.max(
            0,
            Math.min(100, (1 - u.rt.attackCooldownSec / u.rt.attackIntervalSec) * 100),
          )
        : 0;
    const isPassiveTerritorial =
      u.alive && u.isMonster && u.aiProfile === 'territorial' && !u.territorialEngaged;

    const cleanName = u.name
      .replace(' (Azul)', '')
      .replace(' (Vermelho)', '')
      .split(' ')[0];

    return (
      <button
        key={u.id}
        type="button"
        onClick={() => onSelectUnit(u)}
        title={`${u.name} · PV ${u.hp}/${u.maxHp}${isPassiveTerritorial ? ' · Passivo (Territorial)' : ''}`}
        className={`group flex items-center gap-1.5 rounded-lg border px-1.5 py-1 text-left transition cursor-pointer shrink-0 ${
          !u.alive
            ? 'opacity-40 grayscale border-[#253754] bg-[#0e182a]'
            : isInspected
              ? 'border-[#f4cc6c] bg-[#223963] shadow-[0_0_0_1px_rgba(244,204,108,0.4)]'
              : u.team === 'blue'
                ? 'border-[#2f4d7d] bg-[#13223d] hover:border-[#60a5fa]'
                : isPassiveTerritorial
                  ? 'border-[#475569] bg-[#141c2c] hover:border-[#94a3b8]'
                  : 'border-[#5c2c38] bg-[#221520] hover:border-[#f87171]'
        }`}
      >
        <div className="relative shrink-0">
          <UnitAvatarFrame
            isMonster={u.isMonster}
            profession={u.profession}
            gender={u.gender}
            headSpriteId={u.headSpriteId}
            monsterSubclass={u.monsterSubclass}
            team={u.team}
            isBoss={u.isBoss}
            active={isInspected}
            name={cleanName}
            size="xs"
          />
          {isPassiveTerritorial && (
            <span
              className="absolute -bottom-1 -right-1 rounded bg-[#1e293b] border border-[#64748b] px-1 text-[8px] font-bold uppercase text-[#cbd5e1]"
              title="Territorial Passivo"
            >
              P
            </span>
          )}
        </div>
        <div className="w-[62px] min-w-0">
          <div className="flex items-center justify-between gap-1">
            <span className="truncate text-[10px] font-semibold text-[#e6effd] leading-tight">
              {cleanName}
            </span>
            <span className="font-mono text-[9px] tabular-nums text-[#9db6dc] leading-tight">
              {u.alive ? u.hp : 'KO'}
            </span>
          </div>
          <div className="mt-0.5 h-1.5 w-full overflow-hidden rounded-full bg-[#09111f]">
            <div
              className={`h-full transition-all duration-100 ${
                u.team === 'blue' ? 'bg-[#38bdf8]' : 'bg-[#f43f5e]'
              }`}
              style={{ width: `${hpPct}%` }}
            />
          </div>
          <div className="mt-0.5 flex gap-0.5">
            {u.maxPm > 0 && (
              <div className="h-[3px] flex-1 overflow-hidden rounded-full bg-[#09111f]">
                <div
                  className="h-full bg-[#6366f1]"
                  style={{ width: `${pmPct}%` }}
                />
              </div>
            )}
            <div className="h-[3px] flex-1 overflow-hidden rounded-full bg-[#09111f]">
              <div
                className="h-full bg-[#f4cc6c]"
                style={{ width: `${atkPct}%` }}
              />
            </div>
          </div>
        </div>
      </button>
    );
  };

  return (
    <div className="pointer-events-none fixed inset-x-0 top-0 z-20 p-2.5">
      <div className="pointer-events-auto ro-hud-bar mx-auto flex max-w-[1440px] items-center justify-between gap-2.5 rounded-xl px-3 py-2">
        {/* Left: Mode, Clock, 4s Cycle Progress & Menu */}
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={onReturnToSetup}
            title="Voltar ao menu principal"
            className="flex h-8 items-center gap-1.5 rounded-lg border border-[#33507f] bg-[#162745] px-2.5 text-xs font-semibold text-[#cfe0f8] hover:border-[#f4cc6c]/70 hover:text-[#f4cc6c] transition cursor-pointer"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Menu</span>
          </button>

          <div className="flex items-center gap-2.5 rounded-lg border border-[#2b446e] bg-[#0f1c33] px-2.5 py-1">
            <div>
              <div className="flex items-center gap-1.5">
                <span className="font-mono text-sm font-bold tabular-nums text-[#f4cc6c]">
                  {formatBattleTime(rtElapsedSec)}
                </span>
                {combatPaused && (
                  <span className="rounded border border-[#f4cc6c]/50 bg-[#263f6e] px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wider text-[#fde6a8]">
                    Pausado
                  </span>
                )}
              </div>
              <div className="flex items-center gap-1.5 text-[10px] text-[#9eb5d9]">
                <span className="font-semibold tabular-nums">Ciclo {round}</span>
                {runLabel && (
                  <>
                    <span className="text-[#456393]">·</span>
                    <span className="max-w-[120px] truncate text-[#cbd5e1]">{runLabel}</span>
                  </>
                )}
              </div>
            </div>
            <div className="w-12" title="Progresso do ciclo de 4 segundos (recargas, DoTs e reforços)">
              <div className="text-[9px] font-mono tabular-nums text-[#9eb5d9] text-right">
                {(rtElapsedSec % RT_ROUND_DURATION_SEC).toFixed(1)}s
              </div>
              <div className="mt-0.5 h-1.5 w-full overflow-hidden rounded-full bg-[#09111f]">
                <div
                  className="h-full bg-[#f4cc6c] transition-[width] duration-75"
                  style={{ width: `${cycleProgressPct}%` }}
                />
              </div>
            </div>
          </div>
        </div>

        {/* Center: Live Blue vs Red Squad Strips */}
        <div className="flex min-w-0 flex-1 items-center justify-center gap-2 overflow-x-auto py-0.5">
          <div className="flex items-center gap-1.5 shrink-0">
            <span className="flex items-center gap-1 rounded-md border border-[#2563eb]/50 bg-[#122647] px-1.5 py-1 text-[10px] font-bold tabular-nums text-[#93c5fd]">
              <Shield className="h-3 w-3" />
              {blueAlive}/{blueUnits.length}
            </span>
            <div className="flex items-center gap-1">
              {blueUnits.map(renderUnitChip)}
            </div>
          </div>

          <div className="flex items-center justify-center px-1 text-[#f4cc6c] shrink-0">
            <Swords className="h-4 w-4" />
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <div className="flex items-center gap-1">
              {redUnits.slice(0, 6).map(renderUnitChip)}
              {redUnits.length > 6 && (
                <span className="rounded-md border border-[#5c2c38] bg-[#221520] px-1.5 py-1 font-mono text-[10px] font-bold tabular-nums text-[#fca5a5]">
                  +{redUnits.length - 6}
                </span>
              )}
            </div>
            <span className="flex items-center gap-1 rounded-md border border-[#dc2626]/50 bg-[#2d141c] px-1.5 py-1 text-[10px] font-bold tabular-nums text-[#fca5a5]">
              {redAlive}/{redUnits.length}
            </span>
          </div>
        </div>

        {/* Right: Retreat (inline confirmation), Log Toggle, Audio Mute */}
        <div className="relative flex items-center gap-1.5 shrink-0">
          {!confirmRetreat ? (
            <button
              type="button"
              onClick={() => setConfirmRetreat(true)}
              title="Recuar / Fugir do combate"
              className="flex h-8 items-center gap-1.5 rounded-lg border border-[#7f2d38] bg-[#2a141b] px-2.5 text-xs font-semibold text-[#fca5a5] hover:border-[#f43f5e] hover:bg-[#3b1924] transition cursor-pointer"
            >
              <Flag className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Fugir</span>
            </button>
          ) : (
            <div className="flex items-center gap-1 rounded-lg border border-[#f43f5e] bg-[#2b121a] px-2 py-1">
              <span className="text-[11px] font-semibold text-[#fecdd3] whitespace-nowrap">
                Confirmar fuga?
              </span>
              <button
                type="button"
                onClick={() => {
                  setConfirmRetreat(false);
                  onRetreat();
                }}
                className="rounded bg-[#dc2626] px-2 py-0.5 text-[11px] font-bold text-white hover:bg-[#ef4444] cursor-pointer"
              >
                Sim
              </button>
              <button
                type="button"
                onClick={() => setConfirmRetreat(false)}
                className="rounded border border-[#475569] bg-[#1e293b] px-2 py-0.5 text-[11px] font-semibold text-[#cbd5e1] hover:bg-[#334155] cursor-pointer"
              >
                Não
              </button>
            </div>
          )}

          <button
            type="button"
            onClick={onToggleLog}
            aria-pressed={showLog}
            title="Alternar Crônica de Combate"
            className={`flex h-8 items-center gap-1.5 rounded-lg border px-2.5 text-xs font-semibold transition cursor-pointer ${
              showLog
                ? 'border-[#f4cc6c]/80 bg-[#263f6e] text-[#fde6a8]'
                : 'border-[#33507f] bg-[#162745] text-[#cfe0f8] hover:border-[#f4cc6c]/65 hover:text-[#f4cc6c]'
            }`}
          >
            <ScrollText className="h-3.5 w-3.5" />
            <span className="hidden md:inline">Crônica</span>
          </button>

          <button
            type="button"
            onClick={onToggleMute}
            title={muted ? 'Ativar áudio' : 'Silenciar áudio'}
            className="flex h-8 w-8 items-center justify-center rounded-lg border border-[#33507f] bg-[#162745] text-[#cfe0f8] hover:border-[#f4cc6c]/65 hover:text-[#f4cc6c] transition cursor-pointer"
          >
            {muted ? <VolumeX className="h-4 w-4 text-[#f87171]" /> : <Volume2 className="h-4 w-4" />}
          </button>
        </div>
      </div>
    </div>
  );
};
