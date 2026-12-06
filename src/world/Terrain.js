import * as THREE from 'three';
import { createGroundTexture, createPlazaTexture, createConcreteTexture } from './ProceduralAssets.js';
import { ZONES } from '../data/GameData.js';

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
    this.sporeSystems = [];

    this.concreteTex = createConcreteTexture();

    this._buildTerrain();
    this._buildSafeLobby();
    this._buildRadiationZones();
    this._buildCityRuinsAndOverpass();
    this._buildBossArena();
    this._buildAshwoodAndLandmarks();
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
    const size = 200;
    const segs = 112;
    const geo = new THREE.PlaneGeometry(size, size, segs, segs);
    geo.rotateX(-Math.PI / 2);

    const pos = geo.attributes.position;
    const colors = [];
    const colAsh = new THREE.Color(0x52574b);
    const colRidge = new THREE.Color(0x6c6555);
    const colSanctuary = new THREE.Color(0x59645a);
    const colToxic = new THREE.Color(0x3a732c);
    const colBoss = new THREE.Color(0x4a4359);
    const tmp = new THREE.Color();

    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const z = pos.getZ(i);
      const y = this.getHeight(x, z);
      pos.setY(i, y);

      let radBlend = 0;
      for (const rz of this.radZones) {
        const d = Math.hypot(x - rz.x, z - rz.z);
        radBlend = Math.max(radBlend, 1 - THREE.MathUtils.smoothstep(d, rz.radius * 0.4, rz.radius * 1.15));
      }

      const dLobby = Math.hypot(x, z);
      const lobbyBlend = 1 - THREE.MathUtils.smoothstep(dLobby, 15, 22);
      const dBoss = Math.hypot(x, z + 60);
      const bossBlend = 1 - THREE.MathUtils.smoothstep(dBoss, 14, 24);
      const heightBlend = THREE.MathUtils.clamp((y + 0.6) / 3.4, 0, 1);

      tmp.copy(colAsh)
        .lerp(colRidge, heightBlend)
        .lerp(colSanctuary, lobbyBlend)
        .lerp(colBoss, bossBlend)
        .lerp(colToxic, radBlend);
      colors.push(tmp.r, tmp.g, tmp.b);
    }

    geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
    geo.computeVertexNormals();

    const mat = new THREE.MeshStandardMaterial({
      map: createGroundTexture(),
      vertexColors: true,
      roughness: 0.94,
      metalness: 0.04,
      flatShading: true,
    });

    const mesh = new THREE.Mesh(geo, mat);
    mesh.receiveShadow = true;
    this.scene.add(mesh);
  }

  _buildSafeLobby() {
    const concreteMat = new THREE.MeshStandardMaterial({ map: this.concreteTex, color: 0x79807c, flatShading: true, roughness: 0.85 });
    const steelMat = new THREE.MeshStandardMaterial({ color: 0x455054, flatShading: true, metalness: 0.5, roughness: 0.5 });
    const roofRustMat = new THREE.MeshStandardMaterial({ color: 0x7c4b34, flatShading: true, roughness: 0.8 });
    const canopyMat = new THREE.MeshStandardMaterial({ color: 0x3b6e58, flatShading: true, roughness: 0.9 });
    const medicCanvasMat = new THREE.MeshStandardMaterial({ color: 0xc9d8d4, flatShading: true, roughness: 0.85 });
    const woodMat = new THREE.MeshStandardMaterial({ color: 0x6b4d33, flatShading: true, roughness: 0.9 });
    const cyanGlowMat = new THREE.MeshStandardMaterial({ color: 0x68fff0, emissive: 0x26d4c4, emissiveIntensity: 1.1 });
    const warmGlowMat = new THREE.MeshStandardMaterial({ color: 0xffd27a, emissive: 0xff9b33, emissiveIntensity: 1.2 });

    // Cobblestone Sanctuary Plaza
    const plaza = new THREE.Mesh(
      new THREE.CylinderGeometry(17.2, 17.8, 0.24, 32),
      new THREE.MeshStandardMaterial({ map: createPlazaTexture(), roughness: 0.9 }),
    );
    plaza.position.set(0, -0.05, 0);
    plaza.receiveShadow = true;
    this.scene.add(plaza);

    // Subtle glowing turquoise safe-zone perimeter ring
    this.safeRing = new THREE.Mesh(
      new THREE.RingGeometry(this.safeRadius - 0.28, this.safeRadius, 64),
      new THREE.MeshBasicMaterial({ color: 0x68fff0, transparent: true, opacity: 0.48, side: THREE.DoubleSide }),
    );
    this.safeRing.rotation.x = -Math.PI / 2;
    this.safeRing.position.y = 0.14;
    this.scene.add(this.safeRing);

    // Central Sanctuary Beacon & Brazier Fountain
    const pedestal = new THREE.Mesh(new THREE.CylinderGeometry(2.3, 2.8, 0.7, 8), concreteMat);
    pedestal.position.set(0, 0.35, 0);
    pedestal.castShadow = true;
    pedestal.receiveShadow = true;
    this.scene.add(pedestal);
    this._addCircleObstacle(0, 0, 2.6);

    const spire = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.55, 5.2, 6), steelMat);
    spire.position.set(0, 3.0, 0);
    spire.castShadow = true;
    this.scene.add(spire);

    const coreCrystal = new THREE.Mesh(new THREE.OctahedronGeometry(0.75, 0), cyanGlowMat);
    coreCrystal.position.set(0, 6.2, 0);
    this.scene.add(coreCrystal);
    this.animatedProps.push({ mesh: coreCrystal, type: 'spinBob', baseY: 6.2 });

    const holoRing = new THREE.Mesh(
      new THREE.TorusGeometry(1.55, 0.06, 6, 24),
      new THREE.MeshBasicMaterial({ color: 0x68fff0, transparent: true, opacity: 0.75 }),
    );
    holoRing.position.set(0, 6.2, 0);
    this.scene.add(holoRing);
    this.animatedProps.push({ mesh: holoRing, type: 'gyro' });

    const plazaLight = new THREE.PointLight(0x88ffef, 6, 26);
    plazaLight.position.set(0, 5.5, 0);
    this.scene.add(plazaLight);

    // Fortified Perimeter Wall Segments + 3 Arched Gates (North, East, West; South sealed with bastion)
    const wallRadius = 18.2;
    const segments = 16;
    // Open gate indices: North (angle -PI/2 => i=12), East (0 => i=0), West (PI => i=8)
    const gateIndices = new Set([0, 8, 12]);
    for (let i = 0; i < segments; i++) {
      const angle = (i / segments) * Math.PI * 2;
      const wx = Math.cos(angle) * wallRadius;
      const wz = Math.sin(angle) * wallRadius;

      if (gateIndices.has(i)) {
        // Build dramatic sanctuary archway gate
        const perpX = -Math.sin(angle);
        const perpZ = Math.cos(angle);
        for (const side of [-1, 1]) {
          const px = wx + perpX * side * 3.1;
          const pz = wz + perpZ * side * 3.1;
          const post = new THREE.Mesh(new THREE.BoxGeometry(1.25, 4.6, 1.25), concreteMat);
          post.position.set(px, 2.2, pz);
          post.rotation.y = -angle;
          post.castShadow = true;
          this.scene.add(post);

          const pylonOrb = new THREE.Mesh(new THREE.OctahedronGeometry(0.32, 0), cyanGlowMat);
          pylonOrb.position.set(px, 4.85, pz);
          this.scene.add(pylonOrb);
          this._addCircleObstacle(px, pz, 0.9);
        }
        const lintel = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.85, 7.6), steelMat);
        lintel.position.set(wx, 4.4, wz);
        lintel.rotation.y = -angle;
        lintel.castShadow = true;
        this.scene.add(lintel);

        const bannerGlow = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.22, 5.2), cyanGlowMat);
        bannerGlow.position.set(wx, 4.4, wz);
        bannerGlow.rotation.y = -angle;
        this.scene.add(bannerGlow);
      } else {
        const wall = new THREE.Mesh(new THREE.BoxGeometry(1.2, 3.1, 6.4), concreteMat);
        wall.position.set(wx, 1.45, wz);
        wall.rotation.y = -angle;
        wall.castShadow = true;
        wall.receiveShadow = true;
        this.scene.add(wall);

        const topBar = new THREE.Mesh(new THREE.BoxGeometry(1.45, 0.3, 6.6), steelMat);
        topBar.position.set(wx, 3.05, wz);
        topBar.rotation.y = -angle;
        this.scene.add(topBar);

        this._addCircleObstacle(wx, wz, 2.5);
        this.mapBuildings.push({ x: wx, z: wz, w: 3.2, d: 3.2, color: '#53736b' });
      }
    }

    // 1. GUILD HALL & WATCHTOWER (NW inside Sanctuary at -9.5, -8.5)
    const guildGroup = new THREE.Group();
    guildGroup.position.set(-9.5, 0, -8.5);
    const hallBody = new THREE.Mesh(new THREE.BoxGeometry(6.8, 3.8, 5.2), concreteMat);
    hallBody.position.y = 1.9;
    hallBody.castShadow = true;
    hallBody.receiveShadow = true;
    guildGroup.add(hallBody);

    const hallRoof = new THREE.Mesh(new THREE.BoxGeometry(7.5, 0.45, 5.9), steelMat);
    hallRoof.position.y = 4.0;
    hallRoof.castShadow = true;
    guildGroup.add(hallRoof);

    const hallWindow = new THREE.Mesh(new THREE.BoxGeometry(3.2, 1.0, 0.18), warmGlowMat);
    hallWindow.position.set(0, 2.2, 2.62);
    guildGroup.add(hallWindow);

    // Watchtower rising above Guild Hall
    const tower = new THREE.Mesh(new THREE.BoxGeometry(2.6, 5.2, 2.6), steelMat);
    tower.position.set(-1.8, 6.6, -0.8);
    tower.castShadow = true;
    guildGroup.add(tower);

    const dishPivot = new THREE.Group();
    dishPivot.position.set(-1.8, 9.6, -0.8);
    const dish = new THREE.Mesh(new THREE.ConeGeometry(1.15, 0.55, 8), cyanGlowMat);
    dish.rotation.x = Math.PI * 0.35;
    dishPivot.add(dish);
    guildGroup.add(dishPivot);
    this.animatedProps.push({ mesh: dishPivot, type: 'radar' });
    this.scene.add(guildGroup);
    this._addBoxObstacle(-9.5, -8.5, 3.7, 2.9, '#4c778a');

    // 2. ARTIFICER'S FORGE & WORKBENCH (NE inside Sanctuary at 9.5, -8.2)
    const forgeGroup = new THREE.Group();
    forgeGroup.position.set(9.5, 0, -8.2);
    const forgeBack = new THREE.Mesh(new THREE.BoxGeometry(6.2, 3.4, 3.6), concreteMat);
    forgeBack.position.set(0, 1.7, -0.6);
    forgeBack.castShadow = true;
    forgeGroup.add(forgeBack);

    const forgeRoof = new THREE.Mesh(new THREE.BoxGeometry(7.2, 0.35, 5.6), roofRustMat);
    forgeRoof.position.set(0, 3.65, 0.1);
    forgeRoof.rotation.x = 0.12;
    forgeRoof.castShadow = true;
    forgeGroup.add(forgeRoof);

    const chimney = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.62, 3.2, 6), steelMat);
    chimney.position.set(1.8, 4.9, -1.2);
    forgeGroup.add(chimney);

    const furnaceGlow = new THREE.Mesh(new THREE.BoxGeometry(1.5, 1.3, 0.4), warmGlowMat);
    furnaceGlow.position.set(1.4, 1.0, 1.22);
    forgeGroup.add(furnaceGlow);

    const anvil = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.85, 0.65), steelMat);
    anvil.position.set(-1.3, 0.45, 1.7);
    anvil.castShadow = true;
    forgeGroup.add(anvil);

    const forgeLight = new THREE.PointLight(0xff8e3c, 4.2, 13);
    forgeLight.position.set(1.4, 1.6, 2.0);
    forgeGroup.add(forgeLight);

    this.scene.add(forgeGroup);
    this._addBoxObstacle(9.5, -8.5, 3.4, 2.4, '#b8683a');

    // 3. QUARTERMASTER MARKET STALL (SE inside Sanctuary at 9.5, 7.8)
    const marketGroup = new THREE.Group();
    marketGroup.position.set(9.5, 0, 7.8);
    const counter = new THREE.Mesh(new THREE.BoxGeometry(5.2, 1.15, 2.2), woodMat);
    counter.position.y = 0.58;
    counter.castShadow = true;
    marketGroup.add(counter);

    for (const sx of [-2.4, 2.4]) {
      for (const sz of [-1.0, 1.0]) {
        const post = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, 3.1, 6), woodMat);
        post.position.set(sx, 1.55, sz);
        marketGroup.add(post);
      }
    }
    const awning = new THREE.Mesh(new THREE.BoxGeometry(5.8, 0.22, 3.2), canopyMat);
    awning.position.set(0, 3.2, 0);
    awning.rotation.x = -0.14;
    awning.castShadow = true;
    marketGroup.add(awning);

    const crate1 = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.9, 0.9), woodMat);
    crate1.position.set(-1.8, 1.55, 0);
    const crate2 = new THREE.Mesh(new THREE.BoxGeometry(0.75, 0.75, 0.75), woodMat);
    crate2.position.set(1.9, 1.48, -0.2);
    marketGroup.add(crate1, crate2);

    this.scene.add(marketGroup);
    this._addBoxObstacle(9.5, 7.8, 2.9, 1.5, '#4b8a5f');

    // 4. BIO-MEDICAL TENT (SW inside Sanctuary at -9.5, 7.8)
    const medGroup = new THREE.Group();
    medGroup.position.set(-9.5, 0, 7.8);
    const tentBody = new THREE.Mesh(new THREE.CylinderGeometry(2.5, 2.9, 2.8, 6), medicCanvasMat);
    tentBody.position.y = 1.4;
    tentBody.castShadow = true;
    medGroup.add(tentBody);

    const tentCap = new THREE.Mesh(new THREE.ConeGeometry(2.8, 1.35, 6), steelMat);
    tentCap.position.y = 3.45;
    tentCap.castShadow = true;
    medGroup.add(tentCap);

    const medCross = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.32, 0.2), cyanGlowMat);
    medCross.position.set(0, 2.2, 2.65);
    const medCrossV = new THREE.Mesh(new THREE.BoxGeometry(0.32, 1.1, 0.2), cyanGlowMat);
    medCrossV.position.set(0, 2.2, 2.65);
    medGroup.add(medCross, medCrossV);

    this.scene.add(medGroup);
    this._addCircleObstacle(-9.5, 7.8, 2.9);
    this.mapBuildings.push({ x: -9.5, z: 7.8, w: 5.2, d: 5.2, color: '#58b8ad' });

    // Warm Sanctuary Streetlamps around the plaza
    const lampSpots = [[-4.5, -13.5], [4.5, -13.5], [13.5, -3.5], [13.5, 3.5], [-13.5, -3.5], [-13.5, 3.5]];
    for (const [lx, lz] of lampSpots) {
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.12, 3.8, 6), steelMat);
      pole.position.set(lx, 1.9, lz);
      pole.castShadow = true;
      this.scene.add(pole);

      const lantern = new THREE.Mesh(new THREE.OctahedronGeometry(0.26, 0), warmGlowMat);
      lantern.position.set(lx, 3.9, lz);
      this.scene.add(lantern);
      this._addCircleObstacle(lx, lz, 0.35);
    }
  }

  _buildRadiationZones() {
    const steelMat = new THREE.MeshStandardMaterial({ color: 0x4b4f4a, flatShading: true, roughness: 0.85 });
    const concreteMat = new THREE.MeshStandardMaterial({ map: this.concreteTex, color: 0x5d635a, flatShading: true });

    for (let idx = 0; idx < this.radZones.length; idx++) {
      const rz = this.radZones[idx];
      const cy = this.getHeight(rz.x, rz.z);

      const pool = new THREE.Mesh(
        new THREE.CircleGeometry(rz.radius * 0.48, 28),
        new THREE.MeshBasicMaterial({ color: 0x6ef73e, transparent: true, opacity: 0.56 }),
      );
      pool.rotation.x = -Math.PI / 2;
      pool.position.set(rz.x, cy + 0.18, rz.z);
      this.scene.add(pool);

      const ring = new THREE.Mesh(
        new THREE.RingGeometry(rz.radius - 0.25, rz.radius, 48),
        new THREE.MeshBasicMaterial({ color: 0x9bff4d, transparent: true, opacity: 0.45, side: THREE.DoubleSide }),
      );
      ring.rotation.x = -Math.PI / 2;
      ring.position.set(rz.x, cy + 1.05, rz.z);
      this.scene.add(ring);
      this.radRings.push(ring);

      const light = new THREE.PointLight(0x78ff44, 5.5, rz.radius * 2.1);
      light.position.set(rz.x, cy + 3.2, rz.z);
      this.scene.add(light);
      this.radLights.push(light);

      // Rising radioactive spores
      const count = 65;
      const positions = new Float32Array(count * 3);
      const seeds = [];
      for (let i = 0; i < count; i++) {
        const r = Math.sqrt(Math.random()) * rz.radius * 0.9;
        const a = Math.random() * Math.PI * 2;
        const px = rz.x + Math.cos(a) * r;
        const pz = rz.z + Math.sin(a) * r;
        const baseY = this.getHeight(px, pz);
        positions[i * 3] = px;
        positions[i * 3 + 1] = baseY + Math.random() * 5.0;
        positions[i * 3 + 2] = pz;
        seeds.push({ baseY, speed: 0.6 + Math.random() * 1.1 });
      }
      const pGeo = new THREE.BufferGeometry();
      pGeo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
      const spores = new THREE.Points(
        pGeo,
        new THREE.PointsMaterial({ color: 0xbaff66, size: 0.24, transparent: true, opacity: 0.85 }),
      );
      this.scene.add(spores);
      this.sporeSystems.push({ points: spores, seeds });

      // Ruined Reactor Cooling Tower at main Isotope Crater
      if (idx === 0) {
        const sx = rz.x + 11.5;
        const sz = rz.z - 8.5;
        const sy = this.getHeight(sx, sz);
        const silo = new THREE.Mesh(new THREE.CylinderGeometry(4.2, 5.6, 12.5, 12, 1, true), concreteMat);
        silo.position.set(sx, sy + 6.0, sz);
        silo.castShadow = true;
        this.scene.add(silo);
        this._addCircleObstacle(sx, sz, 5.4);
        this.mapBuildings.push({ x: sx, z: sz, w: 10, d: 10, color: '#587846' });

        // Broken industrial pipeline
        const pipe = new THREE.Mesh(new THREE.CylinderGeometry(0.65, 0.65, 9.5, 8), steelMat);
        pipe.rotation.z = Math.PI / 2;
        pipe.rotation.y = 0.6;
        pipe.position.set(rz.x + 5.8, sy + 1.4, rz.z - 4.2);
        pipe.castShadow = true;
        this.scene.add(pipe);
      } else {
        // Ruined substation pylon at Toxic Mire
        const tx = rz.x - 8;
        const tz = rz.z - 6;
        const ty = this.getHeight(tx, tz);
        const station = new THREE.Mesh(new THREE.BoxGeometry(5.5, 4.2, 4.5), concreteMat);
        station.position.set(tx, ty + 2.0, tz);
        station.castShadow = true;
        this.scene.add(station);
        this._addBoxObstacle(tx, tz, 3.0, 2.5, '#596b4d');
      }
    }
  }

  _buildCityRuinsAndOverpass() {
    const concreteMat = new THREE.MeshStandardMaterial({ map: this.concreteTex, color: 0x676b66, flatShading: true, roughness: 0.9 });
    const darkSteelMat = new THREE.MeshStandardMaterial({ color: 0x3f4448, flatShading: true, metalness: 0.45, roughness: 0.6 });
    const rustContainerMat = new THREE.MeshStandardMaterial({ color: 0x804736, flatShading: true, roughness: 0.8 });
    const tealContainerMat = new THREE.MeshStandardMaterial({ color: 0x355c63, flatShading: true, roughness: 0.8 });
    const redBeaconMat = new THREE.MeshBasicMaterial({ color: 0xff5a45 });

    // Broken Highway Overpass in Sunken Overpass (West)
    const deckY = 6.2;
    const pierXs = [-52, -40, -28];
    for (const px of pierXs) {
      const py = this.getHeight(px, 12);
      const pier = new THREE.Mesh(new THREE.BoxGeometry(2.0, deckY + 1.5, 4.8), concreteMat);
      pier.position.set(px, py + deckY * 0.5 - 0.4, 12);
      pier.castShadow = true;
      pier.receiveShadow = true;
      this.scene.add(pier);
      this._addBoxObstacle(px, 12, 1.2, 2.6, '#757874');
    }
    const deck = new THREE.Mesh(new THREE.BoxGeometry(30, 1.1, 7.2), concreteMat);
    deck.position.set(-40, deckY, 12);
    deck.castShadow = true;
    deck.receiveShadow = true;
    this.scene.add(deck);

    // Collapsed angled ramp segment
    const collapsed = new THREE.Mesh(new THREE.BoxGeometry(11, 0.95, 6.8), concreteMat);
    collapsed.position.set(-22.5, 3.2, 12);
    collapsed.rotation.z = -0.45;
    collapsed.castShadow = true;
    this.scene.add(collapsed);

    // Multi-story ruined city buildings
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

      // Floor ledges & dark window recesses for architectural silhouette
      const floors = Math.floor(r.h / 3.4);
      for (let f = 1; f < floors; f++) {
        const ledge = new THREE.Mesh(new THREE.BoxGeometry(r.w + 0.45, 0.3, r.d + 0.45), darkSteelMat);
        ledge.position.y = f * 3.4;
        bGroup.add(ledge);
      }

      // Exposed roof girders & blinking red beacon
      for (let g = -1; g <= 1; g++) {
        const girder = new THREE.Mesh(new THREE.BoxGeometry(0.28, 2.2, 0.28), darkSteelMat);
        girder.position.set(g * (r.w * 0.3), r.h + 0.5, 0);
        bGroup.add(girder);
      }
      const beacon = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.45, 0.45), redBeaconMat);
      beacon.position.set(r.w * 0.35, r.h + 1.5, r.d * 0.3);
      bGroup.add(beacon);

      this.scene.add(bGroup);
      this._addBoxObstacle(r.x, r.z, r.w * 0.5 + 0.3, r.d * 0.5 + 0.3, '#6b6f6a');
    }

    // Shipping containers scattered in the ruin district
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
      this.scene.add(box);
      this._addCircleObstacle(c.x, c.z, 2.4);
    }
  }

  _buildBossArena() {
    const cx = 0;
    const cz = -60;
    const basaltMat = new THREE.MeshStandardMaterial({ color: 0x393446, flatShading: true, roughness: 0.9 });
    const crystalMat = new THREE.MeshStandardMaterial({
      color: 0xc26eff,
      emissive: 0x862be0,
      emissiveIntensity: 1.0,
      flatShading: true,
    });

    // Dramatic stone archway entrance at (0, -41)
    for (const side of [-1, 1]) {
      const px = side * 4.5;
      const pz = -41;
      const py = this.getHeight(px, pz);
      const pillar = new THREE.Mesh(new THREE.BoxGeometry(2.1, 7.2, 2.1), basaltMat);
      pillar.position.set(px, py + 3.4, pz);
      pillar.castShadow = true;
      this.scene.add(pillar);
      this._addCircleObstacle(px, pz, 1.4);

      const capCrystal = new THREE.Mesh(new THREE.OctahedronGeometry(0.65, 0), crystalMat);
      capCrystal.position.set(px, py + 7.6, pz);
      this.scene.add(capCrystal);
    }
    const archTop = new THREE.Mesh(new THREE.BoxGeometry(11.6, 1.3, 2.2), basaltMat);
    archTop.position.set(0, this.getHeight(0, -41) + 7.0, -41);
    archTop.castShadow = true;
    this.scene.add(archTop);

    // Encircling basalt monoliths & violet crystal spires
    const monolithCount = 14;
    for (let i = 0; i < monolithCount; i++) {
      const a = (i / monolithCount) * Math.PI * 2;
      // Leave wide south opening facing Sanctuary
      if (Math.sin(a) > 0.72) continue;
      const mx = cx + Math.cos(a) * 18.5;
      const mz = cz + Math.sin(a) * 18.5;
      const my = this.getHeight(mx, mz);
      const h = 6.5 + (i % 3) * 2.8;
      const mono = new THREE.Mesh(new THREE.ConeGeometry(2.2, h, 5), basaltMat);
      mono.position.set(mx, my + h * 0.45, mz);
      mono.rotation.y = i * 0.8;
      mono.castShadow = true;
      this.scene.add(mono);
      this._addCircleObstacle(mx, mz, 1.9);

      if (i % 2 === 0) {
        const spire = new THREE.Mesh(new THREE.OctahedronGeometry(0.9, 0), crystalMat);
        spire.scale.set(0.7, 2.4, 0.7);
        spire.position.set(mx * 0.92, my + 2.1, mz - Math.sin(a) * 1.4);
        this.scene.add(spire);
      }
    }

    const bossLight = new THREE.PointLight(0xb95cff, 6, 30);
    bossLight.position.set(cx, this.getHeight(cx, cz) + 4.5, cz);
    this.scene.add(bossLight);
  }

  _buildAshwoodAndLandmarks() {
    const barkMat = new THREE.MeshStandardMaterial({ color: 0x3f3227, flatShading: true, roughness: 0.95 });
    const foliageMat = new THREE.MeshStandardMaterial({ color: 0x2e4c3f, flatShading: true, roughness: 0.9 });
    const rockMat = new THREE.MeshStandardMaterial({ color: 0x555952, flatShading: true, roughness: 0.95 });
    const steelMat = new THREE.MeshStandardMaterial({ color: 0x52595e, flatShading: true, metalness: 0.5 });

    // Stylized low-poly Ash Pines across the outskirts
    const treeCoords = [
      [25, 16], [30, 22], [38, 14], [42, 26], [19, 27], [12, 32],
      [34, 34], [48, 22], [54, -4], [46, -12], [22, -26], [14, -34],
      [-14, -32], [-22, -24], [-18, 26], [-10, 34], [6, 36], [26, 38],
      [-42, -38], [20, -48], [-22, -48], [44, -44],
    ];
    for (const [tx, tz] of treeCoords) {
      const ty = this.getHeight(tx, tz);
      const scale = 0.85 + (Math.abs(tx * 7 + tz * 3) % 5) * 0.14;
      const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.18 * scale, 0.36 * scale, 3.2 * scale, 5), barkMat);
      trunk.position.set(tx, ty + 1.5 * scale, tz);
      trunk.castShadow = true;
      this.scene.add(trunk);

      const tier1 = new THREE.Mesh(new THREE.ConeGeometry(1.65 * scale, 3.1 * scale, 6), foliageMat);
      tier1.position.set(tx, ty + 3.5 * scale, tz);
      tier1.castShadow = true;
      const tier2 = new THREE.Mesh(new THREE.ConeGeometry(1.15 * scale, 2.5 * scale, 6), foliageMat);
      tier2.position.set(tx, ty + 5.2 * scale, tz);
      tier2.castShadow = true;
      this.scene.add(tier1, tier2);
      this._addCircleObstacle(tx, tz, 0.55 * scale);
    }

    // Boulder clusters
    const rocks = [
      [22, 4, 1.5], [31, 4, 1.8], [-22, -14, 1.6], [18, -16, 1.4],
      [-12, -26, 1.7], [8, 26, 1.9], [-36, 36, 2.2], [52, 32, 2.4],
    ];
    for (const [rx, rz, rs] of rocks) {
      const ry = this.getHeight(rx, rz);
      const rock = new THREE.Mesh(new THREE.DodecahedronGeometry(rs, 0), rockMat);
      rock.scale.set(1.2, 0.72, 1.0);
      rock.position.set(rx, ry + rs * 0.4, rz);
      rock.rotation.set(0.2, rx, 0.1);
      rock.castShadow = true;
      rock.receiveShadow = true;
      this.scene.add(rock);
      this._addCircleObstacle(rx, rz, rs * 0.95);
    }

    // Tall Communications Relay Tower landmark in SE Ashwood (38, 32)
    const rtx = 38;
    const rtz = 32;
    const rty = this.getHeight(rtx, rtz);
    const towerBase = new THREE.Mesh(new THREE.CylinderGeometry(0.6, 2.4, 18, 4), steelMat);
    towerBase.position.set(rtx, rty + 8.8, rtz);
    towerBase.castShadow = true;
    this.scene.add(towerBase);

    const towerBeacon = new THREE.Mesh(
      new THREE.SphereGeometry(0.45, 8, 8),
      new THREE.MeshBasicMaterial({ color: 0xff5a45 }),
    );
    towerBeacon.position.set(rtx, rty + 18.2, rtz);
    this.scene.add(towerBeacon);
    this._addCircleObstacle(rtx, rtz, 2.4);
    this.mapBuildings.push({ x: rtx, z: rtz, w: 4.5, d: 4.5, color: '#78848c' });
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
          // Inside box: push out along nearest face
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
      this.safeRing.material.opacity = 0.34 + Math.sin(elapsed * 2.2) * 0.14;
    }

    for (const p of this.animatedProps) {
      if (p.type === 'spinBob') {
        p.mesh.rotation.y = elapsed * 1.1;
        p.mesh.position.y = p.baseY + Math.sin(elapsed * 2.2) * 0.25;
      } else if (p.type === 'gyro') {
        p.mesh.rotation.x = elapsed * 0.9;
        p.mesh.rotation.y = elapsed * 0.6;
      } else if (p.type === 'radar') {
        p.mesh.rotation.y = elapsed * 0.7;
      }
    }

    for (let i = 0; i < this.radLights.length; i++) {
      this.radLights[i].intensity = 5.0 + Math.sin(elapsed * 3.4 + i) * 1.3;
      this.radRings[i].material.opacity = 0.34 + Math.sin(elapsed * 2.4 + i) * 0.12;
    }

    for (const sys of this.sporeSystems) {
      const attr = sys.points.geometry.attributes.position;
      for (let i = 0; i < sys.seeds.length; i++) {
        let y = attr.getY(i) + sys.seeds[i].speed * dt;
        if (y > sys.seeds[i].baseY + 5.2) y = sys.seeds[i].baseY + 0.15;
        attr.setY(i, y);
      }
      attr.needsUpdate = true;
    }
  }
}
