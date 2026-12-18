import { CIRCUITS } from './circuits';
import { createNewCareer, mulberry32 } from '../engine/careerEngine';
import { createInitialRaceGrid, RaceCarState, simulateQualifying } from '../engine/raceEngine';
import {
  CareerState,
  CircuitData,
  Difficulty,
  HelmetConfig,
  TeamData,
  Tier,
  TireCompound,
  WeatherCondition,
} from '../types/game';

export type MedalTier = 'ouro' | 'prata' | 'bronze' | null;

export interface HistoricalScenario {
  id: string;
  title: string;
  subtitle: string;
  briefing: string;
  tier: Tier;
  circuitId: string;
  teamId: string;
  difficulty: Difficulty;
  startPos: number;
  totalLaps: number;
  initialWeather: WeatherCondition;
  initialCompound: TireCompound;
  initialTyreHealth: number; // 0..100
  initialGapToLeaderSec?: number; // e.g. 0.8s behind P1
  scriptedRainLap?: number;
  scriptedScLap?: number;
  goldMaxPos: number;
  silverMaxPos: number;
  bronzeMaxPos: number;
  objectiveLabel: string;
}

export interface ExperimentalAchievement {
  id: string;
  title: string;
  description: string;
}

export const EXPERIMENTAL_ACHIEVEMENTS: ExperimentalAchievement[] = [
  {
    id: 'exp_first_win',
    title: 'Estrela de Exibição',
    description: 'Vença uma corrida no Sandbox, Desafio ou Corrida do Dia.',
  },
  {
    id: 'exp_first_gold',
    title: 'Lenda Histórica',
    description: 'Conquiste sua primeira medalha de Ouro em um cenário.',
  },
  {
    id: 'exp_rain_master',
    title: 'Rei do Temporal',
    description: 'Termine no pódio em uma prova molhada (garoa ou chuva forte).',
  },
];

