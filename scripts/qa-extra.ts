import { CIRCUITS } from '../src/data/circuits';
import { pickEngineerRadioLine } from '../src/data/paddockImmersion';
import {
  activateOwnerModeState,
  advanceCarDevelopmentRound,
  buildCalendarForTier,
  buildSprintCircuitIds,
  cancelManufacturingOrder,
  computeCarCircuitPerformance,
  computeLegacySummary,
  createNewCareer,
  diffCalendars,
  ensureTeamCarDev,
  estimateComponentCircuitGainSec,
  evaluateContractCounter,
  evaluateTeamSwapOrder,
  generateContractOffers,
  getCarArchetype,
  getCareerRoundStamp,
  getEffectiveComponentRatings,
  getPlayerTeam,
  getRaceRpGain,
  getRaceXpGain,
  investInDepartment,
  mulberry32,
  ownerHireOrSwapDriver,
  ownerReleaseTeammate,
  ownerUpgradeFacilityWithBudget,
  ownerUpgradeStaff,
  pickWeightedEvent,
  processDelayedFlagConsequences,
  quoteComponentDevelopment,
  revertCorrelationIssue,
  reworkCorrelationIssue,
  rushManufacturingOrder,
  settleOwnerSeasonFinances,
  SPRINT_POINTS,
  startComponentDevelopment,
  validateCareerIntegrity,
} from '../src/engine/careerEngine';
import {
  createInitialRaceGrid,
  finalizeRaceResults,
  generateWeatherForecast,
  getAiDifficultyBehavior,
  getIdealSetupForCircuit,
  getRaceLaps,
  getSetupPerformance,
  getSprintLaps,
  getTyreWearPenalty,
  MAX_INTERRUPTS_PER_RACE,
  MIN_INTERRUPT_LAP_GAP,
  shouldAiReactToUndercut,
  simulateFullRaceFair,
  simulateQualifying,
  simulateSingleLap,
  simulateSprintQuick,
} from '../src/engine/raceEngine';
import {
  CURRENT_SAVE_VERSION,
  importSaveJSON,
  listSaveSlots,
  migrateCareerState,
  saveCareerState,
} from '../src/engine/storage';
import {
  CURATED_LIVERY_COLORS,
  getDefaultTeamLivery,
  getSpecialLiveryCostK,
  resolvePlayerLivery,
} from '../src/data/livery';
import {
  buildStandaloneCareerState,
  EXPERIMENTAL_ACHIEVEMENTS,
  getDailyRaceConfig,
  HISTORICAL_SCENARIOS,
  recordDailyOfficialResult,
  recordSandboxResult,
  recordScenarioResult,
} from '../src/data/challenges';
import { CareerState, CarSetup, FlagState, HelmetConfig, TireCompound, WeatherCondition } from '../src/types/game';

const DEFAULT_HELMET: HelmetConfig = {
  primary: '#e10600',
  secondary: '#111827',
  visor: '#38bdf8',
  pattern: 'stripes',
};

function setupMockStorage() {
  const store = new Map<string, string>();
  (globalThis as unknown as { localStorage: Storage }).localStorage = {
    get length() {
      return store.size;
    },
    clear() {
      store.clear();
    },
    getItem(key: string) {
      return store.has(key) ? store.get(key)! : null;
    },
    key(index: number) {
      return Array.from(store.keys())[index] ?? null;
    },
    removeItem(key: string) {
      store.delete(key);
    },
    setItem(key: string, value: string) {
      store.set(key, String(value));
    },
  };
}

function makeStarter(seed: number, saveSlotId = 'slot_1') {
  return createNewCareer({
    name: 'Lucas Silva',
    number: 27,
    nationality: 'Brasil',
    flag: '🇧🇷',
    personality: 'Equilibrado',
    helmet: DEFAULT_HELMET,
    difficulty: 'Piloto',
    ironman: false,
    saveSlotId,
    seed,
  });
}

function test1_200DryStartKartRaces() {
  console.log('=== QA EXTRA 1: 200 CORRIDAS KART COM LARGADA SECA (CLIMA / SC / BANDEIRA VERMELHA) ===');
  const kartCircuits = CIRCUITS.filter((c) => c.tiers.includes('KART'));
  let racesWithRain = 0;
  let racesWithScOrVsc = 0;
  let racesWithRedFlag = 0;

  for (let i = 0; i < 200; i++) {
    const seed = 50000 + i * 41;
    const state = makeStarter(seed);
    const circuit = kartCircuits[i % kartCircuits.length];
    const totalLaps = getRaceLaps(circuit, 'KART');
    const playerTeam = getPlayerTeam(state);

    const { grid } = simulateQualifying(state, circuit, 'SECO', 'SEGURO', 0);
    let cars = createInitialRaceGrid(state, grid, 'SECO', 'MEDIO');
    let weather: 'SECO' | 'GAROA' | 'CHUVA_FORTE' | 'SECANDO' = 'SECO';
    let flag: 'VERDE' | 'AMARELA' | 'SC' | 'VSC' | 'VERMELHA' = 'VERDE';
    let wasWet = false;
    let hadScOrVsc = false;
    let hadRedFlag = false;
    const rng = mulberry32(seed + 991);

    for (let lap = 1; lap <= totalLaps; lap++) {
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
      if (weather === 'GAROA' || weather === 'CHUVA_FORTE') wasWet = true;
      if (flag === 'SC' || flag === 'VSC') hadScOrVsc = true;
      if (flag === 'VERMELHA') hadRedFlag = true;
    }

    if (wasWet) racesWithRain++;
    if (hadScOrVsc) racesWithScOrVsc++;
    if (hadRedFlag) racesWithRedFlag++;
  }

  const rainPct = (racesWithRain / 200) * 100;
  const scPct = (racesWithScOrVsc / 200) * 100;
  const redPct = (racesWithRedFlag / 200) * 100;

  console.log(`Chuva durante corrida (largada seca): ${racesWithRain}/200 (${rainPct.toFixed(1)}%)`);
  console.log(`SC/VSC durante corrida:               ${racesWithScOrVsc}/200 (${scPct.toFixed(1)}%)`);
  console.log(`Bandeira Vermelha durante corrida:    ${racesWithRedFlag}/200 (${redPct.toFixed(1)}%)\n`);

  return { rainPct, scPct, redPct };
}

function test2_MultiannualContracts() {
  console.log('=== QA EXTRA 2: CONTRATO MULTIANUAL & CLÁUSULA DE SAÍDA ===');
  const base = makeStarter(7171);
  const team = getPlayerTeam(base);
  const highPts = { ...base.driverPoints, [base.player.id]: 240 };

  const lockedState = {
    ...base,
    driverPoints: highPts,
    contractTargetPosition: 8,
    player: {
      ...base.player,
      contractYearsLeft: 2,
    },
  };
  const offersLocked = generateContractOffers(lockedState);

  const unlockedViaFlag = {
    ...lockedState,
    flags: { ...lockedState.flags, exit_clause_active: true },
  };
  const offersUnlocked = generateContractOffers(unlockedViaFlag);

  console.log(
    `Contrato vigente (2 anos, meta cumprida): ${offersLocked.length} oferta (${offersLocked[0]?.teamId}, restante=${offersLocked[0]?.years} ano)`
  );
  console.log(
    `Com cláusula de saída ativa:              ${offersUnlocked.length} ofertas`
  );
  console.log('');

  const ok =
    offersLocked.length === 1 &&
    offersLocked[0].teamId === team.id &&
    offersLocked[0].years === 1 &&
    offersUnlocked.length > 1;

  if (!ok) {
    throw new Error('Falha no teste de contrato multianual!');
  }
}

function test3_SaveValidationAndMigration() {
  console.log('=== QA EXTRA 3: VALIDAÇÃO & MIGRAÇÃO DE SAVE ===');
  setupMockStorage();

  // Save existing slot_1 first to test non-colliding import
  const existingSlot1 = makeStarter(1111, 'slot_1');
  const saveRes = saveCareerState(existingSlot1);
  if (!saveRes.ok) throw new Error('Falha ao gravar slot_1 inicial.');

  // Invalid inputs
  const invalid1 = importSaveJSON('{broken json');
  const invalid2 = importSaveJSON('{}');
  const invalid3 = importSaveJSON(JSON.stringify({ tier: 'F1', year: 2026 }));
  const ironmanJson = JSON.stringify({ ...existingSlot1, ironman: true, saveSlotId: 'ironman' });
  const invalid4 = importSaveJSON(ironmanJson);

  // Old v1 valid save missing optional v2 fields
  const v1Raw: Record<string, unknown> = { ...makeStarter(2222, 'slot_1') };
  delete v1Raw.saveVersion;
  delete v1Raw.exclusiveUpgrades;
  delete v1Raw.contractTargetPosition;
  delete v1Raw.contractWinBonus;

  const validOld = importSaveJSON(JSON.stringify(v1Raw));
  const slotsAfter = listSaveSlots();

  console.log(`JSON quebrado rejeitado:          ${!invalid1.ok}`);
  console.log(`Objeto vazio rejeitado:           ${!invalid2.ok}`);
  console.log(`Estrutura incompleta rejeitada:   ${!invalid3.ok}`);
  console.log(`Save Ironman rejeitado:           ${!invalid4.ok}`);
  console.log(`Save v1 antigo aceito:            ${validOld.ok}`);
  if (validOld.ok) {
    console.log(
      `Migrado para saveVersion=${validOld.state.saveVersion} (esperado ${CURRENT_SAVE_VERSION}) | slot atribuído=${validOld.state.saveSlotId} | slot_1 preservado=${slotsAfter['slot_1']?.seed === 1111}`
    );
  }

  const ok =
    !invalid1.ok &&
    !invalid2.ok &&
    !invalid3.ok &&
    !invalid4.ok &&
    validOld.ok &&
    validOld.state.saveVersion === CURRENT_SAVE_VERSION &&
    validOld.state.saveSlotId !== 'slot_1' &&
    slotsAfter['slot_1']?.seed === 1111 &&
    Object.keys(slotsAfter).length === 2;

  if (!ok) {
    throw new Error('Falha no teste de validação/migração de save!');
  }
  console.log('');
}

function makeF1State(seed: number): CareerState {
  const base = createNewCareer({
    name: 'Lucas Silva',
    number: 77,
    nationality: 'Brasil',
    flag: '🇧🇷',
    personality: 'Equilibrado',
    helmet: DEFAULT_HELMET,
    difficulty: 'Piloto',
    ironman: false,
    saveSlotId: 'slot_1',
    seed,
  });
  const f1Teams = base.teams.filter((t) => t.tier === 'F1').sort((a, b) => b.carRating - a.carRating);
  const f1Team = f1Teams[Math.floor(f1Teams.length / 2)];
  const kartTeam = base.teams.find((t) => t.drivers.includes(base.player.id))!;
  const f1Calendar = CIRCUITS.filter((c) => c.tiers.includes('F1')).map((c) => c.id);
  const sprintCircuitIds = buildSprintCircuitIds(f1Calendar, 2026, 'F1');
  const midSkills = {
    ritmo: 7,
    racecraft: 7,
    pneus: 7,
    chuva: 7,
    largada: 7,
    qualificacao: 7,
    defesa: 7,
    ultrapassagem: 7,
    resistencia: 7,
  };
  const displacedId = f1Team.drivers[0];
  return {
    ...base,
    year: 2026,
    tier: 'F1',
    round: 0,
    calendar: f1Calendar,
    sprintCircuitIds,
    player: {
      ...base.player,
      skills: midSkills,
    },
    drivers: base.drivers.map((d) => {
      if (d.id === base.player.id) {
        return { ...d, tier: 'F1', teamId: f1Team.id, isFreeAgent: false, rating: 84 };
      }
      if (d.id === displacedId) {
        return { ...d, tier: 'KART', teamId: kartTeam.id, isFreeAgent: false };
      }
      return d;
    }),
    teams: base.teams.map((t) => {
      if (t.id === f1Team.id) {
        return { ...t, drivers: [base.player.id, t.drivers[1]].filter(Boolean) };
      }
      if (t.id === kartTeam.id) {
        return { ...t, drivers: t.drivers.map((id) => (id === base.player.id ? displacedId : id)) };
      }
      return t;
    }),
  };
}

