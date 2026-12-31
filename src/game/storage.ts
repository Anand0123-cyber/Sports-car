import {
  CarCustomization,
  CarId,
  CarUpgrades,
  DecalId,
  DEFAULT_CUSTOMIZATION,
  DEFAULT_DRIVER_ID,
  DEFAULT_UPGRADES,
  DRIVER_SPECS,
  DriverId,
  PaintFinish,
  RimFinishId,
  SaveData,
  TrackId,
} from './types';

import { extractPlayerIdDigits, generatePlayerId, isValidPlayerId } from './payments';

const STORAGE_KEY = 'apex_run_save_v1';
export const USER_PROFILE_KEY = 'apex_user_profile';
const MP_NAME_KEY = 'apex_mp_player_name';
const USED_CODES_KEY = 'usedUnlockCodes';
const USED_TX_IDS_KEY = 'usedTxIds';

export interface ApexUserProfile {
  userId: string;
  playerName: string;
  credits: number;
  unlockedCars: CarId[];
  updatedAt: number;
}

function readUserProfile(): Partial<ApexUserProfile> | null {
  try {
    const raw = window.localStorage.getItem(USER_PROFILE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<ApexUserProfile>;
    return parsed && typeof parsed === 'object' ? parsed : null;
  } catch {
    return null;
  }
}

function writeUserProfile(save: SaveData): void {
  try {
    const profile: ApexUserProfile = {
      userId: save.playerId,
      playerName: save.playerName,
      credits: save.credits,
      unlockedCars: save.unlockedCars,
      updatedAt: Date.now(),
    };
    window.localStorage.setItem(USER_PROFILE_KEY, JSON.stringify(profile));
  } catch {
    // Ignore storage quota or sandbox restrictions
  }
}

export function getDefaultPlayerName(playerId: string): string {
  const digits = extractPlayerIdDigits(playerId) || Math.floor(10000 + Math.random() * 90000).toString();
  return `Racer_${digits}`.slice(0, 16);
}

function readStandaloneStringArray(key: string): string[] {
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed)
      ? parsed.filter((c): c is string => typeof c === 'string' && c.trim().length > 0)
      : [];
  } catch {
    return [];
  }
}

export const DEFAULT_SAVE: SaveData = {
  credits: 1200,
  wrenches: 0,
  diamonds: 0,
  xp: 0,
  level: 1,
  nitroLevel: 1,
  adFree: false,
  vipPass: false,
  lastRewardAt: 0,
  unlockedCars: ['veloce', 'stratos'],
  selectedCar: 'veloce',
  selectedDriver: DEFAULT_DRIVER_ID,
  selectedPaint: 'cobalt',
  selectedTrack: 'amalfi',
  selectedMode: 'circuit',
  muted: false,
  volume: 1.0,
  engineVolume: 1.0,
  engineMuted: false,
  uiVoiceVolume: 1.0,
  uiVoiceMuted: false,
  bestTimesMs: {},
  bestHighwayScore: 0,
  wins: 0,
  customization: { ...DEFAULT_CUSTOMIZATION },
  upgrades: { ...DEFAULT_UPGRADES },
  unlockedCareerLevel: 1,
  selectedCareerLevel: 1,
  completedCareerLevels: [],
  championTrophy: false,
  playerId: 'APEX-84921',
  playerName: 'Racer_84921',
  usedUnlockCodes: [],
  usedTxIds: [],
};

export function createFreshGuestSave(): SaveData {
  const playerId = generatePlayerId();
  const playerName = getDefaultPlayerName(playerId);
  const fresh: SaveData = {
    ...DEFAULT_SAVE,
    playerId,
    playerName,
    usedUnlockCodes: [],
    usedTxIds: [],
    customization: { ...DEFAULT_CUSTOMIZATION },
    upgrades: { ...DEFAULT_UPGRADES },
  };
  writeSave(fresh);
  try {
    window.localStorage.setItem(MP_NAME_KEY, playerName);
  } catch {
    // Ignore storage errors
  }
  return fresh;
}

