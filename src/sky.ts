import * as THREE from 'three';
import { CONFIG } from './config';
import { skyPalette, sunState } from './daynight';
import { clamp, lerp, makeRng, smoothstep } from './noise';
import {
  rainCoverageAt, type ClimateState, type RainCell,
} from './climate';
import { BillboardInstances } from './billboard';

/**
 * Céu, oceano, nuvens e luz — dia e noite pela hora do jogo
 * (v15): sol nasce às 6h e se põe às 18h, crepúsculo laranja,
 * noite escura de verdade com estrelas e luar fraco; a
 * fogueira vira a luz que importa. Paleta em daynight.ts.
 */
export interface SkyRig {
  group: THREE.Group;
  sun: THREE.DirectionalLight;
  update: (elapsed: number, focus: THREE.Vector3, hour: number) => void;
  /** 0 = fora d'água, 1 = câmera totalmente submersa. */
  setUnderwater: (amount: number) => void;
  /** Sombra do menu (v18): mapa, borrão e alcance ao redor do jogador. */
  setShadowSettings: (mapSize: number, blur: number, distance: number) => void;
  /** Nuvens do menu (v18): 0 some, 1 é a presença atual. */
  setCloudAmount: (amount: number) => void;
  /** Qualidade do billboard (v7): densidade do vapor da nuvem. */
  setBillboardQuality: (quality: number) => void;
  /** Brilho das estrelas do menu (v18); 1 é o atual. */
  setStarBrightness: (amount: number) => void;
  /** Brilho/espuma do oceano do menu (v18); 1 é o atual. */
  setOceanShine: (amount: number) => void;
  /** Clima (v3/v9): nebulosidade, calor, vento e chuva das nuvens. */
  setWeather: (climate: ClimateState) => void;
  /** Células de chuva sob as nuvens densas (v9), móveis com elas. */
  rainCells: () => readonly RainCell[];
  /** Quanto chove num ponto do chão: só sob nuvem densa (v9). */
  rainAt: (x: number, z: number) => number;
}

const SKY_VERT = /* glsl */ `
  varying vec3 vDir;
  void main() {
    vDir = normalize(position);
    vec4 mv = modelViewMatrix * vec4(position, 1.0);
    gl_Position = projectionMatrix * mv;
  }
`;

const SKY_FRAG = /* glsl */ `
  varying vec3 vDir;
  uniform vec3 uSunDir;
  uniform float uUnderwater;
  uniform vec3 uHorizon;
  uniform vec3 uMid;
  uniform vec3 uZenith;
  uniform vec3 uSunColor;
  uniform float uSunGlow;
  uniform float uHeat;
  uniform float uTime;
  void main() {
    float h = clamp(vDir.y, -0.08, 1.0);
    // Ondas de calor: o horizonte treme em faixas finas sobre
    // areia/pedra quentes, sem virar neblina.
    float shimmer = sin(vDir.x * 90.0 + uTime * 7.0)
      * sin(vDir.z * 74.0 - uTime * 5.3);
    h += shimmer * 0.006 * uHeat * (1.0 - smoothstep(0.0, 0.16, h));
    vec3 col = mix(uHorizon, uMid, smoothstep(0.0, 0.22, h));
    col = mix(col, uZenith, smoothstep(0.18, 0.75, h));
    float sunAmount = max(dot(normalize(vDir), normalize(uSunDir)), 0.0);
    col += uSunColor * pow(sunAmount, 90.0) * 0.85 * uSunGlow;
    col += uSunColor * pow(sunAmount, 700.0) * 1.6 * uSunGlow;
    // Debaixo d'água o domo vira azul profundo (a névoa da cena cuida do resto).
    vec3 under = mix(vec3(0.04, 0.29, 0.40), vec3(0.16, 0.55, 0.68), smoothstep(-0.2, 0.9, vDir.y));
    col = mix(col, under, uUnderwater);
    gl_FragColor = vec4(col, 1.0);
  }
`;

const OCEAN_VERT = /* glsl */ `
  uniform float uTime;
  varying vec3 vWorld;
  varying float vWave;
  void main() {
    vec4 wp = modelMatrix * vec4(position, 1.0);
    float w = sin(wp.x * 0.11 + uTime * 1.15) * 0.14
            + cos(wp.z * 0.09 + uTime * 0.85) * 0.14
            + sin((wp.x + wp.z) * 0.045 + uTime * 0.5) * 0.1;
    wp.y += w;
    vWave = w;
    vWorld = wp.xyz;
    gl_Position = projectionMatrix * viewMatrix * wp;
  }
`;

