import { TIER_CONFIG } from '../data/teams';
import {
  AIDriver,
  CareerState,
  CarSetup,
  CircuitData,
  Difficulty,
  ErsMode,
  FlagState,
  PaceMode,
  RaceWeekendResult,
  SetupFeedback,
  TeamData,
  Tier,
  TireCompound,
  WeatherCondition,
  WeatherForecast,
} from '../types/game';
import { pickEngineerRadioLine, type RadioSituation } from '../data/paddockImmersion';
import { getActiveTierDrivers, getDriverStandings, getPlayerOverallRating, getPlayerTeam, mulberry32 } from './careerEngine';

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
  seed: number
): Record<keyof CarSetup, SetupFeedback> {
  const ideal = getIdealSetupForCircuit(circuit);
  const rng = mulberry32(seed);
  // Better engineer = tighter, truer feedback; weaker engineer = small noise (±9 max)
  const noiseAmp = Math.max(0, Math.round((88 - engRating) * 0.4));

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

export interface OvertakeDuel {
  id: string;
  type: 'ATACAR' | 'DEFENDER';
  opponentId: string;
  opponentName: string;
  opponentTeamColor: string;
  lap: number;
  description: string;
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
}): boolean {
  const { difficulty, strategistRating, tyreHealth, gapToPlayerPrePitSec, rngValue } = params;
  if (tyreHealth >= 85) return false;
  if (gapToPlayerPrePitSec < -1.5 || gapToPlayerPrePitSec > 4.5) return false;
  const behavior = getAiDifficultyBehavior(difficulty);
  const teamAggr = Math.max(0.35, Math.min(1, 0.35 + ((strategistRating - 60) / 40) * 0.65));
  const chance = Math.min(0.92, teamAggr * behavior.undercutReactMult);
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

  const entries: QualiEntry[] = tierDrivers.map((drv) => {
    const team = state.teams.find((t) => t.id === drv.teamId)!;
    const isP = drv.id === state.player.id;
    const qualiSkill = isP ? state.player.skills.qualificacao : drv.rating / 10;
    const wet = isP ? state.player.skills.chuva * 10 : drv.wetSkill;
    const weatherPenalty =
      weather === 'SECO' ? 0 : weather === 'GAROA' ? 4.2 : weather === 'CHUVA_FORTE' ? 9.5 : 2.8;
    const wetBonus = weather !== 'SECO' ? (wet - 70) * 0.035 : 0;

    let playerSpecial = 0;
    if (isP) {
      playerSpecial += state.nextRaceQualiBonus + practiceQualiBonus + state.nextRacePaceBonus;
      if (state.player.traits.includes('Senhor Sábado')) playerSpecial += 0.2;
      if (playerRiskMode === 'ARRISCADO') {
        if (rng() < Math.max(0.12, 0.34 - state.player.stats.foco * 0.0025)) {
          playerError = true;
          playerSpecial -= 0.85; // mistake on push lap
        } else {
          playerSpecial += 0.18;
        }
      }
    } else if (state.difficulty === 'Casual' && rng() < 0.05) {
      // Casual AI makes occasional qualifying mistakes (Piloto and Lenda run clean)
      playerSpecial -= 0.2 + rng() * 0.3;
    }

    const baseDriver = isP ? getPlayerOverallRating(state.player) : drv.rating;
    const excl = isP ? state.exclusiveUpgrades : undefined;
    const effAero = Math.min(99, team.upgrades.aero + (excl?.aero ?? 0));
    const effMotor = Math.min(99, team.upgrades.motor + (excl?.motor ?? 0));
    const effChassi = Math.min(99, team.upgrades.chassi + (excl?.chassi ?? 0));
    const effCarAvg = excl
      ? Math.min(99, team.carRating + ((excl.aero ?? 0) + (excl.motor ?? 0) + (excl.chassi ?? 0) + (excl.confiabilidade ?? 0) + (excl.pneus ?? 0)) / 5)
      : team.carRating;

    let trackBranchDelta = 0;
    if (circuit.trackType === 'Downforce') trackBranchDelta = (effAero - team.carRating) * 0.025;
    else if (circuit.trackType === 'Alta Velocidade') trackBranchDelta = (effMotor - team.carRating) * 0.025;
    else if (circuit.trackType === 'Rua') trackBranchDelta = ((effAero + effChassi) / 2 - team.carRating) * 0.025;
    else trackBranchDelta = (effChassi - team.carRating) * 0.025;

    let setupQualiMod = 0;
    if (playerSetup) {
      if (isP) {
        setupQualiMod = getSetupPerformance(playerSetup, circuit).paceDeltaSec;
      } else {
        // AI setup error proportional to team quality
        const aiErr = Math.max(2, (98 - team.carRating) * 0.7);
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
      trackBranchDelta;
    const noise1 = (rng() - 0.5) * 0.45;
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

  // Sort Q1
  entries.sort((a, b) => a.q1Sec - b.q1Sec);
  const q2Cutoff = Math.max(6, Math.floor(entries.length * 0.75));
  const q3Cutoff = Math.max(4, Math.floor(entries.length * 0.5));

  entries.forEach((e, idx) => {
    if (idx >= q2Cutoff) {
      e.eliminatedIn = 'Q1';
    } else {
      const q2 = e.q1Sec - 0.18 + (rng() - 0.5) * 0.28;
      e.q2Sec = Number(q2.toFixed(3));
      e.bestSec = Math.min(e.bestSec, e.q2Sec);
    }
  });

  // Sort Q2 participants
  const q2List = entries.filter((e) => !e.eliminatedIn).sort((a, b) => (a.q2Sec ?? 999) - (b.q2Sec ?? 999));
  q2List.forEach((e, idx) => {
    if (idx >= q3Cutoff) {
      e.eliminatedIn = 'Q2';
    } else {
      const q3 = (e.q2Sec ?? e.q1Sec) - 0.15 + (rng() - 0.5) * 0.26;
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

  return grid.map((q, idx) => {
    const drv = state.drivers.find((d) => d.id === q.driverId)!;
    const team = state.teams.find((t) => t.id === q.teamId)!;
    const isP = q.isPlayer;
    const compound: TireCompound =
      isP && playerCompound
        ? playerCompound
        : startCompound !== defaultDry
          ? startCompound
          : state.tier === 'F1'
            ? idx < 4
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
      abbr: drv.surname.slice(0, 3).toUpperCase(),
      number: drv.number,
      teamId: team.id,
      teamColor: team.primaryColor,
      isPlayer: isP,
      rating: isP ? getPlayerOverallRating(state.player) : drv.rating,
      carRating: team.carRating,
      wetSkill: isP ? state.player.skills.chuva * 10 : drv.wetSkill,
      racecraft: isP ? state.player.skills.racecraft * 10 : drv.racecraft,
      consistency: isP ? 60 + state.player.stats.foco * 0.35 : drv.consistency,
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
      ersPercent: 80,
      pitStops: 0,
      dnf: false,
      penaltySec: 0,
      inPit: false,
      drsActive: false,
      posDelta: 0,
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
  const paceMult = pace === 'ATACAR' ? 1.18 : pace === 'POUPAR' ? 0.8 : 1.0;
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
  playerTeam: TeamData;
  playerState: CareerState;
  pendingPitCompound: TireCompound | null;
  pendingPitTimeSec: number | null;
  practiceBonus?: { pace: number; quali: number; tyre: number };
  playerSetup?: CarSetup;
  isSprint?: boolean;
  forecast?: WeatherForecast;
  rainWarningSent?: boolean;
  warnedTwoCompound?: boolean;
  wasWetSoFar?: boolean;
  hadRedFlagSoFar?: boolean;
  rng: () => number;
}): {
  cars: RaceCarState[];
  eventsLog: string[];
  newWeather: WeatherCondition;
  newFlag: FlagState;
  collisionShock: boolean;
  duel: OvertakeDuel | null;
  radio: RadioPrompt | null;
  rainRadarWarning: boolean;
  forcedErsNeutral: boolean;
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
    playerState,
    pendingPitCompound,
    pendingPitTimeSec,
    practiceBonus,
    playerSetup,
    isSprint = false,
    forecast,
    rainWarningSent = false,
    warnedTwoCompound,
    wasWetSoFar,
    hadRedFlagSoFar,
    rng,
  } = params;

  const eventsLog: string[] = [];
  let collisionShock = false;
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

  // Flag / Safety Car transitions (1.5)
  if (flag === 'SC' && rng() < 0.48) {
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
    if (incidentRoll < 0.018) {
      newFlag = 'SC';
      eventsLog.push(`Volta ${lap}: SAFETY CAR na pista após toque no setor intermediário!`);
    } else if (incidentRoll < 0.038) {
      newFlag = 'VSC';
      eventsLog.push(`Volta ${lap}: VIRTUAL SAFETY CAR acionado para remoção de detritos.`);
    } else if (incidentRoll < 0.068) {
      newFlag = 'AMARELA';
      eventsLog.push(`Volta ${lap}: Bandeira amarela localizada na curva 4.`);
    } else if (incidentRoll < 0.0705 && lap < totalLaps - 3) {
      newFlag = 'VERMELHA';
      eventsLog.push(`Volta ${lap}: BANDEIRA VERMELHA! Corrida paralisada temporariamente — troca de pneus grátis permitida!`);
    }
  }

  const aiBehavior = getAiDifficultyBehavior(playerState.difficulty);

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
    const effCarRating =
      c.isPlayer && excl && team
        ? Math.min(
            99,
            c.carRating +
              ((excl.aero ?? 0) + (excl.motor ?? 0) + (excl.chassi ?? 0) + (excl.confiabilidade ?? 0) + (excl.pneus ?? 0)) / 5
          )
        : c.carRating;

    // Check DNF mechanical or crash (skipped during Red Flag neutralized lap)
    const mechRisk = Math.max(0.001, (100 - effRel) * 0.00045);
    const paceRisk = c.isPlayer
      ? playerPace === 'ATACAR'
        ? 0.006
        : 0.0015
      : 0.0015 * aiBehavior.errorMult;

    if (lap > 1 && newFlag !== 'VERMELHA' && rng() < mechRisk) {
      c.dnf = true;
      c.dnfLap = lap;
      c.dnfReason = 'Falha na Unidade de Potência';
      eventsLog.push(`Volta ${lap}: ${c.surname} abandona com fumaça saindo do motor!`);
      if (c.isPlayer) collisionShock = true;
      return c;
    }

    if (lap > 1 && newFlag === 'VERDE' && rng() < paceRisk * (1 - c.consistency / 140)) {
      if (rng() < 0.38) {
        c.dnf = true;
        c.dnfLap = lap;
        c.dnfReason = 'Colisão na barreira de pneus';
        eventsLog.push(`Volta ${lap}: BATIDA! ${c.surname} perde a traseira e vai para o muro!`);
        if (c.isPlayer) collisionShock = true;
        return c;
      } else {
        c.totalTimeSec += 3.4;
        eventsLog.push(`Volta ${lap}: ${c.surname} escapa da pista na freada e perde 3.4s!`);
        if (c.isPlayer) collisionShock = true;
      }
    }

    const isKart = playerState.tier === 'KART';
    const pitLaneGreen = isKart ? 6 : 11;
    const pitLaneNeutralized = isKart ? 4 : 7;
    const stratRating = team?.staff[1]?.rating ?? 75;
    const stratPitBonus = Math.max(0, (stratRating - 70) * 0.03);
    let traitPitBonus = 0;
    if (c.isPlayer && playerState.player.traits.includes('Cérebro de Box')) traitPitBonus += 1.2;
    if (c.isPlayer && playerState.player.traits.includes('Cirúrgico no Tráfego')) traitPitBonus += 0.8;
    const rawPitLaneLoss = newFlag === 'SC' || newFlag === 'VSC' ? pitLaneNeutralized : pitLaneGreen;
    const pitLaneLoss = Math.max(1.5, rawPitLaneLoss - stratPitBonus - traitPitBonus);
    const isDryWeather = newWeather === 'SECO' || newWeather === 'SECANDO';

    // AI Pit strategy (planned 40%-65% window for two-compound rule + reactive tyre/weather/SC checks)
    let pitTimeAdded = 0;
    if (!c.isPlayer && newFlag !== 'VERMELHA' && lap < totalLaps - 1) {
      const wrongTires =
        (newWeather === 'CHUVA_FORTE' && c.compound !== 'CHUVA') ||
        (newWeather === 'GAROA' && c.compound !== 'INTER' && c.compound !== 'CHUVA') ||
        (isDryWeather && (c.compound === 'INTER' || c.compound === 'CHUVA'));

      const dryUsed = new Set<TireCompound>(
        c.compoundsUsed!.filter((cmp) => cmp === 'MACIO' || cmp === 'MEDIO' || cmp === 'DURO')
      );
      const needsTwoCompound = !isKart && !isSprint && isDryWeather && dryUsed.size < 2;
      const plannedFrac = 0.4 + ((c.number * 7 + index * 3) % 26) / 100; // 0.40 .. 0.65
      const plannedWindowHit = needsTwoCompound && lap >= Math.round(totalLaps * plannedFrac) && c.pitStops === 0;
      const scPit = !isSprint && newFlag === 'SC' && c.tyreHealth < 65 && c.pitStops === 0;
      const gapToPlayerPrePit = playerPrev
        ? playerPrev.totalTimeSec - (playerPittedLastLap ? pitLaneGreen + 2.4 : 0) - c.totalTimeSec
        : 999;
      const reactToUndercut =
        !isSprint &&
        !isKart &&
        isDryWeather &&
        playerUndercutWindow &&
        lap >= 3 &&
        lap < totalLaps - 2 &&
        c.pitStops === 0 &&
        shouldAiReactToUndercut({
          difficulty: playerState.difficulty,
          strategistRating: stratRating,
          tyreHealth: c.tyreHealth,
          gapToPlayerPrePitSec: gapToPlayerPrePit,
          rngValue: rng(),
        });

      if (wrongTires || c.tyreHealth < 38 || scPit || plannedWindowHit || reactToUndercut) {
        const remaining = totalLaps - lap;
        let nextComp: TireCompound;
        if (newWeather === 'CHUVA_FORTE') {
          nextComp = 'CHUVA';
        } else if (newWeather === 'GAROA') {
          nextComp = 'INTER';
        } else if (!isKart) {
          const unusedDry = (['MACIO', 'MEDIO', 'DURO'] as TireCompound[]).filter((cmp) => !dryUsed.has(cmp));
          const pool = unusedDry.length > 0 ? unusedDry : (['MACIO', 'MEDIO', 'DURO'] as TireCompound[]);
          if (remaining <= 9 && pool.includes('MACIO')) nextComp = 'MACIO';
          else if (remaining <= 16 && pool.includes('MEDIO')) nextComp = 'MEDIO';
          else if (pool.includes('DURO')) nextComp = 'DURO';
          else nextComp = pool[0];
        } else {
          nextComp = remaining <= 6 ? 'MACIO' : remaining <= 12 ? 'MEDIO' : 'DURO';
        }

        c.compound = nextComp;
        if (!c.compoundsUsed!.includes(nextComp)) c.compoundsUsed!.push(nextComp);
        c.tyreHealth = 100;
        c.pitStops += 1;
        c.inPit = true;
        const aiStopExec = 2.2 + rng() * 0.9;
        pitTimeAdded = pitLaneLoss + aiStopExec;
        if (reactToUndercut && !wrongTires && !scPit && c.tyreHealth >= 38 && playerPrev) {
          eventsLog.push(
            `Volta ${lap}: ${c.surname} reage ao undercut de ${playerPrev.surname} e entra nos boxes!`
          );
        }
      }
    }

    // Player Pit stop
    if (c.isPlayer && pendingPitCompound) {
      c.compound = pendingPitCompound;
      if (!c.compoundsUsed!.includes(pendingPitCompound)) {
        c.compoundsUsed!.push(pendingPitCompound);
      }
      c.tyreHealth = 100;
      c.pitStops += 1;
      c.inPit = true;
      const teamRel = playerState.player.stats.relacaoEquipe ?? 60;
      const relPitMod = teamRel < 30 ? 0.3 : teamRel > 80 ? -0.2 : 0;
      const stopExec = Math.max(1.8, (pendingPitTimeSec ?? 2.6) + relPitMod);
      pitTimeAdded = pitLaneLoss + stopExec;
      const relNote =
        relPitMod < 0
          ? ' (equipe afinada: -0.2s)'
          : relPitMod > 0
            ? ' (clima tenso nos boxes: +0.3s)'
            : '';
      eventsLog.push(
        `Volta ${lap}: Box box! ${c.surname} coloca pneu ${pendingPitCompound} (parada de ${stopExec.toFixed(2)}s)${relNote}.`
      );
      if (stopExec > 4.2 && rng() < 0.35) {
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

    // Lap time model
    const paceMode: PaceMode = c.isPlayer ? playerPace : c.tyreHealth < 35 ? 'POUPAR' : 'NORMAL';
    const paceDelta = paceMode === 'ATACAR' ? -0.28 : paceMode === 'POUPAR' ? 0.35 : 0;

    // Lap 1 or post-Red-Flag standing restart reaction (1.3)
    let lap1Delta = 0;
    if (lap === 1 || flag === 'VERMELHA') {
      const startSkill = c.isPlayer ? playerState.player.skills.largada * 10 : c.racecraft;
      const startBonus = c.isPlayer && playerState.player.traits.includes('Especialista em Largadas') ? 14 : 0;
      lap1Delta = (75 - (startSkill + startBonus)) * 0.045 + (rng() - 0.5) * 0.9;
    }

    const driverBonus = (c.rating - 75) * 0.042;
    const carBonus = (effCarRating - 75) * 0.068;
    const compOffset = getCompoundPaceOffset(c.compound, newWeather);

    // Track specialization by R&D branches (2.5)
    let trackSpecBonus = 0;
    const baseCarRating = team?.carRating ?? effCarRating;
    if (circuit.trackType === 'Downforce') trackSpecBonus = (effAero - baseCarRating) * 0.025;
    else if (circuit.trackType === 'Alta Velocidade') trackSpecBonus = (effMotor - baseCarRating) * 0.025;
    else if (circuit.trackType === 'Rua') trackSpecBonus = ((effAero + effChassi) / 2 - baseCarRating) * 0.025;
    else trackSpecBonus = (effChassi - baseCarRating) * 0.025;

    // Real tyre cliff penalty (strictly continuous & monotonically non-decreasing)
    const wearPenalty = getTyreWearPenalty(c.tyreHealth);

    const isRhythmMachine = c.isPlayer && playerState.player.traits.includes('Máquina de Ritmo');
    const fuelEffect = (c.fuelKg - 50) * 0.012 * (isRhythmMachine ? 0.5 : 1);
    const wetAdvantage =
      newWeather !== 'SECO'
        ? (c.wetSkill - 75) * 0.035 + (c.isPlayer && playerState.player.traits.includes('Rei da Chuva') ? 0.45 : 0)
        : 0;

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

    // ERS mode per car (empty battery forces NEUTRO)
    const gapAheadPrev = index > 0 ? Math.abs(c.totalTimeSec - prevOrder[index - 1].totalTimeSec) : 99;
    const gapBehindPrev = index < prevOrder.length - 1 ? Math.abs(prevOrder[index + 1].totalTimeSec - c.totalTimeSec) : 99;
    let activeErs: ErsMode = 'NEUTRO';
    if (c.isPlayer) {
      const requested: ErsMode = playerErsMode ?? 'NEUTRO';
      if (requested === 'ATACAR' && c.ersPercent <= 0) {
        activeErs = 'NEUTRO';
        forcedErsNeutral = true;
      } else {
        activeErs = requested;
      }
    } else {
      if (c.ersPercent <= 0) activeErs = 'NEUTRO';
      else if (newFlag === 'SC' || newFlag === 'VSC') activeErs = 'COLHER';
      else if (lap >= totalLaps - 3 && c.ersPercent >= 12) activeErs = 'ATACAR';
      else if ((gapAheadPrev < 1.2 || gapBehindPrev < 1.0) && c.ersPercent >= 20) activeErs = 'ATACAR';
      else if (c.ersPercent < 30) activeErs = 'COLHER';
      else activeErs = 'NEUTRO';
    }
    const ersPaceDelta = activeErs === 'ATACAR' ? -0.22 : activeErs === 'COLHER' ? 0.15 : 0;

    // Car Setup modifier (only active when playerSetup is passed so legacy sims remain identical)
    let setupPaceMod = 0;
    let setupWearMult = 1.0;
    if (playerSetup) {
      if (c.isPlayer) {
        const sp = getSetupPerformance(playerSetup, circuit);
        setupPaceMod = sp.paceDeltaSec;
        setupWearMult = sp.wearMult;
      } else {
        const aiErr = Math.max(2, (98 - c.carRating) * 0.7);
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
      : 0;

    // Dirty air, active defense vs rivals/title contenders & DRS check scaled by circuit overtakeDifficulty
    const overtakeScale = Math.max(0.2, 1.15 - circuit.overtakeDifficulty);
    let dirtyAirPenalty = 0;
    let defensePenalty = 0;
    if (index > 0 && newFlag === 'VERDE') {
      const ahead = prevOrder[index - 1];
      const gapAhead = c.totalTimeSec - ahead.totalTimeSec;
      if (!ahead.dnf && gapAhead >= 0 && gapAhead < 1.1) {
        const proximity = Math.max(0.35, 1 - gapAhead / 1.1);
        const rawDirtyAir = (0.09 + circuit.overtakeDifficulty * 0.3) * (c.isPlayer ? 1 : 0.9 + proximity * 0.35);
        const surgicalCut = c.isPlayer && playerState.player.traits.includes('Cirúrgico no Tráfego') ? 0.5 : 1;
        dirtyAirPenalty = rawDirtyAir * surgicalCut;

        // AI defends harder against its rival or against the player during a championship battle
        if (!ahead.isPlayer && gapAhead < 0.85) {
          const isRivalPair =
            playerState.rival &&
            ((c.isPlayer && ahead.driverId === playerState.rival.driverId) ||
              (ahead.driverId === playerState.rival.driverId && isPlayerInTitleFight));
          const isTitleDefense = c.isPlayer && isPlayerInTitleFight && ahead.position <= 5;
          if (isRivalPair || isTitleDefense) {
            defensePenalty = (0.12 + circuit.overtakeDifficulty * 0.22) * aiBehavior.defenseMult;
          }
        }
      }
      if (lap >= 3 && newWeather === 'SECO' && !ahead.dnf && gapAhead < 1.05) {
        c.drsActive = true;
      }
    }
    const drsBonus = c.drsActive ? -0.35 * overtakeScale : 0;

    const regPaceMod = playerState.activeRegulation ? playerState.activeRegulation.paceDeltaSec : 0;
    const lapNoise = (rng() - 0.5) * (isRhythmMachine ? 0.225 : 0.45);
    let lapTime =
      circuit.baseLapSec -
      driverBonus -
      carBonus -
      trackSpecBonus +
      compOffset +
      wearPenalty +
      fuelEffect -
      wetAdvantage +
      paceDelta +
      ersPaceDelta +
      setupPaceMod +
      drsBonus +
      dirtyAirPenalty +
      defensePenalty -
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
    } else {
      c.totalTimeSec += lapTime + pitTimeAdded;
    }

    c.lastLapSec = Number(lapTime.toFixed(3));
    if (pitTimeAdded === 0 && newFlag === 'VERDE' && lapTime < c.bestLapSec) {
      c.bestLapSec = c.lastLapSec;
    }

    // Tyre & fuel & ERS decay (1.3 zero wear on Red Flag, 2.5 pneus upgrade effect)
    const tierDefaultPneu =
      playerState.tier === 'F1'
        ? Math.min(10, Math.max(6, Math.round(c.rating / 10)))
        : playerState.tier === 'KART'
          ? 3
          : playerState.tier === 'F4'
            ? 4
            : playerState.tier === 'F3'
              ? 5
              : 6;
    const pneuSkill = c.isPlayer ? playerState.player.skills.pneus : tierDefaultPneu;
    const pneusUpgradeMult = Math.max(0.82, Math.min(1.08, 1 - (effPneus - baseCarRating) * 0.006));
    let wear =
      newFlag === 'VERMELHA'
        ? 0
        : getCompoundWearPerLap(c.compound, circuit, paceMode, pneuSkill, pneusUpgradeMult);
    if (c.isPlayer && playerState.player.traits.includes('Mestre dos Pneus')) wear *= 0.85;
    if (c.isPlayer && practiceBonus?.tyre) wear *= Math.max(0.7, 1 - practiceBonus.tyre);
    if (playerSetup) wear *= setupWearMult;
    if (playerState.activeRegulation) wear *= playerState.activeRegulation.wearMult;
    if (newFlag === 'SC' || newFlag === 'VSC') wear *= 0.35;
    c.tyreHealth = Math.max(0, Number((c.tyreHealth - wear).toFixed(1)));
    if (newFlag !== 'VERMELHA') {
      c.fuelKg = Math.max(2, Number((c.fuelKg - 100 / Math.max(8, totalLaps + 1)).toFixed(1)));
    }
    c.ersPercent =
      activeErs === 'ATACAR'
        ? Math.max(0, c.ersPercent - 12)
        : activeErs === 'COLHER'
          ? Math.min(100, c.ersPercent + 8)
          : c.ersPercent;

    // Smoothly rising puncture risk below 25% tyre health
    if (newFlag !== 'VERMELHA' && c.tyreHealth < 25) {
      const punctureChance = (25 - c.tyreHealth) * 0.0022;
      if (rng() < punctureChance) {
        c.dnf = true;
        c.dnfLap = lap;
        c.dnfReason = 'Furo de pneu por desgaste extremo';
        eventsLog.push(
          `Volta ${lap}: FURO DE PNEU! ${c.surname} ficou tempo demais com borracha abaixo de 25% e abandonou!`
        );
        if (c.isPlayer) collisionShock = true;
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

  // Generate interactive Duel or Team Radio on select laps (1.7 duel freq scaled by overtakeDifficulty)
  let duel: OvertakeDuel | null = null;
  let radio: RadioPrompt | null = null;
  const duelScale = Math.max(0.2, 1.15 - circuit.overtakeDifficulty);

  const playerCar = sorted.find((c) => c.isPlayer);
  if (playerCar && !playerCar.dnf && newFlag === 'VERDE' && lap >= 2 && lap < totalLaps) {
    const pIdx = sorted.findIndex((c) => c.isPlayer);
    const warRivalId = playerState.rival?.arcResolution === 'guerra' ? playerState.rival.driverId : null;
    const isWarAhead = pIdx > 0 && sorted[pIdx - 1].driverId === warRivalId;
    const isWarBehind = pIdx < sorted.length - 1 && sorted[pIdx + 1].driverId === warRivalId;
    const atkChance = (isWarAhead ? 0.38 : 0.26) * duelScale;
    const defChance = (isWarBehind ? 0.28 : 0.16) * duelScale;

    if (pIdx > 0 && rng() < atkChance) {
      const target = sorted[pIdx - 1];
      if (!target.dnf && Math.abs(playerCar.totalTimeSec - target.totalTimeSec) < (isWarAhead ? 2.8 : 2.2)) {
        duel = {
          id: `duel_${lap}`,
          type: 'ATACAR',
          opponentId: target.driverId,
          opponentName: target.name,
          opponentTeamColor: target.teamColor,
          lap,
          description: isWarAhead
            ? `GUERRA NA PISTA! Você mergulha no vácuo de ${target.surname} (P${target.position}) — ninguém vai aliviar!`
            : `Você colou na traseira de ${target.surname} (P${target.position}) na zona de freada!`,
        };
      }
    } else if (pIdx < sorted.length - 1 && rng() < defChance) {
      const chaser = sorted[pIdx + 1];
      if (!chaser.dnf && Math.abs(chaser.totalTimeSec - playerCar.totalTimeSec) < (isWarBehind ? 2.2 : 1.5)) {
        duel = {
          id: `duel_${lap}`,
          type: 'DEFENDER',
          opponentId: chaser.driverId,
          opponentName: chaser.name,
          opponentTeamColor: chaser.teamColor,
          lap,
          description: isWarBehind
            ? `GUERRA NA PISTA! ${chaser.surname} vem agressivo por fora sem espaço para erro!`
            : `${chaser.surname} abriu a asa móvel e vem mergulhando por fora!`,
        };
      }
    }

    // Warn player if ~25% laps remain and only 1 dry compound used on dry F4-F1 race
    const playerDryCount = new Set(
      (playerCar.compoundsUsed ?? [playerCar.compound]).filter(
        (cmp) => cmp === 'MACIO' || cmp === 'MEDIO' || cmp === 'DURO'
      )
    ).size;
    const isDryRun = !wasWetSoFar && (newWeather === 'SECO' || newWeather === 'SECANDO');
    const needsCompoundWarning =
      !duel &&
      !isSprint &&
      !warnedTwoCompound &&
      playerState.tier !== 'KART' &&
      !hadRedFlagSoFar &&
      isDryRun &&
      playerDryCount < 2 &&
      lap >= Math.round(totalLaps * 0.72);

    if (needsCompoundWarning) {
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
    } else if (!duel && rng() < 0.22) {
      const eng = getPlayerTeam(playerState).staff[0]?.name ?? 'Engenheiro';
      if (playerCar.tyreHealth < 45 && playerCar.pitStops === 0) {
        radio = {
          id: `radio_${lap}`,
          sender: `${eng} (Rádio)`,
          message: `"Box box nesta volta? Desgaste em ${Math.round(playerCar.tyreHealth)}%, janela de undercut aberta!"`,
          options: [
            { id: 'box', label: 'Confirmado, entrando no box agora!', effectDesc: 'Prepara parada nos boxes', action: 'BOX_NOW', moralDelta: 1, trustDelta: 3, teamRelDelta: 2 },
            { id: 'stay', label: 'Negativo, pneus ainda rendem!', effectDesc: 'Fica na pista por ritmo', action: 'STAY_OUT', moralDelta: 2, trustDelta: 1, teamRelDelta: 0 },
          ],
        };
      } else if (pIdx > 0 && sorted[pIdx - 1].teamId === playerCar.teamId && playerState.player.role === 'Segundo Piloto') {
        radio = {
          id: `radio_${lap}`,
          sender: `${eng} (Rádio)`,
          message: `"Mantenha a posição atrás do seu companheiro, não ataque na curva 1."`,
          options: [
            { id: 'hold', label: 'Entendido, vou proteger a dupla.', effectDesc: '+Relação Equipe, -Moral', action: 'HOLD_POS', moralDelta: -3, trustDelta: 4, teamRelDelta: 7 },
            { id: 'attack', label: 'Estou mais rápido, vou disputar!', effectDesc: '+Moral, -Relação Equipe', action: 'PUSH_HARD', moralDelta: 5, trustDelta: -4, teamRelDelta: -7 },
          ],
        };
      } else {
        radio = {
          id: `radio_${lap}`,
          sender: `${eng} (Rádio)`,
          message: `"Ritmo sólido! Quer liberar modo de ataque ou poupar energia?"`,
          options: [
            { id: 'push', label: 'Liberar potência máxima agora!', effectDesc: 'Modo Atacar + Confiança', action: 'PUSH_HARD', moralDelta: 3, trustDelta: 2, teamRelDelta: 1 },
            { id: 'save', label: 'Vamos poupar para o fim do stint.', effectDesc: 'Modo Poupar + Eng.', action: 'SAVE_MODE', moralDelta: 0, trustDelta: 4, teamRelDelta: 2 },
          ],
        };
      }
    }
  }

  // Non-blocking Engineer Radio with personality (54 contextual lines scaled by relacaoEquipe & championship)
  if (playerCar) {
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
    } else if (newFlag !== flag && (newFlag === 'SC' || newFlag === 'VSC')) {
      radioSituation = 'safety_car';
    } else if (!playerCar.dnf) {
      const pIdxNow = sorted.findIndex((c) => c.isPlayer);
      const chaser = pIdxNow < sorted.length - 1 ? sorted[pIdxNow + 1] : null;
      if (playerCar.tyreHealth < 38 && rng() < 0.38) {
        radioSituation = 'pneu_degradando';
      } else if (playerCar.tyreHealth < 52 && playerCar.pitStops === 0 && rng() < 0.28) {
        radioSituation = 'janela_pit';
      } else if (chaser && !chaser.dnf && Math.abs(chaser.totalTimeSec - playerCar.totalTimeSec) < 1.2 && rng() < 0.3) {
        radioSituation = 'defendendo';
      }
    }

    if (radioSituation) {
      const { line } = pickEngineerRadioLine(radioSituation, teamRel, champCtx, rng);
      eventsLog.push(`📻 ${engName}: "${line}"`);
    }
  }

  return {
    cars: sorted,
    eventsLog,
    newWeather,
    newFlag,
    collisionShock,
    duel,
    radio,
    rainRadarWarning,
    forcedErsNeutral,
  };
}

export function simulateSprintQuick(params: {
  state: CareerState;
  circuit: CircuitData;
  grid: QualiEntry[];
  weather: WeatherCondition;
  playerSetup?: CarSetup;
  playerCompound?: TireCompound;
  practiceBonus?: { pace: number; quali: number; tyre: number };
  seed: number;
}): { sprintOrder: RaceCarState[]; sprintLaps: number } {
  const { state, circuit, grid, weather, playerSetup, playerCompound, practiceBonus, seed } = params;
  const sprintLaps = getSprintLaps(circuit, state.tier);
  const playerTeam = getPlayerTeam(state);
  const rng = mulberry32(seed + 7331);
  let cars = createInitialRaceGrid(state, grid, weather, playerCompound ?? (weather === 'CHUVA_FORTE' ? 'CHUVA' : weather === 'GAROA' ? 'INTER' : 'MACIO'));
  let curWeather: WeatherCondition = weather;
  let curFlag: FlagState = 'VERDE';

  for (let l = 1; l <= sprintLaps; l++) {
    const res = simulateSingleLap({
      cars,
      lap: l,
      totalLaps: sprintLaps,
      circuit,
      weather: curWeather,
      flag: curFlag,
      playerPace: 'NORMAL',
      playerErsMode: l >= sprintLaps - 2 ? 'ATACAR' : 'NEUTRO',
      playerTeam,
      playerState: state,
      pendingPitCompound: null,
      pendingPitTimeSec: null,
      practiceBonus,
      playerSetup,
      isSprint: true,
      rng,
    });
    cars = res.cars;
    curWeather = res.newWeather;
    curFlag = res.newFlag;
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
  meta?: { wasWet?: boolean; hadRedFlag?: boolean; minTyreHealth?: number; isSprint?: boolean }
): { result: RaceWeekendResult; finalOrder: RaceCarState[]; penaltyLogs: string[] } {
  const penaltyLogs: string[] = [];
  const checkTwoCompounds = !meta?.isSprint && state.tier !== 'KART' && !meta?.wasWet && !meta?.hadRedFlag;

  // Apply two-compound rule (+20s) and existing penalties to active cars, then sort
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
  const pitError =
    playerCar.penaltySec > 0 ||
    penaltyLogs.some((l) => l.includes(playerCar.surname));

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
