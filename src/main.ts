import * as THREE from 'three';
import { CONFIG } from './config';
import { explorationSpots } from './exploration';
import { iconSvg } from './icons';
import {
  buildTerrain, buildTerrainSteps, buildVegetation,
  buildVegetationSteps, setSeabedView, setTerrainWetness,
  terrainColorAt, terrainHeight, updateTerrainLod,
  type Vegetation,
} from './island';
import { buildSky } from './sky';
import { dayPeriod, formatHour, hourOfDay, skyPalette, sunState } from './daynight';
import { Player } from './player';
import { ResourceSystem } from './resources';
import { DynamicResolution } from './resolution';
import { SharpenPass } from './sharpen';
import {
  effectiveGraphicsSettings, effectiveSharpness, loadGraphicsSettings,
  normalizeGraphicsSettings, type GraphicsSettings,
} from './graphics';
import { GraphicsMenu } from './graphics-menu';
import { sounds } from './audio';
import {
  applyCreativeWeather, climateAt, humidityAt, normalizeCreativeWeather,
  type ClimateState, type CreativeWeather,
} from './climate';
import { coastMetrics, sourceDensity } from './density';
import {
  CREATIVE_MODE_KEY, creativeHoursAtHour, creativeHoursAtSeason,
} from './creative';
import {
  isEditableShortcutTarget, shouldBlockBrowserMouseShortcut,
  shouldBlockBrowserShortcut,
  shouldBlockBrowserWheel, type ShortcutTargetLike,
} from './shortcuts';
import {
  ACTIVE_ISLAND, ACTIVE_ISLAND_KEY, ACTIVE_PROFILE, CREATIVE_MODE,
  ISLAND_PROFILES, ISLAND_SAVE_KEYS, LEGACY_SAVE_KEYS, SHARED_SAVE_KEY,
  destinationOffsetZ, setActiveIsland, shouldPreloadDestination,
  withIsland, type IslandId,
} from './world';
import { villageClearings } from './village';
import { CREATIVE_WORLD_KEY } from './ui-flow';
import { WeatherVisual } from './weather';
import { angleDelta } from './boats';
import {
  FOG_DOMINANT_STRENGTH, FOG_SAMPLE_INTERVAL, acceptFogTarget,
  dominantFogColor, fogSampleWeight, fogTargetColor,
  smoothFogColor, type FogRgb, type FogSample,
} from './fog-color';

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

const smallScreen = (): boolean =>
  Math.min(window.innerWidth, window.innerHeight) < 700;
// Opções gráficas (v18) lidas do save antes de montar o
// renderizador: a escolha já vale na abertura, sem piscar padrão.
let graphics: GraphicsSettings = loadGraphicsSettings(smallScreen());
// Novo jogo confirmado no menu inicial (v9): save apagado e
// página recarregada limpa, configurações preservadas e
// entrada direto no jogo, sem passar pelo menu de novo.
const directStart = (() => {
  try {
    const flag = window.sessionStorage.getItem('ilha-iniciar-direto');
    if (!flag) return false;
    window.sessionStorage.removeItem('ilha-iniciar-direto');
    const savedGraphics = window.sessionStorage
      .getItem('ilha-configuracoes');
    window.sessionStorage.removeItem('ilha-configuracoes');
    if (savedGraphics) {
      graphics = normalizeGraphicsSettings(
        JSON.parse(savedGraphics), smallScreen(),
      );
    }
    return true;
  } catch {
    return false;
  }
})();

const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
// Resolução interna ajustável (v17) com chave explícita (v18):
// dinâmico ligado, a escala escolhida é o teto e o jogo desce
// degraus para manter a fluidez; desligado, vale exatamente a
// escala configurada. HUD/livro são DOM e ficam sempre nítidos.
const dynamicRes = new DynamicResolution();
// Filtro de nitidez estilo CAS (v19): passada de tela cheia só no
// mundo 3D; HUD/livro são DOM e continuam fora, sempre nítidos.
const sharpenPass = new SharpenPass();
// Dinâmico ligado quem manda é a adaptação (v7): teto cheio e
// ajustes efetivos derivados do desempenho, manuais travados.
dynamicRes.setCeilingScale(graphics.dynamicResolution ? 1 : graphics.resolutionScale);
let effectiveGraphics: GraphicsSettings = effectiveGraphicsSettings(
  graphics, smallScreen(), dynamicRes.scale,
);
function currentResolutionScale(): number {
  return graphics.dynamicResolution ? dynamicRes.scale : graphics.resolutionScale;
}
function applyResolution(): void {
  const base = Math.min(
    window.devicePixelRatio, effectiveGraphics.pixelDensityCap,
  );
  renderer.setPixelRatio(base * currentResolutionScale());
  renderer.setSize(window.innerWidth, window.innerHeight);
  const buffer = renderer.getDrawingBufferSize(new THREE.Vector2());
  sharpenPass.setSize(buffer.x, buffer.y);
}
applyResolution();
renderer.shadowMap.enabled = effectiveGraphics.shadowMapSize > 0;
renderer.shadowMap.type = effectiveGraphics.shadowBlur === 1
  ? THREE.PCFSoftShadowMap
  : THREE.PCFShadowMap;
// Sombra só redesenha quando suja (v16): o mapa é ancorado no
// mundo, então parado ele continua certo sem custo por quadro.
renderer.shadowMap.autoUpdate = false;
renderer.shadowMap.needsUpdate = true;
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = graphics.brightness;
container.appendChild(renderer.domElement);

const scene = new THREE.Scene();
scene.fog = new THREE.Fog(0xcfe0ea, effectiveGraphics.fogNear, effectiveGraphics.fogFar);

const camera = new THREE.PerspectiveCamera(
  graphics.fieldOfView, window.innerWidth / window.innerHeight, 0.1, 2400,
);

// --- Pacotes por ilha e travessia contínua (v16) ------------------
// A ilha vigente monta inteira na abertura. Saindo para o mar
// aberto no canal, a ilha de destino pré-monta em segundo plano,
// deslocada além da névoa, em fatias por quadro sem travar quem
// navega/nada; cruzar o meio do caminho só rebasa as coordenadas
// (jogador e destino mudam juntos) e a ilha antiga é apagada
// atrás — sem tela de transição, sem fade, sem recarregar.
interface IslandBundle {
  id: IslandId;
  terrain: THREE.Group;
  vegetation: Vegetation | null;
  resources: ResourceSystem | null;
  offsetZ: number;
  steps: Generator<void, void> | null;
  ready: boolean;
  slices: number;
  maxSliceMs: number;
  buildMs: number;
  landSighted: boolean;
  vegetationGroup?: THREE.Group;
  label: string;
  maxSliceLabel: string;
  slowSlices: string[];
}

function clearingsFor(id: IslandId) {
  return withIsland(id, () => {
    if (id === 'vila') return villageClearings();
    // Clareiras legíveis: spawn e os três pontos de exploração
    // nascem livres de mata fechada, borda voltando suave.
    const spots = explorationSpots();
    return [
      { x: CONFIG.player.spawn.x, z: CONFIG.player.spawn.z, radius: 5, feather: 7 },
      { x: spots.naufragio.x, z: spots.naufragio.z, radius: 7, feather: 6 },
      { x: spots.cabana.x, z: spots.cabana.z, radius: 6.5, feather: 7 },
      { x: spots.caverna.x, z: spots.caverna.z, radius: 6, feather: 6 },
    ];
  });
}

function otherIsland(id: IslandId): IslandId {
  return id === 'origem' ? 'vila' : 'origem';
}

let terrain: THREE.Group;
let vegetation: Vegetation;
let resources: ResourceSystem;
let currentBundle: IslandBundle;
let incoming: IslandBundle | null = null;
let crossingCount = 0;
let lastCrossing: Record<string, unknown> | null = null;

{
  const id = ACTIVE_ISLAND;
  terrain = buildTerrain();
  scene.add(terrain);
  vegetation = buildVegetation(clearingsFor(id));
  scene.add(vegetation.group);
  resources = new ResourceSystem(vegetation, camera, graphics, {
    islandId: id,
  });
  graphics = resources.graphicsSettings;
  resources.attachTerrain(terrain);
  scene.add(camera); // ferramenta na mão presa à câmera
  scene.add(resources.group);
  currentBundle = {
    id, terrain, vegetation, resources, offsetZ: 0,
    steps: null, ready: true, slices: 0, maxSliceMs: 0,
    buildMs: 0, landSighted: true, label: 'pronta',
    maxSliceLabel: '', slowSlices: [],
  };
}
const sky = buildSky();
scene.add(sky.group);
// Casco flutua na onda desenhada (v13), nas duas ilhas.
resources.attachWaveProvider((x, z) => sky.waveHeightAt(x, z));
sky.setCoasts(
  ISLAND_PROFILES[ACTIVE_ISLAND].coast,
  ISLAND_PROFILES[otherIsland(ACTIVE_ISLAND)].coast,
  destinationOffsetZ(ACTIVE_ISLAND, otherIsland(ACTIVE_ISLAND)),
);
const weatherVisual = new WeatherVisual();
scene.add(weatherVisual.group);

function* buildIncomingSteps(
  bundle: IslandBundle,
): Generator<void, void> {
  bundle.label = 'terreno';
  bundle.terrain = yield* buildTerrainSteps(bundle.terrain);
  bundle.label = 'clareiras';
  yield;
  const clearings = clearingsFor(bundle.id);
  bundle.label = 'vegetacao';
  bundle.vegetation = yield* buildVegetationSteps(
    clearings, bundle.vegetationGroup!,
  );
  const dormant = new ResourceSystem(
    bundle.vegetation, camera, graphics,
    { deferred: true, islandId: bundle.id },
  );
  bundle.resources = dormant;
  dormant.group.position.z = bundle.offsetZ;
  dormant.group.visible = false;
  scene.add(dormant.group);
  bundle.label = 'recursos';
  yield* dormant.constructSteps();
  dormant.attachTerrain(bundle.terrain);
  dormant.attachWaveProvider(
    (x, z) => sky.waveHeightAt(x, z + bundle.offsetZ),
  );
  bundle.ready = true;
}

