import * as THREE from 'three';
import {
  createGroundPbr,
  createPlazaPbr,
  createConcretePbr,
  createCorrugatedMetalPbr,
  createWoodPbr,
  createSoftGlowTexture,
} from '../graphics/PbrTextures.js';
import { StaticBatcher } from '../graphics/GeometryMerge.js';
import { ZONES } from '../data/GameData.js';

const SHIELD_DOME_VERT = `
  varying vec2 vUv;
  varying vec3 vPos;
  void main() {
    vUv = uv;
    vPos = position;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const SHIELD_DOME_FRAG = `
  uniform float uTime;
  varying vec2 vUv;
  varying vec3 vPos;

  void main() {
    // Open archway cutouts at North (0,-R), East (+R,0), West (-R,0)
    float gateN = smoothstep(2.4, 4.2, length(vPos.xz - vec2(0.0, -18.8)));
    float gateE = smoothstep(2.4, 4.2, length(vPos.xz - vec2(18.8, 0.0)));
    float gateW = smoothstep(2.4, 4.2, length(vPos.xz - vec2(-18.8, 0.0)));
    float gateMask = gateN * gateE * gateW;

    float vFade = smoothstep(1.0, 0.05, vUv.y);
    float baseGlow = exp(-vUv.y * 5.2);
    float scan = pow(sin(vUv.y * 12.0 - uTime * 2.4) * 0.5 + 0.5, 4.0);
    float grid = step(0.92, fract(vUv.x * 48.0)) * 0.35 + step(0.90, fract(vUv.y * 8.0)) * 0.35;

    vec3 col = vec3(0.32, 1.0, 0.92);
    float alpha = (baseGlow * 0.32 + scan * 0.14 + grid * 0.22) * vFade * gateMask;
    alpha *= 0.85 + 0.15 * sin(uTime * 2.2);
    if (alpha < 0.01) discard;
    gl_FragColor = vec4(col * (1.25 + scan * 0.55), clamp(alpha, 0.0, 0.48));
  }
`;

const RAD_POOL_VERT = `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const RAD_POOL_FRAG = `
  uniform float uTime;
  varying vec2 vUv;

  float hash(vec2 p) {
    return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
  }

  float noise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    return mix(
      mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x),
      mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x),
      f.y
    );
  }

  void main() {
    vec2 c = vUv * 2.0 - 1.0;
    float r = length(c);
    if (r > 1.0) discard;

    float angle = atan(c.y, c.x);
    float swirl = noise(c * 4.2 + vec2(cos(uTime * 0.5), sin(uTime * 0.4)) * 1.2);
    float caustic = noise(c * 7.5 - vec2(uTime * 0.35, -uTime * 0.28) + swirl * 1.6);
    float rings = sin(r * 15.0 - uTime * 2.6 + swirl * 4.0) * 0.5 + 0.5;
    float rim = smoothstep(0.68, 0.96, r) * (1.0 - smoothstep(0.95, 1.0, r));

    vec3 deep = vec3(0.10, 0.42, 0.12);
    vec3 bright = vec3(0.65, 1.45, 0.25);
    vec3 hot = vec3(1.15, 1.85, 0.55);

    vec3 col = mix(deep, bright, smoothstep(0.25, 0.8, caustic * 0.7 + rings * 0.35));
    col = mix(col, hot, pow(caustic * rings, 2.2) + rim * 0.55);

    float edgeFade = 1.0 - smoothstep(0.84, 1.0, r);
    gl_FragColor = vec4(col, edgeFade * 0.88);
  }
`;

const GRASS_VERT = `
  uniform float uTime;
  attribute vec3 aColor;
  varying vec3 vColor;
  varying float vHeight;

  void main() {
    vColor = aColor;
    vHeight = clamp(position.y / 0.9, 0.0, 1.0);

    vec3 pos = position;
    vec4 worldBase = instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0);
    float wind = sin(uTime * 2.1 + worldBase.x * 0.22 + worldBase.z * 0.18) * 0.18
               + cos(uTime * 3.4 + worldBase.x * 0.45) * 0.06;
    pos.x += wind * vHeight * vHeight;
    pos.z += wind * 0.5 * vHeight * vHeight;

    vec4 worldPos = instanceMatrix * vec4(pos, 1.0);
    gl_Position = projectionMatrix * viewMatrix * worldPos;
  }
`;

const GRASS_FRAG = `
  uniform vec3 uFogColor;
  uniform float uFogDensity;
  varying vec3 vColor;
  varying float vHeight;

  void main() {
    vec3 col = vColor * mix(0.42, 1.25, vHeight);
    float depth = gl_FragCoord.z / gl_FragCoord.w;
    float fogFactor = 1.0 - exp(-uFogDensity * uFogDensity * depth * depth);
    col = mix(col, uFogColor, clamp(fogFactor, 0.0, 1.0));
    gl_FragColor = vec4(col, 1.0);
  }
`;

export class Terrain {
  constructor(scene) {
    this.scene = scene;
    this.worldHalfSize = 84;
    this.safeCenter = new THREE.Vector3(0, 0, 0);
    this.safeRadius = 18.8;

    this.radZones = [
      { x: 36, z: -26, radius: 14.5, maxRate: 24 },
      { x: -34, z: -30, radius: 11.5, maxRate: 18 },
    ];

    this.circleObstacles = [];
    this.boxObstacles = [];
    this.mapBuildings = [];
    this.animatedProps = [];
    this.radRings = [];
    this.radLights = [];
    this.radPoolMats = [];
    this.sporeSystems = [];
    this.forgeLight = null;
    this.shieldMat = null;
    this.grassMat = null;

    this.concretePbr = createConcretePbr();
    this.rustMetalPbr = createCorrugatedMetalPbr('#874e38');
    this.steelMetalPbr = createCorrugatedMetalPbr('#4c5c63');
    this.tealMetalPbr = createCorrugatedMetalPbr('#38666e');
    this.woodPbr = createWoodPbr();

    this.staticRoot = new THREE.Group();

    this._buildTerrain();
    this._buildSafeLobby();
    this._buildRadiationZones();
    this._buildCityRuinsAndOverpass();
    this._buildBossArena();
    this._buildAshwoodAndLandmarks();
    this._buildInstancedFoliageAndRubble();

    const staticBatcher = new StaticBatcher();
    staticBatcher.addGroup(this.staticRoot);
    staticBatcher.buildInto(this.scene);
  }

  getHeight(x, z) {
    const distLobby = Math.hypot(x, z);
    const lobbyFlatten = THREE.MathUtils.smoothstep(distLobby, 17, 27);

    const distArena = Math.hypot(x, z + 60);
    const arenaFlatten = THREE.MathUtils.smoothstep(distArena, 15, 25);

    const distRuins = Math.hypot(x + 38, z - 6);
    const ruinsFlatten = THREE.MathUtils.smoothstep(distRuins, 14, 24);

    const flatMask = lobbyFlatten * arenaFlatten * ruinsFlatten;

    const rolling =
      (Math.sin(x * 0.055) * Math.cos(z * 0.052) * 2.2 +
        Math.sin(x * 0.13 + z * 0.11) * 0.65) *
      flatMask;

    // Gentle elevation rise toward the northern boss ridge
    const northRidge = THREE.MathUtils.smoothstep(-z, 34, 54) * 1.9;

    // Sunken radioactive craters
    let crater = 0;
    for (const rz of this.radZones) {
      const d = Math.hypot(x - rz.x, z - rz.z);
      if (d < rz.radius * 1.25) {
        crater -= 1.65 * Math.cos((d / (rz.radius * 1.25)) * (Math.PI / 2));
      }
    }

    return rolling + northRidge + crater;
  }

  isInSafeZone(pos) {
    return Math.hypot(pos.x - this.safeCenter.x, pos.z - this.safeCenter.z) <= this.safeRadius;
  }

  getZoneAt(pos) {
    for (const z of ZONES) {
      if (Math.hypot(pos.x - z.x, pos.z - z.z) <= z.radius) {
        return z;
      }
    }
    return { id: 'wasteland', name: 'ASHLINE BASIN', subtitle: 'Open Wasteland · Watch for Mutants', safe: false };
  }

  getRadiationRate(pos) {
    if (this.isInSafeZone(pos)) return 0;
    let total = 0;
    for (const rz of this.radZones) {
      const d = Math.hypot(pos.x - rz.x, pos.z - rz.z);
      if (d <= rz.radius) {
        const intensity = 1 - d / rz.radius;
        total += 6 + intensity * (rz.maxRate - 6);
      }
    }
    return total;
  }

