import * as THREE from 'three';
import { createSoftGlowTexture } from './PbrTextures.js?v=5.2';

const PARTICLE_VERT = `
  uniform float uPixelRatio;
  attribute float aSize;
  attribute float aAlpha;
  varying vec3 vColor;
  varying float vAlpha;

  void main() {
    vColor = color;
    vAlpha = aAlpha;
    vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
    gl_PointSize = aSize * uPixelRatio * (320.0 / max(1.0, -mvPos.z));
    gl_Position = projectionMatrix * mvPos;
  }
`;

const PARTICLE_FRAG = `
  uniform sampler2D uMap;
  varying vec3 vColor;
  varying float vAlpha;

  void main() {
    if (vAlpha <= 0.002) discard;
    vec4 tex = texture2D(uMap, gl_PointCoord);
    gl_FragColor = vec4(vColor * tex.rgb, tex.a * vAlpha);
  }
`;

class ParticlePool {
  constructor(scene, maxCount, additive = true) {
    this.maxCount = maxCount;
    this.cursor = 0;
    this.enabled = true;

    this.positions = new Float32Array(maxCount * 3);
    this.colors = new Float32Array(maxCount * 3);
    this.sizes = new Float32Array(maxCount);
    this.alphas = new Float32Array(maxCount);

    this.velX = new Float32Array(maxCount);
    this.velY = new Float32Array(maxCount);
    this.velZ = new Float32Array(maxCount);
    this.grav = new Float32Array(maxCount);
    this.drag = new Float32Array(maxCount);
    this.life = new Float32Array(maxCount);
    this.maxLife = new Float32Array(maxCount);
    this.startSize = new Float32Array(maxCount);
    this.endSize = new Float32Array(maxCount);
    this.baseAlpha = new Float32Array(maxCount);

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(this.positions, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(this.colors, 3));
    geo.setAttribute('aSize', new THREE.BufferAttribute(this.sizes, 1));
    geo.setAttribute('aAlpha', new THREE.BufferAttribute(this.alphas, 1));

    const mat = new THREE.ShaderMaterial({
      uniforms: {
        uMap: { value: createSoftGlowTexture() },
        uPixelRatio: { value: Math.min(window.devicePixelRatio || 1, 2) },
      },
      vertexShader: PARTICLE_VERT,
      fragmentShader: PARTICLE_FRAG,
      transparent: true,
      depthWrite: false,
      vertexColors: true,
      blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending,
    });

    this.points = new THREE.Points(geo, mat);
    this.points.frustumCulled = false;
    scene.add(this.points);
    this.tmpColor = new THREE.Color();
  }

  emit({
    x, y, z,
    vx = 0, vy = 0, vz = 0,
    color = 0xffffff,
    size = 0.4,
    endSize = 0.05,
    life = 0.6,
    gravity = 0,
    drag = 0.96,
    alpha = 1.0,
  }) {
    if (!this.enabled) return;
    const i = this.cursor;
    this.cursor = (this.cursor + 1) % this.maxCount;

    const i3 = i * 3;
    this.positions[i3] = x;
    this.positions[i3 + 1] = y;
    this.positions[i3 + 2] = z;

    this.tmpColor.setHex(color);
    this.colors[i3] = this.tmpColor.r;
    this.colors[i3 + 1] = this.tmpColor.g;
    this.colors[i3 + 2] = this.tmpColor.b;

    this.velX[i] = vx;
    this.velY[i] = vy;
    this.velZ[i] = vz;
    this.grav[i] = gravity;
    this.drag[i] = drag;
    this.life[i] = life;
    this.maxLife[i] = life;
    this.startSize[i] = size;
    this.endSize[i] = endSize;
    this.baseAlpha[i] = alpha;
    this.sizes[i] = size;
    this.alphas[i] = alpha;
  }

