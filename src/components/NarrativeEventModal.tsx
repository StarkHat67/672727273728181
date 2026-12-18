import React, { useMemo, useState } from 'react';
import { motion } from 'framer-motion';
import { AlertTriangle, CheckCircle2, Sparkles } from 'lucide-react';
import { evaluateEventOutcome } from '../engine/careerEngine';
import { CareerState, EventOption, NarrativeEvent } from '../types/game';

interface NarrativeEventModalProps {
  state: CareerState;
  event: NarrativeEvent;
  accentColor: string;
  onResolve: (option: EventOption) => void;
}

export const NarrativeEventModal: React.FC<NarrativeEventModalProps> = ({
  state,
  event,
  accentColor,
  onResolve,
}) => {
  const [selected, setSelected] = useState<EventOption | null>(null);

  const evaluation = useMemo(
    () => (selected ? evaluateEventOutcome(state, event, selected) : null),
    [state, event, selected]
  );

  return (
    <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-md flex items-center justify-center p-4">
      <motion.div
        role="dialog"
        aria-modal="true"
        aria-labelledby="narrative-event-title"
        initial={{ opacity: 0, scale: 0.96, y: 12 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        className="apex-hero-card p-5 sm:p-8 max-w-2xl w-full max-h-[90vh] overflow-y-auto"
      >
        <div className="flex items-center justify-between gap-3 mb-2">
          <span className="text-xs font-semibold uppercase tracking-wider" style={{ color: accentColor }}>
            {event.category}
          </span>
          <Sparkles className="w-4 h-4 text-slate-400" />
        </div>

        <h3 id="narrative-event-title" className="font-display text-3xl font-extrabold text-white mb-2">
          {event.title}
        </h3>
        <p className="text-sm text-slate-300 leading-relaxed mb-6">{event.description}</p>

        {!selected ? (
          <div className="space-y-3">
            {event.options.map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setSelected(opt)}
                className="w-full min-h-[48px] p-4 rounded-xl bg-white/[0.04] hover:bg-white/[0.09] active:scale-[0.98] border border-white/10 hover:border-white/25 text-left transition-all cursor-pointer"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-sm font-semibold text-white">{opt.label}</span>
                  <span
                    className={`text-xs font-semibold ${
                      opt.riskTag === 'Alto Risco' ? 'text-amber-300' : 'text-slate-300'
                    }`}
                  >
                    {opt.riskTag}
                  </span>
                </div>
                <p className="text-xs text-slate-300 mt-1">{opt.rewardHint}</p>
              </button>
            ))}
          </div>
        ) : (
          <motion.div
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            className="p-5 rounded-xl bg-white/[0.05] border border-white/15"
          >
            <div
              className={`flex items-center gap-2 text-xs font-bold uppercase mb-2 ${
                evaluation?.backfired ? 'text-amber-400' : 'text-emerald-400'
              }`}
            >
              {evaluation?.backfired ? (
                <AlertTriangle className="w-4 h-4" />
              ) : (
                <CheckCircle2 className="w-4 h-4" />
              )}
              {evaluation?.backfired ? 'Aposta de Alto Risco Saiu Pela Culatra' : 'Consequência'}
            </div>
            <p className="text-sm text-white leading-relaxed mb-4">{selected.outcomeText}</p>
            {evaluation?.backfired && (
              <div className="mb-4 px-3.5 py-2.5 rounded-lg bg-amber-500/15 border border-amber-500/35 text-xs text-amber-200">
                A escolha de alto risco sofreu contratempos nos bastidores: os ganhos positivos foram reduzidos para 40%
                do previsto.
              </div>
            )}
            <button
              type="button"
              onClick={() => onResolve(selected)}
              className="min-h-[48px] w-full sm:w-auto px-6 py-3 rounded-lg text-white text-sm font-semibold active:scale-[0.97] active:opacity-90 transition-all cursor-pointer"
              style={{ backgroundColor: accentColor }}
            >
              Continuar Carreira
            </button>
          </motion.div>
        )}
      </motion.div>
    </div>
  );
};
