import * as THREE from 'three';
import { RARITY_COLORS, ITEMS } from '../data/GameData.js?v=5.1';

export class InteractiveProps {
  constructor(scene, terrain, sound, hud, inventory, progression, vfx) {
    this.scene = scene;
    this.terrain = terrain;
    this.sound = sound;
    this.hud = hud;
    this.inventory = inventory;
    this.progression = progression;
    this.vfx = vfx;

    this.barrels = [];
    this.chests = [];
    this.lootDrops = [];
    this.nearestChest = null;
    this.lootOrbGeo = new THREE.OctahedronGeometry(0.38, 0);
    this.lootBeamGeo = new THREE.CylinderGeometry(0.08, 0.28, 1.0, 8, 1, true);

    this._buildBarrels();
    this._buildChests();
  }

  _buildBarrels() {
    const bodyGeo = new THREE.CylinderGeometry(0.55, 0.58, 1.45, 10);
    const bandGeo = new THREE.CylinderGeometry(0.58, 0.58, 0.34, 10);
    const capGeo = new THREE.CylinderGeometry(0.42, 0.42, 0.12, 10);

    const bodyMat = new THREE.MeshStandardMaterial({ color: 0x2e3528, metalness: 0.45, roughness: 0.5 });
    const hazardMat = new THREE.MeshStandardMaterial({
      color: 0xd9f035,
      emissive: 0x7eff24,
      emissiveIntensity: 0.9,
      roughness: 0.4,
    });
    const glowCapMat = new THREE.MeshStandardMaterial({
      color: 0x9dff4a,
      emissive: 0x76ff24,
      emissiveIntensity: 2.2,
    });

    const coords = [
      // Fallout Outskirts
      [52, 26], [68, 42], [86, 30], [74, 62],
      // Sunken Highway Ruins
      [-74, 18], [-94, 24], [-112, 34], [-88, 52], [-108, -8],
      // Isotope Crater
      [92, -54], [116, -58], [102, -82], [122, -78],
      // Toxic Mire
      [-92, -74], [-116, -86], [-102, -108], [-122, -102],
      // Meltdown Reactor
      [126, -142], [148, -140], [160, -162], [134, -172],
      // Ash Wastes South
      [-12, 118], [22, 132], [38, 152], [-8, 162],
      // Caldera Approach
      [-10, -183], [10, -183],
    ];

    coords.forEach(([x, z], idx) => {
      const safePos = new THREE.Vector3(x, 0, z);
      this.terrain.resolveObstacles(safePos, 1.0);
      const y = this.terrain.getHeight(safePos.x, safePos.z);
      const group = new THREE.Group();
      group.position.set(safePos.x, y, safePos.z);

      const b = new THREE.Mesh(bodyGeo, bodyMat);
      b.position.y = 0.72;
      b.castShadow = true;
      group.add(b);

      const band = new THREE.Mesh(bandGeo, hazardMat);
      band.position.y = 0.78;
      group.add(band);

      const cap = new THREE.Mesh(capGeo, glowCapMat);
      cap.position.y = 1.48;
      group.add(cap);

      this.scene.add(group);
      this.barrels.push({
        id: `barrel_${idx}`,
        mesh: group,
        position: new THREE.Vector3(safePos.x, y, safePos.z),
        alive: true,
        respawnTimer: 0,
      });
    });
  }

