import * as THREE from 'three';
import * as BufferGeometryUtils from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { TrackSpec } from './types';
import {
  createBarkTexture,
  createBushLeafClusterTexture,
  createPalmFrondTexture,
  createPineNeedleTexture,
  createStreetTreeFoliageTexture,
  createWildGrassTuftTexture,
} from './textures';
import { assetManager } from './AssetManager';

export interface TreeSlot {
  x: number;
  y: number;
  z: number;
  scale: number;
  rotY: number;
  leanX: number;
  leanZ: number;
  species: 'pine' | 'oak' | 'palm';
  tint: number;
}

export interface ShrubSlot {
  x: number;
  y: number;
  z: number;
  scale: number;
  rotY: number;
  tint: number;
}

export interface CustomTreePackInfo {
  fileName: string;
  variantCount: number;
  instanceCount: number;
}

export interface RoadsideFoliageController {
  group: THREE.Group;
  applyCustomGlbScene: (scene: THREE.Group, fileName: string) => CustomTreePackInfo;
  resetToDefault: () => void;
  getCustomPackInfo: () => CustomTreePackInfo | null;
  dispose: () => void;
}

const _dummy = new THREE.Object3D();
const _color = new THREE.Color();

/**
 * Safely merges multiple BufferGeometries by converting to non-indexed and keeping
 * only the shared position/normal/uv attributes.
 */
function normalizeAndMerge(geos: THREE.BufferGeometry[]): THREE.BufferGeometry {
  const prepared = geos.map((src) => {
    const g = src.index ? src.toNonIndexed() : src.clone();
    if (!g.attributes.normal) g.computeVertexNormals();
    if (!g.attributes.uv) {
      const count = g.attributes.position.count;
      g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(count * 2), 2));
    }
    // Strip extra attributes that could break mergeGeometries
    for (const key of Object.keys(g.attributes)) {
      if (key !== 'position' && key !== 'normal' && key !== 'uv') {
        g.deleteAttribute(key);
      }
    }
    return g;
  });
  const merged = BufferGeometryUtils.mergeGeometries(prepared, false);
  for (const g of prepared) g.dispose();
  if (!merged) {
    throw new Error('Failed to merge procedural tree geometries');
  }
  merged.computeVertexNormals();
  merged.computeBoundingSphere();
  return merged;
}

/**
 * Builds a tapered TubeGeometry along a 3D spline with variable radius (root flare -> tip).
 */
