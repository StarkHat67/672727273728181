import { CIRCUITS } from '../src/data/circuits';
import { TIER_CONFIG } from '../src/data/teams';
import {
  checkDominantClinch,
  createNewCareer,
  EXTRA_TRAINING_FITNESS_COST,
  EXTRA_TRAINING_XP,
  finalizeSeasonAndAdvance,
  generateContractOffers,
  getCarUpgradeCost,
  getPerRaceSalary,
  getPersonalExpenseCosts,
  getPlayerOverallRating,
  getPlayerTeam,
  getRaceRpGain,
  getRaceXpGain,
  getSkillUpgradeCost,
  getTierSkillCap,
  getXpBankCap,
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
import { CareerState, CarUpgrades, HelmetConfig, Personality, SkillKey, Tier, TireCompound } from '../src/types/game';

const DEFAULT_HELMET: HelmetConfig = {
  primary: '#e10600',
  secondary: '#111827',
  visor: '#38bdf8',
  pattern: 'stripes',
};

const SKILL_KEYS: SkillKey[] = [
  'ritmo',
  'qualificacao',
  'racecraft',
  'pneus',
  'chuva',
  'largada',
  'defesa',
  'ultrapassagem',
  'resistencia',
];

const RD_BRANCHES: (keyof CarUpgrades)[] = ['aero', 'motor', 'chassi', 'confiabilidade', 'pneus'];

function spendXpEfficiently(state: CareerState): { state: CareerState; upgradesDone: number } {
  const cap = getTierSkillCap(state.tier);
  let player = { ...state.player, skills: { ...state.player.skills } };
  let upgraded = true;
  let upgradesDone = 0;

  while (upgraded) {
    upgraded = false;
    // Pick cheapest skill below tier cap (tie-break: ritmo > qualificacao > racecraft > pneus)
    const priority: Record<SkillKey, number> = {
      ritmo: 0,
      qualificacao: 1,
      racecraft: 2,
      pneus: 3,
      ultrapassagem: 4,
      defesa: 5,
      largada: 6,
      resistencia: 7,
      chuva: 8,
    };

    const candidates = SKILL_KEYS
      .filter((k) => player.skills[k] < cap && player.skills[k] < 10)
      .map((k) => ({ key: k, cost: getSkillUpgradeCost(player.skills[k], player.skills), prio: priority[k] }))
      .sort((a, b) => (a.cost !== b.cost ? a.cost - b.cost : a.prio - b.prio));

    if (candidates.length > 0 && player.xp >= candidates[0].cost) {
      const target = candidates[0].key;
      player = {
        ...player,
        xp: player.xp - candidates[0].cost,
        skills: { ...player.skills, [target]: player.skills[target] + 1 },
      };
      upgraded = true;
      upgradesDone++;
    }
  }

  const newRating = getPlayerOverallRating(player);
  const drivers = state.drivers.map((d) => (d.id === player.id ? { ...d, rating: newRating } : d));
  return { state: { ...state, player, drivers }, upgradesDone };
}

function spendRdEfficiently(state: CareerState): { state: CareerState; upgradesDone: number } {
  let current = state;
  let upgradesDone = 0;

  while (true) {
    const team = getPlayerTeam(current);
    const candidates = RD_BRANCHES
      .map((branch) => {
        const { cost, effectiveVal } = getCarUpgradeCost(current, branch, false);
        return { branch, cost, effectiveVal };
      })
      .filter((c) => c.effectiveVal < 95 && current.resourcePoints >= c.cost)
      .sort((a, b) => a.cost - b.cost);

    if (candidates.length === 0) break;

    const chosen = candidates[0];
    const updatedTeams = current.teams.map((t) => {
      if (t.id !== team.id) return t;
      const upg = { ...t.upgrades, [chosen.branch]: Math.min(95, t.upgrades[chosen.branch] + 2) };
      const avg = Math.round((upg.aero + upg.motor + upg.chassi + upg.confiabilidade + upg.pneus) / 5);
      return { ...t, upgrades: upg, carRating: avg };
    });

    current = {
      ...current,
      resourcePoints: current.resourcePoints - chosen.cost,
      teams: updatedTeams,
    };
    upgradesDone++;
  }

  return { state: current, upgradesDone };
}

function buyPersonalSupport(state: CareerState): CareerState {
  let next = state;
  const costs = getPersonalExpenseCosts(next.player.salary);

  // Hire personal engineer and physio at start of F2/F1 seasons if affordable with safe cushion
  if (!next.hasPersonalEngineer && next.tier === 'F1' && next.player.balance >= costs.personalEngineer * 3) {
    next = {
      ...next,
      hasPersonalEngineer: true,
      player: { ...next.player, balance: next.player.balance - costs.personalEngineer },
    };
  }
  if (!next.hasPersonalPhysio && next.tier === 'F1' && next.player.balance >= costs.personalPhysio * 3) {
    next = {
      ...next,
      hasPersonalPhysio: true,
      player: {
        ...next.player,
        balance: next.player.balance - costs.personalPhysio,
        stats: { ...next.player.stats, formaFisica: Math.min(100, next.player.stats.formaFisica + 8) },
      },
    };
  }

  // Buy extra training opportunistically when fitness is high (>= 82) — realistic -10 fitness tradeoff
  const cap = getTierSkillCap(next.tier);
  const hasUncappedSkill = SKILL_KEYS.some((k) => next.player.skills[k] < cap);
  const roundKey = `${next.year}_${next.round}`;
  if (
    next.tier !== 'KART' &&
    hasUncappedSkill &&
    next.extraTrainingRoundKey !== roundKey &&
    next.player.balance >= costs.extraTraining * 4 &&
    next.player.stats.formaFisica >= 82
  ) {
    const xpCap = getXpBankCap(next);
    next = {
      ...next,
      extraTrainingRoundKey: roundKey,
      player: {
        ...next.player,
        balance: next.player.balance - costs.extraTraining,
        xp: Math.min(xpCap, next.player.xp + EXTRA_TRAINING_XP),
        stats: {
          ...next.player.stats,
          formaFisica: Math.max(35, next.player.stats.formaFisica - EXTRA_TRAINING_FITNESS_COST),
        },
      },
    };
  }

  return next;
}

function simulateOrganicRace(state: CareerState, roundIdx: number): CareerState {
  const circuitId = state.calendar[roundIdx];
  const circuit = CIRCUITS.find((c) => c.id === circuitId) ?? CIRCUITS[0];
  const totalLaps = getRaceLaps(circuit, state.tier);
  const team = getPlayerTeam(state);
  const raceSeed = state.seed + state.year * 997 + (roundIdx + 1) * 73;
  const rng = mulberry32(raceSeed);

  const startWeather: 'SECO' | 'GAROA' = rng() < circuit.rainChance * 0.45 ? 'GAROA' : 'SECO';
  const { grid } = simulateQualifying(state, circuit, startWeather, 'SEGURO', 0);

  const startCompound: TireCompound = startWeather === 'SECO' ? 'MACIO' : 'INTER';
  let cars = createInitialRaceGrid(state, grid, startWeather, startCompound);
  let weather: 'SECO' | 'GAROA' | 'CHUVA_FORTE' | 'SECANDO' = startWeather;
  let flag: 'VERDE' | 'AMARELA' | 'SC' | 'VSC' | 'VERMELHA' = 'VERDE';
  let wasWet = startWeather !== 'SECO';
  let hadRedFlag = false;
  const lapHistory: { lap: number; positions: Record<string, number> }[] = [];
  const plannedPitLap = Math.round(totalLaps * 0.44);
  let playerPitCount = 0;

  for (let lap = 1; lap <= totalLaps; lap++) {
    const pCar = cars.find((c) => c.isPlayer)!;
    let pendingPitCompound: TireCompound | null = null;
    let pendingPitTimeSec: number | null = null;

    if (!pCar.dnf && flag !== 'VERMELHA') {
      const needsWet =
        (weather === 'CHUVA_FORTE' && pCar.compound !== 'CHUVA') ||
        (weather === 'GAROA' && pCar.compound !== 'INTER' && pCar.compound !== 'CHUVA');
      const needsDry =
        (weather === 'SECO' || weather === 'SECANDO') &&
        (pCar.compound === 'INTER' || pCar.compound === 'CHUVA');
      const needsScheduledOneStop =
        playerPitCount === 0 &&
        weather === 'SECO' &&
        (lap === plannedPitLap ||
          (flag === 'SC' && lap >= Math.round(totalLaps * 0.3)) ||
          pCar.tyreHealth < 35);

      if (needsWet) {
        pendingPitCompound = weather === 'CHUVA_FORTE' ? 'CHUVA' : 'INTER';
        pendingPitTimeSec = 2.6;
        playerPitCount++;
      } else if (needsDry) {
        pendingPitCompound = lap < totalLaps * 0.65 ? 'MEDIO' : 'MACIO';
        pendingPitTimeSec = 2.5;
        playerPitCount++;
      } else if (needsScheduledOneStop) {
        pendingPitCompound = pCar.compound === 'MEDIO' ? 'DURO' : 'MEDIO';
        pendingPitTimeSec = 2.45;
        playerPitCount++;
      } else if (pCar.tyreHealth < 22 && lap < totalLaps - 2) {
        pendingPitCompound = 'MEDIO';
        pendingPitTimeSec = 2.5;
        playerPitCount++;
      }
    }

    const playerErsMode =
      pCar.ersPercent <= 0
        ? 'NEUTRO'
        : flag === 'SC' || flag === 'VSC'
          ? 'COLHER'
          : lap >= totalLaps - 3 && pCar.ersPercent >= 12
            ? 'ATACAR'
            : pCar.ersPercent < 30
              ? 'COLHER'
              : 'NEUTRO';
    const res = simulateSingleLap({
      cars,
      lap,
      totalLaps,
      circuit,
      weather,
      flag,
      playerPace: 'NORMAL',
      playerErsMode,
      playerTeam: team,
      playerState: state,
      pendingPitCompound,
      pendingPitTimeSec,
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

  const { result, finalOrder } = finalizeRaceResults(state, circuit, cars, lapHistory, grid[0].driverId, {
    wasWet,
    hadRedFlag,
  });

  const tierCfg = TIER_CONFIG[state.tier];
  const newDriverPts = { ...state.driverPoints };
  const newTeamPts = { ...state.teamPoints };
  let flDriverId = '';
  let bestLap = 99999;
  finalOrder.forEach((c) => {
    if (!c.dnf && c.bestLapSec < bestLap) {
      bestLap = c.bestLapSec;
      flDriverId = c.driverId;
    }
  });
  finalOrder.forEach((car, idx) => {
    if (car.dnf) return;
    if (idx < tierCfg.pointsSystem.length) {
      const pts =
        tierCfg.pointsSystem[idx] +
        (tierCfg.fastestLapPoint && car.driverId === flDriverId && idx < 10 ? 1 : 0);
      newDriverPts[car.driverId] = (newDriverPts[car.driverId] ?? 0) + pts;
      newTeamPts[car.teamId] = (newTeamPts[car.teamId] ?? 0) + pts;
    }
  });

  const xpGain = getRaceXpGain(state, result);
  const rpGain = getRaceRpGain(state, result);
  const perRaceSalary = getPerRaceSalary(state);
  const winBonus = result.finishPos === 1 ? (state.contractWinBonus ?? Math.round(state.player.salary * 0.03)) : 0;
  const { lapPositions: _omitLapPositions, ...compactResult } = result;
  const repDelta = result.finishPos === 1 ? 3 : result.finishPos <= 3 ? 2 : result.finishPos <= 10 ? 1 : result.dnf ? -1 : 0;
  const didExtraTraining = state.extraTrainingRoundKey === `${state.year}_${state.round}`;
  const physDelta = didExtraTraining ? 0 : -2 + team.facilities.academia + (state.hasPersonalPhysio ? 3 : 0);
  const xpCap = getXpBankCap(state);

  let nextState: CareerState = {
    ...state,
    round: roundIdx + 1,
    driverPoints: newDriverPts,
    teamPoints: newTeamPts,
    seasonResults: [...state.seasonResults, compactResult],
    resourcePoints: state.resourcePoints + rpGain,
    player: {
      ...state.player,
      xp: Math.min(xpCap, state.player.xp + xpGain),
      balance: state.player.balance + perRaceSalary + winBonus,
      stats: {
        ...state.player.stats,
        reputacao: Math.max(0, Math.min(100, state.player.stats.reputacao + repDelta)),
        formaFisica: Math.max(35, Math.min(100, state.player.stats.formaFisica + physDelta)),
      },
    },
  };

  if (checkDominantClinch(nextState)) {
    nextState = { ...nextState, flags: { ...nextState.flags, dominant_champ_year: true } };
  }

  return nextState;
}

const PERSONALITIES: Personality[] = ['Equilibrado', 'Agressivo', 'Estrategico', 'Carismatico'];

function simulateFullCareer(careerIdx: number) {
  const seed = 101010 + careerIdx * 7919;
  const personality = PERSONALITIES[careerIdx % PERSONALITIES.length];
  let state = createNewCareer({
    name: `Piloto Sim ${careerIdx + 1}`,
    number: 10 + careerIdx,
    nationality: 'Brasil',
    flag: '🇧🇷',
    personality,
    helmet: DEFAULT_HELMET,
    difficulty: 'Piloto',
    ironman: false,
    saveSlotId: `sim_${careerIdx}`,
    seed,
  });

  let f1DebutAge: number | null = null;
  let f1DebutOvr: number | null = null;
  let f1FirstSeasonWins: number | null = null;
  let f1Seasons = 0;
  let f1UpgradesTotal = 0;
  let f1RpTotal = 0;
  let f1XpTotal = 0;
  let f1RacesTotal = 0;
  let f1TitlesIn14 = 0;
  let maxViolations = 0;
  let firstKartUpgradeRace: number | null = null;
  let kartSeasonUpgrades = 0;
  let kartXpTotal = 0;
  let kartRacesTotal = 0;
  let kartSeasonDone = false;

  for (let season = 1; season <= 20; season++) {
    const isKartFirstSeason = !kartSeasonDone && state.tier === 'KART';
    if (state.tier === 'F1') {
      f1Seasons++;
      if (f1DebutAge === null) {
        f1DebutAge = state.player.age;
        f1DebutOvr = getPlayerOverallRating(state.player);
      }
    }

    let seasonUpgrades = 0;
    const rpAtStart = state.resourcePoints;
    const xpBeforeSeasonRaces = { kart: kartXpTotal, f1: f1XpTotal };
    for (let r = 0; r < state.calendar.length; r++) {
      state = buyPersonalSupport(state);
      const prevRp = state.resourcePoints;
      const prevXp = state.player.xp;
      state = simulateOrganicRace(state, r);
      const latestRes = state.seasonResults[state.seasonResults.length - 1];
      if (latestRes) {
        if (state.tier === 'KART' && isKartFirstSeason) {
          kartXpTotal += getRaceXpGain(state, latestRes);
          kartRacesTotal++;
        } else if (state.tier === 'F1') {
          f1XpTotal += getRaceXpGain(state, latestRes);
          f1RpTotal += getRaceRpGain(state, latestRes);
          f1RacesTotal++;
        }
      }
      void prevRp;
      void prevXp;
      const xpRes = spendXpEfficiently(state);
      state = xpRes.state;
      if (isKartFirstSeason && xpRes.upgradesDone > 0) {
        if (firstKartUpgradeRace === null) firstKartUpgradeRace = r + 1;
        kartSeasonUpgrades += xpRes.upgradesDone;
      }
      const rd = spendRdEfficiently(state);
      state = rd.state;
      seasonUpgrades += rd.upgradesDone;
    }
    void rpAtStart;
    void xpBeforeSeasonRaces;
    if (isKartFirstSeason) kartSeasonDone = true;

    if (state.tier === 'F1') {
      f1UpgradesTotal += seasonUpgrades;
      const winsThisYear = state.seasonResults.filter((sr) => sr.finishPos === 1).length;
      if (f1FirstSeasonWins === null) {
        f1FirstSeasonWins = winsThisYear;
      }
    }

    // End season check
    if (state.player.age + 1 >= 45 || season === 20) {
      const offers = generateContractOffers(state);
      const dummyRecord = finalizeSeasonAndAdvance(state, offers[0]);
      const last = dummyRecord.careerHistory[dummyRecord.careerHistory.length - 1];
      if (last?.tier === 'F1' && last.champion && f1Seasons <= 14) {
        f1TitlesIn14++;
      }
      state = {
        ...state,
        careerHistory: dummyRecord.careerHistory,
      };
      break;
    }

    const offers = generateContractOffers(state);
    const tierOrder: Tier[] = ['KART', 'F4', 'F3', 'F2', 'F1'];
    const bestOffer = [...offers].sort((a, b) => {
      const td = tierOrder.indexOf(b.tier) - tierOrder.indexOf(a.tier);
      return td !== 0 ? td : b.carRating - a.carRating;
    })[0];

    state = finalizeSeasonAndAdvance(state, bestOffer);
    const lastHist = state.careerHistory[state.careerHistory.length - 1];
    if (lastHist?.tier === 'F1' && lastHist.champion && f1Seasons <= 14) {
      f1TitlesIn14++;
    }

    const violations = validateCareerIntegrity(state);
    maxViolations = Math.max(maxViolations, violations.length);
  }

  const totalF1Titles = state.careerHistory.filter((h) => h.tier === 'F1' && h.champion).length;
  const avgF1Upgrades = f1Seasons > 0 ? f1UpgradesTotal / f1Seasons : 0;
  const avgF1RpSeason = f1Seasons > 0 ? f1RpTotal / f1Seasons : 0;
  const avgKartXp = kartRacesTotal > 0 ? kartXpTotal / kartRacesTotal : 0;
  const avgF1Xp = f1RacesTotal > 0 ? f1XpTotal / f1RacesTotal : 0;
  const finalBalanceM = state.player.balance / 1000;

  return {
    careerIdx: careerIdx + 1,
    personality,
    firstKartUpgradeRace,
    kartSeasonUpgrades,
    avgKartXp,
    avgF1Xp,
    avgF1RpSeason,
    f1DebutAge,
    f1DebutOvr,
    f1FirstSeasonWins,
    f1Seasons,
    f1TitlesIn14,
    totalF1Titles,
    finalBalanceM,
    avgF1Upgrades,
    maxViolations,
    finalOvr: getPlayerOverallRating(state.player),
  };
}

console.log('=== CAREER SIM: 5 CARREIRAS ORGÂNICAS COMPLETAS (ATÉ 20 TEMPORADAS) ===');
let anyFail = false;
let ovr99Count = 0;

for (let i = 0; i < 5; i++) {
  const res = simulateFullCareer(i);
  if (res.finalOvr >= 99) ovr99Count++;
  console.log(
    `Carreira #${res.careerIdx} (${res.personality}): ` +
      `Kart 1ºupg=C${res.firstKartUpgradeRace ?? '-'} / upgs=${res.kartSeasonUpgrades} / XP=${res.avgKartXp.toFixed(1)} | ` +
      `Estreia F1=${res.f1DebutAge ?? '-'}a OVR ${res.f1DebutOvr ?? '-'} | ` +
      `F1 XP=${res.avgF1Xp.toFixed(1)} RP/temp=${res.avgF1RpSeason.toFixed(0)} Upg/temp=${res.avgF1Upgrades.toFixed(2)} | ` +
      `Tít(<=14)=${res.f1TitlesIn14} | Saldo=US$ ${res.finalBalanceM.toFixed(1)}M | ` +
      `OVR=${res.finalOvr} | Viol=${res.maxViolations}`
  );

  if (
    res.firstKartUpgradeRace === null ||
    res.firstKartUpgradeRace < 2 ||
    res.firstKartUpgradeRace > 3 ||
    res.kartSeasonUpgrades < 2 ||
    res.kartSeasonUpgrades > 3 ||
    res.f1DebutAge === null ||
    res.f1DebutAge < 19 ||
    res.f1DebutAge > 22 ||
    res.f1DebutOvr === null ||
    res.f1DebutOvr < 82 ||
    res.f1DebutOvr > 88 ||
    res.f1FirstSeasonWins === null ||
    res.f1FirstSeasonWins > 6 ||
    res.f1TitlesIn14 > 7 ||
    res.finalBalanceM >= 120 ||
    res.avgF1Upgrades < 3.5 ||
    res.avgF1Upgrades > 5.5 ||
    res.maxViolations > 0
  ) {
    anyFail = true;
  }
}

console.log(`Carreiras com OVR final 99: ${ovr99Count}/5 (meta: <= 2/5)`);
if (ovr99Count > 2) anyFail = true;

if (anyFail) {
  console.error('\nALERTA: Pelo menos uma métrica ficou fora da meta.');
  process.exitCode = 1;
} else {
  console.log('\nTODAS AS 5 CARREIRAS ORGÂNICAS ATINGIRAM TODAS AS METAS!');
}
