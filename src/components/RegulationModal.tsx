import React from 'react';
import { ArrowDownRight, ArrowUpRight, Sparkles } from 'lucide-react';
import { RegulationSummary } from '../types/game';

interface RegulationModalProps {
  regulation: RegulationSummary;
  accentColor: string;
  onDismiss: () => void;
}

export const RegulationModal: React.FC<RegulationModalProps> = ({
  regulation,
  accentColor,
  onDismiss,
}) => {
  return (
    <div
      className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4"
      onClick={onDismiss}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="regulation-modal-title"
        className="apex-hero-card max-w-2xl w-full p-5 sm:p-7 max-h-[90vh] overflow-y-auto"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="apex-checkered-bar h-2 -mx-5 -mt-5 sm:-mx-7 sm:-mt-7 mb-5 opacity-70" />

        <div className="flex items-center gap-2 text-xs font-medium" style={{ color: accentColor }}>
          <Sparkles className="w-4 h-4" />
          {regulation.kind === 'directive'
            ? `Diretiva Técnica F1 · ${regulation.year}`
            : `Nova Era Técnica F1 · ${regulation.year}`}
        </div>
        <h2
          id="regulation-modal-title"
          className="font-display text-3xl sm:text-4xl font-extrabold text-white mt-1"
        >
          {regulation.title}
        </h2>
        <p className="text-sm text-slate-300 mt-2 leading-relaxed">{regulation.summary}</p>
        {regulation.triggerReason && (
          <p className="text-xs text-slate-400 mt-1.5 italic">Contexto: {regulation.triggerReason}</p>
        )}

        <div className="mt-4 px-4 py-3 rounded-xl bg-white/[0.06] border border-white/15 text-sm font-mono-num font-bold text-white">
          Impacto na Pista: {regulation.effectLine}
        </div>

        {(regulation.endedDominanceOf || regulation.midfieldRise) && (
          <div className="flex flex-wrap gap-2 mt-3">
            {regulation.endedDominanceOf && (
              <span className="text-xs font-bold px-3 py-1.5 rounded-lg bg-rose-500/15 border border-rose-400/35 text-rose-200">
                Ciclo dominante abalado: {regulation.endedDominanceOf}
              </span>
            )}
            {regulation.midfieldRise && (
              <span className="text-xs font-bold px-3 py-1.5 rounded-lg bg-emerald-500/15 border border-emerald-400/35 text-emerald-200">
                Ascensão do pelotão intermediário: {regulation.midfieldRise}
              </span>
            )}
          </div>
        )}

        {/* Winners & Losers */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mt-4">
          <div className="p-3.5 rounded-xl bg-emerald-500/10 border border-emerald-500/30">
            <span className="text-xs font-medium text-emerald-300 flex items-center gap-1 mb-1">
              <ArrowUpRight className="w-4 h-4" />
              Vencedores
            </span>
            <p className="text-sm font-semibold text-white">
              {regulation.winners.length > 0 ? regulation.winners.join(' · ') : 'Equipes em ascensão'}
            </p>
          </div>

          <div className="p-3.5 rounded-xl bg-white/[0.08] border border-white/20">
            <span className="text-xs font-medium text-red-300 flex items-center gap-1 mb-1">
              <ArrowDownRight className="w-4 h-4" />
              Perdedores
            </span>
            <p className="text-sm font-semibold text-white">
              {regulation.losers.length > 0 ? regulation.losers.join(' · ') : 'Equipes impactadas'}
            </p>
          </div>
        </div>

        {/* Most Affected Teams Before / After */}
        <div className="mt-5">
          <h3 className="text-xs text-slate-400 font-medium mb-3">
            Equipes Mais Afetadas (Antes → Depois)
          </h3>
          <div className="space-y-3">
            {regulation.topShifts.map((sh) => {
              const positive = sh.delta >= 0;
              return (
                <div key={sh.teamId} className="p-3.5 rounded-xl bg-white/[0.04] border border-white/10">
                  <div className="flex items-center justify-between gap-2 mb-1.5">
                    <div className="flex items-center gap-2 min-w-0">
                      <span
                        className="w-2.5 h-2.5 rounded-full shrink-0"
                        style={{ backgroundColor: sh.teamColor }}
                      />
                      <span className="text-sm font-bold text-white truncate">{sh.teamName}</span>
                      {sh.adaptationScore !== undefined && (
                        <span className="text-[10px] font-mono-num text-slate-400 hidden sm:inline">
                          Adaptação {sh.adaptationScore}%
                        </span>
                      )}
                    </div>
                    <div className="flex items-center gap-2 shrink-0 font-mono-num text-sm">
                      <span className="text-slate-400">{sh.beforeRating}</span>
                      <span className="text-slate-500">→</span>
                      <span className="font-bold text-white">{sh.afterRating}</span>
                      <span
                        className={`text-xs font-bold px-2 py-0.5 rounded-full ${
                          positive
                            ? 'bg-emerald-500/20 text-emerald-300'
                            : 'bg-white/[0.08] text-red-300'
                        }`}
                      >
                        {positive ? `+${sh.delta}` : sh.delta}
                      </span>
                    </div>
                  </div>
                  <div className="space-y-1">
                    <div className="h-1.5 rounded-full bg-white/10 overflow-hidden">
                      <div
                        className="h-full rounded-full bg-slate-400/70"
                        style={{ width: `${Math.min(100, sh.beforeRating)}%` }}
                      />
                    </div>
                    <div className="h-1.5 rounded-full bg-white/10 overflow-hidden">
                      <div
                        className="h-full rounded-full"
                        style={{
                          width: `${Math.min(100, sh.afterRating)}%`,
                          backgroundColor: positive ? '#10B981' : '#F43F5E',
                        }}
                      />
                    </div>
                  </div>
                  {sh.reason && (
                    <p className="text-[11px] text-slate-300 mt-2 leading-snug">{sh.reason}</p>
                  )}
                </div>
              );
            })}
          </div>
        </div>

        <button
          type="button"
          onClick={onDismiss}
          className="mt-6 w-full min-h-[48px] px-6 py-3 rounded-lg text-white font-bold text-sm active:scale-[0.97] cursor-pointer"
          style={{ backgroundColor: accentColor }}
        >
          Entendi — Bora pra Pista!
        </button>
      </div>
    </div>
  );
};
