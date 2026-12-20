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

  _tryParseKey(key) {
    try {
      const raw = localStorage.getItem(key);
      if (!raw) return null;
      const parsed = JSON.parse(raw);
      return parsed && typeof parsed === 'object' ? parsed : null;
    } catch {
      return null;
    }
  }

  hasSavedGame() {
    return Boolean(
      this._tryParseKey(SAVE_KEY_V5) ||
      this._tryParseKey(SAVE_KEY_V4) ||
      this._tryParseKey(SAVE_KEY_V3) ||
      this._tryParseKey(SAVE_KEY_V2),
    );
  }

  peekSummary() {
    const d =
      this._tryParseKey(SAVE_KEY_V5) ||
      this._tryParseKey(SAVE_KEY_V4) ||
      this._tryParseKey(SAVE_KEY_V3) ||
      this._tryParseKey(SAVE_KEY_V2);
    if (!d) return null;
    return {
      name: d.progression?.characterName || 'Runner-01',
      level: Number.isFinite(Number(d.player?.level)) ? d.player.level : 1,
      classId: d.progression?.classId || 'vanguard',
      shards: Number.isFinite(Number(d.inventory?.shards)) ? d.inventory.shards : 0,
      savedAt: d.savedAt || null,
    };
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
    const v5 = this._tryParseKey(SAVE_KEY_V5);
    if (v5 && this.applyPayload(v5, false)) {
      return true;
    }
    for (const legacyKey of [SAVE_KEY_V4, SAVE_KEY_V3, SAVE_KEY_V2]) {
      const data = this._tryParseKey(legacyKey);
      if (data) {
        const ver = Number(data.version) || 0;
        const ok = this.applyPayload(data, ver < 3);
        if (ok) {
          this.migratedFromLegacy = true;
          this.save();
          return true;
        }
      }
    }
    return false;
  }

  applyPayload(data, resetPos = false) {
    if (!data || typeof data !== 'object') return false;
    if (!data.player && !data.inventory && !data.quests) return false;

    // Reset state cleanly before applying incoming save to avoid leaking prior session fields
    this.progression?.resetAll?.();
    this.inventory?.resetToStarter?.();
    this.quests?.resetAll?.();

    if (data.progression && this.progression) {
      this.progression.deserialize(data.progression);
    }
    if (data.inventory) this.inventory.deserialize(data.inventory);
    if (data.player) {
      const playerCopy = { ...data.player };
      const ver = Number(data.version) || 0;
      const inRiftPos = Number(playerCopy.z) > 290;
      if (resetPos || ver < 3 || inRiftPos) {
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
      const ver = Number(data?.version) || 0;
      const ok = this.applyPayload(data, ver < 3);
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
    this.lastSavedAt = null;
    this.migratedFromLegacy = false;
  }
}
