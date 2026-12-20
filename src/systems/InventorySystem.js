import {
  ITEMS,
  CRAFT_RECIPES,
  LOOT_AFFIXES,
  RARITY_ORDER,
  ISOTOPE_GEMS,
  GEAR_SETS,
  EQUIP_SLOTS,
} from '../data/GameData.js?v=5.1';

let nextGearUid = 1;

const STARTER_EQUIP = {
  weapon: 'scrap_cleaver',
  armor: 'drifter_coat',
  respirator: 'cloth_filter',
  gloves: 'leather_wraps',
  boots: 'wasteland_boots',
  relic: 'rusty_dogtag',
};

export class InventorySystem {
  constructor() {
    this.listeners = [];
    this.resetToStarter();
  }

  resetToStarter() {
    this.shards = 65;
    this.bagCapacity = 48;
    this.bag = {
      bio_suture: 3,
      chelation_tonic: 2,
      rad_steak: 1,
      scrap_alloy: 3,
      scrap_cleaver: 1,
      drifter_coat: 1,
      cloth_filter: 1,
      leather_wraps: 1,
      wasteland_boots: 1,
      rusty_dogtag: 1,
    };
    this.equipped = { ...STARTER_EQUIP };
    this.baseEnhancements = {};
    this.gearInstances = {};
    this.gems = { gem_onyx: 1 };
    this.socketedGems = {
      weapon: null,
      armor: null,
      respirator: null,
      gloves: null,
      boots: null,
      relic: null,
    };
    this.lockedKeys = new Set();
    this.stash = { bag: {}, gearInstances: {}, gems: {} };
    this.loadouts = [null, null, null];
    this.activeBuffs = {};
    this.blackMarketDeals = [];
    this.blackMarketNextRefresh = 0;
    this.refreshBlackMarket(true);
    this._emit();
  }

  onChange(fn) {
    this.listeners.push(fn);
  }

  _emit() {
    for (const fn of this.listeners) fn(this);
  }

  isLocked(key) {
    return this.lockedKeys.has(key);
  }

  toggleLock(key) {
    if (!key) return false;
    if (this.lockedKeys.has(key)) this.lockedKeys.delete(key);
    else this.lockedKeys.add(key);
    this._emit();
    return this.lockedKeys.has(key);
  }

  getUsedBagSlots() {
    const instCount = Object.keys(this.gearInstances).length;
    const bagCount = Object.values(this.bag).filter((q) => q > 0).length;
    const gemCount = Object.values(this.gems).filter((q) => q > 0).length;
    return instCount + bagCount + gemCount;
  }

  isBagFull() {
    return this.getUsedBagSlots() >= this.bagCapacity;
  }

  getExpandBagCost() {
    if (this.bagCapacity >= 96) return null;
    const steps = Math.max(0, Math.floor((this.bagCapacity - 48) / 12));
    return 80 + steps * 65;
  }

  expandBagCapacity() {
    const cost = this.getExpandBagCost();
    if (!cost || this.shards < cost) return false;
    this.shards -= cost;
    this.bagCapacity = Math.min(96, this.bagCapacity + 12);
    this._emit();
    return true;
  }

  getItemDef(itemKey) {
    if (!itemKey) return null;
    if (itemKey.startsWith('gem:')) {
      const gid = itemKey.slice(4);
      const g = ISOTOPE_GEMS[gid];
      if (!g) return null;
      return { ...g, id: itemKey, gemId: gid, type: 'gem', sellValue: 35 };
    }
    if (this.gearInstances[itemKey]) {
      const inst = this.gearInstances[itemKey];
      return this._hydrateGearInstance(inst);
    }
    if (this.stash.gearInstances[itemKey]) {
      return this._hydrateGearInstance(this.stash.gearInstances[itemKey]);
    }

    const base = ITEMS[itemKey];
    if (!base) return null;
    const upg = this.baseEnhancements[itemKey] || 0;
    if (!base.slot || upg <= 0) return base;
    const upgMult = 1 + upg * 0.14;
    return {
      ...base,
      upgradeLevel: upg,
      name: `${base.name} +${upg}`,
      atk: base.atk ? Math.round(base.atk * upgMult) : 0,
      rangedAtk: base.rangedAtk ? Math.round(base.rangedAtk * upgMult) : 0,
      def: base.def ? Math.round(base.def * upgMult) : 0,
      maxHp: base.maxHp ? Math.round(base.maxHp * upgMult) : 0,
      radRes: base.radRes ? Math.min(82, Math.round(base.radRes * (1 + upg * 0.08))) : 0,
      crit: base.crit ? base.crit + upg : 0,
      moveSpeed: base.moveSpeed ? Math.round(base.moveSpeed * (1 + upg * 0.06)) : 0,
      skillPower: base.skillPower ? Math.round(base.skillPower * upgMult) : 0,
    };
  }

  _hydrateGearInstance(inst) {
    const base = ITEMS[inst.baseId] || ITEMS.scrap_cleaver;
    const upgMult = 1 + (inst.upgradeLevel || 0) * 0.14;
    return {
      ...base,
      id: inst.uid,
      baseId: inst.baseId,
      isInstance: true,
      upgradeLevel: inst.upgradeLevel || 0,
      rarity: inst.rarity || base.rarity,
      affix: inst.affix || null,
      name: `${inst.affix ? inst.affix.prefix + ' ' : ''}${base.name}${inst.upgradeLevel > 0 ? ` +${inst.upgradeLevel}` : ''}`,
      atk: base.atk ? Math.round(base.atk * upgMult) : 0,
      rangedAtk: base.rangedAtk ? Math.round(base.rangedAtk * upgMult) : 0,
      def: base.def ? Math.round(base.def * upgMult) : 0,
      maxHp: base.maxHp ? Math.round(base.maxHp * upgMult) : 0,
      radRes: base.radRes ? Math.min(82, Math.round(base.radRes * (1 + (inst.upgradeLevel || 0) * 0.08))) : 0,
      crit: base.crit ? base.crit + (inst.upgradeLevel || 0) : 0,
      moveSpeed: base.moveSpeed ? Math.round(base.moveSpeed * (1 + (inst.upgradeLevel || 0) * 0.06)) : 0,
      skillPower: base.skillPower ? Math.round(base.skillPower * upgMult) : 0,
      sellValue: Math.round(
        (base.sellValue || 15) *
          (1 + RARITY_ORDER.indexOf(inst.rarity || base.rarity) * 0.35 + (inst.upgradeLevel || 0) * 0.25),
      ),
    };
  }

