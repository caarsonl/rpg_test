import { ITEMS, CRAFT_RECIPES, LOOT_AFFIXES, RARITY_ORDER } from '../data/GameData.js';

let nextGearUid = 1;

export class InventorySystem {
  constructor() {
    this.shards = 45;
    this.bag = {
      bio_suture: 3,
      chelation_tonic: 2,
      scrap_alloy: 2,
      scrap_cleaver: 1,
      drifter_coat: 1,
      cloth_filter: 1,
    };
    this.equipped = {
      weapon: 'scrap_cleaver',
      armor: 'drifter_coat',
      respirator: 'cloth_filter',
    };
    // Base item enhancement levels (+0..+5) for standard crafted/starter gear
    this.baseEnhancements = {};
    // Rolled affix gear instances keyed by uid (e.g. "gear_12")
    this.gearInstances = {};
    this.listeners = [];
  }

  onChange(fn) {
    this.listeners.push(fn);
  }

  _emit() {
    for (const fn of this.listeners) fn(this);
  }

  getItemDef(itemKey) {
    if (!itemKey) return null;
    if (this.gearInstances[itemKey]) {
      const inst = this.gearInstances[itemKey];
      const base = ITEMS[inst.baseId] || ITEMS.scrap_cleaver;
      const upgMult = 1 + (inst.upgradeLevel || 0) * 0.14;
      const out = {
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
        sellValue: Math.round((base.sellValue || 15) * (1 + RARITY_ORDER.indexOf(inst.rarity || base.rarity) * 0.35 + (inst.upgradeLevel || 0) * 0.25)),
      };
      return out;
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
    };
  }

  getCount(itemId) {
    if (this.gearInstances[itemId]) return 1;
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

    this.gearInstances[uid] = {
      uid,
      baseId,
      slot: base.slot,
      rarity: finalRarity,
      upgradeLevel: 0,
      affix,
    };
    this._emit();
    return this.getItemDef(uid);
  }

  rollGearDrop(enemyLevel = 1, isBoss = false, luckBonus = 0) {
    const roll = Math.random() + luckBonus * 0.12 + (isBoss ? 0.35 : 0);
    let rarity = 'common';
    if (roll > 1.08 && enemyLevel >= 6) rarity = 'legendary';
    else if (roll > 0.88 && enemyLevel >= 4) rarity = 'epic';
    else if (roll > 0.64 && enemyLevel >= 2) rarity = 'rare';
    else if (roll > 0.32) rarity = 'uncommon';

    const poolByTier = {
      common: ['scrap_cleaver', 'drifter_coat', 'cloth_filter'],
      uncommon: ['quartz_blade', 'moss_vest', 'carbon_rebreather'],
      rare: ['isotope_glaive', 'carapace_plate', 'cherenkov_mask'],
      epic: ['meltdown_reaver', 'reactor_hazmat', 'cherenkov_mask'],
      legendary: ['behemoth_greatsword', 'aegis_plate', 'apex_halo_helm'],
    };
    const pool = poolByTier[rarity] || poolByTier.uncommon;
    const baseId = pool[Math.floor(Math.random() * pool.length)];
    return this.addGearInstance(baseId, rarity);
  }