  _buildChests() {
    const baseGeo = new THREE.BoxGeometry(1.5, 0.9, 1.0);
    const lidGeo = new THREE.BoxGeometry(1.56, 0.25, 1.06);
    const stripGeo = new THREE.BoxGeometry(1.58, 0.14, 0.18);

    const coords = [
      { x: 64, z: 28, tier: 1 },
      { x: 94, z: 54, tier: 2 },
      { x: -76, z: 8, tier: 2 },
      { x: -124, z: 38, tier: 3 },
      { x: -94, z: 68, tier: 3 },
      { x: 122, z: -48, tier: 4 },
      { x: 96, z: -88, tier: 4 },
      { x: -94, z: -76, tier: 5 },
      { x: -128, z: -106, tier: 5 },
      { x: 24, z: 138, tier: 3 },
      { x: -24, z: 156, tier: 4 },
      { x: 46, z: 168, tier: 4 },
      { x: 132, z: -146, tier: 7 },
      { x: 166, z: -168, tier: 8 },
      { x: -18, z: -198, tier: 8 },
      { x: 18, z: -198, tier: 9 },
    ];

    coords.forEach((c, idx) => {
      const safePos = new THREE.Vector3(c.x, 0, c.z);
      this.terrain.resolveObstacles(safePos, 1.0);
      const y = this.terrain.getHeight(safePos.x, safePos.z);
      const group = new THREE.Group();
      group.position.set(safePos.x, y, safePos.z);

      const isHigh = c.tier >= 6;
      const bodyMat = new THREE.MeshStandardMaterial({ color: isHigh ? 0x3b2c4a : 0x394a48, metalness: 0.55, roughness: 0.38 });
      const glowColor = isHigh ? 0xffb84d : 0x68fff0;
      const glowMat = new THREE.MeshStandardMaterial({
        color: glowColor,
        emissive: glowColor,
        emissiveIntensity: 2.2,
      });

      const base = new THREE.Mesh(baseGeo, bodyMat);
      base.position.y = 0.45;
      base.castShadow = true;
      group.add(base);

      const lid = new THREE.Mesh(lidGeo, bodyMat);
      lid.position.y = 1.0;
      group.add(lid);

      const strip = new THREE.Mesh(stripGeo, glowMat);
      strip.position.set(0, 0.84, 0.48);
      group.add(strip);

      const beacon = new THREE.Mesh(
        new THREE.CylinderGeometry(0.14, 0.45, 7.5, 8, 1, true),
        new THREE.MeshBasicMaterial({
          color: glowColor,
          transparent: true,
          opacity: 0.24,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
          side: THREE.DoubleSide,
        }),
      );
      beacon.position.y = 4.2;
      group.add(beacon);

      this.scene.add(group);
      this.chests.push({
        id: `chest_${idx}`,
        tier: c.tier,
        mesh: group,
        beacon,
        position: new THREE.Vector3(c.x, y, c.z),
        opened: false,
        respawnTimer: 0,
      });
    });
  }

  detonateBarrel(barrel, enemies, player) {
    if (!barrel || !barrel.alive) return false;
    barrel.alive = false;
    barrel.respawnTimer = 42;
    barrel.mesh.visible = false;

    const pos = barrel.position;
    const blastRadius = 10.5;
    this.vfx?.spawnSurgeBurst(pos, blastRadius - 0.35);
    this.vfx?.spawnHitSparks(pos.clone().add(new THREE.Vector3(0, 1.2, 0)), 0x9dff4a, true);
    this.vfx?.addCameraShake(0.22, pos, 24);
    this.sound?.playBossSlam();
    this.hud?.spawnFloatingText(pos.clone().add(new THREE.Vector3(0, 2.4, 0)), 'RAD BLAST!', '#a8ff4a');

    const dmg = Math.round((player?.stats?.atk || 24) * 2.8 + 45);
    for (const enemy of enemies || []) {
      if (enemy.isDead) continue;
      const d = Math.hypot(enemy.position.x - pos.x, enemy.position.z - pos.z);
      if (d <= blastRadius + (enemy.radius || 0.7)) {
        enemy.takeDamage(dmg, pos, 3.2, true);
        this.vfx?.spawnHitSparks(enemy.position.clone().add(new THREE.Vector3(0, 1.2, 0)), 0x9dff4a, true);
      }
    }

    // Chain-detonate any adjacent barrel within 7.2 units!
    for (const other of this.barrels) {
      if (other.alive && Math.hypot(other.position.x - pos.x, other.position.z - pos.z) < 7.2) {
        this.detonateBarrel(other, enemies, player);
      }
    }

    this.progression?.recordActivity('barrel', 'any', 1);
    return true;
  }

