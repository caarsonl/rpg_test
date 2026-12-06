import * as THREE from 'three';

/**
 * BIT-07 AI Combat Companion Drone (v4.0):
 * Supports 3 Garage Modes:
 *  - 'laser': Rapid precision single-target isotope bolts
 *  - 'plasma': Explosive AoE radioactive mortar splash
 *  - 'healer': Periodically repairs player HP and scrubs Radiation
 * Scales with Drone Tier (Lv. 1–5) + BIT-07 Overclock talent.
 */
export class CompanionDrone {
  constructor(scene, terrain, sound, vfx, progression = null) {
    this.scene = scene;
    this.terrain = terrain;
    this.sound = sound;
    this.vfx = vfx;
    this.progression = progression;

    this.position = new THREE.Vector3(2, 2.5, 10);
    this.fireCooldown = 0;
    this.healCooldown = 0;
    this.bolts = [];
    this.boltGeo = new THREE.SphereGeometry(0.15, 8, 8);
    this.laserMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(0.6, 2.2, 2.4) });
    this.plasmaMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(1.3, 2.6, 0.45) });

    this._buildMesh();
  }

  _buildMesh() {
    this.root = new THREE.Group();
    const hullMat = new THREE.MeshStandardMaterial({ color: 0x3b4d54, metalness: 0.68, roughness: 0.28 });
    this.eyeMat = new THREE.MeshStandardMaterial({ color: 0x7effef, emissive: 0x4ef5e2, emissiveIntensity: 2.8 });
    this.ringMat = new THREE.MeshBasicMaterial({
      color: 0x68fff0,
      transparent: true,
      opacity: 0.65,
      side: THREE.DoubleSide,
    });

    const core = new THREE.Mesh(new THREE.OctahedronGeometry(0.36, 1), hullMat);
    this.root.add(core);

    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.16, 8, 8), this.eyeMat);
    eye.position.set(0, 0, 0.28);
    this.root.add(eye);

    this.ring = new THREE.Mesh(new THREE.RingGeometry(0.42, 0.52, 16), this.ringMat);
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

    const mode = this.progression?.droneMode || 'laser';
    const tier = this.progression?.droneTier || 1;
    const tierMult = 1 + (tier - 1) * 0.28;

    const modeHex = mode === 'plasma' ? 0xa8ff4a : mode === 'healer' ? 0x7effb2 : 0x68fff0;
    this.eyeMat.color.setHex(modeHex);
    this.eyeMat.emissive.setHex(modeHex);
    this.ringMat.color.setHex(modeHex);

    // Hover smoothly over player's right shoulder
    const offsetAngle = player.facingYaw - 0.85;
    const targetX = player.position.x + Math.sin(offsetAngle) * 2.0;
    const targetZ = player.position.z + Math.cos(offsetAngle) * 2.0;
    const targetY = player.position.y + 2.35 + Math.sin(elapsed * 3.4) * 0.22;

    this.position.lerp(new THREE.Vector3(targetX, targetY, targetZ), Math.min(1, dt * 6.5));
    this.root.position.copy(this.position);
    this.ring.rotation.z += dt * (3.2 + tier * 0.5);

    // Bio-Medic Healer Mode: periodic HP repair + radiation scrub!
    this.healCooldown = Math.max(0, this.healCooldown - dt);
    if (mode === 'healer' && !player.isDead && this.healCooldown <= 0 && (player.hp < player.maxHp || player.radiation > 12)) {
      this.healCooldown = Math.max(3.2, 6.2 - tier * 0.55);
      const healAmt = Math.round((14 + tier * 7) * (player.stats.droneMult || 1));
      player.hp = Math.min(player.maxHp, player.hp + healAmt);
      player.radiation = Math.max(0, player.radiation - (6 + tier * 2));
      this.vfx?.spawnHealBurst(player.position, 0x7effb2, 10);
      player.hud?.spawnFloatingText(player.position.clone().add(new THREE.Vector3(0, 2.3, 0)), `BIT-07 +${healAmt} HP`, '#7effb2');
    }

    // Combat targeting (Laser & Plasma fire aggressively; Healer still fires defensive light bolts)
    this.fireCooldown = Math.max(0, this.fireCooldown - dt);
    let targetEnemy = null;
    let bestD = 20;
    if (!player.isDead && !this.terrain.isInSafeZone(player.position)) {
      for (const e of enemies) {
        if (e.isDead) continue;
        const d = e.position.distanceTo(player.position);
        if (d < bestD && (e.state !== 'PATROL' || d < 14 || e.isRiftEnemy)) {
          bestD = d;
          targetEnemy = e;
        }
      }
    }

    if (targetEnemy) {
      const lookPos = targetEnemy.position.clone().add(new THREE.Vector3(0, 1.2, 0));
      this.root.lookAt(lookPos);

      if (this.fireCooldown <= 0) {
        const talentMult = (player.stats.droneMult || 1) * tierMult;
        const baseCd = mode === 'plasma' ? 1.45 : mode === 'healer' ? 1.55 : 0.95;
        this.fireCooldown = Math.max(0.36, baseCd / Math.sqrt(talentMult));

        const dir = lookPos.sub(this.position).normalize();
        const isPlasma = mode === 'plasma';
        const mesh = new THREE.Mesh(this.boltGeo, isPlasma ? this.plasmaMat : this.laserMat);
        if (isPlasma) mesh.scale.setScalar(1.65);
        mesh.position.copy(this.position);
        this.scene.add(mesh);

        const modeDmgMult = isPlasma ? 1.25 : mode === 'healer' ? 0.65 : 1.0;
        const dmg = Math.max(8, Math.round((player.stats.rangedAtk * 0.45 + player.level * 3) * talentMult * modeDmgMult));
        this.bolts.push({ mesh, dir, target: targetEnemy, dmg, isPlasma, life: 1.0 });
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
      b.mesh.position.addScaledVector(b.dir, (b.isPlasma ? 24 : 32) * dt);

      let hit = false;
      for (const e of enemies) {
        if (e.isDead) continue;
        const dx = b.mesh.position.x - e.position.x;
        const dz = b.mesh.position.z - e.position.z;
        const r = (e.radius || 0.75) + (b.isPlasma ? 0.7 : 0.45);
        if (dx * dx + dz * dz < r * r) {
          if (b.isPlasma) {
            // Explosive AoE splash hitting pack!
            for (const other of enemies) {
              if (!other.isDead && other.position.distanceTo(b.mesh.position) <= 5.2) {
                other.takeDamage(b.dmg, b.mesh.position, 0.5, false);
              }
            }
            this.vfx?.spawnHitSparks(b.mesh.position, 0xa8ff4a, true);
          } else {
            e.takeDamage(b.dmg, this.position, 0.2, false);
            this.vfx?.spawnHitSparks(b.mesh.position, 0x68fff0, false);
          }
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
