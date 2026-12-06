import { CLASSES, WEAPON_STYLES, SUIT_PRESETS, DIFFICULTIES } from '../data/GameData.js';

export class MainMenuUi {
  constructor(player, inventory, quests, progression, saveSystem, sound, hud, modalUi, activityFeed, terrain) {
    this.player = player;
    this.inventory = inventory;
    this.quests = quests;
    this.progression = progression;
    this.saveSystem = saveSystem;
    this.sound = sound;
    this.hud = hud;
    this.modalUi = modalUi;
    this.activityFeed = activityFeed;
    this.terrain = terrain;

    this.overlay = document.getElementById('main-menu-overlay');
    this.panel = document.getElementById('main-menu-content');
    this.hudEl = document.getElementById('hud');

    this.isOpen = true;
    this.view = 'home'; // 'home' | 'create'
    this.draft = {
      name: progression?.characterName || 'Runner-01',
      classId: progression?.classId || 'vanguard',
      weaponStyle: progression?.weaponStyle || 'greatsword',
      suitPreset: progression?.suitPreset || 'ranger',
      difficulty: progression?.difficulty || 'normal',
    };

    this._bindEvents();
    this.open('home');
  }

  _bindEvents() {
    this.panel?.addEventListener('input', (e) => {
      if (e.target?.id === 'cc-name') {
        this.draft.name = e.target.value.slice(0, 18);
      }
    });

    this.panel?.addEventListener('click', (e) => {
      const targetEl = e.target?.nodeType === 3 ? e.target.parentElement : e.target;
      const btn = targetEl?.closest?.('[data-mm]');
      if (!btn) return;
      const act = btn.dataset.mm;
      const val = btn.dataset.val;
      this.sound?.unlock();

      if (act === 'continue') {
        this._enterContinue();
      } else if (act === 'open-create') {
        this.view = 'create';
        this.sound?.playNpcGreet();
        this.render();
      } else if (act === 'back-home') {
        this.view = 'home';
        this.render();
      } else if (act === 'open-settings') {
        this.modalUi?.open('graphics');
      } else if (act === 'pick-class' && CLASSES[val]) {
        this.draft.classId = val;
        this.sound?.playCraft();
        this.render();
      } else if (act === 'pick-weapon' && WEAPON_STYLES[val]) {
        this.draft.weaponStyle = val;
        this.sound?.playCraft();
        this.render();
      } else if (act === 'pick-suit') {
        this.draft.suitPreset = val;
        this.progression?.setSuitPreset(val);
        this.render();
      } else if (act === 'pick-diff' && DIFFICULTIES[val]) {
        this.draft.difficulty = val;
        this.render();
      } else if (act === 'start-new') {
        this._startNewCharacter();
      }
    });
  }

  open(view = 'home') {
    this.isOpen = true;
    this.view = view;
    this.player?.setUiModalOpen(true);
    this.overlay?.classList.add('open');
    if (this.hudEl) this.hudEl.style.visibility = 'hidden';
    this.render();
  }

  close() {
    this.isOpen = false;
    this.overlay?.classList.remove('open');
    if (this.hudEl) this.hudEl.style.visibility = 'visible';
    this.player?.setUiModalOpen(Boolean(this.modalUi?.isOpen));
  }

  _enterContinue() {
    this.saveSystem.load();
    this.terrain?.syncWaypoints(this.progression.discoveredWaypoints);
    this.player.syncStatsAndVisuals();
    this.player.syncSkiffVisuals?.();
    this.hud.updateQuestTracker(this.quests);
    this.sound?.playLevelUp();
    this.close();
    this.hud.showZoneBanner(
      `WELCOME BACK, ${this.progression.characterName.toUpperCase()}`,
      'Isotope Basin v4.0 · Explore Rifts, World Events, Day/Night & Garage!',
      '#68fff0',
    );
    this.activityFeed?.push('WORLD', `${this.progression.characterName} connected to Aegis Sanctuary.`, '#68fff0');
  }