function startIncoming(destination: IslandId): void {
  if (incoming?.id === destination) return;
  if (incoming) disposeBundle(incoming);
  const offsetZ = destinationOffsetZ(ACTIVE_ISLAND, destination);
  const terrainGroup = new THREE.Group();
  terrainGroup.position.z = offsetZ;
  terrainGroup.visible = false;
  scene.add(terrainGroup);
  const vegetationGroup = new THREE.Group();
  vegetationGroup.position.z = offsetZ;
  vegetationGroup.visible = false;
  scene.add(vegetationGroup);
  const bundle: IslandBundle = {
    id: destination,
    terrain: terrainGroup,
    vegetation: null,
    resources: null,
    offsetZ,
    steps: null,
    ready: false,
    slices: 0,
    maxSliceMs: 0,
    buildMs: 0,
    landSighted: false,
    vegetationGroup,
    label: 'terreno',
    maxSliceLabel: '', slowSlices: [],
  };
  bundle.steps = buildIncomingSteps(bundle);
  incoming = bundle;
}

function disposeBundle(bundle: IslandBundle): void {
  scene.remove(bundle.terrain);
  if (bundle.vegetation) scene.remove(bundle.vegetation.group);
  const vegGroup = bundle.vegetationGroup;
  if (vegGroup) scene.remove(vegGroup);
  if (bundle.resources) {
    scene.remove(bundle.resources.group);
    bundle.resources.dispose();
  }
  for (const root of [bundle.terrain, vegGroup]) {
    root?.traverse((object) => {
      const mesh = object as THREE.Mesh;
      if (!mesh.isMesh && !(object as THREE.Points).isPoints) return;
      mesh.geometry?.dispose();
      const materials = Array.isArray(mesh.material)
        ? mesh.material : [mesh.material];
      for (const material of materials) material?.dispose();
    });
  }
}

function localCamPos(bundle: IslandBundle): THREE.Vector3 {
  return new THREE.Vector3(
    camera.position.x, camera.position.y,
    camera.position.z - bundle.offsetZ,
  );
}

function applyGraphicsToBundle(bundle: IslandBundle): void {
  if (bundle.vegetation) {
    bundle.vegetation.setDrawDistanceScale(
      effectiveGraphics.vegetationDistance * climate.streamScale,
    );
    bundle.vegetation.setBillboardSettings(
      effectiveGraphics.billboardDistance,
      effectiveGraphics.billboardQuality,
    );
    bundle.vegetation.setSeasonTint(climate.season.vegetationTint);
    bundle.vegetation.updateCulling(localCamPos(bundle), true);
  }
  bundle.resources?.setGraphicsSettings(
    graphics, false, effectiveGraphics,
  );
  bundle.resources?.setWeather(climate, (x, z) => sky.rainAt(x, z));
  bundle.resources?.attachWaveProvider(
    (x, z) => sky.waveHeightAt(x, z + bundle.offsetZ),
  );
  if (bundle.resources) {
    bundle.resources.refreshStreamVisibility(localCamPos(bundle));
  }
}

/**
 * Fatias da pré-montagem com orçamento por quadro (v16): poucos
 * ms por quadro, mais conforme o meio do caminho se aproxima —
 * a ilha nova nasce pronta além da névoa sem travar a travessia.
 */
function stepIncoming(): void {
  if (!incoming || incoming.ready || !incoming.steps) return;
  const along = (ACTIVE_ISLAND === 'origem' ? -1 : 1)
    * player.position.z;
  let budget = 3 + 3 * dynamicRes.scale;
  if (along > 190) budget = 8;
  if (along > 244) budget = 14;
  const started = performance.now();
  while (performance.now() - started < budget) {
    const sliceStart = performance.now();
    const step = withIsland(
      incoming.id, () => incoming!.steps!.next(),
    );
    const sliceMs = performance.now() - sliceStart;
    incoming.slices++;
    incoming.buildMs += sliceMs;
    if (sliceMs > 40) {
      incoming.slowSlices.push(
        `${incoming.resources?.constructLabel ?? incoming.label}:${Math.round(sliceMs)}`,
      );
    }
    if (sliceMs > incoming.maxSliceMs) {
      incoming.maxSliceMs = sliceMs;
      incoming.maxSliceLabel = incoming.resources?.constructLabel
        ?? incoming.label;
    }
    if (step.done) break;
  }
  if (incoming.ready) {
    // Pronta além da névoa: entra em cena já montada, com
    // streaming/gráficos/clima do quadro vigentes.
    incoming.terrain.visible = true;
    if (incoming.vegetationGroup) {
      incoming.vegetationGroup.visible = true;
    }
    if (incoming.resources) incoming.resources.group.visible = true;
    setTerrainWetness(incoming.terrain, climate.wetness);
    applyGraphicsToBundle(incoming);
    updateTerrainLod(
      incoming.terrain, localCamPos(incoming),
      Math.max(player.submersion, player.swimming ? 0.35 : 0),
    );
  }
}

/**
 * Rebasing no meio do caminho (v16): destino vira a ilha
 * vigente, jogador/barco/troncos deslocam junto, céu acompanha
 * e a ilha antiga sai da cena atrás da névoa. Visualmente nada
 * muda neste quadro — é a mesma travessia, contínua.
 */
function rebaseCrossing(destination: IslandId): boolean {
  if (!incoming || incoming.id !== destination || !incoming.ready
    || !incoming.resources || !incoming.vegetation) {
    return false;
  }
  const old = currentBundle;
  const bundle = incoming;
  const shiftZ = -bundle.offsetZ;
  const destResources = bundle.resources!;
  const destVegetation = bundle.vegetation!;
  const traveler = old.resources!.exportTravelerState(shiftZ);
  old.resources!.saveNow();
  player.position.z += shiftZ;
  destResources.applyTravelerState(traveler, player.position);
  setActiveIsland(destination);
  try {
    window.localStorage.setItem(ACTIVE_ISLAND_KEY, destination);
  } catch {
    // Sem storage a travessia segue; o save tenta no próximo gesto.
  }
  bundle.terrain.position.z = 0;
  destVegetation.group.position.z = 0;
  destResources.group.position.z = 0;
  bundle.offsetZ = 0;
  shadowAnchor.z += shiftZ;
  for (const thunder of pendingThunder) thunder.z += shiftZ;
  sky.shiftWorld(shiftZ);
  sky.setCoasts(
    ISLAND_PROFILES[destination].coast,
    ISLAND_PROFILES[old.id].coast,
    destinationOffsetZ(destination, old.id),
  );
  terrain = bundle.terrain;
  vegetation = destVegetation;
  resources = destResources;
  currentBundle = bundle;
  incoming = null;
  player.setColliders([
    ...vegetation.colliders, ...resources.colliders,
  ]);
  player.boatMode = resources.isAboardBoat;
  resources.onBoatMode = handleBoatMode;
  resources.boatInput = () => player.inputState();
  resources.onCrossingRequest = rebaseCrossing;
  bindResourcesUiCallbacks();
  syncCameraMode();
  resources.activate();
  resources.saveNow();
  disposeBundle(old);
  renderer.shadowMap.needsUpdate = true;
  crossingCount++;
  lastCrossing = {
    destination,
    slices: bundle.slices,
    maxSliceMs: Number(bundle.maxSliceMs.toFixed(2)),
    maxSliceLabel: bundle.maxSliceLabel,
    slowSlices: bundle.slowSlices,
    buildMs: Math.round(bundle.buildMs),
    playerZ: Math.round(player.position.z),
  };
  return true;
}
resources.onCrossingRequest = rebaseCrossing;

const player = new Player(
  camera,
  renderer.domElement,
  [...vegetation.colliders, ...resources.colliders],
  (x, z, feetY) => resources.platformHeightAt(x, z, feetY),
  () => resources.playerColliders(),
  (x, z, feetY) => resources.brushSlowFactorAt(x, z, feetY),
  (x, z) => resources.groundHeightAt(x, z),
);

resources.onBoatMode = handleBoatMode;
resources.boatInput = () => player.inputState();
bindResourcesUiCallbacks();
// Terceira pessoa (Camada 7 · v16): P no desktop, botão no
// celular; preferência guardada fora do save do mundo.
const THIRD_PERSON_KEY = 'da-ilha-as-estrelas-terceira-pessoa-v16';
const cameraBtn = document.getElementById('btn-camera');
function applyThirdPerson(on: boolean): void {
  player.setThirdPerson(on);
  syncCameraMode();
  try {
    window.localStorage.setItem(THIRD_PERSON_KEY, on ? '1' : '0');
  } catch { /* preferência vale na sessão */ }
}
/**
 * Câmera vigente (v25): fora do leme vale a preferência
 * primeira/terceira; no leme entra a câmera do veículo, e
 * P/botão volta à primeira pessoa do leme sem apagar a
 * preferência — largar o leme restaura o que estava fora.
 */