  checkBarrelHit(hitPos, radius, enemies, player) {
    let detonated = false;
    for (const b of this.barrels) {
      if (!b.alive) continue;
      const dx = b.position.x - hitPos.x;
      const dz = b.position.z - hitPos.z;
      const maxD = radius + 0.85;
      if (dx * dx + dz * dz <= maxD * maxD) {
        this.detonateBarrel(b, enemies, player);
        detonated = true;
      }
    }
    return detonated;
  }

  openChest(chest, player) {
    if (!chest || chest.opened) return false;
    chest.opened = true;
    chest.respawnTimer = 110;
    chest.mesh.visible = false;

    const luck = (player?.stats?.lootMult || 1) - 1;
    const shardGain = Math.round((32 + chest.tier * 16) * (player?.stats?.lootMult || 1));
    const gear = this.inventory.rollGearDrop(chest.tier + 1, chest.tier >= 6, luck + 0.35);
    this.inventory.addShards(shardGain);
    this.inventory.addItem('scrap_alloy', 1 + Math.floor(chest.tier / 3));
    if (chest.tier >= 6) this.inventory.addItem('reactor_cell', 1);
    else this.inventory.addItem(chest.tier >= 3 ? 'quartz' : 'moss', 2);

    this.sound?.playLevelUp();
    this.vfx?.spawnHealBurst(chest.position, 0xffd56e, 26);
    const rarityCol = RARITY_COLORS[gear?.rarity || 'rare'] || '#ffe475';
    this.hud?.spawnFloatingText(
      chest.position.clone().add(new THREE.Vector3(0, 2.5, 0)),
      `+${shardGain}◈ · ${gear?.name || 'Supply Cache'}!`,
      rarityCol,
    );
    this.playerXpSafe(player, 45 + chest.tier * 18);
    this.progression?.recordActivity('chest', 'any', 1);
    this.progression?.addReputation(25);
    return true;
  }

  playerXpSafe(player, xp) {
    if (player && !player.isDead) player.gainXp(xp);
  }

  spawnLootDrop(pos, { shards = 0, items = null, gear = null, rarity = 'uncommon' }) {
    const colHex = RARITY_COLORS[gear?.rarity || rarity] || '#6ef29b';
    const col = new THREE.Color(colHex);
    const dropPos = new THREE.Vector3(
      pos.x + (Math.random() - 0.5) * 2.2,
      0,
      pos.z + (Math.random() - 0.5) * 2.2,
    );
    this.terrain.resolveObstacles(dropPos, 0.45);
    dropPos.y = this.terrain.getHeight(dropPos.x, dropPos.z);
    const group = new THREE.Group();
    group.position.copy(dropPos);

    const orb = new THREE.Mesh(
      this.lootOrbGeo,
      new THREE.MeshBasicMaterial({ color: col }),
    );
    orb.position.y = 0.65;
    group.add(orb);

    const beamHeight = gear ? 6.2 : 3.2;
    const beam = new THREE.Mesh(
      this.lootBeamGeo,
      new THREE.MeshBasicMaterial({
        color: col,
        transparent: true,
        opacity: gear ? 0.52 : 0.28,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        side: THREE.DoubleSide,
      }),
    );
    beam.scale.y = beamHeight;
    beam.position.y = beamHeight * 0.5;
    group.add(beam);

    this.scene.add(group);
    this.lootDrops.push({
      mesh: group,
      orb,
      beam,
      position: group.position.clone(),
      shards,
      items,
      gear,
      colHex,
      life: 65,
    });
  }

  _disposeLootDrop(drop) {
    this.scene.remove(drop.mesh);
    drop.orb?.material?.dispose();
    drop.beam?.material?.dispose();
  }

  collectAllInRift(player) {
    for (let i = this.lootDrops.length - 1; i >= 0; i--) {
      const drop = this.lootDrops[i];
      if (drop.position.z > 290) {
        this._collectLoot(drop, player);
        this._disposeLootDrop(drop);
        this.lootDrops.splice(i, 1);
      }
    }
  }

  clearRiftDrops() {
    for (let i = this.lootDrops.length - 1; i >= 0; i--) {
      const drop = this.lootDrops[i];
      if (drop.position.z > 290) {
        this._disposeLootDrop(drop);
        this.lootDrops.splice(i, 1);
      }
    }
  }

