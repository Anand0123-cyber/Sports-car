import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import {
  DriverRig,
  loadDriverRigAsync,
  updateDriverIdle,
} from '../game/drivers';
import { assetManager } from '../game/AssetManager';
import { DriverId } from '../game/types';

interface DriverPreviewCanvasProps {
  driverId: DriverId;
  className?: string;
}

/**
 * Lightweight 3D rotating showroom preview for the selected rigged SkinnedMesh driver (.glb).
 * Streams Soldier.glb / Michelle.glb via AssetManager (Draco 1.5.7), drives AnimationMixer idle breathing,
 * and supports smooth 360° horizontal drag rotation.
 */
export function DriverPreviewCanvas({ driverId, className = '' }: DriverPreviewCanvasProps) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const driverGroupRef = useRef<THREE.Group | null>(null);
  const activeRigRef = useRef<DriverRig | null>(null);
  const isSoftRef = useRef(false);
  const draggingRef = useRef(false);
  const lastXRef = useRef(0);
  const spinAngleRef = useRef(-0.35);
  const [loadState, setLoadState] = useState<'loading' | 'ready' | 'error'>('loading');
  const [loadPct, setLoadPct] = useState(0);

  useEffect(() => {
    const mount = mountRef.current;
    if (!mount) return;

    const isSoftwareGl = (() => {
      try {
        const probe = document.createElement('canvas').getContext('webgl2');
        if (!probe) return true;
        const ext = probe.getExtension('WEBGL_debug_renderer_info');
        const param = ext ? ext.UNMASKED_RENDERER_WEBGL : probe.RENDERER;
        const gpu = String(probe.getParameter(param));
        probe.getExtension('WEBGL_lose_context')?.loseContext();
        return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
      } catch {
        return true;
      }
    })();
    isSoftRef.current = isSoftwareGl;

    const width = Math.max(mount.clientWidth, 240);
    const height = Math.max(mount.clientHeight, 220);

    const renderer = new THREE.WebGLRenderer({
      antialias: !isSoftwareGl,
      alpha: true,
      powerPreference: 'high-performance',
    });
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 0.92;
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 1.5));
    renderer.setSize(width, height);
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    mount.appendChild(renderer.domElement);

    assetManager.setMaxAnisotropy(renderer.capabilities.getMaxAnisotropy());

    const scene = new THREE.Scene();

    const pmrem = new THREE.PMREMGenerator(renderer);
    const envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environment = envTex;
    scene.environmentIntensity = 0.78;
    pmrem.dispose();

    const camera = new THREE.PerspectiveCamera(34, width / height, 0.1, 40);
    camera.position.set(0, 1.28, 3.45);
    camera.lookAt(0, 0.94, 0);

    const hemi = new THREE.HemisphereLight(0x93c5fd, 0x0f172a, 0.9);
    scene.add(hemi);

    const key = new THREE.DirectionalLight(0xfff4e0, 2.2);
    key.position.set(3.2, 4.8, 3.6);
    key.castShadow = !isSoftwareGl;
    if (key.castShadow) {
      key.shadow.mapSize.set(512, 512);
      key.shadow.camera.near = 1;
      key.shadow.camera.far = 14;
      key.shadow.camera.left = -2;
      key.shadow.camera.right = 2;
      key.shadow.camera.top = 2.6;
      key.shadow.camera.bottom = -0.6;
      key.shadow.bias = -0.0004;
      key.shadow.normalBias = 0.02;
    }
    scene.add(key);

    const rim = new THREE.DirectionalLight(0x38bdf8, 1.3);
    rim.position.set(-2.8, 2.8, -3.2);
    scene.add(rim);

    // Subtle specular studio floor disk
    const floorGeo = new THREE.CircleGeometry(1.15, 48);
    floorGeo.rotateX(-Math.PI * 0.5);
    const floorMat = new THREE.MeshStandardMaterial({
      color: 0x0f172a,
      metalness: 0.45,
      roughness: 0.22,
    });
    const floor = new THREE.Mesh(floorGeo, floorMat);
    floor.receiveShadow = true;
    scene.add(floor);

    const driverGroup = new THREE.Group();
    scene.add(driverGroup);
    driverGroupRef.current = driverGroup;

    const handleResize = () => {
      if (!mount) return;
      const w = Math.max(mount.clientWidth, 160);
      const h = Math.max(mount.clientHeight, 160);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 1.5));
      renderer.setSize(w, h);
    };
    const ro = new ResizeObserver(handleResize);
    ro.observe(mount);

    let disposed = false;
    let frameId = 0;
    let lastMs = performance.now();

    const afterDraw = (cb: () => void) => {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      if (typeof gl.fenceSync !== 'function') {
        frameId = window.setTimeout(cb, 80);
        return;
      }
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        if (disposed) return;
        const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (state === gl.UNSIGNALED) {
          frameId = window.setTimeout(poll, 5);
        } else {
          if (sync) gl.deleteSync(sync);
          frameId = window.setTimeout(cb, 80);
        }
      };
      frameId = window.setTimeout(poll, 5);
    };

    const tick = () => {
      if (disposed) return;
      const now = performance.now();
      const dt = Math.min(0.05, Math.max(0.001, (now - lastMs) / 1000));
      lastMs = now;

      if (!draggingRef.current) {
        spinAngleRef.current += dt * 0.45;
      }
      driverGroup.rotation.y = spinAngleRef.current;

      const active = activeRigRef.current;
      if (active) {
        updateDriverIdle(active, dt);
      }

      renderer.render(scene, camera);
      if (isSoftwareGl) {
        afterDraw(tick);
      } else {
        frameId = requestAnimationFrame(tick);
      }
    };
    frameId = requestAnimationFrame(tick);

    return () => {
      disposed = true;
      cancelAnimationFrame(frameId);
      window.clearTimeout(frameId);
      ro.disconnect();
      if (activeRigRef.current) {
        activeRigRef.current.dispose();
        activeRigRef.current = null;
      }
      driverGroupRef.current = null;
      floorGeo.dispose();
      floorMat.dispose();
      envTex.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === mount) {
        mount.removeChild(renderer.domElement);
      }
    };
  }, []);

  useEffect(() => {
    const group = driverGroupRef.current;
    if (!group) return;

    let cancelled = false;
    setLoadState('loading');
    setLoadPct(0);

    loadDriverRigAsync(driverId, {
      castShadows: !isSoftRef.current,
      onProgress: (pct) => {
        if (!cancelled) setLoadPct(pct);
      },
    })
      .then((rig) => {
        if (cancelled) {
          rig.dispose();
          return;
        }
        if (activeRigRef.current) {
          group.remove(activeRigRef.current.root);
          activeRigRef.current.dispose();
        }
        activeRigRef.current = rig;
        group.add(rig.root);
        spinAngleRef.current = -0.35;
        setLoadState('ready');
      })
      .catch(() => {
        if (!cancelled) setLoadState('error');
      });

    return () => {
      cancelled = true;
    };
  }, [driverId]);

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    draggingRef.current = true;
    lastXRef.current = e.clientX;
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!draggingRef.current) return;
    const dx = e.clientX - lastXRef.current;
    lastXRef.current = e.clientX;
    spinAngleRef.current += dx * 0.012;
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    draggingRef.current = false;
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
  };

  return (
    <div
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onPointerCancel={handlePointerUp}
      className={`relative overflow-hidden rounded-2xl border border-white/15 bg-gradient-to-b from-[#0b1220]/95 via-[#0f172a]/90 to-[#06090f]/95 select-none touch-none cursor-grab active:cursor-grabbing ${className}`}
    >
      <div ref={mountRef} className="h-full w-full" />
      <div
        className={`pointer-events-none absolute top-2.5 left-2.5 rounded-lg border border-white/12 bg-zinc-950/80 px-2.5 py-1 text-[10px] font-semibold ${
          loadState === 'ready'
            ? 'text-emerald-300'
            : loadState === 'error'
              ? 'text-red-400'
              : 'text-amber-300'
        }`}
      >
        {loadState === 'ready'
          ? 'SkinnedMesh Ready'
          : loadState === 'error'
            ? 'GLB Load Failed'
            : `Streaming GLB… ${loadPct}%`}
      </div>
      <div className="pointer-events-none absolute bottom-2 right-2.5 rounded-md bg-zinc-950/75 px-2 py-0.5 text-[10px] font-medium text-zinc-400">
        Drag to rotate 360°
      </div>
    </div>
  );
}
