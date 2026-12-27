import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { clone as cloneSkeleton } from 'three/examples/jsm/utils/SkeletonUtils.js';
import type { AnimalSex, Species } from './animals';
import { catCollarNeckFollow } from './animal-bonds';

import caranguejoUrl from './assets/bicho-caranguejo.glb?url';
import gaivotaUrl from './assets/bicho-gaivota.glb?url';
import tartarugaUrl from './assets/bicho-tartaruga.glb?url';
import porcoUrl from './assets/bicho-porco.glb?url';
import peixeUrl from './assets/bicho-peixe.glb?url';
import lagartoUrl from './assets/bicho-lagarto.glb?url';
import cabraUrl from './assets/bicho-cabra.glb?url';
import garcaUrl from './assets/bicho-garca.glb?url';
import borboletaUrl from './assets/bicho-borboleta.glb?url';
import oncaUrl from './assets/bicho-onca.glb?url';
import javaliUrl from './assets/bicho-javali.glb?url';
import cachorroUrl from './assets/bicho-cachorro.glb?url';
import gatoUrl from './assets/bicho-gato.glb?url';
import papagaioUrl from './assets/bicho-papagaio.glb?url';
import cobraUrl from './assets/bicho-cobra.glb?url';
import macacoUrl from './assets/bicho-macaco.glb?url';
import boiUrl from './assets/bicho-boi.glb?url';
import vacaUrl from './assets/bicho-vaca.glb?url';

/**
 * Bichos importados (Camada 7 · v14): mesmo tratamento dos
 * moradores para TODOS os bichos terrestres — modelo livre
 * animado, licença conferida, enxugado por
 * scripts/enxugar-bichos.py e custo medido. O procedural de
 * wildlife.ts continua como reserva (se o GLB falhar, o bicho
 * nasce procedural) e como carcaça (carne/esqueleto por
 * espécie); percepção, comportamento, caça e sons não mudam.
 *
 * Fontes, todas CC0 conferidas nas páginas dos autores:
 * - Quaternius (quaternius.com): Pig, Sheep e peixe via Poly
 *   Pizza (Public Domain CC0 em cada página); Bull, Cow e
 *   ShibaInu do "Ultimate Animated Animal Pack" (CC0 na página
 *   do pacote no Poly Pizza).
 * - Kit Fauna Ameaçada Low Poly (CC0 1.0, LICENSE no
 *   repositório github.com/kayquer/kit-fauna-ameacada-lowpoly),
 *   versões animadas: caranguejo-amarelo, albatroz-real
 *   (gaivota), tartaruga-verde, calango (lagarto),
 *   soco-boi-escuro (garça), borboleta-azul, onça-pintada,
 *   queixada (javali), gato-maracajá (gato),
 *   papagaio-de-peito-roxo, jararaca-pintada (cobra) e
 *   macaco-prego.
 *
 * Escala (v15, defeito do Thiago: "animais gigantescos"):
 * alvos rebaixados para o porte real ao lado de um morador de
 * ~1,7 m. Na v18 entraram os números EXATOS que ele regulou
 * no editor de bichos comparando ao NPC de 1,72 m
 * (bichos-thiago-2026-12-27.json): cachorro 0,7779 m, boi
 * 1,4738 m, gato 0,2931 m e as espécies de comprimento bem
 * pequenas que ele deixou perto do mínimo do editor
 * (caranguejo 0,0045 m, cobra 0,011 m, macaco 0,0204 m…).
 * Peixe veio com fator 1 (não ajustado) e ficou 0,5 m.
 * Colisão/alcance de caça não mudam.
 *
 * Sexo (desenho do Thiago): só boi/vaca troca o modelo; o
 * restante muda detalhe — fêmea um pouco menor e de tom mais
 * claro, macho de tom mais fechado; cachorro e gato ganham
 * coleira (azul no macho, vermelha na fêmea), cabra macho
 * (bode) ganha chifres maiores e barba, papagaia é mais
 * apagada, cobra fêmea é mais grossa.
 *
 * Animação por código (v21, defeitos apontados pelo Thiago):
 * garça e papagaio só têm clipe de cabeça (voavam de asas
 * fechadas, em pé), macaco/cobra/caranguejo só têm morph de
 * respiração de ~2% (deslizavam travados) e a passada do gato
 * era curta demais para ler. Esses seis ganham animação
 * procedural sobre a geometria/nós do próprio modelo — asa
 * batendo e corpo horizontal no voo, perna alternando no
 * chão, cobra esticando em S, patinha do caranguejo em
 * sequência — presa à fase real da passada. O galho do
 * modelo do papagaio (material madeira_escura) some.
 */

type ClipRole = 'idle' | 'walk' | 'run' | 'eat' | 'attack';

interface ModelDef {
  url: string;
  /** Altura alvo do modelo em pé (m), antes da escala do indivíduo. */
  height?: number;
  /** Comprimento alvo (m) para quem é comprido, não alto. */
  length?: number;
  /** Correção de rumo: fauna nasce de cabeça para −Z, jogo é +Z. */
  yaw: number;
  clips: Partial<Record<ClipRole, string>>;
  /** Velocidade (m/s) em que o clipe de andar casa com o passo. */
  walkClipSpeed: number;
  runClipSpeed: number;
  /** Balanço corporal por código quando o modelo não tem clipe de andar. */
  bodyBob?: number;
}

const FAUNA = Math.PI;
const QUATERNIUS = 0;

