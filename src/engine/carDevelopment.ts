import {
  CarComponentId,
  CarDeptKey,
  CarDevelopmentState,
  CareerState,
  CarUpgrades,
  CircuitCarProfile,
  CircuitData,
  DepartmentProfile,
  DevelopmentLogEntry,
  DevelopmentRisk,
  ManufacturingOrder,
  NewsItem,
  TeamCarDevelopment,
  TeamData,
  Tier,
} from '../types/game';

export interface CarComponentDef {
  id: CarComponentId;
  dept: CarDeptKey;
  label: string;
  shortLabel: string;
  description: string;
  baseRpCost: number;
  baseBudgetM: number;
  baseRounds: number;
  legacyBranch: keyof CarUpgrades;
}

export interface CarDeptDef {
  key: CarDeptKey;
  label: string;
  shortLabel: string;
  headTitle: string;
  description: string;
}

export const DEV_DEPARTMENTS: CarDeptDef[] = [
  {
    key: 'aero',
    label: 'Aerodinâmica',
    shortLabel: 'Aero',
    headTitle: 'Chefe de Aerodinâmica',
    description: 'Asas e assoalho: define downforce, eficiência em curvas de alta e arrasto nas retas.',
  },
  {
    key: 'motor',
    label: 'Unidade de Potência',
    shortLabel: 'Motor',
    headTitle: 'Diretor de Powertrain',
    description: 'Combustão e ERS: determina velocidade final, aceleração e entrega elétrica.',
  },
  {
    key: 'suspensao',
    label: 'Suspensão & Cinemática',
    shortLabel: 'Suspensão',
    headTitle: 'Engenheiro-Chefe de Suspensão',
    description: 'Estabilidade sobre zebras, controle de arfagem e conservação térmica dos pneus.',
  },
  {
    key: 'chassi',
    label: 'Chassi & Freios',
    shortLabel: 'Chassi',
    headTitle: 'Diretor de Chassi',
    description: 'Monocoque, peso mínimo e sistema de freios: essencial em pistas travadas e técnicas.',
  },
  {
    key: 'confiabilidade',
    label: 'Confiabilidade & Operações',
    shortLabel: 'Confiab.',
    headTitle: 'Chefe de Confiabilidade',
    description: 'Vedação de câmbio, hidráulica e arrefecimento: evita falhas mecânicas e abandonos.',
  },
];

export const CAR_COMPONENTS: CarComponentDef[] = [
  // Aerodinâmica
  {
    id: 'front_wing',
    dept: 'aero',
    label: 'Asa Dianteira',
    shortLabel: 'Asa Diant.',
    description: 'Melhora resposta em curvas médias e estabilidade na entrada de curva.',
    baseRpCost: 58,
    baseBudgetM: 1.8,
    baseRounds: 2,
    legacyBranch: 'aero',
  },
  {
    id: 'floor_diffuser',
    dept: 'aero',
    label: 'Assoalho & Difusor',
    shortLabel: 'Assoalho',
    description: 'Principal fonte de efeito solo; transforma velocidade em curvas rápidas.',
    baseRpCost: 78,
    baseBudgetM: 2.9,
    baseRounds: 3,
    legacyBranch: 'aero',
  },
  {
    id: 'rear_wing',
    dept: 'aero',
    label: 'Asa Traseira',
    shortLabel: 'Asa Tras.',
    description: 'Otimiza arrasto em retas longas e eficiência da abertura de DRS.',
    baseRpCost: 52,
    baseBudgetM: 1.6,
    baseRounds: 2,
    legacyBranch: 'aero',
  },
  // Motor
  {
    id: 'ice_power',
    dept: 'motor',
    label: 'Unidade Térmica (ICE)',
    shortLabel: 'ICE',
    description: 'Eleva potência bruta em retas e subidas de alta velocidade.',
    baseRpCost: 82,
    baseBudgetM: 3.1,
    baseRounds: 3,
    legacyBranch: 'motor',
  },
  {
    id: 'ers_hybrid',
    dept: 'motor',
    label: 'Sistema Híbrido (ERS)',
    shortLabel: 'ERS',
    description: 'Aumenta recuperação elétrica e aceleração em saídas de curva.',
    baseRpCost: 66,
    baseBudgetM: 2.3,
    baseRounds: 2,
    legacyBranch: 'motor',
  },
  // Suspensão
  {
    id: 'front_susp',
    dept: 'suspensao',
    label: 'Suspensão Dianteira',
    shortLabel: 'Susp. Diant.',
    description: 'Precisão na frenagem e agilidade em mudanças rápidas de direção.',
    baseRpCost: 56,
    baseBudgetM: 1.9,
    baseRounds: 2,
    legacyBranch: 'chassi',
  },
  {
    id: 'rear_susp',
    dept: 'suspensao',
    label: 'Suspensão Traseira',
    shortLabel: 'Susp. Tras.',
    description: 'Absorve zebras e ondulações, reduzindo desgaste térmico dos pneus.',
    baseRpCost: 60,
    baseBudgetM: 2.1,
    baseRounds: 2,
    legacyBranch: 'pneus',
  },
  // Chassi
  {
    id: 'monocoque',
    dept: 'chassi',
    label: 'Monocoque & Peso',
    shortLabel: 'Monocoque',
    description: 'Estrutura mais leve e rígida: favorece curvas lentas e tração.',
    baseRpCost: 76,
    baseBudgetM: 2.8,
    baseRounds: 3,
    legacyBranch: 'chassi',
  },
  {
    id: 'brakes_cooling',
    dept: 'chassi',
    label: 'Freios & Arrefecimento',
    shortLabel: 'Freios',
    description: 'Estabilidade em freadas fortes e proteção térmica em provas quentes.',
    baseRpCost: 50,
    baseBudgetM: 1.5,
    baseRounds: 2,
    legacyBranch: 'chassi',
  },
  // Confiabilidade
  {
    id: 'gearbox_pu_rel',
    dept: 'confiabilidade',
    label: 'Câmbio & Vedação PU',
    shortLabel: 'Câmbio',
    description: 'Reduz risco de quebra de transmissão e superaquecimento do motor.',
    baseRpCost: 48,
    baseBudgetM: 1.4,
    baseRounds: 2,
    legacyBranch: 'confiabilidade',
  },
  {
    id: 'hydraulics_cooling',
    dept: 'confiabilidade',
    label: 'Hidráulica & Sensores',
    shortLabel: 'Hidráulica',
    description: 'Previne falhas elétricas, travamentos hidráulicos e abandonos súbitos.',
    baseRpCost: 44,
    baseBudgetM: 1.2,
    baseRounds: 1,
    legacyBranch: 'confiabilidade',
  },
];

