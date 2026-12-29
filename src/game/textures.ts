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
  const grad = ctx.createLinearGradient(0, 0, 256, 0);
  grad.addColorStop(0, '#463426');
  grad.addColorStop(0.5, '#624833');
  grad.addColorStop(1, '#463426');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 512);

  // Vertical bark furrows and ridges
  for (let x = 0; x < 256; x += 6) {
    const w = 2 + Math.random() * 4;
    ctx.fillStyle = Math.random() > 0.45 ? 'rgba(24,15,9,0.5)' : 'rgba(138,108,82,0.28)';
    ctx.fillRect(x, 0, w, 512);
  }
  // Organic flaky plates + moss/lichen flecks
  for (let i = 0; i < 820; i++) {
    const x = Math.random() * 256;
    const y = Math.random() * 512;
    const h = 14 + Math.random() * 36;
    const w = 3 + Math.random() * 9;
    const r = Math.random();
    if (r < 0.06) {
      ctx.fillStyle = 'rgba(72,96,52,0.26)';
    } else if (r < 0.54) {
      ctx.fillStyle = `rgba(22,14,8,${0.25 + Math.random() * 0.32})`;
    } else {
      ctx.fillStyle = `rgba(155,126,96,${0.12 + Math.random() * 0.2})`;
    }
    ctx.fillRect(x, y, w, h);
  }
  // Subtle horizontal ring creases (for palms & mature bark cracks)
  for (let y = 0; y < 512; y += 22) {
    ctx.fillStyle = 'rgba(26,17,10,0.34)';
    ctx.fillRect(0, y, 256, 3);
    ctx.fillStyle = 'rgba(162,134,104,0.16)';
    ctx.fillRect(0, y + 3, 256, 2);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(1, 2);
  tex.anisotropy = maxAniso;
  return tex;
}

/**
 * Radial serrated evergreen pine/cypress bough spray with alpha cutout (alphaTest >= 0.45).
 * Drawn as radiating woody twigs carrying dense overlapping needles grading from deep forest
 * green near the trunk core to sunlit lime-pine tips.
 */
export function createPineNeedleTexture(maxAniso: number): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(512, 512);
  ctx.clearRect(0, 0, 512, 512);
  const cx = 256;
  const cy = 256;

  // Inner dark woody crown core
  const core = ctx.createRadialGradient(cx, cy, 4, cx, cy, 78);
  core.addColorStop(0, '#102412');
  core.addColorStop(0.7, '#183819');
  core.addColorStop(1, 'rgba(24,56,25,0)');
  ctx.fillStyle = core;
  ctx.beginPath();
  ctx.arc(cx, cy, 78, 0, Math.PI * 2);
  ctx.fill();

  const branches = 11;
  for (let b = 0; b < branches; b++) {
    const baseAngle = (b / branches) * Math.PI * 2 + (Math.random() - 0.5) * 0.22;
    const len = 175 + Math.random() * 68;
    const endX = cx + Math.cos(baseAngle) * len;
    const endY = cy + Math.sin(baseAngle) * len;

    // Woody sub-twig
    ctx.strokeStyle = '#3b2c1d';
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.lineTo(endX, endY);
    ctx.stroke();

    // Dense radiating needle clusters along each bough
    const steps = 20;
    for (let s = 2; s <= steps; s++) {
      const t = s / steps;
      const px = cx + Math.cos(baseAngle) * (len * t);
      const py = cy + Math.sin(baseAngle) * (len * t);
      const spread = (1 - t * 0.52) * 58 + 14;

      for (const side of [-1, 1]) {
        for (let n = 0; n < 3; n++) {
          const nAngle = baseAngle + side * (0.48 + Math.random() * 0.72);
          const nLen = spread * (0.58 + Math.random() * 0.48);
          const tx = px + Math.cos(nAngle) * nLen;
          const ty = py + Math.sin(nAngle) * nLen;

          const lightT = Math.min(1, t * 0.85 + Math.random() * 0.28);
          const r = Math.round(18 + lightT * 46);
          const g = Math.round(52 + lightT * 78);
          const bl = Math.round(22 + lightT * 20);

          ctx.strokeStyle = `rgb(${r},${g},${bl})`;
          ctx.lineWidth = 5 + Math.random() * 4;
          ctx.lineCap = 'round';
          ctx.beginPath();
          ctx.moveTo(px, py);
          ctx.lineTo(tx, ty);
          ctx.stroke();
        }
      }
    }
  }

  // Extra jagged outer tufts so silhouette reads crisp & feathery
  for (let i = 0; i < 65; i++) {
    const a = Math.random() * Math.PI * 2;
    const dist = 60 + Math.random() * 145;
    const px = cx + Math.cos(a) * dist;
    const py = cy + Math.sin(a) * dist;
    const t = Math.min(1, dist / 205);
    ctx.strokeStyle = t > 0.65 ? '#4c8233' : t > 0.35 ? '#2d5c24' : '#183b18';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(px, py);
    ctx.lineTo(px + Math.cos(a + (Math.random() - 0.5) * 0.9) * 34, py + Math.sin(a + (Math.random() - 0.5) * 0.9) * 34);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAniso;
  return tex;
}