  getItemScore(def) {
    if (!def) return 0;
    const rIdx = Math.max(0, RARITY_ORDER.indexOf(def.rarity || 'common'));
    let s =
      (def.atk || 0) * 4 +
      (def.def || 0) * 5 +
      (def.maxHp || 0) * 0.45 +
      (def.crit || 0) * 6 +
      (def.radRes || 0) * 2.2 +
      (def.moveSpeed || 0) * 4 +
      (def.skillPower || 0) * 4.5 +
      rIdx * 24 +
      (def.upgradeLevel || 0) * 28;
    if (def.affix) s += 32 + (def.affix.value || 0) * 2;
    return Math.round(s);
  }

  compareWithEquipped(itemKey) {
    const cand = this.getItemDef(itemKey);
    if (!cand || !cand.slot) return null;
    const curKey = this.equipped[cand.slot];
    const cur = this.getItemDef(curKey);
    if (!cur || curKey === itemKey) return { isEquipped: true, deltas: [], powerDelta: 0 };

    const statOf = (d, stat) => {
      let v = d[stat] || 0;
      if (d.affix?.stat === stat) v += d.affix.value || 0;
      return v;
    };
    const fields = [
      ['atk', 'ATK', ''],
      ['def', 'DEF', ''],
      ['maxHp', 'HP', ''],
      ['crit', 'Crit', '%'],
      ['radRes', 'RadRes', '%'],
      ['moveSpeed', 'Speed', '%'],
      ['skillPower', 'Skill', '%'],
      ['lifesteal', 'Lifesteal', '%'],
      ['cdr', 'CDR', '%'],
    ];
    const deltas = [];
    for (const [key, label, unit] of fields) {
      const diff = statOf(cand, key) - statOf(cur, key);
      if (diff !== 0) deltas.push({ key, label, unit, diff });
    }
    const powerDelta = this.getItemScore(cand) - this.getItemScore(cur);
    return { isEquipped: false, currentName: cur.name, deltas, powerDelta };
  }

  getCount(itemId) {
    if (this.gearInstances[itemId]) return 1;
    if (itemId?.startsWith('gem:')) return this.gems[itemId.slice(4)] || 0;
    return this.bag[itemId] || 0;
  }

  addItem(itemId, qty = 1) {
    if (!ITEMS[itemId] || qty <= 0) return;
    this.bag[itemId] = (this.bag[itemId] || 0) + qty;
    this._emit();
  }

  addGearInstance(baseId, rarity = null, forcedAffix = null) {
    const base = ITEMS[baseId];
    if (!base || !base.slot) return null;
    const uid = `gear_${Date.now().toString(36)}_${nextGearUid++}`;
    const finalRarity = rarity || base.rarity;
    const rarityIdx = Math.max(0, RARITY_ORDER.indexOf(finalRarity));

    let affix = forcedAffix;
    if (!affix && (rarityIdx >= 1 || Math.random() < 0.55)) {
      const tmpl = LOOT_AFFIXES[Math.floor(Math.random() * LOOT_AFFIXES.length)];
      const scale = 0.6 + rarityIdx * 0.22;
      const val = Math.max(
        tmpl.min,
        Math.round(tmpl.min + Math.random() * (tmpl.max - tmpl.min) * scale),
      );
      affix = {
        id: tmpl.id,
        prefix: tmpl.prefix,
        stat: tmpl.stat,
        value: val,
        label: tmpl.label(val),
      };
    }

    const inst = {
      uid,
      baseId,
      slot: base.slot,
      rarity: finalRarity,
      upgradeLevel: 0,
      affix,
    };

    // If bag is full, automatically route safely to Sanctuary Stash Bank so loot is NEVER lost!
    if (this.isBagFull()) {
      this.stash.gearInstances[uid] = inst;
      this._emit();
      return { ...this._hydrateGearInstance(inst), routedToStash: true };
    }

    this.gearInstances[uid] = inst;
    this._emit();
    return this.getItemDef(uid);
  }

  rollGearBlueprint(enemyLevel = 1, isBoss = false, luckBonus = 0, minRarity = null) {
    const roll = Math.random() + luckBonus * 0.12 + (isBoss ? 0.35 : 0);
    let rarity = 'common';
    if (roll > 1.08 && enemyLevel >= 6) rarity = 'legendary';
    else if (roll > 0.88 && enemyLevel >= 4) rarity = 'epic';
    else if (roll > 0.64 && enemyLevel >= 2) rarity = 'rare';
    else if (roll > 0.32) rarity = 'uncommon';

    if (minRarity) {
      const minIdx = RARITY_ORDER.indexOf(minRarity);
      const curIdx = RARITY_ORDER.indexOf(rarity);
      if (minIdx > curIdx) rarity = RARITY_ORDER[minIdx];
    }

    const poolByTier = {
      common: ['scrap_cleaver', 'drifter_coat', 'cloth_filter', 'leather_wraps', 'wasteland_boots', 'rusty_dogtag'],
      uncommon: ['quartz_blade', 'moss_vest', 'carbon_rebreather', 'moss_grips', 'strider_treads', 'geiger_charm'],
      rare: ['isotope_glaive', 'carapace_plate', 'cherenkov_mask', 'chitin_gauntlets', 'isotope_greaves', 'cherenkov_signet'],
      epic: ['meltdown_reaver', 'reactor_hazmat', 'cherenkov_mask', 'reactor_grips', 'containment_boots', 'meltdown_core_ring'],
      legendary: ['behemoth_greatsword', 'aegis_plate', 'apex_halo_helm', 'apex_claw_gauntlets', 'apex_thruster_boots', 'singularity_halo_relic'],
    };
    const pool = poolByTier[rarity] || poolByTier.uncommon;
    const baseId = pool[Math.floor(Math.random() * pool.length)];
    return { baseId, rarity };
  }

