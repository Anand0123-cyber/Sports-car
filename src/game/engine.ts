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
  DEFAULT_UPGRADES,
  FinishSummary,
  GameMode,
  GamePhase,
  GarageCameraPreset,
  HudSnapshot,
  MinimapDot,
  PAINT_SWATCHES,
  TRACK_SPECS,
  TrackId,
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
  private modelLoadToken = 0;
  private rivalLoadToken = 0;
  private customPaintApplied = false;
  private rivals: RacerState[] = [];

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
  private playerSpeedKmh = 0;
  private playerSteer = 0;
  private playerDriftAngle = 0;
  private playerDrifting = false;
  private playerNitro = 1.0;
  private nitroLevel = 1;
  private playerNitroActive = false;
  private boostPadTimer = 0;
  private shakeIntensity = 0;
  private hitCooldown = 0;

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
  private menuOrbitAngle = 0.65;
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
  private keyDownHandler: (e: KeyboardEvent) => void;
  private keyUpHandler: (e: KeyboardEvent) => void;
  private resizeHandler: () => void;
  private contextLostHandler: (e: Event) => void;
  private contextRestoredHandler: () => void;

  constructor(container: HTMLElement, callbacks: EngineCallbacks, initial: {
    trackId: TrackId;
    carId: CarId;
    paintId: string;
    mode: GameMode;
    muted: boolean;
    volume?: number;
    customization?: CarCustomization;
    upgrades?: CarUpgrades;
  }) {
    this.container = container;
    this.callbacks = callbacks;
    this.trackId = initial.trackId;
    this.carId = initial.carId;
    this.paintId = initial.paintId;
    this.mode = initial.mode;
    if (initial.customization) this.customization = { ...initial.customization };
    if (initial.upgrades) this.upgrades = { ...initial.upgrades };
    if (typeof initial.volume === 'number') this.audio.setVolume(initial.volume);
    this.audio.setMuted(initial.muted);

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
    renderer.toneMappingExposure = 0.85;
    renderer.setPixelRatio(this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    renderer.shadowMap.enabled = !this.isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.setSize(container.clientWidth || window.innerWidth, container.clientHeight || window.innerHeight);
    container.appendChild(renderer.domElement);
    this.renderer = renderer;
    this.maxAniso = renderer.capabilities.getMaxAnisotropy();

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

    // Studio RoomEnvironment reflection map on every device
    const pmremGenerator = new THREE.PMREMGenerator(renderer);
    this.pmremGenerator = pmremGenerator;
    scene.environment = pmremGenerator.fromScene(new RoomEnvironment(), 0.04).texture;

    const camera = new THREE.PerspectiveCamera(
      62,
      (container.clientWidth || window.innerWidth) / Math.max(container.clientHeight || window.innerHeight, 1),
      0.2,
      1100
    );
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
    const keyLight = new THREE.DirectionalLight(0xfff4dc, 1.4);
    keyLight.castShadow = !this.isSoftwareGl;
    keyLight.shadow.mapSize.set(2048, 2048);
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

    // Instanced particle pool for drift smoke + sparks
    const pGeo = new THREE.BoxGeometry(0.45, 0.45, 0.45);
    const pMat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.72,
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
    window.addEventListener('resize', this.resizeHandler);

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
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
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
    this.track = track;
    this.scene.add(track.group);

    this.playerRig = createEmptyCarRig(this.getPaintSwatch(), this.shadowTexture, {
      isNight: tSpec.isNight,
    });
    this.scene.add(this.playerRig.root);
    this.attachPlayerModel();

    this.resetGridPositions();
    this.snapCameraImmediate();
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
            castShadows: !r.isTraffic && !this.isSoftwareGl,
            targetWidth: RACE_CAR_WIDTH,
          });
          r.rig.bodyPaintMat.color.set(r.color);
          r.rig.bodyPaintMat.metalness = 0.9;
          r.rig.bodyPaintMat.roughness = 0.18;
          r.rig.bodyPaintMat.clearcoat = 1.0;
          r.rig.bodyPaintMat.envMapIntensity = 2.2;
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

  private resetGridPositions(): void {
    if (!this.track || !this.playerRig) return;
    this.clearRivals();
    const len = this.track.length;
    const tSpec = this.getTrackSpec();

    if (this.mode === 'circuit') {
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
          speedKmh: 92 + (i % 3) * 18,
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
    this.timeLeftSec = 60;
    this.finishSummary = null;
    this.shakeIntensity = 0;
    this.hitCooldown = 0;

    this.applyCarTransform(this.playerRig, this.playerS, this.playerLateral, 0, 0, 0, 0, false);
    for (const r of this.rivals) {
      this.applyCarTransform(r.rig, r.s, r.lateral, 0, 0, 0, 0, false);
    }
    this.attachFerrariToOpponents();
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

  public startRace(): void {
    this.audio.unlock();
    this.audio.resetGearbox();
    this.audio.resumeLoops();
    this.garageOpen = false;
    this.orbitControls.enabled = false;
    this.garagePresetGoal = null;
    this.garageTargetGoal = null;
    this.phase = 'countdown';
    if (this.playerRig) {
      setRigTargetWidth(this.playerRig, this.getTargetPlayerWidth());
    }
    this.resetGridPositions();
    this.countdownTimer = 3.2;
    this.lastCountdownBeep = 4;
    this.calloutText = null;
    this.snapCameraImmediate();
    this.emitHud();
  }

  public returnToMenu(): void {
    this.phase = 'menu';
    if (this.playerRig) {
      setRigTargetWidth(this.playerRig, this.getTargetPlayerWidth());
    }
    this.resetGridPositions();
    this.audio.pauseLoops();
    this.emitHud();
  }

  public setPaused(paused: boolean): void {
    if (paused && this.phase === 'racing') {
      this.phase = 'paused';
      this.audio.pauseLoops();
      this.emitHud();
    } else if (!paused && this.phase === 'paused') {
      this.phase = 'racing';
      this.audio.resumeLoops();
      this.lastTime = performance.now();
      this.emitHud();
    }
  }

  public cycleCamera(): void {
    const order: CameraMode[] = ['chase', 'far', 'hood'];
    const idx = order.indexOf(this.cameraMode);
    this.cameraMode = order[(idx + 1) % order.length];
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
    const ratio = THREE.MathUtils.clamp(this.playerSpeedKmh / car.topSpeedKmh, 0, 1.15);
    const thresholds = [0, 0.16, 0.34, 0.54, 0.74, 0.92, 1.2];
    let gear = 1;
    for (let i = 0; i < 6; i++) {
      if (ratio >= thresholds[i]) gear = i + 1;
    }
    const low = thresholds[gear - 1];
    const high = thresholds[gear];
    const rpmRatio = THREE.MathUtils.clamp((ratio - low) / Math.max(high - low, 0.05), 0.18, 1.0);
    return { gear, rpmRatio };
  }

  private computeStanding(): number {
    if (this.mode !== 'circuit') return 1;
    let rank = 1;
    for (const r of this.rivals) {
      if (r.totalProgress > this.totalProgress) rank++;
    }
    return rank;
  }

  private finishRace(): void {
    this.phase = 'finished';
    this.audio.pauseLoops();
    this.audio.playFinish();
    const pos = this.computeStanding();
    const credits =
      this.mode === 'circuit'
        ? Math.max(150, (7 - pos) * 180)
        : Math.max(100, Math.round(this.score * 0.14));

    const summary: FinishSummary = {
      mode: this.mode,
      position: pos,
      totalRacers: this.mode === 'circuit' ? this.rivals.length + 1 : 1,
      raceTimeMs: this.raceTimeMs,
      bestLapMs: this.bestLapMs,
      score: Math.round(this.score),
      distanceKm: Number(this.distanceKm.toFixed(2)),
      nearMisses: this.nearMisses,
      creditsEarned: credits,
      wrenchesEarned: this.mode === 'circuit' ? Math.max(5, (7 - pos) * 8) : Math.max(4, Math.floor(this.score / 500)),
      xpEarned: this.mode === 'circuit' ? Math.max(25, (7 - pos) * 20) : Math.max(20, Math.floor(this.score / 250)),
      leveledUp: false,
      newLevel: 1,
      newBest: false,
      unlockedCarName: null,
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
      if (this.garageOpen) {
        // Garage OrbitControls with smooth camera preset easing
        if (this.garagePresetGoal && this.garageTargetGoal) {
          this.camera.position.lerp(this.garagePresetGoal, Math.min(1, dt * 6));
          this.orbitControls.target.lerp(this.garageTargetGoal, Math.min(1, dt * 6));
          if (this.camera.position.distanceTo(this.garagePresetGoal) < 0.05) {
            this.garagePresetGoal = null;
            this.garageTargetGoal = null;
          }
        }
        this.orbitControls.update();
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
          this.menuOrbitAngle += dt * 0.22;
        }
      }
      const p = this.playerRig.root.position;
      const radius = 6.6;
      _camGoalPos.set(
        p.x + Math.sin(this.menuOrbitAngle) * radius,
        p.y + 2.05 + Math.sin(this.menuOrbitAngle * 0.7) * 0.16,
        p.z + Math.cos(this.menuOrbitAngle) * radius
      );
      _camGoalLook.set(p.x, p.y + 0.85, p.z);
      const dampLambda = this.menuDragging ? 14 : 5.5;
      _camCurrentPos.x = THREE.MathUtils.damp(_camCurrentPos.x, _camGoalPos.x, dampLambda, dt);
      _camCurrentPos.y = THREE.MathUtils.damp(_camCurrentPos.y, _camGoalPos.y, dampLambda, dt);
      _camCurrentPos.z = THREE.MathUtils.damp(_camCurrentPos.z, _camGoalPos.z, dampLambda, dt);
      _camCurrentLook.x = THREE.MathUtils.damp(_camCurrentLook.x, _camGoalLook.x, 7, dt);
      _camCurrentLook.y = THREE.MathUtils.damp(_camCurrentLook.y, _camGoalLook.y, 7, dt);
      _camCurrentLook.z = THREE.MathUtils.damp(_camCurrentLook.z, _camGoalLook.z, 7, dt);
      this.camera.position.copy(_camCurrentPos);
      this.camera.lookAt(_camCurrentLook);
      this.camera.fov = THREE.MathUtils.damp(this.camera.fov, 52, 4, dt);
      this.camera.updateProjectionMatrix();
      this.updateShadowTarget();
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
        this.audio.playCountdown(true);
        this.triggerCallout('Go!');
      }
      this.updateCamera(dt, false);
      this.updateShadowTarget();
      const cdState = this.audio.updateEngine({
        active: true,
        speedKmh: this.input.throttle ? 42 : 0,
        topSpeedKmh: carSpec.topSpeedKmh,
        throttle: this.input.throttle,
        drifting: false,
        nitroActive: false,
        lateralVel: 0,
      });
      this.liveGear = cdState.gear;
      this.liveRpmRatio = cdState.rpmRatio;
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

    // Nitro logic (scaled by nitroLevel store boost + 1..5 star Garage upgrade!)
    const canNitro = this.input.nitro && this.playerNitro > 0.04 && this.playerSpeedKmh > 60;
    this.playerNitroActive = canNitro || this.boostPadTimer > 0;
    const burnRate = Math.max(0.1, 0.28 - (this.nitroLevel - 1) * 0.04 - nitroStar * 0.025);
    if (canNitro) {
      this.playerNitro = Math.max(0, this.playerNitro - dt * burnRate);
    } else if (!this.playerDrifting) {
      this.playerNitro = Math.min(1, this.playerNitro + dt * (0.04 + nitroStar * 0.01));
    }

    // Longitudinal speed curve
    const nitroBonus = 1.2 + (this.nitroLevel - 1) * 0.06 + nitroStar * 0.045;
    const topSpeed =
      carSpec.topSpeedKmh *
      speedMult *
      (this.playerNitroActive ? nitroBonus * (carSpec.nitroPower * 0.92 + 0.08) : 1.0);
    const wantsGas = this.input.throttle || this.boostPadTimer > 0 || (this.mode === 'highway' && !this.input.brake);
    if (this.playerNitroActive) {
      this.playerSpeedKmh += (165 * carSpec.acceleration * accelMult + (topSpeed - this.playerSpeedKmh) * 0.95) * dt;
    } else if (this.input.brake && this.playerSpeedKmh > 20) {
      this.playerSpeedKmh -= 165 * dt;
    } else if (wantsGas) {
      const accelCurve = (1 - Math.pow(this.playerSpeedKmh / Math.max(topSpeed, 1), 1.65));
      this.playerSpeedKmh += Math.max(14, 118 * carSpec.acceleration * accelMult * accelCurve) * dt;
    } else {
      // Natural engine braking & drag
      this.playerSpeedKmh -= (24 + this.playerSpeedKmh * 0.14) * dt;
    }

    // Slight scrub off the racing line on curbs
    if (Math.abs(this.playerLateral) > halfW - 0.5) {
      this.playerSpeedKmh *= Math.max(0.8, 1 - dt * 0.35);
    }

    this.playerSpeedKmh = THREE.MathUtils.clamp(this.playerSpeedKmh, 0, topSpeed);

    // Drift mechanics (brake + steering at high speed kicks out rear & charges nitro!)
    const wantsDrift = this.input.brake && Math.abs(this.playerSteer) > 0.25 && this.playerSpeedKmh > 95;
    this.playerDrifting = wantsDrift;
    const targetDrift = wantsDrift ? -this.playerSteer * 0.28 : 0;
    this.playerDriftAngle = THREE.MathUtils.damp(this.playerDriftAngle, targetDrift, 7.5, dt);
    if (wantsDrift) {
      this.playerNitro = Math.min(1, this.playerNitro + dt * 0.22);
      if (this.mode === 'highway') {
        this.score += dt * 110 * this.combo;
      }
    }

    // Lateral velocity & track boundary guardrails
    const speedFactor = THREE.MathUtils.clamp(this.playerSpeedKmh / 140, 0.2, 1.35);
    const maxLatVel = (10.5 + (wantsDrift ? 3.5 : 0)) * carSpec.handling * handleMult;
    const desiredLatVel = this.playerSteer * maxLatVel * speedFactor;
    this.playerLateralVel = THREE.MathUtils.damp(this.playerLateralVel, desiredLatVel, wantsDrift ? 5.2 : 8.5, dt);
    this.playerLateral += this.playerLateralVel * dt;

    const wallLimit = halfW - 1.1;
    if (Math.abs(this.playerLateral) > wallLimit) {
      this.playerLateral = Math.sign(this.playerLateral) * wallLimit;
      this.playerLateralVel *= -0.25;
      this.playerSpeedKmh = Math.max(60, this.playerSpeedKmh * 0.94);
      this.shakeIntensity = Math.max(this.shakeIntensity, 0.22);
      if (this.hitCooldown <= 0) {
        this.audio.playImpact(false);
        this.hitCooldown = 0.35;
      }
      // Metallic orange wall scrape sparks
      const pf = this.track.getFrameAtS(this.playerS, _tmpFrame);
      _tmpVecA.copy(pf.point).addScaledVector(pf.right, this.playerLateral + Math.sign(this.playerLateral) * 0.9);
      _tmpVecA.y += 0.45;
      for (let k = 0; k < 5; k++) {
        _tmpVecB.set((Math.random() - 0.5) * 8, 2 + Math.random() * 5, (Math.random() - 0.5) * 8);
        this.spawnParticle(_tmpVecA, _tmpVecB, 0.22, 0.3, 'spark');
      }
    }

    // Advance along spline
    const worldSpeed = this.playerSpeedKmh / 4.15;
    const ds = worldSpeed * dt;
    this.playerPrevS = this.playerS;
    this.playerS = (this.playerS + ds) % len;
    this.totalProgress += ds;
    this.distanceKm += (this.playerSpeedKmh / 3600) * dt;

    // Check boost pads
    for (const pad of this.track.boostPads) {
      let sDist = Math.abs(this.playerS - pad.s);
      if (sDist > len / 2) sDist = len - sDist;
      if (sDist < pad.length * 0.55 && Math.abs(this.playerLateral - pad.lateral) < pad.width * 0.65) {
        if (this.boostPadTimer < 0.8) {
          this.boostPadTimer = 1.45;
          this.playerNitro = Math.min(1, this.playerNitro + 0.28);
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
        const targetLaps = this.getTrackSpec().laps;
        if (this.lap >= targetLaps) {
          this.finishRace();
          return;
        }
        this.lap++;
        this.triggerCallout(this.lap === targetLaps ? 'Final Lap' : `Lap ${this.lap}`);
      } else {
        this.timeLeftSec += 22;
        this.lap++;
        this.triggerCallout('Checkpoint +22s');
        this.audio.playBoostPad();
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

    // Update rival / traffic cars + collisions + near misses
    const playerWorldFrame = this.track.getFrameAtS(this.playerS, _tmpFrame);
    const pRoll = THREE.MathUtils.clamp(-this.playerLateralVel * 0.011, -0.14, 0.14);
    this.applyCarTransform(
      this.playerRig,
      this.playerS,
      this.playerLateral,
      this.playerSteer,
      this.playerDriftAngle,
      pRoll,
      ds * 0.85,
      this.input.brake,
      this.playerNitroActive
    );

    // Emit twin glowing blue/orange nitro jet particles behind exhaust pipes
    if (this.playerNitroActive) {
      for (const side of [-0.28, 0.28]) {
        _tmpVecA
          .copy(playerWorldFrame.point)
          .addScaledVector(playerWorldFrame.right, this.playerLateral + side)
          .addScaledVector(playerWorldFrame.tangent, -2.55);
        _tmpVecA.y += 0.38;
        _tmpVecB.set((Math.random() - 0.5) * 0.9, (Math.random() - 0.5) * 0.6, (Math.random() - 0.5) * 0.9);
        this.spawnParticle(_tmpVecA, _tmpVecB, 0.28, 0.16, Math.random() > 0.42 ? 'nitroBlue' : 'nitroOrange');
      }
    }

    // Emit light grey tire smoke + dark asphalt skid marks during drifting, hard braking, or sharp high-speed turns
    const sharpSteer = Math.abs(this.playerSteer) > 0.55 && this.playerSpeedKmh > 135;
    const hardBrake = this.input.brake && this.playerSpeedKmh > 95;
    const screechIntensity = this.playerDrifting
      ? 1.0
      : hardBrake
        ? 0.65
        : sharpSteer
          ? THREE.MathUtils.clamp((Math.abs(this.playerSteer) - 0.5) * 1.4, 0, 0.85)
          : 0;
    if (this.playerDrifting || sharpSteer || hardBrake) {
      const roadYaw = Math.atan2(-playerWorldFrame.tangent.x, -playerWorldFrame.tangent.z) + this.playerDriftAngle;
      for (const side of [-0.92, 0.92]) {
        _tmpVecA
          .copy(playerWorldFrame.point)
          .addScaledVector(playerWorldFrame.right, this.playerLateral + side)
          .addScaledVector(playerWorldFrame.tangent, -1.5);
        _tmpVecA.y += 0.032;
        this.spawnSkidMark(_tmpVecA, roadYaw);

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
        const rds = (r.speedKmh / 4.15) * dt;
        r.s = (r.s + rds) % len;
        this.applyCarTransform(r.rig, r.s, r.lateral, 0, 0, 0, rds * 0.8, false);
      } else {
        // Smart rubber-banded AI racers
        if (r.laneTimer <= 0) {
          r.laneTimer = 1.8 + Math.random() * 2.6;
          r.targetLane = THREE.MathUtils.clamp((Math.random() - 0.5) * (halfW * 1.2), -halfW + 2.4, halfW - 2.4);
        }
        const gap = this.totalProgress - r.totalProgress;
        const rubberBand = THREE.MathUtils.clamp(gap * 0.16, -24, 34);
        const aiTargetKmh = THREE.MathUtils.clamp(288 * r.baseSkill + rubberBand, 225, 348);
        r.speedKmh = THREE.MathUtils.damp(r.speedKmh, aiTargetKmh, 1.8, dt);
        const rds = (r.speedKmh / 4.15) * dt;
        r.prevS = r.s;
        r.s = (r.s + rds) % len;
        r.totalProgress += rds;
        r.lateralVel = THREE.MathUtils.damp(r.lateralVel, (r.targetLane - r.lateral) * 1.8, 3.5, dt);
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
        // Bumped car!
        const pushDir = this.playerLateral >= r.lateral ? 1 : -1;
        this.playerLateral += pushDir * 0.85;
        this.playerLateralVel = pushDir * 5.2;
        this.playerSpeedKmh = Math.max(65, this.playerSpeedKmh * (r.isTraffic ? 0.72 : 0.88));
        this.shakeIntensity = 0.42;
        if (this.mode === 'highway') this.combo = 1;
        if (this.hitCooldown <= 0) {
          this.audio.playImpact(true);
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
        this.playerSpeedKmh > 125
      ) {
        r.nearMissCooldown = 2.0;
        this.nearMisses++;
        this.combo = Math.min(8, this.combo + 1);
        this.comboTimer = 4.2;
        this.score += 50;
        this.playerNitro = Math.min(1, this.playerNitro + 0.12);
        this.audio.playNearMiss();
        this.triggerCallout('+50 NEAR MISS');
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
        this.particleColor.setHex(0xfb923c);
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

    // Camera choreography & shadow follow
    this.updateCamera(dt, true);
    this.updateShadowTarget();

    // Update dynamic RPM / 6-speed gearbox / turbo / nitro / screech audio
    const gearbox = this.audio.updateEngine({
      active: true,
      speedKmh: this.playerSpeedKmh,
      topSpeedKmh: topSpeed,
      throttle: wantsGas,
      drifting: this.playerDrifting,
      nitroActive: this.playerNitroActive,
      lateralVel: this.playerLateralVel,
      screechIntensity,
    });
    this.liveGear = gearbox.gear;
    this.liveRpmRatio = gearbox.rpmRatio;
  }

  private updateCamera(dt: number, dynamicFov: boolean): void {
    if (!this.track) return;
    const f = this.track.getFrameAtS(this.playerS, _tmpFrame);
    const fAhead = this.track.getFrameAtS(this.playerS + 18, _tmpFrameAhead);

    if (this.cameraMode === 'hood') {
      _camGoalPos.copy(f.point).addScaledVector(f.right, this.playerLateral).addScaledVector(f.tangent, -0.3);
      _camGoalPos.y += 1.48;
      _camGoalLook.copy(fAhead.point).addScaledVector(fAhead.right, this.playerLateral * 0.7);
      _camGoalLook.y += 1.15;
    } else if (this.cameraMode === 'far') {
      _camGoalPos.copy(f.point).addScaledVector(f.right, this.playerLateral * 0.85).addScaledVector(f.tangent, -12.6);
      _camGoalPos.y += 5.4;
      _camGoalLook.copy(fAhead.point).addScaledVector(fAhead.right, this.playerLateral * 0.65);
      _camGoalLook.y += 1.3;
    } else {
      // Crisp chase camera framing full Bugatti above bottom HUD buttons
      _camGoalPos.copy(f.point).addScaledVector(f.right, this.playerLateral * 0.94).addScaledVector(f.tangent, -7.5);
      _camGoalPos.y += 2.8;
      _camGoalLook.copy(fAhead.point).addScaledVector(fAhead.right, this.playerLateral * 0.72);
      _camGoalLook.y += 1.15;
    }

    const followLambda = this.cameraMode === 'hood' ? 24 : 9.5;
    _camCurrentPos.x = THREE.MathUtils.damp(_camCurrentPos.x, _camGoalPos.x, followLambda, dt);
    _camCurrentPos.y = THREE.MathUtils.damp(_camCurrentPos.y, _camGoalPos.y, followLambda, dt);
    _camCurrentPos.z = THREE.MathUtils.damp(_camCurrentPos.z, _camGoalPos.z, followLambda, dt);

    _camCurrentLook.x = THREE.MathUtils.damp(_camCurrentLook.x, _camGoalLook.x, followLambda + 2, dt);
    _camCurrentLook.y = THREE.MathUtils.damp(_camCurrentLook.y, _camGoalLook.y, followLambda + 2, dt);
    _camCurrentLook.z = THREE.MathUtils.damp(_camCurrentLook.z, _camGoalLook.z, followLambda + 2, dt);

    // Subtle impact screen shake
    if (this.shakeIntensity > 0.005) {
      this.shakeIntensity = THREE.MathUtils.damp(this.shakeIntensity, 0, 12, dt);
      _tmpVecC.set(
        (Math.random() - 0.5) * this.shakeIntensity,
        (Math.random() - 0.5) * this.shakeIntensity * 0.7,
        0
      );
      this.camera.position.copy(_camCurrentPos).add(_tmpVecC);
    } else {
      this.camera.position.copy(_camCurrentPos);
    }

    this.camera.lookAt(_camCurrentLook);
    // Subtle corner roll
    this.camera.rotation.z += -this.playerSteer * (this.playerSpeedKmh / 350) * 0.038;

    // Dynamic speed FOV widening
    const baseFov = this.cameraMode === 'hood' ? 68 : 60;
    const speedRatio = THREE.MathUtils.clamp(this.playerSpeedKmh / 340, 0, 1.1);
    const targetFov = dynamicFov ? baseFov + speedRatio * 14 + (this.playerNitroActive ? 7 : 0) : baseFov;
    this.camera.fov = THREE.MathUtils.damp(this.camera.fov, targetFov, 5.5, dt);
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
    for (const r of this.rivals) {
      if (!r.isTraffic) {
        minimapDots.push(dotAtS(r.s, false, r.color));
      }
    }
    minimapDots.push(dotAtS(this.playerS, true, '#ef4444'));

    this.callbacks.onHudUpdate({
      phase: this.phase,
      mode: this.mode,
      speedKmh: Math.round(this.playerSpeedKmh),
      gear,
      rpmRatio,
      nitro: this.playerNitro,
      nitroActive: this.playerNitroActive,
      drifting: this.playerDrifting,
      position: this.computeStanding(),
      totalRacers: this.mode === 'circuit' ? this.rivals.length + 1 : 1,
      lap: this.lap,
      totalLaps: this.getTrackSpec().laps,
      raceTimeMs: this.raceTimeMs,
      bestLapMs: this.bestLapMs,
      score: Math.round(this.score),
      combo: this.combo,
      distanceKm: this.distanceKm,
      timeLeftSec: this.timeLeftSec,
      countdownValue: Math.max(0, Math.ceil(this.countdownTimer)),
      wrongWay: false,
      calloutText: this.calloutText,
      calloutKey: this.calloutKey,
      minimapPoints: pts,
      minimapDots,
      cameraMode: this.cameraMode,
      muted: this.audio.isMuted(),
      volume: this.audio.getVolume(),
      finishSummary: this.finishSummary,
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
    window.removeEventListener('keydown', this.keyDownHandler);
    window.removeEventListener('keyup', this.keyUpHandler);
    window.removeEventListener('resize', this.resizeHandler);
    this.renderer.domElement.removeEventListener('webglcontextlost', this.contextLostHandler);
    this.renderer.domElement.removeEventListener('webglcontextrestored', this.contextRestoredHandler);
    this.audio.pauseLoops();
    this.orbitControls.dispose();
    this.clearRivals();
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
