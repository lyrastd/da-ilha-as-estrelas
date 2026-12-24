import * as THREE from 'three';
import { CONFIG } from './config';
import { BookView, buildBookPages, buildLoosePage } from './book';
import { sourceDensity, type Clearing } from './density';
import { iconSvg } from './icons';
import {
  Exploration, cabinSpec, fullCabinComponents, fullWreckComponents,
  migrateLegacyWreck, wreckSpec,
  type CabinComponentId, type Interactable, type WreckComponentId, type WreckResource,
} from './exploration';
import { mergeGeometries } from './geometry';
import {
  brushSlowFactorAt, pushOutOfRocks, rockClass, rockTopHeight, rockVisualScale,
  rockYield, terrainHeight, terrainSlope,
  type CircleCollider, type RockSpot, type SlowZone, type Vegetation,
} from './island';
import {
  AXE_KINDS, BOOK_RECIPES, IMPACT_KINDS, ITEM_IDS, ITEM_META, MAX_COMPONENTS, MAX_QTY_PER_TYPE,
  PAGE_RECIPES, PICK_KINDS, RECIPE_TEXT, TOOL_META,
  allocateConsumption, assignPartConditions, breakTool, disassemble,
  emptyInventory, evaluateConstruction, migrateCrafted, migrateLoose,
  CONSTRUCTION_FAIL_MESSAGE, drinkShell, fillShell, returnPart, toolComponentUnits, toolIntegrity,
  recipeLine, toolDisplayName, toolPower, toolReachBonus, toolSwingCooldown, toolSwingFactor,
  totalAvailable, weakestPartCondition, wearToolParts,
  type BookSpot, type ConstructionSelection, type CraftedItem, type Inventory,
  type ItemId, type LoosePart, type ToolKind,
} from './items';
import { lerp, makeRng } from './noise';

/**
 * Camada 2: coleta de recursos + inventário base.
 * Cinco recursos determinísticos pela seed, coerentes com o bioma:
 * galhos na mata, pedras em encostas/praia, fibra em tufos altos,
 * frutas em arbustos e conchas na faixa de praia.
 * Coletar esconde a instância, sobe o contador e agenda respawn lento
 * que só acontece longe do jogador. Inventário e coletados persistem
 * em localStorage. Sem crafting/ferramentas/fome — camadas futuras.
 * Fonte ≠ rendimento: arbusto de fruta e tufo de fibra são fontes
 * permanentes — colher tira uma porção por vez (frutinha/lâmina,
 * quantidade limitada) e as porções renascem devagar; esvaziada, a
 * fonte fica no mundo sem prompt. Itens soltos (galho, pedra, concha)
 * somem ao coletar.
 *
 * Camada 3: construção de itens compatíveis por experimento livre (lógica
 * pura em items.ts), ferramentas com partes reaproveitáveis, fogueira/
 * abrigo colocáveis e pontos de exploração com livro escondido
 * (exploration.ts). Este sistema continua dono de inventário, mira,
 * HUD e persistência — tudo num save só, migrando o da Camada 2.
 */

export type ResourceType =
  | 'galho' | 'pedra' | 'fibra' | 'fruta' | 'concha'
  | 'fruta_dourada' | 'erva' | 'bambu' | 'flor';

// Ordem importa: tipos antigos primeiro (posições/índices do save
// não mudam), flora nova entra depois no mesmo sorteio.
const TYPES: ResourceType[] = [
  'galho', 'pedra', 'fibra', 'fruta', 'concha',
  'fruta_dourada', 'erva', 'bambu', 'flor',
];

const META: Record<ResourceType, { label: string; plural: string }> = {
  galho: { label: 'Galho', plural: 'Galhos' },
  pedra: { label: 'Pedra', plural: 'Pedras' },
  fibra: { label: 'Fibra', plural: 'Fibras' },
  fruta: { label: 'Fruta', plural: 'Frutas' },
  concha: { label: 'Concha', plural: 'Conchas' },
  fruta_dourada: { label: 'Fruta dourada', plural: 'Frutas douradas' },
  erva: { label: 'Erva', plural: 'Ervas' },
  bambu: { label: 'Bambu', plural: 'Bambus' },
  flor: { label: 'Flor', plural: 'Flores' },
};

const SAVE_KEY = 'da-ilha-as-estrelas-camada3-v1';
const OLD_SAVE_KEY = 'da-ilha-as-estrelas-camada2-v1';
/**
 * Versão do layout do mundo (posições de árvores/pedras/fontes).
 * 2 = regiões de densidade (orla limpa, mata densa, clareiras):
 * as posições mudaram, então o estado de esgotamento guardado por
 * índice/id do layout antigo é descartado na migração — fonte,
 * árvore e pedra voltam inteiras no lugar novo, em vez de o estado
 * cair numa fonte diferente da que o jogador colheu. Inventário,
 * itens construídos, livro, naufrágio, cabana e estruturas
 * colocadas são preservados como estão.
 */
const WORLD_LAYOUT_VERSION = 2;
/** Distância mínima do jogador para um recurso reaparecer. */
const RESPAWN_MIN_PLAYER_DIST = 25;

/** Porções por fonte: quantidade limitada, colhe uma a uma. */
const PORTIONS: Partial<Record<ResourceType, number>> = {
  fruta: 9, fibra: 6, fruta_dourada: 7, erva: 5, bambu: 5, flor: 4,
};

/** Fonte permanente (arbusto/tufo) em vez de item solto que some. */
function isSource(type: ResourceType): boolean {
  return PORTIONS[type] !== undefined;
}

interface ResourceItem {
  id: string;
  type: ResourceType;
  index: number;
  x: number;
  y: number;
  z: number;
  scale: number;
  rotation: number;
  tint: number;
  /**
   * Coletável agora. Item solto: está no mundo. Fonte: tem porção
   * (a fonte em si é permanente e nunca some).
   */
  available: boolean;
  /** Epoch ms em que pode reaparecer (0 = disponível; não vale p/ fonte). */
  respawnAt: number;
  /** Deslocamentos das frutinhas (só fruta), relativos ao arbusto. */
  berries?: THREE.Vector3[];
  /** Lâminas do tufo (só fibra): posição/inclinação de cada porção. */
  blades?: Array<{ x: number; z: number; tiltX: number; tiltZ: number; h: number }>;
  /** Quais porções estão na fonte (só fruta/fibra). */
  portionPresent?: boolean[];
  /** Epoch ms em que cada porção ausente pode renascer (só fruta/fibra). */
  portionRespawnAt?: number[];
}

/** Estrutura colocável no chão (fogueira/abrigo/mesa e variações). */
export type PlacedKind = 'fogueira' | 'fogueira_grande' | 'abrigo' | 'abrigo_reforcado' | 'mesa';
export interface PlacedStructure {
  kind: PlacedKind;
  x: number; y: number; z: number; rot: number;
  /** Epoch ms em que o fogo apaga (fogueiras novas; legado = sem prazo). */
  until?: number;
  /** Fogo já apagou (não reacende sozinho). */
  expired?: boolean;
  /** Integridade da estrutura (abrigo reforçado = 2, simples = 1). */
  integrity?: number;
}
const PLACED_KINDS: PlacedKind[] = ['fogueira', 'fogueira_grande', 'abrigo', 'abrigo_reforcado', 'mesa'];
/** Duração do fogo: simples apaga bem antes da grande. */
const FIRE_DURATION_MS: Partial<Record<PlacedKind, number>> = {
  fogueira: 12 * 60 * 1000,
  fogueira_grande: 35 * 60 * 1000,
};

interface SaveData {
  /** Layout do mundo em que o estado por índice/id foi guardado. */
  layoutVersion?: number;
  inventory: Partial<Record<ItemId, number>>;
  collected: Record<string, number>;
  /** Estado das fontes não cheias: máscara de porções + renascimento. */
  sources?: Record<string, { mask: number; at: number[] }>;
  /** Camada 3. */
  crafted?: CraftedItem[];
  /** Partes gastas soltas, com condição própria (não empilham como novas). */
  looseParts?: LoosePart[];
  discoveries?: string[];
  equippedId?: string | null;
  /** Concha-recipiente na mão (save antigo sem o campo = guardada). */
  shellEquipped?: boolean;
  bookTaken?: boolean;
  pagesTaken?: BookSpot[];
  /** Página do livro onde o jogador parou de ler. */
  bookPage?: number;
  /** Legado: pilhas do naufrágio (migra para componentes). */
  wreck?: Record<WreckResource, number>;
  wreckComponents?: Partial<Record<WreckComponentId, number>>;
  cabinComponents?: Partial<Record<CabinComponentId, number>>;
  placed?: PlacedStructure[];
  trees?: Record<string, { hits: number; felledUntil: number }>;
  /** Pedras do cenário já coletadas: resto e renascimento por índice. */
  rocks?: Record<string, { remaining: number; respawnAt: number }>;
}

const dummy = new THREE.Object3D();
const tmpColor = new THREE.Color();
const tmpVec = new THREE.Vector3();
const tmpDir = new THREE.Vector3();

// HUD mostra sempre os cinco clássicos; flora nova aparece ao coletar.
const BASE_TYPES: ResourceType[] = ['galho', 'pedra', 'fibra', 'fruta', 'concha'];

/** Aplica rotação/escala/posição a uma geometria e devolve a mesma. */
function place(
  geo: THREE.BufferGeometry,
  x: number,
  y: number,
  z: number,
  euler: [number, number, number] = [0, 0, 0],
  scale: [number, number, number] = [1, 1, 1],
): THREE.BufferGeometry {
  const m = new THREE.Matrix4().compose(
    new THREE.Vector3(x, y, z),
    new THREE.Quaternion().setFromEuler(new THREE.Euler(...euler)),
    new THREE.Vector3(...scale),
  );
  geo.applyMatrix4(m);
  return geo;
}

/**
 * Conchas em leque (vieira) paramétricas: dobradiça atrás, abertura em
 * leque com sulcos radiais de verdade na geometria — o raio e a altura
 * ondulam com o ângulo, e a cor de vértice escurece nos sulcos. Lê como
 * concha de longe, não como pedra. Três tamanhos/orientações mesclados.
 */
function buildShellsGeometry(): THREE.BufferGeometry {
  const positions: number[] = [];
  const colors: number[] = [];
  const cream = new THREE.Color(0xfff1dd);
  const pink = new THREE.Color(0xf2a7b8);
  const groove = new THREE.Color(0xc97f92);
  const tmp = new THREE.Color();

  const addShell = (
    cx: number, cz: number, rotY: number, tilt: number, radius: number,
  ): void => {
    const ANG = 16;
    const RAD = 5;
    const SPREAD = 1.25; // meia-abertura do leque (rad)
    const cosR = Math.cos(rotY);
    const sinR = Math.sin(rotY);
    // Ponto da superfície: a = ângulo no leque, t = 0 (dobradiça) .. 1 (borda).
    const point = (a: number, t: number, underside: boolean): [number, number, number] => {
      const ridge = Math.cos((a / SPREAD) * Math.PI * 7); // 7 sulcos radiais
      const r = radius * t * (1 + 0.045 * ridge * t); // borda ondulada
      const lx = Math.sin(a) * r;
      const lz = Math.cos(a) * r;
      // Cúpula suave + relevo dos sulcos crescendo para a borda.
      let y = Math.sin(t * Math.PI * 0.82) * radius * 0.34 + ridge * 0.035 * radius * t;
      if (underside) y -= 0.028;
      // Inclina a concha (borda para cima) e gira/posiciona no grupo.
      const ty = y + lz * tilt;
      return [cx + lx * cosR + lz * sinR, ty, cz - lx * sinR + lz * cosR];
    };
    const colorAt = (a: number, t: number, underside: boolean): THREE.Color => {
      const ridge = Math.cos((a / SPREAD) * Math.PI * 7);
      tmp.copy(cream).lerp(pink, 0.25 + t * 0.55);
      if (ridge < 0) tmp.lerp(groove, -ridge * 0.55 * t); // sulco mais escuro
      if (underside) tmp.lerp(cream, 0.5);
      return tmp;
    };
    const tri = (
      p1: [number, number, number], p2: [number, number, number], p3: [number, number, number],
      c1: THREE.Color, c2: THREE.Color, c3: THREE.Color,
    ): void => {
      positions.push(...p1, ...p2, ...p3);
      colors.push(c1.r, c1.g, c1.b, c2.r, c2.g, c2.b, c3.r, c3.g, c3.b);
    };
    for (const underside of [false, true]) {
      for (let i = 0; i < ANG; i++) {
        const a0 = -SPREAD + (i / ANG) * SPREAD * 2;
        const a1 = -SPREAD + ((i + 1) / ANG) * SPREAD * 2;
        for (let j = 0; j < RAD; j++) {
          const t0 = j / RAD;
          const t1 = (j + 1) / RAD;
          const p00 = point(a0, t0, underside);
          const p10 = point(a1, t0, underside);
          const p01 = point(a0, t1, underside);
          const p11 = point(a1, t1, underside);
          const c00 = colorAt(a0, t0, underside).clone();
          const c10 = colorAt(a1, t0, underside).clone();
          const c01 = colorAt(a0, t1, underside).clone();
          const c11 = colorAt(a1, t1, underside).clone();
          if (!underside) {
            tri(p00, p01, p11, c00, c01, c11);
            tri(p00, p11, p10, c00, c11, c10);
          } else {
            tri(p00, p11, p01, c00, c11, c01);
            tri(p00, p10, p11, c00, c10, c11);
          }
        }
      }
    }
  };

  addShell(0, -0.18, 0.35, 0.1, 0.5);
  addShell(0.42, 0.16, 2.3, 0.16, 0.38);
  addShell(-0.4, 0.2, 4.1, 0.06, 0.34);

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array((positions.length / 3) * 2), 2));
  geo.computeVertexNormals();
  return geo;
}

/** Geometria principal de cada recurso (origem no chão, low poly). */
function buildGeometry(type: ResourceType): THREE.BufferGeometry {
  switch (type) {
    case 'galho': {
      // Galho caído: tronco fino deitado + dois gravetos saindo dele.
      const main = place(new THREE.CylinderGeometry(0.06, 0.095, 1.55, 6), 0, 0.09, 0, [0, 0, Math.PI / 2]);
      const twigA = place(new THREE.CylinderGeometry(0.028, 0.045, 0.7, 5), 0.34, 0.2, 0.18, [0.9, 0, 1.05]);
      const twigB = place(new THREE.CylinderGeometry(0.024, 0.04, 0.58, 5), -0.36, 0.18, -0.15, [-0.8, 0, 2.0]);
      return mergeGeometries([main, twigA, twigB]);
    }
    case 'pedra': {
      // Três pedras pequenas agrupadas — lê como "pedra coletável".
      const a = place(new THREE.DodecahedronGeometry(0.3, 0), 0, 0.16, 0, [0.4, 0.7, 0.2], [1, 0.75, 1]);
      const b = place(new THREE.DodecahedronGeometry(0.2, 0), 0.34, 0.1, 0.16, [0.2, 1.9, 0.5], [1, 0.8, 1]);
      const c = place(new THREE.DodecahedronGeometry(0.16, 0), -0.3, 0.08, 0.2, [0.7, 0.3, 0.1], [1, 0.7, 1]);
      return mergeGeometries([a, b, c]);
    }
    case 'fibra': {
      // Base baixa permanente do tufo (fica mesmo esvaziado); as lâminas
      // altas coletáveis são outro InstancedMesh, uma por porção.
      const stubs: THREE.BufferGeometry[] = [];
      for (let i = 0; i < 7; i++) {
        const angle = (i / 7) * Math.PI * 2 + 0.25;
        const tilt = 0.3 + (i % 3) * 0.12;
        stubs.push(
          place(
            new THREE.ConeGeometry(0.09, 0.42, 4),
            Math.cos(angle) * 0.17,
            0.18,
            Math.sin(angle) * 0.17,
            [Math.sin(angle) * tilt, 0, -Math.cos(angle) * tilt],
          ),
        );
      }
      return mergeGeometries(stubs);
    }
    case 'fruta': {
      // Arbusto redondo achatado; as frutinhas são outro InstancedMesh.
      const bush = new THREE.IcosahedronGeometry(0.78, 0);
      bush.scale(1, 0.72, 1);
      bush.translate(0, 0.52, 0);
      return bush;
    }
    case 'fruta_dourada': {
      // Arbusto mais alto e estreito que o da fruta vermelha, com
      // copa amarelada; as frutas douradas são as porções.
      const bush = new THREE.IcosahedronGeometry(0.66, 0);
      bush.scale(0.92, 1.08, 0.92);
      bush.translate(0, 0.66, 0);
      const trunk = place(new THREE.CylinderGeometry(0.05, 0.08, 0.55, 5), 0, 0.26, 0);
      return mergeGeometries([bush, trunk]);
    }
    case 'erva': {
      // Roseta baixa de folhas largas; as folhas coletáveis são porções.
      const leaves: THREE.BufferGeometry[] = [];
      for (let i = 0; i < 8; i++) {
        const angle = (i / 8) * Math.PI * 2 + 0.4;
        leaves.push(
          place(
            new THREE.ConeGeometry(0.14, 0.5, 4),
            Math.cos(angle) * 0.2,
            0.14,
            Math.sin(angle) * 0.2,
            [Math.sin(angle) * 0.85, 0, -Math.cos(angle) * 0.85],
            [1, 1, 0.45],
          ),
        );
      }
      return mergeGeometries(leaves);
    }
    case 'bambu': {
      // Base da moita: tocos curtos de colmo + folhas; os colmos
      // altos coletáveis são as porções (um bambu por colmo).
      const parts: THREE.BufferGeometry[] = [];
      for (let i = 0; i < 6; i++) {
        const angle = (i / 6) * Math.PI * 2 + 0.3;
        const x = Math.cos(angle) * 0.3;
        const z = Math.sin(angle) * 0.3;
        parts.push(place(new THREE.CylinderGeometry(0.055, 0.065, 0.5, 6), x, 0.24, z,
          [Math.sin(angle) * 0.12, 0, -Math.cos(angle) * 0.12]));
        parts.push(place(new THREE.ConeGeometry(0.16, 0.55, 4), x * 1.5, 0.62, z * 1.5,
          [Math.sin(angle) * 0.7, 0, -Math.cos(angle) * 0.7], [1, 1, 0.4]));
      }
      return mergeGeometries(parts);
    }
    case 'flor': {
      // Canteiro baixo e folhudo; as flores coloridas são as porções.
      const mound = new THREE.IcosahedronGeometry(0.55, 0);
      mound.scale(1.15, 0.45, 1.15);
      mound.translate(0, 0.2, 0);
      return mound;
    }
    case 'concha':
      return buildShellsGeometry();
  }
}