  update(dt) {
    let dirty = false;
    for (let i = 0; i < this.maxCount; i++) {
      if (this.life[i] <= 0) continue;
      dirty = true;
      this.life[i] -= dt;
      if (this.life[i] <= 0) {
        this.alphas[i] = 0;
        this.sizes[i] = 0;
        continue;
      }

      const i3 = i * 3;
      const damp = Math.pow(this.drag[i], dt * 60);
      this.velX[i] *= damp;
      this.velY[i] = this.velY[i] * damp + this.grav[i] * dt;
      this.velZ[i] *= damp;

      this.positions[i3] += this.velX[i] * dt;
      this.positions[i3 + 1] += this.velY[i] * dt;
      this.positions[i3 + 2] += this.velZ[i] * dt;

      const t = 1 - this.life[i] / this.maxLife[i];
      this.sizes[i] = this.startSize[i] + (this.endSize[i] - this.startSize[i]) * t;
      // Smooth fade in & fade out
      const fadeIn = Math.min(1, t * 7);
      const fadeOut = 1 - t * t;
      this.alphas[i] = this.baseAlpha[i] * fadeIn * fadeOut;
    }

    if (dirty) {
      const geo = this.points.geometry;
      geo.attributes.position.needsUpdate = true;
      geo.attributes.color.needsUpdate = true;
      geo.attributes.aSize.needsUpdate = true;
      geo.attributes.aAlpha.needsUpdate = true;
    }
  }
}

export class VfxSystem {
  constructor(scene) {
    this.scene = scene;
    this.glowPool = new ParticlePool(scene, 720, true);
    this.smokePool = new ParticlePool(scene, 260, false);

    this.rings = [];
    this.ringGeo = new THREE.RingGeometry(0.68, 1.0, 28);

    this.shakeIntensity = 0;
    this.shakeOffset = new THREE.Vector3();
    this.listenerPos = null;
    this.ambientTimer = 0;
    this.particleLevel = 'full';
    this.cameraShakeEnabled = true;
  }

  setListenerPos(pos) {
    this.listenerPos = pos;
  }

  clearCameraShake() {
    this.shakeIntensity = 0;
    this.shakeOffset.set(0, 0, 0);
  }

  applyGraphicsSettings(s) {
    this.particleLevel = s.particles || 'full';
    this.cameraShakeEnabled = s.cameraShake !== false;
    const vis = this.particleLevel !== 'off';
    const smokeVis = vis && this.particleLevel !== 'low';
    this.glowPool.enabled = vis;
    this.smokePool.enabled = smokeVis;
    this.glowPool.points.visible = vis;
    this.smokePool.points.visible = smokeVis;
    const dpr = Math.min(window.devicePixelRatio || 1, Number.isFinite(Number(s.renderScale)) ? Number(s.renderScale) : 2);
    this.glowPool.points.material.uniforms.uPixelRatio.value = Math.max(0.5, dpr);
    this.smokePool.points.material.uniforms.uPixelRatio.value = Math.max(0.5, dpr);
    if (!this.cameraShakeEnabled) {
      this.clearCameraShake();
    }
  }

  addCameraShake(amount, sourcePos = null, maxDist = 24) {
    if (!this.cameraShakeEnabled) return;
    let eff = amount;
    if (sourcePos && this.listenerPos) {
      const dist = sourcePos.distanceTo(this.listenerPos);
      if (dist >= maxDist) return;
      eff *= 1 - dist / maxDist;
    }
    this.shakeIntensity = Math.min(0.24, Math.max(this.shakeIntensity, eff));
  }

  getShakeOffset() {
    return this.shakeOffset;
  }

  triggerFlash(pos, color, intensity = 7.5, duration = 0.22) {
    // Emit a crisp bright additive burst flash sprite instead of a scene-wide PointLight
    this.glowPool.emit({
      x: pos.x,
      y: pos.y,
      z: pos.z,
      color,
      size: Math.min(2.6, 0.9 + intensity * 0.14),
      endSize: 0.1,
      life: duration,
      gravity: 0,
      drag: 0.9,
      alpha: 0.85,
    });
  }

