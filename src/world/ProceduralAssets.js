import * as THREE from 'three';
import {
  createGroundPbr,
  createPlazaPbr,
  createConcretePbr,
  createArmorPbr,
  createContactShadowTexture,
  createSoftGlowTexture,
} from '../graphics/PbrTextures.js?v=5.2';
import { StaticBatcher } from '../graphics/GeometryMerge.js?v=5.1';

export function createGroundTexture() {
  return createGroundPbr().map;
}

export function createPlazaTexture() {
  return createPlazaPbr().map;
}

export function createConcreteTexture() {
  return createConcretePbr().map;
}

function addContactShadow(parent, radius = 0.85) {
  const shadow = new THREE.Mesh(
    new THREE.PlaneGeometry(radius * 2, radius * 2),
    new THREE.MeshBasicMaterial({
      map: createContactShadowTexture(),
      transparent: true,
      depthWrite: false,
      opacity: 0.72,
    }),
  );
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.03;
  parent.add(shadow);
  return shadow;
}

export function createScavengerMesh() {
  const root = new THREE.Group();
  const rig = new THREE.Group();
  root.add(rig);

  addContactShadow(root, 0.85);
  const armorPbr = createArmorPbr();

  const coatMat = new THREE.MeshStandardMaterial({
    color: 0x4c695d,
    roughness: 0.70,
    metalness: 0.14,
  });
  const trimMat = new THREE.MeshStandardMaterial({
    color: 0x334440,
    roughness: 0.76,
    metalness: 0.22,
  });
  const armorMat = new THREE.MeshStandardMaterial({
    color: 0x8ea09c,
    map: armorPbr.map,
    normalMap: armorPbr.normalMap,
    normalScale: new THREE.Vector2(0.75, 0.75),
    roughnessMap: armorPbr.roughnessMap,
    metalness: 0.58,
    roughness: 0.36,
  });
  const leatherMat = new THREE.MeshStandardMaterial({
    color: 0x624a38,
    roughness: 0.80,
    metalness: 0.08,
  });
  const visorMat = new THREE.MeshStandardMaterial({
    color: 0x8effd4,
    emissive: 0x3df5b4,
    emissiveIntensity: 1.9,
    roughness: 0.14,
    metalness: 0.2,
  });
  const bladeMat = new THREE.MeshStandardMaterial({
    color: 0xe2eef2,
    emissive: 0x2e756a,
    emissiveIntensity: 0.60,
    metalness: 0.80,
    roughness: 0.20,
  });
  const bladeEdgeMat = new THREE.MeshStandardMaterial({
    color: 0x8effdf,
    emissive: 0x58ffd0,
    emissiveIntensity: 1.75,
    roughness: 0.15,
  });

  // Build static upper body + pack + helmet into a temporary group, then batch by material
  const staticBody = new THREE.Group();

  const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.30, 0.76, 8), coatMat);
  torso.scale.set(1.12, 1, 0.72);
  torso.position.y = 1.32;
  torso.castShadow = true;
  staticBody.add(torso);

  const chest = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.44, 0.46), armorMat);
  chest.position.set(0, 1.44, 0.03);
  chest.castShadow = true;
  staticBody.add(chest);

  const chestCore = new THREE.Mesh(new THREE.OctahedronGeometry(0.065, 0), visorMat);
  chestCore.position.set(0, 1.47, 0.27);
  staticBody.add(chestCore);

  const belt = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.13, 0.44), leatherMat);
  belt.position.y = 0.96;
  staticBody.add(belt);

  const buckle = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.11, 0.06), armorMat);
  buckle.position.set(0, 0.96, 0.22);
  staticBody.add(buckle);

  for (const side of [-1, 1]) {
    const pouch = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.18, 0.16), leatherMat);
    pouch.position.set(side * 0.34, 0.94, 0.06);
    staticBody.add(pouch);
  }

  const collar = new THREE.Mesh(new THREE.TorusGeometry(0.23, 0.085, 6, 10), trimMat);
  collar.rotation.x = Math.PI / 2;
  collar.position.set(0, 1.72, 0);
  staticBody.add(collar);

  for (const side of [-1, 1]) {
    const pad = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.21, 0.24, 6), armorMat);
    pad.position.set(side * 0.46, 1.60, 0);
    pad.rotation.z = side * -0.45;
    pad.castShadow = true;
    staticBody.add(pad);

    const padTrim = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.05, 0.32), trimMat);
    padTrim.position.set(side * 0.48, 1.50, 0);
    padTrim.rotation.z = side * -0.25;
    staticBody.add(padTrim);
  }

  const packGroup = new THREE.Group();
  packGroup.position.set(0, 1.38, -0.32);
  const packFrame = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.58, 0.24), armorMat);
  packFrame.castShadow = true;
  packGroup.add(packFrame);

  const packTop = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.12, 0.28), trimMat);
  packTop.position.y = 0.31;
  packGroup.add(packTop);

  for (const side of [-1, 1]) {
    const cell = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.38, 6), visorMat);
    cell.position.set(side * 0.15, 0.02, -0.14);
    packGroup.add(cell);

    const capTop = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.068, 0.05, 6), trimMat);
    capTop.position.set(side * 0.15, 0.22, -0.14);
    const capBot = capTop.clone();
    capBot.position.y = -0.18;
    packGroup.add(capTop, capBot);
  }

  const antenna = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.02, 0.52, 5), armorMat);
  antenna.position.set(-0.22, 0.52, -0.02);
  antenna.rotation.z = 0.14;
  packGroup.add(antenna);

  const antennaTip = new THREE.Mesh(new THREE.OctahedronGeometry(0.036, 0), visorMat);
  antennaTip.position.set(-0.255, 0.78, -0.02);
  packGroup.add(antennaTip);
  staticBody.add(packGroup);

  const headGroup = new THREE.Group();
  headGroup.position.set(0, 1.98, 0);
  const helmet = new THREE.Mesh(new THREE.IcosahedronGeometry(0.27, 1), armorMat);
  helmet.scale.set(0.95, 1.04, 1.08);
  helmet.castShadow = true;
  headGroup.add(helmet);

  const crest = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.1, 0.42), trimMat);
  crest.position.set(0, 0.24, -0.02);
  headGroup.add(crest);

  const visor = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.11, 0.18), visorMat);
  visor.position.set(0, 0.03, 0.19);
  headGroup.add(visor);

  for (const side of [-1, 1]) {
    const filter = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.12, 6), trimMat);
    filter.rotation.x = Math.PI / 2;
    filter.rotation.z = side * 0.35;
    filter.position.set(side * 0.15, -0.1, 0.22);
    headGroup.add(filter);
  }
  staticBody.add(headGroup);

  const bodyBatch = new StaticBatcher();
  bodyBatch.addGroup(staticBody);
  bodyBatch.buildInto(rig);

  // Flowing split duster coat tails (batched into 1 mesh inside animated cape pivot)
  const cape = new THREE.Group();
  cape.position.set(0, 0.95, -0.18);
  const capeTemp = new THREE.Group();
  const tailLeft = new THREE.Mesh(new THREE.BoxGeometry(0.27, 0.62, 0.06), coatMat);
  tailLeft.position.set(-0.16, -0.30, -0.02);
  tailLeft.rotation.x = 0.14;
  const tailRight = new THREE.Mesh(new THREE.BoxGeometry(0.27, 0.62, 0.06), coatMat);
  tailRight.position.set(0.16, -0.30, -0.02);
  tailRight.rotation.x = 0.14;
  capeTemp.add(tailLeft, tailRight);
  const capeBatch = new StaticBatcher();
  capeBatch.addGroup(capeTemp);
  capeBatch.buildInto(cape);
  rig.add(cape);

  // Articulated Left Arm
  const leftArm = new THREE.Group();
  leftArm.position.set(-0.46, 1.54, 0);
  const lUpper = new THREE.Mesh(new THREE.CylinderGeometry(0.095, 0.085, 0.36, 6), coatMat);
  lUpper.position.y = -0.18;
  const lGauntlet = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.34, 0.16), armorMat);
  lGauntlet.position.set(0, -0.48, 0.04);
  leftArm.add(lUpper, lGauntlet);
  rig.add(leftArm);

  // Articulated Legs (batched per leg for minimal draw calls)
  const makeLeg = (xOffset) => {
    const legGroup = new THREE.Group();
    legGroup.position.set(xOffset, 0.92, 0);
    const tmp = new THREE.Group();

    const thigh = new THREE.Mesh(new THREE.CylinderGeometry(0.125, 0.105, 0.46, 6), trimMat);
    thigh.position.y = -0.23;
    thigh.castShadow = true;
    tmp.add(thigh);

    const knee = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.14, 0.16), armorMat);
    knee.position.set(0, -0.44, 0.06);
    tmp.add(knee);

    const shin = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.095, 0.38, 6), armorMat);
    shin.position.y = -0.66;
    tmp.add(shin);

    const boot = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.14, 0.34), leatherMat);
    boot.position.set(0, -0.84, 0.06);
    tmp.add(boot);

    const b = new StaticBatcher();
    b.addGroup(tmp);
    b.buildInto(legGroup);
    return legGroup;
  };

  const leftLeg = makeLeg(-0.19);
  const rightLeg = makeLeg(0.19);
  rig.add(leftLeg, rightLeg);

  // Weapon Arm + Sculpted Sci-Fi Cleaver/Glaive (batched inside weaponPivot)
  const weaponPivot = new THREE.Group();
  weaponPivot.position.set(0.46, 1.48, 0.08);
  rig.add(weaponPivot);

  const wTemp = new THREE.Group();
  const rUpper = new THREE.Mesh(new THREE.CylinderGeometry(0.095, 0.085, 0.34, 6), coatMat);
  rUpper.position.set(0, -0.14, 0.04);
  rUpper.rotation.x = -0.35;
  wTemp.add(rUpper);

  const rGauntlet = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.32, 0.16), armorMat);
  rGauntlet.position.set(0, -0.28, 0.24);
  rGauntlet.rotation.x = -Math.PI * 0.4;
  wTemp.add(rGauntlet);

  const weaponGroup = new THREE.Group();
  weaponGroup.position.set(0, -0.22, 0.34);

  const hilt = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.04, 0.56, 6), leatherMat);
  hilt.rotation.x = Math.PI / 2;
  hilt.position.z = 0.04;
  weaponGroup.add(hilt);

  const guard = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.1, 0.09), armorMat);
  guard.position.z = 0.32;
  weaponGroup.add(guard);

  const bladeCore = new THREE.Mesh(new THREE.BoxGeometry(0.065, 0.22, 1.15), bladeMat);
  bladeCore.position.set(0, 0.03, 0.92);
  bladeCore.castShadow = true;
  weaponGroup.add(bladeCore);

  const bladeEdge = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.075, 1.18), bladeEdgeMat);
  bladeEdge.position.set(0, 0.14, 0.94);
  weaponGroup.add(bladeEdge);

  const bladeTip = new THREE.Mesh(new THREE.ConeGeometry(0.12, 0.28, 4), bladeMat);
  bladeTip.rotation.x = Math.PI / 2;
  bladeTip.rotation.z = Math.PI / 4;
  bladeTip.scale.set(0.42, 1.0, 1.0);
  bladeTip.position.set(0, 0.04, 1.62);
  weaponGroup.add(bladeTip);

  wTemp.add(weaponGroup);
  const wBatch = new StaticBatcher();
  wBatch.addGroup(wTemp);
  wBatch.buildInto(weaponPivot);

  const slashMat = new THREE.MeshBasicMaterial({
    color: 0xaaffcc,
    transparent: true,
    opacity: 0,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const slashArc = new THREE.Mesh(
    new THREE.RingGeometry(1.05, 2.55, 20, 1, -Math.PI * 0.92, Math.PI * 0.88),
    slashMat,
  );
  slashArc.rotation.x = -Math.PI / 2;
  slashArc.position.set(0, 1.24, 0.35);
  root.add(slashArc);

  return {
    root,
    rig,
    leftLeg,
    rightLeg,
    leftArm,
    cape,
    weaponPivot,
    slashArc,
    coatMat,
    armorMat,
    visorMat,
    bladeMat,
    bladeEdgeMat,
    bodyMats: [coatMat, armorMat, trimMat],
  };
}

export function createNpcMesh(role) {
  const root = new THREE.Group();
  const rig = new THREE.Group();
  root.add(rig);

  addContactShadow(root, 0.9);

  const palettes = {
    warden: { coat: 0x2c5268, accent: 0xffcc4d, visor: 0xffe885, metal: 0x7b8c96 },
    crafter: { coat: 0x6e3b24, accent: 0xff8d3b, visor: 0xffbe63, metal: 0x807268 },
    merchant: { coat: 0x3b6340, accent: 0x7eff9e, visor: 0xa8ffc4, metal: 0x748073 },
    medic: { coat: 0xd6e2de, accent: 0x38ebd8, visor: 0x78fff2, metal: 0x8ea3a0 },
  };
  const pal = palettes[role] || palettes.warden;

  const coatMat = new THREE.MeshStandardMaterial({ color: pal.coat, roughness: 0.72, metalness: 0.14 });
  const accentMat = new THREE.MeshStandardMaterial({
    color: pal.accent,
    emissive: pal.accent,
    emissiveIntensity: 0.55,
    roughness: 0.4,
    metalness: 0.35,
  });
  const visorMat = new THREE.MeshStandardMaterial({
    color: pal.visor,
    emissive: pal.visor,
    emissiveIntensity: 1.7,
    roughness: 0.15,
  });
  const metalMat = new THREE.MeshStandardMaterial({ color: pal.metal, metalness: 0.55, roughness: 0.4 });
  const darkMat = new THREE.MeshStandardMaterial({ color: 0x2d3533, roughness: 0.8 });

  const tmp = new THREE.Group();

  const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.34, 0.92, 8), coatMat);
  torso.scale.set(1.12, 1, 0.74);
  torso.position.y = 1.26;
  torso.castShadow = true;
  tmp.add(torso);

  const sash = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.18, 0.48), accentMat);
  sash.position.y = 1.48;
  tmp.add(sash);

  const belt = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.11, 0.46), darkMat);
  belt.position.y = 0.92;
  tmp.add(belt);

  for (const side of [-1, 1]) {
    const pad = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.2, 0.22, 6), metalMat);
    pad.position.set(side * 0.46, 1.58, 0);
    pad.rotation.z = side * -0.4;
    tmp.add(pad);

    const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.08, 0.62, 6), coatMat);
    arm.position.set(side * 0.46, 1.24, side === 1 ? 0.08 : 0);
    arm.rotation.x = side === 1 ? -0.3 : 0;
    tmp.add(arm);

    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.1, 0.78, 6), darkMat);
    leg.position.set(side * 0.19, 0.44, 0);
    leg.castShadow = true;
    tmp.add(leg);

    const boot = new THREE.Mesh(new THREE.BoxGeometry(0.19, 0.14, 0.3), metalMat);
    boot.position.set(side * 0.19, 0.08, 0.05);
    tmp.add(boot);
  }

  const head = new THREE.Mesh(new THREE.IcosahedronGeometry(0.26, 1), metalMat);
  head.position.y = 2.02;
  head.castShadow = true;
  tmp.add(head);

  const visor = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.11, 0.16), visorMat);
  visor.position.set(0, 2.04, 0.2);
  tmp.add(visor);

  const propGroup = new THREE.Group();
  propGroup.position.set(0.48, 1.22, 0.22);
  if (role === 'crafter') {
    const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.045, 1.05, 6), darkMat);
    const headHammer = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.24, 0.48), metalMat);
    headHammer.position.y = 0.5;
    const emberCore = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.12, 0.26), visorMat);
    emberCore.position.y = 0.5;
    propGroup.add(handle, headHammer, emberCore);

    const apron = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.78, 0.1), darkMat);
    apron.position.set(-0.48, -0.2, 0.05);
    propGroup.add(apron);
  } else if (role === 'warden') {
    const staff = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.04, 2.0, 6), metalMat);
    staff.position.y = 0.15;
    const orb = new THREE.Mesh(new THREE.OctahedronGeometry(0.18, 0), visorMat);
    orb.position.y = 1.22;
    const halo = new THREE.Mesh(new THREE.TorusGeometry(0.28, 0.025, 6, 14), accentMat);
    halo.position.y = 1.22;
    propGroup.add(staff, orb, halo);

    const cloak = new THREE.Mesh(new THREE.BoxGeometry(0.66, 0.95, 0.08), coatMat);
    cloak.position.set(-0.48, -0.05, -0.52);
    cloak.rotation.x = 0.12;
    propGroup.add(cloak);
  } else if (role === 'medic') {
    const tank = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 0.58, 8), visorMat);
    tank.position.set(-0.48, 0.16, -0.54);
    const frame = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.52, 0.2), metalMat);
    frame.position.set(-0.48, 0.16, -0.45);
    propGroup.add(frame, tank);
  } else {
    const satchel = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.68, 0.36), darkMat);
    satchel.position.set(-0.48, 0.16, -0.54);
    const vial = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 0.3, 6), visorMat);
    vial.position.set(-0.22, 0.42, -0.52);
    propGroup.add(satchel, vial);
  }
  tmp.add(propGroup);

  const batch = new StaticBatcher();
  batch.addGroup(tmp);
  batch.buildInto(rig);

  const marker = new THREE.Mesh(
    new THREE.OctahedronGeometry(0.22, 0),
    new THREE.MeshStandardMaterial({
      color: pal.accent,
      emissive: pal.accent,
      emissiveIntensity: 1.6,
      roughness: 0.2,
    }),
  );
  marker.position.y = 2.9;
  root.add(marker);

  const floorRing = new THREE.Mesh(
    new THREE.RingGeometry(0.78, 0.94, 24),
    new THREE.MeshBasicMaterial({
      color: pal.accent,
      transparent: true,
      opacity: 0.55,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    }),
  );
  floorRing.rotation.x = -Math.PI / 2;
  floorRing.position.y = 0.06;
  root.add(floorRing);

  return { root, rig, marker, floorRing };
}

