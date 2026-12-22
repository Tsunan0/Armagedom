import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowDown,
  ArrowRight,
  ArrowUp,
  Bookmark,
  Brain,
  Check,
  CheckCircle2,
  FlaskConical,
  Gauge,
  GitBranch,
  GripVertical,
  LockOpen,
  Play,
  Plus,
  RotateCcw,
  Save,
  ShieldCheck,
  Square,
  Trash2,
  X,
} from 'lucide-react';
import { computeDerivedUnitStats } from '../game/classes';
import {
  analyzeDoctrineDiagnostics,
  buildClassBaseStances,
  buildClassBaseTransitions,
  CANONICAL_ACTIONS,
  CANONICAL_ALLY_TARGETS,
  CANONICAL_CONDITIONS,
  CANONICAL_ENEMY_TARGETS,
  cloneDoctrineProfile,
  computeDoctrineDiff,
  createDefaultDoctrineForProfession,
  createDoctrineRuleId,
  deleteDoctrinePreset,
  DOCTRINE_ACTION_FAMILY_LABELS,
  DOCTRINE_ACTION_MAP,
  DOCTRINE_ACTION_STATE_OPTIONS,
  DOCTRINE_AUTO_TAGS,
  DOCTRINE_COMPARATOR_OPTIONS,
  DOCTRINE_COMPARE_METRIC_OPTIONS,
  DOCTRINE_CONDITION_MAP,
  DOCTRINE_MANUAL_TAGS,
  DOCTRINE_MATCH_PHASE_OPTIONS,
  DOCTRINE_QUANTIFIER_OPTIONS,
  DOCTRINE_STATUS_FILTER_OPTIONS,
  DOCTRINE_TRIGGER_FAMILY_LABELS,
  ensureDoctrineV2,
  formatDoctrineRuleSummary,
  formatDoctrineTransitionSummary,
  loadDoctrinePresets,
  MAX_RULES_PER_STANCE,
  MAX_TRANSITIONS,
  resolveDoctrineForDraft,
  saveDoctrinePreset,
} from '../game/doctrine';
import { getUnitSkills } from '../game/monsters';
import { PROFESSION_DEFINITIONS, resolveProfessionId } from '../game/professions';
import {
  DoctrineActionFamily,
  DoctrineActionId,
  DoctrineActionStateFilter,
  DoctrineComparator,
  DoctrineCompareMetric,
  DoctrineConditionClause,
  DoctrineConditionId,
  DoctrineManualTagId,
  DoctrineMatchPhase,
  DoctrinePreset,
  DoctrineProfile,
  DoctrineQuantifier,
  DoctrineRule,
  DoctrineStanceIndex,
  DoctrineStatusFilter,
  DoctrineTagId,
  DoctrineTagScope,
  DoctrineTargetPriority,
  DoctrineTransition,
  DoctrineTriggerFamily,
  ProfessionId,
  UnitCustomizationDraft,
} from '../game/types';

import {
  applyDoctrineOverridesToScenario,
  buildFallbackDoctrineTestScenario,
  HeadlessBatchReport,
  HeadlessCombatScenario,
  loadLastCombatSnapshot,
  runHeadlessBatchChunked,
} from '../game/headlessSimulator';

interface DoctrineEditorModalProps {
  hero: UnitCustomizationDraft;
  allies: UnitCustomizationDraft[];
  lastCombatScenario?: HeadlessCombatScenario | null;
  onSave: (doctrine: DoctrineProfile) => void;
  onSaveForHero?: (draftId: string, doctrine: DoctrineProfile) => void;
  onClose: () => void;
}

const TRIGGER_FAMILY_ORDER: DoctrineTriggerFamily[] = [
  'self',
  'ally',
  'enemy',
  'engagement',
  'movement',
  'perception',
  'space',
  'time',
  'state',
  'comparison',
  'tag',
  'position',
  'objective',
  'economic',
  'fallback',
];

const ACTION_FAMILY_ORDER: DoctrineActionFamily[] = ['combat', 'ally', 'movement', 'objective', 'tag'];

function normalizeProfileForSave(
  profile: DoctrineProfile,
  profession: ProfessionId,
): DoctrineProfile {
  const normalized = ensureDoctrineV2(profile, profession, profile.targetAllyDraftId);
  const diff = computeDoctrineDiff(normalized, profession);
  const initIdx = normalized.initialStanceIndex ?? 0;
  const initStance = normalized.stances![initIdx];
  return {
    ...normalized,
    name: initStance.name,
    rules: initStance.rules.map((r) => ({ ...r })),
    customModified: diff.overrideCount > 0,
  };
}

