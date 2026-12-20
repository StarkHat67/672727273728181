import {
  AIDriver,
  CareerState,
  ContractOffer,
  MarketEventKind,
  NewsItem,
  PreContractAgreement,
  TeamData,
  Tier,
  TransferRecord,
  TransferRumor,
} from '../types/game';
import { getDriverAIProfile } from './driverAI';

export interface MarketContext {
  tier: Tier;
  year: number;
  round: number;
  totalRounds: number;
  driverPoints: Record<string, number>;
  standingsRankMap: Map<string, number>;
  gridSize: number;
  teammateMap: Map<string, AIDriver>;
}

const TIER_ORDER: Tier[] = ['KART', 'F4', 'F3', 'F2', 'F1'];

const ACADEMY_LINKS: Record<string, string[]> = {
  ferrari: ['prema', 'art', 'trident', 'mp'],
  redbull: ['hitech', 'campos', 'dams', 'carlin', 'rodin'],
  mercedes: ['prema', 'art', 'var', 'mp'],
  mclaren: ['rodin', 'carlin', 'trident', 'hitech'],
  alpine: ['art', 'dams', 'mp', 'virtuosi'],
  williams: ['hitech', 'var', 'trident', 'campos'],
  aston: ['rodin', 'dams', 'virtuosi'],
  sauber: ['sauber', 'trident', 'var', 'jenzer'],
  haas: ['campos', 'dams', 'hitech'],
  rb: ['campos', 'hitech', 'rodin', 'carlin'],
};

function matchesAcademyLink(f1TeamId: string, juniorTeamId: string): boolean {
  const f1Lower = f1TeamId.toLowerCase();
  const jrLower = juniorTeamId.toLowerCase();
  for (const [key, feeders] of Object.entries(ACADEMY_LINKS)) {
    if (f1Lower.includes(key)) {
      return feeders.some((f) => jrLower.includes(f));
    }
  }
  return false;
}

function ensureUniqueTierNumber(driver: AIDriver, targetTier: Tier, allDrivers: AIDriver[]): void {
  const used = new Set(
    allDrivers
      .filter((d) => d.id !== driver.id && !d.retired && !d.isFreeAgent && d.tier === targetTier)
      .map((d) => d.number)
  );
  if (!used.has(driver.number)) return;
  for (let n = 2; n <= 99; n++) {
    if (!used.has(n)) {
      driver.number = n;
      return;
    }
  }
}

export function buildMarketContext(state: CareerState, tier: Tier = state.tier): MarketContext {
  const tierDrivers = state.drivers.filter(
    (d) => !d.retired && !d.isFreeAgent && d.tier === tier
  );
  const sorted = [...tierDrivers].sort((a, b) => {
    const dp = (state.driverPoints[b.id] ?? 0) - (state.driverPoints[a.id] ?? 0);
    return dp !== 0 ? dp : b.rating - a.rating;
  });
  const standingsRankMap = new Map<string, number>();
  sorted.forEach((d, idx) => standingsRankMap.set(d.id, idx + 1));

  const teammateMap = new Map<string, AIDriver>();
  const driverMap = new Map(state.drivers.map((d) => [d.id, d]));
  state.teams.forEach((team) => {
    if (team.drivers.length === 2) {
      const a = driverMap.get(team.drivers[0]);
      const b = driverMap.get(team.drivers[1]);
      if (a && b) {
        teammateMap.set(a.id, b);
        teammateMap.set(b.id, a);
      }
    }
  });

  return {
    tier,
    year: state.year,
    round: state.round,
    totalRounds: Math.max(1, state.calendar.length),
    driverPoints: state.driverPoints,
    standingsRankMap,
    gridSize: Math.max(12, sorted.length),
    teammateMap,
  };
}

export function getExpectedRankForCar(team: TeamData, allTierTeams: TeamData[]): number {
  const sorted = [...allTierTeams].sort((a, b) => b.carRating - a.carRating);
  const idx = sorted.findIndex((t) => t.id === team.id);
  if (idx < 0) return Math.round(allTierTeams.length);
  return idx * 2 + 1.5;
}

