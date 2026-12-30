import {
  CarCustomization,
  CarId,
  CarUpgrades,
  DecalId,
  DEFAULT_CUSTOMIZATION,
  DEFAULT_DRIVER_ID,
  DEFAULT_UPGRADES,
  DriverId,
  PaintFinish,
  RimFinishId,
  SaveData,
  TrackId,
} from './types';

import { generatePlayerId, isValidPlayerId } from './payments';

const STORAGE_KEY = 'apex_run_save_v1';
const USED_CODES_KEY = 'usedUnlockCodes';
const USED_TX_IDS_KEY = 'usedTxIds';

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
  bestTimesMs: {},
  bestHighwayScore: 0,
  wins: 0,
  customization: { ...DEFAULT_CUSTOMIZATION },
  upgrades: { ...DEFAULT_UPGRADES },
  unlockedCareerLevel: 1,
  selectedCareerLevel: 1,
  completedCareerLevels: [],
  championTrophy: false,
  playerId: 'APEX-8492',
  usedUnlockCodes: [],
  usedTxIds: [],
};

const safeInt = (val: unknown, fallback: number, min = 0): number =>
  typeof val === 'number' && Number.isFinite(val) ? Math.max(min, Math.floor(val)) : fallback;

const clampStar = (val: unknown): number => Math.min(5, safeInt(val, 1, 1));

export function loadSave(): SaveData {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      const fresh: SaveData = {
        ...DEFAULT_SAVE,
        playerId: generatePlayerId(),
        usedUnlockCodes: readStandaloneStringArray(USED_CODES_KEY).map((c) => c.trim().toUpperCase()),
        usedTxIds: readStandaloneStringArray(USED_TX_IDS_KEY).map((c) => c.trim().toLowerCase()),
        customization: { ...DEFAULT_CUSTOMIZATION },
        upgrades: { ...DEFAULT_UPGRADES },
      };
      writeSave(fresh);
      return fresh;
    }
    const parsed = JSON.parse(raw) as Partial<SaveData>;
    const unlockedCars: CarId[] = Array.isArray(parsed.unlockedCars)
      ? Array.from(new Set<CarId>(['veloce', 'stratos', ...parsed.unlockedCars]))
      : ['veloce', 'stratos'];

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

    const hadValidPlayerId = isValidPlayerId(parsed.playerId);
    const loaded: SaveData = {
      credits: safeInt(parsed.credits, 1200),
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
      selectedDriver: (['pro_racer', 'street_driver', 'stunt_specialist'] as DriverId[]).includes(
        parsed.selectedDriver as DriverId
      )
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
      playerId: hadValidPlayerId ? parsed.playerId!.trim() : generatePlayerId(),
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
    if (!hadValidPlayerId) {
      writeSave(loaded);
    }
    return loaded;
  } catch {
    return {
      ...DEFAULT_SAVE,
      playerId: generatePlayerId(),
      customization: { ...DEFAULT_CUSTOMIZATION },
      upgrades: { ...DEFAULT_UPGRADES },
    };
  }
}

export function writeSave(save: SaveData): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(save));
    window.localStorage.setItem(USED_CODES_KEY, JSON.stringify(save.usedUnlockCodes));
    window.localStorage.setItem(USED_TX_IDS_KEY, JSON.stringify(save.usedTxIds));
  } catch {
    // Ignore storage quota or sandbox restrictions
  }
}
