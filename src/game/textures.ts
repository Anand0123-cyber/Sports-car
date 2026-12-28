import * as THREE from 'three';
import { TrackSpec } from './types';

function makeCanvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  return [canvas, ctx];
}

export interface AsphaltPbrMaps {
  albedo: THREE.CanvasTexture;
  bump: THREE.CanvasTexture;
  roughness: THREE.CanvasTexture;
}

/**
 * Generates synchronized high-res 1024x1024 PBR asphalt maps:
 * - Albedo: weathered tarmac, aggregate speckle, darker rubber racing lines, crisp lane paint
 * - Bump: matching aggregate grain & subtle expansion seam relief
 * - Roughness: slicker rubberized tire tracks (darker) vs rougher shoulders (lighter)
 */
export function createAsphaltPbrMaps(maxAniso: number, isNight: boolean): AsphaltPbrMaps {
  const size = 1024;
  const [albedoC, aCtx] = makeCanvas(size, size);
  const [bumpC, bCtx] = makeCanvas(size, size);
  const [roughC, rCtx] = makeCanvas(size, size);

  // Base tarmac
  aCtx.fillStyle = isNight ? '#13161c' : '#22262e';
  aCtx.fillRect(0, 0, size, size);

  bCtx.fillStyle = '#808080';
  bCtx.fillRect(0, 0, size, size);

  // Roughness base (~0.84 matte tarmac)
  rCtx.fillStyle = isNight ? '#8c8c8c' : '#dcdcdc';
  rCtx.fillRect(0, 0, size, size);

  // Asphalt outer shoulders (slightly darker & coarser)
  aCtx.fillStyle = isNight ? '#0e1016' : '#181b22';
  aCtx.fillRect(0, 0, 52, size);
  aCtx.fillRect(size - 52, 0, 52, size);

  rCtx.fillStyle = '#ececec';
  rCtx.fillRect(0, 0, 52, size);
  rCtx.fillRect(size - 52, 0, 52, size);

  // Subtle darker rubber tire-track racing lines (slicker roughness for sun glints!)
  const lanes = [208, 512, 816];
  for (const lx of lanes) {
    for (const tireOff of [-48, 48]) {
      const tx = lx + tireOff;
      const gA = aCtx.createLinearGradient(tx - 44, 0, tx + 44, 0);
      gA.addColorStop(0, 'rgba(0,0,0,0)');
      gA.addColorStop(0.5, isNight ? 'rgba(0,0,0,0.35)' : 'rgba(10,12,16,0.34)');
      gA.addColorStop(1, 'rgba(0,0,0,0)');
      aCtx.fillStyle = gA;
      aCtx.fillRect(tx - 44, 0, 88, size);

      const gR = rCtx.createLinearGradient(tx - 44, 0, tx + 44, 0);
      gR.addColorStop(0, 'rgba(95,95,95,0)');
      gR.addColorStop(0.5, isNight ? 'rgba(42,42,42,0.85)' : 'rgba(88,88,88,0.72)');
      gR.addColorStop(1, 'rgba(95,95,95,0)');
      rCtx.fillStyle = gR;
      rCtx.fillRect(tx - 44, 0, 88, size);
    }
  }

  // Subtle transverse expansion joints
  for (let y = 0; y < size; y += 256) {
    aCtx.fillStyle = 'rgba(0,0,0,0.22)';
    aCtx.fillRect(0, y, size, 3);
    bCtx.fillStyle = 'rgba(20,20,20,0.65)';
    bCtx.fillRect(0, y, size, 4);
    rCtx.fillStyle = 'rgba(235,235,235,0.45)';
    rCtx.fillRect(0, y, size, 4);
  }

  // High-frequency mineral aggregate grain (albedo + bump + roughness micro-variation)
  for (let i = 0; i < 24000; i++) {
    const x = Math.random() * size;
    const y = Math.random() * size;
    const w = Math.random() > 0.72 ? 3 : 2;
    const light = Math.random() > 0.5;
    aCtx.fillStyle = light
      ? `rgba(220,226,236,${Math.random() * 0.11})`
      : `rgba(0,0,0,${Math.random() * 0.16})`;
    aCtx.fillRect(x, y, w, w);

    const bVal = light ? 145 + Math.floor(Math.random() * 95) : 35 + Math.floor(Math.random() * 75);
    bCtx.fillStyle = `rgba(${bVal},${bVal},${bVal},0.55)`;
    bCtx.fillRect(x, y, w, w);

    if (i % 2 === 0) {
      const rVal = light ? 225 : 130;
      rCtx.fillStyle = `rgba(${rVal},${rVal},${rVal},0.18)`;
      rCtx.fillRect(x, y, w, w);
    }
  }

  // Hairline weathered tarmac patches
  aCtx.strokeStyle = 'rgba(10,12,16,0.28)';
  aCtx.lineWidth = 2;
  for (let i = 0; i < 14; i++) {
    let cx = 80 + Math.random() * (size - 160);
    let cy = Math.random() * size;
    aCtx.beginPath();
    aCtx.moveTo(cx, cy);
    for (let s = 0; s < 5; s++) {
      cx += (Math.random() - 0.5) * 28;
      cy += 16 + Math.random() * 24;
      aCtx.lineTo(cx, cy);
    }
    aCtx.stroke();
  }

  // Crisp outer solid edge lines & dashed lane dividers
  aCtx.fillStyle = isNight ? '#cbd5e1' : '#f8fafc';
  aCtx.fillRect(58, 0, 16, size);
  aCtx.fillRect(size - 74, 0, 16, size);
  // Paint is smoother than raw asphalt
  rCtx.fillStyle = '#999999';
  rCtx.fillRect(58, 0, 16, size);
  rCtx.fillRect(size - 74, 0, 16, size);

  aCtx.fillStyle = isNight ? '#fbbf24' : 'rgba(248,250,252,0.92)';
  for (const dx of [356, 668]) {
    for (let y = 32; y < size; y += 256) {
      aCtx.fillRect(dx - 7, y, 14, 118);
      rCtx.fillStyle = '#999999';
      rCtx.fillRect(dx - 7, y, 14, 118);
    }
  }

  const configure = (c: HTMLCanvasElement, isColor: boolean): THREE.CanvasTexture => {
    const t = new THREE.CanvasTexture(c);
    if (isColor) t.colorSpace = THREE.SRGBColorSpace;
    t.wrapS = THREE.ClampToEdgeWrapping;
    t.wrapT = THREE.RepeatWrapping;
    t.anisotropy = maxAniso;
    return t;
  };

  return {
    albedo: configure(albedoC, true),
    bump: configure(bumpC, false),
    roughness: configure(roughC, false),
  };
}

