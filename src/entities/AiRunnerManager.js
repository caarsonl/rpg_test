import * as THREE from 'three';
import { createScavengerMesh } from '../world/ProceduralAssets.js?v=5.2';

const AI_RUNNER_SPECS = [
  { name: 'Kira-9', title: 'Striker', coat: 0x2c4a52, visor: 0x68fff0, blade: 0x68fff0, homeX: 54, homeZ: 28 },
  { name: 'Valkyr', title: 'Vanguard', coat: 0x6b2f2c, visor: 0xff944d, blade: 0xffa64d, homeX: -72, homeZ: 26 },
  { name: 'Dax-Glow', title: 'Rad-Weaver', coat: 0x3b5228, visor: 0xa8ff4a, blade: 0x9eff4a, homeX: 96, homeZ: -54 },
  { name: 'Nox-4', title: 'Ranger', coat: 0x4b3161, visor: 0xdf87ff, blade: 0xd06cff, homeX: -92, homeZ: -78 },
  { name: 'Sable', title: 'Scout', coat: 0x6e5b24, visor: 0xffe047, blade: 0xffe066, homeX: 18, homeZ: 120 },
  { name: 'Orlov', title: 'Veteran', coat: 0x394b46, visor: 0x7effb2, blade: 0x68fff0, homeX: -12, homeZ: -96 },
];

const CHATTER_LINES = [
  'Spotted a Supply Cache tucked behind the highway piers!',
  'Geiger is spiking near the Meltdown Cooling Towers — pack Chelation Tonics!',
  'Just cleared Rift I — pulled a Volt Chain Prism gem!',
  'Anyone pushing the Crater Matriarch? Watch the ground telegraph before slamming!',
  'Cherenkov Night loot bonus is crazy good out in the Mire.',
  'Tip: Shoot the yellow radiation barrels when mutant packs swarm around them!',
  'My BIT-07 drone on Rad-Mortar mode shreds Spore Hound packs.',
  'Upgraded my Hover-Skiff turbo — cruising across the basin in seconds!',
];

/**
 * Friendly AI Wasteland Runners that roam the 10x basin, fight monsters,
 * and post lively MMO callouts — giving rich single-player MMORPG atmosphere.
 */
export class AiRunnerManager {
  constructor(scene, terrain, vfx, activityFeed) {
    this.scene = scene;
    this.terrain = terrain;
    this.vfx = vfx;
    this.activityFeed = activityFeed;

    this.bolts = [];
    this.boltGeo = new THREE.SphereGeometry(0.18, 8, 8);
    this.chatterTimer = 14;

    this.runners = AI_RUNNER_SPECS.map((spec, idx) => {
      const meshParts = createScavengerMesh();
      meshParts.coatMat.color.setHex(spec.coat);
      meshParts.visorMat.color.setHex(spec.visor);
      meshParts.visorMat.emissive.setHex(spec.visor);
      meshParts.bladeMat.color.setHex(spec.blade);
      if (meshParts.bladeEdgeMat) {
        meshParts.bladeEdgeMat.color.setHex(spec.blade);
        meshParts.bladeEdgeMat.emissive.setHex(spec.blade);
      }

      const startPos = new THREE.Vector3(spec.homeX, 0, spec.homeZ);
      terrain.resolveObstacles(startPos, 0.7);
      const y = terrain.getHeight(startPos.x, startPos.z);
      startPos.y = y;
      meshParts.root.position.copy(startPos);
      scene.add(meshParts.root);

      const runner = {
        id: `ai_runner_${idx}`,
        ...spec,
        meshParts,
        mesh: meshParts.root,
        boltMat: new THREE.MeshBasicMaterial({ color: spec.blade }),
        position: startPos.clone(),
        home: startPos.clone(),
        patrolTarget: startPos.clone(),
        patrolTimer: 0,
        facingYaw: Math.random() * Math.PI * 2,
        attackCooldown: 0,
        animTime: Math.random() * 10,
      };
      this._pickPatrol(runner);
      return runner;
    });
  }

  _pickPatrol(r) {
    for (let attempt = 0; attempt < 12; attempt++) {
      const a = Math.random() * Math.PI * 2;
      const dist = 10 + Math.random() * 24;
      const tx = r.home.x + Math.cos(a) * dist;
      const tz = r.home.z + Math.sin(a) * dist;
      if (this.terrain.isPointBlocked(tx, tz, 0.65)) continue;
      if (this.terrain.isInSafeZone({ x: tx, z: tz })) continue;
      r.patrolTarget.set(tx, this.terrain.getHeight(tx, tz), tz);
      r.patrolTimer = 9 + Math.random() * 5;
      return;
    }
    r.patrolTarget.copy(r.home);
    r.patrolTimer = 5;
  }

