import { ITEMS, CRAFT_RECIPES } from '../data/GameData.js';

export class InventorySystem {
  constructor() {
    this.shards = 35;
    this.bag = {
      bio_suture: 2,
      chelation_tonic: 1,
      scrap_cleaver: 1,
      drifter_coat: 1,
      cloth_filter: 1,
    };
    this.equipped = {
      weapon: 'scrap_cleaver',
      armor: 'drifter_coat',
      respirator: 'cloth_filter',
    };
    this.listeners = [];
  }

  onChange(fn) {
    this.listeners.push(fn);
  }

  _emit() {
    for (const fn of this.listeners) fn(this);
  }

  getCount(itemId) {
    return this.bag[itemId] || 0;
  }

  addItem(itemId, qty = 1) {
    if (!ITEMS[itemId] || qty <= 0) return;
    this.bag[itemId] = (this.bag[itemId] || 0) + qty;
    this._emit();
  }

  removeItem(itemId, qty = 1) {
    const cur = this.bag[itemId] || 0;
    if (cur < qty) return false;
    const next = cur - qty;
    if (next <= 0) delete this.bag[itemId];
    else this.bag[itemId] = next;
    this._emit();
    return true;
  }

  addShards(amount) {
    this.shards = Math.max(0, this.shards + amount);
    this._emit();
  }

  equip(itemId) {
    const def = ITEMS[itemId];
    if (!def || !def.slot) return false;
    if (this.getCount(itemId) <= 0 && this.equipped[def.slot] !== itemId) return false;
    this.equipped[def.slot] = itemId;
    this._emit();
    return true;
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
    this.bag[rec.output] = (this.bag[rec.output] || 0) + rec.qty;

    // Auto-equip crafted gear if better
    const outDef = ITEMS[rec.output];
    if (outDef?.slot) {
      this.equipped[outDef.slot] = rec.output;
    }

    this._emit();
    return outDef;
  }

  buy(itemId) {
    const def = ITEMS[itemId];
    if (!def || !def.buyValue || this.shards < def.buyValue) return false;
    this.shards -= def.buyValue;
    this.bag[itemId] = (this.bag[itemId] || 0) + 1;
    this._emit();
    return true;
  }

  sell(itemId, qty = 1) {
    const def = ITEMS[itemId];
    if (!def || !def.sellValue) return false;
    // Don't sell your last equipped gear piece
    const isEquipped = def.slot && this.equipped[def.slot] === itemId;
    if (isEquipped && this.getCount(itemId) <= 1) return false;
    if (this.getCount(itemId) < qty) return false;

    this.bag[itemId] -= qty;
    if (this.bag[itemId] <= 0) delete this.bag[itemId];
    this.shards += def.sellValue * qty;
    this._emit();
    return true;
  }

  getStats(level = 1) {
    const w = ITEMS[this.equipped.weapon] || ITEMS.scrap_cleaver;
    const a = ITEMS[this.equipped.armor] || ITEMS.drifter_coat;
    const r = ITEMS[this.equipped.respirator] || ITEMS.cloth_filter;

    const maxHp = 100 + (level - 1) * 18 + (a.maxHp || 0);
    const atk = 10 + (level - 1) * 3 + (w.atk || 0);
    const rangedAtk = 8 + (level - 1) * 2 + (w.rangedAtk || 0);
    const def = 2 + (level - 1) * 1 + (a.def || 0) + (r.def || 0);
    const crit = Math.min(60, 5 + (w.crit || 0) + (r.crit || 0));
    const radRes = Math.min(88, (a.radRes || 0) + (r.radRes || 0));

    return {
      maxHp,
      atk,
      rangedAtk,
      def,
      crit,
      radRes,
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
    };
  }

  deserialize(data) {
    if (!data) return;
    if (typeof data.shards === 'number') this.shards = data.shards;
    if (data.bag && typeof data.bag === 'object') this.bag = { ...data.bag };
    if (data.equipped && typeof data.equipped === 'object') {
      this.equipped = { ...this.equipped, ...data.equipped };
    }
    this._emit();
  }
}
