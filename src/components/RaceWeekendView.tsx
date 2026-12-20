import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  BatteryCharging,
  CloudRain,
  FastForward,
  Flag,
  Flame,
  Gauge,
  ListOrdered,
  Lock,
  Play,
  Radio,
  Shield,
  SlidersHorizontal,
  Sparkles,
  Sun,
  Timer,
  TrendingUp,
  Trophy,
  Volume2,
  VolumeX,
  Wrench,
  Zap,
} from 'lucide-react';
import { TIER_CONFIG } from '../data/teams';
import {
  createInitialRaceGrid,
  finalizeRaceResults,
  formatGapToLeader,
  formatLapTime,
  generateWeatherForecast,
  getAutoPitStrategySummary,
  getDefaultSimulationStrategy,
  getRaceLaps,
  getSetupDirectionalHints,
  getSetupFeedback,
  getSprintLaps,
  OvertakeDuel,
  QualiEntry,
  RaceCarState,
  RaceToastPrompt,
  RadioPrompt,
  resolveAutoPlayerLapDecision,
  simulateFullRaceFair,
  simulateQualifying,
  simulateSingleLap,
  simulateSprintQuick,
} from '../engine/raceEngine';
import { formatDamageAreaLabel, getIdealTyreTempRange, getInitialTrackRubber } from '../engine/racePhysics';
import {
  evaluateTeamSwapOrder,
  getDriverStandings,
  getPlayerTeam,
  isSprintWeekend,
  mulberry32,
  SPRINT_POINTS,
} from '../engine/careerEngine';
import { pickEngineerRadioLine, shouldTriggerPressConference } from '../data/paddockImmersion';
import { soundFX } from '../engine/sound';
import { clearWeekendSnapshot, loadWeekendSnapshot, saveWeekendSnapshot } from '../engine/storage';
import { formatEventTitle, getTierFeatures, getWeekendInitialWeather, getWeekendWeatherSeed } from '../engine/tierFeatures';
import { getTrackPathCache, interpolateTrackPoint } from '../engine/trackGeometry';
import {
  CareerState,
  CarSetup,
  CircuitData,
  ErsMode,
  FlagState,
  PaceMode,
  RaceWeekendResult,
  SetupFeedback,
  SimPitStrategy,
  SimRainReaction,
  SimSafetyCarBehavior,
  SimTyreMgmt,
  SimulationStrategy,
  TireCompound,
  WeatherCondition,
  WeatherForecast,
} from '../types/game';
import { PodiumCeremony } from './PodiumCeremony';
import { PressConferenceModal, type PressDeltas } from './PressConferenceModal';
import { TeamBadge } from './TeamBadge';
import {
  FLAG_UI_META,
  classifyFeedLine,
  formatShortLapTime,
  type FeedFilter,
  type LapTimesRecord,
  type MobileBroadcastTab,
  type PitLogEntry,
  type RaceFeedEntry,
  type TowerMode,
} from './raceBroadcast/BroadcastTypes';
import { TimingTower } from './raceBroadcast/TimingTower';
import { LiveTrackMap } from './raceBroadcast/LiveTrackMap';
import { PaceAndPositionCharts } from './raceBroadcast/PaceAndPositionCharts';
import { RaceFeedAndPits } from './raceBroadcast/RaceFeedAndPits';
import { TeamRadioPanel } from './raceBroadcast/TeamRadioPanel';
import {
  buildDriverCommandExchange,
  createRadioMemory,
  evaluateContextualEngineerRadio,
  type RadioCommandId,
  type RadioMemoryState,
  type StrategyPlanCode,
} from '../engine/teamRadio';

interface RaceWeekendViewProps {
  state: CareerState;
  circuit: CircuitData;
  initialSpeed: 1 | 2 | 4;
  openSimulateConfirm?: boolean;
  animationsEnabled?: boolean;
  soundEnabled?: boolean;
  onToggleSound?: () => void;
  onMarkHintSeen?: (hint: 'pit' | 'duel' | 'ers' | 'setup') => void;
  onComplete: (params: {
    result: RaceWeekendResult;
    finalOrder: RaceCarState[];
    sprintOrder?: RaceCarState[];
    practiceBonus: { pace: number; quali: number; tyre: number };
    moralDelta: number;
    trustDelta: number;
    teamRelDelta: number;
    perfectPit: boolean;
    ignoredTeamOrder: boolean;
    teammateRelDelta?: number;
    swapOrderEvent?: { outcome: 'accepted' | 'refused'; teammateId: string; teammateName: string; lap: number };
    pressDeltas?: PressDeltas;
  }) => void;
  onCancel?: () => void;
}

type WeekendStage =
  | 'QUALI_SETUP'
  | 'QUALI_RESULT'
  | 'SPRINT_RESULTS'
  | 'LIGHTS_OUT'
  | 'RACE'
  | 'RESULTS'
  | 'PRESS';

const COMPOUND_META: Record<TireCompound, { short: string; label: string; color: string }> = {
  MACIO: { short: 'S', label: 'Macio', color: '#EF4444' },
  MEDIO: { short: 'M', label: 'Médio', color: '#FACC15' },
  DURO: { short: 'H', label: 'Duro', color: '#F8FAFC' },
  INTER: { short: 'I', label: 'Intermediário', color: '#10B981' },
  CHUVA: { short: 'W', label: 'Chuva', color: '#38BDF8' },
};

const WEATHER_LABEL: Record<WeatherCondition, { text: string; icon: React.ReactNode }> = {
  SECO: { text: 'Pista Seca', icon: <Sun className="w-4 h-4 text-slate-200" /> },
  GAROA: { text: 'Garoa Leve', icon: <CloudRain className="w-4 h-4 text-emerald-400" /> },
  CHUVA_FORTE: { text: 'Chuva Forte', icon: <CloudRain className="w-4 h-4 text-slate-200" /> },
  SECANDO: { text: 'Trilho Secando', icon: <Sun className="w-4 h-4 text-slate-200" /> },
};

