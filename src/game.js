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

const isMobile =
  window.matchMedia('(pointer: coarse)').matches ||
  'ontouchstart' in window ||
  navigator.maxTouchPoints > 0;

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x1f3033);
scene.fog = new THREE.FogExp2(0x2c3c3a, 0.0085);

const camera = new THREE.PerspectiveCamera(60, window.innerWidth / window.innerHeight, 0.1, 320);

const renderer = new THREE.WebGLRenderer({ antialias: !isMobile, powerPreference: 'high-performance' });
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, isMobile ? 1.5 : 2));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.12;
document.body.appendChild(renderer.domElement);

// Twilight golden-sunset & cool sky hemisphere lighting
const hemiLight = new THREE.HemisphereLight(0x9bd2d6, 0x3b352c, 0.95);
scene.add(hemiLight);

const sunLight = new THREE.DirectionalLight(0xffcf96, 1.75);
sunLight.position.set(55, 42, -75);
sunLight.castShadow = true;
const shadowSize = isMobile ? 1024 : 2048;
sunLight.shadow.mapSize.set(shadowSize, shadowSize);
sunLight.shadow.camera.near = 5;
sunLight.shadow.camera.far = 190;
const d = 56;
sunLight.shadow.camera.left = -d;
sunLight.shadow.camera.right = d;
sunLight.shadow.camera.top = d;
sunLight.shadow.camera.bottom = -d;
sunLight.shadow.bias = -0.0005;
scene.add(sunLight);

// Core MMORPG systems
const sound = new SoundSynth();
const hud = new Hud(camera);
const minimap = new Minimap('minimap-canvas');
const skyBackdrop = new SkyBackdrop(scene);
const terrain = new Terrain(scene);
const inventory = new InventorySystem();
const player = new Player(scene, camera, terrain, sound, hud, inventory);
const quests = new QuestSystem(inventory, player, sound, hud);
const saveSystem = new SaveSystem(player, inventory, quests);
const harvestSystem = new HarvestSystem(scene, terrain, sound, hud, inventory, quests);
const npcManager = new NpcManager(scene, terrain);
const enemyManager = new EnemyManager(scene, terrain, sound, hud, player, harvestSystem, quests);
const modalUi = new ModalUi(player, inventory, quests, saveSystem, sound, hud);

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

// Wire top HUD menu & quick-action bar buttons (works on both desktop & touch)
document.getElementById('hud-btn-bag')?.addEventListener('click', () => modalUi.open('bag'));
document.getElementById('hud-btn-quest')?.addEventListener('click', () => modalUi.open('quests'));
document.getElementById('hud-btn-craft')?.addEventListener('click', () => modalUi.open('craft'));
document.getElementById('hud-btn-home')?.addEventListener('click', () => player.recallToLobby());
document.getElementById('hud-btn-save')?.addEventListener('click', () => modalUi.open('save'));

document.getElementById('slot-suture')?.addEventListener('click', () => player.useQuickItem('bio_suture'));
document.getElementById('slot-tonic')?.addEventListener('click', () => player.useQuickItem('chelation_tonic'));
document.getElementById('slot-surge')?.addEventListener('click', () => player.tryMutagenSurge());
document.getElementById('slot-bolt')?.addEventListener('click', () => player.tryRangedAttack());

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
  renderer.setSize(w, h);
}
window.addEventListener('resize', handleResize);
window.visualViewport?.addEventListener('resize', handleResize);
window.addEventListener('orientationchange', () => setTimeout(handleResize, 120));

const clock = new THREE.Clock();

function animate() {
  requestAnimationFrame(animate);
  const dt = Math.min(clock.getDelta(), 0.05);
  const elapsed = clock.elapsedTime;

  skyBackdrop.update(dt, player.position);
  terrain.update(dt, elapsed);

  const { radRate } = player.update(dt, enemyManager.enemies);
  enemyManager.update(dt, player, harvestSystem);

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

  hud.updateVitals(player, inventory, zone, radRate);
  hud.updateNpcLabels(npcManager.npcs, player.position, quests.getWardenMarker());
  hud.updateEnemyBar(enemyManager.getNearestVisibleEnemy(player.position));
  hud.updateBossBar(enemyManager.getActiveBoss(player.position));
  hud.updateTimers(dt);

  minimap.render(player, terrain, npcManager.npcs, enemyManager.enemies, harvestSystem.nodes);

  renderer.render(scene, camera);
}

animate();
