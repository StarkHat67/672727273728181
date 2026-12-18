import React, { useEffect, useRef, useState } from 'react';
import { Download, Share2, Sparkles } from 'lucide-react';
import { resolvePlayerLivery } from '../data/livery';
import { resolvePlayerLivery } from '../data/livery';
import { RaceCarState } from '../engine/raceEngine';
import { CareerState, CircuitData, HelmetConfig, RaceWeekendResult } from '../types/game';
import { HelmetSVG } from './HelmetSVG';

interface PodiumCeremonyProps {
  state: CareerState;
  circuit: CircuitData;
  result: RaceWeekendResult;
  finalOrder: RaceCarState[];
  accentColor: string;
  animationsEnabled: boolean;
  onContinue: () => void;
}

function formatTotalRaceTime(sec?: number): string {
  if (!sec || sec <= 0) return 'Tempo oficial';
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60);
  const s = (sec % 60).toFixed(3).padStart(6, '0');
  return h > 0 ? `${h}:${String(m).padStart(2, '0')}:${s}` : `${m}:${s}`;
}

function deriveHelmet(color: string, idx: number): HelmetConfig {
  const patterns: HelmetConfig['pattern'][] = ['stripes', 'arrow', 'halo', 'flame'];
  return {
    primary: color,
    secondary: '#FFFFFF',
    visor: '#0F172A',
    pattern: patterns[idx % patterns.length],
  };
}

const TrophySVG: React.FC<{ pos: number; size?: number }> = ({ pos, size = 56 }) => {
  const primary = pos === 1 ? '#FACC15' : pos === 2 ? '#E2E8F0' : '#FB923C';
  const shade = pos === 1 ? '#CA8A04' : pos === 2 ? '#94A3B8' : '#C2410C';
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" aria-hidden="true">
      <defs>
        <linearGradient id={`trophy-grad-${pos}`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor={primary} />
          <stop offset="100%" stopColor={shade} />
        </linearGradient>
      </defs>
      <path
        d="M16 14 H48 V24 C48 34 40 40 32 40 C24 40 16 34 16 24 Z"
        fill={`url(#trophy-grad-${pos})`}
      />
      <path
        d="M16 18 H10 C10 26 13 30 18 30 M48 18 H54 C54 26 51 30 46 30"
        fill="none"
        stroke={primary}
        strokeWidth="3.5"
        strokeLinecap="round"
      />
      <rect x="29" y="40" width="6" height="10" fill={shade} />
      <rect x="21" y="50" width="22" height="5" rx="2" fill={`url(#trophy-grad-${pos})`} />
      <rect x="18" y="55" width="28" height="4" rx="1.5" fill="#1E293B" stroke={primary} strokeWidth="1" />
      <text
        x="32"
        y="30"
        textAnchor="middle"
        fill="#0F172A"
        fontSize="13"
        fontWeight="800"
        fontFamily="Barlow Condensed, sans-serif"
      >
        {pos}
      </text>
    </svg>
  );
};