const MODELS: Record<string, ModelDef> = {
  caranguejo: {
    url: caranguejoUrl, length: 0.0045, yaw: FAUNA,
    clips: { idle: 'Repouso', walk: 'Explorar', run: 'Explorar' },
    walkClipSpeed: 0.55, runClipSpeed: 2.4,
  },
  gaivota: {
    url: gaivotaUrl, length: 0.0263, yaw: FAUNA,
    clips: { idle: 'Repouso', walk: 'Bater asas', run: 'Bater asas' },
    walkClipSpeed: 0.8, runClipSpeed: 7.8,
  },
  tartaruga: {
    url: tartarugaUrl, length: 0.0126, yaw: FAUNA,
    clips: { idle: 'Repouso', walk: 'Nadar', run: 'Nadar' },
    walkClipSpeed: 0.35, runClipSpeed: 1,
  },
  porco: {
    url: porcoUrl, height: 0.8061, yaw: QUATERNIUS,
    clips: {
      idle: 'Idle', walk: 'Walk', run: 'Run',
      eat: 'Idle_Eating', attack: 'Headbutt',
    },
    walkClipSpeed: 1.1, runClipSpeed: 5.9,
  },
  peixe: {
    url: peixeUrl, length: 0.5, yaw: FAUNA,
    clips: { idle: 'Swim', walk: 'Swim', run: 'Swim' },
    walkClipSpeed: 1.2, runClipSpeed: 4.5,
  },
  lagarto: {
    url: lagartoUrl, length: 0.0202, yaw: FAUNA,
    clips: { idle: 'Repouso', walk: 'Mover cauda', run: 'Mover cauda' },
    walkClipSpeed: 0.75, runClipSpeed: 4.2, bodyBob: 0.5,
  },
  cabra: {
    url: cabraUrl, height: 0.7464, yaw: QUATERNIUS,
    clips: {
      idle: 'Idle', walk: 'Walk', run: 'Run',
      eat: 'Idle_Eating', attack: 'Headbutt',
    },
    walkClipSpeed: 1.15, runClipSpeed: 6.4,
  },
  garca: {
    url: garcaUrl, height: 0.8319, yaw: FAUNA,
    clips: { idle: 'Observar', walk: 'Observar', run: 'Observar' },
    walkClipSpeed: 0.65, runClipSpeed: 8.4, bodyBob: 0.35,
  },
  borboleta: {
    url: borboletaUrl, length: 0.0121, yaw: FAUNA,
    clips: { idle: 'Bater asas', walk: 'Bater asas', run: 'Bater asas' },
    walkClipSpeed: 1.25, runClipSpeed: 2.6,
  },
  onca: {
    url: oncaUrl, height: 0.6553, yaw: FAUNA,
    clips: { idle: 'Repouso', walk: 'Caminhar', run: 'Caminhar' },
    // v22/v23: sem clipe de correr, o Caminhar acompanha sem
    // vibrar; o galope legível é o procedural da coluna/pernas.
    walkClipSpeed: 1.5, runClipSpeed: 4.2,
  },
  javali: {
    url: javaliUrl, height: 0.6535, yaw: FAUNA,
    clips: { idle: 'Repouso', walk: 'Caminhar', run: 'Caminhar' },
    walkClipSpeed: 1.15, runClipSpeed: 6.6,
  },
  cachorro: {
    url: cachorroUrl, height: 0.7779, yaw: QUATERNIUS,
    clips: {
      idle: 'Idle', walk: 'Walk', run: 'Gallop',
      eat: 'Eating', attack: 'Attack',
    },
    // v22: Gallop (0,54 s) no ritmo da passada longa da fuga.
    walkClipSpeed: 1.5, runClipSpeed: 4.85,
  },
  gato: {
    url: gatoUrl, height: 0.2931, yaw: FAUNA,
    clips: { idle: 'Repouso', walk: 'Caminhar', run: 'Caminhar' },
    // v22/v23: idem onça — Caminhar sem vibrar + galope por
    // código com coluna alongando/encolhendo (v23).
    walkClipSpeed: 1.05, runClipSpeed: 3.4,
  },
  papagaio: {
    url: papagaioUrl, height: 0.3116, yaw: FAUNA,
    clips: { idle: 'Observar', walk: 'Observar', run: 'Observar' },
    walkClipSpeed: 0.55, runClipSpeed: 8.8, bodyBob: 0.6,
  },
  cobra: {
    url: cobraUrl, length: 0.011, yaw: FAUNA,
    clips: { idle: 'Repouso', walk: 'Ondular', run: 'Ondular' },
    walkClipSpeed: 0.7, runClipSpeed: 3.4,
  },
  macaco: {
    url: macacoUrl, height: 0.0204, yaw: FAUNA,
    clips: { idle: 'Respirar', walk: 'Respirar', run: 'Respirar' },
    walkClipSpeed: 1.35, runClipSpeed: 6.4, bodyBob: 1,
  },
  boi: {
    url: boiUrl, height: 1.4738, yaw: QUATERNIUS,
    clips: {
      idle: 'Idle', walk: 'Walk', run: 'Gallop',
      eat: 'Eating', attack: 'Attack_Headbutt',
    },
    walkClipSpeed: 0.95, runClipSpeed: 5.6,
  },
  vaca: {
    url: vacaUrl, height: 1.4703, yaw: QUATERNIUS,
    clips: {
      idle: 'Idle', walk: 'Walk', run: 'Gallop',
      eat: 'Eating', attack: 'Attack_Headbutt',
    },
    walkClipSpeed: 0.95, runClipSpeed: 5.6,
  },
};

/** Espécies do editor de tamanho (v16): tamanho atual no jogo,
 * para o Thiago regular comparando ao NPC e exportar JSON —
 * nada aqui muda até ele mandar aplicar os números dele. */
export const ANIMAL_SIZE_SPECIES: Array<{
  key: string; label: string;
  kind: 'altura' | 'comprimento'; current: number;
}> = [
  ['caranguejo', 'Caranguejo'], ['gaivota', 'Gaivota'],
  ['tartaruga', 'Tartaruga'], ['porco', 'Porco do mato'],
  ['peixe', 'Peixe'], ['lagarto', 'Lagarto'], ['cabra', 'Cabra/bode'],
  ['garca', 'Garça'], ['borboleta', 'Borboleta'], ['onca', 'Onça'],
  ['javali', 'Javali'], ['cachorro', 'Cachorro/cadela'],
  ['gato', 'Gato/gata'], ['papagaio', 'Papagaio/papagaia'],
  ['cobra', 'Cobra'], ['macaco', 'Macaco/macaca'],
  ['boi', 'Boi'], ['vaca', 'Vaca'],
].map(([key, label]) => {
  const def = MODELS[key];
  return {
    key, label,
    kind: def.height ? 'altura' as const : 'comprimento' as const,
    current: def.height ?? def.length ?? 1,
  };
});

/** Chave do modelo: boi/vaca são os únicos com modelo por sexo. */
export function animalModelKey(species: Species, sex: AnimalSex): string {
  return species === 'boi' && sex === 'femea' ? 'vaca' : species;
}

interface Template {
  scene: THREE.Group;
  clips: THREE.AnimationClip[];
  size: THREE.Vector3;
  min: THREE.Vector3;
  triangles: number;
}

const templates = new Map<string, Template>();
let loadPromise: Promise<void> | null = null;
let loadFailed = false;

