import * as THREE from 'three';
import { createNpcMesh } from '../world/ProceduralAssets.js';

export class NpcManager {
  constructor(scene, terrain) {
    this.scene = scene;
    this.terrain = terrain;
    this.nearestNpc = null;

    const specs = [
      {
        id: 'warden',
        name: 'Commander Sera',
        title: 'Outpost Warden · Quests',
        role: 'warden',
        x: -7.0,
        z: -4.2,
        yaw: 0.45,
        greeting: 'Welcome to Aegis Sanctuary, runner. Beyond these pylons the basin belongs to the mutants—gear up and bring back samples.',
      },
      {
        id: 'crafter',
        name: 'Forgemaster Kael',
        title: 'Artificer · Crafting Bench',
        role: 'crafter',
        x: 7.4,
        z: -4.8,
        yaw: -0.55,
        greeting: 'Bring me Cherenkov Moss, Fissile Quartz, and mutant chitin. I will temper them into blades and rad-sealed armor.',
      },
      {
        id: 'merchant',
        name: 'Broker Nyla',
        title: 'Quartermaster · Shop',
        role: 'merchant',
        x: 6.6,
        z: 5.5,
        yaw: -2.2,
        greeting: 'Need Bio-Sutures or Chelation Tonics before heading into the crater? I also pay top Isotope Shards for raw harvests.',
      },
      {
        id: 'medic',
        name: 'Medic Orin',
        title: 'Bio-Chemist · Heal & Lore',
        role: 'medic',
        x: -6.4,
        z: 5.4,
        yaw: 2.35,
        greeting: 'Step under the sanctuary emitter whenever you are irradiated. I can flush your system clean and share archived basin logs.',
      },
    ];

    this.npcs = specs.map((spec) => {
      const meshParts = createNpcMesh(spec.role);
      const y = terrain.getHeight(spec.x, spec.z);
      meshParts.root.position.set(spec.x, y, spec.z);
      meshParts.root.rotation.y = spec.yaw;
      scene.add(meshParts.root);
      return {
        ...spec,
        position: new THREE.Vector3(spec.x, y, spec.z),
        baseYaw: spec.yaw,
        meshParts,
      };
    });
  }

  update(dt, elapsed, playerPos) {
    let closest = null;
    let closestDist = 4.2;

    for (let i = 0; i < this.npcs.length; i++) {
      const npc = this.npcs[i];
      // Subtle idle breathing & rotating overhead beacon
      npc.meshParts.rig.position.y = Math.sin(elapsed * 2.2 + i) * 0.04;
      npc.meshParts.marker.rotation.y = elapsed * 2.0;
      npc.meshParts.marker.position.y = 2.85 + Math.sin(elapsed * 3.0 + i) * 0.14;

      const d = npc.position.distanceTo(playerPos);
      if (d < 6.5) {
        const targetYaw = Math.atan2(playerPos.x - npc.position.x, playerPos.z - npc.position.z);
        let diff = targetYaw - npc.meshParts.root.rotation.y;
        while (diff > Math.PI) diff -= Math.PI * 2;
        while (diff < -Math.PI) diff += Math.PI * 2;
        npc.meshParts.root.rotation.y += diff * Math.min(1, dt * 6);
      } else {
        let diff = npc.baseYaw - npc.meshParts.root.rotation.y;
        while (diff > Math.PI) diff -= Math.PI * 2;
        while (diff < -Math.PI) diff += Math.PI * 2;
        npc.meshParts.root.rotation.y += diff * Math.min(1, dt * 3);
      }

      if (d < closestDist) {
        closestDist = d;
        closest = npc;
      }
    }

    this.nearestNpc = closest;
    return closest;
  }
}
