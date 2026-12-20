export type Tier = 'KART' | 'F4' | 'F3' | 'F2' | 'F1';

export type Personality = 'Agressivo' | 'Equilibrado' | 'Estrategico' | 'Carismatico';

export type Difficulty = 'Casual' | 'Piloto' | 'Lenda';

export type TireCompound = 'MACIO' | 'MEDIO' | 'DURO' | 'INTER' | 'CHUVA';

export type PaceMode = 'ATACAR' | 'NORMAL' | 'POUPAR';

export type ErsMode = 'COLHER' | 'NEUTRO' | 'ATACAR';

export type WeatherCondition = 'SECO' | 'GAROA' | 'CHUVA_FORTE' | 'SECANDO';

export type FlagState = 'VERDE' | 'AMARELA' | 'VSC' | 'SC' | 'VERMELHA';

export type SetupFeedback = 'longe' | 'perto' | 'no ponto';

export interface CarSetup {
  wing: number; // 0 (reta) .. 100 (curva)
  suspension: number; // 0 (macia) .. 100 (dura)
  brake: number; // 0 (dianteiro) .. 100 (traseiro)
}

export interface WeatherForecast {
  initialWeather: WeatherCondition;
  rainStartLapTrue: number | null;
  rainPredictedLap: number | null;
  rainProbabilityPct: number;
  headline: string;
  willActuallyRain: boolean;
}

export type SkillKey =
  | 'ritmo'
  | 'racecraft'
  | 'pneus'
  | 'chuva'
  | 'largada'
  | 'qualificacao'
  | 'defesa'
  | 'ultrapassagem'
  | 'resistencia';

export type HelmetPattern = 'stripes' | 'half' | 'flame' | 'geometric' | 'arrow' | 'halo';
export type HelmetVisorStyle = 'transparente' | 'fume' | 'espelhada';

export interface HelmetConfig {
  primary: string;
  secondary: string;
  visor: string;
  pattern: HelmetPattern;
  visorStyle?: HelmetVisorStyle;
  number?: number;
}

export type LiveryPattern = 'nenhuma' | 'central' | 'lateral' | 'diagonal' | 'carbono';
export type LiveryFinish = 'brilhante' | 'fosco' | 'cromado';

export interface CarLivery {
  primaryColor: string;
  secondaryColor: string;
  pattern: LiveryPattern;
  wheelColor: string;
  finish: LiveryFinish;
  carNumber: number;
  driverSurname: string;
  unlockedCarbon?: boolean;
  unlockedChrome?: boolean;
}

export interface DriverStats {
  reputacao: number; // 0-100
  fama: number; // 0-100
  popularidade?: number; // 0-100 (default 30)
  moral: number; // 0-100
  confiancaEngenheiro: number; // 0-100
  relacaoEquipe: number; // 0-100
  formaFisica: number; // 0-100
  foco: number; // 0-100
}

export interface PlayerProfile {
  id: string;
  name: string;
  surname: string;
  number: number;
  nationality: string;
  flag: string;
  age: number;
  personality: Personality;
  helmet: HelmetConfig;
  livery?: CarLivery;
  skills: Record<SkillKey, number>;
  xp: number;
  stats: DriverStats;
  traits: string[];
  balance: number; // money in $ thousands (e.g. 250 = $250k)
  salary: number; // annual salary in $ thousands
  contractYearsLeft: number;
  role: 'Primeiro Piloto' | 'Segundo Piloto' | 'Igualdade';
  isOwnerModeUnlocked: boolean;
  isTeamOwner: boolean;
  ownedTeamId?: string;
}

export interface CarUpgrades {
  aero: number; // 1-100
  motor: number; // 1-100
  chassi: number; // 1-100
  confiabilidade: number; // 1-100
  pneus: number; // 1-100
}

export interface TeamFacilities {
  simulador: number; // 1-5
  tunelVento: number; // 1-5
  academia: number; // 1-5
}

export interface StaffMember {
  role: 'Engenheiro de Corrida' | 'Estrategista Chefe' | 'Chefe de Mecânicos';
  name: string;
  rating: number; // 50-99
  trait: string;
  morale: number; // 0-100
}

