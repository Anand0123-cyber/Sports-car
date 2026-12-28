export type GameMode = 'circuit' | 'highway';
export type GamePhase = 'menu' | 'countdown' | 'racing' | 'paused' | 'finished';
export type TrackId = 'amalfi' | 'alpine' | 'tokyo';
export type CarId = 'veloce' | 'stratos' | 'hyperion';
export type CameraMode = 'chase' | 'hood' | 'far';

export interface PaintSwatch {
  id: string;
  label: string;
  hex: string;
  metalness: number;
  roughness: number;
  clearcoat: number;
}

export interface CarSpec {
  id: CarId;
  name: string;
  classLabel: string;
  topSpeedKmh: number;
  acceleration: number;
  handling: number;
  nitroPower: number;
  stats: {
    speed: number; // 0-100
    accel: number;
    grip: number;
    nitro: number;
  };
  unlockCost: number;
  defaultPaintId: string;
  wingStyle: 'lip' | 'gt' | 'hyper';
  lengthScale: number;
  widthScale: number;
}

export interface TrackSpec {
  id: TrackId;
  name: string;
  location: string;
  timeOfDay: string;
  laps: number;
  roadWidth: number;
  skyTop: string;
  skyHorizon: string;
  skyBottom: string;
  fogColor: string;
  fogDensity: number;
  sunColor: string;
  sunIntensity: number;
  sunPosition: [number, number, number];
  hemiSky: string;
  hemiGround: string;
  hemiIntensity: number;
  rimColor: string;
  rimIntensity: number;
  groundColor: string;
  curbA: string;
  curbB: string;
  isNight: boolean;
}

export const PAINT_SWATCHES: PaintSwatch[] = [
  { id: 'corsa', label: 'Corsa Red', hex: '#d92626', metalness: 0.55, roughness: 0.24, clearcoat: 1.0 },
  { id: 'alpine', label: 'Pearl White', hex: '#eaeef2', metalness: 0.25, roughness: 0.22, clearcoat: 1.0 },
  { id: 'solar', label: 'Solar Amber', hex: '#f59e0b', metalness: 0.65, roughness: 0.22, clearcoat: 1.0 },
  { id: 'cobalt', label: 'Bugatti Blue', hex: '#1e40af', metalness: 0.85, roughness: 0.22, clearcoat: 1.0 },
  { id: 'emerald', label: 'British Green', hex: '#0f766e', metalness: 0.68, roughness: 0.24, clearcoat: 1.0 },
  { id: 'obsidian', label: 'Obsidian', hex: '#18181b', metalness: 0.85, roughness: 0.2, clearcoat: 1.0 },
];

export const CAR_SPECS: CarSpec[] = [
  {
    id: 'veloce',
    name: 'Bugatti EB110 SS',
    classLabel: 'Quad-Turbo V12',
    topSpeedKmh: 348,
    acceleration: 1.12,
    handling: 1.08,
    nitroPower: 1.14,
    stats: { speed: 94, accel: 92, grip: 88, nitro: 90 },
    unlockCost: 0,
    defaultPaintId: 'cobalt',
    wingStyle: 'lip',
    lengthScale: 1.0,
    widthScale: 1.0,
  },
  {
    id: 'stratos',
    name: 'Ferrari 458',
    classLabel: 'V8 GT',
    topSpeedKmh: 325,
    acceleration: 1.06,
    handling: 1.14,
    nitroPower: 1.06,
    stats: { speed: 86, accel: 88, grip: 95, nitro: 82 },
    unlockCost: 0,
    defaultPaintId: 'corsa',
    wingStyle: 'gt',
    lengthScale: 1.02,
    widthScale: 1.02,
  },
  {
    id: 'hyperion',
    name: 'Bugatti EB110 LM',
    classLabel: 'Track Edition',
    topSpeedKmh: 372,
    acceleration: 1.22,
    handling: 1.16,
    nitroPower: 1.24,
    stats: { speed: 99, accel: 97, grip: 92, nitro: 98 },
    unlockCost: 1500,
    defaultPaintId: 'solar',
    wingStyle: 'hyper',
    lengthScale: 1.08,
    widthScale: 1.06,
  },
];

