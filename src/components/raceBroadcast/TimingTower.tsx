import React from 'react';
import { formatGapToLeader, type RaceCarState } from '../../engine/raceEngine';
import {
  BROADCAST_COMPOUND_META,
  formatBroadcastInterval,
  formatShortLapTime,
  type TowerMode,
} from './BroadcastTypes';

interface TimingTowerProps {
  cars: RaceCarState[];
  lap: number;
  totalLaps: number;
  mode: TowerMode;
  onModeChange: (mode: TowerMode) => void;
  selectedDriverId: string | null;
  onSelectDriver: (driverId: string) => void;
  stintStartLap: Record<string, number>;
  fastestLapCarId: string;
  hasDrs: boolean;
  hasPitStop: boolean;
  compactLimit?: number;
  onExpandAll?: () => void;
}

const TOWER_TABS: { id: TowerMode; label: string }[] = [
  { id: 'GAP', label: 'Gap' },
  { id: 'INT', label: 'Int' },
  { id: 'VOLTAS', label: 'Voltas' },
  { id: 'PNEUS', label: 'Pneus' },
  { id: 'BOX', label: 'Box' },
];

export const TimingTower: React.FC<TimingTowerProps> = ({
  cars,
  lap,
  totalLaps,
  mode,
  onModeChange,
  selectedDriverId,
  onSelectDriver,
  stintStartLap,
  fastestLapCarId,
  hasDrs,
  hasPitStop,
  compactLimit,
  onExpandAll,
}) => {
  const visibleCars = React.useMemo(() => {
    if (!compactLimit || cars.length <= compactLimit) return cars;
    const pIdx = cars.findIndex((c) => c.isPlayer);
    const selIdx = selectedDriverId ? cars.findIndex((c) => c.driverId === selectedDriverId) : -1;
    const picked = new Set<number>();
    // Always include P1, P2, P3
    for (let i = 0; i < Math.min(3, cars.length); i++) picked.add(i);
    // Include player & immediate neighbors
    if (pIdx >= 0) {
      if (pIdx - 1 >= 0) picked.add(pIdx - 1);
      picked.add(pIdx);
      if (pIdx + 1 < cars.length) picked.add(pIdx + 1);
    }
    if (selIdx >= 0) picked.add(selIdx);
    // Fill up to compactLimit from the front
    for (let i = 0; i < cars.length && picked.size < compactLimit; i++) picked.add(i);
    return Array.from(picked)
      .sort((a, b) => a - b)
      .map((i) => cars[i]);
  }, [cars, compactLimit, selectedDriverId]);

  const stintAgeOf = (driverId: string) => Math.max(0, lap - (stintStartLap[driverId] ?? 0));

  return (
    <div className="bg-[#0D1017] border border-white/[0.09] rounded-xl overflow-hidden flex flex-col h-full">
      {/* Header strip */}
      <div className="px-3.5 py-2.5 border-b border-white/[0.08] flex items-center justify-between gap-2 bg-[#121621]">
        <div className="flex items-center gap-2 min-w-0">
          <span className="font-display text-lg font-bold tracking-tight text-white leading-none whitespace-nowrap">
            Torre de Tempos
          </span>
          <span className="text-xs text-slate-400 font-mono-num whitespace-nowrap">
            V{lap}/{totalLaps}
          </span>
        </div>
        {compactLimit && onExpandAll && cars.length > compactLimit && (
          <button
            type="button"
            onClick={onExpandAll}
            className="text-xs font-semibold text-slate-300 hover:text-white whitespace-nowrap shrink-0 cursor-pointer min-h-[32px] px-2"
          >
            Ver todos ({cars.length})
          </button>
        )}
      </div>

      {/* Mode segmented control */}
      <div className="px-2.5 py-2 border-b border-white/[0.06] bg-[#0B0E14]">
        <div className={`grid ${hasPitStop ? 'grid-cols-5' : 'grid-cols-4'} gap-1 p-0.5 rounded-lg bg-white/[0.04]`}>
          {TOWER_TABS.map((tab) => {
            if (tab.id === 'BOX' && !hasPitStop) return null;
            const active = mode === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => onModeChange(tab.id)}
                className={`min-h-[36px] rounded-md text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                  active ? 'bg-white text-[#08090C]' : 'text-slate-400 hover:text-white'
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Column hint row */}
      <div className="px-3.5 py-1.5 flex items-center justify-between text-[11px] font-medium text-slate-500 border-b border-white/[0.05]">
        <span>Pos · Piloto</span>
        <span>
          {mode === 'GAP'
            ? 'Diferença líder'
            : mode === 'INT'
              ? 'Intervalo frente'
              : mode === 'VOLTAS'
                ? 'Última / Melhor'
                : mode === 'PNEUS'
                  ? 'Composto · Idade'
                  : 'Paradas · Call'}
        </span>
      </div>

      {/* Rows */}
      <div className="divide-y divide-white/[0.05] overflow-y-auto flex-1">
        {visibleCars.map((c) => {
          const globalIdx = cars.findIndex((item) => item.driverId === c.driverId);
          const carAhead = globalIdx > 0 ? cars[globalIdx - 1] : undefined;
          const comp = BROADCAST_COMPOUND_META[c.compound];
          const isFastest = c.driverId === fastestLapCarId && !c.dnf && c.bestLapSec < 900;
          const isSelected = selectedDriverId === c.driverId;
          const age = stintAgeOf(c.driverId);

          return (
            <button
              key={c.driverId}
              type="button"
              onClick={() => onSelectDriver(c.driverId)}
              className={`w-full text-left flex items-center justify-between gap-2 px-3 py-2 min-h-[44px] transition-colors cursor-pointer ${
                c.isPlayer
                  ? 'bg-white/[0.09] hover:bg-white/[0.12]'
                  : isSelected
                    ? 'bg-white/[0.05] hover:bg-white/[0.08]'
                    : 'hover:bg-white/[0.04]'
              } ${c.dnf ? 'opacity-45' : ''}`}
            >
              {/* Left cluster: Pos, Team color bar, Abbr, Delta, compact inline tags */}
              <div className="flex items-center gap-2 min-w-0">
                <span
                  className={`font-mono-num text-sm font-bold w-6 text-center shrink-0 ${
                    c.position === 1 && !c.dnf
                      ? 'text-white'
                      : c.isPlayer
                        ? 'text-white'
                        : 'text-slate-300'
                  }`}
                >
                  {c.position}
                </span>
                <span
                  className="w-1 h-6 rounded-sm shrink-0"
                  style={{ backgroundColor: c.teamColor }}
                  aria-hidden="true"
                />
                <div className="flex flex-col min-w-0">
                  <div className="flex items-center gap-1.5 min-w-0">
                    <span
                      className={`font-display text-base font-bold tracking-wide leading-none whitespace-nowrap ${
                        c.isPlayer ? 'text-white' : 'text-slate-100'
                      }`}
                    >
                      {c.abbr}
                    </span>
                    {c.isPlayer && (
                      <span className="text-[10px] font-bold text-slate-300 leading-none">
                        VOCÊ
                      </span>
                    )}
                    {isFastest && (
                      <span
                        className="text-[10px] font-bold text-purple-300 leading-none"
                        title="Volta mais rápida da prova"
                      >
                        VR
                      </span>
                    )}
                    {hasDrs && c.drsActive && !c.dnf && (
                      <span className="text-[10px] font-bold text-emerald-400 leading-none">
                        DRS
                      </span>
                    )}
                    {hasPitStop && c.inPit && !c.dnf && (
                      <span className="text-[10px] font-bold text-amber-300 leading-none">
                        BOX
                      </span>
                    )}
                    {(c.penaltySec ?? 0) > 0 && !c.dnf && (
                      <span className="text-[10px] font-mono-num font-bold text-red-400 leading-none">
                        +{c.penaltySec}s
                      </span>
                    )}
                  </div>
                  <div className="flex items-center gap-1.5 mt-0.5 text-[11px] font-mono-num leading-none text-slate-500">
                    <span className="truncate max-w-[82px] font-sans">{c.surname}</span>
                    {!c.dnf && c.posDelta > 0 && (
                      <span className="text-emerald-400">▲{c.posDelta}</span>
                    )}
                    {!c.dnf && c.posDelta < 0 && (
                      <span className="text-red-400">▼{Math.abs(c.posDelta)}</span>
                    )}
                  </div>
                </div>
              </div>

              {/* Right cluster: Dynamic data view */}
              <div className="flex items-center gap-2 shrink-0">
                {c.dnf ? (
                  <span className="text-[11px] font-mono-num font-bold text-red-400 whitespace-nowrap">
                    OUT · V{c.dnfLap ?? lap}
                  </span>
                ) : mode === 'GAP' ? (
                  <>
                    <span className="font-mono-num text-sm font-medium text-slate-100 w-[68px] text-right whitespace-nowrap">
                      {formatGapToLeader(c)}
                    </span>
                    <span
                      className="w-5 h-5 rounded-full flex items-center justify-center text-[11px] font-bold shrink-0"
                      style={{ backgroundColor: comp.color, color: comp.textColor }}
                      title={`${comp.label} · ${age}v (${Math.round(c.tyreHealth)}%)`}
                    >
                      {comp.short}
                    </span>
                  </>
                ) : mode === 'INT' ? (
                  <>
                    <span className="font-mono-num text-sm font-medium text-slate-100 w-[68px] text-right whitespace-nowrap">
                      {formatBroadcastInterval(c, carAhead)}
                    </span>
                    <span
                      className="w-5 h-5 rounded-full flex items-center justify-center text-[11px] font-bold shrink-0"
                      style={{ backgroundColor: comp.color, color: comp.textColor }}
                      title={`${comp.label} · ${age}v`}
                    >
                      {comp.short}
                    </span>
                  </>
                ) : mode === 'VOLTAS' ? (
                  <div className="text-right font-mono-num leading-tight">
                    <div className="text-xs font-semibold text-white whitespace-nowrap">
                      {formatShortLapTime(c.lastLapSec)}
                    </div>
                    <div
                      className={`text-[11px] whitespace-nowrap ${
                        isFastest ? 'text-purple-300 font-semibold' : 'text-slate-400'
                      }`}
                    >
                      {formatShortLapTime(c.bestLapSec)}
                    </div>
                  </div>
                ) : mode === 'PNEUS' ? (
                  <div className="flex items-center gap-2">
                    <div className="text-right leading-tight">
                      <div className="text-xs font-mono-num font-bold text-white whitespace-nowrap">
                        {age}v · {Math.round(c.tyreHealth)}%
                      </div>
                      <div className="w-12 h-1.5 rounded-full bg-white/10 overflow-hidden mt-1 ml-auto">
                        <div
                          className="h-full rounded-full"
                          style={{
                            width: `${Math.max(4, Math.min(100, c.tyreHealth))}%`,
                            backgroundColor:
                              c.tyreHealth > 55 ? '#10B981' : c.tyreHealth > 30 ? '#FACC15' : '#EF4444',
                          }}
                        />
                      </div>
                    </div>
                    <span
                      className="w-5 h-5 rounded-full flex items-center justify-center text-[11px] font-bold shrink-0"
                      style={{ backgroundColor: comp.color, color: comp.textColor }}
                      title={comp.label}
                    >
                      {comp.short}
                    </span>
                  </div>
                ) : (
                  <div className="text-right leading-tight">
                    <div className="text-xs font-mono-num font-bold text-white whitespace-nowrap">
                      {c.pitStops} {c.pitStops === 1 ? 'parada' : 'paradas'}
                    </div>
                    <div className="text-[11px] text-slate-400 truncate max-w-[96px] whitespace-nowrap">
                      {c.inPit
                        ? 'Nos boxes'
                        : c.lastStrategyCall
                          ? c.lastStrategyCall
                          : c.strategyStyle === 'agressiva'
                            ? 'Agressiva'
                            : c.strategyStyle === 'conservadora'
                              ? 'Conservadora'
                              : 'Equilibrada'}
                    </div>
                  </div>
                )}
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );
};
