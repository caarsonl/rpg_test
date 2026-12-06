import { QUESTS } from '../data/GameData.js';

export class QuestSystem {
  constructor(inventory, player, sound, hud, progression = null) {
    this.inventory = inventory;
    this.player = player;
    this.sound = sound;
    this.hud = hud;
    this.progression = progression;

    // status: 'available' | 'active' | 'completed'
    this.state = {};
    for (const q of QUESTS) {
      this.state[q.id] = {
        status: 'available',
        progress: Object.fromEntries(q.objectives.map((o) => [o.id, 0])),
      };
    }

    // Auto-start first recon quest so player immediately sees live MMORPG guidance
    this.state.q_recon.status = 'active';
    this.listeners = [];
  }

  onChange(fn) {
    this.listeners.push(fn);
  }

  _emit() {
    for (const fn of this.listeners) fn(this);
  }

  getQuestDef(id) {
    return QUESTS.find((q) => q.id === id);
  }

  isQuestReadyToTurnIn(id) {
    const def = this.getQuestDef(id);
    const st = this.state[id];
    if (!def || !st || st.status !== 'active') return false;
    return def.objectives.every((o) => (st.progress[o.id] || 0) >= o.required);
  }

  acceptQuest(id) {
    const st = this.state[id];
    if (!st || st.status !== 'available') return false;
    st.status = 'active';
    this._emit();
    return true;
  }

  turnInQuest(id) {
    if (!this.isQuestReadyToTurnIn(id)) return false;
    const def = this.getQuestDef(id);
    this.state[id].status = 'completed';

    if (def.rewards.shards) this.inventory.addShards(def.rewards.shards);
    if (def.rewards.items) {
      for (const [itemId, qty] of Object.entries(def.rewards.items)) {
        this.inventory.addItem(itemId, qty);
      }
    }
    if (def.rewards.rep) this.progression?.addReputation(def.rewards.rep);
    if (def.rewards.xp) this.player.gainXp(def.rewards.xp);
    this.sound?.playLevelUp();

    // Auto-activate next story quest so the player always has momentum!
    const nextIdx = QUESTS.findIndex((q) => q.id === id) + 1;
    if (nextIdx > 0 && nextIdx < QUESTS.length) {
      const nextQ = QUESTS[nextIdx];
      if (this.state[nextQ.id]?.status === 'available') {
        this.state[nextQ.id].status = 'active';
      }
    }

    this.hud?.showZoneBanner(
      'QUEST COMPLETE',
      `${def.title} · +${def.rewards.xp} XP · +${def.rewards.shards} Shards`,
      '#ffe478',
    );
    this._emit();
    return true;
  }

  recordEvent(type, target, amount = 1) {
    let changed = false;
    for (const q of QUESTS) {
      const st = this.state[q.id];
      if (!st || st.status !== 'active') continue;
      for (const obj of q.objectives) {
        if (obj.type === type && (obj.target === target || obj.target === 'any')) {
          const prev = st.progress[obj.id] || 0;
          if (prev < obj.required) {
            st.progress[obj.id] = Math.min(obj.required, prev + amount);
            changed = true;
          }
        }
      }
    }
    if (changed) this._emit();
  }

  getPrimaryTrackedQuest() {
    for (const q of QUESTS) {
      if (this.state[q.id]?.status === 'active') {
        return { def: q, state: this.state[q.id], ready: this.isQuestReadyToTurnIn(q.id) };
      }
    }
    for (const q of QUESTS) {
      if (this.state[q.id]?.status === 'available') {
        return { def: q, state: this.state[q.id], ready: false };
      }
    }
    return null;
  }

  getWardenMarker() {
    for (const q of QUESTS) {
      if (this.isQuestReadyToTurnIn(q.id)) return '?';
    }
    for (const q of QUESTS) {
      if (this.state[q.id]?.status === 'available') return '!';
    }
    return '';
  }

  serialize() {
    return JSON.parse(JSON.stringify(this.state));
  }

  deserialize(data) {
    if (!data || typeof data !== 'object') return;
    for (const q of QUESTS) {
      if (data[q.id]) {
        this.state[q.id] = {
          status: data[q.id].status || 'available',
          progress: { ...this.state[q.id].progress, ...(data[q.id].progress || {}) },
        };
      }
    }
    this._emit();
  }
}
