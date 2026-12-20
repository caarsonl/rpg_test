import * as THREE from 'three';

let currentAnisotropy = 1;
let texQuality = 'desktop'; // 'mobile' | 'desktop'

const pbrCache = new Map();

export function setTextureAnisotropy(val) {
  currentAnisotropy = Math.max(1, val | 0);
}

export function setTextureQuality(tier) {
  const next = tier === 'mobile' ? 'mobile' : 'desktop';
  if (next !== texQuality) {
    texQuality = next;
  }
}

export function getTextureQuality() {
  return texQuality;
}

function hash2(x, y, seed = 1337) {
  let n = Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(seed, 1442695041);
  n = (n ^ (n >>> 13)) * 1274126177;
  return ((n ^ (n >>> 16)) >>> 0) / 4294967295;
}

function tileableValueNoise(u, v, period, seed) {
  const gx = u * period;
  const gy = v * period;
  const x0 = Math.floor(gx);
  const y0 = Math.floor(gy);
  const fx = gx - x0;
  const fy = gy - y0;
  const sx = fx * fx * (3 - 2 * fx);
  const sy = fy * fy * (3 - 2 * fy);

  const ix0 = ((x0 % period) + period) % period;
  const iy0 = ((y0 % period) + period) % period;
  const ix1 = (ix0 + 1) % period;
  const iy1 = (iy0 + 1) % period;

  const v00 = hash2(ix0, iy0, seed);
  const v10 = hash2(ix1, iy0, seed);
  const v01 = hash2(ix0, iy1, seed);
  const v11 = hash2(ix1, iy1, seed);

  const a = v00 + (v10 - v00) * sx;
  const b = v01 + (v11 - v01) * sx;
  return a + (b - a) * sy;
}

function tileableFbm(u, v, basePeriod, octaves, seed) {
  let sum = 0;
  let amp = 0.5;
  let norm = 0;
  let p = basePeriod;
  for (let i = 0; i < octaves; i++) {
    sum += tileableValueNoise(u, v, p, seed + i * 97) * amp;
    norm += amp;
    amp *= 0.5;
    p *= 2;
  }
  return sum / norm;
}

function makeCanvas(size) {
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  return c;
}

