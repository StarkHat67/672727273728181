import { TIER_CONFIG } from '../data/teams';
import { computeCarCircuitPerformance } from './carDevelopment';
import {
  AIDriver,
  CareerState,
  CarSetup,
  CircuitData,
  Difficulty,
  DriverArchetype,
  ErsMode,
  FlagState,
  PaceMode,
  RaceWeekendResult,
  SetupFeedback,
  SimulationStrategy,
  TeamData,
  Tier,
  TireCompound,
  WeatherCondition,
  WeatherForecast,
} from '../types/game';
import { pickEngineerRadioLine, type RadioSituation } from '../data/paddockImmersion';
import { getActiveTierDrivers, getDriverStandings, getPlayerOverallRating, getPlayerTeam, mulberry32 } from './careerEngine';
import { evaluateAiPitDecision, getTeamStrategyProfile, type TeamStrategyStyle } from './aiStrategy';
import {
  computeDriverPressure,
  decideAiErsMode,
  decideAiPaceMode,
  getCircuitAffinityBonusSec,
  getDriverAIProfile,
  getDuelOpponentStyleHint,
  getEffectivePressureStrain,
  getTierTraitBaseline,
} from './driverAI';
import {
  advanceTrackRubber,
  computeAeroInteraction,
  computeDamageEffects,
  computeTrafficPenaltySec,
  DamageArea,
  formatDamageAreaLabel,
  getCircuitAeroProfile,
  getIdealTyreTempRange,
  getInitialTrackRubber,
  getSundayRaceCraftBonusSec,
  getTrackRubberPaceDeltaSec,
  MechanicalIssueKind,
  pickRandomDamageArea,
  rollMechanicalIssue,
  updateTyreTemperature,
} from './racePhysics';
import { getTierFeatures } from './tierFeatures';
import { getRivalBehaviorModifiers } from './pressAndRivalry';

export interface RaceCarState {
  driverId: string;
  name: string;
  surname: string;
  abbr: string;
  number: number;
  teamId: string;
  teamColor: string;
  isPlayer: boolean;
  rating: number;
  carRating: number;
  wetSkill: number;
  racecraft: number;
  consistency: number;
  aggression?: number;
  experience?: number;
  tyreManagement?: number;
  qualifyingPace?: number;
  pressureComposure?: number;
  archetype?: DriverArchetype;
  aiPaceMode?: PaceMode;
  pressureLevel?: number;
  rattledLaps?: number;
  mistakeCount?: number;
  overtakesMade?: number;
  position: number;
  gridPos: number;
  totalTimeSec: number;
  lastLapSec: number;
  bestLapSec: number;
  gapToLeaderSec: number;
  compound: TireCompound;
  compoundsUsed?: TireCompound[];
  tyreHealth: number; // 100 -> 0
  fuelKg: number; // 100 -> 0
  ersPercent: number; // 0 -> 100
  pitStops: number;
  dnf: boolean;
  dnfLap?: number;
  dnfReason?: string;
  penaltySec: number;
  inPit: boolean;
  drsActive: boolean;
  posDelta: number; // gridPos - position or vs prev lap
  tyreTempC?: number;
  carDamagePct?: number;
  damageArea?: DamageArea;
  mechanicalIssueKind?: MechanicalIssueKind;
  mechanicalIssueLabel?: string;
  mechanicalPacePenalty?: number;
  ersHarvestMult?: number;
  brakeErrorMult?: number;
  inSlipstream?: boolean;
  dirtyAirSec?: number;
  trafficPenaltySec?: number;
  strategyStyle?: TeamStrategyStyle;
  lastStrategyCall?: string;
  strategyBlunders?: number;
}

export function getRaceLaps(circuit: CircuitData, tier: Tier): number {
  const factor =
    tier === 'KART' ? 1.15 : tier === 'F4' ? 1.25 : tier === 'F3' ? 1.35 : tier === 'F2' ? 1.45 : 1.5;
  return Math.round(circuit.laps * factor);
}

export function getSprintLaps(circuit: CircuitData, tier: Tier): number {
  return Math.max(5, Math.round(getRaceLaps(circuit, tier) / 3));
}

// ==================== CAR SETUP (ACERTO DO CARRO) ====================

export function getIdealSetupForCircuit(circuit: CircuitData): CarSetup {
  // Derived deterministically from trackType and overtakeDifficulty (0.2 easy .. 0.9 hard)
  const diffNorm = Math.max(0, Math.min(1, (circuit.overtakeDifficulty - 0.2) / 0.7));
  if (circuit.trackType === 'Alta Velocidade') {
    return {
      wing: Math.round(20 + diffNorm * 14), // 20..34 (baixa carga)
      suspension: Math.round(68 + diffNorm * 14), // 68..82 (mais dura)
      brake: Math.round(58 - diffNorm * 12), // 46..58 (equilíbrio dianteiro)
    };
  }
  if (circuit.trackType === 'Downforce') {
    return {
      wing: Math.round(74 + diffNorm * 16), // 74..90 (alta carga)
      suspension: Math.round(32 + diffNorm * 12), // 32..44 (mais macia)
      brake: Math.round(40 + diffNorm * 16), // 40..56
    };
  }
  if (circuit.trackType === 'Rua') {
    return {
      wing: Math.round(78 + diffNorm * 14), // 78..92
      suspension: Math.round(20 + diffNorm * 14), // 20..34 (macia nas zebras/ondulações)
      brake: Math.round(34 + diffNorm * 16), // 34..50
    };
  }
  // Híbrido
  return {
    wing: Math.round(48 + diffNorm * 18), // 48..66
    suspension: Math.round(48 + diffNorm * 12), // 48..60
    brake: Math.round(46 + diffNorm * 12), // 46..58
  };
}

export function getSetupFeedback(
  setup: CarSetup,
  circuit: CircuitData,
  engRating: number,
  seed: number,
  engTrust: number = 70
): Record<keyof CarSetup, SetupFeedback> {
  const ideal = getIdealSetupForCircuit(circuit);
  const rng = mulberry32(seed);
  // Both engineer rating and driver-engineer trust tighten setup feedback accuracy
  const trustBonus = Math.round((Math.max(0, Math.min(100, engTrust)) - 50) * 0.16);
  const effectiveRating = engRating + trustBonus;
  const noiseAmp = Math.max(0, Math.round((90 - effectiveRating) * 0.42));

  const classify = (val: number, target: number): SetupFeedback => {
    const noise = noiseAmp > 0 ? Math.round((rng() - 0.5) * 2 * noiseAmp) : 0;
    const diff = Math.abs(val - target + noise);
    if (diff <= 8) return 'no ponto';
    if (diff <= 22) return 'perto';
    return 'longe';
  };

  return {
    wing: classify(setup.wing, ideal.wing),
    suspension: classify(setup.suspension, ideal.suspension),
    brake: classify(setup.brake, ideal.brake),
  };
}

export function getSetupDirectionalHints(
  setup: CarSetup,
  circuit: CircuitData,
  engTrust: number
): Partial<Record<keyof CarSetup, string>> {
  // Real payoff for engineer trust: ≥ 65 reveals direction on off-target sliders; ≥ 82 gives sharper guidance
  if (engTrust < 65) return {};
  const ideal = getIdealSetupForCircuit(circuit);
  const hints: Partial<Record<keyof CarSetup, string>> = {};
  const threshold = engTrust >= 82 ? 8 : 14;
  if (Math.abs(setup.wing - ideal.wing) > threshold) {
    hints.wing = setup.wing < ideal.wing ? '↑ mais curva' : '↓ mais reta';
  }
  if (Math.abs(setup.suspension - ideal.suspension) > threshold) {
    hints.suspension = setup.suspension < ideal.suspension ? '↑ mais dura' : '↓ mais macia';
  }
  if (Math.abs(setup.brake - ideal.brake) > threshold) {
    hints.brake = setup.brake < ideal.brake ? '↑ mais traseiro' : '↓ mais dianteiro';
  }
  return hints;
}

export function getSetupPerformance(
  setup: CarSetup,
  circuit: CircuitData
): { paceDeltaSec: number; wearMult: number; avgError: number } {
  const ideal = getIdealSetupForCircuit(circuit);
  const eWing = Math.abs(setup.wing - ideal.wing);
  const eSusp = Math.abs(setup.suspension - ideal.suspension);
  const eBrake = Math.abs(setup.brake - ideal.brake);
  const avgError = (eWing + eSusp + eBrake) / 3;

  // Sweet spot (avgError <= 8): up to -0.25s/lap, normal wear (1.0)
  // Mid zone (8..22): smooth transition from -0.17s up to +0.10s, mild wear up to 1.05
  // Far zone (>22): ramps up to +0.35s/lap and +15% wear (1.15)
  let paceDeltaSec = 0;
  let wearMult = 1.0;

  if (avgError <= 8) {
    paceDeltaSec = -0.25 + (avgError / 8) * 0.08;
    wearMult = 1.0;
  } else if (avgError <= 22) {
    const t = (avgError - 8) / 14;
    paceDeltaSec = -0.17 + t * 0.27;
    wearMult = 1.0 + t * 0.05;
  } else {
    const t = Math.min(1, (avgError - 22) / 22);
    paceDeltaSec = 0.1 + t * 0.25;
    wearMult = 1.05 + t * 0.1;
  }

  return {
    paceDeltaSec: Number(paceDeltaSec.toFixed(3)),
    wearMult: Number(wearMult.toFixed(3)),
    avgError: Number(avgError.toFixed(1)),
  };
}

// ==================== WEATHER FORECAST WITH UNCERTAINTY ====================

export function generateWeatherForecast(
  circuit: CircuitData,
  totalLaps: number,
  initialWeather: WeatherCondition,
  seed: number
): WeatherForecast {
  const rng = mulberry32(seed + 4177);

  if (initialWeather !== 'SECO') {
    const prob = Math.min(85, Math.max(40, Math.round(55 + circuit.rainChance * 35)));
    return {
      initialWeather,
      rainStartLapTrue: null,
      rainPredictedLap: null,
      rainProbabilityPct: prob,
      willActuallyRain: true,
      headline:
        initialWeather === 'CHUVA_FORTE'
          ? `Pista molhada na largada; ${prob}% de chuva persistente na primeira metade.`
          : `Garoa na largada; ${prob}% de instabilidade ao longo da prova.`,
    };
  }

  // Decide forecast rain probability (bounded, never 100% certainty)
  const rawChance = Math.min(0.85, Math.max(0.12, circuit.rainChance * 1.15));
  const forecastSaysRain = rng() < rawChance;
  const accuracyMatch = rng() < 0.75; // ~75% accurate prediction window

  const minLap = Math.max(4, Math.round(totalLaps * 0.22));
  const maxLap = Math.max(minLap + 2, Math.round(totalLaps * 0.78));
  const trueLap = minLap + Math.floor(rng() * (maxLap - minLap + 1));
  const timingErr = Math.floor(rng() * 7) - 3; // -3 .. +3 laps
  const predictedLap = Math.max(3, Math.min(totalLaps - 2, trueLap + timingErr));

  if (forecastSaysRain) {
    const pct = Math.min(85, Math.max(45, Math.round(rawChance * 100 + (rng() - 0.5) * 14)));
    const willActuallyRain = accuracyMatch; // 75% true positive
    return {
      initialWeather: 'SECO',
      rainStartLapTrue: willActuallyRain ? trueLap : null,
      rainPredictedLap: predictedLap,
      rainProbabilityPct: pct,
      willActuallyRain,
      headline: `Início seco; ${pct}% de chance de chuva a partir da volta ${predictedLap} (±3 voltas).`,
    };
  }

  const pct = Math.min(35, Math.max(10, Math.round(rawChance * 45 + rng() * 10)));
  const willActuallyRain = !accuracyMatch; // 25% surprise rain
  return {
    initialWeather: 'SECO',
    rainStartLapTrue: willActuallyRain ? trueLap : null,
    rainPredictedLap: null,
    rainProbabilityPct: pct,
    willActuallyRain,
    headline: `Início seco; apenas ${pct}% de chance de chuva isolada durante a prova.`,
  };
}

export interface QualiEntry {
  driverId: string;
  name: string;
  surname: string;
  teamId: string;
  teamAbbr: string;
  teamColor: string;
  isPlayer: boolean;
  q1Sec: number;
  q2Sec?: number;
  q3Sec?: number;
  eliminatedIn?: 'Q1' | 'Q2';
  bestSec: number;
  s1: number;
  s2: number;
  s3: number;
}

export interface RadioPrompt {
  id: string;
  sender: string;
  message: string;
  options: {
    id: string;
    label: string;
    effectDesc: string;
    action: 'BOX_NOW' | 'STAY_OUT' | 'LET_MATE_PASS' | 'HOLD_POS' | 'PUSH_HARD' | 'SAVE_MODE';
    moralDelta: number;
    trustDelta: number;
    teamRelDelta: number;
  }[];
}

export const MAX_INTERRUPTS_PER_RACE = 3;
export const MIN_INTERRUPT_LAP_GAP = 4;

export interface RaceToastPrompt {
  id: string;
  kind: 'PIT' | 'TEAM_ORDER';
  sender: string;
  message: string;
  options: RadioPrompt['options'];
}

export interface OvertakeDuel {
  id: string;
  type: 'ATACAR' | 'DEFENDER';
  opponentId: string;
  opponentName: string;
  opponentTeamColor: string;
  lap: number;
  description: string;
  estimatedSuccessPct?: number;
}

export function formatGapToLeader(car: Pick<RaceCarState, 'dnf' | 'position' | 'gapToLeaderSec'>): string {
  if (car.dnf) return 'DNF';
  if (car.position === 1) return 'LÍD';
  const safeGap = Number.isFinite(car.gapToLeaderSec) && car.gapToLeaderSec > 0 ? car.gapToLeaderSec : 0.1;
  return `+${safeGap.toFixed(1)}s`;
}

export function getDuelSuccessChance(params: {
  type: 'ATACAR' | 'DEFENDER';
  playerSkill: number; // 1-10
  playerRacecraft: number; // 1-10
  playerTyreHealth: number;
  opponentRating: number;
  opponentTyreHealth: number;
  playerCarRating: number;
  opponentCarRating: number;
  overtakeDifficulty: number;
  bonusPct?: number;
  opponentAggression?: number;
  opponentExperience?: number;
  opponentPressureComposure?: number;
  opponentWetSkill?: number;
  opponentPressureLevel?: number;
  weather?: WeatherCondition;
}): number {
  const {
    type,
    playerSkill,
    playerRacecraft,
    playerTyreHealth,
    opponentRating,
    opponentTyreHealth,
    playerCarRating,
    opponentCarRating,
    overtakeDifficulty,
    bonusPct = 0,
    opponentAggression = 75,
    opponentExperience = 70,
    opponentPressureComposure = 75,
    opponentWetSkill = opponentRating,
    opponentPressureLevel = 0,
    weather = 'SECO',
  } = params;
  const base = type === 'ATACAR' ? 50 - (overtakeDifficulty - 0.5) * 26 : 56 + (overtakeDifficulty - 0.5) * 18;
  const skillEdge = ((playerSkill * 10 - opponentRating) * 0.65) + (playerRacecraft - 5) * 2.2;
  const tyreEdge = (playerTyreHealth - opponentTyreHealth) * 0.35;
  const carEdge = (playerCarRating - opponentCarRating) * 0.55;

  // Individual AI opponent duel modifiers
  const oppStrain = getEffectivePressureStrain(opponentPressureLevel, opponentPressureComposure, opponentExperience);
  const wetEdge = weather !== 'SECO' ? ((75 - opponentWetSkill) * 0.14) : 0;
  let aiEdge = 0;
  if (type === 'ATACAR') {
    // Hard-nosed veterans & aggressive blockers are tougher to pass; rattled drivers leave gaps
    aiEdge -= (opponentAggression - 75) * 0.14;
    aiEdge -= (opponentExperience - 70) * 0.12;
    aiEdge -= (opponentPressureComposure - 75) * 0.10;
    aiEdge += oppStrain * 9;
    aiEdge += wetEdge;
  } else {
    // Bold aggressive attackers & wet specialists are harder to hold behind
    aiEdge -= (opponentAggression - 75) * 0.22;
    aiEdge -= (opponentExperience - 70) * 0.08;
    aiEdge += oppStrain * 6;
    aiEdge += wetEdge;
  }

  return Math.max(15, Math.min(92, Math.round(base + skillEdge + tyreEdge + carEdge + bonusPct + aiEdge)));
}