export const DEV_SCOPE_CONFIG: Record<
  DevelopmentRisk,
  {
    label: string;
    rpMult: number;
    budgetMult: number;
    roundDelta: number;
    gain: number;
    partialGain: number;
    baseFail: number;
    basePartial: number;
    desc: string;
  }
> = {
  conservador: {
    label: 'Conservador',
    rpMult: 0.9,
    budgetMult: 0.85,
    roundDelta: 0,
    gain: 2,
    partialGain: 1,
    baseFail: 0.08,
    basePartial: 0.16,
    desc: 'Evolução incremental segura com baixo risco de correlação ruim.',
  },
  equilibrado: {
    label: 'Equilibrado',
    rpMult: 1.1,
    budgetMult: 1.05,
    roundDelta: 0,
    gain: 3,
    partialGain: 1,
    baseFail: 0.18,
    basePartial: 0.22,
    desc: 'Balanço ideal entre ganho real em pista e controle de risco.',
  },
  agressivo: {
    label: 'Agressivo',
    rpMult: 1.38,
    budgetMult: 1.4,
    roundDelta: 1,
    gain: 5,
    partialGain: 2,
    baseFail: 0.34,
    basePartial: 0.24,
    desc: 'Conceito radical: salto enorme se acertar, mas alto risco de falha.',
  },
};

const TIER_BUDGET_SCALE: Record<Tier, number> = {
  KART: 0.12,
  F4: 0.2,
  F3: 0.35,
  F2: 0.55,
  F1: 1.0,
};

const FAILURE_NOTES: Record<CarDeptKey, string[]> = {
  aero: [
    'correlação divergente entre túnel de vento e pista gerou instabilidade traseira.',
    'fenômeno inesperado de porpoising obrigou a equipe a recuar a especificação.',
    'perda de carga nas curvas lentas neutralizou o ganho em alta.',
  ],
  motor: [
    'superaquecimento na câmara de combustão impediu usar o mapa máximo.',
    'vibração harmônica no banco de provas forçou limitação de giro.',
    'calibração do ERS perdeu eficiência térmica após voltas consecutivas.',
  ],
  suspensao: [
    'rigidez excessiva nas zebras deixou o carro imprevisível em saídas de curva.',
    'altura variável comprometeu o equilíbrio mecânico em pista ondulada.',
    'pneus superaqueceram rápido demais na configuração testada.',
  ],
  chassi: [
    'peso acima da meta anulou parte da rigidez estrutural planejada.',
    'refrigeração insuficiente dos discos causou perda de confiança na freada.',
    'sensação vaga no volante reduziu a precisão em chicanes lentas.',
  ],
  confiabilidade: [
    'vedação nova apresentou microvazamento durante o stint longo.',
    'interferência no chicote elétrico obrigou rollback de emergência.',
    'temperatura do óleo do câmbio ficou acima do limite operacional.',
  ],
};

const SUCCESS_NOTES: Record<CarDeptKey, string[]> = {
  aero: [
    'fluxo de ar limpo validado na pista; ganho sólido de aderência em curvas.',
    'dados do túnel de vento confirmaram com precisão os ganhos de telemetria.',
  ],
  motor: [
    'mapa de potência estável e ganho imediato de velocidade final nas retas.',
    'entrega elétrica mais progressiva garantiu melhor tração na saída de curva.',
  ],
  suspensao: [
    'carro mais estável ao atacar zebras e pneus operando na janela ideal.',
    'melhor plataforma mecânica elevou a consistência em voltas seguidas.',
  ],
  chassi: [
    'redução de massa e melhor balanço elevaram a agilidade em setores travados.',
    'estabilidade nas freadas tardias deu confiança imediata aos pilotos.',
  ],
  confiabilidade: [
    'testes de resistência concluídos com folga; risco de falha reduzido.',
    'refrigeração mais eficiente protege o conjunto em provas severas.',
  ],
};

const TEAM_DEPT_DNA: Record<string, Partial<Record<CarDeptKey, number>>> = {
  f1_mclaren: { aero: 94, suspensao: 91, chassi: 89, motor: 87, confiabilidade: 88 },
  f1_ferrari: { motor: 93, aero: 89, chassi: 88, suspensao: 85, confiabilidade: 82 },
  f1_redbull: { aero: 93, chassi: 90, suspensao: 88, motor: 87, confiabilidade: 85 },
  f1_mercedes: { motor: 92, confiabilidade: 93, aero: 84, suspensao: 82, chassi: 84 },
  f1_aston: { confiabilidade: 86, motor: 86, aero: 80, chassi: 79, suspensao: 77 },
  f1_alpine: { chassi: 81, aero: 79, suspensao: 78, motor: 73, confiabilidade: 76 },
  f1_williams: { motor: 87, aero: 74, chassi: 75, suspensao: 73, confiabilidade: 79 },
  f1_vcarb: { aero: 79, chassi: 80, suspensao: 81, motor: 80, confiabilidade: 78 },
  f1_sauber: { confiabilidade: 78, motor: 76, aero: 72, chassi: 73, suspensao: 74 },
  f1_haas: { motor: 85, confiabilidade: 75, aero: 76, chassi: 74, suspensao: 72 },
};

