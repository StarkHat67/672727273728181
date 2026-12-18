import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  Award,
  Calendar,
  CloudRain,
  FastForward,
  Flag,
  Flame,
  Gauge,
  Medal,
  Pause,
  Play,
  RotateCcw,
  Share2,
  ShieldAlert,
  Sparkles,
  Trophy,
  Wrench,
  Zap,
} from 'lucide-react';
import {
  buildStandaloneCareerState,
  ChallengesProgress,
  DailyEntry,
  DailyProgress,
  EXPERIMENTAL_ACHIEVEMENTS,
  getDailyRaceConfig,
  getLocalDateKey,
  HISTORICAL_SCENARIOS,
  HistoricalScenario,
  loadChallengesProgress,
  loadDailyProgress,
  loadSandboxStats,
  MedalTier,
  recordDailyOfficialResult,
  recordSandboxResult,
  recordScenarioResult,
  SandboxStats,
  StandaloneRaceConfig,
} from '../data/challenges';
import { CIRCUITS } from '../data/circuits';
import { INITIAL_TEAMS, TIER_CONFIG } from '../data/teams';
import { mulberry32 } from '../engine/careerEngine';
import {
  finalizeRaceResults,
  formatLapTime,
  RaceCarState,
  simulateSingleLap,
} from '../engine/raceEngine';
import {
  CareerState,
  Difficulty,
  ErsMode,
  FlagState,
  PaceMode,
  TeamData,
  Tier,
  TireCompound,
  WeatherCondition,
} from '../types/game';

export type ExperimentalTab = 'challenges' | 'daily' | 'sandbox';

interface ExperimentalModesHubProps {
  initialTab: ExperimentalTab;
  onBack: () => void;
}

const WEATHER_LABELS: Record<WeatherCondition, string> = {
  SECO: 'Seco',
  GAROA: 'Garoa',
  CHUVA_FORTE: 'Chuva Forte',
  SECANDO: 'Secando',
};

const WEATHER_BADGE_CLASS: Record<WeatherCondition, string> = {
  SECO: 'bg-amber-500/15 text-amber-300 border-amber-400/30',
  GAROA: 'bg-sky-500/15 text-sky-300 border-sky-400/30',
  CHUVA_FORTE: 'bg-blue-500/20 text-blue-200 border-blue-400/40',
  SECANDO: 'bg-cyan-500/15 text-cyan-200 border-cyan-400/30',
};

const COMPOUND_META: Record<TireCompound, { short: string; color: string; label: string }> = {
  MACIO: { short: 'S', color: '#EF4444', label: 'Macio' },
  MEDIO: { short: 'M', color: '#FACC15', label: 'Médio' },
  DURO: { short: 'H', color: '#E2E8F0', label: 'Duro' },
  INTER: { short: 'I', color: '#22C55E', label: 'Inter' },
  CHUVA: { short: 'W', color: '#3B82F6', label: 'Chuva' },
};

const MEDAL_STYLE: Record<Exclude<MedalTier, null>, { label: string; cls: string }> = {
  ouro: { label: 'Ouro', cls: 'bg-yellow-500/20 text-yellow-300 border-yellow-400/40' },
  prata: { label: 'Prata', cls: 'bg-slate-300/20 text-slate-200 border-slate-300/40' },
  bronze: { label: 'Bronze', cls: 'bg-amber-700/25 text-amber-300 border-amber-600/40' },
};

const FLAG_STYLE: Record<FlagState, { label: string; cls: string }> = {
  VERDE: { label: 'Verde', cls: 'bg-emerald-500/15 text-emerald-300 border-emerald-400/30' },
  AMARELA: { label: 'Amarela', cls: 'bg-yellow-500/20 text-yellow-300 border-yellow-400/40' },
  VSC: { label: 'VSC', cls: 'bg-amber-500/20 text-amber-200 border-amber-400/40' },
  SC: { label: 'Safety Car', cls: 'bg-orange-500/25 text-orange-200 border-orange-400/50' },
  VERMELHA: { label: 'Vermelha', cls: 'bg-red-600/25 text-red-200 border-red-400/50' },
};

async function shareDailyCardCanvas(entry: DailyEntry, streak: number): Promise<'shared' | 'downloaded' | 'error'> {
  try {
    const canvas = document.createElement('canvas');
    canvas.width = 960;
    canvas.height = 540;
    const ctx = canvas.getContext('2d');
    if (!ctx) return 'error';

    // Background
    const grad = ctx.createLinearGradient(0, 0, 960, 540);
    grad.addColorStop(0, '#08090C');
    grad.addColorStop(0.55, '#11131A');
    grad.addColorStop(1, '#1A0B0E');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 960, 540);

    // Accent strip
    ctx.fillStyle = '#E10600';
    ctx.fillRect(0, 0, 960, 10);
    ctx.fillRect(48, 86, 86, 5);

    // Subtle diagonal grid lines
    ctx.strokeStyle = 'rgba(255,255,255,0.04)';
    ctx.lineWidth = 1;
    for (let x = -200; x < 1200; x += 48) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x + 260, 540);
      ctx.stroke();
    }

    // Branding
    ctx.fillStyle = '#FFFFFF';
    ctx.font = 'italic 800 40px "Barlow Condensed", sans-serif';
    ctx.fillText('F1 APEX', 48, 70);

    ctx.fillStyle = '#94A3B8';
    ctx.font = '600 18px "JetBrains Mono", monospace';
    ctx.fillText(`CORRIDA DO DIA · ${entry.dateKey}`, 610, 62);

    // Circuit & team
    ctx.fillStyle = '#E2E8F0';
    ctx.font = '700 42px "Barlow Condensed", sans-serif';
    ctx.fillText(entry.gpName.toUpperCase(), 48, 160);

    ctx.fillStyle = '#94A3B8';
    ctx.font = '500 22px system-ui, sans-serif';
    ctx.fillText(`${entry.teamName} · Clima inicial: ${WEATHER_LABELS[entry.weather]}`, 48, 198);

    // Big finish result box
    ctx.fillStyle = 'rgba(255,255,255,0.04)';
    ctx.strokeStyle = 'rgba(255,255,255,0.12)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(48, 240, 420, 210, 16);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#94A3B8';
    ctx.font = '600 16px "JetBrains Mono", monospace';
    ctx.fillText('RESULTADO OFICIAL', 80, 286);

    ctx.fillStyle = entry.dnf ? '#F87171' : entry.finishPos === 1 ? '#FACC15' : '#FFFFFF';
    ctx.font = '800 112px "Barlow Condensed", sans-serif';
    ctx.fillText(entry.dnf ? 'DNF' : `P${entry.finishPos}`, 78, 396);

    // Right stats column
    ctx.fillStyle = 'rgba(255,255,255,0.04)';
    ctx.beginPath();
    ctx.roundRect(500, 240, 412, 210, 16);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#94A3B8';
    ctx.font = '600 16px "JetBrains Mono", monospace';
    ctx.fillText('SEQUÊNCIA ATUAL', 536, 294);
    ctx.fillStyle = '#FF6B6B';
    ctx.font = '800 56px "Barlow Condensed", sans-serif';
    ctx.fillText(`${streak} ${streak === 1 ? 'DIA' : 'DIAS'}`, 536, 354);

    if (entry.totalTimeSec && !entry.dnf) {
      ctx.fillStyle = '#94A3B8';
      ctx.font = '600 15px "JetBrains Mono", monospace';
      ctx.fillText(`TEMPO: ${formatLapTime(entry.totalTimeSec)}`, 536, 408);
    }

    // Footer
    ctx.fillStyle = '#64748B';
    ctx.font = '500 15px "JetBrains Mono", monospace';
    ctx.fillText('Modo Experimental · Seed diária determinística', 48, 502);

    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/png'));
    if (!blob) return 'error';

    const fileName = `f1-apex-corrida-do-dia-${entry.dateKey}.png`;
    const file = new File([blob], fileName, { type: 'image/png' });

    if (typeof navigator !== 'undefined' && navigator.share && navigator.canShare?.({ files: [file] })) {
      try {
        await navigator.share({
          title: `F1 APEX — Corrida do Dia ${entry.dateKey}`,
          text: `${entry.gpName}: ${entry.dnf ? 'DNF' : `P${entry.finishPos}`} (${entry.teamName})`,
          files: [file],
        });
        return 'shared';
      } catch {
        // User cancelled or share failed; fall back to download
      }
    }

    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = fileName;
    a.click();
    URL.revokeObjectURL(url);
    return 'downloaded';
  } catch {
    return 'error';
  }
}

