import * as THREE from 'three';

/**
 * BIT-07 AI Combat Companion Drone:
 * Floats beside the player, fires cyan isotope lasers at nearby threats,
 * and helps vacuum loot beams across the wasteland.
 */
export class CompanionDrone {
  constructor(scene, terrain, sound, vfx) {
    this.scene = scene;
    this.terrain = terrain;
    this.sound = sound;
    this.vfx = vfx;

    this.position = new THREE.Vector3(2, 2.5, 10);
    this.fireCooldown = 0;
    this.bolts = [];
    this.boltGeo = new THREE.SphereGeometry(0.14, 8, 8);
    this.boltMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(0.6, 2.2, 2.4) });

    this._buildMesh();
  }

  _buildMesh() {
    this.root = new THREE.Group();
    const hullMat = new THREE.MeshStandardMaterial({ color: 0x3b4d54, metalness: 0.68, roughness: 0.28 });
    const eyeMat = new THREE.MeshStandardMaterial({ color: 0x7effef, emissive: 0x4ef5e2, emissiveIntensity: 2.8 });
    const ringMat = new THREE.MeshBasicMaterial({
      color: 0x68fff0,
      transparent: true,
      opacity: 0.6,
      side: THREE.DoubleSide,
    });

    const core = new THREE.Mesh(new THREE.OctahedronGeometry(0.36, 1), hullMat);
    this.root.add(core);

    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.16, 8, 8), eyeMat);
    eye.position.set(0, 0, 0.28);
    this.root.add(eye);

    this.ring = new THREE.Mesh(new THREE.RingGeometry(0.42, 0.52, 16), ringMat);
    this.ring.rotation.x = Math.PI / 2;
    this.root.add(this.ring);

    for (const sx of [-0.42, 0.42]) {
      const fin = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.08, 0.34), hullMat);
      fin.position.set(sx, 0.05, -0.05);
      this.root.add(fin);
    }

    this.scene.add(this.root);
  }

  update(dt, elapsed, player, enemies) {
    if (!player) return;

    // Hover smoothly over player's right shoulder
    const offsetAngle = player.facingYaw - 0.85;
    const targetX = player.position.x + Math.sin(offsetAngle) * 2.0;
    const targetZ = player.position.z + Math.cos(offsetAngle) * 2.0;
    const targetY = player.position.y + 2.35 + Math.sin(elapsed * 3.4) * 0.22;

    this.position.lerp(new THREE.Vector3(targetX, targetY, targetZ), Math.min(1, dt * 6.5));
    this.root.position.copy(this.position);
    this.ring.rotation.z += dt * 3.5;

    // Find closest living enemy within 18 units (only fires outside safe zones)
    this.fireCooldown = Math.max(0, this.fireCooldown - dt);
    let targetEnemy = null;
    let bestD = 18;
    if (!player.isDead && !this.terrain.isInSafeZone(player.position)) {
      for (const e of enemies) {
        if (e.isDead) continue;
        // Engage enemies that are nearby or already chasing the player
        const d = e.position.distanceTo(player.position);
        if (d < bestD && (e.state !== 'PATROL' || d < 12.5)) {
          bestD = d;
          targetEnemy = e;
        }
      }
    }

    if (targetEnemy) {
      const lookPos = targetEnemy.position.clone().add(new THREE.Vector3(0, 1.2, 0));
      this.root.lookAt(lookPos);

      if (this.fireCooldown <= 0) {
        const mult = player.stats.droneMult || 1;
        this.fireCooldown = Math.max(0.45, 1.15 / Math.sqrt(mult));
        const dir = lookPos.sub(this.position).normalize();
        const mesh = new THREE.Mesh(this.boltGeo, this.boltMat);
        mesh.position.copy(this.position);
        this.scene.add(mesh);
        const dmg = Math.max(6, Math.round((player.stats.rangedAtk * 0.42 + player.level * 2.5) * mult));
        this.bolts.push({ mesh, dir, target: targetEnemy, dmg, life: 0.9 });
      }
    } else {
      this.root.rotation.y = player.facingYaw;
    }

    for (let i = this.bolts.length - 1; i >= 0; i--) {
      const b = this.bolts[i];
      b.life -= dt;
      if (b.target && !b.target.isDead) {
        const aim = b.target.position.clone().add(new THREE.Vector3(0, 1.1, 0)).sub(b.mesh.position);
        if (aim.lengthSq() > 0.01) b.dir.lerp(aim.normalize(), Math.min(1, dt * 12)).normalize();
      }
      b.mesh.position.addScaledVector(b.dir, 30 * dt);

      let hit = false;
      for (const e of enemies) {
        if (e.isDead) continue;
        const dx = b.mesh.position.x - e.position.x;
        const dz = b.mesh.position.z - e.position.z;
        const r = (e.radius || 0.75) + 0.45;
        if (dx * dx + dz * dz < r * r) {
          e.takeDamage(b.dmg, this.position, 0.2, false);
          this.vfx?.spawnHitSparks(b.mesh.position, 0x68fff0, false);
          hit = true;
          break;
        }
      }

      if (hit || b.life <= 0) {
        this.scene.remove(b.mesh);
        this.bolts.splice(i, 1);
      }
    }
  }
}
