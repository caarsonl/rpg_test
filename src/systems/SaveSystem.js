const SAVE_KEY_V5 = 'ashline_rpg_save_v5';
const SAVE_KEY_V4 = 'ashline_rpg_save_v4';
const SAVE_KEY_V3 = 'ashline_rpg_save_v3';
const SAVE_KEY_V2 = 'ashline_rpg_save_v2';

export class SaveSystem {
  constructor(player, inventory, quests, progression = null) {
    this.player = player;
    this.inventory = inventory;
    this.quests = quests;
    this.progression = progression;
    this.lastSavedAt = null;
    this.migratedFromLegacy = false;
  }

  hasSavedGame() {
    try {
      return Boolean(
        localStorage.getItem(SAVE_KEY_V5) ||
        localStorage.getItem(SAVE_KEY_V4) ||
        localStorage.getItem(SAVE_KEY_V3) ||
        localStorage.getItem(SAVE_KEY_V2),
      );
    } catch {
      return false;
    }
  }

  peekSummary() {
    try {
      const raw =
        localStorage.getItem(SAVE_KEY_V5) ||
        localStorage.getItem(SAVE_KEY_V4) ||
        localStorage.getItem(SAVE_KEY_V3) ||
        localStorage.getItem(SAVE_KEY_V2);
      if (!raw) return null;
      const d = JSON.parse(raw);
      return {
        name: d.progression?.characterName || 'Runner-01',
        level: d.player?.level || 1,
        classId: d.progression?.classId || 'vanguard',
        shards: d.inventory?.shards || 0,
        savedAt: d.savedAt || null,
      };
    } catch {
      return null;
    }
  }

  buildPayload() {
    return {
      version: 5,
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
      localStorage.setItem(SAVE_KEY_V5, JSON.stringify(payload));
      this.lastSavedAt = payload.savedAt;
      return true;
    } catch {
      return false;
    }
  }

  load() {
    try {
      const rawV5 = localStorage.getItem(SAVE_KEY_V5);
      if (rawV5) {
        return this.applyPayload(JSON.parse(rawV5), false);
      }
      const rawLegacy =
        localStorage.getItem(SAVE_KEY_V4) ||
        localStorage.getItem(SAVE_KEY_V3) ||
        localStorage.getItem(SAVE_KEY_V2);
      if (rawLegacy) {
        const data = JSON.parse(rawLegacy);
        const ok = this.applyPayload(data, Boolean(data?.version && data.version < 3));
        if (ok) {
          this.migratedFromLegacy = true;
          this.save();
        }
        return ok;
      }
      return false;
    } catch {
      return false;
    }
  }

  applyPayload(data, resetPos = false) {
    if (!data || typeof data !== 'object') return false;
    if (!data.player && !data.inventory && !data.quests) return false;

    if (data.progression && this.progression) {
      this.progression.deserialize(data.progression);
    }
    if (data.inventory) this.inventory.deserialize(data.inventory);
    if (data.player) {
      const playerCopy = { ...data.player };
      if (resetPos || (data.version && data.version < 3)) {
        playerCopy.x = 0;
        playerCopy.z = 10;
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
      localStorage.removeItem(SAVE_KEY_V5);
      localStorage.removeItem(SAVE_KEY_V4);
      localStorage.removeItem(SAVE_KEY_V3);
      localStorage.removeItem(SAVE_KEY_V2);
    } catch {
      // ignore storage errors
    }
  }
}
