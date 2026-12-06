import * as THREE from 'three';

export function createGroundTexture() {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');

  ctx.fillStyle = '#8b8f84';
  ctx.fillRect(0, 0, size, size);

  for (let i = 0; i < 2800; i++) {
    const x = (i * 73) % size;
    const y = (i * 151 + Math.floor(i / 17) * 29) % size;
    const v = 108 + ((i * 37) % 58);
    ctx.fillStyle = `rgb(${v},${v + 3},${v - 4})`;
    ctx.fillRect(x, y, 2, 2);
  }

  ctx.strokeStyle = 'rgba(40, 45, 38, 0.32)';
  ctx.lineWidth = 1;
  for (let i = 0; i < 42; i++) {
    const sx = (i * 61) % size;
    const sy = (i * 97) % size;
    ctx.beginPath();
    ctx.moveTo(sx, sy);
    ctx.lineTo(sx + ((i % 2 ? 1 : -1) * 18), sy + 14);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(30, 30);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createPlazaTexture() {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');

  ctx.fillStyle = '#4e5450';
  ctx.fillRect(0, 0, size, size);

  const tile = 32;
  for (let row = 0; row < size / tile; row++) {
    for (let col = 0; col < size / tile; col++) {
      const offset = (row % 2) * (tile / 2);
      const x = (col * tile + offset) % size;
      const y = row * tile;
      const shade = 78 + (((row * 7 + col * 13) % 5) * 6);
      ctx.fillStyle = `rgb(${shade},${shade + 4},${shade + 1})`;
      ctx.fillRect(x + 2, y + 2, tile - 4, tile - 4);
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(8, 8);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createConcreteTexture() {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');

  ctx.fillStyle = '#6c706b';
  ctx.fillRect(0, 0, size, size);

  for (let i = 0; i < 600; i++) {
    const x = (i * 41) % size;
    const y = (i * 67) % size;
    const v = 90 + ((i * 23) % 45);
    ctx.fillStyle = `rgb(${v},${v + 2},${v})`;
    ctx.fillRect(x, y, 2, 2);
  }
  ctx.fillStyle = 'rgba(35, 38, 35, 0.25)';
  ctx.fillRect(0, 42, size, 2);
  ctx.fillRect(0, 86, size, 2);

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(2, 2);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createScavengerMesh() {
  const root = new THREE.Group();
  const rig = new THREE.Group();
  root.add(rig);

  const coatMat = new THREE.MeshStandardMaterial({ color: 0x3b4d44, flatShading: true, roughness: 0.8 });
  const armorMat = new THREE.MeshStandardMaterial({ color: 0x6c756e, flatShading: true, metalness: 0.35, roughness: 0.55 });
  const visorMat = new THREE.MeshStandardMaterial({ color: 0x7effc8, emissive: 0x2ca87a, emissiveIntensity: 0.95 });
  const bladeMat = new THREE.MeshStandardMaterial({ color: 0xc2ccd1, emissive: 0x162420, emissiveIntensity: 0.3, flatShading: true, metalness: 0.65, roughness: 0.3 });

  const torso = new THREE.Mesh(new THREE.BoxGeometry(0.72, 0.95, 0.44), coatMat);
  torso.position.y = 1.25;
  torso.castShadow = true;
  rig.add(torso);

  // Pauldrons
  for (const side of [-1, 1]) {
    const pad = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.22, 0.36), armorMat);
    pad.position.set(side * 0.46, 1.58, 0);
    pad.castShadow = true;
    rig.add(pad);
  }

  const pack = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.62, 0.26), armorMat);
  pack.position.set(0, 1.3, -0.32);
  pack.castShadow = true;
  rig.add(pack);

  // Small pack beacon
  const packCell = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.35, 6), visorMat);
  packCell.position.set(0.14, 1.48, -0.45);
  rig.add(packCell);

  const head = new THREE.Mesh(new THREE.DodecahedronGeometry(0.28, 0), armorMat);
  head.position.y = 1.98;
  head.castShadow = true;
  rig.add(head);

  const visor = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.12, 0.15), visorMat);
  visor.position.set(0, 2.0, 0.22);
  rig.add(visor);

  const legGeo = new THREE.BoxGeometry(0.22, 0.78, 0.24);
  const leftLeg = new THREE.Mesh(legGeo, armorMat);
  leftLeg.position.set(-0.2, 0.42, 0);
  leftLeg.castShadow = true;
  const rightLeg = new THREE.Mesh(legGeo, armorMat);
  rightLeg.position.set(0.2, 0.42, 0);
  rightLeg.castShadow = true;
  rig.add(leftLeg, rightLeg);

  const weaponPivot = new THREE.Group();
  weaponPivot.position.set(0.48, 1.34, 0.12);
  rig.add(weaponPivot);

  const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.65, 6), armorMat);
  handle.rotation.x = Math.PI / 2;
  handle.position.z = 0.25;
  weaponPivot.add(handle);

  const blade = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.24, 1.05), bladeMat);
  blade.position.set(0, 0.04, 0.9);
  blade.castShadow = true;
  weaponPivot.add(blade);

  const slashMat = new THREE.MeshBasicMaterial({
    color: 0xaaffcc,
    transparent: true,
    opacity: 0,
    side: THREE.DoubleSide,
  });
  const slashArc = new THREE.Mesh(
    new THREE.RingGeometry(1.1, 2.35, 16, 1, -Math.PI * 0.95, Math.PI * 0.9),
    slashMat,
  );
  slashArc.rotation.x = -Math.PI / 2;
  slashArc.position.set(0, 1.2, 0.35);
  root.add(slashArc);

  return {
    root,
    rig,
    leftLeg,
    rightLeg,
    weaponPivot,
    slashArc,
    coatMat,
    armorMat,
    visorMat,
    bladeMat,
    bodyMats: [coatMat, armorMat],
  };
}

