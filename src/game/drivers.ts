import * as THREE from 'three';
import { clone as cloneSkinned } from 'three/addons/utils/SkeletonUtils.js';
import { DRIVER_SPECS, DriverId, DriverSpec } from './types';
import { assetManager, DRIVER_MODEL_URLS } from './AssetManager';

export type DriverLoadState = 'idle' | 'loading' | 'ready' | 'error';

export interface CabinMetrics {
  carWidth: number;
  carHeight: number;
  carLength: number;
  /** Position on ground beside driver-side door where driver stands in showroom */
  standingPos: THREE.Vector3;
  /** Exact standing scale enforcing natural height beside the supercar */
  standingScale: number;
  /** Deep cabin seat hip target (y = -0.35 relative to car center) so nothing pokes through roof */
  seatPos: THREE.Vector3;
  /** Compact seated scale (0.65x max) guaranteeing full clearance below roofline */
  seatedScale: number;
  /** First-person eye position inside the cockpit looking out windshield */
  cockpitEyePos: THREE.Vector3;
  /** Driver-side door front A-pillar hinge position */
  doorHingePos: THREE.Vector3;
  doorLength: number;
  doorHeight: number;
}

export interface BoneRestPose {
  bone: THREE.Bone;
  restQuat: THREE.Quaternion;
  restPos: THREE.Vector3;
  restScale: THREE.Vector3;
}

export interface SkeletonBoneMap {
  hips: BoneRestPose | null;
  spine: BoneRestPose | null;
  spine1: BoneRestPose | null;
  neck: BoneRestPose | null;
  head: BoneRestPose | null;
  leftUpLeg: BoneRestPose | null;
  rightUpLeg: BoneRestPose | null;
  leftLeg: BoneRestPose | null;
  rightLeg: BoneRestPose | null;
  leftFoot: BoneRestPose | null;
  rightFoot: BoneRestPose | null;
  leftArm: BoneRestPose | null;
  rightArm: BoneRestPose | null;
  leftForeArm: BoneRestPose | null;
  rightForeArm: BoneRestPose | null;
  leftHand: BoneRestPose | null;
  rightHand: BoneRestPose | null;
  // Universal multi-bone lists matched case-insensitively with .includes()
  spines: BoneRestPose[];
  leftUpLegs: BoneRestPose[];
  rightUpLegs: BoneRestPose[];
  leftLegs: BoneRestPose[];
  rightLegs: BoneRestPose[];
  leftArms: BoneRestPose[];
  rightArms: BoneRestPose[];
  leftForeArms: BoneRestPose[];
  rightForeArms: BoneRestPose[];
}

export interface DriverRig {
  driverId: DriverId;
  /** Outer positioning group in car chassis local space */
  root: THREE.Group;
  /** Facing wrapper guaranteed to face car-forward (-Z) at rotation.y = 0 for ALL driver GLBs */
  modelRoot: THREE.Group;
  /** Raw cloned GLTF scene node driven by AnimationMixer */
  animTarget: THREE.Object3D;
  mixer: THREE.AnimationMixer | null;
  idleAction: THREE.AnimationAction | null;
  walkAction: THREE.AnimationAction | null;
  runAction: THREE.AnimationAction | null;
  bones: SkeletonBoneMap;
  headMeshes: THREE.Object3D[];
  headHidden: boolean;
  /** Normalized standing human height (1.76m) */
  naturalHeight: number;
  elapsedIdle: number;
  dispose: () => void;
}

export interface DoorHingeRig {
  pivot: THREE.Group;
  attachedDoorMesh: THREE.Object3D | null;
  originalParent: THREE.Object3D | null;
  originalPos: THREE.Vector3;
  originalQuat: THREE.Quaternion;
  dispose: () => void;
}

export function getDriverSpec(id: DriverId): DriverSpec {
  return DRIVER_SPECS.find((d) => d.id === id) ?? DRIVER_SPECS[0];
}

function isMichelleDriver(id: DriverId): boolean {
  return id === 'street_driver' || id === 'street_phantom' || id === 'track_champion';
}

function getDriverUrls(id: DriverId): readonly string[] {
  if (isMichelleDriver(id)) return DRIVER_MODEL_URLS.michelle;
  return DRIVER_MODEL_URLS.soldier;
}

/**
 * Computes exact interior cabin, deep seat target, and door hinge metrics.
 * Standing position aligns cleanly along Z with the driver seat so walking along +X
 * goes straight into the open doorway without sideways sliding.
 */
