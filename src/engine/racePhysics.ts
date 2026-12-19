import { CircuitData, TeamData, Tier, TireCompound, WeatherCondition } from '../types/game';
import { getTierTraitBaseline } from './driverAI';

export type DamageArea = 'ASA' | 'ASSOALHO' | 'SUSPENSAO';
export type MechanicalIssueKind =
  | 'MOTOR'
  | 'CAIXA'
  | 'FREIOS'
  | 'HIBRIDO'
  | 'HIDRAULICA'
  | 'ELETRICA'
  | 'CORRENTE'
  | 'CARBURADOR'
  | 'VELA';

export interface MechanicalIssue {
  kind: MechanicalIssueKind;
  label: string;
  severity: number; // 0..1 (1 = terminal DNF)
  pacePenaltySec: number;
  ersHarvestMult: number; // < 1 on HIBRIDO fault
  brakeErrorMult: number; // > 1 on FREIOS fault
  logText: string;
}

export interface CircuitAeroProfile {
  dirtyAirScale: number; // sensitivity to aero wash
  slipstreamScale: number; // strength of straight-line tow
  drsScale: number; // DRS potency on F2/F1
  trafficScale: number; // blue-flag / pack train loss
  harvestEfficiency: number; // F1 ERS recharge efficiency per braking circuit
  tyreHeatBias: number; // thermal energy loaded into tyres
}

export function getCircuitAeroProfile(circuit: CircuitData, tier: Tier): CircuitAeroProfile {
  const tierAeroMult =
    tier === 'KART' ? 0.16 : tier === 'F4' ? 0.52 : tier === 'F3' ? 0.72 : tier === 'F2' ? 0.9 : 1.0;
  const tierTowMult =
    tier === 'KART' ? 0.65 : tier === 'F4' ? 0.8 : tier === 'F3' ? 0.88 : tier === 'F2' ? 0.95 : 1.0;
  const diff = Math.max(0.2, Math.min(0.9, circuit.overtakeDifficulty));

  let dirtyBase = 1.0;
  let towBase = 0.16;
  let trafficBase = 1.0;
  let harvestEff = 1.0;
  let heatBias = 0;

  if (circuit.trackType === 'Downforce') {
    dirtyBase = 1.24;
    towBase = 0.09;
    trafficBase = 1.22;
    harvestEff = 1.08;
    heatBias = 2.5;
  } else if (circuit.trackType === 'Rua') {
    dirtyBase = 1.15;
    towBase = 0.05;
    trafficBase = 1.4;
    harvestEff = 1.18;
    heatBias = 1.0;
  } else if (circuit.trackType === 'Alta Velocidade') {
    dirtyBase = 0.72;
    towBase = 0.25;
    trafficBase = 0.78;
    harvestEff = 0.88;
    heatBias = -0.5;
  }

  return {
    dirtyAirScale: dirtyBase * (0.75 + diff * 0.55) * tierAeroMult,
    slipstreamScale: towBase * (1.2 - diff * 0.45) * tierTowMult,
    drsScale: Math.max(0.22, 1.15 - diff),
    trafficScale: trafficBase * (0.7 + diff * 0.65),
    harvestEfficiency: harvestEff,
    tyreHeatBias: heatBias + (circuit.tyreWear === 'Alto' ? 3 : circuit.tyreWear === 'Baixo' ? -2 : 0),
  };
}

