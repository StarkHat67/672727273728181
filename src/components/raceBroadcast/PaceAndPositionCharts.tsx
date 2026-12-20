import React, { useMemo, useState } from 'react';
import type { RaceCarState } from '../../engine/raceEngine';
import {
  BROADCAST_COMPOUND_META,
  buildDriverStints,
  formatShortLapTime,
  type LapTimesRecord,
  type PitLogEntry,
} from './BroadcastTypes';

interface PaceAndPositionChartsProps {
  cars: RaceCarState[];
  lapHistory: { lap: number; positions: Record<string, number> }[];
  lapTimesHistory: LapTimesRecord[];
  pitLog: PitLogEntry[];
  selectedDriverId: string | null;
  totalLaps: number;
  hasPitStop?: boolean;
}

type ChartMode = 'PACE' | 'POSITIONS';
type SeriesPreset = 'FOCUS' | 'TOP3';

const FALLBACK_COLORS = ['#38BDF8', '#FACC15', '#A78BFA', '#34D399'];

export const PaceAndPositionCharts: React.FC<PaceAndPositionChartsProps> = ({
  cars,
  lapHistory,
  lapTimesHistory,
  pitLog,
  selectedDriverId,
  totalLaps,
  hasPitStop = true,
}) => {
  const [chartMode, setChartMode] = useState<ChartMode>('PACE');
  const [preset, setPreset] = useState<SeriesPreset>('FOCUS');
  const [hoverLap, setHoverLap] = useState<number | null>(null);

  const playerCar = cars.find((c) => c.isPlayer);
  const leaderCar = cars[0];
  const selectedCar = selectedDriverId ? cars.find((c) => c.driverId === selectedDriverId) : undefined;
  const compareCar = useMemo(() => {
    if (selectedCar && !selectedCar.isPlayer) return selectedCar;
    if (leaderCar && !leaderCar.isPlayer) return leaderCar;
    return cars.find((c) => !c.isPlayer && !c.dnf);
  }, [cars, leaderCar, selectedCar]);

  const series = useMemo(() => {
    const list: { car: RaceCarState; stroke: string; dashed?: boolean; label: string }[] = [];
    const seen = new Set<string>();
    const addCar = (car: RaceCarState, isFirst?: boolean) => {
      if (seen.has(car.driverId)) return;
      seen.add(car.driverId);
      const duplicateColor = list.some((s) => s.stroke.toLowerCase() === (car.teamColor || '').toLowerCase());
      const stroke = isFirst
        ? car.teamColor || '#FFFFFF'
        : duplicateColor
          ? FALLBACK_COLORS[list.length % FALLBACK_COLORS.length]
          : car.teamColor || FALLBACK_COLORS[list.length % FALLBACK_COLORS.length];
      list.push({
        car,
        stroke,
        dashed: duplicateColor,
        label: car.isPlayer ? `${car.abbr} (Você)` : car.abbr,
      });
    };

    if (preset === 'TOP3') {
      const topActive = cars.filter((c) => !c.dnf).slice(0, 3);
      if (playerCar && !topActive.some((c) => c.driverId === playerCar.driverId)) {
        addCar(playerCar, true);
      }
      topActive.forEach((c, idx) => addCar(c, list.length === 0 && idx === 0));
    } else {
      if (playerCar) addCar(playerCar, true);
      if (compareCar) addCar(compareCar);
    }

    return list;
  }, [cars, compareCar, playerCar, preset]);

  const currentLap = useMemo(() => {
    const histMax = lapHistory.length > 0 ? lapHistory[lapHistory.length - 1].lap : 0;
    const paceMax = lapTimesHistory.length > 0 ? lapTimesHistory[lapTimesHistory.length - 1].lap : 0;
    return Math.max(1, histMax, paceMax);
  }, [lapHistory, lapTimesHistory]);

  const width = 460;
  const height = 180;
  const padL = 44;
  const padR = 40;
  const padT = 16;
  const padB = 24;
  const innerW = width - padL - padR;
  const innerH = height - padT - padB;

  const hasPaceData = lapTimesHistory.length >= 2;
  const hasPosData = lapHistory.length >= 2;

  const renderPaceChart = () => {
    if (!hasPaceData) {
      return (
        <div className="h-[180px] flex items-center justify-center text-xs text-slate-500 px-4 text-center">
          O gráfico de ritmo aparece a partir da volta 2.
        </div>
      );
    }

    const allVals: number[] = [];
    for (const row of lapTimesHistory) {
      for (const s of series) {
        const v = row.times[s.car.driverId];
        if (v && v > 0 && v < 300) allVals.push(v);
      }
    }
    if (allVals.length === 0) {
      return (
        <div className="h-[180px] flex items-center justify-center text-xs text-slate-500">
          Sem voltas válidas registradas ainda.
        </div>
      );
    }

    const sortedVals = [...allVals].sort((a, b) => a - b);
    const minRaw = sortedVals[0];
    const p92 = sortedVals[Math.min(sortedVals.length - 1, Math.floor(sortedVals.length * 0.92))];
    const minT = Math.max(0, minRaw - 0.6);
    const maxT = Math.max(minT + 2.5, Math.min(sortedVals[sortedVals.length - 1], p92 + 4.5) + 0.6);
    const maxLap = Math.max(2, lapTimesHistory[lapTimesHistory.length - 1].lap);
    const minLap = lapTimesHistory[0].lap;
    const xOf = (l: number) =>
      padL + ((l - minLap) / Math.max(1, maxLap - minLap)) * innerW;
    const yOf = (t: number) => {
      const clamped = Math.max(minT, Math.min(maxT, t));
      return padT + ((clamped - minT) / Math.max(0.1, maxT - minT)) * innerH;
    };

    const yTicks = [minT, (minT + maxT) / 2, maxT];
    const hoverRow = hoverLap !== null ? lapTimesHistory.find((r) => r.lap === hoverLap) : undefined;

    return (
      <div className="relative">
        <svg viewBox={`0 0 ${width} ${height}`} className="w-full h-[180px] select-none touch-manipulation">
          {yTicks.map((tv, idx) => (
            <g key={idx}>
              <line
                x1={padL}
                y1={yOf(tv)}
                x2={width - padR}
                y2={yOf(tv)}
                stroke="rgba(255,255,255,0.07)"
                strokeDasharray="3 4"
              />
              <text
                x={padL - 6}
                y={yOf(tv) + 3.5}
                textAnchor="end"
                fill="#64748B"
                fontSize="9.5"
                fontFamily="JetBrains Mono"
              >
                {formatShortLapTime(tv)}
              </text>
            </g>
          ))}

          {[minLap, Math.round((minLap + maxLap) / 2), maxLap].map((lv, idx) => (
            <text
              key={`${lv}-${idx}`}
              x={xOf(lv)}
              y={height - 6}
              textAnchor="middle"
              fill="#64748B"
              fontSize="9.5"
              fontFamily="JetBrains Mono"
            >
              V{lv}
            </text>
          ))}

          {series.map((s) => {
            const pts = lapTimesHistory
              .map((row) => {
                const t = row.times[s.car.driverId];
                if (!t || t <= 0 || t >= 300) return null;
                return { lap: row.lap, t, x: xOf(row.lap), y: yOf(t) };
              })
              .filter((p): p is { lap: number; t: number; x: number; y: number } => Boolean(p));
            if (pts.length === 0) return null;
            const d = pts.map((p, i) => `${i === 0 ? 'M' : 'L'}${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ');
            const last = pts[pts.length - 1];
            const pits = pitLog.filter((p) => p.driverId === s.car.driverId);

            return (
              <g key={s.car.driverId}>
                <path
                  d={d}
                  fill="none"
                  stroke={s.stroke}
                  strokeWidth={s.car.isPlayer ? 2.4 : 1.7}
                  strokeDasharray={s.dashed ? '4 3' : undefined}
                  strokeLinejoin="round"
                  strokeLinecap="round"
                />
                {pits.map((pit) => {
                  const pt = pts.find((item) => item.lap === pit.lap);
                  if (!pt) return null;
                  const meta = BROADCAST_COMPOUND_META[pit.toCompound];
                  return (
                    <g key={pit.id}>
                      <line
                        x1={pt.x}
                        y1={padT}
                        x2={pt.x}
                        y2={height - padB}
                        stroke={meta.color}
                        strokeOpacity="0.24"
                        strokeDasharray="2 3"
                      />
                      <circle cx={pt.x} cy={pt.y} r="4.2" fill={meta.color} stroke="#08090C" strokeWidth="1.2" />
                    </g>
                  );
                })}
                <text
                  x={Math.min(width - 4, last.x + 5)}
                  y={last.y + 3.5}
                  fill={s.stroke}
                  fontSize="9.5"
                  fontWeight="700"
                  fontFamily="Barlow Condensed"
                >
                  {s.car.abbr}
                </text>
              </g>
            );
          })}

          {hoverRow && (
            <line
              x1={xOf(hoverRow.lap)}
              y1={padT}
              x2={xOf(hoverRow.lap)}
              y2={height - padB}
              stroke="rgba(255,255,255,0.34)"
              strokeDasharray="2 2"
            />
          )}

          {lapTimesHistory.map((row) => (
            <rect
              key={row.lap}
              x={xOf(row.lap) - innerW / Math.max(2, lapTimesHistory.length * 2)}
              y={padT}
              width={innerW / Math.max(1, lapTimesHistory.length)}
              height={innerH}
              fill="transparent"
              onMouseEnter={() => setHoverLap(row.lap)}
              onMouseLeave={() => setHoverLap(null)}
              onClick={() => setHoverLap((prev) => (prev === row.lap ? null : row.lap))}
            />
          ))}
        </svg>

        {hoverRow && (
          <div className="absolute top-1 left-12 right-3 max-w-fit bg-[#161B26]/95 border border-white/15 rounded-lg px-2.5 py-1 text-[11px] font-mono-num text-white pointer-events-none flex flex-wrap items-center gap-x-2.5 gap-y-0.5">
            <span className="text-slate-400 font-bold">V{hoverRow.lap}</span>
            {series.map((s) => (
              <span key={s.car.driverId} style={{ color: s.stroke }}>
                {s.car.abbr} {formatShortLapTime(hoverRow.times[s.car.driverId])}
              </span>
            ))}
          </div>
        )}
      </div>
    );
  };

  const renderPositionChart = () => {
    if (!hasPosData) {
      return (
        <div className="h-[180px] flex items-center justify-center text-xs text-slate-500 px-4 text-center">
          O histórico de posições aparece a partir da volta 2.
        </div>
      );
    }

    const maxPos = Math.max(2, cars.length);
    const maxLap = Math.max(2, totalLaps, lapHistory[lapHistory.length - 1].lap);
    const xOf = (l: number) => padL + ((l - 1) / Math.max(1, maxLap - 1)) * innerW;
    const yOf = (p: number) => padT + ((p - 1) / Math.max(1, maxPos - 1)) * innerH;
    const posTicks = [1, Math.round(maxPos / 2), maxPos];
    const hoverRow = hoverLap !== null ? lapHistory.find((r) => r.lap === hoverLap) : undefined;

    return (
      <div className="relative">
        <svg viewBox={`0 0 ${width} ${height}`} className="w-full h-[180px] select-none touch-manipulation">
          {posTicks.map((pv) => (
            <g key={pv}>
              <line
                x1={padL}
                y1={yOf(pv)}
                x2={width - padR}
                y2={yOf(pv)}
                stroke="rgba(255,255,255,0.07)"
                strokeDasharray="3 4"
              />
              <text
                x={padL - 6}
                y={yOf(pv) + 3.5}
                textAnchor="end"
                fill="#64748B"
                fontSize="9.5"
                fontFamily="JetBrains Mono"
              >
                P{pv}
              </text>
            </g>
          ))}

          {[1, Math.round(maxLap / 2), maxLap].map((lv, idx) => (
            <text
              key={`${lv}-${idx}`}
              x={xOf(lv)}
              y={height - 6}
              textAnchor="middle"
              fill="#64748B"
              fontSize="9.5"
              fontFamily="JetBrains Mono"
            >
              V{lv}
            </text>
          ))}

          {series.map((s) => {
            const pts = lapHistory
              .map((h) => {
                const p = h.positions[s.car.driverId];
                if (!p) return null;
                return { lap: h.lap, p, x: xOf(h.lap), y: yOf(p) };
              })
              .filter((item): item is { lap: number; p: number; x: number; y: number } => Boolean(item));
            if (pts.length === 0) return null;
            const d = pts.map((pt, i) => `${i === 0 ? 'M' : 'L'}${pt.x.toFixed(1)},${pt.y.toFixed(1)}`).join(' ');
            const last = pts[pts.length - 1];
            const pits = pitLog.filter((p) => p.driverId === s.car.driverId);

            return (
              <g key={s.car.driverId}>
                <path
                  d={d}
                  fill="none"
                  stroke={s.stroke}
                  strokeWidth={s.car.isPlayer ? 2.4 : 1.7}
                  strokeDasharray={s.dashed ? '4 3' : undefined}
                  strokeLinejoin="round"
                  strokeLinecap="round"
                />
                {pits.map((pit) => {
                  const pt = pts.find((item) => item.lap === pit.lap);
                  if (!pt) return null;
                  const meta = BROADCAST_COMPOUND_META[pit.toCompound];
                  return (
                    <circle
                      key={pit.id}
                      cx={pt.x}
                      cy={pt.y}
                      r="3.8"
                      fill={meta.color}
                      stroke="#08090C"
                      strokeWidth="1.2"
                    />
                  );
                })}
                <circle cx={last.x} cy={last.y} r="3" fill={s.stroke} />
                <text
                  x={Math.min(width - 4, last.x + 5)}
                  y={last.y + 3.5}
                  fill={s.stroke}
                  fontSize="9.5"
                  fontWeight="700"
                  fontFamily="Barlow Condensed"
                >
                  {s.car.abbr} P{last.p}
                </text>
              </g>
            );
          })}

          {hoverRow && (
            <line
              x1={xOf(hoverRow.lap)}
              y1={padT}
              x2={xOf(hoverRow.lap)}
              y2={height - padB}
              stroke="rgba(255,255,255,0.34)"
              strokeDasharray="2 2"
            />
          )}

          {lapHistory.map((row) => (
            <rect
              key={row.lap}
              x={xOf(row.lap) - innerW / Math.max(2, lapHistory.length * 2)}
              y={padT}
              width={innerW / Math.max(1, lapHistory.length)}
              height={innerH}
              fill="transparent"
              onMouseEnter={() => setHoverLap(row.lap)}
              onMouseLeave={() => setHoverLap(null)}
              onClick={() => setHoverLap((prev) => (prev === row.lap ? null : row.lap))}
            />
          ))}
        </svg>

        {hoverRow && (
          <div className="absolute top-1 left-12 right-3 max-w-fit bg-[#161B26]/95 border border-white/15 rounded-lg px-2.5 py-1 text-[11px] font-mono-num text-white pointer-events-none flex flex-wrap items-center gap-x-2.5 gap-y-0.5">
            <span className="text-slate-400 font-bold">V{hoverRow.lap}</span>
            {series.map((s) => {
              const p = hoverRow.positions[s.car.driverId];
              return (
                <span key={s.car.driverId} style={{ color: s.stroke }}>
                  {s.car.abbr} {p ? `P${p}` : '—'}
                </span>
              );
            })}
          </div>
        )}
      </div>
    );
  };

  return (
    <div className="bg-[#0D1017] border border-white/[0.1] rounded-xl overflow-hidden flex flex-col">
      {/* Header */}
      <div className="px-3.5 py-2 border-b border-white/[0.08] bg-[#121621] flex flex-wrap items-center justify-between gap-2">
        <span className="font-display text-base font-extrabold text-white tracking-wide uppercase whitespace-nowrap">
          {chartMode === 'PACE' ? 'Ritmo por Volta' : 'Histórico de Posições'}
        </span>
        <div className="flex items-center gap-1 p-0.5 rounded-lg bg-white/[0.05] shrink-0">
          <button
            type="button"
            onClick={() => {
              setChartMode('PACE');
              setHoverLap(null);
            }}
            className={`min-h-[38px] px-3 rounded-md text-xs font-bold cursor-pointer whitespace-nowrap ${
              chartMode === 'PACE' ? 'bg-white text-[#08090C]' : 'text-slate-400 hover:text-white'
            }`}
          >
            Ritmo
          </button>
          <button
            type="button"
            onClick={() => {
              setChartMode('POSITIONS');
              setHoverLap(null);
            }}
            className={`min-h-[38px] px-3 rounded-md text-xs font-bold cursor-pointer whitespace-nowrap ${
              chartMode === 'POSITIONS' ? 'bg-white text-[#08090C]' : 'text-slate-400 hover:text-white'
            }`}
          >
            Posições
          </button>
        </div>
      </div>

      {/* Series legend & preset toggle */}
      <div className="px-3.5 pt-2 pb-1 flex flex-wrap items-center justify-between gap-2 text-[11px]">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-slate-300">
          {series.map((s) => (
            <span key={s.car.driverId} className="inline-flex items-center gap-1.5 font-mono-num">
              <span
                className="inline-block w-3 h-0.5 rounded-full"
                style={{ backgroundColor: s.stroke }}
              />
              <span className="font-semibold text-slate-100">{s.label}</span>
              {chartMode === 'POSITIONS' && s.car.posDelta !== 0 && !s.car.dnf && (
                <span className={s.car.posDelta > 0 ? 'text-emerald-400' : 'text-red-400'}>
                  {s.car.posDelta > 0 ? `▲${s.car.posDelta}` : `▼${Math.abs(s.car.posDelta)}`}
                </span>
              )}
            </span>
          ))}
        </div>

        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={() => setPreset('FOCUS')}
            className={`min-h-[30px] px-2 rounded text-[11px] font-semibold cursor-pointer whitespace-nowrap ${
              preset === 'FOCUS' ? 'bg-white/[0.14] text-white' : 'text-slate-500 hover:text-slate-300'
            }`}
          >
            Alvo
          </button>
          <button
            type="button"
            onClick={() => setPreset('TOP3')}
            className={`min-h-[30px] px-2 rounded text-[11px] font-semibold cursor-pointer whitespace-nowrap ${
              preset === 'TOP3' ? 'bg-white/[0.14] text-white' : 'text-slate-500 hover:text-slate-300'
            }`}
          >
            Top 3
          </button>
        </div>
      </div>

      {/* Main SVG chart */}
      <div className="px-2 pb-1">
        {chartMode === 'PACE' ? renderPaceChart() : renderPositionChart()}
      </div>

      {/* Tyre Stint Timeline Bar */}
      {hasPitStop && series.length > 0 && currentLap >= 1 && (
        <div className="px-3.5 pt-1.5 pb-2.5 border-t border-white/[0.06] bg-[#0B0E14] space-y-1.5">
          <div className="flex items-center justify-between text-[10px] font-medium text-slate-500">
            <span>Stints de pneus</span>
            <span>Pontos no gráfico = pit stops</span>
          </div>
          {series.slice(0, 3).map((s) => {
            const stints = buildDriverStints(s.car.driverId, currentLap, s.car.compound, pitLog);
            const denom = Math.max(1, totalLaps, currentLap);
            return (
              <div key={s.car.driverId} className="flex items-center gap-2 text-[11px] font-mono-num">
                <span className="w-9 font-display font-bold text-slate-200 tracking-wide shrink-0">
                  {s.car.abbr}
                </span>
                <div className="flex-1 h-3 rounded bg-white/[0.05] overflow-hidden flex gap-px">
                  {stints.map((seg, i) => {
                    const meta = BROADCAST_COMPOUND_META[seg.compound];
                    const widthPct = Math.max(6, (Math.max(1, seg.laps) / denom) * 100);
                    return (
                      <div
                        key={`${seg.compound}-${seg.fromLap}-${i}`}
                        className="h-full flex items-center justify-center text-[9px] font-extrabold leading-none truncate"
                        style={{
                          width: `${widthPct}%`,
                          backgroundColor: meta.color,
                          color: meta.textColor,
                        }}
                        title={`${meta.label}: ${seg.laps} voltas`}
                      >
                        {seg.laps >= 3 ? `${meta.short}${seg.laps}` : meta.short}
                      </div>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