  removeItem(itemId, qty = 1) {
    if (this.gearInstances[itemId]) {
      const slot = this.gearInstances[itemId].slot;
      if (this.equipped[slot] === itemId) return false;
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
    if (!this.gearInstances[itemKey] && this.getCount(itemKey) <= 0 && this.equipped[def.slot] !== itemKey) {
      return false;
    }
    this.equipped[def.slot] = itemKey;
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
    const def = this.getItemDef(itemKey);
    if (!def || !def.slot) return null;
    const isEquipped = this.equipped[def.slot] === itemKey;
    if (isEquipped && (this.gearInstances[itemKey] || this.getCount(itemKey) <= 1)) return null;

    const rIdx = Math.max(0, RARITY_ORDER.indexOf(def.rarity || 'common'));
    const alloyGain = 1 + Math.floor(rIdx * 0.8) + Math.floor((def.upgradeLevel || 0) * 0.5);
    const shardGain = Math.max(8, Math.round((def.sellValue || 12) * 0.75));

    if (this.gearInstances[itemKey]) {
      delete this.gearInstances[itemKey];
    } else {
      this.bag[itemKey] = (this.bag[itemKey] || 1) - 1;
      if (this.bag[itemKey] <= 0) delete this.bag[itemKey];
    }
    this.shards += shardGain;
    this.bag.scrap_alloy = (this.bag.scrap_alloy || 0) + alloyGain;
    this._emit();
    return { shards: shardGain, alloy: alloyGain, name: def.name };
  }

  useConsumable(itemId, player) {
    const def = ITEMS[itemId];
    if (!def || def.type !== 'consumable') return { ok: false, reason: 'Not consumable' };
    if (this.getCount(itemId) <= 0) return { ok: false, reason: 'Out of stock' };
    if (player.isDead) return { ok: false, reason: 'Cannot use while down' };

    this.removeItem(itemId, 1);
    if (def.heal) {
      player.hp = Math.min(player.maxHp, player.hp + def.heal);
    }
    if (def.radDelta) {
      player.radiation = Math.max(0, Math.min(100, player.radiation + def.radDelta));
    }
    return { ok: true, def };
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
    const rec = CRAFT_RECIPES.find((r) => r.id === recipeId);
    if (!rec || !this.canCraft(recipeId)) return null;

    this.shards -= rec.shards;
    for (const [mat, req] of Object.entries(rec.ingredients)) {
      this.bag[mat] -= req;
      if (this.bag[mat] <= 0) delete this.bag[mat];
    }

    const outDef = ITEMS[rec.output];
    if (outDef?.slot) {
      // Forged gear receives a guaranteed bonus affix!
      const forged = this.addGearInstance(rec.output, outDef.rarity);
      if (forged) {
        this.equipped[outDef.slot] = forged.id;
        this._emit();
        return forged;
      }
    }

    this.bag[rec.output] = (this.bag[rec.output] || 0) + rec.qty;
    this._emit();
    return outDef;
  }

  buy(itemId) {
    const def = ITEMS[itemId];
    if (!def || !def.buyValue || this.shards < def.buyValue) return false;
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
    const def = this.getItemDef(itemKey);
    if (!def || !def.sellValue) return false;
    const isEquipped = def.slot && this.equipped[def.slot] === itemKey;
    if (this.gearInstances[itemKey]) {
      if (isEquipped) return false;
      delete this.gearInstances[itemKey];
      this.shards += def.sellValue;
      this._emit();
      return true;
    }
    if (isEquipped && this.getCount(itemKey) <= 1) return false;
    if (this.getCount(itemKey) < qty) return false;

    this.bag[itemKey] -= qty;
    if (this.bag[itemKey] <= 0) delete this.bag[itemKey];
    this.shards += def.sellValue * qty;
    this._emit();
    return true;
  }

  getAllBagEntries() {
    const list = [];
    for (const inst of Object.values(this.gearInstances)) {
      const def = this.getItemDef(inst.uid);
      if (def) list.push({ key: inst.uid, qty: 1, def, isInstance: true });
    }
    for (const [itemId, qty] of Object.entries(this.bag)) {
      if (qty <= 0) continue;
      const def = this.getItemDef(itemId);
      if (def) list.push({ key: itemId, qty, def, isInstance: false });
    }
    return list;
  }

  getStats(level = 1, classMods = null, talentMods = null, rankIndex = 1) {
    const w = this.getItemDef(this.equipped.weapon) || ITEMS.scrap_cleaver;
    const a = this.getItemDef(this.equipped.armor) || ITEMS.drifter_coat;
    const r = this.getItemDef(this.equipped.respirator) || ITEMS.cloth_filter;

    const cm = classMods || { hpMult: 1, defMult: 1, atkMult: 1, skillMult: 1, critBonus: 0, cdr: 0, radResBonus: 0 };
    const tm = talentMods || { atkPct: 0, critBonus: 0, critDmgBonus: 0, lifesteal: 0, skillPct: 0, cdr: 0, maxHpBonus: 0, radResBonus: 0, moveSpeedPct: 0, lootPct: 0, dronePct: 0 };

    // Sum equipped affix bonuses
    const affixBonus = { lifesteal: 0, crit: 0, moveSpeed: 0, skillPower: 0, maxHp: 0, radRes: 0, atk: 0, cdr: 0 };
    for (const piece of [w, a, r]) {
      if (piece?.affix && piece.affix.stat in affixBonus) {
        affixBonus[piece.affix.stat] += piece.affix.value;
      }
    }

    const rankAllMult = rankIndex >= 5 ? 1.15 : 1.0;
    const rankHpMult = rankIndex >= 2 ? 1.05 : 1.0;
    const rankAtkMult = rankIndex >= 3 ? 1.10 : 1.0;
    const rankRadBonus = rankIndex >= 4 ? 12 : 0;

    const maxHp = Math.round(
      (120 + (level - 1) * 24 + (a.maxHp || 0) + tm.maxHpBonus + affixBonus.maxHp) *
        cm.hpMult *
        rankHpMult *
        rankAllMult,
    );
    const atk = Math.round(
      (12 + (level - 1) * 4 + (w.atk || 0) + affixBonus.atk) *
        (1 + tm.atkPct) *
        cm.atkMult *
        rankAtkMult *
        rankAllMult,
    );
    const rangedAtk = Math.round(
      (10 + (level - 1) * 3 + (w.rangedAtk || 0) + affixBonus.atk * 0.7) *
        (1 + tm.atkPct) *
        cm.atkMult *
        rankAllMult,
    );
    const def = Math.round(
      (3 + (level - 1) * 1.5 + (a.def || 0) + (r.def || 0)) * cm.defMult * rankAllMult,
    );
    const crit = Math.min(75, Math.round(6 + (w.crit || 0) + (r.crit || 0) + cm.critBonus + tm.critBonus + affixBonus.crit));
    const critMult = 1.65 + tm.critDmgBonus;
    const radRes = Math.min(88, Math.round((a.radRes || 0) + (r.radRes || 0) + cm.radResBonus + tm.radResBonus + affixBonus.radRes + rankRadBonus));
    const lifesteal = Math.min(0.35, tm.lifesteal + affixBonus.lifesteal / 100);
    const cdr = Math.min(0.45, cm.cdr + tm.cdr + affixBonus.cdr / 100);
    const skillPower = (1 + tm.skillPct + affixBonus.skillPower / 100) * cm.skillMult;
    const moveSpeedMult = 1 + tm.moveSpeedPct + affixBonus.moveSpeed / 100;
    const lootMult = 1 + tm.lootPct + (rankIndex >= 3 ? 0.1 : rankIndex >= 2 ? 0.05 : 0);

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
      droneMult: 1 + tm.dronePct,
      bladeColor: w.bladeColor ?? 0xc2ccd1,
      coatColor: a.coatColor ?? 0x3b4d44,
      visorColor: r.visorColor ?? 0x7effc8,
    };
  }

