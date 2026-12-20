import * as THREE from 'three';
import { WAYPOINTS } from './data/GameData.js?v=5.1';
import { SkyBackdrop } from './world/SkyBackdrop.js?v=5.2';
import { Terrain } from './world/Terrain.js?v=5.3';
import { InteractiveProps } from './world/InteractiveProps.js?v=5.3';
import { LootDropManager } from './world/LootDropManager.js?v=5.3';
import { Player } from './entities/Player.js?v=5.3';
import { CompanionDrone } from './entities/CompanionDrone.js?v=5.3';
import { EnemyManager } from './entities/EnemyManager.js?v=5.3';
import { NpcManager } from './entities/NpcManager.js?v=5.3';
import { AiRunnerManager } from './entities/AiRunnerManager.js?v=5.3';
import { InventorySystem } from './systems/InventorySystem.js?v=5.1';
import { ProgressionSystem } from './systems/ProgressionSystem.js?v=5.1';
import { QuestSystem } from './systems/QuestSystem.js?v=5.1';
import { HarvestSystem } from './systems/HarvestSystem.js?v=5.3';
import { WorldEventSystem } from './systems/WorldEventSystem.js?v=5.3';
import { DungeonSystem } from './systems/DungeonSystem.js?v=5.3';
import { SaveSystem } from './systems/SaveSystem.js?v=5.1';
import { SoundSynth } from './systems/SoundSynth.js?v=5.1';
import { Hud } from './ui/Hud.js?v=5.2';
import { Minimap } from './ui/Minimap.js?v=5.2';
import { ModalUi } from './ui/ModalUi.js?v=5.3';
import { WorldMapUi } from './ui/WorldMapUi.js?v=5.1';
import { ActivityFeedUi } from './ui/ActivityFeedUi.js?v=5.1';
import { MainMenuUi } from './ui/MainMenuUi.js?v=5.3';
import { MobileControls } from './ui/MobileControls.js?v=5.1';
import { setTextureAnisotropy, setTextureQuality } from './graphics/PbrTextures.js?v=5.2';
import { PostProcessor } from './graphics/PostProcessor.js?v=5.2';
import { VfxSystem } from './graphics/VfxSystem.js?v=5.3';
import { GraphicsSettings } from './graphics/GraphicsSettings.js?v=5.2';

const isMobile =
  window.matchMedia('(pointer: coarse)').matches ||
  'ontouchstart' in window ||
  navigator.maxTouchPoints > 0;

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x1b241b);
scene.fog = new THREE.FogExp2(0x3a422c, 0.0050);

const camera = new THREE.PerspectiveCamera(58, window.innerWidth / window.innerHeight, 0.1, 520);

const renderer = new THREE.WebGLRenderer({ antialias: !isMobile, powerPreference: 'high-performance' });
const gl = renderer.getContext();
const dbg = gl.getExtension('WEBGL_debug_renderer_info');
const gpuName = [
  gl.getParameter(gl.RENDERER),
  dbg ? gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) : '',
].join(' ');
const isSoftwareGpu = /swiftshader|llvmpipe|softpipe|software|mesa offscreen/i.test(gpuName);
const maxAniso = renderer.capabilities?.getMaxAnisotropy?.() || 1;
setTextureAnisotropy(isSoftwareGpu ? 1 : Math.min(maxAniso, isMobile ? 2 : 8));
setTextureQuality(isSoftwareGpu || isMobile ? 'mobile' : 'desktop');

renderer.setSize(window.innerWidth, window.innerHeight);
renderer.setPixelRatio(isSoftwareGpu ? 1 : Math.min(window.devicePixelRatio || 1, isMobile ? 1.5 : 2));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = isSoftwareGpu ? THREE.PCFShadowMap : THREE.PCFSoftShadowMap;
if (isMobile) renderer.shadowMap.autoUpdate = false;
renderer.outputColorSpace = THREE.SRGBColorSpace;
document.body.appendChild(renderer.domElement);

// Persistent Graphics Settings
const graphicsSettings = new GraphicsSettings({ isMobile, isSoftwareGpu });
const postProcessor = new PostProcessor(renderer, isMobile || isSoftwareGpu, Boolean(graphicsSettings.state.bloom));

// Fallout twilight lighting (modulated dynamically by Day/Night cycle)
const baseHemiIntensity = isSoftwareGpu ? 1.85 : 1.28;
const baseSunIntensity = 2.15;
const hemiLight = new THREE.HemisphereLight(0xd8ecc0, 0x625d44, baseHemiIntensity);
scene.add(hemiLight);
const ambientFill = new THREE.AmbientLight(0xd2e4d8, isSoftwareGpu ? 0.52 : 0.16);
scene.add(ambientFill);

