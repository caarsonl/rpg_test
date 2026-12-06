import * as THREE from 'three';

function hash2(x, y, seed = 1337) {
  let n = Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(seed, 1442695041);
  n = (n ^ (n >>> 13)) * 1274126177;
  return ((n ^ (n >>> 16)) >>> 0) / 4294967295;
}

function tileableValueNoise(u, v, period, seed) {
  const gx = u * period;
  const gy = v * period;
  const x0 = gx | 0;
  const y0 = gy | 0;
  const fx = gx - x0;
  const fy = gy - y0;
  const sx = fx * fx * (3 - 2 * fx);
  const sy = fy * fy * (3 - 2 * fy);

  const ix0 = x0 % period;
  const iy0 = y0 % period;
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

let currentAnisotropy = 1;
export function setTextureAnisotropy(val) {
  currentAnisotropy = Math.max(1, val | 0);
}

function finalizeTexture(canvas, repeatX = 1, repeatY = 1, isColor = true) {
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.anisotropy = currentAnisotropy;
  tex.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.needsUpdate = true;
  return tex;
}

export function createGroundPbr() {
  const size = 256;
  const colCanvas = document.createElement('canvas');
  const bumpCanvas = document.createElement('canvas');
  const roughCanvas = document.createElement('canvas');
  colCanvas.width = bumpCanvas.width = roughCanvas.width = size;
  colCanvas.height = bumpCanvas.height = roughCanvas.height = size;

  const colCtx = colCanvas.getContext('2d');
  const bumpCtx = bumpCanvas.getContext('2d');
  const roughCtx = roughCanvas.getContext('2d');

  const colImg = colCtx.createImageData(size, size);
  const bumpImg = bumpCtx.createImageData(size, size);
  const roughImg = roughCtx.createImageData(size, size);

  const cData = colImg.data;
  const bData = bumpImg.data;
  const rData = roughImg.data;

  for (let y = 0; y < size; y++) {
    const v = y / size;
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const n1 = tileableValueNoise(u, v, 8, 101);
      const n2 = tileableValueNoise(u, v, 24, 211);
      const grain = hash2(x, y, 307);

      const height = n1 * 0.56 + n2 * 0.32 + grain * 0.12;
      const ridge = Math.abs(n1 * 2 - 1);
      const crack = ridge < 0.065 ? (1 - ridge / 0.065) * 0.85 : 0;

      const idx = (y * size + x) * 4;
      const pebble = grain > 0.96 ? 26 : 0;
      const base = 152 + (height - 0.5) * 66 - crack * 44;

      cData[idx] = Math.max(40, Math.min(245, base + pebble + (n1 - 0.5) * 14));
      cData[idx + 1] = Math.max(40, Math.min(245, base + 4 + pebble));
      cData[idx + 2] = Math.max(36, Math.min(235, base - 7 + pebble));
      cData[idx + 3] = 255;

      const bVal = Math.max(0, Math.min(255, (height * 210 + pebble * 1.4 - crack * 105) | 0));
      bData[idx] = bData[idx + 1] = bData[idx + 2] = bVal;
      bData[idx + 3] = 255;

      const rVal = Math.max(135, Math.min(252, (236 - (n2 - 0.4) * 52 - pebble * 1.5 + crack * 20) | 0));
      rData[idx] = rData[idx + 1] = rData[idx + 2] = rVal;
      rData[idx + 3] = 255;
    }
  }

  colCtx.putImageData(colImg, 0, 0);
  bumpCtx.putImageData(bumpImg, 0, 0);
  roughCtx.putImageData(roughImg, 0, 0);

  return {
    map: finalizeTexture(colCanvas, 26, 26, true),
    bumpMap: finalizeTexture(bumpCanvas, 26, 26, false),
    roughnessMap: finalizeTexture(roughCanvas, 26, 26, false),
  };
}

