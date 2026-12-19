import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Briefcase,
  Building2,
  CheckCircle2,
  DollarSign,
  Lock,
  TrendingDown,
  TrendingUp,
  UserMinus,
  Users,
  Wrench,
} from 'lucide-react';
import {
  computeContractBuyoutM,
  DEFAULT_RD_ALLOCATION,
  getAcademyLabel,
  getCarUpgradeCost,
  getOwnerBuyCostM,
  getOwnerFinancialPreview,
  getPlayerTeam,
} from '../engine/careerEngine';
import { getDriverRecentAvg } from '../engine/driverMarket';
import { CareerState, CarUpgrades, RdAllocation, TeamFacilities } from '../types/game';
import { TeamBadge } from './TeamBadge';

interface OwnerNegotiateResult {
  ok: boolean;
  refused?: boolean;
  counterSalary?: number;
  counterRole?: 'Primeiro Piloto' | 'Segundo Piloto' | 'Igualdade';
  message: string;
}

interface OwnerModeViewProps {
  state: CareerState;
  onStartRace: () => void;
  onActivateOwnerMode: (teamId: string) => void;
  onOwnerHireDriver: (driverId: string, slotIdx: number) => void;
  onOwnerNegotiateDriver?: (
    driverId: string,
    slotIdx: number,
    params: {
      offerSalaryK?: number;
      years?: 1 | 2 | 3;
      role?: 'Primeiro Piloto' | 'Segundo Piloto' | 'Igualdade';
    }
  ) => OwnerNegotiateResult;
  onOwnerReleaseTeammate: (slotIdx: number) => void;
  onOwnerUpgradeStaff: (staffIdx: number) => void;
  onOwnerUpgradeFacility: (fac: keyof TeamFacilities) => void;
  onOwnerSetRdAllocation: (alloc: RdAllocation) => void;
  onUpgradeCar: (branch: keyof CarUpgrades, risky: boolean, shareWithMate: boolean) => void;
}

const BRANCH_LABELS: { key: keyof CarUpgrades; label: string }[] = [
  { key: 'aero', label: 'Aerodinâmica' },
  { key: 'motor', label: 'Motor' },
  { key: 'chassi', label: 'Chassi' },
  { key: 'confiabilidade', label: 'Confiabilidade' },
  { key: 'pneus', label: 'Pneus' },
];

const FAC_LABELS: { key: keyof TeamFacilities; label: string }[] = [
  { key: 'simulador', label: 'Simulador' },
  { key: 'tunelVento', label: 'Túnel de Vento' },
  { key: 'academia', label: 'Academia' },
];

