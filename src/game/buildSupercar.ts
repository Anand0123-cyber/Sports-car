import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/addons/loaders/DRACOLoader.js';
import { CarId, PaintSwatch } from './types';

export type PlayerModelKind = 'bugatti' | 'ferrari';

export const BUGATTI_GLB_URL =
  'https://cdn.jsdelivr.net/gh/Anand0123-cyber/Bugaati@main/bugatti_eb110_super_sport_1992_by_alex.ka.%20(1).glb';
export const FERRARI_GLB_URL =
  'https://cdn.jsdelivr.net/gh/mrdoob/three.js@dev/examples/models/gltf/ferrari.glb';
export const DRACO_DECODER_PATH =
  'https://www.gstatic.com/draco/versioned/decoders/1.5.6/';

export const RACE_CAR_WIDTH = 2.4;
export const SHOWROOM_BUGATTI_WIDTH = 2.8;

const BUGATTI_HIDDEN_EXACT = new Set([
  'floor',
  'red_carpet',
  'glas_sign',
  'w_s_sign',
  'supportlogo',
  'carshadow',
  'carpet',
  'sign',
  'stage',
  'backdrop',
  'showroom',
  'ground',
  'plane',
]);

const BUGATTI_HIDDEN_SUBSTRINGS = [
  'red_carpet',
  'glas_sign',
  'w_s_sign',
  'supportlogo',
  'carshadow',
  'floor',
  'showroom',
];

export function getPlayerModelKind(carId: CarId): PlayerModelKind {
  return carId === 'stratos' ? 'ferrari' : 'bugatti';
}

export function getPlayerModelLabel(kind: PlayerModelKind): string {
  return kind === 'ferrari' ? 'Ferrari 458' : 'Bugatti EB110 SS';
}

export interface SupercarRig {
  root: THREE.Group;
  bodyPaintMat: THREE.MeshPhysicalMaterial;
  paintMaterials: Array<THREE.MeshStandardMaterial | THREE.MeshPhysicalMaterial>;
  tailLightMat: THREE.MeshStandardMaterial;
  wheels: THREE.Object3D[];
  frontSteerPivots: THREE.Group[];
  nitroFlames: THREE.Mesh[];
  headlightBeams: THREE.SpotLight[];
  chassis: THREE.Group;
  shadowPlane: THREE.Mesh;
  modelLoaded: boolean;
  attachedKind: PlayerModelKind | null;
  normalizedWidth: number;
  dispose: () => void;
}

const cachedTemplates: Partial<Record<PlayerModelKind, THREE.Group>> = {};
const pendingLoads: Partial<Record<PlayerModelKind, Promise<THREE.Group>>> = {};

/**
 * Loads and caches either the custom Bugatti EB110 Super Sport .glb or the official Ferrari 458 .glb
 * via GLTFLoader (with DRACOLoader enabled for compressed geometry).
 * Never falls back to a procedural box car.
 */
export function loadCarModelTemplate(
  kind: PlayerModelKind,
  onProgress?: (pct: number) => void
): Promise<THREE.Group> {
  const cached = cachedTemplates[kind];
  if (cached) {
    onProgress?.(100);
    return Promise.resolve(cached);
  }
  const existing = pendingLoads[kind];
  if (existing) {
    return existing;
  }

  const url = kind === 'ferrari' ? FERRARI_GLB_URL : BUGATTI_GLB_URL;

  const promise = new Promise<THREE.Group>((resolve, reject) => {
    const dracoLoader = new DRACOLoader();
    dracoLoader.setDecoderPath(DRACO_DECODER_PATH);

    const gltfLoader = new GLTFLoader();
    gltfLoader.setDRACOLoader(dracoLoader);

    gltfLoader.load(
      url,
      (gltf) => {
        cachedTemplates[kind] = gltf.scene;
        delete pendingLoads[kind];
        onProgress?.(100);
        dracoLoader.dispose();
        resolve(gltf.scene);
      },
      (xhr) => {
        if (xhr.lengthComputable && xhr.total > 0) {
          onProgress?.(Math.min(99, Math.round((xhr.loaded / xhr.total) * 100)));
        }
      },
      (err) => {
        delete pendingLoads[kind];
        dracoLoader.dispose();
        const label = getPlayerModelLabel(kind);
        reject(err instanceof Error ? err : new Error(`Failed to load ${label} .glb model`));
      }
    );
  });

  pendingLoads[kind] = promise;
  return promise;
}