export function createPlazaPbr() {
  const size = 256;
  const colCanvas = document.createElement('canvas');
  const bumpCanvas = document.createElement('canvas');
  const roughCanvas = document.createElement('canvas');
  colCanvas.width = bumpCanvas.width = roughCanvas.width = size;
  colCanvas.height = bumpCanvas.height = roughCanvas.height = size;

  const colCtx = colCanvas.getContext('2d');
  const bumpCtx = bumpCanvas.getContext('2d');
  const roughCtx = roughCanvas.getContext('2d');

  colCtx.fillStyle = '#2b3432';
  colCtx.fillRect(0, 0, size, size);
  bumpCtx.fillStyle = '#202020';
  bumpCtx.fillRect(0, 0, size, size);
  roughCtx.fillStyle = '#f0f0f0';
  roughCtx.fillRect(0, 0, size, size);

  const rows = 8;
  const cols = 8;
  const tileW = size / cols;
  const tileH = size / rows;

  for (let r = 0; r < rows; r++) {
    const offset = (r % 2) * (tileW * 0.5);
    for (let c = -1; c <= cols; c++) {
      const x = c * tileW + offset;
      const y = r * tileH;
      const seed = hash2((c + cols) % cols, r, 555);
      const shade = 96 + Math.round(seed * 34);
      const warm = Math.round((hash2((c + cols) % cols, r, 777) - 0.5) * 14);
      const pad = 2;

      colCtx.fillStyle = `rgb(${shade - 14 + warm},${shade - 10},${shade - 12})`;
      colCtx.fillRect(x + pad, y + pad, tileW - pad * 2, tileH - pad * 2);

      colCtx.fillStyle = `rgb(${shade + warm},${shade + 6},${shade + 3})`;
      colCtx.fillRect(x + pad + 2, y + pad + 2, tileW - (pad + 2) * 2, tileH - (pad + 2) * 2);

      colCtx.fillStyle = 'rgba(220, 238, 230, 0.16)';
      colCtx.fillRect(x + pad + 1, y + pad + 1, tileW - (pad + 1) * 2, 1.5);
      colCtx.fillRect(x + pad + 1, y + pad + 1, 1.5, tileH - (pad + 1) * 2);

      bumpCtx.fillStyle = '#888888';
      bumpCtx.fillRect(x + pad, y + pad, tileW - pad * 2, tileH - pad * 2);
      const bv = 175 + Math.round(seed * 48);
      bumpCtx.fillStyle = `rgb(${bv},${bv},${bv})`;
      bumpCtx.fillRect(x + pad + 2, y + pad + 2, tileW - (pad + 2) * 2, tileH - (pad + 2) * 2);

      const rv = 135 + Math.round((1 - seed) * 55);
      roughCtx.fillStyle = `rgb(${rv},${rv},${rv})`;
      roughCtx.fillRect(x + pad + 1, y + pad + 1, tileW - (pad + 1) * 2, tileH - (pad + 1) * 2);

      if (seed > 0.72) {
        colCtx.strokeStyle = 'rgba(22, 30, 27, 0.45)';
        colCtx.lineWidth = 1;
        colCtx.beginPath();
        colCtx.moveTo(x + 6, y + 6);
        colCtx.lineTo(x + tileW * 0.55, y + tileH * 0.5);
        colCtx.lineTo(x + tileW - 6, y + tileH - 6);
        colCtx.stroke();
      }
    }
  }

  for (let i = 0; i < 1600; i++) {
    const x = (hash2(i, 11, 901) * size) | 0;
    const y = (hash2(i, 29, 901) * size) | 0;
    const bright = hash2(i, 47, 901) > 0.5;
    colCtx.fillStyle = bright ? 'rgba(225,240,235,0.09)' : 'rgba(18,24,22,0.12)';
    colCtx.fillRect(x, y, 2, 2);
  }

  for (let i = 0; i < 90; i++) {
    const r = i % rows;
    const x = (hash2(i, 3, 613) * size) | 0;
    const y = r * tileH + (hash2(i, 9, 613) - 0.5) * 3;
    colCtx.fillStyle = 'rgba(65, 145, 108, 0.3)';
    colCtx.fillRect(x, y, 4, 2);
  }

  return {
    map: finalizeTexture(colCanvas, 6, 6, true),
    bumpMap: finalizeTexture(bumpCanvas, 6, 6, false),
    roughnessMap: finalizeTexture(roughCanvas, 6, 6, false),
  };
}