const sunOffset = new THREE.Vector3(58, 46, -82);
const sunLight = new THREE.DirectionalLight(0xffe49e, baseSunIntensity);
sunLight.position.copy(sunOffset);
sunLight.castShadow = true;
const initialShadowSize = isSoftwareGpu ? 512 : isMobile ? 1024 : 2048;
sunLight.shadow.mapSize.set(initialShadowSize, initialShadowSize);
sunLight.shadow.camera.near = 6;
sunLight.shadow.camera.far = 200;
const shadowExtent = 48;
sunLight.shadow.camera.left = -shadowExtent;
sunLight.shadow.camera.right = shadowExtent;
sunLight.shadow.camera.top = shadowExtent;
sunLight.shadow.camera.bottom = -shadowExtent;
sunLight.shadow.bias = -0.00035;
sunLight.shadow.normalBias = 0.045;
scene.add(sunLight);
scene.add(sunLight.target);

const rimLight = new THREE.DirectionalLight(0x88f572, 0.78);
rimLight.position.set(-52, 30, 68);

// Core v5.3 Single-Player MMORPG Systems
const sound = new SoundSynth();
const hud = new Hud(camera);
const minimap = new Minimap('minimap-canvas');
const activityFeed = new ActivityFeedUi();
const vfx = new VfxSystem(scene);
const skyBackdrop = new SkyBackdrop(scene);
const terrain = new Terrain(scene);
const inventory = new InventorySystem();
const progression = new ProgressionSystem(inventory, sound, hud);
const player = new Player(scene, camera, terrain, sound, hud, inventory, vfx, progression);
player.skyBackdrop = skyBackdrop;
const quests = new QuestSystem(inventory, player, sound, hud, progression);
progression.attach(player, quests);

const interactiveProps = new InteractiveProps(scene, terrain, sound, hud, inventory, progression, vfx);
player.interactiveProps = interactiveProps;

const companionDrone = new CompanionDrone(scene, terrain, sound, vfx, progression);
const harvestSystem = new HarvestSystem(scene, terrain, sound, hud, inventory, quests, vfx);
const npcManager = new NpcManager(scene, terrain);
const lootDropManager = new LootDropManager(scene, terrain, inventory, sound, hud, vfx, activityFeed);
const enemyManager = new EnemyManager(scene, terrain, sound, hud, player, harvestSystem, quests, vfx, progression, interactiveProps);
enemyManager.activityFeed = activityFeed;
enemyManager.lootDropManager = lootDropManager;

const aiRunnerManager = new AiRunnerManager(scene, terrain, vfx, activityFeed);
const worldEvents = new WorldEventSystem(scene, terrain, enemyManager, interactiveProps, progression, sound, hud, skyBackdrop);
worldEvents.activityFeed = activityFeed;
player.worldEvents = worldEvents;

const dungeonSystem = new DungeonSystem(terrain, enemyManager, interactiveProps, progression, sound, hud, activityFeed, vfx);
player.dungeonSystem = dungeonSystem;

const saveSystem = new SaveSystem(player, inventory, quests, progression);
const modalUi = new ModalUi(player, inventory, quests, saveSystem, sound, hud, graphicsSettings, progression);
modalUi.dungeonSystem = dungeonSystem;
const worldMapUi = new WorldMapUi(player, terrain, progression, enemyManager, interactiveProps, worldEvents, modalUi);
modalUi.worldMapUi = worldMapUi;

// Apply Graphics Settings to all live targets
graphicsSettings.attachTargets({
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
});

