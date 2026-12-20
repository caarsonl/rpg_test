import { ZONES, WAYPOINTS, WORLD_RADIUS } from '../data/GameData.js?v=5.1';

export class WorldMapUi {
  constructor(player, terrain, progression, enemyManager, interactiveProps, worldEvents, modalUi) {
    this.player = player;
    this.terrain = terrain;
    this.progression = progression;
    this.enemyManager = enemyManager;
    this.interactiveProps = interactiveProps;
    this.worldEvents = worldEvents;
    this.modalUi = modalUi;

    this.overlay = document.getElementById('worldmap-overlay');
    this.canvas = document.getElementById('worldmap-canvas');
    this.ctx = this.canvas ? this.canvas.getContext('2d') : null;
    this.wpListEl = document.getElementById('worldmap-waypoints');
    this.closeBtn = document.getElementById('worldmap-close');
    this.statusEl = document.getElementById('worldmap-status');

    this.isOpen = false;
    this._wpHitBoxes = [];
    this._lastWpKey = '';
    this._bindEvents();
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
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      const tag = document.activeElement?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      if (e.code === 'KeyM') {
        if (this.modalUi?.mainMenuUi?.isOpen) return;
        if (this.isOpen) this.close();
        else this.open();
      }
    });

    this.wpListEl?.addEventListener('click', (e) => {
      const el = e.target?.nodeType === 3 ? e.target.parentElement : e.target;
      const btn = el?.closest?.('[data-wp-id]');
      if (!btn) return;
      this._tryFastTravel(btn.dataset.wpId);
    });

    this.canvas?.addEventListener('click', (e) => {
      const rect = this.canvas.getBoundingClientRect();
      const x = ((e.clientX - rect.left) / rect.width) * this.canvas.width;
      const y = ((e.clientY - rect.top) / rect.height) * this.canvas.height;
      for (const hb of this._wpHitBoxes) {
        if (Math.hypot(x - hb.x, y - hb.y) <= 18) {
          this._tryFastTravel(hb.id);
          return;
        }
      }
    });
  }

  _tryFastTravel(wpId) {
    if (this.player.isDead) {
      if (this.statusEl) this.statusEl.textContent = 'Redeploy first before using Fast Travel.';
      return;
    }
    const wp = WAYPOINTS.find((w) => w.id === wpId);
    if (!wp) return;
    if (!this.progression.isWaypointDiscovered(wp.id)) {
      if (this.statusEl) this.statusEl.textContent = `Walk near ${wp.name} in the world to unlock this beacon first!`;
      return;
    }
    this.close();
    this.player.teleportTo(wp.x, wp.z, wp.name);
  }

  open() {
    if (this.modalUi?.isOpen) this.modalUi.close();
    this.isOpen = true;
    this._lastWpKey = '';
    this.player.setUiModalOpen(true);
    this.overlay?.classList.add('open');
    if (this.statusEl) this.statusEl.textContent = 'Click any unlocked cyan beacon on the map or list to Fast Travel.';
    this.render();
  }

  close() {
    if (!this.isOpen) return;
    this.isOpen = false;
    this.overlay?.classList.remove('open');
    this.player.setUiModalOpen(Boolean(this.modalUi?.isOpen || this.modalUi?.mainMenuUi?.isOpen));
  }

  render() {
    if (!this.isOpen || !this.ctx || !this.canvas) return;
    const ctx = this.ctx;
    const w = this.canvas.width;
    const h = this.canvas.height;
    const pad = 26;
    const span = WORLD_RADIUS * 2;
    const toPx = (wx, wz) => ({
      x: pad + ((wx + WORLD_RADIUS) / span) * (w - pad * 2),
      y: pad + ((wz + WORLD_RADIUS) / span) * (h - pad * 2),
    });
    const rScale = (w - pad * 2) / span;

    // Background terrain map
    ctx.fillStyle = '#111a16';
    ctx.fillRect(0, 0, w, h);

    // Subtle tactical grid
    ctx.strokeStyle = 'rgba(130, 210, 165, 0.08)';
    ctx.lineWidth = 1;
    for (let i = 1; i < 8; i++) {
      const gx = (w / 8) * i;
      const gy = (h / 8) * i;
      ctx.beginPath(); ctx.moveTo(gx, 0); ctx.lineTo(gx, h); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(0, gy); ctx.lineTo(w, gy); ctx.stroke();
    }

    // World boundary circle
    ctx.strokeStyle = 'rgba(180, 230, 150, 0.28)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(w / 2, h / 2, WORLD_RADIUS * rScale, 0, Math.PI * 2);
    ctx.stroke();

    // Region zones
    for (const z of ZONES) {
      const p = toPx(z.x, z.z);
      ctx.fillStyle = z.safe ? 'rgba(72, 245, 224, 0.16)' : 'rgba(175, 210, 100, 0.08)';
      ctx.strokeStyle = z.color || '#9be6b0';
      ctx.globalAlpha = 0.55;
      ctx.lineWidth = z.safe ? 2 : 1.2;
      ctx.beginPath();
      ctx.arc(p.x, p.y, z.radius * rScale, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.globalAlpha = 1;
    }

    // Radiation hotspots
    for (const rz of this.terrain.radZones) {
      const p = toPx(rz.x, rz.z);
      const grad = ctx.createRadialGradient(p.x, p.y, 2, p.x, p.y, rz.radius * rScale);
      grad.addColorStop(0, 'rgba(165, 255, 55, 0.48)');
      grad.addColorStop(1, 'rgba(120, 255, 55, 0.02)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(p.x, p.y, rz.radius * rScale, 0, Math.PI * 2);
      ctx.fill();
    }

    // Supply Chests
    for (const ch of this.interactiveProps?.chests || []) {
      if (ch.opened) continue;
      const p = toPx(ch.position.x, ch.position.z);
      ctx.fillStyle = ch.tier >= 6 ? '#ffb84d' : '#7ef5ff';
      ctx.fillRect(p.x - 2.5, p.y - 2.5, 5, 5);
    }

    // 4 Regional Bosses
    for (const e of this.enemyManager?.enemies || []) {
      if (!e.isBoss || e.isRiftEnemy) continue;
      const p = toPx(e.position.x, e.position.z);
      ctx.fillStyle = e.isDead ? 'rgba(180, 130, 220, 0.32)' : '#df78ff';
      ctx.beginPath();
      ctx.moveTo(p.x, p.y - 7);
      ctx.lineTo(p.x + 7, p.y);
      ctx.lineTo(p.x, p.y + 7);
      ctx.lineTo(p.x - 7, p.y);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#f2d4ff';
      ctx.font = 'bold 9px ui-monospace, monospace';
      ctx.textAlign = 'center';
      ctx.fillText(`LV.${e.level} BOSS`, p.x, p.y - 9);
    }

    // Active Live World Event
    const ev = this.worldEvents?.getActiveEventSummary(this.player.position);
    if (ev) {
      const ep = toPx(ev.x, ev.z);
      ctx.strokeStyle = '#ffd56e';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.arc(ep.x, ep.y, 12, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = '#ffe585';
      ctx.font = 'bold 10px ui-monospace, monospace';
      ctx.textAlign = 'center';
      ctx.fillText(`★ EVENT (${ev.remaining}/${ev.total})`, ep.x, ep.y - 15);
    }

    // Region Labels
    for (const z of ZONES) {
      const p = toPx(z.x, z.z);
      ctx.fillStyle = z.color || '#dff5e8';
      ctx.font = 'bold 10px ui-monospace, monospace';
      ctx.textAlign = 'center';
      ctx.fillText(z.name, p.x, p.y + 3);
      ctx.fillStyle = 'rgba(220, 238, 228, 0.72)';
      ctx.font = '9px ui-monospace, monospace';
      ctx.fillText(z.levelRange, p.x, p.y + 14);
    }

    // Fast-Travel Waypoints
    this._wpHitBoxes = [];
    for (const wp of WAYPOINTS) {
      const p = toPx(wp.x, wp.z);
      const unlocked = this.progression.isWaypointDiscovered(wp.id);
      this._wpHitBoxes.push({ id: wp.id, x: p.x, y: p.y });

      ctx.fillStyle = unlocked ? '#68fff0' : '#ff9f43';
      ctx.strokeStyle = '#081214';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(p.x, p.y, 6.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }

    // Player marker (or Rift indicator badge when inside instanced Raid Rift)
    if (this.player.position.z > 290) {
      ctx.fillStyle = 'rgba(46, 18, 66, 0.92)';
      ctx.strokeStyle = '#df87ff';
      ctx.lineWidth = 1.6;
      ctx.fillRect(w / 2 - 115, h - 40, 230, 26);
      ctx.strokeRect(w / 2 - 115, h - 40, 230, 26);
      ctx.fillStyle = '#f0c2ff';
      ctx.font = 'bold 10px ui-monospace, monospace';
      ctx.textAlign = 'center';
      ctx.fillText('◆ CURRENTLY INSIDE RAID RIFT ARENA', w / 2, h - 24);
    } else {
      const pp = toPx(this.player.position.x, this.player.position.z);
      ctx.save();
      ctx.translate(pp.x, pp.y);
      ctx.rotate(Math.PI - this.player.facingYaw);
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.moveTo(0, -8);
      ctx.lineTo(6, 6);
      ctx.lineTo(0, 3);
      ctx.lineTo(-6, 6);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }

    // Waypoint Sidebar List (only rebuild DOM when unlocked state or distances change!)
    if (this.wpListEl) {
      const rows = WAYPOINTS.map((wp) => {
        const unlocked = this.progression.isWaypointDiscovered(wp.id);
        const dist = Math.round(Math.hypot(wp.x - this.player.position.x, wp.z - this.player.position.z));
        return { wp, unlocked, dist };
      });
      const wpKey = rows.map((r) => `${r.wp.id}:${r.unlocked ? 1 : 0}:${r.dist}`).join('|');
      if (wpKey !== this._lastWpKey) {
        this._lastWpKey = wpKey;
        this.wpListEl.innerHTML = rows.map(({ wp, unlocked, dist }) => `
          <button type="button" class="wp-btn ${unlocked ? 'unlocked' : 'locked'}" data-wp-id="${wp.id}" ${unlocked ? '' : 'disabled'}>
            <div class="wp-name">${unlocked ? '◈' : '🔒'} ${wp.name}</div>
            <div class="wp-meta">${unlocked ? `Fast Travel · ${dist}m` : `Undiscovered · ${dist}m`}</div>
          </button>
        `).join('');
      }
    }
  }
}
