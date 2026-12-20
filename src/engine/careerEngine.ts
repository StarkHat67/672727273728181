import { CIRCUITS } from '../data/circuits';
import { NARRATIVE_EVENTS } from '../data/events';
import { fillRumorTemplate, REGULATION_PRESETS, RUMOR_TEMPLATES } from '../data/livingWorld';
import { PERSONALITIES } from '../data/skills';
import { INITIAL_DRIVERS, INITIAL_TEAMS, TIER_CONFIG } from '../data/teams';
import { isTierHigher } from './tierFeatures';
import { buildRookieAIProfile, computeDriverArchetype, getDriverAIProfile } from './driverAI';
import {
  applyPreContractsAtSeasonEnd,
  buildMarketContext,
  estimateFairSalaryK,
  evaluateDriverAcceptance,
  evaluateDriverSeatHeat,
  findFeederAcademyCandidates,
  scoreDriverForTeam,
  shouldDriverRetire,
} from './driverMarket';
import {
  AIDriver,
  CarUpgrades,
  CareerState,
  CareerYearRecord,
  ContractOffer,
  Difficulty,
  EventOption,
  HelmetConfig,
  JuniorProtege,
  NarrativeEvent,
  NegotiationMood,
  NegotiationTerms,
  NewsItem,
  OwnerBudgetLedger,
  Personality,
  PlayerProfile,
  RaceWeekendResult,
  RdAllocation,
  RegulationSummary,
  RegulationTeamShift,
  RivalArcChapter,
  SkillKey,
  TeamData,
  TeamFacilities,
  Tier,
  TransferRecord,
  TransferRumor,
} from '../types/game';

export const TIER_SKILL_CAP: Record<Tier, number> = {
  KART: 5,
  F4: 6,
  F3: 7,
  F2: 8,
  F1: 10,
};

export const XP_BANK_CAP = 250;
export const EXTRA_TRAINING_XP = 25;
export const EXTRA_TRAINING_FITNESS_COST = 10;

export const SKILL_UPGRADE_COSTS = [50, 75, 110, 155, 210, 280, 365, 470, 600] as const;

export const TIER_XP_MULTIPLIER: Record<Tier, number> = {
  KART: 1.0,
  F4: 1.12,
  F3: 1.25,
  F2: 1.38,
  F1: 1.5,
};

export const TIER_RP_BASE: Record<Tier, number> = {
  KART: 15,
  F4: 18,
  F3: 20,
  F2: 23,
  F1: 25,
};

export const TIER_RD_BASE: Record<Tier, number> = {
  KART: 32,
  F4: 44,
  F3: 56,
  F2: 68,
  F1: 76,
};

export function getTierSkillCap(tier: Tier): number {
  return TIER_SKILL_CAP[tier];
}

export function getSkillUpgradeCost(
  currentLevel: number,
  allSkills?: Record<SkillKey, number>
): number {
  const idx = Math.max(0, Math.min(SKILL_UPGRADE_COSTS.length - 1, currentLevel - 1));
  const base = SKILL_UPGRADE_COSTS[idx];
  // Real F1 specialization: first 3 elite skills (9-10) use base cost; additional 9-10 cost +80%
  if (currentLevel >= 8 && allSkills) {
    const eliteCount = Object.values(allSkills).filter((v) => v >= 9).length;
    if (eliteCount >= 3) {
      return Math.round(base * 1.8);
    }
  }
  return base;
}

export function getXpBankCap(state: CareerState): number {
  const tierCap = getTierSkillCap(state.tier);
  const nextCosts = (Object.values(state.player.skills) as number[])
    .filter((lvl) => lvl < tierCap && lvl < 10)
    .map((lvl) => getSkillUpgradeCost(lvl, state.player.skills));
  if (nextCosts.length === 0) return XP_BANK_CAP;
  const cheapest = Math.min(...nextCosts);
  // Strict 250 cap while any available skill costs <= 250; lift only to the next exact skill cost for Nv. 7-10
  return Math.max(XP_BANK_CAP, cheapest);
}

export function getExpectedXpPerRace(state: CareerState): number {
  const recent = state.seasonResults.slice(-4);
  if (recent.length > 0) {
    const sum = recent.reduce((acc, r) => acc + getRaceXpGain(state, r), 0);
    return Math.max(15, Math.round(sum / recent.length));
  }
  const baseByTier: Record<Tier, number> = {
    KART: 35,
    F4: 45,
    F3: 52,
    F2: 60,
    F1: 70,
  };
  return baseByTier[state.tier];
}

export function getCarUpgradeCost(
  state: CareerState,
  branch: keyof CarUpgrades,
  risky: boolean
): { cost: number; branchLevel: number; effectiveVal: number } {
  const team = getPlayerTeam(state);
  const curExcl = state.exclusiveUpgrades?.[branch] ?? 0;
  const effectiveVal = Math.min(99, team.upgrades[branch] + curExcl);
  const branchLevel = Math.max(0, effectiveVal - TIER_RD_BASE[state.tier]);
  const discount = state.player.traits.includes('Engenheiro Honorário') ? 0.85 : 1;
  const baseCost = Math.round((108 + branchLevel * 18) * discount);
  const cost = risky ? baseCost + 30 : baseCost;
  return { cost, branchLevel, effectiveVal };
}

export function getFacilityUpgradeCost(salary: number, currentLevel: number): number {
  return Math.max(5, Math.round(salary * 0.08 * currentLevel));
}

export function getAnnualLivingCost(salary: number): number {
  return Math.max(0, Math.round(salary * 0.12));
}

export function getRaceXpGain(state: CareerState, result: RaceWeekendResult): number {
  const posBonus =
    result.finishPos === 1
      ? 35
      : result.finishPos <= 3
        ? 25
        : result.finishPos <= 5
          ? 18
          : result.finishPos <= 10
            ? 10
            : 5;
  const rawXpGain = 25 + posBonus + (result.pole ? 10 : 0) + (result.fastestLap ? 5 : 0);
  const fullXp = Math.round(rawXpGain * TIER_XP_MULTIPLIER[state.tier]);
  return result.simulated ? Math.round(fullXp * 0.7) : fullXp;
}

export function getRaceRpGain(state: CareerState, result: RaceWeekendResult): number {
  const fullRp =
    TIER_RP_BASE[state.tier] + (result.finishPos <= 3 ? 8 : result.finishPos <= 10 ? 3 : 0);
  return result.simulated ? Math.round(fullRp * 0.7) : fullRp;
}

export function getPerRaceSalary(state: CareerState): number {
  const totalRaces = Math.max(1, state.calendar.length);
  return Math.round((state.player.salary * 0.75) / totalRaces);
}

export function getPersonalExpenseCosts(salary: number) {
  return {
    extraTraining: Math.max(1, Math.round(salary * 0.04)),
    personalPhysio: Math.max(2, Math.round(salary * 0.05)),
    personalEngineer: Math.max(3, Math.round(salary * 0.08)),
    livingCost: getAnnualLivingCost(salary),
  };
}

export function getCareerRoundStamp(state: CareerState): number {
  const prevRaces = state.careerHistory.reduce(
    (sum, h) => sum + (TIER_CONFIG[h.tier]?.racesPerSeason ?? 12),
    0
  );
  return prevRaces + state.round;
}

export function checkDominantClinch(state: CareerState): boolean {
  const remainingRaces = state.calendar.length - state.round;
  if (remainingRaces < 2) return Boolean(state.flags['dominant_champ_year']);
  const standings = getDriverStandings(state);
  if (standings.length < 2 || standings[0].driver.id !== state.player.id) {
    return Boolean(state.flags['dominant_champ_year']);
  }
  const tierCfg = TIER_CONFIG[state.tier];
  const maxPerRace = tierCfg.pointsSystem[0] + (tierCfg.fastestLapPoint ? 1 : 0);
  const lead = standings[0].points - standings[1].points;
  return Boolean(state.flags['dominant_champ_year']) || lead > remainingRaces * maxPerRace;
}

