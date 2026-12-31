import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import {
  CAR_SPECS,
  CameraMode,
  CarCustomization,
  CarId,
  CarUpgrades,
  ControlInput,
  DEFAULT_CUSTOMIZATION,
  DEFAULT_DRIVER_ID,
  DEFAULT_UPGRADES,
  DriverId,
  FinishSummary,
  GameMode,
  GamePhase,
  GarageCameraPreset,
  HudSnapshot,
  MinimapDot,
  PAINT_SWATCHES,
  TRACK_SPECS,
  TrackId,
  TransmissionMode,
} from './types';
import {
  applyCustomizationToRig,
  attachCarModelToRig,
  createEmptyCarRig,
  getPlayerModelKind,
  getPlayerModelLabel,
  loadCarModelTemplate,
  RACE_CAR_WIDTH,
  setRigTargetWidth,
  SHOWROOM_BUGATTI_WIDTH,
  SupercarRig,
} from './buildSupercar';
import { buildTrack, BuiltTrack, TrackFrame } from './track';
import { createContactShadowTexture } from './textures';
import { audioManager } from '../utils/AudioManager.js';
import { assetManager } from './AssetManager';
import { CustomTreePackInfo, loadGlbFromFile } from './foliage';
import { CustomBuildingPackInfo } from './buildings';
import {
  buildCareerHudState,
  CareerLevelSpec,
  evaluateCareerObjective,
  getCareerLevel,
} from './career';
import {
  CabinMetrics,
  computeCabinMetrics,
  createDriverDoorHingeRig,
  DoorHingeRig,
  DriverRig,
  loadDriverRigAsync,
  resetDriverToStanding,
  setDriverHeadVisible,
  updateDriverEnterCutscene,
  updateDriverIdle,
  updateDriverSeated,
} from './drivers';
import { MultiplayerPlayerPresence, PlayerTelemetryPayload } from './multiplayer';

interface RemoteRacerState {
  playerId: string;
  name: string;
  carId: CarId;
  paintHex: string;
  rig: SupercarRig;
  nameTag: THREE.Sprite;
  nameTagTex: THREE.CanvasTexture;
  targetPos: THREE.Vector3;
  targetYaw: number;
  targetPitch: number;
  targetRoll: number;
  targetSteer: number;
  targetSpeedKmh: number;
  targetBoost: boolean;
  targetBraking: boolean;
  s: number;
  lateral: number;
  lap: number;
  totalProgress: number;
  hasTelemetry: boolean;
  lastUpdateAt: number;
  wheelAngle: number;
  nearMissCooldown: number;
}

function lerpAngle(current: number, target: number, alpha: number): number {
  let diff = ((target - current + Math.PI) % (Math.PI * 2)) - Math.PI;
  if (diff < -Math.PI) diff += Math.PI * 2;
  return current + diff * alpha;
}

interface RacerState {
  id: string;
  rig: SupercarRig;
  s: number;
  prevS: number;
  lateral: number;
  lateralVel: number;
  speedKmh: number;
  lap: number;
  totalProgress: number;
  steerAngle: number;
  driftAngle: number;
  targetLane: number;
  laneTimer: number;
  baseSkill: number;
  color: string;
  nearMissCooldown: number;
  isTraffic: boolean;
  finished: boolean;
  finishTimeMs: number;
}

interface Particle {
  active: boolean;
  pos: THREE.Vector3;
  vel: THREE.Vector3;
  life: number;
  maxLife: number;
  size: number;
  kind: 'smoke' | 'spark' | 'nitroBlue' | 'nitroOrange';
}

interface SkidMark {
  active: boolean;
  pos: THREE.Vector3;
  yaw: number;
  life: number;
  maxLife: number;
}

export interface EngineCallbacks {
  onHudUpdate: (snapshot: HudSnapshot) => void;
  onFinish: (summary: FinishSummary) => void;
  onContextLost: () => void;
  onContextRestored: () => void;
  onModelStatus?: (status: {
    loading: boolean;
    progress: number;
    error: string | null;
    modelName: string;
  }) => void;
  onLocalTelemetry?: (
    telemetry: Omit<PlayerTelemetryPayload, 'playerId' | 'name' | 'carId' | 'paintHex' | 'ts'>
  ) => void;
  onMultiplayerFinish?: (raceTimeMs: number) => void;
}

// Module-level reusable temp objects (Zero GC in hot loop!)
const _tmpVecA = new THREE.Vector3();
const _tmpVecB = new THREE.Vector3();
const _tmpVecC = new THREE.Vector3();
const _camGoalPos = new THREE.Vector3();
const _camGoalLook = new THREE.Vector3();
const _camCurrentPos = new THREE.Vector3();
const _camCurrentLook = new THREE.Vector3();
const _dummy = new THREE.Object3D();
const _tmpFrame: TrackFrame = {
  s: 0,
  point: new THREE.Vector3(),
  tangent: new THREE.Vector3(),
  right: new THREE.Vector3(),
  up: new THREE.Vector3(),
};
const _tmpFrameAhead: TrackFrame = {
  s: 0,
  point: new THREE.Vector3(),
  tangent: new THREE.Vector3(),
  right: new THREE.Vector3(),
  up: new THREE.Vector3(),
};

// Distinct metallic paint colors for the 5 Ferrari 458 AI opponents:
// gloss black, royal blue, yellow, emerald green, silver
const RIVAL_PAINTS = ['#111318', '#1d4ed8', '#facc15', '#059669', '#d1d5db'];
const TRAFFIC_PAINTS = ['#111318', '#1d4ed8', '#facc15', '#059669', '#d1d5db', '#991b1b', '#e5e7eb', '#334155'];

export class ApexGameEngine {
  private container: HTMLElement;
  private callbacks: EngineCallbacks;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private isSoftwareGl: boolean;
  private maxAniso: number;
  private shadowTexture: THREE.CanvasTexture;
  private pmremGenerator: THREE.PMREMGenerator;
  private audio = audioManager;
  private liveGear = 1;
  private liveRpmRatio = 0.05;

  private keyLight: THREE.DirectionalLight;
  private hemiLight: THREE.HemisphereLight;
  private rimLight: THREE.DirectionalLight;

  private track: BuiltTrack | null = null;
  private playerRig: SupercarRig | null = null;
  private driverRig: DriverRig | null = null;
  private doorHingeRig: DoorHingeRig | null = null;
  private driverId: DriverId = DEFAULT_DRIVER_ID;
  private cabinMetrics: CabinMetrics = computeCabinMetrics(
    new THREE.Box3(new THREE.Vector3(-1.2, 0, -2.5), new THREE.Vector3(1.2, 1.32, 2.5))
  );
  private enterTimer = 0;
  private readonly enterDuration = 2.7;
  private doorCloseSoundPlayed = false;
  private driverLoadToken = 0;
  private entryGlowLight: THREE.PointLight | null = null;
  private playerGlassMats: Array<{ mat: THREE.Material; baseOpacity: number; baseTransparent: boolean }> = [];
  private resizeObserver: ResizeObserver | null = null;
  private modelLoadToken = 0;
  private rivalLoadToken = 0;
  private customPaintApplied = false;
  private rivals: RacerState[] = [];
  private multiplayerActive = false;
  private multiplayerLocalPlayerId: string | null = null;
  private multiplayerLapsOverride: number | null = null;
  private multiplayerGridOrder: string[] = [];
  private remotePlayers = new Map<string, RemoteRacerState>();
  private remoteLoadToken = 0;
  private mpTelemetryAccum = 0;

  // Particle pool (InstancedMesh)
  private particleCount = 160;
  private particles: Particle[] = [];
  private particleMesh: THREE.InstancedMesh;
  private particleColor = new THREE.Color();

  // Temporary asphalt skid marks pool (InstancedMesh)
  private skidCount = 160;
  private skidMarks: SkidMark[] = [];
  private skidMesh: THREE.InstancedMesh;
  private skidCursor = 0;

  // State
  private mode: GameMode = 'circuit';
  private phase: GamePhase = 'menu';
  private trackId: TrackId = 'amalfi';
  private carId: CarId = 'veloce';
  private paintId = 'corsa';
  private cameraMode: CameraMode = 'chase';

  private playerS = 0;
  private playerPrevS = 0;
  private playerLateral = 0;
  private playerLateralVel = 0;
  private playerPos = new THREE.Vector3();
  private playerYaw = 0;
  private playerYawVel = 0;
  private playerPitch = 0;
  private playerRoll = 0;
  private playerWrongWay = false;
  private playerSpeedKmh = 0;
  private playerSteer = 0;
  private playerDriftAngle = 0;
  private playerDrifting = false;
  private playerNitro = 1.0;
  private nitroFuel = 100; // 0..100 tank (drains in ~3.5s, refills in ~9s)
  private nitroDepletedLock = false;
  private nitroLevel = 1;
  private playerNitroActive = false;
  private boostPadTimer = 0;
  private shakeIntensity = 0;
  private hitCooldown = 0;
  private transmissionMode: TransmissionMode = 'auto';
  private manualGear = 1; // -1 = R, 0 = N, 1..6 = forward gears
  private reverseSpeedKmh = 0;

  // Career Mode state & per-race mission metrics
  private activeCareerLevel: CareerLevelSpec | null = null;
  private careerNitroUses = 0;
  private careerPrevManualNitro = false;
  private careerPeakSpeedKmh = 0;
  private careerCollisions = 0;
  private careerHyperSpeedSec = 0;
  private careerTimedOut = false;

  private lap = 1;
  private lapStartMs = 0;
  private bestLapMs: number | null = null;
  private raceTimeMs = 0;
  private totalProgress = 0;
  private distanceKm = 0;
  private score = 0;
  private combo = 1;
  private comboTimer = 0;
  private nearMisses = 0;
  private timeLeftSec = 60;
  private countdownTimer = 0;
  private lastCountdownBeep = 4;
  private menuOrbitAngle = -0.82;
  private menuDragging = false;
  private menuOrbitVel = 0;
  private menuAutoResumeDelay = 0;
  private garageOpen = false;
  private orbitControls: OrbitControls;
  private garagePresetGoal: THREE.Vector3 | null = null;
  private garageTargetGoal: THREE.Vector3 | null = null;
  private customization: CarCustomization = { ...DEFAULT_CUSTOMIZATION };
  private upgrades: CarUpgrades = { ...DEFAULT_UPGRADES };
  private calloutText: string | null = null;
  private calloutTimer = 0;
  private calloutKey = 0;
  private finishSummary: FinishSummary | null = null;

  private input: ControlInput = {
    throttle: false,
    brake: false,
    left: false,
    right: false,
    nitro: false,
    steerAnalog: 0,
  };

  private frameId = 0;
  private lastTime = 0;
  private animTime = 0;
  private hudAccum = 0;
  private disposed = false;
  private customTreePack: { scene: THREE.Group; fileName: string } | null = null;
  private customBuildingPack: { scene: THREE.Group; fileName: string } | null = null;
  private keyDownHandler: (e: KeyboardEvent) => void;
  private keyUpHandler: (e: KeyboardEvent) => void;
  private resizeHandler: () => void;
  private orientationHandler: () => void;
  private orientationTimer: number | null = null;
  private contextLostHandler: (e: Event) => void;
  private contextRestoredHandler: () => void;