export function createEnemyMesh(kind = 'stalker') {
  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);

  const configs = {
    spore_hound: {
      scale: 0.82,
      hide: 0x455447,
      chitin: 0x2d3b32,
      glow: 0x58ffd0,
      spines: 4,
      bulky: false,
    },
    stalker: {
      scale: 1.04,
      hide: 0x443b31,
      chitin: 0x2b251f,
      glow: 0x6dff42,
      spines: 5,
      bulky: false,
    },
    charger: {
      scale: 1.32,
      hide: 0x5d4136,
      chitin: 0x3b2720,
      glow: 0xffa63d,
      spines: 5,
      bulky: true,
    },
    apex_behemoth: {
      scale: 2.08,
      hide: 0x342645,
      chitin: 0x1f162d,
      glow: 0xd966ff,
      spines: 6,
      bulky: true,
    },
  };

  const cfg = configs[kind] || configs.stalker;
  addContactShadow(root, 1.05 * cfg.scale);

  const hideMat = new THREE.MeshStandardMaterial({
    color: cfg.hide,
    roughness: 0.76,
    metalness: 0.14,
  });
  const chitinMat = new THREE.MeshStandardMaterial({
    color: cfg.chitin,
    roughness: 0.42,
    metalness: 0.35,
  });
  const spineMat = new THREE.MeshStandardMaterial({
    color: cfg.glow,
    emissive: cfg.glow,
    emissiveIntensity: kind === 'apex_behemoth' ? 2.1 : 1.55,
    roughness: 0.2,
  });

  // Batch all rigid torso/head/plates/spines/boss crystals into 3 draw calls total
  const tmpBody = new THREE.Group();

  const thorax = new THREE.Mesh(new THREE.IcosahedronGeometry(0.72, 1), hideMat);
  thorax.scale.set(cfg.bulky ? 1.15 : 0.88, cfg.bulky ? 0.92 : 0.74, 1.12);
  thorax.position.set(0, 1.02, 0.24);
  thorax.castShadow = true;
  tmpBody.add(thorax);

  const abdomen = new THREE.Mesh(new THREE.IcosahedronGeometry(0.58, 1), hideMat);
  abdomen.scale.set(cfg.bulky ? 0.98 : 0.78, 0.72, 1.05);
  abdomen.position.set(0, 0.92, -0.52);
  abdomen.castShadow = true;
  tmpBody.add(abdomen);

  for (let i = 0; i < 3; i++) {
    const plate = new THREE.Mesh(new THREE.CylinderGeometry(0.52 - i * 0.06, 0.62 - i * 0.06, 0.42, 6), chitinMat);
    plate.rotation.x = Math.PI / 2 - 0.15;
    plate.scale.set(cfg.bulky ? 1.18 : 0.95, 1.0, 0.52);
    plate.position.set(0, 1.32 - i * 0.07, 0.44 - i * 0.44);
    tmpBody.add(plate);
  }

  const headGroup = new THREE.Group();
  headGroup.position.set(0, 1.08, 1.02);

  const cranium = new THREE.Mesh(new THREE.ConeGeometry(cfg.bulky ? 0.5 : 0.38, 0.92, 6), chitinMat);
  cranium.rotation.x = Math.PI / 2;
  cranium.position.set(0, 0.05, 0.25);
  headGroup.add(cranium);

  const jaw = new THREE.Mesh(new THREE.BoxGeometry(cfg.bulky ? 0.5 : 0.34, 0.16, 0.62), hideMat);
  jaw.position.set(0, -0.15, 0.2);
  jaw.rotation.x = 0.12;
  headGroup.add(jaw);

  const eyeMat = new THREE.MeshBasicMaterial({ color: cfg.glow });

  for (const side of [-1, 1]) {
    const tuskLen = cfg.bulky ? 0.56 : 0.24;
    const tusk = new THREE.Mesh(new THREE.ConeGeometry(cfg.bulky ? 0.095 : 0.05, tuskLen, 5), spineMat);
    tusk.rotation.x = Math.PI * 0.35;
    tusk.rotation.z = side * -0.28;
    tusk.position.set(side * (cfg.bulky ? 0.34 : 0.18), -0.06, 0.42);
    headGroup.add(tusk);
  }
  tmpBody.add(headGroup);

  for (const side of [-1, 1]) {
    const sac = new THREE.Mesh(new THREE.IcosahedronGeometry(cfg.bulky ? 0.22 : 0.16, 0), spineMat);
    sac.scale.set(0.65, 0.9, 1.3);
    sac.position.set(side * (cfg.bulky ? 0.76 : 0.56), 0.98, 0.15);
    tmpBody.add(sac);
  }

  for (let i = 0; i < cfg.spines; i++) {
    const h = (0.58 - i * 0.05) * (cfg.bulky ? 1.18 : 1.0);
    const spine = new THREE.Mesh(new THREE.OctahedronGeometry(0.14, 0), spineMat);
    spine.scale.set(0.85, h * 2.1, 0.85);
    spine.position.set(0, 1.56 - i * 0.06, 0.55 - i * 0.28);
    spine.rotation.x = -0.35;
    tmpBody.add(spine);
  }

  if (kind === 'apex_behemoth') {
    for (const side of [-1, 1]) {
      const shoulderCluster = new THREE.Group();
      shoulderCluster.position.set(side * 0.82, 1.48, 0.22);
      for (let k = 0; k < 3; k++) {
        const shard = new THREE.Mesh(new THREE.OctahedronGeometry(0.28 - k * 0.05, 0), spineMat);
        shard.scale.set(0.7, 2.2 - k * 0.3, 0.7);
        shard.position.set(side * k * 0.14, k * 0.1, (k - 1) * 0.18);
        shard.rotation.z = side * -(0.35 + k * 0.18);
        shoulderCluster.add(shard);
      }
      tmpBody.add(shoulderCluster);
    }

    const reactor = new THREE.Mesh(new THREE.IcosahedronGeometry(0.32, 0), spineMat);
    reactor.position.set(0, 0.92, 0.92);
    tmpBody.add(reactor);
  }

  const batch = new StaticBatcher();
  batch.addGroup(tmpBody);
  batch.buildInto(body);

  // Unbatched glowing eyes so EnemyManager can dynamically telegraph windups & hit flashes
  const eyeGeo = new THREE.BoxGeometry(0.14, 0.075, 0.16);
  for (const side of [-1, 1]) {
    const eye = new THREE.Mesh(eyeGeo, eyeMat);
    eye.position.set(side * 0.22, 1.08 + 0.14, 1.02 + 0.18);
    eye.rotation.y = side * 0.25;
    body.add(eye);
  }

  // Articulated swaying tail
  const tail = new THREE.Group();
  tail.position.set(0, 0.92, -1.05);
  const tailSeg1 = new THREE.Mesh(new THREE.ConeGeometry(0.22, 0.85, 5), hideMat);
  tailSeg1.rotation.x = -Math.PI * 0.42;
  tailSeg1.position.set(0, -0.08, -0.38);
  const tailTip = new THREE.Mesh(new THREE.OctahedronGeometry(0.14, 0), spineMat);
  tailTip.scale.set(0.7, 0.7, 1.9);
  tailTip.position.set(0, -0.16, -0.82);
  tail.add(tailSeg1, tailTip);
  body.add(tail);

  // Articulated legs (1 batched mesh per leg)
  const legs = [];
  const legOffsets = [
    [-0.52, 0.86, 0.56],
    [0.52, 0.86, 0.56],
    [-0.48, 0.84, -0.58],
    [0.48, 0.84, -0.58],
  ];
  for (const [lx, ly, lz] of legOffsets) {
    const legGroup = new THREE.Group();
    legGroup.position.set(lx, ly, lz);
    const lt = new THREE.Group();

    const upper = new THREE.Mesh(
      new THREE.CylinderGeometry(cfg.bulky ? 0.17 : 0.13, cfg.bulky ? 0.13 : 0.1, 0.48, 5),
      chitinMat,
    );
    upper.position.y = -0.22;
    lt.add(upper);

    const lower = new THREE.Mesh(
      new THREE.CylinderGeometry(cfg.bulky ? 0.12 : 0.09, cfg.bulky ? 0.1 : 0.075, 0.46, 5),
      chitinMat,
    );
    lower.position.set(0, -0.62, 0.04);
    lt.add(lower);

    const claw = new THREE.Mesh(new THREE.ConeGeometry(cfg.bulky ? 0.12 : 0.08, 0.24, 4), chitinMat);
    claw.rotation.x = Math.PI / 2;
    claw.position.set(0, -0.82, 0.16);
    lt.add(claw);

    const lb = new StaticBatcher();
    lb.addGroup(lt);
    lb.buildInto(legGroup);
    body.add(legGroup);
    legs.push(legGroup);
  }

  body.scale.setScalar(cfg.scale);

  return { root, body, legs, tail, hideMat, spineMat, eyeMat, baseGlow: cfg.glow, scale: cfg.scale };
}

