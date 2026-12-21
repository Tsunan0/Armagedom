import React, { useState } from 'react';
import {
  Brain,
  ChevronDown,
  ChevronUp,
  Clock,
  Crosshair,
  Footprints,
  Shield,
  Sparkles,
  Swords,
  Tag,
  Wrench,
  X,
} from 'lucide-react';
import {
  computeCanonicalAccuracy,
  computeCanonicalPerfectDodgePct,
} from '../game/canonicalCombat';
import {
  DOCTRINE_MANUAL_TAGS,
  DOCTRINE_TAG_LABELS,
  formatDoctrineRuleSummary,
  getUnitAutoTags,
  resolveDoctrineForUnit,
} from '../game/doctrine';
import {
  getArchetypeFleeTrait,
  getEnemyArchetypeIdForSpecies,
  getEnemyArchetypeMeta,
} from '../game/enemyArchetypes';
import { getUnitSkillsForCombatUnit, MONSTER_SUBCLASSES } from '../game/monsters';
import { PROFESSION_DEFINITIONS, resolveProfessionId } from '../game/professions';
import {
  computeUnitAttackIntervalSec,
  computeUnitTilesPerSec,
  RT_ROUND_DURATION_SEC,
} from '../game/realtimeEngine';
import { CombatUnit, ManualDebugOrder } from '../game/types';
import { UnitAvatarFrame } from './SpriteVisuals';

interface RealtimeUnitInspectorProps {
  unit: CombatUnit;
  allUnits?: CombatUnit[];
  inRunMode: boolean;
  debugManualMode?: boolean;
  onIssueManualOrder?: (unitId: string, order: ManualDebugOrder | null) => void;
  onClose: () => void;
  onFocusCamera: (unit: CombatUnit) => void;
}

function collectActiveStatuses(unit: CombatUnit): Array<{ label: string; tone: 'buff' | 'debuff' }> {
  const s = unit.status;
  const list: Array<{ label: string; tone: 'buff' | 'debuff' }> = [];
  if (s.vigorTurns > 0) list.push({ label: `Vigor (${s.vigorTurns})`, tone: 'buff' });
  if (s.blessingTurns > 0) list.push({ label: `Bênção (${s.blessingTurns})`, tone: 'buff' });
  if (s.agiUpTurns > 0) list.push({ label: `+AGI (${s.agiUpTurns})`, tone: 'buff' });
  if (s.magicShieldTurns > 0) list.push({ label: `Escudo Mág (${s.magicShieldTurns})`, tone: 'buff' });
  if (s.concentrateTurns > 0) list.push({ label: `Concentrar (${s.concentrateTurns})`, tone: 'buff' });
  if (s.warcryTurns > 0) list.push({ label: `Grito (${s.warcryTurns})`, tone: 'buff' });
  if (s.hiddenTurns > 0) list.push({ label: `Furtivo (${s.hiddenTurns})`, tone: 'buff' });
  if ((s.assumptioTurns ?? 0) > 0) list.push({ label: `Assumptio (${s.assumptioTurns})`, tone: 'buff' });
  if (s.poisonTurns > 0) list.push({ label: `Veneno (${s.poisonTurns})`, tone: 'debuff' });
  if (s.bleedTurns > 0) list.push({ label: `Sangrando (${s.bleedTurns})`, tone: 'debuff' });
  if (s.burnTurns > 0) list.push({ label: `Queimando (${s.burnTurns})`, tone: 'debuff' });
  if (s.stunnedTurns > 0) list.push({ label: `Atordoado (${s.stunnedTurns})`, tone: 'debuff' });
  if (s.paralyzedTurns > 0) list.push({ label: `Congelado (${s.paralyzedTurns})`, tone: 'debuff' });
  if (s.petrifiedTurns > 0) list.push({ label: `Petrificado (${s.petrifiedTurns})`, tone: 'debuff' });
  if (s.rootedTurns > 0) list.push({ label: `Preso (${s.rootedTurns})`, tone: 'debuff' });
  if (s.slowedTurns > 0) list.push({ label: `Lento (${s.slowedTurns})`, tone: 'debuff' });
  if (s.blindTurns > 0 || s.sandBlindTurns > 0) list.push({ label: `Cego`, tone: 'debuff' });
  if (s.tauntTurns > 0) list.push({ label: `Provocado (${s.tauntTurns})`, tone: 'debuff' });
  if ((s.silencedTurns ?? 0) > 0) list.push({ label: `Silenciado (${s.silencedTurns})`, tone: 'debuff' });
  if ((s.asleepTurns ?? 0) > 0) list.push({ label: `Sono (${s.asleepTurns})`, tone: 'debuff' });
  if (s.markedTurns > 0) list.push({ label: `Marcado (${s.markedTurns})`, tone: 'debuff' });
  return list;
}

