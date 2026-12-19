import React from 'react';
import { BatteryCharging, CloudRain } from 'lucide-react';
import type { RaceCarState } from '../../engine/raceEngine';
import { formatDamageAreaLabel, getIdealTyreTempRange } from '../../engine/racePhysics';
import { interpolateTrackPoint, type TrackPathCache } from '../../engine/trackGeometry';
import type { CircuitData, FlagState, WeatherCondition } from '../../types/game';
import { BROADCAST_COMPOUND_META, formatShortLapTime } from './BroadcastTypes';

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
  teamPrimaryColor: string;
  hasErs: boolean;
  isKart: boolean;
  forecastHeadline?: string;
  showForecast?: boolean;
  lap: number;
  totalLaps: number;
  stintAge: number;
  children?: React.ReactNode;
}

const FLAG_BANNER: Record<FlagState, { label: string; sub: string; bg: string; border: string; text: string } | null> = {
  VERDE: null,
  AMARELA: {
    label: 'BANDEIRA AMARELA',
    sub: 'Atenção no setor · ultrapassagem suspensa',
    bg: 'rgba(250, 204, 21, 0.14)',
    border: 'rgba(250, 204, 21, 0.45)',
    text: '#FDE047',
  },
  VSC: {
    label: 'VIRTUAL SAFETY CAR',
    sub: 'Ritmo controlado · janela de box reduzida',
    bg: 'rgba(250, 204, 21, 0.18)',
    border: 'rgba(250, 204, 21, 0.55)',
    text: '#FEF08A',
  },
  SC: {
    label: 'SAFETY CAR NA PISTA',
    sub: 'Pelotão agrupado · parada descontada',
    bg: 'rgba(245, 158, 11, 0.22)',
    border: 'rgba(251, 191, 36, 0.65)',
    text: '#FCD34D',
  },
  VERMELHA: {
    label: 'BANDEIRA VERMELHA',
    sub: 'Corrida interrompida · troca livre de pneus',
    bg: 'rgba(220, 38, 38, 0.28)',
    border: 'rgba(248, 113, 113, 0.72)',
    text: '#FECACA',
  },
};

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
  teamPrimaryColor,
  hasErs,
  isKart,
  forecastHeadline,
  showForecast,
  stintAge,
  children,
}) => {
  const banner = FLAG_BANNER[flag];
  const startPt = interpolateTrackPoint(trackCache, 0);
  const startNext = interpolateTrackPoint(trackCache, 0.015);
  const angleDeg = (Math.atan2(startNext.y - startPt.y, startNext.x - startPt.x) * 180) / Math.PI;

  const trackHaloColor =
    flag === 'VERMELHA'
      ? 'rgba(239, 68, 68, 0.34)'
      : flag === 'SC' || flag === 'VSC' || flag === 'AMARELA'
        ? 'rgba(250, 204, 21, 0.28)'
        : 'rgba(255, 255, 255, 0.12)';

  const selectedCar =
    selectedDriverId ? carDots.find((d) => d?.car.driverId === selectedDriverId)?.car : undefined;
  const focusCar = selectedCar && !selectedCar.isPlayer ? selectedCar : undefined;

  return (
    <div className="bg-[#0D1017] border border-white/[0.09] rounded-xl overflow-hidden relative">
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
      {banner && (
        <div
          className="px-3.5 py-2 border-b flex items-center justify-between gap-2 text-xs"
          style={{
            backgroundColor: banner.bg,
            borderColor: banner.border,
            color: banner.text,
          }}
        >
          <span className="font-display text-sm font-bold tracking-wider whitespace-nowrap">
            {banner.label}
          </span>
          <span className="text-[11px] font-medium truncate opacity-90 hidden sm:inline">
            {banner.sub}
          </span>
        </div>
      )}

      {/* Top telemetry header */}
      <div className="px-3.5 pt-3 pb-1 flex flex-wrap items-center justify-between gap-x-4 gap-y-1.5 relative z-10">
        <div className="flex items-center gap-2 min-w-0">
          <span className="font-display text-base font-bold text-white tracking-wide whitespace-nowrap">
            {circuit.name}
          </span>
          <span className="text-slate-600" aria-hidden="true">·</span>
          <span className="text-xs text-slate-400 font-mono-num whitespace-nowrap">
            Aderência {Math.round(trackRubber)}%
          </span>
          {!autoPlaying && (
            <>
              <span className="text-slate-600" aria-hidden="true">·</span>
              <span className="text-xs font-semibold text-slate-300 whitespace-nowrap">
                Pausado
              </span>
            </>
          )}
        </div>

        {playerCar && !playerCar.dnf && (
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs font-mono-num text-slate-300">
            <span className={playerCar.tyreHealth < 30 ? 'text-red-400 font-bold' : ''}>
              {BROADCAST_COMPOUND_META[playerCar.compound].short} · {stintAge}v ({Math.round(playerCar.tyreHealth)}%)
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
                <span className="w-12 h-1.5 rounded-full bg-white/10 overflow-hidden inline-block">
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
        <div className="mx-3.5 mt-1.5 px-2.5 py-1.5 rounded-lg bg-white/[0.04] border border-white/[0.08] flex flex-wrap items-center justify-between gap-2 text-xs relative z-10">
          <div className="flex items-center gap-2 min-w-0">
            <span className="w-1 h-4 rounded-sm shrink-0" style={{ backgroundColor: focusCar.teamColor }} />
            <span className="font-display text-sm font-bold text-white">
              P{focusCar.position} {focusCar.abbr}
            </span>
            <span className="text-slate-400 truncate">{focusCar.surname}</span>
          </div>
          <div className="flex items-center gap-2.5 font-mono-num text-slate-300">
            <span>Últ: {formatShortLapTime(focusCar.lastLapSec)}</span>
            <span className="text-slate-500">·</span>
            <span>{BROADCAST_COMPOUND_META[focusCar.compound].short} {Math.round(focusCar.tyreHealth)}%</span>
          </div>
        </div>
      )}

      {/* Live Track SVG */}
      <div className="px-2 sm:px-3 pt-1 pb-2 relative z-10">
        <svg
          viewBox="0 0 400 245"
          className="w-full h-[205px] sm:h-[265px] lg:h-[285px]"
          role="img"
          aria-label={`Mapa ao vivo do circuito ${circuit.name}`}
        >
          {/* Outer kerbs / flag halo */}
          <path
            d={circuit.svgPath}
            fill="none"
            stroke={trackHaloColor}
            strokeWidth="19"
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeDasharray={flag === 'SC' || flag === 'VSC' ? '14 8' : undefined}
          />
          {/* Asphalt base */}
          <path
            d={circuit.svgPath}
            fill="none"
            stroke="#1A1F2B"
            strokeWidth="13"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          {/* Center racing line */}
          <path
            d={circuit.svgPath}
            fill="none"
            stroke="rgba(255,255,255,0.16)"
            strokeWidth="1.2"
            strokeDasharray="5 7"
          />

          {/* Start/Finish line */}
          <g transform={`translate(${startPt.x}, ${startPt.y}) rotate(${angleDeg})`}>
            <rect x="-2" y="-8.5" width="4" height="17" fill="#FFFFFF" opacity="0.9" rx="0.5" />
            <rect x="-2" y="-8.5" width="2" height="4.2" fill="#08090C" />
            <rect x="0" y="-4.3" width="2" height="4.2" fill="#08090C" />
            <rect x="-2" y="0" width="2" height="4.2" fill="#08090C" />
            <rect x="0" y="4.2" width="2" height="4.3" fill="#08090C" />
          </g>

          {/* Cars moving along path */}
          {carDots.map((dot) => {
            if (!dot) return null;
            const { car, x, y } = dot;
            const isSelected = selectedDriverId === car.driverId && !car.isPlayer;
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
                  <circle r="11.5" fill={car.teamColor} fillOpacity="0.26" />
                )}
                {isSelected && (
                  <circle r="9.5" fill="none" stroke="#FFFFFF" strokeOpacity="0.85" strokeWidth="1.5" strokeDasharray="3 2" />
                )}
                <circle
                  r={car.isPlayer ? 6.5 : isSelected ? 5.6 : 4.4}
                  fill={car.teamColor}
                  stroke={car.isPlayer ? '#FFFFFF' : isSelected ? '#FFFFFF' : '#08090C'}
                  strokeWidth={car.isPlayer ? 2 : 1.3}
                />
                {(car.isPlayer || isSelected) && (
                  <text
                    y="-12"
                    textAnchor="middle"
                    fill="#FFFFFF"
                    fontSize="10.5"
                    fontWeight="700"
                    fontFamily="Barlow Condensed"
                    style={{ paintOrder: 'stroke', stroke: '#08090C', strokeWidth: 3 }}
                  >
                    {car.isPlayer ? `VOCÊ P${car.position}` : `${car.abbr} P${car.position}`}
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