export function createAsphaltTexture(maxAniso: number, isNight: boolean): THREE.CanvasTexture {
  return createAsphaltPbrMaps(maxAniso, isNight).albedo;
}

export function createConcreteSidewalkTexture(maxAniso: number): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(512, 512);
  ctx.fillStyle = '#737c88';
  ctx.fillRect(0, 0, 512, 512);

  for (let i = 0; i < 4500; i++) {
    ctx.fillStyle = Math.random() > 0.5 ? 'rgba(255,255,255,0.08)' : 'rgba(0,0,0,0.09)';
    ctx.fillRect(Math.random() * 512, Math.random() * 512, 3, 3);
  }
  ctx.strokeStyle = 'rgba(55,60,70,0.45)';
  ctx.lineWidth = 4;
  for (let y = 0; y <= 512; y += 128) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(512, y);
    ctx.stroke();
  }
  for (let x = 0; x <= 512; x += 256) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, 512);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = maxAniso;
  return tex;
}

export function createCurbTexture(colorA: string, colorB: string, maxAniso: number): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(128, 256);
  ctx.fillStyle = colorA;
  ctx.fillRect(0, 0, 128, 128);
  ctx.fillStyle = colorB;
  ctx.fillRect(0, 128, 128, 128);
  for (let i = 0; i < 550; i++) {
    ctx.fillStyle = `rgba(0,0,0,${Math.random() * 0.1})`;
    ctx.fillRect(Math.random() * 128, Math.random() * 256, 3, 2);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = maxAniso;
  return tex;
}

export function createCheckeredTexture(maxAniso: number): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(512, 128);
  const size = 32;
  for (let y = 0; y < 128; y += size) {
    for (let x = 0; x < 512; x += size) {
      const dark = (x / size + y / size) % 2 === 0;
      ctx.fillStyle = dark ? '#111216' : '#f4f4f5';
      ctx.fillRect(x, y, size, size);
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAniso;
  return tex;
}

export function createSponsorBannerTexture(
  title: string,
  subtitle: string,
  bgHex: string,
  accentHex: string,
  maxAniso: number
): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(512, 160);
  ctx.fillStyle = bgHex;
  ctx.fillRect(0, 0, 512, 160);

  // Diagonal racing stripe accent
  ctx.fillStyle = accentHex;
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(130, 0);
  ctx.lineTo(80, 160);
  ctx.lineTo(0, 160);
  ctx.closePath();
  ctx.fill();

  ctx.strokeStyle = 'rgba(255,255,255,0.28)';
  ctx.lineWidth = 6;
  ctx.strokeRect(3, 3, 506, 154);

  ctx.fillStyle = '#ffffff';
  ctx.font = 'italic 900 54px sans-serif';
  ctx.textBaseline = 'middle';
  ctx.fillText(title, 128, 66);

  ctx.fillStyle = accentHex === '#facc15' ? '#fef08a' : '#e2e8f0';
  ctx.font = '700 22px sans-serif';
  ctx.fillText(subtitle, 130, 118);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAniso;
  return tex;
}

