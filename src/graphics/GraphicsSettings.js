import * as THREE from 'three';
import { createEnvironmentMap } from './PbrTextures.js?v=5.2';

const STORAGE_KEY = 'ashline_gfx_settings_v1';

export const GFX_PRESETS = {
  low: {
    preset: 'low',
    renderScale: 0.78,
    autoScale: true,
    shadows: 'off',
    bloom: false,
    bloomStrength: 0.55,
    ibl: false,
    foliage: 'off',
    particles: 'low',
    atmosphereShaders: false,
    cameraShake: true,
    fov: 58,
    exposure: 1.24,
    showFps: false,
  },
  medium: {
    preset: 'medium',
    renderScale: 1.0,
    autoScale: true,
    shadows: 'med',
    bloom: false,
    bloomStrength: 0.65,
    ibl: true,
    foliage: 'half',
    particles: 'med',
    atmosphereShaders: true,
    cameraShake: true,
    fov: 58,
    exposure: 1.20,
    showFps: false,
  },
  high: {
    preset: 'high',
    renderScale: 1.25,
    autoScale: true,
    shadows: 'med',
    bloom: true,
    bloomStrength: 0.72,
    ibl: true,
    foliage: 'full',
    particles: 'full',
    atmosphereShaders: true,
    cameraShake: true,
    fov: 58,
    exposure: 1.18,
    showFps: false,
  },
  ultra: {
    preset: 'ultra',
    renderScale: 2.0,
    autoScale: false,
    shadows: 'high',
    bloom: true,
    bloomStrength: 0.85,
    ibl: true,
    foliage: 'full',
    particles: 'full',
    atmosphereShaders: true,
    cameraShake: true,
    fov: 58,
    exposure: 1.18,
    showFps: false,
  },
};

export class GraphicsSettings {
  constructor({ isMobile, isSoftwareGpu }) {
    this.isMobile = isMobile;
    this.isSoftwareGpu = isSoftwareGpu;
    this.listeners = [];
    this.targets = null;
    this.envMapTexture = null;
    this.defaultPresetName = isSoftwareGpu ? 'low' : isMobile ? 'medium' : 'high';
    this.targetHemiIntensity = 1.28;
    this.dynamicDprMult = 1.0;
    this.state = this._load();
  }