export function computeCabinMetrics(carBounds: THREE.Box3): CabinMetrics {
  const size = new THREE.Vector3();
  const center = new THREE.Vector3();
  carBounds.getSize(size);
  carBounds.getCenter(center);

  const carWidth = Math.max(size.x, 2.0);
  const carHeight = Math.max(size.y, 1.18);
  const carLength = Math.max(size.z, 4.4);

  const standingScale = THREE.MathUtils.clamp((carLength / 4.52) * 0.88, 0.78, 0.96);

  // Lower seated driver deep inside cabin (y = -0.35 relative to car center) at 0.65x max scale
  const seatFloorY = Math.min(-0.08, center.y - 0.35);
  const seatedScale = THREE.MathUtils.clamp(Math.min(0.65, (carHeight * 0.62) / 1.1), 0.48, 0.65);

  const seatX = -carWidth * 0.21;
  const seatZ = carLength * 0.04;

  const doorHingePos = new THREE.Vector3(
    Math.min(-0.92, -carWidth * 0.44),
    Math.max(0.52, carHeight * 0.44),
    -carLength * 0.14
  );

  return {
    carWidth,
    carHeight,
    carLength,
    // Directly beside the driver-side door along Z so walking moves cleanly straight toward the doorway
    standingPos: new THREE.Vector3(-carWidth * 0.98, 0, seatZ + 0.02),
    standingScale,
    seatPos: new THREE.Vector3(seatX, seatFloorY, seatZ),
    seatedScale,
    cockpitEyePos: new THREE.Vector3(seatX, carHeight * 0.72, seatZ - 0.04),
    doorHingePos,
    doorLength: carLength * 0.28,
    doorHeight: carHeight * 0.34,
  };
}

/**
 * Clean leftDoorPivot transform node at the driver-side A-pillar hinge.
 * If the loaded GLB car provides a discrete left door mesh, attaches it physically.
 */
export function createDriverDoorHingeRig(
  metrics: CabinMetrics,
  discreteDoorMesh?: THREE.Object3D | null
): DoorHingeRig {
  const pivot = new THREE.Group();
  pivot.name = 'leftDoorPivot';
  pivot.position.copy(metrics.doorHingePos);

  const originalParent = discreteDoorMesh?.parent ?? null;
  const originalPos = discreteDoorMesh ? discreteDoorMesh.position.clone() : new THREE.Vector3();
  const originalQuat = discreteDoorMesh ? discreteDoorMesh.quaternion.clone() : new THREE.Quaternion();

  if (discreteDoorMesh && originalParent) {
    pivot.updateMatrixWorld(true);
    pivot.attach(discreteDoorMesh);
  }

  return {
    pivot,
    attachedDoorMesh: discreteDoorMesh ?? null,
    originalParent,
    originalPos,
    originalQuat,
    dispose: () => {
      if (discreteDoorMesh && originalParent && discreteDoorMesh.parent === pivot) {
        originalParent.add(discreteDoorMesh);
        discreteDoorMesh.position.copy(originalPos);
        discreteDoorMesh.quaternion.copy(originalQuat);
      }
    },
  };
}

// =============================================================================
// Bone Discovery & Rig-Independent World-Space Bone Aiming Helpers
// =============================================================================

function normalizeBoneKey(name: string): string {
  return name.toLowerCase().replace(/^mixamorig:?/, '').replace(/[^a-z0-9]/g, '');
}

function captureBone(bones: Map<string, THREE.Bone>, candidates: string[]): BoneRestPose | null {
  for (const key of candidates) {
    const exact = bones.get(key);
    if (exact) {
      return {
        bone: exact,
        restQuat: exact.quaternion.clone(),
        restPos: exact.position.clone(),
        restScale: exact.scale.clone(),
      };
    }
  }
  for (const [bName, bone] of bones.entries()) {
    for (const key of candidates) {
      if (bName.endsWith(key)) {
        return {
          bone,
          restQuat: bone.quaternion.clone(),
          restPos: bone.position.clone(),
          restScale: bone.scale.clone(),
        };
      }
    }
  }
  return null;
}

function detectBoneSide(lowerName: string): 'left' | 'right' | 'center' {
  if (lowerName.includes('left') || /(^|[^a-z])l([^a-z]|$)/.test(lowerName) || lowerName.endsWith('_l')) {
    return 'left';
  }
  if (lowerName.includes('right') || /(^|[^a-z])r([^a-z]|$)/.test(lowerName) || lowerName.endsWith('_r')) {
    return 'right';
  }
  return 'center';
}

function toRestPose(bone: THREE.Bone): BoneRestPose {
  return {
    bone,
    restQuat: bone.quaternion.clone(),
    restPos: bone.position.clone(),
    restScale: bone.scale.clone(),
  };
}