function syncCameraMode(): void {
  const vehicle = player.vehicleCameraActive;
  player.pointerLockBlocked = resources.isMotorHelm;
  resources.vehicleCameraActive = vehicle;
  resources.setThirdPerson(
    vehicle || (!player.boatMode && player.thirdPerson),
  );
  if (cameraBtn) {
    const active = player.boatMode ? vehicle : player.thirdPerson;
    cameraBtn.classList.toggle('active', active);
    cameraBtn.setAttribute('aria-pressed', String(active));
    cameraBtn.textContent = player.boatMode
      ? (vehicle ? '1ª pessoa' : 'Câmera do veículo')
      : (player.thirdPerson ? '1ª pessoa' : '3ª pessoa');
  }
  resources.noteCameraModeChanged();
  if (player.boatMode) {
    player.updateVehicleCamera(0, resources.vehicleCameraState());
  }
}
function handleBoatMode(aboard: boolean): void {
  player.boatMode = aboard;
  syncCameraMode();
}
function toggleCameraView(): void {
  if (player.boatMode) {
    player.toggleVehicleCamera();
    syncCameraMode();
  } else {
    applyThirdPerson(!player.thirdPerson);
  }
}
try {
  if (window.localStorage.getItem(THIRD_PERSON_KEY) === '1') {
    applyThirdPerson(true);
  }
} catch { /* abre em primeira pessoa */ }
cameraBtn?.addEventListener('click', () => {
  sounds.ui('confirmar');
  toggleCameraView();
});
// Chegada de travessia (v14 embarcado, v15 também a nado):
// olhando para a ilha de destino (vila/porto ao norte, origem ao
// sul); a nado nasce na superfície, já no modo de nadar.
if (resources.arrival && resources.isAboardBoat) {
  player.boatMode = true;
  player.placeForBench(
    resources.arrival.x
      + Math.sin(resources.arrival.rot) * (resources.arrival.helmZ ?? -0.55),
    -0.04 + (resources.arrival.helmEyeY ?? 1.3),
    resources.arrival.z
      + Math.cos(resources.arrival.rot) * (resources.arrival.helmZ ?? -0.55),
    resources.arrival.rot - Math.PI,
    -0.04,
  );
} else if (resources.arrival?.swimming) {
  player.boatMode = false;
  player.placeForBench(
    resources.arrival.x,
    CONFIG.player.swimEyeHeight,
    resources.arrival.z,
    resources.arrival.rot - Math.PI,
    -0.04,
  );
} else if (resources.savedPlayer) {
  // Posição gravada (v9): abrir o jogo volta onde salvou —
  // terra, leme ou convés — com o olhar que tinha.
  const saved = resources.savedPlayer;
  player.boatMode = saved.mode === 'leme';
  player.placeForBench(saved.x, saved.y, saved.z, saved.yaw, saved.pitch);
}

syncCameraMode();

// Névoa acima e abaixo d'água; a submersão mistura as duas. A de
// cima lê o menu (v18); a de baixo continua fixa, é água.
const fogAbove = {
  color: new THREE.Color(0xcfe0ea),
  near: effectiveGraphics.fogNear,
  far: effectiveGraphics.fogFar,
};
const fogBelow = { color: new THREE.Color(0x0b4a66), near: 2, far: 55 };

// Cor dominante da névoa (Camada 7 · v28, correção do Thiago
// na v29): em vez de esbranquiçar sempre igual, a névoa toma
// gradualmente a cor ORIGINAL do corpo que ela ofusca. Céu e
// horizonte claro não entram — raio sem corpo é descartado,
// senão o horizonte dominava e tudo voltava a ficar branco.
// A avaliação é analítica, pelos corpos à frente da câmera
// (terreno, mata e mar) a cada FOG_SAMPLE_INTERVAL
// — sem ler pixel da tela, então a própria névoa não contamina
// a amostra, não há leitura de volta da GPU travando o quadro
// e o custo é uma grade pequena de raios amortizada. Alvo
// aceito e cor vigente suavizam em duas etapas (fog-color.ts):
// virar a cabeça muda a cor devagar, sem oscilar.
let fogDominantCurrent: FogRgb | null = null;
let fogDominantTarget: FogRgb | null = null;
let fogDominantRaw: FogRgb | null = null;
let fogSampleT = Infinity;
let fogSampleMs = 0;
let fogSampleCount = 0;
const fogLastSamplePos = new THREE.Vector3(Infinity, 0, 0);
const fogLastSampleDir = new THREE.Vector3();
let fogLastSampleAt = -Infinity;
const fogRayForward = new THREE.Vector3();
const fogRayRight = new THREE.Vector3();
const fogRayUp = new THREE.Vector3();
const fogRayDir = new THREE.Vector3();
const FOG_CANOPY: FogRgb = [0.045, 0.17, 0.035];
const FOG_SEA_SHALLOW: FogRgb = [0.05, 0.3, 0.42];
const FOG_SEA_DEEP: FogRgb = [0.025, 0.2, 0.4];

function sampleDominantFog(
  palette: ReturnType<typeof skyPalette>,
  sun: ReturnType<typeof sunState>,
): FogRgb | null {
  const started = performance.now();
  camera.getWorldDirection(fogRayForward);
  // Câmera praticamente parada: a dominante não muda em
  // segundos — reaproveita a amostra em vez de remarchar a
  // grade (custo amortizado, sem pico repetido no quadro).
  if (fogDominantRaw
    && started - fogLastSampleAt < 3000
    && camera.position.distanceToSquared(fogLastSamplePos) < 4
    && fogRayForward.dot(fogLastSampleDir) > 0.9995) {
    return fogDominantRaw;
  }
  fogLastSamplePos.copy(camera.position);
  fogLastSampleDir.copy(fogRayForward);
  fogLastSampleAt = started;
  fogRayRight.crossVectors(fogRayForward, camera.up);
  if (fogRayRight.lengthSq() < 1e-6) fogRayRight.set(1, 0, 0);
  fogRayRight.normalize();
  fogRayUp.crossVectors(fogRayRight, fogRayForward).normalize();
  const halfV = Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2);
  const halfH = halfV * camera.aspect;
  const maxDist = Math.min(760, Math.max(180, fogAbove.far * 1.05));
  // Luz da hora sobre o albedo amostrado: à noite a dominante
  // escurece junto (não brilha verde no escuro) e no
  // crepúsculo esquenta como o resto da paisagem.
  const light = 0.1 + 0.9 * sun.daylight;
  const warm: FogRgb = [
    light,
    light * (1 - (1 - palette.sunColor[1]) * sun.twilight * 0.45),
    light * (1 - (1 - palette.sunColor[2]) * sun.twilight * 0.45),
  ];
  const lit = (color: FogRgb): FogRgb => [
    color[0] * warm[0], color[1] * warm[1], color[2] * warm[2],
  ];
  const samples: FogSample[] = [];
  const cols = [-0.82, -0.55, -0.28, 0, 0.28, 0.55, 0.82];
  // Linhas finas junto ao horizonte: é ali que o mar/ilhas
  // distantes são o corpo ofuscado; sem elas a grade só
  // acertava corpo perto (peso zero) e céu (descartado).
  const rows = [-0.78, -0.48, -0.2, -0.06, -0.015, 0.03, 0.12, 0.38, 0.72];
  for (const row of rows) {
    for (const col of cols) {
      fogRayDir.copy(fogRayForward)
        .addScaledVector(fogRayRight, col * halfH)
        .addScaledVector(fogRayUp, row * halfV)
        .normalize();
      const angular = (1 - 0.45 * Math.abs(col))
        * (1 - 0.35 * Math.abs(row));
      let color: FogRgb | null = null;
      let hitDist = maxDist;
      // Marcha geométrica: poucos passos, densos perto e
      // espaçados longe, onde a névoa já cobre tudo mesmo.
      for (let t = 10; t <= maxDist; t *= 1.45) {
        const x = camera.position.x + fogRayDir.x * t;
        const y = camera.position.y + fogRayDir.y * t;
        const z = camera.position.z + fogRayDir.z * t;
        // Ilha de destino pré-montada além da névoa entra na
        // amostra com a costa dela, não como mar vazio.
        const nearIncoming = incoming !== null
          && Math.abs(z - incoming.offsetZ) < 175 && Math.abs(x) < 175;
        const islandId = nearIncoming ? incoming!.id : ACTIVE_ISLAND;
        const localZ = nearIncoming ? z - incoming!.offsetZ : z;
        const height = withIsland(
          islandId, () => terrainHeight(x, localZ),
        );
        if (height > 0.15 && height >= y) {
          const ground = withIsland(islandId, () => {
            const base = terrainColorAt(x, localZ);
            const density = sourceDensity(x, localZ, height);
            return { base, density };
          });
          const canopy = Math.min(0.82, ground.density * 1.15)
            * THREE.MathUtils.smoothstep(height, 1.2, 3.5);
          color = lit([
            ground.base.r + (FOG_CANOPY[0] - ground.base.r) * canopy,
            ground.base.g + (FOG_CANOPY[1] - ground.base.g) * canopy,
            ground.base.b + (FOG_CANOPY[2] - ground.base.b) * canopy,
          ]);
          hitDist = t;
          break;
        }
        if (y <= 0.05 && height < 0.15) {
          const deep = THREE.MathUtils.smoothstep(-height, 0.5, 8);
          color = lit([
            FOG_SEA_SHALLOW[0]
              + (FOG_SEA_DEEP[0] - FOG_SEA_SHALLOW[0]) * deep,
            FOG_SEA_SHALLOW[1]
              + (FOG_SEA_DEEP[1] - FOG_SEA_SHALLOW[1]) * deep,
            FOG_SEA_SHALLOW[2]
              + (FOG_SEA_DEEP[2] - FOG_SEA_SHALLOW[2]) * deep,
          ]);
          hitDist = t;
          break;
        }
      }
      // Sem corpo no raio é céu/horizonte: fora da avaliação
      // (correção do Thiago) — só o corpo ofuscado manda.
      if (!color) continue;
      samples.push({
        color,
        weight: fogSampleWeight(
          hitDist, fogAbove.near, fogAbove.far, angular,
        ),
      });
    }
  }
  fogSampleCount = samples.length;
  fogSampleMs = performance.now() - started;
  // Nenhum corpo ofuscado na vista: mantém a cor vigente em
  // vez de cair para a paleta clara do horizonte.
  return dominantFogColor(samples);
}

