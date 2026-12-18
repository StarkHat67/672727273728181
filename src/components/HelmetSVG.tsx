import React, { useId } from 'react';
import { HelmetConfig } from '../types/game';

interface HelmetSVGProps {
  helmet: HelmetConfig;
  number?: number;
  size?: number;
  className?: string;
}

export const HelmetSVG: React.FC<HelmetSVGProps> = ({ helmet, number, size = 76, className = '' }) => {
  const uid = useId().replace(/:/g, '');
  const helmGradId = `helmGrad_${uid}`;
  const visorGradId = `visorGrad_${uid}`;
  const clipId = `helmClip_${uid}`;

  const visorStyle = helmet.visorStyle ?? 'espelhada';
  const displayNumber = number ?? helmet.number;

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 120 120"
      className={className}
      aria-label="Capacete do piloto"
    >
      <defs>
        <clipPath id={clipId}>
          <path d="M20 70 C20 35, 42 18, 68 18 C92 18, 104 38, 102 64 C101 82, 95 95, 76 98 L32 98 C22 96, 19 82, 20 70 Z" />
        </clipPath>
        <linearGradient id={helmGradId} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor={helmet.primary} />
          <stop offset="72%" stopColor={helmet.primary} />
          <stop offset="100%" stopColor="#12141B" />
        </linearGradient>
        {visorStyle === 'transparente' ? (
          <linearGradient id={visorGradId} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor={helmet.visor} stopOpacity="0.28" />
            <stop offset="50%" stopColor="#E0F2FE" stopOpacity="0.18" />
            <stop offset="100%" stopColor="#0F172A" stopOpacity="0.45" />
          </linearGradient>
        ) : visorStyle === 'fume' ? (
          <linearGradient id={visorGradId} x1="0" y1="0" x2="0.8" y2="1">
            <stop offset="0%" stopColor="#1E293B" />
            <stop offset="55%" stopColor="#090B10" />
            <stop offset="100%" stopColor="#020617" />
          </linearGradient>
        ) : (
          <linearGradient id={visorGradId} x1="0" y1="0" x2="1" y2="0.25">
            <stop offset="0%" stopColor="#090B10" />
            <stop offset="28%" stopColor={helmet.visor} />
            <stop offset="52%" stopColor="#FFFFFF" stopOpacity="0.85" />
            <stop offset="74%" stopColor={helmet.visor} />
            <stop offset="100%" stopColor="#090B10" />
          </linearGradient>
        )}
      </defs>

      {/* Shell */}
      <path
        d="M20 70 C20 35, 42 18, 68 18 C92 18, 104 38, 102 64 C101 82, 95 95, 76 98 L32 98 C22 96, 19 82, 20 70 Z"
        fill={`url(#${helmGradId})`}
        stroke="rgba(255,255,255,0.22)"
        strokeWidth="2"
      />

      {/* Pattern clipped cleanly to helmet shell */}
      <g clipPath={`url(#${clipId})`}>
        {helmet.pattern === 'stripes' && (
          <g>
            <path d="M18 52 Q58 32 104 42" stroke={helmet.secondary} strokeWidth="7" fill="none" strokeLinecap="round" />
            <path d="M18 63 Q58 44 104 52" stroke="#FFFFFF" strokeWidth="2.5" fill="none" opacity="0.88" />
          </g>
        )}
        {helmet.pattern === 'half' && (
          <g>
            <rect x="14" y="14" width="96" height="44" fill={helmet.secondary} opacity="0.92" />
            <path d="M16 58 L106 58" stroke="#FFFFFF" strokeWidth="2.5" opacity="0.85" />
          </g>
        )}
        {helmet.pattern === 'geometric' && (
          <g>
            <polygon points="18,48 56,16 74,16 32,68" fill={helmet.secondary} opacity="0.92" />
            <polygon points="44,68 82,22 98,28 58,76" fill="#FFFFFF" opacity="0.22" />
            <polygon points="18,76 48,46 66,48 28,96" fill={helmet.secondary} opacity="0.72" />
          </g>
        )}
        {helmet.pattern === 'arrow' && (
          <path
            d="M25 60 L58 42 L95 45 L62 62 Z"
            fill={helmet.secondary}
            opacity="0.92"
          />
        )}
        {helmet.pattern === 'halo' && (
          <path
            d="M35 28 C58 22, 85 30, 94 50"
            stroke={helmet.secondary}
            strokeWidth="8"
            fill="none"
            strokeLinecap="round"
          />
        )}
        {helmet.pattern === 'flame' && (
          <g>
            <path
              d="M16 78 Q42 46 66 56 Q80 42 104 38 L94 58 Q64 74 28 86 Z"
              fill={helmet.secondary}
              opacity="0.94"
            />
            <path
              d="M22 82 Q48 58 72 60 Q82 52 96 48"
              stroke="#FFFFFF"
              strokeWidth="2"
              fill="none"
              opacity="0.55"
            />
          </g>
        )}
        {/* Top subtle gloss highlight */}
        <path
          d="M32 30 C48 20, 74 21, 88 34"
          stroke="rgba(255,255,255,0.28)"
          strokeWidth="3"
          fill="none"
          strokeLinecap="round"
        />
      </g>

      {/* Interior shadow when visor is transparent */}
      {visorStyle === 'transparente' && (
        <path
          d="M54 50 L99 48 C102 58, 101 68, 95 72 L56 71 C50 68, 49 54, 54 50 Z"
          fill="rgba(8,10,14,0.45)"
        />
      )}

      {/* Visor */}
      <path
        d="M54 50 L99 48 C102 58, 101 68, 95 72 L56 71 C50 68, 49 54, 54 50 Z"
        fill={`url(#${visorGradId})`}
        stroke={visorStyle === 'espelhada' ? 'rgba(255,255,255,0.55)' : 'rgba(255,255,255,0.32)'}
        strokeWidth="1.5"
      />
      {/* Visor glare */}
      <path
        d="M60 54 L88 53"
        stroke={visorStyle === 'fume' ? 'rgba(255,255,255,0.28)' : 'rgba(255,255,255,0.68)'}
        strokeWidth={visorStyle === 'espelhada' ? 2.6 : 1.8}
        strokeLinecap="round"
      />
      {visorStyle === 'espelhada' && (
        <path d="M62 60 L80 59" stroke="rgba(255,255,255,0.38)" strokeWidth="1.4" strokeLinecap="round" />
      )}

      {/* Chin vent */}
      <rect x="78" y="80" width="14" height="5" rx="2" fill="rgba(255,255,255,0.22)" />

      {/* Number */}
      {displayNumber !== undefined && (
        <text
          x="39"
          y="87"
          fill="#FFFFFF"
          fontSize="16"
          fontWeight="800"
          fontFamily="Barlow Condensed, sans-serif"
          opacity="0.95"
          stroke="rgba(0,0,0,0.45)"
          strokeWidth="0.6"
          paintOrder="stroke"
        >
          {displayNumber}
        </text>
      )}
    </svg>
  );
};