function getMaterialsArray(obj: THREE.Mesh): THREE.Material[] {
  if (!obj.material) return [];
  return Array.isArray(obj.material) ? obj.material : [obj.material];
}

function matchesHiddenName(rawName: string): boolean {
  const lower = (rawName || '').trim().toLowerCase();
  if (!lower) return false;
  if (BUGATTI_HIDDEN_EXACT.has(lower)) return true;
  for (const sub of BUGATTI_HIDDEN_SUBSTRINGS) {
    if (lower.includes(sub)) return true;
  }
  return false;
}

function isNamedBugattiShowroomMesh(mesh: THREE.Mesh): boolean {
  if (matchesHiddenName(mesh.name)) return true;
  if (mesh.parent && matchesHiddenName(mesh.parent.name)) return true;
  const mats = getMaterialsArray(mesh);
  for (const mat of mats) {
    if (matchesHiddenName(mat.name)) return true;
  }
  return false;
}

function getMeshWorldBox(mesh: THREE.Mesh, out: THREE.Box3): boolean {
  if (!mesh.geometry) return false;
  if (!mesh.geometry.boundingBox) {
    mesh.geometry.computeBoundingBox();
  }
  if (!mesh.geometry.boundingBox) return false;
  out.copy(mesh.geometry.boundingBox).applyMatrix4(mesh.matrixWorld);
  return !out.isEmpty();
}

/**
 * Computes a world-space THREE.Box3 strictly across visible, remaining car meshes
 * (ignoring hidden/removed showroom floors, carpets, car shadows, and signs).
 */
function computeVisibleBox(root: THREE.Object3D): THREE.Box3 {
  root.updateMatrixWorld(true);
  const box = new THREE.Box3();
  const tempBox = new THREE.Box3();

  const isEffectivelyVisible = (obj: THREE.Object3D): boolean => {
    let cur: THREE.Object3D | null = obj;
    while (cur) {
      if (!cur.visible) return false;
      cur = cur.parent;
    }
    return true;
  };

  root.traverse((obj) => {
    if (obj instanceof THREE.Mesh && isEffectivelyVisible(obj)) {
      if (getMeshWorldBox(obj, tempBox)) {
        box.union(tempBox);
      }
    }
  });

  return box;
}

/**
 * Creates an empty anchor rig (contact shadow decal, nitro flames, optional night headlights)
 * with ZERO car geometry. Real .glb car models are attached via `attachCarModelToRig()`.
 */