export const PodiumCeremony: React.FC<PodiumCeremonyProps> = ({
  state,
  circuit,
  result,
  finalOrder,
  accentColor,
  animationsEnabled,
  onContinue,
}) => {
  const confettiRef = useRef<HTMLCanvasElement | null>(null);
  const [shareNote, setShareNote] = useState<string>('');
  const [sharing, setSharing] = useState(false);

  const playerTeam = state.teams.find((t) =>
    t.drivers.includes(state.player.id)
  );
  const playerLivery = playerTeam ? resolvePlayerLivery(state.player, playerTeam) : null;
  const cardAccent = playerLivery?.primaryColor ?? accentColor;
  const playerLivery = playerTeam ? resolvePlayerLivery(state.player, playerTeam) : null;
  const cardAccent = playerLivery?.primaryColor ?? accentColor;

  // Respect both game setting and OS prefers-reduced-motion
  useEffect(() => {
    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (!animationsEnabled || prefersReduced) return;

    const canvas = confettiRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    canvas.width = canvas.offsetWidth;
    canvas.height = canvas.offsetHeight;

    const colors = [accentColor, '#FACC15', '#FFFFFF', '#38BDF8', '#FB923C'];
    const pieces = Array.from({ length: 70 }, () => ({
      x: Math.random() * canvas.width,
      y: Math.random() * -canvas.height,
      vx: (Math.random() - 0.5) * 2.2,
      vy: 1.8 + Math.random() * 2.8,
      size: 5 + Math.random() * 5,
      color: colors[Math.floor(Math.random() * colors.length)],
      rot: Math.random() * Math.PI * 2,
    }));

    let raf = 0;
    const draw = () => {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      pieces.forEach((p) => {
        p.x += p.vx;
        p.y += p.vy;
        p.rot += 0.05;
        if (p.y > canvas.height) {
          p.y = -10;
          p.x = Math.random() * canvas.width;
        }
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rot);
        ctx.fillStyle = p.color;
        ctx.fillRect(-p.size / 2, -p.size / 2, p.size, p.size * 0.6);
        ctx.restore();
      });
      raf = requestAnimationFrame(draw);
    };
    raf = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(raf);
  }, [animationsEnabled, accentColor]);

  // Build ordered podium steps: 2º (left), 1º (center), 3º (right)
  const podiumEntries = [2, 1, 3]
    .map((pos) => result.podium.find((p) => p.pos === pos))
    .filter((x): x is NonNullable<typeof x> => Boolean(x))
    .map((p) => {
      const isPlayer = p.driverId === state.player.id;
      const aiDriver = state.drivers.find((d) => d.id === p.driverId);
      const tObj = state.teams.find((t) => t.id === p.teamId);
      const car = finalOrder.find((c) => c.driverId === p.driverId);
      const displayColor = isPlayer && playerLivery ? playerLivery.primaryColor : p.color;
      const secondaryColor = isPlayer && playerLivery ? playerLivery.secondaryColor : tObj?.secondaryColor ?? '#FFFFFF';
      return {
        ...p,
        color: displayColor,
        secondaryColor,
        isPlayer,
        flag: isPlayer ? state.player.flag : aiDriver?.flag ?? '🏁',
        teamName: tObj?.shortName ?? 'Equipe',
        helmet: isPlayer ? state.player.helmet : deriveHelmet(p.color, p.pos),
        gapLabel:
          p.pos === 1
            ? formatTotalRaceTime(car?.totalTimeSec ?? result.totalTimeSec)
            : car && !car.dnf
              ? `+${car.gapToLeaderSec.toFixed(1)}s`
              : '',
      };
    });

  const handleShareCard = async () => {
    setSharing(true);
    setShareNote('');
    try {
      const canvas = document.createElement('canvas');
      canvas.width = 1080;
      canvas.height = 600;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      // Dark radial premium background
      ctx.fillStyle = '#08090C';
      ctx.fillRect(0, 0, canvas.width, canvas.height);

      const grad = ctx.createRadialGradient(540, 220, 40, 540, 260, 560);
      grad.addColorStop(0, `${cardAccent}66`);
      grad.addColorStop(1, 'rgba(8,9,12,0)');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, canvas.width, canvas.height);

      // Border card
      ctx.strokeStyle = 'rgba(255,255,255,0.16)';
      ctx.lineWidth = 3;
      ctx.strokeRect(36, 36, 1008, 528);

      // Accent top bar using player's livery primary + secondary stripe
      ctx.fillStyle = cardAccent;
      ctx.fillRect(36, 36, 1008, 12);
      if (playerLivery) {
        ctx.fillStyle = playerLivery.secondaryColor;
        ctx.fillRect(36, 48, 360, 5);
        // Subtle stylized car livery swatch at bottom right of card
        ctx.fillStyle = 'rgba(255,255,255,0.06)';
        ctx.fillRect(720, 200, 280, 96);
        ctx.fillStyle = playerLivery.primaryColor;
        ctx.beginPath();
        ctx.moveTo(742, 264);
        ctx.lineTo(820, 232);
        ctx.lineTo(956, 232);
        ctx.lineTo(978, 264);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = playerLivery.secondaryColor;
        ctx.fillRect(776, 246, 168, 7);
        ctx.fillStyle = '#0B0D12';
        ctx.beginPath();
        ctx.arc(782, 268, 14, 0, Math.PI * 2);
        ctx.arc(938, 268, 14, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = playerLivery.wheelColor;
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(782, 268, 9, 0, Math.PI * 2);
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(938, 268, 9, 0, Math.PI * 2);
        ctx.stroke();
        ctx.fillStyle = '#FFFFFF';
        ctx.font = '800 18px monospace';
        ctx.fillText(`#${playerLivery.carNumber} ${playerLivery.finish.toUpperCase()}`, 742, 224);
      }

      // Header
      ctx.fillStyle = '#94A3B8';
      ctx.font = '700 22px system-ui, sans-serif';
      ctx.fillText(`F1 APEX · ${result.tier} · TEMPORADA ${result.year}`, 76, 102);

      // Personal Sponsor badge (if signed)
      if (state.personalSponsor?.sponsor) {
        const sp = state.personalSponsor.sponsor;
        ctx.fillStyle = 'rgba(255,255,255,0.08)';
        ctx.fillRect(720, 74, 284, 52);
        ctx.fillStyle = sp.color;
        ctx.fillRect(730, 82, 36, 36);
        ctx.fillStyle = '#08090C';
        ctx.font = '900 18px system-ui, sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(sp.initials, 748, 107);
        ctx.textAlign = 'left';
        ctx.fillStyle = '#FFFFFF';
        ctx.font = '700 19px system-ui, sans-serif';
        ctx.fillText(sp.name.slice(0, 18), 780, 106);
      }

      // Position Hero
      ctx.fillStyle = result.finishPos === 1 ? '#FACC15' : '#FFFFFF';
      ctx.font = '900 132px system-ui, sans-serif';
      ctx.fillText(`P${result.finishPos}`, 76, 250);

      // Subtitle
      ctx.fillStyle = '#FFFFFF';
      ctx.font = '800 44px system-ui, sans-serif';
      ctx.fillText(`${state.player.name.toUpperCase()}`, 76, 315);

      ctx.fillStyle = '#CBD5E1';
      ctx.font = '600 28px system-ui, sans-serif';
      ctx.fillText(`${circuit.gpName} · ${circuit.name}`, 76, 365);

      // Metadata row
      const items = [
        ['EQUIPE', playerTeam?.name ?? 'Equipe'],
        ['TEMPO TOTAL', formatTotalRaceTime(result.totalTimeSec)],
        ['ANO / CAT.', `${result.year} · ${result.tier}`],
        ['LARGADA', `P${result.gridPos}`],
      ];
      items.forEach(([k, v], i) => {
        const x = 76 + i * 238;
        ctx.fillStyle = '#64748B';
        ctx.font = '700 17px system-ui, sans-serif';
        ctx.fillText(k, x, 455);
        ctx.fillStyle = '#FFFFFF';
        ctx.font = '700 24px monospace';
        ctx.fillText(v.slice(0, 18), x, 492);
      });

      const blob = await new Promise<Blob | null>((resolve) =>
        canvas.toBlob((b) => resolve(b), 'image/png')
      );
      if (!blob) return;

      const fileName = `f1_apex_p${result.finishPos}_${circuit.id}_${result.year}.png`;
      const file = new File([blob], fileName, { type: 'image/png' });

      if (
        typeof navigator !== 'undefined' &&
        typeof navigator.share === 'function' &&
        typeof navigator.canShare === 'function' &&
        navigator.canShare({ files: [file] })
      ) {
        await navigator.share({
          title: `F1 APEX — P${result.finishPos} no ${circuit.gpName}`,
          text: `Conquistei P${result.finishPos} no ${circuit.gpName} (${result.tier} ${result.year}) com a ${playerTeam?.shortName ?? ''}!`,
          files: [file],
        });
        setShareNote('Resultado compartilhado!');
      } else {
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = fileName;
        a.click();
        URL.revokeObjectURL(url);
        setShareNote('Imagem PNG baixada com sucesso!');
      }
    } catch {
      setShareNote('Compartilhamento cancelado ou indisponível.');
    } finally {
      setSharing(false);
    }
  };

  return (
    <div className="apex-hero-card p-5 sm:p-8 relative overflow-hidden">
      <canvas
        ref={confettiRef}
        className="absolute inset-0 w-full h-full pointer-events-none z-0"
      />

      <div className="relative z-10">
        <div className="text-center mb-6">
          <span
            className="text-xs font-bold uppercase tracking-widest"
            style={{ color: result.finishPos === 1 ? '#FACC15' : accentColor }}
          >
            Cerimônia de Pódio · {state.tier} {state.year}
          </span>
          <h3 className="font-display text-3xl sm:text-5xl font-extrabold text-white mt-1">
            {result.finishPos === 1
              ? 'Vitória no Alto do Pódio!'
              : `Pódio Conquistado — ${result.finishPos}º Lugar!`}
          </h3>
          <p className="text-sm text-slate-300 mt-1">
            {circuit.flag} {circuit.gpName} · {circuit.name}
          </p>
        </div>

        {/* Stepped Podium: 2º / 1º / 3º */}
        <div className="grid grid-cols-3 gap-2 sm:gap-4 items-end max-w-2xl mx-auto mb-7 pt-2">
          {podiumEntries.map((p) => {
            const stepHeight = p.pos === 1 ? 'min-h-[155px] sm:min-h-[185px]' : p.pos === 2 ? 'min-h-[120px] sm:min-h-[145px]' : 'min-h-[95px] sm:min-h-[115px]';
            const borderCls = p.pos === 1 ? 'border-amber-400/50' : p.pos === 2 ? 'border-slate-300/35' : 'border-orange-400/35';
            return (
              <div key={p.driverId} className="flex flex-col items-center">
                <div className="mb-2 flex flex-col items-center">
                  <TrophySVG pos={p.pos} size={p.pos === 1 ? 58 : 44} />
                  <div className="mt-1.5">
                    <HelmetSVG helmet={p.helmet} size={p.pos === 1 ? 48 : 38} />
                  </div>
                </div>

                <div
                  className={`w-full rounded-t-xl border-x border-t ${borderCls} ${stepHeight} px-2 sm:px-3 py-3 flex flex-col items-center justify-between text-center relative overflow-hidden`}
                  style={{
                    background: `linear-gradient(180deg, ${p.color}40 0%, rgba(15,19,28,0.92) 100%)`,
                  }}
                >
                  <div
                    className="absolute top-0 inset-x-0 h-1.5"
                    style={{
                      background: `linear-gradient(90deg, ${p.color} 0%, ${p.secondaryColor} 100%)`,
                    }}
                  />
                  <div>
                    <div className="font-display text-3xl sm:text-4xl font-extrabold text-white leading-none">
                      {p.pos}º
                    </div>
                    <div className="text-xs sm:text-sm font-bold text-white mt-1 line-clamp-2">
                      {p.flag} {p.name}
                    </div>
                    <div className="text-xs text-slate-300 mt-0.5 truncate max-w-full">
                      {p.teamName}
                    </div>
                  </div>
                  {p.gapLabel && (
                    <div className="text-xs font-mono-num text-slate-300 mt-2">
                      {p.gapLabel}
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>

        {shareNote && (
          <p className="text-center text-xs text-emerald-300 font-semibold mb-3">{shareNote}</p>
        )}

        <div className="flex flex-col sm:flex-row items-center justify-center gap-3">
          <button
            type="button"
            disabled={sharing}
            onClick={handleShareCard}
            className="w-full sm:w-auto min-h-[48px] px-6 rounded-lg bg-white/10 hover:bg-white/15 border border-white/20 text-white font-semibold text-sm flex items-center justify-center gap-2 active:scale-[0.97] cursor-pointer disabled:opacity-60"
          >
            {typeof navigator !== 'undefined' && typeof navigator.share === 'function' ? (
              <Share2 className="w-4 h-4" />
            ) : (
              <Download className="w-4 h-4" />
            )}
            {sharing ? 'Gerando imagem...' : 'Compartilhar resultado'}
          </button>

          <button
            type="button"
            onClick={onContinue}
            className="w-full sm:w-auto min-h-[48px] px-7 rounded-lg text-white font-semibold text-sm flex items-center justify-center gap-2 active:scale-[0.97] cursor-pointer"
            style={{ backgroundColor: accentColor }}
          >
            <Sparkles className="w-4 h-4" />
            Ver Resultados Completos
          </button>
        </div>
      </div>
    </div>
  );
};
