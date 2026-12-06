import * as THREE from 'three';
import { SkyBackdrop } from './world/SkyBackdrop.js';
import { Terrain } from './world/Terrain.js';
import { Player } from './entities/Player.js';
import { EnemyManager } from './entities/EnemyManager.js';
import { NpcManager } from './entities/NpcManager.js';
import { InventorySystem } from './systems/InventorySystem.js';
import { QuestSystem } from './systems/QuestSystem.js';
import { HarvestSystem } from './systems/HarvestSystem.js';
import { SaveSystem } from './systems/SaveSystem.js';
import { SoundSynth } from './systems/SoundSynth.js';
import { Hud } from './ui/Hud.js';
import { Minimap } from './ui/Minimap.js';
import { ModalUi } from './ui/ModalUi.js';
import { MobileControls } from './ui/MobileControls.js';
import { setTextureAnisotropy } from './graphics/PbrTextures.js';
import { PostProcessor } from './graphics/PostProcessor.js';
import { VfxSystem } from './graphics/VfxSystem.js';
import { GraphicsSettings } from './graphics/GraphicsSettings.js';

const isMobile =
  window.matchMedia('(pointer: coarse)').matches ||
  'ontouchstart' in window ||
  navigator.maxTouchPoints > 0;

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x182629);
scene.fog = new THREE.FogExp2(0x283a3b, 0.0076);

const camera = new THREE.PerspectiveCamera(58, window.innerWidth / window.innerHeight, 0.1, 340);

const renderer = new THREE.WebGLRenderer({ antialias: !isMobile, powerPreference: 'high-performance' });
const gl = renderer.getContext();
const dbg = gl.getExtension('WEBGL_debug_renderer_info');
const gpuName = [
  gl.getParameter(gl.RENDERER),
  dbg ? gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) : '',
].join(' ');
const isSoftwareGpu = /swiftshader|llvmpipe|softpipe|software|mesa offscreen/i.test(gpuName);
setTextureAnisotropy(isSoftwareGpu || isMobile ? 1 : 4);

renderer.setSize(window.innerWidth, window.innerHeight);
renderer.setPixelRatio(isSoftwareGpu ? 1 : Math.min(window.devicePixelRatio || 1, isMobile ? 1.5 : 2));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = isSoftwareGpu ? THREE.PCFShadowMap : THREE.PCFSoftShadowMap;
renderer.outputColorSpace = THREE.SRGBColorSpace;
document.body.appendChild(renderer.domElement);

// Persistent Graphics Settings (auto-detects optimal preset per device, saved in localStorage)
const graphicsSettings = new GraphicsSettings({ isMobile, isSoftwareGpu });

// Custom HDR Bloom + ACES Filmic + Vignette + Dither post-processing pipeline
const postProcessor = new PostProcessor(renderer, isMobile || isSoftwareGpu, Boolean(graphicsSettings.state.bloom));

// Balanced 3-point twilight wasteland lighting (hemisphere + warm sun + cool cyan rim fill)
const hemiLight = new THREE.HemisphereLight(0xb8eef2, 0x5c5142, isSoftwareGpu ? 1.62 : 1.18);
scene.add(hemiLight);

const sunOffset = new THREE.Vector3(54, 42, -78);
const sunLight = new THREE.DirectionalLight(0xffcf94, 2.05);
sunLight.position.copy(sunOffset);
sunLight.castShadow = true;
const initialShadowSize = isSoftwareGpu ? 512 : isMobile ? 1024 : 2048;
sunLight.shadow.mapSize.set(initialShadowSize, initialShadowSize);
sunLight.shadow.camera.near = 6;
sunLight.shadow.camera.far = 185;
const shadowExtent = 44;
sunLight.shadow.camera.left = -shadowExtent;
sunLight.shadow.camera.right = shadowExtent;
sunLight.shadow.camera.top = shadowExtent;
sunLight.shadow.camera.bottom = -shadowExtent;
sunLight.shadow.bias = -0.00035;
sunLight.shadow.normalBias = 0.045;
scene.add(sunLight);
scene.add(sunLight.target);

// Cool twilight cyan rim/fill light opposite the sun (toggled by GraphicsSettings)
const rimLight = new THREE.DirectionalLight(0x72dceb, 0.74);
rimLight.position.set(-48, 28, 64);

// Core MMORPG systems + VFX engine
const sound = new SoundSynth();
const hud = new Hud(camera);
const minimap = new Minimap('minimap-canvas');
const vfx = new VfxSystem(scene);
const skyBackdrop = new SkyBackdrop(scene);
const terrain = new Terrain(scene);
const inventory = new InventorySystem();
const player = new Player(scene, camera, terrain, sound, hud, inventory, vfx);
const quests = new QuestSystem(inventory, player, sound, hud);
const saveSystem = new SaveSystem(player, inventory, quests);
const harvestSystem = new HarvestSystem(scene, terrain, sound, hud, inventory, quests, vfx);
const npcManager = new NpcManager(scene, terrain);
const enemyManager = new EnemyManager(scene, terrain, sound, hud, player, harvestSystem, quests, vfx);
const modalUi = new ModalUi(player, inventory, quests, saveSystem, sound, hud, graphicsSettings);

