import * as THREE from 'three';

const EVENT_SPOTS = [
  { name: 'Fallout Outskirts Supply Drop', type: 'supply_drop', x: 74, z: 36, tier: 2, kinds: ['spore_hound', 'scavenger', 'spore_hound'] },
  { name: 'Highway Ambush Convoy', type: 'supply_drop', x: -86, z: 42, tier: 3, kinds: ['scavenger', 'stalker', 'scavenger'] },
  { name: 'Ash Array Signal Flare', type: 'reactor_surge', x: 24, z: 136, tier: 4, kinds: ['stalker', 'charger', 'rad_spitter'] },
  { name: 'Crater Isotope Surge', type: 'reactor_surge', x: 100, z: -56, tier: 5, kinds: ['stalker', 'rad_spitter', 'charger'] },
  { name: 'Toxic Mire Swarm', type: 'bounty_hunt', x: -96, z: -80, tier: 6, kinds: ['rad_spitter', 'charger', 'meltdown_brute'] },
  { name: 'Reactor Core Breach', type: 'reactor_surge', x: 134, z: -144, tier: 8, kinds: ['meltdown_brute', 'rad_spitter', 'meltdown_brute'] },
];

export class WorldEventSystem {
  constructor(scene, terrain, enemyManager, interactiveProps, progression, sound, hud, skyBackdrop) {
    this.scene = scene;
    this.terrain = terrain;
    this.enemyManager = enemyManager;
    this.interactiveProps = interactiveProps;
    this.progression = progression;
    this.sound = sound;
    this.hud = hud;
    this.skyBackdrop = skyBackdrop;

    // Periodic Fallout Storm state
    this.stormActive = false;
    this.stormTimer = 42; // First storm hits ~42s in so player experiences radioactive weather early!
    this.stormDuration = 26;

    // Dynamic World Event state
    this.activeEvent = null;
    this.nextEventTimer = 18; // First world event spawns 18s after start!

    this._buildEventBeacon();
  }

  _buildEventBeacon() {
    this.beaconGroup = new THREE.Group();
    const beam = new THREE.Mesh(
      new THREE.CylinderGeometry(0.45, 1.8, 52, 12, 1, true),
      new THREE.MeshBasicMaterial({
        color: 0xffc44d,
        transparent: true,
        opacity: 0.36,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        side: THREE.DoubleSide,
      }),
    );
    beam.position.y = 26;
    this.beaconGroup.add(beam);

    const ring = new THREE.Mesh(
      new THREE.RingGeometry(4.5, 5.4, 32),
      new THREE.MeshBasicMaterial({
        color: 0xffd56e,
        transparent: true,
        opacity: 0.65,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      }),
    );
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.25;
    this.beaconGroup.add(ring);

    this.beaconRing = ring;
    this.beaconGroup.visible = false;
    this.scene.add(this.beaconGroup);
  }

  _spawnEvent(player) {
    // Pick an event tier roughly matched to player's level (but slightly adventurous)
    const pLvl = player?.level || 1;
    const candidates = EVENT_SPOTS.filter((e) => e.tier <= pLvl + 3);
    const pick = candidates[Math.floor(Math.random() * candidates.length)] || EVENT_SPOTS[0];

    const y = this.terrain.getHeight(pick.x, pick.z);
    this.beaconGroup.position.set(pick.x, y, pick.z);
    this.beaconGroup.visible = true;

    const spawnedIds = [];
    pick.kinds.forEach((kind, idx) => {
      const a = (idx / pick.kinds.length) * Math.PI * 2;
      const ex = pick.x + Math.cos(a) * 5.5;
      const ez = pick.z + Math.sin(a) * 5.5;
      const enemy = this.enemyManager.spawnEventEnemy(kind, ex, ez);
      if (enemy) spawnedIds.push(enemy.id);
    });

    this.activeEvent = {
      ...pick,
      enemyIds: spawnedIds,
      totalEnemies: spawnedIds.length,
      timeLeft: 135,
    };

    this.sound?.playNpcGreet();
    this.hud?.showZoneBanner('WORLD EVENT ACTIVE', `${pick.name} · Check Map (M) for Golden Beacon!`, '#ffd56e');
  }