export const TRACK_SPECS: TrackSpec[] = [
  {
    id: 'amalfi',
    name: 'Amalfi Coast',
    location: 'Coastal City',
    timeOfDay: 'Coastal Day',
    laps: 3,
    roadWidth: 16,
    skyTop: '#1d4ed8',
    skyHorizon: '#93c5fd',
    skyBottom: '#1e3a8a',
    fogColor: '#4f7fc4',
    fogDensity: 0.0025,
    sunColor: '#fff4dc',
    sunIntensity: 1.4,
    sunPosition: [-140, 130, -140],
    hemiSky: '#60a5fa',
    hemiGround: '#1e293b',
    hemiIntensity: 0.72,
    rimColor: '#93c5fd',
    rimIntensity: 0.45,
    groundColor: '#133a63',
    curbA: '#b91c1c',
    curbB: '#cbd5e1',
    isNight: false,
  },
  {
    id: 'alpine',
    name: 'Stelvio Pass',
    location: 'Swiss Alps',
    timeOfDay: 'Crisp Dawn',
    laps: 3,
    roadWidth: 16,
    skyTop: '#1e40af',
    skyHorizon: '#93c5fd',
    skyBottom: '#334155',
    fogColor: '#5b82b8',
    fogDensity: 0.0025,
    sunColor: '#fff2dc',
    sunIntensity: 1.4,
    sunPosition: [140, 115, -130],
    hemiSky: '#7fb3f5',
    hemiGround: '#24332a',
    hemiIntensity: 0.7,
    rimColor: '#93c5fd',
    rimIntensity: 0.45,
    groundColor: '#26382c',
    curbA: '#b91c1c',
    curbB: '#cbd5e1',
    isNight: false,
  },
  {
    id: 'tokyo',
    name: 'Bayshore Loop',
    location: 'Tokyo Bay',
    timeOfDay: 'Midnight',
    laps: 3,
    roadWidth: 17,
    skyTop: '#070b18',
    skyHorizon: '#1c2642',
    skyBottom: '#0b0e17',
    fogColor: '#131a2e',
    fogDensity: 0.0031,
    sunColor: '#b7ccff',
    sunIntensity: 1.35,
    sunPosition: [80, 120, -100],
    hemiSky: '#5d7ab8',
    hemiGround: '#1a1924',
    hemiIntensity: 0.85,
    rimColor: '#f59e0b',
    rimIntensity: 1.2,
    groundColor: '#0e1422',
    curbA: '#f59e0b',
    curbB: '#27272a',
    isNight: true,
  },
];

export interface MinimapDot {
  x: number;
  y: number;
  isPlayer: boolean;
  color: string;
}

export interface HudSnapshot {
  phase: GamePhase;
  mode: GameMode;
  speedKmh: number;
  gear: number;
  rpmRatio: number; // 0-1
  nitro: number; // 0-1
  nitroActive: boolean;
  drifting: boolean;
  position: number;
  totalRacers: number;
  lap: number;
  totalLaps: number;
  raceTimeMs: number;
  bestLapMs: number | null;
  score: number;
  combo: number;
  distanceKm: number;
  timeLeftSec: number;
  countdownValue: number; // 3, 2, 1, 0 (GO)
  wrongWay: boolean;
  calloutText: string | null;
  calloutKey: number;
  minimapPoints: Array<{ x: number; y: number }>;
  minimapDots: MinimapDot[];
  cameraMode: CameraMode;
  muted: boolean;
  finishSummary: FinishSummary | null;
}

export interface FinishSummary {
  mode: GameMode;
  position: number;
  totalRacers: number;
  raceTimeMs: number;
  bestLapMs: number | null;
  score: number;
  distanceKm: number;
  nearMisses: number;
  creditsEarned: number;
  wrenchesEarned: number;
  xpEarned: number;
  leveledUp: boolean;
  newLevel: number;
  newBest: boolean;
  unlockedCarName: string | null;
}

export interface SaveData {
  credits: number;
  wrenches: number;
  diamonds: number;
  xp: number;
  level: number;
  nitroLevel: number;
  adFree: boolean;
  vipPass: boolean;
  lastRewardAt: number;
  unlockedCars: CarId[];
  selectedCar: CarId;
  selectedPaint: string;
  selectedTrack: TrackId;
  selectedMode: GameMode;
  muted: boolean;
  bestTimesMs: Partial<Record<TrackId, number>>;
  bestHighwayScore: number;
  wins: number;
}

export interface ControlInput {
  throttle: boolean;
  brake: boolean;
  left: boolean;
  right: boolean;
  nitro: boolean;
  steerAnalog: number; // -1 to 1 optional touch analog
}