export function computeAeroInteraction(params: {
  gapAheadSec: number;
  circuit: CircuitData;
  tier: Tier;
  isGreenFlag: boolean;
  hasWingDamage: boolean;
  hasSurgicalTrait: boolean;
  isPlayer: boolean;
}): { dirtyAirSec: number; slipstreamSec: number; heatLoad: number; inTow: boolean } {
  const { gapAheadSec, circuit, tier, isGreenFlag, hasWingDamage, hasSurgicalTrait, isPlayer } = params;
  if (!isGreenFlag || gapAheadSec < 0 || gapAheadSec > 1.6) {
    return { dirtyAirSec: 0, slipstreamSec: 0, heatLoad: 0, inTow: false };
  }

  const aero = getCircuitAeroProfile(circuit, tier);
  const surgicalCut = isPlayer && hasSurgicalTrait ? 0.55 : 1.0;
  const wingMult = hasWingDamage ? 1.25 : 1.0;

  // Aero wake loss peaks tightly behind gearbox (<1.35s)
  let dirtyAirSec = 0;
  if (gapAheadSec < 1.35) {
    const prox = Math.max(0, 1 - gapAheadSec / 1.35);
    const rawWake = (0.09 + circuit.overtakeDifficulty * 0.28) * (0.4 + prox * 0.85);
    dirtyAirSec = rawWake * aero.dirtyAirScale * surgicalCut * wingMult;
  }

  // Straight-line slipstream tow works best between 0.35s and 1.55s
  let slipstreamSec = 0;
  const inTow = gapAheadSec >= 0.25 && gapAheadSec <= 1.55;
  if (inTow) {
    const towFactor =
      gapAheadSec < 0.75
        ? 0.55 + ((gapAheadSec - 0.25) / 0.5) * 0.45
        : Math.max(0, 1 - (gapAheadSec - 0.75) / 0.85);
    slipstreamSec = aero.slipstreamScale * towFactor;
  }

  const heatLoad = dirtyAirSec > 0 ? Math.min(7.5, dirtyAirSec * 16) : 0;
  return { dirtyAirSec, slipstreamSec, heatLoad, inTow };
}

// ==================== TRACK EVOLUTION (EVOLUÇÃO DA PISTA) ====================

export function getInitialTrackRubber(
  circuit: CircuitData,
  weather: WeatherCondition,
  session: 'QUALI' | 'RACE' = 'RACE'
): number {
  if (weather === 'CHUVA_FORTE') return 12;
  if (weather === 'GAROA') return 22;
  if (weather === 'SECANDO') return 30;
  const street = circuit.trackType === 'Rua';
  const base = street ? (session === 'QUALI' ? 28 : 42) : session === 'QUALI' ? 46 : 58;
  return base;
}

export function advanceTrackRubber(
  prevRubber: number,
  params: { weather: WeatherCondition; activeCars: number; totalGridSize: number; isNeutralized: boolean }
): number {
  const { weather, activeCars, totalGridSize, isNeutralized } = params;
  const density = Math.max(0.4, Math.min(1, activeCars / Math.max(1, totalGridSize)));
  if (weather === 'CHUVA_FORTE') return Math.max(5, Number((prevRubber - 11).toFixed(1)));
  if (weather === 'GAROA') return Math.max(10, Number((prevRubber - 4.5).toFixed(1)));
  if (weather === 'SECANDO') return Math.min(70, Number((prevRubber + 1.4 * density).toFixed(1)));
  const gain = (isNeutralized ? 0.9 : 3.1) * density;
  return Math.min(100, Number((prevRubber + gain).toFixed(1)));
}

export function getTrackRubberPaceDeltaSec(rubberLevel: number, weather: WeatherCondition): number {
  // Positive = slower (green track); negative = faster (rubbered-in late race)
  const r = Math.max(0, Math.min(100, rubberLevel));
  const raw = ((62 - r) / 38) * 0.24; // r=24 -> +0.24s, r=62 -> 0.00s, r=100 -> -0.24s
  const wetDampen = weather === 'CHUVA_FORTE' ? 0.2 : weather === 'GAROA' ? 0.45 : weather === 'SECANDO' ? 0.7 : 1.0;
  return Number((raw * wetDampen).toFixed(3));
}

// ==================== TYRE TEMPERATURE & OVERHEATING ====================

export function getIdealTyreTempRange(compound: TireCompound, isKart: boolean): { min: number; max: number; base: number } {
  if (isKart) return { min: 62, max: 82, base: 72 };
  if (compound === 'CHUVA') return { min: 52, max: 74, base: 64 };
  if (compound === 'INTER') return { min: 68, max: 88, base: 78 };
  if (compound === 'MACIO') return { min: 92, max: 108, base: 99 };
  if (compound === 'MEDIO') return { min: 90, max: 106, base: 97 };
  return { min: 88, max: 106, base: 95 };
}