function makeFarSetup(ideal: CarSetup): CarSetup {
  const far = (v: number) => (v >= 50 ? Math.max(0, v - 48) : Math.min(100, v + 48));
  return {
    wing: far(ideal.wing),
    suspension: far(ideal.suspension),
    brake: far(ideal.brake),
  };
}

function test4_SetupSweetSpotVsFar() {
  console.log('=== QA EXTRA 4: SETUP NO PONTO VS LONGE (100 CORRIDAS F1) ===');
  const f1Circuits = CIRCUITS.filter((c) => c.tiers.includes('F1'));
  let sweetPosSum = 0;
  let farPosSum = 0;
  let sweetFinishCount = 0;
  let farFinishCount = 0;
  let sweetTimeSum = 0;
  let farTimeSum = 0;
  let sweetPaceSum = 0;
  let farPaceSum = 0;
  let sweetWearSum = 0;
  let farWearSum = 0;

  for (let i = 0; i < 100; i++) {
    const seed = 80000 + i * 37;
    const state = makeF1State(seed);
    const circuit = f1Circuits[i % f1Circuits.length];
    const totalLaps = getRaceLaps(circuit, 'F1');
    const playerTeam = getPlayerTeam(state);
    const ideal = getIdealSetupForCircuit(circuit);
    const far = makeFarSetup(ideal);

    const spSweet = getSetupPerformance(ideal, circuit);
    const spFar = getSetupPerformance(far, circuit);
    sweetPaceSum += spSweet.paceDeltaSec;
    farPaceSum += spFar.paceDeltaSec;
    sweetWearSum += spSweet.wearMult;
    farWearSum += spFar.wearMult;

    const run = (setup: CarSetup) => {
      const { grid } = simulateQualifying(state, circuit, 'SECO', 'SEGURO', 0, setup);
      let cars = createInitialRaceGrid(state, grid, 'SECO', 'MEDIO');
      const rng = mulberry32(seed + 555);
      for (let lap = 1; lap <= totalLaps; lap++) {
        const res = simulateSingleLap({
          cars,
          lap,
          totalLaps,
          circuit,
          weather: 'SECO',
          flag: 'VERDE',
          playerPace: 'NORMAL',
          playerErsMode: 'NEUTRO',
          playerTeam,
          playerState: state,
          pendingPitCompound: lap === Math.floor(totalLaps / 2) ? 'DURO' : null,
          pendingPitTimeSec: lap === Math.floor(totalLaps / 2) ? 2.5 : null,
          playerSetup: setup,
          rng,
        });
        cars = res.cars;
      }
      const fin = finalizeRaceResults(state, circuit, cars, [], grid[0].driverId, {
        wasWet: false,
        hadRedFlag: false,
      });
      const pCar = fin.finalOrder.find((c) => c.isPlayer)!;
      return { pos: pCar.position, dnf: pCar.dnf, totalTimeSec: pCar.totalTimeSec };
    };

    const rSweet = run(ideal);
    const rFar = run(far);
    sweetPosSum += rSweet.pos;
    farPosSum += rFar.pos;
    if (!rSweet.dnf && !rFar.dnf) {
      sweetTimeSum += rSweet.totalTimeSec;
      farTimeSum += rFar.totalTimeSec;
      sweetFinishCount++;
      farFinishCount++;
    }
  }

  const avgSweetPos = sweetPosSum / 100;
  const avgFarPos = farPosSum / 100;
  const avgSweetPace = sweetPaceSum / 100;
  const avgFarPace = farPaceSum / 100;
  const avgSweetWear = sweetWearSum / 100;
  const avgFarWear = farWearSum / 100;
  const avgTotalGap = sweetFinishCount > 0 ? (farTimeSum - sweetTimeSum) / sweetFinishCount : 0;

  console.log(`Setup no ponto — delta/volta: ${avgSweetPace.toFixed(3)}s | desgaste mult: ${avgSweetWear.toFixed(2)}x | pos média: ${avgSweetPos.toFixed(2)}`);
  console.log(`Setup longe    — delta/volta: ${avgFarPace.toFixed(3)}s | desgaste mult: ${avgFarWear.toFixed(2)}x | pos média: ${avgFarPos.toFixed(2)}`);
  console.log(`Diferença média de posição: ${(avgFarPos - avgSweetPos).toFixed(2)} | diferença tempo total (${sweetFinishCount} provas sem DNF): +${avgTotalGap.toFixed(2)}s\n`);

  if (avgSweetPos >= avgFarPos || avgFarWear <= avgSweetWear || avgTotalGap <= 5) {
    throw new Error('Falha no teste de Setup: acerto no ponto não superou acerto longe!');
  }
}

function test5_100F1Sprints() {
  console.log('=== QA EXTRA 5: 100 SPRINTS F1 (PONTOS, GRID E RODÍZIO) ===');
  const f1Circuits = CIRCUITS.filter((c) => c.tiers.includes('F1'));
  const f1Calendar = f1Circuits.map((c) => c.id);
  const yr1Sprints = buildSprintCircuitIds(f1Calendar, 2026, 'F1');
  const yr2Sprints = buildSprintCircuitIds(f1Calendar, 2027, 'F1');
  const uniqueYr1 = new Set(yr1Sprints).size;
  const rotated = yr1Sprints.some((id, idx) => id !== yr2Sprints[idx]);

  if (yr1Sprints.length !== 6 || uniqueYr1 !== 6 || !rotated) {
    throw new Error(`Falha no rodízio de sprints: len=${yr1Sprints.length}, uniq=${uniqueYr1}, rotated=${rotated}`);
  }

  let violations = 0;
  let totalPointsDistributed = 0;
  let totalDnfs = 0;

  for (let i = 0; i < 100; i++) {
    const seed = 90000 + i * 29;
    const state = makeF1State(seed);
    const circuit = f1Circuits[i % f1Circuits.length];
    const expectedLaps = getSprintLaps(circuit, 'F1');
    const { grid } = simulateQualifying(state, circuit, 'SECO', 'SEGURO', 0);
    const { sprintOrder, sprintLaps } = simulateSprintQuick({
      state,
      circuit,
      grid,
      weather: i % 5 === 0 ? 'GAROA' : 'SECO',
      seed,
    });

    if (sprintLaps !== expectedLaps) violations++;
    if (sprintOrder.length !== grid.length) violations++;
    const ids = new Set(sprintOrder.map((c) => c.driverId));
    if (ids.size !== grid.length) violations++;

    // Ensure DNFs are ranked after all finishers
    let seenDnf = false;
    let finishers = 0;
    let racePts = 0;
    sprintOrder.forEach((c, idx) => {
      if (c.position !== idx + 1) violations++;
      if (c.dnf) {
        seenDnf = true;
        totalDnfs++;
      } else {
        if (seenDnf) violations++;
        finishers++;
        if (idx < SPRINT_POINTS.length) racePts += SPRINT_POINTS[idx];
      }
    });
    const expectedPts = SPRINT_POINTS.slice(0, Math.min(8, finishers)).reduce((a, b) => a + b, 0);
    if (racePts !== expectedPts) violations++;
    totalPointsDistributed += racePts;

    // Verify finalizeRaceResults with isSprint: true applies zero two-compound penalties
    const finSprint = finalizeRaceResults(state, circuit, sprintOrder, [], grid[0].driverId, {
      wasWet: i % 5 === 0,
      isSprint: true,
    });
    if (finSprint.penaltyLogs.some((l) => l.includes('2 compostos'))) violations++;
  }

  console.log(`Sprints/ano: ${yr1Sprints.length} únicos | rodízio entre 2026→2027: ${rotated}`);
  console.log(`100 sprints executadas | violações de pontos/grid/compostos: ${violations} | pontos totais: ${totalPointsDistributed} | DNFs totais: ${totalDnfs}\n`);

  if (violations > 0) {
    throw new Error(`Falha no teste de Sprint: ${violations} violações detectadas!`);
  }
}

function test6_ErsAttackVsHarvest() {
  console.log('=== QA EXTRA 6: ERS ATACAR VS COLHER (100 CORRIDAS F1) ===');
  const f1Circuits = CIRCUITS.filter((c) => c.tiers.includes('F1'));
  let atk6LapTimeSum = 0;
  let col6LapTimeSum = 0;
  let atk6Count = 0;
  let forcedNeutralEvents = 0;
  let atkEndErsSum = 0;
  let colEndErsSum = 0;

  for (let i = 0; i < 100; i++) {
    const seed = 100000 + i * 53;
    const state = makeF1State(seed);
    const circuit = f1Circuits[i % f1Circuits.length];
    const totalLaps = getRaceLaps(circuit, 'F1');
    const playerTeam = getPlayerTeam(state);
    const { grid } = simulateQualifying(state, circuit, 'SECO', 'SEGURO', 0);

    const runFirst6 = (mode: 'ATACAR' | 'COLHER') => {
      let cars = createInitialRaceGrid(state, grid, 'SECO', 'MEDIO');
      const rng = mulberry32(seed + 123);
      let hitForced = false;
      let lapSum6 = 0;
      let dnf6 = false;
      let ersAfter6 = 80;
      let ersStart = cars.find((c) => c.isPlayer)!.ersPercent;
      for (let lap = 1; lap <= Math.min(10, totalLaps); lap++) {
        const res = simulateSingleLap({
          cars,
          lap,
          totalLaps,
          circuit,
          weather: 'SECO',
          flag: 'VERDE',
          playerPace: 'NORMAL',
          playerErsMode: mode,
          playerTeam,
          playerState: state,
          pendingPitCompound: null,
          pendingPitTimeSec: null,
          rng,
        });
        cars = res.cars;
        if (res.forcedErsNeutral) hitForced = true;
        const pCar = cars.find((c) => c.isPlayer)!;
        if (pCar.dnf) {
          if (lap <= 6) dnf6 = true;
          break;
        }
        if (lap <= 6) {
          lapSum6 += pCar.lastLapSec;
          ersAfter6 = pCar.ersPercent;
        }
      }
      return { lapSum6, dnf6, hitForced, ersAfter6, ersStart };
    };

    const rAtk = runFirst6('ATACAR');
    const rCol = runFirst6('COLHER');
    if (rAtk.ersStart !== 80) throw new Error(`ERS inicial esperado 80%, recebido ${rAtk.ersStart}%`);
    if (rAtk.hitForced) forcedNeutralEvents++;
    if (!rAtk.dnf6 && !rCol.dnf6) {
      atk6LapTimeSum += rAtk.lapSum6;
      col6LapTimeSum += rCol.lapSum6;
      atkEndErsSum += rAtk.ersAfter6;
      colEndErsSum += rCol.ersAfter6;
      atk6Count++;
    }
  }

  const avgAtk6 = atk6LapTimeSum / atk6Count;
  const avgCol6 = col6LapTimeSum / atk6Count;
  const perLapGain = (avgCol6 - avgAtk6) / 6;
  const avgAtkErs = atkEndErsSum / atk6Count;
  const avgColErs = colEndErsSum / atk6Count;

  console.log(`ERS inicial: 80% | corridas válidas (6 primeiras voltas sem DNF): ${atk6Count}/100`);
  console.log(`ATACAR (6 voltas) — tempo médio: ${avgAtk6.toFixed(3)}s | bateria após V6: ${avgAtkErs.toFixed(1)}%`);
  console.log(`COLHER (6 voltas) — tempo médio: ${avgCol6.toFixed(3)}s | bateria após V6: ${avgColErs.toFixed(1)}%`);
  console.log(`Ganho médio de ATACAR vs COLHER: ${perLapGain.toFixed(3)}s/volta | forçou NEUTRO ao zerar bateria (em 10 voltas): ${forcedNeutralEvents}/100\n`);

  if (perLapGain < 0.25 || forcedNeutralEvents < 90 || avgAtkErs > avgColErs) {
    throw new Error('Falha no teste de ERS!');
  }
}

