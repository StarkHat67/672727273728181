import { DIRECTIVE_PRESETS, REGULATION_PRESETS } from '../data/livingWorld';
import {
  CarDeptKey,
  CareerState,
  CarUpgrades,
  NewsItem,
  RegulationEraRecord,
  RegulationPreset,
  RegulationSummary,
  RegulationSystemState,
  RegulationTeamShift,
  TeamData,
  TeamNextGenPrep,
  TeamPowerSnapshot,
  UpcomingRegulation,
} from '../types/game';
import { ensureCarDevelopment, ensureTeamCarDev } from './carDevelopment';

export const NEXT_GEN_BUDGET_CHUNK_M = 2.5;
export const NEXT_GEN_RP_CHUNK = 70;

const DEFAULT_WEIGHTS: Record<CarDeptKey, number> = {
  aero: 0.28,
  motor: 0.24,
  suspensao: 0.18,
  chassi: 0.16,
  confiabilidade: 0.14,
};

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

function normalizeWeights(w?: Partial<Record<CarDeptKey, number>>): Record<CarDeptKey, number> {
  const raw: Record<CarDeptKey, number> = {
    aero: w?.aero ?? DEFAULT_WEIGHTS.aero,
    motor: w?.motor ?? DEFAULT_WEIGHTS.motor,
    suspensao: w?.suspensao ?? DEFAULT_WEIGHTS.suspensao,
    chassi: w?.chassi ?? DEFAULT_WEIGHTS.chassi,
    confiabilidade: w?.confiabilidade ?? DEFAULT_WEIGHTS.confiabilidade,
  };
  const sum = Object.values(raw).reduce((a, b) => a + b, 0) || 1;
  return {
    aero: Number((raw.aero / sum).toFixed(3)),
    motor: Number((raw.motor / sum).toFixed(3)),
    suspensao: Number((raw.suspensao / sum).toFixed(3)),
    chassi: Number((raw.chassi / sum).toFixed(3)),
    confiabilidade: Number((raw.confiabilidade / sum).toFixed(3)),
  };
}

function pickPreset(list: RegulationPreset[], seed: number, avoidId?: string): RegulationPreset {
  const pool = list.filter((p) => p.id !== avoidId);
  const target = pool.length > 0 ? pool : list;
  const idx = Math.abs(seed) % target.length;
  return target[idx];
}

function buildUpcoming(
  preset: RegulationPreset,
  targetYear: number,
  announcedYear: number,
  triggerReason: string
): UpcomingRegulation {
  return {
    targetYear,
    presetId: preset.id,
    kind: preset.kind ?? 'major',
    title: preset.title,
    summary: preset.summary,
    effectLine: preset.effectLine,
    paceDeltaSec: preset.paceDeltaSec,
    wearMult: preset.wearMult,
    deptWeights: normalizeWeights(preset.deptWeights),
    triggerReason,
    announcedYear,
  };
}

function makeDefaultPrep(team: TeamData, posHint = 5): TeamNextGenPrep {
  const isTop = posHint <= 2;
  const focusPct = isTop ? 15 : posHint <= 6 ? 25 : 30;
  const baseAdapt = Math.round(clamp(70 + (team.carRating - 78) * 0.9, 55, 92));
  return {
    focusPct,
    investedBudgetM: 0,
    investedRp: 0,
    conceptProgress: Math.round(clamp(12 + (team.budget / 260) * 14 + (focusPct / 60) * 10, 10, 40)),
    adaptationLevel: baseAdapt,
    lastSeasonDelta: 0,
  };
}

/**
 * ATR-like aerodynamic testing restriction scale (1-10 in F1 constructors).
 * Leaders get less testing time; backmarkers get significantly more.
 */
export function getAtrTestingBonus(constructorPos: number): number {
  const clampedPos = clamp(constructorPos || 5, 1, 10);
  // P1 => -4, P2 => -2.5, P5 => 0, P8 => +3, P10 => +5
  return Number((clampedPos - 5) * 1.05 - (clampedPos === 1 ? 0.5 : 0));
}

