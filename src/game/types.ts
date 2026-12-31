export type GameMode = 'circuit' | 'highway';
export type GamePhase = 'menu' | 'entering' | 'countdown' | 'racing' | 'paused' | 'finished';
export type TrackId = 'amalfi' | 'alpine' | 'tokyo';
export type CarId = 'veloce' | 'stratos' | 'hyperion';
export type CameraMode = 'chase' | 'cockpit' | 'hood' | 'far';
export type DriverId =
  | 'pro_racer'
  | 'street_driver'
  | 'stunt_specialist'
  | 'street_phantom'
  | 'turbo_ace'
  | 'track_champion';
export type TransmissionMode = 'auto' | 'manual';

export interface DriverSpec {
  id: DriverId;
  name: string;
  role: string;
  specialty: string;
  tagline: string;
  modelUrl: string;
  suitColor: string;
  secondaryColor: string;
  accentColor: string;
  helmetColor: string;
  visorColor: string;
  skinTone: string;
  hairColor: string;
  gloveColor: string;
  bootColor: string;
  helmetStyle: 'aero_full' | 'open_goggles' | 'endurance_gold';
  fabricStyle: 'fia_quilted' | 'leather' | 'gt_weave';
  hasHelmet: boolean;
  stats: {
    reflex: number;
    control: number;
    focus: number;
  };
}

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
  difficulty: 'easy' | 'medium' | 'hard';
  difficultyLabel: 'Easy' | 'Medium' | 'Hard';
  lengthLabel: string;
  summary: string;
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

export type PaintFinish = 'glossy' | 'matte' | 'chrome';
export type DecalId = 'none' | 'stripes' | 'flames' | 'carbon_hood' | 'sponsor' | 'number';
export type RimFinishId = 'chrome' | 'matte_black' | 'bronze' | 'gold';
export type GarageCameraPreset = 'overview' | 'front' | 'side' | 'wheels' | 'rear';

export interface CarCustomization {
  paintFinish: PaintFinish;
  decal: DecalId;
  racingNumber: string;
  rimFinish: RimFinishId;
  underglowEnabled: boolean;
  underglowColor: string;
  spoilerEnabled: boolean;
  roofScoopEnabled: boolean;
}

export interface CarUpgrades {
  speed: number; // 1..5
  accel: number; // 1..5
  handling: number; // 1..5
  nitro: number; // 1..5
}

export const PAINT_FINISHES: Record<
  PaintFinish,
  { label: string; metalness: number; roughness: number; clearcoat: number; envMapIntensity: number }
> = {
  glossy: { label: 'Glossy', metalness: 0.9, roughness: 0.15, clearcoat: 1.0, envMapIntensity: 0.6 },
  matte: { label: 'Matte', metalness: 0.2, roughness: 0.75, clearcoat: 0.0, envMapIntensity: 0.35 },
  chrome: { label: 'Chrome', metalness: 1.0, roughness: 0.05, clearcoat: 1.0, envMapIntensity: 1.05 },
};

export const RIM_FINISHES: Array<{
  id: RimFinishId;
  label: string;
  hex: string;
  metalness: number;
  roughness: number;
}> = [
  { id: 'chrome', label: 'Chrome', hex: '#e5e7eb', metalness: 1.0, roughness: 0.12 },
  { id: 'matte_black', label: 'Matte Black', hex: '#18181b', metalness: 0.25, roughness: 0.72 },
  { id: 'bronze', label: 'Bronze', hex: '#92400e', metalness: 0.85, roughness: 0.26 },
  { id: 'gold', label: 'Gold', hex: '#eab308', metalness: 0.92, roughness: 0.18 },
];

export const UNDERGLOW_COLORS: Array<{ id: string; label: string; hex: string }> = [
  { id: 'cyan', label: 'Cyan', hex: '#22d3ee' },
  { id: 'blue', label: 'Electric Blue', hex: '#3b82f6' },
  { id: 'red', label: 'Crimson', hex: '#ef4444' },
  { id: 'green', label: 'Neon Green', hex: '#22c55e' },
  { id: 'purple', label: 'Ultraviolet', hex: '#a855f7' },
  { id: 'amber', label: 'Amber', hex: '#f59e0b' },
];