export const RealtimeUnitInspector: React.FC<RealtimeUnitInspectorProps> = ({
  unit,
  allUnits = [],
  inRunMode,
  debugManualMode = false,
  onIssueManualOrder,
  onClose,
  onFocusCamera,
}) => {
  const [showFullDoctrine, setShowFullDoctrine] = useState(false);

  const isCorpse = !unit.alive && Boolean(unit.hasCorpse);
  const hpPct = Math.max(0, Math.min(100, (unit.hp / Math.max(1, unit.maxHp)) * 100));
  const pmPct = unit.maxPm > 0 ? Math.max(0, Math.min(100, (unit.pm / unit.maxPm) * 100)) : 0;
  const atkInterval = unit.rt?.attackIntervalSec ?? computeUnitAttackIntervalSec(unit);
  const atkRemaining = unit.rt?.attackCooldownSec ?? 0;
  const atkReadyPct = Math.max(0, Math.min(100, (1 - atkRemaining / Math.max(0.1, atkInterval)) * 100));
  const moveTilesPerSec = computeUnitTilesPerSec(unit);
  const sorVal = unit.attributes.SOR ?? 2;
  const perfectDodgePct =
    unit.perfectDodge ?? computeCanonicalPerfectDodgePct(sorVal, 0, 0);
  const casting = unit.rt?.casting ?? null;
  const consuming = unit.rt?.consuming ?? null;

  const monsterSub = unit.isMonster
    ? MONSTER_SUBCLASSES[unit.monsterSubclass ?? 'poring']
    : undefined;
  const enemyArchetypeId = unit.isMonster
    ? (unit.enemyArchetypeId ?? getEnemyArchetypeIdForSpecies(unit.monsterSubclass, monsterSub))
    : null;
  const enemyArchetype = enemyArchetypeId ? getEnemyArchetypeMeta(enemyArchetypeId) : null;
  const enemyFleeTrait = enemyArchetypeId
    ? getArchetypeFleeTrait(enemyArchetypeId, Boolean(unit.isBoss))
    : 0;

  const subtitle = unit.isMonster
    ? (monsterSub?.monsterRace ?? 'Criatura')
    : PROFESSION_DEFINITIONS[resolveProfessionId(unit.profession)].name;

  const isPassiveTerritorial =
    unit.isMonster && unit.aiProfile === 'territorial' && !unit.territorialEngaged;

  const skills = getUnitSkillsForCombatUnit(unit, inRunMode).filter(
    (s) => s.category === 'class_skill' || s.category === 'monster',
  );
  const skillNameMap = new Map(skills.map((s) => [s.id, s.name]));
  const statuses = collectActiveStatuses(unit);
  const manualCombatTags = unit.rt?.combatTags ?? [];
  const autoCombatTags = !isCorpse ? getUnitAutoTags(unit) : [];
  const doctrine = !unit.isMonster ? resolveDoctrineForUnit(unit) : null;
  const activeStanceIdx = unit.rt?.activeStanceIndex ?? doctrine?.initialStanceIndex ?? 0;
  const activeStance = doctrine?.stances?.[activeStanceIdx] ?? null;
  const activeStanceRules = activeStance?.rules ?? doctrine?.rules ?? [];
  const commitRemSec = unit.rt?.targetCommitRemainingSec ?? 0;
  const skippedRules = unit.rt?.lastSkippedRules ?? [];
  const canManualControlHero =
    debugManualMode &&
    !isCorpse &&
    !unit.isMonster &&
    unit.team === 'blue' &&
    !unit.isEscortNpc &&
    Boolean(onIssueManualOrder);

  return (
    <aside
      aria-label={`Inspetor de ${unit.name}`}
      className="pointer-events-auto fixed bottom-16 right-3 z-20 w-[316px] max-h-[calc(100vh-148px)] overflow-y-auto rounded-xl border border-[#345385] bg-[#0e1729] text-[#e6effd] shadow-[0_14px_34px_rgba(2,8,20,0.65)]"
    >
      {/* Header */}
      <div className="flex items-start justify-between gap-2 border-b border-[#243b63] bg-[#13223c] px-3 py-2.5">
        <div className="flex items-center gap-2.5 min-w-0">
          <UnitAvatarFrame
            isMonster={unit.isMonster}
            profession={unit.profession}
            gender={unit.gender}
            headSpriteId={unit.headSpriteId}
            monsterSubclass={unit.monsterSubclass}
            team={unit.team}
            isBoss={unit.isBoss}
            active={!isCorpse}
            name={unit.name}
            size="md"
          />
          <div className="min-w-0">
            <div className="flex items-center gap-1.5">
              <h3 className="truncate text-sm font-bold text-[#f8fafc]">
                {unit.name.replace(' (Azul)', '').replace(' (Vermelho)', '')}
              </h3>
              <span className="rounded bg-[#1e3257] px-1.5 py-0.5 font-mono text-[10px] font-bold tabular-nums text-[#f4cc6c]">
                Nv {unit.level}
              </span>
            </div>
            <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[11px] text-[#9fb8de]">
              <span>{subtitle}</span>
              <span className="text-[#4a6a9b]">·</span>
              <span>{unit.element}</span>
              {enemyArchetype && (
                <>
                  <span className="text-[#4a6a9b]">·</span>
                  <span className="text-[#fde68a] font-medium">
                    {enemyArchetype.name}
                    {enemyFleeTrait !== 0
                      ? ` (Esq ${enemyFleeTrait > 0 ? `+${enemyFleeTrait}` : enemyFleeTrait})`
                      : ''}
                  </span>
                </>
              )}
              {unit.isMonster && !isCorpse && (
                <span
                  className={`rounded border px-1.5 py-0.2 text-[9px] font-bold uppercase ${
                    isPassiveTerritorial
                      ? 'border-[#64748b] bg-[#1e293b] text-[#cbd5e1]'
                      : 'border-[#ef4444]/60 bg-[#3a1520] text-[#fca5a5]'
                  }`}
                >
                  {isPassiveTerritorial ? 'Territorial Passivo' : 'Engajado'}
                </span>
              )}
            </div>
          </div>
        </div>
        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={() => onFocusCamera(unit)}
            title="Centralizar câmera na unidade"
            className="flex h-7 w-7 items-center justify-center rounded-md border border-[#304d7c] bg-[#162745] text-[#cbd5e1] hover:border-[#f4cc6c] hover:text-[#f4cc6c] cursor-pointer"
          >
            <Crosshair className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={onClose}
            title="Fechar inspetor"
            className="flex h-7 w-7 items-center justify-center rounded-md border border-[#304d7c] bg-[#162745] text-[#cbd5e1] hover:border-[#f87171] hover:text-[#fca5a5] cursor-pointer"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {/* Body */}
      <div className="space-y-3 p-3">
        {isCorpse && (
          <div className="rounded-lg border border-[#64748b]/60 bg-[#1a2438] px-2.5 py-2 text-[11px] text-[#cbd5e1]">
            <div className="font-bold uppercase tracking-wider text-[10px] text-[#f87171]">
              Corpo no Grid · Pos ({unit.x},{unit.z})
            </div>
            <div className="mt-0.5 text-[10px] text-[#9fb8de]">
              Casela atravessável e não pisável · Elegível a Ressuscitar.
            </div>
          </div>
        )}

        {/* HP & PM Bars */}
        <div className="space-y-1.5">
          <div>
            <div className="flex items-center justify-between text-[11px]">
              <span className="font-semibold text-[#cbd5e1]">Vida (PV)</span>
              <span className="font-mono font-bold tabular-nums text-[#f8fafc]">
                {unit.hp} / {unit.maxHp}
              </span>
            </div>
            <div className="mt-1 h-2 w-full overflow-hidden rounded-full bg-[#09111f]">
              <div
                className={`h-full transition-all duration-100 ${
                  unit.team === 'blue' ? 'bg-[#38bdf8]' : 'bg-[#f43f5e]'
                }`}
                style={{ width: `${hpPct}%` }}
              />
            </div>
          </div>

          {unit.maxPm > 0 && (
            <div>
              <div className="flex items-center justify-between text-[11px]">
                <span className="font-semibold text-[#cbd5e1]">Mana (PM)</span>
                <span className="font-mono font-bold tabular-nums text-[#a5b4fc]">
                  {unit.pm} / {unit.maxPm}
                </span>
              </div>
              <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-[#09111f]">
                <div className="h-full bg-[#6366f1]" style={{ width: `${pmPct}%` }} />
              </div>
            </div>
          )}

          {casting && unit.alive && (
            <div className="rounded-md border border-[#f59e0b]/50 bg-[#241b0f] px-2 py-1.5">
              <div className="flex items-center justify-between text-[10px] font-semibold text-[#fde68a]">
                <span className="truncate">Conjurando: {casting.skillName}</span>
                <span className="font-mono tabular-nums">{casting.remainingSec.toFixed(2)}s</span>
              </div>
              <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-[#09111f]">
                <div
                  className="h-full bg-[#f59e0b]"
                  style={{
                    width: `${Math.max(0, Math.min(100, (1 - casting.remainingSec / Math.max(0.05, casting.totalSec)) * 100))}%`,
                  }}
                />
              </div>
            </div>
          )}

          {consuming && unit.alive && (
            <div className="rounded-md border border-[#10b981]/50 bg-[#0d241f] px-2 py-1.5">
              <div className="flex items-center justify-between text-[10px] font-semibold text-[#6ee7b7]">
                <span className="truncate">Consumível: {consuming.label}</span>
                <span className="font-mono tabular-nums">{consuming.remainingSec.toFixed(2)}s</span>
              </div>
              <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-[#09111f]">
                <div
                  className="h-full bg-[#10b981]"
                  style={{
                    width: `${Math.max(0, Math.min(100, (1 - consuming.remainingSec / Math.max(0.05, consuming.totalSec)) * 100))}%`,
                  }}
                />
              </div>
            </div>
          )}
        </div>

        {/* Real-Time Cadence & Speed */}
        {!isCorpse && (
          <div className="grid grid-cols-2 gap-2">
            <div className="rounded-lg border border-[#243b63] bg-[#121f38] p-2">
              <div className="flex items-center justify-between text-[10px] text-[#9fb8de]">
                <span className="flex items-center gap-1">
                  <Swords className="h-3 w-3 text-[#f4cc6c]" /> Cadência
                </span>
                <span className="font-mono font-bold tabular-nums text-[#f4cc6c]">
                  {atkInterval.toFixed(2)}s
                </span>
              </div>
              <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-[#09111f]">
                <div className="h-full bg-[#f4cc6c]" style={{ width: `${atkReadyPct}%` }} />
              </div>
            </div>
            <div className="rounded-lg border border-[#243b63] bg-[#121f38] p-2">
              <div className="flex items-center justify-between text-[10px] text-[#9fb8de]">
                <span className="flex items-center gap-1">
                  <Footprints className="h-3 w-3 text-[#38bdf8]" /> Velocidade
                </span>
                <span className="font-mono font-bold tabular-nums text-[#bae6fd]">
                  {moveTilesPerSec.toFixed(2)} c/s
                </span>
              </div>
              <div className="mt-1 text-[10px] text-[#8fa9d1] tabular-nums">
                Alcance: {unit.weaponRange} · Pos ({unit.x},{unit.z})
              </div>
            </div>
          </div>
        )}

        {/* Manual Debug Mode Control Strip (Decisão 1) */}
        {canManualControlHero && (
          <div className="rounded-lg border border-[#f59e0b]/60 bg-[#2a1d0f] px-2.5 py-2 text-[11px] text-[#fde68a]">
            <div className="flex items-center justify-between gap-2">
              <span className="flex items-center gap-1.5 font-bold uppercase tracking-wider text-[10px]">
                <Wrench className="h-3 w-3 shrink-0" />
                Manual (Depuração)
              </span>
              {unit.rt?.manualOrder && (
                <button
                  type="button"
                  onClick={() => onIssueManualOrder?.(unit.id, null)}
                  className="rounded border border-[#f59e0b]/60 bg-[#3f2a14] px-1.5 py-0.5 text-[10px] font-semibold text-[#fef3c7] hover:bg-[#52371a] cursor-pointer"
                >
                  Voltar à Doutrina
                </button>
              )}
            </div>
            <div className="mt-1 text-[10px] text-[#fcd34d]/90">
              {unit.rt?.manualOrder
                ? unit.rt.manualOrder.kind === 'move'
                  ? `Ordem ativa: mover para (${unit.rt.manualOrder.x}, ${unit.rt.manualOrder.z})`
                  : unit.rt.manualOrder.kind === 'attack'
                    ? 'Ordem ativa: focar alvo selecionado'
                    : `Ordem ativa: conjurar ${skillNameMap.get(unit.rt.manualOrder.skillId) ?? unit.rt.manualOrder.skillId}`
                : 'Clique em uma casela para mover, em um inimigo para atacar, ou em uma habilidade pronta abaixo.'}
            </div>
          </div>
        )}

        {/* Active Doctrine / Enemy Script (Seção 1.9) */}
        {!isCorpse && (
          <div className="rounded-lg border border-[#3a598c] bg-[#132441] p-2.5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-[#f4cc6c] min-w-0">
                <Brain className="h-3.5 w-3.5 shrink-0" />
                <span className="truncate">
                  {enemyArchetype
                    ? `Script · ${enemyArchetype.name}`
                    : `Postura · ${activeStance?.name ?? unit.rt?.activeStanceName ?? doctrine?.name ?? 'Padrão'}`}
                </span>
              </div>
              {doctrine && (
                <button
                  type="button"
                  onClick={() => setShowFullDoctrine((prev) => !prev)}
                  className="flex items-center gap-0.5 text-[10px] font-semibold text-[#93c5fd] hover:text-[#fde6a8] cursor-pointer shrink-0"
                >
                  <span>{showFullDoctrine ? 'Ocultar' : `${activeStanceRules.length} regras`}</span>
                  {showFullDoctrine ? (
                    <ChevronUp className="h-3 w-3" />
                  ) : (
                    <ChevronDown className="h-3 w-3" />
                  )}
                </button>
              )}
              {enemyArchetype && (
                <span className="rounded border border-emerald-400/45 bg-emerald-950/40 px-1.5 py-0.5 text-[9px] font-bold uppercase text-emerald-300 shrink-0">
                  Revelado
                </span>
              )}
            </div>

            {/* Enemy Archetype Revealed Script Summary & Triggers */}
            {enemyArchetype && (
              <div className="mt-1.5 space-y-1.5 border-b border-[#243c66] pb-2">
                <div className="text-[11px] leading-snug text-[#dbeafe]">
                  {enemyArchetype.summary}
                </div>
                <div className="space-y-0.5">
                  {enemyArchetype.triggers.map((trig, idx) => (
                    <div
                      key={idx}
                      className="rounded bg-[#0e1a30] px-1.5 py-1 font-mono text-[10px] leading-snug text-[#cbd5e1]"
                    >
                      {idx + 1}. {trig}
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Stance PM Floor, Commitment Window & Reaction Chips */}
            {!unit.isMonster && (activeStance || commitRemSec > 0.05 || unit.rt?.preparedReactionActive) && (
              <div className="mt-1.5 flex flex-wrap items-center gap-1.5 font-mono text-[10px] tabular-nums">
                {activeStance && (
                  <span className="rounded border border-[#2d4875] bg-[#0e1a30] px-1.5 py-0.5 text-[#a5b4fc]">
                    Piso PM {activeStance.pmFloorPct}%
                  </span>
                )}
                {commitRemSec > 0.05 && (
                  <span className="rounded border border-amber-400/45 bg-amber-950/40 px-1.5 py-0.5 text-amber-300">
                    Alvo travado {commitRemSec.toFixed(1)}s
                  </span>
                )}
                {unit.rt?.preparedReactionActive && (
                  <span className="rounded border border-emerald-400/45 bg-emerald-950/40 px-1.5 py-0.5 text-emerald-300">
                    Reação armada
                  </span>
                )}
              </div>
            )}

            <div className="mt-1.5 text-xs font-semibold text-[#f1f5f9]">
              {unit.rt?.activeRuleIndex ? (
                <span className="mr-1.5 rounded bg-[#263f6e] px-1.5 py-0.5 font-mono text-[10px] text-[#f4cc6c]">
                  #{unit.rt.activeRuleIndex}
                </span>
              ) : null}
              <span>{unit.rt?.activeRuleLabel ?? 'Avaliando arena...'}</span>
            </div>

            {unit.rt?.lastActionLabel && (
              <div className="mt-1 text-[10px] text-[#9fb8de]">
                Última ação: <span className="text-[#e2e8f0]">{unit.rt.lastActionLabel}</span>
              </div>
            )}

            {skippedRules.length > 0 && (
              <div className="mt-1.5 space-y-0.5 border-t border-[#243c66] pt-1.5 font-mono text-[10px] text-[#88a1c6]">
                {skippedRules.slice(0, 3).map((note, idx) => (
                  <div key={idx} className="leading-snug">
                    [{note}]
                  </div>
                ))}
              </div>
            )}

            {showFullDoctrine && doctrine && (
              <div className="mt-2 space-y-1 border-t border-[#26406d] pt-2">
                {activeStanceRules.map((r, idx) => {
                  const isActive = unit.rt?.activeRuleId === r.id;
                  return (
                    <div
                      key={r.id}
                      className={`rounded px-1.5 py-1 text-[10px] leading-snug ${
                        !r.enabled
                          ? 'opacity-40 line-through text-[#94a3b8]'
                          : isActive
                            ? 'border border-[#f4cc6c]/70 bg-[#1e3761] text-[#fde6a8] font-semibold'
                            : 'bg-[#0e1a30] text-[#cbd5e1]'
                      }`}
                    >
                      <span className="mr-1 font-mono text-[#94a3b8]">{idx + 1}.</span>
                      {formatDoctrineRuleSummary(r, (id) => skillNameMap.get(id))}
                      {r.breaksCommitment && (
                        <span className="ml-1 font-mono text-[9px] text-amber-300">[quebra alvo]</span>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* Canonical Combat Stats */}
        <div className="grid grid-cols-3 gap-1.5 text-center">
          <div className="rounded-md border border-[#243b63] bg-[#111d34] px-2 py-1.5">
            <div className="text-[9px] uppercase text-[#8fa9d1]">ATQ / MATQ</div>
            <div className="font-mono text-xs font-bold tabular-nums text-[#f4cc6c]">
              {unit.atk ?? unit.weaponDamage} / {unit.matk ?? unit.weaponDamage}
            </div>
          </div>
          <div className="rounded-md border border-[#243b63] bg-[#111d34] px-2 py-1.5">
            <div className="text-[9px] uppercase text-[#8fa9d1]">DEF / DEFM</div>
            <div className="font-mono text-xs font-bold tabular-nums text-[#e2e8f0]">
              {unit.def ?? unit.physicalRd} / {unit.defm ?? unit.magicRd}
            </div>
          </div>
          <div className="rounded-md border border-[#243b63] bg-[#111d34] px-2 py-1.5">
            <div className="text-[9px] uppercase text-[#8fa9d1]">RD Fís / Mág</div>
            <div className="font-mono text-xs font-bold tabular-nums text-[#e2e8f0]">
              {unit.physicalRd} / {unit.magicRd}
            </div>
          </div>
          <div className="rounded-md border border-[#243b63] bg-[#111d34] px-2 py-1.5">
            <div className="text-[9px] uppercase text-[#8fa9d1]">Precisão</div>
            <div className="font-mono text-xs font-bold tabular-nums text-[#93c5fd]">
              {unit.accuracy ?? computeCanonicalAccuracy(unit.attributes.DEX)}
            </div>
          </div>
          <div className="rounded-md border border-[#243b63] bg-[#111d34] px-2 py-1.5">
            <div className="text-[9px] uppercase text-[#8fa9d1]">Esquiva</div>
            <div className="font-mono text-xs font-bold tabular-nums text-[#e2e8f0]">
              {unit.baseFlee}
            </div>
          </div>
          <div className="rounded-md border border-[#243b63] bg-[#111d34] px-2 py-1.5">
            <div className="text-[9px] uppercase text-[#8fa9d1]">Esq. Perf.</div>
            <div className="font-mono text-xs font-bold tabular-nums text-[#67e8f9]">
              {perfectDodgePct}%
            </div>
          </div>
        </div>

        <div className="grid grid-cols-6 gap-1 rounded-md border border-[#243b63] bg-[#101a2f] px-1.5 py-1.5 text-center font-mono text-[10px] tabular-nums text-[#cbd5e1]">
          <span>FOR {unit.attributes.FOR}</span>
          <span>DEX {unit.attributes.DEX}</span>
          <span>AGI {unit.attributes.AGI}</span>
          <span>INT {unit.attributes.INT}</span>
          <span>VIG {unit.attributes.VIG}</span>
          <span className="text-[#fde68a]">SOR {sorVal}</span>
        </div>

        {/* Active Statuses */}
        {statuses.length > 0 && (
          <div>
            <div className="mb-1 flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider text-[#9fb8de]">
              <Shield className="h-3 w-3" /> Status Ativos
            </div>
            <div className="flex flex-wrap gap-1">
              {statuses.map((st, idx) => (
                <span
                  key={`${st.label}_${idx}`}
                  className={`rounded border px-1.5 py-0.5 text-[10px] font-semibold ${
                    st.tone === 'buff'
                      ? 'border-[#10b981]/50 bg-[#0d2d28] text-[#6ee7b7]'
                      : 'border-[#f43f5e]/50 bg-[#351420] text-[#fda4af]'
                  }`}
                >
                  {st.label}
                </span>
              ))}
            </div>
          </div>
        )}

        {/* Combat Tags (Seção 6.6.6 — Manuais + Automáticas) */}
        {!isCorpse && (manualCombatTags.length > 0 || autoCombatTags.length > 0) && (
          <div>
            <div className="mb-1 flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider text-[#9fb8de]">
              <Tag className="h-3 w-3 text-[#f4cc6c]" /> Tags de Combate
            </div>
            <div className="flex flex-wrap gap-1">
              {manualCombatTags.map((entry, idx) => {
                const tagMeta = DOCTRINE_MANUAL_TAGS.find((t) => t.id === entry.tagId);
                return (
                  <span
                    key={`${entry.tagId}_${entry.ownerUnitId}_${entry.scope}_${idx}`}
                    title={
                      entry.scope === 'private'
                        ? 'Tag privada (visível apenas para quem marcou)'
                        : 'Tag de time (compartilhada pela equipe)'
                    }
                    className={`rounded border px-1.5 py-0.5 text-[10px] font-bold ${
                      tagMeta?.colorClass ?? 'border-amber-400/60 bg-amber-950/60 text-amber-200'
                    }`}
                  >
                    {tagMeta?.label ?? DOCTRINE_TAG_LABELS[entry.tagId] ?? entry.tagId}{' '}
                    <span className="opacity-75 font-mono text-[9px]">
                      ({entry.scope === 'private' ? 'P' : 'T'})
                    </span>
                  </span>
                );
              })}
              {autoCombatTags.map((autoId) => (
                <span
                  key={autoId}
                  className="rounded border border-[#2d4875] bg-[#101c33] px-1.5 py-0.5 text-[9px] font-medium text-[#9fb8de]"
                >
                  {DOCTRINE_TAG_LABELS[autoId] ?? autoId}
                </span>
              ))}
            </div>
          </div>
        )}

        {/* Skills & Continuous Cooldowns */}
        {skills.length > 0 && (
          <div>
            <div className="mb-1 flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider text-[#9fb8de]">
              <Sparkles className="h-3 w-3 text-[#f4cc6c]" /> Habilidades & Recargas
            </div>
            <div className="space-y-1">
              {skills.slice(0, 6).map((sk) => {
                const remSec = unit.rt?.skillCooldownsSec[sk.id] ?? 0;
                const totalCdSec = Math.max(1, (sk.cooldown || 1) * RT_ROUND_DURATION_SEC);
                const ready = remSec <= 0.05;
                const canTriggerManual =
                  canManualControlHero && ready && unit.pm >= sk.pmCost;
                const cdPct = ready ? 100 : Math.max(0, Math.min(100, (1 - remSec / totalCdSec) * 100));
                const resolveManualSkillCoords = (): { targetX: number; targetZ: number } => {
                  if (sk.targetType === 'self') {
                    return { targetX: unit.x, targetZ: unit.z };
                  }
                  if (sk.targetType === 'ally') {
                    const allies = allUnits
                      .filter((u) => u.alive && u.team === unit.team)
                      .sort((a, b) => a.hp / Math.max(1, a.maxHp) - b.hp / Math.max(1, b.maxHp));
                    const picked = allies[0] ?? unit;
                    return { targetX: picked.x, targetZ: picked.z };
                  }
                  const curTarget = unit.rt?.currentTargetId
                    ? allUnits.find((u) => u.id === unit.rt?.currentTargetId && u.alive && u.team !== unit.team)
                    : undefined;
                  if (curTarget) {
                    return { targetX: curTarget.x, targetZ: curTarget.z };
                  }
                  const enemies = allUnits
                    .filter((u) => u.alive && u.team !== unit.team)
                    .sort(
                      (a, b) =>
                        Math.abs(a.x - unit.x) +
                        Math.abs(a.z - unit.z) -
                        (Math.abs(b.x - unit.x) + Math.abs(b.z - unit.z)),
                    );
                  if (enemies[0]) {
                    return { targetX: enemies[0].x, targetZ: enemies[0].z };
                  }
                  return {
                    targetX: unit.rt?.intentTargetCoord?.x ?? unit.x,
                    targetZ: unit.rt?.intentTargetCoord?.z ?? unit.z,
                  };
                };
                const triggerManualSkill = () => {
                  const coords = resolveManualSkillCoords();
                  onIssueManualOrder?.(unit.id, {
                    kind: 'skill',
                    skillId: sk.id,
                    targetX: coords.targetX,
                    targetZ: coords.targetZ,
                  });
                };
                return (
                  <div
                    key={sk.id}
                    onClick={canTriggerManual ? triggerManualSkill : undefined}
                    role={canTriggerManual ? 'button' : undefined}
                    tabIndex={canTriggerManual ? 0 : undefined}
                    onKeyDown={
                      canTriggerManual
                        ? (e) => {
                            if (e.key === 'Enter' || e.key === ' ') {
                              e.preventDefault();
                              triggerManualSkill();
                            }
                          }
                        : undefined
                    }
                    title={
                      canTriggerManual
                        ? `Modo Manual: clicar para disparar ${sk.name} (${sk.pmCost} PM)`
                        : undefined
                    }
                    className={`rounded-md border px-2 py-1 ${
                      canTriggerManual
                        ? 'border-[#f59e0b]/60 bg-[#231e14] hover:border-[#fbbf24] hover:bg-[#322818] cursor-pointer transition'
                        : 'border-[#243b63] bg-[#111d34]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2 text-[11px]">
                      <span className="truncate font-medium text-[#e2e8f0]">
                        {sk.name}
                        {canTriggerManual && (
                          <span className="ml-1 font-mono text-[9px] text-[#fde68a]">[Disparar]</span>
                        )}
                      </span>
                      <span
                        className={`flex items-center gap-1 font-mono text-[10px] font-bold tabular-nums shrink-0 ${
                          ready ? 'text-[#34d399]' : 'text-[#fbbf24]'
                        }`}
                      >
                        {ready ? (
                          'Pronta'
                        ) : (
                          <>
                            <Clock className="h-2.5 w-2.5" />
                            {remSec.toFixed(1)}s
                          </>
                        )}
                      </span>
                    </div>
                    {!ready && (
                      <div className="mt-1 h-1 w-full overflow-hidden rounded-full bg-[#09111f]">
                        <div className="h-full bg-[#fbbf24]" style={{ width: `${cdPct}%` }} />
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </div>
    </aside>
  );
};
