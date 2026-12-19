import React from 'react';
import { AlertTriangle, Flag, Radio, Wrench } from 'lucide-react';
import {
  BROADCAST_COMPOUND_META,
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
  { id: 'INCIDENTS', label: 'Incidentes' },
  { id: 'PITS', label: 'Boxes' },
];

export const RaceFeedAndPits: React.FC<RaceFeedAndPitsProps> = ({
  feed,
  pitLog,
  filter,
  onFilterChange,
  hasPitStop,
  maxHeightClass = 'h-[235px]',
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

  return (
    <div className={`bg-[#0D1017] border border-white/[0.09] rounded-xl overflow-hidden flex flex-col ${maxHeightClass}`}>
      <div className="px-3.5 py-2 border-b border-white/[0.08] bg-[#121621] flex items-center justify-between gap-2">
        <span className="font-display text-base font-bold text-white whitespace-nowrap">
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
                className={`min-h-[30px] px-2 rounded-md text-xs font-semibold cursor-pointer whitespace-nowrap ${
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

      <div className="flex-1 overflow-y-auto px-3 py-2 space-y-1.5">
        {filter === 'PITS' ? (
          pitLog.length === 0 ? (
            <div className="h-full flex items-center justify-center text-xs text-slate-500">
              Nenhum pit stop realizado ainda.
            </div>
          ) : (
            <div className="divide-y divide-white/[0.06]">
              {pitLog.map((entry) => {
                const toMeta = BROADCAST_COMPOUND_META[entry.toCompound];
                const fromMeta = entry.fromCompound ? BROADCAST_COMPOUND_META[entry.fromCompound] : undefined;
                return (
                  <div
                    key={entry.id}
                    className={`py-2 flex items-center justify-between gap-2 text-xs ${
                      entry.isPlayer ? 'text-white' : 'text-slate-300'
                    }`}
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="font-mono-num text-slate-500 w-7 shrink-0">
                        V{entry.lap}
                      </span>
                      <span
                        className="w-1 h-4 rounded-sm shrink-0"
                        style={{ backgroundColor: entry.teamColor }}
                      />
                      <span className="font-display text-sm font-bold text-white whitespace-nowrap">
                        {entry.abbr}
                      </span>
                      <span className="text-slate-500 truncate hidden sm:inline">
                        {entry.callLabel ?? `${entry.pitCount}ª parada`}
                      </span>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0 font-mono-num">
                      {fromMeta && (
                        <>
                          <span
                            className="w-4 h-4 rounded-full flex items-center justify-center text-[10px] font-bold"
                            style={{ backgroundColor: fromMeta.color, color: fromMeta.textColor }}
                          >
                            {fromMeta.short}
                          </span>
                          <span className="text-slate-500">→</span>
                        </>
                      )}
                      <span
                        className="w-4 h-4 rounded-full flex items-center justify-center text-[10px] font-bold"
                        style={{ backgroundColor: toMeta.color, color: toMeta.textColor }}
                      >
                        {toMeta.short}
                      </span>
                    </div>
                  </div>
                );
              })}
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
              return (
                <div
                  key={item.id}
                  className={`px-3 py-2 rounded-lg border ${
                    isPilot
                      ? 'bg-white/[0.08] border-white/[0.16] ml-4'
                      : isUrgent
                        ? 'bg-amber-500/10 border-amber-400/35 mr-2'
                        : 'bg-white/[0.04] border-white/[0.08] mr-2'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2 mb-0.5">
                    <div className="flex items-center gap-1.5 min-w-0">
                      <Radio
                        className={`w-3.5 h-3.5 shrink-0 ${
                          isUrgent ? 'text-amber-300' : 'text-slate-300'
                        }`}
                      />
                      <span className="font-display text-sm font-bold text-white uppercase tracking-wide truncate">
                        {isPilot ? `Você · ${item.sender ?? 'PIL'}` : `Rádio · ${item.sender ?? 'Equipe'}`}
                      </span>
                    </div>
                    <span className="font-mono-num text-[11px] text-slate-500 shrink-0">
                      V{item.lap}
                    </span>
                  </div>
                  <p className="text-xs text-slate-200 leading-snug italic">
                    “{item.text}”
                  </p>
                </div>
              );
            }

            if (item.kind === 'FLAG') {
              const flagColor =
                item.flagState === 'VERMELHA'
                  ? 'text-red-300 bg-red-600/18 border-red-500/35'
                  : item.flagState === 'VERDE'
                    ? 'text-emerald-300 bg-emerald-500/12 border-emerald-500/30'
                    : 'text-amber-200 bg-amber-500/14 border-amber-400/35';
              return (
                <div
                  key={item.id}
                  className={`px-2.5 py-1.5 rounded-lg border text-xs flex items-start gap-2 ${flagColor}`}
                >
                  <Flag className="w-3.5 h-3.5 mt-0.5 shrink-0" />
                  <span className="leading-snug font-medium">{item.text}</span>
                </div>
              );
            }

            if (item.kind === 'INCIDENT') {
              return (
                <div
                  key={item.id}
                  className="px-2.5 py-1.5 rounded-lg bg-red-500/10 border border-red-500/20 text-xs text-red-200 flex items-start gap-2"
                >
                  <AlertTriangle className="w-3.5 h-3.5 mt-0.5 shrink-0 text-red-400" />
                  <span className="leading-snug">{item.text}</span>
                </div>
              );
            }

            if (item.kind === 'PIT' || item.kind === 'STRATEGY') {
              return (
                <div
                  key={item.id}
                  className="px-2.5 py-1.5 rounded-lg bg-white/[0.025] text-xs text-slate-200 flex items-start gap-2"
                >
                  <Wrench className="w-3.5 h-3.5 mt-0.5 shrink-0 text-slate-400" />
                  <span className="leading-snug">{item.text}</span>
                </div>
              );
            }

            return (
              <div key={item.id} className="px-2.5 py-1 text-xs text-slate-400 leading-snug">
                {item.text}
              </div>
            );
          })
        )}
      </div>
    </div>
  );
};
