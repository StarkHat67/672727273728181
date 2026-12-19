import type { FlagState, TireCompound } from '../../types/game';
import type { RaceCarState } from '../../engine/raceEngine';

export const BROADCAST_COMPOUND_META: Record<
  TireCompound,
  { short: string; label: string; color: string; textColor: string }
> = {
  MACIO: { short: 'S', label: 'Macio', color: '#EF4444', textColor: '#FFFFFF' },
  MEDIO: { short: 'M', label: 'Médio', color: '#FACC15', textColor: '#0A0C10' },
  DURO: { short: 'H', label: 'Duro', color: '#F1F5F9', textColor: '#0A0C10' },
  INTER: { short: 'I', label: 'Intermediário', color: '#10B981', textColor: '#052E16' },
  CHUVA: { short: 'W', label: 'Chuva', color: '#38BDF8', textColor: '#082F49' },
};

export type TowerMode = 'GAP' | 'INT' | 'VOLTAS' | 'PNEUS' | 'BOX';

export type MobileBroadcastTab = 'LIVE' | 'TOWER' | 'CHARTS' | 'FEED';

export type FeedFilter = 'ALL' | 'RADIO' | 'INCIDENTS' | 'PITS';

export interface LapTimesRecord {
  lap: number;
  times: Record<string, number>;
}

export interface PitLogEntry {
  id: string;
  lap: number;
  driverId: string;
  abbr: string;
  surname: string;
  teamColor: string;
  fromCompound?: TireCompound;
  toCompound: TireCompound;
  pitCount: number;
  callLabel?: string;
  isPlayer: boolean;
}

export interface RaceFeedEntry {
  id: string;
  lap: number;
  kind: 'RADIO' | 'FLAG' | 'INCIDENT' | 'PIT' | 'STRATEGY' | 'INFO';
  sender?: string;
  speaker?: 'PILOTO' | 'ENGENHEIRO';
  urgency?: 'low' | 'medium' | 'high';
  text: string;
  teamColor?: string;
  flagState?: FlagState;
}

export function formatBroadcastInterval(car: RaceCarState, carAhead?: RaceCarState): string {
  if (car.dnf) return 'OUT';
  if (!carAhead || carAhead.dnf || car.position === 1) return 'LÍDER';
  const diff = Math.max(0, car.totalTimeSec - carAhead.totalTimeSec);
  if (diff < 0.05) return '+0.00';
  if (diff >= 60) {
    const m = Math.floor(diff / 60);
    const s = diff % 60;
    return `+${m}:${s.toFixed(1).padStart(4, '0')}`;
  }
  return `+${diff.toFixed(2)}`;
}

export function formatShortLapTime(sec?: number): string {
  if (!sec || !Number.isFinite(sec) || sec <= 0 || sec >= 900) return '—';
  const mins = Math.floor(sec / 60);
  const rem = sec % 60;
  return `${mins}:${rem.toFixed(2).padStart(5, '0')}`;
}

export function classifyFeedLine(rawLine: string, lap: number, fallbackTeamColor?: string): RaceFeedEntry {
  const line = rawLine.trim();
  const id = `${lap}-${Math.random().toString(36).slice(2, 8)}`;

  if (line.startsWith('📻')) {
    const cleaned = line.replace(/^📻\s*/, '');
    const colonIdx = cleaned.indexOf(':');
    if (colonIdx > 0) {
      const sender = cleaned.slice(0, colonIdx).trim();
      const quote = cleaned.slice(colonIdx + 1).trim().replace(/^["“]|["”]$/g, '');
      return { id, lap, kind: 'RADIO', sender, text: quote, teamColor: fallbackTeamColor };
    }
    return { id, lap, kind: 'RADIO', sender: 'Engenheiro', text: cleaned, teamColor: fallbackTeamColor };
  }

  const lower = line.toLowerCase();
  if (lower.includes('bandeira vermelha')) {
    return { id, lap, kind: 'FLAG', text: line, flagState: 'VERMELHA' };
  }
  if (lower.includes('safety car na pista') || lower.includes('safety car recolhe')) {
    return { id, lap, kind: 'FLAG', text: line, flagState: lower.includes('recolhe') ? 'VERDE' : 'SC' };
  }
  if (lower.includes('virtual safety car')) {
    return { id, lap, kind: 'FLAG', text: line, flagState: lower.includes('encerrado') ? 'VERDE' : 'VSC' };
  }
  if (lower.includes('bandeira amarela') || lower.includes('bandeira verde')) {
    return { id, lap, kind: 'FLAG', text: line, flagState: lower.includes('amarela') ? 'AMARELA' : 'VERDE' };
  }
  if (
    lower.includes('abandono') ||
    lower.includes('abandonou') ||
    lower.includes('punição') ||
    lower.includes('colisão') ||
    lower.includes('toque') ||
    lower.includes('escapa da pista') ||
    lower.includes('trava a freada') ||
    lower.includes('bate')
  ) {
    return { id, lap, kind: 'INCIDENT', text: line };
  }
  if (
    lower.includes('box box') ||
    lower.includes('boxes') ||
    lower.includes('pit stop') ||
    lower.includes('double-stack') ||
    lower.includes('parada lenta') ||
    lower.includes('troca dupla') ||
    lower.includes('asa dianteira')
  ) {
    return { id, lap, kind: 'PIT', text: line };
  }
  if (
    lower.includes('undercut') ||
    lower.includes('overcut') ||
    lower.includes('estratég') ||
    lower.includes('aposta') ||
    lower.includes('vsc!') ||
    lower.includes('oportunidade perdida') ||
    lower.includes('tráfego')
  ) {
    return { id, lap, kind: 'STRATEGY', text: line };
  }

  return { id, lap, kind: 'INFO', text: line };
}