export function createConcretePbr() {
  const size = 256;
  const colCanvas = document.createElement('canvas');
  const bumpCanvas = document.createElement('canvas');
  const roughCanvas = document.createElement('canvas');
  colCanvas.width = bumpCanvas.width = roughCanvas.width = size;
  colCanvas.height = bumpCanvas.height = roughCanvas.height = size;

  const colCtx = colCanvas.getContext('2d');
  const bumpCtx = bumpCanvas.getContext('2d');
  const roughCtx = roughCanvas.getContext('2d');

  const colImg = colCtx.createImageData(size, size);
  const bumpImg = bumpCtx.createImageData(size, size);
  const roughImg = roughCtx.createImageData(size, size);

  const cData = colImg.data;
  const bData = bumpImg.data;
  const rData = roughImg.data;

  for (let y = 0; y < size; y++) {
    const v = y / size;
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const n = tileableValueNoise(u, v, 10, 701);
      const fine = hash2(x, y, 733);
      const base = 138 + (n - 0.5) * 44 + (fine - 0.5) * 18;

      const idx = (y * size + x) * 4;
      cData[idx] = Math.max(55, Math.min(220, base + 2));
      cData[idx + 1] = Math.max(55, Math.min(220, base + 4));
      cData[idx + 2] = Math.max(52, Math.min(215, base));
      cData[idx + 3] = 255;

      const b = Math.max(30, Math.min(245, (128 + (n - 0.5) * 85 + (fine - 0.5) * 32) | 0));
      bData[idx] = bData[idx + 1] = bData[idx + 2] = b;
      bData[idx + 3] = 255;

      const r = Math.max(150, Math.min(250, (212 + (0.5 - n) * 48) | 0));
      rData[idx] = rData[idx + 1] = rData[idx + 2] = r;
      rData[idx + 3] = 255;
    }
  }
  colCtx.putImageData(colImg, 0, 0);
  bumpCtx.putImageData(bumpImg, 0, 0);
  roughCtx.putImageData(roughImg, 0, 0);

  const panels = 4;
  const step = size / panels;
  for (let i = 0; i < panels; i++) {
    const py = i * step;
    colCtx.fillStyle = 'rgba(26, 30, 28, 0.44)';
    colCtx.fillRect(0, py, size, 2);
    colCtx.fillStyle = 'rgba(220, 230, 224, 0.14)';
    colCtx.fillRect(0, py + 2, size, 1.5);

    bumpCtx.fillStyle = '#252525';
    bumpCtx.fillRect(0, py, size, 2);

    for (let k = 0; k < 4; k++) {
      const tx = (k + 0.5) * step;
      colCtx.fillStyle = 'rgba(30, 32, 30, 0.55)';
      colCtx.beginPath();
      colCtx.arc(tx, py + step * 0.5, 2.5, 0, Math.PI * 2);
      colCtx.fill();

      const drip = colCtx.createLinearGradient(tx, py + step * 0.5, tx, py + step * 0.95);
      drip.addColorStop(0, 'rgba(115, 65, 36, 0.34)');
      drip.addColorStop(1, 'rgba(115, 65, 36, 0)');
      colCtx.fillStyle = drip;
      colCtx.fillRect(tx - 2, py + step * 0.5, 4, step * 0.45);
    }
  }

  return {
    map: finalizeTexture(colCanvas, 2, 2, true),
    bumpMap: finalizeTexture(bumpCanvas, 2, 2, false),
    roughnessMap: finalizeTexture(roughCanvas, 2, 2, false),
  };
}

export function createCorrugatedMetalPbr(baseHex = '#526268') {
  const size = 128;
  const colCanvas = document.createElement('canvas');
  const bumpCanvas = document.createElement('canvas');
  const roughCanvas = document.createElement('canvas');
  colCanvas.width = bumpCanvas.width = roughCanvas.width = size;
  colCanvas.height = bumpCanvas.height = roughCanvas.height = size;

  const colCtx = colCanvas.getContext('2d');
  const bumpCtx = bumpCanvas.getContext('2d');
  const roughCtx = roughCanvas.getContext('2d');

  colCtx.fillStyle = baseHex;
  colCtx.fillRect(0, 0, size, size);

  const ribs = 12;
  const ribW = size / ribs;
  for (let i = 0; i < ribs; i++) {
    const x = i * ribW;
    const g = colCtx.createLinearGradient(x, 0, x + ribW, 0);
    g.addColorStop(0, 'rgba(0,0,0,0.28)');
    g.addColorStop(0.28, 'rgba(255,255,255,0.16)');
    g.addColorStop(0.55, 'rgba(0,0,0,0.05)');
    g.addColorStop(1, 'rgba(0,0,0,0.28)');
    colCtx.fillStyle = g;
    colCtx.fillRect(x, 0, ribW, size);

    const bg = bumpCtx.createLinearGradient(x, 0, x + ribW, 0);
    bg.addColorStop(0, '#303030');
    bg.addColorStop(0.35, '#e8e8e8');
    bg.addColorStop(0.7, '#d0d0d0');
    bg.addColorStop(1, '#303030');
    bumpCtx.fillStyle = bg;
    bumpCtx.fillRect(x, 0, ribW, size);
  }

  roughCtx.fillStyle = '#909090';
  roughCtx.fillRect(0, 0, size, size);

  for (let i = 0; i < 24; i++) {
    const rx = hash2(i, 5, 811) * size;
    const ry = hash2(i, 13, 811) * size;
    const rad = 4 + hash2(i, 19, 811) * 10;
    const rg = colCtx.createRadialGradient(rx, ry, 1, rx, ry, rad);
    rg.addColorStop(0, 'rgba(130, 62, 34, 0.42)');
    rg.addColorStop(1, 'rgba(130, 62, 34, 0)');
    colCtx.fillStyle = rg;
    colCtx.beginPath();
    colCtx.arc(rx, ry, rad, 0, Math.PI * 2);
    colCtx.fill();
  }

  return {
    map: finalizeTexture(colCanvas, 2, 2, true),
    bumpMap: finalizeTexture(bumpCanvas, 2, 2, false),
    roughnessMap: finalizeTexture(roughCanvas, 2, 2, false),
  };
}