export function createPalmFrondTexture(maxAniso: number): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(256, 512);
  ctx.clearRect(0, 0, 256, 512);

  // Curved thick woody rachis / midrib
  ctx.strokeStyle = '#476825';
  ctx.lineWidth = 10;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(128, 506);
  ctx.lineTo(128, 12);
  ctx.stroke();

  ctx.strokeStyle = '#85b34c';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(128, 500);
  ctx.lineTo(128, 18);
  ctx.stroke();

  // Sharp serrated arched tropical palm leaflets
  for (let y = 486; y >= 18; y -= 9) {
    const t = (486 - y) / 468;
    const envelope = Math.sin(Math.pow(t, 0.72) * Math.PI);
    const len = envelope * 124;
    if (len < 12) continue;

    for (const side of [-1, 1]) {
      const tipX = 128 + side * len;
      const tipY = y - 20 - (1 - t) * 20;
      const grad = ctx.createLinearGradient(128, y, tipX, tipY);
      grad.addColorStop(0, '#193b14');
      grad.addColorStop(0.45, '#2f6d24');
      grad.addColorStop(0.82, '#5ea137');
      grad.addColorStop(1, '#98cc4e');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.moveTo(128, y + 4);
      ctx.quadraticCurveTo(128 + side * len * 0.56, y - 16, tipX, tipY);
      ctx.quadraticCurveTo(128 + side * len * 0.48, y + 3, 128, y - 3);
      ctx.closePath();
      ctx.fill();
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAniso;
  return tex;
}

/**
 * High-detail oak/maple branching leaf cluster alpha-cutout card.
 * Draws fine dark woody twigs branching out into dozens of crisp individual lobed leaves
 * with sunlit lime-green outer leaves and shaded deep forest green inner foliage.
 */
export function createStreetTreeFoliageTexture(maxAniso: number): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(512, 512);
  ctx.clearRect(0, 0, 512, 512);

  // Subtle branching twig skeleton inside the leaf spray
  ctx.strokeStyle = '#473322';
  ctx.lineCap = 'round';
  const twigs = [
    [256, 460, 256, 150, 9],
    [256, 360, 120, 210, 6],
    [256, 330, 395, 195, 6],
    [256, 250, 155, 115, 5],
    [256, 240, 365, 110, 5],
  ];
  for (const [x1, y1, x2, y2, lw] of twigs) {
    ctx.lineWidth = lw;
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
    ctx.stroke();
  }

  const palette = ['#143617', '#1f4d1d', '#2e6b24', '#458f2e', '#6ab03b', '#92cc52'];

  // Draw crisp pointed/lobed oak-like leaves rather than plain blobs
  const drawLeaf = (cx: number, cy: number, size: number, rot: number, color: string) => {
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(rot);
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(0, -size * 1.15);
    ctx.bezierCurveTo(size * 0.85, -size * 0.72, size * 0.92, size * 0.3, 0, size * 0.95);
    ctx.bezierCurveTo(-size * 0.92, size * 0.3, -size * 0.85, -size * 0.72, 0, -size * 1.15);
    ctx.closePath();
    ctx.fill();

    // Subtle mid-vein highlight
    ctx.strokeStyle = 'rgba(255,255,255,0.14)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(0, size * 0.75);
    ctx.lineTo(0, -size * 0.85);
    ctx.stroke();
    ctx.restore();
  };

  // Back shaded layer first
  for (let i = 0; i < 190; i++) {
    const angle = Math.random() * Math.PI * 2;
    const dist = Math.pow(Math.random(), 0.54) * 208;
    const lx = 256 + Math.cos(angle) * dist;
    const ly = 246 + Math.sin(angle) * dist * 0.92;
    const sz = 18 + Math.random() * 20;
    const heightT = Math.max(0, Math.min(1, (480 - ly) / 450));
    const idx = Math.min(palette.length - 1, Math.max(0, Math.floor(heightT * 3.8 + Math.random() * 1.2)));
    drawLeaf(lx, ly, sz, angle + (Math.random() - 0.5) * 1.6, palette[idx]);
  }

  // Sunlit outer rim leaf accents
  for (let i = 0; i < 140; i++) {
    const angle = Math.random() * Math.PI * 2;
    const dist = Math.pow(Math.random(), 0.45) * 214;
    const lx = 256 + Math.cos(angle) * dist;
    const ly = 236 + Math.sin(angle) * dist * 0.9;
    const sz = 14 + Math.random() * 16;
    const heightT = Math.max(0, Math.min(1, (470 - ly) / 430));
    const idx = Math.min(palette.length - 1, Math.max(1, Math.floor(heightT * 4.8 + Math.random() * 1.6)));
    drawLeaf(lx, ly, sz, Math.random() * Math.PI * 2, palette[idx]);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAniso;
  return tex;
}

/**
 * Low dense roadside shrub/bush cluster texture with crisp alpha cutout.
 */
export function createBushLeafClusterTexture(maxAniso: number): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(256, 256);
  ctx.clearRect(0, 0, 256, 256);

  const palette = ['#163817', '#235220', '#347329', '#4c9433', '#77b844'];
  for (let i = 0; i < 175; i++) {
    const a = Math.random() * Math.PI * 2;
    const d = Math.pow(Math.random(), 0.58) * 102;
    const x = 128 + Math.cos(a) * d;
    const y = 148 + Math.sin(a) * d * 0.78;
    if (y > 246) continue;
    const rx = 8 + Math.random() * 12;
    const ry = 13 + Math.random() * 15;
    const heightT = Math.max(0, Math.min(1, (240 - y) / 215));
    const shade = Math.min(palette.length - 1, Math.floor(heightT * palette.length + (Math.random() - 0.35)));
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(Math.random() * Math.PI);
    ctx.fillStyle = palette[Math.max(0, shade)];
    ctx.beginPath();
    ctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  // Subtle wildflower / bud flecks for realism
  for (let i = 0; i < 14; i++) {
    const x = 44 + Math.random() * 168;
    const y = 62 + Math.random() * 120;
    ctx.fillStyle = i % 2 === 0 ? '#fde047' : '#f8fafc';
    ctx.beginPath();
    ctx.arc(x, y, 2.5 + Math.random() * 2, 0, Math.PI * 2);
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAniso;
  return tex;
}

/**
 * Wild arching grass tuft alpha-cutout card.
 */
export function createWildGrassTuftTexture(maxAniso: number): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(256, 256);
  ctx.clearRect(0, 0, 256, 256);

  for (let i = 0; i < 42; i++) {
    const baseX = 24 + Math.random() * 208;
    const h = 75 + Math.random() * 168;
    const sway = (Math.random() - 0.5) * 95;
    const w = 6 + Math.random() * 7;

    const grad = ctx.createLinearGradient(baseX, 256, baseX + sway, 256 - h);
    grad.addColorStop(0, '#1e3814');
    grad.addColorStop(0.45, '#3b6e24');
    grad.addColorStop(0.85, '#72ab38');
    grad.addColorStop(1, '#b6cf53');
    ctx.fillStyle = grad;

    ctx.beginPath();
    ctx.moveTo(baseX - w * 0.5, 256);
    ctx.quadraticCurveTo(baseX + sway * 0.25 - w * 0.2, 256 - h * 0.55, baseX + sway, 256 - h);
    ctx.quadraticCurveTo(baseX + sway * 0.35 + w * 0.4, 256 - h * 0.5, baseX + w * 0.5, 256);
    ctx.closePath();
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAniso;
  return tex;
}

/**
 * Rich procedural grass & dirt roadside verge texture (tiles along V, grades from gravelly dirt shoulder
 * near u=0 into dense variegated meadow grass, clover, and moss pockets).
 */
export function createGrassVergeTexture(maxAniso: number, isNight: boolean): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(512, 512);

  // Base horizontal gradient: dirt/gravel shoulder (left) -> rich layered meadow grass (right)
  const bg = ctx.createLinearGradient(0, 0, 512, 0);
  if (isNight) {
    bg.addColorStop(0, '#2a2622');
    bg.addColorStop(0.14, '#24301f');
    bg.addColorStop(0.42, '#182b18');
    bg.addColorStop(1, '#122114');
  } else {
    bg.addColorStop(0, '#78624a');
    bg.addColorStop(0.11, '#5e5a3b');
    bg.addColorStop(0.24, '#3e662b');
    bg.addColorStop(0.55, '#335c24');
    bg.addColorStop(1, '#2a4f1f');
  }
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 512, 512);

  // Soft mossy/sunlit ground patchiness
  for (let i = 0; i < 80; i++) {
    const x = Math.random() * 512;
    const y = Math.random() * 512;
    const r = 24 + Math.random() * 54;
    const isDirtSide = x < 90;
    const g = ctx.createRadialGradient(x, y, 2, x, y, r);
    if (isDirtSide) {
      g.addColorStop(0, isNight ? 'rgba(54,48,40,0.42)' : 'rgba(138,112,82,0.42)');
      g.addColorStop(1, 'rgba(138,112,82,0)');
    } else if (Math.random() > 0.45) {
      g.addColorStop(0, isNight ? 'rgba(40,68,36,0.34)' : 'rgba(104,152,58,0.34)');
      g.addColorStop(1, 'rgba(104,152,58,0)');
    } else {
      g.addColorStop(0, 'rgba(14,28,12,0.32)');
      g.addColorStop(1, 'rgba(14,28,12,0)');
    }
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }

  // Gravel pebbles along the dirt strip next to the guardrail
  for (let i = 0; i < 950; i++) {
    const x = Math.random() * 112;
    const y = Math.random() * 512;
    const sz = 2 + Math.random() * 3.5;
    ctx.fillStyle = Math.random() > 0.5
      ? (isNight ? 'rgba(120,115,105,0.22)' : 'rgba(182,162,135,0.45)')
      : 'rgba(32,26,20,0.36)';
    ctx.fillRect(x, y, sz, sz);
  }

  // Fine directional grass blades across the verge
  for (let i = 0; i < 6500; i++) {
    const x = 44 + Math.random() * 468;
    const y = Math.random() * 512;
    const len = 4 + Math.random() * 8;
    const a = (Math.random() - 0.5) * 1.1;
    const bright = Math.random();
    if (isNight) {
      ctx.strokeStyle = bright > 0.65 ? '#2d4d26' : bright > 0.3 ? '#1c331b' : '#101f11';
    } else {
      ctx.strokeStyle = bright > 0.72 ? '#78ab3e' : bright > 0.38 ? '#427528' : '#1f3f16';
    }
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + Math.sin(a) * len, y - Math.cos(a) * len);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = maxAniso;
  return tex;
}