  _load() {
    const base = { ...GFX_PRESETS[this.defaultPresetName] };
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return base;
      const parsed = JSON.parse(raw);
      if (!parsed || typeof parsed !== 'object') return base;
      const merged = { ...base };
      if (['low', 'medium', 'high', 'ultra', 'custom'].includes(parsed.preset)) merged.preset = parsed.preset;
      if (['off', 'low', 'med', 'high'].includes(parsed.shadows)) merged.shadows = parsed.shadows;
      if (['off', 'low', 'med', 'full'].includes(parsed.particles)) merged.particles = parsed.particles;
      if (['off', 'half', 'full'].includes(parsed.foliage)) merged.foliage = parsed.foliage;
      if (Number.isFinite(Number(parsed.renderScale))) merged.renderScale = THREE.MathUtils.clamp(Number(parsed.renderScale), 0.5, 2.0);
      if (Number.isFinite(Number(parsed.fov))) merged.fov = THREE.MathUtils.clamp(Number(parsed.fov), 48, 78);
      if (Number.isFinite(Number(parsed.exposure))) merged.exposure = THREE.MathUtils.clamp(Number(parsed.exposure), 0.75, 1.55);
      if (Number.isFinite(Number(parsed.bloomStrength))) merged.bloomStrength = THREE.MathUtils.clamp(Number(parsed.bloomStrength), 0.0, 1.5);
      for (const bk of ['bloom', 'ibl', 'cameraShake', 'showFps', 'atmosphereShaders', 'autoScale']) {
        if (typeof parsed[bk] === 'boolean' && bk in merged) merged[bk] = parsed[bk];
      }
      return merged;
    } catch {
      return base;
    }
  }

  save() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(this.state));
    } catch {
      // ignore storage quota errors
    }
  }

  onChange(fn) {
    this.listeners.push(fn);
  }

  _emit() {
    for (const fn of this.listeners) fn(this.state);
  }

  attachTargets(targets) {
    this.targets = targets;
    this.applyAll();
  }

  applyPreset(presetName) {
    const p = GFX_PRESETS[presetName];
    if (!p) return;
    const keepFps = this.state.showFps;
    this.dynamicDprMult = 1.0;
    this.state = { ...p, showFps: keepFps };
    this.save();
    this.applyAll();
    this._emit();
  }

  resetDefaults() {
    this.dynamicDprMult = 1.0;
    this.state = { ...GFX_PRESETS[this.defaultPresetName] };
    this.save();
    this.applyAll();
    this._emit();
  }

  setOption(key, value) {
    if (!(key in this.state)) return;
    this.state[key] = value;
    if (key === 'renderScale' || key === 'autoScale') {
      this.dynamicDprMult = 1.0;
    }
    if (key !== 'showFps' && key !== 'cameraShake' && key !== 'fov' && key !== 'exposure' && key !== 'autoScale') {
      this.state.preset = 'custom';
    }
    this.save();

    // Lightweight fast-path for slider drags so we don't rebuild shadow maps & resize buffers per input tick
    if (this.targets && (key === 'fov' || key === 'exposure' || key === 'bloomStrength')) {
      if (key === 'fov') {
        const clampedFov = THREE.MathUtils.clamp(Number.isFinite(Number(value)) ? Number(value) : 58, 48, 78);
        this.targets.camera.fov = clampedFov;
        this.targets.camera.updateProjectionMatrix();
      } else if (key === 'exposure') {
        const exp = THREE.MathUtils.clamp(Number.isFinite(Number(value)) ? Number(value) : 1.18, 0.75, 1.55);
        this.targets.postProcessor.setExposure?.(exp);
      } else if (key === 'bloomStrength') {
        const bs = THREE.MathUtils.clamp(Number.isFinite(Number(value)) ? Number(value) : 0.75, 0.0, 1.5);
        this.targets.postProcessor.bloomStrength = bs;
      }
      this._emit();
      return;
    }

    this.applyAll();
    this._emit();
  }

  applyDynamicScale(mult) {
    if (!this.targets || !this.state.autoScale) return;
    const clamped = THREE.MathUtils.clamp(mult, 0.60, 1.0);
    if (Math.abs(clamped - this.dynamicDprMult) < 0.04) return;
    this.dynamicDprMult = clamped;
    this._applyResolutionOnly();
  }

  _applyResolutionOnly() {
    if (!this.targets) return;
    const { renderer, postProcessor } = this.targets;
    const s = this.state;
    const maxDpr = Math.min(window.devicePixelRatio || 1, 2);
    const baseDpr = s.renderScale >= 1.99
      ? maxDpr
      : Math.max(0.5, Math.min(maxDpr, s.renderScale));
    const effectiveDpr = Math.max(0.5, Math.min(maxDpr, baseDpr * (s.autoScale ? this.dynamicDprMult : 1.0)));
    const w = window.innerWidth;
    const h = window.innerHeight;
    renderer.setPixelRatio(effectiveDpr);
    renderer.setSize(w, h);
    postProcessor.setSize(w, h);
  }

  getPresetLabel() {
    return String(this.state.preset || 'custom').toUpperCase();
  }

  applyAll() {
    if (!this.targets) return;
    const {
      renderer,
      scene,
      camera,
      sunLight,
      rimLight,
      hemiLight,
      ambientFill,
      postProcessor,
      terrain,
      skyBackdrop,
      vfx,
    } = this.targets;
    const s = this.state;

    // 1. Resolution / Render Scale (honors adaptive dynamic resolution multiplier)
    this._applyResolutionOnly();
    const w = window.innerWidth;
    const h = window.innerHeight;

    // 2. Camera FOV
    const fovNum = Number(s.fov);
    const clampedFov = THREE.MathUtils.clamp(Number.isFinite(fovNum) ? fovNum : 58, 48, 78);
    if (camera.fov !== clampedFov) {
      camera.fov = clampedFov;
      camera.updateProjectionMatrix();
    }

    // 3. Shadows
    const shadowMapSizes = { off: 0, low: 512, med: 1024, high: 2048 };
    const desiredShadowSize = shadowMapSizes[s.shadows] ?? 1024;
    if (desiredShadowSize === 0) {
      renderer.shadowMap.enabled = false;
      sunLight.castShadow = false;
    } else {
      renderer.shadowMap.enabled = true;
      sunLight.castShadow = true;
      const desiredType = (s.shadows === 'high' && !this.isSoftwareGpu)
        ? THREE.PCFSoftShadowMap
        : THREE.PCFShadowMap;
      if (renderer.shadowMap.type !== desiredType) {
        renderer.shadowMap.type = desiredType;
      }
      if (sunLight.shadow.mapSize.x !== desiredShadowSize) {
        sunLight.shadow.mapSize.set(desiredShadowSize, desiredShadowSize);
        if (sunLight.shadow.map) {
          sunLight.shadow.map.dispose();
          sunLight.shadow.map = null;
        }
      }
      renderer.shadowMap.needsUpdate = true;
    }

    // 4. Environment IBL Reflections & Fill Lighting (keep rim + ambient fill active on LOW so nothing crushes to black)
    if (s.ibl) {
      if (!this.envMapTexture) {
        this.envMapTexture = createEnvironmentMap(renderer);
      }
      scene.environment = this.envMapTexture;
      scene.environmentIntensity = 0.92;
      this.targetHemiIntensity = 1.28;
      hemiLight.intensity = 1.28;
      if (ambientFill) ambientFill.intensity = 0.14;
      if (!rimLight.parent) scene.add(rimLight);
      rimLight.intensity = 0.78;
    } else {
      scene.environment = null;
      this.targetHemiIntensity = 1.85;
      hemiLight.intensity = 1.85;
      if (ambientFill) ambientFill.intensity = 0.56;
      if (!rimLight.parent) scene.add(rimLight);
      rimLight.intensity = s.preset === 'low' || this.isSoftwareGpu ? 0.72 : 0.85;
    }

    // 5. HDR Bloom & Exposure
    const expNum = Number(s.exposure);
    const bsNum = Number(s.bloomStrength);
    const exposure = THREE.MathUtils.clamp(Number.isFinite(expNum) ? expNum : 1.18, 0.75, 1.55);
    const bloomStrength = THREE.MathUtils.clamp(Number.isFinite(bsNum) ? bsNum : 0.75, 0.0, 1.5);
    postProcessor.setExposure?.(exposure);
    postProcessor.bloomStrength = bloomStrength;
    postProcessor.setEnabled(Boolean(s.bloom));
    postProcessor.setSize(w, h);

    // 6. Terrain Foliage & Sanctuary Shield Shader
    terrain?.applyGraphicsSettings?.(s);

    // 7. Sky Aurora & Dust Motes
    skyBackdrop?.applyGraphicsSettings?.(s);

    // 8. Particle VFX & Camera Shake
    vfx?.applyGraphicsSettings?.(s);

    // 9. FPS Counter visibility
    const fpsEl = document.getElementById('fps-badge');
    if (fpsEl) {
      fpsEl.style.display = s.showFps ? 'block' : 'none';
    }
  }
}
