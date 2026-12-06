import * as THREE from 'three';
import { createEnemyMesh } from '../world/ProceduralAssets.js';

const ARCHETYPES = {
  spore_hound: {
    name: 'Spore Hound',
    level: 1,
    maxHp: 75,
    damage: 11,
    speed: 4.8,
    patrolSpeed: 2.5,
    aggroRange: 13,
    attackRange: 2.6,
    radius: 0.65,
    xpReward: 34,
    respawnSec: 18,
    drop: { label: 'Spore Hound Core', items: { gland: 1 }, shards: 9 },
  },
  stalker: {
    name: 'Isotope Stalker',
    level: 2,
    maxHp: 135,
    damage: 19,
    speed: 5.0,
    patrolSpeed: 2.4,
    aggroRange: 15,
    attackRange: 3.1,
    radius: 0.85,
    xpReward: 62,
    respawnSec: 22,
    drop: { label: 'Stalker Isotope Core', items: { gland: 1, chitin: 1 }, shards: 16 },
  },
  charger: {
    name: 'Rad-Tusk Charger',
    level: 3,
    maxHp: 210,
    damage: 28,
    speed: 4.3,
    patrolSpeed: 2.0,
    aggroRange: 15,
    attackRange: 3.6,
    radius: 1.15,
    xpReward: 95,
    respawnSec: 26,
    drop: { label: 'Charger Carapace Core', items: { chitin: 2, quartz: 1 }, shards: 24 },
  },
  apex_behemoth: {
    name: 'Apex Chitin Behemoth',
    level: 5,
    isBoss: true,
    maxHp: 680,
    damage: 42,
    slamDamage: 54,
    speed: 4.5,
    patrolSpeed: 1.8,
    aggroRange: 22,
    attackRange: 4.6,
    radius: 1.9,
    xpReward: 340,
    respawnSec: 45,
    drop: { label: 'Apex Behemoth Core', items: { apex_core: 1, chitin: 3, gland: 2 }, shards: 95 },
  },
};

class WorldEnemy {
  constructor(id, kind, homeX, homeZ, scene, terrain, sound, hud, onDeath, vfx = null) {
    this.id = id;
    this.kind = kind;
    this.cfg = ARCHETYPES[kind];
    this.name = this.cfg.name;
    this.level = this.cfg.level;
    this.isBoss = Boolean(this.cfg.isBoss);
    this.radius = this.cfg.radius;

    this.scene = scene;
    this.terrain = terrain;
    this.sound = sound;
    this.hud = hud;
    this.onDeath = onDeath;
    this.vfx = vfx;

    this.home = new THREE.Vector3(homeX, 0, homeZ);
    this.meshParts = createEnemyMesh(kind);
    this.mesh = this.meshParts.root;
    this.scene.add(this.mesh);

    // Boss AoE seismic slam telegraph ring
    this.slamRing = null;
    if (this.isBoss) {
      this.slamRing = new THREE.Mesh(
        new THREE.RingGeometry(0.6, 8.2, 44),
        new THREE.MeshBasicMaterial({
          color: 0xd05cff,
          transparent: true,
          opacity: 0,
          side: THREE.DoubleSide,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        }),
      );
      this.slamRing.rotation.x = -Math.PI / 2;
      this.scene.add(this.slamRing);
    }

    this.maxHp = this.cfg.maxHp;
    this.reset();
  }

  reset() {
    this.hp = this.maxHp;
    this.isDead = false;
    this.state = 'PATROL';
    this.stateTimer = 0;
    this.attackCooldown = 0;
    this.slamCooldown = 4;
    this.hitFlashTimer = 0;
    this.respawnTimer = 0;
    this.hasDealtAttackDamage = false;
    this.animTime = 0;

    this.position = this.home.clone();
    this.position.y = this.terrain.getHeight(this.position.x, this.position.z);
    this.facingYaw = 0;
    this.lungeDir = new THREE.Vector3();
    this._pickPatrolTarget();

    this.mesh.visible = true;
    this.meshParts.body.rotation.set(0, 0, 0);
    this.meshParts.body.position.y = 0;
    this.mesh.position.copy(this.position);
    if (this.slamRing) this.slamRing.material.opacity = 0;
  }

  _pickPatrolTarget() {
    const a = Math.random() * Math.PI * 2;
    const r = 3 + Math.random() * (this.isBoss ? 8 : 6.5);
    const tx = this.home.x + Math.cos(a) * r;
    const tz = this.home.z + Math.sin(a) * r;
    this.patrolTarget = new THREE.Vector3(tx, 0, tz);
  }

