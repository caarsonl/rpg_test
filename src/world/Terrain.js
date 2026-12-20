import * as THREE from 'three';
import {
  createGroundPbr,
  createPlazaPbr,
  createConcretePbr,
  createCorrugatedMetalPbr,
  createWoodPbr,
  createSoftGlowTexture,
  createNuclearSignTexture,
  createToxicMistTexture,
  createHazardStripeTexture,
} from '../graphics/PbrTextures.js?v=5.2';
import { StaticBatcher } from '../graphics/GeometryMerge.js?v=5.1';
import { ZONES, WAYPOINTS, WORLD_RADIUS, RAID_RIFTS } from '../data/GameData.js?v=5.1';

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
  uniform float uRadius;
  varying vec2 vUv;
  varying vec3 vPos;

  void main() {
    // Open archway cutouts at North, South, East, West gates
    float r = uRadius;
    float gateN = smoothstep(2.6, 4.8, length(vPos.xz - vec2(0.0, -r)));
    float gateS = smoothstep(2.6, 4.8, length(vPos.xz - vec2(0.0, r)));
    float gateE = smoothstep(2.6, 4.8, length(vPos.xz - vec2(r, 0.0)));
    float gateW = smoothstep(2.6, 4.8, length(vPos.xz - vec2(-r, 0.0)));
    float gateMask = gateN * gateS * gateE * gateW;

    float vFade = 1.0 - smoothstep(0.05, 1.0, vUv.y);
    float baseGlow = exp(-vUv.y * 5.0);
    float scan = pow(sin(vUv.y * 12.0 - uTime * 2.4) * 0.5 + 0.5, 4.0);
    float grid = step(0.92, fract(vUv.x * 56.0)) * 0.35 + step(0.90, fract(vUv.y * 8.0)) * 0.35;

    vec3 col = vec3(0.32, 1.0, 0.92);
    float alpha = (baseGlow * 0.32 + scan * 0.14 + grid * 0.22) * vFade * gateMask;
    alpha *= 0.85 + 0.15 * sin(uTime * 2.2);
    if (alpha < 0.01) discard;
    gl_FragColor = vec4(col * (1.25 + scan * 0.55), clamp(alpha, 0.0, 0.46));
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

    float swirl = noise(c * 4.2 + vec2(cos(uTime * 0.5), sin(uTime * 0.4)) * 1.2);
    float caustic = noise(c * 7.5 - vec2(uTime * 0.35, -uTime * 0.28) + swirl * 1.6);
    float rings = sin(r * 15.0 - uTime * 2.6 + swirl * 4.0) * 0.5 + 0.5;
    float rim = smoothstep(0.68, 0.96, r) * (1.0 - smoothstep(0.95, 1.0, r));

    vec3 deep = vec3(0.10, 0.44, 0.10);
    vec3 bright = vec3(0.72, 1.55, 0.22);
    vec3 hot = vec3(1.25, 1.95, 0.48);

    vec3 col = mix(deep, bright, smoothstep(0.25, 0.8, caustic * 0.7 + rings * 0.35));
    col = mix(col, hot, pow(caustic * rings, 2.2) + rim * 0.58);

    float edgeFade = 1.0 - smoothstep(0.84, 1.0, r);
    gl_FragColor = vec4(col, edgeFade * 0.9);
  }
`;

const GRASS_VERT = `
  uniform float uTime;
  attribute vec3 aColor;
  varying vec3 vColor;
  varying float vHeight;
  varying float vFogDepth;

  void main() {
    vColor = aColor;
    vHeight = clamp(position.y / 0.9, 0.0, 1.0);

    vec3 pos = position;
    vec4 worldBase = instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0);
    float wind = sin(uTime * 2.1 + worldBase.x * 0.14 + worldBase.z * 0.12) * 0.2
               + cos(uTime * 3.4 + worldBase.x * 0.3) * 0.07;
    pos.x += wind * vHeight * vHeight;
    pos.z += wind * 0.5 * vHeight * vHeight;

    vec4 mvPos = viewMatrix * instanceMatrix * vec4(pos, 1.0);
    vFogDepth = -mvPos.z;
    gl_Position = projectionMatrix * mvPos;
  }
`;

const GRASS_FRAG = `
  uniform vec3 uFogColor;
  uniform float uFogDensity;
  varying vec3 vColor;
  varying float vHeight;
  varying float vFogDepth;

  void main() {
    vec3 col = mix(vColor * 0.54, vColor * 1.28, vHeight);
    float fogFactor = 1.0 - exp(-uFogDensity * uFogDensity * vFogDepth * vFogDepth);
    col = mix(col, uFogColor, clamp(fogFactor, 0.0, 1.0));
    gl_FragColor = vec4(col, 1.0);
  }
