import {
  ITEMS,
  RARITY_COLORS,
  CRAFT_RECIPES,
  SHOP_STOCK,
  QUESTS,
  BOUNTIES,
  CLASSES,
  TALENTS,
  ACHIEVEMENTS,
  LORE_LOGS,
} from '../data/GameData.js';

export class ModalUi {
  constructor(player, inventory, quests, saveSystem, sound, hud, graphicsSettings = null, progression = null) {
    this.player = player;
    this.inventory = inventory;
    this.quests = quests;
    this.saveSystem = saveSystem;
    this.sound = sound;
    this.hud = hud;
    this.graphicsSettings = graphicsSettings;
    this.progression = progression;
    this.worldMapUi = null;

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
    this.saveDraftJson = '';
    this.confirmReset = false;

    this._bindEvents();
    this.inventory.onChange(() => { if (this.isOpen && this.activeTab !== 'graphics') this.render(); });
    this.quests.onChange(() => { if (this.isOpen && this.activeTab !== 'graphics') this.render(); });
    this.progression?.onChange(() => { if (this.isOpen && this.activeTab !== 'graphics') this.render(); });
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
      const tag = document.activeElement?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;

      if (e.code === 'KeyI' || e.code === 'KeyB') {
        if (this.isOpen && this.activeTab === 'bag') this.close();
        else this.open('bag');
      } else if (e.code === 'KeyK') {
        if (this.isOpen && this.activeTab === 'skills') this.close();
        else this.open('skills');
      } else if (e.code === 'KeyL') {
        if (this.isOpen && this.activeTab === 'quests') this.close();
        else this.open('quests');
      } else if (e.code === 'KeyO' || e.code === 'KeyG' || e.code === 'Digit0' || e.code === 'Numpad0') {
        if (this.isOpen && this.activeTab === 'graphics') this.close();
        else this.open('graphics');
      }
    });

    this.bodyEl?.addEventListener('input', (e) => {
      const target = e.target;
      if (!target) return;
      if (target.id === 'save-json-box') {
        this.saveDraftJson = target.value;
        return;
      }
      if (target.dataset?.gfxRange && this.graphicsSettings) {
        const key = target.dataset.gfxRange;
        const val = Number(target.value);
        this.graphicsSettings.setOption(key, val);
        const out = this.bodyEl.querySelector(`[data-gfx-val="${key}"]`);
        if (out) out.textContent = this._formatGfxRangeValue(key, val);
        this._syncGfxPresetHighlights();
      }
    });

    this.bodyEl?.addEventListener('click', (e) => {
      const targetEl = e.target?.nodeType === 3 ? e.target.parentElement : e.target;
      if (!targetEl?.closest) return;

      const presetBtn = targetEl.closest('[data-gfx-preset]');
      if (presetBtn && this.graphicsSettings) {
        const preset = presetBtn.dataset.gfxPreset;
        this.graphicsSettings.applyPreset(preset);
        this.statusNote = `Applied ${preset.toUpperCase()} graphics preset.`;
        this.render();
        return;
      }

      const optBtn = targetEl.closest('[data-gfx-opt]');
      if (optBtn && this.graphicsSettings) {
        const key = optBtn.dataset.gfxOpt;
        const type = optBtn.dataset.gfxType;
        const rawVal = optBtn.dataset.gfxValue;
        let val = rawVal;
        if (type === 'bool') val = rawVal === 'true';
        else if (type === 'num') val = Number(rawVal);
        this.graphicsSettings.setOption(key, val);
        this.statusNote = '';
        this.render();
        return;
      }

      const btn = targetEl.closest('[data-action]');
      if (!btn) return;
      const action = btn.dataset.action;
      const id = btn.dataset.id;

      if (action !== 'reset-save') this.confirmReset = false;

      if (action === 'gfx-reset' && this.graphicsSettings) {
        this.graphicsSettings.resetDefaults();
        this.statusNote = `Restored recommended defaults (${this.graphicsSettings.getPresetLabel()}).`;
        this.render();
      } else if (action === 'select-class' && this.progression) {
        if (this.progression.setClass(id)) {
          this.statusNote = `Switched class to ${CLASSES[id]?.name}!`;
          this.saveSystem.save();
          this.render();
        }
      } else if (action === 'invest-talent' && this.progression) {
        if (this.progression.investTalent(id)) {
          const tDef = TALENTS.find((t) => t.id === id);
          this.statusNote = `Upgraded ${tDef?.name || id}!`;
          this.saveSystem.save();
          this.render();
        }
      } else if (action === 'reset-talents' && this.progression) {
        this.progression.resetTalents();
        this.statusNote = 'Refunded all Talent Points!';
        this.saveSystem.save();
        this.render();
      } else if (action === 'claim-bounty' && this.progression) {
        if (this.progression.claimBounty(id)) {
          this.statusNote = 'Bounty claimed! Rewards delivered and bounty refreshed.';
          this.saveSystem.save();
          this.render();
        }
      } else if (action === 'enhance-slot') {
        const up = this.inventory.enhanceEquipped(id);
        if (up) {
          this.sound.playLevelUp();
          this.statusNote = `Enhanced ${up.name}!`;
          this.saveSystem.save();
          this.render();
        }
      } else if (action === 'salvage') {
        const res = this.inventory.salvageItem(id);
        if (res) {
          this.sound.playCoin();
          this.statusNote = `Salvaged ${res.name} for +${res.shards} Shards & +${res.alloy} Alloy Scrap.`;
          this.saveSystem.save();
          this.render();
        }
      } else if (action === 'equip') {
        if (this.inventory.equip(id)) {
          const def = this.inventory.getItemDef(id);
          this.sound.playCraft();
          this.statusNote = `Equipped ${def?.name || id}.`;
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
          this.statusNote = `Forged ${out.name}!${out.slot ? ' (Auto-Equipped)' : ''}`;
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
        const def = this.inventory.getItemDef(id);
        if (this.inventory.sell(id, 1)) {
          this.sound.playCoin();
          this.statusNote = `Sold ${def?.name || id} for ${def?.sellValue || 0} Shards.`;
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
          this.statusNote = 'Quest completed! Next story quest unlocked.';
          this.saveSystem.save();
          this.render();
        }
      } else if (action === 'medic-heal') {
        this.player.hp = this.player.maxHp;
        this.player.radiation = 0;
        this.sound.playHeal();
        this.statusNote = 'Restored 100% HP and purged all Radiation!';
        this.saveSystem.save();
        this.render();
      } else if (action === 'save-now') {
        this.saveSystem.save();
        this.sound.playNpcGreet();
        this.statusNote = 'Progress saved to browser storage.';
        this.render();
      } else if (action === 'export-save') {
        this.saveDraftJson = this.saveSystem.exportJson();
        navigator.clipboard?.writeText(this.saveDraftJson).catch(() => {});
        this.statusNote = 'Exported save JSON into box (and copied if allowed).';
        this.render();
        const ta = document.getElementById('save-json-box');
        if (ta) {
          ta.value = this.saveDraftJson;
          ta.select?.();
        }
      } else if (action === 'import-save') {
        const ta = document.getElementById('save-json-box');
        const raw = ta ? ta.value : this.saveDraftJson;
        this.saveDraftJson = raw;
        if (raw && this.saveSystem.importJson(raw)) {
          this.sound.playLevelUp();
          this.statusNote = 'Save JSON imported successfully!';
          this.render();
        } else {
          this.statusNote = 'Invalid save JSON. Paste a valid Ashline save export.';
          this.render();
        }
      } else if (action === 'recall-home') {
        this.close();
        this.player.recallToLobby();
      } else if (action === 'reset-save') {
        if (!this.confirmReset) {
          this.confirmReset = true;
          this.statusNote = 'Click CONFIRM RESET again to permanently wipe your character save.';
          this.render();
        } else {
          this.saveSystem.clearSave();
          window.location.reload();
        }
      }
    });

    this.tabsEl?.addEventListener('click', (e) => {
      const targetEl = e.target?.nodeType === 3 ? e.target.parentElement : e.target;
      const tab = targetEl?.closest?.('[data-tab]');
      if (!tab) return;
      this.activeTab = tab.dataset.tab;
      this.statusNote = '';
      this.confirmReset = false;
      this.render();
    });
  }

  _formatGfxRangeValue(key, val) {
    if (key === 'fov') return `${Math.round(val)}°`;
    if (key === 'exposure') return `${Number(val).toFixed(2)}×`;
    if (key === 'bloomStrength') return `${Math.round(Number(val) * 100)}%`;
    return String(val);
  }

  _syncGfxPresetHighlights() {
    if (!this.graphicsSettings || !this.bodyEl) return;
    const active = this.graphicsSettings.state.preset;
    this.bodyEl.querySelectorAll('[data-gfx-preset]').forEach((el) => {
      el.classList.toggle('active', el.dataset.gfxPreset === active);
    });
    const badge = this.bodyEl.querySelector('#gfx-preset-badge');
    if (badge) badge.textContent = this.graphicsSettings.getPresetLabel();
  }

  open(tab = 'bag', npc = null) {
    if (this.worldMapUi?.isOpen) this.worldMapUi.close();
    this.isOpen = true;
    this.activeTab = tab;
    this.npcContext = npc;
    this.statusNote = '';
    this.confirmReset = false;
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
      medic: 'codex',
    };
    this.open(roleToTab[npc.role] || 'quests', npc);
  }

  close() {
    this.isOpen = false;
    this.npcContext = null;
    this.confirmReset = false;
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
        <div><span>SKILL</span><strong>${Math.round((s.skillPower || 1) * 100)}%</strong></div>
        <div><span>DEF</span><strong>${s.def}</strong></div>
        <div><span>CRIT</span><strong>${s.crit}%</strong></div>
        <div><span>RAD RES</span><strong>${s.radRes}%</strong></div>
        <div><span>SHARDS</span><strong style="color:#ffe575">${this.inventory.shards}◈</strong></div>
      </div>
    `;
  }

  _renderBagTab() {
    const slots = [
      ['WEAPON', this.inventory.equipped.weapon],
      ['ARMOR', this.inventory.equipped.armor],
      ['RESPIRATOR', this.inventory.equipped.respirator],
    ];

    const equipHtml = slots.map(([label, itemKey]) => {
      const def = this.inventory.getItemDef(itemKey);
      const color = RARITY_COLORS[def?.rarity] || '#aaa';
      const affixLine = def?.affix ? `<div class="affix-tag">★ ${def.affix.label}</div>` : '';
      return `
        <div class="equip-slot" style="border-color:${color}66">
          <div class="slot-label">${label}</div>
          <div class="slot-name" style="color:${color}">${def?.name || 'None'}</div>
          ${affixLine}
          <div class="slot-desc">${def?.desc || ''}</div>
        </div>
      `;
    }).join('');

    const entries = this.inventory.getAllBagEntries();
    const bagHtml = entries.length === 0
      ? '<p class="empty-msg">Bag is empty. Slay wasteland mutants or open Supply Chests.</p>'
      : entries.map(({ key, qty, def, isInstance }) => {
        const color = RARITY_COLORS[def.rarity] || '#ccc';
        const isEquipped = def.slot && this.inventory.equipped[def.slot] === key;
        let btnHtml = '';
        if (def.slot) {
          btnHtml = isEquipped
            ? '<span class="tag-equipped">EQUIPPED</span>'
            : `<button class="ui-btn primary" data-action="equip" data-id="${key}">EQUIP</button>
               <button class="ui-btn" data-action="salvage" data-id="${key}">SALVAGE</button>`;
        } else if (def.type === 'consumable') {
          btnHtml = `<button class="ui-btn primary" data-action="use" data-id="${key}">USE</button>`;
        } else {
          btnHtml = `<span class="tag-meta">Val ${def.sellValue}◈</span>`;
        }

        const statBits = [];
        if (def.atk) statBits.push(`+${def.atk} ATK`);
        if (def.def) statBits.push(`+${def.def} DEF`);
        if (def.maxHp) statBits.push(`+${def.maxHp} HP`);
        if (def.radRes) statBits.push(`+${def.radRes}% RadRes`);
        if (def.crit) statBits.push(`+${def.crit}% Crit`);
        if (def.affix) statBits.push(`★ ${def.affix.label}`);
        if (def.heal) statBits.push(`+${def.heal} HP`);
        if (def.radDelta) statBits.push(`${def.radDelta > 0 ? '+' : ''}${def.radDelta}% Rad`);

        return `
          <div class="item-card" style="border-left:3px solid ${color}">
            <div class="item-main">
              <div class="item-title">${this._itemBadge(def)} ${!isInstance ? `<span class="qty-pill">×${qty}</span>` : `<span class="qty-pill" style="color:${color}">${(def.rarity || 'common').toUpperCase()}</span>`}</div>
              <div class="item-sub">${statBits.join(' · ') || def.desc}</div>
            </div>
            <div class="item-actions" style="display:flex;gap:5px;flex-wrap:wrap;justify-content:flex-end">${btnHtml}</div>
          </div>
        `;
      }).join('');

    return `
      ${this._renderStatsStrip()}
      <div class="section-heading">EQUIPPED GEAR</div>
      <div class="equip-grid">${equipHtml}</div>
      <div class="section-heading">INVENTORY BAG (${entries.length} ITEMS)</div>
      <div class="card-list">${bagHtml}</div>
    `;
  }

  _renderSkillsTab() {
    if (!this.progression) return '<div class="warn-banner">Progression system unavailable.</div>';
    const curClass = this.progression.classId;
    const availPts = this.progression.getAvailableTalentPoints();
    const inSafe = this.player.terrain.isInSafeZone(this.player.position);

    const classCards = Object.values(CLASSES).map((c) => {
      const active = c.id === curClass;
      return `
        <div class="equip-slot" style="border-color:${active ? c.color : 'rgba(120,210,185,0.25)'};background:${active ? 'rgba(54,140,120,0.22)' : 'rgba(255,255,255,0.03)'}">
          <div class="slot-label" style="color:${c.color}">${c.role.toUpperCase()}</div>
          <div class="slot-name" style="color:${c.color}">${c.name}</div>
          <div class="slot-desc" style="margin-bottom:8px">${c.desc}</div>
          ${active
            ? '<span class="tag-equipped">ACTIVE CLASS</span>'
            : `<button type="button" class="ui-btn primary" data-action="select-class" data-id="${c.id}">SWITCH CLASS</button>`}
        </div>
      `;
    }).join('');

    const branches = ['COMBAT', 'ISOTOPE', 'SURVIVAL'];
    const treeHtml = branches.map((br) => {
      const list = TALENTS.filter((t) => t.branch === br).map((t) => {
        const rank = this.progression.talents[t.id] || 0;
        const canInvest = availPts > 0 && rank < t.maxRank;
        return `
          <div class="item-card" style="border-left:3px solid ${rank > 0 ? '#70ffe8' : '#4a645d'}">
            <div class="item-main">
              <div class="item-title"><strong>${t.name}</strong> <span class="qty-pill">Rank ${rank} / ${t.maxRank}</span></div>
              <div class="item-sub">${t.desc}</div>
              ${rank > 0 ? `<div class="affix-tag">Active: ${t.effect(rank)}</div>` : ''}
            </div>
            <div class="item-actions">
              ${rank >= t.maxRank
                ? '<span class="tag-equipped">MAXED</span>'
                : `<button type="button" class="ui-btn primary" data-action="invest-talent" data-id="${t.id}" ${canInvest ? '' : 'disabled'}>+ UPGRADE</button>`}
            </div>
          </div>
        `;
      }).join('');
      return `<div class="section-heading">${br} TREE</div><div class="card-list">${list}</div>`;
    }).join('');

    return `
      ${this._renderStatsStrip()}
      <div class="info-banner" style="display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap">
        <span>Available Talent Points: <strong style="color:#ffe475;font-size:13px">${availPts}</strong> · Earned +1 every level ${inSafe ? '· Safe Zone Active' : ''}</span>
        <button type="button" class="ui-btn" data-action="reset-talents">RESET TALENTS</button>
      </div>
      <div class="section-heading">COMBAT CLASS (SWITCH FREELY)</div>
      <div class="equip-grid">${classCards}</div>
      ${treeHtml}
    `;
  }

  _renderCraftTab() {
    const inSafe = this.player.terrain.isInSafeZone(this.player.position);
    const notice = inSafe
      ? '<div class="info-banner">Safe Outpost Forge Ready — Enhance equipped gear (+1 to +5) or forge new affix gear!</div>'
      : '<div class="warn-banner">Return to Aegis Sanctuary or Bunker 09 (press H or Fast-Travel via M) to use the Forge.</div>';

    // +1 to +5 Forge Enhancement Section
    const enhanceHtml = ['weapon', 'armor', 'respirator'].map((slot) => {
      const def = this.inventory.getItemDef(this.inventory.equipped[slot]);
      const cost = this.inventory.getEnhanceCost(slot);
      if (!def || !cost) return '';
      const haveAlloy = this.inventory.getCount('scrap_alloy');
      const can = inSafe && !cost.max && this.inventory.shards >= cost.shards && haveAlloy >= cost.alloy;
      return `
        <div class="item-card" style="border-left:3px solid ${RARITY_COLORS[def.rarity] || '#70ffe8'}">
          <div class="item-main">
            <div class="item-title">${this._itemBadge(def)} <span class="qty-pill">${slot.toUpperCase()}</span></div>
            <div class="item-sub">${cost.max ? 'Maximum +5 Masterwork Enhancement reached!' : `Next Tier (+${cost.level + 1}): +14% Base Stats`}</div>
            ${!cost.max ? `
              <div class="ing-row">
                <span class="ing-pill ${haveAlloy >= cost.alloy ? 'ok' : 'miss'}">Alloy Scrap: ${haveAlloy}/${cost.alloy}</span>
                <span class="ing-pill ${this.inventory.shards >= cost.shards ? 'ok' : 'miss'}">${cost.shards} Shards</span>
              </div>` : ''}
          </div>
          <div class="item-actions">
            ${cost.max
              ? '<span class="tag-equipped">MAX +5</span>'
              : `<button type="button" class="ui-btn primary" data-action="enhance-slot" data-id="${slot}" ${can ? '' : 'disabled'}>ENHANCE +${cost.level + 1}</button>`}
          </div>
        </div>
      `;
    }).join('');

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
            <div class="item-title">${this._itemBadge(out)} ${rec.qty > 1 ? `<span class="qty-pill">×${rec.qty}</span>` : ''} ${out.slot ? '<span class="qty-pill" style="color:#ffe475">+Random Affix</span>' : ''}</div>
            <div class="item-sub">${out.desc}</div>
            <div class="ing-row">
              ${ingList}
              <span class="ing-pill ${shardOk ? 'ok' : 'miss'}">${rec.shards} Shards</span>
            </div>
          </div>
          <div class="item-actions">
            <button type="button" class="ui-btn primary" data-action="craft" data-id="${rec.id}" ${can ? '' : 'disabled'}>FORGE</button>
          </div>
        </div>
      `;
    }).join('');

    return `
      ${this._renderStatsStrip()}
      ${notice}
      <div class="section-heading">ENHANCE EQUIPPED GEAR (+1 TO +5)</div>
      <div class="card-list">${enhanceHtml}</div>
      <div class="section-heading">FORGE BLUEPRINTS</div>
      <div class="card-list">${rows}</div>
    `;
  }

  _renderShopTab() {
    const inSafe = this.player.terrain.isInSafeZone(this.player.position);
    const notice = inSafe
      ? '<div class="info-banner">Quartermaster Stall — Buy consumables, Alloy Scrap &amp; gear, or sell/salvage loot.</div>'
      : '<div class="warn-banner">Visit Broker Nyla (Sanctuary) or Ranger Vance (Bunker 09) to trade.</div>';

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
            <button type="button" class="ui-btn primary" data-action="buy" data-id="${itemId}" ${can ? '' : 'disabled'}>BUY ${def.buyValue}◈</button>
          </div>
        </div>
      `;
    }).join('');

    const sellable = this.inventory.getAllBagEntries().filter(({ key, qty, def, isInstance }) => {
      if (!def || !def.sellValue || qty <= 0) return false;
      const isEquipped = def.slot && this.inventory.equipped[def.slot] === key;
      if (isInstance && isEquipped) return false;
      return !(isEquipped && qty <= 1);
    });

    const sellHtml = sellable.length === 0
      ? '<p class="empty-msg">No surplus items to sell right now.</p>'
      : sellable.map(({ key, qty, def, isInstance }) => `
          <div class="item-card">
            <div class="item-main">
              <div class="item-title">${this._itemBadge(def)} ${!isInstance ? `<span class="qty-pill">×${qty}</span>` : ''}</div>
              ${def.affix ? `<div class="affix-tag">★ ${def.affix.label}</div>` : ''}
            </div>
            <div class="item-actions" style="display:flex;gap:5px">
              ${def.slot ? `<button type="button" class="ui-btn" data-action="salvage" data-id="${key}">SALVAGE</button>` : ''}
              <button type="button" class="ui-btn" data-action="sell" data-id="${key}" ${inSafe ? '' : 'disabled'}>SELL +${def.sellValue}◈</button>
            </div>
          </div>
        `).join('');

    return `
      ${this._renderStatsStrip()}
      ${notice}
      <div class="section-heading">BUY SUPPLIES &amp; GEAR</div>
      <div class="card-list">${buyHtml}</div>
      <div class="section-heading">SELL OR SALVAGE LOOT</div>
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
      if (st.status === 'completed') actionHtml = '<span class="tag-equipped">COMPLETED</span>';
      else if (ready) actionHtml = `<button type="button" class="ui-btn primary" data-action="turnin-quest" data-id="${q.id}">CLAIM REWARD</button>`;
      else if (st.status === 'available') actionHtml = `<button type="button" class="ui-btn primary" data-action="accept-quest" data-id="${q.id}">ACCEPT</button>`;
      else actionHtml = '<span class="tag-meta">IN PROGRESS</span>';

      return `
        <div class="item-card" style="border-left:3px solid ${st.status === 'completed' ? '#6ef29b' : ready ? '#ffe066' : '#66d9ff'}">
          <div class="item-main">
            <div class="item-title"><strong>${q.title}</strong> <span class="qty-pill">${q.giver}</span></div>
            <div class="item-sub">${q.summary}</div>
            <div style="margin-top:6px">${objs}</div>
            <div class="item-sub" style="margin-top:5px;color:#ffe485">Rewards: +${q.rewards.xp} XP · +${q.rewards.shards}◈ · +${q.rewards.rep || 0} Rep</div>
          </div>
          <div class="item-actions">${actionHtml}</div>
        </div>
      `;
    }).join('');

    const bountyCards = this.progression ? BOUNTIES.map((b) => {
      const st = this.progression.bounties[b.id] || { progress: 0, completions: 0 };
      const ready = st.progress >= b.required;
      return `
        <div class="item-card" style="border-left:3px solid ${ready ? '#ffb84d' : '#7ea89b'}">
          <div class="item-main">
            <div class="item-title"><strong>${b.title}</strong> <span class="qty-pill">Done ×${st.completions}</span></div>
            <div class="item-sub">${b.desc} · <strong>${st.progress} / ${b.required}</strong></div>
            <div class="item-sub" style="color:#ffe485">Repeatable Reward: +${b.rewards.xp} XP · +${b.rewards.shards}◈ · +${b.rewards.rep} Rep</div>
          </div>
          <div class="item-actions">
            ${ready
              ? `<button type="button" class="ui-btn primary" data-action="claim-bounty" data-id="${b.id}">CLAIM</button>`
              : '<span class="tag-meta">ACTIVE</span>'}
          </div>
        </div>
      `;
    }).join('') : '';

    return `
      <div class="section-heading">BASIN STORY CAMPAIGN</div>
      <div class="card-list">${cards}</div>
      <div class="section-heading">REPEATABLE WASTELAND BOUNTIES</div>
      <div class="card-list">${bountyCards}</div>
    `;
  }

  _renderCodexTab() {
    const inSafe = this.player.terrain.isInSafeZone(this.player.position);
    const rankInfo = this.progression?.getFactionRank();
    const rankBanner = rankInfo ? `
      <div class="info-banner">
        <strong>Sanctuary Faction Rank ${rankInfo.current.rank}: ${rankInfo.current.name}</strong>
        (${rankInfo.reputation} Rep${rankInfo.next ? ` · Next: ${rankInfo.next.name} at ${rankInfo.next.minRep} Rep` : ' · MAX RANK!'})
        <div style="margin-top:3px;color:#9ef4ff">Active Perk: ${rankInfo.current.perk}</div>
      </div>
    ` : '';

    const achHtml = this.progression ? ACHIEVEMENTS.map((a) => {
      const st = this.progression.achievements[a.id] || { progress: 0, unlocked: false };
      return `
        <div class="item-card" style="border-left:3px solid ${st.unlocked ? '#ffb84d' : '#4d665f'}">
          <div class="item-main">
            <div class="item-title"><strong>${a.title}</strong> <span class="qty-pill">${st.progress}/${a.required}</span></div>
            <div class="item-sub">${a.desc}</div>
          </div>
          <div class="item-actions">
            ${st.unlocked ? '<span class="tag-equipped">UNLOCKED</span>' : `<span class="tag-meta">+${a.rewardShards}◈</span>`}
          </div>
        </div>
      `;
    }).join('') : '';

    const logsHtml = LORE_LOGS.map((l) => `
      <div class="item-card" style="border-left:3px solid #68fff0">
        <div class="item-main">
          <div class="item-title" style="color:#8cf7eb">${l.title}</div>
          <div class="item-sub" style="margin-top:4px;line-height:1.45">${l.body}</div>
        </div>
      </div>
    `).join('');

    return `
      ${rankBanner}
      <div class="info-banner" style="display:flex;justify-content:space-between;align-items:center;gap:12px;flex-wrap:wrap">
        <span>Chelation Bay — Free full HP recovery &amp; Isotope flush inside Aegis Sanctuary or Bunker 09.</span>
        <button type="button" class="ui-btn primary" data-action="medic-heal" ${inSafe ? '' : 'disabled'}>FULL HEAL &amp; PURGE</button>
      </div>
      <div class="section-heading">ACHIEVEMENTS</div>
      <div class="card-list">${achHtml}</div>
      <div class="section-heading">ARCHIVED BASIN LORE LOGS</div>
      <div class="card-list">${logsHtml}</div>
    `;
  }

  _renderSaveTab() {
    const savedStr = this.saveSystem.lastSavedAt
      ? new Date(this.saveSystem.lastSavedAt).toLocaleTimeString()
      : 'Not saved yet';
    const resetLabel = this.confirmReset ? 'CONFIRM RESET?' : 'RESET CHARACTER';
    return `
      <div class="info-banner">Auto-save runs every 15s and after crafting/trading/quests. Last saved: <strong>${savedStr}</strong></div>
      <div class="save-actions">
        <button type="button" class="ui-btn primary" data-action="save-now">SAVE NOW</button>
        <button type="button" class="ui-btn" data-action="recall-home">TELEPORT TO LOBBY</button>
        <button type="button" class="ui-btn" data-action="export-save">EXPORT JSON</button>
        <button type="button" class="ui-btn" data-action="import-save">IMPORT JSON</button>
        <button type="button" class="ui-btn danger" data-action="reset-save">${resetLabel}</button>
      </div>
      <textarea id="save-json-box" class="save-textarea" placeholder="Click EXPORT JSON to back up your character, or paste JSON here and click IMPORT JSON..."></textarea>
    `;
  }

  _renderGfxSegRow(label, desc, key, type, currentVal, options) {
    const pills = options.map(([val, text]) => {
      const isActive = type === 'num'
        ? Math.abs(Number(currentVal) - Number(val)) < 0.01
        : String(currentVal) === String(val);
      return `<button type="button" class="gfx-seg-btn ${isActive ? 'active' : ''}" data-gfx-opt="${key}" data-gfx-type="${type}" data-gfx-value="${val}">${text}</button>`;
    }).join('');
    return `
      <div class="gfx-row">
        <div class="gfx-meta">
          <div class="gfx-label">${label}</div>
          <div class="gfx-sub">${desc}</div>
        </div>
        <div class="gfx-seg">${pills}</div>
      </div>
    `;
  }

  _renderGfxRangeRow(label, desc, key, currentVal, min, max, step, disabled = false) {
    return `
      <div class="gfx-row ${disabled ? 'gfx-disabled' : ''}">
        <div class="gfx-meta">
          <div class="gfx-label">${label}</div>
          <div class="gfx-sub">${desc}</div>
        </div>
        <div class="gfx-slider-wrap">
          <input type="range" class="gfx-range" data-gfx-range="${key}" min="${min}" max="${max}" step="${step}" value="${currentVal}" ${disabled ? 'disabled' : ''} />
          <span class="gfx-val" data-gfx-val="${key}">${this._formatGfxRangeValue(key, currentVal)}</span>
        </div>
      </div>
    `;
  }

  _renderGraphicsTab() {
    if (!this.graphicsSettings) {
      return '<div class="warn-banner">Graphics settings controller is unavailable.</div>';
    }
    const s = this.graphicsSettings.state;
    const hwLabel = this.graphicsSettings.isSoftwareGpu
      ? 'Software Renderer (LOW recommended)'
      : this.graphicsSettings.isMobile
        ? 'Mobile / Touch GPU (MEDIUM recommended)'
        : 'Desktop WebGL GPU (HIGH / ULTRA recommended)';

    const presets = [
      ['low', 'LOW', 'Max FPS'],
      ['medium', 'MEDIUM', 'Balanced'],
      ['high', 'HIGH', 'Bloom + IBL'],
      ['ultra', 'ULTRA', 'Full Detail'],
    ];

    const presetHtml = presets.map(([id, title, sub]) => `
      <button type="button" class="gfx-preset-btn ${s.preset === id ? 'active' : ''}" data-gfx-preset="${id}">
        <span class="gfx-preset-title">${title}</span>
        <span class="gfx-preset-sub">${sub}</span>
      </button>
    `).join('');

    return `
      <div class="info-banner" style="display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap">
        <span>Profile: <strong id="gfx-preset-badge">${this.graphicsSettings.getPresetLabel()}</strong> · ${hwLabel}</span>
        <button type="button" class="ui-btn" data-action="gfx-reset">RESET DEFAULTS</button>
      </div>

      <div class="section-heading">QUALITY PRESET</div>
      <div class="gfx-preset-grid">${presetHtml}</div>

      <div class="section-heading">RENDERING &amp; LIGHTING</div>
      <div class="gfx-list">
        ${this._renderGfxSegRow('Render Resolution', 'Internal pixel ratio scaling (lower boosts framerate).', 'renderScale', 'num', s.renderScale, [
          [0.75, '0.75×'], [1.0, '1.0×'], [1.25, '1.25×'], [1.5, '1.5×'], [2.0, 'Native'],
        ])}
        ${this._renderGfxSegRow('Shadow Quality', 'Directional sunlight shadow map resolution.', 'shadows', 'str', s.shadows, [
          ['off', 'Off'], ['low', 'Low'], ['med', 'Med'], ['high', 'High'],
        ])}
        ${this._renderGfxSegRow('HDR Bloom & Grade', 'Post-processing glow, fallout tint, and vignette.', 'bloom', 'bool', s.bloom, [
          [false, 'Off'], [true, 'On'],
        ])}
        ${this._renderGfxRangeRow('Bloom Intensity', 'Strength of glowing crystals, reactor beams, and abilities.', 'bloomStrength', s.bloomStrength, 0.1, 1.4, 0.05, !s.bloom)}
        ${this._renderGfxSegRow('Reflections & IBL', 'Procedural twilight environment map and rim fill light.', 'ibl', 'bool', s.ibl, [
          [false, 'Off'], [true, 'On'],
        ])}
      </div>

      <div class="section-heading">WORLD DETAIL &amp; EFFECTS</div>
      <div class="gfx-list">
        ${this._renderGfxSegRow('Wasteland Foliage', 'Instanced fallout grass tufts and ground rubble scatter.', 'foliage', 'str', s.foliage, [
          ['off', 'Off'], ['half', 'Half'], ['full', 'Full'],
        ])}
        ${this._renderGfxSegRow('Particle VFX', 'Combat sparks, ash storm embers, trails, and explosions.', 'particles', 'str', s.particles, [
          ['off', 'Off'], ['low', 'Low'], ['med', 'Med'], ['full', 'Full'],
        ])}
        ${this._renderGfxSegRow('Atmosphere Shaders', 'Safe shields, radiation aurora, and rising fallout spores.', 'atmosphereShaders', 'bool', s.atmosphereShaders, [
          [false, 'Off'], [true, 'On'],
        ])}
        ${this._renderGfxSegRow('Camera Shake', 'Screen impact shake on finishers, blasts, and boss slams.', 'cameraShake', 'bool', s.cameraShake, [
          [false, 'Off'], [true, 'On'],
        ])}
      </div>

      <div class="section-heading">DISPLAY &amp; CAMERA</div>
      <div class="gfx-list">
        ${this._renderGfxRangeRow('Field of View (FOV)', 'Wider FOV reveals more of the radioactive basin.', 'fov', s.fov, 48, 78, 1)}
        ${this._renderGfxRangeRow('Brightness / Exposure', 'Tone-mapping exposure multiplier.', 'exposure', s.exposure, 0.75, 1.55, 0.02)}
        ${this._renderGfxSegRow('Show FPS Counter', 'Displays live framerate readout under the minimap.', 'showFps', 'bool', s.showFps, [
          [false, 'Off'], [true, 'On'],
        ])}
      </div>
    `;
  }

  render() {
    const availPts = this.progression ? this.progression.getAvailableTalentPoints() : 0;
    const tabs = [
      ['bag', 'BAG & GEAR'],
      ['skills', availPts > 0 ? `SKILLS (${availPts})` : 'SKILLS'],
      ['quests', 'QUESTS'],
      ['craft', 'FORGE'],
      ['shop', 'SHOP'],
      ['codex', 'CODEX & MED'],
      ['graphics', 'GRAPHICS'],
      ['save', 'SAVE'],
    ];

    this.tabsEl.innerHTML = tabs.map(([id, label]) => `
      <button type="button" class="tab-btn ${this.activeTab === id ? 'active' : ''}" data-tab="${id}">${label}</button>
    `).join('');

    if (this.npcContext) {
      this.titleEl.textContent = `${this.npcContext.name} — ${this.npcContext.title}`;
      this.subtitleEl.textContent = `"${this.npcContext.greeting}"`;
    } else if (this.activeTab === 'graphics') {
      this.titleEl.textContent = 'GRAPHICS & DISPLAY SETTINGS';
      this.subtitleEl.textContent = 'Changes apply live and save automatically (Hotkeys: G / O / 0).';
    } else if (this.activeTab === 'skills') {
      this.titleEl.textContent = 'CLASS & TALENT TREE';
      this.subtitleEl.textContent = 'Switch combat classes freely and spend Talent Points (Hotkey: K).';
    } else {
      this.titleEl.textContent = 'ASHLINE FIELD TERMINAL';
      this.subtitleEl.textContent = 'Gear, Skills, Quests, Bounties, Forge Enhancement, Codex, and Settings.';
    }

    let content = '';
    if (this.activeTab === 'bag') content = this._renderBagTab();
    else if (this.activeTab === 'skills') content = this._renderSkillsTab();
    else if (this.activeTab === 'craft') content = this._renderCraftTab();
    else if (this.activeTab === 'shop') content = this._renderShopTab();
    else if (this.activeTab === 'quests') content = this._renderQuestsTab();
    else if (this.activeTab === 'codex' || this.activeTab === 'medic') content = this._renderCodexTab();
    else if (this.activeTab === 'graphics') content = this._renderGraphicsTab();
    else content = this._renderSaveTab();

    const toast = this.statusNote ? `<div class="status-toast">${this.statusNote}</div>` : '';
    this.bodyEl.innerHTML = toast + content;

    if (this.activeTab === 'save') {
      const ta = document.getElementById('save-json-box');
      if (ta && this.saveDraftJson) ta.value = this.saveDraftJson;
    }
  }
}
