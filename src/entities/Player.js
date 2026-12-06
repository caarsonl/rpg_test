import * as THREE from 'three';
import { createScavengerMesh } from '../world/ProceduralAssets.js';

export class Player {
  constructor(scene, camera, terrain, sound, hud) {
    this.scene = scene;
    this.camera = camera;
    this.terrain = terrain;
    this.sound = sound;
    this.hud = hud;

    this.meshParts = createScavengerMesh();
    this.mesh = this.meshParts.root;
    this.scene.add(this.mesh);

    this.maxHp = 100;
    this.hp = 100;
    this.radiation = 0;
    this.isDead = false;

    this.position = new THREE.Vector3(0, terrain.getHeight(0, 4), 4);
    this.facingYaw = Math.PI;
    this.camYaw = 0;
    this.camPitch = 0.42;
    this.camDistance = 8.5;
    this.moveSpeed = 6.8;

    this.dodgeTimer = 0;
    this.dodgeDuration = 0.42;
    this.dodgeIFrameEnd = 0.1;
    this.dodgeCooldown = 0;
    this.dodgeDir = new THREE.Vector3();

    this.attackTimer = 0;
    this.attackCooldown = 0;
    this.comboStep = 0;
    this.comboResetTimer = 0;
    this.hasHitThisSwing = false;

    this.surgeRing = new THREE.Mesh(
      new THREE.RingGeometry(0.5, 0.95, 28),
      new THREE.MeshBasicMaterial({ color: 0x9cff57, transparent: true, opacity: 0, side: THREE.DoubleSide }),
    );
    this.surgeRing.rotation.x = -Math.PI / 2;
    this.scene.add(this.surgeRing);
    this.surgeTimer = 0;
    this.surgePendingHit = false;

    this.geigerTimer = 0;
    this.animTime = 0;
    this.keys = new Set();
    this.isDraggingOrbit = false;
    this.touchMove = null;

    this._bindInputs();
    this.mesh.position.copy(this.position);
  }

  get isInvulnerable() {
    return this.dodgeTimer > this.dodgeIFrameEnd;
  }

  setTouchMoveSource(touchMove) {
    this.touchMove = touchMove;
  }

  orbitBy(dYaw, dPitch) {
    this.camYaw += dYaw;
    this.camPitch = THREE.MathUtils.clamp(this.camPitch + dPitch, 0.18, 1.15);
  }

  zoomBy(dDist) {
    this.camDistance = THREE.MathUtils.clamp(this.camDistance + dDist, 5, 14);
  }

