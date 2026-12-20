import { CareerState, GameSettings, Tier } from '../types/game';
import { createEmptyCarDevelopment } from './carDevelopment';
import { enrichDriverAIProfile } from './driverAI';
import { createEmptyDriverMarket, enrichDriverMarketProfile } from './driverMarket';
import { createInitialRegulationSystem } from './regulations';

export const CURRENT_SAVE_VERSION = 3;

const SLOTS_KEY = 'f1_apex_save_slots_v1';
const SLOT_KEY_PREFIX = 'f1_apex_slot_v1_';
const SLOT_META_KEY = 'f1_apex_slot_meta_v1';
const ACTIVE_SLOT_KEY = 'f1_apex_active_slot_v1';
const SETTINGS_KEY = 'f1_apex_settings_v1';

const VALID_TIERS: Tier[] = ['KART', 'F4', 'F3', 'F2', 'F1'];

export interface SaveSlotMeta {
  slotId: string;
  label: string;
  driverName: string;
  year: number;
  tier: string;
  teamName: string;
  ironman: boolean;
  updatedAt: number;
}

function buildSlotMeta(s: CareerState): SaveSlotMeta {
  const team = s.teams.find((t) => t.drivers.includes(s.player.id));
  return {
    slotId: s.saveSlotId,
    label: s.saveSlotId === 'ironman' ? 'Modo Ironman' : `Slot ${s.saveSlotId.replace('slot_', '')}`,
    driverName: s.player.name,
    year: s.year,
    tier: s.tier,
    teamName: team?.shortName ?? 'Sem Equipe',
    ironman: Boolean(s.ironman),
    updatedAt: s.updatedAt || Date.now(),
  };
}