function normalizeAbbrChars(raw: string): string {
  return raw
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toUpperCase()
    .replace(/[^A-Z]/g, '');
}

export function assignUniqueAbbreviations(drivers: Pick<AIDriver, 'id' | 'name' | 'surname'>[]): Map<string, string> {
  const used = new Set<string>();
  const out = new Map<string, string>();
  const alpha = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';

  for (const d of drivers) {
    const sur = normalizeAbbrChars(d.surname || d.name || 'DRV');
    const first = normalizeAbbrChars((d.name || '').split(/\s+/)[0] || '');
    const candidates: string[] = [];

    if (sur.length >= 3) candidates.push(sur.slice(0, 3));
    if (first.length >= 1 && sur.length >= 2) candidates.push(`${first[0]}${sur.slice(0, 2)}`);
    if (sur.length >= 2 && first.length >= 1) candidates.push(`${sur.slice(0, 2)}${first[0]}`);
    if (sur.length >= 4) {
      candidates.push(`${sur[0]}${sur[1]}${sur[3]}`);
      candidates.push(`${sur[0]}${sur[2]}${sur[3]}`);
    }
    if (sur.length >= 3 && first.length >= 2) {
      candidates.push(`${sur[0]}${first[0]}${first[1]}`);
      candidates.push(`${first[0]}${sur[0]}${sur[sur.length - 1]}`);
    }
    const base = (sur + first + 'DRV').slice(0, 2);
    for (let i = 0; i < sur.length; i++) {
      candidates.push(`${base}${sur[i]}`);
    }
    for (let k = 0; k < alpha.length; k++) {
      candidates.push(`${base}${alpha[k]}`);
    }

    let picked = '';
    for (const c of candidates) {
      const code = c.slice(0, 3).padEnd(3, 'X');
      if (!used.has(code)) {
        picked = code;
        break;
      }
    }
    if (!picked) {
      picked = `${base[0] || 'D'}${String(used.size % 100).padStart(2, '0')}`;
    }
    used.add(picked);
    out.set(d.id, picked);
  }
  return out;
}

export function formatLapTime(sec: number): string {
  if (!isFinite(sec) || sec <= 0) return '--:--.---';
  const totalMs = Math.round(sec * 1000);
  const mins = Math.floor(totalMs / 60000);
  const remMs = totalMs % 60000;
  const whole = Math.floor(remMs / 1000);
  const ms = remMs % 1000;
  return `${mins}:${String(whole).padStart(2, '0')}.${String(ms).padStart(3, '0')}`;
}

export function getTyreWearPenalty(tyreHealth: number): number {
  const h = Math.max(0, Math.min(100, tyreHealth));
  if (h >= 50) {
    // 100% -> 0.00s, 50% -> 0.40s (light, smooth wear)
    return (100 - h) * 0.008;
  }
  if (h >= 25) {
    // 50% -> 0.40s, 25% -> 1.85s (continuous rising degradation)
    const d = 50 - h;
    return 0.4 + d * 0.028 + d * d * 0.0012;
  }
  // 25% -> 1.85s, 0% -> 12.60s (true tyre cliff)
  const c = 25 - h;
  return 1.85 + c * 0.18 + c * c * 0.01;
}

export function getAiDifficultyBehavior(difficulty: Difficulty): {
  errorMult: number;
  defenseMult: number;
  undercutReactMult: number;
} {
  if (difficulty === 'Casual') {
    return { errorMult: 1.55, defenseMult: 0.55, undercutReactMult: 0.45 };
  }
  if (difficulty === 'Lenda') {
    return { errorMult: 0.62, defenseMult: 1.35, undercutReactMult: 1.0 };
  }
  return { errorMult: 1.0, defenseMult: 1.2, undercutReactMult: 0.78 };
}

export function shouldAiReactToUndercut(params: {
  difficulty: Difficulty;
  strategistRating: number;
  tyreHealth: number;
  gapToPlayerPrePitSec: number;
  rngValue: number;
  aggression?: number;
  experience?: number;
}): boolean {
  const { difficulty, strategistRating, tyreHealth, gapToPlayerPrePitSec, rngValue, aggression = 75, experience = 70 } = params;
  if (tyreHealth >= 85) return false;
  if (gapToPlayerPrePitSec < -1.5 || gapToPlayerPrePitSec > 4.5) return false;
  const behavior = getAiDifficultyBehavior(difficulty);
  const teamAggr = Math.max(0.35, Math.min(1, 0.35 + ((strategistRating - 60) / 40) * 0.65));
  const driverBoost = 1 + (aggression - 75) * 0.004 + (experience - 70) * 0.004;
  const chance = Math.min(0.94, teamAggr * behavior.undercutReactMult * driverBoost);
  return rngValue < chance;
}

export function simulateQualifying(
  state: CareerState,
  circuit: CircuitData,
  weather: WeatherCondition,
  playerRiskMode: 'SEGURO' | 'ARRISCADO',
  practiceQualiBonus: number,
  playerSetup?: CarSetup
): { grid: QualiEntry[]; playerError: boolean } {
  const rng = mulberry32(state.seed + state.year * 991 + state.round * 47 + (playerRiskMode === 'ARRISCADO' ? 13 : 3));
  const tierDrivers = getActiveTierDrivers(state, state.tier);
  const aiBehavior = getAiDifficultyBehavior(state.difficulty);

  let playerError = false;

  const driverMap = new Map(tierDrivers.map((d) => [d.id, d]));

  const tierRef = getTierTraitBaseline(state.tier);
  const tierExpRef = state.tier === 'KART' ? 28 : state.tier === 'F4' ? 38 : state.tier === 'F3' ? 48 : state.tier === 'F2' ? 60 : 70;

  const entries: QualiEntry[] = tierDrivers.map((drv) => {
    const team = state.teams.find((t) => t.id === drv.teamId)!;
    const isP = drv.id === state.player.id;
    const aiProfile = getDriverAIProfile(drv);
    const qualiSkill = isP ? state.player.skills.qualificacao : drv.rating / 10 + (aiProfile.qualifyingPace - drv.rating) * 0.04;
    const wet = isP ? state.player.skills.chuva * 10 : aiProfile.wetSkill;
    const consistency = isP ? 60 + state.player.stats.foco * 0.35 : aiProfile.consistency;
    const weatherPenalty =
      weather === 'SECO' ? 0 : weather === 'GAROA' ? 4.2 : weather === 'CHUVA_FORTE' ? 9.5 : 2.8;
    const expWetMod = weather !== 'SECO' && !isP ? (aiProfile.experience - tierExpRef) * 0.008 : 0;
    const wetBonus = weather !== 'SECO' ? (wet - 70) * 0.035 + expWetMod : 0;

    let playerSpecial = 0;
    if (isP) {
      playerSpecial += state.nextRaceQualiBonus + practiceQualiBonus + state.nextRacePaceBonus;
      if (state.player.traits.includes('Senhor Sábado')) playerSpecial += 0.2;
      if (playerRiskMode === 'SEGURO') {
        // Safe lap protects against mistakes; leaves more time on the table in faster, tighter aero tiers
        const safeMargin = state.tier === 'KART' ? 0.0 : state.tier === 'F4' || state.tier === 'F3' ? 0.12 : 0.24;
        playerSpecial -= safeMargin;
      } else {
        // Risky lap genuinely gains lap time OR genuinely loses time on a mistake
        const errChance = Math.max(0.16, 0.36 - state.player.stats.foco * 0.0024);
        if (rng() < errChance) {
          playerError = true;
          playerSpecial -= 0.92; // clear mistake on push lap
        } else {
          playerSpecial += 0.36;
        }
      }
    } else {
      // AI qualifying risk/reward driven by aggression, composure, consistency, weather & track type (relative to tier peers)
      const streetRisk = circuit.trackType === 'Rua' ? 0.04 : 0;
      const wetRisk = weather === 'CHUVA_FORTE' ? 0.05 : weather === 'GAROA' || weather === 'SECANDO' ? 0.025 : 0;
      const aiErrChance = Math.max(
        0.015,
        Math.min(
          0.22,
          (0.025 + streetRisk + wetRisk + (aiProfile.aggression - tierRef) * 0.0022 - (aiProfile.pressureComposure - tierRef) * 0.0018 - (consistency - tierRef) * 0.0015) *
            aiBehavior.errorMult
        )
      );
      if (rng() < aiErrChance) {
        playerSpecial -= 0.22 + rng() * (circuit.trackType === 'Rua' ? 0.44 : 0.26);
      } else if (aiProfile.aggression >= tierRef + 6 && aiProfile.qualifyingPace >= tierRef + 4) {
        // Committed qualifiers find a small extra margin on clean push laps
        playerSpecial += Math.min(0.07, (aiProfile.aggression - tierRef) * 0.005);
      }
    }

    const baseDriver = isP ? getPlayerOverallRating(state.player) : drv.rating;
    const excl = isP ? state.exclusiveUpgrades : undefined;
    const effAero = Math.min(99, team.upgrades.aero + (excl?.aero ?? 0));
    const effMotor = Math.min(99, team.upgrades.motor + (excl?.motor ?? 0));
    const effChassi = Math.min(99, team.upgrades.chassi + (excl?.chassi ?? 0));
    const effCarAvg = excl
      ? Math.min(99, team.carRating + ((excl.aero ?? 0) + (excl.motor ?? 0) + (excl.chassi ?? 0) + (excl.confiabilidade ?? 0) + (excl.pneus ?? 0)) / 5)
      : team.carRating;

    const carCircuit = computeCarCircuitPerformance(team, circuit, state, isP);
    const trackBranchDelta = -carCircuit.paceDeltaSec;

    const circuitAffinity = isP ? 0 : getCircuitAffinityBonusSec(aiProfile, circuit, 'QUALI', state.tier);

    let setupQualiMod = 0;
    if (playerSetup) {
      if (isP) {
        setupQualiMod = getSetupPerformance(playerSetup, circuit).paceDeltaSec;
      } else {
        // AI setup error proportional to team quality & driver experience
        const expSetupHelp = Math.max(0, (aiProfile.experience - tierExpRef) * 0.06);
        const aiErr = Math.max(1.8, (98 - team.carRating) * 0.7 - expSetupHelp);
        const ideal = getIdealSetupForCircuit(circuit);
        setupQualiMod = getSetupPerformance(
          { wing: ideal.wing + aiErr, suspension: ideal.suspension - aiErr * 0.6, brake: ideal.brake + aiErr * 0.4 },
          circuit
        ).paceDeltaSec;
      }
    }

    const perfFactor =
      (effCarAvg - 75) * 0.068 +
      (baseDriver - 75) * 0.042 +
      (qualiSkill - 5) * 0.05 +
      trackBranchDelta +
      circuitAffinity;
    // Consistency tightly governs qualifying spread instead of flat noise
    const noiseSpread = isP ? 0.36 : Math.max(0.14, 0.56 - consistency * 0.0044) * (weather !== 'SECO' ? 1.25 : 1);
    const noise1 = (rng() - 0.5) * noiseSpread;
    const q1 = circuit.baseLapSec + weatherPenalty - perfFactor - wetBonus - playerSpecial + setupQualiMod + noise1;

    const s1 = Number((q1 * 0.31).toFixed(3));
    const s2 = Number((q1 * 0.38).toFixed(3));
    const s3 = Number((q1 - s1 - s2).toFixed(3));

    return {
      driverId: drv.id,
      name: drv.name,
      surname: drv.surname,
      teamId: team.id,
      teamAbbr: team.abbr,
      teamColor: team.primaryColor,
      isPlayer: isP,
      q1Sec: Number(q1.toFixed(3)),
      bestSec: Number(q1.toFixed(3)),
      s1,
      s2,
      s3,
    };
  });

  // Track evolution across Q1 -> Q2 -> Q3 (rubber builds on dry track; rain resets grip)
  const q1Rubber = getInitialTrackRubber(circuit, weather, 'QUALI');
  const q2Rubber = advanceTrackRubber(q1Rubber, {
    weather,
    activeCars: entries.length,
    totalGridSize: Math.max(1, entries.length),
    isNeutralized: false,
  });
  const q3Rubber = advanceTrackRubber(q2Rubber, {
    weather,
    activeCars: Math.max(4, Math.floor(entries.length * 0.75)),
    totalGridSize: Math.max(1, entries.length),
    isNeutralized: false,
  });
  const q2EvolutionDelta =
    getTrackRubberPaceDeltaSec(q2Rubber, weather) - getTrackRubberPaceDeltaSec(q1Rubber, weather);
  const q3EvolutionDelta =
    getTrackRubberPaceDeltaSec(q3Rubber, weather) - getTrackRubberPaceDeltaSec(q2Rubber, weather);

  // Sort Q1
  entries.sort((a, b) => a.q1Sec - b.q1Sec);
  const q2Cutoff = Math.max(6, Math.floor(entries.length * 0.75));
  const q3Cutoff = Math.max(4, Math.floor(entries.length * 0.5));

  // Q2: knockout pressure affects composure & lap variance + rubber evolution
  entries.forEach((e, idx) => {
    if (idx >= q2Cutoff) {
      e.eliminatedIn = 'Q1';
    } else {
      const drv = driverMap.get(e.driverId);
      const ai = drv && !e.isPlayer ? getDriverAIProfile(drv) : null;
      const spread = ai ? Math.max(0.12, 0.38 - ai.consistency * 0.0028) : 0.24;
      const pressureDelta = ai
        ? (ai.pressureComposure - tierRef) * -0.003 + (ai.aggression - tierRef) * -0.001
        : 0;
      const q2 = e.q1Sec - 0.18 + q2EvolutionDelta + pressureDelta + (rng() - 0.5) * spread;
      e.q2Sec = Number(q2.toFixed(3));
      e.bestSec = Math.min(e.bestSec, e.q2Sec);
    }
  });

  // Sort Q2 participants -> Q3 pole shootout pressure + rubber evolution
  const q2List = entries.filter((e) => !e.eliminatedIn).sort((a, b) => (a.q2Sec ?? 999) - (b.q2Sec ?? 999));
  q2List.forEach((e, idx) => {
    if (idx >= q3Cutoff) {
      e.eliminatedIn = 'Q2';
    } else {
      const drv = driverMap.get(e.driverId);
      const ai = drv && !e.isPlayer ? getDriverAIProfile(drv) : null;
      const spread = ai ? Math.max(0.1, 0.36 - ai.consistency * 0.0026) : 0.22;
      let shootoutDelta = ai ? (ai.pressureComposure - tierRef) * -0.0045 - (ai.qualifyingPace - tierRef) * 0.004 : 0;
      if (ai) {
        const strain = getEffectivePressureStrain(55 + (idx <= 3 ? 20 : 8), ai.pressureComposure, ai.experience, state.tier);
        if (rng() < Math.max(0.01, (strain - 0.42) * 0.2 * aiBehavior.errorMult)) {
          shootoutDelta += 0.25 + rng() * 0.22; // slight lockup/snap under Q3 shootout pressure
        }
      }
      const q3 = (e.q2Sec ?? e.q1Sec) - 0.15 + q3EvolutionDelta + shootoutDelta + (rng() - 0.5) * spread;
      e.q3Sec = Number(q3.toFixed(3));
      e.bestSec = Math.min(e.bestSec, e.q3Sec);
      e.s1 = Number((e.bestSec * 0.308).toFixed(3));
      e.s2 = Number((e.bestSec * 0.382).toFixed(3));
      e.s3 = Number((e.bestSec - e.s1 - e.s2).toFixed(3));
    }
  });

  // Final grid order: Q3 sorted, then Q2 eliminated sorted, then Q1 eliminated sorted
  const q3Sorted = entries.filter((e) => !e.eliminatedIn).sort((a, b) => (a.q3Sec ?? 999) - (b.q3Sec ?? 999));
  const q2Elim = entries.filter((e) => e.eliminatedIn === 'Q2').sort((a, b) => (a.q2Sec ?? 999) - (b.q2Sec ?? 999));
  const q1Elim = entries.filter((e) => e.eliminatedIn === 'Q1').sort((a, b) => a.q1Sec - b.q1Sec);

  return { grid: [...q3Sorted, ...q2Elim, ...q1Elim], playerError };
}

