import * as THREE from 'three';

export class Hud {
  constructor(camera) {
    this.camera = camera;

    this.levelBadge = document.getElementById('level-badge');
    this.zoneBadge = document.getElementById('zone-badge');
    this.shardsText = document.getElementById('shards-text');
    this.hpFill = document.getElementById('hp-fill');
    this.hpText = document.getElementById('hp-text');
    this.radFill = document.getElementById('rad-fill');
    this.radText = document.getElementById('rad-text');
    this.radStatus = document.getElementById('rad-status');
    this.xpFill = document.getElementById('xp-fill');
    this.xpText = document.getElementById('xp-text');
    this.radVignette = document.getElementById('rad-vignette');

    this.interactBox = document.getElementById('interact-box');
    this.interactLabel = document.getElementById('interact-label');
    this.harvestTrack = document.getElementById('harvest-track');
    this.harvestFill = document.getElementById('harvest-fill');

    this.questTracker = document.getElementById('quest-tracker');
    this.bossBar = document.getElementById('boss-bar');
    this.bossName = document.getElementById('boss-name');
    this.bossFill = document.getElementById('boss-fill');
    this.bossHpText = document.getElementById('boss-hp-text');

    this.zoneBanner = document.getElementById('zone-banner');
    this.zoneBannerTitle = document.getElementById('zone-banner-title');
    this.zoneBannerSub = document.getElementById('zone-banner-sub');

    this.enemyBar = document.getElementById('enemy-bar');
    this.enemyName = document.getElementById('enemy-name');
    this.enemyFill = document.getElementById('enemy-fill');

    this.sutureCount = document.getElementById('slot-suture-qty');
    this.tonicCount = document.getElementById('slot-tonic-qty');

    this.deathBanner = document.getElementById('death-banner');
    this.hudRoot = document.getElementById('hud');
    this.npcLabelsRoot = document.getElementById('npc-labels');

    this.npcLabelEls = new Map();
    this.floaters = [];
    this.bannerTimer = 0;
  }

  _project(worldPos) {
    const v = worldPos.clone().project(this.camera);
    return {
      visible: v.z < 1 && v.z > -1,
      x: (v.x * 0.5 + 0.5) * window.innerWidth,
      y: (-v.y * 0.5 + 0.5) * window.innerHeight,
    };
  }

  showZoneBanner(title, subtitle, accentColor = '#8effb2') {
    if (!this.zoneBanner) return;
    this.zoneBannerTitle.textContent = title;
    this.zoneBannerTitle.style.color = accentColor;
    this.zoneBannerSub.textContent = subtitle || '';
    this.zoneBanner.classList.add('visible');
    this.bannerTimer = 3.2;
  }

  updateVitals(player, inventory, zoneInfo, radRate) {
    this.levelBadge.textContent = `LV.${player.level}`;
    this.shardsText.textContent = `${inventory.shards} ◈`;

    if (zoneInfo) {
      this.zoneBadge.textContent = zoneInfo.safe ? 'SAFE LOBBY' : zoneInfo.name;
      this.zoneBadge.className = zoneInfo.safe ? 'zone-pill safe' : 'zone-pill';
    }

    const hpPct = (player.hp / player.maxHp) * 100;
    this.hpFill.style.width = `${hpPct}%`;
    this.hpText.textContent = `${Math.ceil(player.hp)} / ${player.maxHp}`;

    this.radFill.style.width = `${player.radiation}%`;
    this.radText.textContent = `${Math.round(player.radiation)}%`;

    const xpPct = Math.min(100, (player.xp / player.xpToNext) * 100);
    if (this.xpFill) this.xpFill.style.width = `${xpPct}%`;
    if (this.xpText) this.xpText.textContent = `XP ${player.xp} / ${player.xpToNext}`;

    if (this.sutureCount) this.sutureCount.textContent = String(inventory.getCount('bio_suture'));
    if (this.tonicCount) this.tonicCount.textContent = String(inventory.getCount('chelation_tonic'));

    if (zoneInfo?.safe) {
      this.radStatus.textContent = 'Sanctuary Shield Active · Auto-Heal & Purge';
      this.radStatus.className = 'safe';
    } else if (player.radiation >= 100) {
      this.radStatus.textContent = 'CRITICAL RAD BURN — Surge (Q) or Tonic!';
      this.radStatus.className = 'danger';
    } else if (player.radiation >= 35) {
      this.radStatus.textContent = 'MUTAGEN CHARGED — Surge Ready (Q)';
      this.radStatus.className = '';
    } else if (radRate > 0) {
      this.radStatus.textContent = `RADIATION HAZARD (+${radRate.toFixed(0)}/s · ${player.stats.radRes}% Res)`;
      this.radStatus.className = 'danger';
    } else {
      this.radStatus.textContent = `ATK ${player.stats.atk} · DEF ${player.stats.def} · RadRes ${player.stats.radRes}%`;
      this.radStatus.className = '';
    }

    const glowAlpha = zoneInfo?.safe
      ? 0
      : Math.min(0.42, (player.radiation / 100) * 0.34 + (radRate > 0 ? 0.12 : 0));
    const glowKey = glowAlpha.toFixed(2);
    if (this._lastGlowKey !== glowKey) {
      this._lastGlowKey = glowKey;
      this.radVignette.style.boxShadow = `inset 0 0 95px rgba(120, 255, 70, ${glowKey})`;
    }
  }