export function createEmptyCarRig(
  paint: PaintSwatch,
  shadowTexture: THREE.Texture,
  options?: { isNight?: boolean; isOpponent?: boolean }
): SupercarRig {
  const isNight = Boolean(options?.isNight);
  const isOpponent = Boolean(options?.isOpponent);
  const root = new THREE.Group();
  const chassis = new THREE.Group();
  root.add(chassis);

  const disposables: Array<{ dispose: () => void }> = [];
  const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
    disposables.push(g);
    return g;
  };
  const trackMat = <T extends THREE.Material>(m: T): T => {
    disposables.push(m);
    return m;
  };

  const bodyPaintMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: new THREE.Color(paint.hex),
      metalness: isOpponent ? 0.9 : 0.85,
      roughness: 0.22,
      clearcoat: 1.0,
      clearcoatRoughness: 0.1,
      envMapIntensity: isOpponent ? 1.4 : 0.55,
    })
  );

  const tailLightMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xdc2626,
      emissive: 0xef4444,
      emissiveIntensity: isNight ? 2.4 : 1.1,
      roughness: 0.16,
    })
  );

  const nitroFlames: THREE.Mesh[] = [];
  const headlightBeams: THREE.SpotLight[] = [];

  if (!isOpponent) {
    const flameOuterMat = trackMat(
      new THREE.MeshBasicMaterial({
        color: 0x38bdf8,
        transparent: true,
        opacity: 0.88,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    const flameCoreMat = trackMat(
      new THREE.MeshBasicMaterial({
        color: 0xfb923c,
        transparent: true,
        opacity: 0.96,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    const flameGeo = trackGeo(new THREE.ConeGeometry(0.13, 1.28, 10));
    flameGeo.rotateX(Math.PI / 2);
    flameGeo.translate(0, 0, 0.64);
    const coreGeo = trackGeo(new THREE.ConeGeometry(0.075, 0.78, 8));
    coreGeo.rotateX(Math.PI / 2);
    coreGeo.translate(0, 0, 0.39);

    for (const fx of [-0.26, 0.26]) {
      const flame = new THREE.Mesh(flameGeo, flameOuterMat);
      flame.position.set(fx, 0.36, 2.5);
      const core = new THREE.Mesh(coreGeo, flameCoreMat);
      flame.add(core);
      flame.visible = false;
      chassis.add(flame);
      nitroFlames.push(flame);
    }

    if (isNight) {
      const beam = new THREE.SpotLight(0xe0f2fe, 6.2, 64, Math.PI / 5.2, 0.55, 1.25);
      beam.position.set(0, 0.78, -2.2);
      const target = new THREE.Object3D();
      target.position.set(0, 0.05, -28);
      root.add(target);
      beam.target = target;
      root.add(beam);
      headlightBeams.push(beam);
    }
  }

  const shadowGeo = trackGeo(new THREE.PlaneGeometry(3.0, 5.8));
  shadowGeo.rotateX(-Math.PI / 2);
  const shadowMat = trackMat(
    new THREE.MeshBasicMaterial({
      map: shadowTexture,
      transparent: true,
      opacity: isNight ? 0.6 : 0.5,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    })
  );
  const shadowPlane = new THREE.Mesh(shadowGeo, shadowMat);
  shadowPlane.position.y = 0.025;
  root.add(shadowPlane);

  return {
    root,
    bodyPaintMat,
    paintMaterials: [bodyPaintMat],
    tailLightMat,
    wheels: [],
    frontSteerPivots: [],
    nitroFlames,
    headlightBeams,
    chassis,
    shadowPlane,
    modelLoaded: false,
    attachedKind: null,
    normalizedWidth: RACE_CAR_WIDTH,
    dispose: () => {
      disposables.forEach((d) => d.dispose());
    },
  };
}

/**
 * Updates the active car's paint color while preserving high-gloss metallic reflections.
 */
export function applyPaintToRig(rig: SupercarRig, paint: PaintSwatch): void {
  const color = new THREE.Color(paint.hex);
  const envIntensity = rig.attachedKind === 'bugatti' ? 0.55 : 1.4;
  rig.bodyPaintMat.color.copy(color);
  rig.bodyPaintMat.metalness = rig.attachedKind === 'bugatti' ? 0.85 : 0.9;
  rig.bodyPaintMat.roughness = 0.22;
  rig.bodyPaintMat.clearcoat = 1.0;
  rig.bodyPaintMat.envMapIntensity = envIntensity;

  for (const mat of rig.paintMaterials) {
    mat.color.copy(color);
    if ('metalness' in mat && rig.attachedKind === 'bugatti') {
      mat.metalness = 0.85;
    }
    if ('roughness' in mat) {
      mat.roughness = 0.22;
    }
    mat.envMapIntensity = envIntensity;
    mat.needsUpdate = true;
  }
}

/**
 * Scales the attached .glb car cleanly around Y = 0 so its tires stay flush on the road
 * (e.g., 2.4 units wide on the race track, 2.8 units wide on the Home/Garage showroom).
 */
export function setRigTargetWidth(rig: SupercarRig, targetWidth: number): void {
  const wrapper = rig.chassis.getObjectByName('glb_car_wrapper');
  if (!wrapper || !rig.normalizedWidth) return;
  const factor = targetWidth / rig.normalizedWidth;
  wrapper.scale.setScalar(factor);
  rig.shadowPlane.scale.setScalar(factor);
}

/**
 * Clones the loaded Bugatti EB110 Super Sport .glb into the player rig:
 * 1. Removes ALL showroom floor, red_carpet, glas_sign, w_s_sign, supportlogo, carshadow,
 *    and any flat horizontal planes wider than the car body BEFORE computing THREE.Box3.
 * 2. Also strips detached floating signs far outside the car body bounds.
 * 3. Recomputes THREE.Box3 from ONLY the car body and wheels.
 * 4. Scales to exact targetWidth (2.4 on track / 2.8 in showroom) with tires flush at Y = 0.
 * 5. Boosts envMapIntensity on Bugatti_EB110SS_By_Alex_Ka paint & keeps windoFS / windoR glossy glass.
 */
function attachBugattiModel(
  rig: SupercarRig,
  templateScene: THREE.Group,
  options?: { castShadows?: boolean; applyCustomPaint?: boolean; targetWidth?: number }
): () => void {
  const castShadows = options?.castShadows !== false;
  const targetWidth = options?.targetWidth ?? RACE_CAR_WIDTH;

  const wrapper = new THREE.Group();
  wrapper.name = 'glb_car_wrapper';

  const model = templateScene.clone(true);
  wrapper.add(model);

  const instanceMaterials: THREE.Material[] = [];
  const bugattiPaintMats: Array<THREE.MeshStandardMaterial | THREE.MeshPhysicalMaterial> = [];
  const toRemove: THREE.Object3D[] = [];
  const bodyRefBox = new THREE.Box3();
  const tempBox = new THREE.Box3();
  const tempSize = new THREE.Vector3();
  let hasBodyRef = false;

  model.updateMatrixWorld(true);

  // PASS 1: Remove/hide named showroom props AND any completely flat decal planes
  // (local height < 0.05) OR transparent / alphaTest > 0 meshes (EXCEPT windoFS and windoR windows!)
  const localSize = new THREE.Vector3();
  model.traverse((obj) => {
    if (!(obj instanceof THREE.Mesh)) return;
    if (isNamedBugattiShowroomMesh(obj)) {
      obj.visible = false;
      obj.castShadow = false;
      obj.receiveShadow = false;
      toRemove.push(obj);
      return;
    }

    const mats = getMaterialsArray(obj);
    const isCarWindow = mats.some((m) => {
      const mName = (m.name || '').trim().toLowerCase();
      return mName === 'windofs' || mName === 'windor' || mName.includes('windofs') || mName.includes('windor');
    });

    if (!isCarWindow) {
      let isFlatLocal = false;
      if (obj.geometry) {
        obj.geometry.computeBoundingBox();
        if (obj.geometry.boundingBox) {
          obj.geometry.boundingBox.getSize(localSize);
          isFlatLocal = localSize.y < 0.05;
        }
      }
      const isTransparentOrCutout = mats.some((m) => m.transparent === true || m.alphaTest > 0);
      if (isFlatLocal || isTransparentOrCutout) {
        obj.visible = false;
        obj.castShadow = false;
        obj.receiveShadow = false;
        toRemove.push(obj);
        return;
      }
    }

    for (const rawMat of mats) {
      const mName = (rawMat.name || '').trim().toLowerCase();
      if (mName.includes('bugatti_eb110ss_by_alex_ka')) {
        if (getMeshWorldBox(obj, tempBox)) {
          bodyRefBox.union(tempBox);
          hasBodyRef = true;
        }
      }
    }
  });

  // Remove named showroom props immediately
  for (const prop of toRemove) {
    prop.parent?.remove(prop);
  }
  toRemove.length = 0;

  // Fallback reference box if body material name differed: use median horizontal mesh dimension
  if (!hasBodyRef) {
    const spans: number[] = [];
    model.traverse((obj) => {
      if (!(obj instanceof THREE.Mesh) || !obj.visible) return;
      if (getMeshWorldBox(obj, tempBox)) {
        tempBox.getSize(tempSize);
        const h = Math.max(tempSize.x, tempSize.z);
        if (h > 0.05) spans.push(h);
      }
    });
    if (spans.length > 0) {
      spans.sort((a, b) => a - b);
      const refSpan = spans[Math.floor(spans.length * 0.85)];
      bodyRefBox.set(
        new THREE.Vector3(-refSpan * 0.5, 0, -refSpan * 0.5),
        new THREE.Vector3(refSpan * 0.5, refSpan * 0.4, refSpan * 0.5)
      );
      hasBodyRef = true;
    }
  }

  // PASS 2: Remove any flat horizontal plane wider than the car body AND detached floating signs
  if (hasBodyRef) {
    const bodySize = new THREE.Vector3();
    const bodyCenter = new THREE.Vector3();
    bodyRefBox.getSize(bodySize);
    bodyRefBox.getCenter(bodyCenter);
    const maxBodySpan = Math.max(bodySize.x, bodySize.z);
    const minBodySpan = Math.min(bodySize.x, bodySize.z);
    const meshCenter = new THREE.Vector3();

    model.traverse((obj) => {
      if (!(obj instanceof THREE.Mesh) || !obj.visible) return;
      if (!getMeshWorldBox(obj, tempBox)) return;
      tempBox.getSize(tempSize);
      tempBox.getCenter(meshCenter);

      const horizMax = Math.max(tempSize.x, tempSize.z);
      const horizMin = Math.min(tempSize.x, tempSize.z);
      const isFlatHorizontal = tempSize.y < Math.max(horizMax * 0.08, 0.05);
      const widerThanCar = horizMax > maxBodySpan * 1.1 || horizMin > minBodySpan * 1.35;

      // Also catch floating showroom sign boards detached far outside the car body
      const dx = Math.abs(meshCenter.x - bodyCenter.x);
      const dz = Math.abs(meshCenter.z - bodyCenter.z);
      const outsideCar = dx > maxBodySpan * 0.72 || dz > maxBodySpan * 0.72;

      if ((isFlatHorizontal && widerThanCar) || outsideCar) {
        obj.visible = false;
        toRemove.push(obj);
      }
    });

    for (const prop of toRemove) {
      prop.parent?.remove(prop);
    }
  }

  // PASS 3: Enhance Bugatti metallic paint & semi-transparent windoFS/windoR glass
  model.traverse((obj) => {
    if (!(obj instanceof THREE.Mesh) || !obj.visible) return;
    obj.castShadow = castShadows;
    obj.receiveShadow = true;

    const mats = getMaterialsArray(obj);
    const updatedMats = mats.map((rawMat) => {
      const mName = (rawMat.name || '').trim().toLowerCase();

      if (mName.includes('bugatti_eb110ss_by_alex_ka')) {
        const cloned = rawMat.clone() as THREE.MeshStandardMaterial | THREE.MeshPhysicalMaterial;
        cloned.envMapIntensity = 0.55;
        if ('metalness' in cloned) {
          cloned.metalness = 0.85;
        }
        if ('roughness' in cloned) {
          cloned.roughness = 0.22;
        }
        if (cloned instanceof THREE.MeshPhysicalMaterial) {
          cloned.clearcoat = 1.0;
          cloned.clearcoatRoughness = 0.1;
        }
        if (options?.applyCustomPaint) {
          cloned.color.copy(rig.bodyPaintMat.color);
        } else {
          // Deep metallic Bugatti Blue (#1e40af) for crisp body lines & zero white glare
          cloned.color.set('#1e40af');
        }
        instanceMaterials.push(cloned);
        bugattiPaintMats.push(cloned);
        return cloned;
      }

      if (
        mName === 'windofs' ||
        mName === 'windor' ||
        mName.includes('windofs') ||
        mName.includes('windor')
      ) {
        const baseColor =
          rawMat instanceof THREE.MeshStandardMaterial || rawMat instanceof THREE.MeshPhysicalMaterial
            ? rawMat.color.clone()
            : new THREE.Color(0x0b1220);
        const glass = new THREE.MeshPhysicalMaterial({
          name: rawMat.name,
          color: baseColor.multiplyScalar(0.45),
          metalness: 0.25,
          roughness: 0.06,
          clearcoat: 1.0,
          clearcoatRoughness: 0.04,
          envMapIntensity: 1.9,
          transparent: true,
          opacity: 0.5,
          depthWrite: false,
        });
        instanceMaterials.push(glass);
        return glass;
      }

      return rawMat;
    });

    obj.material = Array.isArray(obj.material) ? updatedMats : updatedMats[0];
  });

  model.updateMatrixWorld(true);

  // Align car's long axis along Z before orientation flip check
  const initialBox = computeVisibleBox(model);
  const initialSize = new THREE.Vector3();
  initialBox.getSize(initialSize);
  if (initialSize.x > initialSize.z) {
    model.rotation.y += Math.PI / 2;
    model.updateMatrixWorld(true);
  }

  // Detect front bumper direction via windoFS (front side glass) vs windoR (rear glass)
  const frontWindowBox = new THREE.Box3();
  const rearWindowBox = new THREE.Box3();
  let hasFrontWindow = false;
  let hasRearWindow = false;

  model.traverse((obj) => {
    if (!(obj instanceof THREE.Mesh) || !obj.visible || !obj.geometry) return;
    const mats = getMaterialsArray(obj);
    for (const mat of mats) {
      const mName = (mat.name || '').trim().toLowerCase();
      if (mName === 'windofs' || mName.includes('windofs')) {
        if (getMeshWorldBox(obj, tempBox)) {
          frontWindowBox.union(tempBox);
          hasFrontWindow = true;
        }
      } else if (mName === 'windor' || mName.includes('windor')) {
        if (getMeshWorldBox(obj, tempBox)) {
          rearWindowBox.union(tempBox);
          hasRearWindow = true;
        }
      }
    }
  });

  if (hasFrontWindow && hasRearWindow) {
    const fCenter = new THREE.Vector3();
    const rCenter = new THREE.Vector3();
    frontWindowBox.getCenter(fCenter);
    rearWindowBox.getCenter(rCenter);
    if (fCenter.z > rCenter.z) {
      model.rotation.y += Math.PI;
      model.updateMatrixWorld(true);
    }
  } else {
    model.rotation.y += Math.PI;
    model.updateMatrixWorld(true);
  }

  // Recompute bounding box using ONLY visible car meshes, match Ferrari lane width exactly
  const BUGATTI_SCALE_BOOST = 1.35 * 0.72 * 1.25 * 0.68;
  const orientedBox = computeVisibleBox(model);
  const orientedSize = new THREE.Vector3();
  orientedBox.getSize(orientedSize);
  const rawWidth = Math.max(orientedSize.x, 0.001);
  model.scale.setScalar((RACE_CAR_WIDTH / rawWidth) * BUGATTI_SCALE_BOOST);
  model.updateMatrixWorld(true);

  // Center on X/Z and place tires strictly flush at Y = 0
  const scaledBox = computeVisibleBox(model);
  const scaledCenter = new THREE.Vector3();
  scaledBox.getCenter(scaledCenter);
  model.position.x -= scaledCenter.x;
  model.position.z -= scaledCenter.z;
  model.position.y -= scaledBox.min.y;
  model.updateMatrixWorld(true);

  // Update nitro flame positions cleanly behind the Bugatti rear bumper
  const rearZ = scaledBox.max.z - scaledCenter.z + 0.06;
  rig.nitroFlames.forEach((flame, idx) => {
    flame.position.set(idx === 0 ? -0.26 : 0.26, 0.36, rearZ);
  });

  // Collect any separately named wheel nodes so they spin when driving
  const foundWheels: THREE.Object3D[] = [];
  model.traverse((obj) => {
    if (!obj.visible || obj === model) return;
    const n = (obj.name || '').toLowerCase();
    if (
      n.startsWith('wheel_') ||
      n === 'wheel_fl' ||
      n === 'wheel_fr' ||
      n === 'wheel_rl' ||
      n === 'wheel_rr'
    ) {
      foundWheels.push(obj);
    }
  });

  rig.wheels = foundWheels;
  rig.frontSteerPivots = [];
  rig.paintMaterials = bugattiPaintMats.length > 0 ? bugattiPaintMats : [rig.bodyPaintMat];
  rig.normalizedWidth = RACE_CAR_WIDTH;

  rig.chassis.add(wrapper);
  rig.modelLoaded = true;
  rig.attachedKind = 'bugatti';

  // Apply requested width (2.8 in Home/Garage showroom, 2.4 on race track)
  setRigTargetWidth(rig, targetWidth);

  return () => {
    instanceMaterials.forEach((m) => m.dispose());
  };
}

/**
 * Clones the official Ferrari 458 .glb into either a player rig or an AI opponent/traffic rig:
 * - Scales by exact width = RACE_CAR_WIDTH (2.4 units) so every car matches on the road.
 * - Applies glossy clearcoat metallic paint to `body`, chrome to `rim_*`, dark tinted glass to `glass`.
 * - Wraps front wheels (`wheel_fl`, `wheel_fr`) in steering pivots and spins all 4 real wheels.
 */
function attachFerrariModel(
  rig: SupercarRig,
  templateScene: THREE.Group,
  options?: { castShadows?: boolean; targetWidth?: number }
): () => void {
  const castShadows = options?.castShadows !== false;
  const targetWidth = options?.targetWidth ?? RACE_CAR_WIDTH;

  const wrapper = new THREE.Group();
  wrapper.name = 'glb_car_wrapper';

  const model = templateScene.clone(true);
  wrapper.add(model);

  const chromeRimMat = new THREE.MeshStandardMaterial({
    color: 0xe5e7eb,
    metalness: 1.0,
    roughness: 0.12,
    envMapIntensity: 1.9,
  });

  const tintedGlassMat = new THREE.MeshPhysicalMaterial({
    color: 0x0b1220,
    metalness: 0.2,
    roughness: 0.06,
    clearcoat: 1.0,
    clearcoatRoughness: 0.04,
    envMapIntensity: 1.8,
    transparent: true,
    opacity: 0.62,
  });

  const targetWheelNames = ['wheel_fl', 'wheel_fr', 'wheel_rl', 'wheel_rr'];
  const targetRimNames = ['rim_fl', 'rim_fr', 'rim_rl', 'rim_rr'];
  const foundWheels = new Map<string, THREE.Object3D>();

  model.traverse((obj) => {
    const lowerName = (obj.name || '').toLowerCase();

    if (obj instanceof THREE.Mesh) {
      obj.castShadow = castShadows;
      obj.receiveShadow = true;

      if (lowerName === 'body' || lowerName.includes('car_body')) {
        obj.material = rig.bodyPaintMat;
      } else if (targetRimNames.includes(lowerName)) {
        obj.material = chromeRimMat;
      } else if (lowerName === 'glass' || lowerName.includes('window')) {
        obj.material = tintedGlassMat;
      }
    }

    if (targetWheelNames.includes(lowerName) && !foundWheels.has(lowerName)) {
      foundWheels.set(lowerName, obj);
    }
  });

  // Normalize exact width = 2.4 units so every Ferrari matches the Bugatti on the road
  const rawBox = new THREE.Box3().setFromObject(model);
  const rawSize = new THREE.Vector3();
  rawBox.getSize(rawSize);
  const rawWidth = Math.max(Math.min(rawSize.x, rawSize.z), 0.001);
  model.scale.setScalar(RACE_CAR_WIDTH / rawWidth);
  model.updateMatrixWorld(true);

  const scaledBox = new THREE.Box3().setFromObject(model);
  const scaledCenter = new THREE.Vector3();
  scaledBox.getCenter(scaledCenter);
  model.position.x -= scaledCenter.x;
  model.position.z -= scaledCenter.z;
  model.position.y -= scaledBox.min.y;
  model.updateMatrixWorld(true);

  const wheelMeshes: THREE.Object3D[] = [];
  const frontSteerPivots: THREE.Group[] = [];
  for (const wName of targetWheelNames) {
    const wObj = foundWheels.get(wName);
    if (!wObj) continue;

    const isFront = wName === 'wheel_fl' || wName === 'wheel_fr';
    if (isFront && wObj.parent) {
      const pivot = new THREE.Group();
      pivot.position.copy(wObj.position);
      wObj.parent.add(pivot);
      wObj.position.set(0, 0, 0);
      pivot.add(wObj);
      frontSteerPivots.push(pivot);
    }
    wheelMeshes.push(wObj);
  }

  rig.wheels = wheelMeshes;
  rig.frontSteerPivots = frontSteerPivots;
  rig.paintMaterials = [rig.bodyPaintMat];
  rig.normalizedWidth = RACE_CAR_WIDTH;

  const rearZ = scaledBox.max.z - scaledCenter.z + 0.06;
  rig.nitroFlames.forEach((flame, idx) => {
    flame.position.set(idx === 0 ? -0.26 : 0.26, 0.36, rearZ);
  });

  rig.chassis.add(wrapper);
  rig.modelLoaded = true;
  rig.attachedKind = 'ferrari';

  setRigTargetWidth(rig, targetWidth);

  return () => {
    chromeRimMat.dispose();
    tintedGlassMat.dispose();
  };
}

const instanceCleanups = new WeakMap<SupercarRig, () => void>();

export function attachCarModelToRig(
  rig: SupercarRig,
  kind: PlayerModelKind,
  templateScene: THREE.Group,
  options?: { castShadows?: boolean; applyCustomPaint?: boolean; targetWidth?: number }
): void {
  const existing = rig.chassis.getObjectByName('glb_car_wrapper');
  if (existing) {
    rig.chassis.remove(existing);
  }
  const prevCleanup = instanceCleanups.get(rig);
  if (prevCleanup) {
    prevCleanup();
    instanceCleanups.delete(rig);
  }

  const cleanup =
    kind === 'ferrari'
      ? attachFerrariModel(rig, templateScene, options)
      : attachBugattiModel(rig, templateScene, options);

  instanceCleanups.set(rig, cleanup);

  const prevDispose = rig.dispose;
  rig.dispose = () => {
    const activeCleanup = instanceCleanups.get(rig);
    if (activeCleanup) {
      activeCleanup();
      instanceCleanups.delete(rig);
    }
    prevDispose();
  };
}
