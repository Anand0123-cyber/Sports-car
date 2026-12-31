import * as THREE from 'three';
import { TrackSpec } from './types';
import {
  createAsphaltPbrMaps,
  createBoostPadTexture,
  createCheckeredTexture,
  createConcreteSidewalkTexture,
  createCurbTexture,
  createDigitalRaceBannerTexture,
  createGrassVergeTexture,
  createMeadowGroundTexture,
  createSkyTexture,
  createSponsorBannerTexture,
} from './textures';
import { buildRoadsideFoliage, RoadsideFoliageController, ShrubSlot, TreeSlot } from './foliage';
import {
  buildCitySkyline,
  BuildingArchetype,
  BuildingSlot,
  CitySkylineController,
} from './buildings';

export interface TrackFrame {
  s: number;
  point: THREE.Vector3;
  tangent: THREE.Vector3;
  right: THREE.Vector3;
  up: THREE.Vector3;
}

export interface BoostPadData {
  s: number;
  lateral: number;
  width: number;
  length: number;
}

export interface BuiltTrack {
  group: THREE.Group;
  curve: THREE.CatmullRomCurve3;
  length: number;
  roadWidth: number;
  halfWidth: number;
  samples: TrackFrame[];
  boostPads: BoostPadData[];
  minimapPoints: Array<{ x: number; y: number }>;
  skyTexture: THREE.CanvasTexture;
  startLightMats: THREE.MeshBasicMaterial[];
  foliage: RoadsideFoliageController;
  buildings: CitySkylineController;
  getFrameAtS: (s: number, out?: TrackFrame) => TrackFrame;
  findClosestS: (pos: THREE.Vector3, hintS: number) => number;
  update: (timeSec: number) => void;
  dispose: () => void;
}

function getControlPoints(trackId: TrackSpec['id']): THREE.Vector3[] {
  // Hard — Mountain Ridge & Night Stadium (~6.9 km, hairpins, S-bends, steep elevation)
  if (trackId === 'alpine') {
    return [
      new THREE.Vector3(0, 0, 0),
      new THREE.Vector3(0, 1, -360),
      new THREE.Vector3(-30, 8, -720),
      new THREE.Vector3(-220, 22, -920),
      new THREE.Vector3(-440, 30, -760),
      new THREE.Vector3(-640, 38, -940),
      new THREE.Vector3(-920, 42, -780),
      new THREE.Vector3(-980, 34, -420),
      new THREE.Vector3(-740, 24, -180),
      new THREE.Vector3(-960, 18, 80),
      new THREE.Vector3(-880, 12, 420),
      new THREE.Vector3(-560, 16, 460),
      new THREE.Vector3(-640, 10, 780),
      new THREE.Vector3(-420, 4, 1010),
      new THREE.Vector3(-110, 1, 960),
      new THREE.Vector3(-10, 0, 660),
      new THREE.Vector3(0, 0, 320),
    ];
  }
  // Medium — Downtown Apex Grand Prix (~6.6 km, 90° corners, chicanes, overpass climb)
  if (trackId === 'tokyo') {
    return [
      new THREE.Vector3(0, 0, 0),
      new THREE.Vector3(0, 0, -420),
      new THREE.Vector3(0, 0, -780),
      new THREE.Vector3(190, 2, -960),
      new THREE.Vector3(560, 5, -960),
      new THREE.Vector3(880, 10, -920),
      new THREE.Vector3(960, 11, -600),
      new THREE.Vector3(820, 7, -380),
      new THREE.Vector3(980, 4, -140),
      new THREE.Vector3(960, 1, 240),
      new THREE.Vector3(820, 0, 560),
      new THREE.Vector3(580, 2, 580),
      new THREE.Vector3(540, 4, 860),
      new THREE.Vector3(340, 2, 1020),
      new THREE.Vector3(40, 0, 980),
      new THREE.Vector3(-40, 0, 680),
      new THREE.Vector3(0, 0, 360),
      new THREE.Vector3(0, 0, 180),
    ];
  }
  // Easy — Sunset Coastal Highway (~6.2 km, wide sweeping bends & fast straightaways)
  return [
    new THREE.Vector3(0, 1.5, 0),
    new THREE.Vector3(0, 2.0, -380),
    new THREE.Vector3(10, 3.0, -760),
    new THREE.Vector3(180, 6.0, -980),
    new THREE.Vector3(520, 10.0, -1020),
    new THREE.Vector3(840, 13.0, -820),
    new THREE.Vector3(960, 10.0, -450),
    new THREE.Vector3(880, 6.0, -50),
    new THREE.Vector3(740, 4.0, 340),
    new THREE.Vector3(840, 7.5, 700),
    new THREE.Vector3(660, 9.0, 1010),
    new THREE.Vector3(280, 6.5, 1040),
    new THREE.Vector3(-30, 3.5, 840),
    new THREE.Vector3(-55, 2.0, 470),
    new THREE.Vector3(0, 1.5, 210),
  ];
}

const WORLD_UP = new THREE.Vector3(0, 1, 0);

function buildFrame(curve: THREE.CatmullRomCurve3, s: number, length: number): TrackFrame {
  const u = (((s % length) + length) % length) / length;
  const point = curve.getPointAt(u);
  const tangent = curve.getTangentAt(u).normalize();
  const right = new THREE.Vector3().crossVectors(tangent, WORLD_UP).normalize();
  const up = new THREE.Vector3().crossVectors(right, tangent).normalize();
  return { s: ((s % length) + length) % length, point, tangent, right, up };
}