function extractSkeletonBones(root: THREE.Object3D): {
  boneMap: SkeletonBoneMap;
  headMeshes: THREE.Object3D[];
} {
  const rawBones = new Map<string, THREE.Bone>();
  const headMeshes: THREE.Object3D[] = [];

  const spines: BoneRestPose[] = [];
  const leftUpLegs: BoneRestPose[] = [];
  const rightUpLegs: BoneRestPose[] = [];
  const leftLegs: BoneRestPose[] = [];
  const rightLegs: BoneRestPose[] = [];
  const leftArms: BoneRestPose[] = [];
  const rightArms: BoneRestPose[] = [];
  const leftForeArms: BoneRestPose[] = [];
  const rightForeArms: BoneRestPose[] = [];

  root.traverse((child) => {
    if ((child as THREE.Bone).isBone) {
      const bone = child as THREE.Bone;
      const lower = bone.name.toLowerCase();
      rawBones.set(normalizeBoneKey(bone.name), bone);

      const side = detectBoneSide(lower);
      if (lower.includes('spine')) {
        spines.push(toRestPose(bone));
      } else if (lower.includes('upleg') || lower.includes('thigh')) {
        if (side === 'left') leftUpLegs.push(toRestPose(bone));
        else if (side === 'right') rightUpLegs.push(toRestPose(bone));
      } else if (lower.includes('leg') || lower.includes('calf') || lower.includes('shin')) {
        if (side === 'left') leftLegs.push(toRestPose(bone));
        else if (side === 'right') rightLegs.push(toRestPose(bone));
      } else if (lower.includes('forearm') || lower.includes('lowerarm')) {
        if (side === 'left') leftForeArms.push(toRestPose(bone));
        else if (side === 'right') rightForeArms.push(toRestPose(bone));
      } else if (
        lower.includes('arm') &&
        !lower.includes('hand') &&
        !lower.includes('shoulder') &&
        !lower.includes('clavicle')
      ) {
        if (side === 'left') leftArms.push(toRestPose(bone));
        else if (side === 'right') rightArms.push(toRestPose(bone));
      }
    }
    if (child instanceof THREE.Mesh || child instanceof THREE.SkinnedMesh) {
      const ln = child.name.toLowerCase();
      if (ln.includes('head') || ln.includes('helmet') || ln.includes('hair') || ln.includes('visor')) {
        headMeshes.push(child);
      }
    }
  });

  const boneMap: SkeletonBoneMap = {
    hips: captureBone(rawBones, ['hips', 'pelvis', 'root']),
    spine: captureBone(rawBones, ['spine', 'spine0']) ?? spines[0] ?? null,
    spine1: captureBone(rawBones, ['spine1', 'spine2', 'chest', 'upperchest']) ?? spines[1] ?? null,
    neck: captureBone(rawBones, ['neck']),
    head: captureBone(rawBones, ['head']),
    leftUpLeg: captureBone(rawBones, ['leftupleg', 'leftthigh', 'thighl', 'uplegl']) ?? leftUpLegs[0] ?? null,
    rightUpLeg: captureBone(rawBones, ['rightupleg', 'rightthigh', 'thighr', 'uplegr']) ?? rightUpLegs[0] ?? null,
    leftLeg: captureBone(rawBones, ['leftleg', 'leftcalf', 'calfl', 'shinl']) ?? leftLegs[0] ?? null,
    rightLeg: captureBone(rawBones, ['rightleg', 'rightcalf', 'calfr', 'shinr']) ?? rightLegs[0] ?? null,
    leftFoot: captureBone(rawBones, ['leftfoot', 'footl', 'leftankle']),
    rightFoot: captureBone(rawBones, ['rightfoot', 'footr', 'rightankle']),
    leftArm: captureBone(rawBones, ['leftarm', 'leftupperarm', 'upperarml', 'arml']) ?? leftArms[0] ?? null,
    rightArm: captureBone(rawBones, ['rightarm', 'rightupperarm', 'upperarmr', 'armr']) ?? rightArms[0] ?? null,
    leftForeArm: captureBone(rawBones, ['leftforearm', 'leftlowerarm', 'forearml']) ?? leftForeArms[0] ?? null,
    rightForeArm: captureBone(rawBones, ['rightforearm', 'rightlowerarm', 'forearmr']) ?? rightForeArms[0] ?? null,
    leftHand: captureBone(rawBones, ['lefthand', 'handl']),
    rightHand: captureBone(rawBones, ['righthand', 'handr']),
    spines,
    leftUpLegs,
    rightUpLegs,
    leftLegs,
    rightLegs,
    leftArms,
    rightArms,
    leftForeArms,
    rightForeArms,
  };

  return { boneMap, headMeshes };
}

function applyDriverMaterialOverrides(
  root: THREE.Object3D,
  spec: DriverSpec,
  disposables: Array<{ dispose: () => void }>
): void {
  const tintPrimary = new THREE.Color(spec.suitColor);
  const tintSecondary = new THREE.Color(spec.secondaryColor);
  const isEndurance = spec.id === 'stunt_specialist';
  const isPro = spec.id === 'pro_racer';

  root.traverse((obj) => {
    if (!(obj instanceof THREE.Mesh || obj instanceof THREE.SkinnedMesh)) return;
    // CRITICAL: Disable frustum culling on animated SkinnedMesh parts so Three.js never
    // accidentally culls the seated driver using a stale bind-pose sphere at high speed!
    obj.frustumCulled = false;
    const origMats = Array.isArray(obj.material) ? obj.material : [obj.material];
    const clonedMats = origMats.map((raw) => {
      const m: THREE.Material = raw.clone();
      disposables.push(m);
      const mName = (m.name || '').toLowerCase();

      if (m instanceof THREE.MeshStandardMaterial || m instanceof THREE.MeshPhysicalMaterial) {
        if (mName.includes('body') || mName.includes('suit') || mName.includes('ch03') || mName.includes('vanguard_mesh')) {
          m.color.lerp(tintPrimary, isPro ? 0.58 : isEndurance ? 0.65 : 0.45);
          m.roughness = THREE.MathUtils.clamp(spec.fabricStyle === 'leather' ? 0.45 : 0.65, 0.3, 0.9);
          m.metalness = isEndurance ? 0.3 : 0.12;
          m.envMapIntensity = 0.72;
        } else if (mName.includes('visor') || mName.includes('glass') || mName.includes('helmet')) {
          m.color.lerp(tintSecondary, 0.58);
          m.metalness = 0.78;
          m.roughness = 0.2;
          m.envMapIntensity = 0.85;
        } else {
          m.color.lerp(tintPrimary, 0.22);
          m.roughness = Math.max(m.roughness, 0.48);
          m.envMapIntensity = 0.65;
        }
        m.needsUpdate = true;
      }
      return m;
    });

    obj.material = Array.isArray(obj.material) ? clonedMats : clonedMats[0];
  });
}