function fogDominantState(): Record<string, unknown> {
  const round = (rgb: FogRgb | null): number[] | null => (rgb
    ? rgb.map((value) => Number(value.toFixed(4))) : null);
  return {
    current: round(fogDominantCurrent),
    target: round(fogDominantTarget),
    raw: round(fogDominantRaw),
    strength: FOG_DOMINANT_STRENGTH,
    sampleMs: Number(fogSampleMs.toFixed(3)),
    samples: fogSampleCount,
    fog: (scene.fog as THREE.Fog).color.toArray()
      .map((value) => Number(value.toFixed(4))),
  };
}

let graphicsSaveTimer = 0;
let climate: ClimateState = climateAt(9.5, { humidity: 0.7 });
let climateHourOverride: number | null = null;
function applyGraphics(settings: GraphicsSettings, persist: boolean): void {
  sounds.setSettings(settings.soundEnabled, settings.soundVolume);
  const previous = graphics;
  graphics = normalizeGraphicsSettings(settings, smallScreen());
  // Dinâmico ligado: teto cheio e efetivos da adaptação (v7),
  // manuais travados guardados sem valer. Desligado: escala e
  // ajustes exatos configurados, nada mexe sozinho depois.
  if (graphics.dynamicResolution !== previous.dynamicResolution
    || (!graphics.dynamicResolution
      && previous.resolutionScale !== graphics.resolutionScale)) {
    dynamicRes.setCeilingScale(
      graphics.dynamicResolution ? 1 : graphics.resolutionScale,
    );
  }
  effectiveGraphics = effectiveGraphicsSettings(
    graphics, smallScreen(), dynamicRes.scale,
  );
  applyResolution();
  renderer.toneMappingExposure = graphics.brightness;
  camera.fov = graphics.fieldOfView;
  camera.updateProjectionMatrix();
  fogAbove.near = effectiveGraphics.fogNear;
  fogAbove.far = effectiveGraphics.fogFar;

  const shadowType = effectiveGraphics.shadowBlur === 1
    ? THREE.PCFSoftShadowMap
    : THREE.PCFShadowMap;
  const shadowEnabled = effectiveGraphics.shadowMapSize > 0;
  if (renderer.shadowMap.enabled !== shadowEnabled
    || renderer.shadowMap.type !== shadowType) {
    renderer.shadowMap.enabled = shadowEnabled;
    renderer.shadowMap.type = shadowType;
    // Trocar tipo/ligar-desligar sombra recompila os materiais.
    scene.traverse((object) => {
      const mesh = object as THREE.Mesh;
      if (!mesh.isMesh) return;
      const materials = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
      for (const material of materials) material.needsUpdate = true;
    });
  }
  sky.setShadowSettings(
    effectiveGraphics.shadowMapSize,
    effectiveGraphics.shadowBlur,
    effectiveGraphics.shadowDistance,
  );
  renderer.shadowMap.needsUpdate = true;
  sky.setCloudAmount(effectiveGraphics.cloudAmount);
  sky.setBillboardQuality(effectiveGraphics.billboardQuality);
  sky.setStarBrightness(effectiveGraphics.starBrightness);
  sky.setOceanShine(effectiveGraphics.oceanShine);
  vegetation.setDrawDistanceScale(
    effectiveGraphics.vegetationDistance * climate.streamScale,
  );
  vegetation.setBillboardSettings(
    effectiveGraphics.billboardDistance,
    effectiveGraphics.billboardQuality,
  );
  vegetation.updateCulling(camera.position, true);
  // Fontes e bichos: manual guardado, efetivo aplicado (v7).
  resources.setGraphicsSettings(graphics, false, effectiveGraphics);
  if (incoming?.ready) applyGraphicsToBundle(incoming);
  if (persist) {
    window.clearTimeout(graphicsSaveTimer);
    resources.setGraphicsSettings(graphics, true, effectiveGraphics);
  } else {
    // Deslizador arrastando aplica na hora e grava logo em seguida,
    // sem escrever o save inteiro a cada milímetro do gesto.
    window.clearTimeout(graphicsSaveTimer);
    graphicsSaveTimer = window.setTimeout(() => {
      resources.setGraphicsSettings(graphics, true, effectiveGraphics);
    }, 300);
  }
}

const graphicsMenu = new GraphicsMenu(
  graphics,
  smallScreen,
  (settings, final) => applyGraphics(settings, final),
  (open) => {
    if (open) {
      player.clearInput();
      player.cancelPointerRelock();
      if (document.pointerLockElement) document.exitPointerLock();
    } else {
      // Fechou gráficos: cursor trava de volta na mira
      // (se o menu principal não estiver aberto por baixo).
      schedulePointerRelock();
    }
  },
);
applyGraphics(graphics, false);

// --- Menu inicial (v9) -------------------------------------------
// O mundo monta atrás do menu (carregamento não trava) e fica
// pausado: relógio, bichos e jogador só andam dentro do jogo.
const SAVE_KEYS = [
  SHARED_SAVE_KEY, ISLAND_SAVE_KEYS.origem, ISLAND_SAVE_KEYS.vila,
  ...LEGACY_SAVE_KEYS,
];
const hasSaveNow = (): boolean => {
  try {
    return SAVE_KEYS.some((key) => !!window.localStorage.getItem(key));
  } catch {
    return false;
  }
};
let mainMenuOpen = !directStart;
let gameStarted = directStart;
let menuOpenedDuringGame = false;
const mainMenuEl = document.getElementById('main-menu');
const menuStartBtn = document.getElementById('btn-menu-start');
const menuCreativeBtn = document.getElementById('btn-menu-creative');
const menuSubEl = document.getElementById('menu-sub');
const menuNoteEl = document.getElementById('menu-note');
const menuConfirmEl = document.getElementById('menu-confirm');
// Painel criativo de clima/hora/turno (v8): escolha de clima só
// existe no namespace criativo; hora/turno gravam no save dele.
const CREATIVE_WEATHER_KEY = 'da-ilha-as-estrelas-criativo-clima-v8';
let creativeWeather: CreativeWeather = 'automatico';
if (CREATIVE_MODE) {
  document.body.classList.add('creative');
  try {
    creativeWeather = normalizeCreativeWeather(
      window.localStorage.getItem(CREATIVE_WEATHER_KEY),
    );
  } catch { /* sem storage: automático */ }
}
let creativePanelOpen = false;
const creativePanelEl = document.getElementById('creative-panel');
const creativeWeatherEl = document.getElementById(
  'creative-weather',
) as HTMLSelectElement | null;
const creativeHourEl = document.getElementById(
  'creative-hour',
) as HTMLInputElement | null;
const creativeHourReadoutEl = document.getElementById(
  'creative-hour-readout',
);
const creativeSeasonEl = document.getElementById(
  'creative-season',
) as HTMLSelectElement | null;
function refreshMainMenu(): void {
  document.body.classList.toggle('menu-open', mainMenuOpen);
  mainMenuEl?.classList.toggle('hidden', !mainMenuOpen);
  if (menuStartBtn) {
    menuStartBtn.textContent = hasSaveNow() ? 'Continuar' : 'Iniciar';
  }
  if (menuCreativeBtn) {
    menuCreativeBtn.textContent = CREATIVE_MODE
      ? 'Modo criativo: ligado — tocar volta ao normal'
      : 'Modo criativo: desligado — tocar libera tudo p/ testes';
    menuCreativeBtn.setAttribute('aria-pressed', String(CREATIVE_MODE));
  }
  if (menuSubEl) {
    menuSubEl.textContent = CREATIVE_MODE
      ? 'Modo criativo para testes: tudo liberado, duplo espaço voa. Save separado — o progresso normal fica intacto.'
      : hasSaveNow()
        ? `Progresso guardado — você está na ${ACTIVE_PROFILE.label.toLowerCase()}.`
        : 'Sobreviva, construa e explore — da ilha desolada ao céu.';
  }
}
function canPointerRelock(): boolean {
  return gameStarted && !mainMenuOpen && !graphicsMenu.isOpen
    && !creativePanelOpen && !resources.modalOpen
    && !resources.isMotorHelm;
}
function schedulePointerRelock(): void {
  player.schedulePointerRelock(canPointerRelock);
}
function bindResourcesUiCallbacks(): void {
  resources.cameraWheel = (deltaY, deltaMode) =>
    player.handleCameraWheel(deltaY, deltaMode);
  resources.onModalClosed = () => { player.clearInput(); schedulePointerRelock(); };
  resources.onEscapeMenu = () => openMainMenu();
  resources.onMotorControls = (active) => {
    // Timão/alavanca/freio são com o mouse livre (v8); largar
    // o leme devolve o cursor travado na mira.
    if (active) {
      player.cancelPointerRelock();
      if (document.pointerLockElement) document.exitPointerLock();
    } else {
      schedulePointerRelock();
    }
  };
}
function openMainMenu(playSound = true): void {
  if (mainMenuOpen) return;
  // Esc abre o menu (Camada 6 · v2); sair do jogo volta ao
  // menu sem perder o save (v9).
  if (playSound) sounds.ui('voltar');
  resources.saveNow();
  player.clearInput();
  player.cancelPointerRelock();
  if (document.pointerLockElement) document.exitPointerLock();
  sounds.weather(0, climate.wind, false);
  mainMenuOpen = true;
  menuOpenedDuringGame = gameStarted;
  menuConfirmEl?.classList.add('hidden');
  refreshMainMenu();
  menuStartBtn?.focus();
}