function buildMaterial(type: ResourceType): THREE.MeshStandardMaterial {
  const base = { flatShading: true, roughness: 1 };
  switch (type) {
    case 'galho':
      return new THREE.MeshStandardMaterial({ ...base, color: 0xffffff });
    case 'pedra':
      return new THREE.MeshStandardMaterial({ ...base, color: 0xffffff });
    case 'fibra':
      return new THREE.MeshStandardMaterial({ ...base, color: 0xffffff });
    case 'fruta':
      return new THREE.MeshStandardMaterial({ ...base, color: 0xffffff });
    case 'fruta_dourada':
    case 'erva':
    case 'bambu':
    case 'flor':
      return new THREE.MeshStandardMaterial({ ...base, color: 0xffffff });
    case 'concha':
      // Cor perolada/rosada nos vértices (sulcos escuros) + leve emissivo
      // rosado para destacar na areia clara, distinta da pedra cinzenta.
      return new THREE.MeshStandardMaterial({
        ...base,
        color: 0xffffff,
        vertexColors: true,
        side: THREE.DoubleSide,
        emissive: 0x5a2e36,
        emissiveIntensity: 0.32,
      });
  }
}

function instanceColor(type: ResourceType, tint: number): THREE.Color {
  switch (type) {
    case 'galho':
      return tmpColor.setHSL(0.07, 0.5, 0.34 + tint * 0.14).clone();
    case 'pedra':
      return tmpColor.setHSL(0.08, 0.06 + tint * 0.05, 0.46 + tint * 0.18).clone();
    case 'fibra':
      return tmpColor.setHSL(0.16 + tint * 0.05, 0.55, 0.42 + tint * 0.14).clone();
    case 'fruta':
      return tmpColor.setHSL(0.3 + tint * 0.04, 0.5, 0.28 + tint * 0.12).clone();
    case 'fruta_dourada':
      return tmpColor.setHSL(0.2 + tint * 0.05, 0.5, 0.34 + tint * 0.12).clone();
    case 'erva':
      return tmpColor.setHSL(0.36 + tint * 0.05, 0.55, 0.34 + tint * 0.14).clone();
    case 'bambu':
      return tmpColor.setHSL(0.24 + tint * 0.04, 0.5, 0.4 + tint * 0.14).clone();
    case 'flor':
      return tmpColor.setHSL(0.3 + tint * 0.04, 0.48, 0.3 + tint * 0.1).clone();
    case 'concha':
      // Multiplica a cor de vértice: varia entre creme e rosado.
      return tmpColor.setRGB(1, 0.92 - tint * 0.14, 0.9 - tint * 0.1).clone();
  }
}

export class ResourceSystem {
  readonly group = new THREE.Group();
  /** Colisores dos pontos de exploração (main soma aos da vegetação). */
  readonly colliders: CircleCollider[];
  private items: ResourceItem[] = [];
  private meshes = new Map<ResourceType, THREE.InstancedMesh>();
  /** Instâncias das porções coletáveis (frutinhas / lâminas). */
  private portionMeshes = new Map<ResourceType, THREE.InstancedMesh>();
  private inventory: Inventory = emptyInventory();
  private aimed: ResourceItem | null = null;
  private aimedExtra: Interactable | null = null;
  private aimedTree: number | null = null;
  private aimedRock: number | null = null;
  private ring: THREE.Mesh;
  private ringPhase = 0;

  // --- Camada 3 ---
  private vegetation: Vegetation;
  private exploration: Exploration;
  private interactables: Interactable[];
  private crafted: CraftedItem[] = [];
  private looseParts: LoosePart[] = [];
  private discoveries = new Set<string>();
  private equippedId: string | null = null;
  private fusionSelection: ConstructionSelection = {};
  private backpackTab: 'recursos' | 'ferramentas' | 'construir' | 'diario' = 'recursos';
  private fusionMsg = '';
  private placed: PlacedStructure[] = [];
  /** Próximo golpe permitido (ferramenta grande é pesada/lenta). */
  private nextSwingAt = 0;
  private placedGroup = new THREE.Group();
  private fireLights: Array<{ light: THREE.PointLight; flames: THREE.Group; phase: number }> = [];
  private treeState = new Map<number, { hits: number; felledUntil: number }>();
  private treeShake = new Map<number, number>();
  /** Pedras do cenário: resto coletável e renascimento por índice. */
  private rockState = new Map<number, { remaining: number; respawnAt: number }>();
  private handGroup = new THREE.Group();
  private handModels = new Map<ToolKind, THREE.Group>();
  private swingT = 1;
  /** Balanço de andar do viewmodel (mão + ferramenta). */
  private bobPhase = 0;
  private bobAmount = 0;
  private prevPlayerPos = new THREE.Vector3();
  private hasPrevPos = false;
  private daggerCounter = 0;
  /** Ação de água contextual: encher/beber com a concha. */
  private waterAction: 'encher' | 'beber' | null = null;
  /** Concha-recipiente equipada na mão (barra, como ferramenta). */
  private shellEquipped = false;
  private shellModel: THREE.Group | null = null;
  private shellWaterMesh: THREE.Mesh | null = null;
  /** Animação de encher/beber: mão leva a concha à água/à boca. */
  private shellAnim: { kind: 'encher' | 'beber'; t: number } | null = null;
  private lastPlayerPos = new THREE.Vector3();
  private lastCamDir = new THREE.Vector3(0, 0, -1);
  private craftSeq = 0;
  private bookView = new BookView();
  private bookPage = 0;
  /** Zonas de resistência dos arbustos/tufos (atravessar desacelera). */
  private brushZones: Array<SlowZone & { y: number }> = [];
  /** Arbustos/tufos balançando porque o jogador está dentro. */
  private activeBrush = new Set<string>();
  private lastSpeed = 0;

  private promptEl: HTMLElement | null;
  private inventoryEl: HTMLElement | null;
  private objectiveEl: HTMLElement | null;
  private popupsEl: HTMLElement | null;
  private collectBtn: HTMLElement | null;
  private useBtn: HTMLElement | null;
  private panelEl: HTMLElement | null;
  private panelListEl: HTMLElement | null;
  private resetBtn: HTMLButtonElement | null;
  private resetArmed = false;
  private countEls = new Map<ItemId, HTMLElement>();
  private chipEls = new Map<ItemId, HTMLElement>();

  constructor(vegetation: Vegetation, camera: THREE.PerspectiveCamera) {
    this.group.name = 'recursos';
    this.vegetation = vegetation;
    this.promptEl = document.getElementById('prompt');
    this.inventoryEl = document.getElementById('inventory');
    this.objectiveEl = document.getElementById('objective');
    this.popupsEl = document.getElementById('popups');
    this.collectBtn = document.getElementById('btn-collect');
    this.useBtn = document.getElementById('btn-use');
    this.panelEl = document.getElementById('backpack');
    this.panelListEl = document.getElementById('backpack-list');
    this.resetBtn = document.getElementById('btn-reset') as HTMLButtonElement | null;

    this.exploration = new Exploration();
    this.colliders = this.exploration.colliders;
    this.group.add(this.exploration.group);
    this.group.add(this.placedGroup);
    this.wireExploration();
    this.interactables = this.exploration.interactables();

    this.placeItems(vegetation.treeSpots, vegetation.rockSpots);
    // Arbusto de fruta segura mais (fator 0,42 no centro); tufo alto
    // de fibra segura menos (0,68). Raio acompanha o tamanho visual.
    const brushSpec: Partial<Record<ResourceType, { radius: number; factor: number }>> = {
      fruta: { radius: 0.85, factor: 0.42 },
      fruta_dourada: { radius: 0.75, factor: 0.48 },
      fibra: { radius: 0.5, factor: 0.68 },
      erva: { radius: 0.45, factor: 0.78 },
      bambu: { radius: 0.65, factor: 0.55 },
      flor: { radius: 0.55, factor: 0.8 },
    };
    this.brushZones = this.items
      .filter((i) => brushSpec[i.type] !== undefined)
      .map((i) => ({
        x: i.x,
        y: i.y,
        z: i.z,
        radius: brushSpec[i.type]!.radius * i.scale,
        factor: brushSpec[i.type]!.factor,
      }));
    this.buildMeshes();
    this.loadSave();
    for (const item of this.items) this.refreshInstance(item);
    this.exploration.refresh();
    this.rebuildPlaced();
    for (const [index, state] of this.treeState) {
      if (state.felledUntil > Date.now()) vegetation.setTreeFelled(index, true);
    }
    for (const [index, state] of this.rockState) {
      const rock = vegetation.rockSpots[index];
      if (rock) vegetation.setRockFraction(index, state.remaining / rockYield(rock.scale));
    }

    // Anel sutil no chão marcando o recurso mirado.
    this.ring = new THREE.Mesh(
      new THREE.RingGeometry(0.55, 0.72, 28),
      new THREE.MeshBasicMaterial({ color: 0xffd97a, transparent: true, opacity: 0.85, side: THREE.DoubleSide, depthWrite: false }),
    );
    this.ring.rotation.x = -Math.PI / 2;
    this.ring.visible = false;
    this.group.add(this.ring);

    // Ferramenta na mão (primeira pessoa), presa à câmera.
    this.buildHandModels();
    this.layoutHand(camera);
    camera.add(this.handGroup);
    this.refreshHand();

    this.buildHud();
    this.bindInput();
    this.updateObjective();
  }

  private wireExploration(): void {
    this.exploration.onCollectWreck = (component) => {
      const spec = wreckSpec(component);
      const tool = this.equipped();
      // Coleta do mundo nomeia a ferramenta (sem dicas é só construção).
      if (!tool || !spec.tools.includes(tool.kind)) {
        this.showTextPopup(`${spec.label} — precisa de ${spec.toolLabel}`);
        return;
      }
      const yielded = this.exploration.harvestWreck(component);
      if (!yielded) return;
      this.swingT = 0;
      this.wearTool(tool, tool.kind === 'faca' ? 0.03 : tool.kind === 'faca_pedra' ? 0.022 : tool.kind === 'adaga' ? 0.025 : tool.kind === 'espada' ? 0.03 : 0.04);
      this.gainItem(yielded, 1);
      if (this.exploration.wreckGone) {
        this.showTextPopup('O naufrágio foi todo desmontado');
        this.setAimedExtra(null);
      } else if (this.exploration.wreckRemaining(component) === 0) {
        this.showTextPopup(`${spec.label}: esgotado`);
        this.setAimedExtra(null);
      }
      this.save();
    };
    this.exploration.onCollectCabin = (component) => {
      const spec = cabinSpec(component);
      const tool = this.equipped();
      // Coleta do mundo nomeia a ferramenta (sem dicas é só construção).
      if (!tool || !spec.tools.includes(tool.kind)) {
        this.showTextPopup(`${spec.label} — precisa de ${spec.toolLabel}`);
        return;
      }
      const yielded = this.exploration.harvestCabin(component);
      if (!yielded) return;
      this.swingT = 0;
      this.wearTool(tool, tool.kind === 'faca' ? 0.03 : tool.kind === 'faca_pedra' ? 0.022 : tool.kind === 'adaga' ? 0.025 : tool.kind === 'espada' ? 0.03 : 0.04);
      this.gainItem(yielded, 1);
      if (this.exploration.cabinGone) {
        this.showTextPopup('A cabana foi toda desmontada');
        this.setAimedExtra(null);
      } else if (this.exploration.cabinRemaining(component) === 0) {
        this.showTextPopup(`${spec.label}: esgotado`);
        this.setAimedExtra(null);
      }
      this.save();
    };
    this.exploration.onTakeBook = () => {
      this.exploration.state.bookTaken = true;
      this.exploration.refresh();
      this.setAimedExtra(null);
      this.discoveries.add('livro');
      this.showTextPopup('Livro de receitas!', 'livro');
      this.openBook();
      this.updateObjective();
      this.save();
    };
    this.exploration.onTakePage = (spot) => {
      if (!this.exploration.state.pagesTaken.includes(spot)) {
        this.exploration.state.pagesTaken.push(spot);
      }
      this.exploration.refresh();
      this.setAimedExtra(null);
      this.showTextPopup('Página solta!', 'pagina');
      this.openBook(spot);
      this.save();
    };
  }

  /** Plataformas: naufrágio, cabana (piso/degraus/mesa/telhado), mesas e pedras. */
  platformHeightAt(x: number, z: number, feetY: number): number | null {
    const candidates: number[] = [];
    const wreck = this.exploration.wreckPlatformHeightAt(x, z, feetY);
    if (wreck !== null) candidates.push(wreck);
    const cabin = this.exploration.cabinPlatformHeightAt(x, z, feetY);
    if (cabin !== null) candidates.push(cabin);
    // Pular sobre pedras: média/grande é plataforma conforme a
    // altura atual (encolhe com a coleta). Só apoia quem já está
    // perto do topo (pousando ou subindo degrau baixo) — andar
    // contra a lateral não teleporta para cima.
    this.vegetation.rockSpots.forEach((rock, index) => {
      const remaining = this.rockRemaining(index);
      if (remaining <= 0) return;
      const fraction = remaining / rockYield(rock.scale);
      const top = rockTopHeight(rock, fraction);
      if (top === null || top > feetY + 0.68) return;
      const radius = 0.68 * rockVisualScale(rock.scale, fraction) + 0.22;
      if (Math.hypot(x - rock.x, z - rock.z) <= radius) candidates.push(top);
    });
    for (const pl of this.placed) {
      if (pl.kind !== 'mesa') continue;
      const dx = x - pl.x;
      const dz = z - pl.z;
      const cos = Math.cos(pl.rot);
      const sin = Math.sin(pl.rot);
      const lx = dx * cos - dz * sin;
      const lz = dx * sin + dz * cos;
      const top = pl.y + 0.84;
      if (Math.abs(lx) <= 0.95 && Math.abs(lz) <= 0.55 && top <= feetY + 0.68) {
        candidates.push(top);
      }
    }
    return candidates.length > 0 ? Math.max(...candidates) : null;
  }

  /** Colisores dinâmicos: naufrágio e cabana (somem ao colher) e mesas. */
  dynamicColliders(): CircleCollider[] {
    const out = this.exploration.dynamicColliders();
    for (const pl of this.placed) {
      if (pl.kind === 'mesa') out.push({ x: pl.x, z: pl.z, radius: 0.8, topY: pl.y + 0.8 });
    }
    return out;
  }

  /**
   * Resistência de arbusto/tufo para o jogador: fator de velocidade
   * em (x,z) — 1 fora, menor dentro, sem bloquear. Só vale com os
   * pés perto do chão do arbusto (em cima de plataforma não segura).
   */
  brushSlowFactorAt(x: number, z: number, feetY: number): number {
    const near = this.brushZones.filter((zone) => Math.abs(feetY - zone.y) < 1.6);
    return brushSlowFactorAt(near, x, z);
  }

  /** Perto de uma mesa de trabalho colocada (libera o complexo). */
  private nearWorkbench(): boolean {
    return this.placed.some((pl) => pl.kind === 'mesa'
      && Math.hypot(pl.x - this.lastPlayerPos.x, pl.z - this.lastPlayerPos.z) <= 3.2
      && Math.abs(this.lastPlayerPos.y - (pl.y + CONFIG.player.eyeHeight)) < 2.5);
  }

  // --- Posicionamento determinístico por bioma ---------------------------

