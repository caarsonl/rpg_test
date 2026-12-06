import * as THREE from 'three';
import { createGroundTexture } from './ProceduralAssets.js';

export class Terrain {
  constructor(scene) {
    this.scene = scene;
    this.worldHalfSize = 62;
    this.radCenter = new THREE.Vector3(14, 0, -12);
    this.radRadius = 9.5;
    this.obstacles = [];

    this._buildTerrain();
    this._buildRadiationZone();
    this._buildRuins();
  }

  getHeight(x, z) {
    const distOrigin = Math.hypot(x, z);
    const campFlatten = THREE.MathUtils.smoothstep(distOrigin, 4, 14);
    const rolling =
      (Math.sin(x * 0.07) * Math.cos(z * 0.065) * 1.8 +
        Math.sin(x * 0.16 + z * 0.13) * 0.55) *
      campFlatten;

    const dRad = Math.hypot(x - this.radCenter.x, z - this.radCenter.z);
    const crater = dRad < this.radRadius * 1.3
      ? -1.4 * Math.cos((dRad / (this.radRadius * 1.3)) * (Math.PI / 2))
      : 0;

    return rolling + crater;
  }

  getRadiationRate(pos) {
    const d = Math.hypot(pos.x - this.radCenter.x, pos.z - this.radCenter.z);
    if (d > this.radRadius) return 0;
    const intensity = 1 - d / this.radRadius;
    return 6 + intensity * 16;
  }

  _buildTerrain() {
    const size = 140;
    const segs = 96;
    const geo = new THREE.PlaneGeometry(size, size, segs, segs);
    geo.rotateX(-Math.PI / 2);

    const pos = geo.attributes.position;
    const colors = [];
    const colAsh = new THREE.Color(0x4c5247);
    const colRidge = new THREE.Color(0x5f5a4b);
    const colToxic = new THREE.Color(0x3a6b2d);
    const tmp = new THREE.Color();

    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const z = pos.getZ(i);
      const y = this.getHeight(x, z);
      pos.setY(i, y);

      const dRad = Math.hypot(x - this.radCenter.x, z - this.radCenter.z);
      const radBlend = 1 - THREE.MathUtils.smoothstep(dRad, this.radRadius * 0.45, this.radRadius * 1.1);
      const heightBlend = THREE.MathUtils.clamp((y + 0.5) / 2.6, 0, 1);
      tmp.copy(colAsh).lerp(colRidge, heightBlend).lerp(colToxic, radBlend);
      colors.push(tmp.r, tmp.g, tmp.b);
    }

    geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
    geo.computeVertexNormals();

    const mat = new THREE.MeshStandardMaterial({
      map: createGroundTexture(),
      vertexColors: true,
      roughness: 0.94,
      metalness: 0.05,
      flatShading: true,
    });