  _addBoxObstacle(cx, cz, halfW, halfD, mapColor = '#6f7872') {
    this.boxObstacles.push({ cx, cz, halfW, halfD });
    this.mapBuildings.push({ x: cx, z: cz, w: halfW * 2, d: halfD * 2, color: mapColor });
  }

  _addCircleObstacle(x, z, radius) {
    this.circleObstacles.push({ x, z, radius });
  }

  _buildTerrain() {
    const size = 216;
    const segs = 80;
    const geo = new THREE.PlaneGeometry(size, size, segs, segs);
    geo.rotateX(-Math.PI / 2);

    const pos = geo.attributes.position;
    const colors = [];
    const colAsh = new THREE.Color(0x555d52);
    const colRidge = new THREE.Color(0x7c715e);
    const colSanctuary = new THREE.Color(0x576d63);
    const colToxic = new THREE.Color(0x3f8430);
    const colBoss = new THREE.Color(0x4f4466);
    const colPath = new THREE.Color(0x6e6a5c);
    const tmp = new THREE.Color();

    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const z = pos.getZ(i);
      const y = this.getHeight(x, z);
      pos.setY(i, y);

      let radBlend = 0;
      for (const rz of this.radZones) {
        const d = Math.hypot(x - rz.x, z - rz.z);
        radBlend = Math.max(radBlend, 1 - THREE.MathUtils.smoothstep(d, rz.radius * 0.38, rz.radius * 1.18));
      }

      const dLobby = Math.hypot(x, z);
      const lobbyBlend = 1 - THREE.MathUtils.smoothstep(dLobby, 15, 23);
      const dBoss = Math.hypot(x, z + 60);
      const bossBlend = 1 - THREE.MathUtils.smoothstep(dBoss, 14, 25);
      const heightBlend = THREE.MathUtils.clamp((y + 0.6) / 3.4, 0, 1);

      // Subtle worn dirt road leading North from Sanctuary gate to Boss Arena & East/West gates
      const northRoad =
        (1 - THREE.MathUtils.smoothstep(Math.abs(x), 2.2, 5.2)) *
        THREE.MathUtils.smoothstep(-z, 17, 22) *
        (1 - THREE.MathUtils.smoothstep(-z, 40, 46));
      const eastWestRoad =
        (1 - THREE.MathUtils.smoothstep(Math.abs(z), 2.0, 4.8)) *
        THREE.MathUtils.smoothstep(Math.abs(x), 17, 21) *
        (1 - THREE.MathUtils.smoothstep(Math.abs(x), 36, 44));
      const roadBlend = Math.max(northRoad, eastWestRoad) * 0.55;

      tmp.copy(colAsh)
        .lerp(colRidge, heightBlend)
        .lerp(colPath, roadBlend)
        .lerp(colSanctuary, lobbyBlend)
        .lerp(colBoss, bossBlend)
        .lerp(colToxic, radBlend);
      colors.push(tmp.r, tmp.g, tmp.b);
    }

    geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
    geo.computeVertexNormals();

    const groundPbr = createGroundPbr();
    const mat = new THREE.MeshStandardMaterial({
      map: groundPbr.map,
      vertexColors: true,
      roughness: 0.92,
      metalness: 0.04,
    });