const CIRCUIT_PROFILE_OVERRIDES: Record<string, CircuitCarProfile> = {
  monza: {
    highSpeed: 98,
    aeroDownforce: 34,
    technicalTight: 24,
    kerbsAndBumps: 56,
    stressAndBrakes: 78,
    dominantLabel: 'Retas & Velocidade Final',
    weaknessHint: 'Carros com motor fraco ou muito arrasto sofrem bastante.',
  },
  spa: {
    highSpeed: 94,
    aeroDownforce: 82,
    technicalTight: 36,
    kerbsAndBumps: 46,
    stressAndBrakes: 68,
    dominantLabel: 'Alta Velocidade & Efeito Solo',
    weaknessHint: 'Exige eficiência aerodinâmica combinada com potência máxima.',
  },
  jeddah: {
    highSpeed: 92,
    aeroDownforce: 76,
    technicalTight: 42,
    kerbsAndBumps: 52,
    stressAndBrakes: 64,
    dominantLabel: 'Curvas Rápidas & Reta Urbana',
    weaknessHint: 'Arrasto elevado e falta de estabilidade em alta custam tempo.',
  },
  lasvegas: {
    highSpeed: 96,
    aeroDownforce: 32,
    technicalTight: 34,
    kerbsAndBumps: 48,
    stressAndBrakes: 76,
    dominantLabel: 'Longas Retas & Baixa Carga',
    weaknessHint: 'Potência de motor e eficiência de freada dominam o traçado.',
  },
  baku: {
    highSpeed: 90,
    aeroDownforce: 40,
    technicalTight: 76,
    kerbsAndBumps: 72,
    stressAndBrakes: 84,
    dominantLabel: 'Reta Extrema + Setor Travado',
    weaknessHint: 'Equilíbrio difícil entre motor forte e tração de chassi/freios.',
  },
  canada: {
    highSpeed: 84,
    aeroDownforce: 44,
    technicalTight: 68,
    kerbsAndBumps: 86,
    stressAndBrakes: 94,
    dominantLabel: 'Freadas Fortes & Zebras',
    weaknessHint: 'Suspensão dura demais ou freios fracos derrubam o ritmo.',
  },
  austria: {
    highSpeed: 86,
    aeroDownforce: 58,
    technicalTight: 50,
    kerbsAndBumps: 78,
    stressAndBrakes: 80,
    dominantLabel: 'Subidas & Zebras Rápidas',
    weaknessHint: 'Exige boa refrigeração, tração e suspensão equilibrada.',
  },
  mexico: {
    highSpeed: 88,
    aeroDownforce: 54,
    technicalTight: 66,
    kerbsAndBumps: 62,
    stressAndBrakes: 95,
    dominantLabel: 'Altitude, Calor & Motor',
    weaknessHint: 'A altitude castiga freios, turbo e confiabilidade térmica.',
  },
  monaco: {
    highSpeed: 12,
    aeroDownforce: 82,
    technicalTight: 99,
    kerbsAndBumps: 94,
    stressAndBrakes: 76,
    dominantLabel: 'Circuito Extremamente Travado',
    weaknessHint: 'Motor pouco importa; chassi, suspensão e asa dianteira decidem.',
  },
  singapore: {
    highSpeed: 28,
    aeroDownforce: 78,
    technicalTight: 92,
    kerbsAndBumps: 88,
    stressAndBrakes: 94,
    dominantLabel: 'Travado, Ondulado & Quente',
    weaknessHint: 'Sofrem carros pesados, rígidos demais ou com baixa confiabilidade.',
  },
  hungaroring: {
    highSpeed: 30,
    aeroDownforce: 92,
    technicalTight: 90,
    kerbsAndBumps: 66,
    stressAndBrakes: 72,
    dominantLabel: 'Curvas Técnicas & Alto Downforce',
    weaknessHint: 'Déficit de asa dianteira, assoalho ou chassi é muito exposto.',
  },
  suzuka: {
    highSpeed: 72,
    aeroDownforce: 97,
    technicalTight: 52,
    kerbsAndBumps: 58,
    stressAndBrakes: 68,
    dominantLabel: 'Curvas de Alta & Aero Pura',
    weaknessHint: 'Assoalho e aerodinâmica definem os Esses de Suzuka.',
  },
  silverstone: {
    highSpeed: 82,
    aeroDownforce: 96,
    technicalTight: 42,
    kerbsAndBumps: 54,
    stressAndBrakes: 64,
    dominantLabel: 'Velocidade em Curva & Efeito Solo',
    weaknessHint: 'Carros sem downforce estável perdem muito no setor rápido.',
  },
  zandvoort: {
    highSpeed: 40,
    aeroDownforce: 94,
    technicalTight: 82,
    kerbsAndBumps: 76,
    stressAndBrakes: 70,
    dominantLabel: 'Inclinado, Travado & Downforce',
    weaknessHint: 'Exige tração dianteira forte e ótima absorção de ondulações.',
  },
  imola: {
    highSpeed: 58,
    aeroDownforce: 78,
    technicalTight: 72,
    kerbsAndBumps: 90,
    stressAndBrakes: 74,
    dominantLabel: 'Zebras Altas & Fluxo Técnico',
    weaknessHint: 'Suspensão frágil sofre nas chicanes e saídas rápidas.',
  },
  barcelona: {
    highSpeed: 64,
    aeroDownforce: 92,
    technicalTight: 64,
    kerbsAndBumps: 62,
    stressAndBrakes: 74,
    dominantLabel: 'Teste Completo de Aerodinâmica',
    weaknessHint: 'Expõe desequilíbrio entre frente e traseira em curvas longas.',
  },
  interlagos: {
    highSpeed: 74,
    aeroDownforce: 76,
    technicalTight: 66,
    kerbsAndBumps: 72,
    stressAndBrakes: 68,
    dominantLabel: 'Híbrido (Subida + Miolo Técnico)',
    weaknessHint: 'Premia o pacote mais equilibrado entre motor e chassi.',
  },
  bahrain: {
    highSpeed: 78,
    aeroDownforce: 58,
    technicalTight: 64,
    kerbsAndBumps: 60,
    stressAndBrakes: 88,
    dominantLabel: 'Tração, Freadas & Desgaste',
    weaknessHint: 'Asfalto abrasivo pune suspensão traseira e freios.',
  },
  austin: {
    highSpeed: 70,
    aeroDownforce: 86,
    technicalTight: 74,
    kerbsAndBumps: 88,
    stressAndBrakes: 74,
    dominantLabel: 'Ondulado & Curvas Combinadas',
    weaknessHint: 'Carros duros demais perdem tempo no setor 1 e no estádio.',
  },
  melbourne: {
    highSpeed: 76,
    aeroDownforce: 74,
    technicalTight: 58,
    kerbsAndBumps: 70,
    stressAndBrakes: 64,
    dominantLabel: 'Velocidade Média-Alta & Agilidade',
    weaknessHint: 'Mudanças de direção rápidas penalizam chassi pesado.',
  },
  abudhabi: {
    highSpeed: 76,
    aeroDownforce: 70,
    technicalTight: 70,
    kerbsAndBumps: 62,
    stressAndBrakes: 78,
    dominantLabel: 'Equilíbrio Geral & Tração',
    weaknessHint: 'Setor 3 travado cobra preço de carros feitos só para reta.',
  },
};