function readSlotMetaIndex(): Record<string, SaveSlotMeta> {
  try {
    const raw = localStorage.getItem(SLOT_META_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as Record<string, SaveSlotMeta>;
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

function writeSlotMetaIndex(meta: Record<string, SaveSlotMeta>) {
  try {
    localStorage.setItem(SLOT_META_KEY, JSON.stringify(meta));
  } catch {
    // ignore quota error on index
  }
}

function migrateLegacyBulkSlotsOnce() {
  try {
    const rawLegacy = localStorage.getItem(SLOTS_KEY);
    if (!rawLegacy) return;
    const parsed = JSON.parse(rawLegacy) as Record<string, unknown>;
    if (!parsed || typeof parsed !== 'object') return;
    const meta = readSlotMetaIndex();
    let migratedAny = false;
    Object.entries(parsed).forEach(([slotId, val]) => {
      const slotKey = `${SLOT_KEY_PREFIX}${slotId}`;
      if (!localStorage.getItem(slotKey) && isValidCareerState(val)) {
        const clean = migrateCareerState({ ...val, saveSlotId: slotId });
        localStorage.setItem(slotKey, JSON.stringify(clean));
        meta[slotId] = buildSlotMeta(clean);
        migratedAny = true;
      }
    });
    if (migratedAny) {
      writeSlotMetaIndex(meta);
    }
    // Keep legacy key untouched if a test or old reader checks it; remove only when index is populated
  } catch {
    // ignore corrupted legacy payload
  }
}

export const DEFAULT_SETTINGS: GameSettings = {
  raceSpeed: 2,
  animationsEnabled: true,
  soundEnabled: true,
  language: 'pt-BR',
  showTutorial: true,
};

export function isValidCareerState(raw: unknown): raw is CareerState {
  if (!raw || typeof raw !== 'object') return false;
  const s = raw as Partial<CareerState>;
  if (!s.player || typeof s.player !== 'object') return false;
  if (typeof s.player.id !== 'string' || typeof s.player.name !== 'string' || !s.player.name.trim()) return false;
  if (!s.player.skills || typeof s.player.skills !== 'object') return false;
  if (!s.player.stats || typeof s.player.stats !== 'object') return false;
  if (!Array.isArray(s.player.traits)) return false;

  if (!s.tier || !VALID_TIERS.includes(s.tier)) return false;
  if (typeof s.year !== 'number' || !Number.isFinite(s.year) || s.year < 2000) return false;
  if (typeof s.round !== 'number' || !Number.isFinite(s.round) || s.round < 0) return false;

  if (!Array.isArray(s.teams) || s.teams.length === 0) return false;
  if (!Array.isArray(s.drivers) || s.drivers.length === 0) return false;
  if (!Array.isArray(s.calendar) || s.calendar.length === 0) return false;

  const validTeams = s.teams.every(
    (t) => t && typeof t.id === 'string' && VALID_TIERS.includes(t.tier) && Array.isArray(t.drivers)
  );
  if (!validTeams) return false;

  const playerSeated = s.teams.some((t) => t.drivers.includes(s.player!.id));
  if (!playerSeated) return false;

  return true;
}

export function migrateCareerState(state: CareerState): CareerState {
  const migratedResults = Array.isArray(state.seasonResults)
    ? state.seasonResults.map((r) => {
        const { lapPositions: _omit, ...rest } = r;
        return rest;
      })
    : [];

  const prevVersion = typeof state.saveVersion === 'number' ? state.saveVersion : 1;
  const legacyStats = state.player.stats as unknown as Record<string, unknown>;
  const rawPop =
    typeof state.player.stats.popularidade === 'number' && Number.isFinite(state.player.stats.popularidade)
      ? state.player.stats.popularidade
      : undefined;
  const rawFama =
    typeof state.player.stats.fama === 'number' && Number.isFinite(state.player.stats.fama)
      ? state.player.stats.fama
      : 0;
  const rawFas =
    typeof legacyStats.fas === 'number' && Number.isFinite(legacyStats.fas)
      ? (legacyStats.fas as number)
      : 0;
  // Convert legacy fans scale into 0-100 smoothly (e.g. 500k fans ~ 75 pop, 1M ~ 95 pop)
  const fansScore = rawFas > 0 ? Math.min(100, Math.round(Math.log10(rawFas + 1) * 16.5 - 24)) : 0;
  const unifiedPop =
    prevVersion < 3 || rawPop === undefined
      ? Math.max(
          0,
          Math.min(
            100,
            Math.round(
              rawPop !== undefined
                ? rawPop * 0.55 + Math.max(rawFama, fansScore) * 0.45
                : Math.max(30, rawFama * 0.7 + fansScore * 0.3)
            )
          )
        )
      : Math.max(0, Math.min(100, Math.round(rawPop)));

  const { fas: _removedLegacyFas, ...cleanStats } = legacyStats;
  void _removedLegacyFas;

  return {
    ...state,
    saveVersion: CURRENT_SAVE_VERSION,
    player: {
      ...state.player,
      xp:
        typeof state.player.xp === 'number' && Number.isFinite(state.player.xp)
          ? Math.max(0, Math.round(state.player.xp))
          : 0,
      helmet: {
        ...state.player.helmet,
        visorStyle: state.player.helmet?.visorStyle ?? 'espelhada',
        number:
          typeof state.player.helmet?.number === 'number' && Number.isFinite(state.player.helmet.number)
            ? state.player.helmet.number
            : state.player.number,
      },
      livery:
        state.player.livery &&
        typeof state.player.livery === 'object' &&
        typeof state.player.livery.primaryColor === 'string' &&
        typeof state.player.livery.secondaryColor === 'string'
          ? state.player.livery
          : undefined,
      stats: {
        ...(cleanStats as unknown as typeof state.player.stats),
        popularidade: unifiedPop,
        fama: unifiedPop,
        relacaoEquipe:
          typeof state.player.stats.relacaoEquipe === 'number' && Number.isFinite(state.player.stats.relacaoEquipe)
            ? Math.max(0, Math.min(100, state.player.stats.relacaoEquipe))
            : 60,
      },
    },
    exclusiveUpgrades: state.exclusiveUpgrades ?? {},
    contractTargetPosition: state.contractTargetPosition ?? 8,
    contractWinBonus: state.contractWinBonus ?? Math.round((state.player.salary ?? 0) * 0.03),
    contractHasExitClause:
      typeof state.contractHasExitClause === 'boolean' ? state.contractHasExitClause : undefined,
    extraTrainingRoundKey: state.extraTrainingRoundKey,
    hasPersonalPhysio: Boolean(state.hasPersonalPhysio),
    hasPersonalEngineer: Boolean(state.hasPersonalEngineer),
    personalStaffAuto:
      typeof state.personalStaffAuto === 'boolean'
        ? state.personalStaffAuto
        : Boolean(state.hasPersonalPhysio && state.hasPersonalEngineer),
    seenHints: state.seenHints && typeof state.seenHints === 'object' ? state.seenHints : {},
    lastDeclineNote: state.lastDeclineNote,
    flags: state.flags ?? {},
    flagTriggers: state.flagTriggers && typeof state.flagTriggers === 'object' ? state.flagTriggers : {},
    flagResolved: state.flagResolved && typeof state.flagResolved === 'object' ? state.flagResolved : {},
    contractMissStreak:
      typeof state.contractMissStreak === 'number' && Number.isFinite(state.contractMissStreak)
        ? Math.max(0, state.contractMissStreak)
        : 0,
    isReserveSeason: Boolean(state.isReserveSeason),
    reserveRacesAllowed:
      typeof state.reserveRacesAllowed === 'number' && Number.isFinite(state.reserveRacesAllowed)
        ? state.reserveRacesAllowed
        : 0,
    playerInterestRumorTeamId:
      typeof state.playerInterestRumorTeamId === 'string' ? state.playerInterestRumorTeamId : undefined,
    lastCalendarShiftNote:
      typeof state.lastCalendarShiftNote === 'string' ? state.lastCalendarShiftNote : undefined,
    eventCooldowns: state.eventCooldowns ?? {},
    unlockedAchievements: Array.isArray(state.unlockedAchievements) ? state.unlockedAchievements : [],
    newsFeed: Array.isArray(state.newsFeed) ? state.newsFeed : [],
    socialFeed: Array.isArray(state.socialFeed) ? state.socialFeed.slice(0, 60) : [],
    activeRumors: Array.isArray(state.activeRumors) ? state.activeRumors : [],
    preContracts: Array.isArray(state.preContracts) ? state.preContracts : [],
    transferLog: Array.isArray(state.transferLog) ? state.transferLog.slice(0, 40) : [],
    playerPreContractOffer: state.playerPreContractOffer ?? null,
    signedPlayerPreContract: state.signedPlayerPreContract ?? null,
    midSeasonRumorsYear: state.midSeasonRumorsYear,
    midSeasonTransferDoneYear: state.midSeasonTransferDoneYear,
    midSeasonWindowStep:
      typeof state.midSeasonWindowStep === 'number' && Number.isFinite(state.midSeasonWindowStep)
        ? state.midSeasonWindowStep
        : 0,
    lowPopStreak: typeof state.lowPopStreak === 'number' ? state.lowPopStreak : 0,
    permanentMoralBonus: typeof state.permanentMoralBonus === 'number' ? state.permanentMoralBonus : 0,
    personalSponsor: state.personalSponsor ?? null,
    protege: state.protege ?? null,
    activeRegulation: state.activeRegulation ?? null,
    pendingRegulationSummary: state.pendingRegulationSummary ?? null,
    regulationSystem: (() => {
      const rs = state.regulationSystem;
      if (rs && typeof rs === 'object' && rs.teamPrep && Array.isArray(rs.eraHistory)) {
        return {
          ...rs,
          eraHistory: rs.eraHistory.slice(0, 25),
          powerHistory: Array.isArray(rs.powerHistory) ? rs.powerHistory.slice(0, 25) : [],
        };
      }
      const created = createInitialRegulationSystem(
        Array.isArray(state.teams) ? state.teams : [],
        typeof state.seed === 'number' ? state.seed : 42,
        typeof state.year === 'number' ? state.year : 2025
      );
      if (state.activeRegulation) {
        created.currentEraYear = state.activeRegulation.year;
        created.currentEraTitle = state.activeRegulation.title;
      }
      return created;
    })(),
    pendingTierDebut: state.pendingTierDebut ?? null,
    teammateRel:
      typeof state.teammateRel === 'number' && Number.isFinite(state.teammateRel)
        ? Math.max(0, Math.min(100, state.teammateRel))
        : 65,
    ownerNegativeBudgetYears:
      typeof state.ownerNegativeBudgetYears === 'number' && Number.isFinite(state.ownerNegativeBudgetYears)
        ? state.ownerNegativeBudgetYears
        : 0,
    ownerRdAllocation: state.ownerRdAllocation ?? { aero: 20, motor: 20, chassi: 20, confiabilidade: 20, pneus: 20 },
    ownerTargetPos: state.ownerTargetPos,
    ownerLastLedger: state.ownerLastLedger ?? null,
    ownerSeasonHistory: Array.isArray(state.ownerSeasonHistory) ? state.ownerSeasonHistory : [],
    careerHistory: Array.isArray(state.careerHistory) ? state.careerHistory : [],
    sprintCircuitIds: (() => {
      const cal = Array.isArray(state.calendar) ? state.calendar : [];
      if (state.tier !== 'F1') {
        return Array.isArray(state.sprintCircuitIds) ? Array.from(new Set(state.sprintCircuitIds)) : [];
      }
      const existing = Array.isArray(state.sprintCircuitIds)
        ? Array.from(new Set(state.sprintCircuitIds)).filter((id) => cal.length === 0 || cal.includes(id))
        : [];
      if (existing.length === 6 || cal.length < 6) {
        return existing;
      }
      const offset = Math.abs((state.year ?? 2025) - 2025) * 3;
      const out: string[] = [];
      const count = Math.min(6, cal.length);
      for (let i = 0; i < count; i++) {
        let idx = (offset + Math.floor((i * cal.length) / count)) % cal.length;
        while (out.includes(cal[idx])) {
          idx = (idx + 1) % cal.length;
        }
        out.push(cal[idx]);
      }
      return out;
    })(),
    seasonResults: migratedResults,
    simulatedRaces:
      typeof state.simulatedRaces === 'number' && Number.isFinite(state.simulatedRaces)
        ? Math.max(0, Math.round(state.simulatedRaces))
        : 0,
    driverPoints: state.driverPoints ?? {},
    teamPoints: state.teamPoints ?? {},
    driverMarket: (() => {
      const base = createEmptyDriverMarket();
      const dm = state.driverMarket;
      if (!dm || typeof dm !== 'object') return base;
      return {
        negotiations: Array.isArray(dm.negotiations) ? dm.negotiations : [],
        preContracts: Array.isArray(dm.preContracts) ? dm.preContracts : [],
        transferLog: Array.isArray(dm.transferLog) ? dm.transferLog : [],
        lastEvaluatedRoundKey: typeof dm.lastEvaluatedRoundKey === 'string' ? dm.lastEvaluatedRoundKey : undefined,
        midSeasonWindowOpen: Boolean(dm.midSeasonWindowOpen),
        hotSeatDriverIds: Array.isArray(dm.hotSeatDriverIds) ? dm.hotSeatDriverIds : [],
        retiringSoonDriverIds: Array.isArray(dm.retiringSoonDriverIds) ? dm.retiringSoonDriverIds : [],
      };
    })(),
    carDevelopment: (() => {
      const cd = state.carDevelopment;
      if (
        cd &&
        typeof cd === 'object' &&
        cd.teams &&
        typeof cd.teams === 'object' &&
        Object.keys(cd.teams).length > 0
      ) {
        return {
          teams: cd.teams,
          history: Array.isArray(cd.history) ? cd.history.slice(0, 40) : [],
          lastEvaluatedRoundKey:
            typeof cd.lastEvaluatedRoundKey === 'string' ? cd.lastEvaluatedRoundKey : undefined,
        };
      }
      return createEmptyCarDevelopment(
        Array.isArray(state.teams) ? state.teams : [],
        typeof state.seed === 'number' ? state.seed : 42
      );
    })(),
    drivers: Array.isArray(state.drivers)
      ? state.drivers.map((d) => ({
          ...enrichDriverMarketProfile(enrichDriverAIProfile(d)),
          isFreeAgent: Boolean(d.isFreeAgent),
          retired: Boolean(d.retired),
        }))
      : [],
  };
}

export function loadSettings(): GameSettings {
  try {
    const raw = localStorage.getItem(SETTINGS_KEY);
    if (!raw) return DEFAULT_SETTINGS;
    return { ...DEFAULT_SETTINGS, ...JSON.parse(raw) };
  } catch {
    return DEFAULT_SETTINGS;
  }
}

export function saveSettings(settings: GameSettings) {
  try {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
  } catch {
    // ignore quota error
  }
}

export function listSaveSlots(): Record<string, CareerState> {
  try {
    migrateLegacyBulkSlotsOnce();
    const meta = readSlotMetaIndex();
    const clean: Record<string, CareerState> = {};
    Object.keys(meta).forEach((slotId) => {
      const raw = localStorage.getItem(`${SLOT_KEY_PREFIX}${slotId}`);
      if (!raw) return;
      try {
        const parsed = JSON.parse(raw) as unknown;
        if (isValidCareerState(parsed)) {
          clean[slotId] = migrateCareerState(parsed);
        }
      } catch {
        // skip corrupted single slot
      }
    });
    return clean;
  } catch {
    return {};
  }
}

export function listSaveMeta(): SaveSlotMeta[] {
  migrateLegacyBulkSlotsOnce();
  const meta = readSlotMetaIndex();
  // Recover any orphaned per-slot entry if meta index write failed earlier due to quota
  let recovered = false;
  try {
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (!k || !k.startsWith(SLOT_KEY_PREFIX)) continue;
      const slotId = k.slice(SLOT_KEY_PREFIX.length);
      if (!slotId || meta[slotId]) continue;
      const raw = localStorage.getItem(k);
      if (!raw) continue;
      const parsed = JSON.parse(raw) as unknown;
      if (isValidCareerState(parsed)) {
        const clean = migrateCareerState({ ...parsed, saveSlotId: slotId });
        meta[slotId] = buildSlotMeta(clean);
        recovered = true;
      }
    }
    if (recovered) writeSlotMetaIndex(meta);
  } catch {
    // ignore storage enumeration errors
  }
  const items = Object.values(meta);
  if (items.length > 0) {
    return items.sort((a, b) => b.updatedAt - a.updatedAt);
  }
  const all = listSaveSlots();
  return Object.values(all)
    .map(buildSlotMeta)
    .sort((a, b) => b.updatedAt - a.updatedAt);
}

/**
 * Writes ONLY the active career slot + its lightweight metadata index entry.
 * Never JSON-parses or migrates other slots on save.
 */
export function saveCareerState(state: CareerState): { ok: boolean; error?: string } {
  const now = Date.now();
  const slotId = state.saveSlotId;
  const compact: CareerState = {
    ...state,
    saveVersion: CURRENT_SAVE_VERSION,
    updatedAt: now,
  };
  const slotKey = `${SLOT_KEY_PREFIX}${slotId}`;
  try {
    localStorage.setItem(slotKey, JSON.stringify(compact));
    localStorage.setItem(ACTIVE_SLOT_KEY, slotId);
    const meta = readSlotMetaIndex();
    meta[slotId] = buildSlotMeta(compact);
    writeSlotMetaIndex(meta);
    return { ok: true };
  } catch {
    // Retry trimming newsFeed length if quota tight
    try {
      const trimmed: CareerState = {
        ...compact,
        newsFeed: compact.newsFeed.slice(0, 15),
        socialFeed: (compact.socialFeed ?? []).slice(0, 25),
      };
      localStorage.setItem(slotKey, JSON.stringify(trimmed));
      localStorage.setItem(ACTIVE_SLOT_KEY, slotId);
      const meta = readSlotMetaIndex();
      meta[slotId] = buildSlotMeta(trimmed);
      writeSlotMetaIndex(meta);
      return { ok: true };
    } catch {
      return {
        ok: false,
        error: 'Espaço de armazenamento do navegador cheio. Exporte seu save em Configurações para evitar perda de progresso.',
      };
    }
  }
}

export function loadCareerState(slotId?: string): CareerState | null {
  try {
    migrateLegacyBulkSlotsOnce();
    const targetId = slotId || localStorage.getItem(ACTIVE_SLOT_KEY) || '';
    if (targetId) {
      const raw = localStorage.getItem(`${SLOT_KEY_PREFIX}${targetId}`);
      if (raw) {
        const parsed = JSON.parse(raw) as unknown;
        if (isValidCareerState(parsed)) {
          return migrateCareerState(parsed);
        }
      }
    }
    const metaList = listSaveMeta();
    if (metaList.length === 0) return null;
    const rawNewest = localStorage.getItem(`${SLOT_KEY_PREFIX}${metaList[0].slotId}`);
    if (!rawNewest) return null;
    const parsedNewest = JSON.parse(rawNewest) as unknown;
    return isValidCareerState(parsedNewest) ? migrateCareerState(parsedNewest) : null;
  } catch {
    return null;
  }
}

export function deleteSaveSlot(slotId: string) {
  try {
    localStorage.removeItem(`${SLOT_KEY_PREFIX}${slotId}`);
    const meta = readSlotMetaIndex();
    if (meta[slotId]) {
      delete meta[slotId];
      writeSlotMetaIndex(meta);
    }
    // Also clean legacy bulk container if present so deleted slots don't resurrect
    const rawLegacy = localStorage.getItem(SLOTS_KEY);
    if (rawLegacy) {
      const parsed = JSON.parse(rawLegacy) as Record<string, unknown>;
      if (parsed && typeof parsed === 'object' && slotId in parsed) {
        delete parsed[slotId];
        localStorage.setItem(SLOTS_KEY, JSON.stringify(parsed));
      }
    }
    if (localStorage.getItem(ACTIVE_SLOT_KEY) === slotId) {
      localStorage.removeItem(ACTIVE_SLOT_KEY);
    }
  } catch {
    // ignore
  }
}

export function exportSaveJSON(state: CareerState): string {
  return JSON.stringify(migrateCareerState(state), null, 2);
}

export function importSaveJSON(
  jsonText: string
): { ok: true; state: CareerState } | { ok: false; error: string } {
  try {
    const parsed = JSON.parse(jsonText) as unknown;
    if (!isValidCareerState(parsed)) {
      return {
        ok: false,
        error: 'Save inválido: estrutura ausente ou piloto não alocado em nenhuma equipe.',
      };
    }
    if (parsed.ironman) {
      return {
        ok: false,
        error: 'Saves do modo Ironman não podem ser importados.',
      };
    }

    migrateLegacyBulkSlotsOnce();
    const existingMeta = readSlotMetaIndex();
    const migrated = migrateCareerState(parsed);

    let targetSlotId =
      migrated.saveSlotId && migrated.saveSlotId !== 'ironman' ? migrated.saveSlotId : 'slot_1';
    if (existingMeta[targetSlotId] || targetSlotId === 'ironman') {
      const freePreset = ['slot_1', 'slot_2', 'slot_3'].find((id) => !existingMeta[id]);
      targetSlotId = freePreset ?? `slot_imp_${Date.now()}`;
    }

    const finalState: CareerState = {
      ...migrated,
      saveSlotId: targetSlotId,
      ironman: false,
    };

    const saved = saveCareerState(finalState);
    if (!saved.ok) {
      return { ok: false, error: saved.error ?? 'Erro ao gravar save importado.' };
    }
    return { ok: true, state: finalState };
  } catch {
    return { ok: false, error: 'Arquivo JSON malformado ou ilegível.' };
  }
}

const WEEKEND_KEY_PREFIX = 'f1_apex_weekend_v1_';

export interface WeekendSnapshot {
  slotId: string;
  year: number;
  round: number;
  circuitId: string;
  updatedAt: number;
  data: Record<string, unknown>;
}

export function saveWeekendSnapshot(
  slotId: string,
  year: number,
  round: number,
  circuitId: string,
  data: Record<string, unknown>
) {
  try {
    const snap: WeekendSnapshot = {
      slotId,
      year,
      round,
      circuitId,
      updatedAt: Date.now(),
      data,
    };
    localStorage.setItem(`${WEEKEND_KEY_PREFIX}${slotId}`, JSON.stringify(snap));
  } catch {
    // ignore quota errors
  }
}

export function loadWeekendSnapshot(
  slotId: string,
  year: number,
  round: number,
  circuitId: string
): Record<string, unknown> | null {
  try {
    const raw = localStorage.getItem(`${WEEKEND_KEY_PREFIX}${slotId}`);
    if (!raw) return null;
    const snap = JSON.parse(raw) as Partial<WeekendSnapshot>;
    if (
      snap &&
      snap.slotId === slotId &&
      snap.year === year &&
      snap.round === round &&
      snap.circuitId === circuitId &&
      snap.data &&
      typeof snap.data === 'object'
    ) {
      return snap.data;
    }
    return null;
  } catch {
    return null;
  }
}

export function clearWeekendSnapshot(slotId: string) {
  try {
    localStorage.removeItem(`${WEEKEND_KEY_PREFIX}${slotId}`);
  } catch {
    // ignore
  }
}

