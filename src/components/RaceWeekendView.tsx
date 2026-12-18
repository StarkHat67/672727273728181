import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { motion } from 'framer-motion';
import {
  AlertTriangle,
  BatteryCharging,
  CloudRain,
  FastForward,
  Flag,
  Flame,
  Gauge,
  Lock,
  Play,
  Radio,
  Shield,
  SlidersHorizontal,
  Sparkles,
  Sun,
  Timer,
  Trophy,
  Wrench,
  Zap,
} from 'lucide-react';
import { TIER_CONFIG } from '../data/teams';
import {
  createInitialRaceGrid,
  finalizeRaceResults,
  formatLapTime,
  generateWeatherForecast,
  getRaceLaps,
  getSetupFeedback,
  getSprintLaps,
  OvertakeDuel,
  QualiEntry,
  RaceCarState,
  RadioPrompt,
  simulateQualifying,
  simulateSingleLap,
  simulateSprintQuick,
} from '../engine/raceEngine';
import {
  evaluateTeamSwapOrder,
  getDriverStandings,
  getPlayerTeam,
  isSprintWeekend,
  mulberry32,
  SPRINT_POINTS,
} from '../engine/careerEngine';
import { pickEngineerRadioLine } from '../data/paddockImmersion';
import { soundFX } from '../engine/sound';
import {
  CareerState,
  CarSetup,
  CircuitData,
  ErsMode,
  FlagState,
  PaceMode,
  RaceWeekendResult,
  SetupFeedback,
  TireCompound,
  WeatherCondition,
  WeatherForecast,
} from '../types/game';
import { PodiumCeremony } from './PodiumCeremony';
import { PressConferenceModal, type PressDeltas } from './PressConferenceModal';
import { TeamBadge } from './TeamBadge';

interface RaceWeekendViewProps {
  state: CareerState;
  circuit: CircuitData;
  initialSpeed: 1 | 2 | 4;
  animationsEnabled?: boolean;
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
  | 'PRACTICE'
  | 'QUALI_CHOICE'
  | 'QUALI_RUN'
  | 'SPRINT_RESULTS'
  | 'LIGHTS_OUT'
  | 'RACE'
  | 'PODIUM'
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
  CHUVA_FORTE: { text: 'Chuva Forte', icon: <CloudRain className="w-4 h-4 text-sky-400" /> },
  SECANDO: { text: 'Trilho Secando', icon: <Sun className="w-4 h-4 text-sky-300" /> },
};

