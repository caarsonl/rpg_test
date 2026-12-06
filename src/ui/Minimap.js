export class Minimap {
  constructor(canvasId) {
    this.canvas = document.getElementById(canvasId);
    this.ctx = this.canvas ? this.canvas.getContext('2d') : null;
    this.range = 58; // world units visible from center to edge
  }

  render(player, terrain, npcs, enemies, nodes) {
    if (!this.ctx || !this.canvas) return;
    const ctx = this.ctx;
    const w = this.canvas.width;
    const h = this.canvas.height;
    const cx = w / 2;
    const cy = h / 2;
    const radius = w / 2 - 2;
    const scale = radius / this.range;

    ctx.clearRect(0, 0, w, h);
    ctx.save();

    // Clip to radar circle
    ctx.beginPath();
    ctx.arc(cx, cy, radius, 0, Math.PI * 2);
    ctx.clip();

    // Base radar background
    ctx.fillStyle = 'rgba(13, 21, 18, 0.88)';
    ctx.fillRect(0, 0, w, h);

    const toMap = (wx, wz) => ({
      x: cx + (wx - player.position.x) * scale,
      y: cy + (wz - player.position.z) * scale,
    });

    // Subtle range rings
    ctx.strokeStyle = 'rgba(130, 210, 170, 0.12)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.arc(cx, cy, radius * 0.5, 0, Math.PI * 2);
    ctx.stroke();

    // Safe Lobby Sanctuary circle
    const safeP = toMap(terrain.safeCenter.x, terrain.safeCenter.z);
    ctx.fillStyle = 'rgba(72, 245, 224, 0.14)';
    ctx.strokeStyle = 'rgba(104, 255, 240, 0.65)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(safeP.x, safeP.y, terrain.safeRadius * scale, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Boss Arena circle (North)
    const bossP = toMap(0, -60);
    ctx.fillStyle = 'rgba(195, 95, 255, 0.14)';
    ctx.strokeStyle = 'rgba(208, 108, 255, 0.55)';
    ctx.beginPath();
    ctx.arc(bossP.x, bossP.y, 18 * scale, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Radiation craters
    for (const rz of terrain.radZones) {
      const rp = toMap(rz.x, rz.z);
      ctx.fillStyle = 'rgba(120, 255, 70, 0.22)';
      ctx.strokeStyle = 'rgba(155, 255, 80, 0.6)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.arc(rp.x, rp.y, rz.radius * scale, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }

    // Buildings & ruins
    for (const b of terrain.mapBuildings) {
      const bp = toMap(b.x, b.z);
      const bw = Math.max(3, b.w * scale);
      const bd = Math.max(3, b.d * scale);
      ctx.fillStyle = b.color || '#6d7570';
      ctx.fillRect(bp.x - bw / 2, bp.y - bd / 2, bw, bd);
    }

    // Harvest nodes
    for (const n of nodes) {
      if (n.depleted) continue;
      const np = toMap(n.position.x, n.position.z);
      ctx.fillStyle = n.kind === 'quartz' ? '#70eeff' : n.kind === 'moss' ? '#6effa2' : '#d6ff59';
      ctx.beginPath();
      ctx.arc(np.x, np.y, n.oneShot ? 2.6 : 2.0, 0, Math.PI * 2);
      ctx.fill();
    }

    // NPCs (gold dots)
    for (const npc of npcs) {
      const p = toMap(npc.position.x, npc.position.z);
      ctx.fillStyle = '#ffe066';
      ctx.beginPath();
      ctx.arc(p.x, p.y, 3.2, 0, Math.PI * 2);
      ctx.fill();
    }

    // Enemies (red dots) & World Boss (purple star/diamond)
    for (const e of enemies) {
      if (e.isDead) continue;
      const ep = toMap(e.position.x, e.position.z);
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
        ctx.fillStyle = '#ff5959';
        ctx.beginPath();
        ctx.arc(ep.x, ep.y, 2.7, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // Player directional triangle at center
    ctx.save();
    ctx.translate(cx, cy);
    // Player facingYaw=0 is +Z (down on map), PI is -Z (up/North)
    ctx.rotate(Math.PI - player.facingYaw);
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.moveTo(0, -5.5);
    ctx.lineTo(4.2, 4.5);
    ctx.lineTo(0, 2.2);
    ctx.lineTo(-4.2, 4.5);
    ctx.closePath();
    ctx.fill();
    ctx.restore();

    // North indicator
    ctx.fillStyle = 'rgba(200, 235, 220, 0.8)';
    ctx.font = 'bold 9px ui-monospace, monospace';
    ctx.textAlign = 'center';
    ctx.fillText('N', cx, 11);

    ctx.restore();

    // Outer border ring
    ctx.strokeStyle = 'rgba(130, 230, 175, 0.5)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(cx, cy, radius, 0, Math.PI * 2);
    ctx.stroke();
  }
}