const OCEAN_FRAG = /* glsl */ `
  uniform float uTime;
  uniform float uDaylight;
  uniform float uShine;
  uniform float uUnderwater;
  varying vec3 vWorld;
  varying float vWave;

  // Mesma costa assimétrica de density.ts (raio/arenosidade por
  // direção): a cor da água lê a profundidade de verdade, não a
  // distância do centro — baía rasa continua clara, ponta
  // rochosa fecha rápido, e o fundo some na cor (v8).
  vec2 coastControl(int i) {
    if (i == 0) return vec2(62.0, 0.75);
    if (i == 1) return vec2(82.0, 0.25);
    if (i == 2) return vec2(86.0, 0.45);
    if (i == 3) return vec2(78.0, 0.8);
    if (i == 4) return vec2(90.0, 0.05);
    if (i == 5) return vec2(84.0, 0.15);
    if (i == 6) return vec2(72.0, 0.55);
    if (i == 7) return vec2(66.0, 0.95);
    if (i == 8) return vec2(76.0, 1.0);
    if (i == 9) return vec2(74.0, 1.0);
    if (i == 10) return vec2(82.0, 0.35);
    return vec2(76.0, 0.1);
  }
  vec2 coastAt(vec2 xz) {
    float deg = degrees(atan(xz.y, xz.x));
    float shifted = deg + 180.0;
    int i = int(floor(shifted / 30.0));
    if (i > 11) i = 11;
    float t = clamp((shifted - float(i) * 30.0) / 30.0, 0.0, 1.0);
    int im1 = i == 0 ? 11 : i - 1;
    int ip1 = i == 11 ? 0 : i + 1;
    int ip2 = i >= 10 ? i - 10 : i + 2;
    vec2 p0 = coastControl(im1);
    vec2 p1 = coastControl(i);
    vec2 p2 = coastControl(ip1);
    vec2 p3 = coastControl(ip2);
    vec2 value = 0.5 * (
      2.0 * p1
      + (-p0 + p2) * t
      + (2.0 * p0 - 5.0 * p1 + 4.0 * p2 - p3) * t * t
      + (-p0 + 3.0 * p1 - 3.0 * p2 + p3) * t * t * t
    );
    value.y = clamp(value.y, 0.0, 1.0);
    return value;
  }
  float seabedDepthAt(vec2 xz) {
    vec2 coast = coastAt(xz);
    float offshore = length(xz) - coast.x;
    if (offshore <= 0.0) return 0.0;
    float shallow = (0.16 + 0.26 * (1.0 - coast.y))
      * pow(min(offshore, 28.0), 0.82);
    float deepening = smoothstep(16.0, 105.0, offshore) * 9.8;
    return min(14.0, shallow + deepening);
  }

  void main() {
    float depth = seabedDepthAt(vWorld.xz);
    vec3 shallow = vec3(0.18, 0.62, 0.70);
    vec3 mid = vec3(0.10, 0.52, 0.66);
    vec3 deep = vec3(0.045, 0.31, 0.53);
    vec3 col = mix(shallow, mid, smoothstep(0.4, 3.2, depth));
    col = mix(col, deep, smoothstep(3.0, 9.5, depth));
    float sparkle = smoothstep(0.24, 0.38, vWave) * 0.22 * uShine;
    col += sparkle;
    // Espuma só onde a água é rasa de verdade, perto da costa.
    float foam = smoothstep(0.3, 0.38, vWave)
      * (1.0 - smoothstep(0.5, 1.8, depth)) * 0.35 * uShine;
    col = mix(col, vec3(0.95, 0.99, 1.0), foam);
    // Horizonte funde com o céu: sem faixa azul-marinho dura
    // onde o oceano encontra o domo.
    float camDist = length(vWorld.xz - cameraPosition.xz);
    col = mix(col, vec3(0.72, 0.84, 0.92),
      smoothstep(190.0, 680.0, camDist) * 0.78);
    col *= mix(0.12, 1.0, uDaylight);
    // Transparência pela profundidade: raso deixa ler areia,
    // concha e peixe; fundo fecha e cobre o leito que não
    // instancia longe. De baixo, a superfície clareia.
    float alpha = mix(0.22, 0.985, smoothstep(0.0, 5.5, depth));
    alpha = mix(alpha, 0.55, uUnderwater * 0.7);
    gl_FragColor = vec4(col, alpha);
  }
`;

const CURTAIN_VERT = /* glsl */ `
  varying vec2 vUv;
  varying float vIntensity;
  void main() {
    vUv = uv;
    vIntensity = instanceColor.r;
    vec4 wp = modelMatrix * instanceMatrix * vec4(position, 1.0);
    gl_Position = projectionMatrix * viewMatrix * wp;
  }
`;
const CURTAIN_FRAG = /* glsl */ `
  uniform float uTime;
  varying vec2 vUv;
  varying float vIntensity;
  void main() {
    // Cortina de chuva sob a nuvem densa: fios verticais
    // descendo, borda do cilindro dissolvendo em cima/embaixo.
    float streak = 0.55 + 0.45 * sin(vUv.x * 420.0
      + sin(vUv.x * 57.0) * 3.0);
    float fall = fract(vUv.y * 3.0 + uTime * 0.55
      + fract(vUv.x * 31.0));
    float body = smoothstep(0.0, 0.16, vUv.y)
      * (1.0 - smoothstep(0.82, 1.0, vUv.y));
    float alpha = vIntensity * body * streak
      * (0.045 + 0.085 * fall);
    if (alpha < 0.004) discard;
    gl_FragColor = vec4(0.72, 0.8, 0.9, alpha);
  }
`;