  takeDamage(amount, sourcePos, knockback = 1.0, isCrit = false) {
    if (this.isDead) return;
    this.hp = Math.max(0, this.hp - amount);
    this.hitFlashTimer = 0.14;
    const label = isCrit ? `CRIT -${amount}!` : `-${amount}`;
    const color = isCrit ? '#ff964f' : '#ffe169';
    this.hud.spawnFloatingText(
      this.position.clone().add(new THREE.Vector3(0, 2.1 * this.meshParts.scale, 0)),
      label,
      color,
    );

    const kbScale = this.isBoss ? 0.2 : 1.0;
    const push = this.position.clone().sub(sourcePos).setY(0).normalize();
    this.position.addScaledVector(push, knockback * kbScale);

    if (this.state === 'PATROL') this.state = 'CHASE';

    if (this.hp <= 0) {
      this.isDead = true;
      this.state = 'DEAD';
      this.respawnTimer = this.cfg.respawnSec;
      this.meshParts.body.rotation.z = Math.PI / 2;
      if (this.slamRing) this.slamRing.material.opacity = 0;
      this.onDeath?.(this);
    }
  }

  _enforceSafeZoneBoundary() {
    const safeClear = this.terrain.safeRadius + this.radius + 1.2;
    const d = Math.hypot(this.position.x, this.position.z);
    if (d < safeClear && d > 0.01) {
      this.position.x = (this.position.x / d) * safeClear;
      this.position.z = (this.position.z / d) * safeClear;
      if (this.state === 'CHASE' || this.state === 'ATTACK') {
        this.state = 'PATROL';
        this.patrolTarget.copy(this.home);
      }
    }
  }

  update(dt, player, harvestSystem) {
    if (this.isDead) {
      this.respawnTimer -= dt;
      if (this.respawnTimer < this.cfg.respawnSec - 2.0) this.mesh.visible = false;
      if (this.respawnTimer <= 0) this.reset();
      return;
    }

    if (this.attackCooldown > 0) this.attackCooldown -= dt;
    if (this.slamCooldown > 0) this.slamCooldown -= dt;
    if (this.hitFlashTimer > 0) this.hitFlashTimer -= dt;

    const toPlayer = player.position.clone().sub(this.position).setY(0);
    const distToPlayer = toPlayer.length();
    const distFromHome = Math.hypot(this.position.x - this.home.x, this.position.z - this.home.z);
    const playerInSafe = this.terrain.isInSafeZone(player.position);
    let moveSpeed = 0;

    if (this.state === 'PATROL') {
      if (!player.isDead && !playerInSafe && distToPlayer < this.cfg.aggroRange) {
        this.state = 'CHASE';
      } else {
        const toPatrol = this.patrolTarget.clone().sub(this.position).setY(0);
        if (toPatrol.length() < 1.1) {
          this.stateTimer += dt;
          if (this.stateTimer > 1.5) {
            this.stateTimer = 0;
            this._pickPatrolTarget();
          }
        } else {
          toPatrol.normalize();
          moveSpeed = this.cfg.patrolSpeed;
          this.position.addScaledVector(toPatrol, moveSpeed * dt);
          this.facingYaw = Math.atan2(toPatrol.x, toPatrol.z);
        }
      }
    } else if (this.state === 'CHASE') {
      if (player.isDead || playerInSafe || distToPlayer > this.cfg.aggroRange + 11 || distFromHome > 34) {
        this.state = 'PATROL';
        this.patrolTarget.copy(this.home);
      } else if (this.isBoss && distToPlayer < 7.6 && this.slamCooldown <= 0) {
        this.state = 'BOSS_SLAM_TELEGRAPH';
        this.stateTimer = 0.9;
        this.hasDealtAttackDamage = false;
        this.sound.playEnemyWarn();
      } else if (distToPlayer < this.cfg.attackRange && this.attackCooldown <= 0) {
        this.state = 'TELEGRAPH';
        this.stateTimer = this.isBoss ? 0.65 : 0.52;
        this.lungeDir.copy(toPlayer).normalize();
        this.facingYaw = Math.atan2(this.lungeDir.x, this.lungeDir.z);
        this.hasDealtAttackDamage = false;
        this.sound.playEnemyWarn();
      } else {
        const dir = toPlayer.clone().normalize();
        moveSpeed = this.cfg.speed;
        this.position.addScaledVector(dir, moveSpeed * dt);
        this.facingYaw = Math.atan2(dir.x, dir.z);
      }
    } else if (this.state === 'TELEGRAPH') {
      this.stateTimer -= dt;
      this.meshParts.body.position.y = -0.2;
      if (this.stateTimer <= 0) {
        this.state = 'ATTACK';
        this.stateTimer = 0.28;
        this.meshParts.body.position.y = 0;
      }
    } else if (this.state === 'ATTACK') {
      this.stateTimer -= dt;
      this.position.addScaledVector(this.lungeDir, (this.isBoss ? 14 : 12.2) * dt);
      if (!this.hasDealtAttackDamage && distToPlayer < this.radius + 1.85) {
        player.takeDamage(this.cfg.damage, this.position, harvestSystem);
        this.hasDealtAttackDamage = true;
      }
      if (this.stateTimer <= 0) {
        this.state = 'RECOVER';
        this.stateTimer = this.isBoss ? 0.85 : 0.65;
        this.attackCooldown = this.isBoss ? 1.4 : 1.1;
      }
    } else if (this.state === 'BOSS_SLAM_TELEGRAPH') {
      this.stateTimer -= dt;
      const p = 1 - Math.max(0, this.stateTimer) / 0.9;
      this.meshParts.body.position.y = Math.sin(p * Math.PI) * 1.1;
      if (this.slamRing) {
        this.slamRing.position.set(this.position.x, this.position.y + 0.22, this.position.z);
        this.slamRing.scale.setScalar(0.35 + p * 0.65);
        this.slamRing.material.opacity = 0.28 + p * 0.52;
      }
      if (this.stateTimer <= 0) {
        this.meshParts.body.position.y = 0;
        this.sound.playBossSlam();
        this.vfx?.spawnBossSlam(this.position);
        if (distToPlayer <= 8.4) {
          player.takeDamage(this.cfg.slamDamage, this.position, harvestSystem);
        }
        if (this.slamRing) this.slamRing.material.opacity = 0;
        this.state = 'RECOVER';
        this.stateTimer = 1.15;
        this.slamCooldown = 6.5;
        this.attackCooldown = 1.3;
      }
    } else if (this.state === 'RECOVER') {
      this.stateTimer -= dt;
      if (this.stateTimer <= 0) this.state = 'CHASE';
    }

    // Visual material states
    if (this.slamRing && this.state !== 'BOSS_SLAM_TELEGRAPH') {
      this.slamRing.material.opacity = 0;
    }
    if (this.hitFlashTimer > 0) {
      this.meshParts.hideMat.emissive.setHex(0xffffff);
    } else if (this.state === 'TELEGRAPH' || this.state === 'BOSS_SLAM_TELEGRAPH') {
      this.meshParts.hideMat.emissive.setHex(0x661a00);
      this.meshParts.spineMat.emissive.setHex(0xff7b00);
    } else {
      this.meshParts.hideMat.emissive.setHex(0x000000);
      this.meshParts.spineMat.emissive.setHex(this.meshParts.baseGlow);
    }

    this._enforceSafeZoneBoundary();
    this.terrain.resolveObstacles(this.position, this.radius);
    this.position.y = this.terrain.getHeight(this.position.x, this.position.z);
    this.mesh.position.copy(this.position);
    this.mesh.rotation.y = this.facingYaw;

    this.animTime += dt * (moveSpeed > 0 ? 11.5 : 2.4);
    this.meshParts.legs.forEach((leg, idx) => {
      const phase = idx % 2 === 0 ? 1 : -1;
      leg.rotation.x = moveSpeed > 0 ? Math.sin(this.animTime) * 0.6 * phase : 0;
    });
    if (this.meshParts.tail) {
      this.meshParts.tail.rotation.y = Math.sin(this.animTime * 0.75) * (moveSpeed > 0 ? 0.36 : 0.16);
    }
  }
}

