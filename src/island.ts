import * as THREE from 'three';
import { CONFIG } from './config';
import {
  brushDensity, clearingFactor, coastMetrics, coastRadiusAtAngle,
  coastSandinessAtAngle, treeDensity, type Clearing,
} from './density';
import { ChunkedInstances } from './culling';
import { BillboardInstances } from './billboard';
import { cachedGrid, PointGrid } from './spatial';
import { mergeGeometries } from './geometry';
import { clamp, fbm, lerp, makeRng, smoothstep } from './noise';
import {
  looseBodyAt, stepLooseBody, type LooseBody, type LooseBodyOptions,
} from './support';
import {
  SEABED_MAX_DEPTH, seabedDepth, seabedFadeRange, seabedTileVisible,
} from './seabed';
import { ACTIVE_ISLAND, ACTIVE_PROFILE, VILLAGE_CENTER } from './world';
import { VILLAGE_TREE_OVERRIDES } from './world-layout';

/**
 * A ilha: altura analítica determinística sobre a costa assimétrica
 * de density.ts, malha facetada colorida por areia/rocha/altura/
 * inclinação e vegetação instanciada. `terrainHeight` é a fonte
 * única da verdade: malha, vegetação, recursos, animais e colisão
 * do jogador leem a mesma função.
 *
 * Relevo mais suave que o cone antigo (pedido do Thiago): a altura
 * nasce da distância real da linha d'água — praia larga sobe
 * devagar, costa rochosa sobe rápido — e mistura com um interior
 * de platôs, colinas deslocadas e ruído em duas escalas. Variação
 * natural de inclinação sem rampa uniforme: encosta suave na maior
 * parte, trechos pontuais mais inclinados nas colinas/escarpas.
 */
function gaussianHill(
  x: number, z: number, cx: number, cz: number, amplitude: number, sigma: number,
): number {
  const dx = x - cx;
  const dz = z - cz;
  return amplitude * Math.exp(-(dx * dx + dz * dz) / (2 * sigma * sigma));
}

/**
 * Máximo suave: Math.max entre perfil da costa e interior criava
 * uma quina onde os dois se cruzam — a subida mudava de repente,
 * como degrau. A mistura polinomial arredonda o encontro numa
 * faixa de ~`k` metros de altura, sem baixar o relevo.
 */
function smoothMax(a: number, b: number, k: number): number {
  const h = clamp(0.5 + (0.5 * (b - a)) / k, 0, 1);
  return lerp(a, b, h) + k * h * (1 - h);
}

export function terrainHeight(x: number, z: number): number {
  const coast = coastMetrics(x, z);
  const inland = coast.inland;
  const sandiness = coast.sandiness;

  if (inland < 0) {
    // Fundo do mar (v8): raso costeiro como sempre perto da
    // linha d'água e descida longa gradual afastando da costa,
    // até o fundo de verdade — a cor da água fecha com a
    // profundidade e o leito some nela antes de virar bloco.
    return -seabedDepth(-inland, sandiness);
  }

  // Perfil da costa pela distância da água: o que decide a faixa
  // de areia é a arenosidade do trecho, não só a altura. Os dois
  // perfis nascem em 0 na linha d'água — antes começavam em
  // 0,12/0,25 m e a praia tinha um degrau seco ao sair do mar.
  const sandyProfile = 1.72 * (1 - Math.exp(-inland / 21))
    + Math.max(0, inland - 20) * 0.035;
  const rockyProfile = 2.9 * (1 - Math.exp(-inland / 13))
    + Math.max(0, inland - 13) * 0.055;
  const coastProfile = lerp(rockyProfile, sandyProfile, sandiness);

  // Interior: base larga e baixa + colinas deslocadas assimétricas
  // (noroeste mais alto, nordeste com escarpa pontual, sul macio).
  // Colinas mais largas e baixas e ruído fino contido: a subida
  // varia de inclinação sem quebrar em degraus (pedido do Thiago
  // na v4 — a bancada quantizada de antes fazia platô e salto).
  // Ilha de 95 m (Camada 5 · v6): centros e larguras das colinas
  // acompanham a escala da costa (×0,79 da v5), altura preservada.
  let interior = 1.2 + 8.8 * Math.pow(Math.max(0, 1 - coast.normalizedRadius), 0.85);
  if (ACTIVE_ISLAND === 'vila') {
    // Relevo próprio da vila (v14): lóbulo alto a leste, crista
    // ao norte e oeste baixo — mesma altura geral, outra forma.
    interior += gaussianHill(x, z, 34, -18, 5.6, 30);
    interior += gaussianHill(x, z, 8, -46, 4.4, 26);
    interior += gaussianHill(x, z, -38, -28, 2.4, 24);
    interior += gaussianHill(x, z, -24, 8, 1.7, 22);
    interior += gaussianHill(x, z, 42, 28, 2.6, 20);
    interior += gaussianHill(x, z, -8, -8, 2.0, 28);
  } else {
    interior += gaussianHill(x, z, -28, -24, 5.2, 32);
    interior += gaussianHill(x, z, 28, -12, 3.6, 25);
    interior += gaussianHill(x, z, -6, 21, 2.3, 28);
    interior += gaussianHill(x, z, 34, -34, 3, 17);
    interior += gaussianHill(x, z, -42, 28, 2.5, 20);
    interior += gaussianHill(x, z, -50, -10, 2.8, 21);
    interior += gaussianHill(x, z, 44, 22, 2.2, 22);
    interior += gaussianHill(x, z, 6, -50, 2.6, 24);
    interior += gaussianHill(x, z, -18, 44, 1.9, 21);
  }
  interior += (fbm(x * 0.0099 + 7.3, z * 0.0099 - 2.1, CONFIG.seed) - 0.5) * 4.6;
  interior += (fbm(x * 0.03, z * 0.03, CONFIG.seed + 77, 3) - 0.5) * 0.35;

  const blend = smoothstep(10, 70, inland);
  let height = lerp(coastProfile, smoothMax(coastProfile, interior, 1.6), blend);

  // Nascimento jogável: praia do spawn assentada e quase plana,
  // sem apagar a subida suave para a mata à frente.
  const spawn = CONFIG.player.spawn;
  const spawnDist = Math.hypot(x - spawn.x, z - spawn.z);
  const spawnBlend = (1 - smoothstep(6, 17, spawnDist)) * 0.72;
  height = lerp(height, ACTIVE_ISLAND === 'vila' ? 2.05 : 0.78, spawnBlend);
  if (ACTIVE_ISLAND === 'vila') {
    // Terraço da vila: chão assentado para praça, casas e o
    // caminho do porto, voltando suave ao relevo natural.
    const villageDist = Math.hypot(
      x - VILLAGE_CENTER.x, z - VILLAGE_CENTER.z,
    );
    const terrace = (1 - smoothstep(30, 46, villageDist)) * 0.86;
    const terraceHeight = 2.35 + Math.max(0, 34 - z) * 0.012;
    height = lerp(height, terraceHeight, terrace);
    const pathBlend = (1 - smoothstep(3.5, 9, Math.abs(x)))
      * smoothstep(46, 58, z) * (1 - smoothstep(76, 84, z)) * 0.8;
    height = lerp(height, lerp(2.2, 0.55, smoothstep(56, 82, z)), pathBlend);
  }
  return height;
}

/** Inclinação aproximada (0 = plano, cresce com a rampa). */
export function terrainSlope(x: number, z: number): number {
  const e = 1.4;
  const dx = terrainHeight(x + e, z) - terrainHeight(x - e, z);
  const dz = terrainHeight(x, z + e) - terrainHeight(x, z - e);
  return Math.hypot(dx, dz) / (2 * e);
}

/** Solo original tinha textura de grama aqui? (rebrota só aí). */
export function grassyAt(x: number, z: number): boolean {
  const h = terrainHeight(x, z);
  if (h < 1.15) return false;
  const coast = coastMetrics(x, z);
  if (coast.sandiness > 0.18 && coast.inland < coast.sandWidth + 1) return false;
  if (terrainSlope(x, z) > 0.5) return false;
  return true;
}

/** Normal do terreno em (x,z), da mesma altura analítica da malha. */
export function terrainNormal(x: number, z: number): THREE.Vector3 {
  const e = 0.9;
  const dx = terrainHeight(x + e, z) - terrainHeight(x - e, z);
  const dz = terrainHeight(x, z + e) - terrainHeight(x, z - e);
  return new THREE.Vector3(-dx / (2 * e), 1, -dz / (2 * e)).normalize();
}

const UP = new THREE.Vector3(0, 1, 0);

/**
 * Orientação assentada no solo: gira o eixo Y local para a normal
 * do terreno (arbusto/mato respeitando a encosta — pedido do
 * Thiago), misturada com a vertical por `amount` (1 = colado na
 * encosta, 0 = em pé) e depois o giro próprio `yaw`. Árvore não
 * usa: tronco cresce para cima mesmo na rampa.
 */
export function groundAlignQuaternion(
  x: number,
  z: number,
  amount: number,
  yaw = 0,
): THREE.Quaternion {
  // Base ortonormal de verdade: Y na normal misturada, Z (frente)
  // no rumo projetado no plano do solo. Compor inclinação × giro
  // nessa ordem torcia o rumo em encosta diagonal.
  const up = UP.clone().lerp(terrainNormal(x, z), clamp(amount, 0, 1)).normalize();
  const forward = new THREE.Vector3(Math.sin(yaw), 0, Math.cos(yaw));
  const right = new THREE.Vector3().crossVectors(up, forward).normalize();
  const tangentForward = new THREE.Vector3().crossVectors(right, up).normalize();
  const matrix = new THREE.Matrix4().makeBasis(right, up, tangentForward);
  return new THREE.Quaternion().setFromRotationMatrix(matrix);
}

const PALETTE = {
  deepSand: new THREE.Color(0xc9b083),
  wetSand: new THREE.Color(0xd8bd88),
  sand: new THREE.Color(0xe8d29a),
  grassLow: new THREE.Color(0x6fae4e),
  grassHigh: new THREE.Color(0x4c8a3d),
  dryGrass: new THREE.Color(0x9aa854),
  rock: new THREE.Color(0x8d8578),
  wetRock: new THREE.Color(0x655e55),
  peak: new THREE.Color(0xa79c8c),
  // Leito fundo: verde-azulado escuro, a cor que a água já tem
  // quando o fundo deixa de se ler (v8).
  deepSeabed: new THREE.Color(0x1d4a52),
};

/** Variação contínua do solo: mesmo ponto, mesma cor, sem sorteio por face. */
export function terrainVariationAt(x: number, z: number): number {
  return clamp(fbm(x * 0.028 + 31.7, z * 0.028 - 18.4, CONFIG.seed ^ 0x51ab, 3), 0, 1);
}

function terrainColor(
  x: number, z: number, h: number, slope: number, variation: number,
): THREE.Color {
  const coast = coastMetrics(x, z);
  const c = new THREE.Color();

  // Base por altura com faixas sobrepostas (v22): grama, areia,
  // terra seca e pico se misturam por smoothstep; nenhum limiar
  // troca a textura de uma face para a vizinha.
  const sandBase = PALETTE.deepSand.clone()
    .lerp(PALETTE.sand, smoothstep(-2.5, 1.4, h));
  const grassBase = PALETTE.grassLow.clone()
    .lerp(PALETTE.grassHigh, smoothstep(1.2, 9, h))
    .lerp(PALETTE.dryGrass, variation * 0.30);
  c.copy(sandBase).lerp(grassBase, smoothstep(0.35, 2.35, h));
  c.lerp(PALETTE.dryGrass, smoothstep(10.5, 15.5, h) * 0.42);
  c.lerp(PALETTE.peak, smoothstep(14, 17.5, h) * 0.50);

  // Faixa de areia de verdade: só onde a costa é arenosa, pela
  // largura do trecho (até ~16 m), com borda irregular contínua
  // e mistura larga. Praia larga continua areia mesmo subindo.
  const sandEdge = coast.sandWidth + (variation - 0.5) * 6;
  const sandAmount = coast.sandiness > 0.05
    ? (1 - smoothstep(sandEdge - 7, sandEdge + 7, coast.inland))
      * smoothstep(-3.4, -0.2, h)
      * smoothstep(0.05, 0.42, coast.sandiness)
    : 0;
  if (sandAmount > 0) {
    const sandColor = PALETTE.wetSand.clone()
      .lerp(PALETTE.sand, smoothstep(0.05, 1.15, h));
    c.lerp(sandColor, clamp(sandAmount, 0, 1));
  }

  // Costa rochosa sem areia: pedra molhada na linha d'água e
  // pedra seca subindo, até a mata tomar o interior — também
  // em faixa larga, sem degrau grama→pedra.
  const rockyAmount = (1 - coast.sandiness)
    * (1 - smoothstep(7, 28, coast.inland))
    * smoothstep(-3.6, -0.2, h);
  if (rockyAmount > 0) {
    const rockColor = PALETTE.wetRock.clone()
      .lerp(PALETTE.rock, smoothstep(0.1, 2.8, h));
    c.lerp(rockColor, clamp(rockyAmount, 0, 1) * 0.90);
  }

  // Rampas fortes viram pedra/terra exposta, independente da
  // altura. Transição larga para a cor não desenhar degrau.
  c.lerp(PALETTE.rock, smoothstep(0.27, 0.98, slope) * 0.80);
  // Profundidade fecha a cor do leito (v8): raso continua areia/
  // pedra legível, fundo vira o verde-azulado da água funda —
  // sem faixa dura entre um e outro.
  if (h < -1.6) {
    c.lerp(PALETTE.deepSeabed, smoothstep(-1.6, -9.5, h) * 0.86);
  }
  // Variação contínua e sutil: o facetado vem da normal da
  // face, não de um sorteio de cor que quebra a transição.
  const shade = 0.982 + variation * 0.036;
  c.multiplyScalar(shade);
  return c;
}

/** Cor contínua do terreno num ponto (malha e casca leem a mesma). */
export function terrainColorAt(x: number, z: number): THREE.Color {
  return terrainColor(
    x, z, terrainHeight(x, z), terrainSlope(x, z), terrainVariationAt(x, z),
  );
}

/**
 * Material do leito (v8): mesma luz/cor do terreno, com
 * desvanecimento por distância e profundidade no fragmento.
 * Fora d'água o fundo longe/fundo vira a cor da água funda
 * (quem cobre é a superfície, sem bloco de LOD aparecendo);
 * submerso o alfa some dentro da névoa da água, sem nascimento
 * percebido. O bloco inteiro fora do raio nem entra no desenho
 * (updateTerrainLod) — o shader só suaviza a fronteira.
 */
const seabedUniforms = {
  uSeabedCamera: { value: new THREE.Vector3(0, 2, 0) },
  uSeabedAmount: { value: 0 },
  uSeabedFadeNear: { value: 36 },
  uSeabedFadeFar: { value: 62 },
};

/** Vista atual para o desvanecimento do leito (todo quadro). */
export function setSeabedView(
  cameraPos: { x: number; y: number; z: number },
  amount: number,
): void {
  seabedUniforms.uSeabedCamera.value.set(cameraPos.x, cameraPos.y, cameraPos.z);
  seabedUniforms.uSeabedAmount.value = clamp(amount, 0, 1);
  const range = seabedFadeRange(amount);
  seabedUniforms.uSeabedFadeNear.value = range.near;
  seabedUniforms.uSeabedFadeFar.value = range.far;
}

function makeSeabedMaterial(): THREE.MeshStandardMaterial {
  const material = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 1,
    transparent: true,
    // Sem escrever profundidade: fragmento desvanecido não pode
    // recortar peixe/objeto atrás dele nem desenhar a saia do
    // bloco LOD como laje sob a superfície.
    depthWrite: false,
  });
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uSeabedCamera = seabedUniforms.uSeabedCamera;
    shader.uniforms.uSeabedAmount = seabedUniforms.uSeabedAmount;
    shader.uniforms.uSeabedFadeNear = seabedUniforms.uSeabedFadeNear;
    shader.uniforms.uSeabedFadeFar = seabedUniforms.uSeabedFadeFar;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>
        varying vec3 vSeabedWorld;`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        vSeabedWorld = (modelMatrix * vec4(position, 1.0)).xyz;`);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>
        uniform vec3 uSeabedCamera;
        uniform float uSeabedAmount;
        uniform float uSeabedFadeNear;
        uniform float uSeabedFadeFar;
        varying vec3 vSeabedWorld;`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        float seabedDist = distance(uSeabedCamera, vSeabedWorld);
        float seabedDistFade = 1.0
          - smoothstep(uSeabedFadeNear, uSeabedFadeFar, seabedDist);
        // Fora d'água: só raso se lê. Dentro: leito muito abaixo
        // da câmera some na água turva até descer perto dele.
        float seabedDepthAbove = smoothstep(-2.6, -1.4, vSeabedWorld.y);
        float seabedDepthUnder = 1.0 - smoothstep(
          13.0, 20.0, uSeabedCamera.y - vSeabedWorld.y);
        float seabedDepthFade = mix(
          seabedDepthAbove, seabedDepthUnder, uSeabedAmount);
        float seabedFade = seabedDistFade * seabedDepthFade;
        // A cor fecha para a água funda antes do alfa sumir:
        // fronteira é transição de cor, nunca borda de bloco.
        diffuseColor.rgb = mix(
          mix(vec3(0.035, 0.20, 0.30), vec3(0.05, 0.34, 0.44),
            uSeabedAmount),
          diffuseColor.rgb,
          clamp(seabedFade * 1.35, 0.0, 1.0));
        diffuseColor.a *= seabedFade;
        if (diffuseColor.a < 0.004) discard;`);
  };
  material.customProgramCacheKey = () => 'fundo-do-mar-proximidade-v9';
  return material;
}