export const OwnerModeView: React.FC<OwnerModeViewProps> = ({
  state,
  onStartRace,
  onActivateOwnerMode,
  onOwnerHireDriver,
  onOwnerNegotiateDriver,
  onOwnerReleaseTeammate,
  onOwnerUpgradeStaff,
  onOwnerUpgradeFacility,
  onOwnerSetRdAllocation,
  onUpgradeCar,
}) => {
  const [section, setSection] = useState<'finances' | 'drivers' | 'staff' | 'rd'>('finances');
  const [marketTierFilter, setMarketTierFilter] = useState<'F1' | 'F2' | 'FA'>('F1');
  const [riskyRd, setRiskyRd] = useState(false);
  const [negotiatingId, setNegotiatingId] = useState<string | null>(null);
  const [offerSalaryK, setOfferSalaryK] = useState<number>(3000);
  const [offerYears, setOfferYears] = useState<1 | 2 | 3>(2);
  const [offerRole, setOfferRole] = useState<'Primeiro Piloto' | 'Segundo Piloto' | 'Igualdade'>('Igualdade');
  const [lastNegResult, setLastNegResult] = useState<OwnerNegotiateResult | null>(null);

  const playerTeam = getPlayerTeam(state);
  const ownedTeam = state.player.isTeamOwner
    ? state.teams.find((t) => t.id === state.player.ownedTeamId) ?? null
    : null;
  const f1Teams = useMemo(
    () => state.teams.filter((t) => t.tier === 'F1').sort((a, b) => b.carRating - a.carRating),
    [state.teams]
  );

  const preview = useMemo(
    () => (ownedTeam ? getOwnerFinancialPreview(state, ownedTeam) : null),
    [ownedTeam, state]
  );

  const candidates = useMemo(() => {
    return state.drivers
      .filter((d) => {
        if (d.retired || d.isPlayer) return false;
        if (ownedTeam && ownedTeam.drivers.includes(d.id)) return false;
        if (marketTierFilter === 'FA') return Boolean(d.isFreeAgent) && (d.tier === 'F1' || d.tier === 'F2');
        return !d.isFreeAgent && d.tier === marketTierFilter && Boolean(d.teamId);
      })
      .sort((a, b) => b.rating - a.rating)
      .slice(0, 12);
  }, [marketTierFilter, ownedTeam, state.drivers]);

  const rdAlloc: RdAllocation = state.ownerRdAllocation ?? DEFAULT_RD_ALLOCATION;
  const handleAllocAdjust = (key: keyof RdAllocation, nextVal: number) => {
    const clamped = Math.max(0, Math.min(60, Math.round(nextVal)));
    const otherKeys = (Object.keys(rdAlloc) as (keyof RdAllocation)[]).filter((k) => k !== key);
    const otherSum = otherKeys.reduce((s, k) => s + rdAlloc[k], 0);
    const targetOtherSum = 100 - clamped;
    const next: RdAllocation = { ...rdAlloc, [key]: clamped };
    let assigned = 0;
    otherKeys.forEach((k, idx) => {
      if (idx === otherKeys.length - 1) {
        next[k] = Math.max(0, targetOtherSum - assigned);
      } else {
        const share = otherSum > 0 ? Math.round((rdAlloc[k] / otherSum) * targetOtherSum) : Math.round(targetOtherSum / otherKeys.length);
        next[k] = Math.max(0, share);
        assigned += next[k];
      }
    });
    onOwnerSetRdAllocation(next);
  };

  const personalBalanceM = Number((state.player.balance / 1000).toFixed(1));
  const negStreak = state.ownerNegativeBudgetYears ?? 0;

  return (
    <div className="max-w-[1440px] mx-auto px-3 sm:px-6 pb-8">
      <div className="apex-hero-card p-5 sm:p-8">
        <div className="flex flex-wrap items-center justify-between gap-3 mb-2">
          <div>
            <div className="flex items-center gap-2 mb-1">
              <Briefcase className="w-5 h-5" style={{ color: playerTeam.primaryColor }} />
              <span className="text-xs font-medium" style={{ color: playerTeam.primaryColor }}>
                Gestão Executiva · F1
              </span>
            </div>
            <h2 className="font-display text-3xl font-extrabold text-white">Modo Dono de Equipe</h2>
          </div>
          {ownedTeam && (
            <div className="text-right font-mono-num">
              <span className="text-xs text-slate-400 block">Caixa da Equipe</span>
              <span className={`text-2xl font-extrabold ${ownedTeam.budget < 0 ? 'text-red-400' : 'text-emerald-400'}`}>
                US$ {ownedTeam.budget.toFixed(1)}M
              </span>
            </div>
          )}
        </div>

        {!state.player.isOwnerModeUnlocked ? (
          <div className="p-6 rounded-xl bg-white/[0.03] border border-white/10 text-center my-4 flex flex-col items-center gap-2">
            <Lock className="w-8 h-8 text-slate-400 mb-1" />
            <h3 className="text-lg font-bold text-white">Bloqueado</h3>
            <p className="text-sm text-slate-300 max-w-md mx-auto">
              Conquiste um Campeonato Mundial de Fórmula 1 para assumir sua equipe atual ou comprar uma escuderia com seu saldo acumulado.
            </p>
            <button
              type="button"
              onClick={onStartRace}
              className="mt-2 min-h-[44px] px-5 rounded-lg text-sm font-semibold text-white active:scale-[0.97] cursor-pointer"
              style={{ backgroundColor: playerTeam.primaryColor }}
            >
              Continuar Temporada
            </button>
          </div>
        ) : !ownedTeam ? (
          <div>
            <p className="text-sm text-slate-300 mb-2">
              Como Campeão Mundial, você pode assumir sua equipe atual sem custo ou comprar outra escuderia da F1 com seu saldo pessoal (
              <span className="font-mono-num text-emerald-400 font-bold">US$ {personalBalanceM.toFixed(1)}M</span>).
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 mt-4">
              {f1Teams.map((ft) => {
                const costM = getOwnerBuyCostM(state, ft);
                const canAfford = costM === 0 || state.player.balance >= costM * 1000;
                const isCurrent = ft.id === playerTeam.id;
                return (
                  <button
                    key={ft.id}
                    type="button"
                    disabled={!canAfford}
                    onClick={() => onActivateOwnerMode(ft.id)}
                    className="min-h-[76px] p-4 rounded-xl bg-white/[0.04] hover:bg-white/[0.1] disabled:opacity-40 active:scale-[0.98] border border-white/15 text-left cursor-pointer"
                  >
                    <div className="flex items-center gap-3">
                      <TeamBadge team={ft} size="md" />
                      <div className="min-w-0">
                        <div className="font-bold text-white text-sm truncate">{ft.name}</div>
                        <div className="text-xs text-slate-300 font-mono-num">
                          Carro {ft.carRating} · Caixa US$ {ft.budget.toFixed(0)}M
                        </div>
                        <div className={`text-xs font-bold mt-0.5 ${isCurrent ? 'text-emerald-400' : canAfford ? 'text-white' : 'text-red-300'}`}>
                          {isCurrent ? 'Assumir equipe atual (Grátis)' : `Comprar: US$ ${costM}M`}
                        </div>
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        ) : (
          <div className="space-y-5 mt-4">
            {/* Bankruptcy Alert */}
            {negStreak >= 1 && (
              <div className="p-3.5 rounded-xl bg-red-500/15 border border-red-500/40 text-xs sm:text-sm text-red-200 flex items-center gap-2.5">
                <AlertTriangle className="w-5 h-5 shrink-0 text-red-400" />
                <span>
                  <strong>Alerta de Falência ({negStreak}/2 anos no vermelho):</strong> se o orçamento terminar negativo novamente no fim desta temporada, a equipe será vendida e você volta a ser apenas piloto (sem game over).
                </span>
              </div>
            )}

            {/* Header Bar */}
            <div className="p-4 rounded-xl bg-white/[0.04] border border-white/15 flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <TeamBadge team={ownedTeam} size="lg" />
                <div>
                  <h3 className="font-display text-2xl font-bold text-white">{ownedTeam.name}</h3>
                  <p className="text-xs text-slate-300">
                    Carro Nota {ownedTeam.carRating} · Meta Construtores: Top {preview?.targetPos} · Relação Companheiro: {state.teammateRel ?? 65}/100
                  </p>
                </div>
              </div>
              <span className="text-xs font-semibold text-emerald-400 flex items-center gap-1.5">
                <CheckCircle2 className="w-4 h-4" />
                Piloto & Chefe Executivo
              </span>
            </div>

            {/* Section Tabs */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              {([
                ['finances', 'Finanças', DollarSign],
                ['drivers', 'Pilotos', Users],
                ['staff', 'Staff & Fábrica', Building2],
                ['rd', 'P&D & Alocação', Wrench],
              ] as const).map(([key, label, Icon]) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => setSection(key)}
                  className={`min-h-[44px] px-3 rounded-lg text-xs sm:text-sm font-semibold flex items-center justify-center gap-2 border transition-all cursor-pointer ${
                    section === key
                      ? 'bg-white text-black border-white'
                      : 'bg-white/[0.04] text-slate-200 border-white/10 hover:border-white/25'
                  }`}
                >
                  <Icon className="w-4 h-4" />
                  {label}
                </button>
              ))}
            </div>

            {/* FINANCES */}
            {section === 'finances' && preview && (
              <div className="space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                  <div className="p-4 rounded-xl bg-white/[0.03] border border-white/10">
                    <span className="text-xs text-slate-400 block">Receitas Estimadas</span>
                    <span className="font-mono-num text-xl font-extrabold text-emerald-400">
                      +US$ {preview.totalIncomeM.toFixed(1)}M
                    </span>
                    <p className="text-xs text-slate-300 mt-1">
                      Prêmio: ${preview.prizeIncomeM}M · Patrocínio: ${preview.sponsorIncomeM}M
                    </p>
                  </div>
                  <div className="p-4 rounded-xl bg-white/[0.03] border border-white/10">
                    <span className="text-xs text-slate-400 block">Custos Anuais</span>
                    <span className="font-mono-num text-xl font-extrabold text-red-300">
                      -US$ {preview.totalCostM.toFixed(1)}M
                    </span>
                    <p className="text-xs text-slate-300 mt-1">
                      Pilotos: ${preview.driverSalariesM}M · Staff: ${preview.staffCostM}M · P&D: ${preview.rdSpendM}M
                    </p>
                  </div>
                  <div className="p-4 rounded-xl bg-white/[0.03] border border-white/10">
                    <span className="text-xs text-slate-400 block">Meta Construtores (Top {preview.targetPos})</span>
                    <span className={`font-mono-num text-xl font-extrabold ${preview.targetBonusPenaltyM > 0 ? 'text-emerald-400' : preview.targetBonusPenaltyM < 0 ? 'text-red-400' : 'text-slate-200'}`}>
                      {preview.targetBonusPenaltyM > 0 ? `+$${preview.targetBonusPenaltyM}M` : preview.targetBonusPenaltyM < 0 ? `-$${Math.abs(preview.targetBonusPenaltyM)}M` : 'Neutro'}
                    </span>
                    <p className="text-xs text-slate-300 mt-1">Posição atual estimada: P{preview.estPos}</p>
                  </div>
                  <div className="p-4 rounded-xl bg-white/[0.03] border border-white/10">
                    <span className="text-xs text-slate-400 block">Balanço Projetado</span>
                    <span className={`font-mono-num text-xl font-extrabold flex items-center gap-1.5 ${preview.netM >= 0 ? 'text-emerald-400' : 'text-red-400'}`}>
                      {preview.netM >= 0 ? <TrendingUp className="w-4 h-4" /> : <TrendingDown className="w-4 h-4" />}
                      {preview.netM >= 0 ? '+' : ''}US$ {preview.netM.toFixed(1)}M
                    </span>
                    <p className="text-xs text-slate-300 mt-1">Caixa final est.: US$ {preview.projectedBudgetM.toFixed(1)}M</p>
                  </div>
                </div>

                {(state.ownerSeasonHistory?.length ?? 0) > 0 && (
                  <div>
                    <h4 className="text-xs text-slate-400 font-medium mb-2">Histórico Financeiro</h4>
                    <div className="rounded-xl bg-white/[0.02] border border-white/10 divide-y divide-white/[0.08] overflow-x-auto">
                      {state.ownerSeasonHistory!.slice().reverse().map((h) => (
                        <div key={h.year} className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 text-xs font-mono-num">
                          <span className="text-white font-bold">{h.year} · P{h.constructorPos} (meta Top {h.constructorTarget})</span>
                          <span className={h.netM >= 0 ? 'text-emerald-400' : 'text-red-400'}>
                            {h.netM >= 0 ? '+' : ''}${h.netM.toFixed(1)}M · Caixa ${h.endBudgetM.toFixed(1)}M {h.soldByBankruptcy ? '· VENDIDA' : ''}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* DRIVERS */}
            {section === 'drivers' && (
              <div className="space-y-4">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {ownedTeam.drivers.map((dId, slotIdx) => {
                    const drv = state.drivers.find((d) => d.id === dId);
                    const isPlayerCar = Boolean(drv?.isPlayer);
                    const sevCost = drv ? Math.max(1, Number(((drv.salary / 1000) * 0.4).toFixed(1))) : 0;
                    return (
                      <div key={slotIdx} className="p-4 rounded-xl bg-white/[0.03] border border-white/10 space-y-3">
                        <div className="flex items-center justify-between gap-2">
                          <div>
                            <div className="text-xs text-slate-400">Assento {slotIdx + 1}</div>
                            <div className="text-lg font-bold text-white">
                              {drv ? `${drv.flag} ${drv.name} (${drv.rating})` : 'Vago'}
                            </div>
                            {drv && (
                              <div className="text-xs text-slate-300 font-mono-num">
                                Salário: US$ {((isPlayerCar ? state.player.salary : drv.salary) / 1000).toFixed(1)}M/ano
                              </div>
                            )}
                          </div>
                          {!isPlayerCar && drv && (
                            <button
                              type="button"
                              onClick={() => onOwnerReleaseTeammate(slotIdx)}
                              className="min-h-[44px] px-3 rounded-lg bg-red-500/15 hover:bg-red-500/25 text-red-200 text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
                            >
                              <UserMinus className="w-4 h-4" />
                              Demitir (${sevCost}M)
                            </button>
                          )}
                        </div>
                        {isPlayerCar && (
                          <p className="text-xs text-emerald-300">Seu carro — você pilota enquanto gerencia a escuderia.</p>
                        )}
                      </div>
                    );
                  })}
                </div>

                <div className="p-4 rounded-xl bg-white/[0.03] border border-white/10 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs font-medium text-slate-300">
                      Mercado de Pilotos (troca atômica — grid sempre íntegro)
                    </span>
                    <div className="flex gap-1.5">
                      {(['F1', 'F2', 'FA'] as const).map((f) => (
                        <button
                          key={f}
                          type="button"
                          onClick={() => setMarketTierFilter(f)}
                          className={`min-h-[36px] px-3 rounded-md text-xs font-bold cursor-pointer ${
                            marketTierFilter === f ? 'bg-white text-black' : 'bg-white/10 text-slate-200'
                          }`}
                        >
                          {f === 'FA' ? 'Sem Equipe' : f}
                        </button>
                      ))}
                    </div>
                  </div>
                  {candidates.length === 0 ? (
                    <p className="text-xs text-slate-400">Nenhum piloto disponível neste filtro.</p>
                  ) : (
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                      {candidates.map((cand) => {
                        const buyoutM = cand.isFreeAgent ? 0 : computeContractBuyoutM(cand, false);
                        const hireCostM = Math.max(1.5, Number((buyoutM + Math.max(1, cand.salary / 1000) * 0.6).toFixed(1)));
                        const mateSlot = ownedTeam.drivers.findIndex((id) => id !== state.player.id);
                        const canOpen = mateSlot >= 0;
                        const academy = getAcademyLabel(cand.academyTeamId);
                        const recentAvg = getDriverRecentAvg(cand);
                        const isNeg = negotiatingId === cand.id;
                        return (
                          <div key={cand.id} className="p-3 rounded-lg bg-white/[0.04] border border-white/10 space-y-2.5">
                            <div className="flex items-start justify-between gap-2">
                              <div className="min-w-0">
                                <div className="text-sm font-bold text-white truncate">
                                  {cand.flag} {cand.surname} ({cand.rating})
                                </div>
                                <div className="text-xs text-slate-400 font-mono-num">
                                  {cand.tier} · {cand.age}a · ${(cand.salary / 1000).toFixed(1)}M/ano
                                </div>
                                <div className="text-[11px] text-slate-400 font-mono-num mt-0.5">
                                  {cand.isFreeAgent ? 'Sem contrato' : `${cand.contractYears}a restante(s) · Multa $${buyoutM.toFixed(1)}M`}
                                  {recentAvg !== null ? ` · Méd. P${recentAvg.toFixed(1)}` : ''}
                                </div>
                                {academy && (
                                  <div className="text-[11px] text-violet-300 mt-0.5 truncate">{academy}</div>
                                )}
                              </div>
                              <button
                                type="button"
                                disabled={!canOpen}
                                onClick={() => {
                                  if (onOwnerNegotiateDriver) {
                                    setNegotiatingId(isNeg ? null : cand.id);
                                    setOfferSalaryK(Math.max(500, Math.round(cand.salary * 1.05)));
                                    setOfferYears(2);
                                    setOfferRole('Igualdade');
                                    setLastNegResult(null);
                                  } else {
                                    onOwnerHireDriver(cand.id, mateSlot);
                                  }
                                }}
                                className="min-h-[40px] px-3 rounded-lg bg-white/12 hover:bg-white/25 disabled:opacity-35 text-xs font-semibold text-white shrink-0 cursor-pointer"
                              >
                                {onOwnerNegotiateDriver ? (isNeg ? 'Fechar' : 'Proposta') : `$${hireCostM.toFixed(0)}M`}
                              </button>
                            </div>

                            {isNeg && onOwnerNegotiateDriver && mateSlot >= 0 && (
                              <div className="p-2.5 rounded-lg bg-black/30 border border-white/10 space-y-2 text-xs">
                                <div className="flex items-center justify-between">
                                  <span className="text-slate-300">Salário ofertado</span>
                                  <span className="font-mono-num font-bold text-emerald-400">
                                    US$ {(offerSalaryK / 1000).toFixed(1)}M/ano
                                  </span>
                                </div>
                                <input
                                  type="range"
                                  min={Math.max(300, Math.round(cand.salary * 0.6))}
                                  max={Math.max(2000, Math.round(cand.salary * 2.1))}
                                  step={100}
                                  value={offerSalaryK}
                                  onChange={(e) => setOfferSalaryK(Number(e.target.value))}
                                  className="w-full accent-white cursor-pointer"
                                />
                                <div className="grid grid-cols-3 gap-1">
                                  {([1, 2, 3] as const).map((yr) => (
                                    <button
                                      key={yr}
                                      type="button"
                                      onClick={() => setOfferYears(yr)}
                                      className={`py-1 rounded font-bold cursor-pointer ${offerYears === yr ? 'bg-white text-black' : 'bg-white/10 text-slate-200'}`}
                                    >
                                      {yr}A
                                    </button>
                                  ))}
                                </div>
                                <div className="grid grid-cols-3 gap-1">
                                  {(['Segundo Piloto', 'Igualdade', 'Primeiro Piloto'] as const).map((role) => (
                                    <button
                                      key={role}
                                      type="button"
                                      onClick={() => setOfferRole(role)}
                                      className={`py-1 rounded text-[11px] font-bold cursor-pointer ${offerRole === role ? 'bg-white text-black' : 'bg-white/10 text-slate-200'}`}
                                    >
                                      {role === 'Primeiro Piloto' ? '1º' : role === 'Segundo Piloto' ? '2º' : 'Igual'}
                                    </button>
                                  ))}
                                </div>
                                <button
                                  type="button"
                                  onClick={() => {
                                    const res = onOwnerNegotiateDriver(cand.id, mateSlot, {
                                      offerSalaryK,
                                      years: offerYears,
                                      role: offerRole,
                                    });
                                    setLastNegResult(res);
                                    if (res.ok) setNegotiatingId(null);
                                  }}
                                  className="w-full min-h-[36px] rounded-lg bg-white text-black font-bold cursor-pointer"
                                >
                                  Enviar Proposta (custo est. ~${hireCostM.toFixed(1)}M)
                                </button>
                                {lastNegResult && !lastNegResult.ok && (
                                  <div className="p-2 rounded bg-red-500/15 border border-red-500/30 text-red-200 space-y-1.5">
                                    <p className="leading-snug">{lastNegResult.message}</p>
                                    {(lastNegResult.counterSalary || lastNegResult.counterRole) && (
                                      <button
                                        type="button"
                                        onClick={() => {
                                          if (lastNegResult.counterSalary) setOfferSalaryK(lastNegResult.counterSalary);
                                          if (lastNegResult.counterRole) setOfferRole(lastNegResult.counterRole);
                                        }}
                                        className="px-2 py-1 rounded bg-white/15 hover:bg-white/25 text-white font-semibold cursor-pointer"
                                      >
                                        Igualar pedida
                                      </button>
                                    )}
                                  </div>
                                )}
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* STAFF & FACILITIES */}
            {section === 'staff' && (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="space-y-2.5">
                  <h4 className="text-xs text-slate-400 font-medium">Equipe Técnica (Staff)</h4>
                  {ownedTeam.staff.map((m, idx) => {
                    const costM = Math.max(4, Math.round((m.rating - 60) * 0.45));
                    const maxed = m.rating >= 96;
                    return (
                      <div key={m.role} className="p-4 rounded-xl bg-white/[0.03] border border-white/10 flex items-center justify-between gap-3">
                        <div className="min-w-0">
                          <div className="text-sm font-bold text-white truncate">{m.role}</div>
                          <div className="text-xs text-slate-300">{m.name} · Nota {m.rating}</div>
                        </div>
                        <button
                          type="button"
                          disabled={maxed || ownedTeam.budget < costM}
                          onClick={() => onOwnerUpgradeStaff(idx)}
                          className="min-h-[44px] px-3.5 rounded-lg bg-white/12 hover:bg-white/20 disabled:opacity-35 text-xs font-bold text-white shrink-0 cursor-pointer"
                        >
                          {maxed ? 'MÁX' : `+3 (${costM}M)`}
                        </button>
                      </div>
                    );
                  })}
                </div>

                <div className="space-y-2.5">
                  <h4 className="text-xs text-slate-400 font-medium">Instalações</h4>
                  {FAC_LABELS.map((f) => {
                    const lvl = ownedTeam.facilities[f.key];
                    const costM = lvl * 12;
                    const maxed = lvl >= 5;
                    return (
                      <div key={f.key} className="p-4 rounded-xl bg-white/[0.03] border border-white/10 flex items-center justify-between gap-3">
                        <div>
                          <div className="text-sm font-bold text-white">{f.label}</div>
                          <div className="text-xs text-slate-300">Nível {lvl}/5</div>
                        </div>
                        <button
                          type="button"
                          disabled={maxed || ownedTeam.budget < costM}
                          onClick={() => onOwnerUpgradeFacility(f.key)}
                          className="min-h-[44px] px-3.5 rounded-lg bg-white/12 hover:bg-white/20 disabled:opacity-35 text-xs font-bold text-white shrink-0 cursor-pointer"
                        >
                          {maxed ? 'MÁX' : `Subir ($${costM}M)`}
                        </button>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {/* R&D ALLOCATION & UPGRADES (same scarcity!) */}
            {section === 'rd' && (
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
                <div className="p-4 rounded-xl bg-white/[0.03] border border-white/10 space-y-3">
                  <h4 className="text-xs text-slate-300 font-medium">
                    Alocação do Orçamento Anual de P&D (Total: 100%)
                  </h4>
                  {BRANCH_LABELS.map((b) => (
                    <div key={b.key} className="space-y-1">
                      <div className="flex justify-between text-xs">
                        <span className="text-white font-semibold">{b.label}</span>
                        <span className="font-mono-num text-emerald-400 font-bold">{rdAlloc[b.key]}%</span>
                      </div>
                      <input
                        type="range"
                        min={0}
                        max={60}
                        value={rdAlloc[b.key]}
                        onChange={(e) => handleAllocAdjust(b.key, Number(e.target.value))}
                        className="w-full accent-white cursor-pointer"
                      />
                    </div>
                  ))}
                  <p className="text-xs text-slate-400">
                    O ramo com maior foco recebe bônus técnico na virada de temporada se o investimento anual for mantido.
                  </p>
                </div>

                <div className="p-4 rounded-xl bg-white/[0.03] border border-white/10 space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <h4 className="text-xs text-slate-300 font-medium">
                      Upgrades Imediatos ({state.resourcePoints} RP)
                    </h4>
                    <button
                      type="button"
                      onClick={() => setRiskyRd((v) => !v)}
                      className={`min-h-[34px] px-2.5 rounded-md text-xs font-bold cursor-pointer ${
                        riskyRd ? 'bg-[var(--team-accent)] text-black' : 'bg-white/10 text-slate-200'
                      }`}
                    >
                      {riskyRd ? 'Arriscado (+3 · 60%)' : 'Seguro (+2 · 95%)'}
                    </button>
                  </div>
                  <div className="space-y-2">
                    {BRANCH_LABELS.map((b) => {
                      const { cost, effectiveVal } = getCarUpgradeCost(state, b.key, riskyRd);
                      const canBuy = effectiveVal < 99 && state.resourcePoints >= cost;
                      return (
                        <div key={b.key} className="p-3 rounded-lg bg-white/[0.04] flex items-center justify-between gap-2">
                          <div>
                            <div className="text-sm font-bold text-white">{b.label}</div>
                            <div className="text-xs text-slate-400 font-mono-num">Nível {effectiveVal}/99</div>
                          </div>
                          <button
                            type="button"
                            disabled={!canBuy}
                            onClick={() => onUpgradeCar(b.key, riskyRd, true)}
                            className="min-h-[42px] px-3 rounded-lg bg-white/12 hover:bg-white/25 disabled:opacity-35 text-xs font-bold text-white cursor-pointer"
                          >
                            {cost} RP
                          </button>
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
