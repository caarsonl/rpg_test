import * as THREE from 'three';
import { createSoftGlowTexture } from '../graphics/PbrTextures.js';
import { StaticBatcher } from '../graphics/GeometryMerge.js?v=5.1';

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
  uniform float uOpacity;
  varying vec2 vUv;

  void main() {
    float wave = sin(vUv.x * 16.0 + uTime * 0.45) * 0.5 + 0.5;
    float wave2 = sin(vUv.x * 29.0 - uTime * 0.72 + 1.4) * 0.5 + 0.5;
    float curtain = pow(wave * 0.6 + wave2 * 0.4, 1.5);

    float vMask = smoothstep(0.0, 0.25, vUv.y) * (1.0 - smoothstep(0.28, 1.0, vUv.y));
    float edgeFade = smoothstep(0.0, 0.14, vUv.x) * (1.0 - smoothstep(0.86, 1.0, vUv.x));

    vec3 col = mix(uColorA, uColorB, vUv.y * 0.75 + wave2 * 0.25);
    float alpha = curtain * vMask * edgeFade * uOpacity;
    if (alpha < 0.01) discard;
    gl_FragColor = vec4(col * 1.45, alpha);
  }
`;

function createFalloutSkyTexture() {
  const w = 512;
  const h = 256;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');

  // Radioactive fallout wasteland sky: murky olive-slate zenith, sickly yellow-green band, dusty amber horizon
  const grad = ctx.createLinearGradient(0, 0, 0, h);
  grad.addColorStop(0.0, '#0a1210');
  grad.addColorStop(0.24, '#14241c');
  grad.addColorStop(0.42, '#283d28');
  grad.addColorStop(0.51, '#6a7838');
  grad.addColorStop(0.56, '#b89444');
  grad.addColorStop(0.62, '#5a5230');
  grad.addColorStop(1.0, '#181e16');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);

  // Smoggy sun & reactor fallout horizon glow (NE Meltdown direction)
  const sunGlow = ctx.createRadialGradient(w * 0.62, h * 0.52, 4, w * 0.62, h * 0.52, w * 0.28);
  sunGlow.addColorStop(0.0, 'rgba(255, 240, 165, 0.82)');
  sunGlow.addColorStop(0.28, 'rgba(215, 195, 78, 0.42)');
  sunGlow.addColorStop(0.65, 'rgba(135, 175, 62, 0.18)');
  sunGlow.addColorStop(1.0, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = sunGlow;
  ctx.fillRect(0, 0, w, h);

  // Eerie Cherenkov green plume over the northern Meltdown Reactor
  const radGlow = ctx.createRadialGradient(w * 0.42, h * 0.48, 4, w * 0.42, h * 0.48, w * 0.22);
  radGlow.addColorStop(0.0, 'rgba(135, 255, 88, 0.36)');
  radGlow.addColorStop(0.5, 'rgba(72, 185, 72, 0.14)');
  radGlow.addColorStop(1.0, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = radGlow;
  ctx.fillRect(0, 0, w, h);

  // Sparse smog-piercing stars in upper zenith
  for (let i = 0; i < 160; i++) {
    const sx = ((Math.sin(i * 12.9898) * 43758.5453) % 1 + 1) % 1 * w;
    const sy = ((Math.sin(i * 78.233) * 19341.213) % 1 + 1) % 1 * (h * 0.36);
    const r = (i % 7 === 0) ? 1.5 : 0.9;
    ctx.fillStyle = i % 5 === 0 ? 'rgba(195, 255, 175, 0.72)' : 'rgba(245, 240, 210, 0.58)';
    ctx.beginPath();
    ctx.arc(sx, sy, r, 0, Math.PI * 2);
    ctx.fill();
  }

  // Smog streaks near horizon
  for (let i = 0; i < 16; i++) {
    const cx = (i / 16) * w;
    const cy = h * (0.43 + (i % 4) * 0.032);
    const rw = 52 + (i % 3) * 32;
    const rh = 6 + (i % 3) * 4;
    const cg = ctx.createRadialGradient(cx, cy, 2, cx, cy, rw);
    cg.addColorStop(0, i % 2 === 0 ? 'rgba(185, 195, 92, 0.16)' : 'rgba(110, 145, 78, 0.16)');
    cg.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = cg;
    ctx.fillRect(cx - rw, cy - rh, rw * 2, rh * 2);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export class SkyBackdrop {
  constructor(scene) {
    this.scene = scene;
    this.clouds = [];
    this.moteSeeds = [];
    this.auroraMats = [];
    this.auroraMeshes = [];
    this.skylineBeacons = [];
    this.elapsed = 0;
    this.stormIntensity = 0;
    this.targetStormIntensity = 0;
    this.weatherMode = 'clear'; // 'clear' | 'acid_rain' | 'fallout_storm'
    this.dayTime = 0.22; // 0..1 full cycle (~4.5 min per day-night cycle; starts at Toxic Dawn/Noon)
    this.sunDir = new THREE.Vector3(0.48, 0.25, -0.84).normalize();

    this._buildSkyDome();
    this._buildAuroraRibbons();
    this._buildSunAndFalloutGlow();
    this._buildHorizonMountainsAndSkyline();
    this._buildClouds();
    this._buildFalloutAshAndEmbers();
    this._buildAcidRain();
  }

  getTimePhase() {
    const t = this.dayTime % 1;
    if (t < 0.22) return { id: 'dawn', name: 'Toxic Dawn', isNight: false, sunMult: 0.92, hemiMult: 0.95, tintHex: 0xf4e4b8 };
    if (t < 0.56) return { id: 'noon', name: 'Fallout Noon', isNight: false, sunMult: 1.08, hemiMult: 1.05, tintHex: 0xf2f5d8 };
    if (t < 0.76) return { id: 'dusk', name: 'Amber Dusk', isNight: false, sunMult: 0.85, hemiMult: 0.9, tintHex: 0xf2c68a };
    return { id: 'night', name: 'Cherenkov Night (+25% Loot)', isNight: true, sunMult: 0.42, hemiMult: 0.68, tintHex: 0x8ad498 };
  }

  setWeather(mode) {
    this.weatherMode = mode || 'clear';
    this.targetStormIntensity = mode === 'fallout_storm' ? 1.0 : mode === 'acid_rain' ? 0.55 : 0.0;
  }

  _buildAcidRain() {
    const count = 260;
    const positions = new Float32Array(count * 6); // 2 vertices per rain streak
    this.rainSeeds = [];
    for (let i = 0; i < count; i++) {
      const rx = (Math.random() - 0.5) * 68;
      const ry = Math.random() * 22 + 1;
      const rz = (Math.random() - 0.5) * 68;
      this.rainSeeds.push({ rx, ry, rz, speed: 24 + Math.random() * 14 });
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    const mat = new THREE.LineBasicMaterial({
      color: 0xaaff44,
      transparent: true,
      opacity: 0.42,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.acidRain = new THREE.LineSegments(geo, mat);
    this.acidRain.visible = false;
    this.acidRain.frustumCulled = false;
    this.scene.add(this.acidRain);
  }

  _buildSkyDome() {
    this.skyMat = new THREE.MeshBasicMaterial({
      map: createFalloutSkyTexture(),
      color: new THREE.Color(0xffffff),
      side: THREE.BackSide,
      fog: false,
      depthWrite: false,
    });
    this.skyDome = new THREE.Mesh(new THREE.SphereGeometry(460, 28, 18), this.skyMat);
    this.scene.add(this.skyDome);
  }

  _buildAuroraRibbons() {
    const configs = [
      { radius: 340, height: 68, y: 88, rotY: 0.25, colorA: 0x7eff44, colorB: 0xd9ff48, opacity: 0.34 },
      { radius: 310, height: 54, y: 74, rotY: 2.35, colorA: 0x4ef59e, colorB: 0xb8ff4d, opacity: 0.26 },
    ];
    for (const cfg of configs) {
      const mat = new THREE.ShaderMaterial({
        uniforms: {
          uTime: { value: 0 },
          uColorA: { value: new THREE.Color(cfg.colorA) },
          uColorB: { value: new THREE.Color(cfg.colorB) },
          uOpacity: { value: cfg.opacity },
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
        new THREE.CylinderGeometry(cfg.radius, cfg.radius * 0.94, cfg.height, 36, 1, true, 0, Math.PI * 1.2),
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
      this.motes.visible = s.particles !== 'off';
    }
  }

  setAtmosphereTint(tintColor, lerpFactor = 1) {
    this.skyMat.color.lerp(tintColor, lerpFactor);
  }

  setStormIntensity(level) {
    this.targetStormIntensity = THREE.MathUtils.clamp(level, 0, 1);
  }

  _buildSunAndFalloutGlow() {
    const glowTex = createSoftGlowTexture();
    const sunPos = this.sunDir.clone().multiplyScalar(360);
    this.sunGroup = new THREE.Group();
    this.sunGroup.position.copy(sunPos);

    const sunDisc = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: glowTex,
        color: new THREE.Color(2.1, 1.85, 0.95),
        transparent: true,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        fog: false,
      }),
    );
    sunDisc.scale.set(62, 62, 1);
    this.sunGroup.add(sunDisc);

    const sunHalo = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: glowTex,
        color: new THREE.Color(0.95, 0.85, 0.25),
        transparent: true,
        opacity: 0.42,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        fog: false,
      }),
    );
    sunHalo.scale.set(170, 118, 1);
    this.sunGroup.add(sunHalo);
    this.scene.add(this.sunGroup);
  }

  _buildHorizonMountainsAndSkyline() {
    const nearPeakMat = new THREE.MeshBasicMaterial({ color: 0x262e23, fog: true });
    const farPeakMat = new THREE.MeshBasicMaterial({ color: 0x1b231b, fog: true });
    const ruinSkylineMat = new THREE.MeshBasicMaterial({ color: 0x212820, fog: true });
    const radGlowMat = new THREE.MeshBasicMaterial({ color: 0xa6ff4d, fog: false });
    const beaconMat = new THREE.MeshBasicMaterial({ color: 0xff5a36, fog: false });

    const horizonTmp = new THREE.Group();
    const ridgeCount = 44;
    for (let i = 0; i < ridgeCount; i++) {
      const angle = (i / ridgeCount) * Math.PI * 2;
      const isFar = i % 2 === 1;
      const dist = isFar ? 345 + (i % 3) * 18 : 298 + (i % 3) * 14;
      const height = (isFar ? 58 : 38) + ((i * 23) % 44);
      const radius = (isFar ? 44 : 32) + ((i * 13) % 20);

      const peak = new THREE.Mesh(
        new THREE.ConeGeometry(radius, height, 6),
        isFar ? farPeakMat : nearPeakMat,
      );
      peak.scale.set(1.3, 1.0, 0.85);
      peak.position.set(Math.cos(angle) * dist, height * 0.42 - 8, Math.sin(angle) * dist);
      peak.rotation.y = i * 0.7;
      horizonTmp.add(peak);
    }

    // Distant ruined city skyline & giant nuclear cooling tower silhouettes
    for (let i = 0; i < 18; i++) {
      const angle = Math.PI * 0.72 + (i / 18) * Math.PI * 0.72;
      const dist = 285 + (i % 3) * 16;
      const w = 9 + (i % 4) * 4;
      const h = 28 + ((i * 17) % 44);
      const tower = new THREE.Mesh(new THREE.BoxGeometry(w, h, w), ruinSkylineMat);
      tower.position.set(Math.cos(angle) * dist, h * 0.5 - 6, Math.sin(angle) * dist);
      tower.rotation.y = angle;
      horizonTmp.add(tower);

      if (i % 3 === 0) {
        const beacon = new THREE.Mesh(new THREE.BoxGeometry(1.5, 1.5, 1.5), beaconMat);
        beacon.position.set(tower.position.x, h - 5, tower.position.z);
        this.scene.add(beacon);
        this.skylineBeacons.push({ mesh: beacon, phase: i * 1.4 });
      }
    }

    // Distant silhouette cooling towers on the NE horizon
    for (let i = 0; i < 3; i++) {
      const a = -0.78 + i * 0.14;
      const d = 310 + i * 10;
      const ct = new THREE.Mesh(new THREE.CylinderGeometry(10, 16, 46, 12, 1, true), ruinSkylineMat);
      ct.position.set(Math.cos(a) * d, 18, Math.sin(a) * d);
      horizonTmp.add(ct);
      const glowRing = new THREE.Mesh(new THREE.RingGeometry(4, 10, 12), radGlowMat);
      glowRing.rotation.x = -Math.PI / 2;
      glowRing.position.set(ct.position.x, 41, ct.position.z);
      horizonTmp.add(glowRing);
    }

    const batch = new StaticBatcher();
    batch.addGroup(horizonTmp);
    batch.buildInto(this.scene);
  }

  _buildClouds() {
    const smogCloudMat = new THREE.MeshBasicMaterial({
      color: 0x5c6848,
      transparent: true,
      opacity: 0.34,
      fog: false,
      depthWrite: false,
    });
    const radUnderMat = new THREE.MeshBasicMaterial({
      color: 0xc2d458,
      transparent: true,
      opacity: 0.22,
      fog: false,
      depthWrite: false,
    });

    for (let i = 0; i < 16; i++) {
      const tmpCluster = new THREE.Group();
      const puffs = 3 + (i % 2);
      for (let p = 0; p < puffs; p++) {
        const r = 9.5 + (p % 2) * 4.5;
        const puffTop = new THREE.Mesh(new THREE.DodecahedronGeometry(r, 0), smogCloudMat);
        puffTop.scale.set(2.6, 0.42, 1.4);
        puffTop.position.set((p - 1) * 11, (p % 2) * 1.6 + 0.7, ((p % 3) - 1) * 3.2);
        tmpCluster.add(puffTop);

        const puffRim = new THREE.Mesh(new THREE.DodecahedronGeometry(r * 0.92, 0), radUnderMat);
        puffRim.scale.set(2.4, 0.22, 1.25);
        puffRim.position.set((p - 1) * 11, (p % 2) * 1.6 - 0.7, ((p % 3) - 1) * 3.2);
        tmpCluster.add(puffRim);
      }
      const cluster = new THREE.Group();
      const cb = new StaticBatcher();
      cb.addGroup(tmpCluster);
      cb.buildInto(cluster);

      const angle = (i / 16) * Math.PI * 2;
      const radius = 175 + (i % 4) * 38;
      const y = 62 + (i % 3) * 14;
      cluster.position.set(Math.cos(angle) * radius, y, Math.sin(angle) * radius);
      cluster.rotation.y = -angle;
      this.scene.add(cluster);
      this.clouds.push({ mesh: cluster, angle, radius, speed: 0.005 + (i % 4) * 0.0022 });
    }
  }

  _buildFalloutAshAndEmbers() {
    // Follows player seamlessly across the 540x540 world: falling radioactive ash + glowing lime/amber embers
    const count = 240;
    const positions = new Float32Array(count * 3);
    const colors = new Float32Array(count * 3);
    const ashCol = new THREE.Color(0xd2d8a4);
    const limeCol = new THREE.Color(0x9dff4a);
    const amberCol = new THREE.Color(0xffbd59);
    const tmp = new THREE.Color();

    this.moteBoxHalf = 46;
    for (let i = 0; i < count; i++) {
      const rx = (Math.random() - 0.5) * this.moteBoxHalf * 2;
      const ry = 0.8 + Math.random() * 19;
      const rz = (Math.random() - 0.5) * this.moteBoxHalf * 2;
      positions[i * 3] = rx;
      positions[i * 3 + 1] = ry;
      positions[i * 3 + 2] = rz;

      tmp.copy(i % 4 === 0 ? limeCol : i % 3 === 0 ? amberCol : ashCol);
      colors[i * 3] = tmp.r;
      colors[i * 3 + 1] = tmp.g;
      colors[i * 3 + 2] = tmp.b;

      this.moteSeeds.push({
        rx,
        ry,
        rz,
        fallSpeed: 0.55 + Math.random() * 1.05,
        windX: 0.6 + Math.random() * 1.1,
        windZ: (Math.random() - 0.5) * 0.7,
        phase: Math.random() * Math.PI * 2,
      });
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));

    this.moteMat = new THREE.PointsMaterial({
      map: createSoftGlowTexture(),
      size: 0.46,
      transparent: true,
      opacity: 0.72,
      vertexColors: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.motes = new THREE.Points(geo, this.moteMat);
    this.motes.frustumCulled = false;
    this.scene.add(this.motes);
  }

  update(dt, playerPos) {
    this.elapsed += dt;
    // Full Day/Night cycle takes ~240 seconds (4 min) so players experience Dawn, Noon, Dusk, and glowing Cherenkov Night!
    this.dayTime = (this.dayTime + dt / 240) % 1;
    this.stormIntensity = THREE.MathUtils.lerp(this.stormIntensity, this.targetStormIntensity, Math.min(1, dt * 1.4));

    const isNight = this.getTimePhase().isNight;
    for (const mat of this.auroraMats) {
      mat.uniforms.uTime.value = this.elapsed * (1 + this.stormIntensity * 0.9);
      mat.uniforms.uOpacity.value = (isNight ? 0.54 : 0.28) + this.stormIntensity * 0.34;
    }

    const px = playerPos ? playerPos.x : 0;
    const pz = playerPos ? playerPos.z : 0;
    const py = playerPos ? playerPos.y : 0;
    this.skyDome.position.set(px, 0, pz);
    if (this.sunGroup) {
      this.sunGroup.position.set(
        px + this.sunDir.x * 360,
        this.sunDir.y * 360,
        pz + this.sunDir.z * 360,
      );
      this.sunGroup.visible = !isNight;
    }

    for (const c of this.clouds) {
      c.angle += c.speed * (1 + this.stormIntensity * 2.5) * dt;
      c.mesh.position.x = Math.cos(c.angle) * c.radius;
      c.mesh.position.z = Math.sin(c.angle) * c.radius;
      c.mesh.rotation.y = -c.angle;
    }

    for (const b of this.skylineBeacons) {
      b.mesh.visible = Math.sin(this.elapsed * 2.8 + b.phase) > -0.15;
    }

    if (this.motes && this.motes.visible) {
      const stormBoost = 1 + this.stormIntensity * 3.8;
      this.moteMat.opacity = (isNight ? 0.84 : 0.65) + this.stormIntensity * 0.25;
      this.moteMat.size = 0.46 + this.stormIntensity * 0.28;

      const half = this.moteBoxHalf;
      const span = half * 2;
      const posAttr = this.motes.geometry.attributes.position;
      for (let i = 0; i < this.moteSeeds.length; i++) {
        const s = this.moteSeeds[i];
        s.ry -= s.fallSpeed * stormBoost * dt;
        s.rx += (s.windX * stormBoost + Math.sin(this.elapsed * 0.8 + s.phase) * 0.35) * dt;
        s.rz += (s.windZ * stormBoost + Math.cos(this.elapsed * 0.7 + s.phase) * 0.25) * dt;

        if (s.ry < 0.4) s.ry += 19.2;
        if (s.rx > half) s.rx -= span;
        if (s.rx < -half) s.rx += span;
        if (s.rz > half) s.rz -= span;
        if (s.rz < -half) s.rz += span;

        posAttr.setXYZ(i, px + s.rx, py + s.ry, pz + s.rz);
      }
      posAttr.needsUpdate = true;
    }

    // Green Acid Rain streaks during acid_rain or fallout_storm
    if (this.acidRain) {
      const showRain = this.motes?.visible && (this.weatherMode === 'acid_rain' || this.weatherMode === 'fallout_storm');
      this.acidRain.visible = Boolean(showRain);
      if (showRain) {
        const attr = this.acidRain.geometry.attributes.position;
        const arr = attr.array;
        const wind = this.weatherMode === 'fallout_storm' ? 7.5 : 3.2;
        for (let i = 0; i < this.rainSeeds.length; i++) {
          const rs = this.rainSeeds[i];
          rs.ry -= rs.speed * dt;
          rs.rx += wind * dt;
          if (rs.ry < 0.2) { rs.ry += 22; rs.rx = (Math.random() - 0.5) * 68; rs.rz = (Math.random() - 0.5) * 68; }
          if (rs.rx > 34) rs.rx -= 68;
          const idx = i * 6;
          arr[idx] = px + rs.rx;
          arr[idx + 1] = py + rs.ry;
          arr[idx + 2] = pz + rs.rz;
          arr[idx + 3] = px + rs.rx + wind * 0.04;
          arr[idx + 4] = py + rs.ry - 1.15;
          arr[idx + 5] = pz + rs.rz;
        }
        attr.needsUpdate = true;
      }
    }
  }
}
