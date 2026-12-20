import * as THREE from 'three';

export class Hud {
  constructor(camera) {
    this.camera = camera;

    this.hpFill = document.getElementById('hp-fill');
    this.hpText = document.getElementById('hp-text');
    this.radFill = document.getElementById('rad-fill');
    this.radText = document.getElementById('rad-text');
    this.radStatus = document.getElementById('rad-status');
    this.radVignette = document.getElementById('rad-vignette');
    this.geigerLed = document.getElementById('geiger-led');

    this.levelBadge = document.getElementById('level-badge');
    this.classBadge = document.getElementById('class-badge');
    this.zoneBadge = document.getElementById('zone-badge');
    this.shardsText = document.getElementById('shards-text');
    this.playerNameTitle = document.getElementById('player-name-title');
    this.powerBadge = document.getElementById('power-badge');
    this.weaponStyleBadge = document.getElementById('weapon-style-badge');
    this.xpFill = document.getElementById('xp-fill');
    this.xpText = document.getElementById('xp-text');
    this.comboPill = document.getElementById('combo-pill');
    this.stormPill = document.getElementById('storm-pill');
    this.eventPill = document.getElementById('event-pill');
    this.timePill = document.getElementById('time-pill');
    this.riftPill = document.getElementById('rift-pill');
    this.counterPill = document.getElementById('counter-pill');

    this.questTracker = document.getElementById('quest-tracker');
    this.questTrackerBody = document.getElementById('quest-tracker-body');
    this.questToggleBtn = document.getElementById('quest-collapse-btn');
    this.questCollapsed = window.innerWidth <= 920 || window.innerHeight <= 520;

    this.interactBox = document.getElementById('interact-box');
    this.interactLabel = document.getElementById('interact-label');
    this.harvestFill = document.getElementById('harvest-fill');
    this.harvestTrack = document.getElementById('harvest-track');

    this.enemyBar = document.getElementById('enemy-bar');
    this.enemyName = document.getElementById('enemy-name');
    this.enemyFill = document.getElementById('enemy-fill');

    this.bossBar = document.getElementById('boss-bar');
    this.bossName = document.getElementById('boss-name');
    this.bossFill = document.getElementById('boss-fill');
    this.bossHpText = document.getElementById('boss-hp-text');

    this.zoneBanner = document.getElementById('zone-banner');
    this.zoneBannerTitle = document.getElementById('zone-banner-title');
    this.zoneBannerSub = document.getElementById('zone-banner-sub');

    this.deathBanner = document.getElementById('death-banner');
    this.hudRoot = document.getElementById('hud');
    this.npcLabelLayer = document.getElementById('npc-labels');

    // Action Bar skill slots & cooldown overlays
    this.skillSlots = {
      dash: {
        el: document.getElementById('slot-dash'),
        cdEl: document.getElementById('cd-dash'),
        maskEl: document.getElementById('mask-dash'),
      },
      nova: {
        el: document.getElementById('slot-nova'),
        cdEl: document.getElementById('cd-nova'),
        maskEl: document.getElementById('mask-nova'),
      },
      railgun: {
        el: document.getElementById('slot-rail'),
        cdEl: document.getElementById('cd-rail'),
        maskEl: document.getElementById('mask-rail'),
      },
      overdrive: {
        el: document.getElementById('slot-shield'),
        cdEl: document.getElementById('cd-shield'),
        maskEl: document.getElementById('mask-shield'),
      },
    };
    this.slotSutureQty = document.getElementById('slot-suture-qty');
    this.slotTonicQty = document.getElementById('slot-tonic-qty');
    this.slotMountEl = document.getElementById('slot-mount');
    this.talentDot = document.getElementById('talent-dot');
    this.attrDot = document.getElementById('attr-dot');
    this.buffsRow = document.getElementById('buffs-row');

    this.floatingTexts = [];
    this.npcLabelEls = new Map();
    this.zoneBannerTimer = 0;
    this._lastRadGlow = -1;
    this.tmpProj = new THREE.Vector3();

    this._syncQuestCollapse();
    this.questToggleBtn?.addEventListener('click', (e) => {
      e.stopPropagation();
      this.questCollapsed = !this.questCollapsed;
      this._syncQuestCollapse();
    });
  }

  _syncQuestCollapse() {
    if (this.questTrackerBody) {
      this.questTrackerBody.style.display = this.questCollapsed ? 'none' : 'block';
    }
    if (this.questToggleBtn) {
      this.questToggleBtn.textContent = this.questCollapsed ? '+' : '−';
    }
  }