export function createInitialRaceGrid(
  state: CareerState,
  grid: QualiEntry[],
  weather: WeatherCondition,
  playerCompound?: TireCompound
): RaceCarState[] {
  const defaultDry: TireCompound = 'MEDIO';
  const startCompound: TireCompound =
    weather === 'CHUVA_FORTE' ? 'CHUVA' : weather === 'GAROA' ? 'INTER' : defaultDry;
  const gridDrivers = grid.map((q) => state.drivers.find((d) => d.id === q.driverId)!);
  const abbrMap = assignUniqueAbbreviations(gridDrivers);
  const features = getTierFeatures(state.tier);

  return grid.map((q, idx) => {
    const drv = gridDrivers[idx];
    const team = state.teams.find((t) => t.id === q.teamId)!;
    const isP = q.isPlayer;
    const aiProfile = getDriverAIProfile(drv);
    const aiStartsAggressive = !isP && aiProfile.aggression >= 84 && idx < 10;
    const aiTyreSaver = !isP && aiProfile.tyreManagement >= 87 && idx >= 4;
    const compound: TireCompound = !features.hasCompounds
      ? weather === 'CHUVA_FORTE'
        ? 'CHUVA'
        : weather === 'GAROA'
          ? 'INTER'
          : 'MEDIO'
      : isP && playerCompound
        ? playerCompound
        : startCompound !== defaultDry
          ? startCompound
          : state.tier === 'F1'
            ? aiStartsAggressive && idx < 8
              ? 'MACIO'
              : aiTyreSaver && idx >= 10
                ? 'DURO'
                : idx < 4
                  ? 'MACIO'
                  : idx < 13
                    ? 'MEDIO'
                    : 'DURO'
            : idx < 6
              ? 'MACIO'
              : idx < 14
                ? 'MEDIO'
                : 'DURO';

    return {
      driverId: drv.id,
      name: drv.name,
      surname: drv.surname,
      abbr: abbrMap.get(drv.id) ?? drv.surname.slice(0, 3).toUpperCase(),
      number: drv.number,
      teamId: team.id,
      teamColor: team.primaryColor,
      isPlayer: isP,
      rating: isP ? getPlayerOverallRating(state.player) : drv.rating,
      carRating: team.carRating,
      wetSkill: isP ? state.player.skills.chuva * 10 : aiProfile.wetSkill,
      racecraft: isP ? state.player.skills.racecraft * 10 : drv.racecraft,
      consistency: isP ? 60 + state.player.stats.foco * 0.35 : aiProfile.consistency,
      aggression: isP ? undefined : aiProfile.aggression,
      experience: isP ? undefined : aiProfile.experience,
      tyreManagement: isP ? state.player.skills.pneus * 10 : aiProfile.tyreManagement,
      qualifyingPace: isP ? state.player.skills.qualificacao * 10 : aiProfile.qualifyingPace,
      pressureComposure: isP ? Math.min(99, 55 + state.player.stats.foco * 0.4) : aiProfile.pressureComposure,
      archetype: isP ? undefined : aiProfile.archetype,
      aiPaceMode: 'NORMAL',
      pressureLevel: 0,
      rattledLaps: 0,
      mistakeCount: 0,
      overtakesMade: 0,
      position: idx + 1,
      gridPos: idx + 1,
      totalTimeSec: idx * 0.28, // staggered grid start spacing
      lastLapSec: 0,
      bestLapSec: 9999,
      gapToLeaderSec: idx * 0.28,
      compound,
      compoundsUsed: [compound],
      tyreHealth: 100,
      fuelKg: 100,
      ersPercent: features.hasErs ? 80 : 0,
      pitStops: 0,
      dnf: false,
      penaltySec: 0,
      inPit: false,
      drsActive: false,
      posDelta: 0,
      tyreTempC: getIdealTyreTempRange(compound, features.isKart).base,
      carDamagePct: 0,
      mechanicalPacePenalty: 0,
      ersHarvestMult: 1,
      brakeErrorMult: 1,
      inSlipstream: false,
      dirtyAirSec: 0,
      trafficPenaltySec: 0,
      strategyStyle: getTeamStrategyProfile(team).style,
      strategyBlunders: 0,
    };
  });
}

export function getCompoundPaceOffset(compound: TireCompound, weather: WeatherCondition): number {
  if (weather === 'SECO' || weather === 'SECANDO') {
    if (compound === 'MACIO') return -0.85;
    if (compound === 'MEDIO') return 0;
    if (compound === 'DURO') return 0.65;
    if (compound === 'INTER') return weather === 'SECANDO' ? 0.9 : 3.2;
    return 5.8;
  }
  if (weather === 'GAROA') {
    if (compound === 'INTER') return -1.8;
    if (compound === 'CHUVA') return -0.4;
    return 3.4; // slicks in drizzle are slow & slippery
  }
  // CHUVA_FORTE
  if (compound === 'CHUVA') return -2.6;
  if (compound === 'INTER') return 1.1;
  return 7.5;
}

export function getCompoundWearPerLap(
  compound: TireCompound,
  circuit: CircuitData,
  pace: PaceMode,
  pneuSkill: number,
  pneusUpgradeMult = 1
): number {
  const base =
    compound === 'MACIO' ? 8.6 : compound === 'MEDIO' ? 5.6 : compound === 'DURO' ? 3.8 : compound === 'INTER' ? 5.4 : 4.4;
  const trackMult = circuit.tyreWear === 'Alto' ? 1.18 : circuit.tyreWear === 'Baixo' ? 0.8 : 1.0;
  const paceMult = pace === 'ATACAR' ? 1.36 : pace === 'POUPAR' ? 0.8 : 1.0;
  const skillMult = Math.max(0.62, 1 - pneuSkill * 0.036);
  return base * trackMult * paceMult * skillMult * pneusUpgradeMult;
}