export function createNpcMesh(role) {
  const root = new THREE.Group();
  const rig = new THREE.Group();
  root.add(rig);

  const palettes = {
    warden: { coat: 0x2d4b5e, accent: 0xf4c44e, visor: 0xffe27a },
    crafter: { coat: 0x6b3a26, accent: 0xff8d3b, visor: 0xffb357 },
    merchant: { coat: 0x4b5c32, accent: 0x8effa0, visor: 0x9bffb8 },
    medic: { coat: 0xd0dad6, accent: 0x3ed9c8, visor: 0x69ffed },
  };
  const pal = palettes[role] || palettes.warden;

  const coatMat = new THREE.MeshStandardMaterial({ color: pal.coat, flatShading: true, roughness: 0.78 });
  const accentMat = new THREE.MeshStandardMaterial({ color: pal.accent, emissive: pal.accent, emissiveIntensity: 0.22, flatShading: true });
  const visorMat = new THREE.MeshStandardMaterial({ color: pal.visor, emissive: pal.visor, emissiveIntensity: 0.85 });
  const darkMat = new THREE.MeshStandardMaterial({ color: 0x343a36, flatShading: true });

  const torso = new THREE.Mesh(new THREE.BoxGeometry(0.76, 1.0, 0.45), coatMat);
  torso.position.y = 1.26;
  torso.castShadow = true;
  rig.add(torso);

  const sash = new THREE.Mesh(new THREE.BoxGeometry(0.8, 0.22, 0.48), accentMat);
  sash.position.y = 1.48;
  rig.add(sash);

  const head = new THREE.Mesh(new THREE.DodecahedronGeometry(0.28, 0), darkMat);
  head.position.y = 2.02;
  head.castShadow = true;
  rig.add(head);

  const visor = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.11, 0.14), visorMat);
  visor.position.set(0, 2.04, 0.22);
  rig.add(visor);

  for (const side of [-1, 1]) {
    const leg = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.8, 0.24), darkMat);
    leg.position.set(side * 0.2, 0.42, 0);
    leg.castShadow = true;
    rig.add(leg);
  }

  // Role prop in right hand
  const propGroup = new THREE.Group();
  propGroup.position.set(0.48, 1.25, 0.2);
  if (role === 'crafter') {
    const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.9, 6), darkMat);
    const headHammer = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.22, 0.44), accentMat);
    headHammer.position.y = 0.42;
    propGroup.add(handle, headHammer);
  } else if (role === 'warden') {
    const staff = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 1.8, 6), darkMat);
    const orb = new THREE.Mesh(new THREE.OctahedronGeometry(0.16, 0), visorMat);
    orb.position.y = 0.95;
    propGroup.add(staff, orb);
  } else if (role === 'medic') {
    const pack = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.45, 0.22), accentMat);
    pack.position.set(-0.48, 0.1, -0.5);
    propGroup.add(pack);
  } else {
    const satchel = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.56, 0.34), accentMat);
    satchel.position.set(-0.48, 0.14, -0.52);
    propGroup.add(satchel);
  }
  rig.add(propGroup);

  // Floating diamond overhead beacon
  const marker = new THREE.Mesh(
    new THREE.OctahedronGeometry(0.22, 0),
    new THREE.MeshBasicMaterial({ color: pal.accent }),
  );
  marker.position.y = 2.85;
  root.add(marker);

  // Subtle floor ring
  const floorRing = new THREE.Mesh(
    new THREE.RingGeometry(0.75, 0.92, 20),
    new THREE.MeshBasicMaterial({ color: pal.accent, transparent: true, opacity: 0.45, side: THREE.DoubleSide }),
  );
  floorRing.rotation.x = -Math.PI / 2;
  floorRing.position.y = 0.06;
  root.add(floorRing);

  return { root, rig, marker };
}

