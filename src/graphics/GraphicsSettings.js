import * as THREE from 'three';
import { createEnvironmentMap } from './PbrTextures.js';

const STORAGE_KEY = 'ashline_gfx_settings_v1';

export const GFX_PRESETS = {
  low: {
    preset: 'low',
    renderScale: 0.75,
    shadows: 'off',
    bloom: false,
    bloomStrength: 0.55,
    ibl: false,
    foliage: 'off',
    particles: 'low',
    atmosphereShaders: false,
    cameraShake: true,
    fov: 58,
    exposure: 1.18,
    showFps: false,
  },
  medium: {
    preset: 'medium',
    renderScale: 1.0,
    shadows: 'med',
    bloom: false,
    bloomStrength: 0.65,
    ibl: false,
    foliage: 'half',
    particles: 'med',
    atmosphereShaders: true,
    cameraShake: true,
    fov: 58,
    exposure: 1.18,
    showFps: false,
  },
  high: {
    preset: 'high',
    renderScale: 1.25,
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
    this.state = this._load();
  }

  _load() {
    const base = { ...GFX_PRESETS[this.defaultPresetName] };
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return base;
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed === 'object') {
        return { ...base, ...parsed };
      }
    } catch {
      // ignore corrupted storage
    }
    return base;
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
    // Preserve user's FPS counter preference & FOV/Exposure if already customized? Resetting all graphics options cleanly
    const keepFps = this.state.showFps;
    this.state = { ...p, showFps: keepFps };
    this.save();
    this.applyAll();
    this._emit();
  }

  resetDefaults() {
    this.state = { ...GFX_PRESETS[this.defaultPresetName] };
    this.save();
    this.applyAll();
    this._emit();
  }

  setOption(key, value) {
    if (!(key in this.state)) return;
    this.state[key] = value;
    if (key !== 'showFps' && key !== 'cameraShake' && key !== 'fov' && key !== 'exposure') {
      this.state.preset = 'custom';
    }
    this.save();
    this.applyAll();
    this._emit();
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
      postProcessor,
      terrain,
      skyBackdrop,
      vfx,
    } = this.targets;
    const s = this.state;

    // 1. Resolution / Render Scale
    const maxDpr = Math.min(window.devicePixelRatio || 1, 2);
    const targetDpr = s.renderScale >= 1.99
      ? maxDpr
      : Math.max(0.5, Math.min(maxDpr, s.renderScale));
    const w = window.innerWidth;
    const h = window.innerHeight;
    renderer.setPixelRatio(targetDpr);
    renderer.setSize(w, h);

    // 2. Camera FOV
    const clampedFov = THREE.MathUtils.clamp(Number(s.fov) || 58, 48, 78);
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

    // 4. Environment IBL Reflections & Rim Fill Lighting
    if (s.ibl) {
      if (!this.envMapTexture) {
        this.envMapTexture = createEnvironmentMap(renderer);
      }
      scene.environment = this.envMapTexture;
      scene.environmentIntensity = 0.85;
      hemiLight.intensity = 1.18;
      if (!rimLight.parent) scene.add(rimLight);
      rimLight.intensity = 0.74;
    } else {
      scene.environment = null;
      hemiLight.intensity = 1.62;
      if (s.preset === 'low' || this.isSoftwareGpu) {
        if (rimLight.parent) scene.remove(rimLight);
      } else {
        if (!rimLight.parent) scene.add(rimLight);
        rimLight.intensity = 0.78;
      }
    }

    // 5. HDR Bloom & Exposure
    const exposure = THREE.MathUtils.clamp(Number(s.exposure) || 1.18, 0.75, 1.55);
    const bloomStrength = THREE.MathUtils.clamp(Number(s.bloomStrength) || 0.75, 0.1, 1.5);
    postProcessor.exposure = exposure;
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