/** Carrega todos os modelos uma vez; falha vira reserva procedural. */
export function loadAnimalModels(): Promise<void> {
  if (!loadPromise) {
    const loader = new GLTFLoader();
    loadPromise = Promise.all(
      Object.entries(MODELS).map(async ([key, def]) => {
        const gltf = await loader.loadAsync(def.url);
        // Preciso, pelos vértices: a caixa pré-computada do
        // loader vem errada nos modelos morph quantizados
        // (min/max real × escala de normalização) e a escala
        // do bicho saía fora do tamanho regulado (v21).
        const box = new THREE.Box3().setFromObject(gltf.scene, true);
        let triangles = 0;
        gltf.scene.traverse((obj) => {
          const mesh = obj as THREE.Mesh;
          if (mesh.isMesh) {
            const geo = mesh.geometry as THREE.BufferGeometry;
            triangles += (geo.index
              ? geo.index.count
              : geo.attributes.position.count) / 3;
          }
        });
        templates.set(key, {
          scene: gltf.scene as THREE.Group,
          clips: gltf.animations,
          size: box.getSize(new THREE.Vector3()),
          min: box.min.clone(),
          triangles: Math.round(triangles),
        });
      }),
    ).then(() => undefined).catch(() => {
      loadFailed = true;
    });
  }
  return loadPromise;
}

export function animalModelsReady(): boolean {
  return !loadFailed && templates.size === Object.keys(MODELS).length;
}

export interface ImportedAnimalState {
  speed: number;
  walkSpeed: number;
  fleeSpeed: number;
  state: string;
  alert: number;
  distracted: boolean;
  flying: boolean;
  swimming: boolean;
  phase: number;
  elapsed: number;
}

export interface ImportedAnimalVisual {
  group: THREE.Group;
  triangles: number;
  /** Coleira desenhada neste indivíduo (só com dono, v24). */
  hasCollar: boolean;
  update: (dt: number, state: ImportedAnimalState) => void;
  setFlash: (flash: boolean, singed: number) => void;
  setCarcassStage: (stage: string) => void;
  /** Ajuste fino da coleira (editor de bichos, v16). */
  setCollarAdjust: (adjust: AnimalCollarAdjust) => void;
}

/**
 * Ajuste da coleira do cachorro/gato (editor, v16): desloca
 * em fração da altura do bicho e escala/inclina o aro. O jogo
 * usa o padrão zerado até o Thiago regular e colar o JSON.
 */
export interface AnimalCollarAdjust {
  altura: number;
  frente: number;
  tamanho: number;
  inclinacao: number;
}

export const DEFAULT_COLLAR_ADJUST: AnimalCollarAdjust = {
  altura: 0, frente: 0, tamanho: 1, inclinacao: 0,
};

/**
 * Coleira aplicada no jogo (v19, números exatos do Thiago no
 * editor de bichos): cachorro e gato inteiros, como ele
 * regulou de novo com a faixa de posição maior.
 */
export const COLLAR_ADJUST_APPLIED: Record<string, AnimalCollarAdjust> = {
  cachorro: { altura: -0.09, frente: -0.06, tamanho: 0.81, inclinacao: 0.96 },
  gato: { altura: 0.37, frente: 1.14, tamanho: 1.04, inclinacao: -1.71 },
};

/**
 * Espécies com animação procedural sobre a geometria (v21):
 * o modelo importado não traz clipe de andar/voar legível —
 * garça/papagaio só giram a cabeça, macaco/cobra/caranguejo
 * só respiram por morph. A deformação é por vértice, em
 * coordenadas locais do modelo (cabeça para −Z), com máscara
 * por material/posição, e mistura suave ao começar/parar.
 */
const DEFORM_SPECIES = new Set([
  'garca', 'papagaio', 'macaco', 'cobra', 'caranguejo',
  // v23: gato/onça deformam só o rig_corpo (coluna flexível
  // do galope); as pernas continuam nós rígidos animados.
  'gato', 'onca',
]);

interface DeformPart {
  attr: THREE.BufferAttribute;
  base: Float32Array;
  offset: THREE.Vector3;
  mats: string[];
}

interface DeformCtx {
  phase: number;
  elapsed: number;
  /** 0 parado … 1 andando/correndo/nadando. */
  move: number;
  /** 0 no chão … 1 voando. */
  fly: number;
  /** 0 andando … 1 galope cheio (gato/onça, v23). */
  run: number;
}

const clamp01 = (v: number) => Math.max(0, Math.min(1, v));
const smooth = (a: number, b: number, v: number) => {
  const t = clamp01((v - a) / (b - a));
  return t * t * (3 - 2 * t);
};

/** Bate a asa: gira os vértices laterais em torno do ombro. */
function flapWing(
  p: number[], shoulderY: number, angle: number, weight: number,
): void {
  if (weight <= 0 || angle === 0) return;
  const side = p[0] >= 0 ? 1 : -1;
  const sx = side * 0.055;
  const dx = p[0] - sx;
  const dy = p[1] - shoulderY;
  const a = side * angle;
  const cos = Math.cos(a);
  const sin = Math.sin(a);
  const nx = sx + dx * cos - dy * sin;
  const ny = shoulderY + dx * sin + dy * cos;
  p[0] += (nx - p[0]) * weight;
  p[1] += (ny - p[1]) * weight;
}

/**
 * Deita o corpo para o voo: gira o que está acima do quadril
 * para a frente (cabeça desce para −Z, cauda sobe), em vez
 * de voar em pé como estava no chão.
 */
function bendToFlight(
  p: number[], pivotY: number, pivotZ: number,
  angle: number, weight: number,
): void {
  if (weight <= 0 || angle === 0) return;
  const a = angle * weight;
  const dy = p[1] - pivotY;
  const dz = p[2] - pivotZ;
  const cos = Math.cos(a);
  const sin = Math.sin(a);
  p[1] = pivotY + dy * cos + dz * sin;
  p[2] = pivotZ - dy * sin + dz * cos;
}