export const RaceWeekendView: React.FC<RaceWeekendViewProps> = ({
  state,
  circuit,
  initialSpeed,
  openSimulateConfirm = false,
  animationsEnabled = true,
  soundEnabled = true,
  onToggleSound,
  onMarkHintSeen,
  onComplete,
  onCancel,
}) => {
  const team = getPlayerTeam(state);
  const tierFeat = getTierFeatures(state.tier);
  const sprintWeekend = tierFeat.hasSprint && isSprintWeekend(state, circuit.id);
  const mainTotalLaps = getRaceLaps(circuit, state.tier);
  const sprintTotalLaps = getSprintLaps(circuit, state.tier);
  const eventTitle = formatEventTitle(circuit, state.tier);
  const rngRef = useRef(mulberry32(state.seed + state.year * 541 + state.round * 89));

  const [stage, setStage] = useState<WeekendStage>('QUALI_SETUP');
  const [practiceChoice, setPracticeChoice] = useState<'SETUP' | 'PNEUS' | 'QUALI'>('SETUP');
  const [practiceBonus, setPracticeBonus] = useState({ pace: 0.07, quali: 0, tyre: 0 });
  const [showSetupDrawer, setShowSetupDrawer] = useState(false);

  // Single-screen Quali controls
  const [qualiRisk, setQualiRisk] = useState<'SEGURO' | 'ARRISCADO'>('SEGURO');
  const [releaseTiming, setReleaseTiming] = useState<'INICIO' | 'LIMPA' | 'FINAL'>('LIMPA');
  const [qualiRevealPct, setQualiRevealPct] = useState(100);

  // Car setup (3 sliders) & Parc Ferme lock after Quali
  const [carSetup, setCarSetup] = useState<CarSetup>({ wing: 50, suspension: 50, brake: 50 });
  const [setupFeedback, setSetupFeedback] = useState<Record<keyof CarSetup, SetupFeedback> | null>(null);
  const [setupDirections, setSetupDirections] = useState<Partial<Record<keyof CarSetup, string>>>({});
  const [setupTestCount, setSetupTestCount] = useState(0);
  const [setupLocked, setSetupLocked] = useState(false);

  // Shared deterministic forecast matching DashboardHome (Hub === Quali === Race)
  const [forecast] = useState<WeatherForecast>(() => {
    const wSeed = getWeekendWeatherSeed(state.seed, state.year, state.round, circuit.id);
    return generateWeatherForecast(
      circuit,
      mainTotalLaps,
      getWeekendInitialWeather(circuit, wSeed),
      wSeed
    );
  });
  const [mainWeather] = useState<WeatherCondition>(forecast.initialWeather);
  const [sprintWeather] = useState<WeatherCondition>(() => {
    const sRng = mulberry32(state.seed + state.year * 911 + state.round * 137);
    return sRng() < circuit.rainChance * 0.45 ? (sRng() < 0.35 ? 'CHUVA_FORTE' : 'GAROA') : 'SECO';
  });
  const [mainStartingCompound, setMainStartingCompound] = useState<TireCompound>(() =>
    forecast.initialWeather === 'CHUVA_FORTE' ? 'CHUVA' : forecast.initialWeather === 'GAROA' ? 'INTER' : 'MEDIO'
  );

  // Sprint state
  const [isRunningSprint, setIsRunningSprint] = useState(false);
  const [sprintOrder, setSprintOrder] = useState<RaceCarState[]>([]);
  const totalLaps = isRunningSprint ? sprintTotalLaps : mainTotalLaps;

  const [weather, setWeather] = useState<WeatherCondition>(mainWeather);
  const [trackRubber, setTrackRubber] = useState<number>(() => getInitialTrackRubber(circuit, mainWeather, 'RACE'));
  const [rainWarningSent, setRainWarningSent] = useState(false);
  const [startingCompound, setStartingCompound] = useState<TireCompound>(mainStartingCompound);
  const [qualiGrid, setQualiGrid] = useState<QualiEntry[]>([]);
  const [qualiErrorMsg, setQualiErrorMsg] = useState('');
  const [qualiReleaseNote, setQualiReleaseNote] = useState('');
  const wasAutoBeforeModalRef = useRef(false);

  // Interactive Lights out
  const [lightsCount, setLightsCount] = useState(0);
  const [lightsGoneOut, setLightsGoneOut] = useState(false);
  const lightsOutTimestampRef = useRef<number | null>(null);
  const pendingLaunchRef = useRef<{ asSprint: boolean; grid: QualiEntry[] } | null>(null);
  const [reactionBanner, setReactionBanner] = useState<string>('');
  const [startReactionDeltaSec, setStartReactionDeltaSec] = useState(0);

  // Live Race State
  const [cars, setCars] = useState<RaceCarState[]>([]);
  const [lap, setLap] = useState(0);
  const [flag, setFlag] = useState<FlagState>('VERDE');
  const [paceMode, setPaceMode] = useState<PaceMode>('NORMAL');
  const [ersMode, setErsMode] = useState<ErsMode>('NEUTRO');
  const [autoPlaying, setAutoPlaying] = useState(false);
  const [speed, setSpeed] = useState<1 | 2 | 4>(initialSpeed);
  const [ticker, setTicker] = useState<string[]>([`Bem-vindo ao ${circuit.gpName} em ${circuit.name}!`]);
  const [lapHistory, setLapHistory] = useState<{ lap: number; positions: Record<string, number> }[]>([]);
  const [lapTimesHistory, setLapTimesHistory] = useState<LapTimesRecord[]>([]);
  const [pitLog, setPitLog] = useState<PitLogEntry[]>([]);
  const [feedEvents, setFeedEvents] = useState<RaceFeedEntry[]>([]);
  const [towerMode, setTowerMode] = useState<TowerMode>('GAP');
  const [mobileBroadcastTab, setMobileBroadcastTab] = useState<MobileBroadcastTab>('LIVE');
  const [feedFilter, setFeedFilter] = useState<FeedFilter>('ALL');
  const [selectedDriverId, setSelectedDriverId] = useState<string | null>(null);
  const [fuelSave, setFuelSave] = useState(false);
  const [strategyPlan, setStrategyPlan] = useState<StrategyPlanCode>('A');
  const radioMemoryRef = useRef<RadioMemoryState>(createRadioMemory());
  const [shakeScreen, setShakeScreen] = useState(false);

  // Contextual 1-sentence skippable hints
  const [dismissedHints, setDismissedHints] = useState<Record<string, boolean>>({});
  const shouldShowHint = (key: 'pit' | 'duel' | 'ers' | 'setup') =>
    !state.seenHints?.[key] && !dismissedHints[key];
  const dismissHint = (key: 'pit' | 'duel' | 'ers' | 'setup') => {
    setDismissedHints((prev) => ({ ...prev, [key]: true }));
    onMarkHintSeen?.(key);
  };

  // Pit stop mini-game (cursor animated via ref directly in DOM, zero 60fps re-render)
  const [showPitModal, setShowPitModal] = useState(false);
  const [selectedCompound, setSelectedCompound] = useState<TireCompound>('DURO');
  const pitCursorRef = useRef(0);
  const pitCursorBarRef = useRef<HTMLDivElement | null>(null);
  const [pitMiniActive, setPitMiniActive] = useState(false);
  const [queuedPit, setQueuedPit] = useState<{ compound: TireCompound; stopSec: number } | null>(null);
  const [perfectPitAchieved, setPerfectPitAchieved] = useState(false);

  // Interactive Duel, Blocking Rule Radio & Non-blocking Tactical Toast
  const [activeDuel, setActiveDuel] = useState<OvertakeDuel | null>(null);
  const [activeRadio, setActiveRadio] = useState<RadioPrompt | null>(null);
  const [activeToast, setActiveToast] = useState<RaceToastPrompt | null>(null);
  const interruptCountRef = useRef(0);
  const lastInterruptLapRef = useRef(-999);
  const lastInterruptTimeRef = useRef(0);
  const [showSimConfirm, setShowSimConfirm] = useState(openSimulateConfirm);
  const [simStrategy, setSimStrategy] = useState<SimulationStrategy>(() =>
    getDefaultSimulationStrategy(state.tier, forecast.initialWeather, mainStartingCompound, false)
  );
  const [simSummaryLines, setSimSummaryLines] = useState<string[] | null>(null);
  const [moralDelta, setMoralDelta] = useState(0);
  const [trustDelta, setTrustDelta] = useState(0);
  const [teamRelDelta, setTeamRelDelta] = useState(0);

  // Auto-dismiss non-blocking tactical toasts after 9s so they never clutter the track
  useEffect(() => {
    if (!activeToast) return;
    const id = window.setTimeout(() => setActiveToast(null), 9000);
    return () => window.clearTimeout(id);
  }, [activeToast]);

  // Telemetry flags for achievements & rules
  const [wasWetRace, setWasWetRace] = useState(mainWeather !== 'SECO');
  const [hadRedFlag, setHadRedFlag] = useState(false);
  const [minTyreHealth, setMinTyreHealth] = useState(100);
  const [ignoredTeamOrder, setIgnoredTeamOrder] = useState(false);
  const [warnedTwoCompound, setWarnedTwoCompound] = useState(false);
  const [teammateRelDelta, setTeammateRelDelta] = useState(0);
  const [swapOrderUsed, setSwapOrderUsed] = useState(false);
  const [swapOrderEvent, setSwapOrderEvent] = useState<
    { outcome: 'accepted' | 'refused'; teammateId: string; teammateName: string; lap: number } | undefined
  >(undefined);

  // Results
  const [finalResult, setFinalResult] = useState<RaceWeekendResult | null>(null);
  const [finalOrder, setFinalOrder] = useState<RaceCarState[]>([]);
  const [showPodiumInline, setShowPodiumInline] = useState(false);
  const [rivalControversy, setRivalControversy] = useState(false);
  const [showPlayerDnfChoice, setShowPlayerDnfChoice] = useState(false);
  const dnfPromptShownRef = useRef(false);

  // Telemetry for live decision strip & post-race 3-line debrief
  const [playerRecentLaps, setPlayerRecentLaps] = useState<number[]>([]);
  const [stintStartLap, setStintStartLap] = useState<Record<string, number>>({});
  const [pitStopTimes, setPitStopTimes] = useState<number[]>([]);
  const [trafficLaps, setTrafficLaps] = useState(0);
  const [cliffLaps, setCliffLaps] = useState(0);
  const prevPlayerPosRef = useRef<number | null>(null);
  const didHydrateRef = useRef(false);

  // Hydrate mid-weekend snapshot once on mount so closing/reloading never loses progress
  useEffect(() => {
    if (didHydrateRef.current) return;
    didHydrateRef.current = true;
    const snap = loadWeekendSnapshot(state.saveSlotId, state.year, state.round, circuit.id);
    if (!snap) return;
    const rawStage = snap.stage as WeekendStage | undefined;
    const safeStage: WeekendStage =
      rawStage === 'LIGHTS_OUT'
        ? 'QUALI_RESULT'
        : rawStage === 'PRESS'
          ? 'RESULTS'
          : rawStage ?? 'QUALI_SETUP';
    if (safeStage === 'QUALI_SETUP' && !snap.setupLocked && !Array.isArray(snap.qualiGrid)) return;

    if (Array.isArray(snap.qualiGrid)) setQualiGrid(snap.qualiGrid as QualiEntry[]);
    if (Array.isArray(snap.cars)) setCars(snap.cars as RaceCarState[]);
    if (typeof snap.lap === 'number') setLap(snap.lap);
    if (typeof snap.flag === 'string') setFlag(snap.flag as FlagState);
    if (typeof snap.weather === 'string') setWeather(snap.weather as WeatherCondition);
    if (typeof snap.isRunningSprint === 'boolean') setIsRunningSprint(snap.isRunningSprint);
    if (Array.isArray(snap.sprintOrder)) setSprintOrder(snap.sprintOrder as RaceCarState[]);
    if (Array.isArray(snap.lapHistory)) {
      setLapHistory(snap.lapHistory as { lap: number; positions: Record<string, number> }[]);
    }
    if (typeof snap.paceMode === 'string') setPaceMode(snap.paceMode as PaceMode);
    if (typeof snap.ersMode === 'string') setErsMode(snap.ersMode as ErsMode);
    if (snap.carSetup && typeof snap.carSetup === 'object') setCarSetup(snap.carSetup as CarSetup);
    if (typeof snap.setupLocked === 'boolean') setSetupLocked(snap.setupLocked);
    if (snap.practiceBonus && typeof snap.practiceBonus === 'object') {
      setPracticeBonus(snap.practiceBonus as { pace: number; quali: number; tyre: number });
    }
    if (typeof snap.mainStartingCompound === 'string') {
      setMainStartingCompound(snap.mainStartingCompound as TireCompound);
    }
    if (typeof snap.startingCompound === 'string') {
      setStartingCompound(snap.startingCompound as TireCompound);
    }
    if (typeof snap.wasWetRace === 'boolean') setWasWetRace(snap.wasWetRace);
    if (typeof snap.hadRedFlag === 'boolean') setHadRedFlag(snap.hadRedFlag);
    if (typeof snap.minTyreHealth === 'number') setMinTyreHealth(snap.minTyreHealth);
    if (typeof snap.perfectPitAchieved === 'boolean') setPerfectPitAchieved(snap.perfectPitAchieved);
    if (typeof snap.ignoredTeamOrder === 'boolean') setIgnoredTeamOrder(snap.ignoredTeamOrder);
    if (typeof snap.moralDelta === 'number') setMoralDelta(snap.moralDelta);
    if (typeof snap.trustDelta === 'number') setTrustDelta(snap.trustDelta);
    if (typeof snap.teamRelDelta === 'number') setTeamRelDelta(snap.teamRelDelta);
    if (typeof snap.teammateRelDelta === 'number') setTeammateRelDelta(snap.teammateRelDelta);
    if (snap.swapOrderEvent && typeof snap.swapOrderEvent === 'object') {
      setSwapOrderEvent(
        snap.swapOrderEvent as { outcome: 'accepted' | 'refused'; teammateId: string; teammateName: string; lap: number }
      );
    }
    if (typeof snap.rivalControversy === 'boolean') setRivalControversy(snap.rivalControversy);
    if (typeof snap.startReactionDeltaSec === 'number') setStartReactionDeltaSec(snap.startReactionDeltaSec);
    if (snap.finalResult && typeof snap.finalResult === 'object') {
      setFinalResult(snap.finalResult as RaceWeekendResult);
    }
    if (Array.isArray(snap.finalOrder)) setFinalOrder(snap.finalOrder as RaceCarState[]);
    if (Array.isArray(snap.playerRecentLaps)) setPlayerRecentLaps(snap.playerRecentLaps as number[]);
    if (snap.stintStartLap && typeof snap.stintStartLap === 'object') {
      setStintStartLap(snap.stintStartLap as Record<string, number>);
    }
    if (Array.isArray(snap.pitStopTimes)) setPitStopTimes(snap.pitStopTimes as number[]);
    if (typeof snap.trafficLaps === 'number') setTrafficLaps(snap.trafficLaps);
    if (typeof snap.cliffLaps === 'number') setCliffLaps(snap.cliffLaps);

    setAutoPlaying(false);
    setStage(safeStage);
    setTicker((prev) => ['Etapa retomada de onde você parou.', ...prev].slice(0, 24));
  }, [circuit.id, state.round, state.saveSlotId, state.year]);

  // Debounced weekend snapshot: save every 3 laps, when paused, on modal open, or stage change (omit bulky lapHistory)
  const lastSnapStageRef = useRef<WeekendStage | null>(null);
  const lastSnapLapRef = useRef<number>(-99);
  useEffect(() => {
    if (!didHydrateRef.current) return;
    if (stage === 'LIGHTS_OUT') return;
    if (stage === 'QUALI_SETUP' && !setupLocked && qualiGrid.length === 0) return;

    const stageChanged = lastSnapStageRef.current !== stage;
    const modalOpen = Boolean(activeDuel || activeRadio || showPitModal);
    const lapCheckpoint = stage === 'RACE' && lap > 0 && lap - lastSnapLapRef.current >= 3;
    const shouldSave = stageChanged || !autoPlaying || modalOpen || lapCheckpoint || stage === 'RESULTS';
    if (!shouldSave) return;

    lastSnapStageRef.current = stage;
    lastSnapLapRef.current = lap;

    saveWeekendSnapshot(state.saveSlotId, state.year, state.round, circuit.id, {
      stage,
      qualiGrid,
      cars,
      lap,
      flag,
      weather,
      isRunningSprint,
      sprintOrder,
      paceMode,
      ersMode,
      carSetup,
      setupLocked,
      practiceBonus,
      mainStartingCompound,
      startingCompound,
      wasWetRace,
      hadRedFlag,
      minTyreHealth,
      perfectPitAchieved,
      ignoredTeamOrder,
      moralDelta,
      trustDelta,
      teamRelDelta,
      teammateRelDelta,
      swapOrderEvent,
      rivalControversy,
      startReactionDeltaSec,
      finalResult,
      finalOrder,
      playerRecentLaps,
      stintStartLap,
      pitStopTimes,
      trafficLaps,
      cliffLaps,
    });
  }, [
    activeDuel,
    activeRadio,
    autoPlaying,
    cars,
    carSetup,
    circuit.id,
    cliffLaps,
    ersMode,
    finalOrder,
    finalResult,
    flag,
    hadRedFlag,
    ignoredTeamOrder,
    isRunningSprint,
    lap,
    mainStartingCompound,
    minTyreHealth,
    moralDelta,
    paceMode,
    perfectPitAchieved,
    pitStopTimes,
    playerRecentLaps,
    practiceBonus,
    qualiGrid,
    rivalControversy,
    setupLocked,
    showPitModal,
    sprintOrder,
    stage,
    startReactionDeltaSec,
    startingCompound,
    state.round,
    state.saveSlotId,
    state.year,
    stintStartLap,
    swapOrderEvent,
    teamRelDelta,
    teammateRelDelta,
    trafficLaps,
    trustDelta,
    wasWetRace,
    weather,
  ]);

  // Procedural Web Audio ambient beds (engine RPM & rain) + clean unmount stop
  const currentPlayerInPit = Boolean(cars.find((c) => c.isPlayer)?.inPit);
  useEffect(() => {
    const racingLive =
      stage === 'RACE' && autoPlaying && !activeDuel && !activeRadio && !showPitModal && !finalResult;
    if (racingLive) {
      const targetRpm = currentPlayerInPit
        ? 0.22
        : flag === 'SC' || flag === 'VSC'
          ? 0.38
          : paceMode === 'ATACAR'
            ? 0.92
            : paceMode === 'POUPAR'
              ? 0.48
              : 0.66;
      soundFX.startEngine(targetRpm);
      soundFX.setEngineRpm(targetRpm, 0.3);
    } else {
      soundFX.stopEngine();
    }
  }, [activeDuel, activeRadio, autoPlaying, currentPlayerInPit, finalResult, flag, paceMode, showPitModal, stage]);

  useEffect(() => {
    soundFX.setRain(stage === 'RACE' && weather !== 'SECO', weather === 'CHUVA_FORTE');
  }, [stage, weather]);

  // Timers & ambient audio cleanup on unmount
  const timersRef = useRef<number[]>([]);
  const clearAllTimers = useCallback(() => {
    timersRef.current.forEach((id) => window.clearTimeout(id));
    timersRef.current = [];
  }, []);
  useEffect(() => {
    return () => {
      timersRef.current.forEach((id) => window.clearTimeout(id));
      soundFX.stopAllAmbient();
    };
  }, []);

  // Precomputed track geometry cache (zero DOM getPointAtLength per frame!)
  const trackCache = useMemo(
    () => getTrackPathCache(circuit.svgPath, 200),
    [circuit.svgPath]
  );
  const trackCacheRef = useRef(trackCache);
  trackCacheRef.current = trackCache;
  const lapProgressRef = useRef(0); // 0..1 smooth animation between laps
  const dotRefs = useRef<Record<string, SVGGElement | null>>({});
  const carsRef = useRef<RaceCarState[]>(cars);
  carsRef.current = cars;
  const confettiRef = useRef<HTMLCanvasElement | null>(null);

  const updateCarDotsDOM = useCallback(() => {
    const cache = trackCacheRef.current;
    const list = carsRef.current;
    if (!cache || list.length === 0) return;
    const leaderTime = list[0]?.totalTimeSec ?? 0;
    const progress = lapProgressRef.current;
    for (let idx = 0; idx < list.length; idx++) {
      const c = list[idx];
      if (c.dnf) continue;
      const gEl = dotRefs.current[c.driverId];
      if (!gEl) continue;
      const gapOffset = Math.min(0.82, Math.max(0, c.totalTimeSec - leaderTime) * 0.012);
      const frac = (((progress - gapOffset - idx * 0.006) % 1) + 1) % 1;
      const pt = interpolateTrackPoint(cache, frac);
      gEl.setAttribute('transform', `translate(${pt.x}, ${pt.y})`);
    }
  }, []);

  // Keep DOM transforms synced whenever cars or track geometry update
  useEffect(() => {
    updateCarDotsDOM();
  }, [cars, trackCache, updateCarDotsDOM]);

  // Animate car dots via direct DOM transform: 60fps when animationsEnabled, 4x/s when disabled
  useEffect(() => {
    if (stage !== 'RACE' || !autoPlaying || activeDuel || activeRadio || showPitModal) return;

    if (!animationsEnabled) {
      const intervalId = window.setInterval(() => {
        lapProgressRef.current = (lapProgressRef.current + 0.011 * speed * 15) % 1;
        updateCarDotsDOM();
      }, 250);
      return () => window.clearInterval(intervalId);
    }

    let raf = 0;
    const step = () => {
      lapProgressRef.current = (lapProgressRef.current + 0.011 * speed) % 1;
      updateCarDotsDOM();
      raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [stage, autoPlaying, speed, activeDuel, activeRadio, showPitModal, animationsEnabled, updateCarDotsDOM]);

  // Confetti canvas for podium/win on Results (skipped when animationsEnabled is false)
  useEffect(() => {
    if (!animationsEnabled || stage !== 'RESULTS' || !finalResult || finalResult.finishPos > 3) return;
    const canvas = confettiRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    canvas.width = canvas.offsetWidth;
    canvas.height = canvas.offsetHeight;
    const pieces = Array.from({ length: 85 }, () => ({
      x: Math.random() * canvas.width,
      y: Math.random() * -canvas.height,
      vx: (Math.random() - 0.5) * 2.5,
      vy: 2.2 + Math.random() * 3.5,
      size: 5 + Math.random() * 5,
      color: [team.primaryColor, '#FACC15', '#FFFFFF', '#38BDF8'][Math.floor(Math.random() * 4)],
      rot: Math.random() * Math.PI * 2,
    }));

    let raf = 0;
    const draw = () => {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      pieces.forEach((p) => {
        p.x += p.vx;
        p.y += p.vy;
        p.rot += 0.06;
        if (p.y > canvas.height) {
          p.y = -10;
          p.x = Math.random() * canvas.width;
        }
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rot);
        ctx.fillStyle = p.color;
        ctx.fillRect(-p.size / 2, -p.size / 2, p.size, p.size * 0.6);
        ctx.restore();
      });
      raf = requestAnimationFrame(draw);
    };
    raf = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(raf);
  }, [animationsEnabled, stage, finalResult, team.primaryColor]);

  // Pit stop timing cursor loop (updates bar ref directly, zero React re-renders)
  useEffect(() => {
    if (!pitMiniActive) return;
    let raf = 0;
    let dir = 1;
    let val = 0;
    const tick = () => {
      val += dir * 2.6;
      if (val >= 100) {
        val = 100;
        dir = -1;
      } else if (val <= 0) {
        val = 0;
        dir = 1;
      }
      pitCursorRef.current = val;
      if (pitCursorBarRef.current) {
        pitCursorBarRef.current.style.left = `calc(${val}% - 4px)`;
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [pitMiniActive]);

  const engRating = team.staff[0]?.rating ?? 75;
  const engTrust = state.player.stats.confiancaEngenheiro ?? 60;
  const engPracticeMult = 1 + Math.max(-0.2, (engRating - 75) * 0.015);
  const practicePaceVal = Number((0.07 * engPracticeMult).toFixed(3));
  const practiceTyreVal = Number((0.08 * engPracticeMult).toFixed(3));
  const practiceQualiVal = Number((0.08 * engPracticeMult).toFixed(3));

  const handleSelectPractice = (prog: 'SETUP' | 'PNEUS' | 'QUALI') => {
    soundFX.click();
    setPracticeChoice(prog);
    if (prog === 'SETUP') setPracticeBonus({ pace: practicePaceVal, quali: 0, tyre: 0 });
    if (prog === 'PNEUS') setPracticeBonus({ pace: 0, quali: 0, tyre: practiceTyreVal });
    if (prog === 'QUALI') setPracticeBonus({ pace: 0, quali: practiceQualiVal, tyre: 0 });
  };

  const handleTestSetup = () => {
    soundFX.click();
    const nextRun = setupTestCount + 1;
    setSetupTestCount(nextRun);
    const fb = getSetupFeedback(
      carSetup,
      circuit,
      engRating,
      state.seed + state.year * 17 + state.round * 29 + nextRun * 11,
      engTrust
    );
    setSetupFeedback(fb);
    setSetupDirections(getSetupDirectionalHints(carSetup, circuit, engTrust));
  };

  const handleRunQuali = () => {
    soundFX.click();
    setSetupLocked(true);
    // Real release-timing tradeoff: Início (pista verde, sem tráfego), Limpa (equilíbrio), Final (pista emborrachada, risco de tráfego)
    let timingBonus = 0;
    let timingNote = '';
    const tRoll = mulberry32(state.seed + state.year * 173 + state.round * 43)();
    if (releaseTiming === 'INICIO') {
      timingBonus = -0.02;
      timingNote = 'Saída no início: pista limpa, mas menos emborrachada.';
    } else if (releaseTiming === 'FINAL') {
      if (tRoll < 0.28) {
        timingBonus = -0.18;
        timingNote = 'Tráfego no setor 3 no fim da sessão atrapalhou sua volta.';
      } else {
        timingBonus = 0.14;
        timingNote = 'Saída no final: pista no auge de aderência (+0.14s)!';
      }
    } else {
      timingBonus = 0.04;
      timingNote = 'Janela limpa: volta equilibrada sem tráfego.';
    }

    const { grid, playerError } = simulateQualifying(
      state,
      circuit,
      mainWeather,
      qualiRisk,
      practiceBonus.quali + timingBonus,
      carSetup
    );
    setQualiGrid(grid);
    setQualiReleaseNote(timingNote);
    setQualiErrorMsg(
      playerError ? 'Você escapou na curva 9 durante a volta arriscada e perdeu tempo!' : ''
    );

    setStage('QUALI_RESULT');
    if (animationsEnabled) {
      setQualiRevealPct(0);
      timersRef.current.push(window.setTimeout(() => setQualiRevealPct(45), 220));
      timersRef.current.push(window.setTimeout(() => setQualiRevealPct(85), 500));
      timersRef.current.push(window.setTimeout(() => setQualiRevealPct(100), 780));
    } else {
      setQualiRevealPct(100);
    }
  };

  const launchRaceNow = useCallback(
    (asSprint: boolean, gridToUse: QualiEntry[], reactionDeltaSec: number, bannerText: string) => {
      clearAllTimers();
      // Strict Sprint vs Main Race state isolation
      const raceWeather = asSprint ? sprintWeather : mainWeather;
      const raceCompound: TireCompound = asSprint
        ? sprintWeather === 'CHUVA_FORTE'
          ? 'CHUVA'
          : sprintWeather === 'GAROA'
            ? 'INTER'
            : 'MACIO'
        : mainStartingCompound;

      const initialGrid = createInitialRaceGrid(state, gridToUse, raceWeather, raceCompound);
      setIsRunningSprint(asSprint);
      setWeather(raceWeather);
      setTrackRubber(getInitialTrackRubber(circuit, raceWeather, 'RACE'));
      setStartingCompound(raceCompound);
      setWasWetRace(raceWeather !== 'SECO');
      setHadRedFlag(false);
      setMinTyreHealth(100);
      setWarnedTwoCompound(false);
      setRainWarningSent(false);
      setFlag('VERDE');
      setPaceMode('NORMAL');
      setErsMode('NEUTRO');
      setQueuedPit(null);
      setLapHistory([]);
      setLapTimesHistory([]);
      setPitLog([]);
      setFeedEvents([]);
      setSelectedDriverId(initialGrid.find((c) => c.isPlayer)?.driverId ?? null);
      setMobileBroadcastTab('LIVE');
      setFuelSave(false);
      setStrategyPlan('A');
      radioMemoryRef.current = createRadioMemory();
      setPlayerRecentLaps([]);
      setStintStartLap({});
      setPitStopTimes([]);
      setTrafficLaps(0);
      setCliffLaps(0);
      prevPlayerPosRef.current = initialGrid.find((c) => c.isPlayer)?.position ?? null;
      setCars(initialGrid);
      setLap(0);
      setStartReactionDeltaSec(reactionDeltaSec);
      setReactionBanner('');
      const startLine = asSprint
        ? `LARGADA DA SPRINT (${sprintTotalLaps} voltas · isolada da prova principal)! ${bannerText}`
        : `LUZES APAGADAS! Começa o ${circuit.gpName}! ${bannerText}`;
      setTicker([startLine]);
      setFeedEvents([classifyFeedLine(startLine, 0, team.primaryColor)]);
      setStage('RACE');
      setAutoPlaying(true);
    },
    [clearAllTimers, circuit.gpName, mainStartingCompound, mainWeather, sprintTotalLaps, sprintWeather, state]
  );

  const startLightsOut = (asSprint = false, overrideGrid?: QualiEntry[]) => {
    soundFX.click();
    clearAllTimers();
    const gridToUse = overrideGrid ?? qualiGrid;
    pendingLaunchRef.current = { asSprint, grid: gridToUse };
    setIsRunningSprint(asSprint);
    setLightsCount(0);
    setLightsGoneOut(false);
    setReactionBanner('');
    lightsOutTimestampRef.current = null;
    setStage('LIGHTS_OUT');

    for (let i = 1; i <= 5; i++) {
      timersRef.current.push(
        window.setTimeout(() => {
          setLightsCount(i);
          soundFX.lightBeep();
        }, i * 360)
      );
    }
    const randomHold = 360 + Math.floor(Math.random() * 540);
    timersRef.current.push(
      window.setTimeout(() => {
        setLightsGoneOut(true);
        lightsOutTimestampRef.current = performance.now();
        soundFX.lightsOut();
        soundFX.vibrate([45, 40, 85]);
      }, 5 * 360 + randomHold)
    );
  };

  const handlePlayerLaunchTap = useCallback(() => {
    const pending = pendingLaunchRef.current;
    if (!pending) return;
    if (!lightsGoneOut || lightsOutTimestampRef.current === null) {
      // Jump start! Penalty to pit lane start
      soundFX.alert();
      const msg = 'QUEIMOU A LARGADA! Saída do pit lane (+6.0s).';
      setReactionBanner(msg);
      clearAllTimers();
      timersRef.current.push(
        window.setTimeout(() => launchRaceNow(pending.asSprint, pending.grid, 6.0, msg), 500)
      );
      return;
    }
    const rtMs = Math.round(performance.now() - lightsOutTimestampRef.current);
    let delta = 0;
    let msg = '';
    if (rtMs <= 280) {
      delta = -0.85;
      msg = `Largada perfeita! (${rtMs}ms)`;
    } else if (rtMs <= 520) {
      delta = -0.25;
      msg = `Boa reação (${rtMs}ms)`;
    } else {
      delta = 0.35;
      msg = `Reação lenta (${rtMs}ms)`;
    }
    soundFX.lightsOut();
    setReactionBanner(msg);
    clearAllTimers();
    timersRef.current.push(
      window.setTimeout(() => launchRaceNow(pending.asSprint, pending.grid, delta, msg), 380)
    );
  }, [clearAllTimers, launchRaceNow, lightsGoneOut]);

  const handleSkipLightsOut = useCallback(() => {
    const pending = pendingLaunchRef.current;
    if (!pending) return;
    soundFX.click();
    // Neutral skip: exact grid position maintained (0.0s reaction delta, zero penalty)
    launchRaceNow(pending.asSprint, pending.grid, 0, 'Largada neutra (posição do grid mantida).');
  }, [launchRaceNow]);

  const handleSimulateSprintQuick = () => {
    soundFX.click();
    const sprintCmp: TireCompound =
      sprintWeather === 'CHUVA_FORTE' ? 'CHUVA' : sprintWeather === 'GAROA' ? 'INTER' : 'MACIO';
    const { sprintOrder: sOrder } = simulateSprintQuick({
      state,
      circuit,
      grid: qualiGrid,
      weather: sprintWeather,
      playerSetup: carSetup,
      playerCompound: sprintCmp,
      strategy: simStrategy,
      practiceBonus,
      seed: state.seed + state.year * 193 + state.round * 61,
    });
    setSprintOrder(sOrder);
    setIsRunningSprint(false);
    // Reset main race weather/compound explicitly so Sprint never leaks
    setWeather(mainWeather);
    setStartingCompound(mainStartingCompound);
    setWasWetRace(mainWeather !== 'SECO');
    setHadRedFlag(false);
    setStage('SPRINT_RESULTS');
  };

  const buildMainGridFromSprint = (sOrder: RaceCarState[]): QualiEntry[] =>
    sOrder.map((c) => {
      const orig = qualiGrid.find((q) => q.driverId === c.driverId);
      if (orig) return orig;
      return {
        driverId: c.driverId,
        name: c.name,
        surname: c.surname,
        teamId: c.teamId,
        teamAbbr: c.abbr,
        teamColor: c.teamColor,
        isPlayer: c.isPlayer,
        q1Sec: circuit.baseLapSec,
        bestSec: circuit.baseLapSec,
        s1: 0,
        s2: 0,
        s3: 0,
      };
    });

  const advanceLap = useCallback(() => {
    if (stage !== 'RACE' || activeDuel || activeRadio || showPitModal || finalResult || lap >= totalLaps) return;

    const nextLap = lap + 1;

    const res = simulateSingleLap({
      cars,
      lap: nextLap,
      totalLaps,
      circuit,
      weather,
      flag,
      playerPace: paceMode,
      playerErsMode: ersMode,
      playerFuelSave: fuelSave,
      suppressLegacyRadio: true,
      playerTeam: team,
      playerState: state,
      pendingPitCompound: queuedPit?.compound ?? null,
      pendingPitTimeSec: queuedPit?.stopSec ?? null,
      practiceBonus,
      playerSetup: carSetup,
      isSprint: isRunningSprint,
      startReactionDeltaSec: nextLap === 1 ? startReactionDeltaSec : 0,
      forecast: isRunningSprint ? undefined : forecast,
      rainWarningSent,
      warnedTwoCompound,
      wasWetSoFar: wasWetRace,
      hadRedFlagSoFar: hadRedFlag,
      trackRubber,
      rng: rngRef.current,
    });

    setCars(res.cars);
    setLap(nextLap);
    setWeather(res.newWeather);
    if (typeof res.newTrackRubber === 'number') setTrackRubber(res.newTrackRubber);
    setFlag(res.newFlag);
    setQueuedPit(null);
    if (res.rainRadarWarning) {
      setRainWarningSent(true);
      soundFX.radioStatic();
    }
    if (res.forcedErsNeutral) setErsMode('NEUTRO');
    if (!autoPlaying) {
      lapProgressRef.current = (lapProgressRef.current + 0.25) % 1;
    }

    if (res.newWeather !== 'SECO') setWasWetRace(true);
    if (res.newFlag === 'VERMELHA') {
      setHadRedFlag(true);
      soundFX.vibrate([70, 35, 70]);
    }

    // Track stint start laps & pit stop history for every car entering pit this lap
    const prevByDriver = new Map(cars.map((prevCar) => [prevCar.driverId, prevCar]));
    const pittedCars = res.cars.filter((c) => c.inPit);
    if (pittedCars.length > 0) {
      setStintStartLap((prev) => {
        const next = { ...prev };
        pittedCars.forEach((pc) => {
          next[pc.driverId] = nextLap;
        });
        return next;
      });
      setPitLog((prev) => {
        const added: PitLogEntry[] = pittedCars.map((pc) => ({
          id: `${nextLap}-${pc.driverId}-${pc.pitStops}`,
          lap: nextLap,
          driverId: pc.driverId,
          abbr: pc.abbr,
          surname: pc.surname,
          teamColor: pc.teamColor,
          fromCompound: prevByDriver.get(pc.driverId)?.compound,
          toCompound: pc.compound,
          pitCount: pc.pitStops,
          callLabel: pc.isPlayer ? 'Pit do Piloto' : pc.lastStrategyCall,
          isPlayer: pc.isPlayer,
        }));
        return [...added, ...prev].slice(0, 60);
      });
    }

    const pCar = res.cars.find((c) => c.isPlayer);
    if (pCar) {
      setMinTyreHealth((prev) => Math.min(prev, pCar.tyreHealth));
      if (!pCar.dnf && pCar.lastLapSec > 0) {
        setPlayerRecentLaps((prev) => [...prev.slice(-9), pCar.lastLapSec]);
      }
      if (!pCar.dnf && pCar.tyreHealth < 30) {
        setCliffLaps((n) => n + 1);
      }
      if (pCar.inPit) {
        soundFX.pitGun();
      }
      // Track traffic laps (car closely ahead under green flag)
      const pIdx = res.cars.findIndex((c) => c.isPlayer);
      if (!pCar.dnf && res.newFlag === 'VERDE' && pIdx > 0) {
        const carAhead = res.cars[pIdx - 1];
        if (carAhead && !carAhead.dnf && pCar.totalTimeSec - carAhead.totalTimeSec <= 1.25) {
          setTrafficLaps((n) => n + 1);
        }
      }
      // Overtake audio cue
      if (prevPlayerPosRef.current !== null && !pCar.dnf && pCar.position < prevPlayerPosRef.current) {
        soundFX.overtake();
      }
      if (pCar.dnf && !dnfPromptShownRef.current && nextLap < totalLaps) {
        dnfPromptShownRef.current = true;
        setAutoPlaying(false);
        setShowPlayerDnfChoice(true);
      }
      prevPlayerPosRef.current = pCar.position;
    }

    if (res.collisionShock) {
      setShakeScreen(true);
      soundFX.alert();
      // Never fire shake + vibration together on minor incidents; reserve vibration for major shocks/DNFs
      if (res.collisionMajor) {
        soundFX.vibrate([65, 30, 50]);
      }
      timersRef.current.push(window.setTimeout(() => setShakeScreen(false), 400));
    }

    const posRecord: Record<string, number> = {};
    const timesRecord: Record<string, number> = {};
    res.cars.forEach((c) => {
      posRecord[c.driverId] = c.position;
      if (!c.dnf && c.lastLapSec > 0 && c.lastLapSec < 300) {
        timesRecord[c.driverId] = c.lastLapSec;
      }
    });
    const nextHistory = [...lapHistory, { lap: nextLap, positions: posRecord }];
    setLapHistory(nextHistory);
    setLapTimesHistory((prev) => [...prev.slice(-64), { lap: nextLap, times: timesRecord }]);

    if (res.eventsLog.length > 0) {
      const reversed = [...res.eventsLog].reverse();
      setTicker((prev) => [...reversed, ...prev].slice(0, 24));
      setFeedEvents((prev) => [
        ...reversed.map((line) => classifyFeedLine(line, nextLap, team.primaryColor)),
        ...prev,
      ].slice(0, 60));
    }

    // Contextual non-repetitive engineer radio evaluated from real live telemetry
    if (pCar) {
      const engName = team.staff[0]?.name ?? 'Engenheiro';
      const radioEval = evaluateContextualEngineerRadio({
        lap: nextLap,
        totalLaps,
        playerCar: pCar,
        cars: res.cars,
        prevWeather: weather,
        newWeather: res.newWeather,
        prevFlag: flag,
        newFlag: res.newFlag,
        forecast: isRunningSprint ? undefined : forecast,
        circuit,
        engineerName: engName,
        hasPitStop: tierFeat.hasPitStop,
        hasErs: tierFeat.hasErs,
        isKart: tierFeat.isKart,
        isSprint: isRunningSprint,
        fuelSave,
        paceMode,
        ersMode,
        strategyPlan,
        rivalId: state.rival?.driverId ?? null,
        stintAge: Math.max(0, nextLap - (stintStartLap[pCar.driverId] ?? 0)),
        memory: radioMemoryRef.current,
        rng: rngRef.current,
      });
      if (radioEval) {
        radioMemoryRef.current = radioEval.updatedMemory;
        const msg = radioEval.message;
        if (msg.urgency === 'high') soundFX.radioStatic();
        setFeedEvents((prev) => [
          {
            id: msg.id,
            lap: msg.lap,
            kind: 'RADIO' as const,
            sender: msg.senderName,
            speaker: 'ENGENHEIRO' as const,
            urgency: msg.urgency,
            text: msg.text,
            teamColor: team.primaryColor,
          },
          ...prev,
        ].slice(0, 60));
        setTicker((prev) => [`📻 ${msg.senderName}: "${msg.text}"`, ...prev].slice(0, 24));
      }
    }

    if (nextLap === totalLaps) {
      if (isRunningSprint) {
        const active = res.cars.filter((c) => !c.dnf).sort((a, b) => a.totalTimeSec - b.totalTimeSec);
        const dnfs = res.cars.filter((c) => c.dnf).sort((a, b) => (b.dnfLap ?? 0) - (a.dnfLap ?? 0));
        const leaderClock = active[0]?.totalTimeSec ?? 0;
        const sFinal = [...active, ...dnfs].map((c, idx) => ({
          ...c,
          position: idx + 1,
          gapToLeaderSec: c.dnf ? 999 : Number((c.totalTimeSec - leaderClock).toFixed(3)),
        }));
        setSprintOrder(sFinal);
        setIsRunningSprint(false);
        setAutoPlaying(false);
        setStage('SPRINT_RESULTS');
        soundFX.achievement();
        return;
      }

      const poleId = qualiGrid[0]?.driverId ?? state.player.id;
      const finalMinTyre = pCar ? Math.min(minTyreHealth, pCar.tyreHealth) : minTyreHealth;
      const { result, finalOrder: sortedFinal, penaltyLogs } = finalizeRaceResults(
        state,
        circuit,
        res.cars,
        nextHistory,
        poleId,
        {
          wasWet: wasWetRace || res.newWeather !== 'SECO',
          hadRedFlag: hadRedFlag || res.newFlag === 'VERMELHA',
          minTyreHealth: finalMinTyre,
        }
      );
      const sprintIdx = sprintOrder.findIndex((c) => c.isPlayer);
      const enrichedResult: RaceWeekendResult =
        sprintWeekend && sprintOrder.length > 0 && sprintIdx >= 0
          ? {
              ...result,
              isSprintWeekend: true,
              sprintFinishPos: sprintIdx + 1,
              sprintPoints: sprintOrder[sprintIdx].dnf ? 0 : SPRINT_POINTS[sprintIdx] ?? 0,
            }
          : result;
      if (penaltyLogs.length > 0) {
        setTicker((prev) => [...penaltyLogs.reverse(), ...prev].slice(0, 24));
      }
      if (enrichedResult.finishPos === 1 && !enrichedResult.dnf) {
        const engName = team.staff[0]?.name ?? 'Engenheiro';
        const st = getDriverStandings(state);
        const rank = Math.max(1, st.findIndex((s) => s.driver.id === state.player.id) + 1);
        const { line } = pickEngineerRadioLine(
          'vitoria',
          state.player.stats.relacaoEquipe ?? 60,
          { rank, round: state.round + 1, totalRounds: state.calendar.length },
          rngRef.current,
          { tier: state.tier, posDelta: enrichedResult.gridPos - enrichedResult.finishPos }
        );
        setTicker((prev) => [`📻 ${engName}: "${line}"`, ...prev].slice(0, 24));
      }
      setCars(sortedFinal);
      setFinalOrder(sortedFinal);
      setFinalResult(enrichedResult);
      setShowPodiumInline(enrichedResult.finishPos <= 3 && !enrichedResult.dnf);
      setAutoPlaying(false);
      timersRef.current.push(
        window.setTimeout(() => {
          setStage('RESULTS');
          soundFX.achievement();
        }, 550)
      );
      return;
    }

    const nowMs = typeof performance !== 'undefined' ? performance.now() : Date.now();
    const realCooldownOk = nowMs - lastInterruptTimeRef.current >= 3000;
    const capAndGapOk = interruptCountRef.current < 3 && nextLap - lastInterruptLapRef.current >= 4;

    if (res.duel && realCooldownOk && capAndGapOk) {
      interruptCountRef.current += 1;
      lastInterruptLapRef.current = nextLap;
      lastInterruptTimeRef.current = nowMs;
      if (state.rival && res.duel.opponentId === state.rival.driverId) {
        setRivalControversy(true);
      }
      wasAutoBeforeModalRef.current = autoPlaying;
      setAutoPlaying(false);
      setActiveDuel(res.duel);
    } else if (res.radio && realCooldownOk && capAndGapOk) {
      interruptCountRef.current += 1;
      lastInterruptLapRef.current = nextLap;
      lastInterruptTimeRef.current = nowMs;
      if (res.radio.id.startsWith('radio_two_compound_')) {
        setWarnedTwoCompound(true);
      }
      wasAutoBeforeModalRef.current = autoPlaying;
      setAutoPlaying(false);
      soundFX.radioStatic();
      setActiveRadio(res.radio);
    } else if (res.toast && !activeToast) {
      // Non-blocking tactical toast: never pauses autoplay
      soundFX.radioStatic();
      setActiveToast(res.toast);
    }
  }, [
    stage,
    activeDuel,
    activeRadio,
    activeToast,
    showPitModal,
    lap,
    totalLaps,
    circuit,
    cars,
    weather,
    flag,
    paceMode,
    ersMode,
    carSetup,
    isRunningSprint,
    sprintOrder,
    sprintWeekend,
    forecast,
    rainWarningSent,
    team,
    state,
    queuedPit,
    practiceBonus,
    qualiGrid,
    lapHistory,
    autoPlaying,
    wasWetRace,
    hadRedFlag,
    minTyreHealth,
    warnedTwoCompound,
    startReactionDeltaSec,
    trackRubber,
    finalResult,
    fuelSave,
    strategyPlan,
    stintStartLap,
    tierFeat.hasErs,
    tierFeat.hasPitStop,
    tierFeat.isKart,
  ]);

  // Autoplay interval (runs lap 1 shortly after lights out, then every delay)
  useEffect(() => {
    if (!autoPlaying || stage !== 'RACE' || activeDuel || activeRadio || showPitModal) return;
    const delay = lap === 0 ? 450 : speed === 4 ? 420 : speed === 2 ? 780 : 1250;
    const timer = setTimeout(advanceLap, delay);
    return () => clearTimeout(timer);
  }, [autoPlaying, stage, speed, lap, advanceLap, activeDuel, activeRadio, showPitModal]);

  const advanceLapRef = useRef(advanceLap);
  advanceLapRef.current = advanceLap;

  // Keyboard shortcuts (Space works in LIGHTS_OUT and RACE!)
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (stage === 'LIGHTS_OUT' && e.code === 'Space') {
        e.preventDefault();
        handlePlayerLaunchTap();
        return;
      }
      if (stage !== 'RACE') return;
      if (e.key === 'Escape' && showPitModal && !pitMiniActive) {
        setShowPitModal(false);
        if (wasAutoBeforeModalRef.current) {
          setAutoPlaying(true);
          wasAutoBeforeModalRef.current = false;
        }
        return;
      }
      if (e.code === 'Space') {
        e.preventDefault();
        if (showPitModal) {
          if (pitMiniActive) {
            handleStopPitCursor();
          } else {
            handleStartPitMiniGame();
          }
        } else {
          advanceLapRef.current();
        }
      } else if (e.key === '1') {
        setPaceMode('ATACAR');
      } else if (e.key === '2') {
        setPaceMode('NORMAL');
      } else if (e.key === '3') {
        setPaceMode('POUPAR');
      } else if (e.key.toLowerCase() === 'p') {
        if (!showPitModal && !activeDuel && !activeRadio) {
          wasAutoBeforeModalRef.current = autoPlaying;
          setAutoPlaying(false);
          setShowPitModal(true);
        }
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [stage, pitMiniActive, showPitModal, activeDuel, activeRadio, autoPlaying, handlePlayerLaunchTap]);

  const handleSkipRace = () => {
    if (finalResult || lap >= totalLaps) return;
    setAutoPlaying(false);
    let curCars = [...cars];
    let curWeather = weather;
    let curFlag = flag;
    let curRubber = trackRubber;
    const curHist = [...lapHistory];
    let curLap = lap;
    let wet = wasWetRace;
    let red = hadRedFlag;
    let minTyre = minTyreHealth;
    let pendingPit = queuedPit;

    while (curLap < totalLaps) {
      curLap += 1;
      const pCar = curCars.find((c) => c.isPlayer);
      let autoPitCompound: TireCompound | null = pendingPit?.compound ?? null;
      let autoPitStopSec: number | null = pendingPit?.stopSec ?? null;
      pendingPit = null;

      const skipStrat: SimulationStrategy = {
        ...simStrategy,
        startingCompound,
        racePace: paceMode,
        pitStrategy: isRunningSprint ? 'ZERO_STOP' : simStrategy.pitStrategy,
      };
      const decision =
        pCar && !pCar.dnf
          ? resolveAutoPlayerLapDecision({
              pCar,
              cars: curCars,
              lap: curLap,
              totalLaps,
              circuit,
              tier: state.tier,
              weather: curWeather,
              flag: curFlag,
              strategy: skipStrat,
              forecast: isRunningSprint ? undefined : forecast,
              isSprint: isRunningSprint,
              rng: rngRef.current,
            })
          : {
              pitCompound: null,
              pitTimeSec: null,
              pace: paceMode,
              ersMode,
              fuelSave: false,
            };

      if (!autoPitCompound && decision.pitCompound) {
        autoPitCompound = decision.pitCompound;
        autoPitStopSec = decision.pitTimeSec;
      }

      const res = simulateSingleLap({
        cars: curCars,
        lap: curLap,
        totalLaps,
        circuit,
        weather: curWeather,
        flag: curFlag,
        playerPace: decision.pace,
        playerErsMode: decision.ersMode,
        playerFuelSave: decision.fuelSave,
        playerTeam: team,
        playerState: state,
        pendingPitCompound: autoPitCompound,
        pendingPitTimeSec: autoPitStopSec,
        practiceBonus,
        playerSetup: carSetup,
        isSprint: isRunningSprint,
        startReactionDeltaSec: curLap === 1 ? startReactionDeltaSec : 0,
        forecast: isRunningSprint ? undefined : forecast,
        rainWarningSent: true,
        warnedTwoCompound: true,
        wasWetSoFar: wet,
        hadRedFlagSoFar: red,
        trackRubber: curRubber,
        rng: rngRef.current,
      });
      curCars = res.cars;
      curWeather = res.newWeather;
      curFlag = res.newFlag;
      if (typeof res.newTrackRubber === 'number') curRubber = res.newTrackRubber;
      if (curWeather !== 'SECO') wet = true;
      if (curFlag === 'VERMELHA') red = true;
      const updatedPCar = curCars.find((c) => c.isPlayer);
      if (updatedPCar) minTyre = Math.min(minTyre, updatedPCar.tyreHealth);

      const posRecord: Record<string, number> = {};
      curCars.forEach((c) => (posRecord[c.driverId] = c.position));
      curHist.push({ lap: curLap, positions: posRecord });
    }

    if (isRunningSprint) {
      const active = curCars.filter((c) => !c.dnf).sort((a, b) => a.totalTimeSec - b.totalTimeSec);
      const dnfs = curCars.filter((c) => c.dnf).sort((a, b) => (b.dnfLap ?? 0) - (a.dnfLap ?? 0));
      const leaderClock = active[0]?.totalTimeSec ?? 0;
      const sFinal = [...active, ...dnfs].map((c, idx) => ({
        ...c,
        position: idx + 1,
        gapToLeaderSec: c.dnf ? 999 : Number((c.totalTimeSec - leaderClock).toFixed(3)),
      }));
      setSprintOrder(sFinal);
      setIsRunningSprint(false);
      setStage('SPRINT_RESULTS');
      soundFX.achievement();
      return;
    }

    const poleId = qualiGrid[0]?.driverId ?? state.player.id;
    const { result, finalOrder: sortedFinal, penaltyLogs } = finalizeRaceResults(
      state,
      circuit,
      curCars,
      curHist,
      poleId,
      {
        wasWet: wet,
        hadRedFlag: red,
        minTyreHealth: minTyre,
      }
    );
    const playerAlreadyDnf = Boolean(cars.find((c) => c.isPlayer)?.dnf);
    const sprintIdx = sprintOrder.findIndex((c) => c.isPlayer);
    const enrichedResult: RaceWeekendResult =
      sprintWeekend && sprintOrder.length > 0 && sprintIdx >= 0
        ? {
            ...result,
            simulated: !playerAlreadyDnf,
            isSprintWeekend: true,
            sprintFinishPos: sprintIdx + 1,
            sprintPoints: sprintOrder[sprintIdx].dnf ? 0 : SPRINT_POINTS[sprintIdx] ?? 0,
          }
        : { ...result, simulated: !playerAlreadyDnf };
    if (penaltyLogs.length > 0) {
      setTicker((prev) => [...penaltyLogs.reverse(), ...prev].slice(0, 24));
    }
    const deltaPos = enrichedResult.gridPos - enrichedResult.finishPos;
    const posLine = enrichedResult.dnf
      ? `Largou em P${enrichedResult.gridPos} e abandonou (${enrichedResult.dnfReason ?? 'incidente'}).`
      : deltaPos > 0
        ? `Largou em P${enrichedResult.gridPos} e terminou em P${enrichedResult.finishPos} (+${deltaPos} posição(ões)).`
        : deltaPos < 0
          ? `Largou em P${enrichedResult.gridPos} e terminou em P${enrichedResult.finishPos} (${deltaPos} posição(ões)).`
          : `Largou e terminou em P${enrichedResult.finishPos}.`;
    const pFinal = sortedFinal.find((c) => c.isPlayer);
    const pitCount = pFinal?.pitStops ?? 0;
    const cmpList = pFinal?.compoundsUsed?.join(' → ') ?? startingCompound;
    const pitLine =
      !tierFeat.hasPitStop
        ? 'Corrida direta sem paradas nos boxes.'
        : pitCount === 0
          ? `Paradas: nenhuma (ficou com ${startingCompound}).`
          : `Paradas: ${pitCount} (${cmpList}).`;
    const incParts: string[] = [];
    if (red && tierFeat.hasSafetyCar) incParts.push('bandeira vermelha');
    if (wet) incParts.push('pista molhada');
    if (penaltyLogs.length > 0) incParts.push(`${penaltyLogs.length} punição(ões)`);
    const incLine =
      incParts.length > 0
        ? `Incidentes: ${incParts.join(' · ')}.`
        : 'Incidentes: corrida limpa, sem intervenções graves.';

    setSimSummaryLines([posLine, pitLine, incLine]);
    setMoralDelta(0);
    setTrustDelta(0);
    setTeamRelDelta(0);
    setActiveToast(null);
    setCars(sortedFinal);
    setFinalOrder(sortedFinal);
    setLap(totalLaps);
    setLapHistory(curHist);
    setQueuedPit(null);
    setFinalResult(enrichedResult);
    setShowPodiumInline(enrichedResult.finishPos <= 3 && !enrichedResult.dnf);
    setStage('RESULTS');
    soundFX.achievement();
  };

  const handleConfirmSimulateFromStart = () => {
    soundFX.click();
    setShowSimConfirm(false);
    const baseGrid =
      qualiGrid.length > 0
        ? qualiGrid
        : simulateQualifying(state, circuit, mainWeather, 'SEGURO', practiceBonus?.quali ?? 0, carSetup).grid;

    let effectiveSprintOrder = sprintOrder;
    let gridToUse: QualiEntry[] = baseGrid;
    if (sprintWeekend) {
      if (effectiveSprintOrder.length === 0) {
        const sprintCmp: TireCompound =
          sprintWeather === 'CHUVA_FORTE' ? 'CHUVA' : sprintWeather === 'GAROA' ? 'INTER' : 'MACIO';
        const { sprintOrder: sOrder } = simulateSprintQuick({
          state,
          circuit,
          grid: baseGrid,
          weather: sprintWeather,
          playerSetup: carSetup,
          playerCompound: sprintCmp,
          strategy: simStrategy,
          practiceBonus,
          seed: state.seed + state.year * 193 + state.round * 61,
        });
        effectiveSprintOrder = sOrder;
        setSprintOrder(sOrder);
      }
      gridToUse = effectiveSprintOrder.map((c) => {
        const orig = baseGrid.find((q) => q.driverId === c.driverId);
        if (orig) return orig;
        return {
          driverId: c.driverId,
          name: c.name,
          surname: c.surname,
          teamId: c.teamId,
          teamAbbr: c.abbr,
          teamColor: c.teamColor,
          isPlayer: c.isPlayer,
          q1Sec: circuit.baseLapSec,
          bestSec: circuit.baseLapSec,
          s1: 0,
          s2: 0,
          s3: 0,
        };
      });
    }

    const sim = simulateFullRaceFair({
      state,
      circuit,
      grid: gridToUse,
      weather: mainWeather,
      startingCompound: simStrategy.startingCompound,
      strategy: simStrategy,
      playerSetup: carSetup,
      practiceBonus,
      forecast,
      seed: state.seed + state.year * 541 + state.round * 89,
    });
    const sprintIdx = effectiveSprintOrder.findIndex((c) => c.isPlayer);
    const enrichedSimResult: RaceWeekendResult =
      sprintWeekend && effectiveSprintOrder.length > 0 && sprintIdx >= 0
        ? {
            ...sim.result,
            isSprintWeekend: true,
            sprintFinishPos: sprintIdx + 1,
            sprintPoints: effectiveSprintOrder[sprintIdx].dnf ? 0 : SPRINT_POINTS[sprintIdx] ?? 0,
          }
        : sim.result;

    setQualiGrid(baseGrid);
    setCars(sim.finalOrder);
    setFinalOrder(sim.finalOrder);
    setLap(mainTotalLaps);
    setLapHistory(sim.lapHistory);
    setSimSummaryLines(sim.summaryLines);
    setMoralDelta(0);
    setTrustDelta(0);
    setTeamRelDelta(0);
    setPerfectPitAchieved(false);
    setActiveToast(null);
    setActiveDuel(null);
    setActiveRadio(null);
    setFinalResult(enrichedSimResult);
    setShowPodiumInline(enrichedSimResult.finishPos <= 3 && !enrichedSimResult.dnf);
    setStage('RESULTS');
    soundFX.achievement();
  };

  const handleStartPitMiniGame = () => {
    setPitMiniActive(true);
  };

  const handleStopPitCursor = () => {
    setPitMiniActive(false);
    const distFromCenter = Math.abs(pitCursorRef.current - 50);
    const mechBonus = ((team.staff[2]?.rating ?? 75) - 70) * 0.02;
    const stopTime = Math.max(1.88, Number((2.05 + distFromCenter * 0.048 - mechBonus).toFixed(2)));
    if (stopTime < 2.1) setPerfectPitAchieved(true);
    setPitStopTimes((prev) => [...prev, stopTime]);
    setQueuedPit({ compound: selectedCompound, stopSec: stopTime });
    setShowPitModal(false);
    if (wasAutoBeforeModalRef.current) {
      setAutoPlaying(true);
      wasAutoBeforeModalRef.current = false;
    }
    setTicker((prev) => [
      `Parada agendada (${selectedCompound})! Execução estimada dos mecânicos: ${stopTime.toFixed(2)}s.`,
      ...prev,
    ]);
    soundFX.pitGun();
  };

  const handleDuelChoice = (choice: 'MOVE' | 'WAIT' | 'UNDERCUT') => {
    if (!activeDuel) return;
    const rng = rngRef.current;
    const playerCar = cars.find((c) => c.isPlayer);
    if (!playerCar) {
      setActiveDuel(null);
      if (wasAutoBeforeModalRef.current) {
        setAutoPlaying(true);
        wasAutoBeforeModalRef.current = false;
      }
      return;
    }

    let deltaSec = 0;
    let waitPreserve = false;
    let msg = '';
    if (choice === 'MOVE') {
      const skill = activeDuel.type === 'ATACAR' ? state.player.skills.ultrapassagem : state.player.skills.defesa;
      let traitBonus = 0;
      if (activeDuel.type === 'ATACAR') {
        if (state.player.traits.includes('Piloto Sem Medo')) traitBonus += 0.08;
        if (state.player.traits.includes('Frenagem Tardia')) traitBonus += 0.08;
        if (ersMode === 'ATACAR' && playerCar.ersPercent > 0) traitBonus += 0.1;
      } else if (state.player.traits.includes('Muro de Aço')) {
        traitBonus += 0.1;
      }
      const successProb =
        typeof activeDuel.estimatedSuccessPct === 'number'
          ? activeDuel.estimatedSuccessPct / 100
          : Math.min(0.9, Math.max(0.2, 0.45 + skill * 0.045 + traitBonus));
      const success = rng() < successProb;
      const winLines = [
        `Manobra limpa por dentro contra ${activeDuel.opponentName} (-1.0s)!`,
        `Você atrasou a freada e passou ${activeDuel.opponentName} com autoridade (-1.0s)!`,
        `Traçado impecável na saída de curva sobre ${activeDuel.opponentName} (-1.0s)!`,
      ];
      const failLines = [
        `${activeDuel.opponentName} fechou a porta na freada — você perdeu embalo (+1.1s).`,
        `Saída de curva destracionada disputando com ${activeDuel.opponentName} (+1.1s).`,
        `Sem espaço no contorno externo contra ${activeDuel.opponentName}, teve que aliviar (+1.1s).`,
        `Bloqueio firme de ${activeDuel.opponentName} custou tempo valioso (+1.1s).`,
      ];
      const lineIdx = Math.abs(activeDuel.lap + activeDuel.opponentName.length);
      if (success) {
        deltaSec = -1.0;
        msg = winLines[lineIdx % winLines.length];
        setMoralDelta((m) => m + 3);
      } else {
        deltaSec = 1.1;
        msg = failLines[lineIdx % failLines.length];
      }
    } else if (choice === 'WAIT') {
      deltaSec = 0.25;
      waitPreserve = true;
      msg = tierFeat.hasErs
        ? 'Você segurou o ataque, cedeu +0.25s mas preservou pneus (+3%) e bateria ERS (+10%).'
        : 'Você segurou o ataque, cedeu +0.25s mas preservou pneus (+3%).';
    } else if (tierFeat.hasPitStop) {
      setShowPitModal(true);
      setTicker((prev) => ['Estratégia de undercut acionada! Escolha seus pneus no box.', ...prev]);
      setActiveDuel(null);
      return;
    } else {
      deltaSec = 0.25;
      waitPreserve = true;
      msg = 'Você recuou para preparar o próximo ataque (+0.25s).';
    }

    setCars((prev) => {
      const updated = prev.map((c) =>
        c.isPlayer
          ? {
              ...c,
              totalTimeSec: c.totalTimeSec + deltaSec,
              tyreHealth: waitPreserve ? Math.min(100, Number((c.tyreHealth + 3).toFixed(1))) : c.tyreHealth,
              ersPercent: waitPreserve ? Math.min(100, c.ersPercent + 10) : c.ersPercent,
            }
          : c
      );
      const active = updated.filter((c) => !c.dnf).sort((a, b) => a.totalTimeSec - b.totalTimeSec);
      const dnfs = updated.filter((c) => c.dnf).sort((a, b) => (b.dnfLap ?? 0) - (a.dnfLap ?? 0));
      const leaderClock = active[0]?.totalTimeSec ?? 0;
      return [...active, ...dnfs].map((c, idx) => ({
        ...c,
        position: idx + 1,
        gapToLeaderSec: c.dnf ? 999 : Number((c.totalTimeSec - leaderClock).toFixed(3)),
      }));
    });
    setTicker((prev) => [msg, ...prev]);
    setActiveDuel(null);
    if (wasAutoBeforeModalRef.current) {
      setAutoPlaying(true);
      wasAutoBeforeModalRef.current = false;
    }
  };

  const handleRadioChoice = (opt: RadioPrompt['options'][number]) => {
    setMoralDelta((m) => m + opt.moralDelta);
    setTrustDelta((t) => t + opt.trustDelta);
    setTeamRelDelta((r) => r + opt.teamRelDelta);

    if (activeRadio?.message.includes('Mantenha a posição') && opt.action === 'PUSH_HARD') {
      setIgnoredTeamOrder(true);
    }

    if (opt.action === 'BOX_NOW') {
      setShowPitModal(true);
      setTicker((prev) => [`Rádio: "${opt.label}"`, ...prev]);
      setActiveRadio(null);
      return;
    } else if (opt.action === 'PUSH_HARD') {
      setPaceMode('ATACAR');
    } else if (opt.action === 'SAVE_MODE') {
      setPaceMode('POUPAR');
    } else if (opt.action === 'HOLD_POS') {
      setPaceMode('POUPAR');
    }

    setTicker((prev) => [`Rádio: "${opt.label}"`, ...prev]);
    setActiveRadio(null);
    if (wasAutoBeforeModalRef.current) {
      setAutoPlaying(true);
      wasAutoBeforeModalRef.current = false;
    }
  };

  const handleToastAction = (opt: RadioPrompt['options'][number]) => {
    setMoralDelta((m) => m + opt.moralDelta);
    setTrustDelta((t) => t + opt.trustDelta);
    setTeamRelDelta((r) => r + opt.teamRelDelta);

    if (activeToast?.kind === 'TEAM_ORDER' && opt.action === 'PUSH_HARD') {
      setIgnoredTeamOrder(true);
    }
    if (opt.action === 'BOX_NOW') {
      wasAutoBeforeModalRef.current = autoPlaying;
      setAutoPlaying(false);
      setShowPitModal(true);
    } else if (opt.action === 'PUSH_HARD') {
      setPaceMode('ATACAR');
    } else if (opt.action === 'HOLD_POS') {
      setPaceMode('POUPAR');
    }
    setTicker((prev) => [`${activeToast?.sender ?? 'Rádio'}: "${opt.label}"`, ...prev]);
    setActiveToast(null);
    soundFX.click();
  };

  const canOrderSwap = useMemo(() => {
    if (swapOrderUsed || isRunningSprint || stage !== 'RACE' || lap >= totalLaps) return null;
    if (state.player.role !== 'Primeiro Piloto' && !state.player.isTeamOwner) return null;
    const pIdx = cars.findIndex((c) => c.isPlayer);
    if (pIdx <= 0) return null;
    const pCar = cars[pIdx];
    const ahead = cars[pIdx - 1];
    if (!pCar || !ahead || pCar.dnf || ahead.dnf || ahead.teamId !== pCar.teamId) return null;
    return ahead;
  }, [cars, isRunningSprint, lap, stage, state.player.isTeamOwner, state.player.role, swapOrderUsed, totalLaps]);

  const handleRadioCommand = (command: RadioCommandId) => {
    const pCar = cars.find((c) => c.isPlayer);
    if (!pCar || pCar.dnf || lap >= totalLaps) return;

    let nextFuelSave = fuelSave;
    let nextPlan = strategyPlan;

    if (command === 'PUSH') {
      setPaceMode('ATACAR');
      setFuelSave(false);
      nextFuelSave = false;
    } else if (command === 'SAVE_TYRES') {
      setPaceMode('POUPAR');
    } else if (command === 'SAVE_FUEL') {
      nextFuelSave = !fuelSave;
      setFuelSave(nextFuelSave);
    } else if (command === 'CYCLE_PLAN') {
      nextPlan = strategyPlan === 'A' ? 'B' : strategyPlan === 'B' ? 'C' : 'A';
      setStrategyPlan(nextPlan);
    } else if (command === 'ERS_SAVE' && tierFeat.hasErs) {
      setErsMode('COLHER');
    } else if (command === 'ERS_ATTACK' && tierFeat.hasErs && pCar.ersPercent > 0) {
      setErsMode('ATACAR');
    } else if (command === 'BOX_NOW' && tierFeat.hasPitStop) {
      wasAutoBeforeModalRef.current = autoPlaying;
      setAutoPlaying(false);
      setShowPitModal(true);
    }

    const engName = team.staff[0]?.name ?? 'Engenheiro';
    const exchange = buildDriverCommandExchange({
      command,
      lap,
      totalLaps,
      playerCar: pCar,
      cars,
      engineerName: engName,
      flag,
      weather,
      forecast: isRunningSprint ? undefined : forecast,
      hasPitStop: tierFeat.hasPitStop,
      hasErs: tierFeat.hasErs,
      isKart: tierFeat.isKart,
      nextFuelSave,
      nextStrategyPlan: nextPlan,
      stintAge: Math.max(0, lap - (stintStartLap[pCar.driverId] ?? 0)),
    });

    soundFX.radioStatic();
    setFeedEvents((prev) => [
      {
        id: exchange.engineerReply.id,
        lap: exchange.engineerReply.lap,
        kind: 'RADIO' as const,
        sender: exchange.engineerReply.senderName,
        speaker: 'ENGENHEIRO' as const,
        urgency: exchange.engineerReply.urgency,
        text: exchange.engineerReply.text,
        teamColor: team.primaryColor,
      },
      {
        id: exchange.pilotMessage.id,
        lap: exchange.pilotMessage.lap,
        kind: 'RADIO' as const,
        sender: exchange.pilotMessage.senderName,
        speaker: 'PILOTO' as const,
        urgency: 'low' as const,
        text: exchange.pilotMessage.text,
        teamColor: team.primaryColor,
      },
      ...prev,
    ].slice(0, 60));
    setTicker((prev) => [
      `📻 ${exchange.engineerReply.senderName}: "${exchange.engineerReply.text}"`,
      `🎙️ ${exchange.pilotMessage.senderName}: "${exchange.pilotMessage.text}"`,
      ...prev,
    ].slice(0, 24));
  };

  const handleOrderSwap = () => {
    const mate = canOrderSwap;
    if (!mate) return;
    const currentRel = Math.max(0, Math.min(100, (state.teammateRel ?? 65) + teammateRelDelta));
    const res = evaluateTeamSwapOrder({
      teammateRel: currentRel,
      isOwner: state.player.isTeamOwner,
      seed: state.seed + state.year * 53 + state.round * 19 + lap * 7,
    });
    setSwapOrderUsed(true);
    setTeammateRelDelta((d) => d + res.teammateRelDelta);
    setTeamRelDelta((r) => r + res.teamRelDelta);
    setSwapOrderEvent({
      outcome: res.accepted ? 'accepted' : 'refused',
      teammateId: mate.driverId,
      teammateName: mate.name,
      lap,
    });

    if (res.accepted) {
      setCars((prev) => {
        const next = prev.map((c) => ({ ...c }));
        const pIdx = next.findIndex((c) => c.isPlayer);
        const mIdx = next.findIndex((c) => c.driverId === mate.driverId);
        if (pIdx >= 0 && mIdx >= 0 && next[mIdx].totalTimeSec <= next[pIdx].totalTimeSec) {
          const tMate = next[mIdx].totalTimeSec;
          next[pIdx].totalTimeSec = Math.max(0, tMate - 0.18);
          next[mIdx].totalTimeSec = tMate + 0.18;
        }
        const active = next.filter((c) => !c.dnf).sort((a, b) => a.totalTimeSec - b.totalTimeSec);
        const dnfs = next.filter((c) => c.dnf).sort((a, b) => (b.dnfLap ?? 0) - (a.dnfLap ?? 0));
        const leader = active[0]?.totalTimeSec ?? 0;
        return [...active, ...dnfs].map((c, idx) => ({
          ...c,
          position: idx + 1,
          gapToLeaderSec: c.dnf ? 999 : Number((c.totalTimeSec - leader).toFixed(3)),
        }));
      });
      setTicker((prev) => [`Ordem de Equipe (V${lap}): ${mate.surname} abriu passagem! ${res.quote}`, ...prev]);
    } else {
      setTicker((prev) => [`RECUSA! (V${lap}): ${mate.surname} recusou ceder a posição! ${res.quote}`, ...prev]);
    }
    soundFX.click();
  };

  // Initial/per-lap SVG car coordinates from precomputed track geometry (zero DOM getPointAtLength)
  const carDots = useMemo(() => {
    if (!trackCache || cars.length === 0) return [];
    const leaderTime = cars[0]?.totalTimeSec ?? 0;
    const progress = lapProgressRef.current;
    return cars.map((c, idx) => {
      if (c.dnf) return null;
      const gapOffset = Math.min(0.82, Math.max(0, c.totalTimeSec - leaderTime) * 0.012);
      const frac = (((progress - gapOffset - idx * 0.006) % 1) + 1) % 1;
      const pt = interpolateTrackPoint(trackCache, frac);
      return {
        car: c,
        x: pt.x,
        y: pt.y,
      };
    });
  }, [cars, trackCache]);

  const playerCar = cars.find((c) => c.isPlayer);
  const fastestLapCarId = useMemo(() => {
    let bestId = '';
    let best = 9999;
    cars.forEach((c) => {
      if (!c.dnf && c.bestLapSec < best) {
        best = c.bestLapSec;
        bestId = c.driverId;
      }
    });
    return bestId;
  }, [cars]);

  return (
    <div className={`min-h-screen bg-[#08090C] text-white p-3 sm:p-6 ${shakeScreen ? 'animate-shake' : ''}`}>
      <div className="max-w-[1440px] mx-auto">
        {/* Top Weekend Header */}
        <div className="pb-3.5 mb-4 sm:mb-5 border-b border-white/[0.09] flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <TeamBadge team={team} size="md" />
            <div className="min-w-0">
              <div className="flex items-center gap-2 text-xs text-slate-400">
                <span>Etapa {state.round + 1}/{state.calendar.length}</span>
                <span>·</span>
                <span className="truncate">{circuit.name}</span>
              </div>
              <h2 className="font-display text-3xl font-medium text-white leading-tight">
                {circuit.flag} {eventTitle}
              </h2>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 text-xs">
            {sprintWeekend && (
              <span className="px-2.5 py-1.5 rounded-full bg-white/[0.08] text-white border border-white/20 font-bold">
                {isRunningSprint ? 'CORRIDA SPRINT' : 'FIM DE SEMANA SPRINT'}
              </span>
            )}
            {setupLocked && (
              <span className="px-2.5 py-1.5 rounded-full bg-white/[0.06] text-slate-300 border border-white/15 flex items-center gap-1 font-semibold">
                <Lock className="w-3.5 h-3.5" />
                Parc Fermé
              </span>
            )}
            <div className="flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-white/[0.05] border border-white/10">
              {WEATHER_LABEL[weather].icon}
              <span className="font-medium">{WEATHER_LABEL[weather].text}</span>
            </div>
            {stage === 'RACE' && (
              <>
                <div className="px-3 py-1.5 rounded-lg bg-white/[0.06] border border-white/10 font-mono-num font-bold whitespace-nowrap">
                  V{lap}/{totalLaps}
                </div>
                <div
                  className={`px-3 py-1.5 rounded-lg font-display text-sm font-bold tracking-wide whitespace-nowrap ${
                    flag === 'VERDE'
                      ? 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/30'
                      : flag === 'VERMELHA'
                        ? 'bg-red-600/25 text-red-200 border border-red-500/50'
                        : 'bg-amber-500/20 text-amber-200 border border-amber-400/45'
                  }`}
                >
                  {flag === 'SC' ? 'SAFETY CAR' : flag === 'VSC' ? 'VSC' : `BANDEIRA ${flag}`}
                </div>
              </>
            )}
            {onToggleSound && (
              <button
                type="button"
                onClick={onToggleSound}
                aria-label={soundEnabled ? 'Silenciar áudio' : 'Ativar áudio'}
                className="min-w-[40px] min-h-[40px] rounded-full bg-white/[0.06] hover:bg-white/[0.12] border border-white/10 flex items-center justify-center text-slate-200 cursor-pointer"
                title={soundEnabled ? 'Silenciar áudio' : 'Ativar áudio'}
              >
                {soundEnabled ? <Volume2 className="w-4 h-4" /> : <VolumeX className="w-4 h-4 text-slate-400" />}
              </button>
            )}
          </div>
        </div>

        {/* ==================== 1. SINGLE-SCREEN QUALI & OPTIONAL SETUP ==================== */}
        {stage === 'QUALI_SETUP' && (
          <div className="apex-slide-up apex-card p-5 sm:p-7 max-w-4xl mx-auto space-y-5">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <span className="text-xs text-slate-400 font-medium">
                  Classificação · Decisão Única
                </span>
                <h3 className="font-display text-3xl font-extrabold text-white mt-0.5">
                  Configure a Volta e o Pneu
                </h3>
                <p className="text-xs text-slate-300 mt-1 flex items-center gap-1.5">
                  <CloudRain className="w-3.5 h-3.5 text-slate-200 shrink-0" />
                  <span>{forecast.headline}</span>
                </p>
              </div>
              {onCancel && (
                <button
                  type="button"
                  onClick={onCancel}
                  className="min-h-[44px] px-4 py-2 rounded-lg bg-white/5 hover:bg-white/10 active:scale-[0.97] text-xs font-semibold text-slate-200 cursor-pointer"
                >
                  Voltar ao paddock
                </button>
              )}
            </div>

            {/* Primary Quali Choices (1 screen) */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {/* Risk */}
              <div className="p-4 rounded-xl bg-black/30 border border-white/10 space-y-2.5">
                <span className="text-xs font-medium text-slate-400 block">
                  1. Ritmo da Volta
                </span>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setQualiRisk('SEGURO')}
                    className={`min-h-[76px] p-3 rounded-lg border text-left active:scale-[0.98] cursor-pointer ${
                      qualiRisk === 'SEGURO'
                        ? 'bg-emerald-500/15 border-emerald-400/60 text-white'
                        : 'bg-white/[0.03] border-white/10 text-slate-300'
                    }`}
                  >
                    <Shield className="w-4 h-4 text-emerald-400 mb-1.5" />
                    <div className="text-sm font-bold">Volta Segura</div>
                    <div className="text-xs text-slate-300">Sem risco de erro</div>
                  </button>
                  <button
                    type="button"
                    onClick={() => setQualiRisk('ARRISCADO')}
                    className={`min-h-[76px] p-3 rounded-lg border text-left active:scale-[0.98] cursor-pointer ${
                      qualiRisk === 'ARRISCADO'
                        ? 'bg-red-600/20 border-red-400/60 text-white'
                        : 'bg-white/[0.03] border-white/10 text-slate-300'
                    }`}
                  >
                    <Flame className="w-4 h-4 text-red-400 mb-1.5" />
                    <div className="text-sm font-bold">Arriscada</div>
                    <div className="text-xs text-slate-300">Até -0.36s ou erro</div>
                  </button>
                </div>
              </div>

              {/* Release timing */}
              <div className="p-4 rounded-xl bg-black/30 border border-white/10 space-y-2.5">
                <span className="text-xs font-medium text-slate-400 block">
                  2. Momento de Sair
                </span>
                <div className="grid grid-cols-3 gap-2">
                  {(
                    [
                      ['INICIO', 'Início', 'Pista limpa'],
                      ['LIMPA', 'Janela', 'Equilíbrio'],
                      ['FINAL', 'Final', '+Aderência / tráfego'],
                    ] as const
                  ).map(([val, lbl, sub]) => (
                    <button
                      key={val}
                      type="button"
                      onClick={() => setReleaseTiming(val)}
                      className={`min-h-[76px] p-2.5 rounded-lg border text-left active:scale-[0.98] cursor-pointer ${
                        releaseTiming === val
                          ? 'bg-white/15 border-white text-white'
                          : 'bg-white/[0.03] border-white/10 text-slate-300'
                      }`}
                    >
                      <div className="text-xs font-bold">{lbl}</div>
                      <div className="text-xs text-slate-400 mt-1 leading-tight">{sub}</div>
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {/* Starting tire selector (main race) */}
            <div className="p-4 rounded-xl bg-black/30 border border-white/10 flex flex-wrap items-center justify-between gap-3">
              <div>
                <div className="text-xs font-medium text-slate-400">
                  {tierFeat.hasPitStop ? '3. Pneu de Largada (Prova Principal)' : '3. Pneu da Etapa'}
                </div>
                <div className="text-xs text-slate-300 mt-0.5">
                  {tierFeat.hasTwoCompoundRule && mainWeather === 'SECO'
                    ? 'Obrigatório usar 2 compostos secos diferentes (+20s se descumprir).'
                    : `Clima previsto: ${WEATHER_LABEL[mainWeather].text} · ${forecast.headline}`}
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {(mainWeather === 'CHUVA_FORTE'
                  ? (['CHUVA'] as TireCompound[])
                  : mainWeather === 'GAROA'
                    ? (['INTER'] as TireCompound[])
                    : tierFeat.hasPitStop
                      ? (['MACIO', 'MEDIO', 'DURO'] as TireCompound[])
                      : (['MEDIO'] as TireCompound[])
                ).map((cmp) => {
                  const meta = COMPOUND_META[cmp];
                  const active = mainStartingCompound === cmp;
                  return (
                    <button
                      key={cmp}
                      type="button"
                      onClick={() => {
                        setMainStartingCompound(cmp);
                        setStartingCompound(cmp);
                      }}
                      className={`min-h-[44px] px-3.5 py-2 rounded-lg border text-xs font-semibold flex items-center gap-2 active:scale-[0.97] cursor-pointer ${
                        active ? 'bg-white/15 border-white text-white' : 'bg-white/[0.03] border-white/10 text-slate-300'
                      }`}
                    >
                      <span
                        className="w-5 h-5 rounded-full flex items-center justify-center text-xs font-bold text-black"
                        style={{ backgroundColor: meta.color }}
                      >
                        {meta.short}
                      </span>
                      {meta.label}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Optional collapsible Setup & Practice Focus (zero mandatory click!) */}
            <div className="rounded-xl border border-white/10 bg-white/[0.02] overflow-hidden">
              <button
                type="button"
                onClick={() => setShowSetupDrawer((v) => !v)}
                className="w-full min-h-[46px] px-4 py-2.5 flex items-center justify-between text-xs font-semibold text-slate-200 hover:bg-white/[0.04] cursor-pointer"
              >
                <span className="flex items-center gap-2">
                  <SlidersHorizontal className="w-4 h-4" style={{ color: team.primaryColor }} />
                  Ajustar Setup &amp; Foco (Opcional) · Foco atual: {practiceChoice}
                </span>
                <span className="text-slate-400">{showSetupDrawer ? 'Ocultar' : 'Abrir'}</span>
              </button>

              {showSetupDrawer && (
                <div className="p-4 border-t border-white/10 space-y-4">
                  {shouldShowHint('setup') && (
                    <div className="px-3 py-2 rounded-lg bg-white/[0.08] border border-white/20 flex items-center justify-between gap-2 text-xs text-slate-200">
                      <span>Ajuste os 3 sliders e teste: quanto maior a confiança no engenheiro, mais preciso e direcional fica o feedback.</span>
                      <button
                        type="button"
                        onClick={() => dismissHint('setup')}
                        className="shrink-0 font-bold underline cursor-pointer"
                      >
                        Entendi
                      </button>
                    </div>
                  )}

                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap gap-1.5">
                      {(
                        [
                          ['SETUP', 'Ritmo', Wrench],
                          ['PNEUS', 'Pneus', Timer],
                          ['QUALI', 'Quali', Zap],
                        ] as const
                      ).map(([prog, lbl, Icon]) => (
                        <button
                          key={prog}
                          type="button"
                          onClick={() => handleSelectPractice(prog)}
                          className={`min-h-[38px] px-3 rounded-lg text-xs font-semibold border flex items-center gap-1.5 cursor-pointer ${
                            practiceChoice === prog
                              ? 'bg-white/15 border-white text-white'
                              : 'bg-white/[0.03] border-white/10 text-slate-300'
                          }`}
                        >
                          <Icon className="w-3.5 h-3.5" /> {lbl}
                        </button>
                      ))}
                    </div>
                    <button
                      type="button"
                      disabled={setupLocked}
                      onClick={handleTestSetup}
                      className="min-h-[38px] px-3.5 rounded-lg bg-white/10 hover:bg-white/20 text-xs font-semibold text-white cursor-pointer"
                    >
                      Testar Acerto ({setupTestCount}) · Conf. {engTrust}
                    </button>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                    {(
                      [
                        ['wing', 'Asa', 'Reta', 'Curva'],
                        ['suspension', 'Suspensão', 'Macia', 'Dura'],
                        ['brake', 'Freio', 'Diant.', 'Tras.'],
                      ] as const
                    ).map(([key, title, leftLbl, rightLbl]) => {
                      const fb = setupFeedback?.[key];
                      const dir = setupDirections[key];
                      const fbCls =
                        fb === 'no ponto'
                          ? 'text-emerald-300 bg-emerald-500/15 border-emerald-500/35'
                          : fb === 'perto'
                            ? 'text-white bg-white/[0.08] border-white/20'
                            : 'text-red-300 bg-white/[0.08] border-white/20';
                      return (
                        <div key={key} className="p-3 rounded-lg bg-black/30 border border-white/10 space-y-1.5">
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-xs font-semibold text-white">{title}</span>
                            {fb && (
                              <span className={`text-xs font-bold px-2 py-0.5 rounded border capitalize ${fbCls}`}>
                                {fb}
                              </span>
                            )}
                          </div>
                          {dir && (
                            <span className="text-xs font-mono text-slate-200 block">{dir}</span>
                          )}
                          <input
                            type="range"
                            min={0}
                            max={100}
                            step={2}
                            disabled={setupLocked}
                            value={carSetup[key]}
                            aria-label={title}
                            onChange={(e) =>
                              setCarSetup((prev) => ({ ...prev, [key]: Number(e.target.value) }))
                            }
                            className="w-full accent-[#E10600] cursor-pointer h-7"
                          />
                          <div className="flex items-center justify-between text-xs text-slate-400">
                            <span>{leftLbl}</span>
                            <span>{rightLbl}</span>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>

            <div className="flex flex-col sm:flex-row gap-2.5">
              <button
                type="button"
                onClick={handleRunQuali}
                className="flex-1 min-h-[52px] px-6 py-3.5 rounded-xl text-white font-display text-xl font-medium tracking-wide flex items-center justify-center gap-2 shadow-xl active:scale-[0.98] cursor-pointer"
                style={{ backgroundColor: team.primaryColor }}
              >
                <Zap className="w-5 h-5" />
                Classificar
              </button>
              <button
                type="button"
                onClick={() => setShowSimConfirm(true)}
                className="min-h-[52px] px-5 py-3.5 rounded-xl bg-white/10 hover:bg-white/15 border border-white/15 text-slate-200 font-semibold text-sm flex items-center justify-center gap-2 active:scale-[0.98] cursor-pointer"
              >
                <FastForward className="w-4 h-4" />
                Simular corrida
              </button>
            </div>
          </div>
        )}

        {/* ==================== 2. QUALI RESULT (SHORT SKIPPABLE REVEAL) ==================== */}
        {stage === 'QUALI_RESULT' && (
          <div className="apex-slide-up apex-card p-5 sm:p-7 max-w-4xl mx-auto space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <span className="text-xs text-slate-400 font-medium">
                  Grid Oficial · {qualiReleaseNote}
                </span>
                <h3 className="font-display text-3xl font-extrabold text-white mt-0.5">
                  {qualiRevealPct < 100
                    ? `Calculando Q1/Q2/Q3... (${qualiRevealPct}%)`
                    : (() => {
                        const pIdx = qualiGrid.findIndex((g) => g.isPlayer);
                        return pIdx === 0 ? 'POLE POSITION!' : `Você larga em P${pIdx + 1}`;
                      })()}
                </h3>
                {qualiErrorMsg && qualiRevealPct >= 100 && (
                  <p className="text-xs text-white mt-1">{qualiErrorMsg}</p>
                )}
              </div>

              {qualiRevealPct < 100 ? (
                <button
                  type="button"
                  onClick={() => {
                    clearAllTimers();
                    setQualiRevealPct(100);
                  }}
                  className="min-h-[44px] px-4 rounded-lg bg-white/10 hover:bg-white/20 text-xs font-semibold text-white cursor-pointer"
                >
                  Pular animação
                </button>
              ) : sprintWeekend ? (
                <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto">
                  <button
                    type="button"
                    onClick={handleSimulateSprintQuick}
                    className="flex-1 sm:flex-initial min-h-[48px] px-5 py-3 rounded-lg text-white font-semibold text-sm flex items-center justify-center gap-2 active:scale-[0.97] cursor-pointer"
                    style={{ backgroundColor: team.primaryColor }}
                  >
                    <FastForward className="w-4 h-4" />
                    Simular Sprint (Padrão)
                  </button>
                  <button
                    type="button"
                    onClick={() => startLightsOut(true)}
                    className="flex-1 sm:flex-initial min-h-[48px] px-5 py-3 rounded-lg bg-white/10 hover:bg-white/20 border border-white/20 text-white font-semibold text-sm flex items-center justify-center gap-2 active:scale-[0.97] cursor-pointer"
                  >
                    <Flag className="w-4 h-4" />
                    Correr Sprint ({sprintTotalLaps}v)
                  </button>
                </div>
              ) : (
                <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto">
                  <button
                    type="button"
                    onClick={() => startLightsOut(false)}
                    className="flex-1 sm:flex-initial min-h-[48px] px-7 py-3 rounded-lg text-white font-semibold text-sm flex items-center justify-center gap-2 active:scale-[0.97] cursor-pointer"
                    style={{ backgroundColor: team.primaryColor }}
                  >
                    <Flag className="w-4 h-4" />
                    Largar
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowSimConfirm(true)}
                    className="flex-1 sm:flex-initial min-h-[48px] px-5 py-3 rounded-lg bg-white/10 hover:bg-white/15 border border-white/15 text-slate-200 font-semibold text-sm flex items-center justify-center gap-2 active:scale-[0.97] cursor-pointer"
                  >
                    <FastForward className="w-4 h-4" />
                    Simular corrida
                  </button>
                </div>
              )}
            </div>

            {/* Compact animated reveal bar */}
            {qualiRevealPct < 100 && (
              <div className="h-2 rounded-full bg-white/10 overflow-hidden">
                <div
                  className="h-full transition-all duration-200"
                  style={{ width: `${qualiRevealPct}%`, backgroundColor: team.primaryColor }}
                />
              </div>
            )}

            <div className="rounded-xl border border-white/10 bg-black/25 divide-y divide-white/[0.08] max-h-[380px] overflow-y-auto">
              {qualiGrid
                .slice(0, Math.max(1, Math.ceil((qualiGrid.length * qualiRevealPct) / 100)))
                .map((q, idx) => (
                  <div
                    key={q.driverId}
                    className={`flex items-center justify-between px-4 py-2.5 gap-3 ${
                      q.isPlayer ? 'bg-white/[0.1]' : ''
                    }`}
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <span className="font-mono-num text-[13px] font-bold w-7 text-slate-300 shrink-0">
                        P{idx + 1}
                      </span>
                      <span className="w-1.5 h-5 rounded-full shrink-0" style={{ backgroundColor: q.teamColor }} />
                      <div className="min-w-0">
                        <div className="text-sm font-semibold text-white truncate">
                          {q.name}{' '}
                          {q.isPlayer && (
                            <span className="text-xs font-bold" style={{ color: team.primaryColor }}>
                              · VOCÊ
                            </span>
                          )}
                        </div>
                        <div className="text-xs text-slate-400 font-mono-num">
                          {q.teamAbbr} · {q.eliminatedIn ? `Caiu ${q.eliminatedIn}` : 'Q3'}
                        </div>
                      </div>
                    </div>
                    <div className="font-mono-num text-[13px] font-bold text-white shrink-0">
                      {formatLapTime(q.bestSec)}
                    </div>
                  </div>
                ))}
            </div>
          </div>
        )}

        {/* ==================== 3.5. SPRINT RESULTS (SETS MAIN RACE GRID) ==================== */}
        {stage === 'SPRINT_RESULTS' && sprintOrder.length > 0 && (
          <div className="apex-slide-up apex-hero-card p-5 sm:p-8 max-w-5xl mx-auto">
            <div className="flex flex-wrap items-center justify-between gap-4 mb-5">
              <div>
                <span className="text-xs font-medium text-white">
                  Corrida Sprint Concluída · {sprintTotalLaps} voltas · Pontos 8–1
                </span>
                <h3 className="font-display text-3xl sm:text-4xl font-extrabold text-white mt-0.5">
                  Grid Oficial da Corrida Principal Definido!
                </h3>
                <p className="text-sm text-slate-300 mt-1">
                  Os 8 primeiros somam pontos no campeonato de pilotos e construtores. A ordem abaixo define a largada de domingo.
                </p>
              </div>
              <button
                type="button"
                onClick={() => startLightsOut(false, buildMainGridFromSprint(sprintOrder))}
                className="w-full sm:w-auto min-h-[48px] px-6 py-3 rounded-lg text-white font-semibold text-sm flex items-center justify-center gap-2 active:scale-[0.97] cursor-pointer"
                style={{ backgroundColor: team.primaryColor }}
              >
                <Flag className="w-4 h-4" />
                Ir para a Corrida Principal ({mainTotalLaps}v)
              </button>
            </div>

            <div className="rounded-xl border border-white/10 bg-black/30 divide-y divide-white/[0.08] max-h-[380px] overflow-y-auto">
              {sprintOrder.map((c, idx) => {
                const sPts = c.dnf ? 0 : SPRINT_POINTS[idx] ?? 0;
                return (
                  <div
                    key={c.driverId}
                    className={`flex items-center justify-between px-4 py-3 gap-3 ${
                      c.isPlayer ? 'bg-white/[0.1]' : ''
                    }`}
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <span className="font-mono-num text-sm font-bold w-8 text-slate-300">P{idx + 1}</span>
                      <span className="w-1.5 h-6 rounded-full shrink-0" style={{ backgroundColor: c.teamColor }} />
                      <div className="min-w-0">
                        <div className="text-sm font-semibold text-white truncate">
                          {c.name} {c.isPlayer && <span className="text-xs font-bold" style={{ color: team.primaryColor }}>· VOCÊ</span>}
                        </div>
                        <div className="text-xs text-slate-400">
                          {c.dnf ? `Abandono (${c.dnfReason})` : idx === 0 ? 'Vencedor da Sprint' : formatGapToLeader(c)}
                        </div>
                      </div>
                    </div>
                    <div className="font-mono-num text-sm font-bold text-emerald-400 shrink-0">
                      {sPts > 0 ? `+${sPts} pts` : '—'}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* ==================== 4. INTERACTIVE LIGHTS OUT ==================== */}
        {stage === 'LIGHTS_OUT' && (
          <div className="apex-card p-8 sm:p-10 max-w-2xl mx-auto text-center my-6 space-y-6">
            <p className="text-xs font-medium text-slate-400">
              {isRunningSprint ? 'Largada Sprint (isolada)' : 'Largada'} · {eventTitle}
            </p>
            <div className="inline-flex items-center gap-3 sm:gap-4 px-6 sm:px-8 py-5 rounded-3xl bg-black/80 border border-white/15 shadow-2xl">
              {[1, 2, 3, 4, 5].map((n) => {
                const lit = !lightsGoneOut && lightsCount >= n;
                return (
                  <div
                    key={n}
                    className="w-9 h-9 sm:w-12 sm:h-12 rounded-full border-2 border-white/15 transition-all duration-100"
                    style={{
                      backgroundColor: lit ? '#E10600' : '#1A1C22',
                      boxShadow: lit ? '0 0 26px #E10600' : 'none',
                    }}
                  />
                );
              })}
            </div>

            <div className="space-y-1">
              <h3 className="font-display text-3xl sm:text-4xl font-extrabold text-white">
                {reactionBanner
                  ? reactionBanner
                  : lightsGoneOut
                    ? 'AGORA! TOQUE PARA LARGAR!'
                    : 'Aguarde as luzes apagarem...'}
              </h3>
              {!reactionBanner && (
                <p className="text-xs text-slate-400">
                  Toque rápido após apagar = bônus de largada. Antes de apagar = saída do pit lane.
                </p>
              )}
            </div>

            <div className="flex flex-wrap items-center justify-center gap-3">
              <button
                type="button"
                disabled={Boolean(reactionBanner)}
                onClick={handlePlayerLaunchTap}
                className={`min-h-[56px] px-10 rounded-xl font-display text-2xl font-medium tracking-wide active:scale-[0.95] transition-colors cursor-pointer disabled:opacity-50 ${
                  lightsGoneOut
                    ? 'bg-emerald-500 text-black shadow-[0_0_24px_rgba(16,185,129,0.5)]'
                    : 'bg-red-600/85 hover:bg-red-600 text-white'
                }`}
              >
                {lightsGoneOut ? 'LARGAR! (ESPAÇO)' : 'LARGAR'}
              </button>
              <button
                type="button"
                onClick={handleSkipLightsOut}
                className="min-h-[56px] px-5 rounded-xl bg-white/10 hover:bg-white/15 text-xs font-semibold text-slate-200 active:scale-[0.97] cursor-pointer"
              >
                Pular largada
              </button>
            </div>
          </div>
        )}

        {/* ==================== 5. LIVE BROADCAST RACE ==================== */}
        {stage === 'RACE' && (() => {
          const effectiveFeed: RaceFeedEntry[] =
            feedEvents.length > 0
              ? feedEvents
              : ticker.map((line, idx) => classifyFeedLine(line, Math.max(0, lap - idx), team.primaryColor));
          const latestRadioOrFlag = effectiveFeed.find(
            (e) => e.kind === 'RADIO' || e.kind === 'FLAG' || e.kind === 'INCIDENT'
          ) ?? effectiveFeed[0];

          const pIdx = cars.findIndex((c) => c.isPlayer);
          const carAhead = pIdx > 0 ? cars[pIdx - 1] : null;
          const carBehind = pIdx >= 0 && pIdx < cars.length - 1 ? cars[pIdx + 1] : null;
          const gapAhead =
            carAhead && !carAhead.dnf && playerCar
              ? `${Math.max(0, playerCar.totalTimeSec - carAhead.totalTimeSec).toFixed(2)}s`
              : 'LÍDER';
          const gapBehind =
            carBehind && !carBehind.dnf && playerCar
              ? `+${Math.max(0, carBehind.totalTimeSec - playerCar.totalTimeSec).toFixed(2)}s`
              : '—';
          const stintOf = (dId: string) => Math.max(0, lap - (stintStartLap[dId] ?? 0));
          const estPitLoss = flag === 'SC' || flag === 'VSC' ? 11.0 : 21.0;
          const projectedPos = playerCar
            ? cars.filter((c) => !c.dnf && !c.isPlayer && c.totalTimeSec < playerCar.totalTimeSec + estPitLoss).length + 1
            : 1;
          const last3 = playerRecentLaps.slice(-3);
          const lastLapSec = last3[last3.length - 1];
          const bestLapSec = playerCar && playerCar.bestLapSec < 900 ? playerCar.bestLapSec : undefined;

          const desktopControls = (
            <div className="hidden lg:flex px-3.5 pb-3.5 pt-2.5 border-t border-white/[0.08] flex-col gap-2.5 bg-[#0B0E14]">
              <div className="flex flex-wrap items-center justify-between gap-2.5">
                <div className="flex items-center gap-1.5">
                  {(
                    [
                      ['ATACAR', 'Atacar (1)', 'bg-red-600 text-white'],
                      ['NORMAL', 'Normal (2)', 'bg-white text-[#08090C]'],
                      ['POUPAR', 'Poupar (3)', 'bg-emerald-600 text-white'],
                    ] as const
                  ).map(([mode, label, activeCls]) => (
                    <button
                      key={mode}
                      type="button"
                      disabled={Boolean(playerCar?.dnf) || lap >= totalLaps}
                      onClick={() => setPaceMode(mode)}
                      className={`min-h-[40px] px-3.5 rounded-lg text-xs font-semibold transition-all active:scale-[0.97] disabled:opacity-40 cursor-pointer whitespace-nowrap ${
                        paceMode === mode ? activeCls : 'bg-white/5 text-slate-300 hover:bg-white/10'
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>

                {tierFeat.hasErs && (
                  <div className="flex items-center gap-1 bg-white/[0.03] border border-white/10 p-1 rounded-lg">
                    <span className="text-xs font-semibold text-slate-300 px-2 flex items-center gap-1 whitespace-nowrap">
                      <BatteryCharging className="w-3.5 h-3.5" />
                      ERS
                    </span>
                    {(
                      [
                        ['COLHER', 'Colher', 'bg-emerald-600 text-white'],
                        ['NEUTRO', 'Neutro', 'bg-white text-[#08090C]'],
                        ['ATACAR', 'Atacar', 'bg-[var(--team-accent)] text-white'],
                      ] as const
                    ).map(([mode, label, activeCls]) => {
                      const emptyBlock = mode === 'ATACAR' && (playerCar?.ersPercent ?? 0) <= 0;
                      return (
                        <button
                          key={mode}
                          type="button"
                          disabled={Boolean(playerCar?.dnf) || lap >= totalLaps || emptyBlock}
                          onClick={() => setErsMode(mode)}
                          className={`min-h-[34px] px-2.5 rounded-md text-xs font-semibold active:scale-[0.97] disabled:opacity-40 cursor-pointer whitespace-nowrap ${
                            ersMode === mode ? activeCls : 'text-slate-300 hover:bg-white/10'
                          }`}
                        >
                          {label}
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>

              <div className="flex flex-wrap items-center justify-end gap-2">
                {canOrderSwap && (
                  <button
                    type="button"
                    onClick={handleOrderSwap}
                    className="min-h-[40px] px-3 rounded-lg bg-white/[0.08] hover:bg-white/[0.12] border border-white/15 text-white text-xs font-semibold active:scale-[0.97] cursor-pointer whitespace-nowrap"
                  >
                    Ordenar Troca ({canOrderSwap.surname})
                  </button>
                )}
                {tierFeat.hasPitStop && (
                  <button
                    type="button"
                    disabled={Boolean(playerCar?.dnf) || lap >= totalLaps}
                    onClick={() => {
                      wasAutoBeforeModalRef.current = autoPlaying;
                      setAutoPlaying(false);
                      setShowPitModal(true);
                    }}
                    className="min-h-[40px] px-3.5 rounded-lg bg-white/10 hover:bg-white/20 active:scale-[0.97] disabled:opacity-40 border border-white/20 text-white text-xs font-semibold cursor-pointer whitespace-nowrap"
                  >
                    {queuedPit ? `Pit Agendado (${queuedPit.compound})` : 'Pit Stop (P)'}
                  </button>
                )}

                <button
                  type="button"
                  disabled={lap >= totalLaps}
                  onClick={advanceLap}
                  className="min-h-[40px] px-3.5 rounded-lg bg-white/10 hover:bg-white/20 active:scale-[0.97] disabled:opacity-40 text-white text-xs font-semibold cursor-pointer whitespace-nowrap"
                >
                  +1 Volta (Espaço)
                </button>

                <button
                  type="button"
                  disabled={lap >= totalLaps}
                  onClick={() => setAutoPlaying((a) => !a)}
                  className="min-h-[40px] px-4 rounded-lg text-white text-xs font-semibold flex items-center gap-1.5 active:scale-[0.97] disabled:opacity-40 cursor-pointer whitespace-nowrap"
                  style={{ backgroundColor: team.primaryColor }}
                >
                  <Play className="w-3.5 h-3.5 fill-current" />
                  {autoPlaying ? 'Pausar' : 'Auto'}
                </button>

                <div className="flex rounded-lg bg-white/5 p-0.5 border border-white/10">
                  {([1, 2, 4] as const).map((sp) => (
                    <button
                      key={sp}
                      type="button"
                      onClick={() => setSpeed(sp)}
                      className={`min-w-[38px] min-h-[36px] px-2 rounded-md text-xs font-mono-num font-bold active:scale-[0.97] cursor-pointer ${
                        speed === sp ? 'bg-white text-[#08090C]' : 'text-slate-300'
                      }`}
                    >
                      {sp}x
                    </button>
                  ))}
                </div>

                <button
                  type="button"
                  disabled={lap >= totalLaps}
                  onClick={handleSkipRace}
                  className="min-h-[40px] px-3 rounded-lg bg-white/5 hover:bg-white/10 active:scale-[0.97] disabled:opacity-40 text-slate-200 text-xs font-semibold flex items-center gap-1 cursor-pointer whitespace-nowrap"
                  title="Simular até a bandeirada (70% XP/RP)"
                >
                  <FastForward className="w-3.5 h-3.5" />
                  Simular
                </button>
              </div>
            </div>
          );

          const fastestCar = fastestLapCarId
            ? cars.find((c) => c.driverId === fastestLapCarId && !c.dnf && c.bestLapSec < 900)
            : undefined;
          const flagMeta = FLAG_UI_META[flag];
          const feedAlertCount =
            effectiveFeed.filter((e) => e.kind === 'RADIO' || e.kind === 'FLAG' || e.kind === 'INCIDENT').length +
            pitLog.length;

          return (
            <div className="space-y-3 pb-36 lg:pb-6">
              {/* F1 TV Live Broadcast Status Strip (always visible on mobile & desktop) */}
              <div className="bg-[#0D1017] border border-white/[0.1] rounded-xl overflow-hidden">
                <div className="px-3.5 py-2 flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
                  {/* Left: Player live position & lap counter */}
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="flex items-center gap-2 shrink-0">
                      <span
                        className="w-1.5 h-8 rounded-sm shrink-0"
                        style={{ backgroundColor: team.primaryColor }}
                        aria-hidden="true"
                      />
                      <div className="leading-none">
                        <div className="font-display text-2xl sm:text-3xl font-extrabold text-white tracking-tight">
                          {playerCar ? (playerCar.dnf ? 'OUT' : `P${playerCar.position}`) : '—'}
                        </div>
                      </div>
                      {playerCar && !playerCar.dnf && playerCar.posDelta !== 0 && (
                        <span
                          className={`text-xs font-mono-num font-bold leading-none ${
                            playerCar.posDelta > 0 ? 'text-emerald-400' : 'text-red-400'
                          }`}
                        >
                          {playerCar.posDelta > 0 ? `▲${playerCar.posDelta}` : `▼${Math.abs(playerCar.posDelta)}`}
                        </span>
                      )}
                    </div>

                    <div className="h-6 w-px bg-white/[0.1] shrink-0" aria-hidden="true" />

                    <div className="leading-tight min-w-0">
                      <div className="text-[10px] font-semibold uppercase tracking-widest text-slate-400">
                        Volta
                      </div>
                      <div className="font-mono-num text-sm sm:text-base font-extrabold text-white whitespace-nowrap">
                        {lap}
                        <span className="text-slate-500 font-semibold">/{totalLaps}</span>
                      </div>
                    </div>
                  </div>

                  {/* Right: Flag badge + Purple Fastest Lap banner */}
                  <div className="flex items-center gap-2 sm:gap-3 shrink-0 ml-auto">
                    {fastestCar && (
                      <div className="hidden sm:flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-purple-500/12 border border-purple-400/30">
                        <Timer className="w-3.5 h-3.5 text-purple-300 shrink-0" />
                        <span className="font-display text-xs font-extrabold text-purple-200 tracking-wider uppercase whitespace-nowrap">
                          VR {fastestCar.abbr}
                        </span>
                        <span className="font-mono-num text-xs font-bold text-white whitespace-nowrap">
                          {formatShortLapTime(fastestCar.bestLapSec)}
                        </span>
                      </div>
                    )}

                    <div
                      className="px-2.5 py-1.5 rounded-lg border flex items-center gap-1.5 whitespace-nowrap"
                      style={{
                        backgroundColor: flagMeta.bg,
                        borderColor: flagMeta.border,
                        color: flagMeta.text,
                      }}
                    >
                      <Flag className="w-3.5 h-3.5 shrink-0" />
                      <span className="font-display text-xs sm:text-sm font-extrabold tracking-wider uppercase">
                        {flagMeta.shortLabel}
                      </span>
                    </div>
                  </div>
                </div>

                {/* Mobile compact fastest-lap sub-bar */}
                {fastestCar && (
                  <div className="sm:hidden px-3.5 py-1 border-t border-white/[0.06] bg-purple-500/[0.08] flex items-center justify-between text-[11px]">
                    <span className="font-display font-bold uppercase tracking-wider text-purple-200 flex items-center gap-1">
                      <Timer className="w-3 h-3" />
                      Volta Rápida · {fastestCar.abbr}
                    </span>
                    <span className="font-mono-num font-bold text-white">
                      {formatShortLapTime(fastestCar.bestLapSec)}
                    </span>
                  </div>
                )}

                {/* Thin race progress rail */}
                <div className="h-[3px] w-full bg-white/[0.06]">
                  <div
                    className="h-full transition-all duration-300"
                    style={{
                      width: `${Math.min(100, Math.max(0, (lap / Math.max(1, totalLaps)) * 100))}%`,
                      backgroundColor: flag !== 'VERDE' ? flagMeta.accent : team.primaryColor,
                    }}
                  />
                </div>
              </div>

              {/* Mobile-first Broadcast Section Switcher */}
              <div className="lg:hidden grid grid-cols-4 gap-1 p-1 rounded-xl bg-[#0D1017] border border-white/[0.1]">
                {(
                  [
                    ['LIVE', 'Ao Vivo', Gauge],
                    ['TOWER', 'Tabela', ListOrdered],
                    ['CHARTS', 'Ritmo', TrendingUp],
                    ['FEED', 'Rádio/Box', Radio],
                  ] as const
                ).map(([tabId, label, Icon]) => {
                  const active = mobileBroadcastTab === tabId;
                  return (
                    <button
                      key={tabId}
                      type="button"
                      onClick={() => setMobileBroadcastTab(tabId)}
                      className={`min-h-[48px] px-1 rounded-lg text-[11px] font-bold transition-colors whitespace-nowrap cursor-pointer flex flex-col items-center justify-center gap-0.5 relative ${
                        active
                          ? 'bg-white text-[#08090C]'
                          : 'text-slate-400 hover:text-white'
                      }`}
                    >
                      <Icon className="w-4 h-4 shrink-0" />
                      <span className="leading-none">{label}</span>
                      {tabId === 'FEED' && feedAlertCount > 0 && !active && (
                        <span className="absolute top-1.5 right-2 text-[10px] font-mono-num font-bold text-amber-300 leading-none">
                          {feedAlertCount > 99 ? '99+' : feedAlertCount}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>

              {/* Main Broadcast Grid */}
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-3 sm:gap-4">
                {/* LEFT COLUMN: Dynamic Timing Tower (Desktop always, Mobile on TOWER tab) */}
                <div
                  className={`${
                    mobileBroadcastTab === 'TOWER' ? 'block' : 'hidden'
                  } lg:block lg:col-span-5 lg:max-h-[780px]`}
                >
                  <TimingTower
                    cars={cars}
                    lap={lap}
                    totalLaps={totalLaps}
                    mode={towerMode}
                    onModeChange={setTowerMode}
                    selectedDriverId={selectedDriverId}
                    onSelectDriver={(id) =>
                      setSelectedDriverId((prev) => (prev === id ? playerCar?.driverId ?? null : id))
                    }
                    onClearSelection={() => setSelectedDriverId(null)}
                    stintStartLap={stintStartLap}
                    fastestLapCarId={fastestLapCarId}
                    hasDrs={tierFeat.hasDrs}
                    hasPitStop={tierFeat.hasPitStop}
                    pitLog={pitLog}
                    flag={flag}
                    accentColor={team.primaryColor}
                  />
                </div>

                {/* RIGHT COLUMN: Telemetry Strip + Live Track Map + Charts + Radio/Feed */}
                <div className="lg:col-span-7 flex flex-col gap-3 sm:gap-4">
                  {/* Immediate Player DNF Action Banner */}
                  {showPlayerDnfChoice && playerCar?.dnf && lap < totalLaps && (
                    <div className="apex-scale-in p-4 rounded-xl bg-red-600/15 border border-red-500/40 flex flex-wrap items-center justify-between gap-3">
                      <div>
                        <div className="text-sm font-bold text-white">
                          Abandono na volta {playerCar.dnfLap ?? lap} ({playerCar.dnfReason ?? 'falha mecânica'})
                        </div>
                        <p className="text-xs text-slate-300 mt-0.5">
                          Você pode encerrar agora e ver o resultado ou assistir ao restante da prova.
                        </p>
                      </div>
                      <div className="flex flex-wrap gap-2 w-full sm:w-auto">
                        <button
                          type="button"
                          onClick={() => {
                            setShowPlayerDnfChoice(false);
                            handleSkipRace();
                          }}
                          className="flex-1 sm:flex-initial min-h-[44px] px-4 rounded-lg bg-[#E10600] hover:bg-[#ff1c14] text-white text-xs font-bold cursor-pointer"
                        >
                          Ver resultado final
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setShowPlayerDnfChoice(false);
                            setAutoPlaying(true);
                          }}
                          className="flex-1 sm:flex-initial min-h-[44px] px-4 rounded-lg bg-white/10 hover:bg-white/15 text-slate-200 text-xs font-semibold cursor-pointer"
                        >
                          Assistir restante da prova
                        </button>
                      </div>
                    </div>
                  )}

                  {/* Always-visible Broadcast Telemetry Strip (Live on mobile + always on desktop) */}
                  {playerCar && !playerCar.dnf && (
                    <div
                      className={`${
                        mobileBroadcastTab === 'LIVE' ? 'grid' : 'hidden'
                      } lg:grid bg-[#0D1017] border border-white/[0.09] rounded-xl px-3.5 py-2.5 grid-cols-2 sm:grid-cols-4 gap-x-4 gap-y-2`}
                    >
                      <div>
                        <div className="text-[11px] text-slate-400 font-medium">Frente / Trás</div>
                        <div className="text-sm font-mono-num font-bold text-white mt-0.5 whitespace-nowrap">
                          {gapAhead} <span className="text-slate-600">/</span> {gapBehind}
                        </div>
                      </div>
                      <div>
                        <div className="text-[11px] text-slate-400 font-medium">Última / Melhor</div>
                        <div className="text-sm font-mono-num font-semibold text-white mt-0.5 whitespace-nowrap truncate">
                          {lastLapSec ? formatLapTime(lastLapSec) : '—'}{' '}
                          <span className="text-xs text-slate-400">
                            {bestLapSec ? formatLapTime(bestLapSec) : ''}
                          </span>
                        </div>
                      </div>
                      <div>
                        <div className="text-[11px] text-slate-400 font-medium">Stint rivais</div>
                        <div className="text-sm font-mono-num text-slate-200 mt-0.5 truncate">
                          {carAhead && !carAhead.dnf
                            ? `▲ ${stintOf(carAhead.driverId)}v ${COMPOUND_META[carAhead.compound].short}`
                            : '▲ —'}{' '}
                          <span className="text-slate-600">·</span>{' '}
                          {carBehind && !carBehind.dnf
                            ? `▼ ${stintOf(carBehind.driverId)}v ${COMPOUND_META[carBehind.compound].short}`
                            : '▼ —'}
                        </div>
                      </div>
                      {tierFeat.hasPitStop && (
                        <div>
                          <div className="text-[11px] text-slate-400 font-medium">Projeção box</div>
                          <div
                            className={`text-sm font-mono-num font-bold mt-0.5 whitespace-nowrap ${
                              projectedPos <= playerCar.position
                                ? 'text-emerald-400'
                                : projectedPos >= playerCar.position + 5
                                  ? 'text-red-400'
                                  : 'text-white'
                            }`}
                          >
                            Volta em P{projectedPos}
                          </div>
                        </div>
                      )}
                    </div>
                  )}

                  {/* Optional ERS hint */}
                  {tierFeat.hasErs && shouldShowHint('ers') && (
                    <div
                      className={`${
                        mobileBroadcastTab === 'LIVE' ? 'flex' : 'hidden'
                      } lg:flex px-3 py-1.5 rounded-lg bg-white/[0.06] border border-white/15 items-center justify-between gap-2 text-xs text-slate-200`}
                    >
                      <span>ERS recarrega em Colher e dá +0,18s/volta em Atacar até zerar a bateria.</span>
                      <button
                        type="button"
                        onClick={() => dismissHint('ers')}
                        className="shrink-0 font-bold underline cursor-pointer min-h-[32px] px-1"
                      >
                        Ok
                      </button>
                    </div>
                  )}

                  {/* LIVE TRACK MAP (Desktop always, Mobile on LIVE tab) */}
                  <div className={`${mobileBroadcastTab === 'LIVE' ? 'block' : 'hidden'} lg:block`}>
                    <LiveTrackMap
                      circuit={circuit}
                      trackCache={trackCache}
                      carDots={carDots}
                      dotRefs={dotRefs}
                      flag={flag}
                      weather={weather}
                      trackRubber={trackRubber}
                      autoPlaying={autoPlaying}
                      playerCar={playerCar}
                      selectedDriverId={selectedDriverId}
                      onSelectDriver={(id) =>
                        setSelectedDriverId((prev) => (prev === id ? playerCar?.driverId ?? null : id))
                      }
                      onClearSelection={() => setSelectedDriverId(null)}
                      teamPrimaryColor={team.primaryColor}
                      hasErs={tierFeat.hasErs}
                      hasDrs={tierFeat.hasDrs}
                      hasPitStop={tierFeat.hasPitStop}
                      isKart={tierFeat.isKart}
                      forecastHeadline={forecast.headline}
                      showForecast={!isRunningSprint}
                      lap={lap}
                      totalLaps={totalLaps}
                      stintAge={playerCar ? stintOf(playerCar.driverId) : 0}
                      stintStartLap={stintStartLap}
                    >
                      {desktopControls}
                    </LiveTrackMap>
                  </div>

                  {/* Mobile Compact Latest Radio / Flag Strip on LIVE tab */}
                  {mobileBroadcastTab === 'LIVE' && latestRadioOrFlag && (
                    <button
                      type="button"
                      onClick={() => setMobileBroadcastTab('FEED')}
                      className="lg:hidden w-full text-left bg-[#0D1017] border border-white/[0.1] rounded-xl px-3.5 py-2.5 flex items-center justify-between gap-2.5 cursor-pointer relative overflow-hidden"
                    >
                      <span
                        className="absolute left-0 inset-y-0 w-1"
                        style={{
                          backgroundColor:
                            latestRadioOrFlag.kind === 'RADIO'
                              ? team.primaryColor
                              : latestRadioOrFlag.kind === 'FLAG'
                                ? FLAG_UI_META[latestRadioOrFlag.flagState ?? 'AMARELA'].accent
                                : '#EF4444',
                        }}
                        aria-hidden="true"
                      />
                      <div className="min-w-0 flex-1 pl-1.5">
                        <div className="flex items-center gap-1.5 text-[11px] font-semibold text-slate-400">
                          {latestRadioOrFlag.kind === 'RADIO' ? (
                            <Radio className="w-3.5 h-3.5 text-slate-200 shrink-0" />
                          ) : latestRadioOrFlag.kind === 'FLAG' ? (
                            <Flag className="w-3.5 h-3.5 text-amber-300 shrink-0" />
                          ) : (
                            <AlertTriangle className="w-3.5 h-3.5 text-red-400 shrink-0" />
                          )}
                          <span className="truncate font-display text-xs font-bold uppercase tracking-wide text-white">
                            {latestRadioOrFlag.kind === 'RADIO'
                              ? `Rádio · ${latestRadioOrFlag.sender ?? 'Equipe'}`
                              : latestRadioOrFlag.kind === 'FLAG'
                                ? FLAG_UI_META[latestRadioOrFlag.flagState ?? 'AMARELA'].shortLabel
                                : 'Direção de Prova'}
                          </span>
                          <span className="font-mono-num text-slate-500">V{latestRadioOrFlag.lap}</span>
                        </div>
                        <p className="text-xs text-slate-200 truncate mt-0.5 italic">
                          {latestRadioOrFlag.kind === 'RADIO'
                            ? `“${latestRadioOrFlag.text}”`
                            : latestRadioOrFlag.text}
                        </p>
                      </div>
                      <span className="text-xs text-slate-300 font-bold shrink-0 px-2 py-1 rounded bg-white/[0.06]">
                        Abrir
                      </span>
                    </button>
                  )}

                  {/* Mobile Compact Top Timing Tower Preview on LIVE tab */}
                  {mobileBroadcastTab === 'LIVE' && (
                    <div className="lg:hidden">
                      <TimingTower
                        cars={cars}
                        lap={lap}
                        totalLaps={totalLaps}
                        mode={towerMode}
                        onModeChange={setTowerMode}
                        selectedDriverId={selectedDriverId}
                        onSelectDriver={(id) =>
                          setSelectedDriverId((prev) => (prev === id ? playerCar?.driverId ?? null : id))
                        }
                        stintStartLap={stintStartLap}
                        fastestLapCarId={fastestLapCarId}
                        hasDrs={tierFeat.hasDrs}
                        hasPitStop={tierFeat.hasPitStop}
                        pitLog={pitLog}
                        flag={flag}
                        accentColor={team.primaryColor}
                        compactLimit={6}
                        onExpandAll={() => setMobileBroadcastTab('TOWER')}
                      />
                    </div>
                  )}

                  {/* Interactive Two-Way Team Radio Controls (Desktop always, Mobile inside FEED tab) */}
                  <div className={`${mobileBroadcastTab === 'FEED' ? 'block' : 'hidden'} lg:block`}>
                    <TeamRadioPanel
                      engineerName={team.staff[0]?.name ?? 'Engenheiro'}
                      teamColor={team.primaryColor}
                      paceMode={paceMode}
                      ersMode={ersMode}
                      fuelSave={fuelSave}
                      fuelPct={playerCar?.fuelKg ?? 100}
                      strategyPlan={strategyPlan}
                      hasPitStop={tierFeat.hasPitStop}
                      hasErs={tierFeat.hasErs}
                      disabled={Boolean(playerCar?.dnf) || lap >= totalLaps}
                      queuedPitCompound={queuedPit?.compound ?? null}
                      onCommand={handleRadioCommand}
                    />
                  </div>

                  {/* Bottom Broadcast Data Tray: Pace & Position Charts + Radio/Incidents/Pits */}
                  <div className="grid grid-cols-1 xl:grid-cols-2 gap-3 sm:gap-4">
                    <div className={`${mobileBroadcastTab === 'CHARTS' ? 'block' : 'hidden'} lg:block`}>
                      <PaceAndPositionCharts
                        cars={cars}
                        lapHistory={lapHistory}
                        lapTimesHistory={lapTimesHistory}
                        pitLog={pitLog}
                        selectedDriverId={selectedDriverId}
                        totalLaps={totalLaps}
                        hasPitStop={tierFeat.hasPitStop}
                      />
                    </div>

                    <div className={`${mobileBroadcastTab === 'FEED' ? 'block' : 'hidden'} lg:block`}>
                      <RaceFeedAndPits
                        feed={effectiveFeed}
                        pitLog={pitLog}
                        filter={feedFilter}
                        onFilterChange={setFeedFilter}
                        hasPitStop={tierFeat.hasPitStop}
                        maxHeightClass={mobileBroadcastTab === 'FEED' ? 'h-[430px] lg:h-[268px]' : 'h-[268px]'}
                      />
                    </div>
                  </div>
                </div>
              </div>
            </div>
          );
        })()}

        {/* ==================== 6. RACE RESULTS + INLINE PODIUM (1-2 TAPS TO HUB) ==================== */}
        {(stage === 'RESULTS' || stage === 'PRESS') && finalResult && (() => {
          const stNow = getDriverStandings(state);
          const champRankNow = Math.max(1, stNow.findIndex((s) => s.driver.id === state.player.id) + 1);
          const isTitleDecision =
            state.round >= Math.max(0, state.calendar.length - 2) && champRankNow <= 3;
          const hasPress =
            !finalResult.simulated &&
            shouldTriggerPressConference({
              finishPos: finalResult.finishPos,
              dnf: finalResult.dnf,
              rivalControversy,
              isTitleDecision,
            });
          const finishToHub = () => {
            soundFX.stopAllAmbient();
            clearWeekendSnapshot(state.saveSlotId);
            onComplete({
              result: finalResult,
              finalOrder: finalOrder.length > 0 ? finalOrder : cars,
              sprintOrder: sprintOrder.length > 0 ? sprintOrder : undefined,
              practiceBonus,
              moralDelta,
              trustDelta,
              teamRelDelta,
              perfectPit: perfectPitAchieved,
              ignoredTeamOrder,
              teammateRelDelta,
              swapOrderEvent,
            });
          };

          // Real telemetry debrief: 3 concise lines explaining where time was gained or lost
          const avgPit =
            pitStopTimes.length > 0
              ? pitStopTimes.reduce((s, v) => s + v, 0) / pitStopTimes.length
              : 0;
          const debriefLines: { label: string; text: string; tone: 'gain' | 'loss' | 'neutral' }[] = finalResult.simulated && simSummaryLines
            ? [
                {
                  label: 'Resultado',
                  tone: finalResult.dnf ? 'loss' : finalResult.finishPos < finalResult.gridPos ? 'gain' : finalResult.finishPos > finalResult.gridPos ? 'loss' : 'neutral',
                  text: simSummaryLines[0] ?? `Largou em P${finalResult.gridPos} e terminou em P${finalResult.finishPos}.`,
                },
                {
                  label: tierFeat.hasPitStop ? 'Paradas' : 'Estratégia',
                  tone: 'neutral',
                  text: simSummaryLines[1] ?? (tierFeat.hasPitStop ? 'Paradas gerenciadas automaticamente.' : 'Corrida direta sem paradas nos boxes.'),
                },
                {
                  label: 'Resumo',
                  tone: 'neutral',
                  text: simSummaryLines[2] ?? 'Simulação concluída pelo motor oficial.',
                },
              ]
            : [
                {
                  label: 'Largada',
                  tone: startReactionDeltaSec < -0.1 ? 'gain' : startReactionDeltaSec > 0.2 ? 'loss' : 'neutral',
                  text:
                    startReactionDeltaSec >= 5
                      ? 'Queimou a largada e saiu do pit lane (+6,0s perdidos).'
                      : startReactionDeltaSec <= -0.5
                        ? `Largada perfeita (${startReactionDeltaSec.toFixed(2)}s ganhos logo na saída).`
                        : startReactionDeltaSec > 0.2
                          ? `Reação lenta apagando as luzes (+${startReactionDeltaSec.toFixed(2)}s).`
                          : finalResult.finishPos - finalResult.gridPos >= 3
                            ? 'Largada neutra — perdeu terreno ao longo da corrida.'
                            : 'Largada limpa, manteve o ritmo da primeira curva.',
                },
                ...(tierFeat.hasPitStop
                  ? [
                      {
                        label: 'Pit stop',
                        tone: (pitStopTimes.length > 0 && avgPit <= 2.35 ? 'gain' : avgPit > 3.1 ? 'loss' : 'neutral') as 'gain' | 'loss' | 'neutral',
                        text:
                          pitStopTimes.length === 0
                            ? 'Nenhuma parada agendada durante a corrida.'
                            : avgPit <= 2.35
                              ? `${pitStopTimes.length} parada(s) afiada(s) — média de ${avgPit.toFixed(2)}s.`
                              : `${pitStopTimes.length} parada(s) lenta(s) — média de ${avgPit.toFixed(2)}s (perda de ~${(avgPit - 2.2).toFixed(1)}s por box).`,
                      },
                    ]
                  : [
                      {
                        label: 'Categoria',
                        tone: 'neutral' as const,
                        text: 'Corrida direta sem paradas nos boxes.',
                      },
                    ]),
                {
                  label: 'Pneu & Tráfego',
                  tone: cliffLaps >= 3 || trafficLaps >= 5 ? 'loss' : minTyreHealth >= 40 && trafficLaps <= 2 ? 'gain' : 'neutral',
                  text:
                    cliffLaps >= 3
                      ? `${cliffLaps} voltas com pneu abaixo de 30% (mínimo ${Math.round(minTyreHealth)}%) custaram ritmo no fim.`
                      : trafficLaps >= 4
                        ? `Preso em ar sujo por ${trafficLaps} voltas atrás de rivais próximos.`
                        : `Desgaste controlado (mínimo ${Math.round(minTyreHealth)}%) e ${trafficLaps} volta(s) no tráfego.`,
                },
              ];

          return (
            <div className="space-y-4">
              {showPodiumInline && (
                <PodiumCeremony
                  state={state}
                  circuit={circuit}
                  result={finalResult}
                  finalOrder={finalOrder.length > 0 ? finalOrder : cars}
                  accentColor={team.primaryColor}
                  animationsEnabled={animationsEnabled}
                  onContinue={() => setShowPodiumInline(false)}
                />
              )}

              <div
                className="apex-slide-up apex-hero-card p-5 sm:p-8 relative overflow-hidden"
              >
                {animationsEnabled && finalResult.finishPos <= 3 && (
                  <canvas
                    ref={confettiRef}
                    className="absolute inset-0 w-full h-full pointer-events-none z-0"
                  />
                )}

                <div className="relative z-10">
                  <div className="flex flex-wrap items-center justify-between gap-4 mb-6">
                    <div>
                      <span className="text-xs text-slate-400 font-medium">
                        Resultado Final · {eventTitle}
                      </span>
                      <h3 className="font-display text-4xl font-extrabold text-white mt-1">
                        {finalResult.dnf
                          ? `Abandono (${finalResult.dnfReason})`
                          : finalResult.finishPos === 1
                            ? 'VITÓRIA! P1 NO PÓDIO!'
                            : `Você terminou em P${finalResult.finishPos} (+${finalResult.points} pts)`}
                      </h3>
                      <p className="text-sm text-slate-300 mt-1">
                        Largada: P{finalResult.gridPos} · Piloto do Dia: {finalResult.driverOfTheDay}
                        {finalResult.simulated && ' · Simulada (70% XP/RP)'}
                        {finalResult.fastestLap &&
                          (TIER_CONFIG[state.tier].fastestLapPoint
                            ? ' · Volta Mais Rápida (+1 pt)'
                            : ' · Volta Mais Rápida')}
                      </p>
                      {finalResult.simulated && simSummaryLines && (
                        <div className="mt-3 space-y-1 border-l-2 pl-3 text-sm text-slate-200" style={{ borderColor: team.primaryColor }}>
                          {simSummaryLines.map((ln, i) => (
                            <div key={i}>{ln}</div>
                          ))}
                        </div>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto">
                      {hasPress && (
                        <button
                          type="button"
                          onClick={() => setStage('PRESS')}
                          className="flex-1 sm:flex-initial min-h-[48px] px-5 py-3 rounded-lg bg-white/10 hover:bg-white/15 border border-white/20 text-white font-semibold text-sm flex items-center justify-center gap-2 active:scale-[0.97] cursor-pointer"
                        >
                          <Sparkles className="w-4 h-4" />
                          Coletiva (1 pergunta)
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={finishToHub}
                        className="flex-1 sm:flex-initial min-h-[48px] px-7 py-3 rounded-lg text-white font-semibold text-sm flex items-center justify-center gap-2 shadow-xl active:scale-[0.97] cursor-pointer"
                        style={{ backgroundColor: team.primaryColor }}
                      >
                        Voltar ao paddock
                      </button>
                    </div>
                  </div>

              {/* Podium Cards */}
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-6">
                {finalResult.podium.map((p) => (
                  <div
                    key={p.driverId}
                    className="apex-slide-up p-5 rounded-xl bg-white/[0.05] border border-white/15 flex items-center justify-between"
                  >
                    <div>
                      <span className="text-xs font-semibold text-slate-400">PÓDIO {p.pos}º LUGAR</span>
                      <div className="font-display text-2xl font-bold text-white mt-0.5">{p.name}</div>
                    </div>
                    <Trophy
                      className="w-8 h-8"
                      style={{
                        color: p.pos === 1 ? team.primaryColor : p.pos === 2 ? '#CBD5E1' : '#94A3B8',
                      }}
                    />
                  </div>
                ))}
              </div>

              {/* Post-race 3-line Debrief: "Onde você perdeu tempo" */}
              <div className="mb-6 rounded-xl bg-white/[0.03] border border-white/10 overflow-hidden">
                <div className="px-4 py-2.5 border-b border-white/[0.08] text-xs font-medium text-slate-400">
                  Onde você perdeu tempo
                </div>
                <div>
                  {debriefLines.map((line) => (
                    <div key={line.label} className="apex-row flex flex-col sm:flex-row sm:items-center justify-between gap-1 px-4 py-3">
                      <span className="text-xs font-semibold text-slate-400 shrink-0 sm:w-32">{line.label}</span>
                      <span
                        className={`text-sm flex-1 ${
                          line.tone === 'gain'
                            ? 'text-emerald-300'
                            : line.tone === 'loss'
                              ? 'text-red-300'
                              : 'text-slate-200'
                        }`}
                      >
                        {line.text}
                      </span>
                    </div>
                  ))}
                </div>
              </div>

              {/* Position-per-Lap Replay Graph + Final Table */}
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
                <div className="lg:col-span-6 p-4 rounded-xl bg-black/40 border border-white/10">
                  <div className="text-xs font-semibold text-slate-300 mb-3">
                    Gráfico de Posição Volta a Volta (Sua Corrida)
                  </div>
                  <svg viewBox="0 0 420 170" className="w-full h-44">
                    {[1, 5, 10, 15, 20].map((posLine) => {
                      const y = 14 + ((posLine - 1) / 19) * 140;
                      return (
                        <g key={posLine}>
                          <line x1="28" y1={y} x2="405" y2={y} stroke="rgba(255,255,255,0.08)" strokeDasharray="3 3" />
                          <text x="6" y={y + 3} fill="#94A3B8" fontSize="10" fontFamily="JetBrains Mono">
                            P{posLine}
                          </text>
                        </g>
                      );
                    })}
                    {lapHistory.length > 1 && (
                      <polyline
                        fill="none"
                        stroke={team.primaryColor}
                        strokeWidth="3"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        points={lapHistory
                          .map((lh, idx) => {
                            const x = 32 + (idx / Math.max(1, lapHistory.length - 1)) * 370;
                            const p = lh.positions[state.player.id] ?? 20;
                            const y = 14 + ((Math.min(20, p) - 1) / 19) * 140;
                            return `${x},${y}`;
                          })
                          .join(' ')}
                      />
                    )}
                  </svg>
                </div>

                <div className="lg:col-span-6 p-4 rounded-xl bg-black/40 border border-white/10 max-h-60 overflow-y-auto">
                  <div className="text-xs font-semibold text-slate-300 mb-2">Classificação Final</div>
                  <div className="divide-y divide-white/[0.06]">
                    {cars.map((c, idx) => (
                      <div
                        key={c.driverId}
                        className={`flex items-center justify-between text-sm px-2.5 py-2 ${
                          c.isPlayer ? 'bg-white/10 font-bold text-white rounded-lg' : 'text-slate-300'
                        }`}
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          <span className="font-mono-num text-[13px] w-7 shrink-0">{idx + 1}º</span>
                          <span className="w-2 h-2 rounded-full shrink-0" style={{ backgroundColor: c.teamColor }} />
                          <span className="truncate">{c.name}</span>
                        </div>
                        <span className="font-mono-num text-[13px] shrink-0 ml-2">
                          {c.dnf
                            ? 'DNF'
                            : idx === 0
                              ? c.penaltySec > 0
                                ? `Vencedor (+${c.penaltySec}s pen.)`
                                : 'Vencedor'
                              : c.penaltySec > 0
                                ? `+${c.gapToLeaderSec.toFixed(1)}s (+${c.penaltySec}s pen.)`
                                : `+${c.gapToLeaderSec.toFixed(1)}s`}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          </div>
            </div>
          );
        })()}

        {/* ==================== 7. POST-RACE PRESS CONFERENCE MODAL (RARE, 1 QUESTION) ==================== */}
        {stage === 'PRESS' && finalResult && (() => {
          const st = getDriverStandings(state);
          const champRank = Math.max(1, st.findIndex((s) => s.driver.id === state.player.id) + 1);
          const isTitleDecision =
            state.round >= Math.max(0, state.calendar.length - 2) && champRank <= 3;
          return (
            <PressConferenceModal
              context={{
                finishPos: finalResult.finishPos,
                gridPos: finalResult.gridPos,
                dnf: finalResult.dnf,
                wasWet: Boolean(finalResult.wasWet),
                hasRival: Boolean(state.rival),
                rivalName: state.rival?.name ?? '',
                rivalIntensity: state.rival?.intensity ?? 0,
                beatRival: finalResult.beatRival,
                rivalControversy,
                isTitleDecision,
                hadStrategyIssue: Boolean(finalResult.pitError),
                champRank,
                gpName: circuit.gpName,
                circuitName: circuit.name,
                teamName: team.shortName,
                seed: state.seed + state.year * 97 + finalResult.round * 31,
              }}
              accentColor={team.primaryColor}
              onFinish={(pressDeltas) => {
                soundFX.stopAllAmbient();
                clearWeekendSnapshot(state.saveSlotId);
                onComplete({
                  result: finalResult,
                  finalOrder: finalOrder.length > 0 ? finalOrder : cars,
                  sprintOrder: sprintOrder.length > 0 ? sprintOrder : undefined,
                  practiceBonus,
                  moralDelta,
                  trustDelta,
                  teamRelDelta,
                  perfectPit: perfectPitAchieved,
                  ignoredTeamOrder,
                  teammateRelDelta,
                  swapOrderEvent,
                  pressDeltas,
                });
              }}
            />
          );
        })()}
      </div>

      {/* ==================== MODAL: PIT STOP + TIMING MINI-GAME ==================== */}
      {showPitModal && (
        <div
          className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => {
            if (!pitMiniActive) {
              setShowPitModal(false);
              if (wasAutoBeforeModalRef.current) {
                setAutoPlaying(true);
                wasAutoBeforeModalRef.current = false;
              }
            }
          }}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="pit-modal-title"
            className="apex-hero-card p-5 sm:p-6 max-w-md w-full"
            onClick={(e) => e.stopPropagation()}
          >
            <h4 id="pit-modal-title" className="font-display text-2xl font-bold text-white mb-1">
              Chamada de Pit Stop
            </h4>
            {shouldShowHint('pit') ? (
              <div className="mb-3 px-3 py-2 rounded-lg bg-white/[0.08] border border-white/20 flex items-center justify-between gap-2 text-xs text-slate-200">
                <span>Escolha o composto e pare o cursor na zona verde para trocar rápido.</span>
                <button type="button" onClick={() => dismissHint('pit')} className="shrink-0 font-bold underline cursor-pointer">
                  Ok
                </button>
              </div>
            ) : (
              <p className="text-sm text-slate-300 mb-4">
                Escolha o composto e acerte a zona verde para uma troca relâmpago!
              </p>
            )}

            <div className="grid grid-cols-5 gap-2 mb-5">
              {(['MACIO', 'MEDIO', 'DURO', 'INTER', 'CHUVA'] as TireCompound[]).map((comp) => {
                const m = COMPOUND_META[comp];
                const active = selectedCompound === comp;
                return (
                  <button
                    key={comp}
                    type="button"
                    disabled={pitMiniActive}
                    onClick={() => setSelectedCompound(comp)}
                    className={`min-h-[56px] p-2 rounded-lg border text-center active:scale-[0.97] cursor-pointer transition-all ${
                      active ? 'bg-white/15 border-white' : 'bg-white/[0.03] border-white/10'
                    }`}
                  >
                    <div
                      className="w-6 h-6 rounded-full mx-auto flex items-center justify-center text-xs font-bold text-black mb-1"
                      style={{ backgroundColor: m.color }}
                    >
                      {m.short}
                    </div>
                    <div className="text-xs text-slate-200 truncate">{m.short === 'I' ? 'Inter' : m.label}</div>
                  </button>
                );
              })}
            </div>

            {/* Timing bar */}
            <div className="p-4 rounded-xl bg-black/50 border border-white/10 mb-5">
              <div className="text-xs text-slate-300 mb-2 flex justify-between">
                <span>Mini-game dos Mecânicos</span>
                <span className="text-emerald-400 font-semibold">Zona Ideal (centro)</span>
              </div>
              <div className="relative h-7 rounded-full bg-white/10 overflow-hidden">
                <div className="absolute inset-y-0 left-[42%] w-[16%] bg-emerald-500/45 border-x border-emerald-400" />
                <div
                  ref={pitCursorBarRef}
                  className="absolute inset-y-0 w-2 bg-white rounded-full shadow-[0_0_10px_#fff]"
                  style={{ left: `calc(${pitCursorRef.current}% - 4px)` }}
                />
              </div>
            </div>

            <div className="flex justify-end gap-2">
              {!pitMiniActive && (
                <button
                  type="button"
                  onClick={() => {
                    setShowPitModal(false);
                    if (wasAutoBeforeModalRef.current) {
                      setAutoPlaying(true);
                      wasAutoBeforeModalRef.current = false;
                    }
                  }}
                  className="min-h-[44px] px-4 py-2.5 rounded-lg bg-white/10 active:scale-[0.97] text-xs font-medium text-white cursor-pointer"
                >
                  Cancelar
                </button>
              )}
              {!pitMiniActive ? (
                <button
                  type="button"
                  onClick={handleStartPitMiniGame}
                  className="min-h-[44px] px-5 py-2.5 rounded-lg text-xs font-semibold text-white active:scale-[0.97] cursor-pointer"
                  style={{ backgroundColor: team.primaryColor }}
                >
                  Iniciar Troca
                </button>
              ) : (
                <button
                  type="button"
                  onClick={handleStopPitCursor}
                  className="w-full sm:w-auto min-h-[48px] px-6 py-2.5 rounded-lg bg-emerald-500 text-black text-xs font-bold active:scale-[0.97] cursor-pointer"
                >
                  TRAVAR RODAS AGORA! (Espaço)
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* ==================== BOTTOM SHEET: OVERTAKE / DEFEND DUEL (TRACK VISIBLE!) ==================== */}
      {activeDuel && (
        <div className="fixed inset-x-0 bottom-0 z-50 px-3 pb-safe pt-2 pointer-events-none">
          <div
            role="dialog"
            aria-modal="false"
            aria-labelledby="duel-sheet-title"
            className="pointer-events-auto max-w-2xl mx-auto apex-card bg-[#0E1118]/95 border border-white/20 p-4 sm:p-5 shadow-2xl rounded-t-2xl sm:rounded-2xl sm:mb-4"
          >
            <div className="flex items-start justify-between gap-3 mb-2">
              <div>
                <div className="flex items-center gap-1.5 text-xs font-bold uppercase text-slate-300">
                  <AlertTriangle className="w-3.5 h-3.5" style={{ color: team.primaryColor }} />
                  Duelo · Volta {activeDuel.lap}
                </div>
                <h4 id="duel-sheet-title" className="font-display text-2xl font-bold text-white leading-tight">
                  {activeDuel.type === 'ATACAR' ? 'Chance de Ultrapassagem' : 'Defesa de Posição'}
                </h4>
              </div>
              <span className="w-2.5 h-8 rounded-full shrink-0" style={{ backgroundColor: activeDuel.opponentTeamColor }} />
            </div>
            {shouldShowHint('duel') && (
              <div className="mb-2 px-3 py-1.5 rounded-lg bg-white/[0.08] border border-white/20 flex items-center justify-between gap-2 text-xs text-slate-200">
                <span>
                  {tierFeat.hasErs
                    ? 'Arriscar pode ganhar ou perder 1s; recuar poupa pneus e ERS.'
                    : 'Arriscar pode ganhar ou perder 1s; recuar poupa pneus.'}
                </span>
                <button type="button" onClick={() => dismissHint('duel')} className="shrink-0 font-bold underline cursor-pointer">
                  Ok
                </button>
              </div>
            )}
            <div className="flex items-center justify-between gap-2 mb-2">
              <p className="text-sm text-slate-300">{activeDuel.description}</p>
              {typeof activeDuel.estimatedSuccessPct === 'number' && (
                <span className="shrink-0 px-2.5 py-1 rounded-md bg-white/[0.08] border border-white/15 font-mono-num text-xs font-bold text-white">
                  Chance: {activeDuel.estimatedSuccessPct}%
                </span>
              )}
            </div>

            <div className={`grid grid-cols-1 ${tierFeat.hasPitStop ? 'sm:grid-cols-3' : 'sm:grid-cols-2'} gap-2`}>
              <button
                type="button"
                onClick={() => handleDuelChoice('MOVE')}
                className="min-h-[52px] px-4 py-2.5 rounded-xl text-white text-sm font-bold active:scale-[0.98] cursor-pointer text-left sm:text-center"
                style={{ backgroundColor: team.primaryColor }}
              >
                {activeDuel.type === 'ATACAR' ? 'Atacar agora' : 'Defender posição'}
              </button>

              <button
                type="button"
                onClick={() => handleDuelChoice('WAIT')}
                className="min-h-[52px] px-4 py-2.5 rounded-xl bg-white/[0.08] hover:bg-white/[0.14] border border-white/15 text-white text-sm font-semibold active:scale-[0.98] cursor-pointer text-left sm:text-center"
              >
                Recuar / Poupar
              </button>

              {tierFeat.hasPitStop && (
                <button
                  type="button"
                  onClick={() => handleDuelChoice('UNDERCUT')}
                  className="min-h-[52px] px-4 py-2.5 rounded-xl bg-white/[0.05] hover:bg-white/[0.1] border border-white/15 text-slate-200 text-sm font-semibold active:scale-[0.98] cursor-pointer text-left sm:text-center"
                >
                  Undercut (Box)
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* ==================== NON-BLOCKING TACTICAL TOAST (PIT / TEAM ORDER) ==================== */}
      {activeToast && !activeDuel && !activeRadio && (
        <div className="fixed top-16 right-3 left-3 sm:left-auto sm:right-5 sm:max-w-sm z-40">
          <div className="apex-card bg-[#0E1118]/95 border border-white/20 p-3.5 shadow-2xl space-y-2.5">
            <div className="flex items-start justify-between gap-2">
              <div>
                <div className="text-xs font-bold uppercase flex items-center gap-1.5" style={{ color: team.primaryColor }}>
                  <Radio className="w-3.5 h-3.5" />
                  {activeToast.sender}
                </div>
                <p className="text-sm text-white font-medium mt-0.5">{activeToast.message}</p>
              </div>
              <button
                type="button"
                onClick={() => setActiveToast(null)}
                className="text-xs text-slate-400 hover:text-white px-2 py-1 cursor-pointer"
                aria-label="Dispensar"
              >
                ×
              </button>
            </div>
            <div className="flex gap-2">
              {activeToast.options.map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => handleToastAction(opt)}
                  className={`flex-1 min-h-[40px] px-3 rounded-lg text-xs font-bold active:scale-[0.97] cursor-pointer ${
                    opt.action === 'BOX_NOW' || opt.action === 'HOLD_POS'
                      ? 'bg-white text-black'
                      : 'bg-white/10 text-slate-200 border border-white/15'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* ==================== PRE-SIMULATION STRATEGY CONFIGURATION ==================== */}
      {showSimConfirm && (() => {
        const strat = getAutoPitStrategySummary(
          circuit,
          state.tier,
          mainWeather,
          simStrategy.startingCompound,
          simStrategy
        );
        const compoundChoices: TireCompound[] = ['MACIO', 'MEDIO', 'DURO', 'INTER', 'CHUVA'];
        const pitChoices: { id: SimPitStrategy; label: string }[] = [
          { id: 'AUTO', label: 'Auto' },
          { id: 'ONE_STOP', label: '1 Parada' },
          { id: 'TWO_STOP', label: '2 Paradas' },
          { id: 'ZERO_STOP', label: '0 Paradas' },
        ];
        const paceChoices: { id: PaceMode; label: string }[] = [
          { id: 'POUPAR', label: 'Poupar' },
          { id: 'NORMAL', label: 'Normal' },
          { id: 'ATACAR', label: 'Atacar' },
        ];
        const tyreChoices: { id: SimTyreMgmt; label: string }[] = [
          { id: 'CONSERVADOR', label: 'Conserv.' },
          { id: 'EQUILIBRADO', label: 'Equilibr.' },
          { id: 'AGRESSIVO', label: 'Agressivo' },
        ];
        const scChoices: { id: SimSafetyCarBehavior; label: string }[] = [
          { id: 'CONSERVADOR', label: 'Conserv.' },
          { id: 'OPORTUNISTA', label: 'Oportun.' },
          { id: 'AGRESSIVO', label: 'Agressivo' },
        ];
        const rainChoices: { id: SimRainReaction; label: string }[] = [
          { id: 'ANTECIPADA', label: 'Antecip.' },
          { id: 'IMEDIATA', label: 'Imediata' },
          { id: 'ARRISCADA', label: 'Arriscada' },
        ];

        const btnClass = (active: boolean) =>
          `min-h-[42px] px-2 rounded-lg text-xs font-semibold border transition-colors cursor-pointer ${
            active
              ? 'bg-white text-[#08090C] border-white'
              : 'bg-white/[0.04] text-slate-300 border-white/10 hover:bg-white/10'
          }`;

        return (
          <div
            className="fixed inset-0 z-50 bg-black/80 flex items-center justify-center p-3 sm:p-4 overflow-y-auto"
            onClick={() => setShowSimConfirm(false)}
          >
            <div
              role="dialog"
              aria-modal="true"
              aria-labelledby="sim-strategy-title"
              className="apex-card max-w-lg w-full p-5 sm:p-6 space-y-4 border border-white/20 my-auto max-h-[92vh] overflow-y-auto"
              onClick={(e) => e.stopPropagation()}
            >
              <div>
                <span className="text-xs font-medium text-slate-400">
                  Simulação Oficial · {circuit.gpName} · {WEATHER_LABEL[mainWeather].text}
                </span>
                <h4 id="sim-strategy-title" className="font-display text-2xl font-bold text-white mt-0.5">
                  Configurar estratégia da simulação
                </h4>
              </div>

              <div className="space-y-3">
                {/* Composto inicial */}
                <div>
                  <span className="text-xs font-medium text-slate-300 block mb-1.5">Composto inicial</span>
                  <div className="grid grid-cols-5 gap-1.5">
                    {compoundChoices.map((cmp) => {
                      const active = simStrategy.startingCompound === cmp;
                      return (
                        <button
                          key={cmp}
                          type="button"
                          onClick={() => {
                            setMainStartingCompound(cmp);
                            setSimStrategy((prev) => ({ ...prev, startingCompound: cmp }));
                          }}
                          className={btnClass(active)}
                        >
                          <span className="inline-flex items-center justify-center gap-1">
                            <span
                              className="w-2.5 h-2.5 rounded-full shrink-0 border border-black/30"
                              style={{ backgroundColor: COMPOUND_META[cmp].color }}
                            />
                            {COMPOUND_META[cmp].short}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Estratégia de paradas */}
                {tierFeat.hasPitStop && (
                  <div>
                    <span className="text-xs font-medium text-slate-300 block mb-1.5">Estratégia de paradas</span>
                    <div className="grid grid-cols-4 gap-1.5">
                      {pitChoices.map((opt) => (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => setSimStrategy((prev) => ({ ...prev, pitStrategy: opt.id }))}
                          className={btnClass(simStrategy.pitStrategy === opt.id)}
                        >
                          {opt.label}
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                {/* Ritmo de corrida */}
                <div>
                  <span className="text-xs font-medium text-slate-300 block mb-1.5">Ritmo de corrida</span>
                  <div className="grid grid-cols-3 gap-1.5">
                    {paceChoices.map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => setSimStrategy((prev) => ({ ...prev, racePace: opt.id }))}
                        className={btnClass(simStrategy.racePace === opt.id)}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Gerenciamento de pneus */}
                <div>
                  <span className="text-xs font-medium text-slate-300 block mb-1.5">Gerenciamento de pneus</span>
                  <div className="grid grid-cols-3 gap-1.5">
                    {tyreChoices.map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => setSimStrategy((prev) => ({ ...prev, tyreManagement: opt.id }))}
                        className={btnClass(simStrategy.tyreManagement === opt.id)}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Safety Car & Reação à chuva */}
                {tierFeat.hasSafetyCar && (
                  <div>
                    <span className="text-xs font-medium text-slate-300 block mb-1.5">Comportamento sob Safety Car</span>
                    <div className="grid grid-cols-3 gap-1.5">
                      {scChoices.map((opt) => (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => setSimStrategy((prev) => ({ ...prev, safetyCarBehavior: opt.id }))}
                          className={btnClass(simStrategy.safetyCarBehavior === opt.id)}
                        >
                          {opt.label}
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                {tierFeat.hasPitStop && (
                  <div>
                    <span className="text-xs font-medium text-slate-300 block mb-1.5">Reação à chuva</span>
                    <div className="grid grid-cols-3 gap-1.5">
                      {rainChoices.map((opt) => (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => setSimStrategy((prev) => ({ ...prev, rainReaction: opt.id }))}
                          className={btnClass(simStrategy.rainReaction === opt.id)}
                        >
                          {opt.label}
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </div>

              <div className="divide-y divide-white/[0.08] rounded-xl bg-white/[0.04] border border-white/10 text-sm">
                <div className="flex items-center justify-between px-4 py-2">
                  <span className="text-slate-400">Plano</span>
                  <span className="font-mono-num font-bold text-white">{strat.planLabel}</span>
                </div>
                <div className="flex items-center justify-between px-4 py-2">
                  <span className="text-slate-400">Janela de pit</span>
                  <span className="font-mono-num font-bold text-white">{strat.pitWindowLabel}</span>
                </div>
                <div className="flex items-center justify-between px-4 py-2">
                  <span className="text-slate-400">Recompensas</span>
                  <span className="font-semibold text-slate-200">XP/RP 70% · Pontos 100%</span>
                </div>
              </div>

              <p className="text-xs text-slate-400">
                Mesmo motor, física, incidentes e confiabilidade da corrida manual — sem penalidade oculta.
                {state.ironman ? ' No Ironman, fica registrado no seu legado.' : ''}
              </p>

              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => setShowSimConfirm(false)}
                  className="flex-1 min-h-[46px] rounded-lg bg-white/10 hover:bg-white/15 text-sm font-semibold text-slate-200 cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="button"
                  onClick={handleConfirmSimulateFromStart}
                  className="flex-1 min-h-[46px] rounded-lg text-sm font-bold text-white cursor-pointer"
                  style={{ backgroundColor: team.primaryColor }}
                >
                  Simular agora
                </button>
              </div>
            </div>
          </div>
        );
      })()}

      {/* ==================== MODAL: TEAM RADIO ==================== */}
      {activeRadio && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="radio-modal-title"
            className="apex-hero-card p-5 sm:p-6 max-w-md w-full"
          >
            <div id="radio-modal-title" className="flex items-center gap-2 text-xs font-bold uppercase mb-1" style={{ color: team.primaryColor }}>
              <Radio className="w-4 h-4" />
              {activeRadio.sender}
            </div>
            <p className="text-base text-white font-medium my-3 leading-relaxed">{activeRadio.message}</p>

            <div className="space-y-2.5 mt-4">
              {activeRadio.options.map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => handleRadioChoice(opt)}
                  className="w-full min-h-[52px] p-3.5 rounded-lg bg-white/[0.05] hover:bg-white/[0.12] active:scale-[0.98] border border-white/15 text-left cursor-pointer"
                >
                  <div className="text-sm font-semibold text-white">{opt.label}</div>
                  <div className="text-xs text-slate-300 mt-0.5">{opt.effectDesc}</div>
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* ==================== MOBILE FIXED RACE BAR (>=44px touch targets, safe-area) ==================== */}
      {stage === 'RACE' && (
        <div className="lg:hidden fixed bottom-0 inset-x-0 z-40 bg-[#0E1118]/95 backdrop-blur-md border-t border-white/15 px-2.5 pt-2 pb-safe">
          {canOrderSwap && (
            <button
              type="button"
              onClick={handleOrderSwap}
              className="w-full min-h-[40px] mb-1.5 px-3 rounded-lg bg-white/[0.08] border border-white/20 text-white text-xs font-bold active:scale-[0.98] cursor-pointer"
            >
              Ordenar Troca ({canOrderSwap.surname})
            </button>
          )}
          {tierFeat.hasErs && (
            <div className="grid grid-cols-4 gap-1.5 mb-1.5">
              {(
                [
                  ['COLHER', 'ERS +', 'bg-emerald-600 text-white'],
                  ['NEUTRO', 'ERS 0', 'bg-white text-black'],
                  ['ATACAR', 'ERS ⚡', 'bg-[var(--team-accent)] text-black'],
                ] as const
              ).map(([mode, lbl, activeCls]) => {
                const emptyBlock = mode === 'ATACAR' && (playerCar?.ersPercent ?? 0) <= 0;
                return (
                  <button
                    key={mode}
                    type="button"
                    disabled={Boolean(playerCar?.dnf) || lap >= totalLaps || emptyBlock}
                    onClick={() => setErsMode(mode)}
                    className={`min-h-[44px] px-2 rounded-lg text-xs font-bold active:scale-[0.97] disabled:opacity-40 cursor-pointer whitespace-nowrap ${
                      ersMode === mode ? activeCls : 'bg-white/10 text-slate-200'
                    }`}
                  >
                    {lbl}
                  </button>
                );
              })}
              <div className="min-h-[44px] px-2 rounded-lg bg-black/40 border border-white/10 flex flex-col items-center justify-center">
                <span className="text-xs font-mono-num font-bold text-slate-200 leading-none">
                  {Math.round(playerCar?.ersPercent ?? 80)}%
                </span>
                <span className="w-full h-1.5 rounded-full bg-white/10 overflow-hidden mt-1">
                  <span
                    className="block h-full bg-[var(--team-accent)]"
                    style={{ width: `${playerCar?.ersPercent ?? 80}%` }}
                  />
                </span>
              </div>
            </div>
          )}

          <div className="grid grid-cols-4 gap-1.5 mb-1.5">
            {(
              [
                ['ATACAR', 'Atacar', 'bg-red-600 text-white'],
                ['NORMAL', 'Normal', 'bg-white text-black'],
                ['POUPAR', 'Poupar', 'bg-emerald-600 text-white'],
              ] as const
            ).map(([mode, shortLabel, activeCls]) => (
              <button
                key={mode}
                type="button"
                disabled={Boolean(playerCar?.dnf) || lap >= totalLaps}
                onClick={() => setPaceMode(mode)}
                className={`min-h-[44px] px-2 rounded-lg text-xs font-bold active:scale-[0.97] disabled:opacity-40 cursor-pointer whitespace-nowrap ${
                  paceMode === mode ? activeCls : 'bg-white/10 text-slate-200'
                }`}
              >
                {shortLabel}
              </button>
            ))}

            <button
              type="button"
              onClick={() => setSpeed((s) => (s === 1 ? 2 : s === 2 ? 4 : 1))}
              className="min-h-[44px] px-2 rounded-lg bg-white/10 text-white text-xs font-mono-num font-bold active:scale-[0.97] cursor-pointer"
              aria-label={`Velocidade ${speed}x, tocar para alternar`}
            >
              Vel {speed}x
            </button>
          </div>

          <div className={`grid ${tierFeat.hasPitStop ? 'grid-cols-4' : 'grid-cols-3'} gap-1.5`}>
            {tierFeat.hasPitStop && (
              <button
                type="button"
                disabled={Boolean(playerCar?.dnf) || lap >= totalLaps}
                onClick={() => {
                  wasAutoBeforeModalRef.current = autoPlaying;
                  setAutoPlaying(false);
                  setShowPitModal(true);
                }}
                className="min-h-[44px] px-2 rounded-lg bg-white/10 border border-white/25 text-white text-xs font-bold active:scale-[0.97] disabled:opacity-40 cursor-pointer truncate"
              >
                {queuedPit ? `Pit (${queuedPit.compound.slice(0, 3)})` : 'Pit Stop'}
              </button>
            )}
            <button
              type="button"
              disabled={lap >= totalLaps}
              onClick={advanceLap}
              className="min-h-[44px] px-2 rounded-lg bg-white/10 text-white text-xs font-bold active:scale-[0.97] disabled:opacity-40 cursor-pointer"
            >
              +1 Volta
            </button>
            <button
              type="button"
              disabled={lap >= totalLaps}
              onClick={() => setAutoPlaying((a) => !a)}
              className="min-h-[44px] px-2 rounded-lg text-white text-xs font-bold active:scale-[0.97] disabled:opacity-40 cursor-pointer"
              style={{ backgroundColor: team.primaryColor }}
            >
              {autoPlaying ? 'Pausar' : 'Auto'}
            </button>
            <button
              type="button"
              disabled={lap >= totalLaps}
              onClick={handleSkipRace}
              className="min-h-[44px] px-2 rounded-lg bg-white/10 text-slate-200 text-xs font-bold active:scale-[0.97] disabled:opacity-40 cursor-pointer"
            >
              Simular
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
