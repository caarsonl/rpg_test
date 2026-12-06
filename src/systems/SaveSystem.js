const SAVE_KEY_V3 = 'ashline_rpg_save_v3';
const SAVE_KEY_V2 = 'ashline_rpg_save_v2';

export class SaveSystem {
  constructor(player, inventory, quests, progression = null) {
    this.player = player;
    this.inventory = inventory;
    this.quests = quests;
    this.progression = progression;
    this.lastSavedAt = null;
    this.migratedFromV2 = false;
  }

  buildPayload() {
    return {
      version: 3,
      savedAt: Date.now(),
      player: this.player.serialize(),
      inventory: this.inventory.serialize(),
      quests: this.quests.serialize(),
      progression: this.progression ? this.progression.serialize() : null,
    };
  }

  save() {
    try {
      const payload = this.buildPayload();
      localStorage.setItem(SAVE_KEY_V3, JSON.stringify(payload));
      this.lastSavedAt = payload.savedAt;
      return true;
    } catch {
      return false;
    }
  }

  load() {
    try {
      const rawV3 = localStorage.getItem(SAVE_KEY_V3);
      if (rawV3) {
        const data = JSON.parse(rawV3);
        return this.applyPayload(data, false);
      }
      // Auto-migrate existing v2 save seamlessly (keeps level, shards, items, resets position safely to Sanctuary)
      const rawV2 = localStorage.getItem(SAVE_KEY_V2);
      if (rawV2) {
        const data = JSON.parse(rawV2);
        const ok = this.applyPayload(data, true);
        if (ok) {
          this.migratedFromV2 = true;
          this.save();
        }
        return ok;
      }
      return false;
    } catch {
      return false;
    }
  }

  applyPayload(data, isMigration = false) {
    if (!data || typeof data !== 'object') return false;
    if (!data.player && !data.inventory && !data.quests) return false;
    const isV2 = isMigration || (data.version && data.version < 3);

    if (data.progression && this.progression) {
      this.progression.deserialize(data.progression);
    }
    if (data.inventory) this.inventory.deserialize(data.inventory);
    if (data.player) {
      const playerCopy = { ...data.player };
      // Reset player cleanly into Aegis Sanctuary when migrating from old v2 coordinates
      if (isV2) {
        playerCopy.x = 0;
        playerCopy.z = 11;
      }
      this.player.deserialize(playerCopy);
    }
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
      const ok = this.applyPayload(data, Boolean(data?.version && data.version < 3));
      if (ok) this.save();
      return ok;
    } catch {
      return false;
    }
  }

  clearSave() {
    try {
      localStorage.removeItem(SAVE_KEY_V3);
      localStorage.removeItem(SAVE_KEY_V2);
    } catch {
      // ignore storage errors
    }
  }
}