export function simulateSingleLap(params: {
  cars: RaceCarState[];
  lap: number;
  totalLaps: number;
  circuit: CircuitData;
  weather: WeatherCondition;
  flag: FlagState;
  playerPace: PaceMode;
  playerErsMode?: ErsMode;
  playerFuelSave?: boolean;
  suppressLegacyRadio?: boolean;
  playerTeam: TeamData;
  playerState: CareerState;
  pendingPitCompound: TireCompound | null;
  pendingPitTimeSec: number | null;
  practiceBonus?: { pace: number; quali: number; tyre: number };
  playerSetup?: CarSetup;
  isSprint?: boolean;
  exemptTwoCompound?: boolean;
  startReactionDeltaSec?: number;
  forecast?: WeatherForecast;
  rainWarningSent?: boolean;
  warnedTwoCompound?: boolean;
  wasWetSoFar?: boolean;
  hadRedFlagSoFar?: boolean;
  interruptsUsed?: number;
  lastInterruptLap?: number;
  trackRubber?: number;
  rng: () => number;
}): {
  cars: RaceCarState[];
  eventsLog: string[];
  newWeather: WeatherCondition;
  newFlag: FlagState;
  collisionShock: boolean;
  collisionMajor: boolean;
  duel: OvertakeDuel | null;
  radio: RadioPrompt | null;
  toast: RaceToastPrompt | null;
  rainRadarWarning: boolean;
  forcedErsNeutral: boolean;
  newTrackRubber?: number;
} {
  const {
    cars,
    lap,
    totalLaps,
    circuit,
    weather,
    flag,
    playerPace,
    playerErsMode,
    playerFuelSave = false,
    suppressLegacyRadio = false,
    playerState,
    pendingPitCompound,
    pendingPitTimeSec,
    practiceBonus,
    playerSetup,
    isSprint = false,
    exemptTwoCompound = false,
    startReactionDeltaSec = 0,
    forecast,
    rainWarningSent = false,
    warnedTwoCompound,
    wasWetSoFar,
    hadRedFlagSoFar,
    interruptsUsed = 0,
    lastInterruptLap = -999,
    trackRubber,
    rng,
  } = params;

  const features = getTierFeatures(playerState.tier);
  const eventsLog: string[] = [];
  let collisionShock = false;
  let collisionMajor = false;
  let newWeather = weather;
  let newFlag: FlagState = flag === 'AMARELA' ? 'VERDE' : flag;
  let rainRadarWarning = false;
  let forcedErsNeutral = false;

  // Weather transitions (1.4 + forecast radar window)
  if (
    forecast &&
    forecast.willActuallyRain &&
    forecast.rainStartLapTrue !== null &&
    weather === 'SECO'
  ) {
    const lapsToRain = forecast.rainStartLapTrue - lap;
    if (!rainWarningSent && lapsToRain >= 2 && lapsToRain <= 3) {
      rainRadarWarning = true;
      const engName = getPlayerTeam(playerState).staff[0]?.name ?? 'Engenheiro';
      eventsLog.push(
        `📻 ${engName}: "Radar indica nuvens carregadas! Possível chuva em cerca de ${lapsToRain} voltas — prepare a estratégia de pneus!"`
      );
    }
    if (lap >= forecast.rainStartLapTrue) {
      newWeather = 'GAROA';
      eventsLog.push(`Volta ${lap}: Frente de chuva atinge ${circuit.city}! Primeiras gotas na pista.`);
    }
  } else {
    const weatherRoll = rng();
    if (weather === 'SECO' && !forecast && weatherRoll < circuit.rainChance * 0.035 && lap > 2) {
      newWeather = 'GAROA';
      eventsLog.push(`Volta ${lap}: Primeiras gotas de chuva caem sobre ${circuit.city}!`);
    } else if (weather === 'GAROA' && weatherRoll < 0.16) {
      newWeather = 'CHUVA_FORTE';
      eventsLog.push(`Volta ${lap}: Chuva aperta! Pista encharcada em ${circuit.name}.`);
    } else if (weather === 'GAROA' && weatherRoll > 0.82) {
      newWeather = 'SECANDO';
      eventsLog.push(`Volta ${lap}: A chuva parou e o trilho começa a secar.`);
    } else if (weather === 'CHUVA_FORTE' && weatherRoll > 0.72) {
      newWeather = 'GAROA';
      eventsLog.push(`Volta ${lap}: Temporal dá trégua, pista passa para garoa leve.`);
    } else if (weather === 'SECANDO' && weatherRoll > 0.65) {
      newWeather = 'SECO';
      eventsLog.push(`Volta ${lap}: Trilho seco consolidado! Hora dos slicks.`);
    }
  }

  // Flag / Safety Car transitions (gated by tier: SC/VSC/Red Flag start in F3)
  if (!features.hasSafetyCar && (flag === 'SC' || flag === 'VSC' || flag === 'VERMELHA')) {
    newFlag = 'VERDE';
  } else if (flag === 'SC' && rng() < 0.48) {
    newFlag = 'VERDE';
    eventsLog.push(`Volta ${lap}: Safety Car recolhe aos boxes! Bandeira verde!`);
  } else if (flag === 'VSC' && rng() < 0.6) {
    newFlag = 'VERDE';
    eventsLog.push(`Volta ${lap}: Virtual Safety Car encerrado. Ritmo livre!`);
  } else if (flag === 'VERMELHA') {
    newFlag = 'VERDE';
    eventsLog.push(`Volta ${lap}: Relargada autorizada após bandeira vermelha!`);
  } else if (flag === 'VERDE' && lap > 1 && lap < totalLaps - 1) {
    const incidentRoll = rng();
    if (features.hasSafetyCar && incidentRoll < 0.018) {
      newFlag = 'SC';
      eventsLog.push(`Volta ${lap}: SAFETY CAR na pista após toque no setor intermediário!`);
    } else if (features.hasSafetyCar && incidentRoll < 0.038) {
      newFlag = 'VSC';
      eventsLog.push(`Volta ${lap}: VIRTUAL SAFETY CAR acionado para remoção de detritos.`);
    } else if (incidentRoll < 0.068) {
      newFlag = 'AMARELA';
      eventsLog.push(`Volta ${lap}: Bandeira amarela localizada na curva 4.`);
    } else if (features.hasRedFlag && incidentRoll < 0.0705 && lap < totalLaps - 3) {
      newFlag = 'VERMELHA';
      eventsLog.push(`Volta ${lap}: BANDEIRA VERMELHA! Corrida paralisada temporariamente — troca de pneus grátis permitida!`);
    }
  }

  const aiBehavior = getAiDifficultyBehavior(playerState.difficulty);
  const aeroProfile = getCircuitAeroProfile(circuit, playerState.tier);
  const baseTrackRubber =
    typeof trackRubber === 'number' && Number.isFinite(trackRubber)
      ? trackRubber
      : getInitialTrackRubber(circuit, weather, isSprint ? 'QUALI' : 'RACE');
  const activeCountBeforeLap = cars.filter((x) => !x.dnf).length;
  const newTrackRubber = advanceTrackRubber(baseTrackRubber, {
    weather: newWeather,
    activeCars: activeCountBeforeLap,
    totalGridSize: Math.max(1, cars.length),
    isNeutralized: newFlag === 'SC' || newFlag === 'VSC' || newFlag === 'VERMELHA',
  });
  const trackRubberDeltaSec = getTrackRubberPaceDeltaSec(newTrackRubber, newWeather);

  const prevOrder = [...cars].sort((a, b) => a.position - b.position);
  const leaderTime = prevOrder[0]?.totalTimeSec ?? 0;
  const playerPrev = prevOrder.find((x) => x.isPlayer && !x.dnf);
  const playerPittedLastLap = Boolean(playerPrev?.inPit);
  const playerUndercutWindow = Boolean(playerPrev && (playerPittedLastLap || pendingPitCompound));
  const playerChampionshipRank = (() => {
    const standings = getDriverStandings(playerState);
    const idx = standings.findIndex((s) => s.driver.id === playerState.player.id);
    return idx >= 0 ? idx + 1 : 99;
  })();
  const isPlayerInTitleFight = playerState.round >= 3 && playerChampionshipRank <= 4;

  const pittingTeamsThisLap = new Set<string>();
  const updated = prevOrder.map((car, index) => {
    if (car.dnf) return { ...car, inPit: false, drsActive: false };

    const c: RaceCarState = {
      ...car,
      compoundsUsed: car.compoundsUsed ? [...car.compoundsUsed] : [car.compound],
      inPit: false,
      drsActive: false,
    };
    const team = playerState.teams.find((t) => t.id === c.teamId);
    const excl = c.isPlayer ? playerState.exclusiveUpgrades : undefined;
    const effRel = Math.min(99, (team ? team.upgrades.confiabilidade : 80) + (excl?.confiabilidade ?? 0));
    const effAero = Math.min(99, (team ? team.upgrades.aero : 80) + (excl?.aero ?? 0));
    const effMotor = Math.min(99, (team ? team.upgrades.motor : 80) + (excl?.motor ?? 0));
    const effChassi = Math.min(99, (team ? team.upgrades.chassi : 80) + (excl?.chassi ?? 0));
    const effPneus = Math.min(99, (team ? team.upgrades.pneus : 80) + (excl?.pneus ?? 0));
    const carCircuit = team ? computeCarCircuitPerformance(team, circuit, playerState, c.isPlayer) : null;
    const effCarRating =
      c.isPlayer && excl && team
        ? Math.min(
            99,
            c.carRating +
              ((excl.aero ?? 0) + (excl.motor ?? 0) + (excl.chassi ?? 0) + (excl.confiabilidade ?? 0) + (excl.pneus ?? 0)) / 5
          )
        : c.carRating;

    const aiAgg = c.aggression ?? 75;
    const aiExp = c.experience ?? 70;
    const aiTyreMgmt = c.tyreManagement ?? Math.min(95, Math.max(40, c.rating));
    const aiQualiPace = c.qualifyingPace ?? c.rating;
    const aiComposure = c.pressureComposure ?? Math.min(95, Math.max(40, c.consistency));
    const gapAheadPrev = index > 0 && !prevOrder[index - 1].dnf ? Math.max(0, c.totalTimeSec - prevOrder[index - 1].totalTimeSec) : 99;
    const gapBehindPrev =
      index < prevOrder.length - 1 && !prevOrder[index + 1].dnf
        ? Math.max(0, prevOrder[index + 1].totalTimeSec - c.totalTimeSec)
        : 99;
    const rivalIdNow = playerState.rival?.driverId ?? null;
    const isRivalNearby = Boolean(
      rivalIdNow &&
        ((c.isPlayer &&
          ((index > 0 && prevOrder[index - 1].driverId === rivalIdNow && gapAheadPrev < 2.2) ||
            (index < prevOrder.length - 1 && prevOrder[index + 1].driverId === rivalIdNow && gapBehindPrev < 2.2))) ||
          (c.driverId === rivalIdNow &&
            ((index > 0 && prevOrder[index - 1].isPlayer && gapAheadPrev < 2.2) ||
              (index < prevOrder.length - 1 && prevOrder[index + 1].isPlayer && gapBehindPrev < 2.2))))
    );
    const isTitleContenderCar = c.isPlayer ? isPlayerInTitleFight : playerState.round >= 3 && c.position <= 4;
    const rattledLaps = Math.max(0, (c.rattledLaps ?? 0) - 1);
    const pressureLevel = computeDriverPressure({
      lap,
      totalLaps,
      position: c.position,
      gapBehindSec: gapBehindPrev,
      gapAheadSec: gapAheadPrev,
      weather: newWeather,
      prevFlag: flag,
      isTitleFight: isTitleContenderCar,
      isRivalNearby,
      rattledLaps,
      tyreHealth: c.tyreHealth,
    });
    const rivalMods = getRivalBehaviorModifiers(playerState.rival);
    const pressureStrain = getEffectivePressureStrain(
      pressureLevel + (isRivalNearby ? rivalMods.pressureBonus : 0),
      aiComposure,
      aiExp,
      playerState.tier
    );
    c.pressureLevel = pressureLevel;
    c.rattledLaps = rattledLaps;

    const aiDecidedPace: PaceMode = c.isPlayer
      ? playerPace
      : decideAiPaceMode({
          aggression: aiAgg,
          tyreManagement: aiTyreMgmt,
          experience: aiExp,
          tyreHealth: c.tyreHealth,
          compound: c.compound,
          circuit,
          gapAheadSec: gapAheadPrev,
          gapBehindSec: gapBehindPrev,
          lap,
          totalLaps,
          weather: newWeather,
          flag: newFlag,
          hasPitStop: features.hasPitStop,
          isRivalNearby,
        });
    c.aiPaceMode = aiDecidedPace;

    // Check specific mechanical faults (partial limp issues + terminal DNFs, strictly gated by tier)
    const relCircuitMult = carCircuit ? Math.max(0.7, Math.min(1.35, 1 + (carCircuit.reliabilityMult - 1) * 0.6)) : 1;
    const mechRisk = Math.max(0.0012, (100 - effRel) * 0.00085 * relCircuitMult);
    const damageEffectsPre = computeDamageEffects(c.carDamagePct ?? 0, c.damageArea);
    const effConsistency = Math.max(25, c.consistency - damageEffectsPre.consistencyPenalty);
    const wetErrorMult =
      newWeather === 'CHUVA_FORTE'
        ? Math.max(0.85, 1.75 - c.wetSkill * 0.009)
        : newWeather === 'GAROA' || newWeather === 'SECANDO'
          ? Math.max(0.85, 1.35 - c.wetSkill * 0.005)
          : 1;
    const streetWallMult = circuit.trackType === 'Rua' ? 1.35 : 1.0;
    const wornTyreRisk = c.tyreHealth < 40 ? 1 + (40 - c.tyreHealth) * 0.018 : 1.0;
    const brakeRiskMult = c.brakeErrorMult ?? 1;
    const paceRisk = c.isPlayer
      ? (playerPace === 'ATACAR' ? 0.0052 : playerPace === 'POUPAR' ? 0.0009 : 0.0015) *
        (0.9 + wornTyreRisk * 0.1) *
        brakeRiskMult
      : Math.max(
          0.0006,
          (aiDecidedPace === 'ATACAR' ? 0.0024 : aiDecidedPace === 'POUPAR' ? 0.0009 : 0.0015) *
            (0.75 + (aiAgg - 50) * 0.011) *
            (1 + pressureStrain * 0.55) *
            wetErrorMult *
            streetWallMult *
            wornTyreRisk *
            brakeRiskMult *
            aiBehavior.errorMult *
            (isRivalNearby && c.driverId === rivalIdNow ? rivalMods.errorRiskMult : 1)
        );

    if (lap > 1 && newFlag !== 'VERMELHA' && rng() < (c.mechanicalIssueKind ? mechRisk * 0.45 : mechRisk)) {
      const issue = rollMechanicalIssue(playerState.tier, rng);
      if (issue.severity >= 1 || c.mechanicalIssueKind) {
        c.dnf = true;
        c.dnfLap = lap;
        c.dnfReason = c.mechanicalIssueLabel && issue.severity < 1 ? c.mechanicalIssueLabel : issue.label;
        eventsLog.push(
          issue.severity >= 1
            ? `Volta ${lap}: ${c.surname} ${issue.logText}`
            : `Volta ${lap}: Falha em ${c.dnfReason} se agravou e ${c.surname} abandonou!`
        );
        if (c.isPlayer) collisionShock = true;
        return c;
      } else {
        c.mechanicalIssueKind = issue.kind;
        c.mechanicalIssueLabel = issue.label;
        c.mechanicalPacePenalty = issue.pacePenaltySec;
        c.ersHarvestMult = issue.ersHarvestMult;
        c.brakeErrorMult = issue.brakeErrorMult;
        eventsLog.push(`Volta ${lap}: ${c.surname} ${issue.logText}`);
        if (c.isPlayer) collisionShock = true;
      }
    }

    if (lap > 1 && newFlag === 'VERDE' && rng() < paceRisk * (1 - effConsistency / 140)) {
      const crashProb = c.isPlayer
        ? 0.34
        : Math.max(0.18, Math.min(0.5, 0.24 + (aiAgg - 70) * 0.004 + (circuit.trackType === 'Rua' ? 0.1 : 0) - (aiExp - 70) * 0.002));
      if (rng() < crashProb) {
        c.dnf = true;
        c.dnfLap = lap;
        c.dnfReason = 'Colisão na barreira de pneus';
        eventsLog.push(`Volta ${lap}: BATIDA! ${c.surname} perde a traseira e vai para o muro!`);
        if (c.isPlayer) collisionShock = true;
        return c;
      } else {
        const loss = c.isPlayer ? 3.4 : Number((1.6 + (1 - aiExp / 120) * 1.9 + rng() * 0.7).toFixed(1));
        c.totalTimeSec += loss;
        c.rattledLaps = 2;
        c.mistakeCount = (c.mistakeCount ?? 0) + 1;
        if (rng() < 0.42) {
          const area = pickRandomDamageArea(rng, features.isKart);
          const dmgAdd = 18 + Math.round(rng() * 18);
          c.carDamagePct = Math.min(85, (c.carDamagePct ?? 0) + dmgAdd);
          c.damageArea = c.damageArea ?? area;
          eventsLog.push(
            `Volta ${lap}: ${c.surname} escapa, sofre dano em ${formatDamageAreaLabel(c.damageArea)} (${c.carDamagePct}%) e perde ${loss.toFixed(1)}s!`
          );
        } else {
          eventsLog.push(
            pressureLevel >= 55
              ? `Volta ${lap}: Sob pressão, ${c.surname} trava a freada e perde ${loss.toFixed(1)}s!`
              : `Volta ${lap}: ${c.surname} escapa da pista na freada e perde ${loss.toFixed(1)}s!`
          );
        }
        if (c.isPlayer) collisionShock = true;
      }
    }

    const pitAllowed = features.hasPitStop;
    const pitLaneGreen = 11;
    const pitLaneNeutralized = 7;
    const stratRating = team?.staff[1]?.rating ?? 75;
    const stratPitBonus = Math.max(0, (stratRating - 70) * 0.03);
    let traitPitBonus = 0;
    if (c.isPlayer && playerState.player.traits.includes('Cérebro de Box')) traitPitBonus += 1.2;
    if (c.isPlayer && playerState.player.traits.includes('Cirúrgico no Tráfego')) traitPitBonus += 0.8;
    const rawPitLaneLoss = newFlag === 'SC' || newFlag === 'VSC' ? pitLaneNeutralized : pitLaneGreen;
    const pitLaneLoss = Math.max(1.5, rawPitLaneLoss - stratPitBonus - traitPitBonus);
    const isDryWeather = newWeather === 'SECO' || newWeather === 'SECANDO';

    // AI Pit strategy (disabled completely in Kart)
    let pitTimeAdded = 0;
    if (pitAllowed && !c.isPlayer && newFlag !== 'VERMELHA' && lap < totalLaps - 1) {
      const decision = evaluateAiPitDecision({
        car: {
          driverId: c.driverId,
          surname: c.surname,
          teamId: c.teamId,
          position: c.position,
          totalTimeSec: c.totalTimeSec,
          tyreHealth: c.tyreHealth,
          compound: c.compound,
          pitStops: c.pitStops,
          inPit: c.inPit,
          dnf: c.dnf,
          isPlayer: c.isPlayer,
          number: c.number,
          compoundsUsed: c.compoundsUsed!,
          trafficPenaltySec: c.trafficPenaltySec ?? 0,
          dirtyAirSec: c.dirtyAirSec ?? 0,
          carDamagePct: c.carDamagePct ?? 0,
          damageArea: c.damageArea,
          wetSkill: c.wetSkill,
        },
        index,
        team,
        circuit,
        lap,
        totalLaps,
        weather,
        newWeather,
        newFlag,
        forecast,
        isSprint,
        hasTwoCompoundRule: features.hasTwoCompoundRule,
        hasSafetyCar: features.hasSafetyCar,
        difficulty: playerState.difficulty,
        pitLaneLoss,
        pitLaneGreen,
        aiAgg,
        aiExp,
        aiTyreMgmt,
        prevOrder,
        playerPrev,
        playerPittedLastLap,
        playerUndercutWindow,
        teammatePittingThisLap: pittingTeamsThisLap.has(c.teamId),
        rng,
      });

      c.strategyStyle = decision.strategyStyle;
      if (decision.blunder) {
        c.strategyBlunders = (c.strategyBlunders ?? 0) + 1;
      }

      if (decision.shouldPit && decision.nextCompound) {
        const nextComp = decision.nextCompound;
        c.compound = nextComp;
        if (!c.compoundsUsed!.includes(nextComp)) c.compoundsUsed!.push(nextComp);
        c.tyreHealth = 100;
        c.tyreTempC = getIdealTyreTempRange(nextComp, features.isKart).base - 4;
        c.pitStops += 1;
        c.inPit = true;
        c.lastStrategyCall = decision.shortCallLabel;
        pittingTeamsThisLap.add(c.teamId);

        let repairTime = 0;
        if (c.damageArea === 'ASA' && (c.carDamagePct ?? 0) >= 20) {
          repairTime = 4.5;
          c.carDamagePct = 0;
          c.damageArea = undefined;
          eventsLog.push(`Volta ${lap}: ${c.surname} troca a asa dianteira nos boxes (+4.5s).`);
        }
        const aiStopExec = 2.2 + rng() * 0.9 + decision.extraPitDelaySec + repairTime;
        pitTimeAdded = pitLaneLoss + aiStopExec;
        if (decision.logMessage) {
          eventsLog.push(decision.logMessage);
        }
      } else {
        if (decision.reason !== 'planned_window') {
          c.lastStrategyCall = decision.shortCallLabel;
        }
        if (decision.logMessage) {
          eventsLog.push(decision.logMessage);
        }
      }
    }

    // Player Pit stop (disabled completely in Kart and skipped if Red Flag stops race)
    if (pitAllowed && c.isPlayer && pendingPitCompound && newFlag !== 'VERMELHA') {
      c.compound = pendingPitCompound;
      if (!c.compoundsUsed!.includes(pendingPitCompound)) {
        c.compoundsUsed!.push(pendingPitCompound);
      }
      c.tyreHealth = 100;
      c.tyreTempC = getIdealTyreTempRange(pendingPitCompound, features.isKart).base - 4;
      c.pitStops += 1;
      c.inPit = true;
      let wingRepairSec = 0;
      if (c.damageArea === 'ASA' && (c.carDamagePct ?? 0) >= 20) {
        wingRepairSec = 4.5;
        c.carDamagePct = 0;
        c.damageArea = undefined;
      }
      const teamRel = playerState.player.stats.relacaoEquipe ?? 60;
      const relPitMod = teamRel < 30 ? 0.3 : teamRel > 80 ? -0.2 : 0;
      const stopExec = Math.max(1.8, (pendingPitTimeSec ?? 2.6) + relPitMod + wingRepairSec);
      pitTimeAdded = pitLaneLoss + stopExec;
      const relNote =
        relPitMod < 0
          ? ' (equipe afinada: -0.2s)'
          : relPitMod > 0
            ? ' (clima tenso nos boxes: +0.3s)'
            : '';
      const wingNote = wingRepairSec > 0 ? ' + troca de asa dianteira (+4.5s)' : '';
      eventsLog.push(
        `Volta ${lap}: Box box! ${c.surname} coloca pneu ${pendingPitCompound} (parada de ${stopExec.toFixed(2)}s)${wingNote}${relNote}.`
      );
      if (stopExec - wingRepairSec > 4.2 && rng() < 0.35) {
        c.penaltySec += 5;
        eventsLog.push(`Volta ${lap}: PUNIÇÃO! Liberação insegura nos boxes (+5s para ${c.surname}).`);
      }
    }

    // Red flag free tyre swap
    if (newFlag === 'VERMELHA') {
      c.tyreHealth = 100;
      if (newWeather === 'CHUVA_FORTE') c.compound = 'CHUVA';
      else if (newWeather === 'GAROA') c.compound = 'INTER';
      else if (c.compound === 'INTER' || c.compound === 'CHUVA') c.compound = 'MEDIO';
      if (!c.compoundsUsed!.includes(c.compound)) c.compoundsUsed!.push(c.compound);
    }

    // Lap time model (individual pace, lift & coast fuel save, low-fuel crunch, pressure, circuit affinity, weather & consistency)
    const paceMode: PaceMode = aiDecidedPace;
    const fuelSavePaceDelta = c.isPlayer && playerFuelSave && newFlag === 'VERDE' ? 0.26 : 0;
    const lowFuelCrunchDelta =
      c.fuelKg <= 3.5 && lap < totalLaps - 1 && newFlag === 'VERDE' ? 1.35 : 0;
    const paceDelta =
      (paceMode === 'ATACAR' ? -0.22 : paceMode === 'POUPAR' ? 0.35 : 0) +
      fuelSavePaceDelta +
      lowFuelCrunchDelta;

    // Lap 1 or post-Red-Flag standing restart reaction (1.3 + interactive lights-out reaction)
    let lap1Delta = 0;
    if (lap === 1 || flag === 'VERMELHA') {
      const startSkill = c.isPlayer
        ? playerState.player.skills.largada * 10
        : c.racecraft * 0.5 + aiExp * 0.35 + (newWeather !== 'SECO' ? c.wetSkill * 0.15 : aiAgg * 0.15);
      const startBonus = c.isPlayer && playerState.player.traits.includes('Especialista em Largadas') ? 14 : 0;
      const startSpread = c.isPlayer ? 0.72 : Math.max(0.32, 1.05 - c.consistency * 0.0068);
      lap1Delta = (75 - (startSkill + startBonus)) * 0.045 + (rng() - 0.5) * startSpread;
      if (lap === 1 && c.isPlayer && startReactionDeltaSec !== 0) {
        lap1Delta += startReactionDeltaSec;
      }
    }

    const driverBonus = (c.rating - 75) * 0.042;
    const carBonus = (effCarRating - 75) * 0.068;
    const compOffset = getCompoundPaceOffset(c.compound, newWeather);

    // Track specialization by component-level car profile vs circuit demands (negative paceDeltaSec = faster)
    const baseCarRating = team?.carRating ?? effCarRating;
    const trackSpecBonus = carCircuit ? -carCircuit.paceDeltaSec : 0;

    const circuitAffinityBonus = c.isPlayer
      ? 0
      : getCircuitAffinityBonusSec(
          {
            aggression: aiAgg,
            consistency: c.consistency,
            experience: aiExp,
            tyreManagement: aiTyreMgmt,
            qualifyingPace: aiQualiPace,
            pressureComposure: aiComposure,
          },
          circuit,
          'RACE',
          playerState.tier
        );

    // Real tyre cliff penalty (strictly continuous & monotonically non-decreasing)
    const wearPenalty = getTyreWearPenalty(c.tyreHealth);

    const isRhythmMachine = c.isPlayer && playerState.player.traits.includes('Máquina de Ritmo');
    const fuelEffect = (c.fuelKg - 50) * 0.012 * (isRhythmMachine ? 0.5 : 1);
    const tierExpRefLap = playerState.tier === 'KART' ? 28 : playerState.tier === 'F4' ? 38 : playerState.tier === 'F3' ? 48 : playerState.tier === 'F2' ? 60 : 70;
    const wetExpMod = newWeather !== 'SECO' && !c.isPlayer ? (aiExp - tierExpRefLap) * 0.008 : 0;
    const wetAdvantage =
      newWeather !== 'SECO'
        ? (c.wetSkill - 75) * 0.035 + wetExpMod + (c.isPlayer && playerState.player.traits.includes('Rei da Chuva') ? 0.45 : 0)
        : 0;

    // Psychological pressure pace impact (veterans stay sharp; low-composure drivers lose rhythm)
    const pressurePacePenalty = c.isPlayer ? 0 : Math.max(0, (pressureStrain - 0.32) * 0.18);

    // Moral & fitness fatigue (2.2) & Frenagem Tardia (2.1)
    let moralPaceBonus = 0;
    let fatiguePenalty = 0;
    if (c.isPlayer) {
      moralPaceBonus = (playerState.player.stats.moral - 70) * 0.002;
      if (lap > totalLaps * 0.55 && playerState.player.stats.formaFisica < 72) {
        const deficit = 72 - playerState.player.stats.formaFisica;
        const resMitigation = Math.max(0.35, 1 - playerState.player.skills.resistencia * 0.05);
        const traitMitigation = playerState.player.traits.includes('Atleta de Elite') ? 0.4 : 1;
        fatiguePenalty = deficit * 0.012 * resMitigation * traitMitigation;
      }
    }
    const lateBrakingBonus =
      c.isPlayer &&
      playerState.player.traits.includes('Frenagem Tardia') &&
      (circuit.trackType === 'Rua' || circuit.trackType === 'Downforce')
        ? 0.05
        : 0;

    // ERS mode per car (F1 only — empty battery forces NEUTRO)
    let activeErs: ErsMode = 'NEUTRO';
    if (features.hasErs) {
      if (c.isPlayer) {
        const requested: ErsMode = playerErsMode ?? 'NEUTRO';
        if (requested === 'ATACAR' && c.ersPercent <= 0) {
          activeErs = 'NEUTRO';
          forcedErsNeutral = true;
        } else {
          activeErs = requested;
        }
      } else {
        activeErs = decideAiErsMode({
          ersPercent: c.ersPercent,
          aggression: aiAgg,
          experience: aiExp,
          flag: newFlag,
          lap,
          totalLaps,
          gapAheadSec: gapAheadPrev,
          gapBehindSec: gapBehindPrev,
          isRivalNearby,
          aiPaceMode: aiDecidedPace,
        });
      }
    }
    const ersPaceDelta = features.hasErs
      ? activeErs === 'ATACAR'
        ? -0.31
        : activeErs === 'COLHER'
          ? 0.20
          : 0
      : 0;

    // Car Setup modifier (only active when playerSetup is passed so legacy sims remain identical)
    let setupPaceMod = 0;
    let setupWearMult = 1.0;
    if (playerSetup) {
      if (c.isPlayer) {
        const sp = getSetupPerformance(playerSetup, circuit);
        setupPaceMod = sp.paceDeltaSec;
        setupWearMult = sp.wearMult;
      } else {
        const expSetupHelp = Math.max(0, (aiExp - 60) * 0.08);
        const aiErr = Math.max(1.8, (98 - c.carRating) * 0.7 - expSetupHelp);
        const ideal = getIdealSetupForCircuit(circuit);
        const sp = getSetupPerformance(
          { wing: ideal.wing + aiErr, suspension: ideal.suspension - aiErr * 0.6, brake: ideal.brake + aiErr * 0.4 },
          circuit
        );
        setupPaceMod = sp.paceDeltaSec;
        setupWearMult = sp.wearMult;
      }
    }

    const playerExtra = c.isPlayer
      ? playerState.nextRacePaceBonus +
        (practiceBonus?.pace ?? 0) +
        moralPaceBonus +
        lateBrakingBonus -
        fatiguePenalty
      : isRivalNearby && c.driverId === rivalIdNow
        ? rivalMods.paceEdgeSec
        : 0;

    // Aero interaction (dirty air wake + straight-line slipstream tow), traffic trains & blue flags
    const damageEffects = computeDamageEffects(c.carDamagePct ?? 0, c.damageArea);
    const overtakeScale = Math.max(0.2, 1.15 - circuit.overtakeDifficulty);
    const hasSurgicalTrait = playerState.player.traits.includes('Cirúrgico no Tráfego');
    const ahead = index > 0 ? prevOrder[index - 1] : null;
    const gapAhead = ahead && !ahead.dnf ? c.totalTimeSec - ahead.totalTimeSec : 99;
    const aeroInt = computeAeroInteraction({
      gapAheadSec: gapAhead,
      circuit,
      tier: playerState.tier,
      isGreenFlag: newFlag === 'VERDE',
      hasWingDamage: c.damageArea === 'ASA' && (c.carDamagePct ?? 0) > 0,
      hasSurgicalTrait,
      isPlayer: c.isPlayer,
    });
    const dirtyAirPenalty = aeroInt.dirtyAirSec;
    const slipstreamBonus = aeroInt.slipstreamSec;
    const trafficRes = computeTrafficPenaltySec({
      carTotalTimeSec: c.totalTimeSec,
      carPosition: c.position,
      prevOrder,
      index,
      circuit,
      tier: playerState.tier,
      isGreenFlag: newFlag === 'VERDE',
      isPlayer: c.isPlayer,
      hasSurgicalTrait,
      experience: aiExp,
    });
    c.inSlipstream = aeroInt.inTow;
    c.dirtyAirSec = Number(dirtyAirPenalty.toFixed(3));
    c.trafficPenaltySec = trafficRes.trafficPenaltySec;

    let defensePenalty = 0;
    let battleDeltaSec = 0;
    if (index > 0 && newFlag === 'VERDE' && ahead && !ahead.dnf) {
      if (gapAhead >= 0 && gapAhead < 1.15) {
        const aheadAgg = ahead.aggression ?? 75;
        const aheadExp = ahead.experience ?? 70;
        const aheadComp = ahead.pressureComposure ?? 75;

        // AI actively defends position (harder from veterans, aggressive defenders, rivals & title contenders)
        if (!ahead.isPlayer && gapAhead < 0.9) {
          const isRivalPair =
            playerState.rival &&
            ((c.isPlayer && ahead.driverId === playerState.rival.driverId) ||
              (ahead.driverId === playerState.rival.driverId && isPlayerInTitleFight));
          const isTitleDefense = c.isPlayer && isPlayerInTitleFight && ahead.position <= 5;
          const driverDefMult = 0.78 + (aheadAgg - 50) * 0.004 + (aheadExp - 50) * 0.004;
          if (isRivalPair || isTitleDefense) {
            const rivalDefBoost =
              c.isPlayer && playerState.rival && ahead.driverId === playerState.rival.driverId
                ? rivalMods.defenseMult
                : 1;
            defensePenalty =
              (0.14 + circuit.overtakeDifficulty * 0.18) *
              aiBehavior.defenseMult *
              driverDefMult *
              rivalDefBoost;
          } else if (c.isPlayer && paceMode === 'ATACAR') {
            defensePenalty = (0.06 + circuit.overtakeDifficulty * 0.09) * aiBehavior.defenseMult * driverDefMult;
          } else if (!c.isPlayer && gapAhead < 0.85) {
            // Real AI-vs-AI duel resolution based on both drivers' traits & tyres
            const atkPower =
              c.racecraft * 0.45 +
              aiAgg * 0.28 +
              (c.tyreHealth - ahead.tyreHealth) * 0.45 +
              (features.hasDrs && lap >= 3 && newWeather === 'SECO' ? 7 : 0) +
              (activeErs === 'ATACAR' ? 6 : 0) +
              (aeroInt.inTow ? 4 : 0) +
              (newWeather !== 'SECO' ? (c.wetSkill - ahead.wetSkill) * 0.35 : 0);
            const defPower =
              ahead.racecraft * 0.4 +
              aheadExp * 0.25 +
              aheadComp * 0.2 +
              aheadAgg * 0.15 +
              circuit.overtakeDifficulty * 18 -
              ((ahead.rattledLaps ?? 0) > 0 ? 8 : 0);
            const passProb = Math.max(0.08, Math.min(0.88, 0.38 + (atkPower - defPower) * 0.014));
            if (aiDecidedPace === 'ATACAR' || atkPower > defPower + 4) {
              if (rng() < passProb) {
                battleDeltaSec = -0.32 * overtakeScale;
                c.overtakesMade = (c.overtakesMade ?? 0) + 1;
                if (c.position <= 10 && rng() < 0.12) {
                  eventsLog.push(
                    `Volta ${lap}: ${c.surname} ultrapassa ${ahead.surname} na disputa pelo P${ahead.position}!`
                  );
                }
              } else if (aiAgg >= 85 && aiComposure < 75 && rng() < 0.22) {
                // Overly aggressive low-composure lunge gets checked and loses momentum (+ chance of light contact damage)
                battleDeltaSec = 0.28;
                c.rattledLaps = Math.max(c.rattledLaps ?? 0, 1);
                if (rng() < 0.28) {
                  const area = pickRandomDamageArea(rng, features.isKart);
                  c.carDamagePct = Math.min(85, (c.carDamagePct ?? 0) + 14 + Math.round(rng() * 12));
                  c.damageArea = c.damageArea ?? area;
                  if (c.position <= 10) {
                    eventsLog.push(
                      `Volta ${lap}: Toque entre ${c.surname} e ${ahead.surname}! ${c.surname} segue com dano em ${formatDamageAreaLabel(c.damageArea)} (${c.carDamagePct}%).`
                    );
                  }
                }
              } else {
                defensePenalty = (0.05 + circuit.overtakeDifficulty * 0.08) * driverDefMult;
              }
            }
          }
        }
      }
      if (features.hasDrs && lap >= 3 && newWeather === 'SECO' && gapAhead < 1.05) {
        c.drsActive = true;
      }
    }
    const drsBonus = features.hasDrs && c.drsActive ? -0.35 * aeroProfile.drsScale : 0;

    // Tyre temperature update (overheating under push/dirty air/wrong compound; cools in POUPAR/SC)
    const thermal = updateTyreTemperature({
      prevTempC: c.tyreTempC,
      compound: c.compound,
      weather: newWeather,
      isNeutralized: newFlag === 'SC' || newFlag === 'VSC' || newFlag === 'VERMELHA',
      paceMode,
      dirtyAirHeat: aeroInt.heatLoad,
      tyreHealth: c.tyreHealth,
      circuit,
      isKart: features.isKart,
      aero: aeroProfile,
      tyreManagement: aiTyreMgmt,
      hasSuspensionDamage: c.damageArea === 'SUSPENSAO' && (c.carDamagePct ?? 0) > 0,
    });
    c.tyreTempC = thermal.tempC;

    // Saturday vs Sunday pace DNA split (racecraft/tyre/consistency/reliability vs raw quali/peak car)
    const sundayEdgeSec = getSundayRaceCraftBonusSec({
      tier: playerState.tier,
      rating: c.rating,
      racecraft: c.racecraft,
      tyreManagement: aiTyreMgmt,
      consistency: effConsistency,
      qualifyingPace: aiQualiPace,
      experience: aiExp,
      team,
    });

    const regPaceMod = playerState.activeRegulation ? playerState.activeRegulation.paceDeltaSec : 0;
    // Consistency, damage & pressure control lap-to-lap precision instead of flat randomness
    const lapNoiseSpread = c.isPlayer
      ? isRhythmMachine
        ? 0.225
        : 0.45 + (damageEffects.consistencyPenalty > 0 ? 0.08 : 0)
      : Math.max(0.14, 0.62 - effConsistency * 0.0048) * (1 + pressureStrain * 0.45) * (newWeather !== 'SECO' ? 1.18 : 1);
    const lapNoise = (rng() - 0.5) * lapNoiseSpread;
    let lapTime =
      circuit.baseLapSec -
      driverBonus -
      carBonus -
      trackSpecBonus -
      circuitAffinityBonus -
      sundayEdgeSec +
      trackRubberDeltaSec +
      compOffset +
      wearPenalty +
      thermal.thermalPacePenaltySec +
      damageEffects.pacePenaltySec +
      (c.mechanicalPacePenalty ?? 0) +
      fuelEffect -
      wetAdvantage +
      pressurePacePenalty +
      paceDelta +
      ersPaceDelta +
      setupPaceMod +
      drsBonus -
      slipstreamBonus +
      dirtyAirPenalty +
      trafficRes.trafficPenaltySec +
      defensePenalty +
      battleDeltaSec -
      playerExtra +
      regPaceMod +
      lap1Delta +
      lapNoise;

    // Track limits rare 5s penalty
    if (c.isPlayer && paceMode === 'ATACAR' && newFlag === 'VERDE' && lap > 2 && rng() < 0.025) {
      c.penaltySec += 5;
      eventsLog.push(`Volta ${lap}: Limites de pista excedidos! +5s de punição aplicados.`);
    }

    if (newFlag === 'VERMELHA') {
      lapTime = circuit.baseLapSec * 1.6;
      c.totalTimeSec += lapTime;
    } else if (newFlag === 'SC' || newFlag === 'VSC') {
      lapTime = circuit.baseLapSec * 1.32;
      if (newFlag === 'SC' && index > 0 && !c.inPit) {
        c.totalTimeSec = Math.min(c.totalTimeSec + lapTime, leaderTime + lapTime + index * 0.55);
      } else {
        c.totalTimeSec += lapTime + pitTimeAdded;
      }
    } else if (newFlag === 'AMARELA') {
      // Real yellow flag caution effect: slower sector pace & DRS disabled
      lapTime = lapTime * 1.07;
      c.totalTimeSec += lapTime + pitTimeAdded;
    } else {
      c.totalTimeSec += lapTime + pitTimeAdded;
    }

    c.lastLapSec = Number(lapTime.toFixed(3));
    if (pitTimeAdded === 0 && newFlag === 'VERDE' && lapTime < c.bestLapSec) {
      c.bestLapSec = c.lastLapSec;
    }

    // Tyre & fuel & ERS decay (uses real AI tyreManagement instead of flat tier default)
    const pneuSkill = c.isPlayer
      ? playerState.player.skills.pneus
      : Math.max(2, Math.min(10, aiTyreMgmt / 10));
    const pneusUpgradeMult = Math.max(0.82, Math.min(1.08, 1 - (effPneus - baseCarRating) * 0.006));
    let wear =
      newFlag === 'VERMELHA'
        ? 0
        : getCompoundWearPerLap(c.compound, circuit, paceMode, pneuSkill, pneusUpgradeMult);
    if (!features.hasPitStop) {
      // Kart runs full race on one set of tyres: gentle wear curve so tyres stay healthy enough without mandatory stops
      wear *= 0.42;
    }
    if (c.isPlayer && playerState.player.traits.includes('Mestre dos Pneus')) wear *= 0.85;
    if (c.isPlayer && practiceBonus?.tyre) wear *= Math.max(0.7, 1 - practiceBonus.tyre);
    if (!c.isPlayer && aiAgg >= 86) wear *= 1.05; // heavy-braking aggressive drivers work tyres slightly harder
    if (playerSetup) wear *= setupWearMult;
    if (playerState.activeRegulation) wear *= playerState.activeRegulation.wearMult;
    if (carCircuit) wear *= carCircuit.tyreWearMult;
    wear *= thermal.thermalWearMult * damageEffects.wearMult;
    if (c.isPlayer && playerFuelSave) wear *= 0.94;
    if (newFlag === 'SC' || newFlag === 'VSC') wear *= 0.35;
    c.tyreHealth = Math.max(features.isKart ? 18 : 0, Number((c.tyreHealth - wear).toFixed(1)));
    if (newFlag !== 'VERMELHA') {
      const baseFuelBurn = 100 / Math.max(8, totalLaps + 1);
      const paceFuelMult = paceMode === 'ATACAR' ? 1.16 : paceMode === 'POUPAR' ? 0.88 : 1.0;
      const liftCoastMult = c.isPlayer && playerFuelSave ? 0.66 : 1.0;
      const flagFuelMult = newFlag === 'SC' || newFlag === 'VSC' ? 0.55 : 1.0;
      const fuelBurn = baseFuelBurn * paceFuelMult * liftCoastMult * flagFuelMult;
      c.fuelKg = Math.max(2, Number((c.fuelKg - fuelBurn).toFixed(1)));
    }
    const ersHarvestGain = Math.max(
      2,
      Math.round((9 * aeroProfile.harvestEfficiency + (aeroInt.inTow ? 1 : 0)) * (c.ersHarvestMult ?? 1))
    );
    c.ersPercent = features.hasErs
      ? activeErs === 'ATACAR'
        ? Math.max(0, c.ersPercent - 14)
        : activeErs === 'COLHER'
          ? Math.min(100, c.ersPercent + ersHarvestGain)
          : c.ersPercent
      : 0;

    // Smoothly rising puncture risk below 25% tyre health (F4+ only)
    if (features.hasPitStop && newFlag !== 'VERMELHA' && c.tyreHealth < 25) {
      const punctureChance = (25 - c.tyreHealth) * 0.0022;
      if (rng() < punctureChance) {
        c.dnf = true;
        c.dnfLap = lap;
        c.dnfReason = 'Furo de pneu por desgaste extremo';
        eventsLog.push(
          `Volta ${lap}: FURO DE PNEU! ${c.surname} ficou tempo demais com borracha abaixo de 25% e abandonou!`
        );
        if (c.isPlayer) {
          collisionShock = true;
          collisionMajor = true;
        }
      }
    }

    return c;
  });

  // Sort active cars by totalTimeSec, DNFs sorted by later retirement first (1.9)
  const active = updated.filter((c) => !c.dnf).sort((a, b) => a.totalTimeSec - b.totalTimeSec);
  const dnfs = updated.filter((c) => c.dnf).sort((a, b) => (b.dnfLap ?? 0) - (a.dnfLap ?? 0));
  const sorted = [...active, ...dnfs];

  // On Red Flag, regroup entire active pack behind leader for standing restart (1.3)
  const redLeaderTime = active[0]?.totalTimeSec ?? 0;
  if (newFlag === 'VERMELHA') {
    active.forEach((c, idx) => {
      c.totalTimeSec = redLeaderTime + idx * 0.28;
    });
  }

  const newLeaderTime = active[0]?.totalTimeSec ?? 0;
  sorted.forEach((c, idx) => {
    const oldPos = c.position;
    c.position = idx + 1;
    c.posDelta = oldPos - c.position;
    c.gapToLeaderSec = c.dnf ? 999 : Number((c.totalTimeSec - newLeaderTime).toFixed(3));
  });

  // Generate blocking Duel or Two-Compound alert under strict pacing cap (<=3/race, >=4 laps apart)
  // Pit & Team Order become non-blocking toasts; generic pace radio removed.
  let duel: OvertakeDuel | null = null;
  let radio: RadioPrompt | null = null;
  let toast: RaceToastPrompt | null = null;
  const duelScale = Math.max(0.25, 1.15 - circuit.overtakeDifficulty);
  const canInterrupt = interruptsUsed < MAX_INTERRUPTS_PER_RACE && lap - lastInterruptLap >= MIN_INTERRUPT_LAP_GAP;

  const playerCar = sorted.find((c) => c.isPlayer);
  if (playerCar && !playerCar.dnf && newFlag === 'VERDE' && lap >= 2 && lap < totalLaps) {
    const pIdx = sorted.findIndex((c) => c.isPlayer);
    const rivalId = playerState.rival?.driverId ?? null;
    const warRivalId = playerState.rival?.arcResolution === 'guerra' ? rivalId : null;
    const aheadCar = pIdx > 0 ? sorted[pIdx - 1] : null;
    const behindCar = pIdx < sorted.length - 1 ? sorted[pIdx + 1] : null;

    const isRivalAhead = Boolean(aheadCar && !aheadCar.dnf && rivalId && aheadCar.driverId === rivalId);
    const isRivalBehind = Boolean(behindCar && !behindCar.dnf && rivalId && behindCar.driverId === rivalId);
    const gapAhead = aheadCar && !aheadCar.dnf ? Math.abs(playerCar.totalTimeSec - aheadCar.totalTimeSec) : 999;
    const gapBehind = behindCar && !behindCar.dnf ? Math.abs(behindCar.totalTimeSec - playerCar.totalTimeSec) : 999;

    // Two-compound rule alert has priority in the final ~28% of dry F4-F1 races
    const playerDryCount = new Set(
      (playerCar.compoundsUsed ?? [playerCar.compound]).filter(
        (cmp) => cmp === 'MACIO' || cmp === 'MEDIO' || cmp === 'DURO'
      )
    ).size;
    const isDryRun = !wasWetSoFar && (newWeather === 'SECO' || newWeather === 'SECANDO');
    const needsCompoundWarning =
      !isSprint &&
      !exemptTwoCompound &&
      !warnedTwoCompound &&
      playerState.tier !== 'KART' &&
      !hadRedFlagSoFar &&
      isDryRun &&
      playerDryCount < 2 &&
      lap >= Math.round(totalLaps * 0.72);

    if (canInterrupt && needsCompoundWarning) {
      const eng = getPlayerTeam(playerState).staff[0]?.name ?? 'Engenheiro';
      radio = {
        id: `radio_two_compound_${lap}`,
        sender: `${eng} (Rádio)`,
        message: `"Atenção! Faltam poucas voltas e você ainda só usou 1 composto seco. Precisamos parar para cumprir a regra ou levaremos +20s!"`,
        options: [
          {
            id: 'box_rule',
            label: 'Box agora para cumprir a regra dos compostos!',
            effectDesc: 'Abre o pit stop imediatamente',
            action: 'BOX_NOW',
            moralDelta: 0,
            trustDelta: 3,
            teamRelDelta: 2,
          },
          {
            id: 'stay_risk',
            label: 'Negativo, vou ficar na pista mesmo assim!',
            effectDesc: 'Ignora alerta (+20s na bandeirada)',
            action: 'STAY_OUT',
            moralDelta: 0,
            trustDelta: -2,
            teamRelDelta: -1,
          },
        ],
      };
    } else if (canInterrupt) {
      // Reserve 1 slot when dry two-compound rule might still need warning later
      const reserveForRule =
        !isSprint &&
        !exemptTwoCompound &&
        !warnedTwoCompound &&
        playerState.tier !== 'KART' &&
        !hadRedFlagSoFar &&
        isDryRun &&
        playerDryCount < 2 &&
        lap < Math.round(totalLaps * 0.72);
      const canDuelNow = !reserveForRule || interruptsUsed < MAX_INTERRUPTS_PER_RACE - 1;

      if (canDuelNow) {
        const atkEligible = Boolean(aheadCar && !aheadCar.dnf && (gapAhead < 1.0 || (isRivalAhead && gapAhead < 2.2)));
        const defEligible = Boolean(behindCar && !behindCar.dnf && (gapBehind < 1.0 || (isRivalBehind && gapBehind < 2.2)));
        const rivalDuelMods = getRivalBehaviorModifiers(playerState.rival);
        const atkChance = (aheadCar?.driverId === warRivalId ? 0.55 : isRivalAhead ? 0.45 : 0.34) * duelScale;
        const defChance =
          (behindCar?.driverId === warRivalId ? 0.48 : isRivalBehind ? 0.38 : 0.24) *
          duelScale *
          (isRivalBehind ? rivalDuelMods.attackChanceMult : 1);

        if (atkEligible && aheadCar && rng() < atkChance) {
          let atkBonusPct = 0;
          if (playerState.player.traits.includes('Piloto Sem Medo')) atkBonusPct += 8;
          if (playerState.player.traits.includes('Frenagem Tardia')) atkBonusPct += 8;
          if (playerErsMode === 'ATACAR' && playerCar.ersPercent > 0) atkBonusPct += 10;
          const pct = getDuelSuccessChance({
            type: 'ATACAR',
            playerSkill: playerState.player.skills.ultrapassagem,
            playerRacecraft: playerState.player.skills.racecraft,
            playerTyreHealth: playerCar.tyreHealth,
            opponentRating: aheadCar.rating,
            opponentTyreHealth: aheadCar.tyreHealth,
            playerCarRating: playerCar.carRating,
            opponentCarRating: aheadCar.carRating,
            overtakeDifficulty: circuit.overtakeDifficulty,
            bonusPct: atkBonusPct,
            opponentAggression: aheadCar.aggression,
            opponentExperience: aheadCar.experience,
            opponentPressureComposure: aheadCar.pressureComposure,
            opponentWetSkill: aheadCar.wetSkill,
            opponentPressureLevel: aheadCar.pressureLevel,
            weather: newWeather,
          });
          const styleHint = getDuelOpponentStyleHint({
            archetype: aheadCar.archetype,
            aggression: aheadCar.aggression,
            pressureComposure: aheadCar.pressureComposure,
            pressureLevel: aheadCar.pressureLevel,
            experience: aheadCar.experience,
          });
          duel = {
            id: `duel_${lap}`,
            type: 'ATACAR',
            opponentId: aheadCar.driverId,
            opponentName: aheadCar.name,
            opponentTeamColor: aheadCar.teamColor,
            lap,
            estimatedSuccessPct: pct,
            description:
              aheadCar.driverId === warRivalId
                ? `GUERRA NA PISTA! Você mergulha no vácuo de ${aheadCar.surname} (P${aheadCar.position}) — ${styleHint}!`
                : `Você colou em ${aheadCar.surname} (P${aheadCar.position}) a ${gapAhead.toFixed(1)}s · ${styleHint}.`,
          };
        } else if (defEligible && behindCar && rng() < defChance) {
          const defBonusPct = playerState.player.traits.includes('Muro de Aço') ? 10 : 0;
          const pct = getDuelSuccessChance({
            type: 'DEFENDER',
            playerSkill: playerState.player.skills.defesa,
            playerRacecraft: playerState.player.skills.racecraft,
            playerTyreHealth: playerCar.tyreHealth,
            opponentRating: behindCar.rating,
            opponentTyreHealth: behindCar.tyreHealth,
            playerCarRating: playerCar.carRating,
            opponentCarRating: behindCar.carRating,
            overtakeDifficulty: circuit.overtakeDifficulty,
            bonusPct: defBonusPct,
            opponentAggression: behindCar.aggression,
            opponentExperience: behindCar.experience,
            opponentPressureComposure: behindCar.pressureComposure,
            opponentWetSkill: behindCar.wetSkill,
            opponentPressureLevel: behindCar.pressureLevel,
            weather: newWeather,
          });
          const styleHint = getDuelOpponentStyleHint({
            archetype: behindCar.archetype,
            aggression: behindCar.aggression,
            pressureComposure: behindCar.pressureComposure,
            pressureLevel: behindCar.pressureLevel,
            experience: behindCar.experience,
          });
          duel = {
            id: `duel_${lap}`,
            type: 'DEFENDER',
            opponentId: behindCar.driverId,
            opponentName: behindCar.name,
            opponentTeamColor: behindCar.teamColor,
            lap,
            estimatedSuccessPct: pct,
            description:
              behindCar.driverId === warRivalId
                ? `GUERRA NA PISTA! ${behindCar.surname} vem para cima — ${styleHint}!`
                : features.hasDrs
                  ? `${behindCar.surname} está a ${gapBehind.toFixed(1)}s com asa móvel · ${styleHint}.`
                  : `${behindCar.surname} está a ${gapBehind.toFixed(1)}s pressionando · ${styleHint}.`,
          };
        }
      }
    }

    // Non-blocking tactical toasts (never pause autoplay): Pit window (F4+) & Team Order
    if (!duel && !radio) {
      const eng = getPlayerTeam(playerState).staff[0]?.name ?? 'Engenheiro';
      if (features.hasPitStop && playerCar.tyreHealth < 45 && playerCar.pitStops === 0 && rng() < 0.28) {
        toast = {
          id: `toast_pit_${lap}`,
          kind: 'PIT',
          sender: `${eng} (Box)`,
          message: `Box nesta volta? Pneu em ${Math.round(playerCar.tyreHealth)}%.`,
          options: [
            { id: 'box', label: 'Aceitar', effectDesc: 'Agenda pit stop', action: 'BOX_NOW', moralDelta: 1, trustDelta: 3, teamRelDelta: 2 },
            { id: 'stay', label: 'Ignorar', effectDesc: 'Seguir na pista', action: 'STAY_OUT', moralDelta: 0, trustDelta: 0, teamRelDelta: 0 },
          ],
        };
      } else if (
        aheadCar &&
        !aheadCar.dnf &&
        aheadCar.teamId === playerCar.teamId &&
        playerState.player.role === 'Segundo Piloto' &&
        gapAhead < 2.2 &&
        rng() < 0.22
      ) {
        toast = {
          id: `toast_order_${lap}`,
          kind: 'TEAM_ORDER',
          sender: `${eng} (Ordem)`,
          message: `Segure atrás de ${aheadCar.surname} na curva 1.`,
          options: [
            { id: 'hold', label: 'Seguir ordem', effectDesc: '+Equipe, -Moral', action: 'HOLD_POS', moralDelta: -3, trustDelta: 4, teamRelDelta: 7 },
            { id: 'attack', label: 'Disputar', effectDesc: '+Moral, -Equipe', action: 'PUSH_HARD', moralDelta: 5, trustDelta: -4, teamRelDelta: -7 },
          ],
        };
      }
    }
  }

  // Non-blocking Engineer Radio with personality (skipped when contextual teamRadio engine handles it)
  if (playerCar && !suppressLegacyRadio) {
    const teamRel = playerState.player.stats.relacaoEquipe ?? 60;
    const engName = getPlayerTeam(playerState).staff[0]?.name ?? 'Engenheiro';
    const standings = getDriverStandings(playerState);
    const champRank = Math.max(1, standings.findIndex((s) => s.driver.id === playerState.player.id) + 1);
    const champCtx = { rank: champRank, round: playerState.round + 1, totalRounds: playerState.calendar.length };

    let radioSituation: RadioSituation | null = null;
    if (playerCar.dnf && playerCar.dnfLap === lap) {
      radioSituation = 'dnf';
    } else if (lap === 1) {
      radioSituation = 'largada';
    } else if (lap === totalLaps && !playerCar.dnf) {
      radioSituation = 'ultima_volta';
    } else if (newWeather !== weather && (newWeather === 'GAROA' || newWeather === 'CHUVA_FORTE')) {
      radioSituation = 'chuva_chegando';
    } else if (features.hasSafetyCar && newFlag !== flag && (newFlag === 'SC' || newFlag === 'VSC')) {
      radioSituation = 'safety_car';
    } else if (!playerCar.dnf) {
      const pIdxNow = sorted.findIndex((c) => c.isPlayer);
      const chaser = pIdxNow < sorted.length - 1 ? sorted[pIdxNow + 1] : null;
      if (playerCar.tyreHealth < 38 && rng() < 0.38) {
        radioSituation = 'pneu_degradando';
      } else if (features.hasPitStop && playerCar.tyreHealth < 52 && playerCar.pitStops === 0 && rng() < 0.28) {
        radioSituation = 'janela_pit';
      } else if (chaser && !chaser.dnf && Math.abs(chaser.totalTimeSec - playerCar.totalTimeSec) < 1.2 && rng() < 0.3) {
        radioSituation = 'defendendo';
      }
    }

    if (radioSituation) {
      const startDelta = playerCar.gridPos - playerCar.position;
      const { line } = pickEngineerRadioLine(radioSituation, teamRel, champCtx, rng, {
        tier: playerState.tier,
        posDelta: startDelta,
      });
      eventsLog.push(`📻 ${engName}: "${line}"`);
    }
  }

  return {
    cars: sorted,
    eventsLog,
    newWeather,
    newFlag,
    collisionShock,
    collisionMajor,
    duel,
    radio,
    toast,
    rainRadarWarning,
    forcedErsNeutral,
    newTrackRubber,
  };
}