  constructor(container: HTMLElement, callbacks: EngineCallbacks, initial: {
    trackId: TrackId;
    carId: CarId;
    paintId: string;
    mode: GameMode;
    muted: boolean;
    volume?: number;
    engineVolume?: number;
    engineMuted?: boolean;
    uiVoiceVolume?: number;
    uiVoiceMuted?: boolean;
    driverId?: DriverId;
    customization?: CarCustomization;
    upgrades?: CarUpgrades;
  }) {
    this.container = container;
    this.callbacks = callbacks;
    this.trackId = initial.trackId;
    this.carId = initial.carId;
    this.paintId = initial.paintId;
    this.mode = initial.mode;
    if (initial.driverId) this.driverId = initial.driverId;
    if (initial.customization) this.customization = { ...initial.customization };
    if (initial.upgrades) this.upgrades = { ...initial.upgrades };
    if (typeof initial.volume === 'number') this.audio.setVolume(initial.volume);
    this.audio.setMuted(initial.muted);
    if (typeof initial.engineVolume === 'number') this.audio.setEngineVolume(initial.engineVolume);
    if (typeof initial.engineMuted === 'boolean') this.audio.setEngineMuted(initial.engineMuted);
    if (typeof initial.uiVoiceVolume === 'number') this.audio.setUiVoiceVolume(initial.uiVoiceVolume);
    if (typeof initial.uiVoiceMuted === 'boolean') this.audio.setUiVoiceMuted(initial.uiVoiceMuted);

    // Software WebGL detection per Three.js skill directive
    this.isSoftwareGl = (() => {
      try {
        const probeCanvas = document.createElement('canvas');
        const gl = probeCanvas.getContext('webgl2');
        if (!gl) return true;
        const ext = gl.getExtension('WEBGL_debug_renderer_info');
        const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
        const gpu = String(gl.getParameter(param));
        gl.getExtension('WEBGL_lose_context')?.loseContext();
        return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
      } catch {
        return true;
      }
    })();

    const renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
    });
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 0.9;
    renderer.setPixelRatio(this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 1.5));
    renderer.shadowMap.enabled = !this.isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    const initW = container.clientWidth || window.innerWidth;
    const initH = Math.max(container.clientHeight || window.innerHeight, 1);
    renderer.setSize(initW, initH);
    container.appendChild(renderer.domElement);
    this.renderer = renderer;
    this.maxAniso = renderer.capabilities.getMaxAnisotropy();
    assetManager.setMaxAnisotropy(this.maxAniso);

    // Context loss safety
    this.contextLostHandler = (e: Event) => {
      e.preventDefault();
      this.callbacks.onContextLost();
    };
    this.contextRestoredHandler = () => {
      this.callbacks.onContextRestored();
    };
    renderer.domElement.addEventListener('webglcontextlost', this.contextLostHandler);
    renderer.domElement.addEventListener('webglcontextrestored', this.contextRestoredHandler);

    const scene = new THREE.Scene();
    this.scene = scene;

    // Subtle studio reflection map (zero white haze)
    const pmremGenerator = new THREE.PMREMGenerator(renderer);
    this.pmremGenerator = pmremGenerator;
    scene.environment = pmremGenerator.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environmentIntensity = 0.75;

    const camera = new THREE.PerspectiveCamera(62, initW / initH, 0.2, 3800);
    this.camera = camera;

    // Smooth 360° OrbitControls enabled during Garage customization mode
    const orbitControls = new OrbitControls(camera, renderer.domElement);
    orbitControls.enableDamping = true;
    orbitControls.dampingFactor = 0.08;
    orbitControls.enablePan = false;
    orbitControls.minDistance = 4.1;
    orbitControls.maxDistance = 10.5;
    orbitControls.maxPolarAngle = Math.PI * 0.485;
    orbitControls.minPolarAngle = Math.PI * 0.12;
    orbitControls.enabled = false;
    orbitControls.addEventListener('start', () => {
      // Cancel preset ease as soon as player manually grabs the car
      this.garagePresetGoal = null;
      this.garageTargetGoal = null;
    });
    this.orbitControls = orbitControls;

    // Three-point lighting rig (warm key, cool hemisphere fill, crisp rim)
    const keyLight = new THREE.DirectionalLight(0xfff4dc, 1.35);
    keyLight.castShadow = !this.isSoftwareGl;
    keyLight.shadow.mapSize.set(512, 512);
    keyLight.shadow.camera.near = 5;
    keyLight.shadow.camera.far = 175;
    keyLight.shadow.camera.left = -55;
    keyLight.shadow.camera.right = 55;
    keyLight.shadow.camera.top = 55;
    keyLight.shadow.camera.bottom = -55;
    keyLight.shadow.bias = -0.0004;
    keyLight.shadow.normalBias = 0.025;
    scene.add(keyLight);
    scene.add(keyLight.target);
    this.keyLight = keyLight;

    const hemiLight = new THREE.HemisphereLight(0xf4b58b, 0x323a46, 1.05);
    scene.add(hemiLight);
    this.hemiLight = hemiLight;

    const rimLight = new THREE.DirectionalLight(0x90b4f8, 0.9);
    rimLight.position.set(120, 48, 120);
    scene.add(rimLight);
    this.rimLight = rimLight;

    this.shadowTexture = createContactShadowTexture();

    // Instanced particle pool for drift smoke, sparks & subtle exhaust wisps (smooth spheres, no boxy cubes)
    const pGeo = new THREE.SphereGeometry(0.18, 7, 6);
    const pMat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.58,
      depthWrite: false,
    });
    const particleMesh = new THREE.InstancedMesh(pGeo, pMat, this.particleCount);
    particleMesh.frustumCulled = false;
    particleMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    scene.add(particleMesh);
    this.particleMesh = particleMesh;
    for (let i = 0; i < this.particleCount; i++) {
      this.particles.push({
        active: false,
        pos: new THREE.Vector3(),
        vel: new THREE.Vector3(),
        life: 0,
        maxLife: 0.6,
        size: 0.5,
        kind: 'smoke',
      });
      _dummy.position.set(0, -100, 0);
      _dummy.scale.set(0, 0, 0);
      _dummy.updateMatrix();
      particleMesh.setMatrixAt(i, _dummy.matrix);
    }
    particleMesh.instanceMatrix.needsUpdate = true;

    // Temporary dark asphalt skid marks pool
    const skidGeo = new THREE.PlaneGeometry(0.32, 1.35);
    skidGeo.rotateX(-Math.PI / 2);
    const skidMat = new THREE.MeshBasicMaterial({
      color: 0x0b0d12,
      transparent: true,
      opacity: 0.58,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    });
    const skidMesh = new THREE.InstancedMesh(skidGeo, skidMat, this.skidCount);
    skidMesh.frustumCulled = false;
    skidMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    scene.add(skidMesh);
    this.skidMesh = skidMesh;
    for (let i = 0; i < this.skidCount; i++) {
      this.skidMarks.push({
        active: false,
        pos: new THREE.Vector3(),
        yaw: 0,
        life: 0,
        maxLife: 6.5,
      });
      _dummy.position.set(0, -100, 0);
      _dummy.scale.set(0, 0, 0);
      _dummy.updateMatrix();
      skidMesh.setMatrixAt(i, _dummy.matrix);
    }
    skidMesh.instanceMatrix.needsUpdate = true;

    // Build initial world
    this.rebuildWorld();
    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }

    // Bind events
    this.keyDownHandler = (e: KeyboardEvent) => this.handleKey(e, true);
    this.keyUpHandler = (e: KeyboardEvent) => this.handleKey(e, false);
    window.addEventListener('keydown', this.keyDownHandler);
    window.addEventListener('keyup', this.keyUpHandler);

    this.resizeHandler = () => this.handleResize();
    this.orientationHandler = () => {
      this.handleResize();
      if (this.orientationTimer !== null) {
        window.clearTimeout(this.orientationTimer);
      }
      this.orientationTimer = window.setTimeout(() => {
        this.orientationTimer = null;
        if (!this.disposed) this.handleResize();
      }, 120);
    };
    window.addEventListener('resize', this.resizeHandler);
    window.addEventListener('orientationchange', this.orientationHandler);
    if (typeof ResizeObserver !== 'undefined') {
      this.resizeObserver = new ResizeObserver(() => this.handleResize());
      this.resizeObserver.observe(this.container);
    }

    this.lastTime = performance.now();
    this.emitHud();
    this.startLoop();
  }

  private handleKey(e: KeyboardEvent, down: boolean): void {
    const code = e.code;
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(code)) {
      e.preventDefault();
    }
    if (down) this.audio.unlock();

    if (code === 'KeyW' || code === 'ArrowUp') this.input.throttle = down;
    if (code === 'KeyS' || code === 'ArrowDown') this.input.brake = down;
    if (code === 'KeyA' || code === 'ArrowLeft') this.input.left = down;
    if (code === 'KeyD' || code === 'ArrowRight') this.input.right = down;
    if (code === 'Space' || code === 'ShiftLeft' || code === 'ShiftRight') this.input.nitro = down;

    if (down && code === 'KeyC' && (this.phase === 'racing' || this.phase === 'countdown')) {
      this.cycleCamera();
    }
    if (down && (code === 'KeyP' || code === 'Escape')) {
      if (this.phase === 'racing') this.setPaused(true);
      else if (this.phase === 'paused') this.setPaused(false);
    }
    if (down && code === 'KeyM') {
      this.toggleMute();
    }
    if (down && (this.phase === 'racing' || this.phase === 'countdown')) {
      if (code === 'KeyE' || code === 'BracketRight' || code === 'Period') {
        this.shiftGearUp();
      } else if (code === 'KeyQ' || code === 'BracketLeft' || code === 'Comma') {
        this.shiftGearDown();
      } else if (code === 'KeyG') {
        this.toggleTransmissionMode();
      }
    }
  }

  public setTouchInput(patch: Partial<ControlInput>): void {
    this.audio.unlock();
    Object.assign(this.input, patch);
  }

  public setShowroomDragging(dragging: boolean): void {
    this.menuDragging = dragging;
    if (dragging) {
      this.menuOrbitVel = 0;
      this.menuAutoResumeDelay = 2.6;
    } else {
      this.menuAutoResumeDelay = 2.6;
    }
  }

  public orbitShowroom(deltaRadians: number): void {
    this.menuOrbitAngle += deltaRadians;
    this.menuOrbitVel = THREE.MathUtils.clamp(deltaRadians * 28, -4.5, 4.5);
    this.menuAutoResumeDelay = 2.6;
  }

  private handleResize(): void {
    const w = this.container.clientWidth || window.innerWidth;
    const h = Math.max(this.container.clientHeight || window.innerHeight, 1);
    const dpr = this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 1.5);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setPixelRatio(dpr);
    this.renderer.setSize(w, h);
  }

  private getTrackSpec() {
    return TRACK_SPECS.find((t) => t.id === this.trackId) ?? TRACK_SPECS[0];
  }

  private getCarSpec(id: CarId = this.carId) {
    return CAR_SPECS.find((c) => c.id === id) ?? CAR_SPECS[0];
  }

  private getPaintSwatch(id: string = this.paintId) {
    return PAINT_SWATCHES.find((p) => p.id === id) ?? PAINT_SWATCHES[0];
  }

  private rebuildWorld(): void {
    // Cleanup previous track & cars
    if (this.track) {
      this.scene.remove(this.track.group);
      this.track.dispose();
      this.track = null;
    }
    if (this.playerRig) {
      this.scene.remove(this.playerRig.root);
      this.playerRig.dispose();
      this.playerRig = null;
    }
    this.clearRivals();

    const tSpec = this.getTrackSpec();
    this.scene.background = new THREE.Color(tSpec.fogColor);
    this.scene.fog = new THREE.FogExp2(tSpec.fogColor, tSpec.fogDensity);

    this.keyLight.color.set(tSpec.sunColor);
    this.keyLight.intensity = tSpec.sunIntensity;
    this.hemiLight.color.set(tSpec.hemiSky);
    this.hemiLight.groundColor.set(tSpec.hemiGround);
    this.hemiLight.intensity = tSpec.hemiIntensity;
    this.rimLight.color.set(tSpec.rimColor);
    this.rimLight.intensity = tSpec.rimIntensity;

    const track = buildTrack(tSpec, this.maxAniso);
    if (this.customTreePack) {
      try {
        track.foliage.applyCustomGlbScene(this.customTreePack.scene, this.customTreePack.fileName);
      } catch {
        // Ignore if pack fails on track rebuild; keep default trees
      }
    }
    if (this.customBuildingPack) {
      try {
        track.buildings.applyCustomGlbScene(
          this.customBuildingPack.scene,
          this.customBuildingPack.fileName
        );
      } catch {
        // Ignore if pack fails on track rebuild; keep default buildings
      }
    }
    this.track = track;
    this.scene.add(track.group);

    this.playerRig = createEmptyCarRig(this.getPaintSwatch(), this.shadowTexture, {
      isNight: tSpec.isNight,
    });
    this.scene.add(this.playerRig.root);
    this.attachPlayerModel();
    this.mountPlayerDriver();

    this.resetGridPositions();
    this.snapCameraImmediate();
  }

  private mountPlayerDriver(): void {
    const carRig = this.playerRig;
    if (!carRig) return;

    const token = ++this.driverLoadToken;
    if (this.driverRig) {
      this.driverRig.root.parent?.remove(this.driverRig.root);
      this.driverRig.dispose();
      this.driverRig = null;
    }

    this.refreshDoorHingeRig();

    loadDriverRigAsync(this.driverId, { castShadows: !this.isSoftwareGl })
      .then((rig) => {
        if (this.disposed || token !== this.driverLoadToken || !this.playerRig) {
          rig.dispose();
          return;
        }
        // Parent inside car chassis so driver moves seamlessly with suspension, pitch & roll
        this.playerRig.chassis.add(rig.root);
        this.driverRig = rig;

        if (this.phase === 'menu') {
          resetDriverToStanding(rig, this.cabinMetrics);
          updateDriverIdle(rig, 0.016);
        } else if (this.phase === 'entering') {
          const progress = THREE.MathUtils.clamp(this.enterTimer / this.enterDuration, 0, 1);
          rig.root.visible = true;
          updateDriverEnterCutscene(
            rig,
            this.doorHingeRig,
            progress,
            0.016,
            this.cabinMetrics,
            this.playerRig.leftDoorPivot
          );
        } else {
          const lateralG = THREE.MathUtils.clamp(this.playerLateralVel / 9.5, -1, 1);
          updateDriverSeated(rig, this.playerSteer, lateralG, this.cabinMetrics);
        }
        this.syncDriverHeadVisibility();
      })
      .catch(() => {
        // Keep race playable cleanly even if external humanoid GLB CDN is temporarily blocked
      });
  }

  private refreshDoorHingeRig(): void {
    const carRig = this.playerRig;
    if (!carRig) return;
    if (this.doorHingeRig) {
      this.doorHingeRig.dispose();
      this.doorHingeRig.pivot.parent?.remove(this.doorHingeRig.pivot);
      this.doorHingeRig = null;
    }
    const door = createDriverDoorHingeRig(this.cabinMetrics, carRig.discreteLeftDoorMesh);
    carRig.chassis.add(door.pivot);
    this.doorHingeRig = door;

    // Attach subtle cockpit entry highlight light inside driver-side doorway
    if (!this.entryGlowLight) {
      this.entryGlowLight = new THREE.PointLight(0x38bdf8, 0, 4.2);
    }
    this.entryGlowLight.intensity = 0;
    this.entryGlowLight.position.set(
      this.cabinMetrics.seatPos.x - 0.35,
      this.cabinMetrics.carHeight * 0.65,
      this.cabinMetrics.seatPos.z
    );
    carRig.chassis.add(this.entryGlowLight);
  }

  private syncDriverHeadVisibility(): void {
    if (!this.driverRig) return;
    // Hide driver's head/hair mesh ONLY in Driver Cockpit View (visible in Chase & Hood modes!)
    const showHead =
      this.phase === 'menu' || this.phase === 'entering' || this.cameraMode !== 'cockpit';
    setDriverHeadVisible(this.driverRig, showHead);
  }

  private collectCarGlassMaterials(): void {
    this.playerGlassMats = [];
    if (!this.playerRig) return;
    const seen = new Set<THREE.Material>();
    this.playerRig.chassis.traverse((obj) => {
      if (!(obj instanceof THREE.Mesh)) return;
      if (this.doorHingeRig && obj.parent === this.doorHingeRig.pivot) return;
      const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
      for (const m of mats) {
        if (!m || seen.has(m)) continue;
        const lower = (m.name || '').toLowerCase();
        const meshLower = (obj.name || '').toLowerCase();
        const isGlass =
          lower.includes('windofs') ||
          lower.includes('windor') ||
          lower.includes('glass') ||
          lower.includes('window') ||
          lower.includes('windshield') ||
          meshLower.includes('windofs') ||
          meshLower.includes('windor') ||
          meshLower.includes('glass') ||
          meshLower.includes('window') ||
          meshLower.includes('windshield');
        if (isGlass) {
          m.transparent = true;
          m.opacity = 0.25;
          m.depthWrite = false;
          m.needsUpdate = true;
          seen.add(m);
          this.playerGlassMats.push({
            mat: m,
            baseOpacity: 0.25,
            baseTransparent: true,
          });
        }
      }
    });
  }

  private setCarWindowOpenness(openness: number): void {
    const t = THREE.MathUtils.clamp(openness, 0, 1);
    for (const entry of this.playerGlassMats) {
      if (t <= 0.001) {
        entry.mat.opacity = entry.baseOpacity;
        entry.mat.transparent = entry.baseTransparent;
      } else {
        entry.mat.transparent = true;
        entry.mat.opacity = THREE.MathUtils.lerp(entry.baseOpacity, 0.1, t);
      }
    }
  }

  private getTargetPlayerWidth(): number {
    const kind = getPlayerModelKind(this.carId);
    if (this.phase === 'menu' && kind === 'bugatti') {
      return SHOWROOM_BUGATTI_WIDTH;
    }
    return RACE_CAR_WIDTH;
  }

  private attachPlayerModel(): void {
    const targetRig = this.playerRig;
    if (!targetRig) return;
    const kind = getPlayerModelKind(this.carId);
    const modelName = getPlayerModelLabel(kind);
    const token = ++this.modelLoadToken;

    this.callbacks.onModelStatus?.({ loading: true, progress: 0, error: null, modelName });

    loadCarModelTemplate(kind, (pct) => {
      if (this.disposed || token !== this.modelLoadToken) return;
      this.callbacks.onModelStatus?.({ loading: true, progress: pct, error: null, modelName });
    })
      .then((template) => {
        if (this.disposed || token !== this.modelLoadToken || !this.playerRig) return;
        attachCarModelToRig(this.playerRig, kind, template, {
          castShadows: !this.isSoftwareGl,
          applyCustomPaint: true,
          targetWidth: this.getTargetPlayerWidth(),
        });
        applyCustomizationToRig(this.playerRig, this.getPaintSwatch(), this.customization);
        this.cabinMetrics = computeCabinMetrics(this.playerRig.carLocalBounds);
        this.refreshDoorHingeRig();
        this.collectCarGlassMaterials();
        if (this.driverRig) {
          if (this.phase === 'menu') {
            resetDriverToStanding(this.driverRig, this.cabinMetrics);
          } else if (this.phase === 'entering') {
            const progress = THREE.MathUtils.clamp(this.enterTimer / this.enterDuration, 0, 1);
            this.driverRig.root.visible = true;
            updateDriverEnterCutscene(
              this.driverRig,
              this.doorHingeRig,
              progress,
              0.016,
              this.cabinMetrics,
              this.playerRig.leftDoorPivot
            );
          } else {
            const lateralG = THREE.MathUtils.clamp(this.playerLateralVel / 9.5, -1, 1);
            updateDriverSeated(this.driverRig, this.playerSteer, lateralG, this.cabinMetrics);
          }
        }
        this.callbacks.onModelStatus?.({ loading: false, progress: 100, error: null, modelName });
      })
      .catch((err) => {
        if (this.disposed || token !== this.modelLoadToken) return;
        const msg =
          err instanceof Error && err.message
            ? err.message
            : `Unable to download ${modelName} .glb model.`;
        this.callbacks.onModelStatus?.({ loading: false, progress: 0, error: msg, modelName });
      });
  }

  private attachFerrariToOpponents(): void {
    const token = ++this.rivalLoadToken;
    if (this.rivals.length === 0) return;

    loadCarModelTemplate('ferrari')
      .then((ferrariTemplate) => {
        if (this.disposed || token !== this.rivalLoadToken) return;
        for (const r of this.rivals) {
          attachCarModelToRig(r.rig, 'ferrari', ferrariTemplate, {
            castShadows: false,
            targetWidth: RACE_CAR_WIDTH,
          });
          r.rig.bodyPaintMat.color.set(r.color);
          r.rig.bodyPaintMat.metalness = 0.85;
          r.rig.bodyPaintMat.roughness = 0.22;
          r.rig.bodyPaintMat.clearcoat = 0.85;
          r.rig.bodyPaintMat.envMapIntensity = 0.72;
        }
      })
      .catch((err) => {
        console.error('Failed to load Ferrari 458 opponent model:', err);
      });
  }

  public retryModelLoad(): void {
    this.attachPlayerModel();
  }

  private clearRivals(): void {
    this.rivalLoadToken++;
    for (const r of this.rivals) {
      this.scene.remove(r.rig.root);
      r.rig.dispose();
    }
    this.rivals = [];
  }

  private createNameTagSprite(name: string, accentHex: string): {
    sprite: THREE.Sprite;
    texture: THREE.CanvasTexture;
  } {
    const canvas = document.createElement('canvas');
    canvas.width = 320;
    canvas.height = 84;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.clearRect(0, 0, canvas.width, canvas.height);

      // Rounded dark pill background
      const padX = 14;
      const padY = 12;
      const w = canvas.width - padX * 2;
      const h = canvas.height - padY * 2;
      const r = h / 2;
      ctx.fillStyle = 'rgba(9, 13, 20, 0.86)';
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.28)';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(padX + r, padY);
      ctx.lineTo(padX + w - r, padY);
      ctx.quadraticCurveTo(padX + w, padY, padX + w, padY + r);
      ctx.lineTo(padX + w, padY + h - r);
      ctx.quadraticCurveTo(padX + w, padY + h, padX + w - r, padY + h);
      ctx.lineTo(padX + r, padY + h);
      ctx.quadraticCurveTo(padX, padY + h, padX, padY + h - r);
      ctx.lineTo(padX, padY + r);
      ctx.quadraticCurveTo(padX, padY, padX + r, padY);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Accent paint swatch dot
      ctx.fillStyle = accentHex || '#38bdf8';
      ctx.beginPath();
      ctx.arc(padX + 28, canvas.height / 2, 11, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,0.85)';
      ctx.lineWidth = 2;
      ctx.stroke();

      // Player display name
      const safeName = (name || 'Racer').trim().slice(0, 14);
      ctx.font = 'bold 30px system-ui, -apple-system, sans-serif';
      ctx.fillStyle = '#f8fafc';
      ctx.textBaseline = 'middle';
      ctx.textAlign = 'left';
      ctx.fillText(safeName, padX + 52, canvas.height / 2 + 1);
    }

    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.needsUpdate = true;

    const mat = new THREE.SpriteMaterial({
      map: texture,
      transparent: true,
      depthTest: false,
      depthWrite: false,
    });
    const sprite = new THREE.Sprite(mat);
    sprite.scale.set(3.4, 0.9, 1);
    sprite.position.set(0, 2.35, 0);
    sprite.renderOrder = 10;
    return { sprite, texture };
  }

  private clearRemotePlayers(): void {
    this.remoteLoadToken++;
    for (const rp of this.remotePlayers.values()) {
      this.scene.remove(rp.rig.root);
      rp.nameTag.material.dispose();
      rp.nameTagTex.dispose();
      rp.rig.dispose();
    }
    this.remotePlayers.clear();
  }

  public removeRemotePlayer(playerId: string): void {
    const rp = this.remotePlayers.get(playerId);
    if (!rp) return;
    this.scene.remove(rp.rig.root);
    rp.nameTag.material.dispose();
    rp.nameTagTex.dispose();
    rp.rig.dispose();
    this.remotePlayers.delete(playerId);
  }

  private getGridSlotPlacement(slotIndex: number, len: number): { s: number; lateral: number; offset: number } {
    const row = Math.floor(slotIndex / 2);
    const lane = slotIndex % 2 === 0 ? -2.8 : 2.8;
    const offset = 14 + row * 8.5;
    return {
      s: (len - offset + len) % len,
      lateral: lane,
      offset,
    };
  }

  private spawnRemotePlayer(player: MultiplayerPlayerPresence, slotIndex: number): void {
    if (!this.track) return;
    if (this.remotePlayers.has(player.playerId)) return;
    const tSpec = this.getTrackSpec();
    const len = this.track.length;
    const paint = {
      ...PAINT_SWATCHES[0],
      id: `mp_${player.playerId}`,
      label: player.name,
      hex: player.paintHex || '#38bdf8',
    };
    const rig = createEmptyCarRig(paint, this.shadowTexture, {
      isNight: tSpec.isNight,
      isOpponent: true,
    });
    const { sprite, texture } = this.createNameTagSprite(player.name, paint.hex);
    rig.root.add(sprite);
    this.scene.add(rig.root);

    const slot = this.getGridSlotPlacement(slotIndex, len);
    this.applyCarTransform(rig, slot.s, slot.lateral, 0, 0, 0, 0, false, false);

    const state: RemoteRacerState = {
      playerId: player.playerId,
      name: player.name,
      carId: player.carId,
      paintHex: paint.hex,
      rig,
      nameTag: sprite,
      nameTagTex: texture,
      targetPos: rig.root.position.clone(),
      targetYaw: rig.root.rotation.y,
      targetPitch: rig.chassis.rotation.x,
      targetRoll: 0,
      targetSteer: 0,
      targetSpeedKmh: 0,
      targetBoost: false,
      targetBraking: false,
      s: slot.s,
      lateral: slot.lateral,
      lap: 1,
      totalProgress: -slot.offset,
      hasTelemetry: false,
      lastUpdateAt: performance.now(),
      wheelAngle: 0,
      nearMissCooldown: 0,
    };
    this.remotePlayers.set(player.playerId, state);

    const kind = getPlayerModelKind(player.carId);
    const token = this.remoteLoadToken;
    loadCarModelTemplate(kind)
      .then((template) => {
        if (this.disposed || token !== this.remoteLoadToken) return;
        const current = this.remotePlayers.get(player.playerId);
        if (!current) return;
        attachCarModelToRig(current.rig, kind, template, {
          castShadows: false,
          targetWidth: RACE_CAR_WIDTH,
        });
        current.rig.bodyPaintMat.color.set(current.paintHex);
        current.rig.bodyPaintMat.metalness = 0.85;
        current.rig.bodyPaintMat.roughness = 0.22;
        current.rig.bodyPaintMat.clearcoat = 0.85;
        current.rig.bodyPaintMat.envMapIntensity = 0.72;
      })
      .catch(() => {
        // Keep remote car rig visible even if model load retries later
      });
  }

  public startMultiplayerRace(opts: {
    trackId: TrackId;
    laps: number;
    players: MultiplayerPlayerPresence[];
    localPlayerId: string;
    gridOrder: string[];
  }): void {
    this.audio.unlock();
    this.audio.resetGearbox();
    this.manualGear = 1;
    this.reverseSpeedKmh = 0;
    this.garageOpen = false;
    this.orbitControls.enabled = false;
    this.garagePresetGoal = null;
    this.garageTargetGoal = null;
    this.calloutText = null;
    this.activeCareerLevel = null;
    this.mode = 'circuit';
    this.multiplayerActive = true;
    this.multiplayerLocalPlayerId = opts.localPlayerId;
    this.multiplayerLapsOverride = Math.max(1, Math.min(10, opts.laps));
    this.multiplayerGridOrder = [...opts.gridOrder];
    this.mpTelemetryAccum = 0;

    if (this.trackId !== opts.trackId) {
      this.trackId = opts.trackId;
      this.rebuildWorld();
    } else {
      this.clearRivals();
    }

    this.clearRemotePlayers();
    this.enterRaceCountdown();

    for (const p of opts.players) {
      if (p.playerId === opts.localPlayerId) continue;
      const idx = opts.gridOrder.indexOf(p.playerId);
      this.spawnRemotePlayer(p, idx >= 0 ? idx : this.remotePlayers.size + 1);
    }
    this.emitHud();
  }

  public syncMultiplayerLobbyPlayers(players: MultiplayerPlayerPresence[]): void {
    if (!this.multiplayerActive) return;
    const activeIds = new Set(players.map((p) => p.playerId));
    for (const existingId of Array.from(this.remotePlayers.keys())) {
      if (!activeIds.has(existingId)) {
        this.removeRemotePlayer(existingId);
      }
    }
  }

  public exitMultiplayerMode(): void {
    this.multiplayerActive = false;
    this.multiplayerLocalPlayerId = null;
    this.multiplayerLapsOverride = null;
    this.multiplayerGridOrder = [];
    this.mpTelemetryAccum = 0;
    this.clearRemotePlayers();
    this.returnToMenu();
  }

  public updateRemoteTelemetry(payload: PlayerTelemetryPayload): void {
    if (!this.multiplayerActive) return;
    if (payload.playerId === this.multiplayerLocalPlayerId) return;

    let rp = this.remotePlayers.get(payload.playerId);
    if (!rp) {
      this.spawnRemotePlayer(
        {
          playerId: payload.playerId,
          name: payload.name,
          carId: payload.carId,
          carName: payload.carId,
          driverId: 'pro_racer',
          driverName: '',
          paintId: 'custom',
          paintHex: payload.paintHex || '#38bdf8',
          isHost: false,
          joinedAt: Date.now(),
        },
        this.remotePlayers.size + 1
      );
      rp = this.remotePlayers.get(payload.playerId);
    }
    if (!rp) return;

    rp.targetPos.set(payload.x, payload.y, payload.z);
    rp.targetYaw = payload.yaw;
    rp.targetPitch = payload.pitch;
    rp.targetRoll = payload.roll;
    rp.targetSteer = payload.steer;
    rp.targetSpeedKmh = payload.speedKmh;
    rp.targetBoost = payload.boost;
    rp.targetBraking = Boolean(payload.braking || payload.speedKmh < -0.5);
    rp.lap = payload.lap;
    rp.s = payload.s;
    rp.lateral = payload.lateral;
    rp.totalProgress = payload.totalProgress;
    rp.lastUpdateAt = performance.now();

    if (!rp.hasTelemetry) {
      rp.hasTelemetry = true;
      rp.rig.root.position.copy(rp.targetPos);
      rp.rig.root.rotation.set(0, rp.targetYaw, 0);
    }
  }

  private emitLocalTelemetry(): void {
    if (!this.multiplayerActive || !this.playerRig || !this.callbacks.onLocalTelemetry) return;
    const netSpeedKmh =
      this.reverseSpeedKmh > 0.1 && this.playerSpeedKmh < 1
        ? -this.reverseSpeedKmh
        : this.playerSpeedKmh;
    this.callbacks.onLocalTelemetry({
      x: Number(this.playerRig.root.position.x.toFixed(2)),
      y: Number(this.playerRig.root.position.y.toFixed(2)),
      z: Number(this.playerRig.root.position.z.toFixed(2)),
      yaw: Number(this.playerRig.root.rotation.y.toFixed(4)),
      pitch: Number(this.playerRig.chassis.rotation.x.toFixed(4)),
      roll: Number(this.playerRig.chassis.rotation.z.toFixed(4)),
      steer: Number(this.playerSteer.toFixed(3)),
      speedKmh: Math.round(netSpeedKmh),
      boost: this.playerNitroActive,
      braking: this.input.brake || this.reverseSpeedKmh > 0.1,
      lap: this.lap,
      s: Number(this.playerS.toFixed(2)),
      lateral: Number(this.playerLateral.toFixed(2)),
      totalProgress: Number(this.totalProgress.toFixed(2)),
    });
  }

  private stepRemotePlayers(dt: number): void {
    if (!this.multiplayerActive || this.remotePlayers.size === 0) return;
    const alpha = 1 - Math.exp(-14 * dt);
    const isNight = this.getTrackSpec().isNight;

    for (const rp of this.remotePlayers.values()) {
      if (rp.hasTelemetry) {
        rp.rig.root.position.lerp(rp.targetPos, alpha);
        const nextYaw = lerpAngle(rp.rig.root.rotation.y, rp.targetYaw, alpha);
        rp.rig.root.rotation.set(0, nextYaw, 0);
        rp.rig.chassis.rotation.x = THREE.MathUtils.lerp(
          rp.rig.chassis.rotation.x,
          rp.targetPitch,
          alpha
        );
        rp.rig.chassis.rotation.z = THREE.MathUtils.lerp(
          rp.rig.chassis.rotation.z,
          rp.targetRoll,
          alpha
        );
      }
      for (const p of rp.rig.frontSteerPivots) {
        p.rotation.y = THREE.MathUtils.lerp(p.rotation.y, -rp.targetSteer * 0.42, alpha);
      }
      const rds = (rp.targetSpeedKmh / 6.1) * 1.8 * dt;
      rp.wheelAngle = rds * 0.85;
      for (const w of rp.rig.wheels) {
        w.rotation.x -= rp.wheelAngle;
      }
      rp.rig.tailLightMat.emissiveIntensity =
        rp.targetBraking || rp.targetSpeedKmh < -0.5 ? 6.2 : isNight ? 2.6 : 1.3;
      for (const flame of rp.rig.nitroFlames) {
        flame.visible = rp.targetBoost;
        if (rp.targetBoost) {
          flame.scale.set(1, 1, (0.8 + Math.random() * 0.65) * 1.45);
        }
      }
    }
  }

  private resetGridPositions(): void {
    if (!this.track || !this.playerRig) return;
    this.clearRivals();
    const len = this.track.length;
    const tSpec = this.getTrackSpec();

    if (this.multiplayerActive) {
      const localSlotIdx =
        this.multiplayerLocalPlayerId !== null
          ? Math.max(0, this.multiplayerGridOrder.indexOf(this.multiplayerLocalPlayerId))
          : 0;
      const slot = this.getGridSlotPlacement(localSlotIdx, len);
      this.playerS = slot.s;
      this.playerPrevS = slot.s;
      this.playerLateral = slot.lateral;
      this.totalProgress = -slot.offset;
    } else if (this.mode === 'circuit') {
      // Starting grid behind start/finish line — player starts P6 for thrilling overtakes!
      this.playerS = (len - 46 + len) % len;
      this.playerPrevS = this.playerS;
      this.playerLateral = 2.6;
      this.totalProgress = -46;

      for (let i = 0; i < 5; i++) {
        const paint = {
          ...PAINT_SWATCHES[0],
          id: `rival_${i}`,
          label: 'Rival',
          hex: RIVAL_PAINTS[i % RIVAL_PAINTS.length],
        };
        const rig = createEmptyCarRig(paint, this.shadowTexture, {
          isNight: tSpec.isNight,
          isOpponent: true,
        });
        this.scene.add(rig.root);
        const startOffset = 10 + i * 7.2;
        const lane = i % 2 === 0 ? -2.6 : 2.6;
        const rs = (len - startOffset + len) % len;
        this.rivals.push({
          id: `rival_${i}`,
          rig,
          s: rs,
          prevS: rs,
          lateral: lane,
          lateralVel: 0,
          speedKmh: 0,
          lap: 1,
          totalProgress: -startOffset,
          steerAngle: 0,
          driftAngle: 0,
          targetLane: lane,
          laneTimer: 1.5 + Math.random() * 2.5,
          baseSkill: 0.8 + i * 0.055,
          color: paint.hex,
          nearMissCooldown: 0,
          isTraffic: false,
          finished: false,
          finishTimeMs: 0,
        });
      }
    } else {
      // Endless Highway mode: spawn 8 cruising traffic cars spread smoothly ahead
      this.playerS = 18;
      this.playerPrevS = 18;
      this.playerLateral = 0;
      this.totalProgress = 0;
      const laneCenters = [-4.6, 0, 4.6];
      for (let i = 0; i < 8; i++) {
        const paint = {
          ...PAINT_SWATCHES[0],
          id: `traffic_${i}`,
          label: 'Traffic',
          hex: TRAFFIC_PAINTS[i % TRAFFIC_PAINTS.length],
        };
        const rig = createEmptyCarRig(paint, this.shadowTexture, {
          isNight: tSpec.isNight,
          isOpponent: true,
        });
        this.scene.add(rig.root);
        const ts = (this.playerS + 85 + i * 68) % len;
        const lane = laneCenters[i % 3];
        this.rivals.push({
          id: `traffic_${i}`,
          rig,
          s: ts,
          prevS: ts,
          lateral: lane,
          lateralVel: 0,
          speedKmh: 115 + (i % 3) * 28,
          lap: 1,
          totalProgress: 0,
          steerAngle: 0,
          driftAngle: 0,
          targetLane: lane,
          laneTimer: 2 + Math.random() * 3,
          baseSkill: 0.5,
          color: paint.hex,
          nearMissCooldown: 0,
          isTraffic: true,
          finished: false,
          finishTimeMs: 0,
        });
      }
    }

    this.playerLateralVel = 0;
    this.playerSpeedKmh = 0;
    this.playerSteer = 0;
    this.playerDriftAngle = 0;
    this.playerDrifting = false;
    this.playerNitro = 1.0;
    this.nitroFuel = 100;
    this.nitroDepletedLock = false;
    this.playerNitroActive = false;
    this.boostPadTimer = 0;
    this.lap = 1;
    this.lapStartMs = 0;
    this.bestLapMs = null;
    this.raceTimeMs = 0;
    this.distanceKm = 0;
    this.score = 0;
    this.combo = 1;
    this.comboTimer = 0;
    this.nearMisses = 0;
    this.timeLeftSec = this.activeCareerLevel?.timeLimitSec ?? 60;
    this.careerNitroUses = 0;
    this.careerPrevManualNitro = false;
    this.careerPeakSpeedKmh = 0;
    this.careerCollisions = 0;
    this.careerHyperSpeedSec = 0;
    this.careerTimedOut = false;
    this.finishSummary = null;
    this.shakeIntensity = 0;
    this.hitCooldown = 0;

    const startFrame = this.track.getFrameAtS(this.playerS, _tmpFrame);
    this.playerPos.copy(startFrame.point).addScaledVector(startFrame.right, this.playerLateral);
    this.playerPos.y += 0.02;
    this.playerYaw = Math.atan2(-startFrame.tangent.x, -startFrame.tangent.z);
    this.playerPitch = Math.asin(THREE.MathUtils.clamp(startFrame.tangent.y, -0.5, 0.5));
    this.playerRoll = 0;
    this.playerYawVel = 0;
    this.playerWrongWay = false;

    this.applyManualCarTransform(this.playerRig, 0, 0, false, false);
    for (const r of this.rivals) {
      this.applyCarTransform(r.rig, r.s, r.lateral, 0, 0, 0, 0, false);
    }
    if (!this.multiplayerActive) {
      this.attachFerrariToOpponents();
    }
    this.setStartLights(0);
  }

  private setStartLights(stage: number): void {
    if (!this.track) return;
    // stage: 0 off, 1/2/3 red pods, 4 all green go!
    this.track.startLightMats.forEach((m, idx) => {
      if (stage === 4) {
        m.color.setHex(0x22c55e);
      } else if (stage >= idx + 1 && idx < 3) {
        m.color.setHex(0xef4444);
      } else {
        m.color.setHex(0x27272a);
      }
    });
  }

  public setSelection(opts: {
    trackId?: TrackId;
    carId?: CarId;
    paintId?: string;
    mode?: GameMode;
  }): void {
    const trackChanged = opts.trackId !== undefined && opts.trackId !== this.trackId;
    const carChanged = opts.carId !== undefined && opts.carId !== this.carId;
    const paintChanged = opts.paintId !== undefined && opts.paintId !== this.paintId;
    const modeChanged = opts.mode !== undefined && opts.mode !== this.mode;

    if (opts.trackId) this.trackId = opts.trackId;
    if (opts.carId) this.carId = opts.carId;
    if (opts.paintId) this.paintId = opts.paintId;
    if (opts.mode) this.mode = opts.mode;

    if (trackChanged) {
      this.rebuildWorld();
    } else if (carChanged && this.playerRig) {
      const nextKind = getPlayerModelKind(this.carId);
      if (this.playerRig.attachedKind !== nextKind) {
        this.attachPlayerModel();
      } else {
        applyCustomizationToRig(this.playerRig, this.getPaintSwatch(), this.customization);
      }
    } else if (paintChanged && this.playerRig) {
      this.customPaintApplied = true;
      applyCustomizationToRig(this.playerRig, this.getPaintSwatch(), this.customization);
    }

    if (modeChanged && this.phase === 'menu') {
      this.resetGridPositions();
    }
    this.emitHud();
  }

  public setCustomization(custom: CarCustomization): void {
    this.customization = { ...custom };
    this.customPaintApplied = true;
    if (this.playerRig && this.playerRig.modelLoaded) {
      applyCustomizationToRig(this.playerRig, this.getPaintSwatch(), this.customization);
    }
  }

  public setUpgrades(upgrades: CarUpgrades): void {
    this.upgrades = { ...upgrades };
  }

  public setDriver(driverId: DriverId): void {
    if (this.driverId === driverId && this.driverRig) return;
    this.driverId = driverId;
    this.mountPlayerDriver();
    // Smoothly glance showroom camera toward the driver standing beside the left door
    if (this.phase === 'menu' && !this.garageOpen) {
      this.menuOrbitAngle = -0.82;
      this.menuOrbitVel = 0;
      this.menuAutoResumeDelay = 4.5;
    }
  }

  public setGarageOpen(open: boolean): void {
    this.garageOpen = open;
    this.orbitControls.enabled = open && this.phase === 'menu';
    if (open) {
      this.audio.pauseLoops();
    }
    if (open && this.playerRig) {
      const p = this.playerRig.root.position;
      this.orbitControls.target.set(p.x, p.y + 0.85, p.z);
      this.setGarageCameraPreset('overview');
    } else {
      this.garagePresetGoal = null;
      this.garageTargetGoal = null;
    }
  }

  public setGarageCameraPreset(preset: GarageCameraPreset): void {
    if (!this.playerRig) return;
    const p = this.playerRig.root.position;
    const q = this.playerRig.root.quaternion;
    const localOffset = new THREE.Vector3(4.5, 1.85, 4.6);
    const lookOffset = new THREE.Vector3(0, 0.82, 0);

    if (preset === 'front') {
      localOffset.set(0, 1.35, -5.2);
      lookOffset.set(0, 0.72, -0.4);
    } else if (preset === 'side') {
      localOffset.set(6.2, 1.5, 0.15);
      lookOffset.set(0, 0.78, 0);
    } else if (preset === 'wheels') {
      localOffset.set(4.1, 0.78, -1.65);
      lookOffset.set(0.65, 0.42, -1.15);
    } else if (preset === 'rear') {
      localOffset.set(0, 1.48, 5.5);
      lookOffset.set(0, 0.75, 0.4);
    }

    localOffset.applyQuaternion(q);
    lookOffset.applyQuaternion(q);
    this.garagePresetGoal = new THREE.Vector3().copy(p).add(localOffset);
    this.garageTargetGoal = new THREE.Vector3().copy(p).add(lookOffset);
  }

  public setCareerLevel(levelId: number | null): void {
    const spec = getCareerLevel(levelId);
    this.activeCareerLevel = spec;
    if (spec) {
      this.mode = 'circuit';
      if (this.trackId !== spec.trackId) {
        this.setSelection({ trackId: spec.trackId, mode: 'circuit' });
      }
    }
    this.emitHud();
  }

  public startRace(skipCutscene = false): void {
    this.audio.unlock();
    this.audio.resetGearbox();
    this.manualGear = 1;
    this.reverseSpeedKmh = 0;
    this.garageOpen = false;
    this.orbitControls.enabled = false;
    this.garagePresetGoal = null;
    this.garageTargetGoal = null;
    this.calloutText = null;

    if (!skipCutscene && this.driverRig && this.playerRig) {
      // Ensure the cutscene uses the exact selected Garage driver model
      if (this.driverRig.driverId !== this.driverId) {
        this.mountPlayerDriver();
      }
      // Stage 2: 2.7s hinged-door swing open -> step in & sit -> door close
      this.phase = 'entering';
      this.enterTimer = 0;
      this.doorCloseSoundPlayed = false;
      this.audio.pauseLoops();
      this.audio.playDoorLatch(true);
      if (this.doorHingeRig) {
        this.doorHingeRig.pivot.rotation.y = 0;
      }
      if (this.playerRig.leftDoorPivot) {
        this.playerRig.leftDoorPivot.rotation.y = 0;
      }
      if (this.driverRig && this.driverRig.driverId === this.driverId) {
        resetDriverToStanding(this.driverRig, this.cabinMetrics);
        this.driverRig.root.visible = true;
      }
      if (this.entryGlowLight) {
        this.entryGlowLight.intensity = 0;
      }
      this.syncDriverHeadVisibility();
      this.emitHud();
      return;
    }

    this.enterRaceCountdown();
  }

  private enterRaceCountdown(): void {
    // Keep audio completely silent (gain = 0, AudioContext suspended) until countdown finishes
    this.audio.pauseLoops();
    this.audio.setAmbientContext('paused');
    this.phase = 'countdown';
    if (this.doorHingeRig) {
      this.doorHingeRig.pivot.rotation.y = 0;
    }
    if (this.playerRig?.leftDoorPivot) {
      this.playerRig.leftDoorPivot.rotation.y = 0;
    }
    if (this.entryGlowLight) {
      this.entryGlowLight.intensity = 0;
    }
    this.setCarWindowOpenness(0);
    if (this.playerRig) {
      setRigTargetWidth(this.playerRig, this.getTargetPlayerWidth());
    }
    if (this.driverRig && this.playerRig) {
      if (this.driverRig.root.parent !== this.playerRig.chassis) {
        this.playerRig.chassis.add(this.driverRig.root);
      }
      this.driverRig.root.visible = true;
      updateDriverSeated(this.driverRig, 0, 0, this.cabinMetrics);
    }
    this.resetGridPositions();
    this.countdownTimer = 3.2;
    this.lastCountdownBeep = 4;
    this.calloutText = null;
    this.syncDriverHeadVisibility();
    this.snapCameraImmediate();
    this.emitHud();
  }

  public returnToMenu(): void {
    this.phase = 'menu';
    this.enterTimer = 0;
    if (this.doorHingeRig) {
      this.doorHingeRig.pivot.rotation.y = 0;
    }
    if (this.playerRig?.leftDoorPivot) {
      this.playerRig.leftDoorPivot.rotation.y = 0;
    }
    if (this.entryGlowLight) {
      this.entryGlowLight.intensity = 0;
    }
    this.setCarWindowOpenness(0);
    if (this.playerRig) {
      setRigTargetWidth(this.playerRig, this.getTargetPlayerWidth());
    }
    if (this.driverRig) {
      resetDriverToStanding(this.driverRig, this.cabinMetrics);
      updateDriverIdle(this.driverRig, 0.016);
    }
    this.menuOrbitAngle = -0.82;
    this.resetGridPositions();
    this.syncDriverHeadVisibility();
    this.audio.pauseLoops();
    this.audio.setAmbientContext('paused');
    this.emitHud();
  }

  public setPaused(paused: boolean): void {
    if (paused && this.phase === 'racing') {
      this.phase = 'paused';
      this.audio.pauseLoops();
      this.audio.setAmbientContext('paused');
      this.emitHud();
    } else if (!paused && this.phase === 'paused') {
      this.phase = 'racing';
      this.audio.resumeLoops();
      this.audio.setAmbientContext(
        this.getTrackSpec().isNight ? 'night' : this.mode === 'highway' ? 'cruise' : 'race'
      );
      this.lastTime = performance.now();
      this.emitHud();
    }
  }

  public cycleCamera(): void {
    const order: CameraMode[] = ['chase', 'hood', 'cockpit'];
    const idx = order.indexOf(this.cameraMode);
    this.cameraMode = order[(idx + 1) % order.length];
    this.syncDriverHeadVisibility();
    // Snap immediately to calibrated camera mount so switching never flies through engine/body geometry
    if (this.phase === 'racing' || this.phase === 'countdown') {
      this.computeCameraGoals();
      _camCurrentPos.copy(_camGoalPos);
      _camCurrentLook.copy(_camGoalLook);
      this.camera.position.copy(_camCurrentPos);
      this.camera.lookAt(_camCurrentLook);
    }
    this.emitHud();
  }

  public setNitroLevel(level: number): void {
    this.nitroLevel = Math.max(1, Math.min(3, Math.floor(level)));
  }

  public toggleMute(): boolean {
    const next = this.audio.toggleMute();
    this.emitHud();
    return next;
  }

  public setVolume(volume: number): void {
    this.audio.setVolume(volume);
    this.emitHud();
  }

  public setEngineVolume(volume: number): void {
    this.audio.setEngineVolume(volume);
  }

  public setEngineMuted(muted: boolean): void {
    this.audio.setEngineMuted(muted);
  }

  public setUiVoiceVolume(volume: number): void {
    this.audio.setUiVoiceVolume(volume);
  }

  public setUiVoiceMuted(muted: boolean): void {
    this.audio.setUiVoiceMuted(muted);
  }

  public setVoiceDucking(active: boolean): void {
    this.audio.setVoiceDucking(active);
  }

  public shiftGearUp(): void {
    const prev = this.manualGear;
    if (this.transmissionMode === 'auto') {
      this.transmissionMode = 'manual';
      const base = this.playerSpeedKmh < 1 && !this.input.throttle ? 0 : this.liveGear;
      this.manualGear = Math.min(6, base + 1);
    } else {
      this.manualGear = Math.min(6, this.manualGear + 1);
    }
    this.liveGear = this.manualGear;
    if (this.manualGear !== prev) this.audio.triggerSoftGearShift(true);
    this.emitHud();
  }

  public shiftGearDown(): void {
    const prev = this.manualGear;
    if (this.transmissionMode === 'auto') {
      this.transmissionMode = 'manual';
      const base = this.playerSpeedKmh < 1 && !this.input.throttle ? 0 : this.liveGear;
      this.manualGear = Math.max(-1, base - 1);
    } else {
      this.manualGear = Math.max(-1, this.manualGear - 1);
    }
    this.liveGear = this.manualGear;
    if (this.manualGear !== prev) this.audio.triggerSoftGearShift(false);
    this.emitHud();
  }

  public toggleTransmissionMode(): TransmissionMode {
    if (this.transmissionMode === 'auto') {
      this.transmissionMode = 'manual';
      this.manualGear = this.playerSpeedKmh < 1 && !this.input.throttle ? 0 : Math.max(1, Math.min(6, this.liveGear));
      this.liveGear = this.manualGear;
    } else {
      this.transmissionMode = 'auto';
      this.reverseSpeedKmh = 0;
      this.liveGear = Math.max(1, Math.min(6, this.manualGear > 0 ? this.manualGear : 1));
    }
    this.emitHud();
    return this.transmissionMode;
  }

  private getGearLabel(gear: number): string {
    if (gear <= -1) return 'R';
    if (gear === 0) return 'N';
    return String(Math.min(6, gear));
  }

  public async loadCustomTreePack(file: File): Promise<CustomTreePackInfo> {
    const glbScene = await loadGlbFromFile(file);
    if (this.disposed || !this.track) {
      throw new Error('Track is not ready yet. Please try again in a moment.');
    }
    const info = this.track.foliage.applyCustomGlbScene(glbScene, file.name);
    this.customTreePack = { scene: glbScene, fileName: file.name };
    return info;
  }

  public resetDefaultTrees(): void {
    this.customTreePack = null;
    this.track?.foliage.resetToDefault();
  }

  public getCustomTreePackInfo(): CustomTreePackInfo | null {
    return this.track?.foliage.getCustomPackInfo() ?? null;
  }

  public async loadCustomBuildingPack(file: File): Promise<CustomBuildingPackInfo> {
    const glbScene = await loadGlbFromFile(file);
    if (this.disposed || !this.track) {
      throw new Error('Track is not ready yet. Please try again in a moment.');
    }
    const info = this.track.buildings.applyCustomGlbScene(glbScene, file.name);
    this.customBuildingPack = { scene: glbScene, fileName: file.name };
    return info;
  }

  public resetDefaultBuildings(): void {
    this.customBuildingPack = null;
    this.track?.buildings.resetToDefault();
  }

  public getCustomBuildingPackInfo(): CustomBuildingPackInfo | null {
    return this.track?.buildings.getCustomPackInfo() ?? null;
  }

  private triggerCallout(text: string): void {
    this.calloutText = text;
    this.calloutTimer = 1.2;
    this.calloutKey++;
  }

  private spawnParticle(
    pos: THREE.Vector3,
    vel: THREE.Vector3,
    size: number,
    maxLife: number,
    kind: Particle['kind']
  ): void {
    for (let i = 0; i < this.particleCount; i++) {
      const p = this.particles[i];
      if (!p.active) {
        p.active = true;
        p.pos.copy(pos);
        p.vel.copy(vel);
        p.size = size;
        p.life = 0;
        p.maxLife = maxLife;
        p.kind = kind;
        return;
      }
    }
  }

  private spawnSkidMark(pos: THREE.Vector3, yaw: number): void {
    const s = this.skidMarks[this.skidCursor];
    this.skidCursor = (this.skidCursor + 1) % this.skidCount;
    s.active = true;
    s.pos.copy(pos);
    s.yaw = yaw;
    s.life = 0;
    s.maxLife = 6.5;
  }

  private applyManualCarTransform(
    rig: SupercarRig,
    steer: number,
    wheelSpin: number,
    braking: boolean,
    nitroActive = false
  ): void {
    rig.root.position.copy(this.playerPos);
    rig.root.rotation.set(0, this.playerYaw + this.playerDriftAngle, 0);
    rig.chassis.rotation.x = this.playerPitch;
    rig.chassis.rotation.z = this.playerRoll;

    for (const p of rig.frontSteerPivots) {
      p.rotation.y = -steer * 0.42;
    }
    for (const w of rig.wheels) {
      w.rotation.x -= wheelSpin;
    }

    const isNight = this.getTrackSpec().isNight;
    rig.tailLightMat.emissiveIntensity = braking ? 6.4 : isNight ? 2.6 : 1.3;

    for (const flame of rig.nitroFlames) {
      flame.visible = nitroActive;
      if (nitroActive) {
        const flicker = 0.8 + Math.random() * 0.65;
        flame.scale.set(1, 1, flicker * 1.45);
      }
    }
  }

  private applyCarTransform(
    rig: SupercarRig,
    s: number,
    lateral: number,
    steer: number,
    driftAngle: number,
    rollAngle: number,
    wheelSpin: number,
    braking: boolean,
    nitroActive = false
  ): void {
    if (!this.track) return;
    const f = this.track.getFrameAtS(s, _tmpFrame);
    rig.root.position.copy(f.point).addScaledVector(f.right, lateral);
    rig.root.position.y += 0.02;

    const yaw = Math.atan2(-f.tangent.x, -f.tangent.z);
    const pitch = Math.asin(THREE.MathUtils.clamp(f.tangent.y, -0.5, 0.5));
    rig.root.rotation.set(0, yaw + driftAngle, 0);
    rig.chassis.rotation.x = pitch;
    rig.chassis.rotation.z = rollAngle;

    for (const p of rig.frontSteerPivots) {
      p.rotation.y = -steer * 0.42;
    }
    for (const w of rig.wheels) {
      w.rotation.x -= wheelSpin;
    }

    const isNight = this.getTrackSpec().isNight;
    rig.tailLightMat.emissiveIntensity = braking ? 5.2 : isNight ? 2.6 : 1.3;

    for (const flame of rig.nitroFlames) {
      flame.visible = nitroActive;
      if (nitroActive) {
        const flicker = 0.8 + Math.random() * 0.65;
        flame.scale.set(1, 1, flicker * 1.45);
      }
    }
  }

  private snapCameraImmediate(): void {
    if (!this.track || !this.playerRig) return;
    const f = this.track.getFrameAtS(this.playerS, _tmpFrame);
    if (this.phase === 'menu') {
      _camCurrentPos.copy(this.playerRig.root.position).add(new THREE.Vector3(4.3, 1.95, 3.8));
      _camCurrentLook.copy(this.playerRig.root.position).add(new THREE.Vector3(0, 0.78, 0));
    } else {
      _camCurrentPos
        .copy(f.point)
        .addScaledVector(f.right, this.playerLateral)
        .addScaledVector(f.tangent, -7.5);
      _camCurrentPos.y += 2.8;
      _camCurrentLook
        .copy(f.point)
        .addScaledVector(f.right, this.playerLateral)
        .addScaledVector(f.tangent, 16);
      _camCurrentLook.y += 1.15;
    }
    this.camera.position.copy(_camCurrentPos);
    this.camera.lookAt(_camCurrentLook);
  }

  private updateShadowTarget(): void {
    if (!this.playerRig || !this.track) return;
    const tSpec = this.getTrackSpec();
    const p = this.playerRig.root.position;
    this.keyLight.target.position.set(p.x, p.y, p.z);
    this.keyLight.position.set(
      p.x + tSpec.sunPosition[0] * 0.42,
      p.y + Math.max(tSpec.sunPosition[1] * 0.6, 38),
      p.z + tSpec.sunPosition[2] * 0.42
    );
  }

  private getGearAndRpm(): { gear: number; rpmRatio: number } {
    const car = this.getCarSpec();
    const ratio = THREE.MathUtils.clamp(this.playerSpeedKmh / Math.max(car.topSpeedKmh, 1), 0, 2.05);
    const thresholds = [0, 0.167, 0.333, 0.5, 0.667, 0.833, 2.08];
    let gear = 1;
    for (let i = 0; i < 6; i++) {
      if (ratio >= thresholds[i]) gear = i + 1;
    }
    const low = thresholds[gear - 1];
    const high = thresholds[gear];
    const rpmRatio = THREE.MathUtils.clamp((ratio - low) / Math.max(high - low, 0.08), 0.16, 1.0);
    return { gear, rpmRatio };
  }

  private computeStanding(): number {
    if (this.multiplayerActive) {
      let rank = 1;
      for (const rp of this.remotePlayers.values()) {
        if (rp.totalProgress > this.totalProgress) rank++;
      }
      return rank;
    }
    if (this.mode !== 'circuit') return 1;
    let rank = 1;
    for (const r of this.rivals) {
      if (r.totalProgress > this.totalProgress) rank++;
    }
    return rank;
  }

  private finishRace(timedOut = false): void {
    this.phase = 'finished';
    this.audio.pauseLoops();
    this.audio.setAmbientContext('paused');
    this.audio.playFinish();
    if (this.multiplayerActive) {
      this.emitLocalTelemetry();
      this.callbacks.onMultiplayerFinish?.(this.raceTimeMs);
      this.emitHud();
      return;
    }
    const pos = this.computeStanding();
    const baseCredits =
      this.mode === 'circuit'
        ? Math.max(150, (7 - pos) * 180)
        : Math.max(100, Math.round(this.score * 0.14));

    let careerFields: Partial<FinishSummary> = { careerLevelId: null };
    if (this.activeCareerLevel) {
      const evalRes = evaluateCareerObjective(this.activeCareerLevel, {
        position: pos,
        completedLaps: !timedOut,
        timedOut,
        raceTimeMs: this.raceTimeMs,
        nitroUses: this.careerNitroUses,
        peakSpeedKmh: this.careerPeakSpeedKmh,
        collisions: this.careerCollisions,
        hyperSpeedSec: this.careerHyperSpeedSec,
      });
      careerFields = {
        careerLevelId: this.activeCareerLevel.id,
        careerTitle: this.activeCareerLevel.title,
        careerGoalLabel: this.activeCareerLevel.goalSummary,
        careerPassed: evalRes.passed,
        careerFailReason: evalRes.reason,
        careerRewardCoins: this.activeCareerLevel.rewardCoins,
        careerNextLevelId:
          evalRes.passed && this.activeCareerLevel.id < 10 ? this.activeCareerLevel.id + 1 : null,
        careerAwardedTrophy: evalRes.passed && Boolean(this.activeCareerLevel.awardsTrophy),
        careerCollisions: this.careerCollisions,
        careerNitroUses: this.careerNitroUses,
        careerPeakSpeedKmh: Math.round(this.careerPeakSpeedKmh),
        careerHyperSpeedSec: Number(this.careerHyperSpeedSec.toFixed(1)),
      };
    }

    const summary: FinishSummary = {
      mode: this.mode,
      position: pos,
      totalRacers: this.mode === 'circuit' ? this.rivals.length + 1 : 1,
      raceTimeMs: this.raceTimeMs,
      bestLapMs: this.bestLapMs,
      score: Math.round(this.score),
      distanceKm: Number(this.distanceKm.toFixed(2)),
      nearMisses: this.nearMisses,
      creditsEarned: this.activeCareerLevel
        ? careerFields.careerPassed
          ? this.activeCareerLevel.rewardCoins
          : Math.round(baseCredits * 0.35)
        : baseCredits,
      wrenchesEarned: this.mode === 'circuit' ? Math.max(5, (7 - pos) * 8) : Math.max(4, Math.floor(this.score / 500)),
      xpEarned: this.mode === 'circuit' ? Math.max(25, (7 - pos) * 20) : Math.max(20, Math.floor(this.score / 250)),
      leveledUp: false,
      newLevel: 1,
      newBest: false,
      unlockedCarName: null,
      ...careerFields,
    };
    this.finishSummary = summary;
    this.callbacks.onFinish(summary);
    this.emitHud();
  }

  private stepSimulation(dt: number): void {
    if (!this.track || !this.playerRig) return;
    const len = this.track.length;
    const halfW = this.track.halfWidth;
    const carSpec = this.getCarSpec();

    if (this.calloutTimer > 0) {
      this.calloutTimer -= dt;
      if (this.calloutTimer <= 0) this.calloutText = null;
    }

    if (this.phase === 'menu') {
      // Stage 0: Rigged SkinnedMesh driver idle breathing clip via AnimationMixer
      if (this.driverRig) {
        this.driverRig.root.position.copy(this.cabinMetrics.standingPos);
        this.driverRig.root.scale.setScalar(this.cabinMetrics.standingScale);
        updateDriverIdle(this.driverRig, dt);
      }
      if (this.doorHingeRig) {
        this.doorHingeRig.pivot.rotation.y = 0;
      }
      if (this.playerRig.leftDoorPivot) {
        this.playerRig.leftDoorPivot.rotation.y = 0;
      }

      if (this.garageOpen) {
        // Garage OrbitControls with smooth camera preset easing & y >= 0.15 floor constraint
        if (this.garagePresetGoal && this.garageTargetGoal) {
          this.camera.position.lerp(this.garagePresetGoal, Math.min(1, dt * 6));
          this.orbitControls.target.lerp(this.garageTargetGoal, Math.min(1, dt * 6));
          if (this.camera.position.distanceTo(this.garagePresetGoal) < 0.05) {
            this.garagePresetGoal = null;
            this.garageTargetGoal = null;
          }
        }
        this.orbitControls.update();
        this.camera.position.y = Math.max(0.15, this.camera.position.y);
        _camCurrentPos.copy(this.camera.position);
        _camCurrentLook.copy(this.orbitControls.target);
        this.camera.fov = THREE.MathUtils.damp(this.camera.fov, 48, 5, dt);
        this.camera.updateProjectionMatrix();
        this.updateShadowTarget();
        return;
      }

      // Interactive showroom orbit: supports touch/mouse horizontal drag with smooth inertia
      if (!this.menuDragging) {
        if (Math.abs(this.menuOrbitVel) > 0.005) {
          this.menuOrbitAngle += this.menuOrbitVel * dt;
          this.menuOrbitVel = THREE.MathUtils.damp(this.menuOrbitVel, 0, 5.2, dt);
        } else if (this.menuAutoResumeDelay > 0) {
          this.menuAutoResumeDelay -= dt;
        } else {
          this.menuOrbitAngle += dt * 0.14;
        }
      }
      const p = this.playerRig.root.position;
      const radius = 6.9;
      _camGoalPos.set(
        p.x + Math.sin(this.menuOrbitAngle) * radius,
        p.y + 1.95 + Math.sin(this.menuOrbitAngle * 0.7) * 0.12,
        p.z + Math.cos(this.menuOrbitAngle) * radius
      );
      _camGoalLook.set(p.x - 0.55, p.y + 0.88, p.z);
      const dampLambda = this.menuDragging ? 14 : 5.5;
      _camCurrentPos.x = THREE.MathUtils.damp(_camCurrentPos.x, _camGoalPos.x, dampLambda, dt);
      _camCurrentPos.y = THREE.MathUtils.damp(_camCurrentPos.y, _camGoalPos.y, dampLambda, dt);
      _camCurrentPos.z = THREE.MathUtils.damp(_camCurrentPos.z, _camGoalPos.z, dampLambda, dt);
      _camCurrentLook.x = THREE.MathUtils.damp(_camCurrentLook.x, _camGoalLook.x, 7, dt);
      _camCurrentLook.y = THREE.MathUtils.damp(_camCurrentLook.y, _camGoalLook.y, 7, dt);
      _camCurrentLook.z = THREE.MathUtils.damp(_camCurrentLook.z, _camGoalLook.z, 7, dt);
      this.camera.position.copy(_camCurrentPos);
      this.camera.lookAt(_camCurrentLook);
      this.camera.fov = THREE.MathUtils.damp(this.camera.fov, 50, 4, dt);
      this.camera.updateProjectionMatrix();
      this.updateShadowTarget();
      return;
    }

    if (this.phase === 'entering') {
      // 2.7s Physical Hinged-Door Cockpit Entry Sequence:
      //   0.0s - 0.7s: Physical leftDoorPivot swings wide open (-60° / -1.05 rad) with latch sound
      //   0.7s - 2.1s: Scaled-0.52x driver steps through the open doorway & sits onto the seat
      //   2.1s - 2.7s: Door swings shut flush to 0° with cushioned close thud & camera glides behind car
      this.enterTimer += dt;
      const progress = THREE.MathUtils.clamp(this.enterTimer / this.enterDuration, 0, 1);

      if (!this.doorCloseSoundPlayed && progress >= 0.92) {
        this.doorCloseSoundPlayed = true;
        this.audio.playDoorLatch(false);
      }

      if (this.driverRig) {
        updateDriverEnterCutscene(
          this.driverRig,
          this.doorHingeRig,
          progress,
          dt,
          this.cabinMetrics,
          this.playerRig.leftDoorPivot
        );
      }

      // Smoothly clear cabin glass and pulse cockpit glow while the real door stands wide open
      const smooth01 = (e0: number, e1: number, x: number) => {
        const u = THREE.MathUtils.clamp((x - e0) / Math.max(e1 - e0, 0.0001), 0, 1);
        return u * u * (3 - 2 * u);
      };
      const glassOpen = smooth01(0.02, 0.22, progress) * (1 - smooth01(0.76, 0.98, progress));
      this.setCarWindowOpenness(glassOpen);
      if (this.entryGlowLight) {
        this.entryGlowLight.intensity = glassOpen * (2.6 + Math.sin(progress * Math.PI * 6) * 0.4);
      }

      // Clear side-three-quarter view showcasing the real hinged door opening wide, sweeping to chase cam
      const cw = this.cabinMetrics.carWidth;
      const ch = this.cabinMetrics.carHeight;
      const cl = this.cabinMetrics.carLength;
      const camCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(-cw * 2.15, ch * 1.62, cl * 0.88),
        new THREE.Vector3(-cw * 1.72, ch * 1.88, cl * 0.56),
        new THREE.Vector3(-cw * 1.05, ch * 2.02, cl * 1.08),
        new THREE.Vector3(0, 2.8, 7.5),
      ]);
      camCurve.getPoint(progress, _tmpVecA);
      this.playerRig.chassis.localToWorld(_tmpVecA);

      const chaseBlend = smooth01(0.72, 1.0, progress);
      if (this.driverRig && chaseBlend < 0.98) {
        _tmpVecB.set(
          THREE.MathUtils.lerp(this.driverRig.root.position.x + 0.14, 0, chaseBlend),
          THREE.MathUtils.lerp(ch * 0.62, 1.15, chaseBlend),
          THREE.MathUtils.lerp(this.driverRig.root.position.z, -18, chaseBlend)
        );
      } else {
        _tmpVecB.set(0, 1.15, -18);
      }
      this.playerRig.chassis.localToWorld(_tmpVecB);

      _camCurrentPos.x = THREE.MathUtils.damp(_camCurrentPos.x, _tmpVecA.x, 7.5, dt);
      _camCurrentPos.y = THREE.MathUtils.damp(_camCurrentPos.y, _tmpVecA.y, 7.5, dt);
      _camCurrentPos.z = THREE.MathUtils.damp(_camCurrentPos.z, _tmpVecA.z, 7.5, dt);
      _camCurrentLook.x = THREE.MathUtils.damp(_camCurrentLook.x, _tmpVecB.x, 8.0, dt);
      _camCurrentLook.y = THREE.MathUtils.damp(_camCurrentLook.y, _tmpVecB.y, 8.0, dt);
      _camCurrentLook.z = THREE.MathUtils.damp(_camCurrentLook.z, _tmpVecB.z, 8.0, dt);

      this.camera.position.copy(_camCurrentPos);
      this.camera.lookAt(_camCurrentLook);
      this.camera.fov = THREE.MathUtils.damp(this.camera.fov, THREE.MathUtils.lerp(48, 60, chaseBlend), 5.0, dt);
      this.camera.updateProjectionMatrix();
      this.updateShadowTarget();

      if (progress >= 1.0) {
        this.enterRaceCountdown();
      }
      return;
    }

    if (this.phase === 'paused' || this.phase === 'finished') {
      return;
    }

    if (this.phase === 'countdown') {
      this.countdownTimer -= dt;
      const sec = Math.ceil(this.countdownTimer);
      if (sec <= 3 && sec >= 1 && sec < this.lastCountdownBeep) {
        this.lastCountdownBeep = sec;
        this.setStartLights(4 - sec);
        this.audio.playCountdown(false);
      }
      if (this.countdownTimer <= 0) {
        this.phase = 'racing';
        this.setStartLights(4);
        // Unmute and smoothly fade in driving audio ONLY once the countdown finishes and driving begins
        this.audio.setAmbientContext(
          this.getTrackSpec().isNight ? 'night' : this.mode === 'highway' ? 'cruise' : 'race'
        );
        this.audio.resumeLoops();
        this.audio.playCountdown(true);
        this.triggerCallout('Go!');
      }
      if (this.driverRig) {
        updateDriverSeated(this.driverRig, this.playerSteer, 0, this.cabinMetrics);
      }
      this.updateCamera(dt, false);
      this.updateShadowTarget();
      const cdState = this.audio.updateEngine({
        active: false,
        speedKmh: 0,
        topSpeedKmh: carSpec.topSpeedKmh,
        throttle: false,
        drifting: false,
        nitroActive: false,
        lateralVel: 0,
      });
      if (this.transmissionMode === 'auto') {
        this.liveGear = this.input.throttle ? cdState.gear : 0;
        this.liveRpmRatio = this.input.throttle ? Math.max(0.35, cdState.rpmRatio) : 0.14;
      } else {
        this.liveGear = this.manualGear;
        this.liveRpmRatio = this.input.throttle ? 0.62 : 0.14;
      }
      this.stepRemotePlayers(dt);
      this.mpTelemetryAccum += dt;
      if (this.multiplayerActive && this.mpTelemetryAccum >= 0.055) {
        this.mpTelemetryAccum = 0;
        this.emitLocalTelemetry();
      }
      return;
    }

    // ACTIVE RACING PHYSICS
    this.raceTimeMs += dt * 1000;
    if (this.hitCooldown > 0) this.hitCooldown -= dt;
    if (this.boostPadTimer > 0) this.boostPadTimer -= dt;
    if (this.comboTimer > 0) {
      this.comboTimer -= dt;
      if (this.comboTimer <= 0) this.combo = 1;
    }

    const steerInput =
      this.input.steerAnalog !== 0
        ? this.input.steerAnalog
        : (this.input.right ? 1 : 0) - (this.input.left ? 1 : 0);

    // Smooth steering response
    this.playerSteer = THREE.MathUtils.damp(this.playerSteer, steerInput, 9.5, dt);

    // Performance upgrade multipliers (1..5 stars saved in localStorage)
    const speedMult = 1 + (this.upgrades.speed - 1) * 0.045;
    const accelMult = 1 + (this.upgrades.accel - 1) * 0.07;
    const handleMult = 1 + (this.upgrades.handling - 1) * 0.065;
    const nitroStar = this.upgrades.nitro - 1;

    // Limited auto-refilling Nitro fuel tank (0..100):
    // - Drains in ~3.5s from full to empty (100 / 3.5 ≈ 28.57/s)
    // - Automatically stops at 0 until recharged
    // - Auto-refills slowly in ~9s from 0 to 100 (100 / 9 ≈ 11.11/s) when not boosting
    const wantsManualNitro = this.input.nitro;
    if (this.nitroFuel <= 0) {
      this.nitroFuel = 0;
      this.nitroDepletedLock = true;
    } else if (this.nitroDepletedLock && (!wantsManualNitro || this.nitroFuel >= 15)) {
      this.nitroDepletedLock = false;
    }

    const isReversingState = this.reverseSpeedKmh > 0.1 && this.playerSpeedKmh < 1;
    const canManualNitro =
      wantsManualNitro &&
      !this.nitroDepletedLock &&
      this.nitroFuel > 0 &&
      !isReversingState &&
      !this.input.brake;
    if (canManualNitro && !this.careerPrevManualNitro) {
      this.careerNitroUses += 1;
    }
    this.careerPrevManualNitro = canManualNitro;
    this.playerNitroActive = canManualNitro || (this.boostPadTimer > 0 && !isReversingState);

    if (canManualNitro) {
      this.nitroFuel = Math.max(0, this.nitroFuel - (100 / 3.5) * dt);
      if (this.nitroFuel <= 0) {
        this.nitroDepletedLock = true;
      }
    } else {
      this.nitroFuel = Math.min(100, this.nitroFuel + (100 / 9.0) * dt);
    }
    this.playerNitro = this.nitroFuel / 100;

    // Controllable speed curve:
    // - Normal driving: cruising floor 50, smooth acceleration up to max 150 without nitro
    // - Nitro Boost active: smoothly surges up to max 300
    // - Smoothly decelerates back down toward 150 when Nitro ends or is released
    const BASE_CRUISE_SPEED = 50;
    const normalTopSpeed = Math.min(150, carSpec.topSpeedKmh + (this.upgrades.speed - 1) * 0.6);
    const nitroTopSpeed = Math.min(300, 285 + (this.nitroLevel - 1) * 5 + nitroStar * 1.25);
    const baseTopSpeed = this.playerNitroActive ? nitroTopSpeed : normalTopSpeed;

    // Even manual gear ceilings across 0–150 (6th gear extends up to nitroTopSpeed during boost)
    const manualGearMaxFractions = [0, 0.28, 0.44, 0.58, 0.72, 0.86, 1.0];
    const effectiveMaxSpeed =
      this.transmissionMode === 'manual' && this.manualGear >= 1
        ? this.manualGear === 6
          ? baseTopSpeed
          : normalTopSpeed * manualGearMaxFractions[this.manualGear]
        : baseTopSpeed;
    const topSpeed = this.playerNitroActive ? nitroTopSpeed : Math.max(this.playerSpeedKmh, normalTopSpeed);
    const wantsGas =
      this.input.throttle ||
      this.boostPadTimer > 0 ||
      (this.mode === 'highway' && !this.input.brake && this.transmissionMode === 'auto');

    if (this.transmissionMode === 'manual' && this.manualGear === -1) {
      // Manual reverse gear: brake cleanly down to 0, then accelerate backward up to -40
      if (this.playerSpeedKmh > 2) {
        this.playerSpeedKmh = Math.max(0, this.playerSpeedKmh - (155 + this.playerSpeedKmh * 0.6) * dt);
        this.reverseSpeedKmh = 0;
      } else {
        this.playerSpeedKmh = 0;
        if (this.input.throttle || this.input.brake) {
          this.reverseSpeedKmh = Math.min(40, this.reverseSpeedKmh + 46 * dt);
        } else {
          this.reverseSpeedKmh = Math.max(0, this.reverseSpeedKmh - 48 * dt);
        }
      }
    } else if (this.input.brake) {
      // Dedicated Brake / Reverse behavior:
      // 1) Moving forward -> strong braking deceleration down to 0 (no instant snap to reverse)
      // 2) At standstill (0) -> smoothly accelerate backward up to max -40
      if (this.playerSpeedKmh > 2) {
        this.playerSpeedKmh = Math.max(0, this.playerSpeedKmh - (155 + this.playerSpeedKmh * 0.6) * dt);
        this.reverseSpeedKmh = 0;
      } else {
        this.playerSpeedKmh = 0;
        this.reverseSpeedKmh = Math.min(40, this.reverseSpeedKmh + 46 * dt);
      }
    } else if (this.reverseSpeedKmh > 0.1) {
      // Releasing Brake/Reverse while moving backward smoothly glides back to 0 before resuming forward drive
      this.playerSpeedKmh = 0;
      this.reverseSpeedKmh = Math.max(0, this.reverseSpeedKmh - 52 * dt);
    } else {
      this.reverseSpeedKmh = 0;
      if (this.transmissionMode === 'manual' && this.manualGear === 0) {
        // Neutral: free coasting
        this.playerSpeedKmh = Math.max(0, this.playerSpeedKmh - (14 + this.playerSpeedKmh * 0.14) * dt);
      } else if (this.playerNitroActive) {
        if (this.playerSpeedKmh < effectiveMaxSpeed) {
          const boostGap = Math.max(0, effectiveMaxSpeed - this.playerSpeedKmh);
          const boostPull = Math.min(72, boostGap * 0.45);
          this.playerSpeedKmh = Math.min(
            effectiveMaxSpeed,
            this.playerSpeedKmh + (42 * carSpec.acceleration * accelMult + boostPull) * dt
          );
        } else {
          this.playerSpeedKmh -= (18 + (this.playerSpeedKmh - effectiveMaxSpeed) * 1.25) * dt;
        }
      } else if (wantsGas) {
        // Bring normal forward driving swiftly up to the 50 cruising minimum, then build smoothly to 150
        if (this.playerSpeedKmh < Math.min(BASE_CRUISE_SPEED, effectiveMaxSpeed)) {
          this.playerSpeedKmh = Math.min(
            Math.min(BASE_CRUISE_SPEED, effectiveMaxSpeed),
            this.playerSpeedKmh + 85 * dt
          );
        } else if (this.playerSpeedKmh < effectiveMaxSpeed) {
          const normSpan = Math.max(1, effectiveMaxSpeed - BASE_CRUISE_SPEED);
          const progress = THREE.MathUtils.clamp((this.playerSpeedKmh - BASE_CRUISE_SPEED) / normSpan, 0, 1);
          const accelCurve = 1 - Math.pow(progress, 1.35) * 0.72;
          this.playerSpeedKmh = Math.min(
            effectiveMaxSpeed,
            this.playerSpeedKmh + Math.max(9, 32 * carSpec.acceleration * accelMult * accelCurve) * dt
          );
        } else {
          // Smooth deceleration back down toward 150 when Nitro ends or is released
          this.playerSpeedKmh -= (20 + (this.playerSpeedKmh - effectiveMaxSpeed) * 1.15) * dt;
        }
      } else if (this.playerSpeedKmh > normalTopSpeed) {
        // Smooth deceleration from Nitro boost speeds back toward normal 150 cap
        this.playerSpeedKmh -= (22 + (this.playerSpeedKmh - normalTopSpeed) * 1.15) * dt;
      } else if (this.playerSpeedKmh > BASE_CRUISE_SPEED) {
        // Gentle coasting down toward the 50 base cruising speed
        this.playerSpeedKmh = Math.max(
          BASE_CRUISE_SPEED,
          this.playerSpeedKmh - (14 + (this.playerSpeedKmh - BASE_CRUISE_SPEED) * 0.22) * dt
        );
      } else {
        // Maintain steady minimum cruising floor when driving normally
        this.playerSpeedKmh = Math.min(BASE_CRUISE_SPEED, this.playerSpeedKmh + 40 * dt);
      }
    }

    // Slight scrub off the racing line on curbs
    if (Math.abs(this.playerLateral) > halfW - 0.5) {
      this.playerSpeedKmh *= Math.max(0.88, 1 - dt * 0.2);
    }

    this.playerSpeedKmh = THREE.MathUtils.clamp(this.playerSpeedKmh, 0, Math.min(300, topSpeed));

    // Track Career mission speed metrics
    if (this.playerSpeedKmh > this.careerPeakSpeedKmh) {
      this.careerPeakSpeedKmh = this.playerSpeedKmh;
    }
    if (this.playerSpeedKmh >= 220) {
      this.careerHyperSpeedSec += dt;
    }

    // Drift mechanics (brake + steering kicks out rear lightly while preserving control)
    const wantsDrift = this.input.brake && Math.abs(this.playerSteer) > 0.28 && this.playerSpeedKmh > 65;
    this.playerDrifting = wantsDrift;
    const targetDrift = wantsDrift ? -this.playerSteer * 0.22 : 0;
    this.playerDriftAngle = THREE.MathUtils.damp(this.playerDriftAngle, targetDrift, 9.5, dt);
    if (wantsDrift) {
      if (this.mode === 'highway') {
        this.score += dt * 110 * this.combo;
      }
    }

    // 100% MANUAL STEERING & WORLD-SPACE HEADING PHYSICS (ZERO track-following or spline snapping)
    const netSpeedKmh = this.reverseSpeedKmh > 0.1 && this.playerSpeedKmh < 1 ? -this.reverseSpeedKmh : this.playerSpeedKmh;
    const absSpeed = Math.abs(netSpeedKmh);
    const steeringActive = Math.abs(this.playerSteer) > 0.04;
    const directionSign = netSpeedKmh >= -0.1 ? 1 : -1;
    const driftBonus = wantsDrift ? 1.38 : 1.0;

    // Car heading rotates smoothly ONLY while holding Left/Right steering input;
    // releasing steering keeps the car driving straight along its current heading.
    const speedSteerScale =
      absSpeed < 1.5
        ? steeringActive && (this.input.throttle || this.input.brake || this.reverseSpeedKmh > 0.1)
          ? 0.45
          : 0
        : THREE.MathUtils.clamp(absSpeed / 36, 0.4, 1.0) *
          THREE.MathUtils.lerp(1.0, 0.72, THREE.MathUtils.clamp((absSpeed - 120) / 180, 0, 1));
    const maxTurnRate = 1.65 * carSpec.handling * handleMult * driftBonus;
    const targetYawVel = -this.playerSteer * maxTurnRate * speedSteerScale * directionSign;
    this.playerYawVel = THREE.MathUtils.damp(this.playerYawVel, targetYawVel, wantsDrift ? 7.5 : 13.0, dt);
    this.playerYaw += this.playerYawVel * dt;

    // Forward vector strictly from player's own heading angle (car forward is local -Z)
    const fwdX = -Math.sin(this.playerYaw);
    const fwdZ = -Math.cos(this.playerYaw);
    const rightX = Math.cos(this.playerYaw);
    const rightZ = -Math.sin(this.playerYaw);

    // Move strictly straight along the car's own current heading (1.8x world velocity scale)
    const worldSpeed = (netSpeedKmh / 6.1) * 1.8;
    const dsForward = worldSpeed * dt;
    this.playerPos.x += fwdX * dsForward;
    this.playerPos.z += fwdZ * dsForward;

    // Track projection is READ-ONLY for road elevation, boundary collision, lap progress & minimap
    const closestS = this.track.findClosestS(this.playerPos, this.playerS);
    const nearestFrame = this.track.getFrameAtS(closestS, _tmpFrame);
    const relX = this.playerPos.x - nearestFrame.point.x;
    const relZ = this.playerPos.z - nearestFrame.point.z;
    let lateral = relX * nearestFrame.right.x + relZ * nearestFrame.right.z;

    // Keep car resting on the road elevation and pitch smoothly along its OWN heading slope
    this.playerPos.y = nearestFrame.point.y + 0.02;
    const slopeAlongHeading = (fwdX * nearestFrame.tangent.x + fwdZ * nearestFrame.tangent.z) * nearestFrame.tangent.y;
    const targetPitch = Math.asin(THREE.MathUtils.clamp(slopeAlongHeading, -0.4, 0.4));
    this.playerPitch = THREE.MathUtils.damp(this.playerPitch, targetPitch, 10, dt);

    // Track body roll purely from manual steering force (never auto-aligns yaw)
    const desiredLatForce = this.playerSteer * (absSpeed / 80) * 6.5;
    this.playerLateralVel = THREE.MathUtils.damp(this.playerLateralVel, desiredLatForce, 10, dt);
    this.playerRoll = THREE.MathUtils.damp(
      this.playerRoll,
      THREE.MathUtils.clamp(this.playerYawVel * (absSpeed / 150) * 0.085, -0.14, 0.14),
      10,
      dt
    );

    // Outer barrier / wall collision: clamps position flush against wall WITHOUT auto-turning heading!
    let frameScrapeIntensity = 0;
    const wallLimit = halfW - 1.1;
    if (Math.abs(lateral) > wallLimit) {
      const sideSign = Math.sign(lateral);
      const penetration = Math.abs(lateral) - wallLimit;
      const wallNormalX = -sideSign * nearestFrame.right.x;
      const wallNormalZ = -sideSign * nearestFrame.right.z;

      this.playerPos.x += wallNormalX * penetration;
      this.playerPos.z += wallNormalZ * penetration;
      lateral = sideSign * wallLimit;

      // Velocity dot wall normal (< 0 when heading directly into the barrier)
      const moveDirSign = dsForward >= 0 ? 1 : -1;
      const vn = fwdX * moveDirSign * wallNormalX + fwdZ * moveDirSign * wallNormalZ;
      if (vn < 0) {
        const impactSeverity = Math.abs(vn);
        // Slow down via wall friction/impact without forcibly rotating the car along the road
        const slowFactor =
          impactSeverity > 0.35
            ? Math.max(0.25, 1 - impactSeverity * 2.4 * dt - (this.hitCooldown <= 0 ? impactSeverity * 0.28 : 0))
            : Math.max(0.75, 1 - (0.45 + impactSeverity * 1.6) * dt);
        this.playerSpeedKmh *= slowFactor;
        if (this.reverseSpeedKmh > 0.1) {
          this.reverseSpeedKmh *= slowFactor;
        }
        this.shakeIntensity = Math.max(this.shakeIntensity, 0.12 + impactSeverity * 0.2);

        if (absSpeed > 18) {
          frameScrapeIntensity = THREE.MathUtils.clamp((absSpeed / 150) * (0.4 + impactSeverity * 0.8), 0.15, 1);
        }

        if (this.hitCooldown <= 0 && absSpeed > 25) {
          this.careerCollisions += 1;
          this.audio.playImpact(
            impactSeverity > 0.45,
            THREE.MathUtils.clamp(impactSeverity * (absSpeed / 150), 0.25, 1)
          );
          this.hitCooldown = 0.35;
        }

        // Metallic orange wall scrape sparks directly at contact point
        if (absSpeed > 18) {
          _tmpVecA.copy(this.playerPos).addScaledVector(nearestFrame.right, sideSign * 0.9);
          _tmpVecA.y += 0.45;
          const sparkCount = impactSeverity > 0.35 ? 6 : 3;
          for (let k = 0; k < sparkCount; k++) {
            _tmpVecB.set(
              wallNormalX * (2 + Math.random() * 5) + (Math.random() - 0.5) * 4,
              2 + Math.random() * 4.5,
              wallNormalZ * (2 + Math.random() * 5) + (Math.random() - 0.5) * 4
            );
            this.spawnParticle(_tmpVecA, _tmpVecB, 0.22, 0.3, 'spark');
          }
        }
      }
    }

    // Update read-only track progress metrics (lap counter, standing, wrong-way check, minimap)
    let dsTrack = closestS - this.playerS;
    if (dsTrack > len / 2) dsTrack -= len;
    if (dsTrack < -len / 2) dsTrack += len;
    this.playerPrevS = this.playerS;
    this.playerS = closestS;
    this.playerLateral = lateral;
    this.totalProgress += dsTrack;
    this.distanceKm += (Math.abs(this.playerSpeedKmh) / 3600) * dt;

    const facingDot = fwdX * nearestFrame.tangent.x + fwdZ * nearestFrame.tangent.z;
    this.playerWrongWay = this.phase === 'racing' && facingDot < -0.35 && this.playerSpeedKmh > 15;

    // Check boost pads
    for (const pad of this.track.boostPads) {
      let sDist = Math.abs(this.playerS - pad.s);
      if (sDist > len / 2) sDist = len - sDist;
      if (sDist < pad.length * 0.55 && Math.abs(this.playerLateral - pad.lateral) < pad.width * 0.65) {
        if (this.boostPadTimer < 0.8) {
          this.boostPadTimer = 1.45;
          this.nitroFuel = Math.min(100, this.nitroFuel + 20);
          this.playerNitro = this.nitroFuel / 100;
          this.audio.playBoostPad();
          this.triggerCallout('Boost!');
          if (this.mode === 'highway') this.score += 150 * this.combo;
        }
      }
    }

    // Cross Start / Finish Line detection
    if (this.playerPrevS > len * 0.85 && this.playerS < len * 0.15 && this.totalProgress > len * 0.25) {
      if (this.mode === 'circuit') {
        const lapMs = this.raceTimeMs - this.lapStartMs;
        this.lapStartMs = this.raceTimeMs;
        if (this.bestLapMs === null || lapMs < this.bestLapMs) this.bestLapMs = lapMs;
        const targetLaps = this.multiplayerActive && this.multiplayerLapsOverride !== null
          ? this.multiplayerLapsOverride
          : this.activeCareerLevel
            ? this.activeCareerLevel.laps
            : this.getTrackSpec().laps;
        if (this.lap >= targetLaps) {
          this.finishRace(false);
          return;
        }
        this.lap++;
        this.audio.playLapChime(this.lap === targetLaps);
        this.triggerCallout(this.lap === targetLaps ? 'Final Lap' : `Lap ${this.lap}`);
      } else {
        this.timeLeftSec += 22;
        this.lap++;
        this.triggerCallout('Checkpoint +22s');
        this.audio.playCheckpointChime();
      }
    }

    // Career Time Attack countdown check
    if (this.activeCareerLevel?.timeLimitSec && !this.careerTimedOut) {
      const remaining = this.activeCareerLevel.timeLimitSec - this.raceTimeMs / 1000;
      this.timeLeftSec = Math.max(0, remaining);
      if (remaining <= 0) {
        this.careerTimedOut = true;
        this.finishRace(true);
        return;
      }
    }

    // Highway score & timer
    if (this.mode === 'highway') {
      this.score += (this.playerSpeedKmh * 0.16 * this.combo) * dt;
      this.timeLeftSec -= dt;
      if (this.timeLeftSec <= 0) {
        this.timeLeftSec = 0;
        this.finishRace();
        return;
      }
    }

    // Apply strict manual world transform directly to player car
    this.applyManualCarTransform(
      this.playerRig,
      this.playerSteer,
      dsForward * 0.85,
      this.input.brake || this.reverseSpeedKmh > 0.1,
      this.playerNitroActive
    );

    // Emit small, subtle blue/white exhaust particles directly from the car's own tailpipes
    if (this.playerNitroActive) {
      for (const side of [-0.26, 0.26]) {
        _tmpVecA.set(
          this.playerPos.x + rightX * side - fwdX * 2.52,
          this.playerPos.y + 0.34,
          this.playerPos.z + rightZ * side - fwdZ * 2.52
        );
        _tmpVecB.set((Math.random() - 0.5) * 0.45, (Math.random() - 0.5) * 0.3, (Math.random() - 0.5) * 0.45);
        this.spawnParticle(_tmpVecA, _tmpVecB, 0.22 + Math.random() * 0.12, 0.12, Math.random() > 0.45 ? 'nitroBlue' : 'nitroOrange');
      }
    }

    // Emit light grey tire smoke + dark asphalt skid marks along player's own heading
    const sharpSteer = Math.abs(this.playerSteer) > 0.65 && this.playerSpeedKmh > 210;
    const hardBrake = this.input.brake && this.playerSpeedKmh > 125;
    const screechIntensity = this.playerDrifting
      ? 1.0
      : hardBrake
        ? 0.65
        : sharpSteer
          ? THREE.MathUtils.clamp((Math.abs(this.playerSteer) - 0.5) * 1.4, 0, 0.85)
          : 0;
    if (this.playerDrifting || sharpSteer || hardBrake) {
      const carYaw = this.playerYaw + this.playerDriftAngle;
      for (const side of [-0.92, 0.92]) {
        _tmpVecA.set(
          this.playerPos.x + rightX * side - fwdX * 1.5,
          this.playerPos.y + 0.012,
          this.playerPos.z + rightZ * side - fwdZ * 1.5
        );
        this.spawnSkidMark(_tmpVecA, carYaw);

        _tmpVecA.y += 0.22;
        _tmpVecB.set((Math.random() - 0.5) * 1.5, 1.3 + Math.random() * 1.3, (Math.random() - 0.5) * 1.5);
        this.spawnParticle(_tmpVecA, _tmpVecB, 0.62, 0.55, 'smoke');
      }
    }

    const laneChoices = [-4.6, 0, 4.6];
    for (const r of this.rivals) {
      if (r.nearMissCooldown > 0) r.nearMissCooldown -= dt;
      r.laneTimer -= dt;

      if (r.isTraffic) {
        // Gentle traffic recycling so road ahead always feels busy
        const ahead = (r.s - this.playerS + len) % len;
        if (ahead > len * 0.65) {
          r.s = (this.playerS + 190 + Math.random() * 140) % len;
          r.targetLane = laneChoices[Math.floor(Math.random() * laneChoices.length)];
          r.lateral = r.targetLane;
        }
        const rds = (r.speedKmh / 6.1) * 1.8 * dt;
        r.s = (r.s + rds) % len;
        this.applyCarTransform(r.rig, r.s, r.lateral, 0, 0, 0, rds * 0.8, false);
      } else {
        // Smart rubber-banded AI racers scaled by active Career level difficulty
        const lvl = this.activeCareerLevel;
        if (r.laneTimer <= 0) {
          r.laneTimer = (lvl?.aiAggressive ? 1.15 : 1.8) + Math.random() * (lvl?.aiAggressive ? 1.5 : 2.6);
          r.targetLane = THREE.MathUtils.clamp((Math.random() - 0.5) * (halfW * 1.2), -halfW + 2.4, halfW - 2.4);
        }
        const gap = this.totalProgress - r.totalProgress;
        const rubberBand = THREE.MathUtils.clamp(gap * 0.14, -24, 34);
        const aiBase = lvl ? lvl.aiBaseSpeed : 124;
        const aiMin = lvl ? lvl.aiMinSpeed : 92;
        const aiMax = lvl ? lvl.aiMaxSpeed : 148;
        const aiTargetKmh = THREE.MathUtils.clamp(aiBase * r.baseSkill + rubberBand * 0.45, aiMin, aiMax);
        r.speedKmh = THREE.MathUtils.damp(r.speedKmh, aiTargetKmh, 1.8, dt);
        const rds = (r.speedKmh / 6.1) * 1.8 * dt;
        r.prevS = r.s;
        r.s = (r.s + rds) % len;
        r.totalProgress += rds;
        r.lateralVel = THREE.MathUtils.damp(r.lateralVel, (r.targetLane - r.lateral) * (lvl?.aiAggressive ? 2.4 : 1.8), 3.8, dt);
        r.lateral += r.lateralVel * dt;
        this.applyCarTransform(
          r.rig,
          r.s,
          r.lateral,
          THREE.MathUtils.clamp(r.lateralVel * 0.12, -0.4, 0.4),
          0,
          THREE.MathUtils.clamp(-r.lateralVel * 0.01, -0.09, 0.09),
          rds * 0.8,
          false
        );
      }

      // Collision & Near-miss detection in curvilinear (s, lateral) space
      let dsGap = r.s - this.playerS;
      if (dsGap > len / 2) dsGap -= len;
      if (dsGap < -len / 2) dsGap += len;
      const latGap = Math.abs(r.lateral - this.playerLateral);

      if (Math.abs(dsGap) < 4.4 && latGap < 2.1) {
        // Bumped car! Push world position apart without snapping yaw to track tangent
        const dx = this.playerPos.x - r.rig.root.position.x;
        const dz = this.playerPos.z - r.rig.root.position.z;
        const dist = Math.hypot(dx, dz) || 1;
        this.playerPos.x += (dx / dist) * 0.85;
        this.playerPos.z += (dz / dist) * 0.85;
        this.playerSpeedKmh = Math.max(50, this.playerSpeedKmh * (r.isTraffic ? 0.72 : 0.88));
        this.shakeIntensity = 0.36;
        if (this.mode === 'highway') this.combo = 1;
        if (this.hitCooldown <= 0) {
          this.careerCollisions += 1;
          this.audio.playImpact(true, THREE.MathUtils.clamp(this.playerSpeedKmh / 180, 0.35, 1));
          this.hitCooldown = 0.45;
        }
        // Brief orange metallic collision spark burst
        _tmpVecA.copy(this.playerRig.root.position);
        _tmpVecA.y += 0.6;
        for (let k = 0; k < 10; k++) {
          _tmpVecB.set((Math.random() - 0.5) * 11, 2.5 + Math.random() * 6.5, (Math.random() - 0.5) * 11);
          this.spawnParticle(_tmpVecA, _tmpVecB, 0.25, 0.34, 'spark');
        }
      } else if (
        Math.abs(dsGap) < 6.2 &&
        latGap < 4.2 &&
        r.nearMissCooldown <= 0 &&
        this.playerSpeedKmh > 65
      ) {
        r.nearMissCooldown = 2.0;
        this.nearMisses++;
        this.combo = Math.min(8, this.combo + 1);
        this.comboTimer = 4.2;
        this.score += 50;
        this.nitroFuel = Math.min(100, this.nitroFuel + 12);
        this.playerNitro = this.nitroFuel / 100;
        this.audio.playNearMiss();
        this.triggerCallout('+50 NEAR MISS');
      }
    }

    // Update remote multiplayer players smoothly (interpolated positions & gentle contact bumps)
    if (this.multiplayerActive) {
      this.stepRemotePlayers(dt);
      for (const rp of this.remotePlayers.values()) {
        if (rp.nearMissCooldown > 0) rp.nearMissCooldown -= dt;
        let dsGap = rp.s - this.playerS;
        if (dsGap > len / 2) dsGap -= len;
        if (dsGap < -len / 2) dsGap += len;
        const latGap = Math.abs(rp.lateral - this.playerLateral);
        if (rp.hasTelemetry && Math.abs(dsGap) < 4.4 && latGap < 2.1 && this.hitCooldown <= 0) {
          const dx = this.playerPos.x - rp.rig.root.position.x;
          const dz = this.playerPos.z - rp.rig.root.position.z;
          const dist = Math.hypot(dx, dz) || 1;
          this.playerPos.x += (dx / dist) * 0.6;
          this.playerPos.z += (dz / dist) * 0.6;
          this.playerSpeedKmh = Math.max(50, this.playerSpeedKmh * 0.94);
          this.shakeIntensity = 0.24;
          this.audio.playImpact(true, THREE.MathUtils.clamp(this.playerSpeedKmh / 200, 0.25, 0.85));
          this.hitCooldown = 0.45;
          _tmpVecA.copy(this.playerRig.root.position);
          _tmpVecA.y += 0.6;
          for (let k = 0; k < 6; k++) {
            _tmpVecB.set((Math.random() - 0.5) * 9, 2 + Math.random() * 5, (Math.random() - 0.5) * 9);
            this.spawnParticle(_tmpVecA, _tmpVecB, 0.22, 0.28, 'spark');
          }
        }
      }
      this.mpTelemetryAccum += dt;
      if (this.mpTelemetryAccum >= 0.055) {
        this.mpTelemetryAccum = 0;
        this.emitLocalTelemetry();
      }
    }

    // Update particles (smoke, orange sparks, twin blue/orange nitro jets)
    for (let i = 0; i < this.particleCount; i++) {
      const p = this.particles[i];
      if (!p.active) continue;
      p.life += dt;
      if (p.life >= p.maxLife) {
        p.active = false;
        _dummy.position.set(0, -100, 0);
        _dummy.scale.set(0, 0, 0);
        _dummy.updateMatrix();
        this.particleMesh.setMatrixAt(i, _dummy.matrix);
        continue;
      }
      p.pos.addScaledVector(p.vel, dt);
      if (p.kind === 'spark') p.vel.y -= 15 * dt;
      const frac = 1 - p.life / p.maxLife;
      const sc = p.kind === 'smoke' ? p.size * (0.7 + (1 - frac) * 1.4) * frac : p.size * frac;
      _dummy.position.copy(p.pos);
      _dummy.rotation.set(p.life * 6, p.life * 4, 0);
      _dummy.scale.set(sc, sc, sc);
      _dummy.updateMatrix();
      this.particleMesh.setMatrixAt(i, _dummy.matrix);
      if (p.kind === 'spark') {
        this.particleColor.setHex(Math.random() > 0.35 ? 0xf97316 : 0xfbbf24);
      } else if (p.kind === 'nitroBlue') {
        this.particleColor.setHex(0x38bdf8);
      } else if (p.kind === 'nitroOrange') {
        // Clean ice-white exhaust core particle (no yellow/orange box aura)
        this.particleColor.setHex(0xe0f2fe);
      } else {
        this.particleColor.setHex(0xd4d4d8);
      }
      this.particleMesh.setColorAt(i, this.particleColor);
    }
    this.particleMesh.instanceMatrix.needsUpdate = true;
    if (this.particleMesh.instanceColor) this.particleMesh.instanceColor.needsUpdate = true;

    // Update temporary dark asphalt skid marks (smooth shrink/fade over 6.5s)
    for (let i = 0; i < this.skidCount; i++) {
      const s = this.skidMarks[i];
      if (!s.active) continue;
      s.life += dt;
      if (s.life >= s.maxLife) {
        s.active = false;
        _dummy.position.set(0, -100, 0);
        _dummy.scale.set(0, 0, 0);
        _dummy.updateMatrix();
        this.skidMesh.setMatrixAt(i, _dummy.matrix);
        continue;
      }
      const frac = 1 - s.life / s.maxLife;
      _dummy.position.copy(s.pos);
      _dummy.rotation.set(0, s.yaw, 0);
      _dummy.scale.set(Math.min(1, frac * 2.2), 1, 1);
      _dummy.updateMatrix();
      this.skidMesh.setMatrixAt(i, _dummy.matrix);
    }
    this.skidMesh.instanceMatrix.needsUpdate = true;

    // RFC-001 Section 3.3: Real-time cockpit steering coupling (±35°) & lateral G-force torso roll (±4°)
    if (this.playerRig?.steeringWheelMesh && this.playerRig.steeringRestQuat) {
      const wheelAngle = -this.playerSteer * (35 * THREE.MathUtils.DEG2RAD);
      this.playerRig.steeringWheelMesh.quaternion.copy(this.playerRig.steeringRestQuat);
      this.playerRig.steeringWheelMesh.rotateZ(wheelAngle);
    }
    if (this.driverRig) {
      const lateralG = THREE.MathUtils.clamp(this.playerLateralVel / 9.5, -1, 1);
      updateDriverSeated(this.driverRig, this.playerSteer, lateralG, this.cabinMetrics);
    }

    // Camera choreography & shadow follow
    this.updateCamera(dt, true);
    this.updateShadowTarget();

    // Update dynamic RPM / 6-speed gearbox / turbo / nitro / screech audio
    // Anchor audio & manual gear thresholds evenly across 0–350 KM/H (Nitro cleanly revs 6th gear up to 550 KM/H)
    const gearbox = this.audio.updateEngine({
      active: true,
      speedKmh: this.playerSpeedKmh,
      topSpeedKmh: normalTopSpeed,
      throttle: wantsGas,
      drifting: this.playerDrifting,
      nitroActive: this.playerNitroActive,
      lateralVel: this.playerLateralVel,
      steerAngle: this.playerSteer,
      screechIntensity,
      scrapeIntensity: frameScrapeIntensity,
      reverseSpeedKmh: this.reverseSpeedKmh,
      braking: this.input.brake,
    });
    if (this.transmissionMode === 'manual') {
      this.liveGear = this.manualGear;
      if (this.manualGear === 0) {
        const targetRpm = this.input.throttle ? 0.78 : 0.12;
        this.liveRpmRatio = THREE.MathUtils.damp(this.liveRpmRatio, targetRpm, 9, dt);
      } else if (this.manualGear === -1) {
        const revRatio = THREE.MathUtils.clamp(this.reverseSpeedKmh / 40, 0.12, 0.92);
        this.liveRpmRatio = THREE.MathUtils.damp(this.liveRpmRatio, revRatio, 10, dt);
      } else {
        const gearMins = [0, 0, 0.22, 0.38, 0.52, 0.66, 0.8];
        const gearMaxs = [0, 0.28, 0.44, 0.58, 0.72, 0.86, 2.08];
        const lo = gearMins[this.manualGear] * normalTopSpeed;
        const hi = gearMaxs[this.manualGear] * normalTopSpeed;
        const targetRpm = THREE.MathUtils.clamp((this.playerSpeedKmh - lo) / Math.max(hi - lo, 16), 0.12, 1.0);
        this.liveRpmRatio = THREE.MathUtils.damp(this.liveRpmRatio, this.input.throttle ? Math.max(0.24, targetRpm) : targetRpm, 11, dt);
      }
    } else if (this.reverseSpeedKmh > 0.1 && this.playerSpeedKmh < 1) {
      this.liveGear = -1;
      this.liveRpmRatio = THREE.MathUtils.clamp(0.18 + (this.reverseSpeedKmh / 40) * 0.68, 0.18, 0.88);
    } else {
      this.liveGear = this.playerSpeedKmh < 1 && !wantsGas ? 0 : gearbox.gear;
      this.liveRpmRatio = gearbox.rpmRatio;
    }
  }

  /**
   * Computes exact camera position & lookAt target calibrated in `playerRig.chassis` local space
   * (car forward = -Z, rear = +Z, driver left = -X, up = +Y).
   */
  private computeCameraGoals(): void {
    if (!this.playerRig) return;
    this.playerRig.root.updateMatrixWorld(true);

    if (this.cameraMode === 'cockpit') {
      // MODE 2 — DRIVER COCKPIT VIEW: exact eye level inside left seat, clear through windshield
      _tmpVecA.set(-0.34, 1.02, -0.18);
      _tmpVecB.set(-0.34, 0.98, -15.0);
    } else if (this.cameraMode === 'hood') {
      // MODE 1 — HOOD / BONNET CAMERA: cleanly on top of front hood ahead of windshield
      _tmpVecA.set(0, 1.15, -0.95);
      _tmpVecB.set(0, 1.0, -15.0);
    } else {
      // MODE 0 — CHASE CAMERA (DEFAULT): behind and slightly above car, looking ahead
      _tmpVecA.set(0, 2.1, 5.2);
      _tmpVecB.set(0, 1.0, -4.0);
    }

    this.playerRig.chassis.localToWorld(_tmpVecA);
    this.playerRig.chassis.localToWorld(_tmpVecB);
    _camGoalPos.copy(_tmpVecA);
    _camGoalLook.copy(_tmpVecB);
  }

  private updateCamera(dt: number, dynamicFov: boolean): void {
    if (!this.track || !this.playerRig) return;
    this.computeCameraGoals();

    if (this.cameraMode === 'cockpit' || this.cameraMode === 'hood') {
      // Lock mounted cameras directly to chassis with zero lag so high speed never pushes camera into seat/engine
      _camCurrentPos.copy(_camGoalPos);
      _camCurrentLook.copy(_camGoalLook);
    } else {
      const followLambda = 11.5;
      _camCurrentPos.x = THREE.MathUtils.damp(_camCurrentPos.x, _camGoalPos.x, followLambda, dt);
      _camCurrentPos.y = THREE.MathUtils.damp(_camCurrentPos.y, _camGoalPos.y, followLambda, dt);
      _camCurrentPos.z = THREE.MathUtils.damp(_camCurrentPos.z, _camGoalPos.z, followLambda, dt);

      _camCurrentLook.x = THREE.MathUtils.damp(_camCurrentLook.x, _camGoalLook.x, followLambda + 2, dt);
      _camCurrentLook.y = THREE.MathUtils.damp(_camCurrentLook.y, _camGoalLook.y, followLambda + 2, dt);
      _camCurrentLook.z = THREE.MathUtils.damp(_camCurrentLook.z, _camGoalLook.z, followLambda + 2, dt);
    }

    // Proportional impact + high-speed nitro vibration shake
    const boostShake = dynamicFov && this.playerSpeedKmh > 150
      ? THREE.MathUtils.clamp((this.playerSpeedKmh - 150) / 150, 0, 1) * (this.playerNitroActive ? 0.045 : 0.022)
      : 0;
    const activeShake = this.shakeIntensity + boostShake;
    if (this.shakeIntensity > 0.005) {
      this.shakeIntensity = THREE.MathUtils.damp(this.shakeIntensity, 0, 12, dt);
    }
    if (activeShake > 0.005) {
      _tmpVecC.set(
        (Math.random() - 0.5) * activeShake,
        (Math.random() - 0.5) * activeShake * 0.7,
        0
      );
      this.camera.position.copy(_camCurrentPos).add(_tmpVecC);
    } else {
      this.camera.position.copy(_camCurrentPos);
    }

    this.camera.lookAt(_camCurrentLook);
    // Subtle corner roll scaled proportionally to 0–300 speed range
    this.camera.rotation.z += -this.playerSteer * (this.playerSpeedKmh / 280) * 0.032;

    // Dynamic speed FOV warp: smoothly widens 60 -> 74 (normal 0–150) -> 84 (Nitro Boost 150–300)
    const baseFov = this.cameraMode === 'hood' ? 64 : 60;
    const normalFrac = THREE.MathUtils.clamp(this.playerSpeedKmh / 150, 0, 1);
    const boostFrac = THREE.MathUtils.clamp((this.playerSpeedKmh - 150) / 150, 0, 1);
    const targetFov = dynamicFov
      ? Math.min(84, baseFov + normalFrac * 14 + (this.playerNitroActive ? Math.max(3, boostFrac * 10) : boostFrac * 6))
      : baseFov;
    this.camera.fov = THREE.MathUtils.damp(this.camera.fov, targetFov, 6.2, dt);
    this.camera.updateProjectionMatrix();
  }

  private emitHud(): void {
    if (!this.track) return;
    const gear = this.phase === 'racing' || this.phase === 'countdown' ? this.liveGear : this.getGearAndRpm().gear;
    const rpmRatio = this.phase === 'racing' || this.phase === 'countdown' ? this.liveRpmRatio : this.getGearAndRpm().rpmRatio;
    const len = this.track.length;
    const pts = this.track.minimapPoints;

    const dotAtS = (s: number, isPlayer: boolean, color: string): MinimapDot => {
      const idx = Math.floor((((s % len) + len) % len) / len * pts.length) % pts.length;
      return { x: pts[idx].x, y: pts[idx].y, isPlayer, color };
    };

    const minimapDots: MinimapDot[] = [];
    if (this.multiplayerActive) {
      for (const rp of this.remotePlayers.values()) {
        minimapDots.push(dotAtS(rp.s, false, rp.paintHex));
      }
    } else {
      for (const r of this.rivals) {
        if (!r.isTraffic) {
          minimapDots.push(dotAtS(r.s, false, r.color));
        }
      }
    }
    minimapDots.push(dotAtS(this.playerS, true, '#ef4444'));

    const standing = this.computeStanding();
    const careerHud = this.activeCareerLevel
      ? buildCareerHudState(this.activeCareerLevel, {
          position: standing,
          raceTimeMs: this.raceTimeMs,
          nitroUses: this.careerNitroUses,
          peakSpeedKmh: this.careerPeakSpeedKmh,
          collisions: this.careerCollisions,
          hyperSpeedSec: this.careerHyperSpeedSec,
        })
      : null;

    this.callbacks.onHudUpdate({
      phase: this.phase,
      mode: this.mode,
      speedKmh: Math.round(
        this.reverseSpeedKmh > 0.1 && this.playerSpeedKmh < 1
          ? -this.reverseSpeedKmh
          : this.playerSpeedKmh
      ),
      gear,
      gearLabel: this.getGearLabel(gear),
      transmissionMode: this.transmissionMode,
      rpmRatio,
      nitro: this.nitroFuel / 100,
      nitroFuel: this.nitroFuel,
      nitroActive: this.playerNitroActive,
      drifting: this.playerDrifting,
      position: standing,
      totalRacers: this.multiplayerActive
        ? this.remotePlayers.size + 1
        : this.mode === 'circuit'
          ? this.rivals.length + 1
          : 1,
      lap: this.lap,
      totalLaps:
        this.multiplayerActive && this.multiplayerLapsOverride !== null
          ? this.multiplayerLapsOverride
          : this.activeCareerLevel
            ? this.activeCareerLevel.laps
            : this.getTrackSpec().laps,
      raceTimeMs: this.raceTimeMs,
      bestLapMs: this.bestLapMs,
      score: Math.round(this.score),
      combo: this.combo,
      distanceKm: this.distanceKm,
      timeLeftSec: this.timeLeftSec,
      countdownValue: Math.max(0, Math.ceil(this.countdownTimer)),
      wrongWay: this.playerWrongWay,
      calloutText: this.calloutText,
      calloutKey: this.calloutKey,
      minimapPoints: pts,
      minimapDots,
      cameraMode: this.cameraMode,
      muted: this.audio.isMuted(),
      volume: this.audio.getVolume(),
      finishSummary: this.finishSummary,
      careerLevelId: this.activeCareerLevel?.id ?? null,
      careerTitle: careerHud?.title ?? null,
      careerGoalLabel: careerHud?.goalLabel ?? null,
      careerGoalProgress: careerHud?.progress ?? null,
      careerGoalStatus: careerHud?.status ?? 'active',
      careerTimeLeftSec: careerHud?.timeLeftSec ?? null,
    });
  }

  private afterDraw(cb: () => void): void {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    if (typeof gl.fenceSync !== 'function') {
      this.frameId = window.setTimeout(cb, 80);
      return;
    }
    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    const poll = () => {
      if (this.disposed) return;
      const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
      if (state === gl.UNSIGNALED) {
        this.frameId = window.setTimeout(poll, 5);
      } else {
        if (sync) gl.deleteSync(sync);
        this.frameId = window.setTimeout(cb, 80);
      }
    };
    this.frameId = window.setTimeout(poll, 5);
  }

  private startLoop(): void {
    const tick = () => {
      if (this.disposed) return;
      const now = performance.now();
      const dt = Math.min((now - this.lastTime) / 1000, 0.05);
      this.lastTime = now;

      this.animTime += dt;
      this.stepSimulation(dt);
      this.track?.update(this.animTime);
      this.renderer.render(this.scene, this.camera);

      this.hudAccum += dt;
      if ((this.phase === 'racing' || this.phase === 'countdown') && this.hudAccum >= 0.05) {
        this.hudAccum = 0;
        this.emitHud();
      }

      if (this.isSoftwareGl) {
        this.afterDraw(tick);
      } else {
        this.frameId = requestAnimationFrame(tick);
      }
    };
    this.frameId = requestAnimationFrame(tick);
  }

  public dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.frameId);
    window.clearTimeout(this.frameId);
    if (this.orientationTimer !== null) {
      window.clearTimeout(this.orientationTimer);
      this.orientationTimer = null;
    }
    window.removeEventListener('keydown', this.keyDownHandler);
    window.removeEventListener('keyup', this.keyUpHandler);
    window.removeEventListener('resize', this.resizeHandler);
    window.removeEventListener('orientationchange', this.orientationHandler);
    if (this.resizeObserver) {
      this.resizeObserver.disconnect();
      this.resizeObserver = null;
    }
    this.renderer.domElement.removeEventListener('webglcontextlost', this.contextLostHandler);
    this.renderer.domElement.removeEventListener('webglcontextrestored', this.contextRestoredHandler);
    this.audio.pauseLoops();
    this.orbitControls.dispose();
    this.clearRivals();
    this.clearRemotePlayers();
    if (this.driverRig) {
      this.driverRig.dispose();
      this.driverRig = null;
    }
    if (this.doorHingeRig) {
      this.doorHingeRig.dispose();
      this.doorHingeRig = null;
    }
    if (this.track) this.track.dispose();
    if (this.playerRig) this.playerRig.dispose();
    this.particleMesh.geometry.dispose();
    (this.particleMesh.material as THREE.Material).dispose();
    this.skidMesh.geometry.dispose();
    (this.skidMesh.material as THREE.Material).dispose();
    this.shadowTexture.dispose();
    this.pmremGenerator.dispose();
    this.renderer.dispose();
    if (this.renderer.domElement.parentNode === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}
