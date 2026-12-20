import React, { useState } from 'react';
import {
  Briefcase,
  Building,
  CheckCircle2,
  Flame,
  Flag,
  Lock,
  Newspaper,
  Play,
  Trophy,
  Users,
} from 'lucide-react';
import { ACHIEVEMENTS } from '../data/achievements';
import { CIRCUITS } from '../data/circuits';
import { RIVAL_ARC_META } from '../data/livingWorld';
import { SKILL_TREE, STAT_TOOLTIPS, TRAIT_DESCRIPTIONS } from '../data/skills';
import {
  EXTRA_TRAINING_FITNESS_COST,
  EXTRA_TRAINING_XP,
  getCarUpgradeCost,
  getDriverStandings,
  getExpectedXpPerRace,
  getFacilityUpgradeCost,
  getPersonalExpenseCosts,
  getPlayerTeam,
  getSkillUpgradeCost,
  getTeamStandings,
  getTierSkillCap,
  isSprintWeekend,
} from '../engine/careerEngine';
import { getRaceLaps } from '../engine/raceEngine';
import {
  NEWS_EVENT_META,
  RIVAL_STAGE_META,
  getRivalBehaviorModifiers,
  getSeasonStorylineSnapshot,
} from '../engine/pressAndRivalry';
import { CareerState, CarComponentId, CarDeptKey, CarUpgrades, DevelopmentRisk, MainTab, NewsEventType, SkillKey, TeamFacilities } from '../types/game';
import { CarDevelopmentView } from './CarDevelopmentView';
import { HelmetSVG } from './HelmetSVG';
import { TeamBadge } from './TeamBadge';

interface SecondaryViewProps {
  state: CareerState;
  tab: Exclude<MainTab, 'team' | 'feed' | 'trophies' | 'academy' | 'paddock' | 'car' | 'career' | 'garage' | 'owner'>;
  onStartRace: () => void;
  onNavigate?: (tab: MainTab) => void;
  onUpgradeCar: (branch: keyof CarUpgrades, risky: boolean, shareWithMate: boolean) => void;
  onStartComponentDev?: (componentId: CarComponentId, scope: DevelopmentRisk, shareWithMate: boolean) => void;
  onRushOrder?: (orderId: string) => void;
  onCancelOrder?: (orderId: string) => void;
  onInvestDepartment?: (dept: CarDeptKey) => void;
  onRevertCorrelation?: (componentId: CarComponentId) => void;
  onReworkCorrelation?: (componentId: CarComponentId) => void;
  onSetNextGenFocus?: (focusPct: number) => void;
  onInvestNextGen?: (mode: 'budget' | 'rp') => void;
  onUpgradeFacility: (fac: keyof TeamFacilities) => void;
  onUpgradeSkill: (skill: SkillKey) => void;
  onBuyExtraTraining: () => void;
  onTogglePersonalStaff?: () => void;
  onHirePersonalPhysio: () => void;
  onHirePersonalEngineer: () => void;
  onActivateOwnerMode: (teamId: string) => void;
  onOwnerHireDriver: (driverId: string, slotIdx: number) => void;
  onResolveRivalArc?: (resolution: 'respeito' | 'guerra') => void;
}