// =============================================================================
// Async Rigged SkinnedMesh Loader
// =============================================================================

export async function loadDriverRigAsync(
  driverId: DriverId,
  options?: { castShadows?: boolean; onProgress?: (pct: number) => void }
): Promise<DriverRig> {
  const spec = getDriverSpec(driverId);
  const cast = options?.castShadows !== false;
  const urls = getDriverUrls(driverId);
  const gltf = await assetManager.loadGltfWithFallback(urls, options?.onProgress);

  const root = new THREE.Group();
  root.name = `skinned_driver_${driverId}`;

  // Outer facing wrapper guarantees ALL drivers face car-forward (-Z) at rotation.y = 0
  const modelRoot = new THREE.Group();
  modelRoot.name = `driver_facing_${driverId}`;
  root.add(modelRoot);

  const animTarget = cloneSkinned(gltf.scene);
  animTarget.name = `skinned_driver_model_${driverId}`;
  // Michelle.glb faces +Z by default in Three.js, Soldier.glb faces -Z by default.
  // Rotate Michelle 180° inside modelRoot so every driver shares uniform -Z forward!
  if (isMichelleDriver(driverId)) {
    animTarget.rotation.y = Math.PI;
  }
  modelRoot.add(animTarget);

  assetManager.normalizeSceneGraph(animTarget, {
    castShadow: cast,
    receiveShadow: true,
    maxAnisotropy: assetManager.getMaxAnisotropy(),
  });

  assetManager.normalizeMetricScale(animTarget, {
    targetHeight: 1.76,
    groundToZero: true,
    centerXZ: true,
  });

  const disposables: Array<{ dispose: () => void }> = [];
  applyDriverMaterialOverrides(animTarget, spec, disposables);

  const { boneMap, headMeshes } = extractSkeletonBones(animTarget);

  // Bind AnimationMixer clips safely by name (never accidentally select TPose!)
  // Soldier.glb: [0]=Idle, [1]=Run, [2]=TPose, [3]=Walk
  let mixer: THREE.AnimationMixer | null = null;
  let idleAction: THREE.AnimationAction | null = null;
  let walkAction: THREE.AnimationAction | null = null;
  let runAction: THREE.AnimationAction | null = null;

  if (gltf.animations && gltf.animations.length > 0) {
    mixer = new THREE.AnimationMixer(animTarget);
    const clips = gltf.animations;

    const idleClip =
      clips.find((c) => /idle|breath/i.test(c.name)) ??
      (!/tpose|dance|samba/i.test(clips[0]?.name || '') ? clips[0] : undefined);
    const walkClip =
      clips.find((c) => /walk/i.test(c.name)) ??
      (clips[3] && !/tpose/i.test(clips[3].name) ? clips[3] : undefined);
    const runClip =
      clips.find((c) => /run/i.test(c.name)) ??
      (clips[1] && !/tpose/i.test(clips[1].name) ? clips[1] : undefined);

    if (idleClip) {
      idleAction = mixer.clipAction(idleClip);
      idleAction.setLoop(THREE.LoopRepeat, Infinity);
      idleAction.setEffectiveWeight(1.0);
      idleAction.play();
    }
    if (walkClip) {
      walkAction = mixer.clipAction(walkClip);
      walkAction.setLoop(THREE.LoopRepeat, Infinity);
      walkAction.setEffectiveWeight(0);
    }
    if (runClip) {
      runAction = mixer.clipAction(runClip);
      runAction.setLoop(THREE.LoopRepeat, Infinity);
      runAction.setEffectiveWeight(0);
    }
  }

  const rig: DriverRig = {
    driverId,
    root,
    modelRoot,
    animTarget,
    mixer,
    idleAction,
    walkAction,
    runAction,
    bones: boneMap,
    headMeshes,
    headHidden: false,
    naturalHeight: 1.76,
    elapsedIdle: 0,
    dispose: () => {
      if (mixer) {
        mixer.stopAllAction();
        mixer.uncacheRoot(animTarget);
      }
      disposables.forEach((d) => d.dispose());
    },
  };

  // Immediately drop arms naturally at sides before the very first rendered frame
  root.updateMatrixWorld(true);
  applyRelaxedStandingArms(rig, 0, false);
  return rig;
}

// =============================================================================
// Reusable Math & Exact Rig-Space Bone Aiming (ZERO T-Pose, ZERO Bad Euler Axes)
// =============================================================================

const _bonePos = new THREE.Vector3();
const _childPos = new THREE.Vector3();
const _curDirW = new THREE.Vector3();
const _tarDirW = new THREE.Vector3();
const _rigWorldQ = new THREE.Quaternion();
const _deltaWorldQ = new THREE.Quaternion();
const _boneWorldQ = new THREE.Quaternion();
const _desiredWorldQ = new THREE.Quaternion();
const _parentWorldQ = new THREE.Quaternion();
const _desiredLocalQ = new THREE.Quaternion();
const _euler = new THREE.Euler();
const _deltaQuat = new THREE.Quaternion();
const _targetQuat = new THREE.Quaternion();
const _zeroScale = new THREE.Vector3(0.001, 0.001, 0.001);
const _oneScale = new THREE.Vector3(1, 1, 1);
const _legTuckScale = new THREE.Vector3();