export function createEnemyMesh(kind = 'stalker') {
  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);

  const configs = {
    spore_hound: {
      scale: 0.78,
      hide: 0x454e42,
      glow: 0x58ffd0,
      spines: 3,
      bulky: false,
    },
    stalker: {
      scale: 1.0,
      hide: 0x3b352d,
      glow: 0x57f03a,
      spines: 4,
      bulky: false,
    },
    charger: {
      scale: 1.28,
      hide: 0x543c32,
      glow: 0xffa43b,
      spines: 5,
      bulky: true,
    },
    apex_behemoth: {
      scale: 2.05,
      hide: 0x2a1f36,
      glow: 0xd05cff,
      spines: 6,
      bulky: true,
    },
  };

  const cfg = configs[kind] || configs.stalker;
  const hideMat = new THREE.MeshStandardMaterial({ color: cfg.hide, flatShading: true, roughness: 0.88 });
  const spineMat = new THREE.MeshStandardMaterial({
    color: cfg.glow,
    emissive: cfg.glow,
    emissiveIntensity: kind === 'apex_behemoth' ? 1.3 : 0.9,
    flatShading: true,
  });

  const torso = new THREE.Mesh(new THREE.DodecahedronGeometry(0.75, 0), hideMat);
  torso.scale.set(cfg.bulky ? 1.1 : 0.85, cfg.bulky ? 0.88 : 0.72, 1.38);
  torso.position.set(0, 0.95, 0);
  torso.castShadow = true;
  body.add(torso);

  const snout = new THREE.Mesh(new THREE.ConeGeometry(cfg.bulky ? 0.52 : 0.4, 0.98, 5), hideMat);
  snout.rotation.x = Math.PI / 2;
  snout.position.set(0, 1.0, 1.15);
  snout.castShadow = true;
  body.add(snout);

  for (const side of [-1, 1]) {
    const eye = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.09, 0.13), spineMat);
    eye.position.set(side * 0.22, 1.16, 1.04);
    body.add(eye);

    if (cfg.bulky) {
      const tusk = new THREE.Mesh(new THREE.ConeGeometry(0.1, 0.52, 4), spineMat);
      tusk.rotation.x = Math.PI * 0.35;
      tusk.rotation.z = side * -0.25;
      tusk.position.set(side * 0.34, 0.88, 1.32);
      body.add(tusk);
    }
  }

  for (let i = 0; i < cfg.spines; i++) {
    const spine = new THREE.Mesh(new THREE.ConeGeometry(0.13, 0.54 - i * 0.04, 4), spineMat);
    spine.position.set(0, 1.54 - i * 0.05, 0.55 - i * 0.26);
    spine.rotation.x = -0.32;
    body.add(spine);
  }

  if (kind === 'apex_behemoth') {
    for (const side of [-1, 1]) {
      const ridge = new THREE.Mesh(new THREE.OctahedronGeometry(0.32, 0), spineMat);
      ridge.position.set(side * 0.72, 1.35, 0.1);
      body.add(ridge);
    }
  }

  const legs = [];
  const legOffsets = [
    [-0.48, 0.45, 0.58],
    [0.48, 0.45, 0.58],
    [-0.46, 0.45, -0.58],
    [0.46, 0.45, -0.58],
  ];
  const legGeo = new THREE.BoxGeometry(cfg.bulky ? 0.24 : 0.18, 0.78, 0.24);
  for (const [lx, ly, lz] of legOffsets) {
    const leg = new THREE.Mesh(legGeo, hideMat);
    leg.position.set(lx, ly, lz);
    leg.castShadow = true;
    body.add(leg);
    legs.push(leg);
  }

  body.scale.setScalar(cfg.scale);

  return { root, body, legs, hideMat, spineMat, baseGlow: cfg.glow, scale: cfg.scale };
}