  _completeEvent(player) {
    const ev = this.activeEvent;
    if (!ev) return;

    const xpReward = 140 + ev.tier * 45;
    const shardReward = 65 + ev.tier * 25;
    const gear = this.interactiveProps.inventory.rollGearDrop(ev.tier + 1, true, 0.35);

    this.interactiveProps.spawnLootDrop(
      new THREE.Vector3(ev.x, this.terrain.getHeight(ev.x, ev.z), ev.z),
      { shards: shardReward, gear, rarity: gear?.rarity || 'epic' },
    );
    if (player && !player.isDead) player.gainXp(xpReward);
    this.progression?.addReputation(85);
    this.progression?.recordActivity('event', 'any', 1);

    this.sound?.playLevelUp();
    this.hud?.showZoneBanner(
      'WORLD EVENT CLEARED!',
      `${ev.name} · +${xpReward} XP · +${shardReward}◈ · Bonus Gear Dropped!`,
      '#ffb84d',
    );

    this.beaconGroup.visible = false;
    this.activeEvent = null;
    this.nextEventTimer = 65;
  }

  _expireEvent() {
    if (!this.activeEvent) return;
    this.enemyManager.despawnEventEnemies(this.activeEvent.enemyIds);
    this.beaconGroup.visible = false;
    this.activeEvent = null;
    this.nextEventTimer = 45;
  }

  getActiveEventSummary(playerPos) {
    if (!this.activeEvent) return null;
    const alive = this.activeEvent.enemyIds.filter((id) => {
      const e = this.enemyManager.enemies.find((en) => en.id === id);
      return e && !e.isDead;
    }).length;
    const dist = playerPos
      ? Math.round(Math.hypot(playerPos.x - this.activeEvent.x, playerPos.z - this.activeEvent.z))
      : 0;
    return {
      name: this.activeEvent.name,
      remaining: alive,
      total: this.activeEvent.totalEnemies,
      timeLeft: Math.ceil(this.activeEvent.timeLeft),
      dist,
      x: this.activeEvent.x,
      z: this.activeEvent.z,
    };
  }

  update(dt, elapsed, player) {
    // 1. Fallout Storm cycle
    this.stormTimer -= dt;
    if (!this.stormActive && this.stormTimer <= 0) {
      this.stormActive = true;
      this.stormTimer = this.stormDuration;
      this.skyBackdrop?.setStormIntensity(1.0);
      this.sound?.playBossSlam();
      this.hud?.showZoneBanner(
        '☢ FALLOUT STORM INCOMING',
        'Heavy Radiation Outdoors · +50% XP & Shards Bonus During Storm!',
        '#b8ff3d',
      );
    } else if (this.stormActive && this.stormTimer <= 0) {
      this.stormActive = false;
      this.stormTimer = 78 + Math.random() * 25;
      this.skyBackdrop?.setStormIntensity(0.0);
      this.hud?.showZoneBanner('FALLOUT STORM CLEARED', 'Ambient radiation returning to baseline', '#a8e6c8');
    }

    // 2. Dynamic World Event cycle
    if (!this.activeEvent) {
      this.nextEventTimer -= dt;
      if (this.nextEventTimer <= 0) {
        this._spawnEvent(player);
      }
    } else {
      this.activeEvent.timeLeft -= dt;
      this.beaconRing.rotation.z += dt * 1.4;
      const alive = this.activeEvent.enemyIds.filter((id) => {
        const e = this.enemyManager.enemies.find((en) => en.id === id);
        return e && !e.isDead;
      }).length;

      if (alive === 0) {
        this._completeEvent(player);
      } else if (this.activeEvent.timeLeft <= 0) {
        this._expireEvent();
      }
    }
  }
}