  spawnShockwave(pos, maxRadius = 4.0, color = 0x7effe0, duration = 0.42) {
    if (this.particleLevel === 'off') return;
    const mat = new THREE.MeshBasicMaterial({
      color,
      transparent: true,
      opacity: 0.85,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const mesh = new THREE.Mesh(this.ringGeo, mat);
    mesh.rotation.x = -Math.PI / 2;
    mesh.position.set(pos.x, pos.y + 0.16, pos.z);
    mesh.scale.setScalar(0.3);
    this.scene.add(mesh);
    this.rings.push({ mesh, life: duration, maxLife: duration, maxRadius });
  }

  spawnDeathBurst(pos, isBoss = false) {
    const glowCount = isBoss ? 48 : 20;
    const smokeCount = isBoss ? 18 : 6;
    const primary = isBoss ? 0xd966ff : 0x9eff57;
    const secondary = isBoss ? 0xffe45c : 0x62e89d;

    for (let i = 0; i < glowCount; i++) {
      const a = Math.random() * Math.PI * 2;
      const spd = (isBoss ? 5.5 : 2.6) + Math.random() * (isBoss ? 8.5 : 4.2);
      this.glowPool.emit({
        x: pos.x + (Math.random() - 0.5) * 0.6,
        y: pos.y + 0.6 + Math.random() * (isBoss ? 1.4 : 0.7),
        z: pos.z + (Math.random() - 0.5) * 0.6,
        vx: Math.cos(a) * spd,
        vy: 2.2 + Math.random() * (isBoss ? 7.5 : 4.0),
        vz: Math.sin(a) * spd,
        color: i % 3 === 0 ? secondary : primary,
        size: isBoss ? 0.68 : 0.42,
        endSize: 0.05,
        life: 0.38 + Math.random() * (isBoss ? 0.55 : 0.3),
        gravity: -10,
        drag: 0.93,
        alpha: 1.0,
      });
    }
    for (let i = 0; i < smokeCount; i++) {
      const a = Math.random() * Math.PI * 2;
      const spd = 1.0 + Math.random() * (isBoss ? 3.5 : 1.8);
      this.smokePool.emit({
        x: pos.x + (Math.random() - 0.5) * 0.8,
        y: pos.y + 0.5,
        z: pos.z + (Math.random() - 0.5) * 0.8,
        vx: Math.cos(a) * spd,
        vy: 1.2 + Math.random() * 2.0,
        vz: Math.sin(a) * spd,
        color: isBoss ? 0x3b2646 : 0x344634,
        size: isBoss ? 1.2 : 0.75,
        endSize: isBoss ? 3.0 : 1.8,
        life: isBoss ? 1.2 : 0.8,
        gravity: 0.4,
        drag: 0.96,
        alpha: 0.55,
      });
    }
    this.spawnShockwave(pos, isBoss ? 9.5 : 3.2, primary, isBoss ? 0.65 : 0.36);
    this.triggerFlash({ x: pos.x, y: pos.y + 1.0, z: pos.z }, primary, isBoss ? 14 : 7, isBoss ? 0.34 : 0.18);
    if (isBoss) this.addCameraShake(0.22, pos, 36);
  }

  spawnHitSparks(pos, color = 0xffe07a, isCrit = false) {
    const count = isCrit ? 22 : 12;
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2;
      const spd = (isCrit ? 4.5 : 2.8) + Math.random() * (isCrit ? 5.5 : 3.5);
      this.glowPool.emit({
        x: pos.x + (Math.random() - 0.5) * 0.3,
        y: pos.y + (Math.random() - 0.5) * 0.3,
        z: pos.z + (Math.random() - 0.5) * 0.3,
        vx: Math.cos(a) * spd,
        vy: 1.6 + Math.random() * (isCrit ? 4.8 : 3.0),
        vz: Math.sin(a) * spd,
        color: i % 3 === 0 ? 0xffffff : color,
        size: isCrit ? 0.46 : 0.32,
        endSize: 0.04,
        life: 0.26 + Math.random() * 0.24,
        gravity: -11,
        drag: 0.93,
        alpha: 1.0,
      });
    }
    this.triggerFlash(pos, color, isCrit ? 9.5 : 5.0, isCrit ? 0.22 : 0.14);
    if (isCrit) {
      this.spawnShockwave(pos, 2.8, color, 0.28);
    }
  }

  spawnBoltTrail(pos, color = 0x7effe0) {
    this.glowPool.emit({
      x: pos.x + (Math.random() - 0.5) * 0.14,
      y: pos.y + (Math.random() - 0.5) * 0.14,
      z: pos.z + (Math.random() - 0.5) * 0.14,
      vx: (Math.random() - 0.5) * 0.6,
      vy: (Math.random() - 0.5) * 0.6,
      vz: (Math.random() - 0.5) * 0.6,
      color,
      size: 0.36,
      endSize: 0.05,
      life: 0.22,
      gravity: 0,
      drag: 0.92,
      alpha: 0.85,
    });
  }

  spawnDust(pos, count = 6, color = 0x9aa396) {
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2;
      const spd = 0.6 + Math.random() * 1.8;
      this.smokePool.emit({
        x: pos.x + (Math.random() - 0.5) * 0.35,
        y: pos.y + 0.15,
        z: pos.z + (Math.random() - 0.5) * 0.35,
        vx: Math.cos(a) * spd,
        vy: 0.5 + Math.random() * 0.9,
        vz: Math.sin(a) * spd,
        color,
        size: 0.45 + Math.random() * 0.25,
        endSize: 1.15,
        life: 0.48 + Math.random() * 0.3,
        gravity: 0.3,
        drag: 0.92,
        alpha: 0.36,
      });
    }
  }

