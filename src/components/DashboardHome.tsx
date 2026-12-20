import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
  ChevronRight,
  CloudRain,
  Compass,
  Palette,
  Play,
  Thermometer,
  Wrench,
  Zap,
} from 'lucide-react';
import heroBackdrop from '../assets/images/f1_apex_title_backdrop_1797588711272.jpg';
import { CIRCUITS } from '../data/circuits';
import { getPopularityTitle } from '../data/livingWorld';
import { resolvePlayerLivery } from '../data/livery';
import { TIER_CONFIG } from '../data/teams';
import {
  getDriverStandings,
  getPlayerTeam,
  getSkillUpgradeCost,
  getTierSkillCap,
  isSprintWeekend,
} from '../engine/careerEngine';
import { generateWeatherForecast, getRaceLaps } from '../engine/raceEngine';
import {
  formatEventAriaLabel,
  formatEventTitle,
  getTierFeatures,
  getWeekendInitialWeather,
  getWeekendWeatherSeed,
} from '../engine/tierFeatures';
import { CareerState, CircuitData, MainTab } from '../types/game';
import { CarCenterpiece } from './CarCenterpiece';

interface DashboardHomeProps {
  state: CareerState;
  showTutorial?: boolean;
  animationsEnabled?: boolean;
  onStartRaceWeekend: () => void;
  onSimulateRace?: () => void;
  onNavigate: (tab: MainTab) => void;
  onDismissTutorial: () => void;
}

const getEstimatedTempC = (circuit: CircuitData | undefined): number => {
  if (!circuit) return 24;
  if (circuit.rainChance >= 0.4) return 19;
  const hotIds = ['bahrain', 'jeddah', 'miami', 'singapore', 'qatar', 'abudhabi', 'lasvegas'];
  if (hotIds.includes(circuit.id)) return circuit.id === 'lasvegas' ? 16 : 31;
  const coolIds = ['spa', 'silverstone', 'canada', 'zandvoort', 'suzuka'];
  if (coolIds.includes(circuit.id)) return 18;
  return 24;
};

const getContrastText = (hex: string): string => {
  const clean = hex.replace('#', '');
  if (clean.length !== 6) return '#FFFFFF';
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  const luminance = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
  return luminance > 0.62 ? '#08090C' : '#FFFFFF';
};

