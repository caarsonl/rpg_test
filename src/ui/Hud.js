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

    this.interactBox = document.getElementById('interact-box');
    this.interactLabel = document.getElementById('interact-label');
    this.harvestFill = document.getElementById('harvest-fill');

    this.enemyBar = document.getElementById('enemy-bar');
    this.enemyFill = document.getElementById('enemy-fill');
    this.deathBanner = document.getElementById('death-banner');
    this.hudRoot = document.getElementById('hud');

    this.invEls = {
      moss: document.getElementById('inv-moss'),
      quartz: document.getElementById('inv-quartz'),
      gland: document.getElementById('inv-gland'),
      shards: document.getElementById('inv-shards'),
    };

    this.floaters = [];
  }

  _project(worldPos) {
    const v = worldPos.clone().project(this.camera);
    return {
      visible: v.z < 1,
      x: (v.x * 0.5 + 0.5) * window.innerWidth,
      y: (-v.y * 0.5 + 0.5) * window.innerHeight,
    };
  }

  updateVitals(player, radRate) {
    const hpPct = (player.hp / player.maxHp) * 100;
    this.hpFill.style.width = `${hpPct}%`;
    this.hpText.textContent = `${Math.ceil(player.hp)} / ${player.maxHp}`;

    this.radFill.style.width = `${player.radiation}%`;
    this.radText.textContent = `${Math.round(player.radiation)}%`;

    const dodgeLabel = player.dodgeCooldown <= 0 ? 'Dodge Ready' : 'Dodge Recharging';
    if (player.radiation >= 100) {
      this.radStatus.textContent = 'CRITICAL RAD BURN — Press Q to Purge!';
      this.radStatus.className = 'danger';
    } else if (player.radiation >= 35) {
      this.radStatus.textContent = `MUTAGEN CHARGED (Press Q) · ${dodgeLabel}`;
      this.radStatus.className = '';
    } else if (radRate > 0) {
      this.radStatus.textContent = `RADIATION HAZARD (+${radRate.toFixed(0)}/s) · ${dodgeLabel}`;
      this.radStatus.className = 'danger';
    } else {
      this.radStatus.textContent = `Safe Zone · ${dodgeLabel}`;
      this.radStatus.className = '';
    }

    const glowAlpha = Math.min(0.42, (player.radiation / 100) * 0.35 + (radRate > 0 ? 0.12 : 0));
    this.radVignette.style.boxShadow = `inset 0 0 95px rgba(120, 255, 70, ${glowAlpha.toFixed(2)})`;
  }

  updateInventory(inv) {
    for (const [key, el] of Object.entries(this.invEls)) {
      el.textContent = String(inv[key] ?? 0);
    }
  }

  updateHarvestPrompt(label, progress) {
    if (!label) {
      this.interactBox.style.display = 'none';
      return;
    }
    this.interactBox.style.display = 'block';
    const keyHint = document.body.classList.contains('touch-active') ? '[Hold HARVEST]' : '[Hold E / F]';
    this.interactLabel.textContent = progress > 0 ? `Harvesting ${label}...` : `${keyHint} Harvest ${label}`;
    this.harvestFill.style.width = `${Math.min(100, progress * 100)}%`;
  }

  updateEnemyBar(enemy) {
    if (!enemy || enemy.isDead) {
      this.enemyBar.style.display = 'none';
      return;
    }
    const screen = this._project(enemy.position.clone().add(new THREE.Vector3(0, 2.25, 0)));
    if (!screen.visible) {
      this.enemyBar.style.display = 'none';
      return;
    }
    this.enemyBar.style.display = 'block';
    this.enemyBar.style.left = `${screen.x}px`;
    this.enemyBar.style.top = `${screen.y}px`;
    this.enemyFill.style.width = `${(enemy.hp / enemy.maxHp) * 100}%`;
  }

  spawnFloatingText(worldPos, text, color = '#ffffff') {
    const el = document.createElement('div');
    el.className = 'float-text';
    el.textContent = text;
    el.style.color = color;
    this.hudRoot.appendChild(el);
    this.floaters.push({ el, worldPos, life: 0.95, maxLife: 0.95 });
  }

  updateFloaters(dt) {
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