export const DoctrineEditorModal: React.FC<DoctrineEditorModalProps> = ({
  hero,
  allies,
  lastCombatScenario,
  onSave,
  onSaveForHero,
  onClose,
}) => {
  const squadHeroes = useMemo(() => {
    const filtered = allies.filter((a) => !a.isMonster);
    if (filtered.some((a) => a.draftId === hero.draftId)) {
      return filtered;
    }
    return [hero, ...filtered];
  }, [allies, hero]);

  const [activeHeroId, setActiveHeroId] = useState<string>(hero.draftId);
  const [profilesById, setProfilesById] = useState<Record<string, DoctrineProfile>>(() => {
    const map: Record<string, DoctrineProfile> = {};
    for (const h of squadHeroes) {
      map[h.draftId] = cloneDoctrineProfile(resolveDoctrineForDraft(h));
    }
    return map;
  });
  const [dirtyHeroIds, setDirtyHeroIds] = useState<Record<string, boolean>>({});
  const [activeStanceIdx, setActiveStanceIdx] = useState<DoctrineStanceIndex>(() => {
    const initial = resolveDoctrineForDraft(hero);
    return initial.initialStanceIndex ?? 0;
  });
  const [showTransitions, setShowTransitions] = useState(true);
  const [draggedRuleIndex, setDraggedRuleIndex] = useState<number | null>(null);
  const [dragOverRuleIndex, setDragOverRuleIndex] = useState<number | null>(null);

  const [presets, setPresets] = useState<DoctrinePreset[]>(() => loadDoctrinePresets());
  const [presetNameInput, setPresetNameInput] = useState('');
  const [presetSavedNotice, setPresetSavedNotice] = useState(false);

  // Seção 1.8 & 8 — Simulação 500× do último combate (com as Doutrinas em edição)
  const [simRunning, setSimRunning] = useState(false);
  const [simProgress, setSimProgress] = useState<{ done: number; total: number }>({
    done: 0,
    total: 0,
  });
  const [simReport, setSimReport] = useState<HeadlessBatchReport | null>(null);
  const simCancelRef = useRef(false);

  const resolvedSimScenario = useMemo<{
    scenario: HeadlessCombatScenario;
    sourceLabel: string;
  }>(() => {
    if (lastCombatScenario) {
      return {
        scenario: lastCombatScenario,
        sourceLabel: lastCombatScenario.label,
      };
    }
    const stored = loadLastCombatSnapshot();
    if (stored) {
      return {
        scenario: stored,
        sourceLabel: `Última luta: ${stored.label}`,
      };
    }
    return {
      scenario: buildFallbackDoctrineTestScenario(squadHeroes),
      sourceLabel: 'Referência: Treino dos Portões',
    };
  }, [lastCombatScenario, squadHeroes]);

  useEffect(() => {
    return () => {
      simCancelRef.current = true;
    };
  }, []);

  const handleRunLastCombatSim = async (iterations: number) => {
    if (simRunning) return;
    simCancelRef.current = false;
    setSimRunning(true);
    setSimProgress({ done: 0, total: iterations });
    const normalizedOverrides: Record<string, DoctrineProfile> = {};
    for (const h of squadHeroes) {
      const p = resolveProfessionId(h.profession);
      const raw = profilesById[h.draftId] ?? resolveDoctrineForDraft(h);
      normalizedOverrides[h.draftId] = normalizeProfileForSave(raw, p);
    }
    const scenarioWithEditedDoctrines = applyDoctrineOverridesToScenario(
      resolvedSimScenario.scenario,
      normalizedOverrides,
    );
    const report = await runHeadlessBatchChunked(scenarioWithEditedDoctrines, iterations, {
      baseSeedSalt: `doc_editor_${resolvedSimScenario.scenario.seed}`,
      chunkSize: iterations >= 200 ? 10 : 5,
      onProgress: (done, total) => {
        if (!simCancelRef.current) setSimProgress({ done, total });
      },
      shouldCancel: () => simCancelRef.current,
    });
    if (!simCancelRef.current && report) {
      setSimReport(report);
    }
    setSimRunning(false);
  };

  const handleCancelSim = () => {
    simCancelRef.current = true;
    setSimRunning(false);
  };

  const activeHero = useMemo(
    () => squadHeroes.find((h) => h.draftId === activeHeroId) ?? hero,
    [squadHeroes, activeHeroId, hero],
  );
  const profId = resolveProfessionId(activeHero.profession);
  const profDef = PROFESSION_DEFINITIONS[profId];

  const activeProfile = useMemo(() => {
    const raw = profilesById[activeHero.draftId] ?? resolveDoctrineForDraft(activeHero);
    return ensureDoctrineV2(raw, profId, activeHero.defaultAutoPersonaTargetDraftId);
  }, [profilesById, activeHero, profId]);

  const stances = activeProfile.stances!;
  const activeStance = stances[activeStanceIdx];
  const transitions = activeProfile.transitions ?? [];

  const activeSkills = useMemo(
    () =>
      getUnitSkills('combatant', undefined, activeHero, true).filter(
        (s) => s.category === 'class_skill',
      ),
    [activeHero],
  );

  const skillNameLookup = useMemo(() => {
    const map = new Map<string, string>();
    for (const sk of activeSkills) {
      map.set(sk.id, sk.name);
    }
    return (id: string) => map.get(id);
  }, [activeSkills]);

  const allyNameLookup = useMemo(() => {
    const map = new Map<string, string>();
    for (const h of squadHeroes) {
      map.set(h.draftId, h.label);
    }
    return (id: string) => map.get(id);
  }, [squadHeroes]);

  const derivedStats = useMemo(
    () =>
      computeDerivedUnitStats(
        profId,
        activeHero.race,
        activeHero.loadout,
        activeHero.humanBonusAttrs,
        activeHero.baseAttributesOverride,
        undefined,
        activeHero.skills,
        activeHero.allocatedAttributes,
        activeHero.level ?? 1,
      ),
    [profId, activeHero],
  );

  const diffReport = useMemo(
    () => computeDoctrineDiff(activeProfile, profId),
    [activeProfile, profId],
  );

  const diagnostics = useMemo(
    () => analyzeDoctrineDiagnostics(activeProfile, profId, activeSkills, derivedStats.maxPm),
    [activeProfile, profId, activeSkills, derivedStats.maxPm],
  );

  const otherAllies = useMemo(
    () => squadHeroes.filter((a) => a.draftId !== activeHero.draftId),
    [squadHeroes, activeHero.draftId],
  );

  const conditionsByFamily = useMemo(() => {
    const grouped: Record<DoctrineTriggerFamily, typeof CANONICAL_CONDITIONS> = {
      self: [],
      ally: [],
      enemy: [],
      engagement: [],
      movement: [],
      perception: [],
      space: [],
      time: [],
      state: [],
      comparison: [],
      tag: [],
      position: [],
      objective: [],
      economic: [],
      fallback: [],
    };
    for (const cond of CANONICAL_CONDITIONS) {
      const fam = (cond.family as DoctrineTriggerFamily) ?? 'fallback';
      grouped[fam].push(cond);
    }
    return grouped;
  }, []);

  const actionsByFamily = useMemo(() => {
    const grouped: Record<DoctrineActionFamily, typeof CANONICAL_ACTIONS> = {
      combat: [],
      ally: [],
      movement: [],
      objective: [],
      tag: [],
    };
    for (const act of CANONICAL_ACTIONS) {
      const fam = (act.family as DoctrineActionFamily) ?? 'combat';
      grouped[fam].push(act);
    }
    return grouped;
  }, []);

  const renderClauseControls = (
    clause: DoctrineConditionClause,
    onPatch: (patch: Partial<DoctrineConditionClause>) => void,
    includeFallback = true,
    labelPrefix?: string,
  ) => {
    const meta = DOCTRINE_CONDITION_MAP[clause.condition];
    const showThreshold = Boolean(meta?.hasThreshold || clause.quantifier === 'at_least_n');
    const isBetween = clause.comparator === 'between';

    return (
      <div className="flex flex-wrap items-center gap-1.5 w-full">
        {labelPrefix && (
          <span className="text-[10px] font-bold uppercase tracking-wider text-sky-300 shrink-0">
            {labelPrefix}
          </span>
        )}
        <label
          title="Negar esta condição (NÃO)"
          className={`flex items-center gap-1 rounded border px-1.5 py-0.5 text-[10px] font-bold cursor-pointer select-none shrink-0 transition ${
            clause.negate
              ? 'border-rose-400/70 bg-rose-950/70 text-rose-200'
              : 'border-[#2d4875] bg-[#09111f] text-[#7f9bc7] hover:text-rose-200'
          }`}
        >
          <input
            type="checkbox"
            checked={Boolean(clause.negate)}
            onChange={(e) => onPatch({ negate: e.target.checked || undefined })}
            className="h-3 w-3 accent-rose-400 cursor-pointer"
          />
          NÃO
        </label>

        <select
          value={clause.condition}
          onChange={(e) => {
            const nextCond = e.target.value as DoctrineConditionId;
            const nextMeta = DOCTRINE_CONDITION_MAP[nextCond];
            onPatch({
              condition: nextCond,
              threshold: nextMeta?.hasThreshold ? nextMeta.defaultThreshold : undefined,
              thresholdMax: undefined,
              comparator: nextMeta?.hasComparator ? 'gte' : undefined,
              quantifier: nextMeta?.hasQuantifier ? 'any' : undefined,
              conditionFilter: nextMeta?.hasStatusFilter
                ? nextCond === 'ally_missing_buff'
                  ? 'blessing'
                  : 'any'
                : undefined,
              tagId: nextMeta?.hasTagPicker ? 'focus' : undefined,
              compareMetric: nextMeta?.hasCompareMetric ? 'hp_pct' : undefined,
              matchPhase: nextMeta?.hasMatchPhase ? 'early' : undefined,
              actionStateFilter: nextMeta?.hasActionStateFilter ? 'any' : undefined,
              pointCoord: nextMeta?.hasPointCoord ? { x: 6, z: 6 } : undefined,
              skillId:
                nextMeta?.needsSkillId && !clause.skillId
                  ? activeSkills[0]?.id
                  : nextMeta?.needsSkillId
                    ? clause.skillId
                    : undefined,
            });
          }}
          className="min-w-[160px] flex-1 rounded border border-[#2d4875] bg-[#09111f] px-1.5 py-1 text-[11px] text-[#f4f7ff] focus:border-sky-400 focus:outline-none"
        >
          {!meta?.canonical && meta && (
            <option value={meta.id}>{meta.label} (Legado)</option>
          )}
          {TRIGGER_FAMILY_ORDER.filter((f) => includeFallback || f !== 'fallback').map((fam) => (
            <optgroup key={fam} label={DOCTRINE_TRIGGER_FAMILY_LABELS[fam]}>
              {conditionsByFamily[fam].map((c) => (
                <option key={c.id} value={c.id}>
                  {c.label}
                </option>
              ))}
            </optgroup>
          ))}
        </select>

        {meta?.hasQuantifier && (
          <select
            value={clause.quantifier ?? 'any'}
            onChange={(e) => {
              const q = e.target.value as DoctrineQuantifier;
              onPatch({
                quantifier: q,
                threshold: q === 'at_least_n' ? (clause.threshold ?? 2) : meta.hasThreshold ? clause.threshold : undefined,
              });
            }}
            className="rounded border border-[#2d4875] bg-[#09111f] px-1.5 py-1 text-[11px] text-amber-200 focus:border-amber-400 focus:outline-none"
          >
            {DOCTRINE_QUANTIFIER_OPTIONS.map((opt) => (
              <option key={opt.id} value={opt.id}>
                {opt.label}
              </option>
            ))}
          </select>
        )}

        {meta?.hasCompareMetric && (
          <select
            value={clause.compareMetric ?? 'hp_pct'}
            onChange={(e) =>
              onPatch({ compareMetric: e.target.value as DoctrineCompareMetric })
            }
            className="rounded border border-[#2d4875] bg-[#09111f] px-1.5 py-1 text-[11px] text-sky-200 focus:border-sky-400 focus:outline-none"
          >
            {DOCTRINE_COMPARE_METRIC_OPTIONS.map((opt) => (
              <option key={opt.id} value={opt.id}>
                {opt.label}
              </option>
            ))}
          </select>
        )}

        {meta?.hasComparator && (
          <select
            value={clause.comparator ?? 'gte'}
            onChange={(e) => {
              const comp = e.target.value as DoctrineComparator;
              onPatch({
                comparator: comp,
                thresholdMax:
                  comp === 'between'
                    ? (clause.thresholdMax ?? (clause.threshold ?? meta.defaultThreshold ?? 30) + 20)
                    : undefined,
              });
            }}
            className="rounded border border-[#2d4875] bg-[#09111f] px-1.5 py-1 text-[11px] text-emerald-200 focus:border-emerald-400 focus:outline-none"
          >
            {DOCTRINE_COMPARATOR_OPTIONS.map((opt) => (
              <option key={opt.id} value={opt.id}>
                {opt.symbol}
              </option>
            ))}
          </select>
        )}

        {showThreshold && (
          <div className="flex items-center gap-1">
            <input
              type="number"
              min={meta?.thresholdMin ?? 0}
              max={meta?.thresholdMax ?? 999}
              value={clause.threshold ?? meta?.defaultThreshold ?? 2}
              onChange={(e) => {
                const parsed = Number(e.target.value);
                onPatch({
                  threshold: Number.isFinite(parsed)
                    ? Math.max(
                        meta?.thresholdMin ?? 0,
                        Math.min(meta?.thresholdMax ?? 999, parsed),
                      )
                    : meta?.defaultThreshold,
                });
              }}
              className="w-14 rounded border border-[#2d4875] bg-[#09111f] px-1.5 py-1 font-mono text-[11px] text-white tabular-nums focus:border-sky-400 focus:outline-none"
            />
            {isBetween && (
              <>
                <span className="text-[10px] text-[#7f9bc7]">e</span>
                <input
                  type="number"
                  min={meta?.thresholdMin ?? 0}
                  max={meta?.thresholdMax ?? 999}
                  value={clause.thresholdMax ?? (clause.threshold ?? 30) + 20}
                  onChange={(e) => {
                    const parsed = Number(e.target.value);
                    onPatch({
                      thresholdMax: Number.isFinite(parsed)
                        ? Math.max(
                            meta?.thresholdMin ?? 0,
                            Math.min(meta?.thresholdMax ?? 999, parsed),
                          )
                        : undefined,
                    });
                  }}
                  className="w-14 rounded border border-[#2d4875] bg-[#09111f] px-1.5 py-1 font-mono text-[11px] text-white tabular-nums focus:border-sky-400 focus:outline-none"
                />
              </>
            )}
            {meta?.thresholdUnit && (
              <span className="text-[10px] text-[#7f9bc7]">{meta.thresholdUnit}</span>
            )}
          </div>
        )}

        {meta?.hasStatusFilter && (
          <select
            value={clause.conditionFilter ?? 'any'}
            onChange={(e) =>
              onPatch({ conditionFilter: e.target.value as DoctrineStatusFilter })
            }
            className="rounded border border-[#2d4875] bg-[#09111f] px-1.5 py-1 text-[11px] text-[#f4f7ff] focus:border-sky-400 focus:outline-none"
          >
            {(['Geral', 'Debuff', 'Buff'] as const).map((groupName) => (
              <optgroup
                key={groupName}
                label={groupName === 'Geral' ? 'Geral' : groupName === 'Debuff' ? 'Debuffs / Condições Negativas' : 'Buffs / Efeitos Positivos'}
              >
                {DOCTRINE_STATUS_FILTER_OPTIONS.filter((opt) => opt.group === groupName).map((opt) => (
                  <option key={opt.id} value={opt.id}>
                    {opt.label}
                  </option>
                ))}
              </optgroup>
            ))}
          </select>
        )}

        {meta?.hasTagPicker && (
          <select
            value={clause.tagId ?? 'focus'}
            onChange={(e) => onPatch({ tagId: e.target.value as DoctrineTagId })}
            className="rounded border border-[#2d4875] bg-[#09111f] px-1.5 py-1 text-[11px] text-amber-200 focus:border-amber-400 focus:outline-none"
          >
            <optgroup label="Tags Manuais">
              {DOCTRINE_MANUAL_TAGS.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.label}
                </option>
              ))}
            </optgroup>
            <optgroup label="Tags Automáticas">
              {DOCTRINE_AUTO_TAGS.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.group}: {t.label}
                </option>
              ))}
            </optgroup>
          </select>
        )}

        {meta?.hasMatchPhase && (
          <select
            value={clause.matchPhase ?? 'early'}
            onChange={(e) => onPatch({ matchPhase: e.target.value as DoctrineMatchPhase })}
            className="rounded border border-[#2d4875] bg-[#09111f] px-1.5 py-1 text-[11px] text-[#f4f7ff] focus:border-sky-400 focus:outline-none"
          >
            {DOCTRINE_MATCH_PHASE_OPTIONS.map((opt) => (
              <option key={opt.id} value={opt.id}>
                {opt.label}
              </option>
            ))}
          </select>
        )}

        {meta?.hasActionStateFilter && (
          <select
            value={clause.actionStateFilter ?? 'any'}
            onChange={(e) =>
              onPatch({ actionStateFilter: e.target.value as DoctrineActionStateFilter })
            }
            className="rounded border border-[#2d4875] bg-[#09111f] px-1.5 py-1 text-[11px] text-[#f4f7ff] focus:border-sky-400 focus:outline-none"
          >
            {DOCTRINE_ACTION_STATE_OPTIONS.map((opt) => (
              <option key={opt.id} value={opt.id}>
                {opt.label}
              </option>
            ))}
          </select>
        )}

        {meta?.hasPointCoord && (
          <div className="flex items-center gap-1 text-[10px] text-[#7f9bc7]">
            <span>X:</span>
            <input
              type="number"
              min={0}
              max={24}
              value={clause.pointCoord?.x ?? 6}
              onChange={(e) =>
                onPatch({
                  pointCoord: {
                    x: Math.max(0, Math.min(24, Number(e.target.value) || 0)),
                    z: clause.pointCoord?.z ?? 6,
                  },
                })
              }
              className="w-11 rounded border border-[#2d4875] bg-[#09111f] px-1 py-0.5 font-mono text-[11px] text-white"
            />
            <span>Z:</span>
            <input
              type="number"
              min={0}
              max={24}
              value={clause.pointCoord?.z ?? 6}
              onChange={(e) =>
                onPatch({
                  pointCoord: {
                    x: clause.pointCoord?.x ?? 6,
                    z: Math.max(0, Math.min(24, Number(e.target.value) || 0)),
                  },
                })
              }
              className="w-11 rounded border border-[#2d4875] bg-[#09111f] px-1 py-0.5 font-mono text-[11px] text-white"
            />
          </div>
        )}

        {meta?.needsSkillId && (
          <select
            value={clause.skillId ?? ''}
            onChange={(e) => onPatch({ skillId: e.target.value || undefined })}
            className="rounded border border-[#2d4875] bg-[#09111f] px-1.5 py-1 text-[11px] text-[#f4f7ff] focus:border-sky-400 focus:outline-none"
          >
            <option value="">Qualquer ativa</option>
            {activeSkills.map((sk) => (
              <option key={sk.id} value={sk.id}>
                {sk.name}
              </option>
            ))}
          </select>
        )}
      </div>
    );
  };

  const updateActiveProfile = (updater: (prev: DoctrineProfile) => DoctrineProfile) => {
    setProfilesById((prev) => {
      const cur = ensureDoctrineV2(
        prev[activeHero.draftId] ?? resolveDoctrineForDraft(activeHero),
        profId,
        activeHero.defaultAutoPersonaTargetDraftId,
      );
      const next = ensureDoctrineV2(updater(cur), profId, cur.targetAllyDraftId);
      return { ...prev, [activeHero.draftId]: next };
    });
    setDirtyHeroIds((prev) => ({ ...prev, [activeHero.draftId]: true }));
  };

  const updateActiveStance = (
    updater: (stance: typeof activeStance) => typeof activeStance,
  ) => {
    updateActiveProfile((prev) => {
      const nextStances = [...prev.stances!] as typeof stances;
      nextStances[activeStanceIdx] = updater(nextStances[activeStanceIdx]);
      return { ...prev, stances: nextStances };
    });
  };

  const handleSelectHero = (draftId: string) => {
    setActiveHeroId(draftId);
    const targetHero = squadHeroes.find((h) => h.draftId === draftId);
    if (targetHero) {
      const p = resolveProfessionId(targetHero.profession);
      const prof = ensureDoctrineV2(
        profilesById[draftId] ?? resolveDoctrineForDraft(targetHero),
        p,
      );
      setActiveStanceIdx(prof.initialStanceIndex ?? 0);
    }
  };

  const handleResetClassFull = () => {
    updateActiveProfile((prev) =>
      createDefaultDoctrineForProfession(profId, prev.targetAllyDraftId, 0),
    );
    setActiveStanceIdx(0);
  };

  const handleResetActiveStance = () => {
    const baseStances = buildClassBaseStances(profId);
    updateActiveStance(() => baseStances[activeStanceIdx]);
  };

  const handleResetTransitions = () => {
    const baseTransitions = buildClassBaseTransitions(profId);
    updateActiveProfile((prev) => ({ ...prev, transitions: baseTransitions }));
  };

  const handleSetInitialStance = (idx: DoctrineStanceIndex) => {
    updateActiveProfile((prev) => ({
      ...prev,
      initialStanceIndex: idx,
      name: prev.stances![idx].name,
    }));
  };

  // --- Rule Mutations ---
  const addRule = () => {
    if (activeStance.rules.length >= MAX_RULES_PER_STANCE) return;
    const newRule: DoctrineRule = {
      id: createDoctrineRuleId('r'),
      enabled: true,
      condition: 'skill_ready',
      action: 'use_specific_skill',
      targetPriority: 'nearest',
      isOverridden: true,
    };
    updateActiveStance((st) => {
      const nextRules = [...st.rules];
      const lastIdx = nextRules.length - 1;
      if (lastIdx >= 0 && nextRules[lastIdx].condition === 'always') {
        nextRules.splice(lastIdx, 0, newRule);
      } else {
        nextRules.push(newRule);
      }
      return { ...st, rules: nextRules.slice(0, MAX_RULES_PER_STANCE) };
    });
  };

  const updateRule = (ruleId: string, updater: (r: DoctrineRule) => DoctrineRule) => {
    updateActiveStance((st) => ({
      ...st,
      rules: st.rules.map((r) => (r.id === ruleId ? updater(r) : r)),
    }));
  };

  const toggleBreakCommitment = (ruleId: string) => {
    updateActiveStance((st) => {
      const target = st.rules.find((r) => r.id === ruleId);
      const nextVal = !target?.breaksCommitment;
      return {
        ...st,
        rules: st.rules.map((r) => ({
          ...r,
          breaksCommitment: r.id === ruleId ? nextVal : false,
        })),
      };
    });
  };

  const removeRule = (ruleId: string) => {
    updateActiveStance((st) => ({
      ...st,
      rules: st.rules.filter((r) => r.id !== ruleId),
    }));
  };

  const reorderRule = (fromIndex: number, toIndex: number) => {
    if (fromIndex === toIndex || toIndex < 0 || toIndex >= activeStance.rules.length) return;
    updateActiveStance((st) => {
      const nextRules = [...st.rules];
      const [moved] = nextRules.splice(fromIndex, 1);
      nextRules.splice(toIndex, 0, moved);
      return { ...st, rules: nextRules };
    });
  };

  // --- Transition Mutations ---
  const addTransition = () => {
    if (transitions.length >= MAX_TRANSITIONS) return;
    const nextTo = ((activeStanceIdx + 1) % 4) as DoctrineStanceIndex;
    const newTr: DoctrineTransition = {
      id: createDoctrineRuleId('tr'),
      enabled: true,
      fromStance: 'any',
      toStance: nextTo,
      condition: 'self_hp_below',
      threshold: 30,
      isOverridden: true,
    };
    updateActiveProfile((prev) => ({
      ...prev,
      transitions: [...(prev.transitions ?? []), newTr].slice(0, MAX_TRANSITIONS),
    }));
  };

  const updateTransition = (
    trId: string,
    updater: (tr: DoctrineTransition) => DoctrineTransition,
  ) => {
    updateActiveProfile((prev) => ({
      ...prev,
      transitions: (prev.transitions ?? []).map((t) => (t.id === trId ? updater(t) : t)),
    }));
  };

  const removeTransition = (trId: string) => {
    updateActiveProfile((prev) => ({
      ...prev,
      transitions: (prev.transitions ?? []).filter((t) => t.id !== trId),
    }));
  };

  // --- Presets ---
  const handleSavePreset = () => {
    const label = presetNameInput.trim() || `${profDef.name} · ${activeStance.name}`;
    const next = saveDoctrinePreset(label, normalizeProfileForSave(activeProfile, profId), profId);
    setPresets(next);
    setPresetNameInput('');
    setPresetSavedNotice(true);
    window.setTimeout(() => setPresetSavedNotice(false), 1800);
  };

  const handleLoadPreset = (preset: DoctrinePreset) => {
    updateActiveProfile(() =>
      ensureDoctrineV2(cloneDoctrineProfile(preset.profile), profId, activeProfile.targetAllyDraftId),
    );
  };

  const handleDeletePreset = (presetId: string) => {
    setPresets(deleteDoctrinePreset(presetId));
  };

  // --- Apply & Close ---
  const handleApplyAll = () => {
    if (onSaveForHero) {
      let savedAny = false;
      for (const h of squadHeroes) {
        if (dirtyHeroIds[h.draftId] || h.draftId === activeHero.draftId) {
          const hProf = resolveProfessionId(h.profession);
          const raw = profilesById[h.draftId] ?? resolveDoctrineForDraft(h);
          onSaveForHero(h.draftId, normalizeProfileForSave(raw, hProf));
          savedAny = true;
        }
      }
      if (!savedAny) {
        onSaveForHero(activeHero.draftId, normalizeProfileForSave(activeProfile, profId));
      }
      onClose();
      return;
    }

    const initialProf = resolveProfessionId(hero.profession);
    const initialRaw = profilesById[hero.draftId] ?? resolveDoctrineForDraft(hero);
    onSave(normalizeProfileForSave(initialRaw, initialProf));
  };

  const errorCount = diagnostics.issues.filter((i) => i.severity === 'error').length;
  const warnCount = diagnostics.issues.filter((i) => i.severity === 'warning').length;

  return (
    <div className="pointer-events-auto fixed inset-0 z-50 flex items-center justify-center bg-[#040812]/85 p-2 sm:p-4">
      <div className="flex h-[94vh] w-full max-w-[1440px] flex-col overflow-hidden rounded-xl border border-[#345385] bg-[#0c1424] text-[#e6effd] shadow-[0_24px_60px_rgba(0,0,0,0.75)]">
        {/* Top Header */}
        <header className="flex flex-wrap items-center justify-between gap-3 border-b border-[#243b63] bg-[#13223c] px-4 sm:px-5 py-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-[#f4cc6c]/50 bg-[#1e3257] text-[#f4cc6c]">
              <Brain className="h-5 w-5" />
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="font-display text-sm sm:text-base font-bold tracking-wider text-[#f8f0dc] truncate">
                  DOUTRINA — {activeHero.label.toUpperCase()}
                </h2>
                <span
                  className={`rounded border px-1.5 py-0.5 font-mono text-[10px] font-bold tabular-nums ${
                    diffReport.overrideCount === 0
                      ? 'border-emerald-400/40 bg-emerald-950/50 text-emerald-300'
                      : 'border-[#f4cc6c]/60 bg-[#2c2414] text-[#f4cc6c]'
                  }`}
                >
                  {diffReport.badge}
                </span>
                <span className="rounded border border-[#304d7c] bg-[#0e192e] px-1.5 py-0.5 font-mono text-[10px] text-[#9fb8de]">
                  {profDef.name} · Nv {activeHero.level ?? 1}
                </span>
              </div>
              <p className="text-[11px] text-[#9fb8de] truncate">
                4 posturas fixas da classe · Máx. 8 regras/postura · 6 transições · Pulso 0,5s + Compromisso 1,0s + Histerese 5%
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={handleResetClassFull}
              className="flex items-center gap-1.5 rounded-lg border border-[#304d7c] bg-[#162745] px-3 py-1.5 text-xs font-semibold text-[#cbd5e1] hover:border-[#f4cc6c] hover:text-[#f4cc6c] transition cursor-pointer whitespace-nowrap"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Restaurar Classe [C]
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Fechar Editor de Doutrina"
              className="flex h-8 w-8 items-center justify-center rounded-lg border border-[#304d7c] bg-[#162745] text-[#9fb8de] hover:border-rose-400/70 hover:text-white transition cursor-pointer"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </header>

        {/* 4-Area Main Grid (Seção 1.8) */}
        <div className="flex-1 overflow-hidden grid grid-cols-1 lg:grid-cols-12">
          {/* ÁREA 1: Coluna de Esquadrão ([C] / [C+n]) + Presets */}
          <aside className="lg:col-span-3 xl:col-span-2 border-b lg:border-b-0 lg:border-r border-[#243b63] bg-[#0e1729] overflow-y-auto tactical-scroll p-3 flex flex-col gap-4">
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-[10px] font-bold uppercase tracking-wider text-[#f4cc6c]">
                  1. Esquadrão ({squadHeroes.length})
                </span>
                <span className="font-mono text-[10px] text-[#7f9bc7]">[C] = Base</span>
              </div>

              <div className="space-y-1.5">
                {squadHeroes.map((h) => {
                  const hProf = resolveProfessionId(h.profession);
                  const hProfDef = PROFESSION_DEFINITIONS[hProf];
                  const hDoctrine = ensureDoctrineV2(
                    profilesById[h.draftId] ?? resolveDoctrineForDraft(h),
                    hProf,
                  );
                  const hDiff = computeDoctrineDiff(hDoctrine, hProf);
                  const hInitStance = hDoctrine.stances![hDoctrine.initialStanceIndex ?? 0];
                  const isSel = h.draftId === activeHero.draftId;
                  const canSwitch = Boolean(onSaveForHero) || h.draftId === hero.draftId;

                  return (
                    <button
                      key={h.draftId}
                      type="button"
                      disabled={!canSwitch}
                      onClick={() => handleSelectHero(h.draftId)}
                      className={`w-full rounded-lg border px-2.5 py-2 text-left transition ${
                        isSel
                          ? 'border-[#f4cc6c] bg-[#1a2e52] text-white'
                          : canSwitch
                            ? 'border-[#243b63] bg-[#111e36] text-[#cbd5e1] hover:border-[#4b72b0] hover:bg-[#162745] cursor-pointer'
                            : 'border-[#1d3052] bg-[#0d1628] text-[#64748b] opacity-60 cursor-not-allowed'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-1.5">
                        <span className="text-xs font-bold truncate">{h.label}</span>
                        <span
                          className={`rounded border px-1 py-0.2 font-mono text-[10px] font-bold tabular-nums shrink-0 ${
                            hDiff.overrideCount === 0
                              ? 'border-emerald-400/35 bg-emerald-950/50 text-emerald-300'
                              : 'border-[#f4cc6c]/55 bg-[#2c2414] text-[#f4cc6c]'
                          }`}
                        >
                          {hDiff.badge}
                        </span>
                      </div>
                      <div className="mt-0.5 flex items-center justify-between text-[10px] text-[#8fa9d1]">
                        <span className="truncate">{hProfDef.name}</span>
                        <span className="font-mono text-[#7dd3fc] truncate ml-1">
                          {hInitStance.name}
                        </span>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Presets Salvos */}
            <div className="border-t border-[#243b63] pt-3 space-y-2">
              <div className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-sky-300">
                <Bookmark className="h-3 w-3" />
                Presets ({presets.length})
              </div>

              <div className="flex gap-1">
                <input
                  type="text"
                  value={presetNameInput}
                  onChange={(e) => setPresetNameInput(e.target.value)}
                  placeholder="Nome do preset..."
                  maxLength={32}
                  className="flex-1 min-w-0 rounded border border-[#2d4875] bg-[#09101f] px-2 py-1 text-[11px] text-[#f4f7ff] placeholder-[#607a9f] focus:border-[#f4cc6c] focus:outline-none"
                />
                <button
                  type="button"
                  onClick={handleSavePreset}
                  title="Salvar Doutrina atual como preset"
                  className="flex items-center justify-center rounded border border-[#f4cc6c]/50 bg-[#1e3257] px-2 py-1 text-[11px] font-bold text-[#f4cc6c] hover:bg-[#27406e] transition cursor-pointer shrink-0"
                >
                  {presetSavedNotice ? (
                    <Check className="h-3.5 w-3.5 text-emerald-300" />
                  ) : (
                    <Save className="h-3.5 w-3.5" />
                  )}
                </button>
              </div>

              {presets.length === 0 ? (
                <p className="text-[10px] text-[#7590b8] leading-snug">
                  Salve combinações de posturas e transições para reutilizar entre runs.
                </p>
              ) : (
                <div className="space-y-1">
                  {presets.map((preset) => (
                    <div
                      key={preset.id}
                      className="flex items-center justify-between gap-1 rounded border border-[#243b63] bg-[#111e36] px-2 py-1"
                    >
                      <button
                        type="button"
                        onClick={() => handleLoadPreset(preset)}
                        className="flex-1 min-w-0 text-left text-[11px] font-semibold text-[#dbeafe] hover:text-[#f4cc6c] truncate cursor-pointer"
                      >
                        {preset.name}
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeletePreset(preset.id)}
                        title="Remover preset"
                        className="p-0.5 text-[#7590b8] hover:text-rose-400 transition cursor-pointer"
                      >
                        <Trash2 className="h-3 w-3" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </aside>

          {/* ÁREA 2 & ÁREA 3: Posturas + Tabela de Transições + Regras Ordenadas (Drag & Drop) */}
          <section className="lg:col-span-6 xl:col-span-7 flex flex-col overflow-y-auto tactical-scroll bg-[#0b1322]">
            {/* ÁREA 2: Abas das 4 Posturas Fixas da Classe */}
            <div className="border-b border-[#243b63] bg-[#101c33] px-4 pt-3 pb-2.5 space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-[10px] font-bold uppercase tracking-wider text-[#f4cc6c]">
                  2. Posturas Fixas de {profDef.name} (Nomes travados pela classe)
                </span>
                <button
                  type="button"
                  onClick={() => setShowTransitions((prev) => !prev)}
                  className={`flex items-center gap-1.5 rounded border px-2.5 py-1 text-[11px] font-semibold transition cursor-pointer ${
                    showTransitions
                      ? 'border-sky-400/60 bg-sky-950/50 text-sky-200'
                      : 'border-[#2d4875] bg-[#14233f] text-[#9fb8de] hover:text-white'
                  }`}
                >
                  <GitBranch className="h-3.5 w-3.5" />
                  Transições ({transitions.length}/{MAX_TRANSITIONS})
                </button>
              </div>

              {/* 4 Fixed Stance Tabs */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                {stances.map((st) => {
                  const isActive = st.index === activeStanceIdx;
                  const isInitial = (activeProfile.initialStanceIndex ?? 0) === st.index;
                  const stanceOverrides =
                    diffReport.overriddenRuleIdsByStance[st.index].size +
                    (diffReport.pmFloorOverriddenByStance[st.index] ? 1 : 0);

                  return (
                    <button
                      key={st.index}
                      type="button"
                      onClick={() => setActiveStanceIdx(st.index)}
                      className={`rounded-lg border px-2.5 py-2 text-left transition cursor-pointer ${
                        isActive
                          ? 'border-[#f4cc6c] bg-[#1c3259] text-white'
                          : 'border-[#243b63] bg-[#0e192e] text-[#a9c0e2] hover:border-[#4b72b0] hover:bg-[#142442]'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-1">
                        <span className="text-xs font-bold truncate">
                          {st.index + 1}. {st.name}
                        </span>
                        {stanceOverrides > 0 && (
                          <span className="font-mono text-[9px] font-bold text-[#f4cc6c]">
                            +{stanceOverrides}
                          </span>
                        )}
                      </div>
                      <div className="mt-0.5 flex items-center justify-between text-[10px] font-mono tabular-nums">
                        <span className="text-[#88a1c6]">
                          {st.rules.length}/{MAX_RULES_PER_STANCE} · PM≥{st.pmFloorPct}%
                        </span>
                        {isInitial && (
                          <span className="font-sans font-bold text-emerald-300">Inicial</span>
                        )}
                      </div>
                    </button>
                  );
                })}
              </div>

              {/* Active Stance Settings Strip */}
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[#243b63] bg-[#0c1629] px-3 py-2 text-xs">
                <div className="min-w-0 flex-1">
                  <p className="text-[11px] text-[#bfd3f0] leading-snug">
                    {activeStance.description}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2.5 shrink-0">
                  {/* Piso de PM (%) */}
                  <label className="flex items-center gap-1.5 text-[11px] text-[#9fb8de]">
                    <span>Piso PM:</span>
                    <input
                      type="number"
                      min={0}
                      max={80}
                      step={5}
                      value={activeStance.pmFloorPct}
                      onChange={(e) => {
                        const val = Math.max(0, Math.min(80, Number(e.target.value) || 0));
                        updateActiveStance((st) => ({ ...st, pmFloorPct: val }));
                      }}
                      className={`w-14 rounded border px-1.5 py-0.5 font-mono text-xs tabular-nums text-white bg-[#09111f] focus:outline-none ${
                        diffReport.pmFloorOverriddenByStance[activeStanceIdx]
                          ? 'border-[#f4cc6c]'
                          : 'border-[#2d4875]'
                      }`}
                    />
                    <span className="font-mono text-[10px] text-[#7f9bc7]">%</span>
                  </label>

                  {/* Ação Padrão Obrigatória */}
                  <label className="flex items-center gap-1.5 text-[11px] text-[#9fb8de]">
                    <span>Padrão:</span>
                    <select
                      value={activeStance.defaultAction}
                      onChange={(e) =>
                        updateActiveStance((st) => ({
                          ...st,
                          defaultAction: e.target.value as typeof st.defaultAction,
                        }))
                      }
                      className="rounded border border-[#2d4875] bg-[#09111f] px-2 py-0.5 text-[11px] text-[#e6effd] focus:border-[#f4cc6c] focus:outline-none"
                    >
                      <option value="attack_nearest">Atacar mais próximo</option>
                      <option value="hold_position">Manter posição</option>
                      <option value="kite_nearest">Kitar mais próximo</option>
                    </select>
                  </label>

                  {/* Postura Inicial Toggle */}
                  {(activeProfile.initialStanceIndex ?? 0) === activeStanceIdx ? (
                    <span className="rounded border border-emerald-400/50 bg-emerald-950/50 px-2 py-1 text-[10px] font-bold text-emerald-300">
                      Postura Inicial
                    </span>
                  ) : (
                    <button
                      type="button"
                      onClick={() => handleSetInitialStance(activeStanceIdx)}
                      className="rounded border border-sky-400/50 bg-sky-950/40 px-2 py-1 text-[10px] font-bold text-sky-200 hover:bg-sky-900/60 transition cursor-pointer"
                    >
                      Definir Inicial
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={handleResetActiveStance}
                    title="Restaurar esta postura para a base da classe"
                    className="rounded border border-[#2d4875] bg-[#132340] p-1 text-[#9fb8de] hover:text-[#f4cc6c] transition cursor-pointer"
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>

              {/* Tabela de Transições (acessível na mesma tela — máx. 6) */}
              {showTransitions && (
                <div className="rounded-lg border border-[#2d4875] bg-[#0d172b] p-2.5 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5 text-[11px] font-bold text-sky-300">
                      <GitBranch className="h-3.5 w-3.5" />
                      <span>
                        Tabela de Transições ({transitions.length}/{MAX_TRANSITIONS}) — avaliada antes das regras
                      </span>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={handleResetTransitions}
                        className="rounded border border-[#2d4875] bg-[#132340] px-2 py-0.5 text-[10px] font-semibold text-[#9fb8de] hover:text-white cursor-pointer"
                      >
                        Base
                      </button>
                      <button
                        type="button"
                        disabled={transitions.length >= MAX_TRANSITIONS}
                        onClick={addTransition}
                        className="flex items-center gap-1 rounded border border-sky-400/50 bg-sky-950/45 px-2 py-0.5 text-[10px] font-bold text-sky-200 hover:bg-sky-900/55 disabled:opacity-35 cursor-pointer disabled:cursor-not-allowed"
                      >
                        <Plus className="h-3 w-3" />
                        Transição
                      </button>
                    </div>
                  </div>

                  {transitions.length === 0 ? (
                    <div className="text-[11px] text-[#7590b8] py-1">
                      Sem transições configuradas: o herói permanecerá na postura inicial o combate inteiro.
                    </div>
                  ) : (
                    <div className="space-y-1.5">
                      {transitions.map((tr, tIdx) => {
                        const condMeta = DOCTRINE_CONDITION_MAP[tr.condition];
                        const isOverridden = diffReport.overriddenTransitionIds.has(tr.id);
                        return (
                          <div
                            key={tr.id}
                            className={`flex flex-wrap items-center gap-1.5 rounded border px-2 py-1.5 text-[11px] ${
                              isOverridden
                                ? 'border-[#f4cc6c]/50 border-l-2 border-l-[#f4cc6c] bg-[#15223b]'
                                : 'border-[#243b63] bg-[#111e36]'
                            } ${!tr.enabled ? 'opacity-50' : ''}`}
                          >
                            <input
                              type="checkbox"
                              checked={tr.enabled}
                              onChange={(e) =>
                                updateTransition(tr.id, (cur) => ({
                                  ...cur,
                                  enabled: e.target.checked,
                                }))
                              }
                              className="h-3.5 w-3.5 accent-amber-400 cursor-pointer"
                            />
                            <span className="font-mono text-[10px] font-bold text-[#8fa9d1]">
                              T{tIdx + 1}
                            </span>
                            <select
                              value={String(tr.fromStance)}
                              onChange={(e) => {
                                const val = e.target.value;
                                updateTransition(tr.id, (cur) => ({
                                  ...cur,
                                  fromStance:
                                    val === 'any' ? 'any' : (Number(val) as DoctrineStanceIndex),
                                }));
                              }}
                              className="rounded border border-[#2d4875] bg-[#09111f] px-1.5 py-0.5 text-[11px] text-[#e6effd]"
                            >
                              <option value="any">Qualquer postura</option>
                              {stances.map((s) => (
                                <option key={s.index} value={String(s.index)}>
                                  De: {s.name}
                                </option>
                              ))}
                            </select>

                            <ArrowRight className="h-3 w-3 text-[#f4cc6c] shrink-0" />

                            <select
                              value={String(tr.toStance)}
                              onChange={(e) =>
                                updateTransition(tr.id, (cur) => ({
                                  ...cur,
                                  toStance: Number(e.target.value) as DoctrineStanceIndex,
                                }))
                              }
                              className="rounded border border-[#2d4875] bg-[#09111f] px-1.5 py-0.5 text-[11px] font-semibold text-[#f4cc6c]"
                            >
                              {stances.map((s) => (
                                <option key={s.index} value={String(s.index)}>
                                  Para: {s.name}
                                </option>
                              ))}
                            </select>

                            <div className="flex flex-wrap items-center gap-1.5 w-full">
                              {renderClauseControls(
                                tr,
                                (patch) =>
                                  updateTransition(tr.id, (cur) => ({
                                    ...cur,
                                    ...patch,
                                  })),
                                false,
                                'SE',
                              )}
                              {!tr.secondaryCondition ? (
                                <button
                                  type="button"
                                  onClick={() =>
                                    updateTransition(tr.id, (cur) => ({
                                      ...cur,
                                      secondaryCondition: { condition: 'enemy_in_weapon_range' },
                                    }))
                                  }
                                  className="rounded border border-sky-500/40 bg-sky-950/40 px-1.5 py-0.5 text-[10px] font-bold text-sky-300 hover:bg-sky-900/50 cursor-pointer"
                                >
                                  + E
                                </button>
                              ) : (
                                <div className="flex items-center gap-1.5 w-full pl-3 border-l-2 border-sky-500/40">
                                  {renderClauseControls(
                                    tr.secondaryCondition,
                                    (patch) =>
                                      updateTransition(tr.id, (cur) => ({
                                        ...cur,
                                        secondaryCondition: {
                                          ...(cur.secondaryCondition ?? { condition: 'enemy_in_weapon_range' }),
                                          ...patch,
                                        },
                                      })),
                                    false,
                                    'E',
                                  )}
                                  <button
                                    type="button"
                                    onClick={() =>
                                      updateTransition(tr.id, (cur) => ({
                                        ...cur,
                                        secondaryCondition: undefined,
                                      }))
                                    }
                                    title="Remover condição B"
                                    className="p-0.5 text-[#7f9bc7] hover:text-rose-400 cursor-pointer shrink-0"
                                  >
                                    <X className="h-3.5 w-3.5" />
                                  </button>
                                </div>
                              )}
                            </div>

                            <button
                              type="button"
                              onClick={() => removeTransition(tr.id)}
                              title={`Remover: ${formatDoctrineTransitionSummary(tr, stances, skillNameLookup)}`}
                              className="p-1 text-[#7f9bc7] hover:text-rose-400 transition cursor-pointer ml-auto"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* ÁREA 3: Lista Ordenada de Regras com Drag-and-Drop (máx. 8) */}
            <div className="p-4 space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-[#f4cc6c]">
                    3. Regras — {activeStance.name} ({activeStance.rules.length}/{MAX_RULES_PER_STANCE})
                  </span>
                  <span className="text-[10px] text-[#7f9bc7]">
                    Arraste para reordenar · Regra de cima vence
                  </span>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  {otherAllies.length > 0 && (
                    <label className="flex items-center gap-1.5 text-[11px] text-[#9fb8de]">
                      <span>Aliado X:</span>
                      <select
                        value={activeProfile.targetAllyDraftId ?? ''}
                        onChange={(e) =>
                          updateActiveProfile((prev) => ({
                            ...prev,
                            targetAllyDraftId: e.target.value || null,
                          }))
                        }
                        className="rounded border border-[#2d4875] bg-[#0e192e] px-2 py-1 text-[11px] text-[#e6effd] focus:border-[#f4cc6c] focus:outline-none"
                      >
                        <option value="">Automático</option>
                        {otherAllies.map((ally) => (
                          <option key={ally.draftId} value={ally.draftId}>
                            {ally.label}
                          </option>
                        ))}
                      </select>
                    </label>
                  )}

                  <button
                    type="button"
                    disabled={activeStance.rules.length >= MAX_RULES_PER_STANCE}
                    onClick={addRule}
                    className="flex items-center gap-1 rounded-lg border border-emerald-400/50 bg-emerald-950/45 px-2.5 py-1 text-xs font-bold text-emerald-200 hover:bg-emerald-900/55 disabled:opacity-35 transition cursor-pointer disabled:cursor-not-allowed"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    Nova Regra
                  </button>
                </div>
              </div>

              {activeStance.rules.length === 0 ? (
                <div className="rounded-lg border border-dashed border-[#2d4875] bg-[#0e1729] p-6 text-center text-xs text-[#8fa9d1]">
                  Nenhuma regra nesta postura. O herói executará a ação padrão obrigatória ({activeStance.defaultAction}).
                </div>
              ) : (
                activeStance.rules.map((rule, idx) => {
                  const actMeta = DOCTRINE_ACTION_MAP[rule.action];
                  const selectedSkill =
                    rule.action === 'use_specific_skill' && rule.skillId
                      ? activeSkills.find((s) => s.id === rule.skillId)
                      : undefined;
                  const isDualTargetSkill = selectedSkill?.targetType === 'enemy_or_ally';
                  const isSkillSelfOnly =
                    selectedSkill?.targetType === 'self' || selectedSkill?.targetType === 'area_3x3_self';
                  const isSkillAllyOnly =
                    selectedSkill?.targetType === 'ally' ||
                    selectedSkill?.targetType === 'self_or_ally' ||
                    selectedSkill?.targetType === 'area_3x3_ally';
                  const isSkillSupportDefaultAlly = Boolean(
                    selectedSkill &&
                      (selectedSkill.healBase ||
                        selectedSkill.blessingStatBonus ||
                        selectedSkill.agiUpBonus ||
                        selectedSkill.cleanseNegativeCount),
                  );
                  const effectiveTargetSide: 'ally' | 'enemy' = isDualTargetSkill
                    ? (rule.targetSide ?? (isSkillSupportDefaultAlly ? 'ally' : 'enemy'))
                    : isSkillAllyOnly || actMeta?.targetsAlly
                      ? 'ally'
                      : 'enemy';
                  const hideTargetSelectors = Boolean(actMeta?.noTargetNeeded) || isSkillSelfOnly;
                  const ruleTargetsAlly = effectiveTargetSide === 'ally' && !hideTargetSelectors;
                  const allowSelfInAllyPicker =
                    rule.action !== 'escort_ally' && rule.action !== 'keep_distance_from_ally';

                  const summary = formatDoctrineRuleSummary(rule, skillNameLookup, allyNameLookup);
                  const isOverridden = diffReport.overriddenRuleIdsByStance[activeStanceIdx].has(
                    rule.id,
                  );
                  const ruleIssue = diagnostics.issues.find(
                    (iss) => iss.stanceIndex === activeStanceIdx && iss.ruleId === rule.id,
                  );
                  const targetOptions = ruleTargetsAlly
                    ? CANONICAL_ALLY_TARGETS
                    : CANONICAL_ENEMY_TARGETS;

                  return (
                    <div
                      key={rule.id}
                      draggable
                      onDragStart={() => setDraggedRuleIndex(idx)}
                      onDragOver={(e) => {
                        e.preventDefault();
                        if (dragOverRuleIndex !== idx) setDragOverRuleIndex(idx);
                      }}
                      onDragLeave={() => {
                        if (dragOverRuleIndex === idx) setDragOverRuleIndex(null);
                      }}
                      onDrop={(e) => {
                        e.preventDefault();
                        if (draggedRuleIndex !== null && draggedRuleIndex !== idx) {
                          reorderRule(draggedRuleIndex, idx);
                        }
                        setDraggedRuleIndex(null);
                        setDragOverRuleIndex(null);
                      }}
                      onDragEnd={() => {
                        setDraggedRuleIndex(null);
                        setDragOverRuleIndex(null);
                      }}
                      className={`rounded-lg border p-2.5 transition ${
                        dragOverRuleIndex === idx && draggedRuleIndex !== idx
                          ? 'border-[#f4cc6c] bg-[#1b2f54]'
                          : ruleIssue?.severity === 'error'
                            ? 'border-rose-500/60 border-l-2 border-l-rose-400 bg-[#1c1524]'
                            : isOverridden
                              ? 'border-[#3a598c] border-l-2 border-l-[#f4cc6c] bg-[#13223c]'
                              : 'border-[#243b63] bg-[#0f1a2f]'
                      } ${!rule.enabled ? 'opacity-50' : ''}`}
                    >
                      {/* Rule Top Bar */}
                      <div className="flex flex-wrap items-center justify-between gap-2 pb-2 mb-2 border-b border-[#1f3357]">
                        <div className="flex items-center gap-2 min-w-0 flex-1">
                          <span
                            title="Arraste para reordenar"
                            className="cursor-grab text-[#6482b0] hover:text-[#f4cc6c] shrink-0"
                          >
                            <GripVertical className="h-4 w-4" />
                          </span>
                          <span className="font-mono text-xs font-bold text-[#f4cc6c] tabular-nums shrink-0">
                            #{idx + 1}
                          </span>
                          <input
                            type="checkbox"
                            checked={rule.enabled}
                            onChange={(e) =>
                              updateRule(rule.id, (r) => ({ ...r, enabled: e.target.checked }))
                            }
                            className="h-3.5 w-3.5 accent-amber-400 cursor-pointer shrink-0"
                          />
                          <span className="text-xs font-semibold text-[#f1f5f9] truncate">
                            {summary}
                          </span>
                          <span
                            className={`rounded px-1.5 py-0.2 font-mono text-[9px] font-bold shrink-0 ${
                              isOverridden
                                ? 'bg-[#2c2414] text-[#f4cc6c] border border-[#f4cc6c]/40'
                                : 'bg-[#12243f] text-[#7f9bc7] border border-[#243b63]'
                            }`}
                          >
                            {isOverridden ? 'Sobrescrita' : 'Classe [C]'}
                          </span>
                        </div>

                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            onClick={() => toggleBreakCommitment(rule.id)}
                            title="Quebra compromisso de 1,0s no alvo (máx. 1 regra por postura)"
                            className={`flex items-center gap-1 rounded border px-1.5 py-1 text-[10px] font-bold transition cursor-pointer ${
                              rule.breaksCommitment
                                ? 'border-amber-400/70 bg-amber-500/20 text-amber-200'
                                : 'border-[#28416b] bg-[#13223c] text-[#7f9bc7] hover:text-amber-200'
                            }`}
                          >
                            <LockOpen className="h-3 w-3" />
                            <span className="hidden sm:inline">Quebra alvo</span>
                          </button>

                          <button
                            type="button"
                            disabled={idx === 0}
                            onClick={() => reorderRule(idx, idx - 1)}
                            title="Subir prioridade"
                            className="flex h-6 w-6 items-center justify-center rounded border border-[#28416b] bg-[#13223c] text-[#cbd5e1] hover:text-[#f4cc6c] disabled:opacity-30 cursor-pointer disabled:cursor-not-allowed"
                          >
                            <ArrowUp className="h-3 w-3" />
                          </button>
                          <button
                            type="button"
                            disabled={idx === activeStance.rules.length - 1}
                            onClick={() => reorderRule(idx, idx + 1)}
                            title="Descer prioridade"
                            className="flex h-6 w-6 items-center justify-center rounded border border-[#28416b] bg-[#13223c] text-[#cbd5e1] hover:text-[#f4cc6c] disabled:opacity-30 cursor-pointer disabled:cursor-not-allowed"
                          >
                            <ArrowDown className="h-3 w-3" />
                          </button>
                          <button
                            type="button"
                            onClick={() => removeRule(rule.id)}
                            title="Remover regra"
                            className="flex h-6 w-6 items-center justify-center rounded border border-[#28416b] bg-[#13223c] text-[#8fa9d1] hover:border-rose-400/60 hover:text-rose-300 cursor-pointer"
                          >
                            <Trash2 className="h-3 w-3" />
                          </button>
                        </div>
                      </div>

                      {/* Rule Inline Fields (Seção 6.6 — até 2 condições com E / NÃO) */}
                      <div className="space-y-2">
                        <div className="flex flex-wrap items-center gap-1.5">
                          {renderClauseControls(
                            rule,
                            (patch) => updateRule(rule.id, (r) => ({ ...r, ...patch })),
                            true,
                            'SE',
                          )}
                          {!rule.secondaryCondition && (
                            <button
                              type="button"
                              onClick={() =>
                                updateRule(rule.id, (r) => ({
                                  ...r,
                                  secondaryCondition: { condition: 'enemy_in_weapon_range' },
                                }))
                              }
                              title="Adicionar segunda condição combinada por E (máximo 2 condições por regra)"
                              className="rounded border border-sky-500/40 bg-sky-950/40 px-2 py-1 text-[10px] font-bold text-sky-300 hover:bg-sky-900/50 cursor-pointer shrink-0"
                            >
                              + E (Cond. B)
                            </button>
                          )}
                        </div>

                        {rule.secondaryCondition && (
                          <div className="flex items-center gap-1.5 pl-3 border-l-2 border-sky-500/45">
                            {renderClauseControls(
                              rule.secondaryCondition,
                              (patch) =>
                                updateRule(rule.id, (r) => ({
                                  ...r,
                                  secondaryCondition: {
                                    ...(r.secondaryCondition ?? { condition: 'enemy_in_weapon_range' }),
                                    ...patch,
                                  },
                                })),
                              false,
                              'E',
                            )}
                            <button
                              type="button"
                              onClick={() =>
                                updateRule(rule.id, (r) => ({
                                  ...r,
                                  secondaryCondition: undefined,
                                }))
                              }
                              title="Remover condição B"
                              className="flex h-6 w-6 items-center justify-center rounded border border-[#28416b] bg-[#13223c] text-[#8fa9d1] hover:text-rose-300 cursor-pointer shrink-0"
                            >
                              <X className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        )}

                        <div className="flex flex-wrap items-end gap-2 pt-1 border-t border-[#1b2e4f]">
                          {/* ENTÃO (Ação agrupada em Combate / Movimento / Objetivos / Tag) */}
                          <div className="flex-1 min-w-[175px]">
                            <label className="block text-[10px] font-bold uppercase tracking-wider text-[#f4cc6c] mb-0.5">
                              Então (Ação)
                            </label>
                            <select
                              value={rule.action}
                              onChange={(e) => {
                                const nextAct = e.target.value as DoctrineActionId;
                                const nextMeta = DOCTRINE_ACTION_MAP[nextAct];
                                updateRule(rule.id, (r) => {
                                  let nextTarget = r.targetPriority;
                                  if (nextMeta?.targetsAlly && !CANONICAL_ALLY_TARGETS.some((t) => t.id === nextTarget)) {
                                    nextTarget =
                                      nextAct === 'use_potion'
                                        ? 'self'
                                        : nextAct === 'use_buff_or_control_skill'
                                          ? 'ally_missing_buff'
                                          : nextAct === 'escort_ally' || nextAct === 'keep_distance_from_ally'
                                            ? 'escort_target'
                                            : 'lowest_hp_ally';
                                  } else if (nextAct === 'use_buff_or_control_skill') {
                                    nextTarget = 'ally_missing_buff';
                                  } else if (
                                    !nextMeta?.targetsAlly &&
                                    nextAct !== 'use_specific_skill' &&
                                    CANONICAL_ALLY_TARGETS.some((t) => t.id === nextTarget)
                                  ) {
                                    nextTarget = 'nearest';
                                  }
                                  const keepAllyChoice =
                                    Boolean(nextMeta?.targetsAlly) || nextAct === 'use_specific_skill';
                                  const nextAllyId =
                                    keepAllyChoice &&
                                    !(
                                      (nextAct === 'escort_ally' || nextAct === 'keep_distance_from_ally') &&
                                      r.targetAllyDraftId === 'self'
                                    )
                                      ? r.targetAllyDraftId
                                      : undefined;
                                  return {
                                    ...r,
                                    action: nextAct,
                                    targetPriority: nextTarget,
                                    targetAllyDraftId: nextAllyId,
                                    targetSide: nextAct === 'use_specific_skill' ? r.targetSide : undefined,
                                    actionDistance: nextMeta?.hasActionDistance
                                      ? (r.actionDistance ?? nextMeta.defaultActionDistance ?? 3)
                                      : undefined,
                                    actionTagId: nextMeta?.hasActionTagConfig ? (r.actionTagId ?? 'focus') : undefined,
                                    actionTagScope: nextMeta?.hasActionTagConfig ? (r.actionTagScope ?? 'team') : undefined,
                                    actionTagExclusive: nextMeta?.hasActionTagConfig ? r.actionTagExclusive : undefined,
                                  };
                                });
                              }}
                              className="w-full rounded border border-[#2d4875] bg-[#09111f] px-2 py-1 text-xs text-[#f4f7ff] focus:border-[#f4cc6c] focus:outline-none"
                            >
                              {!actMeta?.canonical && actMeta && (
                                <option value={actMeta.id}>{actMeta.label} (Legado)</option>
                              )}
                              {ACTION_FAMILY_ORDER.map((fam) => (
                                <optgroup key={fam} label={DOCTRINE_ACTION_FAMILY_LABELS[fam]}>
                                  {actionsByFamily[fam].map((a) => (
                                    <option key={a.id} value={a.id}>
                                      {a.label}
                                    </option>
                                  ))}
                                </optgroup>
                              ))}
                            </select>
                          </div>

                          {/* Skill Específica quando action === use_specific_skill */}
                          {actMeta?.needsSkillId && (
                            <div className="flex-1 min-w-[160px]">
                              <label className="block text-[10px] font-bold uppercase tracking-wider text-[#f4cc6c] mb-0.5">
                                Habilidade
                              </label>
                              <select
                                value={rule.skillId ?? ''}
                                onChange={(e) => {
                                  const nextSkillId = e.target.value || undefined;
                                  const nextSk = nextSkillId
                                    ? activeSkills.find((s) => s.id === nextSkillId)
                                    : undefined;
                                  updateRule(rule.id, (r) => {
                                    let nextSide: 'ally' | 'enemy' | undefined = undefined;
                                    let nextTarget = r.targetPriority;
                                    let nextAllyId = r.targetAllyDraftId;
                                    const isBuffSkillChoice = Boolean(
                                      nextSk &&
                                        (nextSk.blessingStatBonus ||
                                          nextSk.agiUpBonus ||
                                          nextSk.assumptioReductionPct ||
                                          nextSk.blockRdBonus ||
                                          nextSk.reflectMeleePct),
                                    );
                                    if (nextSk?.targetType === 'enemy_or_ally') {
                                      const supportDefault = Boolean(
                                        nextSk.healBase ||
                                          nextSk.blessingStatBonus ||
                                          nextSk.agiUpBonus ||
                                          nextSk.cleanseNegativeCount,
                                      );
                                      nextSide = supportDefault ? 'ally' : 'enemy';
                                      if (nextSide === 'ally' && isBuffSkillChoice) {
                                        nextTarget = 'ally_missing_buff';
                                      } else if (nextSide === 'ally' && !CANONICAL_ALLY_TARGETS.some((t) => t.id === nextTarget)) {
                                        nextTarget = 'lowest_hp_ally';
                                      } else if (nextSide === 'enemy' && CANONICAL_ALLY_TARGETS.some((t) => t.id === nextTarget)) {
                                        nextTarget = 'nearest';
                                        nextAllyId = undefined;
                                      }
                                    } else if (
                                      nextSk?.targetType === 'ally' ||
                                      nextSk?.targetType === 'self_or_ally' ||
                                      nextSk?.targetType === 'area_3x3_ally'
                                    ) {
                                      if (isBuffSkillChoice) {
                                        nextTarget = 'ally_missing_buff';
                                      } else if (!CANONICAL_ALLY_TARGETS.some((t) => t.id === nextTarget)) {
                                        nextTarget = 'lowest_hp_ally';
                                      }
                                    } else {
                                      nextAllyId = undefined;
                                      if (CANONICAL_ALLY_TARGETS.some((t) => t.id === nextTarget)) {
                                        nextTarget = 'nearest';
                                      }
                                    }
                                    return {
                                      ...r,
                                      skillId: nextSkillId,
                                      targetSide: nextSide,
                                      targetPriority: nextTarget,
                                      targetAllyDraftId: nextAllyId,
                                    };
                                  });
                                }}
                                className="w-full rounded border border-[#2d4875] bg-[#09111f] px-2 py-1 text-xs text-[#f4f7ff] focus:border-[#f4cc6c] focus:outline-none"
                              >
                                <option value="">Melhor automática</option>
                                {activeSkills.map((sk) => (
                                  <option key={sk.id} value={sk.id}>
                                    {sk.name} ({sk.pmCost} PM)
                                  </option>
                                ))}
                              </select>
                            </div>
                          )}

                          {/* Lado do Alvo (Aliados vs Inimigos) para habilidades de alvo duplo como Curar e Bênção */}
                          {isDualTargetSkill && (
                            <div className="min-w-[125px]">
                              <label className="block text-[10px] font-bold uppercase tracking-wider text-sky-300 mb-0.5">
                                Mirar em
                              </label>
                              <select
                                value={effectiveTargetSide}
                                onChange={(e) => {
                                  const nextSide = e.target.value as 'ally' | 'enemy';
                                  updateRule(rule.id, (r) => ({
                                    ...r,
                                    targetSide: nextSide,
                                    targetAllyDraftId: nextSide === 'enemy' ? undefined : r.targetAllyDraftId,
                                    targetPriority:
                                      nextSide === 'ally'
                                        ? CANONICAL_ALLY_TARGETS.some((t) => t.id === r.targetPriority)
                                          ? r.targetPriority
                                          : 'lowest_hp_ally'
                                        : CANONICAL_ENEMY_TARGETS.some((t) => t.id === r.targetPriority)
                                          ? r.targetPriority
                                          : 'nearest',
                                  }));
                                }}
                                className="w-full rounded border border-sky-500/50 bg-[#09111f] px-2 py-1 text-xs text-sky-200 focus:border-sky-400 focus:outline-none"
                              >
                                <option value="ally">Aliados / Time</option>
                                <option value="enemy">Inimigos</option>
                              </select>
                            </div>
                          )}

                          {/* Casas de distância (X) para Escoltar aliado */}
                          {actMeta?.hasActionDistance && (
                            <div className="min-w-[126px]">
                              <label className="block text-[10px] font-bold uppercase tracking-wider text-cyan-300 mb-0.5">
                                Casas de distância
                              </label>
                              <input
                                type="number"
                                min={1}
                                max={8}
                                value={rule.actionDistance ?? actMeta.defaultActionDistance ?? 3}
                                onChange={(e) => {
                                  const parsed = Math.max(1, Math.min(8, Number(e.target.value) || 1));
                                  updateRule(rule.id, (r) => ({
                                    ...r,
                                    actionDistance: parsed,
                                  }));
                                }}
                                className="w-full rounded border border-cyan-500/50 bg-[#09111f] px-2 py-1 text-xs font-mono text-cyan-200 focus:border-cyan-400 focus:outline-none"
                              />
                            </div>
                          )}

                          {/* Configuração de Tag para apply_tag_* */}
                          {actMeta?.hasActionTagConfig && (
                            <div className="flex flex-wrap items-end gap-1.5">
                              <div className="min-w-[100px]">
                                <label className="block text-[10px] font-bold uppercase tracking-wider text-amber-300 mb-0.5">
                                  Tag
                                </label>
                                <select
                                  value={rule.actionTagId ?? 'focus'}
                                  onChange={(e) =>
                                    updateRule(rule.id, (r) => ({
                                      ...r,
                                      actionTagId: e.target.value as DoctrineManualTagId,
                                    }))
                                  }
                                  className="w-full rounded border border-[#2d4875] bg-[#09111f] px-2 py-1 text-xs text-amber-200 focus:border-amber-400 focus:outline-none"
                                >
                                  {DOCTRINE_MANUAL_TAGS.map((t) => (
                                    <option key={t.id} value={t.id}>
                                      {t.label}
                                    </option>
                                  ))}
                                </select>
                              </div>
                              <div>
                                <label className="block text-[10px] font-bold uppercase tracking-wider text-[#9fb8de] mb-0.5">
                                  Escopo
                                </label>
                                <select
                                  value={rule.actionTagScope ?? 'team'}
                                  onChange={(e) =>
                                    updateRule(rule.id, (r) => ({
                                      ...r,
                                      actionTagScope: e.target.value as DoctrineTagScope,
                                    }))
                                  }
                                  className="rounded border border-[#2d4875] bg-[#09111f] px-1.5 py-1 text-xs text-[#e6effd]"
                                >
                                  <option value="team">Time</option>
                                  <option value="private">Privada</option>
                                </select>
                              </div>
                              <label
                                title="Ao aplicar esta tag, remove a mesma tag de todas as outras unidades"
                                className="flex items-center gap-1 rounded border border-[#2d4875] bg-[#09111f] px-2 py-1 text-[10px] font-semibold text-[#cbd5e1] cursor-pointer h-[26px]"
                              >
                                <input
                                  type="checkbox"
                                  checked={Boolean(rule.actionTagExclusive)}
                                  onChange={(e) =>
                                    updateRule(rule.id, (r) => ({
                                      ...r,
                                      actionTagExclusive: e.target.checked || undefined,
                                    }))
                                  }
                                  className="h-3 w-3 accent-amber-400 cursor-pointer"
                                />
                                Exclusiva
                              </label>
                            </div>
                          )}

                          {/* Seletor de Aliado Específico (com opção Automático) quando a regra mira aliados */}
                          {ruleTargetsAlly && (
                            <div className="flex-1 min-w-[155px]">
                              <label className="block text-[10px] font-bold uppercase tracking-wider text-emerald-300 mb-0.5">
                                Aliado
                              </label>
                              <select
                                value={rule.targetAllyDraftId ?? ''}
                                onChange={(e) =>
                                  updateRule(rule.id, (r) => ({
                                    ...r,
                                    targetAllyDraftId: e.target.value || undefined,
                                  }))
                                }
                                className="w-full rounded border border-emerald-500/45 bg-[#09111f] px-2 py-1 text-xs text-emerald-100 focus:border-emerald-400 focus:outline-none"
                              >
                                <option value="">Automático</option>
                                {allowSelfInAllyPicker && (
                                  <option value="self">Si mesmo ({activeHero.label})</option>
                                )}
                                {otherAllies.map((ally) => (
                                  <option key={ally.draftId} value={ally.draftId}>
                                    {ally.label}
                                  </option>
                                ))}
                              </select>
                            </div>
                          )}

                          {/* SELETOR DE ALVO (Inimigos ou Critério Automático de Aliado) */}
                          {!hideTargetSelectors && (!ruleTargetsAlly || !rule.targetAllyDraftId) && (
                            <div className="flex-1 min-w-[160px]">
                              <label className="block text-[10px] font-bold uppercase tracking-wider text-emerald-300 mb-0.5">
                                {ruleTargetsAlly ? 'Critério Automático' : 'Seletor de Alvo'}
                              </label>
                              <select
                                value={rule.targetPriority}
                                onChange={(e) =>
                                  updateRule(rule.id, (r) => ({
                                    ...r,
                                    targetPriority: e.target.value as DoctrineTargetPriority,
                                  }))
                                }
                                className="w-full rounded border border-[#2d4875] bg-[#09111f] px-2 py-1 text-xs text-[#f4f7ff] focus:border-emerald-400 focus:outline-none"
                              >
                                {!targetOptions.some((t) => t.id === rule.targetPriority) && (
                                  <option value={rule.targetPriority}>{rule.targetPriority}</option>
                                )}
                                {targetOptions.map((t) => (
                                  <option key={t.id} value={t.id}>
                                    {t.label}
                                  </option>
                                ))}
                              </select>
                            </div>
                          )}
                        </div>
                      </div>

                      {ruleIssue && (
                        <div
                          className={`mt-2 flex items-center gap-1.5 rounded px-2 py-1 text-[10px] font-semibold ${
                            ruleIssue.severity === 'error'
                              ? 'bg-rose-950/60 text-rose-200 border border-rose-500/40'
                              : 'bg-amber-950/50 text-amber-200 border border-amber-500/40'
                          }`}
                        >
                          <AlertTriangle className="h-3 w-3 shrink-0" />
                          <span>{ruleIssue.message}</span>
                        </div>
                      )}
                    </div>
                  );
                })
              )}
            </div>
          </section>

          {/* ÁREA 4: Painel de Diagnóstico (Regras Mortas + Custo PM/Sala + Simulação 500×) */}
          <aside className="lg:col-span-3 border-t lg:border-t-0 lg:border-l border-[#243b63] bg-[#0e1729] overflow-y-auto tactical-scroll p-3.5 space-y-4">
            <div className="text-[10px] font-bold uppercase tracking-wider text-[#f4cc6c]">
              4. Painel de Diagnóstico
            </div>

            {/* 4.1 Detector de Regras Mortas */}
            <div className="rounded-lg border border-[#243b63] bg-[#111d34] p-3 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="flex items-center gap-1.5 text-xs font-bold text-[#f1f5f9]">
                  <ShieldCheck className="h-3.5 w-3.5 text-sky-300" />
                  Detector de Regras Mortas
                </span>
                <span className="font-mono text-[10px] tabular-nums">
                  {errorCount > 0 ? (
                    <span className="text-rose-300 font-bold">{errorCount} erro(s)</span>
                  ) : warnCount > 0 ? (
                    <span className="text-amber-300 font-bold">{warnCount} aviso(s)</span>
                  ) : (
                    <span className="text-emerald-300 font-bold">OK</span>
                  )}
                </span>
              </div>

              {diagnostics.issues.length === 0 ? (
                <div className="flex items-center gap-2 rounded border border-emerald-500/35 bg-emerald-950/35 px-2.5 py-2 text-[11px] text-emerald-200">
                  <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-400" />
                  <span>Nenhuma regra morta, sombreada ou habilidade ausente detectada.</span>
                </div>
              ) : (
                <div className="space-y-1.5 max-h-52 overflow-y-auto tactical-scroll pr-1">
                  {diagnostics.issues.map((iss, i) => (
                    <button
                      key={i}
                      type="button"
                      onClick={() => {
                        if (typeof iss.stanceIndex === 'number') {
                          setActiveStanceIdx(iss.stanceIndex);
                        } else {
                          setShowTransitions(true);
                        }
                      }}
                      className={`w-full rounded border px-2 py-1.5 text-left text-[11px] leading-snug transition cursor-pointer ${
                        iss.severity === 'error'
                          ? 'border-rose-500/45 bg-rose-950/40 text-rose-200 hover:bg-rose-950/65'
                          : 'border-amber-500/40 bg-amber-950/35 text-amber-200 hover:bg-amber-950/55'
                      }`}
                    >
                      {iss.message}
                    </button>
                  ))}
                </div>
              )}
            </div>

            {/* 4.2 Custo Estimado de PM por Sala */}
            <div className="rounded-lg border border-[#243b63] bg-[#111d34] p-3 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <span className="flex items-center gap-1.5 text-xs font-bold text-[#f1f5f9]">
                  <Gauge className="h-3.5 w-3.5 text-[#a5b4fc]" />
                  Custo Estimado de PM / Sala
                </span>
              </div>

              <div className="grid grid-cols-2 gap-1.5 font-mono text-[10px] tabular-nums">
                <div className="rounded border border-[#243b63] bg-[#0c1527] px-2 py-1.5">
                  <div className="text-[#7f9bc7]">Reserva Máx.</div>
                  <div className="text-xs font-bold text-[#a5b4fc]">{diagnostics.maxPm} PM</div>
                </div>
                <div className="rounded border border-[#243b63] bg-[#0c1527] px-2 py-1.5">
                  <div className="text-[#7f9bc7]">Recup. Sala (60%)</div>
                  <div className="text-xs font-bold text-emerald-300">
                    +{diagnostics.betweenRoomRecoveryPm} PM
                  </div>
                </div>
              </div>

              <div className="space-y-1.5">
                {diagnostics.pmEstimates.map((est) => {
                  const tone =
                    est.status === 'deficit'
                      ? 'border-rose-500/45 text-rose-300 bg-rose-950/30'
                      : est.status === 'tight'
                        ? 'border-amber-500/45 text-amber-300 bg-amber-950/30'
                        : 'border-emerald-500/35 text-emerald-300 bg-emerald-950/25';
                  const statusLabel =
                    est.status === 'deficit'
                      ? 'Déficit'
                      : est.status === 'tight'
                        ? 'Ajustado'
                        : 'Confortável';

                  return (
                    <button
                      key={est.stanceIndex}
                      type="button"
                      onClick={() => setActiveStanceIdx(est.stanceIndex)}
                      className={`w-full rounded border px-2.5 py-1.5 text-left transition cursor-pointer ${
                        est.stanceIndex === activeStanceIdx
                          ? 'border-[#f4cc6c]/70 bg-[#18294a]'
                          : 'border-[#22375c] bg-[#0c1527] hover:border-[#3c5e94]'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2 text-[11px]">
                        <span className="font-semibold text-[#e6effd] truncate">
                          {est.stanceIndex + 1}. {est.stanceName}
                        </span>
                        <span className={`rounded border px-1.5 py-0.2 font-mono text-[9px] font-bold ${tone}`}>
                          {statusLabel}
                        </span>
                      </div>
                      <div className="mt-0.5 flex items-center justify-between font-mono text-[10px] tabular-nums text-[#8fa9d1]">
                        <span>Est. ~{est.estimatedRoomPmCost} PM</span>
                        <span>
                          Piso {est.pmFloorPct}% ({est.pmFloorValue} PM)
                        </span>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* 4.3 Simulação do Último Combate (500× — Seção 1.8 & 8) */}
            <div className="rounded-lg border border-[#243b63] bg-[#111d34] p-3 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <span className="flex items-center gap-1.5 text-xs font-bold text-[#f1f5f9]">
                  <FlaskConical className="h-3.5 w-3.5 text-[#f4cc6c]" />
                  Simulação do Último Combate
                </span>
                <span className="rounded border border-[#f4cc6c]/45 bg-[#2a2414] px-1.5 py-0.5 font-mono text-[9px] font-bold text-[#f4cc6c]">
                  20 Hz
                </span>
              </div>
              <div className="text-[10px] text-[#8fa9d1] leading-snug truncate" title={resolvedSimScenario.sourceLabel}>
                {resolvedSimScenario.sourceLabel}
              </div>
              <div className="flex items-center gap-1.5">
                {simRunning ? (
                  <button
                    type="button"
                    onClick={handleCancelSim}
                    className="flex flex-1 items-center justify-center gap-1.5 rounded border border-rose-500/60 bg-rose-950/60 px-2.5 py-1.5 text-[11px] font-bold text-rose-200 hover:bg-rose-900/70 transition cursor-pointer"
                  >
                    <Square className="h-3 w-3 fill-current" />
                    Parar ({simProgress.done}/{simProgress.total})
                  </button>
                ) : (
                  <>
                    <button
                      type="button"
                      onClick={() => handleRunLastCombatSim(500)}
                      className="flex flex-1 items-center justify-center gap-1.5 rounded bg-[#f4cc6c] px-2.5 py-1.5 text-[11px] font-bold text-[#0c1424] hover:bg-[#fae09e] transition cursor-pointer"
                    >
                      <Play className="h-3 w-3 fill-current" />
                      Rodar 500×
                    </button>
                    <button
                      type="button"
                      onClick={() => handleRunLastCombatSim(50)}
                      className="rounded border border-[#345385] bg-[#162745] px-2.5 py-1.5 text-[11px] font-semibold text-[#cfe1fa] hover:bg-[#1e345c] transition cursor-pointer"
                    >
                      50×
                    </button>
                  </>
                )}
              </div>

              {simRunning && simProgress.total > 0 && (
                <div className="space-y-1">
                  <div className="h-1.5 w-full overflow-hidden rounded-full bg-[#0b1322]">
                    <div
                      className="h-full bg-[#f4cc6c] transition-all duration-100"
                      style={{
                        width: `${Math.round((simProgress.done / simProgress.total) * 100)}%`,
                      }}
                    />
                  </div>
                  <div className="text-right font-mono text-[10px] tabular-nums text-[#8fa9d1]">
                    {simProgress.done} / {simProgress.total} combates
                  </div>
                </div>
              )}

              {simReport && !simRunning && (() => {
                const heroTopRules =
                  simReport.topRulesByHero[activeHero.draftId]?.rules ?? [];
                const rulesToDisplay =
                  heroTopRules.length > 0 ? heroTopRules : simReport.topRules;
                const rulesHeading =
                  heroTopRules.length > 0
                    ? `Top 3 regras · ${activeHero.label}`
                    : 'Top 3 regras · Esquadrão';
                return (
                  <div className="space-y-2 border-t border-[#243b63] pt-2">
                    <div className="space-y-1">
                      <div className="flex items-center justify-between text-[11px] font-bold">
                        <span className="text-emerald-300 tabular-nums">
                          Vitória {simReport.winRatePct.toFixed(1)}%
                        </span>
                        <span className="font-mono text-[10px] tabular-nums text-[#8fa9d1]">
                          {simReport.wins}V / {simReport.losses}D
                          {simReport.timeouts > 0 ? ` / ${simReport.timeouts}T` : ''}
                        </span>
                      </div>
                      <div className="flex h-2 w-full overflow-hidden rounded-full bg-[#0b1322]">
                        <div
                          className="h-full bg-emerald-400"
                          style={{ width: `${simReport.winRatePct}%` }}
                        />
                        <div
                          className="h-full bg-rose-500"
                          style={{ width: `${simReport.lossRatePct}%` }}
                        />
                        <div
                          className="h-full bg-amber-400"
                          style={{ width: `${simReport.timeoutRatePct}%` }}
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-2 gap-1.5 text-[10px] font-mono tabular-nums">
                      <div className="rounded border border-[#223659] bg-[#0e1729] px-2 py-1">
                        <div className="text-[9px] text-[#8fa9d1]">Baixas médias</div>
                        <div className="font-bold text-[#f1f5f9]">
                          {simReport.avgDeaths.toFixed(2)}
                        </div>
                      </div>
                      <div className="rounded border border-[#223659] bg-[#0e1729] px-2 py-1">
                        <div className="text-[9px] text-[#8fa9d1]">Duração ± σ</div>
                        <div className="font-bold text-[#f1f5f9]">
                          {simReport.avgDurationSec.toFixed(1)}s ±{simReport.durationStdDevSec.toFixed(1)}
                        </div>
                      </div>
                      <div className="rounded border border-[#223659] bg-[#0e1729] px-2 py-1">
                        <div className="text-[9px] text-[#8fa9d1]">PM restante</div>
                        <div className="font-bold text-sky-300">
                          {simReport.avgRemainingPmPct.toFixed(0)}%
                        </div>
                      </div>
                      <div className="rounded border border-[#223659] bg-[#0e1729] px-2 py-1">
                        <div className="text-[9px] text-[#8fa9d1]">Transições/luta</div>
                        <div className="font-bold text-[#f4cc6c]">
                          {simReport.avgStanceTransitions.toFixed(1)}
                        </div>
                      </div>
                    </div>

                    {rulesToDisplay.length > 0 && (
                      <div className="space-y-1">
                        <div className="text-[10px] font-bold text-[#cbd5e1]">
                          {rulesHeading}
                        </div>
                        <ul className="space-y-1">
                          {rulesToDisplay.map((r, idx) => (
                            <li
                              key={`${r.stanceName}-${r.ruleIndex}-${idx}`}
                              className="rounded border border-[#223659] bg-[#0e1729] px-2 py-1 text-[10px]"
                            >
                              <div className="flex items-center justify-between gap-1 font-mono text-[9px] text-[#f4cc6c]">
                                <span className="truncate">
                                  #{idx + 1} · {r.stanceName} R{r.ruleIndex}
                                </span>
                                <span className="tabular-nums shrink-0 text-[#cbd5e1]">
                                  {r.avgPerBattle.toFixed(1)}×/luta
                                </span>
                              </div>
                              <div className="truncate text-[#9fb8de]" title={r.label}>
                                {r.label}
                              </div>
                            </li>
                          ))}
                        </ul>
                      </div>
                    )}

                    <div className="text-right font-mono text-[9px] tabular-nums text-[#6d85ad]">
                      {simReport.iterations} combates em {(simReport.elapsedWallMs / 1000).toFixed(2)}s
                    </div>
                  </div>
                );
              })()}
            </div>
          </aside>
        </div>

        {/* Footer */}
        <footer className="flex flex-wrap items-center justify-between gap-3 border-t border-[#243b63] bg-[#13223c] px-5 py-3">
          <span className="text-[11px] text-[#9fb8de]">
            Doutrina congelada durante o combate · Edite entre salas e nos acampamentos (Decisão 4).
          </span>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-[#304d7c] bg-[#162745] px-4 py-2 text-xs font-semibold text-[#cbd5e1] hover:bg-[#1e345c] transition cursor-pointer"
            >
              Cancelar
            </button>
            <button
              type="button"
              onClick={handleApplyAll}
              className="flex items-center gap-1.5 rounded-lg bg-[#f4cc6c] px-5 py-2 text-xs font-bold text-[#0c1424] hover:bg-[#fae09e] transition cursor-pointer"
            >
              <Check className="h-4 w-4" />
              Aplicar Doutrina
            </button>
          </div>
        </footer>
      </div>
    </div>
  );
};