  showZoneBanner(title, subtitle, color = '#7effe8') {
    if (!this.zoneBanner) return;
    this.zoneBannerTitle.textContent = title;
    this.zoneBannerTitle.style.color = color;
    this.zoneBannerSub.textContent = subtitle || '';
    this.zoneBanner.classList.add('visible');
    this.zoneBannerTimer = 3.1;
  }

  updateVitals(player, inventory, zone, radRate, progression = null, worldEvents = null, skyBackdrop = null, dungeonSystem = null) {
    const hpPct = Math.max(0, Math.min(100, (player.hp / player.maxHp) * 100));
    this.hpFill.style.width = `${hpPct}%`;
    this.hpText.textContent = `${Math.ceil(player.hp)} / ${player.maxHp}`;

    const radPct = Math.max(0, Math.min(100, player.radiation));
    this.radFill.style.width = `${radPct}%`;
    const mSv = radRate > 0.05 ? ` (+${radRate.toFixed(1)}/s)` : '';
    this.radText.textContent = `${Math.round(radPct)}%${mSv}`;

    if (this.geigerLed) {
      this.geigerLed.className = radPct >= 80 ? 'geiger-led danger' : radRate > 4 ? 'geiger-led hot' : radPct >= 35 ? 'geiger-led charged' : 'geiger-led';
    }

    if (zone?.safe) {
      this.radStatus.textContent = 'Safe Shield · Auto-Heal & Purge';
      this.radStatus.className = 'safe';
    } else if (radPct >= 85) {
      this.radStatus.textContent = '☢ CRITICAL FALLOUT! Flush Now!';
      this.radStatus.className = 'danger';
    } else if (radPct >= 35) {
      this.radStatus.textContent = '⚡ RAD-OVERCHARGE ACTIVE (+Skill Power)';
      this.radStatus.className = 'overcharge';
    } else if (radRate > 5) {
      this.radStatus.textContent = '☢ High Fallout Exposure';
      this.radStatus.className = 'warn';
    } else {
      this.radStatus.textContent = 'Ambient Wasteland Radiation';
      this.radStatus.className = '';
    }

    const stormBoost = worldEvents?.stormActive && !zone?.safe ? 0.14 : 0;
    const radGlow = radPct > 30 ? Math.min(0.45, ((radPct - 30) / 70) * 0.36 + stormBoost) : stormBoost;
    const quantizedGlow = Math.round(radGlow * 25) / 25;
    if (quantizedGlow !== this._lastRadGlow) {
      this._lastRadGlow = quantizedGlow;
      this.radVignette.style.boxShadow = `inset 0 0 110px rgba(155, 255, 50, ${quantizedGlow.toFixed(2)})`;
    }

    this.levelBadge.textContent = `LV.${player.level}`;
    if (this.classBadge && progression) {
      const cDef = progression.getClassDef();
      this.classBadge.textContent = cDef.name.split(' ').pop().toUpperCase();
      this.classBadge.style.color = cDef.color;
    }
    if (this.playerNameTitle && progression) {
      const title = progression.getActiveTitle();
      this.playerNameTitle.textContent = `${progression.characterName} · «${title.name}»`;
    }
    if (this.powerBadge && inventory) {
      const ps = inventory.getPowerScore(player.level, player.stats, progression);
      this.powerBadge.textContent = `⚡ PS ${ps}`;
    }
    if (this.weaponStyleBadge && progression) {
      const ws = progression.getWeaponStyleDef();
      const short = ws.id === 'greatsword' ? 'GS' : ws.id === 'twin_blades' ? 'TWIN' : 'RIFLE';
      this.weaponStyleBadge.textContent = short;
      this.weaponStyleBadge.style.color = ws.color;
    }
    this.zoneBadge.textContent = dungeonSystem?.isInRift
      ? 'RAID RIFT'
      : zone?.safe ? `${zone.name.split(' ')[0]} SAFE` : (zone?.name || 'FALLOUT WASTES');
    this.zoneBadge.className = zone?.safe ? 'zone-pill safe' : 'zone-pill';
    this.shardsText.textContent = `${inventory.shards} ◈`;

    const xpPct = Math.max(0, Math.min(100, (player.xp / player.xpToNext) * 100));
    this.xpFill.style.width = `${xpPct}%`;
    this.xpText.textContent = `LV.${player.level} · XP ${player.xp} / ${player.xpToNext}`;

    // Talent & Attribute point indicator badges
    if (this.talentDot && progression) {
      const avail = progression.getAvailableTalentPoints();
      this.talentDot.style.display = avail > 0 ? 'inline-block' : 'none';
      this.talentDot.textContent = String(avail);
    }
    if (this.attrDot && progression) {
      const availAttr = progression.getAvailableAttrPoints?.() || 0;
      this.attrDot.style.display = availAttr > 0 ? 'inline-block' : 'none';
      this.attrDot.textContent = String(availAttr);
    }

    // Active Timed Buffs countdown pills
    if (this.buffsRow && inventory?.getActiveBuffList) {
      const buffs = inventory.getActiveBuffList();
      const keyStr = buffs.map((b) => `${b.id}:${Math.ceil(b.remaining)}`).join('|');
      if (this._lastBuffKey !== keyStr) {
        this._lastBuffKey = keyStr;
        if (buffs.length === 0) {
          this.buffsRow.style.display = 'none';
          this.buffsRow.innerHTML = '';
        } else {
          this.buffsRow.style.display = 'flex';
          this.buffsRow.innerHTML = buffs
            .map(
              (b) =>
                `<div class="buff-pill" style="border-color:${b.color};color:${b.color}">${b.icon} ${b.name.split('(')[1]?.replace(')', '') || b.name} <span>${Math.ceil(b.remaining)}s</span></div>`,
            )
            .join('');
        }
      }
    }

    // Day/Night + Acid Rain Time Pill
    if (this.timePill && skyBackdrop) {
      const phase = skyBackdrop.getTimePhase();
      const icon = phase.isNight ? '☾' : '☀';
      const weatherSuffix = skyBackdrop.weatherMode === 'acid_rain'
        ? ' · ☢ ACID RAIN'
        : skyBackdrop.weatherMode === 'fallout_storm'
          ? ' · ☢ STORM'
          : '';
      this.timePill.style.display = 'inline-flex';
      this.timePill.textContent = `${icon} ${phase.name}${weatherSuffix}`;
      this.timePill.classList.toggle('night', Boolean(phase.isNight));
    }

    // Active Raid Rift Wave Pill
    if (this.riftPill) {
      const rs = dungeonSystem?.getRiftStatus?.();
      if (rs) {
        this.riftPill.style.display = 'inline-flex';
        this.riftPill.textContent = rs.cleared
          ? `★ ${rs.name.split(':')[0]} CLEARED! Returning...`
          : `◆ ${rs.name.split(':')[0]} · WAVE ${rs.wave}/${rs.totalWaves} · ${rs.remaining} LEFT`;
      } else {
        this.riftPill.style.display = 'none';
      }
    }

    // Perfect-Dodge Counter Crit Ready Indicator
    if (this.counterPill) {
      if (player.counterCritReady) {
        this.counterPill.style.display = 'inline-flex';
        this.counterPill.textContent = '⚡ COUNTER CRIT READY (2.2×)!';
      } else {
        this.counterPill.style.display = 'none';
      }
    }

    // Kill-streak combo badge
    if (this.comboPill && progression) {
      if (progression.killStreak >= 2) {
        const bonusPct = Math.round((progression.getComboXpMultiplier() - 1) * 100);
        this.comboPill.style.display = 'inline-flex';
        this.comboPill.textContent = `🔥 ${progression.killStreak}× STREAK (+${bonusPct}% XP)`;
      } else {
        this.comboPill.style.display = 'none';
      }
    }

    // Fallout Storm / Acid Rain pill
    if (this.stormPill && worldEvents) {
      if (worldEvents.stormActive) {
        const isHeavy = worldEvents.weather === 'fallout_storm';
        this.stormPill.style.display = 'inline-flex';
        this.stormPill.textContent = isHeavy
          ? `☢ FALLOUT STORM · +50% XP/◈ (${Math.ceil(worldEvents.stormTimer)}s)`
          : `☢ ACID RAIN · +35% XP/◈ (${Math.ceil(worldEvents.stormTimer)}s)`;
      } else {
        this.stormPill.style.display = 'none';
      }
    }

    // Active Live World Event pill
    if (this.eventPill && worldEvents) {
      const ev = worldEvents.getActiveEventSummary(player.position);
      if (ev && !dungeonSystem?.isInRift) {
        this.eventPill.style.display = 'inline-flex';
        this.eventPill.textContent = `★ ${ev.name} · ${ev.remaining}/${ev.total} Left · ${ev.dist}m (${ev.timeLeft}s)`;
      } else {
        this.eventPill.style.display = 'none';
      }
    }

    // Live 4-Ability Cooldown Sweeps, Timers & Overcharge Glow
    const overcharged = player.radiation >= 35;
    for (const [key, slot] of Object.entries(this.skillSlots)) {
      const ab = player.abilities?.[key];
      if (!slot.el || !ab) continue;
      const onCd = ab.cd > 0.05;
      const maxCd = Math.max(0.5, ab.baseCd * (1 - (player.stats.cdr || 0)));
      const pct = onCd ? Math.min(100, (ab.cd / maxCd) * 100) : 0;

      slot.el.classList.toggle('on-cd', onCd);
      slot.el.classList.toggle('overcharged', !onCd && overcharged && key !== 'overdrive');
      slot.el.classList.toggle('active-buff', key === 'overdrive' && player.overdriveTimer > 0);
      if (slot.maskEl) slot.maskEl.style.height = `${pct}%`;
      if (slot.cdEl) slot.cdEl.textContent = onCd ? `${ab.cd.toFixed(1)}` : '';
    }

    if (this.slotSutureQty) this.slotSutureQty.textContent = `${inventory.getCount('bio_suture')}`;
    if (this.slotTonicQty) this.slotTonicQty.textContent = `${inventory.getCount('chelation_tonic')}`;
    if (this.slotMountEl) this.slotMountEl.classList.toggle('active-buff', Boolean(player.isMounted));
  }