export function getDefaultSimulationStrategy(
  tier: Tier,
  weather: WeatherCondition,
  startingCompound?: TireCompound,
  isSprint = false
): SimulationStrategy {
  const features = getTierFeatures(tier);
  const defaultCompound: TireCompound =
    startingCompound ??
    (weather === 'CHUVA_FORTE'
      ? 'CHUVA'
      : weather === 'GAROA'
        ? 'INTER'
        : isSprint || !features.hasPitStop
          ? 'MACIO'
          : 'MEDIO');
  return {
    startingCompound: defaultCompound,
    pitStrategy: features.hasPitStop && !isSprint ? 'AUTO' : 'ZERO_STOP',
    racePace: 'NORMAL',
    tyreManagement: 'EQUILIBRADO',
    safetyCarBehavior: 'OPORTUNISTA',
    rainReaction: 'IMEDIATA',
  };
}

function sampleAutoPitExecutionSec(rng: () => number): number {
  // Equivalent variance to AI pit crews (2.2s - 3.1s clean, rare slow stop ~3%)
  const base = 2.2 + rng() * 0.9;
  const slowRoll = rng();
  const slowDelta = slowRoll < 0.03 ? 0.8 + rng() * 1.1 : 0;
  return Number((base + slowDelta).toFixed(2));
}

