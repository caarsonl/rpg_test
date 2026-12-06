import { ITEMS, RARITY_COLORS, CRAFT_RECIPES, SHOP_STOCK, QUESTS, LORE_LOGS } from '../data/GameData.js';

export class ModalUi {
  constructor(player, inventory, quests, saveSystem, sound, hud) {
    this.player = player;
    this.inventory = inventory;
    this.quests = quests;
    this.saveSystem = saveSystem;
    this.sound = sound;
    this.hud = hud;

    this.overlay = document.getElementById('modal-overlay');
    this.titleEl = document.getElementById('modal-title');
    this.subtitleEl = document.getElementById('modal-subtitle');
    this.tabsEl = document.getElementById('modal-tabs');
    this.bodyEl = document.getElementById('modal-body');
    this.closeBtn = document.getElementById('modal-close');

    this.isOpen = false;
    this.activeTab = 'bag';
    this.npcContext = null;
    this.statusNote = '';

    this._bindEvents();
    this.inventory.onChange(() => { if (this.isOpen) this.render(); });
    this.quests.onChange(() => { if (this.isOpen) this.render(); });
  }

  _bindEvents() {
    this.closeBtn?.addEventListener('click', () => this.close());

    this.overlay?.addEventListener('click', (e) => {
      if (e.target === this.overlay) this.close();
    });

    window.addEventListener('keydown', (e) => {
      if (e.code === 'Escape' && this.isOpen) {
        this.close();
        return;
      }
      if (e.code === 'KeyI' || e.code === 'KeyB') {
        if (this.isOpen && this.activeTab === 'bag') this.close();
        else this.open('bag');
      } else if (e.code === 'KeyL') {
        if (this.isOpen && this.activeTab === 'quests') this.close();
        else this.open('quests');
      }
    });

    // Event delegation for modal buttons
    this.bodyEl?.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-action]');
      if (!btn) return;
      const action = btn.dataset.action;
      const id = btn.dataset.id;