  _bindInputs() {
    window.addEventListener('keydown', (e) => {
      const code = e.code;
      this.keys.add(code);
      if (this.isDead) {
        if (code === 'KeyR') this.respawn();
        return;
      }
      if (code === 'Space' || code === 'ShiftLeft') this.tryDodge();
      if (code === 'KeyJ') this.tryAttack();
      if (code === 'KeyQ') this.tryMutagenSurge();
    });

    window.addEventListener('keyup', (e) => this.keys.delete(e.code));
    const clearDesktopInput = () => {
      this.keys.clear();
      this.isDraggingOrbit = false;
    };
    window.addEventListener('blur', clearDesktopInput);
    window.addEventListener('pagehide', clearDesktopInput);
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) clearDesktopInput();
    });

    window.addEventListener('pointerdown', (e) => {
      if (e.pointerType !== 'mouse') return;
      if (e.button === 2) {
        this.isDraggingOrbit = true;
      } else if (e.button === 0 && e.target.tagName === 'CANVAS') {
        if (document.pointerLockElement !== document.body) {
          document.body.requestPointerLock?.();
        }
        if (!this.isDead) this.tryAttack();
      }
    });

    window.addEventListener('pointerup', (e) => {
      if (e.pointerType === 'mouse' && e.button === 2) this.isDraggingOrbit = false;
    });

    window.addEventListener('contextmenu', (e) => e.preventDefault());

    window.addEventListener('mousemove', (e) => {
      if (document.pointerLockElement === document.body || this.isDraggingOrbit) {
        this.orbitBy(-e.movementX * 0.0032, e.movementY * 0.0026);
      }
    });

    window.addEventListener('wheel', (e) => {
      this.zoomBy(e.deltaY * 0.006);
    });
  }

  _getMoveInputVector() {
    const forward = new THREE.Vector3(-Math.sin(this.camYaw), 0, -Math.cos(this.camYaw));
    const right = new THREE.Vector3(Math.cos(this.camYaw), 0, -Math.sin(this.camYaw));
    const dir = new THREE.Vector3();
    if (this.keys.has('KeyW')) dir.add(forward);
    if (this.keys.has('KeyS')) dir.sub(forward);
    if (this.keys.has('KeyD')) dir.add(right);
    if (this.keys.has('KeyA')) dir.sub(right);
    if (this.touchMove && (this.touchMove.forward !== 0 || this.touchMove.right !== 0)) {
      dir.addScaledVector(forward, this.touchMove.forward);
      dir.addScaledVector(right, this.touchMove.right);
    }
    if (dir.lengthSq() > 1) dir.normalize();
    return dir;
  }

  tryDodge() {
    if (this.dodgeTimer > 0 || this.dodgeCooldown > 0) return;
    const input = this._getMoveInputVector();
    if (input.lengthSq() > 0) {
      this.dodgeDir.copy(input).normalize();
    } else {
      this.dodgeDir.set(Math.sin(this.facingYaw), 0, Math.cos(this.facingYaw));
    }
    this.facingYaw = Math.atan2(this.dodgeDir.x, this.dodgeDir.z);
    this.dodgeTimer = this.dodgeDuration;
    this.dodgeCooldown = 0.85;
    this.sound.playDodge();
  }

  tryAttack() {
    if (this.attackCooldown > 0 || this.dodgeTimer > 0) return;
    this.comboStep = this.comboResetTimer > 0 && this.comboStep === 1 ? 2 : 1;
    this.comboResetTimer = 0.85;
    this.attackTimer = 0.24;
    this.attackCooldown = 0.36;
    this.hasHitThisSwing = false;
    this.sound.playSwing(this.comboStep);
  }

  tryMutagenSurge() {
    if (this.radiation < 35 || this.surgeTimer > 0) return;
    this.radiation = Math.max(0, this.radiation - 35);
    this.hp = Math.min(this.maxHp, this.hp + 18);
    this.surgeTimer = 0.45;
    this.surgePendingHit = true;
    this.sound.playSurge();
    this.hud.spawnFloatingText(this.position.clone().add(new THREE.Vector3(0, 2.3, 0)), '+18 BIO-SURGE', '#8eff6a');
  }

  takeDamage(amount, sourcePos, harvestSystem) {
    if (this.isDead) return false;
    if (this.isInvulnerable) {
      this.hud.spawnFloatingText(this.position.clone().add(new THREE.Vector3(0, 2.2, 0)), 'DODGED!', '#7ef5ff');
      return false;
    }
    this.hp = Math.max(0, this.hp - amount);
    this.sound.playPlayerHurt();
    harvestSystem?.interrupt();
    this.hud.spawnFloatingText(this.position.clone().add(new THREE.Vector3(0, 2.1, 0)), `-${amount}`, '#ff5e5e');

    if (sourcePos) {
      const push = this.position.clone().sub(sourcePos).setY(0).normalize();
      this.position.addScaledVector(push, 0.9);
    }

    if (this.hp <= 0) {
      this.isDead = true;
      this.meshParts.rig.rotation.z = Math.PI / 2;
      this.hud.setDeathVisible(true);
    }
    return true;
  }

  respawn() {
    this.hp = this.maxHp;
    this.radiation = 0;
    this.isDead = false;
    this.position.set(0, this.terrain.getHeight(0, 4), 4);
    this.meshParts.rig.rotation.set(0, 0, 0);
    this.hud.setDeathVisible(false);
  }

  update(dt, enemy) {
    if (this.dodgeCooldown > 0) this.dodgeCooldown = Math.max(0, this.dodgeCooldown - dt);
    if (this.attackCooldown > 0) this.attackCooldown = Math.max(0, this.attackCooldown - dt);
    if (this.comboResetTimer > 0) this.comboResetTimer = Math.max(0, this.comboResetTimer - dt);

    let speedFactor = 0;
    if (!this.isDead) {
      if (this.dodgeTimer > 0) {
        this.dodgeTimer = Math.max(0, this.dodgeTimer - dt);
        this.position.addScaledVector(this.dodgeDir, 13.5 * dt);
        const rollProgress = 1 - this.dodgeTimer / this.dodgeDuration;
        this.meshParts.rig.rotation.x = rollProgress * Math.PI * 2;
      } else {
        this.meshParts.rig.rotation.x = 0;
        const moveDir = this._getMoveInputVector();
        if (moveDir.lengthSq() > 0) {
          const speed = this.attackTimer > 0 ? this.moveSpeed * 0.45 : this.moveSpeed;
          this.position.addScaledVector(moveDir, speed * dt);
          const targetYaw = Math.atan2(moveDir.x, moveDir.z);
          let diff = targetYaw - this.facingYaw;
          while (diff > Math.PI) diff -= Math.PI * 2;
          while (diff < -Math.PI) diff += Math.PI * 2;
          this.facingYaw += diff * Math.min(1, dt * 14);
          speedFactor = 1;
        }
      }
    }

    for (const mat of this.meshParts.bodyMats) {
      mat.emissive?.setHex(this.isInvulnerable ? 0x267580 : 0x000000);
    }

    this.terrain.resolveObstacles(this.position, 0.55);
    this.position.y = this.terrain.getHeight(this.position.x, this.position.z);
    this.mesh.position.copy(this.position);
    this.mesh.rotation.y = this.facingYaw;

    this.animTime += dt * (speedFactor > 0 ? 11 : 2);
    const swing = speedFactor > 0 ? Math.sin(this.animTime) * 0.65 : 0;
    this.meshParts.leftLeg.rotation.x = swing;
    this.meshParts.rightLeg.rotation.x = -swing;

    if (this.attackTimer > 0) {
      this.attackTimer = Math.max(0, this.attackTimer - dt);
      const t = 1 - this.attackTimer / 0.24;
      const dirSign = this.comboStep === 1 ? 1 : -1;
      this.meshParts.weaponPivot.rotation.y = dirSign * (-1.3 + t * 2.6);
      this.meshParts.slashArc.material.opacity = Math.sin(t * Math.PI) * 0.65;
      this.meshParts.slashArc.rotation.z = dirSign * (t - 0.5);

      if (!this.hasHitThisSwing && t > 0.28 && enemy && !enemy.isDead) {
        const toEnemy = enemy.position.clone().sub(this.position).setY(0);
        const dist = toEnemy.length();
        const forward = new THREE.Vector3(Math.sin(this.facingYaw), 0, Math.cos(this.facingYaw));
        if (dist < 3.1 && toEnemy.normalize().dot(forward) > 0.2) {
          const radBonus = this.radiation >= 35 ? 1.2 : 1.0;
          const dmg = Math.round((this.comboStep === 2 ? 32 : 22) * radBonus);
          enemy.takeDamage(dmg, this.position);
          this.sound.playHit();
          this.hasHitThisSwing = true;
        }
      }
    } else {
      this.meshParts.weaponPivot.rotation.y = THREE.MathUtils.lerp(this.meshParts.weaponPivot.rotation.y, 0, dt * 12);
      this.meshParts.slashArc.material.opacity = 0;
    }

    if (this.surgeTimer > 0) {
      this.surgeTimer = Math.max(0, this.surgeTimer - dt);
      const p = 1 - this.surgeTimer / 0.45;
      const scale = 1 + p * 6.5;
      this.surgeRing.position.set(this.position.x, this.position.y + 0.35, this.position.z);
      this.surgeRing.scale.set(scale, scale, 1);
      this.surgeRing.material.opacity = (1 - p) * 0.85;

      if (this.surgePendingHit && enemy && !enemy.isDead) {
        if (enemy.position.distanceTo(this.position) <= 5.8) {
          enemy.takeDamage(45, this.position, 2.2);
          this.sound.playHit();
        }
        this.surgePendingHit = false;
      }
    } else {
      this.surgeRing.material.opacity = 0;
    }

    const radRate = this.terrain.getRadiationRate(this.position);
    if (!this.isDead) {
      if (radRate > 0) {
        this.radiation = Math.min(100, this.radiation + radRate * dt);
        this.geigerTimer -= dt;
        if (this.geigerTimer <= 0) {
          this.sound.playGeigerClick();
          this.geigerTimer = Math.max(0.07, 0.36 - radRate * 0.012);
        }
      } else {
        this.radiation = Math.max(0, this.radiation - 2.4 * dt);
      }

      if (this.radiation >= 100) {
        this.hp = Math.max(0, this.hp - 8 * dt);
        if (this.hp <= 0) {
          this.isDead = true;
          this.meshParts.rig.rotation.z = Math.PI / 2;
          this.hud.setDeathVisible(true);
        }
      }
    }

    const horiz = Math.cos(this.camPitch) * this.camDistance;
    const vert = Math.sin(this.camPitch) * this.camDistance;
    const desiredCamPos = new THREE.Vector3(
      this.position.x + Math.sin(this.camYaw) * horiz,
      this.position.y + 1.8 + vert,
      this.position.z + Math.cos(this.camYaw) * horiz,
    );
    const groundCam = this.terrain.getHeight(desiredCamPos.x, desiredCamPos.z) + 0.7;
    desiredCamPos.y = Math.max(desiredCamPos.y, groundCam);

    this.camera.position.lerp(desiredCamPos, Math.min(1, dt * 12));
    this.camera.lookAt(this.position.x, this.position.y + 1.45, this.position.z);

    return radRate;
  }
}