export function evaluateDriverSeatHeat(
  driver: AIDriver,
  team: TeamData,
  allTierTeams: TeamData[],
  ctx: MarketContext
): { heat: number; reason: string; underperforming: boolean } {
  const rank = ctx.standingsRankMap.get(driver.id) ?? Math.round(ctx.gridSize * 0.6);
  const expected = getExpectedRankForCar(team, allTierTeams);
  const pts = ctx.driverPoints[driver.id] ?? 0;
  const mate = ctx.teammateMap.get(driver.id);
  const matePts = mate ? (ctx.driverPoints[mate.id] ?? 0) : pts;
  const ptsRatio = matePts > 12 ? pts / matePts : 1;

  const progress = Math.min(1, ctx.round / Math.max(1, ctx.totalRounds));
  const rankDelta = rank - expected; // >0 = worse than car expects

  let heat = 18;
  const reasons: string[] = [];

  if (rankDelta > 1.5) {
    heat += Math.min(44, rankDelta * 7.5 * (0.45 + progress * 0.75));
    reasons.push(`P${rank} no campeonato (meta ~P${Math.round(expected)})`);
  } else if (rankDelta < -1.5) {
    heat -= 18;
  }

  if (mate && !mate.retired && matePts - pts >= Math.max(18, ctx.round * 2.5) && ptsRatio < 0.62) {
    heat += 22;
    reasons.push(`superado pelo companheiro (${pts} vs ${matePts} pts)`);
  }

  if (driver.contractYears <= 1) {
    heat += 14;
    if (reasons.length === 0) reasons.push('contrato no último ano');
  } else {
    // Active multi-year contract shields driver unless heat is severe
    heat -= Math.min(18, (driver.contractYears - 1) * 10);
  }

  if (driver.age >= 36 && driver.rating < team.carRating - 1) {
    heat += 12;
    reasons.push(`queda de ritmo aos ${driver.age} anos`);
  }

  const salaryShare = team.tier === 'F1' ? (driver.salary / 1000) / Math.max(40, team.budget) : 0.04;
  if (salaryShare > 0.16 && rankDelta > 2) {
    heat += 10;
    reasons.push('salário alto para o retorno atual');
  }

  heat = Math.max(0, Math.min(100, Math.round(heat)));
  const underperforming = heat >= 58 && rankDelta > 2.0;
  return {
    heat,
    reason: reasons[0] ?? 'desempenho dentro da meta',
    underperforming,
  };
}

export function estimateFairSalaryK(driver: AIDriver, targetTier: Tier, team: TeamData): number {
  const baseByTier: Record<Tier, number> = {
    KART: 8,
    F4: 42,
    F3: 190,
    F2: 560,
    F1: 1100,
  };
  const ai = getDriverAIProfile(driver);
  const perfBonus =
    targetTier === 'F1'
      ? Math.max(0, driver.rating - 75) * 950 + Math.max(0, ai.experience - 65) * 85
      : Math.max(0, driver.rating - 45) * 12;
  const teamFactor = targetTier === 'F1' ? 0.78 + Math.max(0, team.carRating - 78) * 0.025 : 1;
  return Math.max(baseByTier[targetTier], Math.round((baseByTier[targetTier] + perfBonus) * teamFactor));
}

export function scoreDriverForTeam(
  driver: AIDriver,
  team: TeamData,
  ctx: MarketContext,
  opts?: { academySourceTeamId?: string }
): { score: number; breakdown: string; mainFactor: string } {
  const ai = getDriverAIProfile(driver);
  const isTopTeam = team.tier === 'F1' && team.carRating >= 88;
  const isJuniorTier = team.tier !== 'F1';

  // 1. Recent performance / championship results
  const rank = ctx.standingsRankMap.get(driver.id);
  const pts = ctx.driverPoints[driver.id] ?? 0;
  const perfPts =
    rank !== undefined && driver.tier === ctx.tier
      ? Math.max(0, (ctx.gridSize - rank) / Math.max(1, ctx.gridSize - 1)) * 28 + Math.min(18, pts * 0.08)
      : Math.max(0, driver.rating - 60) * 0.65;

  // 2. Potential (more valued by developing teams & junior tiers)
  const upside = Math.max(0, driver.potential - driver.rating);
  const potentialWeight = isTopTeam ? 0.35 : isJuniorTier ? 1.15 : 0.75;
  const potentialScore = upside * potentialWeight + driver.potential * (isJuniorTier ? 0.25 : 0.12);

  // 3. Age curve
  let ageScore = 0;
  if (driver.age <= 22) ageScore = isTopTeam ? 2 : 9;
  else if (driver.age <= 29) ageScore = 10;
  else if (driver.age <= 33) ageScore = isTopTeam ? 7 : 4;
  else if (driver.age <= 36) ageScore = isTopTeam ? 1 : -3;
  else ageScore = -10 - (driver.age - 37) * 3;

  // 4. Salary vs budget fit
  const expectedSalaryK = estimateFairSalaryK(driver, team.tier, team);
  const budgetK = team.tier === 'F1' ? Math.max(40000, team.budget * 1000) : 10000;
  const salaryRatio = expectedSalaryK / budgetK;
  const salaryScore = isTopTeam ? -salaryRatio * 18 : -salaryRatio * 42;

  // 5. Reputation / experience / consistency
  const repScore = (ai.experience * 0.14 + ai.consistency * 0.14) * (isTopTeam ? 1.25 : 0.85);

  // 6. Competitiveness & ready-now rating
  const readyScore = driver.rating * (isTopTeam ? 1.15 : 0.82);

  // 7. Academy link bonus
  const academyBonus =
    opts?.academySourceTeamId && matchesAcademyLink(team.id, opts.academySourceTeamId) ? 14 : 0;

  // 8. Free agent discount (easier & cheaper to sign)
  const faBonus = driver.isFreeAgent ? 4 : 0;

  // 9. Existing contract buyout friction (respect active contracts!)
  const buyoutPenalty =
    !driver.isFreeAgent && driver.teamId !== team.id && driver.contractYears > 1
      ? isTopTeam
        ? 9 * (driver.contractYears - 1)
        : 18 * (driver.contractYears - 1)
      : 0;

  const score =
    readyScore + perfPts + potentialScore + ageScore + salaryScore + repScore + academyBonus + faBonus - buyoutPenalty;

  let mainFactor = 'equilíbrio entre ritmo e consistência';
  if (academyBonus > 0) mainFactor = 'promoção da academia da equipe';
  else if (perfPts >= 26) mainFactor = 'excelente desempenho recente';
  else if (upside >= 8 && driver.age <= 24) mainFactor = 'alto potencial de evolução';
  else if (isTopTeam && driver.rating >= 88) mainFactor = 'velocidade pronta para lutar por vitórias';
  else if (driver.isFreeAgent) mainFactor = 'passe livre no mercado';

  return {
    score: Number(score.toFixed(1)),
    breakdown: `ritmo=${driver.rating}, pot=${driver.potential}, idade=${driver.age}`,
    mainFactor,
  };
}