function refreshCreativePanel(): void {
  if (creativeWeatherEl) creativeWeatherEl.value = creativeWeather;
  const hour = hourOfDay(resources.gameHours);
  if (creativeHourEl) creativeHourEl.value = String(hour);
  if (creativeHourReadoutEl) {
    creativeHourReadoutEl.textContent =
      `${formatHour(hour)} · ${dayPeriod(hour)}`;
  }
  document.querySelectorAll<HTMLElement>('.creative-period')
    .forEach((button) => {
      button.classList.toggle(
        'active',
        dayPeriod(Number(button.dataset.hour)) === dayPeriod(hour),
      );
    });
  if (creativeSeasonEl) {
    const day = Math.floor(resources.gameHours / 24);
    creativeSeasonEl.value = String(Math.floor((day % 24) / 6));
  }
}
function openCreativePanel(): void {
  if (!CREATIVE_MODE || creativePanelOpen) return;
  creativePanelOpen = true;
  refreshCreativePanel();
  if (creativePanelEl) creativePanelEl.hidden = false;
  player.clearInput();
  player.cancelPointerRelock();
  if (document.pointerLockElement) document.exitPointerLock();
  sounds.ui('confirmar');
  creativeWeatherEl?.focus();
}
function closeCreativePanel(): void {
  if (!creativePanelOpen) return;
  creativePanelOpen = false;
  if (creativePanelEl) creativePanelEl.hidden = true;
  sounds.ui('voltar');
  schedulePointerRelock();
}
function applyCreativeTotalHours(totalHours: number): void {
  resources.setCreativeGameHours(totalHours);
  climateT = 1; // clima/céu leem a hora nova no próximo quadro
  refreshCreativePanel();
}
document.getElementById('creative-open')
  ?.addEventListener('click', openCreativePanel);
document.getElementById('btn-menu-creative-world')
  ?.addEventListener('click', openCreativePanel);
document.getElementById('creative-close')
  ?.addEventListener('click', closeCreativePanel);
creativeWeatherEl?.addEventListener('change', () => {
  creativeWeather = normalizeCreativeWeather(creativeWeatherEl.value);
  try {
    window.localStorage.setItem(CREATIVE_WEATHER_KEY, creativeWeather);
  } catch { /* escolha vale na sessão */ }
  climateT = 1;
  sounds.creativeWeather();
});
creativeHourEl?.addEventListener('input', () => {
  applyCreativeTotalHours(creativeHoursAtHour(
    resources.gameHours, Number(creativeHourEl.value),
  ));
});
creativeHourEl?.addEventListener('change', () => sounds.creativeWeather());
document.querySelectorAll<HTMLElement>('.creative-period')
  .forEach((button) => {
    button.addEventListener('click', () => {
      applyCreativeTotalHours(creativeHoursAtHour(
        resources.gameHours, Number(button.dataset.hour),
      ));
      sounds.creativeWeather();
    });
  });
creativeSeasonEl?.addEventListener('change', () => {
  applyCreativeTotalHours(creativeHoursAtSeason(
    resources.gameHours, Number(creativeSeasonEl.value),
  ));
  sounds.creativeWeather();
});

function startGame(): void {
  sounds.ui('confirmar');
  gameStarted = true;
  menuOpenedDuringGame = false;
  mainMenuOpen = false;
  menuConfirmEl?.classList.add('hidden');
  refreshMainMenu();
  schedulePointerRelock();
}
menuStartBtn?.addEventListener('click', startGame);
// Salvamento imediato no menu (v9): grava tudo agora — posição,
// status, itens e necessidades — com retorno visível e som.
document.getElementById('btn-menu-save')?.addEventListener('click', (event) => {
  const btn = event.currentTarget as HTMLButtonElement;
  const ok = resources.saveNow(true);
  btn.textContent = ok ? 'Salvo' : 'Não deu para salvar';
  if (menuNoteEl) {
    menuNoteEl.textContent = ok
      ? 'Salvo agora: posição, itens, necessidades e progresso guardados.'
      : 'Não deu para salvar neste navegador — o jogo segue sem persistência.';
  }
  window.setTimeout(() => { btn.textContent = 'Salvar agora'; }, 2600);
});
// Modo criativo (Camada 6 · v3): save separado do normal.
// Alternar grava o modo vigente, preserva as configurações e
// recarrega já dentro do jogo, no namespace certo — inventário
// e estado nunca se misturam entre os modos.
menuCreativeBtn?.addEventListener('click', () => {
  sounds.ui('confirmar');
  resources.saveNow();
  try {
    window.sessionStorage.setItem(
      'ilha-configuracoes', JSON.stringify(graphics),
    );
    window.sessionStorage.setItem('ilha-iniciar-direto', '1');
    if (CREATIVE_MODE) {
      window.localStorage.removeItem(CREATIVE_MODE_KEY);
    } else {
      window.localStorage.setItem(CREATIVE_MODE_KEY, '1');
    }
  } catch {
    // Sem armazenamento: recarregar mantém o modo atual.
  }
  window.location.reload();
});
document.getElementById('btn-menu-settings')
  ?.addEventListener('click', () => {
    sounds.ui('confirmar');
    graphicsMenu.open();
  });
document.getElementById('btn-menu-new')
  ?.addEventListener('click', () => {
    sounds.ui('voltar');
    menuConfirmEl?.classList.remove('hidden');
    document.getElementById('btn-menu-new-cancel')?.focus();
  });
document.getElementById('btn-menu-new-cancel')
  ?.addEventListener('click', () => {
    sounds.ui('voltar');
    menuConfirmEl?.classList.add('hidden');
    menuStartBtn?.focus();
  });
document.getElementById('btn-menu-new-confirm')
  ?.addEventListener('click', () => {
    sounds.ui('confirmar');
    try {
      // Configurações gerais ficam; progresso apaga (v9).
      window.sessionStorage.setItem(
        'ilha-configuracoes', JSON.stringify(graphics),
      );
      window.sessionStorage.setItem('ilha-iniciar-direto', '1');
      for (const key of SAVE_KEYS) window.localStorage.removeItem(key);
      window.localStorage.setItem(ACTIVE_ISLAND_KEY, 'origem');
    } catch {
      // Sem armazenamento: recarregar já recomeça limpo.
    }
    window.location.reload();
  });
document.getElementById('btn-menu-exit')
  ?.addEventListener('click', () => {
    sounds.ui('voltar');
    resources.saveNow();
    window.close();
    if (menuNoteEl) {
      menuNoteEl.textContent =
        'Progresso guardado. Feche a aba para sair do jogo.';
    }
  });
for (const id of ['btn-exit-graphics', 'btn-exit-backpack']) {
  document.getElementById(id)?.addEventListener('click', () => {
    sounds.ui('voltar');
    if (graphicsMenu.isOpen) graphicsMenu.close();
    openMainMenu(false);
  });
}
refreshMainMenu();
if (mainMenuOpen) menuStartBtn?.focus();


// Atalhos do navegador bloqueados durante o jogo (v8): captura
// só tira o comportamento padrão — a tecla continua chegando ao
// jogo (Shift+S corre para trás, não salva página). Fora do jogo
// e em campo de texto nada é bloqueado; em painel/modal, Tab,
// Enter, Espaço e setas continuam navegando a interface.
const shortcutTarget = (target: EventTarget | null): ShortcutTargetLike => {
  if (!(target instanceof Element)) return {};
  const input = target as HTMLInputElement;
  return {
    tagName: target.tagName,
    type: typeof input.type === 'string' ? input.type : undefined,
    isContentEditable: target instanceof HTMLElement
      && (target.isContentEditable
        || !!target.closest('[contenteditable="true"]')),
  };
};
const shortcutContext = () => ({
  inGame: gameStarted && !mainMenuOpen,
  uiOpen: graphicsMenu.isOpen || creativePanelOpen || resources.modalOpen,
});
for (const type of ['keydown', 'keyup'] as const) {
  window.addEventListener(type, (event) => {
    if (shouldBlockBrowserShortcut(
      event, shortcutTarget(event.target), shortcutContext(),
    )) event.preventDefault();
  }, true);
}
window.addEventListener('wheel', (event) => {
  if (shouldBlockBrowserWheel(event, shortcutContext())) {
    event.preventDefault();
  }
}, { capture: true, passive: false });
for (const type of ['mousedown', 'auxclick', 'contextmenu'] as const) {
  window.addEventListener(type, (event) => {
    if (shouldBlockBrowserMouseShortcut(
      event, shortcutTarget(event.target), shortcutContext(),
    )) event.preventDefault();
  }, true);
}
for (const type of ['copy', 'cut', 'paste', 'dragstart'] as const) {
  window.addEventListener(type, (event) => {
    const context = shortcutContext();
    if (context.inGame && !context.uiOpen
      && !isEditableShortcutTarget(shortcutTarget(event.target))) {
      event.preventDefault();
    }
  }, true);
}

window.addEventListener('keydown', (event) => {
  if (creativePanelOpen) {
    if (event.code === 'Escape' || event.code === CREATIVE_WORLD_KEY) {
      event.preventDefault();
      closeCreativePanel();
    }
    event.stopPropagation();
    return;
  }
  if (mainMenuOpen && !graphicsMenu.isOpen) {
    if (event.code === 'Escape') {
      if (menuConfirmEl && !menuConfirmEl.classList.contains('hidden')) {
        menuConfirmEl.classList.add('hidden');
      } else if (menuOpenedDuringGame) {
        startGame();
      }
    }
    if (event.code === 'Enter'
      && menuConfirmEl?.classList.contains('hidden')) {
      startGame();
    }
    event.stopPropagation();
    return;
  }
  if (graphicsMenu.isOpen) {
    if (event.code === 'Escape' || event.code === 'KeyO') {
      event.preventDefault();
      graphicsMenu.close();
    }
    // Menu aberto não anda, não coleta e não abre a mochila.
    event.stopPropagation();
    return;
  }
  if (event.code === 'Escape' && gameStarted && !resources.modalOpen
    && !resources.placementOpen) {
    // Sem pointer lock o Esc chega aqui; com lock, o navegador
    // sai do lock e o pointerlockchange abaixo abre o menu.
    event.preventDefault();
    event.stopPropagation();
    openMainMenu();
    return;
  }
  if (event.code === 'KeyO' && !event.repeat && !resources.modalOpen) {
    event.preventDefault();
    event.stopPropagation();
    graphicsMenu.open();
    return;
  }
  if (event.code === 'KeyP' && !event.repeat && gameStarted
    && !resources.modalOpen) {
    event.preventDefault();
    event.stopPropagation();
    sounds.ui('confirmar');
    toggleCameraView();
    return;
  }
  // Clima do criativo no desktop é tecla (v2): com o cursor
  // travado na mira, botão de HUD não é clicável. No celular
  // o botão fica na tela e faz o mesmo.
  if (event.code === CREATIVE_WORLD_KEY && !event.repeat
    && CREATIVE_MODE && gameStarted && !resources.modalOpen) {
    event.preventDefault();
    event.stopPropagation();
    openCreativePanel();
  }
}, true);

