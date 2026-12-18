import { CIRCUITS } from '../src/data/circuits';
import { TIER_CONFIG } from '../src/data/teams';
import {
  createNewCareer,
  finalizeSeasonAndAdvance,
  generateContractOffers,
  getActiveTierDrivers,
  getPlayerOverallRating,
  mulberry32,
  validateCareerIntegrity,
} from '../src/engine/careerEngine';
import {
  createInitialRaceGrid,
  finalizeRaceResults,
  getRaceLaps,
  simulateQualifying,
  simulateSingleLap,
} from '../src/engine/raceEngine';
import { CareerState, HelmetConfig, Tier, TireCompound } from '../src/types/game';

const DEFAULT_HELMET: HelmetConfig = {
  primary: '#e10600',
  secondary: '#111827',
  visor: '#38bdf8',
  pattern: 'stripes',
};

function createStarterState(seed: number): CareerState {
  return createNewCareer({
    name: 'Lucas Silva',
    number: 27,
    nationality: 'Brasil',
    flag: '🇧🇷',
    personality: 'Equilibrado',
    helmet: DEFAULT_HELMET,
    difficulty: 'Piloto',
    ironman: false,
    saveSlotId: 'sim',
    seed,
  });
}

function runSuiteA_10Seasons() {
  console.log('=== SUITE A: 10 TRANSIÇÕES DE TEMPORADA & INTEGRIDADE DO GRID ===');
  let state = createStarterState(424242);
  let totalViolations = 0;

  // Give player realistic career progression + F1 entry by season 4-5 to exercise promotions, displacements & retirements
  for (let season = 1; season <= 10; season++) {
    const rng = mulberry32(state.seed + season * 101);
    const activeTierDrivers = getActiveTierDrivers(state, state.tier);
    // Simulate varied championship standings across all drivers in current tier
    const updatedDriverPoints: Record<string, number> = {};
    const shuffled = [...activeTierDrivers].sort(() => rng() - 0.5);
    shuffled.forEach((d, idx) => {
      updatedDriverPoints[d.id] = Math.max(0, 260 - idx * 14);
    });
    // Ensure strong player rank so promotions + seat displacements occur naturally
    updatedDriverPoints[state.player.id] = season <= 4 ? 280 : 195 + Math.floor(rng() * 90);
    state = {
      ...state,
      driverPoints: updatedDriverPoints,
      player: {
        ...state.player,
        stats: {
          ...state.player.stats,
          reputacao: Math.min(95, state.player.stats.reputacao + 15),
        },
      },
    };

    const offers = generateContractOffers(state);
    // Pick highest tier offer available (often displacing an AI teammate!), or alternate teams in F1
    const chosenOffer =
      offers.find((o) => o.tier !== state.tier && o.carRating >= 40) ??
      offers[offers.length > 1 ? 1 : 0];

    state = finalizeSeasonAndAdvance(state, chosenOffer);

    const violations = validateCareerIntegrity(state);
    totalViolations += violations.length;
    const tiers: Tier[] = ['KART', 'F4', 'F3', 'F2', 'F1'];
    const gridSizes = tiers
      .map((t) => `${t}:${getActiveTierDrivers(state, t).length}/${TIER_CONFIG[t].gridSize}`)
      .join(' | ');

    console.log(
      `Ano ${state.year} (${state.tier}, ${chosenOffer.teamName}) -> Violações: ${violations.length} | Grids: ${gridSizes}`
    );
    if (violations.length > 0) {
      violations.forEach((v) => console.log(`  [ERRO] ${v}`));
    }
  }

  console.log(`Total de violações em 10 temporadas: ${totalViolations}\n`);
  return totalViolations;
}

