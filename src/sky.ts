import * as THREE from 'three';
import { CONFIG } from './config';
import { moonState, skyPalette, sunState } from './daynight';
import { clamp, lerp, makeRng, smoothstep } from './noise';
import {
  FRONT_WINDOW_HOURS, lightningFlashScale, rainAccumulationIntensity,
  rainAccumulationWeight, rainChargeChance, rainChargeRoll,
  rainCoverageAt, rainCurtainAlphaScale, rainFrontBandFactor,
  rainParallaxSpeed, type ClimateState, type RainCell,
} from './climate';
import { BillboardInstances } from './billboard';
import { waveAmplitudeForWeather, waveHeightAt } from './waves';

/**
 * Céu, oceano, nuvens e luz — dia e noite pela hora do jogo
 * (v15): sol nasce às 6h e se põe às 18h, crepúsculo laranja,
 * noite escura de verdade com estrelas e luar fraco; a
 * fogueira vira a luz que importa. Paleta em daynight.ts.
 */
export interface SkyRig {
  group: THREE.Group;
  sun: THREE.DirectionalLight;
  update: (elapsed: number, focus: THREE.Vector3, hour: number, totalHours?: number) => void;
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
  /** Raios que caíram desde a última leitura (v12). */
  drainLightning: () => LightningStrike[];
  /** Força um raio agora (bancada/conferência visual). */
  strikeNow: (focus: THREE.Vector3) => boolean;
  /**
   * Rebasing da travessia contínua (v16): nuvens, células de
   * chuva, risco do raio e fase da onda deslocam junto com o
   * jogador — o céu não pula quando as coordenadas mudam.
   */
  shiftWorld: (dz: number) => void;
  /**
   * Costas das duas ilhas para a cor/profundidade do oceano
   * (v16): a do referencial atual e a da outra ilha deslocada
   * de otherOffsetZ — a água fecha na cor certa dos dois lados.
   */
  setCoasts: (
    active: ReadonlyArray<{ radius: number; sandiness: number }>,
    other: ReadonlyArray<{ radius: number; sandiness: number }>,
    otherOffsetZ: number,
  ) => void;
  /**
   * Altura da onda desenhada neste instante (v13): mesma soma,
   * tempo, offset de travessia e amplitude do shader — o casco
   * flutua na superfície que o jogador está vendo.
   */
  waveHeightAt: (x: number, z: number) => number;
  /** Amplitude vigente da onda (calmaria × tempestade). */
  waveAmplitude: () => number;
}