  private placeItems(
    treeSpots: readonly { x: number; z: number }[],
    rockSpots: readonly RockSpot[],
  ): void {
    const rng = makeRng(CONFIG.seed ^ 0xca2a);
    const { radius } = CONFIG.island;
    const { spawn } = CONFIG.player;
    const counts = CONFIG.resources.counts;

    const farEnough = (type: ResourceType, x: number, z: number): boolean => {
      const floraNova = type === 'fruta_dourada' || type === 'erva' || type === 'bambu' || type === 'flor';
      for (const other of this.items) {
        const min = other.type === type
          ? (type === 'concha' ? 5 : type === 'bambu' ? 9 : floraNova ? 5 : 7)
          : floraNova ? 2.2 : 3.5;
        if (Math.hypot(other.x - x, other.z - z) < min) return false;
      }
      return true;
    };

    const accept = (type: ResourceType, x: number, z: number): boolean => {
      const h = terrainHeight(x, z);
      const s = terrainSlope(x, z);
      switch (type) {
        case 'galho':
          return h > 1.0 && h < 15 && s < 0.65;
        case 'pedra':
          return (h > 0.2 && s > 0.32 && s < 1.15) || (h > -0.1 && h < 1.3 && s < 0.6);
        case 'fibra':
          return h > 0.8 && h < 11 && s < 0.5;
        case 'fruta':
          return h > 1.2 && h < 12 && s < 0.55;
        case 'concha':
          return h > 0.03 && h < 0.8 && s < 0.45;
        case 'fruta_dourada':
          return h > 1.5 && h < 10 && s < 0.5;
        case 'erva':
          return h > 0.8 && h < 13 && s < 0.55;
        case 'bambu':
          // Moita em terreno baixo e úmido, perto da costa.
          return h > 0.7 && h < 6 && s < 0.45;
        case 'flor':
          return h > 0.9 && h < 12 && s < 0.55;
      }
    };

    const candidate = (type: ResourceType, nearSpawn: boolean): { x: number; z: number } => {
      if (type === 'galho' && treeSpots.length > 0) {
        // Galho nasce perto de uma árvore de verdade (chão da mata).
        const pool = nearSpawn
          ? treeSpots.filter((t) => Math.hypot(t.x - spawn.x, t.z - spawn.z) < 30)
          : treeSpots;
        const tree = pool[Math.floor(rng() * pool.length)] ?? treeSpots[0];
        const angle = rng() * Math.PI * 2;
        const dist = 1.2 + rng() * 2.4;
        return { x: tree.x + Math.cos(angle) * dist, z: tree.z + Math.sin(angle) * dist };
      }
      if (type === 'concha') {
        // Concha segue a linha da costa: varre o raio até a altura da
        // faixa de praia em vez de sortear no disco (banda estreita).
        const baseAngle = Math.atan2(spawn.z, spawn.x);
        const angle = nearSpawn ? baseAngle + (rng() - 0.5) * 1.1 : rng() * Math.PI * 2;
        let dist = radius * 1.05;
        for (let r = radius * 0.4; r < radius * 1.15; r += 1.5) {
          if (terrainHeight(Math.cos(angle) * r, Math.sin(angle) * r) < 0.45) {
            dist = r + (rng() - 0.5) * 4;
            break;
          }
        }
        return { x: Math.cos(angle) * dist, z: Math.sin(angle) * dist };
      }
      if (type === 'bambu') {
        // Moita segue a faixa baixa da costa (como a concha): varre
        // o raio até a altura úmida em vez de sortear no disco.
        const baseAngle = Math.atan2(spawn.z, spawn.x);
        const angle = nearSpawn ? baseAngle + (rng() - 0.5) * 1.4 : rng() * Math.PI * 2;
        let dist = radius * 0.9;
        for (let r = radius * 0.35; r < radius * 1.1; r += 1.5) {
          if (terrainHeight(Math.cos(angle) * r, Math.sin(angle) * r) < 3.2) {
            dist = r + (rng() - 0.5) * 10;
            break;
          }
        }
        return { x: Math.cos(angle) * dist, z: Math.sin(angle) * dist };
      }
      if (nearSpawn) {
        const angle = rng() * Math.PI * 2;
        const dist = 7 + rng() * 14;
        return { x: spawn.x + Math.cos(angle) * dist, z: spawn.z + Math.sin(angle) * dist };
      }
      const angle = rng() * Math.PI * 2;
      const dist = Math.sqrt(rng()) * radius * 1.02;
      return { x: Math.cos(angle) * dist, z: Math.sin(angle) * dist };
    };

    for (const type of TYPES) {
      let placed = 0;
      let guard = counts[type] * 300;
      while (placed < counts[type] && guard-- > 0) {
        // O primeiro de cada tipo nasce perto do spawn: o jogador
        // encontra algo coletável logo no começo, sem procurar a ilha toda.
        const nearSpawn = placed === 0;
        let { x, z } = candidate(type, nearSpawn);
        // Mato não atravessa pedra: arbusto/tufo que cairia dentro
        // de uma pedra nasce encostado na borda dela (empurrão
        // determinístico, sem consumir RNG a mais).
        if (isSource(type)) {
          const out = pushOutOfRocks(x, z, rockSpots, 0.3);
          x = out.x;
          z = out.z;
        }
        if (!accept(type, x, z) || !farEnough(type, x, z)) continue;
        // Regiões de densidade: fonte da flora acompanha o mato
        // (orla limpa, interior concentrado, clareira espaçada mas
        // com recurso). O primeiro de cada tipo, perto do spawn, é
        // isento — começo jogável garantido. Galho segue as árvores,
        // pedra/concha/bambu seguem costa/encosta como já era.
        if (!nearSpawn && isSource(type) && type !== 'bambu') {
          const spots = this.exploration.spots;
          const clearings: Clearing[] = [
            { x: spawn.x, z: spawn.z, radius: 5, feather: 7 },
            { x: spots.naufragio.x, z: spots.naufragio.z, radius: 7, feather: 6 },
            { x: spots.cabana.x, z: spots.cabana.z, radius: 6.5, feather: 7 },
            { x: spots.caverna.x, z: spots.caverna.z, radius: 6, feather: 6 },
          ];
          if (rng() >= sourceDensity(x, z, terrainHeight(x, z), clearings)) continue;
        }
        const item: ResourceItem = {
          id: `${type}-${placed}`,
          type,
          index: placed,
          x,
          y: terrainHeight(x, z),
          z,
          scale: lerp(0.85, 1.3, rng()),
          rotation: rng() * Math.PI * 2,
          tint: rng(),
          available: true,
          respawnAt: 0,
        };
        if (type === 'fruta') {
          item.berries = [];
          for (let b = 0; b < PORTIONS.fruta!; b++) {
            const theta = rng() * Math.PI * 2;
            const phi = rng() * Math.PI * 0.62; // hemisfério de cima/lados
            item.berries.push(
              new THREE.Vector3(
                Math.cos(theta) * Math.sin(phi) * 0.74,
                0.52 + Math.cos(phi) * 0.52,
                Math.sin(theta) * Math.sin(phi) * 0.74,
              ),
            );
          }
        }
        if (type === 'fibra') {
          item.blades = [];
          for (let b = 0; b < PORTIONS.fibra!; b++) {
            const angle = (b / PORTIONS.fibra!) * Math.PI * 2 + rng() * 0.7;
            const tilt = 0.16 + rng() * 0.22;
            item.blades.push({
              x: Math.cos(angle) * 0.15,
              z: Math.sin(angle) * 0.15,
              tiltX: Math.sin(angle) * tilt,
              tiltZ: -Math.cos(angle) * tilt,
              h: 0.85 + rng() * 0.4,
            });
          }
        }
        if (type === 'fruta_dourada' || type === 'flor') {
          // Porções em esfera (frutas douradas / flores do canteiro).
          item.berries = [];
          const n = PORTIONS[type]!;
          const spread = type === 'flor' ? 0.48 : 0.58;
          const baseY = type === 'flor' ? 0.34 : 0.66;
          const lift = type === 'flor' ? 0.16 : 0.5;
          for (let b = 0; b < n; b++) {
            const theta = rng() * Math.PI * 2;
            const phi = rng() * Math.PI * 0.62;
            item.berries.push(
              new THREE.Vector3(
                Math.cos(theta) * Math.sin(phi) * spread,
                baseY + Math.cos(phi) * lift,
                Math.sin(theta) * Math.sin(phi) * spread,
              ),
            );
          }
        }
        if (type === 'erva' || type === 'bambu') {
          // Porções em lâmina/colmo (folha de erva / colmo de bambu).
          item.blades = [];
          const n = PORTIONS[type]!;
          for (let b = 0; b < n; b++) {
            const angle = (b / n) * Math.PI * 2 + rng() * 0.7;
            const tilt = type === 'bambu' ? 0.05 + rng() * 0.1 : 0.3 + rng() * 0.3;
            const ring = type === 'bambu' ? 0.28 : 0.16;
            item.blades.push({
              x: Math.cos(angle) * ring,
              z: Math.sin(angle) * ring,
              tiltX: Math.sin(angle) * tilt,
              tiltZ: -Math.cos(angle) * tilt,
              h: type === 'bambu' ? 0.85 + rng() * 0.35 : 0.55 + rng() * 0.35,
            });
          }
        }
        if (isSource(type)) {
          const n = PORTIONS[type]!;
          item.portionPresent = new Array<boolean>(n).fill(true);
          item.portionRespawnAt = new Array<number>(n).fill(0);
        }
        this.items.push(item);
        placed++;
      }
    }
  }

  private buildMeshes(): void {
    for (const type of TYPES) {
      const items = this.items.filter((i) => i.type === type);
      const mesh = new THREE.InstancedMesh(buildGeometry(type), buildMaterial(type), items.length);
      mesh.castShadow = type === 'fruta' || type === 'fruta_dourada' || type === 'bambu';
      mesh.receiveShadow = true;
      mesh.name = `recurso-${type}`;
      items.forEach((item, i) => mesh.setColorAt(i, instanceColor(type, item.tint)));
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
      this.meshes.set(type, mesh);
      this.group.add(mesh);
    }
    // Porções coletáveis de cada fonte (uma instância por porção;
    // a base permanente é a geometria principal do tipo).
    const portionGeo = (type: ResourceType): THREE.BufferGeometry => {
      switch (type) {
        case 'fruta':
          return new THREE.IcosahedronGeometry(0.11, 0);
        case 'fruta_dourada': {
          const g = new THREE.IcosahedronGeometry(0.13, 0);
          g.scale(1, 1.15, 1);
          return g;
        }
        case 'flor': {
          const g = new THREE.IcosahedronGeometry(0.1, 0);
          g.scale(1, 0.72, 1);
          return g;
        }
        case 'erva': {
          const g = new THREE.ConeGeometry(0.13, 0.85, 4);
          g.scale(1, 1, 0.45);
          g.translate(0, 0.42, 0);
          return g;
        }
        case 'bambu': {
          // Colmo alto com nós (anéis) — lê como bambu, não galho.
          const parts: THREE.BufferGeometry[] = [
            place(new THREE.CylinderGeometry(0.042, 0.055, 2.3, 6), 0, 1.15, 0),
          ];
          for (const y of [0.55, 1.15, 1.75]) {
            parts.push(place(new THREE.TorusGeometry(0.052, 0.014, 4, 8), 0, y, 0, [Math.PI / 2, 0, 0]));
          }
          parts.push(place(new THREE.ConeGeometry(0.15, 0.6, 4), 0.14, 2.15, 0, [0, 0, -0.8], [1, 1, 0.4]));
          parts.push(place(new THREE.ConeGeometry(0.13, 0.5, 4), -0.12, 1.9, 0.05, [0.5, 0, 0.8], [1, 1, 0.4]));
          return mergeGeometries(parts);
        }
        default: {
          const g = new THREE.ConeGeometry(0.08, 1.3, 4);
          g.translate(0, 0.65, 0); // origem na base da lâmina
          return g;
        }
      }
    };
    const portionMaterial = (type: ResourceType): THREE.MeshStandardMaterial => {
      if (type === 'fruta') {
        return new THREE.MeshStandardMaterial({
          color: 0xd63a2e, flatShading: true, roughness: 0.6,
          emissive: 0x7a1408, emissiveIntensity: 0.55,
        });
      }
      if (type === 'fruta_dourada') {
        return new THREE.MeshStandardMaterial({
          color: 0xe8930c, flatShading: true, roughness: 0.55,
          emissive: 0x6a3403, emissiveIntensity: 0.5,
        });
      }
      return new THREE.MeshStandardMaterial({ color: 0xffffff, flatShading: true, roughness: 1 });
    };
    const FLOWER_HUES = [0.92, 0.78, 0.13, 0.05, 0.55];
    for (const type of TYPES) {
      if (!isSource(type)) continue;
      const sources = this.items.filter((i) => i.type === type);
      const n = PORTIONS[type]!;
      const mesh = new THREE.InstancedMesh(portionGeo(type), portionMaterial(type), sources.length * n);
      mesh.name = `porcoes-${type}`;
      if (type === 'fibra' || type === 'erva' || type === 'bambu' || type === 'flor') {
        sources.forEach((item) => {
          for (let b = 0; b < n; b++) {
            const color = type === 'flor'
              ? tmpColor.setHSL(FLOWER_HUES[(item.index + b) % FLOWER_HUES.length], 0.72, 0.62).clone()
              : instanceColor(type, item.tint);
            mesh.setColorAt(item.index * n + b, color);
          }
        });
        if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
      }
      this.portionMeshes.set(type, mesh);
      this.group.add(mesh);
    }
  }

  /**
   * Escreve a matriz da instância (escala 0 = coletado/escondido).
   * Fonte (arbusto/tufo) nunca some: só as porções ausentes escondem.
   */
  private refreshInstance(item: ResourceItem, highlight = false, sway = 0): void {
    const mesh = this.meshes.get(item.type);
    if (!mesh) return;
    const visible = isSource(item.type) || item.available;
    const s = visible ? item.scale * (highlight ? 1.13 : 1) : 0.0001;
    dummy.position.set(item.x + sway * 0.35, item.y - 0.03, item.z);
    dummy.rotation.set(sway * 0.6, item.rotation, sway);
    dummy.scale.setScalar(s);
    dummy.updateMatrix();
    mesh.setMatrixAt(item.index, dummy.matrix);
    mesh.instanceMatrix.needsUpdate = true;

    const portionMesh = this.portionMeshes.get(item.type);
    if (!portionMesh || !item.portionPresent) return;
    const n = PORTIONS[item.type]!;
    const cos = Math.cos(item.rotation);
    const sin = Math.sin(item.rotation);
    const grow = highlight ? 1.13 : 1;
    for (let b = 0; b < n; b++) {
      const present = item.portionPresent[b];
      if ((item.type === 'fruta' || item.type === 'fruta_dourada' || item.type === 'flor') && item.berries) {
        const offset = item.berries[b];
        dummy.position.set(
          item.x + sway * 0.35 + (offset.x * cos + offset.z * sin) * item.scale,
          item.y - 0.03 + offset.y * item.scale,
          item.z + (-offset.x * sin + offset.z * cos) * item.scale,
        );
        dummy.rotation.set(0, item.rotation + b, 0);
        dummy.scale.setScalar(present ? item.scale * grow : 0.0001);
      } else if ((item.type === 'fibra' || item.type === 'erva' || item.type === 'bambu') && item.blades) {
        const blade = item.blades[b];
        dummy.position.set(
          item.x + (blade.x * cos + blade.z * sin) * item.scale,
          item.y - 0.03,
          item.z + (-blade.x * sin + blade.z * cos) * item.scale,
        );
        dummy.rotation.set(blade.tiltX + sway * 0.8, item.rotation, blade.tiltZ + sway);
        const bs = present ? item.scale * grow : 0.0001;
        dummy.scale.set(bs, bs * blade.h, bs);
      } else {
        continue;
      }
      dummy.updateMatrix();
      portionMesh.setMatrixAt(item.index * n + b, dummy.matrix);
    }
    portionMesh.instanceMatrix.needsUpdate = true;
  }

  /** Recalcula `available` de uma fonte a partir das porções. */
  private syncSource(item: ResourceItem): void {
    item.available = item.portionPresent?.some(Boolean) ?? false;
  }

  // --- Persistência -------------------------------------------------------

  private loadSave(): void {
    try {
      // Save da Camada 3; se não houver, migra o da Camada 2 sem
      // apagar o inventário do jogador.
      const raw = window.localStorage.getItem(SAVE_KEY) ?? window.localStorage.getItem(OLD_SAVE_KEY);
      if (!raw) return;
      const data = JSON.parse(raw) as Partial<SaveData>;
      // Layout do mundo mudou (regiões de densidade): estado de
      // esgotamento por índice/id não corresponde mais às posições
      // novas — descarta só isso, preservando o resto do save.
      const sameLayout = data.layoutVersion === WORLD_LAYOUT_VERSION;
      if (data.inventory) {
        for (const id of ITEM_IDS) {
          const v = data.inventory[id];
          if (typeof v === 'number' && Number.isFinite(v) && v >= 0) {
            this.inventory[id] = Math.floor(v);
          }
        }
      }
      for (const item of this.items) {
        if (!sameLayout) break;
        if (isSource(item.type)) {
          const saved = data.sources?.[item.id];
          if (saved && typeof saved.mask === 'number' && Array.isArray(saved.at)) {
            for (let b = 0; b < PORTIONS[item.type]!; b++) {
              item.portionPresent![b] = (saved.mask & (1 << b)) !== 0;
              const at = saved.at[b];
              item.portionRespawnAt![b] =
                !item.portionPresent![b] && typeof at === 'number' && at > 0 ? at : 0;
            }
          } else {
            const at = data.collected?.[item.id];
            if (typeof at === 'number' && at > 0) {
              for (let b = 0; b < PORTIONS[item.type]!; b++) {
                item.portionPresent![b] = false;
                item.portionRespawnAt![b] = at + b * 30_000;
              }
            }
          }
          this.syncSource(item);
        } else {
          const at = data.collected?.[item.id];
          if (typeof at === 'number' && at > 0) {
            item.available = false;
            item.respawnAt = at;
          }
        }
      }
      // --- Camada 3 ---
      if (Array.isArray(data.crafted)) {
        // Migração: desgaste único antigo vira condição por parte,
        // sem apagar inventário nem itens do jogador.
        this.crafted = data.crafted
          .filter((c) => c && typeof c.id === 'string' && Array.isArray(c.parts))
          .map((c) => migrateCrafted(c))
          .filter((c) => c.parts.length > 0);
        this.craftSeq = this.crafted.length;
      }
      this.looseParts = migrateLoose(data.looseParts);
      if (Array.isArray(data.discoveries)) {
        this.discoveries = new Set(data.discoveries.filter((d) => typeof d === 'string'));
      }
      this.equippedId =
        typeof data.equippedId === 'string' && this.crafted.some((c) => c.id === data.equippedId)
          ? data.equippedId
          : (this.crafted[0]?.id ?? null);
      this.shellEquipped = data.shellEquipped === true
        && (this.inventory.concha > 0 || this.inventory.concha_agua > 0);
      if (this.shellEquipped) this.equippedId = null;
      this.exploration.state.bookTaken = data.bookTaken === true;
      this.bookPage = typeof data.bookPage === 'number' && Number.isFinite(data.bookPage)
        ? Math.max(0, Math.floor(data.bookPage))
        : 0;
      if (Array.isArray(data.pagesTaken)) {
        this.exploration.state.pagesTaken = data.pagesTaken.filter(
          (spot): spot is BookSpot => spot === 'naufragio' || spot === 'cabana' || spot === 'caverna',
        );
      }
      if (data.cabinComponents) {
        // Save sem cabana (anterior a este refinamento) = cabana
        // inteira; com cabana, o já extraído não volta.
        this.exploration.setCabinComponents(data.cabinComponents);
      }
      if (data.wreckComponents) {
        this.exploration.setWreckComponents(data.wreckComponents);
      } else if (data.wreck) {
        // Save antigo das pilhas: o já colhido desconta dos componentes.
        this.exploration.state.wreckComponents = migrateLegacyWreck(data.wreck);
        this.exploration.refresh();
      }
      // Adaga de concha antiga virou faca curta na migração.
      if (this.crafted.some((c) => c.kind === 'faca')) this.discoveries.add('faca');
      if (Array.isArray(data.placed)) {
        this.placed = data.placed
          .filter((pl) => pl && PLACED_KINDS.includes(pl.kind)
            && Number.isFinite(pl.x) && Number.isFinite(pl.z))
          .map((pl) => ({
            kind: pl.kind,
            x: pl.x,
            y: Number.isFinite(pl.y) ? pl.y : terrainHeight(pl.x, pl.z),
            z: pl.z,
            rot: Number.isFinite(pl.rot) ? pl.rot : 0,
            until: typeof pl.until === 'number' && Number.isFinite(pl.until) ? pl.until : undefined,
            expired: pl.expired === true,
            integrity: typeof pl.integrity === 'number' && Number.isFinite(pl.integrity)
              ? pl.integrity
              : pl.kind === 'abrigo_reforcado' ? 2 : 1,
          }));
      }
      if (sameLayout && data.rocks) {
        for (const [key, value] of Object.entries(data.rocks)) {
          const index = Number(key);
          const rock = this.vegetation.rockSpots[index];
          if (Number.isInteger(index) && rock && value && typeof value === 'object') {
            this.rockState.set(index, {
              remaining: Math.max(0, Math.min(rockYield(rock.scale), Math.floor(value.remaining ?? 0))),
              respawnAt: Math.max(0, value.respawnAt ?? 0),
            });
          }
        }
      }
      if (sameLayout && data.trees) {
        for (const [key, value] of Object.entries(data.trees)) {
          const index = Number(key);
          if (Number.isInteger(index) && value && typeof value === 'object') {
            this.treeState.set(index, {
              hits: Math.max(0, Math.floor(value.hits ?? 0)),
              felledUntil: Math.max(0, value.felledUntil ?? 0),
            });
          }
        }
      }
    } catch {
      // localStorage indisponível (arquivo local restrito): joga sem salvar.
    }
  }

