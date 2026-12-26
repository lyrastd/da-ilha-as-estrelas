import * as THREE from 'three';
import { CONFIG } from './config';
import { explorationSpots } from './exploration';
import { iconSvg } from './icons';
import {
  buildTerrain, buildVegetation, setSeabedView, setTerrainWetness,
  terrainHeight, updateTerrainLod,
} from './island';
import { buildSky } from './sky';
import { skyPalette, sunState } from './daynight';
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
import { climateAt, humidityAt, type ClimateState } from './climate';
import { coastMetrics, sourceDensity } from './density';
import {
  ACTIVE_ISLAND, ACTIVE_ISLAND_KEY, ACTIVE_PROFILE, ISLAND_SAVE_KEYS,
  LEGACY_SAVE_KEYS, SHARED_SAVE_KEY,
} from './world';
import { villageClearings } from './village';
import { WeatherVisual } from './weather';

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

const terrain = buildTerrain();
scene.add(terrain);
// Clareiras legíveis: spawn e os três pontos de exploração nascem
// livres de mata fechada, com a borda voltando suave (density.ts).
const spots = explorationSpots();
const vegetation = buildVegetation(
  ACTIVE_ISLAND === 'vila'
    ? villageClearings()
    : [
      { x: CONFIG.player.spawn.x, z: CONFIG.player.spawn.z, radius: 5, feather: 7 },
      { x: spots.naufragio.x, z: spots.naufragio.z, radius: 7, feather: 6 },
      { x: spots.cabana.x, z: spots.cabana.z, radius: 6.5, feather: 7 },
      { x: spots.caverna.x, z: spots.caverna.z, radius: 6, feather: 6 },
    ],
);
scene.add(vegetation.group);
const sky = buildSky();
scene.add(sky.group);
const weatherVisual = new WeatherVisual();
scene.add(weatherVisual.group);

const resources = new ResourceSystem(vegetation, camera, graphics);
graphics = resources.graphicsSettings;
resources.attachTerrain(terrain);
scene.add(camera); // ferramenta na mão presa à câmera
scene.add(resources.group);

const player = new Player(
  camera,
  renderer.domElement,
  [...vegetation.colliders, ...resources.colliders],
  (x, z, feetY) => resources.platformHeightAt(x, z, feetY),
  () => resources.playerColliders(),
  (x, z, feetY) => resources.brushSlowFactorAt(x, z, feetY),
  (x, z) => resources.groundHeightAt(x, z),
);

resources.onBoatMode = (aboard) => { player.boatMode = aboard; };
resources.boatInput = () => player.inputState();
// Chegada de travessia (v14 embarcado, v15 também a nado):
// olhando para a ilha de destino (vila/porto ao norte, origem ao
// sul); a nado nasce na superfície, já no modo de nadar.
if (resources.arrival && resources.isAboardBoat) {
  player.boatMode = true;
  player.placeForBench(
    resources.arrival.x - Math.sin(resources.arrival.rot) * 0.55,
    1.24,
    resources.arrival.z - Math.cos(resources.arrival.rot) * 0.55,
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
}

// Névoa acima e abaixo d'água; a submersão mistura as duas. A de
// cima lê o menu (v18); a de baixo continua fixa, é água.
const fogAbove = {
  color: new THREE.Color(0xcfe0ea),
  near: effectiveGraphics.fogNear,
  far: effectiveGraphics.fogFar,
};
const fogBelow = { color: new THREE.Color(0x0b4a66), near: 2, far: 55 };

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
      if (document.pointerLockElement) document.exitPointerLock();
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
const mainMenuEl = document.getElementById('main-menu');
const menuStartBtn = document.getElementById('btn-menu-start');
const menuSubEl = document.getElementById('menu-sub');
const menuNoteEl = document.getElementById('menu-note');
const menuConfirmEl = document.getElementById('menu-confirm');
function refreshMainMenu(): void {
  document.body.classList.toggle('menu-open', mainMenuOpen);
  mainMenuEl?.classList.toggle('hidden', !mainMenuOpen);
  if (menuStartBtn) {
    menuStartBtn.textContent = hasSaveNow() ? 'Continuar' : 'Iniciar';
  }
  if (menuSubEl) {
    menuSubEl.textContent = hasSaveNow()
      ? `Progresso guardado — você está na ${ACTIVE_PROFILE.label.toLowerCase()}.`
      : 'Sobreviva, construa e explore — da ilha desolada ao céu.';
  }
}
function openMainMenu(): void {
  // Sair do jogo volta ao menu sem perder o save (v9).
  resources.saveNow();
  player.clearInput();
  if (document.pointerLockElement) document.exitPointerLock();
  sounds.weather(0, climate.wind, false);
  mainMenuOpen = true;
  menuConfirmEl?.classList.add('hidden');
  refreshMainMenu();
  menuStartBtn?.focus();
}
function startGame(): void {
  sounds.ui('confirmar');
  mainMenuOpen = false;
  menuConfirmEl?.classList.add('hidden');
  refreshMainMenu();
}
menuStartBtn?.addEventListener('click', startGame);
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
    openMainMenu();
  });
}
refreshMainMenu();
if (mainMenuOpen) menuStartBtn?.focus();

