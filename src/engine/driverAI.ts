import { AIDriver, CircuitData, DriverArchetype, ErsMode, PaceMode, Tier, TireCompound, WeatherCondition } from '../types/game';

export interface DriverAIProfile {
  aggression: number; // 35–99: overtake boldness, hard defense, incident risk
  consistency: number; // 35–99: lap-time precision & mistake resistance
  experience: number; // 20–99: chaos/wet/restart composure & strategy sense
  tyreManagement: number; // 35–99: tyre preservation & stint flexibility
  wetSkill: number; // 35–99: pace & car control on damp/wet tracks
  qualifyingPace: number; // 35–99: single-lap peak speed (Q1/Q2/Q3)
  pressureComposure: number; // 35–99: resistance to choking/errors under pressure
  archetype: DriverArchetype;
}

function clamp(val: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, Math.round(val)));
}

export function getTierTraitBaseline(tier?: Tier): number {
  if (tier === 'KART') return 40;
  if (tier === 'F4') return 49;
  if (tier === 'F3') return 59;
  if (tier === 'F2') return 69;
  return 80;
}

/** Deterministic small hash in [0, 1) from string seed so legacy/junior drivers get stable individuality. */
function stableHash(key: string): number {
  let h = 2166136261;
  for (let i = 0; i < key.length; i++) {
    h ^= key.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return ((h >>> 0) % 10000) / 10000;
}

function hashOffset(id: string, salt: string, spread: number): number {
  return (stableHash(`${id}::${salt}`) - 0.5) * 2 * spread;
}

export function computeExperienceFromAgeAndTier(age: number, tier: Tier): number {
  const tierBase: Record<Tier, number> = {
    KART: 22,
    F4: 32,
    F3: 44,
    F2: 56,
    F1: 66,
  };
  const ageMinByTier: Record<Tier, number> = {
    KART: 14,
    F4: 15,
    F3: 17,
    F2: 19,
    F1: 18,
  };
  const yearsIn = Math.max(0, age - ageMinByTier[tier]);
  const curve = tier === 'F1' ? yearsIn * 2.9 : yearsIn * 4.5;
  return clamp(tierBase[tier] + curve, 20, 99);
}

export function computeDriverArchetype(
  profile: Omit<DriverAIProfile, 'archetype'>,
  age: number
): DriverArchetype {
  if (profile.experience >= 86 && profile.pressureComposure >= 84) return 'Veterano Frio';
  if (age <= 22 && profile.aggression >= 84 && profile.experience <= 60) return 'Jovem Explosivo';

  const scores: { label: DriverArchetype; score: number }[] = [
    { label: 'Especialista em Chuva', score: profile.wetSkill - (profile.qualifyingPace + profile.tyreManagement) / 2 + 2 },
    { label: 'Classificador', score: profile.qualifyingPace - (profile.tyreManagement + profile.consistency) / 2 + 1.5 },
    { label: 'Mestre dos Pneus', score: profile.tyreManagement - (profile.aggression + profile.qualifyingPace) / 2 + 2.5 },
    { label: 'Agressivo', score: profile.aggression - profile.pressureComposure + 4 },
    { label: 'Cirúrgico', score: (profile.consistency + profile.pressureComposure) / 2 - profile.aggression * 0.85 },
    { label: 'Calculista', score: (profile.consistency + profile.experience + profile.tyreManagement) / 3 - 78 },
  ];

  scores.sort((a, b) => b.score - a.score);
  return scores[0]?.label ?? 'Calculista';
}

/**
 * Returns a complete, clamped AI driver profile.
 * Explicit fields on AIDriver always win; missing fields (legacy saves / generated rookies)
 * are derived deterministically from existing stats, age, tier, and ID hash.
 */
export function getDriverAIProfile(drv: AIDriver): DriverAIProfile {
  const base = drv.rating;
  const rc = drv.racecraft ?? base;
  const wet = clamp(drv.wetSkill ?? base, 35, 99);
  const cons = clamp(drv.consistency ?? base, 35, 99);

  const aggression = clamp(
    typeof drv.aggression === 'number' && Number.isFinite(drv.aggression)
      ? drv.aggression
      : rc * 0.55 + base * 0.35 + (drv.age <= 23 ? 6 : drv.age >= 35 ? -4 : 0) + hashOffset(drv.id, 'agg', 11),
    35,
    99
  );
  const experience = clamp(
    typeof drv.experience === 'number' && Number.isFinite(drv.experience)
      ? drv.experience
      : computeExperienceFromAgeAndTier(drv.age, drv.tier) + hashOffset(drv.id, 'exp', 4),
    20,
    99
  );
  const tyreManagement = clamp(
    typeof drv.tyreManagement === 'number' && Number.isFinite(drv.tyreManagement)
      ? drv.tyreManagement
      : cons * 0.55 + experience * 0.3 + base * 0.15 + hashOffset(drv.id, 'tyre', 8),
    35,
    99
  );
  const qualifyingPace = clamp(
    typeof drv.qualifyingPace === 'number' && Number.isFinite(drv.qualifyingPace)
      ? drv.qualifyingPace
      : base * 0.78 + rc * 0.22 + (drv.age <= 26 ? 2 : -1) + hashOffset(drv.id, 'quali', 6),
    35,
    99
  );
  const pressureComposure = clamp(
    typeof drv.pressureComposure === 'number' && Number.isFinite(drv.pressureComposure)
      ? drv.pressureComposure
      : cons * 0.5 + experience * 0.4 + base * 0.1 + hashOffset(drv.id, 'comp', 7),
    35,
    99
  );

  const core = {
    aggression,
    consistency: cons,
    experience,
    tyreManagement,
    wetSkill: wet,
    qualifyingPace,
    pressureComposure,
  };
  return {
    ...core,
    archetype: drv.archetype ?? computeDriverArchetype(core, drv.age),
  };
}

/** Ensures an AIDriver carries explicit persisted AI attributes without overwriting existing ones. */
export function enrichDriverAIProfile(drv: AIDriver): AIDriver {
  const p = getDriverAIProfile(drv);
  return {
    ...drv,
    consistency: p.consistency,
    wetSkill: p.wetSkill,
    aggression: p.aggression,
    experience: p.experience,
    tyreManagement: p.tyreManagement,
    qualifyingPace: p.qualifyingPace,
    pressureComposure: p.pressureComposure,
    archetype: p.archetype,
  };
}

/**
 * Generates a realistic rookie AI profile with slight archetype variance (no clone rookies).
 */
export function buildRookieAIProfile(params: {
  id: string;
  age: number;
  tier: Tier;
  baseRating: number;
  rng: () => number;
}): DriverAIProfile {
  const { id, age, tier, baseRating, rng } = params;
  const roll = rng();
  // Archetype bias nudges rookies toward distinct strengths & weaknesses
  let aggBias = 0;
  let consBias = 0;
  let tyreBias = 0;
  let wetBias = 0;
  let qualiBias = 0;
  let compBias = 0;
  if (roll < 0.2) {
    aggBias = 11;
    consBias = -5;
    compBias = -6;
    qualiBias = 4;
  } else if (roll < 0.4) {
    qualiBias = 8;
    tyreBias = -4;
  } else if (roll < 0.6) {
    consBias = 6;
    tyreBias = 7;
    aggBias = -5;
  } else if (roll < 0.78) {
    wetBias = 10;
    compBias = 3;
  } else {
    compBias = 8;
    consBias = 5;
  }

  const experience = clamp(computeExperienceFromAgeAndTier(age, tier) + (rng() - 0.5) * 8, 20, 99);
  const core = {
    aggression: clamp(baseRating + aggBias + (rng() - 0.5) * 14, 38, 92),
    consistency: clamp(baseRating + consBias + (rng() - 0.5) * 10, 35, 92),
    experience,
    tyreManagement: clamp(baseRating + tyreBias + (rng() - 0.5) * 12, 35, 92),
    wetSkill: clamp(baseRating + wetBias + (rng() - 0.5) * 14, 35, 95),
    qualifyingPace: clamp(baseRating + qualiBias + (rng() - 0.5) * 10, 38, 94),
    pressureComposure: clamp(baseRating + compBias + (rng() - 0.5) * 12, 35, 90),
  };
  return {
    ...core,
    archetype: computeDriverArchetype(core, age),
  };
}

/**
 * Circuit-specific driver affinity (seconds per lap bonus, positive = faster).
 * Deterministic interaction between driver traits and track DNA.
 */
export function getCircuitAffinityBonusSec(
  profile: Pick<DriverAIProfile, 'aggression' | 'consistency' | 'experience' | 'tyreManagement' | 'qualifyingPace' | 'pressureComposure'>,
  circuit: CircuitData,
  mode: 'QUALI' | 'RACE',
  tier?: Tier
): number {
  const ref = getTierTraitBaseline(tier);
  const cNorm = (v: number) => Math.max(-1.0, Math.min(1.0, (v - ref) / 22));
  if (circuit.trackType === 'Rua') {
    const score =
      cNorm(profile.pressureComposure) * 0.4 +
      cNorm(profile.consistency) * 0.35 +
      cNorm(profile.experience) * 0.25;
    return score * (mode === 'QUALI' ? 0.13 : 0.10);
  }
  if (circuit.trackType === 'Alta Velocidade') {
    const score =
      cNorm(profile.aggression) * 0.35 +
      cNorm(profile.qualifyingPace) * 0.4 +
      cNorm(profile.experience) * 0.25;
    return score * (mode === 'QUALI' ? 0.10 : 0.08);
  }
  if (circuit.trackType === 'Downforce') {
    const score =
      cNorm(profile.tyreManagement) * 0.4 +
      cNorm(profile.consistency) * 0.35 +
      cNorm(profile.qualifyingPace) * 0.25;
    return score * (mode === 'QUALI' ? 0.09 : 0.11);
  }
  // Híbrido
  const score = cNorm(profile.consistency) * 0.4 + cNorm(profile.experience) * 0.35 + cNorm(profile.aggression) * 0.25;
  return score * 0.06;
}

/**
 * Real-time psychological pressure (0–100) from concrete race circumstances.
 */
export function computeDriverPressure(params: {
  lap: number;
  totalLaps: number;
  position: number;
  gapBehindSec: number;
  gapAheadSec: number;
  weather: WeatherCondition;
  prevFlag: FlagStateLike;
  isTitleFight: boolean;
  isRivalNearby: boolean;
  rattledLaps: number;
  tyreHealth: number;
  isQualiShootout?: boolean;
}): number {
  let pressure = 10;
  const lapFrac = params.totalLaps > 0 ? params.lap / params.totalLaps : 0;

  // Position stakes
  if (params.position === 1) pressure += 20;
  else if (params.position <= 3) pressure += 13;
  else if (params.position === 10 || params.position === 11) pressure += 7; // points bubble

  // Wheel-to-wheel tension
  if (params.gapBehindSec < 0.7) pressure += 24;
  else if (params.gapBehindSec < 1.3) pressure += 14;
  if (params.gapAheadSec < 0.9 && lapFrac > 0.65) pressure += 8;

  // Championship & rivalry stakes
  if (params.isTitleFight) pressure += 14;
  if (params.isRivalNearby) pressure += 16;

  // Race phase & weather stress
  if (lapFrac >= 0.75) pressure += 12;
  if (params.lap === 1 || params.prevFlag === 'VERMELHA') pressure += 15;
  if (params.weather === 'CHUVA_FORTE') pressure += 14;
  else if (params.weather === 'GAROA' || params.weather === 'SECANDO') pressure += 9;
  if (params.tyreHealth < 35) pressure += 10;
  if (params.rattledLaps > 0) pressure += 18;
  if (params.isQualiShootout) pressure += 22;

  return Math.max(0, Math.min(100, Math.round(pressure)));
}

type FlagStateLike = 'VERDE' | 'AMARELA' | 'SC' | 'VSC' | 'VERMELHA';

/**
 * Converts raw situation pressure (0–100) into a normalized strain factor (0..1.4)
 * mitigated by composure & experience. Veterans can turn moderate pressure into focus.
 */
export function getEffectivePressureStrain(
  pressureLevel: number,
  pressureComposure: number,
  experience: number,
  tier?: Tier
): number {
  const ref = getTierTraitBaseline(tier);
  const compRel = (pressureComposure - ref) / 25; // ~ -1..+1 relative to tier peers
  const expRel = (experience - (tier === 'KART' ? 28 : tier === 'F4' ? 38 : tier === 'F3' ? 48 : tier === 'F2' ? 60 : 70)) / 30;
  const vulnerability = Math.max(0.10, Math.min(1.05, 0.45 - compRel * 0.32 - expRel * 0.18));
  return Math.max(0, Math.min(1.2, (pressureLevel / 100) * vulnerability));
}

/**
 * Individualized AI pace mode per lap based on personality, tyres, gaps & weather.
 */
export function decideAiPaceMode(params: {
  aggression: number;
  tyreManagement: number;
  experience: number;
  tyreHealth: number;
  compound: TireCompound;
  circuit: CircuitData;
  gapAheadSec: number;
  gapBehindSec: number;
  lap: number;
  totalLaps: number;
  weather: WeatherCondition;
  flag: FlagStateLike;
  hasPitStop: boolean;
  isRivalNearby: boolean;
}): PaceMode {
  const {
    aggression,
    tyreManagement,
    experience,
    tyreHealth,
    compound,
    circuit,
    gapAheadSec,
    gapBehindSec,
    lap,
    totalLaps,
    weather,
    flag,
    hasPitStop,
    isRivalNearby,
  } = params;

  if (flag !== 'VERDE') return 'POUPAR';

  const lapFrac = totalLaps > 0 ? lap / totalLaps : 0;
  const remaining = totalLaps - lap;

  // Hard tyre preservation floor — aggressive drivers wait longer before easing off
  const conserveThreshold = Math.round(30 + tyreManagement * 0.16 - (aggression - 70) * 0.18);
  if (hasPitStop && remaining > 3 && tyreHealth < conserveThreshold) {
    return 'POUPAR';
  }

  // Push in closing sprint if rubber allows
  if (remaining <= 4 && tyreHealth > 28 && (gapAheadSec < 2.2 || gapBehindSec < 1.6 || isRivalNearby)) {
    return 'ATACAR';
  }

  // Tyre-masters actively manage mid-stint on high-wear tracks when not under direct threat
  if (
    hasPitStop &&
    circuit.tyreWear === 'Alto' &&
    tyreManagement >= 82 &&
    compound === 'MACIO' &&
    lapFrac < 0.55 &&
    tyreHealth < 76 &&
    tyreHealth > 40 &&
    gapAheadSec > 1.8 &&
    gapBehindSec > 1.8 &&
    !isRivalNearby
  ) {
    return 'POUPAR';
  }

  // Aggressive drivers attack whenever close to the car ahead or rival, or on fresh tyres
  const attackGapLimit = 0.8 + (aggression - 50) * 0.022;
  const safeTyreForAttack = Math.round(52 - (aggression - 70) * 0.28 + (weather !== 'SECO' ? 6 : 0));
  if (
    (gapAheadSec < attackGapLimit || isRivalNearby || (lap === 1 && aggression >= 76)) &&
    tyreHealth > safeTyreForAttack
  ) {
    return 'ATACAR';
  }

  // Defending aggressively when chased closely by a rival or threat
  if (gapBehindSec < 0.9 && aggression >= 78 && tyreHealth > 44 && (experience >= 65 || lapFrac > 0.65)) {
    return 'ATACAR';
  }

  return 'NORMAL';
}

/**
 * Individualized AI ERS deployment (F1 only).
 */
export function decideAiErsMode(params: {
  ersPercent: number;
  aggression: number;
  experience: number;
  flag: FlagStateLike;
  lap: number;
  totalLaps: number;
  gapAheadSec: number;
  gapBehindSec: number;
  isRivalNearby: boolean;
  aiPaceMode: PaceMode;
}): ErsMode {
  const { ersPercent, aggression, experience, flag, lap, totalLaps, gapAheadSec, gapBehindSec, isRivalNearby, aiPaceMode } =
    params;
  if (ersPercent <= 0) return 'NEUTRO';
  if (flag === 'SC' || flag === 'VSC') return 'COLHER';

  const remaining = totalLaps - lap;
  const minReserve = Math.max(8, Math.round(28 - (aggression - 50) * 0.25 + (experience - 60) * 0.12));

  if (remaining <= 3 && ersPercent >= 10) return 'ATACAR';
  if (isRivalNearby && ersPercent >= Math.max(12, minReserve - 6)) return 'ATACAR';
  if ((gapAheadSec < 1.15 || gapBehindSec < 0.95) && ersPercent >= minReserve) return 'ATACAR';
  if (aiPaceMode === 'POUPAR' && ersPercent < 65) return 'COLHER';
  if (ersPercent < (experience >= 80 ? 38 : 26)) return 'COLHER';
  return 'NEUTRO';
}

/**
 * Individualized AI pit window fraction (0.36..0.68).
 * Aggressive drivers box earlier (undercut); tyre-masters extend later (overcut).
 */
export function getAiPlannedPitFrac(params: {
  carNumber: number;
  index: number;
  aggression: number;
  tyreManagement: number;
  experience: number;
  circuit: CircuitData;
}): number {
  const { carNumber, index, aggression, tyreManagement, experience, circuit } = params;
  const base = 0.48 + (((carNumber * 7 + index * 3) % 11) - 5) * 0.015; // 0.405..0.555
  const tyreShift = ((tyreManagement - 75) / 25) * 0.07; // tyre-masters go longer
  const aggShift = -((aggression - 75) / 25) * 0.05; // aggressive undercut earlier
  const expShift = circuit.overtakeDifficulty > 0.65 ? ((experience - 70) / 30) * 0.03 : 0; // tracks hard to pass reward patience/overcut
  return Math.max(0.34, Math.min(0.68, base + tyreShift + aggShift + expShift));
}

/**
 * Individualized dry compound selection matching driver's tyre management & aggression.
 */
export function pickAiDryCompound(params: {
  remainingLaps: number;
  pool: TireCompound[];
  tyreManagement: number;
  aggression: number;
}): TireCompound {
  const { remainingLaps, pool, tyreManagement, aggression } = params;
  // Tyre-masters stretch softer tyres farther; aggressive drivers reach for tougher compounds sooner
  const softWindow = Math.round(9 + (tyreManagement - 75) * 0.14 - (aggression - 75) * 0.06);
  const mediumWindow = Math.round(16 + (tyreManagement - 75) * 0.18 - (aggression - 75) * 0.08);
  if (remainingLaps <= Math.max(5, softWindow) && pool.includes('MACIO')) return 'MACIO';
  if (remainingLaps <= Math.max(11, mediumWindow) && pool.includes('MEDIO')) return 'MEDIO';
  if (pool.includes('DURO')) return 'DURO';
  return pool[0];
}

/**
 * Short readable label summarizing an opponent's style for live duel cards.
 */
export function getDuelOpponentStyleHint(params: {
  archetype?: DriverArchetype;
  aggression?: number;
  pressureComposure?: number;
  pressureLevel?: number;
  experience?: number;
}): string {
  const { archetype, aggression = 70, pressureComposure = 70, pressureLevel = 0, experience = 65 } = params;
  if (pressureLevel >= 55 && pressureComposure < 75) return 'Sob pressão · propenso a errar';
  if (archetype === 'Veterano Frio' || (experience >= 86 && pressureComposure >= 84)) return 'Veterano frio · fecha bem a porta';
  if (archetype === 'Jovem Explosivo') return 'Jovem explosivo · arrisca na freada';
  if (archetype === 'Agressivo' || aggression >= 85) return 'Agressivo · não alivia lado a lado';
  if (archetype === 'Especialista em Chuva') return 'Rei do molhado';
  if (archetype === 'Mestre dos Pneus') return 'Mestre dos pneus · forte no fim';
  if (archetype === 'Classificador') return 'Rápido em volta limpa';
  if (archetype === 'Cirúrgico') return 'Cirúrgico · raramente erra';
  return 'Calculista · ritmo sólido';
}
