import * as THREE from 'three';
import { createEnemyMesh } from '../world/ProceduralAssets.js?v=5.2';

const ARCHETYPES = {
  spore_hound: {
    meshKind: 'spore_hound',
    name: 'Spore Hound',
    level: 1,
    maxHp: 80,
    damage: 11,
    speed: 5.0,
    patrolSpeed: 2.5,
    aggroRange: 15,
    attackRange: 2.7,
    radius: 0.65,
    xpReward: 38,
    respawnSec: 18,
    shards: 10,
    drop: { items: { gland: 1 } },
  },
  scavenger: {
    meshKind: 'spore_hound',
    scaleMult: 1.22,
    tintHex: 0xd49b57,
    name: 'Ash Scavenger',
    level: 2,
    maxHp: 125,
    damage: 16,
    speed: 5.4,
    patrolSpeed: 2.8,
    aggroRange: 16,
    attackRange: 2.9,
    radius: 0.78,
    xpReward: 56,
    respawnSec: 20,
    shards: 15,
    drop: { items: { scrap_alloy: 1, gland: 1 } },
  },
  stalker: {
    meshKind: 'stalker',
    name: 'Isotope Stalker',
    level: 3,
    maxHp: 175,
    damage: 22,
    speed: 5.2,
    patrolSpeed: 2.4,
    aggroRange: 17,
    attackRange: 3.1,
    radius: 0.85,
    xpReward: 78,
    respawnSec: 22,
    shards: 20,
    drop: { items: { gland: 1, chitin: 1 } },
  },
  rad_spitter: {
    meshKind: 'stalker',
    scaleMult: 1.05,
    tintHex: 0x9bff44,
    ranged: true,
    name: 'Rad-Spitter',
    level: 4,
    maxHp: 195,
    damage: 25,
    speed: 4.4,
    patrolSpeed: 2.2,
    aggroRange: 22,
    attackRange: 14.5,
    radius: 0.88,
    xpReward: 105,
    respawnSec: 24,
    shards: 26,
    drop: { items: { gland: 2, quartz: 1 } },
  },
  charger: {
    meshKind: 'charger',
    name: 'Rad-Tusk Charger',
    level: 5,
    maxHp: 280,
    damage: 32,
    speed: 4.8,
    patrolSpeed: 2.2,
    aggroRange: 18,
    attackRange: 3.7,
    radius: 1.15,
    xpReward: 135,
    respawnSec: 26,
    shards: 34,
    drop: { items: { chitin: 2, quartz: 1 } },
  },
  meltdown_brute: {
    meshKind: 'charger',
    scaleMult: 1.32,
    tintHex: 0xc2ff3d,
    name: 'Meltdown Brute',
    level: 7,
    maxHp: 460,
    damage: 44,
    speed: 4.7,
    patrolSpeed: 2.0,
    aggroRange: 20,
    attackRange: 4.1,
    radius: 1.4,
    xpReward: 215,
    respawnSec: 30,
    shards: 52,
    drop: { items: { reactor_cell: 1, chitin: 2 } },
  },
  // 4 Regional World Bosses
  crater_matriarch: {
    meshKind: 'stalker',
    scaleMult: 1.9,
    tintHex: 0x7eff5c,
    name: 'Crater Matriarch',
    level: 4,
    isBoss: true,
    maxHp: 620,
    damage: 34,
    slamDamage: 46,
    speed: 4.9,
    patrolSpeed: 2.0,
    aggroRange: 24,
    attackRange: 4.3,
    radius: 1.6,
    xpReward: 340,
    respawnSec: 45,
    shards: 95,
    drop: { items: { quartz: 4, chitin: 3, gland: 2 } },
  },
  mire_leviathan: {
    meshKind: 'charger',
    scaleMult: 1.72,
    tintHex: 0x58e678,
    name: 'Mire Leviathan',
    level: 6,
    isBoss: true,
    maxHp: 920,
    damage: 46,
    slamDamage: 62,
    speed: 4.6,
    patrolSpeed: 1.9,
    aggroRange: 25,
    attackRange: 4.6,
    radius: 1.85,
    xpReward: 520,
    respawnSec: 50,
    shards: 145,
    drop: { items: { chitin: 4, reactor_cell: 1, moss: 5 } },
  },
  reactor_warden: {
    meshKind: 'apex_behemoth',
    scaleMult: 0.94,
    tintHex: 0xd4ff3d,
    name: 'Reactor Warden',
    level: 8,
    isBoss: true,
    maxHp: 1320,
    damage: 56,
    slamDamage: 74,
    speed: 4.7,
    patrolSpeed: 1.8,
    aggroRange: 27,
    attackRange: 4.8,
    radius: 1.95,
    xpReward: 780,
    respawnSec: 55,
    shards: 210,
    drop: { items: { reactor_cell: 2, chitin: 4, scrap_alloy: 4 } },
  },
  apex_behemoth: {
    meshKind: 'apex_behemoth',
    scaleMult: 1.15,
    name: 'Apex Chitin Behemoth',
    level: 10,
    isBoss: true,
    maxHp: 1950,
    damage: 68,
    slamDamage: 90,
    speed: 4.8,
    patrolSpeed: 1.8,
    aggroRange: 28,
    attackRange: 5.2,
    radius: 2.15,
    xpReward: 1200,
    respawnSec: 60,
    shards: 340,
    drop: { items: { apex_core: 1, reactor_cell: 2, chitin: 5 } },
  },
};