/**
 * Material do terreno longe (v6): o contraste amansa com a
 * distância — cor dessatura e clareia de leve rumo ao tom
 * médio da ilha, por cima da névoa do clima. Longe, nenhum
 * pedaço se lê como bloco de cor própria; a transição
 * detalhado→simplificado é de leitura, não de grade.
 */
function makeTerrainLodMaterial(): THREE.MeshStandardMaterial {
  const material = new THREE.MeshStandardMaterial({
    vertexColors: true, roughness: 1,
    // Fita de costura fina vale dos dois lados sem duplicar
    // triângulo (v6).
    side: THREE.DoubleSide,
  });
  material.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>
        varying vec3 vLodWorld;`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        vLodWorld = (modelMatrix * vec4(position, 1.0)).xyz;`);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>
        varying vec3 vLodWorld;`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        float lodDist = distance(cameraPosition, vLodWorld);
        float lodSoft = smoothstep(70.0, 190.0, lodDist);
        float lodGray = dot(diffuseColor.rgb, vec3(0.299, 0.587, 0.114));
        vec3 lodMean = vec3(lodGray) * vec3(0.90, 1.06, 0.84);
        diffuseColor.rgb = mix(
          diffuseColor.rgb, lodMean, lodSoft * 0.22);`);
  };
  material.customProgramCacheKey = () => 'terreno-lod-suave-v6';
  return material;
}

/**
 * Terreno em pedaços por região (12×12 na triplicada; passo igual no dobro): a mesma malha facetada de sempre,
 * só partida por região para o corte pelo enquadramento descartar
 * o que está atrás da câmera — eram 72 mil triângulos desenhados
 * olhando para qualquer lado. Altura, cor e deformação idênticas.
 */
export function buildTerrain(): THREE.Group {
  const steps = buildTerrainSteps();
  let step = steps.next();
  while (!step.done) step = steps.next();
  return step.value;
}

/**
 * Terreno em fatias (v16): a ilha de destino pré-monta em
 * segundo plano durante a travessia, um pedaço por quadro,
 * sem travar o quadro de quem navega. O grupo nasce primeiro
 * e vai enchendo deslocado além da névoa.
 */
export function* buildTerrainSteps(
  group: THREE.Group = new THREE.Group(),
): Generator<void, THREE.Group> {
  const { terrainSize, terrainSegments } = CONFIG.island;
  const geo = new THREE.PlaneGeometry(terrainSize, terrainSize, terrainSegments, terrainSegments);
  geo.rotateX(-Math.PI / 2);

  const pos = geo.attributes.position as THREE.BufferAttribute;
  const indexedColors = new Float32Array(pos.count * 3);
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const z = pos.getZ(i);
    const y = terrainHeight(x, z);
    pos.setY(i, y);
    // Cor por VÉRTICE contínuo (v22): a GPU interpola grama→areia,
    // grama→terra/pedra e reverdecimento entre vértices; a normal
    // de face continua facetada. Antes cada triângulo tinha uma
    // cor sorteada e a transição virava degrau quadrado.
    const color = terrainColor(
      x, z, y, terrainSlope(x, z), terrainVariationAt(x, z),
    );
    indexedColors[i * 3] = color.r;
    indexedColors[i * 3 + 1] = color.g;
    indexedColors[i * 3 + 2] = color.b;
    if (i % 768 === 767) yield;
  }
  geo.setAttribute('color', new THREE.BufferAttribute(indexedColors, 3));

  // Malha não-indexada: cada triângulo com normal própria
  // (facetado), mas as cópias do mesmo vértice carregam a mesma
  // cor contínua — sem costura de cor entre faces.
  const flat = geo.toNonIndexed();
  geo.dispose();
  const fpos = flat.attributes.position as THREE.BufferAttribute;
  const colors = (flat.attributes.color as THREE.BufferAttribute).array as Float32Array;
  flat.computeVertexNormals();

  // Sem flatShading no material (v18): fora da terra mexida, a
  // normal de face guardada em cada cópia mantém o facetado da
  // ilha; no monte/buraco, a deformação escreve normal suave por
  // vértice e a luz interpola entre vértices, sem linha dura.
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1 });
  const lodMat = makeTerrainLodMaterial();
  const seabedMat = makeSeabedMaterial();
  group.name = 'terreno';
  yield;
  const TILES = 24;
  const tileSize = terrainSize / TILES;
  const normals = flat.attributes.normal as THREE.BufferAttribute;
  // Partição em passada única (v25): cada triângulo vai direto
  // ao seu pedaço pelo centro — antes cada um dos 144 pedaços
  // varria a malha inteira (dezenas de milhões de testes).
  // Terra e leito em baldes separados por pedaço (v8): triângulo
  // todo abaixo de −0,35 m é fundo do mar e só desenha por
  // proximidade; triângulo que cruza a linha d'água fica na
  // terra, então a praia nunca abre buraco na fronteira.
  const buckets = Array.from({ length: TILES * TILES }, () => ({
    pos: [] as number[], col: [] as number[], nor: [] as number[],
    seaPos: [] as number[], seaCol: [] as number[], seaNor: [] as number[],
    seaMaxY: -Infinity,
  }));
  const posArrAll = fpos.array as Float32Array;
  const norArrAll = normals.array as Float32Array;
  for (let f = 0; f < fpos.count; f += 3) {
    const cx = (posArrAll[f * 3] + posArrAll[(f + 1) * 3]
      + posArrAll[(f + 2) * 3]) / 3;
    const cz = (posArrAll[f * 3 + 2] + posArrAll[(f + 1) * 3 + 2]
      + posArrAll[(f + 2) * 3 + 2]) / 3;
    const tx = Math.min(TILES - 1, Math.max(0,
      Math.floor((cx + terrainSize / 2) / tileSize)));
    const tz = Math.min(TILES - 1, Math.max(0,
      Math.floor((cz + terrainSize / 2) / tileSize)));
    const bucket = buckets[tx * TILES + tz];
    const y0 = posArrAll[f * 3 + 1];
    const y1 = posArrAll[(f + 1) * 3 + 1];
    const y2 = posArrAll[(f + 2) * 3 + 1];
    const isSeabed = y0 < -0.35 && y1 < -0.35 && y2 < -0.35;
    if (isSeabed) {
      bucket.seaMaxY = Math.max(bucket.seaMaxY, y0, y1, y2);
    }
    for (let v = 0; v < 3; v++) {
      const i = (f + v) * 3;
      const targetPos = isSeabed ? bucket.seaPos : bucket.pos;
      const targetCol = isSeabed ? bucket.seaCol : bucket.col;
      const targetNor = isSeabed ? bucket.seaNor : bucket.nor;
      targetPos.push(posArrAll[i], posArrAll[i + 1], posArrAll[i + 2]);
      targetCol.push(colors[i], colors[i + 1], colors[i + 2]);
      targetNor.push(norArrAll[i], norArrAll[i + 1], norArrAll[i + 2]);
    }
    if (f % 3072 === 3069) yield;
  }
  for (let tx = 0; tx < TILES; tx++) {
    for (let tz = 0; tz < TILES; tz++) {
      const bucket = buckets[tx * TILES + tz];
      if (bucket.pos.length === 0 && bucket.seaPos.length === 0) continue;
      const minX = -terrainSize / 2 + tx * tileSize;
      const minZ = -terrainSize / 2 + tz * tileSize;
      const tileBounds = {
        minX: minX - 2, maxX: minX + tileSize + 2,
        minZ: minZ - 2, maxZ: minZ + tileSize + 2,
      };
      const tileCenter = {
        x: minX + tileSize / 2, z: minZ + tileSize / 2,
      };
      const makeTileMesh = (
        posArr: number[], colArr: number[], norArr: number[],
        material: THREE.Material, name: string,
      ): THREE.Mesh => {
        const tileGeo = new THREE.BufferGeometry();
        tileGeo.setAttribute('position',
          new THREE.Float32BufferAttribute(posArr, 3));
        tileGeo.setAttribute('color',
          new THREE.Float32BufferAttribute(colArr, 3));
        tileGeo.setAttribute('normal',
          new THREE.Float32BufferAttribute(norArr, 3));
        tileGeo.computeBoundingSphere();
        const tileMesh = new THREE.Mesh(tileGeo, material);
        tileMesh.receiveShadow = true;
        tileMesh.name = name;
        tileMesh.matrixAutoUpdate = false;
        tileMesh.updateMatrix();
        tileMesh.userData.tileBounds = tileBounds;
        tileMesh.userData.tileCenter = tileCenter;
        return tileMesh;
      };
      // Pedaço só de mar ainda precisa de um dono para o LOD e
      // para o leito: malha de terra vazia não entra; quem manda
      // no pedaço é o leito detalhado.
      const mesh = bucket.pos.length > 0
        ? makeTileMesh(bucket.pos, bucket.col, bucket.nor, mat, 'terreno')
        : makeTileMesh([], [], [], mat, 'terreno');
      mesh.visible = bucket.pos.length > 0;
      group.add(mesh);
      let seabedMesh: THREE.Mesh | null = null;
      if (bucket.seaPos.length > 0) {
        seabedMesh = makeTileMesh(
          bucket.seaPos, bucket.seaCol, bucket.seaNor,
          seabedMat, 'fundo-mar',
        );
        // Nasce escondido: updateTerrainLod liga só o leito por
        // proximidade já no primeiro quadro.
        seabedMesh.visible = false;
        seabedMesh.renderOrder = 1;
        seabedMesh.userData.ownerTile = mesh;
        group.add(seabedMesh);
      }
      mesh.userData.seabedMesh = seabedMesh;
      mesh.userData.seabedMaxY = bucket.seaMaxY;
      mesh.userData.seabedTriangles = bucket.seaPos.length / 9;
      // LOD do terreno (Camada 5 · v5): cada pedaço ganha uma
      // versão simplificada (passo dobrado, metade dos
      // triângulos, saia na borda escondendo a junta com o
      // vizinho detalhado). Longe ela desenha; perto, a malha
      // de sempre. Pedaço com terra mexida nunca simplifica —
      // buraco, monte e casca ficam intactos.
      const lod = buildTerrainLodTile(minX, minZ, tileSize, lodMat, seabedMat);
      lod.userData.tileCenter = mesh.userData.tileCenter;
      mesh.userData.lodMesh = lod;
      mesh.userData.seabedLodMesh = lod.userData.seabedMesh ?? null;
      mesh.userData.seabedLodTriangles =
        lod.userData.seabedTriangles ?? 0;
      group.add(lod);
      if ((tx * TILES + tz) % 8 === 7) yield;
    }
  }
  flat.dispose();
  return group;
}

/**
 * Pedaço simplificado do terreno (v6 refeito): mesma altura
 * analítica, grade fechando o pedaço INTEIRO (antes o passo
 * não dividia o pedaço e sobrava uma faixa descoberta de
 * ~1,1 m entre pedaços), normal SUAVE analítica por vértice
 * (antes normal de face em triângulo grande = faceta/bloco
 * legível de longe) e cor amansada rumo à média. A costura
 * com o vizinho detalhado é uma fita só da diferença de
 * altura entre a borda grossa e a fina — antes era uma saia
 * vertical de 2,5 m em volta de cada pedaço, desenhando a
 * grade de blocos na ilha inteira vista de longe.
 * Terra e leito separados como no detalhado (v8).
 */
function buildTerrainLodTile(
  minX: number, minZ: number, tileSize: number,
  mat: THREE.Material,
  seabedMat: THREE.Material,
): THREE.Group {
  const div = 4;
  const step = tileSize / div;
  interface LodPoint {
    x: number; y: number; z: number;
    c: THREE.Color; n: THREE.Vector3;
    slope: number; variation: number;
  }
  const land = { pos: [] as number[], col: [] as number[], nor: [] as number[] };
  const sea = { pos: [] as number[], col: [] as number[], nor: [] as number[] };
  const pointAt = (x: number, z: number): LodPoint => {
    const y = terrainHeight(x, z);
    // Cor amansada: variação e inclinação puxadas para a média,
    // para o pedaço longe não virar mancha de cor própria.
    const variation = lerp(terrainVariationAt(x, z), 0.5, 0.55);
    // Inclinação e normal suave das MESMAS quatro amostras:
    // metade do custo de amostrar cada uma por sua conta.
    const e = 1.2;
    const dx = terrainHeight(x + e, z) - terrainHeight(x - e, z);
    const dz = terrainHeight(x, z + e) - terrainHeight(x, z - e);
    const slope = (Math.hypot(dx, dz) / (2 * e)) * 0.85;
    const n = new THREE.Vector3(
      -dx / (2 * e), 1, -dz / (2 * e),
    ).normalize();
    const c = terrainColor(x, z, y, slope, variation);
    return { x, y, z, c, n, slope, variation };
  };
  const grid: LodPoint[][] = [];
  for (let iz = 0; iz <= div; iz++) {
    const row: LodPoint[] = [];
    for (let ix = 0; ix <= div; ix++) {
      row.push(pointAt(minX + ix * step, minZ + iz * step));
    }
    grid.push(row);
  }
  const push = (
    target: typeof land, pt: LodPoint, yOverride?: number,
  ): void => {
    target.pos.push(pt.x, yOverride ?? pt.y, pt.z);
    target.col.push(pt.c.r, pt.c.g, pt.c.b);
    target.nor.push(pt.n.x, pt.n.y, pt.n.z);
  };
  const isSea = (pts: LodPoint[]): boolean =>
    pts.every((pt) => pt.y < -0.35);
  for (let iz = 0; iz < div; iz++) {
    for (let ix = 0; ix < div; ix++) {
      const a = grid[iz][ix];
      const b = grid[iz + 1][ix];
      const c = grid[iz][ix + 1];
      const d = grid[iz + 1][ix + 1];
      const target = isSea([a, b, c, d]) ? sea : land;
      push(target, a); push(target, b); push(target, c);
      push(target, b); push(target, d); push(target, c);
    }
  }
  // Fita de costura: entre a borda grossa deste pedaço e a
  // borda fina do vizinho detalhado, só a diferença de altura
  // — nunca parede. Subdivide cada trecho grosso e liga o
  // ponto fino (altura real) ao mesmo x/z na altura grossa.
  const finePerCoarse = 2;
  const ribbon = (from: LodPoint, to: LodPoint): void => {
    for (let i = 0; i < finePerCoarse; i++) {
      const t0 = i / finePerCoarse;
      const t1 = (i + 1) / finePerCoarse;
      // Ponto fino barato: só a altura real; cor/normal vêm
      // interpoladas da borda grossa (a fita é costura, não
      // superfície) — sem isso a pré-montagem da ilha de
      // destino pesava na travessia.
      const fineAt = (t: number): LodPoint => {
        const x = lerp(from.x, to.x, t);
        const z = lerp(from.z, to.z, t);
        const y = terrainHeight(x, z);
        const slope = lerp(from.slope, to.slope, t);
        const variation = lerp(from.variation, to.variation, t);
        return {
          x, y, z,
          c: terrainColor(x, z, y, slope, variation),
          n: from.n.clone().lerp(to.n, t).normalize(),
          slope, variation,
        };
      };
      const fine0 = fineAt(t0);
      const fine1 = fineAt(t1);
      const coarseY0 = lerp(from.y, to.y, t0);
      const coarseY1 = lerp(from.y, to.y, t1);
      if (Math.abs(fine0.y - coarseY0) < 0.015
        && Math.abs(fine1.y - coarseY1) < 0.015) continue;
      const target = isSea([fine0, fine1]) ? sea : land;
      // Material de dois lados: a fita fina vale dos dois
      // lados da costura com dois triângulos só.
      push(target, fine0); push(target, fine1);
      push(target, fine0, coarseY0);
      push(target, fine1); push(target, fine1, coarseY1);
      push(target, fine0, coarseY0);
    }
  };
  for (let i = 0; i < div; i++) {
    ribbon(grid[0][i], grid[0][i + 1]);
    ribbon(grid[div][i + 1], grid[div][i]);
    ribbon(grid[i + 1][0], grid[i][0]);
    ribbon(grid[i][div], grid[i + 1][div]);
  }
  const group = new THREE.Group();
  group.name = 'terreno-lod';
  group.visible = false;
  const makeLodMesh = (
    data: typeof land, material: THREE.Material, name: string,
  ): THREE.Mesh | null => {
    if (data.pos.length === 0) return null;
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position',
      new THREE.Float32BufferAttribute(data.pos, 3));
    geo.setAttribute('color',
      new THREE.Float32BufferAttribute(data.col, 3));
    geo.setAttribute('normal',
      new THREE.Float32BufferAttribute(data.nor, 3));
    geo.computeBoundingSphere();
    const mesh = new THREE.Mesh(geo, material);
    mesh.receiveShadow = true;
    mesh.name = name;
    mesh.visible = false;
    mesh.matrixAutoUpdate = false;
    mesh.updateMatrix();
    group.add(mesh);
    return mesh;
  };
  const landMesh = makeLodMesh(land, mat, 'terreno-lod');
  if (landMesh) landMesh.visible = true;
  const seabedMesh = makeLodMesh(sea, seabedMat, 'fundo-mar-lod');
  if (seabedMesh) seabedMesh.renderOrder = 1;
  group.userData.seabedMesh = seabedMesh;
  group.userData.seabedTriangles = sea.pos.length / 9;
  return group;
}