export function createInitialRegulationSystem(
  teams: TeamData[],
  seed = 1001,
  startYear = 2025
): RegulationSystemState {
  const f1Teams = teams.filter((t) => t.tier === 'F1').sort((a, b) => b.carRating - a.carRating);
  const teamPrep: Record<string, TeamNextGenPrep> = {};
  f1Teams.forEach((t, idx) => {
    teamPrep[t.id] = makeDefaultPrep(t, idx + 1);
  });

  const nextMajorRegYear = startYear <= 2025 ? 2026 : startYear + 3;
  const firstPreset = pickPreset(REGULATION_PRESETS, seed + nextMajorRegYear);
  const leader = f1Teams[0];

  const initialSnapshot: TeamPowerSnapshot = {
    year: startYear,
    isRegYear: false,
    dominantTeamId: leader?.id,
    dominantTeamName: leader?.shortName,
    dominantStreak: 1,
    ratings: f1Teams.map((t, idx) => ({
      teamId: t.id,
      teamName: t.shortName,
      color: t.primaryColor,
      rating: t.carRating,
      constructorPos: idx + 1,
    })),
  };

  return {
    currentEraYear: 2022,
    currentEraTitle: 'Era Efeito Solo',
    nextMajorRegYear,
    dominantTeamId: leader?.id ?? null,
    dominantTeamName: leader?.shortName ?? null,
    dominantStreak: 1,
    upcoming:
      nextMajorRegYear - startYear <= 1
        ? buildUpcoming(
            firstPreset,
            nextMajorRegYear,
            startYear,
            'Mudança estrutural programada do ciclo técnico da categoria.'
          )
        : null,
    teamPrep,
    eraHistory: [],
    powerHistory: [initialSnapshot],
  };
}

export function ensureRegulationSystem(state: CareerState): RegulationSystemState {
  const rs = state.regulationSystem;
  if (rs && typeof rs === 'object' && rs.teamPrep && Array.isArray(rs.eraHistory)) {
    const f1Teams = state.teams.filter((t) => t.tier === 'F1');
    let patched = false;
    const nextPrep = { ...rs.teamPrep };
    f1Teams.forEach((t, idx) => {
      if (!nextPrep[t.id]) {
        nextPrep[t.id] = makeDefaultPrep(t, idx + 1);
        patched = true;
      }
    });
    if (!patched) return rs;
    return { ...rs, teamPrep: nextPrep };
  }

  const created = createInitialRegulationSystem(state.teams, state.seed, state.year);
  if (state.activeRegulation) {
    created.currentEraYear = state.activeRegulation.year;
    created.currentEraTitle = state.activeRegulation.title;
  }
  return created;
}

export function getTeamNextGenPrep(state: CareerState, teamId: string): TeamNextGenPrep {
  const rs = ensureRegulationSystem(state);
  if (rs.teamPrep[teamId]) return rs.teamPrep[teamId];
  const team = state.teams.find((t) => t.id === teamId);
  return team
    ? makeDefaultPrep(team, 5)
    : {
        focusPct: 20,
        investedBudgetM: 0,
        investedRp: 0,
        conceptProgress: 15,
        adaptationLevel: 70,
        lastSeasonDelta: 0,
      };
}

/**
 * Allows the player (or team leadership) to redirect next-season focus between 0% and 60%.
 * Higher focus accelerates next-year concept readiness while trading a slight current-year R&D efficiency cost.
 */
export function setPlayerNextGenFocus(
  state: CareerState,
  focusPct: number
): { ok: boolean; state: CareerState; message: string } {
  const team = state.teams.find((t) => t.drivers.includes(state.player.id));
  if (!team || team.tier !== 'F1') {
    return { ok: false, state, message: 'O planejamento de novo regulamento é exclusivo da Fórmula 1.' };
  }
  const cleanPct = clamp(Math.round(focusPct / 5) * 5, 0, 60);
  const rs = ensureRegulationSystem(state);
  const cur = getTeamNextGenPrep(state, team.id);
  const nextPrep: TeamNextGenPrep = { ...cur, focusPct: cleanPct };

  return {
    ok: true,
    message: `Foco no carro de ${state.year + 1} ajustado para ${cleanPct}%.`,
    state: {
      ...state,
      regulationSystem: {
        ...rs,
        teamPrep: { ...rs.teamPrep, [team.id]: nextPrep },
      },
    },
  };
}

/**
 * Direct early investment in next year's car from the R&D budget pool or resource points.
 */