export function createWoodPbr() {
  const size = 128;
  const colCanvas = document.createElement('canvas');
  const bumpCanvas = document.createElement('canvas');
  colCanvas.width = bumpCanvas.width = size;
  colCanvas.height = bumpCanvas.height = size;
  const colCtx = colCanvas.getContext('2d');
  const bumpCtx = bumpCanvas.getContext('2d');

  colCtx.fillStyle = '#6e4e35';
  colCtx.fillRect(0, 0, size, size);
  bumpCtx.fillStyle = '#909090';
  bumpCtx.fillRect(0, 0, size, size);

  const planks = 6;
  const ph = size / planks;
  for (let p = 0; p < planks; p++) {
    const y = p * ph;
    const tone = (hash2(p, 7, 444) - 0.5) * 24;
    colCtx.fillStyle = `rgb(${112 + tone},${80 + tone * 0.7},${54 + tone * 0.5})`;
    colCtx.fillRect(0, y + 1, size, ph - 2);

    for (let g = 0; g < 8; g++) {
      const gy = y + 2 + (g / 8) * (ph - 4);
      colCtx.strokeStyle = g % 2 === 0 ? 'rgba(42, 26, 15, 0.25)' : 'rgba(175, 132, 92, 0.14)';
      colCtx.lineWidth = 1;
      colCtx.beginPath();
      colCtx.moveTo(0, gy);
      colCtx.lineTo(size, gy + Math.sin(p * 2 + g) * 2);
      colCtx.stroke();
    }

    colCtx.fillStyle = 'rgba(22, 14, 8, 0.65)';
    colCtx.fillRect(0, y, size, 1.5);
    bumpCtx.fillStyle = '#202020';
    bumpCtx.fillRect(0, y, size, 1.5);
  }

  return {
    map: finalizeTexture(colCanvas, 2, 2, true),
    bumpMap: finalizeTexture(bumpCanvas, 2, 2, false),
  };
}