interface StandaloneRunnerProps {
  config: StandaloneRaceConfig;
  onExit: () => void;
  onFinished: (res: {
    finishPos: number;
    dnf: boolean;
    wasWet: boolean;
    totalTimeSec: number;
    medal: MedalTier;
    dailySaved?: boolean;
    dailyEntry?: DailyEntry;
    dailyStreak?: number;
    newAch: string[];
  }) => void;
}

const StandaloneRaceRunner: React.FC<StandaloneRunnerProps> = ({ config, onExit, onFinished }) => {
  const initData = useMemo(() => buildStandaloneCareerState(config), [config]);
  const [raceState] = useState<CareerState>(() => initData.state);
  const [team] = useState<TeamData>(() => initData.team);
  const [cars, setCars] = useState<RaceCarState[]>(() => initData.cars);
  const [lap, setLap] = useState(0);
  const [weather, setWeather] = useState<WeatherCondition>(config.initialWeather);
  const [flag, setFlag] = useState<FlagState>('VERDE');
  const [pace, setPace] = useState<PaceMode>('NORMAL');
  const [ersMode, setErsMode] = useState<ErsMode>('NEUTRO');
  const [pendingPit, setPendingPit] = useState<TireCompound | null>(null);
  const [showPitPicker, setShowPitPicker] = useState(false);
  const [logs, setLogs] = useState<string[]>([
    `Largada em ${config.circuit.gpName} · P${config.startPos} · ${config.totalLaps} voltas · Clima: ${WEATHER_LABELS[config.initialWeather]}.`,
  ]);
  const [autoRunning, setAutoRunning] = useState(false);
  const [autoSpeed, setAutoSpeed] = useState<1 | 2 | 4>(2);
  const [finishedData, setFinishedData] = useState<{
    order: RaceCarState[];
    playerCar: RaceCarState;
    medal: MedalTier;
    dailySaved?: boolean;
    dailyEntry?: DailyEntry;
    dailyStreak?: number;
    newAch: string[];
  } | null>(null);
  const [shareMsg, setShareMsg] = useState('');

  const rngRef = useRef<() => number>(mulberry32(config.seed + 9173));
  const wasWetRef = useRef<boolean>(config.initialWeather !== 'SECO');
  const hadRedFlagRef = useRef<boolean>(false);
  const rainScriptedRef = useRef<boolean>(false);
  const scScriptedRef = useRef<boolean>(false);
  const pathRef = useRef<SVGPathElement | null>(null);
  const [pathLen, setPathLen] = useState(0);

  useEffect(() => {
    if (pathRef.current) {
      setPathLen(pathRef.current.getTotalLength());
    }
  }, [config.circuit.svgPath]);

  const finishRace = (latestCars: RaceCarState[]) => {
    const fin = finalizeRaceResults(
      raceState,
      config.circuit,
      latestCars,
      [],
      latestCars[0]?.driverId ?? raceState.player.id,
      {
        wasWet: wasWetRef.current,
        hadRedFlag: hadRedFlagRef.current,
        isSprint: false,
      }
    );
    const pCar = fin.finalOrder.find((c) => c.isPlayer) ?? fin.finalOrder[0];
    let medal: MedalTier = null;
    let dailySaved: boolean | undefined;
    let dailyEntry: DailyEntry | undefined;
    let dailyStreak: number | undefined;
    let newAch: string[] = [];

    if (config.mode === 'challenge' && config.scenario) {
      const saved = recordScenarioResult(config.scenario, pCar.position, pCar.dnf, wasWetRef.current);
      medal = saved.medal;
      newAch = saved.newAch;
    } else if (config.mode === 'daily' && config.dailyDateKey) {
      dailyEntry = {
        dateKey: config.dailyDateKey,
        circuitId: config.circuit.id,
        gpName: config.circuit.gpName,
        teamName: team.shortName,
        finishPos: pCar.position,
        dnf: pCar.dnf,
        totalTimeSec: pCar.dnf ? undefined : pCar.totalTimeSec,
        weather: config.initialWeather,
      };
      if (!config.isDailyPractice) {
        const res = recordDailyOfficialResult(dailyEntry);
        dailySaved = res.saved;
        dailyStreak = res.progress.streak;
      } else {
        dailySaved = false;
        dailyStreak = loadDailyProgress().streak;
      }
      // Also evaluate experimental achievements on daily without touching career
      const chalProg = loadChallengesProgress();
      if (!pCar.dnf && pCar.position === 1 && !chalProg.achievements.includes('exp_first_win')) {
        newAch.push('exp_first_win');
      }
    } else if (config.mode === 'sandbox') {
      const before = loadSandboxStats().achievements;
      const after = recordSandboxResult(pCar.position, pCar.dnf, wasWetRef.current);
      newAch = after.achievements.filter((a) => !before.includes(a));
    }

    setAutoRunning(false);
    setFinishedData({
      order: fin.finalOrder,
      playerCar: pCar,
      medal,
      dailySaved,
      dailyEntry,
      dailyStreak,
      newAch,
    });
    if (fin.penaltyLogs.length > 0) {
      setLogs((prev) => [...fin.penaltyLogs, ...prev].slice(0, 14));
    }
    onFinished({
      finishPos: pCar.position,
      dnf: pCar.dnf,
      wasWet: wasWetRef.current,
      totalTimeSec: pCar.totalTimeSec,
      medal,
      dailySaved,
      dailyEntry,
      dailyStreak,
      newAch,
    });
  };

  const stepOneLap = () => {
    if (finishedData) return;
    const nextLap = lap + 1;
    let curWeather = weather;
    let curFlag = flag;
    const preEvents: string[] = [];

    if (config.scriptedRainLap && !rainScriptedRef.current && nextLap === config.scriptedRainLap && curWeather === 'SECO') {
      curWeather = 'GAROA';
      rainScriptedRef.current = true;
      wasWetRef.current = true;
      preEvents.push(`Volta ${nextLap}: Chuva prevista chegou! Pista ficando escorregadia.`);
    }
    if (config.scriptedScLap && !scScriptedRef.current && nextLap === config.scriptedScLap && curFlag === 'VERDE') {
      curFlag = 'SC';
      scScriptedRef.current = true;
      preEvents.push(`Volta ${nextLap}: SAFETY CAR NA PISTA! Janela ideal de pit stop aberta.`);
    }

    const res = simulateSingleLap({
      cars,
      lap: nextLap,
      totalLaps: config.totalLaps,
      circuit: config.circuit,
      weather: curWeather,
      flag: curFlag,
      playerPace: pace,
      playerErsMode: ersMode,
      playerTeam: team,
      playerState: raceState,
      pendingPitCompound: pendingPit,
      pendingPitTimeSec: pendingPit ? 2.4 + rngRef.current() * 0.9 : null,
      wasWetSoFar: wasWetRef.current,
      hadRedFlagSoFar: hadRedFlagRef.current,
      rng: rngRef.current,
    });

    if (res.newWeather !== 'SECO') wasWetRef.current = true;
    if (res.newFlag === 'VERMELHA') hadRedFlagRef.current = true;
    if (res.forcedErsNeutral) setErsMode('NEUTRO');

    setCars(res.cars);
    setLap(nextLap);
    setWeather(res.newWeather);
    setFlag(res.newFlag);
    setPendingPit(null);

    const merged = [...preEvents, ...res.eventsLog];
    if (merged.length > 0) {
      setLogs((prev) => [...merged.reverse(), ...prev].slice(0, 14));
    }

    const playerNow = res.cars.find((c) => c.isPlayer);
    if (nextLap >= config.totalLaps || playerNow?.dnf) {
      // Simulate remaining laps silently if player retired so grid is complete
      let finalCars = res.cars;
      if (playerNow?.dnf && nextLap < config.totalLaps) {
        let w = res.newWeather;
        let f = res.newFlag;
        for (let l = nextLap + 1; l <= config.totalLaps; l++) {
          const r = simulateSingleLap({
            cars: finalCars,
            lap: l,
            totalLaps: config.totalLaps,
            circuit: config.circuit,
            weather: w,
            flag: f,
            playerPace: 'NORMAL',
            playerErsMode: 'NEUTRO',
            playerTeam: team,
            playerState: raceState,
            pendingPitCompound: null,
            pendingPitTimeSec: null,
            wasWetSoFar: wasWetRef.current,
            hadRedFlagSoFar: hadRedFlagRef.current,
            rng: rngRef.current,
          });
          finalCars = r.cars;
          w = r.newWeather;
          f = r.newFlag;
          if (w !== 'SECO') wasWetRef.current = true;
          if (f === 'VERMELHA') hadRedFlagRef.current = true;
        }
        setCars(finalCars);
        setLap(config.totalLaps);
      }
      finishRace(finalCars);
    }
  };

  const skipToEnd = () => {
    if (finishedData) return;
    setAutoRunning(false);
    let curCars = cars;
    let curWeather = weather;
    let curFlag = flag;
    let curPit = pendingPit;
    const newLogs: string[] = [];

    for (let l = lap + 1; l <= config.totalLaps; l++) {
      if (config.scriptedRainLap && !rainScriptedRef.current && l === config.scriptedRainLap && curWeather === 'SECO') {
        curWeather = 'GAROA';
        rainScriptedRef.current = true;
        wasWetRef.current = true;
        newLogs.push(`Volta ${l}: Chuva prevista chegou!`);
      }
      if (config.scriptedScLap && !scScriptedRef.current && l === config.scriptedScLap && curFlag === 'VERDE') {
        curFlag = 'SC';
        scScriptedRef.current = true;
        newLogs.push(`Volta ${l}: Safety Car acionado na pista!`);
      }

      // Auto pit player sensibly when skipping to end if tires are critical or weather demands it
      const pCar = curCars.find((c) => c.isPlayer);
      if (!curPit && pCar && !pCar.dnf) {
        if ((curWeather === 'CHUVA_FORTE') && pCar.compound !== 'CHUVA') {
          curPit = 'CHUVA';
        } else if ((curWeather === 'GAROA') && (pCar.compound !== 'INTER' && pCar.compound !== 'CHUVA')) {
          curPit = 'INTER';
        } else if (curWeather === 'SECO' && (pCar.compound === 'INTER' || pCar.compound === 'CHUVA')) {
          curPit = 'MEDIO';
        } else if (pCar.tyreHealth < 30 && l < config.totalLaps - 1) {
          curPit = curWeather === 'CHUVA_FORTE' ? 'CHUVA' : curWeather === 'GAROA' ? 'INTER' : pCar.compound === 'MEDIO' ? 'DURO' : 'MEDIO';
        }
      }

      const r = simulateSingleLap({
        cars: curCars,
        lap: l,
        totalLaps: config.totalLaps,
        circuit: config.circuit,
        weather: curWeather,
        flag: curFlag,
        playerPace: pace,
        playerErsMode: ersMode,
        playerTeam: team,
        playerState: raceState,
        pendingPitCompound: curPit,
        pendingPitTimeSec: curPit ? 2.5 + rngRef.current() * 0.8 : null,
        wasWetSoFar: wasWetRef.current,
        hadRedFlagSoFar: hadRedFlagRef.current,
        rng: rngRef.current,
      });
      curCars = r.cars;
      curWeather = r.newWeather;
      curFlag = r.newFlag;
      curPit = null;
      if (curWeather !== 'SECO') wasWetRef.current = true;
      if (curFlag === 'VERMELHA') hadRedFlagRef.current = true;
      if (r.eventsLog.length > 0) {
        newLogs.push(...r.eventsLog);
      }
    }

    setCars(curCars);
    setLap(config.totalLaps);
    setWeather(curWeather);
    setFlag(curFlag);
    setPendingPit(null);
    if (newLogs.length > 0) setLogs((prev) => [...newLogs.reverse(), ...prev].slice(0, 14));
    finishRace(curCars);
  };

  useEffect(() => {
    if (!autoRunning || finishedData) return;
    const ms = autoSpeed === 4 ? 220 : autoSpeed === 2 ? 480 : 900;
    const id = window.setInterval(() => {
      stepOneLap();
    }, ms);
    return () => window.clearInterval(id);
  });

  const handleRestart = () => {
    const fresh = buildStandaloneCareerState(config);
    rngRef.current = mulberry32(config.seed + 9173);
    wasWetRef.current = config.initialWeather !== 'SECO';
    hadRedFlagRef.current = false;
    rainScriptedRef.current = false;
    scScriptedRef.current = false;
    setCars(fresh.cars);
    setLap(0);
    setWeather(config.initialWeather);
    setFlag('VERDE');
    setPace('NORMAL');
    setErsMode('NEUTRO');
    setPendingPit(null);
    setShowPitPicker(false);
    setAutoRunning(false);
    setFinishedData(null);
    setShareMsg('');
    setLogs([
      `Nova tentativa: ${config.circuit.gpName} · P${config.startPos} · ${config.totalLaps} voltas.`,
    ]);
  };

  const playerCar = cars.find((c) => c.isPlayer) ?? cars[0];
  const leaderTime = cars.find((c) => !c.dnf)?.totalTimeSec ?? 0;

  const getDotPos = (car: RaceCarState, idx: number) => {
    if (!pathRef.current || pathLen <= 0) return null;
    const gapFrac = Math.min(0.82, Math.max(0, (car.totalTimeSec - leaderTime) / 90));
    const base = ((lap * 0.17) - gapFrac - idx * 0.004) % 1;
    const norm = base < 0 ? base + 1 : base;
    const pt = pathRef.current.getPointAtLength(norm * pathLen);
    return { x: pt.x, y: pt.y };
  };

  const handleShareDaily = async () => {
    if (!finishedData?.dailyEntry) return;
    const res = await shareDailyCardCanvas(finishedData.dailyEntry, finishedData.dailyStreak ?? 1);
    setShareMsg(
      res === 'shared'
        ? 'Card compartilhado!'
        : res === 'downloaded'
          ? 'Card PNG baixado!'
          : 'Não foi possível gerar o card.'
    );
  };

  return (
    <div className="min-h-screen bg-[#08090C] text-slate-100 pb-8">
      {/* Header */}
      <div className="sticky top-0 z-20 bg-[#08090C]/95 backdrop-blur-md border-b border-white/10">
        <div className="max-w-6xl mx-auto px-4 py-3 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={onExit}
              className="min-h-[44px] min-w-[44px] px-3 rounded-lg bg-white/5 hover:bg-white/10 active:scale-[0.97] border border-white/10 flex items-center justify-center cursor-pointer"
              aria-label="Voltar"
            >
              <ArrowLeft className="w-4 h-4" />
            </button>
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <h1 className="font-display text-2xl sm:text-3xl font-bold text-white leading-none truncate">
                  {config.title}
                </h1>
                {config.isDailyPractice && (
                  <span className="text-[11px] font-mono uppercase tracking-wider px-2 py-0.5 rounded bg-amber-500/20 text-amber-300 border border-amber-400/30">
                    Treino
                  </span>
                )}
              </div>
              <p className="text-xs text-slate-400 truncate mt-0.5">
                {config.circuit.flag} {config.circuit.gpName} · {team.shortName} · {config.tier} · {config.difficulty}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            <span className={`text-xs font-mono px-2.5 py-1 rounded border ${WEATHER_BADGE_CLASS[weather]}`}>
              {WEATHER_LABELS[weather]}
            </span>
            <span className={`text-xs font-mono px-2.5 py-1 rounded border ${FLAG_STYLE[flag].cls}`}>
              {FLAG_STYLE[flag].label}
            </span>
            <span className="text-xs font-mono px-2.5 py-1 rounded bg-white/10 border border-white/15 text-white">
              V {lap}/{config.totalLaps}
            </span>
          </div>
        </div>
      </div>

      <div className="max-w-6xl mx-auto px-4 pt-4 space-y-4">
        {/* Scenario objective strip */}
        {config.scenario && (
          <div className="apex-card px-4 py-3 flex flex-wrap items-center justify-between gap-2 border-l-4 border-l-[#E10600]">
            <div className="text-sm text-slate-200">{config.scenario.briefing}</div>
            <div className="font-mono text-xs text-amber-300 bg-amber-500/10 border border-amber-400/25 px-3 py-1 rounded">
              {config.scenario.objectiveLabel}
            </div>
          </div>
        )}

        {/* Result overlay card */}
        {finishedData && (
          <div className="apex-hero-card p-5 sm:p-6 border border-[#E10600]/40 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div>
                <p className="font-mono text-xs uppercase tracking-widest text-slate-400">Bandeirada Final</p>
                <div className="flex items-center gap-3 mt-1 flex-wrap">
                  <span className="font-display text-5xl sm:text-6xl font-extrabold text-white">
                    {finishedData.playerCar.dnf ? 'DNF' : `P${finishedData.playerCar.position}`}
                  </span>
                  {finishedData.medal && (
                    <span className={`px-3 py-1.5 rounded-lg border text-sm font-bold flex items-center gap-1.5 ${MEDAL_STYLE[finishedData.medal].cls}`}>
                      <Medal className="w-4 h-4" />
                      Medalha de {MEDAL_STYLE[finishedData.medal].label}
                    </span>
                  )}
                  {config.mode === 'challenge' && !finishedData.medal && (
                    <span className="px-3 py-1.5 rounded-lg border border-white/15 bg-white/5 text-sm text-slate-300">
                      Sem medalha desta vez
                    </span>
                  )}
                  {config.mode === 'daily' && (
                    <span className={`px-3 py-1.5 rounded-lg border text-xs font-mono ${finishedData.dailySaved ? 'bg-emerald-500/20 text-emerald-300 border-emerald-400/40' : 'bg-amber-500/15 text-amber-300 border-amber-400/30'}`}>
                      {finishedData.dailySaved ? `Oficial salvo · Sequência: ${finishedData.dailyStreak}d` : 'Treino (não sobrescreve o oficial)'}
                    </span>
                  )}
                </div>
                {!finishedData.playerCar.dnf && (
                  <p className="font-mono text-xs text-slate-400 mt-1">
                    Tempo: {formatLapTime(finishedData.playerCar.totalTimeSec)} · Gap:{' '}
                    {finishedData.playerCar.position === 1 ? 'Líder' : `+${finishedData.playerCar.gapToLeaderSec.toFixed(2)}s`}
                  </p>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {config.mode === 'daily' && finishedData.dailyEntry && (
                  <button
                    type="button"
                    onClick={handleShareDaily}
                    className="min-h-[46px] px-4 rounded-lg bg-sky-500/20 hover:bg-sky-500/30 active:scale-[0.97] text-sky-200 border border-sky-400/40 text-sm font-semibold flex items-center gap-2 cursor-pointer"
                  >
                    <Share2 className="w-4 h-4" />
                    Compartilhar Card
                  </button>
                )}
                <button
                  type="button"
                  onClick={handleRestart}
                  className="min-h-[46px] px-5 rounded-lg bg-[#E10600] hover:bg-[#ff1c14] active:scale-[0.97] text-white text-sm font-semibold flex items-center gap-2 cursor-pointer"
                >
                  <RotateCcw className="w-4 h-4" />
                  Repetir
                </button>
                <button
                  type="button"
                  onClick={onExit}
                  className="min-h-[46px] px-5 rounded-lg bg-white/10 hover:bg-white/15 active:scale-[0.97] text-white border border-white/15 text-sm font-semibold cursor-pointer"
                >
                  Voltar
                </button>
              </div>
            </div>

            {shareMsg && <p className="text-xs font-mono text-sky-300">{shareMsg}</p>}
            {finishedData.newAch.length > 0 && (
              <div className="flex flex-wrap gap-2 pt-2 border-t border-white/10">
                {finishedData.newAch.map((id) => {
                  const ach = EXPERIMENTAL_ACHIEVEMENTS.find((a) => a.id === id);
                  return (
                    <span
                      key={id}
                      className="text-xs px-3 py-1 rounded bg-yellow-500/15 text-yellow-200 border border-yellow-400/35 flex items-center gap-1.5"
                    >
                      <Trophy className="w-3.5 h-3.5" />
                      Conquista Experimental: {ach?.title ?? id}
                    </span>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* Main race layout */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          {/* Track Map + Telemetry + Controls */}
          <div className="lg:col-span-7 space-y-4">
            <div className="apex-card p-4">
              <svg viewBox="0 0 400 240" className="w-full max-h-[240px] mx-auto">
                <path
                  d={config.circuit.svgPath}
                  fill="none"
                  stroke="rgba(255,255,255,0.08)"
                  strokeWidth="12"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
                <path
                  ref={pathRef}
                  d={config.circuit.svgPath}
                  fill="none"
                  stroke="rgba(255,255,255,0.35)"
                  strokeWidth="2.5"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
                {cars.slice(0, 20).map((c, idx) => {
                  if (c.dnf) return null;
                  const pt = getDotPos(c, idx);
                  if (!pt) return null;
                  return (
                    <g key={c.driverId}>
                      <circle
                        cx={pt.x}
                        cy={pt.y}
                        r={c.isPlayer ? 7.5 : 4.5}
                        fill={c.isPlayer ? '#E10600' : c.teamColor}
                        stroke={c.isPlayer ? '#FFFFFF' : '#08090C'}
                        strokeWidth={c.isPlayer ? 2.5 : 1}
                      />
                    </g>
                  );
                })}
              </svg>

              {/* Player telemetry strip */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 mt-3 pt-3 border-t border-white/10">
                <div className="bg-white/[0.03] rounded-lg px-3 py-2 border border-white/10">
                  <div className="text-[11px] text-slate-400 font-mono">POSIÇÃO</div>
                  <div className="font-display text-2xl font-bold text-white">
                    {playerCar.dnf ? 'DNF' : `P${playerCar.position}`}
                  </div>
                </div>
                <div className="bg-white/[0.03] rounded-lg px-3 py-2 border border-white/10">
                  <div className="text-[11px] text-slate-400 font-mono">PNEU</div>
                  <div className="flex items-center gap-2 font-mono text-sm font-bold text-white mt-0.5">
                    <span
                      className="w-5 h-5 rounded-full flex items-center justify-center text-[11px] text-black font-extrabold"
                      style={{ backgroundColor: COMPOUND_META[playerCar.compound].color }}
                    >
                      {COMPOUND_META[playerCar.compound].short}
                    </span>
                    {Math.round(playerCar.tyreHealth)}%
                  </div>
                </div>
                <div className="bg-white/[0.03] rounded-lg px-3 py-2 border border-white/10">
                  <div className="text-[11px] text-slate-400 font-mono">ERS</div>
                  <div className="font-mono text-sm font-bold text-cyan-300 mt-0.5">
                    {Math.round(playerCar.ersPercent)}%
                  </div>
                  <div className="h-1.5 w-full bg-white/10 rounded overflow-hidden mt-1">
                    <div
                      className="h-full bg-cyan-400 transition-all"
                      style={{ width: `${Math.max(0, Math.min(100, playerCar.ersPercent))}%` }}
                    />
                  </div>
                </div>
                <div className="bg-white/[0.03] rounded-lg px-3 py-2 border border-white/10">
                  <div className="text-[11px] text-slate-400 font-mono">PITS</div>
                  <div className="font-display text-2xl font-bold text-white">{playerCar.pitStops}</div>
                </div>
              </div>
            </div>

            {/* Race Controls */}
            {!finishedData && (
              <div className="apex-card p-4 space-y-3">
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={stepOneLap}
                    className="min-h-[48px] flex-1 min-w-[140px] px-4 rounded-lg bg-[#E10600] hover:bg-[#ff1c14] active:scale-[0.97] text-white font-semibold text-sm flex items-center justify-center gap-2 cursor-pointer"
                  >
                    <Flag className="w-4 h-4" />
                    Avançar Volta
                  </button>
                  <button
                    type="button"
                    onClick={() => setAutoRunning((v) => !v)}
                    className={`min-h-[48px] px-4 rounded-lg border font-semibold text-sm flex items-center justify-center gap-2 active:scale-[0.97] cursor-pointer ${
                      autoRunning
                        ? 'bg-amber-500/20 border-amber-400/40 text-amber-200'
                        : 'bg-white/10 border-white/15 text-white hover:bg-white/15'
                    }`}
                  >
                    {autoRunning ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />}
                    {autoRunning ? 'Pausar' : 'Auto'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setAutoSpeed((s) => (s === 1 ? 2 : s === 2 ? 4 : 1))}
                    className="min-h-[48px] px-3 rounded-lg bg-white/5 hover:bg-white/10 active:scale-[0.97] border border-white/10 font-mono text-xs text-slate-200 cursor-pointer"
                  >
                    {autoSpeed}x
                  </button>
                  <button
                    type="button"
                    onClick={skipToEnd}
                    className="min-h-[48px] px-4 rounded-lg bg-white/5 hover:bg-white/10 active:scale-[0.97] border border-white/10 text-slate-200 font-semibold text-sm flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <FastForward className="w-4 h-4" />
                    Fim
                  </button>
                </div>

                {/* Pace & ERS */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <div className="text-[11px] font-mono text-slate-400 mb-1.5 flex items-center gap-1">
                      <Gauge className="w-3.5 h-3.5" /> RITMO
                    </div>
                    <div className="grid grid-cols-3 gap-1.5">
                      {(['ATACAR', 'NORMAL', 'POUPAR'] as PaceMode[]).map((m) => (
                        <button
                          key={m}
                          type="button"
                          onClick={() => setPace(m)}
                          className={`min-h-[44px] rounded-lg text-xs font-bold border active:scale-[0.97] cursor-pointer ${
                            pace === m
                              ? 'bg-[#E10600]/25 border-[#E10600] text-white'
                              : 'bg-white/5 border-white/10 text-slate-300 hover:bg-white/10'
                          }`}
                        >
                          {m === 'ATACAR' ? 'Atacar' : m === 'NORMAL' ? 'Normal' : 'Poupar'}
                        </button>
                      ))}
                    </div>
                  </div>
                  <div>
                    <div className="text-[11px] font-mono text-slate-400 mb-1.5 flex items-center gap-1">
                      <Zap className="w-3.5 h-3.5" /> ERS
                    </div>
                    <div className="grid grid-cols-3 gap-1.5">
                      {(['COLHER', 'NEUTRO', 'ATACAR'] as ErsMode[]).map((m) => (
                        <button
                          key={m}
                          type="button"
                          onClick={() => setErsMode(m)}
                          className={`min-h-[44px] rounded-lg text-xs font-bold border active:scale-[0.97] cursor-pointer ${
                            ersMode === m
                              ? 'bg-cyan-500/25 border-cyan-400 text-cyan-100'
                              : 'bg-white/5 border-white/10 text-slate-300 hover:bg-white/10'
                          }`}
                        >
                          {m === 'COLHER' ? 'Colher' : m === 'NEUTRO' ? 'Neutro' : 'Atacar'}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>

                {/* Pit stop */}
                <div className="pt-1">
                  <button
                    type="button"
                    onClick={() => setShowPitPicker((v) => !v)}
                    className={`min-h-[44px] w-full rounded-lg border text-sm font-semibold flex items-center justify-center gap-2 active:scale-[0.98] cursor-pointer ${
                      pendingPit
                        ? 'bg-emerald-500/20 border-emerald-400/50 text-emerald-200'
                        : 'bg-white/5 border-white/15 text-slate-100 hover:bg-white/10'
                    }`}
                  >
                    <Wrench className="w-4 h-4" />
                    {pendingPit ? `Box agendado: ${COMPOUND_META[pendingPit].label} (próxima volta)` : 'Chamar Box / Trocar Pneu'}
                  </button>
                  {showPitPicker && (
                    <div className="grid grid-cols-5 gap-1.5 mt-2">
                      {(['MACIO', 'MEDIO', 'DURO', 'INTER', 'CHUVA'] as TireCompound[]).map((cmp) => (
                        <button
                          key={cmp}
                          type="button"
                          onClick={() => {
                            setPendingPit(cmp);
                            setShowPitPicker(false);
                          }}
                          className="min-h-[44px] rounded-lg bg-white/5 hover:bg-white/15 active:scale-[0.97] border border-white/15 flex flex-col items-center justify-center gap-0.5 cursor-pointer"
                        >
                          <span
                            className="w-4 h-4 rounded-full text-[10px] font-extrabold text-black flex items-center justify-center"
                            style={{ backgroundColor: COMPOUND_META[cmp].color }}
                          >
                            {COMPOUND_META[cmp].short}
                          </span>
                          <span className="text-[10px] text-slate-300">{COMPOUND_META[cmp].label}</span>
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* Event ticker */}
            <div className="apex-card p-3">
              <div className="text-[11px] font-mono uppercase tracking-wider text-slate-400 mb-2">
                Eventos da Corrida
              </div>
              <div className="space-y-1.5 max-h-[150px] overflow-y-auto pr-1 text-xs text-slate-300 font-mono">
                {logs.map((line, i) => (
                  <div key={i} className="border-b border-white/5 pb-1 last:border-0">
                    {line}
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* Leaderboard */}
          <div className="lg:col-span-5 apex-card p-4">
            <div className="flex items-center justify-between mb-3">
              <h2 className="font-display text-xl font-bold text-white">Classificação</h2>
              <span className="text-xs font-mono text-slate-400">{cars.length} carros</span>
            </div>
            <div className="space-y-1 max-h-[540px] overflow-y-auto pr-1">
              {(finishedData ? finishedData.order : cars).map((c) => (
                <div
                  key={c.driverId}
                  className={`flex items-center justify-between px-2.5 py-2 rounded-lg text-xs border ${
                    c.isPlayer
                      ? 'bg-[#E10600]/20 border-[#E10600]/60 text-white font-semibold'
                      : 'bg-white/[0.02] border-white/5 text-slate-300'
                  }`}
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="font-mono w-6 text-right text-slate-400">{c.position}</span>
                    <span className="w-1 h-4 rounded-full shrink-0" style={{ backgroundColor: c.teamColor }} />
                    <span className="truncate">{c.name}</span>
                  </div>
                  <div className="flex items-center gap-2 font-mono shrink-0">
                    <span
                      className="w-4 h-4 rounded-full text-[9px] font-extrabold text-black flex items-center justify-center"
                      style={{ backgroundColor: COMPOUND_META[c.compound].color }}
                      title={COMPOUND_META[c.compound].label}
                    >
                      {COMPOUND_META[c.compound].short}
                    </span>
                    <span className="w-14 text-right text-slate-300">
                      {c.dnf ? 'DNF' : c.position === 1 ? 'LÍDER' : `+${c.gapToLeaderSec.toFixed(1)}s`}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export const ExperimentalModesHub: React.FC<ExperimentalModesHubProps> = ({ initialTab, onBack }) => {
  const [tab, setTab] = useState<ExperimentalTab>(initialTab);
  const [activeRace, setActiveRace] = useState<StandaloneRaceConfig | null>(null);

  const [challengesProg, setChallengesProg] = useState<ChallengesProgress>(() => loadChallengesProgress());
  const [dailyProg, setDailyProg] = useState<DailyProgress>(() => loadDailyProgress());
  const [sandboxStats, setSandboxStats] = useState<SandboxStats>(() => loadSandboxStats());
  const [dailyShareStatus, setDailyShareStatus] = useState('');

  const todayKey = useMemo(() => getLocalDateKey(), []);
  const dailyConfig = useMemo(() => getDailyRaceConfig(todayKey), [todayKey]);
  const dailyTeam = useMemo(
    () => INITIAL_TEAMS.find((t) => t.id === dailyConfig.teamId) ?? INITIAL_TEAMS[0],
    [dailyConfig.teamId]
  );
  const todayEntry = dailyProg.history.find((h) => h.dateKey === todayKey) ?? null;

  // Sandbox selections
  const [sbTier, setSbTier] = useState<Tier>('F1');
  const sbTeams = useMemo(() => INITIAL_TEAMS.filter((t) => t.tier === sbTier), [sbTier]);
  const [sbTeamId, setSbTeamId] = useState<string>('f1_ferrari');
  const sbCircuits = useMemo(() => {
    const list = CIRCUITS.filter((c) => c.tiers.includes(sbTier));
    return list.length > 0 ? list : CIRCUITS;
  }, [sbTier]);
  const [sbCircuitId, setSbCircuitId] = useState<string>('interlagos');
  const [sbWeather, setSbWeather] = useState<WeatherCondition>('SECO');
  const [sbLaps, setSbLaps] = useState<number>(12);
  const [sbStartPos, setSbStartPos] = useState<number>(10);
  const [sbDifficulty, setSbDifficulty] = useState<Difficulty>('Piloto');

  useEffect(() => {
    if (!sbTeams.some((t) => t.id === sbTeamId) && sbTeams[0]) setSbTeamId(sbTeams[0].id);
  }, [sbTeams, sbTeamId]);
  useEffect(() => {
    if (!sbCircuits.some((c) => c.id === sbCircuitId) && sbCircuits[0]) setSbCircuitId(sbCircuits[0].id);
  }, [sbCircuits, sbCircuitId]);
  useEffect(() => {
    const maxGrid = TIER_CONFIG[sbTier].gridSize;
    if (sbStartPos > maxGrid) setSbStartPos(maxGrid);
  }, [sbTier, sbStartPos]);

  const refreshProgress = () => {
    setChallengesProg(loadChallengesProgress());
    setDailyProg(loadDailyProgress());
    setSandboxStats(loadSandboxStats());
  };

  const launchScenario = (scenario: HistoricalScenario) => {
    const circuit = CIRCUITS.find((c) => c.id === scenario.circuitId) ?? CIRCUITS[0];
    setActiveRace({
      mode: 'challenge',
      title: scenario.title,
      subtitle: scenario.subtitle,
      seed: scenario.id.split('').reduce((acc, ch) => acc + ch.charCodeAt(0) * 31, 4242),
      tier: scenario.tier,
      teamId: scenario.teamId,
      circuit,
      difficulty: scenario.difficulty,
      startPos: scenario.startPos,
      totalLaps: scenario.totalLaps,
      initialWeather: scenario.initialWeather,
      initialCompound: scenario.initialCompound,
      initialTyreHealth: scenario.initialTyreHealth,
      initialGapToLeaderSec: scenario.initialGapToLeaderSec,
      scriptedRainLap: scenario.scriptedRainLap,
      scriptedScLap: scenario.scriptedScLap,
      scenario,
    });
  };

  const launchDaily = () => {
    setActiveRace({
      mode: 'daily',
      title: `Corrida do Dia · ${todayKey}`,
      subtitle: dailyConfig.eventNote,
      seed: dailyConfig.seed,
      tier: 'F1',
      teamId: dailyConfig.teamId,
      circuit: dailyConfig.circuit,
      difficulty: 'Piloto',
      startPos: dailyConfig.startPos,
      totalLaps: dailyConfig.totalLaps,
      initialWeather: dailyConfig.initialWeather,
      initialCompound: dailyConfig.initialCompound,
      scriptedRainLap: dailyConfig.scriptedRainLap,
      scriptedScLap: dailyConfig.scriptedScLap,
      dailyDateKey: todayKey,
      isDailyPractice: Boolean(todayEntry),
    });
  };

  const launchSandbox = () => {
    const circuit = sbCircuits.find((c) => c.id === sbCircuitId) ?? sbCircuits[0];
    const initialCompound: TireCompound =
      sbWeather === 'CHUVA_FORTE' ? 'CHUVA' : sbWeather === 'GAROA' || sbWeather === 'SECANDO' ? 'INTER' : 'MEDIO';
    setActiveRace({
      mode: 'sandbox',
      title: 'Corrida Rápida',
      subtitle: `${sbTier} · ${circuit.gpName}`,
      seed: Date.now() & 0x7fffffff,
      tier: sbTier,
      teamId: sbTeamId,
      circuit,
      difficulty: sbDifficulty,
      startPos: sbStartPos,
      totalLaps: sbLaps,
      initialWeather: sbWeather,
      initialCompound,
    });
  };

  if (activeRace) {
    return (
      <StandaloneRaceRunner
        config={activeRace}
        onExit={() => {
          refreshProgress();
          setActiveRace(null);
        }}
        onFinished={() => {
          refreshProgress();
        }}
      />
    );
  }

  const goldCount = Object.values(challengesProg.medals).filter((m) => m === 'ouro').length;
  const totalMedals = Object.keys(challengesProg.medals).length;
  const unlockedExpAch = new Set([...challengesProg.achievements, ...sandboxStats.achievements]);

  return (
    <div className="min-h-screen bg-[#08090C] text-slate-100 pb-12">
      {/* Top Bar */}
      <div className="sticky top-0 z-20 bg-[#08090C]/95 backdrop-blur-md border-b border-white/10">
        <div className="max-w-6xl mx-auto px-4 py-3 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={onBack}
              className="min-h-[44px] px-3.5 rounded-lg bg-white/5 hover:bg-white/10 active:scale-[0.97] border border-white/10 flex items-center gap-2 text-sm text-slate-200 cursor-pointer"
            >
              <ArrowLeft className="w-4 h-4" />
              Início
            </button>
            <div>
              <h1 className="font-display text-2xl sm:text-3xl font-bold text-white leading-none">
                Modos Experimentais
              </h1>
              <p className="text-xs text-slate-400 mt-0.5 flex items-center gap-1.5">
                <ShieldAlert className="w-3.5 h-3.5 text-emerald-400" />
                Separados da carreira — seus saves nunca são alterados
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 font-mono text-xs">
            <span className="px-2.5 py-1.5 rounded bg-yellow-500/15 border border-yellow-400/30 text-yellow-300">
              {totalMedals}/{HISTORICAL_SCENARIOS.length} medalhas · {goldCount} ouro
            </span>
            <span className="px-2.5 py-1.5 rounded bg-orange-500/15 border border-orange-400/30 text-orange-300 flex items-center gap-1">
              <Flame className="w-3.5 h-3.5" /> {dailyProg.streak}d
            </span>
          </div>
        </div>

        {/* Mode tabs */}
        <div className="max-w-6xl mx-auto px-4 pb-3 flex gap-2 overflow-x-auto">
          {(
            [
              { id: 'challenges', label: `Desafios (${HISTORICAL_SCENARIOS.length})`, icon: Trophy },
              { id: 'daily', label: 'Corrida do Dia', icon: Calendar },
              { id: 'sandbox', label: 'Corrida Rápida', icon: Sparkles },
            ] as const
          ).map(({ id, label, icon: Icon }) => (
            <button
              key={id}
              type="button"
              onClick={() => setTab(id)}
              className={`min-h-[44px] px-4 rounded-lg border text-sm font-semibold flex items-center gap-2 whitespace-nowrap active:scale-[0.97] transition-all cursor-pointer ${
                tab === id
                  ? 'bg-[#E10600] border-[#E10600] text-white shadow-[0_6px_18px_rgba(225,6,0,0.35)]'
                  : 'bg-white/5 border-white/10 text-slate-300 hover:bg-white/10'
              }`}
            >
              <Icon className="w-4 h-4" />
              {label}
            </button>
          ))}
        </div>
      </div>

      <div className="max-w-6xl mx-auto px-4 pt-6">
        {/* ==================== DESAFIOS (12 SCENARIOS) ==================== */}
        {tab === 'challenges' && (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {HISTORICAL_SCENARIOS.map((sc) => {
              const circuit = CIRCUITS.find((c) => c.id === sc.circuitId);
              const scTeam = INITIAL_TEAMS.find((t) => t.id === sc.teamId);
              const medal = challengesProg.medals[sc.id] ?? null;
              const bestPos = challengesProg.bestPos[sc.id];
              return (
                <div key={sc.id} className="apex-card p-4 flex flex-col justify-between gap-3">
                  <div className="space-y-2">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <span className="text-[11px] font-mono uppercase tracking-wider text-slate-400">
                          {sc.tier} · {sc.difficulty}
                        </span>
                        <h3 className="font-display text-2xl font-bold text-white leading-tight">{sc.title}</h3>
                      </div>
                      {medal && (
                        <span className={`text-xs font-bold px-2.5 py-1 rounded border flex items-center gap-1 shrink-0 ${MEDAL_STYLE[medal].cls}`}>
                          <Medal className="w-3.5 h-3.5" />
                          {MEDAL_STYLE[medal].label}
                        </span>
                      )}
                    </div>

                    <div className="flex flex-wrap gap-1.5 text-[11px] font-mono">
                      <span className="px-2 py-0.5 rounded bg-white/5 border border-white/10 text-slate-200">
                        {circuit?.flag} {circuit?.gpName ?? sc.circuitId}
                      </span>
                      <span className="px-2 py-0.5 rounded bg-white/5 border border-white/10 text-slate-300">
                        P{sc.startPos} · {sc.totalLaps}V
                      </span>
                      <span className={`px-2 py-0.5 rounded border ${WEATHER_BADGE_CLASS[sc.initialWeather]}`}>
                        {WEATHER_LABELS[sc.initialWeather]}
                      </span>
                    </div>

                    <p className="text-xs text-slate-300 leading-relaxed">{sc.briefing}</p>
                    <p className="text-[11px] font-mono text-amber-300/90">
                      {sc.objectiveLabel}
                      {scTeam ? ` · ${scTeam.shortName}` : ''}
                    </p>
                  </div>

                  <div className="flex items-center justify-between gap-2 pt-2 border-t border-white/10">
                    <span className="text-xs font-mono text-slate-400">
                      {bestPos ? `Melhor: P${bestPos}` : 'Inédito'}
                    </span>
                    <button
                      type="button"
                      onClick={() => launchScenario(sc)}
                      className="min-h-[44px] px-4 rounded-lg bg-[#E10600] hover:bg-[#ff1c14] active:scale-[0.97] text-white text-sm font-semibold flex items-center gap-1.5 cursor-pointer"
                    >
                      {bestPos ? <RotateCcw className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5 fill-current" />}
                      {bestPos ? 'Repetir' : 'Jogar'}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {/* ==================== CORRIDA DO DIA ==================== */}
        {tab === 'daily' && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            <div className="lg:col-span-7 apex-hero-card p-5 sm:p-6 space-y-5">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <span className="font-mono text-xs uppercase tracking-widest text-[#E10600]">
                    Seed Diária · {todayKey}
                  </span>
                  <h2 className="font-display text-4xl font-extrabold text-white mt-1">
                    {dailyConfig.circuit.flag} {dailyConfig.circuit.gpName}
                  </h2>
                  <p className="text-sm text-slate-300 mt-1">{dailyConfig.eventNote}</p>
                </div>
                <span
                  className={`text-xs font-mono px-3 py-1.5 rounded border ${
                    todayEntry
                      ? 'bg-amber-500/15 text-amber-300 border-amber-400/35'
                      : 'bg-emerald-500/15 text-emerald-300 border-emerald-400/35'
                  }`}
                >
                  {todayEntry ? 'Oficial concluída · Repetir é Treino' : 'Tentativa Oficial Disponível'}
                </span>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div className="bg-white/[0.04] rounded-lg p-3 border border-white/10">
                  <div className="text-[11px] font-mono text-slate-400">EQUIPE</div>
                  <div className="font-semibold text-sm text-white mt-0.5">{dailyTeam.shortName}</div>
                </div>
                <div className="bg-white/[0.04] rounded-lg p-3 border border-white/10">
                  <div className="text-[11px] font-mono text-slate-400">LARGADA</div>
                  <div className="font-display text-2xl font-bold text-white">P{dailyConfig.startPos}</div>
                </div>
                <div className="bg-white/[0.04] rounded-lg p-3 border border-white/10">
                  <div className="text-[11px] font-mono text-slate-400">VOLTAS</div>
                  <div className="font-display text-2xl font-bold text-white">{dailyConfig.totalLaps}</div>
                </div>
                <div className="bg-white/[0.04] rounded-lg p-3 border border-white/10">
                  <div className="text-[11px] font-mono text-slate-400">CLIMA</div>
                  <div className="font-semibold text-sm text-sky-300 mt-0.5 flex items-center gap-1">
                    {dailyConfig.initialWeather !== 'SECO' && <CloudRain className="w-3.5 h-3.5" />}
                    {WEATHER_LABELS[dailyConfig.initialWeather]}
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap gap-3">
                <button
                  type="button"
                  onClick={launchDaily}
                  className="min-h-[48px] px-6 rounded-lg bg-[#E10600] hover:bg-[#ff1c14] active:scale-[0.97] text-white font-semibold text-sm flex items-center gap-2 cursor-pointer"
                >
                  <Play className="w-4 h-4 fill-current" />
                  {todayEntry ? 'Correr Novamente (Treino)' : 'Correr Oficial Hoje'}
                </button>
                {todayEntry && (
                  <button
                    type="button"
                    onClick={async () => {
                      const res = await shareDailyCardCanvas(todayEntry, dailyProg.streak);
                      setDailyShareStatus(
                        res === 'shared'
                          ? 'Card compartilhado!'
                          : res === 'downloaded'
                            ? 'Card PNG baixado!'
                            : 'Erro ao gerar card.'
                      );
                    }}
                    className="min-h-[48px] px-5 rounded-lg bg-sky-500/20 hover:bg-sky-500/30 active:scale-[0.97] border border-sky-400/40 text-sky-200 font-semibold text-sm flex items-center gap-2 cursor-pointer"
                  >
                    <Share2 className="w-4 h-4" />
                    Compartilhar Resultado
                  </button>
                )}
              </div>
              {dailyShareStatus && <p className="text-xs font-mono text-sky-300">{dailyShareStatus}</p>}
            </div>

            {/* Streak & 30-day history */}
            <div className="lg:col-span-5 apex-card p-5 space-y-4">
              <div className="flex items-center justify-between">
                <h3 className="font-display text-2xl font-bold text-white">Histórico (30 dias)</h3>
                <span className="font-mono text-xs px-2.5 py-1 rounded bg-orange-500/15 text-orange-300 border border-orange-400/30 flex items-center gap-1">
                  <Flame className="w-3.5 h-3.5" /> Sequência: {dailyProg.streak}d
                </span>
              </div>

              {dailyProg.history.length === 0 ? (
                <p className="text-sm text-slate-400 py-6 text-center">
                  Nenhuma Corrida do Dia oficial registrada ainda. Complete a prova de hoje para iniciar sua sequência!
                </p>
              ) : (
                <div className="space-y-2 max-h-[340px] overflow-y-auto pr-1">
                  {dailyProg.history.map((h) => (
                    <div
                      key={h.dateKey}
                      className="flex items-center justify-between gap-2 px-3 py-2 rounded-lg bg-white/[0.03] border border-white/10 text-xs"
                    >
                      <div className="min-w-0">
                        <div className="font-mono text-slate-400">{h.dateKey}</div>
                        <div className="text-slate-100 font-medium truncate">
                          {h.gpName} · {h.teamName}
                        </div>
                      </div>
                      <span
                        className={`font-display text-xl font-bold shrink-0 ${
                          h.dnf ? 'text-red-400' : h.finishPos === 1 ? 'text-yellow-300' : 'text-white'
                        }`}
                      >
                        {h.dnf ? 'DNF' : `P${h.finishPos}`}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}

        {/* ==================== CORRIDA RÁPIDA (SANDBOX) ==================== */}
        {tab === 'sandbox' && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            <div className="lg:col-span-8 apex-card p-5 sm:p-6 space-y-5">
              <div>
                <h2 className="font-display text-3xl font-bold text-white">Sandbox — Corrida Rápida</h2>
                <p className="text-sm text-slate-400">
                  Monte sua prova livremente. Nada aqui afeta seu save de carreira ou conquistas principais.
                </p>
              </div>

              {/* Tier selector */}
              <div>
                <label className="block text-xs font-mono uppercase text-slate-400 mb-2">Categoria</label>
                <div className="grid grid-cols-5 gap-2">
                  {(['KART', 'F4', 'F3', 'F2', 'F1'] as Tier[]).map((t) => (
                    <button
                      key={t}
                      type="button"
                      onClick={() => setSbTier(t)}
                      className={`min-h-[44px] rounded-lg border font-bold text-xs active:scale-[0.97] cursor-pointer ${
                        sbTier === t
                          ? 'bg-[#E10600] border-[#E10600] text-white'
                          : 'bg-white/5 border-white/10 text-slate-300 hover:bg-white/10'
                      }`}
                    >
                      {t}
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-mono uppercase text-slate-400 mb-1.5">Equipe</label>
                  <select
                    value={sbTeamId}
                    onChange={(e) => setSbTeamId(e.target.value)}
                    className="min-h-[46px] w-full rounded-lg bg-[#11131A] border border-white/15 px-3 text-sm text-white"
                  >
                    {sbTeams.map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.shortName} (Carro {t.carRating})
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-mono uppercase text-slate-400 mb-1.5">Circuito</label>
                  <select
                    value={sbCircuitId}
                    onChange={(e) => setSbCircuitId(e.target.value)}
                    className="min-h-[46px] w-full rounded-lg bg-[#11131A] border border-white/15 px-3 text-sm text-white"
                  >
                    {sbCircuits.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.flag} {c.gpName}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-mono uppercase text-slate-400 mb-1.5">Clima</label>
                  <select
                    value={sbWeather}
                    onChange={(e) => setSbWeather(e.target.value as WeatherCondition)}
                    className="min-h-[46px] w-full rounded-lg bg-[#11131A] border border-white/15 px-3 text-sm text-white"
                  >
                    {(['SECO', 'GAROA', 'CHUVA_FORTE', 'SECANDO'] as WeatherCondition[]).map((w) => (
                      <option key={w} value={w}>
                        {WEATHER_LABELS[w]}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-mono uppercase text-slate-400 mb-1.5">Dificuldade</label>
                  <select
                    value={sbDifficulty}
                    onChange={(e) => setSbDifficulty(e.target.value as Difficulty)}
                    className="min-h-[46px] w-full rounded-lg bg-[#11131A] border border-white/15 px-3 text-sm text-white"
                  >
                    {(['Casual', 'Piloto', 'Lenda'] as Difficulty[]).map((d) => (
                      <option key={d} value={d}>
                        {d}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <div className="flex justify-between text-xs font-mono text-slate-400 mb-1.5">
                    <span>VOLTAS</span>
                    <span className="text-white">{sbLaps}</span>
                  </div>
                  <input
                    type="range"
                    min={5}
                    max={25}
                    value={sbLaps}
                    onChange={(e) => setSbLaps(Number(e.target.value))}
                    className="w-full accent-[#E10600] h-9 cursor-pointer"
                  />
                </div>
                <div>
                  <div className="flex justify-between text-xs font-mono text-slate-400 mb-1.5">
                    <span>POSIÇÃO DE LARGADA</span>
                    <span className="text-white">P{sbStartPos}</span>
                  </div>
                  <input
                    type="range"
                    min={1}
                    max={TIER_CONFIG[sbTier].gridSize}
                    value={sbStartPos}
                    onChange={(e) => setSbStartPos(Number(e.target.value))}
                    className="w-full accent-[#E10600] h-9 cursor-pointer"
                  />
                </div>
              </div>

              <button
                type="button"
                onClick={launchSandbox}
                className="min-h-[50px] w-full sm:w-auto px-8 rounded-lg bg-[#E10600] hover:bg-[#ff1c14] active:scale-[0.97] text-white font-semibold text-sm flex items-center justify-center gap-2 shadow-[0_10px_25px_rgba(225,6,0,0.35)] cursor-pointer"
              >
                <Play className="w-4 h-4 fill-current" />
                Correr Agora
              </button>
            </div>

            {/* Sandbox stats + 3 Experimental Achievements */}
            <div className="lg:col-span-4 space-y-4">
              <div className="apex-card p-5 space-y-3">
                <h3 className="font-display text-2xl font-bold text-white">Estatísticas Livres</h3>
                <div className="grid grid-cols-2 gap-3">
                  <div className="bg-white/[0.03] rounded-lg p-3 border border-white/10">
                    <div className="text-[11px] font-mono text-slate-400">CORRIDAS</div>
                    <div className="font-display text-3xl font-bold text-white">{sandboxStats.racesCompleted}</div>
                  </div>
                  <div className="bg-white/[0.03] rounded-lg p-3 border border-white/10">
                    <div className="text-[11px] font-mono text-slate-400">VITÓRIAS</div>
                    <div className="font-display text-3xl font-bold text-yellow-300">{sandboxStats.wins}</div>
                  </div>
                </div>
              </div>

              <div className="apex-card p-5 space-y-3">
                <h3 className="font-display text-2xl font-bold text-white flex items-center gap-2">
                  <Award className="w-5 h-5 text-yellow-400" />
                  Conquistas Experimentais
                </h3>
                <div className="space-y-2">
                  {EXPERIMENTAL_ACHIEVEMENTS.map((ach) => {
                    const done = unlockedExpAch.has(ach.id);
                    return (
                      <div
                        key={ach.id}
                        className={`p-3 rounded-lg border text-xs ${
                          done
                            ? 'bg-yellow-500/10 border-yellow-400/35 text-yellow-100'
                            : 'bg-white/[0.02] border-white/10 text-slate-400'
                        }`}
                      >
                        <div className="font-semibold flex items-center justify-between gap-2">
                          <span>{ach.title}</span>
                          {done && <span className="font-mono text-[10px] text-yellow-300">OK</span>}
                        </div>
                        <p className="mt-0.5 text-[11px] opacity-90">{ach.description}</p>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