function buildNormalCanvasFromHeight(heightField, size, strength = 2.6) {
  const canvas = makeCanvas(size);
  const ctx = canvas.getContext('2d');
  const img = ctx.createImageData(size, size);
  const d = img.data;
  const mask = size - 1;
  const isPow2 = (size & mask) === 0;

  for (let y = 0; y < size; y++) {
    const ym = isPow2 ? (y - 1) & mask : (y - 1 + size) % size;
    const yp = isPow2 ? (y + 1) & mask : (y + 1) % size;
    const row = y * size;
    const rowM = ym * size;
    const rowP = yp * size;
    for (let x = 0; x < size; x++) {
      const xm = isPow2 ? (x - 1) & mask : (x - 1 + size) % size;
      const xp = isPow2 ? (x + 1) & mask : (x + 1) % size;

      // Sobel gradient for crisp, noise-tolerant tangent-space normals
      const tl = heightField[rowM + xm];
      const t = heightField[rowM + x];
      const tr = heightField[rowM + xp];
      const l = heightField[row + xm];
      const r = heightField[row + xp];
      const bl = heightField[rowP + xm];
      const b = heightField[rowP + x];
      const br = heightField[rowP + xp];

      const dx = (tr + 2 * r + br - (tl + 2 * l + bl)) * strength;
      const dy = (bl + 2 * b + br - (tl + 2 * t + tr)) * strength;
      const invLen = 1 / Math.hypot(dx, dy, 1);

      const idx = (row + x) * 4;
      d[idx] = ((-dx * invLen) * 0.5 + 0.5) * 255;
      d[idx + 1] = ((-dy * invLen) * 0.5 + 0.5) * 255;
      d[idx + 2] = (invLen * 0.5 + 0.5) * 255;
      d[idx + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  return canvas;
}

function finalizeTexture(canvas, repeatX = 1, repeatY = 1, isColor = true) {
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.anisotropy = currentAnisotropy;
  tex.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.generateMipmaps = true;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.needsUpdate = true;
  return tex;
}

function heightFromLumaCanvas(canvas, size) {
  const data = canvas.getContext('2d').getImageData(0, 0, size, size).data;
  const h = new Float32Array(size * size);
  for (let i = 0; i < h.length; i++) {
    h[i] = data[i * 4] / 255;
  }
  return h;
}

export function createGroundPbr() {
  const key = `ground_${texQuality}`;
  if (pbrCache.has(key)) return pbrCache.get(key);

  const size = texQuality === 'mobile' ? 256 : 512;
  const colCanvas = makeCanvas(size);
  const roughCanvas = makeCanvas(size);
  const colCtx = colCanvas.getContext('2d');
  const roughCtx = roughCanvas.getContext('2d');

  const colImg = colCtx.createImageData(size, size);
  const roughImg = roughCtx.createImageData(size, size);
  const cData = colImg.data;
  const rData = roughImg.data;
  const heightField = new Float32Array(size * size);

  for (let y = 0; y < size; y++) {
    const v = y / size;
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const macro = tileableFbm(u, v, 4, 4, 101);
      const mid = tileableFbm(u, v, 12, 3, 211);
      const strata = tileableValueNoise(u * 0.8 + macro * 0.12, v * 1.4, 8, 419);
      const grain = hash2(x, y, 307);

      // Cellular-like dry soil fissures
      const ridgeA = Math.abs(tileableValueNoise(u + mid * 0.05, v + macro * 0.04, 8, 521) * 2 - 1);
      const ridgeB = Math.abs(tileableValueNoise(u * 1.0 - macro * 0.03, v + mid * 0.06, 16, 617) * 2 - 1);
      const crackA = ridgeA < 0.055 ? (1 - ridgeA / 0.055) : 0;
      const crackB = ridgeB < 0.04 ? (1 - ridgeB / 0.04) * 0.55 : 0;
      const crack = Math.min(1, crackA * crackA + crackB * 0.65);

      const pebbleRoll = grain > 0.968 ? (grain - 0.968) / 0.032 : 0;
      const h = THREE.MathUtils.clamp(
        macro * 0.45 + mid * 0.30 + strata * 0.14 + grain * 0.08 + pebbleRoll * 0.35 - crack * 0.42,
        0,
        1,
      );
      const pIdx = y * size + x;
      heightField[pIdx] = h;

      const idx = pIdx * 4;
      const dustVar = (macro - 0.5) * 34 + (strata - 0.5) * 18;
      const ao = 1 - crack * 0.36;
      const pebbleBoost = pebbleRoll * 44;
      const base = (164 + (h - 0.5) * 72 + pebbleBoost) * ao;

      // Neutral warm-mineral base so biome vertex colors tint vibrantly without muddying
      cData[idx] = Math.max(48, Math.min(248, base + dustVar * 0.55 + 4));
      cData[idx + 1] = Math.max(48, Math.min(248, base + dustVar * 0.3 + 4));
      cData[idx + 2] = Math.max(42, Math.min(240, base - 5 - dustVar * 0.25));
      cData[idx + 3] = 255;

      // Exposed mineral pebbles & compacted ridges catch slight sheen; fissures stay dead matte
      const rVal = Math.max(132, Math.min(252, (230 - (mid - 0.45) * 58 - pebbleRoll * 72 + crack * 28) | 0));
      rData[idx] = rData[idx + 1] = rData[idx + 2] = rVal;
      rData[idx + 3] = 255;
    }
  }

  colCtx.putImageData(colImg, 0, 0);
  roughCtx.putImageData(roughImg, 0, 0);
  const normCanvas = buildNormalCanvasFromHeight(heightField, size, texQuality === 'mobile' ? 2.4 : 3.4);

  const res = {
    map: finalizeTexture(colCanvas, 42, 42, true),
    normalMap: finalizeTexture(normCanvas, 42, 42, false),
    roughnessMap: finalizeTexture(roughCanvas, 42, 42, false),
  };
  pbrCache.set(key, res);
  return res;
}

export function createPlazaPbr() {
  const key = `plaza_${texQuality}`;
  if (pbrCache.has(key)) return pbrCache.get(key);

  const size = texQuality === 'mobile' ? 256 : 512;
  const colCanvas = makeCanvas(size);
  const bumpCanvas = makeCanvas(size);
  const roughCanvas = makeCanvas(size);
  const colCtx = colCanvas.getContext('2d');
  const bumpCtx = bumpCanvas.getContext('2d');
  const roughCtx = roughCanvas.getContext('2d');

  // Recessed slate mortar (softened from harsh black so plaza tiles read sleek, not checkerboard)
  colCtx.fillStyle = '#3b4846';
  colCtx.fillRect(0, 0, size, size);
  bumpCtx.fillStyle = '#2c2c2c';
  bumpCtx.fillRect(0, 0, size, size);
  roughCtx.fillStyle = '#ececec';
  roughCtx.fillRect(0, 0, size, size);

  const rows = 8;
  const cols = 8;
  const tileW = size / cols;
  const tileH = size / rows;
  const pad = size >= 512 ? 3 : 2;
  const bevel = size >= 512 ? 4 : 2;

  for (let r = 0; r < rows; r++) {
    const offset = (r % 2) * (tileW * 0.5);
    for (let c = -1; c <= cols; c++) {
      const x = c * tileW + offset;
      const y = r * tileH;
      const tx = ((c % cols) + cols) % cols;
      const seed = hash2(tx, r, 555);
      const shade = 114 + Math.round(seed * 34);
      const warm = Math.round((hash2(tx, r, 777) - 0.5) * 14);
      const blue = Math.round((hash2(tx, r, 913) - 0.5) * 10);

      // Outer chamfer rim
      colCtx.fillStyle = `rgb(${shade - 10 + warm},${shade - 6},${shade - 6 + blue})`;
      colCtx.fillRect(x + pad, y + pad, tileW - pad * 2, tileH - pad * 2);

      // Inner dressed basalt-slate face (subtle matte-satin variation, no harsh plastic glare)
      const innerGrad = colCtx.createLinearGradient(x + pad, y + pad, x + tileW - pad, y + tileH - pad);
      innerGrad.addColorStop(0, `rgb(${shade + 8 + warm},${shade + 11},${shade + 10 + blue})`);
      innerGrad.addColorStop(1, `rgb(${shade - 4 + warm},${shade + 1},${shade + 1 + blue})`);
      colCtx.fillStyle = innerGrad;
      colCtx.fillRect(x + pad + bevel, y + pad + bevel, tileW - (pad + bevel) * 2, tileH - (pad + bevel) * 2);

      // Subtle bevel edge highlight & recess shadow
      colCtx.fillStyle = 'rgba(225, 240, 238, 0.11)';
      colCtx.fillRect(x + pad + 1, y + pad + 1, tileW - (pad + 1) * 2, Math.max(1, bevel * 0.45));
      colCtx.fillRect(x + pad + 1, y + pad + 1, Math.max(1, bevel * 0.45), tileH - (pad + 1) * 2);
      colCtx.fillStyle = 'rgba(18, 28, 28, 0.14)';
      colCtx.fillRect(x + pad + 1, y + tileH - pad - Math.max(1, bevel * 0.45), tileW - (pad + 1) * 2, Math.max(1, bevel * 0.45));

      // Corner tactical anchor bolt
      if (tx % 2 === 0 && r % 2 === 0 && size >= 512) {
        colCtx.fillStyle = 'rgba(72, 195, 180, 0.22)';
        colCtx.fillRect(x + pad + bevel + 3, y + pad + bevel + 3, 3, 3);
      }

      // Bump height (gentler transitions so normals stay crisp & architectural)
      bumpCtx.fillStyle = '#c4c4c4';
      bumpCtx.fillRect(x + pad, y + pad, tileW - pad * 2, tileH - pad * 2);
      const bv = 198 + Math.round(seed * 24);
      bumpCtx.fillStyle = `rgb(${bv},${bv},${bv})`;
      bumpCtx.fillRect(x + pad + bevel, y + pad + bevel, tileW - (pad + bevel) * 2, tileH - (pad + bevel) * 2);

      // Satin-matte stone roughness (prevents harsh waffle specular glare)
      const rv = 172 + Math.round((1 - seed) * 48);
      roughCtx.fillStyle = `rgb(${rv},${rv},${rv})`;
      roughCtx.fillRect(x + pad + bevel, y + pad + bevel, tileW - (pad + bevel) * 2, tileH - (pad + bevel) * 2);

      // Subtle hairline cracks on select tiles (color only + very gentle micro-groove)
      if (seed > 0.78) {
        colCtx.strokeStyle = 'rgba(26, 36, 34, 0.30)';
        colCtx.lineWidth = 1;
        colCtx.beginPath();
        colCtx.moveTo(x + pad + bevel + 5, y + tileH * 0.24);
        colCtx.lineTo(x + tileW * 0.48, y + tileH * 0.52);
        colCtx.lineTo(x + tileW - pad - bevel - 5, y + tileH * 0.76);
        colCtx.stroke();
      }
    }
  }

  // Brushed aggregate speckle & subtle Cherenkov moss in mortar joints
  const speckCount = texQuality === 'mobile' ? 1400 : 3800;
  for (let i = 0; i < speckCount; i++) {
    const x = (hash2(i, 11, 901) * size) | 0;
    const y = (hash2(i, 29, 901) * size) | 0;
    const bright = hash2(i, 47, 901) > 0.48;
    colCtx.fillStyle = bright ? 'rgba(225,245,240,0.06)' : 'rgba(18,26,24,0.08)';
    colCtx.fillRect(x, y, 2, 2);
  }
  for (let i = 0; i < 80; i++) {
    const r = i % rows;
    const x = (hash2(i, 3, 613) * size) | 0;
    const y = r * tileH + (hash2(i, 9, 613) - 0.5) * 4;
    colCtx.fillStyle = 'rgba(72, 185, 138, 0.22)';
    colCtx.fillRect(x, y, size >= 512 ? 6 : 4, size >= 512 ? 2 : 1.5);
  }

  const heightField = heightFromLumaCanvas(bumpCanvas, size);
  const normCanvas = buildNormalCanvasFromHeight(heightField, size, 0.85);

  const res = {
    map: finalizeTexture(colCanvas, 6, 6, true),
    normalMap: finalizeTexture(normCanvas, 6, 6, false),
    roughnessMap: finalizeTexture(roughCanvas, 6, 6, false),
  };
  pbrCache.set(key, res);
  return res;
}

export function createConcretePbr() {
  const key = `concrete_${texQuality}`;
  if (pbrCache.has(key)) return pbrCache.get(key);

  const size = texQuality === 'mobile' ? 256 : 512;
  const colCanvas = makeCanvas(size);
  const roughCanvas = makeCanvas(size);
  const colCtx = colCanvas.getContext('2d');
  const roughCtx = roughCanvas.getContext('2d');

  const colImg = colCtx.createImageData(size, size);
  const roughImg = roughCtx.createImageData(size, size);
  const cData = colImg.data;
  const rData = roughImg.data;
  const heightField = new Float32Array(size * size);

  for (let y = 0; y < size; y++) {
    const v = y / size;
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const n = tileableFbm(u, v, 8, 4, 701);
      const pit = tileableValueNoise(u, v, 32, 743);
      const fine = hash2(x, y, 733);
      const p = pit < 0.12 ? (0.12 - pit) * 3.0 : 0;

      const h = THREE.MathUtils.clamp(0.55 + (n - 0.5) * 0.45 + (fine - 0.5) * 0.12 - p * 0.5, 0, 1);
      const pIdx = y * size + x;
      heightField[pIdx] = h;

      // Subtle vertical weathering wash
      const streak = (tileableValueNoise(u, v * 0.25, 14, 809) - 0.5) * 18;
      const base = 152 + (n - 0.5) * 44 + (fine - 0.5) * 16 - p * 42 + streak;
      const idx = pIdx * 4;
      cData[idx] = Math.max(60, Math.min(228, base + 2));
      cData[idx + 1] = Math.max(60, Math.min(228, base + 4));
      cData[idx + 2] = Math.max(58, Math.min(224, base + 1));
      cData[idx + 3] = 255;

      const r = Math.max(145, Math.min(250, (208 + (0.5 - n) * 52 + p * 35) | 0));
      rData[idx] = rData[idx + 1] = rData[idx + 2] = r;
      rData[idx + 3] = 255;
    }
  }
  colCtx.putImageData(colImg, 0, 0);
  roughCtx.putImageData(roughImg, 0, 0);

  // Brutalist formwork panels, tie-holes, AO seams & rust drips
  const panels = 4;
  const step = size / panels;
  const s = size / 256;
  for (let i = 0; i < panels; i++) {
    const py = i * step;
    const seamG = colCtx.createLinearGradient(0, py, 0, py + 12 * s);
    seamG.addColorStop(0, 'rgba(28, 34, 32, 0.42)');
    seamG.addColorStop(1, 'rgba(28, 34, 32, 0)');
    colCtx.fillStyle = seamG;
    colCtx.fillRect(0, py, size, 12 * s);

    colCtx.fillStyle = 'rgba(22, 28, 26, 0.55)';
    colCtx.fillRect(0, py, size, 2 * s);
    colCtx.fillStyle = 'rgba(225, 236, 230, 0.18)';
    colCtx.fillRect(0, py + 2 * s, size, 1.5 * s);

    // Stamp seam trench into heightField
    for (let dy = 0; dy < Math.ceil(2 * s); dy++) {
      const row = ((py + dy) | 0) % size;
      for (let x = 0; x < size; x++) heightField[row * size + x] *= 0.25;
    }

    // Vertical panel joint staggered by row
    const vx = (((i % 2) * 0.5 + 0.5) * size) % size;
    colCtx.fillStyle = 'rgba(22, 28, 26, 0.42)';
    colCtx.fillRect(vx, py, 2 * s, step);

    for (let k = 0; k < 4; k++) {
      const tx = (k + 0.5) * step;
      const ty = py + step * 0.48;
      colCtx.fillStyle = 'rgba(30, 34, 32, 0.58)';
      colCtx.beginPath();
      colCtx.arc(tx, ty, 2.5 * s, 0, Math.PI * 2);
      colCtx.fill();

      const drip = colCtx.createLinearGradient(tx, ty, tx, py + step * 0.96);
      drip.addColorStop(0, 'rgba(122, 68, 36, 0.36)');
      drip.addColorStop(1, 'rgba(122, 68, 36, 0)');
      colCtx.fillStyle = drip;
      colCtx.fillRect(tx - 2.2 * s, ty, 4.4 * s, step * 0.48);
    }
  }

  const normCanvas = buildNormalCanvasFromHeight(heightField, size, 2.5);
  const res = {
    map: finalizeTexture(colCanvas, 2, 2, true),
    normalMap: finalizeTexture(normCanvas, 2, 2, false),
    roughnessMap: finalizeTexture(roughCanvas, 2, 2, false),
  };
  pbrCache.set(key, res);
  return res;
}

export function createCorrugatedMetalPbr(baseHex = '#526268') {
  const key = `metal_${baseHex}_${texQuality}`;
  if (pbrCache.has(key)) return pbrCache.get(key);

  const size = texQuality === 'mobile' ? 128 : 256;
  const colCanvas = makeCanvas(size);
  const roughCanvas = makeCanvas(size);
  const colCtx = colCanvas.getContext('2d');
  const roughCtx = roughCanvas.getContext('2d');
  const heightField = new Float32Array(size * size);

  colCtx.fillStyle = baseHex;
  colCtx.fillRect(0, 0, size, size);
  roughCtx.fillStyle = '#848484';
  roughCtx.fillRect(0, 0, size, size);

  const ribs = 12;
  const ribW = size / ribs;
  for (let i = 0; i < ribs; i++) {
    const x = i * ribW;
    const g = colCtx.createLinearGradient(x, 0, x + ribW, 0);
    g.addColorStop(0, 'rgba(0,0,0,0.28)');
    g.addColorStop(0.28, 'rgba(255,255,255,0.22)');
    g.addColorStop(0.55, 'rgba(0,0,0,0.03)');
    g.addColorStop(1, 'rgba(0,0,0,0.28)');
    colCtx.fillStyle = g;
    colCtx.fillRect(x, 0, ribW, size);

    // Shiny ridge crests vs darker troughs in roughness
    const rg = roughCtx.createLinearGradient(x, 0, x + ribW, 0);
    rg.addColorStop(0, '#c8c8c8');
    rg.addColorStop(0.32, '#5e5e5e');
    rg.addColorStop(0.68, '#888888');
    rg.addColorStop(1, '#c8c8c8');
    roughCtx.fillStyle = rg;
    roughCtx.fillRect(x, 0, ribW, size);

    for (let px = Math.floor(x); px < Math.min(size, Math.ceil(x + ribW)); px++) {
      const t = (px - x) / ribW;
      const h = 0.5 + 0.45 * Math.sin(t * Math.PI * 2);
      for (let y = 0; y < size; y++) {
        heightField[y * size + px] = h;
      }
    }
  }

  // Horizontal rivet seams
  for (const frac of [0.25, 0.75]) {
    const ry = size * frac;
    colCtx.fillStyle = 'rgba(20, 26, 28, 0.48)';
    colCtx.fillRect(0, ry - 1, size, 2);
    for (let i = 0; i < ribs; i++) {
      const rx = (i + 0.35) * ribW;
      colCtx.fillStyle = 'rgba(225, 235, 240, 0.38)';
      colCtx.fillRect(rx, ry - 2, 2.5, 2.5);
    }
  }

  // Rust oxidation patches (also roughened so rust is dead matte while bare steel gleams)
  const rustCount = texQuality === 'mobile' ? 18 : 34;
  for (let i = 0; i < rustCount; i++) {
    const rx = hash2(i, 5, 811) * size;
    const ry = hash2(i, 13, 811) * size;
    const rad = (5 + hash2(i, 19, 811) * 14) * (size / 128);
    const rg = colCtx.createRadialGradient(rx, ry, 1, rx, ry, rad);
    rg.addColorStop(0, 'rgba(138, 66, 32, 0.44)');
    rg.addColorStop(1, 'rgba(138, 66, 32, 0)');
    colCtx.fillStyle = rg;
    colCtx.beginPath();
    colCtx.arc(rx, ry, rad, 0, Math.PI * 2);
    colCtx.fill();

    const rRough = roughCtx.createRadialGradient(rx, ry, 1, rx, ry, rad);
    rRough.addColorStop(0, 'rgba(235, 235, 235, 0.9)');
    rRough.addColorStop(1, 'rgba(235, 235, 235, 0)');
    roughCtx.fillStyle = rRough;
    roughCtx.beginPath();
    roughCtx.arc(rx, ry, rad, 0, Math.PI * 2);
    roughCtx.fill();
  }

  const normCanvas = buildNormalCanvasFromHeight(heightField, size, 2.8);
  const res = {
    map: finalizeTexture(colCanvas, 2, 2, true),
    normalMap: finalizeTexture(normCanvas, 2, 2, false),
    roughnessMap: finalizeTexture(roughCanvas, 2, 2, false),
  };
  pbrCache.set(key, res);
  return res;
}

export function createArmorPbr() {
  const key = `armor_${texQuality}`;
  if (pbrCache.has(key)) return pbrCache.get(key);

  const size = texQuality === 'mobile' ? 128 : 256;
  const colCanvas = makeCanvas(size);
  const roughCanvas = makeCanvas(size);
  const colCtx = colCanvas.getContext('2d');
  const roughCtx = roughCanvas.getContext('2d');
  const heightField = new Float32Array(size * size);

  // Brushed tactical alloy weave
  colCtx.fillStyle = '#c8d0d0';
  colCtx.fillRect(0, 0, size, size);
  roughCtx.fillStyle = '#909090';
  roughCtx.fillRect(0, 0, size, size);

  for (let y = 0; y < size; y++) {
    const brush = (hash2(y, 17, 331) - 0.5) * 14;
    colCtx.fillStyle = brush > 0 ? `rgba(255,255,255,${(brush / 90).toFixed(3)})` : `rgba(20,28,28,${(-brush / 90).toFixed(3)})`;
    colCtx.fillRect(0, y, size, 1);
    const rv = Math.max(85, Math.min(185, (124 + brush * 1.6) | 0));
    roughCtx.fillStyle = `rgb(${rv},${rv},${rv})`;
    roughCtx.fillRect(0, y, size, 1);
    for (let x = 0; x < size; x++) {
      heightField[y * size + x] = 0.65 + (brush / 140);
    }
  }

  // Subtle tactical panel lines & rivets
  const cells = 4;
  const step = size / cells;
  colCtx.strokeStyle = 'rgba(28, 38, 38, 0.36)';
  colCtx.lineWidth = size >= 256 ? 2 : 1;
  for (let i = 0; i < cells; i++) {
    const p = i * step;
    colCtx.beginPath();
    colCtx.moveTo(0, p);
    colCtx.lineTo(size, p);
    colCtx.moveTo(p, 0);
    colCtx.lineTo(p, size);
    colCtx.stroke();

    for (let r = 0; r < size; r++) {
      const idxA = (p | 0) * size + r;
      const idxB = r * size + (p | 0);
      if (idxA < heightField.length) heightField[idxA] *= 0.25;
      if (idxB < heightField.length) heightField[idxB] *= 0.25;
    }

    for (let j = 0; j < cells; j++) {
      colCtx.fillStyle = 'rgba(240, 250, 250, 0.35)';
      colCtx.fillRect(p + 5, j * step + 5, 2.5, 2.5);
    }
  }

  const normCanvas = buildNormalCanvasFromHeight(heightField, size, 2.2);
  const res = {
    map: finalizeTexture(colCanvas, 2, 2, true),
    normalMap: finalizeTexture(normCanvas, 2, 2, false),
    roughnessMap: finalizeTexture(roughCanvas, 2, 2, false),
  };
  pbrCache.set(key, res);
  return res;
}

export function createWoodPbr() {
  const key = `wood_${texQuality}`;
  if (pbrCache.has(key)) return pbrCache.get(key);

  const size = texQuality === 'mobile' ? 128 : 256;
  const colCanvas = makeCanvas(size);
  const bumpCanvas = makeCanvas(size);
  const roughCanvas = makeCanvas(size);
  const colCtx = colCanvas.getContext('2d');
  const bumpCtx = bumpCanvas.getContext('2d');
  const roughCtx = roughCanvas.getContext('2d');

  colCtx.fillStyle = '#75543b';
  colCtx.fillRect(0, 0, size, size);
  bumpCtx.fillStyle = '#909090';
  bumpCtx.fillRect(0, 0, size, size);
  roughCtx.fillStyle = '#d4d4d4';
  roughCtx.fillRect(0, 0, size, size);

  const planks = 6;
  const ph = size / planks;
  for (let p = 0; p < planks; p++) {
    const y = p * ph;
    const tone = (hash2(p, 7, 444) - 0.5) * 28;
    colCtx.fillStyle = `rgb(${120 + tone},${86 + tone * 0.7},${58 + tone * 0.5})`;
    colCtx.fillRect(0, y + 1, size, ph - 2);

    const grainCount = texQuality === 'mobile' ? 8 : 14;
    for (let g = 0; g < grainCount; g++) {
      const gy = y + 2 + (g / grainCount) * (ph - 4);
      colCtx.strokeStyle = g % 2 === 0 ? 'rgba(42, 26, 15, 0.25)' : 'rgba(186, 142, 98, 0.16)';
      colCtx.lineWidth = 1;
      colCtx.beginPath();
      colCtx.moveTo(0, gy);
      colCtx.bezierCurveTo(
        size * 0.33,
        gy + Math.sin(p * 2 + g) * 2.5,
        size * 0.66,
        gy - Math.cos(p + g * 0.7) * 2.5,
        size,
        gy + Math.sin(p * 2 + g) * 2.0,
      );
      colCtx.stroke();

      bumpCtx.strokeStyle = g % 2 === 0 ? '#747474' : '#b2b2b2';
      bumpCtx.beginPath();
      bumpCtx.moveTo(0, gy);
      bumpCtx.lineTo(size, gy + Math.sin(p * 2 + g) * 1.6);
      bumpCtx.stroke();
    }

    // Nails
    colCtx.fillStyle = 'rgba(32, 30, 28, 0.68)';
    colCtx.fillRect(8, y + ph * 0.3, 3, 3);
    colCtx.fillRect(8, y + ph * 0.7, 3, 3);
    colCtx.fillRect(size - 12, y + ph * 0.3, 3, 3);
    colCtx.fillRect(size - 12, y + ph * 0.7, 3, 3);

    // Gap
    colCtx.fillStyle = 'rgba(22, 14, 8, 0.68)';
    colCtx.fillRect(0, y, size, 2);
    bumpCtx.fillStyle = '#202020';
    bumpCtx.fillRect(0, y, size, 2);
    roughCtx.fillStyle = '#f2f2f2';
    roughCtx.fillRect(0, y, size, 2);
  }

  const normCanvas = buildNormalCanvasFromHeight(heightFromLumaCanvas(bumpCanvas, size), size, 0.95);
  const res = {
    map: finalizeTexture(colCanvas, 2, 2, true),
    normalMap: finalizeTexture(normCanvas, 2, 2, false),
    roughnessMap: finalizeTexture(roughCanvas, 2, 2, false),
  };
  pbrCache.set(key, res);
  return res;
}

let cachedHazardTex = null;
export function createHazardStripeTexture() {
  if (cachedHazardTex) return cachedHazardTex;
  const size = 256;
  const c = makeCanvas(size);
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#d8b62c';
  ctx.fillRect(0, 0, size, size);

  ctx.fillStyle = '#1b1d17';
  const stripe = 32;
  for (let i = -size; i < size * 2; i += stripe * 2) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i + stripe, 0);
    ctx.lineTo(i + stripe - size, size);
    ctx.lineTo(i - size, size);
    ctx.closePath();
    ctx.fill();
  }

  // Scuff & grime wear
  for (let i = 0; i < 420; i++) {
    const gx = hash2(i, 3, 409) * size;
    const gy = hash2(i, 19, 409) * size;
    ctx.fillStyle = i % 3 === 0 ? 'rgba(95, 58, 28, 0.25)' : 'rgba(20, 24, 18, 0.20)';
    ctx.fillRect(gx, gy, 3 + (i % 6), 2 + (i % 3));
  }
  const tex = finalizeTexture(c, 3, 1, true);
  cachedHazardTex = tex;
  return tex;
}