  private save(): void {
    try {
      const collected: Record<string, number> = {};
      const sources: NonNullable<SaveData['sources']> = {};
      for (const item of this.items) {
        if (isSource(item.type)) {
          let mask = 0;
          item.portionPresent!.forEach((present, b) => {
            if (present) mask |= 1 << b;
          });
          const full = (1 << PORTIONS[item.type]!) - 1;
          if (mask !== full) sources[item.id] = { mask, at: [...item.portionRespawnAt!] };
        } else if (!item.available) {
          collected[item.id] = item.respawnAt;
        }
      }
      const trees: NonNullable<SaveData['trees']> = {};
      for (const [index, state] of this.treeState) {
        if (state.hits > 0 || state.felledUntil > Date.now()) trees[String(index)] = { ...state };
      }
      const rocks: NonNullable<SaveData['rocks']> = {};
      for (const [index, state] of this.rockState) {
        const rock = this.vegetation.rockSpots[index];
        if (rock && state.remaining < rockYield(rock.scale)) rocks[String(index)] = { ...state };
      }
      const data: SaveData = {
        layoutVersion: WORLD_LAYOUT_VERSION,
        inventory: { ...this.inventory },
        collected,
        sources,
        crafted: this.crafted,
        looseParts: this.looseParts,
        discoveries: [...this.discoveries],
        equippedId: this.equippedId,
        shellEquipped: this.shellEquipped,
        bookTaken: this.exploration.state.bookTaken,
        pagesTaken: [...this.exploration.state.pagesTaken],
        bookPage: this.bookPage,
        wreckComponents: { ...this.exploration.state.wreckComponents },
        cabinComponents: { ...this.exploration.state.cabinComponents },
        placed: [...this.placed],
        trees,
        rocks,
      };
      window.localStorage.setItem(SAVE_KEY, JSON.stringify(data));
    } catch {
      // Sem persistência neste contexto; o jogo segue normalmente.
    }
  }

  // --- HUD ----------------------------------------------------------------

  private buildHud(): void {
    if (this.inventoryEl) {
      this.inventoryEl.innerHTML = '';
      for (const id of ITEM_IDS) {
        const chip = document.createElement('div');
        chip.className = 'inv-chip';
        chip.title = ITEM_META[id].plural;
        const icon = document.createElement('span');
        icon.innerHTML = iconSvg(id, 22);
        const count = document.createElement('span');
        count.className = 'inv-count';
        count.textContent = String(this.inventory[id]);
        chip.append(icon, count);
        this.inventoryEl.appendChild(chip);
        this.countEls.set(id, count);
        this.chipEls.set(id, chip);
      }
      this.inventoryEl.addEventListener('click', () => this.togglePanel());
    }
    this.refreshCounts();
    this.refreshPanel();
    this.refreshHotbar();
  }

  /** Total de um item: pilha íntegra + partes gastas soltas. */
  private total(id: ItemId): number {
    return totalAvailable(this.inventory, this.looseParts, id);
  }

  /** Atualiza contadores; extras (madeira/tábua/…) só aparecem com >0. */
  private refreshCounts(bump?: ItemId): void {
    for (const id of ITEM_IDS) {
      const el = this.countEls.get(id);
      if (el) el.textContent = String(this.total(id));
      const chip = this.chipEls.get(id);
      if (chip) {
        const isBase = (BASE_TYPES as string[]).includes(id);
        chip.classList.toggle('zero-extra', !isBase && this.total(id) === 0);
      }
    }
    if (bump) {
      const chip = this.chipEls.get(bump);
      chip?.classList.remove('bump');
      void chip?.offsetWidth;
      chip?.classList.add('bump');
    }
  }

  /** Ganha item empilhável com popup/contador/objetivo/save. */
  private gainItem(id: ItemId, qty: number, silent = false): void {
    this.inventory[id] += qty;
    this.refreshCounts(id);
    if (!silent) this.showTextPopup(`+${qty} ${ITEM_META[id].label}`, id);
    this.updateObjective();
    this.save();
  }

  /** Troca a aba da mochila (Recursos/Ferramentas/Construir/Diário). */
  private setBackpackTab(tab: typeof this.backpackTab): void {
    this.backpackTab = tab;
    document.querySelectorAll('.backpack-tab').forEach((el) => {
      el.classList.toggle('active', (el as HTMLElement).dataset.tab === tab);
    });
    document.querySelectorAll('.backpack-pane').forEach((el) => {
      el.classList.toggle('hidden', (el as HTMLElement).dataset.pane !== tab);
    });
  }

  private refreshPanel(): void {
    this.setBackpackTab(this.backpackTab);
    if (this.panelListEl) {
      // Grade de células: cada recurso ocupa um espaço com ícone,
      // nome curto e quantidade; espaços vazios completam a grade.
      this.panelListEl.innerHTML = '';
      let cells = 0;
      for (const id of ITEM_IDS) {
        const isBase = (BASE_TYPES as string[]).includes(id);
        if (!isBase && this.total(id) === 0) continue;
        cells++;
        const cell = document.createElement('div');
        cell.className = 'cell';
        const worn = this.looseParts.filter((l) => l.item === id);
        const wornNote = worn.length > 0
          ? worn.map((l) => `${l.qty}× ${l.trait ?? 'gasto'} ${Math.round(l.condition * 100)}%`).join(' · ')
          : '';
        cell.title = `${ITEM_META[id].plural}${wornNote ? ` (${wornNote})` : ''}`;
        const icon = document.createElement('span');
        icon.className = 'cell-icon';
        icon.innerHTML = iconSvg(id);
        const name = document.createElement('span');
        name.className = 'cell-name';
        name.textContent = ITEM_META[id].label;
        const qty = document.createElement('span');
        qty.className = 'cell-qty';
        qty.textContent = String(this.total(id));
        cell.append(icon, name, qty);
        if (wornNote) {
          const note = document.createElement('span');
          note.className = 'cell-note';
          note.textContent = wornNote;
          cell.appendChild(note);
        }
        const actions = document.createElement('div');
        actions.className = 'cell-actions';
        if ((PLACED_KINDS as string[]).includes(id) && this.inventory[id] > 0) {
          const placeBtn = document.createElement('button');
          placeBtn.type = 'button';
          placeBtn.textContent = 'Colocar aqui';
          placeBtn.addEventListener('click', () => this.placeStructure(id as PlacedKind));
          actions.appendChild(placeBtn);
        }
        if (id === 'concha_agua' && this.inventory[id] > 0) {
          const drinkBtn = document.createElement('button');
          drinkBtn.type = 'button';
          drinkBtn.textContent = 'Beber';
          drinkBtn.addEventListener('click', () => { this.togglePanel(false); this.drinkShellWater(); });
          actions.appendChild(drinkBtn);
        }
        if (id === 'concha' && this.inventory[id] > 0) {
          const holdBtn = document.createElement('button');
          holdBtn.type = 'button';
          holdBtn.textContent = this.shellEquipped ? 'Na mão' : 'Segurar';
          holdBtn.addEventListener('click', () => this.equipShell());
          actions.appendChild(holdBtn);
        }
        if (actions.children.length > 0) cell.appendChild(actions);
        this.panelListEl.appendChild(cell);
      }
      // Espaços vazios: a grade lê como mochila com lugares, não lista.
      const padded = Math.max(12, Math.ceil(cells / 4) * 4);
      for (let i = cells; i < padded; i++) {
        const empty = document.createElement('div');
        empty.className = 'cell empty';
        this.panelListEl.appendChild(empty);
      }
    }
    this.refreshFusionUi();
    this.refreshCraftedUi();
    this.refreshDiaryUi();
    const bookBtn = document.getElementById('btn-book');
    if (bookBtn) bookBtn.style.display = this.exploration.state.bookTaken ? '' : 'none';
  }

  // --- Construção (painel) ------------------------------------------------

  private refreshFusionUi(): void {
    const grid = document.getElementById('fusion-grid');
    const slots = document.getElementById('fusion-slots');
    const fuseBtn = document.getElementById('btn-fuse') as HTMLButtonElement | null;
    const msg = document.getElementById('fusion-msg');
    if (!grid || !slots || !fuseBtn) return;
    grid.innerHTML = '';
    for (const id of ITEM_IDS) {
      if ((PLACED_KINDS as string[]).includes(id) || id === 'concha_agua') continue;
      const have = this.total(id);
      const selected = (this.fusionSelection[id] ?? 0) > 0;
      if (have === 0 && !selected) continue;
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `fusion-item${selected ? ' selected' : ''}`;
      const wornHere = this.looseParts.filter((l) => l.item === id);
      const wornLabel = wornHere.length > 0
        ? ` · ${wornHere.reduce((sum, l) => sum + l.qty, 0)} gasto (${Math.round(Math.min(...wornHere.map((l) => l.condition)) * 100)}%)`
        : '';
      btn.title = `${ITEM_META[id].label} ×${have}${wornLabel}`;
      const icon = document.createElement('span');
      icon.className = 'cell-icon';
      icon.innerHTML = iconSvg(id, 22);
      const name = document.createElement('span');
      name.className = 'cell-name';
      name.textContent = ITEM_META[id].label;
      const qty = document.createElement('span');
      qty.className = 'cell-qty';
      qty.textContent = String(have);
      btn.append(icon, name, qty);
      if (wornLabel) {
        const note = document.createElement('span');
        note.className = 'cell-note';
        note.textContent = wornLabel.replace(/^ · /, '');
        btn.appendChild(note);
      }
      btn.disabled = have === 0;
      btn.addEventListener('click', () => {
        if (selected) delete this.fusionSelection[id];
        else if (Object.keys(this.fusionSelection).length < MAX_COMPONENTS) this.fusionSelection[id] = 1;
        else this.fusionMsg = CONSTRUCTION_FAIL_MESSAGE;
        this.refreshFusionUi();
      });
      grid.appendChild(btn);
    }
    if (grid.children.length === 0) {
      grid.innerHTML = '<div class="empty-note">Colete recursos primeiro.</div>';
    }
    slots.innerHTML = '';
    for (const id of ITEM_IDS) {
      const q = this.fusionSelection[id] ?? 0;
      if (q <= 0) continue;
      const row = document.createElement('div');
      row.className = 'fusion-slot';
      const label = document.createElement('span');
      label.innerHTML = `${iconSvg(id, 20)} ${ITEM_META[id].label}`;
      label.style.flex = '1';
      const minus = document.createElement('button');
      minus.type = 'button'; minus.className = 'qty-btn'; minus.textContent = '−';
      minus.addEventListener('click', () => {
        const next = q - 1;
        if (next <= 0) delete this.fusionSelection[id];
        else this.fusionSelection[id] = next;
        this.refreshFusionUi();
      });
      const qtyEl = document.createElement('strong');
      qtyEl.textContent = `${q}/${MAX_QTY_PER_TYPE}`;
      const plus = document.createElement('button');
      plus.type = 'button'; plus.className = 'qty-btn'; plus.textContent = '+';
      plus.disabled = q >= Math.min(this.total(id), MAX_QTY_PER_TYPE);
      plus.addEventListener('click', () => {
        this.fusionSelection[id] = Math.min(this.total(id), q + 1, MAX_QTY_PER_TYPE);
        this.refreshFusionUi();
      });
      row.append(label, minus, qtyEl, plus);
      slots.appendChild(row);
    }
    fuseBtn.disabled = Object.keys(this.fusionSelection).length === 0;
    if (msg) msg.textContent = this.fusionMsg;
  }

  /**
   * Tenta construir a seleção: inválida ou sem auxílio/mesa/recurso
   * específico não consome nada e NÃO dá dica — só "Não deu certo.".
   */
  private tryFuse(): void {
    const result = evaluateConstruction(this.fusionSelection, {
      tools: this.crafted.map((c) => c.kind),
      equipped: this.equipped()?.kind ?? null,
      nearWorkbench: this.nearWorkbench(),
    });
    this.fusionMsg = result.message;
    if (!result.ok || !result.product) {
      this.refreshFusionUi();
      return;
    }
    // Consome gastas primeiro: a condição de cada unidade entra no
    // produto — reaproveitar parte gasta gera item já gasto nela.
    const units = allocateConsumption(this.inventory, this.looseParts, result.consumed);
    if ('item' in result.product) {
      const wornUnits = units.filter((u) => u.condition < 0.999);
      if ((result.product.item === 'corda' || result.product.item === 'corda_grossa') && wornUnits.length > 0) {
        // Corda trançada de fibra gasta nasce gasta (condição da pior).
        const cond = Math.min(...units.map((u) => u.condition));
        const grossa = result.product.item === 'corda_grossa';
        returnPart(
          this.inventory, this.looseParts, result.product.item, 1, cond,
          grossa ? 'corda grossa de fibra reaproveitada' : 'corda de fibra reaproveitada',
          grossa ? 'amarra de corda grossa' : 'amarra de corda',
          grossa ? 0.55 : 0.78,
        );
      } else {
        this.inventory[result.product.item]++;
      }
      this.showTextPopup(`${ITEM_META[result.product.item].label}!`, result.product.item);
    } else {
      const tool: CraftedItem = {
        id: `tool-${Date.now()}-${this.craftSeq++}`,
        kind: result.product.tool,
        parts: assignPartConditions(result.product.parts, units),
        quality: result.product.quality,
        reinforcements: result.product.reinforcements,
      };
      this.crafted.push(tool);
      if (!this.equippedId) this.equippedId = tool.id;
      this.showTextPopup(`${toolDisplayName(tool)}!`, tool.kind);
    }
    if (result.discovery) this.discoveries.add(result.discovery);
    // A ferramenta de auxílio trabalha junto e desgasta um pouco.
    if (result.aidUsed) {
      const aid = this.crafted.find(
        (c) => c.kind === result.aidUsed && c.id !== this.crafted[this.crafted.length - 1]?.id,
      ) ?? this.crafted.find((c) => c.kind === result.aidUsed);
      if (aid) this.wearTool(aid, 0.012);
    }
    this.fusionSelection = {};
    this.refreshCounts();
    this.refreshPanel();
    this.refreshHotbar();
    this.refreshHand();
    this.updateObjective();
    this.save();
  }

  private refreshCraftedUi(): void {
    const list = document.getElementById('crafted-list');
    if (!list) return;
    list.innerHTML = '';
    if (this.crafted.length === 0) {
      list.innerHTML = '<div class="empty-note">Nada construído ainda.</div>';
      return;
    }
    // Cada item construído ocupa a própria célula, com integridade,
    // reforço (no nome) e partes no detalhe.
    for (const tool of this.crafted) {
      const cell = document.createElement('div');
      cell.className = `cell${this.equippedId === tool.id ? ' equipped' : ''}`;
      const qualityLabel = tool.quality >= 2 ? ' · excelente' : tool.quality === 1 ? ' · boa' : '';
      const cond = toolIntegrity(tool);
      const partsText = tool.parts
        .map((part) => `${part.trait ?? part.origin} ×${part.qty} (${Math.round(part.condition * 100)}%)`)
        .join(' · ');
      cell.title = `${toolDisplayName(tool)}${qualityLabel} · integridade ${Math.round(cond * 100)}%`
        + ` (${toolComponentUnits(tool)} componentes · força ${toolPower(tool).toFixed(1)}) — ${partsText}`;
      const icon = document.createElement('span');
      icon.className = 'cell-icon';
      icon.innerHTML = iconSvg(tool.kind);
      const name = document.createElement('span');
      name.className = 'cell-name';
      name.textContent = toolDisplayName(tool);
      const note = document.createElement('span');
      note.className = 'cell-note';
      note.textContent = `${Math.round(cond * 100)}%${qualityLabel}`;
      const bar = document.createElement('span');
      bar.className = 'cond-bar';
      const fill = document.createElement('span');
      fill.className = `cond-fill${cond < 0.25 ? ' critical' : cond < 0.55 ? ' worn' : ''}`;
      fill.style.width = `${Math.round(cond * 100)}%`;
      bar.appendChild(fill);
      const actions = document.createElement('div');
      actions.className = 'cell-actions';
      const equipBtn = document.createElement('button');
      equipBtn.type = 'button';
      equipBtn.textContent = this.equippedId === tool.id ? 'Na mão' : 'Equipar';
      equipBtn.addEventListener('click', () => this.equip(tool.id));
      const dismantleBtn = document.createElement('button');
      dismantleBtn.type = 'button';
      dismantleBtn.textContent = 'Desmontar';
      dismantleBtn.title = 'Devolve todas as partes, com o desgaste atual';
      dismantleBtn.addEventListener('click', () => this.dismantle(tool.id));
      actions.append(equipBtn, dismantleBtn);
      cell.append(icon, name, bar, note, actions);
      list.appendChild(cell);
    }
    const padded = Math.max(8, Math.ceil(this.crafted.length / 4) * 4);
    for (let i = this.crafted.length; i < padded; i++) {
      const empty = document.createElement('div');
      empty.className = 'cell empty';
      list.appendChild(empty);
    }
  }

  private refreshDiaryUi(): void {
    const list = document.getElementById('diary-list');
    if (!list) return;
    list.innerHTML = '';
    const known = new Set<string>(this.discoveries);
    if (this.exploration.state.bookTaken) for (const r of BOOK_RECIPES) known.add(r);
    for (const spot of this.exploration.state.pagesTaken) {
      for (const key of PAGE_RECIPES[spot]) known.add(key);
    }
    const entries = [...known].filter((k) => RECIPE_TEXT[k]);
    if (entries.length === 0) {
      list.innerHTML = '<div class="empty-note">Nenhuma descoberta ainda.</div>';
      return;
    }
    for (const key of entries) {
      const el = document.createElement('div');
      el.className = 'diary-entry';
      const discovered = this.discoveries.has(key);
      el.innerHTML = `${iconSvg(key, 26)}<span></span>`;
      el.lastElementChild!.textContent = `${RECIPE_TEXT[key].title} — ${recipeLine(key)}${discovered ? ' · descoberto por você' : ' · lido no livro/página'}`;
      list.appendChild(el);
    }
  }

  private togglePanel(force?: boolean): void {
    if (!this.panelEl) return;
    const open = force ?? this.panelEl.classList.contains('hidden');
    this.panelEl.classList.toggle('hidden', !open);
    if (open) {
      this.refreshPanel();
      if (document.pointerLockElement) document.exitPointerLock();
    } else {
      this.resetArmed = false;
      if (this.resetBtn) this.resetBtn.textContent = 'Recomeçar do zero';
    }
  }