  rollGearDrop(enemyLevel = 1, isBoss = false, luckBonus = 0, minRarity = null) {
    const { baseId, rarity } = this.rollGearBlueprint(enemyLevel, isBoss, luckBonus, minRarity);
    return this.addGearInstance(baseId, rarity);
  }

  removeItem(itemId, qty = 1) {
    if (this.gearInstances[itemId]) {
      const slot = this.gearInstances[itemId].slot;
      if (this.equipped[slot] === itemId || this.isLocked(itemId)) return false;
      delete this.gearInstances[itemId];
      this._emit();
      return true;
    }
    const cur = this.bag[itemId] || 0;
    if (cur < qty) return false;
    const next = cur - qty;
    if (next <= 0) delete this.bag[itemId];
    else this.bag[itemId] = next;
    this._emit();
    return true;
  }

  addShards(amount) {
    this.shards = Math.max(0, this.shards + Math.round(amount));
    this._emit();
  }

  equip(itemKey) {
    const def = this.getItemDef(itemKey);
    if (!def || !def.slot) return false;
    if (this.stash.gearInstances[itemKey]) return false;
    if (!this.gearInstances[itemKey] && this.getCount(itemKey) <= 0 && this.equipped[def.slot] !== itemKey) {
      return false;
    }
    this.equipped[def.slot] = itemKey;
    this._emit();
    return true;
  }

  // Sanctuary Stash Bank (deposit & withdraw gear or gems)
  depositToStash(itemKey) {
    if (!itemKey) return false;
    if (itemKey.startsWith('gem:')) {
      const gid = itemKey.slice(4);
      if ((this.gems[gid] || 0) <= 0) return false;
      this.gems[gid] -= 1;
      if (this.gems[gid] <= 0) delete this.gems[gid];
      this.stash.gems[gid] = (this.stash.gems[gid] || 0) + 1;
      this._emit();
      return true;
    }
    if (this.gearInstances[itemKey]) {
      const inst = this.gearInstances[itemKey];
      if (this.equipped[inst.slot] === itemKey) return false;
      this.stash.gearInstances[itemKey] = inst;
      delete this.gearInstances[itemKey];
      this._emit();
      return true;
    }
    const base = ITEMS[itemKey];
    if (!base) return false;
    const isEq = base.slot && this.equipped[base.slot] === itemKey;
    const qty = this.bag[itemKey] || 0;
    if (qty <= (isEq ? 1 : 0)) return false;
    this.bag[itemKey] -= 1;
    if (this.bag[itemKey] <= 0) delete this.bag[itemKey];
    this.stash.bag[itemKey] = (this.stash.bag[itemKey] || 0) + 1;
    this._emit();
    return true;
  }

  withdrawFromStash(itemKey) {
    if (!itemKey) return false;
    if (itemKey.startsWith('gem:')) {
      const gid = itemKey.slice(4);
      if ((this.stash.gems[gid] || 0) <= 0) return false;
      const alreadyHasStack = (this.gems[gid] || 0) > 0;
      if (!alreadyHasStack && this.isBagFull()) return false;
      this.stash.gems[gid] -= 1;
      if (this.stash.gems[gid] <= 0) delete this.stash.gems[gid];
      this.gems[gid] = (this.gems[gid] || 0) + 1;
      this._emit();
      return true;
    }
    if (this.stash.gearInstances[itemKey]) {
      if (this.isBagFull()) return false;
      this.gearInstances[itemKey] = this.stash.gearInstances[itemKey];
      delete this.stash.gearInstances[itemKey];
      this._emit();
      return true;
    }
    if ((this.stash.bag[itemKey] || 0) > 0) {
      const alreadyHasStack = (this.bag[itemKey] || 0) > 0;
      if (!alreadyHasStack && this.isBagFull()) return false;
      this.stash.bag[itemKey] -= 1;
      if (this.stash.bag[itemKey] <= 0) delete this.stash.bag[itemKey];
      this.bag[itemKey] = (this.bag[itemKey] || 0) + 1;
      this._emit();
      return true;
    }
    return false;
  }

  getAllStashEntries() {
    const list = [];
    for (const inst of Object.values(this.stash.gearInstances || {})) {
      list.push({ key: inst.uid, qty: 1, def: this._hydrateGearInstance(inst), isInstance: true });
    }
    for (const [gid, qty] of Object.entries(this.stash.gems || {})) {
      if (qty <= 0 || !ISOTOPE_GEMS[gid]) continue;
      list.push({ key: `gem:${gid}`, qty, def: this.getItemDef(`gem:${gid}`), isInstance: false });
    }
    for (const [itemId, qty] of Object.entries(this.stash.bag || {})) {
      if (qty <= 0) continue;
      const def = this.getItemDef(itemId);
      if (def) list.push({ key: itemId, qty, def, isInstance: false });
    }
    return list;
  }

  // Saved Loadout Presets (3 build slots)
  saveLoadout(idx, progression = null) {
    if (idx < 0 || idx >= 3) return false;
    this.loadouts[idx] = {
      name: `Loadout ${idx + 1}`,
      equipped: { ...this.equipped },
      weaponStyle: progression?.weaponStyle || 'greatsword',
    };
    this._emit();
    return true;
  }