// Com o cursor travado na mira, o Esc é do navegador: ele sai
// do pointer lock sem entregar keydown. Perder o lock durante
// o jogo, sem modal/menu abertos, é o Esc do jogador — abre o
// menu (Camada 6 · v2). Abrir modal sai do lock com o modal já
// marcado, então não cai aqui.
document.addEventListener('pointerlockchange', () => {
  if (document.pointerLockElement) return;
  if (!gameStarted || mainMenuOpen || graphicsMenu.isOpen
    || creativePanelOpen || resources.modalOpen
    || resources.isMotorHelm) return;
  if (resources.placementOpen) {
    resources.cancelPlacement();
    schedulePointerRelock();
    return;
  }
  openMainMenu();
});

// A dica de controles some depois da primeira interação (ou sozinha).
const hint = document.getElementById('hint');
const fadeHint = () => hint?.classList.add('faded');
player.onFirstInteract = () => window.setTimeout(fadeHint, 3500);
window.setTimeout(fadeHint, 12000);

// Selo do criativo no HUD + som do voo no evento real (v3).
const creativeBadge = document.getElementById('creative-badge');
const refreshCreativeBadge = (): void => {
  if (!creativeBadge) return;
  creativeBadge.hidden = !CREATIVE_MODE;
  creativeBadge.textContent = player.isFlying
    ? 'Modo criativo · voando — Espaço sobe · C desce · Shift acelera · duplo espaço pousa'
    : document.body.classList.contains('touch')
      ? 'Modo criativo · voo desligado — duplo PULAR voa · botão Clima abre o mundo'
      : 'Modo criativo · voo desligado — duplo espaço voa · V clima/hora/turno';
};
player.onFlightChange = (state) => {
  sounds.creativeFlight(state);
  refreshCreativeBadge();
};
refreshCreativeBadge();

window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  applyResolution();
});

const clock = new THREE.Clock();
let elapsed = 0;
let climateT = Infinity;
let appliedWetness = -1;
const FOG_RAIN = new THREE.Color(0x8fa3b0);
const FOG_HEAT = new THREE.Color(0xe8d9b8);
const FOG_DUSK = new THREE.Color(0xd9a06a);
const shadowAnchor = new THREE.Vector3(Infinity, 0, Infinity);
const billboardTint = new THREE.Color();
let shadowHour = -Infinity;
let shadowAt = -Infinity;
let grassRange = 0;
let terrainLodLow = 0;
let benchViewFrozen = false;
let modalWasOpen = false;
// Visão no referencial do casco (Camada 7 · v5): embarcação e
// rumo do quadro anterior; o casco virando gira a visão junto.
let viewBoatRef: object | null = null;
let viewBoatRot = 0;
// Trovão atrasado (v12): clarão agora, estrondo quando o som
// chega — distância ÷ 343 m/s — e bicho reage ao estrondo.
const pendingThunder: { at: number; x: number; z: number }[] = [];