  spawnDodgeTrail(pos, color = 0x68fff0) {
    for (let i = 0; i < 3; i++) {
      this.glowPool.emit({
        x: pos.x + (Math.random() - 0.5) * 0.45,
        y: pos.y + 0.55 + Math.random() * 1.1,
        z: pos.z + (Math.random() - 0.5) * 0.45,
        vx: (Math.random() - 0.5) * 0.5,
        vy: 0.4 + Math.random() * 0.6,
        vz: (Math.random() - 0.5) * 0.5,
        color,
        size: 0.52,
        endSize: 0.1,
        life: 0.32,
        gravity: 0,
        drag: 0.95,
        alpha: 0.65,
      });
    }
  }

  spawnHealBurst(pos, color = 0x7effc8, count = 18) {
    for (let i = 0; i < count; i++) {
      const a = (i / count) * Math.PI * 2 + Math.random() * 0.3;
      const r = 0.4 + Math.random() * 0.85;
      this.glowPool.emit({
        x: pos.x + Math.cos(a) * r,
        y: pos.y + 0.2 + Math.random() * 0.7,
        z: pos.z + Math.sin(a) * r,
        vx: Math.cos(a) * 0.4,
        vy: 1.8 + Math.random() * 2.2,
        vz: Math.sin(a) * 0.4,
        color,
        size: 0.34,
        endSize: 0.06,
        life: 0.65 + Math.random() * 0.4,
        gravity: 0.2,
        drag: 0.97,
        alpha: 0.92,
      });
    }
    this.spawnShockwave(pos, 2.4, color, 0.45);
    this.triggerFlash(pos.clone().add(new THREE.Vector3(0, 1.4, 0)), color, 6.0, 0.32);
  }

  spawnSurgeBurst(pos, shockwaveRadius = 7.6) {
    for (let i = 0; i < 34; i++) {
      const a = Math.random() * Math.PI * 2;
      const spd = 4.5 + Math.random() * 6.5;
      this.glowPool.emit({
        x: pos.x,
        y: pos.y + 0.6,
        z: pos.z,
        vx: Math.cos(a) * spd,
        vy: 0.8 + Math.random() * 3.0,
        vz: Math.sin(a) * spd,
        color: i % 3 === 0 ? 0xe4ff99 : 0x8eff57,
        size: 0.56,
        endSize: 0.08,
        life: 0.48 + Math.random() * 0.26,
        gravity: -4,
        drag: 0.93,
        alpha: 1.0,
      });
    }
    this.spawnShockwave(pos, Math.max(1.5, shockwaveRadius), 0x9cff57, 0.48);
    this.spawnShockwave(pos, Math.max(1.0, shockwaveRadius * 0.6), 0xd8ff99, 0.32);
    this.triggerFlash(pos.clone().add(new THREE.Vector3(0, 1.8, 0)), 0x9cff57, 12.0, 0.38);
    this.addCameraShake(0.18, pos, 22);
  }

  spawnBossSlam(pos, shockwaveRadius = 8.25) {
    for (let i = 0; i < 38; i++) {
      const a = Math.random() * Math.PI * 2;
      const spd = 5.0 + Math.random() * 8.0;
      this.glowPool.emit({
        x: pos.x,
        y: pos.y + 0.5,
        z: pos.z,
        vx: Math.cos(a) * spd,
        vy: 1.5 + Math.random() * 4.5,
        vz: Math.sin(a) * spd,
        color: i % 2 === 0 ? 0xd86eff : 0xff9ef7,
        size: 0.65,
        endSize: 0.1,
        life: 0.55 + Math.random() * 0.3,
        gravity: -8,
        drag: 0.93,
        alpha: 1.0,
      });
    }
    this.spawnDust(pos, 16, 0x625772);
    this.spawnShockwave(pos, Math.max(2.0, shockwaveRadius), 0xd86eff, 0.55);
    this.triggerFlash(pos.clone().add(new THREE.Vector3(0, 2.2, 0)), 0xd05cff, 15.0, 0.45);
    this.addCameraShake(0.24, pos, 26);
  }