  applyLoadout(idx, progression = null) {
    const preset = this.loadouts[idx];
    if (!preset) return false;
    for (const slot of EQUIP_SLOTS) {
      const k = preset.equipped?.[slot];
      if (k && !this.stash.gearInstances[k] && (this.gearInstances[k] || this.getCount(k) > 0 || this.equipped[slot] === k)) {
        this.equipped[slot] = k;
      }
    }
    if (preset.weaponStyle && progression) {
      progression.setWeaponStyle(preset.weaponStyle);
    }
    this._emit();
    return true;
  }

  getEnhanceCost(slot) {
    const key = this.equipped[slot];
    const def = this.getItemDef(key);
    if (!def) return null;
    const curLvl = def.upgradeLevel || 0;
    if (curLvl >= 5) return { max: true, level: curLvl, shards: 0, alloy: 0 };
    return {
      max: false,
      level: curLvl,
      shards: 28 + curLvl * 26,
      alloy: 1 + curLvl,
    };
  }

  enhanceEquipped(slot) {
    const key = this.equipped[slot];
    const cost = this.getEnhanceCost(slot);
    if (!key || !cost || cost.max) return null;
    if (this.shards < cost.shards || this.getCount('scrap_alloy') < cost.alloy) return null;

    this.shards -= cost.shards;
    this.bag.scrap_alloy -= cost.alloy;
    if (this.bag.scrap_alloy <= 0) delete this.bag.scrap_alloy;

    if (this.gearInstances[key]) {
      this.gearInstances[key].upgradeLevel = (this.gearInstances[key].upgradeLevel || 0) + 1;
    } else {
      this.baseEnhancements[key] = (this.baseEnhancements[key] || 0) + 1;
    }
    this._emit();
    return this.getItemDef(key);
  }

  salvageItem(itemKey) {
    if (!itemKey || this.isLocked(itemKey)) return null;
    if (this.stash.gearInstances[itemKey]) return null;
    const def = this.getItemDef(itemKey);
    if (!def || !def.slot) return null;
    const isInst = Boolean(this.gearInstances[itemKey]);
    const isEquipped = this.equipped[def.slot] === itemKey;
    if (isInst) {
      if (isEquipped) return null;
    } else {
      const owned = this.bag[itemKey] || 0;
      if (owned < (isEquipped ? 2 : 1)) return null;
    }

    const rIdx = Math.max(0, RARITY_ORDER.indexOf(def.rarity || 'common'));
    const alloyGain = 1 + Math.floor(rIdx * 0.8) + Math.floor((def.upgradeLevel || 0) * 0.5);
    const shardGain = Math.max(8, Math.round((def.sellValue || 12) * 0.75));

    if (isInst) {
      delete this.gearInstances[itemKey];
    } else {
      this.bag[itemKey] -= 1;
      if (this.bag[itemKey] <= 0) delete this.bag[itemKey];
    }
    this.shards += shardGain;
    this.bag.scrap_alloy = (this.bag.scrap_alloy || 0) + alloyGain;
    this._emit();
    return { shards: shardGain, alloy: alloyGain, name: def.name };
  }

  salvageAllJunk(maxRarity = 'uncommon') {
    const maxIdx = RARITY_ORDER.indexOf(maxRarity);
    let count = 0;
    let totalShards = 0;
    let totalAlloy = 0;

    for (const [uid, inst] of Object.entries({ ...this.gearInstances })) {
      if (this.equipped[inst.slot] === uid || this.isLocked(uid)) continue;
      const rIdx = RARITY_ORDER.indexOf(inst.rarity || 'common');
      if (rIdx <= maxIdx) {
        const res = this.salvageItem(uid);
        if (res) {
          count++;
          totalShards += res.shards;
          totalAlloy += res.alloy;
        }
      }
    }
    return { count, shards: totalShards, alloy: totalAlloy };
  }

  useConsumable(itemId, player) {
    const def = ITEMS[itemId];
    if (!def || (def.type !== 'consumable' && def.type !== 'buff')) return { ok: false, reason: 'Not usable' };
    if (this.getCount(itemId) <= 0) return { ok: false, reason: 'Out of stock' };
    if (player.isDead) return { ok: false, reason: 'Cannot use while down' };

    this.removeItem(itemId, 1);
    if (def.type === 'buff') {
      this.activeBuffs[def.buffId] = {
        id: def.buffId,
        name: def.buffName,
        icon: def.buffIcon,
        color: def.buffColor,
        mods: def.buffMods,
        remaining: def.buffDuration || 90,
        maxDuration: def.buffDuration || 90,
      };
      this._emit();
      return { ok: true, def, isBuff: true };
    }

    if (def.heal) {
      player.hp = Math.min(player.maxHp, player.hp + def.heal);
    }
    if (def.radDelta) {
      player.radiation = Math.max(0, Math.min(100, player.radiation + def.radDelta));
    }
    return { ok: true, def, isBuff: false };
  }

  updateBuffs(dt) {
    let expired = false;
    for (const [id, b] of Object.entries(this.activeBuffs)) {
      b.remaining -= dt;
      if (b.remaining <= 0) {
        delete this.activeBuffs[id];
        expired = true;
      }
    }
    if (expired) this._emit();
    return expired;
  }

  getActiveBuffList() {
    return Object.values(this.activeBuffs);
  }

  getBuffMods() {
    const m = { atkPct: 0, defPct: 0, critBonus: 0, critDmgBonus: 0, radResBonus: 0, moveSpeedPct: 0, cdrBonus: 0 };
    for (const b of Object.values(this.activeBuffs)) {
      for (const [k, v] of Object.entries(b.mods || {})) {
        if (k in m) m[k] += v;
      }
    }
    return m;
  }

  canCraft(recipeId) {
    const rec = CRAFT_RECIPES.find((r) => r.id === recipeId);
    if (!rec) return false;
    if (this.shards < rec.shards) return false;
    for (const [mat, req] of Object.entries(rec.ingredients)) {
      if (this.getCount(mat) < req) return false;
    }
    return true;
  }

