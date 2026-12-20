import React from 'react';
import { BatteryCharging, CloudRain, Flag, X } from 'lucide-react';
import { formatGapToLeader, type RaceCarState } from '../../engine/raceEngine';
import { formatDamageAreaLabel, getIdealTyreTempRange } from '../../engine/racePhysics';
import { interpolateTrackPoint, type TrackPathCache } from '../../engine/trackGeometry';
import type { CircuitData, FlagState, WeatherCondition } from '../../types/game';
import {
  BROADCAST_COMPOUND_META,
  FLAG_UI_META,
  formatShortLapTime,
} from './BroadcastTypes';

interface CarDotItem {
  car: RaceCarState;
  x: number;
  y: number;
}

interface LiveTrackMapProps {
  circuit: CircuitData;
  trackCache: TrackPathCache;
  carDots: (CarDotItem | null)[];
  dotRefs: React.MutableRefObject<Record<string, SVGGElement | null>>;
  flag: FlagState;
  weather: WeatherCondition;
  trackRubber: number;
  autoPlaying: boolean;
  playerCar?: RaceCarState;
  selectedDriverId: string | null;
  onSelectDriver?: (driverId: string) => void;
  onClearSelection?: () => void;
  teamPrimaryColor: string;
  hasErs: boolean;
  hasDrs?: boolean;
  hasPitStop?: boolean;
  isKart: boolean;
  forecastHeadline?: string;
  showForecast?: boolean;
  lap: number;
  totalLaps: number;
  stintAge: number;
  stintStartLap?: Record<string, number>;
  children?: React.ReactNode;
}

