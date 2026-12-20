import * as THREE from 'three';

const FULLSCREEN_VERT = `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = vec4(position.xy, 0.0, 1.0);
  }
`;

const BRIGHT_PASS_FRAG = `
  uniform sampler2D tDiffuse;
  uniform float uThreshold;
  uniform float uKnee;
  varying vec2 vUv;

  void main() {
    vec3 c = texture2D(tDiffuse, vUv).rgb;
    float br = max(c.r, max(c.g, c.b));
    float soft = br - uThreshold + uKnee;
    soft = clamp(soft, 0.0, 2.0 * uKnee);
    soft = soft * soft / (4.0 * uKnee + 0.00001);
    float contrib = max(soft, br - uThreshold) / max(br, 0.00001);
    gl_FragColor = vec4(c * clamp(contrib, 0.0, 2.2), 1.0);
  }
`;

const BLUR_FRAG = `
  uniform sampler2D tDiffuse;
  uniform vec2 uTexelSize;
  uniform vec2 uDirection;
  varying vec2 vUv;

  void main() {
    vec2 stepUv = uTexelSize * uDirection;
    vec3 sum = texture2D(tDiffuse, vUv).rgb * 0.227027;
    sum += texture2D(tDiffuse, vUv + stepUv * 1.384615).rgb * 0.316216;
    sum += texture2D(tDiffuse, vUv - stepUv * 1.384615).rgb * 0.316216;
    sum += texture2D(tDiffuse, vUv + stepUv * 3.230769).rgb * 0.070270;
    sum += texture2D(tDiffuse, vUv - stepUv * 3.230769).rgb * 0.070270;
    gl_FragColor = vec4(sum, 1.0);
  }
`;

const COMPOSITE_FRAG = `
  uniform sampler2D tScene;
  uniform sampler2D tBloomTight;
  uniform sampler2D tBloomWide;
  uniform vec2 uSceneTexel;
  uniform float uExposure;
  uniform float uBloomStrength;
  uniform float uVignette;
  uniform float uSharpness;
  uniform float uTime;
  varying vec2 vUv;

  vec3 acesFilm(vec3 x) {
    float a = 2.51;
    float b = 0.03;
    float c = 2.43;
    float d = 0.59;
    float e = 0.14;
    return clamp((x * (a * x + b)) / (x * (c * x + d) + e), 0.0, 1.0);
  }

  float hash12(vec2 p) {
    vec3 p3 = fract(vec3(p.xyx) * 0.1031);
    p3 += dot(p3, p3.yzx + 33.33);
    return fract((p3.x + p3.y) * p3.z);
  }

  void main() {
    vec3 hdr = texture2D(tScene, vUv).rgb;

    // Lightweight RCAS-style unsharp micro-contrast so PBR textures stay razor-sharp
    if (uSharpness > 0.001) {
      vec3 n = texture2D(tScene, vUv + vec2(0.0, uSceneTexel.y)).rgb;
      vec3 s = texture2D(tScene, vUv - vec2(0.0, uSceneTexel.y)).rgb;
      vec3 e = texture2D(tScene, vUv + vec2(uSceneTexel.x, 0.0)).rgb;
      vec3 w = texture2D(tScene, vUv - vec2(uSceneTexel.x, 0.0)).rgb;
      vec3 blur = (n + s + e + w) * 0.25;
      hdr = max(vec3(0.0), hdr + (hdr - blur) * uSharpness);
    }

    vec3 bloom = (
      texture2D(tBloomTight, vUv).rgb * 0.58 +
      texture2D(tBloomWide, vUv).rgb * 0.62
    ) * uBloomStrength;

    vec3 col = (hdr + bloom) * uExposure;
    col = acesFilm(col);

    // Subtle lift so shadow faces never crush to flat black + cinematic cool/warm grade
    float luma = dot(col, vec3(0.2126, 0.7152, 0.0722));
    col = max(col, col * 1.0 + vec3(0.010, 0.016, 0.014) * (1.0 - smoothstep(0.0, 0.30, luma)));
    col *= mix(vec3(0.95, 1.02, 1.05), vec3(1.04, 1.01, 0.96), smoothstep(0.18, 0.82, luma));
    col = mix(vec3(luma), col, 1.13);

    // Soft cinematic edge vignette
    vec2 vigUv = vUv * 2.0 - 1.0;
    float vig = 1.0 - dot(vigUv * vec2(0.86, 0.96), vigUv * vec2(0.86, 0.96)) * uVignette;
    col *= clamp(vig, 0.66, 1.0);

    // Linear to sRGB + micro-dither (eliminates sky banding)
    col = pow(max(col, vec3(0.0)), vec3(1.0 / 2.2));
    col += (hash12(gl_FragCoord.xy + fract(uTime) * 17.0) - 0.5) / 255.0;

    gl_FragColor = vec4(clamp(col, 0.0, 1.0), 1.0);
  }
`;

