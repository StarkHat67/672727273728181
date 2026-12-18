import React, { Suspense, lazy, useEffect, useMemo, useState } from 'react';
import { AnimatePresence, MotionConfig, motion } from 'framer-motion';
import { AlertTriangle, Download, ShieldAlert, Smartphone, Trophy, Volume2, VolumeX, X } from 'lucide-react';
import { ACHIEVEMENTS } from './data/achievements';
import { CIRCUITS } from './data/circuits';
import { SKILL_TREE } from './data/skills';
import { TIER_CONFIG } from './data/teams';
import {
  activateOwnerModeState,
  advanceRivalArc,
  checkDominantClinch,
  computeLegacySummary,
  evaluateEventOutcome,
  finalizeSeasonAndAdvance,
  generateTransferRumors,
  getCareerRoundStamp,
  getCarUpgradeCost,
  getDriverStandings,
  getPerRaceSalary,
  getPersonalExpenseCosts,
  getPlayerOverallRating,
  getPlayerTeam,
  getRaceRpGain,
  getRaceXpGain,
  getSkillUpgradeCost,
  getTeamStandings,
  getTierSkillCap,
  mulberry32,
  ownerHireOrSwapDriver,
  ownerReleaseTeammate,
  ownerUpgradeFacilityWithBudget,
  ownerUpgradeStaff,
  pickWeightedEvent,
  processDelayedFlagConsequences,
  recruitJuniorProtege,
  resolveRivalArcChoice,
  SPRINT_POINTS,
} from './engine/careerEngine';
import type { RaceCarState } from './engine/raceEngine';
import { soundFX } from './engine/sound';
import { exportSaveJSON, loadSettings, saveCareerState, saveSettings } from './engine/storage';
import {
  ActiveSponsorContract,
  CareerState,
  CarLivery,
  CarUpgrades,
  ContractOffer,
  EventOption,
  GameSettings,
  HelmetConfig,
  MainTab,
  RaceWeekendResult,
  RdAllocation,
  SkillKey,
  TeamFacilities,
} from './types/game';

const TitleAndCreate = lazy(() =>
  import('./components/TitleAndCreate').then((m) => ({ default: m.TitleAndCreate }))
);
const DashboardHome = lazy(() =>
  import('./components/DashboardHome').then((m) => ({ default: m.DashboardHome }))
);
const TopNavBar = lazy(() =>
  import('./components/TopNavBar').then((m) => ({ default: m.TopNavBar }))
);
const RaceWeekendView = lazy(() =>
  import('./components/RaceWeekendView').then((m) => ({ default: m.RaceWeekendView }))
);
const SeasonEndAndContracts = lazy(() =>
  import('./components/SeasonEndAndContracts').then((m) => ({ default: m.SeasonEndAndContracts }))
);
const SecondaryViews = lazy(() =>
  import('./components/SecondaryViews').then((m) => ({ default: m.SecondaryViews }))
);
const NarrativeEventModal = lazy(() =>
  import('./components/NarrativeEventModal').then((m) => ({ default: m.NarrativeEventModal }))
);
const SocialFeedView = lazy(() =>
  import('./components/SocialFeedView').then((m) => ({ default: m.SocialFeedView }))
);
const TrophyRoomView = lazy(() =>
  import('./components/TrophyRoomView').then((m) => ({ default: m.TrophyRoomView }))
);
const OwnerModeView = lazy(() =>
  import('./components/OwnerModeView').then((m) => ({ default: m.OwnerModeView }))
);
const AcademyView = lazy(() =>
  import('./components/AcademyView').then((m) => ({ default: m.AcademyView }))
);
const RegulationModal = lazy(() =>
  import('./components/RegulationModal').then((m) => ({ default: m.RegulationModal }))
);
const ExperimentalModesHub = lazy(() =>
  import('./components/ExperimentalModesHub').then((m) => ({ default: m.ExperimentalModesHub }))
);
const GarageView = lazy(() =>
  import('./components/GarageView').then((m) => ({ default: m.GarageView }))
);
const GarageView = lazy(() =>
  import('./components/GarageView').then((m) => ({ default: m.GarageView }))
);

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
}

interface ToastMsg {
  id: string;
  title: string;
  subtitle: string;
  isTrophy?: boolean;
}

const RIVAL_WIN_QUOTES = [
  'Você levou a melhor hoje, mas na próxima freada não vou aliviar.',
  'Aproveite o troféu — já estamos analisando sua telemetria curva por curva.',
  'Boa ultrapassagem, mas a temporada ainda é longa.',
  'Hoje você teve sorte na estratégia. Nos vemos no próximo treino.',
];

const RIVAL_LOSS_QUOTES = [
  'Viu a cor do meu aerofólio traseiro? Ainda falta ritmo para me passar!',
  'Quando quiser disputar de verdade, tente acompanhar meu segundo setor.',
  'Mais uma na conta! Essa briga interna está ficando fácil demais.',
  'Seu engenheiro precisa de um plano B se quiser me alcançar.',
];

const LazyFallback = (
  <div className="min-h-[60vh] flex items-center justify-center text-sm text-slate-400">
    Carregando telemetria...
  </div>
);

