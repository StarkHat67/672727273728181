import React from 'react';
import {
  BatteryCharging,
  Flame,
  Fuel,
  MessageSquare,
  Radio,
  Shield,
  SlidersHorizontal,
  Wrench,
} from 'lucide-react';
import {
  STRATEGY_PLAN_META,
  type RadioCommandId,
  type StrategyPlanCode,
} from '../../engine/teamRadio';
import type { ErsMode, PaceMode } from '../../types/game';

interface TeamRadioPanelProps {
  engineerName: string;
  teamColor: string;
  paceMode: PaceMode;
  ersMode: ErsMode;
  fuelSave: boolean;
  fuelPct: number;
  strategyPlan: StrategyPlanCode;
  hasPitStop: boolean;
  hasErs: boolean;
  disabled: boolean;
  queuedPitCompound?: string | null;
  onCommand: (command: RadioCommandId) => void;
}

export const TeamRadioPanel: React.FC<TeamRadioPanelProps> = ({
  engineerName,
  teamColor,
  paceMode,
  ersMode,
  fuelSave,
  fuelPct,
  strategyPlan,
  hasPitStop,
  hasErs,
  disabled,
  queuedPitCompound,
  onCommand,
}) => {
  const planMeta = STRATEGY_PLAN_META[strategyPlan];
  const lowFuel = fuelPct <= 22;

  return (
    <div className="bg-[#0D1017] border border-white/[0.1] rounded-xl overflow-hidden">
      {/* Header row with fuel & plan telemetry */}
      <div className="px-3.5 py-2 border-b border-white/[0.08] bg-[#121621] flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <span
            className="w-1 h-4 rounded-sm shrink-0"
            style={{ backgroundColor: teamColor }}
            aria-hidden="true"
          />
          <Radio className="w-3.5 h-3.5 shrink-0" style={{ color: teamColor }} />
          <span className="font-display text-base font-extrabold text-white uppercase tracking-wide whitespace-nowrap">
            Rádio de Equipe
          </span>
          <span className="text-slate-600 hidden sm:inline" aria-hidden="true">·</span>
          <span className="text-xs text-slate-400 truncate hidden sm:inline">
            {engineerName}
          </span>
        </div>

        <div className="flex items-center gap-2.5 text-xs font-mono-num">
          <span
            className={`whitespace-nowrap ${
              lowFuel ? 'text-red-400 font-bold' : fuelSave ? 'text-emerald-400 font-semibold' : 'text-slate-300'
            }`}
          >
            Comb {Math.round(fuelPct)}%{fuelSave ? ' · L&C' : ''}
          </span>
          <span className="text-slate-600" aria-hidden="true">·</span>
          <span className="text-slate-200 font-semibold whitespace-nowrap font-sans">
            {planMeta.label}
          </span>
        </div>
      </div>

      {/* Driver command buttons (>= 44px mobile touch targets, single-line labels) */}
      <div className="p-2.5 grid grid-cols-2 sm:grid-cols-3 lg:flex lg:flex-wrap gap-1.5">
        <button
          type="button"
          disabled={disabled}
          onClick={() => onCommand('PUSH')}
          className={`min-h-[44px] px-3 rounded-lg text-xs font-bold flex items-center justify-center gap-1.5 active:scale-[0.97] disabled:opacity-40 cursor-pointer whitespace-nowrap transition-colors ${
            paceMode === 'ATACAR' && !fuelSave
              ? 'bg-red-600 text-white'
              : 'bg-white/[0.06] hover:bg-white/[0.11] text-slate-200'
          }`}
        >
          <Flame className="w-3.5 h-3.5 shrink-0" />
          Atacar
        </button>

        <button
          type="button"
          disabled={disabled}
          onClick={() => onCommand('SAVE_TYRES')}
          className={`min-h-[44px] px-3 rounded-lg text-xs font-bold flex items-center justify-center gap-1.5 active:scale-[0.97] disabled:opacity-40 cursor-pointer whitespace-nowrap transition-colors ${
            paceMode === 'POUPAR'
              ? 'bg-emerald-600 text-white'
              : 'bg-white/[0.06] hover:bg-white/[0.11] text-slate-200'
          }`}
        >
          <Shield className="w-3.5 h-3.5 shrink-0" />
          Poupar pneus
        </button>

        <button
          type="button"
          disabled={disabled}
          onClick={() => onCommand('SAVE_FUEL')}
          className={`min-h-[44px] px-3 rounded-lg text-xs font-bold flex items-center justify-center gap-1.5 active:scale-[0.97] disabled:opacity-40 cursor-pointer whitespace-nowrap transition-colors ${
            fuelSave
              ? 'bg-emerald-600 text-white'
              : lowFuel
                ? 'bg-amber-500/20 border border-amber-400/50 text-amber-200'
                : 'bg-white/[0.06] hover:bg-white/[0.11] text-slate-200'
          }`}
        >
          <Fuel className="w-3.5 h-3.5 shrink-0" />
          {fuelSave ? 'Comb: ON' : 'Poupar comb.'}
        </button>

        <button
          type="button"
          disabled={disabled}
          onClick={() => onCommand('CYCLE_PLAN')}
          className="min-h-[44px] px-3 rounded-lg text-xs font-bold flex items-center justify-center gap-1.5 bg-white/[0.06] hover:bg-white/[0.11] text-slate-200 active:scale-[0.97] disabled:opacity-40 cursor-pointer whitespace-nowrap transition-colors"
          title={planMeta.description}
        >
          <SlidersHorizontal className="w-3.5 h-3.5 shrink-0" />
          {planMeta.shortLabel}
        </button>

        {hasPitStop && (
          <button
            type="button"
            disabled={disabled}
            onClick={() => onCommand('BOX_NOW')}
            className={`min-h-[44px] px-3 rounded-lg text-xs font-bold flex items-center justify-center gap-1.5 active:scale-[0.97] disabled:opacity-40 cursor-pointer whitespace-nowrap transition-colors ${
              queuedPitCompound
                ? 'bg-amber-500/20 border border-amber-400/45 text-amber-200'
                : 'bg-white/[0.09] hover:bg-white/[0.14] border border-white/15 text-white'
            }`}
          >
            <Wrench className="w-3.5 h-3.5 shrink-0" />
            {queuedPitCompound ? `Box: ${queuedPitCompound}` : 'Chamar Box'}
          </button>
        )}

        {hasErs && (
          <button
            type="button"
            disabled={disabled}
            onClick={() => onCommand(ersMode === 'COLHER' ? 'ERS_ATTACK' : 'ERS_SAVE')}
            className={`min-h-[44px] px-3 rounded-lg text-xs font-bold flex items-center justify-center gap-1.5 active:scale-[0.97] disabled:opacity-40 cursor-pointer whitespace-nowrap transition-colors ${
              ersMode === 'COLHER'
                ? 'bg-emerald-600/25 border border-emerald-500/40 text-emerald-200'
                : ersMode === 'ATACAR'
                  ? 'bg-white/15 border border-white/30 text-white'
                  : 'bg-white/[0.06] hover:bg-white/[0.11] text-slate-200'
            }`}
          >
            <BatteryCharging className="w-3.5 h-3.5 shrink-0" />
            {ersMode === 'COLHER' ? 'ERS: Atacar' : 'ERS: Colher'}
          </button>
        )}

        <button
          type="button"
          disabled={disabled}
          onClick={() => onCommand('STATUS')}
          className="min-h-[44px] px-3 rounded-lg text-xs font-bold flex items-center justify-center gap-1.5 bg-white/[0.05] hover:bg-white/[0.1] text-slate-300 active:scale-[0.97] disabled:opacity-40 cursor-pointer whitespace-nowrap transition-colors"
        >
          <MessageSquare className="w-3.5 h-3.5 shrink-0" />
          Status
        </button>
      </div>
    </div>
  );
};
