import * as THREE from 'three';
import { DecalGeometry } from 'three/addons/geometries/DecalGeometry.js';
import {
  CarCustomization,
  CarId,
  PAINT_FINISHES,
  PaintSwatch,
  RIM_FINISHES,
} from './types';
import {
  createBadgeDecalTexture,
  createLiveryTextures,
  createUnderglowTexture,
  LiveryTextures,
} from './livery';
import {
  assetManager,
  DRACO_DECODER_URL,
  VEHICLE_URLS,
} from './AssetManager';

export type PlayerModelKind = 'bugatti' | 'ferrari';

export const BUGATTI_GLB_URL = VEHICLE_URLS.bugatti[0];
export const FERRARI_GLB_URL = VEHICLE_URLS.ferrari[0];
export const DRACO_DECODER_PATH = DRACO_DECODER_URL;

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
  rimMaterials: THREE.MeshStandardMaterial[];
  tailLightMat: THREE.MeshStandardMaterial;
  wheels: THREE.Object3D[];
  frontSteerPivots: THREE.Group[];
  steeringWheelMesh: THREE.Object3D | null;
  steeringRestQuat: THREE.Quaternion | null;
  discreteLeftDoorMesh: THREE.Object3D | null;
  leftDoorPivot: THREE.Group | null;
  nitroFlames: THREE.Mesh[];
  headlightBeams: THREE.SpotLight[];
  underglowPlane: THREE.Mesh | null;
  underglowLight: THREE.PointLight | null;
  spoilerGroup: THREE.Group | null;
  roofScoopGroup: THREE.Group | null;
  primaryBodyMesh: THREE.Mesh | null;
  decalGroup: THREE.Group;
  carLocalBounds: THREE.Box3;
  activeLivery: LiveryTextures | null;
  activeBadgeTex: THREE.CanvasTexture | null;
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

  const urls = kind === 'ferrari' ? VEHICLE_URLS.ferrari : VEHICLE_URLS.bugatti;
  const promise = assetManager
    .loadGltfWithFallback(urls, onProgress)
    .then((gltf) => {
      cachedTemplates[kind] = gltf.scene;
      delete pendingLoads[kind];
      onProgress?.(100);
      return gltf.scene;
    })
    .catch((err) => {
      delete pendingLoads[kind];
      const label = getPlayerModelLabel(kind);
      throw err instanceof Error ? err : new Error(`Failed to load ${label} .glb model`);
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
      metalness: 0.85,
      roughness: 0.22,
      clearcoat: 0.9,
      clearcoatRoughness: 0.1,
      envMapIntensity: isOpponent ? 0.65 : 0.68,
    })
  );

  const tailLightMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xdc2626,
      emissive: 0xdc2626,
      emissiveIntensity: isNight ? 1.45 : 0.85,
      roughness: 0.2,
    })
  );

  const nitroFlames: THREE.Mesh[] = [];
  const headlightBeams: THREE.SpotLight[] = [];

  if (!isOpponent) {
    const flameOuterMat = trackMat(
      new THREE.MeshBasicMaterial({
        color: 0x38bdf8,
        transparent: true,
        opacity: 0.72,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    const flameCoreMat = trackMat(
      new THREE.MeshBasicMaterial({
        color: 0xf8fafc,
        transparent: true,
        opacity: 0.92,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    const flameGeo = trackGeo(new THREE.ConeGeometry(0.095, 0.92, 10));
    flameGeo.rotateX(Math.PI / 2);
    flameGeo.translate(0, 0, 0.46);
    const coreGeo = trackGeo(new THREE.ConeGeometry(0.048, 0.52, 8));
    coreGeo.rotateX(Math.PI / 2);
    coreGeo.translate(0, 0, 0.26);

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

  // Neon underglow emissive ground plane + subtle PointLight for player cars
  let underglowPlane: THREE.Mesh | null = null;
  let underglowLight: THREE.PointLight | null = null;
  if (!isOpponent) {
    const glowTex = createUnderglowTexture();
    disposables.push(glowTex);
    const glowGeo = trackGeo(new THREE.PlaneGeometry(3.4, 6.1));
    glowGeo.rotateX(-Math.PI / 2);
    const glowMat = trackMat(
      new THREE.MeshBasicMaterial({
        map: glowTex,
        color: 0x22d3ee,
        transparent: true,
        opacity: 0.72,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    underglowPlane = new THREE.Mesh(glowGeo, glowMat);
    underglowPlane.position.y = 0.038;
    underglowPlane.visible = false;
    root.add(underglowPlane);

    underglowLight = new THREE.PointLight(0x22d3ee, 2.2, 7.5);
    underglowLight.position.set(0, 0.32, 0);
    underglowLight.visible = false;
    root.add(underglowLight);
  }

  const decalGroup = new THREE.Group();
  decalGroup.name = 'custom_decal_group';
  chassis.add(decalGroup);

  const rig: SupercarRig = {
    root,
    bodyPaintMat,
    paintMaterials: [bodyPaintMat],
    rimMaterials: [],
    tailLightMat,
    wheels: [],
    frontSteerPivots: [],
    steeringWheelMesh: null,
    steeringRestQuat: null,
    discreteLeftDoorMesh: null,
    leftDoorPivot: null,
    nitroFlames,
    headlightBeams,
    underglowPlane,
    underglowLight,
    spoilerGroup: null,
    roofScoopGroup: null,
    primaryBodyMesh: null,
    decalGroup,
    carLocalBounds: new THREE.Box3(),
    activeLivery: null,
    activeBadgeTex: null,
    chassis,
    shadowPlane,
    modelLoaded: false,
    attachedKind: null,
    normalizedWidth: RACE_CAR_WIDTH,
    dispose: () => {
      rig.activeLivery?.dispose();
      rig.activeBadgeTex?.dispose();
      clearDecalGroup(rig);
      disposables.forEach((d) => d.dispose());
    },
  };
  return rig;
}

function clearDecalGroup(rig: SupercarRig): void {
  while (rig.decalGroup.children.length > 0) {
    const child = rig.decalGroup.children[0];
    rig.decalGroup.remove(child);
    if (child instanceof THREE.Mesh) {
      child.geometry.dispose();
      if (Array.isArray(child.material)) {
        child.material.forEach((m) => m.dispose());
      } else {
        child.material.dispose();
      }
    }
  }
}

/**
 * Builds sleek toggleable Rear Spoiler / GT Wing and Roof Scoop aligned precisely
 * to the loaded car's bounding-box roof and trunk coordinates.
 */
function createVisualModMeshes(
  bounds: THREE.Box3,
  centerOffset: THREE.Vector3
): { spoilerGroup: THREE.Group; roofScoopGroup: THREE.Group; dispose: () => void } {
  const localDisposables: Array<{ dispose: () => void }> = [];
  const t = <T extends { dispose: () => void }>(x: T): T => {
    localDisposables.push(x);
    return x;
  };

  const size = new THREE.Vector3();
  bounds.getSize(size);
  const w = Math.max(size.x, 1.8);
  const h = Math.max(size.y, 1.0);
  const maxZ = bounds.max.z - centerOffset.z;
  const minZ = bounds.min.z - centerOffset.z;
  const topY = bounds.max.y - centerOffset.y + bounds.getCenter(new THREE.Vector3()).y;

  const carbonMat = t(new THREE.MeshStandardMaterial({ color: 0x111318, metalness: 0.45, roughness: 0.32 }));
  const aluMat = t(new THREE.MeshStandardMaterial({ color: 0x475569, metalness: 0.9, roughness: 0.25 }));
  const inletMat = t(new THREE.MeshBasicMaterial({ color: 0x05070a }));

  // GT Wing / Rear Spoiler positioned cleanly over the rear decklid
  const spoilerGroup = new THREE.Group();
  spoilerGroup.name = 'custom_gt_spoiler';
  const trunkY = h * 0.68;
  const wingY = Math.min(h * 0.98, trunkY + 0.34);
  const wingZ = maxZ - 0.36;

  const blade = new THREE.Mesh(t(new THREE.BoxGeometry(w * 0.92, 0.055, 0.38)), carbonMat);
  blade.position.set(0, wingY, wingZ);
  blade.rotation.x = 0.12;
  blade.castShadow = true;
  spoilerGroup.add(blade);

  const endplateGeo = t(new THREE.BoxGeometry(0.04, 0.26, 0.46));
  for (const side of [-1, 1]) {
    const ep = new THREE.Mesh(endplateGeo, carbonMat);
    ep.position.set(side * (w * 0.46), wingY - 0.02, wingZ);
    ep.rotation.x = 0.08;
    ep.castShadow = true;
    spoilerGroup.add(ep);

    const strut = new THREE.Mesh(t(new THREE.BoxGeometry(0.05, 0.36, 0.18)), aluMat);
    strut.position.set(side * (w * 0.22), wingY - 0.18, wingZ - 0.04);
    strut.rotation.x = -0.22;
    spoilerGroup.add(strut);
  }
  spoilerGroup.visible = false;

  // Aerodynamic Roof Scoop mounted flush on the roof centerline
  const roofScoopGroup = new THREE.Group();
  roofScoopGroup.name = 'custom_roof_scoop';
  const roofY = Math.min(topY, h) - 0.02;
  const roofZ = THREE.MathUtils.lerp(minZ, maxZ, 0.46);

  const scoopBody = new THREE.Mesh(t(new THREE.BoxGeometry(0.38, 0.16, 0.72)), carbonMat);
  scoopBody.position.set(0, roofY + 0.06, roofZ);
  scoopBody.castShadow = true;
  roofScoopGroup.add(scoopBody);

  const scoopCap = new THREE.Mesh(t(new THREE.BoxGeometry(0.34, 0.08, 0.36)), carbonMat);
  scoopCap.position.set(0, roofY + 0.12, roofZ - 0.18);
  roofScoopGroup.add(scoopCap);

  const inlet = new THREE.Mesh(t(new THREE.PlaneGeometry(0.28, 0.11)), inletMat);
  inlet.position.set(0, roofY + 0.075, roofZ - 0.365);
  inlet.rotation.y = Math.PI;
  roofScoopGroup.add(inlet);
  roofScoopGroup.visible = false;

  return {
    spoilerGroup,
    roofScoopGroup,
    dispose: () => localDisposables.forEach((d) => d.dispose()),
  };
}

/**
 * Physically detaches the driver-side door triangles from fused supercar body/glass/trim
 * meshes and attaches them to a front A-pillar `leftDoorPivot` group (`rotation.y = -1.05`
 * swings the door wide open outward to `-X`).
 * Leaves a real open doorway into the cockpit while keeping paint color & clearcoat synced!
 */
function createHingedLeftDoor(
  wrapper: THREE.Group,
  model: THREE.Object3D,
  bounds: THREE.Box3,
  centerOffset: THREE.Vector3,
  rig: SupercarRig,
  doorPaintMats: Array<THREE.MeshStandardMaterial | THREE.MeshPhysicalMaterial>
): { pivot: THREE.Group; dispose: () => void } {
  const localDisposables: Array<{ dispose: () => void }> = [];
  wrapper.updateMatrixWorld(true);

  const size = new THREE.Vector3();
  bounds.getSize(size);
  const minZDoor = -size.z * 0.16;
  const maxZDoor = size.z * 0.14;
  const minYDoor = size.y * 0.16;
  const maxYDoor = size.y * 0.72;
  const minXDoor = -size.x * 0.56;
  // Tightened outward (≈ -0.77 on a 2.4m-wide car) to exclude interior spikes & seat bolsters
  const maxXDoor = -size.x * 0.32;

  // Front A-pillar hinge anchored so negative Y rotation (-60°) swings outward to -X
  const hingePos = new THREE.Vector3(-size.x * 0.43, size.y * 0.40, minZDoor);

  const pivot = new THREE.Group();
  pivot.name = 'leftDoorPivot';
  pivot.position.copy(hingePos);
  wrapper.add(pivot);

  const invWrapper = new THREE.Matrix4().copy(wrapper.matrixWorld).invert();
  const invWrapperNorm = new THREE.Matrix3();
  const meshToWrapper = new THREE.Matrix4();
  const meshToPivot = new THREE.Matrix4();

  const va = new THREE.Vector3();
  const vb = new THREE.Vector3();
  const vc = new THREE.Vector3();
  const na = new THREE.Vector3();
  const nb = new THREE.Vector3();
  const nc = new THREE.Vector3();

  let extractedDoorMeshCount = 0;

  // Collect candidate meshes first so we never mutate traversal order
  const candidates: THREE.Mesh[] = [];
  model.traverse((obj) => {
    if (!(obj instanceof THREE.Mesh) || !obj.visible || !obj.geometry) return;
    const ln = (obj.name || '').toLowerCase();
    // Skip wheels, tires, brakes, interior seats, lights
    if (
      ln.includes('wheel') ||
      ln.includes('tire') ||
      ln.includes('rim') ||
      ln.includes('brake') ||
      ln.includes('caliper') ||
      ln.includes('seat') ||
      ln.includes('steering') ||
      ln.includes('light') ||
      ln.includes('grill')
    ) {
      return;
    }
    candidates.push(obj);
  });

  // Shared cloned double-sided paint material synced with Garage paint customization
  const doorBodyPaintMat = rig.bodyPaintMat.clone();
  doorBodyPaintMat.side = THREE.DoubleSide;
  localDisposables.push(doorBodyPaintMat);
  doorPaintMats.push(doorBodyPaintMat);

  for (const mesh of candidates) {
    const geom = mesh.geometry as THREE.BufferGeometry;
    const posAttr = geom.getAttribute('position');
    if (!posAttr || posAttr.count < 3) continue;

    // Work on a cloned non-indexed copy so the cached GLB template is NEVER mutated
    const nonIdx = geom.index ? geom.toNonIndexed() : geom.clone();
    const p = nonIdx.getAttribute('position');
    const n = nonIdx.getAttribute('normal');
    const uv = nonIdx.getAttribute('uv');
    const uvCount = uv ? uv.itemSize : 0;

    meshToWrapper.multiplyMatrices(invWrapper, mesh.matrixWorld);
    meshToPivot.copy(meshToWrapper);
    // Shift vertices into hinge-local space (so door rotates around the A-pillar cleanly)
    const offsetMat = new THREE.Matrix4().makeTranslation(-hingePos.x, -hingePos.y, -hingePos.z);
    meshToPivot.premultiply(offsetMat);
    invWrapperNorm.getNormalMatrix(meshToPivot);

    const doorPos: number[] = [];
    const doorNorm: number[] = [];
    const doorUv: number[] = [];
    const bodyPos: number[] = [];
    const bodyNorm: number[] = [];
    const bodyUv: number[] = [];

    for (let i = 0; i < p.count; i += 3) {
      va.fromBufferAttribute(p, i).applyMatrix4(meshToWrapper);
      vb.fromBufferAttribute(p, i + 1).applyMatrix4(meshToWrapper);
      vc.fromBufferAttribute(p, i + 2).applyMatrix4(meshToWrapper);

      const cx = (va.x + vb.x + vc.x) / 3;
      const cy = (va.y + vb.y + vc.y) / 3;
      const cz = (va.z + vb.z + vc.z) / 3;

      const innerLimit = maxXDoor + 0.04;
      const inDoor =
        cx >= minXDoor &&
        cx <= maxXDoor &&
        va.x <= innerLimit &&
        vb.x <= innerLimit &&
        vc.x <= innerLimit &&
        cy >= minYDoor &&
        cy <= maxYDoor &&
        cz >= minZDoor &&
        cz <= maxZDoor;

      if (inDoor) {
        doorPos.push(
          va.x - hingePos.x, va.y - hingePos.y, va.z - hingePos.z,
          vb.x - hingePos.x, vb.y - hingePos.y, vb.z - hingePos.z,
          vc.x - hingePos.x, vc.y - hingePos.y, vc.z - hingePos.z
        );
        if (n) {
          na.fromBufferAttribute(n, i).applyMatrix3(invWrapperNorm).normalize();
          nb.fromBufferAttribute(n, i + 1).applyMatrix3(invWrapperNorm).normalize();
          nc.fromBufferAttribute(n, i + 2).applyMatrix3(invWrapperNorm).normalize();
          doorNorm.push(na.x, na.y, na.z, nb.x, nb.y, nb.z, nc.x, nc.y, nc.z);
        }
        if (uv && uvCount === 2) {
          doorUv.push(
            uv.getX(i), uv.getY(i),
            uv.getX(i + 1), uv.getY(i + 1),
            uv.getX(i + 2), uv.getY(i + 2)
          );
        }
      } else {
        for (let k = 0; k < 3; k++) {
          bodyPos.push(p.getX(i + k), p.getY(i + k), p.getZ(i + k));
          if (n) bodyNorm.push(n.getX(i + k), n.getY(i + k), n.getZ(i + k));
          if (uv && uvCount === 2) bodyUv.push(uv.getX(i + k), uv.getY(i + k));
        }
      }
    }

    // Only cut if at least 6 triangles belong to this driver-side door section
    if (doorPos.length >= 18) {
      const bodyGeo = new THREE.BufferGeometry();
      bodyGeo.setAttribute('position', new THREE.Float32BufferAttribute(bodyPos, 3));
      if (bodyNorm.length === bodyPos.length) {
        bodyGeo.setAttribute('normal', new THREE.Float32BufferAttribute(bodyNorm, 3));
      } else {
        bodyGeo.computeVertexNormals();
      }
      if (bodyUv.length > 0) {
        bodyGeo.setAttribute('uv', new THREE.Float32BufferAttribute(bodyUv, 2));
      }
      localDisposables.push(bodyGeo);
      mesh.geometry = bodyGeo;

      const doorGeo = new THREE.BufferGeometry();
      doorGeo.setAttribute('position', new THREE.Float32BufferAttribute(doorPos, 3));
      if (doorNorm.length === doorPos.length) {
        doorGeo.setAttribute('normal', new THREE.Float32BufferAttribute(doorNorm, 3));
      } else {
        doorGeo.computeVertexNormals();
      }
      if (doorUv.length > 0) {
        doorGeo.setAttribute('uv', new THREE.Float32BufferAttribute(doorUv, 2));
      }
      localDisposables.push(doorGeo);

      let doorMat: THREE.Material;
      const origMat = Array.isArray(mesh.material) ? mesh.material[0] : mesh.material;
      if (origMat === rig.bodyPaintMat) {
        doorMat = doorBodyPaintMat;
      } else {
        const cloned = origMat.clone();
        cloned.side = THREE.DoubleSide;
        localDisposables.push(cloned);
        if (
          cloned instanceof THREE.MeshStandardMaterial ||
          cloned instanceof THREE.MeshPhysicalMaterial
        ) {
          const mn = (cloned.name || '').toLowerCase();
          if (mn.includes('bugatti_eb110ss_by_alex_ka') || mn.includes('body')) {
            doorPaintMats.push(cloned);
          }
        }
        doorMat = cloned;
      }

      const doorPart = new THREE.Mesh(doorGeo, doorMat);
      doorPart.name = `hinged_door_part_${mesh.name}`;
      doorPart.castShadow = true;
      doorPart.receiveShadow = true;
      pivot.add(doorPart);
      extractedDoorMeshCount++;
    }

    nonIdx.dispose();
  }

  // Add subtle matte carbon door sill liner & inner panel so the open doorway looks sculpted
  const linerMat = new THREE.MeshStandardMaterial({
    color: 0x0d1117,
    metalness: 0.25,
    roughness: 0.72,
    side: THREE.DoubleSide,
  });
  localDisposables.push(linerMat);

  const doorLen = maxZDoor - minZDoor;
  const sillGeo = new THREE.BoxGeometry(0.16, 0.06, doorLen * 0.94);
  localDisposables.push(sillGeo);
  const sill = new THREE.Mesh(sillGeo, linerMat);
  sill.position.set(-size.x * 0.36, minYDoor + 0.03, (minZDoor + maxZDoor) * 0.5);
  wrapper.add(sill);

  // Dark inner backing card mounted on the inside face of the hinged door
  const innerCardGeo = new THREE.BoxGeometry(0.03, (maxYDoor - minYDoor) * 0.62, doorLen * 0.78);
  localDisposables.push(innerCardGeo);
  const innerCard = new THREE.Mesh(innerCardGeo, linerMat);
  innerCard.position.set(0.02, -0.05, doorLen * 0.48);
  pivot.add(innerCard);

  // Sculpted clearcoat fallback door panel ONLY if no GLB triangles fell inside the cut zone
  if (extractedDoorMeshCount === 0) {
    const panelGeo = new THREE.BoxGeometry(0.08, (maxYDoor - minYDoor) * 0.78, doorLen * 0.95);
    localDisposables.push(panelGeo);
    const panel = new THREE.Mesh(panelGeo, doorBodyPaintMat);
    panel.position.set(-0.02, 0.0, doorLen * 0.48);
    panel.castShadow = true;
    pivot.add(panel);
  }

  // Suppress unused warning on centerOffset kept for symmetric API signature
  void centerOffset;

  return {
    pivot,
    dispose: () => {
      wrapper.remove(pivot);
      wrapper.remove(sill);
      localDisposables.forEach((d) => d.dispose());
    },
  };
}

/**
 * Applies full Garage customization: paint swatch, Glossy/Matte/Chrome finish,
 * dynamic HTML5 Canvas livery & DecalGeometry hood/roof badge, rim color,
 * neon underglow ground glow, GT rear spoiler, and roof scoop.
 */
export function applyCustomizationToRig(
  rig: SupercarRig,
  paint: PaintSwatch,
  custom: CarCustomization
): void {
  const finish = PAINT_FINISHES[custom.paintFinish] ?? PAINT_FINISHES.glossy;
  const color = new THREE.Color(paint.hex);

  // Dispose previous dynamic livery textures cleanly
  rig.activeLivery?.dispose();
  rig.activeLivery = null;
  rig.activeBadgeTex?.dispose();
  rig.activeBadgeTex = null;
  clearDecalGroup(rig);

  const livery = createLiveryTextures(custom.decal, paint.hex, custom.racingNumber);
  rig.activeLivery = livery;

  const updateMat = (mat: THREE.MeshStandardMaterial | THREE.MeshPhysicalMaterial, isBodyMain: boolean) => {
    mat.color.copy(livery ? new THREE.Color(0xffffff) : color);
    mat.map = livery ? livery.map : null;
    mat.roughnessMap = livery?.roughnessMap ?? null;
    mat.metalness = finish.metalness;
    mat.roughness = finish.roughness;
    mat.envMapIntensity =
      rig.attachedKind === 'bugatti'
        ? Math.min(finish.envMapIntensity, 0.75)
        : Math.min(finish.envMapIntensity, custom.paintFinish === 'matte' ? 0.45 : 0.85);
    if (mat instanceof THREE.MeshPhysicalMaterial) {
      mat.clearcoat = finish.clearcoat;
      mat.clearcoatRoughness = custom.paintFinish === 'chrome' ? 0.04 : 0.1;
    }
    if (isBodyMain) {
      mat.needsUpdate = true;
    }
    mat.needsUpdate = true;
  };

  updateMat(rig.bodyPaintMat, true);
  for (const mat of rig.paintMaterials) {
    if (mat !== rig.bodyPaintMat) updateMat(mat, false);
  }

  // Rim color finish selector
  const rimCfg = RIM_FINISHES.find((r) => r.id === custom.rimFinish) ?? RIM_FINISHES[0];
  for (const rm of rig.rimMaterials) {
    rm.color.set(rimCfg.hex);
    rm.metalness = rimCfg.metalness;
    rm.roughness = rimCfg.roughness;
    rm.envMapIntensity = custom.rimFinish === 'matte_black' ? 0.35 : 0.9;
    rm.needsUpdate = true;
  }

  // Neon underglow toggle + color
  if (rig.underglowPlane) {
    rig.underglowPlane.visible = custom.underglowEnabled;
    (rig.underglowPlane.material as THREE.MeshBasicMaterial).color.set(custom.underglowColor);
  }
  if (rig.underglowLight) {
    rig.underglowLight.visible = custom.underglowEnabled;
    rig.underglowLight.color.set(custom.underglowColor);
  }

  // Visual aero mods (GT wing + roof scoop)
  if (rig.spoilerGroup) rig.spoilerGroup.visible = custom.spoilerEnabled;
  if (rig.roofScoopGroup) rig.roofScoopGroup.visible = custom.roofScoopEnabled;

  // Project crisp DecalGeometry sticker onto the car hood/roof when selected
  if (custom.decal !== 'none' && rig.primaryBodyMesh) {
    const badgeTex = createBadgeDecalTexture(custom.decal, custom.racingNumber);
    if (badgeTex) {
      rig.activeBadgeTex = badgeTex;
      try {
        rig.root.updateMatrixWorld(true);
        const bodyWorldBox = new THREE.Box3().setFromObject(rig.primaryBodyMesh);
        const bodySize = new THREE.Vector3();
        const bodyCenter = new THREE.Vector3();
        bodyWorldBox.getSize(bodySize);
        bodyWorldBox.getCenter(bodyCenter);

        const pos = new THREE.Vector3(
          bodyCenter.x,
          bodyWorldBox.max.y - 0.14,
          custom.decal === 'number' ? bodyCenter.z : bodyWorldBox.min.z + bodySize.z * 0.28
        );
        const orient = new THREE.Euler(-Math.PI / 2, 0, 0);
        const decalSize =
          custom.decal === 'stripes' || custom.decal === 'carbon_hood'
            ? new THREE.Vector3(bodySize.x * 0.62, bodySize.z * 0.88, 1.4)
            : new THREE.Vector3(bodySize.x * 0.48, bodySize.x * 0.48, 1.2);

        const decalGeo = new DecalGeometry(rig.primaryBodyMesh, pos, orient, decalSize);
        if (decalGeo.attributes.position && decalGeo.attributes.position.count > 0) {
          const decalMat = new THREE.MeshStandardMaterial({
            map: badgeTex,
            transparent: true,
            depthTest: true,
            depthWrite: false,
            polygonOffset: true,
            polygonOffsetFactor: -4,
            roughness: 0.25,
            metalness: custom.decal === 'carbon_hood' ? 0.5 : 0.1,
          });
          const decalMesh = new THREE.Mesh(decalGeo, decalMat);
          // Convert world decal into chassis local space so it rides the car cleanly
          rig.chassis.worldToLocal(decalMesh.position);
          const invQuat = new THREE.Quaternion();
          rig.chassis.getWorldQuaternion(invQuat).invert();
          decalMesh.quaternion.premultiply(invQuat);
          rig.decalGroup.add(decalMesh);
        } else {
          decalGeo.dispose();
        }
      } catch {
        // Fallback: canvas livery map on the body material still renders cleanly
      }
    }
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
  if (rig.underglowPlane) {
    rig.underglowPlane.scale.setScalar(factor);
  }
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
          color: baseColor.multiplyScalar(0.35),
          metalness: 0.22,
          roughness: 0.08,
          clearcoat: 0.8,
          clearcoatRoughness: 0.08,
          envMapIntensity: 0.85,
          transparent: true,
          opacity: 0.25,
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

  // Collect any separately named wheel nodes & rim materials for live Rim Color modding
  const foundWheels: THREE.Object3D[] = [];
  const bugattiRimMats: THREE.MeshStandardMaterial[] = [];
  let primaryBodyMesh: THREE.Mesh | null = null;
  let largestArea = 0;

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
    if (obj instanceof THREE.Mesh) {
      const mats = getMaterialsArray(obj);
      const isBody = mats.some((m) => (m.name || '').toLowerCase().includes('bugatti_eb110ss_by_alex_ka'));
      if (isBody && obj.geometry) {
        if (!obj.geometry.boundingBox) obj.geometry.computeBoundingBox();
        const sz = new THREE.Vector3();
        obj.geometry.boundingBox?.getSize(sz);
        const area = sz.x * sz.z + sz.x * sz.y + sz.y * sz.z;
        if (area > largestArea) {
          largestArea = area;
          primaryBodyMesh = obj;
        }
      }
      const isRim =
        n.includes('rim') ||
        n.includes('alloy') ||
        mats.some((m) => {
          const mn = (m.name || '').toLowerCase();
          return mn.includes('rim') || mn.includes('alloy') || mn.includes('wheel_metal') || mn.includes('chrome_wheel');
        });
      if (isRim) {
        const clonedMats = mats.map((rawMat) => {
          const rm =
            rawMat instanceof THREE.MeshStandardMaterial
              ? rawMat.clone()
              : new THREE.MeshStandardMaterial({ color: 0xe5e7eb, metalness: 1.0, roughness: 0.12 });
          instanceMaterials.push(rm);
          bugattiRimMats.push(rm);
          return rm;
        });
        obj.material = Array.isArray(obj.material) ? clonedMats : clonedMats[0];
      }
    }
  });

  // Attach bounding-box aligned Rear GT Spoiler & Roof Scoop
  const mods = createVisualModMeshes(scaledBox, scaledCenter);
  wrapper.add(mods.spoilerGroup, mods.roofScoopGroup);

  const allBugattiPaintMats = bugattiPaintMats.length > 0 ? [...bugattiPaintMats] : [rig.bodyPaintMat];
  let doorCleanup: (() => void) | null = null;
  rig.leftDoorPivot = null;
  if (rig.nitroFlames.length > 0) {
    const hinged = createHingedLeftDoor(wrapper, model, scaledBox, scaledCenter, rig, allBugattiPaintMats);
    rig.leftDoorPivot = hinged.pivot;
    doorCleanup = hinged.dispose;
  }

  rig.wheels = foundWheels;
  rig.frontSteerPivots = [];
  rig.paintMaterials = allBugattiPaintMats;
  rig.rimMaterials = bugattiRimMats;
  rig.primaryBodyMesh = primaryBodyMesh;
  rig.spoilerGroup = mods.spoilerGroup;
  rig.roofScoopGroup = mods.roofScoopGroup;
  rig.carLocalBounds.copy(scaledBox);
  rig.normalizedWidth = RACE_CAR_WIDTH;

  rig.chassis.add(wrapper);
  rig.modelLoaded = true;
  rig.attachedKind = 'bugatti';

  // Apply requested width (2.8 in Home/Garage showroom, 2.4 on race track)
  setRigTargetWidth(rig, targetWidth);

  return () => {
    doorCleanup?.();
    mods.dispose();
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
    metalness: 0.95,
    roughness: 0.18,
    envMapIntensity: 0.9,
  });

  // Low-cost tinted cabin glass (zero extra full-scene transmission pass on mobile!)
  const tintedGlassMat = new THREE.MeshPhysicalMaterial({
    name: 'cabin_tinted_glass',
    color: 0x0b1220,
    metalness: 0.22,
    roughness: 0.08,
    clearcoat: 0.8,
    clearcoatRoughness: 0.08,
    envMapIntensity: 0.85,
    transparent: true,
    opacity: 0.25,
    depthWrite: false,
  });

  const carbonTrimMat = new THREE.MeshStandardMaterial({
    color: 0x161922,
    metalness: 0.85,
    roughness: 0.25,
    envMapIntensity: 1.2,
  });

  const targetWheelNames = ['wheel_fl', 'wheel_fr', 'wheel_rl', 'wheel_rr'];
  const targetRimNames = ['rim_fl', 'rim_fr', 'rim_rl', 'rim_rr'];
  const foundWheels = new Map<string, THREE.Object3D>();
  let steeringWheelMesh: THREE.Object3D | null = null;
  let discreteLeftDoorMesh: THREE.Object3D | null = null;

  model.traverse((obj) => {
    const lowerName = (obj.name || '').toLowerCase();

    if (obj instanceof THREE.Mesh) {
      obj.frustumCulled = true;
      obj.castShadow = castShadows;
      obj.receiveShadow = true;

      if (lowerName === 'body' || lowerName.includes('car_body')) {
        obj.material = rig.bodyPaintMat;
      } else if (targetRimNames.includes(lowerName)) {
        obj.material = chromeRimMat;
      } else if (
        lowerName.includes('glass') ||
        lowerName.includes('window') ||
        lowerName.includes('windshield') ||
        getMaterialsArray(obj).some((m) => {
          const mn = (m.name || '').toLowerCase();
          return mn.includes('glass') || mn.includes('window') || mn.includes('windshield');
        })
      ) {
        obj.material = tintedGlassMat;
      } else if (
        lowerName === 'trim' ||
        lowerName.includes('carbon') ||
        lowerName.includes('diffuser') ||
        lowerName.includes('spoiler')
      ) {
        obj.material = carbonTrimMat;
      }
    }

    if (!steeringWheelMesh && (lowerName.includes('steering_wheel') || lowerName === 'steering')) {
      steeringWheelMesh = obj;
    }
    if (!discreteLeftDoorMesh && (lowerName === 'door_fl' || lowerName === 'door_l' || lowerName === 'left_door')) {
      discreteLeftDoorMesh = obj;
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

  // Attach bounding-box aligned Rear GT Spoiler & Roof Scoop
  const mods = createVisualModMeshes(scaledBox, scaledCenter);
  wrapper.add(mods.spoilerGroup, mods.roofScoopGroup);

  let ferrariBodyMesh: THREE.Mesh | null = null;
  model.traverse((obj) => {
    if (obj instanceof THREE.Mesh) {
      const ln = (obj.name || '').toLowerCase();
      if (ln === 'body' || ln.includes('car_body')) ferrariBodyMesh = obj;
    }
  });

  // Physically detach driver-side door onto front A-pillar hinge for the PLAYER Ferrari
  const allFerrariPaintMats: Array<THREE.MeshStandardMaterial | THREE.MeshPhysicalMaterial> = [rig.bodyPaintMat];
  let doorCleanup: (() => void) | null = null;
  rig.leftDoorPivot = null;
  if (rig.nitroFlames.length > 0) {
    const hinged = createHingedLeftDoor(wrapper, model, scaledBox, scaledCenter, rig, allFerrariPaintMats);
    rig.leftDoorPivot = hinged.pivot;
    doorCleanup = hinged.dispose;
  }

  rig.wheels = wheelMeshes;
  rig.frontSteerPivots = frontSteerPivots;
  rig.steeringWheelMesh = steeringWheelMesh;
  rig.steeringRestQuat = steeringWheelMesh
    ? (steeringWheelMesh as THREE.Object3D).quaternion.clone()
    : null;
  rig.discreteLeftDoorMesh = discreteLeftDoorMesh;
  rig.paintMaterials = allFerrariPaintMats;
  rig.rimMaterials = [chromeRimMat];
  rig.primaryBodyMesh = ferrariBodyMesh;
  rig.spoilerGroup = mods.spoilerGroup;
  rig.roofScoopGroup = mods.roofScoopGroup;
  rig.carLocalBounds.copy(scaledBox);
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
    doorCleanup?.();
    mods.dispose();
    chromeRimMat.dispose();
    tintedGlassMat.dispose();
    carbonTrimMat.dispose();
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
