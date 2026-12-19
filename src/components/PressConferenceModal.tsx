import React, { useMemo, useState } from 'react';
import { ArrowLeft, CheckCircle2, Mic } from 'lucide-react';
import { pickPressQuestions, PressContext, PressOption, PressTone } from '../data/paddockImmersion';

export interface PressDeltas {
  moral: number;
  popularidade: number;
  relacaoEquipe: number;
  rivalDelta?: number;
}

interface PressConferenceModalProps {
  context: PressContext;
  accentColor: string;
  onFinish: (deltas: PressDeltas, skipped: boolean) => void;
}

const TONE_META: Record<PressTone, { label: string; cls: string }> = {
  humilde: { label: 'Humilde', cls: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30' },
  confiante: { label: 'Confiante', cls: 'bg-white/[0.08] text-slate-200 border-white/20' },
  polêmico: { label: 'Polêmico', cls: 'bg-white/[0.08] text-white border-white/20' },
};

const fmtDelta = (val: number) => (val > 0 ? `+${val}` : `${val}`);

const DeltaChip: React.FC<{ label: string; val: number }> = ({ label, val }) => {
  if (val === 0) return null;
  const positive = val > 0;
  return (
    <span
      className={`text-xs font-mono-num font-semibold px-2.5 py-1 rounded-md border ${
        positive
          ? 'bg-emerald-500/10 text-emerald-300 border-emerald-500/25'
          : 'bg-red-500/10 text-red-300 border-red-500/25'
      }`}
    >
      {label} {fmtDelta(val)}
    </span>
  );
};

export const PressConferenceModal: React.FC<PressConferenceModalProps> = ({
  context,
  accentColor,
  onFinish,
}) => {
  const question = useMemo(() => pickPressQuestions(context)[0], [context]);
  const [chosen, setChosen] = useState<PressOption | null>(null);

  const deltas: PressDeltas = chosen
    ? {
        moral: chosen.moral,
        popularidade: chosen.popularidade,
        relacaoEquipe: chosen.relacaoEquipe,
        rivalDelta: chosen.rivalDelta ?? 0,
      }
    : { moral: 0, popularidade: 0, relacaoEquipe: 0, rivalDelta: 0 };

  return (
    <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-3 sm:p-4 overflow-y-auto">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="press-modal-title"
        className="apex-hero-card p-5 sm:p-6 max-w-xl w-full my-auto space-y-4"
      >
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <div className="flex items-center gap-2 text-xs font-medium" style={{ color: accentColor }}>
              <Mic className="w-4 h-4 shrink-0" />
              <span>Coletiva · {context.gpName}</span>
            </div>
            <h3 id="press-modal-title" className="font-display text-2xl sm:text-3xl font-extrabold text-white mt-0.5">
              {chosen ? 'Repercussão no Paddock' : 'Pergunta Única'}
            </h3>
          </div>

          <button
            type="button"
            onClick={() => onFinish(chosen ? deltas : { moral: 0, popularidade: 0, relacaoEquipe: 0 }, !chosen)}
            className="min-h-[44px] px-3.5 rounded-lg bg-white/10 hover:bg-white/15 active:scale-[0.97] text-xs font-semibold text-white flex items-center gap-1.5 shrink-0 cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            Voltar ao paddock
          </button>
        </div>

        {!chosen && question ? (
          <div className="space-y-3">
            <div className="p-4 rounded-xl bg-black/35 border border-white/10">
              <div className="text-xs text-slate-400 font-semibold mb-1.5">
                {question.reporter} · {question.outlet}
              </div>
              <p className="text-base sm:text-lg font-semibold text-white leading-snug">
                “{question.question}”
              </p>
            </div>

            <div className="space-y-2.5">
              {question.options.map((opt) => {
                const meta = TONE_META[opt.tone];
                return (
                  <button
                    key={opt.tone}
                    type="button"
                    onClick={() => setChosen(opt)}
                    className="w-full min-h-[60px] p-3.5 rounded-xl bg-white/[0.04] hover:bg-white/[0.1] active:scale-[0.98] border border-white/12 text-left transition-all cursor-pointer"
                  >
                    <div className="flex items-center gap-2 mb-1">
                      <span className={`text-xs font-bold uppercase px-2 py-0.5 rounded-md border ${meta.cls}`}>
                        {meta.label}
                      </span>
                    </div>
                    <p className="text-sm text-white leading-snug">“{opt.label}”</p>
                  </button>
                );
              })}
            </div>
          </div>
        ) : (
          <div className="space-y-4">
            <div className="p-4 rounded-xl bg-black/35 border border-white/10 space-y-3 text-center">
              <CheckCircle2 className="w-8 h-8 mx-auto text-emerald-400" />
              <p className="text-sm text-slate-200 leading-relaxed">
                {chosen?.responsePreview ?? 'Sua resposta repercutiu imediatamente no paddock.'}
              </p>
              <div className="flex flex-wrap justify-center gap-2 pt-1">
                <DeltaChip label="Moral" val={deltas.moral} />
                <DeltaChip label="Popularidade" val={deltas.popularidade} />
                <DeltaChip label="Equipe" val={deltas.relacaoEquipe} />
                {deltas.rivalDelta ? <DeltaChip label="Rivalidade" val={deltas.rivalDelta} /> : null}
              </div>
              {chosen && (
                <p className="text-xs text-slate-400">
                  Postura: {TONE_META[chosen.tone].label}
                </p>
              )}
            </div>

            <button
              type="button"
              onClick={() => onFinish(deltas, false)}
              className="w-full min-h-[48px] px-5 rounded-lg text-white font-semibold text-sm active:scale-[0.97] cursor-pointer"
              style={{ backgroundColor: accentColor }}
            >
              Voltar ao paddock
            </button>
          </div>
        )}
      </div>
    </div>
  );
};