/**
 * Troca detalhe/simplificado por distância, com histerese
 * (perto < 72 m detalhado, longe > 88 m simplificado) para não
 * cintilar andando na fronteira. O leito (v8) obedece à
 * proximidade própria: fora d'água só raso perto do jogador,
 * dentro d'água raio ao redor desvanecendo na água turva —
 * bloco de fundo longe/fundo nem entra no desenho.
 * Chamado a 4 Hz pelo main, junto do clima — custo fora do
 * caminho do quadro. Retorna quantos pedaços estão
 * simplificados e guarda as estatísticas do leito no grupo.
 */
export function updateTerrainLod(
  terrain: THREE.Object3D,
  focus: { x: number; y?: number; z: number },
  seabedAmount = 0,
): number {
  let low = 0;
  let seabedTiles = 0;
  let seabedVisibleTiles = 0;
  let seabedTriangles = 0;
  let seabedVisibleTriangles = 0;
  const cameraY = focus.y ?? 2;
  for (const child of terrain.children) {
    if (child.name !== 'terreno') continue;
    const center = child.userData.tileCenter as
      { x: number; z: number } | undefined;
    const lod = child.userData.lodMesh as THREE.Object3D | undefined;
    if (!center || !lod) continue;
    const dist = Math.hypot(center.x - focus.x, center.z - focus.z);
    const wasLow = child.userData.lodLow === true;
    const isLow = !child.userData.earthMoved
      && (wasLow ? dist > 72 : dist > 88);
    child.userData.lodLow = isLow;
    // Pedaço só de mar tem terra vazia: continua escondida.
    const landGeo = (child as THREE.Mesh).geometry as
      THREE.BufferGeometry | undefined;
    child.visible = !isLow
      && (landGeo?.attributes.position?.count ?? 0) > 0;
    lod.visible = isLow;
    if (isLow) low++;

    const seabedMesh = child.userData.seabedMesh as
      THREE.Mesh | null | undefined;
    const seabedLodMesh = child.userData.seabedLodMesh as
      THREE.Mesh | null | undefined;
    if (!seabedMesh && !seabedLodMesh) continue;
    seabedTiles++;
    const detailedTriangles = child.userData.seabedTriangles as number ?? 0;
    const lodTriangles = child.userData.seabedLodTriangles as number ?? 0;
    seabedTriangles += detailedTriangles;
    const wasVisible = child.userData.seabedVisible === true;
    const visible = seabedTileVisible(
      dist,
      child.userData.seabedMaxY as number ?? -Infinity,
      cameraY,
      seabedAmount,
      wasVisible,
    );
    child.userData.seabedVisible = visible;
    if (seabedMesh) seabedMesh.visible = visible && !isLow;
    if (seabedLodMesh) seabedLodMesh.visible = visible && isLow;
    if (visible) {
      seabedVisibleTiles++;
      seabedVisibleTriangles += isLow ? lodTriangles : detailedTriangles;
    }
  }
  terrain.userData.seabedStats = {
    tiles: seabedTiles,
    visibleTiles: seabedVisibleTiles,
    triangles: seabedTriangles,
    visibleTriangles: seabedVisibleTriangles,
    amount: clamp(seabedAmount, 0, 1),
  };
  return low;
}

/** Terra molhada escurece e ganha um fio de brilho; seca volta. */
export function setTerrainWetness(terrain: THREE.Object3D, wetness: number): void {
  const wet = clamp(wetness, 0, 1);
  terrain.traverse((object) => {
    const mesh = object as THREE.Mesh;
    if (!mesh.isMesh || (mesh.name !== 'terreno'
      && mesh.name !== 'terreno-lod'
      && mesh.name !== 'fundo-mar'
      && mesh.name !== 'fundo-mar-lod')) return;
    const material = mesh.material as THREE.MeshStandardMaterial;
    const shade = 1 - wet * 0.30;
    material.color.setRGB(shade * 0.94, shade * 0.97, shade);
    material.roughness = 1 - wet * 0.22;
  });
}

/**
 * Deforma a malha do terreno pela escavação suave (v14): cada
 * vértice desce a depressão dos golpes naquele ponto e ganha a
 * cor da CAMADA exposta naquela profundidade (areia, terra
 * dura, pedra — o perfil do subsolo revelado, não terra mexida
 * genérica). Nenhuma geometria nova: o buraco é o próprio
 * campo de alturas da malha, com quinas arredondadas pela
 * curva de queda do golpe.
 *
 * Otimizado como o Thiago pediu: índice espacial de vértices
 * ÚNICOS construído uma vez (a malha facetada repete cada
 * vértice em vários triângulos — calcula uma vez, escreve em
 * todas as cópias), altura-base guardada (sem reavaliar o
 * relevo analítico a cada golpe) e, com `region`, só os
 * vértices do entorno do golpe e as normais dos triângulos
 * tocados são refeitos. Sem região (carregar o save), deforma
 * tudo uma vez.
 */
interface DeformVertex {
  x: number;
  z: number;
  baseY: number;
  /** Índices do mesmo vértice na malha não-indexada. */
  indices: number[];
  /** Faces que usam este vértice. */
  faces: number[];
  /** Deslocamento da terra mexida neste vértice (v18). */
  offsetValue: number;
  /** Quanto a normal suave manda aqui: 0 facetado, 1 suave. */
  smoothAmount: number;
  /** Normal suave do campo de alturas neste vértice. */
  smoothNormal: [number, number, number];
}

export function deformTerrain(
  terrain: THREE.Object3D,
  // Deslocamento assinado do campo de alturas (v15): negativo =
  // buraco escavado, positivo = monte depositado (terra conservada).
  offsetAt: (x: number, z: number) => number,
  region?: { x: number; z: number; radius: number },
  exposedColorAt?: (
    x: number, z: number, depth: number, mound: number,
  ) => { color: THREE.Color; amount: number } | null,
  // Casca de continuidade (v19): a malha original afunda só no
  // visual embaixo da casca fina, para nenhuma face grossa furar
  // a superfície arredondada. Interação lê o campo, não a malha.
  visualSink = false,
): void {
  // Pedaços do terreno (v16): deforma só quem cruza a região do
  // golpe; sem região (carregar save), deforma todos uma vez.
  if (!(terrain as THREE.Mesh).isMesh) {
    for (const child of terrain.children) {
      if (child.name === 'terreno-lod') continue;
      const bounds = child.userData.tileBounds as
        { minX: number; maxX: number; minZ: number; maxZ: number } | undefined;
      if (region && bounds
        && (region.x + region.radius < bounds.minX
          || region.x - region.radius > bounds.maxX
          || region.z + region.radius < bounds.minZ
          || region.z - region.radius > bounds.maxZ)) continue;
      // Terra mexida neste pedaço: LOD nunca simplifica aqui.
      // Leito mexido marca o pedaço dono (v8), senão o LOD
      // simplificaria por cima do monte/buraco na costa.
      if (region) {
        child.userData.earthMoved = true;
        const owner = child.userData.ownerTile as
          THREE.Object3D | undefined;
        if (owner) owner.userData.earthMoved = true;
      }
      deformTerrain(child, offsetAt, region, exposedColorAt, visualSink);
      if (child.userData.earthMoved) {
        const owner = child.userData.ownerTile as
          THREE.Object3D | undefined;
        if (owner) owner.userData.earthMoved = true;
      }
    }
    return;
  }
  const mesh = terrain as THREE.Mesh;
  const geo = mesh.geometry as THREE.BufferGeometry;
  const pos = geo.attributes.position as THREE.BufferAttribute;
  const colors = geo.attributes.color as THREE.BufferAttribute;
  const base = (mesh.userData.baseColors as Float32Array | undefined)
    ?? (colors.array as Float32Array).slice();
  mesh.userData.baseColors = base;
  // Índice espacial de vértices únicos (células de 2 m), uma vez só.
  let grid = mesh.userData.deformGrid as Map<string, DeformVertex[]> | undefined;
  if (!grid) {
    grid = new Map();
    const byKey = new Map<string, DeformVertex>();
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const z = pos.getZ(i);
      const key = `${Math.round(x * 64)},${Math.round(z * 64)}`;
      let vertex = byKey.get(key);
      if (!vertex) {
        vertex = {
          x, z, baseY: pos.getY(i), indices: [], faces: [],
          offsetValue: 0, smoothAmount: 0, smoothNormal: [0, 1, 0],
        };
        byKey.set(key, vertex);
        const cellKey = `${Math.floor(x / 2)},${Math.floor(z / 2)}`;
        const list = grid.get(cellKey) ?? [];
        list.push(vertex);
        grid.set(cellKey, list);
      }
      vertex.indices.push(i);
      const face = Math.floor(i / 3);
      if (!vertex.faces.includes(face)) vertex.faces.push(face);
    }
    mesh.userData.deformGrid = grid;
    mesh.userData.deformByKey = byKey;
  }
  const byKey = mesh.userData.deformByKey as Map<string, DeformVertex>;
  const vertices: DeformVertex[] = [];
  if (region) {
    const minX = Math.floor((region.x - region.radius) / 2);
    const maxX = Math.floor((region.x + region.radius) / 2);
    const minZ = Math.floor((region.z - region.radius) / 2);
    const maxZ = Math.floor((region.z + region.radius) / 2);
    for (let ix = minX; ix <= maxX; ix++) {
      for (let iz = minZ; iz <= maxZ; iz++) {
        for (const vertex of grid.get(`${ix},${iz}`) ?? []) {
          if (Math.hypot(vertex.x - region.x, vertex.z - region.z)
            <= region.radius) vertices.push(vertex);
        }
      }
    }
  } else {
    for (const list of grid.values()) vertices.push(...list);
  }
  const soil = new THREE.Color(0x6e5233);
  const tmp = new THREE.Color();
  const faces = new Set<number>();
  const touched = new Map<number, DeformVertex>();
  // Passo da malha: vizinhos únicos para a normal suave (v18).
  const step = CONFIG.island.terrainSize / CONFIG.island.terrainSegments;
  const neighbor = (vertex: DeformVertex, dx: number, dz: number) =>
    byKey.get(`${Math.round((vertex.x + dx) * 64)},${Math.round((vertex.z + dz) * 64)}`);
  const offsetCache = new Map<DeformVertex, number>();
  const offsetOf = (vertex: DeformVertex): number => {
    let value = offsetCache.get(vertex);
    if (value === undefined) {
      value = offsetAt(vertex.x, vertex.z);
      offsetCache.set(vertex, value);
      vertex.offsetValue = value;
    }
    return value;
  };
  for (const vertex of vertices) {
    const offset = offsetOf(vertex);
    if (offset !== 0) mesh.userData.earthMoved = true;
    const depth = Math.max(0, -offset);
    const mound = Math.max(0, offset);
    const y = vertex.baseY + offset;
    // Normal suave do campo de alturas (base + terra mexida),
    // pela diferença entre vértices vizinhos da própria malha:
    // mesma malha, nenhum polígono a mais, custo só no entorno.
    const east = neighbor(vertex, step, 0);
    const west = neighbor(vertex, -step, 0);
    const south = neighbor(vertex, 0, step);
    const north = neighbor(vertex, 0, -step);
    const heightOf = (v: DeformVertex) => v.baseY + offsetOf(v);
    const gradX = east && west
      ? (heightOf(east) - heightOf(west)) / (2 * step)
      : east
        ? (heightOf(east) - y) / step
        : west
          ? (y - heightOf(west)) / step
          : 0;
    const gradZ = south && north
      ? (heightOf(south) - heightOf(north)) / (2 * step)
      : south
        ? (heightOf(south) - y) / step
        : north
          ? (y - heightOf(north)) / step
          : 0;
    const offsetGradX = east && west
      ? (east.offsetValue - west.offsetValue) / (2 * step)
      : 0;
    const offsetGradZ = south && north
      ? (south.offsetValue - north.offsetValue) / (2 * step)
      : 0;
    const influence = Math.abs(offset)
      + 1.15 * Math.hypot(offsetGradX, offsetGradZ);
    const smoothT = clamp((influence - 0.01) / 0.12, 0, 1);
    vertex.smoothAmount = smoothT * smoothT * (3 - 2 * smoothT);
    const inv = 1 / Math.hypot(gradX, 1, gradZ);
    vertex.smoothNormal = [-gradX * inv, inv, -gradZ * inv];

    const first = vertex.indices[0];
    tmp.setRGB(base[first * 3], base[first * 3 + 1], base[first * 3 + 2]);
    if (depth > 0.015 || mound > 0.015) {
      // Cor da camada exposta (buraco) ou do material depositado
      // (monte), misturada pelo ombro — e a rebrota devolve o
      // verde da textura original com as horas de jogo. A curva
      // suave tira a linha dura da transição de cor (v18).
      const exposed = exposedColorAt?.(vertex.x, vertex.z, depth, mound);
      const rawAmount = exposed
        ? clamp(exposed.amount, 0, 0.97)
        : Math.min(0.97, Math.max(depth, mound) * 2.2);
      const amount = rawAmount * rawAmount * (3 - 2 * rawAmount);
      tmp.lerp(exposed?.color ?? soil, amount);
    }
    // A malha original só afunda DEPOIS que o alfa da casca já
    // fechou (influência > 0,55). Antes ela afundava desde o
    // início da influência e a faixa em que a casca ainda era
    // cortada virava um fosso quadrado ao redor do buraco/monte.
    // Dentro do buraco fundo o afundamento é maior: nenhuma
    // face quadrada da parede/fundo fura a casca curva (v22).
    const shellAlpha = earthShellInfluence(
      offset, Math.hypot(offsetGradX, offsetGradZ),
    );
    const sinkDepth = 1.3 + 1.2 * smoothstep(0.25, 2, depth);
    const visualY = visualSink
      ? y - sinkDepth * smoothstep(0.55, 0.9, shellAlpha)
      : y;
    for (const i of vertex.indices) {
      pos.setY(i, visualY);
      colors.setXYZ(i, tmp.r, tmp.g, tmp.b);
      touched.set(i, vertex);
    }
    for (const face of vertex.faces) faces.add(face);
  }
  // Normais só dos triângulos tocados. Fora da terra mexida fica
  // a normal da face (facetado da ilha); dentro, mistura para a
  // normal suave do vértice — a luz interpola entre vértices e
  // quina/aresta do monte e do buraco perdem a linha dura.
  const normals = geo.attributes.normal as THREE.BufferAttribute;
  const a = new THREE.Vector3();
  const b = new THREE.Vector3();
  const c = new THREE.Vector3();
  const ab = new THREE.Vector3();
  const ac = new THREE.Vector3();
  const n = new THREE.Vector3();
  for (const f of faces) {
    const i0 = f * 3;
    a.fromBufferAttribute(pos, i0);
    b.fromBufferAttribute(pos, i0 + 1);
    c.fromBufferAttribute(pos, i0 + 2);
    ab.subVectors(b, a);
    ac.subVectors(c, a);
    n.crossVectors(ab, ac).normalize();
    for (let v = 0; v < 3; v++) {
      const vertex = touched.get(i0 + v);
      const amount = vertex?.smoothAmount ?? 0;
      if (!vertex || amount <= 0) {
        normals.setXYZ(i0 + v, n.x, n.y, n.z);
      } else {
        const [sx, sy, sz] = vertex.smoothNormal;
        const bx = n.x + (sx - n.x) * amount;
        const by = n.y + (sy - n.y) * amount;
        const bz = n.z + (sz - n.z) * amount;
        const inv = 1 / (Math.hypot(bx, by, bz) || 1);
        normals.setXYZ(i0 + v, bx * inv, by * inv, bz * inv);
      }
    }
  }
  pos.needsUpdate = true;
  colors.needsUpdate = true;
  normals.needsUpdate = true;
  if (!region) geo.computeBoundingSphere();
}


/**
 * Quanto a casca de continuidade manda num ponto (v19): 0 fora da
 * terra mexida, 1 onde buraco/monte já têm forma. O gradiente
 * entra para a borda do monte/buraco também ser coberta, onde o
 * deslocamento ainda é pequeno mas a face grossa já desvia.
 */
export function earthShellInfluence(offset: number, gradient = 0): number {
  const raw = clamp(Math.abs(offset) / 0.09 + gradient * 0.45, 0, 1);
  return raw * raw * (3 - 2 * raw);
}

/**
 * Superfície de continuidade visual (v19) sobre monte e buraco.
 *
 * Geometria NOVA apenas visual: malha fina (passo ~0,34 m, quatro
 * vezes a malha do terreno) só nos blocos onde a terra foi mexida,
 * amostrada da mesma curva do campo de alturas — esconde pontas,
 * quinas, vértices e arestas das faces originais e arredonda a
 * silhueta. A malha original afunda só no visual embaixo dela
 * (deformTerrain com visualSink), porque a interpolação grossa
 * desvia mais de 1 m da curva na parede do buraco e furaria a
 * casca. Cavar, colidir, pousar e volume continuam lendo o campo
 * de alturas como hoje: nenhuma conta de interação muda.
 *
 * Custo localizado: blocos de ~6,8 m refeitos só onde o golpe
 * tocou; bloco sem terra mexida some. A casca fica 1,2 cm acima
 * da curva — objeto pousado no campo não flutua nem afunda.
 */
