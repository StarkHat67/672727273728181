import React, { useMemo, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  CheckCircle2,
  Clock,
  DollarSign,
  Factory,
  Gauge,
  History,
  Layers,
  Scale,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
  Trash2,
  TrendingDown,
  TrendingUp,
  Wind,
  Wrench,
  Zap,
} from 'lucide-react';
import { CIRCUITS } from '../data/circuits';
import {
  CAR_COMPONENTS,
  computeCarCircuitPerformance,
  DEV_DEPARTMENTS,
  DEV_SCOPE_CONFIG,
  ensureCarDevelopment,
  ensureTeamCarDev,
  getCircuitCarProfile,
  getMaxFactorySlots,
  getPlayerTeam,
  quoteComponentDevelopment,
} from '../engine/careerEngine';
import {
  CarComponentId,
  CarDeptKey,
  CareerState,
  DevelopmentRisk,
} from '../types/game';
import { RegulationsPanel } from './RegulationsPanel';
import { TeamBadge } from './TeamBadge';

type RdSubTab = 'components' | 'factory' | 'circuits' | 'regulations';

interface CarDevelopmentViewProps {
  state: CareerState;
  onStartComponentDev: (componentId: CarComponentId, scope: DevelopmentRisk, shareWithMate: boolean) => void;
  onRushOrder: (orderId: string) => void;
  onCancelOrder: (orderId: string) => void;
  onSetNextGenFocus?: (focusPct: number) => void;
  onInvestNextGen?: (mode: 'budget' | 'rp') => void;
}

const DEPT_ICONS: Record<CarDeptKey, React.FC<{ className?: string }>> = {
  aero: Wind,
  motor: Zap,
  suspensao: Activity,
  chassi: Layers,
  confiabilidade: ShieldCheck,
};

const BENCHMARK_IDS = ['monza', 'suzuka', 'monaco', 'singapore'] as const;

function formatDeltaSec(sec: number): string {
  const abs = Math.abs(sec).toFixed(2).replace('.', ',');
  if (sec < -0.005) return `−${abs}s`;
  if (sec > 0.005) return `+${abs}s`;
  return '0,00s';
}

function formatBudgetM(val: number): string {
  return `US$ ${val.toFixed(1).replace('.', ',')}M`;
}

