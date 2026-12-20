import {
  CLASSES,
  TALENTS,
  WAYPOINTS,
  BOUNTIES,
  FACTION_RANKS,
  ACHIEVEMENTS,
  WEAPON_STYLES,
  DRONE_MODES,
  SKIFF_SKINS,
  PLAYER_TITLES,
  DIFFICULTIES,
  SUIT_PRESETS,
} from '../data/GameData.js?v=5.1';

export class ProgressionSystem {
  constructor(inventory, sound, hud) {
    this.inventory = inventory;
    this.sound = sound;
    this.hud = hud;
    this.player = null;
    this.quests = null;

    this.characterName = 'Runner-01';
    this.classId = 'vanguard';
    this.weaponStyle = 'greatsword';
    this.suitPreset = 'ranger';
    this.difficulty = 'normal';
    this.activeTitleId = 't_drifter';
    this.riftsCleared = 0;
    this.riftClearsById = {};

    // Hover-Skiff & BIT-07 Drone Garage
    this.skiffTier = 1;
    this.skiffSkin = 'standard';
    this.unlockedSkins = new Set(['standard']);
    this.droneTier = 1;
    this.droneMode = 'laser';

    this.talents = Object.fromEntries(TALENTS.map((t) => [t.id, 0]));
    this.attributes = { str: 0, agi: 0, vit: 0, tech: 0, luck: 0 };
    this.discoveredWaypoints = new Set(WAYPOINTS.filter((w) => w.unlockedByDefault).map((w) => w.id));
    this.reputation = 0;

    this.bounties = {};
    for (const b of BOUNTIES) {
      this.bounties[b.id] = { progress: 0, completions: 0 };
    }

    this.achievements = {};
    for (const a of ACHIEVEMENTS) {
      this.achievements[a.id] = { progress: 0, unlocked: false };
    }
    this.bestiary = {};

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

  // Manual RPG Attribute Points (+3 per level, including Lv.1 = 3 starter points!)
  getSpentAttrPoints() {
    return Object.values(this.attributes).reduce((a, b) => a + b, 0);
  }

  getTotalAttrPoints() {
    return (this.player?.level || 1) * 3;
  }

  getAvailableAttrPoints() {
    return Math.max(0, this.getTotalAttrPoints() - this.getSpentAttrPoints());
  }

  resetAll() {
    this.characterName = 'Runner-01';
    this.classId = 'vanguard';
    this.weaponStyle = 'greatsword';
    this.suitPreset = 'ranger';
    this.difficulty = 'normal';
    this.activeTitleId = 't_drifter';
    this.riftsCleared = 0;
    this.riftClearsById = {};
    this.skiffTier = 1;
    this.skiffSkin = 'standard';
    this.unlockedSkins = new Set(['standard']);
    this.droneTier = 1;
    this.droneMode = 'laser';
    this.talents = Object.fromEntries(TALENTS.map((t) => [t.id, 0]));
    this.attributes = { str: 0, agi: 0, vit: 0, tech: 0, luck: 0 };
    this.discoveredWaypoints = new Set(WAYPOINTS.filter((w) => w.unlockedByDefault).map((w) => w.id));
    this.reputation = 0;
    this.bounties = {};
    for (const b of BOUNTIES) this.bounties[b.id] = { progress: 0, completions: 0 };
    this.achievements = {};
    for (const a of ACHIEVEMENTS) this.achievements[a.id] = { progress: 0, unlocked: false };
    this.bestiary = {};
    this.killStreak = 0;
    this.killStreakTimer = 0;
    this._emit();
  }

  investAttribute(attrId, amount = 1) {
    if (!Object.hasOwn(this.attributes, attrId)) return false;
    const avail = this.getAvailableAttrPoints();
    if (avail <= 0) return false;
    const spend = Math.min(avail, Math.max(1, Math.floor(Number(amount) || 1)));
    this.attributes[attrId] += spend;
    this.player?.syncStatsAndVisuals();
    this.sound?.playCraft();
    this._emit();
    return true;
  }

  resetAttributes() {
    this.attributes = { str: 0, agi: 0, vit: 0, tech: 0, luck: 0 };
    this.player?.syncStatsAndVisuals();
    this.sound?.playNpcGreet();
    this._emit();
  }

  getAttributeMods() {
    const a = this.attributes;
    return {
      atkBonus: (a.str || 0) * 3,
      critDmgBonus: (a.str || 0) * 0.015,
      critBonus: (a.agi || 0) * 1.5 + (a.luck || 0) * 1,
      moveSpeedPct: (a.agi || 0) * 0.02,
      cdr: (a.agi || 0) * 0.01 + (a.tech || 0) * 0.015,
      maxHpBonus: (a.vit || 0) * 18,
      defBonus: (a.vit || 0) * 1.5,
      radResBonus: (a.vit || 0) * 1,
      skillPct: (a.tech || 0) * 0.04,
      dronePct: (a.tech || 0) * 0.04,
      lootPct: (a.luck || 0) * 0.05,
    };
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

  getWeaponStyleDef() {
    return WEAPON_STYLES[this.weaponStyle] || WEAPON_STYLES.greatsword;
  }

  setWeaponStyle(styleId) {
    if (!WEAPON_STYLES[styleId]) return false;
    this.weaponStyle = styleId;
    this.player?.syncStatsAndVisuals();
    this.sound?.playCraft();
    this._emit();
    return true;
  }

  getSuitPreset() {
    return SUIT_PRESETS.find((p) => p.id === this.suitPreset) || SUIT_PRESETS[0];
  }

  setSuitPreset(presetId) {
    if (!SUIT_PRESETS.find((p) => p.id === presetId)) return false;
    this.suitPreset = presetId;
    this.player?.syncStatsAndVisuals();
    this._emit();
    return true;
  }

  getDifficultyDef() {
    return DIFFICULTIES[this.difficulty] || DIFFICULTIES.normal;
  }

  setDifficulty(diffId) {
    if (!DIFFICULTIES[diffId]) return false;
    this.difficulty = diffId;
    this._emit();
    return true;
  }

  getActiveTitle() {
    return PLAYER_TITLES.find((t) => t.id === this.activeTitleId) || PLAYER_TITLES[0];
  }

  isTitleUnlocked(titleId) {
    const t = PLAYER_TITLES.find((x) => x.id === titleId);
    if (!t) return false;
    if (t.unlockedByDefault) return true;
    return this.player ? Boolean(t.check?.(this.player, this)) : false;
  }

  setTitle(titleId) {
    if (!this.isTitleUnlocked(titleId)) return false;
    this.activeTitleId = titleId;
    this.sound?.playNpcGreet();
    this._emit();
    return true;
  }

  upgradeSkiff() {
    if (this.skiffTier >= 5) return false;
    const cost = 55 + (this.skiffTier - 1) * 55;
    if (this.inventory.shards < cost) return false;
    this.inventory.addShards(-cost);
    this.skiffTier += 1;
    this.sound?.playLevelUp();
    this._emit();
    return true;
  }

  selectOrBuySkiffSkin(skinId) {
    const def = SKIFF_SKINS[skinId];
    if (!def) return false;
    if (!this.unlockedSkins.has(skinId)) {
      if (this.inventory.shards < def.cost) return false;
      this.inventory.addShards(-def.cost);
      this.unlockedSkins.add(skinId);
      this.sound?.playCoin();
    } else {
      this.sound?.playCraft();
    }
    this.skiffSkin = skinId;
    this.player?.syncSkiffVisuals?.();
    this._emit();
    return true;
  }

  upgradeDrone() {
    if (this.droneTier >= 5) return false;
    const cost = 60 + (this.droneTier - 1) * 60;
    if (this.inventory.shards < cost) return false;
    this.inventory.addShards(-cost);
    this.droneTier += 1;
    this.sound?.playLevelUp();
    this._emit();
    return true;
  }

  setDroneMode(modeId) {
    if (!DRONE_MODES[modeId]) return false;
    this.droneMode = modeId;
    this.sound?.playCraft();
    this._emit();
    return true;
  }

  recordRiftClear(riftId) {
    this.riftsCleared += 1;
    this.riftClearsById[riftId] = (this.riftClearsById[riftId] || 0) + 1;
    this._emit();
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
      characterName: this.characterName,
      classId: this.classId,
      weaponStyle: this.weaponStyle,
      suitPreset: this.suitPreset,
      difficulty: this.difficulty,
      activeTitleId: this.activeTitleId,
      riftsCleared: this.riftsCleared,
      riftClearsById: { ...this.riftClearsById },
      skiffTier: this.skiffTier,
      skiffSkin: this.skiffSkin,
      unlockedSkins: [...this.unlockedSkins],
      droneTier: this.droneTier,
      droneMode: this.droneMode,
      talents: { ...this.talents },
      attributes: { ...this.attributes },
      discoveredWaypoints: [...this.discoveredWaypoints],
      reputation: this.reputation,
      bounties: JSON.parse(JSON.stringify(this.bounties)),
      achievements: JSON.parse(JSON.stringify(this.achievements)),
      bestiary: { ...this.bestiary },
    };
  }

  deserialize(data) {
    if (!data || typeof data !== 'object') return;
    if (typeof data.characterName === 'string' && data.characterName.trim()) {
      this.characterName = data.characterName.trim().slice(0, 18);
    }
    if (data.classId && Object.hasOwn(CLASSES, data.classId)) this.classId = data.classId;
    if (data.weaponStyle && Object.hasOwn(WEAPON_STYLES, data.weaponStyle)) this.weaponStyle = data.weaponStyle;
    if (data.suitPreset && SUIT_PRESETS.find((p) => p.id === data.suitPreset)) this.suitPreset = data.suitPreset;
    if (data.difficulty && Object.hasOwn(DIFFICULTIES, data.difficulty)) this.difficulty = data.difficulty;
    if (Number.isFinite(Number(data.riftsCleared))) this.riftsCleared = Math.max(0, Math.floor(Number(data.riftsCleared)));
    if (data.riftClearsById && typeof data.riftClearsById === 'object') {
      const clean = {};
      for (const [k, v] of Object.entries(data.riftClearsById)) {
        if (Number.isFinite(Number(v)) && Number(v) > 0) clean[k] = Math.floor(Number(v));
      }
      this.riftClearsById = clean;
    }
    if (Number.isFinite(Number(data.skiffTier))) this.skiffTier = Math.max(1, Math.min(5, Math.floor(Number(data.skiffTier))));
    if (Array.isArray(data.unlockedSkins)) {
      this.unlockedSkins = new Set(['standard', ...data.unlockedSkins.filter((s) => Object.hasOwn(SKIFF_SKINS, s))]);
    }
    if (data.skiffSkin && Object.hasOwn(SKIFF_SKINS, data.skiffSkin) && this.unlockedSkins.has(data.skiffSkin)) {
      this.skiffSkin = data.skiffSkin;
    }
    if (Number.isFinite(Number(data.droneTier))) this.droneTier = Math.max(1, Math.min(5, Math.floor(Number(data.droneTier))));
    if (data.droneMode && Object.hasOwn(DRONE_MODES, data.droneMode)) this.droneMode = data.droneMode;
    if (data.talents && typeof data.talents === 'object') {
      for (const t of TALENTS) {
        const val = Number(data.talents[t.id]);
        if (Number.isFinite(val)) {
          this.talents[t.id] = Math.max(0, Math.min(t.maxRank, Math.floor(val)));
        }
      }
    }
    if (data.attributes && typeof data.attributes === 'object') {
      for (const k of ['str', 'agi', 'vit', 'tech', 'luck']) {
        const val = Number(data.attributes[k]);
        if (Number.isFinite(val)) {
          this.attributes[k] = Math.max(0, Math.floor(val));
        }
      }
    } else {
      this.attributes = { str: 0, agi: 0, vit: 0, tech: 0, luck: 0 };
    }
    const validWpIds = new Set(WAYPOINTS.map((w) => w.id));
    if (Array.isArray(data.discoveredWaypoints)) {
      this.discoveredWaypoints = new Set([
        ...WAYPOINTS.filter((w) => w.unlockedByDefault).map((w) => w.id),
        ...data.discoveredWaypoints.filter((id) => validWpIds.has(id)),
      ]);
    }
    if (Number.isFinite(Number(data.reputation))) this.reputation = Math.max(0, Math.floor(Number(data.reputation)));
    if (data.bounties && typeof data.bounties === 'object') {
      for (const b of BOUNTIES) {
        if (data.bounties[b.id]) {
          const p = Number(data.bounties[b.id].progress);
          const c = Number(data.bounties[b.id].completions);
          this.bounties[b.id] = {
            progress: Number.isFinite(p) ? Math.max(0, Math.min(b.required, Math.floor(p))) : 0,
            completions: Number.isFinite(c) ? Math.max(0, Math.floor(c)) : 0,
          };
        }
      }
    }
    if (data.achievements && typeof data.achievements === 'object') {
      for (const a of ACHIEVEMENTS) {
        if (data.achievements[a.id]) {
          const p = Number(data.achievements[a.id].progress);
          this.achievements[a.id] = {
            progress: Number.isFinite(p) ? Math.max(0, Math.min(a.required, Math.floor(p))) : 0,
            unlocked: Boolean(data.achievements[a.id].unlocked),
          };
        }
      }
    }
    if (data.bestiary && typeof data.bestiary === 'object') {
      const cleanBest = {};
      for (const [k, v] of Object.entries(data.bestiary)) {
        if (Number.isFinite(Number(v)) && Number(v) > 0) cleanBest[k] = Math.floor(Number(v));
      }
      this.bestiary = cleanBest;
    }
    if (data.activeTitleId && PLAYER_TITLES.find((t) => t.id === data.activeTitleId)) {
      this.activeTitleId = this.isTitleUnlocked(data.activeTitleId) ? data.activeTitleId : 't_drifter';
    }
    this._emit();
  }
}