const ELITE_MODS = [
  { id: 'volatile', label: 'VOLATILE', color: 0x9eff4a, hpMult: 1.25, dmgMult: 1.15 },
  { id: 'shielded', label: 'SHIELDED', color: 0x66e3ff, hpMult: 1.55, dmgMult: 1.1 },
  { id: 'frenzied', label: 'FRENZIED', color: 0xff6b52, hpMult: 1.2, dmgMult: 1.25, speedMult: 1.22 },
];

class WorldEnemy {
  constructor(id, kind, homeX, homeZ, scene, terrain, sound, hud, onDeath, vfx = null, isEvent = false, isRiftEnemy = false, diffMult = 1.0) {
    this.id = id;
    this.kind = kind;
    this.cfg = ARCHETYPES[kind] || ARCHETYPES.spore_hound;
    this.isBoss = Boolean(this.cfg.isBoss);
    this.isRanged = Boolean(this.cfg.ranged);
    this.isEvent = isEvent;
    this.isRiftEnemy = isRiftEnemy;
    this.diffMult = diffMult;
    this.radius = this.cfg.radius;

    // Roll Elite modifier on ~22% of mid/high enemies or event/rift spawns
    this.eliteMod = (!this.isBoss && (isEvent || isRiftEnemy || this.cfg.level >= 3) && Math.random() < (isEvent || isRiftEnemy ? 0.35 : 0.22))
      ? ELITE_MODS[Math.floor(Math.random() * ELITE_MODS.length)]
      : null;

    const eliteScale = this.eliteMod ? 1.16 : 1.0;
    this.radius = this.cfg.radius * eliteScale;

    this.name = this.eliteMod ? `[${this.eliteMod.label}] ${this.cfg.name}` : this.cfg.name;
    this.level = this.cfg.level;

    this.scene = scene;
    this.terrain = terrain;
    this.sound = sound;
    this.hud = hud;
    this.onDeath = onDeath;
    this.vfx = vfx;

    this.home = new THREE.Vector3(homeX, terrain.getHeight(homeX, homeZ), homeZ);
    this.meshParts = createEnemyMesh(this.cfg.meshKind || kind);
    this.mesh = this.meshParts.root;
    const sc = (this.cfg.scaleMult || 1.0) * eliteScale;
    if (sc !== 1.0) this.mesh.scale.setScalar(sc);

    if (this.cfg.tintHex) {
      this.mesh.traverse((ch) => {
        if (ch.isMesh && ch.material?.color && ch.material !== this.meshParts.eyeMat) {
          ch.material = ch.material.clone();
          ch.material.color.lerp(new THREE.Color(this.cfg.tintHex), 0.35);
        }
      });
    }

    // Add glowing radioactive isotope veins/nodules on every mutant's back!
    const noduleCol = this.eliteMod ? this.eliteMod.color : this.isBoss ? 0xdc78ff : 0x9eff4a;
    const noduleMat = new THREE.MeshBasicMaterial({ color: noduleCol });
    for (let k = -1; k <= 1; k++) {
      const nod = new THREE.Mesh(new THREE.OctahedronGeometry(0.16, 0), noduleMat);
      nod.position.set(k * 0.24, 1.05 + (k === 0 ? 0.14 : 0), -0.18);
      this.meshParts.body.add(nod);
    }

    // Elite glowing ground aura ring (compensated for parent mesh scale so it is not double-scaled)
    if (this.eliteMod) {
      const aura = new THREE.Mesh(
        new THREE.RingGeometry((this.radius * 0.95) / sc, (this.radius * 1.18) / sc, 20),
        new THREE.MeshBasicMaterial({ color: this.eliteMod.color, transparent: true, opacity: 0.72, side: THREE.DoubleSide, depthWrite: false }),
      );
      aura.rotation.x = -Math.PI / 2;
      aura.position.y = 0.12 / sc;
      this.mesh.add(aura);
    }

    this.scene.add(this.mesh);

    // Telegraphed Red Danger Ring during melee enemy attack WINDUP (matches actual lunge reach)
    this.warnRing = null;
    if (!this.isRanged) {
      const warnOuter = this.radius + (this.isBoss ? 4.4 : 4.1);
      this.warnRing = new THREE.Mesh(
        new THREE.RingGeometry(Math.max(0.45, this.radius * 0.65), warnOuter, 28),
        new THREE.MeshBasicMaterial({
          color: 0xff4438,
          transparent: true,
          opacity: 0,
          side: THREE.DoubleSide,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        }),
      );
      this.warnRing.rotation.x = -Math.PI / 2;
      this.scene.add(this.warnRing);
    }

    // Boss AoE seismic slam telegraph ring (exact 8.6 damage radius at scale 1.0)
    this.slamRing = null;
    if (this.isBoss) {
      const slamColor = kind === 'apex_behemoth' ? 0xd05cff : 0xa6ff3d;
      this.slamRing = new THREE.Mesh(
        new THREE.RingGeometry(0.6, 8.6, 44),
        new THREE.MeshBasicMaterial({
          color: slamColor,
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

    this.maxHp = Math.round(this.cfg.maxHp * (this.eliteMod?.hpMult || 1.0) * diffMult);
    this.damage = Math.round(this.cfg.damage * (this.eliteMod?.dmgMult || 1.0) * diffMult);
    this.slamDamage = this.cfg.slamDamage ? Math.round(this.cfg.slamDamage * diffMult) : 0;
    this.moveSpeed = this.cfg.speed * (this.eliteMod?.speedMult || 1.0);
    this.windupDuration = this.isRanged ? 0.52 : this.isBoss ? 0.56 : 0.42;
    this.reset();
  }

  reset() {
    this.hp = this.maxHp;
    this.isDead = false;
    this.state = 'PATROL';
    this.stateTimer = 0;
    this.attackCooldown = 0;
    this.slamCooldown = 4.5;
    this.hitFlashTimer = 0;
    this.respawnTimer = 0;
    this.hasDealtAttackDamage = false;
    this.animTime = 0;

    this.position = this.home.clone();
    this.terrain.resolveObstacles(this.position, this.radius);
    this.position.y = this.terrain.getHeight(this.position.x, this.position.z);
    this.facingYaw = 0;
    this.lungeDir = new THREE.Vector3();
    this._pickPatrolTarget();

    this.mesh.visible = true;
    this.meshParts.body.rotation.set(0, 0, 0);
    this.meshParts.body.position.y = 0;
    this.mesh.position.copy(this.position);
    if (this.slamRing) this.slamRing.material.opacity = 0;
    if (this.warnRing) this.warnRing.material.opacity = 0;
  }

  dispose() {
    const seenGeo = new Set();
    const seenMat = new Set();
    this.mesh.traverse((obj) => {
      if (obj.geometry && !seenGeo.has(obj.geometry)) {
        seenGeo.add(obj.geometry);
        obj.geometry.dispose();
      }
      if (obj.material) {
        const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
        for (const m of mats) {
          if (m && !seenMat.has(m)) {
            seenMat.add(m);
            m.dispose();
          }
        }
      }
    });
    this.scene.remove(this.mesh);
    if (this.slamRing) {
      this.scene.remove(this.slamRing);
      this.slamRing.geometry.dispose();
      this.slamRing.material.dispose();
    }
    if (this.warnRing) {
      this.scene.remove(this.warnRing);
      this.warnRing.geometry.dispose();
      this.warnRing.material.dispose();
    }
  }

  _pickPatrolTarget() {
    for (let attempt = 0; attempt < 12; attempt++) {
      const a = Math.random() * Math.PI * 2;
      const r = 4 + Math.random() * (this.isBoss ? 10 : 8);
      const tx = this.home.x + Math.cos(a) * r;
      const tz = this.home.z + Math.sin(a) * r;
      if (this.terrain.isPointBlocked(tx, tz, this.radius + 0.35)) continue;
      if (!this.isRiftEnemy && this.terrain.isInSafeZone({ x: tx, z: tz })) continue;
      this.patrolTarget = new THREE.Vector3(tx, this.terrain.getHeight(tx, tz), tz);
      return;
    }
    this.patrolTarget = this.home.clone();
  }

  _clampOutsideSafeZones() {
    if (this.isRiftEnemy) return false;
    let pushed = false;
    for (const sz of this.terrain.safeZones || []) {
      let dx = this.position.x - sz.x;
      let dz = this.position.z - sz.z;
      let d = Math.hypot(dx, dz);
      const minD = sz.radius + this.radius + 0.35;
      if (d < minD) {
        if (d <= 0.001) {
          dx = 1;
          dz = 0;
          d = 1;
        }
        this.position.x = sz.x + (dx / d) * minD;
        this.position.z = sz.z + (dz / d) * minD;
        pushed = true;
      }
    }
    return pushed;
  }

  takeDamage(amount, sourcePos, knockback = 1.0, isCrit = false) {
    if (this.isDead) return;
    this.hp = Math.max(0, this.hp - amount);
    this.hitFlashTimer = 0.14;
    const label = isCrit ? `CRIT -${amount}!` : `-${amount}`;
    const color = isCrit ? '#ff964f' : '#ffe169';
    this.hud.spawnFloatingText(
      this.position.clone().add(new THREE.Vector3(0, 2.1 * (this.cfg.scaleMult || 1), 0)),
      label,
      color,
    );

    const kbScale = this.isBoss ? 0.16 : 0.9;
    const kbDist = knockback * kbScale;
    if (sourcePos && kbDist > 0.001) {
      const push = this.position.clone().sub(sourcePos).setY(0);
      if (push.lengthSq() > 0.0001) {
        push.normalize();
        const steps = Math.max(1, Math.ceil(kbDist / 0.45));
        const stepLen = kbDist / steps;
        for (let s = 0; s < steps; s++) {
          this.position.addScaledVector(push, stepLen);
          this._clampOutsideSafeZones();
          this.terrain.resolveObstacles(this.position, this.radius);
        }
        this.position.y = this.terrain.getHeight(this.position.x, this.position.z);
        this.mesh.position.copy(this.position);
      }
    }

    if (this.state === 'PATROL') this.state = 'CHASE';

    if (this.hp <= 0) {
      this.isDead = true;
      this.state = 'DEAD';
      this.respawnTimer = this.cfg.respawnSec;
      this.mesh.visible = false;
      if (this.slamRing) this.slamRing.material.opacity = 0;
      if (this.warnRing) this.warnRing.material.opacity = 0;
      this.sound.playEnemyDeath(this.isBoss);
      this.vfx?.spawnDeathBurst(this.position, this.isBoss);
      this.onDeath(this);
    }
  }

  update(dt, player, harvestSystem, spawnAcidShot) {
    if (this.isDead) {
      if (this.isEvent) return; // Event enemies do not respawn
      this.respawnTimer -= dt;
      if (this.respawnTimer <= 0) {
        if (Math.hypot(this.home.x - player.position.x, this.home.z - player.position.z) > 16) this.reset();
        else this.respawnTimer = 4;
      }
      return;
    }

    const toPlayer = player.position.clone().sub(this.position).setY(0);
    const distToPlayer = toPlayer.length();

    // Sleep enemies far outside visual/action range for smooth 10x world performance
    if (distToPlayer > 115 && this.state === 'PATROL') {
      return;
    }

    if (this.attackCooldown > 0) this.attackCooldown = Math.max(0, this.attackCooldown - dt);
    if (this.slamCooldown > 0) this.slamCooldown = Math.max(0, this.slamCooldown - dt);
    if (this.hitFlashTimer > 0) this.hitFlashTimer = Math.max(0, this.hitFlashTimer - dt);

    const playerSafe = this.terrain.isInSafeZone(player.position);
    const distFromHome = Math.hypot(this.position.x - this.home.x, this.position.z - this.home.z);

    const faceToward = (vec) => {
      if (vec.lengthSq() < 0.0001) return;
      const targetYaw = Math.atan2(vec.x, vec.z);
      let diff = targetYaw - this.facingYaw;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      this.facingYaw += diff * Math.min(1, dt * 10);
    };

    if (this.state === 'PATROL') {
      const toHomePt = this.patrolTarget.clone().sub(this.position).setY(0);
      if (toHomePt.length() < 1.2) {
        this._pickPatrolTarget();
      } else {
        toHomePt.normalize();
        this.position.addScaledVector(toHomePt, this.cfg.patrolSpeed * dt);
        faceToward(toHomePt);
      }
      if (!player.isDead && !playerSafe && distToPlayer < this.cfg.aggroRange) {
        this.state = 'CHASE';
      }
    } else if (this.state === 'CHASE') {
      if (player.isDead || playerSafe || (!this.isEvent && distFromHome > (this.isBoss ? 36 : 30)) || (!this.isRiftEnemy && distToPlayer > 38)) {
        this.state = 'RETURN';
      } else {
        faceToward(toPlayer);
        if (this.isBoss && this.slamCooldown <= 0 && distToPlayer < 9.5) {
          this.state = 'BOSS_SLAM_TELEGRAPH';
          this.stateTimer = 1.05;
          this.slamCooldown = 8.5;
        } else if (distToPlayer <= this.cfg.attackRange && this.attackCooldown <= 0) {
          this.state = 'WINDUP';
          this.windupDuration = this.isRanged ? 0.52 : this.isBoss ? 0.56 : 0.42;
          this.stateTimer = this.windupDuration;
          if (toPlayer.lengthSq() > 0.0001) {
            this.lungeDir.copy(toPlayer).normalize();
          } else {
            this.lungeDir.set(Math.sin(this.facingYaw), 0, Math.cos(this.facingYaw));
          }
          this.hasDealtAttackDamage = false;
        } else {
          const desiredDist = this.isRanged ? this.cfg.attackRange * 0.72 : this.cfg.attackRange * 0.78;
          if (distToPlayer > desiredDist && distToPlayer > 0.001) {
            this.position.addScaledVector(toPlayer.clone().normalize(), this.moveSpeed * dt);
          }
        }
      }
    } else if (this.state === 'RETURN') {
      const back = this.home.clone().sub(this.position).setY(0);
      if (back.length() < 1.5) {
        this.state = 'PATROL';
        this.hp = Math.min(this.maxHp, this.hp + this.maxHp * 0.25);
      } else {
        back.normalize();
        this.position.addScaledVector(back, this.moveSpeed * 1.1 * dt);
        faceToward(back);
      }
    } else if (this.state === 'WINDUP') {
      if (player.isDead || playerSafe) {
        this.state = 'RETURN';
        if (this.warnRing) this.warnRing.material.opacity = 0;
      } else {
        faceToward(this.isRanged ? toPlayer : this.lungeDir);
        this.stateTimer -= dt;
        const wDur = Math.max(0.1, this.windupDuration || 0.52);
        const wProg = Math.max(0, Math.min(1, 1 - this.stateTimer / wDur));
        this.meshParts.body.position.y = 0.22 * Math.sin(wProg * Math.PI);
        if (this.warnRing) {
          this.warnRing.position.set(this.position.x, this.position.y + 0.16, this.position.z);
          this.warnRing.material.opacity = 0.42 + Math.sin(wProg * Math.PI) * 0.45;
        }
        if (this.stateTimer <= 0) {
          if (this.warnRing) this.warnRing.material.opacity = 0;
          if (this.isRanged) {
            spawnAcidShot?.(this);
            this.state = 'RECOVER';
            this.stateTimer = 0.55;
            this.attackCooldown = 1.6;
          } else {
            this.state = 'LUNGE';
            this.stateTimer = 0.22;
          }
        }
      }
    } else if (this.state === 'LUNGE') {
      this.stateTimer -= dt;
      const prevX = this.position.x;
      const prevZ = this.position.z;
      const moveDist = (this.isBoss ? 14 : 12.5) * dt;
      const steps = Math.max(1, Math.ceil(moveDist / 0.45));
      for (let s = 0; s < steps; s++) {
        this.position.addScaledVector(this.lungeDir, moveDist / steps);
        this._clampOutsideSafeZones();
        this.terrain.resolveObstacles(this.position, this.radius);
      }
      if (!this.hasDealtAttackDamage && !player.isDead && !playerSafe) {
        // Closest point on XZ lunge segment to player center
        const sx = this.position.x - prevX;
        const sz = this.position.z - prevZ;
        const segLenSq = sx * sx + sz * sz;
        let t = 0;
        if (segLenSq > 0.00001) {
          t = Math.max(0, Math.min(1, ((player.position.x - prevX) * sx + (player.position.z - prevZ) * sz) / segLenSq));
        }
        const cx = prevX + sx * t;
        const cz = prevZ + sz * t;
        const hitDist = Math.hypot(player.position.x - cx, player.position.z - cz);
        if (hitDist < this.radius + 1.55 && this.terrain.hasLineOfSight(this.position, player.position, 0.15)) {
          player.takeDamage(this.damage || this.cfg.damage, this.position, harvestSystem);
          this.hasDealtAttackDamage = true;
        }
      }
      if (this.stateTimer <= 0) {
        this.state = 'RECOVER';
        this.stateTimer = this.isBoss ? 0.65 : 0.48;
        this.attackCooldown = this.isBoss ? 1.25 : 1.05;
      }
    } else if (this.state === 'BOSS_SLAM_TELEGRAPH') {
      if (player.isDead || playerSafe) {
        this.state = 'RETURN';
        if (this.slamRing) this.slamRing.material.opacity = 0;
      } else {
        this.stateTimer -= dt;
        if (this.slamRing) {
          const p = 1 - Math.max(0, this.stateTimer) / 1.05;
          this.slamRing.position.set(this.position.x, this.position.y + 0.25, this.position.z);
          this.slamRing.scale.setScalar(0.3 + p * 0.7);
          this.slamRing.material.opacity = 0.35 + p * 0.58;
        }
        if (this.stateTimer <= 0) {
          if (this.slamRing) this.slamRing.material.opacity = 0;
          this.sound.playBossSlam();
          this.vfx?.spawnBossSlam(this.position, 8.25);
          if (distToPlayer < 8.6 && this.terrain.hasLineOfSight(this.position, player.position, 0.15)) {
            player.takeDamage(this.slamDamage || this.cfg.slamDamage, this.position, harvestSystem);
          }
          this.state = 'RECOVER';
          this.stateTimer = 0.85;
        }
      }
    } else if (this.state === 'RECOVER') {
      this.stateTimer -= dt;
      if (this.stateTimer <= 0) this.state = 'CHASE';
    }

    if (this.slamRing && this.state !== 'BOSS_SLAM_TELEGRAPH') {
      this.slamRing.material.opacity = 0;
    }
    if (this.warnRing && this.state !== 'WINDUP') {
      this.warnRing.material.opacity = 0;
    }

    // Keep wasteland enemies outside all safe zones (Sanctuary & Bunker 09)
    if (this._clampOutsideSafeZones()) {
      if (this.state === 'CHASE' || this.state === 'WINDUP' || this.state === 'BOSS_SLAM_TELEGRAPH') {
        this.state = 'RETURN';
      }
    }

    this.terrain.resolveObstacles(this.position, this.radius);
    this.position.y = this.terrain.getHeight(this.position.x, this.position.z);
    this.mesh.position.copy(this.position);
    this.mesh.rotation.y = this.facingYaw;

    const moving = this.state === 'PATROL' || this.state === 'CHASE' || this.state === 'RETURN';
    this.animTime += dt * (moving ? 9.5 : 3);
    const legSwing = moving ? Math.sin(this.animTime) * 0.52 : 0;
    if (this.meshParts.legs?.length) {
      this.meshParts.legs.forEach((leg, idx) => {
        leg.rotation.x = idx % 2 === 0 ? legSwing : -legSwing;
      });
    }
    if (this.state !== 'WINDUP') {
      this.meshParts.body.position.y = moving ? Math.abs(Math.sin(this.animTime)) * 0.09 : 0;
    }

    const eyeHex = this.hitFlashTimer > 0
      ? 0xffffff
      : this.state === 'WINDUP' || this.state === 'BOSS_SLAM_TELEGRAPH'
        ? 0xff2b2b
        : this.isBoss
          ? 0xd675ff
          : 0xffc83b;
    if (this.meshParts.eyeMat) {
      this.meshParts.eyeMat.color.setHex(eyeHex);
      this.meshParts.eyeMat.emissive?.setHex(eyeHex);
    }
  }
}

export class EnemyManager {
  constructor(scene, terrain, sound, hud, player, harvestSystem, quests, vfx = null, progression = null, interactiveProps = null) {
    this.scene = scene;
    this.terrain = terrain;
    this.sound = sound;
    this.hud = hud;
    this.player = player;
    this.harvestSystem = harvestSystem;
    this.quests = quests;
    this.vfx = vfx;
    this.progression = progression;
    this.interactiveProps = interactiveProps;
    this.activityFeed = null;
    this.enemies = [];
    this.enemyProjectiles = [];
    this.nextEventEnemyId = 1;

    this.acidGeo = new THREE.SphereGeometry(0.32, 8, 8);
    this.acidMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(1.2, 2.6, 0.4) });

    const spawns = [
      // Fallout Outskirts (East, Lv 1-2)
      ['spore_hound', 42, 22], ['spore_hound', 56, 32], ['spore_hound', 66, 52],
      ['spore_hound', 82, 28], ['spore_hound', 48, 56], ['scavenger', 88, 48], ['scavenger', 68, 12],
      // Sunken Highway Ruins (West, Lv 2-4)
      ['scavenger', -56, 22], ['scavenger', -75, 16], ['scavenger', -96, 38],
      ['scavenger', -114, 18], ['stalker', -88, 58], ['stalker', -118, 46], ['charger', -106, -12],
      // Ash Wastes South (Lv 3-5)
      ['stalker', -14, 96], ['stalker', 26, 108], ['rad_spitter', 8, 132],
      ['charger', 34, 148], ['charger', -18, 152], ['rad_spitter', 44, 168],
      // Isotope Crater (NE, Lv 4-5 + Boss #1)
      ['stalker', 84, -48], ['stalker', 118, -48], ['rad_spitter', 96, -82], ['charger', 124, -76],
      ['crater_matriarch', 108, -68],
      // Toxic Mire (NW, Lv 5-6 + Boss #2)
      ['rad_spitter', -86, -72], ['rad_spitter', -118, -74], ['charger', -98, -112], ['rad_spitter', -126, -104],
      ['mire_leviathan', -108, -92],
      // Meltdown Reactor Complex (Far NE, Lv 7-8 + Boss #3)
      ['meltdown_brute', 122, -138], ['meltdown_brute', 158, -138], ['rad_spitter', 130, -162], ['meltdown_brute', 166, -164],
      ['reactor_warden', 145, -150],
      // Crystalline Caldera Approach & Endgame Boss #4 (Far North, Lv 9-10)
      ['meltdown_brute', -18, -184], ['meltdown_brute', 18, -184],
      ['apex_behemoth', 0, -212],
    ];

    const diffMult = this.progression?.getDifficultyDef().enemyMult || 1.0;
    spawns.forEach(([kind, x, z], idx) => {
      const safeHome = new THREE.Vector3(x, 0, z);
      const estRadius = ARCHETYPES[kind]?.radius || 0.9;
      terrain.resolveObstacles(safeHome, estRadius + 0.5);
      this.enemies.push(
        new WorldEnemy(
          `enemy_${idx}`,
          kind,
          safeHome.x,
          safeHome.z,
          scene,
          terrain,
          sound,
          hud,
          (e) => this._handleDeath(e),
          vfx,
          false,
          false,
          diffMult,
        ),
      );
    });
  }

  applyDifficulty() {
    const diffMult = this.progression?.getDifficultyDef().enemyMult || 1.0;
    for (const e of this.enemies) {
      if (e.isEvent) continue;
      const prevMax = e.maxHp || e.cfg.maxHp;
      const ratio = prevMax > 0 ? e.hp / prevMax : 1;
      e.maxHp = Math.round(e.cfg.maxHp * (e.eliteMod?.hpMult || 1.0) * diffMult);
      e.damage = Math.round(e.cfg.damage * (e.eliteMod?.dmgMult || 1.0) * diffMult);
      e.slamDamage = e.cfg.slamDamage ? Math.round(e.cfg.slamDamage * diffMult) : 0;
      if (!e.isDead) e.hp = Math.max(1, Math.min(e.maxHp, Math.round(e.maxHp * ratio)));
    }
  }

  spawnEventEnemy(kind, x, z, isRiftEnemy = false) {
    const id = `ev_enemy_${this.nextEventEnemyId++}`;
    const diffMult = this.progression?.getDifficultyDef().enemyMult || 1.0;
    const e = new WorldEnemy(
      id,
      kind,
      x,
      z,
      this.scene,
      this.terrain,
      this.sound,
      this.hud,
      (dead) => this._handleDeath(dead),
      this.vfx,
      true,
      isRiftEnemy,
      diffMult,
    );
    e.state = 'CHASE';
    this.enemies.push(e);
    return e;
  }

  despawnEventEnemies(ids) {
    const idSet = new Set(ids);
    for (let i = this.enemies.length - 1; i >= 0; i--) {
      if (idSet.has(this.enemies[i].id)) {
        this.enemies[i].dispose();
        this.enemies.splice(i, 1);
      }
    }
  }

  _spawnAcidShot(enemy) {
    const startY = this.terrain.getHeight(enemy.position.x, enemy.position.z) + 1.25;
    const start = new THREE.Vector3(enemy.position.x, startY, enemy.position.z);
    const dir = this.player.position.clone().sub(enemy.position).setY(0);
    if (dir.lengthSq() > 0.0001) {
      dir.normalize();
    } else {
      dir.set(Math.sin(enemy.facingYaw || 0), 0, Math.cos(enemy.facingYaw || 0));
    }
    const mesh = new THREE.Mesh(this.acidGeo, this.acidMat);
    mesh.position.copy(start);
    this.scene.add(mesh);
    this.sound?.playRangedShot();
    this.enemyProjectiles.push({
      mesh,
      dir,
      dmg: enemy.damage || enemy.cfg.damage,
      life: 2.2,
    });
  }

  _handleDeath(enemy) {
    if (enemy.warnRing) enemy.warnRing.material.opacity = 0;

    // Volatile Elite explosion on death (2D XZ radius 5.5 matched with VFX shockwave 5.15)!
    if (enemy.eliteMod?.id === 'volatile') {
      this.vfx?.spawnSurgeBurst(enemy.position, 5.15);
      this.sound?.playBossSlam();
      if (Math.hypot(enemy.position.x - this.player.position.x, enemy.position.z - this.player.position.z) < 5.5) {
        this.player.takeDamage(Math.round(enemy.damage * 0.85), enemy.position, this.harvestSystem);
      }
    }

    const stormActive = Boolean(this.player.worldEvents?.stormActive) && !this.terrain.isInSafeZone(enemy.position);
    const stormShardMult = stormActive ? (this.player.worldEvents?.weather === 'fallout_storm' ? 1.5 : 1.35) : 1.0;
    const diffRewardMult = this.progression?.getDifficultyDef().rewardMult || 1.0;
    const eliteMult = enemy.eliteMod ? 1.55 : 1.0;

    this.player.gainXp(Math.round(enemy.cfg.xpReward * eliteMult * diffRewardMult));
    this.quests?.recordEvent('kill', enemy.kind, 1);
    this.progression?.recordKill(enemy.kind, enemy.isBoss);
    this.progression?.addReputation(enemy.isBoss ? 120 : enemy.eliteMod ? 28 : 12);

    const luck = (this.player.stats.lootMult || 1) - 1;
    const dropGearChance = enemy.isBoss ? 1.0 : enemy.eliteMod || enemy.isEvent ? 0.65 : 0.38 + luck * 0.2;
    let rolledGear = null;
    if (Math.random() < dropGearChance) {
      if (this.lootDropManager) {
        const bp = this.player.inventory.rollGearBlueprint(enemy.level, enemy.isBoss || Boolean(enemy.eliteMod), luck);
        this.lootDropManager.spawnGearDrop(enemy.position, bp.baseId, bp.rarity);
        if (bp.rarity === 'legendary' || bp.rarity === 'epic') {
          this.sound?.playLegendaryDrop();
          this.activityFeed?.push('LOOT', `${bp.rarity.toUpperCase()} Loot Beam dropped by ${enemy.name}!`, bp.rarity === 'legendary' ? '#ffb84d' : '#df87ff');
        }
      } else {
        rolledGear = this.player.inventory.rollGearDrop(enemy.level, enemy.isBoss || Boolean(enemy.eliteMod), luck);
      }
    }

    // Isotope Gem 3D beam drop on Bosses (100%) or Elites (35%)!
    if (enemy.isBoss || (enemy.eliteMod && Math.random() < 0.35)) {
      if (this.lootDropManager) {
        const minR = enemy.isBoss ? 'rare' : 'uncommon';
        const gemPool = minR === 'rare'
          ? ['gem_ruby', 'gem_cherenkov', 'gem_volt', 'gem_radcore', 'gem_chrono']
          : ['gem_onyx', 'gem_ruby', 'gem_cherenkov', 'gem_volt', 'gem_radcore'];
        const gid = gemPool[Math.floor(Math.random() * gemPool.length)];
        this.lootDropManager.spawnGemDrop(enemy.position, gid);
      } else {
        const gem = this.player.inventory.rollGemDrop(enemy.isBoss ? 'rare' : 'uncommon');
        if (gem) {
          this.hud?.spawnFloatingText(enemy.position.clone().add(new THREE.Vector3(0, 2.8, 0)), `◆ GEM: ${gem.name}`, gem.color);
        }
      }
    }

    // Occasional Buff Ration/Stim drop from Elites & Bosses
    if ((enemy.isBoss || enemy.eliteMod) && Math.random() < 0.4 && this.lootDropManager) {
      const stims = ['rad_steak', 'cherenkov_elixir', 'leadskin_stim', 'turbo_amp'];
      this.lootDropManager.spawnItemDrop(enemy.position, stims[Math.floor(Math.random() * stims.length)], 1);
    }

    if (enemy.isBoss) {
      this.activityFeed?.push('WORLD', `${this.progression?.characterName || 'Runner'} defeated ${enemy.name}!`, '#df87ff');
    }

    if (this.interactiveProps) {
      this.interactiveProps.spawnLootDrop(enemy.position, {
        shards: Math.round((enemy.cfg.shards || 12) * stormShardMult * eliteMult * diffRewardMult),
        items: enemy.cfg.drop?.items || null,
        gear: rolledGear,
        rarity: rolledGear?.rarity || (enemy.isBoss ? 'epic' : enemy.eliteMod ? 'rare' : 'uncommon'),
      });
    } else {
      this.harvestSystem?.spawnNode(enemy.isBoss ? 'boss_carcass' : 'carcass', enemy.position, enemy.cfg.drop);
    }
  }

  getNearestVisibleEnemy(playerPos) {
    let best = null;
    let bestD = 26;
    for (const e of this.enemies) {
      if (e.isDead || e.isBoss) continue;
      const d = Math.hypot(e.position.x - playerPos.x, e.position.z - playerPos.z);
      if (d < bestD && (e.hp < e.maxHp || e.state !== 'PATROL' || d < 14 || e.id === this.player.lockedEnemyId)) {
        bestD = d;
        best = e;
      }
    }
    return best;
  }

  getActiveBoss(playerPos) {
    let best = null;
    let bestD = 38;
    for (const e of this.enemies) {
      if (!e.isBoss || e.isDead) continue;
      const d = Math.hypot(e.position.x - playerPos.x, e.position.z - playerPos.z);
      if (d < bestD) {
        bestD = d;
        best = e;
      }
    }
    return best;
  }

  update(dt, player, harvestSystem) {
    for (const enemy of this.enemies) {
      enemy.update(dt, player, harvestSystem, (en) => this._spawnAcidShot(en));
    }

    // Enemy-to-enemy XZ separation + soft player-enemy body pushout (active enemies only)
    const active = [];
    for (const e of this.enemies) {
      if (e.isDead) continue;
      if (Math.hypot(e.position.x - player.position.x, e.position.z - player.position.z) <= 115 || e.state !== 'PATROL') {
        active.push(e);
      }
    }

    for (let i = 0; i < active.length; i++) {
      const a = active[i];
      for (let j = i + 1; j < active.length; j++) {
        const b = active[j];
        let dx = b.position.x - a.position.x;
        let dz = b.position.z - a.position.z;
        const minSep = (a.radius + b.radius) * 0.92;
        const dSq = dx * dx + dz * dz;
        if (dSq < minSep * minSep) {
          let d = Math.sqrt(dSq);
          if (d <= 0.001) {
            dx = 1;
            dz = 0;
            d = 1;
          }
          const push = (minSep - d) * 0.5;
          const nx = dx / d;
          const nz = dz / d;
          const wa = a.isBoss ? 0.25 : 1.0;
          const wb = b.isBoss ? 0.25 : 1.0;
          const wSum = wa + wb;
          a.position.x -= nx * push * (wb / wSum) * 2;
          a.position.z -= nz * push * (wb / wSum) * 2;
          b.position.x += nx * push * (wa / wSum) * 2;
          b.position.z += nz * push * (wa / wSum) * 2;
        }
      }
    }

    const canPushPlayer = !player.isDead && !player.isInvulnerable && !(player.dodgeTimer > 0);
    const pRad = player.isMounted ? 0.95 : 0.58;
    for (const e of active) {
      if (canPushPlayer) {
        let dx = player.position.x - e.position.x;
        let dz = player.position.z - e.position.z;
        const minSep = e.radius + pRad;
        const dSq = dx * dx + dz * dz;
        if (dSq < minSep * minSep) {
          let d = Math.sqrt(dSq);
          if (d <= 0.001) {
            dx = Math.sin(e.facingYaw || 0);
            dz = Math.cos(e.facingYaw || 0);
            d = Math.hypot(dx, dz) || 1;
          }
          const overlap = minSep - d;
          const nx = dx / d;
          const nz = dz / d;
          // Push enemy more than player so combat feels responsive
          e.position.x -= nx * overlap * 0.7;
          e.position.z -= nz * overlap * 0.7;
          player.position.x += nx * overlap * 0.3;
          player.position.z += nz * overlap * 0.3;
          this.terrain.resolveObstacles(player.position, pRad);
          player.position.y = this.terrain.getHeight(player.position.x, player.position.z);
          if (player.mesh) player.mesh.position.copy(player.position);
        }
      }
      e._clampOutsideSafeZones();
      this.terrain.resolveObstacles(e.position, e.radius);
      e.position.y = this.terrain.getHeight(e.position.x, e.position.z);
      e.mesh.position.copy(e.position);
    }

    // Update enemy acid projectiles (sub-stepped, wall-first, safe-zone blocked, visual-matched 0.90 hit radius)
    for (let i = this.enemyProjectiles.length - 1; i >= 0; i--) {
      const p = this.enemyProjectiles[i];
      p.life -= dt;
      const moveDist = 17 * dt;
      const steps = Math.max(1, Math.ceil(moveDist / 0.45));
      const stepLen = moveDist / steps;
      let done = false;

      for (let s = 0; s < steps && !done; s++) {
        const nx = p.mesh.position.x + p.dir.x * stepLen;
        const nz = p.mesh.position.z + p.dir.z * stepLen;
        const ny = this.terrain.getHeight(nx, nz) + 1.25;
        p.mesh.position.set(nx, ny, nz);

        if (this.terrain.isPointBlocked(nx, nz, 0.32) || this.terrain.isInSafeZone({ x: nx, z: nz })) {
          this.vfx?.spawnHitSparks(p.mesh.position, 0x9dff4a, false);
          done = true;
          break;
        }

        const dPlayer = Math.hypot(nx - player.position.x, nz - player.position.z);
        const yDiff = Math.abs(ny - (player.position.y + 1.0));
        if (!player.isDead && dPlayer < 0.90 && yDiff < 1.6) {
          const hit = player.takeDamage(p.dmg, p.mesh.position, harvestSystem);
          if (hit && !this.terrain.isInSafeZone(player.position)) {
            player.radiation = Math.min(100, player.radiation + 9);
          }
          this.vfx?.spawnHitSparks(p.mesh.position, 0x9dff4a, false);
          done = true;
        }
      }

      if (!done) this.vfx?.spawnBoltTrail(p.mesh.position, 0x9dff4a);

      if (done || p.life <= 0) {
        this.scene.remove(p.mesh);
        this.enemyProjectiles.splice(i, 1);
      }
    }
  }
}