function cubicEaseInOut(x: number): number {
  const t = THREE.MathUtils.clamp(x, 0, 1);
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
}

/**
 * Aims a bone so its segment (bone -> childBone) points along `targetDirInModel`
 * defined in `rig.modelRoot`'s uniform coordinate space:
 *   -Z = character forward (car front)
 *   +Y = up
 *   -X = character left, +X = character right
 *
 * Works identically on Soldier.glb, Michelle.glb, or ANY Mixamo humanoid skeleton,
 * and NEVER slerps from a T-pose rest quaternion!
 */
function aimBoneInModelSpace(
  rig: DriverRig,
  boneEntry: BoneRestPose | null,
  childEntry: BoneRestPose | null,
  tx: number,
  ty: number,
  tz: number,
  alpha: number,
  onlyIfAboveY?: number
): void {
  if (!boneEntry || !childEntry || alpha <= 0.001) return;

  rig.modelRoot.updateMatrixWorld(true);
  boneEntry.bone.getWorldPosition(_bonePos);
  childEntry.bone.getWorldPosition(_childPos);
  _curDirW.subVectors(_childPos, _bonePos);
  if (_curDirW.lengthSq() < 1e-6) return;
  _curDirW.normalize();

  rig.modelRoot.getWorldQuaternion(_rigWorldQ);

  // Optional anti-T-pose guard: leave bone untouched if already lower than threshold
  if (onlyIfAboveY !== undefined) {
    _tarDirW.copy(_curDirW).applyQuaternion(_deltaQuat.copy(_rigWorldQ).invert());
    if (_tarDirW.y <= onlyIfAboveY) return;
  }

  _tarDirW.set(tx, ty, tz).normalize().applyQuaternion(_rigWorldQ);
  _deltaWorldQ.setFromUnitVectors(_curDirW, _tarDirW);

  boneEntry.bone.getWorldQuaternion(_boneWorldQ);
  _desiredWorldQ.copy(_deltaWorldQ).multiply(_boneWorldQ);

  if (boneEntry.bone.parent) {
    boneEntry.bone.parent.getWorldQuaternion(_parentWorldQ);
    _desiredLocalQ.copy(_parentWorldQ).invert().multiply(_desiredWorldQ).normalize();
  } else {
    _desiredLocalQ.copy(_desiredWorldQ).normalize();
  }

  boneEntry.bone.quaternion.slerp(_desiredLocalQ, THREE.MathUtils.clamp(alpha, 0, 1));
}

function slerpBoneEuler(
  entry: BoneRestPose | null,
  rx: number,
  ry: number,
  rz: number,
  alpha: number
): void {
  if (!entry) return;
  _euler.set(rx, ry, rz, 'XYZ');
  _deltaQuat.setFromEuler(_euler);
  _targetQuat.copy(entry.restQuat).multiply(_deltaQuat);
  entry.bone.quaternion.slerpQuaternions(entry.restQuat, _targetQuat, THREE.MathUtils.clamp(alpha, 0, 1));
}

function resetBoneToRest(entry: BoneRestPose | null): void {
  if (!entry) return;
  entry.bone.quaternion.copy(entry.restQuat);
  entry.bone.position.copy(entry.restPos);
  entry.bone.scale.copy(entry.restScale);
}

/**
 * Forces upper arms down ~78° naturally beside hips using exact model-space aiming.
 * When `onlyGuardRaised` is true (e.g. during Walk clip), preserves natural arm swing
 * while instantly preventing horizontal T-pose arms!
 */
function applyRelaxedStandingArms(
  rig: DriverRig,
  timeSec: number,
  onlyGuardRaised: boolean
): void {
  const b = rig.bones;
  const breath = Math.sin(timeSec * 1.9);
  const guardY = onlyGuardRaised ? -0.45 : undefined;
  const blend = onlyGuardRaised ? 0.9 : 1.0;

  // Arms hang cleanly down ~78° at sides (never T-pose!)
  aimBoneInModelSpace(rig, b.leftArm, b.leftForeArm, -0.22, -0.97 + breath * 0.015, -0.04, blend, guardY);
  aimBoneInModelSpace(rig, b.rightArm, b.rightForeArm, 0.22, -0.97 + breath * 0.015, -0.04, blend, guardY);

  // Relaxed slight elbow bend when standing idle without GLB clip
  if (!onlyGuardRaised && !rig.idleAction) {
    aimBoneInModelSpace(rig, b.leftForeArm, b.leftHand, -0.14, -0.88, -0.45, 0.85);
    aimBoneInModelSpace(rig, b.rightForeArm, b.rightHand, 0.14, -0.88, -0.45, 0.85);
    slerpBoneEuler(b.spine, breath * 0.015, 0, 0, 1);
    slerpBoneEuler(b.head, Math.sin(timeSec * 0.8) * 0.025, Math.sin(timeSec * 0.5) * 0.08, 0, 1);
  }
}

/**
 * Ensures leg scales return to 100% whenever standing outside the car.
 */