export default function App() {
  const [career, setCareer] = useState<CareerState | null>(null);
  const [activeTab, setActiveTab] = useState<MainTab>('team');
  const [settings, setSettings] = useState<GameSettings>(() => loadSettings());
  const [showSettingsModal, setShowSettingsModal] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [toasts, setToasts] = useState<ToastMsg[]>([]);
  const [deferredInstallPrompt, setDeferredInstallPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [isInstalledPWA, setIsInstalledPWA] = useState(false);
  const [expModeTab, setExpModeTab] = useState<'challenges' | 'daily' | 'sandbox' | null>(null);

  useEffect(() => {
    const standalone =
      window.matchMedia('(display-mode: standalone)').matches ||
      (window.navigator as unknown as { standalone?: boolean }).standalone === true;
    setIsInstalledPWA(standalone);

    const onBeforeInstall = (e: Event) => {
      e.preventDefault();
      setDeferredInstallPrompt(e as BeforeInstallPromptEvent);
    };
    const onInstalled = () => {
      setIsInstalledPWA(true);
      setDeferredInstallPrompt(null);
    };
    window.addEventListener('beforeinstallprompt', onBeforeInstall);
    window.addEventListener('appinstalled', onInstalled);
    return () => {
      window.removeEventListener('beforeinstallprompt', onBeforeInstall);
      window.removeEventListener('appinstalled', onInstalled);
    };
  }, []);

  useEffect(() => {
    soundFX.enabled = settings.soundEnabled;
    saveSettings(settings);
  }, [settings]);

  useEffect(() => {
    if (career) {
      const res = saveCareerState(career);
      setSaveError(res.ok ? null : res.error ?? 'Erro ao salvar progresso no navegador.');
    } else {
      setSaveError(null);
    }
  }, [career]);

  useEffect(() => {
    if (!showSettingsModal) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setShowSettingsModal(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [showSettingsModal]);

  const pushToast = (title: string, subtitle: string, isTrophy = false) => {
    const id = `${Date.now()}_${Math.random()}`;
    setToasts((prev) => [...prev, { id, title, subtitle, isTrophy }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 4400);
  };

  const evaluateAchievements = (
    next: CareerState,
    extra?: { perfectPit?: boolean; lastResult?: RaceWeekendResult; ignoredTeamOrder?: boolean }
  ) => {
    const unlocked = new Set(next.unlockedAchievements);
    const newlyUnlocked: string[] = [];

    const tryUnlock = (id: string, condition: boolean) => {
      if (condition && !unlocked.has(id)) {
        unlocked.add(id);
        newlyUnlocked.push(id);
      }
    };

    const totalWins =
      next.careerHistory.reduce((s, c) => s + c.wins, 0) +
      next.seasonResults.filter((r) => r.finishPos === 1).length;
    const totalPodiums =
      next.careerHistory.reduce((s, c) => s + c.podiums, 0) +
      next.seasonResults.filter((r) => r.finishPos <= 3).length;
    const f1Titles = next.careerHistory.filter((c) => c.tier === 'F1' && c.champion).length;

    const r = extra?.lastResult;
    const team = getPlayerTeam(next);

    tryUnlock('ach_first_race', next.seasonResults.length >= 1 || next.careerHistory.length >= 1);
    tryUnlock('ach_first_points', Boolean(r && r.points > 0));
    tryUnlock('ach_first_podium', Boolean(r && r.finishPos <= 3));
    tryUnlock('ach_first_pole', Boolean(r && r.pole));
    tryUnlock('ach_first_win', Boolean(r && r.finishPos === 1));
    tryUnlock('ach_first_fl', Boolean(r && r.fastestLap));
    tryUnlock('ach_hat_trick', Boolean(r && r.finishPos === 1 && r.pole && r.fastestLap));
    tryUnlock('ach_grand_slam', Boolean(r && r.finishPos === 1 && r.pole && r.fastestLap && r.ledAllLaps));
    tryUnlock('ach_p20_to_p1', Boolean(r && r.finishPos === 1 && r.gridPos >= 15));
    tryUnlock('ach_rain_win', Boolean(r && r.finishPos === 1 && r.wasWet));
    tryUnlock('ach_tyre_whisperer', Boolean(r && !r.dnf && r.points > 0 && (r.minTyreHealth ?? 100) < 20));
    tryUnlock('ach_no_pit_gamble', Boolean(r && r.hadRedFlag && r.finishPos <= 3));
    tryUnlock('ach_dotd', Boolean(r && r.driverOfTheDay === next.player.name));
    tryUnlock(
      'ach_five_streak',
      next.seasonResults.length >= 5 && next.seasonResults.slice(-5).every((sr) => sr.finishPos === 1)
    );
    tryUnlock(
      'ach_all_clean',
      next.round >= next.calendar.length && next.seasonResults.length > 0 && next.seasonResults.every((sr) => !sr.dnf)
    );
    tryUnlock('ach_monaco_win', Boolean(r && r.finishPos === 1 && r.circuitId === 'monaco'));
    tryUnlock('ach_interlagos_win', Boolean(r && r.finishPos === 1 && r.circuitId === 'interlagos'));
    tryUnlock('ach_brazil_pride', Boolean(r && r.finishPos === 1 && r.circuitId === 'interlagos' && next.tier === 'F1'));
    tryUnlock('ach_monza_win', Boolean(r && r.finishPos === 1 && r.circuitId === 'monza'));
    tryUnlock('ach_spa_win', Boolean(r && r.finishPos === 1 && r.circuitId === 'spa'));
    tryUnlock('ach_silverstone_win', Boolean(r && r.finishPos === 1 && r.circuitId === 'silverstone'));
    tryUnlock('ach_perfect_pit', Boolean(extra?.perfectPit));
    tryUnlock('ach_10_wins', totalWins >= 10);
    tryUnlock('ach_50_podiums', totalPodiums >= 50);

    tryUnlock('ach_reach_f4', next.tier === 'F4');
    tryUnlock('ach_reach_f3', next.tier === 'F3');
    tryUnlock('ach_reach_f2', next.tier === 'F2');
    tryUnlock('ach_reach_f1', next.tier === 'F1');
    tryUnlock('ach_ferrari_seat', next.tier === 'F1' && team.id === 'f1_ferrari');
    tryUnlock('ach_f1_champ', f1Titles >= 1);
    tryUnlock('ach_multi_champ', f1Titles >= 2);
    tryUnlock('ach_dynasty', f1Titles >= 4);
    tryUnlock('ach_veteran', next.careerHistory.length >= 10);
    tryUnlock('ach_legend_diff', Boolean(r && r.finishPos === 1 && next.tier === 'F1' && next.difficulty === 'Lenda'));
    tryUnlock('ach_underdog_podium', Boolean(r && r.finishPos <= 3 && next.tier === 'F1' && team.carRating < 82));
    tryUnlock('ach_underdog_win', Boolean(r && r.finishPos === 1 && next.tier === 'F1' && team.carRating < 83));

    tryUnlock('ach_team_player', next.player.stats.relacaoEquipe >= 90);
    tryUnlock('ach_eng_bond', next.player.stats.confiancaEngenheiro >= 90);
    tryUnlock('ach_media_star', next.player.stats.fama >= 85 && next.player.stats.fas >= 500000);
    tryUnlock('ach_first_trait', next.player.traits.length >= 2);
    tryUnlock('ach_four_traits', next.player.traits.length >= 4);
    tryUnlock('ach_millionaire', next.player.balance >= 10000);
    tryUnlock('ach_number_one', next.tier === 'F1' && next.player.role === 'Primeiro Piloto');
    tryUnlock('ach_rival_max', Boolean(next.rival && next.rival.intensity >= 90));
    tryUnlock('ach_rival_crush', Boolean(next.rival && next.rival.playerWinsH2H >= 5));
    tryUnlock('ach_team_order_rebel', Boolean(extra?.ignoredTeamOrder && r && r.points > 0));
    tryUnlock('ach_event_15', Object.keys(next.eventCooldowns).length >= 15);
    tryUnlock('ach_reg_survivor', Boolean(r && r.round === 1 && r.finishPos === 1 && next.flags['reg_shift_year']));
    tryUnlock('ach_car_95', team.carRating >= 95);
    tryUnlock('ach_owner_unlock', next.player.isTeamOwner);
    tryUnlock('ach_skill_max', Object.values(next.player.skills).some((v) => v >= 10));
    tryUnlock('ach_all_skills_6', Object.values(next.player.skills).every((v) => v >= 6));

    if (newlyUnlocked.length > 0) {
      let bonusXp = 0;
      let bonusFame = 0;
      newlyUnlocked.forEach((id) => {
        const def = ACHIEVEMENTS.find((a) => a.id === id);
        if (def) {
          bonusXp += def.xpReward;
          bonusFame += def.fameReward;
          pushToast(`Conquista: ${def.title}`, def.description, true);
        }
      });
      soundFX.achievement();
      return {
        ...next,
        unlockedAchievements: Array.from(unlocked),
        player: {
          ...next.player,
          xp: next.player.xp + bonusXp,
          stats: {
            ...next.player.stats,
            fama: Math.min(100, next.player.stats.fama + bonusFame),
          },
        },
      };
    }

    return next;
  };

  const activeTeam = useMemo(() => (career ? getPlayerTeam(career) : null), [career]);

  const handleStartRaceWeekend = () => {
    if (!career) return;
    if (career.round >= career.calendar.length) {
      setCareer({ ...career, phase: 'SEASON_END' });
    } else {
      setCareer({ ...career, phase: 'WEEKEND' });
    }
  };

  const handleCompleteWeekend = (payload: {
    result: RaceWeekendResult;
    finalOrder: RaceCarState[];
    sprintOrder?: RaceCarState[];
    practiceBonus: { pace: number; quali: number; tyre: number };
    moralDelta: number;
    trustDelta: number;
    teamRelDelta: number;
    perfectPit: boolean;
    ignoredTeamOrder?: boolean;
    teammateRelDelta?: number;
    swapOrderEvent?: { outcome: 'accepted' | 'refused'; teammateId: string; teammateName: string; lap: number };
    pressDeltas?: { moral: number; popularidade: number; relacaoEquipe: number };
  }) => {
    if (!career) return;
    const team = getPlayerTeam(career);
    const tierCfg = TIER_CONFIG[career.tier];
    const newDriverPts = { ...career.driverPoints };
    const newTeamPts = { ...career.teamPoints };

    // F1 Sprint points (8-7-6-5-4-3-2-1, no fastest lap point)
    if (payload.sprintOrder && payload.sprintOrder.length > 0 && career.tier === 'F1') {
      payload.sprintOrder.forEach((car, idx) => {
        if (car.dnf || idx >= SPRINT_POINTS.length) return;
        const pts = SPRINT_POINTS[idx];
        newDriverPts[car.driverId] = (newDriverPts[car.driverId] ?? 0) + pts;
        newTeamPts[car.teamId] = (newTeamPts[car.teamId] ?? 0) + pts;
      });
    }

    let flDriverId = '';
    let bestLap = 99999;
    payload.finalOrder.forEach((c) => {
      if (!c.dnf && c.bestLapSec < bestLap) {
        bestLap = c.bestLapSec;
        flDriverId = c.driverId;
      }
    });

    payload.finalOrder.forEach((car, idx) => {
      if (car.dnf) return;
      if (idx < tierCfg.pointsSystem.length) {
        const pts =
          tierCfg.pointsSystem[idx] +
          (tierCfg.fastestLapPoint && car.driverId === flDriverId && idx < 10 ? 1 : 0);
        newDriverPts[car.driverId] = (newDriverPts[car.driverId] ?? 0) + pts;
        newTeamPts[car.teamId] = (newTeamPts[car.teamId] ?? 0) + pts;
      }
    });

    const r = payload.result;
    const { lapPositions: _omitLapPositions, ...compactResult } = r;

    const xpGain = getRaceXpGain(career, r);
    const prGain = getRaceRpGain(career, r);

    // 2.1 Trait effects on reputation, fame, morale & fans
    const hasColdMind = career.player.traits.includes('Mente Fria');
    const hasFanIdol = career.player.traits.includes('Ídolo da Arquibancada');
    const hasMediaDarling = career.player.traits.includes('Queridinho da Mídia');
    const hasEliteAthlete = career.player.traits.includes('Atleta de Elite');

    const rawRepDelta = r.finishPos === 1 ? 3 : r.finishPos <= 3 ? 2 : r.finishPos <= 10 ? 1 : r.dnf ? -1 : 0;
    const repDelta = rawRepDelta < 0 && hasMediaDarling ? Math.round(rawRepDelta * 0.5) : rawRepDelta;

    const rawFameDelta = r.finishPos === 1 ? 4 : r.finishPos <= 3 ? 2 : 0;
    const fameDelta = rawFameDelta > 0 && hasMediaDarling ? rawFameDelta + 2 : rawFameDelta;

    const press = payload.pressDeltas ?? { moral: 0, popularidade: 0, relacaoEquipe: 0 };
    const rawMoralDelta = payload.moralDelta + press.moral + (r.finishPos <= 3 ? 5 : 0);
    const moralDelta = rawMoralDelta < 0 && hasColdMind ? Math.round(rawMoralDelta * 0.5) : rawMoralDelta;
    const basePopGain = r.finishPos === 1 ? 4 : r.finishPos <= 3 ? 2 : r.finishPos <= 10 ? 1 : 0;
    const rawNextPop = Math.max(
      0,
      Math.min(100, (career.player.stats.popularidade ?? 30) + basePopGain + press.popularidade)
    );
    const nextLowPopStreak = rawNextPop < 20 ? (career.lowPopStreak ?? 0) + 1 : 0;
    const lowPopTeamPenalty = nextLowPopStreak >= 2 ? -1 : 0;
    const permMoralFloor = Math.min(40, 10 + (career.permanentMoralBonus ?? 0));

    const rawFanGain = r.finishPos <= 3 ? 12000 : r.finishPos <= 10 ? 4500 : 1000;
    const fanGain = hasFanIdol ? Math.round(rawFanGain * 1.25) : rawFanGain;

    // 2.2 & 2.3 & 4 Inter-race physical recovery (-2 + academia + Atleta de Elite +3 + Fisio Pessoal +3)
    const physDelta = -2 + team.facilities.academia + (hasEliteAthlete ? 3 : 0) + (career.hasPersonalPhysio ? 3 : 0);
    const nextFormaFisica = Math.max(35, Math.min(100, career.player.stats.formaFisica + physDelta));

    // 4. Staggered salary per race + 3% win bonus
    const perRaceSalary = getPerRaceSalary(career);
    const winBonusEarned =
      r.finishPos === 1 ? (career.contractWinBonus ?? Math.round(career.player.salary * 0.03)) : 0;

    // 2.9 Rival Head-to-Head update with varied quotes
    let nextRival = career.rival;
    if (nextRival) {
      const rivalIdx = payload.finalOrder.findIndex((c) => c.driverId === nextRival!.driverId);
      const playerIdx = payload.finalOrder.findIndex((c) => c.isPlayer);
      if (rivalIdx >= 0 && playerIdx >= 0) {
        const wonH2H = playerIdx < rivalIdx;
        const quoteIdx = Math.abs(career.seed + career.year * 13 + r.round * 7) % RIVAL_WIN_QUOTES.length;
        let quote: string;
        if (r.dnf) {
          quote = 'Abandonar assim facilita minha vida no campeonato. Nos vemos na próxima.';
        } else if (Math.abs(playerIdx - rivalIdx) <= 1 && wonH2H) {
          quote = 'Fechei a porta tarde demais dessa vez — na próxima freada não vai passar.';
        } else {
          quote = wonH2H ? RIVAL_WIN_QUOTES[quoteIdx] : RIVAL_LOSS_QUOTES[quoteIdx];
        }
        nextRival = {
          ...nextRival,
          playerWinsH2H: nextRival.playerWinsH2H + (wonH2H ? 1 : 0),
          rivalWinsH2H: nextRival.rivalWinsH2H + (wonH2H ? 0 : 1),
          intensity: Math.min(100, nextRival.intensity + (Math.abs(playerIdx - rivalIdx) <= 2 ? 6 : 2)),
          lastQuote: quote,
        };
      }
    }

    const updatedResults = [...career.seasonResults, compactResult];
    const topLeader = getDriverStandings({
      ...career,
      driverPoints: newDriverPts,
      seasonResults: updatedResults,
    })[0];

    const newsHeadline =
      r.finishPos === 1
        ? `${career.player.name} brilha e vence o ${r.gpName}!`
        : r.finishPos <= 3
          ? `Pódio para ${career.player.name} (${r.finishPos}º) no ${r.gpName}`
          : r.dnf
            ? `Dia duro: ${career.player.name} abandona o ${r.gpName}`
            : `${career.player.name} fecha o ${r.gpName} em P${r.finishPos}`;

    const leaderLine = topLeader
      ? ` Líder do campeonato: ${topLeader.driver.name} (${topLeader.points} pts).`
      : '';
    const newsSummary = `${r.podium[0]?.name} venceu a prova com ${r.driverOfTheDay} eleito Piloto do Dia.${leaderLine}`;

    const nextRound = career.round + 1;
    let updated: CareerState = {
      ...career,
      round: nextRound,
      phase: nextRound >= career.calendar.length ? 'SEASON_END' : 'RACE_HUB',
      driverPoints: newDriverPts,
      teamPoints: newTeamPts,
      seasonResults: updatedResults,
      resourcePoints: career.resourcePoints + prGain,
      rival: nextRival,
      nextRacePaceBonus: 0,
      nextRaceQualiBonus: 0,
      nextRaceTyreBonus: 0,
      lowPopStreak: nextLowPopStreak,
      teammateRel: Math.max(0, Math.min(100, (career.teammateRel ?? 65) + (payload.teammateRelDelta ?? 0))),
      // 2.9 Progressive tutorial step 1 -> 2 after completing a race
      tutorialStep: career.tutorialStep === 1 ? 2 : career.tutorialStep,
      newsFeed: [
        {
          id: `news_r_${career.year}_${r.round}`,
          dateLabel: `${career.tier} · Etapa ${r.round}`,
          headline: newsHeadline,
          summary: newsSummary,
          category: 'Corrida' as const,
          highlight: r.finishPos <= 3,
        },
        ...(payload.swapOrderEvent
          ? [
              {
                id: `news_swap_${career.year}_${r.round}`,
                dateLabel: `Bastidores · Etapa ${r.round}`,
                headline:
                  payload.swapOrderEvent.outcome === 'refused'
                    ? `CLIMA QUENTE: ${payload.swapOrderEvent.teammateName} recusa ordem de equipe!`
                    : `Troca de posições na ${team.shortName} durante o ${r.gpName}`,
                summary:
                  payload.swapOrderEvent.outcome === 'refused'
                    ? `Na volta ${payload.swapOrderEvent.lap}, o companheiro ignorou a ordem de ceder a vaga a ${career.player.surname}. A rivalidade interna pode explodir!`
                    : `Na volta ${payload.swapOrderEvent.lap}, ${payload.swapOrderEvent.teammateName} cedeu passagem para ${career.player.surname}, mas o clima nos boxes ficou mais tenso.`,
                category: 'Bastidores' as const,
                highlight: payload.swapOrderEvent.outcome === 'refused',
              },
            ]
          : []),
        ...(lowPopTeamPenalty < 0
          ? [
              {
                id: `news_pop_low_${career.year}_${r.round}`,
                dateLabel: `Bastidores · Etapa ${r.round}`,
                headline: `Pressão sobre ${career.player.surname}: baixa popularidade preocupa diretoria`,
                summary: 'Com popularidade abaixo de 20 por corridas seguidas, a relação com a equipe caiu (-1).',
                category: 'Bastidores' as const,
              },
            ]
          : []),
        ...career.newsFeed,
      ].slice(0, 40),
      player: {
        ...career.player,
        xp: career.player.xp + xpGain,
        balance: career.player.balance + perRaceSalary + winBonusEarned,
        stats: {
          ...career.player.stats,
          reputacao: Math.max(0, Math.min(100, career.player.stats.reputacao + repDelta)),
          fama: Math.max(0, Math.min(100, career.player.stats.fama + fameDelta)),
          popularidade: rawNextPop,
          moral: Math.max(permMoralFloor, Math.min(100, career.player.stats.moral + moralDelta)),
          confiancaEngenheiro: Math.max(
            10,
            Math.min(100, career.player.stats.confiancaEngenheiro + payload.trustDelta)
          ),
          relacaoEquipe: Math.max(
            10,
            Math.min(
              100,
              career.player.stats.relacaoEquipe + payload.teamRelDelta + press.relacaoEquipe + lowPopTeamPenalty
            )
          ),
          formaFisica: nextFormaFisica,
          fas: career.player.stats.fas + fanGain,
        },
      },
    };

    // Event-driven rival arc progression (provocacao -> duelo -> coletiva -> climax -> desfecho)
    const controversialPress = (press.popularidade ?? 0) >= 4 || (press.relacaoEquipe ?? 0) <= -3;
    const arcRes = advanceRivalArc(updated, compactResult, {
      hadIncidentWithRival: payload.swapOrderEvent?.outcome === 'refused',
      controversialPress,
    });
    updated = {
      ...updated,
      rival: arcRes.nextRival,
      newsFeed: arcRes.arcNews ? [arcRes.arcNews, ...updated.newsFeed].slice(0, 40) : updated.newsFeed,
      player: {
        ...updated.player,
        stats: {
          ...updated.player.stats,
          popularidade: Math.max(
            0,
            Math.min(100, (updated.player.stats.popularidade ?? 30) + arcRes.popularityBonus)
          ),
        },
      },
    };

    // Delayed consequences of past narrative choices (2–6 races later)
    const delayedRes = processDelayedFlagConsequences(updated);
    updated = delayedRes.state;

    // Internal rivalry arc triggered or escalated when teammate refuses swap order
    if (payload.swapOrderEvent?.outcome === 'refused') {
      const mate = payload.swapOrderEvent;
      if (!updated.rival || updated.rival.driverId === mate.teammateId) {
        updated = {
          ...updated,
          rival: updated.rival
            ? {
                ...updated.rival,
                intensity: Math.min(100, updated.rival.intensity + 20),
                incidents: updated.rival.incidents + 1,
                lastQuote: 'Não vou abrir passagem só porque mandaram no rádio.',
              }
            : {
                driverId: mate.teammateId,
                name: mate.teammateName,
                teamId: team.id,
                intensity: 58,
                playerWinsH2H: 0,
                rivalWinsH2H: 1,
                incidents: 1,
                lastQuote: 'Não vou abrir passagem só porque mandaram no rádio.',
                arcChapter: 'provocacao',
                arcLog: [`Recusou ordem de troca na volta ${mate.lap} do ${r.gpName}.`],
              },
        };
      } else if ((updated.teammateRel ?? 65) < 40) {
        updated = {
          ...updated,
          rival: {
            driverId: mate.teammateId,
            name: mate.teammateName,
            teamId: team.id,
            intensity: 65,
            playerWinsH2H: 0,
            rivalWinsH2H: 1,
            incidents: 1,
            lastQuote: 'A garagem virou guerra aberta. Cada um por si na pista.',
            arcChapter: 'provocacao',
            arcLog: [`Guerra interna iniciada após recusa no ${r.gpName}.`],
          },
        };
      }
    }

    // Mid-season transfer rumors (after 60% of races, once per year)
    const midThreshold = Math.ceil(career.calendar.length * 0.6);
    if (
      updated.phase === 'RACE_HUB' &&
      nextRound >= midThreshold &&
      career.midSeasonRumorsYear !== career.year
    ) {
      const rumorRng = mulberry32(updated.seed + updated.year * 503 + nextRound * 37);
      const { rumors, news } = generateTransferRumors(updated, `Mercado · Etapa ${r.round}`, rumorRng);
      updated = {
        ...updated,
        midSeasonRumorsYear: career.year,
        activeRumors: [...rumors, ...(updated.activeRumors ?? [])].slice(0, 8),
        newsFeed: [...news, ...updated.newsFeed].slice(0, 40),
      };
    }

    if (checkDominantClinch(updated)) {
      updated = {
        ...updated,
        flags: { ...updated.flags, dominant_champ_year: true },
      };
    }

    if (updated.phase === 'RACE_HUB') {
      const rng = mulberry32(updated.seed + updated.year * 17 + updated.round * 59);
      if (rng() < 0.55) {
        const ev = pickWeightedEvent(updated);
        if (ev) {
          updated.pendingEvent = ev;
        }
      }
    }

    updated = evaluateAchievements(updated, {
      perfectPit: payload.perfectPit,
      lastResult: r,
      ignoredTeamOrder: payload.ignoredTeamOrder,
    });
    if (r.round === 1 && updated.flags['reg_shift_year']) {
      updated = { ...updated, flags: { ...updated.flags, reg_shift_year: false } };
    }
    setCareer(updated);
    setActiveTab('team');

    // Generate 5–8 fictional paddock social posts lazily so data bank stays out of main bundle
    const stateForSocial = updated;
    const seedForSocial = updated.seed + updated.year * 131 + r.round * 43;
    void import('./data/paddockImmersion').then(({ generateRaceSocialPosts }) => {
      const newPosts = generateRaceSocialPosts(stateForSocial, compactResult, seedForSocial);
      setCareer((prev) => {
        if (!prev) return prev;
        return {
          ...prev,
          socialFeed: [...newPosts, ...(prev.socialFeed ?? [])].slice(0, 60),
        };
      });
    });
  };

  const handleResolveEvent = (opt: EventOption) => {
    if (!career || !career.pendingEvent) return;
    const ev = career.pendingEvent;
    const stamp = getCareerRoundStamp(career);
    const { effectiveOption } = evaluateEventOutcome(career, ev, opt);

    const hasColdMind = career.player.traits.includes('Mente Fria');
    const hasFanIdol = career.player.traits.includes('Ídolo da Arquibancada');
    const hasMediaDarling = career.player.traits.includes('Queridinho da Mídia');

    const nextStats = { ...career.player.stats };
    if (effectiveOption.effects.stats) {
      (Object.keys(effectiveOption.effects.stats) as (keyof typeof nextStats)[]).forEach((k) => {
        let delta = effectiveOption.effects.stats![k] ?? 0;
        if (k === 'moral' && delta < 0 && hasColdMind) {
          delta = Math.round(delta * 0.5);
        }
        if ((k === 'fama' || k === 'reputacao') && delta < 0 && hasMediaDarling) {
          delta = Math.round(delta * 0.5);
        }
        if (k === 'fama' && delta > 0 && hasMediaDarling) {
          delta += 2;
        }
        if (k === 'fas') {
          if (delta > 0 && hasFanIdol) delta = Math.round(delta * 1.25);
          nextStats.fas = Math.max(0, nextStats.fas + delta);
        } else {
          nextStats[k] = Math.max(0, Math.min(100, (nextStats[k] ?? (k === 'popularidade' ? 30 : 0)) + delta));
        }
      });
    }

    let balanceDelta = effectiveOption.effects.balance ?? 0;
    if (balanceDelta > 0 && hasFanIdol) {
      balanceDelta = Math.round(balanceDelta * 1.15);
    }

    const traits = [...career.player.traits];
    if (effectiveOption.effects.unlockTrait && !traits.includes(effectiveOption.effects.unlockTrait)) {
      traits.push(effectiveOption.effects.unlockTrait);
    }

    const nextFlags = { ...career.flags };
    const nextFlagTriggers = { ...(career.flagTriggers ?? {}) };
    if (effectiveOption.effects.setFlag) {
      nextFlags[effectiveOption.effects.setFlag] = true;
      nextFlagTriggers[effectiveOption.effects.setFlag] = stamp;
    }

    let updated: CareerState = {
      ...career,
      pendingEvent: null,
      eventCooldowns: { ...career.eventCooldowns, [ev.id]: stamp },
      flags: nextFlags,
      flagTriggers: nextFlagTriggers,
      resourcePoints: career.resourcePoints + (effectiveOption.effects.resourcePoints ?? 0),
      nextRacePaceBonus: career.nextRacePaceBonus + (effectiveOption.effects.nextRaceBonus ?? 0),
      rival: career.rival
        ? {
            ...career.rival,
            intensity: Math.max(0, Math.min(100, career.rival.intensity + (effectiveOption.effects.rivalDelta ?? 0))),
          }
        : null,
      player: {
        ...career.player,
        xp: career.player.xp + (effectiveOption.effects.xp ?? 0),
        balance: Math.max(0, career.player.balance + balanceDelta),
        traits,
        stats: nextStats,
      },
    };

    updated = evaluateAchievements(updated);
    setCareer(updated);
    pushToast('Decisão Registrada', ev.title);
  };

  const handleUpgradeCar = (branch: keyof CarUpgrades, risky: boolean, shareWithMate: boolean) => {
    if (!career) return;
    const team = getPlayerTeam(career);
    const curExcl = career.exclusiveUpgrades?.[branch] ?? 0;
    const { cost, effectiveVal: effectiveLevel } = getCarUpgradeCost(career, branch, risky);
    if (effectiveLevel >= 99 || career.resourcePoints < cost) return;

    // 3.5 Deterministic R&D RNG seeded by career state
    const rng = mulberry32(
      career.seed + career.year * 977 + career.round * 61 + branch.charCodeAt(0) * 13 + effectiveLevel
    );

    // 2.3 Aero uses wind tunnel; other branches use strategist rating
    const strategistRating = team.staff[1]?.rating ?? 75;
    const riskyChance =
      branch === 'aero'
        ? Math.min(0.88, 0.6 + team.facilities.tunelVento * 0.05)
        : Math.min(0.88, 0.58 + Math.max(0, (strategistRating - 65) * 0.009));
    const successChance = risky ? riskyChance : 0.96;
    const succeeded = rng() < successChance;
    const gain = succeeded ? (risky ? 3 : 2) : 0;

    let updatedTeams = career.teams;
    let nextExclusive = { ...(career.exclusiveUpgrades ?? {}) };

    if (shareWithMate) {
      updatedTeams = career.teams.map((t) => {
        if (t.id !== team.id) return t;
        const upg = { ...t.upgrades, [branch]: Math.min(99, t.upgrades[branch] + gain) };
        const avg = Math.round((upg.aero + upg.motor + upg.chassi + upg.confiabilidade + upg.pneus) / 5);
        return { ...t, upgrades: upg, carRating: avg };
      });
    } else if (gain > 0) {
      const maxExcl = Math.max(0, 99 - team.upgrades[branch]);
      nextExclusive[branch] = Math.min(maxExcl, curExcl + gain);
    }

    let updated: CareerState = {
      ...career,
      resourcePoints: career.resourcePoints - cost,
      teams: updatedTeams,
      exclusiveUpgrades: nextExclusive,
      // 2.9 Progressive tutorial step 2 -> 3
      tutorialStep: career.tutorialStep === 2 ? 3 : career.tutorialStep,
      player: {
        ...career.player,
        stats: {
          ...career.player.stats,
          relacaoEquipe: Math.max(
            10,
            Math.min(100, career.player.stats.relacaoEquipe + (shareWithMate ? 2 : -4))
          ),
        },
      },
    };

    if (succeeded) {
      pushToast(
        shareWithMate ? 'Atualização Aprovada!' : 'Peça Exclusiva Instalada!',
        `${branch.toUpperCase()} subiu +${gain} pontos${shareWithMate ? '' : ' apenas no seu carro'}.`
      );
      if (!updated.unlockedAchievements.includes('ach_first_upgrade')) {
        updated.unlockedAchievements = [...updated.unlockedAchievements, 'ach_first_upgrade'];
      }
      if (risky && !updated.unlockedAchievements.includes('ach_risky_success')) {
        updated.unlockedAchievements = [...updated.unlockedAchievements, 'ach_risky_success'];
      }
    } else {
      pushToast('Falha no Desenvolvimento', 'A peça arriscada não funcionou conforme o esperado.');
    }

    updated = evaluateAchievements(updated);
    setCareer(updated);
    soundFX.click();
  };

  const handleUpgradeFacility = (fac: keyof TeamFacilities) => {
    if (!career) return;
    const team = getPlayerTeam(career);
    const lvl = team.facilities[fac];
    const cost = lvl * 200;
    if (lvl >= 5 || career.resourcePoints < cost) return;

    const updatedTeams = career.teams.map((t) =>
      t.id === team.id ? { ...t, facilities: { ...t.facilities, [fac]: lvl + 1 } } : t
    );

    let updated: CareerState = {
      ...career,
      resourcePoints: career.resourcePoints - cost,
      teams: updatedTeams,
    };

    if (lvl + 1 >= 5 && !updated.unlockedAchievements.includes('ach_facility_max')) {
      updated.unlockedAchievements = [...updated.unlockedAchievements, 'ach_facility_max'];
    }
    updated = evaluateAchievements(updated);
    setCareer(updated);
    pushToast('Sede Expandida', `Instalação elevada para o nível ${lvl + 1}!`);
    soundFX.click();
  };

  const handleUpgradeSkill = (skill: SkillKey) => {
    if (!career) return;
    const cur = career.player.skills[skill];
    const tierCap = getTierSkillCap(career.tier);
    const cost = getSkillUpgradeCost(cur);
    if (cur >= tierCap || cur >= 10 || career.player.xp < cost) return;

    const nextLvl = cur + 1;
    const nextSkills = { ...career.player.skills, [skill]: nextLvl };
    const traits = [...career.player.traits];
    const def = SKILL_TREE.find((s) => s.key === skill);
    if (nextLvl >= 7 && def && !traits.includes(def.unlockTraitAt7)) {
      traits.push(def.unlockTraitAt7);
      pushToast('Novo Traço Desbloqueado!', def.unlockTraitAt7, true);
    }

    const updatedPlayer = { ...career.player, xp: career.player.xp - cost, skills: nextSkills, traits };
    const newOverall = getPlayerOverallRating(updatedPlayer);
    const updatedDrivers = career.drivers.map((d) =>
      d.id === career.player.id ? { ...d, rating: newOverall } : d
    );

    let updated: CareerState = {
      ...career,
      // 2.9 Progressive tutorial step 3 -> completed (0)
      tutorialStep: career.tutorialStep === 3 ? 0 : career.tutorialStep,
      player: updatedPlayer,
      drivers: updatedDrivers,
    };
    updated = evaluateAchievements(updated);
    setCareer(updated);
    soundFX.click();
  };

  const handleBuyExtraTraining = () => {
    if (!career) return;
    const roundKey = `${career.year}_${career.round}`;
    if (career.extraTrainingRoundKey === roundKey) return;
    const { extraTraining } = getPersonalExpenseCosts(career.player.salary);
    if (career.player.balance < extraTraining) return;

    setCareer({
      ...career,
      extraTrainingRoundKey: roundKey,
      player: {
        ...career.player,
        balance: career.player.balance - extraTraining,
        xp: career.player.xp + 40,
      },
    });
    pushToast('Treino Extra Concluído!', '+40 XP adicionados ao seu perfil.');
    soundFX.click();
  };

  const handleHirePersonalPhysio = () => {
    if (!career || career.hasPersonalPhysio) return;
    const { personalPhysio } = getPersonalExpenseCosts(career.player.salary);
    if (career.player.balance < personalPhysio) return;

    setCareer({
      ...career,
      hasPersonalPhysio: true,
      player: {
        ...career.player,
        balance: career.player.balance - personalPhysio,
        stats: {
          ...career.player.stats,
          formaFisica: Math.min(100, career.player.stats.formaFisica + 8),
        },
      },
    });
    pushToast('Fisioterapeuta Contratado!', 'Forma física reforçada e +3 recuperação por corrida nesta temporada.');
    soundFX.click();
  };

  const handleHirePersonalEngineer = () => {
    if (!career || career.hasPersonalEngineer) return;
    const { personalEngineer } = getPersonalExpenseCosts(career.player.salary);
    if (career.player.balance < personalEngineer) return;

    setCareer({
      ...career,
      hasPersonalEngineer: true,
      player: {
        ...career.player,
        balance: career.player.balance - personalEngineer,
      },
    });
    pushToast('Engenheiro Pessoal Contratado!', '+10% de Pontos de Recurso por corrida nesta temporada.');
    soundFX.click();
  };

  const handleAcceptContract = (
    offer: ContractOffer,
    selectedSponsor?: ActiveSponsorContract | null
  ) => {
    if (!career) return;
    let next = finalizeSeasonAndAdvance(career, offer);
    if (selectedSponsor !== undefined) {
      next = {
        ...next,
        personalSponsor: selectedSponsor,
      };
      if (selectedSponsor) {
        next.newsFeed = [
          {
            id: `news_sp_sign_${next.year}_${selectedSponsor.sponsor.id}`,
            dateLabel: `Patrocínio · ${next.year}`,
            headline: `${next.player.surname} assina com ${selectedSponsor.sponsor.name}!`,
            summary: `Meta da temporada: ${selectedSponsor.sponsor.goalLabel} (+50% bônus).`,
            category: 'Mercado' as const,
          },
          ...next.newsFeed,
        ].slice(0, 40);
      }
    }
    if (offer.isSecretMeeting && !next.unlockedAchievements.includes('ach_secret_deal')) {
      next.unlockedAchievements = [...next.unlockedAchievements, 'ach_secret_deal'];
    }
    const lastYear = next.careerHistory[next.careerHistory.length - 1];
    if (lastYear?.champion) {
      const tierAchMap: Record<string, string> = {
        KART: 'ach_kart_champ',
        F4: 'ach_f4_champ',
        F3: 'ach_f3_champ',
        F2: 'ach_f2_champ',
        F1: 'ach_f1_champ',
      };
      const id = tierAchMap[lastYear.tier];
      if (id && !next.unlockedAchievements.includes(id)) {
        next.unlockedAchievements = [...next.unlockedAchievements, id];
      }
      if (career.ironman && !next.unlockedAchievements.includes('ach_ironman_win')) {
        next.unlockedAchievements = [...next.unlockedAchievements, 'ach_ironman_win'];
      }
    }
    const standings = getDriverStandings(career);
    const teamStandings = getTeamStandings(career);
    if (standings.length >= 2 && standings[0].driver.id === career.player.id) {
      if (standings[0].points - standings[1].points <= 3 && !next.unlockedAchievements.includes('ach_close_title')) {
        next.unlockedAchievements = [...next.unlockedAchievements, 'ach_close_title'];
      }
    }
    if (teamStandings[0]?.team.id === getPlayerTeam(career).id && !next.unlockedAchievements.includes('ach_constructors')) {
      next.unlockedAchievements = [...next.unlockedAchievements, 'ach_constructors'];
    }

    next = evaluateAchievements(next);
    setCareer(next);
    setActiveTab('team');
    pushToast(`Bem-vindo à ${offer.teamName}!`, `Temporada ${next.year} na ${next.tier} iniciada.`);
  };

  const handleRecruitProtege = () => {
    if (!career) return;
    const next = recruitJuniorProtege(career);
    if (!next) return;
    setCareer(next);
    pushToast('Academia Júnior Iniciada!', `${next.protege?.name} agora é seu pupilo.`);
    soundFX.click();
  };

  const handleResolveRivalArc = (resolution: 'respeito' | 'guerra') => {
    if (!career) return;
    const next = resolveRivalArcChoice(career, resolution);
    setCareer(next);
    pushToast(
      resolution === 'respeito' ? 'Respeito Mútuo!' : 'Guerra Declarada!',
      resolution === 'respeito'
        ? '+5 Moral permanente concedida.'
        : '+Popularidade e duelos mais agressivos!'
    );
    soundFX.click();
  };

  const handleDismissRegulation = () => {
    if (!career) return;
    setCareer({ ...career, pendingRegulationSummary: null });
    soundFX.click();
  };

  const handleRetire = () => {
    if (!career) return;
    const legacy = computeLegacySummary(career);
    let updated: CareerState = {
      ...career,
      phase: 'RETIRED',
      retiredSummary: {
        legacyScore: legacy.legacyScore,
        hallOfFameTier: legacy.hallOfFameTier,
        whatIfText: legacy.whatIfText,
        endingTitle: legacy.endingTitle,
      },
    };
    if (legacy.legacyScore >= 1500 && !updated.unlockedAchievements.includes('ach_hall_of_fame')) {
      updated.unlockedAchievements = [...updated.unlockedAchievements, 'ach_hall_of_fame'];
    }
    setCareer(updated);
  };

  const handleActivateOwnerMode = (teamId: string) => {
    if (!career) return;
    const res = activateOwnerModeState(career, teamId);
    if (!res.ok) {
      pushToast('Não foi possível ativar', res.message);
      return;
    }
    setCareer(evaluateAchievements(res.state));
    pushToast('Modo Dono Ativado!', res.message);
  };

  const handleOwnerHireDriver = (driverId: string, slotIdx: number) => {
    if (!career) return;
    const res = ownerHireOrSwapDriver(career, driverId, slotIdx);
    if (!res.ok) {
      pushToast('Contratação Recusada', res.message);
      return;
    }
    setCareer(res.state);
    pushToast('Contratação Concluída', res.message);
  };

  const handleOwnerReleaseTeammate = (slotIdx: number) => {
    if (!career) return;
    const res = ownerReleaseTeammate(career, slotIdx);
    if (!res.ok) {
      pushToast('Dispensa Indisponível', res.message);
      return;
    }
    setCareer(res.state);
    pushToast('Mudança na Garagem', res.message);
  };

  const handleOwnerUpgradeStaff = (staffIdx: number) => {
    if (!career) return;
    const res = ownerUpgradeStaff(career, staffIdx);
    if (!res.ok) {
      pushToast('Staff', res.message);
      return;
    }
    setCareer(res.state);
    pushToast('Staff Evoluído', res.message);
  };

  const handleOwnerUpgradeFacility = (fac: keyof TeamFacilities) => {
    if (!career) return;
    const res = ownerUpgradeFacilityWithBudget(career, fac);
    if (!res.ok) {
      pushToast('Instalação', res.message);
      return;
    }
    setCareer(res.state);
    pushToast('Fábrica Atualizada', res.message);
  };

  const handleOwnerSetRdAllocation = (alloc: RdAllocation) => {
    if (!career) return;
    setCareer({ ...career, ownerRdAllocation: alloc });
  };

  const handleSaveLivery = (livery: CarLivery, costK: number) => {
    if (!career) return;
    if (costK > 0 && career.player.balance < costK) {
      pushToast('Saldo Insuficiente', 'Você não tem saldo para esse acabamento especial.');
      return;
    }
    setCareer({
      ...career,
      player: {
        ...career.player,
        balance: Math.max(0, career.player.balance - costK),
        number: livery.carNumber,
        livery,
      },
    });
    soundFX.click();
    pushToast('Pintura Atualizada', costK > 0 ? 'Acabamento especial desbloqueado!' : 'Visual salvo no carro.');
  };

  const handleSaveHelmet = (helmet: HelmetConfig, number: number) => {
    if (!career) return;
    setCareer({
      ...career,
      player: {
        ...career.player,
        number,
        helmet: { ...helmet, number },
      },
    });
    soundFX.click();
    pushToast('Capacete Atualizado', 'Novo design salvo no seu perfil.');
  };

  const handleSaveLivery = (livery: CarLivery, costK: number) => {
    if (!career) return;
    if (costK > 0 && career.player.balance < costK) {
      pushToast('Saldo Insuficiente', 'Você não tem saldo para esse acabamento especial.');
      return;
    }
    setCareer({
      ...career,
      player: {
        ...career.player,
        balance: Math.max(0, career.player.balance - costK),
        number: livery.carNumber,
        livery,
      },
    });
    soundFX.click();
    pushToast('Pintura Atualizada', costK > 0 ? 'Acabamento especial desbloqueado!' : 'Visual salvo no carro.');
  };

  const handleSaveHelmet = (helmet: HelmetConfig, number: number) => {
    if (!career) return;
    setCareer({
      ...career,
      player: {
        ...career.player,
        number,
        helmet: { ...helmet, number },
      },
    });
    soundFX.click();
    pushToast('Capacete Atualizado', 'Novo design salvo no seu perfil.');
  };

  const handleExportSave = () => {
    if (!career || career.ironman) return;
    const data = exportSaveJSON(career);
    const blob = new Blob([data], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `f1_apex_${career.player.surname.toLowerCase()}_${career.year}.json`;
    a.click();
    URL.revokeObjectURL(url);
    pushToast('Save Exportado', 'Arquivo JSON baixado com sucesso.');
  };

  if (!career) {
    return (
      <MotionConfig reducedMotion={settings.animationsEnabled ? 'user' : 'always'}>
        <Suspense fallback={LazyFallback}>
          {expModeTab !== null ? (
            <ExperimentalModesHub initialTab={expModeTab} onBack={() => setExpModeTab(null)} />
          ) : (
            <TitleAndCreate
              onStartCareer={(s) => {
                setExpModeTab(null);
                setCareer(s);
                setActiveTab('team');
              }}
              onOpenExperimentalMode={(tab) => setExpModeTab(tab)}
            />
          )}
        </Suspense>
      </MotionConfig>
    );
  }

  const accent = activeTeam?.primaryColor ?? '#E10600';
  const currentCircuit = CIRCUITS.find((c) => c.id === career.calendar[career.round]) ?? CIRCUITS[0];

  if (career.phase === 'WEEKEND') {
    return (
      <MotionConfig reducedMotion={settings.animationsEnabled ? 'user' : 'always'}>
        <Suspense fallback={LazyFallback}>
          <RaceWeekendView
            state={career}
            circuit={currentCircuit}
            initialSpeed={settings.raceSpeed}
            animationsEnabled={settings.animationsEnabled}
            onComplete={handleCompleteWeekend}
            onCancel={career.ironman ? undefined : () => setCareer({ ...career, phase: 'RACE_HUB' })}
          />
        </Suspense>
      </MotionConfig>
    );
  }

  return (
    <MotionConfig reducedMotion={settings.animationsEnabled ? 'user' : 'always'}>
      <div
        className="min-h-screen bg-[#08090C] text-[#F1F5F9] relative overflow-x-hidden"
        style={{
          ['--team-accent' as string]: accent,
        }}
      >
        {/* Soft radial team-colored glow */}
        <div
          className="fixed inset-0 pointer-events-none z-0 transition-all duration-700"
          style={{
            background: `radial-gradient(circle 760px at 50% 35%, ${accent}22 0%, rgba(8,9,12,0) 70%)`,
          }}
        />

        <div className="relative z-10 pb-24 md:pb-10">
          <Suspense fallback={<div className="h-16" />}>
            <TopNavBar
              state={career}
              activeTab={activeTab}
              onSelectTab={setActiveTab}
              onBackToTitle={() => setCareer(null)}
              onOpenSettings={() => setShowSettingsModal(true)}
            />
          </Suspense>

          {saveError && (
            <div className="max-w-[1440px] mx-auto px-4 sm:px-6 mb-3">
              <div className="px-4 py-3 rounded-xl bg-red-500/15 border border-red-500/40 flex flex-wrap items-center justify-between gap-3 text-sm text-red-200">
                <div className="flex items-center gap-2">
                  <AlertTriangle className="w-4 h-4 text-red-400 shrink-0" />
                  <span>{saveError}</span>
                </div>
                {!career.ironman && (
                  <button
                    type="button"
                    onClick={handleExportSave}
                    className="min-h-[44px] px-4 py-2 rounded-lg bg-red-500/30 hover:bg-red-500/45 active:scale-[0.97] text-white text-xs font-semibold cursor-pointer"
                  >
                    Exportar Agora
                  </button>
                )}
              </div>
            </div>
          )}

          {career.phase === 'SEASON_END' || career.phase === 'RETIRED' ? (
            <Suspense fallback={LazyFallback}>
              <SeasonEndAndContracts
                state={career}
                onAcceptOffer={handleAcceptContract}
                onRetire={handleRetire}
                onStartNewCareer={() => setCareer(null)}
              />
            </Suspense>
          ) : (
            <AnimatePresence mode="wait">
              <motion.main
                key={activeTab}
                initial={settings.animationsEnabled ? { opacity: 0, y: 8 } : false}
                animate={{ opacity: 1, y: 0 }}
                exit={settings.animationsEnabled ? { opacity: 0, y: -6 } : undefined}
                transition={{ duration: settings.animationsEnabled ? 0.18 : 0 }}
              >
                {activeTab === 'team' ? (
                  <Suspense fallback={LazyFallback}>
                    <DashboardHome
                      state={career}
                      showTutorial={settings.showTutorial}
                      animationsEnabled={settings.animationsEnabled}
                      onStartRaceWeekend={handleStartRaceWeekend}
                      onNavigate={setActiveTab}
                      onDismissTutorial={() => setCareer({ ...career, tutorialStep: 0 })}
                    />
                  </Suspense>
                ) : activeTab === 'feed' ? (
                  <Suspense fallback={LazyFallback}>
                    <SocialFeedView state={career} onStartRace={handleStartRaceWeekend} />
                  </Suspense>
                ) : activeTab === 'trophies' ? (
                  <Suspense fallback={LazyFallback}>
                    <TrophyRoomView state={career} onStartRace={handleStartRaceWeekend} />
                  </Suspense>
                ) : activeTab === 'academy' ? (
                  <Suspense fallback={LazyFallback}>
                    <AcademyView
                      state={career}
                      onRecruit={handleRecruitProtege}
                      onStartRace={handleStartRaceWeekend}
                    />
                  </Suspense>
                ) : activeTab === 'owner' ? (
                  <Suspense fallback={LazyFallback}>
                    <OwnerModeView
                      state={career}
                      onStartRace={handleStartRaceWeekend}
                      onActivateOwnerMode={handleActivateOwnerMode}
                      onOwnerHireDriver={handleOwnerHireDriver}
                      onOwnerReleaseTeammate={handleOwnerReleaseTeammate}
                      onOwnerUpgradeStaff={handleOwnerUpgradeStaff}
                      onOwnerUpgradeFacility={handleOwnerUpgradeFacility}
                      onOwnerSetRdAllocation={handleOwnerSetRdAllocation}
                      onUpgradeCar={handleUpgradeCar}
                    />
                  </Suspense>
                ) : activeTab === 'garage' ? (
                  <Suspense fallback={LazyFallback}>
                    <GarageView
                      state={career}
                      animationsEnabled={settings.animationsEnabled}
                      onSaveLivery={handleSaveLivery}
                      onSaveHelmet={handleSaveHelmet}
                      onNavigate={setActiveTab}
                    />
                  </Suspense>
                ) : activeTab === 'garage' ? (
                  <Suspense fallback={LazyFallback}>
                    <GarageView
                      state={career}
                      animationsEnabled={settings.animationsEnabled}
                      onSaveLivery={handleSaveLivery}
                      onSaveHelmet={handleSaveHelmet}
                      onNavigate={setActiveTab}
                    />
                  </Suspense>
                ) : (
                  <Suspense fallback={LazyFallback}>
                    <SecondaryViews
                      state={career}
                      tab={activeTab}
                      onStartRace={handleStartRaceWeekend}
                      onNavigate={setActiveTab}
                      onUpgradeCar={handleUpgradeCar}
                      onUpgradeFacility={handleUpgradeFacility}
                      onUpgradeSkill={handleUpgradeSkill}
                      onBuyExtraTraining={handleBuyExtraTraining}
                      onHirePersonalPhysio={handleHirePersonalPhysio}
                      onHirePersonalEngineer={handleHirePersonalEngineer}
                      onActivateOwnerMode={handleActivateOwnerMode}
                      onOwnerHireDriver={handleOwnerHireDriver}
                      onResolveRivalArc={handleResolveRivalArc}
                    />
                  </Suspense>
                )}
              </motion.main>
            </AnimatePresence>
          )}
        </div>

      {/* Regulation Change Modal (every 4 years in F1) */}
      {career.pendingRegulationSummary && career.phase === 'RACE_HUB' && (
        <Suspense fallback={null}>
          <RegulationModal
            regulation={career.pendingRegulationSummary}
            accentColor={accent}
            onDismiss={handleDismissRegulation}
          />
        </Suspense>
      )}

      {/* Narrative Event Modal */}
      {career.pendingEvent && career.phase === 'RACE_HUB' && !career.pendingRegulationSummary && (
        <Suspense fallback={null}>
          <NarrativeEventModal
            state={career}
            event={career.pendingEvent}
            accentColor={accent}
            onResolve={handleResolveEvent}
          />
        </Suspense>
      )}

      {/* Settings Modal */}
      {showSettingsModal && (
        <div
          className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setShowSettingsModal(false)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="settings-modal-title"
            className="apex-hero-card p-5 sm:p-6 max-w-md w-full"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between mb-4">
              <h3 id="settings-modal-title" className="font-display text-2xl font-bold text-white">
                Configurações & Save
              </h3>
              <button
                type="button"
                onClick={() => setShowSettingsModal(false)}
                className="min-w-[44px] min-h-[44px] rounded-lg bg-white/10 hover:bg-white/20 active:scale-[0.97] text-white flex items-center justify-center cursor-pointer"
                aria-label="Fechar configurações"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-3 text-sm">
              <div className="flex items-center justify-between gap-3">
                <span className="text-slate-200">Velocidade Padrão da Corrida</span>
                <div className="flex gap-1 bg-white/5 p-1 rounded-lg">
                  {([1, 2, 4] as const).map((sp) => (
                    <button
                      key={sp}
                      type="button"
                      onClick={() => setSettings((s) => ({ ...s, raceSpeed: sp }))}
                      className={`min-w-[44px] min-h-[44px] px-3 rounded-lg text-xs font-bold active:scale-[0.97] cursor-pointer ${
                        settings.raceSpeed === sp ? 'bg-white text-black' : 'text-slate-300'
                      }`}
                    >
                      {sp}x
                    </button>
                  ))}
                </div>
              </div>

              <div className="flex items-center justify-between gap-3">
                <span className="text-slate-200">Animações de Transição</span>
                <button
                  type="button"
                  onClick={() => setSettings((s) => ({ ...s, animationsEnabled: !s.animationsEnabled }))}
                  className={`min-h-[44px] px-4 rounded-lg text-xs font-semibold active:scale-[0.97] cursor-pointer ${
                    settings.animationsEnabled ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30' : 'bg-white/10 text-slate-300'
                  }`}
                >
                  {settings.animationsEnabled ? 'Ativadas' : 'Desativadas'}
                </button>
              </div>

              <div className="flex items-center justify-between gap-3">
                <span className="text-slate-200">Som & Vibração Tátil</span>
                <button
                  type="button"
                  onClick={() => setSettings((s) => ({ ...s, soundEnabled: !s.soundEnabled }))}
                  className="min-h-[44px] px-4 rounded-lg bg-white/10 hover:bg-white/15 active:scale-[0.97] text-xs font-semibold text-white flex items-center gap-2 cursor-pointer"
                >
                  {settings.soundEnabled ? <Volume2 className="w-4 h-4" /> : <VolumeX className="w-4 h-4" />}
                  {settings.soundEnabled ? 'Ligado' : 'Silenciado'}
                </button>
              </div>

              <div className="flex items-center justify-between gap-3">
                <span className="text-slate-200">Exibir Tutorial Guia</span>
                <button
                  type="button"
                  onClick={() => setSettings((s) => ({ ...s, showTutorial: !s.showTutorial }))}
                  className={`min-h-[44px] px-4 rounded-lg text-xs font-semibold active:scale-[0.97] cursor-pointer ${
                    settings.showTutorial ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30' : 'bg-white/10 text-slate-300'
                  }`}
                >
                  {settings.showTutorial ? 'Ativo' : 'Oculto'}
                </button>
              </div>

              {career.ironman && (
                <div className="p-3 rounded-xl bg-amber-500/10 border border-amber-500/30 flex items-center gap-2 text-xs text-amber-200">
                  <ShieldAlert className="w-4 h-4 shrink-0 text-amber-400" />
                  <span>Modo Ironman ativo: exportação e exclusão de save ficam bloqueadas.</span>
                </div>
              )}

              {!isInstalledPWA && deferredInstallPrompt && (
                <div className="pt-2">
                  <button
                    type="button"
                    onClick={async () => {
                      await deferredInstallPrompt.prompt();
                      const choice = await deferredInstallPrompt.userChoice;
                      if (choice.outcome === 'accepted') {
                        setIsInstalledPWA(true);
                        setDeferredInstallPrompt(null);
                      }
                    }}
                    className="w-full min-h-[44px] px-4 py-2.5 rounded-lg bg-white/10 hover:bg-white/15 active:scale-[0.97] text-xs font-semibold text-white flex items-center justify-center gap-2 cursor-pointer"
                  >
                    <Smartphone className="w-4 h-4" />
                    Instalar App na Tela Inicial
                  </button>
                </div>
              )}

              <div className="pt-4 border-t border-white/10 flex flex-wrap gap-2 justify-between">
                {!career.ironman && (
                  <button
                    type="button"
                    onClick={handleExportSave}
                    className="min-h-[44px] px-4 py-2.5 rounded-lg bg-white/10 hover:bg-white/15 active:scale-[0.97] text-xs font-semibold text-white flex items-center gap-2 cursor-pointer"
                  >
                    <Download className="w-4 h-4" />
                    Exportar Save (.json)
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => {
                    setShowSettingsModal(false);
                    setCareer(null);
                  }}
                  className="min-h-[44px] px-4 py-2.5 rounded-lg bg-white/5 hover:bg-white/10 active:scale-[0.97] text-xs font-medium text-slate-300 cursor-pointer ml-auto"
                >
                  Menu Principal
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Toast Notifications (positioned safely above mobile bottom nav) */}
      <div className="fixed bottom-24 md:bottom-5 left-4 right-4 sm:left-auto sm:right-5 z-50 space-y-2.5 sm:max-w-xs sm:w-full pointer-events-none">
        <AnimatePresence>
          {toasts.map((t) => (
            <motion.div
              key={t.id}
              initial={settings.animationsEnabled ? { opacity: 0, x: 24 } : false}
              animate={{ opacity: 1, x: 0 }}
              exit={settings.animationsEnabled ? { opacity: 0, x: 24 } : undefined}
              className="apex-card px-4 py-3 shadow-2xl border border-white/20 flex items-start gap-3 pointer-events-auto"
            >
              {t.isTrophy && <Trophy className="w-5 h-5 shrink-0 mt-0.5" style={{ color: accent }} />}
              <div>
                <div className="text-sm font-bold text-white">{t.title}</div>
                <div className="text-xs text-slate-300 mt-0.5">{t.subtitle}</div>
              </div>
            </motion.div>
          ))}
        </AnimatePresence>
      </div>
      </div>
    </MotionConfig>
  );
}
