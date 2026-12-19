import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowDownRight,
  ArrowUpRight,
  ChevronDown,
  ChevronUp,
  Clock,
  DollarSign,
  History,
  Landmark,
  Scale,
  Sparkles,
  TrendingUp,
} from 'lucide-react';
import {
  DEV_DEPARTMENTS,
  ensureCarDevelopment,
  ensureRegulationSystem,
  ensureTeamCarDev,
  getAtrTestingBonus,
  getPlayerTeam,
  getTeamNextGenPrep,
  getTeamStandings,
  NEXT_GEN_BUDGET_CHUNK_M,
  NEXT_GEN_RP_CHUNK,
} from '../engine/careerEngine';
import { CarDeptKey, CareerState } from '../types/game';

interface RegulationsPanelProps {
  state: CareerState;
  onSetNextGenFocus: (focusPct: number) => void;
  onInvestNextGen: (mode: 'budget' | 'rp') => void;
}

const FOCUS_OPTIONS = [0, 15, 30, 45, 60] as const;

export const RegulationsPanel: React.FC<RegulationsPanelProps> = ({
  state,
  onSetNextGenFocus,
  onInvestNextGen,
}) => {
  const team = getPlayerTeam(state);
  const rs = useMemo(() => ensureRegulationSystem(state), [state]);
  const carDev = useMemo(() => ensureCarDevelopment(state), [state]);
  const teamDev = useMemo(() => ensureTeamCarDev(team, state), [team, state]);
  const isF1 = state.tier === 'F1';

  const [expandedEraId, setExpandedEraId] = useState<string | null>(rs.eraHistory[0]?.id ?? null);

  const playerPrep = useMemo(() => getTeamNextGenPrep(state, team.id), [state, team.id]);
  const budgetRemainingM = Number(Math.max(0, teamDev.rdBudgetTotalM - teamDev.rdBudgetSpentM).toFixed(1));
  const f1Standings = useMemo(() => {
    if (isF1) return getTeamStandings(state).map((ts) => ts.team);
    return state.teams.filter((t) => t.tier === 'F1').sort((a, b) => b.carRating - a.carRating);
  }, [isF1, state]);

  const playerConstructorPos = useMemo(() => {
    const idx = f1Standings.findIndex((t) => t.id === team.id);
    return idx >= 0 ? idx + 1 : 5;
  }, [f1Standings, team.id]);

  const playerAtr = getAtrTestingBonus(playerConstructorPos);
  const yearsUntilMajor = Math.max(0, rs.nextMajorRegYear - state.year);

  const canInvestBudget = isF1 && budgetRemainingM >= NEXT_GEN_BUDGET_CHUNK_M && playerPrep.conceptProgress < 100;
  const canInvestRp = isF1 && state.resourcePoints >= NEXT_GEN_RP_CHUNK && playerPrep.conceptProgress < 100;

  return (
    <div className="space-y-5">
      {/* Current Era & Next Major Cycle */}
      <div className="apex-card p-5">
        <div className="flex flex-wrap items-start justify-between gap-4 mb-4">
          <div>
            <div className="flex items-center gap-2 text-xs text-sky-300 font-semibold mb-1">
              <Scale className="w-4 h-4" />
              Era Técnica Vigente · Desde {rs.currentEraYear}
            </div>
            <h3 className="font-display text-2xl sm:text-3xl font-extrabold text-white">
              {rs.currentEraTitle}
            </h3>
            <p className="text-xs text-slate-300 mt-1">
              {state.activeRegulation?.effectLine ?? 'Equilíbrio aerodinâmico e evolução contínua sem reinício artificial entre temporadas.'}
            </p>
          </div>

          <div className="grid grid-cols-2 gap-3 shrink-0">
            <div className="p-3 rounded-xl bg-white/[0.04] border border-white/10 text-center min-w-[125px]">
              <div className="text-[10px] text-slate-400 uppercase tracking-wider">Próxima Grande Era</div>
              <div className="font-display text-2xl font-extrabold text-white font-mono-num">
                {rs.nextMajorRegYear}
              </div>
              <div className="text-[10px] text-sky-300">
                {yearsUntilMajor === 0 ? 'Em vigor' : `em ${yearsUntilMajor} temp.`}
              </div>
            </div>
            <div className="p-3 rounded-xl bg-white/[0.04] border border-white/10 text-center min-w-[125px]">
              <div className="text-[10px] text-slate-400 uppercase tracking-wider">Ciclo Dominante</div>
              <div className="font-display text-lg font-extrabold text-amber-300 leading-tight mt-0.5 truncate max-w-[130px]">
                {rs.dominantTeamName ?? '—'}
              </div>
              <div className="text-[10px] text-slate-300 font-mono-num">
                {rs.dominantStreak} título{rs.dominantStreak > 1 ? 's' : ''} seg.
              </div>
            </div>
          </div>
        </div>

        {/* Announced upcoming regulation / technical directive */}
        {rs.upcoming ? (
          <div
            className={`p-4 rounded-xl border ${
              rs.upcoming.kind === 'major'
                ? 'bg-amber-500/10 border-amber-400/40'
                : 'bg-sky-500/10 border-sky-400/35'
            }`}
          >
            <div className="flex flex-wrap items-center justify-between gap-2 mb-1.5">
              <div className="flex items-center gap-2 text-xs font-bold text-amber-200">
                <AlertTriangle className="w-4 h-4 shrink-0" />
                <span>
                  {rs.upcoming.kind === 'major' ? 'NOVA ERA CONFIRMADA' : 'DIRETIVA TÉCNICA PREVISTA'} · {rs.upcoming.targetYear}
                </span>
              </div>
              <span className="text-[11px] font-mono-num text-slate-200">
                {rs.upcoming.effectLine}
              </span>
            </div>
            <div className="text-base font-bold text-white">{rs.upcoming.title}</div>
            <p className="text-xs text-slate-200 mt-1 leading-relaxed">{rs.upcoming.summary}</p>
            <p className="text-[11px] text-slate-300 mt-1 italic">Motivo: {rs.upcoming.triggerReason}</p>
            <div className="flex flex-wrap gap-2 mt-3">
              {DEV_DEPARTMENTS.map((dept) => {
                const weight = Math.round((rs.upcoming!.deptWeights[dept.key as CarDeptKey] ?? 0.2) * 100);
                return (
                  <span
                    key={dept.key}
                    className="px-2.5 py-1 rounded-md bg-black/30 border border-white/10 text-[11px] font-mono-num text-slate-200"
                  >
                    {dept.shortLabel}: <strong>{weight}%</strong>
                  </span>
                );
              })}
            </div>
          </div>
        ) : (
          <div className="p-3.5 rounded-xl bg-white/[0.03] border border-white/10 flex items-center gap-2.5 text-xs text-slate-300">
            <Clock className="w-4 h-4 text-slate-400 shrink-0" />
            Nenhuma mudança regulamentar anunciada oficialmente para {state.year + 1}. As equipes mantêm a evolução contínua — mas a FIA pode intervir em caso de domínio prolongado.
          </div>
        )}
      </div>

      {/* Early Investment in Next Year's Car */}
      {isF1 ? (
        <div className="apex-card p-5 space-y-4">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h3 className="font-display text-2xl font-bold text-white flex items-center gap-2">
                <Landmark className="w-5 h-5 text-emerald-300" />
                Projeto do Carro de {state.year + 1}
              </h3>
              <p className="text-xs text-slate-300 mt-0.5 max-w-2xl">
                Redirecione parte do esforço técnico e invista recursos antecipadamente para adaptar o carro antes da concorrência. Equipes que lutam pelo título têm menos tempo de túnel de vento (ATR).
              </p>
            </div>
            <div className="flex items-center gap-3 font-mono-num text-xs">
              <div className="px-3 py-1.5 rounded-lg bg-white/[0.05] border border-white/10">
                <span className="text-slate-400 block text-[10px]">Prontidão {state.year + 1}</span>
                <span className="text-base font-extrabold text-emerald-300">{Math.round(playerPrep.conceptProgress)}%</span>
              </div>
              <div className="px-3 py-1.5 rounded-lg bg-white/[0.05] border border-white/10">
                <span className="text-slate-400 block text-[10px]">Adaptação Atual</span>
                <span className="text-base font-extrabold text-white">{playerPrep.adaptationLevel}%</span>
              </div>
              <div className="px-3 py-1.5 rounded-lg bg-white/[0.05] border border-white/10">
                <span className="text-slate-400 block text-[10px]">Bônus ATR (P{playerConstructorPos})</span>
                <span
                  className={`text-base font-extrabold ${
                    playerAtr > 0 ? 'text-emerald-300' : playerAtr < 0 ? 'text-rose-300' : 'text-slate-200'
                  }`}
                >
                  {playerAtr > 0 ? `+${playerAtr.toFixed(1)}` : playerAtr.toFixed(1)}
                </span>
              </div>
            </div>
          </div>

          {/* Progress bar */}
          <div>
            <div className="flex items-center justify-between text-xs mb-1.5">
              <span className="text-slate-300">Maturação do conceito {state.year + 1}</span>
              <span className="font-mono-num text-slate-300">
                Investido: US$ {playerPrep.investedBudgetM.toFixed(1).replace('.', ',')}M · {playerPrep.investedRp} PR
              </span>
            </div>
            <div className="h-2.5 rounded-full bg-white/10 overflow-hidden">
              <div
                className="h-full rounded-full transition-all"
                style={{ width: `${Math.min(100, playerPrep.conceptProgress)}%`, backgroundColor: team.primaryColor }}
              />
            </div>
          </div>

          {/* Focus Selector & Direct Investments */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 pt-2 border-t border-white/[0.08]">
            <div>
              <div className="text-xs font-semibold text-white mb-2">
                Foco de Desenvolvimento em {state.year + 1}
              </div>
              <div className="flex flex-wrap gap-1.5">
                {FOCUS_OPTIONS.map((pct) => (
                  <button
                    key={pct}
                    type="button"
                    onClick={() => onSetNextGenFocus(pct)}
                    className={`min-h-[40px] px-3.5 rounded-lg text-xs font-mono-num font-bold border cursor-pointer transition ${
                      playerPrep.focusPct === pct
                        ? 'bg-white text-black border-white'
                        : 'bg-white/[0.04] border-white/10 text-slate-300 hover:bg-white/[0.09]'
                    }`}
                  >
                    {pct}%
                  </button>
                ))}
              </div>
              <p className="text-[11px] text-slate-400 mt-1.5">
                A cada corrida, o percentual selecionado acelera a prontidão do próximo carro conforme o nível dos departamentos e o fator ATR.
              </p>
            </div>

            <div className="flex flex-col sm:flex-row gap-2.5 sm:items-center">
              <button
                type="button"
                disabled={!canInvestBudget}
                onClick={() => onInvestNextGen('budget')}
                className="flex-1 min-h-[48px] px-4 py-2.5 rounded-xl bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-400/35 disabled:opacity-35 text-xs font-semibold text-emerald-100 cursor-pointer flex items-center justify-center gap-2"
              >
                <DollarSign className="w-4 h-4" />
                <span>
                  Investir US$ {NEXT_GEN_BUDGET_CHUNK_M.toFixed(1).replace('.', ',')}M
                  <span className="block text-[10px] text-emerald-200/80 font-normal">
                    Livre: US$ {budgetRemainingM.toFixed(1).replace('.', ',')}M
                  </span>
                </span>
              </button>
              <button
                type="button"
                disabled={!canInvestRp}
                onClick={() => onInvestNextGen('rp')}
                className="flex-1 min-h-[48px] px-4 py-2.5 rounded-xl bg-sky-500/15 hover:bg-sky-500/25 border border-sky-400/35 disabled:opacity-35 text-xs font-semibold text-sky-100 cursor-pointer flex items-center justify-center gap-2"
              >
                <Sparkles className="w-4 h-4" />
                <span>
                  Aplicar {NEXT_GEN_RP_CHUNK} PR
                  <span className="block text-[10px] text-sky-200/80 font-normal">
                    Disponível: {state.resourcePoints} PR
                  </span>
                </span>
              </button>
            </div>
          </div>

          {/* Grid preparation overview */}
          <div className="pt-3 border-t border-white/[0.08]">
            <h4 className="text-xs font-semibold text-slate-300 mb-2.5">
              Preparação do Grid F1 para {state.year + 1}
            </h4>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-white/10 text-slate-400">
                    <th className="py-2 pr-3 font-semibold">Equipe</th>
                    <th className="py-2 px-2 text-center font-semibold">Rating</th>
                    <th className="py-2 px-2 text-center font-semibold">Foco {state.year + 1}</th>
                    <th className="py-2 px-2 text-center font-semibold">Prontidão</th>
                    <th className="py-2 px-2 text-center font-semibold">Adaptação</th>
                    <th className="py-2 px-2 text-center font-semibold">ATR</th>
                    <th className="py-2 px-2 text-center font-semibold">Últ. Ano</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/[0.06]">
                  {f1Standings.map((t, idx) => {
                    const isMine = t.id === team.id;
                    const prep = rs.teamPrep[t.id] ?? getTeamNextGenPrep(state, t.id);
                    const atr = getAtrTestingBonus(idx + 1);
                    const tDev = carDev.teams[t.id];
                    void tDev;
                    return (
                      <tr key={t.id} className={isMine ? 'bg-white/[0.06]' : 'hover:bg-white/[0.03]'}>
                        <td className="py-2 pr-3 font-semibold text-white whitespace-nowrap">
                          <div className="flex items-center gap-2">
                            <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: t.primaryColor }} />
                            <span>{t.shortName}</span>
                            {isMine && <span className="text-[10px] text-amber-300 font-bold">Você</span>}
                          </div>
                        </td>
                        <td className="py-2 px-2 text-center font-mono-num text-white font-bold">{t.carRating}</td>
                        <td className="py-2 px-2 text-center font-mono-num text-slate-300">{prep.focusPct}%</td>
                        <td className="py-2 px-2 text-center font-mono-num text-emerald-300 font-bold">
                          {Math.round(prep.conceptProgress)}%
                        </td>
                        <td className="py-2 px-2 text-center font-mono-num text-slate-200">{prep.adaptationLevel}%</td>
                        <td className={`py-2 px-2 text-center font-mono-num font-semibold ${atr > 0 ? 'text-emerald-300' : atr < 0 ? 'text-rose-300' : 'text-slate-400'}`}>
                          {atr > 0 ? `+${atr.toFixed(1)}` : atr.toFixed(1)}
                        </td>
                        <td className={`py-2 px-2 text-center font-mono-num font-bold ${prep.lastSeasonDelta > 0 ? 'text-emerald-300' : prep.lastSeasonDelta < 0 ? 'text-rose-300' : 'text-slate-400'}`}>
                          {prep.lastSeasonDelta > 0 ? `+${prep.lastSeasonDelta}` : prep.lastSeasonDelta}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      ) : (
        <div className="apex-card p-4 text-xs text-slate-300">
          O planejamento de investimento antecipado e a escala de túnel de vento (ATR) ficam ativos ao chegar à Fórmula 1. Abaixo você pode acompanhar o histórico de eras e a evolução do grid principal.
        </div>
      )}

      {/* Historical Competitiveness Timeline */}
      {rs.powerHistory.length > 0 && (
        <div className="apex-card p-5">
          <h3 className="font-display text-2xl font-bold text-white flex items-center gap-2 mb-1">
            <TrendingUp className="w-5 h-5 text-sky-300" />
            Evolução de Forças por Temporada (F1)
          </h3>
          <p className="text-xs text-slate-400 mb-3">
            Acompanhe como os ciclos competitivos evoluem de forma orgânica sem reinício artificial das equipes.
          </p>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-white/10 text-slate-400">
                  <th className="py-2 pr-3 font-semibold">Ano</th>
                  <th className="py-2 px-2 font-semibold">Tipo</th>
                  <th className="py-2 px-2 font-semibold">Top 3 Carros (Rating)</th>
                  <th className="py-2 px-2 font-semibold">Ciclo Dominante</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/[0.06]">
                {rs.powerHistory.slice(0, 10).map((snap) => (
                  <tr key={snap.year} className="hover:bg-white/[0.03]">
                    <td className="py-2.5 pr-3 font-mono-num font-bold text-white">{snap.year}</td>
                    <td className="py-2.5 px-2 whitespace-nowrap">
                      {snap.regKind === 'major' ? (
                        <span className="px-2 py-0.5 rounded-md bg-amber-500/20 border border-amber-400/35 text-amber-200 text-[10px] font-bold">
                          Nova Era
                        </span>
                      ) : snap.regKind === 'directive' ? (
                        <span className="px-2 py-0.5 rounded-md bg-sky-500/20 border border-sky-400/35 text-sky-200 text-[10px] font-bold">
                          Diretiva
                        </span>
                      ) : (
                        <span className="text-[11px] text-slate-400">Contínua</span>
                      )}
                    </td>
                    <td className="py-2.5 px-2">
                      <div className="flex flex-wrap gap-x-3 gap-y-1">
                        {snap.ratings.slice(0, 3).map((r, i) => (
                          <span key={r.teamId} className="inline-flex items-center gap-1.5 font-mono-num text-slate-200">
                            <span className="w-2 h-2 rounded-full" style={{ backgroundColor: r.color }} />
                            <span>
                              {i + 1}. {r.teamName} <strong>{r.rating}</strong>
                            </span>
                          </span>
                        ))}
                      </div>
                    </td>
                    <td className="py-2.5 px-2 text-slate-300 whitespace-nowrap">
                      {snap.dominantTeamName
                        ? `${snap.dominantTeamName} (${snap.dominantStreak ?? 1}x)`
                        : '—'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Era & Technical Directive History */}
      <div className="apex-card p-5">
        <h3 className="font-display text-2xl font-bold text-white flex items-center gap-2 mb-1">
          <History className="w-5 h-5 text-slate-300" />
          Arquivo de Regulamentos &amp; Diretivas
        </h3>
        <p className="text-xs text-slate-400 mb-3">
          Registro histórico das grandes viradas técnicas, quedas de dinastias e ascensões de equipes intermediárias.
        </p>

        {rs.eraHistory.length === 0 ? (
          <p className="text-sm text-slate-400 py-4 text-center">
            Nenhuma alteração regulamentar concluída nesta carreira ainda. A próxima grande mudança está prevista para{' '}
            <strong>{rs.nextMajorRegYear}</strong>.
          </p>
        ) : (
          <div className="space-y-3">
            {rs.eraHistory.map((era) => {
              const isOpen = expandedEraId === era.id;
              return (
                <div key={era.id} className="rounded-xl bg-white/[0.03] border border-white/10 overflow-hidden">
                  <button
                    type="button"
                    onClick={() => setExpandedEraId(isOpen ? null : era.id)}
                    className="w-full p-4 text-left flex items-start justify-between gap-3 cursor-pointer hover:bg-white/[0.03]"
                  >
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2 mb-1">
                        <span
                          className={`text-[10px] font-bold px-2 py-0.5 rounded-md border ${
                            era.kind === 'major'
                              ? 'bg-amber-500/20 border-amber-400/35 text-amber-200'
                              : 'bg-sky-500/20 border-sky-400/35 text-sky-200'
                          }`}
                        >
                          {era.year} · {era.kind === 'major' ? 'NOVA ERA' : 'DIRETIVA'}
                        </span>
                        {era.endedDominanceOf && (
                          <span className="text-[10px] font-bold px-2 py-0.5 rounded-md bg-rose-500/20 border border-rose-400/35 text-rose-200">
                            Fim do domínio: {era.endedDominanceOf}
                          </span>
                        )}
                        {era.midfieldRise && (
                          <span className="text-[10px] font-bold px-2 py-0.5 rounded-md bg-emerald-500/20 border border-emerald-400/35 text-emerald-200">
                            Ascensão: {era.midfieldRise}
                          </span>
                        )}
                      </div>
                      <div className="text-base font-bold text-white">{era.title}</div>
                      <div className="text-xs text-slate-300 mt-0.5">{era.triggerReason}</div>
                    </div>
                    {isOpen ? (
                      <ChevronUp className="w-4 h-4 text-slate-400 shrink-0 mt-1" />
                    ) : (
                      <ChevronDown className="w-4 h-4 text-slate-400 shrink-0 mt-1" />
                    )}
                  </button>

                  {isOpen && (
                    <div className="px-4 pb-4 pt-2 border-t border-white/[0.07] space-y-2">
                      <div className="flex flex-wrap gap-3 text-xs mb-2">
                        <span className="text-emerald-300 flex items-center gap-1">
                          <ArrowUpRight className="w-3.5 h-3.5" />
                          <strong>Vencedoras:</strong> {era.winners.join(', ')}
                        </span>
                        <span className="text-rose-300 flex items-center gap-1">
                          <ArrowDownRight className="w-3.5 h-3.5" />
                          <strong>Quedas:</strong> {era.losers.join(', ')}
                        </span>
                      </div>
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                        {era.teamShifts.map((sh) => (
                          <div
                            key={sh.teamId}
                            className="p-2.5 rounded-lg bg-black/25 border border-white/[0.07] flex flex-col gap-1"
                          >
                            <div className="flex items-center justify-between gap-2 text-xs">
                              <span className="font-semibold text-white flex items-center gap-1.5">
                                <span className="w-2 h-2 rounded-full" style={{ backgroundColor: sh.teamColor }} />
                                {sh.teamName}
                              </span>
                              <span className="font-mono-num">
                                <span className="text-slate-400">{sh.beforeRating}</span> →{' '}
                                <strong className="text-white">{sh.afterRating}</strong>{' '}
                                <span className={sh.delta >= 0 ? 'text-emerald-300 font-bold' : 'text-rose-300 font-bold'}>
                                  ({sh.delta >= 0 ? `+${sh.delta}` : sh.delta})
                                </span>
                              </span>
                            </div>
                            {sh.reason && (
                              <p className="text-[11px] text-slate-400 leading-snug">{sh.reason}</p>
                            )}
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};