const safeInt = (val: unknown, fallback: number, min = 0): number =>
  typeof val === 'number' && Number.isFinite(val) ? Math.max(min, Math.floor(val)) : fallback;

const clampStar = (val: unknown): number => Math.min(5, safeInt(val, 1, 1));

export function loadSave(): SaveData {
  const existingProfile = readUserProfile();
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      const profileIdValid = isValidPlayerId(existingProfile?.userId);
      const playerId = profileIdValid ? existingProfile!.userId!.trim() : generatePlayerId();
      const profileName =
        typeof existingProfile?.playerName === 'string' ? existingProfile.playerName.trim().slice(0, 16) : '';
      const playerName = profileName || getDefaultPlayerName(playerId);
      const profileCredits =
        typeof existingProfile?.credits === 'number' && Number.isFinite(existingProfile.credits)
          ? Math.max(0, Math.floor(existingProfile.credits))
          : DEFAULT_SAVE.credits;
      const profileCars: CarId[] = Array.isArray(existingProfile?.unlockedCars)
        ? Array.from(new Set<CarId>(['veloce', 'stratos', ...existingProfile.unlockedCars]))
        : ['veloce', 'stratos'];

      const fresh: SaveData = {
        ...DEFAULT_SAVE,
        credits: profileCredits,
        unlockedCars: profileCars,
        playerId,
        playerName,
        usedUnlockCodes: readStandaloneStringArray(USED_CODES_KEY).map((c) => c.trim().toUpperCase()),
        usedTxIds: readStandaloneStringArray(USED_TX_IDS_KEY).map((c) => c.trim().toLowerCase()),
        customization: { ...DEFAULT_CUSTOMIZATION },
        upgrades: { ...DEFAULT_UPGRADES },
      };
      writeSave(fresh);
      return fresh;
    }
    const parsed = JSON.parse(raw) as Partial<SaveData>;
    const mergedCarSource = [
      ...(Array.isArray(existingProfile?.unlockedCars) ? existingProfile!.unlockedCars! : []),
      ...(Array.isArray(parsed.unlockedCars) ? parsed.unlockedCars : []),
    ];
    const unlockedCars: CarId[] = Array.from(new Set<CarId>(['veloce', 'stratos', ...mergedCarSource]));

    const cRaw = (parsed.customization ?? {}) as Partial<CarCustomization>;
    const customization: CarCustomization = {
      paintFinish: (['glossy', 'matte', 'chrome'] as PaintFinish[]).includes(cRaw.paintFinish as PaintFinish)
        ? (cRaw.paintFinish as PaintFinish)
        : DEFAULT_CUSTOMIZATION.paintFinish,
      decal: (['none', 'stripes', 'flames', 'carbon_hood', 'sponsor', 'number'] as DecalId[]).includes(
        cRaw.decal as DecalId
      )
        ? (cRaw.decal as DecalId)
        : DEFAULT_CUSTOMIZATION.decal,
      racingNumber:
        typeof cRaw.racingNumber === 'string' && cRaw.racingNumber.trim().length > 0
          ? cRaw.racingNumber.trim().slice(0, 2)
          : DEFAULT_CUSTOMIZATION.racingNumber,
      rimFinish: (['chrome', 'matte_black', 'bronze', 'gold'] as RimFinishId[]).includes(cRaw.rimFinish as RimFinishId)
        ? (cRaw.rimFinish as RimFinishId)
        : DEFAULT_CUSTOMIZATION.rimFinish,
      underglowEnabled: Boolean(cRaw.underglowEnabled),
      underglowColor:
        typeof cRaw.underglowColor === 'string' && /^#[0-9a-f]{6}$/i.test(cRaw.underglowColor)
          ? cRaw.underglowColor
          : DEFAULT_CUSTOMIZATION.underglowColor,
      spoilerEnabled: Boolean(cRaw.spoilerEnabled),
      roofScoopEnabled: Boolean(cRaw.roofScoopEnabled),
    };

    const uRaw = (parsed.upgrades ?? {}) as Partial<CarUpgrades>;
    const upgrades: CarUpgrades = {
      speed: clampStar(uRaw.speed),
      accel: clampStar(uRaw.accel),
      handling: clampStar(uRaw.handling),
      nitro: clampStar(uRaw.nitro),
    };

    const profileHasValidId = isValidPlayerId(existingProfile?.userId);
    const saveHasValidId = isValidPlayerId(parsed.playerId);
    const resolvedPlayerId = profileHasValidId
      ? existingProfile!.userId!.trim()
      : saveHasValidId
        ? parsed.playerId!.trim()
        : generatePlayerId();

    const profileSavedName =
      typeof existingProfile?.playerName === 'string' ? existingProfile.playerName.trim().slice(0, 16) : '';
    const rawSavedName = typeof parsed.playerName === 'string' ? parsed.playerName.trim().slice(0, 16) : '';
    let legacyMpName = '';
    try {
      legacyMpName = window.localStorage.getItem(MP_NAME_KEY)?.trim().slice(0, 16) ?? '';
    } catch {
      // Ignore storage errors
    }
    const resolvedPlayerName = profileSavedName || rawSavedName || legacyMpName || getDefaultPlayerName(resolvedPlayerId);
    const resolvedCredits =
      typeof parsed.credits === 'number' && Number.isFinite(parsed.credits)
        ? Math.max(0, Math.floor(parsed.credits))
        : typeof existingProfile?.credits === 'number' && Number.isFinite(existingProfile.credits)
          ? Math.max(0, Math.floor(existingProfile.credits))
          : 1200;
    const loaded: SaveData = {
      credits: resolvedCredits,
      wrenches: safeInt(parsed.wrenches, 0),
      diamonds: safeInt(parsed.diamonds, 0),
      xp: safeInt(parsed.xp, 0),
      level: safeInt(parsed.level, 1, 1),
      nitroLevel: Math.min(3, safeInt(parsed.nitroLevel, 1, 1)),
      adFree: Boolean(parsed.adFree),
      vipPass: Boolean(parsed.vipPass),
      lastRewardAt: safeInt(parsed.lastRewardAt, 0),
      unlockedCars,
      selectedCar: parsed.selectedCar && unlockedCars.includes(parsed.selectedCar) ? parsed.selectedCar : 'veloce',
      selectedDriver: DRIVER_SPECS.some((d) => d.id === parsed.selectedDriver)
        ? (parsed.selectedDriver as DriverId)
        : DEFAULT_DRIVER_ID,
      selectedPaint: typeof parsed.selectedPaint === 'string' ? parsed.selectedPaint : 'cobalt',
      selectedTrack: (['amalfi', 'alpine', 'tokyo'] as TrackId[]).includes(parsed.selectedTrack as TrackId)
        ? (parsed.selectedTrack as TrackId)
        : 'amalfi',
      selectedMode: parsed.selectedMode === 'highway' ? 'highway' : 'circuit',
      muted: Boolean(parsed.muted),
      volume:
        typeof parsed.volume === 'number' && Number.isFinite(parsed.volume)
          ? Math.max(0, Math.min(1, parsed.volume))
          : 1.0,
      engineVolume:
        typeof parsed.engineVolume === 'number' && Number.isFinite(parsed.engineVolume)
          ? Math.max(0, Math.min(1, parsed.engineVolume))
          : 1.0,
      engineMuted: Boolean(parsed.engineMuted),
      uiVoiceVolume:
        typeof parsed.uiVoiceVolume === 'number' && Number.isFinite(parsed.uiVoiceVolume)
          ? Math.max(0, Math.min(1, parsed.uiVoiceVolume))
          : 1.0,
      uiVoiceMuted: Boolean(parsed.uiVoiceMuted),
      bestTimesMs: parsed.bestTimesMs && typeof parsed.bestTimesMs === 'object' ? { ...parsed.bestTimesMs } : {},
      bestHighwayScore: safeInt(parsed.bestHighwayScore, 0),
      wins: safeInt(parsed.wins, 0),
      customization,
      upgrades,
      ...(() => {
        const unlockedCareerLevel = Math.min(10, safeInt(parsed.unlockedCareerLevel, 1, 1));
        const selectedCareerLevel = Math.min(
          unlockedCareerLevel,
          safeInt(parsed.selectedCareerLevel, unlockedCareerLevel, 1)
        );
        return { unlockedCareerLevel, selectedCareerLevel };
      })(),
      completedCareerLevels: Array.isArray(parsed.completedCareerLevels)
        ? Array.from(
            new Set(
              parsed.completedCareerLevels
                .filter((n): n is number => typeof n === 'number' && Number.isInteger(n) && n >= 1 && n <= 10)
            )
          ).sort((a, b) => a - b)
        : [],
      championTrophy: Boolean(parsed.championTrophy),
      playerId: resolvedPlayerId,
      playerName: resolvedPlayerName,
      usedUnlockCodes: Array.from(
        new Set([
          ...(Array.isArray(parsed.usedUnlockCodes)
            ? parsed.usedUnlockCodes
                .filter((c): c is string => typeof c === 'string' && c.trim().length > 0)
                .map((c) => c.trim().toUpperCase())
            : []),
          ...readStandaloneStringArray(USED_CODES_KEY).map((c) => c.trim().toUpperCase()),
        ])
      ),
      usedTxIds: Array.from(
        new Set([
          ...(Array.isArray(parsed.usedTxIds)
            ? parsed.usedTxIds
                .filter((c): c is string => typeof c === 'string' && c.trim().length > 0)
                .map((c) => c.trim().toLowerCase())
            : []),
          ...readStandaloneStringArray(USED_TX_IDS_KEY).map((c) => c.trim().toLowerCase()),
        ])
      ),
    };
    if (!profileHasValidId || !profileSavedName || !Array.isArray(existingProfile?.unlockedCars)) {
      writeSave(loaded);
    }
    return loaded;
  } catch {
    const profileIdValid = isValidPlayerId(existingProfile?.userId);
    const playerId = profileIdValid ? existingProfile!.userId!.trim() : generatePlayerId();
    const profileName =
      typeof existingProfile?.playerName === 'string' ? existingProfile.playerName.trim().slice(0, 16) : '';
    const fallback: SaveData = {
      ...DEFAULT_SAVE,
      playerId,
      playerName: profileName || getDefaultPlayerName(playerId),
      credits:
        typeof existingProfile?.credits === 'number' && Number.isFinite(existingProfile.credits)
          ? Math.max(0, Math.floor(existingProfile.credits))
          : DEFAULT_SAVE.credits,
      unlockedCars: Array.isArray(existingProfile?.unlockedCars)
        ? Array.from(new Set<CarId>(['veloce', 'stratos', ...existingProfile.unlockedCars]))
        : ['veloce', 'stratos'],
      customization: { ...DEFAULT_CUSTOMIZATION },
      upgrades: { ...DEFAULT_UPGRADES },
    };
    writeSave(fallback);
    return fallback;
  }
}

export function writeSave(save: SaveData): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(save));
    window.localStorage.setItem(USED_CODES_KEY, JSON.stringify(save.usedUnlockCodes));
    window.localStorage.setItem(USED_TX_IDS_KEY, JSON.stringify(save.usedTxIds));
    window.localStorage.setItem(MP_NAME_KEY, save.playerName.trim().slice(0, 16));
    writeUserProfile(save);
  } catch {
    // Ignore storage quota or sandbox restrictions
  }
}