// Radioactive Biome Atmosphere Presets (fog + sky tint + rim light)
const ZONE_ATMOSPHERE = {
  sanctuary: {
    fogColor: new THREE.Color(0x273a37),
    fogDensity: 0.0046,
    skyTint: new THREE.Color(0xf2fff8),
    rim: new THREE.Color(0x76e6ef),
  },
  bunker_09: {
    fogColor: new THREE.Color(0x263836),
    fogDensity: 0.0048,
    skyTint: new THREE.Color(0xeefcf5),
    rim: new THREE.Color(0x76e6ef),
  },
  ashwood: {
    fogColor: new THREE.Color(0x3a4028),
    fogDensity: 0.0056,
    skyTint: new THREE.Color(0xedf0c8),
    rim: new THREE.Color(0xb2e868),
  },
  ruins: {
    fogColor: new THREE.Color(0x3d3a2c),
    fogDensity: 0.0062,
    skyTint: new THREE.Color(0xf0e0bc),
    rim: new THREE.Color(0xd9b86c),
  },
  ash_wastes: {
    fogColor: new THREE.Color(0x473b26),
    fogDensity: 0.0060,
    skyTint: new THREE.Color(0xf5d6a0),
    rim: new THREE.Color(0xf0aa52),
  },
  crater: {
    fogColor: new THREE.Color(0x2c4520),
    fogDensity: 0.0074,
    skyTint: new THREE.Color(0xcff5a8),
    rim: new THREE.Color(0x8eff4a),
  },
  mire: {
    fogColor: new THREE.Color(0x264225),
    fogDensity: 0.0078,
    skyTint: new THREE.Color(0xc2f2b4),
    rim: new THREE.Color(0x78f56c),
  },
  meltdown: {
    fogColor: new THREE.Color(0x364a1c),
    fogDensity: 0.0082,
    skyTint: new THREE.Color(0xddff8c),
    rim: new THREE.Color(0xc8ff38),
  },
  boss_lair: {
    fogColor: new THREE.Color(0x31233e),
    fogDensity: 0.0072,
    skyTint: new THREE.Color(0xdcc2f5),
    rim: new THREE.Color(0xc578ff),
  },
  wasteland: {
    fogColor: new THREE.Color(0x394029),
    fogDensity: 0.0056,
    skyTint: new THREE.Color(0xeef0c8),
    rim: new THREE.Color(0x9ee65a),
  },
};
const STORM_FOG_COLOR = new THREE.Color(0x465a1e);
const STORM_SKY_TINT = new THREE.Color(0xd8ff78);
const PHASE_TINT_COLOR = new THREE.Color();

// Preload existing save (auto-migrates v2/v3/v4 -> v5 seamlessly) before showing Live 3D Main Menu
saveSystem.load();
enemyManager.applyDifficulty();
terrain.syncWaypoints(progression.discoveredWaypoints);
hud.updateQuestTracker(quests);
quests.onChange(() => hud.updateQuestTracker(quests));
progression.onChange(() => terrain.syncWaypoints(progression.discoveredWaypoints));

const mainMenuUi = new MainMenuUi(player, inventory, quests, progression, saveSystem, sound, hud, modalUi, activityFeed, terrain);
mainMenuUi.enemyManager = enemyManager;
modalUi.mainMenuUi = mainMenuUi;

activityFeed.push('WORLD', 'Isotope Basin v5.3 Online — Precision Hitboxes, OBB Walls, LOS Raychecks & Arena Bounds active!', '#9eff78');
activityFeed.push('RAD', 'Tip: Tap INV (I) to spend Stat Points, compare gear & drink 90s Buff Stims!', '#b8ff3d');

function interactNearest() {
  if (player.isDead || modalUi.isOpen || worldMapUi.isOpen || mainMenuUi.isOpen) return false;
  if (npcManager.nearestNpc) {
    modalUi.openNpc(npcManager.nearestNpc);
    return true;
  }
  if (lootDropManager.nearestDrop) {
    lootDropManager.tryPickupNearest(player);
    saveSystem.save();
    return true;
  }
  if (interactiveProps.nearestChest) {
    interactiveProps.tryInteractNearestChest(player);
    saveSystem.save();
    return true;
  }
  const nearRift = terrain.getNearestRiftPortal?.(player.position);
  if (nearRift && !dungeonSystem.isInRift) {
    dungeonSystem.enterRift(nearRift.id || nearRift.rift?.id, player);
    return true;
  }
  return false;
}

player.onActionKey = (action) => {
  if (action === 'interact') interactNearest();
};