function test7_WeatherForecastAndRadar() {
  console.log('=== QA EXTRA 7: PREVISÃO DO TEMPO COM INCERTEZA & RADAR (400 AMOSTRAS) ===');
  const f1Circuits = CIRCUITS.filter((c) => c.tiers.includes('F1'));
  let correctMatches = 0;
  let maxPct = 0;
  let maxErr = 0;
  let radarTests = 0;
  let radarHits = 0;

  for (let i = 0; i < 400; i++) {
    const circuit = f1Circuits[i % f1Circuits.length];
    const totalLaps = getRaceLaps(circuit, 'F1');
    const fc = generateWeatherForecast(circuit, totalLaps, 'SECO', 200000 + i * 19);
    if (fc.rainProbabilityPct > maxPct) maxPct = fc.rainProbabilityPct;
    const predictedRain = fc.rainPredictedLap !== null;
    if (predictedRain === fc.willActuallyRain) correctMatches++;
    if (fc.rainPredictedLap !== null && fc.rainStartLapTrue !== null) {
      const err = Math.abs(fc.rainPredictedLap - fc.rainStartLapTrue);
      if (err > maxErr) maxErr = err;
    }

    if (i < 40 && fc.rainStartLapTrue !== null) {
      radarTests++;
      const state = makeF1State(300000 + i * 11);
      const playerTeam = getPlayerTeam(state);
      const { grid } = simulateQualifying(state, circuit, 'SECO', 'SEGURO', 0);
      let cars = createInitialRaceGrid(state, grid, 'SECO', 'MEDIO');
      const rng = mulberry32(300000 + i * 17);
      let sent = false;
      for (let lap = 1; lap <= fc.rainStartLapTrue; lap++) {
        const res = simulateSingleLap({
          cars,
          lap,
          totalLaps,
          circuit,
          weather: 'SECO',
          flag: 'VERDE',
          playerPace: 'NORMAL',
          playerTeam,
          playerState: state,
          pendingPitCompound: null,
          pendingPitTimeSec: null,
          forecast: fc,
          rainWarningSent: sent,
          rng,
        });
        cars = res.cars;
        if (res.rainRadarWarning) {
          sent = true;
          const leadTime = fc.rainStartLapTrue - lap;
          if (leadTime >= 2 && leadTime <= 3) radarHits++;
        }
      }
    }
  }

  const accPct = (correctMatches / 400) * 100;
  console.log(`Acerto da previsão: ${correctMatches}/400 (${accPct.toFixed(1)}%) | prob. máxima exibida: ${maxPct}% | erro máx. janela: ±${maxErr} voltas`);
  console.log(`Alerta de radar (2–3 voltas antes): ${radarHits}/${radarTests}\n`);

  if (maxPct >= 100 || maxErr > 3 || accPct < 65 || accPct > 85 || (radarTests > 0 && radarHits !== radarTests)) {
    throw new Error('Falha no teste de previsão do tempo / radar!');
  }
}

function test8_200ContractNegotiations() {
  console.log('=== QA EXTRA 8: 200 NEGOCIAÇÕES DE CONTRATO (ACEITAÇÃO POR NÍVEL) ===');
  const levels = [0, 10, 25, 50] as const;
  const stats: Record<number, { accepted: number; counter: number; rejected: number }> = {
    0: { accepted: 0, counter: 0, rejected: 0 },
    10: { accepted: 0, counter: 0, rejected: 0 },
    25: { accepted: 0, counter: 0, rejected: 0 },
    50: { accepted: 0, counter: 0, rejected: 0 },
  };

  for (let i = 0; i < 50; i++) {
    const seed = 410000 + i * 31;
    const baseState = makeF1State(seed);
    const playerPoints = { ...baseState.driverPoints, [baseState.player.id]: 80 + (i % 180) };
    const state: CareerState = {
      ...baseState,
      driverPoints: playerPoints,
      player: {
        ...baseState.player,
        stats: {
          ...baseState.player.stats,
          popularidade: 25 + (i % 70),
          relacaoEquipe: 30 + (i % 65),
        },
      },
    };
    const offers = generateContractOffers(state);
    const offer = offers[i % offers.length];
    levels.forEach((boost) => {
      const res = evaluateContractCounter({
        state,
        baseOffer: offer,
        prevOffer: offer,
        terms: {
          salaryBoostPct: boost,
          years: Math.max(1, Math.min(3, offer.years)) as 1 | 2 | 3,
          exitClause: Boolean(offer.hasExitClause ?? offer.targetPosition <= 5),
          role: offer.role,
        },
        round: 1,
        seedOffset: i,
      });
      stats[boost][res.outcome]++;
    });
  }

  levels.forEach((lvl) => {
    const s = stats[lvl];
    const pct = ((s.accepted / 50) * 100).toFixed(1);
    console.log(
      `Salário +${String(lvl).padStart(2, ' ')}%: aceita=${s.accepted}/50 (${pct}%) | contraproposta=${s.counter}/50 | recusada=${s.rejected}/50`
    );
  });
  console.log('');

  if (stats[0].accepted <= stats[25].accepted || stats[10].accepted <= stats[50].accepted) {
    throw new Error('Falha na curva de aceitação das negociações de contrato!');
  }
}

function test9_5OwnerModeSeasons() {
  console.log('=== QA EXTRA 9: 5 TEMPORADAS DE MODO DONO + INTEGRIDADE + FALÊNCIA ===');
  let state = makeF1State(550000);
  const currentTeam = getPlayerTeam(state);
  state = {
    ...state,
    player: { ...state.player, isOwnerModeUnlocked: true, balance: 120000 },
  };
  const act = activateOwnerModeState(state, currentTeam.id);
  if (!act.ok) throw new Error(`Falha ao ativar modo dono: ${act.message}`);
  state = act.state;

  let maxViolations = 0;
  let minBudget = Infinity;
  let maxBudget = -Infinity;

  for (let yr = 0; yr < 5; yr++) {
    // Hire/swap an F1 or F2 candidate on even years, release teammate on odd years
    const owned = state.teams.find((t) => t.id === state.player.ownedTeamId)!;
    const mateSlot = owned.drivers.findIndex((id) => id !== state.player.id);
    if (yr % 2 === 0 && mateSlot >= 0) {
      const candidate = state.drivers.find(
        (d) =>
          !d.retired &&
          !d.isPlayer &&
          !owned.drivers.includes(d.id) &&
          (d.tier === 'F1' || d.tier === 'F2') &&
          !d.isFreeAgent &&
          Boolean(d.teamId) &&
          owned.budget >= Math.max(2, Math.round(d.salary / 1000))
      );
      if (candidate) {
        const hireRes = ownerHireOrSwapDriver(state, candidate.id, mateSlot);
        if (!hireRes.ok) throw new Error(`Falha contratação modo dono ano ${yr + 1}: ${hireRes.message}`);
        state = hireRes.state;
      }
    } else if (mateSlot >= 0) {
      const fireRes = ownerReleaseTeammate(state, mateSlot);
      if (!fireRes.ok) throw new Error(`Falha dispensa modo dono ano ${yr + 1}: ${fireRes.message}`);
      state = fireRes.state;
    }

    const vMid = validateCareerIntegrity(state);
    maxViolations = Math.max(maxViolations, vMid.length);

    // Upgrade staff & facility when affordable
    const stUp = ownerUpgradeStaff(state, 0);
    if (stUp.ok) state = stUp.state;
    const facUp = ownerUpgradeFacilityWithBudget(state, 'simulador');
    if (facUp.ok) state = facUp.state;

    state = {
      ...state,
      year: state.year + 1,
      ownerRdAllocation: { aero: 35, motor: 25, chassi: 20, confiabilidade: 10, pneus: 10 },
    };
    const estConstructorPos = 3 + (yr % 5);
    state = settleOwnerSeasonFinances(state, estConstructorPos);

    const teamAfter = state.teams.find((t) => t.id === (state.player.ownedTeamId ?? currentTeam.id))!;
    if (!Number.isFinite(teamAfter.budget)) throw new Error('Orçamento NaN/Infinito no modo dono!');
    minBudget = Math.min(minBudget, teamAfter.budget);
    maxBudget = Math.max(maxBudget, teamAfter.budget);

    const vEnd = validateCareerIntegrity(state);
    maxViolations = Math.max(maxViolations, vEnd.length);
  }

  // Verify 2 consecutive negative years trigger forced sale (back to driver-only, no crash)
  const bankruptTeamId = state.player.ownedTeamId ?? currentTeam.id;
  let bState: CareerState = {
    ...state,
    ownerNegativeBudgetYears: 1,
    teams: state.teams.map((t) => (t.id === bankruptTeamId ? { ...t, budget: -50 } : t)),
  };
  bState = settleOwnerSeasonFinances({ ...bState, year: bState.year + 1 }, 10);
  const soldOk = !bState.player.isTeamOwner && !bState.player.ownedTeamId;
  const bViolations = validateCareerIntegrity(bState).length;
  maxViolations = Math.max(maxViolations, bViolations);

  console.log(`5 temporadas concluídas | violações de integridade: ${maxViolations}`);
  console.log(`Faixa de caixa (5 temp): US$ ${minBudget.toFixed(1)}M → US$ ${maxBudget.toFixed(1)}M`);
  console.log(`Falência (2 anos negativos → volta a só piloto): ${soldOk} | violações pós-venda: ${bViolations}\n`);

  if (maxViolations > 0 || !soldOk || maxBudget > 450 || minBudget < -80) {
    throw new Error('Falha no teste do Modo Dono!');
  }
}

function test10_TeamSwapOrders() {
  console.log('=== QA EXTRA 10: ORDEM DE EQUIPE (TROCA COM CONSEQUÊNCIA) ===');
  let highAccept = 0;
  let lowAccept = 0;
  for (let i = 0; i < 100; i++) {
    if (evaluateTeamSwapOrder({ teammateRel: 85, isOwner: true, seed: 7000 + i }).accepted) highAccept++;
    if (evaluateTeamSwapOrder({ teammateRel: 20, isOwner: false, seed: 7000 + i }).accepted) lowAccept++;
  }
  console.log(`Relação alta (85) + Dono: ${highAccept}/100 aceitam | Relação baixa (20): ${lowAccept}/100 aceitam\n`);
  if (highAccept <= lowAccept + 20) {
    throw new Error('Falha no teste de ordem de equipe!');
  }
}

