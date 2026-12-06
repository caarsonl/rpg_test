import {
  CLASSES,
  TALENTS,
  WAYPOINTS,
  BOUNTIES,
  FACTION_RANKS,
  ACHIEVEMENTS,
} from '../data/GameData.js';

export class ProgressionSystem {
  constructor(inventory, sound, hud) {
    this.inventory = inventory;
    this.sound = sound;
    this.hud = hud;
    this.player = null;
    this.quests = null;

    this.classId = 'vanguard';
    this.talents = Object.fromEntries(TALENTS.map((t) => [t.id, 0]));
    this.discoveredWaypoints = new Set(WAYPOINTS.filter((w) => w.unlockedByDefault).map((w) => w.id));
    this.reputation = 0;

    // Repeatable bounties progress
    this.bounties = {};
    for (const b of BOUNTIES) {
      this.bounties[b.id] = { progress: 0, completions: 0 };
    }

    // Achievements & Bestiary
    this.achievements = {};
    for (const a of ACHIEVEMENTS) {
      this.achievements[a.id] = { progress: 0, unlocked: false };
    }
    this.bestiary = {}; // kind -> kill count

    // Live kill-streak combo (decays after 12s without a kill)
    this.killStreak = 0;
    this.killStreakTimer = 0;

    this.listeners = [];
  }

  attach(player, quests) {
    this.player = player;
    this.quests = quests;
  }

  onChange(fn) {
    this.listeners.push(fn);
  }

  _emit() {
    for (const fn of this.listeners) fn(this);
  }

  getClassDef() {
    return CLASSES[this.classId] || CLASSES.vanguard;
  }

  setClass(classId) {
    if (!CLASSES[classId] || this.classId === classId) return false;
    this.classId = classId;
    this.player?.syncStatsAndVisuals();
    this.sound?.playLevelUp();
    this._emit();
    return true;
  }

  getSpentTalentPoints() {
    return Object.values(this.talents).reduce((a, b) => a + b, 0);
  }

  getTotalTalentPoints() {
    const lvl = this.player?.level || 1;
    // Start with 1 free point at Lv.1, +1 every level
    return lvl;
  }

  getAvailableTalentPoints() {
    return Math.max(0, this.getTotalTalentPoints() - this.getSpentTalentPoints());
  }

  investTalent(talentId) {
    const def = TALENTS.find((t) => t.id === talentId);
    if (!def) return false;
    if (this.getAvailableTalentPoints() <= 0) return false;
    const cur = this.talents[talentId] || 0;
    if (cur >= def.maxRank) return false;
    this.talents[talentId] = cur + 1;
    this.player?.syncStatsAndVisuals();
    this.sound?.playCraft();
    this._emit();
    return true;
  }

  resetTalents() {
    for (const t of TALENTS) this.talents[t.id] = 0;
    this.player?.syncStatsAndVisuals();
    this.sound?.playNpcGreet();
    this._emit();
  }

  getTalentMods() {
    const t = this.talents;
    return {
      atkPct: (t.t_brutality || 0) * 0.08,
      critBonus: (t.t_precision || 0) * 4,
      critDmgBonus: (t.t_precision || 0) * 0.12,
      lifesteal: (t.t_vampiric || 0) * 0.03,
      skillPct: (t.t_overcharge || 0) * 0.12,
      cdr: (t.t_haste || 0) * 0.07,
      dronePct: (t.t_drone || 0) * 0.35,
      maxHpBonus: (t.t_fortitude || 0) * 28,
      radResBonus: (t.t_fortitude || 0) * 5,
      moveSpeedPct: (t.t_stride || 0) * 0.08,
      lootPct: (t.t_scavenger || 0) * 0.15,
    };
  }

  getFactionRank() {
    let cur = FACTION_RANKS[0];
    let next = FACTION_RANKS[1] || null;
    for (let i = 0; i < FACTION_RANKS.length; i++) {
      if (this.reputation >= FACTION_RANKS[i].minRep) {
        cur = FACTION_RANKS[i];
        next = FACTION_RANKS[i + 1] || null;
      }
    }
    return { current: cur, next, reputation: this.reputation };
  }

  addReputation(amount) {
    if (amount <= 0) return;
    const prevRank = this.getFactionRank().current.rank;
    this.reputation += Math.round(amount);
    const nextRank = this.getFactionRank().current;
    if (nextRank.rank > prevRank) {
      this.player?.syncStatsAndVisuals();
      this.sound?.playLevelUp();
      this.hud?.showZoneBanner(`RANK UP: ${nextRank.name.toUpperCase()}`, nextRank.perk, '#ffe475');
    }
    this._emit();
  }

