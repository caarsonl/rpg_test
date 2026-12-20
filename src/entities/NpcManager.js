import * as THREE from 'three';
import { createNpcMesh } from '../world/ProceduralAssets.js?v=5.2';

export class NpcManager {
  constructor(scene, terrain) {
    this.scene = scene;
    this.terrain = terrain;
    this.nearestNpc = null;

    const specs = [
      // Aegis Sanctuary (Central Safe Town)
      {
        id: 'warden',
        name: 'Commander Sera',
        title: 'Outpost Warden · Quests & Bounties',
        role: 'warden',
        x: -7.5,
        z: -5.2,
        yaw: 0.45,
        greeting: 'Welcome to Aegis Sanctuary, runner. The basin stretches miles in every direction—summon your Hover-Skiff (V), link Fast-Travel Beacons, and hunt the four Titans.',
      },
      {
        id: 'crafter',
        name: 'Forgemaster Kael',
        title: 'Artificer · Forge & Upgrade (+1 to +5)',
        role: 'crafter',
        x: 7.8,
        z: -5.4,
        yaw: -0.55,
        greeting: 'Bring me Fissile Quartz, Meltdown Fuel Cells, and Salvaged Alloy. I can forge affix gear and enhance your weapons up to +5.',
      },
      {
        id: 'merchant',
        name: 'Broker Nyla',
        title: 'Quartermaster · Shop & Salvage',
        role: 'merchant',
        x: 7.4,
        z: 6.2,
        yaw: -2.2,
        greeting: 'Stock up on Bio-Sutures and Chelation Tonics before riding into Fallout Storms! I also buy surplus loot for top Shards.',
      },
      {
        id: 'medic',
        name: 'Medic Orin',
        title: 'Bio-Chemist · Heal, Class & Lore',
        role: 'medic',
        x: -7.2,
        z: 6.0,
        yaw: 2.35,
        greeting: 'Need a full Radiation flush or class recalibration? Step inside the Sanctuary shield anytime.',
      },
      // Bunker 09 Forward Outpost (Northern Safe Town at -16, -138)
      {
        id: 'bunker_quartermaster',
        name: 'Ranger Vance',
        title: 'Bunker 09 Quartermaster · Shop & Forge',
        role: 'merchant',
        x: -11.0,
        z: -137.5,
        yaw: -1.6,
        greeting: 'You made it to Bunker 09! Restock tonics or upgrade your kit before pushing into the Meltdown Reactor or the Apex Caldera.',
      },
      {
        id: 'bunker_medic',
        name: 'Doc Lin',
        title: 'Bunker 09 Field Medic · Free Purge',
        role: 'medic',
        x: -21.5,
        z: -137.5,
        yaw: 1.5,
        greeting: 'Northern radiation hits hard. Let me purge your isotope load for free before your next boss run.',
      },
    ];

    this.npcs = specs.map((spec) => {
      const meshParts = createNpcMesh(spec.role);
      const y = terrain.getHeight(spec.x, spec.z);
      meshParts.root.position.set(spec.x, y, spec.z);
      meshParts.root.rotation.y = spec.yaw;
      scene.add(meshParts.root);
      terrain._addCircleObstacle?.(spec.x, spec.z, 0.55);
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
    let closestDist = 4.4;

    for (let i = 0; i < this.npcs.length; i++) {
      const npc = this.npcs[i];
      const d = Math.hypot(npc.position.x - playerPos.x, npc.position.z - playerPos.z);
      if (d > 90) continue;

      npc.meshParts.rig.position.y = Math.sin(elapsed * 2.2 + i) * 0.04;
      npc.meshParts.marker.rotation.y = elapsed * 2.0;
      npc.meshParts.marker.position.y = 2.85 + Math.sin(elapsed * 3.0 + i) * 0.14;

      if (d < 7.0) {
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