export function evaluateDriverAcceptance(params: {
  driver: AIDriver;
  offerTeam: TeamData;
  currentTeam?: TeamData;
  offeredSalaryK: number;
  offeredRole: 'Primeiro Piloto' | 'Segundo Piloto' | 'Igualdade';
  isPromotion: boolean;
  rng: () => number;
}): { accepted: boolean; reason: string } {
  const { driver, offerTeam, currentTeam, offeredSalaryK, offeredRole, isPromotion, rng } = params;
  const ai = getDriverAIProfile(driver);

  // Free agents accept almost any competitive seat in their tier unless massively underpaid
  if (driver.isFreeAgent) {
    return { accepted: true, reason: 'aceitou retornar ao grid como agente livre' };
  }

  // Tier promotions are nearly irresistible for young/ambitious drivers
  if (isPromotion) {
    return { accepted: true, reason: `aceitou subir para a ${offerTeam.tier}` };
  }

  const carDelta = offerTeam.carRating - (currentTeam?.carRating ?? 75);
  const salaryDeltaPct = driver.salary > 0 ? (offeredSalaryK - driver.salary) / driver.salary : 0.2;

  // Star driver refuses sharp downgrade without massive payday
  if (driver.rating >= 88 && carDelta <= -6 && salaryDeltaPct < 0.35 && driver.contractYears >= 1) {
    return {
      accepted: false,
      reason: `recusou a ${offerTeam.shortName} por falta de competitividade do carro`,
    };
  }

  // Established veteran / star resists "Segundo Piloto" demotion
  if (offeredRole === 'Segundo Piloto' && driver.rating >= 87 && ai.aggression >= 75 && carDelta < 4) {
    if (rng() < 0.72) {
      return {
        accepted: false,
        reason: `recusou papel de segundo piloto na ${offerTeam.shortName}`,
      };
    }
  }

  // Active multi-year contract at stronger or equal team creates strong loyalty
  if (driver.contractYears > 1 && carDelta <= 1 && salaryDeltaPct < 0.25) {
    if (rng() < 0.78) {
      return {
        accepted: false,
        reason: `preferiu respeitar o contrato vigente (${driver.contractYears} ano(s)) com a ${currentTeam?.shortName ?? 'equipe atual'}`,
      };
    }
  }

  // Lowball salary rejection
  if (salaryDeltaPct < -0.18 && carDelta <= 3 && !driver.isFreeAgent) {
    if (rng() < 0.65) {
      return {
        accepted: false,
        reason: `considerou a oferta salarial da ${offerTeam.shortName} abaixo do esperado`,
      };
    }
  }

  const reason =
    carDelta >= 4
      ? `atraído pelo carro mais competitivo da ${offerTeam.shortName}`
      : salaryDeltaPct >= 0.15
        ? `atraído pela proposta salarial da ${offerTeam.shortName}`
        : `buscou novo projeto na ${offerTeam.shortName}`;

  return { accepted: true, reason };
}