export const HISTORICAL_SCENARIOS: HistoricalScenario[] = [
  {
    id: 'sc_interlagos_rain',
    title: 'Chuva em Interlagos',
    subtitle: 'Remontada no aguaceiro paulista',
    briefing: 'Largada em P14 com o céu fechando rápido sobre São Paulo. Acerte a hora do box quando a chuva chegar para buscar o pódio.',
    tier: 'F1',
    circuitId: 'interlagos',
    teamId: 'f1_mclaren',
    difficulty: 'Piloto',
    startPos: 14,
    totalLaps: 16,
    initialWeather: 'SECO',
    initialCompound: 'MACIO',
    initialTyreHealth: 96,
    scriptedRainLap: 5,
    goldMaxPos: 3,
    silverMaxPos: 5,
    bronzeMaxPos: 8,
    objectiveLabel: 'Ouro P3 · Prata P5 · Bronze P8',
  },
  {
    id: 'sc_last_laps',
    title: 'Última Volta',
    subtitle: 'Sprint final a 0,8s da liderança',
    briefing: 'Restam apenas 5 voltas em Monza. Você está em P2 a 0,8s do líder com pneus macios gastos — gerencie ERS e ataque no momento certo.',
    tier: 'F1',
    circuitId: 'monza',
    teamId: 'f1_ferrari',
    difficulty: 'Piloto',
    startPos: 2,
    totalLaps: 5,
    initialWeather: 'SECO',
    initialCompound: 'MACIO',
    initialTyreHealth: 46,
    initialGapToLeaderSec: 0.8,
    goldMaxPos: 1,
    silverMaxPos: 2,
    bronzeMaxPos: 4,
    objectiveLabel: 'Ouro P1 · Prata P2 · Bronze P4',
  },
  {
    id: 'sc_impossible_defense',
    title: 'Defesa Impossível',
    subtitle: 'Liderança com carro inferior em Mônaco',
    briefing: 'A estratégia colocou sua Haas na ponta das ruas de Mônaco por 8 voltas finais. Segure carros mais rápidos com DRS e vácuo atrás.',
    tier: 'F1',
    circuitId: 'monaco',
    teamId: 'f1_haas',
    difficulty: 'Lenda',
    startPos: 1,
    totalLaps: 8,
    initialWeather: 'SECO',
    initialCompound: 'MEDIO',
    initialTyreHealth: 62,
    goldMaxPos: 1,
    silverMaxPos: 3,
    bronzeMaxPos: 5,
    objectiveLabel: 'Ouro P1 · Prata P3 · Bronze P5',
  },
  {
    id: 'sc_dream_debut',
    title: 'Estreia dos Sonhos',
    subtitle: 'Primeira corrida de Kart',
    briefing: 'Sua estreia na Granja Viana! Largando em P6 contra 11 rivais, mostre ritmo desde a primeira freada e leve o troféu.',
    tier: 'KART',
    circuitId: 'granjaviana',
    teamId: 'kt_parolin',
    difficulty: 'Piloto',
    startPos: 6,
    totalLaps: 10,
    initialWeather: 'SECO',
    initialCompound: 'MEDIO',
    initialTyreHealth: 100,
    goldMaxPos: 1,
    silverMaxPos: 3,
    bronzeMaxPos: 5,
    objectiveLabel: 'Ouro P1 · Prata P3 · Bronze P5',
  },
  {
    id: 'sc_saving_sc',
    title: 'Safety Car Salvador',
    subtitle: 'Sobreviva até a janela do box',
    briefing: 'Sua equipe errou o composto na garoa de Silverstone e o pneu já sofre. Aguente firme até o Safety Car entrar na pista na volta 5.',
    tier: 'F1',
    circuitId: 'silverstone',
    teamId: 'f1_alpine',
    difficulty: 'Piloto',
    startPos: 9,
    totalLaps: 14,
    initialWeather: 'GAROA',
    initialCompound: 'MACIO',
    initialTyreHealth: 52,
    scriptedScLap: 5,
    goldMaxPos: 3,
    silverMaxPos: 6,
    bronzeMaxPos: 9,
    objectiveLabel: 'Ouro P3 · Prata P6 · Bronze P9',
  },
  {
    id: 'sc_singapore_night',
    title: 'Noite em Singapura',
    subtitle: 'Resistência sob os refletores',
    briefing: 'Calor extremo e muros próximos em Marina Bay. Saindo de P10 em um Mercedes, poupe borracha no início e ataque no stint final.',
    tier: 'F1',
    circuitId: 'singapore',
    teamId: 'f1_mercedes',
    difficulty: 'Piloto',
    startPos: 10,
    totalLaps: 14,
    initialWeather: 'SECO',
    initialCompound: 'MEDIO',
    initialTyreHealth: 95,
    goldMaxPos: 1,
    silverMaxPos: 3,
    bronzeMaxPos: 6,
    objectiveLabel: 'Ouro P1 · Prata P3 · Bronze P6',
  },
  {
    id: 'sc_spa_storm',
    title: 'Temporal em Spa',
    subtitle: 'Pista encharcada nas Ardenas',
    briefing: 'Chuva forte do início ao fim em Spa-Francorchamps. Largue em P12 e use a visibilidade limpa fora do spray para escalar o grid.',
    tier: 'F1',
    circuitId: 'spa',
    teamId: 'f1_redbull',
    difficulty: 'Lenda',
    startPos: 12,
    totalLaps: 12,
    initialWeather: 'CHUVA_FORTE',
    initialCompound: 'CHUVA',
    initialTyreHealth: 98,
    goldMaxPos: 1,
    silverMaxPos: 3,
    bronzeMaxPos: 6,
    objectiveLabel: 'Ouro P1 · Prata P3 · Bronze P6',
  },
  {
    id: 'sc_baku_charge',
    title: 'Rei de Baku',
    subtitle: 'Caos e vácuo na F2',
    briefing: 'Largada em P15 após incidente na classificação da F2. Sobreviva aos muros do castelo e aproveite a reta de 2,2 km.',
    tier: 'F2',
    circuitId: 'baku',
    teamId: 'f2_prema',
    difficulty: 'Piloto',
    startPos: 15,
    totalLaps: 12,
    initialWeather: 'SECO',
    initialCompound: 'MACIO',
    initialTyreHealth: 100,
    scriptedScLap: 6,
    goldMaxPos: 3,
    silverMaxPos: 6,
    bronzeMaxPos: 10,
    objectiveLabel: 'Ouro P3 · Prata P6 · Bronze P10',
  },
  {
    id: 'sc_hungary_drying',
    title: 'Batalha de Hungaroring',
    subtitle: 'Transição crítica na F3',
    briefing: 'A pista está secando na Hungria e cada volta com pneu errado custa segundos preciosos. Largue em P7 e vença na estratégia.',
    tier: 'F3',
    circuitId: 'hungaroring',
    teamId: 'f3_trident',
    difficulty: 'Piloto',
    startPos: 7,
    totalLaps: 11,
    initialWeather: 'SECANDO',
    initialCompound: 'INTER',
    initialTyreHealth: 74,
    goldMaxPos: 1,
    silverMaxPos: 3,
    bronzeMaxPos: 5,
    objectiveLabel: 'Ouro P1 · Prata P3 · Bronze P5',
  },
  {
    id: 'sc_imola_fire',
    title: 'Fogo em Imola',
    subtitle: 'Escola de chuva na F4',
    briefing: 'Garoa traiçoeira na Emilia-Romagna pela F4. Largando em P8 com a Campos, mantenha consistência enquanto os rivais escorregam.',
    tier: 'F4',
    circuitId: 'imola',
    teamId: 'f4_campos',
    difficulty: 'Casual',
    startPos: 8,
    totalLaps: 10,
    initialWeather: 'GAROA',
    initialCompound: 'INTER',
    initialTyreHealth: 96,
    goldMaxPos: 2,
    silverMaxPos: 4,
    bronzeMaxPos: 7,
    objectiveLabel: 'Ouro P2 · Prata P4 · Bronze P7',
  },
  {
    id: 'sc_suzuka_duel',
    title: 'Duelo de Suzuka',
    subtitle: 'Precisão nos esses japoneses',
    briefing: 'Pista secando em Suzuka, intermediários no limite e 12 voltas para brilhar. Largue em P5 e escolha a hora exata do slick.',
    tier: 'F1',
    circuitId: 'suzuka',
    teamId: 'f1_aston',
    difficulty: 'Piloto',
    startPos: 5,
    totalLaps: 12,
    initialWeather: 'SECANDO',
    initialCompound: 'INTER',
    initialTyreHealth: 58,
    goldMaxPos: 1,
    silverMaxPos: 3,
    bronzeMaxPos: 5,
    objectiveLabel: 'Ouro P1 · Prata P3 · Bronze P5',
  },
  {
    id: 'sc_abudhabi_comeback',
    title: 'Virada em Abu Dhabi',
    subtitle: 'Caçada final sob o crepúsculo',
    briefing: 'Punição de motor te jogou para P16 em Yas Marina. Com pneus macios novos na Williams, escale o pelotão nas 15 voltas finais.',
    tier: 'F1',
    circuitId: 'abudhabi',
    teamId: 'f1_williams',
    difficulty: 'Piloto',
    startPos: 16,
    totalLaps: 15,
    initialWeather: 'SECO',
    initialCompound: 'MACIO',
    initialTyreHealth: 100,
    goldMaxPos: 4,
    silverMaxPos: 8,
    bronzeMaxPos: 12,
    objectiveLabel: 'Ouro P4 · Prata P8 · Bronze P12',
  },
];