export const RaceWeekendView: React.FC<RaceWeekendViewProps> = ({
  state,
  circuit,
  initialSpeed,
  animationsEnabled = true,
  onComplete,
  onCancel,
}) => {
  const team = getPlayerTeam(state);
  const sprintWeekend = isSprintWeekend(state, circuit.id);
  const mainTotalLaps = getRaceLaps(circuit, state.tier);
  const sprintTotalLaps = getSprintLaps(circuit, state.tier);
  const rngRef = useRef(mulberry32(state.seed + state.year * 541 + state.round * 89));

  const [stage, setStage] = useState<WeekendStage>('PRACTICE');
  const [practiceChoice, setPracticeChoice] = useState<'SETUP' | 'PNEUS' | 'QUALI' | null>(null);
  const [practiceBonus, setPracticeBonus] = useState({ pace: 0, quali: 0, tyre: 0 });

  // Car setup (3 sliders) & Parc Ferme lock after Quali
  const [carSetup, setCarSetup] = useState<CarSetup>({ wing: 50, suspension: 50, brake: 50 });
  const [setupFeedback, setSetupFeedback] = useState<Record<keyof CarSetup, SetupFeedback> | null>(null);
  const [setupTestCount, setSetupTestCount] = useState(0);
  const [setupLocked, setSetupLocked] = useState(false);

  // Sprint state
  const [isRunningSprint, setIsRunningSprint] = useState(false);
  const [sprintOrder, setSprintOrder] = useState<RaceCarState[]>([]);
  const totalLaps = isRunningSprint ? sprintTotalLaps : mainTotalLaps;

  const [weather, setWeather] = useState<WeatherCondition>(() =>
    rngRef.current() < circuit.rainChance * 0.45 ? (rngRef.current() < 0.35 ? 'CHUVA_FORTE' : 'GAROA') : 'SECO'
  );
  const [forecast] = useState<WeatherForecast>(() =>
    generateWeatherForecast(circuit, mainTotalLaps, weather, state.seed + state.year * 73 + state.round * 31)
  );
  const [rainWarningSent, setRainWarningSent] = useState(false);
  const [startingCompound, setStartingCompound] = useState<TireCompound>(() =>
    weather === 'CHUVA_FORTE' ? 'CHUVA' : weather === 'GAROA' ? 'INTER' : 'MEDIO'
  );
  const [qualiGrid, setQualiGrid] = useState<QualiEntry[]>([]);
  const [qualiPhaseLabel, setQualiPhaseLabel] = useState<'Q1' | 'Q2' | 'Q3'>('Q1');
  const [qualiErrorMsg, setQualiErrorMsg] = useState('');
  const wasAutoBeforeModalRef = useRef(false);

  // Lights out 1..5
  const [lightsCount, setLightsCount] = useState(0);
  const [lightsGoneOut, setLightsGoneOut] = useState(false);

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
  const [shakeScreen, setShakeScreen] = useState(false);

  // Pit stop mini-game (cursor animated via ref directly in DOM, zero 60fps re-render)
  const [showPitModal, setShowPitModal] = useState(false);
  const [selectedCompound, setSelectedCompound] = useState<TireCompound>('DURO');
  const pitCursorRef = useRef(0);
  const pitCursorBarRef = useRef<HTMLDivElement | null>(null);
  const [pitMiniActive, setPitMiniActive] = useState(false);
  const [queuedPit, setQueuedPit] = useState<{ compound: TireCompound; stopSec: number } | null>(null);
  const [perfectPitAchieved, setPerfectPitAchieved] = useState(false);

  // Interactive Duel & Radio
  const [activeDuel, setActiveDuel] = useState<OvertakeDuel | null>(null);
  const [activeRadio, setActiveRadio] = useState<RadioPrompt | null>(null);
  const [moralDelta, setMoralDelta] = useState(0);
  const [trustDelta, setTrustDelta] = useState(0);
  const [teamRelDelta, setTeamRelDelta] = useState(0);

  // Telemetry flags for achievements & rules
  const [wasWetRace, setWasWetRace] = useState(weather !== 'SECO');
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

  // Timers cleanup on unmount
  const timersRef = useRef<number[]>([]);
  useEffect(() => {
    return () => {
      timersRef.current.forEach((id) => window.clearTimeout(id));
    };
  }, []);

  // SVG Track path animation (ref + direct DOM transform; zero 60fps React re-renders)
  const pathRef = useRef<SVGPathElement | null>(null);
  const [trackLength, setTrackLength] = useState(800);
  const lapProgressRef = useRef(0); // 0..1 smooth animation between laps
  const dotRefs = useRef<Record<string, SVGGElement | null>>({});
  const carsRef = useRef<RaceCarState[]>(cars);
  carsRef.current = cars;
  const trackLengthRef = useRef(trackLength);
  trackLengthRef.current = trackLength;
  const confettiRef = useRef<HTMLCanvasElement | null>(null);

  const updateCarDotsDOM = useCallback(() => {
    const pathEl = pathRef.current;
    const list = carsRef.current;
    if (!pathEl || list.length === 0) return;
    const tLen = trackLengthRef.current;
    const leaderTime = list[0]?.totalTimeSec ?? 0;
    const progress = lapProgressRef.current;
    for (let idx = 0; idx < list.length; idx++) {
      const c = list[idx];
      if (c.dnf) continue;
      const gEl = dotRefs.current[c.driverId];
      if (!gEl) continue;
      const gapOffset = Math.min(0.82, Math.max(0, c.totalTimeSec - leaderTime) * 0.012);
      const frac = (((progress - gapOffset - idx * 0.006) % 1) + 1) % 1;
      const len = Math.max(0, Math.min(tLen, frac * tLen));
      const pt = pathEl.getPointAtLength(len);
      gEl.setAttribute('transform', `translate(${pt.x}, ${pt.y})`);
    }
  }, []);

  useEffect(() => {
    if (pathRef.current) {
      const len = pathRef.current.getTotalLength();
      trackLengthRef.current = len;
      setTrackLength(len);
    }
  }, [stage, circuit.id]);

  // Keep DOM transforms synced whenever cars or trackLength update
  useEffect(() => {
    updateCarDotsDOM();
  }, [cars, trackLength, updateCarDotsDOM]);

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
    setStage('QUALI_CHOICE');
  };

  const handleTestSetup = () => {
    soundFX.click();
    const nextRun = setupTestCount + 1;
    setSetupTestCount(nextRun);
    const fb = getSetupFeedback(
      carSetup,
      circuit,
      engRating,
      state.seed + state.year * 17 + state.round * 29 + nextRun * 11
    );
    setSetupFeedback(fb);
  };

  const handleRunQuali = (risk: 'SEGURO' | 'ARRISCADO') => {
    soundFX.click();
    // Parc Ferme locks setup after Qualifying
    setSetupLocked(true);
    const { grid, playerError } = simulateQualifying(
      state,
      circuit,
      weather,
      risk,
      practiceBonus.quali,
      carSetup
    );
    setQualiGrid(grid);
    const playerPos = grid.findIndex((g) => g.isPlayer);
    if (weather === 'CHUVA_FORTE') setStartingCompound('CHUVA');
    else if (weather === 'GAROA') setStartingCompound('INTER');
    else setStartingCompound(playerPos >= 0 && playerPos < 6 ? 'MACIO' : playerPos < 14 ? 'MEDIO' : 'DURO');

    setQualiErrorMsg(
      playerError ? 'Você escapou na curva 9 durante a volta arriscada e perdeu tempo precioso!' : ''
    );
    setQualiPhaseLabel('Q1');
    setStage('QUALI_RUN');
  };

  const displayedQualiList = useMemo(() => {
    if (qualiGrid.length === 0) return [];
    if (qualiPhaseLabel === 'Q1') {
      return [...qualiGrid].sort((a, b) => a.q1Sec - b.q1Sec);
    }
    if (qualiPhaseLabel === 'Q2') {
      const inQ2 = qualiGrid.filter((q) => q.eliminatedIn !== 'Q1').sort((a, b) => (a.q2Sec ?? 999) - (b.q2Sec ?? 999));
      const outQ1 = qualiGrid.filter((q) => q.eliminatedIn === 'Q1').sort((a, b) => a.q1Sec - b.q1Sec);
      return [...inQ2, ...outQ1];
    }
    return qualiGrid;
  }, [qualiGrid, qualiPhaseLabel]);

  const startLightsOut = (asSprint = false, overrideGrid?: QualiEntry[]) => {
    soundFX.click();
    const gridToUse = overrideGrid ?? qualiGrid;
    const initialGrid = createInitialRaceGrid(state, gridToUse, weather, startingCompound);
    setIsRunningSprint(asSprint);
    setCars(initialGrid);
    setLap(0);
    setFlag('VERDE');
    setErsMode('NEUTRO');
    setQueuedPit(null);
    setLapHistory([]);
    setLightsCount(0);
    setLightsGoneOut(false);
    setStage('LIGHTS_OUT');

    for (let i = 1; i <= 5; i++) {
      timersRef.current.push(
        window.setTimeout(() => {
          setLightsCount(i);
          soundFX.lightBeep();
        }, i * 480)
      );
    }
    timersRef.current.push(
      window.setTimeout(() => {
        setLightsGoneOut(true);
        soundFX.lightsOut();
        soundFX.vibrate([45, 40, 85]);
      }, 3100)
    );
    timersRef.current.push(
      window.setTimeout(() => {
        setStage('RACE');
        setAutoPlaying(true);
        setTicker((prev) => [
          asSprint
            ? `LARGADA DA SPRINT (${sprintTotalLaps} voltas)! Sem pit obrigatório!`
            : `LUZES APAGADAS! Começa o ${circuit.gpName}!`,
          ...prev,
        ]);
      }, 3750)
    );
  };

  const handleSimulateSprintQuick = () => {
    soundFX.click();
    const { sprintOrder: sOrder } = simulateSprintQuick({
      state,
      circuit,
      grid: qualiGrid,
      weather,
      playerSetup: carSetup,
      playerCompound: startingCompound,
      practiceBonus,
      seed: state.seed + state.year * 193 + state.round * 61,
    });
    setSprintOrder(sOrder);
    setIsRunningSprint(false);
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
      playerTeam: team,
      playerState: state,
      pendingPitCompound: queuedPit?.compound ?? null,
      pendingPitTimeSec: queuedPit?.stopSec ?? null,
      practiceBonus,
      playerSetup: carSetup,
      isSprint: isRunningSprint,
      forecast: isRunningSprint ? undefined : forecast,
      rainWarningSent,
      warnedTwoCompound,
      wasWetSoFar: wasWetRace,
      hadRedFlagSoFar: hadRedFlag,
      rng: rngRef.current,
    });

    setCars(res.cars);
    setLap(nextLap);
    setWeather(res.newWeather);
    setFlag(res.newFlag);
    setQueuedPit(null);
    if (res.rainRadarWarning) setRainWarningSent(true);
    if (res.forcedErsNeutral) setErsMode('NEUTRO');
    if (!autoPlaying) {
      lapProgressRef.current = (lapProgressRef.current + 0.25) % 1;
    }

    if (res.newWeather !== 'SECO') setWasWetRace(true);
    if (res.newFlag === 'VERMELHA') {
      setHadRedFlag(true);
      soundFX.vibrate([70, 35, 70]);
    }
    const pCar = res.cars.find((c) => c.isPlayer);
    if (pCar) setMinTyreHealth((prev) => Math.min(prev, pCar.tyreHealth));

    if (res.collisionShock) {
      setShakeScreen(true);
      soundFX.alert();
      soundFX.vibrate([65, 30, 50]);
      timersRef.current.push(window.setTimeout(() => setShakeScreen(false), 400));
    }

    const posRecord: Record<string, number> = {};
    res.cars.forEach((c) => {
      posRecord[c.driverId] = c.position;
    });
    const nextHistory = [...lapHistory, { lap: nextLap, positions: posRecord }];
    setLapHistory(nextHistory);

    if (res.eventsLog.length > 0) {
      setTicker((prev) => [...res.eventsLog.reverse(), ...prev].slice(0, 24));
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
          rngRef.current
        );
        setTicker((prev) => [`📻 ${engName}: "${line}"`, ...prev].slice(0, 24));
      }
      setCars(sortedFinal);
      setFinalOrder(sortedFinal);
      setFinalResult(enrichedResult);
      setAutoPlaying(false);
      timersRef.current.push(
        window.setTimeout(() => {
          setStage(enrichedResult.finishPos <= 3 && !enrichedResult.dnf ? 'PODIUM' : 'RESULTS');
          soundFX.achievement();
        }, 650)
      );
      return;
    }

    if (res.duel) {
      wasAutoBeforeModalRef.current = autoPlaying;
      setAutoPlaying(false);
      setActiveDuel(res.duel);
      soundFX.vibrate([35, 35, 35]);
    } else if (res.radio) {
      if (res.radio.id.startsWith('radio_two_compound_')) {
        setWarnedTwoCompound(true);
      }
      wasAutoBeforeModalRef.current = autoPlaying;
      setAutoPlaying(false);
      setActiveRadio(res.radio);
    }
  }, [
    stage,
    activeDuel,
    activeRadio,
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
    finalResult,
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

  // Keyboard shortcuts (without re-attaching on 60fps lapProgress ticks)
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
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
  }, [stage, pitMiniActive, showPitModal, activeDuel, activeRadio, autoPlaying]);

  const handleSkipRace = () => {
    if (finalResult || lap >= totalLaps) return;
    setAutoPlaying(false);
    let curCars = [...cars];
    let curWeather = weather;
    let curFlag = flag;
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

      if (!autoPitCompound && pCar && !pCar.dnf && curFlag !== 'VERMELHA' && curLap < totalLaps - 1) {
        const isDry = curWeather === 'SECO' || curWeather === 'SECANDO';
        const wrongTires =
          (curWeather === 'CHUVA_FORTE' && pCar.compound !== 'CHUVA') ||
          (curWeather === 'GAROA' && pCar.compound !== 'INTER' && pCar.compound !== 'CHUVA') ||
          (isDry && (pCar.compound === 'INTER' || pCar.compound === 'CHUVA'));

        const dryUsed = new Set<TireCompound>(
          (pCar.compoundsUsed ?? [pCar.compound]).filter(
            (cmp) => cmp === 'MACIO' || cmp === 'MEDIO' || cmp === 'DURO'
          )
        );
        const needsTwoCompound = state.tier !== 'KART' && isDry && dryUsed.size < 2;
        const plannedTwoCompoundLap = needsTwoCompound && curLap >= Math.round(totalLaps * 0.52) && pCar.pitStops === 0;

        if (
          wrongTires ||
          pCar.tyreHealth < 38 ||
          (curFlag === 'SC' && pCar.tyreHealth < 65 && pCar.pitStops === 0) ||
          plannedTwoCompoundLap
        ) {
          const remaining = totalLaps - curLap;
          if (curWeather === 'CHUVA_FORTE') {
            autoPitCompound = 'CHUVA';
          } else if (curWeather === 'GAROA') {
            autoPitCompound = 'INTER';
          } else if (state.tier !== 'KART') {
            const unusedDry = (['MACIO', 'MEDIO', 'DURO'] as TireCompound[]).filter((cmp) => !dryUsed.has(cmp));
            const pool = unusedDry.length > 0 ? unusedDry : (['MACIO', 'MEDIO', 'DURO'] as TireCompound[]);
            if (remaining <= 9 && pool.includes('MACIO')) autoPitCompound = 'MACIO';
            else if (remaining <= 16 && pool.includes('MEDIO')) autoPitCompound = 'MEDIO';
            else if (pool.includes('DURO')) autoPitCompound = 'DURO';
            else autoPitCompound = pool[0];
          } else {
            autoPitCompound = remaining <= 6 ? 'MACIO' : 'DURO';
          }
          autoPitStopSec = 2.4;
        }
      }

      const res = simulateSingleLap({
        cars: curCars,
        lap: curLap,
        totalLaps,
        circuit,
        weather: curWeather,
        flag: curFlag,
        playerPace: paceMode,
        playerErsMode: ersMode,
        playerTeam: team,
        playerState: state,
        pendingPitCompound: autoPitCompound,
        pendingPitTimeSec: autoPitStopSec,
        practiceBonus,
        playerSetup: carSetup,
        isSprint: isRunningSprint,
        forecast: isRunningSprint ? undefined : forecast,
        rainWarningSent: true,
        warnedTwoCompound: true,
        wasWetSoFar: wet,
        hadRedFlagSoFar: red,
        rng: rngRef.current,
      });
      curCars = res.cars;
      curWeather = res.newWeather;
      curFlag = res.newFlag;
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
    setCars(sortedFinal);
    setFinalOrder(sortedFinal);
    setLap(totalLaps);
    setLapHistory(curHist);
    setQueuedPit(null);
    setFinalResult(enrichedResult);
    setStage(enrichedResult.finishPos <= 3 && !enrichedResult.dnf ? 'PODIUM' : 'RESULTS');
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
    soundFX.click();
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
      const success = rng() < 0.45 + skill * 0.045 + traitBonus;
      if (success) {
        deltaSec = -1.0;
        msg = `Manobra brilhante! Você superou o duelo contra ${activeDuel.opponentName} (-1.0s)!`;
        setMoralDelta((m) => m + 3);
      } else {
        deltaSec = 1.1;
        msg = `Freada no limite com ${activeDuel.opponentName} — você perde tempo na saída (+1.1s).`;
      }
    } else if (choice === 'WAIT') {
      deltaSec = 0.25;
      waitPreserve = true;
      msg = `Você segurou o ataque, cedeu +0.25s mas preservou pneus (+3%) e bateria ERS (+10%).`;
    } else {
      setShowPitModal(true);
      setTicker((prev) => [`Estratégia de undercut acionada! Escolha seus pneus no box.`, ...prev]);
      setActiveDuel(null);
      return;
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

  // Initial/per-lap SVG car coordinates along circuit (DOM transforms updated via ref between laps)
  const carDots = useMemo(() => {
    if (!pathRef.current || cars.length === 0) return [];
    const leaderTime = cars[0]?.totalTimeSec ?? 0;
    const progress = lapProgressRef.current;
    return cars.map((c, idx) => {
      if (c.dnf) return null;
      const gapOffset = Math.min(0.82, Math.max(0, c.totalTimeSec - leaderTime) * 0.012);
      const frac = (((progress - gapOffset - idx * 0.006) % 1) + 1) % 1;
      const len = Math.max(0, Math.min(trackLength, frac * trackLength));
      const pt = pathRef.current!.getPointAtLength(len);
      return {
        car: c,
        x: pt.x,
        y: pt.y,
      };
    });
  }, [cars, trackLength]);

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
        {/* Top Weekend Header (Hero Card) */}
        <div className="apex-hero-card px-4 sm:px-5 py-3.5 mb-4 sm:mb-5 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <TeamBadge team={team} size="md" />
            <div className="min-w-0">
              <div className="flex items-center gap-2 text-xs text-slate-400">
                <span>Etapa {state.round + 1}/{state.calendar.length}</span>
                <span>·</span>
                <span className="truncate">{circuit.name}</span>
              </div>
              <h2 className="font-display text-2xl font-extrabold text-white truncate">
                {circuit.flag} {circuit.gpName}
              </h2>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 text-xs">
            {sprintWeekend && (
              <span className="px-2.5 py-1.5 rounded-full bg-amber-500/20 text-amber-300 border border-amber-500/40 font-bold">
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
                <div className="px-3 py-1.5 rounded-full bg-white/[0.05] border border-white/10 font-mono-num font-bold">
                  VOLTA {lap}/{totalLaps}
                </div>
                <div
                  className={`px-3 py-1.5 rounded-full font-semibold ${
                    flag === 'VERDE'
                      ? 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/30'
                      : flag === 'VERMELHA'
                        ? 'bg-red-600/25 text-red-300 border border-red-500/50'
                        : 'bg-amber-500/20 text-amber-300 border border-amber-500/40'
                  }`}
                >
                  {flag === 'SC' ? 'SAFETY CAR' : flag === 'VSC' ? 'VSC' : `BANDEIRA ${flag}`}
                </div>
              </>
            )}
          </div>
        </div>

        {/* ==================== 1. PRACTICE ==================== */}
        {stage === 'PRACTICE' && (
          <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} className="apex-card p-5 sm:p-8 max-w-4xl mx-auto">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div>
                <span className="text-xs uppercase tracking-wider text-slate-400 font-semibold">Sexta-Feira · Treinos Livres</span>
                <h3 className="font-display text-3xl font-bold text-white mt-1 mb-2">
                  Escolha o Programa de Testes
                </h3>
              </div>
              {onCancel && (
                <button
                  type="button"
                  onClick={onCancel}
                  className="min-h-[44px] px-4 py-2 rounded-lg bg-white/5 hover:bg-white/10 active:scale-[0.97] text-xs font-semibold text-slate-200 cursor-pointer"
                >
                  Voltar ao Paddock
                </button>
              )}
            </div>
            <p className="text-sm text-slate-300 mb-4">
              Cada programa de pista gera dados específicos para o fim de semana em {circuit.city}.
            </p>

            {/* Previsão do Tempo com Incerteza */}
            <div className="mb-5 p-4 rounded-xl bg-white/[0.04] border border-white/10 flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2.5 text-sm text-slate-200">
                <CloudRain className="w-5 h-5 text-sky-400 shrink-0" />
                <span>
                  <strong className="text-white">Previsão da Prova:</strong> {forecast.headline}
                </span>
              </div>
              <span className="text-xs font-mono-num text-slate-400">
                Precisão estimada ~75%
              </span>
            </div>

            {/* Acerto do Carro (Setup: 3 Sliders) */}
            <div className="mb-6 p-4 sm:p-5 rounded-xl bg-black/30 border border-white/10 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h4 className="text-sm font-bold text-white flex items-center gap-2">
                    <SlidersHorizontal className="w-4 h-4" style={{ color: team.primaryColor }} />
                    Acerto do Carro (Setup)
                  </h4>
                  <p className="text-xs text-slate-400 mt-0.5">
                    Ajuste antes da classificação. Trava em Parc Fermé após a quali.
                  </p>
                </div>
                <button
                  type="button"
                  disabled={setupLocked}
                  onClick={handleTestSetup}
                  className="min-h-[44px] px-4 rounded-lg bg-white/10 hover:bg-white/20 disabled:opacity-40 text-xs font-semibold text-white active:scale-[0.97] cursor-pointer"
                >
                  Testar Acerto no Treino ({setupTestCount})
                </button>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                {(
                  [
                    ['wing', 'Asa Aerodinâmica', 'Reta', 'Curva'],
                    ['suspension', 'Suspensão', 'Macia', 'Dura'],
                    ['brake', 'Balanço de Freio', 'Dianteiro', 'Traseiro'],
                  ] as const
                ).map(([key, title, leftLbl, rightLbl]) => {
                  const fb = setupFeedback?.[key];
                  const fbCls =
                    fb === 'no ponto'
                      ? 'text-emerald-300 bg-emerald-500/15 border-emerald-500/35'
                      : fb === 'perto'
                        ? 'text-amber-300 bg-amber-500/15 border-amber-500/35'
                        : 'text-rose-300 bg-rose-500/15 border-rose-500/35';
                  return (
                    <div key={key} className="p-3 rounded-lg bg-white/[0.03] border border-white/10 space-y-2">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-semibold text-white">{title}</span>
                        {fb && (
                          <span className={`text-xs font-bold px-2 py-0.5 rounded border capitalize ${fbCls}`}>
                            {fb}
                          </span>
                        )}
                      </div>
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
                        className="w-full accent-[#E10600] cursor-pointer h-8"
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

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <button
                type="button"
                onClick={() => handleSelectPractice('SETUP')}
                className="min-h-[120px] p-5 rounded-xl bg-white/[0.04] hover:bg-white/[0.08] active:scale-[0.98] border border-white/10 hover:border-white/25 text-left transition-all cursor-pointer"
              >
                <Wrench className="w-6 h-6 mb-3" style={{ color: team.primaryColor }} />
                <h4 className="font-semibold text-base text-white">Acerto de Corrida</h4>
                <p className="text-sm text-slate-300 mt-1.5 leading-relaxed">
                  Equilibra suspensão e carga aerodinâmica para domingo.
                </p>
                <span className="inline-block mt-4 text-xs font-semibold text-emerald-400">
                  +{practicePaceVal.toFixed(2)}s Ritmo de Corrida
                </span>
              </button>

              <button
                type="button"
                onClick={() => handleSelectPractice('PNEUS')}
                className="min-h-[120px] p-5 rounded-xl bg-white/[0.04] hover:bg-white/[0.08] active:scale-[0.98] border border-white/10 hover:border-white/25 text-left transition-all cursor-pointer"
              >
                <Timer className="w-6 h-6 mb-3 text-sky-400" />
                <h4 className="font-semibold text-base text-white">Dados de Pneus</h4>
                <p className="text-sm text-slate-300 mt-1.5 leading-relaxed">
                  Stints longos com tanque cheio para mapear desgaste.
                </p>
                <span className="inline-block mt-4 text-xs font-semibold text-sky-400">
                  -{Math.round(practiceTyreVal * 100)}% Desgaste de Borracha
                </span>
              </button>

              <button
                type="button"
                onClick={() => handleSelectPractice('QUALI')}
                className="min-h-[120px] p-5 rounded-xl bg-white/[0.04] hover:bg-white/[0.08] active:scale-[0.98] border border-white/10 hover:border-white/25 text-left transition-all cursor-pointer"
              >
                <Zap className="w-6 h-6 mb-3 text-purple-400" />
                <h4 className="font-semibold text-base text-white">Simulação de Quali</h4>
                <p className="text-sm text-slate-300 mt-1.5 leading-relaxed">
                  Voltas lançadas no limite com pouquíssimo combustível.
                </p>
                <span className="inline-block mt-4 text-xs font-semibold text-purple-400">
                  +{practiceQualiVal.toFixed(2)}s em Classificação
                </span>
              </button>
            </div>
          </motion.div>
        )}

        {/* ==================== 2. QUALI CHOICE ==================== */}
        {stage === 'QUALI_CHOICE' && (
          <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} className="apex-card p-5 sm:p-8 max-w-3xl mx-auto">
            <span className="text-xs uppercase tracking-wider text-slate-400 font-semibold">
              Sábado · Classificação ({practiceChoice})
            </span>
            <h3 className="font-display text-3xl font-bold text-white mt-1 mb-2">
              Estratégia da Volta Decisiva (Push Lap)
            </h3>
            <p className="text-sm text-slate-300 mb-6">
              Como você vai atacar as zebras na sua tentativa final de Q1/Q2/Q3?
            </p>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <button
                type="button"
                onClick={() => handleRunQuali('SEGURO')}
                className="min-h-[110px] p-5 rounded-xl bg-white/[0.04] hover:bg-white/[0.08] active:scale-[0.98] border border-white/10 text-left cursor-pointer"
              >
                <Shield className="w-6 h-6 text-emerald-400 mb-3" />
                <h4 className="font-semibold text-base text-white">Volta Limpa &amp; Segura</h4>
                <p className="text-sm text-slate-300 mt-1">
                  Margem de segurança nas zebras. Zero risco de erro ou volta deletada.
                </p>
              </button>

              <button
                type="button"
                onClick={() => handleRunQuali('ARRISCADO')}
                className="min-h-[110px] p-5 rounded-xl bg-white/[0.04] hover:bg-white/[0.08] active:scale-[0.98] border border-white/10 text-left cursor-pointer"
              >
                <Flame className="w-6 h-6 text-red-500 mb-3" />
                <h4 className="font-semibold text-base text-white">Tudo no Limite (-0.18s potencial)</h4>
                <p className="text-sm text-slate-300 mt-1">
                  Ataca cada milímetro do muro. Pode render pole surpreendente, mas há risco de erro.
                </p>
              </button>
            </div>
          </motion.div>
        )}

        {/* ==================== 3. QUALI RESULTS (Q1 -> Q2 -> Q3 SUSPENSE) ==================== */}
        {stage === 'QUALI_RUN' && (
          <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} className="apex-card p-5 sm:p-8 max-w-5xl mx-auto">
            <div className="flex flex-wrap items-center justify-between gap-4 mb-5">
              <div>
                <span className="text-xs uppercase tracking-wider text-slate-400 font-semibold">
                  {qualiPhaseLabel === 'Q1'
                    ? 'Sessão Q1 Concluída · Corte dos eliminados no Q1'
                    : qualiPhaseLabel === 'Q2'
                      ? 'Sessão Q2 Concluída · Definindo Top 10 do Q3'
                      : 'Sessão Q3 Concluída · Pole Position Definida'}
                </span>
                <h3 className="font-display text-3xl font-bold text-white">
                  {qualiPhaseLabel === 'Q3' ? 'Grid de Largada Oficial' : `Classificação ${qualiPhaseLabel}`}
                </h3>
                {qualiPhaseLabel === 'Q3' && qualiErrorMsg && (
                  <p className="text-xs text-amber-400 mt-1">{qualiErrorMsg}</p>
                )}
              </div>

              {qualiPhaseLabel === 'Q1' ? (
                <button
                  type="button"
                  onClick={() => {
                    soundFX.click();
                    setQualiPhaseLabel('Q2');
                  }}
                  className="w-full sm:w-auto min-h-[48px] px-6 py-3 rounded-lg text-white font-semibold text-sm flex items-center justify-center gap-2 active:scale-[0.97] cursor-pointer"
                  style={{ backgroundColor: team.primaryColor }}
                >
                  Avançar para o Q2
                </button>
              ) : qualiPhaseLabel === 'Q2' ? (
                <button
                  type="button"
                  onClick={() => {
                    soundFX.click();
                    setQualiPhaseLabel('Q3');
                  }}
                  className="w-full sm:w-auto min-h-[48px] px-6 py-3 rounded-lg text-white font-semibold text-sm flex items-center justify-center gap-2 active:scale-[0.97] cursor-pointer"
                  style={{ backgroundColor: team.primaryColor }}
                >
                  Avançar para o Q3
                </button>
              ) : sprintWeekend ? (
                <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto">
                  <button
                    type="button"
                    onClick={handleSimulateSprintQuick}
                    className="flex-1 sm:flex-initial min-h-[48px] px-5 py-3 rounded-lg bg-white/10 hover:bg-white/20 border border-white/20 text-white font-semibold text-sm flex items-center justify-center gap-2 active:scale-[0.97] cursor-pointer"
                  >
                    <FastForward className="w-4 h-4" />
                    Simular Sprint Rápido
                  </button>
                  <button
                    type="button"
                    onClick={() => startLightsOut(true)}
                    className="flex-1 sm:flex-initial min-h-[48px] px-6 py-3 rounded-lg text-white font-semibold text-sm flex items-center justify-center gap-2 active:scale-[0.97] cursor-pointer"
                    style={{ backgroundColor: team.primaryColor }}
                  >
                    <Flag className="w-4 h-4" />
                    Correr Sprint ({sprintTotalLaps}v)
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => startLightsOut(false)}
                  className="w-full sm:w-auto min-h-[48px] px-6 py-3 rounded-lg text-white font-semibold text-sm flex items-center justify-center gap-2 active:scale-[0.97] cursor-pointer"
                  style={{ backgroundColor: team.primaryColor }}
                >
                  <Flag className="w-4 h-4" />
                  Ir para o Grid de Largada
                </button>
              )}
            </div>

            {/* Starting compound selector revealed once Grid is set in Q3 */}
            {qualiPhaseLabel === 'Q3' && (
              <div className="mb-4 p-4 rounded-xl bg-white/[0.03] border border-white/10 flex flex-wrap items-center justify-between gap-3">
                <div>
                  <div className="text-sm font-semibold text-white">Composto de Largada</div>
                  <div className="text-xs text-slate-300 mt-0.5">
                    {state.tier !== 'KART' && weather === 'SECO'
                      ? 'Regra oficial: obrigatório usar pelo menos 2 compostos secos diferentes na corrida (+20s se descumprir).'
                      : `Clima previsto para a largada: ${WEATHER_LABEL[weather].text}.`}
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  {(weather === 'CHUVA_FORTE'
                    ? (['CHUVA'] as TireCompound[])
                    : weather === 'GAROA'
                      ? (['INTER'] as TireCompound[])
                      : (['MACIO', 'MEDIO', 'DURO'] as TireCompound[])
                  ).map((cmp) => {
                    const meta = COMPOUND_META[cmp];
                    const active = startingCompound === cmp;
                    return (
                      <button
                        key={cmp}
                        type="button"
                        onClick={() => setStartingCompound(cmp)}
                        className={`min-h-[44px] px-3.5 py-2 rounded-lg border text-xs font-semibold flex items-center gap-2 active:scale-[0.97] transition-all cursor-pointer ${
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
            )}

            <div className="rounded-xl border border-white/10 bg-black/25 divide-y divide-white/[0.08] max-h-[430px] overflow-y-auto">
              {displayedQualiList.map((q, idx) => {
                const shownTime =
                  qualiPhaseLabel === 'Q1'
                    ? q.q1Sec
                    : qualiPhaseLabel === 'Q2'
                      ? q.q2Sec ?? q.q1Sec
                      : q.bestSec;

                const statusText =
                  qualiPhaseLabel === 'Q1'
                    ? q.eliminatedIn === 'Q1'
                      ? 'Eliminado Q1'
                      : 'Classificado Q2'
                    : qualiPhaseLabel === 'Q2'
                      ? q.eliminatedIn === 'Q1'
                        ? 'Caiu no Q1'
                        : q.eliminatedIn === 'Q2'
                          ? 'Eliminado Q2'
                          : 'Avança ao Q3'
                      : q.eliminatedIn
                        ? `Caiu no ${q.eliminatedIn}`
                        : 'Q3';

                return (
                  <div
                    key={q.driverId}
                    className={`flex items-center justify-between px-4 py-3 gap-3 ${
                      q.isPlayer ? 'bg-white/[0.1]' : ''
                    }`}
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <span className="font-mono-num text-[13px] font-bold w-7 text-slate-300 shrink-0">
                        P{idx + 1}
                      </span>
                      <span className="w-1.5 h-6 rounded-full shrink-0" style={{ backgroundColor: q.teamColor }} />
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
                          {qualiPhaseLabel === 'Q1'
                            ? `Volta Q1 · ${q.teamAbbr}`
                            : `S1 ${q.s1.toFixed(1)} · S2 ${q.s2.toFixed(1)} · S3 ${q.s3.toFixed(1)}`}
                        </div>
                      </div>
                    </div>

                    <div className="text-right shrink-0">
                      <div className="font-mono-num text-[13px] font-bold text-white">
                        {formatLapTime(shownTime)}
                      </div>
                      <div className="text-xs text-slate-400">{statusText}</div>
                    </div>
                  </div>
                );
              })}
            </div>
          </motion.div>
        )}

        {/* ==================== 3.5. SPRINT RESULTS (SETS MAIN RACE GRID) ==================== */}
        {stage === 'SPRINT_RESULTS' && sprintOrder.length > 0 && (
          <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} className="apex-hero-card p-5 sm:p-8 max-w-5xl mx-auto">
            <div className="flex flex-wrap items-center justify-between gap-4 mb-5">
              <div>
                <span className="text-xs uppercase tracking-wider font-bold text-amber-300">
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
                          {c.dnf ? `Abandono (${c.dnfReason})` : idx === 0 ? 'Vencedor da Sprint' : `+${c.gapToLeaderSec.toFixed(1)}s`}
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
          </motion.div>
        )}

        {/* ==================== 4. LIGHTS OUT ==================== */}
        {stage === 'LIGHTS_OUT' && (
          <div className="apex-card p-10 max-w-2xl mx-auto text-center my-8">
            <p className="text-xs uppercase tracking-widest text-slate-400 mb-6">
              Procedimento de Largada · {circuit.gpName}
            </p>
            <div className="inline-flex items-center gap-4 px-8 py-6 rounded-3xl bg-black/80 border border-white/15 shadow-2xl">
              {[1, 2, 3, 4, 5].map((n) => {
                const lit = !lightsGoneOut && lightsCount >= n;
                return (
                  <div
                    key={n}
                    className="w-10 h-10 sm:w-12 sm:h-12 rounded-full border-2 border-white/15 transition-all duration-150"
                    style={{
                      backgroundColor: lit ? '#E10600' : '#1A1C22',
                      boxShadow: lit ? '0 0 26px #E10600' : 'none',
                    }}
                  />
                );
              })}
            </div>
            <h3 className="font-display text-4xl font-extrabold text-white mt-7">
              {lightsGoneOut ? 'LUZES APAGADAS! LARGOU!' : 'Mantenha o giro do motor...'}
            </h3>
          </div>
        )}

        {/* ==================== 5. LIVE ANIMATED RACE ==================== */}
        {stage === 'RACE' && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 sm:gap-5 pb-36 lg:pb-0">
            {/* Timing Tower (order-2 on mobile, left on desktop) */}
            <div className="order-2 lg:order-1 lg:col-span-5 apex-card p-4 flex flex-col max-h-[640px]">
              <div className="flex items-center justify-between mb-3 px-1">
                <span className="text-xs uppercase tracking-wider text-slate-400 font-semibold">
                  Classificação Ao Vivo
                </span>
                <span className="text-xs font-mono-num text-slate-300">Volta {lap}/{totalLaps}</span>
              </div>

              <div className="divide-y divide-white/[0.06] overflow-y-auto pr-1 flex-1">
                {cars.map((c) => {
                  const comp = COMPOUND_META[c.compound];
                  const isFastest = c.driverId === fastestLapCarId && !c.dnf;
                  return (
                    <div
                      key={c.driverId}
                      className={`flex items-center justify-between gap-2 px-2.5 py-2 transition-colors ${
                        c.isPlayer ? 'bg-white/[0.1] rounded-lg' : ''
                      } ${c.dnf ? 'opacity-45' : ''}`}
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <span className="font-mono-num text-[13px] font-bold w-6 text-slate-300 shrink-0">
                          {c.position}
                        </span>
                        <span className="w-1 h-5 rounded-full shrink-0" style={{ backgroundColor: c.teamColor }} />
                        <span className="text-sm font-semibold text-white truncate w-16 sm:w-20">
                          {c.abbr}
                        </span>
                        {c.posDelta > 0 && <span className="text-emerald-400 text-xs font-mono-num">▲{c.posDelta}</span>}
                        {c.posDelta < 0 && <span className="text-red-400 text-xs font-mono-num">▼{Math.abs(c.posDelta)}</span>}
                        {c.drsActive && (
                          <span className="text-xs font-bold text-emerald-300 bg-emerald-500/20 px-1.5 py-0.5 rounded-full">
                            DRS
                          </span>
                        )}
                        {c.inPit && (
                          <span className="text-xs font-bold text-amber-300 bg-amber-500/20 px-1.5 py-0.5 rounded-full">
                            PIT
                          </span>
                        )}
                        {isFastest && (
                          <span className="text-xs font-bold text-purple-300 bg-purple-500/25 px-1.5 py-0.5 rounded-full">
                            VR
                          </span>
                        )}
                      </div>

                      <div className="flex items-center gap-2.5 shrink-0">
                        {!c.dnf ? (
                          <>
                            <span className="font-mono-num text-[13px] text-slate-200 w-16 text-right">
                              {c.position === 1 ? 'LÍDER' : `+${c.gapToLeaderSec.toFixed(1)}s`}
                            </span>
                            <div className="flex items-center gap-1.5">
                              <span
                                className="w-5 h-5 rounded-full border-2 flex items-center justify-center text-xs font-bold text-black"
                                style={{ borderColor: comp.color, backgroundColor: comp.color }}
                                title={comp.label}
                              >
                                {comp.short}
                              </span>
                              <div className="w-9 h-1.5 rounded-full bg-white/10 overflow-hidden">
                                <div
                                  className="h-full rounded-full"
                                  style={{
                                    width: `${c.tyreHealth}%`,
                                    backgroundColor:
                                      c.tyreHealth > 50 ? '#10B981' : c.tyreHealth > 25 ? '#F59E0B' : '#EF4444',
                                  }}
                                />
                              </div>
                            </div>
                          </>
                        ) : (
                          <span className="text-xs text-red-400 font-semibold">ABANDONO</span>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Track Map + Controls + Ticker (order-1 on mobile, right on desktop) */}
            <div className="order-1 lg:order-2 lg:col-span-7 flex flex-col gap-4">
              {/* Top-down SVG Track Canvas */}
              <div className="apex-card p-4 sm:p-5 relative overflow-hidden">
                {weather !== 'SECO' && (
                  <div className="absolute inset-0 pointer-events-none opacity-25 bg-[repeating-linear-gradient(115deg,transparent,transparent_12px,rgba(56,189,248,0.22)_13px,transparent_14px)]" />
                )}

                <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
                  <div className="flex items-center gap-2">
                    <span className="text-xs text-slate-300 font-medium">Mapa da Pista ao Vivo</span>
                    {!autoPlaying && (
                      <span className="text-xs font-bold px-2.5 py-0.5 rounded-full bg-amber-500/20 text-amber-300">
                        PAUSADO
                      </span>
                    )}
                  </div>
                  {playerCar && (
                    <div className="flex flex-wrap items-center gap-3 text-[13px] font-mono-num">
                      <span>Pneu: {Math.round(playerCar.tyreHealth)}%</span>
                      <span>Comb.: {Math.round(playerCar.fuelKg)}%</span>
                      <span className="flex items-center gap-1.5">
                        <BatteryCharging className="w-4 h-4 text-sky-400" />
                        <span>ERS: {Math.round(playerCar.ersPercent)}%</span>
                        <span className="w-14 h-2 rounded-full bg-white/10 overflow-hidden inline-block">
                          <span
                            className="block h-full rounded-full transition-all duration-200"
                            style={{
                              width: `${playerCar.ersPercent}%`,
                              backgroundColor:
                                playerCar.ersPercent > 40 ? '#38BDF8' : playerCar.ersPercent > 15 ? '#F59E0B' : '#EF4444',
                            }}
                          />
                        </span>
                      </span>
                    </div>
                  )}
                </div>
                {!isRunningSprint && (
                  <div className="mb-2 px-3 py-1.5 rounded-lg bg-white/[0.03] border border-white/10 text-xs text-slate-300 flex items-center gap-2">
                    <CloudRain className="w-3.5 h-3.5 text-sky-400 shrink-0" />
                    <span className="truncate">{forecast.headline}</span>
                  </div>
                )}

                <svg viewBox="0 0 400 245" className="w-full h-[210px] sm:h-[290px]">
                  <path
                    d={circuit.svgPath}
                    fill="none"
                    stroke="rgba(255,255,255,0.12)"
                    strokeWidth="16"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                  <path
                    ref={pathRef}
                    d={circuit.svgPath}
                    fill="none"
                    stroke="#1D202A"
                    strokeWidth="11"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                  <path
                    d={circuit.svgPath}
                    fill="none"
                    stroke="rgba(255,255,255,0.15)"
                    strokeWidth="1.5"
                    strokeDasharray="6 6"
                  />

                  {carDots.map((dot) => {
                    if (!dot) return null;
                    const { car, x, y } = dot;
                    return (
                      <g
                        key={car.driverId}
                        ref={(el) => {
                          dotRefs.current[car.driverId] = el;
                        }}
                        transform={`translate(${x}, ${y})`}
                      >
                        {car.isPlayer && (
                          <circle r="11" fill={car.teamColor} fillOpacity="0.28" />
                        )}
                        <circle
                          r={car.isPlayer ? 6.5 : 4.5}
                          fill={car.teamColor}
                          stroke={car.isPlayer ? '#FFFFFF' : '#08090C'}
                          strokeWidth={car.isPlayer ? 2 : 1.2}
                        />
                        {car.isPlayer && (
                          <text
                            y="-11"
                            textAnchor="middle"
                            fill="#FFFFFF"
                            fontSize="11"
                            fontWeight="800"
                            fontFamily="Barlow Condensed"
                          >
                            VOCÊ P{car.position}
                          </text>
                        )}
                      </g>
                    );
                  })}
                </svg>

                {/* Desktop Pace, ERS & Pit Controls */}
                <div className="hidden lg:flex mt-3 pt-3 border-t border-white/10 flex-col gap-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="flex items-center gap-1.5">
                      {(
                        [
                          ['ATACAR', 'Atacar (1)', 'bg-red-600'],
                          ['NORMAL', 'Normal (2)', 'bg-white text-black'],
                          ['POUPAR', 'Poupar (3)', 'bg-emerald-600'],
                        ] as const
                      ).map(([mode, label, activeCls]) => (
                        <button
                          key={mode}
                          type="button"
                          disabled={Boolean(playerCar?.dnf) || lap >= totalLaps}
                          onClick={() => setPaceMode(mode)}
                          className={`min-h-[44px] px-3.5 py-2 rounded-lg text-xs font-semibold transition-all active:scale-[0.97] disabled:opacity-40 cursor-pointer ${
                            paceMode === mode ? activeCls : 'bg-white/5 text-slate-300 hover:bg-white/10'
                          }`}
                        >
                          {label}
                        </button>
                      ))}
                    </div>

                    {/* Separate 3-state ERS Control */}
                    <div className="flex items-center gap-1.5 bg-white/[0.03] border border-white/10 p-1 rounded-lg">
                      <span className="text-xs font-bold text-sky-300 px-2 flex items-center gap-1">
                        <BatteryCharging className="w-3.5 h-3.5" />
                        ERS
                      </span>
                      {(
                        [
                          ['COLHER', 'Colher', 'bg-emerald-600 text-white'],
                          ['NEUTRO', 'Neutro', 'bg-white text-black'],
                          ['ATACAR', 'Atacar', 'bg-sky-500 text-black'],
                        ] as const
                      ).map(([mode, label, activeCls]) => {
                        const emptyBlock = mode === 'ATACAR' && (playerCar?.ersPercent ?? 0) <= 0;
                        return (
                          <button
                            key={mode}
                            type="button"
                            disabled={Boolean(playerCar?.dnf) || lap >= totalLaps || emptyBlock}
                            onClick={() => setErsMode(mode)}
                            className={`min-h-[40px] px-3 rounded-lg text-xs font-bold active:scale-[0.97] disabled:opacity-40 cursor-pointer ${
                              ersMode === mode ? activeCls : 'text-slate-300 hover:bg-white/10'
                            }`}
                          >
                            {label}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center justify-end gap-2">
                    {canOrderSwap && (
                      <button
                        type="button"
                        onClick={handleOrderSwap}
                        className="min-h-[40px] px-3 rounded-lg bg-amber-500/20 hover:bg-amber-500/35 border border-amber-400/50 text-amber-200 text-xs font-bold active:scale-[0.97] cursor-pointer"
                      >
                        Ordenar Troca ({canOrderSwap.surname})
                      </button>
                    )}
                    <button
                      type="button"
                      disabled={Boolean(playerCar?.dnf) || lap >= totalLaps}
                      onClick={() => {
                        wasAutoBeforeModalRef.current = autoPlaying;
                        setAutoPlaying(false);
                        setShowPitModal(true);
                      }}
                      className="min-h-[44px] px-4 py-2 rounded-lg bg-white/10 hover:bg-white/20 active:scale-[0.97] disabled:opacity-40 border border-white/25 text-white text-xs font-semibold cursor-pointer"
                    >
                      {queuedPit ? `Pit Agendado (${queuedPit.compound})` : 'Pit Stop (P)'}
                    </button>

                    <button
                      type="button"
                      disabled={lap >= totalLaps}
                      onClick={advanceLap}
                      className="min-h-[44px] px-4 py-2 rounded-lg bg-white/10 hover:bg-white/20 active:scale-[0.97] disabled:opacity-40 text-white text-xs font-semibold cursor-pointer"
                    >
                      +1 Volta (Espaço)
                    </button>

                    <button
                      type="button"
                      disabled={lap >= totalLaps}
                      onClick={() => setAutoPlaying((a) => !a)}
                      className="min-h-[44px] px-4 py-2 rounded-lg text-white text-xs font-semibold flex items-center gap-1.5 active:scale-[0.97] disabled:opacity-40 cursor-pointer"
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
                          className={`min-w-[44px] min-h-[44px] px-2 rounded-lg text-xs font-mono-num font-bold active:scale-[0.97] cursor-pointer ${
                            speed === sp ? 'bg-white text-black' : 'text-slate-300'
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
                      className="min-h-[44px] px-3.5 py-2 rounded-lg bg-white/5 hover:bg-white/10 active:scale-[0.97] disabled:opacity-40 text-slate-200 text-xs font-semibold flex items-center gap-1 cursor-pointer"
                      title="Simular até a bandeirada"
                    >
                      <FastForward className="w-3.5 h-3.5" />
                      Pular
                    </button>
                  </div>
                </div>
              </div>

              {/* Commentary Ticker */}
              <div className="apex-card p-4 h-[195px] flex flex-col">
                <div className="flex items-center justify-between mb-2">
                  <span className="text-xs uppercase tracking-wider text-slate-400 font-semibold">
                    Direção de Prova &amp; Comentários
                  </span>
                  <Gauge className="w-4 h-4 text-slate-400" />
                </div>
                <div className="flex-1 overflow-y-auto space-y-1.5 pr-1 text-sm">
                  {ticker.map((line, idx) => (
                    <div
                      key={idx}
                      className={`py-1.5 px-3 rounded-lg ${
                        idx === 0 ? 'bg-white/[0.08] text-white font-medium' : 'text-slate-400'
                      }`}
                    >
                      {line}
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        )}

        {/* ==================== 5.5. PODIUM CEREMONY (Top 3) ==================== */}
        {stage === 'PODIUM' && finalResult && (
          <PodiumCeremony
            state={state}
            circuit={circuit}
            result={finalResult}
            finalOrder={finalOrder.length > 0 ? finalOrder : cars}
            accentColor={team.primaryColor}
            animationsEnabled={animationsEnabled}
            onContinue={() => setStage('RESULTS')}
          />
        )}

        {/* ==================== 6. RACE RESULTS & PODIUM ==================== */}
        {(stage === 'RESULTS' || stage === 'PRESS') && finalResult && (
          <motion.div
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            className="apex-hero-card p-5 sm:p-8 relative overflow-hidden"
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
                  <span className="text-xs uppercase tracking-wider text-slate-400 font-semibold">
                    Resultado Final · {circuit.gpName}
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
                    {finalResult.fastestLap &&
                      (TIER_CONFIG[state.tier].fastestLapPoint
                        ? ' · Volta Mais Rápida (+1 pt)'
                        : ' · Volta Mais Rápida')}
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => setStage('PRESS')}
                  className="w-full sm:w-auto min-h-[48px] px-7 py-3.5 rounded-lg text-white font-semibold text-sm flex items-center justify-center gap-2 shadow-xl active:scale-[0.97] cursor-pointer"
                  style={{ backgroundColor: team.primaryColor }}
                >
                  <Sparkles className="w-4 h-4" />
                  Ir para Coletiva de Imprensa
                </button>
              </div>

              {/* Podium Cards */}
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-6">
                {finalResult.podium.map((p) => (
                  <motion.div
                    key={p.driverId}
                    initial={{ opacity: 0, y: 20 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ delay: p.pos * 0.12 }}
                    className="p-5 rounded-xl bg-white/[0.05] border border-white/15 flex items-center justify-between"
                  >
                    <div>
                      <span className="text-xs font-semibold text-slate-400">PÓDIO {p.pos}º LUGAR</span>
                      <div className="font-display text-2xl font-bold text-white mt-0.5">{p.name}</div>
                    </div>
                    <Trophy
                      className="w-8 h-8"
                      style={{
                        color: p.pos === 1 ? '#FACC15' : p.pos === 2 ? '#CBD5E1' : '#FB923C',
                      }}
                    />
                  </motion.div>
                ))}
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
          </motion.div>
        )}

        {/* ==================== 7. POST-RACE PRESS CONFERENCE MODAL ==================== */}
        {stage === 'PRESS' && finalResult && (() => {
          const st = getDriverStandings(state);
          const champRank = Math.max(1, st.findIndex((s) => s.driver.id === state.player.id) + 1);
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
                hadStrategyIssue: Boolean(finalResult.pitError),
                champRank,
                gpName: circuit.gpName,
                circuitName: circuit.name,
                teamName: team.shortName,
                seed: state.seed + state.year * 97 + finalResult.round * 31,
              }}
              accentColor={team.primaryColor}
              onFinish={(pressDeltas) =>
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
                })
              }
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
            <p className="text-sm text-slate-300 mb-4">
              Escolha o composto e acerte a zona verde para uma troca relâmpago!
            </p>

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

      {/* ==================== MODAL: OVERTAKE / DEFEND DUEL ==================== */}
      {activeDuel && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="duel-modal-title"
            className="apex-hero-card p-5 sm:p-6 max-w-md w-full"
          >
            <div className="flex items-center gap-2 text-amber-400 text-xs font-bold uppercase mb-1">
              <AlertTriangle className="w-4 h-4" />
              Momento Decisivo · Volta {activeDuel.lap}
            </div>
            <h4 id="duel-modal-title" className="font-display text-2xl font-bold text-white mb-2">
              {activeDuel.type === 'ATACAR' ? 'Chance de Ultrapassagem' : 'Defesa de Posição'}
            </h4>
            <p className="text-sm text-slate-300 mb-5">{activeDuel.description}</p>

            <div className="space-y-2.5">
              <button
                type="button"
                onClick={() => handleDuelChoice('MOVE')}
                className="w-full min-h-[52px] p-3.5 rounded-lg bg-white/10 hover:bg-white/15 active:scale-[0.98] border border-white/15 text-left cursor-pointer"
              >
                <div className="text-sm font-semibold text-white">
                  {activeDuel.type === 'ATACAR' ? 'Mergulhar na freada agora!' : 'Fechar a porta por dentro!'}
                </div>
                <div className="text-xs text-slate-300">Alto risco: -1.0s no sucesso ou +1.1s na falha</div>
              </button>

              <button
                type="button"
                onClick={() => handleDuelChoice('WAIT')}
                className="w-full min-h-[52px] p-3.5 rounded-lg bg-white/[0.04] hover:bg-white/[0.08] active:scale-[0.98] border border-white/10 text-left cursor-pointer"
              >
                <div className="text-sm font-semibold text-white">Esperar zona de DRS na reta</div>
                <div className="text-xs text-slate-300">Conservador: cede +0.25s, mas poupa pneus (+3%) e ERS (+10%)</div>
              </button>

              <button
                type="button"
                onClick={() => handleDuelChoice('UNDERCUT')}
                className="w-full min-h-[52px] p-3.5 rounded-lg bg-white/[0.08] hover:bg-white/[0.14] active:scale-[0.98] border text-left cursor-pointer"
                style={{ borderColor: team.primaryColor }}
              >
                <div className="text-sm font-semibold text-white">Mudar para Undercut nos boxes</div>
                <div className="text-xs text-slate-300">Abre o chamado de pit stop imediatamente</div>
              </button>
            </div>
          </div>
        </div>
      )}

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
              className="w-full min-h-[40px] mb-1.5 px-3 rounded-lg bg-amber-500/20 border border-amber-400/50 text-amber-200 text-xs font-bold active:scale-[0.98] cursor-pointer"
            >
              Ordenar Troca ({canOrderSwap.surname})
            </button>
          )}
          <div className="grid grid-cols-4 gap-1.5 mb-1.5">
            {(
              [
                ['COLHER', 'ERS +', 'bg-emerald-600 text-white'],
                ['NEUTRO', 'ERS 0', 'bg-white text-black'],
                ['ATACAR', 'ERS ⚡', 'bg-sky-500 text-black'],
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
              <span className="text-xs font-mono-num font-bold text-sky-300 leading-none">
                {Math.round(playerCar?.ersPercent ?? 80)}%
              </span>
              <span className="w-full h-1.5 rounded-full bg-white/10 overflow-hidden mt-1">
                <span
                  className="block h-full bg-sky-400"
                  style={{ width: `${playerCar?.ersPercent ?? 80}%` }}
                />
              </span>
            </div>
          </div>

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

          <div className="grid grid-cols-4 gap-1.5">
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
              Pular
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
