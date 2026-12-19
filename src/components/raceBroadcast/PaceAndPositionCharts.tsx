import React, { useMemo, useState } from 'react';
import type { RaceCarState } from '../../engine/raceEngine';
import {
  BROADCAST_COMPOUND_META,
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
}

type ChartMode = 'PACE' | 'POSITIONS';

export const PaceAndPositionCharts: React.FC<PaceAndPositionChartsProps> = ({
  cars,
  lapHistory,
  lapTimesHistory,
  pitLog,
  selectedDriverId,
  totalLaps,
}) => {
  const [chartMode, setChartMode] = useState<ChartMode>('PACE');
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
    if (playerCar) {
      list.push({ car: playerCar, stroke: playerCar.teamColor || '#FFFFFF', label: `${playerCar.abbr} (Você)` });
    }
    if (compareCar && compareCar.driverId !== playerCar?.driverId) {
      const sameColor = compareCar.teamColor === playerCar?.teamColor;
      list.push({
        car: compareCar,
        stroke: sameColor ? '#38BDF8' : compareCar.teamColor,
        dashed: sameColor,
        label: compareCar.abbr,
      });
    }
    return list;
  }, [compareCar, playerCar]);

  const width = 460;
  const height = 172;
  const padL = 44;
  const padR = 36;
  const padT = 16;
  const padB = 24;
  const innerW = width - padL - padR;
  const innerH = height - padT - padB;

  const hasPaceData = lapTimesHistory.length >= 2;
  const hasPosData = lapHistory.length >= 2;

  const renderPaceChart = () => {
    if (!hasPaceData) {
      return (
        <div className="h-[172px] flex items-center justify-center text-xs text-slate-500">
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
        <div className="h-[172px] flex items-center justify-center text-xs text-slate-500">
          Sem voltas válidas registradas ainda.
        </div>
      );
    }

    // Clip extreme SC outliers gently so normal racing pace stays sharp
    const sortedVals = [...allVals].sort((a, b) => a - b);
    const minRaw = sortedVals[0];
    const p90 = sortedVals[Math.min(sortedVals.length - 1, Math.floor(sortedVals.length * 0.92))];
    const minT = Math.max(0, minRaw - 0.6);
    const maxT = Math.max(minT + 2.5, Math.min(sortedVals[sortedVals.length - 1], p90 + 4.5) + 0.6);
    const maxLap = Math.max(2, lapTimesHistory[lapTimesHistory.length - 1].lap);
    const minLap = lapTimesHistory[0].lap;
    const xOf = (l: number) =>
      padL + ((l - minLap) / Math.max(1, maxLap - minLap)) * innerW;
    const yOf = (t: number) => {
      const clamped = Math.max(minT, Math.min(maxT, t));
      // Faster laps on top
      return padT + ((clamped - minT) / Math.max(0.1, maxT - minT)) * innerH;
    };

    const yTicks = [minT, (minT + maxT) / 2, maxT];
    const hoverRow = hoverLap !== null ? lapTimesHistory.find((r) => r.lap === hoverLap) : undefined;

    return (
      <div className="relative">
        <svg viewBox={`0 0 ${width} ${height}`} className="w-full h-[172px] select-none">
          {/* Horizontal grid */}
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

          {/* X-axis lap ticks */}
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

          {/* Lines per series */}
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
                  strokeWidth={s.car.isPlayer ? 2.4 : 1.8}
                  strokeDasharray={s.dashed ? '4 3' : undefined}
                  strokeLinejoin="round"
                  strokeLinecap="round"
                />
                {/* Pit stop markers */}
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
                        strokeOpacity="0.28"
                        strokeDasharray="2 3"
                      />
                      <circle cx={pt.x} cy={pt.y} r="4" fill={meta.color} stroke="#08090C" strokeWidth="1.2" />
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

          {/* Interactive hover hairline */}
          {hoverRow && (
            <line
              x1={xOf(hoverRow.lap)}
              y1={padT}
              x2={xOf(hoverRow.lap)}
              y2={height - padB}
              stroke="rgba(255,255,255,0.3)"
              strokeDasharray="2 2"
            />
          )}

          {/* Invisible hover columns */}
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

        {/* Compact tooltip */}
        {hoverRow && (
          <div className="absolute top-1 left-12 bg-[#161B26]/95 border border-white/15 rounded-lg px-2.5 py-1 text-[11px] font-mono-num text-white pointer-events-none flex items-center gap-2.5">
            <span className="text-slate-400">V{hoverRow.lap}</span>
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
        <div className="h-[172px] flex items-center justify-center text-xs text-slate-500">
          O histórico de posições aparece a partir da volta 2.
        </div>
      );
    }

    const maxPos = Math.max(2, cars.length);
    const maxLap = Math.max(2, totalLaps, lapHistory[lapHistory.length - 1].lap);
    const xOf = (l: number) => padL + ((l - 1) / Math.max(1, maxLap - 1)) * innerW;
    const yOf = (p: number) => padT + ((p - 1) / Math.max(1, maxPos - 1)) * innerH;
    const posTicks = [1, Math.round(maxPos / 2), maxPos];

    return (
      <svg viewBox={`0 0 ${width} ${height}`} className="w-full h-[172px] select-none">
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
          return (
            <g key={s.car.driverId}>
              <path
                d={d}
                fill="none"
                stroke={s.stroke}
                strokeWidth={s.car.isPlayer ? 2.4 : 1.8}
                strokeDasharray={s.dashed ? '4 3' : undefined}
                strokeLinejoin="round"
                strokeLinecap="round"
              />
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
      </svg>
    );
  };

  return (
    <div className="bg-[#0D1017] border border-white/[0.09] rounded-xl overflow-hidden flex flex-col">
      <div className="px-3.5 py-2 border-b border-white/[0.08] bg-[#121621] flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <span className="font-display text-base font-bold text-white whitespace-nowrap">
            {chartMode === 'PACE' ? 'Ritmo por Volta' : 'Histórico de Posições'}
          </span>
        </div>
        <div className="flex items-center gap-1 p-0.5 rounded-lg bg-white/[0.05] shrink-0">
          <button
            type="button"
            onClick={() => setChartMode('PACE')}
            className={`min-h-[30px] px-2.5 rounded-md text-xs font-semibold cursor-pointer whitespace-nowrap ${
              chartMode === 'PACE' ? 'bg-white text-[#08090C]' : 'text-slate-400 hover:text-white'
            }`}
          >
            Ritmo
          </button>
          <button
            type="button"
            onClick={() => setChartMode('POSITIONS')}
            className={`min-h-[30px] px-2.5 rounded-md text-xs font-semibold cursor-pointer whitespace-nowrap ${
              chartMode === 'POSITIONS' ? 'bg-white text-[#08090C]' : 'text-slate-400 hover:text-white'
            }`}
          >
            Posições
          </button>
        </div>
      </div>

      {/* Legend */}
      <div className="px-3.5 pt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-slate-400">
        {series.map((s) => (
          <span key={s.car.driverId} className="inline-flex items-center gap-1.5 font-mono-num">
            <span
              className="inline-block w-3 h-0.5 rounded-full"
              style={{ backgroundColor: s.stroke }}
            />
            <span className="text-slate-200 font-semibold">{s.label}</span>
          </span>
        ))}
        {chartMode === 'PACE' && (
          <span className="ml-auto text-slate-500">Pontos = pit stops</span>
        )}
      </div>

      <div className="px-2 pb-2 pt-1">
        {chartMode === 'PACE' ? renderPaceChart() : renderPositionChart()}
      </div>
    </div>
  );
};