/** Deforma um vértice (p = [x, y, z] local) da espécie. */
function deformVertex(
  species: Species, mat: string, p: number[], ctx: DeformCtx,
): void {
  const { phase, move, fly } = ctx;
  const ground = move * (1 - fly);
  if (species === 'gato' || species === 'onca') {
    // Galope felino (v23, defeito do Thiago: gato correndo
    // continuava igual ao andar): como o Gallop do cachorro,
    // mas com a coluna trabalhando — estica e afina na pose
    // estendida (frente para a frente, trás para trás) e
    // encolhe arqueando o dorso na pose recolhida (pernas
    // sob o corpo). Sem isso o tronco rígido lia deslizando,
    // por mais que as pernas girassem.
    const run = ctx.run * move;
    if (run <= 0) return;
    const cat = species === 'gato';
    const centerZ = cat ? -0.16 : -0.02;
    const halfLen = cat ? 0.34 : 0.32;
    const spineY = cat ? 0.21 : 0.32;
    const heightLocal = cat ? 0.325 : 0.426;
    const extension = Math.sin(phase); // +1 estendido, −1 recolhido
    const gathered = Math.max(0, -extension) ** 1.15;
    const stretched = Math.max(0, extension);
    const along = (p[2] - centerZ) / halfLen;
    const bell = Math.max(0, 1 - along * along);
    const topW = smooth(0.3, 0.78, p[1] / heightLocal);
    // Alongamento da coluna em torno do centro do tronco.
    p[2] = centerZ + (p[2] - centerZ)
      * (1 + (cat ? 0.2 : 0.15) * run * extension);
    // Estendido afina; recolhido engrossa de leve (volume).
    p[0] *= 1 - 0.07 * run * extension + 0.035 * run * gathered;
    p[1] = spineY + (p[1] - spineY)
      * (1 - 0.06 * run * extension + 0.05 * run * gathered);
    // Dorso arqueia no recolhido e achata/mergulha no estendido,
    // com inclinação do tronco acompanhando a passada.
    p[1] += ((cat ? 0.06 : 0.055) * gathered
      - 0.014 * stretched) * bell * topW * run;
    p[1] += Math.sin(phase + 0.55) * 0.05 * (p[2] - centerZ)
      * topW * run;
    if (cat) {
      // Cabeça e cauda moram na mesma malha do corpo.
      if (p[2] < -0.34) {
        p[1] += Math.sin(phase + 0.8) * 0.018 * run;
      }
      if (p[2] > 0.1) {
        const tailW = smooth(0.1, 0.48, p[2]);
        p[0] += Math.sin(phase - 0.9) * 0.028 * tailW * run;
        p[1] += Math.sin(phase - 0.4) * 0.02 * tailW * run;
      }
    }
    return;
  }
  if (species === 'garca') {
    // Asa (lateral do tronco): abre e bate no voo, recolhe no chão.
    if (mat !== 'verde_oliva' && Math.abs(p[0]) > 0.055
      && p[1] > 0.24 && p[1] < 0.7 && p[2] > -0.06) {
      const angle = fly * (1.3 + Math.sin(phase) * 0.55)
        + ground * Math.sin(phase * 2) * 0.08;
      flapWing(p, 0.6, angle, smooth(0.055, 0.11, Math.abs(p[0])));
      p[0] *= 1 + fly * 0.4 * smooth(0.055, 0.11, Math.abs(p[0]));
    }
    // Perna (verde_oliva): alterna no chão, estica para trás no voo.
    if (mat === 'verde_oliva') {
      const legW = clamp01((0.37 - p[1]) / 0.37);
      const sidePhase = phase + (p[0] >= 0 ? 0 : Math.PI);
      p[2] += Math.sin(sidePhase) * 0.16 * legW * ground;
      p[1] += Math.max(0, Math.cos(sidePhase)) * 0.05 * legW * ground;
      if (fly > 0) {
        const a = fly * 1.45 * legW;
        const dy = p[1] - 0.36;
        const dz = p[2] - 0.08;
        p[1] = 0.36 + dy * Math.cos(a) + dz * Math.sin(a);
        p[2] = 0.08 - dy * Math.sin(a) + dz * Math.cos(a);
      }
    }
    bendToFlight(p, 0.34, 0.14, 0.85 * fly, smooth(0.32, 0.58, p[1]));
    return;
  }
  if (species === 'papagaio') {
    if (mat === 'madeira_escura') return; // galho: material oculto
    // Asa lateral colorida: abre e bate no voo.
    if (mat !== 'cinza' && mat !== 'verde_limao'
      && Math.abs(p[0]) > 0.07 && p[1] > 0.28 && p[1] < 0.78) {
      const angle = fly * (1.35 + Math.sin(phase) * 0.6)
        + ground * Math.sin(phase * 2) * 0.12;
      flapWing(p, 0.64, angle, smooth(0.07, 0.14, Math.abs(p[0])));
      p[0] *= 1 + fly * 0.4 * smooth(0.07, 0.14, Math.abs(p[0]));
    }
    // Pé (cinza): alterna no chão, recolhe para trás no voo.
    if (mat === 'cinza') {
      const sidePhase = phase + (p[0] >= 0 ? 0 : Math.PI);
      p[2] += Math.sin(sidePhase) * 0.035 * ground + fly * 0.12;
      p[1] += Math.max(0, Math.cos(sidePhase)) * 0.02 * ground
        - fly * 0.03;
    }
    // Cauda (verde_limao): abre em leque no voo, balança no chão.
    if (mat === 'verde_limao') {
      p[0] *= 1 + fly * 0.5;
      p[2] += fly * 0.05;
      p[0] += Math.sin(phase) * 0.012 * ground;
    }
    bendToFlight(p, 0.4, 0.05, 0.95 * fly, smooth(0.36, 0.62, p[1]));
    return;
  }
  if (species === 'macaco') {
    // Membro (baixo e lateral): passada diagonal, como quadrúpede.
    const limbW = smooth(0.025, 0.06, Math.abs(p[0]))
      * clamp01((0.17 - p[1]) / 0.17);
    if (limbW > 0 && p[2] < 0.16 && move > 0) {
      const front = p[2] < -0.12;
      const diag = (front === (p[0] < 0)) ? 0 : Math.PI;
      p[2] += Math.sin(phase + diag) * 0.085 * limbW * move;
      p[1] += Math.max(0, Math.cos(phase + diag)) * 0.04 * limbW * move;
    }
    // Cauda (castanho, atrás e alta): balança com a passada.
    if (mat === 'castanho' && p[2] > 0.1) {
      const tailW = clamp01((p[2] - 0.1) / 0.34);
      p[0] += Math.sin(phase * 0.5 + ctx.elapsed * 1.4)
        * 0.035 * tailW * (0.3 + 0.7 * move);
    }
    // Cabeça acompanha a passada.
    if (p[2] < -0.3) p[1] += Math.sin(phase * 2) * 0.01 * move;
    return;
  }
  if (species === 'cobra') {
    if (move <= 0) return;
    // Enrolada em repouso; andando, estica e ondula em S com
    // onda viajando da cabeça para a cauda.
    const headW = smooth(0.2, 0.35, p[1]);
    const stretchedZ = p[2] * (1 + 1.1 * move);
    const envelope = clamp01(1 - (stretchedZ / 1.15) ** 2);
    const wave = Math.sin(stretchedZ * 4.6 - phase * 2.2)
      * 0.17 * move * envelope;
    p[0] = p[0] * (1 - 0.68 * move) + wave;
    p[2] = stretchedZ - headW * 0.3 * move;
    p[1] *= 1 - 0.55 * move * (1 - headW);
    return;
  }
  if (species === 'caranguejo') {
    if (move <= 0) return;
    // Patinha lateral: sequência por lado e posição, levantando.
    if (mat === 'laranja' && Math.abs(p[0]) > 0.13
      && p[1] < 0.21 && p[2] > -0.24) {
      const latW = smooth(0.13, 0.3, Math.abs(p[0]));
      const step = phase * 2 + (p[0] >= 0 ? 0 : Math.PI) + p[2] * 13;
      p[1] += Math.max(0, Math.sin(step)) * 0.04 * latW * move;
      p[0] += Math.cos(step) * 0.022 * latW * move
        * (p[0] >= 0 ? 1 : -1);
    }
    // Pinça da frente: balança com a corrida de lado.
    if ((mat === 'laranja' || mat === 'bege')
      && p[2] < -0.22 && Math.abs(p[0]) > 0.1) {
      p[1] += Math.sin(phase * 2) * 0.018 * move;
      p[2] += Math.cos(phase * 2) * 0.012 * move;
    }
    // Corpo sobe e desce na passada (pé plantado não flutua).
    p[1] += Math.abs(Math.sin(phase * 2)) * 0.012 * move
      * smooth(0.08, 0.16, p[1]);
  }
}

