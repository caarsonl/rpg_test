import * as THREE from 'three';
import { createScavengerMesh } from '../world/ProceduralAssets.js?v=5.1';

const AI_RUNNER_SPECS = [
  { name: 'Kira-9', title: 'Striker', coat: 0x2c4a52, visor: 0x68fff0, blade: 0x68fff0, homeX: 54, homeZ: 28 },
  { name: 'Valkyr', title: 'Vanguard', coat: 0x6b2f2c, visor: 0xff944d, blade: 0xffa64d, homeX: -72, homeZ: 26 },
  { name: 'Dax-Glow', title: 'Rad-Weaver', coat: 0x3b5228, visor: 0xa8ff4a, blade: 0x9eff4a, homeX: 96, homeZ: -54 },
  { name: 'Nox-4', title: 'Ranger', coat: 0x4b3161, visor: 0xdf87ff, blade: 0xd06cff, homeX: -92, homeZ: -78 },
  { name: 'Sable', title: 'Scout', coat: 0x6e5b24, visor: 0xffe047, blade: 0xffe066, homeX: 18, homeZ: 120 },
  { name: 'Orlov', title: 'Veteran', coat: 0x394b46, visor: 0x7effb2, blade: 0x68fff0, homeX: -12, homeZ: -102 },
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

      const y = terrain.getHeight(spec.homeX, spec.homeZ);
      meshParts.root.position.set(spec.homeX, y, spec.homeZ);
      scene.add(meshParts.root);

      return {
        id: `ai_runner_${idx}`,
        ...spec,
        meshParts,
        mesh: meshParts.root,
        boltMat: new THREE.MeshBasicMaterial({ color: spec.blade }),
        position: new THREE.Vector3(spec.homeX, y, spec.homeZ),
        home: new THREE.Vector3(spec.homeX, y, spec.homeZ),
        patrolTarget: new THREE.Vector3(spec.homeX + 8, y, spec.homeZ + 8),
        facingYaw: Math.random() * Math.PI * 2,
        attackCooldown: 0,
        animTime: Math.random() * 10,
      };
    });
  }

  _pickPatrol(r) {
    const a = Math.random() * Math.PI * 2;
    const dist = 10 + Math.random() * 24;
    r.patrolTarget.set(r.home.x + Math.cos(a) * dist, 0, r.home.z + Math.sin(a) * dist);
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
      const distPlayer = r.position.distanceTo(player.position);
      if (distPlayer > 140) continue; // Sleep far AI runners for smooth performance

      r.attackCooldown = Math.max(0, r.attackCooldown - dt);

      // Find nearest living non-boss mutant within 20 units
      let target = null;
      let bestD = 20;
      for (const e of enemies) {
        if (e.isDead || e.isBoss || e.isRiftEnemy) continue;
        const d = e.position.distanceTo(r.position);
        if (d < bestD) {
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
        }
        if (dist > 6.5) {
          r.position.addScaledVector(toE.normalize(), 6.2 * dt);
          moving = true;
        }
        if (r.attackCooldown <= 0 && dist < 16) {
          r.attackCooldown = 1.35 + Math.random() * 0.45;
          const dir = toE.normalize();
          const mesh = new THREE.Mesh(this.boltGeo, r.boltMat);
          mesh.position.copy(r.position).add(new THREE.Vector3(0, 1.35, 0));
          this.scene.add(mesh);
          this.bolts.push({ mesh, dir, target, color: r.blade, life: 0.9, dmg: 14 + Math.floor((player.level || 1) * 2.5) });
        }
      } else {
        const toP = r.patrolTarget.clone().sub(r.position).setY(0);
        if (toP.length() < 2.0) {
          this._pickPatrol(r);
        } else {
          toP.normalize();
          r.position.addScaledVector(toP, 4.4 * dt);
          r.facingYaw = Math.atan2(toP.x, toP.z);
          moving = true;
        }
      }

      this.terrain.resolveObstacles(r.position, 0.55);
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
      b.mesh.position.addScaledVector(b.dir, 26 * dt);
      let hit = false;
      if (b.target && !b.target.isDead) {
        const d = Math.hypot(b.mesh.position.x - b.target.position.x, b.mesh.position.z - b.target.position.z);
        if (d < (b.target.radius || 0.8) + 0.55) {
          b.target.takeDamage(b.dmg, b.mesh.position, 0.35, false);
          this.vfx?.spawnHitSparks(b.mesh.position, b.color, false);
          hit = true;
        }
      }
      if (hit || b.life <= 0) {
        this.scene.remove(b.mesh);
        this.bolts.splice(i, 1);
      }
    }
  }
}
