import React, { useMemo, useState } from 'react';
import { Mic, SkipForward, CheckCircle2 } from 'lucide-react';
import { pickPressQuestions, PressContext, PressOption, PressTone } from '../data/paddockImmersion';

export interface PressDeltas {
  moral: number;
  popularidade: number;
  relacaoEquipe: number;
}

interface PressConferenceModalProps {
  context: PressContext;
  accentColor: string;
  onFinish: (deltas: PressDeltas, skipped: boolean) => void;
}

const TONE_META: Record<PressTone, { label: string; cls: string }> = {
  humilde: { label: 'Humilde', cls: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30' },
  confiante: { label: 'Confiante', cls: 'bg-sky-500/15 text-sky-300 border-sky-500/30' },
  polêmico: { label: 'Polêmico', cls: 'bg-amber-500/15 text-amber-300 border-amber-500/30' },
};

const fmtDelta = (val: number) => (val > 0 ? `+${val}` : `${val}`);

const DeltaChip: React.FC<{ label: string; val: number }> = ({ label, val }) => {
  if (val === 0) return null;
  const positive = val > 0;
  return (
    <span
      className={`text-xs font-mono-num font-semibold px-2 py-0.5 rounded-md border ${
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
  const questions = useMemo(() => pickPressQuestions(context), [context]);
  const [step, setStep] = useState(0);
  const [totals, setTotals] = useState<PressDeltas>({ moral: 0, popularidade: 0, relacaoEquipe: 0 });
  const [selectedTones, setSelectedTones] = useState<PressTone[]>([]);

  const isDone = step >= questions.length;
  const currentQ = questions[step];

  const handleChoose = (opt: PressOption) => {
    const nextTotals = {
      moral: totals.moral + opt.moral,
      popularidade: totals.popularidade + opt.popularidade,
      relacaoEquipe: totals.relacaoEquipe + opt.relacaoEquipe,
    };
    setTotals(nextTotals);
    setSelectedTones((prev) => [...prev, opt.tone]);
    setStep((s) => s + 1);
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-3 sm:p-4 overflow-y-auto">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="press-modal-title"
        className="apex-hero-card p-5 sm:p-6 max-w-xl w-full my-auto"
      >
        <div className="flex items-start justify-between gap-3 mb-4">
          <div className="min-w-0">
            <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider" style={{ color: accentColor }}>
              <Mic className="w-4 h-4 shrink-0" />
              <span>Coletiva de Imprensa · {context.gpName}</span>
            </div>
            <h3 id="press-modal-title" className="font-display text-2xl sm:text-3xl font-extrabold text-white mt-0.5">
              {isDone ? 'Resumo da Coletiva' : `Pergunta ${step + 1} de ${questions.length}`}
            </h3>
          </div>

          {!isDone && (
            <button
              type="button"
              onClick={() => onFinish({ moral: 0, popularidade: 0, relacaoEquipe: 0 }, true)}
              className="min-h-[44px] px-3.5 rounded-lg bg-white/10 hover:bg-white/15 active:scale-[0.97] text-xs font-semibold text-slate-200 flex items-center gap-1.5 shrink-0 cursor-pointer"
            >
              <SkipForward className="w-3.5 h-3.5" />
              Pular coletiva
            </button>
          )}
        </div>

        {/* Progress bars */}
        <div className="grid grid-cols-3 gap-1.5 mb-5">
          {questions.map((q, idx) => (
            <div
              key={q.id}
              className="h-1.5 rounded-full bg-white/10 overflow-hidden"
            >
              <div
                className="h-full transition-all duration-300"
                style={{
                  width: idx < step ? '100%' : idx === step ? '50%' : '0%',
                  backgroundColor: accentColor,
                }}
              />
            </div>
          ))}
        </div>

        {!isDone && currentQ ? (
          <div>
            <div className="p-4 rounded-xl bg-black/35 border border-white/10 mb-4">
              <div className="text-xs text-slate-400 font-semibold mb-1.5">
                {currentQ.reporter} · {currentQ.outlet}
              </div>
              <p className="text-base sm:text-lg font-semibold text-white leading-snug">
                “{currentQ.question}”
              </p>
            </div>

            <div className="space-y-2.5">
              {currentQ.options.map((opt) => {
                const meta = TONE_META[opt.tone];
                return (
                  <button
                    key={opt.tone}
                    type="button"
                    onClick={() => handleChoose(opt)}
                    className="w-full min-h-[64px] p-3.5 rounded-xl bg-white/[0.04] hover:bg-white/[0.1] active:scale-[0.98] border border-white/12 text-left transition-all cursor-pointer"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2 mb-1.5">
                      <span className={`text-xs font-bold uppercase px-2 py-0.5 rounded-md border ${meta.cls}`}>
                        {meta.label}
                      </span>
                      <div className="flex flex-wrap gap-1.5">
                        <DeltaChip label="Moral" val={opt.moral} />
                        <DeltaChip label="Pop." val={opt.popularidade} />
                        <DeltaChip label="Equipe" val={opt.relacaoEquipe} />
                      </div>
                    </div>
                    <p className="text-sm text-white leading-snug">“{opt.label}”</p>
                    <p className="text-xs text-slate-400 mt-1">{opt.responsePreview}</p>
                  </button>
                );
              })}
            </div>
          </div>
        ) : (
          <div className="space-y-5">
            <div className="p-4 rounded-xl bg-black/35 border border-white/10 text-center">
              <CheckCircle2 className="w-8 h-8 mx-auto mb-2 text-emerald-400" />
              <p className="text-sm text-slate-300 mb-3">
                Suas declarações repercutiram imediatamente no paddock e nas redes sociais.
              </p>
              <div className="flex flex-wrap justify-center gap-2">
                <DeltaChip label="Moral" val={totals.moral} />
                <DeltaChip label="Popularidade" val={totals.popularidade} />
                <DeltaChip label="Relação Equipe" val={totals.relacaoEquipe} />
              </div>
              {selectedTones.length > 0 && (
                <p className="text-xs text-slate-400 mt-3">
                  Postura adotada: {selectedTones.map((t) => TONE_META[t].label).join(' · ')}
                </p>
              )}
            </div>

            <button
              type="button"
              onClick={() => onFinish(totals, false)}
              className="w-full min-h-[48px] px-5 rounded-lg text-white font-semibold text-sm active:scale-[0.97] cursor-pointer"
              style={{ backgroundColor: accentColor }}
            >
              Continuar para o Paddock
            </button>
          </div>
        )}
      </div>
    </div>
  );
};