/** Detalhe por sexo que não é modelo: coleira, chifre, tom, porte. */
function sexDetail(
  species: Species,
  sex: AnimalSex,
  def: ModelDef,
  collar = true,
): THREE.Object3D | null {
  const group = new THREE.Group();
  const mat = (color: number) => new THREE.MeshStandardMaterial({
    color, flatShading: true, roughness: 0.9,
  });
  if ((species === 'cachorro' || species === 'gato') && collar) {
    // Coleira de doméstico: azul no macho, vermelha na fêmea,
    // com plaquinha dourada — lê de longe quem é quem.
    const h = def.height ?? 0.6;
    const collar = new THREE.Mesh(
      new THREE.TorusGeometry(h * 0.21, h * 0.045, 6, 14),
      mat(sex === 'macho' ? 0x2e5aa8 : 0xb03a3a),
    );
    collar.name = 'coleira-aro';
    collar.position.set(0, h * 0.78, h * 0.52);
    collar.rotation.x = Math.PI / 2 - 0.35;
    const tag = new THREE.Mesh(
      new THREE.CylinderGeometry(h * 0.055, h * 0.055, 0.012, 10),
      mat(0xd8b84e),
    );
    tag.name = 'coleira-plaquinha';
    tag.position.set(0, h * 0.58, h * 0.62);
    tag.rotation.x = Math.PI / 2;
    group.add(collar, tag);
    return group;
  }
  if (species === 'cabra') {
    // Bode: chifres grandes curvados e barba; cabra: chifres
    // curtos. O modelo base é a ovelha do Quaternius — o
    // chifre/barba é o que faz ler cabra.
    const h = def.height ?? 1;
    const hornMat = mat(0x8a7a68);
    const len = sex === 'macho' ? h * 0.42 : h * 0.2;
    for (const side of [-1, 1]) {
      const horn = new THREE.Mesh(
        new THREE.ConeGeometry(h * 0.045, len, 6), hornMat,
      );
      horn.position.set(side * h * 0.13, h * 1.02, h * 0.42);
      horn.rotation.set(-0.95, 0, side * 0.38);
      group.add(horn);
    }
    if (sex === 'macho') {
      const beard = new THREE.Mesh(
        new THREE.ConeGeometry(h * 0.06, h * 0.24, 6), mat(0x6e5a44),
      );
      beard.position.set(0, h * 0.66, h * 0.62);
      beard.rotation.x = 0.25;
      group.add(beard);
    }
    return group;
  }
  return null;
}

/**
 * Cria o visual importado de um indivíduo, ou null se o modelo
 * ainda não carregou/falhou (o procedural cobre). Escala para o
 * tamanho da espécie; a escala do indivíduo continua no grupo
 * do animal em wildlife.ts.
 */