/**
 * Seamless tiled meadow grass terrain texture for valley grounds outside the track.
 */
export function createMeadowGroundTexture(maxAniso: number, isNight: boolean): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(512, 512);
  ctx.fillStyle = isNight ? '#122014' : '#315726';
  ctx.fillRect(0, 0, 512, 512);

  for (let i = 0; i < 120; i++) {
    const x = Math.random() * 512;
    const y = Math.random() * 512;
    const r = 20 + Math.random() * 56;
    const g = ctx.createRadialGradient(x, y, 2, x, y, r);
    const light = Math.random() > 0.48;
    g.addColorStop(
      0,
      isNight
        ? (light ? 'rgba(34,58,32,0.28)' : 'rgba(8,14,10,0.34)')
        : (light ? 'rgba(92,138,52,0.32)' : 'rgba(22,42,18,0.34)')
    );
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }

  for (let i = 0; i < 4200; i++) {
    const x = Math.random() * 512;
    const y = Math.random() * 512;
    ctx.fillStyle = Math.random() > 0.5
      ? (isNight ? 'rgba(48,76,42,0.22)' : 'rgba(116,158,64,0.28)')
      : 'rgba(12,24,10,0.24)';
    ctx.fillRect(x, y, 2, 5);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(36, 36);
  tex.anisotropy = maxAniso;
  return tex;
}