  discoverWaypoint(wpId) {
    const wp = WAYPOINTS.find((w) => w.id === wpId);
    if (!wp || this.discoveredWaypoints.has(wpId)) return false;
    this.discoveredWaypoints.add(wpId);
    this.sound?.playLevelUp();
    this.hud?.showZoneBanner('BEACON DISCOVERED', `${wp.name} · Fast-Travel Unlocked (Press M)`, '#68fff0');
    this.player?.gainXp(85);
    this.inventory?.addShards(35);
    this.addReputation(45);
    this.quests?.recordEvent('waypoint', 'any', 1);
    this.recordActivity('waypoint', 'any', 1);
    this._emit();
    return true;
  }

  isWaypointDiscovered(wpId) {
    return this.discoveredWaypoints.has(wpId);
  }

  recordKill(kind, isBoss = false) {
    this.bestiary[kind] = (this.bestiary[kind] || 0) + 1;
    this.killStreak = Math.min(25, this.killStreak + 1);
    this.killStreakTimer = 12.0;

    this.recordActivity('kill', 'any', 1);
    if (isBoss) this.recordActivity('boss', 'any', 1);
    this._emit();
  }

  getComboXpMultiplier() {
    if (this.killStreak >= 10) return 1.4;
    if (this.killStreak >= 6) return 1.3;
    if (this.killStreak >= 3) return 1.2;
    if (this.killStreak >= 2) return 1.1;
    return 1.0;
  }

  recordActivity(type, target = 'any', amount = 1) {
    let changed = false;

    for (const b of BOUNTIES) {
      if (b.type === type && (b.target === 'any' || b.target === target)) {
        const st = this.bounties[b.id];
        if (st && st.progress < b.required) {
          st.progress = Math.min(b.required, st.progress + amount);
          changed = true;
        }
      }
    }

    for (const a of ACHIEVEMENTS) {
      if (a.type === type && (a.target === 'any' || a.target === target)) {
        const st = this.achievements[a.id];
        if (st && !st.unlocked) {
          st.progress = Math.min(a.required, st.progress + amount);
          changed = true;
          if (st.progress >= a.required) {
            st.unlocked = true;
            this.inventory?.addShards(a.rewardShards);
            this.sound?.playLevelUp();
            this.hud?.showZoneBanner('ACHIEVEMENT UNLOCKED', `${a.title} · +${a.rewardShards} Shards`, '#ffb84d');
          }
        }
      }
    }

    if (changed) this._emit();
  }

  claimBounty(bountyId) {
    const def = BOUNTIES.find((b) => b.id === bountyId);
    const st = this.bounties[bountyId];
    if (!def || !st || st.progress < def.required) return false;

    st.progress = 0;
    st.completions += 1;
    this.player?.gainXp(def.rewards.xp);
    this.inventory?.addShards(def.rewards.shards);
    this.addReputation(def.rewards.rep);
    this.sound?.playCoin();
    this._emit();
    return true;
  }

  update(dt) {
    if (this.killStreakTimer > 0) {
      this.killStreakTimer = Math.max(0, this.killStreakTimer - dt);
      if (this.killStreakTimer === 0) {
        this.killStreak = 0;
      }
    }
  }

  serialize() {
    return {
      classId: this.classId,
      talents: { ...this.talents },
      discoveredWaypoints: [...this.discoveredWaypoints],
      reputation: this.reputation,
      bounties: JSON.parse(JSON.stringify(this.bounties)),
      achievements: JSON.parse(JSON.stringify(this.achievements)),
      bestiary: { ...this.bestiary },
    };
  }

  deserialize(data) {
    if (!data || typeof data !== 'object') return;
    if (data.classId && CLASSES[data.classId]) this.classId = data.classId;
    if (data.talents && typeof data.talents === 'object') {
      for (const t of TALENTS) {
        if (typeof data.talents[t.id] === 'number') {
          this.talents[t.id] = Math.max(0, Math.min(t.maxRank, data.talents[t.id]));
        }
      }
    }
    if (Array.isArray(data.discoveredWaypoints)) {
      this.discoveredWaypoints = new Set([
        ...WAYPOINTS.filter((w) => w.unlockedByDefault).map((w) => w.id),
        ...data.discoveredWaypoints,
      ]);
    }
    if (typeof data.reputation === 'number') this.reputation = Math.max(0, data.reputation);
    if (data.bounties && typeof data.bounties === 'object') {
      for (const b of BOUNTIES) {
        if (data.bounties[b.id]) {
          this.bounties[b.id] = {
            progress: Math.min(b.required, data.bounties[b.id].progress || 0),
            completions: data.bounties[b.id].completions || 0,
          };
        }
      }
    }
    if (data.achievements && typeof data.achievements === 'object') {
      for (const a of ACHIEVEMENTS) {
        if (data.achievements[a.id]) {
          this.achievements[a.id] = {
            progress: Math.min(a.required, data.achievements[a.id].progress || 0),
            unlocked: Boolean(data.achievements[a.id].unlocked),
          };
        }
      }
    }
    if (data.bestiary && typeof data.bestiary === 'object') {
      this.bestiary = { ...data.bestiary };
    }
    this._emit();
  }
}