function createTaperedBranchGeometry(
  points: THREE.Vector3[],
  rBottom: number,
  rTop: number,
  tubularSegments: number,
  radialSegments: number,
  flareBase = false
): THREE.BufferGeometry {
  const curve = new THREE.CatmullRomCurve3(points);
  const frames = curve.computeFrenetFrames(tubularSegments, false);
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  for (let i = 0; i <= tubularSegments; i++) {
    const t = i / tubularSegments;
    const center = curve.getPointAt(t);
    const N = frames.normals[i];
    const B = frames.binormals[i];
    let radius = THREE.MathUtils.lerp(rBottom, rTop, Math.pow(t, 0.85));
    if (flareBase && t < 0.18) {
      const ft = 1 - t / 0.18;
      radius *= 1 + ft * ft * 0.42;
    }

    for (let j = 0; j <= radialSegments; j++) {
      const v = (j / radialSegments) * Math.PI * 2;
      const sin = Math.sin(v);
      const cos = -Math.cos(v);
      const ridge = flareBase && t < 0.2 ? 1 + Math.sin(v * 5) * 0.08 * (1 - t / 0.2) : 1;
      const r = radius * ridge;
      const px = center.x + r * (cos * N.x + sin * B.x);
      const py = center.y + r * (cos * N.y + sin * B.y);
      const pz = center.z + r * (cos * N.z + sin * B.z);
      positions.push(px, py, pz);
      uvs.push(j / radialSegments, t * 2.2);
    }
  }

  const stride = radialSegments + 1;
  for (let i = 0; i < tubularSegments; i++) {
    for (let j = 0; j < radialSegments; j++) {
      const a = i * stride + j;
      const b = (i + 1) * stride + j;
      const c = (i + 1) * stride + (j + 1);
      const d = i * stride + (j + 1);
      indices.push(a, b, d, b, c, d);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/**
 * 1. Tall Layered Pine / Cypress Tree
 * Tapered organic bark trunk + 5 overlapping jagged drooping needle-bough tiers (alpha-cutout cards).
 */
function buildPinePrototype(): { trunk: THREE.BufferGeometry; foliage: THREE.BufferGeometry } {
  const trunkParts: THREE.BufferGeometry[] = [];
  trunkParts.push(
    createTaperedBranchGeometry(
      [
        new THREE.Vector3(0, -0.35, 0),
        new THREE.Vector3(0.06, 2.2, -0.04),
        new THREE.Vector3(-0.08, 5.2, 0.06),
        new THREE.Vector3(0.02, 8.6, -0.02),
        new THREE.Vector3(0, 10.6, 0),
      ],
      0.34,
      0.045,
      10,
      7,
      true
    )
  );

  // Subtle lower deadwood stubs visible under the canopy
  const stubAngles = [0.4, 2.1, 3.8, 5.2];
  stubAngles.forEach((a, idx) => {
    const sy = 1.8 + idx * 0.45;
    trunkParts.push(
      createTaperedBranchGeometry(
        [
          new THREE.Vector3(0, sy, 0),
          new THREE.Vector3(Math.cos(a) * 0.65, sy - 0.12, Math.sin(a) * 0.65),
          new THREE.Vector3(Math.cos(a) * 1.05, sy - 0.28, Math.sin(a) * 1.05),
        ],
        0.075,
        0.018,
        3,
        5
      )
    );
  });

  // 5 overlapping jagged drooping radial needle-branch tiers + upright crown tuft
  const foliageParts: THREE.BufferGeometry[] = [];
  const tiers = [
    { y: 2.7, r: 3.15, droop: 0.72, tiltCount: 0 },
    { y: 4.35, r: 2.7, droop: 0.66, tiltCount: 0 },
    { y: 5.95, r: 2.18, droop: 0.56, tiltCount: 0 },
    { y: 7.45, r: 1.65, droop: 0.44, tiltCount: 0 },
    { y: 8.85, r: 1.12, droop: 0.34, tiltCount: 0 },
  ];

  tiers.forEach((tier, ti) => {
    // Two offset scalloped umbrella needle discs per tier for lush overlapping depth
    for (let layer = 0; layer < 2; layer++) {
      const radius = tier.r * (layer === 0 ? 1.0 : 0.84);
      const disc = new THREE.PlaneGeometry(radius * 2, radius * 2, 4, 4);
      disc.rotateX(-Math.PI / 2);
      const pos = disc.attributes.position as THREE.BufferAttribute;
      for (let vi = 0; vi < pos.count; vi++) {
        const px = pos.getX(vi);
        const pz = pos.getZ(vi);
        const d = Math.hypot(px, pz) / Math.max(0.01, radius);
        const angle = Math.atan2(pz, px);
        const wave = Math.sin(angle * 5 + ti * 1.3 + layer * 0.9) * 0.14 * d;
        pos.setY(vi, -d * d * tier.droop + wave + layer * 0.34);
      }
      disc.rotateY(ti * 0.65 + layer * 0.75);
      disc.translate(0, tier.y, 0);
      disc.computeVertexNormals();
      foliageParts.push(disc);
    }

    // 3 vertical crossed side needle cards so silhouette reads thick from horizontal race camera
    for (let c = 0; c < 3; c++) {
      const card = new THREE.PlaneGeometry(tier.r * 1.68, tier.r * 0.95);
      card.rotateX(0.18);
      card.rotateY((c / 3) * Math.PI + ti * 0.42);
      card.translate(0, tier.y - 0.12, 0);
      foliageParts.push(card);
    }
  });

  // Top spire crossed alpha needle cards
  for (let c = 0; c < 2; c++) {
    const tip = new THREE.PlaneGeometry(1.55, 2.35);
    tip.rotateY((c * Math.PI) / 2 + 0.35);
    tip.translate(0, 10.25, 0);
    foliageParts.push(tip);
  }

  const trunk = normalizeAndMerge(trunkParts);
  const foliage = normalizeAndMerge(foliageParts);
  trunkParts.forEach((g) => g.dispose());
  foliageParts.forEach((g) => g.dispose());
  return { trunk, foliage };
}

/**
 * 2. Broad-Canopy Oak / Maple Tree
 * Curved bifurcated wooden trunk with spreading forked branches + layered alpha-cutout leaf cards.
 * ZERO spheres, balls, or icosahedrons!
 */
function buildOakPrototype(): { trunk: THREE.BufferGeometry; foliage: THREE.BufferGeometry } {
  const trunkParts: THREE.BufferGeometry[] = [];
  // Sinuous main trunk with flared roots
  trunkParts.push(
    createTaperedBranchGeometry(
      [
        new THREE.Vector3(0, -0.35, 0),
        new THREE.Vector3(0.12, 1.35, 0.05),
        new THREE.Vector3(-0.1, 2.85, -0.08),
        new THREE.Vector3(0.08, 4.15, 0.04),
      ],
      0.5,
      0.24,
      9,
      8,
      true
    )
  );

  // 4 major bifurcated spreading limbs with secondary forks
  const limbConfigs = [
    { angle: 0.2, reach: 2.85, height: 6.1, r: 0.2 },
    { angle: 1.75, reach: 2.6, height: 6.45, r: 0.19 },
    { angle: 3.35, reach: 2.95, height: 5.9, r: 0.2 },
    { angle: 4.9, reach: 2.45, height: 6.8, r: 0.18 },
  ];

  const leafCenters: Array<{ pos: THREE.Vector3; size: number }> = [
    { pos: new THREE.Vector3(0, 7.25, 0), size: 3.5 },
    { pos: new THREE.Vector3(0.35, 6.25, -0.25), size: 3.4 },
  ];

  limbConfigs.forEach((limb, idx) => {
    const start = new THREE.Vector3(0, 3.15 + (idx % 2) * 0.45, 0);
    const mid = new THREE.Vector3(
      Math.cos(limb.angle) * (limb.reach * 0.52),
      4.55 + (idx % 2) * 0.35,
      Math.sin(limb.angle) * (limb.reach * 0.52)
    );
    const end = new THREE.Vector3(
      Math.cos(limb.angle) * limb.reach,
      limb.height,
      Math.sin(limb.angle) * limb.reach
    );
    trunkParts.push(createTaperedBranchGeometry([start, mid, end], limb.r, 0.055, 6, 6));
    leafCenters.push({ pos: end.clone().add(new THREE.Vector3(0, 0.35, 0)), size: 2.95 });

    // Forked secondary twig sub-branch
    const forkAngle = limb.angle + (idx % 2 === 0 ? 0.58 : -0.58);
    const forkEnd = mid.clone().add(
      new THREE.Vector3(Math.cos(forkAngle) * 1.45, 1.35, Math.sin(forkAngle) * 1.45)
    );
    trunkParts.push(createTaperedBranchGeometry([mid, forkEnd], limb.r * 0.58, 0.032, 4, 5));
    leafCenters.push({ pos: forkEnd.clone().add(new THREE.Vector3(0, 0.28, 0)), size: 2.55 });
  });

  // Curved alpha-cutout leaf cluster sprays arranged in organic crossed fans at every branch tip
  const foliageParts: THREE.BufferGeometry[] = [];
  leafCenters.forEach((center, ci) => {
    for (let k = 0; k < 3; k++) {
      const card = new THREE.PlaneGeometry(center.size * 1.18, center.size * 1.06, 2, 2);
      // Slight gentle bow so cards never read paper-flat
      const pos = card.attributes.position as THREE.BufferAttribute;
      for (let vi = 0; vi < pos.count; vi++) {
        const px = pos.getX(vi);
        const py = pos.getY(vi);
        pos.setZ(vi, -(px * px + py * py) * 0.085);
      }
      card.rotateX(k === 2 ? -0.95 : 0.28 - (k % 2) * 0.52);
      card.rotateY(ci * 0.9 + (k * Math.PI) / 3);
      card.rotateZ((k - 1) * 0.16);
      card.translate(
        center.pos.x + (k - 1) * 0.22,
        center.pos.y + (k === 2 ? 0.42 : -0.05),
        center.pos.z + (k % 2 === 0 ? 0.18 : -0.18)
      );
      card.computeVertexNormals();
      foliageParts.push(card);
    }
  });

  const trunk = normalizeAndMerge(trunkParts);
  const foliage = normalizeAndMerge(foliageParts);
  trunkParts.forEach((g) => g.dispose());
  foliageParts.forEach((g) => g.dispose());
  return { trunk, foliage };
}

/**
 * 3. Roadside Palm Tree
 * Curved segmented trunk with ring collars + 14 arched serrated V-folded frond blades in 3 tiers.
 */
function buildPalmPrototype(): { trunk: THREE.BufferGeometry; foliage: THREE.BufferGeometry } {
  const trunkCurve = [
    new THREE.Vector3(0, -0.35, 0),
    new THREE.Vector3(0.32, 2.3, 0.18),
    new THREE.Vector3(0.82, 5.2, 0.34),
    new THREE.Vector3(1.18, 8.2, 0.26),
    new THREE.Vector3(1.26, 9.65, 0.12),
  ];
  const curve = new THREE.CatmullRomCurve3(trunkCurve);
  const tubular = 16;
  const radial = 8;
  const frames = curve.computeFrenetFrames(tubular, false);
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  for (let i = 0; i <= tubular; i++) {
    const t = i / tubular;
    const c = curve.getPointAt(t);
    const N = frames.normals[i];
    const B = frames.binormals[i];
    // Subtle palm trunk ring segmentation
    const ring = 1 + (i % 2 === 0 ? 0.08 : -0.04);
    const r = THREE.MathUtils.lerp(0.42, 0.2, Math.pow(t, 0.78)) * ring * (t < 0.12 ? 1.18 : 1);
    for (let j = 0; j <= radial; j++) {
      const a = (j / radial) * Math.PI * 2;
      positions.push(
        c.x + r * (-Math.cos(a) * N.x + Math.sin(a) * B.x),
        c.y + r * (-Math.cos(a) * N.y + Math.sin(a) * B.y),
        c.z + r * (-Math.cos(a) * N.z + Math.sin(a) * B.z)
      );
      uvs.push(j / radial, t * 4.5);
    }
  }
  const stride = radial + 1;
  for (let i = 0; i < tubular; i++) {
    for (let j = 0; j < radial; j++) {
      const a = i * stride + j;
      const b = (i + 1) * stride + j;
      const c = (i + 1) * stride + (j + 1);
      const d = i * stride + (j + 1);
      indices.push(a, b, d, b, c, d);
    }
  }
  const trunkGeo = new THREE.BufferGeometry();
  trunkGeo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  trunkGeo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  trunkGeo.setIndex(indices);
  trunkGeo.computeVertexNormals();

  // Small coconuts tucked right under the crown
  const trunkParts: THREE.BufferGeometry[] = [trunkGeo];
  const crown = trunkCurve[trunkCurve.length - 1];
  for (let k = 0; k < 4; k++) {
    const nut = new THREE.SphereGeometry(0.18, 6, 5);
    const a = (k / 4) * Math.PI * 2 + 0.4;
    nut.translate(crown.x + Math.cos(a) * 0.28, crown.y - 0.14, crown.z + Math.sin(a) * 0.28);
    trunkParts.push(nut);
  }

  // V-folded arched serrated palm frond blade template
  const makeFrond = (length: number, width: number, archH: number, droop: number) => {
    const g = new THREE.PlaneGeometry(width, length, 2, 7);
    g.translate(0, length * 0.5, 0);
    const pos = g.attributes.position as THREE.BufferAttribute;
    for (let vi = 0; vi < pos.count; vi++) {
      const px = pos.getX(vi);
      const py = pos.getY(vi);
      const t = THREE.MathUtils.clamp(py / length, 0, 1);
      // Natural V-crease down center spine so blades catch warm sunlight realistically
      const crease = -Math.abs(px) * 0.22;
      pos.setY(vi, Math.sin(t * Math.PI * 0.72) * archH - t * t * droop + crease);
      pos.setZ(vi, t * length * 0.9);
    }
    g.computeVertexNormals();
    return g;
  };

  const foliageParts: THREE.BufferGeometry[] = [];
  const tiers = [
    { count: 6, pitch: 0.26, len: 4.85, width: 1.72, arch: 1.15, droop: 2.35, dy: -0.05 },
    { count: 5, pitch: -0.14, len: 4.35, width: 1.56, arch: 1.38, droop: 1.65, dy: 0.18 },
    { count: 3, pitch: -0.58, len: 3.15, width: 1.24, arch: 1.2, droop: 0.72, dy: 0.34 },
  ];

  tiers.forEach((tier, ti) => {
    for (let k = 0; k < tier.count; k++) {
      const frond = makeFrond(tier.len, tier.width, tier.arch, tier.droop);
      const yaw = (k / tier.count) * Math.PI * 2 + ti * 0.58;
      frond.rotateX(tier.pitch);
      frond.rotateY(yaw);
      frond.translate(crown.x, crown.y + tier.dy, crown.z);
      foliageParts.push(frond);
    }
  });

  const trunk = normalizeAndMerge(trunkParts);
  const foliage = normalizeAndMerge(foliageParts);
  trunkParts.forEach((g) => g.dispose());
  foliageParts.forEach((g) => g.dispose());
  return { trunk, foliage };
}

/**
 * Dense multi-card shrub/bush cluster (no solid balls).
 */
function buildBushPrototype(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  for (let i = 0; i < 4; i++) {
    const g = new THREE.PlaneGeometry(2.35, 1.55);
    g.translate(0, 0.62, 0);
    g.rotateX(i === 3 ? -0.82 : (i % 2 === 0 ? 0.16 : -0.12));
    g.rotateY((i / 4) * Math.PI * 1.15);
    parts.push(g);
  }
  const merged = normalizeAndMerge(parts);
  parts.forEach((g) => g.dispose());
  return merged;
}

/**
 * Crossed arched wild grass tuft fan.
 */
function buildGrassTuftPrototype(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  for (let i = 0; i < 3; i++) {
    const g = new THREE.PlaneGeometry(1.18, 0.82);
    g.translate(0, 0.36, 0);
    g.rotateY((i / 3) * Math.PI);
    parts.push(g);
  }
  const merged = normalizeAndMerge(parts);
  parts.forEach((g) => g.dispose());
  return merged;
}

interface ExtractedVariantMesh {
  geometry: THREE.BufferGeometry;
  material: THREE.Material;
  localMatrix: THREE.Matrix4;
  castShadow: boolean;
}

interface ExtractedTreeVariant {
  parts: ExtractedVariantMesh[];
}

/**
 * Extracts normalized bottom-centered tree variants from a user-loaded GLB/GLTF scene.
 * Supports both single-tree GLBs and multi-tree pack GLBs.
 * Enforces alphaTest: 0.4 and THREE.DoubleSide on materials per runtime foliage requirements.
 */
function extractTreeVariantsFromGlb(
  rootScene: THREE.Group,
  maxAniso: number
): ExtractedTreeVariant[] {
  rootScene.updateMatrixWorld(true);

  // Unwrap single container nodes (common in Blender/Sketchfab multi-tree packs)
  let candidateNodes: THREE.Object3D[] = rootScene.children.filter((c) => {
    let hasMesh = false;
    c.traverse((o) => {
      if ((o as THREE.Mesh).isMesh) hasMesh = true;
    });
    return hasMesh;
  });

  if (candidateNodes.length === 1 && candidateNodes[0].children.length > 1) {
    const subWithMeshes = candidateNodes[0].children.filter((c) => {
      let hasMesh = false;
      c.traverse((o) => {
        if ((o as THREE.Mesh).isMesh) hasMesh = true;
      });
      return hasMesh;
    });
    if (subWithMeshes.length > 1) {
      candidateNodes = subWithMeshes;
    }
  }

  // Fallback: treat entire scene as one variant if no grouped children exist
  if (candidateNodes.length === 0) {
    candidateNodes = [rootScene];
  }

  const variants: ExtractedTreeVariant[] = [];

  for (const node of candidateNodes) {
    const rawMeshes: THREE.Mesh[] = [];
    node.traverse((obj) => {
      const m = obj as THREE.Mesh;
      if (m.isMesh && m.geometry && m.geometry.attributes.position) {
        rawMeshes.push(m);
      }
    });
    if (rawMeshes.length === 0) continue;

    // Compute world bounds of this tree variant alone
    const box = new THREE.Box3();
    for (const m of rawMeshes) {
      const mBox = new THREE.Box3().setFromBufferAttribute(
        m.geometry.attributes.position as THREE.BufferAttribute
      );
      mBox.applyMatrix4(m.matrixWorld);
      box.union(mBox);
    }
    const size = box.getSize(new THREE.Vector3());
    const center = box.getCenter(new THREE.Vector3());
    if (size.y <= 0.001) continue;

    // Normalize tree height to realistic 8.2m (clamp extreme aspect ratios cleanly)
    const targetH = 8.2;
    const scaleFactor = THREE.MathUtils.clamp(targetH / size.y, 0.02, 50);
    const normMatrix = new THREE.Matrix4()
      .makeScale(scaleFactor, scaleFactor, scaleFactor)
      .multiply(new THREE.Matrix4().makeTranslation(-center.x, -box.min.y, -center.z));

    const parts: ExtractedVariantMesh[] = [];
    for (const m of rawMeshes) {
      const geo = m.geometry.clone();
      if (!geo.attributes.normal) geo.computeVertexNormals();
      geo.computeBoundingSphere();

      const srcMat = Array.isArray(m.material) ? m.material[0] : m.material;
      const mat = srcMat ? srcMat.clone() : new THREE.MeshStandardMaterial({ color: 0x3b6e28 });

      // Apply user-requested runtime tree rendering flags: alphaTest 0.4 + DoubleSide
      if (
        mat instanceof THREE.MeshStandardMaterial ||
        mat instanceof THREE.MeshPhysicalMaterial ||
        mat instanceof THREE.MeshBasicMaterial ||
        mat instanceof THREE.MeshLambertMaterial ||
        mat instanceof THREE.MeshPhongMaterial
      ) {
        mat.side = THREE.DoubleSide;
        if (mat.map) {
          mat.map.colorSpace = THREE.SRGBColorSpace;
          mat.map.anisotropy = maxAniso;
          mat.alphaTest = Math.max(mat.alphaTest || 0, 0.4);
          mat.transparent = false;
        }
        mat.needsUpdate = true;
      }

      const localMatrix = new THREE.Matrix4().copy(normMatrix).multiply(m.matrixWorld);
      parts.push({
        geometry: geo,
        material: mat,
        localMatrix,
        castShadow: true,
      });
    }

    if (parts.length > 0) {
      variants.push({ parts });
    }
  }

  return variants;
}

/**
 * Loads a user-picked .GLB or .GLTF File via URL.createObjectURL + Draco-enabled GLTFLoader.
 */
export async function loadGlbFromFile(file: File): Promise<THREE.Group> {
  const objectUrl = URL.createObjectURL(file);
  try {
    const loader = assetManager.getGltfLoader();
    const gltf = await loader.loadAsync(objectUrl);
    return gltf.scene;
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

export function buildRoadsideFoliage(
  spec: TrackSpec,
  treeSlots: TreeSlot[],
  shrubSlots: ShrubSlot[],
  grassSlots: ShrubSlot[],
  maxAniso: number
): RoadsideFoliageController {
  const group = new THREE.Group();
  const defaultGroup = new THREE.Group();
  const customGroup = new THREE.Group();
  customGroup.visible = false;
  group.add(defaultGroup, customGroup);

  const defaultDisposables: Array<{ dispose: () => void }> = [];
  const trackDef = <T extends { dispose: () => void }>(r: T): T => {
    defaultDisposables.push(r);
    return r;
  };

  let customDisposables: Array<{ dispose: () => void }> = [];
  let customPackInfo: CustomTreePackInfo | null = null;

  // Shared procedural textures
  const barkTex = trackDef(createBarkTexture(maxAniso));
  const pineTex = trackDef(createPineNeedleTexture(maxAniso));
  const oakTex = trackDef(createStreetTreeFoliageTexture(maxAniso));
  const palmTex = trackDef(createPalmFrondTexture(maxAniso));
  const bushTex = trackDef(createBushLeafClusterTexture(maxAniso));
  const grassTex = trackDef(createWildGrassTuftTexture(maxAniso));

  const nightScale = spec.isNight ? 0.56 : 1.0;

  const barkMat = trackDef(
    new THREE.MeshStandardMaterial({
      map: barkTex,
      color: spec.isNight ? 0x6b7280 : 0xffffff,
      roughness: 0.94,
      metalness: 0.02,
    })
  );

  const pineFoliageMat = trackDef(
    new THREE.MeshStandardMaterial({
      map: pineTex,
      alphaTest: 0.45,
      side: THREE.DoubleSide,
      roughness: 0.84,
      metalness: 0.02,
      color: spec.isNight ? 0x5c7c66 : 0xffffff,
    })
  );

  const oakFoliageMat = trackDef(
    new THREE.MeshStandardMaterial({
      map: oakTex,
      alphaTest: 0.45,
      side: THREE.DoubleSide,
      roughness: 0.82,
      metalness: 0.02,
      color: spec.isNight ? 0x648269 : 0xffffff,
    })
  );

  const palmFoliageMat = trackDef(
    new THREE.MeshStandardMaterial({
      map: palmTex,
      alphaTest: 0.45,
      side: THREE.DoubleSide,
      roughness: 0.78,
      metalness: 0.02,
      color: spec.isNight ? 0x5e7d62 : 0xffffff,
    })
  );

  const bushMat = trackDef(
    new THREE.MeshStandardMaterial({
      map: bushTex,
      alphaTest: 0.45,
      side: THREE.DoubleSide,
      roughness: 0.86,
      metalness: 0.02,
      color: spec.isNight ? 0x547059 : 0xffffff,
    })
  );

  const grassMat = trackDef(
    new THREE.MeshStandardMaterial({
      map: grassTex,
      alphaTest: 0.42,
      side: THREE.DoubleSide,
      roughness: 0.88,
      metalness: 0.0,
      color: spec.isNight ? 0x4b634b : 0xffffff,
    })
  );

  // Build 3 realistic tree prototypes
  const pineProto = buildPinePrototype();
  const oakProto = buildOakPrototype();
  const palmProto = buildPalmPrototype();
  trackDef(pineProto.trunk);
  trackDef(pineProto.foliage);
  trackDef(oakProto.trunk);
  trackDef(oakProto.foliage);
  trackDef(palmProto.trunk);
  trackDef(palmProto.foliage);

  const mountSpecies = (
    slots: TreeSlot[],
    trunkGeo: THREE.BufferGeometry,
    foliageGeo: THREE.BufferGeometry,
    foliageMat: THREE.MeshStandardMaterial,
    hueRange: [number, number]
  ) => {
    if (slots.length === 0) return;
    const trunks = new THREE.InstancedMesh(trunkGeo, barkMat, slots.length);
    const leaves = new THREE.InstancedMesh(foliageGeo, foliageMat, slots.length);
    trunks.castShadow = !spec.isNight;
    trunks.receiveShadow = true;
    leaves.castShadow = !spec.isNight;
    leaves.receiveShadow = true;

    slots.forEach((s, idx) => {
      _dummy.position.set(s.x, s.y, s.z);
      _dummy.rotation.set(s.leanX, s.rotY, s.leanZ);
      _dummy.scale.set(s.scale, s.scale * (0.94 + s.tint * 0.14), s.scale);
      _dummy.updateMatrix();
      trunks.setMatrixAt(idx, _dummy.matrix);
      leaves.setMatrixAt(idx, _dummy.matrix);

      // Subtle warm lime-green to deep forest green variation
      const hue = THREE.MathUtils.lerp(hueRange[0], hueRange[1], s.tint);
      const sat = 0.14 + s.tint * 0.12;
      const lit = (0.76 + s.tint * 0.32) * nightScale;
      _color.setHSL(hue, sat, Math.min(1.0, lit));
      leaves.setColorAt(idx, _color);
    });

    trunks.instanceMatrix.needsUpdate = true;
    leaves.instanceMatrix.needsUpdate = true;
    if (leaves.instanceColor) leaves.instanceColor.needsUpdate = true;
    trunks.computeBoundingSphere();
    leaves.computeBoundingSphere();
    defaultGroup.add(trunks, leaves);
  };

  mountSpecies(
    treeSlots.filter((t) => t.species === 'pine'),
    pineProto.trunk,
    pineProto.foliage,
    pineFoliageMat,
    [0.24, 0.32]
  );
  mountSpecies(
    treeSlots.filter((t) => t.species === 'oak'),
    oakProto.trunk,
    oakProto.foliage,
    oakFoliageMat,
    [0.2, 0.3]
  );
  mountSpecies(
    treeSlots.filter((t) => t.species === 'palm'),
    palmProto.trunk,
    palmProto.foliage,
    palmFoliageMat,
    [0.22, 0.29]
  );

  // Lush roadside bushes (visible always alongside both default & custom trees)
  if (shrubSlots.length > 0) {
    const bushGeo = trackDef(buildBushPrototype());
    const bushes = new THREE.InstancedMesh(bushGeo, bushMat, shrubSlots.length);
    bushes.receiveShadow = true;
    shrubSlots.forEach((s, idx) => {
      _dummy.position.set(s.x, s.y, s.z);
      _dummy.rotation.set(0, s.rotY, 0);
      _dummy.scale.set(s.scale, s.scale * (0.85 + s.tint * 0.35), s.scale);
      _dummy.updateMatrix();
      bushes.setMatrixAt(idx, _dummy.matrix);
      _color.setHSL(0.22 + s.tint * 0.08, 0.16, (0.78 + s.tint * 0.26) * nightScale);
      bushes.setColorAt(idx, _color);
    });
    bushes.instanceMatrix.needsUpdate = true;
    if (bushes.instanceColor) bushes.instanceColor.needsUpdate = true;
    bushes.computeBoundingSphere();
    group.add(bushes);
  }

  // Dense wild grass tufts right outside the curbs/guardrails
  if (grassSlots.length > 0) {
    const grassGeo = trackDef(buildGrassTuftPrototype());
    const grass = new THREE.InstancedMesh(grassGeo, grassMat, grassSlots.length);
    grass.receiveShadow = true;
    grassSlots.forEach((s, idx) => {
      _dummy.position.set(s.x, s.y, s.z);
      _dummy.rotation.set(0, s.rotY, 0);
      _dummy.scale.set(s.scale, s.scale * (0.78 + s.tint * 0.44), s.scale);
      _dummy.updateMatrix();
      grass.setMatrixAt(idx, _dummy.matrix);
      _color.setHSL(0.19 + s.tint * 0.11, 0.2, (0.8 + s.tint * 0.28) * nightScale);
      grass.setColorAt(idx, _color);
    });
    grass.instanceMatrix.needsUpdate = true;
    if (grass.instanceColor) grass.instanceColor.needsUpdate = true;
    grass.computeBoundingSphere();
    group.add(grass);
  }

  const clearCustomGroup = () => {
    while (customGroup.children.length > 0) {
      customGroup.remove(customGroup.children[0]);
    }
    customDisposables.forEach((d) => d.dispose());
    customDisposables = [];
    customPackInfo = null;
  };

  const applyCustomGlbScene = (scene: THREE.Group, fileName: string): CustomTreePackInfo => {
    const variants = extractTreeVariantsFromGlb(scene, maxAniso);
    if (variants.length === 0) {
      throw new Error('No 3D tree meshes found inside the selected .GLB file.');
    }

    clearCustomGroup();

    // Distribute all roadside tree slots evenly across the extracted GLB variants
    const buckets: TreeSlot[][] = variants.map(() => []);
    treeSlots.forEach((slot, idx) => {
      buckets[idx % variants.length].push(slot);
    });

    const slotMat = new THREE.Matrix4();
    const finalMat = new THREE.Matrix4();

    variants.forEach((variant, vIdx) => {
      const bucket = buckets[vIdx];
      if (bucket.length === 0) return;

      variant.parts.forEach((part) => {
        customDisposables.push(part.geometry);
        customDisposables.push(part.material);
        const im = new THREE.InstancedMesh(part.geometry, part.material, bucket.length);
        im.castShadow = part.castShadow && !spec.isNight;
        im.receiveShadow = true;

        bucket.forEach((s, i) => {
          _dummy.position.set(s.x, s.y, s.z);
          _dummy.rotation.set(s.leanX * 0.5, s.rotY, s.leanZ * 0.5);
          _dummy.scale.set(s.scale, s.scale * (0.92 + s.tint * 0.16), s.scale);
          _dummy.updateMatrix();
          slotMat.copy(_dummy.matrix);
          finalMat.multiplyMatrices(slotMat, part.localMatrix);
          im.setMatrixAt(i, finalMat);
        });

        im.instanceMatrix.needsUpdate = true;
        im.computeBoundingSphere();
        customGroup.add(im);
      });
    });

    defaultGroup.visible = false;
    customGroup.visible = true;

    customPackInfo = {
      fileName,
      variantCount: variants.length,
      instanceCount: treeSlots.length,
    };
    return customPackInfo;
  };

  const resetToDefault = () => {
    clearCustomGroup();
    defaultGroup.visible = true;
    customGroup.visible = false;
  };

  return {
    group,
    applyCustomGlbScene,
    resetToDefault,
    getCustomPackInfo: () => customPackInfo,
    dispose: () => {
      clearCustomGroup();
      defaultDisposables.forEach((d) => d.dispose());
    },
  };
}
