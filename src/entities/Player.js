import * as THREE from 'three';
import { createScavengerMesh } from '../world/ProceduralAssets.js';

export class Player {
  constructor(scene, camera, terrain, sound, hud, inventory) {
    this.scene = scene;
    this.camera = camera;
    this.terrain = terrain;
    this.sound = sound;
    this.hud = hud;
    this.inventory = inventory;

    this.meshParts = createScavengerMesh();
    this.mesh = this.meshParts.root;
    this.scene.add(this.mesh);

    // RPG Level & Progression
    this.level = 1;
    this.xp = 0;
    this.xpToNext = 100;
    this.stats = this.inventory.getStats(this.level);

    this.maxHp = this.stats.maxHp;
    this.hp = this.maxHp;
    this.radiation = 0;
    this.isDead = false;
    this.uiModalOpen = false;

    // Spawn inside Aegis Sanctuary Safe Lobby facing North
    this.position = new THREE.Vector3(0, terrain.getHeight(0, 8.5), 8.5);
    this.facingYaw = Math.PI;
    this.camYaw = 0;
    this.camPitch = 0.44;
    this.camDistance = 9.2;
    this.moveSpeed = 7.4;

    // Dodge-roll & i-frames
    this.dodgeTimer = 0;
    this.dodgeDuration = 0.4;
    this.dodgeIFrameEnd = 0.08;
    this.dodgeCooldown = 0;
    this.dodgeDir = new THREE.Vector3();

    // Melee combat
    this.attackTimer = 0;
    this.attackCooldown = 0;
    this.comboStep = 0;
    this.comboResetTimer = 0;
    this.hitEnemyIds = new Set();

    // Ranged Plasma Bolt
    this.rangedCooldown = 0;
    this.bolts = [];
    this.boltGeo = new THREE.SphereGeometry(0.22, 8, 8);
    this.boltMat = new THREE.MeshBasicMaterial({ color: 0x7effe0 });

    // Mutagen Surge ring
    this.surgeRing = new THREE.Mesh(
      new THREE.RingGeometry(0.5, 0.95, 28),
      new THREE.MeshBasicMaterial({ color: 0x9cff57, transparent: true, opacity: 0, side: THREE.DoubleSide }),
    );
    this.surgeRing.rotation.x = -Math.PI / 2;
    this.scene.add(this.surgeRing);
    this.surgeTimer = 0;
    this.surgePendingHit = false;

    // Level-up golden light pillar VFX
    this.levelUpPillar = new THREE.Mesh(
      new THREE.CylinderGeometry(1.15, 1.15, 6.5, 16, 1, true),
      new THREE.MeshBasicMaterial({ color: 0xffe26a, transparent: true, opacity: 0, side: THREE.DoubleSide }),
    );
    this.scene.add(this.levelUpPillar);
    this.levelUpTimer = 0;

    this.geigerTimer = 0;
    this.animTime = 0;
    this.keys = new Set();
    this.isDraggingOrbit = false;
    this.touchMove = null;
    this.onActionKey = null;

    this._bindInputs();
    this.syncStatsAndVisuals();
    this.inventory.onChange(() => this.syncStatsAndVisuals());
    this.mesh.position.copy(this.position);
  }

  get isInvulnerable() {
    return this.dodgeTimer > this.dodgeIFrameEnd;
  }

  setTouchMoveSource(touchMove) {
    this.touchMove = touchMove;
  }

  setUiModalOpen(open) {
    this.uiModalOpen = open;
    if (open) {
      this.keys.clear();
      this.isDraggingOrbit = false;
      if (document.pointerLockElement) document.exitPointerLock?.();
    }
  }

  syncStatsAndVisuals() {
    const prevMax = this.maxHp || 100;
    this.stats = this.inventory.getStats(this.level);
    this.maxHp = this.stats.maxHp;
    if (this.maxHp > prevMax) {
      this.hp += this.maxHp - prevMax;
    }
    this.hp = Math.min(this.maxHp, this.hp);

    this.meshParts.coatMat.color.setHex(this.stats.coatColor);
    this.meshParts.visorMat.color.setHex(this.stats.visorColor);
    this.meshParts.visorMat.emissive.setHex(this.stats.visorColor);
    this.meshParts.bladeMat.color.setHex(this.stats.bladeColor);
    this.meshParts.slashArc.material.color.setHex(this.stats.bladeColor);
  }

