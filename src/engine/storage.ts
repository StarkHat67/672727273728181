import { CareerState, GameSettings, Tier } from '../types/game';

export const CURRENT_SAVE_VERSION = 2;

const SLOTS_KEY = 'f1_apex_save_slots_v1';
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

export const DEFAULT_SETTINGS: GameSettings = {
  raceSpeed: 1,
  animationsEnabled: true,
  soundEnabled: false,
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

  return {
    ...state,
    saveVersion: CURRENT_SAVE_VERSION,
    player: {
      ...state.player,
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
        ...state.player.stats,
        popularidade:
          typeof state.player.stats.popularidade === 'number' && Number.isFinite(state.player.stats.popularidade)
            ? Math.max(0, Math.min(100, state.player.stats.popularidade))
            : 30,
        relacaoEquipe:
          typeof state.player.stats.relacaoEquipe === 'number' && Number.isFinite(state.player.stats.relacaoEquipe)
            ? Math.max(0, Math.min(100, state.player.stats.relacaoEquipe))
            : 60,
      },
    },
    exclusiveUpgrades: state.exclusiveUpgrades ?? {},
    contractTargetPosition: state.contractTargetPosition ?? 8,
    contractWinBonus: state.contractWinBonus ?? Math.round((state.player.salary ?? 0) * 0.03),
    extraTrainingRoundKey: state.extraTrainingRoundKey,
    hasPersonalPhysio: Boolean(state.hasPersonalPhysio),
    hasPersonalEngineer: Boolean(state.hasPersonalEngineer),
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
    midSeasonRumorsYear: state.midSeasonRumorsYear,
    lowPopStreak: typeof state.lowPopStreak === 'number' ? state.lowPopStreak : 0,
    permanentMoralBonus: typeof state.permanentMoralBonus === 'number' ? state.permanentMoralBonus : 0,
    personalSponsor: state.personalSponsor ?? null,
    protege: state.protege ?? null,
    activeRegulation: state.activeRegulation ?? null,
    pendingRegulationSummary: state.pendingRegulationSummary ?? null,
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
    sprintCircuitIds: Array.isArray(state.sprintCircuitIds)
      ? state.sprintCircuitIds
      : state.tier === 'F1' && Array.isArray(state.calendar) && state.calendar.length >= 6
        ? (() => {
            const offset = Math.abs((state.year ?? 2025) - 2025) * 3;
            const out: string[] = [];
            for (let i = 0; i < 6; i++) {
              const idx = (offset + Math.floor((i * state.calendar.length) / 6)) % state.calendar.length;
              const id = state.calendar[idx];
              if (id && !out.includes(id)) out.push(id);
            }
            return out;
          })()
        : [],
    seasonResults: migratedResults,
    driverPoints: state.driverPoints ?? {},
    teamPoints: state.teamPoints ?? {},
    drivers: state.drivers.map((d) => ({
      ...d,
      isFreeAgent: Boolean(d.isFreeAgent),
      retired: Boolean(d.retired),
    })),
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
    const raw = localStorage.getItem(SLOTS_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    if (!parsed || typeof parsed !== 'object') return {};
    const clean: Record<string, CareerState> = {};
    Object.entries(parsed).forEach(([slotId, val]) => {
      if (isValidCareerState(val)) {
        clean[slotId] = migrateCareerState(val);
      }
    });
    return clean;
  } catch {
    return {};
  }
}

export function listSaveMeta(): SaveSlotMeta[] {
  const all = listSaveSlots();
  return Object.values(all)
    .map((s) => {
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
    })
    .sort((a, b) => b.updatedAt - a.updatedAt);
}

export function saveCareerState(state: CareerState): { ok: boolean; error?: string } {
  const all = listSaveSlots();
  const compact = migrateCareerState({
    ...state,
    updatedAt: Date.now(),
  });
  all[compact.saveSlotId] = compact;
  try {
    localStorage.setItem(SLOTS_KEY, JSON.stringify(all));
    localStorage.setItem(ACTIVE_SLOT_KEY, compact.saveSlotId);
    return { ok: true };
  } catch {
    // Retry trimming newsFeed length if quota tight
    try {
      all[compact.saveSlotId] = {
        ...compact,
        newsFeed: compact.newsFeed.slice(0, 15),
      };
      localStorage.setItem(SLOTS_KEY, JSON.stringify(all));
      localStorage.setItem(ACTIVE_SLOT_KEY, compact.saveSlotId);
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
    const all = listSaveSlots();
    const targetId = slotId || localStorage.getItem(ACTIVE_SLOT_KEY) || '';
    if (targetId && all[targetId]) {
      return all[targetId];
    }
    const entries = Object.values(all);
    if (entries.length === 0) return null;
    entries.sort((a, b) => b.updatedAt - a.updatedAt);
    return entries[0];
  } catch {
    return null;
  }
}

export function deleteSaveSlot(slotId: string) {
  try {
    const all = listSaveSlots();
    delete all[slotId];
    localStorage.setItem(SLOTS_KEY, JSON.stringify(all));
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

    const existing = listSaveSlots();
    const migrated = migrateCareerState(parsed);

    let targetSlotId =
      migrated.saveSlotId && migrated.saveSlotId !== 'ironman' ? migrated.saveSlotId : 'slot_1';
    if (existing[targetSlotId] || targetSlotId === 'ironman') {
      const freePreset = ['slot_1', 'slot_2', 'slot_3'].find((id) => !existing[id]);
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