export interface LightningStrike {
  x: number; z: number; height: number;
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
  uniform float uWaveOffsetZ;
  uniform float uWaveAmplitude;
  varying vec3 vWorld;
  varying float vWave;
  void main() {
    vec4 wp = modelMatrix * vec4(position, 1.0);
    // Fase da onda com offset (v16): no rebasing da travessia
    // o offset compensa o deslocamento e a onda não pula.
    // Mesma soma de waves.ts (v13), incluindo a marola curta
    // cruzada que inclina o casco dentro do próprio comprimento.
    float wz = wp.z + uWaveOffsetZ;
    float w = uWaveAmplitude * (
              sin(wp.x * 0.11 + uTime * 1.15) * 0.14
            + cos(wz * 0.09 + uTime * 0.85) * 0.14
            + sin((wp.x + wz) * 0.045 + uTime * 0.5) * 0.1
            + sin(wp.x * 0.31 - wz * 0.23 + uTime * 1.72) * 0.038
            + cos(wp.x * 0.19 + wz * 0.27 - uTime * 1.31) * 0.03);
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
  uniform vec2 uCoastA[12];
  uniform vec2 uCoastB[12];
  uniform float uOtherOffsetZ;
  varying vec3 vWorld;
  varying float vWave;

  // Mesmas costas assimétricas de world.ts (raio/arenosidade
  // por direção) das DUAS ilhas (v16): a cor da água lê a
  // profundidade de verdade dos dois lados da travessia — baía
  // rasa continua clara, ponta rochosa fecha rápido, e o fundo
  // some na cor (v8). Antes a costa era fixa no shader e a
  // água perto da vila nascia com a profundidade da origem.
  vec2 coastControl(int i, int which) {
    return which == 0 ? uCoastA[i] : uCoastB[i];
  }
  vec2 coastAt(vec2 xz, int which) {
    float deg = degrees(atan(xz.y, xz.x));
    float shifted = deg + 180.0;
    int i = int(floor(shifted / 30.0));
    if (i > 11) i = 11;
    float t = clamp((shifted - float(i) * 30.0) / 30.0, 0.0, 1.0);
    int im1 = i == 0 ? 11 : i - 1;
    int ip1 = i == 11 ? 0 : i + 1;
    int ip2 = i >= 10 ? i - 10 : i + 2;
    vec2 p0 = coastControl(im1, which);
    vec2 p1 = coastControl(i, which);
    vec2 p2 = coastControl(ip1, which);
    vec2 p3 = coastControl(ip2, which);
    vec2 value = 0.5 * (
      2.0 * p1
      + (-p0 + p2) * t
      + (2.0 * p0 - 5.0 * p1 + 4.0 * p2 - p3) * t * t
      + (-p0 + 3.0 * p1 - 3.0 * p2 + p3) * t * t * t
    );
    value.y = clamp(value.y, 0.0, 1.0);
    return value;
  }
  float seabedDepthAt(vec2 xz, int which) {
    vec2 coast = coastAt(xz, which);
    float offshore = length(xz) - coast.x;
    if (offshore <= 0.0) return 0.0;
    float shallow = (0.16 + 0.26 * (1.0 - coast.y))
      * pow(min(offshore, 28.0), 0.82);
    float deepening = smoothstep(16.0, 105.0, offshore) * 9.8;
    return min(14.0, shallow + deepening);
  }

  void main() {
    float depth = min(
      seabedDepthAt(vWorld.xz, 0),
      seabedDepthAt(vWorld.xz - vec2(0.0, uOtherOffsetZ), 1)
    );
    // Mar escuro para quem está fora (v9): da areia não se lê
    // o fundo como vidro — a cor fecha cedo com a profundidade
    // e o raso já nasce verde-azulado fundo, não piscina clara.
    vec3 shallow = vec3(0.05, 0.30, 0.42);
    vec3 mid = vec3(0.035, 0.25, 0.42);
    vec3 deep = vec3(0.025, 0.20, 0.40);
    vec3 col = mix(shallow, mid, smoothstep(0.25, 2.2, depth));
    col = mix(col, deep, smoothstep(2.0, 7.5, depth));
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
    // Transparência pela profundidade (v9): fora d'água a
    // superfície já nasce bem fechada — da praia só se insinua
    // o raso imediato, sem ler cardume/recife/fundo de longe.
    // Submerso a leitura continua: o alfa volta ao véu claro
    // de sempre e quem manda é a névoa da água.
    float alpha = mix(0.82, 0.995, smoothstep(0.0, 3.2, depth));
    alpha = mix(alpha, 0.5, uUnderwater * 0.85);
    gl_FragColor = vec4(col, alpha);
  }
`;

const CURTAIN_VERT = /* glsl */ `
  attribute float aRainPhase;
  varying vec2 vUv;
  varying float vIntensity;
  varying float vRadius;
  varying float vDistanceScale;
  varying float vRainPhase;
  void main() {
    vUv = uv;
    vIntensity = instanceColor.r;
    vRadius = instanceColor.g;
    vDistanceScale = instanceColor.b;
    vRainPhase = aRainPhase;
    vec4 wp = modelMatrix * instanceMatrix * vec4(position, 1.0);
    gl_Position = projectionMatrix * viewMatrix * wp;
  }
`;
const CURTAIN_FRAG = /* glsl */ `
  varying vec2 vUv;
  varying float vIntensity;
  varying float vRadius;
  varying float vDistanceScale;
  varying float vRainPhase;
  void main() {
    // Cortina de chuva sob a nuvem densa: fios verticais
    // descendo, borda do cilindro dissolvendo em cima/embaixo.
    // O espaçamento dos fios é em metros da circunferência real
    // da célula — cortina larga não vira grade fina, estreita
    // não vira véu liso; longe, o alfa afina com a distância.
    // A fase de queda vem integrada na CPU (aRainPhase) com a
    // velocidade de paralaxe da distância (rainParallaxSpeed):
    // cortina perto desce rápido, longe devagar, sem a fase
    // pular quando a distância muda.
    float circumference = 6.28318 * max(vRadius, 1.0);
    float streak = 0.55 + 0.45 * sin(vUv.x * circumference * 1.9
      + sin(vUv.x * 57.0) * 3.0);
    float fall = fract(vUv.y * 3.0 + vRainPhase
      + fract(vUv.x * 31.0));
    float body = smoothstep(0.0, 0.16, vUv.y)
      * (1.0 - smoothstep(0.82, 1.0, vUv.y));
    float alpha = vIntensity * vDistanceScale * body * streak
      * (0.045 + 0.085 * fall);
    if (alpha < 0.004) discard;
    gl_FragColor = vec4(0.72, 0.8, 0.9, alpha);
  }
`;

/**
 * Malha radial do oceano (v13): anéis densos perto do jogador
 * (a onda encosta no casco sem atravessar o convés por falta
 * de vértice) abrindo até o horizonte, sem grade quadrada.
 */
function oceanGeometry(): THREE.BufferGeometry {
  const sectors = 160;
  const rings = 54;
  const positions: number[] = [0, 0, 0];
  const indices: number[] = [];
  for (let ring = 1; ring <= rings; ring++) {
    const radius = 950 * Math.pow(ring / rings, 2.35);
    for (let sector = 0; sector < sectors; sector++) {
      const angle = (sector / sectors) * Math.PI * 2;
      positions.push(Math.cos(angle) * radius, 0, Math.sin(angle) * radius);
    }
  }
  const vertex = (ring: number, sector: number): number => (
    1 + (ring - 1) * sectors + ((sector % sectors) + sectors) % sectors
  );
  for (let sector = 0; sector < sectors; sector++) {
    indices.push(0, vertex(1, sector + 1), vertex(1, sector));
  }
  for (let ring = 1; ring < rings; ring++) {
    for (let sector = 0; sector < sectors; sector++) {
      const a = vertex(ring, sector);
      const b = vertex(ring, sector + 1);
      const c = vertex(ring + 1, sector);
      const d = vertex(ring + 1, sector + 1);
      indices.push(a, b, c, b, d, c);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
}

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
    transparent: true, opacity: 0, depthWrite: false,
    depthTest: true, fog: false,
  });
  const stars = new THREE.Points(starGeo, starMat);
  stars.name = 'estrelas';
  // Ordem do céu noturno: halo (0) → disco da lua (1, escreve
  // profundidade) → estrelas (1,5, testam profundidade) →
  // nuvens/oceano (2). Estrela a 1050 m atrás do disco a
  // 980 m falha no teste e não vaza pela parte escura; fora
  // do disco, o halo não escreve profundidade e ela aparece.
  stars.renderOrder = 1.5;
  group.add(stars);

  // Lua (v12): disco com manchas lunares desenhadas em canvas e
  // terminador da fase no shader — crescente/gibosa/cheia pelo
  // calendário reduzido, halo discreto atrás. O luar de verdade
  // entra na luz direcional no update (fase × altura).
  const moonCanvas = document.createElement('canvas');
  moonCanvas.width = 256;
  moonCanvas.height = 256;
  {
    const ctx = moonCanvas.getContext('2d')!;
    ctx.fillStyle = '#e8ecf2';
    ctx.beginPath();
    ctx.arc(128, 128, 126, 0, Math.PI * 2);
    ctx.fill();
    // Mares/manchas: círculos suaves determinísticos.
    const mrng = makeRng(CONFIG.seed ^ 0x100a);
    for (let i = 0; i < 46; i++) {
      const a = mrng() * Math.PI * 2;
      const r = Math.sqrt(mrng()) * 104;
      const x = 128 + Math.cos(a) * r;
      const y = 128 + Math.sin(a) * r;
      const rad = 7 + mrng() * 30;
      const grad = ctx.createRadialGradient(x, y, 0, x, y, rad);
      const dark = mrng() > 0.35;
      grad.addColorStop(0, dark ? 'rgba(148,158,176,0.55)' : 'rgba(245,248,252,0.5)');
      grad.addColorStop(1, 'rgba(148,158,176,0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(x, y, rad, 0, Math.PI * 2);
      ctx.fill();
    }
    // Crateras pequenas com borda clara.
    for (let i = 0; i < 60; i++) {
      const a = mrng() * Math.PI * 2;
      const r = Math.sqrt(mrng()) * 112;
      const x = 128 + Math.cos(a) * r;
      const y = 128 + Math.sin(a) * r;
      const rad = 2 + mrng() * 6;
      ctx.strokeStyle = 'rgba(120,130,150,0.5)';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.arc(x, y, rad, 0, Math.PI * 2);
      ctx.stroke();
    }
  }
  const moonTex = new THREE.CanvasTexture(moonCanvas);
  const moonMat = new THREE.ShaderMaterial({
    uniforms: {
      uTex: { value: moonTex },
      uPhase: { value: 0.5 },
      uOpacity: { value: 0 },
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }`,
    fragmentShader: /* glsl */ `
      uniform sampler2D uTex;
      uniform float uPhase;
      uniform float uOpacity;
      varying vec2 vUv;
      void main() {
        vec2 p = vUv * 2.0 - 1.0;
        float r2 = dot(p, p);
        if (r2 > 1.0) discard;
        // Terminador: a parte iluminada é a que olha para o sol.
        // Fase crescente ilumina a direita; minguante, a esquerda.
        float k = cos(uPhase * 6.2831853);
        float xb = (uPhase < 0.5 ? k : -k)
          * sqrt(max(0.0, 1.0 - p.y * p.y));
        float lit = uPhase < 0.5 ? step(xb, p.x) : step(p.x, xb);
        vec3 tex = texture2D(uTex, vUv).rgb;
        float limb = 0.82 + 0.18 * sqrt(max(0.0, 1.0 - r2));
        vec3 col = tex * limb * mix(0.06, 1.0, lit);
        float edge = smoothstep(1.0, 0.96, r2);
        float alpha = uOpacity * edge * mix(0.25, 1.0, lit);
        // Fragmento quase invisível (lua sumindo no crepúsculo/
        // nuvem) não escreve profundidade: sem buraco de
        // estrelas onde o disco já não se lê. O disco visível,
        // inclusive a parte escura, escreve e oclui a estrela.
        if (alpha < 0.02) discard;
        gl_FragColor = vec4(col, alpha);
      }`,
    transparent: true,
    // O corpo da lua é opaco para o que está atrás dele:
    // escreve profundidade mesmo com alfa baixo na parte
    // escura, e as estrelas (renderOrder 1,5) testam contra
    // ele. Halo (0) fica atrás/ao redor, sem cobrir o disco.
    depthWrite: true,
    depthTest: true,
    fog: false,
  });
  const moonDisc = new THREE.Mesh(new THREE.CircleGeometry(46, 40), moonMat);
  moonDisc.name = 'lua';
  moonDisc.renderOrder = 1;
  group.add(moonDisc);
  const haloCanvas = document.createElement('canvas');
  haloCanvas.width = 128;
  haloCanvas.height = 128;
  {
    const ctx = haloCanvas.getContext('2d')!;
    const grad = ctx.createRadialGradient(64, 64, 8, 64, 64, 64);
    grad.addColorStop(0, 'rgba(210,222,248,0.55)');
    grad.addColorStop(0.45, 'rgba(190,205,240,0.18)');
    grad.addColorStop(1, 'rgba(190,205,240,0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 128, 128);
  }
  const moonHaloMat = new THREE.SpriteMaterial({
    map: new THREE.CanvasTexture(haloCanvas),
    transparent: true, opacity: 0, depthWrite: false, fog: false,
  });
  const moonHalo = new THREE.Sprite(moonHaloMat);
  moonHalo.name = 'halo-lua';
  moonHalo.scale.setScalar(300);
  // Atrás do disco (1) e das estrelas (1,5), sem escrever
  // profundidade: brilha ao redor, nunca por cima da lua.
  moonHalo.renderOrder = 0;
  group.add(moonHalo);

  // Oceano.
  const oceanMat = new THREE.ShaderMaterial({
    vertexShader: OCEAN_VERT,
    fragmentShader: OCEAN_FRAG,
    uniforms: {
      uTime: { value: 0 }, uDaylight: { value: 1 },
      uShine: { value: 1 }, uUnderwater: { value: 0 },
      uWaveOffsetZ: { value: 0 },
      uWaveAmplitude: { value: 0.82 },
      uCoastA: {
        value: Array.from({ length: 12 }, () => new THREE.Vector2(76, 0.5)),
      },
      uCoastB: {
        value: Array.from({ length: 12 }, () => new THREE.Vector2(76, 0.5)),
      },
      uOtherOffsetZ: { value: -500 },
    },
    transparent: true,
    // DoubleSide: a superfície também é visível de baixo, ao mergulhar.
    side: THREE.DoubleSide,
    fog: false,
  });
  const ocean = new THREE.Mesh(oceanGeometry(), oceanMat);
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
    /** Pegada visual sem escala: centro do lóbulo + meia-largura. */
    footprintBase: number;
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
    let maxFootprint = 0;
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
      // Billboard do lóbulo tem ~3,45× o raio de largura: a
      // pegada que chove acompanha a nuvem que se vê.
      maxFootprint = Math.max(
        maxFootprint, Math.hypot(offset.x, offset.z) + radius * 1.55,
      );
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
      footprintBase: maxFootprint,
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
  // Fase de queda por cortina, integrada na CPU com a
  // velocidade de paralaxe da distância dela (ver update).
  const curtainPhase = new THREE.InstancedBufferAttribute(
    new Float32Array(CLOUD_COUNT), 1,
  );
  curtainPhase.setUsage(THREE.DynamicDrawUsage);
  curtainGeo.setAttribute('aRainPhase', curtainPhase);
  const curtainMat = new THREE.ShaderMaterial({
    vertexShader: CURTAIN_VERT,
    fragmentShader: CURTAIN_FRAG,
    uniforms: {},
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
  // Raio (v12): risco quebrado da nuvem densa ao chão, um
  // LineSegments pré-alocado (canal principal + ramificações)
  // e luz pontual do clarão — custo zero fora da elétrica.
  const BOLT_SEGMENTS = 42;
  const boltPositions = new Float32Array(BOLT_SEGMENTS * 2 * 3);
  const boltGeo = new THREE.BufferGeometry();
  boltGeo.setAttribute('position',
    new THREE.BufferAttribute(boltPositions, 3));
  boltGeo.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1200);
  const boltMat = new THREE.LineBasicMaterial({
    color: 0xeaf2ff, transparent: true, opacity: 0,
    blending: THREE.AdditiveBlending, depthWrite: false, fog: false,
  });
  const bolt = new THREE.LineSegments(boltGeo, boltMat);
  bolt.name = 'raio';
  bolt.frustumCulled = false;
  bolt.renderOrder = 9;
  bolt.visible = false;
  group.add(bolt);
  const flashLight = new THREE.PointLight(0xdfeaff, 0, 420, 1.1);
  flashLight.name = 'clarão-do-raio';
  group.add(flashLight);
  let lastElapsed = 0;
  const lightningQueue: LightningStrike[] = [];
  let strikeAt = -10;
  let nextStrikeAt = 2.5;
  let flashAmount = 0;
  let flashScale = 1;
  let boltOpacityScale = 1;
  const strikeRng = makeRng(CONFIG.seed ^ 0x9a10);
  const fireStrike = (focus: THREE.Vector3, nearFocus = false): boolean => {
    const cells = rainCellList.filter((cell) => cell.intensity > 0.22);
    if (cells.length === 0) return false;
    // Sorteio ponderado pela intensidade e pela distância real:
    // raio longe continua possível, mas a célula densa perto é
    // a que mais cai — sem teletransportar a tempestade.
    let cell = cells[0];
    if (nearFocus) {
      cell = [...cells].sort((a, b) =>
        Math.hypot(a.x - focus.x, a.z - focus.z)
        - Math.hypot(b.x - focus.x, b.z - focus.z))[0];
    } else {
      let totalWeight = 0;
      const weights = cells.map((candidate) => {
        const distance = Math.hypot(
          candidate.x - focus.x, candidate.z - focus.z,
        );
        const weight = candidate.intensity
          * (0.18 + lightningFlashScale(distance));
        totalWeight += weight;
        return weight;
      });
      let roll = strikeRng() * totalWeight;
      for (let i = 0; i < cells.length; i++) {
        roll -= weights[i];
        if (roll <= 0) { cell = cells[i]; break; }
      }
    }
    const angle = strikeRng() * Math.PI * 2;
    const radius = cell.radius * Math.sqrt(strikeRng()) * 0.75;
    const x = cell.x + Math.cos(angle) * radius;
    const z = cell.z + Math.sin(angle) * radius;
    const topY = cell.height;
    // Canal principal descendo em zigue-zague que converge.
    let px = x + (strikeRng() * 2 - 1) * 6;
    let pz = z + (strikeRng() * 2 - 1) * 6;
    let py = topY;
    const mainSegments = 26;
    for (let i = 0; i < mainSegments; i++) {
      const t = (i + 1) / mainSegments;
      const nx = x + (strikeRng() * 2 - 1) * 7 * (1 - t);
      const nz = z + (strikeRng() * 2 - 1) * 7 * (1 - t);
      const ny = topY * (1 - t);
      boltPositions.set([px, py, pz, nx, ny, nz], i * 6);
      px = nx; pz = nz; py = ny;
    }
    // Ramificações curtas saindo do canal.
    for (let i = mainSegments; i < BOLT_SEGMENTS; i++) {
      const t = 0.25 + strikeRng() * 0.55;
      const bx = x + (strikeRng() * 2 - 1) * 5;
      const bz = z + (strikeRng() * 2 - 1) * 5;
      const by = topY * (1 - t);
      boltPositions.set([
        bx, by, bz,
        bx + (strikeRng() * 2 - 1) * 14,
        by - 4 - strikeRng() * 9,
        bz + (strikeRng() * 2 - 1) * 14,
      ], i * 6);
    }
    (boltGeo.attributes.position as THREE.BufferAttribute).needsUpdate = true;
    flashLight.position.set(x, topY * 0.55, z);
    const strikeDistance = Math.hypot(x - focus.x, z - focus.z);
    flashScale = lightningFlashScale(strikeDistance);
    boltOpacityScale = 0.3 + 0.7 * Math.sqrt(flashScale);
    flashLight.distance = 170 + 260 * flashScale;
    strikeAt = lastElapsed;
    bolt.visible = true;
    lightningQueue.push({ x, z, height: topY });
    return true;
  };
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
  let waveAmplitude = 0.82;

  const update = (elapsed: number, focus: THREE.Vector3, hour: number, totalHours?: number) => {
    const rawDt = clamp(elapsed - lastElapsed, 0, 0.5);
    const dt = clamp(rawDt, 0, 0.05);
    lastElapsed = elapsed;
    oceanMat.uniforms.uTime.value = elapsed;
    skyMat.uniforms.uTime.value = elapsed;
    // Mar responde ao clima devagar (v13): vento/tempestade
    // levantam a onda que o casco amostra, sem salto de nível.
    const targetAmplitude = waveAmplitudeForWeather(
      weather?.wind ?? 0, weather?.rain ?? 0,
    );
    waveAmplitude += (targetAmplitude - waveAmplitude)
      * Math.min(1, dt * 0.35);
    oceanMat.uniforms.uWaveAmplitude.value = waveAmplitude;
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
    // Lua (v12): disco/fase/halo e luar de verdade — à noite a
    // luz direcional vem da lua, com força da fase e da altura;
    // lua nova ou abaixo do horizonte é noite escura mesmo.
    {
      const moon = moonState(totalHours ?? hour);
      const cloudDim = 1 - (weather?.cloudCover ?? 0) * 0.85;
      const moonVisible = moon.up
        ? clamp(1 - sunNow.daylight * 1.15, 0, 1) * cloudDim
        : 0;
      moonMat.uniforms.uPhase.value = moon.phase;
      moonMat.uniforms.uOpacity.value = moonVisible
        * (0.25 + moon.illumination * 0.75);
      moonHaloMat.opacity = moonVisible * moon.illumination * 0.5;
      const moonPos = new THREE.Vector3(
        focus.x + moon.dirX * 980,
        moon.dirY * 980,
        focus.z + moon.dirZ * 980,
      );
      moonDisc.position.copy(moonPos);
      moonDisc.lookAt(focus.x, focus.y, focus.z);
      moonDisc.visible = moonVisible > 0.01;
      moonHalo.position.copy(moonPos);
      moonHalo.visible = moonVisible > 0.01;
      if (sunNow.night) {
        sunDir.set(moon.dirX, Math.max(moon.dirY, 0.08), moon.dirZ).normalize();
        skyMat.uniforms.uSunDir.value.copy(sunDir);
        sun.intensity = (0.03 + moon.light * 0.42) * cloudDim;
        sun.color.setRGB(0.72, 0.8, 1.0);
      }
    }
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
    // Oceano preso a uma grade de 2 m: os vértices não nadam
    // pela onda quando o jogador anda (a fase é do mundo).
    ocean.position.set(
      Math.round(focus.x / 2) * 2, 0, Math.round(focus.z / 2) * 2,
    );

    // Vento: direção gira devagar (±0,5 rad em ~4 min) e a velocidade
    // oscila entre ~2,2 e ~4,2 m/s — deriva visível sem pressa.
    windAngle = weather?.windAngle
      ?? 0.7 + Math.sin(elapsed * (Math.PI * 2) / 240) * 0.5;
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
    curtains.visible = rainPotential > 0.02 && cloudAmount > 0.01;
    // Acúmulo carregado (regra do Thiago): a janela da frente
    // (6 h de jogo) sorteia deterministicamente quais
    // acúmulos chovem; chance pela variação da frente.
    const frontWindow = Math.floor(
      (totalHours ?? hour) / FRONT_WINDOW_HOURS,
    );
    const chargeChance = weather?.creativeForced
      ? 1 : rainChargeChance(weather?.stormKind ?? 'nenhuma');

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

      // Frente ancorada no cenário (Camada 6 · v2): a nuvem
      // NÃO é atraída para o jogador. Ela anda só com o vento
      // dela; quem decide se chove é a faixa da frente na
      // posição real da nuvem (rainFrontBandFactor). O campo
      // ao redor do jogador serve só para reciclar nuvem longe,
      // além da névoa — nunca para puxar chuva para a cabeça.
      const front = weather?.frontProgress ?? 0;
      // Criativo forçado (v8): faixa centrada e todo acúmulo
      // denso carregado — a chuva escolhida acontece de verdade,
      // ainda só sob as nuvens.
      const frontFactorFor = (x: number, z: number): number =>
        weather?.creativeForced
          ? 1 : rainFrontBandFactor(x, z, windAngle, front);

      // Dispersão: rajada forte derruba a coesão; calmaria deixa recompor.
      const shear = Math.max(0, Math.abs(gust) - 0.45) * cloud.speedFactor;
      cloud.cohesion = clamp(cloud.cohesion + dt * (0.006 - shear * 0.05), 0, 1);

      // Coordenadas no campo do vento em relação ao jogador:
      // reciclagem só além da névoa, em qualquer direção.
      let along = (cloud.pos.x - focus.x) * windDir.x
        + (cloud.pos.z - focus.z) * windDir.y;
      const lateral = -(cloud.pos.x - focus.x) * windDir.y
        + (cloud.pos.z - focus.z) * windDir.x;
      if (along > RECYCLE_ALONG || Math.abs(lateral) > FIELD_HALF_WIDTH + 260) {
        // Saiu do campo visível: renasce do lado de onde o
        // vento vem, também além da névoa. Nunca surge na vista.
        placeCloud(cloud, focus, -FIELD_RADIUS);
        along = -FIELD_RADIUS;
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

      // Escala do mundo × escala visual: a célula usa a escala
      // do mundo (respiração, nebulosidade, densidade, presença)
      // sem encolher porque o jogador está longe; formação/
      // dissipação da reciclagem só desvanece a intensidade.
      const breathe = 0.88 + 0.14 * Math.sin(
        elapsed * (Math.PI * 2) / cloud.growthPeriod + cloud.phase,
      );
      const form = smoothstep(-FIELD_RADIUS, -CONFIG.render.fogFar - 40, along);
      const dissipate = 1 - smoothstep(
        CONFIG.render.fogFar + 40, FIELD_RADIUS, along,
      );
      const recycleFade = Math.min(form, dissipate);
      const worldScale = cloud.baseScale * breathe
        * (0.55 + cloudiness * 0.62 + cloud.density * 0.3)
        * Math.max(0.12, presence);
      const s = worldScale * Math.max(0.05, recycleFade);

      // Coesão vira geometria: fundida = lóbulos juntos; dispersa = lóbulos
      // afastados, esticados ao longo do vento e separados em dois lados.
      const spread = lerp(1.65, 0.72, cloud.cohesion);
      const stretch = 1 + (1 - cloud.cohesion) * 0.85;
      const split = smoothstep(0.3, 0.05, cloud.cohesion) * 7; // metros por lado
      const cosYaw = Math.cos(cloud.yaw);
      const sinYaw = Math.sin(cloud.yaw);

      // Célula de chuva sob a nuvem de verdade: mesma posição,
      // raio da pegada visual atual, intensidade pela densidade
      // E pela faixa da frente onde ela está no cenário. A
      // cortina anda com ela, com o vento dela.
      const cell = rainCellList[cloudIndex];
      cell.x = cloud.pos.x;
      cell.z = cloud.pos.z;
      cell.radius = Math.max(6, cloud.footprintBase * worldScale
        * (0.8 + cloud.density * 0.22)
        * lerp(0.86, 1.08, cloud.cohesion));
      cell.height = baseHeight;
      // Intensidade lendo o acúmulo no lugar (regra do
      // Thiago): soma ponderada das nuvens densas vizinhas
      // (peso pelo alcance dos raios) e só chove se ESTE
      // acúmulo estiver carregado na janela da frente —
      // nebulosidade/acúmulo sozinhos não garantem chuva, em
      // nenhum tamanho: isolada carregada é fraca (0,24 do
      // potencial), poucas juntas fraca/média, muitas juntas
      // forte e a cortina fecha; não carregado, zero mesmo
      // nublado. 34 nuvens: varredura completa sem alocação,
      // só com frente ativa e nuvem densa.
      const denseOwn = smoothstep(0.52, 0.85, cloud.density) * presence;
      let accumulation = denseOwn;
      if (rainPotential > 0.02 && denseOwn > 0.01) {
        for (let other = 0; other < clouds.length; other++) {
          if (other === cloudIndex) continue;
          const neighbor = clouds[other];
          const neighborPresence = clamp(
            (cloudiness * 1.18 - neighbor.rank) / 0.24, 0, 1,
          ) * cloudAmount;
          const denseNeighbor = smoothstep(0.52, 0.85, neighbor.density)
            * neighborPresence
            * frontFactorFor(neighbor.pos.x, neighbor.pos.z);
          if (denseNeighbor <= 0.01) continue;
          const dist = Math.hypot(
            neighbor.pos.x - cloud.pos.x, neighbor.pos.z - cloud.pos.z,
          );
          accumulation += denseNeighbor * rainAccumulationWeight(
            dist, (cloud.radius + neighbor.radius) * 1.9,
          );
        }
      }
      const charged = rainChargeRoll(CONFIG.seed, cloudIndex, frontWindow)
        < chargeChance ? 1 : 0;
      cell.intensity = rainPotential
        * rainAccumulationIntensity(accumulation, cloudiness, charged)
        * frontFactorFor(cloud.pos.x, cloud.pos.z)
        * recycleFade;
      curtainPos.set(cell.x, 0, cell.z);
      curtainScale.set(
        cell.radius, Math.max(1, baseHeight), cell.radius,
      );
      curtainMatrix.compose(curtainPos, curtainQuat, curtainScale);
      curtains.setMatrixAt(cloudIndex, curtainMatrix);
      const focusDist = Math.hypot(cell.x - focus.x, cell.z - focus.z);
      curtainColor.setRGB(
        cell.intensity,
        cell.radius,
        rainCurtainAlphaScale(focusDist),
      );
      curtains.setColorAt(cloudIndex, curtainColor);
      // Paralaxe da cortina: fase integrada com a velocidade
      // da distância efetiva da parede (centro + raio), para
      // perto descer rápido e longe devagar sem pulo de fase.
      const phaseArray = curtainPhase.array as Float32Array;
      phaseArray[cloudIndex] = (phaseArray[cloudIndex]
        + dt * 0.55 * rainParallaxSpeed(
          Math.hypot(focusDist, cell.radius * 0.7),
        )) % 1;
      cloudIndex++;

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
    curtainPhase.needsUpdate = true;

    // Tempestade elétrica (v12): raio só dela, irregular —
    // clarão em pulsos curtos iluminando nuvem e ilha; o
    // trovão quem agenda é o main, atrasado pela distância.
    if (weather?.lightning && elapsed >= nextStrikeAt) {
      if (fireStrike(focus)) {
        nextStrikeAt = elapsed + 5 + strikeRng() * 13;
      } else {
        nextStrikeAt = elapsed + 1.5;
      }
    }
    const sinceStrike = elapsed - strikeAt;
    flashAmount = sinceStrike < 0.85
      ? Math.max(0, Math.exp(-sinceStrike * 6.5)
        * (0.72 + 0.28 * Math.sin(sinceStrike * 95)))
      : 0;
    bolt.visible = flashAmount > 0.04;
    // Risco e clarão proporcionais à distância real do raio:
    // longe é brilho na nuvem dele, perto clareia a ilha.
    boltMat.opacity = Math.min(1, flashAmount * 1.6) * boltOpacityScale;
    flashLight.intensity = flashAmount * 2600 * flashScale;
    flashAmount *= flashScale;
    if (flashAmount > 0.01) {
      hemi.intensity += flashAmount * 1.5;
      sun.intensity += flashAmount * 1.1;
      for (const key of ['uHorizon', 'uMid', 'uZenith'] as const) {
        const c = skyMat.uniforms[key].value as THREE.Color;
        c.lerp(new THREE.Color(0.85, 0.9, 1), flashAmount * 0.4);
      }
    }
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

  const shiftWorld = (dz: number): void => {
    for (const cloud of clouds) cloud.pos.z += dz;
    for (const cell of rainCellList) cell.z += dz;
    for (let i = 2; i < boltPositions.length; i += 3) {
      boltPositions[i] += dz;
    }
    boltGeo.attributes.position.needsUpdate = true;
    flashLight.position.z += dz;
    oceanMat.uniforms.uWaveOffsetZ.value -= dz;
  };

  const setCoasts = (
    active: ReadonlyArray<{ radius: number; sandiness: number }>,
    other: ReadonlyArray<{ radius: number; sandiness: number }>,
    otherOffsetZ: number,
  ): void => {
    const fill = (
      target: THREE.Vector2[],
      coast: ReadonlyArray<{ radius: number; sandiness: number }>,
    ): void => {
      for (let i = 0; i < 12; i++) {
        const control = coast[i % coast.length];
        target[i].set(control.radius, control.sandiness);
      }
    };
    fill(oceanMat.uniforms.uCoastA.value as THREE.Vector2[], active);
    fill(oceanMat.uniforms.uCoastB.value as THREE.Vector2[], other);
    oceanMat.uniforms.uOtherOffsetZ.value = otherOffsetZ;
  };

  return {
    group, sun, update, setUnderwater, shiftWorld, setCoasts,
    rainCells: () => rainCellList,
    rainAt: (x: number, z: number) => rainCoverageAt(rainCellList, x, z),
    setShadowSettings, setCloudAmount, setBillboardQuality,
    setStarBrightness, setOceanShine,
    setWeather,
    waveHeightAt: (x: number, z: number) => waveHeightAt(
      x, z, lastElapsed,
      oceanMat.uniforms.uWaveOffsetZ.value as number,
      waveAmplitude,
    ),
    waveAmplitude: () => waveAmplitude,
    drainLightning: () => lightningQueue.splice(0),
    strikeNow: (focus: THREE.Vector3) => fireStrike(focus, true),
  };
}
