import * as THREE from 'three';
import { createScavengerMesh } from '../world/ProceduralAssets.js?v=5.2';
import { SKIFF_SKINS } from '../data/GameData.js?v=5.1';

export class Player {
  constructor(scene, camera, terrain, sound, hud, inventory, vfx = null, progression = null) {
    this.scene = scene;
    this.camera = camera;
    this.terrain = terrain;
    this.sound = sound;
    this.hud = hud;
    this.inventory = inventory;
    this.vfx = vfx;
    this.progression = progression;
    this.interactiveProps = null;
    this.worldEvents = null;
    this.dungeonSystem = null;
    this.skyBackdrop = null;
    this.slowMoTimer = 0;
    this.counterCritReady = false;

    this.meshParts = createScavengerMesh();
    this.mesh = this.meshParts.root;
    this.scene.add(this.mesh);

    // Build Hover-Skiff mount mesh attached under player (shown when mounted via V)
    this._buildHoverSkiff();
    // Build Bio-Overdrive barrier sphere & Target Lock ground ring
    this._buildCombatRings();

    // RPG Level & Progression
    this.level = 1;
    this.xp = 0;
    this.xpToNext = 100;
    this.stats = this._computeStats();

    this.maxHp = this.stats.maxHp;
    this.hp = this.maxHp;
    this.radiation = 0;
    this.isDead = false;
    this.uiModalOpen = false;
    this.isMounted = false;

    // Spawn inside Aegis Sanctuary facing North
    this.position = new THREE.Vector3(0, terrain.getHeight(0, 10), 10);
    this.facingYaw = Math.PI;
    this.camYaw = 0;
    this.camPitch = 0.44;
    this.camDistance = 9.5;
    this.smoothCamPos = new THREE.Vector3();
    this._camNeedsSnap = true;
    this.moveSpeed = 8.2;

    // Dodge-roll & i-frames
    this.dodgeTimer = 0;
    this.dodgeDuration = 0.38;
    this.dodgeIFrameEnd = 0.06;
    this.dodgeCooldown = 0;
    this.dodgeDir = new THREE.Vector3();

    // Snappy 3-hit directional melee combo
    this.attackTimer = 0;
    this.attackDuration = 0.24;
    this.attackCooldown = 0;
    this.comboStep = 0; // 1, 2, 3
    this.comboResetTimer = 0;
    this.hitStopTimer = 0;
    this.hitEnemyIds = new Set();
    this.lockedEnemyId = null;

    // 4 Active Abilities (always usable on cooldown; supercharged at >= 35% Radiation!)
    this.abilities = {
      dash: { cd: 0, baseCd: 5.0, label: 'DASH', key: '1' },
      nova: { cd: 0, baseCd: 7.0, label: 'NOVA', key: '2' },
      railgun: { cd: 0, baseCd: 2.4, label: 'RAIL', key: '3' },
      overdrive: { cd: 0, baseCd: 12.0, label: 'SHIELD', key: '4' },
    };

    // Active ability runtime states
    this.dashTimer = 0;
    this.dashDir = new THREE.Vector3();
    this.dashHitIds = new Set();
    this.dashOvercharged = false;

    this.novaTimer = 0;
    this.novaOvercharged = false;
    this.novaPendingHit = false;

    this.overdriveTimer = 0;

    // Piercing Railgun / Plasma Bolts
    this.bolts = [];
    this.boltGeo = new THREE.SphereGeometry(0.26, 10, 10);
    this.boltMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(0.8, 2.5, 2.4) });
    this.boltSuperMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(1.4, 2.8, 0.7) });

    // Level-up golden light pillar VFX
    this.levelUpPillar = new THREE.Mesh(
      new THREE.CylinderGeometry(1.25, 1.25, 8.2, 20, 1, true),
      new THREE.MeshBasicMaterial({
        color: 0xffe26a,
        transparent: true,
        opacity: 0,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      }),
    );
    this.scene.add(this.levelUpPillar);
    this.levelUpTimer = 0;

    this.geigerTimer = 0;
    this.stepDustTimer = 0;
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

  _buildHoverSkiff() {
    this.skiff = new THREE.Group();
    this.skiffHullMat = new THREE.MeshStandardMaterial({ color: 0x35464a, metalness: 0.65, roughness: 0.3 });
    this.skiffGlowMat = new THREE.MeshBasicMaterial({
      color: new THREE.Color(0.55, 2.1, 2.0),
      transparent: true,
      opacity: 0.85,
      side: THREE.DoubleSide,
    });

    const board = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.16, 2.65), this.skiffHullMat);
    board.position.y = 0.28;
    this.skiff.add(board);

    const nose = new THREE.Mesh(new THREE.ConeGeometry(0.62, 0.9, 4), this.skiffHullMat);
    nose.rotation.x = Math.PI / 2;
    nose.rotation.y = Math.PI / 4;
    nose.position.set(0, 0.3, 1.55);
    this.skiff.add(nose);

    const thruster = new THREE.Mesh(new THREE.RingGeometry(0.45, 0.72, 20), this.skiffGlowMat);
    thruster.rotation.x = -Math.PI / 2;
    thruster.position.y = 0.12;
    this.skiff.add(thruster);

    this.skiff.visible = false;
    this.mesh.add(this.skiff);
  }

  syncSkiffVisuals() {
    if (!this.skiffHullMat || !this.skiffGlowMat) return;
    const skin = SKIFF_SKINS[this.progression?.skiffSkin] || SKIFF_SKINS.standard;
    this.skiffHullMat.color.setHex(skin.hull);
    this.skiffGlowMat.color.setHex(skin.glow);
  }

  _buildCombatRings() {
    this.novaRing = new THREE.Mesh(
      new THREE.RingGeometry(0.5, 1.05, 36),
      new THREE.MeshBasicMaterial({
        color: 0x9cff57,
        transparent: true,
        opacity: 0,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      }),
    );
    this.novaRing.rotation.x = -Math.PI / 2;
    this.scene.add(this.novaRing);

    this.shieldBubble = new THREE.Mesh(
      new THREE.SphereGeometry(1.38, 16, 12),
      new THREE.MeshBasicMaterial({
        color: 0x68fff0,
        transparent: true,
        opacity: 0,
        wireframe: true,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      }),
    );
    this.shieldBubble.position.y = 1.15;
    this.mesh.add(this.shieldBubble);

    this.lockRing = new THREE.Mesh(
      new THREE.RingGeometry(0.95, 1.18, 28),
      new THREE.MeshBasicMaterial({
        color: 0xffd56e,
        transparent: true,
        opacity: 0.85,
        side: THREE.DoubleSide,
        depthWrite: false,
      }),
    );
    this.lockRing.rotation.x = -Math.PI / 2;
    this.lockRing.visible = false;
    this.scene.add(this.lockRing);
  }

  _computeStats() {
    const classMods = this.progression ? this.progression.getClassDef().mods : null;
    const talentMods = this.progression ? this.progression.getTalentMods() : null;
    const rankIndex = this.progression ? this.progression.getFactionRank().current.rank : 1;
    const weaponStyleDef = this.progression ? this.progression.getWeaponStyleDef() : null;
    const attrMods = this.progression ? this.progression.getAttributeMods() : null;
    return this.inventory.getStats(this.level, classMods, talentMods, rankIndex, weaponStyleDef, attrMods);
  }

  get isInvulnerable() {
    return this.dodgeTimer > this.dodgeIFrameEnd || this.dashTimer > 0;
  }

  get isOvercharged() {
    return this.radiation >= 35;
  }

  get rangedCooldown() {
    return this.abilities.railgun.cd;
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
    const prevMax = this.maxHp || 120;
    const hpRatio = prevMax > 0 ? Math.max(0, Math.min(1, this.hp / prevMax)) : 1;
    this.stats = this._computeStats();
    this.maxHp = this.stats.maxHp;
    if (!this.isDead) {
      this.hp = Math.max(1, Math.min(this.maxHp, Math.round(this.maxHp * hpRatio)));
    }

    // Blend custom character creator suit preset when wearing starter gear
    const suitPreset = this.progression?.getSuitPreset();
    const coatHex = this.inventory.equipped.armor === 'drifter_coat' && suitPreset ? suitPreset.coat : this.stats.coatColor;
    const visorHex = this.inventory.equipped.respirator === 'cloth_filter' && suitPreset ? suitPreset.visor : this.stats.visorColor;

    this.meshParts.coatMat.color.setHex(coatHex);
    this.meshParts.visorMat.color.setHex(visorHex);
    this.meshParts.visorMat.emissive.setHex(visorHex);
    this.meshParts.bladeMat.color.setHex(this.stats.bladeColor);
    if (this.meshParts.bladeEdgeMat) {
      this.meshParts.bladeEdgeMat.color.setHex(this.stats.bladeColor);
      this.meshParts.bladeEdgeMat.emissive.setHex(this.stats.bladeColor);
    }
    this.meshParts.slashArc.material.color.setHex(this.stats.bladeColor);

    // Scale weapon silhouette slightly by Weapon Style (Greatsword = broad, Twin Blades = sleek, Rifle = compact)
    const style = this.progression?.weaponStyle || 'greatsword';
    if (this.meshParts.weaponPivot) {
      if (style === 'greatsword') this.meshParts.weaponPivot.scale.set(1.22, 1.28, 1.15);
      else if (style === 'twin_blades') this.meshParts.weaponPivot.scale.set(0.85, 0.92, 0.9);
      else this.meshParts.weaponPivot.scale.set(0.75, 0.72, 1.35);
    }
    this.syncSkiffVisuals();
  }

  gainXp(rawAmount) {
    if (rawAmount <= 0 || this.isDead) return;
    const stormMult = this.worldEvents?.stormActive && !this.terrain.isInSafeZone(this.position)
      ? (this.worldEvents.weather === 'fallout_storm' ? 1.5 : 1.35)
      : 1.0;
    const nightMult = this.skyBackdrop?.getTimePhase?.().isNight ? 1.25 : 1.0;
    const comboMult = this.progression ? this.progression.getComboXpMultiplier() : 1.0;
    const lootMult = this.stats.lootMult || 1.0;
    const amount = Math.round(rawAmount * stormMult * nightMult * comboMult * lootMult);

    this.xp += amount;
    const bonusTag = stormMult > 1 ? ' (RAD STORM!)' : nightMult > 1 ? ' (NIGHT!)' : comboMult > 1 ? ` (${this.progression.killStreak}×)` : '';
    this.hud.spawnFloatingText(
      this.position.clone().add(new THREE.Vector3(0, 2.55, 0)),
      `+${amount} XP${bonusTag}`,
      '#ffe878',
    );

    let leveled = false;
    while (this.xp >= this.xpToNext) {
      this.xp -= this.xpToNext;
      this.level += 1;
      this.xpToNext = Math.round(100 * Math.pow(1.34, this.level - 1));
      this.syncStatsAndVisuals();
      this.hp = this.maxHp;
      this.radiation = Math.max(0, this.radiation - 30);
      leveled = true;
    }

    if (leveled) {
      this.levelUpTimer = 1.5;
      this.vfx?.spawnHealBurst(this.position, 0xffe46e, 30);
      this.sound.playLevelUp();
      this.hud.showZoneBanner(
        `LEVEL UP — LV. ${this.level}`,
        '+3 Stat Points (INV) & +1 Talent Point (SKILLS) Unlocked!',
        '#ffe475',
      );
    }
  }

  orbitBy(dYaw, dPitch) {
    this.camYaw += dYaw;
    this.camPitch = THREE.MathUtils.clamp(this.camPitch + dPitch, 0.16, 1.18);
  }

  zoomBy(dDist) {
    this.camDistance = THREE.MathUtils.clamp(this.camDistance + dDist, 5.5, 18);
  }

  toggleMount() {
    if (this.isDead || this.uiModalOpen) return;
    if (this.position.z > 290) {
      this.hud.spawnFloatingText(this.position.clone().add(new THREE.Vector3(0, 2.2, 0)), 'NO MOUNT IN RIFT', '#ffb84d');
      return;
    }
    this.isMounted = !this.isMounted;
    this.skiff.visible = this.isMounted;
    this.syncSkiffVisuals();
    this.vfx?.spawnHealBurst(this.position, 0x68fff0, 12);
    this.sound.playDodge();
    this.hud.spawnFloatingText(
      this.position.clone().add(new THREE.Vector3(0, 2.2, 0)),
      this.isMounted ? `HOVER-SKIFF MK.${this.progression?.skiffTier || 1}` : 'DISMOUNTED',
      '#7ef5ff',
    );
  }

  dismount() {
    if (!this.isMounted) return;
    this.isMounted = false;
    this.skiff.visible = false;
  }

  teleportTo(x, z, label = 'Fast Travel') {
    if (this.isDead) return;
    if (this.dungeonSystem?.isInRift) this.dungeonSystem.abandonRift(this);
    this.dismount();
    this.position.set(x, this.terrain.getHeight(x, z), z);
    this.facingYaw = Math.PI;
    this.vfx?.spawnHealBurst(this.position, 0x68fff0, 26);
    this.sound.playHeal();
    this.onTeleport?.(x, z);
    this.hud.showZoneBanner('FAST TRAVEL', `Arrived at ${label}`, '#68fff0');
  }

  recallToLobby() {
    this.teleportTo(0, 10, 'Aegis Sanctuary');
  }

  cycleTargetLock() {
    const list = (this._lastEnemies || []).filter((e) => {
      if (e.isDead) return false;
      return Math.hypot(e.position.x - this.position.x, e.position.z - this.position.z) <= 28;
    });
    if (list.length === 0) {
      this.lockedEnemyId = null;
      return;
    }
    list.sort((a, b) =>
      Math.hypot(a.position.x - this.position.x, a.position.z - this.position.z) -
      Math.hypot(b.position.x - this.position.x, b.position.z - this.position.z),
    );
    const curIdx = list.findIndex((e) => e.id === this.lockedEnemyId);
    const next = list[(curIdx + 1) % list.length];
    this.lockedEnemyId = next.id;
    this.hud.spawnFloatingText(
      next.position.clone().add(new THREE.Vector3(0, 2.4, 0)),
      'LOCKED',
      '#ffd56e',
    );
  }

  _findAimTarget(maxRange = 10) {
    const list = this._lastEnemies || [];
    if (this.lockedEnemyId) {
      const locked = list.find((e) => e.id === this.lockedEnemyId && !e.isDead);
      if (
        locked &&
        Math.hypot(locked.position.x - this.position.x, locked.position.z - this.position.z) <= maxRange + 6 &&
        this.terrain.hasLineOfSight(this.position, locked.position, 0.12)
      ) {
        return locked;
      }
      this.lockedEnemyId = null;
    }
    let best = null;
    let bestDist = maxRange;
    for (const e of list) {
      if (e.isDead) continue;
      const d = Math.hypot(e.position.x - this.position.x, e.position.z - this.position.z);
      if (d < bestDist && this.terrain.hasLineOfSight(this.position, e.position, 0.12)) {
        bestDist = d;
        best = e;
      }
    }
    return best;
  }

  _applyLifesteal(dealt) {
    if (dealt <= 0 || !this.stats.lifesteal || this.hp >= this.maxHp) return;
    const heal = Math.max(1, Math.round(dealt * this.stats.lifesteal));
    this.hp = Math.min(this.maxHp, this.hp + heal);
  }

  _bindInputs() {
    window.addEventListener('keydown', (e) => {
      const code = e.code;
      if (this.uiModalOpen) return;

      if (code === 'Tab') {
        e.preventDefault();
        this.cycleTargetLock();
        return;
      }

      this.keys.add(code);
      if (this.isDead) {
        if (code === 'KeyR') this.respawn();
        return;
      }

      if (code === 'Space' || (code === 'ShiftLeft' && !this.isMounted)) this.tryDodge();
      if (code === 'KeyJ') this.tryAttack();
      if (code === 'Digit1') this.tryAbilityDash();
      if (code === 'Digit2' || code === 'KeyQ') this.tryAbilityNova();
      if (code === 'Digit3' || code === 'KeyR') this.tryAbilityRailgun();
      if (code === 'Digit4') this.tryAbilityOverdrive();
      if (code === 'Digit5') this.useQuickItem('bio_suture');
      if (code === 'Digit6') this.useQuickItem('chelation_tonic');
      if (code === 'KeyV') this.toggleMount();
      if (code === 'KeyT') this.cycleTargetLock();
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
      const isGameCanvas =
        (e.target?.tagName === 'CANVAS' && e.target.id !== 'minimap-canvas' && e.target.id !== 'worldmap-canvas') ||
        Boolean(document.pointerLockElement);
      if (e.button === 2 || e.button === 1) {
        if (isGameCanvas) this.isDraggingOrbit = true;
      } else if (e.button === 0 && isGameCanvas) {
        if (!this.isDead) this.tryAttack();
      }
    });

    window.addEventListener('pointerup', (e) => {
      if (e.pointerType === 'mouse' && (e.button === 2 || e.button === 1)) {
        this.isDraggingOrbit = false;
      }
    });

    window.addEventListener('contextmenu', (e) => e.preventDefault());

    window.addEventListener('mousemove', (e) => {
      if (this.uiModalOpen) return;
      if (document.pointerLockElement || this.isDraggingOrbit) {
        this.orbitBy(-e.movementX * 0.0042, e.movementY * 0.0032);
      }
    });

    window.addEventListener('wheel', (e) => {
      if (this.uiModalOpen) return;
      if (e.target?.closest?.('.ui-interactive')) return;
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
    if (!res.ok) {
      this.hud.spawnFloatingText(
        this.position.clone().add(new THREE.Vector3(0, 2.2, 0)),
        res.reason === 'Out of stock' ? 'OUT OF STOCK' : res.reason,
        '#ff9e85',
      );
      return false;
    }
    this.sound.playHeal();
    if (res.isBuff) {
      const col = new THREE.Color(res.def.buffColor || '#ffe066').getHex();
      this.vfx?.spawnHealBurst(this.position, col, 22);
      this.hud.spawnFloatingText(
        this.position.clone().add(new THREE.Vector3(0, 2.4, 0)),
        `${res.def.buffIcon || '⚡'} ${res.def.buffName}`,
        res.def.buffColor || '#ffe066',
      );
      return true;
    }
    const vfxColor = res.def.radDelta < 0 ? 0x68fff0 : res.def.radDelta > 0 ? 0xa8ff57 : 0x7effaa;
    this.vfx?.spawnHealBurst(this.position, vfxColor, 18);
    const msg = res.def.radDelta < 0
      ? `-${Math.abs(res.def.radDelta)}% RAD  +${res.def.heal} HP`
      : res.def.radDelta > 0
        ? `+${res.def.radDelta}% RAD`
        : `+${res.def.heal} HP`;
    this.hud.spawnFloatingText(this.position.clone().add(new THREE.Vector3(0, 2.3, 0)), msg, '#7ef5c4');
    return true;
  }

  _triggerPerfectDodge() {
    if (this.slowMoTimer > 0) return;
    this.slowMoTimer = 0.55;
    this.counterCritReady = true;
    this.abilities.dash.cd = 0;
    const heal = Math.round(this.maxHp * 0.14);
    this.hp = Math.min(this.maxHp, this.hp + heal);
    this.sound.playPerfectDodge();
    this.vfx?.spawnHealBurst(this.position, 0xffe066, 20);
    this.hud.spawnFloatingText(
      this.position.clone().add(new THREE.Vector3(0, 2.55, 0)),
      `⚡ PERFECT DODGE! COUNTER READY (+${heal} HP)`,
      '#ffe066',
    );
  }

  tryDodge() {
    if (this.isDead || this.uiModalOpen || this.dodgeTimer > 0 || this.dodgeCooldown > 0) return;
    this.dismount();
    const input = this._getMoveInputVector();
    if (input.lengthSq() > 0) {
      this.dodgeDir.copy(input).normalize();
    } else {
      this.dodgeDir.set(Math.sin(this.facingYaw), 0, Math.cos(this.facingYaw));
    }
    this.facingYaw = Math.atan2(this.dodgeDir.x, this.dodgeDir.z);
    this.dodgeTimer = this.dodgeDuration;
    this.dodgeCooldown = 0.72;
    this.vfx?.spawnDust(this.position, 8, 0x8ea6a0);
    this.sound.playDodge();

    // Check if dodging right as a nearby enemy is threatening within its actual reach & LOS -> PERFECT DODGE!
    for (const e of this._lastEnemies || []) {
      if (e.isDead) continue;
      const threatening = e.state === 'WINDUP' || e.state === 'LUNGE' || e.state === 'BOSS_SLAM_TELEGRAPH';
      if (!threatening || e.isRanged) continue;
      const d = Math.hypot(e.position.x - this.position.x, e.position.z - this.position.z);
      const threatR = e.state === 'BOSS_SLAM_TELEGRAPH' ? 9.4 : (e.radius || 0.9) + 4.8;
      if (d < threatR && this.terrain.hasLineOfSight(this.position, e.position, 0.12)) {
        this._triggerPerfectDodge();
        break;
      }
    }
  }

  // 3 Distinct Weapon Styles: Titan Greatsword (heavy 3-hit), Twin Plasma Blades (fast 4-hit), Isotope Rifle (rapid bursts)
  tryAttack() {
    if (this.isDead || this.uiModalOpen || this.attackCooldown > 0 || this.dodgeTimer > 0 || this.dashTimer > 0) return;
    this.dismount();

    const styleDef = this.progression ? this.progression.getWeaponStyleDef() : { id: 'greatsword', speedMult: 1, comboHits: 3 };
    const aimRange = styleDef.isRangedPrimary ? 24 : 8.5;

    const target = this._findAimTarget(aimRange);
    if (target) {
      const toT = target.position.clone().sub(this.position).setY(0);
      if (toT.lengthSq() > 0.04) {
        this.facingYaw = Math.atan2(toT.x, toT.z);
      }
    } else {
      const moveDir = this._getMoveInputVector();
      if (moveDir.lengthSq() > 0.05) {
        this.facingYaw = Math.atan2(moveDir.x, moveDir.z);
      } else {
        this.facingYaw = Math.atan2(-Math.sin(this.camYaw), -Math.cos(this.camYaw));
      }
    }

    const maxCombo = styleDef.comboHits || 3;
    this.comboStep = this.comboResetTimer > 0 ? (this.comboStep % maxCombo) + 1 : 1;
    this.comboResetTimer = 0.98;
    const speedFactor = (this.overdriveTimer > 0 ? 0.78 : 1.0) / (styleDef.speedMult || 1.0);

    // Isotope Pulse Rifle primary fires rapid glowing plasma bursts!
    if (styleDef.isRangedPrimary) {
      this.attackDuration = 0.14 * speedFactor;
      this.attackTimer = this.attackDuration;
      this.attackCooldown = (this.comboStep === maxCombo ? 0.34 : 0.22) * speedFactor;
      const forward = new THREE.Vector3(Math.sin(this.facingYaw), 0, Math.cos(this.facingYaw));
      const shots = this.comboStep === maxCombo ? 2 : 1;
      for (let s = 0; s < shots; s++) {
        const spread = shots > 1 ? (s === 0 ? -0.08 : 0.08) : 0;
        const dir = forward.clone().applyAxisAngle(new THREE.Vector3(0, 1, 0), spread).normalize();
        const mesh = new THREE.Mesh(this.boltGeo, this.comboStep === maxCombo ? this.boltSuperMat : this.boltMat);
        mesh.scale.set(0.65, 0.65, 2.2);
        mesh.rotation.y = Math.atan2(dir.x, dir.z);
        const startPos = this.position.clone().add(new THREE.Vector3(dir.x * 0.9, 1.35, dir.z * 0.9));
        mesh.position.copy(startPos);
        this.scene.add(mesh);
        this.bolts.push({
          mesh,
          dir,
          life: 0.95,
          pierceLeft: this.comboStep === maxCombo ? 2 : 1,
          hitIds: new Set(),
          supercharged: false,
          isPrimaryRifle: true,
        });
      }
      this.vfx?.spawnHitSparks(this.position.clone().add(new THREE.Vector3(forward.x * 0.9, 1.35, forward.z * 0.9)), 0xa8ff4a, false);
      this.sound.playRifleBurst();
      return;
    }

    const isFinisher = this.comboStep === maxCombo;
    this.attackDuration = (isFinisher ? 0.28 : 0.21) * speedFactor;
    this.attackTimer = this.attackDuration;
    this.attackCooldown = (isFinisher ? 0.36 : 0.25) * speedFactor;
    this.hitEnemyIds.clear();
    this.sound.playSwing(isFinisher ? 3 : this.comboStep);
  }

  // [1] Plasma Dash Slash — ALWAYS works on cooldown; supercharged at >= 35% Radiation
  tryAbilityDash() {
    if (this.isDead || this.uiModalOpen) return false;
    const ab = this.abilities.dash;
    if (ab.cd > 0) {
      this.hud.spawnFloatingText(this.position.clone().add(new THREE.Vector3(0, 2.2, 0)), `DASH ${ab.cd.toFixed(1)}s`, '#9ec8c0');
      return false;
    }
    this.dismount();
    ab.cd = ab.baseCd * (1 - (this.stats.cdr || 0));

    const target = this._findAimTarget(14);
    if (target) {
      this.dashDir.copy(target.position).sub(this.position).setY(0);
      if (this.dashDir.lengthSq() > 0.0001) this.dashDir.normalize();
      else this.dashDir.set(Math.sin(this.facingYaw), 0, Math.cos(this.facingYaw));
    } else {
      const move = this._getMoveInputVector();
      if (move.lengthSq() > 0.05) this.dashDir.copy(move).normalize();
      else this.dashDir.set(-Math.sin(this.camYaw), 0, -Math.cos(this.camYaw)).normalize();
    }
    this.facingYaw = Math.atan2(this.dashDir.x, this.dashDir.z);

    this.dashOvercharged = this.radiation >= 35;
    if (this.dashOvercharged) this.radiation = Math.max(0, this.radiation - 20);
    const isStriker = this.progression?.classId === 'striker';
    this.dashTimer = isStriker ? 0.30 : 0.24;
    this.dashHitIds.clear();

    this.vfx?.spawnHitSparks(this.position.clone().add(new THREE.Vector3(0, 1.1, 0)), this.dashOvercharged ? 0x9dff4a : 0x68fff0, true);
    this.sound.playDodge();
    this.sound.playSwing(2);
    this.hud.spawnFloatingText(
      this.position.clone().add(new THREE.Vector3(0, 2.4, 0)),
      this.dashOvercharged ? '⚡ OVERCHARGED DASH!' : 'PLASMA DASH',
      this.dashOvercharged ? '#b8ff4a' : '#7ef5ff',
    );
    return true;
  }

  // [2] Rad-Nova Shockwave — ALWAYS works on cooldown; supercharged at >= 35% Radiation
  tryAbilityNova() {
    if (this.isDead || this.uiModalOpen) return false;
    const ab = this.abilities.nova;
    if (ab.cd > 0) {
      this.hud.spawnFloatingText(this.position.clone().add(new THREE.Vector3(0, 2.2, 0)), `NOVA ${ab.cd.toFixed(1)}s`, '#9ec8c0');
      return false;
    }
    this.dismount();
    ab.cd = ab.baseCd * (1 - (this.stats.cdr || 0));

    this.novaOvercharged = this.radiation >= 35;
    if (this.novaOvercharged) {
      this.radiation = Math.max(0, this.radiation - 30);
      const heal = Math.round(this.maxHp * 0.16);
      this.hp = Math.min(this.maxHp, this.hp + heal);
      this.hud.spawnFloatingText(this.position.clone().add(new THREE.Vector3(0, 2.5, 0)), `☢ RAD-NOVA +${heal} HP!`, '#a8ff4a');
    } else {
      this.hud.spawnFloatingText(this.position.clone().add(new THREE.Vector3(0, 2.4, 0)), 'RAD-NOVA!', '#7eff9e');
    }

    const hitR = this.novaOvercharged ? 10.5 : 7.2;
    this.novaTimer = 0.45;
    this.novaPendingHit = true;
    this.novaHitIds = new Set();
    this.novaBarrelHit = false;
    this.vfx?.spawnSurgeBurst(this.position, hitR - 0.35);
    this.vfx?.addCameraShake(this.novaOvercharged ? 0.34 : 0.2);
    this.sound.playSurge();
    return true;
  }

  // Backwards-compatible alias for Touch button
  tryMutagenSurge() {
    return this.tryAbilityNova();
  }

  // [3] Arc Railgun Bolt — piercing high-velocity energy beam
  tryAbilityRailgun(enemies = null) {
    if (this.isDead || this.uiModalOpen) return false;
    const ab = this.abilities.railgun;
    if (ab.cd > 0) {
      this.hud.spawnFloatingText(this.position.clone().add(new THREE.Vector3(0, 2.2, 0)), `RAIL ${ab.cd.toFixed(1)}s`, '#9ec8c0');
      return false;
    }
    this.dismount();
    ab.cd = ab.baseCd * (1 - (this.stats.cdr || 0));

    const supercharged = this.radiation >= 35;
    if (supercharged) this.radiation = Math.max(0, this.radiation - 15);

    const target = this._findAimTarget(28);
    let dir;
    if (target) {
      dir = target.position.clone().sub(this.position).setY(0);
      if (dir.lengthSq() > 0.0001) dir.normalize();
      else dir.set(Math.sin(this.facingYaw), 0, Math.cos(this.facingYaw));
    } else {
      dir = new THREE.Vector3(-Math.sin(this.camYaw), 0, -Math.cos(this.camYaw)).normalize();
    }
    this.facingYaw = Math.atan2(dir.x, dir.z);

    const mesh = new THREE.Mesh(this.boltGeo, supercharged ? this.boltSuperMat : this.boltMat);
    mesh.scale.set(supercharged ? 1.1 : 0.78, supercharged ? 1.1 : 0.78, supercharged ? 3.8 : 2.8);
    mesh.rotation.y = this.facingYaw;
    const startPos = this.position.clone().add(new THREE.Vector3(dir.x * 0.9, 1.35, dir.z * 0.9));
    mesh.position.copy(startPos);
    this.scene.add(mesh);

    this.vfx?.spawnHitSparks(startPos, supercharged ? 0xa8ff4a : 0x7effe0, supercharged);
    this.bolts.push({
      mesh,
      dir,
      life: 1.25,
      pierceLeft: supercharged ? 4 : 3,
      hitIds: new Set(),
      supercharged,
    });
    this.sound.playRangedShot();
    return true;
  }

  // Backwards-compatible alias for Touch button
  tryRangedAttack(enemies = null) {
    return this.tryAbilityRailgun(enemies);
  }

  // [4] Bio-Overdrive Shield — 6s damage shield + speed boost + instant heal + rad purge
  tryAbilityOverdrive() {
    if (this.isDead || this.uiModalOpen) return false;
    const ab = this.abilities.overdrive;
    if (ab.cd > 0) {
      this.hud.spawnFloatingText(this.position.clone().add(new THREE.Vector3(0, 2.2, 0)), `SHIELD ${ab.cd.toFixed(1)}s`, '#9ec8c0');
      return false;
    }
    ab.cd = ab.baseCd * (1 - (this.stats.cdr || 0));

    const isVanguard = this.progression?.classId === 'vanguard';
    this.overdriveTimer = isVanguard ? 7.5 : 6.0;
    const heal = Math.round(this.maxHp * (isVanguard ? 0.30 : 0.24));
    this.hp = Math.min(this.maxHp, this.hp + heal);
    this.radiation = Math.max(0, this.radiation - 28);

    this.vfx?.spawnHealBurst(this.position, 0x68fff0, 26);
    this.sound.playHeal();
    this.hud.spawnFloatingText(
      this.position.clone().add(new THREE.Vector3(0, 2.45, 0)),
      `BIO-SHIELD +${heal} HP · -28% RAD`,
      '#68fff0',
    );
    return true;
  }

  _rollDamage(baseDamage, isSkill = false) {
    const radBonus = this.radiation >= 35 ? 1.18 : 1.0;
    const skillMult = isSkill ? (this.stats.skillPower || 1.0) : 1.0;
    if (this.counterCritReady) {
      this.counterCritReady = false;
      const total = Math.round(baseDamage * radBonus * skillMult * 2.2);
      this.hud.spawnFloatingText(
        this.position.clone().add(new THREE.Vector3(0, 2.55, 0)),
        '⚡ COUNTER CRIT!',
        '#ffe45c',
      );
      return { total, isCrit: true, isCounter: true };
    }
    const isCrit = Math.random() * 100 < this.stats.crit;
    const total = Math.round(baseDamage * radBonus * skillMult * (isCrit ? (this.stats.critMult || 1.65) : 1.0));
    return { total, isCrit, isCounter: false };
  }

  _triggerChainLightning(hitEnemy, baseDmg, enemies) {
    if (!this.stats.chainLightning || !hitEnemy || !enemies?.length) return;
    if (Math.random() > 0.3) return;
    let jumps = 0;
    for (const other of enemies) {
      if (other.isDead || other.id === hitEnemy.id) continue;
      const d = Math.hypot(other.position.x - hitEnemy.position.x, other.position.z - hitEnemy.position.z);
      if (d <= 9.5 && this.terrain.hasLineOfSight(hitEnemy.position, other.position, 0.12)) {
        const arcDmg = Math.max(8, Math.round(baseDmg * 0.45));
        other.takeDamage(arcDmg, hitEnemy.position, 0.35, false);
        const pos = other.position.clone().add(new THREE.Vector3(0, 1.35, 0));
        this.vfx?.spawnHitSparks(pos, 0x66e3ff, true);
        this.hud.spawnFloatingText(pos, `⚡${arcDmg}`, '#66e3ff');
        jumps++;
        if (jumps >= 2) break;
      }
    }
  }

  getTimeScale() {
    return this.slowMoTimer > 0 ? 0.32 : 1.0;
  }

  takeDamage(rawAmount, sourcePos, harvestSystem) {
    if (this.isDead || this.uiModalOpen) return false;
    if (this.terrain.isInSafeZone(this.position)) return false;
    if (this.isInvulnerable) {
      if (this.dodgeTimer > this.dodgeIFrameEnd) {
        this._triggerPerfectDodge();
      }
      this.vfx?.spawnHealBurst(this.position, 0x7ef5ff, 10);
      return false;
    }

    this.dismount();
    const shieldMult = this.overdriveTimer > 0 ? 0.62 : 1.0;
    const mitigated = Math.max(3, Math.round((rawAmount - this.stats.def * 0.45) * shieldMult));
    this.hp = Math.max(0, this.hp - mitigated);
    this.sound.playPlayerHurt();
    this.vfx?.spawnHitSparks(this.position.clone().add(new THREE.Vector3(0, 1.3, 0)), 0xff5a5a, false);
    this.vfx?.addCameraShake(0.22);
    harvestSystem?.interrupt();
    this.hud.spawnFloatingText(
      this.position.clone().add(new THREE.Vector3(0, 2.1, 0)),
      this.overdriveTimer > 0 ? `-${mitigated} (SHIELD)` : `-${mitigated}`,
      '#ff5e5e',
    );

    if (sourcePos) {
      const push = this.position.clone().sub(sourcePos).setY(0);
      if (push.lengthSq() > 0.0001) push.normalize();
      else push.set(-Math.sin(this.facingYaw), 0, -Math.cos(this.facingYaw));
      this.position.addScaledVector(push, 0.8);
      this.terrain.resolveObstacles(this.position, 0.58);
      this.position.y = this.terrain.getHeight(this.position.x, this.position.z);
    }

    if (this.hp <= 0) {
      this.isDead = true;
      this.meshParts.rig.rotation.set(0, 0, Math.PI / 2);
      this.meshParts.rig.position.y = 0.35;
      this.hud.setDeathVisible(true);
    }
    return true;
  }

  respawn() {
    this.dungeonSystem?.abandonRift(this);
    this.hp = this.maxHp;
    this.radiation = 0;
    this.isDead = false;
    this.counterCritReady = false;
    this.slowMoTimer = 0;
    this.dismount();
    this.position.set(0, this.terrain.getHeight(0, 10), 10);
    this.facingYaw = Math.PI;
    this.meshParts.rig.rotation.set(0, 0, 0);
    this.meshParts.rig.position.y = 0;
    this.vfx?.spawnHealBurst(this.position, 0x68fff0, 24);
    this.hud.setDeathVisible(false);
    this.hud.showZoneBanner('REDEPLOYED', 'Aegis Sanctuary — Safe Town', '#68fff0');
  }

  update(dt, enemies = []) {
    this._lastEnemies = enemies;
    this.inventory.updateBuffs(dt);

    // Perfect-dodge bullet-time timer ticks in real time so player stays responsive
    if (this.slowMoTimer > 0) {
      this.slowMoTimer = Math.max(0, this.slowMoTimer - dt);
    }

    // Brief crunchy hit-stop on heavy finishers/crits
    if (this.hitStopTimer > 0) {
      this.hitStopTimer = Math.max(0, this.hitStopTimer - dt);
      dt *= 0.25;
    }

    if (this.dodgeCooldown > 0) this.dodgeCooldown = Math.max(0, this.dodgeCooldown - dt);
    if (this.attackCooldown > 0) this.attackCooldown = Math.max(0, this.attackCooldown - dt);
    if (this.comboResetTimer > 0) this.comboResetTimer = Math.max(0, this.comboResetTimer - dt);
    if (this.overdriveTimer > 0) this.overdriveTimer = Math.max(0, this.overdriveTimer - dt);

    for (const ab of Object.values(this.abilities)) {
      if (ab.cd > 0) ab.cd = Math.max(0, ab.cd - dt);
    }

    if (!this.uiModalOpen) {
      if (this.keys.has('ArrowLeft')) this.orbitBy(2.1 * dt, 0);
      if (this.keys.has('ArrowRight')) this.orbitBy(-2.1 * dt, 0);
      if (this.keys.has('ArrowUp')) this.orbitBy(0, -1.4 * dt);
      if (this.keys.has('ArrowDown')) this.orbitBy(0, 1.4 * dt);
    }

    // Target lock reticle indicator
    const lockedEnemy = this.lockedEnemyId
      ? enemies.find((e) => e.id === this.lockedEnemyId && !e.isDead && e.position.distanceTo(this.position) < 32)
      : null;
    if (lockedEnemy) {
      this.lockRing.visible = true;
      const sc = (lockedEnemy.radius || 0.8) * 1.15;
      this.lockRing.scale.set(sc, sc, 1);
      this.lockRing.position.set(lockedEnemy.position.x, lockedEnemy.position.y + 0.16, lockedEnemy.position.z);
      this.lockRing.rotation.z += dt * 2.4;
    } else {
      this.lockedEnemyId = null;
      this.lockRing.visible = false;
    }

    // Bio-Overdrive shield bubble visual
    if (this.overdriveTimer > 0) {
      this.shieldBubble.material.opacity = 0.24 + Math.sin(this.animTime * 4) * 0.08;
      this.shieldBubble.rotation.y += dt * 1.8;
    } else {
      this.shieldBubble.material.opacity = 0;
    }

    // Movement, Dodge-Roll, or Plasma Dash Slash
    let speedFactor = 0;
    let rollArcY = 0;
    let skiffTurbo = false;
    if (!this.isDead) {
      if (this.dashTimer > 0) {
        this.dashTimer = Math.max(0, this.dashTimer - dt);
        const totalDist = 34 * dt;
        const steps = Math.max(1, Math.ceil(totalDist / 0.45));
        const stepDist = totalDist / steps;
        const hitRad = this.dashOvercharged ? 3.8 : 3.0;
        for (let s = 0; s < steps; s++) {
          this.position.addScaledVector(this.dashDir, stepDist);
          this.terrain.resolveObstacles(this.position, 0.58);
          this.position.y = this.terrain.getHeight(this.position.x, this.position.z);
          for (const enemy of enemies) {
            if (enemy.isDead || this.dashHitIds.has(enemy.id)) continue;
            const d = Math.hypot(enemy.position.x - this.position.x, enemy.position.z - this.position.z);
            if (d <= hitRad + (enemy.radius || 0.7) && this.terrain.hasLineOfSight(this.position, enemy.position, 0.12)) {
              const mult = this.dashOvercharged ? 2.55 : 1.85;
              const { total, isCrit } = this._rollDamage(this.stats.atk * mult, true);
              enemy.takeDamage(total, this.position, 1.8, isCrit);
              this._applyLifesteal(total);
              this._triggerChainLightning(enemy, total, enemies);
              this.vfx?.spawnHitSparks(enemy.position.clone().add(new THREE.Vector3(0, 1.2, 0)), this.dashOvercharged ? 0xa8ff4a : 0x68fff0, true);
              this.sound.playHit(true);
              this.dashHitIds.add(enemy.id);
            }
          }
          this.interactiveProps?.checkBarrelHit(this.position, hitRad, enemies, this);
        }
        this.vfx?.spawnDodgeTrail(this.position, this.dashOvercharged ? 0xa8ff4a : 0x68fff0);
      } else if (this.dodgeTimer > 0) {
        this.dodgeTimer = Math.max(0, this.dodgeTimer - dt);
        const totalDist = 15.5 * dt;
        const steps = Math.max(1, Math.ceil(totalDist / 0.45));
        for (let s = 0; s < steps; s++) {
          this.position.addScaledVector(this.dodgeDir, totalDist / steps);
          this.terrain.resolveObstacles(this.position, 0.58);
        }
        const rollProgress = 1 - this.dodgeTimer / this.dodgeDuration;
        this.meshParts.rig.rotation.x = rollProgress * Math.PI * 2;
        rollArcY = Math.sin(rollProgress * Math.PI) * 1.15;
        this.vfx?.spawnDodgeTrail(this.position, this.stats.visorColor);
      } else {
        this.meshParts.rig.rotation.x = 0;
        const moveDir = this._getMoveInputVector();
        if (moveDir.lengthSq() > 0) {
          const skiffTier = this.progression?.skiffTier || 1;
          skiffTurbo = this.isMounted && (this.keys.has('ShiftLeft') || this.keys.has('ShiftRight'));
          const mountMult = this.isMounted
            ? (1.75 + (skiffTier - 1) * 0.22) * (skiffTurbo ? 1.32 : 1.0)
            : 1.0;
          const overdriveMult = this.overdriveTimer > 0 ? 1.22 : 1.0;
          const baseSpd = this.moveSpeed * (this.stats.moveSpeedMult || 1) * mountMult * overdriveMult;
          const styleDef = this.progression?.getWeaponStyleDef();
          const atkSlow = styleDef?.id === 'twin_blades' ? 0.72 : 0.52;
          const speed = this.attackTimer > 0 ? baseSpd * atkSlow : baseSpd;
          const colRad = this.isMounted ? 0.95 : 0.58;
          const moveDist = speed * dt;
          const steps = Math.max(1, Math.ceil(moveDist / 0.48));
          for (let s = 0; s < steps; s++) {
            this.position.addScaledVector(moveDir, moveDist / steps);
            this.terrain.resolveObstacles(this.position, colRad);
          }

          const targetYaw = Math.atan2(moveDir.x, moveDir.z);
          let diff = targetYaw - this.facingYaw;
          while (diff > Math.PI) diff -= Math.PI * 2;
          while (diff < -Math.PI) diff += Math.PI * 2;
          this.facingYaw += diff * Math.min(1, dt * 15);
          speedFactor = moveDir.length();
        }
      }
    }

    for (const mat of this.meshParts.bodyMats) {
      mat.emissive?.setHex(
        this.counterCritReady
          ? 0x4d4010
          : this.isInvulnerable
            ? 0x2a8896
            : this.overdriveTimer > 0
              ? 0x18524a
              : 0x000000,
      );
    }

    this.terrain.resolveObstacles(this.position, this.isMounted ? 0.95 : 0.58);
    this.position.y = this.terrain.getHeight(this.position.x, this.position.z);
    this.mesh.position.copy(this.position);
    this.mesh.rotation.y = this.facingYaw;

    this.animTime += dt * (speedFactor > 0.05 ? 12 : 2.3);
    const swing = !this.isMounted && speedFactor > 0.05 ? Math.sin(this.animTime) * 0.65 * Math.min(1, speedFactor) : 0;
    this.meshParts.leftLeg.rotation.x = swing;
    this.meshParts.rightLeg.rotation.x = -swing;
    if (this.meshParts.leftArm) this.meshParts.leftArm.rotation.x = -swing * 0.72;
    if (this.meshParts.cape) {
      const targetCape = this.isMounted
        ? (skiffTurbo ? 0.92 : 0.65)
        : speedFactor > 0.05
          ? 0.34 + Math.abs(Math.sin(this.animTime * 0.9)) * 0.22
          : 0.06 + Math.sin(this.animTime * 1.1) * 0.04;
      this.meshParts.cape.rotation.x = THREE.MathUtils.lerp(this.meshParts.cape.rotation.x, targetCape, Math.min(1, dt * 10));
    }

    if (this.isDead) {
      this.meshParts.rig.position.y = 0.35;
    } else if (this.dodgeTimer > 0) {
      this.meshParts.rig.position.y = rollArcY;
    } else if (this.isMounted) {
      this.meshParts.rig.position.y = 0.48 + Math.sin(this.animTime * 2.2) * 0.08;
      this.skiff.position.y = Math.sin(this.animTime * 2.2) * 0.08;
    } else {
      this.meshParts.rig.position.y = speedFactor > 0.05
        ? Math.abs(Math.sin(this.animTime)) * 0.09
        : Math.sin(this.animTime * 1.1) * 0.025;
    }

    // Footstep / hover-skiff trail dust (extra neon trail on Turbo)
    if (speedFactor > 0.35 && this.dodgeTimer <= 0) {
      this.stepDustTimer -= dt;
      if (this.stepDustTimer <= 0) {
        this.stepDustTimer = skiffTurbo ? 0.045 : this.isMounted ? 0.09 : 0.24;
        const skinGlow = SKIFF_SKINS[this.progression?.skiffSkin]?.glow ?? 0x68fff0;
        this.vfx?.spawnDust(this.position, skiffTurbo ? 4 : this.isMounted ? 3 : 2, this.isMounted ? skinGlow : 0x878d7d);
      }
    }

    // Snappy Multi-Style Melee Combo (Greatsword 3-hit / Twin Blades 4-hit; Rifle uses primary bolts)
    const styleDef = this.progression?.getWeaponStyleDef();
    const isRifle = Boolean(styleDef?.isRangedPrimary);
    const maxCombo = styleDef?.comboHits || 3;

    if (this.attackTimer > 0 && !isRifle) {
      this.attackTimer = Math.max(0, this.attackTimer - dt);
      const t = 1 - this.attackTimer / Math.max(0.01, this.attackDuration);
      const dirSign = this.comboStep % 2 === 0 ? -1 : 1;
      const isFinisher = this.comboStep >= maxCombo;

      // Subtle forward step-in lunge during early swing for crisp action feel
      if (t < 0.45) {
        const lungeSpd = isFinisher ? 6.5 : 3.8;
        this.position.x += Math.sin(this.facingYaw) * lungeSpd * dt;
        this.position.z += Math.cos(this.facingYaw) * lungeSpd * dt;
        this.terrain.resolveObstacles(this.position, 0.58);
        this.position.y = this.terrain.getHeight(this.position.x, this.position.z);
        this.mesh.position.copy(this.position);
      }

      if (isFinisher) {
        this.meshParts.weaponPivot.rotation.y = -2.2 + t * 5.2;
        this.meshParts.slashArc.scale.setScalar(styleDef?.id === 'greatsword' ? 1.5 : 1.28);
      } else {
        const isVanguard = this.progression?.classId === 'vanguard';
        const baseReach = (isFinisher ? 4.2 : 3.5) + (styleDef?.reachBonus || 0) + (isVanguard ? 0.55 : 0);
        // Scale visual slashArc directly from baseReach so ring outer edge matches hit reach (ring outer=2.55, offset=0.35)
        this.meshParts.slashArc.scale.setScalar(Math.max(0.8, (baseReach - 0.35) / 2.55));
        this.meshParts.weaponPivot.rotation.y = dirSign * (-1.35 + t * 2.75);
      }
      this.meshParts.slashArc.material.opacity = Math.sin(t * Math.PI) * 0.86;
      this.meshParts.slashArc.rotation.z = dirSign * (t - 0.5);

      if (t > 0.22 && t < 0.72) {
        const forward = new THREE.Vector3(Math.sin(this.facingYaw), 0, Math.cos(this.facingYaw));
        const isVanguard = this.progression?.classId === 'vanguard';
        const baseReach = (isFinisher ? 4.2 : 3.5) + (styleDef?.reachBonus || 0) + (isVanguard ? 0.55 : 0);
        const arcDotMin = isFinisher ? -0.25 : 0.05;

        for (const enemy of enemies) {
          if (enemy.isDead || this.hitEnemyIds.has(enemy.id)) continue;
          const dx = enemy.position.x - this.position.x;
          const dz = enemy.position.z - this.position.z;
          const dist = Math.hypot(dx, dz);
          const eRad = enemy.radius || 0.7;
          const hitReach = baseReach + eRad;
          const dot = dist > 0.001 ? (dx * forward.x + dz * forward.z) / dist : 1;
          if (
            dist < hitReach &&
            (dist < 0.75 + eRad || dot > arcDotMin) &&
            this.terrain.hasLineOfSight(this.position, enemy.position, 0.12)
          ) {
            const comboMult = isFinisher ? 1.62 : this.comboStep >= 2 ? 1.18 : 1.0;
            const { total, isCrit } = this._rollDamage(this.stats.atk * comboMult, false);
            const kb = styleDef?.id === 'greatsword' ? (isFinisher ? 2.6 : 1.45) : (isFinisher ? 1.8 : 0.9);
            enemy.takeDamage(total, this.position, kb, isCrit);
            this._applyLifesteal(total);
            this._triggerChainLightning(enemy, total, enemies);
            const hitPos = enemy.position.clone().add(new THREE.Vector3(0, 1.25 * (enemy.meshParts?.scale || 1), 0));
            this.vfx?.spawnHitSparks(hitPos, isCrit ? 0xffa64d : this.stats.bladeColor, isCrit || isFinisher);
            this.sound.playHit(isCrit || isFinisher);
            if (isFinisher || isCrit) {
              this.hitStopTimer = 0.036;
              this.vfx?.addCameraShake(isFinisher ? 0.18 : 0.1);
            }
            this.hitEnemyIds.add(enemy.id);
          }
        }
        // Check exploding rad barrels within actual weapon reach
        const strikePt = this.position.clone().addScaledVector(forward, baseReach * 0.5);
        this.interactiveProps?.checkBarrelHit(strikePt, baseReach * 0.52, enemies, this);
      }
    } else {
      if (this.attackTimer > 0) this.attackTimer = Math.max(0, this.attackTimer - dt);
      this.meshParts.weaponPivot.rotation.y = THREE.MathUtils.lerp(this.meshParts.weaponPivot.rotation.y, 0, dt * 12);
      this.meshParts.slashArc.material.opacity = 0;
    }

    // Update Piercing Arc Railgun & Isotope Pulse Rifle Bolts (swept ray-march, WALL CHECK FIRST!)
    for (let i = this.bolts.length - 1; i >= 0; i--) {
      const b = this.bolts[i];
      b.life -= dt;
      const spd = b.isPrimaryRifle ? 36 : b.supercharged ? 38 : 32;
      const boltHitPad = b.supercharged ? 0.48 : b.isPrimaryRifle ? 0.28 : 0.34;
      const wallRad = b.supercharged ? 0.28 : 0.20;
      const stepTotal = spd * dt;
      const steps = Math.max(1, Math.ceil(stepTotal / 0.42));
      const stepDist = stepTotal / steps;

      let destroyed = false;
      for (let s = 0; s < steps && !destroyed; s++) {
        b.mesh.position.addScaledVector(b.dir, stepDist);
        b.mesh.position.y = this.terrain.getHeight(b.mesh.position.x, b.mesh.position.z) + 1.3;

        // 1. Check solid walls/obstacles FIRST so bolts never hit enemies/barrels behind cover
        if (this.terrain.isPointBlocked?.(b.mesh.position.x, b.mesh.position.z, wallRad)) {
          this.vfx?.spawnHitSparks(b.mesh.position, 0x7effe0, false);
          destroyed = true;
          break;
        }

        // 2. Check enemies along swept segment
        for (const enemy of enemies) {
          if (enemy.isDead || b.hitIds.has(enemy.id)) continue;
          const dx = b.mesh.position.x - enemy.position.x;
          const dz = b.mesh.position.z - enemy.position.z;
          const rad = (enemy.radius || 0.85) + boltHitPad;
          if (dx * dx + dz * dz < rad * rad) {
            const baseAtk = b.isPrimaryRifle ? this.stats.atk : this.stats.rangedAtk;
            const dmgMult = b.isPrimaryRifle ? 1.05 : b.supercharged ? 2.1 : 1.5;
            const { total, isCrit } = this._rollDamage(baseAtk * dmgMult, !b.isPrimaryRifle);
            enemy.takeDamage(total, this.position, b.isPrimaryRifle ? 0.45 : 0.75, isCrit);
            this._applyLifesteal(total);
            this._triggerChainLightning(enemy, total, enemies);
            this.vfx?.spawnHitSparks(b.mesh.position, b.supercharged || b.isPrimaryRifle ? 0xa8ff4a : 0x7effe0, isCrit || b.supercharged);
            this.sound.playHit(isCrit);
            b.hitIds.add(enemy.id);
            b.pierceLeft--;
            if (b.pierceLeft <= 0) {
              destroyed = true;
              break;
            }
          }
        }

        // 3. Check exploding hazard barrels
        if (!destroyed && this.interactiveProps?.checkBarrelHit(b.mesh.position, boltHitPad + 0.35, enemies, this)) {
          destroyed = true;
        }
      }

      if (!destroyed) {
        this.vfx?.spawnBoltTrail(b.mesh.position, b.isPrimaryRifle ? 0xa8ff4a : b.supercharged ? 0xa8ff4a : 0x7effe0);
      }

      if (destroyed || b.life <= 0) {
        this.scene.remove(b.mesh);
        this.bolts.splice(i, 1);
      }
    }

    // Rad-Nova AoE shockwave (visual ring outer edge exactly matches hitR, expands progressively!)
    if (this.novaTimer > 0) {
      this.novaTimer = Math.max(0, this.novaTimer - dt);
      const p = 1 - this.novaTimer / 0.45;
      const hitR = this.novaOvercharged ? 10.5 : 7.2;
      const maxScale = hitR / 1.05 - 1;
      const scale = 1 + p * maxScale;
      const curWaveR = scale * 1.05;
      this.novaRing.position.set(this.position.x, this.position.y + 0.35, this.position.z);
      this.novaRing.scale.set(scale, scale, 1);
      this.novaRing.material.color.setHex(this.novaOvercharged ? 0xc2ff3d : 0x7eff9e);
      this.novaRing.material.opacity = (1 - p) * 0.88;

      if (this.novaPendingHit) {
        const dmgMult = this.novaOvercharged ? 2.75 : 1.9;
        if (!this.novaHitIds) this.novaHitIds = new Set();
        for (const enemy of enemies) {
          if (enemy.isDead || this.novaHitIds.has(enemy.id)) continue;
          const d = Math.hypot(enemy.position.x - this.position.x, enemy.position.z - this.position.z);
          if (d <= curWaveR + (enemy.radius || 0.7) && this.terrain.hasLineOfSight(this.position, enemy.position, 0.12)) {
            const { total, isCrit } = this._rollDamage(this.stats.atk * dmgMult, true);
            enemy.takeDamage(total, this.position, 2.5, isCrit);
            this._applyLifesteal(total);
            this._triggerChainLightning(enemy, total, enemies);
            this.vfx?.spawnHitSparks(enemy.position.clone().add(new THREE.Vector3(0, 1.2, 0)), 0x9cff57, true);
            this.sound.playHit(true);
            this.novaHitIds.add(enemy.id);
          }
        }
        if (!this.novaBarrelHit) {
          this.interactiveProps?.checkBarrelHit(this.position, curWaveR, enemies, this);
          if (p >= 0.99) this.novaBarrelHit = true;
        }
        if (p >= 0.99) this.novaPendingHit = false;
      }
    } else {
      this.novaRing.material.opacity = 0;
    }

    // Level-up VFX pillar
    if (this.levelUpTimer > 0) {
      this.levelUpTimer = Math.max(0, this.levelUpTimer - dt);
      this.levelUpPillar.position.set(this.position.x, this.position.y + 3.4, this.position.z);
      this.levelUpPillar.rotation.y += dt * 3;
      this.levelUpPillar.material.opacity = (this.levelUpTimer / 1.5) * 0.48;
    } else {
      this.levelUpPillar.material.opacity = 0;
    }

    // Safe Zone regeneration vs Ambient + Hotspot + Storm Radiation (paused while Main Menu / Modal open)
    const inSafe = this.terrain.isInSafeZone(this.position);
    const stormActive = Boolean(this.worldEvents?.stormActive);
    const diffRadMult = this.progression?.getDifficultyDef()?.radMult || 1.0;
    const rawRadRate = this.terrain.getRadiationRate(this.position, stormActive) * diffRadMult;
    const effectiveRadRate = rawRadRate * (1 - this.stats.radRes / 100);

    if (!this.isDead && !this.uiModalOpen) {
      if (inSafe) {
        this.hp = Math.min(this.maxHp, this.hp + 18 * dt);
        this.radiation = Math.max(0, this.radiation - 24 * dt);
      } else if (effectiveRadRate > 0) {
        this.radiation = Math.min(100, this.radiation + effectiveRadRate * dt);
        this.geigerTimer -= dt;
        if (this.geigerTimer <= 0) {
          this.sound.playGeigerClick();
          this.geigerTimer = Math.max(0.07, 0.55 - effectiveRadRate * 0.022);
        }
      }

      if (this.radiation >= 100) {
        this.hp = Math.max(0, this.hp - 10 * dt);
        if (this.hp <= 0) {
          this.isDead = true;
          this.meshParts.rig.rotation.set(0, 0, Math.PI / 2);
          this.meshParts.rig.position.y = 0.35;
          this.hud.setDeathVisible(true);
        }
      }
    }

    // Smooth third-person orbit camera + clean non-accumulating impact shake
    const horiz = Math.cos(this.camPitch) * this.camDistance;
    const vert = Math.sin(this.camPitch) * this.camDistance;
    const desiredCamPos = new THREE.Vector3(
      this.position.x + Math.sin(this.camYaw) * horiz,
      this.position.y + 1.9 + vert,
      this.position.z + Math.cos(this.camYaw) * horiz,
    );
    const groundCam = this.terrain.getHeight(desiredCamPos.x, desiredCamPos.z) + 0.9;
    desiredCamPos.y = Math.max(desiredCamPos.y, groundCam);

    if (this._camNeedsSnap || this.smoothCamPos.distanceToSquared(desiredCamPos) > 900) {
      this.smoothCamPos.copy(desiredCamPos);
      this._camNeedsSnap = false;
    } else {
      this.smoothCamPos.lerp(desiredCamPos, Math.min(1, dt * 12));
    }
    this.camera.position.copy(this.smoothCamPos);
    if (this.vfx) {
      this.camera.position.add(this.vfx.getShakeOffset());
    }
    this.camera.lookAt(this.position.x, this.position.y + 1.5, this.position.z);

    return { inSafe, radRate: effectiveRadRate };
  }

  resetCameraSnap() {
    this._camNeedsSnap = true;
  }

  resetForNewCharacter() {
    this.dismount();
    this.level = 1;
    this.xp = 0;
    this.xpToNext = 100;
    this.radiation = 0;
    this.isDead = false;
    this.counterCritReady = false;
    this.overdriveTimer = 0;
    this.slowMoTimer = 0;
    this.dodgeTimer = 0;
    this.dodgeCooldown = 0;
    this.dashTimer = 0;
    this.novaTimer = 0;
    this.attackTimer = 0;
    this.comboStep = 0;
    this.lockedEnemyId = null;
    for (const ab of Object.values(this.abilities || {})) ab.cd = 0;
    for (const b of this.bolts || []) {
      this.scene.remove(b.mesh);
    }
    this.bolts = [];
    this.meshParts.rig.rotation.set(0, 0, 0);
    this.meshParts.rig.position.y = 0;
    this.position.set(0, this.terrain.getHeight(0, 10), 10);
    this.facingYaw = Math.PI;
    this.mesh.position.copy(this.position);
    this.resetCameraSnap();
  }

  serialize() {
    const safeX = this.position.z > 290 ? 0 : this.position.x;
    const safeZ = this.position.z > 290 ? 10 : this.position.z;
    return {
      level: this.level,
      xp: this.xp,
      xpToNext: this.xpToNext,
      hp: Math.round(this.hp),
      radiation: Math.round(this.radiation),
      x: Number(safeX.toFixed(2)),
      z: Number(safeZ.toFixed(2)),
    };
  }

  deserialize(data) {
    if (!data) return;
    if (Number.isFinite(Number(data.level))) this.level = Math.max(1, Math.floor(Number(data.level)));
    if (Number.isFinite(Number(data.xp))) this.xp = Math.max(0, Math.floor(Number(data.xp)));
    if (Number.isFinite(Number(data.xpToNext))) this.xpToNext = Math.max(50, Math.floor(Number(data.xpToNext)));
    this.syncStatsAndVisuals();
    if (Number.isFinite(Number(data.hp))) this.hp = Math.min(this.maxHp, Math.max(15, Math.round(Number(data.hp))));
    if (Number.isFinite(Number(data.radiation))) this.radiation = Math.max(0, Math.min(100, Math.round(Number(data.radiation))));
    if (Number.isFinite(Number(data.x)) && Number.isFinite(Number(data.z))) {
      const rx = Number(data.z) > 290 ? 0 : Number(data.x);
      const rz = Number(data.z) > 290 ? 10 : Number(data.z);
      this.position.set(rx, this.terrain.getHeight(rx, rz), rz);
    }
  }
}