export function evaluateScenarioMedal(scenario: HistoricalScenario, pos: number, dnf: boolean): MedalTier {
  if (dnf) return null;
  if (pos <= scenario.goldMaxPos) return 'ouro';
  if (pos <= scenario.silverMaxPos) return 'prata';
  if (pos <= scenario.bronzeMaxPos) return 'bronze';
  return null;
}

// ==================== ISOLATED LOCAL STORAGE (NEVER TOUCHES CAREER SAVES) ====================

const CHALLENGES_KEY = 'f1_apex_challenges_v1';
const DAILY_KEY = 'f1_apex_daily_v1';
const SANDBOX_KEY = 'f1_apex_sandbox_v1';

export interface ChallengesProgress {
  medals: Record<string, Exclude<MedalTier, null>>;
  bestPos: Record<string, number>;
  achievements: string[];
}

export interface DailyEntry {
  dateKey: string; // YYYY-MM-DD local timezone
  circuitId: string;
  gpName: string;
  teamName: string;
  finishPos: number;
  dnf: boolean;
  totalTimeSec?: number;
  weather: WeatherCondition;
}

export interface DailyProgress {
  history: DailyEntry[]; // last 30 days
  streak: number;
  lastPlayedDate: string | null;
}

export interface SandboxStats {
  racesCompleted: number;
  wins: number;
  achievements: string[];
}

