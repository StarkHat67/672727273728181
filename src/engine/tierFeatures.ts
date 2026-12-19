import { CircuitData, Tier, WeatherCondition } from '../types/game';

export interface TierFeatures {
  tier: Tier;
  hasPitStop: boolean;
  hasCompounds: boolean;
  hasTwoCompoundRule: boolean;
  hasSafetyCar: boolean;
  hasRedFlag: boolean;
  hasDrs: boolean;
  hasErs: boolean;
  hasSprint: boolean;
  eventWord: string;
  eventWordPlural: string;
  isKart: boolean;
  debutTitle?: string;
  debutSystem?: string;
  debutSummary?: string;
  debutBullets?: string[];
}

export const TIER_FEATURES: Record<Tier, TierFeatures> = {
  KART: {
    tier: 'KART',
    hasPitStop: false,
    hasCompounds: false,
    hasTwoCompoundRule: false,
    hasSafetyCar: false,
    hasRedFlag: false,
    hasDrs: false,
    hasErs: false,
    hasSprint: false,
    eventWord: 'Etapa',
    eventWordPlural: 'etapas',
    isKart: true,
  },
  F4: {
    tier: 'F4',
    hasPitStop: true,
    hasCompounds: true,
    hasTwoCompoundRule: true,
    hasSafetyCar: false,
    hasRedFlag: false,
    hasDrs: false,
    hasErs: false,
    hasSprint: false,
    eventWord: 'Etapa',
    eventWordPlural: 'etapas',
    isKart: false,
    debutTitle: 'Novo na F4: parada nos boxes',
    debutSystem: 'Pit stops e compostos',
    debutSummary:
      'Agora as corridas exigem estratégia real de pneus: escolha o composto certo, acerte a janela de box e cumpra a regra dos dois compostos no seco.',
    debutBullets: [
      'Compostos Macio, Médio e Duro (Inter e Chuva no molhado).',
      'Troca obrigatória de dois compostos diferentes em corrida seca.',
      'Paradas cronometradas nos boxes: cada décimo conta na saída.',
    ],
  },
  F3: {
    tier: 'F3',
    hasPitStop: true,
    hasCompounds: true,
    hasTwoCompoundRule: true,
    hasSafetyCar: true,
    hasRedFlag: true,
    hasDrs: false,
    hasErs: false,
    hasSprint: false,
    eventWord: 'Etapa',
    eventWordPlural: 'etapas',
    isKart: false,
    debutTitle: 'Novo na F3: Safety Car e VSC',
    debutSystem: 'Neutralizações de prova',
    debutSummary:
      'Incidentes na pista agora acionam Safety Car, Virtual Safety Car e bandeira vermelha — abrindo janelas baratas de pit e relargadas intensas.',
    debutBullets: [
      'Safety Car reagrupa o pelotão e reduz o tempo perdido no box.',
      'VSC exige manter delta de velocidade sem ultrapassar.',
      'Bandeira vermelha permite troca gratuita de pneus para a relargada.',
    ],
  },
  F2: {
    tier: 'F2',
    hasPitStop: true,
    hasCompounds: true,
    hasTwoCompoundRule: true,
    hasSafetyCar: true,
    hasRedFlag: true,
    hasDrs: true,
    hasErs: false,
    hasSprint: false,
    eventWord: 'Grande Prêmio',
    eventWordPlural: 'etapas',
    isKart: false,
    debutTitle: 'Novo na F2: DRS (asa móvel)',
    debutSystem: 'Sistema de redução de arrasto',
    debutSummary:
      'Carros a menos de um segundo do rival à frente agora podem abrir a asa móvel nas zonas retas para atacar — ou precisarão se defender no retrovisor.',
    debutBullets: [
      'Disponível a partir da volta 3 em pista seca e bandeira verde.',
      'Reduz o arrasto quando você está a menos de 1,0s do carro da frente.',
      'Duelos roda a roda ganham um novo fator tático nas retas.',
    ],
  },
  F1: {
    tier: 'F1',
    hasPitStop: true,
    hasCompounds: true,
    hasTwoCompoundRule: true,
    hasSafetyCar: true,
    hasRedFlag: true,
    hasDrs: true,
    hasErs: true,
    hasSprint: true,
    eventWord: 'Grande Prêmio',
    eventWordPlural: 'GPs',
    isKart: false,
    debutTitle: 'Novo na F1: ERS completo e Sprint',
    debutSystem: 'Recuperação de energia e corridas Sprint',
    debutSummary:
      'Você chegou ao topo. Gerencie a bateria híbrida volta a volta (Colher, Neutro ou Atacar) e dispute 6 fins de semana com corrida Sprint por temporada.',
    debutBullets: [
      'Modo Atacar entrega ritmo extra mas drena a bateria rapidamente.',
      'Modo Colher recarrega o ERS nas frenagens ao custo de ritmo.',
      'Seis fins de semana Sprint distribuem pontos extras (8–1 pts).',
    ],
  },
};

export function getTierFeatures(tier: Tier): TierFeatures {
  return TIER_FEATURES[tier];
}

export function formatEventTitle(circuit: CircuitData | undefined, tier: Tier): string {
  if (!circuit) return tier === 'KART' ? 'Etapa de Kart' : 'Grande Prêmio';
  if (tier === 'KART') {
    const cleaned = circuit.gpName
      .replace(/^GP\s+d[aeo]s?\s+/i, '')
      .replace(/^Grande\s+Prêmio\s+d[aeo]s?\s+/i, '')
      .trim();
    return cleaned ? `Etapa de ${cleaned}` : `Etapa · ${circuit.city}`;
  }
  return circuit.gpName;
}

export function formatEventAriaLabel(tier: Tier): string {
  return tier === 'KART' ? 'Próxima Etapa de Kart' : 'Próximo Grande Prêmio';
}

export function getKartMechanicalFailureReason(rngVal: number): { reason: string; log: string } {
  if (rngVal < 0.34) {
    return { reason: 'Quebra da corrente', log: 'abandona com a corrente partida!' };
  }
  if (rngVal < 0.67) {
    return { reason: 'Falha no carburador', log: 'abandona com problema no carburador!' };
  }
  return { reason: 'Quebra do motor 2 tempos', log: 'abandona com pane no motor 2T!' };
}

export function getWeekendWeatherSeed(careerSeed: number, year: number, round: number, circuitId: string): number {
  let h = 2166136261;
  for (let i = 0; i < circuitId.length; i++) {
    h ^= circuitId.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (careerSeed + year * 313 + round * 79 + (h >>> 0)) >>> 0;
}

export function getWeekendInitialWeather(circuit: CircuitData, seed: number): WeatherCondition {
  // Deterministic Mulberry32-style single sample synced across Hub, Quali, and Race
  let t = (seed + 0x6d2b79f5) | 0;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  const u1 = ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  t = (seed + 0x6d2b79f5 + 1) | 0;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  const u2 = ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  if (u1 < circuit.rainChance * 0.45) {
    return u2 < 0.35 ? 'CHUVA_FORTE' : 'GAROA';
  }
  return 'SECO';
}

const TIER_ORDER: Tier[] = ['KART', 'F4', 'F3', 'F2', 'F1'];

export function isTierHigher(nextTier: Tier, prevTier: Tier): boolean {
  return TIER_ORDER.indexOf(nextTier) > TIER_ORDER.indexOf(prevTier);
}
