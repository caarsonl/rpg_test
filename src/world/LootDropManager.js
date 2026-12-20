import * as THREE from 'three';
import { RARITY_COLORS, ISOTOPE_GEMS, ITEMS } from '../data/GameData.js?v=5.1';

let nextDropId = 1;

/**
 * Spawns glowing 3D rarity loot pillars (Uncommon/Rare/Epic/Legendary)
 * on the ground where enemies & bosses fall, with auto-pickup magnet & [E] grab.
 */
export class LootDropManager {
  constructor(scene, terrain, inventory, sound, hud, vfx, activityFeed = null) {
    this.scene = scene;
    this.terrain = terrain;
    this.inventory = inventory;
    this.sound = sound;
    this.hud = hud;
    this.vfx = vfx;
    this.activityFeed = activityFeed;

    this.drops = [];
    this.nearestDrop = null;

    this.coreGeo = new THREE.OctahedronGeometry(0.42, 0);
    this.ringGeo = new THREE.RingGeometry(0.55, 0.85, 24);
    this.beamGeo = new THREE.CylinderGeometry(0.08, 0.42, 1, 10, 1, true);
    this.beamGeo.translate(0, 0.5, 0);
  }

  _spawnVisual(pos, rarity, label, payload) {
    const colorHex = RARITY_COLORS[rarity] || '#6ef29b';
    const col = new THREE.Color(colorHex);
    const beamH = rarity === 'legendary' ? 7.2 : rarity === 'epic' ? 5.2 : rarity === 'rare' ? 3.8 : 2.6;

    const safePos = new THREE.Vector3(pos.x, 0, pos.z);
    this.terrain.resolveObstacles(safePos, 0.5);
    const group = new THREE.Group();
    const y = this.terrain.getHeight(safePos.x, safePos.z);
    group.position.set(safePos.x, y, safePos.z);

    const coreMat = new THREE.MeshStandardMaterial({
      color: col,
      emissive: col,
      emissiveIntensity: rarity === 'legendary' ? 2.8 : 2.0,
      roughness: 0.2,
      metalness: 0.35,
    });
    const core = new THREE.Mesh(this.coreGeo, coreMat);
    core.position.y = 0.8;
    group.add(core);

    const ringMat = new THREE.MeshBasicMaterial({
      color: col,
      transparent: true,
      opacity: 0.72,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const ring = new THREE.Mesh(this.ringGeo, ringMat);
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.12;
    group.add(ring);

    const beamMat = new THREE.MeshBasicMaterial({
      color: col,
      transparent: true,
      opacity: rarity === 'legendary' ? 0.48 : rarity === 'epic' ? 0.38 : 0.28,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const beam = new THREE.Mesh(this.beamGeo, beamMat);
    beam.scale.set(rarity === 'legendary' ? 1.25 : 0.9, beamH, rarity === 'legendary' ? 1.25 : 0.9);
    beam.position.y = 0.1;
    group.add(beam);

    this.scene.add(group);
    const drop = {
      id: `drop_${nextDropId++}`,
      rarity,
      colorHex,
      label,
      payload,
      group,
      core,
      ring,
      beam,
      position: new THREE.Vector3(safePos.x, y, safePos.z),
      life: 95,
      age: 0,
    };
    this.drops.push(drop);
    return drop;
  }

  spawnGearDrop(worldPos, baseId, rarity) {
    const base = ITEMS[baseId];
    if (!base) return null;
    const ox = (Math.random() - 0.5) * 1.8;
    const oz = (Math.random() - 0.5) * 1.8;
    return this._spawnVisual(
      { x: worldPos.x + ox, z: worldPos.z + oz },
      rarity || base.rarity,
      base.name,
      { kind: 'gear', baseId, rarity: rarity || base.rarity },
    );
  }

  spawnGemDrop(worldPos, gemId) {
    const g = ISOTOPE_GEMS[gemId];
    if (!g) return null;
    const ox = (Math.random() - 0.5) * 2.0;
    const oz = (Math.random() - 0.5) * 2.0;
    return this._spawnVisual(
      { x: worldPos.x + ox, z: worldPos.z + oz },
      g.rarity,
      `Gem: ${g.name}`,
      { kind: 'gem', gemId },
    );
  }

  spawnItemDrop(worldPos, itemId, qty = 1) {
    const def = ITEMS[itemId];
    if (!def) return null;
    const ox = (Math.random() - 0.5) * 1.8;
    const oz = (Math.random() - 0.5) * 1.8;
    return this._spawnVisual(
      { x: worldPos.x + ox, z: worldPos.z + oz },
      def.rarity || 'uncommon',
      qty > 1 ? `${def.name} ×${qty}` : def.name,
      { kind: 'item', itemId, qty },
    );
  }

  collectDrop(drop, player) {
    const idx = this.drops.indexOf(drop);
    if (idx === -1) return false;
    this.drops.splice(idx, 1);
    this._disposeDrop(drop);

    const p = drop.payload;
    let displayName = drop.label;
    let routedNote = '';
    if (p.kind === 'gear') {
      const item = this.inventory.addGearInstance(p.baseId, p.rarity);
      if (item) {
        displayName = item.name;
        if (item.routedToStash) routedNote = ' (Sent to Stash)';
      }
    } else if (p.kind === 'gem') {
      this.inventory.addGem(p.gemId, 1);
    } else if (p.kind === 'item') {
      this.inventory.addItem(p.itemId, p.qty || 1);
    }

    const isHigh = drop.rarity === 'epic' || drop.rarity === 'legendary';
    if (isHigh) this.sound?.playLegendaryDrop();
    else this.sound?.playCoin();

    this.vfx?.spawnHealBurst(player.position, new THREE.Color(drop.colorHex).getHex(), isHigh ? 22 : 12);
    this.hud?.spawnFloatingText(
      player.position.clone().add(new THREE.Vector3(0, 2.55, 0)),
      `+ ${displayName}${routedNote}`,
      drop.colorHex,
    );
    if (isHigh) {
      this.activityFeed?.push('LOOT', `Picked up ${drop.rarity.toUpperCase()} ${displayName}!${routedNote}`, drop.colorHex);
    }
    return true;
  }

  tryPickupNearest(player) {
    if (!this.nearestDrop) return false;
    const ok = this.collectDrop(this.nearestDrop, player);
    if (ok) this.nearestDrop = null;
    return ok;
  }

  _disposeDrop(drop) {
    this.scene.remove(drop.group);
    drop.core.material.dispose();
    drop.ring.material.dispose();
    drop.beam.material.dispose();
  }

  collectAllInRift(player) {
    for (let i = this.drops.length - 1; i >= 0; i--) {
      const d = this.drops[i];
      if (d.position.z > 290) {
        this.collectDrop(d, player);
      }
    }
    this.nearestDrop = null;
  }

  clearRiftDrops() {
    for (let i = this.drops.length - 1; i >= 0; i--) {
      const d = this.drops[i];
      if (d.position.z > 290) {
        this._disposeDrop(d);
        this.drops.splice(i, 1);
      }
    }
    this.nearestDrop = null;
  }

  update(dt, elapsed, player) {
    let best = null;
    let bestD = 4.6;

    for (let i = this.drops.length - 1; i >= 0; i--) {
      const d = this.drops[i];
      d.age += dt;
      d.life -= dt;
      if (d.life <= 0) {
        this._disposeDrop(d);
        this.drops.splice(i, 1);
        continue;
      }

      d.core.rotation.y = elapsed * 2.2 + i;
      d.core.position.y = 0.85 + Math.sin(elapsed * 3.4 + i) * 0.22;
      d.ring.scale.setScalar(1 + Math.sin(elapsed * 4 + i) * 0.12);

      if (!player.isDead && !player.uiModalOpen && d.age > 0.35) {
        const dist = Math.hypot(d.position.x - player.position.x, d.position.z - player.position.z);
        if (dist >= bestD && dist >= 2.65) continue;
        if (!this.terrain.hasLineOfSight(d.position, player.position, 0.12)) continue;
        // Smooth auto-pickup when running right over the loot beam!
        if (dist < 2.65) {
          this.collectDrop(d, player);
          continue;
        }
        if (dist < bestD) {
          bestD = dist;
          best = d;
        }
      }
    }

    this.nearestDrop = best;
    return best;
  }
}
