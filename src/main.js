import * as THREE from 'three';
import { Terrain } from './world/Terrain.js';
import { Player } from './entities/Player.js';
import { MutantEnemy } from './entities/MutantEnemy.js';
import { HarvestSystem } from './systems/HarvestSystem.js';
import { SoundSynth } from './systems/SoundSynth.js';
import { Hud } from './ui/Hud.js';
import { MobileControls } from './ui/MobileControls.js';

const isMobile =
  window.matchMedia('(pointer: coarse)').matches ||
  'ontouchstart' in window ||
  navigator.maxTouchPoints > 0;

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x1b241f);
scene.fog = new THREE.FogExp2(0x1b241f, 0.018);

const camera = new THREE.PerspectiveCamera(60, window.innerWidth / window.innerHeight, 0.1, 180);

const renderer = new THREE.WebGLRenderer({ antialias: !isMobile, powerPreference: 'high-performance' });
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, isMobile ? 1.5 : 2));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
document.body.appendChild(renderer.domElement);

const hemiLight = new THREE.HemisphereLight(0x9fb8a8, 0x2b2922, 0.85);
scene.add(hemiLight);

const sunLight = new THREE.DirectionalLight(0xffebd1, 1.5);
sunLight.position.set(22, 32, 18);
sunLight.castShadow = true;
const shadowSize = isMobile ? 1024 : 2048;
sunLight.shadow.mapSize.set(shadowSize, shadowSize);
sunLight.shadow.camera.near = 2;
sunLight.shadow.camera.far = 110;
const d = 38;
sunLight.shadow.camera.left = -d;
sunLight.shadow.camera.right = d;
sunLight.shadow.camera.top = d;
sunLight.shadow.camera.bottom = -d;
scene.add(sunLight);

const sound = new SoundSynth();
const hud = new Hud(camera);
const terrain = new Terrain(scene);
const harvestSystem = new HarvestSystem(scene, terrain, sound, hud);
const player = new Player(scene, camera, terrain, sound, hud);
const mobileControls = new MobileControls(renderer.domElement, player, harvestSystem, sound);
player.setTouchMoveSource(mobileControls.move);

const stalker = new MutantEnemy(scene, terrain, sound, hud, (deathPos) => {
  harvestSystem.spawnNode('carcass', deathPos);
});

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

  terrain.update(dt, elapsed);
  const radRate = player.update(dt, stalker);
  stalker.update(dt, player, harvestSystem);
  harvestSystem.update(dt, elapsed, player);
  mobileControls.update(player, harvestSystem);

  hud.updateVitals(player, radRate);
  hud.updateEnemyBar(stalker);
  hud.updateFloaters(dt);

  renderer.render(scene, camera);
}

animate();