export function buildSky(): SkyRig {
  const group = new THREE.Group();
  group.name = 'ceu-e-oceano';

  const sunDir = new THREE.Vector3(-0.55, 0.42, -0.35).normalize();

  // Domo do céu.
  const skyMat = new THREE.ShaderMaterial({
    vertexShader: SKY_VERT,
    fragmentShader: SKY_FRAG,
    uniforms: {
      uSunDir: { value: sunDir.clone() }, uUnderwater: { value: 0 },
      uHorizon: { value: new THREE.Color(0.86, 0.9, 0.94) },
      uMid: { value: new THREE.Color(0.55, 0.75, 0.92) },
      uZenith: { value: new THREE.Color(0.24, 0.5, 0.85) },
      uSunColor: { value: new THREE.Color(1, 0.88, 0.66) },
      uSunGlow: { value: 1 }, uHeat: { value: 0 }, uTime: { value: 0 },
    },
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
  });
  const skyDome = new THREE.Mesh(new THREE.SphereGeometry(1100, 24, 14), skyMat);
  skyDome.name = 'ceu';
  group.add(skyDome);

  // Estrelas: pontos fixos no domo, opacidade pela noite.
  const starRng = makeRng(CONFIG.seed ^ 0x57a2);
  const starPositions = new Float32Array(700 * 3);
  for (let i = 0; i < 700; i++) {
    const theta = starRng() * Math.PI * 2;
    const y = 0.06 + starRng() * 0.94;
    const ring = Math.sqrt(1 - y * y) * 1050;
    starPositions[i * 3] = Math.cos(theta) * ring;
    starPositions[i * 3 + 1] = y * 1050;
    starPositions[i * 3 + 2] = Math.sin(theta) * ring;
  }
  const starGeo = new THREE.BufferGeometry();
  starGeo.setAttribute('position', new THREE.BufferAttribute(starPositions, 3));
  const starMat = new THREE.PointsMaterial({
    color: 0xdfe8ff, size: 1.6, sizeAttenuation: false,
    transparent: true, opacity: 0, depthWrite: false, fog: false,
  });
  const stars = new THREE.Points(starGeo, starMat);
  stars.name = 'estrelas';
  group.add(stars);

  // Oceano.
  const oceanMat = new THREE.ShaderMaterial({
    vertexShader: OCEAN_VERT,
    fragmentShader: OCEAN_FRAG,
    uniforms: {
      uTime: { value: 0 }, uDaylight: { value: 1 },
      uShine: { value: 1 }, uUnderwater: { value: 0 },
    },
    transparent: true,
    // DoubleSide: a superfície também é visível de baixo, ao mergulhar.
    side: THREE.DoubleSide,
    fog: false,
  });
  const ocean = new THREE.Mesh(new THREE.CircleGeometry(950, 64), oceanMat);
  ocean.rotation.x = -Math.PI / 2;
  ocean.position.y = 0;
  ocean.name = 'oceano';
  // Superfície depois do leito (renderOrder 1): a transparência
  // pela profundidade mistura sobre o fundo próximo (v8).
  ocean.renderOrder = 2;
  group.add(ocean);

  // --- Sistema de nuvens em billboard (v7) ------------------------------
  // Vapor, não sólido: poucos sprites macios por nuvem, sempre de
  // frente para a câmera e adaptáveis ao ângulo (de frente densos,
  // de raspão finos). Cada nuvem tem forma aleatória própria (tufos
  // com deslocamento/raio sorteados) e estado leve: posição,
  // velocidade, coesão. Vento com direção/velocidade mudando
  // devagar; paralaxe por altura (altas mais lentas = cisalhamento
  // natural entre camadas). Altas o bastante para o sprite não
  // entregar o truque sobre a cabeça; nuvem baixa é rara.
  //
  // Fusão: nuvens que se encostam (centros a menos da soma dos raios)
  // alinham a velocidade, atraem-se devagar e a coesão sobe — os lóbulos
  // se aproximam e o conjunto passa a se mover como um só.
  // Dispersão: rajadas/cisalhamento derrubam a coesão — os lóbulos se
  // afastam, a nuvem estica ao longo do vento e, com coesão bem baixa,
  // os lóbulos se separam em dois subaglomerados (separação visual).
  //
  // Nascimento/reciclagem SOMENTE além da névoa: coordenada ao longo do
  // vento de -FIELD_RADIUS (700 m, fogFar é 520) do lado de onde o vento
  // vem; atravessam o céu e só reciclam após sair pelo outro lado.
  const rng = makeRng(CONFIG.seed ^ 0xc10d);
  const FIELD_RADIUS = CONFIG.render.fogFar + 180; // 700
  const RECYCLE_ALONG = CONFIG.render.fogFar + 160; // 680
  const FIELD_HALF_WIDTH = 430;
  const CLOUD_COUNT = 34;
  const LOBES_PER_CLOUD = 5;

  interface Lobe {
    /** Deslocamento local sorteado (forma aleatória da nuvem). */
    offset: THREE.Vector3;
    radius: number;
    rotation: number;
    /** Subaglomerado (-1/+1) para a separação ao dispersar. */
    side: number;
  }
  interface Cloud {
    pos: THREE.Vector3;
    vel: THREE.Vector2;
    height: number;
    speedFactor: number;
    baseScale: number;
    /** Raio aproximado do aglomerado, para o teste de encostar/fundir. */
    radius: number;
    yaw: number;
    /** 0 = dispersa, 1 = fundida/compacta. */
    cohesion: number;
    /** Ordem de entrada conforme a nebulosidade sobe (v9). */
    rank: number;
    /** Quanto esta nuvem carrega água (v9): densa escurece e chove. */
    moisture: number;
    /** Densidade viva 0–1 (v9). */
    density: number;
    phase: number;
    growthPeriod: number;
    lobes: Lobe[];
  }
  const clouds: Cloud[] = [];

  let windAngle = 0.7;
  const windDir = new THREE.Vector2(Math.cos(windAngle), Math.sin(windAngle));

  const placeCloud = (cloud: Cloud, focus: THREE.Vector3, along: number) => {
    const lateral = (rng() * 2 - 1) * FIELD_HALF_WIDTH;
    cloud.pos.set(
      focus.x + windDir.x * along - windDir.y * lateral,
      cloud.height,
      focus.z + windDir.y * along + windDir.x * lateral,
    );
    cloud.vel.copy(windDir).multiplyScalar(3.2 * cloud.speedFactor);
    cloud.cohesion = 0.35 + rng() * 0.45;
  };

  for (let i = 0; i < CLOUD_COUNT; i++) {
    const height = 47 + Math.pow(rng(), 1.7) * 44;
    const baseScale = 2.0 + rng() * 2.5;
    const lobes: Lobe[] = [];
    let maxReach = 0;
    for (let l = 0; l < LOBES_PER_CLOUD; l++) {
      // Lóbulos em camadas: base larga, topo menor (forma de cúmulo low poly).
      const layer = l === 0 ? 0 : rng();
      const spread = (1 - layer * 0.55) * 5.2;
      const offset = new THREE.Vector3(
        (rng() * 2 - 1) * spread,
        layer * 2.6 + rng() * 0.8,
        (rng() * 2 - 1) * spread * 0.62,
      );
      const radius = (2.4 + rng() * 3.2) * (1 - layer * 0.35);
      maxReach = Math.max(maxReach, Math.hypot(offset.x, offset.z) + radius);
      lobes.push({ offset, radius, rotation: rng() * Math.PI * 2, side: offset.x >= 0 ? 1 : -1 });
    }
    const cloud: Cloud = {
      pos: new THREE.Vector3(),
      vel: new THREE.Vector2(),
      height,
      // Paralaxe/cisalhamento: baixa (58 m) a 1,05× o vento; alta (112 m), 0,5×.
      speedFactor: lerp(1.05, 0.5, (height - 47) / 44),
      baseScale,
      radius: maxReach * baseScale,
      yaw: rng() * Math.PI * 2,
      cohesion: 0.5,
      rank: i / CLOUD_COUNT,
      moisture: rng(),
      density: 0,
      phase: rng() * Math.PI * 2,
      growthPeriod: 90 + rng() * 90,
      lobes,
    };
    // População inicial já espalhada pelo campo (não "nascendo" na vista).
    placeCloud(cloud, new THREE.Vector3(0, 0, 0), (rng() * 2 - 1) * FIELD_RADIUS);
    clouds.push(cloud);
  }

  const cloudBillboards = new BillboardInstances(
    'nuvem',
    clouds.flatMap((cloud, ci) => cloud.lobes.map((lobe, li) => ({
      x: cloud.pos.x + lobe.offset.x,
      y: cloud.height + lobe.offset.y,
      z: cloud.pos.z + lobe.offset.z,
      width: lobe.radius * 3.9,
      height: lobe.radius * 2.5,
      seed: ((ci * LOBES_PER_CLOUD + li) * 0.618034) % 1,
      alpha: 0.85,
    }))),
    {
      name: 'nuvens-billboard', spherical: true, centered: true,
      depthWrite: false, renderOrder: 2, cellSize: 10000, fog: false,
    },
  );
  cloudBillboards.setFade(0, 0.001, 1);
  cloudBillboards.updateVisibility(new THREE.Vector3(), true);
  group.add(cloudBillboards.group);
  const cloudTint = new THREE.Color();
  const lobeTint = new THREE.Color();

  // Células de chuva (v9): uma por nuvem, intensidade só nas
  // densas quando a frente carrega; andam com a nuvem e o
  // vento. A cortina é um cilindro instanciado por célula —
  // 34 instâncias, um desenho, sem custo por gota.
  const rainCellList: RainCell[] = clouds.map((cloud) => ({
    x: cloud.pos.x, z: cloud.pos.z,
    radius: cloud.radius, intensity: 0, height: cloud.height,
  }));
  const curtainGeo = new THREE.CylinderGeometry(1, 1.06, 1, 28, 1, true);
  curtainGeo.translate(0, 0.5, 0);
  const curtainMat = new THREE.ShaderMaterial({
    vertexShader: CURTAIN_VERT,
    fragmentShader: CURTAIN_FRAG,
    uniforms: { uTime: { value: 0 } },
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    fog: false,
  });
  const curtains = new THREE.InstancedMesh(
    curtainGeo, curtainMat, CLOUD_COUNT,
  );
  curtains.name = 'cortina-de-chuva';
  curtains.frustumCulled = false;
  curtains.renderOrder = 6;
  curtains.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  curtains.setColorAt(0, new THREE.Color(0, 0, 0));
  group.add(curtains);
  const curtainMatrix = new THREE.Matrix4();
  const curtainPos = new THREE.Vector3();
  const curtainScale = new THREE.Vector3();
  const curtainQuat = new THREE.Quaternion();
  const curtainColor = new THREE.Color();

  // Luzes: hemisfério suave + sol direcional com sombra econômica.
  const hemi = new THREE.HemisphereLight(0xbfdcff, 0x6d7a52, 0.85);
  group.add(hemi);

  const sun = new THREE.DirectionalLight(0xffe3b3, 2.1);
  sun.castShadow = true;
  const isSmallScreen = Math.min(window.innerWidth, window.innerHeight) < 700;
  // Sombra menor (v17): 2048→1024 (tela grande) e 1024→512 (celular),
  // um quarto dos texels. O PCFSoft borra a borda e o texel maior
  // suaviza mais; closes lado a lado na bancada v41 sem serrilhado
  // novo visível nem vazamento. O mapa só redesenha quando suja
  // (v16), então o ganho é no quadro de redesenho e na memória.
  sun.shadow.mapSize.set(isSmallScreen ? 512 : 1024, isSmallScreen ? 512 : 1024);
  sun.shadow.camera.left = -70;
  sun.shadow.camera.right = 70;
  sun.shadow.camera.top = 70;
  sun.shadow.camera.bottom = -70;
  sun.shadow.camera.near = 10;
  sun.shadow.camera.far = 320;
  sun.shadow.bias = -0.0006;
  group.add(sun);
  group.add(sun.target);

  // Opções do menu (v18) que o ciclo dia/noite não pode sobrescrever.
  let shadowEnabled = true;
  let cloudAmount = 1;
  let starBrightness = 1;
  let weather: ClimateState | null = null;

  let lastElapsed = 0;
  const update = (elapsed: number, focus: THREE.Vector3, hour: number) => {
    const rawDt = clamp(elapsed - lastElapsed, 0, 0.5);
    const dt = clamp(rawDt, 0, 0.05);
    lastElapsed = elapsed;
    oceanMat.uniforms.uTime.value = elapsed;
    skyMat.uniforms.uTime.value = elapsed;
    skyMat.uniforms.uHeat.value = weather?.heat ?? 0;

    // Dia e noite pela hora do jogo: sol, paleta, névoa (main),
    // estrelas e luar acompanham o mesmo relógio.
    const sunNow = sunState(hour);
    const palette = skyPalette(hour);
    sunDir.set(sunNow.dirX, sunNow.dirY, sunNow.dirZ).normalize();
    skyMat.uniforms.uSunDir.value.copy(sunDir);
    skyMat.uniforms.uHorizon.value.setRGB(...palette.horizon);
    skyMat.uniforms.uMid.value.setRGB(...palette.mid);
    skyMat.uniforms.uZenith.value.setRGB(...palette.zenith);
    skyMat.uniforms.uSunColor.value.setRGB(...palette.sunColor);
    if (weather && weather.cloudCover > 0) {
      const grey = 1 - weather.cloudCover * 0.48;
      for (const key of ['uHorizon', 'uMid', 'uZenith'] as const) {
        const c = skyMat.uniforms[key].value as THREE.Color;
        const lum = (c.r + c.g + c.b) / 3;
        c.setRGB(
          (c.r * 0.45 + lum * 0.55) * grey,
          (c.g * 0.45 + lum * 0.55) * grey,
          (c.b * 0.45 + lum * 0.55) * grey,
        );
      }
    }
    skyMat.uniforms.uSunGlow.value = (sunNow.night ? 0.25 : 1)
      * (1 - (weather?.cloudCover ?? 0) * 0.88);
    oceanMat.uniforms.uDaylight.value = sunNow.daylight;
    starMat.opacity = Math.min(1, palette.starOpacity * starBrightness)
      * (1 - (weather?.cloudCover ?? 0) * 0.92);
    hemi.intensity = palette.hemiIntensity * (1 - (weather?.cloudCover ?? 0) * 0.34);
    hemi.color.setRGB(...palette.mid);
    sun.intensity = sunNow.lightIntensity * (1 - (weather?.cloudCover ?? 0) * 0.58);
    sun.color.setRGB(...palette.sunColor);
    sun.castShadow = shadowEnabled && !sunNow.night;
    // Vapor tingido pela hora: branco de dia, quente no
    // entardecer, azul-escuro à noite, cinza fechando na chuva.
    const cloudLight = lerp(0.2, 1, sunNow.daylight)
      * (1 - (weather?.cloudCover ?? 0) * 0.42);
    cloudTint.setRGB(
      cloudLight * lerp(1, palette.sunColor[0], (1 - sunNow.daylight) * 0.55),
      cloudLight * lerp(1, palette.sunColor[1], (1 - sunNow.daylight) * 0.55),
      cloudLight * lerp(1, palette.sunColor[2], (1 - sunNow.daylight) * 0.55),
    );
    cloudBillboards.setTint(
      cloudTint,
      Math.min(1, lerp(0.5, 0.92, sunNow.daylight)
        + (weather?.cloudCover ?? 0) * 0.2) * cloudAmount,
    );

    // Sombra acompanha o jogador em âncora quantizada (v5):
    // a luz só muda de lugar em degraus de 13 m, então entre
    // redesenhos o mapa continua alinhado com quem projeta —
    // redesenhar vira evento raro, não custo de andar.
    const anchorX = Math.round(focus.x / 13) * 13;
    const anchorZ = Math.round(focus.z / 13) * 13;
    sun.position.set(anchorX, focus.y, anchorZ)
      .addScaledVector(sunDir, 150);
    sun.target.position.set(anchorX, focus.y, anchorZ);

    // Domo e oceano centrados no jogador: horizonte nunca "acaba".
    skyDome.position.set(focus.x, 0, focus.z);
    stars.position.set(focus.x, 0, focus.z);
    ocean.position.set(focus.x, 0, focus.z);

    // Vento: direção gira devagar (±0,5 rad em ~4 min) e a velocidade
    // oscila entre ~2,2 e ~4,2 m/s — deriva visível sem pressa.
    windAngle = 0.7 + Math.sin(elapsed * (Math.PI * 2) / 240) * 0.5;
    windDir.set(Math.cos(windAngle), Math.sin(windAngle));
    const windSpeed = 3.2 + Math.sin(elapsed * (Math.PI * 2) / 170 + 1.3) * 1.0
      + (weather?.wind ?? 0) * 3.4;

    // Rajada global: variação lenta que cisalha as camadas e dispersa.
    const gust = Math.sin(elapsed * (Math.PI * 2) / 95) * 0.5 + Math.sin(elapsed * (Math.PI * 2) / 37 + 2.1) * 0.5;

    // Fusão: pares que se encostam alinham velocidade, atraem-se e ganham
    // coesão. 34 nuvens = 561 pares, barato. Altura parecida funde mais
    // fácil; camadas distantes cisalham em vez de fundir.
    for (let i = 0; i < clouds.length; i++) {
      for (let j = i + 1; j < clouds.length; j++) {
        const a = clouds[i];
        const b = clouds[j];
        const dx = b.pos.x - a.pos.x;
        const dz = b.pos.z - a.pos.z;
        const touchDist = (a.radius + b.radius) * 0.95;
        const distSq = dx * dx + dz * dz;
        if (distSq > touchDist * touchDist || distSq < 1e-6) continue;
        const heightGap = Math.abs(a.height - b.height);
        if (heightGap > 22) continue; // camadas diferentes: cisalham, não fundem
        const dist = Math.sqrt(distSq);
        const strength = (1 - dist / touchDist) * (1 - heightGap / 22);
        // Velocidades convergem: passam a se mover como um conjunto.
        const avgX = (a.vel.x + b.vel.x) / 2;
        const avgY = (a.vel.y + b.vel.y) / 2;
        const blend = Math.min(1, dt * 0.25 * (0.4 + strength));
        a.vel.x += (avgX - a.vel.x) * blend;
        a.vel.y += (avgY - a.vel.y) * blend;
        b.vel.x += (avgX - b.vel.x) * blend;
        b.vel.y += (avgY - b.vel.y) * blend;
        // Atração lenta dos centros (lóbulos se mesclam visualmente).
        const pull = 0.35 * strength * dt;
        a.pos.x += (dx / dist) * pull;
        a.pos.z += (dz / dist) * pull;
        b.pos.x -= (dx / dist) * pull;
        b.pos.z -= (dz / dist) * pull;
        a.cohesion = clamp(a.cohesion + dt * 0.03 * (0.4 + strength), 0, 1);
        b.cohesion = clamp(b.cohesion + dt * 0.03 * (0.4 + strength), 0, 1);
      }
    }

    // Nebulosidade manda na cobertura (v9): limpo poucas nuvens
    // leves, parcial metade do céu, nublado todas, maiores e
    // mais baixas. Densidade escurece e carrega a célula.
    const cloudiness = weather?.cloudiness ?? 0.35;
    const meanDensity = weather?.cloudDensity ?? 0.2;
    const rainPotential = weather?.rain ?? 0;
    curtainMat.uniforms.uTime.value = elapsed;
    curtains.visible = rainPotential > 0.02 && cloudAmount > 0.01;

    let instance = 0;
    let cloudIndex = 0;
    for (const cloud of clouds) {
      // Velocidade própria relaxando para o vento da sua camada (paralaxe);
      // a rajada afeta mais as nuvens baixas — cisalhamento entre camadas.
      const layerWind = windSpeed * cloud.speedFactor * (1 + gust * 0.22 * cloud.speedFactor);
      const relax = 1 - Math.exp(-dt * 0.08);
      cloud.vel.x += (windDir.x * layerWind - cloud.vel.x) * relax;
      cloud.vel.y += (windDir.y * layerWind - cloud.vel.y) * relax;
      cloud.pos.x += cloud.vel.x * dt;
      cloud.pos.z += cloud.vel.y * dt;

      // Frente de chuva (v9): nuvem carregada é atraída para
      // a faixa da frente, que atravessa a ilha com o vento
      // conforme o progresso — célula forte longe no mar não
      // serve; a chuva tem que passar por onde se joga.
      const front = weather?.frontProgress ?? 0;
      const frontActive = (weather?.rain ?? 0) > 0.02
        || weather?.phase === 'fechando';
      if (frontActive && cloud.moisture > 0.52) {
        const slotAlong = lerp(-155, 155, front)
          + ((cloud.phase * 37.7) % 1 - 0.5) * 95;
        const slotLateral = ((cloud.phase * 91.3) % 1 - 0.5) * 250;
        const targetX = focus.x + windDir.x * slotAlong
          - windDir.y * slotLateral;
        const targetZ = focus.z + windDir.y * slotAlong
          + windDir.x * slotLateral;
        const dx = targetX - cloud.pos.x;
        const dz = targetZ - cloud.pos.z;
        const dist = Math.hypot(dx, dz);
        if (dist > 8) {
          const speed = Math.min(24, 6 + dist * 0.12);
          const blend = Math.min(1, rawDt * 0.9);
          cloud.vel.x += ((dx / dist) * speed - cloud.vel.x) * blend;
          cloud.vel.y += ((dz / dist) * speed - cloud.vel.y) * blend;
          // Deslocamento pelo tempo real: em fps baixo a
          // frente não fica em câmera lenta atrás do relógio.
          const step = Math.min(dist, speed * rawDt);
          cloud.pos.x += (dx / dist) * step;
          cloud.pos.z += (dz / dist) * step;
        }
      }

      // Dispersão: rajada forte derruba a coesão; calmaria deixa recompor.
      const shear = Math.max(0, Math.abs(gust) - 0.45) * cloud.speedFactor;
      cloud.cohesion = clamp(cloud.cohesion + dt * (0.006 - shear * 0.05), 0, 1);

      // Coordenada ao longo do vento em relação ao jogador.
      const along = (cloud.pos.x - focus.x) * windDir.x + (cloud.pos.z - focus.z) * windDir.y;
      if (along > RECYCLE_ALONG) {
        // Saiu pelo lado de lá, já além da névoa: renasce do lado de onde
        // o vento vem, também além da névoa. Nunca surge na vista.
        placeCloud(cloud, focus, -FIELD_RADIUS);
      }

      // Presença pela taxa: nuvem entra conforme a
      // nebulosidade passa do seu rank, desvanecendo.
      const presence = clamp(
        (cloudiness * 1.18 - cloud.rank) / 0.24, 0, 1,
      ) * cloudAmount;
      // Densidade viva: umidade própria × carga do tempo;
      // frente de chuva carrega as mais úmidas até chover.
      cloud.density = clamp(
        Math.pow(cloud.moisture, 1.35) * meanDensity * 1.45
          + rainPotential * smoothstep(0.5, 0.9, cloud.moisture) * 0.5,
        0, 1,
      );
      // Base mais baixa e pesada conforme carrega água.
      const baseHeight = Math.max(
        36, cloud.height - cloud.density * 15 - cloudiness * 4,
      );
      // Célula de chuva: só nuvem densa, só com frente
      // carregada; anda com a nuvem (e o vento dela).
      const cell = rainCellList[cloudIndex];
      cell.x = cloud.pos.x;
      cell.z = cloud.pos.z;
      cell.radius = cloud.radius * (0.95 + cloud.density * 0.4);
      cell.height = baseHeight;
      cell.intensity = rainPotential
        * smoothstep(0.52, 0.85, cloud.density) * presence;
      curtainPos.set(cell.x, 0, cell.z);
      curtainScale.set(
        cell.radius, Math.max(1, baseHeight), cell.radius,
      );
      curtainMatrix.compose(curtainPos, curtainQuat, curtainScale);
      curtains.setMatrixAt(cloudIndex, curtainMatrix);
      curtainColor.setRGB(cell.intensity, 0, 0);
      curtains.setColorAt(cloudIndex, curtainColor);
      cloudIndex++;

      // Escala: respiração lenta + formação/dissipação fora da névoa.
      const breathe = 0.88 + 0.14 * Math.sin(elapsed * (Math.PI * 2) / cloud.growthPeriod + cloud.phase);
      const form = smoothstep(-FIELD_RADIUS, -CONFIG.render.fogFar - 40, along);
      const dissipate = 1 - smoothstep(CONFIG.render.fogFar + 40, FIELD_RADIUS, along);
      const s = cloud.baseScale * breathe * Math.max(0.05, Math.min(form, dissipate))
        * (0.55 + cloudiness * 0.62 + cloud.density * 0.3)
        * Math.max(0.12, presence);

      // Coesão vira geometria: fundida = lóbulos juntos; dispersa = lóbulos
      // afastados, esticados ao longo do vento e separados em dois lados.
      const spread = lerp(1.65, 0.72, cloud.cohesion);
      const stretch = 1 + (1 - cloud.cohesion) * 0.85;
      const split = smoothstep(0.3, 0.05, cloud.cohesion) * 7; // metros por lado
      const cosYaw = Math.cos(cloud.yaw);
      const sinYaw = Math.sin(cloud.yaw);

      for (const lobe of cloud.lobes) {
        // Deslocamento local rodado pelo yaw da nuvem e aberto pela dispersão.
        let ox = (lobe.offset.x * cosYaw - lobe.offset.z * sinYaw) * spread;
        let oz = (lobe.offset.x * sinYaw + lobe.offset.z * cosYaw) * spread;
        // Estica a componente ao longo do vento.
        const alongWind = ox * windDir.x + oz * windDir.y;
        ox += windDir.x * alongWind * (stretch - 1);
        oz += windDir.y * alongWind * (stretch - 1);
        // Separação em dois subaglomerados ao longo do vento.
        ox += windDir.x * lobe.side * split;
        oz += windDir.y * lobe.side * split;

        const r = lobe.radius * s;
        // Densa = larga, achatada e escura, base mais escura
        // que o topo; clara = vapor leve e branco.
        const baseLobe = lobe.offset.y < 1.2 ? 1 : 0.55;
        const dark = cloud.density * baseLobe;
        lobeTint.setRGB(
          lerp(1, 0.3, dark),
          lerp(1, 0.34, dark),
          lerp(1, 0.42, dark),
        );
        cloudBillboards.setColor(instance, lobeTint);
        cloudBillboards.setTransform(
          instance++,
          cloud.pos.x + ox * s,
          baseHeight + lobe.offset.y * s * lerp(0.7, 1, cloud.cohesion),
          cloud.pos.z + oz * s,
          r * 3.45 * stretch * (1 + cloud.density * 0.22),
          r * 3.05 * (1 - cloud.density * 0.1),
          // Presença pela taxa; coesão/densidade adensam.
          presence * clamp(
            lerp(0.42, 0.82, cloud.cohesion)
              + cloud.density * 0.28, 0, 1,
          ),
        );
      }
    }
    curtains.instanceMatrix.needsUpdate = true;
    if (curtains.instanceColor) curtains.instanceColor.needsUpdate = true;
  };

  const setUnderwater = (amount: number) => {
    skyMat.uniforms.uUnderwater.value = clamp(amount, 0, 1);
    oceanMat.uniforms.uUnderwater.value = clamp(amount, 0, 1);
  };

  const setShadowSettings = (mapSize: number, blur: number, distance: number) => {
    shadowEnabled = mapSize > 0;
    sun.castShadow = shadowEnabled;
    if (shadowEnabled
      && (sun.shadow.mapSize.x !== mapSize || sun.shadow.mapSize.y !== mapSize)) {
      sun.shadow.mapSize.set(mapSize, mapSize);
      // Mapa novo no tamanho novo: o antigo sai da GPU.
      sun.shadow.map?.dispose();
      sun.shadow.map = null;
    }
    // Borrão: 0 nítida, 1 suave atual, acima espalha a borda.
    // O tipo do mapa (PCF/PCFSoft) quem troca é o main, dono do
    // renderizador; aqui fica o raio que o PCF usa.
    sun.shadow.radius = Math.max(1, blur);
    sun.shadow.camera.left = -distance;
    sun.shadow.camera.right = distance;
    sun.shadow.camera.top = distance;
    sun.shadow.camera.bottom = -distance;
    sun.shadow.camera.updateProjectionMatrix();
  };

  const setCloudAmount = (amount: number) => {
    cloudAmount = clamp(amount, 0, 1);
    cloudBillboards.group.visible = cloudAmount > 0.01;
  };

  const setBillboardQuality = (quality: number) => {
    cloudBillboards.setFade(0, 0.001, clamp(quality, 0.5, 1.5));
  };

  const setStarBrightness = (amount: number) => {
    starBrightness = clamp(amount, 0, 2);
  };

  const setOceanShine = (amount: number) => {
    oceanMat.uniforms.uShine.value = clamp(amount, 0, 2);
  };

  const setWeather = (climate: ClimateState) => {
    weather = climate;
  };

  return {
    group, sun, update, setUnderwater,
    rainCells: () => rainCellList,
    rainAt: (x: number, z: number) => rainCoverageAt(rainCellList, x, z),
    setShadowSettings, setCloudAmount, setBillboardQuality,
    setStarBrightness, setOceanShine,
    setWeather,
  };
}