export function createImportedAnimal(
  species: Species,
  sex: AnimalSex,
  options: { collar?: boolean } = {},
): ImportedAnimalVisual | null {
  const key = animalModelKey(species, sex);
  const def = MODELS[key];
  const template = templates.get(key);
  if (!def || !template) return null;

  const inner = cloneSkeleton(template.scene) as THREE.Group;
  const materials: THREE.MeshStandardMaterial[] = [];
  const deformParts: DeformPart[] = [];
  const deform = DEFORM_SPECIES.has(species);
  inner.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (!mesh.isMesh) return;
    mesh.castShadow = true;
    mesh.frustumCulled = false;
    const list = Array.isArray(mesh.material)
      ? mesh.material : [mesh.material];
    const cloned = list.map((m) => {
      const c = (m as THREE.MeshStandardMaterial).clone();
      // Papagaio sem o pedaço de tronco preso na pata (v21):
      // o galho é o material madeira_escura do próprio modelo.
      if (species === 'papagaio' && c.name === 'madeira_escura') {
        c.visible = false;
      }
      // Gato doméstico (v16): o modelo é gato-maracajá e lia
      // onça pintada; pelagem cinza de gato de casa, manchas
      // viram listra suave da mesma família de cor.
      if (species === 'gato') {
        const pelagem: Record<string, number> = {
          fulvo: 0x8a8d90, caramelo: 0x74777c, preto: 0x5a5d61,
          creme_ventre: 0xe8e2d4,
        };
        const cor = pelagem[c.name];
        if (cor !== undefined) c.color.setHex(cor);
      }
      c.flatShading = true;
      c.roughness = 0.92;
      // Tom por sexo: fêmea mais clara, macho mais fechado;
      // papagaia apagada de propósito (dimorfismo real).
      if (sex === 'femea') {
        c.color.multiplyScalar(species === 'papagaio' ? 0.82 : 1.1);
      } else {
        c.color.multiplyScalar(0.96);
      }
      materials.push(c);
      return c;
    });
    mesh.material = Array.isArray(mesh.material) ? cloned : cloned[0];
    if (deform && (!['gato', 'onca'].includes(species)
      || obj.parent?.name === 'rig_corpo')) {
      // Geometria própria por indivíduo (o clone compartilha a
      // do modelo) e material de cada vértice, para a máscara
      // da animação procedural (v21).
      mesh.geometry = mesh.geometry.clone();
      const geo = mesh.geometry as THREE.BufferGeometry;
      // Posição do Kit Fauna vem quantizada (int16 normalizado):
      // desquantiza para float, senão a deformação escreve
      // fração em inteiro e o bicho explode/colapsa.
      const raw = geo.attributes.position as THREE.BufferAttribute;
      const floats = new Float32Array(raw.count * 3);
      for (let i = 0; i < raw.count; i++) {
        floats[i * 3] = raw.getX(i);
        floats[i * 3 + 1] = raw.getY(i);
        floats[i * 3 + 2] = raw.getZ(i);
      }
      geo.setAttribute('position', new THREE.BufferAttribute(floats, 3));
      const attr = geo.attributes.position as THREE.BufferAttribute;
      // O loader separa cada primitiva em malha própria de um
      // material só (sem grupos); com grupos, vale o material
      // de cada faixa de índices.
      const mats = new Array<string>(attr.count).fill(cloned[0]?.name ?? '');
      const index = geo.index;
      for (const g of geo.groups) {
        const name = cloned[g.materialIndex ?? 0]?.name ?? '';
        for (let i = g.start; i < g.start + g.count; i++) {
          mats[index ? index.getX(i) : i] = name;
        }
      }
      const offset = new THREE.Vector3();
      for (let node: THREE.Object3D | null = mesh;
        node && node !== inner; node = node.parent) {
        offset.add(node.position);
      }
      deformParts.push({
        attr,
        base: new Float32Array(attr.array as Float32Array),
        offset,
        mats,
      });
    }
  });

  // Pernas do gato (v21) e da onça (v22): nós próprios do
  // modelo, passada ampliada por código sobre o clipe
  // Caminhar, que era curto demais e lia patas travadas
  // deslizando. Correndo, a passada diagonal vira galope:
  // par da frente junto, par de trás junto, em oposição.
  const rigLegs: Array<{
    node: THREE.Object3D; baseY: number; baseZ: number;
    diag: number; front: boolean; side: number;
  }> = [];
  let rigBody: THREE.Object3D | null = null;
  let rigTail: THREE.Object3D | null = null;
  let rigHead: THREE.Object3D | null = null;
  let rigHeadBase: THREE.Vector3 | null = null;
  let rigTailBase: THREE.Vector3 | null = null;
  if (species === 'gato' || species === 'onca') {
    inner.traverse((obj) => {
      if (obj.name === 'rig_corpo') rigBody = obj;
      if (obj.name === 'rig_cauda') {
        rigTail = obj;
        rigTailBase = obj.position.clone();
      }
      if (obj.name === 'rig_cabeca') {
        rigHead = obj;
        rigHeadBase = obj.position.clone();
      }
      const diag = obj.name === 'rig_frente1' || obj.name === 'rig_tras-1'
        ? 0
        : obj.name === 'rig_frente-1' || obj.name === 'rig_tras1'
          ? Math.PI : null;
      if (diag !== null) {
        rigLegs.push({
          node: obj, baseY: obj.position.y, baseZ: obj.position.z,
          diag, front: obj.name.startsWith('rig_frente'),
          side: obj.name.endsWith('-1') ? -1 : 1,
        });
      }
    });
  }

  const fit = def.height
    ? def.height / Math.max(0.01, template.size.y)
    : (def.length ?? 1) / Math.max(0.01, Math.max(
      template.size.x, template.size.z,
    ));
  // Porte por sexo: fêmea menor (cobra fêmea, mais grossa).
  const sexScale = sex === 'femea' ? 0.94 : 1.03;
  inner.scale.setScalar(fit * sexScale);
  if (species === 'cobra' && sex === 'femea') {
    inner.scale.x *= 1.18;
    inner.scale.y *= 1.12;
  }
  inner.rotation.y = def.yaw;
  inner.position.y = -template.min.y * fit * sexScale;

  const group = new THREE.Group();
  group.name = 'importado';
  group.add(inner);
  const detail = sexDetail(species, sex, def, options.collar !== false);
  if (detail) {
    group.add(detail);
    // Coleira/chifre acompanham a animação (v16): preso ao nó
    // animado do modelo (pescoço do cachorro, corpo do gato),
    // não flutuando parado em volta do bicho andando.
    const anchorName = species === 'cachorro' ? 'Neck2'
      : species === 'gato' ? 'rig_corpo' : null;
    if (anchorName) {
      let anchor: THREE.Object3D | null = null;
      inner.traverse((obj) => {
        if (obj.name === anchorName) anchor = obj;
      });
      if (anchor) {
        group.updateMatrixWorld(true);
        (anchor as THREE.Object3D).attach(detail);
      }
    }
  }
  const collarBase = detail?.getObjectByName('coleira-aro')
    ? {
      aro: detail.getObjectByName('coleira-aro') as THREE.Mesh,
      plaquinha: detail.getObjectByName('coleira-plaquinha') as THREE.Mesh,
    } : null;
  const collarHome = collarBase ? {
    aroPos: collarBase.aro.position.clone(),
    aroRotX: collarBase.aro.rotation.x,
    tagPos: collarBase.plaquinha.position.clone(),
  } : null;

  let collarAdjustCurrent: AnimalCollarAdjust = { ...DEFAULT_COLLAR_ADJUST };
  const applyCollarAdjust = (adjust: AnimalCollarAdjust): void => {
    collarAdjustCurrent = { ...adjust };
    if (!collarBase || !collarHome) return;
    const h = def.height ?? 0.6;
    collarBase.aro.position.set(
      collarHome.aroPos.x,
      collarHome.aroPos.y + adjust.altura * h,
      collarHome.aroPos.z + adjust.frente * h,
    );
    collarBase.aro.scale.setScalar(
      Math.max(0.4, Math.min(2, adjust.tamanho)),
    );
    collarBase.aro.rotation.x = collarHome.aroRotX + adjust.inclinacao;
    collarBase.plaquinha.position.set(
      collarHome.tagPos.x,
      collarHome.tagPos.y + adjust.altura * h
        - (adjust.tamanho - 1) * h * 0.2,
      collarHome.tagPos.z + adjust.frente * h,
    );
  };
  // Coleira como o Thiago regulou (v19) já no nascimento.
  const collarApplied = COLLAR_ADJUST_APPLIED[species];
  if (collarApplied) applyCollarAdjust(collarApplied);

  const mixer = new THREE.AnimationMixer(inner);
  const actions = new Map<ClipRole, THREE.AnimationAction>();
  for (const [role, name] of Object.entries(def.clips) as Array<
    [ClipRole, string]
  >) {
    const clip = template.clips.find((c) => c.name === name)
      ?? template.clips[0];
    if (clip) actions.set(role, mixer.clipAction(clip));
  }
  let current: ClipRole | null = null;
  let dead = false;
  // Misturas da animação procedural (v21): entram e saem
  // suaves ao começar a andar/voar e ao parar/pousar.
  let moveBlend = 0;
  let flyBlend = 0;
  // Mistura andar→correr (v22): galope do cachorro/gato/onça
  // entra suave conforme a velocidade real.
  let runBlend = 0;
  let deformDirty = false;
  const baseInnerY = -template.min.y * fit * sexScale;

  const applyDeform = (ctx: DeformCtx) => {
    const p = [0, 0, 0];
    for (const part of deformParts) {
      const arr = part.attr.array as Float32Array;
      for (let i = 0; i < part.attr.count; i++) {
        p[0] = part.base[i * 3] + part.offset.x;
        p[1] = part.base[i * 3 + 1] + part.offset.y;
        p[2] = part.base[i * 3 + 2] + part.offset.z;
        deformVertex(species, part.mats[i], p, ctx);
        arr[i * 3] = p[0] - part.offset.x;
        arr[i * 3 + 1] = p[1] - part.offset.y;
        arr[i * 3 + 2] = p[2] - part.offset.z;
      }
      part.attr.needsUpdate = true;
    }
  };

  const play = (role: ClipRole, rate: number) => {
    const action = actions.get(role) ?? actions.get('idle');
    if (!action) return;
    if (current !== role) {
      const prev = current ? actions.get(current) : null;
      action.reset().setEffectiveWeight(1).play();
      if (prev && prev !== action) prev.crossFadeTo(action, 0.18, false);
      current = role;
    }
    action.timeScale = rate;
  };

  return {
    group,
    triangles: template.triangles,
    hasCollar: collarBase !== null,
    update(dt, state) {
      if (dead || dt <= 0) return;
      const moving = state.speed > 0.08;
      const running = state.speed > state.walkSpeed * 1.55;
      let role: ClipRole = 'idle';
      let rate = 1;
      if (state.state === 'atacar' && actions.has('attack')) {
        role = 'attack';
        rate = 1.15;
      } else if (state.flying || state.swimming) {
        role = running ? 'run' : 'walk';
        rate = species === 'borboleta'
          ? 2.6
          : Math.max(0.7, Math.min(2.2,
            state.speed / Math.max(0.1, def.runClipSpeed) * 1.6));
      } else if (moving) {
        role = running ? 'run' : 'walk';
        const nominal = running ? def.runClipSpeed : def.walkClipSpeed;
        rate = Math.max(0.45, Math.min(2.4, state.speed / nominal));
      } else if (state.distracted && actions.has('eat')) {
        role = 'eat';
        rate = 0.9;
      }
      play(role, rate);
      mixer.update(dt);
      // Animação procedural (v21) sobre o clipe do modelo:
      // asa/perna da garça e do papagaio, membros do macaco,
      // S da cobra, patinhas do caranguejo, passada do gato.
      const ease = Math.min(1, dt * 4.5);
      moveBlend += ((moving || state.flying || state.swimming ? 1 : 0)
        - moveBlend) * ease;
      // Felino entra no galope cedo e fecha antes da fuga
      // máxima (v23): esperar a velocidade de fuga fazia o
      // gato "correndo" continuar quase andando.
      const feline = species === 'gato' || species === 'onca';
      const runStart = state.walkSpeed * (feline ? 1.25 : 1.55);
      const runFull = feline
        ? state.walkSpeed * 3.2 : state.fleeSpeed;
      const runTarget = moving && !state.flying && !state.swimming
        ? Math.max(0, Math.min(1,
          (state.speed - runStart)
          / Math.max(0.5, runFull - runStart)))
        : 0;
      runBlend += (runTarget - runBlend) * Math.min(1, dt * 5);
      flyBlend += ((state.flying ? 1 : 0) - flyBlend) * ease;
      if (species === 'gato' && collarBase && collarHome) {
        // Coleira no pescoço deformado (v24): segue o arco e o
        // esticamento da coluna sem mudar os números do Thiago;
        // parado, o deslocamento zera e ela volta ao regulado.
        const follow = catCollarNeckFollow(
          state.phase, runBlend, moveBlend,
        );
        const h = def.height ?? 0.6;
        collarBase.aro.position.y = collarHome.aroPos.y
          + collarAdjustCurrent.altura * h + follow.y;
        collarBase.aro.position.z = collarHome.aroPos.z
          + collarAdjustCurrent.frente * h + follow.z;
        collarBase.plaquinha.position.y = collarHome.tagPos.y
          + collarAdjustCurrent.altura * h
          - (collarAdjustCurrent.tamanho - 1) * h * 0.2 + follow.y;
        collarBase.plaquinha.position.z = collarHome.tagPos.z
          + collarAdjustCurrent.frente * h + follow.z;
      }
      if (deformParts.length > 0) {
        if (moveBlend > 0.002 || flyBlend > 0.002 || deformDirty) {
          applyDeform({
            phase: state.phase,
            elapsed: state.elapsed,
            move: moveBlend,
            fly: flyBlend,
            run: runBlend,
          });
          deformDirty = moveBlend > 0.002 || flyBlend > 0.002;
        }
      }
      if (rigLegs.length > 0 && moveBlend > 0.002) {
        // Andando: passada diagonal. Correndo (v22/v23):
        // galope como o do cachorro — frente junto, trás
        // junto (com um fio de defasagem entre lados), mas
        // felino: amplitude maior, ombro/quadril viajando
        // com a coluna que estica/encolhe e pata subindo
        // mais na suspensão.
        const cat = species === 'gato';
        const extension = Math.sin(state.phase);
        const amplitude = 0.58 + runBlend * (cat ? 0.7 : 0.6);
        for (const leg of rigLegs) {
          const gallopOffset = leg.front
            ? leg.side * 0.16 : Math.PI - leg.side * 0.16;
          const offset = leg.diag
            + (gallopOffset - leg.diag) * runBlend;
          const swing = Math.sin(state.phase + offset) * amplitude;
          leg.node.rotation.x = leg.node.rotation.x * (1 - moveBlend)
            + swing * moveBlend;
          const lift = Math.max(0, Math.cos(state.phase + offset))
            * (0.035 + runBlend * 0.075);
          leg.node.position.y = leg.node.position.y * (1 - moveBlend)
            + (leg.baseY + lift) * moveBlend;
          const travel = (leg.front ? -1 : 1)
            * (cat ? 0.038 : 0.05) * runBlend * extension;
          leg.node.position.z = leg.node.position.z * (1 - moveBlend)
            + (leg.baseZ + travel) * moveBlend;
        }
        if (rigBody) {
          // O arco de verdade é a deformação da coluna; aqui
          // só um fio de inclinação para não descolar do resto.
          rigBody.position.y = Math.sin(state.phase * 2) * 0.008
            * moveBlend;
          rigBody.rotation.x = Math.sin(state.phase + 0.55)
            * (0.02 + runBlend * 0.03) * moveBlend;
        }
        if (rigTail && rigTailBase) {
          rigTail.position.z = rigTailBase.z
            + 0.035 * runBlend * extension * moveBlend;
          rigTail.position.y = rigTailBase.y
            + Math.sin(state.phase - 0.4) * 0.025
            * runBlend * moveBlend;
          rigTail.rotation.x = rigTail.rotation.x * (1 - moveBlend)
            + Math.sin(state.phase - 0.8) * 0.3
            * runBlend * moveBlend;
          rigTail.rotation.y = Math.sin(state.phase - 0.9) * 0.14
            * runBlend * moveBlend;
        }
        if (rigHead && rigHeadBase) {
          rigHead.position.z = rigHeadBase.z
            - 0.01 * runBlend * extension * moveBlend;
          rigHead.position.y = rigHeadBase.y
            + Math.sin(state.phase + 0.7) * 0.01
            * runBlend * moveBlend;
          rigHead.rotation.x = rigHead.rotation.x * (1 - moveBlend)
            + Math.sin(state.phase + 0.6) * 0.08
            * runBlend * moveBlend;
        }
      } else if (rigBody) {
        // Parou: corpo/pescoço voltam à base, sem resíduo da
        // última passada empurrando a coleira para fora (v24).
        rigBody.position.y = 0;
        rigBody.rotation.x = 0;
      }
      // Balanço por código para quem não tem clipe de andar
      // (macaco, lagarto, garça, papagaio): o corpo acompanha
      // a passada sem deslizar parado. Amplitude na escala do
      // bicho — o macaco de centímetros não pula o próprio corpo.
      const bob = def.bodyBob ?? 0;
      const sizeM = def.height ?? def.length ?? 1;
      const gallopTrio = species === 'cachorro' || species === 'gato'
        || species === 'onca';
      if (gallopTrio && moving && !state.flying && runBlend > 0.002) {
        // Suspensão do galope (v22/v23): uma subida por passada
        // (não duas), maior no felino, com o tronco inclinando
        // no ritmo da coluna que estica e recolhe.
        const feline = species === 'gato' || species === 'onca';
        const suspension = feline
          ? (0.5 + 0.5 * Math.sin(state.phase - 0.5)) ** 2
          : Math.abs(Math.sin(state.phase));
        inner.position.y = baseInnerY + suspension
          * (feline ? 0.105 : 0.055) * sizeM * runBlend;
        inner.rotation.x = Math.sin(state.phase + (feline ? 0.35 : 0))
          * (feline ? 0.115 : 0.07) * runBlend;
        inner.rotation.z = 0;
      } else if (bob > 0 && moving && !state.flying) {
        const k = Math.min(1, state.speed / Math.max(0.1, state.fleeSpeed));
        inner.position.y = baseInnerY
          + Math.abs(Math.sin(state.phase)) * 0.06 * sizeM * bob
          * (0.5 + k);
        inner.rotation.z = Math.sin(state.phase) * 0.09 * bob;
        inner.rotation.x = Math.sin(state.phase * 2) * 0.04 * bob * k;
      } else {
        inner.position.y = baseInnerY;
        // Ave voando inclina de leve com a batida da asa.
        inner.rotation.z = state.flying
          ? Math.sin(state.phase) * 0.06 : 0;
        inner.rotation.x = 0;
      }
      // Alerta legível: corpo tenso sobe um fio.
      group.position.y = state.alert * 0.02;
    },
    setFlash(flash, singed) {
      for (const m of materials) {
        m.emissive.setHex(flash ? 0x7a1a10 : singed > 0 ? 0x2a1408 : 0);
      }
    },
    setCarcassStage(stage) {
      // Inteira: modelo importado deitado de lado. Sem couro:
      // some e a carne procedural aparece. Esqueleto: idem.
      dead = stage !== 'vivo';
      if (dead && deformDirty) {
        // Carcaça sem a pose de andar/voar deformada.
        applyDeform({ phase: 0, elapsed: 0, move: 0, fly: 0, run: 0 });
        deformDirty = false;
        moveBlend = 0;
        flyBlend = 0;
      }
      group.visible = stage === 'vivo' || stage === 'inteira';
      group.rotation.z = stage === 'inteira' ? Math.PI / 2.15 : 0;
      group.position.y = stage === 'inteira' ? 0.06 : 0;
      if (stage === 'vivo') {
        current = null;
        mixer.stopAllAction();
      }
    },
    setCollarAdjust: applyCollarAdjust,
  };
}

/** Custo medido dos modelos (para o relatório e o teste). */
export function animalModelStats(): Array<{
  key: string; triangles: number; clips: string[]; procedural: boolean;
}> {
  return [...templates.entries()].map(([key, t]) => ({
    key,
    triangles: t.triangles,
    clips: t.clips.map((c) => c.name),
    procedural: DEFORM_SPECIES.has(key) || key === 'gato' || key === 'onca',
  }));
}