export const LiveTrackMap: React.FC<LiveTrackMapProps> = ({
  circuit,
  trackCache,
  carDots,
  dotRefs,
  flag,
  weather,
  trackRubber,
  autoPlaying,
  playerCar,
  selectedDriverId,
  onSelectDriver,
  onClearSelection,
  teamPrimaryColor,
  hasErs,
  hasDrs = false,
  hasPitStop = false,
  isKart,
  forecastHeadline,
  showForecast,
  lap,
  stintAge,
  stintStartLap,
  children,
}) => {
  const flagMeta = FLAG_UI_META[flag];
  const showFlagBanner = flag !== 'VERDE';
  const drsEnabledNow = hasDrs && flag === 'VERDE' && weather === 'SECO';

  const startPt = interpolateTrackPoint(trackCache, 0);
  const startNext = interpolateTrackPoint(trackCache, 0.015);
  const angleDeg = (Math.atan2(startNext.y - startPt.y, startNext.x - startPt.x) * 180) / Math.PI;

  const dirPt = interpolateTrackPoint(trackCache, 0.055);
  const dirNext = interpolateTrackPoint(trackCache, 0.07);
  const dirAngle = (Math.atan2(dirNext.y - dirPt.y, dirNext.x - dirPt.x) * 180) / Math.PI;

  const sectorMarkers = React.useMemo(() => {
    const specs: { t: number; label: string }[] = [
      { t: 0.33, label: 'S2' },
      { t: 0.66, label: 'S3' },
    ];
    return specs.map(({ t, label }) => {
      const pt = interpolateTrackPoint(trackCache, t);
      const next = interpolateTrackPoint(trackCache, (t + 0.012) % 1);
      const ang = Math.atan2(next.y - pt.y, next.x - pt.x);
      const nx = -Math.sin(ang);
      const ny = Math.cos(ang);
      return {
        label,
        x1: pt.x - nx * 8,
        y1: pt.y - ny * 8,
        x2: pt.x + nx * 8,
        y2: pt.y + ny * 8,
        lx: pt.x + nx * 16,
        ly: pt.y + ny * 16,
      };
    });
  }, [trackCache]);

  const selectedCar =
    selectedDriverId ? carDots.find((d) => d?.car.driverId === selectedDriverId)?.car : undefined;
  const focusCar = selectedCar && !selectedCar.isPlayer ? selectedCar : undefined;
  const focusAge = focusCar && stintStartLap ? Math.max(0, lap - (stintStartLap[focusCar.driverId] ?? 0)) : null;

  const playerComp = playerCar ? BROADCAST_COMPOUND_META[playerCar.compound] : null;
  const playerTyreColor = playerCar
    ? playerCar.tyreHealth > 55
      ? '#10B981'
      : playerCar.tyreHealth > 30
        ? '#FACC15'
        : '#EF4444'
    : '#10B981';

  return (
    <div className="bg-[#0D1017] border border-white/[0.1] rounded-xl overflow-hidden relative">
      {/* Subtle rain diagonal streaks */}
      {weather !== 'SECO' && (
        <div
          className="absolute inset-0 pointer-events-none opacity-20"
          style={{
            backgroundImage:
              'repeating-linear-gradient(115deg, transparent, transparent 14px, rgba(148, 163, 184, 0.22) 15px, transparent 16px)',
          }}
        />
      )}

      {/* Flag broadcast alert ribbon */}
      {showFlagBanner && (
        <div
          className="px-3.5 py-2 border-b flex items-center justify-between gap-2 text-xs relative z-10"
          style={{
            backgroundColor: flagMeta.bg,
            borderColor: flagMeta.border,
            color: flagMeta.text,
          }}
        >
          <span className="font-display text-sm font-extrabold tracking-wider uppercase whitespace-nowrap flex items-center gap-1.5">
            <Flag className="w-3.5 h-3.5 shrink-0" />
            {flagMeta.label}
          </span>
          <span className="text-[11px] font-medium truncate opacity-95 hidden sm:inline">
            {flagMeta.sub}
          </span>
        </div>
      )}

      {/* Top telemetry header */}
      <div className="px-3.5 pt-3 pb-1.5 flex flex-wrap items-center justify-between gap-x-4 gap-y-2 relative z-10">
        <div className="flex items-center gap-2 min-w-0">
          <span className="font-display text-base sm:text-lg font-extrabold text-white tracking-wide uppercase whitespace-nowrap">
            {circuit.name}
          </span>
          <span className="text-slate-600" aria-hidden="true">·</span>
          <span className="text-xs text-slate-400 font-mono-num whitespace-nowrap">
            Grip {Math.round(trackRubber)}%
          </span>
          {drsEnabledNow && (
            <span className="text-[11px] font-display font-bold tracking-wider uppercase text-emerald-400 whitespace-nowrap">
              DRS ON
            </span>
          )}
          {!autoPlaying && (
            <span className="text-[11px] font-semibold text-amber-200 whitespace-nowrap">
              · Pausado
            </span>
          )}
        </div>

        {/* Player car live telemetry strip */}
        {playerCar && !playerCar.dnf && playerComp && (
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 text-xs font-mono-num text-slate-200">
            <span className="inline-flex items-center gap-1.5">
              <span
                className="w-4 h-4 rounded-full inline-flex items-center justify-center text-[10px] font-extrabold shrink-0"
                style={{ backgroundColor: playerComp.color, color: playerComp.textColor }}
              >
                {playerComp.short}
              </span>
              <span className={playerCar.tyreHealth < 30 ? 'text-red-400 font-bold' : ''}>
                {stintAge}v · {Math.round(playerCar.tyreHealth)}%
              </span>
              <span className="w-8 h-1.5 rounded-full bg-white/10 overflow-hidden inline-block">
                <span
                  className="block h-full rounded-full"
                  style={{
                    width: `${Math.max(4, Math.min(100, playerCar.tyreHealth))}%`,
                    backgroundColor: playerTyreColor,
                  }}
                />
              </span>
            </span>

            {typeof playerCar.tyreTempC === 'number' && (() => {
              const range = getIdealTyreTempRange(playerCar.compound, isKart);
              const over = playerCar.tyreTempC > range.max;
              const cold = playerCar.tyreTempC < range.min - 2;
              return (
                <span className={over ? 'text-red-400 font-bold' : cold ? 'text-sky-300' : 'text-slate-300'}>
                  {Math.round(playerCar.tyreTempC)}°C
                </span>
              );
            })()}

            {playerCar.inSlipstream && (
              <span className="text-emerald-400 font-semibold font-sans">Vácuo</span>
            )}
            {(playerCar.carDamagePct ?? 0) > 0 && (
              <span className="text-red-400 font-semibold font-sans">
                {formatDamageAreaLabel(playerCar.damageArea)} {playerCar.carDamagePct}%
              </span>
            )}
            {playerCar.mechanicalIssueLabel && (
              <span className="text-red-400 font-semibold font-sans">
                {playerCar.mechanicalIssueLabel}
              </span>
            )}

            {hasErs && (
              <span className="flex items-center gap-1.5">
                <BatteryCharging className="w-3.5 h-3.5 text-slate-300" />
                <span>{Math.round(playerCar.ersPercent)}%</span>
                <span className="w-10 h-1.5 rounded-full bg-white/10 overflow-hidden inline-block">
                  <span
                    className="block h-full rounded-full transition-all duration-200"
                    style={{
                      width: `${playerCar.ersPercent}%`,
                      backgroundColor:
                        playerCar.ersPercent > 40 ? teamPrimaryColor : playerCar.ersPercent > 15 ? '#FACC15' : '#EF4444',
                    }}
                  />
                </span>
              </span>
            )}
          </div>
        )}
      </div>

      {/* Weather forecast line */}
      {showForecast && forecastHeadline && (
        <div className="px-3.5 pb-1 flex items-center gap-1.5 text-xs text-slate-400 relative z-10">
          <CloudRain className="w-3.5 h-3.5 shrink-0 text-slate-400" />
          <span className="truncate">{forecastHeadline}</span>
        </div>
      )}

      {/* Selected rival quick focus strip */}
      {focusCar && (
        <div className="mx-3.5 mt-1.5 px-3 py-2 rounded-lg bg-[#141926] border border-white/[0.1] flex flex-wrap items-center justify-between gap-2 text-xs relative z-10">
          <div className="flex items-center gap-2 min-w-0">
            <span className="w-1 h-4 rounded-sm shrink-0" style={{ backgroundColor: focusCar.teamColor }} />
            <span className="font-display text-sm font-extrabold text-white tracking-wide">
              P{focusCar.position} {focusCar.abbr}
            </span>
            <span className="text-slate-400 truncate">{focusCar.surname}</span>
          </div>
          <div className="flex items-center gap-2.5 font-mono-num text-slate-200">
            <span>{formatGapToLeader(focusCar)}</span>
            <span className="text-slate-600">·</span>
            <span>Últ {formatShortLapTime(focusCar.lastLapSec)}</span>
            <span className="text-slate-600 hidden sm:inline">·</span>
            <span className="hidden sm:inline-flex items-center gap-1">
              <span
                className="w-3.5 h-3.5 rounded-full inline-flex items-center justify-center text-[9px] font-bold"
                style={{
                  backgroundColor: BROADCAST_COMPOUND_META[focusCar.compound].color,
                  color: BROADCAST_COMPOUND_META[focusCar.compound].textColor,
                }}
              >
                {BROADCAST_COMPOUND_META[focusCar.compound].short}
              </span>
              {focusAge !== null ? `${focusAge}v ` : ''}
              {Math.round(focusCar.tyreHealth)}%
            </span>
            {onClearSelection && (
              <button
                type="button"
                onClick={onClearSelection}
                className="w-6 h-6 rounded bg-white/[0.06] hover:bg-white/[0.14] flex items-center justify-center text-slate-300 cursor-pointer"
                aria-label="Limpar piloto em foco"
              >
                <X className="w-3 h-3" />
              </button>
            )}
          </div>
        </div>
      )}

      {/* Live Track SVG */}
      <div className="px-2 sm:px-3 pt-1 pb-2 relative z-10">
        <svg
          viewBox="0 0 400 245"
          className="w-full h-[215px] sm:h-[268px] lg:h-[288px]"
          role="img"
          aria-label={`Mapa ao vivo do circuito ${circuit.name}`}
        >
          {/* Outer kerbs / flag halo */}
          <path
            d={circuit.svgPath}
            fill="none"
            stroke={flagMeta.halo}
            strokeWidth="20"
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeDasharray={flag === 'SC' || flag === 'VSC' ? '14 8' : undefined}
          />
          {/* Asphalt surface */}
          <path
            d={circuit.svgPath}
            fill="none"
            stroke="#1A1F2B"
            strokeWidth="13.5"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          {/* Racing line */}
          <path
            d={circuit.svgPath}
            fill="none"
            stroke="rgba(255,255,255,0.16)"
            strokeWidth="1.2"
            strokeDasharray="5 7"
          />

          {/* Sector split markers */}
          {sectorMarkers.map((sm) => (
            <g key={sm.label} opacity="0.72">
              <line
                x1={sm.x1}
                y1={sm.y1}
                x2={sm.x2}
                y2={sm.y2}
                stroke="#94A3B8"
                strokeWidth="1.4"
                strokeLinecap="round"
              />
              <text
                x={sm.lx}
                y={sm.ly + 3}
                textAnchor="middle"
                fill="#94A3B8"
                fontSize="8.5"
                fontWeight="700"
                fontFamily="JetBrains Mono"
                style={{ paintOrder: 'stroke', stroke: '#0D1017', strokeWidth: 2.5 }}
              >
                {sm.label}
              </text>
            </g>
          ))}

          {/* Direction chevron */}
          <g transform={`translate(${dirPt.x}, ${dirPt.y}) rotate(${dirAngle})`} opacity="0.65">
            <path d="M-3 -3.5 L3 0 L-3 3.5" fill="none" stroke="#FFFFFF" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
          </g>

          {/* Start/Finish checkered line + optional BOX label */}
          <g transform={`translate(${startPt.x}, ${startPt.y}) rotate(${angleDeg})`}>
            <rect x="-2.2" y="-9" width="4.4" height="18" fill="#FFFFFF" opacity="0.92" rx="0.5" />
            <rect x="-2.2" y="-9" width="2.2" height="4.5" fill="#08090C" />
            <rect x="0" y="-4.5" width="2.2" height="4.5" fill="#08090C" />
            <rect x="-2.2" y="0" width="2.2" height="4.5" fill="#08090C" />
            <rect x="0" y="4.5" width="2.2" height="4.5" fill="#08090C" />
            {hasPitStop && (
              <text
                x="0"
                y="18"
                textAnchor="middle"
                fill="#94A3B8"
                fontSize="7"
                fontWeight="700"
                fontFamily="JetBrains Mono"
                opacity="0.85"
              >
                BOX
              </text>
            )}
          </g>

          {/* Cars moving along path (dotRefs preserved for 60fps transform loop) */}
          {carDots.map((dot) => {
            if (!dot) return null;
            const { car, x, y } = dot;
            const isSelected = selectedDriverId === car.driverId && !car.isPlayer;
            const isLeader = car.position === 1 && !car.dnf;
            return (
              <g
                key={car.driverId}
                ref={(el) => {
                  dotRefs.current[car.driverId] = el;
                }}
                transform={`translate(${x}, ${y})`}
                onClick={() => onSelectDriver?.(car.driverId)}
                style={{ cursor: onSelectDriver ? 'pointer' : 'default' }}
              >
                {car.isPlayer && (
                  <circle r="12" fill={car.teamColor} fillOpacity="0.28" />
                )}
                {isSelected && (
                  <circle
                    r="10"
                    fill="none"
                    stroke="#FFFFFF"
                    strokeOpacity="0.88"
                    strokeWidth="1.5"
                    strokeDasharray="3 2"
                  />
                )}
                <circle
                  r={car.isPlayer ? 6.6 : isSelected ? 5.8 : isLeader ? 5.1 : 4.3}
                  fill={car.teamColor}
                  stroke={
                    car.isPlayer || isSelected
                      ? '#FFFFFF'
                      : isLeader
                        ? '#FACC15'
                        : '#08090C'
                  }
                  strokeWidth={car.isPlayer ? 2.1 : isLeader ? 1.6 : 1.2}
                />
                {(car.isPlayer || isSelected || (hasPitStop && car.inPit)) && (
                  <text
                    y="-12.5"
                    textAnchor="middle"
                    fill={car.inPit && !car.isPlayer && !isSelected ? '#FCD34D' : '#FFFFFF'}
                    fontSize={car.isPlayer || isSelected ? '10.5' : '8.5'}
                    fontWeight="800"
                    fontFamily="Barlow Condensed"
                    style={{ paintOrder: 'stroke', stroke: '#08090C', strokeWidth: 3 }}
                  >
                    {car.inPit && !car.isPlayer && !isSelected
                      ? `${car.abbr} BOX`
                      : car.isPlayer
                        ? `VOCÊ P${car.position}`
                        : `${car.abbr} P${car.position}`}
                  </text>
                )}
              </g>
            );
          })}
        </svg>
      </div>

      {/* Slot for desktop race controls anchored inside map panel */}
      {children}
    </div>
  );
};