function runSuiteB_100KartRaces() {
  console.log('=== SUITE B: 100 CORRIDAS DE KART (PILOTO INICIAL, DIFICULDADE PILOTO) ===');
  const starter = createStarterState(777);
  const startOvr = getPlayerOverallRating(starter.player);
  const kartCircuits = CIRCUITS.filter((c) => c.tiers.includes('KART'));

  let totalGridPos = 0;
  let totalFinishPos = 0;
  let wins = 0;
  let dnfs = 0;

  for (let i = 0; i < 100; i++) {
    const seed = 10000 + i * 37;
    const state = createStarterState(seed);
    const circuit = kartCircuits[i % kartCircuits.length];
    const totalLaps = getRaceLaps(circuit, 'KART');

    const { grid } = simulateQualifying(state, circuit, 'SECO', 'SEGURO', 0);
    const pGrid = grid.findIndex((g) => g.isPlayer) + 1;
    totalGridPos += pGrid;

    let cars = createInitialRaceGrid(state, grid, 'SECO', 'MEDIO');
    let weather: 'SECO' | 'GAROA' | 'CHUVA_FORTE' | 'SECANDO' = 'SECO';
    let flag: 'VERDE' | 'AMARELA' | 'SC' | 'VSC' | 'VERMELHA' = 'VERDE';
    let wasWet = false;
    let hadRedFlag = false;
    const rng = mulberry32(seed + 555);
    const lapHistory: { lap: number; positions: Record<string, number> }[] = [];

    for (let lap = 1; lap <= totalLaps; lap++) {
      const playerTeam = state.teams.find((t) => t.id === 'kt_parolin')!;
      const res = simulateSingleLap({
        cars,
        lap,
        totalLaps,
        circuit,
        weather,
        flag,
        playerPace: 'NORMAL',
        playerTeam,
        playerState: state,
        pendingPitCompound: null,
        pendingPitTimeSec: null,
        wasWetSoFar: wasWet,
        hadRedFlagSoFar: hadRedFlag,
        rng,
      });
      cars = res.cars;
      weather = res.newWeather;
      flag = res.newFlag;
      if (weather !== 'SECO') wasWet = true;
      if (flag === 'VERMELHA') hadRedFlag = true;
      const snap: Record<string, number> = {};
      cars.forEach((c) => {
        snap[c.driverId] = c.position;
      });
      lapHistory.push({ lap, positions: snap });
    }

    const { result } = finalizeRaceResults(state, circuit, cars, lapHistory, grid[0].driverId, {
      wasWet,
      hadRedFlag,
    });
    totalFinishPos += result.finishPos;
    if (result.finishPos === 1) wins++;
    if (result.dnf) dnfs++;
  }

  const avgGrid = totalGridPos / 100;
  const avgFinish = totalFinishPos / 100;
  const winRate = wins;
  console.log(`OVR inicial: ${startOvr}`);
  console.log(`Grid médio: P${avgGrid.toFixed(2)} (meta: P3.00 - P6.00)`);
  console.log(`Chegada média: P${avgFinish.toFixed(2)} | Vitórias: ${wins}/100 (${winRate}%, meta: < 25%) | DNFs: ${dnfs}\n`);

  return { avgGrid, winRate };
}

function createF1TopState(seed: number): CareerState {
  const base = createStarterState(seed);
  // Promote player to Ferrari (#1 top car) at ~85 OVR
  const ferrari = base.teams.find((t) => t.id === 'f1_ferrari')!;
  const displacedId = ferrari.drivers[1];
  const drivers = base.drivers.map((d) => {
    if (d.id === base.player.id) {
      return {
        ...d,
        age: 23,
        tier: 'F1' as Tier,
        teamId: ferrari.id,
        rating: 85,
      };
    }
    if (d.id === displacedId) {
      return { ...d, isFreeAgent: true, teamId: '' };
    }
    return d;
  });
  const teams = base.teams.map((t) => {
    if (t.id === 'kt_parolin') {
      return { ...t, drivers: [t.drivers[0]] };
    }
    if (t.id === ferrari.id) {
      return { ...t, drivers: [t.drivers[0], base.player.id] };
    }
    return t;
  });

  const player = {
    ...base.player,
    age: 23,
    skills: {
      ritmo: 8,
      qualificacao: 8,
      racecraft: 8,
      pneus: 8,
      chuva: 7,
      largada: 8,
      defesa: 8,
      ultrapassagem: 8,
      resistencia: 8,
    },
    traits: ['Mente Fria', 'Máquina de Ritmo', 'Mestre dos Pneus'],
  };

  return {
    ...base,
    tier: 'F1',
    year: 2029,
    player,
    teams,
    drivers,
  };
}