export function investInNextGenCar(
  state: CareerState,
  mode: 'budget' | 'rp'
): { ok: boolean; state: CareerState; message: string } {
  const team = state.teams.find((t) => t.drivers.includes(state.player.id));
  if (!team || team.tier !== 'F1') {
    return { ok: false, state, message: 'Disponível apenas para equipes de Fórmula 1.' };
  }

  const rs = ensureRegulationSystem(state);
  const cur = getTeamNextGenPrep(state, team.id);
  if (cur.conceptProgress >= 100) {
    return { ok: false, state, message: `O conceito do carro de ${state.year + 1} já atingiu 100% de maturação.` };
  }

  const carDev = ensureCarDevelopment(state);
  const teamDev = { ...ensureTeamCarDev(team, state) };
  const deptAvg =
    (Object.values(teamDev.departments).reduce((s, d) => s + d.efficiency, 0) /
      Math.max(1, Object.keys(teamDev.departments).length)) ||
    75;
  const effMult = clamp(0.85 + (deptAvg - 72) * 0.012, 0.78, 1.22);

  if (mode === 'budget') {
    const rem = Number((teamDev.rdBudgetTotalM - teamDev.rdBudgetSpentM).toFixed(1));
    if (rem < NEXT_GEN_BUDGET_CHUNK_M) {
      return {
        ok: false,
        state,
        message: `Orçamento de P&D insuficiente (precisa US$ ${NEXT_GEN_BUDGET_CHUNK_M.toFixed(1)}M; restam US$ ${rem.toFixed(1)}M).`,
      };
    }
    const gain = Math.round(14 * effMult);
    const nextProgress = clamp(cur.conceptProgress + gain, 0, 100);
    teamDev.rdBudgetSpentM = Number((teamDev.rdBudgetSpentM + NEXT_GEN_BUDGET_CHUNK_M).toFixed(1));

    return {
      ok: true,
      message: `Investimento de US$ ${NEXT_GEN_BUDGET_CHUNK_M.toFixed(1)}M no carro de ${state.year + 1}: prontidão subiu +${nextProgress - cur.conceptProgress}% (${nextProgress}%).`,
      state: {
        ...state,
        carDevelopment: {
          ...carDev,
          teams: { ...carDev.teams, [team.id]: teamDev },
        },
        regulationSystem: {
          ...rs,
          teamPrep: {
            ...rs.teamPrep,
            [team.id]: {
              ...cur,
              investedBudgetM: Number((cur.investedBudgetM + NEXT_GEN_BUDGET_CHUNK_M).toFixed(1)),
              conceptProgress: nextProgress,
            },
          },
        },
      },
    };
  }

  // RP investment
  if (state.resourcePoints < NEXT_GEN_RP_CHUNK) {
    return {
      ok: false,
      state,
      message: `PR insuficiente (precisa ${NEXT_GEN_RP_CHUNK} PR; você tem ${state.resourcePoints} PR).`,
    };
  }
  const gain = Math.round(10 * effMult);
  const nextProgress = clamp(cur.conceptProgress + gain, 0, 100);

  return {
    ok: true,
    message: `Engenharia antecipada (${NEXT_GEN_RP_CHUNK} PR): prontidão para ${state.year + 1} subiu +${nextProgress - cur.conceptProgress}% (${nextProgress}%).`,
    state: {
      ...state,
      resourcePoints: state.resourcePoints - NEXT_GEN_RP_CHUNK,
      regulationSystem: {
        ...rs,
        teamPrep: {
          ...rs.teamPrep,
          [team.id]: {
            ...cur,
            investedRp: cur.investedRp + NEXT_GEN_RP_CHUNK,
            conceptProgress: nextProgress,
          },
        },
      },
    },
  };
}

/**
 * Called after each F1 race weekend: advances next-year concept readiness for ALL F1 teams
 * and lets AI teams dynamically pivot focus based on championship position & upcoming rules.
 */