  craft(recipeId) {
    if (!this.canCraft(recipeId)) return null;
    const rec = CRAFT_RECIPES.find((r) => r.id === recipeId);
    this.shards -= rec.shards;
    for (const [mat, req] of Object.entries(rec.ingredients)) {
      this.bag[mat] = (this.bag[mat] || 0) - req;
      if (this.bag[mat] <= 0) delete this.bag[mat];
    }

    const out = ITEMS[rec.output];
    if (out?.slot) {
      const forged = this.addGearInstance(rec.output, out.rarity);
      if (forged && !forged.routedToStash) {
        this.equipped[out.slot] = forged.id;
        this._emit();
      }
      return forged;
    }

    this.bag[rec.output] = (this.bag[rec.output] || 0) + rec.qty;
    this._emit();
    return out;
  }

  buy(itemId) {
    const def = ITEMS[itemId];
    if (!def || !def.buyValue) return false;
    if (this.shards < def.buyValue) return false;
    this.shards -= def.buyValue;
    if (def.slot) {
      this.addGearInstance(itemId, def.rarity);
    } else {
      this.bag[itemId] = (this.bag[itemId] || 0) + 1;
      this._emit();
    }
    return true;
  }

  sell(itemKey, qty = 1) {
    if (!itemKey || this.isLocked(itemKey)) return false;
    if (!Number.isInteger(qty) || qty <= 0) return false;
    const def = this.getItemDef(itemKey);
    if (!def || !def.sellValue) return false;

    if (itemKey.startsWith('gem:')) {
      const gid = itemKey.slice(4);
      const owned = this.gems[gid] || 0;
      if (owned < qty) return false;
      this.gems[gid] = owned - qty;
      if (this.gems[gid] <= 0) delete this.gems[gid];
      this.shards += def.sellValue * qty;
      this._emit();
      return true;
    }

    const isEquipped = def.slot && this.equipped[def.slot] === itemKey;
    if (this.gearInstances[itemKey]) {
      if (isEquipped || qty !== 1) return false;
      delete this.gearInstances[itemKey];
      this.shards += def.sellValue;
      this._emit();
      return true;
    }
    if (this.stash.gearInstances[itemKey]) return false;

    const owned = this.bag[itemKey] || 0;
    const minRemaining = isEquipped ? 1 : 0;
    if (owned - qty < minRemaining) return false;

    this.bag[itemKey] = owned - qty;
    if (this.bag[itemKey] <= 0) delete this.bag[itemKey];
    this.shards += def.sellValue * qty;
    this._emit();
    return true;
  }

  getAllBagEntries(includeGems = false) {
    const list = [];
    for (const inst of Object.values(this.gearInstances)) {
      const def = this.getItemDef(inst.uid);
      if (def) list.push({ key: inst.uid, qty: 1, def, isInstance: true });
    }
    if (includeGems) {
      for (const [gid, qty] of Object.entries(this.gems || {})) {
        if (qty <= 0 || !ISOTOPE_GEMS[gid]) continue;
        const def = this.getItemDef(`gem:${gid}`);
        if (def) list.push({ key: `gem:${gid}`, qty, def, isInstance: false });
      }
    }
    for (const [itemId, qty] of Object.entries(this.bag)) {
      if (qty <= 0) continue;
      const def = this.getItemDef(itemId);
      if (def) list.push({ key: itemId, qty, def, isInstance: false });
    }
    return list;
  }

  addGem(gemId, qty = 1) {
    if (!ISOTOPE_GEMS[gemId] || qty <= 0) return;
    this.gems[gemId] = (this.gems[gemId] || 0) + qty;
    this._emit();
  }

  rollGemDrop(minRarity = 'uncommon') {
    const minIdx = Math.max(0, RARITY_ORDER.indexOf(minRarity));
    const pool = Object.values(ISOTOPE_GEMS).filter((g) => RARITY_ORDER.indexOf(g.rarity) >= minIdx);
    const list = pool.length ? pool : Object.values(ISOTOPE_GEMS);
    const pick = list[Math.floor(Math.random() * list.length)];
    this.addGem(pick.id, 1);
    return pick;
  }

  socketGem(slot, gemId) {
    if (!EQUIP_SLOTS.includes(slot)) return false;
    if (!gemId) {
      const cur = this.socketedGems[slot];
      if (!cur) return false;
      this.gems[cur] = (this.gems[cur] || 0) + 1;
      this.socketedGems[slot] = null;
      this._emit();
      return true;
    }
    if (!ISOTOPE_GEMS[gemId] || (this.gems[gemId] || 0) <= 0) return false;
    const prev = this.socketedGems[slot];
    if (prev) this.gems[prev] = (this.gems[prev] || 0) + 1;
    this.gems[gemId] -= 1;
    if (this.gems[gemId] <= 0) delete this.gems[gemId];
    this.socketedGems[slot] = gemId;
    this._emit();
    return true;
  }

  reforgeEquipped(slot) {
    const key = this.equipped[slot];
    if (!key) return null;
    const costShards = 35;
    const costAlloy = 1;
    if (this.shards < costShards || this.getCount('scrap_alloy') < costAlloy) return null;

    let inst = this.gearInstances[key];
    if (!inst) {
      const base = ITEMS[key];
      if (!base) return null;
      const uid = `gear_${Date.now().toString(36)}_${nextGearUid++}`;
      const carryEnh = this.baseEnhancements[key] || 0;
      inst = {
        uid,
        baseId: key,
        slot: base.slot,
        rarity: base.rarity,
        upgradeLevel: carryEnh,
        affix: null,
      };
      // Consume base item copy & move enhancement level onto the newly reforged instance (no duplication!)
      if ((this.bag[key] || 0) > 0) {
        this.bag[key] -= 1;
        if (this.bag[key] <= 0) delete this.bag[key];
      }
      delete this.baseEnhancements[key];
      this.gearInstances[uid] = inst;
      this.equipped[slot] = uid;
    }

    this.shards -= costShards;
    this.bag.scrap_alloy -= costAlloy;
    if (this.bag.scrap_alloy <= 0) delete this.bag.scrap_alloy;

    const rIdx = Math.max(0, RARITY_ORDER.indexOf(inst.rarity || 'common'));
    const tmpl = LOOT_AFFIXES[Math.floor(Math.random() * LOOT_AFFIXES.length)];
    const scale = 0.72 + rIdx * 0.24;
    const val = Math.max(tmpl.min, Math.round(tmpl.min + Math.random() * (tmpl.max - tmpl.min) * scale));
    inst.affix = { id: tmpl.id, prefix: tmpl.prefix, stat: tmpl.stat, value: val, label: tmpl.label(val) };
    this._emit();
    return this.getItemDef(inst.uid);
  }