function restoreLegScale(rig: DriverRig): void {
  const b = rig.bones;
  for (const entry of b.leftLegs) entry.bone.scale.copy(entry.restScale ?? _oneScale);
  for (const entry of b.rightLegs) entry.bone.scale.copy(entry.restScale ?? _oneScale);
  if (b.leftLeg) b.leftLeg.bone.scale.copy(b.leftLeg.restScale ?? _oneScale);
  if (b.rightLeg) b.rightLeg.bone.scale.copy(b.rightLeg.restScale ?? _oneScale);
}

/**
 * Standing Garage Showroom Idle:
 * Plays gltf.animations[0] (idle/breathing) ONLY while standing in the Garage,
 * keeping arms relaxed downward so the driver never flashes a T-pose.
 */
export function updateDriverIdle(rig: DriverRig, dt: number): void {
  rig.elapsedIdle += dt;
  rig.root.visible = true;
  restoreLegScale(rig);

  if (rig.walkAction && rig.walkAction.isRunning()) {
    rig.walkAction.stop();
  }
  if (rig.idleAction && !rig.idleAction.isRunning()) {
    rig.idleAction.play();
  }
  if (rig.idleAction) {
    rig.idleAction.setEffectiveWeight(1.0);
  }
  if (rig.mixer) {
    rig.mixer.update(dt);
  }

  // Keep arms relaxed downward so character NEVER snaps into a T-pose
  applyRelaxedStandingArms(rig, rig.elapsedIdle, false);

  rig.modelRoot.rotation.set(0, 0, 0);
  rig.modelRoot.position.set(0, 0, 0);
}

/**
 * Helper to aim every matched bone in a group toward a target model-space vector,
 * falling back cleanly to Euler rotation when no child bone reference exists.
 */
function aimBoneList(
  rig: DriverRig,
  bones: BoneRestPose[],
  childRef: BoneRestPose | null,
  tx: number,
  ty: number,
  tz: number,
  alpha: number,
  fallbackRx: number,
  fallbackRy = 0,
  fallbackRz = 0
): void {
  if (bones.length === 0) return;
  for (const entry of bones) {
    if (childRef && childRef.bone !== entry.bone) {
      aimBoneInModelSpace(rig, entry, childRef, tx, ty, tz, alpha);
    } else {
      slerpBoneEuler(entry, fallbackRx, fallbackRy, fallbackRz, alpha);
    }
  }
}

/**
 * 2.7-second Real Hinged-Door Cockpit Entry Sequence:
 *   - **0.0s - 0.7s (`p: 0.00 -> 0.259`) | Door Swings Open:**
 *     Rotates physical `leftDoorPivot.rotation.y` outward by `-60°` (`-1.05 rad`) so the
 *     driver-side doorway is completely wide open. Driver stands poised beside the doorway.
 *   - **0.7s - 2.1s (`p: 0.259 -> 0.778`) | Driver Steps In & Sits (`0.52x` scale):**
 *     Stops `AnimationMixer` so custom bone rotations take full control. Driver scales down
 *     cleanly to `0.52x`, turns smoothly forward toward the windshield, bends hips & knees
 *     (`*UpLeg*` forward +85°, `*Leg*` down -95°), slides cleanly through the open doorway
 *     onto the bucket seat, and grips the steering wheel.
 *   - **2.1s - 2.7s (`p: 0.778 -> 1.00`) | Door Swings Shut:**
 *     Rotates `leftDoorPivot.rotation.y` back smoothly to `0` flush with the car body while
 *     the driver sits tucked safely behind the closed door & tinted glass.
 */