  gainXp(amount) {
    if (amount <= 0) return;
    this.xp += amount;
    this.hud.spawnFloatingText(this.position.clone().add(new THREE.Vector3(0, 2.5, 0)), `+${amount} XP`, '#ffe878');

    let leveled = false;
    while (this.xp >= this.xpToNext) {
      this.xp -= this.xpToNext;
      this.level += 1;
      this.xpToNext = Math.round(100 * Math.pow(1.38, this.level - 1));
      this.syncStatsAndVisuals();
      this.hp = this.maxHp;
      this.radiation = Math.max(0, this.radiation - 30);
      leveled = true;
    }

    if (leveled) {
      this.levelUpTimer = 1.4;
      this.sound.playLevelUp();
      this.hud.showZoneBanner(`LEVEL UP — LV. ${this.level}`, 'Max HP & Combat Power Increased!', '#ffe475');
    }
  }

  orbitBy(dYaw, dPitch) {
    this.camYaw += dYaw;
    this.camPitch = THREE.MathUtils.clamp(this.camPitch + dPitch, 0.16, 1.18);
  }

  zoomBy(dDist) {
    this.camDistance = THREE.MathUtils.clamp(this.camDistance + dDist, 5.5, 16);
  }

  _bindInputs() {
    window.addEventListener('keydown', (e) => {
      const code = e.code;
      if (this.uiModalOpen) return;

      this.keys.add(code);
      if (this.isDead) {
        if (code === 'KeyR') this.respawn();
        return;
      }

      if (code === 'Space' || code === 'ShiftLeft') this.tryDodge();
      if (code === 'KeyJ') this.tryAttack();
      if (code === 'KeyQ' || code === 'Digit3') this.tryMutagenSurge();
      if (code === 'KeyR' || code === 'Digit4') this.tryRangedAttack();
      if (code === 'Digit1') this.useQuickItem('bio_suture');
      if (code === 'Digit2') this.useQuickItem('chelation_tonic');
      if (code === 'KeyH') this.recallToLobby();
      if (code === 'KeyE' || code === 'KeyF') this.onActionKey?.('interact');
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
      if (e.pointerType !== 'mouse' || this.uiModalOpen) return;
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
      if (this.uiModalOpen) return;
      if (document.pointerLockElement === document.body || this.isDraggingOrbit) {
        this.orbitBy(-e.movementX * 0.0032, e.movementY * 0.0026);
      }
    });

    window.addEventListener('wheel', (e) => {
      if (this.uiModalOpen) return;
      this.zoomBy(e.deltaY * 0.006);
    });
  }