export interface TeamData {
  id: string;
  tier: Tier;
  name: string;
  shortName: string;
  abbr: string;
  logoUrl?: string; // Ready for drop-in real logo URL
  primaryColor: string;
  secondaryColor: string;
  carModel: string;
  engine: string;
  chassis: string;
  baseCity: string;
  baseCountry: string;
  baseFlag: string;
  carRating: number; // overall 1-100
  upgrades: CarUpgrades;
  facilities: TeamFacilities;
  staff: StaffMember[];
  budget: number; // $ millions
  sponsors: string[];
  pastPositions: number[]; // championship positions by recent year
  drivers: string[]; // driver ids
}

export type DriverArchetype =
  | 'Agressivo'
  | 'Cirúrgico'
  | 'Calculista'
  | 'Especialista em Chuva'
  | 'Classificador'
  | 'Mestre dos Pneus'
  | 'Veterano Frio'
  | 'Jovem Explosivo';

export interface AIDriver {
  id: string;
  name: string;
  surname: string;
  number: number;
  nationality: string;
  flag: string;
  age: number;
  teamId: string;
  tier: Tier;
  rating: number; // overall pace 40-99
  racecraft: number;
  wetSkill: number;
  consistency: number;
  salary: number;
  contractYears: number;
  potential: number;
  aggression?: number; // 35-99: overtake boldness, hard defense, incident risk
  experience?: number; // 20-99: chaos/wet/restart composure & strategy sense
  tyreManagement?: number; // 35-99: tyre degradation & stint flexibility
  qualifyingPace?: number; // 35-99: single-lap peak speed (Q1/Q2/Q3)
  pressureComposure?: number; // 35-99: resistance to mistakes under pressure
  archetype?: DriverArchetype;
  retired?: boolean;
  isFreeAgent?: boolean;
  isPlayer?: boolean;
}

export interface CircuitData {
  id: string;
  name: string;
  gpName: string;
  country: string;
  city: string;
  flag: string;
  tiers: Tier[];
  laps: number;
  lengthKm: number;
  tyreWear: 'Baixo' | 'Médio' | 'Alto';
  trackType: 'Alta Velocidade' | 'Downforce' | 'Híbrido' | 'Rua';
  overtakeDifficulty: number; // 0.2 (easy) to 0.9 (hard)
  rainChance: number; // 0-1
  baseLapSec: number;
  svgPath: string; // normalized to 0..400 x 0..260
  pitPath?: string;
}

export interface RaceWeekendResult {
  round: number;
  circuitId: string;
  gpName: string;
  year: number;
  tier: Tier;
  gridPos: number;
  finishPos: number;
  points: number;
  fastestLap: boolean;
  pole: boolean;
  dnf: boolean;
  dnfReason?: string;
  driverOfTheDay?: string;
  wasWet?: boolean;
  ledAllLaps?: boolean;
  hadRedFlag?: boolean;
  minTyreHealth?: number;
  totalTimeSec?: number;
  pitError?: boolean;
  beatRival?: boolean;
  isSprintWeekend?: boolean;
  sprintFinishPos?: number;
  sprintPoints?: number;
  simulated?: boolean;
  podium: { driverId: string; name: string; teamId: string; color: string; pos: number }[];
  standingsSnapshot?: { driverId: string; pos: number }[];
  lapPositions?: { lap: number; positions: Record<string, number> }[];
}

export type SocialRole = 'Torcedor' | 'Jornalista' | 'Equipe' | 'Rival';

export interface SocialPostChoiceOption {
  id: 'provocar' | 'ignorar' | 'responder';
  label: string;
  effectSummary: string;
  popDelta?: number;
  moralDelta?: number;
  rivalDelta?: number;
  teamRelDelta?: number;
}