  refreshBlackMarket(free = false) {
    if (!free) {
      if (this.shards < 25) return false;
      this.shards -= 25;
    }
    const gemIds = Object.keys(ISOTOPE_GEMS);
    const g1 = ISOTOPE_GEMS[gemIds[Math.floor(Math.random() * gemIds.length)]];
    const g2 = ISOTOPE_GEMS[gemIds[Math.floor(Math.random() * gemIds.length)]];
    const rareGearPool = [
      'isotope_glaive', 'carapace_plate', 'cherenkov_mask', 'chitin_gauntlets', 'isotope_greaves', 'cherenkov_signet',
      'meltdown_reaver', 'reactor_hazmat', 'reactor_grips', 'containment_boots', 'meltdown_core_ring',
      'behemoth_greatsword', 'aegis_plate', 'apex_halo_helm', 'apex_claw_gauntlets', 'apex_thruster_boots', 'singularity_halo_relic',
    ];
    const baseGear = ITEMS[rareGearPool[Math.floor(Math.random() * rareGearPool.length)]];
    const isLeg = baseGear.rarity === 'legendary';

    this.blackMarketDeals = [
      { id: 'bm_0', kind: 'gem', targetId: g1.id, name: g1.name, rarity: g1.rarity, desc: g1.desc, price: g1.rarity === 'legendary' ? 210 : g1.rarity === 'epic' ? 145 : 95, bought: false },
      { id: 'bm_1', kind: 'gem', targetId: g2.id, name: g2.name, rarity: g2.rarity, desc: g2.desc, price: g2.rarity === 'legendary' ? 210 : g2.rarity === 'epic' ? 145 : 95, bought: false },
      { id: 'bm_2', kind: 'gear', targetId: baseGear.id, name: `Smuggled ${baseGear.name}`, rarity: baseGear.rarity, desc: `Guaranteed Bonus Affix · ${baseGear.desc}`, price: isLeg ? 320 : baseGear.rarity === 'epic' ? 210 : 125, bought: false },
      { id: 'bm_3', kind: 'bundle', targetId: 'scrap_alloy', qty: 5, name: '5× Refined Alloy Crate', rarity: 'rare', desc: 'Bulk upgrade alloy for Forge +1 to +5 enhancements.', price: 65, bought: false },
    ];
    this.blackMarketNextRefresh = Date.now() + 180000;
    this._emit();
    return true;
  }

  buyBlackMarketDeal(dealId) {
    const deal = this.blackMarketDeals.find((d) => d.id === dealId);
    if (!deal || deal.bought || this.shards < deal.price) return null;
    this.shards -= deal.price;
    deal.bought = true;
    if (deal.kind === 'gem') {
      this.addGem(deal.targetId, 1);
    } else if (deal.kind === 'gear') {
      this.addGearInstance(deal.targetId, deal.rarity);
    } else if (deal.kind === 'bundle') {
      this.addItem(deal.targetId, deal.qty || 1);
    }
    return deal;
  }

  getActiveGearSets() {
    const equippedBaseIds = EQUIP_SLOTS.map((s) => {
      const def = this.getItemDef(this.equipped[s]);
      return def?.baseId || def?.id || '';
    });
    const active = [];
    for (const setDef of GEAR_SETS) {
      const count = setDef.pieces.filter((pid) => equippedBaseIds.includes(pid)).length;
      if (count >= 2) {
        active.push({ ...setDef, count });
      }
    }
    return active;
  }

  getPowerScore(level = 1, stats = null, progression = null) {
    const s = stats || this.getStats(level);
    let score = level * 45 + s.atk * 4 + s.def * 5 + Math.round(s.maxHp * 0.4) + s.crit * 6 + Math.round((s.skillPower - 1) * 180);
    for (const slot of EQUIP_SLOTS) {
      const def = this.getItemDef(this.equipped[slot]);
      if (def) {
        score += (RARITY_ORDER.indexOf(def.rarity || 'common') + 1) * 22;
        score += (def.upgradeLevel || 0) * 28;
        if (def.affix) score += 30;
      }
      if (this.socketedGems[slot]) score += 50;
    }
    if (progression) {
      score += progression.getSpentTalentPoints() * 35;
      score += (progression.getSpentAttrPoints?.() || 0) * 14;
      score += (progression.droneTier - 1) * 40 + (progression.skiffTier - 1) * 25;
    }
    return Math.round(score);
  }

