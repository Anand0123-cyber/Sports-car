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
  if (trackId === 'alpine') {
    return [
      new THREE.Vector3(0, 0, 0),
      new THREE.Vector3(0, 2, -160),
      new THREE.Vector3(-42, 8, -295),
      new THREE.Vector3(-155, 16, -340),
      new THREE.Vector3(-275, 22, -265),
      new THREE.Vector3(-335, 18, -125),
      new THREE.Vector3(-255, 12, -20),
      new THREE.Vector3(-215, 7, 105),
      new THREE.Vector3(-295, 3, 230),
      new THREE.Vector3(-225, 0, 345),
      new THREE.Vector3(-90, -1, 330),
      new THREE.Vector3(-10, 0, 225),
      new THREE.Vector3(0, 0, 115),
    ];
  }
  if (trackId === 'tokyo') {
    return [
      new THREE.Vector3(0, 0, 0),
      new THREE.Vector3(0, 0, -210),
      new THREE.Vector3(45, 3, -365),
      new THREE.Vector3(175, 8, -395),
      new THREE.Vector3(315, 6, -315),
      new THREE.Vector3(350, 2, -150),
      new THREE.Vector3(260, 0, -20),
      new THREE.Vector3(270, 3, 145),
      new THREE.Vector3(315, 6, 285),
      new THREE.Vector3(215, 4, 385),
      new THREE.Vector3(75, 1, 345),
      new THREE.Vector3(8, 0, 200),
      new THREE.Vector3(0, 0, 95),
    ];
  }
  return [
    new THREE.Vector3(0, 1.5, 0),
    new THREE.Vector3(0, 2.5, -180),
    new THREE.Vector3(58, 7, -320),
    new THREE.Vector3(188, 12, -355),
    new THREE.Vector3(310, 9, -260),
    new THREE.Vector3(325, 5, -110),
    new THREE.Vector3(220, 3.5, 10),
    new THREE.Vector3(255, 6, 155),
    new THREE.Vector3(215, 9, 295),
    new THREE.Vector3(90, 5, 345),
    new THREE.Vector3(-22, 2, 255),
    new THREE.Vector3(-6, 1.5, 120),
  ];
}

const WORLD_UP = new THREE.Vector3(0, 1, 0);