function safeRead<T>(key: string, fallback: T): T {
  try {
    if (typeof localStorage === 'undefined') return fallback;
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    return { ...fallback, ...(JSON.parse(raw) as Partial<T>) };
  } catch {
    return fallback;
  }
}

function safeWrite(key: string, value: unknown): void {
  try {
    if (typeof localStorage === 'undefined') return;
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // ignore storage errors
  }
}

export function loadChallengesProgress(): ChallengesProgress {
  return safeRead<ChallengesProgress>(CHALLENGES_KEY, { medals: {}, bestPos: {}, achievements: [] });
}

const MEDAL_RANK: Record<Exclude<MedalTier, null>, number> = { bronze: 1, prata: 2, ouro: 3 };

export function recordScenarioResult(
  scenario: HistoricalScenario,
  finishPos: number,
  dnf: boolean,
  wasWet: boolean
): { medal: MedalTier; progress: ChallengesProgress; newAch: string[] } {
  const prog = loadChallengesProgress();
  const medal = evaluateScenarioMedal(scenario, finishPos, dnf);
  const nextMedals = { ...prog.medals };
  const nextBest = { ...prog.bestPos };
  const nextAch = [...prog.achievements];
  const newAch: string[] = [];

  if (!dnf && (!nextBest[scenario.id] || finishPos < nextBest[scenario.id])) {
    nextBest[scenario.id] = finishPos;
  }
  if (medal && (!nextMedals[scenario.id] || MEDAL_RANK[medal] > MEDAL_RANK[nextMedals[scenario.id]])) {
    nextMedals[scenario.id] = medal;
  }

  const unlock = (id: string) => {
    if (!nextAch.includes(id)) {
      nextAch.push(id);
      newAch.push(id);
    }
  };
  if (!dnf && finishPos === 1) unlock('exp_first_win');
  if (medal === 'ouro') unlock('exp_first_gold');
  if (!dnf && finishPos <= 3 && wasWet) unlock('exp_rain_master');

  const updated: ChallengesProgress = { medals: nextMedals, bestPos: nextBest, achievements: nextAch };
  safeWrite(CHALLENGES_KEY, updated);
  return { medal, progress: updated, newAch };
}

