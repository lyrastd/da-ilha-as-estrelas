import * as THREE from 'three';
import { CONFIG } from './config';
import { explorationSpots } from './exploration';
import { iconSvg } from './icons';
import { buildTerrain, buildVegetation } from './island';
import { buildSky } from './sky';
import { skyPalette } from './daynight';
import { Player } from './player';
import { ResourceSystem } from './resources';
import { DynamicResolution } from './resolution';

/**
 * Ponto de entrada: monta a ilha, o céu/oceano, os recursos coletáveis
 * (Camadas 2–3) e o jogador. Camadas futuras entram como módulos novos
 * ligados aqui, sem reescrever a base.
 */
// Ícones desenhados da interface estática (sem emoji em lugar nenhum).
document.querySelectorAll<HTMLElement>('[data-ui-icon]').forEach((el) => {
  el.innerHTML = iconSvg(el.dataset.uiIcon ?? '', Number(el.dataset.uiSize ?? 22));
});

const container = document.getElementById('game');
if (!container) throw new Error('Elemento #game não encontrado');

const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
// Resolução interna ajustável (v17): o mundo renderiza na escala do
// degrau atual e o canvas amplia suave para a tela cheia (CSS em
// 100%); HUD/livro são DOM e ficam nítidos. Começa em resolução
// cheia e só desce se o quadro apertar de forma sustentada.
const dynamicRes = new DynamicResolution();
function applyResolution(): void {
  const base = Math.min(window.devicePixelRatio, CONFIG.render.maxPixelRatio);
  renderer.setPixelRatio(base * dynamicRes.scale);
  renderer.setSize(window.innerWidth, window.innerHeight);
}
applyResolution();
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
// Sombra só redesenha quando suja (v16): o mapa é ancorado no
// mundo, então parado ele continua certo sem custo por quadro.
renderer.shadowMap.autoUpdate = false;
renderer.shadowMap.needsUpdate = true;
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.08;
container.appendChild(renderer.domElement);

const scene = new THREE.Scene();
scene.fog = new THREE.Fog(0xcfe0ea, CONFIG.render.fogNear, CONFIG.render.fogFar);

const camera = new THREE.PerspectiveCamera(72, window.innerWidth / window.innerHeight, 0.1, 1400);

const terrain = buildTerrain();
scene.add(terrain);
// Clareiras legíveis: spawn e os três pontos de exploração nascem
// livres de mata fechada, com a borda voltando suave (density.ts).
const spots = explorationSpots();
const vegetation = buildVegetation([
  { x: CONFIG.player.spawn.x, z: CONFIG.player.spawn.z, radius: 5, feather: 7 },
  { x: spots.naufragio.x, z: spots.naufragio.z, radius: 7, feather: 6 },
  { x: spots.cabana.x, z: spots.cabana.z, radius: 6.5, feather: 7 },
  { x: spots.caverna.x, z: spots.caverna.z, radius: 6, feather: 6 },
]);
scene.add(vegetation.group);
const sky = buildSky();
scene.add(sky.group);

const resources = new ResourceSystem(vegetation, camera);
resources.attachTerrain(terrain);
scene.add(camera); // ferramenta na mão presa à câmera
scene.add(resources.group);

const player = new Player(
  camera,
  renderer.domElement,
  [...vegetation.colliders, ...resources.colliders],
  (x, z, feetY) => resources.platformHeightAt(x, z, feetY),
  () => resources.dynamicColliders(),
  (x, z, feetY) => resources.brushSlowFactorAt(x, z, feetY),
  (x, z) => resources.groundHeightAt(x, z),
);

// A dica de controles some depois da primeira interação (ou sozinha).
const hint = document.getElementById('hint');
const fadeHint = () => hint?.classList.add('faded');
player.onFirstInteract = () => window.setTimeout(fadeHint, 3500);
window.setTimeout(fadeHint, 12000);

window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  applyResolution();
});

const clock = new THREE.Clock();
let elapsed = 0;
const shadowAnchor = new THREE.Vector3(Infinity, 0, Infinity);
let shadowHour = -Infinity;
let shadowAt = -Infinity;
let grassRange = 0;

// Névoa acima e abaixo d'água; a submersão do jogador mistura as duas.
const fogAbove = { color: new THREE.Color(0xcfe0ea), near: CONFIG.render.fogNear, far: CONFIG.render.fogFar };
const fogBelow = { color: new THREE.Color(0x0b4a66), near: 2, far: 55 };

function animate(): void {
  requestAnimationFrame(animate);
  const rawDt = clock.getDelta();
  const dt = Math.min(rawDt, 0.05);
  elapsed += dt;
  // Degrau de resolução pelo tempo de quadro real (sem o teto de
  // física): troca rara, com histerese, sem cintilação.
  if (dynamicRes.update(rawDt)) applyResolution();
  player.update(dt);
  vegetation.updateGrass(player.position, elapsed);
  vegetation.updateCulling(camera.position);
  // Portal suave (v16): dentro da cabana/caverna, grama e mato
  // longe encolhem gradual (52–72 m fora, 22–38 m dentro) — o
  // exterior distante sai do desenho sem piscada na porta.
  const interior = resources.insideInterior(player.position.x, player.position.z);
  grassRange += ((interior ? 1 : 0) - grassRange) * Math.min(1, dt * 2.2);
  vegetation.setGrassRange(
    52 + (22 - 52) * grassRange,
    72 + (38 - 72) * grassRange,
  );
  resources.update(dt, camera, player.position);
  sky.update(elapsed, player.position, resources.hour);
  if (player.position.distanceTo(shadowAnchor) > 18
    || Math.abs(resources.hour - shadowHour) > 0.03
    || elapsed - shadowAt > 1) {
    renderer.shadowMap.needsUpdate = true;
    shadowAnchor.copy(player.position);
    shadowHour = resources.hour;
    shadowAt = elapsed;
  }
  sky.setUnderwater(player.submersion);
  const fog = scene.fog as THREE.Fog;
  // Névoa acompanha a paleta da hora (dia claro, crepúsculo, noite).
  const palette = skyPalette(resources.hour);
  fogAbove.color.setRGB(...palette.fog);
  fog.color.copy(fogAbove.color).lerp(fogBelow.color, player.submersion);
  fog.near = fogAbove.near + (fogBelow.near - fogAbove.near) * player.submersion;
  fog.far = fogAbove.far + (fogBelow.far - fogAbove.far) * player.submersion;
  renderer.render(scene, camera);
}
animate();
