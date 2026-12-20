import * as THREE from 'three';
import { RAID_RIFTS } from '../data/GameData.js?v=5.1';

export class DungeonSystem {
  constructor(terrain, enemyManager, interactiveProps, progression, sound, hud, activityFeed, vfx) {
    this.terrain = terrain;
    this.enemyManager = enemyManager;
    this.interactiveProps = interactiveProps;
    this.progression = progression;
    this.sound = sound;
    this.hud = hud;
    this.activityFeed = activityFeed;
    this.vfx = vfx;

    this.activeRift = null;
    this.exitTimer = 0;
  }

  get isInRift() {
    return Boolean(this.activeRift);
  }

  enterRift(riftId, player) {
    if (this.activeRift || !player || player.isDead) return false;
    const def = RAID_RIFTS.find((r) => r.id === riftId);
    if (!def) return false;

    const ac = this.terrain.riftArenaCenter;
    player.dismount();
    player.position.set(ac.x, 0, ac.z + 14);
    player.facingYaw = Math.PI;
    player.hp = player.maxHp;

    this.activeRift = {
      def,
      waveIndex: 0,
      enemyIds: [],
      cleared: false,
    };
    this.exitTimer = 0;

    this.sound?.playRiftPortal();
    this.vfx?.spawnHealBurst(player.position, new THREE.Color(def.color).getHex(), 28);
    this.hud?.showZoneBanner(def.name.toUpperCase(), `Wave 1 / ${def.waves.length} — Survive & Claim Mythic Loot!`, def.color);
    this.activityFeed?.push('RIFT', `Entered ${def.name}!`, def.color);
    this._spawnCurrentWave();
    return true;
  }

  _spawnCurrentWave() {
    const r = this.activeRift;
    if (!r) return;
    const wave = r.def.waves[r.waveIndex];
    if (!wave) return;

    const ac = this.terrain.riftArenaCenter;
    r.enemyIds = [];
    wave.forEach((kind, idx) => {
      const a = (idx / wave.length) * Math.PI * 2 - Math.PI / 2;
      const dist = idx === 0 && wave.length <= 3 ? 8 : 13;
      const ex = ac.x + Math.cos(a) * dist;
      const ez = ac.z + Math.sin(a) * dist - 3;
      const en = this.enemyManager.spawnEventEnemy(kind, ex, ez, true);
      if (en) r.enemyIds.push(en.id);
    });
  }

  abandonRift(player, collectDrops = false) {
    if (!this.activeRift) return;
    if (collectDrops && player && !player.isDead) {
      this.enemyManager?.lootDropManager?.collectAllInRift?.(player);
      this.interactiveProps?.collectAllInRift?.(player);
    } else {
      this.enemyManager?.lootDropManager?.clearRiftDrops?.();
      this.interactiveProps?.clearRiftDrops?.();
    }
    this.enemyManager.despawnEventEnemies(this.activeRift.enemyIds);
    this.activeRift = null;
    this.exitTimer = 0;
    if (player && !player.isDead && player.position.z > 290) {
      player.teleportTo(0, 10, 'Aegis Sanctuary');
    }
  }

  _finishRift(player) {
    const r = this.activeRift;
    if (!r || r.cleared) return;
    r.cleared = true;
    this.exitTimer = 4.5;

    const rew = r.def.rewards;
    const diffMult = this.progression?.getDifficultyDef().rewardMult || 1.0;
    const xp = Math.round(rew.xp * diffMult);
    const shards = Math.round(rew.shards * diffMult);

    const gem = player.inventory.rollGemDrop(rew.gemRarity);
    const gear = player.inventory.rollGearDrop(rew.gearTier, true, 0.55, rew.gemRarity);
    player.inventory.addShards(shards);
    player.gainXp(xp);
    this.progression?.addReputation(rew.rep);
    this.progression?.recordRiftClear(r.def.id);
    this.progression?.recordActivity('event', 'any', 1);

    this.sound?.playLegendaryDrop();
    this.vfx?.spawnHealBurst(player.position, 0xffb84d, 36);
    this.hud?.showZoneBanner(
      'RIFT CLEARED!',
      `+${xp} XP · +${shards}◈ · Gem: ${gem?.name} · ${gear?.name}! Returning in 4.5s...`,
      '#ffb84d',
    );
    this.activityFeed?.push('LOOT', `Cleared ${r.def.name}! Looted ${gem?.name} & ${gear?.name}!`, '#ffb84d');
  }

  getRiftStatus() {
    if (!this.activeRift) return null;
    const alive = this.activeRift.enemyIds.filter((id) => {
      const e = this.enemyManager.enemies.find((en) => en.id === id);
      return e && !e.isDead;
    }).length;
    return {
      name: this.activeRift.def.name,
      wave: this.activeRift.waveIndex + 1,
      totalWaves: this.activeRift.def.waves.length,
      remaining: alive,
      cleared: this.activeRift.cleared,
    };
  }

  update(dt, player) {
    if (!this.activeRift) return;
    if (player.isDead) {
      this.abandonRift(player, false);
      return;
    }

    if (this.activeRift.cleared) {
      this.exitTimer -= dt;
      if (this.exitTimer <= 0) {
        this.abandonRift(player, true);
      }
      return;
    }

    const alive = this.activeRift.enemyIds.filter((id) => {
      const e = this.enemyManager.enemies.find((en) => en.id === id);
      return e && !e.isDead;
    }).length;

    if (alive === 0) {
      this.activeRift.waveIndex += 1;
      if (this.activeRift.waveIndex >= this.activeRift.def.waves.length) {
        this._finishRift(player);
      } else {
        this.sound?.playNpcGreet();
        this.hud?.showZoneBanner(
          `WAVE ${this.activeRift.waveIndex + 1} / ${this.activeRift.def.waves.length}`,
          this.activeRift.waveIndex === this.activeRift.def.waves.length - 1
            ? '⚠ MEGA-BOSS INCOMING!'
            : 'Reinforcements Emerging From Rift!',
          this.activeRift.def.color,
        );
        this._spawnCurrentWave();
      }
    }
  }
}