  spawnHarvestMote(fromPos, toPos, color = 0x7effaa) {
    const dir = toPos.clone().sub(fromPos);
    this.glowPool.emit({
      x: fromPos.x + (Math.random() - 0.5) * 0.5,
      y: fromPos.y + 0.6 + Math.random() * 0.4,
      z: fromPos.z + (Math.random() - 0.5) * 0.5,
      vx: dir.x * 1.4 + (Math.random() - 0.5) * 0.8,
      vy: 1.4 + Math.random() * 0.9,
      vz: dir.z * 1.4 + (Math.random() - 0.5) * 0.8,
      color,
      size: 0.32,
      endSize: 0.06,
      life: 0.55,
      gravity: 0.1,
      drag: 0.96,
      alpha: 0.95,
    });
  }

  spawnAmbientSanctuaryEffects(dt) {
    if (this.particleLevel === 'off' || this.particleLevel === 'low') return;
    this.ambientTimer += dt;
    const interval = this.particleLevel === 'med' ? 0.18 : 0.09;
    if (this.ambientTimer < interval) return;
    this.ambientTimer = 0;

    // Warm forge hearth embers (at Forge 9.5, 0, -8.2 -> hearth ~ 10.9, 1.3, -6.9)
    this.glowPool.emit({
      x: 10.8 + (Math.random() - 0.5) * 0.9,
      y: 1.2 + Math.random() * 0.4,
      z: -6.8 + (Math.random() - 0.5) * 0.4,
      vx: (Math.random() - 0.5) * 0.7,
      vy: 1.4 + Math.random() * 1.4,
      vz: 0.3 + Math.random() * 0.5,
      color: Math.random() > 0.3 ? 0xff9b33 : 0xffdf78,
      size: 0.24,
      endSize: 0.04,
      life: 0.9 + Math.random() * 0.6,
      gravity: 0.2,
      drag: 0.98,
      alpha: 0.95,
    });

    // Forge chimney soft smoke (at 11.3, 6.6, -9.4)
    if (Math.random() < 0.55) {
      this.smokePool.emit({
        x: 11.3 + (Math.random() - 0.5) * 0.35,
        y: 6.7,
        z: -9.4 + (Math.random() - 0.5) * 0.35,
        vx: -0.45 + (Math.random() - 0.5) * 0.3,
        vy: 1.25 + Math.random() * 0.6,
        vz: 0.25 + (Math.random() - 0.5) * 0.3,
        color: 0x7b8584,
        size: 0.65,
        endSize: 2.2,
        life: 2.4 + Math.random() * 1.0,
        gravity: 0.05,
        drag: 0.99,
        alpha: 0.22,
      });
    }

    // Sanctuary central beacon ascending Cherenkov motes
    const a = Math.random() * Math.PI * 2;
    const r = 0.7 + Math.random() * 1.4;
    this.glowPool.emit({
      x: Math.cos(a) * r,
      y: 1.2 + Math.random() * 2.5,
      z: Math.sin(a) * r,
      vx: -Math.sin(a) * 0.5,
      vy: 1.1 + Math.random() * 1.1,
      vz: Math.cos(a) * 0.5,
      color: 0x68fff0,
      size: 0.22,
      endSize: 0.05,
      life: 1.3 + Math.random() * 0.8,
      gravity: 0.1,
      drag: 0.98,
      alpha: 0.75,
    });
  }

  update(dt) {
    this.spawnAmbientSanctuaryEffects(dt);
    this.glowPool.update(dt);
    this.smokePool.update(dt);

    // Expanding shockwave rings
    for (let i = this.rings.length - 1; i >= 0; i--) {
      const r = this.rings[i];
      r.life -= dt;
      if (r.life <= 0) {
        this.scene.remove(r.mesh);
        r.mesh.material.dispose();
        this.rings.splice(i, 1);
        continue;
      }
      const p = 1 - r.life / r.maxLife;
      const eased = 1 - Math.pow(1 - p, 3);
      r.mesh.scale.setScalar(0.35 + eased * r.maxRadius);
      r.mesh.material.opacity = (1 - p) * 0.82;
    }

    // Camera shake decay
    if (this.shakeIntensity > 0.002) {
      this.shakeOffset.set(
        (Math.random() - 0.5) * 2 * this.shakeIntensity,
        (Math.random() - 0.5) * 2 * this.shakeIntensity,
        (Math.random() - 0.5) * 2 * this.shakeIntensity,
      );
      this.shakeIntensity *= Math.pow(0.0018, dt);
    } else {
      this.shakeIntensity = 0;
      this.shakeOffset.set(0, 0, 0);
    }
  }
}
