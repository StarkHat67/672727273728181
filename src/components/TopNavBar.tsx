import React, { useEffect, useState } from 'react';
import {
  ArrowLeft,
  BarChart3,
  Calendar,
  ChevronRight,
  Flag,
  Home,
  Menu,
  MessageCircle,
  Palette,
  Settings,
  Trophy,
  Volume2,
  VolumeX,
  Wrench,
  X,
  Zap,
} from 'lucide-react';
import { getPlayerTeam, getSkillUpgradeCost, getTierSkillCap } from '../engine/careerEngine';
import { CareerState, MainTab } from '../types/game';
import { HelmetSVG } from './HelmetSVG';

interface TopNavBarProps {
  state: CareerState;
  activeTab: MainTab;
  soundEnabled: boolean;
  onToggleSound: () => void;
  onSelectTab: (tab: MainTab) => void;
  onBackToTitle: () => void;
  onOpenSettings: () => void;
  onOpenExperimentalModes?: () => void;
}

const normalizeNavGroup = (tab: MainTab): 'team' | 'calendar' | 'standings' | 'car' | 'garage' | 'paddock' | 'career' => {
  if (tab === 'calendar' || tab === 'races') return 'calendar';
  if (tab === 'standings' || tab === 'teams') return 'standings';
  if (tab === 'garage') return 'garage';
  if (tab === 'car' || tab === 'rd') return 'car';
  if (tab === 'paddock' || tab === 'news' || tab === 'feed') return 'paddock';
  if (tab === 'career' || tab === 'skills' || tab === 'trophies' || tab === 'achievements' || tab === 'academy' || tab === 'owner') {
    return 'career';
  }
  return 'team';
};

