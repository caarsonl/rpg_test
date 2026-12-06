const SAVE_KEY = 'ashline_rpg_save_v2';

export class SaveSystem {
  constructor(player, inventory, quests) {
    this.player = player;
    this.inventory = inventory;
    this.quests = quests;
    this.lastSavedAt = null;
  }

  buildPayload() {
    return {
      version: 2,
      savedAt: Date.now(),
      player: this.player.serialize(),
      inventory: this.inventory.serialize(),
      quests: this.quests.serialize(),
    };
  }

  save() {
    try {
      const payload = this.buildPayload();
      localStorage.setItem(SAVE_KEY, JSON.stringify(payload));
      this.lastSavedAt = payload.savedAt;
      return true;
    } catch {
      return false;
    }
  }

  load() {
    try {
      const raw = localStorage.getItem(SAVE_KEY);
      if (!raw) return false;
      const data = JSON.parse(raw);
      return this.applyPayload(data);
    } catch {
      return false;
    }
  }

  applyPayload(data) {
    if (!data || typeof data !== 'object') return false;
    if (!data.player && !data.inventory && !data.quests) return false;
    if (data.inventory) this.inventory.deserialize(data.inventory);
    if (data.player) this.player.deserialize(data.player);
    if (data.quests) this.quests.deserialize(data.quests);
    this.lastSavedAt = data.savedAt || Date.now();
    return true;
  }

  exportJson() {
    return JSON.stringify(this.buildPayload(), null, 2);
  }

  importJson(jsonStr) {
    try {
      const data = JSON.parse(jsonStr);
      const ok = this.applyPayload(data);
      if (ok) this.save();
      return ok;
    } catch {
      return false;
    }
  }

  clearSave() {
    try {
      localStorage.removeItem(SAVE_KEY);
    } catch {
      // ignore storage errors
    }
  }
}
