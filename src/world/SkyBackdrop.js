import * as THREE from 'three';

function createSkyCanvasTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d');

  // Twilight wasteland sunset sky with subtle teal aurora bands
  const grad = ctx.createLinearGradient(0, 0, 0, 512);
  grad.addColorStop(0.0, '#091521');
  grad.addColorStop(0.24, '#132a38');
  grad.addColorStop(0.42, '#24474f');
  grad.addColorStop(0.51, '#586d63');
  grad.addColorStop(0.57, '#b57b4e');
  grad.addColorStop(0.62, '#e2a362');
  grad.addColorStop(0.68, '#53473d');
  grad.addColorStop(1.0, '#181c18');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 512, 512);

  // Faint emerald-cyan upper atmosphere aurora ribbons
  for (let i = 0; i < 6; i++) {
    const y = 70 + i * 24;
    const ribbon = ctx.createLinearGradient(0, y - 16, 0, y + 18);
    ribbon.addColorStop(0, 'rgba(80, 255, 195, 0)');
    ribbon.addColorStop(0.5, i % 2 === 0 ? 'rgba(95, 255, 180, 0.08)' : 'rgba(110, 210, 255, 0.06)');
    ribbon.addColorStop(1, 'rgba(80, 255, 195, 0)');
    ctx.fillStyle = ribbon;
    ctx.beginPath();
    ctx.moveTo(0, y);
    for (let x = 0; x <= 512; x += 32) {
      const wave = Math.sin((x / 512) * Math.PI * 4 + i * 1.3) * 14;
      ctx.lineTo(x, y + wave);
    }
    ctx.lineTo(512, y + 26);
    ctx.lineTo(0, y + 26);
    ctx.closePath();
    ctx.fill();
  }

  // Subtle stars in the upper zenith
  for (let i = 0; i < 180; i++) {
    const x = (i * 97 + 13) % 512;
    const y = (i * 53 + 7) % 195;
    const alpha = 0.25 + ((i * 29) % 70) / 100;
    const size = i % 7 === 0 ? 2 : 1;
    ctx.fillStyle = `rgba(225, 248, 255, ${alpha.toFixed(2)})`;
    ctx.fillRect(x, y, size, size);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export class SkyBackdrop {
  constructor(scene) {
    this.scene = scene;
    this.clouds = [];
    this.motes = null;
    this.moteSeeds = [];

    this._buildSkyDome();
    this._buildSunAndHalo();
    this._buildHorizonMountainsAndSkyline();
    this._buildClouds();
    this._buildAmbientDust();
  }

  _buildSkyDome() {
    const skyGeo = new THREE.SphereGeometry(230, 32, 20);
    const skyMat = new THREE.MeshBasicMaterial({
      map: createSkyCanvasTexture(),
      side: THREE.BackSide,
      fog: false,
      depthWrite: false,
    });
    this.skyDome = new THREE.Mesh(skyGeo, skyMat);
    this.scene.add(this.skyDome);
  }

  _buildSunAndHalo() {
    const sunGroup = new THREE.Group();
    const sunDir = new THREE.Vector3(75, 42, -130);
    sunGroup.position.copy(sunDir);

    const sunDisc = new THREE.Mesh(
      new THREE.CircleGeometry(13, 24),
      new THREE.MeshBasicMaterial({ color: 0xffe4ad, fog: false }),
    );
    sunGroup.add(sunDisc);

    const halo = new THREE.Mesh(
      new THREE.CircleGeometry(28, 24),
      new THREE.MeshBasicMaterial({ color: 0xf49d56, transparent: true, opacity: 0.24, fog: false }),
    );
    halo.position.z = -0.2;
    sunGroup.add(halo);

    // Secondary pale fractured moon opposite the sun
    const moon = new THREE.Mesh(
      new THREE.CircleGeometry(7, 20),
      new THREE.MeshBasicMaterial({ color: 0xbfe8ef, transparent: true, opacity: 0.72, fog: false }),
    );
    moon.position.set(-115, 72, 95);
    moon.lookAt(0, 12, 0);
    this.scene.add(moon);

    sunGroup.lookAt(0, 12, 0);
    this.scene.add(sunGroup);
  }

  _buildHorizonMountainsAndSkyline() {
    // Ring of distant craggy mountain ridges encircling the basin
    const mountainMat = new THREE.MeshBasicMaterial({ color: 0x263134, fog: true });
    const farPeakMat = new THREE.MeshBasicMaterial({ color: 0x1b262c, fog: true });
    const ruinSkylineMat = new THREE.MeshBasicMaterial({ color: 0x1e2729, fog: true });

    const ridgeCount = 34;
    for (let i = 0; i < ridgeCount; i++) {
      const angle = (i / ridgeCount) * Math.PI * 2;
      const dist = 126 + (i % 3) * 14;
      const height = 22 + ((i * 19) % 28);
      const radius = 18 + ((i * 11) % 14);
      const peak = new THREE.Mesh(
        new THREE.ConeGeometry(radius, height, 5),
        i % 2 === 0 ? mountainMat : farPeakMat,
      );
      peak.position.set(Math.cos(angle) * dist, height * 0.42 - 4, Math.sin(angle) * dist);
      peak.rotation.y = i * 0.7;
      this.scene.add(peak);
    }

    // Distant ruined megacity silhouettes along the northwest/west horizon
    for (let i = 0; i < 16; i++) {
      const angle = Math.PI * 0.78 + (i / 16) * Math.PI * 0.65;
      const dist = 112 + (i % 3) * 9;
      const w = 5 + (i % 4) * 2.2;
      const h = 16 + ((i * 13) % 26);
      const tower = new THREE.Mesh(new THREE.BoxGeometry(w, h, w), ruinSkylineMat);
      tower.position.set(Math.cos(angle) * dist, h * 0.5 - 3, Math.sin(angle) * dist);
      tower.rotation.y = angle;
      this.scene.add(tower);

      if (i % 3 === 0) {
        const beacon = new THREE.Mesh(
          new THREE.BoxGeometry(0.9, 0.9, 0.9),
          new THREE.MeshBasicMaterial({ color: 0xff6b4a, fog: false }),
        );
        beacon.position.set(tower.position.x, h - 2.5, tower.position.z);
        this.scene.add(beacon);
      }
    }
  }

  _buildClouds() {
    const cloudMat = new THREE.MeshBasicMaterial({
      color: 0xc29e80,
      transparent: true,
      opacity: 0.28,
      fog: false,
    });

    for (let i = 0; i < 18; i++) {
      const cluster = new THREE.Group();
      const puffs = 3 + (i % 3);
      for (let p = 0; p < puffs; p++) {
        const puff = new THREE.Mesh(
          new THREE.DodecahedronGeometry(4.5 + (p % 2) * 2.4, 0),
          cloudMat,
        );
        puff.scale.set(2.2, 0.45, 1.3);
        puff.position.set((p - 1) * 5.2, (p % 2) * 0.9, (p % 3 - 1) * 1.8);
        cluster.add(puff);
      }
      const angle = (i / 18) * Math.PI * 2;
      const radius = 75 + (i % 4) * 18;
      const y = 34 + (i % 3) * 8;
      cluster.position.set(Math.cos(angle) * radius, y, Math.sin(angle) * radius);
      cluster.rotation.y = -angle;
      this.scene.add(cluster);
      this.clouds.push({ mesh: cluster, angle, radius, speed: 0.008 + (i % 4) * 0.003 });
    }
  }

  _buildAmbientDust() {
    const count = 140;
    const positions = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      const x = (Math.random() - 0.5) * 110;
      const z = (Math.random() - 0.5) * 110;
      const y = 1.5 + Math.random() * 14;
      positions[i * 3] = x;
      positions[i * 3 + 1] = y;
      positions[i * 3 + 2] = z;
      this.moteSeeds.push({ speedY: 0.15 + Math.random() * 0.35, drift: (Math.random() - 0.5) * 0.4 });
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    this.motes = new THREE.Points(
      geo,
      new THREE.PointsMaterial({ color: 0xf4dca8, size: 0.18, transparent: true, opacity: 0.5 }),
    );
    this.scene.add(this.motes);
  }

  update(dt, playerPos) {
    if (playerPos) {
      this.skyDome.position.set(playerPos.x, 0, playerPos.z);
    }

    for (const c of this.clouds) {
      c.angle += c.speed * dt;
      c.mesh.position.x = Math.cos(c.angle) * c.radius;
      c.mesh.position.z = Math.sin(c.angle) * c.radius;
      c.mesh.rotation.y = -c.angle;
    }

    const posAttr = this.motes.geometry.attributes.position;
    for (let i = 0; i < this.moteSeeds.length; i++) {
      let y = posAttr.getY(i) + this.moteSeeds[i].speedY * dt;
      let x = posAttr.getX(i) + this.moteSeeds[i].drift * dt;
      if (y > 16) y = 1.2;
      if (x > 55) x = -55;
      if (x < -55) x = 55;
      posAttr.setXYZ(i, x, y, posAttr.getZ(i));
    }
    posAttr.needsUpdate = true;
  }
}
