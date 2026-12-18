import React from 'react';
import { motion } from 'framer-motion';
import {
  ChevronRight,
  Flag,
  Flame,
  GraduationCap,
  Info,
  Palette,
  Play,
  Sparkles,
  Trophy,
  Wrench,
} from 'lucide-react';
import { CIRCUITS } from '../data/circuits';
import { getPopularityTitle } from '../data/livingWorld';
import { resolvePlayerLivery } from '../data/livery';
import { STAT_TOOLTIPS } from '../data/skills';
import { TIER_CONFIG } from '../data/teams';
import { getDriverStandings, getPerRaceSalary, getPlayerTeam, getTeammate, isSprintWeekend } from '../engine/careerEngine';
import { getRaceLaps } from '../engine/raceEngine';
import { CareerState, CarUpgrades, MainTab } from '../types/game';
import { CarCenterpiece } from './CarCenterpiece';
import { CountUpNumber, MiniBarChart } from './CountUpNumber';
import { TeamBadge } from './TeamBadge';

interface DashboardHomeProps {
  state: CareerState;
  showTutorial?: boolean;
  animationsEnabled?: boolean;
  onStartRaceWeekend: () => void;
  onNavigate: (tab: MainTab) => void;
  onDismissTutorial: () => void;
}

const formatMoneyK = (k: number) =>
  k >= 1000 ? `US$ ${(k / 1000).toFixed(2).replace('.', ',')}M` : `US$ ${k.toLocaleString('pt-BR')}k`;