  private updateObjective(): void {
    if (!this.objectiveEl) return;
    const total = ITEM_IDS.reduce((sum, id) => sum + this.total(id), 0);
    let text: string;
    if (this.discoveries.size === 0) {
      text = total >= 3
        ? 'Experimente construir com os itens na mochila (M)'
        : 'Colete recursos para sobreviver';
    } else if (!this.exploration.state.bookTaken && this.exploration.state.pagesTaken.length === 0) {
      text = 'Explore a ilha: há sinais de alguém que veio antes';
    } else if (!this.exploration.state.bookTaken) {
      text = 'Alguém viveu aqui… procure o livro dessa pessoa';
    } else {
      text = 'Você tem o livro. Continue explorando e construindo';
    }
    this.objectiveEl.textContent = text;
  }

  private showPopup(type: ResourceType): void {
    this.showTextPopup(`+1 ${META[type].label}`, type);
  }

  private showTextPopup(text: string, iconKey?: string): void {
    if (!this.popupsEl) return;
    const el = document.createElement('div');
    el.className = 'popup';
    if (iconKey) el.innerHTML = `${iconSvg(iconKey, 22)}<span></span>`;
    (el.lastElementChild ?? el).textContent = text;
    this.popupsEl.appendChild(el);
    while (this.popupsEl.children.length > 4) this.popupsEl.firstChild?.remove();
    window.setTimeout(() => el.remove(), 1700);
  }

  // --- Livro de receitas ----------------------------------------------------

  /** Abre o livro físico (completo) ou uma página solta recém-encontrada. */
  private openBook(pageSpot?: BookSpot): void {
    this.togglePanel(false);
    if (document.pointerLockElement) document.exitPointerLock();
    if (pageSpot) {
      this.bookView.open([buildLoosePage(pageSpot)], { loose: true });
    } else {
      this.bookView.open(buildBookPages(this.exploration.state.pagesTaken), {
        initialPage: this.bookPage,
        onPageChange: (page) => {
          this.bookPage = page;
          this.save();
        },
      });
    }
  }

  private closeBook(force = false): void {
    this.bookView.close(force);
  }

  // --- Interação ----------------------------------------------------------

  private bindInput(): void {
    window.addEventListener('keydown', (e) => {
      if (this.bookView.isOpen) {
        if (e.code === 'ArrowRight') this.bookView.turn(1);
        else if (e.code === 'ArrowLeft') this.bookView.turn(-1);
        else if (e.code === 'Escape') this.closeBook(true); // Esc guarda e volta ao jogo
        return;
      }
      if (e.repeat) return;
      if (e.code === 'KeyE') this.interact();
      if (e.code === 'KeyM' || e.code === 'Tab') {
        e.preventDefault();
        this.togglePanel();
      }
      if (e.code === 'Escape') {
        this.togglePanel(false);
        this.closeBook();
      }
      if (['Digit1', 'Digit2', 'Digit3', 'Digit4', 'Digit5', 'Digit6', 'Digit7', 'Digit8', 'Digit9'].includes(e.code)) {
        const index = Number(e.code.slice(-1)) - 1;
        const tool = this.crafted[index];
        if (tool) this.equip(tool.id);
        else if (index === this.crafted.length) this.equipShell();
      }
    });
    // Clique com ferramenta na mão = golpe/usar (desktop, pointer
    // lock). O primeiro clique só captura o mouse; os seguintes usam.
    window.addEventListener('mousedown', (e) => {
      if (e.button !== 0 || this.bookView.isOpen) return;
      if (this.panelEl && !this.panelEl.classList.contains('hidden')) return;
      if (document.pointerLockElement && (this.equipped() || this.shellEquipped)) this.useTool();
    });
    if (this.collectBtn) {
      const collect = (e: Event) => {
        e.preventDefault();
        this.interact();
      };
      this.collectBtn.addEventListener('touchstart', collect, { passive: false });
      this.collectBtn.addEventListener('pointerdown', collect);
    }
    if (this.useBtn) {
      const use = (e: Event) => {
        e.preventDefault();
        this.useTool();
      };
      this.useBtn.addEventListener('touchstart', use, { passive: false });
      this.useBtn.addEventListener('pointerdown', use);
    }
    document.getElementById('btn-fuse')?.addEventListener('click', () => this.tryFuse());
    document.querySelectorAll('.backpack-tab').forEach((el) => {
      el.addEventListener('click', () => {
        this.setBackpackTab((el as HTMLElement).dataset.tab as typeof this.backpackTab);
      });
    });
    document.getElementById('btn-book')?.addEventListener('click', () => this.openBook());
    if (this.resetBtn) {
      this.resetBtn.addEventListener('click', () => {
        if (!this.resetArmed) {
          this.resetArmed = true;
          this.resetBtn!.textContent = 'Tem certeza? Toque de novo';
          return;
        }
        this.resetAll();
        this.togglePanel(false);
      });
    }
    document.getElementById('btn-close-backpack')?.addEventListener('click', () => this.togglePanel(false));
  }

  private resetAll(): void {
    this.inventory = emptyInventory();
    this.crafted = [];
    this.looseParts = [];
    this.discoveries.clear();
    this.equippedId = null;
    this.shellEquipped = false;
    this.shellAnim = null;
    this.fusionSelection = {};
    this.fusionMsg = '';
    this.placed = [];
    this.rebuildPlaced();
    this.closeBook(true);
    this.bookPage = 0;
    this.exploration.state = {
      bookTaken: false,
      pagesTaken: [],
      wreckComponents: fullWreckComponents(),
      cabinComponents: fullCabinComponents(),
    };
    this.exploration.refresh();
    for (const [index] of this.treeState) this.vegetation.setTreeFelled(index, false);
    this.treeState.clear();
    for (const [index] of this.rockState) this.vegetation.setRockFraction(index, 1);
    this.rockState.clear();
    this.setAimedRock(null);
    for (const item of this.items) {
      item.available = true;
      item.respawnAt = 0;
      item.portionPresent?.fill(true);
      item.portionRespawnAt?.fill(0);
      this.refreshInstance(item);
    }
    try {
      window.localStorage.removeItem(SAVE_KEY);
      window.localStorage.removeItem(OLD_SAVE_KEY);
    } catch {
      // ignore
    }
    this.setAimed(null);
    this.setAimedExtra(null);
    this.refreshCounts();
    this.refreshHotbar();
    this.refreshHand();
    this.updateObjective();
    this.refreshPanel();
  }

  // --- Mira unificada: recurso, exploração, árvore ou pedra do cenário --

  /** Resto coletável de uma pedra do cenário (fonte por tamanho). */
  private rockRemaining(index: number): number {
    const rock = this.vegetation.rockSpots[index];
    if (!rock) return 0;
    return this.rockState.get(index)?.remaining ?? rockYield(rock.scale);
  }

  /**
   * Requisito da pedra pelo tamanho: pequena à mão; média exige
   * ferramenta de impacto equipada (machado/martelo/picareta);
   * grande/matacão exige picareta. Devolve a pista do que falta.
   */
  private rockRequirement(index: number): { ok: boolean; hint: string } {
    const rock = this.vegetation.rockSpots[index];
    if (!rock) return { ok: false, hint: '' };
    const cls = rockClass(rock.scale);
    const tool = this.equipped()?.kind;
    if (cls === 'pequena') return { ok: true, hint: 'Coletar pedra' };
    if (cls === 'media') {
      const ok = tool !== undefined && IMPACT_KINDS.includes(tool);
      return {
        ok,
        hint: ok ? 'Quebrar pedra' : 'Pedra média — equipe uma ferramenta de impacto (machado ou martelo)',
      };
    }
    const ok = tool !== undefined && PICK_KINDS.includes(tool);
    return { ok, hint: ok ? 'Quebrar matacão' : 'Matacão — precisa de uma picareta' };
  }

  private refreshPrompt(): void {
    const touch = document.body.classList.contains('touch');
    let label: string | null = null;
    if (this.aimed) label = `Coletar ${META[this.aimed.type].label.toLowerCase()}`;
    else if (this.aimedExtra) {
      label = this.aimedExtra.labelFor
        ? this.aimedExtra.labelFor(this.equipped()?.kind ?? null)
        : this.aimedExtra.label;
    } else if (this.aimedRock !== null) label = this.rockRequirement(this.aimedRock).hint;
    else if (this.aimedTree !== null) label = 'Cortar árvore';
    else if (this.waterAction === 'encher') label = 'Encher a concha de água';
    else if (this.waterAction === 'beber') label = 'Beber a água da concha';
    if (this.promptEl) {
      // Desktop: clique também usa a ferramenta — o prompt diz isso
      // (o Thiago não achou o botão de usar no desktop). Com
      // ferramenta equipada e sem alvo, o prompt ensina o golpe.
      const tool = this.equipped();
      if (!label && tool && !touch) {
        label = `usar ${toolDisplayName(tool).toLowerCase()}`;
      }
      if (label) {
        const text = touch ? label : tool ? `Clique ou E — ${label}` : `E — ${label}`;
        if (this.promptEl.textContent !== text) this.promptEl.textContent = text;
        this.promptEl.classList.add('visible');
      } else {
        this.promptEl.classList.remove('visible');
      }
    }
    this.collectBtn?.classList.toggle('visible', label !== null);
    if (this.collectBtn) {
      const rockCls = this.aimedRock !== null
        ? rockClass(this.vegetation.rockSpots[this.aimedRock].scale)
        : null;
      this.collectBtn.textContent = this.aimedTree !== null
        ? 'CORTAR'
        : rockCls && rockCls !== 'pequena'
          ? 'QUEBRAR'
          : this.waterAction
            ? (this.waterAction === 'encher' ? 'ENCHER' : 'BEBER')
            : 'COLETAR';
    }
    this.useBtn?.classList.toggle('visible', this.equipped() !== null || (this.shellEquipped && this.waterAction !== null));
  }

  private setAimed(item: ResourceItem | null): void {
    if (this.aimed === item) return;
    if (this.aimed) this.refreshInstance(this.aimed, false);
    this.aimed = item;
    if (item) this.refreshInstance(item, true);
    this.ring.visible = item !== null;
    if (item) this.ring.position.set(item.x, item.y + 0.06, item.z);
    this.refreshPrompt();
  }

  private setAimedExtra(extra: Interactable | null): void {
    if (this.aimedExtra === extra) return;
    this.aimedExtra = extra;
    this.refreshPrompt();
  }

  private setAimedTree(index: number | null): void {
    if (this.aimedTree === index) return;
    this.aimedTree = index;
    this.refreshPrompt();
  }

  private setAimedRock(index: number | null): void {
    if (this.aimedRock === index) return;
    this.aimedRock = index;
    if (index !== null) {
      const rock = this.vegetation.rockSpots[index];
      this.ring.visible = true;
      this.ring.position.set(rock.x, rock.y + 0.06, rock.z);
      this.ring.scale.setScalar(Math.max(0.55, rockVisualScale(rock.scale)));
    } else if (!this.aimed) {
      this.ring.visible = false;
    }
    this.refreshPrompt();
  }

  /**
   * Coleta da pedra do cenário: rende 1 pedra por vez, a fonte
   * encolhe e só some ao esgotar; renasce devagar longe do jogador.
   * Sem a ferramenta certa, só a pista — nada é consumido.
   */
  private collectRock(index: number): void {
    const rock = this.vegetation.rockSpots[index];
    if (!rock) return;
    const req = this.rockRequirement(index);
    if (!req.ok) {
      this.showTextPopup(req.hint);
      return;
    }
    const total = rockYield(rock.scale);
    const remaining = this.rockRemaining(index);
    if (remaining <= 0) return;
    // Variação forte rende 2 por golpe: picareta reforçada no
    // matacão, martelo de pedra maciça/picareta reforçada na média.
    const equippedKind = this.equipped()?.kind;
    const perHit = (rockClass(rock.scale) === 'grande' && equippedKind === 'picareta_reforcada')
      || (rockClass(rock.scale) === 'media'
        && (equippedKind === 'martelo_pedra' || equippedKind === 'picareta_reforcada'))
      ? 2 : 1;
    const gained = Math.min(remaining, perHit);
    const next = remaining - gained;
    const jitter = ((index * 41 + 17) % 100) / 100;
    this.rockState.set(index, {
      remaining: next,
      // Pedra renasce mais devagar que recurso solto: 6–10 min.
      respawnAt: next <= 0 ? Date.now() + lerp(360, 600, jitter) * 1000 : 0,
    });
    this.vegetation.setRockFraction(index, next / total);
    const tool = this.equipped();
    const cls = rockClass(rock.scale);
    if (tool && cls !== 'pequena') {
      this.swingT = 0;
      this.wearTool(tool, cls === 'grande' ? 0.045 : 0.035);
    }
    this.gainItem('pedra', gained);
    if (next <= 0) {
      this.showTextPopup('A pedra se esgotou — ela renasce devagar');
      this.setAimedRock(null);
    }
    this.save();
  }

  /** Concha como recipiente: encher na água (sem sede ainda, só a ação). */
  private fillShellWater(): void {
    if (!fillShell(this.inventory)) return;
    this.shellAnim = { kind: 'encher', t: 0 };
    this.refreshHand();
    this.showTextPopup('Concha com água', 'concha_agua');
    this.refreshHotbar();
    this.refreshCounts('concha_agua');
    this.refreshPanel();
    this.refreshPrompt();
    this.save();
  }

  /** Beber esvazia a concha, que volta a ser concha comum. */
  private drinkShellWater(): void {
    if (!drinkShell(this.inventory)) return;
    this.shellAnim = { kind: 'beber', t: 0 };
    this.refreshHand();
    this.showTextPopup('Você bebeu a água da concha');
    this.refreshHotbar();
    this.refreshCounts('concha');
    this.refreshPanel();
    this.refreshPrompt();
    this.save();
  }

  /** E / botão COLETAR: recurso, exploração, pedra, árvore ou água. */
  private interact(): void {
    if (this.aimed) this.collectAimed();
    else if (this.aimedExtra) this.aimedExtra.action();
    else if (this.aimedRock !== null) this.collectRock(this.aimedRock);
    else if (this.aimedTree !== null) this.useTool();
    else if (this.waterAction === 'encher') this.fillShellWater();
    else if (this.waterAction === 'beber') this.drinkShellWater();
  }

  private collectAimed(): void {
    const item = this.aimed;
    if (!item || !item.available) return;
    const { respawnMinSeconds, respawnMaxSeconds } = CONFIG.resources;
    if (isSource(item.type)) {
      const b = item.portionPresent!.indexOf(true);
      if (b < 0) return;
      item.portionPresent![b] = false;
      const jitter = ((item.index * 37 + b * 53 + item.type.length * 13) % 100) / 100;
      const delay = lerp(respawnMinSeconds, respawnMaxSeconds, jitter);
      item.portionRespawnAt![b] = Date.now() + delay * 1000;
      this.syncSource(item);
    } else {
      item.available = false;
      const jitter = ((item.index * 37 + item.type.length * 13) % 100) / 100;
      const delay = lerp(respawnMinSeconds, respawnMaxSeconds, jitter);
      item.respawnAt = Date.now() + delay * 1000;
    }
    this.refreshInstance(item, item.available);
    // Adaga de pedra colhe melhor: +1 extra a cada 4 colheitas de
    // fonte. Faca curta de concha corta fonte também, mas a lâmina
    // de concha desgasta rápido e não rende extra.
    let gained = 1;
    const tool = this.equipped();
    if (tool?.kind === 'espada' && isSource(item.type)) {
      // Espada corta melhor que a adaga: extra a cada 3 colheitas.
      this.daggerCounter++;
      if (this.daggerCounter % 3 === 0) gained = 2;
      this.wearTool(tool, 0.018);
    } else if (tool?.kind === 'adaga' && isSource(item.type)) {
      this.daggerCounter++;
      if (this.daggerCounter % 4 === 0) gained = 2;
      this.wearTool(tool, 0.02);
    } else if (tool?.kind === 'faca_pedra' && isSource(item.type)) {
      // Melhor que a de concha (rende extra de vez em quando e gasta
      // menos), pior que a adaga amarrada (extra a cada 6, não 4).
      this.daggerCounter++;
      if (this.daggerCounter % 6 === 0) gained = 2;
      this.wearTool(tool, 0.016);
    } else if (tool?.kind === 'faca' && isSource(item.type)) {
      this.wearTool(tool, 0.02);
    }
    this.gainItem(item.type, gained);
    if (!item.available) this.setAimed(null);
  }

  // --- Ferramentas: equipar, usar, desgastar, desmontar -------------------

  private equipped(): CraftedItem | null {
    return this.crafted.find((c) => c.id === this.equippedId) ?? null;
  }

  private equip(id: string): void {
    this.shellEquipped = false;
    this.equippedId = this.equippedId === id ? null : id;
    this.refreshHotbar();
    this.refreshHand();
    this.refreshCraftedUi();
    this.refreshPrompt();
    this.save();
  }

  /** Segura/guarda a concha-recipiente (barra ou célula da mochila). */
  private equipShell(): void {
    if (this.inventory.concha <= 0 && this.inventory.concha_agua <= 0) return;
    this.shellEquipped = !this.shellEquipped;
    if (this.shellEquipped) this.equippedId = null;
    // Segurar pela mochila fecha o painel: a mão com a concha aparece.
    if (this.shellEquipped) this.togglePanel(false);
    this.refreshHotbar();
    this.refreshHand();
    this.refreshPanel();
    this.refreshPrompt();
    this.save();
  }

  /** Desmonta devolvendo todas as partes COM o desgaste atual. */
  private dismantle(id: string): void {
    const tool = this.crafted.find((c) => c.id === id);
    if (!tool) return;
    const parts = disassemble(this.inventory, tool, this.looseParts);
    this.crafted = this.crafted.filter((c) => c.id !== id);
    if (this.equippedId === id) this.equippedId = this.crafted[0]?.id ?? null;
    this.showTextPopup(
      `Desmontado: ${parts.map((p) => `+${p.qty} ${ITEM_META[p.item].label} (${Math.round(p.condition * 100)}%)`).join(', ')}`,
    );
    this.refreshCounts();
    this.refreshPanel();
    this.refreshHotbar();
    this.refreshHand();
    this.refreshPrompt();
    this.save();
  }