  updateQuestTracker(quests) {
    if (!this.questTrackerBody) return;
    const primary = quests.getPrimaryTrackedQuest();
    if (!primary) {
      this.questTrackerBody.innerHTML = '<div class="qt-obj done">All basin story quests complete!</div><div class="qt-ready">Hunt World Events &amp; Raid Rifts!</div>';
      return;
    }
    const { def, state, ready } = primary;
    const lines = def.objectives.map((o) => {
      const cur = state.progress[o.id] || 0;
      const done = cur >= o.required;
      return `<div class="qt-obj ${done ? 'done' : ''}">▸ ${o.label} (${cur}/${o.required})</div>`;
    }).join('');
    const footer = ready
      ? '<div class="qt-ready">★ Ready! Claim in Quests (L)</div>'
      : state.status === 'available'
        ? '<div class="qt-ready">! Accept from Commander Sera</div>'
        : '';
    this.questTrackerBody.innerHTML = `<div class="qt-sub-title">${def.title}</div>${lines}${footer}`;
  }

  updateInteractPrompt(target, progress) {
    if (!target) {
      this.interactBox.style.display = 'none';
      return;
    }
    this.interactBox.style.display = 'block';
    if (target.type === 'npc') {
      this.interactLabel.textContent = `[E] Talk to ${target.label}`;
      this.harvestTrack.style.display = 'none';
    } else if (target.type === 'chest') {
      this.interactLabel.textContent = `[E] Open ${target.label}`;
      this.harvestTrack.style.display = 'none';
    } else if (target.type === 'rift') {
      this.interactLabel.textContent = `[E] Enter ${target.label}`;
      this.harvestTrack.style.display = 'none';
    } else if (target.type === 'loot') {
      this.interactLabel.textContent = `[E] Pick up ${target.label}`;
      this.harvestTrack.style.display = 'none';
    } else {
      this.interactLabel.textContent = `[E] Hold to Harvest ${target.label}`;
      this.harvestTrack.style.display = 'block';
      this.harvestFill.style.width = `${Math.min(100, progress * 100)}%`;
    }
  }

