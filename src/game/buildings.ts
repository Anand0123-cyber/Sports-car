import * as THREE from 'three';
import { TrackSpec } from './types';
import {
  createApartmentFacadePbrMaps,
  createCommercialHotelPbrMaps,
  createGlassSkyscraperPbrMaps,
  createHelipadTexture,
  createRooftopSignTexture,
  createStorefrontPbrMaps,
} from './textures';

export type BuildingArchetype =
  | 'glass_blue'
  | 'glass_teal'
  | 'commercial_hotel'
  | 'apt_brick'
  | 'apt_stucco';

export interface BuildingSlot {
  x: number;
  y: number;
  z: number;
  width: number;
  height: number;
  depth: number;
  rotY: number;
  archetype: BuildingArchetype;
  hasHelipad: boolean;
  hasNeonSign: boolean;
  hasAntenna: boolean;
  signIdx: number;
  castShadow: boolean;
}

export interface CustomBuildingPackInfo {
  fileName: string;
  variantCount: number;
  instanceCount: number;
}

export interface CitySkylineController {
  group: THREE.Group;
  applyCustomGlbScene: (scene: THREE.Group, fileName: string) => CustomBuildingPackInfo;
  resetToDefault: () => void;
  getCustomPackInfo: () => CustomBuildingPackInfo | null;
  dispose: () => void;
}

const _dummy = new THREE.Object3D();

/**
 * BoxGeometry whose side-face UVs are scaled proportionally to physical width/depth/height
 * so architectural window grids stay crisp and square on every building dimension.
 */
function createScaledUvBox(
  w: number,
  h: number,
  d: number,
  tileMetersX: number,
  tileMetersY: number
): THREE.BoxGeometry {
  const geo = new THREE.BoxGeometry(w, h, d);
  const uv = geo.attributes.uv as THREE.BufferAttribute;
  // Face vertex order in BoxGeometry (4 verts per face):
  // 0:+X (d x h), 1:-X (d x h), 2:+Y (w x d), 3:-Y (w x d), 4:+Z (w x h), 5:-Z (w x h)
  const faceScales: Array<[number, number]> = [
    [Math.max(1, Math.round(d / tileMetersX)), Math.max(1, Math.round(h / tileMetersY))],
    [Math.max(1, Math.round(d / tileMetersX)), Math.max(1, Math.round(h / tileMetersY))],
    [Math.max(1, Math.round(w / tileMetersX)), Math.max(1, Math.round(d / tileMetersX))],
    [Math.max(1, Math.round(w / tileMetersX)), Math.max(1, Math.round(d / tileMetersX))],
    [Math.max(1, Math.round(w / tileMetersX)), Math.max(1, Math.round(h / tileMetersY))],
    [Math.max(1, Math.round(w / tileMetersX)), Math.max(1, Math.round(h / tileMetersY))],
  ];

  for (let f = 0; f < 6; f++) {
    const [sx, sy] = faceScales[f];
    const base = f * 4;
    for (let v = 0; v < 4; v++) {
      uv.setXY(base + v, uv.getX(base + v) * sx, uv.getY(base + v) * sy);
    }
  }
  uv.needsUpdate = true;
  return geo;
}

interface ExtractedBuildingPart {
  geometry: THREE.BufferGeometry;
  material: THREE.Material;
  localMatrix: THREE.Matrix4;
  aspectWidth: number;
  aspectDepth: number;
}

interface ExtractedBuildingVariant {
  parts: ExtractedBuildingPart[];
}