export function shouldDriverRetire(
  driver: AIDriver,
  ctx: MarketContext,
  opts: { isConfirmedRumor?: boolean; lostTopSeat?: boolean; rng: () => number }
): { retire: boolean; reason: string } {
  if (driver.isPlayer || driver.tier !== 'F1') {
    return { retire: false, reason: '' };
  }
  if (opts.isConfirmedRumor && driver.age >= 35) {
    return { retire: true, reason: `aposentadoria confirmada aos ${driver.age} anos após ciclo na F1` };
  }
  if (driver.age >= 43) {
    return { retire: true, reason: `encerrou carreira histórica aos ${driver.age} anos` };
  }
  if (driver.age >= 40 && (driver.rating <= 82 || opts.lostTopSeat) && opts.rng() < 0.55) {
    return { retire: true, reason: `decidiu parar aos ${driver.age} anos diante da queda de ritmo` };
  }
  if (driver.age >= 37 && opts.lostTopSeat && driver.rating <= 81 && opts.rng() < 0.42) {
    return { retire: true, reason: `optou pela aposentadoria aos ${driver.age} anos após perder vaga competitiva` };
  }
  if (driver.age >= 38 && driver.isFreeAgent && (ctx.driverPoints[driver.id] ?? 0) === 0 && opts.rng() < 0.5) {
    return { retire: true, reason: `sem vaga competitiva aos ${driver.age} anos, encerrou a carreira` };
  }
  return { retire: false, reason: '' };
}

export function findFeederAcademyCandidates(
  drivers: AIDriver[],
  teams: TeamData[],
  targetTier: Tier,
  targetTeam: TeamData,
  ctx: MarketContext
): AIDriver[] {
  const tIdx = TIER_ORDER.indexOf(targetTier);
  if (tIdx <= 0) return [];
  const belowTier = TIER_ORDER[tIdx - 1];
  const belowTeamMap = new Map(teams.filter((t) => t.tier === belowTier).map((t) => [t.id, t]));

  return drivers
    .filter((d) => !d.isPlayer && !d.retired && !d.isFreeAgent && d.tier === belowTier && belowTeamMap.has(d.teamId))
    .map((d) => {
      const academyBoost = matchesAcademyLink(targetTeam.id, d.teamId) ? 14 : 0;
      const youthBoost = d.age <= 22 ? 6 : d.age <= 24 ? 2 : -4;
      const evalScore = d.rating * 0.7 + d.potential * 0.45 + academyBoost + youthBoost;
      return { driver: d, evalScore, isAcademy: academyBoost > 0 };
    })
    .sort((a, b) => b.evalScore - a.evalScore)
    .map((x) => x.driver);
}