export const DashboardHome: React.FC<DashboardHomeProps> = ({
  state,
  showTutorial = true,
  animationsEnabled = true,
  onStartRaceWeekend,
  onNavigate,
  onDismissTutorial,
}) => {
  const team = getPlayerTeam(state);
  const teammate = getTeammate(state);
  const playerLivery = resolvePlayerLivery(state.player, team);
  const standings = getDriverStandings(state);
  const playerRank = Math.max(1, standings.findIndex((s) => s.driver.id === state.player.id) + 1);
  const playerPts = state.driverPoints[state.player.id] ?? 0;

  const wins = state.seasonResults.filter((r) => r.finishPos === 1);
  const podiumsCount = state.seasonResults.filter((r) => r.finishPos <= 3).length;
  const polesCount = state.seasonResults.filter((r) => r.pole).length;
  const fastestCount = state.seasonResults.filter((r) => r.fastestLap).length;

  const pointsPerRace = state.seasonResults.map((r) => r.points);
  const gridHistory = state.seasonResults.map((r) => 22 - r.gridPos);
  const finishHistory = state.seasonResults.map((r) => 22 - r.finishPos);
  const avgGrid =
    state.seasonResults.length > 0
      ? Number((state.seasonResults.reduce((s, r) => s + r.gridPos, 0) / state.seasonResults.length).toFixed(1))
      : 0;
  const avgFinish =
    state.seasonResults.length > 0
      ? Number((state.seasonResults.reduce((s, r) => s + r.finishPos, 0) / state.seasonResults.length).toFixed(1))
      : 0;

  const nextCircuitId = state.calendar[state.round];
  const nextCircuit = CIRCUITS.find((c) => c.id === nextCircuitId);
  const isSeasonComplete = state.round >= state.calendar.length;
  const isSprintNext = !isSeasonComplete && isSprintWeekend(state, nextCircuitId);
  const perRaceSalary = getPerRaceSalary(state);
  const popValue = state.player.stats.popularidade ?? 30;
  const popInfo = getPopularityTitle(popValue);
  const sponsor = state.personalSponsor?.sponsor ?? null;
  const canAcademy = state.tier === 'F2' || state.tier === 'F1';

  const handleInspectPart = (_part: keyof CarUpgrades) => {
    onNavigate('rd');
  };

  return (
    <div className="w-full max-w-[1440px] mx-auto px-3 sm:px-6 pb-4 sm:pb-8">
      {/* 3-step progressive tutorial banner respecting settings.showTutorial */}
      {showTutorial && state.tutorialStep > 0 && state.tutorialStep <= 3 && (
        <motion.div
          initial={{ opacity: 0, y: -8 }}
          animate={{ opacity: 1, y: 0 }}
          className="mb-3 sm:mb-4 px-4 py-3 rounded-xl bg-[#141823] border border-white/15 flex flex-wrap items-center justify-between gap-3"
        >
          <div className="flex items-center gap-2.5 text-sm text-slate-200 min-w-0 flex-1">
            <Sparkles className="w-4 h-4 shrink-0" style={{ color: team.primaryColor }} />
            <span>
              <strong>Passo {state.tutorialStep}/3:</strong>{' '}
              {state.tutorialStep === 1
                ? 'Toque em Correr fim de semana para disputar sua primeira corrida.'
                : state.tutorialStep === 2
                  ? 'Acesse P&D para desenvolver uma atualização no carro.'
                  : 'Abra Habilidades e invista seu XP acumulado em um atributo.'}
            </span>
          </div>
          <button
            type="button"
            onClick={onDismissTutorial}
            className="min-h-[44px] px-4 rounded-lg bg-white/10 hover:bg-white/20 active:scale-[0.97] text-xs font-semibold text-white cursor-pointer"
          >
            Ocultar guia
          </button>
        </motion.div>
      )}

      {state.lastDeclineNote && state.round === 0 && (
        <div className="mb-3 sm:mb-4 px-4 py-3 rounded-xl bg-amber-500/10 border border-amber-500/35 text-sm text-amber-200">
          <strong>Condição Física ({state.player.age} anos):</strong> {state.lastDeclineNote}
        </div>
      )}

      {state.activeRegulation && state.tier === 'F1' && (
        <div className="mb-3 sm:mb-4 px-4 py-2.5 rounded-xl bg-white/[0.04] border border-white/15 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-200">
          <span>
            <strong className="text-white">Regulamento {state.activeRegulation.year}:</strong>{' '}
            {state.activeRegulation.title}
          </span>
          <span className="font-mono-num text-emerald-300 font-semibold">
            {state.activeRegulation.effectLine}
          </span>
        </div>
      )}

      {/* ==================== MOBILE LAYOUT (< 1024px) ====================
          Exact order:
          1) Próximo GP + botão "Correr fim de semana" visível sem rolar
          2) Posição no campeonato e pontos
          3) Carro (máx 220px)
          4) Estatísticas (máximo 4 cards)
      */}
      <div className="lg:hidden flex flex-col gap-3.5">
        {/* 1) HERO CARD: Próximo GP + CTA principal acima da dobra */}
        <section className="apex-hero-card p-4 relative overflow-hidden">
          <div className="apex-checkered-bar h-1.5 -mx-4 -mt-4 mb-3 opacity-60" />
          <div className="flex items-center justify-between gap-3 mb-2">
            <div className="flex items-center gap-2.5 min-w-0">
              <TeamBadge team={team} size="md" />
              <div className="min-w-0">
                <span className="text-xs font-semibold text-slate-400 block truncate">
                  {isSeasonComplete
                    ? `Fim da Temporada · ${TIER_CONFIG[state.tier].label}`
                    : `Etapa ${state.round + 1} de ${state.calendar.length} · ${team.shortName}${isSprintNext ? ' · SPRINT' : ''}`}
                </span>
                <h1 className="font-display text-2xl sm:text-3xl font-extrabold text-white truncate leading-tight">
                  {isSeasonComplete
                    ? 'Cerimônia de Fim de Temporada'
                    : `${nextCircuit?.flag ?? '🏁'} ${nextCircuit?.gpName ?? 'Grande Prêmio'}`}
                </h1>
              </div>
            </div>
          </div>

          {nextCircuit && !isSeasonComplete && (
            <p className="text-sm text-slate-300 mb-3">
              {nextCircuit.name} · {getRaceLaps(nextCircuit, state.tier)} voltas · Chuva{' '}
              {Math.round(nextCircuit.rainChance * 100)}%
            </p>
          )}

          <button
            type="button"
            onClick={onStartRaceWeekend}
            className="w-full min-h-[48px] px-5 py-3 rounded-lg text-white font-bold text-sm sm:text-base flex items-center justify-center gap-2 shadow-lg active:scale-[0.97] active:opacity-90 transition-transform cursor-pointer"
            style={{
              backgroundColor: team.primaryColor,
              boxShadow: `0 10px 24px ${team.primaryColor}45`,
            }}
          >
            <Play className="w-4 h-4 fill-current" />
            {isSeasonComplete ? 'Fechar Temporada' : 'Correr fim de semana'}
          </button>
        </section>

        {/* 2) Posição no campeonato e pontos */}
        <section className="apex-card p-4">
          <div className="flex items-center justify-between gap-2 mb-2">
            <div>
              <span className="text-xs uppercase tracking-wider text-slate-400 font-semibold block">
                Campeonato {TIER_CONFIG[state.tier].label} · {state.year}
              </span>
              <span className="text-xs text-slate-300">
                {team.carModel} · Nota {team.carRating}
              </span>
            </div>
            <span className="text-xs font-mono-num text-slate-400">{state.seasonResults.length} GPs</span>
          </div>

          <div className="flex items-baseline justify-between gap-3 mb-2.5">
            <div className="font-display text-4xl font-extrabold text-white">
              <CountUpNumber value={playerRank} suffix="º Lugar" animationsEnabled={animationsEnabled} />
            </div>
            <div className="font-display text-2xl font-bold" style={{ color: team.primaryColor }}>
              <CountUpNumber value={playerPts} suffix=" pts" animationsEnabled={animationsEnabled} />
            </div>
          </div>

          <MiniBarChart
            values={pointsPerRace}
            maxVal={26}
            accentColor={team.primaryColor}
            labels={state.seasonResults.map((r) => r.gpName)}
            height={34}
            animationsEnabled={animationsEnabled}
          />
        </section>

        {/* 3) Carro (altura máxima 220px no mobile) */}
        <section className="apex-card p-2">
          <CarCenterpiece
            team={team}
            driverNumber={playerLivery.carNumber}
            driverSurname={playerLivery.driverSurname}
            livery={playerLivery}
            helmet={state.player.helmet}
            animationsEnabled={animationsEnabled}
            onInspectPart={handleInspectPart}
          />
          <button
            type="button"
            onClick={() => onNavigate('garage')}
            className="mt-2 w-full min-h-[44px] px-4 rounded-lg bg-white/[0.05] hover:bg-white/[0.09] active:scale-[0.98] border border-white/10 text-xs font-semibold text-white flex items-center justify-center gap-2 cursor-pointer"
          >
            <Palette className="w-4 h-4" style={{ color: playerLivery.primaryColor }} />
            Abrir Garagem 2.5D &amp; Pintura
          </button>
        </section>

        {/* 4) Estatísticas (máximo 4 cards no mobile) */}
        <section className="grid grid-cols-2 gap-3" aria-label="Resumo da temporada">
          <div className="apex-card p-3.5">
            <span className="text-xs uppercase tracking-wider text-slate-400 font-semibold block">Vitórias</span>
            <span className="font-display text-3xl font-extrabold text-white mt-1 block">
              <CountUpNumber value={wins.length} animationsEnabled={animationsEnabled} />
            </span>
            <span className="text-xs text-slate-400 mt-0.5 block">
              {wins.length > 0 ? `Última: ${wins[wins.length - 1].gpName}` : 'Em busca da 1ª'}
            </span>
          </div>

          <div className="apex-card p-3.5">
            <span className="text-xs uppercase tracking-wider text-slate-400 font-semibold block">Pódios / Poles</span>
            <span className="font-display text-3xl font-extrabold text-white mt-1 block tabular-nums">
              {podiumsCount} / {polesCount}
            </span>
            <span className="text-xs text-slate-400 mt-0.5 block">Voltas rápidas: {fastestCount}</span>
          </div>

          <div className="apex-card p-3.5">
            <span className="text-xs uppercase tracking-wider text-slate-400 font-semibold block">
              #{state.player.number} {state.player.surname}
            </span>
            <span className="font-mono-num text-base font-bold text-emerald-400 mt-1 block">
              {formatMoneyK(perRaceSalary)}
            </span>
            <span className="text-xs text-slate-400 mt-0.5 block">Salário por corrida</span>
          </div>

          <div className="apex-card p-3.5">
            <span className="text-xs uppercase tracking-wider text-slate-400 font-semibold block">Forma & Rival</span>
            <span className="font-mono-num text-2xl font-extrabold text-white mt-1 block">
              {state.player.stats.formaFisica}%
            </span>
            <span className="text-xs text-slate-400 mt-0.5 block truncate">
              {state.rival ? `Rival: ${state.rival.name.split(' ').pop()}` : `Moral ${state.player.stats.moral}%`}
            </span>
          </div>
        </section>

        {/* Quick Navigation to P&D, Habilidades & Detalhes completos */}
        <div className="grid grid-cols-2 gap-2.5">
          <button
            type="button"
            onClick={() => onNavigate('rd')}
            className="min-h-[48px] px-3.5 py-2.5 rounded-lg bg-white/[0.04] border border-white/10 flex items-center justify-between text-left active:scale-[0.97] active:opacity-85 cursor-pointer"
          >
            <div>
              <span className="text-xs text-slate-400 block">P&amp;D do Carro</span>
              <span className="text-sm font-bold text-white font-mono-num">{state.resourcePoints} PR</span>
            </div>
            <Wrench className="w-4 h-4 text-slate-300 shrink-0" />
          </button>

          <button
            type="button"
            onClick={() => onNavigate('skills')}
            className="min-h-[48px] px-3.5 py-2.5 rounded-lg bg-white/[0.04] border border-white/10 flex items-center justify-between text-left active:scale-[0.97] active:opacity-85 cursor-pointer"
          >
            <div>
              <span className="text-xs text-slate-400 block">Habilidades</span>
              <span className="text-sm font-bold text-white font-mono-num">{state.player.xp} XP</span>
            </div>
            <ChevronRight className="w-4 h-4 text-slate-300 shrink-0" />
          </button>
        </div>

        {/* Popularidade & Patrocinador Pessoal (Mobile) */}
        <section className="apex-card p-4 space-y-3">
          <div>
            <div className="flex items-center justify-between gap-2 text-xs mb-1.5">
              <span className="uppercase tracking-wider text-slate-400 font-semibold">Popularidade</span>
              <span className="font-bold" style={{ color: popInfo.color }}>
                {popInfo.title} · <span className="font-mono-num text-white">{popValue}/100</span>
              </span>
            </div>
            <div className="h-2 rounded-full bg-white/10 overflow-hidden">
              <div
                className="h-full rounded-full transition-all duration-300"
                style={{ width: `${popValue}%`, backgroundColor: popInfo.color }}
              />
            </div>
          </div>
          {sponsor && (
            <div className="pt-2.5 border-t border-white/10 flex items-center justify-between gap-2.5">
              <div className="flex items-center gap-2.5 min-w-0">
                <svg width="32" height="32" viewBox="0 0 32 32" aria-hidden="true" className="shrink-0">
                  <rect width="32" height="32" rx="8" fill={sponsor.color} />
                  <text x="16" y="21" textAnchor="middle" fill="#08090C" fontSize="13" fontWeight="900" fontFamily="Barlow Condensed, sans-serif">
                    {sponsor.initials}
                  </text>
                </svg>
                <div className="min-w-0">
                  <div className="text-sm font-bold text-white truncate">{sponsor.name}</div>
                  <div className="text-xs text-slate-400 truncate">{sponsor.goalLabel}</div>
                </div>
              </div>
              <span className="text-xs font-semibold text-emerald-300 shrink-0">Patrocinador</span>
            </div>
          )}
        </section>

        {canAcademy && (
          <button
            type="button"
            onClick={() => onNavigate('academy')}
            className="min-h-[44px] w-full px-4 py-2.5 rounded-lg bg-white/[0.04] border border-white/10 text-sm font-semibold text-white flex items-center justify-between active:scale-[0.97] active:opacity-85 cursor-pointer"
          >
            <span className="flex items-center gap-2">
              <GraduationCap className="w-4 h-4 shrink-0" style={{ color: team.primaryColor }} />
              {state.protege?.status === 'ativo'
                ? `Academia: ${state.protege.name} (${state.protege.tier})`
                : 'Academia Júnior (F2+)'}
            </span>
            <ChevronRight className="w-4 h-4 text-slate-400" />
          </button>
        )}

        <button
          type="button"
          onClick={() => onNavigate('news')}
          className="min-h-[44px] w-full px-4 py-2.5 rounded-lg bg-white/[0.03] border border-white/10 text-sm font-semibold text-slate-200 flex items-center justify-between active:scale-[0.97] active:opacity-85 cursor-pointer"
        >
          <span>Ver perfil completo, traços e notícias</span>
          <ChevronRight className="w-4 h-4 text-slate-400" />
        </button>
      </div>

      {/* ==================== DESKTOP 3-COLUMN LAYOUT (>= 1024px) ==================== */}
      <div className="hidden lg:grid lg:grid-cols-12 gap-5 items-stretch">
        {/* ==================== LEFT COLUMN ==================== */}
        <motion.div
          initial={{ opacity: 0, x: -16 }}
          animate={{ opacity: 1, x: 0 }}
          transition={{ duration: 0.35 }}
          className="lg:col-span-3 flex flex-col gap-3.5"
        >
          {/* (a) Team Card */}
          <div className="apex-card p-5">
            <div className="flex items-center gap-3.5">
              <TeamBadge team={team} size="lg" />
              <div className="min-w-0">
                <p className="text-xs uppercase tracking-wider text-slate-400 font-semibold">
                  {TIER_CONFIG[state.tier].label} · Temporada {state.year}
                </p>
                <h2 className="font-display text-2xl font-bold text-white truncate">{team.name}</h2>
                <p className="text-xs font-semibold truncate" style={{ color: team.primaryColor }}>
                  {team.carModel} · Nota {team.carRating}
                </p>
              </div>
            </div>
          </div>

          {/* (b) Two Driver Number Cards */}
          <div className="grid grid-cols-2 gap-3">
            <div className="apex-card p-4">
              <div
                className="font-display text-4xl font-extrabold leading-none"
                style={{ color: team.primaryColor }}
              >
                {state.player.number}
              </div>
              <div className="mt-2 flex items-center justify-between gap-1">
                <span className="text-sm font-semibold text-white truncate">{state.player.surname}</span>
                <span className="text-base">{state.player.flag}</span>
              </div>
              <p className="text-xs text-slate-400 mt-0.5">{state.player.role}</p>
              <p className="text-xs text-emerald-400 mt-1 font-mono-num">
                Salário/corrida: {formatMoneyK(perRaceSalary)}
              </p>
            </div>

            <div className="apex-card p-4">
              <div className="font-display text-4xl font-extrabold leading-none text-slate-300">
                {teammate?.number ?? '--'}
              </div>
              <div className="mt-2 flex items-center justify-between gap-1">
                <span className="text-sm font-semibold text-slate-200 truncate">
                  {teammate?.surname ?? 'Reserva'}
                </span>
                <span className="text-base">{teammate?.flag ?? '🏁'}</span>
              </div>
              <p className="text-xs text-slate-400 mt-0.5">Companheiro</p>
            </div>
          </div>

          {/* (c) Posição Card + Points Mini Bar Chart */}
          <div className="apex-card p-5">
            <div className="flex items-center justify-between mb-2">
              <span className="text-xs uppercase tracking-wider text-slate-400 font-semibold">Posição</span>
              <span className="text-xs text-slate-400">{state.seasonResults.length} corridas</span>
            </div>
            <div className="flex items-baseline justify-between gap-3 mb-3">
              <div className="font-display text-4xl font-extrabold text-white">
                <CountUpNumber value={playerRank} suffix="º" animationsEnabled={animationsEnabled} />
              </div>
              <div className="font-display text-2xl font-bold" style={{ color: team.primaryColor }}>
                <CountUpNumber value={playerPts} suffix=" pts" animationsEnabled={animationsEnabled} />
              </div>
            </div>
            <MiniBarChart
              values={pointsPerRace}
              maxVal={26}
              accentColor={team.primaryColor}
              labels={state.seasonResults.map((r) => r.gpName)}
              height={40}
              animationsEnabled={animationsEnabled}
            />
          </div>

          {/* (d) Vitórias with tiny track outlines */}
          <div className="apex-card p-5">
            <div className="flex items-center justify-between">
              <span className="text-xs uppercase tracking-wider text-slate-400 font-semibold">Vitórias</span>
              <span className="font-display text-3xl font-extrabold text-white">
                <CountUpNumber value={wins.length} animationsEnabled={animationsEnabled} />
              </span>
            </div>
            {wins.length > 0 ? (
              <div className="mt-3 flex flex-wrap gap-2">
                {wins.map((w) => {
                  const circ = CIRCUITS.find((c) => c.id === w.circuitId);
                  return (
                    <div
                      key={w.round}
                      className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-white/[0.04] border border-white/10"
                      title={w.gpName}
                    >
                      {circ && (
                        <svg viewBox="0 0 400 260" className="w-7 h-5">
                          <path
                            d={circ.svgPath}
                            fill="none"
                            stroke={team.primaryColor}
                            strokeWidth="22"
                            strokeLinecap="round"
                            strokeLinejoin="round"
                          />
                        </svg>
                      )}
                      <span className="text-xs font-medium text-slate-200">{circ?.city ?? w.gpName}</span>
                    </div>
                  );
                })}
              </div>
            ) : (
              <div className="mt-3 flex items-center justify-between gap-2 text-xs text-slate-400">
                <span className="flex items-center gap-1.5">
                  <Trophy className="w-4 h-4 shrink-0 text-slate-400" />
                  Nenhuma vitória ainda.
                </span>
                <button
                  type="button"
                  onClick={() => onNavigate('calendar')}
                  className="text-xs font-semibold text-white underline-offset-2 hover:underline cursor-pointer"
                >
                  Ver calendário
                </button>
              </div>
            )}
          </div>

          {/* (e) Pódios & Poles + (f) Voltas mais rápidas */}
          <div className="grid grid-cols-3 gap-3">
            <div className="apex-card p-4">
              <span className="text-xs uppercase tracking-wider text-slate-400 font-semibold block">Pódios</span>
              <span className="font-display text-3xl font-extrabold text-white mt-1 block">
                <CountUpNumber value={podiumsCount} animationsEnabled={animationsEnabled} />
              </span>
            </div>
            <div className="apex-card p-4">
              <span className="text-xs uppercase tracking-wider text-slate-400 font-semibold block">Poles</span>
              <span className="font-display text-3xl font-extrabold text-white mt-1 block">
                <CountUpNumber value={polesCount} animationsEnabled={animationsEnabled} />
              </span>
            </div>
            <div className="apex-card p-4">
              <span className="text-xs uppercase tracking-wider text-slate-400 font-semibold block">Volta Ráp.</span>
              <span className="font-display text-3xl font-extrabold text-purple-400 mt-1 block">
                <CountUpNumber value={fastestCount} animationsEnabled={animationsEnabled} />
              </span>
            </div>
          </div>
        </motion.div>

        {/* ==================== CENTER STAGE (HERO CARD) ==================== */}
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.4, delay: 0.05 }}
          className="lg:col-span-6 flex flex-col gap-4"
        >
          <div className="apex-hero-card p-5 flex-1 flex flex-col justify-between relative overflow-hidden">
            <div className="apex-checkered-bar h-2 -mx-5 -mt-5 mb-3 opacity-60" />
            <div className="flex flex-wrap items-center justify-between gap-3 z-10">
              <div>
                <span className="text-xs uppercase tracking-wider text-slate-400 font-semibold">
                  {isSeasonComplete
                    ? 'Temporada Concluída'
                    : `Etapa ${state.round + 1} de ${state.calendar.length}${isSprintNext ? ' · Fim de Semana Sprint' : ''}`}
                </span>
                <h1 className="font-display text-3xl sm:text-4xl font-extrabold text-white">
                  {isSeasonComplete
                    ? 'Cerimônia de Fim de Temporada'
                    : `${nextCircuit?.flag ?? '🏁'} ${nextCircuit?.gpName ?? 'Grande Prêmio'}`}
                </h1>
                {nextCircuit && !isSeasonComplete && (
                  <p className="text-sm text-slate-400">
                    {nextCircuit.name} · {getRaceLaps(nextCircuit, state.tier)} voltas · Pneu: {nextCircuit.tyreWear} · Chuva{' '}
                    {Math.round(nextCircuit.rainChance * 100)}%
                  </p>
                )}
              </div>

              <button
                type="button"
                onClick={onStartRaceWeekend}
                className="min-h-[48px] px-6 py-3 rounded-lg text-white font-semibold text-sm flex items-center gap-2 shadow-lg transition-transform hover:scale-[1.02] active:scale-[0.97] active:opacity-90 cursor-pointer"
                style={{
                  backgroundColor: team.primaryColor,
                  boxShadow: `0 10px 28px ${team.primaryColor}55`,
                }}
              >
                <Play className="w-4 h-4 fill-current" />
                {isSeasonComplete ? 'Fechar Temporada' : 'Correr fim de semana'}
              </button>
            </div>

            <CarCenterpiece
              team={team}
              driverNumber={playerLivery.carNumber}
              driverSurname={playerLivery.driverSurname}
              livery={playerLivery}
              helmet={state.player.helmet}
              animationsEnabled={animationsEnabled}
              onInspectPart={handleInspectPart}
            />

            {/* Quick action shortcuts & Rival bar */}
            <div className="grid grid-cols-1 sm:grid-cols-4 gap-2.5 pt-3 border-t border-white/10 z-10">
              <button
                type="button"
                onClick={() => onNavigate('garage')}
                className="min-h-[48px] p-3 rounded-lg bg-white/[0.04] hover:bg-white/[0.08] active:scale-[0.97] border border-white/10 flex items-center justify-between text-left cursor-pointer transition-colors"
              >
                <div>
                  <span className="text-xs text-slate-400 block">Garagem 2.5D</span>
                  <span className="text-sm font-bold text-white">Pintura</span>
                </div>
                <Palette className="w-4 h-4" style={{ color: playerLivery.primaryColor }} />
              </button>
              <button
                type="button"
                onClick={() => onNavigate('rd')}
                className="min-h-[48px] p-3 rounded-lg bg-white/[0.04] hover:bg-white/[0.08] active:scale-[0.97] border border-white/10 flex items-center justify-between text-left cursor-pointer transition-colors"
              >
                <div>
                  <span className="text-xs text-slate-400 block">P&amp;D do Carro</span>
                  <span className="text-sm font-bold text-white font-mono-num">{state.resourcePoints} PR</span>
                </div>
                <Wrench className="w-4 h-4 text-slate-400" />
              </button>

              <button
                type="button"
                onClick={() => onNavigate('skills')}
                className="min-h-[48px] p-3 rounded-lg bg-white/[0.04] hover:bg-white/[0.08] active:scale-[0.97] border border-white/10 flex items-center justify-between text-left cursor-pointer transition-colors"
              >
                <div>
                  <span className="text-xs text-slate-400 block">XP do Piloto</span>
                  <span className="text-sm font-bold text-white font-mono-num">{state.player.xp} XP</span>
                </div>
                <ChevronRight className="w-4 h-4 text-slate-400" />
              </button>

              <div className="p-3 rounded-lg bg-white/[0.03] border border-white/10 flex items-center justify-between">
                <div className="min-w-0">
                  <span className="text-xs text-slate-400 block">Rival Principal</span>
                  <span className="text-sm font-bold text-white truncate block">
                    {state.rival ? `${state.rival.name.split(' ').pop()} (${state.rival.intensity}%)` : 'Nenhum'}
                  </span>
                </div>
                <Flame className="w-4 h-4 shrink-0" style={{ color: team.primaryColor }} />
              </div>
            </div>
          </div>

          {/* Driver Stats Ribbon with Tooltips (non-clickable static cells: no hover) */}
          <div className="apex-card p-4 space-y-3">
            <div className="grid grid-cols-3 sm:grid-cols-5 lg:grid-cols-9 gap-2">
              {(
                [
                  ['reputacao', 'Reputação', `${state.player.stats.reputacao}`],
                  ['fama', 'Fama', `${state.player.stats.fama}`],
                  ['popularidade', 'Popular.', `${popValue}`],
                  ['moral', 'Moral', `${state.player.stats.moral}%`],
                  ['confiancaEngenheiro', 'Engenheiro', `${state.player.stats.confiancaEngenheiro}%`],
                  ['relacaoEquipe', 'Equipe', `${state.player.stats.relacaoEquipe}%`],
                  ['formaFisica', 'Físico', `${state.player.stats.formaFisica}%`],
                  ['foco', 'Foco', `${state.player.stats.foco}%`],
                  ['fas', 'Fãs', `${(state.player.stats.fas / 1000).toFixed(1)}k`],
                ] as const
              ).map(([key, label, val]) => (
                <div
                  key={key}
                  className="p-2 rounded-lg bg-white/[0.025] text-center"
                  title={STAT_TOOLTIPS[key]}
                >
                  <div className="flex items-center justify-center gap-1 text-xs text-slate-400">
                    <span className="truncate">{label}</span>
                    <Info className="w-3 h-3 opacity-60 shrink-0" />
                  </div>
                  <div className="font-mono-num text-sm font-bold text-white mt-0.5">{val}</div>
                </div>
              ))}
            </div>

            {/* Popularity Title & Progress Bar + Personal Sponsor */}
            <div className="pt-2.5 border-t border-white/10 grid grid-cols-1 md:grid-cols-2 gap-3 items-center">
              <div>
                <div className="flex items-center justify-between text-xs mb-1">
                  <span className="uppercase tracking-wider text-slate-400 font-semibold">
                    Popularidade · <strong style={{ color: popInfo.color }}>{popInfo.title}</strong>
                  </span>
                  <span className="font-mono-num font-bold text-white">{popValue}/100</span>
                </div>
                <div className="h-2 rounded-full bg-white/10 overflow-hidden">
                  <div
                    className="h-full rounded-full transition-all duration-300"
                    style={{ width: `${popValue}%`, backgroundColor: popInfo.color }}
                  />
                </div>
              </div>

              {sponsor ? (
                <div className="flex items-center justify-between gap-2 px-3 py-2 rounded-lg bg-white/[0.04] border border-white/10">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <svg width="28" height="28" viewBox="0 0 32 32" aria-hidden="true" className="shrink-0">
                      <rect width="32" height="32" rx="8" fill={sponsor.color} />
                      <text x="16" y="21" textAnchor="middle" fill="#08090C" fontSize="13" fontWeight="900" fontFamily="Barlow Condensed, sans-serif">
                        {sponsor.initials}
                      </text>
                    </svg>
                    <div className="min-w-0">
                      <div className="text-xs font-bold text-white truncate">{sponsor.name}</div>
                      <div className="text-xs text-slate-400 truncate">{sponsor.goalLabel}</div>
                    </div>
                  </div>
                  <span className="text-xs font-mono-num text-emerald-300 font-semibold shrink-0">
                    {formatMoneyK(state.personalSponsor!.annualPayK)}
                  </span>
                </div>
              ) : (
                <div className="text-xs text-slate-400 px-3 py-2 rounded-lg bg-white/[0.02] border border-white/5">
                  Patrocinador pessoal: desbloqueia com popularidade ≥ 50 na F3+.
                </div>
              )}
            </div>
          </div>
        </motion.div>

        {/* ==================== RIGHT COLUMN ==================== */}
        <motion.div
          initial={{ opacity: 0, x: 16 }}
          animate={{ opacity: 1, x: 0 }}
          transition={{ duration: 0.35 }}
          className="lg:col-span-3 flex flex-col gap-3.5"
        >
          {/* Base da Equipe */}
          <div className="apex-card p-5">
            <span className="text-xs uppercase tracking-wider text-slate-400 font-semibold">Base da Equipe</span>
            <div className="mt-1.5 flex items-center justify-between">
              <div>
                <h3 className="font-display text-2xl font-bold text-white">{team.baseCity}</h3>
                <p className="text-xs text-slate-400">{team.baseCountry}</p>
              </div>
              <span className="text-3xl">{team.baseFlag}</span>
            </div>
          </div>

          {/* Motor & Chassi */}
          <div className="apex-card p-5 space-y-3">
            <div>
              <span className="text-xs uppercase tracking-wider text-slate-400 font-semibold">Motor</span>
              <p className="text-sm font-semibold text-white mt-0.5">{team.engine}</p>
            </div>
            <div className="pt-3 border-t border-white/10">
              <span className="text-xs uppercase tracking-wider text-slate-400 font-semibold">Chassi</span>
              <p className="text-sm font-semibold text-white mt-0.5">{team.chassis}</p>
            </div>
          </div>

          {/* Ranking Card with two animated bar charts */}
          <div className="apex-card p-5 space-y-4">
            <span className="text-xs uppercase tracking-wider text-slate-400 font-semibold block">Ranking</span>

            <div>
              <div className="flex items-center justify-between text-xs mb-1.5">
                <span className="text-slate-300">Média no Grid</span>
                <span className="font-mono-num font-bold text-white">
                  {avgGrid > 0 ? `P${avgGrid}` : '--'}
                </span>
              </div>
              <MiniBarChart
                values={gridHistory}
                maxVal={22}
                accentColor={team.primaryColor}
                labels={state.seasonResults.map((r) => `${r.gpName} (Grid P${r.gridPos})`)}
                height={34}
                animationsEnabled={animationsEnabled}
              />
            </div>

            <div>
              <div className="flex items-center justify-between text-xs mb-1.5">
                <span className="text-slate-300">Média na Chegada</span>
                <span className="font-mono-num font-bold text-white">
                  {avgFinish > 0 ? `P${avgFinish}` : '--'}
                </span>
              </div>
              <MiniBarChart
                values={finishHistory}
                maxVal={22}
                accentColor="#FFFFFF"
                labels={state.seasonResults.map((r) => `${r.gpName} (Chegada P${r.finishPos})`)}
                height={34}
                animationsEnabled={animationsEnabled}
              />
            </div>
          </div>

          {/* Posição no campeonato por ano strip */}
          <div className="apex-card p-5">
            <span className="text-xs uppercase tracking-wider text-slate-400 font-semibold block mb-3">
              Posição no Campeonato por Ano
            </span>
            <div className="grid grid-cols-4 gap-2">
              {(state.careerHistory.length > 0
                ? state.careerHistory.slice(-4).map((h) => ({ year: h.year, pos: h.position, color: h.teamColor }))
                : team.pastPositions.slice(-4).map((pos, idx) => ({
                    year: state.year - (4 - idx),
                    pos,
                    color: team.primaryColor,
                  }))
              ).map((item) => (
                <div
                  key={item.year}
                  className="p-2.5 rounded-lg bg-white/[0.04] border border-white/10 text-center"
                >
                  <span className="text-xs text-slate-400 block font-mono-num">{item.year}</span>
                  <span className="font-display text-xl font-extrabold block mt-0.5" style={{ color: item.color }}>
                    {item.pos}º
                  </span>
                </div>
              ))}
            </div>
          </div>

          {/* Traits strip */}
          <div className="apex-card p-4">
            <div className="flex items-center justify-between mb-2">
              <span className="text-xs uppercase tracking-wider text-slate-400 font-semibold">Traços Ativos</span>
              <Flag className="w-3.5 h-3.5 text-slate-400" />
            </div>
            <div className="flex flex-wrap gap-1.5">
              {state.player.traits.map((tr) => (
                <span key={tr} className="text-xs font-medium text-slate-200 bg-white/[0.06] px-2.5 py-1 rounded-lg">
                  {tr}
                </span>
              ))}
            </div>
          </div>

          {canAcademy && (
            <button
              type="button"
              onClick={() => onNavigate('academy')}
              className="apex-card p-4 w-full text-left flex items-center justify-between gap-2 hover:border-white/25 active:scale-[0.98] transition-all cursor-pointer"
            >
              <div className="min-w-0">
                <span className="text-xs uppercase tracking-wider text-slate-400 font-semibold block">
                  Academia Júnior
                </span>
                <span className="text-sm font-bold text-white truncate block mt-0.5">
                  {state.protege?.status === 'ativo'
                    ? `${state.protege.flag} ${state.protege.name} (${state.protege.tier})`
                    : 'Apadrinhar promessa'}
                </span>
              </div>
              <GraduationCap className="w-5 h-5 shrink-0" style={{ color: team.primaryColor }} />
            </button>
          )}
        </motion.div>
      </div>
    </div>
  );
};
