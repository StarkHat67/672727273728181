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
  RotateCcw,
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
  estimateComponentCircuitGainSec,
  getCarArchetype,
  getCircuitCarProfile,
  getComponentSpecLabel,
  getMaxFactorySlots,
  getPlayerTeam,
  quoteComponentDevelopment,
  quoteDepartmentUpgrade,
} from '../engine/careerEngine';
import {
  CarComponentId,
  CarDeptKey,
  CareerState,
  CircuitData,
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
  onInvestDepartment?: (dept: CarDeptKey) => void;
  onRevertCorrelation?: (componentId: CarComponentId) => void;
  onReworkCorrelation?: (componentId: CarComponentId) => void;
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

const BENCHMARK_IDS = ['monza', 'spa', 'suzuka', 'monaco', 'singapore', 'hungaroring'] as const;

const DEPT_COLORS: Record<CarDeptKey, string> = {
  aero: '#38bdf8',
  motor: '#f59e0b',
  suspensao: '#a78bfa',
  chassi: '#34d399',
  confiabilidade: '#fb7185',
};

function formatDeltaSec(sec: number): string {
  const abs = Math.abs(sec).toFixed(2).replace('.', ',');
  if (sec < -0.005) return `−${abs}s`;
  if (sec > 0.005) return `+${abs}s`;
  return '0,00s';
}

function formatBudgetM(val: number): string {
  return `US$ ${val.toFixed(1).replace('.', ',')}M`;
}

/**
 * Clean inline SVG Radar comparing Car Strengths (team color) vs Track Demands (dashed white).
 */
const CarTrackRadar: React.FC<{
  axes: { label: string; car: number; demand: number }[];
  color: string;
}> = ({ axes, color }) => {
  const cx = 140;
  const cy = 128;
  const r = 86;
  const count = axes.length;

  const pt = (idx: number, val: number) => {
    const angle = (Math.PI * 2 * idx) / count - Math.PI / 2;
    const dist = (Math.max(0, Math.min(100, val)) / 100) * r;
    return {
      x: cx + Math.cos(angle) * dist,
      y: cy + Math.sin(angle) * dist,
    };
  };

  const poly = (vals: number[]) =>
    vals.map((v, i) => {
      const p = pt(i, v);
      return `${p.x.toFixed(1)},${p.y.toFixed(1)}`;
    }).join(' ');

  return (
    <svg viewBox="0 0 280 256" className="w-full max-w-[290px] mx-auto select-none" role="img" aria-label="Gráfico comparativo entre características do carro e exigências da pista">
      {[25, 50, 75, 100].map((lvl) => (
        <polygon
          key={lvl}
          points={poly(axes.map(() => lvl))}
          fill="none"
          stroke="rgba(255,255,255,0.10)"
          strokeWidth="1"
        />
      ))}
      {axes.map((_, i) => {
        const outer = pt(i, 100);
        return (
          <line
            key={i}
            x1={cx}
            y1={cy}
            x2={outer.x}
            y2={outer.y}
            stroke="rgba(255,255,255,0.09)"
            strokeWidth="1"
          />
        );
      })}
      {/* Track demand polygon */}
      <polygon
        points={poly(axes.map((a) => a.demand))}
        fill="rgba(255,255,255,0.06)"
        stroke="rgba(255,255,255,0.68)"
        strokeWidth="1.5"
        strokeDasharray="4 3"
      />
      {/* Car rating polygon */}
      <polygon
        points={poly(axes.map((a) => a.car))}
        fill={color}
        fillOpacity="0.24"
        stroke={color}
        strokeWidth="2.2"
      />
      {axes.map((a, i) => {
        const cp = pt(i, a.car);
        const lp = pt(i, 120);
        const anchor = lp.x < cx - 18 ? 'end' : lp.x > cx + 18 ? 'start' : 'middle';
        return (
          <g key={a.label}>
            <circle cx={cp.x} cy={cp.y} r="3.2" fill={color} />
            <text
              x={lp.x}
              y={lp.y + 4}
              textAnchor={anchor}
              fill="rgba(226,232,240,0.9)"
              fontSize="10.5"
              fontWeight="600"
            >
              {a.label}
            </text>
          </g>
        );
      })}
    </svg>
  );
};

export const CarDevelopmentView: React.FC<CarDevelopmentViewProps> = ({
  state,
  onStartComponentDev,
  onRushOrder,
  onCancelOrder,
  onInvestDepartment,
  onRevertCorrelation,
  onReworkCorrelation,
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

  const nextCircuit = useMemo(() => {
    const cid = state.calendar[state.round] ?? state.calendar[0];
    return CIRCUITS.find((c) => c.id === cid) ?? CIRCUITS[0];
  }, [state.calendar, state.round]);

  const [selectedCircuitId, setSelectedCircuitId] = useState<string>(nextCircuit.id);

  const inspectedCircuit: CircuitData = useMemo(() => {
    return CIRCUITS.find((c) => c.id === selectedCircuitId) ?? nextCircuit;
  }, [selectedCircuitId, nextCircuit]);

  const calendarCircuits = useMemo(() => {
    const ids = Array.from(new Set([...state.calendar, ...BENCHMARK_IDS]));
    return ids
      .map((id) => CIRCUITS.find((c) => c.id === id))
      .filter((c): c is CircuitData => Boolean(c));
  }, [state.calendar]);

  const slotsMax = getMaxFactorySlots(team);
  const slotsUsed = teamDev.queue.length;
  const budgetRemainingM = Number(Math.max(0, teamDev.rdBudgetTotalM - teamDev.rdBudgetSpentM).toFixed(1));
  const budgetPct = Math.min(
    100,
    teamDev.rdBudgetTotalM > 0 ? Math.round((teamDev.rdBudgetSpentM / teamDev.rdBudgetTotalM) * 100) : 0
  );

  const carArchetype = useMemo(() => getCarArchetype(team, state, true), [team, state]);
  const nextCircuitProfile = useMemo(() => getCircuitCarProfile(nextCircuit), [nextCircuit]);
  const nextCircuitPerf = useMemo(
    () => computeCarCircuitPerformance(team, nextCircuit, state, true),
    [team, nextCircuit, state]
  );

  const inspectedProfile = useMemo(() => getCircuitCarProfile(inspectedCircuit), [inspectedCircuit]);
  const inspectedPerf = useMemo(
    () => computeCarCircuitPerformance(team, inspectedCircuit, state, true),
    [team, inspectedCircuit, state]
  );

  const activeIssues = useMemo(
    () => Object.values(teamDev.correlationIssues ?? {}).filter((i): i is NonNullable<typeof i> => Boolean(i)),
    [teamDev.correlationIssues]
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
    () => BENCHMARK_IDS.map((id) => CIRCUITS.find((c) => c.id === id)).filter((c): c is CircuitData => Boolean(c)),
    []
  );

  const gridComparisonTeams = useMemo(() => {
    return state.teams.filter((t) => t.tier === state.tier).sort((a, b) => b.carRating - a.carRating);
  }, [state.teams, state.tier]);

  const budgetBreakdown = useMemo(() => {
    const items = DEV_DEPARTMENTS.map((d) => ({
      key: d.key as string,
      label: d.shortLabel,
      value: Number((teamDev.budgetByDept?.[d.key] ?? 0).toFixed(1)),
      color: DEPT_COLORS[d.key],
    }));
    const deptInv = Number((teamDev.deptInvestmentSpentM ?? 0).toFixed(1));
    const rushed = Number((teamDev.rushedBudgetSpentM ?? 0).toFixed(1));
    if (deptInv > 0) items.push({ key: 'depts', label: 'Departamentos', value: deptInv, color: '#cbd5e1' });
    if (rushed > 0) items.push({ key: 'rush', label: 'Aceleração', value: rushed, color: '#ef4444' });
    return items;
  }, [teamDev.budgetByDept, teamDev.deptInvestmentSpentM, teamDev.rushedBudgetSpentM]);

  const nextDeltaGood = nextCircuitPerf.paceDeltaSec < -0.02;
  const nextDeltaBad = nextCircuitPerf.paceDeltaSec > 0.02;
  const inspDeltaGood = inspectedPerf.paceDeltaSec < -0.02;
  const inspDeltaBad = inspectedPerf.paceDeltaSec > 0.02;

  return (
    <div className="space-y-5">
      {/* Executive R&D Header */}
      <div className="apex-hero-card p-5 sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-4 mb-5">
          <div className="flex items-start gap-3.5 min-w-0">
            <TeamBadge team={team} size="md" />
            <div className="min-w-0">
              <h2 className="font-display text-3xl font-extrabold text-white leading-tight">
                Centro de P&amp;D · {team.carModel}
              </h2>
              <p className="text-sm text-slate-300 mt-1 max-w-2xl">
                <strong className="text-white">{carArchetype.label}</strong>
                <span className="mx-2 text-slate-500">·</span>
                <span>{carArchetype.summary}</span>
              </p>
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-400 mt-1.5">
                <span>
                  Ideal em: <strong className="text-emerald-300 font-semibold">{carArchetype.bestTrackType}</strong>
                </span>
                <span aria-hidden="true">·</span>
                <span>
                  Sofre em: <strong className="text-rose-300 font-semibold">{carArchetype.worstTrackType}</strong>
                </span>
              </div>
            </div>
          </div>

          <div className="flex flex-wrap p-1 rounded-xl bg-white/[0.05] border border-white/10 gap-1 shrink-0">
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
                className={`min-h-[42px] px-3.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap shrink-0 transition cursor-pointer ${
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
          <div className="p-4 rounded-xl bg-white/[0.03] border border-white/10">
            <div className="flex items-center justify-between text-xs text-slate-400 mb-1">
              <span>Pontos de Recurso</span>
              <Sparkles className="w-3.5 h-3.5 text-amber-300" />
            </div>
            <div className="font-display text-3xl font-extrabold text-white tabular-nums font-mono-num">
              {state.resourcePoints} PR
            </div>
            <div className="text-xs text-slate-400 mt-0.5 tabular-nums">
              Carro base {team.carRating}/99 · {team.tier}
            </div>
          </div>

          <div className="p-4 rounded-xl bg-white/[0.03] border border-white/10">
            <div className="flex items-center justify-between text-xs text-slate-400 mb-1">
              <span>Orçamento de P&amp;D</span>
              <DollarSign className="w-3.5 h-3.5 text-emerald-400" />
            </div>
            <div className="font-display text-2xl font-extrabold text-emerald-300 tabular-nums font-mono-num">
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
            <div className="text-xs text-slate-400 mt-1 tabular-nums font-mono-num">
              {formatBudgetM(teamDev.rdBudgetSpentM)} / {formatBudgetM(teamDev.rdBudgetTotalM)}
            </div>
          </div>

          <div className="p-4 rounded-xl bg-white/[0.03] border border-white/10">
            <div className="flex items-center justify-between text-xs text-slate-400 mb-1">
              <span>Linhas de Fabricação</span>
              <Factory className="w-3.5 h-3.5 text-sky-300" />
            </div>
            <div className="font-display text-3xl font-extrabold text-white tabular-nums font-mono-num">
              {slotsUsed}/{slotsMax}
            </div>
            <div className="text-xs text-slate-400 mt-0.5">
              {slotsUsed === 0
                ? 'Fábrica livre para projetos'
                : `${slotsMax - slotsUsed} aberta(s) · próxima em ${Math.min(...teamDev.queue.map((q) => q.roundsRemaining))} GP`}
            </div>
          </div>

          <div className="p-4 rounded-xl bg-white/[0.03] border border-white/10">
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
            <div className="flex items-baseline gap-2.5">
              <span
                className={`font-display text-2xl font-extrabold tabular-nums font-mono-num ${
                  nextDeltaGood ? 'text-emerald-300' : nextDeltaBad ? 'text-rose-300' : 'text-white'
                }`}
              >
                {formatDeltaSec(nextCircuitPerf.paceDeltaSec)}
              </span>
              <span className="text-xs tabular-nums font-mono-num text-slate-300">
                Encaixe {nextCircuitPerf.fitScore}/100
              </span>
            </div>
            <div className="text-xs text-slate-400 mt-0.5 truncate" title={nextCircuitProfile.dominantLabel}>
              {nextCircuitProfile.dominantLabel}
            </div>
          </div>
        </div>
      </div>

      {/* Active Correlation Failure Alert (actionable recovery!) */}
      {activeIssues.length > 0 && subTab !== 'regulations' && (
        <div className="apex-card p-4 border border-rose-500/35 bg-rose-950/20 space-y-3">
          <div className="flex items-center gap-2 text-rose-200 font-semibold text-sm">
            <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0" />
            <span>Problemas de correlação ativos ({activeIssues.length})</span>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {activeIssues.map((issue) => {
              const queued = teamDev.queue.some((q) => q.componentId === issue.componentId);
              const compDef = CAR_COMPONENTS.find((c) => c.id === issue.componentId);
              const rwkRp = Math.max(20, Math.round((compDef?.baseRpCost ?? 50) * 0.45));
              return (
                <div key={issue.componentId} className="p-3 rounded-lg bg-black/30 border border-rose-500/20 flex flex-col justify-between gap-2.5">
                  <div>
                    <div className="flex items-center justify-between gap-2 text-sm font-bold text-white">
                      <span>{issue.componentLabel}</span>
                      <span className="text-xs font-mono-num text-rose-300">
                        {issue.penalty < 0 ? `${issue.penalty} ativo` : 'Sem ganho'}
                      </span>
                    </div>
                    <p className="text-xs text-slate-300 mt-1 leading-relaxed">{issue.note}</p>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {onReworkCorrelation && (
                      <button
                        type="button"
                        disabled={queued || slotsUsed >= slotsMax}
                        onClick={() => onReworkCorrelation(issue.componentId)}
                        className="min-h-[40px] flex-1 px-3 rounded-lg bg-sky-500/20 hover:bg-sky-500/30 border border-sky-400/40 disabled:opacity-40 text-xs font-semibold text-sky-100 whitespace-nowrap cursor-pointer"
                      >
                        {queued ? 'Revisão na fábrica' : `Retrabalhar (${rwkRp} PR · 1 GP)`}
                      </button>
                    )}
                    {onRevertCorrelation && (
                      <button
                        type="button"
                        onClick={() => onRevertCorrelation(issue.componentId)}
                        className="min-h-[40px] px-3 rounded-lg bg-white/[0.06] hover:bg-white/[0.12] border border-white/15 text-xs font-semibold text-slate-200 flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
                      >
                        <RotateCcw className="w-3.5 h-3.5" />
                        Reverter grátis
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* ==================== SUBTAB 1: COMPONENTES ==================== */}
      {subTab === 'components' && (
        <div className="space-y-4">
          {/* Filter & Scope Bar */}
          <div className="apex-card p-4 space-y-3.5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap gap-1.5">
                <button
                  type="button"
                  onClick={() => setDeptFilter('all')}
                  className={`min-h-[40px] px-3 rounded-lg text-xs font-semibold border whitespace-nowrap shrink-0 cursor-pointer transition ${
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
                      className={`min-h-[40px] px-3 rounded-lg text-xs font-semibold border flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer transition ${
                        deptFilter === dept.key
                          ? 'bg-white text-black border-white'
                          : 'bg-white/[0.03] border-white/10 text-slate-300 hover:bg-white/[0.07]'
                      }`}
                    >
                      <Icon className="w-3.5 h-3.5" />
                      <span>{dept.shortLabel}</span>
                      <span
                        className={`font-mono-num text-xs ${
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
                className={`min-h-[40px] px-3.5 rounded-lg text-xs font-semibold border whitespace-nowrap shrink-0 cursor-pointer transition ${
                  shareWithMate
                    ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-200'
                    : 'bg-amber-500/15 border-amber-500/40 text-amber-200'
                }`}
              >
                {shareWithMate ? 'Ambos os carros (+2 Relação)' : 'Peça exclusiva (−4 Relação)'}
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-2 pt-2.5 border-t border-white/[0.08]">
              <span className="text-xs text-slate-400 flex items-center gap-1.5 mr-1">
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
                    className={`min-h-[40px] px-3 rounded-lg text-xs font-semibold border whitespace-nowrap shrink-0 cursor-pointer transition ${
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
              <span className="text-xs text-slate-400 ml-auto hidden xl:inline">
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
              const activeIssue = teamDev.correlationIssues?.[comp.id];
              const specLabel = getComponentSpecLabel(teamDev, comp.id);
              const estGainSec = estimateComponentCircuitGainSec(
                state,
                team.id,
                comp.id,
                quote.potentialGain,
                nextCircuit
              );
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
                  className={`apex-card p-4 flex flex-col justify-between gap-3.5 border transition ${
                    activeIssue ? 'border-rose-500/40' : 'border-white/10 hover:border-white/20'
                  }`}
                >
                  <div>
                    <div className="flex items-start justify-between gap-2 mb-2">
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-1.5 text-xs text-slate-400 mb-0.5">
                          <Icon className="w-3.5 h-3.5 shrink-0" />
                          <span>{DEV_DEPARTMENTS.find((d) => d.key === comp.dept)?.shortLabel}</span>
                          <span aria-hidden="true">·</span>
                          <span className="font-mono-num text-slate-300">{specLabel}</span>
                          <span aria-hidden="true">·</span>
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
                          {activeIssue && (
                            <span className="ml-1.5 text-xs font-semibold text-rose-300">
                              (correlação)
                            </span>
                          )}
                        </h3>
                      </div>
                      <span
                        className="font-mono-num tabular-nums font-extrabold text-xl shrink-0"
                        style={{ color: activeIssue && activeIssue.penalty < 0 ? '#fb7185' : team.primaryColor }}
                      >
                        {Math.max(1, quote.currentRating + (activeIssue?.penalty ?? 0))}
                        <span className="text-xs text-slate-400 font-normal">/99</span>
                      </span>
                    </div>

                    <div className="h-2 rounded-full bg-white/10 overflow-hidden mb-2.5">
                      <div
                        className="h-full rounded-full transition-all"
                        style={{
                          width: `${Math.max(1, quote.currentRating + (activeIssue?.penalty ?? 0))}%`,
                          backgroundColor: team.primaryColor,
                        }}
                      />
                    </div>

                    <p className="text-xs text-slate-300 leading-relaxed mb-3">{comp.description}</p>

                    {/* Cost, lead time & estimated gain on next circuit */}
                    <div className="grid grid-cols-3 gap-2 py-2 border-y border-white/[0.08] text-center">
                      <div>
                        <div className="text-xs text-slate-400">PR</div>
                        <div className="font-mono-num tabular-nums text-xs font-bold text-white">{quote.rpCost} PR</div>
                      </div>
                      <div>
                        <div className="text-xs text-slate-400">Orçam.</div>
                        <div className="font-mono-num tabular-nums text-xs font-bold text-emerald-300">
                          {formatBudgetM(quote.budgetCostM)}
                        </div>
                      </div>
                      <div>
                        <div className="text-xs text-slate-400">Prazo</div>
                        <div className="font-mono-num tabular-nums text-xs font-bold text-sky-300">
                          {quote.rounds} GP{quote.rounds > 1 ? 's' : ''}
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center justify-between text-xs mt-2.5">
                      <span className="text-slate-400 truncate pr-2">
                        Ganho em {nextCircuit.gpName.replace('GP de ', '').replace('GP da ', '').replace('GP do ', '')}:
                      </span>
                      <span className="font-mono-num tabular-nums font-bold text-emerald-300 shrink-0">
                        {formatDeltaSec(estGainSec)}/volta
                      </span>
                    </div>

                    {/* Probability breakdown bar */}
                    <div className="mt-2.5">
                      <div className="flex items-center justify-between text-xs mb-1 tabular-nums font-mono-num">
                        <span className="text-emerald-300">Total {successPct}%</span>
                        <span className="text-amber-300">Parcial {partialPct}%</span>
                        <span className="text-rose-300">Falha {failPct}%</span>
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
                      <div className="min-h-[44px] px-3 rounded-lg bg-sky-500/15 border border-sky-400/30 text-sky-200 text-xs font-semibold flex items-center justify-center gap-1.5">
                        <Clock className="w-3.5 h-3.5" />
                        Em fabricação ({inQueue.roundsRemaining} GP{inQueue.roundsRemaining > 1 ? 's' : ''})
                      </div>
                    ) : (
                      <>
                        <button
                          type="button"
                          disabled={!quote.canStart}
                          onClick={() => onStartComponentDev(comp.id, riskScope, shareWithMate)}
                          className="w-full min-h-[44px] px-4 rounded-lg bg-white/10 hover:bg-white/20 disabled:opacity-40 disabled:hover:bg-white/10 active:scale-[0.98] text-xs font-semibold text-white cursor-pointer transition whitespace-nowrap"
                        >
                          {quote.canStart
                            ? `Fabricar (+${quote.potentialGain}) · ${quote.rpCost} PR`
                            : quote.currentRating >= 99
                              ? 'Componente no máximo'
                              : 'Indisponível'}
                        </button>
                        {!quote.canStart && quote.blockReason && (
                          <p className="text-xs text-amber-300/90 mt-1.5 text-center leading-snug">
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
          {/* Active manufacturing queue + Budget breakdown */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-5 items-stretch">
            <div className="apex-card p-5 lg:col-span-2 flex flex-col">
              <div className="mb-4">
                <h3 className="font-display text-2xl font-bold text-white flex items-center gap-2">
                  <Factory className="w-5 h-5 text-sky-300" />
                  Fila de fabricação ({slotsUsed}/{slotsMax})
                </h3>
                <p className="text-xs text-slate-400 mt-0.5">
                  Cada corrida concluída avança 1 etapa no prazo. Acelerar reduz 1 GP, mas eleva custo e risco de falha em +12%.
                </p>
              </div>

              {teamDev.queue.length === 0 ? (
                <div className="flex-1 flex flex-col items-center justify-center p-6 rounded-xl bg-white/[0.02] border border-dashed border-white/15 text-center">
                  <p className="text-sm text-slate-300 font-semibold">Nenhuma peça em fabricação.</p>
                  <p className="text-xs text-slate-400 mt-1 mb-3">
                    Escolha uma atualização na aba Componentes para iniciar o trabalho na fábrica.
                  </p>
                  <button
                    type="button"
                    onClick={() => setSubTab('components')}
                    className="min-h-[42px] px-4 rounded-lg bg-white text-black text-xs font-semibold cursor-pointer hover:bg-slate-200 transition whitespace-nowrap"
                  >
                    Ver componentes
                  </button>
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {teamDev.queue.map((order) => {
                    const doneRounds = Math.max(0, order.totalRounds - order.roundsRemaining);
                    const pct = Math.min(100, Math.round(((doneRounds + 0.25) / Math.max(1, order.totalRounds)) * 100));
                    const rushExtraM = Number(Math.max(0.2, order.budgetCostM * 0.35).toFixed(1));
                    const canRush = !order.rushed && order.roundsRemaining > 1 && budgetRemainingM >= rushExtraM;
                    const refundM = Number((order.budgetCostM * 0.5).toFixed(1));

                    return (
                      <div
                        key={order.id}
                        className="p-4 rounded-xl bg-white/[0.03] border border-white/10 flex flex-col justify-between gap-3"
                      >
                        <div>
                          <div className="flex items-start justify-between gap-2 mb-1">
                            <div>
                              <div className="text-xs text-slate-400">
                                {DEV_DEPARTMENTS.find((d) => d.key === order.dept)?.shortLabel} ·{' '}
                                {order.isRework ? 'Revisão técnica' : DEV_SCOPE_CONFIG[order.scope].label}
                                {order.rushed ? ' · Acelerado' : ''}
                              </div>
                              <div className="text-base font-bold text-white">{order.componentLabel}</div>
                            </div>
                            <span className="font-mono-num tabular-nums text-sm font-bold text-sky-300 shrink-0">
                              {order.roundsRemaining} GP{order.roundsRemaining > 1 ? 's' : ''}
                            </span>
                          </div>

                          <div className="h-2 rounded-full bg-white/10 overflow-hidden my-2.5">
                            <div
                              className="h-full rounded-full transition-all"
                              style={{ width: `${pct}%`, backgroundColor: team.primaryColor }}
                            />
                          </div>

                          <div className="flex flex-wrap gap-x-3 gap-y-1 text-xs text-slate-300 font-mono-num tabular-nums">
                            <span>Alvo +{order.potentialGain}</span>
                            <span className="text-emerald-300">Sucesso {Math.round(order.successChance * 100)}%</span>
                            <span className="text-rose-300">Falha {Math.round(order.failChance * 100)}%</span>
                          </div>
                        </div>

                        <div className="flex flex-wrap gap-2">
                          <button
                            type="button"
                            disabled={!canRush}
                            onClick={() => onRushOrder(order.id)}
                            className="flex-1 min-h-[40px] px-3 rounded-lg bg-amber-500/15 hover:bg-amber-500/25 border border-amber-400/35 disabled:opacity-35 text-xs font-semibold text-amber-100 cursor-pointer flex items-center justify-center gap-1.5 whitespace-nowrap"
                          >
                            <Zap className="w-3.5 h-3.5" />
                            {order.rushed
                              ? 'Acelerado'
                              : order.roundsRemaining <= 1
                                ? 'Entrega próxima'
                                : `Acelerar (+${formatBudgetM(rushExtraM)})`}
                          </button>
                          <button
                            type="button"
                            onClick={() => onCancelOrder(order.id)}
                            className="min-h-[40px] px-3 rounded-lg bg-white/[0.05] hover:bg-rose-500/20 border border-white/10 hover:border-rose-400/40 text-xs font-semibold text-slate-300 hover:text-rose-200 cursor-pointer flex items-center gap-1 whitespace-nowrap"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                            Cancelar
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Budget breakdown by department */}
            <div className="apex-card p-5 flex flex-col justify-between">
              <div>
                <h3 className="font-display text-2xl font-bold text-white mb-1">
                  Teto de orçamento P&amp;D
                </h3>
                <p className="text-xs text-slate-400 mb-4">
                  Distribuição real dos gastos da temporada por departamento técnico.
                </p>
                <div className="flex items-baseline justify-between mb-2">
                  <span className="font-mono-num tabular-nums text-2xl font-extrabold text-white">
                    {formatBudgetM(teamDev.rdBudgetSpentM)}
                  </span>
                  <span className="font-mono-num tabular-nums text-xs text-slate-400">
                    de {formatBudgetM(teamDev.rdBudgetTotalM)}
                  </span>
                </div>
                <div className="h-2.5 rounded-full bg-white/10 overflow-hidden flex mb-4">
                  {budgetBreakdown.map((item) => {
                    const w = teamDev.rdBudgetTotalM > 0 ? (item.value / teamDev.rdBudgetTotalM) * 100 : 0;
                    if (w <= 0) return null;
                    return (
                      <div
                        key={item.key}
                        className="h-full"
                        style={{ width: `${Math.min(100, w)}%`, backgroundColor: item.color }}
                        title={`${item.label}: ${formatBudgetM(item.value)}`}
                      />
                    );
                  })}
                </div>
                <div className="space-y-2 text-xs">
                  {budgetBreakdown.map((item) => (
                    <div key={item.key} className="flex items-center justify-between border-b border-white/[0.06] pb-1.5">
                      <span className="text-slate-300 flex items-center gap-2">
                        <span className="w-2.5 h-2.5 rounded-sm shrink-0" style={{ backgroundColor: item.color }} />
                        {item.label}
                      </span>
                      <span className="font-mono-num tabular-nums text-white font-semibold">
                        {formatBudgetM(item.value)}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
              <div className="text-xs text-slate-400 mt-4 pt-2 border-t border-white/[0.08] flex justify-between">
                <span>Disponível</span>
                <span className="font-mono-num tabular-nums font-bold text-emerald-300">
                  {formatBudgetM(budgetRemainingM)}
                </span>
              </div>
            </div>
          </div>

          {/* 5 Technical Departments with real invest/upgrade buttons */}
          <div className="apex-card p-5">
            <h3 className="font-display text-2xl font-bold text-white mb-1">
              Departamentos técnicos
            </h3>
            <p className="text-xs text-slate-400 mb-4">
              Invista em um departamento para elevar eficiência geral, precisão de correlação (túnel/CFD) e velocidade de fabricação.
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3.5">
              {DEV_DEPARTMENTS.map((dept) => {
                const Icon = DEPT_ICONS[dept.key];
                const profile = teamDev.departments[dept.key];
                const corr = profile.correlation ?? profile.efficiency;
                const speed = profile.manufacturingSpeed ?? profile.efficiency;
                const upgQuote = quoteDepartmentUpgrade(state, team.id, dept.key);
                const effColor =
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
                    className="p-3.5 rounded-xl bg-white/[0.03] border border-white/10 flex flex-col justify-between gap-3"
                  >
                    <div>
                      <div className="flex items-center justify-between mb-1.5">
                        <Icon className="w-4 h-4 text-slate-300" />
                        <span className="text-xs font-mono-num tabular-nums text-slate-400">
                          Nv {profile.level}/5
                        </span>
                      </div>
                      <div className="text-sm font-bold text-white leading-tight">{dept.shortLabel}</div>
                      <div className="text-xs text-slate-400 mt-0.5 truncate" title={profile.headTitle}>
                        {profile.headTitle}
                      </div>
                    </div>

                    <div className="space-y-1.5">
                      <div className="flex items-baseline justify-between">
                        <span className={`font-display text-2xl font-extrabold font-mono-num tabular-nums ${effColor}`}>
                          {profile.efficiency}%
                        </span>
                        <span className="text-xs text-slate-300 truncate pl-1">{profile.specialty}</span>
                      </div>
                      <div className="h-1.5 rounded-full bg-white/10 overflow-hidden">
                        <div
                          className="h-full rounded-full"
                          style={{ width: `${profile.efficiency}%`, backgroundColor: DEPT_COLORS[dept.key] }}
                        />
                      </div>
                      <div className="flex justify-between text-xs text-slate-400 font-mono-num tabular-nums pt-1">
                        <span>Correl. {corr}%</span>
                        <span>Ritmo {speed}%</span>
                      </div>
                    </div>

                    {onInvestDepartment && (
                      <div>
                        <button
                          type="button"
                          disabled={!upgQuote.canUpgrade}
                          onClick={() => onInvestDepartment(dept.key)}
                          className="w-full min-h-[40px] px-2.5 rounded-lg bg-white/10 hover:bg-white/20 disabled:opacity-35 text-xs font-semibold text-white cursor-pointer transition whitespace-nowrap"
                          title={upgQuote.blockReason ?? `Reforçar ${dept.label} (+4% efic., +5% correlação, +4% ritmo)`}
                        >
                          {upgQuote.investmentLevel >= upgQuote.maxInvestments
                            ? 'Limite anual (3/3)'
                            : `Reforçar · ${formatBudgetM(upgQuote.budgetCostM)}`}
                        </button>
                        <div className="text-xs text-slate-400 text-center mt-1 font-mono-num tabular-nums">
                          {upgQuote.rpCost} PR · {upgQuote.investmentLevel}/{upgQuote.maxInvestments} ano
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>

          {/* Grid Technical Department Ranking */}
          <div className="apex-card p-5">
            <h3 className="font-display text-2xl font-bold text-white mb-1">
              Comparativo técnico entre equipes
            </h3>
            <p className="text-xs text-slate-400 mb-4">
              Diferenças reais de eficiência por departamento técnico no grid da {state.tier}.
            </p>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-white/10 text-slate-400">
                    <th className="py-2.5 pr-3 font-semibold">Equipe</th>
                    {DEV_DEPARTMENTS.map((d) => (
                      <th key={d.key} className="py-2.5 px-2 font-semibold text-center whitespace-nowrap">
                        {d.shortLabel}
                      </th>
                    ))}
                    <th className="py-2.5 pl-2 font-semibold text-right whitespace-nowrap">Média</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/[0.06]">
                  {gridComparisonTeams.map((t) => {
                    const td = ensureTeamCarDev(t, state);
                    const isMine = t.id === team.id;
                    const avgEff = Math.round(
                      DEV_DEPARTMENTS.reduce((sum, d) => sum + td.departments[d.key].efficiency, 0) /
                        DEV_DEPARTMENTS.length
                    );
                    return (
                      <tr key={t.id} className={isMine ? 'bg-white/[0.06]' : 'hover:bg-white/[0.03]'}>
                        <td className="py-2.5 pr-3 font-semibold text-white whitespace-nowrap">
                          <span className="inline-block w-2 h-2 rounded-sm mr-2" style={{ backgroundColor: t.primaryColor }} />
                          {t.shortName}
                          {isMine && <span className="ml-2 text-amber-300 font-semibold">(Você)</span>}
                        </td>
                        {DEV_DEPARTMENTS.map((d) => {
                          const eff = td.departments[d.key].efficiency;
                          const cls =
                            eff >= 88
                              ? 'text-emerald-300 font-bold'
                              : eff >= 79
                                ? 'text-sky-300'
                                : eff < 74
                                  ? 'text-amber-300'
                                  : 'text-slate-300';
                          return (
                            <td key={d.key} className={`py-2.5 px-2 text-center font-mono-num tabular-nums ${cls}`}>
                              {eff}%
                            </td>
                          );
                        })}
                        <td className="py-2.5 pl-2 text-right font-mono-num tabular-nums font-bold text-white">
                          {avgEff}%
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>

          {/* Development History Log */}
          <div className="apex-card p-5">
            <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
              <div>
                <h3 className="font-display text-2xl font-bold text-white flex items-center gap-2">
                  <History className="w-5 h-5 text-slate-300" />
                  Histórico de atualizações
                </h3>
                <p className="text-xs text-slate-400">
                  Entregas concluídas, ganhos parciais, falhas de correlação e revisões técnicas.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowAllGridLogs((v) => !v)}
                className="min-h-[40px] px-3.5 rounded-lg text-xs font-semibold border border-white/15 bg-white/[0.04] hover:bg-white/[0.09] text-slate-200 cursor-pointer whitespace-nowrap"
              >
                {showAllGridLogs ? 'Só minha equipe' : 'Todo o grid'}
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
                  const label = log.reverted
                    ? 'Revertida'
                    : log.reworked
                      ? isSuccess
                        ? 'Revisada'
                        : isPartial
                          ? 'Parcial'
                          : 'Falha'
                      : isSuccess
                        ? 'Sucesso'
                        : isPartial
                          ? 'Parcial'
                          : 'Falha';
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
                          <span className="text-xs text-slate-400">
                            {log.teamName} · {log.year} · Etapa {log.round}
                          </span>
                        </div>
                        <p className="text-xs text-slate-300 leading-relaxed pl-6">{log.note}</p>
                      </div>
                      <span
                        className={`font-mono-num tabular-nums text-xs font-bold shrink-0 ${
                          isSuccess
                            ? 'text-emerald-300'
                            : isPartial
                              ? 'text-amber-300'
                              : 'text-rose-300'
                        }`}
                      >
                        {label} {log.delta > 0 ? `+${log.delta}` : log.delta < 0 ? `${log.delta}` : '0'}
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
          {/* Interactive Circuit Diagnostic with Radar */}
          <div className="apex-card p-5">
            <div className="flex flex-wrap items-start justify-between gap-4 mb-5">
              <div>
                <h3 className="font-display text-2xl font-bold text-white">
                  Diagnóstico: {inspectedCircuit.flag} {inspectedCircuit.gpName}
                </h3>
                <p className="text-xs text-slate-300 mt-0.5">
                  {inspectedProfile.dominantLabel} — {inspectedProfile.weaknessHint}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-3">
                <select
                  value={inspectedCircuit.id}
                  onChange={(e) => setSelectedCircuitId(e.target.value)}
                  aria-label="Selecionar circuito para diagnóstico"
                  className="min-h-[42px] px-3 rounded-lg bg-[#12151C] border border-white/15 text-xs font-semibold text-white cursor-pointer"
                >
                  {calendarCircuits.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.flag} {c.gpName} ({c.trackType})
                    </option>
                  ))}
                </select>
                <div className="text-right">
                  <span className="text-xs text-slate-400 block">Impacto estimado</span>
                  <span
                    className={`font-display text-2xl font-extrabold font-mono-num tabular-nums ${
                      inspDeltaGood ? 'text-emerald-300' : inspDeltaBad ? 'text-rose-300' : 'text-white'
                    }`}
                  >
                    {formatDeltaSec(inspectedPerf.paceDeltaSec)}
                  </span>
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-center">
              <div className="lg:col-span-5">
                <CarTrackRadar
                  color={team.primaryColor}
                  axes={[
                    { label: 'Alta vel.', car: inspectedPerf.highSpeedScore, demand: inspectedProfile.highSpeed },
                    { label: 'Downforce', car: inspectedPerf.aeroScore, demand: inspectedProfile.aeroDownforce },
                    { label: 'Travado', car: inspectedPerf.tightScore, demand: inspectedProfile.technicalTight },
                    { label: 'Zebras', car: inspectedPerf.kerbsScore, demand: inspectedProfile.kerbsAndBumps },
                    { label: 'Freios', car: inspectedPerf.brakesRelScore, demand: inspectedProfile.stressAndBrakes },
                  ]}
                />
                <div className="flex items-center justify-center gap-5 text-xs text-slate-300 mt-1">
                  <span className="flex items-center gap-1.5">
                    <span className="w-3 h-0.5" style={{ backgroundColor: team.primaryColor }} />
                    {team.shortName}
                  </span>
                  <span className="flex items-center gap-1.5">
                    <span className="w-3 border-t border-dashed border-white/75" />
                    Exigência da pista
                  </span>
                </div>
              </div>

              <div className="lg:col-span-7 space-y-3">
                {[
                  { label: 'Velocidade de reta', demand: inspectedProfile.highSpeed, car: inspectedPerf.highSpeedScore },
                  { label: 'Downforce de curva', demand: inspectedProfile.aeroDownforce, car: inspectedPerf.aeroScore },
                  { label: 'Agilidade em travadas', demand: inspectedProfile.technicalTight, car: inspectedPerf.tightScore },
                  { label: 'Zebras e ondulações', demand: inspectedProfile.kerbsAndBumps, car: inspectedPerf.kerbsScore },
                  { label: 'Freios e refrigeração', demand: inspectedProfile.stressAndBrakes, car: inspectedPerf.brakesRelScore },
                ].map((axis) => {
                  const diff = axis.car - team.carRating;
                  return (
                    <div key={axis.label} className="space-y-1">
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-semibold text-white">{axis.label}</span>
                        <span className="font-mono-num tabular-nums text-slate-300">
                          Carro <strong className="text-white">{axis.car}</strong>
                          <span className={`ml-1.5 ${diff > 1 ? 'text-emerald-300' : diff < -1 ? 'text-rose-300' : 'text-slate-400'}`}>
                            ({diff > 0 ? `+${diff}` : diff})
                          </span>
                          <span className="mx-2 text-slate-600">·</span>
                          Pista {axis.demand}%
                        </span>
                      </div>
                      <div className="relative h-2 rounded-full bg-white/10 overflow-hidden">
                        <div
                          className="h-full rounded-full"
                          style={{ width: `${Math.min(100, axis.car)}%`, backgroundColor: team.primaryColor }}
                        />
                        <div
                          className="absolute top-0 bottom-0 w-0.5 bg-white/80"
                          style={{ left: `${Math.min(100, axis.demand)}%` }}
                          title={`Exigência da pista: ${axis.demand}%`}
                        />
                      </div>
                    </div>
                  );
                })}

                <div className="flex flex-wrap gap-x-5 gap-y-1.5 pt-3 border-t border-white/[0.08] text-xs text-slate-300">
                  <span>
                    <strong className="text-emerald-300">Ponto forte:</strong> {inspectedPerf.strengthLabel}
                  </span>
                  <span>
                    <strong className="text-rose-300">Ponto fraco:</strong> {inspectedPerf.weaknessLabel}
                  </span>
                  <span>
                    <strong className="text-sky-300">Desgaste:</strong>{' '}
                    <span className="font-mono-num tabular-nums">{Math.round(inspectedPerf.tyreWearMult * 100)}%</span>
                  </span>
                  <span>
                    <strong className="text-amber-300">Risco mecânico:</strong>{' '}
                    <span className="font-mono-num tabular-nums">{Math.round(inspectedPerf.reliabilityMult * 100)}%</span>
                  </span>
                </div>
              </div>
            </div>
          </div>

          {/* Benchmark comparison across 6 contrasting circuits */}
          <div className="apex-card p-5">
            <h3 className="font-display text-2xl font-bold text-white mb-1">
              Comparativo do grid por tipo de pista
            </h3>
            <p className="text-xs text-slate-400 mb-4">
              Valores negativos indicam ganho relativo ao carro base; positivos indicam sofrimento naquele estilo de circuito.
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
                      <tr key={t.id} className={isMine ? 'bg-white/[0.06]' : 'hover:bg-white/[0.03]'}>
                        <td className="py-2.5 pr-3 font-semibold text-white whitespace-nowrap">
                          <span className="inline-block w-2 h-2 rounded-sm mr-2" style={{ backgroundColor: t.primaryColor }} />
                          <span>{t.shortName}</span>
                          {isMine && <span className="ml-1.5 text-amber-300 font-semibold">(Você)</span>}
                        </td>
                        <td className="py-2.5 px-2 text-center font-mono-num tabular-nums text-slate-300">
                          {t.carRating}
                        </td>
                        {benchmarkCircuits.map((bc) => {
                          const perf = computeCarCircuitPerformance(t, bc, state, isMine);
                          const color =
                            perf.paceDeltaSec <= -0.04
                              ? 'text-emerald-300'
                              : perf.paceDeltaSec >= 0.04
                                ? 'text-rose-300'
                                : 'text-slate-300';
                          return (
                            <td key={bc.id} className="py-2.5 px-2 text-center font-mono-num tabular-nums whitespace-nowrap">
                              <span className={`font-bold ${color}`}>{formatDeltaSec(perf.paceDeltaSec)}</span>
                              <span className="block text-xs text-slate-500">{perf.fitScore}</span>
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