window.addEventListener('keydown', (event) => {
  if (mainMenuOpen && !graphicsMenu.isOpen) {
    if (event.code === 'Escape') {
      menuConfirmEl?.classList.add('hidden');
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
  if (event.code === 'KeyO' && !event.repeat) {
    event.preventDefault();
    event.stopPropagation();
    graphicsMenu.open();
  }
}, true);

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
  }
  if (!mainMenuOpen && !graphicsMenu.isOpen && !benchViewFrozen) player.update(dt);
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
  if (!mainMenuOpen && climateT >= 0.25) {
    climateT = 0;
    const coast = coastMetrics(player.position.x, player.position.z);
    const ground = terrainHeight(player.position.x, player.position.z);
    const forest = sourceDensity(player.position.x, player.position.z, ground);
    const nextClimate = climateAt(
      climateHourOverride ?? resources.gameHours,
      { humidity: humidityAt(coast.inland, ground, forest) },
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
    sky.setWeather(climate);
    // Som acompanha estar sob a cortina (v9): fora da célula
    // só vento; trovão se a frente densa está por perto.
    const localRain = sky.rainAt(player.position.x, player.position.z);
    const nearCell = sky.rainCells().some((cell) => cell.intensity > 0.25
      && Math.hypot(cell.x - player.position.x, cell.z - player.position.z)
        < cell.radius + 90);
    void nearCell;
    sounds.weather(localRain, climate.wind, false);
    vegetation.setSeasonTint(climate.season.vegetationTint);
    if (Math.abs(climate.wetness - appliedWetness) > 0.01) {
      appliedWetness = climate.wetness;
      setTerrainWetness(terrain, climate.wetness);
    }
  }
  if (!mainMenuOpen) resources.update(dt, camera, player.position);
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
  // Impostor não tem luz própria: tinge pela hora (noite apaga,
  // entardecer esquenta) para não brilhar verde no escuro.
  {
    const daylight = sunState(
      climateHourOverride === null ? resources.hour : climateHourOverride % 24,
    ).daylight;
    const light = 0.16 + daylight * 0.84;
    billboardTint.setRGB(
      light * (1 - (1 - palette.sunColor[0]) * (1 - daylight) * 0.4),
      light * (1 - (1 - palette.sunColor[1]) * (1 - daylight) * 0.4),
      light * (1 - (1 - palette.sunColor[2]) * (1 - daylight) * 0.4),
    );
    vegetation.setBillboardTint(billboardTint);
    resources.setBillboardTint(billboardTint);
  }
  fogAbove.color.setRGB(...palette.fog);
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
  player: {
    position: player.position.toArray(),
    submersion: player.submersion,
    swimming: player.swimming,
    swimFatigue: player.swimFatigue,
  },
  resolutionScale: currentResolutionScale(),
  shadowDistance: effectiveGraphics.shadowDistance,
});
(window as unknown as {
  __ilhaClima?: (totalHours: number | null) => void;
}).__ilhaClima = (totalHours) => { climateHourOverride = totalHours; };
(window as unknown as {
  __ilhaRaio?: () => boolean;
}).__ilhaRaio = () => sky.strikeNow(player.position);
(window as unknown as {
  __ilhaLote?: () => unknown;
}).__ilhaLote = () => resources.benchLote();
(window as unknown as {
  __ilhaViagem?: () => unknown;
}).__ilhaViagem = () => {
  const info = resources.benchVoyage() as { x: number; z: number; rot: number };
  player.boatMode = true;
  player.placeForBench(
    info.x - Math.sin(info.rot) * 0.55, 1.24,
    info.z - Math.cos(info.rot) * 0.55, info.rot - Math.PI, -0.04,
  );
  return info;
};
(window as unknown as {
  __ilhaNadoTravessia?: () => unknown;
}).__ilhaNadoTravessia = () => {
  const info = resources.benchSwimVoyage() as {
    x: number; z: number; rot: number;
  };
  player.boatMode = false;
  player.placeForBench(
    info.x, CONFIG.player.swimEyeHeight, info.z, info.rot - Math.PI, -0.04,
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
animate();