function test11_ExperimentalModesIsolation() {
  console.log('=== QA EXTRA 11: MODOS EXPERIMENTAIS & ISOLAMENTO DE SAVE ===');

  // Install clean in-memory localStorage mock preserving/restoring any prior global
  const store = new Map<string, string>();
  const prevLS = (globalThis as { localStorage?: Storage }).localStorage;
  const mockLS: Storage = {
    get length() { return store.size; },
    clear: () => store.clear(),
    getItem: (k: string) => store.get(k) ?? null,
    key: (i: number) => Array.from(store.keys())[i] ?? null,
    removeItem: (k: string) => { store.delete(k); },
    setItem: (k: string, v: string) => { store.set(k, String(v)); },
  };
  (globalThis as { localStorage?: Storage }).localStorage = mockLS;

  try {
    // 1. Seed a real career save slot and snapshot it strictly
    const career = createNewCareer({
      name: 'Piloto Protegido',
      number: 77,
      nationality: 'Brasil',
      flag: '🇧🇷',
      personality: 'Equilibrado',
      helmet: DEFAULT_HELMET,
      difficulty: 'Piloto',
      ironman: false,
      saveSlotId: 'slot_1',
      seed: 12345,
    });
    const saveRes = saveCareerState(career);
    if (!saveRes.ok) throw new Error(`Falha ao criar save inicial de teste: ${saveRes.error}`);
    const beforeSlots = mockLS.getItem('f1_apex_slot_v1_slot_1');
    const beforeMeta = mockLS.getItem('f1_apex_slot_meta_v1');
    const beforeActive = mockLS.getItem('f1_apex_active_slot_v1');
    if (!beforeSlots || !beforeMeta || !beforeActive) throw new Error('Snapshot inicial do save está vazio!');

    // 2. Verify >= 12 historical scenarios build and simulate cleanly
    if (HISTORICAL_SCENARIOS.length < 12) {
      throw new Error(`Esperava >= 12 cenários, encontrou ${HISTORICAL_SCENARIOS.length}`);
    }
    if (EXPERIMENTAL_ACHIEVEMENTS.length !== 3) {
      throw new Error(`Esperava 3 conquistas experimentais, encontrou ${EXPERIMENTAL_ACHIEVEMENTS.length}`);
    }

    let scenariosOk = 0;
    for (const sc of HISTORICAL_SCENARIOS) {
      const circuit = CIRCUITS.find((c) => c.id === sc.circuitId);
      if (!circuit) throw new Error(`Circuito inválido no cenário ${sc.id}: ${sc.circuitId}`);
      const built = buildStandaloneCareerState({
        mode: 'challenge',
        title: sc.title,
        subtitle: sc.subtitle,
        seed: 700 + scenariosOk * 19,
        tier: sc.tier,
        teamId: sc.teamId,
        circuit,
        difficulty: sc.difficulty,
        startPos: sc.startPos,
        totalLaps: sc.totalLaps,
        initialWeather: sc.initialWeather,
        initialCompound: sc.initialCompound,
        initialTyreHealth: sc.initialTyreHealth,
        initialGapToLeaderSec: sc.initialGapToLeaderSec,
        scriptedRainLap: sc.scriptedRainLap,
        scriptedScLap: sc.scriptedScLap,
        scenario: sc,
      });
      const pStart = built.cars.find((c) => c.isPlayer)!;
      if (pStart.position !== sc.startPos) {
        throw new Error(`Cenário ${sc.id}: largada esperada P${sc.startPos}, veio P${pStart.position}`);
      }
      let cars = built.cars;
      let weather = sc.initialWeather;
      let flag: 'VERDE' | 'AMARELA' | 'VSC' | 'SC' | 'VERMELHA' = 'VERDE';
      let wasWet = weather !== 'SECO';
      let hadRed = false;
      const rng = mulberry32(9000 + scenariosOk * 37);
      for (let lap = 1; lap <= sc.totalLaps; lap++) {
        if (sc.scriptedRainLap === lap && weather === 'SECO') { weather = 'GAROA'; wasWet = true; }
        if (sc.scriptedScLap === lap && flag === 'VERDE') { flag = 'SC'; }
        const step = simulateSingleLap({
          cars,
          lap,
          totalLaps: sc.totalLaps,
          circuit,
          weather,
          flag,
          playerPace: 'NORMAL',
          playerErsMode: 'NEUTRO',
          playerTeam: built.team,
          playerState: built.state,
          pendingPitCompound: null,
          pendingPitTimeSec: null,
          wasWetSoFar: wasWet,
          hadRedFlagSoFar: hadRed,
          rng,
        });
        cars = step.cars;
        weather = step.newWeather;
        flag = step.newFlag;
        if (weather !== 'SECO') wasWet = true;
        if (flag === 'VERMELHA') hadRed = true;
      }
      const fin = finalizeRaceResults(built.state, circuit, cars, [], cars[0].driverId, { wasWet, hadRedFlag: hadRed });
      const pEnd = fin.finalOrder.find((c) => c.isPlayer)!;
      recordScenarioResult(sc, pEnd.position, pEnd.dnf, wasWet);
      scenariosOk++;
    }

    // 3. Verify Daily Race determinism, 1 official attempt/day, and consecutive streak
    const d1a = getDailyRaceConfig('2026-12-18');
    const d1b = getDailyRaceConfig('2026-12-18');
    const deterministic =
      d1a.seed === d1b.seed &&
      d1a.circuit.id === d1b.circuit.id &&
      d1a.teamId === d1b.teamId &&
      d1a.startPos === d1b.startPos &&
      d1a.totalLaps === d1b.totalLaps &&
      d1a.initialWeather === d1b.initialWeather;
    if (!deterministic) throw new Error('Seed diária não é determinística!');

    const rDay1Official = recordDailyOfficialResult({
      dateKey: '2026-12-18',
      circuitId: d1a.circuit.id,
      gpName: d1a.circuit.gpName,
      teamName: 'Ferrari',
      finishPos: 3,
      dnf: false,
      weather: d1a.initialWeather,
    });
    const rDay1Practice = recordDailyOfficialResult({
      dateKey: '2026-12-18',
      circuitId: d1a.circuit.id,
      gpName: d1a.circuit.gpName,
      teamName: 'Ferrari',
      finishPos: 1,
      dnf: false,
      weather: d1a.initialWeather,
    });
    const rDay2Official = recordDailyOfficialResult({
      dateKey: '2026-12-19',
      circuitId: d1a.circuit.id,
      gpName: d1a.circuit.gpName,
      teamName: 'McLaren',
      finishPos: 2,
      dnf: false,
      weather: d1a.initialWeather,
    });
    if (!rDay1Official.saved || rDay1Practice.saved || !rDay2Official.saved || rDay2Official.progress.streak !== 2) {
      throw new Error('Falha nas regras de tentativa oficial / treino / sequência da Corrida do Dia!');
    }

    // 4. Verify Sandbox race execution and isolated stats
    const sbCircuit = CIRCUITS.find((c) => c.id === 'monza')!;
    const sbBuilt = buildStandaloneCareerState({
      mode: 'sandbox',
      title: 'Sandbox QA',
      subtitle: 'Teste',
      seed: 55555,
      tier: 'F1',
      teamId: 'f1_redbull',
      circuit: sbCircuit,
      difficulty: 'Piloto',
      startPos: 5,
      totalLaps: 6,
      initialWeather: 'SECO',
      initialCompound: 'MACIO',
    });
    let sbCars = sbBuilt.cars;
    const sbRng = mulberry32(55556);
    for (let lap = 1; lap <= 6; lap++) {
      sbCars = simulateSingleLap({
        cars: sbCars,
        lap,
        totalLaps: 6,
        circuit: sbCircuit,
        weather: 'SECO',
        flag: 'VERDE',
        playerPace: 'NORMAL',
        playerErsMode: 'NEUTRO',
        playerTeam: sbBuilt.team,
        playerState: sbBuilt.state,
        pendingPitCompound: null,
        pendingPitTimeSec: null,
        rng: sbRng,
      }).cars;
    }
    const sbFin = finalizeRaceResults(sbBuilt.state, sbCircuit, sbCars, [], sbCars[0].driverId);
    const sbPlayer = sbFin.finalOrder.find((c) => c.isPlayer)!;
    const sbStats = recordSandboxResult(sbPlayer.position, sbPlayer.dnf, false);
    if (sbStats.racesCompleted !== 1) throw new Error('Stats de sandbox não gravaram!');

    // 5. STRICT ISOLATION PROOF: career save JSON must be byte-for-byte identical
    const afterSlots = mockLS.getItem('f1_apex_slot_v1_slot_1');
    const afterMeta = mockLS.getItem('f1_apex_slot_meta_v1');
    const afterActive = mockLS.getItem('f1_apex_active_slot_v1');
    const slotsIdentical = beforeSlots === afterSlots && beforeMeta === afterMeta;
    const activeIdentical = beforeActive === afterActive;

    console.log(`Cenários históricos validados: ${scenariosOk}/${HISTORICAL_SCENARIOS.length}`);
    console.log(`Corrida do Dia: determinística=${deterministic} | 1ª oficial=${rDay1Official.saved} | 2ª treino bloqueada=${!rDay1Practice.saved} | streak=${rDay2Official.progress.streak}`);
    console.log(`Sandbox: corrida executada (P${sbPlayer.position}) | conquistas exp.: ${EXPERIMENTAL_ACHIEVEMENTS.length}`);
    console.log(`PROVA DE ISOLAMENTO: slots idênticos=${slotsIdentical} | slot ativo idêntico=${activeIdentical}\n`);

    if (!slotsIdentical || !activeIdentical) {
      throw new Error('VIOLAÇÃO DE ISOLAMENTO: modos experimentais alteraram o save de carreira!');
    }
  } finally {
    if (prevLS !== undefined) {
      (globalThis as { localStorage?: Storage }).localStorage = prevLS;
    } else {
      delete (globalThis as { localStorage?: Storage }).localStorage;
    }
  }
}