    const mesh = new THREE.Mesh(geo, mat);
    mesh.receiveShadow = true;
    this.scene.add(mesh);
  }

  _buildRadiationZone() {
    const cy = this.getHeight(this.radCenter.x, this.radCenter.z);
    this.radCenter.y = cy;

    const pool = new THREE.Mesh(
      new THREE.CircleGeometry(this.radRadius * 0.52, 24),
      new THREE.MeshBasicMaterial({ color: 0x72f542, transparent: true, opacity: 0.52 }),
    );
    pool.rotation.x = -Math.PI / 2;
    pool.position.set(this.radCenter.x, cy + 0.14, this.radCenter.z);
    this.scene.add(pool);

    this.radRing = new THREE.Mesh(
      new THREE.RingGeometry(this.radRadius - 0.22, this.radRadius, 48),
      new THREE.MeshBasicMaterial({ color: 0x9bff4d, transparent: true, opacity: 0.45, side: THREE.DoubleSide }),
    );
    this.radRing.rotation.x = -Math.PI / 2;
    this.radRing.position.set(this.radCenter.x, cy + 0.7, this.radCenter.z);
    this.scene.add(this.radRing);

    this.radLight = new THREE.PointLight(0x78ff44, 5, 22);
    this.radLight.position.set(this.radCenter.x, cy + 2.5, this.radCenter.z);
    this.scene.add(this.radLight);

    const count = 90;
    const positions = new Float32Array(count * 3);
    this.sporeSeeds = [];
    for (let i = 0; i < count; i++) {
      const r = Math.sqrt(Math.random()) * this.radRadius * 0.92;
      const a = Math.random() * Math.PI * 2;
      const px = this.radCenter.x + Math.cos(a) * r;
      const pz = this.radCenter.z + Math.sin(a) * r;
      const py = this.getHeight(px, pz) + Math.random() * 4.5;
      positions[i * 3] = px;
      positions[i * 3 + 1] = py;
      positions[i * 3 + 2] = pz;
      this.sporeSeeds.push({ baseY: this.getHeight(px, pz), speed: 0.6 + Math.random() * 1.1 });
    }
    const pGeo = new THREE.BufferGeometry();
    pGeo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    this.spores = new THREE.Points(
      pGeo,
      new THREE.PointsMaterial({ color: 0xbaff66, size: 0.22, transparent: true, opacity: 0.85 }),
    );
    this.scene.add(this.spores);
  }

  _buildRuins() {
    const concreteMat = new THREE.MeshStandardMaterial({ color: 0x5e625d, flatShading: true, roughness: 0.9 });
    const barkMat = new THREE.MeshStandardMaterial({ color: 0x3b3128, flatShading: true, roughness: 0.95 });

    const pillarSpots = [
      [-10, -8, 4.2], [-13, -6, 2.8], [6, 12, 3.6], [25, -4, 4.5], [-18, 14, 3.4],
    ];
    for (const [x, z, h] of pillarSpots) {
      const y = this.getHeight(x, z);
      const pillar = new THREE.Mesh(new THREE.BoxGeometry(1.4, h, 1.4), concreteMat);
      pillar.position.set(x, y + h / 2 - 0.1, z);
      pillar.rotation.y = (x + z) * 0.2;
      pillar.castShadow = true;
      pillar.receiveShadow = true;
      this.scene.add(pillar);
      this.obstacles.push({ x, z, radius: 1.05 });
    }

    const treeSpots = [
      [-8, 9], [11, 8], [-15, -18], [22, -22], [-4, -18],
    ];
    for (const [x, z] of treeSpots) {
      const y = this.getHeight(x, z);
      const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.36, 3.6, 5), barkMat);
      trunk.position.set(x, y + 1.7, z);
      trunk.rotation.z = ((x % 3) - 1) * 0.08;
      trunk.castShadow = true;
      this.scene.add(trunk);
      this.obstacles.push({ x, z, radius: 0.5 });
    }
  }

  resolveObstacles(pos, entityRadius = 0.55) {
    pos.x = THREE.MathUtils.clamp(pos.x, -this.worldHalfSize, this.worldHalfSize);
    pos.z = THREE.MathUtils.clamp(pos.z, -this.worldHalfSize, this.worldHalfSize);
    for (const obs of this.obstacles) {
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
  }

  update(dt, elapsed) {
    this.radLight.intensity = 4.5 + Math.sin(elapsed * 3.5) * 1.2;
    this.radRing.material.opacity = 0.35 + Math.sin(elapsed * 2.5) * 0.12;

    const attr = this.spores.geometry.attributes.position;
    for (let i = 0; i < this.sporeSeeds.length; i++) {
      let y = attr.getY(i) + this.sporeSeeds[i].speed * dt;
      if (y > this.sporeSeeds[i].baseY + 4.8) y = this.sporeSeeds[i].baseY + 0.15;
      attr.setY(i, y);
    }
    attr.needsUpdate = true;
  }
}