  _startNewCharacter() {
    const cleanName = (this.draft.name || '').trim().slice(0, 18) || 'Runner-01';
    this.saveSystem.clearSave();

    // Reset fresh character progression, inventory, quests, and player position cleanly
    this.player.dungeonSystem?.abandonRift(this.player);
    this.player.level = 1;
    this.player.xp = 0;
    this.player.xpToNext = 100;
    this.player.radiation = 0;
    this.player.isDead = false;
    this.player.dismount();
    this.player.position.set(0, this.terrain.getHeight(0, 10), 10);
    this.player.facingYaw = Math.PI;

    // Reset inventory to fresh starter loadout + starter Lead-Core Onyx gem
    this.inventory.shards = 65;
    this.inventory.bag = {
      bio_suture: 3,
      chelation_tonic: 2,
      scrap_alloy: 3,
      scrap_cleaver: 1,
      drifter_coat: 1,
      cloth_filter: 1,
    };
    this.inventory.equipped = {
      weapon: 'scrap_cleaver',
      armor: 'drifter_coat',
      respirator: 'cloth_filter',
    };
    this.inventory.baseEnhancements = {};
    this.inventory.gearInstances = {};
    this.inventory.gems = { gem_onyx: 1 };
    this.inventory.socketedGems = { weapon: null, armor: null, respirator: null };
    this.inventory.refreshBlackMarket(true);

    // Apply character creator choices
    this.progression.characterName = cleanName;
    this.progression.classId = this.draft.classId;
    this.progression.weaponStyle = this.draft.weaponStyle;
    this.progression.suitPreset = this.draft.suitPreset;
    this.progression.difficulty = this.draft.difficulty;
    this.progression.activeTitleId = 't_drifter';
    this.progression.riftsCleared = 0;
    this.progression.riftClearsById = {};
    this.progression.skiffTier = 1;
    this.progression.skiffSkin = 'standard';
    this.progression.unlockedSkins = new Set(['standard']);
    this.progression.droneTier = 1;
    this.progression.droneMode = 'laser';
    this.progression.reputation = 0;
    this.progression.resetTalents();
    this.progression.discoveredWaypoints = new Set(['wp_sanctuary']);

    // Reset story quests cleanly
    for (const qId of Object.keys(this.quests.state)) {
      const isFirst = qId === 'q_recon';
      const st = this.quests.state[qId];
      st.status = isFirst ? 'active' : 'locked';
      for (const k of Object.keys(st.progress)) st.progress[k] = 0;
    }

    this.terrain?.syncWaypoints(this.progression.discoveredWaypoints);
    this.player.syncStatsAndVisuals();
    this.player.hp = this.player.maxHp;
    this.player.syncSkiffVisuals?.();
    this.hud.updateQuestTracker(this.quests);
    this.saveSystem.save();

    this.sound?.playLevelUp();
    this.close();
    const diffDef = this.progression.getDifficultyDef();
    this.hud.showZoneBanner(
      `${cleanName.toUpperCase()} DEPLOYED`,
      `${this.progression.getClassDef().name} · ${this.progression.getWeaponStyleDef().name} · ${diffDef.name}`,
      '#9eff57',
    );
    this.activityFeed?.push('WORLD', `${cleanName} deployed into Aegis Sanctuary (${diffDef.name})!`, '#9eff57');
  }

