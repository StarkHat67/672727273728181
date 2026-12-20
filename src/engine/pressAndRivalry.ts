import type {
  CareerState,
  NewsEventType,
  NewsItem,
  RaceWeekendResult,
  RivalData,
  RivalEvolutionStage,
  TeamData,
} from '../types/game';
import type { RaceCarState } from './raceEngine';

const PRESS_OUTLETS = [
  'Diário do Paddock',
  'Telemetria F1',
  'Box Rápido',
  'Motorsport Global',
  'Gazeta da Velocidade',
  'Rádio Parc Fermé',
] as const;

export const NEWS_EVENT_META: Record<
  NewsEventType,
  { label: string; accent: string }
> = {
  vitoria_inesperada: { label: 'Zebra', accent: '#FACC15' },
  corrida: { label: 'GP', accent: '#38BDF8' },
  abandono: { label: 'Abandono', accent: '#EF4444' },
  crise: { label: 'Crise', accent: '#F97316' },
  transferencia: { label: 'Mercado', accent: '#A855F7' },
  disputa_interna: { label: 'Interna', accent: '#EC4899' },
  sequencia_negativa: { label: 'Má Fase', accent: '#FB7185' },
  campeonato: { label: 'Título', accent: '#10B981' },
  rivalidade: { label: 'Rivalidade', accent: '#E10600' },
  regulamento: { label: 'Regulamento', accent: '#94A3B8' },
  bastidores: { label: 'Bastidores', accent: '#CBD5E1' },
};

export const RIVAL_STAGE_META: Record<
  RivalEvolutionStage,
  { label: string; color: string; desc: string }
> = {
  emergente: {
    label: 'Emergente',
    color: '#38BDF8',
    desc: 'Primeiros encontros quentes na pista — respeito cauteloso.',
  },
  intensa: {
    label: 'Intensa',
    color: '#F59E0B',
    desc: 'Disputa acirrada: portas fechadas e pressão psicológica alta.',
  },
  historica: {
    label: 'Histórica',
    color: '#E10600',
    desc: 'Feudo multitemporada que define o campeonato e o comportamento em pista.',
  },
  pacificada: {
    label: 'Pacificada',
    color: '#10B981',
    desc: 'Rivalidade limpa baseada em respeito mútuo — menos toques, mais ritmo.',
  },
};

export interface RivalBehaviorModifiers {
  stage: RivalEvolutionStage;
  defenseMult: number;      // 1.00 - 1.28
  attackChanceMult: number; // 0.96 - 1.35
  errorRiskMult: number;    // 0.92 - 1.26
  paceEdgeSec: number;      // 0.00 - 0.08 (faster lap when side-by-side)
  pressureBonus: number;    // 0.00 - 0.25
  summaryTags: string[];
}

export function getRivalEvolutionStage(rival: RivalData | null | undefined): RivalEvolutionStage {
  if (!rival) return 'emergente';
  const seasons = rival.seasonsActive ?? 1;
  if (rival.arcResolution === 'respeito' && rival.intensity < 50) {
    return 'pacificada';
  }
  if (
    seasons >= 3 ||
    (seasons >= 2 && rival.intensity >= 70) ||
    (rival.incidents >= 3 && rival.intensity >= 75)
  ) {
    return 'historica';
  }
  if (rival.intensity >= 55 || rival.arcResolution === 'guerra') {
    return 'intensa';
  }
  return 'emergente';
}

/**
 * Translates a saved rivalry (intensity, resolution, multi-season history)
 * into real on-track AI behavior deltas used by raceEngine.ts.
 */
export function getRivalBehaviorModifiers(rival: RivalData | null | undefined): RivalBehaviorModifiers {
  if (!rival) {
    return {
      stage: 'emergente',
      defenseMult: 1,
      attackChanceMult: 1,
      errorRiskMult: 1,
      paceEdgeSec: 0,
      pressureBonus: 0,
      summaryTags: [],
    };
  }

  const stage = getRivalEvolutionStage(rival);
  const intensityN = Math.max(0, Math.min(1, rival.intensity / 100));
  const seasons = Math.max(1, rival.seasonsActive ?? 1);
  const seasonBoost = Math.min(0.08, (seasons - 1) * 0.04);
  const isWar = rival.arcResolution === 'guerra';
  const isRespect = rival.arcResolution === 'respeito';

  const defenseMult = Number(
    Math.min(
      1.28,
      Math.max(1.0, 1 + intensityN * 0.16 + (isWar ? 0.08 : isRespect ? -0.04 : 0) + seasonBoost * 0.6)
    ).toFixed(2)
  );
  const attackChanceMult = Number(
    Math.min(
      1.35,
      Math.max(0.96, 1 + intensityN * 0.18 + (isWar ? 0.14 : isRespect ? -0.06 : 0) + seasonBoost * 0.6)
    ).toFixed(2)
  );
  const errorRiskMult = Number(
    Math.min(
      1.26,
      Math.max(0.92, 1 + (isWar ? 0.14 : isRespect ? -0.08 : intensityN * 0.08) + (stage === 'historica' ? 0.05 : 0))
    ).toFixed(2)
  );
  const paceEdgeSec = Number(
    Math.min(0.08, Math.max(0, intensityN * 0.04 + (stage === 'historica' ? 0.03 : isWar ? 0.025 : isRespect ? 0.015 : 0))).toFixed(3)
  );
  const pressureBonus = Number(
    Math.min(0.25, intensityN * 0.14 + (stage === 'historica' ? 0.08 : isWar ? 0.06 : 0)).toFixed(2)
  );

  const summaryTags: string[] = [];
  const defPct = Math.round((defenseMult - 1) * 100);
  const atkPct = Math.round((attackChanceMult - 1) * 100);
  const errPct = Math.round((errorRiskMult - 1) * 100);
  if (defPct > 0) summaryTags.push(`Defesa +${defPct}%`);
  if (atkPct > 0) summaryTags.push(`Ataque +${atkPct}%`);
  if (errPct >= 5) summaryTags.push(`Risco de erro +${errPct}%`);
  if (errPct <= -5) summaryTags.push(`Limpeza +${Math.abs(errPct)}%`);
  if (paceEdgeSec >= 0.03) summaryTags.push(`Adrenalina +${paceEdgeSec.toFixed(2)}s/v`);

  return {
    stage,
    defenseMult,
    attackChanceMult,
    errorRiskMult,
    paceEdgeSec,
    pressureBonus,
    summaryTags,
  };
}

