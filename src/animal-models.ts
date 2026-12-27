import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { clone as cloneSkeleton } from 'three/examples/jsm/utils/SkeletonUtils.js';
import type { AnimalSex, Species } from './animals';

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
    walkClipSpeed: 1.5, runClipSpeed: 7.4,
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
    walkClipSpeed: 1.5, runClipSpeed: 6.8,
  },
  gato: {
    url: gatoUrl, height: 0.2931, yaw: FAUNA,
    clips: { idle: 'Repouso', walk: 'Caminhar', run: 'Caminhar' },
    walkClipSpeed: 1.05, runClipSpeed: 6.2,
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
        const box = new THREE.Box3().setFromObject(gltf.scene);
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
 * Coleira aplicada no jogo (v18, números exatos do Thiago no
 * editor de bichos): cachorro inteiro; gato só o tamanho do
 * aro (1, como estava) — a posição da coleira do gato ele
 * NÃO mandou aplicar: bateu nos limites do editor (±0,35) e
 * vai regular de novo com a faixa de posição maior.
 */
export const COLLAR_ADJUST_APPLIED: Record<string, AnimalCollarAdjust> = {
  cachorro: { altura: -0.04, frente: -0.03, tamanho: 0.67, inclinacao: 0.91 },
  gato: { altura: 0, frente: 0, tamanho: 1, inclinacao: 0 },
};

/** Detalhe por sexo que não é modelo: coleira, chifre, tom, porte. */
function sexDetail(
  species: Species,
  sex: AnimalSex,
  def: ModelDef,
): THREE.Object3D | null {
  const group = new THREE.Group();
  const mat = (color: number) => new THREE.MeshStandardMaterial({
    color, flatShading: true, roughness: 0.9,
  });
  if (species === 'cachorro' || species === 'gato') {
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
): ImportedAnimalVisual | null {
  const key = animalModelKey(species, sex);
  const def = MODELS[key];
  const template = templates.get(key);
  if (!def || !template) return null;

  const inner = cloneSkeleton(template.scene) as THREE.Group;
  const materials: THREE.MeshStandardMaterial[] = [];
  inner.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (!mesh.isMesh) return;
    mesh.castShadow = true;
    mesh.frustumCulled = false;
    const list = Array.isArray(mesh.material)
      ? mesh.material : [mesh.material];
    const cloned = list.map((m) => {
      const c = (m as THREE.MeshStandardMaterial).clone();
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
  });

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
  const detail = sexDetail(species, sex, def);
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

  const applyCollarAdjust = (adjust: AnimalCollarAdjust): void => {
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
  // Coleira como o Thiago regulou (v18) já no nascimento.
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
      // Balanço por código para quem não tem clipe de andar
      // (macaco, lagarto, garça, papagaio): o corpo acompanha
      // a passada sem deslizar parado.
      const bob = def.bodyBob ?? 0;
      if (bob > 0 && moving && !state.flying) {
        const k = Math.min(1, state.speed / Math.max(0.1, state.fleeSpeed));
        inner.position.y = -template.min.y * fit * sexScale
          + Math.abs(Math.sin(state.phase)) * 0.045 * bob * (0.5 + k);
        inner.rotation.z = Math.sin(state.phase) * 0.09 * bob;
        inner.rotation.x = Math.sin(state.phase * 2) * 0.04 * bob * k;
      } else {
        inner.rotation.z = 0;
        inner.rotation.x = state.flying && species === 'papagaio'
          ? Math.sin(state.phase) * 0.12 : 0;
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
  key: string; triangles: number; clips: string[];
}> {
  return [...templates.entries()].map(([key, t]) => ({
    key,
    triangles: t.triangles,
    clips: t.clips.map((c) => c.name),
  }));
}