function test12_LiveryGarageAndOldSaveMigration() {
  console.log('=== QA EXTRA 12: GARAGEM 2.5D, PINTURA & MIGRAÇÃO DE SAVE ANTIGO ===');
  const base = makeF1State(20261218);
  const team = getPlayerTeam(base);

  // Simulate legacy save: no player.livery, legacy helmet pattern ('arrow'), no visorStyle/number
  const legacySave: CareerState = {
    ...base,
    saveVersion: 1,
    player: {
      ...base.player,
      livery: undefined,
      helmet: {
        primary: '#E10600',
        secondary: '#FACC15',
        visor: '#38BDF8',
        pattern: 'arrow',
      },
    },
  };

  const migrated = migrateCareerState(legacySave);
  const fallbackLivery = resolvePlayerLivery(migrated.player, team);
  const officialLivery = getDefaultTeamLivery(team, migrated.player.number, migrated.player.surname);

  const defaultMatchesTeam =
    fallbackLivery.primaryColor === team.primaryColor &&
    fallbackLivery.secondaryColor === team.secondaryColor &&
    fallbackLivery.finish === 'brilhante' &&
    fallbackLivery.pattern === officialLivery.pattern;

  const helmetMigratedOk =
    migrated.player.helmet.pattern === 'arrow' &&
    migrated.player.helmet.visorStyle === 'espelhada' &&
    migrated.player.helmet.number === migrated.player.number;

  // Custom player livery must differ from teammate official livery
  const customState: CareerState = {
    ...migrated,
    player: {
      ...migrated.player,
      livery: {
        primaryColor: '#A855F7',
        secondaryColor: '#FACC15',
        pattern: 'carbono',
        wheelColor: '#27F4D2',
        finish: 'cromado',
        carNumber: 99,
        driverSurname: 'SENNA',
        unlockedCarbon: true,
        unlockedChrome: true,
      },
    },
  };
  const customResolved = resolvePlayerLivery(customState.player, team);
  const teammateOfficial = getDefaultTeamLivery(team, 2, 'MATE');
  const differsFromTeammate =
    customResolved.primaryColor !== teammateOfficial.primaryColor &&
    customResolved.pattern === 'carbono' &&
    customResolved.finish === 'cromado';

  const cost10M = getSpecialLiveryCostK(10000); // 1% = 100k
  const costZero = getSpecialLiveryCostK(0); // Kart floor = 5k
  const paletteCount = CURATED_LIVERY_COLORS.length;
  const integrityViolations = validateCareerIntegrity(customState).length;

  console.log(`Paleta curada: ${paletteCount} cores (esperado 24)`);
  console.log(`Custo especial (1% salário): US$ 10M → US$ ${cost10M}k | US$ 0 → US$ ${costZero}k`);
  console.log(`Save antigo → pintura padrão equipe: ${defaultMatchesTeam} | capacete legado ok: ${helmetMigratedOk}`);
  console.log(`Pintura personalizada ≠ companheiro oficial: ${differsFromTeammate} | violações integridade: ${integrityViolations}\n`);

  if (
    paletteCount !== 24 ||
    cost10M !== 100 ||
    costZero !== 5 ||
    !defaultMatchesTeam ||
    !helmetMigratedOk ||
    !differsFromTeammate ||
    integrityViolations > 0
  ) {
    throw new Error('Falha no teste de Garagem 2.5D / Pintura / Migração!');
  }
}

function test13_InterruptCapAndFairSimulation() {
  console.log('=== QA EXTRA 13: TETO DE INTERRUPÇÕES (100 F1) & SIMULAÇÃO JUSTA (100 vs 100) ===');
  const f1Circuits = CIRCUITS.filter((c) => c.tiers.includes('F1'));
  if (f1Circuits.length === 0) throw new Error('Nenhum circuito de F1 encontrado!');

  // Part A: 100 F1 races verifying <= 3 blocking interruptions, >= 4 laps apart, no generic pace radio
  let totalInterrupts = 0;
  let maxInterrupts = 0;
  let totalDuels = 0;
  let totalRuleRadios = 0;
  let totalToasts = 0;
  let violations = 0;

  for (let i = 0; i < 100; i++) {
    const seed = 1000 + i * 37;
    const state = makeF1State(seed);
    const circuit = f1Circuits[i % f1Circuits.length];
    const team = getPlayerTeam(state);
    const totalLaps = getRaceLaps(circuit, 'F1');
    const { grid } = simulateQualifying(state, circuit, 'SECO', 'SEGURO', 0);
    let cars = createInitialRaceGrid(state, grid, 'SECO', 'MEDIO');
    let weather: WeatherCondition = 'SECO';
    let flag: FlagState = 'VERDE';
    let wasWet = false;
    let hadRedFlag = false;
    let warnedTwoCompound = false;
    let interruptsUsed = 0;
    let lastInterruptLap = -999;
    const rng = mulberry32(seed + 4219);
    const interruptLaps: number[] = [];

    for (let lap = 1; lap <= totalLaps; lap++) {
      const res = simulateSingleLap({
        cars,
        lap,
        totalLaps,
        circuit,
        weather,
        flag,
        playerPace: 'NORMAL',
        playerErsMode: 'NEUTRO',
        playerTeam: team,
        playerState: state,
        pendingPitCompound: null,
        pendingPitTimeSec: null,
        warnedTwoCompound,
        wasWetSoFar: wasWet,
        hadRedFlagSoFar: hadRedFlag,
        interruptsUsed,
        lastInterruptLap,
        rng,
      });

      if (res.toast) totalToasts++;
      if (res.duel || res.radio) {
        if (interruptsUsed > 0 && lap - lastInterruptLap < MIN_INTERRUPT_LAP_GAP) {
          console.error(`VIOLAÇÃO intervalo < ${MIN_INTERRUPT_LAP_GAP} voltas: corrida ${i}, volta ${lap} (anterior ${lastInterruptLap})`);
          violations++;
        }
        if (res.radio) {
          if (!res.radio.id.startsWith('radio_two_compound_')) {
            console.error(`VIOLAÇÃO rádio bloqueante inesperado: ${res.radio.id} (${res.radio.message})`);
            violations++;
          }
          totalRuleRadios++;
          warnedTwoCompound = true;
        }
        if (res.duel) totalDuels++;
        interruptsUsed++;
        lastInterruptLap = lap;
        interruptLaps.push(lap);
      }

      cars = res.cars;
      weather = res.newWeather;
      flag = res.newFlag;
      if (weather !== 'SECO') wasWet = true;
      if (flag === 'VERMELHA') hadRedFlag = true;
    }

    totalInterrupts += interruptsUsed;
    if (interruptsUsed > maxInterrupts) maxInterrupts = interruptsUsed;
    if (interruptsUsed > MAX_INTERRUPTS_PER_RACE) {
      console.error(`VIOLAÇÃO teto > ${MAX_INTERRUPTS_PER_RACE}: corrida ${i} teve ${interruptsUsed} (${interruptLaps.join(',')})`);
      violations++;
    }
  }

  const avgInterrupts = totalInterrupts / 100;
  console.log(
    `Interrupções (100 corridas F1): média=${avgInterrupts.toFixed(2)} max=${maxInterrupts} (duelos=${(totalDuels / 100).toFixed(2)}, alerta 2 compostos=${(totalRuleRadios / 100).toFixed(2)}, toasts não bloqueantes=${(totalToasts / 100).toFixed(2)})`
  );

  // Part B: 100 simulated races (simulateFullRaceFair) vs 100 auto-AI played races (same engine & seeds)
  let simFinishSum = 0;
  let aiFinishSum = 0;
  let simDnfs = 0;
  let aiDnfs = 0;

  for (let i = 0; i < 100; i++) {
    const seed = 7000 + i * 53;
    const state = makeF1State(seed);
    const circuit = f1Circuits[i % f1Circuits.length];
    const team = getPlayerTeam(state);
    const totalLaps = getRaceLaps(circuit, 'F1');
    const { grid } = simulateQualifying(state, circuit, 'SECO', 'SEGURO', 0);

    const sim = simulateFullRaceFair({
      state,
      circuit,
      grid,
      weather: 'SECO',
      startingCompound: 'MEDIO',
      seed,
    });

    if (!sim.result.simulated || sim.summaryLines.length !== 3) {
      console.error(`VIOLAÇÃO resultado simulado inválido na corrida ${i}`);
      violations++;
    }
    simFinishSum += sim.result.finishPos;
    if (sim.result.dnf) simDnfs++;

    // Exact same engine run via auto-AI loop with same seed/grid
    const rng = mulberry32(seed);
    let cars = createInitialRaceGrid(state, grid, 'SECO', 'MEDIO');
    let weather: WeatherCondition = 'SECO';
    let flag: FlagState = 'VERDE';
    let wasWet = false;
    let hadRedFlag = false;
    let minTyre = 100;
    const lapHistory: { lap: number; positions: Record<string, number> }[] = [];
    for (let l = 1; l <= totalLaps; l++) {
      const pCar = cars.find((c) => c.isPlayer);
      let pitCmp: TireCompound | null = null;
      let pitSec: number | null = null;
      if (pCar && !pCar.dnf && flag !== 'VERMELHA' && l < totalLaps - 1) {
        const isDry = weather === 'SECO' || weather === 'SECANDO';
        const wrongTires =
          (weather === 'CHUVA_FORTE' && pCar.compound !== 'CHUVA') ||
          (weather === 'GAROA' && pCar.compound !== 'INTER' && pCar.compound !== 'CHUVA') ||
          (isDry && (pCar.compound === 'INTER' || pCar.compound === 'CHUVA'));
        const dryUsed = new Set<TireCompound>(
          (pCar.compoundsUsed ?? [pCar.compound]).filter((cmp) => cmp === 'MACIO' || cmp === 'MEDIO' || cmp === 'DURO')
        );
        const plannedTwo = isDry && dryUsed.size < 2 && l >= Math.round(totalLaps * 0.52) && pCar.pitStops === 0;
        if (wrongTires || pCar.tyreHealth < 38 || (flag === 'SC' && pCar.tyreHealth < 65 && pCar.pitStops === 0) || plannedTwo) {
          const remaining = totalLaps - l;
          if (weather === 'CHUVA_FORTE') pitCmp = 'CHUVA';
          else if (weather === 'GAROA') pitCmp = 'INTER';
          else {
            const unusedDry = (['MACIO', 'MEDIO', 'DURO'] as TireCompound[]).filter((cmp) => !dryUsed.has(cmp));
            const pool = unusedDry.length > 0 ? unusedDry : (['MACIO', 'MEDIO', 'DURO'] as TireCompound[]);
            if (remaining <= 9 && pool.includes('MACIO')) pitCmp = 'MACIO';
            else if (remaining <= 16 && pool.includes('MEDIO')) pitCmp = 'MEDIO';
            else if (pool.includes('DURO')) pitCmp = 'DURO';
            else pitCmp = pool[0];
          }
          pitSec = 2.4;
        }
      }
      const res = simulateSingleLap({
        cars,
        lap: l,
        totalLaps,
        circuit,
        weather,
        flag,
        playerPace: 'NORMAL',
        playerErsMode: 'NEUTRO',
        playerTeam: team,
        playerState: state,
        pendingPitCompound: pitCmp,
        pendingPitTimeSec: pitSec,
        rainWarningSent: true,
        warnedTwoCompound: true,
        wasWetSoFar: wasWet,
        hadRedFlagSoFar: hadRedFlag,
        rng,
      });
      cars = res.cars;
      weather = res.newWeather;
      flag = res.newFlag;
      if (weather !== 'SECO') wasWet = true;
      if (flag === 'VERMELHA') hadRedFlag = true;
      const updP = cars.find((c) => c.isPlayer);
      if (updP) minTyre = Math.min(minTyre, updP.tyreHealth);
      const posRecord: Record<string, number> = {};
      cars.forEach((c) => { posRecord[c.driverId] = c.position; });
      lapHistory.push({ lap: l, positions: posRecord });
    }
    const ai = finalizeRaceResults(state, circuit, cars, lapHistory, grid[0]?.driverId ?? state.player.id, {
      wasWet,
      hadRedFlag,
      minTyreHealth: minTyre,
    });
    aiFinishSum += ai.result.finishPos;
    if (ai.result.dnf) aiDnfs++;

    // Exact 70% XP & RP check on first 10 races
    if (i < 10) {
      const fullRes = { ...sim.result, simulated: false };
      const simRes = { ...sim.result, simulated: true };
      const fullXp = getRaceXpGain(state, fullRes);
      const simXp = getRaceXpGain(state, simRes);
      const fullRp = getRaceRpGain(state, fullRes);
      const simRp = getRaceRpGain(state, simRes);
      if (simXp !== Math.round(fullXp * 0.7) || simRp !== Math.round(fullRp * 0.7)) {
        console.error(`VIOLAÇÃO XP/RP 70% na corrida ${i}: xp ${simXp}/${fullXp}, rp ${simRp}/${fullRp}`);
        violations++;
      }
    }
  }

  // Explicit XP/RP matrix check (P1, P5, P12, DNF) + Verstappen flag + integrity
  const sampleState = makeF1State(12345);
  const sampleCircuit = f1Circuits[0];
  const sampleBase = {
    year: sampleState.year,
    round: 1,
    circuitId: sampleCircuit.id,
    circuitName: sampleCircuit.name,
    gpName: sampleCircuit.gpName,
    tier: 'F1' as const,
    gridPos: 6,
    points: 25,
    fastestLap: false,
    pole: false,
    dnf: false,
    weather: 'SECO' as const,
    pitStops: 1,
    teamId: getPlayerTeam(sampleState).id,
    podium: [] as { driverId: string; name: string; teamId: string; color: string; pos: number }[],
  };
  for (const row of [
    { finishPos: 1, points: 25, dnf: false, label: 'P1' },
    { finishPos: 5, points: 10, dnf: false, label: 'P5' },
    { finishPos: 12, points: 0, dnf: false, label: 'P12' },
    { finishPos: 20, points: 0, dnf: true, label: 'DNF' },
  ]) {
    const rFull = { ...sampleBase, finishPos: row.finishPos, points: row.points, dnf: row.dnf, simulated: false };
    const rSim = { ...sampleBase, finishPos: row.finishPos, points: row.points, dnf: row.dnf, simulated: true };
    const xpFull = getRaceXpGain(sampleState, rFull);
    const xpSim = getRaceXpGain(sampleState, rSim);
    const rpFull = getRaceRpGain(sampleState, rFull);
    const rpSim = getRaceRpGain(sampleState, rSim);
    if (xpSim !== Math.round(xpFull * 0.7) || rpSim !== Math.round(rpFull * 0.7)) {
      console.error(`VIOLAÇÃO matriz ${row.label}: XP ${xpSim}/${xpFull}, RP ${rpSim}/${rpFull}`);
      violations++;
    }
  }

  const integrityViolations = validateCareerIntegrity(sampleState).length;
  const ver = sampleState.drivers.find((d) => d.surname === 'Verstappen' || d.name.includes('Verstappen'));
  const verFlagOk = ver ? ver.flag === '\u{1F1F3}\u{1F1F1}' : true;
  if (integrityViolations > 0) violations += integrityViolations;
  if (!verFlagOk) {
    console.error(`VIOLAÇÃO bandeira Verstappen: ${ver?.flag}`);
    violations++;
  }

  const avgSimPos = simFinishSum / 100;
  const avgAiPos = aiFinishSum / 100;
  const posDiff = avgSimPos - avgAiPos;

  console.log(`Simulado vs Pilotando (100 cada): pos média sim=${avgSimPos.toFixed(2)} (DNF=${simDnfs}) | piloto=${avgAiPos.toFixed(2)} (DNF=${aiDnfs}) | sim−piloto=${posDiff >= 0 ? '+' : ''}${posDiff.toFixed(2)}`);
  console.log(`XP/RP 70% exatos (P1/P5/P12/DNF + amostra): OK | violações integridade=${integrityViolations} | bandeira Verstappen=${ver?.flag ?? 'N/A'}\n`);

  if (violations > 0 || Math.abs(posDiff) > 1.5) {
    throw new Error(`Falha no QA Extra 13: violations=${violations}, sim=${avgSimPos.toFixed(2)}, piloto=${avgAiPos.toFixed(2)}, diff=${posDiff.toFixed(2)}`);
  }
}