export interface BuildingPbrMaps {
  map: THREE.CanvasTexture;
  emissiveMap: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
}

function finalizePbrMapSet(
  albedoC: HTMLCanvasElement,
  emissiveC: HTMLCanvasElement,
  roughC: HTMLCanvasElement,
  maxAniso: number
): BuildingPbrMaps {
  const mk = (c: HTMLCanvasElement, isColor: boolean): THREE.CanvasTexture => {
    const t = new THREE.CanvasTexture(c);
    if (isColor) t.colorSpace = THREE.SRGBColorSpace;
    t.wrapS = THREE.RepeatWrapping;
    t.wrapT = THREE.RepeatWrapping;
    t.anisotropy = maxAniso;
    return t;
  };
  return {
    map: mk(albedoC, true),
    emissiveMap: mk(emissiveC, true),
    roughnessMap: mk(roughC, false),
  };
}

/**
 * Modern Glass & Steel Curtain-Wall Skyscraper PBR maps (Diffuse + Emissive + Roughness).
 * Supports 'blue' and 'teal' architectural tinted glass palettes.
 */
export function createGlassSkyscraperPbrMaps(
  maxAniso: number,
  isNight: boolean,
  tint: 'blue' | 'teal' = 'blue'
): BuildingPbrMaps {
  const size = 512;
  const [aC, aCtx] = makeCanvas(size, size);
  const [eC, eCtx] = makeCanvas(size, size);
  const [rC, rCtx] = makeCanvas(size, size);

  const glassDark = tint === 'teal' ? '#0b2530' : '#0c1c38';
  const glassMid = tint === 'teal' ? '#164e63' : '#1e3a5f';
  const glassSky = tint === 'teal' ? '#67e8f9' : '#93c5fd';
  const spandrel = tint === 'teal' ? '#1e2f38' : '#1e293b';

  // Base tinted glass background
  const bg = aCtx.createLinearGradient(0, 0, size, size);
  bg.addColorStop(0, glassDark);
  bg.addColorStop(0.5, glassMid);
  bg.addColorStop(1, glassDark);
  aCtx.fillStyle = bg;
  aCtx.fillRect(0, 0, size, size);

  eCtx.fillStyle = '#000000';
  eCtx.fillRect(0, 0, size, size);

  // Smooth glass base roughness (~0.12)
  rCtx.fillStyle = '#202020';
  rCtx.fillRect(0, 0, size, size);

  const cols = 8;
  const rows = 8;
  const cw = size / cols;
  const ch = size / rows;

  for (let row = 0; row < rows; row++) {
    const ry = row * ch;
    for (let col = 0; col < cols; col++) {
      const rx = col * cw;
      const litChance = isNight ? 0.56 : 0.22;
      const rand = Math.random();

      // Subtle reflective glass pane gradient
      const pGrad = aCtx.createLinearGradient(rx, ry + 8, rx + cw, ry + ch);
      pGrad.addColorStop(0, rand > 0.72 ? glassSky : glassMid);
      pGrad.addColorStop(0.45, glassMid);
      pGrad.addColorStop(1, glassDark);
      aCtx.globalAlpha = rand > 0.78 ? 0.55 : 0.88;
      aCtx.fillStyle = pGrad;
      aCtx.fillRect(rx + 4, ry + 10, cw - 8, ch - 14);
      aCtx.globalAlpha = 1;

      // Subtle office ceiling / blinds silhouettes inside lit windows
      if (rand < litChance) {
        const warm = Math.random();
        const litColor =
          warm > 0.62 ? '#fde68a' : warm > 0.28 ? '#e0f2fe' : tint === 'teal' ? '#99f6e4' : '#bfdbfe';
        eCtx.fillStyle = litColor;
        eCtx.globalAlpha = isNight ? 0.65 + Math.random() * 0.3 : 0.28 + Math.random() * 0.2;
        eCtx.fillRect(rx + 6, ry + 13, cw - 12, ch - 20);
        // Subtle office divider / venetian blind stripe
        eCtx.fillStyle = '#090d14';
        eCtx.globalAlpha = 0.28;
        eCtx.fillRect(rx + 6, ry + 13 + (ch - 20) * 0.58, cw - 12, 4);
        eCtx.globalAlpha = 1;

        aCtx.fillStyle = litColor;
        aCtx.globalAlpha = isNight ? 0.25 : 0.14;
        aCtx.fillRect(rx + 6, ry + 13, cw - 12, ch - 20);
        aCtx.globalAlpha = 1;
      }

      // Vertical brushed aluminum mullion
      aCtx.fillStyle = '#475569';
      aCtx.fillRect(rx, ry, 5, ch);
      rCtx.fillStyle = '#7a7a7a';
      rCtx.fillRect(rx, ry, 5, ch);
    }

    // Horizontal structural slab spandrel band
    aCtx.fillStyle = spandrel;
    aCtx.fillRect(0, ry, size, 11);
    aCtx.fillStyle = '#64748b';
    aCtx.fillRect(0, ry + 9, size, 2);
    rCtx.fillStyle = '#9e9e9e';
    rCtx.fillRect(0, ry, size, 11);
    eCtx.fillStyle = '#000000';
    eCtx.fillRect(0, ry, size, 11);
  }

  // Diagonal sunlit sky reflection sheen across facade
  if (!isNight) {
    const sheen = aCtx.createLinearGradient(0, 0, size, size * 0.7);
    sheen.addColorStop(0.2, 'rgba(255,255,255,0)');
    sheen.addColorStop(0.42, 'rgba(219,234,254,0.16)');
    sheen.addColorStop(0.55, 'rgba(255,255,255,0)');
    aCtx.fillStyle = sheen;
    aCtx.fillRect(0, 0, size, size);
  }

  return finalizePbrMapSet(aC, eC, rC, maxAniso);
}