export class EarthContinuityShell {
  readonly group = new THREE.Group();
  /** Custo da última atualização localizada (ms) e tamanho dela. */
  lastUpdateMs = 0;
  lastTilesUpdated = 0;
  /**
   * Alocação da casca (v20, ordem do Thiago): chave de bloco é
   * inteiro empacotado (coordenada em bits), sem string nem hash
   * de texto no caminho do golpe; temporários são scratch
   * pré-alocado reusado entre golpes; cor por vértice é float
   * direto no buffer, sem objeto de cor por vértice.
   */
  private readonly tiles = new Map<number, THREE.Mesh>();
  private scratchOffsets = new Float32Array(0);
  private scratchHeights = new Float32Array(0);
  private scratchKeys = new Int32Array(64);
  private static readonly SOIL = new THREE.Color(0x6e5233);

  /** Coordenada do bloco empacotada num int (sem string). */
  private static tileKey(tx: number, tz: number): number {
    return (tx + 2048) * 4096 + (tz + 2048);
  }
  private readonly material = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 1,
    // Alfa desvanecendo na borda (v22): a casca cobre o buraco
    // inteiro por dentro (parede, fundo e camadas) e some
    // gradual no ombro, sem contorno quadrado de alphaTest.
    // A malha original só afunda depois que o alfa já fechou,
    // então não há fantasma nem fosso na transição.
    transparent: true,
    alphaTest: 0.02,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
  });
  private static readonly TILE =
    (CONFIG.island.terrainSize / CONFIG.island.terrainSegments) * 5;
  private static readonly DIV = 40;

  constructor() {
    this.group.name = 'casca-continuidade-terra';
  }

  /** Blocos visíveis e triângulos da casca (conferência de custo). */
  get stats(): { tiles: number; triangles: number } {
    let tiles = 0;
    for (const mesh of this.tiles.values()) if (mesh.visible) tiles++;
    const div = EarthContinuityShell.DIV;
    return { tiles, triangles: tiles * div * div * 2 };
  }

  update(
    region: { x: number; z: number; radius: number } | undefined,
    bounds: readonly { x: number; z: number; r: number }[],
    offsetAt: (x: number, z: number) => number,
    exposedColorAt?: (
      x: number, z: number, depth: number, mound: number,
    ) => { color: THREE.Color; amount: number } | null,
  ): void {
    const started = performance.now();
    const tile = EarthContinuityShell.TILE;
    // Chaves em scratch de inteiros, deduplicadas por varredura
    // curta — nenhum Set/string por golpe (v20).
    let keyCount = 0;
    const pushKey = (key: number) => {
      for (let i = 0; i < keyCount; i++) {
        if (this.scratchKeys[i] === key) return;
      }
      if (keyCount === this.scratchKeys.length) {
        const grown = new Int32Array(this.scratchKeys.length * 2);
        grown.set(this.scratchKeys);
        this.scratchKeys = grown;
      }
      this.scratchKeys[keyCount++] = key;
    };
    const addCircle = (x: number, z: number, r: number) => {
      const minTx = Math.floor((x - r) / tile);
      const maxTx = Math.floor((x + r) / tile);
      const minTz = Math.floor((z - r) / tile);
      const maxTz = Math.floor((z + r) / tile);
      for (let tx = minTx; tx <= maxTx; tx++) {
        for (let tz = minTz; tz <= maxTz; tz++) {
          pushKey(EarthContinuityShell.tileKey(tx, tz));
        }
      }
    };
    if (region) {
      addCircle(region.x, region.z, region.radius);
    } else {
      // Sem região (carregar save/rebrota): blocos das entradas e
      // os que já existem, para a cor acompanhar sem varrer a ilha.
      for (const bound of bounds) addCircle(bound.x, bound.z, bound.r);
      for (const key of this.tiles.keys()) pushKey(key);
    }
    for (let i = 0; i < keyCount; i++) {
      const key = this.scratchKeys[i];
      const tx = Math.floor(key / 4096) - 2048;
      const tz = (key % 4096) - 2048;
      this.updateTile(tx, tz, offsetAt, exposedColorAt, region);
    }
    this.lastTilesUpdated = keyCount;
    this.lastUpdateMs = performance.now() - started;
  }

  private tileMesh(tx: number, tz: number): THREE.Mesh {
    const key = EarthContinuityShell.tileKey(tx, tz);
    let mesh = this.tiles.get(key);
    if (mesh) return mesh;
    const div = EarthContinuityShell.DIV;
    const verts = (div + 1) * (div + 1);
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position',
      new THREE.BufferAttribute(new Float32Array(verts * 3), 3));
    geometry.setAttribute('color',
      new THREE.BufferAttribute(new Float32Array(verts * 4), 4));
    geometry.setAttribute('normal',
      new THREE.BufferAttribute(new Float32Array(verts * 3), 3));
    const indices: number[] = [];
    for (let iz = 0; iz < div; iz++) {
      for (let ix = 0; ix < div; ix++) {
        const a = iz * (div + 1) + ix;
        const b = a + 1;
        const c = a + div + 1;
        const d = c + 1;
        indices.push(a, c, b, b, c, d);
      }
    }
    geometry.setIndex(indices);
    mesh = new THREE.Mesh(geometry, this.material);
    mesh.name = 'casca-terra-mexida';
    mesh.receiveShadow = true;
    mesh.renderOrder = 1;
    mesh.matrixAutoUpdate = false;
    mesh.updateMatrix();
    this.tiles.set(key, mesh);
    this.group.add(mesh);
    return mesh;
  }

  private updateTile(
    tx: number,
    tz: number,
    offsetAt: (x: number, z: number) => number,
    exposedColorAt?: (
      x: number, z: number, depth: number, mound: number,
    ) => { color: THREE.Color; amount: number } | null,
    region?: { x: number; z: number; radius: number },
  ): void {
    const tile = EarthContinuityShell.TILE;
    const div = EarthContinuityShell.DIV;
    const step = tile / div;
    const originX = tx * tile;
    const originZ = tz * tile;
    // Grade estendida de um passo: gradiente e influência da borda
    // leem o vizinho de fora, sem costura entre blocos.
    const ext = div + 3;
    // Scratch pré-alocado reusado entre golpes (v20): deslocamento
    // e altura escrevem sempre no mesmo lugar, sem array novo.
    if (this.scratchOffsets.length < ext * ext) {
      this.scratchOffsets = new Float32Array(ext * ext);
      this.scratchHeights = new Float32Array(ext * ext);
    }
    const offsets = this.scratchOffsets;
    const heights = this.scratchHeights;
    const mesh = this.tileMesh(tx, tz);
    // Altura-base e cor-base do bloco são fixas: calculadas uma
    // vez e guardadas; golpe novo só reamostra o deslocamento.
    let baseHeights = mesh.userData.shellBaseHeights as Float32Array | undefined;
    if (!baseHeights) {
      baseHeights = new Float32Array(ext * ext);
      for (let iz = 0; iz < ext; iz++) {
        for (let ix = 0; ix < ext; ix++) {
          baseHeights[iz * ext + ix] = terrainHeight(
            originX + (ix - 1) * step, originZ + (iz - 1) * step,
          );
        }
      }
      mesh.userData.shellBaseHeights = baseHeights;
    }
    // Sub-região do golpe (v20): só reamostra os vértices que o
    // golpe pode ter mudado — caixa da região expandida pela
    // margem de influência (1 m: gradiente do vizinho + borda
    // do monte que passa do raio da região). Fora dela o campo
    // não mudou e o vértice já está certo; sem região
    // (save/rebrota), bloco inteiro como antes.
    let ix0 = 0;
    let ix1 = div;
    let iz0 = 0;
    let iz1 = div;
    // Bloco recém-criado nasce zerado: a primeira regeneração é
    // inteira, senão vértice fora da sub-região fica na origem e
    // estica triângulo até lá. Depois, sub-região basta.
    const firstFill = !mesh.userData.shellFilled;
    mesh.userData.shellFilled = true;
    if (region && !firstFill) {
      const margin = 1.0;
      ix0 = Math.max(0, Math.ceil(
        (region.x - region.radius - margin - originX) / step,
      ));
      ix1 = Math.min(div, Math.floor(
        (region.x + region.radius + margin - originX) / step,
      ));
      iz0 = Math.max(0, Math.ceil(
        (region.z - region.radius - margin - originZ) / step,
      ));
      iz1 = Math.min(div, Math.floor(
        (region.z + region.radius + margin - originZ) / step,
      ));
      if (ix1 < ix0 || iz1 < iz0) return;
    }
    // Amostras estendidas só ao redor da sub-região (vizinho de
    // um passo para o gradiente de quem está na borda dela).
    for (let iz = iz0; iz <= iz1 + 2; iz++) {
      for (let ix = ix0; ix <= ix1 + 2; ix++) {
        const x = originX + (ix - 1) * step;
        const z = originZ + (iz - 1) * step;
        const offset = offsetAt(x, z);
        offsets[iz * ext + ix] = offset;
        heights[iz * ext + ix] = baseHeights[iz * ext + ix] + offset;
      }
    }
    const geo = mesh.geometry as THREE.BufferGeometry;
    const pos = geo.attributes.position as THREE.BufferAttribute;
    const colors = geo.attributes.color as THREE.BufferAttribute;
    const normals = geo.attributes.normal as THREE.BufferAttribute;
    const posArr = pos.array as Float32Array;
    const colArr = colors.array as Float32Array;
    const norArr = normals.array as Float32Array;
    const soil = EarthContinuityShell.SOIL;
    // Cor em float direto no buffer (v20): nenhum objeto de cor
    // por vértice; a base vem do cache do bloco em floats.
    const rgb = this.scratchRgb;
    for (let iz = iz0; iz <= iz1; iz++) {
      for (let ix = ix0; ix <= ix1; ix++) {
        const x = originX + ix * step;
        const z = originZ + iz * step;
        const ei = (iz + 1) * ext + (ix + 1);
        const offset = offsets[ei];
        const gradX = (offsets[ei + 1] - offsets[ei - 1]) / (2 * step);
        const gradZ = (offsets[ei + ext] - offsets[ei - ext]) / (2 * step);
        // Alfa fecha antes de a malha original afundar e
        // desvanece no ombro: borda sem contorno quadrado.
        const alpha = smoothstep(0.02, 0.55, earthShellInfluence(
          offset, Math.hypot(gradX, gradZ),
        ));
        const i = iz * (div + 1) + ix;
        // 1,2 cm acima da curva: cobre a malha afundada sem o
        // objeto pousado no campo flutuar ou afundar visível.
        posArr[i * 3] = x;
        posArr[i * 3 + 1] = heights[ei] + 0.012;
        posArr[i * 3 + 2] = z;
        const hGradX = (heights[ei + 1] - heights[ei - 1]) / (2 * step);
        const hGradZ = (heights[ei + ext] - heights[ei - ext]) / (2 * step);
        const inv = 1 / Math.hypot(hGradX, 1, hGradZ);
        norArr[i * 3] = -hGradX * inv;
        norArr[i * 3 + 1] = inv;
        norArr[i * 3 + 2] = -hGradZ * inv;
        // Cor: base do terreno (guardada por bloco, grade grossa
        // interpolada) misturada à camada/material exposto,
        // mesma conta da deformação da malha original.
        this.baseColorInto(mesh, tx, tz, ix, iz, baseHeights, rgb);
        let r = rgb[0];
        let g = rgb[1];
        let b = rgb[2];
        const depth = Math.max(0, -offset);
        const mound = Math.max(0, offset);
        if (depth > 0.015 || mound > 0.015) {
          const exposed = exposedColorAt?.(x, z, depth, mound);
          const rawAmount = exposed
            ? clamp(exposed.amount, 0, 0.97)
            : Math.min(0.97, Math.max(depth, mound) * 2.2);
          const amount = rawAmount * rawAmount * (3 - 2 * rawAmount);
          const er = exposed ? exposed.color.r : soil.r;
          const eg = exposed ? exposed.color.g : soil.g;
          const eb = exposed ? exposed.color.b : soil.b;
          r += (er - r) * amount;
          g += (eg - g) * amount;
          b += (eb - b) * amount;
        }
        colArr[i * 4] = r;
        colArr[i * 4 + 1] = g;
        colArr[i * 4 + 2] = b;
        colArr[i * 4 + 3] = alpha;
      }
    }
    // Visível se algum vértice do bloco inteiro ainda manda —
    // a sub-região pode ter apagado a influência dela, mas o
    // resto do bloco continua valendo (alpha já está no buffer).
    let maxInfluence = 0;
    for (let i = 3; i < colArr.length; i += 4) {
      if (colArr[i] > maxInfluence) maxInfluence = colArr[i];
    }
    mesh.visible = maxInfluence > 0.01;
    if (mesh.visible) {
      pos.needsUpdate = true;
      colors.needsUpdate = true;
      normals.needsUpdate = true;
      geo.computeBoundingSphere();
    }
  }

  private readonly scratchRgb = new Float32Array(3);

  /**
   * Cor-base contínua do terreno em cada vértice da casca,
   * guardada uma vez por bloco. É a mesma função da malha do
   * terreno (v22): nada de grade grossa, célula com floor nem
   * variação sorteada desenhando quadrado na borda da casca ou
   * na transição grama→areia/terra.
   */
  private baseColorInto(
    mesh: THREE.Mesh,
    tx: number,
    tz: number,
    ix: number,
    iz: number,
    _baseHeights: Float32Array,
    out: Float32Array,
  ): void {
    const tile = EarthContinuityShell.TILE;
    const div = EarthContinuityShell.DIV;
    const step = tile / div;
    let cache = mesh.userData.shellBaseColors as Float32Array | undefined;
    if (!cache) {
      cache = new Float32Array((div + 1) * (div + 1) * 3);
      for (let gz = 0; gz <= div; gz++) {
        for (let gx = 0; gx <= div; gx++) {
          const color = terrainColorAt(tx * tile + gx * step, tz * tile + gz * step);
          const ci = (gz * (div + 1) + gx) * 3;
          cache[ci] = color.r;
          cache[ci + 1] = color.g;
          cache[ci + 2] = color.b;
        }
      }
      mesh.userData.shellBaseColors = cache;
    }
    const ci = (iz * (div + 1) + ix) * 3;
    out[0] = cache[ci];
    out[1] = cache[ci + 1];
    out[2] = cache[ci + 2];
  }
}

/** Colisor circular no plano XZ (troncos e pedras grandes). */
export interface CircleCollider {
  x: number;
  z: number;
  radius: number;
  /** Só colide se os pés do jogador estiverem abaixo desta altura
   *  (paredes do naufrágio/mesa: em cima da plataforma, não empurra). */
  topY?: number;
  /** Só colide se o corpo alcança esta altura (parapeito da torre
   *  de vigia, v5: no chão, embaixo dela, não é parede invisível). */
  bottomY?: number;
  /** Colisor esférico (copa): centro e raio vertical; o raio XZ
   *  efetivo encolhe perto do topo/base da esfera. */
  centerY?: number;
  verticalRadius?: number;
  /**
   * Só bloqueia bicho (Camada 6 · v2): vão da porta da casa da
   * vila e convés do porto — jogador entra/atravessa, bicho não.
   */
  animalOnly?: boolean;
}

/**
 * Raio XZ efetivo de um colisor para um corpo entre feetY e
 * feetY+bodyHeight. Colisor comum devolve o próprio raio; o esférico
 * (copa) só empurra na faixa vertical da esfera, com raio menor nas
 * bordas — andar no chão sob a copa não vira parede, pular/subir
 * pedra para dentro dela colide.
 */
export function colliderRadiusAt(
  c: CircleCollider,
  feetY: number,
  bodyHeight = 1.7,
): number {
  if (c.bottomY !== undefined && feetY + bodyHeight <= c.bottomY) return 0;
  if (c.centerY === undefined || c.verticalRadius === undefined) return c.radius;
  const nearestY = clamp(c.centerY, feetY, feetY + bodyHeight);
  const dy = nearestY - c.centerY;
  const vr = c.verticalRadius;
  if (Math.abs(dy) >= vr) return 0;
  return c.radius * Math.sqrt(1 - (dy / vr) * (dy / vr));
}

export interface TreeSpot {
  x: number;
  y: number;
  z: number;
  scale: number;
  rotation: number;
}

export interface RockSpot {
  x: number;
  y: number;
  z: number;
  scale: number;
  rotation: number;
  tint: number;
}

/** Classe da pedra do cenário pelo tamanho (regra do Thiago). */
export type RockClass = 'pequena' | 'media' | 'grande';

/**
 * Todas as pedras do cenário são coletáveis: pequena à mão, média
 * com ferramenta de impacto, grande/matacão só com picareta.
 */
export function rockClass(scale: number): RockClass {
  if (scale < 0.8) return 'pequena';
  if (scale < 1.35) return 'media';
  return 'grande';
}

/** Quantas pedras a fonte rende até esgotar, pelo tamanho. */
export function rockYield(scale: number): number {
  const cls = rockClass(scale);
  if (cls === 'pequena') return scale < 0.55 ? 1 : 2;
  if (cls === 'media') return 3 + Math.round((scale - 0.8) * 4);
  return 6 + Math.round((scale - 1.35) * 6);
}