  render() {
    if (!this.panel) return;
    const summary = this.saveSystem.peekSummary();
    const hasSave = Boolean(summary);

    if (this.view === 'home') {
      const classLabel = summary ? (CLASSES[summary.classId]?.name || 'Vanguard') : '';
      const continueBtn = hasSave
        ? `
          <button type="button" class="mm-btn mm-primary" data-mm="continue">
            <span class="mm-btn-title">▶ CONTINUE EXPEDITION</span>
            <span class="mm-btn-sub">${summary.name} · LV.${summary.level} ${classLabel} · ${summary.shards}◈</span>
          </button>
        `
        : '';

      this.panel.innerHTML = `
        <div class="mm-badge">☢ SINGLE-PLAYER RADIOACTIVE ACTION MMORPG · v4.0</div>
        <h1 class="mm-title">ASHLINE</h1>
        <div class="mm-subtitle">ISOTOPE BASIN · MELTDOWN EDITION</div>
        <p class="mm-tagline">
          540×540 Open Radioactive World · 3 Raid Rifts · 6 AI Runners · Day/Night &amp; Acid Rain ·
          3 Weapon Styles · Isotope Gems · Hover-Skiff &amp; BIT-07 Garage
        </p>
        <div class="mm-actions">
          ${continueBtn}
          <button type="button" class="mm-btn ${hasSave ? '' : 'mm-primary'}" data-mm="open-create">
            <span class="mm-btn-title">✦ NEW CHARACTER</span>
            <span class="mm-btn-sub">Choose Name, Class, Weapon Style, Suit &amp; Difficulty</span>
          </button>
          <button type="button" class="mm-btn" data-mm="open-settings">
            <span class="mm-btn-title">⚙ GRAPHICS &amp; AUDIO SETTINGS</span>
            <span class="mm-btn-sub">Presets, Bloom, Shadows, FOV &amp; Volume</span>
          </button>
        </div>
        <div class="mm-footer">Live 3D Meltdown Reactor Orbit · Auto-Save Enabled · Works on Desktop &amp; Touch</div>
      `;
      return;
    }

    // Character Creator View
    const classBtns = Object.values(CLASSES).map((c) => `
      <button type="button" class="cc-card ${this.draft.classId === c.id ? 'active' : ''}" data-mm="pick-class" data-val="${c.id}" style="border-color:${this.draft.classId === c.id ? c.color : 'rgba(130,210,165,0.28)'}">
        <div class="cc-card-title" style="color:${c.color}">${c.name}</div>
        <div class="cc-card-sub">${c.role}</div>
      </button>
    `).join('');

    const weaponBtns = Object.values(WEAPON_STYLES).map((w) => `
      <button type="button" class="cc-card ${this.draft.weaponStyle === w.id ? 'active' : ''}" data-mm="pick-weapon" data-val="${w.id}" style="border-color:${this.draft.weaponStyle === w.id ? w.color : 'rgba(130,210,165,0.28)'}">
        <div class="cc-card-title" style="color:${w.color}">${w.name}</div>
        <div class="cc-card-sub">${w.tagline}</div>
      </button>
    `).join('');

    const suitBtns = SUIT_PRESETS.map((s) => {
      const hex = `#${s.visor.toString(16).padStart(6, '0')}`;
      const coatHex = `#${s.coat.toString(16).padStart(6, '0')}`;
      return `
        <button type="button" class="cc-swatch ${this.draft.suitPreset === s.id ? 'active' : ''}" data-mm="pick-suit" data-val="${s.id}" title="${s.name}">
          <span class="cc-dot" style="background:linear-gradient(135deg, ${coatHex} 45%, ${hex} 55%)"></span>
          <span>${s.name.split(' ')[0]}</span>
        </button>
      `;
    }).join('');

    const diffBtns = Object.values(DIFFICULTIES).map((d) => `
      <button type="button" class="cc-card ${this.draft.difficulty === d.id ? 'active' : ''}" data-mm="pick-diff" data-val="${d.id}">
        <div class="cc-card-title" style="color:${d.id === 'hardcore' ? '#ff8a66' : '#8eff9e'}">${d.name}</div>
        <div class="cc-card-sub">${d.desc}</div>
      </button>
    `).join('');

    this.panel.innerHTML = `
      <div class="mm-badge">CHARACTER CREATOR</div>
      <div class="cc-field">
        <label for="cc-name">RUNNER CALLSIGN</label>
        <input id="cc-name" type="text" maxlength="18" value="${this.draft.name.replace(/"/g, '&quot;')}" placeholder="Enter your name..." />
      </div>
      <div class="cc-label">COMBAT CLASS</div>
      <div class="cc-grid-3">${classBtns}</div>
      <div class="cc-label">WEAPON STYLE (SWITCHABLE ANYTIME IN BAG)</div>
      <div class="cc-grid-3">${weaponBtns}</div>
      <div class="cc-label">HAZMAT SUIT &amp; VISOR FINISH</div>
      <div class="cc-swatch-row">${suitBtns}</div>
      <div class="cc-label">DIFFICULTY MODE</div>
      <div class="cc-grid-2">${diffBtns}</div>
      <div class="cc-bottom-row">
        <button type="button" class="mm-btn" data-mm="back-home" style="flex:0 0 auto;padding:10px 16px">← BACK</button>
        <button type="button" class="mm-btn mm-primary" data-mm="start-new" style="flex:1;padding:11px 18px">
          <span class="mm-btn-title">☢ ENTER THE ISOTOPE BASIN</span>
        </button>
      </div>
    `;
  }
}
