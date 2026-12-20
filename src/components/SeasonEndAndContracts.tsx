import React, { useMemo, useState } from 'react';
import {
  ArrowLeft,
  Award,
  Briefcase,
  Check,
  Crown,
  Download,
  EyeOff,
  Handshake,
  MessageSquare,
  X,
} from 'lucide-react';
import { generateSponsorOffers } from '../data/livingWorld';
import {
  computeLegacySummary,
  evaluateContractCounter,
  generateContractOffers,
  getDriverStandings,
  getPlayerTeam,
} from '../engine/careerEngine';
import {
  ActiveSponsorContract,
  CareerState,
  ContractOffer,
  NegotiationMood,
  NegotiationState,
  NegotiationTerms,
} from '../types/game';

interface SeasonEndAndContractsProps {
  state: CareerState;
  onAcceptOffer: (offer: ContractOffer, selectedSponsor?: ActiveSponsorContract | null) => void;
  onRetire: () => void;
  onStartNewCareer: () => void;
}

const formatSalaryK = (k: number) =>
  k >= 1000 ? `US$ ${(k / 1000).toFixed(1).replace('.', ',')}M` : `US$ ${k.toLocaleString('pt-BR')}k`;

const MOOD_META: Record<NegotiationMood, { label: string; cls: string }> = {
  frio: { label: 'Frio', cls: 'bg-red-500/15 text-red-300 border-red-500/35' },
  neutro: { label: 'Neutro', cls: 'bg-white/[0.08] text-white border-white/20' },
  animado: { label: 'Animado', cls: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/35' },
};

export const SeasonEndAndContracts: React.FC<SeasonEndAndContractsProps> = ({
  state,
  onAcceptOffer,
  onRetire,
  onStartNewCareer,
}) => {
  const [step, setStep] = useState<'AWARDS' | 'CONTRACTS'>('AWARDS');
  const [selectedOfferId, setSelectedOfferId] = useState<string | null>(null);
  const [selectedSponsorId, setSelectedSponsorId] = useState<string | null>(
    state.personalSponsor?.sponsor.id ?? null
  );
  const [removedOfferIds, setRemovedOfferIds] = useState<string[]>([]);
  const [negotiationOffers, setNegotiationOffers] = useState<Record<string, ContractOffer>>({});
  const [negMap, setNegMap] = useState<Record<string, NegotiationState>>({});
  const [openOfferId, setOpenOfferId] = useState<string | null>(null);
  const activeNeg = openOfferId ? negMap[openOfferId] ?? null : null;
  const [negNotice, setNegNotice] = useState<string | null>(null);
  const [terms, setTerms] = useState<NegotiationTerms>({
    salaryBoostPct: 10,
    years: 2,
    exitClause: true,
    role: 'Igualdade',
  });

  const team = getPlayerTeam(state);
  const standings = getDriverStandings(state);
  const playerRank = standings.findIndex((s) => s.driver.id === state.player.id) + 1;
  const playerPts = state.driverPoints[state.player.id] ?? 0;

  const wins = state.seasonResults.filter((r) => r.finishPos === 1).length;
  const podiums = state.seasonResults.filter((r) => r.finishPos <= 3).length;
  const poles = state.seasonResults.filter((r) => r.pole).length;

  const rawOffers = useMemo(() => generateContractOffers(state), [state]);
  const legacy = useMemo(() => computeLegacySummary(state), [state]);

  const fallbackOffer: ContractOffer = useMemo(() => {
    const worstTeam = [...state.teams]
      .filter((t) => t.tier === state.tier)
      .sort((a, b) => a.carRating - b.carRating)[0] ?? team;
    const minSalary = Math.max(5, Math.round((rawOffers[0]?.salary ?? state.player.salary) * 0.55));
    return {
      id: `offer_emergency_${worstTeam.id}_${state.year}`,
      teamId: worstTeam.id,
      tier: worstTeam.tier,
      teamName: worstTeam.name,
      teamColor: worstTeam.primaryColor,
      carRating: worstTeam.carRating,
      salary: minSalary,
      years: 1,
      role: 'Segundo Piloto',
      winBonus: Math.round(minSalary * 0.02),
      targetPosition: 14,
      exitClause: 'Saída livre após 1 temporada',
      hasExitClause: true,
      managerNote: 'Última vaga de emergência no grid após encerramento das negociações anteriores.',
    };
  }, [rawOffers, state.player.salary, state.teams, state.tier, state.year, team]);

  const visibleOffers = useMemo(() => {
    const active = rawOffers
      .filter((o) => !removedOfferIds.includes(o.id))
      .map((o) => negotiationOffers[o.id] ?? o);
    return active.length > 0 ? active : [fallbackOffer];
  }, [fallbackOffer, negotiationOffers, rawOffers, removedOfferIds]);

  const selectedOffer = visibleOffers.find((o) => o.id === selectedOfferId) ?? null;
  const sponsorTier = selectedOffer?.tier ?? state.tier;
  const popularity = state.player.stats.popularidade ?? 30;
  const canPickSponsor =
    popularity >= 50 && (sponsorTier === 'F3' || sponsorTier === 'F2' || sponsorTier === 'F1');
  const sponsorOffers = useMemo(
    () => (canPickSponsor ? generateSponsorOffers(sponsorTier, popularity) : []),
    [canPickSponsor, sponsorTier, popularity]
  );
  const nextAge = state.player.age + 1;
  const forceRetire = nextAge >= 45;

  const isContractLocked =
    rawOffers.length === 1 && rawOffers[0].id.endsWith('_cont') && state.player.contractYearsLeft > 1;

  const openNegotiation = (offer: ContractOffer) => {
    const existing = negMap[offer.id];
    if (existing) {
      setTerms({
        salaryBoostPct: 10,
        years: Math.max(1, Math.min(3, existing.currentOffer.years)) as 1 | 2 | 3,
        exitClause: Boolean(existing.currentOffer.hasExitClause ?? existing.currentOffer.targetPosition <= 5),
        role: existing.currentOffer.role,
      });
      setOpenOfferId(offer.id);
      setNegNotice(null);
      return;
    }
    const base = rawOffers.find((o) => o.id === offer.id) ?? offer;
    const initMood: NegotiationMood =
      playerRank <= 3 ? 'animado' : offer.carRating >= 88 ? 'frio' : 'neutro';
    setTerms({
      salaryBoostPct: 10,
      years: Math.max(1, Math.min(3, offer.years)) as 1 | 2 | 3,
      exitClause: Boolean(offer.hasExitClause ?? offer.targetPosition <= 5),
      role: offer.role,
    });
    const fresh: NegotiationState = {
      offerId: offer.id,
      round: 0,
      maxRounds: 3,
      status: 'open',
      mood: initMood,
      baseOffer: base,
      currentOffer: offer,
      history: [],
    };
    setNegMap((prev) => ({ ...prev, [offer.id]: fresh }));
    setOpenOfferId(offer.id);
    setNegNotice(null);
  };

  const handleSendCounter = () => {
    if (!activeNeg || activeNeg.status !== 'open') return;
    const nextRound = activeNeg.round + 1;
    const evalRes = evaluateContractCounter({
      state,
      baseOffer: activeNeg.baseOffer,
      prevOffer: activeNeg.currentOffer,
      terms,
      round: nextRound,
    });

    const summary = `Salário +${terms.salaryBoostPct}% · ${terms.years} ano(s) · ${terms.role} · Cláusula: ${terms.exitClause ? 'Sim' : 'Não'}`;
    const nextEntry = {
      round: nextRound,
      playerSummary: summary,
      teamReply: evalRes.reply,
      mood: evalRes.mood,
    };

    if (evalRes.outcome === 'accepted') {
      const updatedNeg: NegotiationState = {
        ...activeNeg,
        round: nextRound,
        status: 'accepted',
        mood: 'animado',
        currentOffer: evalRes.updatedOffer,
        history: [...activeNeg.history, nextEntry],
      };
      setNegotiationOffers((prev) => ({ ...prev, [activeNeg.offerId]: evalRes.updatedOffer }));
      setSelectedOfferId(activeNeg.offerId);
      setNegMap((prev) => ({ ...prev, [activeNeg.offerId]: updatedNeg }));
    } else if (evalRes.outcome === 'rejected') {
      const updatedNeg: NegotiationState = {
        ...activeNeg,
        round: nextRound,
        status: 'rejected',
        mood: 'frio',
        history: [...activeNeg.history, nextEntry],
      };
      setRemovedOfferIds((prev) =>
        prev.includes(activeNeg.offerId) ? prev : [...prev, activeNeg.offerId]
      );
      if (selectedOfferId === activeNeg.offerId) setSelectedOfferId(null);
      setNegMap((prev) => ({ ...prev, [activeNeg.offerId]: updatedNeg }));
      setNegNotice(`${activeNeg.baseOffer.teamName} retirou a proposta da mesa e voltou a sondar outros pilotos.`);
    } else {
      const updatedNeg: NegotiationState = {
        ...activeNeg,
        round: nextRound,
        status: 'open',
        mood: evalRes.mood,
        currentOffer: evalRes.updatedOffer,
        history: [...activeNeg.history, nextEntry],
      };
      setNegotiationOffers((prev) => ({ ...prev, [activeNeg.offerId]: evalRes.updatedOffer }));
      setNegMap((prev) => ({ ...prev, [activeNeg.offerId]: updatedNeg }));
    }
  };

  const handleDeclineOffer = (offerId: string, teamName: string) => {
    setRemovedOfferIds((prev) => (prev.includes(offerId) ? prev : [...prev, offerId]));
    if (selectedOfferId === offerId) setSelectedOfferId(null);
    setNegNotice(`Você recusou a proposta da ${teamName}.`);
  };

  const finalizeSign = (offer: ContractOffer) => {
    const pickedSp = sponsorOffers.find((s) => s.id === selectedSponsorId);
    const sponsorContract: ActiveSponsorContract | null = pickedSp
      ? { sponsor: pickedSp, signedYear: state.year + 1, annualPayK: pickedSp.basePayK }
      : null;
    onAcceptOffer(offer, canPickSponsor ? sponsorContract : undefined);
  };

  const handleDownloadCareerCard = () => {
    const canvas = document.createElement('canvas');
    canvas.width = 960;
    canvas.height = 540;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const grad = ctx.createLinearGradient(0, 0, 960, 540);
    grad.addColorStop(0, '#090A0F');
    grad.addColorStop(1, '#181B25');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 960, 540);

    ctx.fillStyle = team.primaryColor;
    ctx.fillRect(0, 0, 18, 540);

    ctx.fillStyle = '#94A3B8';
    ctx.font = 'bold 18px sans-serif';
    ctx.fillText('F1 APEX · CARTÃO DE LEGADO DA CARREIRA', 56, 68);

    ctx.fillStyle = '#FFFFFF';
    ctx.font = 'bold 52px sans-serif';
    ctx.fillText(`${state.player.flag} ${state.player.name} #${state.player.number}`, 56, 134);

    ctx.fillStyle = team.primaryColor;
    ctx.font = 'bold 26px sans-serif';
    ctx.fillText(`${legacy.hallOfFameTier} · ${legacy.legacyScore} pts de legado`, 56, 182);

    const boxes = [
      ['TÍTULOS F1', String(legacy.f1Titles)],
      ['VITÓRIAS', String(legacy.totalWins)],
      ['PÓDIOS', String(legacy.totalPodiums)],
      ['POLES', String(legacy.totalPoles)],
    ];
    boxes.forEach(([lbl, val], i) => {
      const bx = 56 + i * 215;
      ctx.fillStyle = 'rgba(255,255,255,0.06)';
      ctx.fillRect(bx, 230, 195, 120);
      ctx.fillStyle = '#94A3B8';
      ctx.font = 'bold 14px sans-serif';
      ctx.fillText(lbl, bx + 20, 266);
      ctx.fillStyle = '#FFFFFF';
      ctx.font = 'bold 46px sans-serif';
      ctx.fillText(val, bx + 20, 324);
    });

    ctx.fillStyle = '#CBD5E1';
    ctx.font = '18px sans-serif';
    ctx.fillText(legacy.endingTitle, 56, 420);
    ctx.fillStyle = '#64748B';
    ctx.font = '15px sans-serif';
    ctx.fillText(
      `Temporadas disputadas: ${state.careerHistory.length} · Conquistas: ${state.unlockedAchievements.length}`,
      56,
      456
    );

    const url = canvas.toDataURL('image/png');
    const a = document.createElement('a');
    a.href = url;
    a.download = `f1_apex_legado_${state.player.surname.toLowerCase()}.png`;
    a.click();
  };

  if (state.phase === 'RETIRED') {
    return (
      <div className="max-w-5xl mx-auto px-4 py-6 sm:py-8">
        <div className="apex-slide-up apex-hero-card p-5 sm:p-8">
          <div className="flex flex-wrap items-center justify-between gap-4 mb-6">
            <div>
              <span className="text-xs font-medium" style={{ color: team.primaryColor }}>
                Hall da Fama & Legado
              </span>
              <h2 className="font-display text-3xl sm:text-5xl font-extrabold text-white mt-1">
                {legacy.endingTitle}
              </h2>
              <p className="text-sm text-slate-300 mt-1">
                {state.player.name} encerra sua carreira aos {state.player.age} anos · Classificação: {legacy.hallOfFameTier}
              </p>
            </div>
            <div className="sm:text-right">
              <span className="text-xs text-slate-400 block">Pontuação de Legado</span>
              <span className="font-display text-4xl sm:text-5xl font-extrabold" style={{ color: team.primaryColor }}>
                {legacy.legacyScore}
              </span>
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 sm:gap-4 mb-6">
            {[
              ['Títulos na F1', legacy.f1Titles],
              ['Títulos de Base', legacy.juniorTitles],
              ['Vitórias Totais', legacy.totalWins],
              ['Pódios / Poles', `${legacy.totalPodiums} / ${legacy.totalPoles}`],
            ].map(([label, val]) => (
              <div key={String(label)} className="p-4 rounded-xl bg-white/[0.04] border border-white/10">
                <span className="text-xs text-slate-400 block">{label}</span>
                <span className="font-display text-3xl font-extrabold text-white mt-1 block">{val}</span>
              </div>
            ))}
          </div>

          {(state.ironman || legacy.simulatedRaces > 0) && (
            <div className="mb-6 px-4 py-2.5 rounded-lg bg-white/[0.04] border border-white/10 text-sm text-slate-200 flex items-center justify-between">
              <span>{state.ironman ? 'Legado Ironman' : 'Registro de Carreira'}</span>
              <span className="font-mono-num font-bold text-white">
                Corridas simuladas: {legacy.simulatedRaces}
              </span>
            </div>
          )}

          <div className="p-4 sm:p-5 rounded-xl bg-white/[0.03] border border-white/10 mb-6">
            <h4 className="text-sm font-semibold text-white mb-1">Final Alternativo ("E se...")</h4>
            <p className="text-sm text-slate-300 leading-relaxed">{legacy.whatIfText}</p>
          </div>

          <h4 className="text-xs text-slate-400 font-medium mb-2">Linha do Tempo</h4>
          <div className="rounded-xl bg-white/[0.02] border border-white/10 divide-y divide-white/[0.08] max-h-64 overflow-y-auto mb-6">
            {state.careerHistory.map((h) => (
              <div key={h.year} className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 text-xs sm:text-sm">
                <div className="flex items-center gap-3 min-w-0">
                  <span className="font-mono-num font-bold text-slate-300">{h.year}</span>
                  <span className="font-semibold text-white">{h.tier}</span>
                  <span style={{ color: h.teamColor }} className="font-semibold truncate">{h.teamName}</span>
                </div>
                <div className="font-mono-num text-slate-200 text-xs sm:text-sm">
                  {h.position}º ({h.points} pts) · {h.wins}V {h.champion ? 'CAMPEÃO' : ''}
                </div>
              </div>
            ))}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-4 border-t border-white/10">
            <button
              type="button"
              onClick={handleDownloadCareerCard}
              className="min-h-[48px] px-6 py-3 rounded-lg bg-white/10 hover:bg-white/15 active:scale-[0.97] active:opacity-90 text-white text-sm font-semibold flex items-center gap-2 transition-all cursor-pointer"
            >
              <Download className="w-4 h-4" />
              Baixar Cartão de Carreira (.png)
            </button>

            <button
              type="button"
              onClick={onStartNewCareer}
              className="min-h-[48px] px-7 py-3 rounded-lg bg-[#E10600] hover:bg-[#ff1c14] active:scale-[0.97] active:opacity-90 text-white text-sm font-semibold transition-all cursor-pointer"
            >
              Começar Nova Carreira
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-5xl mx-auto px-4 py-6">
      {step === 'AWARDS' && (
        <div className="apex-slide-up apex-hero-card p-5 sm:p-8">
          <div className="flex items-center gap-3 mb-2">
            <Award className="w-6 h-6" style={{ color: team.primaryColor }} />
            <span className="text-xs font-medium" style={{ color: team.primaryColor }}>
              Gala de Encerramento · {state.tier} {state.year}
            </span>
          </div>

          <h2 className="font-display text-3xl sm:text-4xl font-extrabold text-white mb-2">
            {playerRank === 1
              ? `CAMPEÃO DA ${state.tier}!`
              : `Fim da Temporada ${state.year} — ${playerRank}º Lugar`}
          </h2>
          <p className="text-sm text-slate-300 mb-6">
            Com a {team.name}, você somou {playerPts} pontos, {wins} vitória(s), {podiums} pódio(s) e {poles} pole(s).
          </p>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 sm:gap-4 mb-6">
            <div className="p-4 rounded-xl bg-white/[0.04] border border-white/10">
              <span className="text-xs text-slate-400">Campeão de Pilotos</span>
              <div className="text-lg font-bold text-white mt-1 flex items-center gap-2">
                <Crown className="w-5 h-5" style={{ color: team.primaryColor }} />
                {standings[0]?.driver.name}
              </div>
            </div>
            <div className="p-4 rounded-xl bg-white/[0.04] border border-white/10">
              <span className="text-xs text-slate-400">Sua Posição Final</span>
              <div className="font-display text-3xl font-extrabold mt-1" style={{ color: team.primaryColor }}>
                {playerRank}º Lugar ({playerPts} pts)
              </div>
            </div>
            <div className="p-4 rounded-xl bg-white/[0.04] border border-white/10">
              <span className="text-xs text-slate-400">Idade & Próximo Passo</span>
              <div className="text-lg font-bold text-white mt-1">
                {state.player.age + 1} anos na próxima época
              </div>
            </div>
          </div>

          <div className="mb-6 px-4 py-3 rounded-xl bg-white/[0.03] border border-white/10 flex flex-wrap items-center justify-between gap-2 text-sm text-slate-200">
            <span>
              Custo de vida anual (automático, 12% do salário)
              {state.contractTargetPosition !== undefined && playerRank > state.contractTargetPosition
                ? ' · Abaixo da meta (−1 reputação)'
                : ''}
            </span>
            <span className="font-mono-num font-bold text-red-300">
              −{Math.round(state.player.salary * 0.12) >= 1000
                ? `US$ ${(Math.round(state.player.salary * 0.12) / 1000).toFixed(2).replace('.', ',')}M`
                : `US$ ${Math.round(state.player.salary * 0.12)}k`}
            </span>
          </div>

          {nextAge >= 34 && (
            <div className="mb-6 p-4 rounded-xl bg-white/[0.08] border border-white/20 text-sm text-white leading-relaxed">
              <strong>Aviso de Idade ({nextAge} anos):</strong>{' '}
              {nextAge >= 45
                ? 'Você atingiu o limite de 45 anos nas pistas. É hora de encerrar sua carreira e eternizar seu nome no Hall da Fama.'
                : nextAge >= 40
                  ? 'A partir dos 40 anos, apenas equipes da metade inferior do grid oferecem contrato e o declínio físico é de -2 pontos por temporada.'
                  : nextAge >= 38
                    ? 'A partir dos 38 anos, o desgaste físico reduz 2 pontos em atributos físicos a cada virada de temporada.'
                    : 'A partir dos 34 anos, o desgaste natural reduz 1 ponto em um atributo físico (Reflexo, Consistência ou Resistência) por temporada.'}
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-3 pt-4 border-t border-white/10">
            {(state.player.age >= 32 || forceRetire) && (
              <button
                type="button"
                onClick={onRetire}
                className={`min-h-[48px] px-6 py-3 rounded-lg text-sm font-semibold active:scale-[0.97] active:opacity-90 transition-all cursor-pointer ${
                  forceRetire
                    ? 'bg-[#E10600] hover:bg-[#ff1c14] text-white ml-auto px-7'
                    : 'bg-white/10 hover:bg-white/15 text-slate-200'
                }`}
              >
                {forceRetire ? 'Encerrar Carreira & Ver Legado (45 anos)' : 'Aposentar-se & Ir para Hall da Fama'}
              </button>
            )}

            {!forceRetire && (
              <button
                type="button"
                onClick={() => setStep('CONTRACTS')}
                className="min-h-[48px] px-7 py-3 rounded-lg text-white font-semibold text-sm flex items-center gap-2 ml-auto active:scale-[0.97] active:opacity-90 transition-all cursor-pointer"
                style={{ backgroundColor: team.primaryColor }}
              >
                <Briefcase className="w-4 h-4" />
                Abrir Mesa de Contratos ({visibleOffers.length} propostas)
              </button>
            )}
          </div>
        </div>
      )}

      {step === 'CONTRACTS' && activeNeg && (
        <div className="apex-slide-up apex-hero-card p-5 sm:p-8">
          <div className="flex flex-wrap items-center justify-between gap-3 mb-5 pb-4 border-b border-white/10">
            <div className="flex items-center gap-3 min-w-0">
              <button
                type="button"
                onClick={() => setOpenOfferId(null)}
                className="min-h-[44px] min-w-[44px] rounded-lg bg-white/5 hover:bg-white/15 flex items-center justify-center text-white cursor-pointer"
                aria-label="Voltar às propostas"
              >
                <ArrowLeft className="w-5 h-5" />
              </button>
              <div className="min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: activeNeg.currentOffer.teamColor }} />
                  <h3 className="font-display text-2xl sm:text-3xl font-extrabold text-white truncate">
                    Mesa: {activeNeg.currentOffer.teamName}
                  </h3>
                  <span className={`text-xs font-bold px-2.5 py-0.5 rounded-md border ${MOOD_META[activeNeg.mood].cls}`}>
                    Humor: {MOOD_META[activeNeg.mood].label}
                  </span>
                </div>
                <p className="text-xs text-slate-300 mt-0.5">
                  {activeNeg.currentOffer.tier} · Carro {activeNeg.currentOffer.carRating} · Rodada {Math.min(activeNeg.round + (activeNeg.status === 'open' ? 1 : 0), activeNeg.maxRounds)} de {activeNeg.maxRounds}
                </p>
              </div>
            </div>
            <div className="font-mono-num text-right">
              <span className="text-xs text-slate-400 block">Proposta Atual</span>
              <span className="text-lg font-bold text-emerald-400">{formatSalaryK(activeNeg.currentOffer.salary)}/ano</span>
            </div>
          </div>

          {/* Current Terms Summary */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mb-5">
            <div className="p-3 rounded-lg bg-white/[0.04] border border-white/10">
              <span className="text-xs text-slate-400 block">Salário Atual</span>
              <span className="font-mono-num font-bold text-white text-sm">{formatSalaryK(activeNeg.currentOffer.salary)}</span>
            </div>
            <div className="p-3 rounded-lg bg-white/[0.04] border border-white/10">
              <span className="text-xs text-slate-400 block">Duração</span>
              <span className="font-semibold text-white text-sm">{activeNeg.currentOffer.years} ano(s)</span>
            </div>
            <div className="p-3 rounded-lg bg-white/[0.04] border border-white/10">
              <span className="text-xs text-slate-400 block">Papel</span>
              <span className="font-semibold text-white text-sm">{activeNeg.currentOffer.role}</span>
            </div>
            <div className="p-3 rounded-lg bg-white/[0.04] border border-white/10">
              <span className="text-xs text-slate-400 block">Cláusula de Saída</span>
              <span className="font-semibold text-white text-xs">{activeNeg.currentOffer.exitClause}</span>
            </div>
          </div>

          {/* Counter-Offer Controls */}
          {activeNeg.status === 'open' && (
            <div className="p-4 sm:p-5 rounded-xl bg-white/[0.03] border border-white/10 space-y-4 mb-5">
              <div className="text-xs font-medium text-slate-300 flex items-center gap-2">
                <Handshake className="w-4 h-4" style={{ color: activeNeg.currentOffer.teamColor }} />
                Sua Contraproposta
              </div>

              <div>
                <span className="text-xs text-slate-400 block mb-2">Pedido salarial (sobre a oferta inicial)</span>
                <div className="grid grid-cols-4 gap-2">
                  {([0, 10, 25, 50] as const).map((pct) => (
                    <button
                      key={pct}
                      type="button"
                      onClick={() => setTerms((t) => ({ ...t, salaryBoostPct: pct }))}
                      className={`min-h-[44px] rounded-lg text-xs sm:text-sm font-mono-num font-bold border transition-all cursor-pointer ${
                        terms.salaryBoostPct === pct
                          ? 'bg-white text-black border-white'
                          : 'bg-white/[0.04] text-slate-200 border-white/10 hover:border-white/30'
                      }`}
                    >
                      {pct === 0 ? 'Manter' : `+${pct}%`}
                    </button>
                  ))}
                </div>
                <span className="text-xs text-emerald-400 font-mono-num block mt-1.5">
                  Alvo: {formatSalaryK(Math.round(activeNeg.baseOffer.salary * (1 + terms.salaryBoostPct / 100)))}/ano
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <span className="text-xs text-slate-400 block mb-2">Duração</span>
                  <div className="grid grid-cols-3 gap-2">
                    {([1, 2, 3] as const).map((yr) => (
                      <button
                        key={yr}
                        type="button"
                        onClick={() => setTerms((t) => ({ ...t, years: yr }))}
                        className={`min-h-[44px] rounded-lg text-xs sm:text-sm font-bold border transition-all cursor-pointer ${
                          terms.years === yr
                            ? 'bg-white text-black border-white'
                            : 'bg-white/[0.04] text-slate-200 border-white/10 hover:border-white/30'
                        }`}
                      >
                        {yr}A
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <span className="text-xs text-slate-400 block mb-2">Cláusula de Saída</span>
                  <div className="grid grid-cols-2 gap-2">
                    {[
                      { val: true, lbl: 'Sim' },
                      { val: false, lbl: 'Não' },
                    ].map((opt) => (
                      <button
                        key={opt.lbl}
                        type="button"
                        onClick={() => setTerms((t) => ({ ...t, exitClause: opt.val }))}
                        className={`min-h-[44px] rounded-lg text-xs sm:text-sm font-bold border transition-all cursor-pointer ${
                          terms.exitClause === opt.val
                            ? 'bg-white text-black border-white'
                            : 'bg-white/[0.04] text-slate-200 border-white/10 hover:border-white/30'
                        }`}
                      >
                        {opt.lbl}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <span className="text-xs text-slate-400 block mb-2">Papel na Equipe</span>
                  <div className="grid grid-cols-3 gap-1.5">
                    {(['Segundo Piloto', 'Igualdade', 'Primeiro Piloto'] as const).map((r) => (
                      <button
                        key={r}
                        type="button"
                        onClick={() => setTerms((t) => ({ ...t, role: r }))}
                        className={`min-h-[44px] px-1.5 rounded-lg text-xs sm:text-xs font-bold border transition-all cursor-pointer ${
                          terms.role === r
                            ? 'bg-white text-black border-white'
                            : 'bg-white/[0.04] text-slate-200 border-white/10 hover:border-white/30'
                        }`}
                      >
                        {r === 'Primeiro Piloto' ? '1º' : r === 'Segundo Piloto' ? '2º' : 'Igual'}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
              {visibleOffers.length === 1 && (
                <p className="text-xs text-white">
                  Atenção: esta é sua última proposta na mesa. Se a equipe encerrar a negociação, restará apenas uma vaga de emergência.
                </p>
              )}
            </div>
          )}

          {/* History Log */}
          {activeNeg.history.length > 0 && (
            <div className="mb-5 space-y-2">
              <div className="text-xs font-medium text-slate-400 flex items-center gap-1.5">
                <MessageSquare className="w-3.5 h-3.5" />
                Histórico da Reunião
              </div>
              <div className="space-y-2 max-h-44 overflow-y-auto">
                {activeNeg.history.map((h) => (
                  <div key={h.round} className="p-3 rounded-lg bg-white/[0.03] border border-white/10 text-xs space-y-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-bold text-white">Rodada {h.round}: Você pediu {h.playerSummary}</span>
                      <span className={`px-2 py-0.5 rounded border text-xs font-bold ${MOOD_META[h.mood].cls}`}>
                        {MOOD_META[h.mood].label}
                      </span>
                    </div>
                    <p className="text-slate-300 italic">{h.teamReply}</p>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Action Buttons */}
          <div className="flex flex-wrap items-center justify-between gap-3 pt-4 border-t border-white/10">
            <button
              type="button"
              onClick={() => {
                if (activeNeg.status === 'open') {
                  handleDeclineOffer(activeNeg.offerId, activeNeg.currentOffer.teamName);
                }
                setOpenOfferId(null);
              }}
              className="min-h-[48px] px-5 rounded-lg bg-white/10 hover:bg-white/15 active:scale-[0.97] text-slate-200 text-sm font-semibold flex items-center gap-2 cursor-pointer"
            >
              <X className="w-4 h-4" />
              {activeNeg.status === 'open' ? 'Recusar Proposta' : 'Voltar às Propostas'}
            </button>
            {activeNeg.status === 'open' && visibleOffers.length > 1 && (
              <button
                type="button"
                onClick={() => setOpenOfferId(null)}
                className="min-h-[48px] px-4 rounded-lg bg-white/[0.06] hover:bg-white/[0.12] text-slate-200 text-sm font-semibold cursor-pointer"
              >
                Comparar outras ({visibleOffers.length - 1})
              </button>
            )}

            <div className="flex flex-wrap items-center gap-2.5 ml-auto">
              {activeNeg.status === 'open' && (
                <button
                  type="button"
                  onClick={handleSendCounter}
                  className="min-h-[48px] px-5 rounded-lg bg-white/15 hover:bg-white/25 active:scale-[0.97] text-white text-sm font-semibold flex items-center gap-2 cursor-pointer"
                >
                  <Handshake className="w-4 h-4" />
                  Enviar Contraproposta
                </button>
              )}

              {(activeNeg.status === 'open' || activeNeg.status === 'accepted') && (
                <button
                  type="button"
                  onClick={() => finalizeSign(activeNeg.currentOffer)}
                  className="min-h-[48px] px-6 rounded-lg text-white text-sm font-semibold flex items-center gap-2 active:scale-[0.97] cursor-pointer"
                  style={{ backgroundColor: activeNeg.currentOffer.teamColor }}
                >
                  <Check className="w-4 h-4" />
                  {activeNeg.status === 'accepted' ? 'Assinar Acordo Fechado' : 'Aceitar Proposta Atual'}
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {step === 'CONTRACTS' && !activeNeg && (
        <div className="apex-slide-up apex-hero-card p-5 sm:p-8">
          <div className="flex flex-wrap items-center justify-between gap-4 mb-5">
            <div>
              <span className="text-xs font-medium text-slate-400">
                Mercado de Pilotos · Temporada {state.year + 1}
              </span>
              <h3 className="font-display text-3xl font-extrabold text-white">
                Propostas na Mesa do Empresário
              </h3>
              <p className="text-sm text-slate-300 mt-1">
                Você pode aceitar direto, recusar ou abrir negociação (até 3 rodadas) para tentar melhores termos.
              </p>
            </div>
            <button
              type="button"
              onClick={onRetire}
              className="min-h-[44px] px-4 py-2.5 rounded-lg bg-white/5 hover:bg-white/10 active:scale-[0.97] text-xs font-semibold text-slate-200 transition-all cursor-pointer"
            >
              Encerrar Carreira
            </button>
          </div>

          {(() => {
            const pc = state.driverMarket?.preContracts.find(
              (p) => p.isPlayer && p.status === 'assinado' && p.effectiveYear === state.year + 1
            );
            if (!pc) return null;
            return (
              <div className="mb-4 p-3.5 rounded-xl bg-emerald-500/12 border border-emerald-500/35 text-xs sm:text-sm text-emerald-100">
                <strong>Pré-contrato vigente para {pc.effectiveYear}:</strong> você já possui acordo encaminhado com a{' '}
                <span className="font-bold text-white">{pc.toTeamName}</span> ({formatSalaryK(pc.salary)}/ano · {pc.years} ano(s) · {pc.role}).
                A proposta já está destacada abaixo.
              </div>
            );
          })()}

          {negNotice && (
            <div className="mb-4 p-3 rounded-lg bg-white/[0.08] border border-white/20 text-xs sm:text-sm text-white flex items-center justify-between gap-2">
              <span>{negNotice}</span>
              <button type="button" onClick={() => setNegNotice(null)} className="text-white hover:text-white cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>
          )}

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-6">
            {visibleOffers.map((offer) => {
              const selected = selectedOfferId === offer.id;
              const isEmergency = offer.id.startsWith('offer_emergency_');
              return (
                <div
                  key={offer.id}
                  onClick={() => setSelectedOfferId(offer.id)}
                  className={`p-5 rounded-xl text-left border transition-all cursor-pointer flex flex-col justify-between ${
                    selected
                      ? 'bg-white/[0.1] border-white'
                      : 'bg-white/[0.03] border-white/10 hover:border-white/25'
                  }`}
                >
                  <div>
                    <div className="flex items-center justify-between gap-2 mb-2">
                      <div className="flex items-center gap-2 min-w-0">
                        <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: offer.teamColor }} />
                        <span className="font-bold text-white text-base truncate">{offer.teamName}</span>
                      </div>
                      <span className="text-xs font-bold px-2.5 py-0.5 rounded-md bg-white/10 text-white shrink-0">
                        {offer.tier} · Carro {offer.carRating}
                      </span>
                    </div>

                    {offer.isSecretMeeting && (
                      <div className="flex items-center gap-1.5 text-xs text-white font-semibold mb-2">
                        <EyeOff className="w-3.5 h-3.5" style={{ color: offer.teamColor }} />
                        Reunião Secreta Desbloqueada
                      </div>
                    )}

                    {offer.isPreContract && (
                      <div className="inline-block text-xs font-bold uppercase tracking-wider px-2 py-0.5 rounded bg-emerald-500/15 text-emerald-300 border border-emerald-500/35 mb-2">
                        Pré-contrato assinado
                      </div>
                    )}

                    {negMap[offer.id] && (
                      <div className={`inline-block text-xs font-bold px-2 py-0.5 rounded border mb-2 ml-1.5 ${MOOD_META[negMap[offer.id].mood].cls}`}>
                        {negMap[offer.id].status === 'accepted'
                          ? 'Acordo pronto!'
                          : `Negociando R${negMap[offer.id].round}/${negMap[offer.id].maxRounds} · ${MOOD_META[negMap[offer.id].mood].label}`}
                      </div>
                    )}

                    {offer.isReserve && (
                      <div className="inline-block text-xs font-bold uppercase tracking-wider px-2 py-0.5 rounded bg-white/[0.08] text-white border border-white/20 mb-2">
                        Piloto de Testes / Reserva
                      </div>
                    )}

                    {offer.contractReason && (
                      <p className="text-xs font-semibold text-white mb-2 leading-snug">
                        {offer.contractReason}
                      </p>
                    )}

                    <p className="text-sm text-slate-300 mb-3 leading-relaxed">{offer.managerNote}</p>

                    <div className="grid grid-cols-3 gap-2 text-xs pt-3 border-t border-white/10">
                      <div>
                        <span className="text-slate-400 block">Salário/ano</span>
                        <span className="font-mono-num font-bold text-emerald-400 text-sm">
                          {formatSalaryK(offer.salary)}
                        </span>
                      </div>
                      <div>
                        <span className="text-slate-400 block">Duração</span>
                        <span className="font-semibold text-white text-sm">{offer.years} ano(s)</span>
                      </div>
                      <div>
                        <span className="text-slate-400 block">Status</span>
                        <span className="font-semibold text-white text-sm">{offer.role}</span>
                      </div>
                    </div>
                    <div className="text-xs text-slate-300 mt-2">
                      Meta: Top {offer.targetPosition} · Bônus vitória: {formatSalaryK(offer.winBonus)} · {offer.exitClause}
                    </div>
                  </div>

                  {!isContractLocked && !isEmergency && (
                    <div className="flex flex-wrap gap-2 mt-4 pt-3 border-t border-white/10" onClick={(e) => e.stopPropagation()}>
                      <button
                        type="button"
                        onClick={() => openNegotiation(offer)}
                        className="flex-1 min-h-[44px] px-3 rounded-lg bg-white/12 hover:bg-white/20 active:scale-[0.97] text-xs font-semibold text-white flex items-center justify-center gap-1.5 cursor-pointer"
                      >
                        <Handshake className="w-4 h-4" style={{ color: offer.teamColor }} />
                        {negMap[offer.id] ? 'Retomar Negociação' : 'Negociar'}
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeclineOffer(offer.id, offer.teamName)}
                        className="min-h-[44px] px-3 rounded-lg bg-white/5 hover:bg-red-500/20 active:scale-[0.97] text-xs font-semibold text-slate-300 hover:text-red-200 cursor-pointer"
                      >
                        Recusar
                      </button>
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          {canPickSponsor && (
            <div className="mb-6 pt-5 border-t border-white/10">
              <div className="mb-3">
                <span className="text-xs text-slate-400 font-medium block">
                  Patrocinador Pessoal · Popularidade {popularity}/100
                </span>
                <p className="text-xs text-slate-300 mt-0.5">
                  Escolha 1 marca para a temporada {state.year + 1}. Cumprir a meta paga bônus de +50%; falhar encerra o contrato.
                </p>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                {sponsorOffers.map((sp) => {
                  const isPicked = selectedSponsorId === sp.id;
                  return (
                    <button
                      key={sp.id}
                      type="button"
                      onClick={() => setSelectedSponsorId(isPicked ? null : sp.id)}
                      className={`p-4 rounded-xl text-left border active:scale-[0.98] transition-all cursor-pointer ${
                        isPicked
                          ? 'bg-white/[0.1] border-white'
                          : 'bg-white/[0.03] border-white/10 hover:border-white/25'
                      }`}
                    >
                      <div className="flex items-center gap-2.5 mb-2">
                        <svg width="32" height="32" viewBox="0 0 32 32" aria-hidden="true" className="shrink-0">
                          <rect width="32" height="32" rx="8" fill={sp.color} />
                          <text x="16" y="21" textAnchor="middle" fill="#08090C" fontSize="13" fontWeight="900" fontFamily="Barlow Condensed, sans-serif">
                            {sp.initials}
                          </text>
                        </svg>
                        <div className="min-w-0">
                          <div className="text-sm font-bold text-white truncate">{sp.name}</div>
                          <div className="text-xs text-emerald-400 font-mono-num font-bold">
                            {formatSalaryK(sp.basePayK)}/ano
                          </div>
                        </div>
                      </div>
                      <p className="text-xs text-slate-300">{sp.goalLabel}</p>
                      <p className="text-xs text-slate-400 mt-1">Bônus +50% se cumprir a meta.</p>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          <div className="flex justify-end">
            <button
              type="button"
              disabled={!selectedOfferId}
              onClick={() => {
                const offer = visibleOffers.find((o) => o.id === selectedOfferId);
                if (!offer) return;
                finalizeSign(offer);
              }}
              className="min-h-[48px] w-full sm:w-auto px-8 py-3 rounded-lg text-white font-semibold text-sm flex items-center justify-center gap-2 disabled:opacity-40 active:scale-[0.97] active:opacity-90 transition-all cursor-pointer"
              style={{ backgroundColor: team.primaryColor }}
            >
              <Check className="w-4 h-4" />
              Assinar Contrato & Avançar Temporada
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