export function resolveAutoPlayerLapDecision(params: {
  pCar: RaceCarState;
  cars: RaceCarState[];
  lap: number;
  totalLaps: number;
  circuit: CircuitData;
  tier: Tier;
  weather: WeatherCondition;
  flag: FlagState;
  strategy: SimulationStrategy;
  forecast?: WeatherForecast;
  isSprint?: boolean;
  exemptTwoCompound?: boolean;
  rng: () => number;
}): {
  pitCompound: TireCompound | null;
  pitTimeSec: number | null;
  pace: PaceMode;
  ersMode: ErsMode;
  fuelSave: boolean;
} {
  const {
    pCar,
    cars,
    lap,
    totalLaps,
    circuit,
    tier,
    weather,
    flag,
    strategy,
    forecast,
    isSprint = false,
    exemptTwoCompound = false,
    rng,
  } = params;

  const features = getTierFeatures(tier);
  const isDry = weather === 'SECO' || weather === 'SECANDO';
  const remaining = Math.max(0, totalLaps - lap);
  const dryUsed = new Set<TireCompound>(
    (pCar.compoundsUsed ?? [pCar.compound]).filter(
      (cmp) => cmp === 'MACIO' || cmp === 'MEDIO' || cmp === 'DURO'
    )
  );
  const needsTwoCompound =
    features.hasTwoCompoundRule && !isSprint && !exemptTwoCompound && isDry && dryUsed.size < 2;

  const ordered = [...cars].filter((c) => !c.dnf).sort((a, b) => a.position - b.position);
  const pIdx = ordered.findIndex((c) => c.driverId === pCar.driverId);
  const ahead = pIdx > 0 ? ordered[pIdx - 1] : null;
  const behind = pIdx >= 0 && pIdx < ordered.length - 1 ? ordered[pIdx + 1] : null;
  const gapAhead = ahead ? Math.max(0, pCar.totalTimeSec - ahead.totalTimeSec) : 99;
  const gapBehind = behind ? Math.max(0, behind.totalTimeSec - pCar.totalTimeSec) : 99;

  // 1. Competent (not omniscient) pace selection honoring user strategy
  let pace: PaceMode = strategy.racePace;
  const fuelSave = pCar.fuelKg <= 6.5 && lap < totalLaps - 1;
  if (fuelSave) {
    pace = 'POUPAR';
  } else if (flag === 'VERDE') {
    if (strategy.racePace === 'POUPAR') {
      // Conservative stint: save tyres unless on final 2 laps fighting closely
      if (remaining <= 2 && pCar.tyreHealth > 35 && gapAhead < 1.2) {
        pace = 'NORMAL';
      } else {
        pace = 'POUPAR';
      }
    } else if (strategy.racePace === 'NORMAL') {
      // Balanced competent racecraft matching how real drivers & AI push on fresh tyres and manage worn ones
      const pushTyreFloor =
        strategy.tyreManagement === 'CONSERVADOR'
          ? 74
          : strategy.tyreManagement === 'AGRESSIVO'
            ? 50
            : 60;
      const saveTyreCeil =
        strategy.tyreManagement === 'CONSERVADOR'
          ? 48
          : strategy.tyreManagement === 'AGRESSIVO'
            ? 30
            : 37;
      if (pCar.tyreHealth < saveTyreCeil && remaining > 2) {
        pace = 'POUPAR';
      } else if (
        (pCar.tyreHealth >= pushTyreFloor && (gapAhead < 2.4 || gapBehind < 1.5 || pCar.compound === 'MACIO')) ||
        (remaining <= 3 && pCar.tyreHealth > 30)
      ) {
        pace = 'ATACAR';
      } else {
        pace = 'NORMAL';
      }
    } else {
      // ATACAR: aggressive race pace, lifting only right before the puncture cliff
      const liftFloor = strategy.tyreManagement === 'CONSERVADOR' ? 40 : strategy.tyreManagement === 'AGRESSIVO' ? 25 : 32;
      pace = pCar.tyreHealth < liftFloor && remaining > 2 && features.hasPitStop ? 'NORMAL' : 'ATACAR';
    }
  }

  // 2. Competent ERS deployment (F1 only — matches AI competence)
  let ersMode: ErsMode = 'NEUTRO';
  if (features.hasErs) {
    if (flag === 'SC' || flag === 'VSC' || flag === 'VERMELHA' || fuelSave || pCar.ersPercent < 22) {
      ersMode = 'COLHER';
    } else if (
      (remaining <= 3 && pCar.ersPercent >= 16) ||
      ((gapAhead < 1.25 || gapBehind < 1.0) && pCar.ersPercent >= 28 && pace !== 'POUPAR') ||
      (pCar.ersPercent >= 78 && pace !== 'POUPAR')
    ) {
      ersMode = 'ATACAR';
    } else if (pCar.ersPercent < 48) {
      ersMode = 'COLHER';
    }
  }

  // 3. Pit decision
  let pitCompound: TireCompound | null = null;
  let pitTimeSec: number | null = null;

  if (features.hasPitStop && !pCar.dnf && flag !== 'VERMELHA' && lap < totalLaps - 1) {
    const isWetTyre = pCar.compound === 'INTER' || pCar.compound === 'CHUVA';
    const rainSoon = Boolean(
      strategy.rainReaction === 'ANTECIPADA' &&
        weather === 'SECO' &&
        forecast?.willActuallyRain &&
        forecast.rainStartLapTrue !== null &&
        forecast.rainStartLapTrue - lap <= 1 &&
        forecast.rainStartLapTrue - lap >= 0
    );

    const needsRainTyreNow =
      (weather === 'CHUVA_FORTE' && pCar.compound !== 'CHUVA') ||
      (weather === 'GAROA' && !isWetTyre) ||
      rainSoon;
    const needsDryTyreNow = isDry && isWetTyre && !(weather === 'SECANDO' && remaining <= 2);

    // Rain reaction profile (ANTECIPADA = preemptive, IMEDIATA = react on lap, ARRISCADA = gamble 1 extra lap)
    let rainPitTriggered = false;
    if (needsRainTyreNow) {
      if (strategy.rainReaction === 'ARRISCADA' && weather === 'GAROA' && remaining > 3) {
        rainPitTriggered = rng() < 0.52;
      } else {
        rainPitTriggered = true;
      }
    } else if (needsDryTyreNow) {
      if (strategy.rainReaction === 'ARRISCADA' && weather === 'SECANDO' && remaining > 4) {
        rainPitTriggered = rng() < 0.6;
      } else if (weather === 'SECO' || weather === 'SECANDO') {
        rainPitTriggered = true;
      }
    }

    // Tyre wear threshold by management style (never blindly ignores the 25% cliff)
    const wearThreshold =
      strategy.tyreManagement === 'CONSERVADOR'
        ? 44
        : strategy.tyreManagement === 'AGRESSIVO'
          ? 27
          : 34;
    const wingDamaged = pCar.damageArea === 'ASA' && (pCar.carDamagePct ?? 0) >= 25 && remaining >= 4;

    // Planned stop count & target lap windows
    const highWearTrack = circuit.tyreWear === 'Alto';
    const maxPlannedStops =
      strategy.pitStrategy === 'ZERO_STOP'
        ? 0
        : strategy.pitStrategy === 'ONE_STOP'
          ? 1
          : strategy.pitStrategy === 'TWO_STOP'
            ? 2
            : highWearTrack && totalLaps >= 24
              ? 2
              : 1;

    const plannedStopLap =
      isSprint || strategy.pitStrategy === 'ZERO_STOP'
        ? 999
        : maxPlannedStops >= 2
          ? pCar.pitStops === 0
            ? Math.max(3, Math.round(totalLaps * 0.34))
            : pCar.pitStops === 1
              ? Math.max(6, Math.round(totalLaps * 0.67))
              : 999
          : pCar.pitStops === 0
            ? Math.max(4, Math.round(totalLaps * (pCar.compound === 'MACIO' ? 0.38 : pCar.compound === 'DURO' ? 0.56 : 0.48)))
            : 999;

    const plannedWindowHit =
      !isSprint &&
      strategy.pitStrategy !== 'ZERO_STOP' &&
      pCar.pitStops < maxPlannedStops &&
      lap >= plannedStopLap &&
      remaining >= 3;

    const mandatoryTwoCompoundLate =
      needsTwoCompound &&
      strategy.pitStrategy !== 'ZERO_STOP' &&
      lap >= Math.round(totalLaps * 0.68) &&
      remaining >= 2;

    // Safety Car / VSC opportunism
    const isNeutralized = features.hasSafetyCar && (flag === 'SC' || flag === 'VSC');
    let scPitTriggered = false;
    if (isNeutralized && remaining >= 3 && strategy.pitStrategy !== 'ZERO_STOP') {
      if (strategy.safetyCarBehavior === 'CONSERVADOR') {
        scPitTriggered = pCar.tyreHealth < 46 || (needsTwoCompound && pCar.tyreHealth < 55);
      } else if (strategy.safetyCarBehavior === 'OPORTUNISTA') {
        scPitTriggered =
          (pCar.tyreHealth < 72 && pCar.pitStops < maxPlannedStops) ||
          (needsTwoCompound && lap >= Math.round(totalLaps * 0.25));
      } else {
        // AGRESSIVO
        scPitTriggered =
          pCar.tyreHealth < 85 ||
          (needsTwoCompound && lap >= 4) ||
          (flag === 'SC' && remaining >= 4 && remaining <= 12 && pCar.compound !== 'MACIO' && isDry);
      }
    }

    // In ZERO_STOP, honour user's no-stop gamble unless tyres are critically shredded (< 18% with >= 3 laps left)
    const wornOutPit =
      strategy.pitStrategy === 'ZERO_STOP'
        ? pCar.tyreHealth < 18 && remaining >= 3
        : pCar.tyreHealth < wearThreshold && remaining >= 2;

    if (rainPitTriggered || wornOutPit || wingDamaged || plannedWindowHit || mandatoryTwoCompoundLate || scPitTriggered) {
      if (weather === 'CHUVA_FORTE') {
        pitCompound = 'CHUVA';
      } else if (weather === 'GAROA' || (rainSoon && forecast?.willActuallyRain)) {
        pitCompound = 'INTER';
      } else {
        const dryPool: TireCompound[] = ['MACIO', 'MEDIO', 'DURO'];
        const unusedDry = dryPool.filter((cmp) => !dryUsed.has(cmp));
        const pool = needsTwoCompound && unusedDry.length > 0 ? unusedDry : dryPool;

        if (remaining <= (strategy.tyreManagement === 'AGRESSIVO' ? 11 : 8) && pool.includes('MACIO')) {
          pitCompound = 'MACIO';
        } else if (
          strategy.pitStrategy === 'TWO_STOP' &&
          pCar.pitStops === 0 &&
          remaining > 10 &&
          pool.includes('MEDIO')
        ) {
          pitCompound = 'MEDIO';
        } else if (remaining <= 17 && pool.includes('MEDIO')) {
          pitCompound = 'MEDIO';
        } else if (strategy.tyreManagement === 'CONSERVADOR' && pool.includes('DURO')) {
          pitCompound = 'DURO';
        } else if (pool.includes('DURO')) {
          pitCompound = 'DURO';
        } else {
          pitCompound = pool[0];
        }
      }
      pitTimeSec = sampleAutoPitExecutionSec(rng);
    }
  }

  return { pitCompound, pitTimeSec, pace, ersMode, fuelSave };
}

