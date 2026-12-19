import React, { useMemo } from 'react';
import { Award, Flag, Trophy } from 'lucide-react';
import { CIRCUITS } from '../data/circuits';
import { getPlayerTeam } from '../engine/careerEngine';
import { CareerState } from '../types/game';

interface TrophyRoomViewProps {
  state: CareerState;
  onStartRace: () => void;
}

interface TrophyEntry {
  id: string;
  type: 'titulo' | 'vitoria' | 'podio' | 'pole';
  title: string;
  subtitle: string;
  teamName: string;
  teamColor: string;
  dateLabel: string;
}

const TrophyPlaqueSVG: React.FC<{ color: string; accent: string }> = ({ color, accent }) => (
  <svg width="36" height="36" viewBox="0 0 48 48" aria-hidden="true" className="shrink-0">
    <path d="M12 10 H36 V19 C36 27 30 31 24 31 C18 31 12 27 12 19 Z" fill={color} />
    <path
      d="M12 13 H7 C7 19 9 23 13 23 M36 13 H41 C41 19 39 23 35 23"
      fill="none"
      stroke={color}
      strokeWidth="2.8"
      strokeLinecap="round"
    />
    <rect x="21.5" y="31" width="5" height="7" fill={accent} />
    <rect x="15" y="38" width="18" height="4" rx="1.5" fill={color} />
  </svg>
);