export function updateTyreTemperature(params: {
  prevTempC?: number;
  compound: TireCompound;
  weather: WeatherCondition;
  isNeutralized: boolean;
  paceMode: 'ATACAR' | 'NORMAL' | 'POUPAR';
  dirtyAirHeat: number;
  tyreHealth: number;
  circuit: CircuitData;
  isKart: boolean;
  aero: CircuitAeroProfile;
  tyreManagement: number; // 0..100
  hasSuspensionDamage: boolean;
}): { tempC: number; thermalPacePenaltySec: number; thermalWearMult: number } {
  const {
    prevTempC,
    compound,
    weather,
    isNeutralized,
    paceMode,
    dirtyAirHeat,
    tyreHealth,
    isKart,
    aero,
    tyreManagement,
    hasSuspensionDamage,
  } = params;
  const win = getIdealTyreTempRange(compound, isKart);
  const startTemp = typeof prevTempC === 'number' && Number.isFinite(prevTempC) ? prevTempC : win.base;

  // Equilibrium target temperature based on real stint circumstances
  let target = win.base + (isKart ? aero.tyreHeatBias * 0.4 : aero.tyreHeatBias);
  if (isNeutralized) {
    target = win.min - 7;
  } else {
    if (paceMode === 'ATACAR') target += isKart ? 5.5 : 8.5;
    else if (paceMode === 'POUPAR') target -= isKart ? 4 : 6.5;

    target += isKart ? dirtyAirHeat * 0.35 : dirtyAirHeat;

    // Sliding worn rubber heats up faster
    if (tyreHealth < 45) target += (45 - tyreHealth) * (isKart ? 0.08 : 0.14);
    if (hasSuspensionDamage) target += 4;

    // Wrong compound in dry/drying weather massively overheats wet tyres
    if (weather === 'SECO' || weather === 'SECANDO') {
      if (compound === 'CHUVA') target += weather === 'SECO' ? 24 : 15;
      else if (compound === 'INTER') target += weather === 'SECO' ? 16 : 6;
    } else if (weather === 'CHUVA_FORTE') {
      target -= 7;
    } else if (weather === 'GAROA') {
      target -= 3.5;
    }

    // Smooth tyre managers shed peak excess heat better
    target -= ((tyreManagement - 70) / 30) * (target > win.max ? 3.2 : 0.8);
  }

  const nextTemp = Math.max(40, Math.min(138, Number((startTemp + (target - startTemp) * 0.38).toFixed(1))));

  let thermalPacePenaltySec = 0;
  let thermalWearMult = 1.0;
  if (nextTemp > win.max) {
    const over = nextTemp - win.max;
    thermalPacePenaltySec = (isKart ? 0.012 : 0.022) * over + (over > 12 ? 0.0012 * (over - 12) ** 2 : 0);
    thermalWearMult = 1 + Math.min(0.85, over * (isKart ? 0.01 : 0.028));
  } else if (nextTemp < win.min - 2) {
    const cold = win.min - 2 - nextTemp;
    thermalPacePenaltySec = Math.min(0.35, cold * 0.015);
  }

  return {
    tempC: nextTemp,
    thermalPacePenaltySec: Number(thermalPacePenaltySec.toFixed(3)),
    thermalWearMult: Number(thermalWearMult.toFixed(3)),
  };
}

// ==================== PARTIAL CAR DAMAGE ====================

export function computeDamageEffects(damagePct: number, area?: DamageArea): {
  pacePenaltySec: number;
  wearMult: number;
  dirtyAirMult: number;
  consistencyPenalty: number;
} {
  const dmg = Math.max(0, Math.min(100, damagePct));
  if (dmg <= 0 || !area) {
    return { pacePenaltySec: 0, wearMult: 1, dirtyAirMult: 1, consistencyPenalty: 0 };
  }
  const n = dmg / 100;
  if (area === 'ASA') {
    return {
      pacePenaltySec: Number((n * 1.15).toFixed(3)),
      wearMult: Number((1 + n * 0.16).toFixed(3)),
      dirtyAirMult: Number((1 + n * 0.35).toFixed(3)),
      consistencyPenalty: Math.round(n * 8),
    };
  }
  if (area === 'ASSOALHO') {
    return {
      pacePenaltySec: Number((n * 1.05).toFixed(3)),
      wearMult: Number((1 + n * 0.1).toFixed(3)),
      dirtyAirMult: Number((1 + n * 0.15).toFixed(3)),
      consistencyPenalty: Math.round(n * 6),
    };
  }
  // SUSPENSAO
  return {
    pacePenaltySec: Number((n * 0.72).toFixed(3)),
    wearMult: Number((1 + n * 0.38).toFixed(3)),
    dirtyAirMult: 1.05,
    consistencyPenalty: Math.round(n * 14),
  };
}