/**
 * Urban Commercial Tower / Hotel PBR maps: precast limestone/concrete cladding with
 * deep recessed vertical window bays and architectural cornice seams.
 */
export function createCommercialHotelPbrMaps(maxAniso: number, isNight: boolean): BuildingPbrMaps {
  const size = 512;
  const [aC, aCtx] = makeCanvas(size, size);
  const [eC, eCtx] = makeCanvas(size, size);
  const [rC, rCtx] = makeCanvas(size, size);

  aCtx.fillStyle = isNight ? '#333b4a' : '#b8b4aa';
  aCtx.fillRect(0, 0, size, size);
  eCtx.fillStyle = '#000000';
  eCtx.fillRect(0, 0, size, size);
  rCtx.fillStyle = '#d4d4d4';
  rCtx.fillRect(0, 0, size, size);

  // Subtle limestone/concrete micro-grain
  for (let i = 0; i < 6000; i++) {
    const x = Math.random() * size;
    const y = Math.random() * size;
    aCtx.fillStyle = Math.random() > 0.5 ? 'rgba(255,255,255,0.06)' : 'rgba(0,0,0,0.06)';
    aCtx.fillRect(x, y, 3, 2);
  }

  const cols = 6;
  const rows = 6;
  const cw = size / cols;
  const ch = size / rows;

  for (let row = 0; row < rows; row++) {
    const ry = row * ch;
    // Horizontal precast panel seam + shadow bevel
    aCtx.fillStyle = 'rgba(0,0,0,0.22)';
    aCtx.fillRect(0, ry + ch - 5, size, 5);
    aCtx.fillStyle = 'rgba(255,255,255,0.18)';
    aCtx.fillRect(0, ry, size, 3);

    for (let col = 0; col < cols; col++) {
      const rx = col * cw;
      // Vertical stone pilaster joint
      aCtx.fillStyle = 'rgba(0,0,0,0.14)';
      aCtx.fillRect(rx, ry, 2, ch);

      const wx = rx + 14;
      const wy = ry + 14;
      const ww = cw - 28;
      const wh = ch - 26;

      // Dark window recess shadow frame
      aCtx.fillStyle = '#1f2937';
      aCtx.fillRect(wx - 3, wy - 3, ww + 6, wh + 6);
      // Window sill ledge
      aCtx.fillStyle = isNight ? '#475569' : '#d6d3cb';
      aCtx.fillRect(wx - 5, wy + wh + 2, ww + 10, 5);

      // Tinted window glass
      const lit = Math.random() < (isNight ? 0.62 : 0.25);
      const wGrad = aCtx.createLinearGradient(wx, wy, wx + ww, wy + wh);
      if (lit) {
        const warm = Math.random() > 0.35;
        const glow = warm ? '#fde68a' : '#dbeafe';
        wGrad.addColorStop(0, warm ? '#785e32' : '#334e68');
        wGrad.addColorStop(1, '#1e293b');
        aCtx.fillStyle = wGrad;
        aCtx.fillRect(wx, wy, ww, wh);
        eCtx.fillStyle = glow;
        eCtx.globalAlpha = isNight ? 0.72 + Math.random() * 0.25 : 0.25;
        eCtx.fillRect(wx + 2, wy + 2, ww - 4, wh - 4);
        eCtx.globalAlpha = 1;
      } else {
        wGrad.addColorStop(0, '#334155');
        wGrad.addColorStop(0.5, '#1e293b');
        wGrad.addColorStop(1, '#0f172a');
        aCtx.fillStyle = wGrad;
        aCtx.fillRect(wx, wy, ww, wh);
      }
      // Smooth window pane roughness
      rCtx.fillStyle = '#242424';
      rCtx.fillRect(wx, wy, ww, wh);

      // Center vertical window mullion
      aCtx.fillStyle = '#334155';
      aCtx.fillRect(wx + ww * 0.5 - 1.5, wy, 3, wh);
      eCtx.fillStyle = '#000000';
      eCtx.fillRect(wx + ww * 0.5 - 1.5, wy, 3, wh);
    }
  }

  return finalizePbrMapSet(aC, eC, rC, maxAniso);
}