function extractBuildingVariantsFromGlb(
  rootScene: THREE.Group,
  maxAniso: number
): ExtractedBuildingVariant[] {
  rootScene.updateMatrixWorld(true);

  let candidateNodes: THREE.Object3D[] = rootScene.children.filter((c) => {
    let hasMesh = false;
    c.traverse((o) => {
      if ((o as THREE.Mesh).isMesh) hasMesh = true;
    });
    return hasMesh;
  });

  // Unwrap single wrapper node typical of multi-building .glb packs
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

  if (candidateNodes.length === 0) {
    candidateNodes = [rootScene];
  }

  const variants: ExtractedBuildingVariant[] = [];

  for (const node of candidateNodes) {
    const rawMeshes: THREE.Mesh[] = [];
    node.traverse((obj) => {
      const m = obj as THREE.Mesh;
      if (m.isMesh && m.geometry && m.geometry.attributes.position) {
        rawMeshes.push(m);
      }
    });
    if (rawMeshes.length === 0) continue;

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

    // Normalize unit height = 1.0 so each BuildingSlot scales it accurately to target skyline height
    const normScale = 1 / size.y;
    const normMatrix = new THREE.Matrix4()
      .makeScale(normScale, normScale, normScale)
      .multiply(new THREE.Matrix4().makeTranslation(-center.x, -box.min.y, -center.z));

    const parts: ExtractedBuildingPart[] = [];
    for (const m of rawMeshes) {
      const geo = m.geometry.clone();
      if (!geo.attributes.normal) geo.computeVertexNormals();
      geo.computeBoundingSphere();

      const srcMat = Array.isArray(m.material) ? m.material[0] : m.material;
      const mat = srcMat ? srcMat.clone() : new THREE.MeshStandardMaterial({ color: 0x64748b });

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
        }
        mat.needsUpdate = true;
      }

      const localMatrix = new THREE.Matrix4().copy(normMatrix).multiply(m.matrixWorld);
      parts.push({
        geometry: geo,
        material: mat,
        localMatrix,
        aspectWidth: Math.max(0.25, size.x / size.y),
        aspectDepth: Math.max(0.25, size.z / size.y),
      });
    }

    if (parts.length > 0) {
      variants.push({ parts });
    }
  }

  return variants;
}

