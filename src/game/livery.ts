import * as THREE from 'three';
import { DecalId } from './types';

export interface LiveryTextures {
  map: THREE.CanvasTexture;
  roughnessMap?: THREE.CanvasTexture;
  dispose: () => void;
}

/**
 * Generates high-resolution 1024x1024 HTML5 Canvas livery textures
 * (racing stripes, side flames, woven carbon fiber hood, sponsor decals, custom racing number)
 * plus a soft additive underglow texture.
 */
export function createLiveryTextures(
  decal: DecalId,
  baseHex: string,
  racingNumber: string
): LiveryTextures | null {
  if (decal === 'none') return null;

  const size = 1024;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  // Fill with crisp white so multiplying with material.color stays accurate,
  // OR paint baseHex directly for crisp contrasting decals!
  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, size, size);

  let roughCanvas: HTMLCanvasElement | null = null;

  if (decal === 'stripes') {
    const stripeColor = baseHex.toLowerCase() === '#e5e7eb' ? '#111827' : '#f8fafc';
    const accentColor = '#ef4444';
    ctx.fillStyle = stripeColor;
    ctx.fillRect(size * 0.42, 0, size * 0.068, size);
    ctx.fillRect(size * 0.512, 0, size * 0.068, size);
    ctx.fillStyle = accentColor;
    ctx.fillRect(size * 0.402, 0, size * 0.01, size);
    ctx.fillRect(size * 0.588, 0, size * 0.01, size);
  } else if (decal === 'flames') {
    const drawFlameRibbon = (yBase: number, dir: 1 | -1) => {
      const grad = ctx.createLinearGradient(0, yBase, size * 0.72, yBase);
      grad.addColorStop(0, '#fef08a');
      grad.addColorStop(0.35, '#f97316');
      grad.addColorStop(0.75, '#dc2626');
      grad.addColorStop(1, 'rgba(220,38,38,0)');
      ctx.fillStyle = grad;
      for (let i = 0; i < 6; i++) {
        const len = 340 + (i % 3) * 140;
        const h = 44 + (i % 2) * 28;
        const offset = i * 54 * dir;
        ctx.beginPath();
        ctx.moveTo(0, yBase + offset);
        ctx.quadraticCurveTo(len * 0.45, yBase + offset - h * dir, len, yBase + offset + h * 0.25 * dir);
        ctx.quadraticCurveTo(len * 0.52, yBase + offset + h * 0.6 * dir, 0, yBase + offset + h * dir);
        ctx.closePath();
        ctx.fill();
      }
    };
    drawFlameRibbon(260, 1);
    drawFlameRibbon(760, -1);
  } else if (decal === 'carbon_hood') {
    // Diagonal woven carbon-fiber pattern across the texture with matte-satin roughness map
    roughCanvas = document.createElement('canvas');
    roughCanvas.width = 512;
    roughCanvas.height = 512;
    const rCtx = roughCanvas.getContext('2d')!;
    rCtx.fillStyle = '#383838';
    rCtx.fillRect(0, 0, 512, 512);

    const tile = 16;
    for (let y = 0; y < size; y += tile) {
      for (let x = 0; x < size; x += tile) {
        const odd = ((x / tile) + (y / tile)) % 2 === 0;
        ctx.fillStyle = odd ? '#17191f' : '#262a33';
        ctx.fillRect(x, y, tile, tile);
        ctx.fillStyle = odd ? 'rgba(255,255,255,0.06)' : 'rgba(0,0,0,0.22)';
        ctx.fillRect(x, y, tile / 2, tile);
      }
    }
    for (let y = 0; y < 512; y += 8) {
      for (let x = 0; x < 512; x += 8) {
        const odd = ((x / 8) + (y / 8)) % 2 === 0;
        rCtx.fillStyle = odd ? '#505050' : '#858585';
        rCtx.fillRect(x, y, 8, 8);
      }
    }
    // Crisp accent racing border stripes
    ctx.fillStyle = '#f59e0b';
    ctx.fillRect(size * 0.485, 0, 14, size);
    ctx.fillRect(size * 0.506, 0, 14, size);
  } else if (decal === 'sponsor') {
    // Pro GT sponsor bands & crisp vector emblems
    const bands: Array<{ y: number; text: string; bg: string; fg: string }> = [
      { y: 180, text: 'APEX GT', bg: '#0f172a', fg: '#facc15' },
      { y: 420, text: 'TURBO PRO', bg: '#dc2626', fg: '#ffffff' },
      { y: 690, text: 'CARBON LAB', bg: '#1e293b', fg: '#38bdf8' },
    ];
    for (const b of bands) {
      ctx.save();
      ctx.translate(size / 2, b.y);
      ctx.rotate(-0.08);
      ctx.fillStyle = b.bg;
      ctx.fillRect(-340, -56, 680, 112);
      ctx.strokeStyle = 'rgba(255,255,255,0.55)';
      ctx.lineWidth = 5;
      ctx.strokeRect(-340, -56, 680, 112);
      ctx.fillStyle = b.fg;
      ctx.font = 'italic 900 72px sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(b.text, 0, 4);
      ctx.restore();
    }
  } else if (decal === 'number') {
    const num = (racingNumber || '07').slice(0, 2);
    // Clean twin roundel decals placed on both halves of the UV space
    const drawRoundel = (cx: number, cy: number, radius: number) => {
      ctx.fillStyle = '#f8fafc';
      ctx.beginPath();
      ctx.arc(cx, cy, radius, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#111827';
      ctx.lineWidth = 14;
      ctx.stroke();

      ctx.fillStyle = '#0f172a';
      ctx.font = 'italic 900 180px sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(num, cx, cy + 12);
    };
    drawRoundel(size * 0.5, size * 0.32, 165);
    drawRoundel(size * 0.5, size * 0.72, 165);
  }

  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;

  let roughnessMap: THREE.CanvasTexture | undefined;
  if (roughCanvas) {
    roughnessMap = new THREE.CanvasTexture(roughCanvas);
    roughnessMap.wrapS = THREE.RepeatWrapping;
    roughnessMap.wrapT = THREE.RepeatWrapping;
  }

  return {
    map,
    roughnessMap,
    dispose: () => {
      map.dispose();
      roughnessMap?.dispose();
    },
  };
}