export const TrophyRoomView: React.FC<TrophyRoomViewProps> = ({ state, onStartRace }) => {
  const currentTeam = getPlayerTeam(state);

  const derived = useMemo(() => {
    const titles: TrophyEntry[] = [];
    const wins: TrophyEntry[] = [];
    const podiums: TrophyEntry[] = [];
    const poles: TrophyEntry[] = [];

    let totalWins = 0;
    let totalPodiums = 0;
    let totalPoles = 0;

    // Historical seasons (titles + aggregated past plaques)
    state.careerHistory.forEach((h) => {
      totalWins += h.wins;
      totalPodiums += h.podiums;
      totalPoles += h.poles;

      if (h.champion) {
        titles.push({
          id: `title_${h.year}_${h.tier}`,
          type: 'titulo',
          title: `Campeão da ${h.tier}`,
          subtitle: `${h.points} pts · ${h.wins} vitórias`,
          teamName: h.teamName,
          teamColor: h.teamColor,
          dateLabel: `Temporada ${h.year}`,
        });
      }
      if (h.wins > 0) {
        wins.push({
          id: `hist_win_${h.year}_${h.tier}`,
          type: 'vitoria',
          title: `${h.wins} ${h.wins === 1 ? 'Vitória' : 'Vitórias'} (${h.tier})`,
          subtitle: 'Resumo consolidado da temporada',
          teamName: h.teamName,
          teamColor: h.teamColor,
          dateLabel: `Temporada ${h.year}`,
        });
      }
      if (h.podiums > 0) {
        podiums.push({
          id: `hist_pod_${h.year}_${h.tier}`,
          type: 'podio',
          title: `${h.podiums} ${h.podiums === 1 ? 'Pódio' : 'Pódios'} (${h.tier})`,
          subtitle: 'Resumo consolidado da temporada',
          teamName: h.teamName,
          teamColor: h.teamColor,
          dateLabel: `Temporada ${h.year}`,
        });
      }
      if (h.poles > 0) {
        poles.push({
          id: `hist_pole_${h.year}_${h.tier}`,
          type: 'pole',
          title: `${h.poles} ${h.poles === 1 ? 'Pole' : 'Poles'} (${h.tier})`,
          subtitle: 'Resumo consolidado da temporada',
          teamName: h.teamName,
          teamColor: h.teamColor,
          dateLabel: `Temporada ${h.year}`,
        });
      }
    });

    // Current season detailed trophies from seasonResults (zero duplicated storage)
    state.seasonResults.forEach((r) => {
      const circ = CIRCUITS.find((c) => c.id === r.circuitId);
      const circuitLabel = circ ? `${circ.flag} ${circ.name}` : r.gpName;
      const dateLabel = `${r.year} · Etapa ${r.round}`;

      if (r.finishPos === 1) {
        totalWins += 1;
        wins.unshift({
          id: `win_${r.year}_${r.round}_${r.circuitId}`,
          type: 'vitoria',
          title: `Vitória — ${r.gpName}`,
          subtitle: circuitLabel,
          teamName: currentTeam.name,
          teamColor: currentTeam.primaryColor,
          dateLabel,
        });
      }
      if (r.finishPos <= 3) {
        totalPodiums += 1;
        podiums.unshift({
          id: `pod_${r.year}_${r.round}_${r.circuitId}`,
          type: 'podio',
          title: `P${r.finishPos} — ${r.gpName}`,
          subtitle: circuitLabel,
          teamName: currentTeam.name,
          teamColor: currentTeam.primaryColor,
          dateLabel,
        });
      }
      if (r.pole) {
        totalPoles += 1;
        poles.unshift({
          id: `pole_${r.year}_${r.round}_${r.circuitId}`,
          type: 'pole',
          title: `Pole Position — ${r.gpName}`,
          subtitle: circuitLabel,
          teamName: currentTeam.name,
          teamColor: currentTeam.primaryColor,
          dateLabel,
        });
      }
    });

    return {
      titles,
      wins,
      podiums,
      poles,
      totalTitles: titles.length,
      totalWins,
      totalPodiums,
      totalPoles,
    };
  }, [state.careerHistory, state.seasonResults, currentTeam.name, currentTeam.primaryColor]);

  const sections: {
    key: string;
    label: string;
    count: number;
    color: string;
    accent: string;
    items: TrophyEntry[];
  }[] = [
    { key: 'titles', label: 'Títulos de Campeonato', count: derived.totalTitles, color: currentTeam.primaryColor, accent: '#FFFFFF', items: derived.titles },
    { key: 'wins', label: 'Vitórias', count: derived.totalWins, color: '#FFFFFF', accent: currentTeam.primaryColor, items: derived.wins },
    { key: 'podiums', label: 'Pódios', count: derived.totalPodiums, color: '#E2E8F0', accent: '#94A3B8', items: derived.podiums },
    { key: 'poles', label: 'Pole Positions', count: derived.totalPoles, color: '#CBD5E1', accent: currentTeam.primaryColor, items: derived.poles },
  ];

  const isEmpty =
    derived.totalTitles + derived.totalWins + derived.totalPodiums + derived.totalPoles === 0;

  return (
    <div className="max-w-[1200px] mx-auto px-3 sm:px-6 pb-6 space-y-4">
      <div className="apex-hero-card p-5 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-4 mb-4">
          <div>
            <span className="text-xs font-medium text-slate-400">
              Galeria da Carreira
            </span>
            <h2 className="apex-screen-title text-white mt-0.5 flex items-center gap-2.5">
              <Trophy className="w-8 h-8 shrink-0" style={{ color: currentTeam.primaryColor }} />
              Sala de Troféus
            </h2>
            <p className="text-sm font-light text-slate-300 mt-1">
              Histórico físico de conquistas de {state.player.name} derivado automaticamente dos seus resultados.
            </p>
          </div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 pt-3 border-t border-white/[0.08]">
          {sections.map((s) => (
            <div key={s.key} className="py-1">
              <span className="text-xs text-slate-400 block">
                {s.key === 'titles' ? 'Títulos' : s.label}
              </span>
              <span className="font-display text-4xl font-medium mt-0.5 block tabular-nums" style={{ color: s.color }}>
                {s.count}
              </span>
            </div>
          ))}
        </div>
      </div>

      {isEmpty ? (
        <div className="py-12 px-5 border-t border-white/[0.08] text-center flex flex-col items-center gap-3">
          <Award className="w-10 h-10 text-slate-400" />
          <h3 className="font-display text-2xl font-medium text-white">Sala de troféus vazia</h3>
          <p className="text-base font-light text-slate-300 max-w-md">
            Vença sua primeira corrida, faça uma pole ou conquiste um pódio para inaugurar sua galeria.
          </p>
          <button
            type="button"
            onClick={onStartRace}
            className="min-h-[46px] px-6 rounded-lg text-sm font-semibold text-white active:scale-[0.97] cursor-pointer"
            style={{ backgroundColor: currentTeam.primaryColor }}
          >
            Correr fim de semana
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-x-8 gap-y-6">
          {sections.map((sec) => (
            <section key={sec.key} className="pt-4 border-t border-white/[0.09]">
              <div className="flex items-center justify-between gap-2 mb-3">
                <h3 className="font-display text-2xl font-medium text-white flex items-center gap-2">
                  {sec.key === 'poles' ? (
                    <Flag className="w-5 h-5" style={{ color: sec.color }} />
                  ) : (
                    <Trophy className="w-5 h-5" style={{ color: sec.color }} />
                  )}
                  {sec.label}
                </h3>
                <span className="text-xs font-mono-num font-bold text-slate-300 bg-white/[0.06] px-2.5 py-1 rounded-md">
                  {sec.count}
                </span>
              </div>

              {sec.items.length === 0 ? (
                <p className="text-sm text-slate-400 py-4">Nenhum registro nesta categoria ainda.</p>
              ) : (
                <div className="divide-y divide-white/[0.08] max-h-[340px] overflow-y-auto pr-1">
                  {sec.items.map((item) => (
                    <div key={item.id} className="py-3 first:pt-1 last:pb-1 flex items-center gap-3">
                      <TrophyPlaqueSVG color={sec.color} accent={sec.accent} />
                      <div className="min-w-0 flex-1">
                        <div className="text-sm font-bold text-white truncate">{item.title}</div>
                        <div className="text-xs text-slate-300 truncate">{item.subtitle}</div>
                        <div className="flex flex-wrap items-center gap-x-2 text-xs text-slate-400 mt-0.5">
                          <span className="inline-flex items-center gap-1">
                            <span
                              className="w-2 h-2 rounded-full"
                              style={{ backgroundColor: item.teamColor }}
                            />
                            {item.teamName}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span>{item.dateLabel}</span>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </section>
          ))}
        </div>
      )}
    </div>
  );
};
