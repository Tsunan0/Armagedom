import React, { useEffect, useState } from 'react';
import {
  Backpack,
  BookOpen,
  CheckCircle2,
  Coins,
  Crown,
  FlaskConical,
  Flame,
  Gem,
  Hammer,
  Heart,
  Layers,
  Lock,
  Settings2,
  Shield,
  ShoppingBag,
  Skull,
  Sparkles,
  Swords,
  Trash2,
  Users,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { computeDerivedUnitStats } from '../game/classes';
import { ELEMENT_META, WEATHER_META } from '../game/elements';
import {
  AMULETS,
  ARMORS,
  canProfessionUseMainHand,
  canProfessionUseOffHand,
  checkHeroMeetsItemRequirements,
  formatEquipmentRequirements,
  HELMETS,
  MAIN_HAND_WEAPONS,
  OFF_HAND_ITEMS,
  RARITY_BORDER_CLASSES,
  RARITY_TEXT_CLASSES,
  RINGS,
} from '../game/equipment';
import {
  canImbueElementOnItem,
  findEquippedHeroForInstance,
  formatItemInstanceLabel,
  formatRefinedName,
  getRarityBonusSummary,
  getRefineBonusSummary,
  getRefineCost,
  getRefineMaterialForItem,
  getRefineSuccessChance,
  getTowerRefineCap,
  MAX_REFINE_LEVEL,
} from '../game/itemInstances';
import { ARENA_DENSITY_META } from '../game/mapGenerator';
import { PROFESSION_DEFINITIONS, resolveProfessionId } from '../game/professions';
import { getMerchantEconomyPctFromSquad, RESPEC_GOLD_COST } from '../game/skillTree';
import {
  getTowerEffectiveMarketPrice,
  getTowerEffectiveSellValue,
  getTowerHealerPrices,
  TOWER_MAX_COMBAT_PARTY,
} from '../game/towerManager';
import {
  EquipmentSetSynergyList,
  getItemSetDef,
  getOfferOrRewardSetDef,
} from './EquipmentSetPanel';
import {
  ArenaBiome,
  ArmorId,
  AttributeKey,
  ElementType,
  EquipmentSlotKey,
  MainHandId,
  OffHandId,
  TowerRecord,
  TowerState,
} from '../game/types';
import { AptitudeIcon } from './SetupOverlay';
import { SkillTreePanel } from './SkillTreePanel';

const BIOME_LABELS: Record<ArenaBiome, { name: string; accent: string }> = {
  default: { name: 'Salão de Pedra', accent: 'text-amber-300' },
  forest: { name: 'Floresta Suspensa', accent: 'text-emerald-300' },
  cavern: { name: 'Cripta Subterrânea', accent: 'text-violet-300' },
  snow: { name: 'Pináculo Gelado', accent: 'text-cyan-300' },
  volcanic: { name: 'Forja Vulcânica', accent: 'text-orange-300' },
};

const IMBUE_ELEMENTS: ElementType[] = ['Fogo', 'Água', 'Vento', 'Terra', 'Sagrado', 'Sombrio', 'Neutro'];

const TOWER_SLOT_LABELS: Record<EquipmentSlotKey, string> = {
  mainHand: 'Mão Principal',
  offHand: 'Mão Secundária',
  armor: 'Armadura',
  helmet: 'Capacete',
  ring: 'Anel',
  amulet: 'Amuleto',
};

interface TowerHubScreenProps {
  tower: TowerState;
  record: TowerRecord;
  muted: boolean;
  onToggleDeploy: (draftId: string) => void;
  onInvestSkill: (draftId: string, skillId: string) => void;
  onInvestAttribute: (draftId: string, attr: AttributeKey) => void;
  onRespecHero: (draftId: string) => void;
  onUseSkillManual: (draftId: string) => void;
  onEquipItem: (
    draftId: string,
    slot: EquipmentSlotKey,
    targetUidOrNone: number | 'none' | 'unarmed_fists',
  ) => void;
  onUsePotion: (draftId: string) => void;
  onBuyMarketOffer: (offerId: string) => void;
  onSellItem: (uid: number) => void;
  onImbueItem: (uid: number, element: ElementType) => void;
  onRefineItem: (uid: number) => void;
  onHealAtPause: (mode: 'single' | 'all', draftId?: string) => void;
  onFinishPause: () => void;
  onEnterNextFloor: () => void;
  onToggleMute: () => void;
  onBackToMenu: () => void;
  onAbandonTower: () => void;
}

export const TowerHubScreen: React.FC<TowerHubScreenProps> = ({
  tower,
  record,
  muted,
  onToggleDeploy,
  onInvestSkill,
  onInvestAttribute,
  onRespecHero,
  onUseSkillManual,
  onEquipItem,
  onUsePotion,
  onBuyMarketOffer,
  onSellItem,
  onImbueItem,
  onRefineItem,
  onHealAtPause,
  onFinishPause,
  onEnterNextFloor,
  onToggleMute,
  onBackToMenu,
  onAbandonTower,
}) => {
  const [tab, setTab] = useState<'floor' | 'skills' | 'gear' | 'pause' | 'memorial'>(
    tower.pauseActive && tower.floor > 1 ? 'pause' : 'floor',
  );
  const [selectedHeroId, setSelectedHeroId] = useState<string>(
    tower.roster[0]?.draftId ?? '',
  );
  const [selectedImbueElem, setSelectedImbueElem] = useState<ElementType>('Fogo');

  useEffect(() => {
    if (!tower.roster.some((h) => h.draftId === selectedHeroId) && tower.roster[0]) {
      setSelectedHeroId(tower.roster[0].draftId);
    }
  }, [tower.roster, selectedHeroId]);

  const selectedHero =
    tower.roster.find((h) => h.draftId === selectedHeroId) ?? tower.roster[0];

  const totalUnspentSkillPoints = tower.roster.reduce(
    (sum, h) => sum + (h.skillPoints ?? 0),
    0,
  );
  const economyPct = getMerchantEconomyPctFromSquad(tower.roster);
  const respecCost = getTowerEffectiveMarketPrice(tower, RESPEC_GOLD_COST);
  const healerPrices = getTowerHealerPrices(tower);

  const spec = tower.currentFloorSpec;
  const biomeMeta = BIOME_LABELS[spec.biome];
  const nextPauseAfterFloor = Math.ceil(tower.floor / 3) * 3;
  const nextBossFloor = Math.ceil(tower.floor / 5) * 5;

  const allInstances = tower.itemInstances ?? [];
  const unequippedInstances = allInstances.filter(
    (inst) => !findEquippedHeroForInstance(tower.roster, inst),
  );
  const refinableInstances = allInstances.filter(
    (inst) => getRefineMaterialForItem(inst.slot, inst.itemId) !== null,
  );
  const towerRefineCap = getTowerRefineCap(tower.floor);
  const imbueableInstances = allInstances.filter((inst) =>
    canImbueElementOnItem(inst.slot, inst.itemId),
  );

  const anyWounded = tower.roster.some(
    (h) => h.startingHp !== undefined || h.startingPm !== undefined,
  );

  return (
    <div className="pointer-events-auto fixed inset-0 z-20 flex flex-col bg-[#0d0a09] text-[#f4efe6] overflow-hidden">
      {/* Top Bar */}
      <header className="flex flex-wrap items-center justify-between gap-3 border-b border-[#34261a] bg-[#161210] px-4 sm:px-6 py-3 shrink-0">
        <div className="flex items-center gap-3">
          <div className="flex h-9 w-9 items-center justify-center rounded-lg border border-indigo-400/50 bg-indigo-500/15 text-indigo-300 shrink-0">
            <Layers className="w-5 h-5" />
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="font-display text-base sm:text-lg font-bold tracking-wide text-[#f7f1e3]">
                TORRE INFINITA · ANDAR {tower.floor}
              </h1>
              {spec.isBossFloor && (
                <span className="text-[11px] font-bold text-amber-300 flex items-center gap-1">
                  <Crown className="w-3.5 h-3.5" />
                  Andar de Chefe
                </span>
              )}
              {record.highestFloorCleared > 0 && (
                <span className="text-[11px] font-mono text-indigo-300 tabular-nums">
                  · Recorde: Andar {record.highestFloorCleared}
                </span>
              )}
            </div>
            <p className="text-[11px] text-[#a79c8e]">
              Morte Permanente · PV Persistente · Posições Aleatórias · {tower.roster.length} vivo(s) / {tower.fallenHeroes.length} caído(s)
            </p>
          </div>
        </div>

        {/* Resources + Nav Controls */}
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex flex-wrap items-center gap-3 rounded-lg border border-[#3a2b1d] bg-[#100d0b] px-3 py-1.5 text-xs font-mono tabular-nums">
            <span className="flex items-center gap-1 font-bold text-amber-300" title="Ouro da Torre">
              <Coins className="w-3.5 h-3.5" />
              {tower.gold}
            </span>
            <span className="flex items-center gap-1 font-bold text-orange-300" title="Oridecon (Aprimora Armas)">
              <Gem className="w-3.5 h-3.5 text-orange-400" />
              Ori: {tower.oridecon ?? 0}
            </span>
            <span className="flex items-center gap-1 font-bold text-cyan-300" title="Elunium (Aprimora Armaduras e Escudos)">
              <Gem className="w-3.5 h-3.5 text-cyan-400" />
              Elu: {tower.elunium ?? 0}
            </span>
            <span className="flex items-center gap-1 font-bold text-emerald-300" title="Poções de Cura (+36 PV)">
              <FlaskConical className="w-3.5 h-3.5" />
              {tower.potions}
            </span>
            <span className="text-teal-300 font-semibold" title="Antídotos Purificadores">
              Ant: {tower.antidotes}
            </span>
            {tower.skillManuals > 0 && (
              <span className="text-indigo-300 font-bold flex items-center gap-1" title="Manuais de Técnica (+1 pt hab)">
                <BookOpen className="w-3.5 h-3.5" />
                {tower.skillManuals}
              </span>
            )}
          </div>

          <button
            onClick={onToggleMute}
            title={muted ? 'Ativar Som' : 'Silenciar Som'}
            className="rounded-lg border border-[#4a3723] bg-[#1e1813] p-2 text-[#e7ded0] hover:bg-[#2a211a] transition cursor-pointer shrink-0"
          >
            {muted ? <VolumeX className="w-4 h-4 text-rose-400" /> : <Volume2 className="w-4 h-4 text-emerald-400" />}
          </button>

          <button
            onClick={onBackToMenu}
            className="flex items-center gap-1.5 rounded-lg border border-[#4a3723] bg-[#1e1813] px-3 py-1.5 text-xs font-semibold text-[#e7ded0] hover:bg-[#2a211a] transition cursor-pointer whitespace-nowrap shrink-0"
          >
            <Settings2 className="w-3.5 h-3.5" />
            Menu
          </button>

          <button
            onClick={onAbandonTower}
            title="Encerrar e descartar esta escalada"
            className="flex items-center gap-1 rounded-lg border border-rose-500/40 bg-rose-950/30 px-2.5 py-1.5 text-xs font-semibold text-rose-300 hover:bg-rose-900/40 transition cursor-pointer whitespace-nowrap shrink-0"
          >
            <Trash2 className="w-3.5 h-3.5" />
            Abandonar
          </button>
        </div>
      </header>

      {/* Tab Bar */}
      <nav className="flex flex-wrap items-center justify-between gap-2 border-b border-[#2e2217] bg-[#120e0c] px-4 sm:px-6 py-2 shrink-0">
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            onClick={() => setTab('floor')}
            className={`flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-bold transition cursor-pointer whitespace-nowrap shrink-0 ${
              tab === 'floor'
                ? 'border-indigo-400 bg-indigo-500 text-[#0e0c18]'
                : 'border-[#3a2b1d] bg-[#1a1511] text-[#d6cbb8] hover:border-indigo-400/60'
            }`}
          >
            <Swords className="w-3.5 h-3.5" />
            Próximo Andar ({tower.floor})
          </button>

          <button
            onClick={() => setTab('skills')}
            className={`flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-bold transition cursor-pointer whitespace-nowrap shrink-0 ${
              tab === 'skills'
                ? 'border-amber-500 bg-amber-600 text-[#140e09]'
                : totalUnspentSkillPoints > 0
                  ? 'border-amber-500/70 bg-amber-950/30 text-amber-200 hover:border-amber-400'
                  : 'border-[#3a2b1d] bg-[#1a1511] text-[#d6cbb8] hover:border-amber-500/60'
            }`}
          >
            <Sparkles className="w-3.5 h-3.5" />
            Habilidades
            {totalUnspentSkillPoints > 0 && (
              <span className="font-mono tabular-nums">({totalUnspentSkillPoints} pt)</span>
            )}
          </button>

          <button
            onClick={() => setTab('gear')}
            className={`flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-bold transition cursor-pointer whitespace-nowrap shrink-0 ${
              tab === 'gear'
                ? 'border-amber-500 bg-amber-600 text-[#140e09]'
                : 'border-[#3a2b1d] bg-[#1a1511] text-[#d6cbb8] hover:border-amber-500/60'
            }`}
          >
            <Backpack className="w-3.5 h-3.5" />
            Equipamentos
          </button>

          <button
            onClick={() => setTab('pause')}
            className={`flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-bold transition cursor-pointer whitespace-nowrap shrink-0 ${
              tab === 'pause'
                ? 'border-emerald-400 bg-emerald-500 text-[#0c140e]'
                : tower.pauseActive
                  ? 'border-emerald-500/70 bg-emerald-950/35 text-emerald-200 hover:border-emerald-400'
                  : 'border-[#322519] bg-[#16110e] text-[#8b7d69] hover:text-[#b7ab98]'
            }`}
          >
            {tower.pauseActive ? (
              <ShoppingBag className="w-3.5 h-3.5" />
            ) : (
              <Lock className="w-3.5 h-3.5" />
            )}
            Pausa: Mercador &amp; Ferreiro
            {tower.pauseActive && <span className="text-[10px] font-bold">· ABERTA</span>}
          </button>

          <button
            onClick={() => setTab('memorial')}
            className={`flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-bold transition cursor-pointer whitespace-nowrap shrink-0 ${
              tab === 'memorial'
                ? 'border-rose-400 bg-rose-500 text-[#180a0c]'
                : 'border-[#3a2b1d] bg-[#1a1511] text-[#d6cbb8] hover:border-rose-400/60'
            }`}
          >
            <Skull className="w-3.5 h-3.5" />
            Memorial ({tower.fallenHeroes.length})
          </button>
        </div>

        <button
          onClick={onEnterNextFloor}
          disabled={tower.deployedIds.length === 0}
          className="flex items-center gap-2 rounded-lg bg-indigo-500 px-4 py-1.5 text-xs font-bold text-[#0e0c18] shadow hover:bg-indigo-400 disabled:opacity-40 transition cursor-pointer whitespace-nowrap shrink-0"
        >
          <Swords className="w-3.5 h-3.5" />
          Entrar no Andar {tower.floor} ({tower.deployedIds.length}/{TOWER_MAX_COMBAT_PARTY})
        </button>
      </nav>

      {/* Main Content */}
      <main className="flex-1 overflow-y-auto tactical-scroll p-4 sm:p-6">
        <div className="mx-auto max-w-6xl space-y-5">
          {/* TAB 1: NEXT FLOOR & SQUAD DEPLOYMENT */}
          {tab === 'floor' && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
              {/* Floor Preview Card */}
              <div className="lg:col-span-5 space-y-4">
                <div
                  className={`rounded-xl border p-5 space-y-4 ${
                    spec.isBossFloor
                      ? 'border-amber-500/55 bg-[#1b150e]'
                      : 'border-indigo-500/40 bg-[#15131c]'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="text-[11px] font-bold uppercase tracking-wider text-indigo-300">
                        {spec.roomArchetype === 'boss' || spec.isBossFloor
                          ? 'Desafio de Guardião (A cada 5 Andares)'
                          : spec.roomArchetype === 'horde'
                            ? 'Sala Temática · Horda Numerosa'
                            : spec.roomArchetype === 'pack_leader'
                              ? 'Sala Temática · Matilha com Alfa'
                              : spec.roomArchetype === 'armored_vanguard'
                                ? 'Sala Temática · Vanguarda Blindada'
                                : spec.roomArchetype === 'elite'
                                  ? 'Sala Temática · Esquadrão de Elite'
                                  : 'Sala Procedural da Torre'}
                      </div>
                      <h2 className="font-display text-lg font-bold text-[#f7f1e3] mt-0.5">
                        {spec.title}
                      </h2>
                      <p className="text-xs text-[#b7ab98] mt-0.5">{spec.subtitle}</p>
                      {tower.floor === 1 && tower.highestFloorCleared === 0 && (
                        <p className="text-[11px] text-emerald-300 mt-1.5">
                          Companhia inicial sorteada! Todas as abas do Hub estão liberadas para preparar habilidades, equipamentos e compras antes do Andar 1.
                        </p>
                      )}
                    </div>
                    <span className="font-mono text-xs font-bold text-amber-300 tabular-nums shrink-0">
                      +{spec.rewardGold} Ouro
                    </span>
                  </div>

                  <div className="grid grid-cols-2 gap-2 text-xs">
                    <div className="rounded-lg border border-[#32283d] bg-[#100e16] p-2.5">
                      <div className="text-[10px] text-[#9b93ad]">Bioma 3D</div>
                      <div className={`font-bold ${biomeMeta.accent}`}>{biomeMeta.name}</div>
                    </div>
                    <div className="rounded-lg border border-[#32283d] bg-[#100e16] p-2.5">
                      <div className="text-[10px] text-[#9b93ad]">Clima</div>
                      <div className="font-bold text-[#f4efe6]">{WEATHER_META[spec.weather].name}</div>
                    </div>
                    <div className="rounded-lg border border-[#32283d] bg-[#100e16] p-2.5">
                      <div className="text-[10px] text-[#9b93ad]">Arena &amp; Terreno</div>
                      <div className="font-bold font-mono text-[#f4efe6] tabular-nums">
                        {spec.mapWidth ?? spec.mapSize}×{spec.mapHeight ?? spec.mapSize} · {ARENA_DENSITY_META[spec.density].name}
                      </div>
                    </div>
                    <div className="rounded-lg border border-[#32283d] bg-[#100e16] p-2.5">
                      <div className="text-[10px] text-[#9b93ad]">Posicionamento</div>
                      <div className="font-bold text-amber-300">Aleatório Obrigatório</div>
                    </div>
                  </div>

                  {/* Detected Enemies */}
                  <div className="space-y-1.5 border-t border-[#2d2538] pt-3">
                    <div className="text-[11px] font-bold uppercase tracking-wider text-rose-300">
                      Inimigos Detectados ({spec.enemies.length})
                    </div>
                    <div className="space-y-1">
                      {spec.enemies.map((e, idx) => (
                        <div
                          key={`${e.subclass}_${idx}`}
                          className="flex items-center justify-between rounded-md border border-[#332722] bg-[#161110] px-2.5 py-1.5 text-xs"
                        >
                          <span className={`font-semibold ${e.isBoss ? 'text-amber-300' : 'text-[#e7ded0]'}`}>
                            {e.label}
                          </span>
                          <span className="font-mono text-[10px] text-[#9f917c] tabular-nums">
                            PV ×{e.hpScale.toFixed(2)}
                            {e.rdBonus > 0 ? ` · +${e.rdBonus} RD` : ''}
                            {e.dcBonus > 0 ? ` · +${e.dcBonus} DC` : ''}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>

                  {/* Cadence Info */}
                  <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#2d2538] pt-3 text-[11px] text-[#a79cb8] font-mono tabular-nums">
                    <span>Próxima Pausa: após Andar {nextPauseAfterFloor}</span>
                    <span>Próximo Chefe: Andar {nextBossFloor}</span>
                  </div>

                  <button
                    onClick={onEnterNextFloor}
                    disabled={tower.deployedIds.length === 0}
                    className="w-full flex items-center justify-center gap-2 rounded-lg bg-indigo-500 px-5 py-3 text-sm font-bold text-[#0e0c18] shadow-lg hover:bg-indigo-400 disabled:opacity-40 transition cursor-pointer"
                  >
                    <Swords className="w-4 h-4" />
                    Iniciar Combate — Andar {tower.floor}
                  </button>
                </div>

                {tower.pauseActive && (
                  <div className="rounded-xl border border-emerald-500/45 bg-emerald-950/25 p-4 flex items-center justify-between gap-3">
                    <div className="text-xs">
                      <div className="font-bold text-emerald-300">
                        {tower.floor === 1 && tower.highestFloorCleared === 0
                          ? 'Preparação Inicial — Mercador & Ferreiro Abertos!'
                          : 'Pausa de Mercador, Ferreiro & Curandeiro Disponível!'}
                      </div>
                      <div className="text-[#c5dcd0] mt-0.5">
                        {tower.floor === 1 && tower.highestFloorCleared === 0
                          ? 'Aproveite para comprar suprimentos ou aprimorar/imbuir o equipamento da equipe sorteada antes do Andar 1.'
                          : 'Aproveite para curar feridos, comprar poções e forjar elementos antes de subir.'}
                      </div>
                    </div>
                    <button
                      onClick={() => setTab('pause')}
                      className="rounded-lg bg-emerald-500 px-3 py-2 text-xs font-bold text-[#0c140e] hover:bg-emerald-400 cursor-pointer whitespace-nowrap shrink-0"
                    >
                      Abrir Pausa
                    </button>
                  </div>
                )}
              </div>

              {/* Active Roster Selector (up to 6 deployed) */}
              <div className="lg:col-span-7 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h2 className="font-display text-sm font-bold uppercase tracking-wider text-amber-300 flex items-center gap-2">
                      <Users className="w-4 h-4" />
                      Companhia Viva ({tower.roster.length}) — Escalados: {tower.deployedIds.length}/{TOWER_MAX_COMBAT_PARTY}
                    </h2>
                    <p className="text-xs text-[#9f917c]">
                      Clique para escalar até 6 heróis no combate. A reserva também recebe 100% do XP do andar!
                    </p>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {tower.roster.map((hero) => {
                    const deployed = tower.deployedIds.includes(hero.draftId);
                    const profKey = resolveProfessionId(hero.profession);
                    const prof = PROFESSION_DEFINITIONS[profKey];
                    const derived = computeDerivedUnitStats(
                      profKey,
                      hero.race,
                      hero.loadout,
                      hero.humanBonusAttrs,
                      hero.baseAttributesOverride,
                      undefined,
                      hero.skills,
                      hero.allocatedAttributes,
                    );
                    const curHp = hero.startingHp ?? derived.maxHp;
                    const hpPct = Math.max(0, Math.min(100, Math.round((curHp / derived.maxHp) * 100)));
                    const curPm = hero.startingPm ?? derived.maxPm;
                    const pmPct = Math.max(
                      0,
                      Math.min(100, derived.maxPm > 0 ? Math.round((curPm / derived.maxPm) * 100) : 100),
                    );
                    const wounded = curHp < derived.maxHp;

                    return (
                      <div
                        key={hero.draftId}
                        className={`rounded-xl border p-3.5 transition space-y-2.5 ${
                          deployed
                            ? 'border-indigo-400/70 bg-[#181622]'
                            : 'border-[#34261a] bg-[#16110e]'
                        }`}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="flex items-center gap-2 min-w-0">
                            <span style={{ color: prof.colorHex }} className="shrink-0">
                              <AptitudeIcon aptitude={profKey} className="w-4 h-4" />
                            </span>
                            <div className="min-w-0">
                              <div className="text-sm font-bold text-[#f7f1e3] truncate">
                                {hero.label}
                              </div>
                              <div className="text-[11px] text-[#a79c8e]">
                                {prof.name} · Nv {hero.level} ·{' '}
                                {formatRefinedName(
                                  MAIN_HAND_WEAPONS[hero.loadout.mainHand].name,
                                  hero.loadout.mainHandRefine,
                                  hero.loadout.mainHandUid,
                                )}
                              </div>
                            </div>
                          </div>

                          <button
                            onClick={() => onToggleDeploy(hero.draftId)}
                            className={`rounded-md border px-2.5 py-1 text-[11px] font-bold transition cursor-pointer whitespace-nowrap shrink-0 ${
                              deployed
                                ? 'border-indigo-400 bg-indigo-500/20 text-indigo-200 hover:bg-indigo-500/30'
                                : 'border-[#4a3723] bg-[#211a14] text-[#d6cbb8] hover:border-indigo-400/60'
                            }`}
                          >
                            {deployed ? 'Escalado' : 'Reserva'}
                          </button>
                        </div>

                        {/* Persistent HP Bar */}
                        <div className="space-y-1">
                          <div className="flex items-center justify-between text-[11px] font-mono tabular-nums">
                            <span className={wounded ? 'text-amber-300 font-bold' : 'text-emerald-400 font-bold'}>
                              PV {curHp}/{derived.maxHp} ({hpPct}%)
                            </span>
                            <span className={curPm < derived.maxPm ? 'text-sky-300 font-bold' : 'text-sky-300'}>
                              PM {curPm}/{derived.maxPm} ({pmPct}%)
                            </span>
                          </div>
                          <div className="h-2 w-full rounded-full bg-[#0e0b0a] overflow-hidden border border-[#2d2217]">
                            <div
                              className={`h-full transition-all ${
                                hpPct <= 35
                                  ? 'bg-rose-500'
                                  : hpPct <= 70
                                    ? 'bg-amber-500'
                                    : 'bg-emerald-500'
                              }`}
                              style={{ width: `${hpPct}%` }}
                            />
                          </div>
                        </div>

                        {/* Quick Actions */}
                        <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5 text-[11px]">
                          <div className="flex items-center gap-2">
                            {(hero.skillPoints ?? 0) > 0 && (
                              <button
                                onClick={() => {
                                  setSelectedHeroId(hero.draftId);
                                  setTab('skills');
                                }}
                                className="font-bold text-amber-300 hover:text-amber-200 underline cursor-pointer"
                              >
                                +{hero.skillPoints} pt habilidade
                              </button>
                            )}
                            <span className="font-mono text-[#9f917c] tabular-nums">
                              RD {derived.physicalRd}/{derived.magicRd} · ESQ +{derived.baseFlee}
                            </span>
                          </div>

                          {wounded && (
                            <button
                              onClick={() => onUsePotion(hero.draftId)}
                              disabled={tower.potions <= 0}
                              className="flex items-center gap-1 rounded border border-emerald-600/50 bg-emerald-950/35 px-2 py-0.5 text-[11px] font-bold text-emerald-300 hover:bg-emerald-900/45 disabled:opacity-35 cursor-pointer whitespace-nowrap shrink-0"
                            >
                              <FlaskConical className="w-3 h-3" />
                              Poção (+36 PV)
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          )}

          {/* TAB 2: SKILLS TREE */}
          {tab === 'skills' && selectedHero && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
              <div className="lg:col-span-3 space-y-2">
                <div className="text-xs font-bold uppercase tracking-wider text-amber-300">
                  Selecionar Herói ({tower.roster.length})
                </div>
                {tower.roster.map((h) => {
                  const active = h.draftId === selectedHero.draftId;
                  const prof = PROFESSION_DEFINITIONS[resolveProfessionId(h.profession)];
                  return (
                    <button
                      key={h.draftId}
                      onClick={() => setSelectedHeroId(h.draftId)}
                      className={`w-full rounded-lg border p-2.5 text-left transition cursor-pointer ${
                        active
                          ? 'border-amber-400 bg-amber-600/15 text-white'
                          : 'border-[#34261a] bg-[#16110e] text-[#d6cbb8] hover:border-[#5e4730]'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2 text-xs font-bold">
                        <span className="truncate">{h.label}</span>
                        <span className="font-mono text-[10px] text-amber-300 shrink-0 tabular-nums">
                          Nv {h.level}
                        </span>
                      </div>
                      <div className="mt-0.5 flex items-center justify-between text-[10px] text-[#9f917c]">
                        <span>{prof.name}</span>
                        {(h.skillPoints ?? 0) > 0 && (
                          <span className="font-bold text-amber-300">
                            {h.skillPoints} pt livre(s)
                          </span>
                        )}
                      </div>
                    </button>
                  );
                })}
              </div>

              <div className="lg:col-span-9">
                <SkillTreePanel
                  draft={selectedHero}
                  isRunMode={true}
                  respecCostGold={respecCost}
                  canAffordRespec={tower.gold >= respecCost}
                  availableManuals={tower.skillManuals}
                  onInvestSkill={(skillId) => onInvestSkill(selectedHero.draftId, skillId)}
                  onInvestAttribute={(attr) => onInvestAttribute(selectedHero.draftId, attr)}
                  onRespec={() => onRespecHero(selectedHero.draftId)}
                  onUseManual={() => onUseSkillManual(selectedHero.draftId)}
                />
              </div>
            </div>
          )}

          {/* TAB 3: EQUIPMENT */}
          {tab === 'gear' && selectedHero && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
              <div className="lg:col-span-3 space-y-2">
                <div className="text-xs font-bold uppercase tracking-wider text-amber-300">
                  Heróis Vivos ({tower.roster.length})
                </div>
                {tower.roster.map((h) => {
                  const active = h.draftId === selectedHero.draftId;
                  const prof = PROFESSION_DEFINITIONS[resolveProfessionId(h.profession)];
                  return (
                    <button
                      key={h.draftId}
                      onClick={() => setSelectedHeroId(h.draftId)}
                      className={`w-full rounded-lg border p-2.5 text-left transition cursor-pointer ${
                        active
                          ? 'border-amber-400 bg-amber-600/15 text-white'
                          : 'border-[#34261a] bg-[#16110e] text-[#d6cbb8] hover:border-[#5e4730]'
                      }`}
                    >
                      <div className="text-xs font-bold truncate">{h.label}</div>
                      <div className="text-[10px] text-[#9f917c] truncate">
                        {prof.name} ·{' '}
                        {formatRefinedName(
                          MAIN_HAND_WEAPONS[h.loadout.mainHand].name,
                          h.loadout.mainHandRefine,
                          h.loadout.mainHandUid,
                        )}
                      </div>
                    </button>
                  );
                })}
              </div>

              <div className="lg:col-span-9 rounded-xl border border-[#3a2b1d] bg-[#16110e] p-5 space-y-4">
                {(() => {
                  const profKey = resolveProfessionId(selectedHero.profession);
                  const profDef = PROFESSION_DEFINITIONS[profKey];
                  const compatMainInstances = allInstances.filter(
                    (inst) =>
                      inst.slot === 'mainHand' &&
                      canProfessionUseMainHand(profKey, inst.itemId as MainHandId),
                  );
                  const allowUnarmed = canProfessionUseMainHand(profKey, 'unarmed_fists');
                  const compatOffInstances = allInstances.filter(
                    (inst) =>
                      inst.slot === 'offHand' &&
                      canProfessionUseOffHand(
                        profKey,
                        selectedHero.loadout.mainHand,
                        inst.itemId as OffHandId,
                      ),
                  );
                  const armorInstances = allInstances.filter((inst) => inst.slot === 'armor');
                  const helmetInstances = allInstances.filter((inst) => inst.slot === 'helmet');
                  const ringInstances = allInstances.filter((inst) => inst.slot === 'ring');
                  const amuletInstances = allInstances.filter((inst) => inst.slot === 'amulet');

                  const ownerTag = (inst: (typeof allInstances)[number]) => {
                    const owner = findEquippedHeroForInstance(tower.roster, inst);
                    if (!owner) return 'No Baú';
                    if (owner.draftId === selectedHero.draftId) return 'Equipado';
                    return `Em uso: ${owner.label.split(',')[0]}`;
                  };

                  const reqTag = (slot: EquipmentSlotKey, itemId: string) => {
                    const check = checkHeroMeetsItemRequirements(selectedHero, slot, itemId);
                    const label = formatEquipmentRequirements(check.requirements);
                    if (!check.ok) return ` [BLOQ: ${check.reason}]`;
                    return label ? ` [${label}]` : '';
                  };

                  const derived = computeDerivedUnitStats(
                    profKey,
                    selectedHero.race,
                    selectedHero.loadout,
                    selectedHero.humanBonusAttrs,
                    selectedHero.baseAttributesOverride,
                    undefined,
                    selectedHero.skills,
                    selectedHero.allocatedAttributes,
                  );
                  const curHp = selectedHero.startingHp ?? derived.maxHp;
                  const curPm = selectedHero.startingPm ?? derived.maxPm;

                  return (
                    <>
                      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#2e2217] pb-3">
                        <div>
                          <h3 className="font-display text-base font-bold text-[#f7f1e3]">
                            {selectedHero.label} · {profDef.name} (Nv {selectedHero.level})
                          </h3>
                          <p className="text-xs text-sky-300/90">{profDef.weaponRuleSummary}</p>
                        </div>
                        <div className="flex items-center gap-3 text-xs font-mono tabular-nums">
                          <span className="text-emerald-400 font-bold">
                            PV {curHp}/{derived.maxHp}
                          </span>
                          <span className="text-sky-300 font-bold">
                            PM {curPm}/{derived.maxPm}
                          </span>
                          <span className="text-amber-300">
                            RD {derived.physicalRd}/{derived.magicRd}
                          </span>
                          <span className="text-cyan-300">ESQ +{derived.baseFlee}</span>
                          {curHp < derived.maxHp && (
                            <button
                              onClick={() => onUsePotion(selectedHero.draftId)}
                              disabled={tower.potions <= 0}
                              className="rounded border border-emerald-500/50 bg-emerald-950/40 px-2.5 py-1 text-[11px] font-bold text-emerald-300 hover:bg-emerald-900/40 disabled:opacity-40 cursor-pointer"
                            >
                              Usar Poção (+36 PV)
                            </button>
                          )}
                        </div>
                      </div>

                      <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
                        {/* Main Hand */}
                        <div className="rounded-lg border border-[#322519] bg-[#120e0b] p-3 space-y-2">
                          <label className="text-[11px] font-bold uppercase tracking-wider text-amber-300">
                            Mão Principal ({compatMainInstances.length + (allowUnarmed ? 1 : 0)} disponível)
                          </label>
                          <select
                            value={
                              selectedHero.loadout.mainHandUid !== undefined
                                ? String(selectedHero.loadout.mainHandUid)
                                : 'unarmed_fists'
                            }
                            onChange={(e) =>
                              onEquipItem(
                                selectedHero.draftId,
                                'mainHand',
                                e.target.value === 'unarmed_fists'
                                  ? 'unarmed_fists'
                                  : Number(e.target.value),
                              )
                            }
                            className="w-full rounded border border-[#4a3723] bg-[#0c0907] px-2.5 py-1.5 font-semibold text-white"
                          >
                            {allowUnarmed && (
                              <option value="unarmed_fists">
                                {MAIN_HAND_WEAPONS.unarmed_fists.name} (1M · Dano {MAIN_HAND_WEAPONS.unarmed_fists.damage})
                              </option>
                            )}
                            {compatMainInstances.map((inst) => {
                              const w = MAIN_HAND_WEAPONS[inst.itemId as MainHandId];
                              const bonus = inst.refineLevel * 2;
                              const setMark = getItemSetDef('mainHand', inst.itemId) ? ' · Conj.' : '';
                              const reqCheck = checkHeroMeetsItemRequirements(selectedHero, 'mainHand', inst.itemId);
                              return (
                                <option key={inst.uid} value={String(inst.uid)} disabled={!reqCheck.ok}>
                                  {formatItemInstanceLabel(inst, true)}{setMark} ({w.hands}M · Dano{' '}
                                  {w.isMagic ? w.damage : w.damage + bonus}
                                  {w.isMagic && bonus > 0 ? ` +${bonus} Mág` : ''}) · {ownerTag(inst)}{reqTag('mainHand', inst.itemId)}
                                </option>
                              );
                            })}
                          </select>
                          <p className="text-[11px] text-[#9f917c]">
                            {MAIN_HAND_WEAPONS[selectedHero.loadout.mainHand].effectText}
                            {(() => {
                              const s = getItemSetDef('mainHand', selectedHero.loadout.mainHand);
                              return s ? (
                                <span className="font-semibold text-emerald-300">
                                  {' '}· Conjunto: {s.name}
                                </span>
                              ) : null;
                            })()}
                            {(selectedHero.loadout.mainHandRarity ?? 'normal') !== 'normal' && (
                              <span
                                className={`font-semibold ${
                                  RARITY_TEXT_CLASSES[selectedHero.loadout.mainHandRarity ?? 'normal']
                                }`}
                              >
                                {' '}·{' '}
                                {getRarityBonusSummary(
                                  'mainHand',
                                  selectedHero.loadout.mainHand,
                                  selectedHero.loadout.mainHandRarity,
                                  selectedHero.loadout.mainHandRarePassive,
                                  selectedHero.loadout.mainHandEpicTrigger,
                                )}
                              </span>
                            )}
                            {(selectedHero.loadout.mainHandRefine ?? 0) > 0 && (
                              <span className="text-orange-300 font-semibold">
                                {' '}· Aprimoramento: {getRefineBonusSummary('mainHand', selectedHero.loadout.mainHand, selectedHero.loadout.mainHandRefine ?? 0)}
                              </span>
                            )}
                          </p>
                        </div>

                        {/* Off Hand */}
                        <div className="rounded-lg border border-[#322519] bg-[#120e0b] p-3 space-y-2">
                          <label className="text-[11px] font-bold uppercase tracking-wider text-amber-300">
                            Mão Secundária
                          </label>
                          <select
                            value={
                              selectedHero.loadout.offHandUid !== undefined
                                ? String(selectedHero.loadout.offHandUid)
                                : 'none'
                            }
                            disabled={
                              MAIN_HAND_WEAPONS[selectedHero.loadout.mainHand].hands === 2 ||
                              compatOffInstances.length === 0
                            }
                            onChange={(e) =>
                              onEquipItem(
                                selectedHero.draftId,
                                'offHand',
                                e.target.value === 'none' ? 'none' : Number(e.target.value),
                              )
                            }
                            className="w-full rounded border border-[#4a3723] bg-[#0c0907] px-2.5 py-1.5 font-semibold text-white disabled:opacity-45"
                          >
                            <option value="none">{OFF_HAND_ITEMS.none.name}</option>
                            {compatOffInstances.map((inst) => {
                              const reqCheck = checkHeroMeetsItemRequirements(selectedHero, 'offHand', inst.itemId);
                              return (
                                <option key={inst.uid} value={String(inst.uid)} disabled={!reqCheck.ok}>
                                  {formatItemInstanceLabel(inst)}
                                  {getItemSetDef('offHand', inst.itemId) ? ' · Conj.' : ''} · {ownerTag(inst)}{reqTag('offHand', inst.itemId)}
                                </option>
                              );
                            })}
                          </select>
                          <p className="text-[11px] text-[#9f917c]">
                            {OFF_HAND_ITEMS[selectedHero.loadout.offHand].effectText}
                            {(() => {
                              const s = getItemSetDef('offHand', selectedHero.loadout.offHand);
                              return s ? (
                                <span className="font-semibold text-emerald-300">
                                  {' '}· Conjunto: {s.name}
                                </span>
                              ) : null;
                            })()}
                            {(selectedHero.loadout.offHandRarity ?? 'normal') !== 'normal' && (
                              <span
                                className={`font-semibold ${
                                  RARITY_TEXT_CLASSES[selectedHero.loadout.offHandRarity ?? 'normal']
                                }`}
                              >
                                {' '}·{' '}
                                {getRarityBonusSummary(
                                  'offHand',
                                  selectedHero.loadout.offHand,
                                  selectedHero.loadout.offHandRarity,
                                  selectedHero.loadout.offHandRarePassive,
                                  selectedHero.loadout.offHandEpicTrigger,
                                )}
                              </span>
                            )}
                            {(selectedHero.loadout.offHandRefine ?? 0) > 0 && (
                              <span className="text-cyan-300 font-semibold">
                                {' '}· Aprimoramento: {getRefineBonusSummary('offHand', selectedHero.loadout.offHand, selectedHero.loadout.offHandRefine ?? 0)}
                              </span>
                            )}
                          </p>
                        </div>

                        {/* Armor */}
                        <div className="rounded-lg border border-[#322519] bg-[#120e0b] p-3 space-y-2">
                          <label className="text-[11px] font-bold uppercase tracking-wider text-sky-300">
                            Armadura
                          </label>
                          <select
                            value={
                              selectedHero.loadout.armorUid !== undefined
                                ? String(selectedHero.loadout.armorUid)
                                : ''
                            }
                            onChange={(e) =>
                              onEquipItem(selectedHero.draftId, 'armor', Number(e.target.value))
                            }
                            className="w-full rounded border border-[#4a3723] bg-[#0c0907] px-2.5 py-1.5 font-semibold text-white"
                          >
                            {armorInstances.map((inst) => {
                              const a = ARMORS[inst.itemId as ArmorId];
                              const rarBonus = inst.rarity === 'epic' ? 4 : inst.rarity === 'rare' ? 2 : 0;
                              const setMark = getItemSetDef('armor', inst.itemId) ? ' · Conj.' : '';
                              const reqCheck = checkHeroMeetsItemRequirements(selectedHero, 'armor', inst.itemId);
                              return (
                                <option key={inst.uid} value={String(inst.uid)} disabled={!reqCheck.ok}>
                                  {formatItemInstanceLabel(inst, true)}{setMark} (RD {a.physicalRd + inst.refineLevel + rarBonus}/{a.magicRd + inst.refineLevel + rarBonus}) · {ownerTag(inst)}{reqTag('armor', inst.itemId)}
                                </option>
                              );
                            })}
                          </select>
                          <p className="text-[11px] text-[#9f917c]">
                            {ARMORS[selectedHero.loadout.armor].effectText}
                            {(() => {
                              const s = getItemSetDef('armor', selectedHero.loadout.armor);
                              return s ? (
                                <span className="font-semibold text-emerald-300">
                                  {' '}· Conjunto: {s.name}
                                </span>
                              ) : null;
                            })()}
                            {(selectedHero.loadout.armorRarity ?? 'normal') !== 'normal' && (
                              <span
                                className={`font-semibold ${
                                  RARITY_TEXT_CLASSES[selectedHero.loadout.armorRarity ?? 'normal']
                                }`}
                              >
                                {' '}·{' '}
                                {getRarityBonusSummary(
                                  'armor',
                                  selectedHero.loadout.armor,
                                  selectedHero.loadout.armorRarity,
                                  selectedHero.loadout.armorRarePassive,
                                  selectedHero.loadout.armorEpicTrigger,
                                )}
                              </span>
                            )}
                            {(selectedHero.loadout.armorRefine ?? 0) > 0 && (
                              <span className="text-cyan-300 font-semibold">
                                {' '}· Aprimoramento: {getRefineBonusSummary('armor', selectedHero.loadout.armor, selectedHero.loadout.armorRefine ?? 0)}
                              </span>
                            )}
                          </p>
                        </div>

                        {/* Helmet */}
                        <div className="rounded-lg border border-[#322519] bg-[#120e0b] p-3 space-y-2">
                          <label className="text-[11px] font-bold uppercase tracking-wider text-cyan-300">
                            Capacete / Elmo ({helmetInstances.length})
                          </label>
                          <select
                            value={
                              selectedHero.loadout.helmetUid !== undefined
                                ? String(selectedHero.loadout.helmetUid)
                                : 'none'
                            }
                            disabled={helmetInstances.length === 0}
                            onChange={(e) =>
                              onEquipItem(
                                selectedHero.draftId,
                                'helmet',
                                e.target.value === 'none' ? 'none' : Number(e.target.value),
                              )
                            }
                            className="w-full rounded border border-[#4a3723] bg-[#0c0907] px-2.5 py-1.5 font-semibold text-white disabled:opacity-45"
                          >
                            <option value="none">{HELMETS.none.name}</option>
                            {helmetInstances.map((inst) => {
                              const reqCheck = checkHeroMeetsItemRequirements(selectedHero, 'helmet', inst.itemId);
                              return (
                                <option key={inst.uid} value={String(inst.uid)} disabled={!reqCheck.ok}>
                                  {formatItemInstanceLabel(inst, true)} · {ownerTag(inst)}{reqTag('helmet', inst.itemId)}
                                </option>
                              );
                            })}
                          </select>
                          <p className="text-[11px] text-[#9f917c]">
                            {HELMETS[selectedHero.loadout.helmet ?? 'none'].effectText}
                            {(selectedHero.loadout.helmetRefine ?? 0) > 0 && (
                              <span className="text-cyan-300 font-semibold">
                                {' '}· Aprimoramento: {getRefineBonusSummary('helmet', selectedHero.loadout.helmet ?? 'none', selectedHero.loadout.helmetRefine ?? 0)}
                              </span>
                            )}
                          </p>
                        </div>

                        {/* Ring */}
                        <div className="rounded-lg border border-[#322519] bg-[#120e0b] p-3 space-y-2">
                          <label className="text-[11px] font-bold uppercase tracking-wider text-emerald-300">
                            Anel
                          </label>
                          <select
                            value={
                              selectedHero.loadout.ringUid !== undefined
                                ? String(selectedHero.loadout.ringUid)
                                : 'none'
                            }
                            disabled={ringInstances.length === 0}
                            onChange={(e) =>
                              onEquipItem(
                                selectedHero.draftId,
                                'ring',
                                e.target.value === 'none' ? 'none' : Number(e.target.value),
                              )
                            }
                            className="w-full rounded border border-[#4a3723] bg-[#0c0907] px-2.5 py-1.5 font-semibold text-white disabled:opacity-45"
                          >
                            <option value="none">{RINGS.none.name}</option>
                            {ringInstances.map((inst) => (
                              <option key={inst.uid} value={String(inst.uid)}>
                                {formatItemInstanceLabel(inst)}
                                {getItemSetDef('ring', inst.itemId) ? ' · Conj.' : ''} · {ownerTag(inst)}
                              </option>
                            ))}
                          </select>
                          <p className="text-[11px] text-[#9f917c]">
                            {RINGS[selectedHero.loadout.ring].effectText}
                            {(() => {
                              const s = getItemSetDef('ring', selectedHero.loadout.ring);
                              return s ? (
                                <span className="font-semibold text-emerald-300">
                                  {' '}· Conjunto: {s.name}
                                </span>
                              ) : null;
                            })()}
                            {(selectedHero.loadout.ringRarity ?? 'normal') !== 'normal' && (
                              <span
                                className={`font-semibold ${
                                  RARITY_TEXT_CLASSES[selectedHero.loadout.ringRarity ?? 'normal']
                                }`}
                              >
                                {' '}·{' '}
                                {getRarityBonusSummary(
                                  'ring',
                                  selectedHero.loadout.ring,
                                  selectedHero.loadout.ringRarity,
                                  selectedHero.loadout.ringRarePassive,
                                  selectedHero.loadout.ringEpicTrigger,
                                )}
                              </span>
                            )}
                          </p>
                        </div>

                        {/* Amulet */}
                        <div className="rounded-lg border border-[#322519] bg-[#120e0b] p-3 space-y-2">
                          <label className="text-[11px] font-bold uppercase tracking-wider text-purple-300">
                            Amuleto / Colar
                          </label>
                          <select
                            value={
                              selectedHero.loadout.amuletUid !== undefined
                                ? String(selectedHero.loadout.amuletUid)
                                : 'none'
                            }
                            disabled={amuletInstances.length === 0}
                            onChange={(e) =>
                              onEquipItem(
                                selectedHero.draftId,
                                'amulet',
                                e.target.value === 'none' ? 'none' : Number(e.target.value),
                              )
                            }
                            className="w-full rounded border border-[#4a3723] bg-[#0c0907] px-2.5 py-1.5 font-semibold text-white disabled:opacity-45"
                          >
                            <option value="none">{AMULETS.none.name}</option>
                            {amuletInstances.map((inst) => (
                              <option key={inst.uid} value={String(inst.uid)}>
                                {formatItemInstanceLabel(inst)}
                                {getItemSetDef('amulet', inst.itemId) ? ' · Conj.' : ''} · {ownerTag(inst)}
                              </option>
                            ))}
                          </select>
                          <p className="text-[11px] text-[#9f917c]">
                            {AMULETS[selectedHero.loadout.amulet].effectText}
                            {(() => {
                              const s = getItemSetDef('amulet', selectedHero.loadout.amulet);
                              return s ? (
                                <span className="font-semibold text-emerald-300">
                                  {' '}· Conjunto: {s.name}
                                </span>
                              ) : null;
                            })()}
                            {(selectedHero.loadout.amuletRarity ?? 'normal') !== 'normal' && (
                              <span
                                className={`font-semibold ${
                                  RARITY_TEXT_CLASSES[selectedHero.loadout.amuletRarity ?? 'normal']
                                }`}
                              >
                                {' '}·{' '}
                                {getRarityBonusSummary(
                                  'amulet',
                                  selectedHero.loadout.amulet,
                                  selectedHero.loadout.amuletRarity,
                                  selectedHero.loadout.amuletRarePassive,
                                  selectedHero.loadout.amuletEpicTrigger,
                                )}
                              </span>
                            )}
                          </p>
                        </div>
                      </div>

                      <EquipmentSetSynergyList loadout={selectedHero.loadout} />
                    </>
                  );
                })()}
              </div>
            </div>
          )}

          {/* TAB 4: PAUSE — MERCHANT, BLACKSMITH & HEALER (Every 3 Floors) */}
          {tab === 'pause' && (
            !tower.pauseActive ? (
              <div className="rounded-xl border border-[#3a2b1d] bg-[#16110e] p-8 text-center space-y-2">
                <Lock className="w-8 h-8 text-[#8b7d69] mx-auto" />
                <h2 className="font-display text-base font-bold text-[#f7f1e3]">
                  Pausa de Mercador &amp; Ferreiro Indisponível neste Andar
                </h2>
                <p className="text-xs text-[#9f917c] max-w-md mx-auto">
                  As pausas de descanso da Torre abrem a cada 3 andares concluídos (após os andares 3, 6, 9, 12...). Conclua o <strong className="text-indigo-300">Andar {nextPauseAfterFloor}</strong> para acessar o Mercador, Ferreiro e Curandeiro!
                </p>
              </div>
            ) : (
              <div className="space-y-5">
                <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-emerald-500/45 bg-emerald-950/20 px-4 py-3">
                  <div>
                    <div className="text-sm font-bold text-emerald-200 flex items-center gap-2">
                      <ShoppingBag className="w-4 h-4" />
                      Patamar de Pausa — Mercador, Ferreiro &amp; Curandeiro
                    </div>
                    <p className="text-xs text-[#c5dcd0]">
                      {economyPct > 0
                        ? `Passiva de Mercador ativa: ${economyPct}% de desconto em compras/serviços e +${economyPct}% em vendas!`
                        : 'Abasteça poções, compre armas raras, encante equipamentos ou cure seus sobreviventes antes de prosseguir.'}
                    </p>
                  </div>
                  <button
                    onClick={() => {
                      onFinishPause();
                      setTab('floor');
                    }}
                    className="rounded-lg border border-emerald-500/50 bg-[#132018] px-3.5 py-2 text-xs font-bold text-emerald-200 hover:bg-[#1a2c21] cursor-pointer whitespace-nowrap shrink-0"
                  >
                    Concluir Pausa &amp; Voltar ao Andar {tower.floor}
                  </button>
                </div>

                {/* Healer Service */}
                <div className="rounded-xl border border-emerald-600/35 bg-[#151210] p-4 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <Heart className="w-4 h-4 text-emerald-400" />
                      <h3 className="font-display text-sm font-bold text-emerald-200">
                        Curandeiro da Torre (Restaura PV e PM)
                      </h3>
                    </div>
                    <button
                      onClick={() => onHealAtPause('all')}
                      disabled={!anyWounded || tower.gold < healerPrices.fullPartyPrice}
                      className="rounded-lg bg-emerald-500 px-3.5 py-1.5 text-xs font-bold text-[#0c140e] hover:bg-emerald-400 disabled:opacity-35 cursor-pointer whitespace-nowrap shrink-0"
                    >
                      Curar Toda a Companhia (100% PV/PM) · {healerPrices.fullPartyPrice} Ouro
                    </button>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                    {tower.roster.map((h) => {
                      const derived = computeDerivedUnitStats(
                        resolveProfessionId(h.profession),
                        h.race,
                        h.loadout,
                        h.humanBonusAttrs,
                        h.baseAttributesOverride,
                        undefined,
                        h.skills,
                        h.allocatedAttributes,
                      );
                      const curHp = h.startingHp ?? derived.maxHp;
                      const curPm = h.startingPm ?? derived.maxPm;
                      const needsRestore = curHp < derived.maxHp || curPm < derived.maxPm;
                      return (
                        <div
                          key={h.draftId}
                          className="rounded-lg border border-[#322519] bg-[#1a1410] px-3 py-2 flex items-center justify-between gap-2 text-xs"
                        >
                          <div className="min-w-0">
                            <div className="font-bold text-[#f4efe6] truncate">{h.label}</div>
                            <div className="font-mono text-[11px] tabular-nums text-[#b7ab98]">
                              PV {curHp}/{derived.maxHp} · PM {curPm}/{derived.maxPm}
                            </div>
                          </div>
                          {needsRestore ? (
                            <button
                              onClick={() => onHealAtPause('single', h.draftId)}
                              disabled={tower.gold < healerPrices.singleHeroPrice}
                              className="rounded border border-emerald-500/50 bg-emerald-950/35 px-2.5 py-1 text-[11px] font-bold text-emerald-300 hover:bg-emerald-900/45 disabled:opacity-35 cursor-pointer whitespace-nowrap shrink-0"
                            >
                              Curar ({healerPrices.singleHeroPrice}g)
                            </button>
                          ) : (
                            <span className="text-[11px] font-semibold text-emerald-400 flex items-center gap-1 shrink-0">
                              <CheckCircle2 className="w-3.5 h-3.5" />
                              100%
                            </span>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>

                {/* Merchant Offers */}
                <div className="rounded-xl border border-[#3a2b1d] bg-[#151210] p-4 space-y-3">
                  <div className="flex items-center gap-2">
                    <ShoppingBag className="w-4 h-4 text-amber-300" />
                    <h3 className="font-display text-sm font-bold text-amber-200">
                      Mercador Itinerante da Torre
                    </h3>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
                    {tower.marketOffers.map((offer) => {
                      const price = getTowerEffectiveMarketPrice(tower, offer.price);
                      const canBuy = !offer.purchased && tower.gold >= price;
                      const offerRarity = offer.rarity ?? 'normal';
                      const offerSet = getOfferOrRewardSetDef(offer);
                      return (
                        <div
                          key={offer.id}
                          className={`rounded-lg border bg-[#1a1410] p-3 flex flex-col justify-between gap-2 text-xs ${
                            offerRarity !== 'normal'
                              ? RARITY_BORDER_CLASSES[offerRarity]
                              : offerSet
                                ? 'border-emerald-600/50'
                                : 'border-[#34261a]'
                          }`}
                        >
                          <div className="space-y-1">
                            <div className={`font-bold ${RARITY_TEXT_CLASSES[offerRarity]}`}>
                              {offer.title}
                            </div>
                            <p className="text-[11px] text-[#9f917c]">{offer.subtitle}</p>
                            {offerSet && (
                              <div className="border-l-2 border-emerald-500/60 pl-2 space-y-0.5 text-[10px]">
                                <div className="font-bold text-emerald-300">
                                  Conjunto: {offerSet.name} ({offerSet.pieces.length}p)
                                </div>
                                <div className="text-[#c9beab] leading-snug">
                                  <span className="font-mono text-emerald-300">2p:</span>{' '}
                                  {offerSet.tier2Label}
                                </div>
                                {offerSet.tier3Label && (
                                  <div className="text-[#a89c88] leading-snug">
                                    <span className="font-mono text-emerald-300">3p:</span>{' '}
                                    {offerSet.tier3Label}
                                  </div>
                                )}
                              </div>
                            )}
                          </div>
                          <button
                            onClick={() => onBuyMarketOffer(offer.id)}
                            disabled={!canBuy}
                            className="w-full rounded-md bg-amber-600 px-3 py-1.5 text-xs font-bold text-[#140e09] hover:bg-amber-500 disabled:opacity-35 cursor-pointer font-mono tabular-nums"
                          >
                            {offer.purchased ? 'Comprado' : `Comprar · ${price} Ouro`}
                          </button>
                        </div>
                      );
                    })}
                  </div>
                </div>

                {/* Blacksmith: Refinement Forge (+1 to +5 · Oridecon & Elunium) */}
                <div className="rounded-xl border border-[#3a2b1d] bg-[#151210] p-4 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#2e2217] pb-2.5">
                    <div className="space-y-0.5">
                      <div className="flex items-center gap-2">
                        <Hammer className="w-4 h-4 text-orange-300" />
                        <h3 className="font-display text-sm font-bold text-amber-200">
                          Ferreiro Geométrico · Teto da Torre: +{towerRefineCap} (Máx +{MAX_REFINE_LEVEL})
                        </h3>
                      </div>
                      <p className="text-xs text-[#9f917c]">
                        Custo geométrico (1/2/4/8/16) · Chances seguras: 100%/90%/80%/70%/60% · Teto: Andares 1–5 (+2), 6–12 (+4), 13+ (+5). Armas, armaduras, escudos, capacetes e acessórios podem ser refinados!
                      </p>
                    </div>
                    <div className="flex items-center gap-3 font-mono text-xs font-bold tabular-nums shrink-0">
                      <span className="flex items-center gap-1 text-orange-300">
                        <Gem className="w-3.5 h-3.5 text-orange-400" />
                        Oridecon: {tower.oridecon ?? 0}
                      </span>
                      <span className="flex items-center gap-1 text-cyan-300">
                        <Gem className="w-3.5 h-3.5 text-cyan-400" />
                        Elunium: {tower.elunium ?? 0}
                      </span>
                    </div>
                  </div>

                  {tower.lastRefineResult && (
                    <div
                      className={`rounded-lg border px-3 py-2 text-xs flex flex-wrap items-center justify-between gap-2 ${
                        tower.lastRefineResult.success
                          ? 'border-emerald-500/50 bg-emerald-950/35 text-emerald-100'
                          : 'border-rose-500/50 bg-rose-950/35 text-rose-100'
                      }`}
                    >
                      <span>
                        <strong
                          className={
                            tower.lastRefineResult.success ? 'text-emerald-300' : 'text-rose-300'
                          }
                        >
                          {tower.lastRefineResult.success ? 'SUCESSO NA FORJA:' : 'FALHA NA FORJA:'}
                        </strong>{' '}
                        {tower.lastRefineResult.itemLabel}{' '}
                        {tower.lastRefineResult.success
                          ? `subiu de +${tower.lastRefineResult.prevLevel} para +${tower.lastRefineResult.nextLevel}!`
                          : `permaneceu em +${tower.lastRefineResult.prevLevel} (minérios consumidos).`}
                      </span>
                      <span className="font-mono text-[11px] tabular-nums opacity-90">
                        Chance {tower.lastRefineResult.chancePct}% · Rolagem {tower.lastRefineResult.roll}/100 · -{tower.lastRefineResult.cost}{' '}
                        {tower.lastRefineResult.material === 'oridecon' ? 'Oridecon' : 'Elunium'}
                      </span>
                    </div>
                  )}

                  <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2 max-h-64 overflow-y-auto tactical-scroll pr-1">
                    {refinableInstances.map((inst) => {
                      const mat = getRefineMaterialForItem(inst.slot, inst.itemId);
                      if (!mat) return null;
                      const owner = findEquippedHeroForInstance(tower.roster, inst);
                      const isMax = inst.refineLevel >= MAX_REFINE_LEVEL;
                      const isAtCap = inst.refineLevel >= towerRefineCap;
                      const cost = getRefineCost(inst.refineLevel);
                      const chance = getRefineSuccessChance(inst.refineLevel);
                      const stock = mat === 'oridecon' ? tower.oridecon ?? 0 : tower.elunium ?? 0;
                      const canRefine = !isMax && !isAtCap && stock >= cost;
                      const bonusText = getRefineBonusSummary(
                        inst.slot,
                        inst.itemId,
                        inst.refineLevel,
                      );
                      return (
                        <div
                          key={inst.uid}
                          className="flex flex-col justify-between gap-2 rounded-lg border border-[#322519] bg-[#1a1410] px-3 py-2 text-xs"
                        >
                          <div className="space-y-0.5">
                            <div className="flex items-center justify-between gap-2">
                              <span
                                className={`font-bold truncate ${
                                  RARITY_TEXT_CLASSES[inst.rarity ?? 'normal']
                                }`}
                              >
                                {formatItemInstanceLabel(inst, true)}
                              </span>
                              <span className="text-[10px] text-[#9f917c] shrink-0">
                                {owner ? owner.label.split(',')[0] : 'No Baú'}
                              </span>
                            </div>
                            <div className="text-[11px] text-[#b7ab98]">{bonusText}</div>
                            {!isMax && !isAtCap && (
                              <div className="font-mono text-[10px] tabular-nums text-[#d6cbb8]">
                                Próx: +{inst.refineLevel + 1} · {cost}{' '}
                                <span className={mat === 'oridecon' ? 'text-orange-300' : 'text-cyan-300'}>
                                  {mat === 'oridecon' ? 'Oridecon' : 'Elunium'}
                                </span>{' '}
                                · {chance}%
                              </div>
                            )}
                          </div>
                          {isMax ? (
                            <span className="text-center font-mono text-[11px] font-bold text-emerald-300 py-1">
                              MÁXIMO (+{MAX_REFINE_LEVEL})
                            </span>
                          ) : isAtCap ? (
                            <span className="text-center font-mono text-[11px] font-bold text-amber-300 py-1">
                              TETO DO ANDAR (+{towerRefineCap})
                            </span>
                          ) : (
                            <button
                              onClick={() => onRefineItem(inst.uid)}
                              disabled={!canRefine}
                              className={`w-full rounded border px-2.5 py-1 text-[11px] font-bold transition cursor-pointer disabled:opacity-35 disabled:cursor-not-allowed whitespace-nowrap font-mono tabular-nums ${
                                mat === 'oridecon'
                                  ? 'border-orange-500/50 bg-orange-950/35 text-orange-200 hover:bg-orange-900/45'
                                  : 'border-cyan-500/50 bg-cyan-950/35 text-cyan-200 hover:bg-cyan-900/45'
                              }`}
                            >
                              Aprimorar (+{inst.refineLevel + 1}) · {cost}{' '}
                              {mat === 'oridecon' ? 'Ori' : 'Elu'} · {chance}%
                            </button>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>

                {/* Blacksmith: Elemental Imbue + Sell Unused */}
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                  <div className="rounded-xl border border-[#3a2b1d] bg-[#151210] p-4 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <Flame className="w-4 h-4 text-orange-400" />
                        <h3 className="font-display text-sm font-bold text-amber-200">
                          Ferreiro · Imbuir Elemento (Melee &amp; Armaduras)
                        </h3>
                      </div>
                      <select
                        value={selectedImbueElem}
                        onChange={(e) => setSelectedImbueElem(e.target.value as ElementType)}
                        className="rounded border border-[#4a3723] bg-[#0e0b09] px-2 py-1 text-xs font-bold text-white"
                      >
                        {IMBUE_ELEMENTS.map((el) => (
                          <option key={el} value={el}>
                            Elemento: {ELEMENT_META[el].label}
                          </option>
                        ))}
                      </select>
                    </div>
                    <p className="text-[11px] text-[#9f917c]">
                      Apenas armas corpo a corpo e armaduras podem ser encantadas (arcos, bestas, cajados, varinhas e tomos não recebem elemento). Cada peça [N] é encantada individualmente.
                    </p>

                    <div className="space-y-1.5 max-h-56 overflow-y-auto tactical-scroll">
                      {imbueableInstances.length === 0 ? (
                        <p className="text-[#8b7d69] text-xs py-2">
                          Nenhuma arma corpo a corpo ou armadura elegível no momento.
                        </p>
                      ) : (
                        imbueableInstances.map((inst) => {
                          const isArmor = inst.slot === 'armor';
                          const curEl = inst.imbuedElement ?? 'Neutro';
                          const owner = findEquippedHeroForInstance(tower.roster, inst);
                          const baseCost = isArmor
                            ? ARMORS[inst.itemId as ArmorId].physicalRd >= 10
                              ? 35
                              : 24
                            : MAIN_HAND_WEAPONS[inst.itemId as MainHandId].rarity === 'rare'
                              ? 40
                              : 28;
                          const cost = getTowerEffectiveMarketPrice(tower, baseCost);
                          return (
                            <div
                              key={inst.uid}
                              className="flex items-center justify-between gap-2 rounded border border-[#322519] bg-[#1a1410] px-2.5 py-1.5 text-xs"
                            >
                              <div className="min-w-0">
                                <span
                                  className={`font-semibold ${
                                    isArmor ? 'text-sky-200' : 'text-[#f4efe6]'
                                  }`}
                                >
                                  {formatItemInstanceLabel(inst)}
                                </span>
                                <span className="ml-2 text-[10px] text-[#9f917c]">
                                  {owner ? owner.label.split(',')[0] : 'No Baú'} · {curEl}
                                </span>
                              </div>
                              <button
                                onClick={() => onImbueItem(inst.uid, selectedImbueElem)}
                                disabled={tower.gold < cost || curEl === selectedImbueElem}
                                className={`rounded border px-2.5 py-1 text-[11px] font-bold disabled:opacity-35 cursor-pointer whitespace-nowrap shrink-0 font-mono tabular-nums ${
                                  isArmor
                                    ? 'border-sky-500/45 bg-sky-950/30 text-sky-300 hover:bg-sky-900/40'
                                    : 'border-amber-600/50 bg-[#261c14] text-amber-300 hover:bg-[#33251a]'
                                }`}
                              >
                                {selectedImbueElem} · {cost}g
                              </button>
                            </div>
                          );
                        })
                      )}
                    </div>
                  </div>

                  {/* Sell Excess Gear */}
                  <div className="rounded-xl border border-[#3a2b1d] bg-[#151210] p-4 space-y-3">
                    <div className="flex items-center gap-2">
                      <Hammer className="w-4 h-4 text-amber-300" />
                      <h3 className="font-display text-sm font-bold text-amber-200">
                        Vender Sobressalentes Não Equipados
                      </h3>
                    </div>
                    <div className="space-y-1.5 max-h-56 overflow-y-auto tactical-scroll text-xs">
                      {unequippedInstances.length === 0 ? (
                        <p className="text-[#8b7d69] text-xs py-2">
                          Nenhum equipamento sobressalente livre para venda no momento.
                        </p>
                      ) : (
                        unequippedInstances.map((inst) => {
                          const val = getTowerEffectiveSellValue(
                            tower,
                            inst.slot,
                            inst.itemId,
                            inst.refineLevel,
                          );
                          return (
                            <div
                              key={inst.uid}
                              className="flex items-center justify-between gap-2 rounded border border-[#322519] bg-[#1a1410] px-2.5 py-1.5"
                            >
                              <div className="min-w-0 truncate">
                                <span
                                  className={`font-semibold ${
                                    RARITY_TEXT_CLASSES[inst.rarity ?? 'normal']
                                  }`}
                                >
                                  {formatItemInstanceLabel(inst, true)}
                                </span>
                                <span className="ml-2 text-[10px] text-[#9f917c]">
                                  {TOWER_SLOT_LABELS[inst.slot]}
                                </span>
                              </div>
                              <button
                                onClick={() => onSellItem(inst.uid)}
                                className="rounded border border-amber-500/45 bg-[#241b13] px-2.5 py-1 text-[11px] font-bold text-amber-300 hover:bg-[#312418] cursor-pointer font-mono tabular-nums whitespace-nowrap shrink-0"
                              >
                                Vender +{val}g
                              </button>
                            </div>
                          );
                        })
                      )}
                    </div>
                  </div>
                </div>
              </div>
            )
          )}

          {/* TAB 5: MEMORIAL OF THE FALLEN */}
          {tab === 'memorial' && (
            <div className="rounded-xl border border-rose-500/35 bg-[#151012] p-5 space-y-4">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Skull className="w-5 h-5 text-rose-400" />
                  <div>
                    <h2 className="font-display text-base font-bold text-rose-200">
                      Memorial dos Caídos na Torre ({tower.fallenHeroes.length})
                    </h2>
                    <p className="text-xs text-[#b79ea3]">
                      Heróis perdidos em combate na Torre Infinita perecem permanentemente.
                    </p>
                  </div>
                </div>
                <Shield className="w-5 h-5 text-rose-500/40" />
              </div>

              {tower.fallenHeroes.length === 0 ? (
                <div className="rounded-lg border border-[#34261a] bg-[#1a1410] p-6 text-center text-xs text-[#b7ab98]">
                  Nenhum combatente caiu nesta escalada até o momento.
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                  {tower.fallenHeroes.map((f) => {
                    const prof = PROFESSION_DEFINITIONS[f.profession]?.name ?? f.profession;
                    return (
                      <div
                        key={f.draftId}
                        className="rounded-lg border border-rose-500/30 bg-[#1c1316] p-3.5 space-y-1 text-xs"
                      >
                        <div className="font-bold text-rose-200">{f.label}</div>
                        <div className="text-[#b79ea3]">
                          {prof} · Nível {f.level}
                        </div>
                        <div className="font-mono text-[11px] text-rose-400 tabular-nums">
                          Caiu no Andar {f.floorDied}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}
        </div>
      </main>
    </div>
  );
};