export function simulateSprintQuick(params: {
  state: CareerState;
  circuit: CircuitData;
  grid: QualiEntry[];
  weather: WeatherCondition;
  playerSetup?: CarSetup;
  playerCompound?: TireCompound;
  strategy?: SimulationStrategy;
  practiceBonus?: { pace: number; quali: number; tyre: number };
  seed: number;
}): { sprintOrder: RaceCarState[]; sprintLaps: number } {
  const { state, circuit, grid, weather, playerSetup, playerCompound, strategy, practiceBonus, seed } = params;
  const sprintLaps = getSprintLaps(circuit, state.tier);
  const playerTeam = getPlayerTeam(state);
  const rng = mulberry32(seed + 7331);
  const effectiveStrat: SimulationStrategy = strategy
    ? {
        ...strategy,
        startingCompound:
          playerCompound ??
          (weather === 'CHUVA_FORTE' ? 'CHUVA' : weather === 'GAROA' ? 'INTER' : 'MACIO'),
        pitStrategy: 'ZERO_STOP',
      }
    : getDefaultSimulationStrategy(state.tier, weather, playerCompound, true);

  let cars = createInitialRaceGrid(state, grid, weather, effectiveStrat.startingCompound);
  let curWeather: WeatherCondition = weather;
  let curFlag: FlagState = 'VERDE';
  let curRubber = getInitialTrackRubber(circuit, weather, 'RACE');

  for (let l = 1; l <= sprintLaps; l++) {
    const pCar = cars.find((c) => c.isPlayer);
    const decision = pCar && !pCar.dnf
      ? resolveAutoPlayerLapDecision({
          pCar,
          cars,
          lap: l,
          totalLaps: sprintLaps,
          circuit,
          tier: state.tier,
          weather: curWeather,
          flag: curFlag,
          strategy: effectiveStrat,
          isSprint: true,
          rng,
        })
      : { pitCompound: null, pitTimeSec: null, pace: 'NORMAL' as PaceMode, ersMode: 'NEUTRO' as ErsMode, fuelSave: false };

    const res = simulateSingleLap({
      cars,
      lap: l,
      totalLaps: sprintLaps,
      circuit,
      weather: curWeather,
      flag: curFlag,
      playerPace: decision.pace,
      playerErsMode: decision.ersMode,
      playerFuelSave: decision.fuelSave,
      playerTeam,
      playerState: state,
      pendingPitCompound: decision.pitCompound,
      pendingPitTimeSec: decision.pitTimeSec,
      practiceBonus,
      playerSetup,
      isSprint: true,
      trackRubber: curRubber,
      rng,
    });
    cars = res.cars;
    curWeather = res.newWeather;
    curFlag = res.newFlag;
    if (typeof res.newTrackRubber === 'number') curRubber = res.newTrackRubber;
  }

  // Sort active first, then DNFs
  const active = cars.filter((c) => !c.dnf).sort((a, b) => a.totalTimeSec - b.totalTimeSec);
  const dnfs = cars.filter((c) => c.dnf).sort((a, b) => (b.dnfLap ?? 0) - (a.dnfLap ?? 0));
  const leaderClock = active[0]?.totalTimeSec ?? 0;
  const sprintOrder = [...active, ...dnfs].map((c, idx) => ({
    ...c,
    position: idx + 1,
    gapToLeaderSec: c.dnf ? 999 : Number((c.totalTimeSec - leaderClock).toFixed(3)),
  }));

  return { sprintOrder, sprintLaps };
}