export function runMidSeasonMarketPulse(
  state: CareerState,
  windowStep: 1 | 2,
  rng: () => number
): {
  teams: TeamData[];
  drivers: AIDriver[];
  preContracts: PreContractAgreement[];
  transferLog: TransferRecord[];
  rumors: TransferRumor[];
  news: NewsItem[];
  playerPreContractOffer: ContractOffer | null;
} {
  const teams = state.teams.map((t) => ({ ...t, drivers: [...t.drivers] }));
  const drivers = state.drivers.map((d) => ({ ...d }));
  const preContracts = [...(state.preContracts ?? [])];
  const transferLog = [...(state.transferLog ?? [])];
  const rumors: TransferRumor[] = [];
  const news: NewsItem[] = [];
  let playerPreContractOffer: ContractOffer | null = state.playerPreContractOffer ?? null;

  // Keep Kart clean from F1 contract/dismissal drama
  if (state.tier === 'KART') {
    return { teams, drivers, preContracts, transferLog, rumors, news, playerPreContractOffer };
  }

  const ctx = buildMarketContext({ ...state, teams, drivers }, state.tier);
  const tierTeams = teams.filter((t) => t.tier === state.tier);
  const driverMap = new Map(drivers.map((d) => [d.id, d]));
  const dateLabel = `Mercado · Etapa ${state.round + 1}`;
  const nextYear = state.year + 1;

  // 1. Evaluate seat heat across non-player seats in current tier
  const heatedSeats: { driver: AIDriver; team: TeamData; slot: number; heat: number; reason: string }[] = [];
  tierTeams.forEach((team) => {
    team.drivers.forEach((dId, slot) => {
      const drv = driverMap.get(dId);
      if (!drv || drv.isPlayer || drv.retired || drv.isFreeAgent) return;
      const evalHeat = evaluateDriverSeatHeat(drv, team, tierTeams, ctx);
      if (evalHeat.heat >= 48) {
        heatedSeats.push({ driver: drv, team, slot, heat: evalHeat.heat, reason: evalHeat.reason });
      }
    });
  });
  heatedSeats.sort((a, b) => b.heat - a.heat);

  // 2. Real mid-season transfer / performance dismissal (window 1 or 2, at most 1 per window, never touching player)
  const severeSeat = heatedSeats.find((s) => s.heat >= 68 && s.team.tier === 'F1');
  if (severeSeat && state.midSeasonTransferDoneYear !== state.year && rng() < 0.52) {
    const { driver: dropped, team: targetTeam, slot, reason } = severeSeat;
    // Try free agent first, then feeder academy talent
    const faCandidates = drivers
      .filter((d) => !d.isPlayer && !d.retired && d.isFreeAgent && d.tier === state.tier)
      .sort((a, b) => scoreDriverForTeam(b, targetTeam, ctx).score - scoreDriverForTeam(a, targetTeam, ctx).score);
    const academyCandidates = findFeederAcademyCandidates(drivers, teams, state.tier, targetTeam, ctx);

    const replacement = faCandidates[0] ?? academyCandidates[0];
    if (replacement) {
      const wasFreeAgent = replacement.isFreeAgent;
      const oldJrTeam = wasFreeAgent ? undefined : teams.find((t) => t.id === replacement.teamId);

      // Verify acceptance
      const fairSal = estimateFairSalaryK(replacement, state.tier, targetTeam);
      const accept = evaluateDriverAcceptance({
        driver: replacement,
        offerTeam: targetTeam,
        currentTeam: oldJrTeam,
        offeredSalaryK: fairSal,
        offeredRole: 'Igualdade',
        isPromotion: !wasFreeAgent,
        rng,
      });

      if (accept.accepted) {
        const origFromTeamId = wasFreeAgent ? undefined : replacement.teamId;
        // Atomic seat swap/promotion keeping strict grid integrity
        if (wasFreeAgent) {
          dropped.isFreeAgent = true;
          dropped.teamId = '';
          dropped.contractYears = 0;

          replacement.isFreeAgent = false;
          replacement.teamId = targetTeam.id;
          replacement.tier = targetTeam.tier;
          ensureUniqueTierNumber(replacement, targetTeam.tier, drivers);
          replacement.contractYears = 1;
          replacement.salary = fairSal;
          targetTeam.drivers[slot] = replacement.id;
        } else if (oldJrTeam) {
          const jrSlot = oldJrTeam.drivers.indexOf(replacement.id);
          if (jrSlot >= 0) {
            const jrFa = drivers
              .filter((d) => !d.isPlayer && !d.retired && d.isFreeAgent && d.tier === oldJrTeam.tier)
              .sort((a, b) => b.rating - a.rating)[0];
            if (jrFa) {
              dropped.isFreeAgent = true;
              dropped.teamId = '';
              dropped.contractYears = 0;

              replacement.tier = targetTeam.tier;
              replacement.teamId = targetTeam.id;
              replacement.isFreeAgent = false;
              ensureUniqueTierNumber(replacement, targetTeam.tier, drivers);
              replacement.rating = Math.max(77, Math.min(replacement.potential, replacement.rating + 4));
              replacement.contractYears = 1;
              replacement.salary = fairSal;
              targetTeam.drivers[slot] = replacement.id;

              jrFa.isFreeAgent = false;
              jrFa.teamId = oldJrTeam.id;
              jrFa.tier = oldJrTeam.tier;
              ensureUniqueTierNumber(jrFa, oldJrTeam.tier, drivers);
              oldJrTeam.drivers[jrSlot] = jrFa.id;
            } else {
              // Atomic seat swap (real-world demotion/promotion): keeps 2 drivers per team even with 0 free agents
              dropped.tier = oldJrTeam.tier;
              dropped.teamId = oldJrTeam.id;
              dropped.isFreeAgent = false;
              dropped.contractYears = 1;
              oldJrTeam.drivers[jrSlot] = dropped.id;
              ensureUniqueTierNumber(dropped, oldJrTeam.tier, drivers);

              replacement.tier = targetTeam.tier;
              replacement.teamId = targetTeam.id;
              replacement.isFreeAgent = false;
              replacement.rating = Math.max(77, Math.min(replacement.potential, replacement.rating + 4));
              replacement.contractYears = 1;
              replacement.salary = fairSal;
              targetTeam.drivers[slot] = replacement.id;
              ensureUniqueTierNumber(replacement, targetTeam.tier, drivers);
            }
          }
        }

        if (targetTeam.drivers[slot] === replacement.id) {
          const isAcademy = !wasFreeAgent;
          const kind: MarketEventKind = isAcademy ? 'promocao_academia' : 'demissao';
          const headline = isAcademy
            ? `${targetTeam.shortName} promove ${replacement.name} no meio da temporada!`
            : `Troca imediata: ${replacement.name} assume vaga de ${dropped.name} na ${targetTeam.shortName}!`;
          const rec: TransferRecord = {
            id: `tr_mid_${state.year}_${state.round}_${replacement.id}`,
            year: state.year,
            round: state.round + 1,
            tier: state.tier,
            kind,
            driverId: replacement.id,
            driverName: replacement.name,
            fromTeamId: origFromTeamId,
            fromTeamName: wasFreeAgent ? 'Agente Livre' : oldJrTeam?.shortName,
            toTeamId: targetTeam.id,
            toTeamName: targetTeam.shortName,
            salary: replacement.salary,
            reason: `${dropped.surname} dispensado (${reason}); ${accept.reason}.`,
            headline,
          };
          transferLog.unshift(rec);
          news.push({
            id: `news_${rec.id}`,
            dateLabel,
            headline,
            summary: `Motivo: ${dropped.name} saiu após ${reason}. ${replacement.name} assumiu com vínculo válido até o fim do ano.`,
            category: 'Mercado',
            highlight: true,
          });
        }
      }
    }
  }

  // 3. Mid-season AI bidding war & pre-contract for an expiring contract driver
  const expiringCandidates = drivers.filter(
    (d) =>
      !d.isPlayer &&
      !d.retired &&
      !d.isFreeAgent &&
      d.tier === state.tier &&
      d.contractYears <= 1 &&
      !preContracts.some((pc) => pc.driverId === d.id && pc.targetYear === nextYear && pc.status === 'assinado')
  );

  if (expiringCandidates.length > 0 && tierTeams.length >= 3) {
    // Pick highest-demand expiring driver
    const rankedExpiring = [...expiringCandidates].sort((a, b) => {
      const ra = ctx.standingsRankMap.get(a.id) ?? 20;
      const rb = ctx.standingsRankMap.get(b.id) ?? 20;
      return b.rating + (20 - rb) - (a.rating + (20 - ra));
    });
    const targetDrv = rankedExpiring[Math.floor(rng() * Math.min(3, rankedExpiring.length))];
    const curTeam = teams.find((t) => t.id === targetDrv.teamId);

    if (curTeam) {
      const rivalBidders = tierTeams
        .filter((t) => t.id !== curTeam.id && !preContracts.some((pc) => pc.toTeamId === t.id && pc.targetYear === nextYear && pc.status === 'assinado'))
        .map((t) => ({ team: t, eval: scoreDriverForTeam(targetDrv, t, ctx) }))
        .sort((a, b) => b.eval.score - a.eval.score)
        .slice(0, 2);

      if (rivalBidders.length >= 1) {
        const winner = rivalBidders[0];
        const runnerUp = rivalBidders[1];
        const offerSalary = estimateFairSalaryK(targetDrv, state.tier, winner.team);
        const role: PreContractAgreement['role'] =
          targetDrv.rating >= 87 ? 'Primeiro Piloto' : 'Igualdade';
        const accept = evaluateDriverAcceptance({
          driver: targetDrv,
          offerTeam: winner.team,
          currentTeam: curTeam,
          offeredSalaryK: offerSalary,
          offeredRole: role,
          isPromotion: false,
          rng,
        });

        if (accept.accepted && (windowStep === 2 || rng() < 0.65)) {
          const pc: PreContractAgreement = {
            id: `pc_${nextYear}_${targetDrv.id}`,
            driverId: targetDrv.id,
            driverName: targetDrv.name,
            fromTeamId: curTeam.id,
            fromTeamName: curTeam.shortName,
            toTeamId: winner.team.id,
            toTeamName: winner.team.shortName,
            toTeamColor: winner.team.primaryColor,
            tier: state.tier,
            targetYear: nextYear,
            salary: offerSalary,
            years: winner.team.tier === 'F1' ? 2 : 1,
            role,
            reason: runnerUp
              ? `Venceu disputa contra ${runnerUp.team.shortName} (${winner.eval.mainFactor}; ${accept.reason}).`
              : `${winner.eval.mainFactor}; ${accept.reason}.`,
            competingTeamName: runnerUp?.team.shortName,
            status: 'assinado',
          };
          preContracts.unshift(pc);
          const headline = runnerUp
            ? `Pré-contrato: ${targetDrv.name} acerta com ${winner.team.shortName} e deixa ${runnerUp.team.shortName} para trás`
            : `Pré-contrato: ${targetDrv.name} assina com a ${winner.team.shortName} para ${nextYear}`;
          transferLog.unshift({
            id: `tr_${pc.id}`,
            year: state.year,
            round: state.round + 1,
            tier: state.tier,
            kind: runnerUp ? 'disputa' : 'pre_contrato',
            driverId: targetDrv.id,
            driverName: targetDrv.name,
            fromTeamId: curTeam.id,
            fromTeamName: curTeam.shortName,
            toTeamId: winner.team.id,
            toTeamName: winner.team.shortName,
            competingTeamName: runnerUp?.team.shortName,
            salary: offerSalary,
            reason: pc.reason,
            headline,
          });
          rumors.push({
            id: `rm_pc_${pc.id}`,
            kind: 'pre_contract',
            year: state.year,
            tier: state.tier,
            driverId: targetDrv.id,
            driverName: targetDrv.name,
            fromTeamId: curTeam.id,
            fromTeamName: curTeam.shortName,
            toTeamId: winner.team.id,
            toTeamName: winner.team.shortName,
            competingTeamId: runnerUp?.team.id,
            competingTeamName: runnerUp?.team.shortName,
            confidence: 'alta',
            reason: pc.reason,
            headline,
            summary: `${targetDrv.name} cumpre contrato até o fim de ${state.year} na ${curTeam.shortName} e se apresenta à ${winner.team.shortName} em ${nextYear}.`,
            status: 'confirmado',
          });
          news.push({
            id: `news_${pc.id}`,
            dateLabel,
            headline,
            summary: `Contrato atual respeitado até o fim de ${state.year}. Motivo: ${pc.reason}`,
            category: 'Mercado',
            highlight: true,
          });
        } else if (!accept.accepted) {
          // Record genuine driver refusal!
          const headline = `${targetDrv.name} recusa proposta da ${winner.team.shortName}`;
          transferLog.unshift({
            id: `tr_ref_${state.year}_${state.round}_${targetDrv.id}`,
            year: state.year,
            round: state.round + 1,
            tier: state.tier,
            kind: 'recusa',
            driverId: targetDrv.id,
            driverName: targetDrv.name,
            fromTeamId: curTeam.id,
            fromTeamName: curTeam.shortName,
            toTeamId: winner.team.id,
            toTeamName: winner.team.shortName,
            reason: accept.reason,
            headline,
          });
          rumors.push({
            id: `rm_ref_${state.year}_${state.round}_${targetDrv.id}`,
            kind: runnerUp ? 'bidding_war' : 'ai_move',
            year: state.year,
            tier: state.tier,
            driverId: targetDrv.id,
            driverName: targetDrv.name,
            fromTeamId: curTeam.id,
            fromTeamName: curTeam.shortName,
            toTeamId: winner.team.id,
            toTeamName: winner.team.shortName,
            competingTeamName: runnerUp?.team.shortName,
            confidence: 'baixa',
            reason: accept.reason,
            headline,
            summary: `O piloto ${accept.reason}. ${runnerUp ? `${runnerUp.team.shortName} ainda monitora a situação.` : 'Negociação esfriou.'}`,
            status: 'descartado',
          });
          news.push({
            id: `news_ref_${state.year}_${state.round}_${targetDrv.id}`,
            dateLabel,
            headline,
            summary: `Bastidores: ${targetDrv.name} ${accept.reason}.`,
            category: 'Mercado',
          });
        }
      }
    }
  }

  // 4. Optional player mid-season pre-contract offer (when contract expiring or exit clause hot, never overriding locked signed pre-contract)
  if (
    windowStep === 2 &&
    !state.signedPlayerPreContract &&
    !playerPreContractOffer &&
    state.player.contractYearsLeft <= 1
  ) {
    const pRank = ctx.standingsRankMap.get(state.player.id) ?? 12;
    const playerDrv = drivers.find((d) => d.id === state.player.id);
    const pTeam = teams.find((t) => t.id === playerDrv?.teamId) ?? tierTeams[0];
    const interestedTeams = tierTeams
      .filter((t) => t.id !== pTeam.id)
      .sort((a, b) => b.carRating - a.carRating);
    const strongCandidate =
      pRank <= 4
        ? interestedTeams[0]
        : pRank <= 10
          ? interestedTeams[Math.min(1, interestedTeams.length - 1)]
          : interestedTeams[interestedTeams.length - 1];
    const competingTeam = interestedTeams.find((t) => t.id !== strongCandidate?.id);

    if (strongCandidate && rng() < 0.72) {
      const salaryMult = pRank <= 3 ? 1.22 : pRank <= 8 ? 1.08 : 0.96;
      const offeredSalary = Math.max(
        40,
        Math.round(Math.max(state.player.salary, strongCandidate.tier === 'F1' ? 1400 : 220) * salaryMult)
      );
      const role: ContractOffer['role'] =
        pRank <= 3 ? 'Primeiro Piloto' : pRank <= 9 ? 'Igualdade' : 'Segundo Piloto';
      const targetPos = Math.max(1, Math.min(15, Math.round(22 - strongCandidate.carRating * 0.2)));
      playerPreContractOffer = {
        id: `pre_player_${strongCandidate.id}_${nextYear}`,
        teamId: strongCandidate.id,
        tier: strongCandidate.tier,
        teamName: strongCandidate.name,
        teamColor: strongCandidate.primaryColor,
        carRating: strongCandidate.carRating,
        salary: offeredSalary,
        years: strongCandidate.tier === 'F1' ? 2 : 1,
        role,
        winBonus: Math.round(offeredSalary * 0.03),
        targetPosition: targetPos,
        exitClause: targetPos <= 5 ? 'Liberação se carro ficar fora do Top 6 construtores' : 'Saída livre após 1 temporada',
        hasExitClause: true,
        isPreContract: true,
        competingTeamName: competingTeam?.shortName,
        contractReason: `Pré-contrato para ${nextYear} — você cumpre ${state.year} na ${pTeam.shortName}.`,
        managerNote: competingTeam
          ? `A ${strongCandidate.shortName} quer fechar antes que a ${competingTeam.shortName} faça proposta!`
          : `Oferta antecipada baseada na sua posição atual (P${pRank}) no campeonato.`,
      };
      news.push({
        id: `news_player_pre_${nextYear}`,
        dateLabel,
        headline: `${strongCandidate.shortName} envia pré-contrato para ${state.player.name}!`,
        summary: `Válido a partir de ${nextYear}. Você pode analisar, assinar ou recusar na aba Rumores do Paddock.`,
        category: 'Mercado',
        highlight: true,
      });
    }
  }

  return {
    teams,
    drivers,
    preContracts: preContracts.slice(0, 12),
    transferLog: transferLog.slice(0, 30),
    rumors,
    news,
    playerPreContractOffer,
  };
}