export function createHelipadTexture(maxAniso: number): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(256, 256);
  ctx.fillStyle = '#334155';
  ctx.fillRect(0, 0, 256, 256);
  ctx.strokeStyle = '#facc15';
  ctx.lineWidth = 10;
  ctx.beginPath();
  ctx.arc(128, 128, 96, 0, Math.PI * 2);
  ctx.stroke();

  ctx.fillStyle = '#f8fafc';
  ctx.fillRect(88, 72, 18, 112);
  ctx.fillRect(150, 72, 18, 112);
  ctx.fillRect(88, 119, 80, 18);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAniso;
  return tex;
}

export function createBoostPadTexture(maxAniso: number): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(256, 512);
  ctx.fillStyle = '#18100a';
  ctx.fillRect(0, 0, 256, 512);

  ctx.strokeStyle = '#f59e0b';
  ctx.lineWidth = 10;
  ctx.strokeRect(10, 10, 236, 492);

  for (let i = 0; i < 4; i++) {
    const cy = 92 + i * 112;
    const grad = ctx.createLinearGradient(0, cy - 35, 0, cy + 40);
    grad.addColorStop(0, '#fef08a');
    grad.addColorStop(0.55, '#f59e0b');
    grad.addColorStop(1, '#dc2626');
    ctx.strokeStyle = grad;
    ctx.lineWidth = 24;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(46, cy + 32);
    ctx.lineTo(128, cy - 28);
    ctx.lineTo(210, cy + 32);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAniso;
  return tex;
}

export function createContactShadowTexture(): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(128, 256);
  const grad = ctx.createRadialGradient(64, 128, 12, 64, 128, 62);
  grad.addColorStop(0, 'rgba(0,0,0,0.88)');
  grad.addColorStop(0.55, 'rgba(0,0,0,0.5)');
  grad.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.save();
  ctx.scale(1, 2);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 128, 128);
  ctx.restore();
  const tex = new THREE.CanvasTexture(canvas);
  return tex;
}

/**
 * Rich HDRI-style procedural 2048x1024 sky dome with atmospheric scattering,
 * golden sun glare halo, and volumetric-style layered clouds.
 */