function simulateF1DryStrategy(strategy: 'ONE_STOP' | 'ZERO_STOP') {
  const f1Circuits = CIRCUITS.filter((c) => c.tiers.includes('F1'));
  let wins = 0;
  let podiums = 0;
  let dnfs = 0;
  let totalFinish = 0;
  let penalties = 0;

  for (let i = 0; i < 100; i++) {
    const seed = 90000 + i * 53;
    const state = createF1TopState(seed);
    const circuit = f1Circuits[i % f1Circuits.length];
    const totalLaps = getRaceLaps(circuit, 'F1');
    const ferrari = state.teams.find((t) => t.id === 'f1_ferrari')!;

    // Dry-only circuit clone so weather stays SECO and tests pure 1-stop vs 0-stop dry F1 rules
    const dryCircuit = { ...circuit, rainChance: 0 };
    const { grid } = simulateQualifying(state, dryCircuit, 'SECO', 'SEGURO', 0);

    const startComp: TireCompound = strategy === 'ONE_STOP' ? 'MACIO' : 'DURO';
    let cars = createInitialRaceGrid(state, grid, 'SECO', startComp);
    let flag: 'VERDE' | 'AMARELA' | 'SC' | 'VSC' | 'VERMELHA' = 'VERDE';
    let hadRedFlag = false;
    const rng = mulberry32(seed + 888);
    const lapHistory: { lap: number; positions: Record<string, number> }[] = [];
    const plannedPitLap = Math.round(totalLaps * 0.44);
    let playerPitted = false;

    for (let lap = 1; lap <= totalLaps; lap++) {
      const pCar = cars.find((c) => c.isPlayer)!;
      const shouldPit =
        strategy === 'ONE_STOP' &&
        !playerPitted &&
        !pCar.dnf &&
        (lap === plannedPitLap || (flag === 'SC' && lap >= Math.round(totalLaps * 0.3)) || pCar.tyreHealth < 35);

      const res = simulateSingleLap({
        cars,
        lap,
        totalLaps,
        circuit: dryCircuit,
        weather: 'SECO',
        flag,
        playerPace: 'NORMAL',
        playerTeam: ferrari,
        playerState: state,
        pendingPitCompound: shouldPit ? 'MEDIO' : null,
        pendingPitTimeSec: shouldPit ? 2.45 : null,
        wasWetSoFar: false,
        hadRedFlagSoFar: hadRedFlag,
        rng,
      });
      if (shouldPit) playerPitted = true;
      cars = res.cars;
      // Avoid red-flag resetting compound penalty in this controlled dry-strategy benchmark
      flag = res.newFlag === 'VERMELHA' ? 'SC' : res.newFlag;
      const snap: Record<string, number> = {};
      cars.forEach((c) => {
        snap[c.driverId] = c.position;
      });
      lapHistory.push({ lap, positions: snap });
    }

    const { result, penaltyLogs } = finalizeRaceResults(state, dryCircuit, cars, lapHistory, grid[0].driverId, {
      wasWet: false,
      hadRedFlag: false,
    });
    totalFinish += result.finishPos;
    if (result.finishPos === 1) wins++;
    if (result.finishPos <= 3) podiums++;
    if (result.dnf) dnfs++;
    if (penaltyLogs.some((l) => l.includes('Silva'))) penalties++;
  }

  return {
    wins,
    podiums,
    dnfs,
    penalties,
    avgFinish: totalFinish / 100,
  };
}

function runSuiteC_F1Strategy() {
  console.log('=== SUITE C: 100 CORRIDAS SECAS DE F1 (~85 OVR NA FERRARI) — 1 PARADA VS 0 PARADA ===');
  const f1State = createF1TopState(1);
  console.log(`OVR do piloto no teste F1: ${getPlayerOverallRating(f1State.player)}`);
  const oneStop = simulateF1DryStrategy('ONE_STOP');
  const zeroStop = simulateF1DryStrategy('ZERO_STOP');

  console.log(
    `1 Parada (MACIO -> MEDIO): Vitórias=${oneStop.wins}/100 | Pódios=${oneStop.podiums} | Chegada média=P${oneStop.avgFinish.toFixed(2)} | DNFs=${oneStop.dnfs} | Punições=${oneStop.penalties}`
  );
  console.log(
    `0 Parada (DURO direto):    Vitórias=${zeroStop.wins}/100 | Pódios=${zeroStop.podiums} | Chegada média=P${zeroStop.avgFinish.toFixed(2)} | DNFs=${zeroStop.dnfs} | Punições=${zeroStop.penalties}\n`
  );
  return { oneStop, zeroStop };
}

const violations = runSuiteA_10Seasons();
const kart = runSuiteB_100KartRaces();
const f1 = runSuiteC_F1Strategy();

let failed = false;
if (violations > 0) {
  console.error('FALHA Suite A: Violações de integridade detectadas.');
  failed = true;
}
if (kart.avgGrid < 3.0 || kart.avgGrid > 6.0 || kart.winRate >= 25) {
  console.error('FALHA Suite B: Kart fora das metas (grid P3-P6 e <25% vitórias).');
  failed = true;
}
if (f1.zeroStop.wins > f1.oneStop.wins || f1.zeroStop.avgFinish < f1.oneStop.avgFinish) {
  console.error('FALHA Suite C: 0-stop venceu ou teve média melhor que 1-stop legal.');
  failed = true;
}

if (failed) {
  process.exitCode = 1;
} else {
  console.log('TODAS AS SUÍTES PASSARAM DENTRO DAS METAS!');
}