  _collectLoot(drop, player) {
    const parts = [];
    if (drop.shards > 0) {
      const mult = player?.stats?.lootMult || 1;
      const amt = Math.round(drop.shards * mult);
      this.inventory.addShards(amt);
      parts.push(`+${amt}◈`);
    }
    if (drop.items) {
      for (const [id, qty] of Object.entries(drop.items)) {
        this.inventory.addItem(id, qty);
        parts.push(`+${qty} ${ITEMS[id]?.name || id.replaceAll('_', ' ')}`);
      }
    }
    if (drop.gear) {
      parts.push(drop.gear.name);
    }
    this.sound?.playCoin();
    this.vfx?.spawnHealBurst(drop.position, new THREE.Color(drop.colHex).getHex(), 10);
    this.hud?.spawnFloatingText(
      player.position.clone().add(new THREE.Vector3(0, 2.4, 0)),
      parts.join(' · ') || 'LOOT',
      drop.colHex,
    );
  }

  tryInteractNearestChest(player) {
    if (!this.nearestChest || player.isDead) return false;
    return this.openChest(this.nearestChest, player);
  }

  update(dt, elapsed, player, dronePos = null) {
    for (const b of this.barrels) {
      if (!b.alive) {
        b.respawnTimer -= dt;
        if (b.respawnTimer <= 0) {
          b.alive = true;
          b.mesh.visible = true;
        }
      }
    }

    this.nearestChest = null;
    let bestChestDist = 4.2;
    for (const c of this.chests) {
      if (c.opened) {
        c.respawnTimer -= dt;
        if (c.respawnTimer <= 0) {
          c.opened = false;
          c.mesh.visible = true;
        }
        continue;
      }
      c.beacon.material.opacity = 0.18 + Math.sin(elapsed * 3 + c.tier) * 0.08;
      const d = Math.hypot(c.position.x - player.position.x, c.position.z - player.position.z);
      if (d < bestChestDist) {
        bestChestDist = d;
        this.nearestChest = c;
      }
    }

    // Loot beam animation + auto-vacuum toward player (or Companion Drone!)
    for (let i = this.lootDrops.length - 1; i >= 0; i--) {
      const drop = this.lootDrops[i];
      drop.life -= dt;
      drop.orb.rotation.y += dt * 3.0;
      drop.orb.position.y = 0.65 + Math.sin(elapsed * 4 + i) * 0.16;

      let dPlayer = Math.hypot(drop.position.x - player.position.x, drop.position.z - player.position.z);
      const dDrone = dronePos ? Math.hypot(drop.position.x - dronePos.x, drop.position.z - dronePos.z) : 999;

      // Magnetic pull within 9.5 units (blocked by solid walls)
      if (!player.isDead && !player.uiModalOpen && (dPlayer < 9.5 || dDrone < 8.0) && dPlayer > 0.001) {
        const pullDir = player.position.clone().sub(drop.position).setY(0);
        if (pullDir.lengthSq() > 0.0001) {
          pullDir.normalize();
          const step = Math.min(dPlayer, 15 * dt);
          const nextX = drop.position.x + pullDir.x * step;
          const nextZ = drop.position.z + pullDir.z * step;
          if (!this.terrain.isPointBlocked(nextX, nextZ, 0.2)) {
            drop.position.x = nextX;
            drop.position.z = nextZ;
            drop.position.y = this.terrain.getHeight(nextX, nextZ);
            drop.mesh.position.copy(drop.position);
            dPlayer = Math.hypot(drop.position.x - player.position.x, drop.position.z - player.position.z);
          }
        }
      }

      if (!player.isDead && !player.uiModalOpen && dPlayer < 2.2) {
        this._collectLoot(drop, player);
        this._disposeLootDrop(drop);
        this.lootDrops.splice(i, 1);
      } else if (drop.life <= 0) {
        this._disposeLootDrop(drop);
        this.lootDrops.splice(i, 1);
      }
    }
  }
}