      if (action === 'equip') {
        if (this.inventory.equip(id)) {
          this.sound.playCraft();
          this.statusNote = `Equipped ${ITEMS[id]?.name || id}.`;
          this.saveSystem.save();
          this.render();
        }
      } else if (action === 'use') {
        if (this.player.useQuickItem(id)) {
          this.statusNote = `Used ${ITEMS[id]?.name || id}.`;
          this.saveSystem.save();
          this.render();
        }
      } else if (action === 'craft') {
        const out = this.inventory.craft(id);
        if (out) {
          this.sound.playCraft();
          this.statusNote = `Forged ${out.name}!${out.slot ? ' (Equipped)' : ''}`;
          this.saveSystem.save();
          this.render();
        }
      } else if (action === 'buy') {
        if (this.inventory.buy(id)) {
          this.sound.playCoin();
          this.statusNote = `Purchased ${ITEMS[id]?.name}.`;
          this.saveSystem.save();
          this.render();
        }
      } else if (action === 'sell') {
        if (this.inventory.sell(id, 1)) {
          this.sound.playCoin();
          this.statusNote = `Sold 1× ${ITEMS[id]?.name} for ${ITEMS[id]?.sellValue} Shards.`;
          this.saveSystem.save();
          this.render();
        }
      } else if (action === 'accept-quest') {
        if (this.quests.acceptQuest(id)) {
          this.sound.playNpcGreet();
          this.statusNote = 'Quest accepted!';
          this.saveSystem.save();
          this.render();
        }
      } else if (action === 'turnin-quest') {
        if (this.quests.turnInQuest(id)) {
          this.statusNote = 'Quest completed! Rewards delivered.';
          this.saveSystem.save();
          this.render();
        }
      } else if (action === 'medic-heal') {
        this.player.hp = this.player.maxHp;
        this.player.radiation = 0;
        this.sound.playHeal();
        this.statusNote = 'Medic Orin restored 100% HP and purged all Radiation!';
        this.saveSystem.save();
        this.render();
      } else if (action === 'save-now') {
        this.saveSystem.save();
        this.sound.playNpcGreet();
        this.statusNote = 'Progress saved to browser storage.';
        this.render();
      } else if (action === 'export-save') {
        const ta = document.getElementById('save-json-box');
        if (ta) {
          ta.value = this.saveSystem.exportJson();
          ta.select?.();
          navigator.clipboard?.writeText(ta.value).catch(() => {});
          this.statusNote = 'Exported save JSON into box (and copied if allowed).';
          this.render();
        }
      } else if (action === 'import-save') {
        const ta = document.getElementById('save-json-box');
        if (ta && this.saveSystem.importJson(ta.value)) {
          this.sound.playLevelUp();
          this.statusNote = 'Save JSON imported successfully!';
          this.render();
        } else {
          this.statusNote = 'Invalid save JSON.';
          this.render();
        }
      } else if (action === 'recall-home') {
        this.close();
        this.player.recallToLobby();
      } else if (action === 'reset-save') {
        this.saveSystem.clearSave();
        window.location.reload();
      }
    });

    this.tabsEl?.addEventListener('click', (e) => {
      const tab = e.target.closest('[data-tab]');
      if (!tab) return;
      this.activeTab = tab.dataset.tab;
      this.statusNote = '';
      this.render();
    });
  }

  open(tab = 'bag', npc = null) {
    this.isOpen = true;
    this.activeTab = tab;
    this.npcContext = npc;
    this.statusNote = '';
    this.player.setUiModalOpen(true);
    this.overlay.classList.add('open');
    this.render();
  }

  openNpc(npc) {
    this.sound.playNpcGreet();
    const roleToTab = {
      warden: 'quests',
      crafter: 'craft',
      merchant: 'shop',
      medic: 'medic',
    };
    this.open(roleToTab[npc.role] || 'quests', npc);
  }

  close() {
    this.isOpen = false;
    this.npcContext = null;
    this.overlay.classList.remove('open');
    this.player.setUiModalOpen(false);
  }

  _itemBadge(def) {
    const color = RARITY_COLORS[def.rarity] || '#dce7e0';
    return `<span style="color:${color};font-weight:700">${def.name}</span>`;
  }

  _renderStatsStrip() {
    const s = this.player.stats;
    return `
      <div class="stat-strip">
        <div><span>LV</span><strong>${this.player.level}</strong></div>
        <div><span>ATK</span><strong>${s.atk}</strong></div>
        <div><span>BOLT</span><strong>${s.rangedAtk}</strong></div>
        <div><span>DEF</span><strong>${s.def}</strong></div>
        <div><span>CRIT</span><strong>${s.crit}%</strong></div>
        <div><span>RAD RES</span><strong>${s.radRes}%</strong></div>
        <div><span>SHARDS</span><strong style="color:#ffe575">${this.inventory.shards}</strong></div>
      </div>
    `;
  }

  _renderBagTab() {
    const slots = [
      ['WEAPON', this.inventory.equipped.weapon],
      ['ARMOR', this.inventory.equipped.armor],
      ['RESPIRATOR', this.inventory.equipped.respirator],
    ];

    const equipHtml = slots.map(([label, itemId]) => {
      const def = ITEMS[itemId];
      const color = RARITY_COLORS[def?.rarity] || '#aaa';
      return `
        <div class="equip-slot" style="border-color:${color}66">
          <div class="slot-label">${label}</div>
          <div class="slot-name" style="color:${color}">${def?.name || 'None'}</div>
          <div class="slot-desc">${def?.desc || ''}</div>
        </div>
      `;
    }).join('');

    const entries = Object.entries(this.inventory.bag).filter(([, q]) => q > 0);
    const bagHtml = entries.length === 0
      ? '<p class="empty-msg">Bag is empty. Harvest nodes or defeat wasteland fauna.</p>'
      : entries.map(([itemId, qty]) => {
        const def = ITEMS[itemId];
        if (!def) return '';
        const color = RARITY_COLORS[def.rarity] || '#ccc';
        const isEquipped = def.slot && this.inventory.equipped[def.slot] === itemId;
        let btnHtml = '';
        if (def.slot) {
          btnHtml = isEquipped
            ? '<span class="tag-equipped">EQUIPPED</span>'
            : `<button class="ui-btn" data-action="equip" data-id="${itemId}">EQUIP</button>`;
        } else if (def.type === 'consumable') {
          btnHtml = `<button class="ui-btn primary" data-action="use" data-id="${itemId}">USE</button>`;
        } else {
          btnHtml = `<span class="tag-meta">Val ${def.sellValue}◈</span>`;
        }

        const statBits = [];
        if (def.atk) statBits.push(`+${def.atk} ATK`);
        if (def.def) statBits.push(`+${def.def} DEF`);
        if (def.maxHp) statBits.push(`+${def.maxHp} HP`);
        if (def.radRes) statBits.push(`+${def.radRes}% RadRes`);
        if (def.crit) statBits.push(`+${def.crit}% Crit`);
        if (def.heal) statBits.push(`+${def.heal} HP`);
        if (def.radDelta) statBits.push(`${def.radDelta > 0 ? '+' : ''}${def.radDelta}% Rad`);

        return `
          <div class="item-card" style="border-left:3px solid ${color}">
            <div class="item-main">
              <div class="item-title">${this._itemBadge(def)} <span class="qty-pill">×${qty}</span></div>
              <div class="item-sub">${statBits.join(' · ') || def.desc}</div>
            </div>
            <div class="item-actions">${btnHtml}</div>
          </div>
        `;
      }).join('');

    return `
      ${this._renderStatsStrip()}
      <div class="section-heading">EQUIPPED GEAR</div>
      <div class="equip-grid">${equipHtml}</div>
      <div class="section-heading">INVENTORY BAG (${entries.length} STACKS)</div>
      <div class="card-list">${bagHtml}</div>
    `;
  }

  _renderCraftTab() {
    const inSafe = this.player.terrain.isInSafeZone(this.player.position);
    const notice = inSafe
      ? '<div class="info-banner">At Aegis Sanctuary Forge — Ready to craft gear and tonics.</div>'
      : '<div class="warn-banner">Return to Aegis Sanctuary (press HOME) to use Forgemaster Kael\'s workbench.</div>';

    const rows = CRAFT_RECIPES.map((rec) => {
      const out = ITEMS[rec.output];
      const can = inSafe && this.inventory.canCraft(rec.id);
      const ingList = Object.entries(rec.ingredients).map(([mat, req]) => {
        const have = this.inventory.getCount(mat);
        const ok = have >= req;
        return `<span class="ing-pill ${ok ? 'ok' : 'miss'}">${ITEMS[mat]?.name || mat}: ${have}/${req}</span>`;
      }).join('');
      const shardOk = this.inventory.shards >= rec.shards;

      return `
        <div class="item-card" style="border-left:3px solid ${RARITY_COLORS[out.rarity]}">
          <div class="item-main">
            <div class="item-title">${this._itemBadge(out)} ${rec.qty > 1 ? `<span class="qty-pill">×${rec.qty}</span>` : ''}</div>
            <div class="item-sub">${out.desc}</div>
            <div class="ing-row">
              ${ingList}
              <span class="ing-pill ${shardOk ? 'ok' : 'miss'}">${rec.shards} Shards</span>
            </div>
          </div>
          <div class="item-actions">
            <button class="ui-btn primary" data-action="craft" data-id="${rec.id}" ${can ? '' : 'disabled'}>FORGE</button>
          </div>
        </div>
      `;
    }).join('');

    return `${this._renderStatsStrip()}${notice}<div class="card-list">${rows}</div>`;
  }

  _renderShopTab() {
    const inSafe = this.player.terrain.isInSafeZone(this.player.position);
    const notice = inSafe
      ? '<div class="info-banner">Broker Nyla\'s Quartermaster Stall — Trade Isotope Shards (◈).</div>'
      : '<div class="warn-banner">Visit Broker Nyla inside Aegis Sanctuary to trade.</div>';

    const buyHtml = SHOP_STOCK.map((itemId) => {
      const def = ITEMS[itemId];
      const can = inSafe && this.inventory.shards >= def.buyValue;
      return `
        <div class="item-card" style="border-left:3px solid ${RARITY_COLORS[def.rarity]}">
          <div class="item-main">
            <div class="item-title">${this._itemBadge(def)} <span class="qty-pill">Owned: ${this.inventory.getCount(itemId)}</span></div>
            <div class="item-sub">${def.desc}</div>
          </div>
          <div class="item-actions">
            <button class="ui-btn primary" data-action="buy" data-id="${itemId}" ${can ? '' : 'disabled'}>BUY ${def.buyValue}◈</button>
          </div>
        </div>
      `;
    }).join('');

    const sellable = Object.entries(this.inventory.bag).filter(([itemId, qty]) => {
      const def = ITEMS[itemId];
      if (!def || !def.sellValue || qty <= 0) return false;
      const isEquipped = def.slot && this.inventory.equipped[def.slot] === itemId;
      return !(isEquipped && qty <= 1);
    });

    const sellHtml = sellable.length === 0
      ? '<p class="empty-msg">No surplus items to sell right now.</p>'
      : sellable.map(([itemId, qty]) => {
        const def = ITEMS[itemId];
        return `
          <div class="item-card">
            <div class="item-main">
              <div class="item-title">${this._itemBadge(def)} <span class="qty-pill">×${qty}</span></div>
            </div>
            <div class="item-actions">
              <button class="ui-btn" data-action="sell" data-id="${itemId}" ${inSafe ? '' : 'disabled'}>SELL +${def.sellValue}◈</button>
            </div>
          </div>
        `;
      }).join('');

    return `
      ${this._renderStatsStrip()}
      ${notice}
      <div class="section-heading">BUY SUPPLIES &amp; GEAR</div>
      <div class="card-list">${buyHtml}</div>
      <div class="section-heading">SELL HARVESTED GOODS</div>
      <div class="card-list">${sellHtml}</div>
    `;
  }

  _renderQuestsTab() {
    const cards = QUESTS.map((q) => {
      const st = this.quests.state[q.id];
      const ready = this.quests.isQuestReadyToTurnIn(q.id);
      const objs = q.objectives.map((o) => {
        const cur = st.progress[o.id] || 0;
        const done = cur >= o.required;
        return `<div class="obj-line ${done ? 'done' : ''}">• ${o.label}: <strong>${cur} / ${o.required}</strong></div>`;
      }).join('');

      let actionHtml = '';
      if (st.status === 'completed') {
        actionHtml = '<span class="tag-equipped">COMPLETED</span>';
      } else if (ready) {
        actionHtml = `<button class="ui-btn primary" data-action="turnin-quest" data-id="${q.id}">CLAIM REWARD</button>`;
      } else if (st.status === 'available') {
        actionHtml = `<button class="ui-btn primary" data-action="accept-quest" data-id="${q.id}">ACCEPT</button>`;
      } else {
        actionHtml = '<span class="tag-meta">IN PROGRESS</span>';
      }

      return `
        <div class="item-card" style="border-left:3px solid ${st.status === 'completed' ? '#6ef29b' : ready ? '#ffe066' : '#66d9ff'}">
          <div class="item-main">
            <div class="item-title"><strong>${q.title}</strong> <span class="qty-pill">${q.giver}</span></div>
            <div class="item-sub">${q.summary}</div>
            <div style="margin-top:6px">${objs}</div>
            <div class="item-sub" style="margin-top:5px;color:#ffe485">Rewards: +${q.rewards.xp} XP · +${q.rewards.shards} Shards</div>
          </div>
          <div class="item-actions">${actionHtml}</div>
        </div>
      `;
    }).join('');

    return `<div class="card-list">${cards}</div>`;
  }

  _renderMedicTab() {
    const inSafe = this.player.terrain.isInSafeZone(this.player.position);
    const logsHtml = LORE_LOGS.map((l) => `
      <div class="item-card" style="border-left:3px solid #68fff0">
        <div class="item-main">
          <div class="item-title" style="color:#8cf7eb">${l.title}</div>
          <div class="item-sub" style="margin-top:4px;line-height:1.45">${l.body}</div>
        </div>
      </div>
    `).join('');

    return `
      <div class="info-banner" style="display:flex;justify-content:space-between;align-items:center;gap:12px">
        <span>Medic Orin's Chelation Bay — Free full HP recovery &amp; Isotope flush inside Aegis Sanctuary.</span>
        <button class="ui-btn primary" data-action="medic-heal" ${inSafe ? '' : 'disabled'}>FULL HEAL &amp; PURGE</button>
      </div>
      <div class="section-heading">ARCHIVED BASIN LORE LOGS</div>
      <div class="card-list">${logsHtml}</div>
    `;
  }

  _renderSaveTab() {
    const savedStr = this.saveSystem.lastSavedAt
      ? new Date(this.saveSystem.lastSavedAt).toLocaleTimeString()
      : 'Not saved yet';
    return `
      <div class="info-banner">Auto-save runs every 15s and after crafting/trading/quests. Last saved: <strong>${savedStr}</strong></div>
      <div class="save-actions">
        <button class="ui-btn primary" data-action="save-now">SAVE NOW</button>
        <button class="ui-btn" data-action="recall-home">TELEPORT TO LOBBY</button>
        <button class="ui-btn" data-action="export-save">EXPORT JSON</button>
        <button class="ui-btn" data-action="import-save">IMPORT JSON</button>
        <button class="ui-btn danger" data-action="reset-save">RESET CHARACTER</button>
      </div>
      <textarea id="save-json-box" class="save-textarea" placeholder="Click EXPORT JSON to back up your character, or paste JSON here and click IMPORT JSON..."></textarea>
    `;
  }

  render() {
    const tabs = [
      ['bag', 'BAG & GEAR'],
      ['quests', 'QUESTS'],
      ['craft', 'FORGE'],
      ['shop', 'SHOP'],
      ['medic', 'LORE & MED'],
      ['save', 'SAVE'],
    ];

    this.tabsEl.innerHTML = tabs.map(([id, label]) => `
      <button type="button" class="tab-btn ${this.activeTab === id ? 'active' : ''}" data-tab="${id}">${label}</button>
    `).join('');

    if (this.npcContext) {
      this.titleEl.textContent = `${this.npcContext.name} — ${this.npcContext.title}`;
      this.subtitleEl.textContent = `"${this.npcContext.greeting}"`;
    } else {
      this.titleEl.textContent = 'ASHLINE FIELD TERMINAL';
      this.subtitleEl.textContent = 'Manage equipment, quests, crafting blueprints, and character saves.';
    }

    let content = '';
    if (this.activeTab === 'bag') content = this._renderBagTab();
    else if (this.activeTab === 'craft') content = this._renderCraftTab();
    else if (this.activeTab === 'shop') content = this._renderShopTab();
    else if (this.activeTab === 'quests') content = this._renderQuestsTab();
    else if (this.activeTab === 'medic') content = this._renderMedicTab();
    else content = this._renderSaveTab();

    const toast = this.statusNote ? `<div class="status-toast">${this.statusNote}</div>` : '';
    this.bodyEl.innerHTML = toast + content;
  }
}