  serialize() {
    return {
      shards: this.shards,
      bag: { ...this.bag },
      equipped: { ...this.equipped },
      baseEnhancements: { ...this.baseEnhancements },
      gearInstances: JSON.parse(JSON.stringify(this.gearInstances)),
    };
  }

  deserialize(data) {
    if (!data) return;
    if (typeof data.shards === 'number') this.shards = data.shards;
    if (data.bag && typeof data.bag === 'object') this.bag = { ...data.bag };
    if (data.baseEnhancements && typeof data.baseEnhancements === 'object') {
      this.baseEnhancements = { ...data.baseEnhancements };
    }
    if (data.gearInstances && typeof data.gearInstances === 'object') {
      this.gearInstances = JSON.parse(JSON.stringify(data.gearInstances));
    }
    if (data.equipped && typeof data.equipped === 'object') {
      const nextEq = { ...this.equipped, ...data.equipped };
      // Validate equipped keys still exist
      for (const slot of ['weapon', 'armor', 'respirator']) {
        if (!this.getItemDef(nextEq[slot])) {
          nextEq[slot] = slot === 'weapon' ? 'scrap_cleaver' : slot === 'armor' ? 'drifter_coat' : 'cloth_filter';
        }
      }
      this.equipped = nextEq;
    }
    this._emit();
  }
}