// Bind live graphics targets & apply saved/auto-detected preset immediately
graphicsSettings.attachTargets({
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
});

// Dynamic zone atmosphere presets (IDs match ZONES in GameData.js)
const ZONE_ATMOSPHERE = {
  sanctuary: {
    fogColor: new THREE.Color(0x273b3d),
    fogDensity: 0.0066,
    skyTint: new THREE.Color(0xffffff),
    rim: new THREE.Color(0x76e6ef),
  },
  crater: {
    fogColor: new THREE.Color(0x263e28),
    fogDensity: 0.0102,
    skyTint: new THREE.Color(0xc8f0c2),
    rim: new THREE.Color(0x7eff6e),
  },
  mire: {
    fogColor: new THREE.Color(0x243b2a),
    fogDensity: 0.0098,
    skyTint: new THREE.Color(0xc2ebd0),
    rim: new THREE.Color(0x76f57e),
  },
  ruins: {
    fogColor: new THREE.Color(0x36342f),
    fogDensity: 0.0084,
    skyTint: new THREE.Color(0xf2e3d0),
    rim: new THREE.Color(0x88b4cc),
  },
  ashwood: {
    fogColor: new THREE.Color(0x303b34),
    fogDensity: 0.0074,
    skyTint: new THREE.Color(0xeef5e8),
    rim: new THREE.Color(0x8be2b8),
  },
  boss_lair: {
    fogColor: new THREE.Color(0x2b223a),
    fogDensity: 0.0094,
    skyTint: new THREE.Color(0xdcc2f5),
    rim: new THREE.Color(0xc578ff),
  },
  wasteland: {
    fogColor: new THREE.Color(0x2b3a3a),
    fogDensity: 0.0076,
    skyTint: new THREE.Color(0xf5f5f0),
    rim: new THREE.Color(0x72dceb),
  },
};

// Load existing save if present
const hadSave = saveSystem.load();
hud.updateQuestTracker(quests);
quests.onChange(() => hud.updateQuestTracker(quests));

function interactNearestNpc() {
  if (npcManager.nearestNpc && !player.isDead && !modalUi.isOpen) {
    modalUi.openNpc(npcManager.nearestNpc);
    return true;
  }
  return false;
}

player.onActionKey = (action) => {
  if (action === 'interact') interactNearestNpc();
};

const mobileControls = new MobileControls(
  renderer.domElement,
  player,
  harvestSystem,
  sound,
  interactNearestNpc,
);
player.setTouchMoveSource(mobileControls.move);

// Reliable tap/click binder for both desktop mouse and iOS/iPadOS touch
function bindUiTap(el, handler) {
  if (!el) return;
  let lastTouchAt = 0;
  let startX = 0;
  let startY = 0;

  el.addEventListener('touchstart', (e) => {
    const t = e.changedTouches?.[0];
    if (t) {
      startX = t.clientX;
      startY = t.clientY;
    }
  }, { passive: true });

  el.addEventListener('touchend', (e) => {
    const t = e.changedTouches?.[0];
    if (t && Math.hypot(t.clientX - startX, t.clientY - startY) > 18) return;
    e.preventDefault();
    e.stopPropagation();
    lastTouchAt = Date.now();
    sound.unlock();
    handler();
  }, { passive: false });

  el.addEventListener('click', (e) => {
    if (Date.now() - lastTouchAt < 500) return;
    e.stopPropagation();
    handler();
  });
}

// Graphics settings HUD pill & button sync
const gfxToggleBtn = document.getElementById('gfx-toggle');
function syncGfxLabel() {
  if (gfxToggleBtn) {
    gfxToggleBtn.textContent = `GFX: ${graphicsSettings.getPresetLabel()}`;
  }
}
syncGfxLabel();
graphicsSettings.onChange(syncGfxLabel);
bindUiTap(gfxToggleBtn, () => modalUi.open('graphics'));

// Wire top HUD menu & quick-action bar buttons (works on both desktop & touch)
bindUiTap(document.getElementById('hud-btn-bag'), () => modalUi.open('bag'));
bindUiTap(document.getElementById('hud-btn-quest'), () => modalUi.open('quests'));
bindUiTap(document.getElementById('hud-btn-craft'), () => modalUi.open('craft'));
bindUiTap(document.getElementById('hud-btn-home'), () => player.recallToLobby());
bindUiTap(document.getElementById('hud-btn-gfx'), () => modalUi.open('graphics'));
bindUiTap(document.getElementById('hud-btn-save'), () => modalUi.open('save'));

