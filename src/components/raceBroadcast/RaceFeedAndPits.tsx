import React from 'react';
import { AlertTriangle, Flag, Radio, Wrench } from 'lucide-react';
import {
  BROADCAST_COMPOUND_META,
  FLAG_UI_META,
  type FeedFilter,
  type PitLogEntry,
  type RaceFeedEntry,
} from './BroadcastTypes';

interface RaceFeedAndPitsProps {
  feed: RaceFeedEntry[];
  pitLog: PitLogEntry[];
  filter: FeedFilter;
  onFilterChange: (filter: FeedFilter) => void;
  hasPitStop: boolean;
  maxHeightClass?: string;
}

const FILTER_TABS: { id: FeedFilter; label: string }[] = [
  { id: 'ALL', label: 'Tudo' },
  { id: 'RADIO', label: 'Rádio' },
  { id: 'INCIDENTS', label: 'Bandeiras' },
  { id: 'PITS', label: 'Boxes' },
];

const WAVE_BARS = [4, 9, 13, 7, 15, 10, 6, 12, 8, 5, 11];

export const RaceFeedAndPits: React.FC<RaceFeedAndPitsProps> = ({
  feed,
  pitLog,
  filter,
  onFilterChange,
  hasPitStop,
  maxHeightClass = 'h-[250px]',
}) => {
  const filteredFeed = React.useMemo(() => {
    if (filter === 'ALL') return feed;
    if (filter === 'RADIO') return feed.filter((item) => item.kind === 'RADIO');
    if (filter === 'INCIDENTS') {
      return feed.filter((item) => item.kind === 'FLAG' || item.kind === 'INCIDENT');
    }
    return feed.filter((item) => item.kind === 'PIT' || item.kind === 'STRATEGY');
  }, [feed, filter]);

  const radioCount = feed.filter((f) => f.kind === 'RADIO').length;
  const incidentCount = feed.filter((f) => f.kind === 'FLAG' || f.kind === 'INCIDENT').length;
  const lastPit = pitLog[0];

  return (
    <div className={`bg-[#0D1017] border border-white/[0.1] rounded-xl overflow-hidden flex flex-col ${maxHeightClass}`}>
      {/* Header + thumb-friendly filter tabs */}
      <div className="px-3 py-2 border-b border-white/[0.08] bg-[#121621] flex flex-wrap items-center justify-between gap-2">
        <span className="font-display text-base font-extrabold text-white uppercase tracking-wide whitespace-nowrap">
          Direção de Prova
        </span>
        <div className="flex items-center gap-1 p-0.5 rounded-lg bg-white/[0.05] overflow-x-auto">
          {FILTER_TABS.map((tab) => {
            if (tab.id === 'PITS' && !hasPitStop) return null;
            const active = filter === tab.id;
            const count =
              tab.id === 'RADIO'
                ? radioCount
                : tab.id === 'INCIDENTS'
                  ? incidentCount
                  : tab.id === 'PITS'
                    ? pitLog.length
                    : null;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => onFilterChange(tab.id)}
                className={`min-h-[38px] px-2.5 rounded-md text-xs font-bold cursor-pointer whitespace-nowrap transition-colors ${
                  active ? 'bg-white text-[#08090C]' : 'text-slate-400 hover:text-white'
                }`}
              >
                {tab.label}
                {count !== null && count > 0 ? ` ${count}` : ''}
              </button>
            );
          })}
        </div>
      </div>

      {/* Body */}
      <div className="flex-1 overflow-y-auto px-3 py-2 space-y-1.5">
        {filter === 'PITS' ? (
          pitLog.length === 0 ? (
            <div className="h-full flex items-center justify-center text-xs text-slate-500">
              Nenhum pit stop realizado ainda.
            </div>
          ) : (
            <div className="space-y-1.5">
              {/* Pit summary strip */}
              <div className="px-2.5 py-1.5 rounded-lg bg-white/[0.04] border border-white/[0.07] flex items-center justify-between text-[11px] font-mono-num text-slate-300">
                <span>Total: {pitLog.length} {pitLog.length === 1 ? 'parada' : 'paradas'}</span>
                {lastPit && (
                  <span>
                    Última: {lastPit.abbr} · V{lastPit.lap}
                  </span>
                )}
              </div>

              <div className="divide-y divide-white/[0.06]">
                {pitLog.map((entry) => {
                  const toMeta = BROADCAST_COMPOUND_META[entry.toCompound];
                  const fromMeta = entry.fromCompound ? BROADCAST_COMPOUND_META[entry.fromCompound] : undefined;
                  return (
                    <div
                      key={entry.id}
                      className={`py-2 px-1.5 rounded flex items-center justify-between gap-2 text-xs ${
                        entry.isPlayer ? 'bg-white/[0.05] text-white' : 'text-slate-300'
                      }`}
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <span className="font-mono-num text-slate-400 w-7 shrink-0 font-semibold">
                          V{entry.lap}
                        </span>
                        <span
                          className="w-1 h-5 rounded-sm shrink-0"
                          style={{ backgroundColor: entry.teamColor }}
                        />
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5">
                            <span className="font-display text-sm font-extrabold text-white tracking-wide whitespace-nowrap">
                              {entry.abbr}
                            </span>
                            <span className="text-[11px] text-slate-400 font-mono-num">
                              {entry.pitCount}ª
                            </span>
                          </div>
                          {entry.callLabel && (
                            <div className="text-[11px] text-slate-400 truncate max-w-[145px]">
                              {entry.callLabel}
                            </div>
                          )}
                        </div>
                      </div>

                      <div className="flex items-center gap-1.5 shrink-0 font-mono-num">
                        {fromMeta && (
                          <>
                            <span
                              className="w-5 h-5 rounded-full flex items-center justify-center text-[10px] font-extrabold"
                              style={{ backgroundColor: fromMeta.color, color: fromMeta.textColor }}
                            >
                              {fromMeta.short}
                            </span>
                            <span className="text-slate-500 text-xs">→</span>
                          </>
                        )}
                        <span
                          className="w-5 h-5 rounded-full flex items-center justify-center text-[10px] font-extrabold"
                          style={{ backgroundColor: toMeta.color, color: toMeta.textColor }}
                        >
                          {toMeta.short}
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )
        ) : filteredFeed.length === 0 ? (
          <div className="h-full flex items-center justify-center text-xs text-slate-500">
            Sem registros nesta categoria até agora.
          </div>
        ) : (
          filteredFeed.map((item) => {
            if (item.kind === 'RADIO') {
              const isPilot = item.speaker === 'PILOTO';
              const isUrgent = item.urgency === 'high';
              const barColor = isUrgent ? '#F59E0B' : item.teamColor || '#E10600';

              return (
                <div
                  key={item.id}
                  className={`rounded-lg border overflow-hidden relative ${
                    isPilot
                      ? 'bg-[#141A26] border-white/[0.16] ml-3'
                      : isUrgent
                        ? 'bg-amber-500/10 border-amber-400/40 mr-1'
                        : 'bg-[#10141E] border-white/[0.09] mr-1'
                  }`}
                >
                  <span
                    className="absolute left-0 inset-y-0 w-1"
                    style={{ backgroundColor: barColor }}
                    aria-hidden="true"
                  />
                  <div className="pl-3 pr-2.5 py-2">
                    <div className="flex items-center justify-between gap-2 mb-1">
                      <div className="flex items-center gap-1.5 min-w-0">
                        <Radio
                          className="w-3.5 h-3.5 shrink-0"
                          style={{ color: barColor }}
                        />
                        <span className="font-display text-sm font-extrabold text-white uppercase tracking-wide truncate">
                          {isPilot ? `Você · ${item.sender ?? 'PIL'}` : item.sender ?? 'Engenheiro'}
                        </span>
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        {/* Static broadcast waveform (zero decorative loop) */}
                        <svg
                          width="28"
                          height="16"
                          viewBox="0 0 28 16"
                          className="opacity-70"
                          aria-hidden="true"
                        >
                          {WAVE_BARS.slice(0, 7).map((h, i) => (
                            <rect
                              key={i}
                              x={i * 4}
                              y={(16 - h) / 2}
                              width="2"
                              height={h}
                              rx="1"
                              fill={barColor}
                            />
                          ))}
                        </svg>
                        <span className="font-mono-num text-[11px] text-slate-400">
                          V{item.lap}
                        </span>
                      </div>
                    </div>
                    <p className="text-xs text-slate-100 leading-snug italic">
                      “{item.text}”
                    </p>
                  </div>
                </div>
              );
            }

            if (item.kind === 'FLAG') {
              const meta = FLAG_UI_META[item.flagState ?? 'AMARELA'];
              return (
                <div
                  key={item.id}
                  className="px-2.5 py-2 rounded-lg border text-xs flex items-start gap-2"
                  style={{
                    backgroundColor: meta.bg,
                    borderColor: meta.border,
                    color: meta.text,
                  }}
                >
                  <Flag className="w-3.5 h-3.5 mt-0.5 shrink-0" />
                  <div className="min-w-0 flex-1 leading-snug">
                    <span className="font-display text-xs font-extrabold tracking-wider uppercase mr-1.5">
                      {meta.shortLabel}
                    </span>
                    <span className="font-medium text-white/90">{item.text}</span>
                  </div>
                  <span className="font-mono-num text-[11px] opacity-75 shrink-0">V{item.lap}</span>
                </div>
              );
            }

            if (item.kind === 'INCIDENT') {
              return (
                <div
                  key={item.id}
                  className="px-2.5 py-2 rounded-lg bg-red-500/12 border border-red-500/25 text-xs text-red-100 flex items-start gap-2"
                >
                  <AlertTriangle className="w-3.5 h-3.5 mt-0.5 shrink-0 text-red-400" />
                  <span className="leading-snug flex-1">{item.text}</span>
                  <span className="font-mono-num text-[11px] text-red-300/70 shrink-0">V{item.lap}</span>
                </div>
              );
            }

            if (item.kind === 'PIT' || item.kind === 'STRATEGY') {
              return (
                <div
                  key={item.id}
                  className="px-2.5 py-1.5 rounded-lg bg-white/[0.03] border border-white/[0.06] text-xs text-slate-200 flex items-start gap-2"
                >
                  <Wrench className="w-3.5 h-3.5 mt-0.5 shrink-0 text-slate-400" />
                  <span className="leading-snug flex-1">{item.text}</span>
                  <span className="font-mono-num text-[11px] text-slate-500 shrink-0">V{item.lap}</span>
                </div>
              );
            }

            return (
              <div key={item.id} className="px-2.5 py-1 text-xs text-slate-400 leading-snug flex items-start justify-between gap-2">
                <span>{item.text}</span>
                <span className="font-mono-num text-[11px] text-slate-600 shrink-0">V{item.lap}</span>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
};