/**
 * Generates a crisp standalone hood/roof racing decal badge texture
 * for projection via THREE.DecalGeometry.
 */
export function createBadgeDecalTexture(decal: DecalId, racingNumber: string): THREE.CanvasTexture | null {
  if (decal === 'none') return null;
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 512;
  const ctx = c.getContext('2d')!;
  ctx.clearRect(0, 0, 512, 512);

  if (decal === 'number') {
    ctx.fillStyle = '#f8fafc';
    ctx.beginPath();
    ctx.arc(256, 256, 195, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 22;
    ctx.stroke();
    ctx.fillStyle = '#0f172a';
    ctx.font = 'italic 900 220px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText((racingNumber || '07').slice(0, 2), 256, 270);
  } else if (decal === 'sponsor') {
    ctx.fillStyle = '#dc2626';
    ctx.fillRect(36, 178, 440, 156);
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 10;
    ctx.strokeRect(36, 178, 440, 156);
    ctx.fillStyle = '#facc15';
    ctx.font = 'italic 900 84px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('APEX GT', 256, 260);
  } else if (decal === 'stripes') {
    ctx.fillStyle = '#f8fafc';
    ctx.fillRect(172, 0, 68, 512);
    ctx.fillRect(272, 0, 68, 512);
    ctx.fillStyle = '#ef4444';
    ctx.fillRect(150, 0, 12, 512);
    ctx.fillRect(350, 0, 12, 512);
  } else if (decal === 'carbon_hood') {
    for (let y = 0; y < 512; y += 16) {
      for (let x = 0; x < 512; x += 16) {
        ctx.fillStyle = ((x / 16) + (y / 16)) % 2 === 0 ? '#111318' : '#262b35';
        ctx.fillRect(x, y, 16, 16);
      }
    }
  } else if (decal === 'flames') {
    const g = ctx.createLinearGradient(0, 512, 0, 0);
    g.addColorStop(0, '#fef08a');
    g.addColorStop(0.4, '#f97316');
    g.addColorStop(0.85, '#dc2626');
    g.addColorStop(1, 'rgba(220,38,38,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.moveTo(80, 512);
    ctx.quadraticCurveTo(130, 180, 210, 40);
    ctx.quadraticCurveTo(256, 210, 256, 10);
    ctx.quadraticCurveTo(300, 210, 330, 60);
    ctx.quadraticCurveTo(390, 200, 430, 512);
    ctx.closePath();
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Soft glowing neon underglow plane texture placed flush beneath the chassis.
 */
export function createUnderglowTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 512;
  const ctx = c.getContext('2d')!;
  const grad = ctx.createRadialGradient(128, 256, 24, 128, 256, 124);
  grad.addColorStop(0, 'rgba(255,255,255,0.9)');
  grad.addColorStop(0.45, 'rgba(255,255,255,0.45)');
  grad.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.save();
  ctx.scale(1, 2);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 256);
  ctx.restore();
  return new THREE.CanvasTexture(c);
}