bindUiTap(document.getElementById('slot-suture'), () => player.useQuickItem('bio_suture'));
bindUiTap(document.getElementById('slot-tonic'), () => player.useQuickItem('chelation_tonic'));
bindUiTap(document.getElementById('slot-surge'), () => player.tryMutagenSurge());
bindUiTap(document.getElementById('slot-bolt'), () => player.tryRangedAttack());

// Welcome zone banner
let lastZoneId = '';
hud.showZoneBanner(
  'AEGIS SANCTUARY',
  hadSave ? 'Welcome back, Runner · Progress Loaded' : 'Safe Lobby · Talk to NPCs or venture beyond the gates',
  '#68fff0',
);

// Periodic auto-save every 15s
setInterval(() => {
  if (!player.isDead) saveSystem.save();
}, 15000);

function handleResize() {
  const w = window.innerWidth;
  const h = window.innerHeight;
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
  graphicsSettings.applyAll();
}
window.addEventListener('resize', handleResize);
window.visualViewport?.addEventListener('resize', handleResize);
window.addEventListener('orientationchange', () => setTimeout(handleResize, 120));

const clock = new THREE.Clock();
const fpsEl = document.getElementById('fps-badge');
let fpsFrames = 0;
let fpsLastTime = performance.now();

function scheduleNextFrame() {
  if (isSoftwareGpu) {
    setTimeout(() => requestAnimationFrame(animate), 12);
  } else {
    requestAnimationFrame(animate);
  }
}

function animate() {
  scheduleNextFrame();
  const dt = Math.min(clock.getDelta(), 0.05);
  const elapsed = clock.elapsedTime;

  skyBackdrop.update(dt, player.position);
  terrain.update(dt, elapsed);
  vfx.update(dt);

  const { radRate } = player.update(dt, enemyManager.enemies);
  enemyManager.update(dt, player, harvestSystem);

  // Snap directional shadow camera around the player to keep shadows razor-sharp across the whole world
  if (sunLight.castShadow && sunLight.shadow.mapSize.x > 0) {
    const shadowTexelSize = (shadowExtent * 2) / sunLight.shadow.mapSize.x;
    const snapX = Math.round(player.position.x / shadowTexelSize) * shadowTexelSize;
    const snapZ = Math.round(player.position.z / shadowTexelSize) * shadowTexelSize;
    sunLight.target.position.set(snapX, 0, snapZ);
    sunLight.position.set(snapX + sunOffset.x, sunOffset.y, snapZ + sunOffset.z);
  }

  const nearestNpc = npcManager.update(dt, elapsed, player.position);
  if (nearestNpc && !modalUi.isOpen && !player.isDead) {
    hud.updateInteractPrompt({ type: 'npc', label: nearestNpc.name }, 0);
  }
  harvestSystem.update(dt, elapsed, player, Boolean(nearestNpc));
  mobileControls.update(player, harvestSystem, nearestNpc);

  const zone = terrain.getZoneAt(player.position);
  if (zone.id !== lastZoneId) {
    if (lastZoneId) {
      const color = zone.safe ? '#68fff0' : zone.id === 'boss_lair' ? '#df87ff' : '#a8ff78';
      hud.showZoneBanner(zone.name, zone.subtitle, color);
    }
    lastZoneId = zone.id;
  }

  // Smoothly blend biome atmosphere (fog, sky tint, rim light)
  const atmo = ZONE_ATMOSPHERE[zone.id] || ZONE_ATMOSPHERE.wasteland;
  const atmoLerp = Math.min(1, dt * 1.6);
  scene.fog.color.lerp(atmo.fogColor, atmoLerp);
  scene.fog.density = THREE.MathUtils.lerp(scene.fog.density, atmo.fogDensity, atmoLerp);
  rimLight.color.lerp(atmo.rim, atmoLerp);
  skyBackdrop.setAtmosphereTint(atmo.skyTint, atmoLerp);

  hud.updateVitals(player, inventory, zone, radRate);
  hud.updateNpcLabels(npcManager.npcs, player.position, quests.getWardenMarker());
  hud.updateEnemyBar(enemyManager.getNearestVisibleEnemy(player.position));
  hud.updateBossBar(enemyManager.getActiveBoss(player.position));
  hud.updateTimers(dt);

  minimap.render(player, terrain, npcManager.npcs, enemyManager.enemies, harvestSystem.nodes);

  postProcessor.render(scene, camera, elapsed);

  // Rolling FPS counter when enabled in Graphics Settings
  if (graphicsSettings.state.showFps && fpsEl) {
    fpsFrames++;
    const now = performance.now();
    const span = now - fpsLastTime;
    if (span >= 350) {
      const fps = Math.round((fpsFrames * 1000) / span);
      fpsEl.textContent = `${fps} FPS`;
      fpsFrames = 0;
      fpsLastTime = now;
    }
  } else {
    fpsFrames = 0;
    fpsLastTime = performance.now();
  }
}

animate();