export function finalizeRaceResults(
  state: CareerState,
  circuit: CircuitData,
  finalCars: RaceCarState[],
  lapHistory: { lap: number; positions: Record<string, number> }[],
  poleDriverId: string,
  meta?: {
    wasWet?: boolean;
    hadRedFlag?: boolean;
    minTyreHealth?: number;
    isSprint?: boolean;
    exemptTwoCompound?: boolean;
  }
): { result: RaceWeekendResult; finalOrder: RaceCarState[]; penaltyLogs: string[] } {
  const penaltyLogs: string[] = [];
  const checkTwoCompounds =
    !meta?.isSprint &&
    !meta?.exemptTwoCompound &&
    state.tier !== 'KART' &&
    !meta?.wasWet &&
    !meta?.hadRedFlag;

  // Apply two-compound rule (+20s) and existing penalties to active cars, then sort
  let playerTwoCompoundPenalty = false;
  const active = finalCars
    .filter((c) => !c.dnf)
    .map((c) => {
      let extraPen = 0;
      if (checkTwoCompounds) {
        const dryUsed = new Set(
          (c.compoundsUsed ?? [c.compound]).filter(
            (cmp) => cmp === 'MACIO' || cmp === 'MEDIO' || cmp === 'DURO'
          )
        );
        if (dryUsed.size < 2) {
          extraPen = 20;
          if (c.isPlayer) playerTwoCompoundPenalty = true;
          penaltyLogs.push(
            `PUNIÇÃO (+20s): ${c.surname} terminou corrida seca sem usar 2 compostos diferentes.`
          );
        }
      }
      const totalPen = c.penaltySec + extraPen;
      return {
        ...c,
        penaltySec: totalPen,
        totalTimeSec: c.totalTimeSec + totalPen,
      };
    })
    .sort((a, b) => a.totalTimeSec - b.totalTimeSec);

  const dnfs = finalCars.filter((c) => c.dnf).sort((a, b) => (b.dnfLap ?? 0) - (a.dnfLap ?? 0));
  const leaderClock = active[0]?.totalTimeSec ?? 0;
  const finalOrder: RaceCarState[] = [...active, ...dnfs].map((c, idx) => ({
    ...c,
    position: idx + 1,
    gapToLeaderSec: c.dnf ? 999 : Number((c.totalTimeSec - leaderClock).toFixed(3)),
  }));

  const tierCfg = TIER_CONFIG[state.tier];
  let fastestCarId = '';
  let fastestTime = 99999;
  active.forEach((c) => {
    if (c.bestLapSec < fastestTime) {
      fastestTime = c.bestLapSec;
      fastestCarId = c.driverId;
    }
  });

  const playerCar = finalOrder.find((c) => c.isPlayer)!;
  const finishPos = finalOrder.findIndex((c) => c.isPlayer) + 1;
  const playerPts =
    playerCar.dnf || finishPos > tierCfg.pointsSystem.length
      ? 0
      : tierCfg.pointsSystem[finishPos - 1] +
        (tierCfg.fastestLapPoint && fastestCarId === playerCar.driverId && finishPos <= 10 ? 1 : 0);

  // Driver of the day: biggest gain among top 10
  let dotd = finalOrder[0]?.name ?? '';
  let bestGain = -99;
  active.slice(0, 10).forEach((c, idx) => {
    const gain = c.gridPos - (idx + 1);
    if (gain > bestGain) {
      bestGain = gain;
      dotd = c.name;
    }
  });

  const podium = finalOrder.slice(0, 3).map((c, idx) => ({
    driverId: c.driverId,
    name: c.name,
    teamId: c.teamId,
    color: c.teamColor,
    pos: idx + 1,
  }));

  const ledAllLaps =
    lapHistory.length > 0 &&
    lapHistory.every((lh) => lh.positions[playerCar.driverId] === 1);

  const rivalIdx = state.rival ? finalOrder.findIndex((c) => c.driverId === state.rival!.driverId) : -1;
  const beatRival = rivalIdx >= 0 ? finishPos - 1 < rivalIdx : undefined;
  const pitError = playerCar.penaltySec > 0 || playerTwoCompoundPenalty;

  return {
    finalOrder,
    penaltyLogs,
    result: {
      round: state.round + 1,
      circuitId: circuit.id,
      gpName: circuit.gpName,
      year: state.year,
      tier: state.tier,
      gridPos: playerCar.gridPos,
      finishPos,
      points: playerPts,
      fastestLap: fastestCarId === playerCar.driverId,
      pole: poleDriverId === playerCar.driverId,
      dnf: playerCar.dnf,
      dnfReason: playerCar.dnfReason,
      driverOfTheDay: dotd,
      wasWet: meta?.wasWet,
      ledAllLaps,
      hadRedFlag: meta?.hadRedFlag,
      minTyreHealth: meta?.minTyreHealth,
      totalTimeSec: playerCar.dnf ? undefined : Number(playerCar.totalTimeSec.toFixed(3)),
      pitError,
      beatRival,
      podium,
      standingsSnapshot: finalOrder.map((c, idx) => ({ driverId: c.driverId, pos: idx + 1 })),
      lapPositions: lapHistory,
    },
  };
}

export function getAutoPitStrategySummary(
  circuit: CircuitData,
  tier: Tier,
  weather: WeatherCondition,
  startingCompound?: TireCompound,
  strategy?: SimulationStrategy
) {
  const totalLaps = getRaceLaps(circuit, tier);
  const features = getTierFeatures(tier);
  const eff = strategy ?? getDefaultSimulationStrategy(tier, weather, startingCompound, false);
  const start = eff.startingCompound;

  if (!features.hasPitStop) {
    return {
      totalLaps,
      startCompound: start,
      nextCompound: start,
      pitWindowLabel: 'Corrida direta (sem boxes)',
      planLabel: `${start} (direto)`,
    };
  }

  if (eff.pitStrategy === 'ZERO_STOP') {
    return {
      totalLaps,
      startCompound: start,
      nextCompound: start,
      pitWindowLabel: 'Sem paradas planejadas',
      planLabel: `${start} (0 paradas)`,
    };
  }

  const highWear = circuit.tyreWear === 'Alto';
  const isTwoStop = eff.pitStrategy === 'TWO_STOP' || (eff.pitStrategy === 'AUTO' && highWear && totalLaps >= 24);
  if (weather === 'CHUVA_FORTE') {
    return {
      totalLaps,
      startCompound: start,
      nextCompound: 'CHUVA' as TireCompound,
      pitWindowLabel: isTwoStop ? `V${Math.round(totalLaps * 0.34)} / V${Math.round(totalLaps * 0.67)}` : `Voltas ${Math.round(totalLaps * 0.42)}–${Math.round(totalLaps * 0.56)}`,
      planLabel: isTwoStop ? `${start} → CHUVA → CHUVA` : `${start} → CHUVA`,
    };
  }
  if (weather === 'GAROA') {
    return {
      totalLaps,
      startCompound: start,
      nextCompound: 'INTER' as TireCompound,
      pitWindowLabel: isTwoStop ? `V${Math.round(totalLaps * 0.34)} / V${Math.round(totalLaps * 0.67)}` : `Voltas ${Math.round(totalLaps * 0.42)}–${Math.round(totalLaps * 0.56)}`,
      planLabel: isTwoStop ? `${start} → INTER → INTER` : `${start} → INTER`,
    };
  }

  if (isTwoStop) {
    const s2: TireCompound = start === 'MEDIO' ? 'DURO' : 'MEDIO';
    const s3: TireCompound = 'MACIO';
    return {
      totalLaps,
      startCompound: start,
      nextCompound: s2,
      pitWindowLabel: `V${Math.max(3, Math.round(totalLaps * 0.34))} e V${Math.max(6, Math.round(totalLaps * 0.67))}`,
      planLabel: `${start} → ${s2} → ${s3}`,
    };
  }

  const next: TireCompound = start === 'DURO' ? 'MEDIO' : 'DURO';
  const centerRatio = start === 'MACIO' ? 0.38 : start === 'DURO' ? 0.56 : 0.48;
  const winStart = Math.max(2, Math.round(totalLaps * (centerRatio - 0.05)));
  const winEnd = Math.min(totalLaps - 2, Math.round(totalLaps * (centerRatio + 0.05)));
  return {
    totalLaps,
    startCompound: start,
    nextCompound: next,
    pitWindowLabel: `Voltas ${winStart}–${winEnd}`,
    planLabel: `${start} → ${next}`,
  };
}

export function simulateFullRaceFair(params: {
  state: CareerState;
  circuit: CircuitData;
  grid?: QualiEntry[];
  weather: WeatherCondition;
  startingCompound?: TireCompound;
  strategy?: SimulationStrategy;
  playerSetup?: CarSetup;
  practiceBonus?: { pace: number; quali: number; tyre: number };
  forecast?: WeatherForecast;
  seed?: number;
}): {
  grid: QualiEntry[];
  finalOrder: RaceCarState[];
  result: RaceWeekendResult;
  lapHistory: { lap: number; positions: Record<string, number> }[];
  penaltyLogs: string[];
  summaryLines: string[];
  pitCompounds: TireCompound[];
} {
  const {
    state,
    circuit,
    weather,
    playerSetup,
    practiceBonus,
    forecast,
    seed = state.seed + state.year * 541 + state.round * 89,
  } = params;
  const rng = mulberry32(seed);
  const totalLaps = getRaceLaps(circuit, state.tier);
  const team = getPlayerTeam(state);
  const grid =
    params.grid && params.grid.length > 0
      ? params.grid
      : simulateQualifying(state, circuit, weather, 'SEGURO', practiceBonus?.quali ?? 0, playerSetup).grid;
  const effStrategy: SimulationStrategy = params.strategy
    ? {
        ...params.strategy,
        startingCompound: params.strategy.startingCompound ?? params.startingCompound ?? (weather === 'CHUVA_FORTE' ? 'CHUVA' : weather === 'GAROA' ? 'INTER' : 'MEDIO'),
      }
    : getDefaultSimulationStrategy(state.tier, weather, params.startingCompound, false);
  const startCompound: TireCompound = effStrategy.startingCompound;

  const features = getTierFeatures(state.tier);
  let curCars = createInitialRaceGrid(state, grid, weather, startCompound);
  let curWeather = weather;
  let curFlag: FlagState = 'VERDE';
  let curRubber = getInitialTrackRubber(circuit, weather, 'RACE');
  let wasWet = weather !== 'SECO';
  let hadRedFlag = false;
  let scCount = 0;
  let minTyre = 100;
  const lapHistory: { lap: number; positions: Record<string, number> }[] = [];
  const pitCompounds: TireCompound[] = [startCompound];

  for (let l = 1; l <= totalLaps; l++) {
    const pCar = curCars.find((c) => c.isPlayer);
    const prevPlayerPitStops = pCar?.pitStops ?? 0;

    const decision = pCar && !pCar.dnf
      ? resolveAutoPlayerLapDecision({
          pCar,
          cars: curCars,
          lap: l,
          totalLaps,
          circuit,
          tier: state.tier,
          weather: curWeather,
          flag: curFlag,
          strategy: effStrategy,
          forecast,
          isSprint: false,
          rng,
        })
      : { pitCompound: null, pitTimeSec: null, pace: effStrategy.racePace, ersMode: 'NEUTRO' as ErsMode, fuelSave: false };

    const res = simulateSingleLap({
      cars: curCars,
      lap: l,
      totalLaps,
      circuit,
      weather: curWeather,
      flag: curFlag,
      playerPace: decision.pace,
      playerErsMode: decision.ersMode,
      playerFuelSave: decision.fuelSave,
      playerTeam: team,
      playerState: state,
      pendingPitCompound: decision.pitCompound,
      pendingPitTimeSec: decision.pitTimeSec,
      practiceBonus,
      playerSetup,
      forecast,
      rainWarningSent: true,
      warnedTwoCompound: true,
      wasWetSoFar: wasWet,
      hadRedFlagSoFar: hadRedFlag,
      trackRubber: curRubber,
      rng,
    });

    if (features.hasSafetyCar && (res.newFlag === 'SC' || res.newFlag === 'VSC') && res.newFlag !== curFlag) scCount++;
    curCars = res.cars;
    curWeather = res.newWeather;
    curFlag = res.newFlag;
    if (typeof res.newTrackRubber === 'number') curRubber = res.newTrackRubber;
    if (curWeather !== 'SECO') wasWet = true;
    if (features.hasRedFlag && curFlag === 'VERMELHA') hadRedFlag = true;
    const updP = curCars.find((c) => c.isPlayer);
    if (updP) {
      if (updP.pitStops > prevPlayerPitStops) {
        pitCompounds.push(updP.compound);
      }
      minTyre = Math.min(minTyre, updP.tyreHealth);
    }

    const posRecord: Record<string, number> = {};
    curCars.forEach((c) => {
      posRecord[c.driverId] = c.position;
    });
    lapHistory.push({ lap: l, positions: posRecord });
  }

  const poleId = grid[0]?.driverId ?? state.player.id;
  const realMinTyre = Number.isFinite(minTyre) ? Math.min(99, Math.round(minTyre)) : 70;
  const { finalOrder, result, penaltyLogs } = finalizeRaceResults(state, circuit, curCars, lapHistory, poleId, {
    wasWet,
    hadRedFlag,
    minTyreHealth: realMinTyre,
  });

  const deltaPos = result.gridPos - result.finishPos;
  const posLine = result.dnf
    ? `Largou em P${result.gridPos} e abandonou (${result.dnfReason ?? 'incidente'}).`
    : deltaPos > 0
      ? `Largou em P${result.gridPos} e terminou em P${result.finishPos} (+${deltaPos} posição(ões)).`
      : deltaPos < 0
        ? `Largou em P${result.gridPos} e terminou em P${result.finishPos} (${deltaPos} posição(ões)).`
        : `Largou e terminou em P${result.finishPos}.`;

  const pitCount = features.hasPitStop ? Math.max(0, pitCompounds.length - 1) : 0;
  const pitLine = !features.hasPitStop
    ? 'Corrida direta sem paradas nos boxes.'
    : pitCount === 0
      ? `Paradas: nenhuma (ficou com ${startCompound}).`
      : `Paradas: ${pitCount} (${pitCompounds.join(' → ')}).`;

  const incidentParts: string[] = [];
  if (features.hasRedFlag && hadRedFlag) incidentParts.push('bandeira vermelha');
  if (features.hasSafetyCar && scCount > 0) incidentParts.push(`${scCount} Safety Car/VSC`);
  if (wasWet) incidentParts.push('pista molhada');
  const finalPlayerCar = curCars.find((c) => c.isPlayer);
  if (finalPlayerCar && !finalPlayerCar.dnf && (finalPlayerCar.carDamagePct ?? 0) > 0) {
    incidentParts.push(`dano em ${formatDamageAreaLabel(finalPlayerCar.damageArea)} (${finalPlayerCar.carDamagePct}%)`);
  }
  if (finalPlayerCar && !finalPlayerCar.dnf && finalPlayerCar.mechanicalIssueLabel) {
    incidentParts.push(`falha: ${finalPlayerCar.mechanicalIssueLabel}`);
  }
  if (penaltyLogs.length > 0) incidentParts.push(`${penaltyLogs.length} punição(ões)`);
  const incidentLine =
    incidentParts.length > 0
      ? `Incidentes: ${incidentParts.join(' · ')}.`
      : 'Incidentes: corrida limpa, sem intervenções graves.';

  return {
    grid,
    finalOrder,
    result: { ...result, simulated: true },
    lapHistory,
    penaltyLogs,
    summaryLines: [posLine, pitLine, incidentLine],
    pitCompounds,
  };
}
