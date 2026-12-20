import * as THREE from 'three';

const EVENT_SPOTS = [
  { name: 'Fallout Outskirts Supply Drop', type: 'supply_drop', x: 74, z: 36, tier: 2, kinds: ['spore_hound', 'scavenger', 'spore_hound'] },
  { name: 'Highway Ambush Convoy', type: 'supply_drop', x: -82, z: 36, tier: 3, kinds: ['scavenger', 'stalker', 'scavenger'] },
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

    // Dynamic Weather cycle: 'clear' | 'acid_rain' | 'fallout_storm'
    this.weather = 'clear';
    this.stormActive = false;
    this.stormTimer = 28; // First radioactive weather hits ~28s in!
    this.stormDuration = 28;
    this.activityFeed = null;

    // Dynamic World Event state
    this.activeEvent = null;
    this.nextEventTimer = 16;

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
    const pLvl = player?.level || 1;
    const candidates = EVENT_SPOTS.filter((e) => e.tier <= pLvl + 3);
    const pick = candidates[Math.floor(Math.random() * candidates.length)] || EVENT_SPOTS[0];

    const y = this.terrain.getHeight(pick.x, pick.z);
    this.beaconGroup.position.set(pick.x, y, pick.z);
    this.beaconGroup.visible = true;

    const spawnedIds = [];
    pick.kinds.forEach((kind, idx) => {
      const a = (idx / pick.kinds.length) * Math.PI * 2;
      const safePos = new THREE.Vector3(pick.x + Math.cos(a) * 5.5, 0, pick.z + Math.sin(a) * 5.5);
      this.terrain.resolveObstacles(safePos, 1.4);
      const enemy = this.enemyManager.spawnEventEnemy(kind, safePos.x, safePos.z, false);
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
    this.activityFeed?.push('WORLD', `Live Event: ${pick.name} has begun!`, '#ffe066');
  }

  _completeEvent(player) {
    const ev = this.activeEvent;
    if (!ev) return;

    const diffMult = this.progression?.getDifficultyDef().rewardMult || 1.0;
    const xpReward = Math.round((150 + ev.tier * 48) * diffMult);
    const shardReward = Math.round((70 + ev.tier * 28) * diffMult);
    const gear = this.interactiveProps.inventory.rollGearDrop(ev.tier + 1, true, 0.4);
    const gem = this.interactiveProps.inventory.rollGemDrop(ev.tier >= 5 ? 'epic' : 'rare');
    this.interactiveProps.inventory.addShards(shardReward);

    if (player && !player.isDead) player.gainXp(xpReward);
    this.progression?.addReputation(95);
    this.progression?.recordActivity('event', 'any', 1);

    this.sound?.playLegendaryDrop();
    this.hud?.showZoneBanner(
      'WORLD EVENT CLEARED!',
      `${ev.name} · +${xpReward} XP · +${shardReward}◈ · Gem: ${gem?.name} · ${gear?.name}!`,
      '#ffb84d',
    );
    this.activityFeed?.push('LOOT', `Event Cleared! +${shardReward}◈, ${gem?.name} & ${gear?.name}!`, '#ffb84d');

    this.beaconGroup.visible = false;
    this.activeEvent = null;
    this.nextEventTimer = 60;
  }

  _expireEvent() {
    if (!this.activeEvent) return;
    this.enemyManager.despawnEventEnemies(this.activeEvent.enemyIds);
    this.beaconGroup.visible = false;
    this.activeEvent = null;
    this.nextEventTimer = 42;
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
    // Pause overworld weather/event timers while inside an instanced Raid Rift
    if (player?.dungeonSystem?.isInRift) return;

    // 1. Dynamic Radioactive Weather cycle (Clear -> Acid Rain / Fallout Storm)
    this.stormTimer -= dt;
    if (this.weather === 'clear' && this.stormTimer <= 0) {
      const isHeavy = Math.random() < 0.55;
      this.weather = isHeavy ? 'fallout_storm' : 'acid_rain';
      this.stormActive = true;
      this.stormTimer = this.stormDuration;
      this.skyBackdrop?.setWeather(this.weather);
      this.sound?.playBossSlam();
      if (isHeavy) {
        this.hud?.showZoneBanner('☢ FALLOUT STORM', 'Heavy Radiation Outdoors · +50% XP & Shards Bonus!', '#b8ff3d');
        this.activityFeed?.push('RAD', '☢ FALLOUT STORM sweeping the basin (+50% XP & Shards)!', '#c4ff4d');
      } else {
        this.hud?.showZoneBanner('☢ ACID RAIN', 'Toxic Downpour · +35% XP & Shards Outdoors!', '#9eff57');
        this.activityFeed?.push('RAD', '☢ Acid Rain pouring across the wasteland (+35% XP & Shards)!', '#9eff57');
      }
    } else if (this.weather !== 'clear' && this.stormTimer <= 0) {
      this.weather = 'clear';
      this.stormActive = false;
      this.stormTimer = 62 + Math.random() * 25;
      this.skyBackdrop?.setWeather('clear');
      this.activityFeed?.push('RAD', 'Radioactive weather front cleared.', '#a8e6c8');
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