export function applyPreContractsAtSeasonEnd(params: {
  teams: TeamData[];
  drivers: AIDriver[];
  preContracts: PreContractAgreement[];
  playerId: string;
  targetYear: number;
}): {
  teams: TeamData[];
  drivers: AIDriver[];
  preContracts: PreContractAgreement[];
  records: TransferRecord[];
  news: NewsItem[];
} {
  const { teams, drivers, preContracts, playerId, targetYear } = params;
  const driverMap = new Map(drivers.map((d) => [d.id, d]));
  const records: TransferRecord[] = [];
  const news: NewsItem[] = [];

  const nextPre = preContracts.map((pc) => {
    if (pc.status !== 'assinado' || pc.targetYear !== targetYear) return pc;
    const drv = driverMap.get(pc.driverId);
    const toTeam = teams.find((t) => t.id === pc.toTeamId);
    if (!drv || drv.retired || drv.isPlayer || !toTeam || drv.tier !== toTeam.tier) {
      return { ...pc, status: 'cancelado' as const };
    }
    if (drv.teamId === toTeam.id) {
      return { ...pc, status: 'aplicado' as const };
    }
    const fromTeam = teams.find((t) => t.id === drv.teamId);
    if (!fromTeam) return { ...pc, status: 'cancelado' as const };

    // Swap atomically with a non-player seat at destination team to keep grid integrity 100%
    const swapTargetId = toTeam.drivers.find((id) => id !== playerId && id !== drv.id);
    const swapDrv = swapTargetId ? driverMap.get(swapTargetId) : undefined;
    if (!swapDrv || swapDrv.isPlayer || swapDrv.retired) {
      return { ...pc, status: 'cancelado' as const };
    }

    const fromIdx = fromTeam.drivers.indexOf(drv.id);
    const toIdx = toTeam.drivers.indexOf(swapDrv.id);
    if (fromIdx < 0 || toIdx < 0) return { ...pc, status: 'cancelado' as const };

    fromTeam.drivers[fromIdx] = swapDrv.id;
    toTeam.drivers[toIdx] = drv.id;

    swapDrv.teamId = fromTeam.id;
    swapDrv.contractYears = Math.max(1, swapDrv.contractYears - 1);

    drv.teamId = toTeam.id;
    drv.salary = pc.salary;
    drv.contractYears = pc.years;

    const headline = `Pré-contrato cumprido: ${drv.name} chega à ${toTeam.shortName} em ${targetYear}`;
    records.push({
      id: `tr_pc_done_${targetYear}_${drv.id}`,
      year: targetYear,
      tier: toTeam.tier,
      kind: 'pre_contrato',
      driverId: drv.id,
      driverName: drv.name,
      fromTeamId: fromTeam.id,
      fromTeamName: fromTeam.shortName,
      toTeamId: toTeam.id,
      toTeamName: toTeam.shortName,
      competingTeamName: pc.competingTeamName,
      salary: pc.salary,
      reason: pc.reason,
      headline,
    });
    news.push({
      id: `news_pc_done_${targetYear}_${drv.id}`,
      dateLabel: `Mercado ${targetYear}`,
      headline,
      summary: `${drv.name} deixou a ${fromTeam.shortName} após o fim do vínculo e assumiu vaga na ${toTeam.shortName}. ${pc.reason}`,
      category: 'Mercado',
      highlight: true,
    });

    return { ...pc, status: 'aplicado' as const };
  });

  return { teams, drivers, preContracts: nextPre, records, news };
}