export function createSkyTexture(spec: TrackSpec): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(2048, 1024);
  const grad = ctx.createLinearGradient(0, 0, 0, 1024);
  grad.addColorStop(0, spec.isNight ? '#040712' : '#1d4ed8');
  grad.addColorStop(0.28, spec.skyTop);
  grad.addColorStop(0.43, spec.isNight ? '#101c3a' : '#3b82f6');
  grad.addColorStop(0.495, spec.skyHorizon);
  grad.addColorStop(0.53, spec.isNight ? '#111827' : '#60a5fa');
  grad.addColorStop(1, spec.skyBottom);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 2048, 1024);

  if (spec.isNight) {
    for (let i = 0; i < 420; i++) {
      const sx = Math.random() * 2048;
      const sy = Math.random() * 440;
      const a = 0.25 + Math.random() * 0.7;
      ctx.fillStyle = `rgba(226,232,240,${a})`;
      ctx.fillRect(sx, sy, Math.random() > 0.88 ? 2 : 1, Math.random() > 0.88 ? 2 : 1);
    }
  } else {
    // Subtle restrained solar glow (no blinding white washout)
    const sunX = 1480;
    const sunY = 445;
    const glare = ctx.createRadialGradient(sunX, sunY, 8, sunX, sunY, 220);
    glare.addColorStop(0, 'rgba(255, 248, 220, 0.55)');
    glare.addColorStop(0.3, 'rgba(255, 228, 175, 0.22)');
    glare.addColorStop(1, 'rgba(255, 224, 150, 0)');
    ctx.fillStyle = glare;
    ctx.fillRect(sunX - 220, sunY - 220, 440, 440);

    // Volumetric-style multi-layered cumulus cloud banks
    const drawCloud = (cx: number, cy: number, sc: number, warmth: number) => {
      const puffs = 9 + Math.floor(Math.random() * 5);
      // Cool slate-blue underside shadow layer
      for (let p = 0; p < puffs; p++) {
        const px = cx + (p - puffs / 2) * 32 * sc + (Math.random() - 0.5) * 24 * sc;
        const py = cy + 16 * sc + (Math.random() - 0.5) * 8 * sc;
        const rx = (42 + Math.random() * 38) * sc;
        const ry = (18 + Math.random() * 16) * sc;
        const g = ctx.createRadialGradient(px, py, 2, px, py, rx);
        g.addColorStop(0, `rgba(148, 178, 212, 0.56)`);
        g.addColorStop(1, 'rgba(148, 178, 212, 0)');
        ctx.save();
        ctx.translate(px, py);
        ctx.scale(1, ry / rx);
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(0, 0, rx, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
      // Mid body cloud volume
      for (let p = 0; p < puffs + 2; p++) {
        const px = cx + (p - (puffs + 1) / 2) * 30 * sc + (Math.random() - 0.5) * 28 * sc;
        const py = cy - Math.abs(Math.sin((p / puffs) * Math.PI)) * 26 * sc;
        const rx = (44 + Math.random() * 44) * sc;
        const ry = (26 + Math.random() * 20) * sc;
        const g = ctx.createRadialGradient(px, py - ry * 0.2, 4, px, py, rx);
        g.addColorStop(0, warmth > 0.5 ? 'rgba(235, 240, 248, 0.55)' : 'rgba(226, 236, 250, 0.52)');
        g.addColorStop(0.6, 'rgba(191, 214, 242, 0.3)');
        g.addColorStop(1, 'rgba(191, 214, 242, 0)');
        ctx.save();
        ctx.translate(px, py);
        ctx.scale(1, ry / rx);
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(0, 0, rx, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
      // Subtle crisp sunlit top rim highlights
      for (let p = 0; p < 5; p++) {
        const px = cx + (p - 2) * 38 * sc + (Math.random() - 0.5) * 20 * sc;
        const py = cy - 28 * sc + (Math.random() - 0.5) * 10 * sc;
        const rx = (28 + Math.random() * 24) * sc;
        const ry = (14 + Math.random() * 10) * sc;
        const g = ctx.createRadialGradient(px, py, 2, px, py, rx);
        g.addColorStop(0, warmth > 0.35 ? 'rgba(248, 244, 232, 0.48)' : 'rgba(241, 245, 249, 0.48)');
        g.addColorStop(1, 'rgba(241, 245, 249, 0)');
        ctx.save();
        ctx.translate(px, py);
        ctx.scale(1, ry / rx);
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(0, 0, rx, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
    };

    for (let i = 0; i < 20; i++) {
      const cx = (i / 20) * 2048 + (Math.random() - 0.5) * 90;
      const cy = 240 + Math.random() * 175;
      const sc = 0.7 + Math.random() * 0.85;
      const warmth = Math.max(0, 1 - Math.abs(cx - sunX) / 560);
      drawCloud(cx, cy, sc, warmth);
    }
    drawCloud(50, 320, 1.0, 0.15);
    drawCloud(2000, 320, 1.0, 0.15);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createBuildingFacadeTexture(maxAniso: number): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(256, 512);
  ctx.fillStyle = '#111622';
  ctx.fillRect(0, 0, 256, 512);

  for (let row = 12; row < 500; row += 18) {
    for (let col = 10; col < 246; col += 20) {
      const lit = Math.random() > 0.42;
      if (lit) {
        const tint = Math.random();
        ctx.fillStyle = tint > 0.72 ? '#fcd34d' : tint > 0.35 ? '#e2e8f0' : '#93c5fd';
        ctx.globalAlpha = 0.55 + Math.random() * 0.4;
      } else {
        ctx.fillStyle = '#1e293b';
        ctx.globalAlpha = 0.55;
      }
      ctx.fillRect(col, row, 12, 9);
    }
  }
  ctx.globalAlpha = 1;
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = maxAniso;
  return tex;
}

/**
 * Dark reflective architectural curtain-wall glass facade for multi-tiered modern skyscrapers
 * (paired with metalness: 0.9, roughness: 0.1).
 */
export function createDaytimeSkyscraperTexture(maxAniso: number): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(512, 1024);
  const bg = ctx.createLinearGradient(0, 0, 0, 1024);
  bg.addColorStop(0, '#0f172a');
  bg.addColorStop(0.55, '#0b1220');
  bg.addColorStop(1, '#070b14');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 512, 1024);

  // Structural vertical mullions
  ctx.fillStyle = '#334155';
  for (let col = 0; col < 512; col += 32) {
    ctx.fillRect(col, 0, 4, 1024);
  }

  // Horizontal concrete slab spandrels + dark #0f172a glass panes with crisp sunlit highlights
  for (let row = 0; row < 1024; row += 34) {
    ctx.fillStyle = '#475569';
    ctx.fillRect(0, row, 512, 6);
    for (let col = 4; col < 508; col += 32) {
      const r = Math.random();
      if (r > 0.87) {
        // Crisp sunlit specular window pane highlight
        const glint = ctx.createLinearGradient(col, row + 6, col + 26, row + 32);
        glint.addColorStop(0, 'rgba(219, 234, 254, 0.82)');
        glint.addColorStop(0.45, 'rgba(147, 197, 253, 0.42)');
        glint.addColorStop(1, 'rgba(15, 23, 42, 0.9)');
        ctx.fillStyle = glint;
      } else if (r > 0.64) {
        ctx.fillStyle = 'rgba(30, 58, 95, 0.62)';
      } else if (r > 0.25) {
        ctx.fillStyle = 'rgba(15, 23, 42, 0.92)';
      } else {
        ctx.fillStyle = 'rgba(56, 189, 248, 0.2)';
      }
      ctx.fillRect(col, row + 6, 26, 26);
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = maxAniso;
  return tex;
}

export function createBarkTexture(maxAniso: number): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(256, 512);
  ctx.fillStyle = '#5c4632';
  ctx.fillRect(0, 0, 256, 512);
  for (let y = 0; y < 512; y += 10) {
    ctx.fillStyle = y % 20 === 0 ? 'rgba(32,22,14,0.52)' : 'rgba(145,120,92,0.22)';
    ctx.fillRect(0, y, 256, 5);
  }
  for (let i = 0; i < 650; i++) {
    ctx.fillStyle = Math.random() > 0.5 ? 'rgba(25,18,12,0.35)' : 'rgba(170,145,115,0.18)';
    ctx.fillRect(Math.random() * 256, Math.random() * 512, 6, 22);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(1, 3);
  tex.anisotropy = maxAniso;
  return tex;
}

export function createPalmFrondTexture(maxAniso: number): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(256, 512);
  ctx.clearRect(0, 0, 256, 512);

  ctx.strokeStyle = '#3f5f22';
  ctx.lineWidth = 8;
  ctx.beginPath();
  ctx.moveTo(128, 505);
  ctx.lineTo(128, 16);
  ctx.stroke();

  for (let y = 475; y >= 24; y -= 10) {
    const t = (475 - y) / 451;
    const len = (1 - Math.pow(t - 0.34, 2) * 1.4) * 118;
    if (len < 14) continue;

    for (const side of [-1, 1]) {
      const tipX = 128 + side * len;
      const tipY = y - 16 - (1 - t) * 18;
      const grad = ctx.createLinearGradient(128, y, tipX, tipY);
      grad.addColorStop(0, '#1c4218');
      grad.addColorStop(0.55, '#357028');
      grad.addColorStop(1, '#78b548');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.moveTo(128, y + 5);
      ctx.quadraticCurveTo(128 + side * len * 0.52, y - 15, tipX, tipY);
      ctx.quadraticCurveTo(128 + side * len * 0.48, y + 3, 128, y - 4);
      ctx.closePath();
      ctx.fill();
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAniso;
  return tex;
}

export function createStreetTreeFoliageTexture(maxAniso: number): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(256, 256);
  ctx.clearRect(0, 0, 256, 256);

  const palette = ['#193d1a', '#245421', '#35752b', '#4d9437', '#73b349'];
  for (let i = 0; i < 210; i++) {
    const angle = Math.random() * Math.PI * 2;
    const dist = Math.pow(Math.random(), 0.56) * 102;
    const cx = 128 + Math.cos(angle) * dist;
    const cy = 128 + Math.sin(angle) * dist * 0.9;
    const rx = 12 + Math.random() * 14;
    const ry = 9 + Math.random() * 10;
    const rot = Math.random() * Math.PI;
    const shadeIdx = Math.min(
      palette.length - 1,
      Math.max(0, Math.floor(((256 - cy) / 256) * palette.length + (Math.random() - 0.5) * 1.5))
    );
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(rot);
    ctx.fillStyle = palette[shadeIdx];
    ctx.beginPath();
    ctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAniso;
  return tex;
}