export const DECAL_OPTIONS: Array<{ id: DecalId; label: string; desc: string }> = [
  { id: 'none', label: 'Clean', desc: 'Solid paint' },
  { id: 'stripes', label: 'Stripes', desc: 'Twin racing lines' },
  { id: 'flames', label: 'Flames', desc: 'Aggressive side glow' },
  { id: 'carbon_hood', label: 'Carbon', desc: 'Woven carbon panel' },
  { id: 'sponsor', label: 'Sponsors', desc: 'Pro GT badges' },
  { id: 'number', label: 'Number', desc: 'Custom roundel' },
];

export const UPGRADE_COSTS = [0, 350, 750, 1300, 2100]; // index = current level (1..4 -> cost for next star)

export const DEFAULT_CUSTOMIZATION: CarCustomization = {
  paintFinish: 'glossy',
  decal: 'none',
  racingNumber: '07',
  rimFinish: 'chrome',
  underglowEnabled: false,
  underglowColor: '#22d3ee',
  spoilerEnabled: false,
  roofScoopEnabled: false,
};

export const DEFAULT_UPGRADES: CarUpgrades = {
  speed: 1,
  accel: 1,
  handling: 1,
  nitro: 1,
};

export const DRIVER_SPECS: DriverSpec[] = [
  {
    id: 'pro_racer',
    name: 'Alex Vance',
    role: 'Pro Formula Racer',
    specialty: 'Balanced',
    tagline: 'White/Red FIA racing suit, glossy aero helmet & dark tinted visor',
    modelUrl: 'https://threejs.org/examples/models/gltf/Soldier.glb',
    suitColor: '#f1f5f9',
    secondaryColor: '#dc2626',
    accentColor: '#ef4444',
    helmetColor: '#f8fafc',
    visorColor: '#090d16',
    skinTone: '#e0b090',
    hairColor: '#291e17',
    gloveColor: '#dc2626',
    bootColor: '#b91c1c',
    helmetStyle: 'aero_full',
    fabricStyle: 'fia_quilted',
    hasHelmet: true,
    stats: { reflex: 94, control: 94, focus: 94 },
  },
  {
    id: 'street_driver',
    name: 'Maya Lin',
    role: 'Drift Specialist',
    specialty: 'Cornering',
    tagline: 'Matte carbon racing jacket, amber accents & open-face drift helmet',
    modelUrl: 'https://threejs.org/examples/models/gltf/Michelle.glb',
    suitColor: '#18181b',
    secondaryColor: '#f59e0b',
    accentColor: '#f59e0b',
    helmetColor: '#1f2937',
    visorColor: '#0284c7',
    skinTone: '#e7bea0',
    hairColor: '#111318',
    gloveColor: '#1c1917',
    bootColor: '#18181b',
    helmetStyle: 'open_goggles',
    fabricStyle: 'leather',
    hasHelmet: true,
    stats: { reflex: 94, control: 98, focus: 90 },
  },
  {
    id: 'stunt_specialist',
    name: 'Marcus Cole',
    role: 'Apex Veteran',
    specialty: 'Top Speed',
    tagline: 'Navy & gold endurance racing suit with metallic gold visor helmet',
    modelUrl: 'https://threejs.org/examples/models/gltf/Soldier.glb',
    suitColor: '#172554',
    secondaryColor: '#eab308',
    accentColor: '#f59e0b',
    helmetColor: '#0f172a',
    visorColor: '#eab308',
    skinTone: '#b07b57',
    hairColor: '#181412',
    gloveColor: '#1e3a8a',
    bootColor: '#0f172a',
    helmetStyle: 'endurance_gold',
    fabricStyle: 'gt_weave',
    hasHelmet: true,
    stats: { reflex: 93, control: 93, focus: 98 },
  },
  {
    id: 'street_phantom',
    name: 'Kira Sato',
    role: 'Street Phantom',
    specialty: 'Nitro Boost',
    tagline: 'Midnight cyan night-sprint suit with smoked iridium aero visor',
    modelUrl: 'https://threejs.org/examples/models/gltf/Michelle.glb',
    suitColor: '#0f172a',
    secondaryColor: '#06b6d4',
    accentColor: '#22d3ee',
    helmetColor: '#0c192c',
    visorColor: '#06b6d4',
    skinTone: '#e9c7b1',
    hairColor: '#0f172a',
    gloveColor: '#083344',
    bootColor: '#090d16',
    helmetStyle: 'aero_full',
    fabricStyle: 'leather',
    hasHelmet: true,
    stats: { reflex: 98, control: 92, focus: 93 },
  },
  {
    id: 'turbo_ace',
    name: 'Liam Brooks',
    role: 'Turbo Ace',
    specialty: 'Acceleration',
    tagline: 'Emerald & graphite launch suit built for explosive corner exits',
    modelUrl: 'https://threejs.org/examples/models/gltf/Soldier.glb',
    suitColor: '#064e3b',
    secondaryColor: '#10b981',
    accentColor: '#34d399',
    helmetColor: '#111827',
    visorColor: '#10b981',
    skinTone: '#d9a786',
    hairColor: '#3b2618',
    gloveColor: '#065f46',
    bootColor: '#064e3b',
    helmetStyle: 'aero_full',
    fabricStyle: 'gt_weave',
    hasHelmet: true,
    stats: { reflex: 97, control: 91, focus: 95 },
  },
  {
    id: 'track_champion',
    name: 'Elena Rostova',
    role: 'Track Champion',
    specialty: 'Handling',
    tagline: 'Silver & crimson championship suit with precision touring helmet',
    modelUrl: 'https://threejs.org/examples/models/gltf/Michelle.glb',
    suitColor: '#3f3f46',
    secondaryColor: '#f43f5e',
    accentColor: '#fb7185',
    helmetColor: '#e4e4e7',
    visorColor: '#be123c',
    skinTone: '#eac4ab',
    hairColor: '#271c19',
    gloveColor: '#881337',
    bootColor: '#18181b',
    helmetStyle: 'endurance_gold',
    fabricStyle: 'fia_quilted',
    hasHelmet: true,
    stats: { reflex: 95, control: 99, focus: 96 },
  },
];