const mobileControls = new MobileControls(
  renderer.domElement,
  player,
  harvestSystem,
  sound,
  interactNearest,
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

// Graphics settings pill sync
const gfxToggleBtn = document.getElementById('gfx-toggle');
function syncGfxLabel() {
  if (gfxToggleBtn) {
    gfxToggleBtn.textContent = `GFX: ${graphicsSettings.getPresetLabel()}`;
  }
}
syncGfxLabel();
graphicsSettings.onChange(syncGfxLabel);
bindUiTap(gfxToggleBtn, () => modalUi.open('graphics'));

// Top-right compact utility pills & minimap tap -> Full World Map
bindUiTap(document.getElementById('hud-btn-map'), () => worldMapUi.open());
bindUiTap(document.getElementById('minimap-canvas'), () => worldMapUi.open());
bindUiTap(document.getElementById('hud-btn-rifts'), () => modalUi.open('rifts'));
bindUiTap(document.getElementById('hud-btn-menu'), () => modalUi.open('bag'));
bindUiTap(document.getElementById('hud-btn-skills'), () => modalUi.open('skills'));

// Bottom-center MMORPG Action Bar
bindUiTap(document.getElementById('slot-dash'), () => player.tryAbilityDash());
bindUiTap(document.getElementById('slot-nova'), () => player.tryAbilityNova());
bindUiTap(document.getElementById('slot-rail'), () => player.tryAbilityRailgun());
bindUiTap(document.getElementById('slot-shield'), () => player.tryAbilityOverdrive());
bindUiTap(document.getElementById('slot-suture'), () => player.useQuickItem('bio_suture'));
bindUiTap(document.getElementById('slot-tonic'), () => player.useQuickItem('chelation_tonic'));
bindUiTap(document.getElementById('slot-mount'), () => player.toggleMount());
bindUiTap(document.getElementById('slot-home'), () => player.recallToLobby());

// Collapsible bottom-left Controls hint
const ctrlToggle = document.getElementById('controls-toggle');
const ctrlPanel = document.getElementById('controls-body');
if (ctrlToggle && ctrlPanel) {
  bindUiTap(ctrlToggle, () => {
    const open = ctrlPanel.classList.toggle('open');
    ctrlToggle.textContent = open ? '✕ HIDE KEYS' : '? CONTROLS';
  });
}

let lastZoneId = '';
player.onTeleport = (x, z) => {
  lastZoneId = terrain.getZoneAt({ x, z }).id;
};

// Auto-save every 15s (only when actively playing)
setInterval(() => {
  if (!player.isDead && !mainMenuUi.isOpen) saveSystem.save();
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
let lastMinimapTime = 0;
let lastWorldMapTime = 0;
let lastShadowX = 9999;
let lastShadowZ = 9999;
let shadowFrameCount = 0;
let autoScaleCooldown = 0;
let emaFps = 60;
let lastScalePerfCheck = performance.now();
let scaleFrames = 0;
const tmpFogCol = new THREE.Color();
const tmpSkyCol = new THREE.Color();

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
  const nowMs = performance.now();

  const curHemiBase = graphicsSettings.targetHemiIntensity ?? baseHemiIntensity;

  // Live 3D Cinematic Orbit Camera while on Main Menu (sweeps across Meltdown Reactor & Sanctuary)
  if (mainMenuUi.isOpen) {
    terrain.update(dt, elapsed, camera.position, false);
    vfx.update(dt);
    vfx.clearCameraShake();
    player.resetCameraSnap();
    const orbitAngle = elapsed * 0.14 + 0.55;
    const focusX = 112;
    const focusZ = -132;
    const camX = focusX + Math.cos(orbitAngle) * 58;
    const camZ = focusZ + Math.sin(orbitAngle) * 58;
    const camY = 24 + Math.sin(elapsed * 0.35) * 4;
    camera.position.set(camX, camY, camZ);
    camera.lookAt(focusX + 20, 9, focusZ - 14);

    skyBackdrop.update(dt, camera.position);
    const phase = skyBackdrop.getTimePhase();
    sunLight.intensity = baseSunIntensity * phase.sunMult;
    hemiLight.intensity = curHemiBase * phase.hemiMult;
    scene.fog.color.lerp(ZONE_ATMOSPHERE.meltdown.fogColor, Math.min(1, dt * 2));
    scene.fog.density = THREE.MathUtils.lerp(scene.fog.density, 0.0052, Math.min(1, dt * 2));
    if (isMobile && sunLight.castShadow) {
      shadowFrameCount++;
      if (shadowFrameCount % 4 === 0) renderer.shadowMap.needsUpdate = true;
    }

    postProcessor.render(scene, camera, elapsed);
    return;
  }

  vfx.setListenerPos(player.position);

  const uiPaused = Boolean(modalUi.isOpen || worldMapUi.isOpen);
  if (!uiPaused) {
    terrain.update(dt, elapsed, player.position, dungeonSystem.isInRift);
    vfx.update(dt);
  }

  let radRate = 0;
  if (!uiPaused) {
    skyBackdrop.update(dt, player.position);
    progression.update(dt);

    radRate = player.update(dt, enemyManager.enemies).radRate;
    // Perfect-Dodge Bullet-Time slows enemies while keeping player full-speed!
    const worldDt = dt * player.getTimeScale();
    enemyManager.update(worldDt, player, harvestSystem);
    companionDrone.update(dt, elapsed, player, enemyManager.enemies, interactiveProps);
    aiRunnerManager.update(dt, elapsed, player, enemyManager.enemies);
    interactiveProps.update(dt, elapsed, player, companionDrone.position);
    worldEvents.update(dt, elapsed, player);
    dungeonSystem.update(dt, player);

    // Discover nearby Fast-Travel Waypoint Beacons automatically when exploring
    if (!player.isDead && !dungeonSystem.isInRift) {
      for (const wp of WAYPOINTS) {
        if (!progression.isWaypointDiscovered(wp.id)) {
          if (Math.hypot(player.position.x - wp.x, player.position.z - wp.z) < 11.5) {
            progression.discoverWaypoint(wp.id);
            saveSystem.save();
          }
        }
      }
    }
  } else {
    // Keep camera/buffs display frozen cleanly while modal/map is open
    radRate = terrain.getRadiationRate(player.position, worldEvents.stormActive);
  }

  // Dynamic shadow camera snap around player (+ mobile shadow-pass throttling)
  if (sunLight.castShadow && sunLight.shadow.mapSize.x > 0) {
    const shadowTexelSize = (shadowExtent * 2) / sunLight.shadow.mapSize.x;
    const snapX = Math.round(player.position.x / shadowTexelSize) * shadowTexelSize;
    const snapZ = Math.round(player.position.z / shadowTexelSize) * shadowTexelSize;
    const moved = Math.hypot(snapX - lastShadowX, snapZ - lastShadowZ) > 0.35;
    sunLight.target.position.set(snapX, 0, snapZ);
    sunLight.position.set(snapX + sunOffset.x, sunOffset.y, snapZ + sunOffset.z);
    if (isMobile) {
      shadowFrameCount++;
      if (!uiPaused && (moved || shadowFrameCount % 3 === 0)) {
        renderer.shadowMap.needsUpdate = true;
        lastShadowX = snapX;
        lastShadowZ = snapZ;
      }
    } else if (moved) {
      lastShadowX = snapX;
      lastShadowZ = snapZ;
    }
  }

  const nearestNpc = npcManager.update(dt, elapsed, player.position);
  const nearestLoot = uiPaused ? lootDropManager.nearestDrop : lootDropManager.update(dt, elapsed, player);
  const nearestChest = interactiveProps.nearestChest;
  const nearestRift = !dungeonSystem.isInRift ? terrain.getNearestRiftPortal?.(player.position) : null;
  const hasPromptOverride = Boolean(nearestNpc || nearestLoot || nearestChest || nearestRift);
  if (uiPaused || player.isDead) {
    hud.updateInteractPrompt(null, 0);
  } else if (nearestNpc) {
    hud.updateInteractPrompt({ type: 'npc', label: nearestNpc.name }, 0);
  } else if (nearestLoot) {
    hud.updateInteractPrompt({ type: 'loot', label: nearestLoot.label }, 0);
  } else if (nearestChest) {
    hud.updateInteractPrompt({ type: 'chest', label: `Tier ${nearestChest.tier} Supply Cache` }, 0);
  } else if (nearestRift) {
    hud.updateInteractPrompt({ type: 'rift', label: nearestRift.name || nearestRift.rift?.name || 'Raid Rift' }, 0);
  }
  harvestSystem.update(uiPaused ? 0 : dt, elapsed, player, hasPromptOverride || player.isDead);
  mobileControls.update(player, harvestSystem, nearestNpc || nearestLoot || nearestChest || nearestRift);

  const zone = terrain.getZoneAt(player.position);
  if (zone.id !== lastZoneId && !dungeonSystem.isInRift) {
    if (lastZoneId) {
      hud.showZoneBanner(zone.name, zone.subtitle, zone.color || '#c4e86b');
    }
    lastZoneId = zone.id;
  }

  // Blend radioactive biome atmosphere + Day/Night cycle + Fallout Storm override
  const phase = skyBackdrop.getTimePhase();
  sunLight.intensity = THREE.MathUtils.lerp(sunLight.intensity, baseSunIntensity * phase.sunMult, Math.min(1, dt * 1.5));
  hemiLight.intensity = THREE.MathUtils.lerp(hemiLight.intensity, curHemiBase * phase.hemiMult, Math.min(1, dt * 1.5));

  const atmo = dungeonSystem.isInRift ? ZONE_ATMOSPHERE.boss_lair : (ZONE_ATMOSPHERE[zone.id] || ZONE_ATMOSPHERE.wasteland);
  const stormBlend = worldEvents.stormActive && !zone.safe && !dungeonSystem.isInRift ? 0.62 : 0;
  PHASE_TINT_COLOR.setHex(phase.tintHex);
  tmpFogCol.copy(atmo.fogColor).lerp(STORM_FOG_COLOR, stormBlend);
  if (phase.isNight) tmpFogCol.multiplyScalar(0.68);
  tmpSkyCol.copy(atmo.skyTint).lerp(PHASE_TINT_COLOR, 0.4).lerp(STORM_SKY_TINT, stormBlend);
  const targetDensity = atmo.fogDensity + (stormBlend > 0 ? 0.0036 : 0) + (!dungeonSystem.isInRift && skyBackdrop.weatherMode === 'acid_rain' ? 0.0018 : 0);

  const atmoLerp = Math.min(1, dt * 1.5);
  scene.fog.color.lerp(tmpFogCol, atmoLerp);
  scene.fog.density = THREE.MathUtils.lerp(scene.fog.density, targetDensity, atmoLerp);
  rimLight.color.lerp(atmo.rim, atmoLerp);
  skyBackdrop.setAtmosphereTint(tmpSkyCol, atmoLerp);

  hud.updateVitals(player, inventory, zone, radRate, progression, worldEvents, skyBackdrop, dungeonSystem);
  hud.updateNpcLabels(npcManager.npcs, player.position, quests.getWardenMarker());
  hud.updateEnemyBar(enemyManager.getNearestVisibleEnemy(player.position));
  hud.updateBossBar(enemyManager.getActiveBoss(player.position));
  hud.updateTimers(dt);

  // Throttle 2D canvas minimap to ~20 Hz for huge mobile & PC CPU savings with zero perceived lag
  if (nowMs - lastMinimapTime >= 50) {
    lastMinimapTime = nowMs;
    minimap.render(player, terrain, npcManager.npcs, enemyManager.enemies, harvestSystem.nodes, {
      discoveredWaypoints: progression.discoveredWaypoints,
      chests: interactiveProps.chests,
      activeEvent: worldEvents.getActiveEventSummary(player.position),
      stormActive: worldEvents.stormActive,
      inRift: dungeonSystem.isInRift,
      aiRunners: aiRunnerManager.runners,
      lootDrops: lootDropManager.drops,
    });
  }

  if (worldMapUi.isOpen && nowMs - lastWorldMapTime >= 66) {
    lastWorldMapTime = nowMs;
    worldMapUi.render();
  }

  postProcessor.render(scene, camera, elapsed);

  // Smart Adaptive Resolution Scaling (skips software GPUs so headless/CPU renders don't thrash)
  if (!isSoftwareGpu && !uiPaused && graphicsSettings.state.autoScale) {
    scaleFrames++;
    autoScaleCooldown = Math.max(0, autoScaleCooldown - dt);
    const scaleSpan = nowMs - lastScalePerfCheck;
    if (scaleSpan >= 900) {
      const sampleFps = (scaleFrames * 1000) / scaleSpan;
      emaFps = emaFps * 0.55 + sampleFps * 0.45;
      scaleFrames = 0;
      lastScalePerfCheck = nowMs;
      if (autoScaleCooldown <= 0) {
        if (emaFps < 36 && graphicsSettings.dynamicDprMult > 0.62) {
          graphicsSettings.applyDynamicScale(graphicsSettings.dynamicDprMult - 0.10);
          autoScaleCooldown = 2.0;
        } else if (emaFps > 55 && graphicsSettings.dynamicDprMult < 1.0) {
          graphicsSettings.applyDynamicScale(graphicsSettings.dynamicDprMult + 0.08);
          autoScaleCooldown = 2.5;
        }
      }
    }
  } else {
    scaleFrames = 0;
    lastScalePerfCheck = nowMs;
  }

  if (graphicsSettings.state.showFps && fpsEl) {
    fpsFrames++;
    const span = nowMs - fpsLastTime;
    if (span >= 350) {
      const fps = Math.round((fpsFrames * 1000) / span);
      fpsEl.textContent = `${fps} FPS`;
      fpsFrames = 0;
      fpsLastTime = nowMs;
    }
  } else {
    fpsFrames = 0;
    fpsLastTime = nowMs;
  }
}

animate();
