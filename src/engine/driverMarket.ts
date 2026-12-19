import {
  AIDriver,
  CareerState,
  ContractOffer,
  DriverBid,
  DriverEvaluationBreakdown,
  DriverMarketState,
  MarketNegotiation,
  MarketTransferLog,
  NegotiationMood,
  NegotiationTerms,
  NewsItem,
  PreContractRecord,
  TeamData,
  Tier,
  TransferRumor,
} from '../types/game';
import type { RaceCarState } from './raceEngine';

const TIER_ORDER: Tier[] = ['KART', 'F4', 'F3', 'F2', 'F1'];

const ACADEMY_TEAM_NAMES: Record<string, string> = {
  f1_ferrari: 'Ferrari Driver Academy',
  f1_redbull: 'Red Bull Junior Team',
  f1_mercedes: 'Mercedes Junior Programme',
  f1_mclaren: 'McLaren Driver Development',
  f1_alpine: 'Alpine Academy',
  f1_williams: 'Williams Driver Academy',
  f1_aston: 'Aston Martin Young Driver',
  f1_sauber: 'Sauber Academy',
  f1_haas: 'Haas Development Program',
  f1_vcarb: 'Red Bull Junior Team',
};

const KNOWN_ACADEMIES: Record<string, string> = {
  drv_bearman: 'f1_ferrari',
  drv_leclerc: 'f1_ferrari',
  drv_antonelli: 'f1_mercedes',
  drv_russell: 'f1_mercedes',
  drv_lawson: 'f1_redbull',
  drv_hadjar: 'f1_redbull',
  drv_tsunoda: 'f1_redbull',
  drv_doohan: 'f1_alpine',
  drv_piastri: 'f1_mclaren',
  drv_norris: 'f1_mclaren',
  drv_bortoleto: 'f1_sauber',
};

const F1_ACADEMY_POOL = [
  'f1_ferrari',
  'f1_redbull',
  'f1_mercedes',
  'f1_mclaren',
  'f1_alpine',
  'f1_williams',
  'f1_aston',
  'f1_sauber',
];