  updateNpcLabels(npcs, playerPos, wardenMarker) {
    if (!this.npcLabelLayer) return;
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const leftOccX = Math.min(350, vw * 0.34);
    const rightOccX = Math.max(vw - 220, vw * 0.72);
    const occY = vh <= 520 ? 150 : 255;

    for (const npc of npcs) {
      let el = this.npcLabelEls.get(npc.id);
      if (!el) {
        el = document.createElement('div');
        el.className = 'npc-tag';
        this.npcLabelLayer.appendChild(el);
        this.npcLabelEls.set(npc.id, el);
      }

      const dist = npc.position.distanceTo(playerPos);
      if (dist > 26) {
        if (el.style.display !== 'none') el.style.display = 'none';
        continue;
      }

      this.tmpProj.set(npc.position.x, npc.position.y + 3.25, npc.position.z).project(this.camera);
      if (this.tmpProj.z > 1 || this.tmpProj.z < -1 || !Number.isFinite(this.tmpProj.z)) {
        if (el.style.display !== 'none') el.style.display = 'none';
        continue;
      }

      const x = (this.tmpProj.x * 0.5 + 0.5) * vw;
      const y = (-this.tmpProj.y * 0.5 + 0.5) * vh;
      // Avoid projecting over top-left vitals/quest tracker or top-right minimap (scaled for narrow phones)
      if (y < (vh <= 520 ? 52 : 90) || (x < leftOccX && y < occY) || (x > rightOccX && y < (vh <= 520 ? 140 : 240))) {
        if (el.style.display !== 'none') el.style.display = 'none';
        continue;
      }

      const mark = npc.role === 'warden' && wardenMarker ? `<span class="npc-quest-mark">${wardenMarker}</span> ` : '';
      const html = `${mark}<strong>${npc.name}</strong><div class="npc-sub">${npc.title}</div>`;
      if (el.dataset.html !== html) {
        el.dataset.html = html;
        el.innerHTML = html;
      }
      el.style.display = 'block';
      el.style.left = `${Math.round(x)}px`;
      el.style.top = `${Math.round(y)}px`;
    }
  }

