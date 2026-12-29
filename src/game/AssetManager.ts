import * as THREE from 'three';
import { GLTFLoader, GLTF } from 'three/addons/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/addons/loaders/DRACOLoader.js';

export const DRACO_DECODER_URL =
  'https://www.gstatic.com/draco/versioned/decoders/1.5.7/';

export const VEHICLE_URLS = {
  ferrari: [
    'https://threejs.org/examples/models/gltf/ferrari.glb',
    'https://cdn.jsdelivr.net/gh/mrdoob/three.js@dev/examples/models/gltf/ferrari.glb',
  ],
  bugatti: [
    'https://cdn.jsdelivr.net/gh/Anand0123-cyber/Bugaati@main/bugatti_eb110_super_sport_1992_by_alex.ka.%20(1).glb',
  ],
} as const;

export const DRIVER_MODEL_URLS = {
  soldier: [
    'https://threejs.org/examples/models/gltf/Soldier.glb',
    'https://cdn.jsdelivr.net/gh/mrdoob/three.js@dev/examples/models/gltf/Soldier.glb',
  ],
  michelle: [
    'https://threejs.org/examples/models/gltf/Michelle.glb',
    'https://cdn.jsdelivr.net/gh/mrdoob/three.js@dev/examples/models/gltf/Michelle.glb',
  ],
} as const;

export interface MetricNormalizeOptions {
  /** Desired height in meters (e.g. 1.76m for humanoids) */
  targetHeight?: number;
  /** Desired length (max X/Z footprint) in meters (e.g. 4.52m for vehicles) */
  targetLength?: number;
  /** Desired width (min X/Z footprint) in meters (e.g. 2.4m for track-aligned cars) */
  targetWidth?: number;
  /** Ground min.y to 0 after scaling */
  groundToZero?: boolean;
  /** Center X/Z around 0 after scaling */
  centerXZ?: boolean;
}

/**
 * Deterministic GLTF/Draco Asset Streaming Singleton (RFC-001 Section 1.1).
 * Manages a shared LoadingManager, DRACOLoader (Google 1.5.7 WASM/JS decoders),
 * GLTFLoader, promise-based caching, multi-URL fallback, and scene graph normalization.
 */
class AssetManager {
  private static instance: AssetManager | null = null;
  private loadingManager: THREE.LoadingManager;
  private dracoLoader: DRACOLoader;
  private gltfLoader: GLTFLoader;
  private cache = new Map<string, Promise<GLTF>>();
  private maxAnisotropy = 4;

  private constructor() {
    this.loadingManager = new THREE.LoadingManager();
    this.dracoLoader = new DRACOLoader(this.loadingManager);
    this.dracoLoader.setDecoderPath(DRACO_DECODER_URL);
    this.dracoLoader.setDecoderConfig({ type: 'js' });
    this.dracoLoader.preload();

    this.gltfLoader = new GLTFLoader(this.loadingManager);
    this.gltfLoader.setDRACOLoader(this.dracoLoader);
  }

  public static getInstance(): AssetManager {
    if (!AssetManager.instance) {
      AssetManager.instance = new AssetManager();
    }
    return AssetManager.instance;
  }

  public setMaxAnisotropy(aniso: number): void {
    this.maxAnisotropy = Math.max(1, Math.min(16, aniso || 4));
  }

  public getMaxAnisotropy(): number {
    return this.maxAnisotropy;
  }

  public getLoadingManager(): THREE.LoadingManager {
    return this.loadingManager;
  }

  public getGltfLoader(): GLTFLoader {
    return this.gltfLoader;
  }

