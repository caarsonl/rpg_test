import * as THREE from 'three';
import { createResourceNodeMesh } from '../world/ProceduralAssets.js';

export class HarvestSystem {
  constructor(scene, terrain, sound, hud) {
    this.scene = scene;
    this.terrain = terrain;
    this.sound = sound;
    this.hud = hud;

    this.inventory = { moss: 0, quartz: 0, gland: 0, shards: 0 };
    this.nodes = [];
    this.activeNode = null;
    this.channelProgress = 0;
    this.tickTimer = 0;
    this.holdingInteract = false;
    this.touchHolding = false;
    this.hasTarget = false;

    window.addEventListener('keydown', (e) => {
      if (e.code === 'KeyE' || e.code === 'KeyF') this.holdingInteract = true;
    });
    window.addEventListener('keyup', (e) => {
      if (e.code === 'KeyE' || e.code === 'KeyF') this.holdingInteract = false;
    });
    window.addEventListener('blur', () => {
      this.holdingInteract = false;
      this.touchHolding = false;
    });

    this.spawnNode('moss', new THREE.Vector3(6.5, 0, -4.5));
    this.spawnNode('quartz', new THREE.Vector3(16.5, 0, -14.5));
  }

  spawnNode(kind, pos) {
    const labels = {
      moss: 'Cherenkov Moss',
      quartz: 'Fissile Quartz',
      carcass: 'Stalker Isotope Core',
    };
    const durations = { moss: 1.4, quartz: 1.7, carcass: 1.5 };

    const y = this.terrain.getHeight(pos.x, pos.z);
    const mesh = createResourceNodeMesh(kind);
    mesh.position.set(pos.x, y, pos.z);
    this.scene.add(mesh);

    this.nodes.push({
      kind,
      label: labels[kind],
      duration: durations[kind],
      position: new THREE.Vector3(pos.x, y, pos.z),
      mesh,
      depleted: false,
      respawnTimer: 0,
      oneShot: kind === 'carcass',
    });
  }

  interrupt() {
    this.channelProgress = 0;
    this.activeNode = null;
  }

  _completeHarvest(node) {
    if (node.kind === 'moss') {
      this.inventory.moss += 2;
      this.inventory.shards += 1;
      this.hud.spawnFloatingText(node.position.clone().add(new THREE.Vector3(0, 1.5, 0)), '+2 Moss  +1 Shard', '#7affaa');
    } else if (node.kind === 'quartz') {
      this.inventory.quartz += 2;
      this.inventory.shards += 2;
      this.hud.spawnFloatingText(node.position.clone().add(new THREE.Vector3(0, 1.5, 0)), '+2 Quartz  +2 Shards', '#84f3ff');
    } else {
      this.inventory.gland += 1;
      this.inventory.shards += 4;
      this.hud.spawnFloatingText(node.position.clone().add(new THREE.Vector3(0, 1.5, 0)), '+1 Rad Gland  +4 Shards', '#c9ff54');
    }

    this.sound.playHarvestDone();
    this.hud.updateInventory(this.inventory);
    this.interrupt();

    if (node.oneShot) {
      this.scene.remove(node.mesh);
      this.nodes = this.nodes.filter((n) => n !== node);
    } else {
      node.depleted = true;
      node.respawnTimer = 20;
      node.mesh.visible = false;
    }
  }

  update(dt, elapsed, player) {
    let nearest = null;
    let nearestDist = 3.1;

    for (const node of this.nodes) {
      if (node.depleted) {
        node.respawnTimer -= dt;
        if (node.respawnTimer <= 0) {
          node.depleted = false;
          node.mesh.visible = true;
        }
        continue;
      }

      if (node.kind === 'carcass') {
        node.mesh.children[0].position.y = 0.65 + Math.sin(elapsed * 3.5) * 0.14;
        node.mesh.children[0].rotation.y = elapsed * 1.4;
      }

      const d = player.position.distanceTo(node.position);
      if (d < nearestDist) {
        nearestDist = d;
        nearest = node;
      }
    }

    if (!nearest || player.isDead || player.dodgeTimer > 0) {
      this.hasTarget = false;
      this.interrupt();
      this.hud.updateHarvestPrompt(null, 0);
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
        this.tickTimer = 0.25;
      }
      if (this.channelProgress >= 1) {
        this._completeHarvest(nearest);
        this.hasTarget = false;
        this.hud.updateHarvestPrompt(null, 0);
        return;
      }
    } else {
      this.channelProgress = Math.max(0, this.channelProgress - dt * 2);
    }

    this.hud.updateHarvestPrompt(nearest.label, this.channelProgress);
  }
}