let cachedGlowTex = null;
export function createSoftGlowTexture() {
  if (cachedGlowTex) return cachedGlowTex;
  const size = 64;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  const g = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  g.addColorStop(0.0, 'rgba(255, 255, 255, 1.0)');
  g.addColorStop(0.24, 'rgba(255, 255, 255, 0.85)');
  g.addColorStop(0.55, 'rgba(255, 255, 255, 0.24)');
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
  const size = 64;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  const g = ctx.createRadialGradient(size / 2, size / 2, 1, size / 2, size / 2, size / 2);
  g.addColorStop(0.0, 'rgba(5, 10, 10, 0.62)');
  g.addColorStop(0.52, 'rgba(5, 10, 10, 0.26)');
  g.addColorStop(1.0, 'rgba(5, 10, 10, 0.0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  cachedShadowTex = tex;
  return tex;
}

/**
 * Generates a twilight wasteland IBL environment map via PMREMGenerator
 * so metallic armor, blades, crystals, and concrete get rich ambient reflections
 * instead of crushing to black in shadow.
 */
export function createEnvironmentMap(renderer) {
  const pmrem = new THREE.PMREMGenerator(renderer);
  pmrem.compileEquirectangularShader();

  const envScene = new THREE.Scene();

  const skyGeo = new THREE.SphereGeometry(40, 20, 12);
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
        vec3 zenith = vec3(0.11, 0.24, 0.32);
        vec3 horizon = vec3(0.48, 0.55, 0.51);
        vec3 ground = vec3(0.20, 0.22, 0.20);
        vec3 col = h >= 0.0
          ? mix(horizon, zenith, pow(clamp(h, 0.0, 1.0), 0.55))
          : mix(horizon * 0.65, ground, pow(clamp(-h, 0.0, 1.0), 0.5));

        vec3 sunDir = normalize(vec3(0.50, 0.28, -0.82));
        float sunAmt = max(dot(vPos, sunDir), 0.0);
        col += vec3(1.9, 1.15, 0.55) * pow(sunAmt, 6.0);
        col += vec3(2.8, 2.2, 1.4) * pow(sunAmt, 36.0);

        vec3 rimDir = normalize(vec3(-0.6, 0.38, 0.7));
        float rimAmt = max(dot(vPos, rimDir), 0.0);
        col += vec3(0.32, 0.78, 0.82) * pow(rimAmt, 3.0);

        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });
  envScene.add(new THREE.Mesh(skyGeo, skyMat));

  const cardMat1 = new THREE.MeshBasicMaterial({ color: new THREE.Color(2.4, 1.7, 1.0) });
  const card1 = new THREE.Mesh(new THREE.PlaneGeometry(16, 10), cardMat1);
  card1.position.set(20, 18, -32);
  card1.lookAt(0, 0, 0);
  envScene.add(card1);

  const cardMat2 = new THREE.MeshBasicMaterial({ color: new THREE.Color(0.55, 1.35, 1.45) });
  const card2 = new THREE.Mesh(new THREE.PlaneGeometry(22, 12), cardMat2);
  card2.position.set(-24, 16, 24);
  card2.lookAt(0, 0, 0);
  envScene.add(card2);

  const rt = pmrem.fromScene(envScene, 0.04);
  skyGeo.dispose();
  skyMat.dispose();
  card1.geometry.dispose();
  cardMat1.dispose();
  card2.geometry.dispose();
  cardMat2.dispose();
  pmrem.dispose();

  return rt.texture;
}

let cachedNuclearSignTex = null;
export function createNuclearSignTexture() {
  if (cachedNuclearSignTex) return cachedNuclearSignTex;
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');

  // Weathered caution yellow background with black diagonal hazard border
  ctx.fillStyle = '#d4b528';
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
  const cy = size / 2 - 4;
  ctx.fillStyle = '#141710';
  for (let b = 0; b < 3; b++) {
    const startA = -Math.PI / 2 + b * ((Math.PI * 2) / 3) - 0.52;
    const endA = startA + 1.04;
    ctx.beginPath();
    ctx.arc(cx, cy, 64, startA, endA);
    ctx.arc(cx, cy, 22, endA, startA, true);
    ctx.closePath();
    ctx.fill();
  }
  ctx.beginPath();
  ctx.arc(cx, cy, 13, 0, Math.PI * 2);
  ctx.fill();

  // Grime / rust scratches for authentic wasteland look
  for (let i = 0; i < 180; i++) {
    const gx = ((Math.sin(i * 91.7) * 43758.5) % 1 + 1) % 1 * size;
    const gy = ((Math.sin(i * 27.3) * 19341.2) % 1 + 1) % 1 * size;
    ctx.fillStyle = i % 3 === 0 ? 'rgba(95, 58, 28, 0.35)' : 'rgba(20, 24, 16, 0.24)';
    ctx.fillRect(gx, gy, 4 + (i % 5), 2 + (i % 4));
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  cachedNuclearSignTex = tex;
  return tex;
}

let cachedMistTex = null;
export function createToxicMistTexture() {
  if (cachedMistTex) return cachedMistTex;
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  const g = ctx.createRadialGradient(size / 2, size / 2, 4, size / 2, size / 2, size / 2);
  g.addColorStop(0, 'rgba(175, 255, 85, 0.52)');
  g.addColorStop(0.45, 'rgba(115, 215, 65, 0.22)');
  g.addColorStop(1, 'rgba(60, 120, 40, 0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  cachedMistTex = tex;
  return tex;
}