export const TopNavBar: React.FC<TopNavBarProps> = ({
  state,
  activeTab,
  soundEnabled,
  onToggleSound,
  onSelectTab,
  onBackToTitle,
  onOpenSettings,
  onOpenExperimentalModes,
}) => {
  const team = getPlayerTeam(state);
  const [showMoreSheet, setShowMoreSheet] = useState(false);

  const activeGroup = normalizeNavGroup(activeTab);

  const tierCap = getTierSkillCap(state.tier);
  const hasSkillUpgrade = Object.values(state.player.skills).some(
    (lvl) => lvl < tierCap && lvl < 10 && state.player.xp >= getSkillUpgradeCost(lvl, state.player.skills)
  );
  const hasRdUpgrade = state.resourcePoints >= 120;
  const hasNotification = hasSkillUpgrade || hasRdUpgrade;

  const railItems: {
    id: 'team' | 'calendar' | 'standings' | 'car' | 'garage' | 'paddock' | 'career';
    label: string;
    icon: React.ReactNode;
    dot?: boolean;
  }[] = [
    { id: 'team', label: 'Início', icon: <Home className="w-[18px] h-[18px]" /> },
    { id: 'calendar', label: 'Calendário', icon: <Flag className="w-[18px] h-[18px]" /> },
    { id: 'standings', label: 'Tabela', icon: <BarChart3 className="w-[18px] h-[18px]" /> },
    { id: 'car', label: 'P&D', icon: <Wrench className="w-[18px] h-[18px]" />, dot: hasRdUpgrade },
    { id: 'garage', label: 'Garagem', icon: <Palette className="w-[18px] h-[18px]" /> },
    { id: 'paddock', label: 'Paddock', icon: <MessageCircle className="w-[18px] h-[18px]" /> },
    { id: 'career', label: 'Carreira', icon: <Trophy className="w-[18px] h-[18px]" />, dot: hasSkillUpgrade },
  ];

  useEffect(() => {
    if (!showMoreSheet) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setShowMoreSheet(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [showMoreSheet]);

  const handleSelect = (tab: MainTab) => {
    onSelectTab(tab);
    setShowMoreSheet(false);
  };

  const moreMenuItems: {
    id: string;
    label: string;
    subtitle: string;
    icon: React.ReactNode;
    badge?: string;
    action: () => void;
  }[] = [
    {
      id: 'garage_showcase',
      label: 'Garagem 2.5D & Pintura',
      subtitle: 'Personalize pintura, acabamento, número e capacete',
      icon: <Palette className="w-5 h-5" style={{ color: team.primaryColor }} />,
      action: () => handleSelect('garage'),
    },
    {
      id: 'career_hub',
      label: 'Carreira & Habilidades',
      subtitle: `${state.player.xp.toLocaleString('pt-BR')} XP · Troféus, conquistas, academia${state.player.isOwnerModeUnlocked ? ' e Dono' : ''}`,
      icon: <Zap className="w-5 h-5" style={{ color: team.primaryColor }} />,
      badge: hasSkillUpgrade ? 'Evoluir' : undefined,
      action: () => handleSelect('career'),
    },
    ...(onOpenExperimentalModes
      ? [
          {
            id: 'experiments',
            label: 'Desafios & Corrida Rápida',
            subtitle: 'Desafios, corrida do dia e sandbox fora da carreira',
            icon: <Calendar className="w-5 h-5 text-slate-200" />,
            action: () => {
              setShowMoreSheet(false);
              onOpenExperimentalModes();
            },
          },
        ]
      : []),
    {
      id: 'settings',
      label: 'Configurações & Save',
      subtitle: 'Velocidade da corrida, animações e exportar save',
      icon: <Settings className="w-5 h-5 text-slate-200" />,
      action: () => {
        setShowMoreSheet(false);
        onOpenSettings();
      },
    },
    {
      id: 'back_title',
      label: 'Voltar ao Menu Principal',
      subtitle: 'Progresso salvo automaticamente no navegador',
      icon: <ArrowLeft className="w-5 h-5 text-slate-300" />,
      action: () => {
        setShowMoreSheet(false);
        onBackToTitle();
      },
    },
  ];

  const mobileBottomItems: {
    id: string;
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
      active: activeGroup === 'team',
      onClick: () => handleSelect('team'),
    },
    {
      id: 'calendar',
      label: 'Correr',
      icon: <Flag className="w-5 h-5" />,
      active: activeGroup === 'calendar',
      onClick: () => handleSelect('calendar'),
    },
    {
      id: 'standings',
      label: 'Tabela',
      icon: <BarChart3 className="w-5 h-5" />,
      active: activeGroup === 'standings',
      onClick: () => handleSelect('standings'),
    },
    {
      id: 'car',
      label: 'Carro',
      icon: <Palette className="w-5 h-5" />,
      active: activeGroup === 'car' || activeGroup === 'garage',
      dot: hasRdUpgrade,
      onClick: () => handleSelect('car'),
    },
    {
      id: 'paddock',
      label: 'Paddock',
      icon: <MessageCircle className="w-5 h-5" />,
      active: activeGroup === 'paddock',
      onClick: () => handleSelect('paddock'),
    },
    {
      id: 'more',
      label: 'Mais',
      icon: <Menu className="w-5 h-5" />,
      active: activeGroup === 'career' || showMoreSheet,
      dot: hasSkillUpgrade,
      onClick: () => setShowMoreSheet(true),
    },
  ];

  return (
    <>
      {/* MOBILE TOP BAR (< 768px) */}
      <header className="md:hidden w-full px-3 pt-2.5 pb-2 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <button
            type="button"
            onClick={onBackToTitle}
            className="min-w-[44px] min-h-[44px] rounded-lg bg-white/[0.05] backdrop-blur-md flex items-center justify-center text-slate-200 active:scale-[0.97] active:opacity-80 cursor-pointer shrink-0"
            aria-label="Voltar ao menu principal"
          >
            <ArrowLeft className="w-5 h-5" />
          </button>

          <button
            type="button"
            onClick={() => onSelectTab('team')}
            className="min-h-[44px] px-1.5 rounded-lg flex items-center gap-2 active:scale-[0.97] active:opacity-80 cursor-pointer min-w-0"
            aria-label="Ir para o painel da equipe"
          >
            <svg width="24" height="13" viewBox="0 0 42 20" aria-hidden="true" className="shrink-0">
              <path d="M2 16 L14 4 L34 4 L29 9 L17 9 L13 13 L25 13 L21 16 Z" fill={team.primaryColor} />
              <path d="M35 4 L40 4 L34 16 L29 16 Z" fill="#FFFFFF" />
            </svg>
            <div className="text-left min-w-0">
              <div className="font-display font-medium text-lg tracking-wide leading-none text-white">
                F1 APEX
              </div>
              <div className="text-xs text-slate-400 truncate leading-tight">
                {state.tier} · {state.year}
              </div>
            </div>
          </button>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={onToggleSound}
            className="min-w-[44px] min-h-[44px] rounded-lg bg-white/[0.05] backdrop-blur-md flex items-center justify-center text-slate-200 active:scale-[0.97] cursor-pointer"
            aria-label={soundEnabled ? 'Silenciar som' : 'Ativar som'}
            title={soundEnabled ? 'Som ligado (toque para silenciar)' : 'Som silenciado (toque para ligar)'}
          >
            {soundEnabled ? <Volume2 className="w-5 h-5" /> : <VolumeX className="w-5 h-5 text-slate-400" />}
          </button>

          <button
            type="button"
            onClick={() => onSelectTab('career')}
            className="relative min-w-[44px] min-h-[44px] rounded-lg bg-white/[0.05] backdrop-blur-md p-1.5 flex items-center justify-center active:scale-[0.97] active:opacity-80 cursor-pointer"
            aria-label={`Carreira de ${state.player.name}`}
          >
            <HelmetSVG helmet={state.player.helmet} size={28} />
            {hasNotification && (
              <span
                className="absolute top-1 right-1 w-2 h-2 rounded-full"
                style={{ backgroundColor: team.primaryColor }}
              />
            )}
          </button>
        </div>
      </header>

      {/* DESKTOP MINIMAL LEFT ICON RAIL (>= 768px) */}
      <aside
        aria-label="Navegação lateral"
        className="hidden md:flex fixed inset-y-0 left-0 z-40 w-[68px] flex-col items-center justify-between py-5 bg-[#08090C]/90 backdrop-blur-xl border-r border-white/[0.08]"
      >
        {/* Top brand mark + back */}
        <div className="flex flex-col items-center gap-3">
          <button
            type="button"
            onClick={() => onSelectTab('team')}
            className="group relative w-11 h-11 rounded-lg flex items-center justify-center hover:bg-white/[0.06] active:scale-[0.95] transition-colors cursor-pointer"
            title="F1 APEX — Início"
            aria-label="Ir para o início"
          >
            <svg width="26" height="14" viewBox="0 0 42 20" aria-hidden="true">
              <path d="M2 16 L14 4 L34 4 L29 9 L17 9 L13 13 L25 13 L21 16 Z" fill={team.primaryColor} />
              <path d="M35 4 L40 4 L34 16 L29 16 Z" fill="#FFFFFF" />
            </svg>
            <span className="pointer-events-none absolute left-[calc(100%+12px)] px-2.5 py-1 rounded-md bg-[#121621]/95 border border-white/12 text-xs font-medium text-white whitespace-nowrap opacity-0 translate-x-[-4px] group-hover:opacity-100 group-hover:translate-x-0 transition-all shadow-xl">
              F1 APEX · {state.tier} {state.year}
            </span>
          </button>
        </div>

        {/* Center primary rail icons */}
        <nav aria-label="Navegação principal" className="flex flex-col items-center gap-1.5 w-full">
          {railItems.map((item) => {
            const active = activeGroup === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onSelectTab(item.id)}
                className={`group relative w-full h-11 flex items-center justify-center transition-colors cursor-pointer ${
                  active ? 'text-white' : 'text-slate-400 hover:text-white'
                }`}
                aria-label={item.label}
                aria-current={active ? 'page' : undefined}
              >
                {active && (
                  <span
                    className="absolute left-0 top-2.5 bottom-2.5 w-[2px] rounded-r-full"
                    style={{ backgroundColor: team.primaryColor }}
                  />
                )}
                <span
                  className={`relative w-10 h-10 rounded-lg flex items-center justify-center transition-colors ${
                    active ? 'bg-white/[0.09]' : 'group-hover:bg-white/[0.05]'
                  }`}
                >
                  {item.icon}
                  {item.dot && !active && (
                    <span
                      className="absolute top-2 right-2 w-1.5 h-1.5 rounded-full"
                      style={{ backgroundColor: team.primaryColor }}
                    />
                  )}
                </span>
                <span className="pointer-events-none absolute left-[calc(100%+8px)] px-2.5 py-1 rounded-md bg-[#121621]/95 border border-white/12 text-xs font-medium text-white whitespace-nowrap opacity-0 translate-x-[-4px] group-hover:opacity-100 group-hover:translate-x-0 transition-all shadow-xl">
                  {item.label}
                </span>
              </button>
            );
          })}
        </nav>

        {/* Bottom utilities */}
        <div className="flex flex-col items-center gap-1.5">
          <button
            type="button"
            onClick={onToggleSound}
            className="group relative w-10 h-10 rounded-lg flex items-center justify-center text-slate-400 hover:text-white hover:bg-white/[0.06] active:scale-[0.95] transition-colors cursor-pointer"
            aria-label={soundEnabled ? 'Silenciar som' : 'Ativar som'}
          >
            {soundEnabled ? <Volume2 className="w-[18px] h-[18px]" /> : <VolumeX className="w-[18px] h-[18px]" />}
            <span className="pointer-events-none absolute left-[calc(100%+12px)] px-2.5 py-1 rounded-md bg-[#121621]/95 border border-white/12 text-xs font-medium text-white whitespace-nowrap opacity-0 translate-x-[-4px] group-hover:opacity-100 group-hover:translate-x-0 transition-all shadow-xl">
              {soundEnabled ? 'Silenciar' : 'Ativar som'}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setShowMoreSheet(true)}
            className="group relative w-10 h-10 rounded-lg flex items-center justify-center text-slate-400 hover:text-white hover:bg-white/[0.06] active:scale-[0.95] transition-colors cursor-pointer"
            aria-label="Mais opções"
          >
            <Settings className="w-[18px] h-[18px]" />
            <span className="pointer-events-none absolute left-[calc(100%+12px)] px-2.5 py-1 rounded-md bg-[#121621]/95 border border-white/12 text-xs font-medium text-white whitespace-nowrap opacity-0 translate-x-[-4px] group-hover:opacity-100 group-hover:translate-x-0 transition-all shadow-xl">
              Opções &amp; Menu
            </span>
          </button>

          <button
            type="button"
            onClick={onBackToTitle}
            className="group relative w-10 h-10 rounded-lg flex items-center justify-center text-slate-500 hover:text-white hover:bg-white/[0.06] active:scale-[0.95] transition-colors cursor-pointer"
            aria-label="Voltar ao menu principal"
          >
            <ArrowLeft className="w-[17px] h-[17px]" />
            <span className="pointer-events-none absolute left-[calc(100%+12px)] px-2.5 py-1 rounded-md bg-[#121621]/95 border border-white/12 text-xs font-medium text-white whitespace-nowrap opacity-0 translate-x-[-4px] group-hover:opacity-100 group-hover:translate-x-0 transition-all shadow-xl">
              Menu principal
            </span>
          </button>

          <button
            type="button"
            onClick={() => onSelectTab('career')}
            className="group relative mt-1 w-10 h-10 rounded-full bg-white/[0.05] hover:bg-white/[0.1] flex items-center justify-center active:scale-[0.95] transition-colors cursor-pointer"
            aria-label="Perfil do piloto"
          >
            <HelmetSVG helmet={state.player.helmet} size={26} />
            {hasNotification && (
              <span
                className="absolute top-0 right-0 w-2 h-2 rounded-full border border-[#08090C]"
                style={{ backgroundColor: team.primaryColor }}
              />
            )}
            <span className="pointer-events-none absolute left-[calc(100%+12px)] px-2.5 py-1 rounded-md bg-[#121621]/95 border border-white/12 text-xs font-medium text-white whitespace-nowrap opacity-0 translate-x-[-4px] group-hover:opacity-100 group-hover:translate-x-0 transition-all shadow-xl">
              {state.player.name} #{state.player.number}
            </span>
          </button>
        </div>
      </aside>

      {/* MOBILE FIXED BOTTOM NAVIGATION (< 768px): 6 compact slots */}
      <nav
        aria-label="Navegação inferior"
        className="md:hidden fixed bottom-0 inset-x-0 z-40 bg-[#0D1017]/95 backdrop-blur-md border-t border-white/12 px-1 pt-1 pb-safe"
      >
        <div className="grid grid-cols-6 gap-0.5">
          {mobileBottomItems.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={item.onClick}
              className={`relative min-h-[48px] px-0.5 py-1.5 rounded-lg flex flex-col items-center justify-center gap-0.5 active:scale-[0.97] active:opacity-80 transition-all cursor-pointer ${
                item.active ? 'bg-white/[0.08] text-white' : 'text-slate-400'
              }`}
              aria-current={item.active ? 'page' : undefined}
            >
              {item.active && (
                <span
                  className="absolute top-0 left-2 right-2 h-0.5 rounded-full"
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

      {/* "MAIS" SHEET / MODAL (desktop & mobile) */}
      {showMoreSheet && (
        <div
          className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-end md:items-center justify-center md:p-4"
          onClick={() => setShowMoreSheet(false)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="more-menu-title"
            className="w-full md:max-w-md rounded-t-xl md:rounded-xl bg-[#121621] border-t md:border border-white/15 px-4 pt-3 pb-safe md:pb-4 max-h-[82vh] overflow-y-auto"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="md:hidden w-10 h-1 bg-white/20 rounded-full mx-auto mb-3" />
            <div className="flex items-center justify-between mb-3">
              <div>
                <h2 id="more-menu-title" className="font-display text-2xl font-bold text-white">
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
                  key={item.id}
                  type="button"
                  onClick={item.action}
                  className="w-full min-h-[56px] py-3 px-2 flex items-center justify-between gap-3 text-left active:bg-white/[0.06] hover:bg-white/[0.04] transition-all cursor-pointer rounded-lg"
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