/**
 * Contemporary Residential Apartment PBR maps (warm terracotta brick or Mediterranean stucco).
 */
export function createApartmentFacadePbrMaps(
  maxAniso: number,
  isNight: boolean,
  variant: 'brick' | 'stucco'
): BuildingPbrMaps {
  const size = 512;
  const [aC, aCtx] = makeCanvas(size, size);
  const [eC, eCtx] = makeCanvas(size, size);
  const [rC, rCtx] = makeCanvas(size, size);

  if (variant === 'brick') {
    aCtx.fillStyle = isNight ? '#472822' : '#8c4a38';
  } else {
    aCtx.fillStyle = isNight ? '#423c34' : '#d8c3a5';
  }
  aCtx.fillRect(0, 0, size, size);

  eCtx.fillStyle = '#000000';
  eCtx.fillRect(0, 0, size, size);
  rCtx.fillStyle = '#e0e0e0';
  rCtx.fillRect(0, 0, size, size);

  if (variant === 'brick') {
    // Realistic staggered terracotta brick coursing
    const bh = 16;
    const bw = 36;
    for (let y = 0; y < size; y += bh) {
      const offset = (Math.floor(y / bh) % 2) * (bw / 2);
      for (let x = -bw; x < size + bw; x += bw) {
        const shade = (Math.random() - 0.5) * 28;
        const r = Math.min(255, Math.max(0, (isNight ? 78 : 148) + shade));
        const g = Math.min(255, Math.max(0, (isNight ? 42 : 76) + shade * 0.6));
        const b = Math.min(255, Math.max(0, (isNight ? 34 : 58) + shade * 0.5));
        aCtx.fillStyle = `rgb(${Math.round(r)},${Math.round(g)},${Math.round(b)})`;
        aCtx.fillRect(x + offset + 1, y + 1, bw - 2, bh - 2);
      }
    }
  } else {
    // Warm textured Mediterranean stucco speckles & soft plaster variation
    for (let i = 0; i < 6500; i++) {
      const x = Math.random() * size;
      const y = Math.random() * size;
      aCtx.fillStyle = Math.random() > 0.5 ? 'rgba(255,248,235,0.08)' : 'rgba(92,72,48,0.08)';
      aCtx.fillRect(x, y, 4, 3);
    }
  }

  const cols = 4;
  const rows = 4;
  const cw = size / cols;
  const ch = size / rows;

  for (let row = 0; row < rows; row++) {
    const ry = row * ch;
    // Floor belt trim
    aCtx.fillStyle = variant === 'brick' ? 'rgba(220,210,195,0.45)' : 'rgba(255,250,240,0.48)';
    aCtx.fillRect(0, ry, size, 6);

    for (let col = 0; col < cols; col++) {
      const rx = col * cw;
      const wx = rx + 26;
      const wy = ry + 26;
      const ww = cw - 52;
      const wh = ch - 52;

      // Exterior window casing
      aCtx.fillStyle = variant === 'brick' ? '#e7e5e4' : '#574a3c';
      aCtx.fillRect(wx - 5, wy - 5, ww + 10, wh + 10);
      // Warm evening interior apartment windows
      const lit = Math.random() < (isNight ? 0.68 : 0.3);
      if (lit) {
        const hue = Math.random() > 0.25 ? '#fbbf24' : '#fef3c7';
        aCtx.fillStyle = isNight ? '#7c5c26' : '#524b3c';
        aCtx.fillRect(wx, wy, ww, wh);
        eCtx.fillStyle = hue;
        eCtx.globalAlpha = isNight ? 0.8 + Math.random() * 0.2 : 0.26;
        eCtx.fillRect(wx + 3, wy + 3, ww - 6, wh - 6);
        eCtx.globalAlpha = 1;
      } else {
        aCtx.fillStyle = '#1e293b';
        aCtx.fillRect(wx, wy, ww, wh);
      }
      rCtx.fillStyle = '#282828';
      rCtx.fillRect(wx, wy, ww, wh);

      // Cross sash mullions
      aCtx.fillStyle = variant === 'brick' ? '#f5f5f4' : '#6c5d4c';
      aCtx.fillRect(wx + ww * 0.5 - 2, wy, 4, wh);
      aCtx.fillRect(wx, wy + wh * 0.55 - 2, ww, 4);
      eCtx.fillStyle = '#000000';
      eCtx.fillRect(wx + ww * 0.5 - 2, wy, 4, wh);
      eCtx.fillRect(wx, wy + wh * 0.55 - 2, ww, 4);
    }
  }

  return finalizePbrMapSet(aC, eC, rC, maxAniso);
}