function createRibbonGeometry(
  samples: TrackFrame[],
  offsetLeft: number,
  offsetRight: number,
  yLeft: number,
  yRight: number,
  uRepeat: number,
  vRepeatTotal: number
): THREE.BufferGeometry {
  const n = samples.length;
  const positions = new Float32Array((n + 1) * 2 * 3);
  const uvs = new Float32Array((n + 1) * 2 * 2);
  const indices: number[] = [];

  for (let i = 0; i <= n; i++) {
    const f = samples[i % n];
    const pL = new THREE.Vector3().copy(f.point).addScaledVector(f.right, offsetLeft);
    pL.y += yLeft;
    const pR = new THREE.Vector3().copy(f.point).addScaledVector(f.right, offsetRight);
    pR.y += yRight;

    const vi = i * 6;
    positions[vi] = pL.x;
    positions[vi + 1] = pL.y;
    positions[vi + 2] = pL.z;
    positions[vi + 3] = pR.x;
    positions[vi + 4] = pR.y;
    positions[vi + 5] = pR.z;

    const v = (i / n) * vRepeatTotal;
    const ti = i * 4;
    uvs[ti] = 0;
    uvs[ti + 1] = v;
    uvs[ti + 2] = uRepeat;
    uvs[ti + 3] = v;

    if (i < n) {
      const a = i * 2;
      const b = a + 1;
      const c = a + 2;
      const d = a + 3;
      indices.push(a, b, c, b, d, c);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

function createVergeRibbonGeometry(
  samples: TrackFrame[],
  side: -1 | 1,
  innerDist: number,
  outerDist: number,
  yInner: number,
  yOuter: number,
  vRepeatTotal: number
): THREE.BufferGeometry {
  const n = samples.length;
  const positions = new Float32Array((n + 1) * 2 * 3);
  const uvs = new Float32Array((n + 1) * 2 * 2);
  const indices: number[] = [];

  for (let i = 0; i <= n; i++) {
    const f = samples[i % n];
    const pIn = new THREE.Vector3().copy(f.point).addScaledVector(f.right, side * innerDist);
    pIn.y += yInner;
    const pOut = new THREE.Vector3().copy(f.point).addScaledVector(f.right, side * outerDist);
    pOut.y += yOuter;

    const vi = i * 6;
    positions[vi] = pIn.x;
    positions[vi + 1] = pIn.y;
    positions[vi + 2] = pIn.z;
    positions[vi + 3] = pOut.x;
    positions[vi + 4] = pOut.y;
    positions[vi + 5] = pOut.z;

    const v = (i / n) * vRepeatTotal;
    const ti = i * 4;
    uvs[ti] = 0;
    uvs[ti + 1] = v;
    uvs[ti + 2] = 1;
    uvs[ti + 3] = v;

    if (i < n) {
      const a = i * 2;
      const b = a + 1;
      const c = a + 2;
      const d = a + 3;
      if (side === 1) {
        indices.push(a, b, c, b, d, c);
      } else {
        indices.push(a, c, b, b, c, d);
      }
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/** High-contrast red/white chevron braking zone marker board texture. */
function createBrakingChevronTexture(maxAniso: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#0f172a';
  ctx.fillRect(0, 0, 256, 128);
  ctx.strokeStyle = '#ef4444';
  ctx.lineWidth = 8;
  ctx.strokeRect(4, 4, 248, 120);

  // Double bold yellow/white chevrons
  ctx.fillStyle = '#f8fafc';
  for (const offset of [28, 134]) {
    ctx.beginPath();
    ctx.moveTo(offset, 18);
    ctx.lineTo(offset + 44, 18);
    ctx.lineTo(offset + 90, 64);
    ctx.lineTo(offset + 44, 110);
    ctx.lineTo(offset, 110);
    ctx.lineTo(offset + 46, 64);
    ctx.closePath();
    ctx.fill();
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = Math.min(8, maxAniso);
  return tex;
}

/** High-contrast checkered flag texture for Start/Finish grandstand banners. */
function createFlagCheckeredTexture(maxAniso: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 64;
  const ctx = canvas.getContext('2d')!;
  const size = 16;
  for (let y = 0; y < 64; y += size) {
    for (let x = 0; x < 128; x += size) {
      ctx.fillStyle = (x / size + y / size) % 2 === 0 ? '#f8fafc' : '#09090b';
      ctx.fillRect(x, y, size, size);
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = Math.min(4, maxAniso);
  return tex;
}

export function buildTrack(spec: TrackSpec, maxAniso: number): BuiltTrack {
  const group = new THREE.Group();
  const disposables: Array<{ dispose: () => void }> = [];
  const trackRes = <T extends { dispose: () => void }>(r: T): T => {
    disposables.push(r);
    return r;
  };

  const controlPts = getControlPoints(spec.id);
  const curve = new THREE.CatmullRomCurve3(controlPts, true, 'catmullrom', 0.44);
  const length = curve.getLength();
  const roadWidth = spec.roadWidth;
  const halfWidth = roadWidth / 2;

  const sampleCount = 680;
  const samples: TrackFrame[] = [];
  for (let i = 0; i < sampleCount; i++) {
    samples.push(buildFrame(curve, (i / sampleCount) * length, length));
  }

  // Compute signed curvature per sample for braking zone markers & apex grandstand placement
  const curvatures = new Float32Array(sampleCount);
  const turnSides = new Int8Array(sampleCount);
  for (let i = 0; i < sampleCount; i++) {
    const prev = samples[(i - 4 + sampleCount) % sampleCount];
    const next = samples[(i + 4) % sampleCount];
    const dot = THREE.MathUtils.clamp(prev.tangent.dot(next.tangent), -1, 1);
    curvatures[i] = Math.acos(dot); // radians turned over 8 samples
    const crossY = prev.tangent.x * next.tangent.z - prev.tangent.z * next.tangent.x;
    turnSides[i] = crossY >= 0 ? -1 : 1; // outer barrier side for chevron facing oncoming traffic
  }

  // Minimap 2D points
  let minX = Infinity,
    maxX = -Infinity,
    minZ = Infinity,
    maxZ = -Infinity;
  for (const f of samples) {
    if (f.point.x < minX) minX = f.point.x;
    if (f.point.x > maxX) maxX = f.point.x;
    if (f.point.z < minZ) minZ = f.point.z;
    if (f.point.z > maxZ) maxZ = f.point.z;
  }
  const span = Math.max(maxX - minX, maxZ - minZ, 1);
  const minimapPoints: Array<{ x: number; y: number }> = [];
  for (let i = 0; i < sampleCount; i += 6) {
    const f = samples[i];
    const x = 10 + ((f.point.x - minX) / span) * 80 + ((span - (maxX - minX)) / (2 * span)) * 80;
    const y = 10 + ((f.point.z - minZ) / span) * 80 + ((span - (maxZ - minZ)) / (2 * span)) * 80;
    minimapPoints.push({ x, y });
  }

  // 1. Rich HDRI-style Procedural Sky Dome scaled for ~6.5 km circuits
  const skyTexture = trackRes(createSkyTexture(spec));
  const skyGeo = trackRes(new THREE.SphereGeometry(3000, 42, 24));
  const skyMat = trackRes(
    new THREE.MeshBasicMaterial({
      map: skyTexture,
      side: THREE.BackSide,
      fog: false,
      depthWrite: false,
    })
  );
  group.add(new THREE.Mesh(skyGeo, skyMat));

  // Crisp solar / lunar disc aligned to lighting vector
  const sunDiscGeo = trackRes(new THREE.CircleGeometry(84, 32));
  const sunDiscMat = trackRes(
    new THREE.MeshBasicMaterial({
      color: spec.isNight ? 0xe2e8f0 : 0xffdfab,
      fog: false,
      transparent: true,
      opacity: spec.isNight ? 0.72 : 0.92,
    })
  );
  const sunDisc = new THREE.Mesh(sunDiscGeo, sunDiscMat);
  sunDisc.position.set(spec.sunPosition[0] * 9.5, spec.sunPosition[1] * 6.5, spec.sunPosition[2] * 9.5);
  sunDisc.lookAt(0, 0, 0);
  group.add(sunDisc);

  // Shimmering sunset ocean / city harbor / alpine valley floor
  const groundGeo = trackRes(new THREE.PlaneGeometry(7000, 7000));
  groundGeo.rotateX(-Math.PI / 2);
  const valleyGrassTex =
    spec.id === 'alpine' ? trackRes(createMeadowGroundTexture(maxAniso, spec.isNight)) : null;
  const groundMat = trackRes(
    new THREE.MeshStandardMaterial({
      color: valleyGrassTex ? 0xffffff : spec.groundColor,
      map: valleyGrassTex,
      roughness: spec.id === 'amalfi' ? 0.14 : spec.id === 'tokyo' ? 0.24 : 0.95,
      metalness: spec.id === 'amalfi' ? 0.76 : spec.id === 'tokyo' ? 0.45 : 0.02,
      envMapIntensity: spec.id === 'amalfi' ? 2.1 : 0.9,
    })
  );
  const ground = new THREE.Mesh(groundGeo, groundMat);
  ground.position.y = -4.2;
  ground.receiveShadow = true;
  group.add(ground);

  // Elevated roadbed embankment supporting elevation climbs/hairpins
  const baseDeckGeo = trackRes(
    createRibbonGeometry(samples, -halfWidth - 6.8, halfWidth + 6.8, -0.35, -0.35, 1, 1)
  );
  const baseWallLeftGeo = trackRes(
    createRibbonGeometry(samples, -halfWidth - 6.8, -halfWidth - 10.2, -0.35, -14.0, 1, 1)
  );
  const baseWallRightGeo = trackRes(
    createRibbonGeometry(samples, halfWidth + 10.2, halfWidth + 6.8, -14.0, -0.35, 1, 1)
  );
  const embankmentMat = trackRes(
    new THREE.MeshStandardMaterial({
      color: spec.id === 'amalfi' ? 0x6b6f78 : spec.id === 'alpine' ? 0x454f52 : 0x1e2433,
      roughness: 0.9,
      metalness: 0.08,
      side: THREE.DoubleSide,
    })
  );
  group.add(new THREE.Mesh(baseDeckGeo, embankmentMat));
  group.add(new THREE.Mesh(baseWallLeftGeo, embankmentMat));
  group.add(new THREE.Mesh(baseWallRightGeo, embankmentMat));

  // 2. Photorealistic PBR Asphalt Road with crisp lane & center markings
  const asphaltMaps = createAsphaltPbrMaps(maxAniso, spec.isNight);
  trackRes(asphaltMaps.albedo);
  trackRes(asphaltMaps.bump);
  trackRes(asphaltMaps.roughness);
  const roadGeo = trackRes(
    createRibbonGeometry(samples, -halfWidth, halfWidth, 0, 0, 1, Math.round(length / 26))
  );
  const roadMat = trackRes(
    new THREE.MeshStandardMaterial({
      map: asphaltMaps.albedo,
      bumpMap: asphaltMaps.bump,
      bumpScale: 0.045,
      roughnessMap: asphaltMaps.roughness,
      roughness: spec.isNight ? 0.62 : 0.94,
      metalness: spec.isNight ? 0.28 : 0.1,
      envMapIntensity: spec.isNight ? 1.4 : 0.9,
    })
  );
  const roadMesh = new THREE.Mesh(roadGeo, roadMat);
  roadMesh.receiveShadow = true;
  group.add(roadMesh);

  // Beveled red-and-white / amber-black racing curbs
  const curbTex = trackRes(createCurbTexture(spec.curbA, spec.curbB, maxAniso));
  const curbMat = trackRes(
    new THREE.MeshStandardMaterial({
      map: curbTex,
      roughness: 0.58,
      metalness: 0.05,
      side: THREE.DoubleSide,
    })
  );
  const curbL = new THREE.Mesh(
    trackRes(
      createRibbonGeometry(
        samples,
        -halfWidth - 1.25,
        -halfWidth + 0.04,
        0.1,
        0.02,
        1,
        Math.round(length / 9)
      )
    ),
    curbMat
  );
  const curbR = new THREE.Mesh(
    trackRes(
      createRibbonGeometry(
        samples,
        halfWidth - 0.04,
        halfWidth + 1.25,
        0.02,
        0.1,
        1,
        Math.round(length / 9)
      )
    ),
    curbMat
  );
  curbL.receiveShadow = true;
  curbR.receiveShadow = true;
  group.add(curbL, curbR);

  // Narrow concrete shoulder strip
  const sidewalkTex = trackRes(createConcreteSidewalkTexture(maxAniso));
  const sidewalkMat = trackRes(
    new THREE.MeshStandardMaterial({
      map: sidewalkTex,
      roughness: 0.84,
      metalness: 0.04,
      side: THREE.DoubleSide,
    })
  );
  const swL = new THREE.Mesh(
    trackRes(
      createRibbonGeometry(
        samples,
        -halfWidth - 2.4,
        -halfWidth - 1.25,
        0.14,
        0.12,
        0.5,
        Math.round(length / 14)
      )
    ),
    sidewalkMat
  );
  const swR = new THREE.Mesh(
    trackRes(
      createRibbonGeometry(
        samples,
        halfWidth + 1.25,
        halfWidth + 2.4,
        0.12,
        0.14,
        0.5,
        Math.round(length / 14)
      )
    ),
    sidewalkMat
  );
  swL.receiveShadow = true;
  swR.receiveShadow = true;
  group.add(swL, swR);

  // Grass / dirt shoulders extending well past guardrails
  const vergeInner = halfWidth + 2.3;
  const vergeOuter = halfWidth + 24.0;
  const vergeYInner = 0.14;
  const vergeYOuter = -1.85;
  const vergeTex = trackRes(createGrassVergeTexture(maxAniso, spec.isNight));
  const vergeMat = trackRes(
    new THREE.MeshStandardMaterial({
      map: vergeTex,
      roughness: 0.94,
      metalness: 0.02,
      side: THREE.DoubleSide,
    })
  );
  const vergeL = new THREE.Mesh(
    trackRes(
      createVergeRibbonGeometry(
        samples,
        -1,
        vergeInner,
        vergeOuter,
        vergeYInner,
        vergeYOuter,
        Math.round(length / 18)
      )
    ),
    vergeMat
  );
  const vergeR = new THREE.Mesh(
    trackRes(
      createVergeRibbonGeometry(
        samples,
        1,
        vergeInner,
        vergeOuter,
        vergeYInner,
        vergeYOuter,
        Math.round(length / 18)
      )
    ),
    vergeMat
  );
  vergeL.receiveShadow = true;
  vergeR.receiveShadow = true;
  group.add(vergeL, vergeR);

  // Outer bank skirt dipping smoothly into ground
  const bankL = new THREE.Mesh(
    trackRes(
      createVergeRibbonGeometry(
        samples,
        -1,
        vergeOuter - 0.1,
        vergeOuter + 10.5,
        vergeYOuter,
        -6.5,
        Math.round(length / 22)
      )
    ),
    vergeMat
  );
  const bankR = new THREE.Mesh(
    trackRes(
      createVergeRibbonGeometry(
        samples,
        1,
        vergeOuter - 0.1,
        vergeOuter + 10.5,
        vergeYOuter,
        -6.5,
        Math.round(length / 22)
      )
    ),
    vergeMat
  );
  bankL.receiveShadow = true;
  bankR.receiveShadow = true;
  group.add(bankL, bankR);

  const getVergeSurfaceY = (roadY: number, absDist: number): number => {
    if (absDist <= vergeInner) return roadY + vergeYInner;
    if (absDist <= vergeOuter) {
      const t = (absDist - vergeInner) / (vergeOuter - vergeInner);
      return roadY + THREE.MathUtils.lerp(vergeYInner, vergeYOuter, t);
    }
    const t = THREE.MathUtils.clamp((absDist - vergeOuter) / 10.5, 0, 1);
    return Math.max(roadY + THREE.MathUtils.lerp(vergeYOuter, -6.5, t), -4.2);
  };

  // Instanced storm drains recessed along road gutter
  const dummy = new THREE.Object3D();
  const drainGeo = trackRes(new THREE.BoxGeometry(0.55, 0.04, 1.2));
  const drainMat = trackRes(
    new THREE.MeshStandardMaterial({ color: 0x1e242c, metalness: 0.72, roughness: 0.45 })
  );
  const drainStep = 10;
  const drainCount = Math.floor(sampleCount / drainStep) * 2;
  const drains = new THREE.InstancedMesh(drainGeo, drainMat, drainCount);
  let di = 0;
  for (let i = 0; i < sampleCount && di + 1 < drainCount; i += drainStep) {
    const f = samples[i];
    const yaw = Math.atan2(-f.tangent.x, -f.tangent.z);
    for (const side of [-1, 1]) {
      dummy.position.copy(f.point).addScaledVector(f.right, side * (halfWidth - 0.35));
      dummy.position.y += 0.025;
      dummy.rotation.set(0, yaw, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      drains.setMatrixAt(di++, dummy.matrix);
    }
  }
  drains.count = di;
  drains.instanceMatrix.needsUpdate = true;
  drains.computeBoundingSphere();
  group.add(drains);

  // Metallic double-rib Armco guardrails + instanced posts & amber reflectors
  const railMat = trackRes(
    new THREE.MeshStandardMaterial({
      color: spec.isNight ? 0x64748b : 0x94a3b8,
      metalness: 0.86,
      roughness: 0.28,
      envMapIntensity: 1.05,
      side: THREE.DoubleSide,
    })
  );
  group.add(
    new THREE.Mesh(
      trackRes(createRibbonGeometry(samples, -halfWidth - 2.2, -halfWidth - 2.2, 0.44, 0.74, 1, 1)),
      railMat
    ),
    new THREE.Mesh(
      trackRes(createRibbonGeometry(samples, halfWidth + 2.2, halfWidth + 2.2, 0.44, 0.74, 1, 1)),
      railMat
    ),
    new THREE.Mesh(
      trackRes(createRibbonGeometry(samples, -halfWidth - 2.18, -halfWidth - 2.18, 0.8, 1.06, 1, 1)),
      railMat
    ),
    new THREE.Mesh(
      trackRes(createRibbonGeometry(samples, halfWidth + 2.18, halfWidth + 2.18, 0.8, 1.06, 1, 1)),
      railMat
    ),
    new THREE.Mesh(
      trackRes(createRibbonGeometry(samples, -halfWidth - 2.34, -halfWidth - 2.14, 1.06, 1.06, 1, 1)),
      railMat
    ),
    new THREE.Mesh(
      trackRes(createRibbonGeometry(samples, halfWidth + 2.14, halfWidth + 2.34, 1.06, 1.06, 1, 1)),
      railMat
    )
  );

  const postGeo = trackRes(new THREE.BoxGeometry(0.18, 1.15, 0.18));
  const postMat = trackRes(
    new THREE.MeshStandardMaterial({
      color: 0x334155,
      metalness: 0.82,
      roughness: 0.32,
      envMapIntensity: 1.0,
    })
  );
  const reflGeo = trackRes(new THREE.BoxGeometry(0.08, 0.22, 0.16));
  const reflMat = trackRes(new THREE.MeshBasicMaterial({ color: 0xf59e0b }));
  const postStep = 6;
  const maxPosts = Math.ceil(sampleCount / postStep) * 2;
  const postMesh = new THREE.InstancedMesh(postGeo, postMat, maxPosts);
  const reflMesh = new THREE.InstancedMesh(reflGeo, reflMat, maxPosts);
  let pIdx = 0;
  for (let i = 0; i < sampleCount && pIdx + 1 < maxPosts; i += postStep) {
    const f = samples[i];
    const yaw = Math.atan2(-f.tangent.x, -f.tangent.z);
    for (const side of [-1, 1]) {
      dummy.position.copy(f.point).addScaledVector(f.right, side * (halfWidth + 2.32));
      dummy.position.y += 0.48;
      dummy.rotation.set(0, yaw, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      postMesh.setMatrixAt(pIdx, dummy.matrix);

      dummy.position.copy(f.point).addScaledVector(f.right, side * (halfWidth + 2.12));
      dummy.position.y += 0.94;
      dummy.updateMatrix();
      reflMesh.setMatrixAt(pIdx, dummy.matrix);
      pIdx++;
    }
  }
  postMesh.count = pIdx;
  reflMesh.count = pIdx;
  postMesh.instanceMatrix.needsUpdate = true;
  reflMesh.instanceMatrix.needsUpdate = true;
  postMesh.computeBoundingSphere();
  reflMesh.computeBoundingSphere();
  group.add(postMesh, reflMesh);

  // Curvature-based Braking Zone Chevron Marker Boards before sharp corners (InstancedMesh)
  const chevronTex = trackRes(createBrakingChevronTexture(maxAniso));
  const chevronGeo = trackRes(new THREE.BoxGeometry(2.6, 1.35, 0.22));
  const chevronMat = trackRes(
    new THREE.MeshStandardMaterial({
      map: chevronTex,
      emissive: 0xffffff,
      emissiveMap: chevronTex,
      emissiveIntensity: spec.isNight ? 0.68 : 0.22,
      roughness: 0.42,
      metalness: 0.25,
    })
  );
  const chevronMatrices: THREE.Matrix4[] = [];
  const postSupportMatrices: THREE.Matrix4[] = [];
  const cornerThreshold = spec.id === 'alpine' ? 0.2 : spec.id === 'tokyo' ? 0.21 : 0.22;
  let lastBrakeIdx = -18;
  for (let i = 0; i < sampleCount; i++) {
    if (curvatures[i] > cornerThreshold && i - lastBrakeIdx > 10) {
      lastBrakeIdx = i;
      const side = turnSides[i];
      // Place 3 sequential braking markers leading into sharp turn + apex chevron
      for (const offset of [-10, -5, 0, 5]) {
        const idx = (i + offset + sampleCount) % sampleCount;
        const f = samples[idx];
        const bx = f.point.x + f.right.x * side * (halfWidth + 3.15);
        const bz = f.point.z + f.right.z * side * (halfWidth + 3.15);
        const yaw = Math.atan2(-f.tangent.x, -f.tangent.z);
        dummy.position.set(bx, f.point.y + 1.85, bz);
        dummy.rotation.set(0, yaw, 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        chevronMatrices.push(dummy.matrix.clone());

        dummy.position.set(bx, f.point.y + 0.9, bz);
        dummy.scale.set(0.16, 1.5, 0.16);
        dummy.updateMatrix();
        postSupportMatrices.push(dummy.matrix.clone());
      }
    }
  }
  if (chevronMatrices.length > 0) {
    const chevrons = new THREE.InstancedMesh(chevronGeo, chevronMat, chevronMatrices.length);
    const chevPosts = new THREE.InstancedMesh(postGeo, postMat, postSupportMatrices.length);
    chevronMatrices.forEach((m, idx) => chevrons.setMatrixAt(idx, m));
    postSupportMatrices.forEach((m, idx) => chevPosts.setMatrixAt(idx, m));
    chevrons.instanceMatrix.needsUpdate = true;
    chevPosts.instanceMatrix.needsUpdate = true;
    chevrons.computeBoundingSphere();
    chevPosts.computeBoundingSphere();
    group.add(chevrons, chevPosts);
  }

  // Start / Finish Checkered Strip & Illuminated Steel Truss Gantry
  const startFrame = samples[0];
  const checkTex = trackRes(createCheckeredTexture(maxAniso));
  const checkGeo = trackRes(new THREE.PlaneGeometry(roadWidth - 0.6, 4.2));
  checkGeo.rotateX(-Math.PI / 2);
  const checkMat = trackRes(
    new THREE.MeshStandardMaterial({
      map: checkTex,
      roughness: 0.58,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    })
  );
  const checkLine = new THREE.Mesh(checkGeo, checkMat);
  checkLine.position.copy(startFrame.point);
  checkLine.position.y += 0.035;
  checkLine.rotation.y = Math.atan2(-startFrame.tangent.x, -startFrame.tangent.z);
  group.add(checkLine);

  const trussMat = trackRes(
    new THREE.MeshStandardMaterial({
      color: 0x1e293b,
      metalness: 0.88,
      roughness: 0.26,
      envMapIntensity: 1.8,
    })
  );
  const gantry = new THREE.Group();
  gantry.position.copy(startFrame.point);
  gantry.rotation.y = Math.atan2(-startFrame.tangent.x, -startFrame.tangent.z);
  const pillarGeo = trackRes(new THREE.BoxGeometry(1.05, 9.4, 1.2));
  for (const sx of [-halfWidth - 2.6, halfWidth + 2.6]) {
    const p = new THREE.Mesh(pillarGeo, trussMat);
    p.position.set(sx, 4.7, 0);
    p.castShadow = true;
    gantry.add(p);
  }
  const beamSpan = roadWidth + 6.4;
  const beamGeo = trackRes(new THREE.BoxGeometry(beamSpan, 0.38, 0.38));
  for (const by of [7.1, 8.9]) {
    for (const bz of [-0.68, 0.68]) {
      const chord = new THREE.Mesh(beamGeo, trussMat);
      chord.position.set(0, by, bz);
      chord.castShadow = true;
      gantry.add(chord);
    }
  }
  const braceGeo = trackRes(new THREE.BoxGeometry(0.16, 2.5, 0.16));
  for (let bx = -halfWidth - 1.5; bx <= halfWidth + 1.5; bx += 2.2) {
    for (const bz of [-0.68, 0.68]) {
      const d1 = new THREE.Mesh(braceGeo, trussMat);
      d1.position.set(bx, 8.0, bz);
      d1.rotation.z = 0.68;
      gantry.add(d1);
    }
  }
  // Overhead illuminated gantry strip lights
  const gantryGlowMat = trackRes(
    new THREE.MeshBasicMaterial({ color: spec.isNight ? new THREE.Color(2.0, 2.2, 2.5) : 0xfef3c7 })
  );
  const gantryStrip = new THREE.Mesh(
    trackRes(new THREE.BoxGeometry(roadWidth + 1.5, 0.22, 0.45)),
    gantryGlowMat
  );
  gantryStrip.position.set(0, 6.85, 0);
  gantry.add(gantryStrip);

  const digitalBannerTex = trackRes(createDigitalRaceBannerTexture(maxAniso));
  const bannerGeo = trackRes(new THREE.PlaneGeometry(roadWidth + 2.0, 1.95));
  const bannerMat = trackRes(
    new THREE.MeshBasicMaterial({ map: digitalBannerTex, side: THREE.DoubleSide })
  );
  const bF = new THREE.Mesh(bannerGeo, bannerMat);
  bF.position.set(0, 8.0, 0.86);
  const bB = new THREE.Mesh(bannerGeo, bannerMat);
  bB.position.set(0, 8.0, -0.86);
  gantry.add(bF, bB);

  // Glowing race start light pods
  const startLightMats: THREE.MeshBasicMaterial[] = [];
  const lightHousing = new THREE.Mesh(trackRes(new THREE.BoxGeometry(6.0, 1.2, 0.5)), trussMat);
  lightHousing.position.set(0, 6.1, 0.96);
  gantry.add(lightHousing);
  const bulbGeo = trackRes(new THREE.CircleGeometry(0.38, 18));
  for (let i = 0; i < 4; i++) {
    const lm = trackRes(new THREE.MeshBasicMaterial({ color: 0x27272a }));
    startLightMats.push(lm);
    const bulb = new THREE.Mesh(bulbGeo, lm);
    bulb.position.set(-1.95 + i * 1.3, 6.1, 1.24);
    gantry.add(bulb);
  }
  group.add(gantry);

  // Pit Lane Garage Complex & VIP Hospitality Tower near Start/Finish straight
  const pitStructures: Array<{ x: number; z: number; r: number }> = [];
  const pitFrame = samples[8];
  const pitSide = -1;
  const pitDist = halfWidth + 19.5;
  const pitX = pitFrame.point.x + pitFrame.right.x * pitSide * pitDist;
  const pitZ = pitFrame.point.z + pitFrame.right.z * pitSide * pitDist;
  const pitYaw = Math.atan2(-pitFrame.tangent.x, -pitFrame.tangent.z) + Math.PI / 2;
  pitStructures.push({ x: pitX, z: pitZ, r: 34 });

  const pitGroup = new THREE.Group();
  pitGroup.position.set(pitX, pitFrame.point.y - 0.1, pitZ);
  pitGroup.rotation.y = pitYaw;

  const garageWallMat = trackRes(
    new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.65, metalness: 0.25 })
  );
  const garageTrimMat = trackRes(
    new THREE.MeshStandardMaterial({
      color: spec.id === 'amalfi' ? 0xf59e0b : spec.id === 'tokyo' ? 0x22d3ee : 0xef4444,
      roughness: 0.32,
      metalness: 0.55,
      emissive: spec.id === 'amalfi' ? 0x78350f : spec.id === 'tokyo' ? 0x0e7490 : 0x7f1d1d,
      emissiveIntensity: spec.isNight ? 0.65 : 0.18,
    })
  );
  const garageGlassMat = trackRes(
    new THREE.MeshStandardMaterial({
      color: spec.isNight ? 0x38bdf8 : 0x0f172a,
      emissive: spec.isNight ? 0xfde68a : 0x000000,
      emissiveIntensity: spec.isNight ? 0.48 : 0,
      roughness: 0.16,
      metalness: 0.85,
    })
  );
  // Main 48m pit garage building
  const garageBody = new THREE.Mesh(trackRes(new THREE.BoxGeometry(48, 6.2, 12)), garageWallMat);
  garageBody.position.set(0, 3.1, 0);
  garageBody.castShadow = true;
  garageBody.receiveShadow = true;
  pitGroup.add(garageBody);
  // Awning / fascia stripe
  const garageFascia = new THREE.Mesh(trackRes(new THREE.BoxGeometry(49.2, 0.9, 13.6)), garageTrimMat);
  garageFascia.position.set(0, 6.45, 0.6);
  pitGroup.add(garageFascia);
  // Illuminated garage bays
  const bayGeo = trackRes(new THREE.PlaneGeometry(5.6, 3.6));
  const bayMat = trackRes(
    new THREE.MeshStandardMaterial({
      color: 0x0f172a,
      emissive: 0xfef3c7,
      emissiveIntensity: spec.isNight ? 0.55 : 0.12,
      roughness: 0.4,
    })
  );
  for (let bx = -18; bx <= 18; bx += 7.2) {
    const bay = new THREE.Mesh(bayGeo, bayMat);
    bay.position.set(bx, 2.0, 6.04);
    pitGroup.add(bay);
  }
  // Upper VIP glass hospitality deck
  const vipDeck = new THREE.Mesh(trackRes(new THREE.BoxGeometry(44, 4.4, 9.5)), garageGlassMat);
  vipDeck.position.set(0, 9.1, -0.4);
  pitGroup.add(vipDeck);
  const vipRoof = new THREE.Mesh(trackRes(new THREE.BoxGeometry(46.8, 0.65, 11.4)), garageWallMat);
  vipRoof.position.set(0, 11.6, 0.2);
  pitGroup.add(vipRoof);
  group.add(pitGroup);

  // Trackside race control / VIP tower opposite pit lane near Turn 1
  const towerFrame = samples[26];
  const towerSide = 1;
  const towerDist = halfWidth + 18.0;
  const towerX = towerFrame.point.x + towerFrame.right.x * towerSide * towerDist;
  const towerZ = towerFrame.point.z + towerFrame.right.z * towerSide * towerDist;
  pitStructures.push({ x: towerX, z: towerZ, r: 18 });
  const vipTower = new THREE.Group();
  vipTower.position.set(towerX, towerFrame.point.y - 0.1, towerZ);
  vipTower.rotation.y = Math.atan2(-towerFrame.tangent.x, -towerFrame.tangent.z) - Math.PI / 2;
  const tCore = new THREE.Mesh(trackRes(new THREE.BoxGeometry(9.5, 22, 8.5)), garageWallMat);
  tCore.position.set(0, 11, 0);
  const tSuite = new THREE.Mesh(trackRes(new THREE.BoxGeometry(15.5, 5.2, 10.2)), garageGlassMat);
  tSuite.position.set(0, 20.5, 0.8);
  const tCrown = new THREE.Mesh(trackRes(new THREE.BoxGeometry(16.6, 0.85, 11.0)), garageTrimMat);
  tCrown.position.set(0, 23.5, 0.8);
  vipTower.add(tCore, tSuite, tCrown);
  group.add(vipTower);

  // Medium (Downtown Apex Grand Prix) Overhead Highway / Pedestrian Overpasses
  if (spec.id === 'tokyo') {
    const overpassIndices = [130, 315, 510];
    const overDeckMat = trackRes(
      new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.48, metalness: 0.72 })
    );
    const overGlassMat = trackRes(
      new THREE.MeshStandardMaterial({
        color: 0x0ea5e9,
        emissive: 0x0284c7,
        emissiveIntensity: 0.45,
        transparent: true,
        opacity: 0.65,
        roughness: 0.15,
        metalness: 0.85,
      })
    );
    for (const oi of overpassIndices) {
      const f = samples[oi];
      const og = new THREE.Group();
      og.position.copy(f.point);
      og.rotation.y = Math.atan2(-f.tangent.x, -f.tangent.z);

      const spanW = roadWidth + 14;
      const deck = new THREE.Mesh(trackRes(new THREE.BoxGeometry(spanW, 1.4, 7.6)), overDeckMat);
      deck.position.set(0, 12.2, 0);
      og.add(deck);

      const canopy = new THREE.Mesh(trackRes(new THREE.BoxGeometry(spanW, 3.1, 6.2)), overGlassMat);
      canopy.position.set(0, 14.4, 0);
      og.add(canopy);

      const roofCap = new THREE.Mesh(trackRes(new THREE.BoxGeometry(spanW + 0.8, 0.5, 7.0)), overDeckMat);
      roofCap.position.set(0, 16.2, 0);
      og.add(roofCap);

      for (const sx of [-halfWidth - 5.2, halfWidth + 5.2]) {
        const leg = new THREE.Mesh(trackRes(new THREE.BoxGeometry(2.2, 16.5, 5.2)), overDeckMat);
        leg.position.set(sx, 8.2, 0);
        og.add(leg);
      }
      group.add(og);
    }
  }

  // Sponsor trackside billboards spaced cleanly along the long circuit
  const sponsorConfigs = [
    { title: 'APEX RUN', sub: 'GRAND PRIX SERIES', bg: '#0f172a', accent: '#f59e0b' },
    { title: 'TURBO GT', sub: 'HIGH PERFORMANCE', bg: '#7f1d1d', accent: '#facc15' },
    { title: 'CARBON PRO', sub: 'AERO ENGINEERING', bg: '#1e293b', accent: '#22d3ee' },
  ];
  const sponsorMats = sponsorConfigs.map((cfg) => {
    const tex = trackRes(createSponsorBannerTexture(cfg.title, cfg.sub, cfg.bg, cfg.accent, maxAniso));
    return trackRes(
      new THREE.MeshStandardMaterial({
        map: tex,
        emissive: 0xffffff,
        emissiveMap: tex,
        emissiveIntensity: spec.isNight ? 0.84 : 0.24,
        roughness: 0.35,
        metalness: 0.2,
      })
    );
  });
  const boardGeo = trackRes(new THREE.BoxGeometry(10.8, 3.1, 0.32));
  const boardLegGeo = trackRes(new THREE.BoxGeometry(0.28, 3.5, 0.28));
  const sponsorStep = 34;
  const sponsorPts: Array<{ x: number; z: number; r: number }> = [];
  for (let i = 16; i < sampleCount; i += sponsorStep) {
    const f = samples[i];
    const side = Math.floor(i / sponsorStep) % 2 === 0 ? 1 : -1;
    const bx = f.point.x + f.right.x * side * (halfWidth + 5.2);
    const bz = f.point.z + f.right.z * side * (halfWidth + 5.2);
    sponsorPts.push({ x: bx, z: bz, r: 6.4 });
    const sg = new THREE.Group();
    sg.position.set(bx, f.point.y + 0.16, bz);
    sg.rotation.y =
      Math.atan2(-f.tangent.x, -f.tangent.z) + (side === 1 ? -Math.PI / 2 : Math.PI / 2);
    const board = new THREE.Mesh(
      boardGeo,
      sponsorMats[Math.floor(i / sponsorStep) % sponsorMats.length]
    );
    board.position.y = 3.2;
    board.castShadow = true;
    const l1 = new THREE.Mesh(boardLegGeo, trussMat);
    l1.position.set(-3.9, 1.5, 0);
    const l2 = new THREE.Mesh(boardLegGeo, trussMat);
    l2.position.set(3.9, 1.5, 0);
    sg.add(board, l1, l2);
    group.add(sg);
  }

  // 4. Tiered Stadium Grandstands + Animated Spectators + Waving Checkered & Team Flags
  const concreteMat = trackRes(
    new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.88, metalness: 0.08 })
  );
  const seatStripMat = trackRes(
    new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.82, metalness: 0.1 })
  );
  const canopyMat = trackRes(
    new THREE.MeshStandardMaterial({
      color: 0x1e293b,
      roughness: 0.48,
      metalness: 0.58,
      envMapIntensity: 0.9,
    })
  );
  const standRailMat = trackRes(
    new THREE.MeshStandardMaterial({
      color: 0x94a3b8,
      roughness: 0.3,
      metalness: 0.85,
      envMapIntensity: 1.0,
    })
  );
  // 9 grandstands: Start/Finish stadium cluster + key corners across the extended circuit
  const standIndices = [672, 2, 16, 84, 172, 268, 376, 488, 594];
  const crowdMatrices: Array<{
    base: THREE.Matrix4;
    x: number;
    y: number;
    z: number;
    phase: number;
    color: THREE.Color;
  }> = [];
  const flagObjects: Array<{ mesh: THREE.Mesh; phase: number; baseRotZ: number }> = [];
  const crowdColors = [
    0xef4444,
    0x3b82f6,
    0xf59e0b,
    0x10b981,
    0xe2e8f0,
    0x06b6d4,
    0x64748b,
    0x991b1b,
    0x1e3a8a,
  ];
  const flagColors = [0xdc2626, 0x2563eb, 0xf59e0b, 0x0d9488];
  const checkeredFlagTex = trackRes(createFlagCheckeredTexture(maxAniso));
  const checkeredFlagMat = trackRes(
    new THREE.MeshStandardMaterial({
      map: checkeredFlagTex,
      side: THREE.DoubleSide,
      roughness: 0.72,
    })
  );
  const flagPoleGeo = trackRes(new THREE.CylinderGeometry(0.045, 0.06, 4.6, 6));
  const flagClothGeo = trackRes(new THREE.PlaneGeometry(1.65, 0.95));
  flagClothGeo.translate(0.82, 0, 0);

  const standBoxes: Array<{ x: number; z: number; r: number }> = [];
  const floodlightSpots: Array<{ x: number; y: number; z: number; yaw: number }> = [];

  for (let si = 0; si < standIndices.length; si++) {
    const f = samples[standIndices[si] % sampleCount];
    // Keep Start/Finish right-side grandstands cleanly opposite pit garage on left
    const side = si < 3 ? 1 : si % 2 === 0 ? -1 : 1;
    const dist = halfWidth + 14.5;
    const sx = f.point.x + f.right.x * side * dist;
    const sz = f.point.z + f.right.z * side * dist;
    const yaw =
      Math.atan2(-f.tangent.x, -f.tangent.z) + (side === 1 ? -Math.PI / 2 : Math.PI / 2);

    standBoxes.push({ x: sx, z: sz, r: 17.5 });
    // Floodlight towers flank stadium stands on Hard (Night Stadium) & Medium (City Night)
    if (spec.isNight && (si < 4 || si % 2 === 0)) {
      floodlightSpots.push({
        x: f.point.x + f.right.x * side * (dist + 9.0) - f.tangent.x * 16.5,
        y: f.point.y - 0.1,
        z: f.point.z + f.right.z * side * (dist + 9.0) - f.tangent.z * 16.5,
        yaw,
      });
    }

    const stand = new THREE.Group();
    stand.position.set(sx, f.point.y - 0.1, sz);
    stand.rotation.y = yaw;

    const frontWall = new THREE.Mesh(trackRes(new THREE.BoxGeometry(28.0, 1.35, 0.45)), concreteMat);
    frontWall.position.set(0, 0.67, 1.0);
    frontWall.receiveShadow = true;
    stand.add(frontWall);

    const topRail = new THREE.Mesh(trackRes(new THREE.BoxGeometry(28.0, 0.08, 0.08)), standRailMat);
    topRail.position.set(0, 1.78, 1.0);
    stand.add(topRail);

    for (let tier = 0; tier < 6; tier++) {
      const ty = 0.72 + tier * 0.88;
      const tz = -tier * 1.35;
      const step = new THREE.Mesh(trackRes(new THREE.BoxGeometry(28.0, 0.88, 1.42)), concreteMat);
      step.position.set(0, ty, tz);
      step.receiveShadow = true;
      stand.add(step);

      const bench = new THREE.Mesh(trackRes(new THREE.BoxGeometry(27.0, 0.2, 0.55)), seatStripMat);
      bench.position.set(0, ty + 0.52, tz - 0.15);
      stand.add(bench);

      for (let seat = -12.4; seat <= 12.4; seat += 1.35) {
        if (Math.abs(seat) < 0.7 || Math.abs(seat - 6.8) < 0.65 || Math.abs(seat + 6.8) < 0.65)
          continue;
        if (Math.random() > 0.72) continue;
        const localPos = new THREE.Vector3(
          seat + (Math.random() - 0.5) * 0.24,
          ty + 0.9,
          tz - 0.12
        );
        stand.updateMatrixWorld(true);
        const worldPos = localPos.applyMatrix4(stand.matrixWorld);
        crowdMatrices.push({
          base: new THREE.Matrix4().setPosition(worldPos),
          x: worldPos.x,
          y: worldPos.y,
          z: worldPos.z,
          phase: Math.random() * Math.PI * 2,
          color: new THREE.Color(crowdColors[Math.floor(Math.random() * crowdColors.length)]),
        });
      }
    }

    const backWall = new THREE.Mesh(trackRes(new THREE.BoxGeometry(28.4, 8.6, 0.45)), concreteMat);
    backWall.position.set(0, 4.3, -7.75);
    stand.add(backWall);

    for (const sxWall of [-14.0, 14.0]) {
      const sideWall = new THREE.Mesh(trackRes(new THREE.BoxGeometry(0.38, 7.6, 9.0)), concreteMat);
      sideWall.position.set(sxWall, 3.8, -3.4);
      stand.add(sideWall);
    }

    for (const cx of [-13.2, -4.4, 4.4, 13.2]) {
      const col = new THREE.Mesh(trackRes(new THREE.BoxGeometry(0.42, 9.8, 0.42)), trussMat);
      col.position.set(cx, 4.9, -7.5);
      stand.add(col);
      const arm = new THREE.Mesh(trackRes(new THREE.BoxGeometry(0.28, 0.45, 9.8)), trussMat);
      arm.position.set(cx, 9.1, -2.9);
      arm.rotation.x = 0.14;
      stand.add(arm);
    }

    const roof = new THREE.Mesh(trackRes(new THREE.BoxGeometry(29.2, 0.34, 10.6)), canopyMat);
    roof.position.set(0, 9.3, -2.8);
    roof.rotation.x = 0.14;
    stand.add(roof);

    const fascia = new THREE.Mesh(trackRes(new THREE.BoxGeometry(29.2, 0.46, 0.22)), standRailMat);
    fascia.position.set(0, 8.6, 2.4);
    stand.add(fascia);

    // Waving checkered Start/Finish & team flags along roof fascia
    for (let fx = -10; fx <= 10; fx += 10) {
      const fp = new THREE.Mesh(flagPoleGeo, trussMat);
      fp.position.set(fx, 11.4, 2.1);
      stand.add(fp);

      const isCheckered = si < 3 && fx === 0;
      const fcMat = isCheckered
        ? checkeredFlagMat
        : trackRes(
            new THREE.MeshStandardMaterial({
              color: flagColors[Math.abs(Math.floor(fx + si)) % flagColors.length],
              side: THREE.DoubleSide,
              roughness: 0.72,
            })
          );
      const fc = new THREE.Mesh(flagClothGeo, fcMat);
      fc.position.set(fx, 13.1, 2.1);
      stand.add(fc);
      flagObjects.push({ mesh: fc, phase: Math.random() * Math.PI * 2, baseRotZ: 0.05 });
    }

    group.add(stand);
  }

  // Instanced spectators cheering / bouncing
  const crowdGeo = trackRes(new THREE.CapsuleGeometry(0.17, 0.4, 4, 8));
  const crowdMat = trackRes(new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.82 }));
  const crowdMesh = new THREE.InstancedMesh(
    crowdGeo,
    crowdMat,
    Math.max(1, crowdMatrices.length)
  );
  crowdMatrices.forEach((c, idx) => {
    crowdMesh.setMatrixAt(idx, c.base);
    crowdMesh.setColorAt(idx, c.color);
  });
  crowdMesh.instanceMatrix.needsUpdate = true;
  if (crowdMesh.instanceColor) crowdMesh.instanceColor.needsUpdate = true;
  crowdMesh.computeBoundingSphere();
  group.add(crowdMesh);

  // Stadium Floodlight Towers (InstancedMesh masts + bright glowing luminaire banks)
  if (floodlightSpots.length > 0) {
    const mastGeo = trackRes(new THREE.CylinderGeometry(0.28, 0.56, 26, 8));
    const headGeo = trackRes(new THREE.BoxGeometry(7.2, 2.4, 0.65));
    const headMat = trackRes(
      new THREE.MeshBasicMaterial({ color: new THREE.Color(2.4, 2.5, 2.8) })
    );
    const masts = new THREE.InstancedMesh(mastGeo, trussMat, floodlightSpots.length);
    const panels = new THREE.InstancedMesh(headGeo, headMat, floodlightSpots.length);
    floodlightSpots.forEach((fl, idx) => {
      dummy.position.set(fl.x, fl.y + 13, fl.z);
      dummy.rotation.set(0, fl.yaw, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      masts.setMatrixAt(idx, dummy.matrix);

      dummy.position.set(fl.x, fl.y + 26.2, fl.z);
      dummy.rotation.set(0.32, fl.yaw, 0);
      dummy.updateMatrix();
      panels.setMatrixAt(idx, dummy.matrix);
    });
    masts.instanceMatrix.needsUpdate = true;
    panels.instanceMatrix.needsUpdate = true;
    masts.computeBoundingSphere();
    panels.computeBoundingSphere();
    group.add(masts, panels);
  }

  // Boost Pads distributed across the long ~6.5 km circuit
  const boostTex = trackRes(createBoostPadTexture(maxAniso));
  const boostMat = trackRes(
    new THREE.MeshBasicMaterial({
      map: boostTex,
      transparent: true,
      opacity: 0.95,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    })
  );
  const boostPads: BoostPadData[] = [
    { s: length * 0.08, lateral: -3.2, width: 3.4, length: 9.8 },
    { s: length * 0.21, lateral: 3.2, width: 3.4, length: 9.8 },
    { s: length * 0.34, lateral: 0, width: 3.6, length: 10.2 },
    { s: length * 0.47, lateral: -3.0, width: 3.4, length: 9.8 },
    { s: length * 0.6, lateral: 3.0, width: 3.4, length: 9.8 },
    { s: length * 0.72, lateral: -2.8, width: 3.4, length: 9.8 },
    { s: length * 0.84, lateral: 2.8, width: 3.4, length: 9.8 },
    { s: length * 0.93, lateral: 0, width: 3.6, length: 10.2 },
  ];
  for (const pad of boostPads) {
    const pf = buildFrame(curve, pad.s, length);
    const pm = new THREE.Mesh(
      trackRes(new THREE.PlaneGeometry(pad.width, pad.length)).rotateX(-Math.PI / 2),
      boostMat
    );
    pm.position.copy(pf.point).addScaledVector(pf.right, pad.lateral);
    pm.position.y += 0.05;
    pm.rotation.y = Math.atan2(-pf.tangent.x, -pf.tangent.z);
    group.add(pm);
  }

  const isClearOfRoad = (x: number, z: number, minClearance: number): boolean => {
    const minSq = minClearance * minClearance;
    for (let i = 0; i < sampleCount; i += 3) {
      const p = samples[i].point;
      const dx = x - p.x;
      const dz = z - p.z;
      if (dx * dx + dz * dz < minSq) return false;
    }
    return true;
  };

  // Streetlamps lining sidewalks
  const lampInterval = spec.isNight ? 8 : 14;
  const maxLamps = Math.ceil(sampleCount / lampInterval) * 2;
  const lampPoleGeo = trackRes(new THREE.CylinderGeometry(0.09, 0.15, 7.8, 6));
  const lampHeadGeo = trackRes(new THREE.BoxGeometry(1.15, 0.24, 0.44));
  const lampHeadMat = trackRes(
    new THREE.MeshBasicMaterial({
      color: spec.isNight ? new THREE.Color(2.2, 1.75, 0.72) : 0xfef3c7,
    })
  );
  const poles = new THREE.InstancedMesh(lampPoleGeo, trussMat, maxLamps);
  const heads = new THREE.InstancedMesh(lampHeadGeo, lampHeadMat, maxLamps);
  let li = 0;
  for (let i = 0; i < sampleCount && li + 1 < maxLamps; i += lampInterval) {
    const f = samples[i];
    const yaw = Math.atan2(-f.tangent.x, -f.tangent.z);
    for (const side of [-1, 1]) {
      dummy.position.copy(f.point).addScaledVector(f.right, side * (halfWidth + 3.2));
      dummy.position.y += 3.9;
      dummy.rotation.set(0, yaw, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      poles.setMatrixAt(li, dummy.matrix);

      dummy.position.copy(f.point).addScaledVector(f.right, side * (halfWidth + 2.55));
      dummy.position.y += 7.75;
      dummy.updateMatrix();
      heads.setMatrixAt(li, dummy.matrix);
      li++;
    }
  }
  poles.count = li;
  heads.count = li;
  poles.instanceMatrix.needsUpdate = true;
  heads.instanceMatrix.needsUpdate = true;
  poles.computeBoundingSphere();
  heads.computeBoundingSphere();
  group.add(poles, heads);

  // 3. Layered Multi-Archetype Buildings & Resort/City Skylines
  const buildingSlots: BuildingSlot[] = [];
  let bSeed = spec.id === 'alpine' ? 9191 : spec.id === 'tokyo' ? 8080 : 2026;
  const bRand = () => {
    bSeed = (bSeed * 1664525 + 1013904223) >>> 0;
    return bSeed / 4294967296;
  };

  const pickNearArchetype = (): BuildingArchetype => {
    const r = bRand();
    if (spec.id === 'amalfi') {
      // Coastal modern glass resorts + bright Mediterranean apartments
      return r < 0.45 ? 'glass_teal' : r < 0.72 ? 'commercial_hotel' : 'apt_stucco';
    }
    if (spec.id === 'alpine') {
      return r < 0.55 ? 'apt_stucco' : r < 0.85 ? 'apt_brick' : 'commercial_hotel';
    }
    return r < 0.48 ? 'commercial_hotel' : r < 0.78 ? 'glass_teal' : 'apt_brick';
  };

  const pickTallArchetype = (): BuildingArchetype => {
    const r = bRand();
    if (spec.id === 'tokyo') {
      return r < 0.45 ? 'glass_blue' : r < 0.82 ? 'glass_teal' : 'commercial_hotel';
    }
    return r < 0.4 ? 'glass_blue' : r < 0.72 ? 'glass_teal' : 'commercial_hotel';
  };

  const isClearOfAllStructures = (x: number, z: number, extraPad = 0): boolean => {
    for (const b of standBoxes) {
      const dx = x - b.x;
      const dz = z - b.z;
      const minR = b.r + extraPad;
      if (dx * dx + dz * dz < minR * minR) return false;
    }
    for (const ps of pitStructures) {
      const dx = x - ps.x;
      const dz = z - ps.z;
      const minR = ps.r + extraPad;
      if (dx * dx + dz * dz < minR * minR) return false;
    }
    for (const sp of sponsorPts) {
      const dx = x - sp.x;
      const dz = z - sp.z;
      const minR = sp.r + extraPad * 0.4;
      if (dx * dx + dz * dz < minR * minR) return false;
    }
    return true;
  };

  // Row 1: Mid-rise resorts, shops, apartments & hotels outside barriers
  const nearStep = spec.id === 'alpine' ? 38 : spec.id === 'amalfi' ? 24 : 18;
  for (let i = 0; i < sampleCount; i += nearStep) {
    const f = samples[i];
    const side = (Math.floor(i / nearStep) % 2 === 0 ? -1 : 1) as -1 | 1;
    const dist = halfWidth + 36 + bRand() * 24;
    const x = f.point.x + f.right.x * side * dist;
    const z = f.point.z + f.right.z * side * dist;
    if (!isClearOfRoad(x, z, halfWidth + 30) || !isClearOfAllStructures(x, z, 14)) continue;
    const arch = pickNearArchetype();
    const isApt = arch === 'apt_brick' || arch === 'apt_stucco';
    const w = 16 + bRand() * 14;
    const d = 15 + bRand() * 12;
    const h =
      spec.id === 'alpine'
        ? 18 + bRand() * 22
        : isApt
          ? 22 + bRand() * 26
          : 30 + bRand() * 44;
    const yawToRoad =
      Math.atan2(-f.tangent.x, -f.tangent.z) + (side === 1 ? -Math.PI / 2 : Math.PI / 2);

    buildingSlots.push({
      x,
      y: -4.2,
      z,
      width: w,
      height: h,
      depth: d,
      rotY: yawToRoad,
      archetype: arch,
      hasHelipad: false,
      hasNeonSign: !isApt && bRand() < (spec.isNight ? 0.72 : 0.3),
      hasAntenna: bRand() < 0.25,
      signIdx: Math.floor(bRand() * 4),
      castShadow: false,
    });
  }

  // Row 2: Towering reflective skyscrapers & coastal flagship resorts
  const tallCount = spec.id === 'tokyo' ? 56 : spec.id === 'amalfi' ? 34 : 12;
  for (let i = 0; i < tallCount; i++) {
    const f = samples[Math.floor((i / tallCount) * sampleCount)];
    const side = i % 2 === 0 ? -1 : 1;
    const dist = halfWidth + 82 + (i % 3) * 34 + bRand() * 32;
    const x = f.point.x + f.right.x * side * dist;
    const z = f.point.z + f.right.z * side * dist;
    if (!isClearOfRoad(x, z, halfWidth + 68)) continue;
    const w = 22 + bRand() * 18;
    const d = 20 + bRand() * 16;
    const h = spec.id === 'alpine' ? 42 + bRand() * 42 : 68 + bRand() * 135;
    const yawToRoad =
      Math.atan2(-f.tangent.x, -f.tangent.z) + (side === 1 ? -Math.PI / 2 : Math.PI / 2);

    buildingSlots.push({
      x,
      y: -4.2,
      z,
      width: w,
      height: h,
      depth: d,
      rotY: yawToRoad,
      archetype: pickTallArchetype(),
      hasHelipad: i % 3 === 0,
      hasNeonSign: spec.id === 'tokyo' && i % 3 === 0,
      hasAntenna: i % 2 === 0,
      signIdx: i % 4,
      castShadow: false,
    });
  }

  // Row 3: Distant horizon skyline silhouette scaled to the ~6.5 km circuit
  const horizonCount = spec.id === 'alpine' ? 8 : 30;
  for (let i = 0; i < horizonCount; i++) {
    const angle = (i / horizonCount) * Math.PI * 2;
    const rad = 1120 + bRand() * 240;
    const x = Math.cos(angle) * rad;
    const z = Math.sin(angle) * rad;
    if (!isClearOfRoad(x, z, 95)) continue;
    buildingSlots.push({
      x,
      y: -4.2,
      z,
      width: 34 + bRand() * 24,
      height: 110 + bRand() * 185,
      depth: 30 + bRand() * 22,
      rotY: angle,
      archetype: pickTallArchetype(),
      hasHelipad: i % 4 === 0,
      hasNeonSign: false,
      hasAntenna: i % 2 === 1,
      signIdx: i % 4,
      castShadow: false,
    });
  }

  const buildings = buildCitySkyline(spec, buildingSlots, maxAniso);
  group.add(buildings.group);

  // Hard — Rocky Mountain Cliffs & Outcrops (InstancedMesh) lining switchbacks
  if (spec.id === 'alpine') {
    const rockGeo = trackRes(new THREE.DodecahedronGeometry(1, 0));
    const rockMat = trackRes(
      new THREE.MeshStandardMaterial({
        color: 0x3f4a56,
        roughness: 0.94,
        metalness: 0.06,
        flatShading: true,
      })
    );
    const rockMatrices: THREE.Matrix4[] = [];
    let rSeed = 7077;
    const rRand = () => {
      rSeed = (rSeed * 1664525 + 1013904223) >>> 0;
      return rSeed / 4294967296;
    };
    for (let i = 0; i < sampleCount; i += 9) {
      const f = samples[i];
      const side = i % 2 === 0 ? -1 : 1;
      const dist = halfWidth + 24 + rRand() * 44;
      const rx = f.point.x + f.right.x * side * dist;
      const rz = f.point.z + f.right.z * side * dist;
      if (!isClearOfRoad(rx, rz, halfWidth + 20) || !isClearOfAllStructures(rx, rz, 10)) continue;
      const sx = 6 + rRand() * 16;
      const sy = 8 + rRand() * 28;
      const sz = 6 + rRand() * 15;
      dummy.position.set(rx, f.point.y + sy * 0.28 - 4.0, rz);
      dummy.rotation.set(rRand() * 0.4, rRand() * Math.PI * 2, rRand() * 0.35);
      dummy.scale.set(sx, sy, sz);
      dummy.updateMatrix();
      rockMatrices.push(dummy.matrix.clone());
    }
    if (rockMatrices.length > 0) {
      const rocks = new THREE.InstancedMesh(rockGeo, rockMat, rockMatrices.length);
      rockMatrices.forEach((m, idx) => rocks.setMatrixAt(idx, m));
      rocks.instanceMatrix.needsUpdate = true;
      rocks.computeBoundingSphere();
      group.add(rocks);
    }
  }

  // 5. Lush Multi-Species Roadside Trees, Bushes & Grass Tufts matched to each track theme
  const treeSlots: TreeSlot[] = [];
  const shrubSlots: ShrubSlot[] = [];
  const grassSlots: ShrubSlot[] = [];

  let seed = spec.id === 'alpine' ? 1337 : spec.id === 'tokyo' ? 4242 : 777;
  const rand = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };

  const pickSpecies = (): 'pine' | 'oak' | 'palm' => {
    const r = rand();
    if (spec.id === 'amalfi') {
      return r < 0.82 ? 'palm' : 'oak';
    }
    if (spec.id === 'alpine') {
      return r < 0.88 ? 'pine' : 'oak';
    }
    // Medium — Urban park oaks lining city sidewalks
    return r < 0.8 ? 'oak' : 'pine';
  };

  for (let i = 0; i < sampleCount; i += 4) {
    const f = samples[i];
    for (const side of [-1, 1]) {
      if (rand() < 0.78) {
        const edgeOffset = 3.6 + rand() * 6.2;
        const dist = halfWidth + edgeOffset;
        const x = f.point.x + f.right.x * side * dist + (rand() - 0.5) * 1.4;
        const z = f.point.z + f.right.z * side * dist + (rand() - 0.5) * 1.4;
        if (isClearOfRoad(x, z, halfWidth + 3.2) && isClearOfAllStructures(x, z, 1.0)) {
          treeSlots.push({
            x,
            y: getVergeSurfaceY(f.point.y, dist) - 0.08,
            z,
            scale: 0.85 + rand() * 0.55,
            rotY: rand() * Math.PI * 2,
            leanX: (rand() - 0.5) * 0.06,
            leanZ: (rand() - 0.5) * 0.06,
            species: pickSpecies(),
            tint: rand(),
          });
        }
      }

      if (rand() < 0.65) {
        const edgeOffset = 10.2 + rand() * 10.5;
        const dist = halfWidth + edgeOffset;
        const x = f.point.x + f.right.x * side * dist + (rand() - 0.5) * 2.2;
        const z = f.point.z + f.right.z * side * dist + (rand() - 0.5) * 2.2;
        if (isClearOfRoad(x, z, halfWidth + 7.6) && isClearOfAllStructures(x, z, 1.5)) {
          treeSlots.push({
            x,
            y: getVergeSurfaceY(f.point.y, dist) - 0.1,
            z,
            scale: 0.9 + rand() * 0.55,
            rotY: rand() * Math.PI * 2,
            leanX: (rand() - 0.5) * 0.07,
            leanZ: (rand() - 0.5) * 0.07,
            species: pickSpecies(),
            tint: rand(),
          });
        }
      }
    }
  }

  for (let i = 0; i < sampleCount; i += 2) {
    const f = samples[i];
    for (const side of [-1, 1]) {
      if (rand() < 0.52) {
        const dist = halfWidth + 3.0 + rand() * 9.0;
        const x = f.point.x + f.right.x * side * dist + (rand() - 0.5) * 1.1;
        const z = f.point.z + f.right.z * side * dist + (rand() - 0.5) * 1.1;
        if (isClearOfRoad(x, z, halfWidth + 2.8) && isClearOfAllStructures(x, z, -1.0)) {
          shrubSlots.push({
            x,
            y: getVergeSurfaceY(f.point.y, dist) - 0.06,
            z,
            scale: 0.72 + rand() * 0.78,
            rotY: rand() * Math.PI * 2,
            tint: rand(),
          });
        }
      }

      if (rand() < 0.72) {
        const dist = halfWidth + 2.6 + rand() * 6.8;
        const x = f.point.x + f.right.x * side * dist + (rand() - 0.5) * 1.5;
        const z = f.point.z + f.right.z * side * dist + (rand() - 0.5) * 1.5;
        if (isClearOfRoad(x, z, halfWidth + 2.5)) {
          grassSlots.push({
            x,
            y: getVergeSurfaceY(f.point.y, dist) - 0.05,
            z,
            scale: 0.7 + rand() * 0.75,
            rotY: rand() * Math.PI * 2,
            tint: rand(),
          });
        }
      }
    }
  }

  const foliage = buildRoadsideFoliage(spec, treeSlots, shrubSlots, grassSlots, maxAniso);
  group.add(foliage.group);

  // Distant coastal headland / mountain ridge framing horizon
  const mountainGeo = trackRes(new THREE.ConeGeometry(1, 1, 8));
  const mountainMat = trackRes(
    new THREE.MeshStandardMaterial({
      color: spec.id === 'amalfi' ? 0x8b7078 : spec.id === 'alpine' ? 0x4b5563 : 0x151c2e,
      roughness: 0.96,
      metalness: 0.02,
      flatShading: true,
    })
  );
  const peakCount = 42;
  const peaks = new THREE.InstancedMesh(mountainGeo, mountainMat, peakCount);
  for (let i = 0; i < peakCount; i++) {
    const angle = (i / peakCount) * Math.PI * 2;
    const rad = 1480 + Math.random() * 420;
    const h = spec.id === 'alpine' ? 280 + Math.random() * 340 : 120 + Math.random() * 165;
    const w = 240 + Math.random() * 180;
    dummy.position.set(Math.cos(angle) * rad, h * 0.42 - 12, Math.sin(angle) * rad);
    dummy.rotation.set(0, Math.random() * Math.PI, 0);
    dummy.scale.set(w, h, w);
    dummy.updateMatrix();
    peaks.setMatrixAt(i, dummy.matrix);
  }
  peaks.instanceMatrix.needsUpdate = true;
  peaks.computeBoundingSphere();
  group.add(peaks);

  // Real-time animated crowd cheer bounce & waving checkered/team flags
  const crowdDummy = new THREE.Object3D();
  const update = (timeSec: number) => {
    for (let i = 0; i < crowdMatrices.length; i++) {
      const c = crowdMatrices[i];
      const bounce = Math.max(0, Math.sin(timeSec * 4.4 + c.phase)) * 0.28;
      crowdDummy.position.set(c.x, c.y + bounce, c.z);
      crowdDummy.rotation.set(0, 0, Math.sin(timeSec * 3.3 + c.phase) * 0.09);
      crowdDummy.scale.set(1, 1, 1);
      crowdDummy.updateMatrix();
      crowdMesh.setMatrixAt(i, crowdDummy.matrix);
    }
    crowdMesh.instanceMatrix.needsUpdate = true;

    for (let i = 0; i < flagObjects.length; i++) {
      const f = flagObjects[i];
      f.mesh.rotation.y = Math.sin(timeSec * 5.4 + f.phase) * 0.3;
      f.mesh.rotation.z = f.baseRotZ + Math.cos(timeSec * 3.7 + f.phase) * 0.09;
    }
  };

  const getFrameAtS = (s: number, out?: TrackFrame): TrackFrame => {
    const wrapped = ((s % length) + length) % length;
    const fIdx = (wrapped / length) * sampleCount;
    const i0 = Math.floor(fIdx) % sampleCount;
    const i1 = (i0 + 1) % sampleCount;
    const alpha = fIdx - Math.floor(fIdx);
    const a = samples[i0];
    const b = samples[i1];

    const target: TrackFrame = out ?? {
      s: wrapped,
      point: new THREE.Vector3(),
      tangent: new THREE.Vector3(),
      right: new THREE.Vector3(),
      up: new THREE.Vector3(),
    };
    target.s = wrapped;
    target.point.lerpVectors(a.point, b.point, alpha);
    target.tangent.lerpVectors(a.tangent, b.tangent, alpha).normalize();
    target.right.lerpVectors(a.right, b.right, alpha).normalize();
    target.up.lerpVectors(a.up, b.up, alpha).normalize();
    return target;
  };

  const findClosestS = (pos: THREE.Vector3, hintS: number): number => {
    const centerIdx = Math.floor(((((hintS % length) + length) % length) / length) * sampleCount);
    let bestIdx = centerIdx;
    let bestDistSq = Infinity;
    const window = 32;
    for (let d = -window; d <= window; d++) {
      const idx = (centerIdx + d + sampleCount) % sampleCount;
      const p = samples[idx].point;
      const dx = pos.x - p.x;
      const dz = pos.z - p.z;
      const distSq = dx * dx + dz * dz;
      if (distSq < bestDistSq) {
        bestDistSq = distSq;
        bestIdx = idx;
      }
    }
    return (bestIdx / sampleCount) * length;
  };

  return {
    group,
    curve,
    length,
    roadWidth,
    halfWidth,
    samples,
    boostPads,
    minimapPoints,
    skyTexture,
    startLightMats,
    foliage,
    buildings,
    getFrameAtS,
    findClosestS,
    update,
    dispose: () => {
      foliage.dispose();
      buildings.dispose();
      disposables.forEach((d) => d.dispose());
    },
  };
}