let cachedGlowTex = null;
export function createSoftGlowTexture() {
  if (cachedGlowTex) return cachedGlowTex;
  const size = 128;
  const canvas = makeCanvas(size);
  const ctx = canvas.getContext('2d');
  const g = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  g.addColorStop(0.0, 'rgba(255, 255, 255, 1.0)');
  g.addColorStop(0.18, 'rgba(255, 255, 255, 0.90)');
  g.addColorStop(0.45, 'rgba(255, 255, 255, 0.34)');
  g.addColorStop(0.75, 'rgba(255, 255, 255, 0.08)');
  g.addColorStop(1.0, 'rgba(255, 255, 255, 0.0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  cachedGlowTex = tex;
  return tex;
}

let cachedShadowTex = null;
export function createContactShadowTexture() {
  if (cachedShadowTex) return cachedShadowTex;
  const size = 128;
  const canvas = makeCanvas(size);
  const ctx = canvas.getContext('2d');
  const g = ctx.createRadialGradient(size / 2, size / 2, 2, size / 2, size / 2, size / 2);
  g.addColorStop(0.0, 'rgba(4, 10, 10, 0.65)');
  g.addColorStop(0.48, 'rgba(4, 10, 10, 0.30)');
  g.addColorStop(0.78, 'rgba(4, 10, 10, 0.08)');
  g.addColorStop(1.0, 'rgba(4, 10, 10, 0.0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  cachedShadowTex = tex;
  return tex;
}

/**
 * Generates a rich twilight wasteland IBL environment map via PMREMGenerator
 * so metallic armor, blades, crystals, and concrete get luminous ambient reflections.
 */
export function createEnvironmentMap(renderer) {
  const pmrem = new THREE.PMREMGenerator(renderer);
  pmrem.compileEquirectangularShader();

  const envScene = new THREE.Scene();

  const skyGeo = new THREE.SphereGeometry(40, 24, 14);
  const skyMat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    vertexShader: `
      varying vec3 vPos;
      void main() {
        vPos = normalize(position);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      varying vec3 vPos;
      void main() {
        float h = vPos.y;
        vec3 zenith = vec3(0.13, 0.28, 0.36);
        vec3 horizon = vec3(0.56, 0.62, 0.54);
        vec3 ground = vec3(0.28, 0.31, 0.26);
        vec3 col = h >= 0.0
          ? mix(horizon, zenith, pow(clamp(h, 0.0, 1.0), 0.52))
          : mix(horizon * 0.72, ground, pow(clamp(-h, 0.0, 1.0), 0.45));

        vec3 sunDir = normalize(vec3(0.50, 0.28, -0.82));
        float sunAmt = max(dot(vPos, sunDir), 0.0);
        col += vec3(2.1, 1.35, 0.65) * pow(sunAmt, 5.0);
        col += vec3(3.1, 2.5, 1.6) * pow(sunAmt, 36.0);

        // Opposite Cherenkov emerald sky bounce so dark faces gleam cool lime/cyan
        vec3 rimDir = normalize(vec3(-0.62, 0.36, 0.68));
        float rimAmt = max(dot(vPos, rimDir), 0.0);
        col += vec3(0.38, 0.92, 0.85) * pow(rimAmt, 2.8);

        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });
  envScene.add(new THREE.Mesh(skyGeo, skyMat));

  const cardMat1 = new THREE.MeshBasicMaterial({ color: new THREE.Color(2.6, 1.9, 1.1) });
  const card1 = new THREE.Mesh(new THREE.PlaneGeometry(18, 11), cardMat1);
  card1.position.set(20, 18, -32);
  card1.lookAt(0, 0, 0);
  envScene.add(card1);

  const cardMat2 = new THREE.MeshBasicMaterial({ color: new THREE.Color(0.65, 1.5, 1.55) });
  const card2 = new THREE.Mesh(new THREE.PlaneGeometry(24, 13), cardMat2);
  card2.position.set(-24, 16, 24);
  card2.lookAt(0, 0, 0);
  envScene.add(card2);

  const cardMat3 = new THREE.MeshBasicMaterial({ color: new THREE.Color(0.75, 1.15, 0.38) });
  const card3 = new THREE.Mesh(new THREE.PlaneGeometry(22, 8), cardMat3);
  card3.position.set(16, -6, 18);
  card3.lookAt(0, 0, 0);
  envScene.add(card3);

  const rt = pmrem.fromScene(envScene, 0.035);
  skyGeo.dispose();
  skyMat.dispose();
  card1.geometry.dispose();
  cardMat1.dispose();
  card2.geometry.dispose();
  cardMat2.dispose();
  card3.geometry.dispose();
  cardMat3.dispose();
  pmrem.dispose();

  return rt.texture;
}

let cachedNuclearSignTex = null;
export function createNuclearSignTexture() {
  if (cachedNuclearSignTex) return cachedNuclearSignTex;
  const size = 256;
  const canvas = makeCanvas(size);
  const ctx = canvas.getContext('2d');

  // Weathered caution yellow background
  const bg = ctx.createLinearGradient(0, 0, size, size);
  bg.addColorStop(0, '#e0be2f');
  bg.addColorStop(1, '#bd9620');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, size, size);

  ctx.strokeStyle = '#181a14';
  ctx.lineWidth = 14;
  ctx.strokeRect(10, 10, size - 20, size - 20);

  // Diagonal warning stripes along top & bottom
  ctx.fillStyle = '#181a14';
  for (let i = -2; i < 12; i++) {
    ctx.beginPath();
    ctx.moveTo(i * 28, 0);
    ctx.lineTo(i * 28 + 14, 0);
    ctx.lineTo(i * 28 + 2, 24);
    ctx.lineTo(i * 28 - 12, 24);
    ctx.closePath();
    ctx.fill();

    ctx.beginPath();
    ctx.moveTo(i * 28, size - 24);
    ctx.lineTo(i * 28 + 14, size - 24);
    ctx.lineTo(i * 28 + 2, size);
    ctx.lineTo(i * 28 - 12, size);
    ctx.closePath();
    ctx.fill();
  }

  // Iconic 3-blade radioactive trefoil symbol
  const cx = size / 2;
  const cy = size / 2 - 14;
  ctx.fillStyle = '#141710';
  for (let b = 0; b < 3; b++) {
    const startA = -Math.PI / 2 + b * ((Math.PI * 2) / 3) - 0.52;
    const endA = startA + 1.04;
    ctx.beginPath();
    ctx.arc(cx, cy, 58, startA, endA);
    ctx.arc(cx, cy, 20, endA, startA, true);
    ctx.closePath();
    ctx.fill();
  }
  ctx.beginPath();
  ctx.arc(cx, cy, 12, 0, Math.PI * 2);
  ctx.fill();

  // Crisp stenciled warning label
  ctx.fillStyle = '#141710';
  ctx.font = 'bold 26px ui-monospace, monospace';
  ctx.textAlign = 'center';
  ctx.fillText('RAD HAZARD', cx, size - 44);

  // Grime / rust scratches
  for (let i = 0; i < 240; i++) {
    const gx = hash2(i, 7, 947) * size;
    const gy = hash2(i, 23, 947) * size;
    ctx.fillStyle = i % 3 === 0 ? 'rgba(95, 58, 28, 0.32)' : 'rgba(20, 24, 16, 0.22)';
    ctx.fillRect(gx, gy, 3 + (i % 6), 2 + (i % 4));
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.anisotropy = currentAnisotropy;
  tex.colorSpace = THREE.SRGBColorSpace;
  cachedNuclearSignTex = tex;
  return tex;
}

let cachedMistTex = null;
export function createToxicMistTexture() {
  if (cachedMistTex) return cachedMistTex;
  const size = 256;
  const canvas = makeCanvas(size);
  const ctx = canvas.getContext('2d');
  // Multi-puff organic cloud alpha so mist never looks like a flat circle
  const puffs = [
    [0.50, 0.50, 0.42, 0.36],
    [0.34, 0.52, 0.30, 0.26],
    [0.67, 0.48, 0.28, 0.24],
    [0.48, 0.36, 0.26, 0.22],
    [0.56, 0.62, 0.26, 0.20],
  ];
  for (const [px, py, r, a] of puffs) {
    const cx = px * size;
    const cy = py * size;
    const rad = r * size;
    const g = ctx.createRadialGradient(cx, cy, 4, cx, cy, rad);
    g.addColorStop(0, `rgba(175, 255, 88, ${a})`);
    g.addColorStop(0.5, `rgba(115, 215, 68, ${a * 0.45})`);
    g.addColorStop(1, 'rgba(60, 120, 40, 0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, size, size);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  cachedMistTex = tex;
  return tex;
}
