import { WAYPOINTS } from '../data/GameData.js?v=5.1';

export class Minimap {
  constructor(canvasId) {
    this.canvas = document.getElementById(canvasId);
    this.ctx = this.canvas ? this.canvas.getContext('2d') : null;
    this.range = 105; // wider tactical range for the 10x open world
    this._sweepAngle = 0;
    this._ensureSharpness();
  }

  _ensureSharpness() {
    if (!this.canvas) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const target = Math.round(128 * dpr);
    if (this.canvas.width !== target || this.canvas.height !== target) {
      this.canvas.width = target;
      this.canvas.height = target;
      this._dpr = dpr;
    } else if (!this._dpr) {
      this._dpr = dpr;
    }
  }

  render(player, terrain, npcs, enemies, nodes, opts = {}) {
    if (!this.ctx || !this.canvas) return;
    this._ensureSharpness();
    const ctx = this.ctx;
    const dpr = this._dpr || 1;
    const w = 128;
    const h = 128;
    const cx = w / 2;
    const cy = h / 2;
    const radius = w / 2 - 2;
    const scale = radius / this.range;

    ctx.save();
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);

    ctx.beginPath();
    ctx.arc(cx, cy, radius, 0, Math.PI * 2);
    ctx.clip();

    // Rich fallout radar background gradient
    const bgGrad = ctx.createRadialGradient(cx, cy, 4, cx, cy, radius);
    if (opts.stormActive) {
      bgGrad.addColorStop(0, 'rgba(30, 44, 18, 0.94)');
      bgGrad.addColorStop(1, 'rgba(12, 20, 10, 0.96)');
    } else {
      bgGrad.addColorStop(0, 'rgba(16, 28, 24, 0.92)');
      bgGrad.addColorStop(1, 'rgba(8, 14, 12, 0.96)');
    }
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, w, h);

    const toMap = (wx, wz) => ({
      x: cx + (wx - player.position.x) * scale,
      y: cy + (wz - player.position.z) * scale,
    });

    // Subtle radar crosshairs & range rings
    ctx.strokeStyle = 'rgba(155, 235, 165, 0.12)';
    ctx.lineWidth = 0.8;
    ctx.beginPath();
    ctx.arc(cx, cy, radius * 0.34, 0, Math.PI * 2);
    ctx.arc(cx, cy, radius * 0.68, 0, Math.PI * 2);
    ctx.moveTo(cx - radius, cy);
    ctx.lineTo(cx + radius, cy);
    ctx.moveTo(cx, cy - radius);
    ctx.lineTo(cx, cy + radius);
    ctx.stroke();

    // Animated rotating radar sweep wedge
    this._sweepAngle = (this._sweepAngle + 0.055) % (Math.PI * 2);
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(this._sweepAngle);
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.arc(0, 0, radius, -0.55, 0);
    ctx.closePath();
    ctx.fillStyle = opts.stormActive ? 'rgba(184, 255, 61, 0.10)' : 'rgba(104, 255, 240, 0.08)';
    ctx.fill();
    ctx.restore();

    // Both Safe Towns (Aegis Sanctuary & Bunker 09)
    for (const sz of terrain.safeZones || []) {
      const sp = toMap(sz.x, sz.z);
      ctx.fillStyle = 'rgba(72, 245, 224, 0.16)';
      ctx.strokeStyle = 'rgba(104, 255, 240, 0.72)';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.arc(sp.x, sp.y, sz.radius * scale, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }

    // Radiation Hotspots
    for (const rz of terrain.radZones) {
      const rp = toMap(rz.x, rz.z);
      ctx.fillStyle = 'rgba(145, 255, 55, 0.22)';
      ctx.strokeStyle = 'rgba(170, 255, 70, 0.55)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.arc(rp.x, rp.y, rz.radius * scale, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }

    // Buildings & Cooling Towers
    for (const b of terrain.mapBuildings) {
      const bp = toMap(b.x, b.z);
      if (Math.hypot(bp.x - cx, bp.y - cy) > radius + 12) continue;
      const bw = Math.max(2.5, b.w * scale);
      const bd = Math.max(2.5, b.d * scale);
      ctx.fillStyle = b.color || '#6d7570';
      ctx.fillRect(bp.x - bw / 2, bp.y - bd / 2, bw, bd);
    }

    // Fast-Travel Waypoints (cyan diamond if discovered, amber if undiscovered)
    const discovered = opts.discoveredWaypoints;
    for (const wp of WAYPOINTS) {
      const p = toMap(wp.x, wp.z);
      if (Math.hypot(p.x - cx, p.y - cy) > radius + 4) continue;
      ctx.fillStyle = discovered?.has(wp.id) ? '#68fff0' : '#ffaa44';
      ctx.beginPath();
      ctx.moveTo(p.x, p.y - 3.4);
      ctx.lineTo(p.x + 3.4, p.y);
      ctx.lineTo(p.x, p.y + 3.4);
      ctx.lineTo(p.x - 3.4, p.y);
      ctx.closePath();
      ctx.fill();
    }

    // Supply Chests
    for (const ch of opts.chests || []) {
      if (ch.opened) continue;
      const cp = toMap(ch.position.x, ch.position.z);
      if (Math.hypot(cp.x - cx, cp.y - cy) > radius + 4) continue;
      ctx.fillStyle = ch.tier >= 6 ? '#ffb84d' : '#7ef5ff';
      ctx.fillRect(cp.x - 2, cp.y - 2, 4, 4);
    }

    // 3D Ground Loot Drops (rarity colored beacons)
    for (const d of opts.lootDrops || []) {
      const dp = toMap(d.position.x, d.position.z);
      if (Math.hypot(dp.x - cx, dp.y - cy) > radius + 4) continue;
      ctx.fillStyle = d.colorHex || '#ffb84d';
      ctx.beginPath();
      ctx.arc(dp.x, dp.y, d.rarity === 'legendary' || d.rarity === 'epic' ? 3.3 : 2.3, 0, Math.PI * 2);
      ctx.fill();
    }

    // Harvest nodes
    for (const n of nodes) {
      if (n.depleted) continue;
      const np = toMap(n.position.x, n.position.z);
      if (Math.hypot(np.x - cx, np.y - cy) > radius + 2) continue;
      ctx.fillStyle = n.kind === 'quartz' ? '#70eeff' : '#6effa2';
      ctx.beginPath();
      ctx.arc(np.x, np.y, 1.8, 0, Math.PI * 2);
      ctx.fill();
    }

    // NPCs
    for (const npc of npcs) {
      const p = toMap(npc.position.x, npc.position.z);
      if (Math.hypot(p.x - cx, p.y - cy) > radius + 3) continue;
      ctx.fillStyle = '#ffe066';
      ctx.beginPath();
      ctx.arc(p.x, p.y, 2.8, 0, Math.PI * 2);
      ctx.fill();
    }

    // Friendly AI Wasteland Runners
    for (const r of opts.aiRunners || []) {
      const rp = toMap(r.position.x, r.position.z);
      if (Math.hypot(rp.x - cx, rp.y - cy) > radius + 3) continue;
      ctx.fillStyle = '#7ef5ff';
      ctx.beginPath();
      ctx.arc(rp.x, rp.y, 2.5, 0, Math.PI * 2);
      ctx.fill();
    }

    // Active World Event pulsing beacon (clamped to radar edge if far away; hidden inside Raid Rifts)
    if (opts.activeEvent && !opts.inRift) {
      const ep = toMap(opts.activeEvent.x, opts.activeEvent.z);
      let ex = ep.x;
      let ey = ep.y;
      const distFromCenter = Math.hypot(ex - cx, ey - cy);
      if (distFromCenter > radius - 6) {
        const k = (radius - 6) / distFromCenter;
        ex = cx + (ex - cx) * k;
        ey = cy + (ey - cy) * k;
      }
      ctx.strokeStyle = '#ffd56e';
      ctx.fillStyle = 'rgba(255, 200, 70, 0.85)';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(ex, ey, 4.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }

    // Enemies & 4 World Bosses
    for (const e of enemies) {
      if (e.isDead) continue;
      const ep = toMap(e.position.x, e.position.z);
      if (Math.hypot(ep.x - cx, ep.y - cy) > radius + 4) continue;
      if (e.isBoss) {
        ctx.fillStyle = '#e078ff';
        ctx.beginPath();
        ctx.moveTo(ep.x, ep.y - 5);
        ctx.lineTo(ep.x + 5, ep.y);
        ctx.lineTo(ep.x, ep.y + 5);
        ctx.lineTo(ep.x - 5, ep.y);
        ctx.closePath();
        ctx.fill();
      } else {
        ctx.fillStyle = e.isEvent ? '#ffb84d' : '#ff5959';
        ctx.beginPath();
        ctx.arc(ep.x, ep.y, 2.4, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // Player directional arrow
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(Math.PI - player.facingYaw);
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.moveTo(0, -5.8);
    ctx.lineTo(4.2, 4.4);
    ctx.lineTo(0, 1.9);
    ctx.lineTo(-4.2, 4.4);
    ctx.closePath();
    ctx.fill();
    ctx.restore();

    // Cardinal labels
    ctx.fillStyle = 'rgba(195, 255, 195, 0.90)';
    ctx.font = 'bold 8.5px ui-monospace, monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('N', cx, 9);
    ctx.fillStyle = 'rgba(165, 215, 185, 0.45)';
    ctx.font = 'bold 7px ui-monospace, monospace';
    ctx.fillText('S', cx, h - 8);
    ctx.fillText('E', w - 8, cy);
    ctx.fillText('W', 8, cy);

    // Subtle radial bezel vignette inside lens
    const vig = ctx.createRadialGradient(cx, cy, radius * 0.65, cx, cy, radius);
    vig.addColorStop(0, 'rgba(0,0,0,0)');
    vig.addColorStop(1, 'rgba(0,0,0,0.42)');
    ctx.fillStyle = vig;
    ctx.fillRect(0, 0, w, h);

    ctx.restore();

    ctx.save();
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.strokeStyle = opts.stormActive ? 'rgba(184, 255, 61, 0.88)' : 'rgba(130, 238, 178, 0.62)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(cx, cy, radius, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }
}