export const SecondaryViews: React.FC<SecondaryViewProps> = ({
  state,
  tab,
  onStartRace,
  onNavigate,
  onUpgradeCar,
  onStartComponentDev,
  onRushOrder,
  onCancelOrder,
  onInvestDepartment,
  onRevertCorrelation,
  onReworkCorrelation,
  onSetNextGenFocus,
  onInvestNextGen,
  onUpgradeFacility,
  onUpgradeSkill,
  onBuyExtraTraining,
  onTogglePersonalStaff,
  onHirePersonalPhysio,
  onHirePersonalEngineer,
  onActivateOwnerMode,
  onOwnerHireDriver,
  onResolveRivalArc,
}) => {
  const team = getPlayerTeam(state);
  const [standingsMode, setStandingsMode] = useState<'DRIVERS' | 'TEAMS' | 'GRID'>('DRIVERS');
  const [achFilter, setAchFilter] = useState<'TODOS' | 'DESBLOQUEADOS'>('TODOS');
  const [calendarSubTab, setCalendarSubTab] = useState<'CALENDAR' | 'RESULTS'>('CALENDAR');
  const [newsFilter, setNewsFilter] = useState<
    'ALL' | 'CORRIDA' | 'CAMPEONATO' | 'CRISES' | 'MERCADO' | 'INTERNA' | 'RIVALIDADE'
  >('ALL');
  const [riskyUpgrade, setRiskyUpgrade] = useState(false);
  const [shareUpgrade, setShareUpgrade] = useState(true);

  const driverStandings = getDriverStandings(state);
  const teamStandings = getTeamStandings(state);

  // ==================== CALENDÁRIO (com alternância rápida para Resultados no mobile) ====================
  if (tab === 'calendar') {
    return (
      <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-10 pb-6 space-y-6">
        <div className="pb-4 border-b border-white/[0.08] flex flex-wrap items-end justify-between gap-4">
          <div>
            <h2 className="apex-screen-title text-white">
              Calendário {state.tier} · {state.year}
            </h2>
            <p className="text-sm font-light text-slate-300 mt-1">
              {state.seasonResults.length} de {state.calendar.length} etapas concluídas
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto">
            <div className="flex p-1 rounded-lg bg-white/5 border border-white/10 flex-1 sm:flex-initial">
              <button
                type="button"
                onClick={() => setCalendarSubTab('CALENDAR')}
                className={`flex-1 min-h-[44px] px-3 rounded-lg text-xs font-semibold active:scale-[0.97] cursor-pointer ${
                  calendarSubTab === 'CALENDAR' ? 'bg-white text-black' : 'text-slate-300'
                }`}
              >
                Calendário
              </button>
              <button
                type="button"
                onClick={() => setCalendarSubTab('RESULTS')}
                className={`flex-1 min-h-[44px] px-3 rounded-lg text-xs font-semibold active:scale-[0.97] cursor-pointer ${
                  calendarSubTab === 'RESULTS' ? 'bg-white text-black' : 'text-slate-300'
                }`}
              >
                Resultados ({state.seasonResults.length})
              </button>
            </div>

            {state.round < state.calendar.length && (
              <button
                type="button"
                onClick={onStartRace}
                className="min-h-[44px] px-5 py-2.5 rounded-lg text-white text-sm font-semibold flex items-center justify-center gap-2 active:scale-[0.97] active:opacity-85 cursor-pointer w-full sm:w-auto"
                style={{ backgroundColor: team.primaryColor }}
              >
                <Play className="w-4 h-4 fill-current" />
                Correr Próxima Etapa
              </button>
            )}
          </div>
        </div>

        {calendarSubTab === 'RESULTS' ? (
          <div className="border-t border-white/[0.08] overflow-hidden">
            {state.seasonResults.length === 0 ? (
              <div className="p-8 text-center flex flex-col items-center gap-3">
                <Flag className="w-8 h-8 text-slate-400" />
                <p className="text-sm text-slate-300">Nenhuma corrida disputada nesta temporada ainda.</p>
                {state.round < state.calendar.length && (
                  <button
                    type="button"
                    onClick={onStartRace}
                    className="min-h-[44px] px-5 rounded-lg text-sm font-semibold text-white active:scale-[0.97] cursor-pointer"
                    style={{ backgroundColor: team.primaryColor }}
                  >
                    Correr fim de semana
                  </button>
                )}
              </div>
            ) : (
              <div className="divide-y divide-white/[0.08]">
                {state.seasonResults.map((r) => (
                  <div key={r.round} className="p-4 flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <div className="text-xs text-slate-400">Etapa {r.round} · Grid P{r.gridPos}</div>
                      <div className="font-display text-xl font-bold text-white truncate">{r.gpName}</div>
                      <div className="text-xs text-slate-400 truncate mt-0.5">
                        1º {r.podium[0]?.name} · 2º {r.podium[1]?.name}
                      </div>
                    </div>
                    <div className="text-right shrink-0">
                      <div
                        className="font-mono-num text-xl font-extrabold"
                        style={{ color: r.finishPos <= 3 ? team.primaryColor : '#FFFFFF' }}
                      >
                        {r.dnf ? 'DNF' : `P${r.finishPos}`}
                      </div>
                      <div className="font-mono-num text-xs font-bold text-emerald-400">+{r.points} pts</div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        ) : (
          <div className="border-t border-white/[0.08] overflow-hidden divide-y divide-white/[0.08]">
            {state.calendar.map((cId, idx) => {
              const c = CIRCUITS.find((circ) => circ.id === cId);
              const res = state.seasonResults[idx];
              const isNext = idx === state.round;
              if (!c) return null;
              return (
                <div
                  key={`${cId}_${idx}`}
                  className={`px-4 sm:px-5 py-3.5 flex items-center justify-between gap-3 ${
                    isNext ? 'bg-white/[0.06]' : ''
                  }`}
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <span className="font-mono-num text-xs font-bold text-slate-400 w-8 shrink-0">
                      #{idx + 1}
                    </span>
                    <svg viewBox="0 0 400 260" className="w-12 h-9 shrink-0 opacity-90" aria-hidden="true">
                      <path
                        d={c.svgPath}
                        fill="none"
                        stroke={res || isNext ? team.primaryColor : '#94A3B8'}
                        strokeWidth="18"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      />
                    </svg>
                    <div className="min-w-0">
                      <h3 className="font-display text-xl sm:text-2xl font-bold text-white truncate leading-tight flex items-center gap-2">
                        <span className="truncate">{c.flag} {c.gpName}</span>
                        {isSprintWeekend(state, c.id) && (
                          <span className="text-xs font-sans font-bold px-2 py-0.5 rounded bg-white/[0.08] text-white border border-white/20 shrink-0">
                            SPRINT
                          </span>
                        )}
                      </h3>
                      <p className="text-xs text-slate-400 truncate">
                        {c.name} · {getRaceLaps(c, state.tier)} voltas · Chuva {Math.round(c.rainChance * 100)}%
                      </p>
                    </div>
                  </div>

                  <div className="text-right shrink-0">
                    {res ? (
                      <div>
                        <span className="font-mono-num text-sm font-bold text-white block">
                          {res.dnf ? 'DNF' : `P${res.finishPos}`}
                        </span>
                        <span className="font-mono-num text-xs text-emerald-400">+{res.points} pts</span>
                      </div>
                    ) : isNext ? (
                      <span
                        className="inline-block px-2.5 py-1 rounded-full text-xs font-bold text-white"
                        style={{ backgroundColor: team.primaryColor }}
                      >
                        Próxima
                      </span>
                    ) : (
                      <span className="text-xs text-slate-400">Agendada</span>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    );
  }

  // ==================== CORRIDAS ====================
  if (tab === 'races') {
    return (
      <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-10 pb-6 space-y-6">
        <div className="pb-4 border-b border-white/[0.08] flex flex-wrap items-end justify-between gap-4">
          <div>
            <h2 className="apex-screen-title text-white">
              Resultados {state.year}
            </h2>
            <p className="text-sm font-light text-slate-300 mt-1">
              Desempenho corrida a corrida com grid, chegada e pódio completo.
            </p>
          </div>
          {state.round < state.calendar.length && (
            <button
              type="button"
              onClick={onStartRace}
              className="min-h-[44px] px-5 py-2.5 rounded-lg text-white text-sm font-semibold flex items-center gap-2 active:scale-[0.97] cursor-pointer"
              style={{ backgroundColor: team.primaryColor }}
            >
              <Play className="w-4 h-4 fill-current" />
              Correr Próximo GP
            </button>
          )}
        </div>

        <div className="border-t border-white/[0.08] overflow-hidden">
          {state.seasonResults.length === 0 ? (
            <div className="py-12 px-4 text-center flex flex-col items-center gap-3">
              <Flag className="w-9 h-9 text-slate-400" />
              <p className="text-sm text-slate-300">
                Nenhuma corrida disputada nesta temporada ainda.
              </p>
              {state.round < state.calendar.length && (
                <button
                  type="button"
                  onClick={onStartRace}
                  className="min-h-[44px] px-5 rounded-lg text-white text-sm font-semibold active:scale-[0.97] cursor-pointer"
                  style={{ backgroundColor: team.primaryColor }}
                >
                  Correr fim de semana
                </button>
              )}
            </div>
          ) : (
            <div className="divide-y divide-white/[0.08]">
              {state.seasonResults.map((r) => (
                <div
                  key={r.round}
                  className="px-4 sm:px-5 py-4 flex flex-wrap items-center justify-between gap-4"
                >
                  <div className="min-w-0">
                    <div className="text-xs text-slate-400">Etapa {r.round} · {r.tier}</div>
                    <div className="font-display text-2xl font-bold text-white">{r.gpName}</div>
                    <div className="text-xs text-slate-300 mt-0.5">
                      Pódio: {r.podium.map((p) => `${p.pos}º ${p.name}`).join(' · ')}
                    </div>
                  </div>
                  <div className="flex items-center gap-5 text-right">
                    <div>
                      <span className="text-xs text-slate-400 block">Grid</span>
                      <span className="font-mono-num text-sm font-bold text-slate-200">P{r.gridPos}</span>
                    </div>
                    <div>
                      <span className="text-xs text-slate-400 block">Chegada</span>
                      <span
                        className="font-mono-num text-xl font-extrabold"
                        style={{ color: r.finishPos <= 3 ? team.primaryColor : '#FFFFFF' }}
                      >
                        {r.dnf ? 'DNF' : `P${r.finishPos}`}
                      </span>
                    </div>
                    <div>
                      <span className="text-xs text-slate-400 block">Pontos</span>
                      <span className="font-mono-num text-lg font-bold text-emerald-400">+{r.points}</span>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    );
  }

  // ==================== CLASSIFICAÇÃO ====================
  if (tab === 'standings') {
    return (
      <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-10 pb-6 space-y-6">
        <div className="pb-4 border-b border-white/[0.08] flex flex-wrap items-end justify-between gap-4">
          <div>
            <h2 className="apex-screen-title text-white">
              Classificação {state.tier} · {state.year}
            </h2>
            <p className="text-sm font-light text-slate-300 mt-1">Campeonato de Pilotos e Construtores</p>
          </div>
          <div className="flex p-1 rounded-lg bg-white/5 border border-white/10 w-full sm:w-auto">
            <button
              type="button"
              onClick={() => setStandingsMode('DRIVERS')}
              className={`flex-1 sm:flex-initial min-h-[44px] px-4 rounded-lg text-xs font-semibold active:scale-[0.97] cursor-pointer ${
                standingsMode === 'DRIVERS' ? 'bg-white text-black' : 'text-slate-300'
              }`}
            >
              Pilotos
            </button>
            <button
              type="button"
              onClick={() => setStandingsMode('TEAMS')}
              className={`flex-1 sm:flex-initial min-h-[44px] px-4 rounded-lg text-xs font-semibold active:scale-[0.97] cursor-pointer ${
                standingsMode === 'TEAMS' ? 'bg-white text-black' : 'text-slate-300'
              }`}
            >
              Equipes
            </button>
            <button
              type="button"
              onClick={() => setStandingsMode('GRID')}
              className={`flex-1 sm:flex-initial min-h-[44px] px-4 rounded-lg text-xs font-semibold active:scale-[0.97] cursor-pointer ${
                standingsMode === 'GRID' ? 'bg-white text-black' : 'text-slate-300'
              }`}
            >
              Grid
            </button>
          </div>
        </div>

        <div className="border-t border-white/[0.08] overflow-hidden">
          {standingsMode === 'DRIVERS' ? (
            <div className="divide-y divide-white/[0.08]">
              {driverStandings.map((row, idx) => {
                const isPlayer = row.driver.id === state.player.id;
                return (
                  <div
                    key={row.driver.id}
                    className={`flex items-center justify-between px-4 sm:px-5 py-3.5 gap-3 ${
                      isPlayer ? 'bg-white/[0.08]' : ''
                    }`}
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <span className="font-mono-num text-sm font-bold w-7 text-slate-300 shrink-0">
                        {idx + 1}º
                      </span>
                      <TeamBadge team={row.team} size="sm" />
                      <div className="min-w-0">
                        <div className="text-sm font-semibold text-white truncate">
                          {row.driver.flag} {row.driver.name}{' '}
                          {isPlayer && (
                            <span className="text-xs font-bold" style={{ color: team.primaryColor }}>
                              · VOCÊ
                            </span>
                          )}
                        </div>
                        <div className="text-xs text-slate-400 truncate">
                          #{row.driver.number} · {row.team?.shortName} · Nota {row.driver.rating}
                        </div>
                      </div>
                    </div>
                    <div className="font-display text-2xl font-extrabold text-white tabular-nums shrink-0">
                      {row.points} <span className="text-xs font-sans text-slate-400">pts</span>
                    </div>
                  </div>
                );
              })}
            </div>
          ) : standingsMode === 'TEAMS' ? (
            <div className="divide-y divide-white/[0.08]">
              {teamStandings.map((row, idx) => {
                const isPlayerTeam = row.team.id === team.id;
                return (
                  <div
                    key={row.team.id}
                    className={`flex items-center justify-between px-4 sm:px-5 py-3.5 gap-3 ${
                      isPlayerTeam ? 'bg-white/[0.08]' : ''
                    }`}
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <span className="font-mono-num text-sm font-bold w-7 text-slate-300 shrink-0">
                        {idx + 1}º
                      </span>
                      <TeamBadge team={row.team} size="md" />
                      <div className="min-w-0">
                        <div className="text-sm font-bold text-white truncate">{row.team.name}</div>
                        <div className="text-xs text-slate-400 truncate">
                          {row.team.carModel} · Motor {row.team.engine} · Carro {row.team.carRating}
                        </div>
                      </div>
                    </div>
                    <div className="font-display text-2xl font-extrabold text-white tabular-nums shrink-0">
                      {row.points} <span className="text-xs font-sans text-slate-400">pts</span>
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="divide-y divide-white/[0.08]">
              {state.teams
                .filter((t) => t.tier === state.tier)
                .map((t) => {
                  const tDrivers = t.drivers.map((id) => state.drivers.find((d) => d.id === id)).filter(Boolean);
                  return (
                    <div key={t.id} className={`px-4 sm:px-5 py-4 space-y-2.5 ${t.id === team.id ? 'bg-white/[0.06]' : ''}`}>
                      <div className="flex items-center justify-between gap-3">
                        <div className="flex items-center gap-3 min-w-0">
                          <TeamBadge team={t} size="md" />
                          <div className="min-w-0">
                            <h3 className="font-display text-xl font-bold text-white truncate">{t.name}</h3>
                            <p className="text-xs text-slate-400 truncate">{t.baseFlag} {t.baseCity} · {t.carModel}</p>
                          </div>
                        </div>
                        <span className="font-display text-2xl font-extrabold tabular-nums" style={{ color: t.primaryColor }}>
                          {t.carRating}
                        </span>
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        {tDrivers.map((d) => (
                          <div key={d!.id} className="flex items-center justify-between text-xs px-3 py-2 rounded-lg bg-white/[0.03]">
                            <span className="font-semibold text-white truncate">{d!.flag} {d!.name}</span>
                            <span className="font-mono-num text-slate-300 shrink-0 ml-2">#{d!.number} · Nota {d!.rating}</span>
                          </div>
                        ))}
                      </div>
                    </div>
                  );
                })}
            </div>
          )}
        </div>
      </div>
    );
  }

  // ==================== EQUIPES ====================
  if (tab === 'teams') {
    const tierTeams = state.teams.filter((t) => t.tier === state.tier);
    return (
      <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-10 pb-6 space-y-6">
        <div className="pb-4 border-b border-white/[0.08]">
          <h2 className="apex-screen-title text-white">
            Equipes ({state.tier})
          </h2>
          <p className="text-sm font-light text-slate-300 mt-1">
            Escuderias, chassi e dupla titular da categoria atual.
          </p>
        </div>

        <div className="border-t border-white/[0.08] overflow-hidden divide-y divide-white/[0.08]">
          {tierTeams.map((t) => {
            const tDrivers = t.drivers.map((id) => state.drivers.find((d) => d.id === id)).filter(Boolean);
            const isPlayerTeam = t.id === team.id;
            return (
              <div
                key={t.id}
                className={`px-4 sm:px-5 py-4 space-y-3 ${isPlayerTeam ? 'bg-white/[0.06]' : ''}`}
              >
                <div className="flex items-center justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <TeamBadge team={t} size="md" />
                    <div className="min-w-0">
                      <h3 className="font-display text-2xl font-bold text-white truncate">{t.name}</h3>
                      <p className="text-xs text-slate-400 truncate">
                        {t.baseFlag} {t.baseCity} · {t.carModel}
                      </p>
                    </div>
                  </div>
                  <div className="text-right shrink-0">
                    <span className="text-xs text-slate-400 block">Carro</span>
                    <span className="font-display text-3xl font-extrabold tabular-nums" style={{ color: t.primaryColor }}>
                      {t.carRating}
                    </span>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1">
                  {tDrivers.map((d) => (
                    <div key={d!.id} className="flex items-center justify-between text-sm px-3 py-2 rounded-lg bg-white/[0.03]">
                      <span className="font-semibold text-white truncate">
                        {d!.flag} {d!.name}
                      </span>
                      <span className="text-xs font-mono-num text-slate-300 shrink-0 ml-2">
                        #{d!.number} · {d!.age}a · Nota {d!.rating}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    );
  }

  // ==================== NOTÍCIAS, PERFIL & RIVAL ====================
  if (tab === 'news') {
    const storyline = getSeasonStorylineSnapshot(state, driverStandings);
    const rivalMods = getRivalBehaviorModifiers(state.rival);
    const rivalStageMeta = RIVAL_STAGE_META[rivalMods.stage];

    const matchesFilter = (item: CareerState['newsFeed'][number]) => {
      if (newsFilter === 'ALL') return true;
      const et = item.eventType;
      if (newsFilter === 'CORRIDA') {
        return et === 'corrida' || et === 'vitoria_inesperada' || et === 'abandono' || (!et && item.category === 'Corrida');
      }
      if (newsFilter === 'CAMPEONATO') return et === 'campeonato';
      if (newsFilter === 'CRISES') return et === 'crise' || et === 'sequencia_negativa' || et === 'abandono';
      if (newsFilter === 'MERCADO') return et === 'transferencia' || (!et && item.category === 'Mercado');
      if (newsFilter === 'INTERNA') return et === 'disputa_interna';
      if (newsFilter === 'RIVALIDADE') return et === 'rivalidade';
      return true;
    };

    const uniqueNewsFeed = (() => {
      const seen = new Set<string>();
      return state.newsFeed.filter((item) => {
        if (seen.has(item.id)) return false;
        seen.add(item.id);
        return true;
      });
    })();
    const uniqueRumors = (() => {
      const seen = new Set<string>();
      return (state.activeRumors ?? []).filter((rm) => {
        if (seen.has(rm.id)) return false;
        seen.add(rm.id);
        return true;
      });
    })();

    const filteredNews = uniqueNewsFeed.filter(matchesFilter);
    const leadStory =
      newsFilter === 'ALL'
        ? filteredNews.find((n) => n.severity === 'breaking' || n.highlight) ?? filteredNews[0]
        : null;
    const listNews = leadStory
      ? filteredNews.filter((n) => n.id !== leadStory.id)
      : filteredNews;

    const getEventMeta = (et: NewsEventType | undefined, category: string) => {
      if (et && NEWS_EVENT_META[et]) return NEWS_EVENT_META[et];
      if (category === 'Mercado') return NEWS_EVENT_META.transferencia;
      if (category === 'Corrida') return NEWS_EVENT_META.corrida;
      if (category === 'Regulamento') return NEWS_EVENT_META.regulamento;
      return NEWS_EVENT_META.bastidores;
    };

    return (
      <div className="max-w-[1440px] mx-auto px-3 sm:px-6 pb-6 space-y-4">
        {/* Live Championship Storyline Context Strip */}
        <div className="bg-[#0D1017] border border-white/[0.1] rounded-xl px-4 py-3 grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div className="min-w-0">
            <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
              {storyline.titleHeadline}
            </div>
            <div className="text-sm font-bold text-white truncate mt-0.5 font-mono-num">
              {storyline.titleGapText}
            </div>
          </div>
          <div className="min-w-0 sm:border-l sm:border-white/[0.08] sm:pl-3">
            <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
              Momento &amp; Sequência
            </div>
            <div className="text-sm font-semibold text-slate-100 truncate mt-0.5">
              {storyline.playerStreakText ?? storyline.crisisTeamText ?? `Etapa ${Math.max(1, state.round)} · ${state.tier}`}
            </div>
          </div>
          <div className="min-w-0 sm:border-l sm:border-white/[0.08] sm:pl-3">
            <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
              Rivalidade em Pista
            </div>
            <div className="text-sm font-semibold text-white truncate mt-0.5">
              {state.rival
                ? `${state.rival.name} · ${rivalStageMeta.label}`
                : 'Nenhuma rivalidade ativa'}
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          {/* LEFT: Driver Profile + Evolved Multi-Season Rivalry Dossier */}
          <div className="lg:col-span-4 space-y-4">
            <div className="apex-hero-card p-5 space-y-4">
              <div className="flex items-center gap-4">
                <HelmetSVG helmet={state.player.helmet} number={state.player.number} size={74} />
                <div className="min-w-0">
                  <h3 className="font-display text-2xl font-bold text-white truncate">{state.player.name}</h3>
                  <p className="text-xs text-slate-300">
                    {state.player.flag} {state.player.nationality} · {state.player.age} anos · {state.player.personality}
                  </p>
                  <p className="text-sm font-semibold text-emerald-400 mt-1 font-mono-num">
                    Patrimônio:{' '}
                    {state.player.balance >= 1000
                      ? `US$ ${(state.player.balance / 1000).toFixed(1).replace('.', ',')}M`
                      : `US$ ${state.player.balance.toLocaleString('pt-BR')}k`}
                  </p>
                </div>
              </div>

              {state.rival && (() => {
                const arcChapter = state.rival.arcChapter ?? 'provocacao';
                const arcMeta = RIVAL_ARC_META[arcChapter];
                const seasonsActive = state.rival.seasonsActive ?? 1;
                const streak = state.rival.streakCount ?? 0;
                const streakLabel =
                  streak >= 2 && state.rival.streakHolder
                    ? state.rival.streakHolder === 'player'
                      ? `${streak} seguidas a seu favor`
                      : `${streak} seguidas para o rival`
                    : null;

                return (
                  <div className="p-4 rounded-xl bg-[#0C1018] border border-white/[0.1] space-y-3">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <span
                          className="text-xs font-bold flex items-center gap-1.5"
                          style={{ color: rivalStageMeta.color }}
                        >
                          <Flame className="w-4 h-4 shrink-0" />
                          {state.rival.arcIsProtege ? 'Mentor vs Pupilo' : `Rivalidade ${rivalStageMeta.label}`}
                        </span>
                        <div className="font-display text-2xl font-extrabold text-white leading-tight mt-0.5 truncate">
                          {state.rival.name}
                        </div>
                        <div className="text-[11px] text-slate-400 font-mono-num">
                          Temporada {seasonsActive} · {state.rival.incidents} incidente(s)
                        </div>
                      </div>
                      <div className="text-right shrink-0">
                        <div className="font-mono-num text-base font-extrabold text-white leading-none">
                          {state.rival.intensity}
                          <span className="text-xs text-slate-500 font-semibold">/100</span>
                        </div>
                        <div className="text-[10px] text-slate-500 uppercase tracking-wider mt-0.5">Tensão</div>
                      </div>
                    </div>

                    {/* Intensity bar */}
                    <div className="h-1.5 w-full rounded-full bg-white/[0.08] overflow-hidden">
                      <div
                        className="h-full rounded-full transition-all"
                        style={{
                          width: `${Math.max(4, Math.min(100, state.rival.intensity))}%`,
                          backgroundColor: rivalStageMeta.color,
                        }}
                      />
                    </div>

                    {/* H2H + Streak */}
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="font-mono-num font-bold text-slate-100">
                        H2H: Você {state.rival.playerWinsH2H} x {state.rival.rivalWinsH2H}
                      </span>
                      {streakLabel && (
                        <span
                          className={`font-semibold text-[11px] ${
                            state.rival.streakHolder === 'player' ? 'text-emerald-400' : 'text-amber-300'
                          }`}
                        >
                          {streakLabel}
                        </span>
                      )}
                    </div>

                    {/* Active On-Track Behavior Impact */}
                    {rivalMods.summaryTags.length > 0 && (
                      <div className="pt-2 border-t border-white/[0.07] space-y-1">
                        <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-500">
                          Efeito real no comportamento em pista
                        </div>
                        <div className="text-xs font-mono-num text-slate-200 leading-relaxed">
                          {rivalMods.summaryTags.join(' · ')}
                        </div>
                      </div>
                    )}

                    {/* Current Narrative Arc */}
                    <div className="pt-2 border-t border-white/[0.07] space-y-1">
                      <div className="text-xs font-bold" style={{ color: arcMeta.color }}>
                        {arcMeta.label}
                      </div>
                      <p className="text-xs text-slate-400 leading-snug">{arcMeta.shortDesc}</p>
                      <p className="text-xs italic text-slate-200 pt-1">“{state.rival.lastQuote}”</p>
                    </div>

                    {state.rival.arcResolution && (
                      <div
                        className={`px-3 py-1.5 rounded-lg text-xs font-bold ${
                          state.rival.arcResolution === 'respeito'
                            ? 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/30'
                            : 'bg-red-500/15 text-red-200 border border-red-500/30'
                        }`}
                      >
                        {state.rival.arcResolution === 'respeito'
                          ? 'Desfecho: Respeito Mútuo (+5 Moral perm.)'
                          : 'Desfecho: Guerra Declarada (+Pop. / Duelos intensos)'}
                      </div>
                    )}

                    {arcChapter === 'desfecho' && !state.rival.arcResolution && onResolveRivalArc && (
                      <div className="pt-2 space-y-2 border-t border-white/10">
                        <span className="text-xs font-semibold text-white block">Escolha o desfecho do arco:</span>
                        <button
                          type="button"
                          onClick={() => onResolveRivalArc('respeito')}
                          className="w-full min-h-[44px] px-3 rounded-lg bg-emerald-500/20 hover:bg-emerald-500/30 border border-emerald-500/40 text-xs font-bold text-emerald-200 active:scale-[0.97] cursor-pointer"
                        >
                          Respeito Mútuo (+5 Moral perm.)
                        </button>
                        <button
                          type="button"
                          onClick={() => onResolveRivalArc('guerra')}
                          className="w-full min-h-[44px] px-3 rounded-lg bg-red-600/20 hover:bg-red-600/30 border border-red-500/40 text-xs font-bold text-red-200 active:scale-[0.97] cursor-pointer"
                        >
                          Guerra Declarada (+Pop. / Duelos)
                        </button>
                      </div>
                    )}

                    {/* Multi-season Rivalry History */}
                    {state.rival.history && state.rival.history.length > 0 && (
                      <div className="pt-2 border-t border-white/[0.07] space-y-1.5">
                        <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-500">
                          Histórico de temporadas
                        </div>
                        <div className="space-y-1">
                          {state.rival.history.slice(-3).reverse().map((h) => (
                            <div
                              key={`${h.year}-${h.tier}`}
                              className="flex items-center justify-between gap-2 text-[11px] font-mono-num text-slate-300"
                            >
                              <span>
                                {h.year} · {h.tier}
                              </span>
                              <span className="font-bold text-white">
                                {h.playerWins}x{h.rivalWins}
                                {h.resolution ? ` · ${h.resolution === 'guerra' ? 'Guerra' : 'Respeito'}` : ''}
                              </span>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                );
              })()}
            </div>

            <div className="pt-4 border-t border-white/[0.09]">
              <h4 className="text-xs font-medium text-slate-400 mb-3">
                Atributos do Piloto
              </h4>
              <div className="grid grid-cols-2 gap-2.5">
                {(
                  [
                    ['reputacao', 'Reputação', `${state.player.stats.reputacao}`],
                    ['popularidade', 'Popularidade', `${state.player.stats.popularidade ?? 30}`],
                    ['moral', 'Moral', `${state.player.stats.moral}%`],
                    ['confiancaEngenheiro', 'Engenheiro', `${state.player.stats.confiancaEngenheiro}%`],
                    ['relacaoEquipe', 'Equipe', `${state.player.stats.relacaoEquipe}%`],
                    ['formaFisica', 'Físico', `${state.player.stats.formaFisica}%`],
                    ['foco', 'Foco', `${state.player.stats.foco}%`],
                  ] as const
                ).map(([key, label, val]) => (
                  <div key={key} className="p-2.5 rounded-lg bg-white/[0.03]" title={STAT_TOOLTIPS[key]}>
                    <span className="text-xs text-slate-400 block">{label}</span>
                    <span className="font-mono-num text-sm font-bold text-white">{val}</span>
                  </div>
                ))}
              </div>
            </div>

            <div className="pt-4 border-t border-white/[0.09]">
              <h4 className="text-xs font-medium text-slate-400 mb-3">
                Traços &amp; Perks Desbloqueados
              </h4>
              <div className="divide-y divide-white/[0.08]">
                {state.player.traits.map((tr) => (
                  <div key={tr} className="py-2.5 first:pt-0 last:pb-0">
                    <div className="text-sm font-bold text-white">{tr}</div>
                    <div className="text-xs text-slate-300 mt-0.5">
                      {TRAIT_DESCRIPTIONS[tr] ?? 'Traço especial de carreira.'}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* RIGHT: Dynamic Press Newsroom + Transfer Rumors */}
          <div className="lg:col-span-8 space-y-5">
            <div>
              <div className="flex flex-wrap items-center justify-between gap-3 mb-3">
                <div className="flex items-center gap-2.5">
                  <Newspaper className="w-5 h-5" style={{ color: team.primaryColor }} />
                  <h2 className="font-display text-3xl font-extrabold text-white tracking-tight">
                    Imprensa do Paddock
                  </h2>
                </div>
                <span className="text-xs font-mono-num text-slate-400">
                  {filteredNews.length} matéria(s)
                </span>
              </div>

              {/* Filter Chips */}
              <div className="flex items-center gap-1.5 overflow-x-auto pb-2 mb-3">
                {(
                  [
                    ['ALL', 'Todas'],
                    ['CORRIDA', 'Corridas'],
                    ['CAMPEONATO', 'Título'],
                    ['CRISES', 'Crises & DNFs'],
                    ['INTERNA', 'Interna'],
                    ['RIVALIDADE', 'Rivalidade'],
                    ['MERCADO', 'Mercado'],
                  ] as const
                ).map(([id, label]) => {
                  const active = newsFilter === id;
                  return (
                    <button
                      key={id}
                      type="button"
                      onClick={() => setNewsFilter(id)}
                      className={`min-h-[38px] px-3 rounded-lg text-xs font-bold whitespace-nowrap cursor-pointer transition-colors shrink-0 ${
                        active
                          ? 'bg-white text-[#08090C]'
                          : 'bg-white/[0.05] text-slate-300 hover:bg-white/[0.1] hover:text-white'
                      }`}
                    >
                      {label}
                    </button>
                  );
                })}
              </div>

              {filteredNews.length === 0 ? (
                <div className="py-12 rounded-xl bg-[#0D1017] border border-white/[0.08] text-center flex flex-col items-center gap-3 px-4">
                  <Newspaper className="w-8 h-8 text-slate-500" />
                  <p className="text-sm text-slate-300">
                    {newsFilter === 'ALL'
                      ? 'Nenhuma manchete registrada no paddock ainda.'
                      : 'Nenhuma notícia nesta categoria até agora.'}
                  </p>
                  {newsFilter === 'ALL' ? (
                    <button
                      type="button"
                      onClick={onStartRace}
                      className="min-h-[44px] px-5 rounded-lg text-sm font-semibold text-white active:scale-[0.97] cursor-pointer"
                      style={{ backgroundColor: team.primaryColor }}
                    >
                      Correr fim de semana
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setNewsFilter('ALL')}
                      className="min-h-[40px] px-4 rounded-lg bg-white/10 text-xs font-bold text-white cursor-pointer"
                    >
                      Ver todas as notícias
                    </button>
                  )}
                </div>
              ) : (
                <div className="space-y-3">
                  {/* Lead Story Card */}
                  {leadStory && (() => {
                    const meta = getEventMeta(leadStory.eventType, leadStory.category);
                    return (
                      <article className="bg-[#121621] border border-white/[0.14] rounded-xl p-4 sm:p-5 relative overflow-hidden">
                        <span
                          className="absolute left-0 inset-y-0 w-1.5"
                          style={{ backgroundColor: meta.accent }}
                          aria-hidden="true"
                        />
                        <div className="pl-2 space-y-2">
                          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                            <div className="flex items-center gap-2">
                              <span
                                className="font-display text-xs font-extrabold uppercase tracking-wider"
                                style={{ color: meta.accent }}
                              >
                                {meta.label}
                              </span>
                              <span className="text-slate-600">·</span>
                              <span className="text-slate-400 font-medium">
                                {leadStory.outlet ?? 'Diário do Paddock'}
                              </span>
                            </div>
                            <span className="font-mono-num text-slate-400">{leadStory.dateLabel}</span>
                          </div>
                          <h3 className="font-display text-2xl sm:text-3xl font-extrabold text-white leading-tight">
                            {leadStory.headline}
                          </h3>
                          <p className="text-sm text-slate-200 leading-relaxed">{leadStory.summary}</p>
                        </div>
                      </article>
                    );
                  })()}

                  {/* Article List */}
                  <div className="bg-[#0D1017] border border-white/[0.09] rounded-xl divide-y divide-white/[0.07] max-h-[620px] overflow-y-auto">
                    {listNews.map((item) => {
                      const meta = getEventMeta(item.eventType, item.category);
                      return (
                        <article
                          key={item.id}
                          className="p-3.5 sm:p-4 relative hover:bg-white/[0.025] transition-colors"
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2 text-xs mb-1">
                            <div className="flex items-center gap-2 min-w-0">
                              <span
                                className="w-2 h-2 rounded-full shrink-0"
                                style={{ backgroundColor: meta.accent }}
                                aria-hidden="true"
                              />
                              <span
                                className="font-display text-xs font-extrabold uppercase tracking-wider whitespace-nowrap"
                                style={{ color: meta.accent }}
                              >
                                {meta.label}
                              </span>
                              {item.outlet && (
                                <>
                                  <span className="text-slate-600">·</span>
                                  <span className="text-slate-400 truncate">{item.outlet}</span>
                                </>
                              )}
                            </div>
                            <span className="font-mono-num text-slate-500 whitespace-nowrap">
                              {item.dateLabel}
                            </span>
                          </div>
                          <h3 className="text-base font-bold text-white leading-snug">{item.headline}</h3>
                          <p className="text-sm text-slate-300 mt-1 leading-relaxed">{item.summary}</p>
                        </article>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>

            {uniqueRumors.length > 0 && (
              <div className="pt-4 border-t border-white/[0.09]">
                <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-400 mb-3">
                  Rumores de Transferência ({uniqueRumors.length})
                </h3>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  {uniqueRumors.map((rm) => {
                    const kindLabel =
                      rm.kind === 'player_interest'
                        ? 'Interesse em você'
                        : rm.kind === 'veteran_retire'
                          ? 'Aposentadoria'
                          : rm.kind === 'midseason_swap'
                            ? 'Troca no meio da temporada'
                            : rm.kind === 'bidding_war'
                              ? 'Disputa entre equipes'
                              : rm.kind === 'academy_promo'
                                ? 'Promoção de academia'
                                : rm.kind === 'hot_seat'
                                  ? 'Assento em risco'
                                  : 'Mercado IA';
                    return (
                      <div key={rm.id} className="p-3.5 rounded-xl bg-[#0D1017] border border-white/[0.09]">
                        <div className="flex items-center justify-between gap-2 text-xs mb-1">
                          <span className="font-semibold text-purple-300">{kindLabel}</span>
                          <span className="text-slate-400 font-mono-num">
                            {typeof rm.confidencePct === 'number' ? `${rm.confidencePct}% · ` : ''}
                            <span className="capitalize">{rm.status}</span>
                          </span>
                        </div>
                        <div className="text-sm font-bold text-white leading-snug">{rm.headline}</div>
                        <p className="text-xs text-slate-300 mt-1 leading-relaxed">{rm.summary}</p>
                        {rm.reason && (
                          <p className="text-[11px] text-slate-400 mt-1.5 leading-snug border-t border-white/[0.06] pt-1.5">
                            Motivo: {rm.reason}
                          </p>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    );
  }

  // ==================== P&D DO CARRO & FÁBRICA ====================
  if (tab === 'rd') {
    const expenseCosts = getPersonalExpenseCosts(state.player.salary);
    const roundKey = `${state.year}_${state.round}`;
    const trainingUsed = state.extraTrainingRoundKey === roundKey;
    const formatMoneyK = (k: number) =>
      k >= 1000 ? `US$ ${(k / 1000).toFixed(2).replace('.', ',')}M` : `US$ ${k.toLocaleString('pt-BR')}k`;

    return (
      <div className="max-w-[1440px] mx-auto px-3 sm:px-6 pb-6 space-y-5">
        {onStartComponentDev && onRushOrder && onCancelOrder ? (
          <CarDevelopmentView
            state={state}
            onStartComponentDev={onStartComponentDev}
            onRushOrder={onRushOrder}
            onCancelOrder={onCancelOrder}
            onInvestDepartment={onInvestDepartment}
            onRevertCorrelation={onRevertCorrelation}
            onReworkCorrelation={onReworkCorrelation}
            onSetNextGenFocus={onSetNextGenFocus}
            onInvestNextGen={onInvestNextGen}
          />
        ) : (
          <div className="apex-hero-card p-5 sm:p-6">
            <div className="flex flex-wrap items-center justify-between gap-4 mb-5">
              <div>
                <h2 className="font-display text-3xl font-extrabold text-white">
                  Centro de P&amp;D · {team.carModel}
                </h2>
                <p className="text-sm text-slate-300 mt-0.5">
                  Invista Pontos de Recurso ganhos a cada corrida para evoluir o carro (custo sobe conforme o nível do ramo).
                </p>
              </div>
              <div className="px-4 py-2.5 rounded-xl bg-white/[0.06] border border-white/15">
                <span className="text-xs text-slate-400 block">Pontos de Recurso</span>
                <span className="font-display text-3xl font-extrabold text-white font-mono-num">
                  {state.resourcePoints} PR
                </span>
              </div>
            </div>
            <div className="flex flex-wrap gap-2.5 mb-5">
              <button
                type="button"
                onClick={() => setRiskyUpgrade((r) => !r)}
                className={`min-h-[44px] px-4 py-2 rounded-lg text-xs font-semibold border active:scale-[0.97] cursor-pointer ${
                  riskyUpgrade ? 'bg-white/[0.08] border-white/20 text-white' : 'bg-white/[0.04] border-white/10 text-slate-300'
                }`}
              >
                {riskyUpgrade ? 'Peça arriscada (+3 pts · 60% · +30 PR)' : 'Peça segura (+2 pts · 95%)'}
              </button>
              <button
                type="button"
                onClick={() => setShareUpgrade((s) => !s)}
                className={`min-h-[44px] px-4 py-2 rounded-lg text-xs font-semibold border active:scale-[0.97] cursor-pointer ${
                  shareUpgrade ? 'bg-white/15 border-white/30 text-white' : 'bg-white/[0.04] border-white/10 text-slate-300'
                }`}
              >
                {shareUpgrade ? 'Compartilhar peça (+4 Relação)' : 'Peça exclusiva (−8 Relação)'}
              </button>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {([
                { key: 'aero', label: 'Aerodinâmica', desc: 'Aumenta aderência em curvas de média e alta velocidade.' },
                { key: 'motor', label: 'Motor & ERS', desc: 'Mais potência em retas e eficiência de bateria.' },
                { key: 'chassi', label: 'Chassi & Suspensão', desc: 'Equilíbrio em zebras e pistas onduladas.' },
                { key: 'confiabilidade', label: 'Confiabilidade', desc: 'Reduz chance de abandonos mecânicos.' },
                { key: 'pneus', label: 'Gestão Térmica de Pneus', desc: 'Menor degradação de borracha ao longo do stint.' },
              ] as { key: keyof CarUpgrades; label: string; desc: string }[]).map((b) => {
                const { cost, effectiveVal: val } = getCarUpgradeCost(state, b.key, riskyUpgrade);
                const canAfford = state.resourcePoints >= cost && val < 99;
                return (
                  <div key={b.key} className="p-4 rounded-xl bg-white/[0.03] border border-white/10 flex flex-col justify-between">
                    <div>
                      <div className="flex items-center justify-between mb-1.5">
                        <span className="text-base font-semibold text-white">{b.label}</span>
                        <span className="font-mono-num font-bold text-lg" style={{ color: team.primaryColor }}>
                          {val}/99
                        </span>
                      </div>
                      <div className="h-2 rounded-full bg-white/10 overflow-hidden mb-3">
                        <div className="h-full rounded-full" style={{ width: `${val}%`, backgroundColor: team.primaryColor }} />
                      </div>
                      <p className="text-sm text-slate-300">{b.desc}</p>
                    </div>
                    <button
                      type="button"
                      disabled={!canAfford}
                      onClick={() => onUpgradeCar(b.key, riskyUpgrade, shareUpgrade)}
                      className="mt-4 w-full min-h-[44px] py-2.5 px-4 rounded-lg bg-white/10 hover:bg-white/20 active:scale-[0.97] disabled:opacity-40 text-xs font-semibold text-white cursor-pointer"
                    >
                      {val >= 99 ? 'Nível Máximo' : `Desenvolver (${cost} PR)`}
                    </button>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* Equipe Pessoal (toggle automático) & Treino Privado (custo de oportunidade) */}
        <div className="apex-card p-5 sm:p-6">
          <div className="flex flex-wrap items-center justify-between gap-4 mb-4">
            <div>
              <h3 className="font-display text-2xl font-bold text-white">Equipe Pessoal &amp; Treino Privado</h3>
              <p className="text-sm text-slate-300">
                Automatize fisioterapeuta e engenheiro pessoal ou faça um treino extra com custo de oportunidade.
              </p>
            </div>
            <div className="px-4 py-2 rounded-xl bg-white/[0.06] border border-white/15">
              <span className="text-xs text-slate-400 block">Seu Saldo</span>
              <span className="font-mono-num text-lg font-bold text-emerald-400">
                {formatMoneyK(state.player.balance)}
              </span>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="p-4 rounded-xl bg-white/[0.03] border border-white/10 flex flex-col justify-between gap-3">
              <div>
                <div className="flex items-center justify-between mb-1">
                  <span className="text-base font-bold text-white">Equipe pessoal ativa</span>
                  <span className={`text-xs font-bold ${state.personalStaffAuto ? 'text-emerald-300' : 'text-slate-400'}`}>
                    {state.personalStaffAuto ? 'Automática ON' : 'OFF'}
                  </span>
                </div>
                <p className="text-sm text-slate-300">
                  Mantém Fisioterapeuta (+3 recuperação/GP) e Engenheiro Pessoal (auxílio de estratégia e feedback técnico) renovados automaticamente sem precisar comprar toda temporada ({formatMoneyK(expenseCosts.personalPhysio + expenseCosts.personalEngineer)}/ano se houver saldo).
                </p>
              </div>
              {onTogglePersonalStaff ? (
                <button
                  type="button"
                  onClick={onTogglePersonalStaff}
                  className={`w-full min-h-[44px] py-2.5 px-4 rounded-lg text-xs font-semibold active:scale-[0.97] cursor-pointer ${
                    state.personalStaffAuto
                      ? 'bg-emerald-500/20 border border-emerald-500/40 text-emerald-200'
                      : 'bg-white/10 hover:bg-white/20 text-white'
                  }`}
                >
                  {state.personalStaffAuto ? 'Desativar renovação automática' : 'Ativar equipe pessoal'}
                </button>
              ) : (
                <div className="flex gap-2">
                  <button
                    type="button"
                    disabled={Boolean(state.hasPersonalPhysio) || state.player.balance < expenseCosts.personalPhysio}
                    onClick={onHirePersonalPhysio}
                    className="flex-1 min-h-[44px] px-3 rounded-lg bg-white/10 disabled:opacity-40 text-xs font-semibold text-white cursor-pointer"
                  >
                    {state.hasPersonalPhysio ? 'Fisio ativo' : 'Fisio'}
                  </button>
                  <button
                    type="button"
                    disabled={Boolean(state.hasPersonalEngineer) || state.player.balance < expenseCosts.personalEngineer}
                    onClick={onHirePersonalEngineer}
                    className="flex-1 min-h-[44px] px-3 rounded-lg bg-white/10 disabled:opacity-40 text-xs font-semibold text-white cursor-pointer"
                  >
                    {state.hasPersonalEngineer ? 'Eng. ativo' : 'Eng.'}
                  </button>
                </div>
              )}
            </div>

            <div className="p-4 rounded-xl bg-white/[0.03] border border-white/10 flex flex-col justify-between gap-3">
              <div>
                <div className="flex items-center justify-between mb-1">
                  <span className="text-base font-bold text-white">Treino Extra (Simulador)</span>
                  <span className="text-xs font-mono-num font-bold text-emerald-300">
                    +{EXTRA_TRAINING_XP} XP · −{EXTRA_TRAINING_FITNESS_COST} Físico
                  </span>
                </div>
                <p className="text-sm text-slate-300">
                  Custa <strong>{formatMoneyK(expenseCosts.extraTraining)}</strong> (4% do salário), ganha <strong>+{EXTRA_TRAINING_XP} XP</strong> e perde <strong>{EXTRA_TRAINING_FITNESS_COST} de forma</strong> que não recupera antes da próxima corrida.
                </p>
              </div>
              <button
                type="button"
                disabled={trainingUsed || state.player.balance < expenseCosts.extraTraining}
                onClick={onBuyExtraTraining}
                className="w-full min-h-[44px] py-2.5 px-4 rounded-lg bg-white/10 hover:bg-white/20 active:scale-[0.97] disabled:opacity-40 text-xs font-semibold text-white cursor-pointer"
              >
                {trainingUsed
                  ? 'Já realizado nesta etapa'
                  : state.player.balance < expenseCosts.extraTraining
                    ? `Saldo insuficiente (${formatMoneyK(expenseCosts.extraTraining)})`
                    : `Treinar (+${EXTRA_TRAINING_XP} XP / −${EXTRA_TRAINING_FITNESS_COST} Físico / ${formatMoneyK(expenseCosts.extraTraining)})`}
              </button>
            </div>
          </div>
        </div>

        {/* Facilities & Staff */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-8 pt-2">
          <div className="pt-4 border-t border-white/[0.09]">
            <div className="flex items-center gap-2 mb-4">
              <Building className="w-5 h-5 text-slate-300" />
              <h3 className="font-display text-2xl font-medium text-white">Instalações da Sede</h3>
            </div>
            <div className="divide-y divide-white/[0.08]">
              {(
                [
                  ['simulador', 'Simulador de Corrida', 'Custo: nível × 8% do salário anual. Eleva preparo e feedback técnico.'],
                  ['tunelVento', 'Túnel de Vento', 'Melhora a taxa de sucesso de P&D arriscado em Aerodinâmica.'],
                  ['academia', 'Academia & Fisiologia', 'Acelera recuperação da forma física entre etapas.'],
                ] as const
              ).map(([key, title, desc]) => {
                const lvl = team.facilities[key];
                const cost = getFacilityUpgradeCost(state.player.salary, lvl);
                return (
                  <div key={key} className="py-3.5 first:pt-0 last:pb-0 flex flex-wrap sm:flex-nowrap items-center justify-between gap-3">
                    <div>
                      <div className="text-sm font-semibold text-white">
                        {title} <span className="text-xs text-slate-400">· Nível {lvl}/5</span>
                      </div>
                      <div className="text-xs text-slate-300 mt-0.5">{desc}</div>
                    </div>
                    <button
                      type="button"
                      disabled={lvl >= 5 || state.player.balance < cost}
                      onClick={() => onUpgradeFacility(key)}
                      className="min-h-[44px] px-4 py-2 rounded-lg bg-white/10 hover:bg-white/20 active:scale-[0.97] disabled:opacity-40 text-xs font-semibold text-white shrink-0 cursor-pointer"
                    >
                      {lvl >= 5 ? 'Máximo' : `Melhorar (${formatMoneyK(cost)})`}
                    </button>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="pt-4 border-t border-white/[0.09]">
            <div className="flex items-center gap-2 mb-4">
              <Users className="w-5 h-5 text-slate-300" />
              <h3 className="font-display text-2xl font-medium text-white">Corpo Técnico (Staff)</h3>
            </div>
            <div className="divide-y divide-white/[0.08]">
              {team.staff.map((st) => (
                <div key={st.role} className="py-3.5 first:pt-0 last:pb-0 flex items-center justify-between gap-3">
                  <div>
                    <div className="text-xs text-slate-400">{st.role}</div>
                    <div className="text-base font-bold text-white">{st.name}</div>
                    <div className="text-xs text-emerald-400">{st.trait}</div>
                  </div>
                  <div className="text-right">
                    <div className="font-display text-2xl font-extrabold text-white tabular-nums">{st.rating}</div>
                    <div className="text-xs text-slate-400">Moral {st.morale}%</div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    );
  }

  // ==================== ÁRVORE DE HABILIDADES ====================
  if (tab === 'skills') {
    const tierCap = getTierSkillCap(state.tier);
    const avgXpPerRace = getExpectedXpPerRace(state);
    return (
      <div className="max-w-[1440px] mx-auto px-3 sm:px-6 pb-6 space-y-4">
        <div className="apex-hero-card p-5 sm:p-6 flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="font-display text-3xl sm:text-4xl font-medium text-white">Árvore de Habilidades</h2>
            <p className="text-sm font-light text-slate-300 mt-1">
              Teto na categoria {state.tier}: <strong className="text-white font-medium">Nv. {tierCap}/10</strong> · Ritmo atual: <strong className="text-white font-medium">~{avgXpPerRace} XP/corrida</strong> · Traço especial no Nv. 7.
            </p>
          </div>
          <div className="px-4 py-2.5 rounded-lg bg-white/[0.05]">
            <span className="text-xs text-slate-400 block">XP Acumulado</span>
            <span className="font-display text-3xl font-medium font-mono-num text-white">
              {state.player.xp.toLocaleString('pt-BR')} XP
            </span>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {SKILL_TREE.map((sk) => {
            const lvl = state.player.skills[sk.key];
            const cost = getSkillUpgradeCost(lvl, state.player.skills);
            const cappedByTier = lvl >= tierCap && lvl < 10;
            const canUpgrade = lvl < tierCap && lvl < 10 && state.player.xp >= cost;
            const xpMissing = Math.max(0, cost - state.player.xp);
            const racesNeeded = Math.max(1, Math.ceil(xpMissing / avgXpPerRace));
            return (
              <div key={sk.key} className="apex-card p-5 flex flex-col justify-between">
                <div>
                  <div className="flex items-center justify-between mb-2">
                    <h3 className="text-base font-semibold text-white">{sk.label}</h3>
                    <span className="font-mono-num text-base font-bold" style={{ color: team.primaryColor }}>
                      Nv. {lvl}/10
                    </span>
                  </div>
                  <div className="grid grid-cols-10 gap-1 mb-3">
                    {Array.from({ length: 10 }, (_, i) => (
                      <div
                        key={i}
                        className="h-1.5 rounded-full"
                        style={{
                          backgroundColor:
                            i < lvl
                              ? team.primaryColor
                              : i >= tierCap
                                ? 'rgba(255,255,255,0.04)'
                                : 'rgba(255,255,255,0.14)',
                        }}
                      />
                    ))}
                  </div>
                  <p className="text-sm text-slate-300">{sk.shortDesc}</p>
                  <p className="text-xs text-emerald-400 mt-1.5">{sk.effectText}</p>
                  <p className="text-xs text-slate-200 mt-1">
                    <span style={{ color: team.primaryColor }} className="font-semibold">Nv. 7:</span> "{sk.unlockTraitAt7}"
                  </p>
                  {!cappedByTier && lvl < 10 && !canUpgrade && (
                    <p className="text-xs text-slate-400 mt-2 font-mono-num">
                      Faltam ~{racesNeeded} {racesNeeded === 1 ? 'corrida' : 'corridas'} pra esse upgrade ({xpMissing} XP)
                    </p>
                  )}
                </div>

                <button
                  type="button"
                  disabled={!canUpgrade}
                  onClick={() => onUpgradeSkill(sk.key)}
                  className="mt-4 w-full min-h-[44px] py-2.5 px-4 rounded-lg bg-white/10 hover:bg-white/20 active:scale-[0.97] disabled:opacity-40 text-xs font-semibold text-white cursor-pointer"
                >
                  {lvl >= 10
                    ? 'Nível Máximo'
                    : cappedByTier
                      ? `Máx. da categoria (Nv. ${tierCap})`
                      : `Treinar (${cost} XP)`}
                </button>
              </div>
            );
          })}
        </div>
      </div>
    );
  }

  // ==================== CONQUISTAS ====================
  if (tab === 'achievements') {
    const unlockedSet = new Set(state.unlockedAchievements);
    const list =
      achFilter === 'DESBLOQUEADOS'
        ? ACHIEVEMENTS.filter((a) => unlockedSet.has(a.id))
        : ACHIEVEMENTS;

    return (
      <div className="max-w-[1440px] mx-auto px-3 sm:px-6 pb-6 space-y-4">
        <div className="apex-hero-card p-5 flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="font-display text-3xl font-extrabold text-white">
              Troféus &amp; Conquistas ({state.unlockedAchievements.length}/{ACHIEVEMENTS.length})
            </h2>
            <p className="text-sm text-slate-300 mt-0.5">Cada conquista concede XP extra e Popularidade.</p>
          </div>
          <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto">
            {onNavigate && (
              <button
                type="button"
                onClick={() => onNavigate('trophies')}
                className="min-h-[44px] px-4 rounded-lg text-xs font-semibold text-white active:scale-[0.97] cursor-pointer"
                style={{ backgroundColor: team.primaryColor }}
              >
                Abrir Sala de Troféus
              </button>
            )}
            <div className="flex p-1 rounded-lg bg-white/5 border border-white/10 flex-1 sm:flex-initial">
            {(['TODOS', 'DESBLOQUEADOS'] as const).map((f) => (
              <button
                key={f}
                type="button"
                onClick={() => setAchFilter(f)}
                className={`flex-1 sm:flex-initial min-h-[44px] px-4 rounded-lg text-xs font-semibold active:scale-[0.97] cursor-pointer ${
                  achFilter === f ? 'bg-white text-black' : 'text-slate-300'
                }`}
              >
                {f === 'TODOS' ? 'Todos' : 'Desbloqueados'}
              </button>
            ))}
            </div>
          </div>
        </div>

        <div className="border-t border-white/[0.08] overflow-hidden">
          {list.length === 0 ? (
            <div className="py-12 px-4 text-center flex flex-col items-center gap-3">
              <Trophy className="w-9 h-9 text-slate-400" />
              <p className="text-sm text-slate-300">
                Nenhuma conquista desbloqueada ainda. Complete corridas, poles e vitórias para conquistar troféus!
              </p>
              <button
                type="button"
                onClick={() => setAchFilter('TODOS')}
                className="min-h-[44px] px-5 rounded-lg bg-white/10 hover:bg-white/20 active:scale-[0.97] text-xs font-semibold text-white cursor-pointer"
              >
                Ver todas as conquistas
              </button>
            </div>
          ) : (
            <div className="divide-y divide-white/[0.08]">
              {list.map((ach) => {
                const unlocked = unlockedSet.has(ach.id);
                return (
                  <div
                    key={ach.id}
                    className={`px-4 sm:px-5 py-3.5 flex items-start justify-between gap-4 ${
                      unlocked ? 'bg-white/[0.04]' : 'opacity-65'
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 text-xs text-slate-400">
                        <span className="uppercase font-semibold">{ach.category}</span>
                        <span aria-hidden="true">·</span>
                        <span className="text-emerald-400 font-semibold">
                          +{ach.xpReward} XP · +{ach.fameReward} Pop.
                        </span>
                      </div>
                      <h4 className="text-base font-bold text-white mt-0.5">{ach.title}</h4>
                      <p className="text-sm text-slate-300 mt-0.5">{ach.description}</p>
                    </div>
                    <div className="shrink-0 pt-1">
                      {unlocked ? (
                        <Trophy className="w-5 h-5" style={{ color: team.primaryColor }} aria-label="Desbloqueada" />
                      ) : (
                        <Lock className="w-5 h-5 text-slate-400" aria-label="Bloqueada" />
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    );
  }

  // ==================== MODO DONO DE EQUIPE ====================
  const f1Teams = state.teams.filter((t) => t.tier === 'F1');
  const ownedTeam = state.teams.find((t) => t.id === state.player.ownedTeamId);
  const f1Candidates = state.drivers
    .filter(
      (d) =>
        d.tier === 'F1' &&
        !d.retired &&
        !d.isFreeAgent &&
        !d.isPlayer &&
        Boolean(d.teamId) &&
        !(ownedTeam?.drivers.includes(d.id))
    )
    .sort((a, b) => b.rating - a.rating)
    .slice(0, 12);

  return (
    <div className="max-w-[1440px] mx-auto px-3 sm:px-6 pb-6">
      <div className="apex-hero-card p-5 sm:p-8">
        <div className="flex items-center gap-2.5 mb-2">
          <Briefcase className="w-5 h-5" style={{ color: team.primaryColor }} />
          <span className="text-xs font-medium" style={{ color: team.primaryColor }}>
            Modo Especial Pós-Título F1
          </span>
        </div>
        <h2 className="font-display text-3xl sm:text-4xl font-medium text-white mb-2">Modo Dono de Equipe</h2>

        {!state.player.isOwnerModeUnlocked ? (
          <div className="p-6 rounded-xl bg-white/[0.03] border border-white/10 text-center my-4 flex flex-col items-center gap-2">
            <Lock className="w-8 h-8 text-slate-400 mb-1" />
            <h3 className="text-lg font-bold text-white">Bloqueado</h3>
            <p className="text-sm text-slate-300 max-w-md mx-auto">
              Conquiste um Campeonato Mundial de Fórmula 1 para desbloquear o controle executivo de uma escuderia.
            </p>
            <button
              type="button"
              onClick={onStartRace}
              className="mt-2 min-h-[44px] px-5 rounded-lg text-sm font-semibold text-white active:scale-[0.97] cursor-pointer"
              style={{ backgroundColor: team.primaryColor }}
            >
              Continuar Temporada
            </button>
          </div>
        ) : !ownedTeam ? (
          <div>
            <p className="text-sm text-slate-300 mb-5">
              Como Campeão Mundial, você pode assumir o comando administrativo de uma equipe da F1! Escolha qual escuderia gerenciar:
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              {f1Teams.map((ft) => (
                <button
                  key={ft.id}
                  type="button"
                  onClick={() => onActivateOwnerMode(ft.id)}
                  className="min-h-[68px] p-4 rounded-xl bg-white/[0.04] hover:bg-white/[0.1] active:scale-[0.98] border border-white/15 text-left cursor-pointer"
                >
                  <div className="flex items-center gap-3">
                    <TeamBadge team={ft} size="md" />
                    <div>
                      <div className="font-bold text-white text-sm">{ft.name}</div>
                      <div className="text-xs text-slate-300">Orçamento ${ft.budget}M · Carro {ft.carRating}</div>
                    </div>
                  </div>
                </button>
              ))}
            </div>
          </div>
        ) : (
          <div className="space-y-6">
            <div className="p-5 rounded-xl bg-white/[0.04] border border-white/15 flex flex-wrap items-center justify-between gap-4">
              <div className="flex items-center gap-3">
                <TeamBadge team={ownedTeam} size="lg" />
                <div>
                  <h3 className="font-display text-2xl font-bold text-white">{ownedTeam.name}</h3>
                  <p className="text-xs text-slate-300">
                    Orçamento Disponível: ${ownedTeam.budget}M · Carro Nota {ownedTeam.carRating}
                  </p>
                </div>
              </div>
              <span className="text-xs font-semibold text-emerald-400 flex items-center gap-1.5">
                <CheckCircle2 className="w-4 h-4" />
                Você é o Chefe Executivo desta equipe
              </span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {ownedTeam.drivers.map((dId, slotIdx) => {
                const drv = state.drivers.find((d) => d.id === dId);
                return (
                  <div key={slotIdx} className="p-4 rounded-xl bg-white/[0.03] border border-white/10">
                    <div className="text-xs text-slate-400 mb-1">Assento {slotIdx + 1}</div>
                    <div className="text-lg font-bold text-white mb-3">
                      {drv ? `${drv.flag} ${drv.name} (Nota ${drv.rating})` : 'Vago'}
                    </div>
                    {!drv?.isPlayer && (
                      <div className="space-y-2">
                        <div className="text-xs text-slate-300">
                          Troca direta no mercado da F1 (custo deduzido do orçamento):
                        </div>
                        <div className="flex flex-wrap gap-2">
                          {f1Candidates.slice(0, 6).map((fa) => {
                            const hireCostM = Math.max(2, Math.round(fa.salary / 1000));
                            const canAfford = ownedTeam.budget >= hireCostM;
                            return (
                              <button
                                key={fa.id}
                                type="button"
                                disabled={!canAfford}
                                onClick={() => onOwnerHireDriver(fa.id, slotIdx)}
                                className="min-h-[44px] px-3 py-2 rounded-lg bg-white/10 hover:bg-white/20 active:scale-[0.97] disabled:opacity-35 text-xs text-white cursor-pointer"
                              >
                                {fa.surname} ({fa.rating}) · ${hireCostM}M
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
