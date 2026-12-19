import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowRightLeft,
  Check,
  Flame,
  GraduationCap,
  Handshake,
  History,
  MessageSquare,
  Scale,
  ShieldAlert,
  TrendingUp,
  UserCheck,
  X,
} from 'lucide-react';
import {
  computeContractBuyoutM,
  evaluateDriverForTeam,
  getAcademyLabel,
  getDriverRecentAvg,
  getPlayerTeam,
} from '../engine/careerEngine';
import {
  CareerState,
  MarketNegotiation,
  MarketTransferType,
  NegotiationMood,
  NegotiationTerms,
  Tier,
} from '../types/game';
import { TeamBadge } from './TeamBadge';

interface DriverMarketViewProps {
  state: CareerState;
  onStartRace: () => void;
  onOpenNegotiation: (targetTeamId: string) => void;
  onSubmitCounter: (negotiationId: string, terms: NegotiationTerms) => void;
  onDeclineNegotiation: (negotiationId: string) => void;
  onSignPreContract: (negotiationId: string) => void;
}

type MarketSubTab = 'negotiations' | 'explore' | 'history';

const TIER_ORDER: Tier[] = ['KART', 'F4', 'F3', 'F2', 'F1'];

const formatSalaryK = (k: number) =>
  k >= 1000 ? `US$ ${(k / 1000).toFixed(1).replace('.', ',')}M` : `US$ ${k.toLocaleString('pt-BR')}k`;