  updateEnemyBar(enemy) {
    if (!enemy || enemy.isDead || enemy.isBoss) {
      this.enemyBar.style.display = 'none';
      return;
    }
    this.tmpProj.set(enemy.position.x, enemy.position.y + 2.35, enemy.position.z).project(this.camera);
    if (this.tmpProj.z > 1 || this.tmpProj.z < -1 || !Number.isFinite(this.tmpProj.z)) {
      this.enemyBar.style.display = 'none';
      return;
    }
    const x = (this.tmpProj.x * 0.5 + 0.5) * window.innerWidth;
    const y = (-this.tmpProj.y * 0.5 + 0.5) * window.innerHeight;
    this.enemyBar.style.display = 'block';
    this.enemyBar.style.left = `${x}px`;
    this.enemyBar.style.top = `${y}px`;
    this.enemyName.textContent = `LV.${enemy.level} ${enemy.name}`;
    this.enemyFill.style.width = `${Math.max(0, (enemy.hp / enemy.maxHp) * 100)}%`;
  }

  updateBossBar(boss) {
    if (!this.bossBar) return;
    if (!boss || boss.isDead) {
      this.bossBar.style.display = 'none';
      return;
    }
    this.bossBar.style.display = 'block';
    this.bossName.textContent = `LV.${boss.level} WORLD BOSS · ${boss.name.toUpperCase()}`;
    this.bossFill.style.width = `${Math.max(0, (boss.hp / boss.maxHp) * 100)}%`;
    this.bossHpText.textContent = `${Math.ceil(boss.hp)} / ${boss.maxHp}`;
  }

  setDeathVisible(visible) {
    this.deathBanner.style.display = visible ? 'flex' : 'none';
  }

  spawnFloatingText(worldPos, text, color = '#ffffff') {
    const el = document.createElement('div');
    el.className = 'float-text';
    el.textContent = text;
    el.style.color = color;
    this.hudRoot.appendChild(el);
    this.floatingTexts.push({ el, pos: worldPos.clone(), life: 0.95, maxLife: 0.95 });
  }

  updateTimers(dt) {
    if (this.zoneBannerTimer > 0) {
      this.zoneBannerTimer -= dt;
      if (this.zoneBannerTimer <= 0) {
        this.zoneBanner?.classList.remove('visible');
      }
    }

    for (let i = this.floatingTexts.length - 1; i >= 0; i--) {
      const f = this.floatingTexts[i];
      f.life -= dt;
      f.pos.y += dt * 1.45;
      if (f.life <= 0) {
        f.el.remove();
        this.floatingTexts.splice(i, 1);
        continue;
      }
      this.tmpProj.copy(f.pos).project(this.camera);
      if (this.tmpProj.z > 1 || this.tmpProj.z < -1 || !Number.isFinite(this.tmpProj.z)) {
        f.el.style.display = 'none';
        continue;
      }
      f.el.style.display = 'block';
      f.el.style.left = `${(this.tmpProj.x * 0.5 + 0.5) * window.innerWidth}px`;
      f.el.style.top = `${(-this.tmpProj.y * 0.5 + 0.5) * window.innerHeight}px`;
      f.el.style.opacity = `${Math.min(1, f.life / 0.35)}`;
    }
  }
}