  _getMoveInputVector() {
    if (this.uiModalOpen) return new THREE.Vector3();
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

  useQuickItem(itemId) {
    const res = this.inventory.useConsumable(itemId, this);
    if (!res.ok) return false;
    this.sound.playHeal();
    const msg = res.def.radDelta < 0
      ? `-${Math.abs(res.def.radDelta)}% RAD  +${res.def.heal} HP`
      : res.def.radDelta > 0
        ? `+${res.def.radDelta}% MUTAGEN`
        : `+${res.def.heal} HP`;
    this.hud.spawnFloatingText(this.position.clone().add(new THREE.Vector3(0, 2.3, 0)), msg, '#7ef5c4');
    return true;
  }

  recallToLobby() {
    if (this.isDead) return;
    this.position.set(0, this.terrain.getHeight(0, 8.5), 8.5);
    this.facingYaw = Math.PI;
    this.sound.playHeal();
    this.hud.showZoneBanner('SANCTUARY RECALL', 'Returned safely to Aegis Sanctuary', '#68fff0');
  }

  tryDodge() {
    if (this.isDead || this.uiModalOpen || this.dodgeTimer > 0 || this.dodgeCooldown > 0) return;
    const input = this._getMoveInputVector();
    if (input.lengthSq() > 0) {
      this.dodgeDir.copy(input).normalize();
    } else {
      this.dodgeDir.set(Math.sin(this.facingYaw), 0, Math.cos(this.facingYaw));
    }
    this.facingYaw = Math.atan2(this.dodgeDir.x, this.dodgeDir.z);
    this.dodgeTimer = this.dodgeDuration;
    this.dodgeCooldown = 0.8;
    this.sound.playDodge();
  }

  tryAttack() {
    if (this.isDead || this.uiModalOpen || this.attackCooldown > 0 || this.dodgeTimer > 0) return;
    this.comboStep = this.comboResetTimer > 0 && this.comboStep === 1 ? 2 : 1;
    this.comboResetTimer = 0.85;
    this.attackTimer = 0.24;
    this.attackCooldown = 0.34;
    this.hitEnemyIds.clear();
    this.sound.playSwing(this.comboStep);
  }

  tryRangedAttack(enemies = null) {
    if (this.isDead || this.uiModalOpen || this.rangedCooldown > 0 || this.dodgeTimer > 0) return;
    this.rangedCooldown = 0.65;

    // Soft target assist toward nearest living enemy in front within 20 units
    let dir = new THREE.Vector3(Math.sin(this.facingYaw), 0, Math.cos(this.facingYaw));
    const list = enemies || this._lastEnemies || [];
    let bestEnemy = null;
    let bestDist = 22;
    for (const enemy of list) {
      if (enemy.isDead) continue;
      const toE = enemy.position.clone().sub(this.position).setY(0);
      const d = toE.length();
      if (d < bestDist && d > 0.5) {
        bestDist = d;
        bestEnemy = enemy;
      }
    }
    if (bestEnemy) {
      dir = bestEnemy.position.clone().sub(this.position).setY(0).normalize();
      this.facingYaw = Math.atan2(dir.x, dir.z);
    }

    const mesh = new THREE.Mesh(this.boltGeo, this.boltMat);
    const startPos = this.position.clone().add(new THREE.Vector3(dir.x * 0.8, 1.35, dir.z * 0.8));
    mesh.position.copy(startPos);
    this.scene.add(mesh);
    this.bolts.push({ mesh, dir, life: 1.15 });
    this.sound.playRangedShot();
  }

  tryMutagenSurge() {
    if (this.isDead || this.uiModalOpen || this.radiation < 35 || this.surgeTimer > 0) return;
    this.radiation = Math.max(0, this.radiation - 35);
    const heal = Math.round(this.maxHp * 0.2);
    this.hp = Math.min(this.maxHp, this.hp + heal);
    this.surgeTimer = 0.45;
    this.surgePendingHit = true;
    this.sound.playSurge();
    this.hud.spawnFloatingText(this.position.clone().add(new THREE.Vector3(0, 2.3, 0)), `+${heal} BIO-SURGE`, '#8eff6a');
  }

  _rollDamage(baseDamage) {
    const radBonus = this.radiation >= 35 ? 1.2 : 1.0;
    const isCrit = Math.random() * 100 < this.stats.crit;
    const total = Math.round(baseDamage * radBonus * (isCrit ? 1.65 : 1.0));
    return { total, isCrit };
  }

  takeDamage(rawAmount, sourcePos, harvestSystem) {
    if (this.isDead) return false;
    if (this.terrain.isInSafeZone(this.position)) return false;
    if (this.isInvulnerable) {
      this.hud.spawnFloatingText(this.position.clone().add(new THREE.Vector3(0, 2.2, 0)), 'DODGED!', '#7ef5ff');
      return false;
    }

    const mitigated = Math.max(3, Math.round(rawAmount - this.stats.def * 0.45));
    this.hp = Math.max(0, this.hp - mitigated);
    this.sound.playPlayerHurt();
    harvestSystem?.interrupt();
    this.hud.spawnFloatingText(this.position.clone().add(new THREE.Vector3(0, 2.1, 0)), `-${mitigated}`, '#ff5e5e');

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
    this.position.set(0, this.terrain.getHeight(0, 8.5), 8.5);
    this.facingYaw = Math.PI;
    this.meshParts.rig.rotation.set(0, 0, 0);
    this.hud.setDeathVisible(false);
    this.hud.showZoneBanner('REDEPLOYED', 'Aegis Sanctuary — Safe Lobby', '#68fff0');
  }

  update(dt, enemies = []) {
    this._lastEnemies = enemies;

    if (this.dodgeCooldown > 0) this.dodgeCooldown = Math.max(0, this.dodgeCooldown - dt);
    if (this.attackCooldown > 0) this.attackCooldown = Math.max(0, this.attackCooldown - dt);
    if (this.rangedCooldown > 0) this.rangedCooldown = Math.max(0, this.rangedCooldown - dt);
    if (this.comboResetTimer > 0) this.comboResetTimer = Math.max(0, this.comboResetTimer - dt);

    // Movement & dodge-roll
    let speedFactor = 0;
    if (!this.isDead) {
      if (this.dodgeTimer > 0) {
        this.dodgeTimer = Math.max(0, this.dodgeTimer - dt);
        this.position.addScaledVector(this.dodgeDir, 14.5 * dt);
        const rollProgress = 1 - this.dodgeTimer / this.dodgeDuration;
        this.meshParts.rig.rotation.x = rollProgress * Math.PI * 2;
      } else {
        this.meshParts.rig.rotation.x = 0;
        const moveDir = this._getMoveInputVector();
        if (moveDir.lengthSq() > 0) {
          const speed = this.attackTimer > 0 ? this.moveSpeed * 0.48 : this.moveSpeed;
          this.position.addScaledVector(moveDir, speed * dt);
          const targetYaw = Math.atan2(moveDir.x, moveDir.z);
          let diff = targetYaw - this.facingYaw;
          while (diff > Math.PI) diff -= Math.PI * 2;
          while (diff < -Math.PI) diff += Math.PI * 2;
          this.facingYaw += diff * Math.min(1, dt * 14);
          speedFactor = moveDir.length();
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

    this.animTime += dt * (speedFactor > 0.05 ? 11.5 : 2);
    const swing = speedFactor > 0.05 ? Math.sin(this.animTime) * 0.65 * Math.min(1, speedFactor) : 0;
    this.meshParts.leftLeg.rotation.x = swing;
    this.meshParts.rightLeg.rotation.x = -swing;

    // Melee cleave hits all enemies inside forward arc
    if (this.attackTimer > 0) {
      this.attackTimer = Math.max(0, this.attackTimer - dt);
      const t = 1 - this.attackTimer / 0.24;
      const dirSign = this.comboStep === 1 ? 1 : -1;
      this.meshParts.weaponPivot.rotation.y = dirSign * (-1.3 + t * 2.6);
      this.meshParts.slashArc.material.opacity = Math.sin(t * Math.PI) * 0.65;
      this.meshParts.slashArc.rotation.z = dirSign * (t - 0.5);

      if (t > 0.25) {
        const forward = new THREE.Vector3(Math.sin(this.facingYaw), 0, Math.cos(this.facingYaw));
        for (const enemy of enemies) {
          if (enemy.isDead || this.hitEnemyIds.has(enemy.id)) continue;
          const toEnemy = enemy.position.clone().sub(this.position).setY(0);
          const dist = toEnemy.length();
          const hitReach = 3.2 + (enemy.radius || 0.7);
          if (dist < hitReach && toEnemy.normalize().dot(forward) > 0.1) {
            const base = this.comboStep === 2 ? this.stats.atk * 1.35 : this.stats.atk;
            const { total, isCrit } = this._rollDamage(base);
            enemy.takeDamage(total, this.position, 1.15, isCrit);
            this.sound.playHit(isCrit);
            this.hitEnemyIds.add(enemy.id);
          }
        }
      }
    } else {
      this.meshParts.weaponPivot.rotation.y = THREE.MathUtils.lerp(this.meshParts.weaponPivot.rotation.y, 0, dt * 12);
      this.meshParts.slashArc.material.opacity = 0;
    }

    // Update ranged plasma bolts
    for (let i = this.bolts.length - 1; i >= 0; i--) {
      const b = this.bolts[i];
      b.life -= dt;
      b.mesh.position.addScaledVector(b.dir, 26 * dt);
      b.mesh.position.y = this.terrain.getHeight(b.mesh.position.x, b.mesh.position.z) + 1.25;

      let hit = false;
      for (const enemy of enemies) {
        if (enemy.isDead) continue;
        const dx = b.mesh.position.x - enemy.position.x;
        const dz = b.mesh.position.z - enemy.position.z;
        const rad = (enemy.radius || 0.85) + 0.65;
        if (dx * dx + dz * dz < rad * rad) {
          const { total, isCrit } = this._rollDamage(this.stats.rangedAtk);
          enemy.takeDamage(total, this.position, 0.55, isCrit);
          this.sound.playHit(isCrit);
          hit = true;
          break;
        }
      }

      if (hit || b.life <= 0) {
        this.scene.remove(b.mesh);
        this.bolts.splice(i, 1);
      }
    }

    // Mutagen Surge AoE shockwave
    if (this.surgeTimer > 0) {
      this.surgeTimer = Math.max(0, this.surgeTimer - dt);
      const p = 1 - this.surgeTimer / 0.45;
      const scale = 1 + p * 7.2;
      this.surgeRing.position.set(this.position.x, this.position.y + 0.35, this.position.z);
      this.surgeRing.scale.set(scale, scale, 1);
      this.surgeRing.material.opacity = (1 - p) * 0.85;

      if (this.surgePendingHit) {
        for (const enemy of enemies) {
          if (enemy.isDead) continue;
          if (enemy.position.distanceTo(this.position) <= 6.8 + (enemy.radius || 0.7)) {
            const { total, isCrit } = this._rollDamage(this.stats.atk * 1.9);
            enemy.takeDamage(total, this.position, 2.2, isCrit);
            this.sound.playHit(true);
          }
        }
        this.surgePendingHit = false;
      }
    } else {
      this.surgeRing.material.opacity = 0;
    }

    // Level-up VFX pillar
    if (this.levelUpTimer > 0) {
      this.levelUpTimer = Math.max(0, this.levelUpTimer - dt);
      this.levelUpPillar.position.set(this.position.x, this.position.y + 3.2, this.position.z);
      this.levelUpPillar.rotation.y += dt * 3;
      this.levelUpPillar.material.opacity = (this.levelUpTimer / 1.4) * 0.45;
    } else {
      this.levelUpPillar.material.opacity = 0;
    }

    // Safe Lobby regeneration vs Radiation hazard
    const inSafe = this.terrain.isInSafeZone(this.position);
    const rawRadRate = this.terrain.getRadiationRate(this.position);
    const effectiveRadRate = rawRadRate * (1 - this.stats.radRes / 100);

    if (!this.isDead) {
      if (inSafe) {
        this.hp = Math.min(this.maxHp, this.hp + 12 * dt);
        this.radiation = Math.max(0, this.radiation - 18 * dt);
      } else if (effectiveRadRate > 0) {
        this.radiation = Math.min(100, this.radiation + effectiveRadRate * dt);
        this.geigerTimer -= dt;
        if (this.geigerTimer <= 0) {
          this.sound.playGeigerClick();
          this.geigerTimer = Math.max(0.08, 0.38 - effectiveRadRate * 0.012);
        }
      } else {
        this.radiation = Math.max(0, this.radiation - 2.2 * dt);
      }

      if (this.radiation >= 100) {
        this.hp = Math.max(0, this.hp - 9 * dt);
        if (this.hp <= 0) {
          this.isDead = true;
          this.meshParts.rig.rotation.z = Math.PI / 2;
          this.hud.setDeathVisible(true);
        }
      }
    }

    // Smooth third-person orbit camera
    const horiz = Math.cos(this.camPitch) * this.camDistance;
    const vert = Math.sin(this.camPitch) * this.camDistance;
    const desiredCamPos = new THREE.Vector3(
      this.position.x + Math.sin(this.camYaw) * horiz,
      this.position.y + 1.9 + vert,
      this.position.z + Math.cos(this.camYaw) * horiz,
    );
    const groundCam = this.terrain.getHeight(desiredCamPos.x, desiredCamPos.z) + 0.8;
    desiredCamPos.y = Math.max(desiredCamPos.y, groundCam);

    this.camera.position.lerp(desiredCamPos, Math.min(1, dt * 12));
    this.camera.lookAt(this.position.x, this.position.y + 1.5, this.position.z);

    return { inSafe, radRate: effectiveRadRate };
  }

  serialize() {
    return {
      level: this.level,
      xp: this.xp,
      xpToNext: this.xpToNext,
      hp: Math.round(this.hp),
      radiation: Math.round(this.radiation),
      x: Number(this.position.x.toFixed(2)),
      z: Number(this.position.z.toFixed(2)),
    };
  }

  deserialize(data) {
    if (!data) return;
    if (typeof data.level === 'number') this.level = Math.max(1, data.level);
    if (typeof data.xp === 'number') this.xp = Math.max(0, data.xp);
    if (typeof data.xpToNext === 'number') this.xpToNext = Math.max(50, data.xpToNext);
    this.syncStatsAndVisuals();
    if (typeof data.hp === 'number') this.hp = Math.min(this.maxHp, Math.max(10, data.hp));
    if (typeof data.radiation === 'number') this.radiation = Math.max(0, Math.min(100, data.radiation));
    if (typeof data.x === 'number' && typeof data.z === 'number') {
      this.position.set(data.x, this.terrain.getHeight(data.x, data.z), data.z);
    }
  }
}