export function pickRandomDamageArea(rng: () => number, isKart: boolean): DamageArea {
  if (isKart) return 'SUSPENSAO';
  const r = rng();
  if (r < 0.5) return 'ASA';
  if (r < 0.8) return 'ASSOALHO';
  return 'SUSPENSAO';
}

export function formatDamageAreaLabel(area?: DamageArea): string {
  if (area === 'ASA') return 'Asa dianteira';
  if (area === 'ASSOALHO') return 'Assoalho';
  if (area === 'SUSPENSAO') return 'Suspensão';
  return 'Chassi';
}

// ==================== SPECIFIC MECHANICAL FAULTS ====================

export function rollMechanicalIssue(tier: Tier, rng: () => number): MechanicalIssue {
  const r = rng();
  if (tier === 'KART') {
    if (r < 0.35) {
      return {
        kind: 'CORRENTE',
        label: 'Corrente solta',
        severity: 1,
        pacePenaltySec: 0,
        ersHarvestMult: 1,
        brakeErrorMult: 1,
        logText: 'sofreu quebra de corrente e abandonou!',
      };
    }
    if (r < 0.62) {
      return {
        kind: 'CARBURADOR',
        label: 'Carburador falhando',
        severity: 0.45,
        pacePenaltySec: 0.55,
        ersHarvestMult: 1,
        brakeErrorMult: 1,
        logText: 'perdeu rendimento com o carburador engasgando (+0.55s/volta)!',
      };
    }
    if (r < 0.82) {
      return {
        kind: 'VELA',
        label: 'Vela falhando',
        severity: 1,
        pacePenaltySec: 0,
        ersHarvestMult: 1,
        brakeErrorMult: 1,
        logText: 'abandonou com falha de ignição na vela!',
      };
    }
    return {
      kind: 'MOTOR',
      label: 'Motor fundido',
      severity: 1,
      pacePenaltySec: 0,
      ersHarvestMult: 1,
      brakeErrorMult: 1,
      logText: 'fundiu o motor e parou na área de escape!',
    };
  }

  // Terminal power-unit/engine failure (~42% of faults)
  if (r < 0.42) {
    return {
      kind: 'MOTOR',
      label: 'Unidade de Potência',
      severity: 1,
      pacePenaltySec: 0,
      ersHarvestMult: 1,
      brakeErrorMult: 1,
      logText: 'abandona com fumaça saindo do motor!',
    };
  }
  if (tier === 'F1' && r < 0.58) {
    return {
      kind: 'HIBRIDO',
      label: 'MGU-K / ERS',
      severity: 0.4,
      pacePenaltySec: 0.35,
      ersHarvestMult: 0.45,
      brakeErrorMult: 1,
      logText: 'relata falha no sistema híbrido — recuperação de energia reduzida!',
    };
  }
  if (r < 0.72) {
    return {
      kind: 'FREIOS',
      label: 'Superaquecimento de freios',
      severity: 0.35,
      pacePenaltySec: 0.32,
      ersHarvestMult: 1,
      brakeErrorMult: 1.55,
      logText: 'está gerenciando freios críticos — precisa antecipar as freadas!',
    };
  }
  if (r < 0.84) {
    return {
      kind: 'CAIXA',
      label: 'Troca de marcha lenta',
      severity: 0.4,
      pacePenaltySec: 0.45,
      ersHarvestMult: 1,
      brakeErrorMult: 1,
      logText: 'perde tempo com engates irregulares na caixa de câmbio!',
    };
  }
  if (r < 0.93) {
    return {
      kind: 'ELETRICA',
      label: 'Corte elétrico intermitente',
      severity: 0.35,
      pacePenaltySec: 0.38,
      ersHarvestMult: 0.75,
      brakeErrorMult: 1,
      logText: 'sofre cortes elétricos momentâneos no volante!',
    };
  }
  return {
    kind: 'HIDRAULICA',
    label: 'Pressão hidráulica',
    severity: 1,
    pacePenaltySec: 0,
    ersHarvestMult: 1,
    brakeErrorMult: 1,
    logText: 'abandona com perda total de pressão hidráulica!',
  };
}

// ==================== TRAFFIC & BACKMARKERS ====================