  /**
   * Streams and caches a single GLB/GLTF URL with promise deduplication.
   */
  public loadGltf(url: string, onProgress?: (pct: number) => void): Promise<GLTF> {
    const cached = this.cache.get(url);
    if (cached) {
      onProgress?.(100);
      return cached;
    }

    const promise = new Promise<GLTF>((resolve, reject) => {
      this.gltfLoader.load(
        url,
        (gltf) => {
          this.normalizeSceneGraph(gltf.scene, {
            castShadow: true,
            receiveShadow: true,
            maxAnisotropy: this.maxAnisotropy,
          });
          onProgress?.(100);
          resolve(gltf);
        },
        (xhr) => {
          if (xhr.lengthComputable && xhr.total > 0) {
            onProgress?.(Math.min(99, Math.round((xhr.loaded / xhr.total) * 100)));
          }
        },
        (err) => {
          this.cache.delete(url);
          reject(err instanceof Error ? err : new Error(`Failed to load GLTF: ${url}`));
        }
      );
    });

    this.cache.set(url, promise);
    return promise;
  }

  /**
   * Attempts each URL in order until one succeeds (e.g. threejs.org -> jsDelivr CDN mirror).
   */
  public async loadGltfWithFallback(
    urls: readonly string[],
    onProgress?: (pct: number) => void
  ): Promise<GLTF> {
    let lastError: unknown = null;
    for (const url of urls) {
      try {
        return await this.loadGltf(url, onProgress);
      } catch (err) {
        lastError = err;
      }
    }
    throw lastError instanceof Error
      ? lastError
      : new Error(`All GLTF endpoints failed: ${urls.join(', ')}`);
  }

  /**
   * Traverses imported GLTF hierarchies to enforce frustum culling, shadow flags,
   * and maximum anisotropic texture filtering across all PBR maps.
   */
  public normalizeSceneGraph(
    root: THREE.Object3D,
    options?: {
      castShadow?: boolean;
      receiveShadow?: boolean;
      maxAnisotropy?: number;
    }
  ): void {
    const cast = options?.castShadow !== false;
    const receive = options?.receiveShadow !== false;
    const aniso = options?.maxAnisotropy ?? this.maxAnisotropy;

    root.traverse((obj) => {
      if (obj instanceof THREE.Mesh || obj instanceof THREE.SkinnedMesh) {
        obj.frustumCulled = true;
        obj.castShadow = cast;
        obj.receiveShadow = receive;

        const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
        for (const m of mats) {
          if (!m) continue;
          const std = m as THREE.MeshStandardMaterial;
          const maps = [
            std.map,
            std.normalMap,
            std.roughnessMap,
            std.metalnessMap,
            std.emissiveMap,
            std.aoMap,
          ];
          for (const tex of maps) {
            if (tex && tex.anisotropy !== aniso) {
              tex.anisotropy = aniso;
              tex.needsUpdate = true;
            }
          }
        }
      }
    });
  }

  /**
   * Computes exact THREE.Box3 bounding volume and scales uniformly to real-world metric units.
   */
  public normalizeMetricScale(
    root: THREE.Object3D,
    opts: MetricNormalizeOptions
  ): THREE.Box3 {
    root.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(root);
    const size = new THREE.Vector3();
    box.getSize(size);

    let scale = 1;
    if (opts.targetHeight && size.y > 0.001) {
      scale = opts.targetHeight / size.y;
    } else if (opts.targetLength) {
      const length = Math.max(size.x, size.z);
      if (length > 0.001) scale = opts.targetLength / length;
    } else if (opts.targetWidth) {
      const width = Math.min(size.x, size.z);
      if (width > 0.001) scale = opts.targetWidth / width;
    }

    root.scale.multiplyScalar(scale);
    root.updateMatrixWorld(true);

    const scaledBox = new THREE.Box3().setFromObject(root);
    const center = new THREE.Vector3();
    scaledBox.getCenter(center);

    if (opts.centerXZ !== false) {
      root.position.x -= center.x;
      root.position.z -= center.z;
    }
    if (opts.groundToZero !== false) {
      root.position.y -= scaledBox.min.y;
    }
    root.updateMatrixWorld(true);

    return new THREE.Box3().setFromObject(root);
  }
}

export const assetManager = AssetManager.getInstance();