  getStats(level = 1, classMods = null, talentMods = null, rankIndex = 1, weaponStyleDef = null, attrMods = null) {
    const w = this.getItemDef(this.equipped.weapon) || ITEMS.scrap_cleaver;
    const a = this.getItemDef(this.equipped.armor) || ITEMS.drifter_coat;
    const r = this.getItemDef(this.equipped.respirator) || ITEMS.cloth_filter;
    const g = this.getItemDef(this.equipped.gloves) || ITEMS.leather_wraps;
    const b = this.getItemDef(this.equipped.boots) || ITEMS.wasteland_boots;
    const rel = this.getItemDef(this.equipped.relic) || ITEMS.rusty_dogtag;
    const allPieces = [w, a, r, g, b, rel];

    const cm = classMods || { hpMult: 1, defMult: 1, atkMult: 1, skillMult: 1, critBonus: 0, cdr: 0, radResBonus: 0 };
    const tm = talentMods || { atkPct: 0, critBonus: 0, critDmgBonus: 0, lifesteal: 0, skillPct: 0, cdr: 0, maxHpBonus: 0, radResBonus: 0, moveSpeedPct: 0, lootPct: 0, dronePct: 0 };
    const am = attrMods || { atkBonus: 0, defBonus: 0, maxHpBonus: 0, critBonus: 0, critDmgBonus: 0, radResBonus: 0, moveSpeedPct: 0, skillPct: 0, cdr: 0, dronePct: 0, lootPct: 0 };
    const bm = this.getBuffMods();
    const ws = weaponStyleDef || { atkMult: 1.0, critBonus: 0 };

    const gearSum = { atk: 0, rangedAtk: 0, def: 0, maxHp: 0, crit: 0, radRes: 0, moveSpeed: 0, skillPower: 0 };
    const affixBonus = { lifesteal: 0, crit: 0, moveSpeed: 0, skillPower: 0, maxHp: 0, radRes: 0, atk: 0, cdr: 0 };
    for (const piece of allPieces) {
      if (!piece) continue;
      gearSum.atk += piece.atk || 0;
      gearSum.rangedAtk += piece.rangedAtk || 0;
      gearSum.def += piece.def || 0;
      gearSum.maxHp += piece.maxHp || 0;
      gearSum.crit += piece.crit || 0;
      gearSum.radRes += piece.radRes || 0;
      gearSum.moveSpeed += piece.moveSpeed || 0;
      gearSum.skillPower += piece.skillPower || 0;
      if (piece.affix && piece.affix.stat in affixBonus) {
        affixBonus[piece.affix.stat] += piece.affix.value;
      }
    }

    // Sum socketed Isotope Gems across all 6 slots
    let chainLightning = false;
    let gemCritDmg = 0;
    for (const slot of EQUIP_SLOTS) {
      const gem = ISOTOPE_GEMS[this.socketedGems[slot]];
      if (!gem) continue;
      if (gem.stat === 'lifesteal') affixBonus.lifesteal += gem.value;
      else if (gem.stat === 'chainLightning') chainLightning = true;
      else if (gem.stat === 'crit') { affixBonus.crit += gem.value; gemCritDmg += 0.15; }
      else if (gem.stat === 'skillPower') affixBonus.skillPower += gem.value;
      else if (gem.stat === 'maxHp') { affixBonus.maxHp += gem.value; affixBonus.radRes += 10; }
      else if (gem.stat === 'cdr') { affixBonus.cdr += gem.value; affixBonus.moveSpeed += 10; }
    }

    // Apply active 2pc/3pc Gear Set Bonuses
    let setAtkMult = 1.0;
    for (const set of this.getActiveGearSets()) {
      if (set.id === 'set_moss') {
        affixBonus.moveSpeed += 12;
        affixBonus.radRes += 15;
        if (set.count >= 3) { setAtkMult *= 1.2; affixBonus.crit += 10; }
      } else if (set.id === 'set_reactor') {
        affixBonus.skillPower += 18;
        affixBonus.radRes += 15;
        if (set.count >= 3) { affixBonus.maxHp += 120; affixBonus.cdr += 12; }
      } else if (set.id === 'set_apex') {
        setAtkMult *= 1.25;
        affixBonus.lifesteal += 8;
        if (set.count >= 3) { affixBonus.maxHp += 220; affixBonus.crit += 18; affixBonus.skillPower += 30; }
      }
    }

    const rankAllMult = rankIndex >= 5 ? 1.15 : 1.0;
    const rankHpMult = rankIndex >= 2 ? 1.05 : 1.0;
    const rankAtkMult = rankIndex >= 3 ? 1.10 : 1.0;
    const rankRadBonus = rankIndex >= 4 ? 12 : 0;

    const maxHp = Math.round(
      (120 + (level - 1) * 24 + gearSum.maxHp + tm.maxHpBonus + am.maxHpBonus + affixBonus.maxHp) *
        cm.hpMult *
        rankHpMult *
        rankAllMult,
    );
    const atk = Math.round(
      (12 + (level - 1) * 4 + gearSum.atk + am.atkBonus + affixBonus.atk) *
        (1 + tm.atkPct + bm.atkPct) *
        cm.atkMult *
        ws.atkMult *
        setAtkMult *
        rankAtkMult *
        rankAllMult,
    );
    const rangedAtk = Math.round(
      (10 + (level - 1) * 3 + gearSum.rangedAtk + (gearSum.atk - (w.atk || 0)) * 0.6 + am.atkBonus * 0.7 + affixBonus.atk * 0.7) *
        (1 + tm.atkPct + bm.atkPct) *
        cm.atkMult *
        setAtkMult *
        rankAllMult,
    );
    const def = Math.round(
      (3 + (level - 1) * 1.5 + gearSum.def + am.defBonus) *
        (1 + bm.defPct) *
        cm.defMult *
        rankAllMult,
    );
    const crit = Math.min(
      85,
      Math.round(6 + gearSum.crit + cm.critBonus + tm.critBonus + am.critBonus + bm.critBonus + affixBonus.crit + (ws.critBonus || 0)),
    );
    const critMult = 1.65 + tm.critDmgBonus + am.critDmgBonus + bm.critDmgBonus + gemCritDmg;
    const radRes = Math.min(
      90,
      Math.round(gearSum.radRes + cm.radResBonus + tm.radResBonus + am.radResBonus + bm.radResBonus + affixBonus.radRes + rankRadBonus),
    );
    const lifesteal = Math.min(0.45, tm.lifesteal + affixBonus.lifesteal / 100);
    const cdr = Math.min(0.52, cm.cdr + tm.cdr + am.cdr + bm.cdrBonus + affixBonus.cdr / 100);
    const skillPower = (1 + tm.skillPct + am.skillPct + (gearSum.skillPower + affixBonus.skillPower) / 100) * cm.skillMult;
    const moveSpeedMult = 1 + tm.moveSpeedPct + am.moveSpeedPct + bm.moveSpeedPct + (gearSum.moveSpeed + affixBonus.moveSpeed) / 100;
    const lootMult = 1 + tm.lootPct + am.lootPct + (rankIndex >= 4 ? 0.15 : rankIndex >= 3 ? 0.1 : rankIndex >= 2 ? 0.05 : 0);

    return {
      maxHp,
      atk,
      rangedAtk,
      def,
      crit,
      critMult,
      radRes,
      lifesteal,
      cdr,
      skillPower,
      moveSpeedMult,
      lootMult,
      chainLightning,
      droneMult: 1 + tm.dronePct + am.dronePct,
      bladeColor: w.bladeColor ?? 0xc2ccd1,
      coatColor: a.coatColor ?? 0x3b4d44,
      visorColor: r.visorColor ?? 0x7effc8,
    };
  }