function test14_KartZeroLeakage() {
  console.log('=== QA EXTRA 14: Kart Zero Vazamento (100 corridas) ===');
  let leaks = 0;
  const bannedLog = /\b(ers|drs|safety car|vsc|pit stop|box|unidade de pot[eê]ncia|asa m[oó]vel|dois compostos)\b/i;

  for (let i = 0; i < 100; i++) {
    const state = createNewCareer({
      name: `Kart Kid ${i}`,
      number: (i % 90) + 1,
      nationality: 'Brasil',
      flag: '🇧🇷',
      personality: 'Equilibrado',
      helmet: DEFAULT_HELMET,
      difficulty: 'Piloto',
      ironman: false,
      saveSlotId: 'slot_kart_qa',
      seed: 40000 + i * 31,
    });
    const circuit = CIRCUITS.find((c) => c.id === state.calendar[i % state.calendar.length]) ?? CIRCUITS[0];
    const team = getPlayerTeam(state);
    const totalLaps = getRaceLaps(circuit, 'KART');
    const rng = mulberry32(40000 + i * 31);
    const grid = simulateQualifying(state, circuit, 'SECO', 'SEGURO', 0).grid;
    let cars = createInitialRaceGrid(state, grid, 'SECO', 'MEDIO');
    let weather: 'SECO' | 'GAROA' | 'CHUVA_FORTE' | 'SECANDO' = 'SECO';
    let flag: 'VERDE' | 'AMARELA' | 'VSC' | 'SC' | 'VERMELHA' = 'VERDE';

    for (let l = 1; l <= totalLaps; l++) {
      const res = simulateSingleLap({
        cars,
        lap: l,
        totalLaps,
        circuit,
        weather,
        flag,
        playerPace: 'NORMAL',
        playerErsMode: 'ATACAR',
        playerTeam: team,
        playerState: state,
        pendingPitCompound: 'MACIO',
        pendingPitTimeSec: 2.2,
        rainWarningSent: false,
        warnedTwoCompound: false,
        wasWetSoFar: weather !== 'SECO',
        hadRedFlagSoFar: false,
        rng,
      });
      cars = res.cars;
      weather = res.newWeather;
      flag = res.newFlag;

      if (flag === 'SC' || flag === 'VSC' || flag === 'VERMELHA') {
        console.error(`VAZAMENTO bandeira ${flag} no Kart (corrida ${i}, volta ${l})`);
        leaks++;
      }
      if (cars.some((c) => c.pitStops > 0 || c.inPit)) {
        console.error(`VAZAMENTO pit stop no Kart (corrida ${i}, volta ${l})`);
        leaks++;
      }
      if (cars.some((c) => c.drsActive)) {
        console.error(`VAZAMENTO DRS no Kart (corrida ${i}, volta ${l})`);
        leaks++;
      }
      const pCar = cars.find((c) => c.isPlayer);
      if (pCar && pCar.ersPercent > 0) {
        console.error(`VAZAMENTO ERS (${pCar.ersPercent}%) no Kart`);
        leaks++;
      }
      if (cars.some((c) => c.dnf && /unidade de pot/i.test(c.dnfReason ?? ''))) {
        console.error(`VAZAMENTO DNF unidade de potência no Kart`);
        leaks++;
      }
      for (const ln of res.eventsLog) {
        if (bannedLog.test(ln)) {
          console.error(`VAZAMENTO texto no Kart: ${ln}`);
          leaks++;
        }
      }
      if (res.toast && bannedLog.test(res.toast.message)) {
        console.error(`VAZAMENTO toast no Kart: ${res.toast.message}`);
        leaks++;
      }
      if (res.radio && bannedLog.test(res.radio.message)) {
        console.error(`VAZAMENTO radio no Kart: ${res.radio.message}`);
        leaks++;
      }
      if (res.duel && bannedLog.test(res.duel.description)) {
        console.error(`VAZAMENTO duelo no Kart: ${res.duel.description}`);
        leaks++;
      }
    }

    // Check radio lines never praise a bad start
    const badStartRadio = pickEngineerRadioLine(
      'largada',
      70,
      { rank: 10, round: 1, totalRounds: 8 },
      mulberry32(99 + i),
      { tier: 'KART', posDelta: -4 }
    );
    if (/boa largada|ótima largada|excelente largada|brilhante/i.test(badStartRadio.line)) {
      console.error(`VAZAMENTO elogio falso após perder 4 posições: ${badStartRadio.line}`);
      leaks++;
    }
  }

  console.log(`Kart 100 corridas: vazamentos=${leaks} (0 SC/VSC/Vermelha, 0 pit, 0 DRS, 0 ERS, 0 UP, 0 elogio falso)\n`);
  if (leaks > 0) {
    throw new Error(`Falha no QA Extra 14: ${leaks} vazamento(s) no Kart!`);
  }
}

function test15_UniqueGridAbbreviations() {
  console.log('=== QA EXTRA 15: Siglas Únicas em 100 Grids ===');
  const tiers: ('KART' | 'F4' | 'F3' | 'F2' | 'F1')[] = ['KART', 'F4', 'F3', 'F2', 'F1'];
  let dupGrids = 0;

  for (let i = 0; i < 100; i++) {
    const tier = tiers[i % tiers.length];
    const base = createNewCareer({
      name: `Piloto ${i}`,
      number: (i % 80) + 2,
      nationality: 'Brasil',
      flag: '🇧🇷',
      personality: 'Estrategico',
      helmet: DEFAULT_HELMET,
      difficulty: 'Piloto',
      ironman: false,
      saveSlotId: 'slot_abbr',
      seed: 55000 + i * 17,
    });
    const team = base.teams.find((t) => t.tier === tier) ?? base.teams[0];
    const state = { ...base, tier, player: { ...base.player, teamId: team.id } };
    const circuit = CIRCUITS[i % CIRCUITS.length];
    const grid = simulateQualifying(state, circuit, 'SECO', 'SEGURO', 0).grid;
    const cars = createInitialRaceGrid(state, grid, 'SECO', 'MEDIO');
    const abbrs = cars.map((c) => c.abbr);
    const uniqueCount = new Set(abbrs).size;
    if (uniqueCount !== cars.length) {
      console.error(`SIGLA DUPLICADA no grid ${i} (${tier}): ${abbrs.join(', ')}`);
      dupGrids++;
    }
  }

  console.log(`Grids testados: 100 | grids com sigla duplicada: ${dupGrids}\n`);
  if (dupGrids > 0) {
    throw new Error(`Falha no QA Extra 15: ${dupGrids} grid(s) com sigla duplicada!`);
  }
}

