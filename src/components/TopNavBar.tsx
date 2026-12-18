import React, { useEffect, useState } from 'react';
import {
  ArrowLeft,
  Award,
  BarChart3,
  Briefcase,
  Calendar,
  ChevronRight,
  Cpu,
  Flag,
  Flame,
  GraduationCap,
  Home,
  Menu,
  MessageCircle,
  Newspaper,
  Palette,
  Settings,
  Trophy,
  Users,
  X,
  Zap,
} from 'lucide-react';
import { getPlayerTeam, getSkillUpgradeCost, getTierSkillCap } from '../engine/careerEngine';
import { CareerState, MainTab } from '../types/game';
import { HelmetSVG } from './HelmetSVG';

interface TopNavBarProps {
  state: CareerState;
  activeTab: MainTab;
  onSelectTab: (tab: MainTab) => void;
  onBackToTitle: () => void;
  onOpenSettings: () => void;
}

export const TopNavBar: React.FC<TopNavBarProps> = ({
  state,
  activeTab,
  onSelectTab,
  onBackToTitle,
  onOpenSettings,
}) => {
  const team = getPlayerTeam(state);
  const [showMoreSheet, setShowMoreSheet] = useState(false);

  const primaryTabs: { id: MainTab; label: string }[] = [
    { id: 'calendar', label: 'Calendário' },
    { id: 'races', label: 'Corridas' },
    { id: 'standings', label: 'Classificação' },
    { id: 'teams', label: 'Equipes' },
    { id: 'feed', label: 'Feed' },
  ];

  const tierCap = getTierSkillCap(state.tier);
  const hasSkillUpgrade = Object.values(state.player.skills).some(
    (lvl) => lvl < tierCap && lvl < 10 && state.player.xp >= getSkillUpgradeCost(lvl)
  );
  const hasRdUpgrade = state.resourcePoints >= 120;
  const hasNotification = hasSkillUpgrade || hasRdUpgrade;

  const isMoreActive =
    activeTab === 'skills' ||
    activeTab === 'races' ||
    activeTab === 'teams' ||
    activeTab === 'news' ||
    activeTab === 'feed' ||
    activeTab === 'trophies' ||
    activeTab === 'achievements' ||
    activeTab === 'academy' ||
    activeTab === 'owner' ||
    activeTab === 'garage';

  useEffect(() => {
    if (!showMoreSheet) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setShowMoreSheet(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [showMoreSheet]);

  const handleMobileNavSelect = (tab: MainTab) => {
    onSelectTab(tab);
    setShowMoreSheet(false);
  };

  const mobileBottomItems: {
    id: 'team' | 'calendar' | 'standings' | 'rd' | 'more';
    label: string;
    icon: React.ReactNode;
    active: boolean;
    dot?: boolean;
    onClick: () => void;
  }[] = [
    {
      id: 'team',
      label: 'Equipe',
      icon: <Home className="w-5 h-5" />,
      active: activeTab === 'team',
      onClick: () => handleMobileNavSelect('team'),
    },
    {
      id: 'calendar',
      label: 'Corridas',
      icon: <Calendar className="w-5 h-5" />,
      active: activeTab === 'calendar' || activeTab === 'races',
      onClick: () => handleMobileNavSelect('calendar'),
    },
    {
      id: 'standings',
      label: 'Tabela',
      icon: <BarChart3 className="w-5 h-5" />,
      active: activeTab === 'standings',
      onClick: () => handleMobileNavSelect('standings'),
    },
    {
      id: 'rd',
      label: 'P&D',
      icon: <Cpu className="w-5 h-5" />,
      active: activeTab === 'rd',
      dot: hasRdUpgrade,
      onClick: () => handleMobileNavSelect('rd'),
    },
    {
      id: 'more',
      label: 'Mais',
      icon: <Menu className="w-5 h-5" />,
      active: isMoreActive || showMoreSheet,
      dot: hasSkillUpgrade,
      onClick: () => setShowMoreSheet(true),
    },
  ];

  const moreMenuItems: {
    tab?: MainTab;
    label: string;
    subtitle: string;
    icon: React.ReactNode;
    badge?: string;
    action?: () => void;
  }[] = [
    {
      tab: 'garage',
      label: 'Garagem 2.5D & Pintura',
      subtitle: 'Personalize pintura do carro, acabamento e capacete',
      icon: <Palette className="w-5 h-5" style={{ color: team.primaryColor }} />,
    },
    {
      tab: 'garage',
      label: 'Garagem 2.5D & Pintura',
      subtitle: 'Personalize pintura do carro, acabamento e capacete',
      icon: <Palette className="w-5 h-5" style={{ color: team.primaryColor }} />,
    },
    {
      tab: 'skills',
      label: 'Habilidades do Piloto',
      subtitle: `${state.player.xp} XP disponível · Teto ${state.tier}: Nv. ${tierCap}`,
      icon: <Zap className="w-5 h-5" style={{ color: team.primaryColor }} />,
      badge: hasSkillUpgrade ? 'Evoluir' : undefined,
    },
    {
      tab: 'races',
      label: 'Resultados da Temporada',
      subtitle: `${state.seasonResults.length} corrida(s) concluída(s) em ${state.year}`,
      icon: <Flag className="w-5 h-5 text-white" />,
    },
    {
      tab: 'teams',
      label: 'Equipes & Grid',
      subtitle: `Todas as escuderias e pilotos da ${state.tier}`,
      icon: <Users className="w-5 h-5 text-slate-200" />,
    },
    {
      tab: 'feed',
      label: 'Feed Social',
      subtitle: `${(state.socialFeed ?? []).length} publicações recentes do paddock`,
      icon: <MessageCircle className="w-5 h-5 text-sky-300" />,
    },
    {
      tab: 'news',
      label: 'Notícias & Rival',
      subtitle: state.rival ? `Rival: ${state.rival.name} (${state.rival.intensity}%)` : 'Bastidores e traços',
      icon: state.rival ? <Flame className="w-5 h-5" style={{ color: team.primaryColor }} /> : <Newspaper className="w-5 h-5 text-slate-200" />,
    },
    {
      tab: 'trophies',
      label: 'Sala de Troféus',
      subtitle: 'Títulos, vitórias, pódios e poles da carreira',
      icon: <Award className="w-5 h-5 text-amber-400" />,
    },
    {
      tab: 'achievements',
      label: 'Conquistas',
      subtitle: `${state.unlockedAchievements.length} conquista(s) desbloqueada(s)`,
      icon: <Trophy className="w-5 h-5 text-white" />,
    },
    {
      tab: 'academy',
      label: 'Academia Júnior',
      subtitle:
        state.tier === 'F2' || state.tier === 'F1'
          ? state.protege?.status === 'ativo'
            ? `Pupilo: ${state.protege.name} (${state.protege.tier})`
            : 'Apadrinhe um talento do Kart'
          : 'Desbloqueada a partir da F2',
      icon: <GraduationCap className="w-5 h-5 text-emerald-300" />,
    },
    ...(state.player.isOwnerModeUnlocked
      ? [
          {
            tab: 'owner' as MainTab,
            label: 'Modo Dono de Equipe',
            subtitle: 'Gestão executiva e contratações na F1',
            icon: <Briefcase className="w-5 h-5" style={{ color: team.primaryColor }} />,
          },
        ]
      : []),
    {
      label: 'Configurações & Save',
      subtitle: 'Velocidade da corrida, som, vibração e exportar save',
      icon: <Settings className="w-5 h-5 text-slate-200" />,
      action: () => {
        setShowMoreSheet(false);
        onOpenSettings();
      },
    },
  ];

  return (
    <>
      {/* MOBILE TOP BAR (< 768px): compact, clean, zero horizontal scroll */}
      <header className="md:hidden w-full px-3 pt-2.5 pb-2 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <button
            type="button"
            onClick={onBackToTitle}
            className="min-w-[44px] min-h-[44px] rounded-lg apex-pill-nav flex items-center justify-center text-slate-200 active:scale-[0.97] active:opacity-80 cursor-pointer shrink-0"
            aria-label="Voltar ao menu principal"
          >
            <ArrowLeft className="w-5 h-5" />
          </button>

          <button
            type="button"
            onClick={() => onSelectTab('team')}
            className="min-h-[44px] px-2.5 rounded-lg flex items-center gap-2 active:scale-[0.97] active:opacity-80 cursor-pointer min-w-0"
            aria-label="Ir para o painel da equipe"
          >
            <svg width="24" height="13" viewBox="0 0 42 20" aria-hidden="true" className="shrink-0">
              <path d="M2 16 L14 4 L34 4 L29 9 L17 9 L13 13 L25 13 L21 16 Z" fill={team.primaryColor} />
              <path d="M35 4 L40 4 L34 16 L29 16 Z" fill="#FFFFFF" />
            </svg>
            <div className="text-left min-w-0">
              <div className="font-display font-extrabold text-base tracking-wider leading-none text-white">
                F1 APEX
              </div>
              <div className="text-xs text-slate-400 truncate leading-tight">
                {state.tier} · {state.year}
              </div>
            </div>
          </button>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={onOpenSettings}
            className="min-w-[44px] min-h-[44px] rounded-lg apex-pill-nav flex items-center justify-center text-slate-200 active:scale-[0.97] active:opacity-80 cursor-pointer"
            aria-label="Configurações e salvar"
          >
            <Settings className="w-5 h-5" />
          </button>

          <button
            type="button"
            onClick={() => onSelectTab('news')}
            className="relative min-w-[44px] min-h-[44px] rounded-lg apex-pill-nav p-1.5 flex items-center justify-center active:scale-[0.97] active:opacity-80 cursor-pointer"
            aria-label={`Perfil do piloto ${state.player.name}`}
          >
            <HelmetSVG helmet={state.player.helmet} size={28} />
            {hasNotification && (
              <span
                className="absolute top-1 right-1 w-2.5 h-2.5 rounded-full border border-[#08090C]"
                style={{ backgroundColor: team.primaryColor }}
              />
            )}
          </button>
        </div>
      </header>

      {/* DESKTOP TOP BAR (>= 768px): keeps full desktop layout with 8px control radii & >=44px touch targets */}
      <header className="hidden md:flex w-full max-w-[1440px] mx-auto px-6 pt-4 pb-5 flex-nowrap items-center justify-between gap-3">
        {/* Left: Back Button + P&D + Habilidades */}
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={onBackToTitle}
            className="min-w-[44px] min-h-[44px] rounded-lg apex-pill-nav flex items-center justify-center text-slate-300 hover:text-white hover:border-white/25 active:scale-[0.97] transition-all cursor-pointer shrink-0"
            title="Voltar ao Menu Principal"
            aria-label="Voltar ao menu principal"
          >
            <ArrowLeft className="w-4 h-4" />
          </button>

          <button
            type="button"
            onClick={() => onSelectTab('rd')}
            className={`px-3.5 min-h-[44px] rounded-lg apex-pill-nav text-xs font-semibold flex items-center gap-1.5 active:scale-[0.97] transition-all cursor-pointer whitespace-nowrap shrink-0 ${
              activeTab === 'rd' ? 'text-white border-white/30 bg-white/15' : 'text-slate-300 hover:text-white'
            }`}
            title="Centro de P&D e Fábrica"
          >
            <Cpu className="w-4 h-4" style={{ color: team.primaryColor }} />
            P&D
          </button>

          <button
            type="button"
            onClick={() => onSelectTab('skills')}
            className={`px-3.5 min-h-[44px] rounded-lg apex-pill-nav text-xs font-semibold flex items-center gap-1.5 active:scale-[0.97] transition-all cursor-pointer whitespace-nowrap shrink-0 ${
              activeTab === 'skills' ? 'text-white border-white/30 bg-white/15' : 'text-slate-300 hover:text-white'
            }`}
            title="Árvore de Habilidades"
          >
            <Zap className="w-4 h-4" style={{ color: team.primaryColor }} />
            <span>Habilidades</span>
          </button>
        </div>

        {/* Center: Primary Desktop Navigation */}
        <nav
          aria-label="Navegação principal"
          className="apex-pill-nav rounded-xl px-2 py-1 flex items-center gap-1 shrink-0"
        >
          <button
            type="button"
            onClick={() => onSelectTab('team')}
            className={`px-3 min-h-[44px] rounded-lg flex items-center gap-2 active:scale-[0.97] transition-all cursor-pointer shrink-0 ${
              activeTab === 'team' ? 'bg-white/15 text-white' : 'text-slate-200 hover:bg-white/5'
            }`}
            title="Painel Principal da Equipe"
          >
            <svg width="24" height="13" viewBox="0 0 42 20" aria-hidden="true">
              <path d="M2 16 L14 4 L34 4 L29 9 L17 9 L13 13 L25 13 L21 16 Z" fill={team.primaryColor} />
              <path d="M35 4 L40 4 L34 16 L29 16 Z" fill="#FFFFFF" />
            </svg>
            <span className="font-display font-extrabold text-sm tracking-wider">APEX</span>
          </button>

          {primaryTabs.map((t) => {
            const active = activeTab === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => onSelectTab(t.id)}
                className={`px-3.5 min-h-[44px] rounded-lg text-xs font-semibold active:scale-[0.97] transition-all cursor-pointer whitespace-nowrap shrink-0 ${
                  active ? 'text-white shadow-sm' : 'text-slate-300 hover:text-white'
                }`}
                style={active ? { backgroundColor: team.primaryColor } : undefined}
              >
                {t.label}
              </button>
            );
          })}
        </nav>

        {/* Right: Notícias, Troféus, Dono, Settings, Avatar */}
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => onSelectTab('news')}
            className={`px-3.5 min-h-[44px] rounded-lg apex-pill-nav text-xs font-semibold active:scale-[0.97] transition-all cursor-pointer whitespace-nowrap shrink-0 ${
              activeTab === 'news' ? 'bg-white/15 text-white border-white/30' : 'text-slate-200 hover:text-white'
            }`}
            title="Notícias & Rival"
          >
            Notícias
          </button>

          <button
            type="button"
            onClick={() => onSelectTab('garage')}
            className={`min-w-[44px] min-h-[44px] rounded-lg apex-pill-nav flex items-center justify-center active:scale-[0.97] transition-all cursor-pointer shrink-0 ${
              activeTab === 'garage' ? 'bg-white/15 text-white border-white/30' : 'text-slate-300 hover:text-white'
            }`}
            title="Garagem 2.5D & Pintura"
            aria-label="Garagem"
          >
            <Palette className="w-4 h-4" style={activeTab === 'garage' ? { color: team.primaryColor } : undefined} />
          </button>

          <button
            type="button"
            onClick={() => onSelectTab('garage')}
            className={`min-w-[44px] min-h-[44px] rounded-lg apex-pill-nav flex items-center justify-center active:scale-[0.97] transition-all cursor-pointer shrink-0 ${
              activeTab === 'garage' ? 'bg-white/15 text-white border-white/30' : 'text-slate-300 hover:text-white'
            }`}
            title="Garagem 2.5D & Pintura"
            aria-label="Garagem"
          >
            <Palette className="w-4 h-4" style={activeTab === 'garage' ? { color: team.primaryColor } : undefined} />
          </button>

          <button
            type="button"
            onClick={() => onSelectTab('trophies')}
            className={`min-w-[44px] min-h-[44px] rounded-lg apex-pill-nav flex items-center justify-center active:scale-[0.97] transition-all cursor-pointer shrink-0 ${
              activeTab === 'trophies' ? 'bg-white/15 text-white border-white/30' : 'text-slate-300 hover:text-white'
            }`}
            title="Sala de Troféus"
            aria-label="Sala de Troféus"
          >
            <Award className="w-4 h-4" style={activeTab === 'trophies' ? { color: team.primaryColor } : undefined} />
          </button>

          <button
            type="button"
            onClick={() => onSelectTab('achievements')}
            className={`min-w-[44px] min-h-[44px] rounded-lg apex-pill-nav flex items-center justify-center active:scale-[0.97] transition-all cursor-pointer shrink-0 ${
              activeTab === 'achievements' ? 'bg-white/15 text-white border-white/30' : 'text-slate-300 hover:text-white'
            }`}
            title="Conquistas"
            aria-label="Conquistas"
          >
            <Trophy className="w-4 h-4" style={activeTab === 'achievements' ? { color: team.primaryColor } : undefined} />
          </button>

          <button
            type="button"
            onClick={() => onSelectTab('academy')}
            className={`min-w-[44px] min-h-[44px] rounded-lg apex-pill-nav flex items-center justify-center active:scale-[0.97] transition-all cursor-pointer shrink-0 ${
              activeTab === 'academy' ? 'bg-white/15 text-white border-white/30' : 'text-slate-300 hover:text-white'
            }`}
            title="Academia Júnior"
            aria-label="Academia Júnior"
          >
            <GraduationCap className="w-4 h-4" style={activeTab === 'academy' ? { color: team.primaryColor } : undefined} />
          </button>

          {state.player.isOwnerModeUnlocked && (
            <button
              type="button"
              onClick={() => onSelectTab('owner')}
              className={`min-w-[44px] min-h-[44px] rounded-lg apex-pill-nav flex items-center justify-center active:scale-[0.97] transition-all cursor-pointer shrink-0 ${
                activeTab === 'owner' ? 'bg-white/15 text-white border-white/30' : 'text-slate-300 hover:text-white'
              }`}
              title="Modo Dono de Equipe"
              aria-label="Modo Dono de Equipe"
            >
              <Briefcase className="w-4 h-4" style={activeTab === 'owner' ? { color: team.primaryColor } : undefined} />
            </button>
          )}

          <button
            type="button"
            onClick={onOpenSettings}
            className="min-w-[44px] min-h-[44px] rounded-lg apex-pill-nav flex items-center justify-center text-slate-300 hover:text-white active:scale-[0.97] transition-all cursor-pointer shrink-0"
            title="Configurações & Salvar"
            aria-label="Configurações"
          >
            <Settings className="w-4 h-4" />
          </button>

          <button
            type="button"
            onClick={() => onSelectTab('team')}
            className="relative min-w-[44px] min-h-[44px] rounded-full apex-pill-nav p-1.5 flex items-center justify-center active:scale-[0.97] cursor-pointer shrink-0"
            title={`${state.player.name} #${state.player.number}`}
            aria-label="Perfil do piloto"
          >
            <HelmetSVG helmet={state.player.helmet} size={26} />
            {hasNotification && (
              <span
                className="absolute -top-0.5 -right-0.5 w-2.5 h-2.5 rounded-full border border-[#08090C]"
                style={{ backgroundColor: team.primaryColor }}
              />
            )}
          </button>
        </div>
      </header>

      {/* MOBILE FIXED BOTTOM NAVIGATION (< 768px) */}
      <nav
        aria-label="Navegação inferior"
        className="md:hidden fixed bottom-0 inset-x-0 z-40 bg-[#0D1017]/95 backdrop-blur-md border-t border-white/12 px-1.5 pt-1 pb-safe"
      >
        <div className="grid grid-cols-5 gap-1">
          {mobileBottomItems.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={item.onClick}
              className={`relative min-h-[48px] px-1 py-1.5 rounded-lg flex flex-col items-center justify-center gap-0.5 active:scale-[0.97] active:opacity-80 transition-all cursor-pointer ${
                item.active ? 'bg-white/[0.08] text-white' : 'text-slate-400'
              }`}
              aria-current={item.active ? 'page' : undefined}
            >
              {item.active && (
                <span
                  className="absolute top-0 left-3 right-3 h-0.5 rounded-full"
                  style={{ backgroundColor: team.primaryColor }}
                />
              )}
              <span className="relative" style={item.active ? { color: team.primaryColor } : undefined}>
                {item.icon}
                {item.dot && (
                  <span
                    className="absolute -top-0.5 -right-1 w-2 h-2 rounded-full"
                    style={{ backgroundColor: team.primaryColor }}
                  />
                )}
              </span>
              <span className="text-xs font-semibold leading-none whitespace-nowrap">{item.label}</span>
            </button>
          ))}
        </div>
      </nav>

      {/* MOBILE "MAIS" BOTTOM SHEET DRAWER */}
      {showMoreSheet && (
        <div
          className="md:hidden fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-end"
          onClick={() => setShowMoreSheet(false)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="mobile-more-title"
            className="w-full rounded-t-xl bg-[#121621] border-t border-white/15 px-4 pt-3 pb-safe max-h-[82vh] overflow-y-auto"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="w-10 h-1 bg-white/20 rounded-full mx-auto mb-3" />
            <div className="flex items-center justify-between mb-3">
              <div>
                <h2 id="mobile-more-title" className="font-display text-2xl font-bold text-white">
                  Mais Opções
                </h2>
                <p className="text-xs text-slate-400">
                  {state.player.name} · {team.shortName} ({state.tier} {state.year})
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowMoreSheet(false)}
                className="min-w-[44px] min-h-[44px] rounded-lg bg-white/10 text-white flex items-center justify-center active:scale-[0.97] cursor-pointer"
                aria-label="Fechar menu"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="divide-y divide-white/[0.08]">
              {moreMenuItems.map((item) => (
                <button
                  key={item.label}
                  type="button"
                  onClick={() => {
                    if (item.action) {
                      item.action();
                    } else if (item.tab) {
                      handleMobileNavSelect(item.tab);
                    }
                  }}
                  className="w-full min-h-[56px] py-3 px-2 flex items-center justify-between gap-3 text-left active:bg-white/[0.06] active:scale-[0.99] transition-all cursor-pointer"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-10 h-10 rounded-lg bg-white/[0.06] flex items-center justify-center shrink-0">
                      {item.icon}
                    </div>
                    <div className="min-w-0">
                      <div className="text-sm font-semibold text-white truncate flex items-center gap-2">
                        <span>{item.label}</span>
                        {item.badge && (
                          <span
                            className="text-xs font-bold px-2 py-0.5 rounded-full text-white"
                            style={{ backgroundColor: team.primaryColor }}
                          >
                            {item.badge}
                          </span>
                        )}
                      </div>
                      <div className="text-xs text-slate-400 truncate">{item.subtitle}</div>
                    </div>
                  </div>
                  <ChevronRight className="w-5 h-5 text-slate-400 shrink-0" />
                </button>
              ))}
            </div>
          </div>
        </div>
      )}
    </>
  );
};