  /**
   * Desgaste por parte: fio/ponta sofre mais, cabo menos, material
   * melhor dura mais. Parte que zera quebra SÓ ela (vira resto menor);
   * as outras voltam com o desgaste atual. Aviso antes de quebrar.
   */
  private wearTool(tool: CraftedItem, amount: number): void {
    const { broken, becameCritical } = wearToolParts(tool, amount);
    if (broken.length > 0) {
      const { scraps } = breakTool(this.inventory, this.looseParts, tool, broken);
      this.crafted = this.crafted.filter((c) => c.id !== tool.id);
      if (this.equippedId === tool.id) this.equippedId = this.crafted[0]?.id ?? null;
      const brokenNames = broken.map((p) => p.origin).join(', ');
      this.showTextPopup(
        `Quebrou: ${brokenNames} — resto e demais partes recuperados (${scraps.map((p) => ITEM_META[p.item].label).join(', ')})`, 'quebra',
      );
      this.refreshCounts();
      this.refreshPanel();
      this.refreshHand();
      this.refreshPrompt();
    } else if (becameCritical) {
      this.showTextPopup(`${toolDisplayName(tool)} quase quebrando (componente a ${Math.round(weakestPartCondition(tool) * 100)}%)`, 'alerta');
    }
    this.refreshHotbar();
    this.save();
  }

  private refreshHotbar(): void {
    const bar = document.getElementById('hotbar');
    if (!bar) return;
    bar.innerHTML = '';
    const hasShell = this.inventory.concha > 0 || this.inventory.concha_agua > 0;
    bar.classList.toggle('visible', this.crafted.length > 0 || hasShell);
    this.crafted.forEach((tool, i) => {
      const slot = document.createElement('div');
      slot.className = `hot-slot${tool.id === this.equippedId ? ' equipped' : ''}`;
      const cond = toolIntegrity(tool);
      slot.title = `${toolDisplayName(tool)} · integridade ${Math.round(cond * 100)}%`;
      slot.innerHTML = `<span class="hot-key">${i < 9 ? i + 1 : '·'}</span>${iconSvg(tool.kind, 30)}`
        + `<span class="hot-cond"><span class="hot-cond-fill${cond < 0.25 ? ' critical' : cond < 0.55 ? ' worn' : ''}" style="width:${Math.round(cond * 100)}%"></span></span>`;
      slot.addEventListener('click', () => this.equip(tool.id));
      bar.appendChild(slot);
    });
    // Concha-recipiente na barra, depois das ferramentas: segurar
    // para encher/beber vendo a mão com a concha. Não mexe na faca
    // curta de concha, que continua ferramenta construída à parte.
    if (hasShell) {
      const i = this.crafted.length;
      const slot = document.createElement('div');
      slot.className = `hot-slot${this.shellEquipped ? ' equipped' : ''}`;
      slot.title = this.inventory.concha_agua > 0 ? 'Concha com água' : 'Concha (recipiente)';
      slot.innerHTML = `<span class="hot-key">${i < 9 ? i + 1 : '·'}</span>${iconSvg(this.inventory.concha_agua > 0 ? 'concha_agua' : 'concha', 30)}`;
      slot.addEventListener('click', () => this.equipShell());
      bar.appendChild(slot);
    }
  }