export function mulberry32(a: number) {
  return function () {
    let t = (a += 0x6d2b79f5);
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function buildCalendarForTier(tier: Tier, seed: number, year: number = 2025): string[] {
  const rng = mulberry32(seed + tier.charCodeAt(0) * 97 + year * 13);
  const eligible = CIRCUITS.filter((c) => c.tiers.includes(tier));
  const targetCount = TIER_CONFIG[tier].racesPerSeason;
  if (tier === 'F1') {
    // Living F1 calendar: iconic core stays; 2-3 rotating slots swap per regulation cycle and middle order varies
    const coreMiddle = [
      'bahrain', 'jeddah', 'melbourne', 'suzuka', 'imola', 'monaco',
      'barcelona', 'canada', 'austria', 'silverstone', 'hungaroring',
      'spa', 'zandvoort', 'monza', 'baku',
    ];
    const rotationPool = ['singapore', 'austin', 'mexico', 'lasvegas', 'portimao', 'mugello', 'paulricard'];
    const cycle = Math.floor(Math.max(0, year - 2025) / 4);
    const rotatingSlots = Math.max(2, targetCount - coreMiddle.length - 2);
    const startIdx = (cycle * 2) % rotationPool.length;
    const pickedRotating: string[] = [];
    for (let i = 0; i < rotatingSlots; i++) {
      const candidate = rotationPool[(startIdx + i) % rotationPool.length];
      if (!pickedRotating.includes(candidate)) pickedRotating.push(candidate);
    }

    // Rotate 1 non-iconic track out in later cycles for extra living variety (total 2-3 shifts per cycle)
    const mutableCore = [...coreMiddle];
    if (cycle > 0 && rotationPool.length > rotatingSlots) {
      const swapOutCandidates = ['baku', 'jeddah', 'imola', 'barcelona', 'hungaroring', 'zandvoort'];
      const swapOutId = swapOutCandidates[cycle % swapOutCandidates.length];
      const swapOutPos = mutableCore.indexOf(swapOutId);
      const extraIn = rotationPool[(startIdx + rotatingSlots) % rotationPool.length];
      if (swapOutPos >= 0 && extraIn && !pickedRotating.includes(extraIn) && !mutableCore.includes(extraIn)) {
        mutableCore[swapOutPos] = extraIn;
      }
    }

    // Gently shuffle non-locked middle rounds by year while keeping classic opener/closer feel
    const lockedIcons = new Set(['monaco', 'silverstone', 'monza', 'spa', 'suzuka']);
    const middle = [...mutableCore, ...pickedRotating];
    const orderRng = mulberry32(year * 313 + 7);
    for (let i = middle.length - 1; i > 2; i--) {
      if (lockedIcons.has(middle[i])) continue;
      const j = 1 + Math.floor(orderRng() * (i - 1));
      if (lockedIcons.has(middle[j])) continue;
      [middle[i], middle[j]] = [middle[j], middle[i]];
    }

    const combined = [...middle, 'interlagos', 'abudhabi'];
    return combined.slice(0, targetCount);
  }
  const pool = [...eligible];
  for (let i = pool.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [pool[i], pool[j]] = [pool[j], pool[i]];
  }
  return pool.slice(0, targetCount).map((c) => c.id);
}

export function diffCalendars(prevCal: string[], nextCal: string[]): { entered: string[]; exited: string[] } {
  const prevSet = new Set(prevCal);
  const nextSet = new Set(nextCal);
  const entered = nextCal.filter((id) => !prevSet.has(id));
  const exited = prevCal.filter((id) => !nextSet.has(id));
  return { entered, exited };
}

export const SPRINT_POINTS = [8, 7, 6, 5, 4, 3, 2, 1];

export function buildSprintCircuitIds(calendar: string[], year: number, tier: Tier): string[] {
  if (tier !== 'F1' || calendar.length === 0) return [];
  const count = Math.min(6, calendar.length);
  const offset = Math.abs(year - 2025) * 3;
  const picked: string[] = [];
  for (let i = 0; i < count; i++) {
    let idx = (offset + Math.floor((i * calendar.length) / count)) % calendar.length;
    while (picked.includes(calendar[idx])) {
      idx = (idx + 1) % calendar.length;
    }
    picked.push(calendar[idx]);
  }
  return picked;
}

export function isSprintWeekend(state: CareerState, circuitId?: string): boolean {
  if (state.tier !== 'F1') return false;
  const cid = circuitId ?? state.calendar[state.round];
  if (!cid) return false;
  return Boolean(state.sprintCircuitIds?.includes(cid));
}

export function createNewCareer(params: {
  name: string;
  number: number;
  nationality: string;
  flag: string;
  personality: Personality;
  helmet: HelmetConfig;
  difficulty: Difficulty;
  ironman: boolean;
  saveSlotId: string;
  seed?: number;
}): CareerState {
  const seed = params.seed ?? Math.floor(Math.random() * 999999) + 1000;
  const parts = params.name.trim().split(/\s+/);
  const surname = parts.length > 1 ? parts[parts.length - 1] : parts[0];

  const pers = PERSONALITIES[params.personality];
  const baseSkills: Record<SkillKey, number> = {
    ritmo: 2,
    racecraft: 2,
    pneus: 2,
    chuva: 2,
    largada: 2,
    qualificacao: 2,
    defesa: 2,
    ultrapassagem: 2,
    resistencia: 2,
    ...pers.startingSkills,
  };

  const playerId = 'player_driver';
  const player: PlayerProfile = {
    id: playerId,
    name: params.name.trim(),
    surname,
    number: params.number,
    nationality: params.nationality,
    flag: params.flag,
    age: 14,
    personality: params.personality,
    helmet: params.helmet,
    skills: baseSkills,
    xp: 0,
    stats: {
      reputacao: pers.startingStats.reputacao ?? 16,
      fama: pers.startingStats.fama ?? 12,
      popularidade: pers.startingStats.popularidade ?? 30,
      moral: pers.startingStats.moral ?? 75,
      confiancaEngenheiro: pers.startingStats.confiancaEngenheiro ?? 60,
      relacaoEquipe: pers.startingStats.relacaoEquipe ?? 60,
      formaFisica: 88,
      foco: pers.startingStats.foco ?? 75,
    },
    traits: [pers.startingTrait],
    balance: 25, // $25k
    salary: 5,
    contractYearsLeft: 1,
    role: 'Igualdade',
    isOwnerModeUnlocked: false,
    isTeamOwner: false,
  };

  const teams: TeamData[] = JSON.parse(JSON.stringify(INITIAL_TEAMS));
  const drivers: AIDriver[] = JSON.parse(JSON.stringify(INITIAL_DRIVERS));

  // Place player in a mid-field Kart team (replace 2nd driver of Parolin)
  const startTeam = teams.find((t) => t.id === 'kt_parolin') || teams.find((t) => t.tier === 'KART')!;
  const replacedDriverId = startTeam.drivers[1];
  const idxToReplace = drivers.findIndex((d) => d.id === replacedDriverId);

  // Ensure player number & name do not collide with remaining Kart AI drivers
  const kartNumbers = new Set(
    drivers.filter((d) => d.tier === 'KART' && d.id !== replacedDriverId).map((d) => d.number)
  );
  if (kartNumbers.has(player.number)) {
    const colliding = drivers.find(
      (d) => d.tier === 'KART' && d.id !== replacedDriverId && d.number === player.number
    );
    if (colliding) {
      let n = 2;
      while (kartNumbers.has(n) || n === player.number) n++;
      colliding.number = n;
    }
  }

  const playerAsGridDriver: AIDriver = {
    id: playerId,
    name: player.name,
    surname: player.surname,
    number: player.number,
    nationality: player.nationality,
    flag: player.flag,
    age: player.age,
    teamId: startTeam.id,
    tier: 'KART',
    rating: getPlayerOverallRating(player),
    racecraft: 52,
    wetSkill: 50,
    consistency: 55,
    salary: 5,
    contractYears: 1,
    potential: 99,
    isFreeAgent: false,
    isPlayer: true,
  };

  if (idxToReplace >= 0) {
    drivers[idxToReplace] = playerAsGridDriver;
  } else {
    drivers.push(playerAsGridDriver);
  }
  startTeam.drivers[1] = playerId;

  // Pick initial rival from active Kart grid
  const kartRivals = drivers.filter(
    (d) => d.tier === 'KART' && d.id !== playerId && !d.retired && !d.isFreeAgent
  );
  const topKartRival = kartRivals.sort((a, b) => b.rating - a.rating)[0];

  const calendar = buildCalendarForTier('KART', seed);

  return {
    saveVersion: 3,
    saveSlotId: params.ironman ? 'ironman' : params.saveSlotId,
    seed,
    ironman: params.ironman,
    difficulty: params.difficulty,
    createdAt: Date.now(),
    updatedAt: Date.now(),
    year: 2025,
    tier: 'KART',
    round: 0,
    phase: 'RACE_HUB',
    player,
    teams,
    drivers,
    calendar,
    sprintCircuitIds: [],
    seasonResults: [],
    careerHistory: [],
    driverPoints: {},
    teamPoints: {},
    resourcePoints: 0,
    exclusiveUpgrades: {},
    contractTargetPosition: 8,
    contractWinBonus: Math.round(5 * 0.03),
    rival: topKartRival
      ? {
          driverId: topKartRival.id,
          name: topKartRival.name,
          teamId: topKartRival.teamId,
          intensity: 35,
          playerWinsH2H: 0,
          rivalWinsH2H: 0,
          incidents: 0,
          lastQuote: 'Quero ver se você acompanha meu ritmo na freada!',
        }
      : null,
    flags: {},
    eventCooldowns: {},
    pendingEvent: null,
    unlockedAchievements: [],
    newsFeed: [
      {
        id: 'news_init_1',
        dateLabel: 'Pré-Temporada 2025',
        headline: `${player.name} assina com a ${startTeam.shortName} para o Mundial de Kart`,
        summary: `Aos 14 anos, a promessa de ${player.nationality} estreia com o número #${player.number} sonhando com a Fórmula 1.`,
        category: 'Mercado',
        highlight: true,
      },
    ],
    nextRacePaceBonus: 0,
    nextRaceQualiBonus: 0,
    nextRaceTyreBonus: 0,
    tutorialStep: 1,
  };
}

export function getPlayerOverallRating(player: PlayerProfile): number {
  const s = player.skills;
  const avg =
    (s.ritmo * 1.4 +
      s.qualificacao * 1.2 +
      s.racecraft * 1.1 +
      s.pneus * 1.0 +
      s.chuva * 0.9 +
      s.largada * 0.8 +
      s.defesa * 0.8 +
      s.ultrapassagem * 0.9 +
      s.resistencia * 0.9) /
    9;
  const base = 20 + avg * 8;
  return Math.min(99, Math.round(base));
}

export function getActiveTierDrivers(state: CareerState, tier: Tier): AIDriver[] {
  const tierTeams = state.teams.filter((t) => t.tier === tier);
  const seatedIds = new Set<string>();
  const teamByDriver = new Map<string, string>();
  tierTeams.forEach((t) => {
    t.drivers.forEach((id) => {
      if (!seatedIds.has(id)) {
        seatedIds.add(id);
        teamByDriver.set(id, t.id);
      }
    });
  });

  return state.drivers.filter(
    (d) =>
      !d.retired &&
      !d.isFreeAgent &&
      d.tier === tier &&
      seatedIds.has(d.id) &&
      teamByDriver.get(d.id) === d.teamId
  );
}

export function getPlayerTeam(state: CareerState): TeamData {
  return (
    state.teams.find((t) => t.drivers.includes(state.player.id)) ||
    state.teams.find((t) => t.tier === state.tier)!
  );
}

export function getTeammate(state: CareerState): AIDriver | undefined {
  const team = getPlayerTeam(state);
  const mateId = team.drivers.find((id) => id !== state.player.id);
  return state.drivers.find((d) => d.id === mateId);
}

export function pickWeightedEvent(state: CareerState): NarrativeEvent | null {
  const currentStamp = getCareerRoundStamp(state);
  const tierOrder: Tier[] = ['KART', 'F4', 'F3', 'F2', 'F1'];
  const curIdx = tierOrder.indexOf(state.tier);

  const playerPop = state.player.stats.popularidade ?? 30;
  const candidates = NARRATIVE_EVENTS.filter((ev) => {
    const last = state.eventCooldowns[ev.id];
    if (last !== undefined) {
      const roundsSince =
        last >= 200000
          ? (state.year - Math.floor(last / 100)) * (TIER_CONFIG[state.tier]?.racesPerSeason ?? 12) +
            (state.round - (last % 100))
          : currentStamp - last;
      if (roundsSince < 30) return false;
    }
    if (ev.minTier && tierOrder.indexOf(ev.minTier) > curIdx) return false;
    if (ev.maxTier && tierOrder.indexOf(ev.maxTier) < curIdx) return false;
    if (ev.minAge && state.player.age < ev.minAge) return false;
    if (ev.minPopularity && playerPop < ev.minPopularity) return false;
    if (ev.requiresFlag && !state.flags[ev.requiresFlag]) return false;
    return true;
  });

  if (candidates.length === 0) return null;
  const rng = mulberry32(state.seed + currentStamp * 31 + state.player.xp);
  const arcChapter = state.rival?.arcChapter;
  const weights = candidates.map((ev) => {
    let w = ev.personalityBonus === state.player.personality ? 2 : 1;
    if (ev.minPopularity && playerPop >= 70) w += 1.5;
    if (arcChapter === 'coletiva' && ev.category === 'Imprensa e Mídia') w += 1;
    return w;
  });
  const totalWeight = weights.reduce((sum, w) => sum + w, 0);
  let roll = rng() * totalWeight;
  for (let i = 0; i < candidates.length; i++) {
    roll -= weights[i];
    if (roll <= 0) return candidates[i];
  }
  return candidates[candidates.length - 1];
}

export function evaluateEventOutcome(
  state: CareerState,
  event: NarrativeEvent,
  option: EventOption
): { backfired: boolean; effectiveOption: EventOption } {
  const tag = option.riskTag.toLowerCase();
  const isHighRisk = tag.includes('alto risco') || tag.includes('risco alto');
  if (!isHighRisk) {
    return { backfired: false, effectiveOption: option };
  }

  let hash = 0;
  const key = `${event.id}:${option.id}`;
  for (let i = 0; i < key.length; i++) {
    hash = (hash * 31 + key.charCodeAt(i)) | 0;
  }
  const rng = mulberry32(state.seed + state.year * 1009 + state.round * 137 + Math.abs(hash));
  const backfired = rng() < 0.3;
  if (!backfired) {
    return { backfired: false, effectiveOption: option };
  }

  const scalePos = (val: number | undefined) =>
    val === undefined ? undefined : val > 0 ? Math.max(1, Math.round(val * 0.4)) : val;

  const scaledStats: typeof option.effects.stats = option.effects.stats
    ? { ...option.effects.stats }
    : undefined;
  if (scaledStats) {
    (Object.keys(scaledStats) as (keyof typeof scaledStats)[]).forEach((k) => {
      const v = scaledStats[k];
      if (typeof v === 'number' && v > 0) {
        scaledStats[k] = Math.max(1, Math.round(v * 0.4));
      }
    });
  }

  const scaledNextRaceBonus =
    option.effects.nextRaceBonus !== undefined && option.effects.nextRaceBonus > 0
      ? Number((option.effects.nextRaceBonus * 0.4).toFixed(2))
      : option.effects.nextRaceBonus;

  return {
    backfired: true,
    effectiveOption: {
      ...option,
      effects: {
        ...option.effects,
        xp: scalePos(option.effects.xp),
        balance: scalePos(option.effects.balance),
        resourcePoints: scalePos(option.effects.resourcePoints),
        nextRaceBonus: scaledNextRaceBonus,
        stats: scaledStats,
      },
    },
  };
}

export function generateContractOffers(state: CareerState): ContractOffer[] {
  const rng = mulberry32(state.seed + state.year * 77 + state.player.stats.reputacao);
  const tierOrder: Tier[] = ['KART', 'F4', 'F3', 'F2', 'F1'];
  const curIdx = tierOrder.indexOf(state.tier);

  const standings = getDriverStandings(state);
  const teamStandings = getTeamStandings(state);
  const playerRank = Math.max(1, standings.findIndex((s) => s.driver.id === state.player.id) + 1);
  const currentTeam = getPlayerTeam(state);
  const teamRank = Math.max(1, teamStandings.findIndex((ts) => ts.team.id === currentTeam.id) + 1);
  const rep = state.player.stats.reputacao;
  const nextAge = state.player.age + 1;
  const isVeteranBottomOnly = nextAge >= 40;

  const isBottomHalfInTier = (team: TeamData) => {
    const sameTierSorted = state.teams
      .filter((t) => t.tier === team.tier)
      .sort((a, b) => a.carRating - b.carRating);
    const halfCount = Math.max(1, Math.floor(sameTierSorted.length / 2));
    return sameTierSorted.slice(0, halfCount).some((t) => t.id === team.id);
  };

  // Enforce multiannual contracts unless negotiated exit clause triggered or veteran 40+ out of top seat
  const targetPosContract =
    state.contractTargetPosition ?? Math.max(1, Math.min(15, Math.round(22 - currentTeam.carRating * 0.2)));
  const isCasual = state.difficulty === 'Casual';
  const missedTargetThisSeason =
    state.contractTargetPosition !== undefined && playerRank > state.contractTargetPosition;
  const projectedMissStreak = missedTargetThisSeason ? (state.contractMissStreak ?? 0) + 1 : 0;
  const rawDismissed = projectedMissStreak >= 2;
  const dismissedByTeam = rawDismissed && !isCasual;
  const casualWarningOnly = rawDismissed && isCasual;

  const isBottomThreeRaw = curIdx > 0 && playerRank > Math.max(1, standings.length - 3);
  const forcedRelegation = isBottomThreeRaw && !isCasual;
  const casualRelegationWarning = isBottomThreeRaw && isCasual;

  const teamRelNow = state.player.stats.relacaoEquipe ?? 60;
  const clauseActive = state.contractHasExitClause !== false;
  const exitClauseTriggered =
    Boolean(state.flags['exit_clause_active']) ||
    teamRelNow < 25 ||
    dismissedByTeam ||
    forcedRelegation ||
    (clauseActive && (playerRank > targetPosContract + 4 || (targetPosContract <= 5 && teamRank > 6))) ||
    (isVeteranBottomOnly && !isBottomHalfInTier(currentTeam));

  if (state.signedPlayerPreContract && !dismissedByTeam && !forcedRelegation) {
    const pre = state.signedPlayerPreContract;
    const preTeam = state.teams.find((t) => t.id === pre.teamId);
    if (preTeam) {
      return [
        {
          ...pre,
          carRating: preTeam.carRating,
          isPreContract: true,
          contractReason: `Pré-contrato assinado durante ${state.year} — apresentação imediata para ${state.year + 1}.`,
          managerNote: `Acordo vinculante firmado com a ${preTeam.shortName}! Basta assinar a transição para iniciar ${state.year + 1}.`,
        },
      ];
    }
  }

  if (state.player.contractYearsLeft > 1 && !exitClauseTriggered) {
    return [
      {
        id: `offer_${currentTeam.id}_${state.year}_cont`,
        teamId: currentTeam.id,
        tier: currentTeam.tier,
        teamName: currentTeam.name,
        teamColor: currentTeam.primaryColor,
        carRating: currentTeam.carRating,
        salary: state.player.salary,
        years: state.player.contractYearsLeft - 1,
        role: state.player.role,
        winBonus: state.contractWinBonus ?? Math.round(state.player.salary * 0.03),
        targetPosition: targetPosContract,
        hasExitClause: clauseActive,
        exitClause: !clauseActive
          ? 'Sem cláusula de saída antecipada'
          : targetPosContract <= 5
            ? 'Liberação se carro ficar fora do Top 6 construtores'
            : `Liberação se terminar abaixo de Top ${targetPosContract + 4}`,
        exitClauseActive: false,
        isSecretMeeting: false,
        managerNote: `Contrato multianual vigente (${state.player.contractYearsLeft - 1} ano(s) restante(s)) — a ${currentTeam.shortName} exige continuidade.`,
      },
    ];
  }

  // Shorter junior ladder: promotion threshold + minimum age of next tier
  const promotionThresholds: Partial<Record<Tier, number>> = {
    KART: 7,
    F4: 8,
    F3: 9,
    F2: 8,
  };
  const nextTier = curIdx < tierOrder.length - 1 ? tierOrder[curIdx + 1] : undefined;
  const promoMaxRank = promotionThresholds[state.tier];
  const canPromote =
    !isVeteranBottomOnly &&
    !dismissedByTeam &&
    !forcedRelegation &&
    Boolean(nextTier) &&
    promoMaxRank !== undefined &&
    playerRank <= promoMaxRank &&
    nextAge >= TIER_CONFIG[nextTier!].minAge;

  const isDominantChampion =
    Boolean(state.flags['dominant_champ_year']) ||
    (playerRank === 1 && standings.length >= 2 && standings[0].points - standings[1].points >= 65);

  const prevTier = curIdx > 0 ? tierOrder[curIdx - 1] : undefined;

  const eligibleTiers: Tier[] = [state.tier];
  if (canPromote && nextTier) {
    eligibleTiers.push(nextTier);
  }
  if (forcedRelegation && prevTier && !isVeteranBottomOnly) {
    eligibleTiers.push(prevTier);
  }

  const isTopF1Allowed = (t: TeamData) => {
    if (t.tier !== 'F1' || t.carRating < 88) return true;
    if (isVeteranBottomOnly || dismissedByTeam || forcedRelegation) return false;
    return (
      (state.tier === 'F2' && isDominantChampion) ||
      (state.tier === 'F1' && playerRank <= 10 && rep >= 70)
    );
  };

  let candidateTeams = state.teams.filter((t) => eligibleTiers.includes(t.tier) && isTopF1Allowed(t));
  if (isVeteranBottomOnly || forcedRelegation) {
    candidateTeams = candidateTeams.filter((t) =>
      forcedRelegation
        ? t.tier === prevTier || (t.tier === state.tier && isBottomHalfInTier(t))
        : t.tier === state.tier && isBottomHalfInTier(t)
    );
  }

  const sortedTeams = [...candidateTeams].sort((a, b) => {
    const aPromo = a.tier === nextTier ? 30 : a.tier === prevTier ? -20 : 0;
    const bPromo = b.tier === nextTier ? 30 : b.tier === prevTier ? -20 : 0;
    return bPromo + b.carRating + rep * 0.1 - (aPromo + a.carRating + rep * 0.1);
  });

  const pickedTeams: TeamData[] = [];
  if (!dismissedByTeam && (!forcedRelegation || isBottomHalfInTier(currentTeam)) && (!isVeteranBottomOnly || isBottomHalfInTier(currentTeam))) {
    pickedTeams.push(currentTeam);
  }

  // Confirmed player-interest rumor turns into a real offer in the next window
  if (state.playerInterestRumorTeamId && !dismissedByTeam && !forcedRelegation) {
    const rumorTeam = state.teams.find((t) => t.id === state.playerInterestRumorTeamId);
    if (rumorTeam && !pickedTeams.some((p) => p.id === rumorTeam.id) && isTopF1Allowed(rumorTeam)) {
      pickedTeams.push(rumorTeam);
    }
  }

  // Promotion friction: offer mid/backmarker teams below median; dominant champ may get 1 upper-tier offer (not #1 car)
  if (canPromote && nextTier) {
    const nextAsc = state.teams
      .filter((t) => t.tier === nextTier)
      .sort((a, b) => a.carRating - b.carRating);
    if (nextAsc.length > 0) {
      const midIdx = Math.floor(nextAsc.length / 2);
      const medianCar = nextAsc[midIdx].carRating;
      const belowMedianDesc = nextAsc
        .filter((t, idx) => t.carRating < medianCar || idx < midIdx)
        .filter((t) => t.id !== nextAsc[nextAsc.length - 1].id)
        .reverse();

      if (belowMedianDesc.length > 0 && !pickedTeams.some((p) => p.id === belowMedianDesc[0].id)) {
        pickedTeams.push(belowMedianDesc[0]);
      }
      if (belowMedianDesc.length > 1 && playerRank <= 3 && !pickedTeams.some((p) => p.id === belowMedianDesc[1].id)) {
        pickedTeams.push(belowMedianDesc[1]);
      }

      if (isDominantChampion && nextAsc.length >= 3) {
        const topIdx = Math.max(0, nextAsc.length - 3);
        const topCandidate = nextAsc[topIdx];
        if (topCandidate && !pickedTeams.some((p) => p.id === topCandidate.id)) {
          pickedTeams.push(topCandidate);
        }
      }
    }
  }

  // Ensure relegation offer if finished in bottom 3 (non-Casual)
  if (forcedRelegation && prevTier && !isVeteranBottomOnly) {
    const relCandidate = sortedTeams.find((t) => t.tier === prevTier);
    if (relCandidate && !pickedTeams.some((p) => p.id === relCandidate.id)) {
      pickedTeams.push(relCandidate);
    }
  }

  for (const t of sortedTeams) {
    if (pickedTeams.length >= 4) break;
    if (t.tier === nextTier) continue;
    if (dismissedByTeam && t.id === currentTeam.id) continue;
    if (!pickedTeams.some((p) => p.id === t.id)) {
      pickedTeams.push(t);
    }
  }

  if (pickedTeams.length === 0 && sortedTeams.length > 0) {
    pickedTeams.push(...sortedTeams.slice(0, 3));
  }

  const offers: ContractOffer[] = [];
  pickedTeams.forEach((team, idx) => {
    const isPromotion = team.tier === nextTier;
    const baseSalary =
      team.tier === 'KART'
        ? 8
        : team.tier === 'F4'
          ? 45
          : team.tier === 'F3'
            ? 200
            : team.tier === 'F2'
              ? 600
              : Math.round(800 + Math.max(0, team.carRating - 75) * 200 + rep * 15);

    const traitMult = state.player.traits.includes('Piloto de Ouro') ? 1.2 : 1;
    const perfMult = Math.max(0.75, 1.3 - playerRank * 0.045);
    const isRenewal = team.id === currentTeam.id;
    const strainedTeamRel = isRenewal && teamRelNow < 30;
    const casualPenalty = isRenewal && (casualWarningOnly || casualRelegationWarning) ? 0.85 : 1;
    const relSalaryMult = strainedTeamRel ? 0.85 : 1;
    const diffSalaryMult = state.difficulty === 'Lenda' ? 1.3 : 1;
    const salary = Math.round(
      baseSalary * traitMult * perfMult * relSalaryMult * casualPenalty * diffSalaryMult * (0.92 + rng() * 0.16)
    );

    const baseRole: ContractOffer['role'] =
      playerRank <= 2 || rep >= 78
        ? 'Primeiro Piloto'
        : team.carRating >= 88 && state.tier !== team.tier
          ? 'Segundo Piloto'
          : 'Igualdade';
    const role: ContractOffer['role'] =
      strainedTeamRel || (isRenewal && (casualWarningOnly || casualRelegationWarning))
        ? baseRole === 'Primeiro Piloto'
          ? 'Igualdade'
          : 'Segundo Piloto'
        : baseRole;

    const targetPos = Math.max(1, Math.min(15, Math.round(22 - team.carRating * 0.2)));
    const isFromRumor = state.playerInterestRumorTeamId === team.id;
    const isSecret = idx > 0 && (state.flags['secret_meeting_done'] || isFromRumor || rng() > 0.72);
    const contractReason = dismissedByTeam
      ? `Demitido da ${currentTeam.shortName} após ${projectedMissStreak} temporadas abaixo da meta.`
      : casualWarningOnly
        ? `Aviso da diretoria (modo Casual): 2 metas perdidas — renovação piorada sem demissão.`
        : forcedRelegation
          ? `Rebaixamento/vaga de fundo após terminar entre os 3 últimos.`
          : casualRelegationWarning
            ? `Aviso (modo Casual): resultado nos 3 últimos gerou oferta de renovação reduzida.`
            : isFromRumor
              ? `Interesse confirmado dos rumores de transferência!`
              : undefined;

    offers.push({
      id: `offer_${team.id}_${state.year}`,
      teamId: team.id,
      tier: team.tier,
      teamName: team.name,
      teamColor: team.primaryColor,
      carRating: team.carRating,
      salary,
      // Junior tiers & promotion offers ALWAYS come with 1-year contract (no prison on junior ladder!)
      years: team.tier !== 'F1' || isPromotion ? 1 : 1 + Math.floor(rng() * 3),
      role,
      winBonus: Math.round(salary * 0.03),
      targetPosition: targetPos,
      exitClause: targetPos <= 5 ? 'Liberação se carro ficar fora do Top 6 construtores' : 'Saída livre após 1 temporada',
      exitClauseActive: Boolean(state.flags['exit_clause_active']) || teamRelNow < 25,
      isSecretMeeting: isSecret,
      contractReason,
      managerNote: isVeteranBottomOnly
        ? `Aos ${nextAge} anos, a ${team.shortName} oferece experiência e vaga sólida no pelotão intermediário/fundo.`
        : isFromRumor
          ? `A ${team.shortName} cumpriu o rumor de mercado e formalizou proposta oficial!`
          : casualWarningOnly || casualRelegationWarning
            ? `Aviso no modo Casual: a ${team.shortName} manteve sua vaga, mas cortou o salário em 15% e rebaixou seu status.`
            : strainedTeamRel
              ? `A relação interna com a ${team.shortName} está desgastada: oferta de renovação reduzida e status piorado.`
              : isSecret
                ? `Reunião confidencial! A ${team.shortName} quer fechar antes do anúncio oficial.`
                : team.id === currentTeam.id
                  ? `A ${team.shortName} conhece seu trabalho e quer continuidade.`
                  : team.tier === prevTier
                    ? `Vaga garantida para reconstruir confiança na ${team.tier} com a ${team.shortName}.`
                    : isPromotion
                      ? `Contrato de 1 ano para provar valor na ${team.tier} com a ${team.shortName} sem ficar preso.`
                      : `Proposta sólida para correr na ${team.tier} com a ${team.shortName}.`,
    });
  });

  // Always offer a Test/Reserve seat when dismissed or relegated so player NEVER gets game over / softlocked
  if ((dismissedByTeam || forcedRelegation || offers.length === 0) && !isCasual) {
    const reservePool = state.teams
      .filter((t) => t.tier === state.tier)
      .sort((a, b) => a.carRating - b.carRating);
    const reserveTeam = reservePool[0] ?? currentTeam;
    const reserveSalary = Math.max(5, Math.round((reserveTeam.tier === 'F1' ? 420 : reserveTeam.tier === 'F2' ? 180 : 60) * (state.difficulty === 'Lenda' ? 1.3 : 1)));
    offers.push({
      id: `offer_reserve_${reserveTeam.id}_${state.year}`,
      teamId: reserveTeam.id,
      tier: reserveTeam.tier,
      teamName: `${reserveTeam.name} (Reserva)`,
      teamColor: reserveTeam.primaryColor,
      carRating: reserveTeam.carRating,
      salary: reserveSalary,
      years: 1,
      role: 'Segundo Piloto',
      winBonus: Math.round(reserveSalary * 0.05),
      targetPosition: Math.min(20, Math.max(10, Math.round(22 - reserveTeam.carRating * 0.16))),
      exitClause: 'Livre após 1 temporada como reserva',
      isReserve: true,
      contractReason: 'Contrato de Piloto de Testes / Reserva (chance de substituir em 2–3 etapas e se reconstruir).',
      managerNote: `Sem vaga titular imediata? A ${reserveTeam.shortName} oferece vaga de Piloto de Testes/Reserva para manter você no paddock.`,
    });
  }

  return offers;
}

export function getDriverStandings(state: CareerState, tierFilter?: Tier) {
  const targetTier = tierFilter ?? state.tier;
  const tierDrivers = getActiveTierDrivers(state, targetTier);

  // Countback tiebreakers (wins & podiums in the tier's season results) (1.11)
  const winsCount = new Map<string, number>();
  const podiumsCount = new Map<string, number>();
  state.seasonResults.forEach((r) => {
    if (r.tier !== targetTier) return;
    if (r.standingsSnapshot && r.standingsSnapshot.length > 0) {
      r.standingsSnapshot.forEach((snap) => {
        if (snap.pos === 1) winsCount.set(snap.driverId, (winsCount.get(snap.driverId) ?? 0) + 1);
        if (snap.pos <= 3) podiumsCount.set(snap.driverId, (podiumsCount.get(snap.driverId) ?? 0) + 1);
      });
    } else if (r.podium && r.podium.length > 0) {
      r.podium.forEach((p) => {
        if (p.pos === 1) winsCount.set(p.driverId, (winsCount.get(p.driverId) ?? 0) + 1);
        if (p.pos <= 3) podiumsCount.set(p.driverId, (podiumsCount.get(p.driverId) ?? 0) + 1);
      });
    }
  });

  return tierDrivers
    .map((driver) => ({
      driver,
      team: state.teams.find((t) => t.id === driver.teamId),
      points: state.driverPoints[driver.id] ?? 0,
      wins: winsCount.get(driver.id) ?? 0,
      podiums: podiumsCount.get(driver.id) ?? 0,
    }))
    .sort((a, b) => {
      if (b.points !== a.points) return b.points - a.points;
      if (b.wins !== a.wins) return b.wins - a.wins;
      if (b.podiums !== a.podiums) return b.podiums - a.podiums;
      return b.driver.rating - a.driver.rating;
    });
}

export function getTeamStandings(state: CareerState, tierFilter?: Tier) {
  const targetTier = tierFilter ?? state.tier;
  const tierTeams = state.teams.filter((t) => t.tier === targetTier);

  // Countback tiebreakers (wins & podiums in the tier's season results)
  const driverTeamMap = new Map(state.drivers.map((d) => [d.id, d.teamId]));
  const winsCount = new Map<string, number>();
  const podiumsCount = new Map<string, number>();
  state.seasonResults.forEach((r) => {
    if (r.tier !== targetTier) return;
    if (r.standingsSnapshot && r.standingsSnapshot.length > 0) {
      r.standingsSnapshot.forEach((snap) => {
        const tId = driverTeamMap.get(snap.driverId);
        if (!tId) return;
        if (snap.pos === 1) winsCount.set(tId, (winsCount.get(tId) ?? 0) + 1);
        if (snap.pos <= 3) podiumsCount.set(tId, (podiumsCount.get(tId) ?? 0) + 1);
      });
    } else if (r.podium && r.podium.length > 0) {
      r.podium.forEach((p) => {
        const tId = driverTeamMap.get(p.driverId);
        if (!tId) return;
        if (p.pos === 1) winsCount.set(tId, (winsCount.get(tId) ?? 0) + 1);
        if (p.pos <= 3) podiumsCount.set(tId, (podiumsCount.get(tId) ?? 0) + 1);
      });
    }
  });

  return tierTeams
    .map((team) => ({
      team,
      points: state.teamPoints[team.id] ?? 0,
      wins: winsCount.get(team.id) ?? 0,
      podiums: podiumsCount.get(team.id) ?? 0,
    }))
    .sort((a, b) => {
      if (b.points !== a.points) return b.points - a.points;
      if (b.wins !== a.wins) return b.wins - a.wins;
      if (b.podiums !== a.podiums) return b.podiums - a.podiums;
      return b.team.carRating - a.team.carRating;
    });
}

const ROOKIE_FIRST_NAMES = [
  'Lorenzo', 'Thiago', 'Matias', 'Callum', 'Sebastien', 'Diego', 'Niko', 'Kieran', 'Anton', 'Joao',
  'Sander', 'Valerio', 'Ciro', 'Damian', 'Lukas', 'Toby', 'Roman', 'Mateo', 'Maxime', 'Kenji',
  'Arvid', 'Freddie', 'Breno', 'Victor', 'Mikkel', 'Julian', 'Tommaso', 'Dario', 'Alex', 'Oscar',
  'Rayan', 'Caio', 'Pietro', 'Nico', 'Gilles', 'Emiliano',
];
const ROOKIE_LAST_NAMES = [
  'Barrichello', 'Fittipaldi', 'Rossi', 'Schumacher', 'Grosjean', 'Villeneuve', 'Montoya', 'Kovalainen',
  'Fisichella', 'Massa', 'Kobayashi', 'Magnussen', 'Vandoorne', 'Wehrlein', 'Giovinazzi', 'Latifi',
  'Vesti', 'Pourchaire', 'Drugovich', 'Crawford', 'Browning', 'Marti', 'Minì', 'Beganovic',
  'Tsolov', 'Dunne', 'Slater', 'Lindblad', 'Goethe', 'Fornaroli', 'Camara', 'Albuquerque',
  'Sato', 'Moreira', 'Almeida', 'Fontana', 'Richter', 'Dupont',
];
const ROOKIE_NATIONALITIES = [
  { nat: 'Brasil', flag: '🇧🇷' },
  { nat: 'Itália', flag: '🇮🇹' },
  { nat: 'Reino Unido', flag: '🇬🇧' },
  { nat: 'França', flag: '🇫🇷' },
  { nat: 'Alemanha', flag: '🇩🇪' },
  { nat: 'Espanha', flag: '🇪🇸' },
  { nat: 'Países Baixos', flag: '🇳🇱' },
  { nat: 'Japão', flag: '🇯🇵' },
  { nat: 'Argentina', flag: '🇦🇷' },
  { nat: 'Suécia', flag: '🇸🇪' },
  { nat: 'Portugal', flag: '🇵🇹' },
  { nat: 'Austrália', flag: '🇦🇺' },
];

function createUniqueRookie(params: {
  tier: Tier;
  teamId: string;
  carRating: number;
  year: number;
  drivers: AIDriver[];
  rng: () => number;
}): AIDriver {
  const { tier, teamId, carRating, year, drivers, rng } = params;
  const usedIds = new Set(drivers.map((d) => d.id));
  const usedNames = new Set(drivers.map((d) => d.name.toLowerCase()));
  const usedNumbersInTier = new Set(
    drivers.filter((d) => d.tier === tier && !d.retired && !d.isFreeAgent).map((d) => d.number)
  );

  let seq = 1;
  let id = `rookie_${year}_${tier.toLowerCase()}_${seq}`;
  while (usedIds.has(id)) {
    seq++;
    id = `rookie_${year}_${tier.toLowerCase()}_${seq}`;
  }

  let fn = ROOKIE_FIRST_NAMES[Math.floor(rng() * ROOKIE_FIRST_NAMES.length)];
  let ln = ROOKIE_LAST_NAMES[Math.floor(rng() * ROOKIE_LAST_NAMES.length)];
  let fullName = `${fn} ${ln}`;
  let nameTries = 0;
  while (usedNames.has(fullName.toLowerCase()) && nameTries < 1500) {
    nameTries++;
    fn = ROOKIE_FIRST_NAMES[(nameTries * 7 + Math.floor(rng() * 13)) % ROOKIE_FIRST_NAMES.length];
    ln = ROOKIE_LAST_NAMES[(nameTries * 11 + Math.floor(rng() * 17)) % ROOKIE_LAST_NAMES.length];
    fullName = `${fn} ${ln}`;
  }

  let num = Math.floor(rng() * 98) + 2;
  let numTries = 0;
  while (usedNumbersInTier.has(num) && numTries < 100) {
    numTries++;
    num = (num % 98) + 2;
  }

  const nat = ROOKIE_NATIONALITIES[Math.floor(rng() * ROOKIE_NATIONALITIES.length)];
  const baseByTier: Record<Tier, number> = { KART: 38, F4: 48, F3: 58, F2: 68, F1: 77 };
  const baseRat = Math.max(
    baseByTier[tier],
    Math.min(84, Math.round((carRating + baseByTier[tier]) / 2 + (rng() - 0.5) * 4))
  );
  const ageByTier: Record<Tier, number> = { KART: 14, F4: 15, F3: 17, F2: 19, F1: 20 };
  const rookieAge = ageByTier[tier] + Math.floor(rng() * 2);
  const aiProfile = buildRookieAIProfile({
    id,
    age: rookieAge,
    tier,
    baseRating: baseRat,
    rng,
  });

  return {
    id,
    name: fullName,
    surname: ln,
    number: num,
    nationality: nat.nat,
    flag: nat.flag,
    age: rookieAge,
    teamId,
    tier,
    rating: baseRat,
    racecraft: Math.max(35, baseRat + Math.round((rng() - 0.5) * 4)),
    wetSkill: aiProfile.wetSkill,
    consistency: aiProfile.consistency,
    aggression: aiProfile.aggression,
    experience: aiProfile.experience,
    tyreManagement: aiProfile.tyreManagement,
    qualifyingPace: aiProfile.qualifyingPace,
    pressureComposure: aiProfile.pressureComposure,
    archetype: aiProfile.archetype,
    salary: tier === 'KART' ? 5 : tier === 'F4' ? 35 : tier === 'F3' ? 180 : tier === 'F2' ? 520 : 1200,
    contractYears: 1,
    potential: Math.min(97, baseRat + 12 + Math.floor(rng() * 6)),
    retired: false,
    isFreeAgent: false,
  };
}

export function validateCareerIntegrity(state: CareerState): string[] {
  const violations: string[] = [];
  const driverMap = new Map(state.drivers.map((d) => [d.id, d]));
  const seatCountByDriver = new Map<string, number>();

  state.teams.forEach((team) => {
    if (team.drivers.length !== 2) {
      violations.push(`Equipe ${team.id} (${team.tier}) possui ${team.drivers.length} pilotos (esperado 2).`);
    }
    team.drivers.forEach((dId) => {
      seatCountByDriver.set(dId, (seatCountByDriver.get(dId) ?? 0) + 1);
      const drv = driverMap.get(dId);
      if (!drv) {
        violations.push(`Equipe ${team.id} referencia piloto inexistente ${dId}.`);
        return;
      }
      if (drv.retired) {
        violations.push(`Piloto aposentado ${drv.id} ainda ocupa assento em ${team.id}.`);
      }
      if (drv.isFreeAgent) {
        violations.push(`Piloto ${drv.id} marcado como free agent mas está em ${team.id}.`);
      }
      if (drv.teamId !== team.id) {
        violations.push(`Piloto ${drv.id} em ${team.id} possui teamId=${drv.teamId}.`);
      }
      if (drv.tier !== team.tier) {
        violations.push(`Piloto ${drv.id} em ${team.id} (${team.tier}) possui tier=${drv.tier}.`);
      }
    });
  });

  seatCountByDriver.forEach((count, dId) => {
    if (count > 1) {
      violations.push(`Piloto ${dId} aparece em ${count} assentos simultaneamente.`);
    }
  });

  state.drivers.forEach((drv) => {
    if (drv.retired) {
      if (drv.isFreeAgent) {
        violations.push(`Piloto aposentado ${drv.id} está marcado como free agent.`);
      }
      if (drv.teamId) {
        violations.push(`Piloto aposentado ${drv.id} ainda possui teamId=${drv.teamId}.`);
      }
    } else if (!drv.isFreeAgent && !seatCountByDriver.has(drv.id)) {
      violations.push(`Piloto ativo ${drv.id} (${drv.tier}) está sem equipe e sem isFreeAgent=true.`);
    }
  });

  const tiers: Tier[] = ['KART', 'F4', 'F3', 'F2', 'F1'];
  tiers.forEach((tier) => {
    const active = getActiveTierDrivers(state, tier);
    const expected = TIER_CONFIG[tier].gridSize;
    if (active.length !== expected) {
      violations.push(`Grid da ${tier} tem ${active.length} pilotos ativos (esperado ${expected}).`);
    }
    const seenNames = new Set<string>();
    const seenNumbers = new Set<number>();
    active.forEach((d) => {
      const lower = d.name.toLowerCase();
      if (seenNames.has(lower)) {
        violations.push(`Nome duplicado na ${tier}: ${d.name}.`);
      }
      seenNames.add(lower);
      if (seenNumbers.has(d.number)) {
        violations.push(`Número duplicado na ${tier}: #${d.number}.`);
      }
      seenNumbers.add(d.number);
    });
  });

  const playerDrv = driverMap.get(state.player.id);
  if (!playerDrv) {
    violations.push(`Jogador ${state.player.id} ausente em state.drivers.`);
  } else {
    if (playerDrv.tier !== state.tier) {
      violations.push(`Jogador ${state.player.id} possui tier=${playerDrv.tier} (esperado ${state.tier}).`);
    }
    const playerTeam = state.teams.find((t) => t.id === playerDrv.teamId);
    if (!playerTeam || playerTeam.tier !== state.tier || !playerTeam.drivers.includes(state.player.id)) {
      violations.push(`Jogador ${state.player.id} não está alocado em equipe válida da ${state.tier}.`);
    }
  }

  return violations;
}

function runMarketCascadeAndRepair(
  teams: TeamData[],
  drivers: AIDriver[],
  playerId: string,
  year: number,
  rng: () => number
): { teams: TeamData[]; drivers: AIDriver[] } {
  const driverMap = new Map(drivers.map((d) => [d.id, d]));

  // Clean invalid, retired, or duplicate team seats first
  const seenSeatDriver = new Set<string>();
  teams.forEach((t) => {
    const clean: string[] = [];
    for (const id of t.drivers) {
      const drv = driverMap.get(id);
      if (!drv || drv.retired || seenSeatDriver.has(id) || clean.length >= 2) continue;
      seenSeatDriver.add(id);
      drv.teamId = t.id;
      drv.tier = t.tier;
      drv.isFreeAgent = false;
      clean.push(id);
    }
    t.drivers = clean;
  });

  // Any remaining active non-seated drivers become free agents
  drivers.forEach((d) => {
    if (d.retired) {
      d.teamId = '';
      d.isFreeAgent = false;
    } else if (!seenSeatDriver.has(d.id)) {
      d.teamId = '';
      d.isFreeAgent = true;
    }
  });

  // Fill vacancies top-to-bottom so lower-tier promotions cascade cleanly
  const topToBottom: Tier[] = ['F1', 'F2', 'F3', 'F4', 'KART'];
  const belowMap: Record<Tier, Tier | null> = {
    F1: 'F2',
    F2: 'F3',
    F3: 'F4',
    F4: 'KART',
    KART: null,
  };

  topToBottom.forEach((tier) => {
    const tierTeams = teams.filter((t) => t.tier === tier);
    const belowTier = belowMap[tier];

    tierTeams.forEach((team) => {
      while (team.drivers.length < 2) {
        // 1. Free agent of this tier
        const fa = drivers
          .filter((d) => !d.retired && !d.isPlayer && d.isFreeAgent && d.tier === tier)
          .sort((a, b) => b.rating - a.rating)[0];

        if (fa) {
          fa.isFreeAgent = false;
          fa.teamId = team.id;
          fa.tier = tier;
          team.drivers.push(fa.id);
          continue;
        }

        // 2. Best active driver from tier below (removed from old team!)
        if (belowTier) {
          const belowTeams = teams.filter((bt) => bt.tier === belowTier);
          const candidate = drivers
            .filter(
              (d) =>
                !d.retired &&
                !d.isPlayer &&
                !d.isFreeAgent &&
                d.tier === belowTier &&
                belowTeams.some((bt) => bt.drivers.includes(d.id))
            )
            .sort((a, b) => b.rating + b.potential * 0.2 - (a.rating + a.potential * 0.2))[0];

          if (candidate) {
            belowTeams.forEach((bt) => {
              bt.drivers = bt.drivers.filter((id) => id !== candidate.id);
            });
            candidate.tier = tier;
            candidate.teamId = team.id;
            candidate.isFreeAgent = false;
            candidate.rating =
              tier === 'F1'
                ? Math.max(77, Math.min(candidate.potential, candidate.rating + 6))
                : Math.min(candidate.potential, candidate.rating + 4);
            team.drivers.push(candidate.id);
            continue;
          }
        }

        // 3. Generate unique rookie
        const rookie = createUniqueRookie({
          tier,
          teamId: team.id,
          carRating: team.carRating,
          year,
          drivers,
          rng,
        });
        drivers.push(rookie);
        team.drivers.push(rookie.id);
      }
    });
  });

  // Deduplicate active names and numbers within each tier (preserving player)
  const tiers: Tier[] = ['KART', 'F4', 'F3', 'F2', 'F1'];
  tiers.forEach((tier) => {
    const tierTeamIds = new Set(teams.filter((t) => t.tier === tier).map((t) => t.id));
    const seatedInTier = drivers.filter(
      (d) => !d.retired && !d.isFreeAgent && d.tier === tier && tierTeamIds.has(d.teamId)
    );
    // Process player first so player keeps their chosen name & number
    seatedInTier.sort((a, b) => (a.id === playerId ? -1 : b.id === playerId ? 1 : 0));

    const usedNames = new Set<string>();
    const usedNumbers = new Set<number>();

    seatedInTier.forEach((drv) => {
      if (usedNames.has(drv.name.toLowerCase()) && !drv.isPlayer) {
        let tries = 0;
        let fn = drv.name.split(' ')[0];
        let ln = drv.surname;
        while (usedNames.has(`${fn} ${ln}`.toLowerCase()) && tries < 1000) {
          tries++;
          fn = ROOKIE_FIRST_NAMES[(tries * 5) % ROOKIE_FIRST_NAMES.length];
          ln = ROOKIE_LAST_NAMES[(tries * 9) % ROOKIE_LAST_NAMES.length];
        }
        drv.name = `${fn} ${ln}`;
        drv.surname = ln;
      }
      usedNames.add(drv.name.toLowerCase());

      if (usedNumbers.has(drv.number) && !drv.isPlayer) {
        let n = 2;
        while (usedNumbers.has(n) && n < 99) n++;
        drv.number = n;
      }
      usedNumbers.add(drv.number);
    });
  });

  return { teams, drivers };
}

function applyAITierTransfers(
  state: CareerState,
  teams: TeamData[],
  drivers: AIDriver[],
  playerTier: Tier,
  driverPoints: Record<string, number>,
  targetYear: number,
  rng: () => number
): { notes: string[]; records: TransferRecord[] } {
  const transferNotes: string[] = [];
  const records: TransferRecord[] = [];
  const driverMap = new Map(drivers.map((d) => [d.id, d]));
  const tiersToSwap: Tier[] = playerTier === 'F1' ? ['F1', 'F2'] : ['F1', playerTier];

  tiersToSwap.forEach((tier) => {
    const ctx = buildMarketContext({ ...state, teams, drivers, driverPoints }, tier);
    const tierTeams = teams.filter((t) => t.tier === tier);
    const tierTeamsDesc = [...tierTeams].sort((a, b) => b.carRating - a.carRating);
    if (tierTeamsDesc.length < 4) return;

    const half = Math.floor(tierTeamsDesc.length / 2);
    const upperTeams = tierTeamsDesc.slice(0, half);
    const lowerTeams = tierTeamsDesc.slice(half);

    // Evaluate heated/underperforming upper-half seats (respecting multi-year contracts unless severe)
    const upperCandidates: { driver: AIDriver; team: TeamData; slot: number; heat: number; reason: string }[] = [];
    upperTeams.forEach((team) => {
      team.drivers.forEach((dId, slot) => {
        const drv = driverMap.get(dId);
        if (drv && !drv.isPlayer && !drv.retired && !drv.isFreeAgent && drv.tier === tier) {
          const h = evaluateDriverSeatHeat(drv, team, tierTeams, ctx);
          // Protect drivers with long active contracts unless seat heat is critical
          const protectedLong = drv.contractYears >= 2 && h.heat < 70;
          if (!protectedLong) {
            upperCandidates.push({ driver: drv, team, slot, heat: h.heat, reason: h.reason });
          }
        }
      });
    });

    const lowerCandidates: { driver: AIDriver; team: TeamData; slot: number; evalScore: number; mainFactor: string }[] = [];
    lowerTeams.forEach((team) => {
      team.drivers.forEach((dId, slot) => {
        const drv = driverMap.get(dId);
        if (drv && !drv.isPlayer && !drv.retired && !drv.isFreeAgent && drv.tier === tier) {
          const ev = scoreDriverForTeam(drv, upperTeams[0] ?? team, ctx);
          lowerCandidates.push({ driver: drv, team, slot, evalScore: ev.score, mainFactor: ev.mainFactor });
        }
      });
    });

    if (upperCandidates.length === 0 || lowerCandidates.length === 0) return;

    upperCandidates.sort((a, b) => b.heat - a.heat); // hottest seat first
    const falling = upperCandidates[0];

    // Check competing bidders for the best rising candidate (realistic bidding war!)
    const rankedRising = [...lowerCandidates]
      .sort((a, b) => {
        const ea = scoreDriverForTeam(a.driver, falling.team, ctx).score;
        const eb = scoreDriverForTeam(b.driver, falling.team, ctx).score;
        return eb - ea;
      });
    const rising = rankedRising[0];
    if (!falling || !rising) return;

    const topEval = scoreDriverForTeam(rising.driver, falling.team, ctx);
    const fallingEval = scoreDriverForTeam(falling.driver, falling.team, ctx);
    if (topEval.score < fallingEval.score - 4 && falling.heat < 60) return;

    const competingTeam = upperTeams.find((t) => t.id !== falling.team.id && t.carRating >= falling.team.carRating - 4);
    const offeredSalary = estimateFairSalaryK(rising.driver, tier, falling.team);
    const accept = evaluateDriverAcceptance({
      driver: rising.driver,
      offerTeam: falling.team,
      currentTeam: rising.team,
      offeredSalaryK: offeredSalary,
      offeredRole: rising.driver.rating >= 87 ? 'Primeiro Piloto' : 'Igualdade',
      isPromotion: false,
      rng,
    });

    if (!accept.accepted) {
      if (tier === 'F1') {
        records.push({
          id: `tr_ref_end_${targetYear}_${rising.driver.id}`,
          year: targetYear,
          tier,
          kind: 'recusa',
          driverId: rising.driver.id,
          driverName: rising.driver.name,
          fromTeamId: rising.team.id,
          fromTeamName: rising.team.shortName,
          toTeamId: falling.team.id,
          toTeamName: falling.team.shortName,
          reason: accept.reason,
          headline: `${rising.driver.name} recusou a ${falling.team.shortName}`,
        });
        transferNotes.push(`Negociação frustrada: ${rising.driver.name} ${accept.reason}.`);
      }
      return;
    }

    // Direct seat swap preserving all team/driver invariants
    falling.team.drivers[falling.slot] = rising.driver.id;
    rising.team.drivers[rising.slot] = falling.driver.id;
    rising.driver.teamId = falling.team.id;
    rising.driver.salary = offeredSalary;
    rising.driver.contractYears = tier === 'F1' ? 2 : 1;
    falling.driver.teamId = rising.team.id;
    falling.driver.contractYears = 1;

    if (tier === 'F1') {
      const hasDispute = Boolean(competingTeam && rng() < 0.55);
      const reason = hasDispute && competingTeam
        ? `Disputa vencida sobre a ${competingTeam.shortName} (${topEval.mainFactor}); ${falling.driver.surname} saiu por ${falling.reason}.`
        : `${topEval.mainFactor}; ${falling.driver.surname} deixou a vaga por ${falling.reason}.`;
      const headline = hasDispute && competingTeam
        ? `${falling.team.shortName} supera ${competingTeam.shortName} e fecha com ${rising.driver.name}`
        : `${rising.driver.name} assume vaga na ${falling.team.shortName} em ${targetYear}`;
      records.push({
        id: `tr_end_${targetYear}_${rising.driver.id}`,
        year: targetYear,
        tier,
        kind: hasDispute ? 'disputa' : falling.heat >= 62 ? 'demissao' : 'transferencia',
        driverId: rising.driver.id,
        driverName: rising.driver.name,
        fromTeamId: rising.team.id,
        fromTeamName: rising.team.shortName,
        toTeamId: falling.team.id,
        toTeamName: falling.team.shortName,
        competingTeamName: hasDispute ? competingTeam?.shortName : undefined,
        salary: offeredSalary,
        reason,
        headline,
      });
      transferNotes.push(
        `${headline}. ${falling.driver.name} segue para a ${rising.team.shortName} (${falling.reason}).`
      );
    }
  });

  return { notes: transferNotes, records };
}

const PHYSICAL_DECAY_SKILLS: { key: SkillKey; label: string }[] = [
  { key: 'largada', label: 'Reflexo / Largada' },
  { key: 'racecraft', label: 'Consistência / Racecraft' },
  { key: 'resistencia', label: 'Resistência Física' },
];

export function finalizeSeasonAndAdvance(
  state: CareerState,
  chosenOffer: ContractOffer
): CareerState {
  const standings = getDriverStandings(state);
  const teamStandings = getTeamStandings(state);
  const playerRank = Math.max(1, standings.findIndex((s) => s.driver.id === state.player.id) + 1);
  const playerPts = state.driverPoints[state.player.id] ?? 0;
  const currentTeam = getPlayerTeam(state);

  const wins = state.seasonResults.filter((r) => r.finishPos === 1).length;
  const podiums = state.seasonResults.filter((r) => r.finishPos <= 3).length;
  const poles = state.seasonResults.filter((r) => r.pole).length;
  const fastestLaps = state.seasonResults.filter((r) => r.fastestLap).length;
  const avgGrid =
    state.seasonResults.length > 0
      ? Number((state.seasonResults.reduce((s, r) => s + r.gridPos, 0) / state.seasonResults.length).toFixed(1))
      : 10;
  const avgFinish =
    state.seasonResults.length > 0
      ? Number((state.seasonResults.reduce((s, r) => s + r.finishPos, 0) / state.seasonResults.length).toFixed(1))
      : 10;

  const yearRecord: CareerYearRecord = {
    year: state.year,
    tier: state.tier,
    teamId: currentTeam.id,
    teamName: currentTeam.shortName,
    teamColor: currentTeam.primaryColor,
    position: playerRank,
    points: playerPts,
    wins,
    podiums,
    poles,
    fastestLaps,
    avgGrid,
    avgFinish,
    champion: playerRank === 1,
  };

  const nextYear = state.year + 1;
  const nextAge = state.player.age + 1;
  const rng = mulberry32(state.seed + nextYear * 131);

  // Age-based physical skill decline (31+: -1, 34+: -2, 38+: -3)
  let nextPlayerSkills = { ...state.player.skills };
  let declineNote: string | undefined;
  if (nextAge >= 31) {
    const decayAmt = nextAge >= 38 ? 3 : nextAge >= 34 ? 2 : 1;
    const eligible = PHYSICAL_DECAY_SKILLS.filter((item) => nextPlayerSkills[item.key] > 1);
    const pool = eligible.length > 0 ? eligible : PHYSICAL_DECAY_SKILLS;
    const picked = pool[Math.floor(rng() * pool.length)];
    const prevVal = nextPlayerSkills[picked.key];
    const nextVal = Math.max(1, prevVal - decayAmt);
    nextPlayerSkills = { ...nextPlayerSkills, [picked.key]: nextVal };
    declineNote = `Aos ${nextAge} anos, seu desgaste físico reduziu ${picked.label} de ${prevVal} para ${nextVal} (-${prevVal - nextVal}).`;
  }

  // Authentic pre-season winter testing polish when graduating up a category (F4/F3/F2/F1)
  const tierOrderPolish: Tier[] = ['KART', 'F4', 'F3', 'F2', 'F1'];
  if (tierOrderPolish.indexOf(chosenOffer.tier) > tierOrderPolish.indexOf(state.tier)) {
    const promoFloors: Partial<Record<Tier, { minOvr: number; maxSkill: number }>> = {
      F4: { minOvr: 53, maxSkill: 5 },
      F3: { minOvr: 64, maxSkill: 6 },
      F2: { minOvr: 75, maxSkill: 7 },
      F1: { minOvr: 82, maxSkill: 8 },
    };
    const floor = promoFloors[chosenOffer.tier];
    if (floor) {
      const allSkillKeys = Object.keys(nextPlayerSkills) as SkillKey[];
      let guard = 0;
      while (
        getPlayerOverallRating({ ...state.player, age: nextAge, skills: nextPlayerSkills }) < floor.minOvr &&
        guard < 20
      ) {
        const lowest = [...allSkillKeys]
          .filter((k) => nextPlayerSkills[k] < floor.maxSkill)
          .sort((a, b) => nextPlayerSkills[a] - nextPlayerSkills[b])[0];
        if (!lowest) break;
        nextPlayerSkills[lowest] += 1;
        guard++;
      }
    }
  }

  const nextPlayerForRating: PlayerProfile = {
    ...state.player,
    age: nextAge,
    skills: nextPlayerSkills,
  };

  // 1. Confirm or discard pending transfer rumors (50% chance each) before team/driver evolution
  const rumorNews: NewsItem[] = [];
  const confirmedMoves: { driverId: string; toTeamId: string; headline: string; summary: string }[] = [];
  const confirmedRetires = new Set<string>();
  const remainingRumors: TransferRumor[] = [];
  let confirmedPlayerInterestTeamId: string | undefined = undefined;

  (state.activeRumors ?? []).forEach((rm) => {
    if (rm.status !== 'ativo') return;
    const confirmed = rng() < 0.5;
    if (!confirmed) {
      remainingRumors.push({ ...rm, status: 'descartado' });
      return;
    }
    if (rm.kind === 'player_interest') {
      if (rm.toTeamId) confirmedPlayerInterestTeamId = rm.toTeamId;
      rumorNews.push({
        id: `news_rumor_ok_${nextYear}_${rm.id}`,
        dateLabel: `Mercado ${nextYear}`,
        headline: `Rumor confirmado: ${rm.toTeamName ?? 'Equipe'} formalizou sondagem`,
        summary: `Os bastidores estavam certos — ${state.player.name} entrou oficialmente na lista de propostas da ${rm.toTeamName ?? 'equipe'} para a próxima janela.`,
        category: 'Mercado',
        highlight: true,
      });
      return;
    }
    if (rm.kind === 'veteran_retire' && rm.driverId) {
      confirmedRetires.add(rm.driverId);
      rumorNews.push({
        id: `news_rumor_ok_${nextYear}_${rm.id}`,
        dateLabel: `Mercado ${nextYear}`,
        headline: `Rumor confirmado: ${rm.driverName ?? 'Veterano'} anuncia aposentadoria`,
        summary: `Após meses de especulação, ${rm.driverName ?? 'o piloto'} encerra sua trajetória nas pistas.`,
        category: 'Mercado',
        highlight: true,
      });
      return;
    }
    if (rm.kind === 'ai_move' && rm.driverId && rm.toTeamId) {
      confirmedMoves.push({
        driverId: rm.driverId,
        toTeamId: rm.toTeamId,
        headline: `Rumor confirmado: ${rm.driverName ?? 'Piloto'} assina com a ${rm.toTeamName ?? 'nova equipe'}`,
        summary: `A movimentação antecipada no feed de notícias virou contrato oficial para ${nextYear}.`,
      });
    }
  });

  // 2. Update teams pastPositions, F1 constructors' prize money & regulation changes (carRating capped at 95)
  const isRegulationShift = chosenOffer.tier === 'F1' && nextYear % 4 === 2;
  const regShifts: RegulationTeamShift[] = [];
  const updatedTeams: TeamData[] = state.teams.map((t) => {
    const tPos = teamStandings.findIndex((ts) => ts.team.id === t.id) + 1;
    const past = t.tier === state.tier && tPos > 0 ? [...t.pastPositions.slice(-3), tPos] : t.pastPositions;
    let budget = t.budget;
    const isPlayerOwnedF1Team =
      state.player.isTeamOwner && state.player.ownedTeamId === t.id && state.tier === 'F1';
    if (t.tier === 'F1' && !isPlayerOwnedF1Team) {
      const f1Pos = tPos > 0 ? tPos : 8;
      budget += Math.max(35, 160 - (f1Pos - 1) * 11);
    }
    const beforeRating = t.carRating;
    let carRating = t.carRating;
    let upgrades = { ...t.upgrades };
    if (t.tier === 'F1' && isRegulationShift) {
      const shift = Math.round((rng() - 0.45) * 10);
      carRating = Math.max(72, Math.min(95, carRating + shift));
      upgrades = {
        aero: Math.max(70, Math.min(95, upgrades.aero + shift)),
        motor: Math.max(70, Math.min(95, upgrades.motor + Math.round((rng() - 0.5) * 6))),
        chassi: Math.max(70, Math.min(95, upgrades.chassi + shift)),
        confiabilidade: Math.max(72, Math.min(95, upgrades.confiabilidade + Math.round((rng() - 0.5) * 5))),
        pneus: Math.max(70, Math.min(95, upgrades.pneus + Math.round((rng() - 0.5) * 6))),
      };
      regShifts.push({
        teamId: t.id,
        teamName: t.shortName,
        teamColor: t.primaryColor,
        beforeRating,
        afterRating: carRating,
        delta: carRating - beforeRating,
      });
    } else {
      const drift = Math.round((rng() - 0.48) * 3);
      carRating = Math.max(30, Math.min(95, carRating + drift));
      if (t.tier === 'F1') {
        // Annual aero/chassis baseline reset as rivals catch up (-3 to -4 per branch toward baseline)
        upgrades = {
          aero: Math.max(74, Math.min(92, upgrades.aero - 3 + Math.round((rng() - 0.5) * 2))),
          motor: Math.max(74, Math.min(92, upgrades.motor - 3 + Math.round((rng() - 0.5) * 2))),
          chassi: Math.max(74, Math.min(92, upgrades.chassi - 3 + Math.round((rng() - 0.5) * 2))),
          confiabilidade: Math.max(74, Math.min(92, upgrades.confiabilidade - 3 + Math.round((rng() - 0.5) * 2))),
          pneus: Math.max(74, Math.min(92, upgrades.pneus - 3 + Math.round((rng() - 0.5) * 2))),
        };
      }
    }
    return { ...t, pastPositions: past, budget, carRating, upgrades, drivers: [...t.drivers] };
  });

  let regulationSummary: RegulationSummary | null = null;
  let nextActiveRegulation = state.activeRegulation ?? null;
  if (isRegulationShift) {
    const preset = REGULATION_PRESETS[Math.floor(nextYear / 4) % REGULATION_PRESETS.length];
    const sortedByAbs = [...regShifts].sort((a, b) => Math.abs(b.delta) - Math.abs(a.delta));
    const winners = regShifts.filter((s) => s.delta > 0).sort((a, b) => b.delta - a.delta).slice(0, 3).map((s) => s.teamName);
    const losers = regShifts.filter((s) => s.delta < 0).sort((a, b) => a.delta - b.delta).slice(0, 3).map((s) => s.teamName);
    regulationSummary = {
      year: nextYear,
      title: preset.title,
      summary: preset.summary,
      effectLine: preset.effectLine,
      paceDeltaSec: preset.paceDeltaSec,
      wearMult: preset.wearMult,
      winners: winners.length > 0 ? winners : [sortedByAbs[0]?.teamName ?? 'Grid'],
      losers: losers.length > 0 ? losers : [sortedByAbs[sortedByAbs.length - 1]?.teamName ?? 'Grid'],
      topShifts: sortedByAbs.slice(0, 3),
    };
    nextActiveRegulation = {
      year: nextYear,
      title: preset.title,
      effectLine: preset.effectLine,
      paceDeltaSec: preset.paceDeltaSec,
      wearMult: preset.wearMult,
    };
  }

  // 2. Permanent retirement (coherent age/rating/seat-loss model) + age/rating/contract evolution
  const retireRecords: TransferRecord[] = [];
  const marketCtxEnd = buildMarketContext(state, state.tier);
  const updatedDrivers: AIDriver[] = state.drivers.map((d) => {
    if (d.id === state.player.id) {
      return {
        ...d,
        age: nextAge,
        teamId: chosenOffer.teamId,
        tier: chosenOffer.tier,
        rating: getPlayerOverallRating(nextPlayerForRating),
        retired: false,
        isFreeAgent: false,
      };
    }
    if (d.retired) {
      return { ...d, retired: true, teamId: '', isFreeAgent: false };
    }
    const age = d.age + 1;
    const prevAI = getDriverAIProfile(d);
    let rating = d.rating;
    let qualifyingPace = prevAI.qualifyingPace;
    let consistency = prevAI.consistency;
    let tyreManagement = prevAI.tyreManagement;
    let pressureComposure = prevAI.pressureComposure;
    let aggression = prevAI.aggression;
    const experience = Math.min(99, prevAI.experience + (d.tier === 'F1' ? 3 : 4));

    if (age <= 27 && rating < d.potential) {
      const gain = Math.ceil(rng() * 2);
      rating = Math.min(d.potential, rating + gain);
      qualifyingPace = Math.min(99, qualifyingPace + gain);
      consistency = Math.min(99, consistency + (rng() < 0.7 ? 1 : 0));
      tyreManagement = Math.min(99, tyreManagement + (rng() < 0.75 ? 1 : 0));
      pressureComposure = Math.min(99, pressureComposure + (rng() < 0.7 ? 1 : 0));
    } else if (age <= 33) {
      tyreManagement = Math.min(99, tyreManagement + (rng() < 0.4 ? 1 : 0));
      pressureComposure = Math.min(99, pressureComposure + (rng() < 0.35 ? 1 : 0));
      if (aggression > 72 && rng() < 0.25) aggression -= 1;
    } else if (age >= 34) {
      const drop = age >= 38 ? 2 : Math.floor(rng() * 2);
      rating = Math.max(65, rating - drop);
      qualifyingPace = Math.max(62, qualifyingPace - drop);
      if (aggression > 68 && rng() < 0.4) aggression -= 1;
    }

    const updatedAI = {
      aggression,
      consistency,
      experience,
      tyreManagement,
      wetSkill: prevAI.wetSkill,
      qualifyingPace,
      pressureComposure,
    };
    const nextContractYears = Math.max(1, d.contractYears - 1);
    const oldTeamObj = state.teams.find((t) => t.id === d.teamId);
    const retireCheck = shouldDriverRetire(
      { ...d, age, rating },
      marketCtxEnd,
      {
        isConfirmedRumor: confirmedRetires.has(d.id),
        lostTopSeat: Boolean(d.isFreeAgent || (oldTeamObj && oldTeamObj.carRating < 81)),
        rng,
      }
    );
    const retired = retireCheck.retire;
    if (retired && !confirmedRetires.has(d.id)) {
      retireRecords.push({
        id: `tr_ret_${nextYear}_${d.id}`,
        year: nextYear,
        tier: d.tier,
        kind: 'aposentadoria',
        driverId: d.id,
        driverName: d.name,
        fromTeamId: d.teamId || undefined,
        fromTeamName: oldTeamObj?.shortName,
        reason: retireCheck.reason,
        headline: `${d.name} anuncia aposentadoria da ${d.tier}`,
      });
      rumorNews.push({
        id: `news_ret_${nextYear}_${d.id}`,
        dateLabel: `Mercado ${nextYear}`,
        headline: `${d.name} anuncia aposentadoria da ${d.tier}`,
        summary: `Motivo: ${retireCheck.reason}. Uma vaga se abre no grid de ${nextYear}.`,
        category: 'Mercado',
        highlight: true,
      });
    }
    return {
      ...d,
      age,
      rating,
      consistency,
      aggression,
      experience,
      tyreManagement,
      qualifyingPace,
      pressureComposure,
      contractYears: retired ? 0 : nextContractYears,
      archetype: computeDriverArchetype(updatedAI, age),
      retired,
      teamId: retired ? '' : d.teamId,
      isFreeAgent: retired ? false : Boolean(d.isFreeAgent),
    };
  });

  // 3. Remove player & retired drivers from all seats
  const retiredIds = new Set(updatedDrivers.filter((d) => d.retired).map((d) => d.id));
  updatedTeams.forEach((t) => {
    t.drivers = t.drivers.filter((id) => id !== state.player.id && !retiredIds.has(id));
  });

  // 3b. Apply confirmed AI transfer rumors cleanly (same-tier direct swap protecting player)
  confirmedMoves.forEach((mv, idx) => {
    const drv = updatedDrivers.find((d) => d.id === mv.driverId);
    const targetTeamObj = updatedTeams.find((t) => t.id === mv.toTeamId);
    if (!drv || !targetTeamObj || drv.isPlayer || drv.retired || drv.isFreeAgent) return;
    if (drv.tier !== targetTeamObj.tier || drv.teamId === targetTeamObj.id) return;
    const fromTeamObj = updatedTeams.find((t) => t.id === drv.teamId);
    if (!fromTeamObj) return;

    const swapTargetId = targetTeamObj.drivers.find((id) => id !== state.player.id && id !== drv.id);
    const swapDrv = swapTargetId ? updatedDrivers.find((d) => d.id === swapTargetId) : undefined;
    if (swapDrv && !swapDrv.isPlayer && !swapDrv.retired) {
      const fromIdx = fromTeamObj.drivers.indexOf(drv.id);
      const toIdx = targetTeamObj.drivers.indexOf(swapDrv.id);
      if (fromIdx >= 0 && toIdx >= 0) {
        fromTeamObj.drivers[fromIdx] = swapDrv.id;
        targetTeamObj.drivers[toIdx] = drv.id;
        swapDrv.teamId = fromTeamObj.id;
        drv.teamId = targetTeamObj.id;
        rumorNews.push({
          id: `news_rumor_mv_${nextYear}_${idx}`,
          dateLabel: `Mercado ${nextYear}`,
          headline: mv.headline,
          summary: mv.summary,
          category: 'Mercado',
          highlight: true,
        });
      }
    }
  });

  // 4. Seat player in chosenOffer.teamId; displaced teammate becomes free agent of target tier
  const targetTeam = updatedTeams.find((t) => t.id === chosenOffer.teamId)!;
  if (targetTeam.drivers.length >= 2) {
    const mateA = updatedDrivers.find((d) => d.id === targetTeam.drivers[0]);
    const mateB = updatedDrivers.find((d) => d.id === targetTeam.drivers[1]);
    const keepId = (mateA?.rating ?? 0) >= (mateB?.rating ?? 0) ? targetTeam.drivers[0] : targetTeam.drivers[1];
    const displacedId = targetTeam.drivers.find((id) => id !== keepId);
    if (displacedId) {
      const displaced = updatedDrivers.find((d) => d.id === displacedId);
      if (displaced) {
        displaced.isFreeAgent = true;
        displaced.teamId = '';
        displaced.tier = targetTeam.tier;
      }
    }
    targetTeam.drivers = [keepId, state.player.id];
  } else {
    targetTeam.drivers.push(state.player.id);
  }

  // 4b. Apply signed binding pre-contracts for nextYear cleanly
  const preApplied = applyPreContractsAtSeasonEnd({
    teams: updatedTeams,
    drivers: updatedDrivers,
    preContracts: state.preContracts ?? [],
    playerId: state.player.id,
    targetYear: nextYear,
  });
  preApplied.news.forEach((n) => rumorNews.unshift(n));

  // 5. Run cascading market resolution + integrity repair, then AI performance/bidding transfers
  const market = runMarketCascadeAndRepair(preApplied.teams, preApplied.drivers, state.player.id, nextYear, rng);
  const aiMarket = applyAITierTransfers(state, market.teams, market.drivers, state.tier, state.driverPoints, nextYear, rng);
  const transferNews = aiMarket.notes;
  const combinedTransferLog: TransferRecord[] = [
    ...aiMarket.records,
    ...preApplied.records,
    ...retireRecords,
    ...(state.transferLog ?? []),
  ].slice(0, 40);

  // 5b. Junior Academy progression (costs 3% of annual salary per season)
  let nextProtege: JuniorProtege | null = state.protege ? { ...state.protege, history: [...state.protege.history] } : null;
  let protegeCostK = 0;
  let protegePromotedToF1 = false;
  const protegeNews: NewsItem[] = [];
  if (nextProtege && nextProtege.status === 'ativo') {
    protegeCostK = Math.max(1, Math.round(state.player.salary * 0.03));
    const pDrv = market.drivers.find((d) => d.id === nextProtege!.driverId);
    if (!pDrv || pDrv.retired) {
      nextProtege.status = 'encerrado';
      protegeNews.push({
        id: `news_prot_end_${nextYear}`,
        dateLabel: `Academia ${nextYear}`,
        headline: `Programa encerrado para ${nextProtege.name}`,
        summary: 'O piloto deixou o grid das categorias de base.',
        category: 'Bastidores',
      });
    } else {
      const tierSeq: Tier[] = ['KART', 'F4', 'F3', 'F2', 'F1'];
      const curTIdx = tierSeq.indexOf(pDrv.tier);
      const promoChance = Math.min(0.85, 0.35 + Math.max(0, (nextProtege.hiddenPotential - 78) * 0.025) + nextProtege.stagnantSeasons * 0.06);
      const wantsPromote = curTIdx >= 0 && curTIdx < tierSeq.length - 1 && rng() < promoChance;
      nextProtege.seasonsSponsored += 1;
      nextProtege.age = pDrv.age;

      if (wantsPromote) {
        const destTier = tierSeq[curTIdx + 1];
        const destTeams = market.teams.filter((t) => t.tier === destTier);
        const destTeam = destTeams[Math.floor(rng() * destTeams.length)];
        const displacedId = destTeam?.drivers.find((id) => id !== state.player.id && id !== pDrv.id);
        const oldTeam = market.teams.find((t) => t.drivers.includes(pDrv.id));

        if (destTeam && displacedId && oldTeam && destTeam.id !== oldTeam.id) {
          const displaced = market.drivers.find((d) => d.id === displacedId);
          oldTeam.drivers = oldTeam.drivers.filter((id) => id !== pDrv.id);
          destTeam.drivers = destTeam.drivers.filter((id) => id !== displacedId);
          if (displaced) {
            displaced.isFreeAgent = true;
            displaced.teamId = '';
            displaced.tier = destTier;
          }
          pDrv.tier = destTier;
          pDrv.teamId = destTeam.id;
          pDrv.isFreeAgent = false;
          pDrv.rating = Math.min(nextProtege.hiddenPotential, Math.max(pDrv.rating + 6, destTier === 'F1' ? 78 : pDrv.rating + 6));
          destTeam.drivers.push(pDrv.id);

          // Repair single empty oldTeam seat immediately
          const repairedAfterProt = runMarketCascadeAndRepair(market.teams, market.drivers, state.player.id, nextYear, rng);
          market.teams = repairedAfterProt.teams;
          market.drivers = repairedAfterProt.drivers;

          nextProtege.tier = destTier;
          nextProtege.teamId = destTeam.id;
          nextProtege.teamName = destTeam.shortName;
          nextProtege.stagnantSeasons = 0;
          nextProtege.lastResult = `Promovido para a ${destTier} pela ${destTeam.shortName}!`;
          nextProtege.history.unshift({
            year: nextYear,
            tier: destTier,
            teamName: destTeam.shortName,
            summary: `Subiu de categoria para a ${destTier}!`,
            promoted: true,
          });
          if (destTier === 'F1') {
            nextProtege.status = 'f1';
            protegePromotedToF1 = true;
            protegeNews.push({
              id: `news_prot_f1_${nextYear}`,
              dateLabel: `Academia ${nextYear}`,
              headline: `Seu protegido ${nextProtege.name} chegou à F1!`,
              summary: `Apoiado por você desde o Kart, ${nextProtege.name} estreia pela ${destTeam.shortName} na Fórmula 1!`,
              category: 'Mercado',
              highlight: true,
            });
          } else {
            protegeNews.push({
              id: `news_prot_up_${nextYear}`,
              dateLabel: `Academia ${nextYear}`,
              headline: `${nextProtege.name} sobe para a ${destTier}!`,
              summary: `O talento da sua Academia Júnior fechou com a ${destTeam.shortName} para ${nextYear}.`,
              category: 'Bastidores',
            });
          }
        }
      } else {
        nextProtege.stagnantSeasons += 1;
        nextProtege.tier = pDrv.tier;
        const curPTeam = market.teams.find((t) => t.id === pDrv.teamId);
        nextProtege.teamName = curPTeam?.shortName ?? nextProtege.teamName;
        if (nextProtege.stagnantSeasons >= 3) {
          nextProtege.status = 'encerrado';
          nextProtege.lastResult = 'Estagnou por 3 temporadas — programa encerrado.';
          nextProtege.history.unshift({
            year: nextYear,
            tier: pDrv.tier,
            teamName: nextProtege.teamName,
            summary: '3ª temporada seguida sem promoção — patrocínio encerrado.',
            promoted: false,
          });
          protegeNews.push({
            id: `news_prot_stag_${nextYear}`,
            dateLabel: `Academia ${nextYear}`,
            headline: `Academia encerra apoio a ${nextProtege.name}`,
            summary: `Após 3 temporadas estagnado na ${pDrv.tier}, a parceria de mentoria chegou ao fim.`,
            category: 'Bastidores',
          });
        } else {
          nextProtege.lastResult = `Manteve vaga na ${pDrv.tier} (${nextProtege.stagnantSeasons}/3 temporadas sem subida).`;
          nextProtege.history.unshift({
            year: nextYear,
            tier: pDrv.tier,
            teamName: nextProtege.teamName,
            summary: `Seguiu em evolução na ${pDrv.tier}.`,
            promoted: false,
          });
        }
      }
    }
  }

  // 5c. Personal Sponsor evaluation (paid +50% bonus if goal met, else cut)
  let sponsorBonusK = 0;
  let nextSponsor = state.personalSponsor ?? null;
  const sponsorNews: NewsItem[] = [];
  if (state.personalSponsor) {
    const sp = state.personalSponsor.sponsor;
    const metGoal =
      sp.goalType === 'podiums'
        ? podiums >= sp.goalValue
        : sp.goalType === 'wins'
          ? wins >= sp.goalValue
          : playerRank <= sp.goalValue;
    if (metGoal) {
      sponsorBonusK = Math.round(state.personalSponsor.annualPayK * 1.5);
      sponsorNews.push({
        id: `news_sp_ok_${nextYear}`,
        dateLabel: `Patrocínio ${nextYear}`,
        headline: `${sp.name} paga bônus de 50%!`,
        summary: `Meta "${sp.goalLabel}" cumprida! Pagamento + bônus totalizando US$ ${sponsorBonusK}k.`,
        category: 'Bastidores',
        highlight: true,
      });
      nextSponsor = { ...state.personalSponsor, bonusPaid: true };
    } else {
      sponsorNews.push({
        id: `news_sp_cut_${nextYear}`,
        dateLabel: `Patrocínio ${nextYear}`,
        headline: `${sp.name} encerra contrato pessoal`,
        summary: `A meta "${sp.goalLabel}" não foi atingida em ${state.year} e a marca optou por não renovar.`,
        category: 'Bastidores',
      });
      nextSponsor = null;
    }
  }

  // Unlock owner mode if player won F1 title
  const wonF1Title = state.tier === 'F1' && playerRank === 1;
  const ownerUnlocked = state.player.isOwnerModeUnlocked || wonF1Title;

  const newCalendar = buildCalendarForTier(chosenOffer.tier, state.seed + nextYear, nextYear);
  const calDiff =
    state.tier === 'F1' && chosenOffer.tier === 'F1'
      ? diffCalendars(state.calendar, newCalendar)
      : { entered: [], exited: [] };
  let lastCalendarShiftNote: string | undefined;

  const news = [...state.newsFeed];
  if (calDiff.entered.length > 0 || calDiff.exited.length > 0) {
    const labelOf = (id: string) => CIRCUITS.find((c) => c.id === id)?.gpName ?? id;
    const enteredNames = calDiff.entered.map(labelOf).join(', ');
    const exitedNames = calDiff.exited.map(labelOf).join(', ');
    lastCalendarShiftNote = `Entram: ${enteredNames || '—'} · Saem: ${exitedNames || '—'}`;
    news.unshift({
      id: `news_cal_${nextYear}`,
      dateLabel: `Calendário ${nextYear}`,
      headline: `Novo calendário F1 ${nextYear}: pistas em rodízio!`,
      summary: lastCalendarShiftNote,
      category: 'Regulamento',
      highlight: true,
    });
  }
  if (declineNote) {
    news.unshift({
      id: `news_decline_${nextYear}`,
      dateLabel: `Pré-Temporada ${nextYear}`,
      headline: `Preparação física exige atenção aos ${nextAge} anos`,
      summary: declineNote,
      category: 'Bastidores',
    });
  }
  [...sponsorNews, ...protegeNews, ...rumorNews].forEach((n) => news.unshift(n));
  transferNews.forEach((txt, idx) => {
    news.unshift({
      id: `news_market_${nextYear}_${idx}`,
      dateLabel: `Mercado ${nextYear}`,
      headline: 'Dança das cadeiras no grid!',
      summary: txt,
      category: 'Mercado',
    });
  });
  if (regulationSummary) {
    news.unshift({
      id: `news_reg_${nextYear}`,
      dateLabel: `Regulamento ${nextYear}`,
      headline: `Novo Regulamento F1: ${regulationSummary.title}!`,
      summary: `${regulationSummary.effectLine}. Ganhos: ${regulationSummary.winners.join(', ')} · Quedas: ${regulationSummary.losers.join(', ')}.`,
      category: 'Regulamento',
      highlight: true,
    });
  }

  // Track target miss streak and explain dismissals / relegation / reserve seats / Casual warnings
  const metSeasonTarget =
    state.contractTargetPosition !== undefined && playerRank <= state.contractTargetPosition;
  const changedTeam = chosenOffer.teamId !== currentTeam.id;
  const prevMissStreak = state.contractMissStreak ?? 0;
  const nextMissStreak =
    state.contractTargetPosition === undefined || chosenOffer.isReserve
      ? 0
      : metSeasonTarget
        ? 0
        : changedTeam
          ? 0
          : prevMissStreak + 1;
  const rawStreakAfterSeason =
    state.contractTargetPosition !== undefined && !metSeasonTarget ? prevMissStreak + 1 : 0;

  if (chosenOffer.isReserve) {
    news.unshift({
      id: `news_reserve_${nextYear}`,
      dateLabel: `Mercado ${nextYear}`,
      headline: `${state.player.name} assina como Piloto de Testes / Reserva`,
      summary: `Após resultados abaixo da meta, a ${targetTeam.shortName} abre espaço de reconstrução com chance de atuar em até 3 etapas em ${nextYear}.`,
      category: 'Mercado',
      highlight: true,
    });
  } else if (rawStreakAfterSeason >= 2 && state.difficulty !== 'Casual' && changedTeam) {
    news.unshift({
      id: `news_dismiss_${nextYear}`,
      dateLabel: `Mercado ${nextYear}`,
      headline: `${currentTeam.shortName} encerra contrato após metas perdidas`,
      summary: `Duas temporadas seguidas abaixo da meta encerraram o ciclo na ${currentTeam.shortName}. Novo começo na ${targetTeam.shortName}.`,
      category: 'Mercado',
      highlight: true,
    });
  } else if (rawStreakAfterSeason >= 2 && state.difficulty === 'Casual') {
    news.unshift({
      id: `news_casual_warn_${nextYear}`,
      dateLabel: `Bastidores ${nextYear}`,
      headline: `Aviso da diretoria da ${currentTeam.shortName}`,
      summary: `Modo Casual: a meta foi perdida por ${rawStreakAfterSeason} temporadas, mas sua vaga foi mantida com aviso e oferta reduzida.`,
      category: 'Bastidores',
    });
  }

  news.unshift({
    id: `news_season_${nextYear}`,
    dateLabel: `Temporada ${nextYear}`,
    headline: `${state.player.name} fecha com a ${targetTeam.shortName} na ${chosenOffer.tier}`,
    summary: isRegulationShift
      ? `Novo regulamento técnico na F1 promete embaralhar o grid em ${nextYear}!`
      : `Contrato de ${chosenOffer.years} ano(s) como ${chosenOffer.isReserve ? 'Reserva' : chosenOffer.role}.`,
    category: isRegulationShift ? 'Regulamento' : 'Mercado',
    highlight: true,
  });

  // 25% signing salary + 15% previous season target bonus - 12% automatic living cost
  const ageDecline = nextAge >= 38 ? -5 : nextAge >= 34 ? -2 : 0;
  const targetBonus = metSeasonTarget ? Math.round(state.player.salary * 0.15) : 0;
  const livingCostK = getAnnualLivingCost(state.player.salary);
  const signingSalary = Math.round(chosenOffer.salary * 0.25);
  const repSeasonDelta = metSeasonTarget ? 0 : -1;

  const nextUnlocked = [...state.unlockedAchievements];
  if (protegePromotedToF1 && !nextUnlocked.includes('ach_protege_f1')) {
    nextUnlocked.push('ach_protege_f1');
  }

  let nextState: CareerState = {
    ...state,
    saveVersion: 3,
    year: nextYear,
    tier: chosenOffer.tier,
    round: 0,
    phase: 'RACE_HUB',
    player: {
      ...state.player,
      age: nextAge,
      skills: nextPlayerSkills,
      salary: chosenOffer.salary,
      balance: Math.max(
        0,
        state.player.balance + signingSalary + targetBonus + sponsorBonusK - livingCostK - protegeCostK
      ),
      contractYearsLeft: chosenOffer.years,
      role: chosenOffer.role,
      isOwnerModeUnlocked: ownerUnlocked,
      stats: {
        ...state.player.stats,
        reputacao: Math.max(0, Math.min(100, state.player.stats.reputacao + repSeasonDelta)),
        formaFisica: Math.max(55, Math.min(100, state.player.stats.formaFisica + 5 + ageDecline)),
        moral: Math.min(100, state.player.stats.moral + (playerRank === 1 ? 12 : metSeasonTarget ? 6 : 4)),
      },
    },
    teams: market.teams,
    drivers: market.drivers,
    calendar: newCalendar,
    sprintCircuitIds: buildSprintCircuitIds(newCalendar, nextYear, chosenOffer.tier),
    seasonResults: [],
    careerHistory: [...state.careerHistory, yearRecord],
    driverPoints: {},
    teamPoints: {},
    resourcePoints: state.resourcePoints,
    exclusiveUpgrades: changedTeam ? {} : { ...(state.exclusiveUpgrades ?? {}) },
    contractTargetPosition: chosenOffer.targetPosition,
    contractWinBonus: chosenOffer.winBonus,
    contractHasExitClause: chosenOffer.hasExitClause ?? true,
    contractMissStreak: nextMissStreak,
    isReserveSeason: Boolean(chosenOffer.isReserve),
    reserveRacesAllowed: chosenOffer.isReserve ? 3 : 0,
    playerInterestRumorTeamId: confirmedPlayerInterestTeamId,
    preContracts: preApplied.preContracts.filter((pc) => pc.status === 'assinado' || pc.targetYear >= nextYear).slice(0, 12),
    transferLog: combinedTransferLog,
    playerPreContractOffer: null,
    signedPlayerPreContract: null,
    midSeasonWindowStep: 0,
    lastCalendarShiftNote,
    extraTrainingRoundKey: undefined,
    lastLivingCostK: livingCostK,
    lastSeasonTargetMissed: !metSeasonTarget,
    hasPersonalPhysio: Boolean(state.personalStaffAuto),
    hasPersonalEngineer: Boolean(state.personalStaffAuto),
    personalStaffAuto: Boolean(state.personalStaffAuto),
    lastDeclineNote: declineNote,
    rival: state.rival,
    unlockedAchievements: nextUnlocked,
    personalSponsor: nextSponsor,
    protege: nextProtege,
    activeRegulation: chosenOffer.tier === 'F1' ? nextActiveRegulation : null,
    pendingRegulationSummary: regulationSummary,
    pendingTierDebut: isTierHigher(chosenOffer.tier, state.tier) ? chosenOffer.tier : null,
    teammateRel: changedTeam ? 65 : (state.teammateRel ?? 65),
    flags: {
      ...state.flags,
      reg_shift_year: isRegulationShift,
      exit_clause_active: false,
      dominant_champ_year: false,
    },
    newsFeed: news.slice(0, 40),
  };

  if (state.player.isTeamOwner && state.player.ownedTeamId && state.tier === 'F1') {
    const tStandings = getTeamStandings(state);
    const ownedRank = Math.max(
      1,
      tStandings.findIndex((ts) => ts.team.id === state.player.ownedTeamId) + 1 || 5
    );
    nextState = settleOwnerSeasonFinances(nextState, ownedRank);
  }

  if (validateCareerIntegrity(nextState).length > 0) {
    const repaired = runMarketCascadeAndRepair(
      nextState.teams.map((t) => ({ ...t, drivers: [...t.drivers] })),
      nextState.drivers.map((d) => ({ ...d })),
      state.player.id,
      nextYear,
      rng
    );
    nextState = { ...nextState, teams: repaired.teams, drivers: repaired.drivers };
  }

  // Close rival arc with news if rival retired or changed tier; pick protege in F1 or closest rival
  const oldRival = state.rival;
  const oldRivalObj = oldRival ? nextState.drivers.find((d) => d.id === oldRival.driverId) : undefined;
  const oldRivalStillActiveHere = Boolean(
    oldRivalObj && !oldRivalObj.retired && !oldRivalObj.isFreeAgent && oldRivalObj.tier === chosenOffer.tier
  );

  if (oldRival && !oldRivalStillActiveHere) {
    nextState.newsFeed = [
      {
        id: `news_riv_close_${nextYear}`,
        dateLabel: `Rivalidade ${nextYear}`,
        headline: oldRivalObj?.retired
          ? `Fim do arco: ${oldRival.name} se aposenta!`
          : `Fim do arco: ${oldRival.name} muda de categoria`,
        summary: oldRivalObj?.retired
          ? `A rivalidade contra ${oldRival.name} entra para os arquivos após a despedida do veterano.`
          : `Com ${oldRival.name} fora da ${chosenOffer.tier}, um novo adversário assume o protagonismo.`,
        category: 'Bastidores' as const,
      },
      ...nextState.newsFeed,
    ].slice(0, 40);
  }

  const activeNewRivals = getActiveTierDrivers(nextState, chosenOffer.tier).filter(
    (d) => d.id !== state.player.id
  );
  const protegeF1Rival =
    chosenOffer.tier === 'F1' && protegePromotedToF1 && nextProtege
      ? activeNewRivals.find((d) => d.id === nextProtege!.driverId)
      : undefined;

  if (protegeF1Rival && nextProtege) {
    nextState.rival = {
      driverId: protegeF1Rival.id,
      name: protegeF1Rival.name,
      teamId: protegeF1Rival.teamId,
      intensity: 55,
      playerWinsH2H: 0,
      rivalWinsH2H: 0,
      incidents: 0,
      lastQuote: 'Obrigado por me trazer até a F1 — agora vamos ver quem é o mais rápido!',
      arcChapter: 'provocacao',
      arcIsProtege: true,
      arcLog: [`Arco especial iniciado: mentor vs protegido ${protegeF1Rival.name} na F1.`],
    };
  } else if (oldRival && oldRivalStillActiveHere && oldRivalObj && oldRival.intensity >= 30) {
    // Persist rival across seasons! Cool down gently if resolved with respect, else carry forward
    const cooledIntensity =
      oldRival.arcResolution === 'respeito'
        ? Math.max(20, oldRival.intensity - 12)
        : Math.max(25, oldRival.intensity - 4);
    nextState.rival = {
      ...oldRival,
      teamId: oldRivalObj.teamId,
      intensity: cooledIntensity,
      arcChapter: oldRival.arcChapter === 'desfecho' ? 'provocacao' : oldRival.arcChapter ?? 'provocacao',
      arcLog: [
        ...(oldRival.arcLog ?? []).slice(-8),
        `Nova temporada (${nextYear}): rivalidade continua viva (${cooledIntensity}/100).`,
      ],
    };
  } else {
    // Pick closest driver in previous season standings if in same tier, else highest rating
    const standingsOrder = standings.map((s) => s.driver.id);
    const closestSameTier = activeNewRivals
      .filter((d) => standingsOrder.includes(d.id))
      .sort((a, b) => {
        const da = Math.abs(standingsOrder.indexOf(a.id) - (playerRank - 1));
        const db = Math.abs(standingsOrder.indexOf(b.id) - (playerRank - 1));
        return da - db;
      })[0];
    const nextRival = closestSameTier ?? activeNewRivals.sort((a, b) => b.rating - a.rating)[0];
    if (nextRival) {
      nextState.rival = {
        driverId: nextRival.id,
        name: nextRival.name,
        teamId: nextRival.teamId,
        intensity: 40,
        playerWinsH2H: 0,
        rivalWinsH2H: 0,
        incidents: 0,
        lastQuote: 'Nova temporada, vamos ver quem manda na pista.',
        arcChapter: 'provocacao',
        arcLog: [`Cap. 1 iniciado contra ${nextRival.name}.`],
      };
    }
  }

  // Generate fresh between-seasons transfer rumors for the upcoming year
  const preRumors = generateTransferRumors(nextState, `Pré-Temporada ${nextYear}`, rng);
  nextState.activeRumors = preRumors.rumors;
  nextState.newsFeed = [...preRumors.news, ...nextState.newsFeed].slice(0, 40);

  return nextState;
}

// ==================== LIVING WORLD HELPERS ====================

export function generateTransferRumors(
  state: CareerState,
  dateLabel: string,
  rng: () => number
): { rumors: TransferRumor[]; news: NewsItem[] } {
  const rumors: TransferRumor[] = [];
  const news: NewsItem[] = [];
  const nextYear = state.year + 1;
  const activeDrivers = getActiveTierDrivers(state, state.tier).filter((d) => !d.isPlayer);
  const tierTeams = state.teams.filter((t) => t.tier === state.tier);
  const playerTeam = getPlayerTeam(state);
  const standings = getDriverStandings(state);
  const playerRank = Math.max(1, standings.findIndex((s) => s.driver.id === state.player.id) + 1);
  const wins = state.seasonResults.filter((r) => r.finishPos === 1).length;

  const pick = <T,>(arr: T[]): T => arr[Math.floor(rng() * arr.length)];
  const aiTemplates = RUMOR_TEMPLATES.filter((t) => t.kind === 'ai_move');
  const plTemplates = RUMOR_TEMPLATES.filter((t) => t.kind === 'player_interest');
  const vtTemplates = RUMOR_TEMPLATES.filter((t) => t.kind === 'veteran_retire');

  const marketCtx = buildMarketContext(state, state.tier);

  // 1. Coherent AI driver rumor grounded in expiring contracts, seat heat & bidding wars
  if (activeDrivers.length > 0 && tierTeams.length >= 2) {
    const scoredDrivers = activeDrivers
      .map((drv) => {
        const fromTeam = tierTeams.find((t) => t.id === drv.teamId);
        if (!fromTeam) return null;
        const heat = evaluateDriverSeatHeat(drv, fromTeam, tierTeams, marketCtx);
        const interestWeight = (drv.contractYears <= 1 ? 35 : 0) + heat.heat + drv.rating * 0.25;
        return { drv, fromTeam, heat, interestWeight };
      })
      .filter((x): x is NonNullable<typeof x> => Boolean(x))
      .sort((a, b) => b.interestWeight - a.interestWeight);

    const topChoice = scoredDrivers[Math.floor(rng() * Math.min(4, scoredDrivers.length))];
    if (topChoice) {
      const { drv, fromTeam, heat } = topChoice;
      const destScored = tierTeams
        .filter((t) => t.id !== fromTeam.id)
        .map((t) => ({ team: t, ev: scoreDriverForTeam(drv, t, marketCtx) }))
        .sort((a, b) => b.ev.score - a.ev.score);
      const toTeam = destScored[0]?.team;
      const competing = destScored[1]?.team;
      if (toTeam) {
        const isDispute = Boolean(competing && Math.abs(destScored[0].ev.score - destScored[1].ev.score) < 12 && state.tier !== 'KART');
        const reason =
          drv.contractYears <= 1
            ? `contrato encerra em ${state.year}; ${destScored[0].ev.mainFactor}`
            : `${heat.reason}; ${destScored[0].ev.mainFactor}`;
        const confidence: TransferRumor['confidence'] =
          drv.contractYears <= 1 || heat.heat >= 62 ? 'alta' : heat.heat >= 45 ? 'média' : 'baixa';

        if (isDispute && competing) {
          const rm: TransferRumor = {
            id: `rm_${state.year}_${state.round}_bid_${drv.id}`,
            kind: 'bidding_war',
            year: state.year,
            tier: state.tier,
            driverId: drv.id,
            driverName: drv.name,
            fromTeamId: fromTeam.id,
            fromTeamName: fromTeam.shortName,
            toTeamId: toTeam.id,
            toTeamName: toTeam.shortName,
            competingTeamId: competing.id,
            competingTeamName: competing.shortName,
            confidence,
            reason,
            headline: `Disputa: ${toTeam.shortName} e ${competing.shortName} miram ${drv.name}`,
            summary: `As duas equipes negociam em paralelo por ${drv.name} (${fromTeam.shortName}). Motivo: ${reason}.`,
            status: 'ativo',
          };
          rumors.push(rm);
          news.push({
            id: `news_${rm.id}`,
            dateLabel,
            headline: `Rumor: ${rm.headline}`,
            summary: rm.summary,
            category: 'Mercado',
            highlight: confidence === 'alta',
          });
        } else {
          const tpl = pick(aiTemplates);
          const pos = Math.max(1, standings.findIndex((s) => s.driver.id === drv.id) + 1);
          const vars = {
            piloto: drv.name,
            equipe: fromTeam.shortName,
            destino: toTeam.shortName,
            categoria: state.tier,
            posicao: pos,
            ano: nextYear,
          };
          const rm: TransferRumor = {
            id: `rm_${state.year}_${state.round}_ai_${drv.id}`,
            kind: 'ai_move',
            year: state.year,
            tier: state.tier,
            driverId: drv.id,
            driverName: drv.name,
            fromTeamId: fromTeam.id,
            fromTeamName: fromTeam.shortName,
            toTeamId: toTeam.id,
            toTeamName: toTeam.shortName,
            confidence,
            reason,
            headline: fillRumorTemplate(tpl.headline, vars),
            summary: `${fillRumorTemplate(tpl.template, vars)} Motivo: ${reason}.`,
            status: 'ativo',
          };
          rumors.push(rm);
          news.push({
            id: `news_${rm.id}`,
            dateLabel,
            headline: `Rumor: ${rm.headline}`,
            summary: rm.summary,
            category: 'Mercado',
          });
        }
      }
    }
  }

  // 1b. Academy promotion rumor (F4–F1 only; keeps Kart clean from F1 leaks)
  if (state.tier !== 'KART' && tierTeams.length >= 2 && rng() < 0.6) {
    const targetAcademyTeam = [...tierTeams].sort((a, b) => b.carRating - a.carRating)[
      Math.floor(rng() * Math.min(4, tierTeams.length))
    ];
    const feeder = findFeederAcademyCandidates(state.drivers, state.teams, state.tier, targetAcademyTeam, marketCtx)[0];
    if (feeder) {
      const rm: TransferRumor = {
        id: `rm_${state.year}_${state.round}_acad_${feeder.id}`,
        kind: 'academy_promo',
        year: state.year,
        tier: state.tier,
        driverId: feeder.id,
        driverName: feeder.name,
        toTeamId: targetAcademyTeam.id,
        toTeamName: targetAcademyTeam.shortName,
        confidence: feeder.potential >= 88 ? 'alta' : 'média',
        reason: `talento jovem (${feeder.age} anos) com alto potencial na ${feeder.tier}`,
        headline: `${targetAcademyTeam.shortName} avalia promover ${feeder.name} da academia`,
        summary: `Aos ${feeder.age} anos na ${feeder.tier}, ${feeder.name} é cotado para uma vaga na ${targetAcademyTeam.shortName} em ${nextYear}.`,
        status: 'ativo',
      };
      rumors.push(rm);
      news.push({
        id: `news_${rm.id}`,
        dateLabel,
        headline: `Academia: ${rm.headline}`,
        summary: rm.summary,
        category: 'Mercado',
      });
    }
  }

  // 2. Player interest rumor (much higher chance when winning and contract ending)
  const playerHot = wins >= 2 || playerRank <= 3;
  const contractEnding = state.player.contractYearsLeft <= 1;
  const playerRumorChance = playerHot && contractEnding ? 0.95 : playerHot || contractEnding ? 0.72 : 0.35;
  const otherTeams = state.teams.filter((t) => t.tier === state.tier && t.id !== playerTeam.id);
  if (otherTeams.length > 0 && rng() < playerRumorChance) {
    const dest = [...otherTeams].sort((a, b) => b.carRating - a.carRating)[0];
    const tpl = pick(plTemplates);
    const vars = {
      jogador: state.player.name,
      equipe: playerTeam.shortName,
      destino: dest.shortName,
      categoria: state.tier,
      posicao: playerRank,
      ano: nextYear,
    };
    const rm: TransferRumor = {
      id: `rm_${state.year}_${state.round}_pl_${dest.id}`,
      kind: 'player_interest',
      year: state.year,
      tier: state.tier,
      toTeamId: dest.id,
      toTeamName: dest.shortName,
      confidence: playerHot && contractEnding ? 'alta' : playerHot || contractEnding ? 'média' : 'baixa',
      reason: contractEnding ? 'contrato no último ano' : `boa fase em P${playerRank} no campeonato`,
      headline: fillRumorTemplate(tpl.headline, vars),
      summary: fillRumorTemplate(tpl.template, vars),
      status: 'ativo',
    };
    rumors.push(rm);
    news.push({
      id: `news_${rm.id}`,
      dateLabel,
      headline: `Rumor: ${rm.headline}`,
      summary: rm.summary,
      category: 'Mercado',
      highlight: playerHot && contractEnding,
    });
  }

  // 3. Veteran retirement rumor (F1 age >= 35 or oldest active driver)
  const veterans = state.drivers.filter((d) => !d.isPlayer && !d.retired && !d.isFreeAgent && d.tier === 'F1' && d.age >= 35);
  if (veterans.length > 0 && rng() < 0.7) {
    const vet = [...veterans].sort((a, b) => b.age - a.age)[0];
    const vetTeam = state.teams.find((t) => t.id === vet.teamId);
    const tpl = pick(vtTemplates);
    const vars = {
      piloto: vet.name,
      equipe: vetTeam?.shortName ?? 'Equipe',
      categoria: 'F1',
      idade: vet.age,
      ano: nextYear,
    };
    const rm: TransferRumor = {
      id: `rm_${state.year}_${state.round}_vt_${vet.id}`,
      kind: 'veteran_retire',
      year: state.year,
      tier: 'F1',
      driverId: vet.id,
      driverName: vet.name,
      fromTeamId: vetTeam?.id,
      fromTeamName: vetTeam?.shortName,
      confidence: vet.age >= 39 ? 'alta' : 'média',
      reason: `desgaste e fim de ciclo aos ${vet.age} anos`,
      headline: fillRumorTemplate(tpl.headline, vars),
      summary: fillRumorTemplate(tpl.template, vars),
      status: 'ativo',
    };
    rumors.push(rm);
    news.push({
      id: `news_${rm.id}`,
      dateLabel,
      headline: `Rumor: ${rm.headline}`,
      summary: rm.summary,
      category: 'Mercado',
    });
  }

  return { rumors, news };
}

export function advanceRivalArc(
  state: CareerState,
  lastResult: RaceWeekendResult,
  opts?: { hadIncidentWithRival?: boolean; controversialPress?: boolean }
): { nextRival: CareerState['rival']; arcNews: NewsItem | null; popularityBonus: number } {
  if (!state.rival) return { nextRival: null, arcNews: null, popularityBonus: 0 };
  const rival = { ...state.rival, arcLog: [...(state.rival.arcLog ?? [])] };
  const completed = state.round;
  const totalRaces = state.calendar.length;

  const curChapter: RivalArcChapter = rival.arcChapter ?? 'provocacao';
  let nextChapter: RivalArcChapter = curChapter;
  let arcNews: NewsItem | null = null;
  let popularityBonus = 0;

  // Event-driven rivalry progression (NOT calendar %)
  const rivalSnap = lastResult.standingsSnapshot?.find((s) => s.driverId === rival.driverId);
  const rivalPos = rivalSnap?.pos ?? (lastResult.beatRival ? lastResult.finishPos + 4 : Math.max(1, lastResult.finishPos - 4));
  const closeDuel = Math.abs(rivalPos - lastResult.finishPos) <= 2;
  const standings = getDriverStandings(state);
  const pRank = Math.max(1, standings.findIndex((s) => s.driver.id === state.player.id) + 1);
  const rRank = Math.max(1, standings.findIndex((s) => s.driver.id === rival.driverId) + 1);
  const titleFight = pRank <= 3 && rRank <= 3 && Math.abs(pRank - rRank) <= 2;
  const decisiveOvertake = closeDuel && lastResult.beatRival;
  const incidentHit = Boolean(opts?.hadIncidentWithRival || (rivalPos === lastResult.finishPos + 1 && lastResult.finishPos <= 5 && rival.incidents > (state.rival.incidents ?? 0)));

  if (lastResult.beatRival) {
    popularityBonus = rival.arcResolution === 'guerra' ? 3 : 1;
  }

  // Intensity heats up on real events, cools gently when racing far apart
  if (closeDuel || incidentHit || opts?.controversialPress) {
    rival.intensity = Math.min(100, rival.intensity + (incidentHit ? 14 : closeDuel ? 8 : 5));
  } else {
    rival.intensity = Math.max(15, rival.intensity - 3);
  }

  if (curChapter === 'provocacao' && (closeDuel || incidentHit || rival.intensity >= 52)) {
    nextChapter = 'duelo';
    rival.arcLog.push(`Etapa ${completed}: duelo direto na pista contra ${rival.name}.`);
    arcNews = {
      id: `news_arc_${state.year}_${completed}_duelo`,
      dateLabel: `Arco Rival · Etapa ${completed}`,
      headline: `Capítulo 2: Duelo aberto com ${rival.name}!`,
      summary: `O confronto direto na pista transformou as farpas em batalha real contra ${rival.name}.`,
      category: 'Bastidores',
    };
  } else if (curChapter === 'duelo' && (opts?.controversialPress || decisiveOvertake || incidentHit || rival.intensity >= 65)) {
    nextChapter = 'coletiva';
    rival.arcLog.push(`Etapa ${completed}: resposta inflamada na coletiva após disputa.`);
    arcNews = {
      id: `news_arc_${state.year}_${completed}_coletiva`,
      dateLabel: `Arco Rival · Etapa ${completed}`,
      headline: `Capítulo 3: Guerra de microfones contra ${rival.name}`,
      summary: `Depois da disputa apertada, a sala de imprensa virou palco do próximo capítulo.`,
      category: 'Bastidores',
    };
  } else if (curChapter === 'coletiva' && ((titleFight && completed >= Math.floor(totalRaces * 0.5)) || incidentHit || rival.intensity >= 80)) {
    nextChapter = 'climax';
    rival.arcLog.push(`Etapa ${completed}: duelo decisivo — clímax da rivalidade!`);
    arcNews = {
      id: `news_arc_${state.year}_${completed}_climax`,
      dateLabel: `Arco Rival · Etapa ${completed}`,
      headline: `Clímax: ${state.player.surname} vs ${rival.name}!`,
      summary: `A rivalidade atingiu o ponto máximo e cada ponto vale o desfecho da temporada.`,
      category: 'Bastidores',
      highlight: true,
    };
  } else if (curChapter === 'climax' && (completed >= totalRaces || (titleFight && decisiveOvertake && completed >= totalRaces - 2))) {
    nextChapter = 'desfecho';
    rival.arcLog.push(`Desfecho da temporada: hora de selar respeito ou declarar guerra!`);
  }

  rival.arcChapter = nextChapter;
  return { nextRival: rival, arcNews, popularityBonus };
}

export function processDelayedFlagConsequences(state: CareerState): { state: CareerState; news: NewsItem[] } {
  const stamp = getCareerRoundStamp(state);
  const triggers = state.flagTriggers ?? {};
  const resolved = { ...(state.flagResolved ?? {}) };
  const flags = { ...state.flags };
  const news: NewsItem[] = [];
  let stats = { ...state.player.stats };
  let resourcePoints = state.resourcePoints;
  let balance = state.player.balance;
  let nextRacePaceBonus = state.nextRacePaceBonus;
  let rival = state.rival ? { ...state.rival } : null;

  const teamName = getPlayerTeam(state).shortName;

  const rules: { flag: string; delay: number; apply: () => void }[] = [
    {
      flag: 'secret_meeting_done',
      delay: 3,
      apply: () => {
        stats.relacaoEquipe = Math.max(10, stats.relacaoEquipe - 10);
        stats.reputacao = Math.min(100, stats.reputacao + 4);
        news.push({
          id: `news_flag_secret_${stamp}`,
          dateLabel: `Bastidores · Etapa ${state.round}`,
          headline: `Vazou a reunião secreta com equipe rival!`,
          summary: `A cúpula da ${teamName} descobriu o encontro discreto no motorhome e o clima nos boxes esfriou (-10 Relação Equipe).`,
          category: 'Bastidores',
          highlight: true,
        });
      },
    },
    {
      flag: 'board_ultimatum',
      delay: 4,
      apply: () => {
        const recent = state.seasonResults.slice(-3);
        const avgPos = recent.length > 0 ? recent.reduce((s, r) => s + r.finishPos, 0) / recent.length : 12;
        if (avgPos <= 8) {
          stats.relacaoEquipe = Math.min(100, stats.relacaoEquipe + 10);
          stats.moral = Math.min(100, stats.moral + 6);
          news.push({
            id: `news_flag_ult_ok_${stamp}`,
            dateLabel: `Diretoria · Etapa ${state.round}`,
            headline: `Diretoria da ${teamName} elogia resposta ao ultimato`,
            summary: `Média recente de P${avgPos.toFixed(1)} confirmou sua entrega. Confiança restaurada (+10 Relação).`,
            category: 'Bastidores',
          });
        } else {
          stats.relacaoEquipe = Math.max(10, stats.relacaoEquipe - 12);
          stats.moral = Math.max(10, stats.moral - 6);
          news.push({
            id: `news_flag_ult_fail_${stamp}`,
            dateLabel: `Diretoria · Etapa ${state.round}`,
            headline: `Pressão máxima após ultimato não cumprido`,
            summary: `Resultados abaixo do esperado agravaram o desgaste na ${teamName} (-12 Relação).`,
            category: 'Bastidores',
            highlight: true,
          });
        }
      },
    },
    {
      flag: 'public_critic',
      delay: 2,
      apply: () => {
        stats.relacaoEquipe = Math.max(10, stats.relacaoEquipe - 6);
        resourcePoints += 75;
        news.push({
          id: `news_flag_crit_${stamp}`,
          dateLabel: `Fábrica · Etapa ${state.round}`,
          headline: `Fábrica responde às críticas públicas com pacote extra`,
          summary: `A pressão na imprensa trouxe +75 Pontos P&D, mas deixou marcas nos boxes (-6 Relação).`,
          category: 'Bastidores',
        });
      },
    },
    {
      flag: 'hid_data_mate',
      delay: 3,
      apply: () => {
        stats.relacaoEquipe = Math.max(10, stats.relacaoEquipe - 8);
        if (rival) rival.intensity = Math.min(100, rival.intensity + 10);
        news.push({
          id: `news_flag_hid_${stamp}`,
          dateLabel: `Garagem · Etapa ${state.round}`,
          headline: `Clima pesado após telemetria escondida`,
          summary: `A equipe percebeu os dados retidos e a divisão interna aumentou (-8 Relação).`,
          category: 'Bastidores',
        });
      },
    },
    {
      flag: 'open_market_signal',
      delay: 4,
      apply: () => {
        stats.reputacao = Math.min(100, stats.reputacao + 5);
        stats.relacaoEquipe = Math.max(10, stats.relacaoEquipe - 5);
        news.push({
          id: `news_flag_mkt_${stamp}`,
          dateLabel: `Mercado · Etapa ${state.round}`,
          headline: `Empresários se movimentam após sinalização de mercado`,
          summary: `Sua declaração abriu conversas com rivais (+5 Reputação, -5 Relação atual).`,
          category: 'Mercado',
        });
      },
    },
    {
      flag: 'gray_area_wing',
      delay: 2,
      apply: () => {
        stats.reputacao = Math.max(0, stats.reputacao - 6);
        nextRacePaceBonus = Math.max(-0.2, nextRacePaceBonus - 0.12);
        news.push({
          id: `news_flag_wing_${stamp}`,
          dateLabel: `FIA · Etapa ${state.round}`,
          headline: `Diretiva técnica bane flexibilidade da asa`,
          summary: `Rivais venceram o protesto e o acerto na área cinzenta foi proibido (-0.12s no próximo GP).`,
          category: 'Regulamento',
          highlight: true,
        });
      },
    },
    {
      flag: 'crypto_deal',
      delay: 5,
      apply: () => {
        stats.reputacao = Math.max(0, stats.reputacao - 5);
        stats.popularidade = Math.max(0, (stats.popularidade ?? 30) - 6);
        balance = Math.max(0, balance - 120);
        news.push({
          id: `news_flag_crypto_${stamp}`,
          dateLabel: `Patrocínio · Etapa ${state.round}`,
          headline: `Crise no patrocinador cripto respinga na sua imagem`,
          summary: `O acordo polêmico custou caro em imagem e multa contratual (-US$ 120k, -6 Popularidade).`,
          category: 'Bastidores',
          highlight: true,
        });
      },
    },
    {
      flag: 'f1_academy_member',
      delay: 4,
      apply: () => {
        stats.reputacao = Math.min(100, stats.reputacao + 6);
        resourcePoints += 90;
        news.push({
          id: `news_flag_acad_${stamp}`,
          dateLabel: `Academia · Etapa ${state.round}`,
          headline: `Apoio da academia rende horas extras no simulador`,
          summary: `A parceria júnior entregou +90 P&D e reforçou seu nome no paddock (+6 Reputação).`,
          category: 'Bastidores',
        });
      },
    },
    {
      flag: 'pit_priority',
      delay: 3,
      apply: () => {
        stats.confiancaEngenheiro = Math.min(100, stats.confiancaEngenheiro + 5);
        stats.relacaoEquipe = Math.max(10, stats.relacaoEquipe - 4);
        news.push({
          id: `news_flag_pitp_${stamp}`,
          dateLabel: `Boxes · Etapa ${state.round}`,
          headline: `Prioridade de pit gera murmúrio do outro lado da garagem`,
          summary: `Seu engenheiro elogia a clareza tática (+5 Confiança), mas a tensão interna subiu (-4 Relação).`,
          category: 'Bastidores',
        });
      },
    },
    {
      flag: 'shared_data_mate',
      delay: 3,
      apply: () => {
        stats.relacaoEquipe = Math.min(100, stats.relacaoEquipe + 6);
        stats.confiancaEngenheiro = Math.min(100, stats.confiancaEngenheiro + 5);
        news.push({
          id: `news_flag_share_${stamp}`,
          dateLabel: `Garagem · Etapa ${state.round}`,
          headline: `Telemetria aberta acelera evolução da ${teamName}`,
          summary: `O espírito de equipe fortaleceu toda a operação (+6 Relação, +5 Confiança Eng.).`,
          category: 'Bastidores',
        });
      },
    },
    {
      flag: 'defended_factory',
      delay: 3,
      apply: () => {
        stats.relacaoEquipe = Math.min(100, stats.relacaoEquipe + 7);
        stats.moral = Math.min(100, stats.moral + 4);
        news.push({
          id: `news_flag_def_${stamp}`,
          dateLabel: `Fábrica · Etapa ${state.round}`,
          headline: `Fábrica retribui seu apoio público nos momentos difíceis`,
          summary: `A lealdade aos mecânicos virou união extra no box (+7 Relação, +4 Moral).`,
          category: 'Bastidores',
        });
      },
    },
  ];

  let changed = false;
  for (const rule of rules) {
    if (!flags[rule.flag] || resolved[rule.flag]) continue;
    const triggeredAt = triggers[rule.flag];
    if (triggeredAt === undefined) continue;
    if (stamp - triggeredAt >= rule.delay) {
      rule.apply();
      resolved[rule.flag] = true;
      changed = true;
    }
  }

  if (!changed) return { state, news: [] };
  return {
    state: {
      ...state,
      flagResolved: resolved,
      resourcePoints,
      nextRacePaceBonus,
      rival,
      player: {
        ...state.player,
        balance,
        stats,
      },
      newsFeed: [...news, ...state.newsFeed].slice(0, 40),
    },
    news,
  };
}

export function resolveRivalArcChoice(
  state: CareerState,
  resolution: 'respeito' | 'guerra'
): CareerState {
  if (!state.rival) return state;
  const isRespect = resolution === 'respeito';
  const nextPermMoral = (state.permanentMoralBonus ?? 0) + (isRespect ? 5 : 0);
  const nextPop = Math.max(0, Math.min(100, (state.player.stats.popularidade ?? 30) + (isRespect ? 2 : 10)));
  const nextMoral = Math.max(10, Math.min(100, state.player.stats.moral + (isRespect ? 5 : 2)));

  return {
    ...state,
    permanentMoralBonus: nextPermMoral,
    rival: {
      ...state.rival,
      arcChapter: 'desfecho',
      arcResolution: resolution,
      intensity: isRespect ? Math.max(15, state.rival.intensity - 20) : Math.min(100, state.rival.intensity + 25),
      lastQuote: isRespect
        ? 'Foi uma honra brigar cada centímetro com você. Respeito total.'
        : 'Agora é guerra aberta. Nos vemos na próxima curva 1!',
      arcLog: [
        ...(state.rival.arcLog ?? []),
        isRespect
          ? 'Desfecho: Respeito Mútuo (+5 moral permanente).'
          : 'Desfecho: Guerra Declarada (+popularidade, duelos mais agressivos).',
      ],
    },
    player: {
      ...state.player,
      stats: {
        ...state.player.stats,
        moral: nextMoral,
        popularidade: nextPop,
      },
    },
    newsFeed: [
      {
        id: `news_arc_end_${state.year}_${Date.now()}`,
        dateLabel: `Desfecho · ${state.year}`,
        headline: isRespect
          ? `Respeito mútuo entre ${state.player.surname} e ${state.rival.name}`
          : `GUERRA DECLARADA entre ${state.player.surname} e ${state.rival.name}!`,
        summary: isRespect
          ? 'Os dois pilotos trocaram elogios após o clímax da temporada (+5 Moral permanente).'
          : 'A rivalidade explodiu em guerra aberta: popularidade em alta e duelos intensos na pista!',
        category: 'Bastidores' as const,
        highlight: true,
      },
      ...state.newsFeed,
    ].slice(0, 40),
  };
}

export function recruitJuniorProtege(state: CareerState): CareerState | null {
  if (state.tier !== 'F2' && state.tier !== 'F1') return null;
  if (state.protege && state.protege.status === 'ativo') return null;

  const kartDrivers = getActiveTierDrivers(state, 'KART').filter((d) => !d.isPlayer && !d.retired);
  if (kartDrivers.length === 0) return null;

  const rng = mulberry32(state.seed + state.year * 211 + state.round * 17);
  const picked = kartDrivers[Math.floor(rng() * kartDrivers.length)];
  const youngAge = 14 + Math.floor(rng() * 2); // 14-15
  const hiddenPotential = 82 + Math.floor(rng() * 15); // 82-96 oculto
  const pTeam = state.teams.find((t) => t.id === picked.teamId);

  const protege: JuniorProtege = {
    driverId: picked.id,
    name: picked.name,
    age: youngAge,
    flag: picked.flag,
    nationality: picked.nationality,
    tier: 'KART',
    teamId: picked.teamId,
    teamName: pTeam?.shortName ?? 'Kart Team',
    hiddenPotential,
    stagnantSeasons: 0,
    seasonsSponsored: 0,
    status: 'ativo',
    lastResult: `Recém-apadrinhado no Kart aos ${youngAge} anos.`,
    history: [
      {
        year: state.year,
        tier: 'KART',
        teamName: pTeam?.shortName ?? 'Kart Team',
        summary: 'Início do programa de mentoria (custo: 3% do salário/ano).',
        promoted: false,
      },
    ],
  };

  return {
    ...state,
    protege,
    drivers: state.drivers.map((d) => (d.id === picked.id ? { ...d, age: youngAge } : d)),
    newsFeed: [
      {
        id: `news_prot_new_${state.year}_${picked.id}`,
        dateLabel: `Academia ${state.year}`,
        headline: `${state.player.name} apadrinha jovem promessa do Kart!`,
        summary: `${picked.name} (${youngAge} anos, ${protege.teamName}) agora integra sua Academia Júnior.`,
        category: 'Bastidores' as const,
        highlight: true,
      },
      ...state.newsFeed,
    ].slice(0, 40),
  };
}

export function computeLegacySummary(state: CareerState) {
  const totalWins = state.careerHistory.reduce((s, c) => s + c.wins, 0) + state.seasonResults.filter((r) => r.finishPos === 1).length;
  const totalPodiums = state.careerHistory.reduce((s, c) => s + c.podiums, 0) + state.seasonResults.filter((r) => r.finishPos <= 3).length;
  const totalPoles = state.careerHistory.reduce((s, c) => s + c.poles, 0) + state.seasonResults.filter((r) => r.pole).length;
  const f1Titles = state.careerHistory.filter((c) => c.tier === 'F1' && c.champion).length;
  const juniorTitles = state.careerHistory.filter((c) => c.tier !== 'F1' && c.champion).length;

  const rawLegacyScore =
    f1Titles * 450 +
    juniorTitles * 120 +
    totalWins * 35 +
    totalPodiums * 12 +
    totalPoles * 10 +
    state.unlockedAchievements.length * 15;
  const legacyScore = state.difficulty === 'Lenda' ? Math.round(rawLegacyScore * 1.3) : rawLegacyScore;

  let hallOfFameTier = 'Piloto Profissional';
  let endingTitle = 'Carreira Honrada nas Pistas';
  if (legacyScore >= 2500) {
    hallOfFameTier = 'Panteão Imortal da F1';
    endingTitle = 'O Maior de Todos os Tempos';
  } else if (legacyScore >= 1400) {
    hallOfFameTier = 'Lenda do Hall da Fama';
    endingTitle = 'Ícone Mundial do Automobilismo';
  } else if (legacyScore >= 700) {
    hallOfFameTier = 'Estrela Consagrada';
    endingTitle = 'Campeão Respeitado no Paddock';
  }

  const whatIfText =
    f1Titles > 0
      ? `E se você tivesse aceitado uma equipe rival no auge? Com ${f1Titles} título(s) mundial(is) e ${totalWins} vitórias, analistas simulam que sua assinatura em outro projeto poderia ter rendido ainda mais troféus, mas nenhum legado superaria o carinho dos fãs conquistado.`
      : `E se a sorte mecânica ou uma decisão ousada nos boxes tivesse mudado aquele GP decisivo? Mesmo sem o troféu máximo da F1, sua jornada do Kart até a elite inspirou uma geração inteira.`;

  return {
    legacyScore,
    hallOfFameTier,
    endingTitle,
    whatIfText,
    totalWins,
    totalPodiums,
    totalPoles,
    f1Titles,
    juniorTitles,
    simulatedRaces: state.simulatedRaces ?? 0,
  };
}

// ==================== NEGOCIAÇÃO DE CONTRATO JOGÁVEL ====================

const ROLE_ORDER: Record<ContractOffer['role'], number> = {
  'Segundo Piloto': 0,
  Igualdade: 1,
  'Primeiro Piloto': 2,
};

const ROLE_BY_ORDER: ContractOffer['role'][] = ['Segundo Piloto', 'Igualdade', 'Primeiro Piloto'];

export function evaluateContractCounter(params: {
  state: CareerState;
  baseOffer: ContractOffer;
  prevOffer: ContractOffer;
  terms: NegotiationTerms;
  round: number; // 1..3
  seedOffset?: number;
}): {
  outcome: 'accepted' | 'counter' | 'rejected';
  mood: NegotiationMood;
  updatedOffer: ContractOffer;
  reply: string;
} {
  const { state, baseOffer, prevOffer, terms, round, seedOffset = 0 } = params;
  const rng = mulberry32(
    state.seed + state.year * 131 + baseOffer.teamId.length * 41 + round * 17 + seedOffset * 97
  );

  const standings = getDriverStandings(state);
  const playerRank = Math.max(1, standings.findIndex((s) => s.driver.id === state.player.id) + 1);
  const totalGrid = Math.max(12, standings.length);
  const perfScore = 1 - (playerRank - 1) / Math.max(1, totalGrid - 1); // 1 (P1) .. 0 (last)

  const team = state.teams.find((t) => t.id === baseOffer.teamId) ?? getPlayerTeam(state);
  const isRenewal = team.id === getPlayerTeam(state).id;
  const pop = state.player.stats.popularidade ?? 30;
  const rel = isRenewal ? (state.player.stats.relacaoEquipe ?? 60) : 55;
  const hasSponsor = Boolean(state.personalSponsor);
  const isTopTeam = baseOffer.carRating >= 88;
  const isBackmarker = baseOffer.carRating <= 80;

  // Market alternatives in the target tier
  const tierDrivers = getActiveTierDrivers(state, baseOffer.tier);
  const playerOvr = getPlayerOverallRating(state.player);
  const strongAlternatives = tierDrivers.filter(
    (d) => d.id !== state.player.id && d.rating >= playerOvr - 2
  ).length;
  const altPenalty = Math.min(0.32, strongAlternatives * 0.025);

  // Appetite: backmarkers value popularity/sponsor heavily; top teams are stricter and care most about performance
  const budgetFactor = Math.max(-0.1, Math.min(0.12, (team.budget - 120) / 350));
  const popWeight = isBackmarker ? 0.004 : isTopTeam ? 0.0012 : 0.0025;
  const sponsorBonus = hasSponsor ? (isBackmarker ? 0.14 : isTopTeam ? 0.03 : 0.07) : 0;
  const toughness = isTopTeam ? -0.18 : isBackmarker ? 0.12 : 0;

  const appetite =
    0.16 +
    perfScore * 0.3 +
    pop * popWeight +
    ((rel - 50) / 100) * 0.14 +
    budgetFactor +
    sponsorBonus +
    toughness -
    altPenalty +
    (rng() - 0.5) * 0.22;

  // Demand cost
  const salaryCost =
    terms.salaryBoostPct === 0
      ? 0
      : terms.salaryBoostPct === 10
        ? 0.24
        : terms.salaryBoostPct === 25
          ? 0.52
          : 0.88;
  const roleDiff = Math.max(0, ROLE_ORDER[terms.role] - ROLE_ORDER[baseOffer.role]);
  const roleCost = roleDiff * (isTopTeam ? 0.26 : 0.15);
  const exitClauseCost = terms.exitClause ? (isTopTeam ? 0.14 : 0.07) : -0.04;
  const yearsDiff = Math.abs(terms.years - baseOffer.years);
  const yearsCost = yearsDiff * 0.05 + (terms.years === 3 && isTopTeam ? 0.08 : 0);
  const roundFatigue = (round - 1) * 0.1;

  const demand = salaryCost + roleCost + exitClauseCost + yearsCost + roundFatigue;
  const margin = appetite - demand;

  const mood: NegotiationMood =
    margin >= 0.08 ? 'animado' : margin >= -0.22 ? 'neutro' : 'frio';

  const targetSalary = Math.round(baseOffer.salary * (1 + terms.salaryBoostPct / 100));
  const exitText = terms.exitClause
    ? baseOffer.targetPosition <= 5
      ? 'Liberação se carro ficar fora do Top 6 construtores'
      : 'Saída livre após 1 temporada'
    : 'Sem cláusula de saída antecipada';

  if (margin >= 0.05) {
    const acceptedOffer: ContractOffer = {
      ...prevOffer,
      salary: targetSalary,
      years: terms.years,
      role: terms.role,
      winBonus: Math.round(targetSalary * 0.03),
      exitClause: exitText,
      hasExitClause: terms.exitClause,
      managerNote: `Proposta fechada com a ${team.shortName} nos seus termos!`,
    };
    return {
      outcome: 'accepted',
      mood: 'animado',
      updatedOffer: acceptedOffer,
      reply:
        terms.salaryBoostPct >= 25
          ? `"Valor alto, mas seu peso em pista e fora dela justifica. Fechamos em ${acceptedOffer.role}!"`
          : `"Temos acordo! Os termos fazem sentido para a ${team.shortName} em ${state.year + 1}."`,
    };
  }

  // Round 3 or very cold margin ends negotiation — offer disappears!
  if (round >= 3 || margin < -0.44) {
    return {
      outcome: 'rejected',
      mood: 'frio',
      updatedOffer: prevOffer,
      reply:
        round >= 3
          ? `"Já chegamos ao limite de rodadas. A ${team.shortName} retirou a proposta da mesa."`
          : `"Suas exigências estão fora da nossa realidade. Encerramos as conversas por aqui."`,
    };
  }

  // Midpoint counter-offer
  const midSalary = Math.round((prevOffer.salary + targetSalary) / 2);
  const midYears = Math.max(1, Math.min(3, Math.round((prevOffer.years + terms.years) / 2))) as 1 | 2 | 3;
  const midRoleIdx = Math.min(ROLE_ORDER[terms.role], Math.floor((ROLE_ORDER[prevOffer.role] + ROLE_ORDER[terms.role]) / 2));
  const midRole = ROLE_BY_ORDER[midRoleIdx] ?? prevOffer.role;
  const counterExit = margin >= -0.14 ? terms.exitClause : Boolean(baseOffer.hasExitClause ?? baseOffer.targetPosition <= 5);
  const counterExitText = counterExit
    ? baseOffer.targetPosition <= 5
      ? 'Liberação se carro ficar fora do Top 6 construtores'
      : 'Saída livre após 1 temporada'
    : 'Sem cláusula de saída antecipada';

  const counterOffer: ContractOffer = {
    ...prevOffer,
    salary: Math.max(prevOffer.salary, midSalary),
    years: midYears,
    role: midRole,
    winBonus: Math.round(Math.max(prevOffer.salary, midSalary) * 0.03),
    exitClause: counterExitText,
    hasExitClause: counterExit,
    managerNote: `Contra-proposta da ${team.shortName} (rodada ${round}/3).`,
  };

  return {
    outcome: 'counter',
    mood,
    updatedOffer: counterOffer,
    reply:
      mood === 'neutro'
        ? `"Não chegamos ao número pedido, mas subimos para o meio do caminho. O que acha?"`
        : `"O teto interno aperta bastante. Essa é uma contraproposta firme — pense bem antes da próxima rodada."`,
  };
}

// ==================== MODO DONO COMPLETO ====================

export const DEFAULT_RD_ALLOCATION: RdAllocation = {
  aero: 20,
  motor: 20,
  chassi: 20,
  confiabilidade: 20,
  pneus: 20,
};

export function getOwnerTeamTargetPos(team: TeamData): number {
  const rating = team.carRating;
  if (rating >= 91) return 2;
  if (rating >= 87) return 4;
  if (rating >= 83) return 6;
  return 8;
}

export function getOwnerBuyCostM(state: CareerState, team: TeamData): number {
  const playerTeam = getPlayerTeam(state);
  if (team.id === playerTeam.id) return 0; // Taking over current team is unlocked by F1 title
  return Math.max(15, Math.round((team.carRating - 72) * 3.5));
}

export function getOwnerFinancialPreview(state: CareerState, teamOverride?: TeamData, rankOverride?: number) {
  const ownedTeam =
    teamOverride ?? state.teams.find((t) => t.id === state.player.ownedTeamId) ?? getPlayerTeam(state);
  const standings = getTeamStandings(state);
  const estPos =
    rankOverride ??
    Math.max(1, standings.findIndex((s) => s.team.id === ownedTeam.id) + 1 || getOwnerTeamTargetPos(ownedTeam));
  const targetPos = state.ownerTargetPos ?? getOwnerTeamTargetPos(ownedTeam);

  // Revenues ($M)
  const prizeIncomeM = Math.max(14, Math.round(78 - (estPos - 1) * 6.5));
  const sponsorIncomeM = Math.max(12, Math.round(44 - (estPos - 1) * 2.8 + (ownedTeam.carRating - 80) * 0.6));

  // Costs ($M)
  const driversInTeam = ownedTeam.drivers
    .map((id) => state.drivers.find((d) => d.id === id))
    .filter((d): d is AIDriver => Boolean(d));
  const driverSalariesM = Number(
    driversInTeam
      .reduce((sum, d) => sum + (d.isPlayer ? state.player.salary : d.salary) / 1000, 0)
      .toFixed(1)
  );
  const avgStaff =
    ownedTeam.staff.length > 0
      ? ownedTeam.staff.reduce((sum, s) => sum + s.rating, 0) / ownedTeam.staff.length
      : 78;
  const staffCostM = Number((Math.max(8, (avgStaff - 55) * 0.55) + (ownedTeam.facilities.simulador + ownedTeam.facilities.tunelVento + ownedTeam.facilities.academia) * 1.4).toFixed(1));
  const rdSpendM = Number(Math.max(16, Math.min(48, 22 + (ownedTeam.carRating - 78) * 1.1)).toFixed(1));

  // Constructor target bonus / penalty
  const targetBonusPenaltyM =
    estPos <= targetPos ? 15 : estPos >= targetPos + 3 ? -12 : 0;

  const totalIncomeM = prizeIncomeM + sponsorIncomeM + Math.max(0, targetBonusPenaltyM);
  const totalCostM = Number((driverSalariesM + staffCostM + rdSpendM + Math.abs(Math.min(0, targetBonusPenaltyM))).toFixed(1));
  const netM = Number((prizeIncomeM + sponsorIncomeM + targetBonusPenaltyM - driverSalariesM - staffCostM - rdSpendM).toFixed(1));

  return {
    ownedTeam,
    estPos,
    targetPos,
    prizeIncomeM,
    sponsorIncomeM,
    driverSalariesM,
    staffCostM,
    rdSpendM,
    targetBonusPenaltyM,
    totalIncomeM,
    totalCostM,
    netM,
    projectedBudgetM: Number((ownedTeam.budget + netM).toFixed(1)),
  };
}

export function activateOwnerModeState(state: CareerState, teamId: string): { ok: boolean; state: CareerState; message: string } {
  if (!state.player.isOwnerModeUnlocked) {
    return { ok: false, state, message: 'Conquiste um título de F1 para desbloquear o Modo Dono.' };
  }
  const targetTeam = state.teams.find((t) => t.id === teamId && t.tier === 'F1');
  if (!targetTeam) return { ok: false, state, message: 'Equipe inválida.' };

  const costM = getOwnerBuyCostM(state, targetTeam);
  const costK = costM * 1000;
  if (costM > 0 && state.player.balance < costK) {
    return { ok: false, state, message: `Saldo insuficiente: precisa de US$ ${costM}M para comprar a equipe.` };
  }

  let nextTeams = state.teams.map((t) => ({ ...t, drivers: [...t.drivers] }));
  let nextDrivers = state.drivers.map((d) => ({ ...d }));

  // If buying a different F1 team than the player's current seat, move player into seat 0 (atomic swap)
  const playerTeam = getPlayerTeam(state);
  if (targetTeam.id !== playerTeam.id) {
    const displacedId = targetTeam.drivers[0];
    const oldTeamIdx = nextTeams.findIndex((t) => t.id === playerTeam.id);
    const newTeamIdx = nextTeams.findIndex((t) => t.id === targetTeam.id);
    if (oldTeamIdx >= 0 && newTeamIdx >= 0 && displacedId) {
      const pSlotOld = nextTeams[oldTeamIdx].drivers.indexOf(state.player.id);
      if (pSlotOld >= 0) {
        nextTeams[oldTeamIdx].drivers[pSlotOld] = displacedId;
        nextTeams[newTeamIdx].drivers[0] = state.player.id;
        nextDrivers = nextDrivers.map((d) => {
          if (d.id === state.player.id) return { ...d, teamId: targetTeam.id, tier: 'F1', isFreeAgent: false };
          if (d.id === displacedId) return { ...d, teamId: playerTeam.id, tier: 'F1', isFreeAgent: false };
          return d;
        });
      }
    }
  }

  const nextState: CareerState = {
    ...state,
    player: {
      ...state.player,
      balance: state.player.balance - costK,
      isTeamOwner: true,
      ownedTeamId: targetTeam.id,
      role: 'Primeiro Piloto',
    },
    teams: nextTeams,
    drivers: nextDrivers,
    ownerTargetPos: getOwnerTeamTargetPos(targetTeam),
    ownerRdAllocation: state.ownerRdAllocation ?? { ...DEFAULT_RD_ALLOCATION },
    ownerNegativeBudgetYears: 0,
    ownerSeasonHistory: state.ownerSeasonHistory ?? [],
    newsFeed: [
      {
        id: `news_owner_${state.year}_${targetTeam.id}`,
        dateLabel: `${state.year} · Gestão`,
        headline: `${state.player.name} assume o comando da ${targetTeam.shortName}!`,
        summary: costM > 0
          ? `Aquisição concluída por US$ ${costM}M. Meta de construtores: Top ${getOwnerTeamTargetPos(targetTeam)}.`
          : `Você agora gerencia orçamento, pilotos, staff e P&D da ${targetTeam.name}.`,
        category: 'Bastidores',
        highlight: true,
      },
      ...state.newsFeed.slice(0, 39),
    ],
  };

  return {
    ok: true,
    state: nextState,
    message: costM > 0 ? `${targetTeam.shortName} comprada por US$ ${costM}M!` : `Você assumiu a gestão da ${targetTeam.shortName}!`,
  };
}

function normalizeTierDriverNumbers(drivers: AIDriver[], tiers: Tier[]): AIDriver[] {
  const out = drivers.map((d) => ({ ...d }));
  tiers.forEach((tier) => {
    const used = new Set<number>();
    // Preserve player and existing non-colliding numbers first
    out
      .filter((d) => !d.retired && !d.isFreeAgent && d.tier === tier)
      .sort((a, b) => Number(Boolean(b.isPlayer)) - Number(Boolean(a.isPlayer)))
      .forEach((d) => {
        if (!used.has(d.number)) {
          used.add(d.number);
          return;
        }
        let n = 2;
        while (used.has(n)) n++;
        d.number = n;
        used.add(n);
      });
  });
  return out;
}

export function ownerHireOrSwapDriver(
  state: CareerState,
  driverId: string,
  slotIdx: number
): { ok: boolean; state: CareerState; message: string } {
  if (!state.player.isTeamOwner || !state.player.ownedTeamId) {
    return { ok: false, state, message: 'Modo Dono não ativo.' };
  }
  const targetTeam = state.teams.find((t) => t.id === state.player.ownedTeamId);
  const hiredDriver = state.drivers.find((d) => d.id === driverId);
  if (!targetTeam || !hiredDriver) return { ok: false, state, message: 'Piloto ou equipe não encontrados.' };
  if (hiredDriver.retired || hiredDriver.isPlayer) return { ok: false, state, message: 'Piloto indisponível.' };
  if (hiredDriver.tier !== 'F1' && hiredDriver.tier !== 'F2') {
    return { ok: false, state, message: 'Apenas pilotos da F1 ou F2 estão no mercado.' };
  }

  const displacedId = targetTeam.drivers[slotIdx];
  if (!displacedId || displacedId === driverId || displacedId === state.player.id) {
    return { ok: false, state, message: 'Assento inválido para troca.' };
  }

  const hireCostM = Math.max(2, Math.round(hiredDriver.salary / 1000));
  if (targetTeam.budget < hireCostM) {
    return { ok: false, state, message: `Orçamento insuficiente (precisa de US$ ${hireCostM}M).` };
  }

  let nextTeams = state.teams.map((t) => ({ ...t, drivers: [...t.drivers] }));
  let nextDrivers = state.drivers.map((d) => ({ ...d }));

  if (hiredDriver.isFreeAgent || !hiredDriver.teamId) {
    nextTeams = nextTeams.map((t) => {
      if (t.id !== targetTeam.id) return t;
      const nd = [...t.drivers];
      nd[slotIdx] = driverId;
      return { ...t, drivers: nd, budget: Number((t.budget - hireCostM).toFixed(1)) };
    });
    nextDrivers = nextDrivers.map((d) => {
      if (d.id === driverId) return { ...d, teamId: targetTeam.id, tier: 'F1', isFreeAgent: false };
      if (d.id === displacedId) return { ...d, teamId: '', isFreeAgent: true };
      return d;
    });
  } else {
    const oldTeamId = hiredDriver.teamId;
    const oldTeam = state.teams.find((t) => t.id === oldTeamId);
    const oldTier: Tier = oldTeam?.tier ?? 'F1';
    nextTeams = nextTeams.map((t) => {
      if (t.id === targetTeam.id) {
        const nd = [...t.drivers];
        nd[slotIdx] = driverId;
        return { ...t, drivers: nd, budget: Number((t.budget - hireCostM).toFixed(1)) };
      }
      if (t.id === oldTeamId) {
        return { ...t, drivers: t.drivers.map((id) => (id === driverId ? displacedId : id)) };
      }
      return t;
    });
    nextDrivers = nextDrivers.map((d) => {
      if (d.id === driverId) return { ...d, teamId: targetTeam.id, tier: 'F1', isFreeAgent: false };
      if (d.id === displacedId) return { ...d, teamId: oldTeamId, tier: oldTier, isFreeAgent: false };
      return d;
    });
  }
  nextDrivers = normalizeTierDriverNumbers(nextDrivers, ['F1', 'F2']);

  return {
    ok: true,
    state: {
      ...state,
      teams: nextTeams,
      drivers: nextDrivers,
      teammateRel: 62,
      newsFeed: [
        {
          id: `news_hire_${state.year}_${state.round}_${driverId}`,
          dateLabel: `${state.year} · Mercado`,
          headline: `${targetTeam.shortName} contrata ${hiredDriver.name}`,
          summary: `Troca fechada por US$ ${hireCostM}M na gestão de ${state.player.surname}.`,
          category: 'Mercado',
        },
        ...state.newsFeed.slice(0, 39),
      ],
    },
    message: `${hiredDriver.name} contratado por US$ ${hireCostM}M!`,
  };
}

export function ownerReleaseTeammate(
  state: CareerState,
  slotIdx: number
): { ok: boolean; state: CareerState; message: string } {
  if (!state.player.isTeamOwner || !state.player.ownedTeamId) {
    return { ok: false, state, message: 'Modo Dono não ativo.' };
  }
  const targetTeam = state.teams.find((t) => t.id === state.player.ownedTeamId);
  if (!targetTeam) return { ok: false, state, message: 'Equipe não encontrada.' };
  const displacedId = targetTeam.drivers[slotIdx];
  if (!displacedId || displacedId === state.player.id) {
    return { ok: false, state, message: 'Você não pode demitir o próprio carro.' };
  }
  const displaced = state.drivers.find((d) => d.id === displacedId);
  if (!displaced) return { ok: false, state, message: 'Piloto não encontrado.' };

  const severanceM = Math.max(1, Number(((displaced.salary / 1000) * 0.4).toFixed(1)));
  // Find best free agent or affordable F2 swap so the seat & grid remain 100% valid
  const freeAgent = state.drivers
    .filter((d) => !d.retired && !d.isPlayer && d.isFreeAgent && (d.tier === 'F1' || d.tier === 'F2'))
    .sort((a, b) => b.rating - a.rating)[0];
  const f2Fallback = !freeAgent
    ? state.drivers
        .filter((d) => !d.retired && !d.isPlayer && !d.isFreeAgent && d.tier === 'F2' && Boolean(d.teamId))
        .sort((a, b) => b.rating - a.rating)[0]
    : undefined;

  const replacement = freeAgent ?? f2Fallback;
  if (!replacement) {
    return { ok: false, state, message: 'Sem substituto disponível no mercado para manter o grid completo.' };
  }

  let nextTeams = state.teams.map((t) => ({ ...t, drivers: [...t.drivers] }));
  let nextDrivers = state.drivers.map((d) => ({ ...d }));

  if (freeAgent) {
    nextTeams = nextTeams.map((t) => {
      if (t.id !== targetTeam.id) return t;
      const nd = [...t.drivers];
      nd[slotIdx] = replacement.id;
      return { ...t, drivers: nd, budget: Number((t.budget - severanceM).toFixed(1)) };
    });
    nextDrivers = nextDrivers.map((d) => {
      if (d.id === displacedId) return { ...d, teamId: '', isFreeAgent: true };
      if (d.id === replacement.id) return { ...d, teamId: targetTeam.id, tier: 'F1', isFreeAgent: false };
      return d;
    });
  } else {
    const oldTeamId = replacement.teamId;
    nextTeams = nextTeams.map((t) => {
      if (t.id === targetTeam.id) {
        const nd = [...t.drivers];
        nd[slotIdx] = replacement.id;
        return { ...t, drivers: nd, budget: Number((t.budget - severanceM).toFixed(1)) };
      }
      if (t.id === oldTeamId) {
        return { ...t, drivers: t.drivers.map((id) => (id === replacement.id ? displacedId : id)) };
      }
      return t;
    });
    nextDrivers = nextDrivers.map((d) => {
      if (d.id === displacedId) return { ...d, teamId: oldTeamId, tier: 'F2', isFreeAgent: false };
      if (d.id === replacement.id) return { ...d, teamId: targetTeam.id, tier: 'F1', isFreeAgent: false };
      return d;
    });
  }
  nextDrivers = normalizeTierDriverNumbers(nextDrivers, ['F1', 'F2']);

  return {
    ok: true,
    state: {
      ...state,
      teams: nextTeams,
      drivers: nextDrivers,
      teammateRel: 60,
      newsFeed: [
        {
          id: `news_fire_${state.year}_${state.round}_${displacedId}`,
          dateLabel: `${state.year} · Mercado`,
          headline: `${targetTeam.shortName} dispensa ${displaced.surname} e chama ${replacement.name}`,
          summary: `Rescisão de US$ ${severanceM}M. Substituto assume imediatamente para manter o grid completo.`,
          category: 'Mercado',
        },
        ...state.newsFeed.slice(0, 39),
      ],
    },
    message: `${displaced.surname} dispensado (multa US$ ${severanceM}M). ${replacement.name} assume o carro!`,
  };
}

export function ownerUpgradeStaff(
  state: CareerState,
  staffIdx: number
): { ok: boolean; state: CareerState; message: string } {
  if (!state.player.isTeamOwner || !state.player.ownedTeamId) {
    return { ok: false, state, message: 'Modo Dono não ativo.' };
  }
  const team = state.teams.find((t) => t.id === state.player.ownedTeamId);
  const member = team?.staff[staffIdx];
  if (!team || !member) return { ok: false, state, message: 'Staff não encontrado.' };
  if (member.rating >= 96) return { ok: false, state, message: `${member.role} já está no nível máximo.` };
  const costM = Math.max(4, Math.round((member.rating - 60) * 0.45));
  if (team.budget < costM) return { ok: false, state, message: `Orçamento insuficiente (US$ ${costM}M).` };

  const updatedTeams = state.teams.map((t) => {
    if (t.id !== team.id) return t;
    const nextStaff = t.staff.map((s, idx) =>
      idx === staffIdx ? { ...s, rating: Math.min(96, s.rating + 3), morale: Math.min(100, s.morale + 5) } : s
    );
    return { ...t, staff: nextStaff, budget: Number((t.budget - costM).toFixed(1)) };
  });

  return {
    ok: true,
    state: { ...state, teams: updatedTeams },
    message: `${member.role} evoluído (+3) por US$ ${costM}M.`,
  };
}

export function ownerUpgradeFacilityWithBudget(
  state: CareerState,
  fac: keyof TeamFacilities
): { ok: boolean; state: CareerState; message: string } {
  if (!state.player.isTeamOwner || !state.player.ownedTeamId) {
    return { ok: false, state, message: 'Modo Dono não ativo.' };
  }
  const team = state.teams.find((t) => t.id === state.player.ownedTeamId);
  if (!team) return { ok: false, state, message: 'Equipe não encontrada.' };
  const lvl = team.facilities[fac];
  if (lvl >= 5) return { ok: false, state, message: 'Instalação já está no nível máximo.' };
  const costM = lvl * 12;
  if (team.budget < costM) return { ok: false, state, message: `Orçamento insuficiente (US$ ${costM}M).` };

  const updatedTeams = state.teams.map((t) =>
    t.id === team.id
      ? {
          ...t,
          facilities: { ...t.facilities, [fac]: lvl + 1 },
          budget: Number((t.budget - costM).toFixed(1)),
        }
      : t
  );
  return {
    ok: true,
    state: { ...state, teams: updatedTeams },
    message: `Instalação elevada para Nível ${lvl + 1} por US$ ${costM}M.`,
  };
}

export function settleOwnerSeasonFinances(state: CareerState, finalConstructorPos: number): CareerState {
  const ownedTeam = state.teams.find((t) => t.id === state.player.ownedTeamId);
  if (!ownedTeam) return state;

  const preview = getOwnerFinancialPreview(state, ownedTeam, finalConstructorPos);
  const endBudgetM = Number(Math.max(-80, Math.min(450, ownedTeam.budget + preview.netM)).toFixed(1));
  const nextNegStreak = endBudgetM < 0 ? (state.ownerNegativeBudgetYears ?? 0) + 1 : 0;
  const soldByBankruptcy = nextNegStreak >= 2;

  // Apply R&D allocation focus slightly on next year's car (bounded, respects scarcity)
  const alloc = state.ownerRdAllocation ?? DEFAULT_RD_ALLOCATION;
  const topBranch = (Object.keys(alloc) as (keyof RdAllocation)[]).sort((a, b) => alloc[b] - alloc[a])[0];
  const rdBoost = preview.rdSpendM >= 26 && !soldByBankruptcy ? 1 : 0;

  const ledger: OwnerBudgetLedger = {
    year: state.year - 1,
    constructorPos: finalConstructorPos,
    constructorTarget: preview.targetPos,
    prizeIncomeM: preview.prizeIncomeM,
    sponsorIncomeM: preview.sponsorIncomeM,
    driverSalariesM: preview.driverSalariesM,
    staffCostM: preview.staffCostM,
    rdSpendM: preview.rdSpendM,
    targetBonusPenaltyM: preview.targetBonusPenaltyM,
    netM: preview.netM,
    endBudgetM,
    soldByBankruptcy,
  };

  const updatedTeams = state.teams.map((t) => {
    if (t.id !== ownedTeam.id) return t;
    const nextUpgrades = rdBoost > 0
      ? { ...t.upgrades, [topBranch]: Math.min(99, t.upgrades[topBranch] + rdBoost) }
      : t.upgrades;
    const nextRating = rdBoost > 0
      ? Math.round((nextUpgrades.aero + nextUpgrades.motor + nextUpgrades.chassi + nextUpgrades.confiabilidade + nextUpgrades.pneus) / 5)
      : t.carRating;
    return {
      ...t,
      upgrades: nextUpgrades,
      carRating: nextRating,
      budget: soldByBankruptcy ? 45 : endBudgetM,
    };
  });

  const newsEntry: NewsItem = soldByBankruptcy
    ? {
        id: `news_bankrupt_${state.year}`,
        dateLabel: `Gestão ${state.year}`,
        headline: `CRISE: ${ownedTeam.shortName} vendida após 2 anos no vermelho!`,
        summary: `Orçamento encerrou em US$ ${endBudgetM}M. Você deixa o cargo de dono, mas segue como piloto normalmente.`,
        category: 'Bastidores',
        highlight: true,
      }
    : {
        id: `news_owner_ledger_${state.year}`,
        dateLabel: `Finanças ${state.year}`,
        headline: `${ownedTeam.shortName} fecha ano fiscal em ${preview.netM >= 0 ? '+' : ''}US$ ${preview.netM}M`,
        summary: `Construtores: ${finalConstructorPos}º (meta Top ${preview.targetPos}). Caixa atual: US$ ${endBudgetM}M.${nextNegStreak === 1 ? ' ALERTA: mais 1 ano negativo causa venda forçada.' : ''}`,
        category: 'Bastidores',
      };

  return {
    ...state,
    teams: updatedTeams,
    player: soldByBankruptcy
      ? { ...state.player, isTeamOwner: false, ownedTeamId: undefined }
      : state.player,
    ownerNegativeBudgetYears: soldByBankruptcy ? 0 : nextNegStreak,
    ownerTargetPos: soldByBankruptcy ? undefined : getOwnerTeamTargetPos(updatedTeams.find((t) => t.id === ownedTeam.id) ?? ownedTeam),
    ownerLastLedger: ledger,
    ownerSeasonHistory: [...(state.ownerSeasonHistory ?? []).slice(-9), ledger],
    newsFeed: [newsEntry, ...state.newsFeed.slice(0, 39)],
  };
}

// ==================== ORDEM DE EQUIPE (TROCA DE POSIÇÃO) ====================

export function evaluateTeamSwapOrder(params: {
  teammateRel: number;
  isOwner: boolean;
  seed: number;
}): { accepted: boolean; teammateRelDelta: number; teamRelDelta: number; quote: string } {
  const { teammateRel, isOwner, seed } = params;
  const rng = mulberry32(seed + 3031);
  // Higher relation or owner authority increases compliance; low relation risks refusal
  const baseChance = Math.max(0.1, Math.min(0.95, 0.25 + teammateRel * 0.009 + (isOwner ? 0.14 : 0)));
  const accepted = rng() < baseChance;

  if (accepted) {
    return {
      accepted: true,
      teammateRelDelta: -10,
      teamRelDelta: -2,
      quote: isOwner
        ? '"Entendido, chefe. Abrindo passagem agora."'
        : '"Certo, estou cedendo a posição para a equipe."',
    };
  }
  return {
    accepted: false,
    teammateRelDelta: -14,
    teamRelDelta: -5,
    quote: '"Não! Estou mais rápido hoje, não vou devolver minha posição!"',
  };
}