export interface SocialPost {
  id: string;
  authorName: string;
  handle: string;
  initials: string;
  avatarColor: string;
  role: SocialRole;
  text: string;
  timeLabel: string;
  likes: number;
  gpName: string;
  year: number;
  round: number;
  provocative?: boolean;
  templateId?: string;
  choice?: {
    prompt: string;
    options: SocialPostChoiceOption[];
    resolvedOptionId?: SocialPostChoiceOption['id'];
    resolvedSummary?: string;
  };
}

export interface CareerYearRecord {
  year: number;
  tier: Tier;
  teamId: string;
  teamName: string;
  teamColor: string;
  position: number;
  points: number;
  wins: number;
  podiums: number;
  poles: number;
  fastestLaps: number;
  avgGrid: number;
  avgFinish: number;
  champion: boolean;
}

export interface EventOption {
  id: string;
  label: string;
  riskTag: string; // e.g. "Baixo Risco", "Alto Risco", "Seguro"
  rewardHint: string;
  effects: {
    stats?: Partial<DriverStats>;
    xp?: number;
    balance?: number;
    rivalDelta?: number;
    unlockTrait?: string;
    setFlag?: string;
    nextRaceBonus?: number; // pace bonus in seconds
    resourcePoints?: number;
  };
  outcomeText: string;
}

export type EventCategory =
  | 'Imprensa e Mídia'
  | 'Companheiro de Equipe'
  | 'Política de Equipe'
  | 'Patrocinadores e Dinheiro'
  | 'Vida Pessoal'
  | 'Dilemas de Corrida';

export interface NarrativeEvent {
  id: string;
  category: EventCategory;
  title: string;
  description: string;
  minTier?: Tier;
  maxTier?: Tier;
  minAge?: number;
  minPopularity?: number;
  requiresFlag?: string;
  personalityBonus?: Personality;
  options: EventOption[];
}

export interface AchievementDef {
  id: string;
  title: string;
  description: string;
  category: 'Corrida' | 'Carreira' | 'Rivalidade' | 'Gestão' | 'Especial';
  xpReward: number;
  fameReward: number;
  icon: string;
}

export interface ContractOffer {
  id: string;
  teamId: string;
  tier: Tier;
  teamName: string;
  teamColor: string;
  carRating: number;
  salary: number; // $k/year
  years: number;
  role: 'Primeiro Piloto' | 'Segundo Piloto' | 'Igualdade';
  winBonus: number;
  targetPosition: number;
  exitClause: string;
  hasExitClause?: boolean;
  isSecretMeeting?: boolean;
  isReserve?: boolean;
  exitClauseActive?: boolean;
  contractReason?: string;
  isPreContract?: boolean;
  competingTeamName?: string;
  managerNote: string;
}

export type NegotiationMood = 'frio' | 'neutro' | 'animado';

export interface NegotiationTerms {
  salaryBoostPct: 0 | 10 | 25 | 50;
  years: 1 | 2 | 3;
  exitClause: boolean;
  role: 'Primeiro Piloto' | 'Segundo Piloto' | 'Igualdade';
}

export interface NegotiationRoundEntry {
  round: number;
  playerSummary: string;
  teamReply: string;
  mood: NegotiationMood;
}

export interface NegotiationState {
  offerId: string;
  round: number; // 0..3 completed rounds
  maxRounds: number; // always 3
  status: 'open' | 'accepted' | 'rejected' | 'declined';
  mood: NegotiationMood;
  baseOffer: ContractOffer;
  currentOffer: ContractOffer;
  history: NegotiationRoundEntry[];
}

export interface RdAllocation {
  aero: number;
  motor: number;
  chassi: number;
  confiabilidade: number;
  pneus: number;
}

export interface OwnerBudgetLedger {
  year: number;
  constructorPos: number;
  constructorTarget: number;
  prizeIncomeM: number;
  sponsorIncomeM: number;
  driverSalariesM: number;
  staffCostM: number;
  rdSpendM: number;
  targetBonusPenaltyM: number;
  netM: number;
  endBudgetM: number;
  soldByBankruptcy?: boolean;
}

export interface NewsItem {
  id: string;
  dateLabel: string;
  headline: string;
  summary: string;
  category: 'Corrida' | 'Mercado' | 'Bastidores' | 'Regulamento';
  highlight?: boolean;
}