export class EnemyManager {
  constructor(scene, terrain, sound, hud, player, harvestSystem, quests, vfx = null) {
    this.enemies = [];
    this.boss = null;

    const spawns = [
      // Starter Ashwood Outskirts
      ['spore_hound', 27, 13],
      ['spore_hound', 36, 22],
      ['spore_hound', 18, 28],
      // Sunken Overpass & Ruins
      ['spore_hound', -26, 16],
      ['stalker', -34, 4],
      // Toxic Mire
      ['stalker', -32, -26],
      // Isotope Crater
      ['stalker', 32, -21],
      ['charger', 40, -29],
      ['charger', 14, -36],
      // Far North World Boss Arena
      ['apex_behemoth', 0, -60],
    ];

    spawns.forEach(([kind, x, z], i) => {
      const enemy = new WorldEnemy(i + 1, kind, x, z, scene, terrain, sound, hud, (deadEnemy) => {
        player.gainXp(deadEnemy.cfg.xpReward);
        quests?.recordEvent('kill', deadEnemy.kind, 1);
        vfx?.spawnHitSparks(
          deadEnemy.position.clone().add(new THREE.Vector3(0, 1.3 * deadEnemy.meshParts.scale, 0)),
          deadEnemy.meshParts.baseGlow,
          true,
        );
        harvestSystem.spawnNode(
          deadEnemy.isBoss ? 'boss_carcass' : 'carcass',
          deadEnemy.position.clone(),
          deadEnemy.cfg.drop,
        );
      }, vfx);
      this.enemies.push(enemy);
      if (enemy.isBoss) this.boss = enemy;
    });
  }

  getNearestVisibleEnemy(playerPos) {
    let best = null;
    let bestDist = 24;
    for (const e of this.enemies) {
      if (e.isDead || e.isBoss) continue;
      const d = e.position.distanceTo(playerPos);
      if (d < bestDist) {
        bestDist = d;
        best = e;
      }
    }
    return best;
  }

  getActiveBoss(playerPos) {
    if (!this.boss || this.boss.isDead) return null;
    return this.boss.position.distanceTo(playerPos) < 34 ? this.boss : null;
  }

  update(dt, player, harvestSystem) {
    for (const enemy of this.enemies) {
      enemy.update(dt, player, harvestSystem);
    }
  }
}