export class PostProcessor {
  constructor(renderer, isMobile = false, initiallyEnabled = true) {
    this.renderer = renderer;
    this.isMobile = isMobile;
    this.enabled = Boolean(initiallyEnabled);
    this.exposure = 1.18;
    this.bloomStrength = isMobile ? 0.58 : 0.76;
    this._initialized = false;
    this._lastW = 0;
    this._lastH = 0;

    if (this.enabled) {
      this._initTargets();
    }
    this._syncRendererToneMapping();
  }

  _initTargets() {
    if (this._initialized) return;
    this._initialized = true;

    const gl = this.renderer.getContext();
    const isWebGL2 = this.renderer.capabilities.isWebGL2;
    const canHalfFloat = isWebGL2 && Boolean(
      gl.getExtension('EXT_color_buffer_float') || gl.getExtension('EXT_color_buffer_half_float')
    );
    const rtType = canHalfFloat ? THREE.HalfFloatType : THREE.UnsignedByteType;

    const size = this.renderer.getDrawingBufferSize(new THREE.Vector2());
    const w = Math.max(2, size.x);
    const h = Math.max(2, size.y);
    const qW = Math.max(2, Math.floor(w / 4));
    const qH = Math.max(2, Math.floor(h / 4));
    const eW = Math.max(2, Math.floor(w / 8));
    const eH = Math.max(2, Math.floor(h / 8));
    this._lastW = w;
    this._lastH = h;

    this.sceneRT = new THREE.WebGLRenderTarget(w, h, {
      type: rtType,
      minFilter: THREE.LinearFilter,
      magFilter: THREE.LinearFilter,
      depthBuffer: true,
      stencilBuffer: false,
    });

    const bloomOpts = {
      type: rtType,
      minFilter: THREE.LinearFilter,
      magFilter: THREE.LinearFilter,
      depthBuffer: false,
      stencilBuffer: false,
    };

    this.brightRT = new THREE.WebGLRenderTarget(qW, qH, bloomOpts);
    this.blurA = new THREE.WebGLRenderTarget(qW, qH, bloomOpts);
    this.blurB = new THREE.WebGLRenderTarget(qW, qH, bloomOpts);
    this.wideA = new THREE.WebGLRenderTarget(eW, eH, bloomOpts);
    this.wideB = new THREE.WebGLRenderTarget(eW, eH, bloomOpts);

    this.quadCamera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    this.quadGeo = new THREE.PlaneGeometry(2, 2);

    this.brightMat = new THREE.ShaderMaterial({
      uniforms: {
        tDiffuse: { value: null },
        uThreshold: { value: 0.90 },
        uKnee: { value: 0.44 },
      },
      vertexShader: FULLSCREEN_VERT,
      fragmentShader: BRIGHT_PASS_FRAG,
      depthTest: false,
      depthWrite: false,
    });

    this.blurMat = new THREE.ShaderMaterial({
      uniforms: {
        tDiffuse: { value: null },
        uTexelSize: { value: new THREE.Vector2(1 / qW, 1 / qH) },
        uDirection: { value: new THREE.Vector2(1, 0) },
      },
      vertexShader: FULLSCREEN_VERT,
      fragmentShader: BLUR_FRAG,
      depthTest: false,
      depthWrite: false,
    });

    this.compositeMat = new THREE.ShaderMaterial({
      uniforms: {
        tScene: { value: this.sceneRT.texture },
        tBloomTight: { value: this.blurB.texture },
        tBloomWide: { value: this.wideB.texture },
        uSceneTexel: { value: new THREE.Vector2(1 / w, 1 / h) },
        uExposure: { value: this.exposure },
        uBloomStrength: { value: this.bloomStrength },
        uVignette: { value: 0.20 },
        uSharpness: { value: this.isMobile ? 0.14 : 0.22 },
        uTime: { value: 0 },
      },
      vertexShader: FULLSCREEN_VERT,
      fragmentShader: COMPOSITE_FRAG,
      depthTest: false,
      depthWrite: false,
    });

    this.quadMesh = new THREE.Mesh(this.quadGeo, this.compositeMat);
    this.quadScene = new THREE.Scene();
    this.quadScene.add(this.quadMesh);
  }

  _syncRendererToneMapping() {
    if (this.enabled) {
      this.renderer.toneMapping = THREE.NoToneMapping;
    } else {
      this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
      // Match composite bloom-ON apparent brightness closely when bloom is OFF
      this.renderer.toneMappingExposure = this.exposure * 1.04;
    }
  }