  updateQuestTracker(quests) {
    if (!this.questTracker) return;
    const tracked = quests.getPrimaryTrackedQuest();
    if (!tracked) {
      this.questTracker.innerHTML = '<div class="qt-title">ALL BASIN QUESTS COMPLETE</div><div class="qt-obj">Explore, craft Epic gear, or rematch the Apex Behemoth!</div>';
      return;
    }

    if (tracked.state.status === 'available') {
      this.questTracker.innerHTML = `
        <div class="qt-title">NEXT QUEST AVAILABLE</div>
        <div class="qt-obj">Talk to <strong>${tracked.def.giver}</strong> in Aegis Sanctuary</div>
      `;
      return;
    }

    const lines = tracked.def.objectives.map((o) => {
      const cur = tracked.state.progress[o.id] || 0;
      const done = cur >= o.required;
      return `<div class="qt-obj ${done ? 'done' : ''}">${done ? '✓' : '▸'} ${o.label} (${cur}/${o.required})</div>`;
    }).join('');

    const turnIn = tracked.ready ? '<div class="qt-ready">★ Return to Commander Sera (Lobby)</div>' : '';
    this.questTracker.innerHTML = `<div class="qt-title">${tracked.def.title}</div>${lines}${turnIn}`;
  }

  updateInteractPrompt(prompt, progress = 0) {
    if (!prompt) {
      this.interactBox.style.display = 'none';
      return;
    }
    this.interactBox.style.display = 'block';
    const isTouch = document.body.classList.contains('touch-active');

    if (prompt.type === 'npc') {
      const hint = isTouch ? '[Tap TALK]' : '[Press E / F]';
      this.interactLabel.textContent = `${hint} Talk to ${prompt.label}`;
      this.harvestTrack.style.display = 'none';
    } else {
      const hint = isTouch ? '[Hold HARVEST]' : '[Hold E / F]';
      this.interactLabel.textContent = progress > 0 ? `Harvesting ${prompt.label}...` : `${hint} Harvest ${prompt.label}`;
      this.harvestTrack.style.display = 'block';
      this.harvestFill.style.width = `${Math.min(100, progress * 100)}%`;
    }
  }

  updateNpcLabels(npcs, playerPos, wardenMarker) {
    if (!this.npcLabelsRoot) return;
    for (const npc of npcs) {
      let el = this.npcLabelEls.get(npc.id);
      if (!el) {
        el = document.createElement('div');
        el.className = 'npc-tag';
        this.npcLabelsRoot.appendChild(el);
        this.npcLabelEls.set(npc.id, el);
      }

      const dist = npc.position.distanceTo(playerPos);
      if (dist > 28) {
        el.style.display = 'none';
        continue;
      }

      const p = this._project(npc.position.clone().add(new THREE.Vector3(0, 3.35, 0)));
      if (!p.visible) {
        el.style.display = 'none';
        continue;
      }

      const badge = npc.role === 'warden' && wardenMarker
        ? `<span class="npc-quest-mark">${wardenMarker}</span> `
        : '';
      const html = `${badge}<strong>${npc.name}</strong><div class="npc-sub">${npc.title}</div>`;
      if (el.dataset.html !== html) {
        el.innerHTML = html;
        el.dataset.html = html;
      }
      el.style.display = 'block';
      el.style.left = `${p.x.toFixed(1)}px`;
      el.style.top = `${p.y.toFixed(1)}px`;
    }
  }

  updateEnemyBar(enemy) {
    if (!enemy || enemy.isDead) {
      this.enemyBar.style.display = 'none';
      return;
    }
    const screen = this._project(enemy.position.clone().add(new THREE.Vector3(0, 2.35 * (enemy.meshParts?.scale || 1), 0)));
    if (!screen.visible) {
      this.enemyBar.style.display = 'none';
      return;
    }
    this.enemyBar.style.display = 'block';
    this.enemyBar.style.left = `${screen.x}px`;
    this.enemyBar.style.top = `${screen.y}px`;
    this.enemyName.textContent = `Lv.${enemy.level} ${enemy.name}`;
    this.enemyFill.style.width = `${(enemy.hp / enemy.maxHp) * 100}%`;
  }

  updateBossBar(boss) {
    if (!this.bossBar) return;
    if (!boss || boss.isDead) {
      this.bossBar.style.display = 'none';
      return;
    }
    this.bossBar.style.display = 'block';
    this.bossName.textContent = `LV.${boss.level} WORLD BOSS · ${boss.name.toUpperCase()}`;
    this.bossFill.style.width = `${(boss.hp / boss.maxHp) * 100}%`;
    this.bossHpText.textContent = `${Math.ceil(boss.hp)} / ${boss.maxHp}`;
  }

  spawnFloatingText(worldPos, text, color = '#ffffff') {
    const el = document.createElement('div');
    el.className = 'float-text';
    el.textContent = text;
    el.style.color = color;
    this.hudRoot.appendChild(el);
    this.floaters.push({ el, worldPos, life: 1.0, maxLife: 1.0 });
  }

  updateTimers(dt) {
    if (this.bannerTimer > 0) {
      this.bannerTimer -= dt;
      if (this.bannerTimer <= 0) {
        this.zoneBanner?.classList.remove('visible');
      }
    }

    for (let i = this.floaters.length - 1; i >= 0; i--) {
      const f = this.floaters[i];
      f.life -= dt;
      f.worldPos.y += dt * 1.25;
      if (f.life <= 0) {
        f.el.remove();
        this.floaters.splice(i, 1);
        continue;
      }
      const p = this._project(f.worldPos);
      f.el.style.display = p.visible ? 'block' : 'none';
      f.el.style.left = `${p.x}px`;
      f.el.style.top = `${p.y}px`;
      f.el.style.opacity = String(f.life / f.maxLife);
    }
  }

  setDeathVisible(visible) {
    this.deathBanner.style.display = visible ? 'flex' : 'none';
  }
}