/**
 * Raio do colisor de uma pedra conforme o que resta dela.
 * Média e grande SEMPRE colidem (a média começa em escala 0,8 — o
 * limiar antigo de 1,0 deixava as médias menores sem colisor, defeito
 * observado pelo Thiago); pequena segue sem colisor. O raio acompanha
 * o encolhimento visual e zera ao esgotar.
 */
export function rockColliderRadius(scale: number, fraction = 1): number {
  if (rockClass(scale) === 'pequena') return 0;
  const f = Math.max(0, Math.min(1, fraction));
  if (f <= 0) return 0;
  return 0.68 * rockVisualScale(scale, f);
}

/**
 * Fator visual da pedra MÉDIA: ela lia grande demais para coletar
 * direto (parecia matacão) — encolhe o visual, o colisor e o topo
 * da plataforma juntos. Grande continua grande; pequena não muda.
 */
export const MEDIUM_ROCK_VISUAL_FACTOR = 0.72;

/** Escala visual atual da pedra conforme o que resta dela. */
export function rockVisualScale(scale: number, fraction = 1): number {
  const f = Math.max(0, Math.min(1, fraction));
  if (f <= 0) return 0;
  const factor = rockClass(scale) === 'media' ? MEDIUM_ROCK_VISUAL_FACTOR : 1;
  return scale * factor * (0.32 + 0.68 * Math.pow(f, 0.6));
}

/**
 * Altura do topo de uma pedra média/grande: plataforma para pousar
 * e ficar sobre ela (pular sobre pedras). Acompanha o encolhimento
 * da coleta; esgotada ou pequena, não é plataforma (null).
 * Geometria: dodecaedro raio 0,8, centro em y + visual*0,18,
 * escala Y visual*(0,65+tint*0,4) — topo um pouco abaixo do
 * máximo geométrico, onde os pés assentam sem flutuar.
 */
export function rockTopHeight(rock: RockSpot, fraction = 1): number | null {
  if (rockClass(rock.scale) === 'pequena') return null;
  const visual = rockVisualScale(rock.scale, fraction);
  if (visual <= 0) return null;
  return rock.y + visual * (0.18 + 0.8 * (0.65 + rock.tint * 0.4) * 0.92);
}

/** Colisor esférico da copa de uma árvore (some ao derrubar). */
export function canopyCollider(tree: TreeSpot): CircleCollider {
  return {
    x: tree.x,
    z: tree.z,
    radius: 1.5 * tree.scale,
    centerY: tree.y - 0.15 + 2.75 * tree.scale,
    verticalRadius: 1.63 * tree.scale,
  };
}

/**
 * Empurra um ponto para fora das pedras do cenário (matos não
 * atravessam pedra): se (x,z) cai dentro da pegada de uma pedra,
 * sai radialmente até a borda + folga. Determinístico e sem
 * consumir RNG — o resto do sorteio não muda.
 */
export function pushOutOfRocks(
  x: number,
  z: number,
  rocks: readonly RockSpot[],
  clearance = 0.12,
): { x: number; z: number } {
  let px = x;
  let pz = z;
  // Grade espacial (v25): empurrão só lê pedras da vizinhança;
  // duas passadas porque sair de uma pode encostar na vizinha.
  for (let pass = 0; pass < 2; pass++) {
    cachedGrid(rocks).forEachNear(px, pz, 3.2, (rock) => {
      const footprint = 0.8 * rockVisualScale(rock.scale) + clearance;
      const dx = px - rock.x;
      const dz = pz - rock.z;
      const dist = Math.hypot(dx, dz);
      if (dist >= footprint) return;
      if (dist < 1e-6) {
        px = rock.x + footprint;
        return;
      }
      px = rock.x + (dx / dist) * footprint;
      pz = rock.z + (dz / dist) * footprint;
    });
  }
  return { x: px, z: pz };
}

/**
 * Empurra um ponto para fora dos troncos (arbusto/mato não
 * atravessa árvore — observação do Thiago): distância mínima do
 * centro do tronco conforme o tamanho dela + folga do arbusto.
 * Determinístico e sem consumir RNG.
 */
export function pushOutOfTrees(
  x: number,
  z: number,
  trees: readonly TreeSpot[],
  clearance = 0.55,
): { x: number; z: number } {
  let px = x;
  let pz = z;
  for (let pass = 0; pass < 2; pass++) {
    cachedGrid(trees).forEachNear(px, pz, 2.4, (tree) => {
      const footprint = 0.3 * tree.scale + clearance;
      const dx = px - tree.x;
      const dz = pz - tree.z;
      const dist = Math.hypot(dx, dz);
      if (dist >= footprint) return;
      if (dist < 1e-6) {
        px = tree.x + footprint;
        return;
      }
      px = tree.x + (dx / dist) * footprint;
      pz = tree.z + (dz / dist) * footprint;
    });
  }
  return { x: px, z: pz };
}

/** Zona de resistência (arbusto/tufo): atravessar desacelera, sem bloquear. */
export interface SlowZone {
  x: number;
  z: number;
  radius: number;
  /** Fator de velocidade no centro (0–1); na borda volta a 1 suave. */
  factor: number;
}

/**
 * Fator de velocidade do jogador em (x,z) dentro das zonas de
 * resistência: 1 fora, `factor` no centro, transição suave na borda.
 * Zonas sobrepostas valem pela mais forte (menor fator).
 */
export function brushSlowFactorAt(zones: readonly SlowZone[], x: number, z: number): number {
  let result = 1;
  cachedGrid(zones).forEachNear(x, z, 2, (zone) => {
    const dist = Math.hypot(x - zone.x, z - zone.z);
    if (dist >= zone.radius) return;
    const edge = smoothstep(0.55, 1, dist / zone.radius);
    const factor = zone.factor + (1 - zone.factor) * edge;
    if (factor < result) result = factor;
  });
  return result;
}

export interface Vegetation {
  group: THREE.Group;
  /** Posições/raios dos mesmos sorteios usados nas malhas instanciadas. */
  colliders: CircleCollider[];
  /** Árvores com índice estável (galhos da Camada 2, corte da Camada 3). */
  treeSpots: TreeSpot[];
  /**
   * Camada 3: derrubar/renascer uma árvore pelo índice. Derrubada, a
   * copa/tronco/galhos somem, fica o toco e o colisor encolhe; ao
   * renascer, tudo volta ao tamanho sorteado.
   */
  setTreeFelled: (index: number, felled: boolean) => void;
  /** Balanço rápido ao acertar o machado (feedback do golpe). */
  shakeTree: (index: number, amount: number) => void;
  /** Pedras do cenário com índice estável (todas coletáveis). */
  rockSpots: RockSpot[];
  /** Colisor de cada pedra pelo índice (null só nas pequenas). */
  rockColliders: ReadonlyArray<CircleCollider | null>;
  /**
   * Encolhe uma pedra conforme o que resta dela (1 = inteira,
   * 0 = esgotada/escondida). O colisor acompanha o encolhimento.
   */
  setRockFraction: (index: number, fraction: number) => void;
  /** Corte de desenho por blocos (v16): liga/desliga pela distância. */
  updateCulling: (camPos: THREE.Vector3, force?: boolean) => number;
  /** Distância de desenho da vegetação do menu (v18), em escala. */
  setDrawDistanceScale: (scale: number) => void;
  /** Billboard distante (v7): árvore/pedra viram imagem além daqui. */
  setBillboardSettings: (distance: number, quality: number) => void;
  /** Luz da hora no impostor (shader sem luz própria). */
  setBillboardTint: (color: THREE.Color) => void;
  /** Cor da vegetação pela estação (v12): multiplicador RGB. */
  setSeasonTint: (tint: readonly [number, number, number]) => void;
  /** Portal (v16): faixa de encolhimento da grama/mato por distância. */
  setGrassRange: (near: number, far: number) => void;
  /** Grama maleável: dobra perto do jogador (uniform do shader). */
  updateGrass: (playerPos: THREE.Vector3, time: number) => void;
  /**
   * Objetos pequenos sem apoio caem (v13): grama, mato, flor
   * decorativa e pedra do cenário descem/tombam/rolam para o
   * fundo quando escavam embaixo. `center` limita a varredura
   * ao entorno da fatia mexida; corpos já caindo continuam.
   */
  updateExcavation: (
    dt: number,
    groundHeightAt: (x: number, z: number) => number,
    depressionAt: (x: number, z: number) => number,
    center?: { x: number; z: number } | null,
  ) => void;
  /** Assenta tudo de uma vez (save carregado com buracos). */
  settleExcavation: (
    groundHeightAt: (x: number, z: number) => number,
    depressionAt: (x: number, z: number) => number,
  ) => void;
  settleExcavationSteps: (
    groundHeightAt: (x: number, z: number) => number,
    depressionAt: (x: number, z: number) => number,
  ) => Generator<void, void>;
  /** Pedra renascida volta ao ponto original (e cai de novo se houver buraco). */
  resetRock: (index: number) => void;
}

/** Raio da clareira ao redor do nascimento: nada grande bloqueando a vista. */
const SPAWN_CLEAR_RADIUS = 4.5;
/**
 * Filtro da clareira do spawn (escala >= 1 sai de perto do nascimento).
 * NÃO é o limiar de colisor: média (desde 0,8) e grande colidem sempre.
 * O filtro fica como está para os índices das pedras — e o save que
 * guarda estado por índice — não mudarem.
 */
const SPAWN_ROCK_SCALE = 1;

function farFromSpawn(p: Placement): boolean {
  const { spawn } = CONFIG.player;
  return Math.hypot(p.x - spawn.x, p.z - spawn.z) >= SPAWN_CLEAR_RADIUS;
}

interface Placement {
  x: number;
  y: number;
  z: number;
  scale: number;
  rotation: number;
  tint: number;
}

/**
 * Sorteia pontos válidos na ilha por altura/inclinação, de forma
 * determinística. `weight` é o campo de densidade (density.ts):
 * candidato em região rala quase sempre é recusado e o sorteio tenta
 * outro ponto — a contagem final é a mesma, só redistribuída em
 * regiões naturais (orla limpa, mata densa, clareiras).
 */
function scatter(
  count: number,
  rng: () => number,
  accept: (h: number, slope: number) => boolean,
  scaleRange: [number, number],
  weight?: (x: number, z: number, h: number) => number,
): Placement[] {
  const steps = scatterSteps(count, rng, accept, scaleRange, weight);
  let step = steps.next();
  while (!step.done) step = steps.next();
  return step.value;
}

/** Sorteio em fatias (v16): pré-montagem sem travar o quadro. */
function* scatterSteps(
  count: number,
  rng: () => number,
  accept: (h: number, slope: number) => boolean,
  scaleRange: [number, number],
  weight?: (x: number, z: number, h: number) => number,
): Generator<void, Placement[]> {
  const out: Placement[] = [];
  const { radius } = CONFIG.island;
  let guard = count * 400;
  let attempts = 0;
  while (out.length < count && guard-- > 0) {
    if (++attempts % 120 === 0) yield;
    const angle = rng() * Math.PI * 2;
    const dist = Math.sqrt(rng()) * radius * 1.02;
    const x = Math.cos(angle) * dist;
    const z = Math.sin(angle) * dist;
    const h = terrainHeight(x, z);
    if (!accept(h, terrainSlope(x, z))) continue;
    if (weight && rng() >= weight(x, z, h)) continue;
    out.push({
      x,
      y: h,
      z,
      scale: lerp(scaleRange[0], scaleRange[1], rng()),
      rotation: rng() * Math.PI * 2,
      tint: rng(),
    });
  }
  return out;
}

const dummy = new THREE.Object3D();
const tmpColor = new THREE.Color();

function fillInstances(
  mesh: ChunkedInstances,
  placements: Placement[],
  compose: (p: Placement) => void,
  colorOf?: (p: Placement) => THREE.Color,
): void {
  placements.forEach((p, i) => {
    compose(p);
    dummy.updateMatrix();
    mesh.setMatrixAt(i, dummy.matrix);
    if (colorOf) mesh.setColorAt(i, colorOf(p));
  });
  // setMatrixAt/setColorAt já marcam o bloco tocado para subir.
}

/** Variantes de tufo: lâminas, altura, largura e inclinação. */
export const GRASS_VARIANTS = [
  { blades: 3, height: 0.85, width: 0.09, tilt: 0.38 },
  { blades: 5, height: 0.58, width: 0.11, tilt: 0.55 },
  { blades: 7, height: 1.18, width: 0.07, tilt: 0.24 },
  { blades: 4, height: 0.72, width: 0.13, tilt: 0.68 },
] as const;

/** Variante determinística do tufo pelo índice (seed estável). */
export function grassVariant(index: number): number {
  return ((index * 2654435761) >>> 0) % GRASS_VARIANTS.length;
}

/**
 * Tom do mato pelo bioma (altura do terreno): verde vivo no baixo,
 * verde fechado na mata, seco/amarelado no alto. `tint` varia dentro
 * do bioma sem apagar a leitura dele.
 */
export function grassColor(height: number, tint: number): THREE.Color {
  const c = new THREE.Color();
  if (height < 3) c.setHSL(0.29 + tint * 0.03, 0.58, 0.34 + tint * 0.1);
  else if (height < 8) c.setHSL(0.31 + tint * 0.03, 0.52, 0.27 + tint * 0.09);
  else c.setHSL(0.19 + tint * 0.04, 0.45, 0.34 + tint * 0.1);
  return c;
}

export function buildVegetation(clearings: readonly Clearing[] = []): Vegetation {
  const steps = buildVegetationSteps(clearings);
  let step = steps.next();
  while (!step.done) step = steps.next();
  return step.value;
}

/**
 * Vegetação em fatias (v16): cada seção (árvores, pedras,
 * grama, mato, flores, corpos soltos) cede o quadro entre si;
 * a ilha de destino nasce além da névoa sem travar quem navega.
 */
