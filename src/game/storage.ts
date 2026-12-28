import { CarId, SaveData, TrackId } from './types';

const STORAGE_KEY = 'apex_run_save_v1';

export const DEFAULT_SAVE: SaveData = {
  credits: 0,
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
  selectedPaint: 'cobalt',
  selectedTrack: 'amalfi',
  selectedMode: 'circuit',
  muted: false,
  bestTimesMs: {},
  bestHighwayScore: 0,
  wins: 0,
};

const safeInt = (val: unknown, fallback: number, min = 0): number =>
  typeof val === 'number' && Number.isFinite(val) ? Math.max(min, Math.floor(val)) : fallback;

export function loadSave(): SaveData {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return { ...DEFAULT_SAVE };
    const parsed = JSON.parse(raw) as Partial<SaveData>;
    const unlockedCars: CarId[] = Array.isArray(parsed.unlockedCars)
      ? Array.from(new Set<CarId>(['veloce', 'stratos', ...parsed.unlockedCars]))
      : ['veloce', 'stratos'];

    return {
      credits: safeInt(parsed.credits, 0),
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
      selectedPaint: typeof parsed.selectedPaint === 'string' ? parsed.selectedPaint : 'corsa',
      selectedTrack: (['amalfi', 'alpine', 'tokyo'] as TrackId[]).includes(parsed.selectedTrack as TrackId)
        ? (parsed.selectedTrack as TrackId)
        : 'amalfi',
      selectedMode: parsed.selectedMode === 'highway' ? 'highway' : 'circuit',
      muted: Boolean(parsed.muted),
      bestTimesMs: parsed.bestTimesMs && typeof parsed.bestTimesMs === 'object' ? { ...parsed.bestTimesMs } : {},
      bestHighwayScore: safeInt(parsed.bestHighwayScore, 0),
      wins: safeInt(parsed.wins, 0),
    };
  } catch {
    return { ...DEFAULT_SAVE };
  }
}

export function writeSave(save: SaveData): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(save));
  } catch {
    // Ignore storage quota or sandbox restrictions
  }
}