export function computeTrafficPenaltySec(params: {
  carTotalTimeSec: number;
  carPosition: number;
  prevOrder: { totalTimeSec: number; dnf: boolean; position: number }[];
  index: number;
  circuit: CircuitData;
  tier: Tier;
  isGreenFlag: boolean;
  isPlayer: boolean;
  hasSurgicalTrait: boolean;
  experience: number;
}): { trafficPenaltySec: number; trainLength: number; lappingBackmarker: boolean } {
  const { carTotalTimeSec, carPosition, prevOrder, index, circuit, tier, isGreenFlag, isPlayer, hasSurgicalTrait, experience } =
    params;
  if (!isGreenFlag) return { trafficPenaltySec: 0, trainLength: 0, lappingBackmarker: false };

  const aero = getCircuitAeroProfile(circuit, tier);

  // Count multi-car pack train directly ahead
  let trainLength = 0;
  for (let i = index - 1; i >= 0 && i >= index - 4; i--) {
    const prev = prevOrder[i];
    const next = prevOrder[i + 1];
    if (prev.dnf || next.dnf) break;
    if (Math.abs(next.totalTimeSec - prev.totalTimeSec) < 1.25) trainLength++;
    else break;
  }

  let trafficPenaltySec = 0;
  if (trainLength >= 2) {
    // Cars stuck inside a 3+ car DRS/tow train lose cornering rhythm
    trafficPenaltySec += Math.min(0.24, (trainLength - 1) * 0.055 * aero.trafficScale);
  }

  // Approximate backmarker blue-flag encounter when leaders pull > 85% of a lap ahead of tail-enders
  let lappingBackmarker = false;
  if (carPosition <= 6 && prevOrder.length >= 10) {
    const lastActive = [...prevOrder].reverse().find((c) => !c.dnf);
    if (lastActive && lastActive.totalTimeSec - carTotalTimeSec > circuit.baseLapSec * 0.72) {
      // Deterministic encounter window based on relative lap phase
      const phase = ((carTotalTimeSec % circuit.baseLapSec) / circuit.baseLapSec);
      const targetPhase = ((lastActive.totalTimeSec % circuit.baseLapSec) / circuit.baseLapSec);
      if (Math.abs(phase - targetPhase) < 0.08) {
        lappingBackmarker = true;
        trafficPenaltySec += 0.14 * aero.trafficScale;
      }
    }
  }

  if (trafficPenaltySec > 0) {
    const expMit = Math.max(0.7, 1 - (experience - 60) * 0.004);
    const traitMit = isPlayer && hasSurgicalTrait ? 0.55 : 1;
    trafficPenaltySec = Number((trafficPenaltySec * expMit * traitMit).toFixed(3));
  }

  return { trafficPenaltySec, trainLength, lappingBackmarker };
}

// ==================== QUALIFYING VS RACE PACE SPLIT ====================

export function getSundayRaceCraftBonusSec(params: {
  tier: Tier;
  rating: number;
  racecraft: number;
  tyreManagement: number;
  consistency: number;
  qualifyingPace: number;
  experience: number;
  team?: TeamData;
}): number {
  const { tier, rating, racecraft, tyreManagement, consistency, qualifyingPace, experience, team } = params;
  const ref = getTierTraitBaseline(tier);
  const expRef = tier === 'KART' ? 28 : tier === 'F4' ? 38 : tier === 'F3' ? 48 : tier === 'F2' ? 60 : 70;
  // Saturday qualifiers vs Sunday racers: race-day edge rewards consistency, tyre craft & racecraft over pure peak lap
  const driverDelta =
    ((racecraft + tyreManagement + consistency) / 3 - (qualifyingPace * 0.6 + rating * 0.4)) * 0.012 +
    (experience - expRef) * 0.002;
  // Car race-day vs one-lap balance: strong tyre/reliability chassis shine over full fuel stints
  const carDelta = team
    ? (((team.upgrades.pneus + team.upgrades.confiabilidade) / 2 - (team.upgrades.aero + team.upgrades.motor) / 2) *
        0.015)
    : 0;
  const clamped = Math.max(-0.18, Math.min(0.22, driverDelta + carDelta));
  // Keep junior tier swings gentle around tier midpoint
  return Number((clamped * (ref < 60 ? 0.6 : 1)).toFixed(3));
}