  serialize() {
    return {
      shards: this.shards,
      bagCapacity: this.bagCapacity,
      bag: { ...this.bag },
      equipped: { ...this.equipped },
      baseEnhancements: { ...this.baseEnhancements },
      gearInstances: JSON.parse(JSON.stringify(this.gearInstances)),
      gems: { ...this.gems },
      socketedGems: { ...this.socketedGems },
      lockedKeys: [...this.lockedKeys],
      stash: JSON.parse(JSON.stringify(this.stash)),
      loadouts: JSON.parse(JSON.stringify(this.loadouts)),
      activeBuffs: JSON.parse(JSON.stringify(this.activeBuffs)),
      blackMarketDeals: JSON.parse(JSON.stringify(this.blackMarketDeals)),
      blackMarketNextRefresh: this.blackMarketNextRefresh,
    };
  }

  deserialize(data) {
    if (!data || typeof data !== 'object') return;
    if (Number.isFinite(Number(data.shards))) this.shards = Math.max(0, Math.floor(Number(data.shards)));
    if (Number.isFinite(Number(data.bagCapacity))) {
      this.bagCapacity = Math.max(48, Math.min(96, Math.floor(Number(data.bagCapacity))));
    }
    if (data.bag && typeof data.bag === 'object') {
      const cleanBag = {};
      for (const [k, v] of Object.entries(data.bag)) {
        const n = Number(v);
        if (ITEMS[k] && Number.isFinite(n) && n > 0) cleanBag[k] = Math.floor(n);
      }
      this.bag = cleanBag;
    }
    if (data.baseEnhancements && typeof data.baseEnhancements === 'object') {
      const cleanEnh = {};
      for (const [k, v] of Object.entries(data.baseEnhancements)) {
        const n = Number(v);
        if (ITEMS[k] && Number.isFinite(n) && n > 0) cleanEnh[k] = Math.min(5, Math.floor(n));
      }
      this.baseEnhancements = cleanEnh;
    }
    if (data.gearInstances && typeof data.gearInstances === 'object') {
      this.gearInstances = JSON.parse(JSON.stringify(data.gearInstances));
    }
    if (data.gems && typeof data.gems === 'object') {
      const cleanGems = {};
      for (const [k, v] of Object.entries(data.gems)) {
        const n = Number(v);
        if (ISOTOPE_GEMS[k] && Number.isFinite(n) && n > 0) cleanGems[k] = Math.floor(n);
      }
      this.gems = cleanGems;
    }
    if (data.socketedGems && typeof data.socketedGems === 'object') {
      this.socketedGems = {
        weapon: null, armor: null, respirator: null, gloves: null, boots: null, relic: null,
        ...data.socketedGems,
      };
    }
    if (Array.isArray(data.lockedKeys)) this.lockedKeys = new Set(data.lockedKeys);
    if (data.stash && typeof data.stash === 'object') {
      this.stash = {
        bag: { ...(data.stash.bag || {}) },
        gearInstances: JSON.parse(JSON.stringify(data.stash.gearInstances || {})),
        gems: { ...(data.stash.gems || {}) },
      };
    }
    if (Array.isArray(data.loadouts)) {
      this.loadouts = [data.loadouts[0] || null, data.loadouts[1] || null, data.loadouts[2] || null];
    }
    if (data.activeBuffs && typeof data.activeBuffs === 'object') {
      const cleanBuffs = {};
      for (const [id, b] of Object.entries(data.activeBuffs)) {
        if (b && Number.isFinite(Number(b.remaining)) && Number(b.remaining) > 0) {
          cleanBuffs[id] = { ...b, remaining: Number(b.remaining) };
        }
      }
      this.activeBuffs = cleanBuffs;
    }
    if (Array.isArray(data.blackMarketDeals) && data.blackMarketDeals.length > 0 && Number.isFinite(Number(data.blackMarketNextRefresh))) {
      this.blackMarketDeals = JSON.parse(JSON.stringify(data.blackMarketDeals));
      this.blackMarketNextRefresh = Number(data.blackMarketNextRefresh);
    }

    // Auto-migrate v2/v3/v4 saves: guarantee starter Gloves, Boots, Relic exist & reject stashed UIDs!
    const nextEq = { ...STARTER_EQUIP, ...(data.equipped || {}) };
    for (const slot of EQUIP_SLOTS) {
      const candidate = nextEq[slot];
      const inStash = Boolean(this.stash.gearInstances[candidate]);
      if (inStash || !this.getItemDef(candidate)) {
        nextEq[slot] = STARTER_EQUIP[slot];
      }
      const starterId = STARTER_EQUIP[slot];
      if (nextEq[slot] === starterId && !this.bag[starterId]) {
        this.bag[starterId] = 1;
      }
    }
    this.equipped = nextEq;
    this._emit();
  }
}
