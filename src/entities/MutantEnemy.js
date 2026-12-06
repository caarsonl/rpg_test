import * as THREE from 'three';
import { createStalkerMesh } from '../world/ProceduralAssets.js';

export class MutantEnemy {
  constructor(scene, terrain, sound, hud, onDeath) {
    this.scene = scene;
    this.terrain = terrain;
    this.sound = sound;
    this.hud = hud;
    this.onDeath = onDeath;

    this.name = 'Isotope Stalker';
    this.home = new THREE.Vector3(10, 0, -5);
    this.meshParts = createStalkerMesh();
    this.mesh = this.meshParts.root;
    this.scene.add(this.mesh);

    this.maxHp = 110;
    this.reset();
  }

  reset() {
    this.hp = this.maxHp;
    this.isDead = false;
    this.state = 'PATROL';
    this.stateTimer = 0;
    this.attackCooldown = 0;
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
    this.mesh.position.copy(this.position);
  }

  _pickPatrolTarget() {
    const a = Math.random() * Math.PI * 2;
    const r = 3 + Math.random() * 6.5;
    this.patrolTarget = new THREE.Vector3(
      this.home.x + Math.cos(a) * r,
      0,
      this.home.z + Math.sin(a) * r,
    );
  }

  takeDamage(amount, sourcePos, knockback = 1.1) {
    if (this.isDead) return;
    this.hp = Math.max(0, this.hp - amount);
    this.hitFlashTimer = 0.14;
    this.hud.spawnFloatingText(this.position.clone().add(new THREE.Vector3(0, 2.0, 0)), `-${amount}`, '#ffe169');

    const push = this.position.clone().sub(sourcePos).setY(0).normalize();
    this.position.addScaledVector(push, knockback);

    if (this.state === 'PATROL') this.state = 'CHASE';

    if (this.hp <= 0) {
      this.isDead = true;
      this.state = 'DEAD';
      this.respawnTimer = 18;
      this.meshParts.body.rotation.z = Math.PI / 2;
      this.onDeath?.(this.position.clone());
    }
  }

  update(dt, player, harvestSystem) {
    if (this.isDead) {
      this.respawnTimer -= dt;
      if (this.respawnTimer < 16.2) this.mesh.visible = false;
      if (this.respawnTimer <= 0) this.reset();
      return;
    }

    if (this.attackCooldown > 0) this.attackCooldown -= dt;
    if (this.hitFlashTimer > 0) this.hitFlashTimer -= dt;

    const toPlayer = player.position.clone().sub(this.position).setY(0);
    const distToPlayer = toPlayer.length();
    let moveSpeed = 0;

    if (this.state === 'PATROL') {
      if (!player.isDead && distToPlayer < 13) {
        this.state = 'CHASE';
      } else {
        const toPatrol = this.patrolTarget.clone().sub(this.position).setY(0);
        if (toPatrol.length() < 0.8) {
          this.stateTimer += dt;
          if (this.stateTimer > 1.4) {
            this.stateTimer = 0;
            this._pickPatrolTarget();
          }
        } else {
          toPatrol.normalize();
          moveSpeed = 2.4;
          this.position.addScaledVector(toPatrol, moveSpeed * dt);
          this.facingYaw = Math.atan2(toPatrol.x, toPatrol.z);
        }
      }
    } else if (this.state === 'CHASE') {
      if (player.isDead || distToPlayer > 22) {
        this.state = 'PATROL';
        this._pickPatrolTarget();
      } else if (distToPlayer < 3.0 && this.attackCooldown <= 0) {
        this.state = 'TELEGRAPH';
        this.stateTimer = 0.55;
        this.lungeDir.copy(toPlayer).normalize();
        this.facingYaw = Math.atan2(this.lungeDir.x, this.lungeDir.z);
        this.hasDealtAttackDamage = false;
        this.sound.playEnemyWarn();
      } else {
        const dir = toPlayer.clone().normalize();
        moveSpeed = 4.6;
        this.position.addScaledVector(dir, moveSpeed * dt);
        this.facingYaw = Math.atan2(dir.x, dir.z);
      }
    } else if (this.state === 'TELEGRAPH') {
      this.stateTimer -= dt;
      this.meshParts.body.position.y = -0.18;
      if (this.stateTimer <= 0) {
        this.state = 'ATTACK';
        this.stateTimer = 0.28;
        this.meshParts.body.position.y = 0;
      }
    } else if (this.state === 'ATTACK') {
      this.stateTimer -= dt;
      this.position.addScaledVector(this.lungeDir, 12.5 * dt);
      if (!this.hasDealtAttackDamage && distToPlayer < 2.45) {
        player.takeDamage(18, this.position, harvestSystem);
        this.hasDealtAttackDamage = true;
      }
      if (this.stateTimer <= 0) {
        this.state = 'RECOVER';
        this.stateTimer = 0.65;
        this.attackCooldown = 1.1;
      }
    } else if (this.state === 'RECOVER') {
      this.stateTimer -= dt;
      if (this.stateTimer <= 0) this.state = 'CHASE';
    }

    if (this.hitFlashTimer > 0) {
      this.meshParts.hideMat.emissive.setHex(0xffffff);
    } else if (this.state === 'TELEGRAPH') {
      this.meshParts.hideMat.emissive.setHex(0x662200);
      this.meshParts.spineMat.emissive.setHex(0xff7b00);
    } else {
      this.meshParts.hideMat.emissive.setHex(0x000000);
      this.meshParts.spineMat.emissive.setHex(0x43d92b);
    }

    this.terrain.resolveObstacles(this.position, 0.7);
    this.position.y = this.terrain.getHeight(this.position.x, this.position.z);
    this.mesh.position.copy(this.position);
    this.mesh.rotation.y = this.facingYaw;

    this.animTime += dt * (moveSpeed > 0 ? 12 : 2);
    this.meshParts.legs.forEach((leg, idx) => {
      const phase = idx % 2 === 0 ? 1 : -1;
      leg.rotation.x = moveSpeed > 0 ? Math.sin(this.animTime) * 0.6 * phase : 0;
    });
  }
}
