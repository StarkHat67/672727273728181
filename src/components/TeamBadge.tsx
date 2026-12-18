import React from 'react';
import { TeamData } from '../types/game';

interface TeamBadgeProps {
  team?: Pick<TeamData, 'abbr' | 'primaryColor' | 'secondaryColor' | 'logoUrl' | 'shortName'>;
  size?: 'sm' | 'md' | 'lg';
}

export const TeamBadge: React.FC<TeamBadgeProps> = ({ team, size = 'md' }) => {
  const dims =
    size === 'sm' ? 'w-7 h-7 text-xs' : size === 'lg' ? 'w-12 h-12 text-sm' : 'w-9 h-9 text-xs';

  if (!team) {
    return (
      <div className={`${dims} rounded-xl bg-white/10 flex items-center justify-center font-display font-bold text-white/70`}>
        F1
      </div>
    );
  }

  if (team.logoUrl) {
    return (
      <img
        src={team.logoUrl}
        alt={team.shortName}
        referrerPolicy="no-referrer"
        className={`${dims} rounded-xl object-contain bg-black/40 p-1 border border-white/10`}
      />
    );
  }

  return (
    <div
      className={`${dims} rounded-xl flex items-center justify-center relative overflow-hidden shrink-0 border border-white/15 shadow-sm`}
      style={{
        background: `linear-gradient(135deg, ${team.primaryColor}33 0%, #0D0F14 85%)`,
      }}
      title={team.shortName}
    >
      <svg viewBox="0 0 40 40" className="w-full h-full">
        <path
          d="M4 10 L26 6 L36 14 L32 32 L12 34 L4 26 Z"
          fill={team.primaryColor}
          fillOpacity="0.22"
          stroke={team.primaryColor}
          strokeWidth="2"
        />
        <path d="M8 29 L30 11" stroke={team.secondaryColor} strokeWidth="2.5" strokeLinecap="round" opacity="0.65" />
        <text
          x="20"
          y="24"
          textAnchor="middle"
          fill="#FFFFFF"
          fontSize="11.5"
          fontWeight="800"
          fontFamily="Barlow Condensed, sans-serif"
          letterSpacing="0.5"
        >
          {team.abbr}
        </text>
      </svg>
    </div>
  );
};