export const CarDevelopmentView: React.FC<CarDevelopmentViewProps> = ({
  state,
  onStartComponentDev,
  onRushOrder,
  onCancelOrder,
  onSetNextGenFocus,
  onInvestNextGen,
}) => {
  const team = getPlayerTeam(state);
  const carDev = useMemo(() => ensureCarDevelopment(state), [state]);
  const teamDev = useMemo(() => ensureTeamCarDev(team, state), [team, state]);

  const [subTab, setSubTab] = useState<RdSubTab>('components');
  const [deptFilter, setDeptFilter] = useState<'all' | CarDeptKey>('all');
  const [riskScope, setRiskScope] = useState<DevelopmentRisk>('equilibrado');
  const [shareWithMate, setShareWithMate] = useState<boolean>(true);
  const [showAllGridLogs, setShowAllGridLogs] = useState<boolean>(false);

  const slotsMax = getMaxFactorySlots(team);
  const slotsUsed = teamDev.queue.length;
  const budgetRemainingM = Number(Math.max(0, teamDev.rdBudgetTotalM - teamDev.rdBudgetSpentM).toFixed(1));
  const budgetPct = Math.min(
    100,
    teamDev.rdBudgetTotalM > 0 ? Math.round((teamDev.rdBudgetSpentM / teamDev.rdBudgetTotalM) * 100) : 0
  );

  const nextCircuit = useMemo(() => {
    const cid = state.calendar[state.round] ?? state.calendar[0];
    return CIRCUITS.find((c) => c.id === cid) ?? CIRCUITS[0];
  }, [state.calendar, state.round]);

  const nextCircuitProfile = useMemo(() => getCircuitCarProfile(nextCircuit), [nextCircuit]);
  const nextCircuitPerf = useMemo(
    () => computeCarCircuitPerformance(team, nextCircuit, state, true),
    [team, nextCircuit, state]
  );

  const filteredComponents = useMemo(
    () => (deptFilter === 'all' ? CAR_COMPONENTS : CAR_COMPONENTS.filter((c) => c.dept === deptFilter)),
    [deptFilter]
  );

  const visibleLogs = useMemo(() => {
    const list = showAllGridLogs
      ? carDev.history
      : carDev.history.filter((entry) => entry.teamId === team.id || entry.isPlayerTeam);
    return list.slice(0, 24);
  }, [carDev.history, showAllGridLogs, team.id]);

  const benchmarkCircuits = useMemo(
    () => BENCHMARK_IDS.map((id) => CIRCUITS.find((c) => c.id === id)).filter((c): c is NonNullable<typeof c> => Boolean(c)),
    []
  );

  const gridComparisonTeams = useMemo(() => {
    const sameTier = state.teams.filter((t) => t.tier === state.tier);
    const sorted = [...sameTier].sort((a, b) => b.carRating - a.carRating);
    return sorted;
  }, [state.teams, state.tier]);

  const nextDeltaGood = nextCircuitPerf.paceDeltaSec < -0.02;
  const nextDeltaBad = nextCircuitPerf.paceDeltaSec > 0.02;

  return (
    <div className="space-y-5">
      {/* Executive R&D Header */}
      <div className="apex-hero-card p-5 sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-4 mb-5">
          <div className="flex items-start gap-3">
            <TeamBadge team={team} size="md" />
            <div>
              <h2 className="font-display text-3xl font-extrabold text-white leading-tight">
                Centro de P&amp;D · {team.carModel}
              </h2>
              <p className="text-sm text-slate-300 mt-1 max-w-2xl">
                Evolua componentes por departamento, administre o orçamento anual de desenvolvimento, controle o prazo da fábrica e adapte o carro às exigências de cada pista.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap p-1 rounded-xl bg-white/[0.05] border border-white/10 gap-1">
            {([
              ['components', 'Componentes', Wrench],
              ['factory', `Fábrica (${slotsUsed}/${slotsMax})`, Factory],
              ['circuits', 'Perfil por Pista', Gauge],
              ...(onSetNextGenFocus && onInvestNextGen ? ([['regulations', 'Regulamento', Scale]] as const) : []),
            ] as const).map(([id, label, Icon]) => (
              <button
                key={id}
                type="button"
                onClick={() => setSubTab(id)}
                className={`min-h-[40px] px-3.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition cursor-pointer ${
                  subTab === id
                    ? 'bg-white text-black shadow-sm'
                    : 'text-slate-300 hover:text-white hover:bg-white/[0.06]'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                {label}
              </button>
            ))}
          </div>
        </div>

        {/* 4 Key KPI Tiles */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
          <div className="p-3.5 rounded-xl bg-white/[0.04] border border-white/10">
            <div className="flex items-center justify-between text-xs text-slate-400 mb-1">
              <span>Pontos de Recurso</span>
              <Sparkles className="w-3.5 h-3.5 text-amber-300" />
            </div>
            <div className="font-display text-3xl font-extrabold text-white font-mono-num">
              {state.resourcePoints} PR
            </div>
            <div className="text-[11px] text-slate-400 mt-0.5">
              Carro base {team.carRating}/99 · {team.tier}
            </div>
          </div>

          <div className="p-3.5 rounded-xl bg-white/[0.04] border border-white/10">
            <div className="flex items-center justify-between text-xs text-slate-400 mb-1">
              <span>Orçamento de P&amp;D</span>
              <DollarSign className="w-3.5 h-3.5 text-emerald-400" />
            </div>
            <div className="font-display text-2xl font-extrabold text-emerald-300 font-mono-num">
              {formatBudgetM(budgetRemainingM)}
            </div>
            <div className="h-1.5 rounded-full bg-white/10 overflow-hidden mt-2">
              <div
                className="h-full rounded-full transition-all"
                style={{
                  width: `${budgetPct}%`,
                  backgroundColor: budgetPct > 85 ? '#ef4444' : team.primaryColor,
                }}
              />
            </div>
            <div className="text-[11px] text-slate-400 mt-1 font-mono-num">
              Gasto: {formatBudgetM(teamDev.rdBudgetSpentM)} / {formatBudgetM(teamDev.rdBudgetTotalM)}
            </div>
          </div>

          <div className="p-3.5 rounded-xl bg-white/[0.04] border border-white/10">
            <div className="flex items-center justify-between text-xs text-slate-400 mb-1">
              <span>Linhas de Fabricação</span>
              <Factory className="w-3.5 h-3.5 text-sky-300" />
            </div>
            <div className="font-display text-3xl font-extrabold text-white font-mono-num">
              {slotsUsed}/{slotsMax}
            </div>
            <div className="text-[11px] text-slate-400 mt-0.5">
              {slotsUsed === 0
                ? 'Fábrica livre para novos projetos'
                : `${slotsMax - slotsUsed} vaga(s) aberta(s) · ${teamDev.queue[0]?.roundsRemaining ?? 1} GP(s) p/ próxima entrega`}
            </div>
          </div>

          <div className="p-3.5 rounded-xl bg-white/[0.04] border border-white/10">
            <div className="flex items-center justify-between text-xs text-slate-400 mb-1">
              <span className="truncate">Próximo: {nextCircuit.flag} {nextCircuit.gpName}</span>
              {nextDeltaGood ? (
                <TrendingUp className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
              ) : nextDeltaBad ? (
                <TrendingDown className="w-3.5 h-3.5 text-rose-400 shrink-0" />
              ) : (
                <Gauge className="w-3.5 h-3.5 text-slate-300 shrink-0" />
              )}
            </div>
            <div className="flex items-baseline gap-2">
              <span
                className={`font-display text-2xl font-extrabold font-mono-num ${
                  nextDeltaGood ? 'text-emerald-300' : nextDeltaBad ? 'text-rose-300' : 'text-white'
                }`}
              >
                {formatDeltaSec(nextCircuitPerf.paceDeltaSec)}
              </span>
              <span className="text-xs font-mono-num text-slate-300">
                Fit {nextCircuitPerf.fitScore}/100
              </span>
            </div>
            <div className="text-[11px] text-slate-400 mt-0.5 truncate" title={nextCircuitProfile.dominantLabel}>
              {nextCircuitProfile.dominantLabel} · Forte: {nextCircuitPerf.strengthLabel}
            </div>
          </div>
        </div>
      </div>

      {/* ==================== SUBTAB 1: COMPONENTES ==================== */}
      {subTab === 'components' && (
        <div className="space-y-4">
          {/* Controls bar: dept filter + risk scope + share toggle */}
          <div className="apex-card p-4 space-y-3.5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap gap-1.5">
                <button
                  type="button"
                  onClick={() => setDeptFilter('all')}
                  className={`min-h-[38px] px-3 rounded-lg text-xs font-semibold border cursor-pointer ${
                    deptFilter === 'all'
                      ? 'bg-white text-black border-white'
                      : 'bg-white/[0.03] border-white/10 text-slate-300 hover:bg-white/[0.07]'
                  }`}
                >
                  Todos ({CAR_COMPONENTS.length})
                </button>
                {DEV_DEPARTMENTS.map((dept) => {
                  const Icon = DEPT_ICONS[dept.key];
                  const dProfile = teamDev.departments[dept.key];
                  return (
                    <button
                      key={dept.key}
                      type="button"
                      onClick={() => setDeptFilter(dept.key)}
                      className={`min-h-[38px] px-3 rounded-lg text-xs font-semibold border flex items-center gap-1.5 cursor-pointer ${
                        deptFilter === dept.key
                          ? 'bg-white text-black border-white'
                          : 'bg-white/[0.03] border-white/10 text-slate-300 hover:bg-white/[0.07]'
                      }`}
                    >
                      <Icon className="w-3.5 h-3.5" />
                      <span>{dept.shortLabel}</span>
                      <span
                        className={`font-mono-num text-[11px] ${
                          deptFilter === dept.key ? 'text-slate-700' : 'text-slate-400'
                        }`}
                      >
                        {dProfile.efficiency}%
                      </span>
                    </button>
                  );
                })}
              </div>

              <button
                type="button"
                onClick={() => setShareWithMate((s) => !s)}
                className={`min-h-[38px] px-3.5 rounded-lg text-xs font-semibold border cursor-pointer ${
                  shareWithMate
                    ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-200'
                    : 'bg-amber-500/15 border-amber-500/40 text-amber-200'
                }`}
              >
                {shareWithMate ? 'Ambos os carros (+2 Relação)' : 'Peça exclusiva (−4 Relação)'}
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-white/[0.08]">
              <span className="text-xs text-slate-400 flex items-center gap-1 mr-1">
                <SlidersHorizontal className="w-3.5 h-3.5" /> Escopo técnico:
              </span>
              {(['conservador', 'equilibrado', 'agressivo'] as DevelopmentRisk[]).map((scope) => {
                const cfg = DEV_SCOPE_CONFIG[scope];
                const active = riskScope === scope;
                return (
                  <button
                    key={scope}
                    type="button"
                    onClick={() => setRiskScope(scope)}
                    className={`min-h-[36px] px-3 rounded-lg text-xs font-semibold border cursor-pointer transition ${
                      active
                        ? scope === 'agressivo'
                          ? 'bg-rose-500/20 border-rose-400/50 text-rose-100'
                          : scope === 'conservador'
                            ? 'bg-sky-500/20 border-sky-400/50 text-sky-100'
                            : 'bg-white/15 border-white/40 text-white'
                        : 'bg-white/[0.03] border-white/10 text-slate-300 hover:bg-white/[0.07]'
                    }`}
                    title={cfg.desc}
                  >
                    {cfg.label} (+{cfg.gain} pts)
                  </button>
                );
              })}
              <span className="text-[11px] text-slate-400 ml-auto hidden xl:inline">
                {DEV_SCOPE_CONFIG[riskScope].desc}
              </span>
            </div>
          </div>

          {/* 11 Components Grid */}
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
            {filteredComponents.map((comp) => {
              const quote = quoteComponentDevelopment(state, team.id, comp.id, riskScope, shareWithMate);
              const Icon = DEPT_ICONS[comp.dept];
              const inQueue = teamDev.queue.find((q) => q.componentId === comp.id);
              const exclBonus = teamDev.exclusiveComponents?.[comp.id] ?? 0;
              const successPct = Math.round(quote.successChance * 100);
              const partialPct = Math.round(quote.partialChance * 100);
              const failPct = Math.round(quote.failChance * 100);
              const effColor =
                quote.dept.efficiency >= 85
                  ? 'text-emerald-300'
                  : quote.dept.efficiency >= 74
                    ? 'text-sky-300'
                    : 'text-amber-300';

              return (
                <div
                  key={comp.id}
                  className="apex-card p-4 flex flex-col justify-between gap-3.5 border border-white/10 hover:border-white/20 transition"
                >
                  <div>
                    <div className="flex items-start justify-between gap-2 mb-2">
                      <div>
                        <div className="flex items-center gap-1.5 text-[11px] text-slate-400 mb-0.5">
                          <Icon className="w-3.5 h-3.5" />
                          <span>{DEV_DEPARTMENTS.find((d) => d.key === comp.dept)?.label}</span>
                          <span>·</span>
                          <span className={`font-mono-num font-semibold ${effColor}`}>
                            Dept {quote.dept.efficiency}%
                          </span>
                        </div>
                        <h3 className="text-base font-bold text-white leading-snug">
                          {comp.label}
                          {exclBonus > 0 && (
                            <span className="ml-1.5 text-xs font-semibold" style={{ color: team.primaryColor }}>
                              +{exclBonus} excl.
                            </span>
                          )}
                        </h3>
                      </div>
                      <span
                        className="font-mono-num font-extrabold text-xl shrink-0"
                        style={{ color: team.primaryColor }}
                      >
                        {quote.currentRating}
                        <span className="text-xs text-slate-400 font-normal">/99</span>
                      </span>
                    </div>

                    <div className="h-2 rounded-full bg-white/10 overflow-hidden mb-2.5">
                      <div
                        className="h-full rounded-full transition-all"
                        style={{ width: `${quote.currentRating}%`, backgroundColor: team.primaryColor }}
                      />
                    </div>

                    <p className="text-xs text-slate-300 leading-relaxed mb-3">{comp.description}</p>

                    {/* Cost & lead time strip */}
                    <div className="grid grid-cols-3 gap-2 text-center p-2 rounded-lg bg-white/[0.03] border border-white/[0.07]">
                      <div>
                        <div className="text-[10px] text-slate-400 uppercase tracking-wider">PR</div>
                        <div className="font-mono-num text-xs font-bold text-white">{quote.rpCost} PR</div>
                      </div>
                      <div>
                        <div className="text-[10px] text-slate-400 uppercase tracking-wider">Orçam.</div>
                        <div className="font-mono-num text-xs font-bold text-emerald-300">
                          {formatBudgetM(quote.budgetCostM)}
                        </div>
                      </div>
                      <div>
                        <div className="text-[10px] text-slate-400 uppercase tracking-wider">Prazo</div>
                        <div className="font-mono-num text-xs font-bold text-sky-300">
                          {quote.rounds} GP{quote.rounds > 1 ? 's' : ''}
                        </div>
                      </div>
                    </div>

                    {/* Probability breakdown bar */}
                    <div className="mt-3">
                      <div className="flex items-center justify-between text-[11px] mb-1">
                        <span className="text-emerald-300 font-mono-num">
                          Total (+{quote.potentialGain}): {successPct}%
                        </span>
                        <span className="text-amber-300 font-mono-num">
                          Parcial (+{quote.partialGain}): {partialPct}%
                        </span>
                        <span className="text-rose-300 font-mono-num">
                          Falha: {failPct}%
                        </span>
                      </div>
                      <div className="h-1.5 rounded-full overflow-hidden flex bg-white/10">
                        <div className="h-full bg-emerald-500/80" style={{ width: `${successPct}%` }} />
                        <div className="h-full bg-amber-400/80" style={{ width: `${partialPct}%` }} />
                        <div className="h-full bg-rose-500/80" style={{ width: `${failPct}%` }} />
                      </div>
                    </div>
                  </div>

                  <div>
                    {inQueue ? (
                      <div className="min-h-[42px] px-3 rounded-lg bg-sky-500/15 border border-sky-400/30 text-sky-200 text-xs font-semibold flex items-center justify-center gap-1.5">
                        <Clock className="w-3.5 h-3.5" />
                        Em fabricação ({inQueue.roundsRemaining} GP{inQueue.roundsRemaining > 1 ? 's' : ''})
                      </div>
                    ) : (
                      <>
                        <button
                          type="button"
                          disabled={!quote.canStart}
                          onClick={() => onStartComponentDev(comp.id, riskScope, shareWithMate)}
                          className="w-full min-h-[42px] px-4 rounded-lg bg-white/10 hover:bg-white/20 disabled:opacity-40 disabled:hover:bg-white/10 active:scale-[0.98] text-xs font-semibold text-white cursor-pointer transition"
                        >
                          {quote.canStart
                            ? `Iniciar Fabricação · ${quote.rpCost} PR`
                            : quote.currentRating >= 99
                              ? 'Componente no Máximo'
                              : 'Indisponível'}
                        </button>
                        {!quote.canStart && quote.blockReason && (
                          <p className="text-[11px] text-amber-300/90 mt-1.5 text-center leading-snug">
                            {quote.blockReason}
                          </p>
                        )}
                      </>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* ==================== SUBTAB 2: FÁBRICA & DEPARTAMENTOS ==================== */}
      {subTab === 'factory' && (
        <div className="space-y-5">
          {/* Active manufacturing queue */}
          <div className="apex-card p-5">
            <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
              <div>
                <h3 className="font-display text-2xl font-bold text-white flex items-center gap-2">
                  <Factory className="w-5 h-5 text-sky-300" />
                  Fila de Fabricação ({slotsUsed}/{slotsMax})
                </h3>
                <p className="text-xs text-slate-400">
                  Cada corrida concluída avança 1 etapa no prazo. Acelerar reduz o prazo em 1 corrida, mas eleva custo e risco de falha.
                </p>
              </div>
            </div>

            {teamDev.queue.length === 0 ? (
              <div className="p-6 rounded-xl bg-white/[0.02] border border-dashed border-white/15 text-center">
                <p className="text-sm text-slate-300 font-semibold">Nenhuma peça em fabricação no momento.</p>
                <p className="text-xs text-slate-400 mt-1">
                  Vá para a aba <strong>Componentes</strong> para encomendar atualizações de aerodinâmica, motor, suspensão, chassi ou confiabilidade.
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {teamDev.queue.map((order) => {
                  const doneRounds = Math.max(0, order.totalRounds - order.roundsRemaining);
                  const pct = Math.min(100, Math.round(((doneRounds + 0.2) / Math.max(1, order.totalRounds)) * 100));
                  const rushExtraM = Number(Math.max(0.2, order.budgetCostM * 0.35).toFixed(1));
                  const canRush = !order.rushed && order.roundsRemaining > 1 && budgetRemainingM >= rushExtraM;
                  const refundM = Number((order.budgetCostM * 0.5).toFixed(1));

                  return (
                    <div
                      key={order.id}
                      className="p-4 rounded-xl bg-white/[0.03] border border-white/12 flex flex-col justify-between gap-3"
                    >
                      <div>
                        <div className="flex items-start justify-between gap-2 mb-1">
                          <div>
                            <div className="text-[11px] text-slate-400 uppercase tracking-wider">
                              {DEV_DEPARTMENTS.find((d) => d.key === order.dept)?.label} ·{' '}
                              {DEV_SCOPE_CONFIG[order.scope].label}
                              {order.rushed ? ' · Acelerado' : ''}
                            </div>
                            <div className="text-base font-bold text-white">{order.componentLabel}</div>
                          </div>
                          <span className="font-mono-num text-sm font-bold text-sky-300">
                            {order.roundsRemaining} GP{order.roundsRemaining > 1 ? 's' : ''}
                          </span>
                        </div>

                        <div className="h-2 rounded-full bg-white/10 overflow-hidden my-2.5">
                          <div
                            className="h-full rounded-full transition-all"
                            style={{ width: `${pct}%`, backgroundColor: team.primaryColor }}
                          />
                        </div>

                        <div className="flex flex-wrap gap-x-4 gap-y-1 text-[11px] text-slate-300 font-mono-num">
                          <span>Ganho alvo: +{order.potentialGain}</span>
                          <span>Sucesso: {Math.round(order.successChance * 100)}%</span>
                          <span className="text-rose-300">Falha: {Math.round(order.failChance * 100)}%</span>
                          <span>{order.shareWithMate ? 'Equipe' : 'Exclusiva'}</span>
                        </div>
                      </div>

                      <div className="flex flex-wrap gap-2">
                        <button
                          type="button"
                          disabled={!canRush}
                          onClick={() => onRushOrder(order.id)}
                          className="flex-1 min-h-[38px] px-3 rounded-lg bg-amber-500/15 hover:bg-amber-500/25 border border-amber-400/35 disabled:opacity-35 text-xs font-semibold text-amber-100 cursor-pointer flex items-center justify-center gap-1.5"
                          title={
                            order.rushed
                              ? 'Já acelerado'
                              : order.roundsRemaining <= 1
                                ? 'Já está no prazo mínimo'
                                : `Custa +${formatBudgetM(rushExtraM)} e +12% risco de falha`
                          }
                        >
                          <Zap className="w-3.5 h-3.5" />
                          {order.rushed
                            ? 'Acelerado'
                            : order.roundsRemaining <= 1
                              ? 'Entrega na próxima'
                              : `Acelerar (−1 GP · +${formatBudgetM(rushExtraM)})`}
                        </button>
                        <button
                          type="button"
                          onClick={() => onCancelOrder(order.id)}
                          className="min-h-[38px] px-3 rounded-lg bg-white/[0.05] hover:bg-rose-500/20 border border-white/10 hover:border-rose-400/40 text-xs font-semibold text-slate-300 hover:text-rose-200 cursor-pointer flex items-center gap-1"
                          title={`Reembolsa 50% (${formatBudgetM(refundM)}) do orçamento`}
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          Cancelar (+{formatBudgetM(refundM)})
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* 5 Technical Departments */}
          <div className="apex-card p-5">
            <h3 className="font-display text-2xl font-bold text-white mb-1">
              Eficiência dos Departamentos Técnicos
            </h3>
            <p className="text-xs text-slate-400 mb-4">
              Departamentos mais eficientes reduzem chance de erro de correlação, encurtam prazos e ampliam a qualidade real das atualizações.
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
              {DEV_DEPARTMENTS.map((dept) => {
                const Icon = DEPT_ICONS[dept.key];
                const profile = teamDev.departments[dept.key];
                const badgeColor =
                  profile.efficiency >= 88
                    ? 'text-emerald-300'
                    : profile.efficiency >= 79
                      ? 'text-sky-300'
                      : profile.efficiency >= 70
                        ? 'text-slate-200'
                        : 'text-amber-300';

                return (
                  <div
                    key={dept.key}
                    className="p-3.5 rounded-xl bg-white/[0.03] border border-white/10 flex flex-col justify-between gap-2"
                  >
                    <div>
                      <div className="flex items-center justify-between mb-1.5">
                        <Icon className="w-4 h-4 text-slate-300" />
                        <span className="text-[11px] font-mono-num text-slate-400">
                          Nv {profile.level}/5
                        </span>
                      </div>
                      <div className="text-sm font-bold text-white leading-tight">{dept.label}</div>
                      <div className="text-[11px] text-slate-400 mt-0.5">{profile.headTitle}</div>
                    </div>

                    <div>
                      <div className="flex items-baseline justify-between mb-1">
                        <span className={`font-display text-2xl font-extrabold font-mono-num ${badgeColor}`}>
                          {profile.efficiency}%
                        </span>
                        <span className="text-[10px] text-slate-300">{profile.specialty}</span>
                      </div>
                      <div className="h-1.5 rounded-full bg-white/10 overflow-hidden">
                        <div
                          className="h-full rounded-full"
                          style={{ width: `${profile.efficiency}%`, backgroundColor: team.primaryColor }}
                        />
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Development History Log */}
          <div className="apex-card p-5">
            <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
              <div>
                <h3 className="font-display text-2xl font-bold text-white flex items-center gap-2">
                  <History className="w-5 h-5 text-slate-300" />
                  Histórico de Atualizações
                </h3>
                <p className="text-xs text-slate-400">
                  Registro de entregas bem-sucedidas, evoluções parciais e falhas de correlação em pista.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowAllGridLogs((v) => !v)}
                className="min-h-[36px] px-3 rounded-lg text-xs font-semibold border border-white/15 bg-white/[0.04] hover:bg-white/[0.09] text-slate-200 cursor-pointer"
              >
                {showAllGridLogs ? 'Mostrar só minha equipe' : 'Mostrar todo o grid'}
              </button>
            </div>

            {visibleLogs.length === 0 ? (
              <p className="text-sm text-slate-400 py-4 text-center">
                Nenhuma atualização concluída ainda nesta carreira.
              </p>
            ) : (
              <div className="divide-y divide-white/[0.07]">
                {visibleLogs.map((log) => {
                  const isSuccess = log.outcome === 'sucesso_total';
                  const isPartial = log.outcome === 'sucesso_parcial';
                  return (
                    <div key={log.id} className="py-3 flex flex-wrap items-start justify-between gap-3">
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2 mb-0.5">
                          {isSuccess ? (
                            <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                          ) : isPartial ? (
                            <AlertTriangle className="w-4 h-4 text-amber-300 shrink-0" />
                          ) : (
                            <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0" />
                          )}
                          <span className="text-sm font-bold text-white">{log.componentLabel}</span>
                          <span className="text-[11px] text-slate-400">
                            {log.teamName} · {log.year} · Etapa {log.round}
                          </span>
                        </div>
                        <p className="text-xs text-slate-300 leading-relaxed pl-6">{log.note}</p>
                      </div>
                      <span
                        className={`font-mono-num text-xs font-bold shrink-0 px-2 py-1 rounded-md border ${
                          isSuccess
                            ? 'bg-emerald-500/15 border-emerald-400/35 text-emerald-200'
                            : isPartial
                              ? 'bg-amber-500/15 border-amber-400/35 text-amber-200'
                              : 'bg-rose-500/15 border-rose-400/35 text-rose-200'
                        }`}
                      >
                        {isSuccess ? 'Sucesso' : isPartial ? 'Parcial' : 'Falha'}{' '}
                        {log.delta > 0 ? `+${log.delta}` : log.delta < 0 ? `${log.delta}` : '0'}
                      </span>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}

      {/* ==================== SUBTAB 3: PERFIL POR PISTA ==================== */}
      {subTab === 'circuits' && (
        <div className="space-y-5">
          {/* Next circuit detailed profile */}
          <div className="apex-card p-5">
            <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
              <div>
                <h3 className="font-display text-2xl font-bold text-white">
                  Diagnóstico para {nextCircuit.flag} {nextCircuit.gpName}
                </h3>
                <p className="text-xs text-slate-300 mt-0.5">
                  {nextCircuitProfile.dominantLabel} — {nextCircuitProfile.weaknessHint}
                </p>
              </div>
              <div className="text-right">
                <span className="text-[11px] text-slate-400 block">Impacto estimado no tempo de volta</span>
                <span
                  className={`font-display text-3xl font-extrabold font-mono-num ${
                    nextDeltaGood ? 'text-emerald-300' : nextDeltaBad ? 'text-rose-300' : 'text-white'
                  }`}
                >
                  {formatDeltaSec(nextCircuitPerf.paceDeltaSec)}
                </span>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-5 gap-3">
              {[
                { label: 'Alta Velocidade', demand: nextCircuitProfile.highSpeed, car: nextCircuitPerf.highSpeedScore },
                { label: 'Downforce', demand: nextCircuitProfile.aeroDownforce, car: nextCircuitPerf.aeroScore },
                { label: 'Travado / Tração', demand: nextCircuitProfile.technicalTight, car: nextCircuitPerf.tightScore },
                { label: 'Zebras & Ondulações', demand: nextCircuitProfile.kerbsAndBumps, car: nextCircuitPerf.kerbsScore },
                { label: 'Freios & Calor', demand: nextCircuitProfile.stressAndBrakes, car: nextCircuitPerf.brakesRelScore },
              ].map((axis) => {
                const diff = axis.car - team.carRating;
                return (
                  <div key={axis.label} className="p-3 rounded-xl bg-white/[0.03] border border-white/10">
                    <div className="text-xs font-semibold text-white mb-1">{axis.label}</div>
                    <div className="text-[11px] text-slate-400 mb-2 font-mono-num">
                      Peso pista: {axis.demand}%
                    </div>
                    <div className="flex items-baseline justify-between mb-1">
                      <span className="font-mono-num text-lg font-bold text-white">{axis.car}</span>
                      <span
                        className={`font-mono-num text-xs font-semibold ${
                          diff > 1 ? 'text-emerald-300' : diff < -1 ? 'text-rose-300' : 'text-slate-400'
                        }`}
                      >
                        {diff > 0 ? `+${diff}` : diff} vs base
                      </span>
                    </div>
                    <div className="h-1.5 rounded-full bg-white/10 overflow-hidden">
                      <div
                        className="h-full rounded-full"
                        style={{ width: `${Math.min(100, axis.car)}%`, backgroundColor: team.primaryColor }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
            <div className="flex flex-wrap gap-4 mt-3 text-xs text-slate-300">
              <span>
                <strong className="text-emerald-300">Ponto forte:</strong> {nextCircuitPerf.strengthLabel}
              </span>
              <span>
                <strong className="text-rose-300">Ponto fraco:</strong> {nextCircuitPerf.weaknessLabel}
              </span>
              <span>
                <strong className="text-sky-300">Desgaste pneu:</strong>{' '}
                <span className="font-mono-num">{Math.round(nextCircuitPerf.tyreWearMult * 100)}%</span>
              </span>
              <span>
                <strong className="text-amber-300">Risco mecânico:</strong>{' '}
                <span className="font-mono-num">{Math.round(nextCircuitPerf.reliabilityMult * 100)}%</span>
              </span>
            </div>
          </div>

          {/* Benchmark comparison across 4 classic circuits */}
          <div className="apex-card p-5">
            <h3 className="font-display text-2xl font-bold text-white mb-1">
              Comparativo do Grid por Tipo de Pista
            </h3>
            <p className="text-xs text-slate-400 mb-4">
              Veja como cada equipe se transforma entre pistas de alta velocidade (Monza), curvas rápidas (Suzuka) e circuitos travados/zebras (Mônaco e Singapura). Valores negativos significam mais velocidade relativa ao rating base do carro.
            </p>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-white/10 text-slate-400">
                    <th className="py-2.5 pr-3 font-semibold">Equipe</th>
                    <th className="py-2.5 px-2 font-semibold text-center">Base</th>
                    {benchmarkCircuits.map((bc) => (
                      <th key={bc.id} className="py-2.5 px-2 font-semibold text-center whitespace-nowrap">
                        {bc.flag} {bc.gpName.replace('GP de ', '').replace('GP da ', '').replace('GP do ', '')}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/[0.06]">
                  {gridComparisonTeams.map((t) => {
                    const isMine = t.id === team.id;
                    return (
                      <tr
                        key={t.id}
                        className={isMine ? 'bg-white/[0.06]' : 'hover:bg-white/[0.03]'}
                      >
                        <td className="py-2.5 pr-3 font-semibold text-white whitespace-nowrap">
                          <div className="flex items-center gap-2">
                            <span
                              className="w-2.5 h-2.5 rounded-full shrink-0"
                              style={{ backgroundColor: t.primaryColor }}
                            />
                            <span>{t.shortName}</span>
                            {isMine && <span className="text-[10px] text-amber-300 font-bold">Você</span>}
                          </div>
                        </td>
                        <td className="py-2.5 px-2 text-center font-mono-num text-slate-300">
                          {t.carRating}
                        </td>
                        {benchmarkCircuits.map((bc) => {
                          const perf = computeCarCircuitPerformance(t, bc, state, isMine);
                          const color =
                            perf.paceDeltaSec <= -0.05
                              ? 'text-emerald-300'
                              : perf.paceDeltaSec >= 0.05
                                ? 'text-rose-300'
                                : 'text-slate-300';
                          return (
                            <td key={bc.id} className="py-2.5 px-2 text-center font-mono-num whitespace-nowrap">
                              <span className={`font-bold ${color}`}>{formatDeltaSec(perf.paceDeltaSec)}</span>
                              <span className="block text-[10px] text-slate-500">Fit {perf.fitScore}</span>
                            </td>
                          );
                        })}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* ==================== SUBTAB 4: REGULAMENTO & ERAS ==================== */}
      {subTab === 'regulations' && onSetNextGenFocus && onInvestNextGen && (
        <RegulationsPanel
          state={state}
          onSetNextGenFocus={onSetNextGenFocus}
          onInvestNextGen={onInvestNextGen}
        />
      )}
    </div>
  );
};