export function buildCitySkyline(
  spec: TrackSpec,
  slots: BuildingSlot[],
  maxAniso: number
): CitySkylineController {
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
  let customPackInfo: CustomBuildingPackInfo | null = null;

  // High-resolution procedural PBR architectural material library (Diffuse + Emissive + Roughness)
  const glassBlueMaps = createGlassSkyscraperPbrMaps(maxAniso, spec.isNight, 'blue');
  const glassTealMaps = createGlassSkyscraperPbrMaps(maxAniso, spec.isNight, 'teal');
  const commMaps = createCommercialHotelPbrMaps(maxAniso, spec.isNight);
  const aptBrickMaps = createApartmentFacadePbrMaps(maxAniso, spec.isNight, 'brick');
  const aptStuccoMaps = createApartmentFacadePbrMaps(maxAniso, spec.isNight, 'stucco');
  const shopMaps = createStorefrontPbrMaps(maxAniso, spec.isNight);
  [glassBlueMaps, glassTealMaps, commMaps, aptBrickMaps, aptStuccoMaps, shopMaps].forEach((m) => {
    trackDef(m.map);
    trackDef(m.emissiveMap);
    trackDef(m.roughnessMap);
  });

  const makeFacadeMat = (
    maps: ReturnType<typeof createGlassSkyscraperPbrMaps>,
    opts: { metalness: number; roughness: number; emissiveIntensity: number; envMapIntensity: number }
  ) =>
    trackDef(
      new THREE.MeshStandardMaterial({
        map: maps.map,
        emissive: 0xffffff,
        emissiveMap: maps.emissiveMap,
        emissiveIntensity: opts.emissiveIntensity,
        roughnessMap: maps.roughnessMap,
        roughness: opts.roughness,
        metalness: opts.metalness,
        envMapIntensity: opts.envMapIntensity,
      })
    );

  const facadeMats: Record<BuildingArchetype, THREE.MeshStandardMaterial> = {
    glass_blue: makeFacadeMat(glassBlueMaps, {
      metalness: 0.85,
      roughness: 0.72,
      emissiveIntensity: spec.isNight ? 1.05 : 0.25,
      envMapIntensity: 1.15,
    }),
    glass_teal: makeFacadeMat(glassTealMaps, {
      metalness: 0.84,
      roughness: 0.7,
      emissiveIntensity: spec.isNight ? 1.05 : 0.28,
      envMapIntensity: 1.18,
    }),
    commercial_hotel: makeFacadeMat(commMaps, {
      metalness: 0.28,
      roughness: 0.9,
      emissiveIntensity: spec.isNight ? 1.0 : 0.22,
      envMapIntensity: 0.75,
    }),
    apt_brick: makeFacadeMat(aptBrickMaps, {
      metalness: 0.1,
      roughness: 0.96,
      emissiveIntensity: spec.isNight ? 1.15 : 0.22,
      envMapIntensity: 0.55,
    }),
    apt_stucco: makeFacadeMat(aptStuccoMaps, {
      metalness: 0.08,
      roughness: 0.92,
      emissiveIntensity: spec.isNight ? 1.1 : 0.2,
      envMapIntensity: 0.6,
    }),
  };

  const storefrontMat = makeFacadeMat(shopMaps, {
    metalness: 0.45,
    roughness: 0.75,
    emissiveIntensity: spec.isNight ? 1.25 : 0.35,
    envMapIntensity: 0.9,
  });

  const concreteTrimMat = trackDef(
    new THREE.MeshStandardMaterial({
      color: spec.isNight ? 0x334155 : 0x7c8590,
      roughness: 0.84,
      metalness: 0.12,
    })
  );
  const darkSteelMat = trackDef(
    new THREE.MeshStandardMaterial({
      color: spec.isNight ? 0x18202c : 0x263140,
      roughness: 0.32,
      metalness: 0.86,
      envMapIntensity: 1.05,
    })
  );
  const balconyGlassMat = trackDef(
    new THREE.MeshStandardMaterial({
      color: spec.isNight ? 0x475569 : 0xbae6fd,
      roughness: 0.18,
      metalness: 0.2,
      transparent: true,
      opacity: 0.48,
      depthWrite: false,
    })
  );
  const awningMats = [
    trackDef(new THREE.MeshStandardMaterial({ color: 0xb91c1c, roughness: 0.68 })),
    trackDef(new THREE.MeshStandardMaterial({ color: 0x0f766e, roughness: 0.68 })),
    trackDef(new THREE.MeshStandardMaterial({ color: 0x1d4ed8, roughness: 0.68 })),
  ];
  const helipadTex = trackDef(createHelipadTexture(maxAniso));
  const helipadMat = trackDef(new THREE.MeshStandardMaterial({ map: helipadTex, roughness: 0.78 }));

  const beaconMat = trackDef(new THREE.MeshBasicMaterial({ color: 0xef4444 }));
  const signConfigs = [
    { label: 'APEX TOWER', accent: '#38bdf8', bg: '#091322' },
    { label: 'NOVA HOTEL', accent: '#fbbf24', bg: '#1d1409' },
    { label: 'SOLARIS', accent: '#34d399', bg: '#061a14' },
    { label: 'VERO GP', accent: '#fb7185', bg: '#1f0b12' },
  ];
  const signMats = signConfigs.map((cfg) => {
    const tex = trackDef(createRooftopSignTexture(cfg.label, cfg.accent, cfg.bg, maxAniso));
    return trackDef(new THREE.MeshBasicMaterial({ map: tex, side: THREE.DoubleSide }));
  });

  // Shared unit geometries for repeating rooftop & balcony details (minimizes memory!)
  const unitColGeo = trackDef(new THREE.BoxGeometry(1, 1, 1));
  const unitCylGeo = trackDef(new THREE.CylinderGeometry(1, 1, 1, 16));
  const unitBeaconGeo = trackDef(new THREE.SphereGeometry(0.42, 8, 6));
  const unitSignGeo = trackDef(new THREE.PlaneGeometry(1, 1));

  for (const slot of slots) {
    const { width: w, height: h, depth: d, archetype } = slot;
    const isGlass = archetype === 'glass_blue' || archetype === 'glass_teal';
    const isApt = archetype === 'apt_brick' || archetype === 'apt_stucco';
    const facadeMat = facadeMats[archetype];
    const tileX = isGlass ? 16 : isApt ? 12 : 14;
    const tileY = isGlass ? 22 : isApt ? 12 : 16;

    const b = new THREE.Group();
    b.position.set(slot.x, slot.y, slot.z);
    b.rotation.y = slot.rotY;

    // 1. Ground-level recessed lobby / illuminated storefront podium + colonnade + awning
    const podH = Math.min(isApt ? 6.2 : 10.5, h * 0.2);
    const podW = w * 1.06;
    const podD = d * 1.06;

    const podiumCore = new THREE.Mesh(
      trackDef(createScaledUvBox(podW * 0.96, podH, podD * 0.96, 10, 6.5)),
      storefrontMat
    );
    podiumCore.position.y = podH * 0.5;
    podiumCore.receiveShadow = true;
    b.add(podiumCore);

    const podiumCap = new THREE.Mesh(unitColGeo, concreteTrimMat);
    podiumCap.position.y = podH + 0.35;
    podiumCap.scale.set(podW * 1.04, 0.7, podD * 1.04);
    b.add(podiumCap);

    // Street-facing entrance canopy awning
    const awning = new THREE.Mesh(unitColGeo, awningMats[slot.signIdx % awningMats.length]);
    awning.position.set(0, podH * 0.58, podD * 0.5 + 1.05);
    awning.scale.set(podW * 0.82, 0.32, 2.3);
    awning.rotation.x = 0.2;
    b.add(awning);

    // Podium structural corner colonnade columns
    for (const cx of [-podW * 0.49, podW * 0.49]) {
      for (const cz of [-podD * 0.49, podD * 0.49]) {
        const col = new THREE.Mesh(unitColGeo, darkSteelMat);
        col.position.set(cx, podH * 0.5, cz);
        col.scale.set(0.85, podH, 0.85);
        b.add(col);
      }
    }

    // 2. Main Architectural Shaft with proportional window UVs
    const shaftH = isGlass ? h * 0.6 : isApt ? h * 0.74 : h * 0.64;
    const shaft = new THREE.Mesh(
      trackDef(createScaledUvBox(w, shaftH, d, tileX, tileY)),
      facadeMat
    );
    shaft.position.y = podH + shaftH * 0.5;
    shaft.castShadow = slot.castShadow;
    shaft.receiveShadow = true;
    b.add(shaft);

    // Vertical structural corner fins/pilasters (breaks flat box silhouette!)
    const finMat = isGlass ? darkSteelMat : concreteTrimMat;
    const finW = isGlass ? 0.95 : 1.15;
    for (const fx of [-w * 0.5, w * 0.5]) {
      for (const fz of [-d * 0.5, d * 0.5]) {
        const fin = new THREE.Mesh(unitColGeo, finMat);
        fin.position.set(fx, podH + shaftH * 0.5, fz);
        fin.scale.set(finW, shaftH + 0.4, finW);
        b.add(fin);
      }
    }

    // Protruding 3D Balconies on Contemporary Residential Apartments!
    if (isApt) {
      const floorStep = 4.6;
      const floors = Math.min(6, Math.max(2, Math.floor((shaftH - 2) / floorStep)));
      for (let fl = 0; fl < floors; fl++) {
        const by = podH + 2.8 + fl * floorStep;
        for (const side of [-1, 1]) {
          // Balcony concrete deck slab
          const deck = new THREE.Mesh(unitColGeo, concreteTrimMat);
          deck.position.set(0, by, side * (d * 0.5 + 0.75));
          deck.scale.set(w * 0.76, 0.28, 1.5);
          b.add(deck);

          // Slim translucent glass balcony guardrail
          const rail = new THREE.Mesh(unitColGeo, balconyGlassMat);
          rail.position.set(0, by + 0.62, side * (d * 0.5 + 1.42));
          rail.scale.set(w * 0.75, 0.96, 0.1);
          b.add(rail);
        }
      }
    }

    // Horizontal mid-shaft cornice belt for visual depth
    const beltY = podH + shaftH;
    const belt = new THREE.Mesh(unitColGeo, concreteTrimMat);
    belt.position.y = beltY + 0.35;
    belt.scale.set(w * 1.05, 0.75, d * 1.05);
    b.add(belt);

    // 3. Stepped Upper Setback Tier (creates authentic skyscraper & hotel silhouettes)
    const tierH = h - podH - shaftH;
    let roofY = beltY + 0.7;
    if (tierH > 4.5) {
      const tScale = isGlass ? 0.68 : isApt ? 0.8 : 0.76;
      const tw = w * tScale;
      const td = d * tScale;
      const tier = new THREE.Mesh(
        trackDef(createScaledUvBox(tw, tierH, td, tileX, tileY)),
        facadeMat
      );
      tier.position.y = beltY + tierH * 0.5;
      tier.castShadow = slot.castShadow;
      tier.receiveShadow = true;
      b.add(tier);
      roofY = beltY + tierH;

      // Rooftop crown cornice parapet
      const crown = new THREE.Mesh(unitColGeo, isGlass ? darkSteelMat : concreteTrimMat);
      crown.position.y = roofY + 0.65;
      crown.scale.set(tw * 1.06, 1.3, td * 1.06);
      b.add(crown);
      roofY += 1.3;

      // Subtle glowing perimeter crown accent strip on night/glass towers
      if (spec.isNight && isGlass) {
        const crownLed = new THREE.Mesh(
          unitColGeo,
          trackDef(
            new THREE.MeshBasicMaterial({
              color: archetype === 'glass_teal' ? 0x22d3ee : 0x60a5fa,
            })
          )
        );
        crownLed.position.y = roofY - 0.15;
        crownLed.scale.set(tw * 1.08, 0.28, td * 1.08);
        b.add(crownLed);
      }
    }

    // 4. Rooftop Architectural Details: HVAC units, Penthouse, Helipad, Antennas & Glowing Neon Signs
    const hvac = new THREE.Mesh(unitColGeo, darkSteelMat);
    hvac.position.set(-w * 0.16, roofY + 1.25, -d * 0.12);
    hvac.scale.set(w * 0.22, 2.5, d * 0.24);
    b.add(hvac);

    const hvac2 = new THREE.Mesh(unitColGeo, concreteTrimMat);
    hvac2.position.set(w * 0.16, roofY + 0.95, -d * 0.16);
    hvac2.scale.set(w * 0.16, 1.9, d * 0.18);
    b.add(hvac2);

    if (slot.hasHelipad && isGlass) {
      const pad = new THREE.Mesh(unitCylGeo, helipadMat);
      const rPad = Math.min(w, d) * 0.24;
      pad.position.set(0, roofY + 0.22, d * 0.08);
      pad.scale.set(rPad, 0.36, rPad);
      b.add(pad);
    }

    if (slot.hasAntenna) {
      const spireH = isGlass ? 16 + (slot.signIdx % 3) * 6 : 8.5;
      const spire = new THREE.Mesh(unitCylGeo, darkSteelMat);
      spire.position.set(0, roofY + spireH * 0.5, 0);
      spire.scale.set(0.28, spireH, 0.28);
      b.add(spire);

      const beacon = new THREE.Mesh(unitBeaconGeo, beaconMat);
      beacon.position.set(0, roofY + spireH + 0.2, 0);
      b.add(beacon);
    }

    if (slot.hasNeonSign) {
      const sw = Math.min(18, w * 0.78);
      const sh = sw * 0.25;
      const sy = roofY + sh * 0.5 + 1.4;
      const sz = d * 0.32;

      const sMat = signMats[slot.signIdx % signMats.length];
      const signF = new THREE.Mesh(unitSignGeo, sMat);
      signF.position.set(0, sy, sz);
      signF.scale.set(sw, sh, 1);
      b.add(signF);

      // Steel truss mounting legs behind sign
      for (const lx of [-sw * 0.32, sw * 0.32]) {
        const leg = new THREE.Mesh(unitColGeo, darkSteelMat);
        leg.position.set(lx, roofY + (sy - roofY) * 0.5, sz - 0.15);
        leg.scale.set(0.32, sy - roofY, 0.32);
        b.add(leg);
      }
    }

    defaultGroup.add(b);
  }

  const clearCustomGroup = () => {
    while (customGroup.children.length > 0) {
      customGroup.remove(customGroup.children[0]);
    }
    customDisposables.forEach((d) => d.dispose());
    customDisposables = [];
    customPackInfo = null;
  };

  const applyCustomGlbScene = (scene: THREE.Group, fileName: string): CustomBuildingPackInfo => {
    const variants = extractBuildingVariantsFromGlb(scene, maxAniso);
    if (variants.length === 0) {
      throw new Error('No 3D building meshes found inside the selected .GLB file.');
    }

    clearCustomGroup();

    const buckets: BuildingSlot[][] = variants.map(() => []);
    slots.forEach((slot, idx) => {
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
        im.castShadow = !spec.isNight;
        im.receiveShadow = true;

        bucket.forEach((s, i) => {
          // Fit imported building height cleanly to slot height while keeping realistic proportions
          const uniformScale = s.height;
          _dummy.position.set(s.x, s.y, s.z);
          _dummy.rotation.set(0, s.rotY, 0);
          _dummy.scale.set(uniformScale, uniformScale, uniformScale);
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
      instanceCount: slots.length,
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