export function advanceRegulationRound(
  state: CareerState,
  teamStandingsOrder: string[]
): { state: CareerState; news: NewsItem[] } {
  if (state.tier !== 'F1') return { state, news: [] };
  const rs = ensureRegulationSystem(state);
  const carDev = ensureCarDevelopment(state);
  const f1Teams = state.teams.filter((t) => t.tier === 'F1');
  const playerTeam = f1Teams.find((t) => t.drivers.includes(state.player.id));
  const totalRounds = Math.max(1, state.calendar.length);
  const seasonProgress = state.round / totalRounds;
  const isRegNextYear = Boolean(rs.upcoming && rs.upcoming.targetYear === state.year + 1);
  const news: NewsItem[] = [];

  const nextPrepMap: Record<string, TeamNextGenPrep> = { ...rs.teamPrep };
  const nextCarDevTeams = { ...carDev.teams };

  f1Teams.forEach((team) => {
    const posIdx = teamStandingsOrder.indexOf(team.id);
    const rank = posIdx >= 0 ? posIdx + 1 : 6;
    const prev = nextPrepMap[team.id] ?? makeDefaultPrep(team, rank);
    const teamDev = ensureTeamCarDev(team, state);
    let focusPct = prev.focusPct;
    let investedBudgetM = prev.investedBudgetM;
    let nextBudgetSpent = teamDev.rdBudgetSpentM;

    // AI teams intelligently decide when to switch focus to next year's car
    if (team.id !== playerTeam?.id) {
      if (isRegNextYear && seasonProgress >= 0.4) {
        if (rank <= 2) focusPct = seasonProgress > 0.8 ? 28 : 14;
        else if (rank <= 5) focusPct = seasonProgress > 0.65 ? 46 : 32;
        else focusPct = seasonProgress > 0.5 ? 55 : 42;
      } else if (seasonProgress >= 0.55) {
        if (rank <= 2) focusPct = 15;
        else if (rank <= 6) focusPct = 30;
        else focusPct = 42;
      } else {
        focusPct = rank <= 2 ? 10 : rank <= 5 ? 20 : 28;
      }

      // Midfield/wealthy AI teams periodically allocate extra R&D budget directly to next year
      const remBudget = teamDev.rdBudgetTotalM - nextBudgetSpent;
      if (seasonProgress >= 0.5 && isRegNextYear && rank >= 3 && remBudget >= 2.6 && state.round % 4 === 0) {
        investedBudgetM = Number((investedBudgetM + 2.0).toFixed(1));
        nextBudgetSpent = Number((nextBudgetSpent + 2.0).toFixed(1));
        nextCarDevTeams[team.id] = { ...teamDev, rdBudgetSpentM: nextBudgetSpent };
      }
    }

    const deptAvg =
      (Object.values(teamDev.departments).reduce((s, d) => s + d.efficiency, 0) /
        Math.max(1, Object.keys(teamDev.departments).length)) ||
      75;
    const budgetBonus = clamp(team.budget / 260, 0.72, 1.32);
    const atrMult = 1 + getAtrTestingBonus(rank) * 0.04; // Backmarkers gain testing advantage
    const regUrgency = isRegNextYear ? 1.18 : 0.92;
    const perRoundGain = ((focusPct / 100) * 3.8 + 0.55) * (0.85 + (deptAvg - 72) * 0.01) * budgetBonus * atrMult * regUrgency;

    nextPrepMap[team.id] = {
      ...prev,
      focusPct,
      investedBudgetM,
      conceptProgress: Number(clamp(prev.conceptProgress + perRoundGain, 0, 100).toFixed(1)),
    };
  });

  // Mid-season announcement if a dominant cycle makes FIA consider early rule tweaks
  let upcoming = rs.upcoming;
  if (!upcoming && rs.dominantStreak >= 2 && seasonProgress >= 0.45 && seasonProgress < 0.56) {
    const preset = pickPreset(DIRECTIVE_PRESETS, state.seed + state.year * 19);
    upcoming = buildUpcoming(
      preset,
      state.year + 1,
      state.year,
      `Ajuste técnico avaliado após domínio recente da ${rs.dominantTeamName ?? 'líder'}.`
    );
    news.push({
      id: `news_reg_dt_ann_${state.year}`,
      dateLabel: `FIA · Etapa ${state.round}`,
      headline: `FIA anuncia para ${state.year + 1}: ${preset.title}`,
      summary: `${preset.summary} Equipes já podem investir no conceito do próximo ano no Centro de P&D.`,
      category: 'Regulamento',
      highlight: true,
    });
  }

  return {
    news,
    state: {
      ...state,
      carDevelopment: {
        ...carDev,
        teams: nextCarDevTeams,
      },
      regulationSystem: {
        ...rs,
        upcoming,
        teamPrep: nextPrepMap,
      },
    },
  };
}

/**
 * Resolves offseason F1 team competitiveness evolution WITHOUT artificial annual resets.
 * Evaluates major eras, targeted technical directives, early next-gen investment, budget,
 * technical department quality, and ATR wind-tunnel balancing.
 */