export function updateDriverEnterCutscene(
  rig: DriverRig,
  door: DoorHingeRig | null,
  progress: number,
  dt: number,
  metrics: CabinMetrics,
  leftDoorPivot?: THREE.Group | null
): void {
  const p = THREE.MathUtils.clamp(progress, 0, 1);
  rig.elapsedIdle += dt;

  const doorOpenEnd = 0.7 / 2.7; // ~0.259
  const enterEnd = 2.1 / 2.7;    // ~0.778

  const doorOpenT = cubicEaseInOut(p / doorOpenEnd);
  const sitT = cubicEaseInOut((p - doorOpenEnd) / (enterEnd - doorOpenEnd));
  const doorCloseT = cubicEaseInOut((p - enterEnd) / (1 - enterEnd));

  // Real physical hinged driver-side door: swings wide open to -60° (-1.05 rad), then closes flush to 0°
  const doorYaw = (-1.05) * doorOpenT * (1 - doorCloseT);
  if (leftDoorPivot) {
    leftDoorPivot.rotation.y = doorYaw;
  } else if (door) {
    door.pivot.rotation.y = doorYaw;
  }

  // Stop/pause AnimationMixer completely during entry so custom bone poses take full control
  if (rig.mixer) {
    rig.mixer.stopAllAction();
  }
  if (rig.idleAction && rig.idleAction.isRunning()) rig.idleAction.stop();
  if (rig.walkAction && rig.walkAction.isRunning()) rig.walkAction.stop();

  // Keep driver visibly seated inside the cockpit through entry and transition seamlessly into the race
  rig.root.visible = true;

  const doorwayPos = new THREE.Vector3(
    -metrics.carWidth * 0.56,
    0,
    metrics.seatPos.z + 0.04
  );
  // Final exact local cockpit seat offset inside playerCarGroup / chassis
  const targetSeatPos = new THREE.Vector3(-0.34, 0.22, 0.08);

  const pos = new THREE.Vector3();
  if (p < doorOpenEnd) {
    // Wait poised cleanly beside the opening doorway (tiny step ready lean)
    const leanIn = cubicEaseInOut(p / doorOpenEnd);
    pos.set(
      THREE.MathUtils.lerp(metrics.standingPos.x, doorwayPos.x - metrics.carWidth * 0.24, leanIn),
      0,
      THREE.MathUtils.lerp(metrics.standingPos.z, doorwayPos.z, leanIn)
    );
  } else {
    // Slide cleanly through the WIDE OPEN doorway directly onto the bucket seat
    const startX = doorwayPos.x - metrics.carWidth * 0.24;
    pos.x = THREE.MathUtils.lerp(startX, targetSeatPos.x, sitT);
    pos.y = THREE.MathUtils.lerp(0, targetSeatPos.y, cubicEaseInOut(sitT * 1.05));
    pos.z = THREE.MathUtils.lerp(doorwayPos.z, targetSeatPos.z, sitT);
  }
  rig.root.position.copy(pos);

  // Scale down cleanly to 0.52x so the driver fits comfortably inside the cockpit with zero clipping
  const curScale = THREE.MathUtils.lerp(metrics.standingScale, 0.52, sitT);
  rig.root.scale.setScalar(curScale);

  const b = rig.bones;
  const deg = THREE.MathUtils.DEG2RAD;

  // Phase 1 (0.0s - 0.7s): Door swings open while driver faces the opening doorway naturally
  if (p < doorOpenEnd) {
    restoreLegScale(rig);
    rig.modelRoot.rotation.order = 'YXZ';
    rig.modelRoot.rotation.set(0, THREE.MathUtils.lerp(-0.2, -Math.PI * 0.45, doorOpenT), 0);
    applyRelaxedStandingArms(rig, rig.elapsedIdle, false);
    return;
  }

  // Phase 2 & 3 (0.7s - 2.7s): Step through open doorway, rotate forward, sit, and grip wheel
  rig.modelRoot.rotation.order = 'YXZ';
  const bodyYaw = THREE.MathUtils.lerp(-Math.PI * 0.45, 0, cubicEaseInOut(sitT * 1.15));
  const duckPitch = -(Math.sin(sitT * Math.PI) * 0.22 + sitT * 0.06);
  rig.modelRoot.rotation.set(duckPitch, bodyYaw, 0);

  // Gentle forward spine curl under the roofline
  for (const sp of b.spines) {
    slerpBoneEuler(sp, 10 * deg * sitT, 0, 0, 1);
  }

  // Bend ALL *UpLeg* forward (+85°) and *Leg* knees down (-95°) into real seated posture
  aimBoneList(rig, b.leftUpLegs, b.leftLeg, -0.08, 0.09, -0.99, sitT, 85 * deg, 0, 4 * deg);
  aimBoneList(rig, b.rightUpLegs, b.rightLeg, 0.08, 0.09, -0.99, sitT, 85 * deg, 0, -4 * deg);
  aimBoneList(rig, b.leftLegs, b.leftFoot, -0.02, -0.98, -0.14, sitT, -95 * deg);
  aimBoneList(rig, b.rightLegs, b.rightFoot, 0.02, -0.98, -0.14, sitT, -95 * deg);

  // Smoothly tuck lower legs inside the cabin footwell so zero boots hang outside
  const tuckFactor = THREE.MathUtils.clamp((sitT - 0.28) / 0.44, 0, 1);
  const sVal = THREE.MathUtils.lerp(1.0, 0.001, tuckFactor);
  _legTuckScale.set(sVal, sVal, sVal);
  for (const entry of b.leftLegs) entry.bone.scale.copy(_legTuckScale);
  for (const entry of b.rightLegs) entry.bone.scale.copy(_legTuckScale);

  // Arms stay relaxed down while stepping in, then grip the steering wheel cleanly
  const gripT = cubicEaseInOut((sitT - 0.45) / 0.55);
  applyRelaxedStandingArms(rig, rig.elapsedIdle, false);
  if (gripT > 0.001) {
    aimBoneList(rig, b.leftArms, b.leftForeArm, -0.16, -0.24, -0.96, gripT, 65 * deg, 14 * deg, 0);
    aimBoneList(rig, b.rightArms, b.rightForeArm, 0.16, -0.24, -0.96, gripT, 65 * deg, -14 * deg, 0);
    aimBoneList(rig, b.leftForeArms, b.leftHand, 0.14, 0.12, -0.98, gripT, -42 * deg);
    aimBoneList(rig, b.rightForeArms, b.rightHand, -0.14, 0.12, -0.98, gripT, -42 * deg);
  }
}

/**
 * Seated Race Mode:
 * Keeps the driver VISIBLY seated inside the player car's bucket seat (attached to chassis),
 * gripping the steering wheel with subtle head/torso lean into corners throughout the entire race!
 */