`;

export class Terrain {
  constructor(scene) {
    this.scene = scene;
    this.worldRadius = WORLD_RADIUS; // 260 (~540x540 playable area)
    this.safeCenter = new THREE.Vector3(0, 0, 0);
    this.safeRadius = 24;
    this.safeZones = [
      { id: 'sanctuary', x: 0, z: 0, radius: 24 },
      { id: 'bunker_09', x: -16, z: -138, radius: 22 },
    ];

    // 8 Major Radioactive Fallout Hotspots across the 10x world
    this.radZones = [
      { x: 108, z: -68, radius: 22, maxRate: 22 },   // Isotope Crater Lake
      { x: -108, z: -92, radius: 21, maxRate: 21 },  // Toxic Mire Bog
      { x: 145, z: -158, radius: 28, maxRate: 30 },  // Meltdown Reactor Core
      { x: 122, z: -178, radius: 16, maxRate: 22 },  // Cooling Tower Spill
      { x: 58, z: 54, radius: 13, maxRate: 14 },     // Outskirts Spill
      { x: -82, z: 58, radius: 15, maxRate: 16 },    // Highway Tanker Leak
      { x: 26, z: 162, radius: 18, maxRate: 18 },    // Crashed Reactor Pod South
      { x: 0, z: -212, radius: 22, maxRate: 20 },    // Caldera Core Vent
    ];

    this.circleObstacles = [];
    this.boxObstacles = [];
    this.mapBuildings = [];
    this.animatedProps = [];
    this.shieldCurtains = [];
    this.shieldMats = [];
    this.radPoolMats = [];
    this.sporeSystems = [];
    this.waypointVisuals = new Map();
    this.coolingPlumes = [];
    this.toxicMists = [];
    this.godRays = [];
    this.radArcs = [];
    this.riftPortals = [];
    this.riftArenaCenter = new THREE.Vector3(0, 0, 340);
    this.riftArenaRadius = 26;
    this.grassMat = null;

    this.concretePbr = createConcretePbr();
    this.rustMetalPbr = createCorrugatedMetalPbr('#874e38');
    this.steelMetalPbr = createCorrugatedMetalPbr('#4c5c63');
    this.tealMetalPbr = createCorrugatedMetalPbr('#38666e');
    this.woodPbr = createWoodPbr();

    this.staticRoot = new THREE.Group();

    this._buildTerrain();
    this._buildSafeSanctuary();
    this._buildBunker09Outpost();
    this._buildMeltdownReactorComplex();
    this._buildRadiationZones();
    this._buildCityRuinsAndHighway();
    this._buildAshWastesSouth();
    this._buildBossCaldera();
    this._buildOutskirtsAndFissures();
    this._buildWaypointBeacons();
    this._buildRadioactiveAtmosphereAndRifts();
    this._buildInstancedFoliageAndRubble();

    const staticBatcher = new StaticBatcher();
    staticBatcher.addGroup(this.staticRoot);
    staticBatcher.buildInto(this.scene);
  }

  getHeight(x, z) {
    // Dedicated flat enclosed Instanced Raid Rift Arena at (0, 340)
    if (z > 290) return 0;

    const dSanctuary = Math.hypot(x, z);
    const dBunker = Math.hypot(x + 16, z + 138);
    const dCaldera = Math.hypot(x, z + 212);

    // Match exact walkable stone slab top heights (+float margin so perimeter walls sit flush)
    if (dSanctuary <= 24.6 || dBunker <= 22.6) {
      return 0.22;
    }
    if (dCaldera <= 28.6) {
      return 0.35;
    }

    const flatSanctuary = THREE.MathUtils.smoothstep(dSanctuary, 27.5, 42);
    const flatBunker = THREE.MathUtils.smoothstep(dBunker, 25.5, 40);
    const flatCaldera = THREE.MathUtils.smoothstep(dCaldera, 32.5, 48);
    const flatRuins = THREE.MathUtils.smoothstep(Math.hypot(x + 98, z - 28), 22, 38);
    const flatReactor = THREE.MathUtils.smoothstep(Math.hypot(x - 145, z + 158), 26, 44);
    const flatAshSouth = THREE.MathUtils.smoothstep(Math.hypot(x - 14, z - 145), 22, 36);

    const flatMask = flatSanctuary * flatBunker * flatCaldera * flatRuins * flatReactor * flatAshSouth;
    const townFlatMask = flatSanctuary * flatBunker * flatCaldera;

    const rolling =
      (Math.sin(x * 0.022) * Math.cos(z * 0.021) * 4.2 +
        Math.sin(x * 0.06 + z * 0.055) * 1.15 +
        Math.cos(x * 0.11 - z * 0.09) * 0.35) *
      flatMask;

    const northRidge = THREE.MathUtils.smoothstep(-z, 130, 210) * 3.8 * flatMask;

    // Sunken radioactive craters (suppressed inside flat safe plazas & Caldera arena)
    let crater = 0;
    for (const rz of this.radZones) {
      const d = Math.hypot(x - rz.x, z - rz.z);
      if (d < rz.radius * 1.25) {
        crater -= 2.1 * Math.cos((d / (rz.radius * 1.25)) * (Math.PI / 2)) * townFlatMask;
      }
    }

    return rolling + northRidge + crater;
  }

  _getTerrainMeshHeight(x, z) {
    // Depress the dirt PlaneGeometry strictly underneath the elevated stone slabs
    // so there is zero coplanar Z-fighting and no triangle pokes through plazas/caldera floor.
    const dSanctuary = Math.hypot(x, z);
    const dBunker = Math.hypot(x + 16, z + 138);
    const dCaldera = Math.hypot(x, z + 212);
    if (dSanctuary <= 24.5 || dBunker <= 22.5 || dCaldera <= 28.5) {
      return -0.18;
    }
    return this.getHeight(x, z);
  }

  isInSafeZone(pos) {
    for (const sz of this.safeZones) {
      const dx = pos.x - sz.x;
      const dz = pos.z - sz.z;
      if (dx * dx + dz * dz <= sz.radius * sz.radius) return true;
    }
    return false;
  }

  getZoneAt(pos) {
    for (const z of ZONES) {
      const d = Math.hypot(pos.x - z.x, pos.z - z.z);
      if (d <= z.radius) return z;
    }
    return {
      id: 'wasteland',
      name: 'FALLOUT WASTES',
      subtitle: 'Irradiated Open Basin · Watch Your Geiger Counter',
      safe: false,
      levelRange: 'Lv. 2–6',
      color: '#d4e878',
      baseRad: 1.8,
    };
  }

  getRadiationRate(pos, stormActive = false) {
    if (pos.z > 290 || this.isInSafeZone(pos)) return 0;
    let total = 0;
    for (const rz of this.radZones) {
      const d = Math.hypot(pos.x - rz.x, pos.z - rz.z);
      if (d < rz.radius) {
        const t = 1 - d / rz.radius;
        total += rz.maxRate * (0.28 + 0.72 * t * t);
      }
    }
    const zone = this.getZoneAt(pos);
    total += zone.baseRad || 1.5;
    if (stormActive) total += 7.5;
    return total;
  }

  _addCircleObstacle(x, z, r) {
    this.circleObstacles.push({ x, z, r });
  }

  _addBoxObstacle(x, z, hx, hz, mapColor = null, rotY = 0) {
    const cos = Math.cos(rotY);
    const sin = Math.sin(rotY);
    this.boxObstacles.push({ x, z, hx, hz, rotY, cos, sin });
    if (mapColor) {
      const aabbW = (hx * Math.abs(cos) + hz * Math.abs(sin)) * 2;
      const aabbD = (hx * Math.abs(sin) + hz * Math.abs(cos)) * 2;
      this.mapBuildings.push({ x, z, w: aabbW, d: aabbD, color: mapColor });
    }
  }

  _buildTerrain() {
    const size = 560;
    const segs = 112;
    const geo = new THREE.PlaneGeometry(size, size, segs, segs);
    geo.rotateX(-Math.PI / 2);

    const pos = geo.attributes.position;
    const colors = [];
    const col = new THREE.Color();
    const sandCol = new THREE.Color(0x9a926a);
    const ashCol = new THREE.Color(0x767861);
    const ridgeCol = new THREE.Color(0xb2a67a);
    const toxicCol = new THREE.Color(0x6c9d36);
    const acidCol = new THREE.Color(0xa6dd40);
    const ruinsCol = new THREE.Color(0x6b7069);
    const calderaCol = new THREE.Color(0x6c5182);
    const roadCol = new THREE.Color(0x5b5f56);
    const roadEdgeCol = new THREE.Color(0x7d765c);

    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const z = pos.getZ(i);
      const y = this.getHeight(x, z);
      pos.setY(i, this._getTerrainMeshHeight(x, z));

      const n = Math.sin(x * 0.045) * Math.cos(z * 0.045) * 0.5 + 0.5;
      const n2 = Math.sin(x * 0.11 - z * 0.08) * 0.5 + 0.5;
      col.copy(sandCol).lerp(ashCol, n * 0.52);
      // Subtle sun-baked ridge highlights for depth perception
      if (y > 1.2) col.lerp(ridgeCol, Math.min(0.42, (y - 1.2) * 0.11));
      else if (y < -0.5) col.multiplyScalar(0.90);
      col.offsetHSL(0, 0, (n2 - 0.5) * 0.04);

      // Dirt roads radiating from Sanctuary with weathered gravel shoulders
      const nsDist = Math.abs(x + z * 0.08);
      const ewDist = Math.abs(z - x * 0.22);
      const inNS = nsDist < 7.2 && Math.abs(z) > 22 && Math.abs(z) < 168;
      const inEW = ewDist < 7.2 && Math.abs(x) > 22 && Math.abs(x) < 122;
      if (inNS || inEW) {
        const rd = Math.min(inNS ? nsDist : 99, inEW ? ewDist : 99);
        if (rd < 4.5) col.lerp(roadCol, 0.62);
        else col.lerp(roadEdgeCol, 0.45 * (1 - (rd - 4.5) / 2.7));
      }

      // Ruins slate tint
      const dRuins = Math.hypot(x + 98, z - 28);
      if (dRuins < 66) col.lerp(ruinsCol, (1 - dRuins / 66) * 0.68);

      // Northern Caldera purple-ash tint
      const dCaldera = Math.hypot(x, z + 212);
      if (dCaldera < 58) col.lerp(calderaCol, (1 - dCaldera / 58) * 0.74);

      // Meltdown complex scorched acid ground
      const dReactor = Math.hypot(x - 145, z + 158);
      if (dReactor < 70) col.lerp(toxicCol, (1 - dReactor / 70) * 0.74);

      // Radioactive hotspot ground discoloration
      for (const rz of this.radZones) {
        const d = Math.hypot(x - rz.x, z - rz.z);
        if (d < rz.radius * 1.38) {
          const w = 1 - d / (rz.radius * 1.38);
          col.lerp(w > 0.52 ? acidCol : toxicCol, w * 0.86);
        }
      }

      colors.push(col.r, col.g, col.b);
    }

    geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
    geo.computeVertexNormals();

    const groundPbr = createGroundPbr();
    const mat = new THREE.MeshStandardMaterial({
      map: groundPbr.map,
      normalMap: groundPbr.normalMap,
      normalScale: new THREE.Vector2(1.15, 1.15),
      roughnessMap: groundPbr.roughnessMap,
      vertexColors: true,
      roughness: 0.92,
      metalness: 0.05,
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.receiveShadow = true;
    this.scene.add(mesh);
  }

  _buildTownBuilding({ x, z, w, h, d, wallMat, roofColor, accentColor, rotY = 0, isForge = false }) {
    const y = this.getHeight(x, z);
    const g = new THREE.Group();
    g.position.set(x, y, z);
    g.rotation.y = rotY;

    const plinth = new THREE.Mesh(
      new THREE.BoxGeometry(w + 0.5, 0.45, d + 0.5),
      new THREE.MeshStandardMaterial({
        map: this.concretePbr.map,
        normalMap: this.concretePbr.normalMap,
        roughnessMap: this.concretePbr.roughnessMap,
        color: 0x626b69,
        roughness: 0.88,
      }),
    );
    plinth.position.y = 0.22;
    plinth.receiveShadow = true;
    g.add(plinth);

    const body = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), wallMat);
    body.position.y = h / 2 + 0.35;
    body.castShadow = true;
    body.receiveShadow = true;
    g.add(body);

    const roof = new THREE.Mesh(
      new THREE.BoxGeometry(w + 1.0, 0.42, d + 1.0),
      new THREE.MeshStandardMaterial({
        map: this.steelMetalPbr.map,
        normalMap: this.steelMetalPbr.normalMap,
        roughnessMap: this.steelMetalPbr.roughnessMap,
        color: roofColor,
        metalness: 0.42,
        roughness: 0.52,
      }),
    );
    roof.position.y = h + 0.56;
    roof.rotation.x = 0.05;
    roof.castShadow = true;
    g.add(roof);

    const winMat = new THREE.MeshStandardMaterial({
      color: accentColor,
      emissive: accentColor,
      emissiveIntensity: 2.0,
    });
    const win = new THREE.Mesh(new THREE.BoxGeometry(w * 0.56, 1.0, 0.16), winMat);
    win.position.set(0, h * 0.62 + 0.2, d / 2 + 0.04);
    g.add(win);

    if (isForge) {
      const stack = new THREE.Mesh(
        new THREE.CylinderGeometry(0.45, 0.62, 3.4, 8),
        new THREE.MeshStandardMaterial({ color: 0x454c4f, metalness: 0.55, roughness: 0.45 }),
      );
      stack.position.set(w * 0.28, h + 1.9, -d * 0.2);
      g.add(stack);

      const hearth = new THREE.Mesh(
        new THREE.BoxGeometry(1.5, 1.3, 0.25),
        new THREE.MeshStandardMaterial({ color: 0xff8a30, emissive: 0xff5a18, emissiveIntensity: 3.0 }),
      );
      hearth.position.set(0, 1.0, d / 2 + 0.08);
      g.add(hearth);
    }

    this.staticRoot.add(g);
    this._addBoxObstacle(x, z, w * 0.5 + 0.15, d * 0.5 + 0.15, '#7ba49c', rotY);
  }

  _buildSafePerimeter(cx, cz, radius, hasSouthGate = true) {
    const plazaPbr = createPlazaPbr();
    const plaza = new THREE.Mesh(
      new THREE.CylinderGeometry(radius, radius + 0.5, 0.32, 36),
      new THREE.MeshStandardMaterial({
        map: plazaPbr.map,
        normalMap: plazaPbr.normalMap,
        normalScale: new THREE.Vector2(0.45, 0.45),
        roughnessMap: plazaPbr.roughnessMap,
        color: 0xaabdb6,
        roughness: 0.90,
        metalness: 0.05,
      }),
    );
    // Cylinder height=0.32 -> top face sits exactly at y=0.22 matching getHeight()
    const baseY = 0;
    plaza.position.set(cx, baseY + 0.06, cz);
    plaza.receiveShadow = true;
    this.scene.add(plaza);

    const ringGlowMat = new THREE.MeshBasicMaterial({
      color: new THREE.Color(0.55, 1.8, 1.65),
      transparent: true,
      opacity: 0.58,
      side: THREE.DoubleSide,
    });
    const outerRing = new THREE.Mesh(new THREE.RingGeometry(radius - 0.65, radius, 48), ringGlowMat);
    outerRing.rotation.x = -Math.PI / 2;
    outerRing.position.set(cx, baseY + 0.255, cz);
    this.scene.add(outerRing);

    // Translucent perimeter energy shield with open gate archways
    const shieldMat = new THREE.ShaderMaterial({
      uniforms: { uTime: { value: 0 }, uRadius: { value: radius } },
      vertexShader: SHIELD_DOME_VERT,
      fragmentShader: SHIELD_DOME_FRAG,
      transparent: true,
      side: THREE.FrontSide,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const shieldCurtain = new THREE.Mesh(
      new THREE.CylinderGeometry(radius, radius, 9.5, 44, 1, true),
      shieldMat,
    );
    shieldCurtain.position.set(cx, baseY + 4.8, cz);
    this.scene.add(shieldCurtain);
    this.shieldCurtains.push(shieldCurtain);
    this.shieldMats.push(shieldMat);

    // Perimeter fortified concrete walls with 4 cardinal gateways
    const wallMat = new THREE.MeshStandardMaterial({
      map: this.concretePbr.map,
      normalMap: this.concretePbr.normalMap,
      roughnessMap: this.concretePbr.roughnessMap,
      color: 0x7b857f,
      roughness: 0.84,
      metalness: 0.14,
    });
    const pillarMat = new THREE.MeshStandardMaterial({ color: 0x3b4a4a, metalness: 0.5, roughness: 0.45 });
    const glowMat = new THREE.MeshStandardMaterial({ color: 0x68fff0, emissive: 0x4ef5e2, emissiveIntensity: 2.2 });

    const segments = 20;
    for (let i = 0; i < segments; i++) {
      const a = (i / segments) * Math.PI * 2;
      const wx = cx + Math.sin(a) * radius;
      const wz = cz + Math.cos(a) * radius;
      // Leave open gateways at N, S, E, W
      const isN = Math.abs(wx - cx) < 4.5 && wz < cz - radius + 5;
      const isS = hasSouthGate && Math.abs(wx - cx) < 4.5 && wz > cz + radius - 5;
      const isE = Math.abs(wz - cz) < 4.5 && wx > cx + radius - 5;
      const isW = Math.abs(wz - cz) < 4.5 && wx < cx - radius + 5;
      if (isN || isS || isE || isW) continue;

      const wy = this.getHeight(wx, wz);
      const wall = new THREE.Mesh(new THREE.BoxGeometry(6.8, 2.7, 1.3), wallMat);
      wall.position.set(wx, wy + 1.35, wz);
      wall.rotation.y = a;
      wall.castShadow = true;
      wall.receiveShadow = true;
      this.staticRoot.add(wall);

      // Exact OBB collider matching wall dimensions (6.8 × 1.3)
      this._addBoxObstacle(wx, wz, 3.4, 0.65, null, a);
    }

    // Glowing archway gates at N, S, E, W (with solid post colliders)
    const gates = [
      { x: cx, z: cz - radius, rotY: 0 },
      { x: cx + radius, z: cz, rotY: Math.PI / 2 },
      { x: cx - radius, z: cz, rotY: Math.PI / 2 },
    ];
    if (hasSouthGate) gates.push({ x: cx, z: cz + radius, rotY: 0 });
    for (const g of gates) {
      const gy = this.getHeight(g.x, g.z);
      const arch = new THREE.Group();
      arch.position.set(g.x, gy, g.z);
      arch.rotation.y = g.rotY;
      const gCos = Math.cos(g.rotY);
      const gSin = Math.sin(g.rotY);
      for (const sx of [-3.6, 3.6]) {
        const post = new THREE.Mesh(new THREE.BoxGeometry(1.1, 5.2, 1.1), pillarMat);
        post.position.set(sx, 2.6, 0);
        post.castShadow = true;
        arch.add(post);
        // Transform local post offset (sx, 0) into world space
        this._addBoxObstacle(g.x + sx * gCos, g.z - sx * gSin, 0.55, 0.55, null, g.rotY);
      }
      const beam = new THREE.Mesh(new THREE.BoxGeometry(8.5, 0.75, 1.25), pillarMat);
      beam.position.set(0, 5.2, 0);
      arch.add(beam);
      const strip = new THREE.Mesh(new THREE.BoxGeometry(7.2, 0.24, 1.32), glowMat);
      strip.position.set(0, 4.95, 0);
      arch.add(strip);
      this.staticRoot.add(arch);
    }
  }

  _buildSafeSanctuary() {
    this._buildSafePerimeter(0, 0, this.safeRadius, true);

    // Central Aegis Shield Pylon
    const pylonGroup = new THREE.Group();
    const darkMetal = new THREE.MeshStandardMaterial({ color: 0x4b5c61, metalness: 0.28, roughness: 0.48 });
    const crystalMat = new THREE.MeshStandardMaterial({
      color: 0x80fff2,
      emissive: 0x4ef0dc,
      emissiveIntensity: 2.6,
      roughness: 0.14,
    });
    const base = new THREE.Mesh(new THREE.CylinderGeometry(2.6, 3.2, 1.3, 10), darkMetal);
    base.position.y = 0.75;
    base.castShadow = true;
    pylonGroup.add(base);
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
      const fin = new THREE.Mesh(new THREE.BoxGeometry(0.46, 7.6, 1.2), darkMetal);
      fin.position.set(Math.cos(a) * 1.45, 4.2, Math.sin(a) * 1.45);
      fin.rotation.y = -a;
      fin.rotation.z = -0.1;
      fin.castShadow = true;
      pylonGroup.add(fin);
    }
    this.staticRoot.add(pylonGroup);

    const core = new THREE.Mesh(new THREE.OctahedronGeometry(1.4, 0), crystalMat);
    core.position.set(0, 7.8, 0);
    this.scene.add(core);
    this.animatedProps.push({ mesh: core, baseY: 7.8, speed: 1.9 });
    this._addCircleObstacle(0, 0, 3.2);

    // Town Buildings (balanced albedo & metalness so shadow faces look crisp on BOTH LOW and HIGH/ULTRA)
    const wardenMat = new THREE.MeshStandardMaterial({ map: this.concretePbr.map, normalMap: this.concretePbr.normalMap, normalScale: new THREE.Vector2(0.55, 0.55), roughnessMap: this.concretePbr.roughnessMap, color: 0x8a989e, roughness: 0.84 });
    const forgeMat = new THREE.MeshStandardMaterial({ map: this.rustMetalPbr.map, normalMap: this.rustMetalPbr.normalMap, normalScale: new THREE.Vector2(0.55, 0.55), roughnessMap: this.rustMetalPbr.roughnessMap, color: 0x9e7a66, roughness: 0.72, metalness: 0.18 });
    const medMat = new THREE.MeshStandardMaterial({ map: this.concretePbr.map, normalMap: this.concretePbr.normalMap, normalScale: new THREE.Vector2(0.45, 0.45), roughnessMap: this.concretePbr.roughnessMap, color: 0xd4e4e2, roughness: 0.62 });

    this._buildTownBuilding({ x: -11.5, z: -12.5, w: 7.6, h: 4.5, d: 5.5, wallMat: wardenMat, roofColor: 0x526670, accentColor: 0xffd56e, rotY: 0.25 });
    this._buildTownBuilding({ x: 11.5, z: -12.0, w: 8.2, h: 4.7, d: 5.8, wallMat: forgeMat, roofColor: 0x946248, accentColor: 0xff8a30, rotY: -0.25, isForge: true });
    this._buildTownBuilding({ x: -14.2, z: 5.2, w: 6.4, h: 4.0, d: 5.4, wallMat: medMat, roofColor: 0x589198, accentColor: 0x72fff0, rotY: 0.14 });
    this._buildTownBuilding({ x: 14.0, z: 6.0, w: 6.2, h: 3.6, d: 5.0, wallMat: new THREE.MeshStandardMaterial({ map: this.woodPbr.map, normalMap: this.woodPbr.normalMap, normalScale: new THREE.Vector2(0.45, 0.45), roughnessMap: this.woodPbr.roughnessMap, color: 0xab8b6b, roughness: 0.88 }), roofColor: 0x3e947c, accentColor: 0xffe475, rotY: -0.2 });
  }

  _buildBunker09Outpost() {
    const cx = -16;
    const cz = -138;
    this._buildSafePerimeter(cx, cz, 22, true);

    const bunkerMat = new THREE.MeshStandardMaterial({
      map: this.concretePbr.map,
      normalMap: this.concretePbr.normalMap,
      roughnessMap: this.concretePbr.roughnessMap,
      color: 0x6b7672,
      roughness: 0.82,
      metalness: 0.18,
    });
    this._buildTownBuilding({ x: cx - 7, z: cz - 8, w: 9.5, h: 4.6, d: 6.2, wallMat: bunkerMat, roofColor: 0x415452, accentColor: 0x68fff0, rotY: 0.12 });
    this._buildTownBuilding({ x: cx + 9, z: cz - 6, w: 6.4, h: 3.8, d: 5.2, wallMat: new THREE.MeshStandardMaterial({ map: this.tealMetalPbr.map, normalMap: this.tealMetalPbr.normalMap, roughnessMap: this.tealMetalPbr.roughnessMap, color: 0x528084, roughness: 0.62, metalness: 0.38 }), roofColor: 0x38585b, accentColor: 0xffd56e, rotY: -0.2 });
  }

  _buildMeltdownReactorComplex() {
    // Iconic Nuclear Meltdown Complex with 3 towering hyperbolic cooling towers + cracked reactor core!
    const concreteMat = new THREE.MeshStandardMaterial({
      map: this.concretePbr.map,
      normalMap: this.concretePbr.normalMap,
      roughnessMap: this.concretePbr.roughnessMap,
      color: 0x8a8f80,
      roughness: 0.86,
      metalness: 0.08,
    });
    const hazardMat = new THREE.MeshStandardMaterial({
      map: createHazardStripeTexture(),
      roughness: 0.58,
      metalness: 0.22,
    });
    const coreGlowMat = new THREE.MeshStandardMaterial({
      color: 0xaaff44,
      emissive: 0x78ff24,
      emissiveIntensity: 3.2,
    });

    // Hyperbolic cooling tower profile via LatheGeometry
    const pts = [];
    for (let i = 0; i <= 10; i++) {
      const t = i / 10;
      const y = t * 32;
      // Waist narrows at t=0.72 then flares slightly at top
      const r = 11.5 - Math.sin(t * Math.PI * 0.78) * 4.4 + (t > 0.72 ? (t - 0.72) * 3.5 : 0);
      pts.push(new THREE.Vector2(r, y));
    }
    const towerGeo = new THREE.LatheGeometry(pts, 18);

    const towerCoords = [
      { x: 122, z: -176 },
      { x: 162, z: -182 },
      { x: 176, z: -146 },
    ];
    for (const tc of towerCoords) {
      const ty = this.getHeight(tc.x, tc.z);
      const tower = new THREE.Mesh(towerGeo, concreteMat);
      tower.position.set(tc.x, ty - 1.2, tc.z);
      tower.castShadow = true;
      tower.receiveShadow = true;
      this.staticRoot.add(tower);

      // Caution stripe ring around cooling tower base
      const band = new THREE.Mesh(new THREE.CylinderGeometry(11.3, 11.6, 1.4, 18, 1, true), hazardMat);
      band.position.set(tc.x, ty + 2.4, tc.z);
      this.staticRoot.add(band);

      // Glowing radioactive steam plume rising out of cooling tower chimney
      const plume = new THREE.Sprite(
        new THREE.SpriteMaterial({
          map: createSoftGlowTexture(),
          color: new THREE.Color(0.85, 1.65, 0.45),
          transparent: true,
          opacity: 0.58,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        }),
      );
      plume.position.set(tc.x, ty + 34.5, tc.z);
      plume.scale.set(22, 18, 1);
      this.scene.add(plume);
      this.coolingPlumes.push({ sprite: plume, baseY: ty + 34.5, phase: tc.x * 0.1 });

      this._addCircleObstacle(tc.x, tc.z, 11.2);
      this.mapBuildings.push({ x: tc.x, z: tc.z, w: 20, d: 20, color: '#9ea862' });
    }

    // Cracked Meltdown Reactor Dome Core at (145, -158)
    const rx = 145;
    const rz = -158;
    const ry = this.getHeight(rx, rz);
    const domeRing = new THREE.Mesh(new THREE.CylinderGeometry(10.5, 12, 4.5, 14, 1, true), concreteMat);
    domeRing.position.set(rx, ry + 1.8, rz);
    this.staticRoot.add(domeRing);

    // Add solid perimeter wall segments matching domeRing (leaving wide cardinal breaches for entry/exit)
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      if (i % 3 === 0) continue; // N, S, E, W doorway gaps
      const dx = rx + Math.cos(a) * 11.2;
      const dz = rz + Math.sin(a) * 11.2;
      this._addBoxObstacle(dx, dz, 0.75, 2.35, null, -a);
    }

    // Towering Cherenkov meltdown beam piercing the sky (landmark visible from afar!)
    const coreBeam = new THREE.Mesh(
      new THREE.CylinderGeometry(1.6, 3.2, 68, 12, 1, true),
      new THREE.MeshBasicMaterial({
        color: new THREE.Color(0.85, 1.9, 0.35),
        transparent: true,
        opacity: 0.32,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        side: THREE.DoubleSide,
      }),
    );
    coreBeam.position.set(rx, ry + 34, rz);
    this.scene.add(coreBeam);

    const coreCrystal = new THREE.Mesh(new THREE.OctahedronGeometry(2.6, 0), coreGlowMat);
    coreCrystal.position.set(rx, ry + 4.5, rz);
    this.scene.add(coreCrystal);
    this.animatedProps.push({ mesh: coreCrystal, baseY: ry + 4.5, speed: 2.3 });
    this._addCircleObstacle(rx, rz, 3.4);
  }

  _buildRadiationZones() {
    const glowTex = createSoftGlowTexture();
    const drumMat = new THREE.MeshStandardMaterial({ color: 0xc2b228, roughness: 0.55, metalness: 0.35 });
    const crystalMat = new THREE.MeshStandardMaterial({
      color: 0x9bff4a,
      emissive: 0x62e622,
      emissiveIntensity: 2.2,
      roughness: 0.25,
    });

    for (const rz of this.radZones) {
      const y = this.getHeight(rz.x, rz.z);
      const poolMat = new THREE.ShaderMaterial({
        uniforms: { uTime: { value: 0 } },
        vertexShader: RAD_POOL_VERT,
        fragmentShader: RAD_POOL_FRAG,
        transparent: true,
        depthWrite: false,
      });
      const pool = new THREE.Mesh(new THREE.CircleGeometry(rz.radius * 0.72, 28), poolMat);
      pool.rotation.x = -Math.PI / 2;
      pool.position.set(rz.x, y + 0.22, rz.z);
      this.scene.add(pool);
      this.radPoolMats.push(poolMat);

      // Glowing jagged crystals & tipped leaking drums around crater rim
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2 + rz.x * 0.05;
        const r = rz.radius * 0.65;
        const cx = rz.x + Math.cos(a) * r;
        const cz = rz.z + Math.sin(a) * r;
        const cy = this.getHeight(cx, cz);

        if (i % 2 === 0) {
          const spire = new THREE.Mesh(new THREE.ConeGeometry(0.9, 3.4, 5), crystalMat);
          spire.position.set(cx, cy + 1.5, cz);
          spire.rotation.z = (i - 2) * 0.14;
          this.staticRoot.add(spire);
          this._addCircleObstacle(cx, cz, 0.85);
        } else {
          const drum = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.5, 1.35, 8), drumMat);
          drum.position.set(cx, cy + 0.55, cz);
          drum.rotation.z = 1.25;
          drum.rotation.y = a;
          this.staticRoot.add(drum);
          this._addCircleObstacle(cx, cz, 0.55);
        }
      }

      // Rising radioactive spore motes
      const count = 24;
      const positions = new Float32Array(count * 3);
      const seeds = [];
      for (let i = 0; i < count; i++) {
        const ang = Math.random() * Math.PI * 2;
        const rad = Math.random() * rz.radius * 0.82;
        const px = rz.x + Math.cos(ang) * rad;
        const pz = rz.z + Math.sin(ang) * rad;
        const py = this.getHeight(px, pz) + 0.4 + Math.random() * 6.5;
        positions[i * 3] = px;
        positions[i * 3 + 1] = py;
        positions[i * 3 + 2] = pz;
        seeds.push({ baseX: px, baseZ: pz, baseY: this.getHeight(px, pz), speed: 0.8 + Math.random() * 1.1, phase: Math.random() * 6.28 });
      }
      const sGeo = new THREE.BufferGeometry();
      sGeo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
      const spores = new THREE.Points(
        sGeo,
        new THREE.PointsMaterial({
          map: glowTex,
          color: new THREE.Color(0.95, 1.85, 0.35),
          size: 0.72,
          transparent: true,
          opacity: 0.8,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        }),
      );
      this.scene.add(spores);
      this.sporeSystems.push({ points: spores, seeds });
    }
  }

  _buildCityRuinsAndHighway() {
    const concreteMat = new THREE.MeshStandardMaterial({ map: this.concretePbr.map, normalMap: this.concretePbr.normalMap, roughnessMap: this.concretePbr.roughnessMap, color: 0x85897f, roughness: 0.86, metalness: 0.08 });
    const darkSteelMat = new THREE.MeshStandardMaterial({ color: 0x525c63, metalness: 0.58, roughness: 0.45 });
    const rustMat = new THREE.MeshStandardMaterial({ map: this.rustMetalPbr.map, normalMap: this.rustMetalPbr.normalMap, roughnessMap: this.rustMetalPbr.roughnessMap, color: 0xaa5e46, metalness: 0.44, roughness: 0.60 });
    const tealMat = new THREE.MeshStandardMaterial({ map: this.tealMetalPbr.map, normalMap: this.tealMetalPbr.normalMap, roughnessMap: this.tealMetalPbr.roughnessMap, color: 0x4f848f, metalness: 0.44, roughness: 0.60 });

    // Long elevated broken highway viaduct running across Sunken Highway Ruins (-135..-65, z=32)
    const deckY = 7.2;
    for (const px of [-128, -108, -88, -68]) {
      const py = this.getHeight(px, 32);
      const pier = new THREE.Mesh(new THREE.BoxGeometry(2.4, deckY + 2.5, 5.4), concreteMat);
      pier.position.set(px, py + deckY * 0.5 - 0.8, 32);
      pier.castShadow = true;
      this.staticRoot.add(pier);
      this._addBoxObstacle(px, 32, 1.4, 2.9, '#757874');
    }
    const deck = new THREE.Mesh(new THREE.BoxGeometry(66, 1.3, 8.2), concreteMat);
    deck.position.set(-98, deckY, 32);
    deck.castShadow = true;
    deck.receiveShadow = true;
    this.staticRoot.add(deck);

    // Collapsed ramp section (solid lower-end blocker)
    const ramp = new THREE.Mesh(new THREE.BoxGeometry(16, 1.1, 7.6), concreteMat);
    ramp.position.set(-59, 3.6, 32);
    ramp.rotation.z = -0.42;
    this.staticRoot.add(ramp);
    this._addBoxObstacle(-55.5, 32, 4.2, 3.8, null);

    // Ruined concrete high-rises
    const ruins = [
      { x: -112, z: 6, w: 12, h: 16, d: 10 },
      { x: -134, z: 48, w: 13, h: 20, d: 11 },
      { x: -86, z: 64, w: 10, h: 13, d: 9 },
      { x: -124, z: -26, w: 11, h: 15, d: 10 },
      { x: -72, z: -12, w: 9, h: 11, d: 8 },
    ];
    for (const r of ruins) {
      const y = this.getHeight(r.x, r.z);
      const b = new THREE.Mesh(new THREE.BoxGeometry(r.w, r.h, r.d), concreteMat);
      b.position.set(r.x, y + r.h * 0.5 - 0.5, r.z);
      b.castShadow = true;
      b.receiveShadow = true;
      this.staticRoot.add(b);
      const cap = new THREE.Mesh(new THREE.BoxGeometry(r.w + 0.6, 0.5, r.d + 0.6), darkSteelMat);
      cap.position.set(r.x, y + r.h - 0.3, r.z);
      this.staticRoot.add(cap);
      this._addBoxObstacle(r.x, r.z, r.w * 0.5 + 0.15, r.d * 0.5 + 0.15, '#6b6f6a');
    }

    // Shipping container camps (exact rotated OBBs)
    const containers = [
      { x: -82, z: 12, rot: 0.25, mat: rustMat },
      { x: -92, z: 44, rot: -0.4, mat: tealMat },
      { x: 64, z: 22, rot: 0.65, mat: rustMat },
      { x: 88, z: 62, rot: -0.2, mat: tealMat },
    ];
    for (const c of containers) {
      const cy = this.getHeight(c.x, c.z);
      const box = new THREE.Mesh(new THREE.BoxGeometry(6.8, 3.0, 2.9), c.mat);
      box.position.set(c.x, cy + 1.4, c.z);
      box.rotation.y = c.rot;
      box.castShadow = true;
      this.staticRoot.add(box);
      this._addBoxObstacle(c.x, c.z, 3.4, 1.45, '#875743', c.rot);
    }
  }

  _buildAshWastesSouth() {
    // Crashed Orbital Satellite Array wreck at (14, 145)
    const cx = 14;
    const cz = 145;
    const cy = this.getHeight(cx, cz);
    const hullMat = new THREE.MeshStandardMaterial({ map: this.steelMetalPbr.map, normalMap: this.steelMetalPbr.normalMap, roughnessMap: this.steelMetalPbr.roughnessMap, color: 0x8e999e, metalness: 0.65, roughness: 0.38 });
    const panelMat = new THREE.MeshStandardMaterial({ color: 0x2c526b, metalness: 0.74, roughness: 0.25 });
    const glowMat = new THREE.MeshStandardMaterial({ color: 0xffa644, emissive: 0xff7722, emissiveIntensity: 2.2 });

    const dish = new THREE.Mesh(new THREE.CylinderGeometry(8.5, 2.2, 4.5, 16, 1, true), hullMat);
    dish.position.set(cx, cy + 3.2, cz);
    dish.rotation.z = 0.62;
    dish.rotation.x = 0.25;
    dish.castShadow = true;
    this.staticRoot.add(dish);

    const wing1 = new THREE.Mesh(new THREE.BoxGeometry(16, 0.35, 5.2), panelMat);
    wing1.position.set(cx + 12, cy + 2.2, cz + 4);
    wing1.rotation.z = -0.22;
    wing1.rotation.y = 0.3;
    this.staticRoot.add(wing1);
    this._addBoxObstacle(cx + 12, cz + 4, 8.0, 2.6, null, 0.3);

    const core = new THREE.Mesh(new THREE.SphereGeometry(1.6, 10, 10), glowMat);
    core.position.set(cx - 2, cy + 3.5, cz - 1);
    this.staticRoot.add(core);
    this._addCircleObstacle(cx, cz, 6.8);
    this.mapBuildings.push({ x: cx, z: cz, w: 14, d: 14, color: '#c4864b' });
  }

  _buildBossCaldera() {
    const cx = 0;
    const cz = -212;

    // Cylinder height=0.5 -> top face sits exactly at y=0.35 matching getHeight()
    const floor = new THREE.Mesh(
      new THREE.CylinderGeometry(28, 30, 0.5, 32),
      new THREE.MeshStandardMaterial({ map: this.concretePbr.map, normalMap: this.concretePbr.normalMap, roughnessMap: this.concretePbr.roughnessMap, color: 0x523f64, roughness: 0.82, metalness: 0.16 }),
    );
    floor.position.set(cx, 0.10, cz);
    floor.receiveShadow = true;
    this.scene.add(floor);

    const monolithMat = new THREE.MeshStandardMaterial({
      color: 0xb866ff,
      emissive: 0x7422bf,
      emissiveIntensity: 2.0,
      roughness: 0.20,
    });
    const ringCount = 14;
    for (let i = 0; i < ringCount; i++) {
      const a = (i / ringCount) * Math.PI * 2;
      if (Math.abs(Math.sin(a)) < 0.3 && Math.cos(a) > 0) continue; // South entrance gap
      const mx = cx + Math.sin(a) * 28.5;
      const mz = cz + Math.cos(a) * 28.5;
      const my = this.getHeight(mx, mz);
      const h = 7.5 + (i % 3) * 3.8;
      const spire = new THREE.Mesh(new THREE.ConeGeometry(2.1, h, 5), monolithMat);
      spire.position.set(mx, my + h * 0.45, mz);
      spire.rotation.z = Math.sin(a) * 0.16;
      spire.castShadow = true;
      this.staticRoot.add(spire);
      this._addCircleObstacle(mx, mz, 2.2);
    }
  }

  _buildOutskirtsAndFissures() {
    // Glowing acid-green radioactive ground fissures & scattered rock boulders + dead wasteland trees
    const rockMat = new THREE.MeshStandardMaterial({ map: this.concretePbr.map, normalMap: this.concretePbr.normalMap, roughnessMap: this.concretePbr.roughnessMap, color: 0x6b6a5b, roughness: 0.92 });
    const trunkMat = new THREE.MeshStandardMaterial({ map: this.woodPbr.map, normalMap: this.woodPbr.normalMap, roughnessMap: this.woodPbr.roughnessMap, color: 0x524538, roughness: 0.90 });
    const fissureMat = new THREE.MeshBasicMaterial({
      color: new THREE.Color(0.85, 1.95, 0.32),
      transparent: true,
      opacity: 0.78,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    });

    // 26 glowing radioactive fissures scattered outside safe zones
    for (let i = 0; i < 26; i++) {
      const a = i * 2.39996;
      const r = 42 + ((i * 29) % 190);
      const fx = Math.cos(a) * r;
      const fz = Math.sin(a) * r;
      if (this.isInSafeZone({ x: fx, z: fz })) continue;
      const fy = this.getHeight(fx, fz);
      const len = 5.5 + (i % 4) * 2.8;
      const crack = new THREE.Mesh(new THREE.PlaneGeometry(len, 0.72), fissureMat);
      crack.rotation.x = -Math.PI / 2;
      crack.rotation.z = a * 1.7;
      crack.position.set(fx, fy + 0.14, fz);
      this.staticRoot.add(crack);
    }

    // 48 wasteland boulders & 44 dead twisted radioactive trees across the 10x map
    for (let i = 0; i < 48; i++) {
      const a = i * 1.91 + 0.4;
      const r = 34 + ((i * 37) % 210);
      const bx = Math.cos(a) * r;
      const bz = Math.sin(a) * r;
      if (this.isInSafeZone({ x: bx, z: bz }) || Math.hypot(bx, bz + 212) < 32) continue;
      const by = this.getHeight(bx, bz);
      const rad = 1.6 + (i % 4) * 0.9;
      const rock = new THREE.Mesh(new THREE.DodecahedronGeometry(rad, 0), rockMat);
      rock.scale.set(1.2, 0.75, 1.0);
      rock.position.set(bx, by + rad * 0.42, bz);
      rock.rotation.set(i * 0.4, i * 0.7, 0);
      rock.castShadow = true;
      this.staticRoot.add(rock);
      this._addCircleObstacle(bx, bz, rad * 1.15);
    }

    for (let i = 0; i < 44; i++) {
      const a = i * 2.13 + 1.1;
      const r = 32 + ((i * 43) % 205);
      const tx = Math.cos(a) * r;
      const tz = Math.sin(a) * r;
      if (this.isInSafeZone({ x: tx, z: tz }) || Math.hypot(tx, tz + 212) < 32) continue;
      const ty = this.getHeight(tx, tz);
      const h = 4.2 + (i % 4) * 1.4;
      const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.48, h, 6), trunkMat);
      trunk.position.set(tx, ty + h * 0.5 - 0.2, tz);
      trunk.rotation.z = (i % 2 === 0 ? 1 : -1) * 0.12;
      trunk.castShadow = true;
      this.staticRoot.add(trunk);
      this._addCircleObstacle(tx, tz, 0.65);
    }
  }

  _buildWaypointBeacons() {
    const baseMat = new THREE.MeshStandardMaterial({ color: 0x344246, metalness: 0.6, roughness: 0.38 });
    for (const wp of WAYPOINTS) {
      const y = this.getHeight(wp.x, wp.z);
      const group = new THREE.Group();
      group.position.set(wp.x, y, wp.z);

      const pad = new THREE.Mesh(new THREE.CylinderGeometry(2.1, 2.5, 0.35, 12), baseMat);
      pad.position.y = 0.18;
      group.add(pad);

      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.45, 2.8, 8), baseMat);
      post.position.y = 1.5;
      group.add(post);
      this._addCircleObstacle(wp.x, wp.z, 0.48);

      const crystalMat = new THREE.MeshStandardMaterial({
        color: wp.unlockedByDefault ? 0x68fff0 : 0xffaa44,
        emissive: wp.unlockedByDefault ? 0x4ef5e2 : 0xff7722,
        emissiveIntensity: 2.4,
      });
      const crystal = new THREE.Mesh(new THREE.OctahedronGeometry(0.7, 0), crystalMat);
      crystal.position.y = 3.5;
      group.add(crystal);

      const beamMat = new THREE.MeshBasicMaterial({
        color: wp.unlockedByDefault ? 0x68fff0 : 0xffaa44,
        transparent: true,
        opacity: wp.unlockedByDefault ? 0.22 : 0.12,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        side: THREE.DoubleSide,
      });
      const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.75, 28, 8, 1, true), beamMat);
      beam.position.y = 14.5;
      group.add(beam);

      this.scene.add(group);
      this.waypointVisuals.set(wp.id, { group, crystal, crystalMat, beamMat, baseY: 3.5 });
    }
  }

  syncWaypoints(discoveredSet) {
    for (const [id, vis] of this.waypointVisuals.entries()) {
      const unlocked = discoveredSet.has(id);
      vis.crystalMat.color.setHex(unlocked ? 0x68fff0 : 0xffaa44);
      vis.crystalMat.emissive.setHex(unlocked ? 0x4ef5e2 : 0xff7722);
      vis.beamMat.color.setHex(unlocked ? 0x68fff0 : 0xffaa44);
      vis.beamMat.opacity = unlocked ? 0.24 : 0.12;
    }
  }

  _buildInstancedFoliageAndRubble() {
    const bladeGeo = new THREE.ConeGeometry(0.14, 0.9, 3);
    bladeGeo.translate(0, 0.45, 0);

    const grassCount = 1100;
    const aColors = new Float32Array(grassCount * 3);
    const dummy = new THREE.Object3D();
    const dryCol = new THREE.Color(0x6e7845);
    const radCol = new THREE.Color(0x9ee042);
    const tmpCol = new THREE.Color();

    this.grassMat = new THREE.ShaderMaterial({
      uniforms: {
        uTime: { value: 0 },
        uFogColor: { value: new THREE.Color(0x363e28) },
        uFogDensity: { value: 0.0056 },
      },
      vertexShader: GRASS_VERT,
      fragmentShader: GRASS_FRAG,
    });
    const grassMesh = new THREE.InstancedMesh(bladeGeo, this.grassMat, grassCount);
    let idx = 0;
    for (let i = 0; i < grassCount * 2 && idx < grassCount; i++) {
      const a = i * 2.39996;
      const r = 26 + ((i * 73) % 218);
      const gx = Math.cos(a) * r;
      const gz = Math.sin(a) * r;
      if (this.isInSafeZone({ x: gx, z: gz })) continue;
      const gy = this.getHeight(gx, gz);
      dummy.position.set(gx, gy, gz);
      dummy.rotation.set(0, a * 3.1, 0);
      const sc = 0.75 + (i % 5) * 0.25;
      dummy.scale.set(sc, sc * 1.15, sc);
      dummy.updateMatrix();
      grassMesh.setMatrixAt(idx, dummy.matrix);

      const isRad = this.radZones.some((rz) => Math.hypot(gx - rz.x, gz - rz.z) < rz.radius * 1.4);
      tmpCol.copy(isRad ? radCol : dryCol);
      aColors[idx * 3] = tmpCol.r;
      aColors[idx * 3 + 1] = tmpCol.g;
      aColors[idx * 3 + 2] = tmpCol.b;
      idx++;
    }
    grassMesh.count = idx;
    grassMesh.geometry.setAttribute('aColor', new THREE.InstancedBufferAttribute(aColors, 3));
    grassMesh.instanceMatrix.needsUpdate = true;
    this.scene.add(grassMesh);
    this.grassMesh = grassMesh;
    this.grassMaxCount = idx;

    // Instanced wasteland rubble
    const rubbleCount = 340;
    const rubbleMesh = new THREE.InstancedMesh(
      new THREE.DodecahedronGeometry(0.42, 0),
      new THREE.MeshStandardMaterial({ color: 0x626356, roughness: 0.92 }),
      rubbleCount,
    );
    let rIdx = 0;
    for (let i = 0; i < rubbleCount * 2 && rIdx < rubbleCount; i++) {
      const a = i * 1.71;
      const r = 27 + ((i * 89) % 215);
      const rx = Math.cos(a) * r;
      const rz = Math.sin(a) * r;
      if (this.isInSafeZone({ x: rx, z: rz })) continue;
      const ry = this.getHeight(rx, rz);
      dummy.position.set(rx, ry + 0.12, rz);
      dummy.rotation.set(i, i * 0.6, 0);
      const sc = 0.65 + (i % 4) * 0.35;
      dummy.scale.set(sc * 1.3, sc * 0.65, sc);
      dummy.updateMatrix();
      rubbleMesh.setMatrixAt(rIdx, dummy.matrix);
      rIdx++;
    }
    rubbleMesh.count = rIdx;
    rubbleMesh.instanceMatrix.needsUpdate = true;
    this.scene.add(rubbleMesh);
    this.rubbleMesh = rubbleMesh;
  }

  applyGraphicsSettings(s) {
    if (this.grassMesh) {
      if (s.foliage === 'off') {
        this.grassMesh.visible = false;
      } else {
        this.grassMesh.visible = true;
        this.grassMesh.count = s.foliage === 'half'
          ? Math.floor(this.grassMaxCount * 0.45)
          : this.grassMaxCount;
      }
    }
    if (this.rubbleMesh) {
      this.rubbleMesh.visible = s.foliage !== 'off';
    }
    const showAtmo = s.atmosphereShaders !== false;
    for (const sc of this.shieldCurtains) sc.visible = showAtmo;
    for (const sys of this.sporeSystems) sys.points.visible = showAtmo && s.particles !== 'off';
    for (const m of this.toxicMists) m.sprite.visible = showAtmo;
    for (const gr of this.godRays) gr.visible = showAtmo;
    for (const arc of this.radArcs) arc.line.visible = showAtmo;
  }

  _buildRadioactiveAtmosphereAndRifts() {
    // 1. Nuclear ☢ Hazard Warning Signs along exits, roads, and hot zones
    const signTex = createNuclearSignTexture();
    const signMat = new THREE.MeshStandardMaterial({ map: signTex, roughness: 0.55, metalness: 0.15 });
    const postMat = new THREE.MeshStandardMaterial({ color: 0x3b423c, metalness: 0.6, roughness: 0.45 });
    const signCoords = [
      { x: 5.8, z: -26.5, rotY: 0 },       // North Sanctuary exit
      { x: 26.5, z: 5.5, rotY: -Math.PI / 2 }, // East exit
      { x: -26.5, z: -5.5, rotY: Math.PI / 2 }, // West exit
      { x: 82, z: -46, rotY: -0.6 },       // Isotope Crater warning
      { x: -84, z: -72, rotY: 0.7 },       // Toxic Mire warning
      { x: 118, z: -132, rotY: -0.5 },     // Meltdown Reactor warning
      { x: -58, z: 24, rotY: 1.2 },        // Sunken Highway warning
      { x: 12, z: -182, rotY: 0 },         // Caldera warning
    ];
    for (const sc of signCoords) {
      const y = this.getHeight(sc.x, sc.z);
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.14, 3.2, 6), postMat);
      post.position.set(sc.x, y + 1.6, sc.z);
      this.staticRoot.add(post);

      const board = new THREE.Mesh(new THREE.BoxGeometry(1.75, 1.75, 0.12), signMat);
      board.position.set(sc.x, y + 3.05, sc.z);
      board.rotation.y = sc.rotY;
      board.rotation.z = (sc.x % 2 === 0 ? 1 : -1) * 0.06;
      board.castShadow = true;
      this.staticRoot.add(board);
      this._addCircleObstacle(sc.x, sc.z, 0.22);
    }

    // 2. Glowing Radioactive Sludge River flowing from Meltdown Reactor -> Isotope Crater
    const riverMat = new THREE.MeshBasicMaterial({
      color: new THREE.Color(0.75, 1.85, 0.28),
      transparent: true,
      opacity: 0.78,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const riverPts = [
      [145, -152], [136, -134], [126, -114], [118, -94], [110, -76],
    ];
    for (let i = 0; i < riverPts.length - 1; i++) {
      const [x1, z1] = riverPts[i];
      const [x2, z2] = riverPts[i + 1];
      const mx = (x1 + x2) * 0.5;
      const mz = (z1 + z2) * 0.5;
      const len = Math.hypot(x2 - x1, z2 - z1) + 2.5;
      const ang = Math.atan2(x2 - x1, z2 - z1);
      const my = this.getHeight(mx, mz);
      const seg = new THREE.Mesh(new THREE.PlaneGeometry(5.6, len), riverMat);
      seg.rotation.x = -Math.PI / 2;
      seg.rotation.z = -ang;
      seg.position.set(mx, my + 0.18, mz);
      this.scene.add(seg);
    }

    // 3. Volumetric Green Radiation God-Ray Cones over major fallout zones
    const raySpots = [
      { x: 145, z: -158, rTop: 6, rBot: 22, h: 66, col: 0xaaff44, op: 0.13 },
      { x: 108, z: -68, rTop: 5, rBot: 17, h: 52, col: 0x8eff4a, op: 0.12 },
      { x: -108, z: -92, rTop: 5, rBot: 16, h: 48, col: 0x6ef278, op: 0.11 },
      { x: 0, z: -212, rTop: 6, rBot: 20, h: 60, col: 0xd06cff, op: 0.12 },
    ];
    for (const rs of raySpots) {
      const y = this.getHeight(rs.x, rs.z);
      const ray = new THREE.Mesh(
        new THREE.CylinderGeometry(rs.rTop, rs.rBot, rs.h, 16, 1, true),
        new THREE.MeshBasicMaterial({
          color: rs.col,
          transparent: true,
          opacity: rs.op,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
          side: THREE.DoubleSide,
        }),
      );
      ray.position.set(rs.x, y + rs.h * 0.5 - 1, rs.z);
      this.scene.add(ray);
      this.godRays.push(ray);
    }

    // 4. Swirling Low-Lying Toxic Ground Mist sprites across radioactive zones
    const mistTex = createToxicMistTexture();
    for (const rz of this.radZones) {
      for (let i = 0; i < 3; i++) {
        const a = (i / 3) * Math.PI * 2 + rz.x * 0.1;
        const d = rz.radius * 0.42;
        const mx = rz.x + Math.cos(a) * d;
        const mz = rz.z + Math.sin(a) * d;
        const my = this.getHeight(mx, mz) + 2.2;
        const sp = new THREE.Sprite(
          new THREE.SpriteMaterial({
            map: mistTex,
            color: new THREE.Color(0.95, 1.45, 0.52),
            transparent: true,
            opacity: 0.36,
            blending: THREE.AdditiveBlending,
            depthWrite: false,
          }),
        );
        sp.position.set(mx, my, mz);
        const sc = rz.radius * 0.95;
        sp.scale.set(sc, sc * 0.42, 1);
        this.scene.add(sp);
        this.toxicMists.push({ sprite: sp, baseX: mx, baseZ: mz, baseY: my, phase: i * 2.1 + rz.x * 0.05 });
      }
    }

    // 5. Crackling Radioactive Lightning Arcs at Meltdown Core & Caldera
    const arcCenters = [
      { x: 145, z: -158, col: 0xb8ff3d },
      { x: 108, z: -68, col: 0x8eff4a },
      { x: 0, z: -212, col: 0xe078ff },
    ];
    for (const ac of arcCenters) {
      const pts = [];
      for (let k = 0; k < 7; k++) pts.push(new THREE.Vector3(ac.x, k * 2.5, ac.z));
      const geo = new THREE.BufferGeometry().setFromPoints(pts);
      const line = new THREE.Line(
        geo,
        new THREE.LineBasicMaterial({ color: ac.col, transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending }),
      );
      this.scene.add(line);
      this.radArcs.push({ line, x: ac.x, z: ac.z, y: this.getHeight(ac.x, ac.z), timer: Math.random() });
    }

    // 6. 3 Glowing Raid Rift Portals right outside Aegis Sanctuary's North Gate (instant dungeon action!)
    const portalXs = [-10, 0, 10];
    RAID_RIFTS.forEach((rift, idx) => {
      const px = portalXs[idx];
      const pz = -31;
      const py = this.getHeight(px, pz);
      const group = new THREE.Group();
      group.position.set(px, py, pz);

      const col = new THREE.Color(rift.color);
      const ring = new THREE.Mesh(
        new THREE.TorusGeometry(2.1, 0.22, 10, 28),
        new THREE.MeshStandardMaterial({ color: col, emissive: col, emissiveIntensity: 2.6, roughness: 0.2 }),
      );
      ring.position.y = 2.6;
      group.add(ring);

      const vortex = new THREE.Mesh(
        new THREE.CircleGeometry(1.9, 24),
        new THREE.MeshBasicMaterial({
          color: col,
          transparent: true,
          opacity: 0.36,
          blending: THREE.AdditiveBlending,
          side: THREE.DoubleSide,
          depthWrite: false,
        }),
      );
      vortex.position.y = 2.6;
      group.add(vortex);

      const plinth = new THREE.Mesh(
        new THREE.CylinderGeometry(2.4, 2.8, 0.4, 12),
        new THREE.MeshStandardMaterial({ color: 0x333c3a, metalness: 0.55, roughness: 0.45 }),
      );
      plinth.position.y = 0.2;
      group.add(plinth);

      this.scene.add(group);
      this.riftPortals.push({
        id: rift.id,
        name: rift.name,
        rift,
        group,
        ring,
        vortex,
        position: new THREE.Vector3(px, py, pz),
      });
    });

    // 7. Dedicated Enclosed Instanced Raid Rift Arena at (0, 0, 340)
    const ac = this.riftArenaCenter;
    const floor = new THREE.Mesh(
      new THREE.CylinderGeometry(this.riftArenaRadius + 1, this.riftArenaRadius + 2, 0.6, 36),
      new THREE.MeshStandardMaterial({ map: this.concretePbr.map, normalMap: this.concretePbr.normalMap, roughnessMap: this.concretePbr.roughnessMap, color: 0x35443a, roughness: 0.78, metalness: 0.22 }),
    );
    floor.position.set(ac.x, -0.3, ac.z);
    floor.receiveShadow = true;
    this.scene.add(floor);

    const arenaRing = new THREE.Mesh(
      new THREE.RingGeometry(this.riftArenaRadius - 0.8, this.riftArenaRadius, 48),
      new THREE.MeshBasicMaterial({ color: 0xa8ff4a, transparent: true, opacity: 0.65, side: THREE.DoubleSide }),
    );
    arenaRing.rotation.x = -Math.PI / 2;
    arenaRing.position.set(ac.x, 0.08, ac.z);
    this.scene.add(arenaRing);

    const wallPillars = 16;
    const pMat = new THREE.MeshStandardMaterial({ color: 0x35423c, metalness: 0.6, roughness: 0.4 });
    const gMat = new THREE.MeshStandardMaterial({ color: 0xa6ff44, emissive: 0x7eff24, emissiveIntensity: 2.5 });
    for (let i = 0; i < wallPillars; i++) {
      const a = (i / wallPillars) * Math.PI * 2;
      const wx = ac.x + Math.cos(a) * (this.riftArenaRadius + 0.6);
      const wz = ac.z + Math.sin(a) * (this.riftArenaRadius + 0.6);
      const pillar = new THREE.Mesh(new THREE.BoxGeometry(2.2, 11, 2.2), pMat);
      pillar.position.set(wx, 5.5, wz);
      pillar.rotation.y = -a;
      this.staticRoot.add(pillar);

      const core = new THREE.Mesh(new THREE.BoxGeometry(0.5, 9, 0.5), gMat);
      core.position.set(ac.x + Math.cos(a) * (this.riftArenaRadius - 0.5), 4.8, ac.z + Math.sin(a) * (this.riftArenaRadius - 0.5));
      this.staticRoot.add(core);
    }
  }

  getNearestRiftPortal(playerPos) {
    let best = null;
    let bestD = 4.2;
    for (const p of this.riftPortals) {
      const d = Math.hypot(p.position.x - playerPos.x, p.position.z - playerPos.z);
      if (d < bestD) {
        bestD = d;
        best = p;
      }
    }
    return best;
  }

  hasLineOfSight(a, b, pad = 0.12) {
    const dx = b.x - a.x;
    const dz = b.z - a.z;
    const dist = Math.hypot(dx, dz);
    if (dist < 0.6) return true;
    const step = 0.45;
    const steps = Math.floor(dist / step);
    for (let i = 1; i < steps; i++) {
      const t = (i * step) / dist;
      if (this.isPointBlocked(a.x + dx * t, a.z + dz * t, pad)) {
        return false;
      }
    }
    return true;
  }

  isPointBlocked(x, z, radius = 0.3) {
    if (z > 290) {
      const innerWall = this.riftArenaRadius - 0.85;
      return Math.hypot(x - this.riftArenaCenter.x, z - this.riftArenaCenter.z) > innerWall - radius;
    }
    if (Math.hypot(x, z) > this.worldRadius - radius) return true;
    for (const c of this.circleObstacles) {
      const dx = x - c.x;
      const dz = z - c.z;
      const minD = c.r + radius;
      if (dx * dx + dz * dz < minD * minD) return true;
    }
    for (const b of this.boxObstacles) {
      const dx = x - b.x;
      const dz = z - b.z;
      // Rotate world offset into box local space (inverse rotY)
      const lx = b.rotY ? dx * b.cos - dz * b.sin : dx;
      const lz = b.rotY ? dx * b.sin + dz * b.cos : dz;
      if (Math.abs(lx) < b.hx + radius && Math.abs(lz) < b.hz + radius) return true;
    }
    return false;
  }

  resolveObstacles(pos, radius = 0.55) {
    // Dedicated boundary clamp when inside the Instanced Raid Rift Arena (matches inner pillar core face 25.25)
    if (pos.z > 290) {
      const dx = pos.x - this.riftArenaCenter.x;
      const dz = pos.z - this.riftArenaCenter.z;
      const r = Math.hypot(dx, dz);
      const maxR = this.riftArenaRadius - 0.85 - radius;
      if (r > maxR && r > 0.001) {
        pos.x = this.riftArenaCenter.x + (dx / r) * maxR;
        pos.z = this.riftArenaCenter.z + (dz / r) * maxR;
      }
      return;
    }

    for (const c of this.circleObstacles) {
      const dx = pos.x - c.x;
      const dz = pos.z - c.z;
      const dist = Math.hypot(dx, dz);
      const minD = c.r + radius;
      if (dist < minD) {
        if (dist > 0.0001) {
          const push = (minD - dist) / dist;
          pos.x += dx * push;
          pos.z += dz * push;
        } else {
          pos.x += minD;
        }
      }
    }

    for (const b of this.boxObstacles) {
      const dx = pos.x - b.x;
      const dz = pos.z - b.z;
      const lx = b.rotY ? dx * b.cos - dz * b.sin : dx;
      const lz = b.rotY ? dx * b.sin + dz * b.cos : dz;
      const ox = b.hx + radius - Math.abs(lx);
      const oz = b.hz + radius - Math.abs(lz);
      if (ox > 0 && oz > 0) {
        let nlx = lx;
        let nlz = lz;
        if (ox < oz) nlx += lx >= 0 ? ox : -ox;
        else nlz += lz >= 0 ? oz : -oz;
        if (b.rotY) {
          pos.x = b.x + nlx * b.cos + nlz * b.sin;
          pos.z = b.z - nlx * b.sin + nlz * b.cos;
        } else {
          pos.x = b.x + nlx;
          pos.z = b.z + nlz;
        }
      }
    }

    const r = Math.hypot(pos.x, pos.z);
    const maxWorldR = this.worldRadius - radius;
    if (r > maxWorldR && r > 0.001) {
      const k = maxWorldR / r;
      pos.x *= k;
      pos.z *= k;
    }
  }

  update(dt, elapsed, focusPos = null, inRift = false) {
    for (const sm of this.shieldMats) sm.uniforms.uTime.value = elapsed;
    for (const pm of this.radPoolMats) pm.uniforms.uTime.value = elapsed;
    if (this.grassMat) {
      this.grassMat.uniforms.uTime.value = elapsed;
      if (this.scene.fog) {
        this.grassMat.uniforms.uFogColor.value.copy(this.scene.fog.color);
        this.grassMat.uniforms.uFogDensity.value = this.scene.fog.density;
      }
    }

    for (const ap of this.animatedProps) {
      ap.mesh.rotation.y += dt * ap.speed;
      ap.mesh.position.y = ap.baseY + Math.sin(elapsed * 2.2) * 0.35;
    }

    if (inRift) return;

    const fx = focusPos ? focusPos.x : 0;
    const fz = focusPos ? focusPos.z : 0;

    for (const vis of this.waypointVisuals.values()) {
      vis.crystal.rotation.y += dt * 1.8;
      vis.crystal.position.y = vis.baseY + Math.sin(elapsed * 2.6) * 0.25;
    }

    for (const p of this.riftPortals) {
      p.ring.rotation.z += dt * 1.4;
      p.vortex.material.opacity = 0.28 + Math.sin(elapsed * 3.5) * 0.1;
    }

    for (const p of this.coolingPlumes) {
      p.sprite.position.y = p.baseY + Math.sin(elapsed * 1.1 + p.phase) * 1.8;
      const sc = 21 + Math.sin(elapsed * 0.9 + p.phase) * 3.5;
      p.sprite.scale.set(sc, sc * 0.82, 1);
    }

    for (const m of this.toxicMists) {
      if (!m.sprite.visible) continue;
      if (Math.hypot(m.baseX - fx, m.baseZ - fz) > 125) continue;
      m.sprite.position.x = m.baseX + Math.sin(elapsed * 0.45 + m.phase) * 2.2;
      m.sprite.position.z = m.baseZ + Math.cos(elapsed * 0.38 + m.phase) * 2.2;
      m.sprite.material.opacity = 0.28 + Math.sin(elapsed * 0.9 + m.phase) * 0.1;
    }

    // Crackling radioactive lightning bolts
    for (const arc of this.radArcs) {
      if (!arc.line.visible) continue;
      if (Math.hypot(arc.x - fx, arc.z - fz) > 140) continue;
      arc.timer -= dt;
      if (arc.timer <= 0) {
        arc.timer = 0.12 + Math.random() * 0.22;
        const pos = arc.line.geometry.attributes.position;
        const arr = pos.array;
        for (let k = 0; k < pos.count; k++) {
          const jitter = k === 0 ? 0 : 2.6;
          const idx = k * 3;
          arr[idx] = arc.x + (Math.random() - 0.5) * jitter * 2;
          arr[idx + 1] = arc.y + 2 + k * 3.2;
          arr[idx + 2] = arc.z + (Math.random() - 0.5) * jitter * 2;
        }
        pos.needsUpdate = true;
      }
    }

    for (const sys of this.sporeSystems) {
      if (!sys.points.visible || sys.seeds.length === 0) continue;
      if (Math.hypot(sys.seeds[0].baseX - fx, sys.seeds[0].baseZ - fz) > 110) continue;
      const attr = sys.points.geometry.attributes.position;
      const arr = attr.array;
      for (let i = 0; i < sys.seeds.length; i++) {
        const sd = sys.seeds[i];
        const idx = i * 3;
        let y = arr[idx + 1] + sd.speed * dt;
        if (y > sd.baseY + 8.5) y = sd.baseY + 0.35;
        arr[idx] = sd.baseX + Math.sin(elapsed * 1.1 + sd.phase) * 0.55;
        arr[idx + 1] = y;
        arr[idx + 2] = sd.baseZ + Math.cos(elapsed * 0.9 + sd.phase) * 0.55;
      }
      attr.needsUpdate = true;
    }
  }
}