interface NewsTemplate {
  id: string;
  headline: string;
  summary: string;
}

function fillVars(text: string, vars: Record<string, string | number>): string {
  return text.replace(/\{(\w+)\}/g, (_, k: string) => String(vars[k] ?? ''));
}

function hashSeed(input: string | number): number {
  const s = String(input);
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function pickTemplate(
  templates: NewsTemplate[],
  usedIds: Set<string>,
  seed: number
): NewsTemplate {
  const fresh = templates.filter((t) => !usedIds.has(t.id));
  const pool = fresh.length > 0 ? fresh : templates;
  const idx = Math.abs(seed) % pool.length;
  return pool[idx];
}

function pickOutlet(seed: number): string {
  return PRESS_OUTLETS[Math.abs(seed) % PRESS_OUTLETS.length];
}

// ==================== RICH CONTEXT-DRIVEN TEMPLATE BANKS ====================

const UPSET_WIN_TEMPLATES: NewsTemplate[] = [
  {
    id: 'tpl_upset_1',
    headline: 'ZEBRA HISTÓRICA: {winner} ({team}) vence o {gp} largando em P{grid}!',
    summary: 'Contrapondo toda a lógica do grid, {winner} levou a {team} ao lugar mais alto do pódio após ganhar {gain} posições em {gp}.',
  },
  {
    id: 'tpl_upset_2',
    headline: 'O impossível aconteceu: {team} cala o paddock com triunfo de {winner}',
    summary: 'Com carro abaixo do pelotão de ponta, {winner} executou uma prova impecável para bater {p2} por {gap} no {gp}.',
  },
  {
    id: 'tpl_upset_3',
    headline: 'Dia de glória inesperada: {winner} choca favoritas no {gp}',
    summary: 'Ninguém apostava na {team} antes das luzes se apagarem, mas {winner} dominou a reta final e deixou o paddock em choque.',
  },
  {
    id: 'tpl_upset_4',
    headline: 'Virada épica! {winner} sai de P{grid} para conquistar o {gp}',
    summary: 'Estratégia agressiva e ritmo cirúrgico colocaram {winner} ({team}) à frente de {p2} na bandeirada do {gp}.',
  },
];

const WIN_TEMPLATES: NewsTemplate[] = [
  {
    id: 'tpl_win_1',
    headline: '{winner} impõe ritmo forte e conquista o {gp} pela {team}',
    summary: 'À frente de {p2} ({gap}), {winner} confirmou a boa fase no {gp}. {dotd} ficou com o troféu de Piloto do Dia.',
  },
  {
    id: 'tpl_win_2',
    headline: 'Autoridade total: {winner} cruza em primeiro no {gp}',
    summary: 'Sem dar brechas na reta final, {winner} garantiu mais 25 pontos para a {team} diante de {p2} e {p3}.',
  },
  {
    id: 'tpl_win_3',
    headline: '{winner} controla a pressão e fatura o {gp}',
    summary: 'O domingo na {tier} terminou com festa na garagem da {team}. {p2} tentou reagir, mas fechou {gap} atrás.',
  },
  {
    id: 'tpl_win_4',
    headline: 'Soberano no {gp}: {winner} amplia moral na {tier}',
    summary: 'Com {p2} e {p3} completando o pódio, {winner} saiu consagrado da etapa {round} em {gp}.',
  },
];

const PODIUM_PLAYER_TEMPLATES: NewsTemplate[] = [
  {
    id: 'tpl_pod_1',
    headline: '{player} sobe ao pódio (P{pos}) e empolga a {playerTeam} no {gp}',
    summary: '{winner} levou a vitória, mas {player} arrancou um resultado sólido para somar pontos valiosos na {tier}.',
  },
  {
    id: 'tpl_pod_2',
    headline: 'Estouro de champanhe: {player} garante P{pos} no {gp}',
    summary: 'Regularidade e freadas precisas renderam mais um troféu para {player} na corrida vencida por {winner}.',
  },
  {
    id: 'tpl_pod_3',
    headline: 'Pódio de peso para {player} atrás de {winner} no {gp}',
    summary: 'O resultado mantém {player} ({playerPts} pts) firme entre os protagonistas após {round} etapas.',
  },
];

const MIDFIELD_PLAYER_TEMPLATES: NewsTemplate[] = [
  {
    id: 'tpl_mid_1',
    headline: '{player} soma pontos com P{pos} em dia de vitória de {winner}',
    summary: 'Em corrida movimentada no {gp}, {player} ({playerTeam}) fechou na frente do pelotão intermediário enquanto {winner} vencia.',
  },
  {
    id: 'tpl_mid_2',
    headline: 'Etapa de controle: {player} termina o {gp} em P{pos}',
    summary: '{winner} superou {p2} na disputa pela ponta; para {player}, o foco já vira a próxima etapa após o P{pos}.',
  },
  {
    id: 'tpl_mid_3',
    headline: 'Batalha dura no meio do grid rende P{pos} a {player}',
    summary: 'Com {dotd} eleito Piloto do Dia no {gp}, {player} garantiu posição sólida diante de uma prova exigente.',
  },
];

const DNF_PLAYER_TEMPLATES: NewsTemplate[] = [
  {
    id: 'tpl_dnf_p1',
    headline: 'Pesadelo no {gp}: {player} abandona na volta {lap}',
    summary: 'O problema ({reason}) encerrou cedo a corrida de {player} pela {playerTeam}, custando pontos preciosos na {tier}.',
  },
  {
    id: 'tpl_dnf_p2',
    headline: 'Zero pontos! {reason} tira {player} do {gp}',
    summary: 'Na volta {lap}, a {playerTeam} viu seu piloto parar fora da pista. A pressão aumenta antes da próxima etapa.',
  },
  {
    id: 'tpl_dnf_p3',
    headline: 'Fim prematuro para {player} no {gp} ({reason})',
    summary: 'Enquanto {winner} vencia, {player} amargou o abandono e vê a distância para o líder {leader} subir para {gapPts} pts.',
  },
];

const DNF_AI_TEMPLATES: NewsTemplate[] = [
  {
    id: 'tpl_dnf_ai1',
    headline: 'Reviravolta! {driver} ({team}) abandona o {gp}',
    summary: 'Postulante direto em P{rank} no campeonato, {driver} parou na volta {lap} ({reason}) e perdeu terreno valioso.',
  },
  {
    id: 'tpl_dnf_ai2',
    headline: 'Drama nos boxes: {driver} deixa o {gp} mais cedo',
    summary: 'Um abandono por {reason} na volta {lap} tirou {driver} da zona de pontos e sacudiu a tabela da {tier}.',
  },
  {
    id: 'tpl_dnf_ai3',
    headline: 'Falha cara custa o {gp} a {driver} ({team})',
    summary: 'A {team} vai investigar o problema ({reason}) que tirou {driver} de combate na volta {lap}.',
  },
];

const CRISIS_TEAM_TEMPLATES: NewsTemplate[] = [
  {
    id: 'tpl_crisis_t1',
    headline: 'CRISE NA {team}: equipe sai zerada do {gp}',
    summary: 'Com ambos os carros fora dos pontos ({note}), diretoria e engenheiros da {team} enfrentam cobrança aberta no paddock.',
  },
  {
    id: 'tpl_crisis_t2',
    headline: 'Alarme vermelho na garagem da {team} após o {gp}',
    summary: 'Projetada para brigar no topo, a {team} vive domingo para esquecer ({note}) e vê rivais abrirem vantagem.',
  },
  {
    id: 'tpl_crisis_t3',
    headline: 'Clima pesado na {team} depois de fiasco em {gp}',
    summary: 'Reunião de emergência nos boxes após atuação muito abaixo da meta da equipe ({note}).',
  },
];

const CRISIS_PLAYER_TEMPLATES: NewsTemplate[] = [
  {
    id: 'tpl_crisis_p1',
    headline: 'Tensão máxima: relação de {player} com a {team} atinge nível crítico',
    summary: 'Com confiança da equipe em {rel}% e moral em {moral}%, bastidores apontam desgaste profundo na temporada {year}.',
  },
  {
    id: 'tpl_crisis_p2',
    headline: 'Imprensa questiona permanência de {player} na {team}',
    summary: 'O ambiente interno deteriorou ({rel}% de relação). Uma resposta urgente em pista é cobrada antes das próximas etapas.',
  },
];

const STREAK_NEG_TEMPLATES: NewsTemplate[] = [
  {
    id: 'tpl_str_1',
    headline: 'Sequência negativa preocupa: {driver} acumula {count} provas {kind}',
    summary: 'Sem conseguir reagir na {tier}, {driver} ({team}) viu sua moral balançar e precisa encerrar o jejum logo.',
  },
  {
    id: 'tpl_str_2',
    headline: 'Calvário de {driver}: já são {count} etapas {kind}',
    summary: 'O contraste entre o início da temporada e a fase atual acende o alerta na garagem da {team}.',
  },
  {
    id: 'tpl_str_3',
    headline: 'Pressão cresce sobre {driver} após série ruim na {tier}',
    summary: 'Com {count} corridas consecutivas {kind}, comentaristas do paddock questionam se falta carro ou confiança.',
  },
];

const TITLE_FIGHT_TEMPLATES: NewsTemplate[] = [
  {
    id: 'tpl_tit_lead',
    headline: 'TROCA DE LÍDER! {leader} assume a ponta da {tier} após o {gp}',
    summary: '{leader} ({leaderPts} pts) superou {second} ({secondPts} pts) na tabela. Restam {left} etapas na disputa pelo título.',
  },
  {
    id: 'tpl_tit_tight1',
    headline: 'Fogo no campeonato: apenas {ptsGap} pts separam {leader} e {second}',
    summary: 'Depois do {gp}, a briga pela taça da {tier} está totalmente aberta faltando {left} corrida(s).',
  },
  {
    id: 'tpl_tit_tight2',
    headline: 'Equilíbrio extremo: {leader} segura liderança por {ptsGap} pts',
    summary: '{second} mantém a pressão máxima a cada GP. Qualquer abandono pode decidir a {tier} em {year}.',
  },
  {
    id: 'tpl_tit_dom',
    headline: '{leader} dispara na {tier} com {ptsGap} pts sobre {second}',
    summary: 'O ritmo consistente após {round} etapas deixa {leader} muito perto de administrar a conquista de {year}.',
  },
];

const INTERNAL_BATTLE_TEMPLATES: NewsTemplate[] = [
  {
    id: 'tpl_int_1',
    headline: 'Faíscas na {team}: {a} e {b} empatam ponto a ponto',
    summary: 'Após chegarem colados no {gp}, apenas {ptsGap} pts separam os dois pilotos da {team} na tabela da {tier}.',
  },
  {
    id: 'tpl_int_2',
    headline: 'Disputa interna ferve dentro da {team} entre {a} e {b}',
    summary: 'Com ambos disputando espaço direto em pista no {gp}, a chefia terá trabalho para equilibrar estratégias.',
  },
  {
    id: 'tpl_int_3',
    headline: 'Duelo de garagem: {a} leva a melhor sobre {b} no {gp}',
    summary: 'A disputa pelo status de primeiro piloto da {team} ganhou mais um capítulo quente na etapa {round}.',
  },
];

const RIVAL_CLASH_TEMPLATES: NewsTemplate[] = [
  {
    id: 'tpl_riv_1',
    headline: 'Mais um capítulo: {player} e {rival} cruzam separados por milímetros no {gp}',
    summary: 'O duelo direto levou a rivalidade para {intensity}/100 ({stage}). Placar no ano: {pWins} x {rWins}.',
  },
  {
    id: 'tpl_riv_2',
    headline: 'Domínio no duelo: {streakName} embala {streak} vitórias seguidas sobre {other}',
    summary: 'A rivalidade ({stage}) segue quente e já mexe com a postura defensiva e agressividade dos pilotos em pista.',
  },
  {
    id: 'tpl_riv_3',
    headline: 'Rivalidade {stage}: clima entre {player} e {rival} atinge {intensity}/100',
    summary: 'As marcas dos últimos confrontos transformaram cada ultrapassagem entre os dois em jogo de nervos.',
  },
];

export interface StandingEntryLike {
  driver: { id: string; name: string; surname: string; teamId: string; isPlayer?: boolean };
  team: TeamData | undefined;
  points: number;
}

export interface PostRacePressParams {
  prevState: CareerState;
  nextState: CareerState;
  result: RaceWeekendResult;
  finalOrder: RaceCarState[];
  standingsBefore: StandingEntryLike[];
  standingsAfter: StandingEntryLike[];
  swapOrderEvent?: {
    teammateId: string;
    teammateName: string;
    outcome: 'accepted' | 'refused';
    lap: number;
  };
  rivalWonH2H?: boolean;
  rivalStageChanged?: { from: RivalEvolutionStage; to: RivalEvolutionStage } | null;
}

/**
 * Generates non-repetitive, data-driven press articles from the actual saved race & season state.
 */
export function generatePostRacePressCoverage(params: PostRacePressParams): {
  items: NewsItem[];
} {
  const {
    prevState,
    nextState,
    result,
    finalOrder,
    standingsBefore,
    standingsAfter,
    swapOrderEvent,
    rivalStageChanged,
  } = params;

  const year = prevState.year;
  const round = result.round;
  const baseSeed = hashSeed(`${prevState.seed}-${year}-${round}-${result.gpName}`);
  const usedIds = new Set<string>(
    prevState.newsFeed
      .slice(0, 20)
      .map((n) => n.templateId)
      .filter((id): id is string => Boolean(id))
  );

  const items: NewsItem[] = [];
  const pushItem = (
    eventType: NewsEventType,
    category: NewsItem['category'],
    tpl: NewsTemplate,
    vars: Record<string, string | number>,
    opts: {
      idSuffix: string;
      severity?: NewsItem['severity'];
      highlight?: boolean;
      dateLabel?: string;
      relatedDriverIds?: string[];
      relatedTeamId?: string;
    }
  ) => {
    usedIds.add(tpl.id);
    items.push({
      id: `news_${eventType}_${year}_${round}_${opts.idSuffix}`,
      dateLabel: opts.dateLabel ?? `${prevState.tier} · Etapa ${round}`,
      headline: fillVars(tpl.headline, vars),
      summary: fillVars(tpl.summary, vars),
      category,
      eventType,
      outlet: pickOutlet(baseSeed + items.length * 17),
      templateId: tpl.id,
      severity: opts.severity ?? 'normal',
      highlight: Boolean(opts.highlight || opts.severity === 'breaking'),
      relatedDriverIds: opts.relatedDriverIds,
      relatedTeamId: opts.relatedTeamId,
      round,
      year,
    });
  };

  const activeTeams = prevState.teams.filter((t) => t.tier === prevState.tier);
  const sortedRatings = activeTeams
    .map((t) => (t.carRating ?? 70))
    .sort((a, b) => b - a);
  const topBench = sortedRatings.length >= 2 ? (sortedRatings[0] + sortedRatings[1]) / 2 : sortedRatings[0] ?? 75;

  const winnerCar = finalOrder.find((c) => !c.dnf && c.position === 1) ?? finalOrder[0];
  const p2Car = finalOrder.find((c) => !c.dnf && c.position === 2);
  const p3Car = finalOrder.find((c) => !c.dnf && c.position === 3);
  const playerCar = finalOrder.find((c) => c.isPlayer);
  const winnerTeam = winnerCar ? prevState.teams.find((t) => t.id === winnerCar.teamId) : undefined;
  const playerTeam =
    prevState.teams.find((t) => t.drivers.includes(prevState.player.id)) ??
    prevState.teams.find((t) => t.tier === prevState.tier);
  const playerTeamId = playerTeam?.id;

  const gapP2Sec =
    winnerCar && p2Car
      ? `${Math.max(0.1, p2Car.totalTimeSec - winnerCar.totalTimeSec).toFixed(1)}s`
      : '—';
  const winnerGrid = winnerCar?.gridPos ?? 1;
  const winnerCarRating = winnerTeam?.carRating ?? 75;
  const isUpsetWin = Boolean(
    winnerCar &&
      ((winnerGrid >= 8 && round >= 1) ||
        (winnerCarRating <= topBench - 5.5 && activeTeams.length >= 5))
  );

  const leaderAfter = standingsAfter[0];
  const secondAfter = standingsAfter[1];
  const leaderBefore = standingsBefore[0];
  const playerAfter = standingsAfter.find((s) => s.driver.isPlayer);
  const playerPts = playerAfter?.points ?? 0;
  const leaderPts = leaderAfter?.points ?? 0;
  const remainingRaces = Math.max(0, prevState.calendar.length - nextState.round);

  const resolvedGpName = result.gpName || 'GP';

  const baseVars: Record<string, string | number> = {
    winner: winnerCar?.name ?? result.podium[0]?.name ?? 'Vencedor',
    team: winnerTeam?.shortName ?? winnerTeam?.name ?? 'Equipe',
    p2: p2Car?.surname ?? result.podium[1]?.name ?? '2º colocado',
    p3: p3Car?.surname ?? result.podium[2]?.name ?? '3º colocado',
    gap: gapP2Sec,
    grid: winnerGrid,
    gain: Math.max(0, winnerGrid - 1),
    gp: resolvedGpName,
    dotd: result.driverOfTheDay || winnerCar?.surname || 'Destaque',
    player: prevState.player.surname,
    playerTeam: playerTeam?.shortName ?? 'Equipe',
    pos: result.finishPos,
    playerPts,
    tier: prevState.tier,
    round,
    year,
    leader: leaderAfter?.driver.surname ?? 'Líder',
    leaderPts,
    second: secondAfter?.driver.surname ?? 'Vice',
    secondPts: secondAfter?.points ?? 0,
    ptsGap: Math.max(0, leaderPts - (secondAfter?.points ?? 0)),
    gapPts: Math.max(0, leaderPts - playerPts),
    left: remainingRaces,
  };

  // 1. LEAD STORY: Upset win / Player DNF / Player Win / Podium / Regular GP
  if (isUpsetWin && winnerCar) {
    pushItem(
      'vitoria_inesperada',
      'Corrida',
      pickTemplate(UPSET_WIN_TEMPLATES, usedIds, baseSeed + 1),
      baseVars,
      {
        idSuffix: 'upset',
        severity: 'breaking',
        highlight: true,
        dateLabel: `Destaque · Etapa ${round}`,
        relatedDriverIds: [winnerCar.driverId],
        relatedTeamId: winnerCar.teamId,
      }
    );
  } else if (result.dnf) {
    pushItem(
      'abandono',
      'Corrida',
      pickTemplate(DNF_PLAYER_TEMPLATES, usedIds, baseSeed + 2),
      {
        ...baseVars,
        lap: playerCar?.dnfLap ?? 'final',
        reason: playerCar?.dnfReason ?? 'falha mecânica',
      },
      {
        idSuffix: 'player_dnf',
        severity: 'high',
        highlight: true,
        relatedDriverIds: [prevState.player.id],
        relatedTeamId: playerTeamId,
      }
    );
  } else if (result.finishPos === 1) {
    pushItem(
      'corrida',
      'Corrida',
      pickTemplate(WIN_TEMPLATES, usedIds, baseSeed + 3),
      baseVars,
      {
        idSuffix: 'win',
        severity: 'high',
        highlight: true,
        relatedDriverIds: [prevState.player.id],
        relatedTeamId: playerTeamId,
      }
    );
  } else if (result.finishPos <= 3) {
    pushItem(
      'corrida',
      'Corrida',
      pickTemplate(PODIUM_PLAYER_TEMPLATES, usedIds, baseSeed + 4),
      baseVars,
      {
        idSuffix: 'pod',
        highlight: true,
        relatedDriverIds: [prevState.player.id],
        relatedTeamId: playerTeamId,
      }
    );
  } else {
    pushItem(
      'corrida',
      'Corrida',
      pickTemplate(MIDFIELD_PLAYER_TEMPLATES, usedIds, baseSeed + 5),
      baseVars,
      {
        idSuffix: 'mid',
        relatedDriverIds: [prevState.player.id, ...(winnerCar ? [winnerCar.driverId] : [])],
        relatedTeamId: playerTeamId,
      }
    );
  }

  // 2. CHAMPIONSHIP TITLE FIGHT / LEAD CHANGE
  if (standingsAfter.length >= 2 && round >= 2) {
    const leadChanged = Boolean(
      leaderBefore && leaderAfter && leaderBefore.driver.id !== leaderAfter.driver.id
    );
    const ptsGap = leaderAfter.points - secondAfter.points;
    if (leadChanged) {
      pushItem(
        'campeonato',
        'Corrida',
        TITLE_FIGHT_TEMPLATES[0],
        baseVars,
        {
          idSuffix: 'lead_change',
          severity: 'breaking',
          highlight: true,
          dateLabel: `Campeonato · Etapa ${round}`,
          relatedDriverIds: [leaderAfter.driver.id, secondAfter.driver.id],
        }
      );
    } else if (round >= 3 && ptsGap <= 15 && remainingRaces <= 14) {
      pushItem(
        'campeonato',
        'Corrida',
        pickTemplate(TITLE_FIGHT_TEMPLATES.slice(1, 3), usedIds, baseSeed + 7),
        baseVars,
        {
          idSuffix: 'title_tight',
          severity: remainingRaces <= 4 ? 'breaking' : 'high',
          highlight: remainingRaces <= 4,
          dateLabel: `Campeonato · Etapa ${round}`,
          relatedDriverIds: [leaderAfter.driver.id, secondAfter.driver.id],
        }
      );
    } else if (round >= 5 && ptsGap >= 40) {
      pushItem(
        'campeonato',
        'Corrida',
        TITLE_FIGHT_TEMPLATES[3],
        baseVars,
        {
          idSuffix: 'title_dom',
          dateLabel: `Campeonato · Etapa ${round}`,
          relatedDriverIds: [leaderAfter.driver.id, secondAfter.driver.id],
        }
      );
    }
  }

  // 3. HIGH-PROFILE AI DNF
  const topDnfCar = finalOrder
    .filter((c) => c.dnf && !c.isPlayer)
    .sort((a, b) => {
      const ra = standingsBefore.findIndex((s) => s.driver.id === a.driverId);
      const rb = standingsBefore.findIndex((s) => s.driver.id === b.driverId);
      return (ra === -1 ? 99 : ra) - (rb === -1 ? 99 : rb);
    })[0];
  if (topDnfCar) {
    const rank = Math.max(1, standingsBefore.findIndex((s) => s.driver.id === topDnfCar.driverId) + 1);
    if (rank <= 6 || topDnfCar.driverId === prevState.rival?.driverId) {
      const t = prevState.teams.find((tm) => tm.id === topDnfCar.teamId);
      pushItem(
        'abandono',
        'Corrida',
        pickTemplate(DNF_AI_TEMPLATES, usedIds, baseSeed + 11),
        {
          ...baseVars,
          driver: topDnfCar.name,
          team: t?.shortName ?? t?.name ?? 'Equipe',
          rank,
          lap: topDnfCar.dnfLap ?? 'final',
          reason: topDnfCar.dnfReason ?? 'falha técnica',
        },
        {
          idSuffix: `ai_dnf_${topDnfCar.driverId}`,
          severity: rank <= 3 ? 'high' : 'normal',
          relatedDriverIds: [topDnfCar.driverId],
          relatedTeamId: topDnfCar.teamId,
        }
      );
    }
  }

  // 4. TEAM CRISIS (top team double DNF / 0 pts) OR PLAYER-TEAM CRISIS
  const crisisTeam = activeTeams
    .filter((tm) => (tm.carRating ?? 70) >= topBench - 6)
    .map((tm) => {
      const carsOfTeam = finalOrder.filter((c) => c.teamId === tm.id);
      const dnfs = carsOfTeam.filter((c) => c.dnf).length;
      const inPts = carsOfTeam.filter((c) => !c.dnf && c.position <= 10).length;
      return { tm, dnfs, inPts, total: carsOfTeam.length };
    })
    .find((entry) => entry.total >= 2 && (entry.dnfs === 2 || entry.inPts === 0));

  if (crisisTeam && items.length < 5) {
    pushItem(
      'crise',
      'Bastidores',
      pickTemplate(CRISIS_TEAM_TEMPLATES, usedIds, baseSeed + 13),
      {
        ...baseVars,
        team: crisisTeam.tm.shortName,
        note: crisisTeam.dnfs === 2 ? 'abandono duplo' : 'nenhum carro no Top 10',
      },
      {
        idSuffix: `crisis_${crisisTeam.tm.id}`,
        severity: 'high',
        highlight: true,
        dateLabel: `Crise · Etapa ${round}`,
        relatedTeamId: crisisTeam.tm.id,
      }
    );
  } else if (
    (nextState.player.stats.relacaoEquipe < 35 || nextState.player.stats.moral < 35) &&
    items.length < 5
  ) {
    pushItem(
      'crise',
      'Bastidores',
      pickTemplate(CRISIS_PLAYER_TEMPLATES, usedIds, baseSeed + 15),
      {
        ...baseVars,
        team: playerTeam?.shortName ?? 'Equipe',
        rel: Math.round(nextState.player.stats.relacaoEquipe),
        moral: Math.round(nextState.player.stats.moral),
      },
      {
        idSuffix: 'crisis_player',
        severity: 'high',
        dateLabel: `Bastidores · Etapa ${round}`,
        relatedDriverIds: [prevState.player.id],
        relatedTeamId: playerTeamId,
      }
    );
  }

  // 5. NEGATIVE STREAK (player or top contender)
  const playerResults = nextState.seasonResults;
  if (playerResults.length >= 3 && items.length < 5) {
    const last3 = playerResults.slice(-3);
    const dnfCount = last3.filter((res) => res.dnf).length;
    const noPtsCount = last3.filter((res) => res.finishPos > 10 || res.dnf).length;
    const topCarExpected = (playerTeam?.carRating ?? 70) >= topBench - 4;
    const noPodium4 = playerResults.length >= 4 && playerResults.slice(-4).every((res) => res.finishPos > 3);

    if (dnfCount >= 2) {
      pushItem(
        'sequencia_negativa',
        'Bastidores',
        pickTemplate(STREAK_NEG_TEMPLATES, usedIds, baseSeed + 19),
        { ...baseVars, driver: prevState.player.name, team: playerTeam?.shortName ?? 'Equipe', count: dnfCount, kind: 'com abandono recente' },
        {
          idSuffix: 'streak_dnf',
          severity: 'high',
          dateLabel: `Má Fase · Etapa ${round}`,
          relatedDriverIds: [prevState.player.id],
        }
      );
    } else if (noPtsCount >= 3) {
      pushItem(
        'sequencia_negativa',
        'Bastidores',
        pickTemplate(STREAK_NEG_TEMPLATES, usedIds, baseSeed + 20),
        { ...baseVars, driver: prevState.player.name, team: playerTeam?.shortName ?? 'Equipe', count: noPtsCount, kind: 'fora dos pontos' },
        {
          idSuffix: 'streak_pts',
          dateLabel: `Má Fase · Etapa ${round}`,
          relatedDriverIds: [prevState.player.id],
        }
      );
    } else if (topCarExpected && noPodium4) {
      pushItem(
        'sequencia_negativa',
        'Bastidores',
        pickTemplate(STREAK_NEG_TEMPLATES, usedIds, baseSeed + 21),
        { ...baseVars, driver: prevState.player.name, team: playerTeam?.shortName ?? 'Equipe', count: 4, kind: 'sem pódio' },
        {
          idSuffix: 'streak_pod',
          dateLabel: `Má Fase · Etapa ${round}`,
          relatedDriverIds: [prevState.player.id],
        }
      );
    }
  }

  // 6. INTERNAL TEAMMATE BATTLE (swap order or neck-and-neck points)
  if (swapOrderEvent) {
    items.push({
      id: `news_swap_${year}_${round}`,
      dateLabel: `Interna · Etapa ${round}`,
      headline:
        swapOrderEvent.outcome === 'refused'
          ? `CLIMA QUENTE: ${swapOrderEvent.teammateName} recusa ordem de equipe!`
          : `Troca na ${playerTeam?.shortName ?? 'Equipe'} acende tensão no ${result.gpName}`,
      summary:
        swapOrderEvent.outcome === 'refused'
          ? `Na volta ${swapOrderEvent.lap}, o companheiro ignorou a ordem de ceder a vaga a ${prevState.player.surname}. A rivalidade interna explodiu.`
          : `Na volta ${swapOrderEvent.lap}, ${swapOrderEvent.teammateName} abriu passagem para ${prevState.player.surname}, aumentando o atrito na garagem.`,
      category: 'Bastidores',
      eventType: 'disputa_interna',
      outlet: pickOutlet(baseSeed + 23),
      severity: swapOrderEvent.outcome === 'refused' ? 'breaking' : 'high',
      highlight: swapOrderEvent.outcome === 'refused',
      relatedDriverIds: [prevState.player.id, swapOrderEvent.teammateId],
      relatedTeamId: playerTeamId,
      round,
      year,
    });
  } else if (round >= 3 && playerTeam && items.length < 5) {
    const mateEntry = standingsAfter.find(
      (s) => s.driver.teamId === playerTeam.id && !s.driver.isPlayer
    );
    const mateCar = mateEntry ? finalOrder.find((c) => c.driverId === mateEntry.driver.id) : undefined;
    if (
      mateEntry &&
      playerAfter &&
      mateCar &&
      playerCar &&
      !mateCar.dnf &&
      !playerCar.dnf &&
      Math.abs(mateCar.position - playerCar.position) <= 2 &&
      Math.abs(mateEntry.points - playerAfter.points) <= 14
    ) {
      pushItem(
        'disputa_interna',
        'Bastidores',
        pickTemplate(INTERNAL_BATTLE_TEMPLATES, usedIds, baseSeed + 25),
        {
          ...baseVars,
          team: playerTeam.shortName,
          a: playerCar.position < mateCar.position ? prevState.player.surname : mateEntry.driver.surname,
          b: playerCar.position < mateCar.position ? mateEntry.driver.surname : prevState.player.surname,
          ptsGap: Math.abs(playerAfter.points - mateEntry.points),
        },
        {
          idSuffix: 'internal_tight',
          dateLabel: `Interna · Etapa ${round}`,
          relatedDriverIds: [prevState.player.id, mateEntry.driver.id],
          relatedTeamId: playerTeam.id,
        }
      );
    }
  }

  // 7. RIVALRY EVOLUTION / CLOSE CLASH
  const nextRival = nextState.rival;
  if (nextRival && items.length < 5) {
    const rivalCar = finalOrder.find((c) => c.driverId === nextRival.driverId);
    const closeFinish = Boolean(
      rivalCar && playerCar && !rivalCar.dnf && !playerCar.dnf && Math.abs(rivalCar.position - playerCar.position) <= 2
    );
    const streakHit = (nextRival.streakCount ?? 0) >= 3 && Boolean(nextRival.streakHolder);
    const stageMeta = RIVAL_STAGE_META[getRivalEvolutionStage(nextRival)];

    if (rivalStageChanged || streakHit || closeFinish) {
      const streakPlayer = nextRival.streakHolder === 'player';
      const chosenTpl = rivalStageChanged
        ? RIVAL_CLASH_TEMPLATES[2]
        : streakHit
          ? RIVAL_CLASH_TEMPLATES[1]
          : RIVAL_CLASH_TEMPLATES[0];
      pushItem(
        'rivalidade',
        'Bastidores',
        chosenTpl,
        {
          ...baseVars,
          rival: nextRival.name,
          intensity: nextRival.intensity,
          stage: stageMeta.label,
          pWins: nextRival.playerWinsH2H,
          rWins: nextRival.rivalWinsH2H,
          streakName: streakPlayer ? prevState.player.surname : nextRival.name,
          other: streakPlayer ? nextRival.name : prevState.player.surname,
          streak: nextRival.streakCount ?? 0,
        },
        {
          idSuffix: rivalStageChanged ? `riv_stage_${rivalStageChanged.to}` : streakHit ? 'riv_streak' : 'riv_clash',
          severity: rivalStageChanged?.to === 'historica' ? 'breaking' : 'high',
          highlight: Boolean(rivalStageChanged),
          dateLabel: `Rivalidade · Etapa ${round}`,
          relatedDriverIds: [prevState.player.id, nextRival.driverId],
        }
      );
    }
  }

  return { items: items.slice(0, 5) };
}

export interface SeasonStorylineSnapshot {
  titleGapText: string;
  titleHeadline: string;
  playerStreakText: string | null;
  crisisTeamText: string | null;
  rivalStageLabel: string | null;
  rivalBehaviorTags: string[];
}

/**
 * Derives live journalistic context straight from the saved CareerState so the
 * Press & Rivalries screen feels alive even when loading an older save.
 */
export function getSeasonStorylineSnapshot(
  state: CareerState,
  standings: StandingEntryLike[]
): SeasonStorylineSnapshot {
  const leader = standings[0];
  const second = standings[1];
  const gap = leader && second ? Math.max(0, leader.points - second.points) : 0;

  const titleGapText =
    leader && second
      ? `${leader.driver.surname} +${gap} pts sobre ${second.driver.surname}`
      : 'Temporada começando';
  const titleHeadline =
    state.seasonResults.length === 0
      ? 'Abertura do campeonato'
      : gap <= 12
        ? 'Disputa franca pelo título'
        : gap >= 35
          ? `${leader?.driver.surname ?? 'Líder'} controla a tabela`
          : 'Luta aberta nas próximas etapas';

  let playerStreakText: string | null = null;
  if (state.seasonResults.length >= 2) {
    const last3 = state.seasonResults.slice(-3);
    const wins = last3.filter((r) => r.finishPos === 1).length;
    const pods = last3.filter((r) => r.finishPos <= 3).length;
    const dnfs = last3.filter((r) => r.dnf).length;
    if (wins >= 2) playerStreakText = `${wins} vitórias nas últimas ${last3.length} provas`;
    else if (dnfs >= 2) playerStreakText = `Série negativa: ${dnfs} abandonos recentes`;
    else if (pods === 3) playerStreakText = '3 pódios consecutivos';
    else if (last3.length === 3 && last3.every((r) => r.finishPos > 10 || r.dnf)) {
      playerStreakText = '3 etapas sem pontuar';
    }
  }

  let crisisTeamText: string | null = null;
  if (state.player.stats.relacaoEquipe < 35) {
    crisisTeamText = `Tensão interna: relação ${Math.round(state.player.stats.relacaoEquipe)}%`;
  } else if (state.player.stats.moral < 35) {
    crisisTeamText = `Moral em baixa (${Math.round(state.player.stats.moral)}%)`;
  }

  const mods = getRivalBehaviorModifiers(state.rival);
  return {
    titleGapText,
    titleHeadline,
    playerStreakText,
    crisisTeamText,
    rivalStageLabel: state.rival ? RIVAL_STAGE_META[mods.stage].label : null,
    rivalBehaviorTags: mods.summaryTags,
  };
}