export type RivalArcChapter = 'provocacao' | 'duelo' | 'coletiva' | 'climax' | 'desfecho';

export interface RivalData {
  driverId: string;
  name: string;
  teamId: string;
  intensity: number; // 0-100
  playerWinsH2H: number;
  rivalWinsH2H: number;
  incidents: number;
  lastQuote: string;
  arcChapter?: RivalArcChapter;
  arcResolution?: 'respeito' | 'guerra';
  arcIsProtege?: boolean;
  arcLog?: string[];
}

export interface TransferRumor {
  id: string;
  kind:
    | 'ai_move'
    | 'player_interest'
    | 'veteran_retire'
    | 'bidding_war'
    | 'academy_promo'
    | 'pre_contract';
  year: number;
  tier: Tier;
  driverId?: string;
  driverName?: string;
  fromTeamId?: string;
  fromTeamName?: string;
  toTeamId?: string;
  toTeamName?: string;
  competingTeamId?: string;
  competingTeamName?: string;
  confidence?: 'baixa' | 'média' | 'alta';
  reason?: string;
  headline: string;
  summary: string;
  status: 'ativo' | 'confirmado' | 'descartado';
}

export type MarketEventKind =
  | 'transferencia'
  | 'pre_contrato'
  | 'demissao'
  | 'disputa'
  | 'recusa'
  | 'promocao_academia'
  | 'aposentadoria'
  | 'renovacao';

export interface PreContractAgreement {
  id: string;
  driverId: string;
  driverName: string;
  fromTeamId: string;
  fromTeamName: string;
  toTeamId: string;
  toTeamName: string;
  toTeamColor: string;
  tier: Tier;
  targetYear: number;
  salary: number;
  years: number;
  role: 'Primeiro Piloto' | 'Segundo Piloto' | 'Igualdade';
  reason: string;
  competingTeamName?: string;
  status: 'assinado' | 'aplicado' | 'cancelado';
}

export interface TransferRecord {
  id: string;
  year: number;
  round?: number;
  tier: Tier;
  kind: MarketEventKind;
  driverId: string;
  driverName: string;
  fromTeamId?: string;
  fromTeamName?: string;
  toTeamId?: string;
  toTeamName?: string;
  competingTeamName?: string;
  salary?: number;
  reason: string;
  headline: string;
}

export interface PersonalSponsor {
  id: string;
  name: string;
  tagline: string;
  color: string;
  initials: string;
  basePayK: number;
  goalType: 'podiums' | 'top5' | 'wins';
  goalValue: number;
  goalLabel: string;
}

export interface ActiveSponsorContract {
  sponsor: PersonalSponsor;
  signedYear: number;
  annualPayK: number;
  bonusPaid?: boolean;
}

export interface ProtegeHistoryEntry {
  year: number;
  tier: Tier;
  teamName: string;
  summary: string;
  promoted: boolean;
}

export interface JuniorProtege {
  driverId: string;
  name: string;
  age: number;
  flag: string;
  nationality: string;
  tier: Tier;
  teamId: string;
  teamName: string;
  hiddenPotential: number; // hidden from player until F1
  stagnantSeasons: number;
  seasonsSponsored: number;
  status: 'ativo' | 'f1' | 'encerrado';
  lastResult: string;
  history: ProtegeHistoryEntry[];
}

export interface RegulationPreset {
  id: string;
  title: string;
  summary: string;
  effectLine: string;
  paceDeltaSec: number;
  wearMult: number;
}

export interface RegulationTeamShift {
  teamId: string;
  teamName: string;
  teamColor: string;
  beforeRating: number;
  afterRating: number;
  delta: number;
}

export interface RegulationSummary {
  year: number;
  title: string;
  summary: string;
  effectLine: string;
  paceDeltaSec: number;
  wearMult: number;
  winners: string[];
  losers: string[];
  topShifts: RegulationTeamShift[];
}