export function getLocalDateKey(date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function hashDateKey(dateKey: string): number {
  let h = 2166136261;
  for (let i = 0; i < dateKey.length; i++) {
    h ^= dateKey.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return Math.abs(h >>> 0);
}

export function getDailyRaceConfig(dateKey = getLocalDateKey()): {
  dateKey: string;
  seed: number;
  circuit: CircuitData;
  teamId: string;
  startPos: number;
  totalLaps: number;
  initialWeather: WeatherCondition;
  initialCompound: TireCompound;
  scriptedRainLap?: number;
  scriptedScLap?: number;
  eventNote: string;
} {
  const seed = hashDateKey(dateKey);
  const rng = mulberry32(seed);
  const f1Circuits = CIRCUITS.filter((c) => c.tiers.includes('F1'));
  const circuit = f1Circuits[Math.floor(rng() * f1Circuits.length)] ?? f1Circuits[0];
  const f1TeamIds = [
    'f1_ferrari',
    'f1_mclaren',
    'f1_redbull',
    'f1_mercedes',
    'f1_aston',
    'f1_alpine',
    'f1_williams',
    'f1_vcarb',
    'f1_haas',
    'f1_sauber',
  ];
  const teamId = f1TeamIds[Math.floor(rng() * f1TeamIds.length)];
  const startPos = 4 + Math.floor(rng() * 12); // P4..P15
  const totalLaps = 10 + Math.floor(rng() * 5); // 10..14
  const wRoll = rng();
  const initialWeather: WeatherCondition =
    wRoll < 0.2 ? 'GAROA' : wRoll < 0.32 ? 'CHUVA_FORTE' : wRoll < 0.42 ? 'SECANDO' : 'SECO';
  const initialCompound: TireCompound =
    initialWeather === 'CHUVA_FORTE' ? 'CHUVA' : initialWeather === 'GAROA' || initialWeather === 'SECANDO' ? 'INTER' : 'MEDIO';
  const evRoll = rng();
  const scriptedRainLap = initialWeather === 'SECO' && evRoll < 0.4 ? Math.max(3, Math.floor(totalLaps * 0.45)) : undefined;
  const scriptedScLap = !scriptedRainLap && evRoll > 0.65 ? Math.max(3, Math.floor(totalLaps * 0.5)) : undefined;
  const eventNote = scriptedRainLap
    ? `Previsão alerta para chuva por volta da volta ${scriptedRainLap}.`
    : scriptedScLap
      ? 'Corrida marcada por alto risco de Safety Car no meio da prova.'
      : initialWeather === 'SECO'
        ? 'Tempo firme, ritmo puro e gestão de pneus.'
        : 'Pista molhada — controle a tração e o momento da troca.';

  return {
    dateKey,
    seed,
    circuit,
    teamId,
    startPos,
    totalLaps,
    initialWeather,
    initialCompound,
    scriptedRainLap,
    scriptedScLap,
    eventNote,
  };
}

export function loadDailyProgress(): DailyProgress {
  return safeRead<DailyProgress>(DAILY_KEY, { history: [], streak: 0, lastPlayedDate: null });
}

function getPreviousDateKey(dateKey: string): string {
  const [y, m, d] = dateKey.split('-').map(Number);
  const dt = new Date(y, m - 1, d);
  dt.setDate(dt.getDate() - 1);
  return getLocalDateKey(dt);
}

export function recordDailyOfficialResult(entry: DailyEntry): { saved: boolean; progress: DailyProgress } {
  const prog = loadDailyProgress();
  if (prog.history.some((h) => h.dateKey === entry.dateKey)) {
    return { saved: false, progress: prog }; // Practice repeat does NOT count
  }
  const prevKey = getPreviousDateKey(entry.dateKey);
  const nextStreak = prog.lastPlayedDate === prevKey ? prog.streak + 1 : 1;
  const nextHistory = [entry, ...prog.history].slice(0, 30);
  const updated: DailyProgress = {
    history: nextHistory,
    streak: nextStreak,
    lastPlayedDate: entry.dateKey,
  };
  safeWrite(DAILY_KEY, updated);
  return { saved: true, progress: updated };
}

export function loadSandboxStats(): SandboxStats {
  return safeRead<SandboxStats>(SANDBOX_KEY, { racesCompleted: 0, wins: 0, achievements: [] });
}

export function recordSandboxResult(finishPos: number, dnf: boolean, wasWet: boolean): SandboxStats {
  const stats = loadSandboxStats();
  const nextAch = [...stats.achievements];
  if (!dnf && finishPos === 1 && !nextAch.includes('exp_first_win')) nextAch.push('exp_first_win');
  if (!dnf && finishPos <= 3 && wasWet && !nextAch.includes('exp_rain_master')) nextAch.push('exp_rain_master');
  const updated: SandboxStats = {
    racesCompleted: stats.racesCompleted + 1,
    wins: stats.wins + (!dnf && finishPos === 1 ? 1 : 0),
    achievements: nextAch,
  };
  safeWrite(SANDBOX_KEY, updated);
  return updated;
}

// ==================== EPHEMERAL STATE & GRID BUILDERS (ZERO CAREER MUTATION) ====================

const DEFAULT_EXP_HELMET: HelmetConfig = {
  primary: '#E10600',
  secondary: '#FACC15',
  visor: '#38BDF8',
  pattern: 'stripes',
};

export interface StandaloneRaceConfig {
  mode: 'challenge' | 'daily' | 'sandbox';
  title: string;
  subtitle: string;
  seed: number;
  tier: Tier;
  teamId: string;
  circuit: CircuitData;
  difficulty: Difficulty;
  startPos: number;
  totalLaps: number;
  initialWeather: WeatherCondition;
  initialCompound: TireCompound;
  initialTyreHealth?: number;
  initialGapToLeaderSec?: number;
  scriptedRainLap?: number;
  scriptedScLap?: number;
  scenario?: HistoricalScenario;
  dailyDateKey?: string;
  isDailyPractice?: boolean;
}

export function buildStandaloneCareerState(cfg: StandaloneRaceConfig): {
  state: CareerState;
  team: TeamData;
  cars: RaceCarState[];
} {
  const base = createNewCareer({
    name: 'Piloto Apex',
    number: 99,
    nationality: 'Brasil',
    flag: '🇧🇷',
    personality: 'Equilibrado',
    helmet: DEFAULT_EXP_HELMET,
    difficulty: cfg.difficulty,
    ironman: false,
    saveSlotId: '__ephemeral__',
    seed: cfg.seed,
  });

  const targetTeam =
    base.teams.find((t) => t.id === cfg.teamId && t.tier === cfg.tier) ??
    base.teams.find((t) => t.tier === cfg.tier) ??
    base.teams[0];
  const oldTeam = base.teams.find((t) => t.drivers.includes(base.player.id))!;
  const displacedId = targetTeam.drivers[0];

  const skillLvl =
    cfg.tier === 'KART' ? 4 : cfg.tier === 'F4' ? 5 : cfg.tier === 'F3' ? 6 : cfg.tier === 'F2' ? 7 : 8;
  const driverRating =
    cfg.tier === 'KART' ? 44 : cfg.tier === 'F4' ? 56 : cfg.tier === 'F3' ? 66 : cfg.tier === 'F2' ? 76 : 86;

  const state: CareerState = {
    ...base,
    tier: cfg.tier,
    calendar: [cfg.circuit.id],
    round: 0,
    player: {
      ...base.player,
      skills: {
        ritmo: skillLvl,
        racecraft: skillLvl,
        pneus: skillLvl,
        chuva: skillLvl,
        largada: skillLvl,
        qualificacao: skillLvl,
        defesa: skillLvl,
        ultrapassagem: skillLvl,
        resistencia: skillLvl,
      },
    },
    drivers: base.drivers.map((d) => {
      if (d.id === base.player.id) {
        return { ...d, tier: cfg.tier, teamId: targetTeam.id, isFreeAgent: false, rating: driverRating };
      }
      if (d.id === displacedId && targetTeam.id !== oldTeam.id) {
        return { ...d, tier: oldTeam.tier, teamId: oldTeam.id, isFreeAgent: false };
      }
      return d;
    }),
    teams: base.teams.map((t) => {
      if (t.id === targetTeam.id && targetTeam.id !== oldTeam.id) {
        return { ...t, drivers: [base.player.id, t.drivers[1]].filter(Boolean) };
      }
      if (t.id === oldTeam.id && targetTeam.id !== oldTeam.id) {
        return { ...t, drivers: t.drivers.map((id) => (id === base.player.id ? displacedId : id)) };
      }
      return t;
    }),
  };

  // Build deterministic grid and place player at exact scripted startPos
  const { grid } = simulateQualifying(state, cfg.circuit, cfg.initialWeather, 'SEGURO', 0);
  const clampedStart = Math.max(1, Math.min(grid.length, cfg.startPos));
  const playerEntry = grid.find((g) => g.isPlayer);
  const others = grid.filter((g) => !g.isPlayer);
  const reordered = playerEntry
    ? [...others.slice(0, clampedStart - 1), playerEntry, ...others.slice(clampedStart - 1)]
    : grid;

  let cars = createInitialRaceGrid(state, reordered, cfg.initialWeather, cfg.initialCompound);
  const startTyre = cfg.initialTyreHealth ?? 100;
  cars = cars.map((c, idx) => {
    const gapTime =
      c.isPlayer && cfg.initialGapToLeaderSec !== undefined && clampedStart === 2
        ? cfg.initialGapToLeaderSec
        : idx * 0.45;
    return {
      ...c,
      position: idx + 1,
      gridPos: idx + 1,
      totalTimeSec: gapTime,
      gapToLeaderSec: gapTime,
      tyreHealth: c.isPlayer ? startTyre : Math.max(48, c.tyreHealth - (cfg.initialTyreHealth ? Math.max(0, 85 - startTyre) * 0.5 : 0)),
    };
  });

  const liveTeam = state.teams.find((t) => t.id === targetTeam.id) ?? targetTeam;
  return { state, team: liveTeam, cars };
}
