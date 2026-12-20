import * as THREE from 'three';
import { createResourceNodeMesh } from '../world/ProceduralAssets.js?v=5.2';

export class HarvestSystem {
  constructor(scene, terrain, sound, hud, inventory, quests, vfx = null) {
    this.scene = scene;
    this.terrain = terrain;
    this.sound = sound;
    this.hud = hud;
    this.inventory = inventory;
    this.quests = quests;
    this.vfx = vfx;

    this.nodes = [];
    this.activeNode = null;
    this.channelProgress = 0;
    this.tickTimer = 0;
    this.moteTimer = 0;
    this.heldKeys = new Set();
    this.touchHolding = false;
    this.hasTarget = false;

    window.addEventListener('keydown', (e) => {
      if (e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA')) return;
      if (e.code === 'KeyE' || e.code === 'KeyF') this.heldKeys.add(e.code);
    });
    window.addEventListener('keyup', (e) => {
      if (e.code === 'KeyE' || e.code === 'KeyF') this.heldKeys.delete(e.code);
    });
    window.addEventListener('blur', () => {
      this.heldKeys.clear();
      this.touchHolding = false;
    });

    this._spawnInitialWorldNodes();
  }

  get holdingInteract() {
    return this.heldKeys.size > 0;
  }

  set holdingInteract(v) {
    if (!v) this.heldKeys.clear();
  }

  _spawnInitialWorldNodes() {
    const mossSpots = [
      // Near Sanctuary & Fallout Outskirts
      [34, 14], [48, 28], [62, 46], [78, 34], [54, 62], [32, -26],
      // Sunken Highway & Ash Wastes
      [-46, 18], [-72, 32], [-94, 52], [-18, 92], [28, 118], [4, 158],
      // Toxic Mire & Bunker 09 perimeter
      [-78, -68], [-102, -84], [-118, -102], [-34, -118],
    ];
    for (const [x, z] of mossSpots) {
      this.spawnNode('moss', new THREE.Vector3(x, 0, z));
    }

    const quartzSpots = [
      // Isotope Crater
      [88, -52], [102, -62], [116, -74], [96, -84], [122, -56],
      // Toxic Mire & Ruins
      [-92, -88], [-116, -98], [-114, 14],
      // Meltdown Reactor & Caldera
      [122, -134], [145, -142], [156, -168], [130, -178],
      [-14, -182], [18, -182], [26, 142], [-22, 148],
    ];
    for (const [x, z] of quartzSpots) {
      this.spawnNode('quartz', new THREE.Vector3(x, 0, z));
    }
  }

  spawnNode(kind, pos, customDrop = null) {
    const labels = {
      moss: 'Cherenkov Moss',
      quartz: 'Fissile Quartz',
      carcass: customDrop?.label || 'Mutant Isotope Core',
      boss_carcass: 'Apex Behemoth Core',
    };
    const durations = { moss: 1.25, quartz: 1.55, carcass: 1.3, boss_carcass: 1.8 };

    const safePos = new THREE.Vector3(pos.x, 0, pos.z);
    this.terrain.resolveObstacles(safePos, 1.0);
    const y = this.terrain.getHeight(safePos.x, safePos.z);
    const mesh = createResourceNodeMesh(kind);
    mesh.position.set(safePos.x, y, safePos.z);
    this.scene.add(mesh);

    this.nodes.push({
      kind,
      label: labels[kind],
      duration: durations[kind] || 1.4,
      position: new THREE.Vector3(safePos.x, y, safePos.z),
      mesh,
      depleted: false,
      respawnTimer: 0,
      oneShot: kind === 'carcass' || kind === 'boss_carcass',
      customDrop,
    });
  }

  interrupt() {
    this.channelProgress = 0;
    this.activeNode = null;
  }

  _nodeColor(kind) {
    if (kind === 'quartz') return 0x7ef2ff;
    if (kind === 'moss') return 0x5effa0;
    if (kind === 'boss_carcass') return 0xe085ff;
    return 0xc4ff5e;
  }

  _disposeMesh(root) {
    const seenGeo = new Set();
    const seenMat = new Set();
    root.traverse((obj) => {
      if (obj.geometry && !seenGeo.has(obj.geometry)) {
        seenGeo.add(obj.geometry);
        obj.geometry.dispose();
      }
      if (obj.material) {
        const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
        for (const m of mats) {
          if (m && !seenMat.has(m)) {
            seenMat.add(m);
            m.dispose();
          }
        }
      }
    });
  }

  _completeHarvest(node) {
    const labelPos = node.position.clone().add(new THREE.Vector3(0, 1.6, 0));

    if (node.kind === 'moss') {
      this.inventory.addItem('moss', 2);
      this.inventory.addShards(3);
      this.quests?.recordEvent('harvest', 'moss', 2);
      this.hud.spawnFloatingText(labelPos, '+2 Moss  +3 Shards', '#7affaa');
    } else if (node.kind === 'quartz') {
      this.inventory.addItem('quartz', 2);
      this.inventory.addShards(5);
      this.quests?.recordEvent('harvest', 'quartz', 2);
      this.hud.spawnFloatingText(labelPos, '+2 Quartz  +5 Shards', '#84f3ff');
    } else if (node.customDrop) {
      const parts = [];
      for (const [itemId, qty] of Object.entries(node.customDrop.items || {})) {
        this.inventory.addItem(itemId, qty);
        this.quests?.recordEvent('harvest', itemId, qty);
        const pretty = this.inventory.getItemDef?.(itemId)?.name || itemId.replaceAll('_', ' ');
        parts.push(`+${qty} ${pretty}`);
      }
      if (node.customDrop.shards) {
        this.inventory.addShards(node.customDrop.shards);
        parts.push(`+${node.customDrop.shards} Shards`);
      }
      this.hud.spawnFloatingText(labelPos, parts.join('  '), node.kind === 'boss_carcass' ? '#e59eff' : '#c9ff54');
    } else {
      this.inventory.addItem('gland', 1);
      this.inventory.addShards(8);
      this.quests?.recordEvent('harvest', 'gland', 1);
      this.hud.spawnFloatingText(labelPos, '+1 Rad Gland  +8 Shards', '#c9ff54');
    }

    this.vfx?.spawnHealBurst(node.position, this._nodeColor(node.kind), 18);
    this.sound.playHarvestDone();
    this.interrupt();

    if (node.oneShot) {
      this.scene.remove(node.mesh);
      this._disposeMesh(node.mesh);
      this.nodes = this.nodes.filter((n) => n !== node);
    } else {
      node.depleted = true;
      node.respawnTimer = 26;
      node.mesh.visible = false;
    }
  }

  update(dt, elapsed, player, blockedByNpc = false) {
    let nearest = null;
    let nearestDist = 3.2;

    for (const node of this.nodes) {
      if (node.depleted) {
        node.respawnTimer -= dt;
        if (node.respawnTimer <= 0) {
          node.depleted = false;
          node.mesh.visible = true;
        }
        continue;
      }

      if (node.kind === 'carcass' || node.kind === 'boss_carcass') {
        const baseY = node.kind === 'boss_carcass' ? 1.0 : 0.72;
        node.mesh.children[0].position.y = baseY + Math.sin(elapsed * 3.5) * 0.14;
        node.mesh.children[0].rotation.y = elapsed * 1.4;
      }

      const d = Math.hypot(player.position.x - node.position.x, player.position.z - node.position.z);
      if (d < nearestDist) {
        nearestDist = d;
        nearest = node;
      }
    }

    if (player.uiModalOpen) {
      this.holdingInteract = false;
      this.touchHolding = false;
      this.hasTarget = false;
      this.interrupt();
      this.hud.updateInteractPrompt(null, 0);
      return;
    }

    if (blockedByNpc || !nearest || player.isDead || player.dodgeTimer > 0) {
      this.hasTarget = false;
      this.interrupt();
      if (!blockedByNpc) this.hud.updateInteractPrompt(null, 0);
      return;
    }

    this.hasTarget = true;
    if (this.holdingInteract || this.touchHolding) {
      if (this.activeNode !== nearest) {
        this.activeNode = nearest;
        this.channelProgress = 0;
      }
      this.channelProgress += dt / nearest.duration;
      this.tickTimer -= dt;
      if (this.tickTimer <= 0) {
        this.sound.playHarvestTick();
        this.tickTimer = 0.24;
      }
      this.moteTimer -= dt;
      if (this.moteTimer <= 0) {
        this.moteTimer = 0.08;
        this.vfx?.spawnHarvestMote(nearest.position, player.position, this._nodeColor(nearest.kind));
      }
      if (this.channelProgress >= 1) {
        this._completeHarvest(nearest);
        this.hasTarget = false;
        this.hud.updateInteractPrompt(null, 0);
        return;
      }
    } else {
      this.channelProgress = Math.max(0, this.channelProgress - dt * 2);
    }

    this.hud.updateInteractPrompt({ type: 'harvest', label: nearest.label }, this.channelProgress);
  }
}