    const mesh = new THREE.Mesh(geo, mat);
    mesh.receiveShadow = true;
    this.scene.add(mesh);
  }

  _buildSafeLobby() {
    const concreteMat = new THREE.MeshStandardMaterial({
      map: this.concretePbr.map,
      color: 0x8b9590,
      roughness: 0.86,
      metalness: 0.06,
    });
    const steelMat = new THREE.MeshStandardMaterial({
      map: this.steelMetalPbr.map,
      color: 0x6f838c,
      metalness: 0.34,
      roughness: 0.44,
    });
    const darkTrimMat = new THREE.MeshStandardMaterial({
      color: 0x3b4950,
      metalness: 0.3,
      roughness: 0.5,
    });
    const roofRustMat = new THREE.MeshStandardMaterial({
      map: this.rustMetalPbr.map,
      color: 0xa46246,
      metalness: 0.35,
      roughness: 0.68,
    });
    const canopyMat = new THREE.MeshStandardMaterial({ color: 0x3b7a62, roughness: 0.85, metalness: 0.05 });
    const medicCanvasMat = new THREE.MeshStandardMaterial({ color: 0xd4e4df, roughness: 0.8, metalness: 0.06 });
    const woodMat = new THREE.MeshStandardMaterial({
      map: this.woodPbr.map,
      roughness: 0.86,
      metalness: 0.04,
    });
    const cyanGlowMat = new THREE.MeshStandardMaterial({
      color: 0x7afff2,
      emissive: 0x32f0dc,
      emissiveIntensity: 1.9,
      roughness: 0.15,
    });
    const warmGlowMat = new THREE.MeshStandardMaterial({
      color: 0xffe4a0,
      emissive: 0xffa638,
      emissiveIntensity: 2.0,
      roughness: 0.2,
    });
    const fireGlowMat = new THREE.MeshStandardMaterial({
      color: 0xffd27a,
      emissive: 0xff6e1a,
      emissiveIntensity: 2.5,
      roughness: 0.2,
    });
    const glowTex = createSoftGlowTexture();

    // Cobblestone Sanctuary Plaza
    const plazaPbr = createPlazaPbr();
    const plaza = new THREE.Mesh(
      new THREE.CylinderGeometry(17.4, 18.0, 0.26, 48),
      new THREE.MeshStandardMaterial({
        map: plazaPbr.map,
        roughness: 0.82,
        metalness: 0.08,
      }),
    );
    plaza.position.set(0, -0.05, 0);
    plaza.receiveShadow = true;
    this.scene.add(plaza);

    // Decorative inlaid glowing sanctuary compass rings on the plaza
    for (const [rIn, rOut, op] of [[4.2, 4.38, 0.42], [11.2, 11.34, 0.26]]) {
      const inlay = new THREE.Mesh(
        new THREE.RingGeometry(rIn, rOut, 48),
        new THREE.MeshBasicMaterial({
          color: 0x68fff0,
          transparent: true,
          opacity: op,
          side: THREE.DoubleSide,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        }),
      );
      inlay.rotation.x = -Math.PI / 2;
      inlay.position.y = 0.095;
      this.scene.add(inlay);
    }

    // Glowing turquoise safe-zone perimeter ring
    this.safeRing = new THREE.Mesh(
      new THREE.RingGeometry(this.safeRadius - 0.34, this.safeRadius, 64),
      new THREE.MeshBasicMaterial({
        color: 0x68fff0,
        transparent: true,
        opacity: 0.58,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      }),
    );
    this.safeRing.rotation.x = -Math.PI / 2;
    this.safeRing.position.y = 0.14;
    this.scene.add(this.safeRing);

    // Sleek Sanctuary Perimeter Energy Curtain (low overdraw, crisp holographic shimmer)
    this.shieldMat = new THREE.ShaderMaterial({
      uniforms: { uTime: { value: 0 } },
      vertexShader: SHIELD_DOME_VERT,
      fragmentShader: SHIELD_DOME_FRAG,
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
    });
    this.shieldCurtain = new THREE.Mesh(
      new THREE.CylinderGeometry(this.safeRadius, this.safeRadius, 3.8, 36, 1, true),
      this.shieldMat,
    );
    this.shieldCurtain.position.y = 1.9;
    this.scene.add(this.shieldCurtain);

    // Iconic Central Sanctuary Beacon & Cherenkov Core
    const plinthBase = new THREE.Mesh(new THREE.CylinderGeometry(2.55, 3.05, 0.48, 8), concreteMat);
    plinthBase.position.set(0, 0.24, 0);
    plinthBase.castShadow = true;
    plinthBase.receiveShadow = true;
    this.staticRoot.add(plinthBase);

    const plinthTop = new THREE.Mesh(new THREE.CylinderGeometry(1.95, 2.3, 0.46, 8), steelMat);
    plinthTop.position.set(0, 0.68, 0);
    plinthTop.castShadow = true;
    plinthTop.receiveShadow = true;
    this.staticRoot.add(plinthTop);

    const plinthGlowRing = new THREE.Mesh(new THREE.TorusGeometry(2.14, 0.06, 6, 20), cyanGlowMat);
    plinthGlowRing.rotation.x = Math.PI / 2;
    plinthGlowRing.position.y = 0.52;
    this.staticRoot.add(plinthGlowRing);
    this._addCircleObstacle(0, 0, 2.75);

    // Central fluted conduit column + 3 angled buttress fins
    const spire = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.62, 4.9, 8), steelMat);
    spire.position.set(0, 3.2, 0);
    spire.castShadow = true;
    this.staticRoot.add(spire);

    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * Math.PI * 2;
      const finGroup = new THREE.Group();
      finGroup.rotation.y = a;

      const strut = new THREE.Mesh(new THREE.BoxGeometry(0.28, 4.6, 0.65), darkTrimMat);
      strut.position.set(0, 2.95, 0.92);
      strut.rotation.x = 0.22;
      strut.castShadow = true;
      finGroup.add(strut);

      const strip = new THREE.Mesh(new THREE.BoxGeometry(0.1, 3.6, 0.1), cyanGlowMat);
      strip.position.set(0, 3.1, 1.22);
      strip.rotation.x = 0.22;
      finGroup.add(strip);

      const claw = new THREE.Mesh(new THREE.BoxGeometry(0.24, 1.35, 0.32), steelMat);
      claw.position.set(0, 5.7, 0.88);
      claw.rotation.x = -0.38;
      finGroup.add(claw);

      this.staticRoot.add(finGroup);
    }

    // Levitating Cherenkov Core Crystal + Dual Gyroscope Rings + Soft Halo
    const coreCrystal = new THREE.Mesh(new THREE.OctahedronGeometry(0.84, 0), cyanGlowMat);
    coreCrystal.scale.set(0.82, 1.35, 0.82);
    coreCrystal.position.set(0, 6.45, 0);
    this.scene.add(coreCrystal);
    this.animatedProps.push({ mesh: coreCrystal, type: 'spinBob', baseY: 6.45 });

    const coreHalo = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: glowTex,
        color: 0x62fff0,
        transparent: true,
        opacity: 0.52,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      }),
    );
    coreHalo.position.set(0, 6.45, 0);
    coreHalo.scale.set(6.4, 6.4, 1);
    this.scene.add(coreHalo);

    const holoRing1 = new THREE.Mesh(
      new THREE.TorusGeometry(1.65, 0.055, 6, 28),
      new THREE.MeshBasicMaterial({ color: 0x7afff2, transparent: true, opacity: 0.82, blending: THREE.AdditiveBlending }),
    );
    holoRing1.position.set(0, 6.45, 0);
    this.scene.add(holoRing1);
    this.animatedProps.push({ mesh: holoRing1, type: 'gyro' });

    const holoRing2 = new THREE.Mesh(
      new THREE.TorusGeometry(2.15, 0.038, 6, 28),
      new THREE.MeshBasicMaterial({ color: 0x56d8ff, transparent: true, opacity: 0.55, blending: THREE.AdditiveBlending }),
    );
    holoRing2.position.set(0, 6.45, 0);
    this.scene.add(holoRing2);
    this.animatedProps.push({ mesh: holoRing2, type: 'gyroRev' });

    const plazaLight = new THREE.PointLight(0x88fff0, 14, 34, 1.4);
    plazaLight.position.set(0, 6.2, 0);
    this.scene.add(plazaLight);

    // Fortified Perimeter Wall Segments + 3 Arched Gates (North, East, West)
    const wallRadius = 18.2;
    const segments = 16;
    const gateIndices = new Set([0, 8, 12]);
    for (let i = 0; i < segments; i++) {
      const angle = (i / segments) * Math.PI * 2;
      const wx = Math.cos(angle) * wallRadius;
      const wz = Math.sin(angle) * wallRadius;

      if (gateIndices.has(i)) {
        const perpX = -Math.sin(angle);
        const perpZ = Math.cos(angle);
        for (const side of [-1, 1]) {
          const px = wx + perpX * side * 3.1;
          const pz = wz + perpZ * side * 3.1;

          const post = new THREE.Mesh(new THREE.BoxGeometry(1.38, 4.9, 1.38), concreteMat);
          post.position.set(px, 2.35, pz);
          post.rotation.y = -angle;
          post.castShadow = true;
          post.receiveShadow = true;
          this.staticRoot.add(post);

          const cap = new THREE.Mesh(new THREE.BoxGeometry(1.65, 0.35, 1.65), steelMat);
          cap.position.set(px, 4.85, pz);
          cap.rotation.y = -angle;
          this.staticRoot.add(cap);

          const pylonOrb = new THREE.Mesh(new THREE.OctahedronGeometry(0.36, 0), cyanGlowMat);
          pylonOrb.position.set(px, 5.38, pz);
          this.scene.add(pylonOrb);
          this.animatedProps.push({ mesh: pylonOrb, type: 'spinBob', baseY: 5.38 });

          const orbHalo = new THREE.Sprite(
            new THREE.SpriteMaterial({
              map: glowTex,
              color: 0x62fff0,
              transparent: true,
              opacity: 0.45,
              blending: THREE.AdditiveBlending,
              depthWrite: false,
            }),
          );
          orbHalo.position.set(px, 5.38, pz);
          orbHalo.scale.set(2.4, 2.4, 1);
          this.scene.add(orbHalo);

          this._addCircleObstacle(px, pz, 0.9);
        }
        const lintel = new THREE.Mesh(new THREE.BoxGeometry(1.25, 0.92, 7.8), steelMat);
        lintel.position.set(wx, 4.6, wz);
        lintel.rotation.y = -angle;
        lintel.castShadow = true;
        this.staticRoot.add(lintel);

        const bannerGlow = new THREE.Mesh(new THREE.BoxGeometry(1.36, 0.2, 5.6), cyanGlowMat);
        bannerGlow.position.set(wx, 4.6, wz);
        bannerGlow.rotation.y = -angle;
        this.staticRoot.add(bannerGlow);
      } else {
        const wall = new THREE.Mesh(new THREE.BoxGeometry(1.28, 3.2, 6.5), concreteMat);
        wall.position.set(wx, 1.5, wz);
        wall.rotation.y = -angle;
        wall.castShadow = true;
        wall.receiveShadow = true;
        this.staticRoot.add(wall);

        const topBar = new THREE.Mesh(new THREE.BoxGeometry(1.56, 0.34, 6.7), steelMat);
        topBar.position.set(wx, 3.15, wz);
        topBar.rotation.y = -angle;
        this.staticRoot.add(topBar);

        const buttress = new THREE.Mesh(new THREE.BoxGeometry(0.95, 2.4, 0.9), concreteMat);
        buttress.position.set(wx * 1.03, 1.1, wz * 1.03);
        buttress.rotation.y = -angle;
        buttress.castShadow = true;
        this.staticRoot.add(buttress);

        const perpX = -Math.sin(angle);
        const perpZ = Math.cos(angle);
        for (const off of [-2.2, 0, 2.2]) {
          this._addCircleObstacle(wx + perpX * off, wz + perpZ * off, 1.45);
        }
        this.mapBuildings.push({ x: wx, z: wz, w: 3.2, d: 3.2, color: '#53736b' });
      }
    }

    // 1. GUILD HALL & WATCHTOWER (NW inside Sanctuary at -9.5, -8.5)
    const guildGroup = new THREE.Group();
    guildGroup.position.set(-9.5, 0, -8.5);
    const hallBody = new THREE.Mesh(new THREE.BoxGeometry(6.8, 3.9, 5.2), concreteMat);
    hallBody.position.y = 1.95;
    hallBody.castShadow = true;
    hallBody.receiveShadow = true;
    guildGroup.add(hallBody);

    // Structural corner pilasters
    for (const sx of [-3.35, 3.35]) {
      for (const sz of [-2.55, 2.55]) {
        const col = new THREE.Mesh(new THREE.BoxGeometry(0.42, 4.0, 0.42), steelMat);
        col.position.set(sx, 2.0, sz);
        guildGroup.add(col);
      }
    }

    const hallRoof = new THREE.Mesh(new THREE.BoxGeometry(7.7, 0.42, 6.1), steelMat);
    hallRoof.position.y = 4.08;
    hallRoof.castShadow = true;
    guildGroup.add(hallRoof);

    // Framed multi-pane warm window instead of a plain yellow box
    const winFrame = new THREE.Mesh(new THREE.BoxGeometry(3.55, 1.32, 0.24), darkTrimMat);
    winFrame.position.set(0, 2.25, 2.58);
    guildGroup.add(winFrame);

    const hallWindow = new THREE.Mesh(new THREE.BoxGeometry(3.25, 1.02, 0.16), warmGlowMat);
    hallWindow.position.set(0, 2.25, 2.66);
    guildGroup.add(hallWindow);

    for (const mx of [-1.05, 0, 1.05]) {
      const mullion = new THREE.Mesh(new THREE.BoxGeometry(0.11, 1.12, 0.24), darkTrimMat);
      mullion.position.set(mx, 2.25, 2.68);
      guildGroup.add(mullion);
    }
    const crossbar = new THREE.Mesh(new THREE.BoxGeometry(3.35, 0.1, 0.24), darkTrimMat);
    crossbar.position.set(0, 2.25, 2.68);
    guildGroup.add(crossbar);

    // Entry canopy + glowing cyan guild strip
    const entryAwning = new THREE.Mesh(new THREE.BoxGeometry(4.0, 0.18, 1.15), steelMat);
    entryAwning.position.set(0, 3.25, 3.05);
    entryAwning.rotation.x = 0.15;
    guildGroup.add(entryAwning);

    const guildNeon = new THREE.Mesh(new THREE.BoxGeometry(3.6, 0.12, 0.12), cyanGlowMat);
    guildNeon.position.set(0, 3.55, 2.7);
    guildGroup.add(guildNeon);

    // Watchtower rising above Guild Hall
    const tower = new THREE.Mesh(new THREE.BoxGeometry(2.6, 5.2, 2.6), steelMat);
    tower.position.set(-1.8, 6.65, -0.8);
    tower.castShadow = true;
    guildGroup.add(tower);

    const towerCap = new THREE.Mesh(new THREE.BoxGeometry(3.1, 0.28, 3.1), darkTrimMat);
    towerCap.position.set(-1.8, 9.25, -0.8);
    guildGroup.add(towerCap);

    const dishPivot = new THREE.Group();
    dishPivot.position.set(-9.5 - 1.8, 9.75, -8.5 - 0.8);
    const dish = new THREE.Mesh(new THREE.ConeGeometry(1.2, 0.55, 8), cyanGlowMat);
    dish.rotation.x = Math.PI * 0.35;
    dishPivot.add(dish);
    this.scene.add(dishPivot);
    this.animatedProps.push({ mesh: dishPivot, type: 'radar' });
    this.staticRoot.add(guildGroup);
    this._addBoxObstacle(-9.5, -8.5, 3.7, 2.9, '#4c778a');

    // 2. ARTIFICER'S FORGE & WORKBENCH (NE inside Sanctuary at 9.5, -8.2)
    const forgeGroup = new THREE.Group();
    forgeGroup.position.set(9.5, 0, -8.2);
    const forgeBack = new THREE.Mesh(new THREE.BoxGeometry(6.2, 3.5, 3.6), concreteMat);
    forgeBack.position.set(0, 1.75, -0.6);
    forgeBack.castShadow = true;
    forgeBack.receiveShadow = true;
    forgeGroup.add(forgeBack);

    const forgeRoof = new THREE.Mesh(new THREE.BoxGeometry(7.5, 0.32, 6.0), roofRustMat);
    forgeRoof.position.set(0, 3.75, 0.2);
    forgeRoof.rotation.x = 0.12;
    forgeRoof.castShadow = true;
    forgeGroup.add(forgeRoof);

    for (const sx of [-3.1, 3.1]) {
      const fPost = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.16, 3.5, 6), steelMat);
      fPost.position.set(sx, 1.75, 2.55);
      fPost.castShadow = true;
      forgeGroup.add(fPost);
    }

    const chimney = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.68, 3.6, 6), steelMat);
    chimney.position.set(1.8, 5.1, -1.2);
    chimney.castShadow = true;
    forgeGroup.add(chimney);

    const hearthFrame = new THREE.Mesh(new THREE.BoxGeometry(2.1, 1.75, 0.65), darkTrimMat);
    hearthFrame.position.set(1.35, 1.05, 1.15);
    forgeGroup.add(hearthFrame);

    const furnaceGlow = new THREE.Mesh(new THREE.BoxGeometry(1.55, 1.28, 0.35), fireGlowMat);
    furnaceGlow.position.set(1.35, 1.02, 1.36);
    forgeGroup.add(furnaceGlow);

    for (let g = -1; g <= 1; g++) {
      const grate = new THREE.Mesh(new THREE.BoxGeometry(0.08, 1.3, 0.12), darkTrimMat);
      grate.position.set(1.35 + g * 0.42, 1.02, 1.54);
      forgeGroup.add(grate);
    }

    const anvilBase = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.56, 0.62, 6), darkTrimMat);
    anvilBase.position.set(-1.3, 0.31, 1.75);
    const anvilTop = new THREE.Mesh(new THREE.BoxGeometry(1.25, 0.32, 0.64), steelMat);
    anvilTop.position.set(-1.3, 0.74, 1.75);
    anvilTop.castShadow = true;
    const hotIngot = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.08, 0.16), fireGlowMat);
    hotIngot.position.set(-1.3, 0.94, 1.75);
    hotIngot.rotation.y = 0.25;
    forgeGroup.add(anvilBase, anvilTop, hotIngot);

    this.forgeLight = new THREE.PointLight(0xff8a30, 11, 19, 1.5);
    this.forgeLight.position.set(9.5 + 1.35, 1.85, -8.2 + 2.3);
    this.scene.add(this.forgeLight);

    this.staticRoot.add(forgeGroup);
    this._addBoxObstacle(9.5, -8.5, 3.4, 2.4, '#b8683a');

    // 3. QUARTERMASTER MARKET STALL (SE inside Sanctuary at 9.5, 7.8)
    const marketGroup = new THREE.Group();
    marketGroup.position.set(9.5, 0, 7.8);
    const counter = new THREE.Mesh(new THREE.BoxGeometry(5.3, 1.15, 2.2), woodMat);
    counter.position.y = 0.58;
    counter.castShadow = true;
    counter.receiveShadow = true;
    marketGroup.add(counter);

    const counterTop = new THREE.Mesh(new THREE.BoxGeometry(5.6, 0.12, 2.45), darkTrimMat);
    counterTop.position.y = 1.18;
    marketGroup.add(counterTop);

    for (const sx of [-2.45, 2.45]) {
      for (const sz of [-1.0, 1.0]) {
        const post = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.12, 3.25, 6), woodMat);
        post.position.set(sx, 1.62, sz);
        post.castShadow = true;
        marketGroup.add(post);
      }
    }
    const awning = new THREE.Mesh(new THREE.BoxGeometry(6.0, 0.2, 3.4), canopyMat);
    awning.position.set(0, 3.3, 0);
    awning.rotation.x = -0.14;
    awning.castShadow = true;
    marketGroup.add(awning);

    const crate1 = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.92, 0.92), woodMat);
    crate1.position.set(-1.85, 1.66, 0.05);
    crate1.rotation.y = 0.14;
    crate1.castShadow = true;
    const crate2 = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.76, 0.76), woodMat);
    crate2.position.set(1.9, 1.58, -0.15);
    crate2.rotation.y = -0.22;
    crate2.castShadow = true;
    marketGroup.add(crate1, crate2);

    const vialMat1 = new THREE.MeshStandardMaterial({ color: 0x68fff0, emissive: 0x26d8c8, emissiveIntensity: 1.5 });
    const vialMat2 = new THREE.MeshStandardMaterial({ color: 0xa4ff57, emissive: 0x6de024, emissiveIntensity: 1.5 });
    for (let v = 0; v < 4; v++) {
      const vial = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.09, 0.28, 6), v % 2 === 0 ? vialMat1 : vialMat2);
      vial.position.set(-0.55 + v * 0.36, 1.38, -0.35 + (v % 2) * 0.22);
      marketGroup.add(vial);
    }

    const stallLantern = new THREE.Mesh(new THREE.OctahedronGeometry(0.2, 0), warmGlowMat);
    stallLantern.position.set(0, 2.85, -0.9);
    marketGroup.add(stallLantern);
    const stallHalo = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: glowTex,
        color: 0xffc66e,
        transparent: true,
        opacity: 0.55,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      }),
    );
    stallHalo.position.set(9.5, 2.85, 7.8 - 0.9);
    stallHalo.scale.set(2.4, 2.4, 1);
    this.scene.add(stallHalo);

    this.staticRoot.add(marketGroup);
    this._addBoxObstacle(9.5, 7.8, 2.9, 1.5, '#4b8a5f');

    // 4. BIO-MEDICAL TENT (SW inside Sanctuary at -9.5, 7.8)
    const medGroup = new THREE.Group();
    medGroup.position.set(-9.5, 0, 7.8);
    const tentBody = new THREE.Mesh(new THREE.CylinderGeometry(2.55, 2.95, 2.9, 8), medicCanvasMat);
    tentBody.position.y = 1.45;
    tentBody.castShadow = true;
    tentBody.receiveShadow = true;
    medGroup.add(tentBody);

    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      const rib = new THREE.Mesh(new THREE.BoxGeometry(0.14, 3.05, 0.2), steelMat);
      rib.position.set(Math.cos(a) * 2.78, 1.5, Math.sin(a) * 2.78);
      rib.rotation.y = -a;
      medGroup.add(rib);
    }

    const tentCap = new THREE.Mesh(new THREE.ConeGeometry(2.95, 1.45, 8), steelMat);
    tentCap.position.y = 3.55;
    tentCap.castShadow = true;
    medGroup.add(tentCap);

    const medSignGroup = new THREE.Group();
    medSignGroup.position.set(1.75, 2.25, -1.75);
    medSignGroup.rotation.y = Math.PI * 0.75;
    const medBack = new THREE.Mesh(new THREE.BoxGeometry(1.45, 1.45, 0.14), darkTrimMat);
    const medCrossH = new THREE.Mesh(new THREE.BoxGeometry(1.05, 0.3, 0.2), cyanGlowMat);
    const medCrossV = new THREE.Mesh(new THREE.BoxGeometry(0.3, 1.05, 0.2), cyanGlowMat);
    medSignGroup.add(medBack, medCrossH, medCrossV);
    medGroup.add(medSignGroup);

    const cryoFrame = new THREE.Mesh(new THREE.CylinderGeometry(0.46, 0.5, 0.22, 8), steelMat);
    cryoFrame.position.set(2.5, 0.11, -0.4);
    const cryoTank = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.34, 1.65, 8), cyanGlowMat);
    cryoTank.position.set(2.5, 1.0, -0.4);
    const cryoTop = cryoFrame.clone();
    cryoTop.position.set(2.5, 1.88, -0.4);
    medGroup.add(cryoFrame, cryoTank, cryoTop);

    const medHalo = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: glowTex,
        color: 0x58fff0,
        transparent: true,
        opacity: 0.45,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      }),
    );
    medHalo.position.set(-9.5 + 2.5, 1.25, 7.8 - 0.4);
    medHalo.scale.set(2.8, 3.2, 1);
    this.scene.add(medHalo);

    this.staticRoot.add(medGroup);
    this._addCircleObstacle(-9.5, 7.8, 3.0);
    this.mapBuildings.push({ x: -9.5, z: 7.8, w: 5.2, d: 5.2, color: '#58b8ad' });

    // Detailed Sanctuary Streetlamps with warm glowing lanterns & soft volumetric light cones
    const lampSpots = [[-4.5, -13.5], [4.5, -13.5], [13.5, -3.5], [13.5, 3.5], [-13.5, -3.5], [-13.5, 3.5]];
    const coneMat = new THREE.MeshBasicMaterial({
      color: 0xffd28a,
      transparent: true,
      opacity: 0.032,
      side: THREE.FrontSide,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    for (const [lx, lz] of lampSpots) {
      const lampGroup = new THREE.Group();
      lampGroup.position.set(lx, 0, lz);

      const base = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.26, 0.45, 6), darkTrimMat);
      base.position.y = 0.22;
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.12, 3.9, 6), steelMat);
      pole.position.y = 2.1;
      pole.castShadow = true;
      const hood = new THREE.Mesh(new THREE.ConeGeometry(0.45, 0.28, 6), darkTrimMat);
      hood.position.y = 4.22;
      const lantern = new THREE.Mesh(new THREE.OctahedronGeometry(0.24, 0), warmGlowMat);
      lantern.position.y = 3.92;
      const lightCone = new THREE.Mesh(new THREE.ConeGeometry(1.75, 3.85, 10, 1, true), coneMat);
      lightCone.position.y = 1.98;

      lampGroup.add(base, pole, hood, lantern, lightCone);
      this.staticRoot.add(lampGroup);

      const halo = new THREE.Sprite(
        new THREE.SpriteMaterial({
          map: glowTex,
          color: 0xffc66e,
          transparent: true,
          opacity: 0.52,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        }),
      );
      halo.position.set(lx, 3.92, lz);
      halo.scale.set(2.4, 2.4, 1);
      this.scene.add(halo);

      this._addCircleObstacle(lx, lz, 0.35);
    }
  }

  _buildRadiationZones() {
    const steelMat = new THREE.MeshStandardMaterial({
      map: this.steelMetalPbr.map,
      color: 0x58625c,
      roughness: 0.72,
      metalness: 0.4,
    });
    const concreteMat = new THREE.MeshStandardMaterial({
      map: this.concretePbr.map,
      color: 0x6d7569,
      roughness: 0.85,
    });
    const glowTex = createSoftGlowTexture();

    for (let idx = 0; idx < this.radZones.length; idx++) {
      const rz = this.radZones[idx];
      const cy = this.getHeight(rz.x, rz.z);

      // Animated swirling caustic radioactive pool shader
      const poolMat = new THREE.ShaderMaterial({
        uniforms: { uTime: { value: idx * 3.1 } },
        vertexShader: RAD_POOL_VERT,
        fragmentShader: RAD_POOL_FRAG,
        transparent: true,
        depthWrite: false,
      });
      this.radPoolMats.push(poolMat);

      const pool = new THREE.Mesh(new THREE.CircleGeometry(rz.radius * 0.54, 40), poolMat);
      pool.rotation.x = -Math.PI / 2;
      pool.position.set(rz.x, cy + 0.18, rz.z);
      this.scene.add(pool);

      const ring = new THREE.Mesh(
        new THREE.RingGeometry(rz.radius - 0.32, rz.radius, 56),
        new THREE.MeshBasicMaterial({
          color: 0x9bff4d,
          transparent: true,
          opacity: 0.52,
          side: THREE.DoubleSide,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        }),
      );
      ring.rotation.x = -Math.PI / 2;
      ring.position.set(rz.x, cy + 1.05, rz.z);
      this.scene.add(ring);
      this.radRings.push(ring);

      const light = new THREE.PointLight(0x78ff44, 10.5, rz.radius * 2.3, 1.4);
      light.position.set(rz.x, cy + 3.4, rz.z);
      this.scene.add(light);
      this.radLights.push(light);

      // Rising soft luminous radioactive spores
      const count = 85;
      const positions = new Float32Array(count * 3);
      const seeds = [];
      for (let i = 0; i < count; i++) {
        const r = Math.sqrt(Math.random()) * rz.radius * 0.92;
        const a = Math.random() * Math.PI * 2;
        const px = rz.x + Math.cos(a) * r;
        const pz = rz.z + Math.sin(a) * r;
        const baseY = this.getHeight(px, pz);
        positions[i * 3] = px;
        positions[i * 3 + 1] = baseY + Math.random() * 5.6;
        positions[i * 3 + 2] = pz;
        seeds.push({ baseY, speed: 0.65 + Math.random() * 1.15 });
      }
      const pGeo = new THREE.BufferGeometry();
      pGeo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
      const spores = new THREE.Points(
        pGeo,
        new THREE.PointsMaterial({
          map: glowTex,
          color: 0xc2ff6b,
          size: 0.55,
          transparent: true,
          opacity: 0.85,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        }),
      );
      this.scene.add(spores);
      this.sporeSystems.push({ points: spores, seeds });

      // Ruined Reactor Cooling Tower at main Isotope Crater
      if (idx === 0) {
        const sx = rz.x + 11.5;
        const sz = rz.z - 8.5;
        const sy = this.getHeight(sx, sz);
        const silo = new THREE.Mesh(new THREE.CylinderGeometry(4.2, 5.6, 12.5, 16, 1, true), concreteMat);
        silo.position.set(sx, sy + 6.0, sz);
        silo.castShadow = true;
        silo.receiveShadow = true;
        this.scene.add(silo);

        const siloRim = new THREE.Mesh(new THREE.TorusGeometry(4.2, 0.28, 8, 24), steelMat);
        siloRim.rotation.x = Math.PI / 2;
        siloRim.position.set(sx, sy + 12.2, sz);
        this.scene.add(siloRim);

        this._addCircleObstacle(sx, sz, 5.4);
        this.mapBuildings.push({ x: sx, z: sz, w: 10, d: 10, color: '#587846' });

        const pipe = new THREE.Mesh(new THREE.CylinderGeometry(0.65, 0.65, 9.5, 10), steelMat);
        pipe.rotation.z = Math.PI / 2;
        pipe.rotation.y = 0.6;
        pipe.position.set(rz.x + 5.8, sy + 1.4, rz.z - 4.2);
        pipe.castShadow = true;
        this.scene.add(pipe);
      } else {
        const tx = rz.x - 8;
        const tz = rz.z - 6;
        const ty = this.getHeight(tx, tz);
        const station = new THREE.Mesh(new THREE.BoxGeometry(5.5, 4.2, 4.5), concreteMat);
        station.position.set(tx, ty + 2.0, tz);
        station.castShadow = true;
        station.receiveShadow = true;
        this.scene.add(station);
        this._addBoxObstacle(tx, tz, 3.0, 2.5, '#596b4d');
      }
    }
  }

  _buildCityRuinsAndOverpass() {
    const concreteMat = new THREE.MeshStandardMaterial({
      map: this.concretePbr.map,
      color: 0x767c76,
      roughness: 0.88,
      metalness: 0.06,
    });
    const darkSteelMat = new THREE.MeshStandardMaterial({
      color: 0x454e54,
      metalness: 0.55,
      roughness: 0.5,
    });
    const windowRecessMat = new THREE.MeshStandardMaterial({
      color: 0x151e22,
      roughness: 0.32,
      metalness: 0.45,
    });
    const rustContainerMat = new THREE.MeshStandardMaterial({
      map: this.rustMetalPbr.map,
      color: 0x99523d,
      metalness: 0.4,
      roughness: 0.65,
    });
    const tealContainerMat = new THREE.MeshStandardMaterial({
      map: this.tealMetalPbr.map,
      color: 0x43747d,
      metalness: 0.4,
      roughness: 0.65,
    });
    const redBeaconMat = new THREE.MeshStandardMaterial({
      color: 0xff624a,
      emissive: 0xff3b24,
      emissiveIntensity: 2.2,
    });

    const deckY = 6.2;
    const pierXs = [-52, -40, -28];
    for (const px of pierXs) {
      const py = this.getHeight(px, 12);
      const pier = new THREE.Mesh(new THREE.BoxGeometry(2.0, deckY + 1.5, 4.8), concreteMat);
      pier.position.set(px, py + deckY * 0.5 - 0.4, 12);
      pier.castShadow = true;
      pier.receiveShadow = true;
      this.staticRoot.add(pier);

      const cap = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.7, 6.2), concreteMat);
      cap.position.set(px, deckY - 0.7, 12);
      this.staticRoot.add(cap);

      this._addBoxObstacle(px, 12, 1.2, 2.6, '#757874');
    }
    const deck = new THREE.Mesh(new THREE.BoxGeometry(30, 1.1, 7.2), concreteMat);
    deck.position.set(-40, deckY, 12);
    deck.castShadow = true;
    deck.receiveShadow = true;
    this.staticRoot.add(deck);

    for (const sz of [-3.35, 3.35]) {
      const rail = new THREE.Mesh(new THREE.BoxGeometry(30, 0.65, 0.4), concreteMat);
      rail.position.set(-40, deckY + 0.85, 12 + sz);
      rail.castShadow = true;
      this.staticRoot.add(rail);
    }

    const collapsed = new THREE.Mesh(new THREE.BoxGeometry(11, 0.95, 6.8), concreteMat);
    collapsed.position.set(-22.5, 3.2, 12);
    collapsed.rotation.z = -0.45;
    collapsed.castShadow = true;
    collapsed.receiveShadow = true;
    this.staticRoot.add(collapsed);

    const ruins = [
      { x: -40, z: -8, w: 9, h: 11.5, d: 8 },
      { x: -56, z: 22, w: 10, h: 14, d: 9 },
      { x: -30, z: 28, w: 8.5, h: 9.5, d: 7.5 },
      { x: -56, z: -18, w: 8, h: 12, d: 8 },
      { x: 48, z: 10, w: 8, h: 8.5, d: 7 },
    ];

    for (const r of ruins) {
      const y = this.getHeight(r.x, r.z);
      const bGroup = new THREE.Group();
      bGroup.position.set(r.x, y, r.z);

      const core = new THREE.Mesh(new THREE.BoxGeometry(r.w, r.h, r.d), concreteMat);
      core.position.y = r.h * 0.5 - 0.4;
      core.castShadow = true;
      core.receiveShadow = true;
      bGroup.add(core);

      const floors = Math.floor(r.h / 3.2);
      for (let f = 1; f < floors; f++) {
        const ledge = new THREE.Mesh(new THREE.BoxGeometry(r.w + 0.5, 0.32, r.d + 0.5), darkSteelMat);
        ledge.position.y = f * 3.2;
        bGroup.add(ledge);

        const winBand = new THREE.Mesh(new THREE.BoxGeometry(r.w + 0.08, 1.35, r.d - 1.4), windowRecessMat);
        winBand.position.y = f * 3.2 - 1.4;
        bGroup.add(winBand);

        const winBand2 = new THREE.Mesh(new THREE.BoxGeometry(r.w - 1.4, 1.35, r.d + 0.08), windowRecessMat);
        winBand2.position.y = f * 3.2 - 1.4;
        bGroup.add(winBand2);
      }

      for (let g = -1; g <= 1; g++) {
        const girder = new THREE.Mesh(new THREE.BoxGeometry(0.28, 2.4, 0.28), darkSteelMat);
        girder.position.set(g * (r.w * 0.3), r.h + 0.6, 0);
        bGroup.add(girder);
      }
      const beacon = new THREE.Mesh(new THREE.OctahedronGeometry(0.32, 0), redBeaconMat);
      beacon.position.set(r.w * 0.35, r.h + 1.6, r.d * 0.3);
      bGroup.add(beacon);

      this.staticRoot.add(bGroup);
      this._addBoxObstacle(r.x, r.z, r.w * 0.5 + 0.3, r.d * 0.5 + 0.3, '#6b6f6a');
    }

    const containers = [
      { x: -29, z: -2, rot: 0.25, mat: rustContainerMat },
      { x: -34, z: 2, rot: -0.5, mat: tealContainerMat },
      { x: 24, z: 12, rot: 0.4, mat: rustContainerMat },
      { x: 28, z: -12, rot: -0.2, mat: tealContainerMat },
    ];
    for (const c of containers) {
      const y = this.getHeight(c.x, c.z);
      const box = new THREE.Mesh(new THREE.BoxGeometry(5.2, 2.5, 2.4), c.mat);
      box.position.set(c.x, y + 1.15, c.z);
      box.rotation.y = c.rot;
      box.castShadow = true;
      box.receiveShadow = true;
      this.staticRoot.add(box);
      this._addCircleObstacle(c.x, c.z, 2.4);
    }
  }

  _buildBossArena() {
    const cx = 0;
    const cz = -60;
    const centerY = this.getHeight(cx, cz);
    const basaltMat = new THREE.MeshStandardMaterial({
      map: this.concretePbr.map,
      color: 0x453e56,
      roughness: 0.78,
      metalness: 0.18,
    });
    const crystalMat = new THREE.MeshStandardMaterial({
      color: 0xd88cff,
      emissive: 0xa038ff,
      emissiveIntensity: 1.9,
      roughness: 0.16,
      metalness: 0.3,
      flatShading: true,
    });

    const arenaRing = new THREE.Mesh(
      new THREE.RingGeometry(13.6, 14.3, 48),
      new THREE.MeshBasicMaterial({
        color: 0xc866ff,
        transparent: true,
        opacity: 0.42,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      }),
    );
    arenaRing.rotation.x = -Math.PI / 2;
    arenaRing.position.set(cx, centerY + 0.12, cz);
    this.scene.add(arenaRing);

    const innerRing = new THREE.Mesh(
      new THREE.RingGeometry(5.4, 5.7, 36),
      new THREE.MeshBasicMaterial({
        color: 0xd980ff,
        transparent: true,
        opacity: 0.35,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      }),
    );
    innerRing.rotation.x = -Math.PI / 2;
    innerRing.position.set(cx, centerY + 0.13, cz);
    this.scene.add(innerRing);

    for (const side of [-1, 1]) {
      const px = side * 4.5;
      const pz = -41;
      const py = this.getHeight(px, pz);
      const pillar = new THREE.Mesh(new THREE.BoxGeometry(2.1, 7.4, 2.1), basaltMat);
      pillar.position.set(px, py + 3.5, pz);
      pillar.castShadow = true;
      pillar.receiveShadow = true;
      this.staticRoot.add(pillar);
      this._addCircleObstacle(px, pz, 1.4);

      const capCrystal = new THREE.Mesh(new THREE.OctahedronGeometry(0.75, 0), crystalMat);
      capCrystal.scale.set(0.85, 1.45, 0.85);
      capCrystal.position.set(px, py + 7.9, pz);
      this.scene.add(capCrystal);
      this.animatedProps.push({ mesh: capCrystal, type: 'spinBob', baseY: py + 7.9 });
    }
    const archTop = new THREE.Mesh(new THREE.BoxGeometry(11.8, 1.35, 2.3), basaltMat);
    archTop.position.set(0, this.getHeight(0, -41) + 7.2, -41);
    archTop.castShadow = true;
    this.staticRoot.add(archTop);

    const archRune = new THREE.Mesh(new THREE.BoxGeometry(8.2, 0.25, 2.42), crystalMat);
    archRune.position.set(0, this.getHeight(0, -41) + 7.2, -41);
    this.staticRoot.add(archRune);

    const monolithCount = 14;
    for (let i = 0; i < monolithCount; i++) {
      const a = (i / monolithCount) * Math.PI * 2;
      if (Math.sin(a) > 0.72) continue;
      const mx = cx + Math.cos(a) * 18.5;
      const mz = cz + Math.sin(a) * 18.5;
      const my = this.getHeight(mx, mz);
      const h = 6.8 + (i % 3) * 2.8;
      const mono = new THREE.Mesh(new THREE.ConeGeometry(2.3, h, 6), basaltMat);
      mono.position.set(mx, my + h * 0.45, mz);
      mono.rotation.y = i * 0.8;
      mono.castShadow = true;
      mono.receiveShadow = true;
      this.staticRoot.add(mono);
      this._addCircleObstacle(mx, mz, 1.9);

      if (i % 2 === 0) {
        const spire = new THREE.Mesh(new THREE.OctahedronGeometry(0.95, 0), crystalMat);
        spire.scale.set(0.72, 2.5, 0.72);
        spire.position.set(mx * 0.92, my + 2.3, mz - Math.sin(a) * 1.4);
        this.staticRoot.add(spire);
      }
    }

    const bossLight = new THREE.PointLight(0xc264ff, 14, 34, 1.4);
    bossLight.position.set(cx, centerY + 5.2, cz);
    this.scene.add(bossLight);
  }

  _buildAshwoodAndLandmarks() {
    const barkMat = new THREE.MeshStandardMaterial({
      map: this.woodPbr.map,
      color: 0x523f31,
      roughness: 0.94,
    });
    const foliageMat1 = new THREE.MeshStandardMaterial({ color: 0x325848, roughness: 0.86, flatShading: true });
    const foliageMat2 = new THREE.MeshStandardMaterial({ color: 0x2a4b3f, roughness: 0.88, flatShading: true });
    const rockMat = new THREE.MeshStandardMaterial({
      map: this.concretePbr.map,
      color: 0x626861,
      roughness: 0.92,
      flatShading: true,
    });
    const steelMat = new THREE.MeshStandardMaterial({ color: 0x5b676e, metalness: 0.58, roughness: 0.45 });

    const treeCoords = [
      [25, 16], [30, 22], [38, 14], [42, 26], [19, 27], [12, 32],
      [34, 34], [48, 22], [54, -4], [46, -12], [22, -26], [14, -34],
      [-14, -32], [-22, -24], [-18, 26], [-10, 34], [6, 36], [26, 38],
      [-42, -38], [20, -48], [-22, -48], [44, -44],
    ];
    for (let idx = 0; idx < treeCoords.length; idx++) {
      const [tx, tz] = treeCoords[idx];
      const ty = this.getHeight(tx, tz);
      const scale = 0.88 + (Math.abs(tx * 7 + tz * 3) % 5) * 0.15;
      const treeGroup = new THREE.Group();
      treeGroup.position.set(tx, ty, tz);
      treeGroup.rotation.y = idx * 1.3;
      treeGroup.rotation.z = ((idx % 3) - 1) * 0.035;

      const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.16 * scale, 0.38 * scale, 3.6 * scale, 6), barkMat);
      trunk.position.y = 1.7 * scale;
      trunk.castShadow = true;
      treeGroup.add(trunk);

      const mat = idx % 2 === 0 ? foliageMat1 : foliageMat2;
      const tiers = [
        [1.95, 2.8, 3.1],
        [1.52, 2.5, 4.6],
        [1.08, 2.2, 5.95],
        [0.62, 1.5, 7.05],
      ];
      tiers.forEach(([r, h, yOff], t) => {
        const cone = new THREE.Mesh(new THREE.ConeGeometry(r * scale, h * scale, 6), mat);
        cone.position.y = yOff * scale;
        cone.rotation.y = t * 0.65;
        cone.castShadow = true;
        cone.receiveShadow = true;
        treeGroup.add(cone);
      });

      this.staticRoot.add(treeGroup);
      this._addCircleObstacle(tx, tz, 0.55 * scale);
    }

    const rocks = [
      [22, 4, 1.5], [31, 4, 1.8], [-22, -14, 1.6], [18, -16, 1.4],
      [-12, -26, 1.7], [8, 26, 1.9], [-36, 36, 2.2], [52, 32, 2.4],
    ];
    for (const [rx, rz, rs] of rocks) {
      const ry = this.getHeight(rx, rz);
      const rock = new THREE.Mesh(new THREE.DodecahedronGeometry(rs, 1), rockMat);
      rock.scale.set(1.22, 0.72, 1.04);
      rock.position.set(rx, ry + rs * 0.36, rz);
      rock.rotation.set(0.2, rx, 0.1);
      rock.castShadow = true;
      rock.receiveShadow = true;
      this.staticRoot.add(rock);
      this._addCircleObstacle(rx, rz, rs * 0.95);
    }

    const rtx = 38;
    const rtz = 32;
    const rty = this.getHeight(rtx, rtz);
    const towerBase = new THREE.Mesh(new THREE.CylinderGeometry(0.6, 2.4, 18, 4), steelMat);
    towerBase.position.set(rtx, rty + 8.8, rtz);
    towerBase.castShadow = true;
    this.staticRoot.add(towerBase);

    const towerRing = new THREE.Mesh(new THREE.TorusGeometry(1.7, 0.12, 6, 14), steelMat);
    towerRing.rotation.x = Math.PI / 2;
    towerRing.position.set(rtx, rty + 13.5, rtz);
    this.staticRoot.add(towerRing);

    const towerBeacon = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.48, 0),
      new THREE.MeshStandardMaterial({ color: 0xff624a, emissive: 0xff3b24, emissiveIntensity: 2.5 }),
    );
    towerBeacon.position.set(rtx, rty + 18.3, rtz);
    this.staticRoot.add(towerBeacon);
    this._addCircleObstacle(rtx, rtz, 2.4);
    this.mapBuildings.push({ x: rtx, z: rtz, w: 4.5, d: 4.5, color: '#78848c' });
  }

  _buildInstancedFoliageAndRubble() {
    // 1. Wind-swaying instanced wasteland grass / reed tufts (avoids Sanctuary plaza & rad pools)
    const bladeGeo = new THREE.ConeGeometry(0.11, 0.88, 3);
    bladeGeo.translate(0, 0.44, 0);

    const grassCount = 920;
    const dummy = new THREE.Object3D();
    const matrices = [];
    const colors = [];

    const colSage = new THREE.Color(0x526e53);
    const colOchre = new THREE.Color(0x7c744f);
    const colToxic = new THREE.Color(0x55b848);
    const colBoss = new THREE.Color(0x6d5285);
    const tmp = new THREE.Color();

    let seed = 4219;
    const rand = () => {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      return seed / 4294967295;
    };

    for (let i = 0; i < grassCount * 2 && matrices.length < grassCount; i++) {
      const x = (rand() - 0.5) * 154;
      const z = (rand() - 0.5) * 154;

      // Keep clear of Sanctuary plaza
      if (Math.hypot(x, z) < 19.8) continue;
      // Keep clear of radioactive liquid centers
      let inPool = false;
      let nearRad = false;
      for (const rz of this.radZones) {
        const d = Math.hypot(x - rz.x, z - rz.z);
        if (d < rz.radius * 0.58) inPool = true;
        if (d < rz.radius * 1.2) nearRad = true;
      }
      if (inPool) continue;

      const y = this.getHeight(x, z);
      const s = 0.72 + rand() * 0.95;
      dummy.position.set(x, y - 0.04, z);
      dummy.rotation.set((rand() - 0.5) * 0.25, rand() * Math.PI * 2, (rand() - 0.5) * 0.25);
      dummy.scale.set(s, s * (0.8 + rand() * 0.55), s);
      dummy.updateMatrix();
      matrices.push(dummy.matrix.clone());

      if (nearRad) {
        tmp.copy(colToxic).offsetHSL(0, 0, (rand() - 0.5) * 0.1);
      } else if (Math.hypot(x, z + 60) < 22) {
        tmp.copy(colBoss).offsetHSL(0, 0, (rand() - 0.5) * 0.08);
      } else {
        tmp.copy(colSage).lerp(colOchre, rand());
      }
      colors.push(tmp.r, tmp.g, tmp.b);
    }

    bladeGeo.setAttribute('aColor', new THREE.InstancedBufferAttribute(new Float32Array(colors), 3));
    this.grassMat = new THREE.ShaderMaterial({
      uniforms: {
        uTime: { value: 0 },
        uFogColor: { value: new THREE.Color(0x283a3b) },
        uFogDensity: { value: 0.0078 },
      },
      vertexShader: GRASS_VERT,
      fragmentShader: GRASS_FRAG,
    });

    const grassMesh = new THREE.InstancedMesh(bladeGeo, this.grassMat, matrices.length);
    for (let i = 0; i < matrices.length; i++) {
      grassMesh.setMatrixAt(i, matrices[i]);
    }
    grassMesh.instanceMatrix.needsUpdate = true;
    grassMesh.frustumCulled = false;
    this.grassMesh = grassMesh;
    this.grassMaxCount = matrices.length;
    this.scene.add(grassMesh);

    // 2. Instanced scattered wasteland pebbles & ruin rubble
    const rubbleGeo = new THREE.OctahedronGeometry(0.28, 0);
    const rubbleMat = new THREE.MeshStandardMaterial({
      color: 0x626761,
      roughness: 0.92,
      metalness: 0.06,
      flatShading: true,
    });
    const rubbleCount = 190;
    const rubbleMatrices = [];
    for (let i = 0; i < rubbleCount * 2 && rubbleMatrices.length < rubbleCount; i++) {
      const x = (rand() - 0.5) * 150;
      const z = (rand() - 0.5) * 150;
      if (Math.hypot(x, z) < 19.2) continue;
      const y = this.getHeight(x, z);
      const sx = 0.6 + rand() * 1.4;
      const sy = 0.35 + rand() * 0.7;
      const sz = 0.6 + rand() * 1.3;
      dummy.position.set(x, y + sy * 0.08, z);
      dummy.rotation.set(rand() * 3, rand() * 3, rand() * 3);
      dummy.scale.set(sx, sy, sz);
      dummy.updateMatrix();
      rubbleMatrices.push(dummy.matrix.clone());
    }
    const rubbleMesh = new THREE.InstancedMesh(rubbleGeo, rubbleMat, rubbleMatrices.length);
    for (let i = 0; i < rubbleMatrices.length; i++) {
      rubbleMesh.setMatrixAt(i, rubbleMatrices[i]);
    }
    rubbleMesh.instanceMatrix.needsUpdate = true;
    rubbleMesh.receiveShadow = true;
    this.rubbleMesh = rubbleMesh;
    this.scene.add(rubbleMesh);
  }

  applyGraphicsSettings(s) {
    if (this.grassMesh) {
      if (s.foliage === 'off') {
        this.grassMesh.visible = false;
      } else {
        this.grassMesh.visible = true;
        this.grassMesh.count = s.foliage === 'half'
          ? Math.floor(this.grassMaxCount * 0.5)
          : this.grassMaxCount;
      }
    }
    if (this.rubbleMesh) {
      this.rubbleMesh.visible = s.foliage !== 'off';
    }
    if (this.shieldCurtain) {
      this.shieldCurtain.visible = s.atmosphereShaders !== false;
    }
    const showSpores = s.particles !== 'off';
    for (const sys of this.sporeSystems) {
      sys.points.visible = showSpores;
    }
  }

  isPointBlocked(x, z, radius = 0.25) {
    if (Math.abs(x) > this.worldHalfSize || Math.abs(z) > this.worldHalfSize) return true;
    for (const obs of this.circleObstacles) {
      const dx = x - obs.x;
      const dz = z - obs.z;
      const r = obs.radius + radius;
      if (dx * dx + dz * dz < r * r) return true;
    }
    for (const b of this.boxObstacles) {
      const cx = THREE.MathUtils.clamp(x, b.cx - b.halfW, b.cx + b.halfW);
      const cz = THREE.MathUtils.clamp(z, b.cz - b.halfD, b.cz + b.halfD);
      const dx = x - cx;
      const dz = z - cz;
      if (dx * dx + dz * dz < radius * radius) return true;
    }
    return false;
  }

  resolveObstacles(pos, entityRadius = 0.55) {
    pos.x = THREE.MathUtils.clamp(pos.x, -this.worldHalfSize, this.worldHalfSize);
    pos.z = THREE.MathUtils.clamp(pos.z, -this.worldHalfSize, this.worldHalfSize);

    for (const obs of this.circleObstacles) {
      const dx = pos.x - obs.x;
      const dz = pos.z - obs.z;
      const minDist = obs.radius + entityRadius;
      const distSq = dx * dx + dz * dz;
      if (distSq < minDist * minDist && distSq > 0.0001) {
        const dist = Math.sqrt(distSq);
        const push = minDist - dist;
        pos.x += (dx / dist) * push;
        pos.z += (dz / dist) * push;
      }
    }

    for (const b of this.boxObstacles) {
      const closestX = THREE.MathUtils.clamp(pos.x, b.cx - b.halfW, b.cx + b.halfW);
      const closestZ = THREE.MathUtils.clamp(pos.z, b.cz - b.halfD, b.cz + b.halfD);
      const dx = pos.x - closestX;
      const dz = pos.z - closestZ;
      const distSq = dx * dx + dz * dz;

      if (distSq < entityRadius * entityRadius) {
        if (distSq > 0.0001) {
          const dist = Math.sqrt(distSq);
          const push = entityRadius - dist;
          pos.x += (dx / dist) * push;
          pos.z += (dz / dist) * push;
        } else {
          const penX = b.halfW - Math.abs(pos.x - b.cx);
          const penZ = b.halfD - Math.abs(pos.z - b.cz);
          if (penX < penZ) {
            pos.x = b.cx + Math.sign(pos.x - b.cx || 1) * (b.halfW + entityRadius);
          } else {
            pos.z = b.cz + Math.sign(pos.z - b.cz || 1) * (b.halfD + entityRadius);
          }
        }
      }
    }
  }

  update(dt, elapsed) {
    if (this.safeRing) {
      this.safeRing.material.opacity = 0.42 + Math.sin(elapsed * 2.2) * 0.16;
    }

    if (this.shieldMat) {
      this.shieldMat.uniforms.uTime.value = elapsed;
    }

    if (this.grassMat) {
      this.grassMat.uniforms.uTime.value = elapsed;
      if (this.scene.fog) {
        this.grassMat.uniforms.uFogColor.value.copy(this.scene.fog.color);
        this.grassMat.uniforms.uFogDensity.value = this.scene.fog.density;
      }
    }

    if (this.forgeLight) {
      this.forgeLight.intensity = 10.5 + Math.sin(elapsed * 11.0) * 1.4 + Math.cos(elapsed * 17.3) * 0.8;
    }

    for (const m of this.radPoolMats) {
      m.uniforms.uTime.value = elapsed;
    }

    for (const p of this.animatedProps) {
      if (p.type === 'spinBob') {
        p.mesh.rotation.y = elapsed * 1.1;
        p.mesh.position.y = p.baseY + Math.sin(elapsed * 2.2) * 0.22;
      } else if (p.type === 'gyro') {
        p.mesh.rotation.x = elapsed * 0.9;
        p.mesh.rotation.y = elapsed * 0.6;
      } else if (p.type === 'gyroRev') {
        p.mesh.rotation.x = -elapsed * 0.55;
        p.mesh.rotation.z = elapsed * 0.78;
      } else if (p.type === 'radar') {
        p.mesh.rotation.y = elapsed * 0.7;
      }
    }

    for (let i = 0; i < this.radLights.length; i++) {
      this.radLights[i].intensity = 9.5 + Math.sin(elapsed * 3.4 + i) * 2.2;
      this.radRings[i].material.opacity = 0.38 + Math.sin(elapsed * 2.4 + i) * 0.14;
    }

    for (const sys of this.sporeSystems) {
      const attr = sys.points.geometry.attributes.position;
      for (let i = 0; i < sys.seeds.length; i++) {
        let y = attr.getY(i) + sys.seeds[i].speed * dt;
        if (y > sys.seeds[i].baseY + 5.8) y = sys.seeds[i].baseY + 0.15;
        attr.setY(i, y);
      }
      attr.needsUpdate = true;
    }
  }
}