export function applyOffseasonRegulations(params: {
  state: CareerState;
  nextYear: number;
  updatedTeamsBase: TeamData[];
  teamStandingsIds: string[]; // F1 constructors order P1..P10 from finished season
  isMovingToOrInF1: boolean;
  rng: () => number;
}): {
  teams: TeamData[];
  regulationSystem: RegulationSystemState;
  regulationSummary: RegulationSummary | null;
  activeRegulation: CareerState['activeRegulation'];
  news: NewsItem[];
  isMajorShift: boolean;
  regKind: 'major' | 'directive' | null;
} {
  const { state, nextYear, updatedTeamsBase, teamStandingsIds, isMovingToOrInF1, rng } = params;
  const rs = ensureRegulationSystem(state);
  const carDev = ensureCarDevelopment(state);
  const news: NewsItem[] = [];

  // Track constructors' dominant streak from the season that just ended
  const f1TeamsBase = updatedTeamsBase.filter((t) => t.tier === 'F1');
  const prevChampionId = state.tier === 'F1' ? (teamStandingsIds[0] ?? rs.dominantTeamId) : rs.dominantTeamId;
  const prevChampionTeam = f1TeamsBase.find((t) => t.id === prevChampionId);
  const nextDominantStreak =
    state.tier === 'F1' && prevChampionId
      ? prevChampionId === rs.dominantTeamId
        ? rs.dominantStreak + 1
        : 1
      : rs.dominantStreak;
  const prevStreakBeforeReset = rs.dominantStreak;
  const prevDominantName = rs.dominantTeamName;

  // Decide if this transition triggers a MAJOR regulation era, a targeted DIRECTIVE, or organic evolution
  const scheduledMajor = nextYear >= rs.nextMajorRegYear;
  const antiDominanceMajor = nextDominantStreak >= 3 && nextYear - rs.currentEraYear >= 2;
  const upcomingMatches = rs.upcoming && rs.upcoming.targetYear === nextYear ? rs.upcoming : null;

  const isMajorShift = isMovingToOrInF1 && (scheduledMajor || antiDominanceMajor || upcomingMatches?.kind === 'major');
  const isDirective =
    isMovingToOrInF1 &&
    !isMajorShift &&
    (upcomingMatches?.kind === 'directive' ||
      (nextDominantStreak >= 2 && nextYear - rs.currentEraYear >= 1) ||
      (rng() < 0.36 && nextYear - rs.currentEraYear >= 1));

  const regKind: 'major' | 'directive' | null = isMajorShift ? 'major' : isDirective ? 'directive' : null;

  let activePreset: RegulationPreset | null = null;
  let triggerReason = '';
  let weights: Record<CarDeptKey, number> = DEFAULT_WEIGHTS;

  if (isMajorShift) {
    if (upcomingMatches?.kind === 'major') {
      activePreset =
        REGULATION_PRESETS.find((p) => p.id === upcomingMatches.presetId) ??
        pickPreset(REGULATION_PRESETS, nextYear + state.seed);
      triggerReason = upcomingMatches.triggerReason;
    } else if (antiDominanceMajor) {
      activePreset = pickPreset(REGULATION_PRESETS, nextYear * 3 + state.seed);
      triggerReason = `Revisão antecipada anti-dominância após ${nextDominantStreak} títulos consecutivos da ${prevChampionTeam?.shortName ?? 'líder'}.`;
    } else {
      activePreset = pickPreset(REGULATION_PRESETS, nextYear + state.seed);
      triggerReason = 'Ciclo estrutural de renovação técnica da Fórmula 1.';
    }
    weights = normalizeWeights(activePreset.deptWeights);
  } else if (isDirective) {
    if (upcomingMatches?.kind === 'directive') {
      activePreset =
        DIRECTIVE_PRESETS.find((p) => p.id === upcomingMatches.presetId) ??
        pickPreset(DIRECTIVE_PRESETS, nextYear + state.seed);
      triggerReason = upcomingMatches.triggerReason;
    } else {
      activePreset = pickPreset(DIRECTIVE_PRESETS, nextYear * 7 + state.seed);
      triggerReason = 'Esclarecimento técnico de meio de ciclo para reequilibrar o pelotão.';
    }
    weights = normalizeWeights(activePreset.deptWeights);
  }

  const f1Ranks = new Map<string, number>();
  const orderedIds = teamStandingsIds.length > 0
    ? teamStandingsIds
    : [...f1TeamsBase].sort((a, b) => b.carRating - a.carRating).map((t) => t.id);
  orderedIds.forEach((id, idx) => f1Ranks.set(id, idx + 1));

  // Normalize budgets across F1 grid so rich vs lean teams are scored fairly
  const budgets = f1TeamsBase.map((t) => t.budget);
  const minBudget = Math.min(...budgets, 80);
  const maxBudget = Math.max(...budgets, 220);

  const nextTeamPrep: Record<string, TeamNextGenPrep> = { ...rs.teamPrep };
  const teamShifts: RegulationTeamShift[] = [];

  const updatedTeams = updatedTeamsBase.map((team) => {
    if (team.tier !== 'F1') {
      // Lower tiers: gentle organic evolution, NO artificial wipeout
      const drift = Math.round((rng() - 0.48) * 2);
      const nextRating = clamp(team.carRating + drift, 30, 95);
      return { ...team, carRating: nextRating };
    }

    const beforeRating = team.carRating;
    const rank = f1Ranks.get(team.id) ?? 6;
    const prep = rs.teamPrep[team.id] ?? makeDefaultPrep(team, rank);
    const teamDev = ensureTeamCarDev(team, state);

    // Weighted technical department quality for this rule set (0-100)
    const techQuality = Math.round(
      teamDev.departments.aero.efficiency * weights.aero +
        teamDev.departments.motor.efficiency * weights.motor +
        teamDev.departments.suspensao.efficiency * weights.suspensao +
        teamDev.departments.chassi.efficiency * weights.chassi +
        teamDev.departments.confiabilidade.efficiency * weights.confiabilidade
    );

    const budgetScore = Math.round(
      clamp(45 + ((team.budget - minBudget) / Math.max(1, maxBudget - minBudget)) * 52, 35, 98)
    );
    const investmentScore = Math.round(clamp(prep.conceptProgress, 0, 100));
    const atrBonus = getAtrTestingBonus(rank); // negative for top teams, positive for midfield/backmarkers

    let nextCarRating = beforeRating;
    const nextUpgrades: CarUpgrades = { ...team.upgrades };
    let adaptationScore = prep.adaptationLevel;
    let delta = 0;
    let reason = '';

    if (isMajorShift && activePreset) {
      // Breakthrough / misstep variance (controlled so investment & engineering genuinely drive outcomes)
      const innovationRoll = (rng() - 0.5) * 18;
      // Slight dominance complacency / rule-target penalty for multi-year champions
      const domFatigue =
        team.id === prevChampionId && nextDominantStreak >= 2 ? -(nextDominantStreak - 1) * 4.5 : 0;

      adaptationScore = Math.round(
        clamp(
          investmentScore * 0.36 +
            techQuality * 0.30 +
            budgetScore * 0.18 +
            (55 + atrBonus * 2.2) * 0.16 +
            domFatigue +
            innovationRoll,
          26,
          98
        )
      );

      // Translate adaptation into rating change relative to a soft target ceiling so midfielders can surge!
      const rawSwing = (adaptationScore - 61) * 0.26;
      const targetAnchor = Math.round(clamp(74 + (adaptationScore - 40) * 0.36, 70, 94));
      delta = Math.round(clamp(rawSwing * 0.65 + (targetAnchor - beforeRating) * 0.45, -10, 10));
      nextCarRating = clamp(beforeRating + delta, 69, 95);

      // Apply department-weighted upgrade shifts (no flat wipe!)
      (Object.keys(nextUpgrades) as (keyof CarUpgrades)[]).forEach((branch) => {
        const wKey: CarDeptKey = branch === 'pneus' ? 'suspensao' : branch;
        const wMult = 0.65 + weights[wKey] * 2.1;
        const bNoise = (rng() - 0.5) * 2.4;
        const bDelta = Math.round(delta * clamp(wMult, 0.7, 1.35) + bNoise);
        nextUpgrades[branch] = clamp(nextUpgrades[branch] + bDelta, 66, 97);
      });

      if (delta >= 4 && rank >= 4) {
        reason = `Investiu cedo (${investmentScore}%) e acertou o conceito técnico sob as novas regras.`;
      } else if (delta >= 2) {
        reason = `Boa leitura técnica (${techQuality}%) e transição bem planejada.`;
      } else if (delta <= -4 && rank <= 2) {
        reason = `Pagou o preço do foco no título (${investmentScore}% no novo carro) e sofreu na adaptação.`;
      } else if (delta <= -2) {
        reason = `Errou a janela do conceito inicial (adaptação ${adaptationScore}%) e precisará recuperar ao longo do ano.`;
      } else {
        reason = `Transição equilibrada (adaptação ${adaptationScore}%), mantendo base competitiva.`;
      }
    } else if (isDirective && activePreset) {
      const innovationRoll = (rng() - 0.5) * 6;
      const adaptDir = clamp(
        techQuality * 0.48 + investmentScore * 0.24 + budgetScore * 0.18 + (50 + atrBonus * 1.8) * 0.1 + innovationRoll,
        35,
        96
      );
      delta = Math.round(clamp((adaptDir - 66) * 0.12, -3, 3));
      if (team.id === prevChampionId && nextDominantStreak >= 2 && delta > 0) {
        delta = 0; // targeted directives rarely extend a dominant team's margin
      }
      nextCarRating = clamp(beforeRating + delta, 69, 96);
      adaptationScore = Math.round(clamp(prep.adaptationLevel + (delta >= 0 ? 3 : -4), 35, 98));

      (Object.keys(nextUpgrades) as (keyof CarUpgrades)[]).forEach((branch) => {
        const wKey: CarDeptKey = branch === 'pneus' ? 'suspensao' : branch;
        if (weights[wKey] >= 0.25) {
          nextUpgrades[branch] = clamp(nextUpgrades[branch] + delta, 67, 97);
        }
      });

      reason =
        delta > 0
          ? `Aproveitou a diretiva graças à força em ${techQuality >= 80 ? 'engenharia' : 'adaptação'}.`
          : delta < 0
            ? `Precisou redesenhar soluções após a diretiva técnica (${activePreset.title}).`
            : `Impacto neutro diante da diretiva técnica.`;
    } else {
      // ORGANIC OFFSEASON — ZERO ARTIFICIAL RESET!
      // Teams keep what they built; progress comes from next-gen investment, budget, tech quality, ATR & natural convergence.
      const adaptRecovery = Math.round(clamp((techQuality - 68) * 0.35 + (budgetScore - 55) * 0.18 + 5, 2, 14));
      const newAdapt = Math.round(clamp(prep.adaptationLevel + adaptRecovery, 40, 98));
      const catchupPush = prep.adaptationLevel < 72 ? (72 - prep.adaptationLevel) * 0.08 : 0;
      // Diminishing returns near 94+ ceiling + slight ATR pressure keep the grid organically competitive
      const ceilingDrag = beforeRating >= 93 ? -(beforeRating - 92) * 0.55 : 0;
      const carryGain =
        (investmentScore - 36) * 0.06 +
        (techQuality - 76) * 0.04 +
        (budgetScore - 65) * 0.03 +
        atrBonus * 0.22 +
        catchupPush +
        ceilingDrag;
      const noise = (rng() - 0.5) * 1.4;
      delta = Math.round(clamp(carryGain + noise, -2, 3));

      // Keep top end naturally hard to hold without erasing earned strength
      if (beforeRating >= 94 && delta > 0) delta = 0;
      nextCarRating = clamp(beforeRating + delta, 69, 95);
      adaptationScore = newAdapt;

      // Preserve every branch upgrade faithfully (only gentle directional evolution!)
      (Object.keys(nextUpgrades) as (keyof CarUpgrades)[]).forEach((branch) => {
        const branchDrift = delta !== 0 && rng() < 0.7 ? (delta > 0 ? 1 : -1) : 0;
        nextUpgrades[branch] = clamp(nextUpgrades[branch] + branchDrift, 66, 95);
      });

      if (delta >= 2) reason = `Evolução contínua com boa base no carro de ${nextYear} (${investmentScore}%).`;
      else if (delta <= -1) reason = `Ritmo de evolução abaixo dos rivais por menor investimento antecipado (${investmentScore}%) ou limite ATR.`;
      else reason = `Manteve a base técnica conquistada na temporada anterior.`;
    }

    // Store next-gen prep reset for the fresh season while preserving adaptation level & history
    nextTeamPrep[team.id] = {
      focusPct: rank <= 2 ? 12 : rank <= 6 ? 22 : 28,
      investedBudgetM: 0,
      investedRp: 0,
      conceptProgress: Math.round(clamp(10 + (budgetScore - 50) * 0.18 + (techQuality - 70) * 0.15, 8, 28)),
      adaptationLevel: adaptationScore,
      lastSeasonDelta: delta,
      lastReason: reason,
    };

    teamShifts.push({
      teamId: team.id,
      teamName: team.shortName,
      teamColor: team.primaryColor,
      beforeRating,
      afterRating: nextCarRating,
      delta,
      adaptationScore,
      investmentScore,
      techQualityScore: techQuality,
      budgetScore,
      atrPenalty: Number((-atrBonus).toFixed(1)),
      reason,
    });

    return {
      ...team,
      carRating: nextCarRating,
      upgrades: nextUpgrades,
    };
  });

  // Sort shifts to spot winners, losers, ended dominance, and midfield breakthroughs
  const sortedByDelta = [...teamShifts].sort((a, b) => Math.abs(b.delta) - Math.abs(a.delta));
  const winners = teamShifts
    .filter((s) => s.delta > 0)
    .sort((a, b) => b.delta - a.delta)
    .slice(0, 3)
    .map((s) => s.teamName);
  const losers = teamShifts
    .filter((s) => s.delta < 0)
    .sort((a, b) => a.delta - b.delta)
    .slice(0, 3)
    .map((s) => s.teamName);

  let endedDominanceOf: string | undefined;
  if (isMajorShift && prevStreakBeforeReset >= 2 && prevChampionId) {
    const domShift = teamShifts.find((s) => s.teamId === prevChampionId);
    const rankedAfter = [...teamShifts].sort((a, b) => b.afterRating - a.afterRating);
    const domAfterPos = rankedAfter.findIndex((s) => s.teamId === prevChampionId) + 1;
    if (domShift && (domShift.delta <= -3 || domAfterPos >= 3)) {
      endedDominanceOf = prevDominantName ?? domShift.teamName;
    }
  }

  const midfieldJump = teamShifts
    .filter((s) => {
      const prevRank = f1Ranks.get(s.teamId) ?? 6;
      return prevRank >= 5 && s.delta >= 3;
    })
    .sort((a, b) => b.delta - a.delta)[0];
  const midfieldRise = midfieldJump?.teamName;

  // Build next activeRegulation & summary modal if a rule change happened
  let regulationSummary: RegulationSummary | null = null;
  let nextActiveRegulation = state.activeRegulation ?? null;
  const nextEraHistory = [...rs.eraHistory];

  if (activePreset && regKind) {
    regulationSummary = {
      year: nextYear,
      kind: regKind,
      title: activePreset.title,
      summary: activePreset.summary,
      effectLine: activePreset.effectLine,
      paceDeltaSec: activePreset.paceDeltaSec,
      wearMult: activePreset.wearMult,
      triggerReason,
      endedDominanceOf,
      midfieldRise,
      winners: winners.length > 0 ? winners : [sortedByDelta[0]?.teamName ?? 'Grid'],
      losers: losers.length > 0 ? losers : [sortedByDelta[sortedByDelta.length - 1]?.teamName ?? 'Grid'],
      topShifts: sortedByDelta.slice(0, 4),
      allShifts: [...teamShifts].sort((a, b) => b.afterRating - a.afterRating),
    };

    const record: RegulationEraRecord = {
      id: `era_${nextYear}_${activePreset.id}`,
      year: nextYear,
      kind: regKind,
      title: activePreset.title,
      summary: activePreset.summary,
      effectLine: activePreset.effectLine,
      triggerReason,
      endedDominanceOf,
      midfieldRise,
      winners: regulationSummary.winners,
      losers: regulationSummary.losers,
      teamShifts: [...teamShifts].sort((a, b) => b.delta - a.delta),
    };
    nextEraHistory.unshift(record);

    if (isMajorShift) {
      nextActiveRegulation = {
        year: nextYear,
        title: activePreset.title,
        effectLine: activePreset.effectLine,
        paceDeltaSec: activePreset.paceDeltaSec,
        wearMult: activePreset.wearMult,
      };
      news.unshift({
        id: `news_reg_major_${nextYear}`,
        dateLabel: `Regulamento ${nextYear}`,
        headline: endedDominanceOf
          ? `Fim de era? ${activePreset.title} derruba a ${endedDominanceOf}!`
          : `Nova Era F1 ${nextYear}: ${activePreset.title}!`,
        summary: `${triggerReason} Vencedores: ${regulationSummary.winners.join(', ')} · Quedas: ${regulationSummary.losers.join(', ')}.${midfieldRise ? ` Destaque da ascensão: ${midfieldRise}!` : ''}`,
        category: 'Regulamento',
        highlight: true,
      });
    } else {
      news.unshift({
        id: `news_reg_dir_${nextYear}`,
        dateLabel: `Diretiva ${nextYear}`,
        headline: `Diretiva técnica em ${nextYear}: ${activePreset.title}`,
        summary: `${triggerReason} Mais afetadas: ${sortedByDelta.slice(0, 3).map((s) => `${s.teamName} (${s.delta >= 0 ? '+' : ''}${s.delta})`).join(', ')}.`,
        category: 'Regulamento',
        highlight: false,
      });
    }
  }

  // Schedule next major era dynamically (3-5 seasons out) & announce upcoming rule 1 year ahead!
  const nextMajorYear = isMajorShift
    ? nextYear + 3 + Math.floor(rng() * 3) // 3, 4, or 5 seasons
    : rs.nextMajorRegYear <= nextYear
      ? nextYear + 3
      : rs.nextMajorRegYear;

  let nextUpcoming: UpcomingRegulation | null = null;
  if (nextMajorYear === nextYear + 1) {
    const preset = pickPreset(REGULATION_PRESETS, nextMajorYear + state.seed, activePreset?.id);
    nextUpcoming = buildUpcoming(
      preset,
      nextMajorYear,
      nextYear,
      'Nova era técnica confirmada pela FIA para a próxima temporada.'
    );
    news.unshift({
      id: `news_reg_preview_${nextMajorYear}`,
      dateLabel: `Bastidores ${nextYear}`,
      headline: `Alerta ${nextMajorYear}: ${preset.title} confirmado!`,
      summary: `As equipes têm apenas 1 temporada para investir antecipadamente no novo carro antes da grande virada regulamentar.`,
      category: 'Regulamento',
      highlight: true,
    });
  } else if (nextDominantStreak >= 2 && nextYear - (isMajorShift ? nextYear : rs.currentEraYear) >= 2) {
    const preset = pickPreset(DIRECTIVE_PRESETS, (nextYear + 1) * 5 + state.seed);
    nextUpcoming = buildUpcoming(
      preset,
      nextYear + 1,
      nextYear,
      `Pacote de diretivas estudado diante da sequência dominante de ${nextDominantStreak} títulos.`
    );
  }

  // Record persistent power history snapshot for the new season
  const f1After = updatedTeams.filter((t) => t.tier === 'F1').sort((a, b) => b.carRating - a.carRating);
  const snapshot: TeamPowerSnapshot = {
    year: nextYear,
    isRegYear: Boolean(regKind),
    regKind: regKind ?? undefined,
    dominantTeamId: prevChampionId ?? undefined,
    dominantTeamName: prevChampionTeam?.shortName,
    dominantStreak: nextDominantStreak,
    ratings: f1After.map((t) => ({
      teamId: t.id,
      teamName: t.shortName,
      color: t.primaryColor,
      rating: t.carRating,
      constructorPos: f1Ranks.get(t.id) ?? 0,
    })),
  };

  return {
    teams: updatedTeams,
    regulationSummary,
    activeRegulation: nextActiveRegulation,
    news,
    isMajorShift,
    regKind,
    regulationSystem: {
      currentEraYear: isMajorShift ? nextYear : rs.currentEraYear,
      currentEraTitle: isMajorShift && activePreset ? activePreset.title : rs.currentEraTitle,
      nextMajorRegYear: nextMajorYear,
      dominantTeamId: prevChampionId ?? null,
      dominantTeamName: prevChampionTeam?.shortName ?? null,
      dominantStreak: nextDominantStreak,
      upcoming: nextUpcoming,
      teamPrep: nextTeamPrep,
      eraHistory: nextEraHistory.slice(0, 25),
      powerHistory: [snapshot, ...rs.powerHistory.filter((p) => p.year !== nextYear)].slice(0, 25),
    },
  };
}