const MOOD_STYLES: Record<NegotiationMood, { label: string; cls: string }> = {
  frio: { label: 'Frio', cls: 'bg-red-500/15 text-red-300 border-red-500/35' },
  neutro: { label: 'Neutro', cls: 'bg-white/[0.08] text-slate-200 border-white/20' },
  animado: { label: 'Animado', cls: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/35' },
};

const NEG_STATUS_LABEL: Record<MarketNegotiation['status'], string> = {
  aberta: 'Em aberto',
  aceita: 'Termos aceitos',
  recusada_piloto: 'Recusada pelo piloto',
  recusada_equipe: 'Retirada pela equipe',
  encerrada: 'Encerrada',
  superada: 'Superada por rival',
};

const LOG_TYPE_META: Record<MarketTransferType, { label: string; cls: string }> = {
  free_agent: { label: 'Mercado', cls: 'bg-white/10 text-slate-200 border-white/15' },
  pre_contract: { label: 'Pré-contrato', cls: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30' },
  buyout: { label: 'Multa rescisória', cls: 'bg-amber-500/15 text-amber-300 border-amber-500/30' },
  midseason_swap: { label: 'Troca na temporada', cls: 'bg-sky-500/15 text-sky-300 border-sky-500/30' },
  sacking: { label: 'Demissão', cls: 'bg-red-500/15 text-red-300 border-red-500/30' },
  academy_promotion: { label: 'Academia', cls: 'bg-violet-500/15 text-violet-300 border-violet-500/30' },
  retirement: { label: 'Aposentadoria', cls: 'bg-slate-500/20 text-slate-300 border-slate-400/25' },
  bidding_war: { label: 'Disputa', cls: 'bg-orange-500/15 text-orange-300 border-orange-500/30' },
  player_signing: { label: 'Assinatura', cls: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30' },
};

const CRITERIA_LABELS: { key: keyof ReturnType<typeof evaluateDriverForTeam>; label: string; max: number }[] = [
  { key: 'recentForm', label: 'Forma recente', max: 20 },
  { key: 'potential', label: 'Potencial', max: 22 },
  { key: 'ageFit', label: 'Idade', max: 15 },
  { key: 'salaryValue', label: 'Custo/Salário', max: 18 },
  { key: 'reputation', label: 'Reputação', max: 18 },
  { key: 'results', label: 'Resultados', max: 22 },
  { key: 'competitivenessFit', label: 'Competitividade', max: 16 },
];

export const DriverMarketView: React.FC<DriverMarketViewProps> = ({
  state,
  onStartRace,
  onOpenNegotiation,
  onSubmitCounter,
  onDeclineNegotiation,
  onSignPreContract,
}) => {
  const [subTab, setSubTab] = useState<MarketSubTab>('negotiations');
  const [activeNegId, setActiveNegId] = useState<string | null>(null);
  const [inspectedTeamId, setInspectedTeamId] = useState<string | null>(null);
  const [counterTerms, setCounterTerms] = useState<NegotiationTerms>({
    salaryBoostPct: 10,
    years: 2,
    exitClause: true,
    role: 'Igualdade',
  });

  const playerTeam = getPlayerTeam(state);
  const dm = state.driverMarket ?? {
    negotiations: [],
    preContracts: [],
    transferLog: [],
    midSeasonWindowOpen: false,
    hotSeatDriverIds: [],
    retiringSoonDriverIds: [],
  };

  const progressPct = Math.round((state.round / Math.max(1, state.calendar.length)) * 100);
  const windowOpen = Boolean(dm.midSeasonWindowOpen || progressPct >= 35);

  const playerNegs = useMemo(
    () => dm.negotiations.filter((n) => n.isPlayerInvolved),
    [dm.negotiations]
  );
  const openPlayerNegsCount = playerNegs.filter((n) => n.status === 'aberta' || n.status === 'aceita').length;
  const aiNegs = useMemo(
    () => dm.negotiations.filter((n) => !n.isPlayerInvolved),
    [dm.negotiations]
  );
  const activePreContracts = useMemo(
    () => dm.preContracts.filter((p) => p.status === 'assinado'),
    [dm.preContracts]
  );
  const playerPreContract = activePreContracts.find((p) => p.isPlayer && p.effectiveYear === state.year + 1) ?? null;

  const currentTierIdx = TIER_ORDER.indexOf(state.tier);
  const nextTier = currentTierIdx < TIER_ORDER.length - 1 ? TIER_ORDER[currentTierIdx + 1] : null;
  const marketTeams = useMemo(() => {
    const allowed: Tier[] = nextTier ? [state.tier, nextTier] : [state.tier];
    return state.teams
      .filter((t) => allowed.includes(t.tier))
      .sort((a, b) => {
        if (a.tier !== b.tier) return TIER_ORDER.indexOf(b.tier) - TIER_ORDER.indexOf(a.tier);
        return b.carRating - a.carRating;
      });
  }, [nextTier, state.teams, state.tier]);

  const playerDriverRecord = useMemo(
    () => state.drivers.find((d) => d.id === state.player.id) ?? null,
    [state.drivers, state.player.id]
  );

  const inspectedTeam = useMemo(
    () => marketTeams.find((t) => t.id === inspectedTeamId) ?? marketTeams.find((t) => t.id !== playerTeam.id) ?? playerTeam,
    [inspectedTeamId, marketTeams, playerTeam]
  );

  const inspectedEvaluation = useMemo(() => {
    if (!inspectedTeam || !playerDriverRecord) return null;
    return evaluateDriverForTeam(state, playerDriverRecord, inspectedTeam);
  }, [inspectedTeam, playerDriverRecord, state]);

  const academyProspects = useMemo(() => {
    return state.drivers
      .filter((d) => !d.isPlayer && !d.retired && d.tier !== 'F1' && Boolean(d.academyTeamId))
      .sort((a, b) => (b.rating + b.potential * 0.4) - (a.rating + a.potential * 0.4))
      .slice(0, 8);
  }, [state.drivers]);

  const openCounterEditor = (neg: MarketNegotiation) => {
    setActiveNegId(neg.id);
    setCounterTerms({
      salaryBoostPct: 10,
      years: Math.max(1, Math.min(3, neg.years)) as 1 | 2 | 3,
      exitClause: neg.hasExitClause,
      role: neg.role,
    });
  };

  return (
    <div className="space-y-5">
      {/* Summary Header */}
      <div className="apex-hero-card p-5 sm:p-6 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider" style={{ color: playerTeam.primaryColor }}>
              <ArrowRightLeft className="w-4 h-4" />
              Mercado Dinâmico · {state.tier} {state.year}
            </div>
            <h2 className="font-display text-3xl font-extrabold text-white">
              Negociações, Pré-Contratos &amp; Bastidores
            </h2>
            <p className="text-xs sm:text-sm text-slate-300 max-w-2xl">
              {windowOpen
                ? 'A janela de pré-contratos está aberta. Você pode conduzir até 3 negociações simultâneas enquanto equipes disputam pilotos no paddock.'
                : `A janela de negociações diretas abre após 35% do calendário (atual: ${progressPct}%). Acompanhe o mercado da IA, assentos em risco e academias.`}
            </p>
          </div>

          <div className="grid grid-cols-3 gap-2 text-center min-w-[240px]">
            <div className="p-2.5 rounded-xl bg-white/[0.04] border border-white/10">
              <span className="text-[11px] text-slate-400 block">Mesas</span>
              <span className="font-mono-num text-lg font-extrabold text-white">{openPlayerNegsCount}/3</span>
            </div>
            <div className="p-2.5 rounded-xl bg-white/[0.04] border border-white/10">
              <span className="text-[11px] text-slate-400 block">Disputas IA</span>
              <span className="font-mono-num text-lg font-extrabold text-amber-300">
                {aiNegs.filter((n) => n.competingBids.length > 0 && n.status === 'aberta').length}
              </span>
            </div>
            <div className="p-2.5 rounded-xl bg-white/[0.04] border border-white/10">
              <span className="text-[11px] text-slate-400 block">Em Risco</span>
              <span className="font-mono-num text-lg font-extrabold text-red-300">{dm.hotSeatDriverIds.length}</span>
            </div>
          </div>
        </div>

        {playerPreContract && (
          <div className="p-3.5 rounded-xl bg-emerald-500/12 border border-emerald-500/35 flex flex-wrap items-center justify-between gap-2 text-xs sm:text-sm text-emerald-100">
            <div className="flex items-center gap-2">
              <UserCheck className="w-4 h-4 text-emerald-400 shrink-0" />
              <span>
                <strong>Pré-contrato assinado para {playerPreContract.effectiveYear}:</strong>{' '}
                {playerPreContract.toTeamName} · {formatSalaryK(playerPreContract.salary)}/ano · {playerPreContract.years} ano(s) ({playerPreContract.role}).
              </span>
            </div>
          </div>
        )}

        {/* Inner Sub-tabs */}
        <div className="flex flex-wrap gap-1.5 pt-1">
          {([
            ['negotiations', `Negociações (${dm.negotiations.length + activePreContracts.length})`, Handshake],
            ['explore', 'Equipes & Avaliação', Scale],
            ['history', `Histórico & Academias (${dm.transferLog.length})`, History],
          ] as const).map(([id, label, Icon]) => (
            <button
              key={id}
              type="button"
              onClick={() => setSubTab(id)}
              className={`min-h-[42px] px-3.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 border cursor-pointer ${
                subTab === id
                  ? 'bg-white text-black border-white'
                  : 'bg-white/[0.04] text-slate-200 border-white/10 hover:border-white/25'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              {label}
            </button>
          ))}
        </div>
      </div>

      {/* SUBTAB 1: NEGOTIATIONS & PRE-CONTRACTS */}
      {subTab === 'negotiations' && (
        <div className="space-y-5">
          {/* Player Simultaneous Negotiations */}
          <div className="apex-card p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-bold text-white">Suas Negociações Simultâneas</h3>
                <p className="text-xs text-slate-400">
                  Mantenha até 3 conversas abertas antes de fechar um pré-contrato para {state.year + 1}.
                </p>
              </div>
              {!playerPreContract && (
                <button
                  type="button"
                  onClick={() => setSubTab('explore')}
                  className="min-h-[40px] px-3.5 rounded-lg bg-white/10 hover:bg-white/20 text-xs font-semibold text-white cursor-pointer"
                >
                  Abordar equipe
                </button>
              )}
            </div>

            {playerNegs.length === 0 ? (
              <div className="py-8 px-4 rounded-xl bg-white/[0.02] border border-white/[0.07] text-center space-y-2.5">
                <Handshake className="w-7 h-7 text-slate-400 mx-auto" />
                <p className="text-sm text-slate-300">
                  {windowOpen
                    ? 'Você ainda não abriu negociações diretas nesta temporada.'
                    : 'A janela de pré-contratos abre a partir de 35% do calendário.'}
                </p>
                {windowOpen ? (
                  <button
                    type="button"
                    onClick={() => setSubTab('explore')}
                    className="min-h-[42px] px-4 rounded-lg text-xs font-semibold text-white cursor-pointer"
                    style={{ backgroundColor: playerTeam.primaryColor }}
                  >
                    Explorar equipes interessadas
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={onStartRace}
                    className="min-h-[42px] px-4 rounded-lg text-xs font-semibold text-white cursor-pointer"
                    style={{ backgroundColor: playerTeam.primaryColor }}
                  >
                    Correr fim de semana
                  </button>
                )}
              </div>
            ) : (
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-3.5">
                {playerNegs.map((neg) => {
                  const mood = MOOD_STYLES[neg.mood];
                  const isEditing = activeNegId === neg.id && neg.status === 'aberta';
                  const canSign = neg.status === 'aberta' || neg.status === 'aceita';
                  return (
                    <div key={neg.id} className="p-4 rounded-xl bg-white/[0.03] border border-white/10 space-y-3">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: neg.targetTeamColor }} />
                            <span className="font-bold text-white text-base truncate">{neg.targetTeamName}</span>
                            <span className="text-[11px] font-semibold px-2 py-0.5 rounded bg-white/10 text-slate-200">
                              {neg.tier} · {neg.targetYear}
                            </span>
                          </div>
                          <p className="text-xs text-slate-400 mt-0.5">
                            Rodada {neg.roundCount}/{neg.maxRounds} · {NEG_STATUS_LABEL[neg.status]}
                            {neg.buyoutM > 0 ? ` · Multa est.: US$ ${neg.buyoutM.toFixed(1)}M` : ''}
                          </p>
                        </div>
                        <span className={`text-[11px] font-bold px-2 py-0.5 rounded border shrink-0 ${mood.cls}`}>
                          {mood.label}
                        </span>
                      </div>

                      <div className="grid grid-cols-3 gap-2 text-xs">
                        <div className="p-2 rounded-lg bg-white/[0.03]">
                          <span className="text-slate-400 block">Salário</span>
                          <span className="font-mono-num font-bold text-emerald-400">{formatSalaryK(neg.salary)}</span>
                        </div>
                        <div className="p-2 rounded-lg bg-white/[0.03]">
                          <span className="text-slate-400 block">Duração</span>
                          <span className="font-semibold text-white">{neg.years} ano(s)</span>
                        </div>
                        <div className="p-2 rounded-lg bg-white/[0.03]">
                          <span className="text-slate-400 block">Papel</span>
                          <span className="font-semibold text-white truncate block">{neg.role}</span>
                        </div>
                      </div>

                      <p className="text-xs text-slate-300 leading-relaxed">{neg.lastReply}</p>

                      {neg.competingBids.length > 0 && (
                        <div className="p-2.5 rounded-lg bg-amber-500/10 border border-amber-500/30 text-xs text-amber-100 space-y-1">
                          <div className="font-semibold flex items-center gap-1.5">
                            <Flame className="w-3.5 h-3.5 text-amber-400" />
                            Disputa aberta ({neg.competingBids.length} proposta(s) rival)
                          </div>
                          {neg.competingBids.map((bid) => (
                            <div key={bid.id} className="text-[11px] text-amber-200/90 font-mono-num">
                              • {bid.teamName}: {formatSalaryK(bid.salary)}/ano · {bid.years}a · {bid.role}
                            </div>
                          ))}
                        </div>
                      )}

                      {neg.history.length > 0 && (
                        <div className="max-h-28 overflow-y-auto space-y-1 pr-1 border-t border-white/[0.07] pt-2">
                          {neg.history.slice(-3).map((h, i) => (
                            <div key={i} className="text-[11px] text-slate-400 leading-snug">
                              <span className="font-semibold text-slate-200">
                                {h.actor === 'piloto' ? 'Você' : h.actor === 'rival' ? 'Rival' : 'Equipe'}:
                              </span>{' '}
                              {h.text}
                            </div>
                          ))}
                        </div>
                      )}

                      {isEditing && (
                        <div className="p-3 rounded-lg bg-white/[0.04] border border-white/10 space-y-3">
                          <div className="grid grid-cols-4 gap-1.5">
                            {([0, 10, 25, 50] as const).map((pct) => (
                              <button
                                key={pct}
                                type="button"
                                onClick={() => setCounterTerms((t) => ({ ...t, salaryBoostPct: pct }))}
                                className={`min-h-[36px] rounded text-xs font-mono-num font-bold cursor-pointer ${
                                  counterTerms.salaryBoostPct === pct ? 'bg-white text-black' : 'bg-white/10 text-slate-200'
                                }`}
                              >
                                {pct === 0 ? 'Manter' : `+${pct}%`}
                              </button>
                            ))}
                          </div>
                          <div className="grid grid-cols-3 gap-1.5">
                            {([1, 2, 3] as const).map((yr) => (
                              <button
                                key={yr}
                                type="button"
                                onClick={() => setCounterTerms((t) => ({ ...t, years: yr }))}
                                className={`min-h-[36px] rounded text-xs font-bold cursor-pointer ${
                                  counterTerms.years === yr ? 'bg-white text-black' : 'bg-white/10 text-slate-200'
                                }`}
                              >
                                {yr} ano(s)
                              </button>
                            ))}
                          </div>
                          <div className="grid grid-cols-3 gap-1.5">
                            {(['Segundo Piloto', 'Igualdade', 'Primeiro Piloto'] as const).map((role) => (
                              <button
                                key={role}
                                type="button"
                                onClick={() => setCounterTerms((t) => ({ ...t, role }))}
                                className={`min-h-[36px] px-1 rounded text-[11px] font-bold cursor-pointer ${
                                  counterTerms.role === role ? 'bg-white text-black' : 'bg-white/10 text-slate-200'
                                }`}
                              >
                                {role === 'Primeiro Piloto' ? '1º Piloto' : role === 'Segundo Piloto' ? '2º Piloto' : 'Igual'}
                              </button>
                            ))}
                          </div>
                          <div className="flex gap-2">
                            <button
                              type="button"
                              onClick={() => {
                                onSubmitCounter(neg.id, counterTerms);
                                setActiveNegId(null);
                              }}
                              className="flex-1 min-h-[40px] rounded-lg bg-white text-black text-xs font-bold cursor-pointer"
                            >
                              Enviar Contraproposta
                            </button>
                            <button
                              type="button"
                              onClick={() => setActiveNegId(null)}
                              className="min-h-[40px] px-3 rounded-lg bg-white/10 text-slate-200 text-xs font-semibold cursor-pointer"
                            >
                              Cancelar
                            </button>
                          </div>
                        </div>
                      )}

                      {canSign && !isEditing && (
                        <div className="flex flex-wrap gap-2 pt-2 border-t border-white/[0.08]">
                          <button
                            type="button"
                            onClick={() => onSignPreContract(neg.id)}
                            className="flex-1 min-h-[42px] px-3 rounded-lg text-xs font-bold text-white flex items-center justify-center gap-1.5 cursor-pointer"
                            style={{ backgroundColor: neg.targetTeamColor }}
                          >
                            <Check className="w-3.5 h-3.5" />
                            Assinar Pré-Contrato
                          </button>
                          {neg.status === 'aberta' && neg.roundCount < neg.maxRounds && (
                            <button
                              type="button"
                              onClick={() => openCounterEditor(neg)}
                              className="min-h-[42px] px-3 rounded-lg bg-white/12 hover:bg-white/20 text-xs font-semibold text-white cursor-pointer"
                            >
                              Negociar
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => onDeclineNegotiation(neg.id)}
                            className="min-h-[42px] px-3 rounded-lg bg-white/5 hover:bg-red-500/20 text-xs font-semibold text-slate-300 hover:text-red-200 cursor-pointer"
                            aria-label="Encerrar negociação"
                          >
                            <X className="w-4 h-4" />
                          </button>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Active Signed Pre-Contracts */}
          {activePreContracts.length > 0 && (
            <div className="apex-card p-5 space-y-3">
              <h3 className="text-sm font-bold text-white">Pré-Contratos Confirmados ({activePreContracts.length})</h3>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {activePreContracts.map((pc) => (
                  <div key={pc.id} className="p-3.5 rounded-xl bg-white/[0.03] border border-white/10 space-y-1.5">
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="font-bold text-white">
                        {pc.driverName} → <span style={{ color: pc.toTeamColor }}>{pc.toTeamName}</span>
                      </span>
                      <span className="font-mono-num text-emerald-300">{pc.effectiveYear}</span>
                    </div>
                    <div className="text-xs text-slate-400 font-mono-num">
                      {formatSalaryK(pc.salary)}/ano · {pc.years} ano(s) · {pc.role}
                      {pc.buyoutM > 0 ? ` · Multa US$ ${pc.buyoutM.toFixed(1)}M` : ''}
                    </div>
                    <p className="text-xs text-slate-300">{pc.motivation}</p>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Ongoing AI Negotiations & Bidding Wars */}
          <div className="apex-card p-5 space-y-3">
            <h3 className="text-sm font-bold text-white flex items-center gap-2">
              <MessageSquare className="w-4 h-4 text-slate-400" />
              Negociações da IA no Paddock ({aiNegs.length})
            </h3>
            {aiNegs.length === 0 ? (
              <p className="text-xs text-slate-400">
                Nenhuma negociação paralela aberta entre equipes de IA neste momento. Avance na temporada para novas movimentações.
              </p>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {aiNegs.map((neg) => (
                  <div key={neg.id} className="p-3.5 rounded-xl bg-white/[0.03] border border-white/10 space-y-2">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="text-sm font-bold text-white truncate">
                          {neg.driverName} ({neg.driverRating})
                        </div>
                        <div className="text-xs text-slate-400">
                          {neg.currentTeamName} → <span className="text-white font-semibold">{neg.targetTeamName}</span> · {neg.tier}
                        </div>
                      </div>
                      <span className={`text-[11px] font-bold px-2 py-0.5 rounded border shrink-0 ${MOOD_STYLES[neg.mood].cls}`}>
                        {NEG_STATUS_LABEL[neg.status]}
                      </span>
                    </div>
                    <p className="text-xs text-slate-300">{neg.motivation}</p>
                    {neg.competingBids.length > 0 && (
                      <div className="text-[11px] text-amber-300 font-semibold flex items-center gap-1">
                        <Flame className="w-3.5 h-3.5" />
                        Disputa com {neg.competingBids.map((b) => b.teamName).join(', ')}
                      </div>
                    )}
                    <div className="text-[11px] text-slate-400 italic">{neg.lastReply}</div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* SUBTAB 2: EXPLORE TEAMS & 7-CRITERIA EVALUATION */}
      {subTab === 'explore' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <div className="lg:col-span-8 space-y-3">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {marketTeams.map((t) => {
                const isPlayerTeam = t.id === playerTeam.id;
                const isSelected = inspectedTeam?.id === t.id;
                const existingNeg = playerNegs.some((n) => n.targetTeamId === t.id && (n.status === 'aberta' || n.status === 'aceita'));
                const canApproach = !isPlayerTeam && !playerPreContract && windowOpen && !existingNeg && openPlayerNegsCount < 3;
                const seats = t.drivers
                  .map((id) => state.drivers.find((d) => d.id === id))
                  .filter(Boolean);

                return (
                  <div
                    key={t.id}
                    onClick={() => setInspectedTeamId(t.id)}
                    className={`p-4 rounded-xl border transition-all cursor-pointer space-y-3 ${
                      isSelected ? 'bg-white/[0.08] border-white/40' : 'bg-white/[0.03] border-white/10 hover:border-white/25'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <TeamBadge team={t} size="md" />
                        <div className="min-w-0">
                          <div className="text-sm font-bold text-white truncate">{t.name}</div>
                          <div className="text-xs text-slate-400 font-mono-num">
                            {t.tier} · Carro {t.carRating} · Caixa US$ {t.budget.toFixed(0)}M
                          </div>
                        </div>
                      </div>
                      {isPlayerTeam && (
                        <span className="text-[11px] font-semibold px-2 py-0.5 rounded bg-white/10 text-white shrink-0">
                          Atual
                        </span>
                      )}
                    </div>

                    <div className="space-y-1.5">
                      {seats.map((drv) => {
                        if (!drv) return null;
                        const isHotSeat = dm.hotSeatDriverIds.includes(drv.id);
                        const isRetiring = dm.retiringSoonDriverIds.includes(drv.id);
                        const avgFinish = getDriverRecentAvg(drv);
                        const buyout = computeContractBuyoutM(drv, true);
                        const academy = getAcademyLabel(drv.academyTeamId);
                        return (
                          <div key={drv.id} className="p-2 rounded-lg bg-white/[0.03] flex items-center justify-between gap-2 text-xs">
                            <div className="min-w-0">
                              <div className="font-semibold text-white truncate flex items-center gap-1.5">
                                <span>{drv.flag} {drv.surname}</span>
                                <span className="font-mono-num text-slate-400">{drv.rating}</span>
                                {isHotSeat && <ShieldAlert className="w-3.5 h-3.5 text-red-400 shrink-0" aria-label="Assento em risco" />}
                                {isRetiring && <AlertTriangle className="w-3.5 h-3.5 text-amber-400 shrink-0" aria-label="Possível aposentadoria" />}
                              </div>
                              <div className="text-[11px] text-slate-400 font-mono-num">
                                {drv.contractYears}a restante(s)
                                {avgFinish !== null ? ` · Méd. P${avgFinish.toFixed(1)}` : ''}
                                {academy ? ` · ${academy.split(' ')[0]}` : ''}
                              </div>
                            </div>
                            <span className="text-[11px] font-mono-num text-slate-300 shrink-0">
                              {drv.contractYears > 1 ? `Multa $${buyout.toFixed(1)}M` : 'Livre'}
                            </span>
                          </div>
                        );
                      })}
                    </div>

                    {!isPlayerTeam && (
                      <button
                        type="button"
                        disabled={!canApproach}
                        onClick={(e) => {
                          e.stopPropagation();
                          onOpenNegotiation(t.id);
                          setSubTab('negotiations');
                        }}
                        className="w-full min-h-[40px] rounded-lg bg-white/10 hover:bg-white/20 disabled:opacity-35 text-xs font-semibold text-white cursor-pointer"
                      >
                        {existingNeg
                          ? 'Negociação aberta'
                          : playerPreContract
                            ? 'Pré-contrato já assinado'
                            : !windowOpen
                              ? 'Janela fecha até 35%'
                              : openPlayerNegsCount >= 3
                                ? 'Limite de 3 negociações'
                                : 'Abrir Negociação'}
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          </div>

          {/* 7-Criteria Evaluation Panel */}
          <div className="lg:col-span-4">
            <div className="apex-card p-5 space-y-4 lg:sticky lg:top-6">
              <div>
                <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                  Avaliação da Equipe (7 Critérios)
                </span>
                <h3 className="font-display text-2xl font-bold text-white mt-0.5">
                  {inspectedTeam?.shortName ?? 'Equipe'} → Você
                </h3>
              </div>

              {inspectedEvaluation ? (
                <>
                  <div className="flex items-end justify-between p-3 rounded-xl bg-white/[0.04] border border-white/10">
                    <span className="text-xs text-slate-300">Índice de Compatibilidade</span>
                    <span className="font-display text-3xl font-extrabold text-white">
                      {Math.round(inspectedEvaluation.totalScore)}
                    </span>
                  </div>

                  <div className="space-y-2.5">
                    {CRITERIA_LABELS.map(({ key, label, max }) => {
                      const val = Number(inspectedEvaluation[key] ?? 0);
                      const pct = Math.max(4, Math.min(100, Math.round((Math.max(0, val) / max) * 100)));
                      return (
                        <div key={key} className="space-y-1">
                          <div className="flex justify-between text-xs">
                            <span className="text-slate-300">{label}</span>
                            <span className={`font-mono-num font-bold ${val < 0 ? 'text-red-300' : 'text-white'}`}>
                              {val > 0 ? `+${Math.round(val)}` : Math.round(val)}/{max}
                            </span>
                          </div>
                          <div className="h-1.5 rounded-full bg-white/10 overflow-hidden">
                            <div
                              className="h-full rounded-full transition-all"
                              style={{
                                width: `${val < 0 ? 6 : pct}%`,
                                backgroundColor: val < 0 ? '#ef4444' : inspectedTeam?.primaryColor ?? playerTeam.primaryColor,
                              }}
                            />
                          </div>
                        </div>
                      );
                    })}
                    {inspectedEvaluation.academyBonus > 0 && (
                      <div className="flex items-center justify-between text-xs pt-1 text-violet-300">
                        <span>Bônus de Academia</span>
                        <span className="font-mono-num font-bold">+{Math.round(inspectedEvaluation.academyBonus)}</span>
                      </div>
                    )}
                  </div>

                  <p className="text-xs text-slate-300 leading-relaxed border-t border-white/[0.08] pt-3">
                    {inspectedEvaluation.summary}
                  </p>
                </>
              ) : (
                <p className="text-xs text-slate-400">Selecione uma equipe ao lado para inspecionar como ela avalia seu perfil.</p>
              )}
            </div>
          </div>
        </div>
      )}

      {/* SUBTAB 3: HISTORY & ACADEMIES */}
      {subTab === 'history' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <div className="lg:col-span-8 apex-card p-5 space-y-3">
            <h3 className="text-sm font-bold text-white flex items-center gap-2">
              <TrendingUp className="w-4 h-4 text-slate-400" />
              Movimentações &amp; Motivações ({dm.transferLog.length})
            </h3>
            {dm.transferLog.length === 0 ? (
              <p className="text-xs text-slate-400 py-6 text-center">
                Nenhuma transferência, demissão ou aposentadoria registrada ainda nesta carreira.
              </p>
            ) : (
              <div className="divide-y divide-white/[0.08] max-h-[540px] overflow-y-auto pr-1">
                {dm.transferLog.map((log) => {
                  const meta = LOG_TYPE_META[log.type] ?? LOG_TYPE_META.free_agent;
                  return (
                    <div key={log.id} className="py-3.5 first:pt-0 last:pb-0 space-y-1.5">
                      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                        <span className={`font-bold px-2 py-0.5 rounded border ${meta.cls}`}>{meta.label}</span>
                        <span className="font-mono-num text-slate-400">
                          {log.year} · {log.round > 0 ? `Etapa ${log.round}` : 'Pré-Temporada'} · {log.tier}
                        </span>
                      </div>
                      <div className="text-sm font-bold text-white">{log.headline}</div>
                      <p className="text-xs text-slate-300 leading-relaxed">{log.motivation}</p>
                      {(log.salary || log.buyoutM || log.severanceM) && (
                        <div className="text-[11px] font-mono-num text-slate-400 flex flex-wrap gap-3">
                          {log.salary ? <span>Salário: {formatSalaryK(log.salary)}/ano</span> : null}
                          {log.buyoutM ? <span>Multa: US$ {log.buyoutM.toFixed(1)}M</span> : null}
                          {log.severanceM ? <span>Rescisão: US$ {log.severanceM.toFixed(1)}M</span> : null}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          <div className="lg:col-span-4 apex-card p-5 space-y-3">
            <h3 className="text-sm font-bold text-white flex items-center gap-2">
              <GraduationCap className="w-4 h-4 text-violet-400" />
              Jovens de Academias
            </h3>
            {academyProspects.length === 0 ? (
              <p className="text-xs text-slate-400">Nenhum prospecto vinculado a academias da F1 no momento.</p>
            ) : (
              <div className="space-y-2.5">
                {academyProspects.map((drv) => {
                  const acad = getAcademyLabel(drv.academyTeamId);
                  return (
                    <div key={drv.id} className="p-3 rounded-xl bg-white/[0.03] border border-white/10 space-y-1">
                      <div className="flex items-center justify-between gap-2 text-xs">
                        <span className="font-bold text-white truncate">
                          {drv.flag} {drv.name}
                        </span>
                        <span className="font-mono-num text-violet-300 shrink-0">
                          {drv.rating} / POT {drv.potential}
                        </span>
                      </div>
                      <div className="text-[11px] text-slate-400">
                        {drv.tier} · {drv.age}a · {acad ?? 'Academia F1'}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