function seededRng(seed: number) {
  let a = seed >>> 0;
  return function () {
    let t = (a += 0x6d2b79f5);
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function hashString(str: string): number {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return Math.abs(h);
}

export function getAcademyLabel(teamId?: string): string | null {
  if (!teamId) return null;
  return ACADEMY_TEAM_NAMES[teamId] ?? null;
}

export function createEmptyDriverMarket(): DriverMarketState {
  return {
    negotiations: [],
    preContracts: [],
    transferLog: [],
    midSeasonWindowOpen: false,
    hotSeatDriverIds: [],
    retiringSoonDriverIds: [],
  };
}

export function ensureDriverMarket(state: CareerState): DriverMarketState {
  const dm = state.driverMarket;
  if (!dm) return createEmptyDriverMarket();
  return {
    negotiations: Array.isArray(dm.negotiations) ? dm.negotiations : [],
    preContracts: Array.isArray(dm.preContracts) ? dm.preContracts : [],
    transferLog: Array.isArray(dm.transferLog) ? dm.transferLog : [],
    lastEvaluatedRoundKey: dm.lastEvaluatedRoundKey,
    midSeasonWindowOpen: Boolean(dm.midSeasonWindowOpen),
    hotSeatDriverIds: Array.isArray(dm.hotSeatDriverIds) ? dm.hotSeatDriverIds : [],
    retiringSoonDriverIds: Array.isArray(dm.retiringSoonDriverIds) ? dm.retiringSoonDriverIds : [],
  };
}

export function enrichDriverMarketProfile(driver: AIDriver): AIDriver {
  if (driver.isPlayer) {
    return {
      ...driver,
      recentResults: Array.isArray(driver.recentResults) ? driver.recentResults.slice(-5) : [],
      reputation: driver.reputation ?? 50,
      morale: driver.morale ?? 75,
      underperformanceStreak: driver.underperformanceStreak ?? 0,
      seasonsInCurrentTeam: driver.seasonsInCurrentTeam ?? 1,
    };
  }

  let academyTeamId = driver.academyTeamId ?? KNOWN_ACADEMIES[driver.id];
  if (!academyTeamId && driver.tier !== 'F1' && !driver.retired) {
    // ~55% of junior drivers are linked to an F1 academy
    const h = hashString(driver.id);
    if (h % 100 < 55) {
      academyTeamId = F1_ACADEMY_POOL[h % F1_ACADEMY_POOL.length];
    }
  }

  const baseRep =
    driver.tier === 'F1'
      ? Math.max(35, Math.min(98, Math.round(driver.rating * 0.92 + (driver.experience ?? 60) * 0.08)))
      : driver.tier === 'F2'
        ? Math.max(25, Math.min(78, Math.round(driver.rating * 0.78 + (driver.potential - 75) * 0.6)))
        : Math.max(15, Math.min(60, Math.round(driver.rating * 0.65)));

  return {
    ...driver,
    academyTeamId,
    reputation:
      typeof driver.reputation === 'number' && Number.isFinite(driver.reputation)
        ? Math.max(10, Math.min(100, Math.round(driver.reputation)))
        : baseRep,
    morale:
      typeof driver.morale === 'number' && Number.isFinite(driver.morale)
        ? Math.max(15, Math.min(100, Math.round(driver.morale)))
        : 72,
    recentResults: Array.isArray(driver.recentResults) ? driver.recentResults.slice(-5) : [],
    underperformanceStreak:
      typeof driver.underperformanceStreak === 'number' && Number.isFinite(driver.underperformanceStreak)
        ? Math.max(0, Math.round(driver.underperformanceStreak))
        : 0,
    seasonsInCurrentTeam:
      typeof driver.seasonsInCurrentTeam === 'number' && Number.isFinite(driver.seasonsInCurrentTeam)
        ? Math.max(1, Math.round(driver.seasonsInCurrentTeam))
        : 1,
  };
}

export function getExpectedFinishForTeam(team: TeamData, tierTeams: TeamData[]): number {
  const sorted = [...tierTeams].sort((a, b) => b.carRating - a.carRating);
  const rank = Math.max(0, sorted.findIndex((t) => t.id === team.id));
  // Each team has 2 cars: #1 team expects P1–P3 (~2.2), #5 expects ~10, #10 expects ~18
  return Math.max(1.5, Math.min(tierTeams.length * 2, rank * 2 + 1.8));
}

export function getDriverRecentAvg(driver: AIDriver): number | null {
  const arr = driver.recentResults;
  if (!arr || arr.length === 0) return null;
  const sum = arr.reduce((a, b) => a + b, 0);
  return Number((sum / arr.length).toFixed(1));
}

export function computeContractBuyoutM(driver: AIDriver, isPreContract = false): number {
  if (driver.isFreeAgent || !driver.teamId || driver.retired) return 0;
  // Pre-contracts for next year are free when current contract expires (<= 1 year left)
  if (isPreContract && driver.contractYears <= 1) return 0;
  const yearsToBuy = isPreContract ? Math.max(0, driver.contractYears - 1) : Math.max(1, driver.contractYears);
  if (yearsToBuy <= 0) return 0;
  const annualM = Math.max(0.25, driver.salary / 1000);
  const tierFactor = driver.tier === 'F1' ? 1.15 : driver.tier === 'F2' ? 0.85 : 0.6;
  return Number((annualM * yearsToBuy * 0.65 * tierFactor).toFixed(1));
}

export function computeExpectedMarketSalaryK(driver: AIDriver, targetTier: Tier, teamCarRating: number): number {
  const baseByTier: Record<Tier, number> = {
    KART: 8,
    F4: 42,
    F3: 185,
    F2: 560,
    F1: 1200,
  };
  if (targetTier !== 'F1') {
    const perfMult = Math.max(0.75, Math.min(1.5, 0.8 + (driver.rating - 40) * 0.015));
    return Math.round(baseByTier[targetTier] * perfMult);
  }
  const ratingBonus = Math.max(0, driver.rating - 75) * 1650;
  const repBonus = (driver.reputation ?? 60) * 75;
  const teamBoost = Math.max(0.82, 1 + (teamCarRating - 82) * 0.025);
  const ageMult = driver.age <= 22 ? 0.55 : driver.age >= 36 ? 0.85 : 1.0;
  return Math.max(1200, Math.round((baseByTier.F1 + ratingBonus + repBonus) * teamBoost * ageMult));
}

export function computeDriverMarketValueScore(driver: AIDriver): number {
  const recentAvg = getDriverRecentAvg(driver);
  const formBonus = recentAvg !== null ? Math.max(-10, 12 - recentAvg) * 0.9 : 0;
  const potBonus = Math.max(0, driver.potential - driver.rating) * (driver.age <= 24 ? 0.7 : 0.25);
  return Math.round(driver.rating + formBonus + potBonus + (driver.reputation ?? 50) * 0.1);
}

/**
 * Avalia um piloto para uma equipe considerando os 7 critérios:
 * desempenho recente, potencial, idade, salário, reputação, resultados e competitividade.
 */
export function evaluateDriverForTeam(
  state: CareerState,
  driver: AIDriver,
  team: TeamData
): DriverEvaluationBreakdown {
  const tierTeams = state.teams.filter((t) => t.tier === team.tier);
  const expectedPos = getExpectedFinishForTeam(team, tierTeams);
  const isTopTeam = team.carRating >= 88;
  const isMidfield = team.carRating >= 80 && team.carRating < 88;
  const isBackmarker = team.carRating < 80;

  // 1. Recent form (last 5 races)
  const recentAvg = getDriverRecentAvg(driver);
  const recentForm =
    recentAvg !== null
      ? Math.max(-15, Math.min(20, Math.round((expectedPos - recentAvg) * 1.4 + 8)))
      : Math.round((driver.rating - team.carRating) * 0.5 + 8);

  // 2. Potential (more valuable for rebuilding/midfield teams & young drivers)
  const potGap = Math.max(0, driver.potential - driver.rating);
  const potWeight = isBackmarker ? 1.5 : isMidfield ? 1.15 : 0.75;
  const potential = Math.round(Math.min(22, potGap * potWeight * (driver.age <= 24 ? 1.1 : 0.5)));

  // 3. Age fit
  let ageFit = 10;
  if (driver.age <= 21) ageFit = isTopTeam ? 7 : 14;
  else if (driver.age <= 29) ageFit = 15;
  else if (driver.age <= 33) ageFit = 12;
  else if (driver.age <= 37) ageFit = isTopTeam ? 9 : 6;
  else ageFit = 2;

  // 4. Salary value vs budget
  const salaryM = driver.salary / 1000;
  const budgetRatio = team.budget > 0 ? salaryM / Math.max(15, team.budget) : 0.3;
  const salaryValue = Math.max(
    -15,
    Math.min(18, Math.round(14 - budgetRatio * (isTopTeam ? 26 : isMidfield ? 38 : 52)))
  );

  // 5. Reputation (sponsor draw)
  const rep = driver.reputation ?? 55;
  const reputation = Math.round(rep * (isTopTeam ? 0.18 : 0.14));

  // 6. Season results (points & ranking)
  const pts = state.driverPoints[driver.id] ?? 0;
  const tierRank = Math.max(
    1,
    [...state.drivers]
      .filter((d) => !d.retired && !d.isFreeAgent && d.tier === driver.tier)
      .sort((a, b) => (state.driverPoints[b.id] ?? 0) - (state.driverPoints[a.id] ?? 0))
      .findIndex((d) => d.id === driver.id) + 1
  );
  const results = Math.round(Math.min(22, Math.max(2, pts * 0.08 + (22 - tierRank) * 0.55)));

  // 7. Competitiveness fit (team car rating vs driver level)
  const gap = driver.rating - team.carRating;
  let competitivenessFit = 12;
  if (isTopTeam) {
    competitivenessFit = driver.rating >= 85 ? 16 : Math.max(-6, Math.round(12 - (85 - driver.rating) * 1.4));
  } else if (isBackmarker) {
    competitivenessFit = gap > 10 ? 6 : 14;
  } else {
    competitivenessFit = Math.max(0, Math.min(16, 12 - Math.abs(gap - 2) * 0.6));
  }

  // Academy link bonus
  const isAcademyMatch =
    driver.academyTeamId === team.id ||
    (team.id === 'f1_vcarb' && driver.academyTeamId === 'f1_redbull');
  const academyBonus = isAcademyMatch ? 14 : 0;

  const totalScore = Math.round(
    recentForm + potential + ageFit + salaryValue + reputation + results + competitivenessFit + academyBonus
  );

  const reasons: string[] = [];
  if (isAcademyMatch) reasons.push(`talento da ${ACADEMY_TEAM_NAMES[driver.academyTeamId!] ?? 'academia'}`);
  if (recentAvg !== null && recentAvg <= expectedPos) reasons.push(`boa forma recente (média P${recentAvg})`);
  if (potGap >= 8 && driver.age <= 24) reasons.push(`alto potencial (${driver.potential})`);
  if (results >= 14) reasons.push('fortes resultados na temporada');
  if (rep >= 82) reasons.push('peso comercial e reputação');
  if (salaryValue >= 10 && isBackmarker) reasons.push('custo-benefício salarial');
  if (reasons.length === 0) reasons.push('perfil equilibrado para o projeto');

  return {
    totalScore,
    recentForm,
    potential,
    ageFit,
    salaryValue,
    reputation,
    results,
    competitivenessFit,
    academyBonus,
    summary: reasons.slice(0, 3).join(', '),
  };
}

/**
 * Permite que qualquer piloto IA recuse ou faça contraproposta a uma oferta.
 */
export function evaluateOfferByDriver(
  state: CareerState,
  driver: AIDriver,
  targetTeam: TeamData,
  offer: {
    salary: number; // $k/year
    years: number;
    role: 'Primeiro Piloto' | 'Segundo Piloto' | 'Igualdade';
    isPreContract?: boolean;
  },
  rng?: () => number
): {
  accepted: boolean;
  score: number;
  mood: NegotiationMood;
  reason: string;
  counterSalary?: number;
  counterRole?: 'Primeiro Piloto' | 'Segundo Piloto' | 'Igualdade';
} {
  const rand = rng ? rng() : seededRng(state.seed + hashString(driver.id) + hashString(targetTeam.id) + state.round)();
  const currentTeam = state.teams.find((t) => t.id === driver.teamId);
  const currentTierIdx = TIER_ORDER.indexOf(driver.tier);
  const targetTierIdx = TIER_ORDER.indexOf(targetTeam.tier);
  const isPromotion = targetTierIdx > currentTierIdx;
  const isDemotion = targetTierIdx < currentTierIdx;

  // Ambition & competitiveness comparison
  const expectedSalary = computeExpectedMarketSalaryK(driver, targetTeam.tier, targetTeam.carRating);
  const salaryRatio = offer.salary / Math.max(1, expectedSalary);

  const carGain = currentTeam ? targetTeam.carRating - currentTeam.carRating : 8;
  const isTopDriver = driver.rating >= 89;
  const isAcademyHome =
    driver.academyTeamId === targetTeam.id ||
    (targetTeam.id === 'f1_vcarb' && driver.academyTeamId === 'f1_redbull');

  let score = 0;

  // Promotion massively boosts acceptance
  if (isPromotion) score += 32;
  if (isDemotion) score -= driver.isFreeAgent ? 5 : 42;

  // Competitiveness
  score += Math.max(-28, Math.min(28, carGain * 2.2));
  if (isTopDriver && targetTeam.carRating < 83 && !driver.isFreeAgent) {
    score -= 22;
  }

  // Salary
  if (salaryRatio >= 1.15) score += 24;
  else if (salaryRatio >= 0.98) score += 14;
  else if (salaryRatio >= 0.85) score += 2;
  else score -= Math.round((0.9 - salaryRatio) * 85);

  // Role preference
  if (offer.role === 'Primeiro Piloto') score += 14;
  else if (offer.role === 'Igualdade') score += 6;
  else {
    score -= driver.rating >= 87 ? 20 : driver.age <= 22 ? 0 : 8;
  }

  // Loyalty / contract comfort
  if (driver.isFreeAgent) score += 26;
  if (isAcademyHome) score += 16;
  if (!driver.isFreeAgent && driver.contractYears >= 2 && carGain <= 3) score -= 14;
  if (driver.age >= 36 && offer.years >= 2) score += 8;

  // Low morale at current team makes driver eager to leave
  if ((driver.morale ?? 72) < 50) score += 15;
  if ((driver.underperformanceStreak ?? 0) >= 2) score += 12;

  score += Math.round((rand - 0.5) * 10);

  const mood: NegotiationMood = score >= 18 ? 'animado' : score >= 0 ? 'neutro' : 'frio';

  if (score >= 16) {
    const posReasons: string[] = [];
    if (isPromotion) posReasons.push(`salto para a ${targetTeam.tier}`);
    if (carGain >= 4) posReasons.push('carro mais competitivo');
    if (salaryRatio >= 1.08) posReasons.push('proposta financeira acima do mercado');
    if (offer.role === 'Primeiro Piloto') posReasons.push('status de 1º piloto');
    if (isAcademyHome) posReasons.push('ligação com a academia');
    if (driver.isFreeAgent) posReasons.push('retorno imediato ao grid');
    return {
      accepted: true,
      score,
      mood: 'animado',
      reason: `${driver.surname} aceitou pelo ${posReasons.slice(0, 2).join(' e ') || 'alinhamento do projeto'}.`,
    };
  }

  // Coherent rejection / counter reason
  let reason = `${driver.surname} recusou a proposta da ${targetTeam.shortName}.`;
  let counterSalary: number | undefined;
  let counterRole: 'Primeiro Piloto' | 'Segundo Piloto' | 'Igualdade' | undefined;

  if (isDemotion) {
    reason = `${driver.surname} recusou descer da ${driver.tier} para a ${targetTeam.tier} neste momento.`;
  } else if (isTopDriver && targetTeam.carRating < 83 && !driver.isFreeAgent) {
    reason = `${driver.surname} quer um carro capaz de disputar vitórias e recusou a ${targetTeam.shortName} (Carro ${targetTeam.carRating}).`;
  } else if (salaryRatio < 0.92) {
    counterSalary = Math.round(expectedSalary * 1.08);
    reason = `${driver.surname} considerou o salário abaixo do valor de mercado (pede ~US$ ${(counterSalary / 1000).toFixed(1)}M/ano).`;
  } else if (offer.role === 'Segundo Piloto' && driver.rating >= 85) {
    counterRole = driver.rating >= 89 ? 'Primeiro Piloto' : 'Igualdade';
    reason = `${driver.surname} não aceitou papel de 2º piloto e exige status de ${counterRole}.`;
  } else if (currentTeam && carGain < 0) {
    reason = `${driver.surname} prefere permanecer na ${currentTeam.shortName} a trocar por um carro menos competitivo.`;
  } else {
    counterSalary = Math.round(offer.salary * 1.18);
    reason = `${driver.surname} hesitou diante das garantias esportivas e pediu valorização salarial.`;
  }

  return {
    accepted: false,
    score,
    mood,
    reason,
    counterSalary,
    counterRole,
  };
}

/**
 * Atualiza forma recente, moral, reputação e sequência abaixo do esperado após cada corrida.
 */
export function recordRaceResultsInMarket(
  state: CareerState,
  finalOrder: RaceCarState[]
): CareerState {
  const tierTeams = state.teams.filter((t) => t.tier === state.tier);
  const posByDriver = new Map<string, number>();
  const teamByDriver = new Map<string, string>();
  finalOrder.forEach((car, idx) => {
    posByDriver.set(car.driverId, idx + 1);
    teamByDriver.set(car.driverId, car.teamId);
  });

  const nextDrivers = state.drivers.map((d) => {
    const pos = posByDriver.get(d.id);
    if (!pos) return enrichDriverMarketProfile(d);
    const enriched = enrichDriverMarketProfile(d);
    const nextRecent = [...(enriched.recentResults ?? []), pos].slice(-5);
    const team = tierTeams.find((t) => t.id === (teamByDriver.get(d.id) ?? d.teamId));
    const expected = team ? getExpectedFinishForTeam(team, tierTeams) : 10;

    // Compare against teammate if present
    const mateId = team?.drivers.find((id) => id !== d.id);
    const matePos = mateId ? posByDriver.get(mateId) : undefined;
    const beatMate = matePos !== undefined ? pos < matePos : pos <= expected;

    const avg = nextRecent.reduce((a, b) => a + b, 0) / nextRecent.length;
    const severelyBelow = avg > expected + 3.5 && nextRecent.length >= 3;
    const nextStreak = severelyBelow && !beatMate
      ? (enriched.underperformanceStreak ?? 0) + 1
      : avg <= expected + 1.5
        ? 0
        : Math.max(0, (enriched.underperformanceStreak ?? 0) - 1);

    const moraleDelta = pos <= 3 ? 4 : beatMate ? 2 : severelyBelow ? -4 : -1;
    const repDelta = pos === 1 ? 2 : pos <= 3 ? 1 : severelyBelow ? -1 : 0;

    return {
      ...enriched,
      recentResults: nextRecent,
      underperformanceStreak: nextStreak,
      morale: Math.max(20, Math.min(100, (enriched.morale ?? 72) + moraleDelta)),
      reputation: Math.max(15, Math.min(100, (enriched.reputation ?? 55) + repDelta)),
    };
  });

  return { ...state, drivers: nextDrivers };
}

function buildHotSeatList(state: CareerState): string[] {
  const tierTeams = state.teams.filter((t) => t.tier === state.tier);
  const hot: string[] = [];
  state.drivers.forEach((d) => {
    if (d.retired || d.isFreeAgent || d.tier !== state.tier) return;
    const team = tierTeams.find((t) => t.id === d.teamId);
    if (!team) return;
    const avg = getDriverRecentAvg(d);
    const expected = getExpectedFinishForTeam(team, tierTeams);
    if ((d.underperformanceStreak ?? 0) >= 2 || (avg !== null && (d.recentResults?.length ?? 0) >= 3 && avg > expected + 4)) {
      hot.push(d.id);
    }
  });
  return hot;
}

function buildRetiringSoonList(state: CareerState): string[] {
  return state.drivers
    .filter((d) => {
      if (d.retired || d.isPlayer || d.isFreeAgent || d.tier !== 'F1') return false;
      const team = state.teams.find((t) => t.id === d.teamId);
      const uncompetitive = (team?.carRating ?? 85) < 82;
      return d.age >= 39 || (d.age >= 36 && (d.rating <= 82 || uncompetitive));
    })
    .sort((a, b) => b.age - a.age)
    .slice(0, 3)
    .map((d) => d.id);
}

/**
 * Executa a troca atômica de um assento mantendo todas as invariantes do grid.
 */
function performAtomicDriverSwap(
  teams: TeamData[],
  drivers: AIDriver[],
  incomingId: string,
  targetTeamId: string,
  replaceDriverId: string
): boolean {
  const incoming = drivers.find((d) => d.id === incomingId);
  const outgoing = drivers.find((d) => d.id === replaceDriverId);
  const targetTeam = teams.find((t) => t.id === targetTeamId);
  if (!incoming || !outgoing || !targetTeam) return false;
  if (incoming.isPlayer || outgoing.isPlayer || incoming.retired || outgoing.retired) return false;
  if (incoming.id === outgoing.id) return false;

  const outSlot = targetTeam.drivers.indexOf(outgoing.id);
  if (outSlot < 0) return false;

  if (incoming.isFreeAgent || !incoming.teamId) {
    // Free agent replaces outgoing -> outgoing becomes free agent of target tier
    targetTeam.drivers[outSlot] = incoming.id;
    incoming.teamId = targetTeam.id;
    incoming.tier = targetTeam.tier;
    incoming.isFreeAgent = false;
    incoming.seasonsInCurrentTeam = 1;
    incoming.underperformanceStreak = 0;

    outgoing.teamId = '';
    outgoing.isFreeAgent = true;
    outgoing.tier = targetTeam.tier;
    outgoing.underperformanceStreak = 0;
    return true;
  }

  const fromTeam = teams.find((t) => t.id === incoming.teamId);
  if (!fromTeam) return false;
  const inSlot = fromTeam.drivers.indexOf(incoming.id);
  if (inSlot < 0) return false;

  // Atomic swap between fromTeam and targetTeam
  const targetTier = targetTeam.tier;
  const fromTier = fromTeam.tier;
  targetTeam.drivers[outSlot] = incoming.id;
  fromTeam.drivers[inSlot] = outgoing.id;

  incoming.teamId = targetTeam.id;
  incoming.tier = targetTier;
  incoming.isFreeAgent = false;
  incoming.seasonsInCurrentTeam = 1;
  incoming.underperformanceStreak = 0;

  outgoing.teamId = fromTeam.id;
  outgoing.tier = fromTier;
  outgoing.isFreeAgent = false;
  outgoing.seasonsInCurrentTeam = 1;
  outgoing.underperformanceStreak = 0;
  return true;
}

function normalizeTierNumbers(drivers: AIDriver[], tiers: Tier[]) {
  tiers.forEach((tier) => {
    const used = new Set<number>();
    drivers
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
}

/**
 * Abre uma negociação simultânea iniciada pelo jogador (pré-contrato ou sondagem).
 */
export function openPlayerMarketNegotiation(
  state: CareerState,
  targetTeamId: string
): { ok: boolean; state: CareerState; message: string; negotiationId?: string } {
  const dm = ensureDriverMarket(state);
  const targetTeam = state.teams.find((t) => t.id === targetTeamId);
  if (!targetTeam) return { ok: false, state, message: 'Equipe não encontrada.' };

  const playerTeam = state.teams.find((t) => t.drivers.includes(state.player.id));
  if (playerTeam && targetTeam.id === playerTeam.id) {
    return { ok: false, state, message: 'Você já tem contrato com esta equipe.' };
  }

  const alreadyOpen = dm.negotiations.find(
    (n) => n.isPlayerInvolved && n.targetTeamId === targetTeamId && n.status === 'aberta'
  );
  if (alreadyOpen) {
    return { ok: false, state, message: `Já existe uma negociação aberta com a ${targetTeam.shortName}.`, negotiationId: alreadyOpen.id };
  }

  const openPlayerCount = dm.negotiations.filter((n) => n.isPlayerInvolved && n.status === 'aberta').length;
  if (openPlayerCount >= 3) {
    return { ok: false, state, message: 'Você pode conduzir no máximo 3 negociações simultâneas.' };
  }

  const playerDrv = state.drivers.find((d) => d.id === state.player.id);
  if (!playerDrv) return { ok: false, state, message: 'Perfil de piloto não encontrado.' };

  const minWindow = Math.max(2, Math.floor(state.calendar.length * 0.35));
  if (state.round < minWindow) {
    return {
      ok: false,
      state,
      message: `A janela de pré-contratos abre após a etapa ${minWindow}.`,
    };
  }

  const existingPre = dm.preContracts.find((pc) => pc.isPlayer && pc.status === 'assinado');
  if (existingPre) {
    return {
      ok: false,
      state,
      message: `Você já assinou pré-contrato com a ${existingPre.toTeamName} para ${existingPre.effectiveYear}.`,
    };
  }

  // Respect existing contract: only negotiate free pre-contract when <= 1 year left or exit clause triggered
  const exitActive = Boolean(state.flags['exit_clause_active']) || (state.player.stats.relacaoEquipe ?? 60) < 25;
  const buyoutM = exitActive ? 0 : computeContractBuyoutM({ ...playerDrv, contractYears: state.player.contractYearsLeft, salary: state.player.salary }, true);
  if (buyoutM > targetTeam.budget * 0.35) {
    return {
      ok: false,
      state,
      message: `A ${targetTeam.shortName} recusou pagar multa rescisória de US$ ${buyoutM}M pelo seu contrato atual (${state.player.contractYearsLeft} anos).`,
    };
  }

  // Evaluate player fit using the 7 real criteria
  const enrichedPlayer: AIDriver = {
    ...enrichDriverMarketProfile(playerDrv),
    reputation: state.player.stats.reputacao,
    morale: state.player.stats.moral,
    contractYears: state.player.contractYearsLeft,
    salary: state.player.salary,
  };
  const evalRes = evaluateDriverForTeam(state, enrichedPlayer, targetTeam);

  // Category jump check
  const curIdx = TIER_ORDER.indexOf(state.tier);
  const tgtIdx = TIER_ORDER.indexOf(targetTeam.tier);
  if (tgtIdx > curIdx + 1 || tgtIdx < curIdx) {
    return { ok: false, state, message: `A ${targetTeam.shortName} (${targetTeam.tier}) não está no alcance de mercado atual.` };
  }

  const minScore = targetTeam.carRating >= 88 ? 64 : targetTeam.carRating >= 80 ? 48 : 34;
  if (evalRes.totalScore < minScore) {
    return {
      ok: false,
      state,
      message: `A ${targetTeam.shortName} recusou abrir conversas: exige mais desempenho recente/reputação (avaliação ${evalRes.totalScore}/${minScore}).`,
    };
  }

  const offeredSalary = computeExpectedMarketSalaryK(enrichedPlayer, targetTeam.tier, targetTeam.carRating);
  const role: MarketNegotiation['role'] =
    state.player.stats.reputacao >= 80 && evalRes.totalScore >= 72
      ? 'Primeiro Piloto'
      : targetTeam.carRating >= 88 && tgtIdx > curIdx
        ? 'Segundo Piloto'
        : 'Igualdade';
  const years = targetTeam.tier === 'F1' ? (evalRes.totalScore >= 75 ? 2 : 1) : 1;
  const negId = `neg_pl_${targetTeam.id}_${state.year}_${state.round}`;

  const neg: MarketNegotiation = {
    id: negId,
    driverId: state.player.id,
    driverName: state.player.name,
    driverRating: enrichedPlayer.rating,
    currentTeamId: playerTeam?.id ?? '',
    currentTeamName: playerTeam?.shortName ?? 'Sem Equipe',
    targetTeamId: targetTeam.id,
    targetTeamName: targetTeam.shortName,
    targetTeamColor: targetTeam.primaryColor,
    tier: targetTeam.tier,
    isPlayerInvolved: true,
    isPreContract: true,
    targetYear: state.year + 1,
    roundOpened: state.round,
    roundsRemaining: 4,
    roundCount: 0,
    maxRounds: 3,
    salary: offeredSalary,
    years,
    role,
    hasExitClause: targetTeam.carRating <= 87,
    buyoutM,
    mood: evalRes.totalScore >= minScore + 18 ? 'animado' : 'neutro',
    status: 'aberta',
    motivation: `Interesse motivado por ${evalRes.summary}.`,
    lastReply: `Proposta inicial de pré-contrato para ${state.year + 1}${buyoutM > 0 ? ` (disposta a cobrir multa de US$ ${buyoutM}M)` : ''}.`,
    competingBids: [],
    history: [
      {
        round: 0,
        actor: 'equipe',
        text: `${targetTeam.shortName} abriu conversa para pré-contrato (${state.year + 1}): ${evalRes.summary}.`,
        mood: evalRes.totalScore >= minScore + 18 ? 'animado' : 'neutro',
      },
    ],
  };

  // Chance of a rival team jumping into a bidding war if player is hot!
  const rivalTeams = state.teams.filter(
    (t) => t.tier === targetTeam.tier && t.id !== targetTeam.id && t.id !== playerTeam?.id
  );
  const rng = seededRng(state.seed + state.year * 97 + state.round * 41 + hashString(targetTeam.id));
  if (evalRes.totalScore >= 68 && rivalTeams.length > 0 && rng() < 0.65) {
    const rival = rivalTeams.sort((a, b) => b.carRating - a.carRating)[0];
    if (rival) {
      neg.competingBids.push({
        id: `bid_rv_${rival.id}_${state.round}`,
        teamId: rival.id,
        teamName: rival.shortName,
        teamColor: rival.primaryColor,
        tier: rival.tier,
        salary: Math.round(offeredSalary * (1.03 + rng() * 0.1)),
        years: Math.max(1, years),
        role: role === 'Segundo Piloto' ? 'Igualdade' : role,
        buyoutM,
        isPreContract: true,
        motivation: `Entrou na disputa por ${state.player.surname} para ${state.year + 1}.`,
        roundCreated: state.round,
        expiresRound: state.round + 4,
        status: 'ativa',
      });
    }
  }

  const newsEntry: NewsItem = {
    id: `news_neg_open_${negId}`,
    dateLabel: `Mercado · Etapa ${state.round + 1}`,
    headline: `${targetTeam.shortName} abre negociação com ${state.player.name}`,
    summary: neg.motivation + (neg.competingBids.length > 0 ? ` ${neg.competingBids[0].teamName} monitora para cobrir a oferta.` : ''),
    category: 'Mercado',
    highlight: true,
  };

  return {
    ok: true,
    negotiationId: negId,
    message: `Negociação iniciada com a ${targetTeam.shortName}!`,
    state: {
      ...state,
      driverMarket: {
        ...dm,
        negotiations: [neg, ...dm.negotiations].slice(0, 18),
      },
      newsFeed: [newsEntry, ...state.newsFeed].slice(0, 40),
    },
  };
}

/**
 * Envia uma contraproposta dentro de uma negociação simultânea do jogador.
 */
export function submitPlayerMarketCounter(
  state: CareerState,
  negotiationId: string,
  terms: NegotiationTerms
): { ok: boolean; state: CareerState; message: string } {
  const dm = ensureDriverMarket(state);
  const neg = dm.negotiations.find((n) => n.id === negotiationId && n.isPlayerInvolved);
  if (!neg || neg.status !== 'aberta') {
    return { ok: false, state, message: 'Negociação indisponível.' };
  }

  const team = state.teams.find((t) => t.id === neg.targetTeamId);
  if (!team) return { ok: false, state, message: 'Equipe inválida.' };

  const rng = seededRng(state.seed + state.year * 173 + state.round * 29 + neg.roundCount * 19);
  const nextRound = neg.roundCount + 1;
  const targetSalary = Math.round(neg.salary * (1 + terms.salaryBoostPct / 100));

  const rivalPressure = neg.competingBids.some((b) => b.status === 'ativa') ? 0.14 : 0;
  const repBonus = (state.player.stats.reputacao - 50) * 0.004;
  const budgetSlack = Math.max(-0.12, Math.min(0.14, (team.budget - 115) / 300));
  const appetite = 0.28 + repBonus + budgetSlack + rivalPressure + (rng() - 0.5) * 0.16;

  const salCost = terms.salaryBoostPct === 0 ? 0 : terms.salaryBoostPct === 10 ? 0.2 : terms.salaryBoostPct === 25 ? 0.45 : 0.78;
  const roleCost = terms.role === 'Primeiro Piloto' && neg.role !== 'Primeiro Piloto' ? 0.24 : 0;
  const exitCost = terms.exitClause && !neg.hasExitClause ? 0.1 : 0;
  const fatigue = (nextRound - 1) * 0.08;
  const margin = appetite - (salCost + roleCost + exitCost + fatigue);

  const playerText = `Você pediu +${terms.salaryBoostPct}% (US$ ${(targetSalary / 1000).toFixed(2)}M), ${terms.years}A, ${terms.role}${terms.exitClause ? ' c/ cláusula' : ''}.`;

  let nextNeg: MarketNegotiation;
  let toastMsg: string;

  if (margin >= 0.04) {
    nextNeg = {
      ...neg,
      roundCount: nextRound,
      salary: targetSalary,
      years: terms.years,
      role: terms.role,
      hasExitClause: terms.exitClause,
      mood: 'animado',
      status: 'aceita',
      lastReply: `"Acordo fechado! Pronto para assinar o pré-contrato para ${neg.targetYear}."`,
      history: [
        ...neg.history,
        { round: nextRound, actor: 'piloto', text: playerText, mood: 'neutro' },
        { round: nextRound, actor: 'equipe', text: `Aceitou os termos de US$ ${(targetSalary / 1000).toFixed(2)}M/ano (${terms.role}).`, mood: 'animado' },
      ],
    };
    toastMsg = `${neg.targetTeamName} aceitou sua contraproposta!`;
  } else if (nextRound >= neg.maxRounds || margin < -0.4) {
    nextNeg = {
      ...neg,
      roundCount: nextRound,
      mood: 'frio',
      status: 'recusada_equipe',
      lastReply: `"Exigências acima do nosso teto. Retiramos a proposta."`,
      history: [
        ...neg.history,
        { round: nextRound, actor: 'piloto', text: playerText, mood: 'neutro' },
        { round: nextRound, actor: 'equipe', text: 'Encerrou a negociação e retirou a proposta.', mood: 'frio' },
      ],
    };
    toastMsg = `${neg.targetTeamName} encerrou a negociação.`;
  } else {
    const midSalary = Math.round((neg.salary + targetSalary) / 2);
    const midRole =
      margin > -0.14 && terms.role === 'Primeiro Piloto' ? 'Igualdade' : neg.role;
    nextNeg = {
      ...neg,
      roundCount: nextRound,
      salary: Math.max(neg.salary, midSalary),
      years: terms.years,
      role: midRole,
      hasExitClause: margin > -0.18 ? terms.exitClause : neg.hasExitClause,
      mood: margin > -0.18 ? 'neutro' : 'frio',
      lastReply: `"Subimos para US$ ${(Math.max(neg.salary, midSalary) / 1000).toFixed(2)}M/ano (${midRole}). É nosso melhor esforço."`,
      history: [
        ...neg.history,
        { round: nextRound, actor: 'piloto', text: playerText, mood: 'neutro' },
        {
          round: nextRound,
          actor: 'equipe',
          text: `Contraproposta: US$ ${(Math.max(neg.salary, midSalary) / 1000).toFixed(2)}M/ano · ${midRole}.`,
          mood: margin > -0.18 ? 'neutro' : 'frio',
        },
      ],
    };
    toastMsg = `${neg.targetTeamName} enviou contraproposta.`;
  }

  return {
    ok: true,
    message: toastMsg,
    state: {
      ...state,
      driverMarket: {
        ...dm,
        negotiations: dm.negotiations.map((n) => (n.id === neg.id ? nextNeg : n)),
      },
    },
  };
}

/**
 * Jogador recusa voluntariamente uma negociação aberta.
 */
export function declinePlayerMarketNegotiation(
  state: CareerState,
  negotiationId: string
): CareerState {
  const dm = ensureDriverMarket(state);
  return {
    ...state,
    driverMarket: {
      ...dm,
      negotiations: dm.negotiations.map((n) =>
        n.id === negotiationId && n.isPlayerInvolved && (n.status === 'aberta' || n.status === 'aceita')
          ? {
              ...n,
              status: 'recusada_piloto',
              lastReply: 'Você recusou a proposta e manteve o foco em outras opções.',
            }
          : n
      ),
    },
  };
}

/**
 * Assina um pré-contrato do jogador para a próxima temporada, encerrando as demais negociações abertas.
 */
export function signPlayerPreContract(
  state: CareerState,
  negotiationId: string
): { ok: boolean; state: CareerState; message: string } {
  const dm = ensureDriverMarket(state);
  const neg = dm.negotiations.find((n) => n.id === negotiationId && n.isPlayerInvolved);
  if (!neg || (neg.status !== 'aberta' && neg.status !== 'aceita')) {
    return { ok: false, state, message: 'Proposta não está mais disponível.' };
  }

  const existing = dm.preContracts.find((p) => p.isPlayer && p.status === 'assinado');
  if (existing) {
    return { ok: false, state, message: `Você já tem pré-contrato assinado com a ${existing.toTeamName}.` };
  }

  const pre: PreContractRecord = {
    id: `pc_pl_${neg.targetTeamId}_${neg.targetYear}`,
    driverId: state.player.id,
    driverName: state.player.name,
    fromTeamId: neg.currentTeamId,
    fromTeamName: neg.currentTeamName,
    toTeamId: neg.targetTeamId,
    toTeamName: neg.targetTeamName,
    toTeamColor: neg.targetTeamColor,
    tier: neg.tier,
    effectiveYear: neg.targetYear,
    salary: neg.salary,
    years: neg.years,
    role: neg.role,
    hasExitClause: neg.hasExitClause,
    buyoutM: neg.buyoutM,
    motivation: neg.motivation,
    isPlayer: true,
    signedRound: state.round,
    status: 'assinado',
  };

  const nextNegotiations = dm.negotiations.map((n) => {
    if (!n.isPlayerInvolved) return n;
    if (n.id === neg.id) {
      return { ...n, status: 'aceita' as const, lastReply: `Pré-contrato assinado para ${neg.targetYear}!` };
    }
    if (n.status === 'aberta' || n.status === 'aceita') {
      return { ...n, status: 'superada' as const, lastReply: `Cancelada — piloto fechou pré-contrato com a ${neg.targetTeamName}.` };
    }
    return n;
  });

  const logEntry: MarketTransferLog = {
    id: `log_${pre.id}`,
    year: state.year,
    round: state.round + 1,
    type: 'pre_contract',
    tier: neg.tier,
    driverId: state.player.id,
    driverName: state.player.name,
    fromTeamId: neg.currentTeamId,
    fromTeamName: neg.currentTeamName,
    toTeamId: neg.targetTeamId,
    toTeamName: neg.targetTeamName,
    salary: neg.salary,
    buyoutM: neg.buyoutM,
    motivation: pre.motivation,
    headline: `Pré-contrato: ${state.player.name} fecha com a ${neg.targetTeamName} para ${neg.targetYear}`,
  };

  const newsItem: NewsItem = {
    id: `news_pc_${pre.id}`,
    dateLabel: `Mercado · Etapa ${state.round + 1}`,
    headline: `OFICIAL: ${state.player.name} assina pré-contrato com a ${neg.targetTeamName}!`,
    summary: `Válido a partir de ${neg.targetYear} (${neg.years} ano(s), ${neg.role}). ${neg.motivation}`,
    category: 'Mercado',
    highlight: true,
  };

  // Current team morale cools slightly when player signs elsewhere mid-season
  const sameTeam = neg.targetTeamId === neg.currentTeamId;
  const relDelta = sameTeam ? 0 : -6;

  return {
    ok: true,
    message: `Pré-contrato assinado com a ${neg.targetTeamName} para ${neg.targetYear}!`,
    state: {
      ...state,
      player: {
        ...state.player,
        stats: {
          ...state.player.stats,
          relacaoEquipe: Math.max(10, state.player.stats.relacaoEquipe + relDelta),
        },
      },
      driverMarket: {
        ...dm,
        negotiations: nextNegotiations,
        preContracts: [pre, ...dm.preContracts].slice(0, 16),
        transferLog: [logEntry, ...dm.transferLog].slice(0, 30),
      },
      newsFeed: [newsItem, ...state.newsFeed].slice(0, 40),
    },
  };
}

/**
 * Converte um pré-contrato assinado do jogador em ContractOffer prioritária no fim da temporada.
 */
export function buildPreContractOfferForPlayer(state: CareerState): ContractOffer | null {
  const pc = ensureDriverMarket(state).preContracts.find(
    (p) => p.isPlayer && p.status === 'assinado' && p.effectiveYear === state.year + 1
  );
  if (!pc) return null;
  const team = state.teams.find((t) => t.id === pc.toTeamId);
  if (!team) return null;
  const targetPos = Math.max(1, Math.min(15, Math.round(22 - team.carRating * 0.2)));
  return {
    id: `offer_pre_${team.id}_${state.year}`,
    teamId: team.id,
    tier: team.tier,
    teamName: team.name,
    teamColor: team.primaryColor,
    carRating: team.carRating,
    salary: pc.salary,
    years: pc.years,
    role: pc.role,
    winBonus: Math.round(pc.salary * 0.03),
    targetPosition: targetPos,
    hasExitClause: pc.hasExitClause,
    exitClause: pc.hasExitClause
      ? targetPos <= 5
        ? 'Liberação se carro ficar fora do Top 6 construtores'
        : 'Saída livre após 1 temporada'
      : 'Sem cláusula de saída antecipada',
    contractReason: `Pré-contrato assinado na etapa ${pc.signedRound + 1} (${pc.buyoutM > 0 ? `multa de US$ ${pc.buyoutM}M paga` : 'transferência gratuita'}).`,
    managerNote: `Compromisso oficial firmado em ${state.year} para correr pela ${team.shortName} em ${pc.effectiveYear}.`,
  };
}

/**
 * Contratação realista no Modo Dono: respeita contratos (multa), e o piloto pode recusar ou pedir mais!
 */
export function ownerNegotiateDriverSigning(
  state: CareerState,
  driverId: string,
  slotIdx: number,
  params: {
    offerSalaryK?: number;
    years?: 1 | 2 | 3;
    role?: 'Primeiro Piloto' | 'Segundo Piloto' | 'Igualdade';
  } = {}
): {
  ok: boolean;
  refused?: boolean;
  counterSalary?: number;
  counterRole?: 'Primeiro Piloto' | 'Segundo Piloto' | 'Igualdade';
  state: CareerState;
  message: string;
} {
  if (!state.player.isTeamOwner || !state.player.ownedTeamId) {
    return { ok: false, state, message: 'Modo Dono não ativo.' };
  }
  const targetTeam = state.teams.find((t) => t.id === state.player.ownedTeamId);
  const candidate = state.drivers.find((d) => d.id === driverId);
  if (!targetTeam || !candidate) return { ok: false, state, message: 'Piloto ou equipe não encontrados.' };
  if (candidate.retired || candidate.isPlayer) return { ok: false, state, message: 'Piloto indisponível.' };

  const displacedId = targetTeam.drivers[slotIdx];
  if (!displacedId || displacedId === driverId || displacedId === state.player.id) {
    return { ok: false, state, message: 'Assento inválido para troca.' };
  }

  const enriched = enrichDriverMarketProfile(candidate);
  const buyoutM = computeContractBuyoutM(enriched, false);
  const offerSalaryK = params.offerSalaryK ?? Math.max(candidate.salary, computeExpectedMarketSalaryK(enriched, 'F1', targetTeam.carRating));
  const years = params.years ?? 2;
  const role = params.role ?? 'Igualdade';

  const outgoing = state.drivers.find((d) => d.id === displacedId);
  const severanceM = outgoing ? Number(((outgoing.salary / 1000) * Math.max(0.35, outgoing.contractYears * 0.4)).toFixed(1)) : 0;
  const totalCostM = Number((buyoutM + severanceM + Math.max(0.5, offerSalaryK / 1000 * 0.25)).toFixed(1));

  if (targetTeam.budget < totalCostM) {
    return {
      ok: false,
      state,
      message: `Orçamento insuficiente: precisa de US$ ${totalCostM}M (multa $${buyoutM}M + rescisão $${severanceM}M + luvas).`,
    };
  }

  const evalByDriver = evaluateOfferByDriver(state, enriched, targetTeam, {
    salary: offerSalaryK,
    years,
    role,
  });

  if (!evalByDriver.accepted) {
    const dm = ensureDriverMarket(state);
    return {
      ok: false,
      refused: true,
      counterSalary: evalByDriver.counterSalary,
      counterRole: evalByDriver.counterRole,
      message: evalByDriver.reason,
      state: {
        ...state,
        driverMarket: {
          ...dm,
          negotiations: [
            {
              id: `neg_own_${candidate.id}_${state.year}_${state.round}`,
              driverId: candidate.id,
              driverName: candidate.name,
              driverRating: candidate.rating,
              currentTeamId: candidate.teamId,
              currentTeamName: state.teams.find((t) => t.id === candidate.teamId)?.shortName ?? 'Sem Equipe',
              targetTeamId: targetTeam.id,
              targetTeamName: targetTeam.shortName,
              targetTeamColor: targetTeam.primaryColor,
              tier: 'F1' as const,
              isPlayerInvolved: true,
              isPreContract: false,
              targetYear: state.year,
              roundOpened: state.round,
              roundsRemaining: 1,
              roundCount: 1,
              maxRounds: 2,
              salary: offerSalaryK,
              years,
              role,
              hasExitClause: false,
              buyoutM,
              mood: evalByDriver.mood,
              status: 'recusada_piloto' as const,
              motivation: evalByDriver.reason,
              lastReply: evalByDriver.reason,
              competingBids: [],
              history: [
                { round: 1, actor: 'piloto' as const, text: evalByDriver.reason, mood: evalByDriver.mood },
              ],
            },
            ...dm.negotiations,
          ].slice(0, 18),
        },
      },
    };
  }

  const nextTeams = state.teams.map((t) => ({ ...t, drivers: [...t.drivers] }));
  const nextDrivers = state.drivers.map((d) => ({ ...d }));
  const swapped = performAtomicDriverSwap(nextTeams, nextDrivers, driverId, targetTeam.id, displacedId);
  if (!swapped) return { ok: false, state, message: 'Não foi possível concluir a troca contratual.' };

  // Update budget, salary & contract years
  const teamRef = nextTeams.find((t) => t.id === targetTeam.id)!;
  teamRef.budget = Number((teamRef.budget - totalCostM).toFixed(1));
  const drvRef = nextDrivers.find((d) => d.id === driverId)!;
  drvRef.salary = offerSalaryK;
  drvRef.contractYears = years;
  drvRef.morale = Math.min(100, (drvRef.morale ?? 72) + 12);

  normalizeTierNumbers(nextDrivers, ['F1', 'F2', 'F3']);

  const dm = ensureDriverMarket(state);
  const logEntry: MarketTransferLog = {
    id: `log_own_${driverId}_${state.year}_${state.round}`,
    year: state.year,
    round: state.round + 1,
    type: buyoutM > 0 ? 'buyout' : 'free_agent',
    tier: 'F1',
    driverId,
    driverName: candidate.name,
    fromTeamId: candidate.teamId || undefined,
    fromTeamName: state.teams.find((t) => t.id === candidate.teamId)?.shortName,
    toTeamId: targetTeam.id,
    toTeamName: targetTeam.shortName,
    salary: offerSalaryK,
    buyoutM,
    severanceM,
    motivation: evalByDriver.reason,
    headline: `${targetTeam.shortName} assina ${candidate.name} (${buyoutM > 0 ? `multa $${buyoutM}M` : 'livre'})`,
  };

  return {
    ok: true,
    message: `${candidate.name} aceitou e assinou (${years}A · US$ ${(offerSalaryK / 1000).toFixed(1)}M/ano)! Custo total: US$ ${totalCostM}M.`,
    state: {
      ...state,
      teams: nextTeams,
      drivers: nextDrivers,
      teammateRel: 66,
      driverMarket: {
        ...dm,
        transferLog: [logEntry, ...dm.transferLog].slice(0, 30),
      },
      newsFeed: [
        {
          id: `news_own_sign_${state.year}_${state.round}_${driverId}`,
          dateLabel: `Mercado · Etapa ${state.round + 1}`,
          headline: logEntry.headline,
          summary: `${evalByDriver.reason}${severanceM > 0 ? ` Rescisão do antigo piloto: US$ ${severanceM}M.` : ''}`,
          category: 'Mercado' as const,
          highlight: true,
        },
        ...state.newsFeed,
      ].slice(0, 40),
    },
  };
}

/**
 * Avança o mercado de pilotos após cada rodada:
 * - atualiza hot seat e aposentadorias iminentes
 * - conduz negociações simultâneas e disputas entre equipes (bidding wars)
 * - executa eventuais trocas/demissões no meio da temporada ou promoções de academia
 * - gera rumores coerentes com motivos e nível de confiança
 */
export function advanceDriverMarketRound(
  state: CareerState,
  rngInput?: () => number
): { state: CareerState; news: NewsItem[]; rumors: TransferRumor[] } {
  const roundKey = `${state.year}_${state.round}`;
  const dmPrev = ensureDriverMarket(state);
  if (dmPrev.lastEvaluatedRoundKey === roundKey) {
    return { state, news: [], rumors: [] };
  }

  const rng = rngInput ?? seededRng(state.seed + state.year * 919 + state.round * 137);
  const teams = state.teams.map((t) => ({ ...t, drivers: [...t.drivers] }));
  const drivers = state.drivers.map((d) => enrichDriverMarketProfile(d));
  const news: NewsItem[] = [];
  const newRumors: TransferRumor[] = [];
  const transferLog = [...dmPrev.transferLog];
  const preContracts = [...dmPrev.preContracts];

  const minWindow = Math.max(2, Math.floor(state.calendar.length * 0.35));
  const midSeasonWindowOpen = state.round >= minWindow;

  const workingState: CareerState = { ...state, teams, drivers };
  const hotSeatIds = buildHotSeatList(workingState);
  const retiringSoonIds = buildRetiringSoonList(workingState);

  // 1. Progress existing simultaneous negotiations & bidding wars
  let negotiations = dmPrev.negotiations.map((n) => ({
    ...n,
    competingBids: [...n.competingBids],
    history: [...n.history],
  }));

  negotiations = negotiations.map((neg) => {
    if (neg.status !== 'aberta') return neg;
    const nextRem = neg.roundsRemaining - 1;

    if (neg.isPlayerInvolved) {
      // Rival team may raise a competing bid to pressure the player!
      if (neg.competingBids.length > 0 && rng() < 0.35) {
        const bid = { ...neg.competingBids[0] };
        if (bid.status === 'ativa') {
          bid.salary = Math.round(bid.salary * 1.05);
          neg.competingBids = [bid, ...neg.competingBids.slice(1)];
          neg.history.push({
            round: state.round,
            actor: 'rival',
            text: `${bid.teamName} elevou a oferta concorrente para US$ ${(bid.salary / 1000).toFixed(2)}M/ano.`,
            mood: 'animado',
          });
        }
      }
      if (nextRem <= 0) {
        return {
          ...neg,
          roundsRemaining: 0,
          status: 'encerrada' as const,
          lastReply: 'Prazo expirado sem resposta — proposta retirada.',
        };
      }
      return { ...neg, roundsRemaining: nextRem };
    }

    // AI-vs-AI simultaneous negotiation resolution!
    const drv = drivers.find((d) => d.id === neg.driverId);
    const tgtTeam = teams.find((t) => t.id === neg.targetTeamId);
    if (!drv || !tgtTeam || drv.retired || drv.isPlayer) {
      return { ...neg, status: 'encerrada' as const };
    }

    // Bidding war escalation among competing teams
    if (neg.competingBids.length > 0 && nextRem > 0) {
      const raised = neg.competingBids.map((b) => {
        if (b.status !== 'ativa') return b;
        const bTeam = teams.find((t) => t.id === b.teamId);
        if (!bTeam) return { ...b, status: 'retirada' as const };
        const maxAfford = Math.max(1500, bTeam.budget * 1000 * 0.24);
        if (rng() < 0.55 && b.salary * 1.08 <= maxAfford) {
          return { ...b, salary: Math.round(b.salary * 1.08) };
        }
        if (rng() < 0.22) {
          return { ...b, status: 'retirada' as const };
        }
        return b;
      });
      neg.competingBids = raised;
    }

    if (nextRem > 0 && rng() < 0.45) {
      return { ...neg, roundsRemaining: nextRem };
    }

    // Driver evaluates ALL active bids and picks the best — OR rejects all!
    const allBids: DriverBid[] = [
      {
        id: `main_${neg.id}`,
        teamId: neg.targetTeamId,
        teamName: neg.targetTeamName,
        teamColor: neg.targetTeamColor,
        tier: neg.tier,
        salary: neg.salary,
        years: neg.years,
        role: neg.role,
        buyoutM: neg.buyoutM,
        isPreContract: neg.isPreContract,
        motivation: neg.motivation,
        roundCreated: neg.roundOpened,
        expiresRound: state.round,
        status: 'ativa',
      },
      ...neg.competingBids.filter((b) => b.status === 'ativa'),
    ];

    const evaluated = allBids.map((bid) => {
      const bTeam = teams.find((t) => t.id === bid.teamId)!;
      const decision = evaluateOfferByDriver(workingState, drv, bTeam, {
        salary: bid.salary,
        years: bid.years,
        role: bid.role,
        isPreContract: bid.isPreContract,
      }, rng);
      return { bid, decision, team: bTeam };
    }).sort((a, b) => b.decision.score - a.decision.score);

    const winner = evaluated[0];
    if (!winner || !winner.decision.accepted) {
      const rejectReason = winner?.decision.reason ?? `${drv.surname} decidiu permanecer no projeto atual.`;
      news.push({
        id: `news_rej_${state.year}_${state.round}_${drv.id}`,
        dateLabel: `Mercado · Etapa ${state.round}`,
        headline: `${drv.name} recusa investida da ${neg.targetTeamName}`,
        summary: rejectReason,
        category: 'Mercado',
      });
      return {
        ...neg,
        roundsRemaining: 0,
        status: 'recusada_piloto' as const,
        lastReply: rejectReason,
        history: [...neg.history, { round: state.round, actor: 'piloto' as const, text: rejectReason, mood: 'frio' as const }],
      };
    }

    // Winner gets a signed pre-contract for next season!
    const alreadyHasPre = preContracts.some((p) => p.driverId === drv.id && p.status === 'assinado');
    if (!alreadyHasPre && neg.isPreContract) {
      const isWar = allBids.length > 1;
      const pc: PreContractRecord = {
        id: `pc_ai_${drv.id}_${winner.bid.teamId}_${state.year + 1}`,
        driverId: drv.id,
        driverName: drv.name,
        fromTeamId: drv.teamId,
        fromTeamName: teams.find((t) => t.id === drv.teamId)?.shortName ?? 'Sem Equipe',
        toTeamId: winner.bid.teamId,
        toTeamName: winner.bid.teamName,
        toTeamColor: winner.bid.teamColor,
        tier: winner.bid.tier,
        effectiveYear: state.year + 1,
        salary: winner.bid.salary,
        years: winner.bid.years,
        role: winner.bid.role,
        hasExitClause: winner.bid.tier === 'F1',
        buyoutM: winner.bid.buyoutM,
        motivation: isWar
          ? `Venceu disputa entre ${allBids.map((b) => b.teamName).join(' e ')}. ${winner.decision.reason}`
          : winner.decision.reason,
        isPlayer: false,
        signedRound: state.round,
        status: 'assinado',
      };
      preContracts.unshift(pc);

      const log: MarketTransferLog = {
        id: `log_${pc.id}`,
        year: state.year,
        round: state.round,
        type: isWar ? 'bidding_war' : 'pre_contract',
        tier: pc.tier,
        driverId: drv.id,
        driverName: drv.name,
        fromTeamId: pc.fromTeamId || undefined,
        fromTeamName: pc.fromTeamName,
        toTeamId: pc.toTeamId,
        toTeamName: pc.toTeamName,
        salary: pc.salary,
        buyoutM: pc.buyoutM,
        motivation: pc.motivation,
        headline: isWar
          ? `${pc.toTeamName} vence disputa por ${drv.name} para ${pc.effectiveYear}`
          : `Pré-contrato: ${drv.name} acerta com a ${pc.toTeamName} para ${pc.effectiveYear}`,
      };
      transferLog.unshift(log);

      news.push({
        id: `news_pc_ai_${state.year}_${state.round}_${drv.id}`,
        dateLabel: `Mercado · Etapa ${state.round}`,
        headline: log.headline,
        summary: log.motivation,
        category: 'Mercado',
        highlight: pc.tier === 'F1',
      });
    }

    return {
      ...neg,
      roundsRemaining: 0,
      status: 'aceita' as const,
      lastReply: winner.decision.reason,
      competingBids: evaluated.map((e, idx) => ({
        ...e.bid,
        status: idx === 0 ? 'vencedora' as const : 'superada' as const,
      })),
    };
  });

  // 2. Open new AI simultaneous negotiations & bidding wars during the market window
  const openAiNegs = negotiations.filter((n) => !n.isPlayerInvolved && n.status === 'aberta').length;
  if (midSeasonWindowOpen && openAiNegs < 3 && state.round < state.calendar.length - 1 && rng() < 0.55) {
    const focusTier: Tier = state.tier === 'F1' ? 'F1' : rng() < 0.65 ? 'F1' : state.tier;
    const tierTeams = teams.filter((t) => t.tier === focusTier);
    const candidates = drivers.filter((d) => {
      if (d.isPlayer || d.retired || d.isFreeAgent) return false;
      if (d.tier !== focusTier) return false;
      if (d.contractYears > 1) return false; // Respect existing multi-year contracts for free pre-contracts!
      if (preContracts.some((p) => p.driverId === d.id && p.status === 'assinado')) return false;
      if (negotiations.some((n) => n.driverId === d.id && n.status === 'aberta')) return false;
      return true;
    });

    if (candidates.length > 0 && tierTeams.length >= 2) {
      candidates.sort((a, b) => computeDriverMarketValueScore(b) - computeDriverMarketValueScore(a));
      const picked = candidates[Math.floor(rng() * Math.min(5, candidates.length))];
      const currentTeam = tierTeams.find((t) => t.id === picked.teamId);
      const suitors = tierTeams
        .filter((t) => t.id !== picked.teamId)
        .map((t) => ({ team: t, ev: evaluateDriverForTeam(workingState, picked, t) }))
        .filter((s) => s.ev.totalScore >= 46)
        .sort((a, b) => b.ev.totalScore - a.ev.totalScore);

      if (currentTeam && suitors.length > 0) {
        const primary = suitors[0];
        const primarySal = computeExpectedMarketSalaryK(picked, focusTier, primary.team.carRating);
        const competingBids: DriverBid[] = [];
        if (suitors.length >= 2 && rng() < 0.65) {
          const second = suitors[1];
          const secSal = Math.round(computeExpectedMarketSalaryK(picked, focusTier, second.team.carRating) * (0.98 + rng() * 0.12));
          competingBids.push({
            id: `bid_${second.team.id}_${picked.id}_${state.round}`,
            teamId: second.team.id,
            teamName: second.team.shortName,
            teamColor: second.team.primaryColor,
            tier: focusTier,
            salary: secSal,
            years: focusTier === 'F1' ? 2 : 1,
            role: picked.rating >= 86 ? 'Primeiro Piloto' : 'Igualdade',
            buyoutM: 0,
            isPreContract: true,
            motivation: second.ev.summary,
            roundCreated: state.round,
            expiresRound: state.round + 3,
            status: 'ativa',
          });
        }

        const isWar = competingBids.length > 0;
        const neg: MarketNegotiation = {
          id: `neg_ai_${picked.id}_${state.year}_${state.round}`,
          driverId: picked.id,
          driverName: picked.name,
          driverRating: picked.rating,
          currentTeamId: currentTeam.id,
          currentTeamName: currentTeam.shortName,
          targetTeamId: primary.team.id,
          targetTeamName: primary.team.shortName,
          targetTeamColor: primary.team.primaryColor,
          tier: focusTier,
          isPlayerInvolved: false,
          isPreContract: true,
          targetYear: state.year + 1,
          roundOpened: state.round,
          roundsRemaining: 2 + Math.floor(rng() * 2),
          roundCount: 1,
          maxRounds: 3,
          salary: primarySal,
          years: focusTier === 'F1' ? 2 : 1,
          role: picked.rating >= 87 ? 'Primeiro Piloto' : 'Igualdade',
          hasExitClause: focusTier === 'F1',
          buyoutM: 0,
          mood: primary.ev.totalScore >= 65 ? 'animado' : 'neutro',
          status: 'aberta',
          motivation: `Contrato perto do fim. ${primary.team.shortName} avalia: ${primary.ev.summary}.`,
          lastReply: isWar
            ? `Disputa aberta entre ${primary.team.shortName} e ${competingBids[0].teamName}!`
            : `${primary.team.shortName} formalizou sondagem por pré-contrato.`,
          competingBids,
          history: [
            {
              round: state.round,
              actor: 'equipe',
              text: isWar
                ? `Leilão iniciado: ${primary.team.shortName} e ${competingBids[0].teamName} disputam ${picked.name}.`
                : `${primary.team.shortName} abriu conversas com ${picked.name} (${primary.ev.summary}).`,
              mood: 'neutro',
            },
          ],
        };
        negotiations.unshift(neg);

        const rm: TransferRumor = {
          id: `rm_mkt_${state.year}_${state.round}_${picked.id}`,
          kind: isWar ? 'bidding_war' : 'ai_move',
          year: state.year,
          round: state.round,
          tier: focusTier,
          driverId: picked.id,
          driverName: picked.name,
          fromTeamId: currentTeam.id,
          fromTeamName: currentTeam.shortName,
          toTeamId: primary.team.id,
          toTeamName: primary.team.shortName,
          competingTeamIds: competingBids.map((b) => b.teamId),
          confidencePct: Math.min(88, 42 + Math.round(primary.ev.totalScore * 0.45)),
          reason: neg.motivation,
          headline: isWar
            ? `Disputa de mercado: ${primary.team.shortName} e ${competingBids[0].teamName} miram ${picked.surname}`
            : `${primary.team.shortName} negocia pré-contrato com ${picked.name}`,
          summary: `${neg.motivation} (Vínculo com ${currentTeam.shortName} encerra em ${state.year}.)`,
          status: 'ativo',
        };
        newRumors.push(rm);
        news.push({
          id: `news_${rm.id}`,
          dateLabel: `Mercado · Etapa ${state.round}`,
          headline: rm.headline,
          summary: rm.summary,
          category: 'Mercado',
        });
      }
    }
  }

  // 3. Rare realistic mid-season dismissal / academy promotion (NEVER touches the player)
  const midSwapReady = state.round >= 4 && state.round <= state.calendar.length - 3 && rng() < 0.14;
  if (midSwapReady && hotSeatIds.length > 0) {
    const sackedDrvId = hotSeatIds.find((id) => {
      const d = drivers.find((x) => x.id === id);
      return d && !d.isPlayer && !d.retired && !d.isFreeAgent;
    });
    const sackedDrv = sackedDrvId ? drivers.find((x) => x.id === sackedDrvId) : undefined;
    const team = sackedDrv ? teams.find((t) => t.id === sackedDrv.teamId) : undefined;
    if (sackedDrv && team) {
      const avg = getDriverRecentAvg(sackedDrv) ?? 15;
      const tierTeams = teams.filter((t) => t.tier === team.tier);
      const expected = getExpectedFinishForTeam(team, tierTeams);

      // Prefer own academy talent in tier below, else best available free agent
      const belowIdx = TIER_ORDER.indexOf(team.tier) - 1;
      const belowTier = belowIdx >= 0 ? TIER_ORDER[belowIdx] : null;
      const academyCandidate = belowTier
        ? drivers
            .filter(
              (d) =>
                !d.isPlayer &&
                !d.retired &&
                !d.isFreeAgent &&
                d.tier === belowTier &&
                (d.academyTeamId === team.id || (team.id === 'f1_vcarb' && d.academyTeamId === 'f1_redbull'))
            )
            .sort((a, b) => evaluateDriverForTeam(workingState, b, team).totalScore - evaluateDriverForTeam(workingState, a, team).totalScore)[0]
        : undefined;

      const faCandidate = drivers
        .filter((d) => !d.isPlayer && !d.retired && d.isFreeAgent && d.tier === team.tier)
        .sort((a, b) => evaluateDriverForTeam(workingState, b, team).totalScore - evaluateDriverForTeam(workingState, a, team).totalScore)[0];

      const replacement = academyCandidate ?? faCandidate;
      if (replacement) {
        const severanceM = Number(((sackedDrv.salary / 1000) * Math.max(0.4, sackedDrv.contractYears * 0.45)).toFixed(1));
        const isAcademy = Boolean(academyCandidate && replacement.id === academyCandidate.id);
        const swapped = performAtomicDriverSwap(teams, drivers, replacement.id, team.id, sackedDrv.id);
        if (swapped) {
          team.budget = Number(Math.max(10, team.budget - severanceM).toFixed(1));
          if (isAcademy) {
            replacement.rating = Math.max(team.tier === 'F1' ? 76 : replacement.rating + 3, Math.min(replacement.potential, replacement.rating + 5));
          }
          normalizeTierNumbers(drivers, ['F1', 'F2', 'F3', 'F4', 'KART']);

          const mot = isAcademy
            ? `Demissão por desempenho de ${sackedDrv.surname} (média P${avg} vs esperado P${expected.toFixed(0)}). ${replacement.surname} promovido da ${ACADEMY_TEAM_NAMES[replacement.academyTeamId ?? ''] ?? 'academia'}.`
            : `Demissão por desempenho de ${sackedDrv.surname} (média P${avg} vs esperado P${expected.toFixed(0)}). ${replacement.surname} assume como agente livre.`;

          const log: MarketTransferLog = {
            id: `log_mid_${state.year}_${state.round}_${sackedDrv.id}`,
            year: state.year,
            round: state.round,
            type: isAcademy ? 'academy_promotion' : 'sacking',
            tier: team.tier,
            driverId: replacement.id,
            driverName: replacement.name,
            fromTeamId: isAcademy ? belowTier ?? undefined : undefined,
            fromTeamName: isAcademy ? `Academia (${belowTier})` : 'Sem Equipe',
            toTeamId: team.id,
            toTeamName: team.shortName,
            severanceM,
            motivation: mot,
            headline: `TROCA NO MEIO DO ANO: ${team.shortName} dispensa ${sackedDrv.surname} e chama ${replacement.name}`,
          };
          transferLog.unshift(log);
          news.push({
            id: `news_${log.id}`,
            dateLabel: `Urgente · Etapa ${state.round}`,
            headline: log.headline,
            summary: `${mot} Rescisão paga: US$ ${severanceM}M.`,
            category: 'Mercado',
            highlight: true,
          });
        }
      }
    }
  }

  // 4. Coherent hot-seat / academy-watch rumors
  if (hotSeatIds.length > 0 && rng() < 0.38) {
    const hsId = hotSeatIds[Math.floor(rng() * hotSeatIds.length)];
    const hsDrv = drivers.find((d) => d.id === hsId && !d.isPlayer);
    const hsTeam = hsDrv ? teams.find((t) => t.id === hsDrv.teamId) : undefined;
    if (hsDrv && hsTeam) {
      const avg = getDriverRecentAvg(hsDrv);
      const rm: TransferRumor = {
        id: `rm_hs_${state.year}_${state.round}_${hsDrv.id}`,
        kind: 'hot_seat',
        year: state.year,
        round: state.round,
        tier: hsTeam.tier,
        driverId: hsDrv.id,
        driverName: hsDrv.name,
        fromTeamId: hsTeam.id,
        fromTeamName: hsTeam.shortName,
        confidencePct: Math.min(90, 50 + (hsDrv.underperformanceStreak ?? 1) * 14),
        reason: `Média recente P${avg ?? '—'} muito abaixo do esperado pelo carro da ${hsTeam.shortName}.`,
        headline: `Cadeira elétrica: ${hsTeam.shortName} perde paciência com ${hsDrv.surname}`,
        summary: `Resultados recentes abaixo do esperado deixam ${hsDrv.name} sob risco de demissão ou troca ainda em ${state.year}.`,
        status: 'ativo',
      };
      newRumors.push(rm);
    }
  }

  return {
    state: {
      ...state,
      teams,
      drivers,
      driverMarket: {
        negotiations: negotiations.slice(0, 18),
        preContracts: preContracts.slice(0, 16),
        transferLog: transferLog.slice(0, 30),
        lastEvaluatedRoundKey: roundKey,
        midSeasonWindowOpen,
        hotSeatDriverIds: hotSeatIds,
        retiringSoonDriverIds: retiringSoonIds,
      },
      activeRumors: [...newRumors, ...(state.activeRumors ?? [])].slice(0, 12),
      newsFeed: [...news, ...state.newsFeed].slice(0, 40),
    },
    news,
    rumors: newRumors,
  };
}

/**
 * Executa pré-contratos de IA na virada de temporada respeitando contratos e integridade.
 */
export function executePreContractsOnRollover(params: {
  teams: TeamData[];
  drivers: AIDriver[];
  preContracts: PreContractRecord[];
  nextYear: number;
  playerId: string;
}): {
  teams: TeamData[];
  drivers: AIDriver[];
  updatedPreContracts: PreContractRecord[];
  news: NewsItem[];
  logs: MarketTransferLog[];
} {
  const { teams, drivers, preContracts, nextYear, playerId } = params;
  const news: NewsItem[] = [];
  const logs: MarketTransferLog[] = [];

  const updatedPreContracts = preContracts.map((pc) => {
    if (pc.status !== 'assinado' || pc.effectiveYear !== nextYear) return pc;
    if (pc.isPlayer) {
      return { ...pc, status: 'executado' as const };
    }

    const drv = drivers.find((d) => d.id === pc.driverId);
    const targetTeam = teams.find((t) => t.id === pc.toTeamId);
    if (!drv || !targetTeam || drv.retired || drv.isPlayer) {
      return { ...pc, status: 'cancelado' as const };
    }
    if (drv.teamId === targetTeam.id) {
      return { ...pc, status: 'executado' as const };
    }

    const swapCandidateId = targetTeam.drivers.find((id) => id !== playerId && id !== drv.id);
    if (!swapCandidateId) {
      return { ...pc, status: 'cancelado' as const };
    }

    const swapped = performAtomicDriverSwap(teams, drivers, drv.id, targetTeam.id, swapCandidateId);
    if (!swapped) {
      return { ...pc, status: 'cancelado' as const };
    }

    drv.salary = pc.salary;
    drv.contractYears = pc.years;
    if (pc.buyoutM > 0) {
      targetTeam.budget = Number(Math.max(10, targetTeam.budget - pc.buyoutM).toFixed(1));
    }

    logs.push({
      id: `log_exec_${pc.id}`,
      year: nextYear,
      round: 0,
      type: 'pre_contract',
      tier: targetTeam.tier,
      driverId: drv.id,
      driverName: drv.name,
      fromTeamId: pc.fromTeamId || undefined,
      fromTeamName: pc.fromTeamName,
      toTeamId: targetTeam.id,
      toTeamName: targetTeam.shortName,
      salary: pc.salary,
      buyoutM: pc.buyoutM,
      motivation: pc.motivation,
      headline: `Pré-contrato confirmado: ${drv.name} estreia na ${targetTeam.shortName}`,
    });

    news.push({
      id: `news_exec_${pc.id}`,
      dateLabel: `Mercado ${nextYear}`,
      headline: `${drv.name} assume cockpit da ${targetTeam.shortName} (pré-contrato)`,
      summary: pc.motivation,
      category: 'Mercado',
      highlight: true,
    });

    return { ...pc, status: 'executado' as const };
  });

  normalizeTierNumbers(drivers, ['F1', 'F2', 'F3', 'F4', 'KART']);
  return { teams, drivers, updatedPreContracts, news, logs };
}