/**
 * Street-level retail storefront PBR maps with illuminated display windows & dark steel mullions.
 */
export function createStorefrontPbrMaps(maxAniso: number, isNight: boolean): BuildingPbrMaps {
  const size = 256;
  const [aC, aCtx] = makeCanvas(size, size);
  const [eC, eCtx] = makeCanvas(size, size);
  const [rC, rCtx] = makeCanvas(size, size);

  aCtx.fillStyle = '#1f2937';
  aCtx.fillRect(0, 0, size, size);
  eCtx.fillStyle = '#000000';
  eCtx.fillRect(0, 0, size, size);
  rCtx.fillStyle = '#888888';
  rCtx.fillRect(0, 0, size, size);

  // Upper signage transom band
  aCtx.fillStyle = '#0f172a';
  aCtx.fillRect(0, 0, size, 62);
  aCtx.fillStyle = '#f59e0b';
  aCtx.fillRect(14, 18, 92, 24);
  aCtx.fillStyle = '#38bdf8';
  aCtx.fillRect(138, 18, 102, 24);
  eCtx.fillStyle = '#f59e0b';
  eCtx.globalAlpha = isNight ? 0.9 : 0.3;
  eCtx.fillRect(14, 18, 92, 24);
  eCtx.fillStyle = '#38bdf8';
  eCtx.fillRect(138, 18, 102, 24);
  eCtx.globalAlpha = 1;

  // 2 wide illuminated glass display bays
  for (let i = 0; i < 2; i++) {
    const x = 12 + i * 122;
    const g = aCtx.createLinearGradient(x, 76, x, 232);
    g.addColorStop(0, '#fef3c7');
    g.addColorStop(0.6, '#d97706');
    g.addColorStop(1, '#334155');
    aCtx.fillStyle = g;
    aCtx.fillRect(x, 76, 110, 160);
    eCtx.fillStyle = i === 0 ? '#fde68a' : '#e0f2fe';
    eCtx.globalAlpha = isNight ? 0.72 : 0.28;
    eCtx.fillRect(x + 4, 80, 102, 152);
    eCtx.globalAlpha = 1;
    rCtx.fillStyle = '#181818';
    rCtx.fillRect(x, 76, 110, 160);
  }

  return finalizePbrMapSet(aC, eC, rC, maxAniso);
}

