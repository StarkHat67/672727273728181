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

export interface FlagUiMeta {
  label: string;
  shortLabel: string;
  sub: string;
  bg: string;
  border: string;
  text: string;
  accent: string;
  halo: string;
}

export const FLAG_UI_META: Record<FlagState, FlagUiMeta> = {
  VERDE: {
    label: 'Bandeira Verde',
    shortLabel: 'VERDE',
    sub: 'Pista liberada · DRS conforme setor',
    bg: 'rgba(16, 185, 129, 0.14)',
    border: 'rgba(16, 185, 129, 0.35)',
    text: '#6EE7B7',
    accent: '#10B981',
    halo: 'rgba(255, 255, 255, 0.12)',
  },
  AMARELA: {
    label: 'Bandeira Amarela',
    shortLabel: 'AMARELA',
    sub: 'Atenção no setor · ultrapassagem suspensa',
    bg: 'rgba(250, 204, 21, 0.14)',
    border: 'rgba(250, 204, 21, 0.48)',
    text: '#FDE047',
    accent: '#FACC15',
    halo: 'rgba(250, 204, 21, 0.30)',
  },
  VSC: {
    label: 'Virtual Safety Car',
    shortLabel: 'VSC',
    sub: 'Ritmo controlado · janela de box descontada',
    bg: 'rgba(250, 204, 21, 0.18)',
    border: 'rgba(250, 204, 21, 0.58)',
    text: '#FEF08A',
    accent: '#FACC15',
    halo: 'rgba(250, 204, 21, 0.34)',
  },
  SC: {
    label: 'Safety Car na Pista',
    shortLabel: 'SC',
    sub: 'Pelotão agrupado · parada com perda reduzida',
    bg: 'rgba(245, 158, 11, 0.22)',
    border: 'rgba(251, 191, 36, 0.68)',
    text: '#FCD34D',
    accent: '#F59E0B',
    halo: 'rgba(245, 158, 11, 0.36)',
  },
  VERMELHA: {
    label: 'Bandeira Vermelha',
    shortLabel: 'VERMELHA',
    sub: 'Corrida interrompida · troca livre de pneus',
    bg: 'rgba(220, 38, 38, 0.28)',
    border: 'rgba(248, 113, 113, 0.72)',
    text: '#FECACA',
    accent: '#EF4444',
    halo: 'rgba(239, 68, 68, 0.40)',
  },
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

export interface DriverStintSegment {
  compound: TireCompound;
  fromLap: number;
  toLap: number;
  laps: number;
  current: boolean;
}

export function buildDriverStints(
  driverId: string,
  currentLap: number,
  currentCompound: TireCompound,
  pitLog: PitLogEntry[]
): DriverStintSegment[] {
  const driverPits = pitLog
    .filter((entry) => entry.driverId === driverId)
    .slice()
    .sort((a, b) => a.lap - b.lap);

  const safeLap = Math.max(1, currentLap);
  if (driverPits.length === 0) {
    return [
      {
        compound: currentCompound,
        fromLap: 1,
        toLap: safeLap,
        laps: safeLap,
        current: true,
      },
    ];
  }

  const segments: DriverStintSegment[] = [];
  let cursorLap = 1;
  driverPits.forEach((pit, idx) => {
    const startComp = pit.fromCompound ?? currentCompound;
    const endLap = Math.max(cursorLap, pit.lap);
    segments.push({
      compound: startComp,
      fromLap: cursorLap,
      toLap: endLap,
      laps: Math.max(1, endLap - cursorLap + (idx === 0 ? 0 : 0)),
      current: false,
    });
    cursorLap = pit.lap;
  });

  segments.push({
    compound: currentCompound,
    fromLap: cursorLap,
    toLap: Math.max(cursorLap, safeLap),
    laps: Math.max(0, safeLap - cursorLap),
    current: true,
  });

  return segments.filter((s, idx) => s.laps > 0 || idx === segments.length - 1);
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

export function formatSignedDeltaSec(diffSec: number): string {
  if (!Number.isFinite(diffSec)) return '—';
  if (Math.abs(diffSec) < 0.05) return '0.00s';
  const sign = diffSec > 0 ? '+' : '-';
  const abs = Math.abs(diffSec);
  if (abs >= 60) {
    const m = Math.floor(abs / 60);
    const s = abs % 60;
    return `${sign}${m}:${s.toFixed(1).padStart(4, '0')}`;
  }
  return `${sign}${abs.toFixed(2)}s`;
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