function buildFrame(curve: THREE.CatmullRomCurve3, s: number, length: number): TrackFrame {
  const u = ((s % length) + length) % length / length;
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

/**
 * Builds a lush roadside grass & dirt verge ribbon oriented so u=0 always hugs the guardrail
 * (gravel/dirt edge) and u=1 grades seamlessly outward into deep meadow grass.
 */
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

export function buildTrack(spec: TrackSpec, maxAniso: number): BuiltTrack {
  const group = new THREE.Group();
  const disposables: Array<{ dispose: () => void }> = [];
  const trackRes = <T extends { dispose: () => void }>(r: T): T => {
    disposables.push(r);
    return r;
  };

  const controlPts = getControlPoints(spec.id);
  const curve = new THREE.CatmullRomCurve3(controlPts, true, 'catmullrom', 0.45);
  const length = curve.getLength();
  const roadWidth = spec.roadWidth;
  const halfWidth = roadWidth / 2;

  const sampleCount = 360;
  const samples: TrackFrame[] = [];
  for (let i = 0; i < sampleCount; i++) {
    samples.push(buildFrame(curve, (i / sampleCount) * length, length));
  }

  // Minimap 2D points
  let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
  for (const f of samples) {
    if (f.point.x < minX) minX = f.point.x;
    if (f.point.x > maxX) maxX = f.point.x;
    if (f.point.z < minZ) minZ = f.point.z;
    if (f.point.z > maxZ) maxZ = f.point.z;
  }
  const span = Math.max(maxX - minX, maxZ - minZ, 1);
  const minimapPoints: Array<{ x: number; y: number }> = [];
  for (let i = 0; i < sampleCount; i += 4) {
    const f = samples[i];
    const x = 10 + ((f.point.x - minX) / span) * 80 + ((span - (maxX - minX)) / (2 * span)) * 80;
    const y = 10 + ((f.point.z - minZ) / span) * 80 + ((span - (maxZ - minZ)) / (2 * span)) * 80;
    minimapPoints.push({ x, y });
  }

  // 1. Rich HDRI-style Procedural Sky Dome with volumetric clouds & sun glare
  const skyTexture = trackRes(createSkyTexture(spec));
  const skyGeo = trackRes(new THREE.SphereGeometry(940, 40, 24));
  const skyMat = trackRes(
    new THREE.MeshBasicMaterial({
      map: skyTexture,
      side: THREE.BackSide,
      fog: false,
      depthWrite: false,
    })
  );
  group.add(new THREE.Mesh(skyGeo, skyMat));

  // Crisp solar/lunar disc aligned to sunlight vector (no blown-out HDR glow)
  const sunDiscGeo = trackRes(new THREE.CircleGeometry(28, 32));
  const sunDiscMat = trackRes(
    new THREE.MeshBasicMaterial({
      color: spec.isNight ? 0xe2e8f0 : 0xfff3cc,
      fog: false,
      transparent: true,
      opacity: spec.isNight ? 0.78 : 0.9,
    })
  );
  const sunDisc = new THREE.Mesh(sunDiscGeo, sunDiscMat);
  sunDisc.position.set(spec.sunPosition[0] * 3.8, spec.sunPosition[1] * 2.1, spec.sunPosition[2] * 3.8);
  sunDisc.lookAt(0, 0, 0);
  group.add(sunDisc);

  // Shimmering ocean / lush tiled meadow valley floor
  const groundGeo = trackRes(new THREE.PlaneGeometry(2400, 2400));
  groundGeo.rotateX(-Math.PI / 2);
  const valleyGrassTex = spec.id === 'alpine' ? trackRes(createMeadowGroundTexture(maxAniso, spec.isNight)) : null;
  const groundMat = trackRes(
    new THREE.MeshStandardMaterial({
      color: valleyGrassTex ? 0xffffff : spec.groundColor,
      map: valleyGrassTex,
      roughness: spec.id === 'amalfi' ? 0.16 : spec.id === 'tokyo' ? 0.24 : 0.94,
      metalness: spec.id === 'amalfi' ? 0.72 : spec.id === 'tokyo' ? 0.45 : 0.02,
      envMapIntensity: spec.id === 'amalfi' ? 1.85 : 0.95,
    })
  );
  const ground = new THREE.Mesh(groundGeo, groundMat);
  ground.position.y = -4.2;
  ground.receiveShadow = true;
  group.add(ground);

  // Elevated roadbed embankment
  const baseDeckGeo = trackRes(createRibbonGeometry(samples, -halfWidth - 6.8, halfWidth + 6.8, -0.35, -0.35, 1, 1));
  const baseWallLeftGeo = trackRes(createRibbonGeometry(samples, -halfWidth - 6.8, -halfWidth - 9.8, -0.35, -6.5, 1, 1));
  const baseWallRightGeo = trackRes(createRibbonGeometry(samples, halfWidth + 9.8, halfWidth + 6.8, -6.5, -0.35, 1, 1));
  const embankmentMat = trackRes(
    new THREE.MeshStandardMaterial({
      color: spec.id === 'amalfi' ? 0x646a73 : spec.id === 'alpine' ? 0x525c5a : 0x1e222e,
      roughness: 0.9,
      metalness: 0.08,
      side: THREE.DoubleSide,
    })
  );
  group.add(new THREE.Mesh(baseDeckGeo, embankmentMat));
  group.add(new THREE.Mesh(baseWallLeftGeo, embankmentMat));
  group.add(new THREE.Mesh(baseWallRightGeo, embankmentMat));

  // 2. Photorealistic PBR Asphalt Road (Albedo + Bump + Roughness)
  const asphaltMaps = createAsphaltPbrMaps(maxAniso, spec.isNight);
  trackRes(asphaltMaps.albedo);
  trackRes(asphaltMaps.bump);
  trackRes(asphaltMaps.roughness);
  const roadGeo = trackRes(createRibbonGeometry(samples, -halfWidth, halfWidth, 0, 0, 1, Math.round(length / 26)));
  const roadMat = trackRes(
    new THREE.MeshStandardMaterial({
      map: asphaltMaps.albedo,
      bumpMap: asphaltMaps.bump,
      bumpScale: 0.045,
      roughnessMap: asphaltMaps.roughness,
      roughness: spec.isNight ? 0.65 : 0.95,
      metalness: spec.isNight ? 0.25 : 0.1,
      envMapIntensity: spec.isNight ? 1.35 : 0.9,
    })
  );
  const roadMesh = new THREE.Mesh(roadGeo, roadMat);
  roadMesh.receiveShadow = true;
  group.add(roadMesh);

  // Beveled apex curbs
  const curbTex = trackRes(createCurbTexture(spec.curbA, spec.curbB, maxAniso));
  const curbMat = trackRes(
    new THREE.MeshStandardMaterial({
      map: curbTex,
      roughness: 0.62,
      metalness: 0.05,
      side: THREE.DoubleSide,
    })
  );
  const curbL = new THREE.Mesh(
    trackRes(createRibbonGeometry(samples, -halfWidth - 1.15, -halfWidth + 0.04, 0.09, 0.02, 1, Math.round(length / 10))),
    curbMat
  );
  const curbR = new THREE.Mesh(
    trackRes(createRibbonGeometry(samples, halfWidth - 0.04, halfWidth + 1.15, 0.02, 0.09, 1, Math.round(length / 10))),
    curbMat
  );
  curbL.receiveShadow = true;
  curbR.receiveShadow = true;
  group.add(curbL, curbR);

  // Narrow concrete shoulder strip right between curbs and guardrail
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
    trackRes(createRibbonGeometry(samples, -halfWidth - 2.35, -halfWidth - 1.15, 0.14, 0.12, 0.5, Math.round(length / 14))),
    sidewalkMat
  );
  const swR = new THREE.Mesh(
    trackRes(createRibbonGeometry(samples, halfWidth + 1.15, halfWidth + 2.35, 0.12, 0.14, 0.5, Math.round(length / 14))),
    sidewalkMat
  );
  swL.receiveShadow = true;
  swR.receiveShadow = true;
  group.add(swL, swR);

  // Lush grass & dirt verge extending well past both guardrails so trees/bushes sit flush on natural earth
  const vergeInner = halfWidth + 2.25;
  const vergeOuter = halfWidth + 22.0;
  const vergeYInner = 0.14;
  const vergeYOuter = -1.65;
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
    trackRes(createVergeRibbonGeometry(samples, -1, vergeInner, vergeOuter, vergeYInner, vergeYOuter, Math.round(length / 18))),
    vergeMat
  );
  const vergeR = new THREE.Mesh(
    trackRes(createVergeRibbonGeometry(samples, 1, vergeInner, vergeOuter, vergeYInner, vergeYOuter, Math.round(length / 18))),
    vergeMat
  );
  vergeL.receiveShadow = true;
  vergeR.receiveShadow = true;
  group.add(vergeL, vergeR);

  // Outer grass bank skirt dipping cleanly into valley ground so verges never appear floating
  const bankL = new THREE.Mesh(
    trackRes(createVergeRibbonGeometry(samples, -1, vergeOuter - 0.1, vergeOuter + 7.5, vergeYOuter, -5.2, Math.round(length / 22))),
    vergeMat
  );
  const bankR = new THREE.Mesh(
    trackRes(createVergeRibbonGeometry(samples, 1, vergeOuter - 0.1, vergeOuter + 7.5, vergeYOuter, -5.2, Math.round(length / 22))),
    vergeMat
  );
  bankL.receiveShadow = true;
  bankR.receiveShadow = true;
  group.add(bankL, bankR);

  // Helper computing exact ground height on the sloped verge at any lateral distance outside road center
  const getVergeSurfaceY = (roadY: number, absDist: number): number => {
    if (absDist <= vergeInner) return roadY + vergeYInner;
    if (absDist <= vergeOuter) {
      const t = (absDist - vergeInner) / (vergeOuter - vergeInner);
      return roadY + THREE.MathUtils.lerp(vergeYInner, vergeYOuter, t);
    }
    const t = THREE.MathUtils.clamp((absDist - vergeOuter) / 7.5, 0, 1);
    return Math.max(roadY + THREE.MathUtils.lerp(vergeYOuter, -5.2, t), -4.2);
  };

  // Storm drains recessed cleanly along the road gutter
  const drainGeo = trackRes(new THREE.BoxGeometry(0.55, 0.04, 1.2));
  const drainMat = trackRes(new THREE.MeshStandardMaterial({ color: 0x1e242c, metalness: 0.72, roughness: 0.45 }));
  const drainStep = 6;
  const drainCount = Math.floor(sampleCount / drainStep) * 2;
  const drains = new THREE.InstancedMesh(drainGeo, drainMat, drainCount);
  const dummy = new THREE.Object3D();
  let di = 0;
  for (let i = 0; i < sampleCount; i += drainStep) {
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
  drains.instanceMatrix.needsUpdate = true;
  drains.computeBoundingSphere();
  group.add(drains);

  // Metallic double-rib Armco guardrails with controlled reflections + amber reflector posts
  const railMat = trackRes(
    new THREE.MeshStandardMaterial({
      color: spec.isNight ? 0x64748b : 0x94a3b8,
      metalness: 0.86,
      roughness: 0.28,
      envMapIntensity: 1.05,
      side: THREE.DoubleSide,
    })
  );
  // Lower + upper corrugated Armco rails
  group.add(
    new THREE.Mesh(trackRes(createRibbonGeometry(samples, -halfWidth - 2.2, -halfWidth - 2.2, 0.44, 0.74, 1, 1)), railMat),
    new THREE.Mesh(trackRes(createRibbonGeometry(samples, halfWidth + 2.2, halfWidth + 2.2, 0.44, 0.74, 1, 1)), railMat),
    new THREE.Mesh(trackRes(createRibbonGeometry(samples, -halfWidth - 2.18, -halfWidth - 2.18, 0.8, 1.06, 1, 1)), railMat),
    new THREE.Mesh(trackRes(createRibbonGeometry(samples, halfWidth + 2.18, halfWidth + 2.18, 0.8, 1.06, 1, 1)), railMat),
    new THREE.Mesh(trackRes(createRibbonGeometry(samples, -halfWidth - 2.34, -halfWidth - 2.14, 1.06, 1.06, 1, 1)), railMat),
    new THREE.Mesh(trackRes(createRibbonGeometry(samples, halfWidth + 2.14, halfWidth + 2.34, 1.06, 1.06, 1, 1)), railMat)
  );

  const postGeo = trackRes(new THREE.BoxGeometry(0.18, 1.15, 0.18));
  const postMat = trackRes(
    new THREE.MeshStandardMaterial({ color: 0x334155, metalness: 0.82, roughness: 0.32, envMapIntensity: 1.0 })
  );
  const reflGeo = trackRes(new THREE.BoxGeometry(0.08, 0.22, 0.16));
  const reflMat = trackRes(
    new THREE.MeshBasicMaterial({ color: 0xf59e0b })
  );
  const postStep = 4;
  const postCount = Math.floor(sampleCount / postStep) * 2;
  const postMesh = new THREE.InstancedMesh(postGeo, postMat, postCount);
  const reflMesh = new THREE.InstancedMesh(reflGeo, reflMat, postCount);
  let pIdx = 0;
  for (let i = 0; i < sampleCount; i += postStep) {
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
  postMesh.instanceMatrix.needsUpdate = true;
  reflMesh.instanceMatrix.needsUpdate = true;
  postMesh.computeBoundingSphere();
  reflMesh.computeBoundingSphere();
  group.add(postMesh, reflMesh);

  // Start / Finish Checkered Strip & Overhead Steel Truss Gantry with glowing start lights
  const startFrame = samples[0];
  const checkTex = trackRes(createCheckeredTexture(maxAniso));
  const checkGeo = trackRes(new THREE.PlaneGeometry(roadWidth - 0.6, 3.8));
  checkGeo.rotateX(-Math.PI / 2);
  const checkMat = trackRes(
    new THREE.MeshStandardMaterial({
      map: checkTex,
      roughness: 0.62,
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
    new THREE.MeshStandardMaterial({ color: 0x1e293b, metalness: 0.88, roughness: 0.26, envMapIntensity: 1.8 })
  );
  const gantry = new THREE.Group();
  gantry.position.copy(startFrame.point);
  gantry.rotation.y = Math.atan2(-startFrame.tangent.x, -startFrame.tangent.z);
  const pillarGeo = trackRes(new THREE.BoxGeometry(0.95, 8.8, 1.15));
  for (const sx of [-halfWidth - 2.6, halfWidth + 2.6]) {
    const p = new THREE.Mesh(pillarGeo, trussMat);
    p.position.set(sx, 4.4, 0);
    p.castShadow = true;
    gantry.add(p);
  }
  const beamSpan = roadWidth + 6.4;
  const beamGeo = trackRes(new THREE.BoxGeometry(beamSpan, 0.36, 0.36));
  for (const by of [6.8, 8.5]) {
    for (const bz of [-0.65, 0.65]) {
      const chord = new THREE.Mesh(beamGeo, trussMat);
      chord.position.set(0, by, bz);
      chord.castShadow = true;
      gantry.add(chord);
    }
  }
  // Diagonal steel truss cross-braces
  const braceGeo = trackRes(new THREE.BoxGeometry(0.16, 2.35, 0.16));
  for (let bx = -halfWidth - 1.5; bx <= halfWidth + 1.5; bx += 2.2) {
    for (const bz of [-0.65, 0.65]) {
      const d1 = new THREE.Mesh(braceGeo, trussMat);
      d1.position.set(bx, 7.65, bz);
      d1.rotation.z = 0.68;
      gantry.add(d1);
    }
  }
  const digitalBannerTex = trackRes(createDigitalRaceBannerTexture(maxAniso));
  const bannerGeo = trackRes(new THREE.PlaneGeometry(roadWidth + 1.8, 1.85));
  const bannerMat = trackRes(
    new THREE.MeshBasicMaterial({ map: digitalBannerTex, side: THREE.DoubleSide })
  );
  const bF = new THREE.Mesh(bannerGeo, bannerMat);
  bF.position.set(0, 7.65, 0.84);
  const bB = new THREE.Mesh(bannerGeo, bannerMat);
  bB.position.set(0, 7.65, -0.84);
  gantry.add(bF, bB);

  // Glowing race start light pods (picked up by UnrealBloomPass!)
  const startLightMats: THREE.MeshBasicMaterial[] = [];
  const lightHousing = new THREE.Mesh(trackRes(new THREE.BoxGeometry(6.0, 1.2, 0.5)), trussMat);
  lightHousing.position.set(0, 5.95, 0.92);
  gantry.add(lightHousing);
  const bulbGeo = trackRes(new THREE.CircleGeometry(0.38, 18));
  for (let i = 0; i < 4; i++) {
    const lm = trackRes(new THREE.MeshBasicMaterial({ color: 0x27272a }));
    startLightMats.push(lm);
    const bulb = new THREE.Mesh(bulbGeo, lm);
    bulb.position.set(-1.95 + i * 1.3, 5.95, 1.19);
    gantry.add(bulb);
  }
  group.add(gantry);

  // Sponsor trackside billboards placed clearly outside guardrails
  const sponsorConfigs = [
    { title: 'SPORTS CAR RASING', sub: 'SIMULATOR SERIES', bg: '#0f172a', accent: '#f59e0b' },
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
        emissiveIntensity: spec.isNight ? 0.78 : 0.22,
        roughness: 0.35,
        metalness: 0.2,
      })
    );
  });
  const boardGeo = trackRes(new THREE.BoxGeometry(10.5, 3.0, 0.32));
  const boardLegGeo = trackRes(new THREE.BoxGeometry(0.28, 3.4, 0.28));
  for (let i = 8; i < sampleCount; i += 24) {
    const f = samples[i];
    const side = (i / 24) % 2 === 0 ? 1 : -1;
    const bx = f.point.x + f.right.x * side * (halfWidth + 5.2);
    const bz = f.point.z + f.right.z * side * (halfWidth + 5.2);
    const sg = new THREE.Group();
    sg.position.set(bx, f.point.y + 0.16, bz);
    sg.rotation.y = Math.atan2(-f.tangent.x, -f.tangent.z) + (side === 1 ? -Math.PI / 2 : Math.PI / 2);
    const board = new THREE.Mesh(boardGeo, sponsorMats[(i / 24) % sponsorMats.length]);
    board.position.y = 3.2;
    board.castShadow = true;
    const l1 = new THREE.Mesh(boardLegGeo, trussMat);
    l1.position.set(-3.8, 1.5, 0);
    const l2 = new THREE.Mesh(boardLegGeo, trussMat);
    l2.position.set(3.8, 1.5, 0);
    sg.add(board, l1, l2);
    group.add(sg);
  }

  // 4. Realistic Tiered Concrete Stadium Grandstands (#475569) + Shaded Roofs + Metallic Railings + Properly Proportioned Spectators
  const concreteMat = trackRes(new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.88, metalness: 0.08 }));
  const seatStripMat = trackRes(new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.82, metalness: 0.1 }));
  const canopyMat = trackRes(new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.48, metalness: 0.58, envMapIntensity: 0.9 }));
  const standRailMat = trackRes(new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.3, metalness: 0.85, envMapIntensity: 1.0 }));
  const standIndices = [356, 4, 16, 175, 290];
  const crowdMatrices: Array<{ base: THREE.Matrix4; x: number; y: number; z: number; phase: number; color: THREE.Color }> = [];
  const flagObjects: Array<{ mesh: THREE.Mesh; phase: number; baseRotZ: number }> = [];
  // Realistic muted spectator clothing palette (no garish bright blocks)
  const crowdColors = [0x334155, 0x475569, 0x1e3a5f, 0x7f1d1d, 0x3f6212, 0x64748b, 0x94a3b8, 0x27272a, 0x78350f];
  const flagColors = [0xb91c1c, 0x1d4ed8, 0x334155, 0x0f766e];
  const flagPoleGeo = trackRes(new THREE.CylinderGeometry(0.045, 0.06, 4.4, 6));
  const flagClothGeo = trackRes(new THREE.PlaneGeometry(1.5, 0.88));
  flagClothGeo.translate(0.75, 0, 0);

  for (let si = 0; si < standIndices.length; si++) {
    const f = samples[standIndices[si] % sampleCount];
    const side = si % 2 === 0 ? -1 : 1;
    const dist = halfWidth + 14.0;
    const sx = f.point.x + f.right.x * side * dist;
    const sz = f.point.z + f.right.z * side * dist;
    const yaw = Math.atan2(-f.tangent.x, -f.tangent.z) + (side === 1 ? -Math.PI / 2 : Math.PI / 2);

    const stand = new THREE.Group();
    stand.position.set(sx, f.point.y - 0.1, sz);
    stand.rotation.y = yaw;

    // Front concrete retaining wall + metallic safety railing
    const frontWall = new THREE.Mesh(trackRes(new THREE.BoxGeometry(26.0, 1.3, 0.45)), concreteMat);
    frontWall.position.set(0, 0.65, 1.0);
    frontWall.receiveShadow = true;
    frontWall.castShadow = true;
    stand.add(frontWall);

    const topRail = new THREE.Mesh(trackRes(new THREE.BoxGeometry(26.0, 0.08, 0.08)), standRailMat);
    topRail.position.set(0, 1.75, 1.0);
    const midRail = new THREE.Mesh(trackRes(new THREE.BoxGeometry(26.0, 0.06, 0.06)), standRailMat);
    midRail.position.set(0, 1.48, 1.0);
    stand.add(topRail, midRail);
    for (let rx = -12.5; rx <= 12.5; rx += 2.5) {
      const rp = new THREE.Mesh(trackRes(new THREE.BoxGeometry(0.07, 0.52, 0.07)), standRailMat);
      rp.position.set(rx, 1.52, 1.0);
      stand.add(rp);
    }

    // 6 tiered concrete stadium seating levels with dark seat strips & aisle railings
    for (let tier = 0; tier < 6; tier++) {
      const ty = 0.72 + tier * 0.88;
      const tz = -tier * 1.35;
      const step = new THREE.Mesh(trackRes(new THREE.BoxGeometry(26.0, 0.88, 1.42)), concreteMat);
      step.position.set(0, ty, tz);
      step.receiveShadow = true;
      step.castShadow = true;
      stand.add(step);

      const bench = new THREE.Mesh(trackRes(new THREE.BoxGeometry(25.2, 0.2, 0.55)), seatStripMat);
      bench.position.set(0, ty + 0.52, tz - 0.15);
      stand.add(bench);

      // Properly proportioned seated/standing spectator figures
      for (let seat = -11.4; seat <= 11.4; seat += 1.05) {
        if (Math.abs(seat) < 0.8 || Math.abs(seat - 6.5) < 0.65 || Math.abs(seat + 6.5) < 0.65) continue;
        if (Math.random() > 0.74) continue;
        const localPos = new THREE.Vector3(seat + (Math.random() - 0.5) * 0.22, ty + 0.9, tz - 0.12);
        stand.updateMatrixWorld(true);
        const worldPos = localPos.applyMatrix4(stand.matrixWorld);
        const m = new THREE.Matrix4().setPosition(worldPos);
        crowdMatrices.push({
          base: m,
          x: worldPos.x,
          y: worldPos.y,
          z: worldPos.z,
          phase: Math.random() * Math.PI * 2,
          color: new THREE.Color(crowdColors[Math.floor(Math.random() * crowdColors.length)]),
        });
      }
    }

    // Stepped center & side aisle metallic handrails
    for (const ax of [-6.5, 0, 6.5]) {
      const rail = new THREE.Mesh(trackRes(new THREE.BoxGeometry(0.08, 0.08, 8.8)), standRailMat);
      rail.position.set(ax, 3.85, -3.2);
      rail.rotation.x = 0.58;
      stand.add(rail);
    }

    // Steel structural side walls, rear concrete wall & angled dark shaded roof canopy
    const backWall = new THREE.Mesh(trackRes(new THREE.BoxGeometry(26.4, 8.6, 0.45)), concreteMat);
    backWall.position.set(0, 4.3, -7.75);
    backWall.castShadow = true;
    backWall.receiveShadow = true;
    stand.add(backWall);

    for (const sxWall of [-13.0, 13.0]) {
      const sideWall = new THREE.Mesh(trackRes(new THREE.BoxGeometry(0.38, 7.6, 9.0)), concreteMat);
      sideWall.position.set(sxWall, 3.8, -3.4);
      sideWall.castShadow = true;
      stand.add(sideWall);
    }

    for (const cx of [-12.4, -4.2, 4.2, 12.4]) {
      const col = new THREE.Mesh(trackRes(new THREE.BoxGeometry(0.42, 9.8, 0.42)), trussMat);
      col.position.set(cx, 4.9, -7.5);
      stand.add(col);
      // Angled cantilevered roof truss arm
      const arm = new THREE.Mesh(trackRes(new THREE.BoxGeometry(0.28, 0.45, 9.8)), trussMat);
      arm.position.set(cx, 9.1, -2.9);
      arm.rotation.x = 0.14;
      stand.add(arm);
    }

    const roof = new THREE.Mesh(trackRes(new THREE.BoxGeometry(27.2, 0.34, 10.6)), canopyMat);
    roof.position.set(0, 9.3, -2.8);
    roof.rotation.x = 0.14;
    roof.castShadow = true;
    roof.receiveShadow = true;
    stand.add(roof);

    // Subtle fascia trim strip along roof front edge
    const fascia = new THREE.Mesh(trackRes(new THREE.BoxGeometry(27.2, 0.46, 0.22)), standRailMat);
    fascia.position.set(0, 8.6, 2.4);
    stand.add(fascia);

    // Compact waving flags along top edge of grandstand roof
    for (let fx = -9; fx <= 9; fx += 9) {
      const fp = new THREE.Mesh(flagPoleGeo, trussMat);
      fp.position.set(fx, 11.4, 2.1);
      stand.add(fp);

      const fcMat = trackRes(
        new THREE.MeshStandardMaterial({
          color: flagColors[Math.abs(Math.floor(fx + si)) % flagColors.length],
          side: THREE.DoubleSide,
          roughness: 0.72,
        })
      );
      const fc = new THREE.Mesh(flagClothGeo, fcMat);
      fc.position.set(fx, 13.0, 2.1);
      stand.add(fc);
      flagObjects.push({ mesh: fc, phase: Math.random() * Math.PI * 2, baseRotZ: 0.05 });
    }

    group.add(stand);
  }

  // Smaller, realistic InstancedMesh spectator figures
  const crowdGeo = trackRes(new THREE.CapsuleGeometry(0.16, 0.38, 4, 8));
  const crowdMat = trackRes(new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.85 }));
  const crowdMesh = new THREE.InstancedMesh(crowdGeo, crowdMat, Math.max(1, crowdMatrices.length));
  crowdMatrices.forEach((c, idx) => {
    crowdMesh.setMatrixAt(idx, c.base);
    crowdMesh.setColorAt(idx, c.color);
  });
  crowdMesh.instanceMatrix.needsUpdate = true;
  if (crowdMesh.instanceColor) crowdMesh.instanceColor.needsUpdate = true;
  crowdMesh.computeBoundingSphere();
  group.add(crowdMesh);

  // Boost Pads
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
    { s: length * 0.14, lateral: -3.2, width: 3.4, length: 9.5 },
    { s: length * 0.33, lateral: 3.4, width: 3.4, length: 9.5 },
    { s: length * 0.56, lateral: 0, width: 3.6, length: 10 },
    { s: length * 0.72, lateral: -3.0, width: 3.4, length: 9.5 },
    { s: length * 0.88, lateral: 2.8, width: 3.4, length: 9.5 },
  ];
  for (const pad of boostPads) {
    const pf = buildFrame(curve, pad.s, length);
    const pm = new THREE.Mesh(trackRes(new THREE.PlaneGeometry(pad.width, pad.length)).rotateX(-Math.PI / 2), boostMat);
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
  const lampInterval = spec.isNight ? 5 : 9;
  const lampCount = Math.floor(sampleCount / lampInterval) * 2;
  const lampPoleGeo = trackRes(new THREE.CylinderGeometry(0.09, 0.15, 7.8, 6));
  const lampHeadGeo = trackRes(new THREE.BoxGeometry(1.15, 0.24, 0.44));
  const lampHeadMat = trackRes(
    new THREE.MeshBasicMaterial({
      color: spec.isNight ? new THREE.Color(2.2, 1.75, 0.65) : 0xf1f5f9,
    })
  );
  const poles = new THREE.InstancedMesh(lampPoleGeo, trussMat, lampCount);
  const heads = new THREE.InstancedMesh(lampHeadGeo, lampHeadMat, lampCount);
  let li = 0;
  for (let i = 0; i < sampleCount; i += lampInterval) {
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
  poles.instanceMatrix.needsUpdate = true;
  heads.instanceMatrix.needsUpdate = true;
  poles.computeBoundingSphere();
  heads.computeBoundingSphere();
  group.add(poles, heads);

  // 3. Layered Multi-Archetype 3D City Skyline (Skyscrapers, Hotels/Commercial, Apartments w/ 3D Balconies)
  const buildingSlots: BuildingSlot[] = [];
  let bSeed = spec.id === 'alpine' ? 9191 : spec.id === 'tokyo' ? 8080 : 2026;
  const bRand = () => {
    bSeed = (bSeed * 1664525 + 1013904223) >>> 0;
    return bSeed / 4294967296;
  };

  const pickNearArchetype = (): BuildingArchetype => {
    const r = bRand();
    if (spec.id === 'amalfi') {
      return r < 0.42 ? 'apt_stucco' : r < 0.68 ? 'apt_brick' : 'commercial_hotel';
    }
    if (spec.id === 'alpine') {
      return r < 0.5 ? 'apt_stucco' : r < 0.8 ? 'apt_brick' : 'commercial_hotel';
    }
    // Tokyo Night dense commercial & residential mid-rise avenue
    return r < 0.44 ? 'commercial_hotel' : r < 0.72 ? 'glass_teal' : 'apt_brick';
  };

  const pickTallArchetype = (): BuildingArchetype => {
    const r = bRand();
    if (spec.id === 'tokyo') {
      return r < 0.42 ? 'glass_blue' : r < 0.78 ? 'glass_teal' : 'commercial_hotel';
    }
    return r < 0.38 ? 'glass_blue' : r < 0.68 ? 'glass_teal' : r < 0.88 ? 'commercial_hotel' : 'apt_stucco';
  };

  // Row 1: Mid-rise apartments, shops & hotels framing behind the roadside trees
  const nearStep = spec.id === 'alpine' ? 18 : 12;
  for (let i = 0; i < sampleCount; i += nearStep) {
    const f = samples[i];
    const side = (Math.floor(i / nearStep) % 2 === 0 ? -1 : 1) as -1 | 1;
    const dist = halfWidth + 32 + bRand() * 20;
    const x = f.point.x + f.right.x * side * dist;
    const z = f.point.z + f.right.z * side * dist;
    if (!isClearOfRoad(x, z, halfWidth + 27)) continue;
    const arch = pickNearArchetype();
    const isApt = arch === 'apt_brick' || arch === 'apt_stucco';
    const w = 15 + bRand() * 11;
    const d = 14 + bRand() * 10;
    const h = spec.id === 'alpine' ? 18 + bRand() * 24 : isApt ? 22 + bRand() * 24 : 28 + bRand() * 34;
    const yawToRoad = Math.atan2(-f.tangent.x, -f.tangent.z) + (side === 1 ? -Math.PI / 2 : Math.PI / 2);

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
      hasNeonSign: !isApt && bRand() < (spec.isNight ? 0.65 : 0.35),
      hasAntenna: bRand() < 0.28,
      signIdx: Math.floor(bRand() * 4),
      castShadow: !spec.isNight,
    });
  }

  // Row 2: Towering reflective glass skyscrapers & flagship towers behind mid-rises
  const tallCount = spec.id === 'tokyo' ? 42 : spec.id === 'amalfi' ? 30 : 12;
  for (let i = 0; i < tallCount; i++) {
    const f = samples[Math.floor((i / tallCount) * sampleCount)];
    const side = i % 2 === 0 ? -1 : 1;
    const dist = halfWidth + 68 + (i % 3) * 26 + bRand() * 24;
    const x = f.point.x + f.right.x * side * dist;
    const z = f.point.z + f.right.z * side * dist;
    if (!isClearOfRoad(x, z, halfWidth + 56)) continue;
    const w = 19 + bRand() * 15;
    const d = 18 + bRand() * 14;
    const h = spec.id === 'alpine' ? 42 + bRand() * 44 : 58 + bRand() * 112;
    const yawToRoad = Math.atan2(-f.tangent.x, -f.tangent.z) + (side === 1 ? -Math.PI / 2 : Math.PI / 2);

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
      hasNeonSign: i % 4 === 0,
      hasAntenna: i % 2 === 0,
      signIdx: i % 4,
      castShadow: false,
    });
  }

  // Row 3: Distant horizon skyline silhouette framing the city vista
  const horizonCount = spec.id === 'alpine' ? 8 : 26;
  for (let i = 0; i < horizonCount; i++) {
    const angle = (i / horizonCount) * Math.PI * 2;
    const rad = 390 + bRand() * 105;
    const x = Math.cos(angle) * rad + 95;
    const z = Math.sin(angle) * rad;
    if (!isClearOfRoad(x, z, 72)) continue;
    buildingSlots.push({
      x,
      y: -4.2,
      z,
      width: 24 + bRand() * 18,
      height: 85 + bRand() * 140,
      depth: 22 + bRand() * 18,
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

  // 5. Lush Multi-Species 3D Roadside Forest (Pine/Cypress, Broad Oak/Maple, Palms, Bushes & Wild Grass)
  const standBoxes: Array<{ x: number; z: number; r: number }> = standIndices.map((sIdx, si) => {
    const f = samples[sIdx % sampleCount];
    const side = si % 2 === 0 ? -1 : 1;
    const dist = halfWidth + 14.0;
    return {
      x: f.point.x + f.right.x * side * dist,
      z: f.point.z + f.right.z * side * dist,
      r: 16.5,
    };
  });
  const sponsorPts: Array<{ x: number; z: number; r: number }> = [];
  for (let i = 8; i < sampleCount; i += 24) {
    const f = samples[i];
    const side = (i / 24) % 2 === 0 ? 1 : -1;
    sponsorPts.push({
      x: f.point.x + f.right.x * side * (halfWidth + 5.2),
      z: f.point.z + f.right.z * side * (halfWidth + 5.2),
      r: 6.2,
    });
  }
  const isClearOfStructures = (x: number, z: number, extraPad = 0): boolean => {
    for (const b of standBoxes) {
      const dx = x - b.x;
      const dz = z - b.z;
      const minR = b.r + extraPad;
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

  const treeSlots: TreeSlot[] = [];
  const shrubSlots: ShrubSlot[] = [];
  const grassSlots: ShrubSlot[] = [];

  // Deterministic pseudo-random helper so trackside forests stay lush and consistent
  let seed = spec.id === 'alpine' ? 1337 : spec.id === 'tokyo' ? 4242 : 777;
  const rand = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };

  const pickSpecies = (): 'pine' | 'oak' | 'palm' => {
    const r = rand();
    if (spec.id === 'amalfi') {
      return r < 0.44 ? 'palm' : r < 0.72 ? 'oak' : 'pine';
    }
    if (spec.id === 'alpine') {
      return r < 0.62 ? 'pine' : r < 0.96 ? 'oak' : 'palm';
    }
    // Tokyo Night avenue: mix of oaks, cypress/pines, and occasional ornamental palms
    return r < 0.48 ? 'oak' : r < 0.8 ? 'pine' : 'palm';
  };

  // Dense multi-row tree avenues outside curbs & guardrails (2m–14m from road/guardrail edge + outer depth)
  for (let i = 0; i < sampleCount; i += 2) {
    const f = samples[i];
    for (const side of [-1, 1]) {
      // Near roadside row: 2.8m to 8.6m past guardrail/road edge
      if (rand() < 0.78) {
        const edgeOffset = 3.2 + rand() * 5.8;
        const dist = halfWidth + edgeOffset;
        const x = f.point.x + f.right.x * side * dist + (rand() - 0.5) * 1.4;
        const z = f.point.z + f.right.z * side * dist + (rand() - 0.5) * 1.4;
        if (isClearOfRoad(x, z, halfWidth + 3.0) && isClearOfStructures(x, z, 0.8)) {
          treeSlots.push({
            x,
            y: getVergeSurfaceY(f.point.y, dist) - 0.08,
            z,
            scale: 0.8 + rand() * 0.55,
            rotY: rand() * Math.PI * 2,
            leanX: (rand() - 0.5) * 0.06,
            leanZ: (rand() - 0.5) * 0.06,
            species: pickSpecies(),
            tint: rand(),
          });
        }
      }

      // Deep forest row: 8.8m to 16.5m past road edge for lush avenue depth
      if (rand() < 0.72) {
        const edgeOffset = 9.0 + rand() * 9.5;
        const dist = halfWidth + edgeOffset;
        const x = f.point.x + f.right.x * side * dist + (rand() - 0.5) * 2.2;
        const z = f.point.z + f.right.z * side * dist + (rand() - 0.5) * 2.2;
        if (isClearOfRoad(x, z, halfWidth + 7.2) && isClearOfStructures(x, z, 1.4)) {
          treeSlots.push({
            x,
            y: getVergeSurfaceY(f.point.y, dist) - 0.1,
            z,
            scale: 0.85 + rand() * 0.5,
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

  // Dense lush roadside bushes & tropical shrubs lining the dirt/grass verge
  for (let i = 0; i < sampleCount; i++) {
    const f = samples[i];
    for (const side of [-1, 1]) {
      if (rand() < 0.55) {
        const dist = halfWidth + 3.0 + rand() * 8.5;
        const x = f.point.x + f.right.x * side * dist + (rand() - 0.5) * 1.1;
        const z = f.point.z + f.right.z * side * dist + (rand() - 0.5) * 1.1;
        if (isClearOfRoad(x, z, halfWidth + 2.7) && isClearOfStructures(x, z, -1.2)) {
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

      // Wild grass tufts right outside the guardrail edge
      const tuftCount = 2;
      for (let t = 0; t < tuftCount; t++) {
        if (rand() > 0.75) continue;
        const dist = halfWidth + 2.6 + rand() * 6.8;
        const x = f.point.x + f.right.x * side * dist + (rand() - 0.5) * 1.5;
        const z = f.point.z + f.right.z * side * dist + (rand() - 0.5) * 1.5;
        if (isClearOfRoad(x, z, halfWidth + 2.4)) {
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
      color: spec.id === 'amalfi' ? 0x6b92b5 : spec.id === 'alpine' ? 0x64748b : 0x151c2e,
      roughness: 0.96,
      metalness: 0.02,
      flatShading: true,
    })
  );
  const peaks = new THREE.InstancedMesh(mountainGeo, mountainMat, 34);
  for (let i = 0; i < 34; i++) {
    const angle = (i / 34) * Math.PI * 2;
    const rad = 630 + Math.random() * 140;
    const h = spec.id === 'alpine' ? 145 + Math.random() * 155 : 66 + Math.random() * 78;
    const w = 120 + Math.random() * 90;
    dummy.position.set(Math.cos(angle) * rad, h * 0.4 - 8, Math.sin(angle) * rad);
    dummy.rotation.set(0, Math.random() * Math.PI, 0);
    dummy.scale.set(w, h, w);
    dummy.updateMatrix();
    peaks.setMatrixAt(i, dummy.matrix);
  }
  peaks.instanceMatrix.needsUpdate = true;
  peaks.computeBoundingSphere();
  group.add(peaks);

  // Real-time animated crowd cheer bounce & waving flags!
  const crowdDummy = new THREE.Object3D();
  const update = (timeSec: number) => {
    for (let i = 0; i < crowdMatrices.length; i++) {
      const c = crowdMatrices[i];
      const bounce = Math.max(0, Math.sin(timeSec * 4.2 + c.phase)) * 0.24;
      crowdDummy.position.set(c.x, c.y + bounce, c.z);
      crowdDummy.rotation.set(0, 0, Math.sin(timeSec * 3.1 + c.phase) * 0.08);
      crowdDummy.scale.set(1, 1, 1);
      crowdDummy.updateMatrix();
      crowdMesh.setMatrixAt(i, crowdDummy.matrix);
    }
    crowdMesh.instanceMatrix.needsUpdate = true;

    for (let i = 0; i < flagObjects.length; i++) {
      const f = flagObjects[i];
      f.mesh.rotation.y = Math.sin(timeSec * 5.2 + f.phase) * 0.28;
      f.mesh.rotation.z = f.baseRotZ + Math.cos(timeSec * 3.6 + f.phase) * 0.08;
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
    const centerIdx = Math.floor((((hintS % length) + length) % length) / length * sampleCount);
    let bestIdx = centerIdx;
    let bestDistSq = Infinity;
    const window = 26;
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
