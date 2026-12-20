import React from 'react';
import { ChevronRight, X } from 'lucide-react';
import { formatGapToLeader, type RaceCarState } from '../../engine/raceEngine';
import type { FlagState } from '../../types/game';
import {
  BROADCAST_COMPOUND_META,
  FLAG_UI_META,
  buildDriverStints,
  formatBroadcastInterval,
  formatShortLapTime,
  formatSignedDeltaSec,
  type PitLogEntry,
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
  onClearSelection?: () => void;
  stintStartLap: Record<string, number>;
  fastestLapCarId: string;
  hasDrs: boolean;
  hasPitStop: boolean;
  pitLog?: PitLogEntry[];
  flag?: FlagState;
  accentColor?: string;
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
  onClearSelection,
  stintStartLap,
  fastestLapCarId,
  hasDrs,
  hasPitStop,
  pitLog = [],
  flag = 'VERDE',
  accentColor = '#E10600',
  compactLimit,
  onExpandAll,
}) => {
  const playerCar = React.useMemo(() => cars.find((c) => c.isPlayer), [cars]);
  const selectedCar = React.useMemo(
    () => (selectedDriverId ? cars.find((c) => c.driverId === selectedDriverId) : undefined),
    [cars, selectedDriverId]
  );
  const showRivalCard = Boolean(selectedCar && !selectedCar.isPlayer && !compactLimit);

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
  const flagMeta = FLAG_UI_META[flag];

  return (
    <div className="bg-[#0D1017] border border-white/[0.1] rounded-xl overflow-hidden flex flex-col h-full">
      {/* F1 TV Broadcast Tower Header */}
      <div className="px-3.5 py-2.5 border-b border-white/[0.08] flex items-center justify-between gap-2 bg-[#121621]">
        <div className="flex items-center gap-2.5 min-w-0">
          <span
            className="w-1 h-5 rounded-sm shrink-0"
            style={{ backgroundColor: flag !== 'VERDE' ? flagMeta.accent : accentColor }}
            aria-hidden="true"
          />
          <span className="font-display text-lg font-extrabold tracking-wide text-white leading-none uppercase whitespace-nowrap">
            Classificação
          </span>
          <span className="text-xs text-slate-400 font-mono-num whitespace-nowrap">
            V{lap}/{totalLaps}
          </span>
          {flag !== 'VERDE' && (
            <span
              className="text-[11px] font-display font-bold tracking-wider uppercase whitespace-nowrap px-1.5 py-0.5 rounded"
              style={{
                backgroundColor: flagMeta.bg,
                color: flagMeta.text,
                border: `1px solid ${flagMeta.border}`,
              }}
            >
              {flagMeta.shortLabel}
            </span>
          )}
        </div>
        {compactLimit && onExpandAll && cars.length > compactLimit && (
          <button
            type="button"
            onClick={onExpandAll}
            className="text-xs font-semibold text-white hover:text-slate-200 whitespace-nowrap shrink-0 cursor-pointer min-h-[38px] px-2.5 rounded-lg bg-white/[0.06] hover:bg-white/[0.12] flex items-center gap-1"
          >
            Ver {cars.length}
            <ChevronRight className="w-3.5 h-3.5" />
          </button>
        )}
      </div>

      {/* Mode segmented control (thumb-friendly touch targets) */}
      <div className="px-2.5 py-2 border-b border-white/[0.07] bg-[#0B0E14]">
        <div className={`grid ${hasPitStop ? 'grid-cols-5' : 'grid-cols-4'} gap-1 p-0.5 rounded-lg bg-white/[0.04]`}>
          {TOWER_TABS.map((tab) => {
            if (tab.id === 'BOX' && !hasPitStop) return null;
            const active = mode === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => onModeChange(tab.id)}
                className={`min-h-[40px] rounded-md text-xs font-bold tracking-wide transition-colors whitespace-nowrap cursor-pointer ${
                  active ? 'bg-white text-[#08090C]' : 'text-slate-400 hover:text-white'
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Inline Selected Rival Comparison Card */}
      {showRivalCard && selectedCar && (() => {
        const comp = BROADCAST_COMPOUND_META[selectedCar.compound];
        const age = stintAgeOf(selectedCar.driverId);
        const deltaVsPlayer =
          playerCar && !playerCar.dnf && !selectedCar.dnf
            ? selectedCar.totalTimeSec - playerCar.totalTimeSec
            : null;
        const stints = buildDriverStints(selectedCar.driverId, lap, selectedCar.compound, pitLog);

        return (
          <div className="px-3 py-2.5 bg-[#141926] border-b border-white/[0.1] space-y-2">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <span
                  className="w-1 h-5 rounded-sm shrink-0"
                  style={{ backgroundColor: selectedCar.teamColor }}
                />
                <span className="font-mono-num text-xs font-bold text-slate-400">
                  P{selectedCar.position}
                </span>
                <span className="font-display text-base font-extrabold text-white tracking-wide whitespace-nowrap">
                  {selectedCar.abbr}
                </span>
                <span className="text-xs text-slate-300 truncate">{selectedCar.surname}</span>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                {deltaVsPlayer !== null && (
                  <span
                    className={`font-mono-num text-xs font-bold whitespace-nowrap ${
                      deltaVsPlayer < 0 ? 'text-amber-300' : 'text-emerald-400'
                    }`}
                  >
                    {deltaVsPlayer < 0 ? 'Frente ' : 'Atrás '}
                    {formatSignedDeltaSec(deltaVsPlayer)}
                  </span>
                )}
                <button
                  type="button"
                  onClick={() => (onClearSelection ? onClearSelection() : onSelectDriver(selectedCar.driverId))}
                  className="w-7 h-7 rounded-md bg-white/[0.06] hover:bg-white/[0.14] flex items-center justify-center text-slate-300 cursor-pointer"
                  aria-label="Fechar comparação"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>

            <div className="grid grid-cols-3 gap-2 text-[11px] font-mono-num">
              <div>
                <div className="text-slate-500 font-sans">Última</div>
                <div className="text-white font-semibold">{formatShortLapTime(selectedCar.lastLapSec)}</div>
              </div>
              <div>
                <div className="text-slate-500 font-sans">Melhor</div>
                <div
                  className={`font-semibold ${
                    selectedCar.driverId === fastestLapCarId ? 'text-purple-300' : 'text-slate-200'
                  }`}
                >
                  {formatShortLapTime(selectedCar.bestLapSec)}
                </div>
              </div>
              <div>
                <div className="text-slate-500 font-sans">Pneu atual</div>
                <div className="flex items-center gap-1.5 text-white font-semibold">
                  <span
                    className="w-4 h-4 rounded-full inline-flex items-center justify-center text-[10px] font-bold shrink-0"
                    style={{ backgroundColor: comp.color, color: comp.textColor }}
                  >
                    {comp.short}
                  </span>
                  <span>
                    {age}v · {Math.round(selectedCar.tyreHealth)}%
                  </span>
                </div>
              </div>
            </div>

            {/* Stint sequence timeline */}
            {stints.length > 0 && hasPitStop && (
              <div className="flex items-center gap-1 pt-0.5 overflow-x-auto">
                <span className="text-[11px] text-slate-500 mr-1 shrink-0">Stints:</span>
                {stints.map((seg, i) => {
                  const sMeta = BROADCAST_COMPOUND_META[seg.compound];
                  return (
                    <React.Fragment key={`${seg.compound}-${seg.fromLap}-${i}`}>
                      {i > 0 && <span className="text-slate-600 text-[11px]">→</span>}
                      <span className="inline-flex items-center gap-1 text-[11px] font-mono-num text-slate-200 shrink-0">
                        <span
                          className="w-3.5 h-3.5 rounded-full inline-flex items-center justify-center text-[9px] font-bold"
                          style={{ backgroundColor: sMeta.color, color: sMeta.textColor }}
                        >
                          {sMeta.short}
                        </span>
                        {seg.laps}v
                      </span>
                    </React.Fragment>
                  );
                })}
                <span className="ml-auto text-[11px] font-mono-num text-slate-400 shrink-0">
                  {selectedCar.pitStops} {selectedCar.pitStops === 1 ? 'box' : 'boxes'}
                </span>
              </div>
            )}
          </div>
        );
      })()}

      {/* Column hint row */}
      <div className="px-3.5 py-1.5 flex items-center justify-between text-[11px] font-medium text-slate-500 border-b border-white/[0.06] bg-[#0A0D13]">
        <span>Pos · Piloto · Δ</span>
        <span>
          {mode === 'GAP'
            ? 'Gap líder · Pneu/idade'
            : mode === 'INT'
              ? 'Intervalo · Pneu/idade'
              : mode === 'VOLTAS'
                ? 'Última / Melhor'
                : mode === 'PNEUS'
                  ? 'Idade · Saúde'
                  : 'Boxes · Estratégia'}
        </span>
      </div>

      {/* Driver Rows */}
      <div className="overflow-y-auto flex-1">
        {visibleCars.map((c, visibleIdx) => {
          const globalIdx = cars.findIndex((item) => item.driverId === c.driverId);
          const carAhead = globalIdx > 0 ? cars[globalIdx - 1] : undefined;
          const comp = BROADCAST_COMPOUND_META[c.compound];
          const isFastest = c.driverId === fastestLapCarId && !c.dnf && c.bestLapSec < 900;
          const isSelected = selectedDriverId === c.driverId;
          const age = stintAgeOf(c.driverId);
          const showPointsCutoff =
            !compactLimit && cars.length > 10 && c.position === 11 && visibleIdx > 0 && !c.dnf;

          const tyreBarColor =
            c.tyreHealth > 55 ? '#10B981' : c.tyreHealth > 30 ? '#FACC15' : '#EF4444';

          return (
            <React.Fragment key={c.driverId}>
              {showPointsCutoff && (
                <div className="px-3.5 py-1 bg-[#080A0F] border-y border-white/[0.1] flex items-center justify-between text-[10px] font-semibold uppercase tracking-widest text-slate-500">
                  <span>▲ Zona de Pontos (Top 10)</span>
                  <span>P11+</span>
                </div>
              )}
              <button
                type="button"
                onClick={() => onSelectDriver(c.driverId)}
                className={`w-full text-left flex items-center justify-between gap-2 px-3 py-2 min-h-[48px] lg:min-h-[44px] border-b border-white/[0.05] transition-colors cursor-pointer relative ${
                  c.isPlayer
                    ? 'bg-white/[0.1] hover:bg-white/[0.13]'
                    : isSelected
                      ? 'bg-[#171D2B] hover:bg-[#1B2233]'
                      : isFastest
                        ? 'bg-purple-500/[0.07] hover:bg-purple-500/[0.11]'
                        : 'hover:bg-white/[0.04]'
                } ${c.dnf ? 'opacity-45' : ''}`}
              >
                {/* Fastest lap left accent stripe */}
                {isFastest && (
                  <span
                    className="absolute left-0 inset-y-0 w-[3px] bg-purple-400"
                    aria-hidden="true"
                  />
                )}

                {/* Left cluster: Pos, Team color bar, Abbr, Tags, Surname + delta */}
                <div className="flex items-center gap-2 min-w-0">
                  <span
                    className={`font-mono-num text-sm font-extrabold w-6 text-center shrink-0 ${
                      c.position === 1 && !c.dnf
                        ? 'text-amber-300'
                        : c.position <= 3 && !c.dnf
                          ? 'text-white'
                          : c.isPlayer
                            ? 'text-white'
                            : 'text-slate-300'
                    }`}
                  >
                    {c.position}
                  </span>
                  <span
                    className="w-1 h-7 rounded-sm shrink-0"
                    style={{ backgroundColor: c.teamColor }}
                    aria-hidden="true"
                  />
                  <div className="flex flex-col min-w-0">
                    <div className="flex items-center gap-1.5 min-w-0">
                      <span
                        className={`font-display text-base font-extrabold tracking-wide leading-none whitespace-nowrap ${
                          c.isPlayer ? 'text-white' : 'text-slate-100'
                        }`}
                      >
                        {c.abbr}
                      </span>
                      {c.isPlayer && (
                        <span className="text-[10px] font-bold text-white/80 leading-none tracking-wide">
                          VOCÊ
                        </span>
                      )}
                      {isFastest && (
                        <span
                          className="text-[10px] font-extrabold text-purple-300 leading-none"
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
                        <span className="text-[10px] font-extrabold text-amber-300 leading-none">
                          BOX
                        </span>
                      )}
                      {(c.penaltySec ?? 0) > 0 && !c.dnf && (
                        <span className="text-[10px] font-mono-num font-bold text-red-400 leading-none">
                          +{c.penaltySec}s
                        </span>
                      )}
                    </div>
                    <div className="flex items-center gap-1.5 mt-0.5 text-[11px] font-mono-num leading-none text-slate-400">
                      <span className="truncate max-w-[82px] font-sans">{c.surname}</span>
                      {!c.dnf && c.posDelta > 0 && (
                        <span className="text-emerald-400 font-semibold">▲{c.posDelta}</span>
                      )}
                      {!c.dnf && c.posDelta < 0 && (
                        <span className="text-red-400 font-semibold">▼{Math.abs(c.posDelta)}</span>
                      )}
                    </div>
                  </div>
                </div>

                {/* Right cluster: Dynamic broadcast telemetry */}
                <div className="flex items-center gap-2 shrink-0">
                  {c.dnf ? (
                    <span className="text-xs font-mono-num font-bold text-red-400 whitespace-nowrap">
                      OUT · V{c.dnfLap ?? lap}
                    </span>
                  ) : mode === 'GAP' ? (
                    <>
                      <span
                        className={`font-mono-num text-sm font-semibold text-right whitespace-nowrap w-[64px] ${
                          c.position === 1 ? 'text-amber-300 text-xs font-bold' : 'text-slate-100'
                        }`}
                      >
                        {formatGapToLeader(c)}
                      </span>
                      <div className="flex items-center gap-1 w-[46px] justify-end">
                        <span className="font-mono-num text-[11px] text-slate-400">{age}v</span>
                        <span
                          className="w-5 h-5 rounded-full flex items-center justify-center text-[11px] font-extrabold shrink-0"
                          style={{ backgroundColor: comp.color, color: comp.textColor }}
                        >
                          {comp.short}
                        </span>
                      </div>
                    </>
                  ) : mode === 'INT' ? (
                    <>
                      <span
                        className={`font-mono-num text-sm font-semibold text-right whitespace-nowrap w-[64px] ${
                          c.position === 1 ? 'text-amber-300 text-xs font-bold' : 'text-slate-100'
                        }`}
                      >
                        {formatBroadcastInterval(c, carAhead)}
                      </span>
                      <div className="flex items-center gap-1 w-[46px] justify-end">
                        <span className="font-mono-num text-[11px] text-slate-400">{age}v</span>
                        <span
                          className="w-5 h-5 rounded-full flex items-center justify-center text-[11px] font-extrabold shrink-0"
                          style={{ backgroundColor: comp.color, color: comp.textColor }}
                        >
                          {comp.short}
                        </span>
                      </div>
                    </>
                  ) : mode === 'VOLTAS' ? (
                    <div className="text-right font-mono-num leading-tight">
                      <div className="text-xs font-bold text-white whitespace-nowrap">
                        {formatShortLapTime(c.lastLapSec)}
                      </div>
                      <div
                        className={`text-[11px] whitespace-nowrap ${
                          isFastest ? 'text-purple-300 font-bold' : 'text-slate-400'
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
                        <div className="w-14 h-1.5 rounded-full bg-white/10 overflow-hidden mt-1 ml-auto">
                          <div
                            className="h-full rounded-full"
                            style={{
                              width: `${Math.max(4, Math.min(100, c.tyreHealth))}%`,
                              backgroundColor: tyreBarColor,
                            }}
                          />
                        </div>
                      </div>
                      <span
                        className="w-5 h-5 rounded-full flex items-center justify-center text-[11px] font-extrabold shrink-0"
                        style={{ backgroundColor: comp.color, color: comp.textColor }}
                      >
                        {comp.short}
                      </span>
                    </div>
                  ) : (
                    <div className="flex items-center gap-2">
                      <div className="text-right leading-tight">
                        <div className="text-xs font-mono-num font-bold text-white whitespace-nowrap">
                          {c.pitStops} {c.pitStops === 1 ? 'parada' : 'paradas'}
                        </div>
                        <div className="text-[11px] text-slate-400 truncate max-w-[92px] whitespace-nowrap">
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
                      <span
                        className="w-5 h-5 rounded-full flex items-center justify-center text-[11px] font-extrabold shrink-0"
                        style={{ backgroundColor: comp.color, color: comp.textColor }}
                      >
                        {comp.short}
                      </span>
                    </div>
                  )}
                </div>
              </button>
            </React.Fragment>
          );
        })}
      </div>
    </div>
  );
};
