import React, { Suspense, lazy, useEffect, useMemo, useState } from 'react';
import { AlertTriangle, Download, MessageSquare, ShieldAlert, Smartphone, Sparkles, Trophy, Volume2, VolumeX, X } from 'lucide-react';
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
  EXTRA_TRAINING_FITNESS_COST,
  EXTRA_TRAINING_XP,
  finalizeSeasonAndAdvance,
  generateTransferRumors,
  getCareerRoundStamp,
  getCarUpgradeCost,
  getDriverStandings,
  getFacilityUpgradeCost,
  getPerRaceSalary,
  getPersonalExpenseCosts,
  getPlayerOverallRating,
  getPlayerTeam,
  getRaceRpGain,
  getRaceXpGain,
  getSkillUpgradeCost,
  getTeamStandings,
  getTierSkillCap,
  getXpBankCap,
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
  validateCareerIntegrity,
} from './engine/careerEngine';
import { runMidSeasonMarketPulse } from './engine/driverMarket';
import type { RaceCarState } from './engine/raceEngine';
import { soundFX } from './engine/sound';
import { clearWeekendSnapshot, exportSaveJSON, loadSettings, saveCareerState, saveSettings } from './engine/storage';
import { getTierFeatures } from './engine/tierFeatures';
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
  SocialPostChoiceOption,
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
  <div className="max-w-[1440px] mx-auto px-3 sm:px-6 py-6 space-y-4" aria-busy="true" aria-label="Carregando tela">
    <div className="apex-skeleton h-8 w-44 rounded-lg" />
    <div className="apex-skeleton h-36 w-full rounded-2xl" />
    <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
      <div className="apex-skeleton h-24 rounded-xl" />
      <div className="apex-skeleton h-24 rounded-xl" />
      <div className="apex-skeleton h-24 rounded-xl" />
    </div>
    <div className="apex-skeleton h-48 w-full rounded-xl" />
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
  const [openSimConfirmOnEnter, setOpenSimConfirmOnEnter] = useState(false);
  const [paddockSubTab, setPaddockSubTab] = useState<'news' | 'social' | 'rumors'>('news');
  const [carSubTab, setCarSubTab] = useState<'rd' | 'garage'>('rd');
  const [careerSubTab, setCareerSubTab] = useState<'skills' | 'trophies' | 'achievements' | 'academy' | 'owner'>('skills');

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
    soundFX.setEnabled(settings.soundEnabled);
    soundFX.animationsEnabled = settings.animationsEnabled;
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
  };

  const applyXpWithOverflow = (
    currentXp: number,
    gain: number,
    cap: number,
    notify = true
  ): { nextXp: number; overflow: number; popGain: number } => {
    if (gain <= 0) return { nextXp: currentXp, overflow: 0, popGain: 0 };
    const total = currentXp + gain;
    if (total <= cap) return { nextXp: total, overflow: 0, popGain: 0 };
    const overflow = total - cap;
    const popGain = Math.max(1, Math.round(overflow / 10));
    if (notify) {
      pushToast(
        'Banco de XP cheio',
        `Excedente (+${overflow} XP) convertido em Popularidade (+${popGain}).`
      );
    }
    return { nextXp: cap, overflow, popGain };
  };

  const hasBlockingModal = Boolean(
    career &&
      (showSettingsModal ||
        (career.phase === 'RACE_HUB' &&
          (career.pendingTierDebut || career.pendingRegulationSummary || career.pendingEvent)))
  );
  const activeToast = !hasBlockingModal ? toasts[0] ?? null : null;

  useEffect(() => {
    if (!activeToast) return;
    const timer = window.setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== activeToast.id));
    }, 3600);
    return () => window.clearTimeout(timer);
  }, [activeToast]);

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
    tryUnlock('ach_media_star', (next.player.stats.popularidade ?? 0) >= 85);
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
      const achXp = applyXpWithOverflow(next.player.xp, bonusXp, getXpBankCap(next), bonusXp > 0);
      const nextPop = Math.min(100, (next.player.stats.popularidade ?? 30) + achXp.popGain);
      return {
        ...next,
        unlockedAchievements: Array.from(unlocked),
        player: {
          ...next.player,
          xp: achXp.nextXp,
          stats: {
            ...next.player.stats,
            fama: Math.min(100, next.player.stats.fama + bonusFame + achXp.popGain),
            popularidade: nextPop,
          },
        },
      };
    }

    return next;
  };

  const activeTeam = useMemo(() => (career ? getPlayerTeam(career) : null), [career]);

  const handleStartRaceWeekend = () => {
    if (!career) return;
    setOpenSimConfirmOnEnter(false);
    if (career.round >= career.calendar.length) {
      setCareer({ ...career, phase: 'SEASON_END' });
    } else {
      setCareer({ ...career, phase: 'WEEKEND' });
    }
  };

  const handleOpenSimulateRace = () => {
    if (!career || career.round >= career.calendar.length) return;
    setOpenSimConfirmOnEnter(true);
    setCareer({ ...career, phase: 'WEEKEND' });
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
    pressDeltas?: { moral: number; popularidade: number; relacaoEquipe: number; rivalDelta?: number };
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
    const basePrGain = getRaceRpGain(career, r);
    const prGain = career.hasPersonalEngineer ? Math.round(basePrGain * 1.1) : basePrGain;

    // 2.1 Trait effects on reputation, fame, morale & fans
    const hasColdMind = career.player.traits.includes('Mente Fria');
    const hasMediaDarling = career.player.traits.includes('Queridinho da Mídia');
    const hasEliteAthlete = career.player.traits.includes('Atleta de Elite');

    const rawRepDelta = r.finishPos === 1 ? 3 : r.finishPos <= 3 ? 2 : r.finishPos <= 10 ? 1 : r.dnf ? -1 : 0;
    const repDelta = rawRepDelta < 0 && hasMediaDarling ? Math.round(rawRepDelta * 0.5) : rawRepDelta;

    const press =
      !r.simulated && payload.pressDeltas
        ? payload.pressDeltas
        : { moral: 0, popularidade: 0, relacaoEquipe: 0, rivalDelta: 0 };
    const rawMoralDelta = payload.moralDelta + press.moral + (r.finishPos <= 3 ? 5 : 0);
    const moralDelta = rawMoralDelta < 0 && hasColdMind ? Math.round(rawMoralDelta * 0.5) : rawMoralDelta;
    const stepToward = (val: number, target: number, step: number) =>
      val > target ? Math.max(target, val - step) : val < target ? Math.min(target, val + step) : val;
    const basePopDelta = r.finishPos === 1 ? 4 : r.finishPos <= 3 ? 2 : -1;
    const rawNextPop = Math.max(
      0,
      Math.min(100, (career.player.stats.popularidade ?? 30) + basePopDelta + press.popularidade)
    );
    const nextLowPopStreak = rawNextPop < 20 ? (career.lowPopStreak ?? 0) + 1 : 0;
    const lowPopTeamPenalty = nextLowPopStreak >= 2 ? -1 : 0;
    const permMoralFloor = Math.min(40, 10 + (career.permanentMoralBonus ?? 0));

    // Skip inter-race physical recovery if player used Extra Training this round (-10 doesn't recover before next race)
    const didExtraTrainingThisRound = career.extraTrainingRoundKey === `${career.year}_${career.round}`;
    const physDelta = didExtraTrainingThisRound
      ? 0
      : -2 + team.facilities.academia + (hasEliteAthlete ? 3 : 0) + (career.hasPersonalPhysio ? 3 : 0);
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
          intensity: Math.max(
            0,
            Math.min(100, nextRival.intensity + (Math.abs(playerIdx - rivalIdx) <= 2 ? 6 : 2) + (press.rivalDelta ?? 0))
          ),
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
      simulatedRaces: (career.simulatedRaces ?? 0) + (r.simulated ? 1 : 0),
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
        xp: Math.min(getXpBankCap(career), career.player.xp + xpGain),
        balance: career.player.balance + perRaceSalary + winBonusEarned,
        stats: {
          ...career.player.stats,
          reputacao: Math.max(0, Math.min(100, career.player.stats.reputacao + repDelta)),
          fama: Math.min(
            100,
            rawNextPop + (career.player.xp + xpGain > getXpBankCap(career) ? Math.max(1, Math.round((career.player.xp + xpGain - getXpBankCap(career)) / 10)) : 0)
          ),
          popularidade: Math.min(
            100,
            rawNextPop + (career.player.xp + xpGain > getXpBankCap(career) ? Math.max(1, Math.round((career.player.xp + xpGain - getXpBankCap(career)) / 10)) : 0)
          ),
          moral: stepToward(
            Math.max(permMoralFloor, Math.min(100, career.player.stats.moral + moralDelta)),
            65,
            2
          ),
          confiancaEngenheiro: Math.max(
            10,
            Math.min(100, career.player.stats.confiancaEngenheiro + payload.trustDelta)
          ),
          relacaoEquipe: stepToward(
            Math.max(
              10,
              Math.min(
                100,
                career.player.stats.relacaoEquipe + payload.teamRelDelta + press.relacaoEquipe + lowPopTeamPenalty
              )
            ),
            60,
            1
          ),
          formaFisica: nextFormaFisica,
        },
      },
    };

    // Event-driven rival arc progression (provocacao -> duelo -> coletiva -> climax -> desfecho)
    const controversialPress = (press.popularidade ?? 0) >= 4 || (press.relacaoEquipe ?? 0) <= -3;
    const arcRes = advanceRivalArc(updated, compactResult, {
      hadIncidentWithRival: payload.swapOrderEvent?.outcome === 'refused',
      controversialPress,
    });
    const nextPopWithArc = Math.max(
      0,
      Math.min(100, (updated.player.stats.popularidade ?? 30) + arcRes.popularityBonus)
    );
    updated = {
      ...updated,
      rival: arcRes.nextRival,
      newsFeed: arcRes.arcNews ? [arcRes.arcNews, ...updated.newsFeed].slice(0, 40) : updated.newsFeed,
      player: {
        ...updated.player,
        stats: {
          ...updated.player.stats,
          fama: nextPopWithArc,
          popularidade: nextPopWithArc,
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

    // Mid-season dynamic market windows (45% & 72% of calendar: transfers, dismissals, bidding wars, refusals, pre-contracts)
    const win1Round = Math.ceil(career.calendar.length * 0.45);
    const win2Round = Math.ceil(career.calendar.length * 0.72);
    const prevWinStep = career.midSeasonWindowStep ?? 0;
    const dueStep: 1 | 2 | null =
      updated.phase === 'RACE_HUB' && nextRound >= win2Round && prevWinStep < 2
        ? 2
        : updated.phase === 'RACE_HUB' && nextRound >= win1Round && prevWinStep < 1
          ? 1
          : null;

    if (dueStep) {
      const mktRng = mulberry32(updated.seed + updated.year * 503 + nextRound * 37 + dueStep * 19);
      const pulse = runMidSeasonMarketPulse(updated, dueStep, mktRng);
      const { rumors, news } =
        dueStep === 2 && career.midSeasonRumorsYear !== career.year
          ? generateTransferRumors({ ...updated, teams: pulse.teams, drivers: pulse.drivers }, `Mercado · Etapa ${r.round}`, mktRng)
          : { rumors: [], news: [] };

      const candidateState: CareerState = {
        ...updated,
        teams: pulse.teams,
        drivers: pulse.drivers,
        preContracts: pulse.preContracts,
        transferLog: pulse.transferLog,
        playerPreContractOffer: pulse.playerPreContractOffer,
        midSeasonTransferDoneYear:
          pulse.transferLog.some((tr) => tr.year === updated.year && (tr.kind === 'demissao' || tr.kind === 'promocao_academia') && tr.round === updated.round + 1)
            ? updated.year
            : updated.midSeasonTransferDoneYear,
        midSeasonWindowStep: dueStep,
        midSeasonRumorsYear: dueStep === 2 ? career.year : updated.midSeasonRumorsYear,
        activeRumors: [...pulse.rumors, ...rumors, ...(updated.activeRumors ?? [])].slice(0, 10),
        newsFeed: [...pulse.news, ...news, ...updated.newsFeed].slice(0, 40),
      };
      // Guard grid invariants strictly
      if (validateCareerIntegrity(candidateState).length === 0) {
        updated = candidateState;
      } else {
        updated = {
          ...updated,
          midSeasonWindowStep: dueStep,
          midSeasonRumorsYear: dueStep === 2 ? career.year : updated.midSeasonRumorsYear,
          activeRumors: [...rumors, ...(updated.activeRumors ?? [])].slice(0, 10),
          newsFeed: [...news, ...updated.newsFeed].slice(0, 40),
        };
      }
      if (pulse.news.some((n) => n.highlight)) {
        const top = pulse.news.find((n) => n.highlight)!;
        pushToast('Mercado da Temporada', top.headline);
      }
    }

    if (checkDominantClinch(updated)) {
      updated = {
        ...updated,
        flags: { ...updated.flags, dominant_champ_year: true },
      };
    }

    if (career.player.xp + xpGain > getXpBankCap(career)) {
      const ov = career.player.xp + xpGain - getXpBankCap(career);
      pushToast(
        'Banco de XP cheio',
        `Excedente (+${ov} XP) convertido em Popularidade (+${Math.max(1, Math.round(ov / 10))}).`
      );
    }

    // Milestone-driven narrative events (instead of 55% post-race RNG)
    if (updated.phase === 'RACE_HUB' && !updated.pendingEvent) {
      const totalCareerWins =
        updated.careerHistory.reduce((s, h) => s + h.wins, 0) +
        updated.seasonResults.filter((sr) => sr.finishPos === 1).length;
      const curStandings = getDriverStandings(updated);
      const curRank = Math.max(1, curStandings.findIndex((s) => s.driver.id === updated.player.id) + 1);
      const raceProgress = updated.round / Math.max(1, updated.calendar.length);

      const mTierDebut = r.round === 1 && !updated.flags[`milestone_tier_${updated.tier}_${updated.year}`];
      const mFirstWin = r.finishPos === 1 && totalCareerWins === 1 && !updated.flags['milestone_first_win'];
      const mTitleFight = raceProgress >= 0.65 && curRank <= 3 && !updated.flags[`milestone_title_${updated.year}`];
      const mContractWindow =
        updated.round === Math.ceil(updated.calendar.length * 0.72) &&
        !updated.flags[`milestone_contract_${updated.year}`];
      const mRivalHot =
        Boolean(updated.rival && updated.rival.intensity >= 65) &&
        !updated.flags[`milestone_rival_${updated.year}_${updated.tier}`];

      let milestoneKey: string | null = null;
      if (mFirstWin) milestoneKey = 'milestone_first_win';
      else if (mTierDebut) milestoneKey = `milestone_tier_${updated.tier}_${updated.year}`;
      else if (mTitleFight) milestoneKey = `milestone_title_${updated.year}`;
      else if (mRivalHot) milestoneKey = `milestone_rival_${updated.year}_${updated.tier}`;
      else if (mContractWindow) milestoneKey = `milestone_contract_${updated.year}`;

      if (milestoneKey) {
        const ev = pickWeightedEvent(updated);
        if (ev) {
          updated.pendingEvent = ev;
          updated.flags = { ...updated.flags, [milestoneKey]: true };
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
    clearWeekendSnapshot(career.saveSlotId);
    setOpenSimConfirmOnEnter(false);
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
        if ((k === 'fama' || k === 'popularidade') && delta > 0 && hasFanIdol) {
          delta = Math.round(delta * 1.25);
        }
        nextStats[k] = Math.max(0, Math.min(100, (nextStats[k] ?? (k === 'popularidade' ? 30 : 0)) + delta));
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

    const evXpGain = effectiveOption.effects.xp
      ? Math.max(20, Math.min(40, effectiveOption.effects.xp))
      : 0;
    const evXp = applyXpWithOverflow(career.player.xp, evXpGain, getXpBankCap(career));
    if (evXp.popGain > 0) {
      nextStats.popularidade = Math.min(100, (nextStats.popularidade ?? 30) + evXp.popGain);
      nextStats.fama = Math.min(100, (nextStats.fama ?? 30) + evXp.popGain);
    }

    let updated: CareerState = {
      ...career,
      pendingEvent: null,
      eventCooldowns: { ...career.eventCooldowns, [ev.id]: stamp },
      flags: nextFlags,
      flagTriggers: nextFlagTriggers,
      resourcePoints:
        career.resourcePoints + Math.min(60, Math.max(0, effectiveOption.effects.resourcePoints ?? 0)),
      nextRacePaceBonus: career.nextRacePaceBonus + (effectiveOption.effects.nextRaceBonus ?? 0),
      rival: career.rival
        ? {
            ...career.rival,
            intensity: Math.max(0, Math.min(100, career.rival.intensity + (effectiveOption.effects.rivalDelta ?? 0))),
          }
        : null,
      player: {
        ...career.player,
        xp: evXp.nextXp,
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

    // Safe part: +2 @ 95% | Risky part: +3 @ 60% (small wind-tunnel lift on aero only)
    const tunnelBonus = branch === 'aero' ? Math.max(0, (team.facilities.tunelVento - 3) * 0.04) : 0;
    const successChance = risky ? Math.min(0.68, 0.6 + tunnelBonus) : 0.95;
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
            Math.min(100, career.player.stats.relacaoEquipe + (shareWithMate ? 4 : -8))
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
    const cost = getFacilityUpgradeCost(career.player.salary, lvl);
    if (lvl >= 5 || career.player.balance < cost) return;

    const updatedTeams = career.teams.map((t) =>
      t.id === team.id ? { ...t, facilities: { ...t.facilities, [fac]: lvl + 1 } } : t
    );

    let updated: CareerState = {
      ...career,
      teams: updatedTeams,
      player: {
        ...career.player,
        balance: career.player.balance - cost,
      },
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
    const cost = getSkillUpgradeCost(cur, career.player.skills);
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

    const xpCap = getXpBankCap(career);
    const trXp = applyXpWithOverflow(career.player.xp, EXTRA_TRAINING_XP, xpCap);
    setCareer({
      ...career,
      extraTrainingRoundKey: roundKey,
      player: {
        ...career.player,
        balance: career.player.balance - extraTraining,
        xp: trXp.nextXp,
        stats: {
          ...career.player.stats,
          popularidade: Math.min(100, (career.player.stats.popularidade ?? 30) + trXp.popGain),
          fama: Math.min(100, (career.player.stats.fama ?? 30) + trXp.popGain),
          formaFisica: Math.max(35, career.player.stats.formaFisica - EXTRA_TRAINING_FITNESS_COST),
        },
      },
    });
    pushToast(
      'Treino Extra Concluído!',
      trXp.popGain > 0
        ? `XP no limite (+${trXp.popGain} Popularidade) · -${EXTRA_TRAINING_FITNESS_COST}% de forma física.`
        : `+${EXTRA_TRAINING_XP} XP · -${EXTRA_TRAINING_FITNESS_COST}% de forma física (não recupera antes da próxima corrida).`
    );
    soundFX.click();
  };

  const handleTogglePersonalStaff = () => {
    if (!career) return;
    const turningOn = !career.personalStaffAuto;
    if (!turningOn) {
      setCareer({ ...career, personalStaffAuto: false });
      pushToast('Equipe Pessoal', 'Renovação automática desativada para próximas temporadas.');
      soundFX.click();
      return;
    }

    const costs = getPersonalExpenseCosts(career.player.salary);
    const needPhysio = !career.hasPersonalPhysio;
    const needEng = !career.hasPersonalEngineer;
    const totalCost = (needPhysio ? costs.personalPhysio : 0) + (needEng ? costs.personalEngineer : 0);

    if (totalCost > 0 && career.player.balance < totalCost) {
      setCareer({ ...career, personalStaffAuto: true });
      pushToast('Equipe Pessoal Agendada', 'Será ativada automaticamente assim que houver saldo suficiente.');
      soundFX.click();
      return;
    }

    setCareer({
      ...career,
      personalStaffAuto: true,
      hasPersonalPhysio: true,
      hasPersonalEngineer: true,
      player: {
        ...career.player,
        balance: Math.max(0, career.player.balance - totalCost),
        stats: {
          ...career.player.stats,
          formaFisica: needPhysio
            ? Math.min(100, career.player.stats.formaFisica + 8)
            : career.player.stats.formaFisica,
        },
      },
    });
    pushToast('Equipe Pessoal Ativa!', 'Fisio e Engenheiro Pessoal ativos e renovados automaticamente.');
    soundFX.click();
  };

  const handleToggleSound = () => {
    setSettings((s) => ({ ...s, soundEnabled: !s.soundEnabled }));
  };

  const handleMarkHintSeen = (hint: 'pit' | 'duel' | 'ers' | 'setup') => {
    setCareer((prev) => {
      if (!prev) return prev;
      if (prev.seenHints?.[hint]) return prev;
      return { ...prev, seenHints: { ...(prev.seenHints ?? {}), [hint]: true } };
    });
  };

  const handleSocialChoice = (postId: string, optionId: SocialPostChoiceOption['id']) => {
    if (!career) return;
    const post = (career.socialFeed ?? []).find((p) => p.id === postId);
    const opt = post?.choice?.options.find((o) => o.id === optionId);
    if (!post || !opt || post.choice?.resolvedOptionId) return;

    const nextPop = Math.max(0, Math.min(100, (career.player.stats.popularidade ?? 30) + (opt.popDelta ?? 0)));
    const nextMoral = Math.max(10, Math.min(100, career.player.stats.moral + (opt.moralDelta ?? 0)));
    const nextTeamRel = Math.max(10, Math.min(100, career.player.stats.relacaoEquipe + (opt.teamRelDelta ?? 0)));

    setCareer({
      ...career,
      socialFeed: (career.socialFeed ?? []).map((p) =>
        p.id === postId && p.choice
          ? {
              ...p,
              choice: {
                ...p.choice,
                resolvedOptionId: optionId,
                resolvedSummary: opt.effectSummary,
              },
            }
          : p
      ),
      rival: career.rival
        ? {
            ...career.rival,
            intensity: Math.max(0, Math.min(100, career.rival.intensity + (opt.rivalDelta ?? 0))),
          }
        : null,
      player: {
        ...career.player,
        stats: {
          ...career.player.stats,
          popularidade: nextPop,
          fama: nextPop,
          moral: nextMoral,
          relacaoEquipe: nextTeamRel,
        },
      },
    });
    pushToast('Resposta Publicada', opt.effectSummary);
    soundFX.click();
  };

  const handleSaveNationality = (nationality: string, flag: string) => {
    if (!career) return;
    setCareer({
      ...career,
      player: { ...career.player, nationality, flag },
      drivers: career.drivers.map((d) =>
        d.id === career.player.id ? { ...d, nationality, flag } : d
      ),
    });
    soundFX.click();
  };

  const handleNavigate = (tab: MainTab) => {
    if (tab === 'feed') {
      setPaddockSubTab('social');
      setActiveTab('paddock');
      return;
    }
    if (tab === 'news') {
      setPaddockSubTab('news');
      setActiveTab('paddock');
      return;
    }
    if (tab === 'garage') {
      setCarSubTab('garage');
      setActiveTab('car');
      return;
    }
    if (tab === 'rd') {
      setCarSubTab('rd');
      setActiveTab('car');
      return;
    }
    if (tab === 'skills' || tab === 'trophies' || tab === 'achievements' || tab === 'academy' || tab === 'owner') {
      setCareerSubTab(tab);
      setActiveTab('career');
      return;
    }
    if (tab === 'races') {
      setActiveTab('calendar');
      return;
    }
    if (tab === 'teams') {
      setActiveTab('standings');
      return;
    }
    setActiveTab(tab);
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

  const handleSignPlayerPreContract = () => {
    if (!career || !career.playerPreContractOffer) return;
    const pre = career.playerPreContractOffer;
    const next: CareerState = {
      ...career,
      signedPlayerPreContract: pre,
      playerPreContractOffer: null,
      transferLog: [
        {
          id: `tr_pl_pre_${pre.id}`,
          year: career.year,
          round: career.round + 1,
          tier: pre.tier,
          kind: 'pre_contrato' as const,
          driverId: career.player.id,
          driverName: career.player.name,
          fromTeamId: getPlayerTeam(career).id,
          fromTeamName: getPlayerTeam(career).shortName,
          toTeamId: pre.teamId,
          toTeamName: pre.teamName,
          competingTeamName: pre.competingTeamName,
          salary: pre.salary,
          reason: `Pré-contrato assinado para ${career.year + 1}; vínculo atual respeitado até o fim de ${career.year}.`,
          headline: `${career.player.name} assina pré-contrato com a ${pre.teamName}`,
        },
        ...(career.transferLog ?? []),
      ].slice(0, 40),
      newsFeed: [
        {
          id: `news_pl_pre_ok_${pre.id}`,
          dateLabel: `Mercado · ${career.year}`,
          headline: `Oficial: ${career.player.name} acerta pré-contrato com a ${pre.teamName}`,
          summary: `Você segue na ${getPlayerTeam(career).shortName} até o fim da temporada e assume a nova equipe em ${career.year + 1}.`,
          category: 'Mercado' as const,
          highlight: true,
        },
        ...career.newsFeed,
      ].slice(0, 40),
    };
    setCareer(next);
    pushToast('Pré-contrato assinado!', `Você correrá pela ${pre.teamName} em ${career.year + 1}.`);
  };

  const handleDeclinePlayerPreContract = () => {
    if (!career || !career.playerPreContractOffer) return;
    const pre = career.playerPreContractOffer;
    const next: CareerState = {
      ...career,
      playerPreContractOffer: null,
      transferLog: [
        {
          id: `tr_pl_ref_${pre.id}`,
          year: career.year,
          round: career.round + 1,
          tier: pre.tier,
          kind: 'recusa' as const,
          driverId: career.player.id,
          driverName: career.player.name,
          toTeamId: pre.teamId,
          toTeamName: pre.teamName,
          reason: 'piloto optou por avaliar o mercado no fim da temporada',
          headline: `${career.player.name} recusa pré-contrato da ${pre.teamName}`,
        },
        ...(career.transferLog ?? []),
      ].slice(0, 40),
    };
    setCareer(next);
    pushToast('Proposta recusada', `Você manteve o mercado aberto para o fim de ${career.year}.`);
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
    );
  }

  const accent = activeTeam?.primaryColor ?? '#E10600';
  const currentCircuit = CIRCUITS.find((c) => c.id === career.calendar[career.round]) ?? CIRCUITS[0];

  if (expModeTab !== null) {
    return (
      <Suspense fallback={LazyFallback}>
        <ExperimentalModesHub initialTab={expModeTab} onBack={() => setExpModeTab(null)} />
      </Suspense>
    );
  }

  if (career.phase === 'WEEKEND') {
    return (
      <Suspense fallback={LazyFallback}>
        <RaceWeekendView
          state={career}
          circuit={currentCircuit}
          initialSpeed={settings.raceSpeed}
          openSimulateConfirm={openSimConfirmOnEnter}
          animationsEnabled={settings.animationsEnabled}
          soundEnabled={settings.soundEnabled}
          onToggleSound={handleToggleSound}
          onMarkHintSeen={handleMarkHintSeen}
          onComplete={handleCompleteWeekend}
          onCancel={
            career.ironman
              ? undefined
              : () => {
                  clearWeekendSnapshot(career.saveSlotId);
                  setOpenSimConfirmOnEnter(false);
                  setCareer({ ...career, phase: 'RACE_HUB' });
                }
          }
        />
      </Suspense>
    );
  }

  return (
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

        <div className="relative z-10 pb-24 md:pb-8 md:pl-[68px]">
          <Suspense fallback={<div className="h-14 md:hidden" />}>
            <TopNavBar
              state={career}
              activeTab={activeTab}
              soundEnabled={settings.soundEnabled}
              onToggleSound={handleToggleSound}
              onSelectTab={handleNavigate}
              onBackToTitle={() => setCareer(null)}
              onOpenSettings={() => setShowSettingsModal(true)}
              onOpenExperimentalModes={() => setExpModeTab('challenges')}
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
            <main
              key={activeTab}
              className={settings.animationsEnabled ? 'apex-fade-in' : ''}
            >
                {activeTab === 'team' ? (
                  <Suspense fallback={LazyFallback}>
                    <DashboardHome
                      state={career}
                      showTutorial={settings.showTutorial}
                      animationsEnabled={settings.animationsEnabled}
                      onStartRaceWeekend={handleStartRaceWeekend}
                      onSimulateRace={handleOpenSimulateRace}
                      onNavigate={handleNavigate}
                      onDismissTutorial={() => setCareer({ ...career, tutorialStep: 0 })}
                    />
                  </Suspense>
                ) : activeTab === 'paddock' || activeTab === 'feed' || activeTab === 'news' ? (
                  <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-10 pt-2 md:pt-8 pb-6 space-y-6">
                    <div className="flex flex-wrap items-end justify-between gap-4 pb-4 border-b border-white/[0.08]">
                      <h1 className="apex-screen-title text-white">Paddock</h1>
                      <div className="flex p-1 rounded-lg bg-white/5 border border-white/10">
                        {([
                          ['news', 'Notícias'],
                          ['social', 'Social'],
                          ['rumors', `Rumores (${(career.activeRumors ?? []).length})`],
                        ] as const).map(([id, label]) => (
                          <button
                            key={id}
                            type="button"
                            onClick={() => setPaddockSubTab(id)}
                            className={`min-h-[42px] px-4 rounded-lg text-xs font-semibold cursor-pointer ${
                              paddockSubTab === id ? 'bg-white text-black' : 'text-slate-300'
                            }`}
                          >
                            {label}
                          </button>
                        ))}
                      </div>
                    </div>

                    <Suspense fallback={LazyFallback}>
                      {paddockSubTab === 'social' ? (
                        <SocialFeedView
                          state={career}
                          embedded
                          onStartRace={handleStartRaceWeekend}
                          onSocialChoice={handleSocialChoice}
                        />
                      ) : paddockSubTab === 'rumors' ? (
                        <div className="py-2 space-y-5">
                          {/* Player Pre-Contract Offer */}
                          {career.playerPreContractOffer && !career.signedPlayerPreContract && (
                            <div className="p-4 rounded-xl bg-white/[0.06] border border-white/25 space-y-3">
                              <div className="flex flex-wrap items-center justify-between gap-2">
                                <div className="flex items-center gap-2">
                                  <span
                                    className="w-2.5 h-2.5 rounded-full shrink-0"
                                    style={{ backgroundColor: career.playerPreContractOffer.teamColor }}
                                  />
                                  <span className="text-sm font-bold text-white">
                                    Pré-contrato recebido: {career.playerPreContractOffer.teamName}
                                  </span>
                                </div>
                                <span className="text-xs font-mono-num text-emerald-400 font-bold">
                                  US$ {(career.playerPreContractOffer.salary / 1000).toFixed(1).replace('.', ',')}M/ano · {career.playerPreContractOffer.years}A
                                </span>
                              </div>
                              <p className="text-xs text-slate-200 leading-relaxed">
                                {career.playerPreContractOffer.contractReason} {career.playerPreContractOffer.managerNote}
                              </p>
                              <div className="flex flex-wrap gap-2">
                                <button
                                  type="button"
                                  onClick={handleSignPlayerPreContract}
                                  className="min-h-[42px] px-4 rounded-lg text-sm font-semibold text-white cursor-pointer"
                                  style={{ backgroundColor: career.playerPreContractOffer.teamColor }}
                                >
                                  Assinar pré-contrato
                                </button>
                                <button
                                  type="button"
                                  onClick={handleDeclinePlayerPreContract}
                                  className="min-h-[42px] px-4 rounded-lg bg-white/10 hover:bg-white/15 text-sm font-semibold text-slate-200 cursor-pointer"
                                >
                                  Recusar
                                </button>
                              </div>
                            </div>
                          )}

                          {/* Active Signed Pre-Contracts */}
                          {((career.signedPlayerPreContract) || (career.preContracts ?? []).some((pc) => pc.status === 'assinado')) && (
                            <div className="space-y-2">
                              <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                                Pré-contratos confirmados ({career.year + 1})
                              </h3>
                              <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                                {career.signedPlayerPreContract && (
                                  <div className="p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/30">
                                    <div className="text-sm font-bold text-white">
                                      Você → {career.signedPlayerPreContract.teamName}
                                    </div>
                                    <p className="text-xs text-slate-200 mt-0.5">
                                      {career.signedPlayerPreContract.role} · {career.signedPlayerPreContract.years}A (apresentação em {career.year + 1})
                                    </p>
                                  </div>
                                )}
                                {(career.preContracts ?? [])
                                  .filter((pc) => pc.status === 'assinado')
                                  .map((pc) => (
                                    <div key={pc.id} className="p-3 rounded-xl bg-white/[0.04] border border-white/15">
                                      <div className="flex items-center justify-between gap-2 text-sm font-bold text-white">
                                        <span>{pc.driverName}: {pc.fromTeamName} → {pc.toTeamName}</span>
                                        <span className="text-xs text-emerald-400 shrink-0">{pc.targetYear}</span>
                                      </div>
                                      <p className="text-xs text-slate-300 mt-0.5">{pc.reason}</p>
                                    </div>
                                  ))}
                              </div>
                            </div>
                          )}

                          {/* Rumors */}
                          {(career.activeRumors ?? []).length === 0 ? (
                            <div className="py-10 px-4 text-center flex flex-col items-center gap-3">
                              <MessageSquare className="w-8 h-8 text-slate-400" />
                              <p className="text-sm text-slate-300">
                                Nenhum rumor de transferência ativo ainda. Novos bastidores surgem ao longo da temporada.
                              </p>
                              <button
                                type="button"
                                onClick={handleStartRaceWeekend}
                                className="min-h-[44px] px-5 rounded-lg text-sm font-semibold text-white active:scale-[0.97] cursor-pointer"
                                style={{ backgroundColor: accent }}
                              >
                                Correr fim de semana
                              </button>
                            </div>
                          ) : (
                            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                              {(career.activeRumors ?? []).map((rm) => (
                                <div key={rm.id} className="p-3.5 rounded-xl bg-white/[0.03] border border-white/10">
                                  <div className="flex items-center justify-between gap-2 text-xs mb-1">
                                    <span className="font-semibold text-white">
                                      {rm.kind === 'player_interest'
                                        ? 'Interesse em você'
                                        : rm.kind === 'veteran_retire'
                                          ? 'Aposentadoria'
                                          : rm.kind === 'bidding_war'
                                            ? 'Disputa entre equipes'
                                            : rm.kind === 'academy_promo'
                                              ? 'Academia'
                                              : rm.kind === 'pre_contract'
                                                ? 'Pré-contrato'
                                                : 'Mercado IA'}
                                    </span>
                                    <span className="text-slate-400 capitalize">
                                      {rm.confidence ? `Confiança ${rm.confidence} · ` : ''}
                                      {rm.status}
                                    </span>
                                  </div>
                                  <div className="text-sm font-bold text-white leading-snug">{rm.headline}</div>
                                  <p className="text-xs text-slate-300 mt-1 leading-relaxed">{rm.summary}</p>
                                </div>
                              ))}
                            </div>
                          )}

                          {/* Recent Market Transactions Log */}
                          {(career.transferLog ?? []).length > 0 && (
                            <div className="space-y-2 pt-3 border-t border-white/[0.08]">
                              <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                                Movimentações recentes
                              </h3>
                              <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                                {(career.transferLog ?? []).slice(0, 8).map((tr) => (
                                  <div key={tr.id} className="p-3 rounded-xl bg-white/[0.025] border border-white/[0.08]">
                                    <div className="flex items-center justify-between gap-2 text-xs mb-0.5">
                                      <span className={`font-semibold ${tr.kind === 'demissao' || tr.kind === 'recusa' ? 'text-red-400' : tr.kind === 'pre_contrato' || tr.kind === 'promocao_academia' ? 'text-emerald-400' : 'text-white'}`}>
                                        {tr.kind === 'demissao'
                                          ? 'Demissão'
                                          : tr.kind === 'recusa'
                                            ? 'Recusa'
                                            : tr.kind === 'disputa'
                                              ? 'Disputa vencida'
                                              : tr.kind === 'pre_contrato'
                                                ? 'Pré-contrato'
                                                : tr.kind === 'promocao_academia'
                                                  ? 'Promoção da academia'
                                                  : tr.kind === 'aposentadoria'
                                                    ? 'Aposentadoria'
                                                    : 'Transferência'}
                                      </span>
                                      <span className="text-slate-400">
                                        {tr.year}{tr.round ? ` · E${tr.round}` : ''}
                                      </span>
                                    </div>
                                    <div className="text-sm font-semibold text-white leading-snug">{tr.headline}</div>
                                    <p className="text-xs text-slate-300 mt-0.5">{tr.reason}</p>
                                  </div>
                                ))}
                              </div>
                            </div>
                          )}
                        </div>
                      ) : (
                        <SecondaryViews
                          state={career}
                          tab="news"
                          onStartRace={handleStartRaceWeekend}
                          onNavigate={handleNavigate}
                          onUpgradeCar={handleUpgradeCar}
                          onUpgradeFacility={handleUpgradeFacility}
                          onUpgradeSkill={handleUpgradeSkill}
                          onBuyExtraTraining={handleBuyExtraTraining}
                          onTogglePersonalStaff={handleTogglePersonalStaff}
                          onHirePersonalPhysio={handleHirePersonalPhysio}
                          onHirePersonalEngineer={handleHirePersonalEngineer}
                          onActivateOwnerMode={handleActivateOwnerMode}
                          onOwnerHireDriver={handleOwnerHireDriver}
                          onResolveRivalArc={handleResolveRivalArc}
                        />
                      )}
                    </Suspense>
                  </div>
                ) : activeTab === 'car' || activeTab === 'rd' || activeTab === 'garage' ? (
                  <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-10 pt-2 md:pt-8 pb-6 space-y-6">
                    <div className="flex flex-wrap items-end justify-between gap-4 pb-4 border-b border-white/[0.08]">
                      <h1 className="apex-screen-title text-white">Carro &amp; Garagem</h1>
                      <div className="flex p-1 rounded-lg bg-white/5 border border-white/10">
                        <button
                          type="button"
                          onClick={() => setCarSubTab('rd')}
                          className={`min-h-[42px] px-4 rounded-lg text-xs font-semibold cursor-pointer ${
                            carSubTab === 'rd' ? 'bg-white text-black' : 'text-slate-300'
                          }`}
                        >
                          P&amp;D &amp; Equipe
                        </button>
                        <button
                          type="button"
                          onClick={() => setCarSubTab('garage')}
                          className={`min-h-[42px] px-4 rounded-lg text-xs font-semibold cursor-pointer ${
                            carSubTab === 'garage' ? 'bg-white text-black' : 'text-slate-300'
                          }`}
                        >
                          Garagem 2.5D &amp; Pintura
                        </button>
                      </div>
                    </div>

                    <Suspense fallback={LazyFallback}>
                      {carSubTab === 'garage' ? (
                        <GarageView
                          state={career}
                          embedded
                          animationsEnabled={settings.animationsEnabled}
                          onSaveLivery={handleSaveLivery}
                          onSaveHelmet={handleSaveHelmet}
                          onSaveNationality={handleSaveNationality}
                          onNavigate={handleNavigate}
                        />
                      ) : (
                        <SecondaryViews
                          state={career}
                          tab="rd"
                          onStartRace={handleStartRaceWeekend}
                          onNavigate={handleNavigate}
                          onUpgradeCar={handleUpgradeCar}
                          onUpgradeFacility={handleUpgradeFacility}
                          onUpgradeSkill={handleUpgradeSkill}
                          onBuyExtraTraining={handleBuyExtraTraining}
                          onTogglePersonalStaff={handleTogglePersonalStaff}
                          onHirePersonalPhysio={handleHirePersonalPhysio}
                          onHirePersonalEngineer={handleHirePersonalEngineer}
                          onActivateOwnerMode={handleActivateOwnerMode}
                          onOwnerHireDriver={handleOwnerHireDriver}
                          onResolveRivalArc={handleResolveRivalArc}
                        />
                      )}
                    </Suspense>
                  </div>
                ) : activeTab === 'career' || activeTab === 'skills' || activeTab === 'trophies' || activeTab === 'achievements' || activeTab === 'academy' || activeTab === 'owner' ? (
                  <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-10 pt-2 md:pt-8 pb-6 space-y-6">
                    <div className="flex flex-wrap items-end justify-between gap-4 pb-4 border-b border-white/[0.08]">
                      <h1 className="apex-screen-title text-white">Carreira</h1>
                      <div className="flex flex-wrap p-1 rounded-lg bg-white/5 border border-white/10 gap-0.5">
                        {([
                          ['skills', 'Habilidades'],
                          ['trophies', 'Troféus'],
                          ['achievements', 'Conquistas'],
                          ['academy', 'Academia'],
                          ...(career.player.isOwnerModeUnlocked ? ([['owner', 'Dono']] as const) : []),
                        ] as const).map(([id, label]) => (
                          <button
                            key={id}
                            type="button"
                            onClick={() => setCareerSubTab(id)}
                            className={`min-h-[42px] px-3.5 rounded-lg text-xs font-semibold cursor-pointer ${
                              careerSubTab === id ? 'bg-white text-black' : 'text-slate-300'
                            }`}
                          >
                            {label}
                          </button>
                        ))}
                      </div>
                    </div>

                    <Suspense fallback={LazyFallback}>
                      {careerSubTab === 'trophies' ? (
                        <TrophyRoomView state={career} onStartRace={handleStartRaceWeekend} />
                      ) : careerSubTab === 'academy' ? (
                        <AcademyView
                          state={career}
                          onRecruit={handleRecruitProtege}
                          onStartRace={handleStartRaceWeekend}
                        />
                      ) : careerSubTab === 'owner' ? (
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
                      ) : (
                        <SecondaryViews
                          state={career}
                          tab={careerSubTab}
                          onStartRace={handleStartRaceWeekend}
                          onNavigate={handleNavigate}
                          onUpgradeCar={handleUpgradeCar}
                          onUpgradeFacility={handleUpgradeFacility}
                          onUpgradeSkill={handleUpgradeSkill}
                          onBuyExtraTraining={handleBuyExtraTraining}
                          onTogglePersonalStaff={handleTogglePersonalStaff}
                          onHirePersonalPhysio={handleHirePersonalPhysio}
                          onHirePersonalEngineer={handleHirePersonalEngineer}
                          onActivateOwnerMode={handleActivateOwnerMode}
                          onOwnerHireDriver={handleOwnerHireDriver}
                          onResolveRivalArc={handleResolveRivalArc}
                        />
                      )}
                    </Suspense>
                  </div>
                ) : (
                  <div className="md:pt-6">
                    <Suspense fallback={LazyFallback}>
                      <SecondaryViews
                        state={career}
                        tab={activeTab}
                        onStartRace={handleStartRaceWeekend}
                        onNavigate={handleNavigate}
                        onUpgradeCar={handleUpgradeCar}
                        onUpgradeFacility={handleUpgradeFacility}
                        onUpgradeSkill={handleUpgradeSkill}
                        onBuyExtraTraining={handleBuyExtraTraining}
                        onTogglePersonalStaff={handleTogglePersonalStaff}
                        onHirePersonalPhysio={handleHirePersonalPhysio}
                        onHirePersonalEngineer={handleHirePersonalEngineer}
                        onActivateOwnerMode={handleActivateOwnerMode}
                        onOwnerHireDriver={handleOwnerHireDriver}
                        onResolveRivalArc={handleResolveRivalArc}
                      />
                    </Suspense>
                  </div>
                )}
            </main>
          )}
        </div>

      {/* Category Promotion Debut Modal */}
      {career.pendingTierDebut && career.phase === 'RACE_HUB' && (() => {
        const debutFeat = getTierFeatures(career.pendingTierDebut);
        return (
          <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-md flex items-center justify-center p-4">
            <div
              role="dialog"
              aria-modal="true"
              aria-labelledby="tier-debut-title"
              className="apex-scale-in apex-hero-card p-6 sm:p-8 max-w-lg w-full space-y-4"
            >
              <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider" style={{ color: accent }}>
                <Sparkles className="w-4 h-4" />
                Estreia na {career.pendingTierDebut}
              </div>
              <h3 id="tier-debut-title" className="font-display text-3xl font-bold text-white">
                {debutFeat.debutTitle}
              </h3>
              <p className="text-sm text-slate-200 leading-relaxed">
                {debutFeat.debutSummary}
              </p>
              <ul className="space-y-2 text-sm text-slate-300 bg-white/[0.04] border border-white/10 rounded-xl p-4">
                {(debutFeat.debutBullets ?? []).map((b, i) => (
                  <li key={i} className="flex items-start gap-2">
                    <span className="w-1.5 h-1.5 rounded-full mt-2 shrink-0" style={{ backgroundColor: accent }} />
                    <span>{b}</span>
                  </li>
                ))}
              </ul>
              <button
                type="button"
                onClick={() => setCareer({ ...career, pendingTierDebut: null })}
                className="w-full min-h-[48px] px-6 py-3 rounded-lg text-white text-sm font-semibold active:scale-[0.98] cursor-pointer"
                style={{ backgroundColor: accent }}
              >
                Entendi — vamos correr
              </button>
            </div>
          </div>
        );
      })()}

      {/* Regulation Change Modal (every 4 years in F1) */}
      {career.pendingRegulationSummary && career.phase === 'RACE_HUB' && !career.pendingTierDebut && (
        <Suspense fallback={null}>
          <RegulationModal
            regulation={career.pendingRegulationSummary}
            accentColor={accent}
            onDismiss={handleDismissRegulation}
          />
        </Suspense>
      )}

      {/* Narrative Event Modal */}
      {career.pendingEvent && career.phase === 'RACE_HUB' && !career.pendingRegulationSummary && !career.pendingTierDebut && (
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
                <div className="p-3 rounded-xl bg-white/[0.08] border border-white/20 flex items-center gap-2 text-xs text-white">
                  <ShieldAlert className="w-4 h-4 shrink-0 text-white" />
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

      {/* Toast Queue: strictly one notification at a time, paused during modals */}
      {activeToast && (
        <div className="fixed top-4 right-4 sm:top-5 sm:right-5 z-50 max-w-[calc(100vw-2rem)] sm:max-w-xs w-full pointer-events-none">
          <div
            key={activeToast.id}
            className="apex-slide-up apex-card px-4 py-3 shadow-2xl border border-white/20 flex items-start gap-3 pointer-events-auto"
          >
            {activeToast.isTrophy && <Trophy className="w-5 h-5 shrink-0 mt-0.5" style={{ color: accent }} />}
            <div className="min-w-0 flex-1">
              <div className="text-sm font-bold text-white">{activeToast.title}</div>
              <div className="text-xs text-slate-300 mt-0.5">{activeToast.subtitle}</div>
            </div>
            <button
              type="button"
              onClick={() => setToasts((prev) => prev.filter((t) => t.id !== activeToast.id))}
              className="p-1 text-slate-400 hover:text-white cursor-pointer shrink-0"
              aria-label="Fechar aviso"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}
      </div>
  );
}