  /**
   * Viewmodel em primeira pessoa: MÃO + antebraço low poly procedural
   * segurando a ferramenta (dedos envolvendo o cabo), no canto
   * inferior direito. Correção do defeito visto pelo Thiago: a posição
   * antiga (x=0,42 a 0,75 m) ficava FORA do frustum horizontal no
   * celular em pé (meia-largura visível ≈0,33 m nesse aspecto), então
   * a adaga equipada não aparecia. Agora a posição é calculada do
   * frustum real (fov/aspecto): sempre dentro da tela, sem cobrir o
   * centro, no celular e no PC. depthTest desligado + renderOrder
   * alto: a mão não atravessa parede de forma gritante (padrão FPS).
   */
  private layoutHand(camera: THREE.PerspectiveCamera): void {
    const dist = 0.68;
    const halfH = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)) * dist;
    const halfW = halfH * camera.aspect;
    const x = Math.min(0.34, Math.max(0.13, halfW * 0.56));
    const y = -halfH * 0.64;
    this.handGroup.position.set(x, y, -dist);
    // Inclinação da lâmina para cima/esquerda, menor no celular em pé
    // (tela estreita): a ponta fica no quadrante inferior direito,
    // sem cobrir a mira nem sair do frustum.
    this.handTiltZ = camera.aspect < 0.8 ? 0.1 : camera.aspect < 1.2 ? 0.18 : 0.3;
    this.handGroup.rotation.set(0.18, -0.22, this.handTiltZ);
    const scale = camera.aspect < 0.8 ? 0.8 : 1.0;
    this.handScale = scale;
    this.handGroup.scale.setScalar(scale);
    this.handBase = { x, y, z: -dist };
  }

  private handBase = { x: 0.3, y: -0.31, z: -0.68 };
  private handScale = 1;
  private handTiltZ = 0.3;

  private buildHandModels(): void {
    const wood = new THREE.MeshStandardMaterial({ color: 0x8a6238, flatShading: true, roughness: 1, emissive: 0x1c1005 });
    const stone = new THREE.MeshStandardMaterial({ color: 0x9a9284, flatShading: true, roughness: 1, emissive: 0x141210 });
    const shell = new THREE.MeshStandardMaterial({ color: 0xf6e3d3, flatShading: true, roughness: 0.65, emissive: 0x2a1a14 });
    const rope = new THREE.MeshStandardMaterial({ color: 0xc2a878, flatShading: true, roughness: 1, emissive: 0x1a1206 });
    const metal = new THREE.MeshStandardMaterial({ color: 0xaab4bc, flatShading: true, roughness: 0.45, metalness: 0.6, emissive: 0x10151a });
    // Pele com sombreamento SUAVE e um tom só: flat shading +
    // tons alternados por dedo caía no vale da estranheza
    // (observação do Thiago). Forma limpa e legível > detalhe.
    const skin = new THREE.MeshStandardMaterial({ color: 0xc0835c, flatShading: false, roughness: 0.82, emissive: 0x2a1408 });
    // Variação sutil de tom: palma/eminência um pouco mais clara,
    // dorso dos dedos um pouco mais fundo — pele, não plástico.
    const skinPalm = new THREE.MeshStandardMaterial({ color: 0xcb9168, flatShading: false, roughness: 0.88, emissive: 0x2a1408 });
    const skinDark = new THREE.MeshStandardMaterial({ color: 0xb57850, flatShading: false, roughness: 0.85, emissive: 0x241106 });
    const nail = new THREE.MeshStandardMaterial({ color: 0xe8c8b0, flatShading: false, roughness: 0.45, emissive: 0x201209 });
    const sleeve = new THREE.MeshStandardMaterial({ color: 0x2e6f6a, flatShading: true, roughness: 1, emissive: 0x061414 });
    const allMats = [wood, stone, shell, rope, metal, skin, skinPalm, skinDark, nail, sleeve];
    for (const mat of allMats) {
      // Viewmodel sempre por cima do mundo: sem teste de profundidade
      // e na fila dos transparentes com renderOrder altíssimo — a
      // água e as nuvens (transparentes, desenhadas depois dos
      // opacos) não cobrem mais a mão/ferramenta, nem de longe.
      // Névoa desligada: distância não lava o viewmodel.
      mat.depthTest = false;
      mat.depthWrite = false;
      mat.transparent = true;
      mat.fog = false;
    }

    const add = (g: THREE.Group, geo: THREE.BufferGeometry, mat: THREE.Material,
      x: number, y: number, z: number, rx = 0, ry = 0, rz = 0,
      sx = 1, sy = 1, sz = 1, order = 995): THREE.Mesh => {
      const mesh = new THREE.Mesh(geo, mat);
      mesh.position.set(x, y, z);
      mesh.rotation.set(rx, ry, rz);
      mesh.scale.set(sx, sy, sz);
      mesh.frustumCulled = false;
      mesh.renderOrder = order;
      g.add(mesh);
      return mesh;
    };

    /** Segmento cilíndrico entre dois pontos (antebraço alinhado). */
    const limb = (
      g: THREE.Group,
      from: THREE.Vector3,
      to: THREE.Vector3,
      radiusFrom: number,
      radiusTo: number,
      mat: THREE.Material,
      order: number,
    ): THREE.Mesh => {
      const dir = to.clone().sub(from);
      const length = dir.length();
      const mesh = add(
        g,
        new THREE.CylinderGeometry(radiusTo, radiusFrom, length, 12),
        mat,
        (from.x + to.x) / 2,
        (from.y + to.y) / 2,
        (from.z + to.z) / 2,
        0, 0, 0, 1, 1, 1, order,
      );
      mesh.quaternion.setFromUnitVectors(
        new THREE.Vector3(0, 1, 0),
        dir.normalize(),
      );
      return mesh;
    };

    /** Cápsula entre dois pontos: dedo/polegar sem articulação marcada. */
    const capsule = (
      g: THREE.Group,
      from: THREE.Vector3,
      to: THREE.Vector3,
      radius: number,
      mat: THREE.Material,
      order: number,
    ): THREE.Mesh => {
      const dir = to.clone().sub(from);
      const length = Math.max(0.001, dir.length());
      const mesh = add(
        g,
        new THREE.CapsuleGeometry(radius, length, 3, 10),
        mat,
        (from.x + to.x) / 2,
        (from.y + to.y) / 2,
        (from.z + to.z) / 2,
        0, 0, 0, 1, 1, 1, order,
      );
      mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
      return mesh;
    };

    /**
     * Mão segurando um cabo vertical (eixo Y) com empunhadura na
     * origem: antebraço vindo do canto inferior direito, palma atrás
     * do cabo, quatro dedos enrolados ao redor dele e polegar na
     * frente. `gripRadius` acompanha a grossura do cabo.
     */
    const buildHand = (gripRadius: number): THREE.Group => {
      const hand = new THREE.Group();
      // Proporções conferidas contra mão humana real, em escala do
      // viewmodel: palma ~0,19 de comprimento, dedo médio ~0,85 da
      // palma, mínimo bem mais curto, polegar nascendo baixo na
      // eminência (lado do indicador) e cruzando a frente.
      const wrist = new THREE.Vector3(gripRadius + 0.038, -0.1, 0.045);
      const elbow = new THREE.Vector3(0.37, -0.55, 0.21);
      limb(hand, elbow, wrist, 0.07, 0.045, skin, 990);
      const sleeveFrom = elbow.clone();
      const sleeveTo = elbow.clone().lerp(wrist, 0.3);
      limb(hand, sleeveFrom, sleeveTo, 0.086, 0.078, sleeve, 990);
      // Palma: forma única arredondada, mais longa que larga, dorso
      // para a câmera; eminência do polegar fundida no lado certo.
      add(hand, new THREE.SphereGeometry(0.082, 20, 16), skin,
        gripRadius + 0.044, -0.014, 0.034, 0.15, 0.25, -0.18, 0.7, 1.16, 0.6, 996);
      add(hand, new THREE.SphereGeometry(0.052, 18, 14), skinPalm,
        gripRadius + 0.04, 0.038, 0.05, 0.35, 0.2, -0.55, 0.78, 1.3, 0.68, 996);
      // Quatro dedos enrolando o cabo: comprimento por dedo (médio
      // maior, mínimo menor), nós suaves nas juntas (esfera achatada
      // só um fio mais larga que o dedo), ponta afinando com unha
      // discreta no dorso da falange final.
      const fingerY = [0.054, 0.019, -0.016, -0.05];
      const fingerSweep = [3.75, 4.0, 3.85, 3.3];
      const fingerR = [0.0185, 0.0195, 0.0185, 0.016];
      fingerY.forEach((fy, i) => {
        const r = gripRadius + 0.0135;
        const start = -0.3;
        const end = start + fingerSweep[i];
        const segments = 4;
        let prev = new THREE.Vector3(Math.cos(start) * r, fy, Math.sin(start) * r);
        for (let seg = 1; seg <= segments; seg++) {
          const a = start + ((end - start) * seg) / segments;
          const point = new THREE.Vector3(Math.cos(a) * r, fy, Math.sin(a) * r);
          const taper = 1 - (seg / segments) * 0.26;
          capsule(hand, prev, point, fingerR[i] * taper, i % 2 ? skinDark : skin, 997);
          if (seg < segments) {
            // Nó suave: volume discreto na junta, sem bolinha solta.
            add(hand, new THREE.SphereGeometry(fingerR[i] * taper * 1.06, 12, 10), skin,
              point.x, point.y, point.z, 0, 0, 0, 1, 0.92, 1, 997);
          }
          prev = point;
        }
        // Unha: elipsoide achatado no dorso da ponta, virado para fora.
        const tipDir = new THREE.Vector3(Math.cos(end), 0, Math.sin(end));
        const nailMesh = add(hand, new THREE.SphereGeometry(0.011, 12, 10), nail,
          prev.x + tipDir.x * 0.012, prev.y + 0.004, prev.z + tipDir.z * 0.012,
          0, 0, 0, 0.85, 0.42, 1.25, 998);
        nailMesh.lookAt(
          nailMesh.position.clone().add(tipDir).add(new THREE.Vector3(0, 0.35, 0)),
        );
      });
      // Polegar: nasce baixo na eminência, sobe cruzando a frente
      // dos dedos na diagonal e fecha sobre o indicador/médio,
      // com unha própria. É o que marca a mão como DIREITA.
      const thumbBase = new THREE.Vector3(gripRadius + 0.042, 0.062, 0.04);
      const thumbMid = new THREE.Vector3(0.016, 0.066, gripRadius + 0.044);
      const thumbTip = new THREE.Vector3(-gripRadius - 0.026, 0.034, gripRadius + 0.022);
      capsule(hand, thumbBase, thumbMid, 0.0215, skinPalm, 998);
      capsule(hand, thumbMid, thumbTip, 0.018, skin, 998);
      add(hand, new THREE.SphereGeometry(0.019, 12, 10), skin,
        thumbMid.x, thumbMid.y, thumbMid.z, 0, 0, 0, 1, 0.92, 1, 998);
      add(hand, new THREE.SphereGeometry(0.012, 12, 10), nail,
        thumbTip.x - 0.004, thumbTip.y + 0.01, thumbTip.z + 0.012,
        -0.5, 0.3, 0.4, 0.9, 0.42, 1.25, 998);
      return hand;
    };

    /**
     * Mão DIREITA em concha segurando a concha-recipiente por baixo:
     * palma para cima, dedos apontando para longe da câmera e
     * curvando na borda da frente, polegar do lado ESQUERDO de quem
     * olha (é assim que a mão direita fica com a palma para cima —
     * a versão anterior estava espelhada, observação do Thiago).
     */
    const buildCupHand = (): THREE.Group => {
      const hand = new THREE.Group();
      const wrist = new THREE.Vector3(0.055, -0.1, 0.115);
      const elbow = new THREE.Vector3(0.4, -0.55, 0.24);
      limb(hand, elbow, wrist, 0.07, 0.045, skin, 990);
      limb(hand, elbow.clone(), elbow.clone().lerp(wrist, 0.3), 0.086, 0.078, sleeve, 990);
      // Palma aberta sob a concha, oca de leve (concha de verdade):
      // dorso arredondado embaixo, eminência do polegar à esquerda.
      add(hand, new THREE.SphereGeometry(0.085, 20, 16), skin,
        0.005, -0.062, 0.005, 0.45, 0.1, -0.3, 1.02, 0.52, 1.0, 996);
      add(hand, new THREE.SphereGeometry(0.05, 18, 14), skinPalm,
        -0.058, -0.045, 0.045, 0.5, -0.2, 0.65, 0.78, 1.25, 0.7, 996);
      // Dedos na borda da frente (longe da câmera), comprimentos
      // reais: médio mais longo, mínimo mais curto, nós suaves e
      // unhas no dorso das pontas.
      const fingerX = [-0.052, -0.018, 0.016, 0.048];
      const fingerLen = [1.0, 1.12, 1.04, 0.82];
      fingerX.forEach((fx, i) => {
        const len = fingerLen[i];
        const base = new THREE.Vector3(fx, -0.055, -0.062);
        const mid = new THREE.Vector3(fx * 1.04, -0.032, -0.062 - 0.038 * len);
        const tip = new THREE.Vector3(fx * 1.02, 0.002 + (len - 0.82) * 0.02, -0.062 - 0.052 * len);
        capsule(hand, base, mid, 0.018, i % 2 ? skinDark : skin, 997);
        capsule(hand, mid, tip, 0.0155, skin, 997);
        add(hand, new THREE.SphereGeometry(0.0175, 12, 10), skin,
          mid.x, mid.y, mid.z, 0, 0, 0, 1, 0.9, 1, 997);
        add(hand, new THREE.SphereGeometry(0.0105, 12, 10), nail,
          tip.x, tip.y + 0.011, tip.z + 0.004, -0.7, 0, 0, 0.85, 0.42, 1.2, 998);
      });
      // Polegar do lado certo (esquerdo de quem olha): nasce na
      // eminência, sobe pela lateral da concha e apoia na borda.
      const thumbBase = new THREE.Vector3(-0.07, -0.05, 0.055);
      const thumbMid = new THREE.Vector3(-0.105, -0.012, 0.005);
      const thumbTip = new THREE.Vector3(-0.098, 0.028, -0.042);
      capsule(hand, thumbBase, thumbMid, 0.021, skinPalm, 998);
      capsule(hand, thumbMid, thumbTip, 0.0175, skin, 998);
      add(hand, new THREE.SphereGeometry(0.0185, 12, 10), skin,
        thumbMid.x, thumbMid.y, thumbMid.z, 0, 0, 0, 1, 0.92, 1, 998);
      add(hand, new THREE.SphereGeometry(0.0115, 12, 10), nail,
        thumbTip.x - 0.008, thumbTip.y + 0.008, thumbTip.z - 0.002,
        -0.4, 0, 0.7, 0.9, 0.42, 1.2, 998);
      return hand;
    };

    // Concha-recipiente de verdade: leque/vieira com charneira
    // perto do pulso, sulcos radiais, borda ondulada e interior
    // perolado côncavo segurando a água. Geometria em grade polar:
    // raio e ângulo a partir da charneira, altura de tigela rasa.
    const shellCup = new THREE.Group();
    const shellInner = new THREE.MeshStandardMaterial({
      color: 0xf7e3d2, flatShading: false, roughness: 0.32,
      emissive: 0x2e1c16, side: THREE.DoubleSide,
    });
    const shellOuter = new THREE.MeshStandardMaterial({
      color: 0xe0a37e, flatShading: false, roughness: 0.6,
      emissive: 0x241208, side: THREE.DoubleSide,
    });
    const waterMat = new THREE.MeshStandardMaterial({
      color: 0x3f9fd8, flatShading: false, roughness: 0.15,
      emissive: 0x0a2438,
    });
    for (const mat of [shellInner, shellOuter, waterMat]) {
      mat.depthTest = false;
      mat.depthWrite = false;
      mat.transparent = true;
      mat.fog = false;
    }
    const SHELL_R = 0.165;
    const shellPoint = (radiusFrac: number, angle: number): THREE.Vector3 => {
      // Borda ondulada: o raio final varia com o ângulo (vieira).
      const edge = 1 + Math.sin(angle * 9) * 0.035;
      const r = SHELL_R * radiusFrac * edge;
      // Charneira atrás (+Z, perto do pulso), leque abrindo p/ -Z.
      const x = Math.sin(angle) * r;
      const z = 0.082 - Math.cos(angle) * r;
      // Tigela côncava + ondulação dos sulcos radiais.
      const y = -0.028 + radiusFrac * radiusFrac * 0.062
        + Math.sin(angle * 9) * 0.0055 * radiusFrac;
      return new THREE.Vector3(x, y, z);
    };
    const shellGeometry = (): THREE.BufferGeometry => {
      const rings = 9;
      const spokes = 28;
      const positions: number[] = [];
      const indices: number[] = [];
      for (let ring = 0; ring <= rings; ring++) {
        for (let spoke = 0; spoke <= spokes; spoke++) {
          const angle = -1.08 + (spoke / spokes) * 2.16;
          const p = shellPoint(ring / rings, angle);
          positions.push(p.x, p.y, p.z);
        }
      }
      for (let ring = 0; ring < rings; ring++) {
        for (let spoke = 0; spoke < spokes; spoke++) {
          const a = ring * (spokes + 1) + spoke;
          const b = a + spokes + 1;
          indices.push(a, b, a + 1, b, b + 1, a + 1);
        }
      }
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
      geo.setIndex(indices);
      geo.computeVertexNormals();
      return geo;
    };
    // Fora rosada um fio abaixo, dentro perolado por cima.
    const shellOuterMesh = add(shellCup, shellGeometry(), shellOuter, 0, -0.007, 0, 0, 0, 0, 1.01, 1, 1.01, 994);
    shellOuterMesh.frustumCulled = false;
    const shellInnerMesh = add(shellCup, shellGeometry(), shellInner, 0, 0, 0, 0, 0, 0, 1, 1, 1, 995);
    shellInnerMesh.frustumCulled = false;
    // Sulcos radiais em relevo, da charneira até a borda ondulada.
    for (let i = 0; i <= 10; i++) {
      const angle = -1.0 + i * 0.2;
      capsule(shellCup, shellPoint(0.12, angle).add(new THREE.Vector3(0, -0.004, 0)),
        shellPoint(0.99, angle).add(new THREE.Vector3(0, -0.004, 0)),
        0.0042, shellOuter, 996);
    }
    // Charneira (orelhas da vieira) atrás, perto do pulso.
    add(shellCup, new THREE.SphereGeometry(0.026, 14, 10), shellOuter,
      -0.045, -0.018, 0.082, 0, 0.4, 0, 1.5, 0.65, 0.8, 995);
    add(shellCup, new THREE.SphereGeometry(0.026, 14, 10), shellOuter,
      0.045, -0.018, 0.082, 0, -0.4, 0, 1.5, 0.65, 0.8, 995);
    // Água dentro da tigela: disco elíptico no fundo do leque.
    this.shellWaterMesh = add(shellCup, new THREE.CircleGeometry(0.088, 28), waterMat,
      0, 0.012, -0.018, -Math.PI / 2, 0, 0, 1.12, 0.92, 1, 996);
    shellCup.add(buildCupHand());
    shellCup.visible = false;
    this.shellModel = shellCup;
    this.handGroup.add(shellCup);

    // Machado: cabo grosso, cabeça de pedra no topo.
    const axe = new THREE.Group();
    add(axe, new THREE.CylinderGeometry(0.026, 0.032, 0.66, 7), wood, 0, 0.1, 0);
    add(axe, new THREE.DodecahedronGeometry(0.15, 0), stone, -0.07, 0.42, -0.02, 0.4, 0.3, 0.35, 1.25, 0.85, 0.55);
    add(axe, new THREE.TorusGeometry(0.042, 0.02, 6, 12), rope, 0, 0.36, 0, Math.PI / 2, 0, 0);
    axe.add(buildHand(0.03));
    this.handModels.set('machado', axe);

    // Adaga: cabo curto, lâmina de concha/pedra apontando para cima.
    const dagger = new THREE.Group();
    add(dagger, new THREE.CylinderGeometry(0.024, 0.029, 0.26, 7), wood, 0, -0.01, 0);
    add(dagger, new THREE.TorusGeometry(0.038, 0.018, 6, 12), rope, 0, 0.11, 0, Math.PI / 2, 0, 0);
    add(dagger, new THREE.ConeGeometry(0.062, 0.42, 6), stone, -0.015, 0.36, -0.01, 0, 0, 0.1, 1, 1, 0.42);
    dagger.add(buildHand(0.027));
    this.handModels.set('adaga', dagger);

    // Espada: punho curto com guarda e lâmina longa de pedra.
    const sword = new THREE.Group();
    add(sword, new THREE.CylinderGeometry(0.023, 0.028, 0.26, 7), wood, 0, -0.01, 0);
    add(sword, new THREE.TorusGeometry(0.037, 0.017, 6, 12), rope, 0, 0.11, 0, Math.PI / 2, 0, 0);
    add(sword, new THREE.BoxGeometry(0.2, 0.035, 0.05), wood, 0, 0.15, 0, 0, 0, 0.06);
    add(sword, new THREE.ConeGeometry(0.07, 0.72, 6), stone, -0.02, 0.52, -0.01, 0, 0, 0.07, 1, 1, 0.36);
    sword.add(buildHand(0.026));
    this.handModels.set('espada', sword);

    // Faca curta: cabo curto, lâmina de concha menor e mais larga.
    const knife = new THREE.Group();
    add(knife, new THREE.CylinderGeometry(0.022, 0.027, 0.22, 7), wood, 0, -0.02, 0);
    add(knife, new THREE.TorusGeometry(0.036, 0.017, 6, 12), rope, 0, 0.09, 0, Math.PI / 2, 0, 0);
    add(knife, new THREE.ConeGeometry(0.075, 0.3, 6), shell, -0.012, 0.27, -0.01, 0, 0, 0.14, 1, 1, 0.38);
    knife.add(buildHand(0.025));
    this.handModels.set('faca', knife);

    // Lança: haste longa na diagonal, ponta de pedra no alto.
    const spear = new THREE.Group();
    add(spear, new THREE.CylinderGeometry(0.02, 0.026, 1.3, 7), wood, 0, 0.22, 0);
    add(spear, new THREE.TorusGeometry(0.034, 0.016, 6, 12), rope, 0, 0.82, 0, Math.PI / 2, 0, 0);
    add(spear, new THREE.ConeGeometry(0.055, 0.34, 6), stone, 0, 1.0, 0, 0, 0, 0, 1, 1, 0.5);
    spear.scale.setScalar(0.68);
    spear.add(buildHand(0.024));
    this.handModels.set('lanca', spear);

    // Picareta: cabo longo, ponta curva de pedra atravessada no topo.
    const pick = new THREE.Group();
    add(pick, new THREE.CylinderGeometry(0.024, 0.03, 0.78, 7), wood, 0, 0.16, 0);
    add(pick, new THREE.TorusGeometry(0.04, 0.019, 6, 12), rope, 0, 0.48, 0, Math.PI / 2, 0, 0);
    add(pick, new THREE.ConeGeometry(0.07, 0.44, 6), stone, -0.16, 0.52, -0.02, 0, 0, 1.85, 1, 1, 0.5);
    add(pick, new THREE.ConeGeometry(0.06, 0.3, 6), stone, 0.12, 0.54, -0.02, 0, 0, -1.7, 1, 1, 0.5);
    pick.add(buildHand(0.028));
    this.handModels.set('picareta', pick);

    // Martelo: cabo curto, cabeça pesada de pedra dos dois lados.
    const hammer = new THREE.Group();
    add(hammer, new THREE.CylinderGeometry(0.026, 0.032, 0.56, 7), wood, 0, 0.08, 0);
    add(hammer, new THREE.TorusGeometry(0.042, 0.02, 6, 12), rope, 0, 0.32, 0, Math.PI / 2, 0, 0);
    add(hammer, new THREE.DodecahedronGeometry(0.14, 0), stone, -0.1, 0.4, -0.02, 0.3, 0.5, 0.2, 1.1, 0.9, 0.8);
    add(hammer, new THREE.DodecahedronGeometry(0.12, 0), stone, 0.1, 0.41, -0.02, 0.7, 0.2, 0.4, 1.05, 0.9, 0.8);
    hammer.add(buildHand(0.03));
    this.handModels.set('martelo', hammer);

    // --- Variações (quantidade/material mudam o tamanho na mão) ---
    // Machado grande: cabo grosso e cabeça dupla de pedra.
    const bigAxe = new THREE.Group();
    add(bigAxe, new THREE.CylinderGeometry(0.034, 0.042, 0.82, 7), wood, 0, 0.14, 0);
    add(bigAxe, new THREE.DodecahedronGeometry(0.19, 0), stone, -0.1, 0.52, -0.02, 0.4, 0.3, 0.35, 1.3, 0.9, 0.55);
    add(bigAxe, new THREE.DodecahedronGeometry(0.14, 0), stone, 0.08, 0.55, -0.02, 0.2, 0.6, 0.2, 1.1, 0.85, 0.55);
    add(bigAxe, new THREE.TorusGeometry(0.052, 0.026, 6, 12), rope, 0, 0.44, 0, Math.PI / 2, 0, 0);
    add(bigAxe, new THREE.TorusGeometry(0.05, 0.024, 6, 12), rope, 0, 0.38, 0, Math.PI / 2, 0, 0);
    bigAxe.add(buildHand(0.038));
    this.handModels.set('machado_grande', bigAxe);

    // Faca de pedra: lâmina de pedra menor que a adaga, sem amarra.
    const stoneKnife = new THREE.Group();
    add(stoneKnife, new THREE.CylinderGeometry(0.023, 0.028, 0.24, 7), wood, 0, -0.01, 0);
    add(stoneKnife, new THREE.ConeGeometry(0.058, 0.34, 6), stone, -0.013, 0.3, -0.01, 0, 0, 0.12, 1, 1, 0.42);
    stoneKnife.add(buildHand(0.026));
    this.handModels.set('faca_pedra', stoneKnife);

    // Lança longa: haste bem mais comprida que a comum.
    const longSpear = new THREE.Group();
    add(longSpear, new THREE.CylinderGeometry(0.018, 0.025, 1.75, 7), wood, 0, 0.34, 0);
    add(longSpear, new THREE.TorusGeometry(0.032, 0.015, 6, 12), rope, 0, 1.14, 0, Math.PI / 2, 0, 0);
    add(longSpear, new THREE.ConeGeometry(0.055, 0.36, 6), stone, 0, 1.36, 0, 0, 0, 0, 1, 1, 0.5);
    longSpear.scale.setScalar(0.62);
    longSpear.add(buildHand(0.024));
    this.handModels.set('lanca_longa', longSpear);

    // Picareta reforçada: pontas de metal e amarra dupla.
    const reinfPick = new THREE.Group();
    add(reinfPick, new THREE.CylinderGeometry(0.026, 0.033, 0.84, 7), wood, 0, 0.18, 0);
    add(reinfPick, new THREE.TorusGeometry(0.044, 0.021, 6, 12), rope, 0, 0.52, 0, Math.PI / 2, 0, 0);
    add(reinfPick, new THREE.TorusGeometry(0.042, 0.019, 6, 12), rope, 0, 0.46, 0, Math.PI / 2, 0, 0);
    add(reinfPick, new THREE.ConeGeometry(0.075, 0.5, 6), metal, -0.18, 0.56, -0.02, 0, 0, 1.85, 1, 1, 0.5);
    add(reinfPick, new THREE.ConeGeometry(0.065, 0.34, 6), metal, 0.14, 0.58, -0.02, 0, 0, -1.7, 1, 1, 0.5);
    reinfPick.add(buildHand(0.03));
    this.handModels.set('picareta_reforcada', reinfPick);

    // Martelo de pedra maciça: cabeça tripla, bem maior.
    const bigHammer = new THREE.Group();
    add(bigHammer, new THREE.CylinderGeometry(0.03, 0.037, 0.62, 7), wood, 0, 0.1, 0);
    add(bigHammer, new THREE.TorusGeometry(0.048, 0.023, 6, 12), rope, 0, 0.36, 0, Math.PI / 2, 0, 0);
    add(bigHammer, new THREE.DodecahedronGeometry(0.18, 0), stone, -0.12, 0.46, -0.02, 0.3, 0.5, 0.2, 1.15, 0.95, 0.85);
    add(bigHammer, new THREE.DodecahedronGeometry(0.16, 0), stone, 0.12, 0.47, -0.02, 0.7, 0.2, 0.4, 1.1, 0.95, 0.85);
    add(bigHammer, new THREE.DodecahedronGeometry(0.13, 0), stone, 0, 0.58, -0.02, 0.5, 0.4, 0.3, 1, 0.9, 0.8);
    bigHammer.add(buildHand(0.034));
    this.handModels.set('martelo_pedra', bigHammer);

    for (const model of this.handModels.values()) {
      model.visible = false;
      this.handGroup.add(model);
    }
  }

  private refreshHand(): void {
    const tool = this.equipped();
    const showShell = this.shellEquipped || this.shellAnim !== null;
    for (const [kind, model] of this.handModels) {
      model.visible = !showShell && tool?.kind === kind;
    }
    if (this.shellModel) this.shellModel.visible = showShell;
    if (this.shellWaterMesh) {
      // Beber: a água some no meio do gesto, não no clique.
      const drinking = this.shellAnim?.kind === 'beber' && this.shellAnim.t < 0.55;
      this.shellWaterMesh.visible = this.inventory.concha_agua > 0 || drinking;
    }
  }

  /** Golpe com a ferramenta equipada (clique / USAR / E na árvore). */
  private useTool(): void {
    const tool = this.equipped();
    if (!tool) {
      // Concha na mão: usar é encher na água ou beber.
      if (this.shellEquipped && this.waterAction) this.interact();
      return;
    }
    // Ferramenta grande é pesada: golpe mais lento, com intervalo
    // mínimo entre golpes (machado grande/martelo maciço/lança longa).
    const nowMs = performance.now();
    if (nowMs < this.nextSwingAt) return;
    this.nextSwingAt = nowMs + toolSwingCooldown(tool.kind) * 1000;
    this.swingT = 0;
    if (this.aimedRock !== null) {
      this.collectRock(this.aimedRock);
    } else if (this.aimedExtra
      && (this.aimedExtra.id.startsWith('naufragio-') || this.aimedExtra.id.startsWith('cabana-'))) {
      this.aimedExtra.action();
    } else if (AXE_KINDS.includes(tool.kind) && this.aimedTree !== null) {
      this.chopTree(this.aimedTree, tool);
    } else if ((tool.kind === 'adaga' || tool.kind === 'espada' || tool.kind === 'faca' || tool.kind === 'faca_pedra') && this.aimed && isSource(this.aimed.type)) {
      this.collectAimed();
    } else {
      // Golpe no ar desgasta pouco; lança já preparada para o uso
      // futuro (caça) com o mesmo desgaste por parte.
      this.wearTool(tool, 0.004);
    }
  }

  private chopTree(index: number, tool: CraftedItem): void {
    const state = this.treeState.get(index) ?? { hits: 0, felledUntil: 0 };
    if (state.felledUntil > Date.now()) return;
    // Machado grande corta mais rápido: cada golpe vale por ~dois.
    state.hits += tool.kind === 'machado_grande' ? 2 : 1;
    this.treeShake.set(index, 0.09);
    this.vegetation.shakeTree(index, 0.09);
    this.gainItem('madeira', 1);
    const hitsNeeded = 5 - tool.quality; // ferramenta melhor derruba antes
    if (state.hits >= hitsNeeded) {
      state.hits = 0;
      // Renasce devagar (10 min) e só longe do jogador — fonte no ciclo.
      state.felledUntil = Date.now() + 10 * 60 * 1000;
      this.vegetation.setTreeFelled(index, true);
      if (tool.kind === 'machado_grande') this.gainItem('madeira', 2, true);
      this.showTextPopup(tool.kind === 'machado_grande'
        ? 'Árvore derrubada — +2 madeiras do tronco'
        : 'Árvore derrubada — ficou o toco', 'arvore');
      this.setAimedTree(null);
    }
    this.treeState.set(index, state);
    this.wearTool(tool, 0.045);
    this.save();
  }

  // --- Fogueira / abrigo colocáveis ----------------------------------------

  private placeStructure(kind: PlacedKind): void {
    if (this.inventory[kind] <= 0) return;
    const dir = tmpVec.set(this.lastCamDir.x, 0, this.lastCamDir.z).normalize();
    const x = this.lastPlayerPos.x + dir.x * 2.3;
    const z = this.lastPlayerPos.z + dir.z * 2.3;
    const y = terrainHeight(x, z);
    if (y < 0.15) {
      this.fusionMsg = CONSTRUCTION_FAIL_MESSAGE;
      this.refreshFusionUi();
      return;
    }
    this.inventory[kind]--;
    const duration = FIRE_DURATION_MS[kind];
    this.placed.push({
      kind, x, y, z, rot: Math.atan2(dir.x, dir.z),
      until: duration ? Date.now() + duration : undefined,
      integrity: kind === 'abrigo_reforcado' ? 2 : 1,
    });
    this.rebuildPlaced();
    this.togglePanel(false);
    this.showTextPopup(
      kind === 'fogueira' ? 'Fogueira colocada'
        : kind === 'fogueira_grande' ? 'Fogueira grande colocada — luz maior, dura bem mais'
          : kind === 'mesa' ? 'Mesa de trabalho colocada'
            : kind === 'abrigo_reforcado' ? 'Abrigo reforçado colocado'
              : 'Abrigo colocado', kind,
    );
    this.refreshCounts();
    this.refreshPanel();
    this.save();
  }

  private rebuildPlaced(): void {
    this.placedGroup.clear();
    this.fireLights = [];
    const stoneMat = new THREE.MeshStandardMaterial({ color: 0x8d8578, flatShading: true, roughness: 1 });
    const woodMat = new THREE.MeshStandardMaterial({ color: 0x7a5230, flatShading: true, roughness: 1 });
    const leafMat = new THREE.MeshStandardMaterial({ color: 0x557f3a, flatShading: true, roughness: 1 });
    for (const pl of this.placed) {
      const g = new THREE.Group();
      g.position.set(pl.x, pl.y, pl.z);
      g.rotation.y = pl.rot;
      if (pl.kind === 'fogueira' || pl.kind === 'fogueira_grande') {
        const grande = pl.kind === 'fogueira_grande';
        const scale = grande ? 1.5 : 1;
        const stoneCount = grande ? 12 : 8;
        for (let i = 0; i < stoneCount; i++) {
          const a = (i / stoneCount) * Math.PI * 2;
          const stone = new THREE.Mesh(new THREE.DodecahedronGeometry(0.19 * scale, 0), stoneMat);
          stone.position.set(Math.cos(a) * 0.62 * scale, 0.1 * scale, Math.sin(a) * 0.62 * scale);
          stone.castShadow = true;
          g.add(stone);
        }
        const logCount = grande ? 7 : 4;
        for (let i = 0; i < logCount; i++) {
          const log = new THREE.Mesh(new THREE.CylinderGeometry(0.06 * scale, 0.08 * scale, 0.95 * scale, 6), woodMat);
          const a = (i / logCount) * Math.PI * 2 + 0.4;
          log.position.set(Math.cos(a) * 0.18 * scale, 0.16 * scale, Math.sin(a) * 0.18 * scale);
          log.rotation.set(Math.PI / 2.6, 0, a);
          log.castShadow = true;
          g.add(log);
        }
        const lit = !pl.expired && (pl.until === undefined || pl.until > Date.now());
        if (lit) {
          const flames = new THREE.Group();
          const flameMats = [
            new THREE.MeshBasicMaterial({ color: 0xff7a26 }),
            new THREE.MeshBasicMaterial({ color: 0xffb03a }),
            new THREE.MeshBasicMaterial({ color: 0xffe08a }),
          ];
          flameMats.forEach((mat, i) => {
            const cone = new THREE.Mesh(
              new THREE.ConeGeometry((0.34 - i * 0.09) * scale, (0.95 - i * 0.18) * scale, 6), mat,
            );
            cone.position.y = (0.55 + i * 0.12) * scale;
            flames.add(cone);
          });
          g.add(flames);
          // Fogueira grande: luz maior e alcance maior.
          const light = new THREE.PointLight(0xff9a3c, grande ? 26 : 14, grande ? 20 : 13, 1.8);
          light.position.y = 1.0 * scale;
          g.add(light);
          this.fireLights.push({ light, flames, phase: Math.random() * 10 });
        }
      } else if (pl.kind === 'mesa') {
        // Mesa de trabalho: tampo de tábuas, pernas e travessas.
        const topMat = new THREE.MeshStandardMaterial({ color: 0xa97c4c, flatShading: true, roughness: 1 });
        for (let i = 0; i < 3; i++) {
          const plank = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.1, 0.34), topMat);
          plank.position.set(0, 0.8, -0.36 + i * 0.36);
          plank.castShadow = true;
          plank.receiveShadow = true;
          g.add(plank);
        }
        for (const sx of [-1, 1]) {
          for (const sz of [-1, 1]) {
            const leg = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.8, 0.13), woodMat);
            leg.position.set(sx * 0.8, 0.4, sz * 0.42);
            leg.castShadow = true;
            g.add(leg);
          }
          const brace = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.08, 0.9), woodMat);
          brace.position.set(sx * 0.8, 0.28, 0);
          g.add(brace);
        }
        const shelf = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.07, 0.8), woodMat);
        shelf.position.y = 0.24;
        shelf.castShadow = true;
        g.add(shelf);
        // Ferramentinha sobre o tampo: lê como lugar de trabalho.
        const mini = new THREE.Mesh(new THREE.DodecahedronGeometry(0.11, 0), stoneMat);
        mini.position.set(-0.55, 0.92, 0.1);
        mini.castShadow = true;
        g.add(mini);
      } else {
        // Abrigo em A: duas águas de galhos/folhas + fundo. O
        // reforçado é maior, com cobertura mais grossa e mais varas.
        const reforcado = pl.kind === 'abrigo_reforcado';
        if (reforcado) g.scale.setScalar(1.22);
        for (const side of [-1, 1]) {
          const roof = new THREE.Mesh(
            new THREE.BoxGeometry(2.6, reforcado ? 0.22 : 0.12, 2.5), leafMat,
          );
          roof.position.set(side * 0.82, 1.05, 0);
          roof.rotation.z = side * -0.82;
          roof.castShadow = true;
          roof.receiveShadow = true;
          g.add(roof);
          const poleCount = reforcado ? 5 : 3;
          for (let i = 0; i < poleCount; i++) {
            const pole = new THREE.Mesh(
              new THREE.CylinderGeometry(reforcado ? 0.07 : 0.05, reforcado ? 0.085 : 0.06, 2.3, 6), woodMat,
            );
            pole.position.set(side * 0.85, 1.0, -1.0 + (i * 2.0) / (poleCount - 1));
            pole.rotation.z = side * -0.82;
            pole.castShadow = true;
            g.add(pole);
          }
        }
        const back = new THREE.Mesh(new THREE.BoxGeometry(2.3, 1.7, 0.12), leafMat);
        back.position.set(0, 0.85, -1.15);
        back.castShadow = true;
        g.add(back);
        const ridge = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 2.7, 6), woodMat);
        ridge.rotation.x = Math.PI / 2;
        ridge.position.y = 1.78;
        g.add(ridge);
      }
      this.placedGroup.add(g);
    }
  }

  /** Chamado a cada quadro: mira, destaque, respawn longe do jogador. */
  update(dt: number, camera: THREE.PerspectiveCamera, playerPos: THREE.Vector3): void {
    camera.getWorldDirection(tmpDir);
    this.lastPlayerPos.copy(playerPos);
    this.lastCamDir.copy(tmpDir);
    const touch = document.body.classList.contains('touch');
    // Lança longa alcança mais longe (haste tripla).
    const reach = CONFIG.resources.interactRadius + toolReachBonus(this.equipped()?.kind);

    // Candidatos: recursos, exploração e árvores (com machado na mão).
    type Candidate =
      | { kind: 'resource'; item: ResourceItem; score: number }
      | { kind: 'extra'; extra: Interactable; score: number }
      | { kind: 'tree'; index: number; score: number }
      | { kind: 'rock'; index: number; score: number };
    let best: Candidate | null = null;
    // Mira precisa (regra do Thiago): tolerância diminuída — antes
    // dot > 0,86 (ou perto < 1,3 m) e celular aceitava dist < 2,6 com
    // dot > 0,15; agora dot > 0,94 (ou < 0,9 m) e celular dist < 1,7
    // com dot > 0,55. Alvo grande (componente do casco) usa o raio
    // angular dele, com piso de precisão. Apontar de verdade coleta.
    const consider = (
      pos: THREE.Vector3,
      make: (score: number) => Candidate,
      aimRadius = 0,
    ): void => {
      tmpVec.copy(pos).sub(playerPos);
      const dist = tmpVec.length();
      if (dist > reach + aimRadius) return;
      const dot = tmpVec.normalize().dot(tmpDir);
      const angular = aimRadius > 0
        ? Math.max(0.9, Math.cos(Math.atan2(aimRadius, Math.max(dist, 0.01))))
        : 0.94;
      const aimedOk = dot > angular || dist < 0.9;
      const nearOk = touch && dist < 1.7 && dot > 0.55;
      if (!aimedOk && !nearOk) return;
      const score = dist - dot * 1.2;
      if (!best || score < best.score) best = make(score);
    };

    for (const item of this.items) {
      if (!item.available) continue;
      consider(tmpVec.set(item.x, item.y + 0.45, item.z).clone(), (score) => ({ kind: 'resource', item, score }));
    }
    for (const extra of this.interactables) {
      if (!extra.available()) continue;
      consider(extra.position, (score) => ({ kind: 'extra', extra, score }), extra.aimRadius ?? 0);
    }
    // Pedras do cenário: todas miráveis (o prompt diz o requisito).
    // Alcance medido até a borda da pedra, não até o centro.
    this.vegetation.rockSpots.forEach((rock, index) => {
      if (this.rockRemaining(index) <= 0) return;
      tmpVec.set(rock.x, rock.y + rockVisualScale(rock.scale) * 0.45, rock.z).sub(playerPos);
      const dist = Math.max(0, tmpVec.length() - rockVisualScale(rock.scale) * 0.7);
      if (dist > reach) return;
      const dot = tmpVec.normalize().dot(tmpDir);
      const aimedOk = dot > 0.92 || dist < 0.9;
      const nearOk = touch && dist < 1.7 && dot > 0.55;
      if (!aimedOk && !nearOk) return;
      const score = dist - dot * 1.2 + 0.15;
      if (!best || score < best.score) best = { kind: 'rock', index, score };
    });
    if (this.equipped() && AXE_KINDS.includes(this.equipped()!.kind)) {
      this.vegetation.treeSpots.forEach((tree, index) => {
        const state = this.treeState.get(index);
        if (state && state.felledUntil > Date.now()) return;
        consider(
          new THREE.Vector3(tree.x, tree.y + 1.3 * tree.scale, tree.z),
          (score) => ({ kind: 'tree', index, score: score + 0.25 }),
        );
      });
    }

    const chosen = best as Candidate | null;
    this.setAimed(chosen?.kind === 'resource' ? chosen.item : null);
    this.setAimedExtra(chosen?.kind === 'extra' ? chosen.extra : null);
    this.setAimedTree(chosen?.kind === 'tree' ? chosen.index : null);
    this.setAimedRock(chosen?.kind === 'rock' ? chosen.index : null);

    // Concha-recipiente: na água (vadear/nadar), encher; com água e
    // sem concha vazia, beber. Prompt só sem alvo mirado.
    const inWater = terrainHeight(playerPos.x, playerPos.z) < -0.05;
    const nextWater = inWater && this.inventory.concha > 0
      ? 'encher'
      : inWater && this.inventory.concha_agua > 0
        ? 'beber'
        : null;
    if (nextWater !== this.waterAction) this.waterAction = nextWater;
    this.refreshPrompt();

    if (this.aimed) {
      this.ringPhase += dt * 3.2;
      const pulse = 1 + Math.sin(this.ringPhase) * 0.1;
      this.ring.scale.setScalar(pulse * this.aimed.scale);
      this.ring.position.y = this.aimed.y + 0.06;
    } else if (this.aimedRock !== null) {
      const rock = this.vegetation.rockSpots[this.aimedRock];
      this.ringPhase += dt * 3.2;
      const pulse = 1 + Math.sin(this.ringPhase) * 0.08;
      const frac = this.rockRemaining(this.aimedRock) / rockYield(rock.scale);
      this.ring.scale.setScalar(pulse * Math.max(0.55, rockVisualScale(rock.scale, frac)));
      this.ring.position.set(rock.x, rock.y + 0.06, rock.z);
    }

    // Viewmodel: posição pelo frustum (celular em pé incluso),
    // balanço ao andar e golpe ao usar — mão e ferramenta juntas.
    this.layoutHand(camera);
    if (this.hasPrevPos && dt > 0) {
      const speed = Math.hypot(
        playerPos.x - this.prevPlayerPos.x,
        playerPos.z - this.prevPlayerPos.z,
      ) / dt;
      this.lastSpeed = speed;
      const target = Math.min(1, speed / 4.6);
      this.bobAmount += (target - this.bobAmount) * Math.min(1, dt * 6);
      this.bobPhase += dt * (4 + speed * 1.1) * (speed > 0.3 ? 1 : 0);
    }
    this.prevPlayerPos.copy(playerPos);
    this.hasPrevPos = true;
    const bobY = Math.sin(this.bobPhase * 2) * 0.014 * this.bobAmount;
    const bobX = Math.cos(this.bobPhase) * 0.01 * this.bobAmount;
    let swing = 0;
    if (this.swingT < 1) {
      // Golpe da ferramenta grande é mais lento (peso).
      const swingSpeed = 3.4 * toolSwingFactor(this.equipped()?.kind ?? 'adaga');
      this.swingT = Math.min(1, this.swingT + dt * swingSpeed);
      swing = Math.sin(this.swingT * Math.PI);
    }
    // Encher/beber com a concha: a mão mergulha a concha na água
    // ou a leva à boca (centro, perto, inclinando), e volta.
    let shellDip = 0;
    let shellSip = 0;
    if (this.shellAnim) {
      this.shellAnim.t = Math.min(1, this.shellAnim.t + dt / 0.95);
      const wave = Math.sin(this.shellAnim.t * Math.PI);
      if (this.shellAnim.kind === 'encher') shellDip = wave;
      else shellSip = wave;
      this.refreshHand();
      if (this.shellAnim.t >= 1) {
        this.shellAnim = null;
        this.refreshHand();
      }
    }
    this.handGroup.position.set(
      this.handBase.x + bobX - swing * 0.05 - shellSip * this.handBase.x * 0.72,
      this.handBase.y + bobY + swing * 0.07 - shellDip * 0.16 + shellSip * 0.24,
      this.handBase.z - swing * 0.16 - shellDip * 0.1 + shellSip * 0.3,
    );
    // Aperto da empunhadura: no golpe (e ao levar a concha à boca)
    // a mão fecha de leve ao redor do cabo — escala sutil, sem
    // deformar a ferramenta a ponto de ler como erro.
    const squeeze = Math.max(swing, shellSip * 0.7);
    this.handGroup.scale.set(
      this.handScale * (1 + squeeze * 0.035),
      this.handScale * (1 - squeeze * 0.02),
      this.handScale * (1 + squeeze * 0.035),
    );
    this.handGroup.rotation.set(
      0.18 - swing * 0.85 + Math.sin(this.bobPhase * 2) * 0.02 * this.bobAmount
        + shellDip * 0.55 - shellSip * 0.85,
      -0.22 - swing * 0.25 + shellSip * 0.18,
      this.handTiltZ - swing * 0.4 + Math.cos(this.bobPhase) * 0.015 * this.bobAmount
        - shellSip * this.handTiltZ * 0.7,
    );

    // Fogo tremulando; fogueira com prazo apaga quando ele vence
    // (a grande dura bem mais que a simples).
    const now = Date.now();
    let fireExpired = false;
    for (const pl of this.placed) {
      if ((pl.kind === 'fogueira' || pl.kind === 'fogueira_grande')
        && !pl.expired && pl.until !== undefined && now >= pl.until) {
        pl.expired = true;
        fireExpired = true;
        this.showTextPopup(pl.kind === 'fogueira_grande' ? 'A fogueira grande apagou' : 'A fogueira apagou', pl.kind);
      }
    }
    if (fireExpired) {
      this.rebuildPlaced();
      this.save();
    }
    for (const fire of this.fireLights) {
      const t = now * 0.008 + fire.phase;
      fire.light.intensity = 13 + Math.sin(t * 2.7) * 2.4 + Math.sin(t * 6.1) * 1.4;
      fire.flames.scale.set(1 + Math.sin(t * 3.3) * 0.08, 1 + Math.sin(t * 4.7) * 0.16, 1);
      fire.flames.rotation.y = t * 0.35;
    }

    // Arbusto/tufo balança quando o jogador atravessa (resistência
    // visual); ao sair, a instância volta ao repouso uma vez.
    for (const item of this.items) {
      if (!isSource(item.type)) continue;
      const radius = (item.type === 'fruta' ? 0.85 : item.type === 'bambu' ? 0.65 : 0.55) * item.scale;
      const inside = Math.hypot(item.x - playerPos.x, item.z - playerPos.z) < radius
        && Math.abs(playerPos.y - CONFIG.player.eyeHeight - item.y) < 1.6;
      if (inside && this.lastSpeed > 0.2) {
        this.activeBrush.add(item.id);
        const sway = Math.sin(now * 0.018 + item.index * 1.7) * 0.07
          * Math.min(1, this.lastSpeed / 4);
        this.refreshInstance(item, this.aimed === item, sway);
      } else if (this.activeBrush.has(item.id)) {
        this.activeBrush.delete(item.id);
        this.refreshInstance(item, this.aimed === item);
      }
    }

    // Balanço das árvores acertadas volta ao normal.
    for (const [index, amount] of this.treeShake) {
      const next = amount * Math.exp(-9 * dt);
      if (next < 0.004) {
        this.treeShake.delete(index);
        this.vegetation.shakeTree(index, 0);
      } else {
        this.treeShake.set(index, next);
        this.vegetation.shakeTree(index, next * Math.sin(now * 0.045));
      }
    }

    // Árvores derrubadas renascem devagar, longe do jogador.
    let changed = false;
    for (const [index, state] of this.treeState) {
      if (state.felledUntil > 0 && now >= state.felledUntil) {
        const tree = this.vegetation.treeSpots[index];
        if (tree && Math.hypot(tree.x - playerPos.x, tree.z - playerPos.z) >= RESPAWN_MIN_PLAYER_DIST) {
          state.felledUntil = 0;
          state.hits = 0;
          this.vegetation.setTreeFelled(index, false);
          changed = true;
        }
      }
    }

    // Pedras esgotadas renascem devagar, só longe do jogador.
    for (const [index, state] of this.rockState) {
      if (state.remaining > 0 || state.respawnAt <= 0 || now < state.respawnAt) continue;
      const rock = this.vegetation.rockSpots[index];
      if (!rock) continue;
      if (Math.hypot(rock.x - playerPos.x, rock.z - playerPos.z) < RESPAWN_MIN_PLAYER_DIST) continue;
      state.remaining = rockYield(rock.scale);
      state.respawnAt = 0;
      this.vegetation.setRockFraction(index, 1);
      changed = true;
    }

    // Respawn lento, e só com o jogador longe do ponto (nada surge na
    // frente dele). Porções de fonte renascem uma a uma pelos seus
    // horários individuais.
    for (const item of this.items) {
      const far = Math.hypot(item.x - playerPos.x, item.z - playerPos.z) >= RESPAWN_MIN_PLAYER_DIST;
      if (!far) continue;
      if (isSource(item.type)) {
        let regrew = false;
        for (let b = 0; b < PORTIONS[item.type]!; b++) {
          const at = item.portionRespawnAt![b];
          if (!item.portionPresent![b] && at > 0 && now >= at) {
            item.portionPresent![b] = true;
            item.portionRespawnAt![b] = 0;
            regrew = true;
          }
        }
        if (regrew) {
          this.syncSource(item);
          this.refreshInstance(item);
          changed = true;
        }
      } else if (!item.available && item.respawnAt > 0 && now >= item.respawnAt) {
        item.available = true;
        item.respawnAt = 0;
        this.refreshInstance(item);
        changed = true;
      }
    }
    if (changed) this.save();
  }
}
