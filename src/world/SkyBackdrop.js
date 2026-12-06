import * as THREE from 'three';
import { createSoftGlowTexture } from '../graphics/PbrTextures.js';
import { StaticBatcher } from '../graphics/GeometryMerge.js';

const AURORA_VERT = `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const AURORA_FRAG = `
  uniform float uTime;
  uniform vec3 uColorA;
  uniform vec3 uColorB;
  varying vec2 vUv;

  void main() {
    float wave = sin(vUv.x * 12.566 + uTime * 0.45 + sin(vUv.x * 6.283 - uTime * 0.25) * 1.4);
    float band = exp(-abs(vUv.y - 0.5 + wave * 0.14) * 6.5);
    float streak = 0.65 + 0.35 * sin(vUv.x * 38.0 + uTime * 0.9);
    float edgeFade = smoothstep(0.0, 0.18, vUv.x) * smoothstep(1.0, 0.82, vUv.x)
                   * smoothstep(0.0, 0.22, vUv.y) * smoothstep(1.0, 0.78, vUv.y);
    vec3 col = mix(uColorA, uColorB, 0.5 + 0.5 * sin(vUv.x * 6.283 + uTime * 0.3));
    float alpha = band * streak * edgeFade * 0.42;
    if (alpha < 0.01) discard;
    gl_FragColor = vec4(col * 1.45, alpha);
  }