export function createResourceNodeMesh(kind) {
  const group = new THREE.Group();
  const glowTex = createSoftGlowTexture();

  if (kind === 'moss') {
    const tmp = new THREE.Group();
    const rock = new THREE.Mesh(
      new THREE.DodecahedronGeometry(0.72, 0),
      new THREE.MeshStandardMaterial({ color: 0x454e48, roughness: 0.92, metalness: 0.06, flatShading: true }),
    );
    rock.scale.set(1.25, 0.52, 1.15);
    rock.position.y = 0.24;
    rock.castShadow = true;
    tmp.add(rock);

    const frondMat = new THREE.MeshStandardMaterial({
      color: 0x5effa0,
      emissive: 0x22e876,
      emissiveIntensity: 1.45,
      roughness: 0.35,
    });
    for (let i = 0; i < 8; i++) {
      const angle = (i / 8) * Math.PI * 2;
      const dist = 0.2 + (i % 2) * 0.18;
      const frond = new THREE.Mesh(new THREE.ConeGeometry(0.14, 0.62 + (i % 3) * 0.14, 5), frondMat);
      frond.position.set(Math.cos(angle) * dist, 0.58, Math.sin(angle) * dist);
      frond.rotation.z = Math.cos(angle) * 0.4;
      frond.rotation.x = Math.sin(angle) * 0.4;
      tmp.add(frond);
    }
    const batch = new StaticBatcher();
    batch.addGroup(tmp);
    batch.buildInto(group);

    const halo = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: glowTex,
        color: 0x4eff96,
        transparent: true,
        opacity: 0.42,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      }),
    );
    halo.position.y = 0.65;
    halo.scale.set(2.3, 2.3, 1);
    group.add(halo);
  } else if (kind === 'quartz') {
    const tmp = new THREE.Group();
    const baseRock = new THREE.Mesh(
      new THREE.DodecahedronGeometry(0.68, 0),
      new THREE.MeshStandardMaterial({ color: 0x3b444c, roughness: 0.9, flatShading: true }),
    );
    baseRock.scale.set(1.25, 0.45, 1.2);
    baseRock.position.y = 0.2;
    baseRock.castShadow = true;
    tmp.add(baseRock);

    const crystalMat = new THREE.MeshStandardMaterial({
      color: 0x9ef9ff,
      emissive: 0x2bd8f5,
      emissiveIntensity: 1.55,
      roughness: 0.12,
      metalness: 0.25,
      flatShading: true,
    });
    for (let i = 0; i < 6; i++) {
      const h = i === 0 ? 1.35 : 0.7 + (i % 3) * 0.3;
      const shard = new THREE.Mesh(new THREE.OctahedronGeometry(0.24, 0), crystalMat);
      shard.scale.set(0.68, h * 1.65, 0.68);
      const a = (i / 6) * Math.PI * 2;
      const r = i === 0 ? 0 : 0.32;
      shard.position.set(Math.cos(a) * r, h * 0.58 + 0.12, Math.sin(a) * r);
      shard.rotation.set(Math.sin(a) * 0.32, a, Math.cos(a) * 0.32);
      shard.castShadow = true;
      tmp.add(shard);
    }
    const batch = new StaticBatcher();
    batch.addGroup(tmp);
    batch.buildInto(group);

    const halo = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: glowTex,
        color: 0x62f2ff,
        transparent: true,
        opacity: 0.46,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      }),
    );
    halo.position.y = 0.95;
    halo.scale.set(2.6, 2.6, 1);
    group.add(halo);
  } else {
    const isBoss = kind === 'boss_carcass';
    const color = isBoss ? 0xe085ff : 0xc4ff5e;
    const emissive = isBoss ? 0xb442ff : 0x7df026;

    const orb = new THREE.Mesh(
      new THREE.IcosahedronGeometry(isBoss ? 0.64 : 0.42, 0),
      new THREE.MeshStandardMaterial({
        color,
        emissive,
        emissiveIntensity: 2.1,
        roughness: 0.15,
        metalness: 0.3,
        flatShading: true,
      }),
    );
    orb.position.y = isBoss ? 1.0 : 0.72;
    group.add(orb);

    const ring = new THREE.Mesh(
      new THREE.TorusGeometry(isBoss ? 1.15 : 0.72, 0.055, 6, 24),
      new THREE.MeshBasicMaterial({
        color,
        transparent: true,
        opacity: 0.85,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      }),
    );
    ring.rotation.x = Math.PI / 2;
    ring.position.y = 0.22;
    group.add(ring);

    const beam = new THREE.Mesh(
      new THREE.CylinderGeometry(0.08, isBoss ? 0.55 : 0.32, isBoss ? 5.2 : 3.2, 10, 1, true),
      new THREE.MeshBasicMaterial({
        color,
        transparent: true,
        opacity: isBoss ? 0.34 : 0.24,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      }),
    );
    beam.position.y = isBoss ? 2.6 : 1.6;
    group.add(beam);
  }

  return group;
}