  setExposure(exp) {
    this.exposure = exp;
    if (!this.enabled) {
      this.renderer.toneMappingExposure = this.exposure * 1.04;
    }
  }

  setEnabled(flag) {
    this.enabled = Boolean(flag);
    if (this.enabled) this._initTargets();
    this._syncRendererToneMapping();
  }

  setSize(cssW, cssH) {
    if (!this._initialized) return;
    const dpr = this.renderer.getPixelRatio();
    const w = Math.max(2, Math.floor(cssW * dpr));
    const h = Math.max(2, Math.floor(cssH * dpr));
    if (w === this._lastW && h === this._lastH) return;
    this._lastW = w;
    this._lastH = h;

    const qW = Math.max(2, Math.floor(w / 4));
    const qH = Math.max(2, Math.floor(h / 4));
    const eW = Math.max(2, Math.floor(w / 8));
    const eH = Math.max(2, Math.floor(h / 8));

    this.sceneRT.setSize(w, h);
    this.brightRT.setSize(qW, qH);
    this.blurA.setSize(qW, qH);
    this.blurB.setSize(qW, qH);
    this.wideA.setSize(eW, eH);
    this.wideB.setSize(eW, eH);
    this.compositeMat.uniforms.uSceneTexel.value.set(1 / w, 1 / h);
  }

  render(scene, camera, elapsed = 0) {
    if (!this.enabled) {
      this.renderer.setRenderTarget(null);
      this.renderer.render(scene, camera);
      return;
    }
    if (!this._initialized) this._initTargets();

    const r = this.renderer;

    // 1. Render main HDR scene
    r.setRenderTarget(this.sceneRT);
    r.clear();
    r.render(scene, camera);

    // 2. Bright-pass extraction (quarter-res)
    this.brightMat.uniforms.tDiffuse.value = this.sceneRT.texture;
    this.quadMesh.material = this.brightMat;
    r.setRenderTarget(this.brightRT);
    r.render(this.quadScene, this.quadCamera);

    // 3. Tight separable Gaussian blur (quarter-res)
    this.quadMesh.material = this.blurMat;
    this.blurMat.uniforms.uTexelSize.value.set(1 / this.blurA.width, 1 / this.blurA.height);
    this.blurMat.uniforms.tDiffuse.value = this.brightRT.texture;
    this.blurMat.uniforms.uDirection.value.set(1.25, 0);
    r.setRenderTarget(this.blurA);
    r.render(this.quadScene, this.quadCamera);

    this.blurMat.uniforms.tDiffuse.value = this.blurA.texture;
    this.blurMat.uniforms.uDirection.value.set(0, 1.25);
    r.setRenderTarget(this.blurB);
    r.render(this.quadScene, this.quadCamera);

    // 4. Wide soft halo blur (eighth-res — ultra cheap!)
    this.blurMat.uniforms.uTexelSize.value.set(1 / this.wideA.width, 1 / this.wideA.height);
    this.blurMat.uniforms.tDiffuse.value = this.blurB.texture;
    this.blurMat.uniforms.uDirection.value.set(1.6, 0);
    r.setRenderTarget(this.wideA);
    r.render(this.quadScene, this.quadCamera);

    this.blurMat.uniforms.tDiffuse.value = this.wideA.texture;
    this.blurMat.uniforms.uDirection.value.set(0, 1.6);
    r.setRenderTarget(this.wideB);
    r.render(this.quadScene, this.quadCamera);

    // 5. Composite HDR + Dual Bloom + Sharpening + ACES filmic + vignette
    this.compositeMat.uniforms.tScene.value = this.sceneRT.texture;
    this.compositeMat.uniforms.tBloomTight.value = this.blurB.texture;
    this.compositeMat.uniforms.tBloomWide.value = this.wideB.texture;
    this.compositeMat.uniforms.uExposure.value = this.exposure;
    this.compositeMat.uniforms.uBloomStrength.value = this.bloomStrength;
    this.compositeMat.uniforms.uTime.value = elapsed;

    this.quadMesh.material = this.compositeMat;
    r.setRenderTarget(null);
    r.render(this.quadScene, this.quadCamera);
  }

  dispose() {
    this.sceneRT?.dispose();
    this.brightRT?.dispose();
    this.blurA?.dispose();
    this.blurB?.dispose();
    this.wideA?.dispose();
    this.wideB?.dispose();
    this.quadGeo?.dispose();
    this.brightMat?.dispose();
    this.blurMat?.dispose();
    this.compositeMat?.dispose();
  }
}
