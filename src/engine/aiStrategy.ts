import {
  CircuitData,
  Difficulty,
  FlagState,
  TeamData,
  TireCompound,
  WeatherCondition,
  WeatherForecast,
} from '../types/game';
import { getAiPlannedPitFrac, pickAiDryCompound } from './driverAI';

export type TeamStrategyStyle = 'conservadora' | 'equilibrada' | 'agressiva';

export type AiStrategyCallReason =
  | 'wrong_tyres'
  | 'early_wet_gamble'
  | 'early_slick_gamble'
  | 'sc_stop'
  | 'vsc_stop'
  | 'undercut_player'
  | 'undercut_ai'
  | 'cover_rival'
  | 'traffic_escape'
  | 'adaptive_two_stop'
  | 'tyre_cliff'
  | 'planned_window'
  | 'hold_track_position'
  | 'hold_for_overcut'
  | 'hold_avoid_double_stack'
  | 'missed_sc_window'
  | 'stayed_out_too_long';

export type AiStrategyBlunderType =
  | 'wrong_compound'
  | 'slow_stop'
  | 'double_stack'
  | 'missed_sc_window'
  | 'stayed_out_too_long'
  | 'premature_slick';

export interface TeamStrategyProfile {
  style: TeamStrategyStyle;
  label: string;
  /** Propensity to pull an early undercut (0.5..1.5) */
  undercutBias: number;
  /** Propensity to extend stint for an overcut (0.5..1.5) */
  overcutBias: number;
  /** Propensity to gamble early on wet/drying crossovers (0.4..1.6) */
  wetGambleRisk: number;
  /** How eagerly the pitwall reacts to SC/VSC windows (0.6..1.35) */
  scVscReaction: number;
  /** Appetite for converting a 1-stop into an attacking 2-stop (0.4..1.6) */
  twoStopAppetite: number;
  /** Multiplier on realistic strategy error probability (0.6..1.45) */
  blunderChanceMult: number;
  /** Probability ceiling for accepting a double-stack instead of holding 1 lap */
  doubleStackTolerance: number;
}

const F1_TEAM_STYLE_MAP: Record<string, TeamStrategyStyle> = {
  f1_redbull: 'agressiva',
  f1_mclaren: 'agressiva',
  f1_vcarb: 'agressiva',
  f1_alpine: 'agressiva',
  f1_haas: 'agressiva',
  f1_ferrari: 'equilibrada',
  f1_aston: 'equilibrada',
  f1_williams: 'equilibrada',
  f1_mercedes: 'conservadora',
  f1_sauber: 'conservadora',
};

const STYLE_PROFILES: Record<TeamStrategyStyle, Omit<TeamStrategyProfile, 'style'>> = {
  conservadora: {
    label: 'Conservadora',
    undercutBias: 0.68,
    overcutBias: 1.38,
    wetGambleRisk: 0.55,
    scVscReaction: 0.85,
    twoStopAppetite: 0.58,
    blunderChanceMult: 0.72,
    doubleStackTolerance: 0.14,
  },
  equilibrada: {
    label: 'Equilibrada',
    undercutBias: 1.0,
    overcutBias: 1.0,
    wetGambleRisk: 0.95,
    scVscReaction: 1.0,
    twoStopAppetite: 1.0,
    blunderChanceMult: 1.0,
    doubleStackTolerance: 0.28,
  },
  agressiva: {
    label: 'Agressiva',
    undercutBias: 1.42,
    overcutBias: 0.65,
    wetGambleRisk: 1.45,
    scVscReaction: 1.24,
    twoStopAppetite: 1.45,
    blunderChanceMult: 1.28,
    doubleStackTolerance: 0.48,
  },
};

