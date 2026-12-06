import { ITEMS, CRAFT_RECIPES, LOOT_AFFIXES, RARITY_ORDER, ISOTOPE_GEMS, GEAR_SETS } from '../data/GameData.js';

let nextGearUid = 1;

export class InventorySystem {
  constructor() {
    this.shards = 65;
    this.bag = {
      bio_suture: 3,
      chelation_tonic: 2,
      scrap_alloy: 3,
      scrap_cleaver: 1,
      drifter_coat: 1,
      cloth_filter: 1,
    };
    this.equipped = {
      weapon: 'scrap_cleaver',
      armor: 'drifter_coat',
      respirator: 'cloth_filter',
    };
    this.baseEnhancements = {};
    this.gearInstances = {};
    // v4.0 Isotope Gem Socketing & Black Market
    this.gems = { gem_onyx: 1 }; // Starter Lead-Core Onyx gem so player can socket right away!
    this.socketedGems = { weapon: null, armor: null, respirator: null };
    this.blackMarketDeals = [];
    this.blackMarketNextRefresh = 0;
    this.listeners = [];
    this.refreshBlackMarket(true);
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
    if (!['weapon', 'armor', 'respirator'].includes(slot)) return false;
    if (!gemId) {
      // Unsocket back to inventory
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

    this.shards -= costShards;
    this.bag.scrap_alloy -= costAlloy;
    if (this.bag.scrap_alloy <= 0) delete this.bag.scrap_alloy;

    // Convert starter/base item into an affix gear instance if needed
    let inst = this.gearInstances[key];
    if (!inst) {
      const base = ITEMS[key];
      if (!base) return null;
      const uid = `gear_${Date.now().toString(36)}_${nextGearUid++}`;
      inst = {
        uid,
        baseId: key,
        slot: base.slot,
        rarity: base.rarity,
        upgradeLevel: this.baseEnhancements[key] || 0,
        affix: null,
      };
      this.gearInstances[uid] = inst;
      this.equipped[slot] = uid;
    }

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
    const rareGearPool = ['isotope_glaive', 'carapace_plate', 'cherenkov_mask', 'meltdown_reaver', 'reactor_hazmat', 'behemoth_greatsword', 'aegis_plate', 'apex_halo_helm'];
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
    this._emit();
    return deal;
  }

  getActiveGearSets() {
    const equippedBaseIds = ['weapon', 'armor', 'respirator'].map((s) => {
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
    for (const slot of ['weapon', 'armor', 'respirator']) {
      const def = this.getItemDef(this.equipped[slot]);
      if (def) {
        score += (RARITY_ORDER.indexOf(def.rarity || 'common') + 1) * 28;
        score += (def.upgradeLevel || 0) * 32;
        if (def.affix) score += 35;
      }
      if (this.socketedGems[slot]) score += 55;
    }
    if (progression) {
      score += progression.getSpentTalentPoints() * 35;
      score += (progression.droneTier - 1) * 40 + (progression.skiffTier - 1) * 25;
    }
    return Math.round(score);
  }

  getStats(level = 1, classMods = null, talentMods = null, rankIndex = 1, weaponStyleDef = null) {
    const w = this.getItemDef(this.equipped.weapon) || ITEMS.scrap_cleaver;
    const a = this.getItemDef(this.equipped.armor) || ITEMS.drifter_coat;
    const r = this.getItemDef(this.equipped.respirator) || ITEMS.cloth_filter;

    const cm = classMods || { hpMult: 1, defMult: 1, atkMult: 1, skillMult: 1, critBonus: 0, cdr: 0, radResBonus: 0 };
    const tm = talentMods || { atkPct: 0, critBonus: 0, critDmgBonus: 0, lifesteal: 0, skillPct: 0, cdr: 0, maxHpBonus: 0, radResBonus: 0, moveSpeedPct: 0, lootPct: 0, dronePct: 0 };
    const ws = weaponStyleDef || { atkMult: 1.0, critBonus: 0 };

    // Sum equipped affix bonuses
    const affixBonus = { lifesteal: 0, crit: 0, moveSpeed: 0, skillPower: 0, maxHp: 0, radRes: 0, atk: 0, cdr: 0 };
    for (const piece of [w, a, r]) {
      if (piece?.affix && piece.affix.stat in affixBonus) {
        affixBonus[piece.affix.stat] += piece.affix.value;
      }
    }

    // Sum socketed Isotope Gems
    let chainLightning = false;
    let gemCritDmg = 0;
    for (const slot of ['weapon', 'armor', 'respirator']) {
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
      (120 + (level - 1) * 24 + (a.maxHp || 0) + tm.maxHpBonus + affixBonus.maxHp) *
        cm.hpMult *
        rankHpMult *
        rankAllMult,
    );
    const atk = Math.round(
      (12 + (level - 1) * 4 + (w.atk || 0) + affixBonus.atk) *
        (1 + tm.atkPct) *
        cm.atkMult *
        ws.atkMult *
        setAtkMult *
        rankAtkMult *
        rankAllMult,
    );
    const rangedAtk = Math.round(
      (10 + (level - 1) * 3 + (w.rangedAtk || 0) + affixBonus.atk * 0.7) *
        (1 + tm.atkPct) *
        cm.atkMult *
        setAtkMult *
        rankAllMult,
    );
    const def = Math.round(
      (3 + (level - 1) * 1.5 + (a.def || 0) + (r.def || 0)) * cm.defMult * rankAllMult,
    );
    const crit = Math.min(80, Math.round(6 + (w.crit || 0) + (r.crit || 0) + cm.critBonus + tm.critBonus + affixBonus.crit + (ws.critBonus || 0)));
    const critMult = 1.65 + tm.critDmgBonus + gemCritDmg;
    const radRes = Math.min(88, Math.round((a.radRes || 0) + (r.radRes || 0) + cm.radResBonus + tm.radResBonus + affixBonus.radRes + rankRadBonus));
    const lifesteal = Math.min(0.4, tm.lifesteal + affixBonus.lifesteal / 100);
    const cdr = Math.min(0.48, cm.cdr + tm.cdr + affixBonus.cdr / 100);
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
      chainLightning,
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
      gems: { ...this.gems },
      socketedGems: { ...this.socketedGems },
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
    if (data.gems && typeof data.gems === 'object') this.gems = { ...data.gems };
    if (data.socketedGems && typeof data.socketedGems === 'object') {
      this.socketedGems = { weapon: null, armor: null, respirator: null, ...data.socketedGems };
    }
    if (data.equipped && typeof data.equipped === 'object') {
      const nextEq = { ...this.equipped, ...data.equipped };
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