export const DashboardHome: React.FC<DashboardHomeProps> = ({
  state,
  animationsEnabled = true,
  onStartRaceWeekend,
  onSimulateRace,
  onNavigate,
}) => {
  const team = getPlayerTeam(state);
  const playerLivery = resolvePlayerLivery(state.player, team);
  const standings = useMemo(() => getDriverStandings(state), [state]);
  const playerRank = Math.max(1, standings.findIndex((s) => s.driver.id === state.player.id) + 1);
  const playerEntry = standings.find((s) => s.driver.id === state.player.id);
  const playerPts = playerEntry?.points ?? state.driverPoints[state.player.id] ?? 0;

  const leader = standings[0];
  const leaderTeam = useMemo(
    () => state.teams.find((t) => t.id === leader?.driver.teamId) ?? team,
    [state.teams, leader, team]
  );
  const leaderTextColor = getContrastText(leaderTeam.primaryColor);

  const tierFeat = getTierFeatures(state.tier);
  const nextCircuitId = state.calendar[state.round];
  const nextCircuit = CIRCUITS.find((c) => c.id === nextCircuitId);
  const isSeasonComplete = state.round >= state.calendar.length;
  const isSprintNext = !isSeasonComplete && tierFeat.hasSprint && isSprintWeekend(state, nextCircuitId);
  const raceLaps = nextCircuit ? getRaceLaps(nextCircuit, state.tier) : 0;

  const weekendForecast = useMemo(() => {
    if (!nextCircuit || isSeasonComplete) return null;
    const wSeed = getWeekendWeatherSeed(state.seed, state.year, state.round, nextCircuit.id);
    const initialW = getWeekendInitialWeather(nextCircuit, wSeed);
    return generateWeatherForecast(nextCircuit, raceLaps, initialW, wSeed);
  }, [nextCircuit, isSeasonComplete, state.seed, state.year, state.round, raceLaps]);

  const rainPct = weekendForecast
    ? weekendForecast.rainProbabilityPct
    : nextCircuit
      ? Math.round(nextCircuit.rainChance * 100)
      : 0;
  const isRainLikely = Boolean(
    weekendForecast && (weekendForecast.initialWeather !== 'SECO' || weekendForecast.headline.toLowerCase().includes('chuva'))
  );
  const estimatedTemp = getEstimatedTempC(nextCircuit);
  const racesRemaining = Math.max(0, state.calendar.length - state.round);
  const targetPosition = state.contractTargetPosition ?? 5;
  const onTarget = playerRank <= targetPosition;
  const eventTitle = isSeasonComplete
    ? 'Fim da Temporada'
    : nextCircuit
      ? formatEventTitle(nextCircuit, state.tier)
      : tierFeat.eventWord;

  const wins = state.seasonResults.filter((r) => r.finishPos === 1).length;
  const podiums = state.seasonResults.filter((r) => r.finishPos <= 3).length;
  const poles = state.seasonResults.filter((r) => r.pole).length;
  const popValue = state.player.stats.popularidade ?? 30;
  const popInfo = getPopularityTitle(popValue);

  const tierCap = getTierSkillCap(state.tier);
  const hasSkillUpgrade = Object.values(state.player.skills).some(
    (lvl) => lvl < tierCap && lvl < 10 && state.player.xp >= getSkillUpgradeCost(lvl, state.player.skills)
  );
  const hasRdUpgrade = state.resourcePoints >= 120;

  // Motion permission: respect both user setting and prefers-reduced-motion
  const [motionAllowed, setMotionAllowed] = useState(animationsEnabled);
  useEffect(() => {
    const mq = typeof window !== 'undefined' ? window.matchMedia('(prefers-reduced-motion: reduce)') : null;
    const sync = () => setMotionAllowed(animationsEnabled && !(mq?.matches ?? false));
    sync();
    if (mq?.addEventListener) {
      mq.addEventListener('change', sync);
      return () => mq.removeEventListener('change', sync);
    }
  }, [animationsEnabled]);

  // Direct DOM scroll parallax (photo 0.3x, car 0.6x, text 1x) — zero React re-renders
  const photoParallaxRef = useRef<HTMLDivElement | null>(null);
  const carParallaxRef = useRef<HTMLDivElement | null>(null);
  const textParallaxRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!motionAllowed) {
      if (photoParallaxRef.current) photoParallaxRef.current.style.transform = '';
      if (carParallaxRef.current) carParallaxRef.current.style.transform = '';
      if (textParallaxRef.current) textParallaxRef.current.style.transform = '';
      return;
    }

    let rafId: number | null = null;
    const updateTransforms = () => {
      rafId = null;
      const y = Math.min(240, Math.max(0, window.scrollY || 0));
      if (photoParallaxRef.current) {
        photoParallaxRef.current.style.transform = `translate3d(0, ${(y * 0.3).toFixed(1)}px, 0)`;
      }
      if (carParallaxRef.current) {
        carParallaxRef.current.style.transform = `translate3d(0, ${(y * 0.6).toFixed(1)}px, 0)`;
      }
      if (textParallaxRef.current) {
        textParallaxRef.current.style.transform = `translate3d(0, ${(y * 1).toFixed(1)}px, 0)`;
      }
    };

    const onScroll = () => {
      if (rafId !== null) return;
      rafId = window.requestAnimationFrame(updateTransforms);
    };

    updateTransforms();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => {
      window.removeEventListener('scroll', onScroll);
      if (rafId !== null) window.cancelAnimationFrame(rafId);
    };
  }, [motionAllowed]);

  // Compact frosted leaderboard: Top 3 + highlighted player row
  const leaderboardRows = useMemo(() => {
    const top3 = standings.slice(0, 3);
    const playerInTop3 = top3.some((s) => s.driver.id === state.player.id);
    if (playerInTop3) {
      const fourth = standings[3];
      return fourth ? [...top3, fourth].map((entry, idx) => ({ entry, rank: idx + 1, isGapRow: false })) : top3.map((entry, idx) => ({ entry, rank: idx + 1, isGapRow: false }));
    }
    const rows = top3.map((entry, idx) => ({ entry, rank: idx + 1, isGapRow: false }));
    if (playerEntry) {
      rows.push({ entry: playerEntry, rank: playerRank, isGapRow: true });
    }
    return rows;
  }, [standings, state.player.id, playerEntry, playerRank]);

  const leaderPts = leader?.points ?? 0;

  // Next decision copy (single concise line)
  const nextDecision = useMemo(() => {
    if (state.pendingRegulationSummary) {
      return {
        label: 'Regulamento',
        title: `Nova regra técnica · ${state.pendingRegulationSummary.title}`,
        meta: state.pendingRegulationSummary.effectLine,
        actionLabel: 'Revisar',
        onClick: () => onNavigate('car'),
      };
    }
    if (state.rival?.arcChapter === 'climax') {
      return {
        label: 'Rivalidade',
        title: `Desfecho aberto com ${state.rival.name}`,
        meta: 'Escolha o tom da disputa no paddock',
        actionLabel: 'Decidir',
        onClick: () => onNavigate('paddock'),
      };
    }
    if (hasSkillUpgrade) {
      return {
        label: 'Evolução',
        title: 'Upgrade de habilidade disponível',
        meta: `${state.player.xp.toLocaleString('pt-BR')} XP prontos para investir`,
        actionLabel: 'Habilidades',
        onClick: () => onNavigate('career'),
      };
    }
    if (hasRdUpgrade) {
      return {
        label: 'P&D',
        title: 'Peça pronta para desenvolvimento',
        meta: `${state.resourcePoints} PR disponíveis na fábrica`,
        actionLabel: 'Desenvolver',
        onClick: () => onNavigate('car'),
      };
    }
    if (state.activeRegulation && state.tier === 'F1') {
      return {
        label: `Regulamento ${state.activeRegulation.year}`,
        title: state.activeRegulation.title,
        meta: state.activeRegulation.effectLine,
        actionLabel: 'Ver P&D',
        onClick: () => onNavigate('car'),
      };
    }
    return {
      label: 'Garagem 2.5D',
      title: `Personalize a pintura do ${team.carModel}`,
      meta: `Nº ${playerLivery.carNumber} · ${team.shortName}`,
      actionLabel: 'Abrir Garagem',
      onClick: () => onNavigate('garage'),
    };
  }, [
    state.pendingRegulationSummary,
    state.rival,
    state.player.xp,
    state.resourcePoints,
    state.activeRegulation,
    state.tier,
    hasSkillUpgrade,
    hasRdUpgrade,
    team.carModel,
    team.shortName,
    playerLivery.carNumber,
    onNavigate,
  ]);

  const badgeLabel = isSeasonComplete
    ? 'FINAL'
    : isSprintNext
      ? 'SPRINT'
      : isRainLikely
        ? 'CHUVA'
        : 'AO VIVO';

  return (
    <div className="w-full pb-8 lg:pb-12">
      {/* ==================== CINEMATIC HERO + RIGHT SIDE PANEL (>=1024px) ==================== */}
      <div className="lg:grid lg:grid-cols-[minmax(0,1fr)_320px] xl:grid-cols-[minmax(0,1fr)_356px] w-full">
        {/* MAIN FULL-BLEED HERO (62–70vh) */}
        <section
          aria-label={formatEventAriaLabel(state.tier)}
          className="relative w-full min-h-[64vh] lg:min-h-[66vh] lg:max-h-[760px] flex flex-col justify-between overflow-hidden bg-[#08090C]"
        >
          {/* Background hero photo with slow Ken Burns + 0.3x scroll parallax */}
          <div
            ref={photoParallaxRef}
            className={`absolute inset-0 will-change-transform pointer-events-none ${motionAllowed ? 'apex-fade-in' : ''}`}
          >
            <img
              src={heroBackdrop}
              alt=""
              aria-hidden="true"
              className={`w-full h-full object-cover object-center ${motionAllowed ? 'animate-ken-burns' : ''}`}
            />
          </div>

          {/* Directional dark overlays: stronger on left and bottom */}
          <div
            aria-hidden="true"
            className="absolute inset-0 pointer-events-none"
            style={{
              background:
                'linear-gradient(90deg, rgba(8,9,12,0.94) 0%, rgba(8,9,12,0.78) 38%, rgba(8,9,12,0.32) 72%, rgba(8,9,12,0.42) 100%)',
            }}
          />
          <div
            aria-hidden="true"
            className="absolute inset-0 pointer-events-none"
            style={{
              background:
                'linear-gradient(180deg, rgba(8,9,12,0.42) 0%, rgba(8,9,12,0.08) 42%, rgba(8,9,12,0.82) 86%, #08090C 100%)',
            }}
          />
          {/* Subtle ambient team glow behind car */}
          <div
            aria-hidden="true"
            className="absolute right-[-6%] top-[18%] w-[56%] h-[58%] rounded-full blur-3xl opacity-25 pointer-events-none"
            style={{
              background: `radial-gradient(circle, ${playerLivery.primaryColor} 0%, transparent 70%)`,
            }}
          />

          {/* Player's 2.5D SVG vehicle enlarged & positioned cleanly above leaderboard (0.6x scroll parallax) */}
          <div
            ref={carParallaxRef}
            className={`z-0 absolute will-change-transform pointer-events-none opacity-95 ${
              state.tier === 'KART'
                ? 'right-[-8%] sm:right-[-4%] lg:right-[-2%] xl:right-[2%] bottom-[154px] sm:bottom-[152px] lg:bottom-[142px] w-[72%] sm:w-[56%] lg:w-[48%] max-w-[520px]'
                : 'right-[-20%] sm:right-[-14%] lg:right-[-12%] xl:right-[-8%] bottom-[148px] sm:bottom-[146px] lg:bottom-[136px] w-[98%] sm:w-[78%] lg:w-[70%] max-w-[780px]'
            } ${motionAllowed ? 'apex-car-in' : ''}`}
          >
            <CarCenterpiece
              team={team}
              driverNumber={playerLivery.carNumber}
              driverSurname={playerLivery.driverSurname}
              livery={playerLivery}
              helmet={state.player.helmet}
              tier={state.tier}
              animationsEnabled={false}
              heroMode
            />
          </div>

          {/* Left-aligned title stack (1x scroll parallax) */}
          <div className="relative z-10 flex-1 flex flex-col justify-center px-5 sm:px-8 lg:px-12 xl:px-16 pt-12 sm:pt-16 pb-6 lg:pb-8 max-w-2xl">
            <div
              ref={textParallaxRef}
              className={`will-change-transform ${motionAllowed ? 'apex-slide-up' : ''}`}
            >
              {/* Meta row: single subtle GP badge + thin context */}
              <div className="flex items-center gap-3 mb-3.5 text-xs">
                <span
                  className="px-2 py-0.5 font-mono-num font-medium tracking-wider rounded-sm"
                  style={{
                    backgroundColor: isRainLikely ? 'rgba(255,255,255,0.16)' : team.primaryColor,
                    color: isRainLikely ? '#FFFFFF' : getContrastText(team.primaryColor),
                  }}
                >
                  {badgeLabel}
                </span>
                <span className="text-slate-300 font-light tracking-wide">
                  {TIER_CONFIG[state.tier].label} {state.year}
                  {!isSeasonComplete && ` · Etapa ${state.round + 1}/${state.calendar.length}`}
                </span>
              </div>

              {/* Large thin Event Title (44-56px, weight 500) */}
              <h1 className="apex-screen-title text-white">
                {eventTitle}
              </h1>

              {/* Thin context line synced with race weather forecast */}
              <p className="mt-3 text-sm sm:text-base font-light text-slate-300/95 leading-relaxed">
                {isSeasonComplete
                  ? `${team.name} · ${playerPts} pts na classificação final`
                  : `${nextCircuit?.name ?? ''} · ${raceLaps} voltas · ${weekendForecast ? weekendForecast.headline : `${rainPct}% chuva`} · ${estimatedTemp}°C`}
              </p>

              {/* Live contract objective always visible */}
              {!isSeasonComplete && (
                <div className="mt-3.5 inline-flex items-center gap-2 text-xs sm:text-sm font-medium text-white/95 bg-black/45 backdrop-blur-md border border-white/[0.12] rounded-lg px-3 py-1.5">
                  <span
                    className={`w-2 h-2 rounded-full shrink-0 ${onTarget ? 'bg-emerald-400' : 'bg-red-400'}`}
                    aria-hidden="true"
                  />
                  <span>
                    Meta: Top {targetPosition} no campeonato — você está em {playerRank}º,{' '}
                    {racesRemaining === 1
                      ? 'falta 1 etapa'
                      : `faltam ${racesRemaining} etapas`}
                  </span>
                </div>
              )}

              {/* Primary CTA + quiet simulate & Garage link */}
              <div className="mt-7 flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  onClick={onStartRaceWeekend}
                  className="min-h-[50px] px-7 py-3 rounded-lg font-medium text-sm sm:text-base flex items-center gap-2.5 active:scale-[0.98] hover:brightness-110 transition-all cursor-pointer shadow-2xl"
                  style={{
                    backgroundColor: team.primaryColor,
                    color: getContrastText(team.primaryColor),
                    boxShadow: `0 12px 32px ${team.primaryColor}48`,
                  }}
                >
                  <Play className="w-4 h-4 fill-current" />
                  <span>{isSeasonComplete ? 'Fechar Temporada' : 'Correr fim de semana'}</span>
                </button>

                {!isSeasonComplete && onSimulateRace && (
                  <button
                    type="button"
                    onClick={onSimulateRace}
                    className="min-h-[50px] px-5 py-3 rounded-lg bg-white/[0.08] hover:bg-white/[0.14] backdrop-blur-md text-white font-light text-sm sm:text-base flex items-center gap-2 active:scale-[0.98] transition-all cursor-pointer"
                  >
                    Simular corrida
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => onNavigate('garage')}
                  className="min-h-[44px] px-2 text-sm font-light text-slate-300 hover:text-white inline-flex items-center gap-1.5 transition-colors cursor-pointer"
                >
                  <Palette className="w-4 h-4" style={{ color: playerLivery.primaryColor }} />
                  <span>Garagem 2.5D</span>
                  <ChevronRight className="w-3.5 h-3.5 opacity-70" />
                </button>
              </div>
            </div>
          </div>

          {/* Frosted-glass Leaderboard strip at base of hero (z-20 above car/kart) */}
          <div
            className={`relative z-20 apex-glass-strip border-t border-white/[0.08] px-5 sm:px-8 lg:px-12 xl:px-16 py-3 ${
              motionAllowed ? 'apex-slide-up' : ''
            }`}
          >
            <div className="flex items-center justify-between gap-4 mb-1.5">
              <span className="text-xs text-slate-400 font-medium">Campeonato de Pilotos</span>
              <button
                type="button"
                onClick={() => onNavigate('standings')}
                className="text-xs text-slate-300 hover:text-white inline-flex items-center gap-1 transition-colors cursor-pointer"
              >
                <span>Tabela</span>
                <ArrowRight className="w-3 h-3" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-x-6 gap-y-1">
              {leaderboardRows.map(({ entry, rank, isGapRow }) => {
                const isPlayer = entry.driver.id === state.player.id;
                const dTeam = state.teams.find((t) => t.id === entry.driver.teamId);
                const gap = leaderPts - entry.points;
                return (
                  <div
                    key={entry.driver.id}
                    className={`flex items-center justify-between gap-2.5 py-1.5 ${
                      isGapRow ? 'sm:border-l sm:border-white/[0.12] sm:pl-4' : ''
                    } ${isPlayer ? 'text-white' : 'text-slate-300'}`}
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span
                        className="font-mono-num text-xs w-5 shrink-0"
                        style={isPlayer ? { color: team.primaryColor } : undefined}
                      >
                        {String(rank).padStart(2, '0')}
                      </span>
                      <span
                        className="w-1.5 h-3.5 rounded-full shrink-0"
                        style={{ backgroundColor: dTeam?.primaryColor ?? '#64748B' }}
                        aria-hidden="true"
                      />
                      <span className={`text-sm truncate ${isPlayer ? 'font-medium text-white' : 'font-light'}`}>
                        {entry.driver.surname}
                      </span>
                    </div>
                    <span className="font-mono-num text-sm shrink-0 tabular-nums">
                      <span className={isPlayer ? 'text-white font-medium' : 'text-slate-200'}>
                        {entry.points}
                      </span>
                      <span className="text-xs text-slate-400 ml-1.5">
                        {rank === 1 ? 'LÍD' : `-${gap}`}
                      </span>
                    </span>
                  </div>
                );
              })}
            </div>
          </div>
        </section>

        {/* RIGHT-HAND SIDE PANEL (>=1024px) / GLASS CHIPS STRIP (<1024px) */}
        <aside
          aria-label="Dados do circuito e líder do campeonato"
          className="bg-[#0B0D12] lg:border-l border-t lg:border-t-0 border-white/[0.08] flex flex-col justify-between"
        >
          {/* Circuit Map + Data Chips */}
          <div className="p-5 sm:p-6 lg:p-7 flex-1 flex flex-col justify-between gap-5">
            {nextCircuit && !isSeasonComplete ? (
              <>
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <span className="text-xs text-slate-400 block">Circuito</span>
                    <div className="font-display text-2xl font-medium text-white leading-tight mt-0.5">
                      {nextCircuit.city}
                    </div>
                    <div className="text-xs text-slate-400 mt-0.5">
                      {nextCircuit.trackType} · Pneu {nextCircuit.tyreWear.toLowerCase()}
                    </div>
                  </div>
                  <span className="text-xl shrink-0" aria-hidden="true">{nextCircuit.flag}</span>
                </div>

                {/* Mini SVG Track Map */}
                <div className="w-full h-[126px] lg:h-[154px] flex items-center justify-center rounded-lg bg-white/[0.025] px-4 py-3">
                  <svg
                    viewBox="0 0 400 260"
                    className="w-full h-full overflow-visible"
                    aria-label={`Traçado de ${nextCircuit.name}`}
                  >
                    <path
                      d={nextCircuit.svgPath}
                      fill="none"
                      stroke="rgba(255,255,255,0.12)"
                      strokeWidth="12"
                      strokeLinejoin="round"
                      strokeLinecap="round"
                    />
                    <path
                      d={nextCircuit.svgPath}
                      fill="none"
                      stroke={team.primaryColor}
                      strokeWidth="3.5"
                      strokeLinejoin="round"
                      strokeLinecap="round"
                    />
                  </svg>
                </div>

                {/* Glass Chips Strip */}
                <div className="grid grid-cols-3 gap-2">
                  <div className="apex-glass-chip rounded-lg px-3 py-2.5">
                    <div className="flex items-center gap-1 text-xs text-slate-400">
                      <Compass className="w-3.5 h-3.5 shrink-0" />
                      <span>Ext.</span>
                    </div>
                    <div className="font-mono-num text-sm font-medium text-white mt-1">
                      {nextCircuit.lengthKm.toFixed(2)} km
                    </div>
                  </div>

                  <div className="apex-glass-chip rounded-lg px-3 py-2.5">
                    <div className="flex items-center gap-1 text-xs text-slate-400">
                      <CloudRain className="w-3.5 h-3.5 shrink-0" />
                      <span>Chuva</span>
                    </div>
                    <div className="font-mono-num text-sm font-medium text-white mt-1">
                      {rainPct}%
                    </div>
                  </div>

                  <div className="apex-glass-chip rounded-lg px-3 py-2.5">
                    <div className="flex items-center gap-1 text-xs text-slate-400">
                      <Thermometer className="w-3.5 h-3.5 shrink-0" />
                      <span>Temp.</span>
                    </div>
                    <div className="font-mono-num text-sm font-medium text-white mt-1">
                      {estimatedTemp}°C
                    </div>
                  </div>
                </div>
              </>
            ) : (
              <div className="py-6">
                <span className="text-xs text-slate-400 block">Temporada {state.year}</span>
                <div className="font-display text-3xl font-medium text-white mt-1">
                  Calendário concluído
                </div>
                <p className="text-sm font-light text-slate-400 mt-2">
                  Avance para a cerimônia de encerramento e negocie o contrato da próxima temporada.
                </p>
              </div>
            )}
          </div>

          {/* Championship Leader Card in their team color with large number */}
          {leader && (
            <button
              type="button"
              onClick={() => onNavigate('standings')}
              className="w-full p-5 sm:p-6 lg:p-7 text-left flex items-end justify-between gap-4 hover:brightness-105 active:scale-[0.99] transition-all cursor-pointer"
              style={{
                backgroundColor: leaderTeam.primaryColor,
                color: leaderTextColor,
              }}
            >
              <div className="min-w-0">
                <span className="text-xs opacity-80 block">
                  Líder do campeonato
                </span>
                <div className="font-display text-3xl font-medium leading-none mt-1 truncate">
                  {leader.driver.name}
                </div>
                <div className="text-xs opacity-85 mt-1.5 truncate">
                  {leaderTeam.shortName} · <span className="font-mono-num">{leader.points} pts</span>
                </div>
              </div>
              <div className="font-display text-6xl lg:text-7xl font-light leading-[0.82] tabular-nums shrink-0 opacity-95">
                #{leader.driver.number}
              </div>
            </button>
          )}
        </aside>
      </div>

      {/* ==================== BELOW HERO: MAX 2 FLAT-LINE BLOCKS ==================== */}
      <div className="px-5 sm:px-8 lg:px-12 xl:px-16 pt-8 lg:pt-10 max-w-[1440px]">
        {state.lastDeclineNote && state.round === 0 && (
          <div className="mb-6 pb-4 border-b border-white/[0.08] text-sm text-slate-200">
            <span className="text-white font-medium">Condição física ({state.player.age} anos):</span>{' '}
            <span className="font-light text-slate-300">{state.lastDeclineNote}</span>
          </div>
        )}

        <div className="apex-hairline-list">
          {/* Block 1: Próxima decisão */}
          <button
            type="button"
            onClick={nextDecision.onClick}
            className="w-full py-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-left group cursor-pointer"
          >
            <div className="flex items-start sm:items-center gap-4 min-w-0">
              <span className="w-9 h-9 rounded-lg bg-white/[0.045] flex items-center justify-center shrink-0 text-slate-200">
                {hasSkillUpgrade ? (
                  <Zap className="w-4 h-4" style={{ color: team.primaryColor }} />
                ) : hasRdUpgrade ? (
                  <Wrench className="w-4 h-4" style={{ color: team.primaryColor }} />
                ) : (
                  <Palette className="w-4 h-4" style={{ color: playerLivery.primaryColor }} />
                )}
              </span>
              <div className="min-w-0">
                <span className="text-xs text-slate-400 block">{nextDecision.label}</span>
                <div className="text-base sm:text-lg font-medium text-white truncate">
                  {nextDecision.title}
                </div>
                <div className="text-sm font-light text-slate-400 truncate mt-0.5">
                  {nextDecision.meta}
                </div>
              </div>
            </div>
            <span className="inline-flex items-center gap-1.5 text-sm text-slate-200 group-hover:text-white shrink-0 pl-13 sm:pl-0">
              <span>{nextDecision.actionLabel}</span>
              <ArrowRight className="w-4 h-4 transition-transform group-hover:translate-x-1" />
            </span>
          </button>

          {/* Block 2: Resumo da temporada */}
          <div className="py-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
            <div className="flex flex-wrap items-baseline gap-x-8 gap-y-3">
              <div>
                <span className="text-xs text-slate-400 block">Sua posição</span>
                <span className="font-display text-3xl font-medium text-white tabular-nums">
                  {playerRank}º
                </span>
                <span className="font-mono-num text-sm text-slate-400 ml-2">
                  {playerPts} pts
                </span>
              </div>

              <div>
                <span className="text-xs text-slate-400 block">Vitórias / Pódios / Poles</span>
                <span className="font-mono-num text-base font-medium text-white tabular-nums">
                  {wins} / {podiums} / {poles}
                </span>
              </div>

              <div>
                <span className="text-xs text-slate-400 block">Popularidade</span>
                <span className="text-sm font-medium text-white">
                  {popInfo.title}
                </span>
                <span className="font-mono-num text-sm text-slate-400 ml-1.5">
                  {popValue}
                </span>
              </div>

              {state.rival && (
                <div>
                  <span className="text-xs text-slate-400 block">Duelo com rival</span>
                  <span className="text-sm font-medium text-white">
                    {state.rival.name.split(' ').pop()}
                  </span>
                  <span className="font-mono-num text-sm text-slate-400 ml-1.5">
                    {state.rival.playerWinsH2H}–{state.rival.rivalWinsH2H}
                  </span>
                </div>
              )}
            </div>

            <button
              type="button"
              onClick={() => onNavigate('career')}
              className="inline-flex items-center gap-1.5 text-sm text-slate-300 hover:text-white transition-colors cursor-pointer shrink-0 self-start lg:self-auto"
            >
              <span>Detalhes da carreira</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