function seededRng(seed: number) {
  let a = seed >>> 0;
  return function () {
    let t = (a += 0x6d2b79f5);
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function hashStr(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return Math.abs(h);
}

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

export function getCircuitCarProfile(circuit: CircuitData): CircuitCarProfile {
  if (circuit.carProfile) return circuit.carProfile;
  const override = CIRCUIT_PROFILE_OVERRIDES[circuit.id];
  if (override) return override;

  if (circuit.trackType === 'Alta Velocidade') {
    return {
      highSpeed: 88,
      aeroDownforce: 48,
      technicalTight: 38,
      kerbsAndBumps: 55,
      stressAndBrakes: 72,
      dominantLabel: 'Alta Velocidade',
      weaknessHint: 'Exige motor forte e baixo arrasto aerodinâmico.',
    };
  }
  if (circuit.trackType === 'Downforce') {
    return {
      highSpeed: 48,
      aeroDownforce: 88,
      technicalTight: 72,
      kerbsAndBumps: 66,
      stressAndBrakes: 68,
      dominantLabel: 'Alto Downforce',
      weaknessHint: 'Asa dianteira e assoalho definem o tempo de volta.',
    };
  }
  if (circuit.trackType === 'Rua') {
    return {
      highSpeed: 36,
      aeroDownforce: 72,
      technicalTight: 90,
      kerbsAndBumps: 88,
      stressAndBrakes: 84,
      dominantLabel: 'Rua & Travado',
      weaknessHint: 'Suspensão macia, chassi ágil e freios estáveis fazem a diferença.',
    };
  }
  return {
    highSpeed: 68,
    aeroDownforce: 68,
    technicalTight: 64,
    kerbsAndBumps: 66,
    stressAndBrakes: 66,
    dominantLabel: 'Circuito Híbrido',
    weaknessHint: 'Equilíbrio geral entre todos os departamentos.',
  };
}

export function getMaxFactorySlots(team: TeamData): number {
  const combined = team.facilities.simulador + team.facilities.tunelVento;
  return combined >= 8 ? 3 : 2;
}

export function getTeamRdBudgetLimitM(team: TeamData): number {
  const scale = TIER_BUDGET_SCALE[team.tier];
  if (team.tier === 'F1') {
    // Realistic F1 in-season development budget pool (~$16M to $26M/year)
    return Number(clamp(team.budget * 0.165, 15, 26).toFixed(1));
  }
  return Number(Math.max(1.8, (12 + (team.carRating - 40) * 0.18) * scale).toFixed(1));
}

function deriveInitialDepartments(team: TeamData, seed: number): Record<CarDeptKey, DepartmentProfile> {
  const rng = seededRng(seed + hashStr(team.id));
  const dna = TEAM_DEPT_DNA[team.id];
  const avgStaff =
    team.staff.length > 0
      ? team.staff.reduce((sum, s) => sum + s.rating, 0) / team.staff.length
      : team.carRating;

  const makeDept = (key: CarDeptKey, baseEff: number, headTitle: string): DepartmentProfile => {
    const eff = Math.round(clamp(dna?.[key] ?? baseEff + (rng() - 0.5) * 10, 56, 97));
    const lvl = clamp(Math.round((eff - 55) / 8.5), 1, 5);
    const specialty =
      eff >= 88
        ? 'Referência do grid'
        : eff >= 79
          ? 'Alta eficiência'
          : eff >= 70
            ? 'Competitivo'
            : 'Em reestruturação';
    return { efficiency: eff, level: lvl, headTitle, specialty };
  };

  return {
    aero: makeDept('aero', team.upgrades.aero * 0.72 + team.facilities.tunelVento * 5, 'Chefe de Aerodinâmica'),
    motor: makeDept('motor', team.upgrades.motor * 0.8 + avgStaff * 0.16, 'Diretor de Powertrain'),
    suspensao: makeDept(
      'suspensao',
      (team.upgrades.chassi + team.upgrades.pneus) * 0.36 + team.facilities.simulador * 4.5,
      'Engenheiro-Chefe de Suspensão'
    ),
    chassi: makeDept('chassi', team.upgrades.chassi * 0.74 + team.facilities.simulador * 4.4, 'Diretor de Chassi'),
    confiabilidade: makeDept(
      'confiabilidade',
      team.upgrades.confiabilidade * 0.72 + avgStaff * 0.24,
      'Chefe de Confiabilidade'
    ),
  };
}

function deriveInitialComponents(team: TeamData, seed: number): Record<CarComponentId, number> {
  const rng = seededRng(seed + hashStr(team.id) * 17);
  const spread = (base: number, amp = 3) => Math.round(clamp(base + (rng() - 0.5) * amp * 2, 28, 99));
  const u = team.upgrades;
  const suspBase = Math.round(u.chassi * 0.55 + u.pneus * 0.45);
  const raw: Record<CarComponentId, number> = {
    front_wing: spread(u.aero, 2.5),
    floor_diffuser: spread(u.aero, 3),
    rear_wing: spread(u.aero * 0.65 + u.motor * 0.35, 2.5),
    ice_power: spread(u.motor, 2.5),
    ers_hybrid: spread(u.motor * 0.8 + u.confiabilidade * 0.2, 2.5),
    front_susp: spread(suspBase, 2.5),
    rear_susp: spread(u.pneus * 0.6 + u.chassi * 0.4, 2.5),
    monocoque: spread(u.chassi, 2.5),
    brakes_cooling: spread(u.chassi * 0.55 + u.confiabilidade * 0.45, 2.5),
    gearbox_pu_rel: spread(u.confiabilidade, 2.5),
    hydraulics_cooling: spread(u.confiabilidade, 3),
  };
  // Re-center initial component mean strictly to team.carRating so no team receives a free global pace bias
  const keys = Object.keys(raw) as CarComponentId[];
  const mean = keys.reduce((sum, k) => sum + raw[k], 0) / keys.length;
  const offset = team.carRating - mean;
  if (Math.abs(offset) >= 0.4) {
    keys.forEach((k) => {
      raw[k] = Math.round(clamp(raw[k] + offset, 28, 99));
    });
  }
  return raw;
}

export function createEmptyCarDevelopment(teams: TeamData[], seed = 1001): CarDevelopmentState {
  const teamMap: Record<string, TeamCarDevelopment> = {};
  teams.forEach((team) => {
    teamMap[team.id] = {
      components: deriveInitialComponents(team, seed),
      exclusiveComponents: {},
      departments: deriveInitialDepartments(team, seed),
      rdBudgetTotalM: getTeamRdBudgetLimitM(team),
      rdBudgetSpentM: 0,
      queue: [],
    };
  });
  return {
    teams: teamMap,
    history: [],
  };
}

export function ensureTeamCarDev(team: TeamData, state: CareerState): TeamCarDevelopment {
  const existing = state.carDevelopment?.teams?.[team.id];
  if (existing && existing.components && existing.departments) {
    return {
      ...existing,
      exclusiveComponents: existing.exclusiveComponents ?? {},
      queue: Array.isArray(existing.queue) ? existing.queue : [],
      rdBudgetTotalM:
        typeof existing.rdBudgetTotalM === 'number' && existing.rdBudgetTotalM > 0
          ? existing.rdBudgetTotalM
          : getTeamRdBudgetLimitM(team),
      rdBudgetSpentM:
        typeof existing.rdBudgetSpentM === 'number' && existing.rdBudgetSpentM >= 0
          ? existing.rdBudgetSpentM
          : 0,
    };
  }
  return {
    components: deriveInitialComponents(team, state.seed ?? 1001),
    exclusiveComponents: {},
    departments: deriveInitialDepartments(team, state.seed ?? 1001),
    rdBudgetTotalM: getTeamRdBudgetLimitM(team),
    rdBudgetSpentM: 0,
    queue: [],
  };
}

export function ensureCarDevelopment(state: CareerState): CarDevelopmentState {
  const prev = state.carDevelopment;
  const teamsOut: Record<string, TeamCarDevelopment> = {};
  state.teams.forEach((t) => {
    teamsOut[t.id] = ensureTeamCarDev(t, state);
  });
  return {
    teams: teamsOut,
    history: Array.isArray(prev?.history) ? prev!.history : [],
    lastEvaluatedRoundKey: prev?.lastEvaluatedRoundKey,
  };
}

/**
 * Syncs team.upgrades and team.carRating from individual component ratings cleanly.
 */
export function syncLegacyUpgradesFromComponents(
  team: TeamData,
  components: Record<CarComponentId, number>
): TeamData {
  const nextAero = Math.round((components.front_wing + components.floor_diffuser + components.rear_wing) / 3);
  const nextMotor = Math.round((components.ice_power * 0.6 + components.ers_hybrid * 0.4));
  const nextChassi = Math.round((components.monocoque * 0.5 + components.brakes_cooling * 0.25 + components.front_susp * 0.25));
  const nextPneus = Math.round(components.rear_susp * 0.65 + components.front_susp * 0.35);
  const nextRel = Math.round((components.gearbox_pu_rel + components.hydraulics_cooling) / 2);

  const upgrades: CarUpgrades = {
    aero: clamp(nextAero, 1, 99),
    motor: clamp(nextMotor, 1, 99),
    chassi: clamp(nextChassi, 1, 99),
    confiabilidade: clamp(nextRel, 1, 99),
    pneus: clamp(nextPneus, 1, 99),
  };
  const carRating = Math.round((upgrades.aero + upgrades.motor + upgrades.chassi + upgrades.confiabilidade + upgrades.pneus) / 5);
  return {
    ...team,
    upgrades,
    carRating: clamp(carRating, 1, 99),
  };
}

/**
 * Computes effective per-component ratings combining team components + player-only exclusives + legacy branch exclusive bonuses.
 */
export function getEffectiveComponentRatings(
  team: TeamData,
  state: CareerState,
  isPlayer: boolean
): Record<CarComponentId, number> {
  const dev = ensureTeamCarDev(team, state);
  const exclComp = isPlayer ? dev.exclusiveComponents : {};
  const exclBranch = isPlayer ? state.exclusiveUpgrades ?? {} : {};
  const out = {} as Record<CarComponentId, number>;
  CAR_COMPONENTS.forEach((def) => {
    const base = dev.components[def.id] ?? team.upgrades[def.legacyBranch];
    const bonus = (exclComp[def.id] ?? 0) + (exclBranch[def.legacyBranch] ?? 0);
    out[def.id] = clamp(Math.round(base + bonus), 1, 99);
  });
  return out;
}

export interface CarCircuitPerformance {
  paceDeltaSec: number; // negative = faster on this track, positive = slower
  reliabilityMult: number; // <1 safer, >1 more fragile
  tyreWearMult: number; // <1 gentler wear, >1 harsher wear
  fitScore: number; // 0-100 visual compatibility
  highSpeedScore: number;
  aeroScore: number;
  tightScore: number;
  kerbsScore: number;
  brakesRelScore: number;
  strengthLabel: string;
  weaknessLabel: string;
}

/**
 * Evaluates how well a car's specific components match a circuit's demands.
 * Centered relative to the team's own baseline rating so overall tier balance stays faithful
 * while high-speed vs tight/bumpy track swings feel dramatic and authentic!
 */
export function computeCarCircuitPerformance(
  team: TeamData,
  circuit: CircuitData,
  state: CareerState,
  isPlayer: boolean
): CarCircuitPerformance {
  const profile = getCircuitCarProfile(circuit);
  const comp = getEffectiveComponentRatings(team, state, isPlayer);
  const base = team.carRating;

  const highSpeedScore = Math.round(comp.ice_power * 0.52 + comp.rear_wing * 0.30 + comp.ers_hybrid * 0.18);
  const aeroScore = Math.round(comp.floor_diffuser * 0.48 + comp.front_wing * 0.34 + comp.rear_wing * 0.18);
  const tightScore = Math.round(comp.monocoque * 0.40 + comp.front_susp * 0.32 + comp.front_wing * 0.16 + comp.ers_hybrid * 0.12);
  const kerbsScore = Math.round(comp.rear_susp * 0.50 + comp.front_susp * 0.35 + comp.monocoque * 0.15);
  const brakesRelScore = Math.round(comp.brakes_cooling * 0.42 + comp.gearbox_pu_rel * 0.34 + comp.hydraulics_cooling * 0.24);

  const wSum =
    profile.highSpeed +
    profile.aeroDownforce +
    profile.technicalTight +
    profile.kerbsAndBumps +
    profile.stressAndBrakes;

  const weightedRating =
    (highSpeedScore * profile.highSpeed +
      aeroScore * profile.aeroDownforce +
      tightScore * profile.technicalTight +
      kerbsScore * profile.kerbsAndBumps +
      brakesRelScore * profile.stressAndBrakes) /
    Math.max(1, wSum);

  // Clear circuit swing so engine rockets fly at Monza and struggle at Monaco!
  // Slightly softer than 0.042 to preserve baseline qualifying competitiveness while remaining unmistakable.
  const rawDelta = weightedRating - base;
  const paceDeltaSec = Number(clamp(-rawDelta * 0.036, -0.45, 0.45).toFixed(3));

  const relBase = Math.round(comp.gearbox_pu_rel * 0.55 + comp.hydraulics_cooling * 0.45);
  const stressFactor = 0.85 + (profile.stressAndBrakes / 100) * 0.35;
  const reliabilityMult = Number(clamp((1 - (relBase - 78) * 0.015) * stressFactor, 0.52, 1.55).toFixed(3));

  const suspAvg = (comp.rear_susp * 0.65 + comp.front_susp * 0.35);
  const kerbStress = 0.94 + (profile.kerbsAndBumps / 100) * 0.12;
  const tyreWearMult = Number(clamp((1 - (suspAvg - base) * 0.008) * kerbStress, 0.86, 1.16).toFixed(3));

  const axes = [
    { label: 'Velocidade de reta', val: highSpeedScore, weight: profile.highSpeed },
    { label: 'Downforce de curva', val: aeroScore, weight: profile.aeroDownforce },
    { label: 'Agilidade em travadas', val: tightScore, weight: profile.technicalTight },
    { label: 'Zebras e ondulações', val: kerbsScore, weight: profile.kerbsAndBumps },
    { label: 'Freios & refrigeração', val: brakesRelScore, weight: profile.stressAndBrakes },
  ];
  const sortedByDelta = [...axes].sort((a, b) => b.val - base - (a.val - base));
  const fitScore = Math.round(clamp(58 + rawDelta * 4.8 + (weightedRating - 75) * 0.45, 18, 99));

  return {
    paceDeltaSec,
    reliabilityMult,
    tyreWearMult,
    fitScore,
    highSpeedScore,
    aeroScore,
    tightScore,
    kerbsScore,
    brakesRelScore,
    strengthLabel: sortedByDelta[0].label,
    weaknessLabel: sortedByDelta[sortedByDelta.length - 1].label,
  };
}

export interface DevelopmentQuote {
  component: CarComponentDef;
  dept: DepartmentProfile;
  currentRating: number;
  rpCost: number;
  budgetCostM: number;
  rounds: number;
  successChance: number;
  partialChance: number;
  failChance: number;
  potentialGain: number;
  partialGain: number;
  budgetRemainingM: number;
  slotsUsed: number;
  slotsMax: number;
  canStart: boolean;
  blockReason?: string;
}

export function quoteComponentDevelopment(
  state: CareerState,
  teamId: string,
  componentId: CarComponentId,
  scope: DevelopmentRisk,
  shareWithMate: boolean
): DevelopmentQuote {
  const team = state.teams.find((t) => t.id === teamId) ?? state.teams[0];
  const dev = ensureTeamCarDev(team, state);
  const component = CAR_COMPONENTS.find((c) => c.id === componentId)!;
  const dept = dev.departments[component.dept];
  const cfg = DEV_SCOPE_CONFIG[scope];
  const exclBonus = dev.exclusiveComponents[componentId] ?? 0;
  const currentRating = clamp((dev.components[componentId] ?? team.carRating) + exclBonus, 1, 99);

  const scale = TIER_BUDGET_SCALE[team.tier];
  const lvlMult = 1 + Math.max(0, currentRating - 55) * 0.018;
  const rpCost = Math.max(25, Math.round(component.baseRpCost * cfg.rpMult * lvlMult));
  const exclDiscount = shareWithMate ? 1.0 : 0.85;
  const budgetCostM = Number(Math.max(0.2, component.baseBudgetM * cfg.budgetMult * scale * exclDiscount * (0.9 + Math.max(0, currentRating - 60) * 0.008)).toFixed(1));

  // Department efficiency & facilities influence manufacturing time and failure rate
  const tunnelHelp = component.dept === 'aero' ? (team.facilities.tunelVento - 3) * 0.035 : 0;
  const simHelp = component.dept === 'suspensao' || component.dept === 'chassi' ? (team.facilities.simulador - 3) * 0.03 : 0;
  const effDelta = (dept.efficiency - 75) * 0.0045;

  const failChance = Number(clamp(cfg.baseFail - effDelta - tunnelHelp - simHelp, 0.04, 0.56).toFixed(2));
  const partialChance = Number(clamp(cfg.basePartial - effDelta * 0.35, 0.1, 0.38).toFixed(2));
  const successChance = Number(clamp(1 - failChance - partialChance, 0.18, 0.9).toFixed(2));

  const speedCut = dept.efficiency >= 90 || (component.dept === 'aero' && team.facilities.tunelVento >= 5) ? 1 : 0;
  const rounds = Math.max(1, component.baseRounds + cfg.roundDelta - speedCut);

  const budgetRemainingM = Number(Math.max(0, dev.rdBudgetTotalM - dev.rdBudgetSpentM).toFixed(1));
  const slotsMax = getMaxFactorySlots(team);
  const slotsUsed = dev.queue.length;
  const alreadyQueued = dev.queue.some((q) => q.componentId === componentId);

  let blockReason: string | undefined;
  if (currentRating >= 99) blockReason = 'Componente no nível máximo (99).';
  else if (alreadyQueued) blockReason = 'Já existe peça em fabricação para este componente.';
  else if (slotsUsed >= slotsMax) blockReason = `Fábrica lotada (${slotsUsed}/${slotsMax} linhas ocupadas).`;
  else if (state.resourcePoints < rpCost) blockReason = `PR insuficiente (precisa ${rpCost} PR).`;
  else if (budgetRemainingM < budgetCostM) blockReason = `Orçamento de P&D insuficiente (restam US$ ${budgetRemainingM.toFixed(1)}M).`;

  return {
    component,
    dept,
    currentRating,
    rpCost,
    budgetCostM,
    rounds,
    successChance,
    partialChance,
    failChance,
    potentialGain: cfg.gain,
    partialGain: cfg.partialGain,
    budgetRemainingM,
    slotsUsed,
    slotsMax,
    canStart: !blockReason,
    blockReason,
  };
}

export function startComponentDevelopment(
  state: CareerState,
  componentId: CarComponentId,
  scope: DevelopmentRisk,
  shareWithMate: boolean
): { ok: boolean; state: CareerState; message: string } {
  const team = state.teams.find((t) => t.drivers.includes(state.player.id));
  if (!team) return { ok: false, state, message: 'Equipe não encontrada.' };

  const quote = quoteComponentDevelopment(state, team.id, componentId, scope, shareWithMate);
  if (!quote.canStart) {
    return { ok: false, state, message: quote.blockReason ?? 'Não foi possível iniciar o projeto.' };
  }

  const carDev = ensureCarDevelopment(state);
  const teamDev = { ...carDev.teams[team.id] };
  const order: ManufacturingOrder = {
    id: `mfg_${team.id}_${componentId}_${state.year}_${state.round}_${Date.now()}`,
    teamId: team.id,
    componentId,
    componentLabel: quote.component.label,
    dept: quote.component.dept,
    scope,
    shareWithMate,
    rpCost: quote.rpCost,
    budgetCostM: quote.budgetCostM,
    totalRounds: quote.rounds,
    roundsRemaining: quote.rounds,
    startedRound: state.round,
    startedYear: state.year,
    successChance: quote.successChance,
    partialChance: quote.partialChance,
    failChance: quote.failChance,
    potentialGain: quote.potentialGain,
  };

  teamDev.rdBudgetSpentM = Number((teamDev.rdBudgetSpentM + quote.budgetCostM).toFixed(1));
  teamDev.queue = [...teamDev.queue, order];

  return {
    ok: true,
    message: `${order.componentLabel} entrou na fábrica (${order.roundsRemaining} corrida(s) · US$ ${order.budgetCostM.toFixed(1)}M).`,
    state: {
      ...state,
      resourcePoints: state.resourcePoints - quote.rpCost,
      carDevelopment: {
        ...carDev,
        teams: { ...carDev.teams, [team.id]: teamDev },
      },
      player: {
        ...state.player,
        stats: {
          ...state.player.stats,
          relacaoEquipe: clamp(state.player.stats.relacaoEquipe + (shareWithMate ? 2 : -4), 10, 100),
        },
      },
    },
  };
}

export function rushManufacturingOrder(
  state: CareerState,
  orderId: string
): { ok: boolean; state: CareerState; message: string } {
  const team = state.teams.find((t) => t.drivers.includes(state.player.id));
  if (!team) return { ok: false, state, message: 'Equipe não encontrada.' };
  const carDev = ensureCarDevelopment(state);
  const teamDev = { ...carDev.teams[team.id] };
  const idx = teamDev.queue.findIndex((o) => o.id === orderId);
  if (idx < 0) return { ok: false, state, message: 'Projeto não encontrado na fila.' };
  const order = teamDev.queue[idx];
  if (order.rushed || order.roundsRemaining <= 1) {
    return { ok: false, state, message: 'Este projeto já está no prazo mínimo de fabricação.' };
  }
  const extraBudget = Number(Math.max(0.2, order.budgetCostM * 0.35).toFixed(1));
  const rem = Number((teamDev.rdBudgetTotalM - teamDev.rdBudgetSpentM).toFixed(1));
  if (rem < extraBudget) {
    return { ok: false, state, message: `Orçamento insuficiente para acelerar (precisa US$ ${extraBudget.toFixed(1)}M).` };
  }

  const nextFail = Number(clamp(order.failChance + 0.12, 0.05, 0.72).toFixed(2));
  const nextSuccess = Number(clamp(1 - nextFail - order.partialChance, 0.12, 0.9).toFixed(2));
  const updatedOrder: ManufacturingOrder = {
    ...order,
    roundsRemaining: order.roundsRemaining - 1,
    budgetCostM: Number((order.budgetCostM + extraBudget).toFixed(1)),
    failChance: nextFail,
    successChance: nextSuccess,
    rushed: true,
  };
  teamDev.rdBudgetSpentM = Number((teamDev.rdBudgetSpentM + extraBudget).toFixed(1));
  teamDev.queue = teamDev.queue.map((o, i) => (i === idx ? updatedOrder : o));

  return {
    ok: true,
    message: `${order.componentLabel} acelerado (-1 corrida · +US$ ${extraBudget.toFixed(1)}M · risco de falha +12%).`,
    state: {
      ...state,
      carDevelopment: {
        ...carDev,
        teams: { ...carDev.teams, [team.id]: teamDev },
      },
    },
  };
}

export function cancelManufacturingOrder(
  state: CareerState,
  orderId: string
): { ok: boolean; state: CareerState; message: string } {
  const team = state.teams.find((t) => t.drivers.includes(state.player.id));
  if (!team) return { ok: false, state, message: 'Equipe não encontrada.' };
  const carDev = ensureCarDevelopment(state);
  const teamDev = { ...carDev.teams[team.id] };
  const order = teamDev.queue.find((o) => o.id === orderId);
  if (!order) return { ok: false, state, message: 'Projeto não encontrado.' };

  const refundM = Number((order.budgetCostM * 0.5).toFixed(1));
  teamDev.rdBudgetSpentM = Number(Math.max(0, teamDev.rdBudgetSpentM - refundM).toFixed(1));
  teamDev.queue = teamDev.queue.filter((o) => o.id !== orderId);

  return {
    ok: true,
    message: `Projeto cancelado. Reembolso de US$ ${refundM.toFixed(1)}M ao orçamento de P&D.`,
    state: {
      ...state,
      carDevelopment: {
        ...carDev,
        teams: { ...carDev.teams, [team.id]: teamDev },
      },
    },
  };
}

function resolveOrderOutcome(
  order: ManufacturingOrder,
  rng: () => number
): { outcome: DevelopmentLogEntry['outcome']; delta: number; note: string } {
  const roll = rng();
  const cfg = DEV_SCOPE_CONFIG[order.scope];
  if (roll < order.successChance) {
    const notes = SUCCESS_NOTES[order.dept];
    return {
      outcome: 'sucesso_total',
      delta: order.potentialGain,
      note: notes[Math.floor(rng() * notes.length)],
    };
  }
  if (roll < order.successChance + order.partialChance) {
    return {
      outcome: 'sucesso_parcial',
      delta: cfg.partialGain,
      note: 'Ganho menor que o simulado — a correlação na pista entregou apenas parte da evolução.',
    };
  }
  const fNotes = FAILURE_NOTES[order.dept];
  const delta = order.scope === 'agressivo' ? -1 : 0;
  return {
    outcome: 'falha',
    delta,
    note: `${fNotes[Math.floor(rng() * fNotes.length)]}${delta < 0 ? ' Houve leve regressão (-1).' : ''}`,
  };
}

export function advanceCarDevelopmentRound(
  state: CareerState,
  rngInput?: () => number
): { state: CareerState; news: NewsItem[]; completed: DevelopmentLogEntry[] } {
  const roundKey = `${state.year}_${state.round}`;
  const carDev = ensureCarDevelopment(state);
  if (carDev.lastEvaluatedRoundKey === roundKey) {
    return { state, news: [], completed: [] };
  }

  const rng = rngInput ?? seededRng(state.seed + state.year * 733 + state.round * 197);
  const playerTeam = state.teams.find((t) => t.drivers.includes(state.player.id));
  const nextTeams = state.teams.map((t) => ({ ...t, upgrades: { ...t.upgrades } }));
  const nextTeamDevs: Record<string, TeamCarDevelopment> = { ...carDev.teams };
  const newLogs: DevelopmentLogEntry[] = [];
  const news: NewsItem[] = [];

  nextTeams.forEach((team, tIdx) => {
    const isPlayerTeam = Boolean(playerTeam && team.id === playerTeam.id);
    const dev: TeamCarDevelopment = {
      ...nextTeamDevs[team.id],
      components: { ...nextTeamDevs[team.id].components },
      exclusiveComponents: { ...nextTeamDevs[team.id].exclusiveComponents },
      departments: { ...nextTeamDevs[team.id].departments },
      queue: nextTeamDevs[team.id].queue.map((o) => ({ ...o })),
    };

    const remainingQueue: ManufacturingOrder[] = [];
    let touchedComponents = false;

    dev.queue.forEach((order) => {
      const nextLeft = order.roundsRemaining - 1;
      if (nextLeft > 0) {
        remainingQueue.push({ ...order, roundsRemaining: nextLeft });
        return;
      }

      const res = resolveOrderOutcome(order, rng);
      if (res.delta !== 0) {
        if (isPlayerTeam && !order.shareWithMate) {
          const prevExcl = dev.exclusiveComponents[order.componentId] ?? 0;
          dev.exclusiveComponents[order.componentId] = clamp(prevExcl + res.delta, 0, 18);
        } else {
          dev.components[order.componentId] = clamp((dev.components[order.componentId] ?? team.carRating) + res.delta, 28, 99);
          touchedComponents = true;
        }
      }

      const entry: DevelopmentLogEntry = {
        id: `dlog_${team.id}_${order.componentId}_${state.year}_${state.round}_${Math.floor(rng() * 999)}`,
        year: state.year,
        round: state.round,
        teamId: team.id,
        teamName: team.shortName,
        componentId: order.componentId,
        componentLabel: order.componentLabel,
        dept: order.dept,
        scope: order.scope,
        outcome: res.outcome,
        delta: res.delta,
        isPlayerTeam,
        note: res.note,
      };
      newLogs.push(entry);

      if (isPlayerTeam) {
        news.push({
          id: `news_dev_${entry.id}`,
          dateLabel: `P&D · Etapa ${state.round}`,
          headline:
            res.outcome === 'sucesso_total'
              ? `Atualização validada: ${order.componentLabel} (+${res.delta})`
              : res.outcome === 'sucesso_parcial'
                ? `Entrega parcial: ${order.componentLabel} (+${res.delta})`
                : `Falha técnica: ${order.componentLabel} não rendeu na pista`,
          summary: res.note,
          category: 'Bastidores',
          highlight: res.outcome !== 'sucesso_parcial',
        });
      }
    });

    dev.queue = remainingQueue;

    // Subtle AI in-season R&D evolution respecting limited budgets (keeps grid dynamic!)
    if (
      !isPlayerTeam &&
      team.tier === state.tier &&
      state.round >= 2 &&
      state.round < state.calendar.length - 1 &&
      dev.queue.length === 0 &&
      rng() < 0.24
    ) {
      const targetComp = CAR_COMPONENTS[Math.floor(rng() * CAR_COMPONENTS.length)];
      const scale = TIER_BUDGET_SCALE[team.tier];
      const aiCost = Number((targetComp.baseBudgetM * scale).toFixed(1));
      if (dev.rdBudgetTotalM - dev.rdBudgetSpentM >= aiCost && (dev.components[targetComp.id] ?? team.carRating) < 96) {
        const dept = dev.departments[targetComp.dept];
        const effDelta = (dept.efficiency - 75) * 0.004;
        const failChance = clamp(0.2 - effDelta, 0.06, 0.42);
        const partialChance = 0.22;
        dev.rdBudgetSpentM = Number((dev.rdBudgetSpentM + aiCost).toFixed(1));
        dev.queue.push({
          id: `mfg_ai_${team.id}_${targetComp.id}_${state.year}_${state.round}`,
          teamId: team.id,
          componentId: targetComp.id,
          componentLabel: targetComp.label,
          dept: targetComp.dept,
          scope: rng() < 0.25 ? 'agressivo' : 'equilibrado',
          shareWithMate: true,
          rpCost: 0,
          budgetCostM: aiCost,
          totalRounds: Math.max(1, targetComp.baseRounds),
          roundsRemaining: Math.max(1, targetComp.baseRounds),
          startedRound: state.round,
          startedYear: state.year,
          successChance: Number(clamp(1 - failChance - partialChance, 0.3, 0.86).toFixed(2)),
          partialChance,
          failChance: Number(failChance.toFixed(2)),
          potentialGain: rng() < 0.3 ? 3 : 2,
        });
      }
    }

    if (touchedComponents) {
      nextTeams[tIdx] = syncLegacyUpgradesFromComponents(team, dev.components);
    }
    nextTeamDevs[team.id] = dev;
  });

  return {
    state: {
      ...state,
      teams: nextTeams,
      carDevelopment: {
        teams: nextTeamDevs,
        history: [...newLogs, ...carDev.history].slice(0, 40),
        lastEvaluatedRoundKey: roundKey,
      },
    },
    news,
    completed: newLogs,
  };
}

/**
 * Resets annual R&D budgets & clears exclusive parts on team switch while carrying component DNA forward.
 */
export function rolloverCarDevelopmentSeason(
  prevState: CareerState,
  nextTeams: TeamData[],
  playerChangedTeam: boolean
): CarDevelopmentState {
  const prevDev = ensureCarDevelopment(prevState);
  const teamsOut: Record<string, TeamCarDevelopment> = {};
  nextTeams.forEach((team) => {
    const old = prevDev.teams[team.id] ?? ensureTeamCarDev(team, prevState);
    const syncedComponents = { ...old.components };
    // Preserve earned component strengths faithfully; only nudge softly if regulation shifted team.upgrades
    CAR_COMPONENTS.forEach((def) => {
      const legacyVal = team.upgrades[def.legacyBranch];
      const compVal = syncedComponents[def.id] ?? legacyVal;
      const diff = legacyVal - compVal;
      syncedComponents[def.id] = clamp(Math.round(compVal + diff * 0.35), 28, 99);
    });
    const nextDepts = { ...old.departments };
    (Object.keys(nextDepts) as CarDeptKey[]).forEach((dk) => {
      const d = nextDepts[dk];
      const facBoost =
        dk === 'aero'
          ? team.facilities.tunelVento
          : dk === 'suspensao' || dk === 'chassi'
            ? team.facilities.simulador
            : 3;
      const nextEff = clamp(d.efficiency + (facBoost >= 5 ? 1 : facBoost <= 1 ? -1 : 0), 56, 98);
      nextDepts[dk] = {
        ...d,
        efficiency: nextEff,
        level: clamp(Math.round((nextEff - 55) / 8.5), 1, 5),
        specialty:
          nextEff >= 88
            ? 'Referência do grid'
            : nextEff >= 79
              ? 'Alta eficiência'
              : nextEff >= 70
                ? 'Competitivo'
                : 'Em reestruturação',
      };
    });

    teamsOut[team.id] = {
      components: syncedComponents,
      exclusiveComponents: playerChangedTeam && team.drivers.includes(prevState.player.id) ? {} : old.exclusiveComponents,
      departments: nextDepts,
      rdBudgetTotalM: getTeamRdBudgetLimitM(team),
      rdBudgetSpentM: 0,
      queue: [],
    };
  });

  return {
    teams: teamsOut,
    history: prevDev.history.slice(0, 40),
    lastEvaluatedRoundKey: undefined,
  };
}