  update(dt, elapsed, player, enemies) {
    // Periodic simulated MMO callouts so the solo world feels alive
    this.chatterTimer -= dt;
    if (this.chatterTimer <= 0) {
      this.chatterTimer = 26 + Math.random() * 20;
      const speaker = this.runners[Math.floor(Math.random() * this.runners.length)];
      const line = CHATTER_LINES[Math.floor(Math.random() * CHATTER_LINES.length)];
      this.activityFeed?.push('RUNNER', `${speaker.name}: "${line}"`, '#b8f4ff');
    }

    for (const r of this.runners) {
      const distPlayer = Math.hypot(r.position.x - player.position.x, r.position.z - player.position.z);
      if (distPlayer > 140) continue; // Sleep far AI runners for smooth performance

      r.attackCooldown = Math.max(0, r.attackCooldown - dt);

      // Find nearest living non-boss mutant within 20 units with clear LOS
      let target = null;
      let bestD = 20;
      for (const e of enemies) {
        if (e.isDead || e.isBoss || e.isRiftEnemy) continue;
        const d = Math.hypot(e.position.x - r.position.x, e.position.z - r.position.z);
        if (d < bestD && this.terrain.hasLineOfSight(r.position, e.position, 0.12)) {
          bestD = d;
          target = e;
        }
      }

      let moving = false;
      if (target) {
        const toE = target.position.clone().sub(r.position).setY(0);
        const dist = toE.length();
        if (dist > 0.01) {
          r.facingYaw = Math.atan2(toE.x, toE.z);
          toE.normalize();
          if (dist > 6.5) {
            r.position.addScaledVector(toE, 6.2 * dt);
            moving = true;
          }
          if (r.attackCooldown <= 0 && dist < 16) {
            r.attackCooldown = 1.35 + Math.random() * 0.45;
            const mesh = new THREE.Mesh(this.boltGeo, r.boltMat);
            const boltY = this.terrain.getHeight(r.position.x, r.position.z) + 1.3;
            mesh.position.set(r.position.x, boltY, r.position.z);
            this.scene.add(mesh);
            this.bolts.push({ mesh, dir: toE.clone(), color: r.blade, life: 0.9, dmg: 14 + Math.floor((player.level || 1) * 2.5) });
          }
        }
      } else {
        r.patrolTimer -= dt;
        const toP = r.patrolTarget.clone().sub(r.position).setY(0);
        if (toP.length() < 2.0 || r.patrolTimer <= 0) {
          this._pickPatrol(r);
        } else if (toP.lengthSq() > 0.0001) {
          toP.normalize();
          r.position.addScaledVector(toP, 4.4 * dt);
          r.facingYaw = Math.atan2(toP.x, toP.z);
          moving = true;
        }
      }

      this.terrain.resolveObstacles(r.position, 0.58);
      r.position.y = this.terrain.getHeight(r.position.x, r.position.z);
      r.mesh.position.copy(r.position);
      r.mesh.rotation.y = r.facingYaw;

      r.animTime += dt * (moving ? 10 : 2.2);
      const swing = moving ? Math.sin(r.animTime) * 0.55 : 0;
      r.meshParts.leftLeg.rotation.x = swing;
      r.meshParts.rightLeg.rotation.x = -swing;
      if (r.meshParts.leftArm) r.meshParts.leftArm.rotation.x = -swing * 0.7;
    }

    for (let i = this.bolts.length - 1; i >= 0; i--) {
      const b = this.bolts[i];
      b.life -= dt;
      const moveDist = 26 * dt;
      const steps = Math.max(1, Math.ceil(moveDist / 0.45));
      const stepLen = moveDist / steps;
      let hit = false;

      for (let s = 0; s < steps && !hit; s++) {
        const nx = b.mesh.position.x + b.dir.x * stepLen;
        const nz = b.mesh.position.z + b.dir.z * stepLen;
        const ny = this.terrain.getHeight(nx, nz) + 1.3;
        b.mesh.position.set(nx, ny, nz);

        if (this.terrain.isPointBlocked(nx, nz, 0.22)) {
          this.vfx?.spawnHitSparks(b.mesh.position, b.color, false);
          hit = true;
          break;
        }

        for (const e of enemies) {
          if (e.isDead || e.isBoss || e.isRiftEnemy) continue;
          const d = Math.hypot(nx - e.position.x, nz - e.position.z);
          const yDiff = Math.abs(ny - (e.position.y + 1.0));
          if (d < (e.radius || 0.8) + 0.25 && yDiff < 2.0) {
            e.takeDamage(b.dmg, b.mesh.position, 0.35, false);
            this.vfx?.spawnHitSparks(b.mesh.position, b.color, false);
            hit = true;
            break;
          }
        }
      }

      if (hit || b.life <= 0) {
        this.scene.remove(b.mesh);
        this.bolts.splice(i, 1);
      }
    }
  }
}