export const DEFAULT_DRIVER_ID: DriverId = 'pro_racer';

export const PAINT_SWATCHES: PaintSwatch[] = [
  { id: 'metallic_red', label: 'Metallic Red', hex: '#dc2626', metalness: 0.9, roughness: 0.15, clearcoat: 1.0 },
  { id: 'midnight_black', label: 'Midnight Black', hex: '#111318', metalness: 0.9, roughness: 0.15, clearcoat: 1.0 },
  { id: 'pearl_white', label: 'Pearl White', hex: '#e5e7eb', metalness: 0.35, roughness: 0.22, clearcoat: 1.0 },
  { id: 'cobalt', label: 'Electric Blue', hex: '#1e40af', metalness: 0.85, roughness: 0.22, clearcoat: 1.0 },
  { id: 'neon_green', label: 'Neon Green', hex: '#22c55e', metalness: 0.85, roughness: 0.18, clearcoat: 1.0 },
  { id: 'matte_gold', label: 'Matte Gold', hex: '#ca8a04', metalness: 0.65, roughness: 0.45, clearcoat: 0.25 },
  { id: 'carbon_grey', label: 'Carbon Grey', hex: '#374151', metalness: 0.82, roughness: 0.24, clearcoat: 1.0 },
];

export const CAR_SPECS: CarSpec[] = [
  {
    id: 'veloce',
    name: 'Bugatti EB110 SS',
    classLabel: 'Quad-Turbo V12',
    topSpeedKmh: 148,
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
    topSpeedKmh: 145,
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
    topSpeedKmh: 150,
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
    name: 'Sunset Coastal Highway',
    difficulty: 'easy',
    difficultyLabel: 'Easy',
    lengthLabel: '6.2 km',
    summary: 'Wide sweeping bends, long straights, palms & sunset ocean views',
    location: 'Coastal Resort Circuit',
    timeOfDay: 'Golden Sunset',
    laps: 3,
    roadWidth: 18,
    skyTop: '#1e3a8a',
    skyHorizon: '#fdba74',
    skyBottom: '#fb923c',
    fogColor: '#c78a6b',
    fogDensity: 0.0012,
    sunColor: '#ffd4a3',
    sunIntensity: 1.62,
    sunPosition: [-220, 72, -260],
    hemiSky: '#fdba74',
    hemiGround: '#1e3a5f',
    hemiIntensity: 0.82,
    rimColor: '#fb923c',
    rimIntensity: 0.65,
    groundColor: '#124e78',
    curbA: '#dc2626',
    curbB: '#f8fafc',
    isNight: false,
  },
  {
    id: 'tokyo',
    name: 'Downtown Apex Grand Prix',
    difficulty: 'medium',
    difficultyLabel: 'Medium',
    lengthLabel: '6.6 km',
    summary: '90° street corners, chicanes, overpasses & glowing skyline',
    location: 'Extended Street Circuit',
    timeOfDay: 'City Night',
    laps: 3,
    roadWidth: 17,
    skyTop: '#081024',
    skyHorizon: '#233258',
    skyBottom: '#0c1220',
    fogColor: '#16203a',
    fogDensity: 0.00145,
    sunColor: '#cbd5f5',
    sunIntensity: 1.48,
    sunPosition: [150, 125, -180],
    hemiSky: '#6b88c9',
    hemiGround: '#1e1b2e',
    hemiIntensity: 0.92,
    rimColor: '#f59e0b',
    rimIntensity: 1.25,
    groundColor: '#0e1524',
    curbA: '#f59e0b',
    curbB: '#18181b',
    isNight: true,
  },
  {
    id: 'alpine',
    name: 'Mountain Ridge & Night Stadium',
    difficulty: 'hard',
    difficultyLabel: 'Hard',
    lengthLabel: '6.9 km',
    summary: 'Hairpins, steep elevation, rocky cliffs & floodlit stadium',
    location: 'Night Mountain Arena',
    timeOfDay: 'Night Floodlit',
    laps: 3,
    roadWidth: 15.5,
    skyTop: '#040814',
    skyHorizon: '#16243d',
    skyBottom: '#09111f',
    fogColor: '#111b2e',
    fogDensity: 0.00155,
    sunColor: '#dbeafe',
    sunIntensity: 1.5,
    sunPosition: [190, 155, -210],
    hemiSky: '#6485b8',
    hemiGround: '#14221c',
    hemiIntensity: 0.94,
    rimColor: '#38bdf8',
    rimIntensity: 1.18,
    groundColor: '#101d19',
    curbA: '#ef4444',
    curbB: '#e2e8f0',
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
  gearLabel: string;
  transmissionMode: TransmissionMode;
  rpmRatio: number; // 0-1
  nitro: number; // 0-1
  nitroFuel: number; // 0-100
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
  volume: number;
  finishSummary: FinishSummary | null;
  careerLevelId: number | null;
  careerTitle: string | null;
  careerGoalLabel: string | null;
  careerGoalProgress: string | null;
  careerGoalStatus: 'active' | 'done' | 'failed';
  careerTimeLeftSec: number | null;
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
  careerLevelId?: number | null;
  careerTitle?: string | null;
  careerGoalLabel?: string | null;
  careerPassed?: boolean;
  careerFailReason?: string | null;
  careerRewardCoins?: number;
  careerAlreadyClaimed?: boolean;
  careerNextLevelId?: number | null;
  careerAwardedTrophy?: boolean;
  careerCollisions?: number;
  careerNitroUses?: number;
  careerPeakSpeedKmh?: number;
  careerHyperSpeedSec?: number;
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
  selectedDriver: DriverId;
  selectedPaint: string;
  selectedTrack: TrackId;
  selectedMode: GameMode;
  muted: boolean;
  volume: number;
  engineVolume: number;
  engineMuted: boolean;
  uiVoiceVolume: number;
  uiVoiceMuted: boolean;
  bestTimesMs: Partial<Record<TrackId, number>>;
  bestHighwayScore: number;
  wins: number;
  customization: CarCustomization;
  upgrades: CarUpgrades;
  unlockedCareerLevel: number; // 1..10
  selectedCareerLevel: number; // 1..unlockedCareerLevel
  completedCareerLevels: number[];
  championTrophy: boolean;
  playerId: string; // e.g. APEX-84921
  playerName: string; // e.g. Racer_84921
  usedUnlockCodes: string[];
  usedTxIds: string[];
}

export interface ControlInput {
  throttle: boolean;
  brake: boolean;
  left: boolean;
  right: boolean;
  nitro: boolean;
  steerAnalog: number; // -1 to 1 optional touch analog
}