`;

function createRichSkyTexture() {
  const w = 1024;
  const h = 512;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');

  // Deep atmospheric twilight sunset gradient
  const grad = ctx.createLinearGradient(0, 0, 0, h);
  grad.addColorStop(0.0, '#050d17');
  grad.addColorStop(0.18, '#0c1f2e');
  grad.addColorStop(0.36, '#1a3a45');
  grad.addColorStop(0.47, '#3f5a5c');
  grad.addColorStop(0.52, '#7b6c58');
  grad.addColorStop(0.56, '#c8804a');
  grad.addColorStop(0.60, '#e09d5e');
  grad.addColorStop(0.65, '#4c433a');
  grad.addColorStop(1.0, '#141918');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);

  // Warm sunset atmospheric glow centered toward sun azimuth (NE/N-NE around x ~ 0.62*w)
  const sunGlow = ctx.createRadialGradient(w * 0.62, h * 0.52, 8, w * 0.62, h * 0.52, w * 0.36);
  sunGlow.addColorStop(0.0, 'rgba(255, 210, 138, 0.72)');
  sunGlow.addColorStop(0.28, 'rgba(240, 140, 74, 0.38)');
  sunGlow.addColorStop(0.65, 'rgba(180, 95, 58, 0.12)');
  sunGlow.addColorStop(1.0, 'rgba(180, 95, 58, 0.0)');
  ctx.fillStyle = sunGlow;
  ctx.fillRect(0, 0, w, h);

  // Subtle emerald-cyan upper sky aurora haze
  for (let i = 0; i < 4; i++) {
    const ry = 68 + i * 26;
    const rg = ctx.createLinearGradient(0, ry - 20, 0, ry + 24);
    rg.addColorStop(0, 'rgba(72, 255, 198, 0)');
    rg.addColorStop(0.5, i % 2 === 0 ? 'rgba(72, 255, 198, 0.11)' : 'rgba(90, 195, 255, 0.09)');
    rg.addColorStop(1, 'rgba(72, 255, 198, 0)');
    ctx.fillStyle = rg;
    ctx.beginPath();
    ctx.moveTo(0, ry);
    for (let x = 0; x <= w; x += 32) {
      ctx.lineTo(x, ry + Math.sin((x / w) * Math.PI * 4 + i * 1.4) * 16);
    }
    ctx.lineTo(w, ry + 34);
    ctx.lineTo(0, ry + 34);
    ctx.closePath();
    ctx.fill();
  }

  // Crisp multi-magnitude starfield in the upper twilight dome
  for (let i = 0; i < 420; i++) {
    const sx = (i * 193 + 37) % w;
    const sy = (i * 89 + 11) % Math.floor(h * 0.44);
    const altFade = 1 - sy / (h * 0.46);
    const alpha = (0.28 + ((i * 41) % 72) / 100) * altFade;
    const size = i % 13 === 0 ? 2.2 : i % 5 === 0 ? 1.5 : 1.0;
    const tint = i % 4 === 0 ? '255, 236, 196' : '212, 246, 255';
    ctx.fillStyle = `rgba(${tint}, ${alpha.toFixed(2)})`;
    ctx.fillRect(sx, sy, size, size);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createMoonTexture() {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  const cx = size / 2;
  const cy = size / 2;
  const r = size * 0.42;

  const halo = ctx.createRadialGradient(cx, cy, r * 0.8, cx, cy, size * 0.5);
  halo.addColorStop(0, 'rgba(185, 238, 250, 0.42)');
  halo.addColorStop(1, 'rgba(185, 238, 250, 0)');
  ctx.fillStyle = halo;
  ctx.fillRect(0, 0, size, size);

  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.clip();

  const bodyGrad = ctx.createRadialGradient(cx - r * 0.25, cy - r * 0.25, r * 0.1, cx, cy, r);
  bodyGrad.addColorStop(0, '#f2fcff');
  bodyGrad.addColorStop(0.65, '#b6dce6');
  bodyGrad.addColorStop(1, '#587885');
  ctx.fillStyle = bodyGrad;
  ctx.fillRect(0, 0, size, size);

  const craters = [[0.36, 0.4, 9], [0.6, 0.32, 6], [0.55, 0.62, 11], [0.35, 0.66, 5.5]];
  for (const [fx, fy, cr] of craters) {
    ctx.fillStyle = 'rgba(55, 82, 95, 0.28)';
    ctx.beginPath();
    ctx.arc(size * fx, size * fy, cr, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.strokeStyle = 'rgba(120, 255, 230, 0.45)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(cx - r * 0.55, cy - r * 0.2);
  ctx.lineTo(cx - r * 0.05, cy + r * 0.05);
  ctx.lineTo(cx + r * 0.45, cy - r * 0.12);
  ctx.stroke();

  ctx.restore();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export class SkyBackdrop {
  constructor(scene) {
    this.scene = scene;
    this.clouds = [];
    this.motes = null;
    this.moteSeeds = [];
    this.skylineBeacons = [];
    this.auroraMats = [];
    this.elapsed = 0;

    this.sunDir = new THREE.Vector3(75, 38, -135).normalize();

    this._buildSkyDome();
    this._buildAuroraRibbons();
    this._buildSunAndMoon();
    this._buildHorizonMountainsAndSkyline();
    this._buildClouds();
    this._buildAmbientDust();
  }

  _buildSkyDome() {
    const skyGeo = new THREE.SphereGeometry(245, 28, 16);
    this.skyMat = new THREE.MeshBasicMaterial({
      map: createRichSkyTexture(),
      color: new THREE.Color(0xffffff),
      side: THREE.BackSide,
      fog: false,
      depthWrite: false,
    });
    this.skyDome = new THREE.Mesh(skyGeo, this.skyMat);
    this.scene.add(this.skyDome);
  }

  _buildAuroraRibbons() {
    this.auroraMeshes = [];
    const configs = [
      { radius: 180, height: 34, y: 74, rotY: 0.4, colA: 0x32ffc4, colB: 0x4ca6ff },
      { radius: 192, height: 28, y: 92, rotY: 2.1, colA: 0x58ff9c, colB: 0x62e8ff },
    ];
    for (const cfg of configs) {
      const mat = new THREE.ShaderMaterial({
        uniforms: {
          uTime: { value: 0 },
          uColorA: { value: new THREE.Color(cfg.colA) },
          uColorB: { value: new THREE.Color(cfg.colB) },
        },
        vertexShader: AURORA_VERT,
        fragmentShader: AURORA_FRAG,
        transparent: true,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        fog: false,
      });
      const ribbon = new THREE.Mesh(
        new THREE.CylinderGeometry(cfg.radius, cfg.radius * 0.94, cfg.height, 36, 1, true, 0, Math.PI * 1.15),
        mat,
      );
      ribbon.position.y = cfg.y;
      ribbon.rotation.y = cfg.rotY;
      this.scene.add(ribbon);
      this.auroraMats.push(mat);
      this.auroraMeshes.push(ribbon);
    }
  }

  applyGraphicsSettings(s) {
    const showAurora = s.atmosphereShaders !== false;
    for (const m of this.auroraMeshes || []) {
      m.visible = showAurora;
    }
    if (this.motes) {
      this.motes.visible = s.particles !== 'off' && s.particles !== 'low';
    }
  }

  setAtmosphereTint(tintColor, lerpFactor = 1) {
    this.skyMat.color.lerp(tintColor, lerpFactor);
  }

  _buildSunAndMoon() {
    const glowTex = createSoftGlowTexture();

    const sunPos = this.sunDir.clone().multiplyScalar(175);
    this.sunGroup = new THREE.Group();
    this.sunGroup.position.copy(sunPos);

    const sunDisc = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: glowTex,
        color: new THREE.Color(2.2, 1.75, 1.1),
        transparent: true,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        fog: false,
      }),
    );
    sunDisc.scale.set(34, 34, 1);
    this.sunGroup.add(sunDisc);

    const sunHalo = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: glowTex,
        color: new THREE.Color(1.0, 0.56, 0.25),
        transparent: true,
        opacity: 0.44,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        fog: false,
      }),
    );
    sunHalo.scale.set(100, 72, 1);
    this.sunGroup.add(sunHalo);

    this.scene.add(this.sunGroup);

    const moonSprite = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: createMoonTexture(),
        transparent: true,
        opacity: 0.92,
        depthWrite: false,
        fog: false,
      }),
    );
    moonSprite.position.set(-125, 82, 105);
    moonSprite.scale.set(26, 26, 1);
    this.scene.add(moonSprite);
  }

  _buildHorizonMountainsAndSkyline() {
    const nearPeakMat = new THREE.MeshBasicMaterial({ color: 0x263539, fog: true });
    const farPeakMat = new THREE.MeshBasicMaterial({ color: 0x1b2930, fog: true });
    const ruinSkylineMat = new THREE.MeshBasicMaterial({ color: 0x1e282c, fog: true });
    const windowGlowMat = new THREE.MeshBasicMaterial({ color: 0xffd578, fog: false });
    const beaconMat = new THREE.MeshBasicMaterial({ color: 0xff624a, fog: false });

    const horizonTmp = new THREE.Group();
    const ridgeCount = 40;
    for (let i = 0; i < ridgeCount; i++) {
      const angle = (i / ridgeCount) * Math.PI * 2;
      const isFar = i % 2 === 1;
      const dist = isFar ? 148 + (i % 3) * 14 : 122 + (i % 3) * 10;
      const height = (isFar ? 30 : 20) + ((i * 19) % 28);
      const radius = (isFar ? 24 : 17) + ((i * 11) % 13);

      const peak = new THREE.Mesh(
        new THREE.ConeGeometry(radius, height, 6),
        isFar ? farPeakMat : nearPeakMat,
      );
      peak.scale.set(1.25, 1.0, 0.85);
      peak.position.set(Math.cos(angle) * dist, height * 0.42 - 5, Math.sin(angle) * dist);
      peak.rotation.y = i * 0.7;
      horizonTmp.add(peak);
    }

    for (let i = 0; i < 16; i++) {
      const angle = Math.PI * 0.74 + (i / 16) * Math.PI * 0.68;
      const dist = 114 + (i % 3) * 10;
      const w = 5.2 + (i % 4) * 2.4;
      const h = 18 + ((i * 13) % 28);
      const tower = new THREE.Mesh(new THREE.BoxGeometry(w, h, w), ruinSkylineMat);
      tower.position.set(Math.cos(angle) * dist, h * 0.5 - 4, Math.sin(angle) * dist);
      tower.rotation.y = angle;
      horizonTmp.add(tower);

      if (i % 2 === 0) {
        const winStrip = new THREE.Mesh(new THREE.BoxGeometry(w * 0.6, 0.65, w + 0.15), windowGlowMat);
        winStrip.position.set(tower.position.x, h * 0.58 - 2, tower.position.z);
        winStrip.rotation.y = angle;
        horizonTmp.add(winStrip);
      }

      if (i % 3 === 0) {
        const beacon = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.9, 0.9), beaconMat);
        beacon.position.set(tower.position.x, h - 3.2, tower.position.z);
        this.scene.add(beacon);
        this.skylineBeacons.push({ mesh: beacon, phase: i * 1.4 });
      }
    }

    const batch = new StaticBatcher();
    batch.addGroup(horizonTmp);
    batch.buildInto(this.scene);
  }

  _buildClouds() {
    const topCloudMat = new THREE.MeshBasicMaterial({
      color: 0x5c7178,
      transparent: true,
      opacity: 0.34,
      fog: false,
      depthWrite: false,
    });
    const warmCloudMat = new THREE.MeshBasicMaterial({
      color: 0xe29f6d,
      transparent: true,
      opacity: 0.24,
      fog: false,
      depthWrite: false,
    });

    for (let i = 0; i < 14; i++) {
      const tmpCluster = new THREE.Group();
      const puffs = 3 + (i % 2);
      for (let p = 0; p < puffs; p++) {
        const r = 4.8 + (p % 2) * 2.4;
        const puffTop = new THREE.Mesh(new THREE.DodecahedronGeometry(r, 0), topCloudMat);
        puffTop.scale.set(2.4, 0.42, 1.35);
        puffTop.position.set((p - 1) * 5.6, (p % 2) * 0.9 + 0.35, ((p % 3) - 1) * 1.8);
        tmpCluster.add(puffTop);

        const puffRim = new THREE.Mesh(new THREE.DodecahedronGeometry(r * 0.92, 0), warmCloudMat);
        puffRim.scale.set(2.3, 0.24, 1.25);
        puffRim.position.set((p - 1) * 5.6, (p % 2) * 0.9 - 0.35, ((p % 3) - 1) * 1.8);
        tmpCluster.add(puffRim);
      }
      const cluster = new THREE.Group();
      const cb = new StaticBatcher();
      cb.addGroup(tmpCluster);
      cb.buildInto(cluster);

      const angle = (i / 14) * Math.PI * 2;
      const radius = 84 + (i % 4) * 20;
      const y = 36 + (i % 3) * 9;
      cluster.position.set(Math.cos(angle) * radius, y, Math.sin(angle) * radius);
      cluster.rotation.y = -angle;
      this.scene.add(cluster);
      this.clouds.push({ mesh: cluster, angle, radius, speed: 0.006 + (i % 4) * 0.0025 });
    }
  }

  _buildAmbientDust() {
    const count = 170;
    const positions = new Float32Array(count * 3);
    const colors = new Float32Array(count * 3);
    const warm = new THREE.Color(0xffe2a8);
    const cyan = new THREE.Color(0x88fff0);
    const tmp = new THREE.Color();

    for (let i = 0; i < count; i++) {
      const x = (Math.random() - 0.5) * 124;
      const z = (Math.random() - 0.5) * 124;
      const y = 1.0 + Math.random() * 14;
      positions[i * 3] = x;
      positions[i * 3 + 1] = y;
      positions[i * 3 + 2] = z;

      tmp.copy(i % 3 === 0 ? cyan : warm);
      colors[i * 3] = tmp.r;
      colors[i * 3 + 1] = tmp.g;
      colors[i * 3 + 2] = tmp.b;

      this.moteSeeds.push({
        speedY: 0.14 + Math.random() * 0.32,
        driftX: (Math.random() - 0.5) * 0.45,
        phase: Math.random() * Math.PI * 2,
      });
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));

    this.motes = new THREE.Points(
      geo,
      new THREE.PointsMaterial({
        map: createSoftGlowTexture(),
        size: 0.42,
        transparent: true,
        opacity: 0.65,
        vertexColors: true,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      }),
    );
    this.scene.add(this.motes);
  }

  update(dt, playerPos) {
    this.elapsed += dt;

    for (const mat of this.auroraMats) {
      mat.uniforms.uTime.value = this.elapsed;
    }

    if (playerPos) {
      this.skyDome.position.set(playerPos.x, 0, playerPos.z);
    }

    for (const c of this.clouds) {
      c.angle += c.speed * dt;
      c.mesh.position.x = Math.cos(c.angle) * c.radius;
      c.mesh.position.z = Math.sin(c.angle) * c.radius;
      c.mesh.rotation.y = -c.angle;
    }

    for (const b of this.skylineBeacons) {
      b.mesh.visible = Math.sin(this.elapsed * 2.8 + b.phase) > -0.15;
    }

    const posAttr = this.motes.geometry.attributes.position;
    for (let i = 0; i < this.moteSeeds.length; i++) {
      const s = this.moteSeeds[i];
      let y = posAttr.getY(i) + s.speedY * dt;
      let x = posAttr.getX(i) + (s.driftX + Math.sin(this.elapsed * 0.7 + s.phase) * 0.25) * dt;
      if (y > 16) y = 1.0;
      if (x > 62) x = -62;
      if (x < -62) x = 62;
      posAttr.setXYZ(i, x, y, posAttr.getZ(i));
    }
    posAttr.needsUpdate = true;
  }
}
