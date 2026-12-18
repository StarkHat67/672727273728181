import React from 'react';
import { Award, CheckCircle2, GraduationCap, ShieldAlert, TrendingUp, UserPlus } from 'lucide-react';
import { getPlayerTeam } from '../engine/careerEngine';
import { CareerState, Tier } from '../types/game';

interface AcademyViewProps {
  state: CareerState;
  onRecruit: () => void;
  onStartRace: () => void;
}

const TIER_ORDER: Tier[] = ['KART', 'F4', 'F3', 'F2', 'F1'];

const formatMoneyK = (k: number) =>
  k >= 1000 ? `US$ ${(k / 1000).toFixed(2).replace('.', ',')}M` : `US$ ${k.toLocaleString('pt-BR')}k`;

export const AcademyView: React.FC<AcademyViewProps> = ({
  state,
  onRecruit,
  onStartRace,
}) => {
  const team = getPlayerTeam(state);
  const eligible = state.tier === 'F2' || state.tier === 'F1';
  const protege = state.protege ?? null;
  const annualCostK = Math.max(5, Math.round(state.player.salary * 0.03));

  const nextStepLabel = (tier: Tier, status: 'ativo' | 'f1' | 'encerrado') => {
    if (status === 'f1') return 'Meta alcançada: grid da Fórmula 1!';
    if (status === 'encerrado') return 'Programa encerrado após 3 temporadas sem evolução.';
    const idx = TIER_ORDER.indexOf(tier);
    const nextTier = idx >= 0 && idx < TIER_ORDER.length - 1 ? TIER_ORDER[idx + 1] : 'F1';
    return `Próximo passo: promoção para ${nextTier}`;
  };

  return (
    <div className="max-w-[1440px] mx-auto px-3 sm:px-6 pb-6 space-y-5">
      <div className="apex-hero-card p-5 sm:p-6 flex flex-wrap items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 text-xs uppercase tracking-wider font-semibold" style={{ color: team.primaryColor }}>
            <GraduationCap className="w-4 h-4" />
            Academia Júnior · Programa de Mentoria
          </div>
          <h2 className="font-display text-3xl sm:text-4xl font-extrabold text-white mt-1">
            Forme o Próximo Talento do Paddock
          </h2>
          <p className="text-sm text-slate-300 mt-1">
            A partir da F2, apadrinhe 1 jovem piloto do Kart (14–15 anos) com potencial oculto. Custo: 3% do salário anual por temporada.
          </p>
        </div>

        <div className="px-4 py-2.5 rounded-xl bg-white/[0.06] border border-white/15 shrink-0">
          <span className="text-xs text-slate-400 block">Custo por Temporada</span>
          <span className="font-display text-2xl font-extrabold text-emerald-400 font-mono-num">
            {formatMoneyK(annualCostK)}
          </span>
        </div>
      </div>

      {!eligible ? (
        <div className="apex-card p-6 sm:p-8 text-center flex flex-col items-center gap-3">
          <GraduationCap className="w-10 h-10 text-slate-400" />
          <h3 className="font-display text-2xl font-bold text-white">
            Academia Júnior desbloqueada na F2
          </h3>
          <p className="text-sm text-slate-300 max-w-lg leading-relaxed">
            Você está atualmente na categoria <strong className="text-white">{state.tier}</strong>. Chegue à{' '}
            <strong className="text-white">Fórmula 2</strong> ou <strong className="text-white">Fórmula 1</strong>{' '}
            para financiar e acompanhar uma jovem promessa desde o Kart até a elite.
          </p>
          <button
            type="button"
            onClick={onStartRace}
            className="mt-2 min-h-[44px] px-6 rounded-lg text-sm font-semibold text-white active:scale-[0.97] cursor-pointer"
            style={{ backgroundColor: team.primaryColor }}
          >
            Voltar para a Temporada
          </button>
        </div>
      ) : !protege || protege.status === 'encerrado' ? (
        <div className="space-y-4">
          {protege && protege.status === 'encerrado' && (
            <div className="apex-card p-5 border border-amber-500/35 bg-amber-500/10 flex flex-wrap items-start justify-between gap-4">
              <div className="flex items-start gap-3">
                <ShieldAlert className="w-5 h-5 text-amber-400 shrink-0 mt-0.5" />
                <div>
                  <h3 className="text-base font-bold text-white">
                    Programa anterior encerrado: {protege.flag} {protege.name}
                  </h3>
                  <p className="text-sm text-amber-100/90 mt-0.5">
                    {protege.lastResult} Você já pode apadrinhar uma nova promessa do Kart.
                  </p>
                </div>
              </div>
              <span className="text-xs font-mono-num text-amber-300">
                {protege.seasonsSponsored} temp. acompanhadas
              </span>
            </div>
          )}

          <div className="apex-card p-6 sm:p-8 text-center flex flex-col items-center gap-3">
            <UserPlus className="w-10 h-10" style={{ color: team.primaryColor }} />
            <h3 className="font-display text-2xl sm:text-3xl font-bold text-white">
              Nenhum Pupilo Ativo no Momento
            </h3>
            <p className="text-sm text-slate-300 max-w-xl leading-relaxed">
              Seu olheiro seleciona um jovem de 14 ou 15 anos no grid atual do Kart. O potencial verdadeiro permanece oculto até que ele chegue à Fórmula 1 — onde uma rivalidade histórica pode nascer.
            </p>
            <button
              type="button"
              onClick={onRecruit}
              className="mt-2 min-h-[48px] px-7 py-3 rounded-lg text-sm font-bold text-white flex items-center justify-center gap-2 shadow-lg active:scale-[0.97] cursor-pointer"
              style={{ backgroundColor: team.primaryColor }}
            >
              <UserPlus className="w-4 h-4" />
              Apadrinhar Piloto do Kart (3% do salário/ano)
            </button>
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          {/* Profile Card */}
          <div className="lg:col-span-5 apex-hero-card p-5 sm:p-6 space-y-5">
            <div className="flex items-start justify-between gap-3">
              <div>
                <span
                  className="text-xs font-bold uppercase tracking-wider"
                  style={{ color: protege.status === 'f1' ? '#FACC15' : team.primaryColor }}
                >
                  {protege.status === 'f1' ? 'Graduado na Fórmula 1' : 'Pupilo em Formação'}
                </span>
                <h3 className="font-display text-3xl font-extrabold text-white mt-0.5">
                  {protege.flag} {protege.name}
                </h3>
                <p className="text-sm text-slate-300">
                  {protege.age} anos · {protege.nationality} · {protege.teamName}
                </p>
              </div>
              <div className="px-3 py-1.5 rounded-lg bg-white/10 border border-white/15 text-center shrink-0">
                <span className="text-xs text-slate-400 block">Categoria</span>
                <span className="font-display text-2xl font-extrabold text-white">{protege.tier}</span>
              </div>
            </div>

            {/* Ladder Progress */}
            <div>
              <div className="flex items-center justify-between text-xs text-slate-400 mb-2">
                <span>Escada de Evolução</span>
                <span className="font-semibold text-slate-200">{protege.tier} / F1</span>
              </div>
              <div className="grid grid-cols-5 gap-1.5">
                {TIER_ORDER.map((t, idx) => {
                  const curIdx = TIER_ORDER.indexOf(protege.tier);
                  const reached = idx <= curIdx;
                  const current = idx === curIdx;
                  return (
                    <div
                      key={t}
                      className={`py-2 rounded-lg text-center text-xs font-bold border ${
                        current
                          ? 'text-white border-white/40'
                          : reached
                            ? 'text-emerald-300 bg-emerald-500/15 border-emerald-500/30'
                            : 'text-slate-500 bg-white/[0.02] border-white/10'
                      }`}
                      style={current ? { backgroundColor: `${team.primaryColor}33`, borderColor: team.primaryColor } : undefined}
                    >
                      {t}
                    </div>
                  );
                })}
              </div>
              <p className="text-xs text-slate-300 mt-2 flex items-center gap-1.5">
                {protege.status === 'f1' ? (
                  <Award className="w-4 h-4 text-amber-400 shrink-0" />
                ) : (
                  <TrendingUp className="w-4 h-4 shrink-0" style={{ color: team.primaryColor }} />
                )}
                {nextStepLabel(protege.tier, protege.status)}
              </p>
            </div>

            {/* Key stats */}
            <div className="grid grid-cols-3 gap-2.5">
              <div className="p-3 rounded-lg bg-white/[0.04] border border-white/10 text-center">
                <span className="text-xs text-slate-400 block">Temporadas</span>
                <span className="font-mono-num text-xl font-bold text-white">{protege.seasonsSponsored}</span>
              </div>
              <div className="p-3 rounded-lg bg-white/[0.04] border border-white/10 text-center">
                <span className="text-xs text-slate-400 block">Estagnação</span>
                <span
                  className={`font-mono-num text-xl font-bold ${
                    protege.stagnantSeasons >= 2 ? 'text-amber-400' : 'text-white'
                  }`}
                >
                  {protege.stagnantSeasons}/3
                </span>
              </div>
              <div className="p-3 rounded-lg bg-white/[0.04] border border-white/10 text-center">
                <span className="text-xs text-slate-400 block">Potencial</span>
                <span className="font-mono-num text-xl font-bold text-emerald-300">
                  {protege.status === 'f1' ? protege.hiddenPotential : '???'}
                </span>
              </div>
            </div>

            <div className="p-3.5 rounded-xl bg-white/[0.04] border border-white/10">
              <span className="text-xs uppercase tracking-wider text-slate-400 font-semibold block mb-1">
                Último Relatório
              </span>
              <p className="text-sm text-slate-200 leading-relaxed">{protege.lastResult}</p>
            </div>
          </div>

          {/* Progression Timeline */}
          <div className="lg:col-span-7 apex-card p-5 sm:p-6">
            <h3 className="font-display text-2xl font-bold text-white mb-4">
              Histórico na Academia
            </h3>
            <div className="divide-y divide-white/[0.08]">
              {[...protege.history].reverse().map((h, idx) => (
                <div key={`${h.year}_${idx}`} className="py-3.5 first:pt-0 last:pb-0 flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2 text-xs text-slate-400 mb-0.5">
                      <span className="font-mono-num font-bold text-white">{h.year}</span>
                      <span>· {h.tier}</span>
                      <span>· {h.teamName}</span>
                    </div>
                    <p className="text-sm text-slate-200 leading-relaxed">{h.summary}</p>
                  </div>
                  {h.promoted && (
                    <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-bold bg-emerald-500/15 text-emerald-300 border border-emerald-500/30 shrink-0">
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      Subiu
                    </span>
                  )}
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