/**
 * Glowing rooftop corporate / hotel neon billboard sign texture.
 */
export function createRooftopSignTexture(
  label: string,
  accent: string,
  bg: string,
  maxAniso: number
): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(512, 128);
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 512, 128);
  ctx.strokeStyle = accent;
  ctx.lineWidth = 8;
  ctx.strokeRect(4, 4, 504, 120);

  ctx.fillStyle = accent;
  ctx.font = 'italic 900 58px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(label, 256, 66);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAniso;
  return tex;
}

/**
 * Overhead start/finish digital LED race banner texture.
 */
export function createDigitalRaceBannerTexture(maxAniso: number): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(1024, 128);
  ctx.fillStyle = '#090d16';
  ctx.fillRect(0, 0, 1024, 128);

  // Subtle LED dot-matrix horizontal scanlines
  ctx.fillStyle = 'rgba(255,255,255,0.04)';
  for (let y = 0; y < 128; y += 6) {
    ctx.fillRect(0, y, 1024, 2);
  }

  ctx.strokeStyle = '#f59e0b';
  ctx.lineWidth = 6;
  ctx.strokeRect(4, 4, 1016, 120);

  // Checkered wing accents
  const sq = 16;
  for (let y = 16; y < 112; y += sq) {
    for (let x = 20; x < 100; x += sq) {
      ctx.fillStyle = ((x + y) / sq) % 2 === 0 ? '#f8fafc' : '#18181b';
      ctx.fillRect(x, y, sq, sq);
      ctx.fillRect(1024 - x - sq, y, sq, sq);
    }
  }

  ctx.fillStyle = '#fbbf24';
  ctx.font = 'italic 900 54px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('SPORTS CAR RASING', 512, 50);

  ctx.fillStyle = '#38bdf8';
  ctx.font = '700 24px sans-serif';
  ctx.fillText('GRAND PRIX CIRCUIT  ·  START / FINISH', 512, 96);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAniso;
  return tex;
}


