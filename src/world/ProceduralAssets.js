import * as THREE from 'three';

export function createGroundTexture() {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');

  ctx.fillStyle = '#8b8f84';
  ctx.fillRect(0, 0, size, size);

  for (let i = 0; i < 2400; i++) {
    const x = (i * 73) % size;
    const y = (i * 151 + Math.floor(i / 17) * 29) % size;
    const v = 110 + ((i * 37) % 55);
    ctx.fillStyle = `rgb(${v},${v + 2},${v - 5})`;
    ctx.fillRect(x, y, 2, 2);
  }

  ctx.strokeStyle = 'rgba(40, 45, 38, 0.35)';
  ctx.lineWidth = 1;
  for (let i = 0; i < 36; i++) {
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
  tex.repeat.set(22, 22);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createScavengerMesh() {
  const root = new THREE.Group();
  const rig = new THREE.Group();
  root.add(rig);

  const coatMat = new THREE.MeshStandardMaterial({ color: 0x3b4d44, flatShading: true, roughness: 0.85 });
  const armorMat = new THREE.MeshStandardMaterial({ color: 0x6c756e, flatShading: true, metalness: 0.3, roughness: 0.6 });
  const visorMat = new THREE.MeshStandardMaterial({ color: 0x7effc8, emissive: 0x2ca87a, emissiveIntensity: 0.9 });
  const bladeMat = new THREE.MeshStandardMaterial({ color: 0xc2ccd1, flatShading: true, metalness: 0.65, roughness: 0.35 });

  const torso = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.95, 0.42), coatMat);
  torso.position.y = 1.25;
  torso.castShadow = true;
  rig.add(torso);

  const pack = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.6, 0.25), armorMat);
  pack.position.set(0, 1.3, -0.3);
  pack.castShadow = true;
  rig.add(pack);

  const head = new THREE.Mesh(new THREE.DodecahedronGeometry(0.28, 0), armorMat);
  head.position.y = 1.98;
  head.castShadow = true;
  rig.add(head);

  const visor = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.11, 0.14), visorMat);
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
  weaponPivot.position.set(0.46, 1.35, 0.1);
  rig.add(weaponPivot);

  const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.65, 6), armorMat);
  handle.rotation.x = Math.PI / 2;
  handle.position.z = 0.25;
  weaponPivot.add(handle);

  const blade = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.22, 0.95), bladeMat);
  blade.position.set(0, 0.04, 0.85);
  blade.castShadow = true;
  weaponPivot.add(blade);

  // Oriented around local +Z (player forward) after -PI/2 X rotation
  const slashMat = new THREE.MeshBasicMaterial({
    color: 0xaaffcc,
    transparent: true,
    opacity: 0,
    side: THREE.DoubleSide,
  });
  const slashArc = new THREE.Mesh(
    new THREE.RingGeometry(1.1, 2.25, 16, 1, -Math.PI * 0.95, Math.PI * 0.9),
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
    bodyMats: [coatMat, armorMat],
  };
}

export function createStalkerMesh() {
  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);

  const hideMat = new THREE.MeshStandardMaterial({ color: 0x3b352d, flatShading: true, roughness: 0.9 });
  const spineMat = new THREE.MeshStandardMaterial({
    color: 0x76ff52,
    emissive: 0x43d92b,
    emissiveIntensity: 0.9,
    flatShading: true,
  });

  const torso = new THREE.Mesh(new THREE.DodecahedronGeometry(0.75, 0), hideMat);
  torso.scale.set(0.85, 0.72, 1.35);
  torso.position.set(0, 0.95, 0);
  torso.castShadow = true;
  body.add(torso);

  const snout = new THREE.Mesh(new THREE.ConeGeometry(0.42, 0.95, 5), hideMat);
  snout.rotation.x = Math.PI / 2;
  snout.position.set(0, 1.0, 1.15);
  snout.castShadow = true;
  body.add(snout);

  for (const side of [-1, 1]) {
    const eye = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.08, 0.11), spineMat);
    eye.position.set(side * 0.19, 1.14, 1.02);
    body.add(eye);
  }

  for (let i = 0; i < 4; i++) {
    const spine = new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.48 - i * 0.05, 4), spineMat);
    spine.position.set(0, 1.48 - i * 0.06, 0.45 - i * 0.36);
    spine.rotation.x = -0.35;
    body.add(spine);
  }

  const legs = [];
  const legOffsets = [
    [-0.45, 0.45, 0.55],
    [0.45, 0.45, 0.55],
    [-0.42, 0.45, -0.58],
    [0.42, 0.45, -0.58],
  ];
  const legGeo = new THREE.BoxGeometry(0.18, 0.78, 0.22);
  for (const [lx, ly, lz] of legOffsets) {
    const leg = new THREE.Mesh(legGeo, hideMat);
    leg.position.set(lx, ly, lz);
    leg.castShadow = true;
    body.add(leg);
    legs.push(leg);
  }

  return { root, body, legs, hideMat, spineMat };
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
      emissiveIntensity: 0.8,
      flatShading: true,
      roughness: 0.25,
    });
    for (let i = 0; i < 5; i++) {
      const h = 0.7 + (i % 3) * 0.35;
      const shard = new THREE.Mesh(new THREE.OctahedronGeometry(0.24, 0), crystalMat);
      shard.scale.set(0.75, h * 1.6, 0.75);
      const a = (i / 5) * Math.PI * 2;
      shard.position.set(Math.cos(a) * 0.28, h * 0.55, Math.sin(a) * 0.28);
      shard.rotation.set(Math.sin(a) * 0.28, a, Math.cos(a) * 0.28);
      shard.castShadow = true;
      group.add(shard);
    }
  } else {
    const orb = new THREE.Mesh(
      new THREE.IcosahedronGeometry(0.42, 0),
      new THREE.MeshStandardMaterial({
        color: 0xbaff54,
        emissive: 0x73e622,
        emissiveIntensity: 1.2,
        flatShading: true,
      }),
    );
    orb.position.y = 0.65;
    group.add(orb);

    const ring = new THREE.Mesh(
      new THREE.TorusGeometry(0.68, 0.04, 6, 18),
      new THREE.MeshBasicMaterial({ color: 0x9bff5e, transparent: true, opacity: 0.7 }),
    );
    ring.rotation.x = Math.PI / 2;
    ring.position.y = 0.18;
    group.add(ring);
  }

  return group;
}