function test16_SimWorseThanDrivingWell() {
  console.log('=== QA EXTRA 16: Simular vs Pilotar Bem (100 corridas F1) ===');
  const f1Circuits = CIRCUITS.filter((c) => c.tiers.includes('F1'));
  let simSum = 0;
  let driveSum = 0;

  for (let i = 0; i < 100; i++) {
    const state = makeF1State(60000 + i * 29);
    const team = getPlayerTeam(state);
    const circuit = f1Circuits[i % f1Circuits.length];
    const totalLaps = getRaceLaps(circuit, 'F1');
    const forecast = generateWeatherForecast(circuit, totalLaps, 'SECO', 60500 + i * 13);
    const grid = simulateQualifying(state, circuit, 'SECO', 'SEGURO', 0).grid;

    const sim = simulateFullRaceFair({
      state,
      circuit,
      grid,
      weather: 'SECO',
      startingCompound: 'MEDIO',
      forecast,
      seed: 62000 + i * 17,
    });
    simSum += sim.result.finishPos;

    // Active smart driver: sweet-spot setup + strategic ERS/pace + pit stops
    const rng = mulberry32(62000 + i * 17);
    const idealSetup = getIdealSetupForCircuit(circuit);
    let cars = createInitialRaceGrid(state, grid, 'SECO', 'MEDIO');
    let weather: 'SECO' | 'GAROA' | 'CHUVA_FORTE' | 'SECANDO' = 'SECO';
    let flag: 'VERDE' | 'AMARELA' | 'VSC' | 'SC' | 'VERMELHA' = 'VERDE';
    for (let l = 1; l <= totalLaps; l++) {
      const pCar = cars.find((c) => c.isPlayer);
      let pitCmp: TireCompound | null = null;
      let pitSec: number | null = null;
      if (pCar && !pCar.dnf && flag !== 'VERMELHA' && l < totalLaps - 1) {
        const isDry = weather === 'SECO' || weather === 'SECANDO';
        const dryUsed = new Set<TireCompound>(
          (pCar.compoundsUsed ?? [pCar.compound]).filter((cmp) => cmp === 'MACIO' || cmp === 'MEDIO' || cmp === 'DURO')
        );
        const needTwo = isDry && dryUsed.size < 2 && l >= Math.round(totalLaps * 0.5) && pCar.pitStops === 0;
        if (pCar.tyreHealth < 40 || (flag === 'SC' && pCar.tyreHealth < 70 && pCar.pitStops === 0) || needTwo) {
          pitCmp = weather === 'CHUVA_FORTE' ? 'CHUVA' : weather === 'GAROA' ? 'INTER' : dryUsed.has('DURO') ? 'MACIO' : 'DURO';
          pitSec = 2.15;
        }
      }
      const ersMode = pCar && pCar.ersPercent > 50 ? 'ATACAR' : pCar && pCar.ersPercent < 25 ? 'COLHER' : 'NEUTRO';
      const pace = pCar && pCar.tyreHealth > 60 ? 'ATACAR' : pCar && pCar.tyreHealth < 35 ? 'POUPAR' : 'NORMAL';
      const res = simulateSingleLap({
        cars,
        lap: l,
        totalLaps,
        circuit,
        weather,
        flag,
        playerPace: pace,
        playerErsMode: ersMode,
        playerTeam: team,
        playerState: state,
        playerSetup: idealSetup,
        practiceBonus: { pace: 0.08, quali: 0, tyre: 0.03 },
        pendingPitCompound: pitCmp,
        pendingPitTimeSec: pitSec,
        forecast,
        rainWarningSent: true,
        warnedTwoCompound: true,
        wasWetSoFar: weather !== 'SECO',
        hadRedFlagSoFar: false,
        rng,
      });
      cars = res.cars;
      weather = res.newWeather;
      flag = res.newFlag;
    }
    const fin = finalizeRaceResults(state, circuit, cars, [], grid[0].driverId);
    driveSum += fin.result.finishPos;
  }

  const avgSim = simSum / 100;
  const avgDrive = driveSum / 100;
  console.log(`100 corridas F1: Simular pos média=${avgSim.toFixed(2)} | Pilotar bem pos média=${avgDrive.toFixed(2)} | vantagem pilotar=${(avgSim - avgDrive).toFixed(2)} pos\n`);
  if (avgSim <= avgDrive) {
    throw new Error(`Falha no QA Extra 16: simular (${avgSim.toFixed(2)}) não ficou pior que pilotar bem (${avgDrive.toFixed(2)})!`);
  }
}

function test17_QualiSafeVsRiskyStrongGrid() {
  console.log('=== QA EXTRA 17: Quali Seguro vs Arriscado contra Grid Forte (200 cada) ===');
  const f1Circuits = CIRCUITS.filter((c) => c.tiers.includes('F1'));
  let safePoles = 0;
  let riskyPoles = 0;
  let riskyErrors = 0;

  for (let i = 0; i < 200; i++) {
    const base = makeF1State(70000 + i * 19);
    const f1Teams = base.teams.filter((t) => t.tier === 'F1').sort((a, b) => b.carRating - a.carRating);
    const topTeam = f1Teams[0];
    const oldTeamId = base.drivers.find((d) => d.id === base.player.id)!.teamId;
    const state = {
      ...base,
      player: {
        ...base.player,
        skills: {
          ...base.player.skills,
          ritmo: 9,
          qualificacao: 9,
          racecraft: 9,
          pneus: 9,
          chuva: 8,
          largada: 8,
          defesa: 8,
          ultrapassagem: 9,
          resistencia: 9,
        },
      },
      drivers: base.drivers.map((d) =>
        d.id === base.player.id ? { ...d, teamId: topTeam.id, rating: 90 } : d
      ),
      teams: base.teams.map((t) => {
        if (t.id === topTeam.id) return { ...t, drivers: [base.player.id, t.drivers[1]].filter(Boolean) };
        if (t.id === oldTeamId) return { ...t, drivers: t.drivers.filter((id) => id !== base.player.id) };
        return t;
      }),
    };
    const circuit = f1Circuits[i % f1Circuits.length];
    const safeRes = simulateQualifying(state, circuit, 'SECO', 'SEGURO', 0);
    const riskyRes = simulateQualifying(state, circuit, 'SECO', 'ARRISCADO', 0);
    if (safeRes.grid[0]?.isPlayer) safePoles++;
    if (riskyRes.grid[0]?.isPlayer) riskyPoles++;
    if (riskyRes.playerError) riskyErrors++;
  }

  const safePoleRate = (safePoles / 200) * 100;
  const riskyPoleRate = (riskyPoles / 200) * 100;
  const riskyErrorRate = (riskyErrors / 200) * 100;
  console.log(`Seguro poles: ${safePoles}/200 (${safePoleRate.toFixed(1)}%) | Arriscado poles: ${riskyPoles}/200 (${riskyPoleRate.toFixed(1)}%) | Arriscado erros: ${riskyErrors}/200 (${riskyErrorRate.toFixed(1)}%)\n`);

  if (safePoleRate > 12 || riskyPoles <= safePoles || riskyErrors < 10) {
    throw new Error(
      `Falha no QA Extra 17: safePoleRate=${safePoleRate.toFixed(1)}%, riskyPoles=${riskyPoles}, safePoles=${safePoles}, riskyErrors=${riskyErrors}`
    );
  }
}

function test18_MonotonicTyreWearCurve() {
  console.log('=== QA EXTRA 18: CURVA MONOTÔNICA DE DESGASTE DE PNEU (100% → 0%) ===');
  let violations = 0;
  let prev = getTyreWearPenalty(100);
  for (let t = 999; t >= 0; t--) {
    const h = t / 10;
    const pen = getTyreWearPenalty(h);
    if (pen + 1e-9 < prev) violations++;
    prev = pen;
  }
  const p100 = getTyreWearPenalty(100);
  const p50 = getTyreWearPenalty(50);
  const p35 = getTyreWearPenalty(35);
  const p349 = getTyreWearPenalty(34.9);
  const p25 = getTyreWearPenalty(25);
  const p0 = getTyreWearPenalty(0);
  console.log(
    `100%=${p100.toFixed(3)}s | 50%=${p50.toFixed(3)}s | 35%=${p35.toFixed(3)}s | 34.9%=${p349.toFixed(3)}s | 25%=${p25.toFixed(3)}s | 0%=${p0.toFixed(3)}s | violações=${violations}\n`
  );
  if (violations > 0 || p349 < p35 || p0 < 10) {
    throw new Error(`Falha no QA Extra 18: violations=${violations}, p35=${p35}, p349=${p349}, p0=${p0}`);
  }
}

function test19_AiUndercutReaction100Races() {
  console.log('=== QA EXTRA 19: REAÇÃO DA IA A UNDERCUT (100 TESTES: CASUAL VS PILOTO VS LENDA) ===');
  const rng = mulberry32(991122);
  let casualReacts = 0;
  let pilotoReacts = 0;
  let lendaReacts = 0;
  for (let i = 0; i < 100; i++) {
    const strat = 70 + Math.floor(rng() * 28);
    const tyreHealth = 45 + rng() * 32;
    const gap = -0.5 + rng() * 4.0;
    const r = rng();
    if (shouldAiReactToUndercut({ difficulty: 'Casual', strategistRating: strat, tyreHealth, gapToPlayerPrePitSec: gap, rngValue: r })) casualReacts++;
    if (shouldAiReactToUndercut({ difficulty: 'Piloto', strategistRating: strat, tyreHealth, gapToPlayerPrePitSec: gap, rngValue: r })) pilotoReacts++;
    if (shouldAiReactToUndercut({ difficulty: 'Lenda', strategistRating: strat, tyreHealth, gapToPlayerPrePitSec: gap, rngValue: r })) lendaReacts++;
  }
  const cBeh = getAiDifficultyBehavior('Casual');
  const lBeh = getAiDifficultyBehavior('Lenda');
  console.log(
    `Reações undercut (100 cenários): Casual=${casualReacts} | Piloto=${pilotoReacts} | Lenda=${lendaReacts}\n` +
      `Comportamento IA: Casual(err=${cBeh.errorMult}x, def=${cBeh.defenseMult}x) | Lenda(err=${lBeh.errorMult}x, def=${lBeh.defenseMult}x)\n`
  );
  if (lendaReacts <= casualReacts || cBeh.errorMult <= lBeh.errorMult || lBeh.defenseMult <= cBeh.defenseMult) {
    throw new Error(`Falha no QA Extra 19: casual=${casualReacts}, piloto=${pilotoReacts}, lenda=${lendaReacts}`);
  }
}