export function createResourceNodeMesh(kind) {
  const group = new THREE.Group();

  if (kind === 'moss') {
    const rock = new THREE.Mesh(
      new THREE.DodecahedronGeometry(0.65, 0),
      new THREE.MeshStandardMaterial({ color: 0x454a44, flatShading: true, roughness: 0.95 }),
    );
    rock.scale.set(1.2, 0.55, 1.1);
    rock.position.y = 0.25;
    rock.castShadow = true;
    group.add(rock);

    const frondMat = new THREE.MeshStandardMaterial({
      color: 0x5effa0,
      emissive: 0x1fd169,
      emissiveIntensity: 0.85,
      flatShading: true,
    });
    for (let i = 0; i < 6; i++) {
      const angle = (i / 6) * Math.PI * 2;
      const frond = new THREE.Mesh(new THREE.ConeGeometry(0.16, 0.65, 5), frondMat);
      frond.position.set(Math.cos(angle) * 0.28, 0.62, Math.sin(angle) * 0.28);
      frond.rotation.z = Math.cos(angle) * 0.35;
      frond.rotation.x = Math.sin(angle) * 0.35;
      group.add(frond);
    }
  } else if (kind === 'quartz') {
    const crystalMat = new THREE.MeshStandardMaterial({
      color: 0x8ef5ff,
      emissive: 0x24b8d6,
      emissiveIntensity: 0.85,
      flatShading: true,
      roughness: 0.25,
    });
    for (let i = 0; i < 5; i++) {
      const h = 0.75 + (i % 3) * 0.35;
      const shard = new THREE.Mesh(new THREE.OctahedronGeometry(0.24, 0), crystalMat);
      shard.scale.set(0.75, h * 1.6, 0.75);
      const a = (i / 5) * Math.PI * 2;
      shard.position.set(Math.cos(a) * 0.28, h * 0.55, Math.sin(a) * 0.28);
      shard.rotation.set(Math.sin(a) * 0.28, a, Math.cos(a) * 0.28);
      shard.castShadow = true;
      group.add(shard);
    }
  } else {
    const isBoss = kind === 'boss_carcass';
    const color = isBoss ? 0xd878ff : 0xbaff54;
    const emissive = isBoss ? 0xa33dff : 0x73e622;
    const orb = new THREE.Mesh(
      new THREE.IcosahedronGeometry(isBoss ? 0.62 : 0.42, 0),
      new THREE.MeshStandardMaterial({
        color,
        emissive,
        emissiveIntensity: 1.35,
        flatShading: true,
      }),
    );
    orb.position.y = isBoss ? 0.9 : 0.65;
    group.add(orb);

    const ring = new THREE.Mesh(
      new THREE.TorusGeometry(isBoss ? 1.05 : 0.68, 0.05, 6, 20),
      new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.78 }),
    );
    ring.rotation.x = Math.PI / 2;
    ring.position.y = 0.2;
    group.add(ring);
  }

  return group;
}