function animate(): void {
  requestAnimationFrame(animate);
  const rawDt = clock.getDelta();
  const dt = Math.min(rawDt, 0.05);
  elapsed += dt;
  // Degrau de resolução pelo tempo de quadro real (sem o teto de
  // física): troca rara, com histerese, sem cintilação. Só com o
  // ajuste dinâmico ligado; desligado, nada mexe sozinho.
  if (graphics.dynamicResolution && dynamicRes.update(rawDt)) {
    // Degrau novo: resolução e billboard/distâncias apertam ou
    // afrouxam juntos, sem tocar nos manuais travados.
    effectiveGraphics = effectiveGraphicsSettings(
      graphics, smallScreen(), dynamicRes.scale,
    );
    applyResolution();
    vegetation.setDrawDistanceScale(
      effectiveGraphics.vegetationDistance * climate.streamScale,
    );
    vegetation.setBillboardSettings(
      effectiveGraphics.billboardDistance,
      effectiveGraphics.billboardQuality,
    );
    sky.setBillboardQuality(effectiveGraphics.billboardQuality);
    resources.setGraphicsSettings(graphics, false, effectiveGraphics);
    if (incoming?.ready) applyGraphicsToBundle(incoming);
  }
  // Fraqueza da Camada 6 lida da instância vigente (rebasing incluso).
  const survivalEffects = resources.currentSurvivalEffects();
  player.survivalSpeedFactor = survivalEffects.speedFactor;
  player.survivalAimTremor = survivalEffects.aimTremor;
  // Modal aberto (mochila/livro/fogueira/gráficos/criativo):
  // jogador não anda atrás do painel, tecla de jogo não vaza
  // e os controles do jogo somem da tela (body.modal-open).
  const modalNow = graphicsMenu.isOpen || creativePanelOpen
    || resources.modalOpen;
  if (modalNow !== modalWasOpen) {
    modalWasOpen = modalNow;
    document.body.classList.toggle('modal-open', modalNow);
    player.clearInput();
  }
  // Convés (Camada 7 · v7): o corpo pertence ao casco antes
  // do passo do jogador — corrente/nado não empurram quem
  // está parado sobre a embarcação em movimento.
  player.deckMode = resources.isOnDeck;
  if (!mainMenuOpen && !modalNow
    && !benchViewFrozen && !resources.isDead) player.update(dt);
  // Travessia contínua (v16): saiu da costa no canal, a ilha de
  // destino começa a pré-montar em fatias; voltou para a ilha,
  // a pré-montagem é descartada e recomeça na próxima saída.
  if (!mainMenuOpen) {
    const along = (ACTIVE_ISLAND === 'origem' ? -1 : 1)
      * player.position.z;
    if (shouldPreloadDestination(
      ACTIVE_ISLAND, player.position.x, player.position.z,
    ) && (resources.isAboardBoat || player.swimming
      || player.isFlying || along > 150)) {
      startIncoming(otherIsland(ACTIVE_ISLAND));
    } else if (incoming && along < 55) {
      disposeBundle(incoming);
      incoming = null;
    }
    stepIncoming();
    if (incoming?.ready && incoming.vegetation && incoming.resources) {
      const local = localCamPos(incoming);
      incoming.vegetation.updateGrass(player.position, elapsed);
      incoming.vegetation.updateCulling(local);
      const daylight = sunState(
        climateHourOverride === null
          ? resources.hour : climateHourOverride % 24,
      ).daylight;
      incoming.resources.updateDormantVisuals(
        dt, local, daylight,
        player.position.x, player.position.z - incoming.offsetZ,
        resources.gameHours,
      );
      // Terra à vista no evento real: a costa de destino
      // entrou na névoa visível (v16).
      if (!incoming.landSighted && along > 300) {
        incoming.landSighted = true;
        resources.noteLandSighted(player.position);
      }
    }
  }
  vegetation.updateGrass(player.position, elapsed);
  const streamChanges = vegetation.updateCulling(camera.position);
  // Portal suave (v16): dentro da cabana/caverna, grama e mato
  // longe encolhem gradual (52–72 m fora, 22–38 m dentro) — o
  // exterior distante sai do desenho sem piscada na porta.
  const interior = resources.insideInterior(player.position.x, player.position.z);
  grassRange += ((interior ? 1 : 0) - grassRange) * Math.min(1, dt * 2.2);
  vegetation.setGrassRange(
    (52 + (22 - 52) * grassRange) * effectiveGraphics.vegetationDistance,
    (72 + (38 - 72) * grassRange) * effectiveGraphics.vegetationDistance,
  );
  // Clima amortizado (v4): recalcula a 4 Hz, não a cada
  // quadro — chuva/calor/névoa mudam em minutos de jogo, e o
  // custo sai do caminho do quadro e do pico do golpe/bloco.
  climateT += dt;
  if (climateT >= 0.25) {
    climateT = 0;
    const coast = coastMetrics(player.position.x, player.position.z);
    const ground = terrainHeight(player.position.x, player.position.z);
    const forest = sourceDensity(player.position.x, player.position.z, ground);
    const nextClimate = applyCreativeWeather(
      climateAt(
        climateHourOverride ?? resources.gameHours,
        { humidity: humidityAt(coast.inland, ground, forest) },
      ),
      CREATIVE_MODE ? creativeWeather : 'automatico',
    );
    if (Math.abs(nextClimate.streamScale - climate.streamScale) > 0.02) {
      vegetation.setDrawDistanceScale(
        effectiveGraphics.vegetationDistance * nextClimate.streamScale,
      );
    }
    climate = nextClimate;
    // LOD do terreno e leito por proximidade na mesma fatia de
    // 4 Hz do clima (v5/v8): nadando na superfície já conta como
    // dentro d'água para o fundo ao redor entrar.
    const seabedAmount = Math.max(
      player.submersion, player.swimming ? 0.35 : 0,
    );
    terrainLodLow = updateTerrainLod(
      terrain, camera.position, seabedAmount,
    );
    resources.setWeather(climate, (x, z) => sky.rainAt(x, z));
    if (incoming?.ready && incoming.vegetation && incoming.resources) {
      updateTerrainLod(incoming.terrain, localCamPos(incoming), seabedAmount);
      incoming.vegetation.setSeasonTint(climate.season.vegetationTint);
      incoming.vegetation.setDrawDistanceScale(
        effectiveGraphics.vegetationDistance * climate.streamScale,
      );
      incoming.resources.setWeather(
        climate, (x, z) => sky.rainAt(x, z),
      );
      if (Math.abs(climate.wetness - appliedWetness) > 0.01) {
        setTerrainWetness(incoming.terrain, climate.wetness);
      }
    }
    sky.setWeather(climate);
    // Som acompanha estar sob a cortina (v9): fora da célula
    // só vento; trovão se a frente densa está por perto.
    const localRain = sky.rainAt(player.position.x, player.position.z);
    const nearCell = sky.rainCells().some((cell) => cell.intensity > 0.25
      && Math.hypot(cell.x - player.position.x, cell.z - player.position.z)
        < cell.radius + 90);
    void nearCell;
    sounds.weather(mainMenuOpen ? 0 : localRain, climate.wind, false);
    vegetation.setSeasonTint(climate.season.vegetationTint);
    if (Math.abs(climate.wetness - appliedWetness) > 0.01) {
      appliedWetness = climate.wetness;
      setTerrainWetness(terrain, climate.wetness);
    }
  }
  resources.playerMotion = {
    swimming: player.swimming,
    flying: player.isFlying,
    airborne: !player.groundedNow && !player.boatMode
      && !resources.isOnDeck && !player.swimming && !player.isFlying,
  };
  if (!mainMenuOpen) resources.update(dt, camera, player.position);
  // Leme/convés (Camada 7 · v5): a visão é em relação à
  // embarcação — o jogador escolhe para onde olhar em relação
  // ao casco e, quando ele vira, a visão vira junto mantendo
  // esse ângulo, sem ficar presa à direção do mundo. Trocar
  // de embarcação ou sair dela só reassenta a referência.
  if (!mainMenuOpen) {
    const boat = resources.playerBoat;
    if (boat && boat === viewBoatRef) {
      player.rotateView(angleDelta(viewBoatRot, boat.rot));
    }
    viewBoatRef = boat;
    viewBoatRot = boat?.rot ?? 0;
    // Câmera do veículo (v25): pose/propulsão reais do quadro,
    // centralização e zoom antes de reassentar a câmera.
    player.updateVehicleCamera(
      modalNow ? 0 : dt, resources.vehicleCameraState(),
    );
  }
  // Bicho carregando no dorso move o jogador dentro do
  // resources: câmera reassenta no mesmo quadro (v11).
  if (!mainMenuOpen) player.syncCamera();
  if (!mainMenuOpen) weatherVisual.update(
    dt, elapsed, climate, player.position,
    (x, z) => resources.groundHeightAt(x, z),
    sky.rainCells(),
  );
  sky.update(
    elapsed, player.position,
    climateHourOverride === null ? resources.hour : climateHourOverride % 24,
    climateHourOverride === null ? resources.gameHours : climateHourOverride,
  );
  for (const strike of sky.drainLightning()) {
    const dist = Math.hypot(
      strike.x - player.position.x, strike.z - player.position.z,
    );
    const delay = dist / 343;
    const forward = new THREE.Vector3();
    camera.getWorldDirection(forward);
    const dx = strike.x - player.position.x;
    const dz = strike.z - player.position.z;
    const len = Math.hypot(dx, dz) || 1;
    const pan = Math.max(-1, Math.min(1,
      (dx * -forward.z + dz * forward.x) / len));
    sounds.thunderStrike(delay, dist, pan);
    pendingThunder.push({ at: elapsed + delay, x: strike.x, z: strike.z });
  }
  for (let i = pendingThunder.length - 1; i >= 0; i--) {
    if (elapsed >= pendingThunder[i].at) {
      resources.startleAnimals(pendingThunder[i].x, pendingThunder[i].z);
      pendingThunder.splice(i, 1);
    }
  }
  // Sombra só quando quem projeta se mexeu de verdade (v5):
  // âncora quantizada no céu, redesenho só ao sair de 26 m
  // dela ou o sol andar 0,08 h, no máximo a cada 4 s e nunca
  // no quadro da troca de bloco — adia em vez de somar custos.
  if ((player.position.distanceTo(shadowAnchor) > 26
    || Math.abs(resources.hour - shadowHour) > 0.08)
    && elapsed - shadowAt > 4
    && streamChanges === 0) {
    renderer.shadowMap.needsUpdate = true;
    shadowAnchor.copy(player.position);
    shadowHour = resources.hour;
    shadowAt = elapsed;
  }
  sky.setUnderwater(player.submersion);
  // Desvanecimento do leito acompanha a câmera todo quadro
  // (v8): a fronteira anda suave, sem nascimento percebido.
  setSeabedView(
    camera.position,
    Math.max(player.submersion, player.swimming ? 0.35 : 0),
  );
  const fog = scene.fog as THREE.Fog;
  // Névoa acompanha a paleta da hora (dia claro, crepúsculo, noite).
  const palette = skyPalette(
    climateHourOverride === null ? resources.hour : climateHourOverride % 24,
  );
  const sun = sunState(
    climateHourOverride === null ? resources.hour : climateHourOverride % 24,
  );
  // Impostor não tem luz própria: tinge pela hora (noite apaga,
  // entardecer esquenta) para não brilhar verde no escuro.
  {
    const daylight = sun.daylight;
    const light = 0.16 + daylight * 0.84;
    billboardTint.setRGB(
      light * (1 - (1 - palette.sunColor[0]) * (1 - daylight) * 0.4),
      light * (1 - (1 - palette.sunColor[1]) * (1 - daylight) * 0.4),
      light * (1 - (1 - palette.sunColor[2]) * (1 - daylight) * 0.4),
    );
    vegetation.setBillboardTint(billboardTint);
    resources.setBillboardTint(billboardTint);
    resources.updateVillageLighting(
      daylight, player.position.x, player.position.z,
    );
    if (incoming?.ready && incoming.vegetation && incoming.resources) {
      incoming.vegetation.setBillboardTint(billboardTint);
      incoming.resources.setBillboardTint(billboardTint);
    }
  }
  // Cor do corpo ofuscado (v28, correção v29): avalia de
  // tempos em tempos e a cor vigente persegue o alvo devagar
  // — a névoa toma a cor original do que cobre (mar, mata,
  // areia), sem céu/horizonte esbranquiçando, sem oscilar.
  fogSampleT += dt;
  if (fogSampleT >= FOG_SAMPLE_INTERVAL) {
    fogSampleT = 0;
    fogDominantRaw = sampleDominantFog(palette, sun);
    if (fogDominantRaw) {
      fogDominantTarget = acceptFogTarget(
        fogDominantTarget, fogDominantRaw,
      );
      fogDominantCurrent ??= fogDominantTarget;
    }
  }
  if (fogDominantCurrent && fogDominantTarget) {
    fogDominantCurrent = smoothFogColor(
      fogDominantCurrent, fogDominantTarget, dt,
    );
    fogAbove.color.setRGB(
      ...fogTargetColor(palette.fog, fogDominantCurrent),
    );
  } else {
    fogAbove.color.setRGB(...palette.fog);
  }
  // Névoa da cortina só para quem está sob ela (v9); fora da
  // célula manda a nebulosidade, sem fechar o mundo inteiro.
  const localRainNow = sky.rainAt(player.position.x, player.position.z);
  const rainRatio = climate.rain > 0.03
    ? Math.min(1, localRainNow / climate.rain) : 1;
  fogAbove.near = effectiveGraphics.fogNear
    * (0.8 + (climate.fogNear / 160 - 0.8) * rainRatio);
  fogAbove.far = effectiveGraphics.fogFar
    * (0.84 + (climate.fogFar / 460 - 0.84) * rainRatio);
  // Mar aberto (v14): longe da costa a névoa fecha — a ilha sai
  // de cena a perder de vista e a outra emerge ao aproximar.
  const fromIslandCenter = Math.hypot(player.position.x, player.position.z);
  const openSea = Math.min(1, Math.max(0, (fromIslandCenter - 118) / 85));
  if (openSea > 0) {
    fogAbove.near += (34 - fogAbove.near) * openSea;
    fogAbove.far += (148 - fogAbove.far) * openSea;
  }
  if (localRainNow > 0.03) {
    fogAbove.color.lerp(FOG_RAIN, localRainNow * 0.55);
  } else if (climate.heat > 0.03) {
    fogAbove.color.lerp(FOG_HEAT, climate.heat * 0.38);
  } else if (climate.duskDust > 0.03) {
    fogAbove.color.lerp(FOG_DUSK, climate.duskDust * 0.34);
  }
  fog.color.copy(fogAbove.color).lerp(fogBelow.color, player.submersion);
  fog.near = fogAbove.near + (fogBelow.near - fogAbove.near) * player.submersion;
  fog.far = fogAbove.far + (fogBelow.far - fogAbove.far) * player.submersion;
  // Nitidez efetiva: dinâmico ligado acompanha o degrau atual de
  // resolução; desligado vale a intensidade configurada.
  sharpenPass.render(
    renderer, scene, camera,
    effectiveSharpness(graphics, currentResolutionScale()),
  );
}
// Bancada de desempenho: triângulos/chamadas do último quadro.
(window as unknown as { __ilhaStats?: () => unknown }).__ilhaStats = () => ({
  triangles: sharpenPass.lastSceneStats.triangles,
  calls: sharpenPass.lastSceneStats.calls,
  geometries: renderer.info.memory.geometries,
  fog: [effectiveGraphics.fogNear, effectiveGraphics.fogFar],
  fogDominant: fogDominantState(),
  billboard: {
    distance: effectiveGraphics.billboardDistance,
    quality: effectiveGraphics.billboardQuality,
    dynamic: graphics.dynamicResolution,
  },
  island: ACTIVE_ISLAND,
  islandLabel: ACTIVE_PROFILE.label,
  seed: ACTIVE_PROFILE.seed,
  spawn: CONFIG.player.spawn,
  radius: CONFIG.island.radius,
  fauna: Object.values(ACTIVE_PROFILE.faunaCounts)
    .reduce((sum, n) => sum + n, 0),
  counts: {
    trees: CONFIG.island.trees, rocks: CONFIG.island.rocks,
    grass: CONFIG.island.grassTufts + CONFIG.island.groundCover,
    flowers: CONFIG.island.decorativeFlowers,
    sources: Object.values(CONFIG.resources.counts)
      .reduce((sum, n) => sum + n, 0),
  },
  climate,
  mainMenuOpen,
  localRain: sky.rainAt(player.position.x, player.position.z),
  rainCells: sky.rainCells()
    .filter((cell) => cell.intensity > 0.02)
    .map((cell) => ({
      x: Math.round(cell.x), z: Math.round(cell.z),
      radius: Math.round(cell.radius),
      intensity: Number(cell.intensity.toFixed(2)),
    })),
  terrainLodLow,
  seabed: terrain.userData.seabedStats ?? null,
  creative: {
    ...resources.creativeState(),
    weather: creativeWeather,
    panelOpen: creativePanelOpen,
    gameHours: resources.gameHours,
  },
  motorHelm: resources.isMotorHelm,
  player: {
    position: player.position.toArray(),
    submersion: player.submersion,
    swimming: player.swimming,
    flying: player.isFlying,
    swimFatigue: player.swimFatigue,
    survival: resources.survivalState(),
    dead: resources.isDead,
    thirdPerson: resources.thirdPersonState(),
    camera: player.cameraState(),
    cameraRetreat: Number(player.cameraRetreat.toFixed(2)),
  },
  hostile: resources.hostileState(),
  resolutionScale: currentResolutionScale(),
  shadowDistance: effectiveGraphics.shadowDistance,
  crossing: {
    incoming: incoming
      ? {
        id: incoming.id, ready: incoming.ready,
        slices: incoming.slices,
        maxSliceMs: Number(incoming.maxSliceMs.toFixed(2)),
        maxSliceLabel: incoming.maxSliceLabel,
        slowSlices: incoming.slowSlices,
        buildMs: Math.round(incoming.buildMs),
        offsetZ: incoming.offsetZ,
      }
      : null,
    crossings: crossingCount,
    lastCrossing,
  },
  npcs: resources.npcState(),
  villageWindows: resources.villageLightingState()
    ?? incoming?.resources?.villageLightingState() ?? null,
});
(window as unknown as {
  __ilhaClima?: (totalHours: number | null) => void;
}).__ilhaClima = (totalHours) => { climateHourOverride = totalHours; };
(window as unknown as {
  __ilhaNevoa?: () => unknown;
}).__ilhaNevoa = () => fogDominantState();
(window as unknown as {
  __ilhaRaio?: () => boolean;
}).__ilhaRaio = () => sky.strikeNow(player.position);
(window as unknown as {
  __ilhaLote?: () => unknown;
}).__ilhaLote = () => resources.benchLote();
(window as unknown as {
  __ilhaCasas?: () => unknown;
}).__ilhaCasas = () => resources.benchHouses();
(window as unknown as {
  __ilhaViagem?: () => unknown;
}).__ilhaViagem = () => {
  const info = resources.benchVoyage() as { x: number; z: number; rot: number };
  startIncoming(otherIsland(ACTIVE_ISLAND));
  player.boatMode = true;
  syncCameraMode();
  player.placeForBench(
    info.x - Math.sin(info.rot) * 0.55, 1.26,
    info.z - Math.cos(info.rot) * 0.55, info.rot - Math.PI, -0.04,
  );
  return info;
};
(window as unknown as {
  __ilhaNadoTravessia?: () => unknown;
}).__ilhaNadoTravessia = () => {
  startIncoming(otherIsland(ACTIVE_ISLAND));
  const info = resources.benchSwimVoyage() as {
    x: number; z: number; rot: number;
  };
  player.boatMode = false;
  syncCameraMode();
  player.placeForBench(
    info.x, CONFIG.player.swimEyeHeight, info.z, info.rot - Math.PI, -0.04,
  );
  return info;
};
(window as unknown as {
  __ilhaCorrecoesV4?: () => unknown;
}).__ilhaCorrecoesV4 = () => resources.benchCorrections();
(window as unknown as {
  __ilhaDesembarcarConves?: () => unknown;
}).__ilhaDesembarcarConves = () => resources.benchDisembark(player.position);
(window as unknown as {
  __ilhaScroll?: (direction: 1 | -1) => unknown;
}).__ilhaScroll = (direction) => ({
  name: resources.cycleHand(direction),
  hand: resources.handState(),
});
(window as unknown as {
  __ilhaMao?: () => unknown;
}).__ilhaMao = () => resources.handState();
(window as unknown as {
  __ilhaTorreCorrida?: () => unknown;
}).__ilhaTorreCorrida = () => resources.benchTowerRun();
(window as unknown as {
  __ilhaGolpePreview?: (amount: number | null) => unknown;
}).__ilhaGolpePreview = (amount) => resources.benchSwingPreview(amount);
(window as unknown as {
  __ilhaBarco?: () => unknown;
}).__ilhaBarco = () => resources.boatState();
(window as unknown as {
  __ilhaCamada7?: () => unknown;
}).__ilhaCamada7 = () => resources.benchLayer7();
(window as unknown as {
  __ilhaMoradores?: (seconds: number) => unknown;
  __ilhaMoradoresSuperficies?: () => unknown;
}).__ilhaMoradores = (seconds) => resources.benchNpcs(seconds);
(window as unknown as {
  __ilhaBichos?: () => unknown;
  __ilhaNavios?: () => unknown;
}).__ilhaBichos = () => resources.benchAnimals();
(window as unknown as {
  __ilhaNavios?: () => unknown;
}).__ilhaNavios = () => resources.benchShips();
(window as unknown as {
  __ilhaMoradoresSuperficies?: () => unknown;
}).__ilhaMoradoresSuperficies = () => resources.benchNpcSurfaces();
(window as unknown as {
  __ilhaMoradoresSuperficies?: () => unknown;
}).__ilhaMoradoresSuperficies = () => resources.benchNpcSurfaces();
(window as unknown as {
  __ilhaNavio?: (mode: 'porto' | 'leme' | 'conves' | 'vela', index?: number) => unknown;
}).__ilhaNavio = (mode, index) => resources.benchShip(mode, index);
(window as unknown as {
  __ilhaBarcos?: () => unknown;
}).__ilhaBarcos = () => resources.benchBoats();
(window as unknown as {
  __ilhaBarcoVelocidade?: (speed: number) => unknown;
}).__ilhaBarcoVelocidade = (speed) => resources.benchBoatSpeed(speed);
(window as unknown as {
  __ilhaFogo?: (seconds?: number) => unknown;
}).__ilhaFogo = (seconds = 0) => resources.benchFire(seconds);
(window as unknown as {
  __ilhaAfundando?: (seconds?: number) => unknown;
}).__ilhaAfundando = (seconds = 0) => resources.benchSinking(seconds);
(window as unknown as {
  __ilhaOndasFogo?: (seconds?: number) => unknown;
}).__ilhaOndasFogo = (seconds = 0) => resources.benchWavesFire(seconds);
(window as unknown as {
  __ilhaHostil?: (species: string, seconds?: number) => unknown;
}).__ilhaHostil = (species, seconds = 0) => resources.benchHostile(
  species, player.position, seconds,
);
(window as unknown as {
  __ilhaTocha?: (lit: boolean) => unknown;
}).__ilhaTocha = (lit) => resources.benchTorch(lit);
(window as unknown as {
  __ilhaLampiao?: (lit: boolean) => unknown;
}).__ilhaLampiao = (lit) => resources.benchLamp(lit);
(window as unknown as {
  __ilhaMarinho?: (mode?: 'cardume' | 'tubarao') => unknown;
}).__ilhaMarinho = (mode = 'cardume') => {
  const info = resources.marineBench() as {
    school: { x: number; y: number; z: number };
    shark: { x: number; y: number; z: number } | null;
  };
  const target = mode === 'tubarao' && info.shark
    ? info.shark : info.school;
  const back = mode === 'tubarao' ? 9 : 5.5;
  const px = target.x + back * 0.7;
  const pz = target.z + back * 0.7;
  benchViewFrozen = true;
  player.placeForBench(
    px, Math.min(-0.8, target.y + 0.4), pz,
    Math.atan2(-(target.x - px), -(target.z - pz)), -0.06,
  );
  return info;
};
(window as unknown as {
  __ilhaView?: (
    view: { x: number; y: number; z: number; yaw: number; pitch: number } | null,
  ) => void;
}).__ilhaView = (view) => {
  benchViewFrozen = view !== null;
  if (view) {
    player.placeForBench(view.x, view.y, view.z, view.yaw, view.pitch);
  }
};
(window as unknown as {
  __ilhaTerceiraPessoa?: (on?: boolean) => unknown;
}).__ilhaTerceiraPessoa = (on = true) => {
  applyThirdPerson(on);
  return {
    ...resources.thirdPersonState(),
    cameraState: player.cameraState(),
    cameraRetreat: player.cameraRetreat,
    camera: camera.position.toArray(),
    player: player.position.toArray(),
  };
};
animate();