function hashTeamId(id: string): number {
  let h = 2166136261;
  for (let i = 0; i < id.length; i++) {
    h ^= id.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return Math.abs(h);
}

/**
 * Resolves a team's pitwall strategy personality deterministically.
 */
export function getTeamStrategyProfile(team?: TeamData): TeamStrategyProfile {
  if (!team) {
    return { style: 'equilibrada', ...STYLE_PROFILES.equilibrada };
  }

  let style: TeamStrategyStyle | undefined = F1_TEAM_STYLE_MAP[team.id];
  if (!style) {
    const stratTrait = (team.staff[1]?.trait ?? '').toLowerCase();
    if (
      stratTrait.includes('ousadia') ||
      stratTrait.includes('aposta') ||
      stratTrait.includes('arriscar') ||
      stratTrait.includes('undercut') ||
      stratTrait.includes('timing')
    ) {
      style = 'agressiva';
    } else if (
      stratTrait.includes('gestão') ||
      stratTrait.includes('veterano') ||
      stratTrait.includes('conserv') ||
      stratTrait.includes('defesa') ||
      stratTrait.includes('solida') ||
      stratTrait.includes('sólida')
    ) {
      style = 'conservadora';
    } else {
      const mod = hashTeamId(team.id) % 3;
      style = mod === 0 ? 'agressiva' : mod === 1 ? 'equilibrada' : 'conservadora';
    }
  }

  const base = STYLE_PROFILES[style];
  const stratRating = team.staff[1]?.rating ?? 75;
  const ratingErrorAdj = Math.max(0.55, Math.min(1.45, 1.18 - (stratRating - 70) * 0.016));

  // Signature team nuances (keeps Ferrari slightly bolder on undercuts, Red Bull sharper on SC/errors)
  const blunderAdj =
    team.id === 'f1_redbull'
      ? 0.62
      : team.id === 'f1_mclaren'
        ? 0.85
        : team.id === 'f1_ferrari'
          ? 1.25
          : team.id === 'f1_alpine'
            ? 1.22
            : team.id === 'f1_haas'
              ? 1.15
              : 1.0;

  return {
    style,
    label: base.label,
    undercutBias: team.id === 'f1_ferrari' ? 1.18 : base.undercutBias,
    overcutBias: base.overcutBias,
    wetGambleRisk: team.id === 'f1_mclaren' ? 1.25 : base.wetGambleRisk,
    scVscReaction: team.id === 'f1_redbull' ? 1.32 : base.scVscReaction,
    twoStopAppetite: base.twoStopAppetite,
    blunderChanceMult: Number((base.blunderChanceMult * ratingErrorAdj * blunderAdj).toFixed(3)),
    doubleStackTolerance: base.doubleStackTolerance,
  };
}

export interface CompactOrderCar {
  driverId: string;
  surname: string;
  teamId: string;
  position: number;
  totalTimeSec: number;
  tyreHealth: number;
  compound: TireCompound;
  pitStops: number;
  inPit: boolean;
  dnf: boolean;
  isPlayer: boolean;
}

/**
 * Projects how many active cars will be within dirty-air/traffic range after a pit stop.
 */
export function projectPitExitTrafficCount(
  car: CompactOrderCar,
  pitLossSec: number,
  prevOrder: CompactOrderCar[]
): number {
  const rejoinTime = car.totalTimeSec + pitLossSec + 2.6;
  let nearby = 0;
  for (const other of prevOrder) {
    if (other.dnf || other.driverId === car.driverId || other.inPit) continue;
    const diff = rejoinTime - other.totalTimeSec;
    // Behind another car by up to 2.1s or marginally ahead within 0.8s
    if (diff >= -0.8 && diff <= 2.1) {
      nearby += 1;
    }
  }
  return nearby;
}

export interface EvaluateAiPitParams {
  car: CompactOrderCar & {
    number: number;
    compoundsUsed: TireCompound[];
    trafficPenaltySec: number;
    dirtyAirSec: number;
    carDamagePct: number;
    damageArea?: string;
    wetSkill: number;
  };
  index: number;
  team?: TeamData;
  circuit: CircuitData;
  lap: number;
  totalLaps: number;
  weather: WeatherCondition;
  newWeather: WeatherCondition;
  newFlag: FlagState;
  forecast?: WeatherForecast;
  isSprint: boolean;
  hasTwoCompoundRule: boolean;
  hasSafetyCar: boolean;
  difficulty: Difficulty;
  pitLaneLoss: number;
  pitLaneGreen: number;
  aiAgg: number;
  aiExp: number;
  aiTyreMgmt: number;
  prevOrder: CompactOrderCar[];
  playerPrev?: CompactOrderCar;
  playerPittedLastLap: boolean;
  playerUndercutWindow: boolean;
  teammatePittingThisLap: boolean;
  rng: () => number;
}

export interface AiPitDecision {
  shouldPit: boolean;
  nextCompound?: TireCompound;
  reason: AiStrategyCallReason;
  blunder?: AiStrategyBlunderType;
  extraPitDelaySec: number;
  logMessage?: string;
  strategyStyle: TeamStrategyStyle;
  shortCallLabel: string;
}

function getDifficultyUndercutMult(difficulty: Difficulty): number {
  if (difficulty === 'Lenda') return 1.12;
  if (difficulty === 'Piloto') return 0.86;
  return 0.52;
}

export function evaluateAiPitDecision(params: EvaluateAiPitParams): AiPitDecision {
  const {
    car,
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
    hasTwoCompoundRule,
    hasSafetyCar,
    difficulty,
    pitLaneLoss,
    pitLaneGreen,
    aiAgg,
    aiExp,
    aiTyreMgmt,
    prevOrder,
    playerPrev,
    playerPittedLastLap,
    playerUndercutWindow,
    teammatePittingThisLap,
    rng,
  } = params;

  const profile = getTeamStrategyProfile(team);
  const stratRating = team?.staff[1]?.rating ?? 75;
  const mechRating = team?.staff[2]?.rating ?? 75;
  const remaining = totalLaps - lap;
  const isDryWeather = newWeather === 'SECO' || newWeather === 'SECANDO';
  const dryUsed = new Set<TireCompound>(
    car.compoundsUsed.filter((cmp) => cmp === 'MACIO' || cmp === 'MEDIO' || cmp === 'DURO')
  );
  const needsTwoCompound = hasTwoCompoundRule && !isSprint && isDryWeather && dryUsed.size < 2;
  const isOnSlicks = car.compound === 'MACIO' || car.compound === 'MEDIO' || car.compound === 'DURO';
  const isOnWets = !isOnSlicks;

  // 1) Wrong tyres & weather crossover anticipation
  const wrongTiresRaw =
    (newWeather === 'CHUVA_FORTE' && car.compound !== 'CHUVA') ||
    (newWeather === 'GAROA' && car.compound !== 'INTER' && car.compound !== 'CHUVA') ||
    (isDryWeather && isOnWets);

  let weatherBlunder: AiStrategyBlunderType | undefined;
  let crossoverHesitation = false;
  if (wrongTiresRaw && (newWeather === 'GAROA' || newWeather === 'SECANDO')) {
    const lowSkillPenalty = aiExp < 64 && car.wetSkill < 80 ? 0.24 : 0.05;
    const waitChance = Math.min(
      0.38,
      lowSkillPenalty * profile.blunderChanceMult * (profile.style === 'conservadora' ? 1.15 : 0.9)
    );
    if (rng() < waitChance) {
      crossoverHesitation = true;
      weatherBlunder = 'stayed_out_too_long';
    }
  }
  const wrongTires = wrongTiresRaw && !crossoverHesitation;

  // Incoming rain anticipation (radar 1 lap ahead)
  const lapsToRain =
    forecast && forecast.willActuallyRain && forecast.rainStartLapTrue !== null && weather === 'SECO'
      ? forecast.rainStartLapTrue - lap
      : null;
  const earlyWetChance = Math.min(
    0.72,
    0.16 * profile.wetGambleRisk * (stratRating / 78) + (aiExp >= 84 ? 0.06 : 0)
  );
  const earlyWetGamble =
    !isSprint &&
    isOnSlicks &&
    newWeather === 'SECO' &&
    lapsToRain === 1 &&
    remaining >= 3 &&
    rng() < earlyWetChance;

  // Early slick gamble while track is still drying
  const earlySlickChance = Math.min(
    0.52,
    0.11 * profile.wetGambleRisk * (aiAgg / 76)
  );
  const earlySlickGamble =
    !isSprint &&
    isOnWets &&
    newWeather === 'SECANDO' &&
    remaining >= 4 &&
    !wrongTires &&
    rng() < earlySlickChance;

  // Track position & SC/VSC discounted stops
  const isSC = newFlag === 'SC';
  const isVSC = newFlag === 'VSC';
  const isNeutralized = hasSafetyCar && (isSC || isVSC) && !isSprint;
  const scFreshFloor = isSC
    ? Math.round(74 * Math.min(1.12, profile.scVscReaction))
    : Math.round(66 * Math.min(1.12, profile.scVscReaction));
  const leaderProtectsPos =
    isNeutralized &&
    car.position <= 2 &&
    profile.style === 'conservadora' &&
    car.tyreHealth >= (isSC ? 60 : 54) &&
    remaining <= 18;

  let scVscStop = false;
  let holdTrackPos = leaderProtectsPos;
  let missedScWindow = false;
  if (isNeutralized && car.pitStops < 2 && lap >= 2 && remaining >= 2) {
    const windowOk =
      (car.pitStops === 0 && car.tyreHealth < scFreshFloor) ||
      (car.pitStops === 1 && circuit.tyreWear === 'Alto' && car.tyreHealth < 62 && remaining >= 5);
    if (windowOk && !leaderProtectsPos) {
      const missChance = Math.min(0.24, 0.045 * profile.blunderChanceMult);
      if (rng() < missChance) {
        missedScWindow = true;
      } else {
        const reactProb = isSC
          ? Math.min(0.95, 0.72 * profile.scVscReaction)
          : Math.min(0.88, 0.56 * profile.scVscReaction);
        if (rng() < reactProb) scVscStop = true;
      }
    }
  }

  // Planned base window + overcut extension
  const baseFrac = getAiPlannedPitFrac({
    carNumber: car.number,
    index,
    aggression: aiAgg,
    tyreManagement: aiTyreMgmt,
    experience: aiExp,
    circuit,
  });
  const styleWindowShift =
    profile.style === 'agressiva' ? -0.04 : profile.style === 'conservadora' ? 0.045 : 0;
  const hardToPassExt = circuit.overtakeDifficulty >= 0.65 && car.position <= 8 ? 0.03 * profile.overcutBias : 0;
  const plannedFrac = Math.max(0.32, Math.min(0.72, baseFrac + styleWindowShift + hardToPassExt));
  const plannedWindowLap = Math.max(3, Math.round(totalLaps * plannedFrac));
  let plannedWindowHit =
    needsTwoCompound &&
    !holdTrackPos &&
    !missedScWindow &&
    lap >= plannedWindowLap &&
    car.pitStops === 0;

  // Overcut extension: conservative / tyre-master cars in clean air extend +2..3 laps while tyres hold
  let holdingForOvercut = false;
  if (
    plannedWindowHit &&
    !isNeutralized &&
    !wrongTires &&
    car.trafficPenaltySec < 0.14 &&
    car.tyreHealth > 44 &&
    lap < plannedWindowLap + 3 &&
    profile.overcutBias >= 0.95 &&
    (circuit.overtakeDifficulty >= 0.55 || aiTyreMgmt >= 80 || profile.style === 'conservadora') &&
    rng() < Math.min(0.68, 0.34 * profile.overcutBias)
  ) {
    plannedWindowHit = false;
    holdingForOvercut = true;
  }

  // Tyre cliff safety floor (with occasional delayed-pit blunder on worn rubber)
  const wornThreshold = Math.round(
    33 +
      (aiTyreMgmt - 75) * 0.12 +
      (profile.style === 'agressiva' ? 3 : profile.style === 'conservadora' ? -2 : 0) +
      (aiAgg > 84 ? -2 : 0)
  );
  let tyreCliff = car.tyreHealth < wornThreshold;
  let cliffBlunder: AiStrategyBlunderType | undefined;
  if (tyreCliff && !isSprint && car.tyreHealth > 20 && remaining >= 3 && rng() < Math.min(0.18, 0.032 * profile.blunderChanceMult)) {
    tyreCliff = false;
    cliffBlunder = 'stayed_out_too_long';
  }

  // Undercut vs player
  const diffMult = getDifficultyUndercutMult(difficulty);
  const gapToPlayerPrePit = playerPrev
    ? playerPrev.totalTimeSec - (playerPittedLastLap ? pitLaneGreen + 2.4 : 0) - car.totalTimeSec
    : 999;
  const undercutPlayerChance = Math.min(
    0.94,
    Math.max(0.28, (stratRating - 58) / 42) *
      diffMult *
      profile.undercutBias *
      (1 + (aiAgg - 75) * 0.004 + (aiExp - 70) * 0.004)
  );
  const reactToPlayerUndercut =
    !isSprint &&
    isDryWeather &&
    playerUndercutWindow &&
    lap >= 3 &&
    remaining >= 3 &&
    car.pitStops === 0 &&
    car.tyreHealth < 84 &&
    gapToPlayerPrePit >= -1.6 &&
    gapToPlayerPrePit <= 4.4 &&
    rng() < undercutPlayerChance;

  // Undercut vs an AI car directly ahead
  const carAhead = index > 0 ? prevOrder[index - 1] : undefined;
  const gapAheadSec = carAhead && !carAhead.dnf ? Math.max(0, car.totalTimeSec - carAhead.totalTimeSec) : 99;
  const projectedExitTraffic = projectPitExitTrafficCount(car, pitLaneLoss, prevOrder);
  const aiUndercutChance = Math.min(
    0.58,
    0.16 * profile.undercutBias * (circuit.overtakeDifficulty >= 0.6 ? 1.25 : 0.9) * (stratRating / 80)
  );
  const undercutAi =
    !isSprint &&
    isDryWeather &&
    !isNeutralized &&
    car.pitStops === 0 &&
    lap >= Math.max(4, plannedWindowLap - 5) &&
    lap <= plannedWindowLap + 1 &&
    remaining >= 4 &&
    carAhead !== undefined &&
    !carAhead.dnf &&
    !carAhead.inPit &&
    gapAheadSec <= 2.3 &&
    car.tyreHealth < 74 &&
    projectedExitTraffic <= 1 &&
    rng() < aiUndercutChance;

  // Cover a direct AI rival behind who pitted on the previous lap
  const rivalBehindPitted = prevOrder.find(
    (other) =>
      !other.dnf &&
      other.driverId !== car.driverId &&
      !other.isPlayer &&
      other.inPit &&
      other.position > car.position &&
      other.position <= car.position + 3 &&
      Math.abs(other.totalTimeSec - (car.totalTimeSec + pitLaneGreen + 2.5)) <= 4.2
  );
  const coverRival =
    !isSprint &&
    isDryWeather &&
    !isNeutralized &&
    car.pitStops === 0 &&
    lap >= 4 &&
    remaining >= 3 &&
    Boolean(rivalBehindPitted) &&
    car.tyreHealth < 79 &&
    rng() < Math.min(0.76, 0.38 * profile.undercutBias * (stratRating / 80));

  // Traffic escape into clean air
  const trafficEscape =
    !isSprint &&
    isDryWeather &&
    !isNeutralized &&
    car.pitStops === 0 &&
    lap >= Math.max(4, plannedWindowLap - 4) &&
    remaining >= 5 &&
    car.trafficPenaltySec >= 0.05 &&
    car.tyreHealth < 72 &&
    projectedExitTraffic <= 1 &&
    rng() < Math.min(0.66, 0.34 * profile.undercutBias);

  // Adaptive 2-stop push on high-wear tracks or aggressive stints
  const twoStopChance = Math.min(
    0.72,
    (circuit.tyreWear === 'Alto' ? 0.36 : circuit.tyreWear === 'Médio' ? 0.14 : 0.04) *
      profile.twoStopAppetite
  );
  const adaptiveTwoStop =
    !isSprint &&
    isDryWeather &&
    !isNeutralized &&
    car.pitStops === 1 &&
    remaining >= 7 &&
    car.tyreHealth < (profile.style === 'agressiva' ? 49 : 41) &&
    projectedExitTraffic <= 2 &&
    rng() < twoStopChance;

  // Determine highest-priority trigger
  let reason: AiStrategyCallReason | null = null;
  if (wrongTires) reason = 'wrong_tyres';
  else if (earlyWetGamble) reason = 'early_wet_gamble';
  else if (earlySlickGamble) reason = 'early_slick_gamble';
  else if (scVscStop) reason = isSC ? 'sc_stop' : 'vsc_stop';
  else if (tyreCliff) reason = 'tyre_cliff';
  else if (reactToPlayerUndercut) reason = 'undercut_player';
  else if (coverRival) reason = 'cover_rival';
  else if (undercutAi) reason = 'undercut_ai';
  else if (trafficEscape) reason = 'traffic_escape';
  else if (adaptiveTwoStop) reason = 'adaptive_two_stop';
  else if (plannedWindowHit) reason = 'planned_window';

  // If no pit triggered, emit meaningful non-pit outcome when relevant
  if (!reason) {
    if (crossoverHesitation && weatherBlunder) {
      return {
        shouldPit: false,
        reason: 'stayed_out_too_long',
        blunder: weatherBlunder,
        extraPitDelaySec: 0,
        logMessage: `Volta ${lap}: Erro estratégico! ${car.surname} demora para trocar pneus na transição climática.`,
        strategyStyle: profile.style,
        shortCallLabel: 'Atrasou troca',
      };
    }
    if (missedScWindow) {
      return {
        shouldPit: false,
        reason: 'missed_sc_window',
        blunder: 'missed_sc_window',
        extraPitDelaySec: 0,
        logMessage: `Volta ${lap}: Oportunidade perdida! Box da ${team?.shortName ?? 'equipe'} não chama ${car.surname} sob ${isSC ? 'SC' : 'VSC'}.`,
        strategyStyle: profile.style,
        shortCallLabel: isSC ? 'Perdeu janela SC' : 'Perdeu janela VSC',
      };
    }
    if (cliffBlunder) {
      return {
        shouldPit: false,
        reason: 'stayed_out_too_long',
        blunder: cliffBlunder,
        extraPitDelaySec: 0,
        logMessage: `Volta ${lap}: ${car.surname} arrisca ficar mais uma volta com pneus no limite (${Math.round(car.tyreHealth)}%).`,
        strategyStyle: profile.style,
        shortCallLabel: 'Estendeu demais',
      };
    }
    if (holdTrackPos) {
      return {
        shouldPit: false,
        reason: 'hold_track_position',
        extraPitDelaySec: 0,
        logMessage:
          car.position === 1 && rng() < 0.65
            ? `Volta ${lap}: ${car.surname} (${team?.shortName ?? 'equipe'}) fica na pista para defender a liderança sob ${isSC ? 'SC' : 'VSC'}.`
            : undefined,
        strategyStyle: profile.style,
        shortCallLabel: 'Defendendo P1',
      };
    }
    if (holdingForOvercut) {
      return {
        shouldPit: false,
        reason: 'hold_for_overcut',
        extraPitDelaySec: 0,
        strategyStyle: profile.style,
        shortCallLabel: 'Overcut',
      };
    }
    return {
      shouldPit: false,
      reason: 'planned_window',
      extraPitDelaySec: 0,
      strategyStyle: profile.style,
      shortCallLabel: profile.label,
    };
  }

  // Double-stack handling: if teammate already entered this lap, weigh holding 1 lap vs queueing
  let extraPitDelaySec = 0;
  let blunder: AiStrategyBlunderType | undefined;
  let isDoubleStack = false;
  if (teammatePittingThisLap) {
    const mustPitNow =
      reason === 'wrong_tyres' ||
      reason === 'tyre_cliff' ||
      isSC ||
      (isVSC && car.tyreHealth < 55);
    const acceptDoubleStack = mustPitNow || rng() < profile.doubleStackTolerance;
    if (!acceptDoubleStack) {
      return {
        shouldPit: false,
        reason: 'hold_avoid_double_stack',
        extraPitDelaySec: 0,
        strategyStyle: profile.style,
        shortCallLabel: 'Evitou fila box',
      };
    }
    isDoubleStack = true;
    extraPitDelaySec += 2.0 + rng() * 1.4;
    if (reason !== 'wrong_tyres') {
      blunder = 'double_stack';
    }
  }

  // Choose compound (with occasional realistic wrong-compound strategic error)
  let nextCompound: TireCompound;
  if (reason === 'early_wet_gamble') {
    nextCompound = 'INTER';
  } else if (newWeather === 'CHUVA_FORTE') {
    nextCompound = 'CHUVA';
  } else if (newWeather === 'GAROA') {
    nextCompound = 'INTER';
  } else {
    const unusedDry = (['MACIO', 'MEDIO', 'DURO'] as TireCompound[]).filter((cmp) => !dryUsed.has(cmp));
    const pool = unusedDry.length > 0 ? unusedDry : (['MACIO', 'MEDIO', 'DURO'] as TireCompound[]);
    nextCompound = pickAiDryCompound({
      remainingLaps: remaining,
      pool,
      tyreManagement: aiTyreMgmt,
      aggression: aiAgg,
    });

    // Realistic wrong-compound blunder (e.g., hard tyre with short sprint left, or soft too early)
    const wrongCompChance = Math.min(0.11, 0.018 * profile.blunderChanceMult);
    if (pool.length >= 2 && rng() < wrongCompChance) {
      if (remaining <= 9 && pool.includes('DURO') && nextCompound !== 'DURO') {
        nextCompound = 'DURO';
        blunder = blunder ?? 'wrong_compound';
      } else if (remaining >= 18 && pool.includes('MACIO') && nextCompound !== 'MACIO') {
        nextCompound = 'MACIO';
        blunder = blunder ?? 'wrong_compound';
      }
    }
  }

  // Premature slick gamble tracking
  if (reason === 'early_slick_gamble' && rng() < 0.48) {
    blunder = blunder ?? 'premature_slick';
  }

  // Slow pit stop error (wheelgun / unsafe delay), scaled inversely by mechanic rating
  const slowStopChance = Math.min(
    0.13,
    Math.max(0.015, (0.042 - (mechRating - 75) * 0.0012) * (teammatePittingThisLap ? 1.45 : 1.0))
  );
  if (rng() < slowStopChance) {
    const delay = 1.8 + rng() * 2.2;
    extraPitDelaySec += delay;
    if (!blunder) blunder = 'slow_stop';
  }

  // High-signal Portuguese ticker logs
  let logMessage: string | undefined;
  let shortCallLabel = 'Box';
  const teamName = team?.shortName ?? 'equipe';

  if (isDoubleStack && blunder === 'double_stack') {
    shortCallLabel = 'Double-stack';
    logMessage = `Volta ${lap}: Double-stack da ${teamName}! ${car.surname} espera o companheiro nos boxes (+${extraPitDelaySec.toFixed(1)}s) e sai de ${nextCompound}.`;
  } else if (isDoubleStack && reason === 'wrong_tyres') {
    shortCallLabel = `Fila box (${nextCompound})`;
    logMessage = `Volta ${lap}: Troca dupla na chuva! ${car.surname} aguarda na fila da ${teamName} (+${extraPitDelaySec.toFixed(1)}s) para colocar ${nextCompound}.`;
  } else if (blunder === 'wrong_compound') {
    shortCallLabel = 'Erro de composto';
    logMessage = `Volta ${lap}: Erro estratégico da ${teamName}! ${car.surname} coloca ${nextCompound} faltando ${remaining} voltas.`;
  } else if (blunder === 'slow_stop') {
    shortCallLabel = 'Pit lento';
    logMessage = `Volta ${lap}: Problema no box da ${teamName}! Parada lenta de ${car.surname} (+${extraPitDelaySec.toFixed(1)}s).`;
  } else if (reason === 'early_wet_gamble') {
    shortCallLabel = 'Aposta chuva';
    logMessage = `Volta ${lap}: Aposta ousada da ${teamName}! ${car.surname} antecipa a chuva e já coloca INTER.`;
  } else if (reason === 'early_slick_gamble') {
    shortCallLabel = blunder === 'premature_slick' ? 'Slick cedo' : 'Crossover';
    logMessage =
      blunder === 'premature_slick'
        ? `Volta ${lap}: ${car.surname} arrisca ${nextCompound} cedo demais com a pista ainda úmida!`
        : `Volta ${lap}: ${car.surname} aposta no trilho seco e volta para ${nextCompound}!`;
  } else if (reason === 'sc_stop') {
    shortCallLabel = 'Box SC';
    logMessage = `Volta ${lap}: ${car.surname} aproveita o Safety Car e faz parada descontada (${nextCompound}).`;
  } else if (reason === 'vsc_stop') {
    shortCallLabel = 'Box VSC';
    logMessage = `Volta ${lap}: Janela de VSC! ${teamName} chama ${car.surname} para colocar ${nextCompound}.`;
  } else if (reason === 'undercut_player' && playerPrev) {
    shortCallLabel = 'Undercut';
    logMessage = `Volta ${lap}: ${car.surname} reage ao undercut de ${playerPrev.surname} e entra nos boxes!`;
  } else if (reason === 'undercut_ai' && carAhead) {
    shortCallLabel = 'Undercut';
    logMessage = `Volta ${lap}: ${teamName} tenta o undercut agressivo de ${car.surname} sobre ${carAhead.surname}!`;
  } else if (reason === 'cover_rival' && rivalBehindPitted) {
    shortCallLabel = 'Cobertura';
    logMessage = `Volta ${lap}: ${car.surname} vai aos boxes cobrir a estratégia de ${rivalBehindPitted.surname}.`;
  } else if (reason === 'traffic_escape') {
    shortCallLabel = 'Fuga tráfego';
    logMessage = `Volta ${lap}: ${teamName} tira ${car.surname} do tráfego para buscar ar limpo com ${nextCompound}.`;
  } else if (reason === 'adaptive_two_stop') {
    shortCallLabel = '2ª parada';
    logMessage = `Volta ${lap}: Estratégia de 2 paradas! ${car.surname} parte para o ataque com ${nextCompound} novos.`;
  } else if (reason === 'wrong_tyres') {
    shortCallLabel = nextCompound;
  } else if (reason === 'tyre_cliff') {
    shortCallLabel = 'Desgaste';
  }

  return {
    shouldPit: true,
    nextCompound,
    reason,
    blunder,
    extraPitDelaySec,
    logMessage,
    strategyStyle: profile.style,
    shortCallLabel,
  };
}