export interface GameSettings {
  raceSpeed: 1 | 2 | 4;
  animationsEnabled: boolean;
  soundEnabled: boolean;
  language: 'pt-BR';
  showTutorial: boolean;
}

export interface CareerState {
  saveVersion?: number;
  saveSlotId: string;
  seed: number;
  ironman: boolean;
  difficulty: Difficulty;
  createdAt: number;
  updatedAt: number;
  year: number;
  tier: Tier;
  round: number; // 0-based index into calendar
  phase: 'PRE_SEASON' | 'RACE_HUB' | 'WEEKEND' | 'SEASON_END' | 'CONTRACTS' | 'RETIRED';
  player: PlayerProfile;
  teams: TeamData[];
  drivers: AIDriver[];
  calendar: string[]; // circuit ids for current season
  sprintCircuitIds?: string[]; // F1 only: 6 rotating sprint GPs per season
  seasonResults: RaceWeekendResult[];
  simulatedRaces?: number;
  careerHistory: CareerYearRecord[];
  driverPoints: Record<string, number>;
  teamPoints: Record<string, number>;
  resourcePoints: number;
  exclusiveUpgrades?: Partial<CarUpgrades>;
  contractTargetPosition?: number;
  contractWinBonus?: number;
  contractHasExitClause?: boolean;
  extraTrainingRoundKey?: string;
  lastLivingCostK?: number;
  lastSeasonTargetMissed?: boolean;
  hasPersonalPhysio?: boolean;
  hasPersonalEngineer?: boolean;
  personalStaffAuto?: boolean;
  seenHints?: {
    pit?: boolean;
    duel?: boolean;
    ers?: boolean;
    setup?: boolean;
  };
  lastDeclineNote?: string;
  rival: RivalData | null;
  flags: Record<string, boolean>;
  flagTriggers?: Record<string, number>;
  flagResolved?: Record<string, boolean>;
  contractMissStreak?: number;
  isReserveSeason?: boolean;
  reserveRacesAllowed?: number;
  playerInterestRumorTeamId?: string;
  lastCalendarShiftNote?: string;
  eventCooldowns: Record<string, number>; // eventId -> career round stamp
  pendingEvent: NarrativeEvent | null;
  unlockedAchievements: string[];
  newsFeed: NewsItem[];
  socialFeed?: SocialPost[];
  activeRumors?: TransferRumor[];
  preContracts?: PreContractAgreement[];
  transferLog?: TransferRecord[];
  playerPreContractOffer?: ContractOffer | null;
  signedPlayerPreContract?: ContractOffer | null;
  midSeasonRumorsYear?: number;
  midSeasonTransferDoneYear?: number;
  midSeasonWindowStep?: number;
  lowPopStreak?: number;
  permanentMoralBonus?: number;
  personalSponsor?: ActiveSponsorContract | null;
  protege?: JuniorProtege | null;
  activeRegulation?: { year: number; title: string; effectLine: string; paceDeltaSec: number; wearMult: number } | null;
  pendingRegulationSummary?: RegulationSummary | null;
  pendingTierDebut?: Tier | null;
  teammateRel?: number; // 0-100 relationship with current teammate
  ownerNegativeBudgetYears?: number;
  ownerRdAllocation?: RdAllocation;
  ownerTargetPos?: number;
  ownerLastLedger?: OwnerBudgetLedger | null;
  ownerSeasonHistory?: OwnerBudgetLedger[];
  nextRacePaceBonus: number;
  nextRaceQualiBonus: number;
  nextRaceTyreBonus: number;
  tutorialStep: number; // 0 = done, 1..4 = steps
  retiredSummary?: {
    legacyScore: number;
    hallOfFameTier: string;
    whatIfText: string;
    endingTitle: string;
  };
}

export type MainTab =
  | 'team'
  | 'calendar'
  | 'races'
  | 'standings'
  | 'teams'
  | 'news'
  | 'feed'
  | 'paddock'
  | 'car'
  | 'career'
  | 'rd'
  | 'skills'
  | 'achievements'
  | 'trophies'
  | 'academy'
  | 'owner'
  | 'garage';