export function* buildVegetationSteps(
  clearings: readonly Clearing[] = [],
  group: THREE.Group = new THREE.Group(),
): Generator<void, Vegetation> {
  group.name = 'vegetacao';
  // Conjuntos instanciados em blocos espaciais (v16): cada tipo
  // entra aqui para o corte por distância/enquadramento.
  const chunkedSets: ChunkedInstances[] = [];
  let cullingCursor = 0;
  const chunked = (
    geo: THREE.BufferGeometry,
    mat: THREE.Material,
    positions: ReadonlyArray<{ x: number; z: number }>,
    options: ConstructorParameters<typeof ChunkedInstances>[3],
  ): ChunkedInstances => {
    const set = new ChunkedInstances(geo, mat, positions, options);
    chunkedSets.push(set);
    group.add(set.group);
    return set;
  };
  const colliders: CircleCollider[] = [];
  const rng = makeRng(CONFIG.seed ^ 0x9e37);
  const { trees, rocks, grassTufts } = CONFIG.island;

  // --- Árvores: tronco + copa em dois InstancedMesh com as mesmas posições.
  // Clareira no nascimento: filtra o sorteio (mesma seed, sem res-sortear).
  // Relevo novo tem topo ~13,5 m: mata cobre platôs e colinas,
  // rarefazendo só no alto (density.ts) e na praia aberta.
  const treeSpots = (yield* scatterSteps(
    trees, rng, (h, s) => h > 1.1 && h < 18 && s < 0.68, [0.8, 1.7],
    (x, z, h) => treeDensity(x, z, h, clearings),
  )).filter(farFromSpawn);
  // Delta do editor do Thiago (v30): quatro árvores da vila
  // mudam de lugar pelo índice estável, depois do sorteio —
  // fonte, colisor, copa, toco e save acompanham o índice.
  if (ACTIVE_ISLAND === 'vila') {
    for (const [index, pose] of Object.entries(VILLAGE_TREE_OVERRIDES)) {
      const spot = treeSpots[Number(index)];
      if (!spot) continue;
      spot.x = pose.x;
      spot.z = pose.z;
      spot.y = terrainHeight(pose.x, pose.z);
    }
  }
  yield;
  for (const p of treeSpots) {
    colliders.push({ x: p.x, z: p.z, radius: 0.28 * p.scale });
  }
  // Copas colidem (esfera por árvore): pular/subir pedra para dentro
  // da copa não atravessa; no chão, o raio efetivo some sob ela.
  const canopyColliders: CircleCollider[] = treeSpots.map((p) =>
    canopyCollider({ x: p.x, y: p.y, z: p.z, scale: p.scale, rotation: p.rotation }),
  );
  colliders.push(...canopyColliders);
  // Tronco alto e grosso, copa baixa: a base da copa (centro 2,75 menos
  // raio vertical ~1,63 = ~1,12) fica bem abaixo do topo do tronco (2,6),
  // então a copa encaixa no tronco em vez de flutuar acima dele.
  const villageTrees = ACTIVE_PROFILE.treeKind === 'pinheiro-palmeira';
  // Tronco da mata (v16, no padrão da ilha nova): base larga de
  // raiz, fuste afunilando e bifurcação em dois fustes que
  // mergulham na copa — silhueta de árvore, não poste com bola.
  // Pinheiro/palmeira da vila mantêm o fuste único fino: as
  // espécies continuam diferentes entre as ilhas.
  const trunkGeo = villageTrees
    ? (() => {
      const geo = new THREE.CylinderGeometry(0.12, 0.24, 3.5, 6);
      geo.translate(0, 1.75, 0);
      return geo;
    })()
    : (() => {
      const parts: THREE.BufferGeometry[] = [];
      const base = new THREE.CylinderGeometry(0.34, 0.52, 0.55, 7);
      base.translate(0, 0.22, 0);
      parts.push(base);
      const fuste = new THREE.CylinderGeometry(0.17, 0.3, 2.3, 7);
      fuste.translate(0, 1.45, 0);
      parts.push(fuste);
      for (const side of [-1, 1]) {
        const fork = new THREE.CylinderGeometry(0.07, 0.14, 1.5, 6);
        fork.translate(0, 0.75, 0);
        fork.applyMatrix4(new THREE.Matrix4().makeRotationZ(side * 0.42));
        fork.translate(0, 2.35, 0);
        parts.push(fork);
      }
      return mergeGeometries(parts);
    })();
  const trunkMat = new THREE.MeshStandardMaterial({ color: 0x7a5230, flatShading: true, roughness: 1 });
  // Troncos com cor por instância: madeiras diferentes (marrom,
  // avermelhada, clara, escura) sem instância nova.
  // Oclusão de contato assada (v16): base do tronco escurece na
  // cor do vértice — custo zero por quadro, sem assar o sol (que
  // anda com o dia/noite). Multiplica a cor da instância.
  {
    const pos = trunkGeo.attributes.position as THREE.BufferAttribute;
    const cols = new Float32Array(pos.count * 3);
    for (let i = 0; i < pos.count; i++) {
      const k = 0.55 + 0.45 * Math.min(1, Math.max(0, pos.getY(i) / 0.9));
      cols[i * 3] = k; cols[i * 3 + 1] = k; cols[i * 3 + 2] = k;
    }
    trunkGeo.setAttribute('color', new THREE.BufferAttribute(cols, 3));
  }
  const trunkInstMat = new THREE.MeshStandardMaterial({
    color: 0xffffff, flatShading: true, roughness: 1, vertexColors: true,
  });
  yield;
  const trunks = chunked(trunkGeo, trunkInstMat, treeSpots, { name: 'troncos', castShadow: true, maxDistance: 500, impostor: true });
  const canopyMat = new THREE.MeshStandardMaterial({ color: 0xffffff, flatShading: true, roughness: 1 });
  // Espécies da vila (v14): pinheiro em camadas cônicas e
  // palmeira de folhas em leque — silhueta diferente da mata da
  // origem, nos mesmos índices de árvore (corte/toco/save iguais).
  const isPalm = (p: Placement): boolean => villageTrees && p.tint >= 0.68;
  const makeCanopyGeo = (kind: 'mata' | 'pinheiro' | 'palmeira'): THREE.BufferGeometry => {
    if (kind === 'mata') {
      // Copa em lóbulos agrupados (v16): massa larga com
      // ombros laterais e topo, base descendo até encostar no
      // fuste bifurcado e nos galhos — nada de bola única
      // flutuando. Larga/baixa ou alta/estreita sai da escala
      // da instância (tint), mesma geometria.
      const lobes: Array<[number, number, number, number]> = [
        [0, 3.15, 0, 1.5],
        [-0.95, 2.62, 0.28, 1.02],
        [0.98, 2.7, -0.22, 1.06],
        [0.22, 2.5, 0.92, 0.94],
        [-0.3, 2.55, -0.9, 0.9],
        [0.05, 3.95, 0.08, 1.02],
      ];
      return mergeGeometries(lobes.map(([x, y, z, r], i) => {
        const geo = new THREE.IcosahedronGeometry(r, 0);
        geo.scale(1, 0.86, 1);
        geo.applyMatrix4(new THREE.Matrix4().makeRotationY(i * 1.13));
        geo.translate(x, y, z);
        return geo;
      }));
    }
    if (kind === 'pinheiro') {
      const tiers: THREE.BufferGeometry[] = [];
      for (const [radius, height, y] of [
        [1.38, 1.8, 2.35], [1.02, 1.6, 3.25], [0.62, 1.45, 4.1],
      ] as const) {
        const cone = new THREE.ConeGeometry(radius, height, 8);
        cone.translate(0, y, 0);
        tiers.push(cone);
      }
      return mergeGeometries(tiers);
    }
    const fronds: THREE.BufferGeometry[] = [];
    for (let i = 0; i < 8; i++) {
      const angle = (i / 8) * Math.PI * 2;
      const frond = new THREE.ConeGeometry(0.34, 2.25, 4);
      frond.scale(1, 1, 0.28);
      frond.translate(0, 1.05, 0);
      const m = new THREE.Matrix4().makeRotationFromEuler(
        new THREE.Euler(Math.sin(angle) * 1.08, 0, -Math.cos(angle) * 1.08),
      );
      m.setPosition(0, 3.48, 0);
      frond.applyMatrix4(m);
      fronds.push(frond);
    }
    for (const [x, z] of [[0.18, 0.1], [-0.16, 0.14], [0.02, -0.2]] as const) {
      const nut = new THREE.IcosahedronGeometry(0.17, 0);
      nut.translate(x, 3.34, z);
      fronds.push(nut);
    }
    return mergeGeometries(fronds);
  };
  yield;
  const canopies = chunked(
    makeCanopyGeo(villageTrees ? 'pinheiro' : 'mata'),
    canopyMat,
    treeSpots,
    { name: 'copas', castShadow: true, maxDistance: 500, impostor: true },
  );
  yield;
  const palmCanopies = villageTrees ? chunked(
    makeCanopyGeo('palmeira'),
    canopyMat,
    treeSpots,
    { name: 'copas-palmeira', castShadow: true, maxDistance: 500, impostor: true },
  ) : null;
  const composeTree = (p: Placement) => {
    dummy.position.set(p.x, p.y - 0.15, p.z);
    dummy.rotation.set(0, p.rotation, 0);
    dummy.scale.setScalar(p.scale);
  };
  fillInstances(trunks, treeSpots, composeTree, (p) => {
    // Espécie pelo tint: madeira clara, comum, avermelhada ou escura.
    if (p.tint < 0.18) return tmpColor.setHSL(0.09, 0.42, 0.42).clone();
    if (p.tint < 0.72) return tmpColor.setHSL(0.07, 0.48, 0.3 + p.tint * 0.08).clone();
    if (p.tint < 0.9) return tmpColor.setHSL(0.045, 0.55, 0.3).clone();
    return tmpColor.setHSL(0.06, 0.35, 0.2).clone();
  });
  const composeCanopy = (p: Placement, palm: boolean): void => {
    composeTree(p);
    if (villageTrees && isPalm(p) !== palm) dummy.scale.setScalar(0.0001);
    if (!villageTrees) {
      // Duas leituras da copa da mata (v16): larga e baixa ou
      // alta e estreita, pelo tint da árvore.
      const tall = p.tint > 0.55;
      dummy.scale.set(
        p.scale * (tall ? 0.88 : 1.12),
        p.scale * (tall ? 1.16 : 0.94),
        p.scale * (tall ? 0.88 : 1.12),
      );
    }
  };
  fillInstances(canopies, treeSpots, (p) => composeCanopy(p, false), (p) => {
    if (villageTrees) {
      // Pinheiro: verde fechado e frio.
      return tmpColor.setHSL(0.36 + p.tint * 0.03, 0.5, 0.22 + p.tint * 0.08).clone();
    }
    // Copas variadas: verde comum, verde-azulado, amarelado e
    // avermelhado de outono — maioria verde, cor sem carnaval.
    if (p.tint < 0.62) return tmpColor.setHSL(0.29 + p.tint * 0.05, 0.52, 0.3 + p.tint * 0.14).clone();
    if (p.tint < 0.78) return tmpColor.setHSL(0.38, 0.45, 0.3).clone();
    if (p.tint < 0.92) return tmpColor.setHSL(0.16, 0.55, 0.36).clone();
    return tmpColor.setHSL(0.05, 0.6, 0.36).clone();
  });
  if (palmCanopies) {
    fillInstances(palmCanopies, treeSpots, (p) => composeCanopy(p, true), (p) =>
      // Palmeira: verde claro e quente.
      tmpColor.setHSL(0.27 + p.tint * 0.04, 0.58, 0.34 + p.tint * 0.08).clone());
  }

  // Galhos (v16): 5 por árvore da mata, alturas/inclinações/
  // comprimentos variados, pontas mergulhando nos lóbulos da
  // copa — a ligação tronco→copa fica explícita de qualquer
  // ângulo, no padrão das árvores da ilha nova.
  const BRANCHES_PER_TREE = 5;
  const BRANCH_SPECS: Array<[number, number, number]> = [
    // altura de saída, inclinação, comprimento relativo
    [1.5, 0.8, 1.0], [1.95, 0.62, 1.12], [2.3, 0.5, 1.0],
    [1.75, 0.9, 0.85], [2.5, 0.42, 0.8],
  ];
  const branchGeo = new THREE.CylinderGeometry(0.045, 0.09, 1.35, 5);
  branchGeo.translate(0, 0.675, 0);
  yield;
  const branches = chunked(
    branchGeo, trunkMat,
    treeSpots.flatMap((p) => Array.from({ length: BRANCHES_PER_TREE }, () => p)),
    { name: 'galhos-arvore', castShadow: true, maxDistance: 150, impostor: true },
  );
  const branchEuler = new THREE.Euler(0, 0, 0, 'YXZ');
  yield;
  treeSpots.forEach((p, i) => {
    for (let b = 0; b < BRANCHES_PER_TREE; b++) {
      const [height, tilt, length] = BRANCH_SPECS[b];
      const angle = p.rotation + b * ((Math.PI * 2) / BRANCHES_PER_TREE) + p.tint * 0.7;
      branchEuler.set(tilt, angle, 0);
      dummy.position.set(p.x, p.y - 0.15 + height * p.scale, p.z);
      dummy.quaternion.setFromEuler(branchEuler);
      if (villageTrees) dummy.scale.setScalar(0.0001);
      else dummy.scale.set(p.scale, p.scale * length, p.scale);
      dummy.updateMatrix();
      branches.setMatrixAt(i * BRANCHES_PER_TREE + b, dummy.matrix);
    }
  });
  dummy.quaternion.identity();

  // Impostor da árvore inteira (v7): tronco+copa+galhos viram a
  // imagem dela além da faixa; derrubada some também da imagem.
  const treeBillboardItems = (palm: boolean) => treeSpots.map((p) => ({
    x: p.x, y: p.y - 0.15, z: p.z,
    width: villageTrees && isPalm(p) !== palm ? 0.001 : 4.3 * p.scale,
    height: (villageTrees ? 5.1 : 5.15) * p.scale,
    color: tmpColor.setHSL(
      0.29 + p.tint * 0.05, 0.28, 0.58 + p.tint * 0.1,
    ).clone(),
    seed: (p.tint * 7.13) % 1,
  }));
  const treeBillboards = new BillboardInstances(
    villageTrees ? 'pinheiro' : 'arvore',
    treeBillboardItems(false),
    { name: 'arvores-billboard', depthWrite: true, renderOrder: 1 },
  );
  group.add(treeBillboards.group);
  const palmBillboards = villageTrees ? new BillboardInstances(
    'palmeira',
    treeBillboardItems(true),
    { name: 'palmeiras-billboard', depthWrite: true, renderOrder: 1 },
  ) : null;
  if (palmBillboards) group.add(palmBillboards.group);

  // Toco que fica quando a árvore é derrubada (Camada 3), escondido
  // até lá. Fonte permanece no ciclo: toco -> árvore de novo.
  const stumpGeo = new THREE.CylinderGeometry(0.3, 0.38, 0.55, 7);
  stumpGeo.translate(0, 0.27, 0);
  yield;
  const stumps = chunked(stumpGeo, trunkMat, treeSpots, { name: 'tocos', castShadow: true, maxDistance: 110 });
  yield;
  treeSpots.forEach((p, i) => {
    dummy.position.set(p.x, p.y - 0.15, p.z);
    dummy.rotation.set(0, p.rotation, 0);
    dummy.scale.setScalar(0.0001);
    dummy.updateMatrix();
    stumps.setMatrixAt(i, dummy.matrix);
  });
  dummy.quaternion.identity();

  // Raiz em CONE (v13): coroa que abre conforme desce — raio
  // estreito junto ao tronco, prato largo embaixo, seguindo o
  // mesmo perfil do limite de escavação (animals.ts). Sob o
  // solo ela fica escondida; ao cavar o entorno, a parede do
  // buraco revela a coroa inclinada e as raízes radiais
  // descendo para fora, em vez de tronco cortado flutuando.
  const rootCrownGeo = new THREE.CylinderGeometry(0.38, 0.86, 1.02, 9, 3);
  rootCrownGeo.translate(0, -0.39, 0);
  const rootMat = new THREE.MeshStandardMaterial({
    color: 0x5d4126, flatShading: true, roughness: 1,
  });
  yield;
  const rootCrowns = chunked(rootCrownGeo, rootMat, treeSpots, {
    name: 'coroas-de-raiz', receiveShadow: true, maxDistance: 48,
  });
  const ROOTS_PER_TREE = 5;
  const rootSpokeGeo = new THREE.CylinderGeometry(0.035, 0.095, 1.28, 5);
  rootSpokeGeo.translate(0, 0.64, 0);
  yield;
  const rootSpokes = chunked(
    rootSpokeGeo, rootMat,
    treeSpots.flatMap((p) => Array.from({ length: ROOTS_PER_TREE }, () => p)),
    { name: 'raizes-radiais', maxDistance: 48 },
  );
  const writeRoots = (index: number, felled: boolean, shake = 0): void => {
    const p = treeSpots[index];
    if (!p) return;
    // Toco morto mantém coroa menor; árvore viva, cone inteiro.
    const k = felled ? 0.68 : 1;
    dummy.position.set(p.x + shake, p.y - 0.15, p.z);
    dummy.rotation.set(0, p.rotation, shake * 0.4);
    dummy.scale.set(p.scale * k * 0.94, p.scale, p.scale * k * 0.94);
    dummy.updateMatrix();
    rootCrowns.setMatrixAt(index, dummy.matrix);
    for (let r = 0; r < ROOTS_PER_TREE; r++) {
      const angle = p.rotation + (r / ROOTS_PER_TREE) * Math.PI * 2
        + p.tint * 1.3;
      // Direção da raiz: para fora e para baixo na inclinação
      // do cone (abre ~0,62 de raio por metro de profundidade).
      const dir = new THREE.Vector3(
        Math.cos(angle) * 0.53, -0.85, Math.sin(angle) * 0.53,
      ).normalize();
      dummy.position.set(
        p.x + shake + Math.cos(angle) * 0.16 * p.scale,
        p.y - 0.08,
        p.z + Math.sin(angle) * 0.16 * p.scale,
      );
      dummy.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir);
      dummy.scale.setScalar(p.scale * (felled ? 0.55 : 1));
      dummy.updateMatrix();
      rootSpokes.setMatrixAt(index * ROOTS_PER_TREE + r, dummy.matrix);
    }
    dummy.quaternion.identity();
  };
  yield;
  treeSpots.forEach((_, i) => writeRoots(i, false));

  const felledTrees = new Set<number>();
  const writeTree = (index: number, shake = 0): void => {
    const p = treeSpots[index];
    if (!p) return;
    const felled = felledTrees.has(index);
    dummy.position.set(p.x + shake, p.y - 0.15, p.z);
    dummy.rotation.set(0, p.rotation, shake * 0.6);
    dummy.scale.setScalar(felled ? 0.0001 : p.scale);
    dummy.updateMatrix();
    trunks.setMatrixAt(index, dummy.matrix);
    if (villageTrees && isPalm(p)) dummy.scale.setScalar(0.0001);
    if (!villageTrees && !felled) {
      const tall = p.tint > 0.55;
      dummy.scale.set(
        p.scale * (tall ? 0.88 : 1.12),
        p.scale * (tall ? 1.16 : 0.94),
        p.scale * (tall ? 0.88 : 1.12),
      );
    }
    dummy.updateMatrix();
    canopies.setMatrixAt(index, dummy.matrix);
    if (palmCanopies) {
      dummy.scale.setScalar(felled || !isPalm(p) ? 0.0001 : p.scale);
      dummy.updateMatrix();
      palmCanopies.setMatrixAt(index, dummy.matrix);
    }
    dummy.position.set(p.x, p.y - 0.15, p.z);
    dummy.rotation.set(0, p.rotation, 0);
    dummy.scale.setScalar(felled ? p.scale : 0.0001);
    dummy.updateMatrix();
    stumps.setMatrixAt(index, dummy.matrix);
    for (let b = 0; b < BRANCHES_PER_TREE; b++) {
      const [height, tilt, length] = BRANCH_SPECS[b];
      const angle = p.rotation + b * ((Math.PI * 2) / BRANCHES_PER_TREE) + p.tint * 0.7;
      branchEuler.set(tilt, angle, 0);
      dummy.position.set(p.x + shake, p.y - 0.15 + height * p.scale, p.z);
      dummy.quaternion.setFromEuler(branchEuler);
      if (felled || villageTrees) dummy.scale.setScalar(0.0001);
      else dummy.scale.set(p.scale, p.scale * length, p.scale);
      dummy.updateMatrix();
      branches.setMatrixAt(index * BRANCHES_PER_TREE + b, dummy.matrix);
    }
    dummy.quaternion.identity();
    writeRoots(index, felled, shake);
    const collider = colliders[index];
    if (collider) collider.radius = (felled ? 0.34 : 0.28) * p.scale;
    const canopy = canopyColliders[index];
    if (canopy) canopy.radius = felled ? 0 : 1.5 * p.scale;
  };
  const setTreeFelled = (index: number, felled: boolean): void => {
    if (felled) felledTrees.add(index);
    else felledTrees.delete(index);
    treeBillboards.setAlpha(index, felled ? 0 : 1);
    palmBillboards?.setAlpha(index, felled ? 0 : 1);
    writeTree(index);
  };
  const shakeTree = (index: number, amount: number): void => writeTree(index, amount);

  // --- Pedras: TODAS coletáveis (pequena à mão, média com impacto,
  // grande só com picareta). Média e grande colidem conforme o
  // tamanho (pequena não); o colisor de cada uma é guardado para
  // acompanhar o encolhimento ao coletar.
  // Parte das pedras vira matacão costeiro onde a costa não tem
  // areia: mesmo total de instâncias, mas a costa rochosa ganha
  // pedra grande na água/na borda, coletável pela mesma regra de
  // tamanho/ferramenta, com colisor e plataforma das demais.
  const COASTAL_ROCKS = ACTIVE_PROFILE.coastalRocks;
  const inlandRocks = (yield* scatterSteps(
    rocks - COASTAL_ROCKS, rng, (h, s) => h > -0.4 && s < 0.85, [0.35, 1.9],
  )).filter((p) => p.scale < SPAWN_ROCK_SCALE || farFromSpawn(p));
  yield;
  const coastalRocks: Placement[] = [];
  for (let attempt = 0; attempt < 60000 && coastalRocks.length < COASTAL_ROCKS; attempt++) {
    if (attempt % 1500 === 1499) yield;
    const angle = rng() * Math.PI * 2;
    const sandiness = coastSandinessAtAngle(angle);
    if (sandiness > 0.45) continue;
    const inland = lerp(-2.5, 5, Math.pow(rng(), 0.8));
    const radius = coastRadiusAtAngle(angle) - inland;
    const x = Math.cos(angle) * radius;
    const z = Math.sin(angle) * radius;
    const h = terrainHeight(x, z);
    if (h < -0.85 || h > 3.2 || terrainSlope(x, z) > 0.85) continue;
    if (Math.hypot(x - CONFIG.player.spawn.x, z - CONFIG.player.spawn.z) < 18) continue;
    if (clearingFactor(x, z, clearings) < 0.3) continue;
    if (coastalRocks.some((p) => Math.hypot(p.x - x, p.z - z) < 3.4)) continue;
    if (cachedGrid(treeSpots).someNear(x, z, 2.2, (p) => Math.hypot(p.x - x, p.z - z) < 2.2)) continue;
    const roll = rng();
    const scale = roll < 0.68
      ? lerp(1.35, 1.9, rng())
      : roll < 0.94
        ? lerp(0.85, 1.3, rng())
        : lerp(0.45, 0.78, rng());
    coastalRocks.push({
      x, y: h, z, scale,
      rotation: rng() * Math.PI * 2,
      tint: rng(),
    });
  }
  const rockSpots = [...inlandRocks, ...coastalRocks];
  // Origem de cada pedra: renascer volta para cá (e cai de novo
  // se o buraco continuar); x/y/z vivos acompanham a queda.
  const rockOrigins = rockSpots.map((p) => ({ x: p.x, y: p.y, z: p.z }));
  const rockBodies = rockSpots.map((p) => looseBodyAt(p.x, p.y, p.z));
  const rockFractions = rockSpots.map(() => 1);
  const rockColliders: Array<CircleCollider | null> = rockSpots.map((p) => {
    const radius = rockColliderRadius(p.scale);
    if (radius <= 0) return null;
    // topY: em cima da pedra (plataforma) o colisor não empurra.
    const collider: CircleCollider = {
      x: p.x, z: p.z, radius,
      topY: rockTopHeight(p) ?? undefined,
    };
    colliders.push(collider);
    return collider;
  });
  const rockGeo = new THREE.DodecahedronGeometry(0.8, 0);
  // Contato assado na pedra: face de baixo escurece (v16).
  {
    const pos = rockGeo.attributes.position as THREE.BufferAttribute;
    const cols = new Float32Array(pos.count * 3);
    for (let i = 0; i < pos.count; i++) {
      const k = 0.6 + 0.4 * Math.min(1, Math.max(0, (pos.getY(i) + 0.8) / 1.1));
      cols[i * 3] = k; cols[i * 3 + 1] = k; cols[i * 3 + 2] = k;
    }
    rockGeo.setAttribute('color', new THREE.BufferAttribute(cols, 3));
  }
  yield;
  const rockMesh = chunked(
    rockGeo,
    new THREE.MeshStandardMaterial({
      color: 0xffffff, flatShading: true, roughness: 1, vertexColors: true,
    }),
    rockSpots,
    { name: 'pedras', castShadow: true, receiveShadow: true, maxDistance: 500, impostor: true },
  );
  fillInstances(
    rockMesh,
    rockSpots,
    (p) => {
      const visual = rockVisualScale(p.scale);
      dummy.position.set(p.x, p.y + visual * 0.18, p.z);
      dummy.rotation.set(p.tint * 0.8, p.rotation, p.tint * 0.5);
      dummy.scale.set(visual, visual * (0.65 + p.tint * 0.4), visual);
    },
    (p) => tmpColor.setHSL(0.09, 0.08 + p.tint * 0.06, 0.42 + p.tint * 0.16).clone(),
  );

  // Impostor da pedra média/grande (v7); pequena some longe
  // pelo streaming, como grama. A imagem acompanha encolhimento,
  // queda e esgotamento pelo writeRock abaixo.
  let rockBillboards: BillboardInstances | null = null;

  // Encolhimento da pedra-fonte: rende aos poucos, perde pedaços e
  // só some ao esgotar; o colisor encolhe junto (fonte ≠ rendimento).
  const writeRock = (index: number, fraction: number): void => {
    const p = rockSpots[index];
    if (!p) return;
    const f = Math.max(0, Math.min(1, fraction));
    rockFractions[index] = f;
    // Mesmo esgotando, mantém um resto visível até o último pedaço.
    const visual = f <= 0 ? 0.0001 : rockVisualScale(p.scale, f);
    const body = rockBodies[index];
    dummy.position.set(p.x, p.y + visual * 0.18, p.z);
    dummy.rotation.set(
      p.tint * 0.8 + body.tiltX, p.rotation, p.tint * 0.5 + body.tiltZ,
    );
    dummy.scale.set(visual, visual * (0.65 + p.tint * 0.4), visual);
    dummy.updateMatrix();
    rockMesh.setMatrixAt(index, dummy.matrix);
    const collider = rockColliders[index];
    if (collider) {
      collider.x = p.x;
      collider.z = p.z;
      collider.radius = rockColliderRadius(p.scale, f);
      collider.topY = rockTopHeight(p, f) ?? undefined;
    }
    if (rockBillboards) {
      const height = Math.max(0.001, visual * 1.55 * (0.65 + p.tint * 0.4));
      rockBillboards.setTransform(
        index, p.x, p.y - height * 0.14, p.z,
        Math.max(0.001, visual * 2.05), height,
        f <= 0 || rockClass(p.scale) === 'pequena' ? 0 : 1,
      );
    }
  };
  const setRockFraction = (index: number, fraction: number): void => writeRock(index, fraction);
  const resetRock = (index: number): void => {
    const p = rockSpots[index];
    const origin = rockOrigins[index];
    if (!p || !origin) return;
    p.x = origin.x;
    p.y = origin.y;
    p.z = origin.z;
    rockBodies[index] = looseBodyAt(origin.x, origin.y, origin.z);
    writeRock(index, rockFractions[index]);
  };

  rockBillboards = new BillboardInstances(
    'pedra',
    rockSpots.map((p) => {
      const visual = rockVisualScale(p.scale);
      const height = visual * 1.55 * (0.65 + p.tint * 0.4);
      return {
        x: p.x, y: p.y - height * 0.14, z: p.z,
        width: visual * 2.05,
        height,
        color: tmpColor.setHSL(0.09, 0.1, 0.78 + p.tint * 0.12).clone(),
        seed: (p.tint * 9.31) % 1,
        alpha: rockClass(p.scale) === 'pequena' ? 0 : 1,
      };
    }),
    { name: 'pedras-billboard', depthWrite: true, renderOrder: 1 },
  );
  group.add(rockBillboards.group);
  const billboardSets = palmBillboards
    ? [treeBillboards, palmBillboards, rockBillboards]
    : [treeBillboards, rockBillboards];
  const modelImpostorSets = palmCanopies
    ? [trunks, canopies, palmCanopies, branches, rockMesh]
    : [trunks, canopies, branches, rockMesh];
  const setBillboardSettings = (distance: number, quality: number): void => {
    const band = Math.min(30, Math.max(12, distance * 0.3))
      * (1.18 - quality * 0.16);
    for (const set of modelImpostorSets) {
      set.setImpostorFade(distance, distance + band);
    }
    for (const set of billboardSets) {
      set.setFade(distance, distance + band, quality);
    }
  };
  setBillboardSettings(64, 1);

  yield;
  // --- Tufos de grama: 3 lâminas finas inclinadas em direções diferentes,
  // mescladas numa geometria só (continua um InstancedMesh, sem sombra).
  // Lê como tufo de grama low poly, não como pirâmide.
  // Mato não atravessa pedra: tufo que cairia dentro de uma pedra é
  // empurrado para a borda dela (sem consumir RNG; resto igual).
  const grassSpots = (yield* scatterSteps(
    grassTufts, rng, (h, s) => h > 0.8 && h < 18 && s < 0.72, [0.7, 1.5],
    (x, z, h) => brushDensity(x, z, h, clearings),
  ))
    .map((p) => {
      // Fora de pedra E de tronco: mato não atravessa nenhum dos dois.
      let out = pushOutOfRocks(p.x, p.z, rockSpots);
      out = pushOutOfTrees(out.x, out.z, treeSpots, 0.3);
      out = pushOutOfRocks(out.x, out.z, rockSpots);
      return out.x === p.x && out.z === p.z
        ? p
        : { ...p, x: out.x, z: out.z, y: terrainHeight(out.x, out.z) };
    });
  // Variedade de tufos (pedido do Thiago): 4 formas — número de
  // lâminas, altura, largura e inclinação diferentes — cada uma um
  // InstancedMesh com o mesmo material maleável. Escala por
  // instância também varia largura × altura separadas.
  const grassGeos = GRASS_VARIANTS.map((variant) => {
    const bladeGeos: THREE.BufferGeometry[] = [];
    for (let b = 0; b < variant.blades; b++) {
      const angle = b * ((Math.PI * 2) / variant.blades) + 0.5 + variant.height;
      const bladeHeight = variant.height * (0.82 + ((b * 37) % 10) / 28);
      const blade = new THREE.ConeGeometry(variant.width, bladeHeight, 4);
      blade.translate(0, bladeHeight / 2 - 0.03, 0);
      const m = new THREE.Matrix4().makeRotationFromEuler(
        new THREE.Euler(
          Math.sin(angle) * variant.tilt,
          0,
          -Math.cos(angle) * variant.tilt,
        ),
      );
      m.setPosition(Math.cos(angle) * 0.09, 0, Math.sin(angle) * 0.09);
      blade.applyMatrix4(m);
      bladeGeos.push(blade);
    }
    return mergeGeometries(bladeGeos);
  });
  // Grama MALEÁVEL: shader dobra a ponta das lâminas para longe do
  // jogador num raio curto (uniform atualizado por quadro). Custo
  // zero de CPU por instância; continua um InstancedMesh só.
  const grassUniforms = {
    uPlayerPos: { value: new THREE.Vector3(0, -100, 0) },
    uTime: { value: 0 },
    uShrinkNear: { value: 52 },
    uShrinkFar: { value: 72 },
  };
  const grassMat = new THREE.MeshStandardMaterial({ color: 0xffffff, flatShading: true, roughness: 1 });
  grassMat.onBeforeCompile = (shader) => {
    shader.uniforms.uPlayerPos = grassUniforms.uPlayerPos;
    shader.uniforms.uTime = grassUniforms.uTime;
    shader.uniforms.uShrinkNear = grassUniforms.uShrinkNear;
    shader.uniforms.uShrinkFar = grassUniforms.uShrinkFar;
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        '#include <common>\nuniform vec3 uPlayerPos;\nuniform float uTime;'
        + '\nuniform float uShrinkNear;\nuniform float uShrinkFar;',
      )
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        #ifdef USE_INSTANCING
          vec3 grassWorld = (modelMatrix * instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xyz;
          vec2 grassAway = grassWorld.xz - uPlayerPos.xz;
          float grassDist = length(grassAway);
          float grassBend = smoothstep(1.25, 0.12, grassDist)
            * clamp(position.y / 0.85, 0.0, 1.0);
          vec2 grassDir = grassDist > 0.001 ? grassAway / grassDist : vec2(1.0, 0.0);
          transformed.xz += grassDir * grassBend * 0.42;
          transformed.y -= grassBend * 0.16;
          transformed.x += sin(uTime * 1.7 + grassWorld.x * 0.8 + grassWorld.z * 0.6)
            * 0.02 * clamp(position.y / 0.85, 0.0, 1.0);
          // Corte por distância na GPU (v16): tufo longe encolhe
          // até sumir na base entre 52 e 72 m — sem piscada, sem
          // custo de CPU, e o bloco espacial nem desenha além disso.
          float grassCamDist = distance(grassWorld.xz, cameraPosition.xz);
          transformed *= 1.0 - smoothstep(uShrinkNear, uShrinkFar, grassCamDist);
        #endif`,
      );
  };
  const grassMeshes: Array<{
    mesh: ChunkedInstances;
    entries: Array<{ spot: Placement; instance: number }>;
  }> = [];
  for (let variant = 0; variant < GRASS_VARIANTS.length; variant++) {
    yield;
    const entries = grassSpots
      .map((spot, i) => ({ spot, i }))
      .filter(({ i }) => grassVariant(i) === variant)
      .map(({ spot }, instance) => ({ spot, instance }));
    const spots = entries.map((e) => e.spot);
    const mesh = chunked(grassGeos[variant], grassMat, spots, {
      name: `grama-${variant}`, maxDistance: 78,
    });
    grassMeshes.push({ mesh, entries });
    fillInstances(
      mesh,
      spots,
      (p) => {
        dummy.position.set(p.x, p.y - 0.05, p.z);
        // Assentado na encosta (normal do solo), com variação própria.
        dummy.quaternion.copy(groundAlignQuaternion(p.x, p.z, 0.6, p.rotation))
          .multiply(new THREE.Quaternion().setFromEuler(
            new THREE.Euler((p.tint - 0.5) * 0.25, 0, (p.tint - 0.5) * 0.25),
          ));
        // Largura e altura variam separadas por tufo.
        dummy.scale.set(
          p.scale * (0.8 + p.tint * 0.55),
          p.scale * (0.75 + ((p.tint * 7) % 1) * 0.7),
          p.scale * (0.8 + ((p.tint * 13) % 1) * 0.55),
        );
      },
      (p) => grassColor(p.y, p.tint),
    );
  }

  // Mato baixo rasteiro: camada esparsa (3.000, reduzida a pedido
  // do Thiago) e de tamanho uniforme cobrindo o chão (manchinhas
  // baixas), mesmo material maleável,
  // fora das pedras, RNG próprio para não mexer no resto do sorteio.
  const coverRng = makeRng(CONFIG.seed ^ 0x6a55);
  const coverSpots = (yield* scatterSteps(
    CONFIG.island.groundCover,
    coverRng,
    (h, s) => h > 0.7 && h < 18 && s < 0.72,
    [0.85, 1.1],
    (x, z, h) => brushDensity(x, z, h, clearings),
  )).map((p) => {
    let out = pushOutOfRocks(p.x, p.z, rockSpots, 0.05);
    out = pushOutOfTrees(out.x, out.z, treeSpots, 0.25);
    out = pushOutOfRocks(out.x, out.z, rockSpots, 0.05);
    return out.x === p.x && out.z === p.z
      ? p
      : { ...p, x: out.x, z: out.z, y: terrainHeight(out.x, out.z) };
  });
  yield;
  const coverGeos: THREE.BufferGeometry[] = [];
  for (let b = 0; b < 6; b++) {
    const angle = b * ((Math.PI * 2) / 6) + 0.3;
    const blade = new THREE.ConeGeometry(0.1, 0.3, 4);
    blade.translate(0, 0.12, 0);
    const m = new THREE.Matrix4().makeRotationFromEuler(
      new THREE.Euler(Math.sin(angle) * 0.62, 0, -Math.cos(angle) * 0.62),
    );
    m.setPosition(Math.cos(angle) * 0.16, 0, Math.sin(angle) * 0.16);
    blade.applyMatrix4(m);
    coverGeos.push(blade);
  }
  yield;
  const coverMesh = chunked(mergeGeometries(coverGeos), grassMat, coverSpots, {
    name: 'mato-baixo', maxDistance: 68,
  });
  fillInstances(
    coverMesh,
    coverSpots,
    (p) => {
      dummy.position.set(p.x, p.y - 0.03, p.z);
      dummy.quaternion.copy(groundAlignQuaternion(p.x, p.z, 0.75, p.rotation));
      dummy.scale.setScalar(p.scale);
    },
    (p) => grassColor(p.y, p.tint).multiplyScalar(0.92),
  );

  // Flores decorativas (não coletáveis): caule verde + cabeça
  // colorida, dois InstancedMesh. Cores variadas por instância —
  // branco, amarelo, rosa, roxo e laranja — espalhadas por bioma
  // baixo/médio, fora das pedras. A grama reduzida compensa.
  const flowerRng = makeRng(CONFIG.seed ^ 0xf10a);
  const flowerSpots = (yield* scatterSteps(
    CONFIG.island.decorativeFlowers,
    flowerRng,
    (h, s) => h > 0.9 && h < 16 && s < 0.65,
    [0.8, 1.25],
    (x, z, h) => brushDensity(x, z, h, clearings),
  )).map((p) => {
    let out = pushOutOfRocks(p.x, p.z, rockSpots, 0.05);
    out = pushOutOfTrees(out.x, out.z, treeSpots, 0.25);
    out = pushOutOfRocks(out.x, out.z, rockSpots, 0.05);
    return out.x === p.x && out.z === p.z
      ? p
      : { ...p, x: out.x, z: out.z, y: terrainHeight(out.x, out.z) };
  });
  yield;
  const stemGeo = new THREE.CylinderGeometry(0.016, 0.024, 0.34, 4);
  stemGeo.translate(0, 0.17, 0);
  yield;
  const stems = chunked(
    stemGeo,
    new THREE.MeshStandardMaterial({ color: 0x4c7a38, flatShading: true, roughness: 1 }),
    flowerSpots,
    { name: 'flores-caules', maxDistance: 85 },
  );
  fillInstances(stems, flowerSpots, (p) => {
    dummy.position.set(p.x, p.y - 0.02, p.z);
    dummy.quaternion.copy(groundAlignQuaternion(p.x, p.z, 0.55, p.rotation))
      .multiply(new THREE.Quaternion().setFromEuler(
        new THREE.Euler((p.tint - 0.5) * 0.3, 0, (p.tint - 0.5) * 0.3),
      ));
    dummy.scale.setScalar(p.scale);
  });
  const headGeo = new THREE.IcosahedronGeometry(0.085, 0);
  headGeo.scale(1, 0.72, 1);
  headGeo.translate(0, 0.37, 0);
  yield;
  const heads = chunked(
    headGeo,
    new THREE.MeshStandardMaterial({ color: 0xffffff, flatShading: true, roughness: 0.8 }),
    flowerSpots,
    { name: 'flores-decorativas', maxDistance: 85 },
  );
  const FLOWER_HUES = [0.13, 0.92, 0.78, 0.05, 0.0];
  fillInstances(
    heads,
    flowerSpots,
    (p) => {
      dummy.position.set(p.x, p.y - 0.02, p.z);
      dummy.quaternion.copy(groundAlignQuaternion(p.x, p.z, 0.55, p.rotation))
        .multiply(new THREE.Quaternion().setFromEuler(
          new THREE.Euler((p.tint - 0.5) * 0.3, 0, (p.tint - 0.5) * 0.3),
        ));
      dummy.scale.setScalar(p.scale);
    },
    (p) => {
      const hue = FLOWER_HUES[Math.floor(p.tint * FLOWER_HUES.length) % FLOWER_HUES.length];
      // Branco entra como saturação baixa no matiz amarelo.
      return p.tint > 0.94
        ? tmpColor.setHSL(0.13, 0.18, 0.92).clone()
        : tmpColor.setHSL(hue, 0.72, 0.62).clone();
    },
  );

  yield;
  // --- Objetos pequenos sem apoio caem (v13) -------------------------
  // Grama, mato baixo, flor decorativa e pedra do cenário são
  // corpos soltos: cavar embaixo tira o apoio e eles descem com
  // a escavação, tombam/rolam para o fundo ou para a borda
  // conforme o formato — planta tomba sem rolar, pedra pequena
  // rola e quica um pouco, matacão afunda e tomba sem rolar
  // longe. Nada flutua nem fica preso na célula.
  interface LooseEntry {
    kind: 'grama' | 'mato' | 'flor' | 'pedra';
    spot: Placement;
    body: LooseBody;
    originY: number;
    radius: number;
    options: LooseBodyOptions;
    active: boolean;
    write: () => void;
  }
  const looseEntries: LooseEntry[] = [];
  const tiltEuler = new THREE.Euler(0, 0, 0, 'YXZ');
  for (const { mesh, entries } of grassMeshes) {
    for (const { spot, instance } of entries) {
      const entry: LooseEntry = {
        kind: 'grama', spot, body: looseBodyAt(spot.x, spot.y, spot.z),
        originY: spot.y, radius: 0.24, active: false,
        options: { rollFactor: 0.12, restitution: 0, friction: 3, restTilt: 0.85 },
        write: () => {
          dummy.position.set(entry.body.x, entry.body.y - 0.05, entry.body.z);
          tiltEuler.set(
            entry.body.tiltX + (spot.tint - 0.5) * 0.25,
            spot.rotation,
            entry.body.tiltZ + (spot.tint - 0.5) * 0.25,
          );
          dummy.quaternion.setFromEuler(tiltEuler);
          dummy.scale.set(
            spot.scale * (0.8 + spot.tint * 0.55),
            spot.scale * (0.75 + ((spot.tint * 7) % 1) * 0.7),
            spot.scale * (0.8 + ((spot.tint * 13) % 1) * 0.55),
          );
          dummy.updateMatrix();
          mesh.setMatrixAt(instance, dummy.matrix);
        },
      };
      looseEntries.push(entry);
    }
  }
  coverSpots.forEach((spot, instance) => {
    const entry: LooseEntry = {
      kind: 'mato', spot, body: looseBodyAt(spot.x, spot.y, spot.z),
      originY: spot.y, radius: 0.26, active: false,
      options: { rollFactor: 0.18, restitution: 0, friction: 3, restTilt: 0.8 },
      write: () => {
        dummy.position.set(entry.body.x, entry.body.y - 0.03, entry.body.z);
        tiltEuler.set(entry.body.tiltX, spot.rotation, entry.body.tiltZ);
        dummy.quaternion.setFromEuler(tiltEuler);
        dummy.scale.setScalar(spot.scale);
        dummy.updateMatrix();
        coverMesh.setMatrixAt(instance, dummy.matrix);
      },
    };
    looseEntries.push(entry);
  });
  flowerSpots.forEach((spot, instance) => {
    const entry: LooseEntry = {
      kind: 'flor', spot, body: looseBodyAt(spot.x, spot.y, spot.z),
      originY: spot.y, radius: 0.18, active: false,
      options: { rollFactor: 0.08, restitution: 0, friction: 3.5, restTilt: 1.0 },
      write: () => {
        dummy.position.set(entry.body.x, entry.body.y - 0.02, entry.body.z);
        tiltEuler.set(
          entry.body.tiltX + (spot.tint - 0.5) * 0.3,
          spot.rotation,
          entry.body.tiltZ + (spot.tint - 0.5) * 0.3,
        );
        dummy.quaternion.setFromEuler(tiltEuler);
        dummy.scale.setScalar(spot.scale);
        dummy.updateMatrix();
        stems.setMatrixAt(instance, dummy.matrix);
        heads.setMatrixAt(instance, dummy.matrix);
      },
    };
    looseEntries.push(entry);
  });
  rockSpots.forEach((spot, index) => {
    const cls = rockClass(spot.scale);
    const entry: LooseEntry = {
      kind: 'pedra', spot, body: rockBodies[index],
      originY: spot.y, radius: Math.max(0.3, 0.62 * rockVisualScale(spot.scale)),
      active: false,
      options: cls === 'pequena'
        ? { rollFactor: 0.85, restitution: 0.22, friction: 1.6, restTilt: 1.2 }
        : cls === 'media'
          ? { rollFactor: 0.45, restitution: 0.12, friction: 2.4, restTilt: 0.7 }
          : { rollFactor: 0.22, restitution: 0.05, friction: 3.2, restTilt: 0.45 },
      write: () => {
        // x/y/z vivos da pedra acompanham o corpo: mira, colisor
        // e plataforma leem o lugar onde ela pousou.
        spot.x = entry.body.x;
        spot.y = entry.body.y;
        spot.z = entry.body.z;
        writeRock(index, rockFractions[index]);
      },
    };
    looseEntries.push(entry);
  });

  const sampleSupport = (
    entry: LooseEntry,
    groundHeightAt: (x: number, z: number) => number,
    depressionAt: (x: number, z: number) => number,
  ) => {
    const { x, z } = entry.body;
    const depCenter = depressionAt(x, z);
    let depMax = depCenter;
    let depSum = depCenter;
    let unsupported = depCenter > 0.12 ? 1 : 0;
    let groundMin = groundHeightAt(x, z);
    let ux = 0;
    let uz = 0;
    const samples = 8;
    for (let i = 0; i < samples; i++) {
      const a = (i / samples) * Math.PI * 2;
      const sx = x + Math.cos(a) * entry.radius;
      const sz = z + Math.sin(a) * entry.radius;
      const dep = depressionAt(sx, sz);
      depMax = Math.max(depMax, dep);
      depSum += dep;
      groundMin = Math.min(groundMin, groundHeightAt(sx, sz));
      if (dep > 0.12) {
        unsupported++;
        ux += Math.cos(a);
        uz += Math.sin(a);
      }
    }
    return {
      depCenter, depMax,
      depAvg: depSum / (samples + 1),
      unsupportedFraction: unsupported / (samples + 1),
      groundCenter: groundHeightAt(x, z),
      groundMin,
      unsupportedDir: { x: ux, z: uz },
    };
  };

  // Grade dos objetos soltos pela origem (v25): escavar só acorda
  // a vizinhança do golpe; quem já está caindo continua no conjunto
  // ativo até pousar, sem varrer a ilha inteira a cada quadro.
  const looseGrid = new PointGrid(
    looseEntries.map((entry) => ({ x: entry.spot.x, z: entry.spot.z, entry })),
    6,
  );
  const activeLoose = new Set<LooseEntry>();
  const updateExcavation = (
    dt: number,
    groundHeightAt: (x: number, z: number) => number,
    depressionAt: (x: number, z: number) => number,
    center?: { x: number; z: number } | null,
  ): void => {
    const candidates = new Set<LooseEntry>(activeLoose);
    if (center) {
      looseGrid.forEachNear(center.x, center.z, 4.5, ({ entry }) => {
        if (Math.hypot(entry.body.x - center.x, entry.body.z - center.z) <= 3.2) {
          candidates.add(entry);
        }
      });
    } else {
      for (const entry of looseEntries) candidates.add(entry);
    }
    for (const entry of candidates) {
      const support = sampleSupport(entry, groundHeightAt, depressionAt);
      const buried = entry.body.y < support.groundCenter - 0.05;
      if (!entry.active) {
        if (support.depMax <= 0.12 && !buried
          && entry.body.y <= support.groundCenter + 0.05) continue;
        entry.active = true;
        activeLoose.add(entry);
        entry.body.settled = false;
        // Apoio parcial: tomba para o lado que perdeu o solo.
        const dir = support.unsupportedDir;
        const len = Math.hypot(dir.x, dir.z);
        if (len > 0.1 && support.unsupportedFraction < 0.75) {
          entry.body.tiltVx += (dir.z / len) * 1.4;
          entry.body.tiltVz += -(dir.x / len) * 1.4;
          entry.body.vx += (dir.x / len) * 0.22 * entry.options.rollFactor;
          entry.body.vz += (dir.z / len) * 0.22 * entry.options.rollFactor;
        }
      }
      // Pedra grande com maioria da base apoiada: afunda e
      // inclina um pouco, sem cair — o resto da base segura.
      if (entry.kind === 'pedra' && support.depCenter <= 0.12
        && support.unsupportedFraction < 0.5 && !entry.body.airborne) {
        const targetY = entry.originY - support.depAvg * 0.3;
        entry.body.y += (targetY - entry.body.y) * Math.min(1, dt * 5);
        const dir = support.unsupportedDir;
        const len = Math.hypot(dir.x, dir.z) || 1;
        const tilt = Math.min(0.2, support.depAvg * 0.35);
        entry.body.tiltX += ((dir.z / len) * tilt - entry.body.tiltX)
          * Math.min(1, dt * 5);
        entry.body.tiltZ += ((-(dir.x / len)) * tilt - entry.body.tiltZ)
          * Math.min(1, dt * 5);
        entry.write();
        if (Math.abs(entry.body.y - targetY) < 0.01) { entry.active = false; activeLoose.delete(entry); }
        continue;
      }
      const e = 0.35;
      const gradient = {
        x: (groundHeightAt(entry.body.x + e, entry.body.z)
          - groundHeightAt(entry.body.x - e, entry.body.z)) / (2 * e),
        z: (groundHeightAt(entry.body.x, entry.body.z + e)
          - groundHeightAt(entry.body.x, entry.body.z - e)) / (2 * e),
      };
      const floor = entry.kind === 'pedra'
        ? Math.min(support.groundCenter, support.groundMin + entry.radius * 0.3)
        : Math.min(support.groundCenter, support.groundMin + 0.06);
      stepLooseBody(entry.body, dt, floor, gradient, entry.options);
      entry.write();
      if (entry.body.settled && !entry.body.airborne) { entry.active = false; activeLoose.delete(entry); }
    }
  };

  const settleExcavationSteps = function* (
    groundHeightAt: (x: number, z: number) => number,
    depressionAt: (x: number, z: number) => number,
  ): Generator<void, void> {
    let settled = 0;
    for (const entry of looseEntries) {
      if (++settled % 160 === 0) yield;
      const support = sampleSupport(entry, groundHeightAt, depressionAt);
      if (support.depMax <= 0.12) continue;
      const floor = entry.kind === 'pedra'
        ? Math.min(support.groundCenter, support.groundMin + entry.radius * 0.3)
        : Math.min(support.groundCenter, support.groundMin + 0.06);
      entry.body.y = floor;
      const dir = support.unsupportedDir;
      const len = Math.hypot(dir.x, dir.z) || 1;
      const tilt = Math.min(entry.options.restTilt, support.depAvg * 0.5);
      entry.body.tiltX = (dir.z / len) * tilt;
      entry.body.tiltZ = -(dir.x / len) * tilt;
      entry.body.settled = true;
      entry.active = false;
      entry.write();
    }
  };
  const settleExcavation = (
    groundHeightAt: (x: number, z: number) => number,
    depressionAt: (x: number, z: number) => number,
  ): void => {
    const steps = settleExcavationSteps(groundHeightAt, depressionAt);
    let step = steps.next();
    while (!step.done) step = steps.next();
  };

  return {
    group,
    colliders,
    treeSpots,
    setTreeFelled,
    shakeTree,
    rockSpots,
    rockColliders,
    setRockFraction,
    updateCulling: (camPos: THREE.Vector3, force = false): number => {
      // Amortização (v4): poucos conjuntos por quadro em
      // rodízio, orçamento global de trocas de bloco — o
      // gerenciamento inteiro nunca cai num quadro só.
      // Abertura/menu (force) aplica tudo de uma vez.
      if (force) {
        let applied = 0;
        for (const set of chunkedSets) {
          applied += set.updateVisibility(camPos, Infinity);
        }
        for (const set of billboardSets) {
          applied += set.updateVisibility(camPos, true);
        }
        return applied;
      }
      let applied = 0;
      const perFrame = Math.min(6, chunkedSets.length);
      for (let i = 0; i < perFrame; i++) {
        const set = chunkedSets[cullingCursor % chunkedSets.length];
        cullingCursor++;
        applied += set.updateVisibility(camPos, 2);
      }
      for (const set of billboardSets) {
        applied += set.updateVisibility(camPos);
      }
      return applied;
    },
    setDrawDistanceScale: (scale: number): void => {
      for (const set of chunkedSets) set.setDistanceScale(scale);
    },
    setBillboardSettings,
    setBillboardTint: (color: THREE.Color): void => {
      for (const set of billboardSets) set.setTint(color, 1);
    },
    setSeasonTint: (tint: readonly [number, number, number]): void => {
      // Estação tinge copa e grama/mato (v12): primavera viva,
      // verão fechado, outono dourado, inverno apagado.
      canopyMat.color.setRGB(tint[0], tint[1], tint[2]);
      grassMat.color.setRGB(tint[0], tint[1], tint[2]);
    },
    setGrassRange: (near: number, far: number): void => {
      grassUniforms.uShrinkNear.value = near;
      grassUniforms.uShrinkFar.value = far;
    },
    updateGrass: (playerPos: THREE.Vector3, time: number): void => {
      grassUniforms.uPlayerPos.value.copy(playerPos);
      grassUniforms.uTime.value = time;
    },
    updateExcavation,
    settleExcavation,
    settleExcavationSteps,
    resetRock,
  };
}

/** Altura do chão para colisão, já limitada ao fundo do mar. */
export function groundHeight(
  x: number,
  z: number,
  depressionAt?: (x: number, z: number) => number,
): number {
  const depth = depressionAt ? depressionAt(x, z) : 0;
  return clamp(terrainHeight(x, z) - depth, -SEABED_MAX_DEPTH, 60);
}