export function updateDriverSeated(
  rig: DriverRig,
  steer: number,
  lateralG: number,
  metrics: CabinMetrics
): void {
  if (rig.mixer) {
    rig.mixer.stopAllAction();
  }
  if (rig.idleAction && rig.idleAction.isRunning()) {
    rig.idleAction.stop();
  }
  if (rig.walkAction && rig.walkAction.isRunning()) {
    rig.walkAction.stop();
  }

  // Always keep driver VISIBLE and locked at exact local seat coordinates during countdown and racing!
  rig.root.visible = true;
  rig.modelRoot.visible = true;
  rig.animTarget.visible = true;
  rig.root.position.set(-0.34, 0.22, 0.08);
  rig.root.rotation.set(0, 0, 0);
  rig.root.scale.setScalar(0.52);

  // Subtle cornering lean toward lateral G while staying firmly below the roofline
  rig.modelRoot.rotation.order = 'YXZ';
  rig.modelRoot.rotation.set(-0.06, -steer * 0.05, THREE.MathUtils.clamp(-lateralG * 0.06, -0.08, 0.08));

  void metrics;

  const b = rig.bones;
  const deg = THREE.MathUtils.DEG2RAD;

  // Maintain seated spine curl, bent knees, and tucked lower legs inside the footwell
  for (const sp of b.spines) {
    slerpBoneEuler(sp, 10 * deg, -steer * 0.06, -lateralG * 0.04, 1);
  }
  aimBoneList(rig, b.leftUpLegs, b.leftLeg, -0.08, 0.09, -0.99, 1, 85 * deg, 0, 4 * deg);
  aimBoneList(rig, b.rightUpLegs, b.rightLeg, 0.08, 0.09, -0.99, 1, 85 * deg, 0, -4 * deg);
  aimBoneList(rig, b.leftLegs, b.leftFoot, -0.02, -0.98, -0.14, 1, -95 * deg);
  aimBoneList(rig, b.rightLegs, b.rightFoot, 0.02, -0.98, -0.14, 1, -95 * deg);

  _legTuckScale.set(0.001, 0.001, 0.001);
  for (const entry of b.leftLegs) entry.bone.scale.copy(_legTuckScale);
  for (const entry of b.rightLegs) entry.bone.scale.copy(_legTuckScale);

  // Keep both hands gripping the steering wheel with responsive steering shift
  const steerShift = THREE.MathUtils.clamp(steer, -1, 1) * 0.12;
  aimBoneList(rig, b.leftArms, b.leftForeArm, -0.16, -0.24 - steerShift, -0.96, 1, 65 * deg, 14 * deg, 0);
  aimBoneList(rig, b.rightArms, b.rightForeArm, 0.16, -0.24 + steerShift, -0.96, 1, 65 * deg, -14 * deg, 0);
  aimBoneList(rig, b.leftForeArms, b.leftHand, 0.14, 0.12 - steerShift * 0.6, -0.98, 1, -42 * deg);
  aimBoneList(rig, b.rightForeArms, b.rightHand, -0.14, 0.12 + steerShift * 0.6, -0.98, 1, -42 * deg);
}

/**
 * Restores driver skeleton to clean standing showroom pose (arms hanging naturally at sides).
 */
export function resetDriverToStanding(rig: DriverRig, metrics: CabinMetrics): void {
  rig.root.visible = true;
  rig.root.position.copy(metrics.standingPos);
  rig.root.scale.setScalar(metrics.standingScale);
  rig.modelRoot.rotation.set(0, 0, 0);

  const b = rig.bones;
  for (const list of [
    b.spines,
    b.leftUpLegs,
    b.rightUpLegs,
    b.leftLegs,
    b.rightLegs,
    b.leftArms,
    b.rightArms,
    b.leftForeArms,
    b.rightForeArms,
  ]) {
    for (const entry of list) {
      resetBoneToRest(entry);
    }
  }
  resetBoneToRest(b.hips);
  resetBoneToRest(b.spine);
  resetBoneToRest(b.spine1);
  resetBoneToRest(b.neck);
  resetBoneToRest(b.head);
  resetBoneToRest(b.leftUpLeg);
  resetBoneToRest(b.rightUpLeg);
  resetBoneToRest(b.leftLeg);
  resetBoneToRest(b.rightLeg);
  resetBoneToRest(b.leftFoot);
  resetBoneToRest(b.rightFoot);
  resetBoneToRest(b.leftArm);
  resetBoneToRest(b.rightArm);
  resetBoneToRest(b.leftForeArm);
  resetBoneToRest(b.rightForeArm);
  resetBoneToRest(b.leftHand);
  resetBoneToRest(b.rightHand);

  if (rig.walkAction && rig.walkAction.isRunning()) {
    rig.walkAction.stop();
  }
  if (rig.idleAction) {
    rig.idleAction.reset().setEffectiveWeight(1.0).play();
  }
  rig.root.updateMatrixWorld(true);
  applyRelaxedStandingArms(rig, rig.elapsedIdle, false);
}

/**
 * Hides or restores the driver's head bone & head meshes in First-Person Cockpit Camera mode.
 */
export function setDriverHeadVisible(rig: DriverRig, visible: boolean): void {
  rig.headHidden = !visible;
  for (const obj of rig.headMeshes) {
    obj.visible = visible;
  }
  if (rig.bones.head) {
    rig.bones.head.bone.scale.copy(visible ? rig.bones.head.restScale : _zeroScale);
  }
}