function test20_ConsequenciaCoreChecks() {
  console.log('=== QA EXTRA 20: CONSEQUÊNCIA (FRACASSO, CASUAL, LENDA +30%, MEMÓRIA, GATING, CALENDÁRIO) ===');
  // 1) Real failure vs Casual protection
  const basePiloto = makeF1State(88001);
  const f1Team = getPlayerTeam(basePiloto);
  const bottomStandingsState: CareerState = {
    ...basePiloto,
    difficulty: 'Piloto',
    round: basePiloto.calendar.length,
    contractMissStreak: 1,
    contractTargetPosition: 5,
    player: { ...basePiloto.player, contractYearsLeft: 1 },
    drivers: basePiloto.drivers.map((d) =>
      d.tier === 'F1'
        ? { ...d, seasonPoints: d.id === basePiloto.player.id ? 0 : 120 + (d.rating % 20) }
        : d
    ),
    teams: basePiloto.teams.map((t) =>
      t.id === f1Team.id ? { ...t, seasonPoints: 0 } : t
    ),
  };
  const pilotoOffers = generateContractOffers(bottomStandingsState);
  const hasReserve = pilotoOffers.some((o) => o.isReserve);
  const hasDismissOrRelegReason = pilotoOffers.some(
    (o) => (o.contractReason ?? '').toLowerCase().includes('demit') || (o.contractReason ?? '').toLowerCase().includes('rebaix')
  );

  const casualState: CareerState = { ...bottomStandingsState, difficulty: 'Casual' };
  const casualOffers = generateContractOffers(casualState);
  const casualHasReserve = casualOffers.some((o) => o.isReserve);
  const casualHasWarning = casualOffers.some((o) => (o.contractReason ?? '').toLowerCase().includes('casual'));

  // 2) Lenda +30% XP & Legacy
  const sampleRes = {
    round: 1,
    year: 2026,
    tier: 'F1' as const,
    circuitId: 'monza',
    gpName: 'GP da Itália',
    gridPos: 1,
    finishPos: 1,
    pole: true,
    fastestLap: true,
    podium: [],
    points: 26,
    dnf: false,
    pitStops: 1,
    weather: 'SECO' as WeatherCondition,
  };
  const xpPiloto = getRaceXpGain({ ...basePiloto, difficulty: 'Piloto' }, sampleRes);
  const xpLenda = getRaceXpGain({ ...basePiloto, difficulty: 'Lenda' }, sampleRes);
  const xpRatio = xpLenda / xpPiloto;
  const sampleYearRecord = {
    year: 2026,
    tier: 'F1' as const,
    teamId: f1Team.id,
    teamName: f1Team.name,
    teamColor: f1Team.primaryColor,
    position: 1,
    points: 400,
    wins: 10,
    podiums: 16,
    poles: 8,
    fastestLaps: 6,
    avgGrid: 2.1,
    avgFinish: 1.8,
    champion: true,
  };
  const legacyPiloto = computeLegacySummary({ ...basePiloto, difficulty: 'Piloto', careerHistory: [sampleYearRecord] }).legacyScore;
  const legacyLenda = computeLegacySummary({ ...basePiloto, difficulty: 'Lenda', careerHistory: [sampleYearRecord] }).legacyScore;

  // 3) Delayed flag consequence memory
  const flaggedBase: CareerState = {
    ...basePiloto,
    round: 5,
    flags: { ...basePiloto.flags, secret_meeting_done: true },
    flagTriggers: { ...(basePiloto.flagTriggers ?? {}), secret_meeting_done: getCareerRoundStamp({ ...basePiloto, round: 2 }) },
    flagResolved: {},
  };
  const relBefore = flaggedBase.player.stats.relacaoEquipe;
  const delayed = processDelayedFlagConsequences(flaggedBase);
  const relAfter = delayed.state.player.stats.relacaoEquipe;

  // 4) Tier & age event gating (Kart age 14)
  let gatingViolations = 0;
  for (let i = 0; i < 200; i++) {
    const kart = makeStarter(60000 + i * 7);
    const ev = pickWeightedEvent(kart);
    if (ev && ((ev.minTier && ev.minTier !== 'KART') || (ev.minAge && ev.minAge > kart.player.age))) {
      gatingViolations++;
    }
  }

  // 5) Living F1 calendar rotation (2025 -> 2029)
  const cal2025 = buildCalendarForTier('F1', 1234, 2025);
  const cal2029 = buildCalendarForTier('F1', 1234, 2029);
  const calDiff = diffCalendars(cal2025, cal2029);

  // 6) Junior promotion contract is 1 year
  const kartOffers = generateContractOffers(makeStarter(12345));
  const nonOneYearJunior = kartOffers.filter((o) => o.years !== 1).length;

  console.log(
    `Piloto fracasso: reserva=${hasReserve} | motivo demissão/rebaixamento=${hasDismissOrRelegReason}\n` +
      `Casual proteção: reserva=${casualHasReserve} | aviso=${casualHasWarning}\n` +
      `Lenda +30%: XP ${xpPiloto}→${xpLenda} (${xpRatio.toFixed(2)}x) | Legado ${legacyPiloto}→${legacyLenda}\n` +
      `Memória atrasada: relação ${relBefore}→${relAfter} (notícias=${delayed.news.length})\n` +
      `Gating Kart 14a (200 eventos): violações=${gatingViolations}\n` +
      `Calendário F1 2025→2029: entraram=${calDiff.entered.length} saíram=${calDiff.exited.length}\n` +
      `Contratos júnior ≠ 1 ano: ${nonOneYearJunior}\n`
  );

  if (
    !hasReserve ||
    !hasDismissOrRelegReason ||
    casualHasReserve ||
    !casualHasWarning ||
    xpRatio < 1.25 ||
    xpRatio > 1.35 ||
    legacyLenda <= legacyPiloto ||
    relAfter >= relBefore ||
    gatingViolations > 0 ||
    calDiff.entered.length < 2 ||
    nonOneYearJunior > 0
  ) {
    throw new Error('Falha no QA Extra 20 (Consequência)!');
  }
}

function test21_DeepCarDevelopmentAndCircuitDNA() {
  console.log('=== QA EXTRA 21: P&D PROFUNDO (COMPONENTES, DEPTOS, FALHA/REVERSÃO, DNA POR PISTA) ===');
  let state: CareerState = { ...makeF1State(424242), resourcePoints: 600 };
  const team = getPlayerTeam(state);
  const monza = CIRCUITS.find((c) => c.id === 'monza')!;
  const monaco = CIRCUITS.find((c) => c.id === 'monaco')!;
  const williams = state.teams.find((t) => t.id === 'f1_williams')!;
  const alpine = state.teams.find((t) => t.id === 'f1_alpine')!;

  // 1) Distinct car DNA across contrasting tracks
  const wilMonza = computeCarCircuitPerformance(williams, monza, state, false).paceDeltaSec;
  const wilMonaco = computeCarCircuitPerformance(williams, monaco, state, false).paceDeltaSec;
  const alpMonza = computeCarCircuitPerformance(alpine, monza, state, false).paceDeltaSec;
  const alpMonaco = computeCarCircuitPerformance(alpine, monaco, state, false).paceDeltaSec;
  const wilArchetype = getCarArchetype(williams, state, false).label;

  // 2) Component circuit gain preview is track-sensitive
  const iceMonzaGain = estimateComponentCircuitGainSec(state, team.id, 'ice_power', 3, monza);
  const iceMonacoGain = estimateComponentCircuitGainSec(state, team.id, 'ice_power', 3, monaco);
  const monoMonzaGain = estimateComponentCircuitGainSec(state, team.id, 'monocoque', 3, monza);
  const monoMonacoGain = estimateComponentCircuitGainSec(state, team.id, 'monocoque', 3, monaco);

  // 3) Department upgrade reduces failure probability and spends budget/RP
  const qBefore = quoteComponentDevelopment(state, team.id, 'floor_diffuser', 'agressivo', true);
  const deptRes = investInDepartment(state, 'aero');
  if (!deptRes.ok) throw new Error(`investInDepartment falhou: ${deptRes.message}`);
  state = deptRes.state;
  const qAfter = quoteComponentDevelopment(state, team.id, 'floor_diffuser', 'agressivo', true);

  // 4) Start aggressive order, rush it, force fail to verify correlation issue + revert & rework
  const startRes = startComponentDevelopment(state, 'floor_diffuser', 'agressivo', true);
  if (!startRes.ok) throw new Error(`startComponentDevelopment falhou: ${startRes.message}`);
  state = startRes.state;
  const order = ensureTeamCarDev(team, state).queue[0];
  if (order.roundsRemaining > 1) {
    const rushRes = rushManufacturingOrder(state, order.id);
    if (!rushRes.ok) throw new Error(`rushManufacturingOrder falhou: ${rushRes.message}`);
    state = rushRes.state;
  }

  // Test cancel refund path on a second order
  const start2 = startComponentDevelopment(state, 'rear_wing', 'conservador', true);
  if (start2.ok) {
    const o2 = ensureTeamCarDev(team, start2.state).queue.find((q) => q.componentId === 'rear_wing')!;
    const cancelRes = cancelManufacturingOrder(start2.state, o2.id);
    if (!cancelRes.ok) throw new Error(`cancelManufacturingOrder falhou: ${cancelRes.message}`);
    const afterCancelSpent = ensureTeamCarDev(team, cancelRes.state).rdBudgetSpentM;
    const beforeCancelSpent = ensureTeamCarDev(team, start2.state).rdBudgetSpentM;
    if (afterCancelSpent >= beforeCancelSpent) throw new Error('Reembolso de cancelamento não reduziu orçamento gasto!');
  }

  // Advance with forced high RNG (0.99) until queue delivers failure
  const ratingBeforeIssue = getEffectiveComponentRatings(team, state, true).floor_diffuser;
  for (let step = 0; step < 5; step++) {
    state = { ...state, round: state.round + 1 };
    const adv = advanceCarDevelopmentRound(state, () => 0.99);
    state = adv.state;
    if (ensureTeamCarDev(team, state).correlationIssues?.floor_diffuser) break;
  }
  const hasIssue = Boolean(ensureTeamCarDev(team, state).correlationIssues?.floor_diffuser);
  const ratingWithIssue = getEffectiveComponentRatings(team, state, true).floor_diffuser;

  // Test rework order queueing + revert clearing penalty
  const rwkRes = reworkCorrelationIssue(state, 'floor_diffuser');
  if (!rwkRes.ok) throw new Error(`reworkCorrelationIssue falhou: ${rwkRes.message}`);
  const revRes = revertCorrelationIssue(state, 'floor_diffuser');
  if (!revRes.ok) throw new Error(`revertCorrelationIssue falhou: ${revRes.message}`);
  const ratingAfterRevert = getEffectiveComponentRatings(team, revRes.state, true).floor_diffuser;

  const devAfter = ensureTeamCarDev(team, rwkRes.state);
  console.log(
    `Williams (${wilArchetype}): Monza=${wilMonza.toFixed(3)}s | Mônaco=${wilMonaco.toFixed(3)}s (swing ${(wilMonaco - wilMonza).toFixed(3)}s)\n` +
      `Alpine: Monza=${alpMonza.toFixed(3)}s | Mônaco=${alpMonaco.toFixed(3)}s (swing ${(alpMonza - alpMonaco).toFixed(3)}s)\n` +
      `Ganho ICE (+3): Monza=${iceMonzaGain.toFixed(3)}s vs Mônaco=${iceMonacoGain.toFixed(3)}s | Monocoque (+3): Mônaco=${monoMonacoGain.toFixed(3)}s vs Monza=${monoMonzaGain.toFixed(3)}s\n` +
      `Upgrade Dept Aero: falha ${(qBefore.failChance * 100).toFixed(0)}%→${(qAfter.failChance * 100).toFixed(0)}% | gasto depto=${devAfter.deptInvestmentSpentM}M\n` +
      `Falha agressiva: ativa=${hasIssue} | assoalho ${ratingBeforeIssue}→${ratingWithIssue}→revert=${ratingAfterRevert} | rework ok=${rwkRes.ok}\n`
  );

  if (
    !(wilMonza < -0.05 && wilMonaco > 0.08) ||
    !(alpMonaco < -0.08 && alpMonza > 0.01) ||
    !(iceMonzaGain < iceMonacoGain) ||
    !(monoMonacoGain < monoMonzaGain) ||
    !(qAfter.failChance < qBefore.failChance) ||
    !hasIssue ||
    !(ratingWithIssue === ratingBeforeIssue - 1) ||
    !(ratingAfterRevert === ratingBeforeIssue)
  ) {
    throw new Error('Falha no QA Extra 21 (P&D Profundo)!');
  }
}

test1_200DryStartKartRaces();
test2_MultiannualContracts();
test3_SaveValidationAndMigration();
test4_SetupSweetSpotVsFar();
test5_100F1Sprints();
test6_ErsAttackVsHarvest();
test7_WeatherForecastAndRadar();
test8_200ContractNegotiations();
test9_5OwnerModeSeasons();
test10_TeamSwapOrders();
test11_ExperimentalModesIsolation();
test12_LiveryGarageAndOldSaveMigration();
test13_InterruptCapAndFairSimulation();
test14_KartZeroLeakage();
test15_UniqueGridAbbreviations();
test16_SimWorseThanDrivingWell();
test17_QualiSafeVsRiskyStrongGrid();
test18_MonotonicTyreWearCurve();
test19_AiUndercutReaction100Races();
test20_ConsequenciaCoreChecks();
test21_DeepCarDevelopmentAndCircuitDNA();
console.log('QA EXTRA CONCLUÍDO COM SUCESSO!');
