import * as THREE from 'three';
import { CONFIG } from './config';
import { terrainHeight, terrainSlope, type CircleCollider } from './island';
import { drawBookSpot, type BookSpot, type ItemId, type ToolKind } from './items';
import { makeRng } from './noise';
import { mergeGeometries } from './geometry';
import { footprintSamples, rotatedPoint } from './support';
import { BillboardSprite, impostorFade } from './billboard';
import { ACTIVE_ISLAND } from './world';
import { explorationSpots } from './exploration-spots';
import { ORIGIN_RUIN } from './world-layout';

export { explorationSpots } from './exploration-spots';
import {
  buildVillageSteps, type Village, type VillageSupportHit,
} from './village';

/**
 * Camada 3 — pontos de exploração low poly procedural:
 * destroços de barco encalhado na praia, cabana abandonada na mata e
 * caverna na colina. Os três existem sempre; o livro de receitas fica
 * escondido em UM deles (sorteado pela seed, nunca de cara) e nos
 * outros dois há uma página solta. O naufrágio é desmontável por
 * COMPONENTE (regra do Thiago): dá para subir no convés pela rampa da
 * popa e colher cada componente com a ferramenta específica equipada
 * — tábuas com machado, cordas e vela com adaga/faca curta, ferragens
 * com martelo/picareta, mastro com machado. Cada componente encolhe/
 * perde peças aos poucos e some ao esgotar; quando tudo é colhido, o
 * naufrágio inteiro some. É recurso finito de mundo: NÃO renasce.
 *
 * A cabana abandonada segue a mesma regra: telhado de duas águas com
 * a cumeeira no topo, assentada sobre o terreno sem soterrar (porta
 * com altura de passagem, interior entrável), colisão completa de
 * paredes/telhado e estrutura extraível por componente com a
 * ferramenta adequada, até acabar. O livro/página que estiver nela
 * continua coletável durante a demolição.
 */

/** Recurso legado das pilhas do naufrágio (save antigo). */
export type WreckResource = Extract<ItemId, 'tabua' | 'corda' | 'metal'>;
export const WRECK_MAX: Record<WreckResource, number> = { tabua: 8, corda: 4, metal: 5 };

/** Componentes desmontáveis do naufrágio, cada um com sua ferramenta. */
export type WreckComponentId =
  | 'casco' | 'conves' | 'cordas' | 'ferragens' | 'mastro' | 'vela' | 'barril' | 'caixa';

export interface WreckComponentSpec {
  id: WreckComponentId;
  /** Nome no prompt de coleta. */
  label: string;
  /** Verbo do prompt com a ferramenta certa equipada. */
  verb: string;
  yieldItem: ItemId;
  max: number;
  /** Ferramentas aceitas (equipada). */
  tools: ToolKind[];
  /** Nome da ferramenta no prompt sem ela. */
  toolLabel: string;
  /** Posição local no casco (para mira), antes da rotação do grupo. */
  local: [number, number, number];
  aimRadius: number;
}

export const WRECK_COMPONENTS: WreckComponentSpec[] = [
  { id: 'casco', label: 'Tábuas do casco', verb: 'Arrancar tábua do casco', yieldItem: 'tabua', max: 10, tools: ['machado', 'machado_grande'], toolLabel: 'machado', local: [1.45, 1.05, 0.4], aimRadius: 1.6 },
  { id: 'conves', label: 'Tábuas do convés', verb: 'Arrancar tábua do convés', yieldItem: 'tabua', max: 6, tools: ['machado', 'machado_grande'], toolLabel: 'machado', local: [0, 1.62, -1.4], aimRadius: 1.4 },
  { id: 'cordas', label: 'Cordas do naufrágio', verb: 'Cortar corda do naufrágio', yieldItem: 'corda', max: 5, tools: ['adaga', 'espada', 'faca', 'faca_pedra'], toolLabel: 'adaga ou faca', local: [-0.9, 1.75, 1.8], aimRadius: 1.2 },
  { id: 'ferragens', label: 'Ferragens do naufrágio', verb: 'Arrancar ferragem', yieldItem: 'metal', max: 6, tools: ['martelo', 'martelo_pedra', 'picareta', 'picareta_reforcada'], toolLabel: 'martelo ou picareta', local: [1.35, 1.35, 3.1], aimRadius: 1.1 },
  { id: 'mastro', label: 'Mastro quebrado', verb: 'Cortar o mastro', yieldItem: 'madeira', max: 6, tools: ['machado', 'machado_grande'], toolLabel: 'machado', local: [0.45, 3.4, 0.6], aimRadius: 1.5 },
  { id: 'vela', label: 'Vela rasgada', verb: 'Cortar a vela', yieldItem: 'tecido', max: 4, tools: ['adaga', 'espada', 'faca', 'faca_pedra'], toolLabel: 'adaga ou faca', local: [0.7, 4.6, 0.25], aimRadius: 1.5 },
  { id: 'barril', label: 'Barril do naufrágio', verb: 'Desmontar o barril', yieldItem: 'madeira', max: 3, tools: ['machado', 'machado_grande'], toolLabel: 'machado', local: [2.6, 0.55, 2.2], aimRadius: 0.8 },
  { id: 'caixa', label: 'Caixa do naufrágio', verb: 'Desmontar a caixa', yieldItem: 'tabua', max: 3, tools: ['machado', 'machado_grande'], toolLabel: 'machado', local: [-2.7, 0.55, 1.4], aimRadius: 0.8 },
];

export function wreckSpec(id: WreckComponentId): WreckComponentSpec {
  return WRECK_COMPONENTS.find((c) => c.id === id)!;
}

export function fullWreckComponents(): Record<WreckComponentId, number> {
  const out = {} as Record<WreckComponentId, number>;
  for (const spec of WRECK_COMPONENTS) out[spec.id] = spec.max;
  return out;
}

/**
 * Migração do save antigo (pilhas tábua/corda/metal ao redor do casco)
 * para componentes: o já colhido é descontado dos componentes do mesmo
 * rendimento, sem apagar nada nem devolver recurso.
 */
export function migrateLegacyWreck(
  legacy: Partial<Record<WreckResource, number>>,
): Record<WreckComponentId, number> {
  const components = fullWreckComponents();
  const deduct = (ids: WreckComponentId[], collected: number): void => {
    let left = Math.max(0, Math.floor(collected));
    for (const id of ids) {
      const take = Math.min(components[id], left);
      components[id] -= take;
      left -= take;
      if (left <= 0) break;
    }
  };
  const leftOf = (res: WreckResource): number => {
    const v = legacy[res];
    return typeof v === 'number' && Number.isFinite(v)
      ? Math.max(0, Math.min(WRECK_MAX[res], Math.floor(v)))
      : WRECK_MAX[res];
  };
  deduct(['casco', 'conves', 'caixa'], WRECK_MAX.tabua - leftOf('tabua'));
  deduct(['cordas'], WRECK_MAX.corda - leftOf('corda'));
  deduct(['ferragens'], WRECK_MAX.metal - leftOf('metal'));
  return components;
}

/** Componentes extraíveis da estrutura da cabana, cada um com sua ferramenta. */
export type CabinComponentId =
  | 'telhado' | 'parede-fundo' | 'paredes-laterais' | 'parede-frente'
  | 'piso' | 'mesa' | 'ferragens' | 'amarras' | 'cerca';

export interface CabinComponentSpec {
  id: CabinComponentId;
  label: string;
  verb: string;
  yieldItem: ItemId;
  max: number;
  tools: ToolKind[];
  toolLabel: string;
  /** Pontos de mira locais na cabana (antes da rotação do grupo). */
  aimPoints: Array<[number, number, number]>;
  aimRadius: number;
}

export const CABIN_COMPONENTS: CabinComponentSpec[] = [
  { id: 'telhado', label: 'Telhado da cabana', verb: 'Arrancar folha do telhado', yieldItem: 'fibra', max: 8, tools: ['machado', 'machado_grande'], toolLabel: 'machado', aimPoints: [[-1.4, 3.0, -1.05], [1.4, 3.0, -1.05], [-1.4, 3.0, 1.05], [1.4, 3.0, 1.05]], aimRadius: 1.7 },
  { id: 'parede-fundo', label: 'Toras da parede do fundo', verb: 'Cortar tora da parede', yieldItem: 'madeira', max: 6, tools: ['machado', 'machado_grande'], toolLabel: 'machado', aimPoints: [[-1.2, 1.15, -1.8], [1.2, 1.15, -1.8]], aimRadius: 1.4 },
  { id: 'paredes-laterais', label: 'Toras das paredes laterais', verb: 'Cortar tora da parede', yieldItem: 'madeira', max: 12, tools: ['machado', 'machado_grande'], toolLabel: 'machado', aimPoints: [[-2.2, 1.15, 0], [2.2, 1.15, 0]], aimRadius: 1.5 },
  { id: 'parede-frente', label: 'Toras da parede da frente', verb: 'Cortar tora da parede', yieldItem: 'madeira', max: 6, tools: ['machado', 'machado_grande'], toolLabel: 'machado', aimPoints: [[-1.45, 1.15, 1.8], [1.45, 1.15, 1.8]], aimRadius: 1.3 },
  { id: 'piso', label: 'Tábuas do piso da cabana', verb: 'Arrancar tábua do piso', yieldItem: 'tabua', max: 6, tools: ['machado', 'machado_grande'], toolLabel: 'machado', aimPoints: [[0, 0.1, 0.6], [0, 0.1, -1.1]], aimRadius: 1.5 },
  { id: 'mesa', label: 'Mesa quebrada da cabana', verb: 'Desmontar a mesa da cabana', yieldItem: 'madeira', max: 3, tools: ['machado', 'machado_grande'], toolLabel: 'machado', aimPoints: [[-0.9, 0.8, -0.9]], aimRadius: 0.95 },
  { id: 'ferragens', label: 'Ferragens da cabana', verb: 'Arrancar ferragem da cabana', yieldItem: 'metal', max: 4, tools: ['martelo', 'martelo_pedra', 'picareta', 'picareta_reforcada'], toolLabel: 'martelo ou picareta', aimPoints: [[0.68, 1.25, 1.86], [-0.68, 1.25, 1.86], [2.26, 1.5, 1.8]], aimRadius: 0.85 },
  { id: 'amarras', label: 'Amarras da cabana', verb: 'Cortar amarra da cabana', yieldItem: 'corda', max: 4, tools: ['adaga', 'espada', 'faca', 'faca_pedra'], toolLabel: 'adaga ou faca', aimPoints: [[-2.2, 2.2, 1.8], [2.2, 2.2, 1.8], [-2.2, 2.2, -1.8], [2.2, 2.2, -1.8]], aimRadius: 0.9 },
  { id: 'cerca', label: 'Cerca caída da cabana', verb: 'Arrancar estaca da cerca', yieldItem: 'madeira', max: 4, tools: ['machado', 'machado_grande'], toolLabel: 'machado', aimPoints: [[-2.75, 0.45, 3.5], [-1.05, 0.45, 3.5]], aimRadius: 1.1 },
];

export function cabinSpec(id: CabinComponentId): CabinComponentSpec {
  return CABIN_COMPONENTS.find((c) => c.id === id)!;
}

export function fullCabinComponents(): Record<CabinComponentId, number> {
  const out = {} as Record<CabinComponentId, number>;
  for (const spec of CABIN_COMPONENTS) out[spec.id] = spec.max;
  return out;
}

/** Dimensões da cabana (locais): largura, profundidade, altura da parede. */
export const CABIN = { width: 4.4, depth: 3.6, wallH: 2.3, doorHalf: 0.62 } as const;

/**
 * Altura do telhado (local, sobre o piso) num z local: cumeeira no
 * topo (z=0), águas descendo para as laterais (beirais em |z|≈2,05).
 * Fora da projeção do telhado, null.
 */
export function cabinRoofHeightAt(lz: number): number | null {
  const az = Math.abs(lz);
  if (az > 2.1) return null;
  return 3.58 - az * 0.585;
}

export interface Interactable {
  id: string;
  /** Texto do prompt (sem a tecla/botão). */
  label: string;
  /** Prompt dinâmico conforme a ferramenta equipada (coleta do mundo
   *  nomeia a ferramenta necessária — a regra sem dicas é da construção). */
  labelFor?: (tool: ToolKind | null) => string;
  position: THREE.Vector3;
  /** Raio angular de mira para alvos grandes (componentes do casco). */
  aimRadius?: number;
  available: () => boolean;
  /** Ação executada pelo sistema de recursos ao interagir. */
  action: () => void;
}

/** Pose da cabana sem apoio: inclinada em pé ou desabada (v13). */
export interface CabinCollapseState {
  collapsed: boolean;
  /** Direção mundial da queda/inclinação. */
  dirX: number;
  dirZ: number;
  /** Quanto o piso desceu (m) e inclinação local (rad). */
  drop: number;
  tiltX: number;
  tiltZ: number;
}

export interface ExplorationState {
  bookTaken: boolean;
  pagesTaken: BookSpot[];
  /** Desabamento/inclinação da cabana por escavação sob a base. */
  cabinCollapse?: CabinCollapseState | null;
  /** Resto de cada componente do naufrágio (finito, não renasce). */
  wreckComponents: Record<WreckComponentId, number>;
  /** Resto de cada componente da cabana (finito, não renasce). */
  cabinComponents: Record<CabinComponentId, number>;
}

const MATS = {
  woodDark: new THREE.MeshStandardMaterial({ color: 0x6b4a2c, flatShading: true, roughness: 1 }),
  wood: new THREE.MeshStandardMaterial({ color: 0x8a6238, flatShading: true, roughness: 1 }),
  woodPale: new THREE.MeshStandardMaterial({ color: 0xb08a58, flatShading: true, roughness: 1 }),
  sail: new THREE.MeshStandardMaterial({ color: 0xe8e0cc, flatShading: true, roughness: 1, side: THREE.DoubleSide }),
  rock: new THREE.MeshStandardMaterial({ color: 0x7d7668, flatShading: true, roughness: 1 }),
  dark: new THREE.MeshBasicMaterial({ color: 0x06090c }),
  leaf: new THREE.MeshStandardMaterial({ color: 0x4c7a38, flatShading: true, roughness: 1 }),
  metal: new THREE.MeshStandardMaterial({ color: 0x9aa4ac, flatShading: true, roughness: 0.55, metalness: 0.55 }),
  rope: new THREE.MeshStandardMaterial({ color: 0xc2a878, flatShading: true, roughness: 1 }),
  bookCover: new THREE.MeshStandardMaterial({ color: 0x7a2e22, flatShading: true, roughness: 0.8 }),
  page: new THREE.MeshStandardMaterial({ color: 0xf3e9cf, flatShading: true, roughness: 1, side: THREE.DoubleSide }),
};

function box(
  parent: THREE.Group, mat: THREE.Material,
  sx: number, sy: number, sz: number,
  x: number, y: number, z: number,
  rx = 0, ry = 0, rz = 0,
): THREE.Mesh {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(sx, sy, sz), mat);
  mesh.position.set(x, y, z);
  mesh.rotation.set(rx, ry, rz);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  parent.add(mesh);
  return mesh;
}

function cyl(
  parent: THREE.Group, mat: THREE.Material,
  rTop: number, rBottom: number, h: number,
  x: number, y: number, z: number,
  rx = 0, ry = 0, rz = 0, segments = 7,
): THREE.Mesh {
  const mesh = new THREE.Mesh(new THREE.CylinderGeometry(rTop, rBottom, h, segments), mat);
  mesh.position.set(x, y, z);
  mesh.rotation.set(rx, ry, rz);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  parent.add(mesh);
  return mesh;
}

export class Exploration {
  readonly group = new THREE.Group();
  readonly colliders: CircleCollider[] = [];
  readonly bookSpot: BookSpot;
  spots!: Record<BookSpot, { x: number; z: number }>;
  state: ExplorationState = {
    bookTaken: false,
    pagesTaken: [],
    wreckComponents: fullWreckComponents(),
    cabinComponents: fullCabinComponents(),
  };

  private bookMeshes = new Map<BookSpot, THREE.Group>();
  private pageMeshes = new Map<BookSpot, THREE.Group>();
  /** Grupo visual de cada componente do naufrágio e suas peças. */
  private wreckGroup = new THREE.Group();
  private componentGroups = new Map<WreckComponentId, THREE.Group>();
  private componentPieces = new Map<WreckComponentId, THREE.Object3D[]>();
  private wreckBaseY = 0;
  private wreckRotY = 0;
  /** Cabana: grupo, peças por componente e limiar de cada peça. */
  private cabinGroup = new THREE.Group();
  /** Quintal (cerca + fogueira-ruína): não tomba junto com a casa. */
  private cabinYardGroup = new THREE.Group();
  private cabinRoofGroup = new THREE.Group();
  private caveGroup = new THREE.Group();
  /** Ruína de casa do delta do Thiago (v30), na origem. */
  private ruinGroup = new THREE.Group();
  private ruinRoofGroup = new THREE.Group();
  private ruinBaseY = 0;
  private ruinRoofUnits = 4;
  /** Lotes estáticos por material (v16): malhas mescladas por raiz. */
  private batchMeshes = new Map<THREE.Group, THREE.Mesh[]>();
  private detachedPieces = new Map<THREE.Group, THREE.Object3D[]>();
  /** Pose atual/alvo da cabana (inclinação e queda do piso). */
  private cabinPose = { drop: 0, tiltX: 0, tiltZ: 0 };
  private cabinPoseTarget = { drop: 0, tiltX: 0, tiltZ: 0 };
  private cabinBaseFloorY = 0;
  private cabinInteractables: Array<{
    item: Interactable; local: [number, number, number];
  }> = [];
  /** Chão escavado (ligado pelos recursos) p/ livro nos escombros. */
  private groundProvider: ((x: number, z: number) => number) | null = null;
  private cabinComponentGroups = new Map<CabinComponentId, THREE.Group>();
  /** Impostores distantes das estruturas (v7). */
  private wreckBillboard: BillboardSprite | null = null;
  private cabinBillboard: BillboardSprite | null = null;
  private caveBillboard: BillboardSprite | null = null;
  private billboardDistance = 64;
  private billboardQuality = 1;
  private cabinPieces: Array<{ id: CabinComponentId; obj: THREE.Object3D; threshold: number }> = [];
  /** Altura do piso da cabana (mundo) e rotação dela. */
  private cabinFloorY = 0;
  private cabinRotY = 0;
  /** Interagíveis do livro/páginas (posição acompanha a demolição). */
  private keepsakeInteractables = new Map<string, Interactable>();
  /** Ações ligadas pelo sistema de recursos (inventário/popups/save). */
  onCollectWreck: ((component: WreckComponentId) => void) | null = null;
  onCollectCabin: ((component: CabinComponentId) => void) | null = null;
  onTakeBook: (() => void) | null = null;
  onTakePage: ((spot: BookSpot) => void) | null = null;
  onVillageSign: (() => void) | null = null;
  onVillageHouse: (() => void) | null = null;
  village: Village | null = null;

  constructor(deferred = false) {
    this.group.name = 'exploracao';
    this.bookSpot = drawBookSpot(CONFIG.seed);
    if (!deferred) {
      const steps = this.constructSteps();
      let step = steps.next();
      while (!step.done) step = steps.next();
    }
  }

  /**
   * Construção em fatias (v16): a ilha de destino pré-monta em
   * segundo plano durante a travessia, sem travar o quadro.
   */
  *constructSteps(): Generator<void, void> {
    const { naufragio: wreck, cabana: cabin, caverna: cave } =
      explorationSpots();
    this.spots = { naufragio: wreck, cabana: cabin, caverna: cave };
    yield;
    if (ACTIVE_ISLAND === 'vila') {
      // Segunda ilha: vila + porto no lugar dos pontos da origem.
      // Livro, páginas e descobertas são do jogador e viajam.
      this.village = yield* buildVillageSteps();
      this.group.add(this.village.group);
      this.colliders.push(...this.village.colliders);
      return;
    }
    this.village = null;
    this.buildWreck(wreck);
    yield;
    this.buildCabin(cabin);
    yield;
    this.buildCave(cave);
    yield;
    this.buildRuin();
    yield;
    this.placeBookAndPages();
    // Estrutura longe vira a imagem dela (v7); perto, modelo.
    this.wreckBillboard = new BillboardSprite('naufragio', {
      x: wreck.x, y: this.wreckBaseY, z: wreck.z, width: 11, height: 7.6,
    }, 'naufragio-billboard');
    this.cabinBillboard = new BillboardSprite('cabana', {
      x: cabin.x, y: this.cabinBaseFloorY - 0.4, z: cabin.z,
      width: 6.6, height: 4.8,
    }, 'cabana-billboard');
    this.caveBillboard = new BillboardSprite('caverna', {
      x: cave.x, y: terrainHeight(cave.x, cave.z) - 0.3, z: cave.z,
      width: 7.4, height: 5.2,
    }, 'caverna-billboard');
    this.group.add(
      this.wreckBillboard.mesh,
      this.cabinBillboard.mesh,
      this.caveBillboard.mesh,
    );
    this.refresh();
  }

  // --- Construções --------------------------------------------------------


  /**
   * Ruína de casa adicionada pelo Thiago no editor (v30), em
   * (14,5; -8,5) sem giro: paredes de pedra caídas com vão de
   * entrada, laje pisável, viga/telhado caído de madeira que
   * queima como componente e entulho. A forma segue a
   * simplificada que ele viu no editor (6×5 m, 2,8 m de
   * altura); as paredes descem abaixo do terreno para não
   * flutuar na encosta.
   */
  private buildRuin(): void {
    const { x, z } = ORIGIN_RUIN;
    this.ruinBaseY = terrainHeight(x, z);
    const g = this.ruinGroup;
    g.name = ORIGIN_RUIN.id;
    g.position.set(x, this.ruinBaseY, z);
    g.rotation.y = ORIGIN_RUIN.rot;
    const stone = new THREE.MeshStandardMaterial({
      color: 0xcbbfa4, flatShading: true, roughness: 1,
    });
    const stoneDark = new THREE.MeshStandardMaterial({
      color: 0xb8a888, flatShading: true, roughness: 1,
    });
    // Laje do piso, levemente acima do terreno do centro.
    box(g, stoneDark, 6.2, 0.24, 5.2, 0, 0.0, 0);
    // Fundo e lateral esquerda inteiros (descendo 1 m).
    box(g, stone, 6, 2.74, 0.5, 0, 0.37, -2.5);
    box(g, stone, 0.5, 3.24, 5, -3, 0.62, 0);
    // Frente caída só do lado esquerdo: vão de entrada à direita.
    box(g, stoneDark, 3.3, 2.18, 0.5, -1.32, 0.09, 2.5);
    // Lateral direita baixa, em dois trechos quebrados.
    box(g, stoneDark, 0.5, 1.5, 2.2, 3, -0.25, -1.4);
    box(g, stone, 0.5, 1.0, 1.6, 3, -0.5, 1.5);
    // Entulho de pedra dentro e fora.
    for (const [lx, lz, r] of [
      [2.28, 1.5, 0.55], [1.4, -1.2, 0.42], [-1.8, 0.8, 0.38],
      [3.6, 2.8, 0.5], [-3.7, -1.6, 0.46],
    ] as const) {
      const rock = new THREE.Mesh(
        new THREE.IcosahedronGeometry(r, 0), MATS.rock,
      );
      rock.position.set(lx, r * 0.55, lz);
      rock.castShadow = true;
      rock.receiveShadow = true;
      g.add(rock);
    }
    // Telhado caído de madeira, inclinado sobre o interior:
    // é a parte inflamável da ruína (some ao queimar).
    this.ruinRoofGroup.name = 'ruina-telhado';
    box(this.ruinRoofGroup, MATS.wood, 4.32, 0.16, 3.5,
      0.72, 2.02, 0, 0, 0, -0.38);
    box(this.ruinRoofGroup, MATS.woodDark, 4.5, 0.18, 0.24,
      0.72, 1.86, -1.55, 0, 0, -0.38);
    box(this.ruinRoofGroup, MATS.woodDark, 4.5, 0.18, 0.24,
      0.72, 1.86, 1.55, 0, 0, -0.38);
    g.add(this.ruinRoofGroup);
    this.group.add(g);
  }

  /** Ponto local da ruína (rot 0) — apoio/colisão leem daqui. */
  private ruinLocal(x: number, z: number): { lx: number; lz: number } {
    return { lx: x - ORIGIN_RUIN.x, lz: z - ORIGIN_RUIN.z };
  }

  /** Apoio da ruína: laje, topo das paredes baixas e telhado
   * caído inclinado, só alcançável (sem teleporte de baixo). */
  ruinPlatformHeightAt(x: number, z: number, feetY: number): number | null {
    if (this.village) return null;
    const { lx, lz } = this.ruinLocal(x, z);
    if (Math.abs(lx) > 3.6 || Math.abs(lz) > 3.1) return null;
    const base = this.ruinBaseY;
    const candidates: number[] = [];
    if (Math.abs(lx) <= 3.1 && Math.abs(lz) <= 2.6) {
      candidates.push(base + 0.12);
    }
    if (Math.abs(lz + 2.5) <= 0.25 && Math.abs(lx) <= 3) {
      candidates.push(base + 1.74);
    }
    if (Math.abs(lx + 3) <= 0.25 && Math.abs(lz) <= 2.5) {
      candidates.push(base + 2.24);
    }
    if (Math.abs(lz - 2.5) <= 0.25 && lx >= -2.97 && lx <= 0.33) {
      candidates.push(base + 1.18);
    }
    if (Math.abs(lx - 3) <= 0.25 && lz >= -2.5 && lz <= -0.3) {
      candidates.push(base + 0.5);
    }
    if (this.ruinRoofUnits > 0
      && lx >= -1.6 && lx <= 3.0 && Math.abs(lz) <= 1.75) {
      // Plano do telhado caído: sobe para a esquerda.
      candidates.push(base + 2.1 - (lx - 0.72) * Math.tan(0.38));
    }
    const reachable = candidates.filter((y) => y <= feetY + 0.68);
    return reachable.length > 0 ? Math.max(...reachable) : null;
  }

  /** Colisores das paredes da ruína; vão de entrada livre. */
  ruinColliders(): CircleCollider[] {
    if (this.village) return [];
    const out: CircleCollider[] = [];
    const base = this.ruinBaseY;
    const push = (lx: number, lz: number, top: number): void => {
      out.push({
        x: ORIGIN_RUIN.x + lx, z: ORIGIN_RUIN.z + lz,
        radius: 0.32, topY: base + top,
      });
    };
    for (let lx = -2.75; lx <= 2.76; lx += 0.55) push(lx, -2.5, 1.74);
    for (let lz = -2.25; lz <= 2.26; lz += 0.55) push(-3, lz, 2.24);
    for (let lx = -2.75; lx <= 0.1; lx += 0.55) push(lx, 2.5, 1.18);
    for (let lz = -2.25; lz <= -0.55; lz += 0.55) push(3, lz, 0.5);
    for (let lz = 0.9; lz <= 2.1; lz += 0.6) push(3, lz, 0.0);
    return out;
  }

  private buildWreck(spot: { x: number; z: number }): void {
    const g = this.wreckGroup;
    const y = terrainHeight(spot.x, spot.z);
    this.wreckBaseY = Math.max(y, -0.25);
    g.position.set(spot.x, this.wreckBaseY, spot.z);
    // Proa apontando para o mar (para fora do centro). Sem adernar o
    // grupo inteiro: o convés é plataforma de verdade para subir.
    this.wreckRotY = Math.atan2(spot.x, spot.z);
    g.rotation.y = this.wreckRotY;

    const comp = (id: WreckComponentId): THREE.Group => {
      const group = new THREE.Group();
      g.add(group);
      this.componentGroups.set(id, group);
      this.componentPieces.set(id, []);
      return group;
    };
    const piece = (id: WreckComponentId, obj: THREE.Object3D): void => {
      this.componentPieces.get(id)!.push(obj);
    };

    // Casco: fundo + laterais de tábuas inclinadas + proa + tábuas
    // caídas. Cada tábua lateral é uma peça que some ao colher.
    const casco = comp('casco');
    const bottom = box(casco, MATS.woodDark, 2.6, 0.28, 9.5, 0, 0.45, 0);
    piece('casco', bottom);
    for (const side of [-1, 1]) {
      for (let i = 0; i < 5; i++) {
        const z = -3.8 + i * 1.9;
        const taper = 1 - Math.abs(i - 1.6) * 0.13;
        const plank = box(casco, i % 2 ? MATS.wood : MATS.woodPale, 0.18, 1.5 * taper, 1.85,
          side * (1.25 * taper), 1.05, z, 0, 0, side * -0.42);
        piece('casco', plank);
      }
      const rail = box(casco, MATS.woodDark, 0.22, 0.2, 9.2, side * 1.62, 1.78, 0, 0, 0, side * -0.1);
      piece('casco', rail);
    }
    piece('casco', box(casco, MATS.wood, 2.2, 0.2, 2.4, 0, 1.15, 5.2, -0.5));
    piece('casco', box(casco, MATS.woodPale, 0.24, 0.14, 3.2, 1.9, 0.35, -5.4, 0.15, 0.5, 0.1));
    piece('casco', box(casco, MATS.wood, 0.24, 0.14, 2.6, -2.1, 0.3, -5.0, -0.1, -0.4, -0.08));
    // Cavernas (costelas) expostas na popa.
    for (let i = 0; i < 3; i++) {
      piece('casco', cyl(casco, MATS.woodDark, 0.07, 0.07, 2.6, 0, 1.0, -3.4 - i * 0.9, 0, 0, Math.PI / 2, 5));
    }
    // Rampa de tábuas na popa: o caminho para subir no convés.
    const ramp = box(casco, MATS.woodPale, 1.7, 0.14, 2.6, 0, 0.82, -5.35, 0.62);
    piece('casco', ramp);

    // Convés: tábuas atravessadas formando o piso onde o jogador anda.
    const conves = comp('conves');
    for (let i = 0; i < 6; i++) {
      const z = -3.9 + i * 1.55;
      const plank = box(conves, i % 2 ? MATS.woodPale : MATS.wood, 2.7, 0.14, 1.45, 0, 1.55, z);
      piece('conves', plank);
    }

    // Mastro quebrado em segmentos (some de cima para baixo ao colher)
    // + verga. Inclinação leve, base no convés.
    const mastro = comp('mastro');
    const mastDir = new THREE.Vector3(0.22, 1, -0.12).normalize();
    const mastBase = new THREE.Vector3(0.3, 1.5, 0.6);
    for (let i = 0; i < 4; i++) {
      const len = 1.7;
      const center = mastBase.clone().addScaledVector(mastDir, len * (i + 0.5));
      const seg = cyl(mastro, MATS.woodDark, 0.09 - i * 0.012, 0.13 - i * 0.012, len,
        center.x, center.y, center.z, 0, 0, 0, 7);
      seg.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), mastDir);
      piece('mastro', seg);
    }
    const yardPos = mastBase.clone().addScaledVector(mastDir, 4.9);
    piece('mastro', cyl(mastro, MATS.woodDark, 0.05, 0.05, 3.4,
      yardPos.x, yardPos.y, yardPos.z, 0, 0, Math.PI / 2 - 0.25, 5));

    // Vela rasgada pendurada na verga (encolhe ao cortar).
    const vela = comp('vela');
    const sailGeo = new THREE.BufferGeometry();
    sailGeo.setAttribute('position', new THREE.Float32BufferAttribute([
      -1.5, 0, 0, 1.6, -0.5, 0, -0.2, -2.9, 0.25,
      1.6, -0.5, 0, 0.9, -2.3, 0.1, -0.2, -2.9, 0.25,
    ], 3));
    sailGeo.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(12), 2));
    sailGeo.computeVertexNormals();
    const sail = new THREE.Mesh(sailGeo, MATS.sail);
    sail.castShadow = true;
    sail.position.copy(yardPos).add(new THREE.Vector3(0, -0.1, 0.1));
    vela.add(sail);
    piece('vela', sail);

    // Cordas: estais do mastro à proa/popa/bordas + rolos no convés.
    const cordas = comp('cordas');
    const ropeBetween = (a: THREE.Vector3, b: THREE.Vector3): THREE.Mesh => {
      const dir = b.clone().sub(a);
      const len = dir.length();
      const mesh = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, len, 5), MATS.rope);
      mesh.position.copy(a).addScaledVector(dir, 0.5);
      mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
      mesh.castShadow = true;
      cordas.add(mesh);
      return mesh;
    };
    const mastTop = mastBase.clone().addScaledVector(mastDir, 5.6);
    piece('cordas', ropeBetween(mastTop, new THREE.Vector3(0, 1.7, 5.6)));
    piece('cordas', ropeBetween(mastTop, new THREE.Vector3(0.4, 1.7, -4.4)));
    piece('cordas', ropeBetween(mastTop, new THREE.Vector3(-1.6, 1.8, 0.4)));
    piece('cordas', ropeBetween(mastTop, new THREE.Vector3(1.6, 1.8, 0.9)));
    for (let i = 0; i < 3; i++) {
      const torus = new THREE.Mesh(new THREE.TorusGeometry(0.34 - i * 0.05, 0.09, 6, 14), MATS.rope);
      torus.rotation.x = Math.PI / 2;
      torus.position.set(-0.9, 1.72 + i * 0.15, 1.8);
      torus.castShadow = true;
      cordas.add(torus);
      piece('cordas', torus);
    }

    // Ferragens: chapas e parafusos no casco/convés.
    const ferragens = comp('ferragens');
    const plateAt = (x: number, y: number, z: number, ry: number): void => {
      piece('ferragens', box(ferragens, MATS.metal, 0.7, 0.1, 0.45, x, y, z, 0.1, ry, 0));
    };
    plateAt(1.35, 1.35, 3.1, 0.4);
    plateAt(-1.35, 1.3, 2.2, -0.3);
    plateAt(1.3, 1.25, -2.6, 0.2);
    plateAt(-0.8, 1.68, -3.2, 0.7);
    plateAt(0.9, 1.68, 3.9, -0.5);
    piece('ferragens', cyl(ferragens, MATS.metal, 0.09, 0.09, 0.9, -1.2, 1.7, -0.6, Math.PI / 2, 0, 0.7, 7));

    // Barril e caixa na areia ao lado do casco.
    const barril = comp('barril');
    piece('barril', cyl(barril, MATS.wood, 0.42, 0.42, 0.95, 2.6, 0.48, 2.2, 0, 0, 0.12, 9));
    piece('barril', cyl(barril, MATS.woodDark, 0.45, 0.45, 0.1, 2.6, 0.78, 2.2, 0, 0, 0.12, 9));
    piece('barril', cyl(barril, MATS.woodDark, 0.45, 0.45, 0.1, 2.6, 0.2, 2.2, 0, 0, 0.12, 9));
    const caixa = comp('caixa');
    piece('caixa', box(caixa, MATS.woodPale, 0.9, 0.9, 0.9, -2.7, 0.45, 1.4, 0.1, 0.5, 0.05));
    piece('caixa', box(caixa, MATS.woodDark, 0.96, 0.12, 0.96, -2.7, 0.92, 1.4, 0.1, 0.5, 0.05));

    this.group.add(g);
  }

  /** Local (casco) -> mundo, com a rotação do naufrágio. */
  private wreckToWorld(lx: number, ly: number, lz: number): THREE.Vector3 {
    const spot = this.spots.naufragio;
    const cos = Math.cos(this.wreckRotY);
    const sin = Math.sin(this.wreckRotY);
    return new THREE.Vector3(
      spot.x + lx * cos + lz * sin,
      this.wreckBaseY + ly,
      spot.z - lx * sin + lz * cos,
    );
  }

  /** Mundo -> local do casco (x/z), para plataforma e colisão. */
  private wreckToLocal(x: number, z: number): { lx: number; lz: number } {
    const spot = this.spots.naufragio;
    const dx = x - spot.x;
    const dz = z - spot.z;
    const cos = Math.cos(this.wreckRotY);
    const sin = Math.sin(this.wreckRotY);
    return { lx: dx * cos - dz * sin, lz: dx * sin + dz * cos };
  }

  wreckRemaining(id: WreckComponentId): number {
    return this.state.wreckComponents[id] ?? 0;
  }

  /** Naufrágio inteiro colhido: some de vez, sem renascer. */
  get wreckGone(): boolean {
    return WRECK_COMPONENTS.every((c) => this.wreckRemaining(c.id) <= 0);
  }

  /**
   * Colhe 1 unidade de um componente (a ferramenta é conferida pelo
   * sistema de recursos). Devolve o item rendido, ou null se esgotado.
   */
  harvestWreck(id: WreckComponentId): ItemId | null {
    if (this.wreckRemaining(id) <= 0) return null;
    this.state.wreckComponents[id]--;
    this.refresh();
    return wreckSpec(id).yieldItem;
  }

  /** Aplica estado salvo dos componentes (clamp por componente). */
  setWreckComponents(raw: Partial<Record<WreckComponentId, number>>): void {
    for (const spec of WRECK_COMPONENTS) {
      const v = raw[spec.id];
      if (typeof v === 'number' && Number.isFinite(v)) {
        this.state.wreckComponents[spec.id] = Math.max(0, Math.min(spec.max, Math.floor(v)));
      }
    }
    this.refresh();
  }

  /**
   * Altura de plataforma do naufrágio em (x,z) para pés em `feetY`:
   * rampa da popa, convés, fundo do casco (sem convés) e proa. Só
   * devolve plataforma alcançável (degrau/pulo/queda sobre ela), nunca
   * teletransporta quem está embaixo dela no chão.
   */
  wreckPlatformHeightAt(x: number, z: number, feetY: number): number | null {
    if (this.village) return null;
    if (this.wreckGone) return null;
    const { lx, lz } = this.wreckToLocal(x, z);
    const base = this.wreckBaseY;
    const deckY = base + 1.62;
    const floorY = base + 0.62;
    const candidates: number[] = [];
    if (this.wreckRemaining('conves') > 0 && Math.abs(lx) <= 1.4 && lz >= -4.4 && lz <= 4.6) {
      candidates.push(deckY);
    }
    if (this.wreckRemaining('casco') > 0) {
      if (Math.abs(lx) <= 1.15 && lz >= -4.4 && lz <= 4.6) candidates.push(floorY);
      // Rampa da popa: sobe do chão até o convés (ou fundo sem convés).
      if (Math.abs(lx) <= 0.85 && lz >= -6.6 && lz < -4.4) {
        const top = this.wreckRemaining('conves') > 0 ? deckY : floorY;
        const t = (lz + 6.6) / 2.2;
        candidates.push(base + 0.08 + (top - (base + 0.08)) * t);
      }
      // Proa levantada.
      if (Math.abs(lx) <= 0.95 && lz > 4.6 && lz <= 6.2) {
        candidates.push(base + 1.3 - (lz - 4.6) * 0.25);
      }
    }
    const reachable = candidates.filter((y) => y <= feetY + 0.68);
    return reachable.length > 0 ? Math.max(...reachable) : null;
  }

  /**
   * Colisores dinâmicos do naufrágio: laterais do casco (só abaixo do
   * convés — em cima não empurra), mastro, barril e caixa enquanto
   * existirem. Some junto com cada componente colhido.
   */
  wreckColliders(): CircleCollider[] {
    if (this.wreckGone) return [];
    const out: CircleCollider[] = [];
    const push = (lx: number, lz: number, radius: number, topY: number): void => {
      const w = this.wreckToWorld(lx, 0, lz);
      out.push({ x: w.x, z: w.z, radius, topY });
    };
    if (this.wreckRemaining('casco') > 0) {
      for (const side of [-1, 1]) {
        for (let i = 0; i < 6; i++) {
          push(side * 1.55, -3.9 + i * 1.6, 0.55, this.wreckBaseY + 1.35);
        }
      }
      push(0, 5.6, 0.9, this.wreckBaseY + 1.1); // proa
    }
    if (this.wreckRemaining('mastro') > 0) {
      push(0.3, 0.6, 0.35, this.wreckBaseY + 7);
    }
    if (this.wreckRemaining('barril') > 0) push(2.6, 2.2, 0.55, this.wreckBaseY + 0.95);
    if (this.wreckRemaining('caixa') > 0) push(-2.7, 1.4, 0.65, this.wreckBaseY + 0.95);
    return out;
  }

  private buildCabin(spot: { x: number; z: number }): void {
    const g = this.cabinGroup;
    this.cabinRotY = Math.atan2(-spot.x, -spot.z) + 0.6; // porta virada p/ a ilha
    const rotY = this.cabinRotY;
    const toWorldXZ = (lx: number, lz: number): { x: number; z: number } => ({
      x: spot.x + lx * Math.cos(rotY) + lz * Math.sin(rotY),
      z: spot.z - lx * Math.sin(rotY) + lz * Math.cos(rotY),
    });
    // Assentamento sem soterrar: o piso fica acima do terreno mais
    // alto sob a pegada da cabana; estacas alcançam o chão onde ele
    // cai e degraus descem até a porta. Porta com passagem de
    // verdade (2,1 m livres), interior entrável.
    let groundMax = -Infinity;
    for (let lx = -2.4; lx <= 2.41; lx += 0.6) {
      for (let lz = -2.0; lz <= 2.01; lz += 0.5) {
        const w = toWorldXZ(lx, lz);
        groundMax = Math.max(groundMax, terrainHeight(w.x, w.z));
      }
    }
    this.cabinFloorY = groundMax + 0.22;
    this.cabinBaseFloorY = this.cabinFloorY;
    g.position.set(spot.x, this.cabinFloorY, spot.z);
    g.rotation.order = 'YXZ';
    g.rotation.y = rotY;
    this.cabinYardGroup.position.set(spot.x, this.cabinFloorY, spot.z);
    this.cabinYardGroup.rotation.y = rotY;
    this.group.add(this.cabinYardGroup);

    const comp = (id: CabinComponentId, parent: THREE.Group = g): THREE.Group => {
      const group = new THREE.Group();
      parent.add(group);
      this.cabinComponentGroups.set(id, group);
      return group;
    };
    /** Peça some quando o resto do componente cai ao limiar dela. */
    const piece = (id: CabinComponentId, obj: THREE.Object3D, threshold: number): void => {
      this.cabinPieces.push({ id, obj, threshold });
    };

    const W = CABIN.width;
    const D = CABIN.depth;

    // Piso: tábuas do fundo para a frente (colher tira da frente
    // para o fundo), estacas até o terreno e degraus da porta.
    const piso = comp('piso');
    for (let i = 0; i < 6; i++) {
      const z = -1.5 + i * 0.6;
      const plank = box(piso, i % 2 ? MATS.wood : MATS.woodPale, W + 0.3, 0.16, 0.57, 0, -0.08, z);
      piece('piso', plank, i); // frente (i=5) some primeiro
    }
    for (const [lx, lz] of [[-2.0, -1.55], [2.0, -1.55], [-2.0, 1.55], [2.0, 1.55], [0, -1.55], [0, 1.55]] as const) {
      const w = toWorldXZ(lx, lz);
      const ground = terrainHeight(w.x, w.z);
      const top = -0.16;
      const bottom = ground - this.cabinFloorY - 0.25;
      const len = Math.max(0.3, top - bottom);
      const post = cyl(piso, MATS.woodDark, 0.14, 0.16, len, lx, top - len / 2, lz, 0, 0, 0, 6);
      piece('piso', post, 0);
    }
    // Degraus descendo do piso até o terreno em frente à porta.
    const doorGroundW = toWorldXZ(0, 3.1);
    const doorGround = terrainHeight(doorGroundW.x, doorGroundW.z) - this.cabinFloorY;
    const stepCount = Math.max(1, Math.min(3, Math.ceil(-doorGround / 0.34)));
    for (let i = 0; i < stepCount; i++) {
      const top = -0.3 * (i + 1);
      const step = box(piso, MATS.woodPale, 1.35, 0.13, 0.52, 0, top - 0.065, D / 2 + 0.32 + i * 0.5);
      piece('piso', step, i);
    }

    // Paredes de toras empilhadas, fileira a fileira (colher tira de
    // cima para baixo). Frente com vão de porta livre no meio.
    const rows = 6;
    const rowY = (i: number): number => 0.2 + i * 0.36;
    const fundo = comp('parede-fundo');
    const laterais = comp('paredes-laterais');
    const frente = comp('parede-frente');
    for (let i = 0; i < rows; i++) {
      const yy = rowY(i);
      const mat = i % 2 ? MATS.wood : MATS.woodDark;
      piece('parede-fundo', cyl(fundo, mat, 0.17, 0.17, W, 0, yy, -D / 2, 0, 0, Math.PI / 2, 6), i);
      piece('paredes-laterais', cyl(laterais, mat, 0.17, 0.17, D, -W / 2, yy, 0, Math.PI / 2, 0, 0, 6), i * 2);
      piece('paredes-laterais', cyl(laterais, mat, 0.17, 0.17, D, W / 2, yy, 0, Math.PI / 2, 0, 0, 6), i * 2 + 1);
      // Trechos da frente deixando a porta (1,24 m) livre.
      piece('parede-frente', cyl(frente, mat, 0.17, 0.17, 1.6, -1.42, yy, D / 2, 0, 0, Math.PI / 2, 6), i);
      piece('parede-frente', cyl(frente, mat, 0.17, 0.17, 1.6, 1.42, yy, D / 2, 0, 0, Math.PI / 2, 6), i);
    }
    // Verga sobre a porta (some com a última fileira da frente).
    piece('parede-frente', cyl(frente, MATS.woodDark, 0.17, 0.17, W, 0, 2.32, D / 2, 0, 0, Math.PI / 2, 6), 5);
    // Empenas triangulares nas laterais (a cumeeira corre ao longo
    // de x; o triângulo fecha o vão entre parede lateral e águas).
    for (const side of [-1, 1]) {
      const shape = new THREE.Shape();
      shape.moveTo(-D / 2, 0);
      shape.lineTo(D / 2, 0);
      shape.lineTo(0, 1.18);
      shape.closePath();
      const geo = new THREE.ExtrudeGeometry(shape, { depth: 0.14, bevelEnabled: false });
      const gable = new THREE.Mesh(geo, MATS.wood);
      gable.rotation.y = Math.PI / 2;
      gable.position.set(side * (W / 2) + (side < 0 ? 0.07 : -0.07), 2.28, 0);
      gable.castShadow = true;
      gable.receiveShadow = true;
      laterais.add(gable);
      piece('paredes-laterais', gable, 11);
    }

    // Telhado de duas águas: cumeeira no topo, águas DESCENDO para
    // as laterais (o sinal da inclinação estava invertido — telhado
    // de cabeça para baixo, defeito observado pelo Thiago). Painéis
    // de folhas, 4 por água, colhíveis um a um.
    g.add(this.cabinRoofGroup);
    const telhado = comp('telhado', this.cabinRoofGroup);
    const slope = Math.atan2(1.2, 2.05); // cumeeira 3,58 → beiral 2,38
    for (const side of [-1, 1]) {
      for (let i = 0; i < 4; i++) {
        const x = -1.95 + i * 1.3;
        const panel = box(
          telhado, i % 2 ? MATS.leaf : MATS.woodDark,
          1.34, 0.13, 2.62, x, 2.98, side * 1.02,
          side * slope, 0, 0,
        );
        piece('telhado', panel, (side < 0 ? 0 : 4) + i);
      }
    }
    piece('telhado', box(telhado, MATS.woodDark, W + 0.7, 0.17, 0.26, 0, 3.62, 0), 7);

    // Amarras de corda nos cantos, segurando telhado e toras.
    const amarras = comp('amarras');
    const cornerAt = (lx: number, lz: number, threshold: number): void => {
      const torus = new THREE.Mesh(new THREE.TorusGeometry(0.24, 0.055, 6, 12), MATS.rope);
      torus.position.set(lx, 2.24, lz);
      torus.rotation.x = Math.PI / 2;
      torus.castShadow = true;
      amarras.add(torus);
      piece('amarras', torus, threshold);
      const drop = cyl(amarras, MATS.rope, 0.035, 0.035, 0.85, lx, 1.82, lz, 0, 0, 0.06, 5);
      piece('amarras', drop, threshold);
    };
    cornerAt(-W / 2, D / 2, 3);
    cornerAt(W / 2, D / 2, 2);
    cornerAt(-W / 2, -D / 2, 1);
    cornerAt(W / 2, -D / 2, 0);

    // Ferragens: dobradiças da porta e chapas nos cantos.
    const ferragens = comp('ferragens');
    piece('ferragens', box(ferragens, MATS.metal, 0.34, 0.09, 0.06, 0.68, 1.55, D / 2 + 0.16), 3);
    piece('ferragens', box(ferragens, MATS.metal, 0.34, 0.09, 0.06, 0.68, 0.55, D / 2 + 0.16), 2);
    piece('ferragens', box(ferragens, MATS.metal, 0.4, 0.3, 0.06, -W / 2 - 0.1, 1.5, D / 2, 0, Math.PI / 2, 0), 1);
    piece('ferragens', box(ferragens, MATS.metal, 0.4, 0.3, 0.06, W / 2 + 0.1, 1.5, D / 2, 0, Math.PI / 2, 0), 0);

    // Interior: mesa quebrada (onde o livro/página pode estar) e
    // toco de banco. A mesa é componente extraível; o livro fica.
    const mesa = comp('mesa');
    piece('mesa', box(mesa, MATS.woodPale, 1.5, 0.1, 0.8, -0.9, 0.79, -0.9, 0, 0.12, 0.03), 2);
    piece('mesa', box(mesa, MATS.woodDark, 0.12, 0.75, 0.12, -1.52, 0.38, -1.14), 1);
    piece('mesa', box(mesa, MATS.woodDark, 0.12, 0.72, 0.12, -0.3, 0.36, -0.68, 0, 0, 0.1), 0);
    cyl(g, MATS.wood, 0.3, 0.34, 0.5, 1.1, 0.25, -0.6, 0, 0, 0, 8);

    // Cerca caída na frente (extraível) e fogueira apagada (ruína
    // que fica mesmo se a estrutura acabar).
    const cerca = comp('cerca', this.cabinYardGroup);
    for (let i = 0; i < 4; i++) {
      const lx = -3.6 + i * 0.85; // ao lado da porta, sem bloquear a entrada
      const lz = D / 2 + 1.7;
      const w = toWorldXZ(lx, lz);
      const baseY = terrainHeight(w.x, w.z) - this.cabinFloorY;
      const post = cyl(cerca, MATS.woodDark, 0.06, 0.07, 1.0, lx, baseY + 0.45, lz,
        i === 2 ? 0.85 : 0.08, 0, i === 2 ? 0.4 : 0, 5);
      piece('cerca', post, i);
    }
    const fireW = toWorldXZ(1.7, D / 2 + 1.9);
    const fireBaseY = terrainHeight(fireW.x, fireW.z) - this.cabinFloorY;
    for (let i = 0; i < 7; i++) {
      const a = (i / 7) * Math.PI * 2;
      const stone = new THREE.Mesh(new THREE.DodecahedronGeometry(0.17, 0), MATS.rock);
      stone.position.set(1.7 + Math.cos(a) * 0.55, fireBaseY + 0.1, D / 2 + 1.9 + Math.sin(a) * 0.55);
      stone.castShadow = true;
      this.cabinYardGroup.add(stone);
    }
    cyl(this.cabinYardGroup, MATS.dark, 0.4, 0.45, 0.12, 1.7, fireBaseY + 0.06, D / 2 + 1.9, 0, 0, 0, 9);

    this.group.add(g);
  }

  /** Local (cabana) -> mundo, com rotação e pose (inclinação/queda). */
  private cabinToWorld(lx: number, ly: number, lz: number): THREE.Vector3 {
    const spot = this.spots.cabana;
    const v = new THREE.Vector3(lx, ly, lz).applyEuler(new THREE.Euler(
      this.cabinPose.tiltX, this.cabinRotY, this.cabinPose.tiltZ, 'YXZ',
    ));
    return new THREE.Vector3(
      spot.x + v.x, this.cabinFloorY + v.y, spot.z + v.z,
    );
  }

  /** Local -> mundo sem pose (quintal e pegada original da base). */
  private cabinBaseToWorldXZ(lx: number, lz: number): { x: number; z: number } {
    const spot = this.spots.cabana;
    return rotatedPoint(spot.x, spot.z, lx, lz, this.cabinRotY);
  }

  /** Liga o chão escavado para o livro pousar nos escombros. */
  attachGroundProvider(fn: (x: number, z: number) => number): void {
    this.groundProvider = fn;
    this.refresh();
  }

  get cabinCollapsed(): boolean {
    return this.state.cabinCollapse?.collapsed === true;
  }

  /**
   * Pontos de apoio da cabana: as seis estacas (pontas) e a
   * pegada amostrada (base). Cavar embaixo de uma parede é
   * permitido — quem decide é o apoio restante da estrutura
   * inteira (regra do Thiago), avaliado pelos recursos.
   */
  cabinSupportPoints(): {
    tips: Array<{ x: number; z: number }>;
    base: Array<{ x: number; z: number }>;
    center: { x: number; z: number };
    rot: number;
  } {
    const spot = this.spots.cabana;
    const tips = ([[-2.0, -1.55], [2.0, -1.55], [-2.0, 1.55],
      [2.0, 1.55], [0, -1.55], [0, 1.55]] as const)
      .map(([lx, lz]) => this.cabinBaseToWorldXZ(lx, lz));
    return {
      tips,
      base: footprintSamples(
        spot.x, spot.z, CABIN.width / 2, CABIN.depth / 2, this.cabinRotY, 6,
      ),
      center: { x: spot.x, z: spot.z },
      rot: this.cabinRotY,
    };
  }

  /** Inclinação local para tombar na direção mundial dada. */
  cabinTiltForDirection(
    dirX: number, dirZ: number, amount: number,
  ): { tiltX: number; tiltZ: number } {
    const cos = Math.cos(this.cabinRotY);
    const sin = Math.sin(this.cabinRotY);
    const lx = dirX * cos - dirZ * sin;
    const lz = dirX * sin + dirZ * cos;
    return { tiltX: lz * amount, tiltZ: -lx * amount };
  }

  /** Define a pose alvo (em pé inclinada ou desabada) e anima até ela. */
  setCabinPose(
    drop: number, tiltX: number, tiltZ: number, instant = false,
  ): void {
    this.cabinPoseTarget = { drop, tiltX, tiltZ };
    if (instant) {
      this.cabinPose = { ...this.cabinPoseTarget };
      this.applyCabinPose();
    }
  }

  private applyCabinPose(): void {
    const spot = this.spots.cabana;
    this.cabinFloorY = this.cabinBaseFloorY - this.cabinPose.drop;
    this.cabinGroup.position.set(spot.x, this.cabinFloorY, spot.z);
    this.cabinGroup.rotation.set(
      this.cabinPose.tiltX, this.cabinRotY, this.cabinPose.tiltZ,
    );
    this.refresh();
  }

  /** Anima inclinação/desabamento com movimento legível. */
  update(dt: number): void {
    const k = 1 - Math.exp(-dt * 2.4);
    const before = { ...this.cabinPose };
    this.cabinPose.drop += (this.cabinPoseTarget.drop - this.cabinPose.drop) * k;
    this.cabinPose.tiltX += (this.cabinPoseTarget.tiltX - this.cabinPose.tiltX) * k;
    this.cabinPose.tiltZ += (this.cabinPoseTarget.tiltZ - this.cabinPose.tiltZ) * k;
    if (Math.abs(this.cabinPose.drop - before.drop) > 0.0004
      || Math.abs(this.cabinPose.tiltX - before.tiltX) > 0.0004
      || Math.abs(this.cabinPose.tiltZ - before.tiltZ) > 0.0004) {
      this.applyCabinPose();
    }
  }

  /** Distância/qualidade do billboard (menu/dinâmico, v7). */
  setBillboardSettings(distance: number, quality: number): void {
    this.billboardDistance = distance;
    this.billboardQuality = quality;
    for (const sprite of [
      this.wreckBillboard, this.cabinBillboard, this.caveBillboard,
    ]) sprite?.setQuality(quality);
  }

  /** Luz da hora nos impostores das estruturas. */
  setBillboardTint(color: THREE.Color): void {
    for (const sprite of [
      this.wreckBillboard, this.cabinBillboard, this.caveBillboard,
    ]) sprite?.setTint(color);
  }

  /**
   * Troca modelo↔imagem das estruturas pela distância, com
   * desvanecimento na faixa — sem pop. Estrutura esgotada não
   * volta nem como imagem; livro/página só perto do modelo.
   */
  updateBillboards(camPos: THREE.Vector3): void {
    if (this.village) return;
    const near = this.billboardDistance;
    const band = Math.min(30, Math.max(12, near * 0.3))
      * (1.18 - this.billboardQuality * 0.16);
    const far = near + band;
    const apply = (
      spot: { x: number; z: number },
      sprite: BillboardSprite | null,
      models: THREE.Object3D[],
      gone: boolean,
      alpha = 1,
    ): number => {
      const dist = Math.hypot(spot.x - camPos.x, spot.z - camPos.z);
      const fade = impostorFade(dist, near, far);
      sprite?.setOpacity(gone ? 0 : fade);
      sprite?.setAlpha(alpha);
      for (const model of models) model.visible = !gone && fade < 1;
      return dist;
    };
    apply(this.spots.naufragio, this.wreckBillboard,
      [this.wreckGroup], this.wreckGone);
    const cabinDist = apply(this.spots.cabana, this.cabinBillboard,
      [this.cabinGroup, this.cabinYardGroup], this.cabinGone,
      this.cabinCollapsed ? 0.5 : 1);
    if (this.cabinBillboard) {
      this.cabinBillboard.setSize(6.6, this.cabinCollapsed ? 2.4 : 4.8);
      this.cabinBillboard.setPosition(
        this.spots.cabana.x, this.cabinFloorY - 0.4, this.spots.cabana.z,
      );
    }
    apply(this.spots.caverna, this.caveBillboard, [this.caveGroup], false);
    void cabinDist;
    for (const [spot, mesh] of this.bookMeshes) {
      const p = this.spots[spot];
      mesh.visible = spot === this.bookSpot && !this.state.bookTaken
        && Math.hypot(p.x - camPos.x, p.z - camPos.z) < far;
    }
    for (const [spot, mesh] of this.pageMeshes) {
      const p = this.spots[spot];
      mesh.visible = !this.state.pagesTaken.includes(spot)
        && Math.hypot(p.x - camPos.x, p.z - camPos.z) < far;
    }
  }

  /**
   * Jogador em interior (cabana ou boca da caverna): portal para
   * apertar o desenho do exterior longe sem sumiço (v16).
   */
  insideInterior(x: number, z: number): boolean {
    if (this.village) return this.village.insideInterior(x, z);
    if (!this.cabinGone) {
      const { lx, lz } = this.cabinToLocal(x, z);
      if (Math.abs(lx) < CABIN.width / 2 + 0.4
        && Math.abs(lz) < CABIN.depth / 2 + 0.4) return true;
    }
    const cave = this.spots.caverna;
    return Math.hypot(x - cave.x, z - cave.z) < 3.2;
  }

  /** Mundo -> local da cabana (x/z). */
  private cabinToLocal(x: number, z: number): { lx: number; lz: number } {
    const spot = this.spots.cabana;
    const dx = x - spot.x;
    const dz = z - spot.z;
    const cos = Math.cos(this.cabinRotY);
    const sin = Math.sin(this.cabinRotY);
    return { lx: dx * cos - dz * sin, lz: dx * sin + dz * cos };
  }

  cabinRemaining(id: CabinComponentId): number {
    return this.state.cabinComponents[id] ?? 0;
  }

  /** Estrutura da cabana toda extraída: some, sem renascer. */
  get cabinGone(): boolean {
    return CABIN_COMPONENTS.every((c) => this.cabinRemaining(c.id) <= 0);
  }

  /** Quanto o telhado cedeu por falta de parede (0 = íntegro). */
  private cabinRoofSag(): number {
    const support = (
      this.cabinRemaining('parede-fundo') / 6
      + this.cabinRemaining('paredes-laterais') / 12
      + this.cabinRemaining('parede-frente') / 6
    ) / 3;
    return (1 - support) * 1.7;
  }

  /** Colhe 1 unidade de um componente da cabana. */
  harvestCabin(id: CabinComponentId): ItemId | null {
    if (this.cabinRemaining(id) <= 0) return null;
    this.state.cabinComponents[id]--;
    this.refresh();
    return cabinSpec(id).yieldItem;
  }

  /** Aplica estado salvo dos componentes da cabana (clamp). */
  setCabinComponents(raw: Partial<Record<CabinComponentId, number>>): void {
    for (const spec of CABIN_COMPONENTS) {
      const v = raw[spec.id];
      if (typeof v === 'number' && Number.isFinite(v)) {
        this.state.cabinComponents[spec.id] = Math.max(0, Math.min(spec.max, Math.floor(v)));
      }
    }
    this.refresh();
  }

  /**
   * Âncoras inflamáveis do naufrágio/cabana (Camada 6 · v9): cada
   * componente de madeira/tecido/corda vira um nó de fogo; ferragem
   * (metal) fica fora. Posição é a mesma da mira do componente.
   */
  fireAnchors(): Array<{
    id: string;
    label: string;
    x: number;
    y: number;
    z: number;
    radius: number;
    material: 'madeira-seca' | 'vela' | 'corda';
    units: number;
    maxUnits: number;
    /** Formato real do componente p/ a frente de queima (v12). */
    shape: {
      half: { x: number; y: number; z: number };
      yaw: number;
      thickness: number;
      exposure: number;
      grain: 'x' | 'y' | 'z';
    };
  }> {
    if (this.village) return [];
    const out: ReturnType<Exploration['fireAnchors']> = [];
    const wreckShapes: Record<string, {
      half: { x: number; y: number; z: number };
      thickness: number; exposure: number; grain: 'x' | 'y' | 'z';
    }> = {
      casco: { half: { x: 0.55, y: 0.85, z: 3.1 }, thickness: 0.3, exposure: 0.55, grain: 'z' },
      conves: { half: { x: 1.55, y: 0.12, z: 1.7 }, thickness: 0.13, exposure: 0.85, grain: 'z' },
      cordas: { half: { x: 0.7, y: 0.8, z: 0.7 }, thickness: 0.06, exposure: 0.9, grain: 'y' },
      mastro: { half: { x: 0.14, y: 1.9, z: 0.14 }, thickness: 0.2, exposure: 0.9, grain: 'y' },
      vela: { half: { x: 0.95, y: 1.15, z: 0.04 }, thickness: 0.03, exposure: 1, grain: 'y' },
      barril: { half: { x: 0.42, y: 0.5, z: 0.42 }, thickness: 0.16, exposure: 0.7, grain: 'y' },
      caixa: { half: { x: 0.46, y: 0.46, z: 0.46 }, thickness: 0.12, exposure: 0.75, grain: 'x' },
    };
    for (const spec of WRECK_COMPONENTS) {
      if (spec.id === 'ferragens') continue;
      const pos = this.wreckToWorld(...spec.local);
      out.push({
        id: `naufragio-${spec.id}`,
        label: spec.label,
        x: pos.x, y: pos.y, z: pos.z,
        radius: Math.max(0.7, spec.aimRadius),
        material: spec.id === 'vela' ? 'vela'
          : spec.id === 'cordas' ? 'corda' : 'madeira-seca',
        units: this.wreckRemaining(spec.id),
        maxUnits: spec.max,
        shape: {
          ...(wreckShapes[spec.id] ?? {
            half: { x: 0.7, y: 0.7, z: 0.7 },
            thickness: 0.18, exposure: 0.7, grain: 'z' as const,
          }),
          yaw: this.wreckRotY,
        },
      });
    }
    const cabinShapes: Record<string, {
      half: { x: number; y: number; z: number };
      thickness: number; exposure: number; grain: 'x' | 'y' | 'z';
    }> = {
      telhado: { half: { x: 2.35, y: 0.55, z: 2.05 }, thickness: 0.09, exposure: 0.95, grain: 'x' },
      'parede-fundo': { half: { x: 2.2, y: 1.15, z: 0.18 }, thickness: 0.24, exposure: 0.65, grain: 'x' },
      'paredes-laterais': { half: { x: 0.18, y: 1.15, z: 1.8 }, thickness: 0.24, exposure: 0.65, grain: 'z' },
      'parede-frente': { half: { x: 2.2, y: 1.15, z: 0.18 }, thickness: 0.24, exposure: 0.65, grain: 'x' },
      piso: { half: { x: 2.2, y: 0.1, z: 1.8 }, thickness: 0.13, exposure: 0.55, grain: 'x' },
      mesa: { half: { x: 0.8, y: 0.42, z: 0.48 }, thickness: 0.13, exposure: 0.7, grain: 'x' },
      amarras: { half: { x: 1.4, y: 0.5, z: 1.2 }, thickness: 0.06, exposure: 0.9, grain: 'y' },
      cerca: { half: { x: 1.1, y: 0.45, z: 0.12 }, thickness: 0.12, exposure: 0.85, grain: 'y' },
    };
    for (const spec of CABIN_COMPONENTS) {
      if (spec.id === 'ferragens') continue;
      const local = spec.aimPoints[0] ?? [0, 1, 0] as [number, number, number];
      const pos = this.cabinToWorld(...local);
      out.push({
        id: `cabana-${spec.id}`,
        label: spec.label,
        x: pos.x, y: pos.y, z: pos.z,
        radius: Math.max(0.9, spec.aimRadius),
        material: spec.id === 'amarras' ? 'corda' : 'madeira-seca',
        units: this.cabinRemaining(spec.id),
        maxUnits: spec.max,
        shape: {
          ...(cabinShapes[spec.id] ?? {
            half: { x: 0.8, y: 0.8, z: 0.8 },
            thickness: 0.18, exposure: 0.7, grain: 'z' as const,
          }),
          yaw: this.cabinRotY,
        },
      });
    }
    // Telhado caído da ruína (v30): madeira seca sobre pedra.
    if (this.ruinRoofUnits > 0) {
      out.push({
        id: 'ruina-telhado',
        label: 'Telhado caído da ruína',
        x: ORIGIN_RUIN.x + 0.72, y: this.ruinBaseY + 2.02,
        z: ORIGIN_RUIN.z,
        radius: 2.1,
        material: 'madeira-seca',
        units: this.ruinRoofUnits,
        maxUnits: 4,
        shape: {
          half: { x: 2.16, y: 0.35, z: 1.75 },
          thickness: 0.14, exposure: 0.85, grain: 'x',
          yaw: ORIGIN_RUIN.rot,
        },
      });
    }
    return out;
  }

  /** Fogo consumiu unidades de um componente: sem render item. */
  burnComponent(id: string, unitsLeft: number): void {
    if (id === 'ruina-telhado') {
      this.ruinRoofUnits = Math.max(0, Math.min(4, Math.floor(unitsLeft)));
      this.ruinRoofGroup.visible = this.ruinRoofUnits > 0;
      const k = Math.max(0.15, this.ruinRoofUnits / 4);
      this.ruinRoofGroup.scale.set(k, 1, 1);
    } else if (id.startsWith('naufragio-')) {
      const comp = id.slice('naufragio-'.length) as WreckComponentId;
      const spec = WRECK_COMPONENTS.find((c) => c.id === comp);
      if (!spec) return;
      const next = Math.max(0, Math.min(spec.max, Math.floor(unitsLeft)));
      if (next !== this.wreckRemaining(comp)) {
        this.state.wreckComponents[comp] = next;
        this.refresh();
      }
    } else if (id.startsWith('cabana-')) {
      const comp = id.slice('cabana-'.length) as CabinComponentId;
      const spec = CABIN_COMPONENTS.find((c) => c.id === comp);
      if (!spec) return;
      const next = Math.max(0, Math.min(spec.max, Math.floor(unitsLeft)));
      if (next !== this.cabinRemaining(comp)) {
        this.state.cabinComponents[comp] = next;
        this.refresh();
      }
    }
  }

  /**
   * Plataformas da cabana em (x,z) para pés em `feetY`: piso (só a
   * parte ainda presente), degraus da porta, tampo da mesa e
   * TELHADO inclinado (pousar sobre ele sem atravessar). Só devolve
   * plataforma alcançável — quem está dentro, sob o telhado, não é
   * teleportado para cima dele.
   */
  cabinPlatformHeightAt(x: number, z: number, feetY: number): number | null {
    if (this.village || this.cabinGone) return null;
    const { lx, lz } = this.cabinToLocal(x, z);
    if (this.cabinCollapsed) {
      // Escombros baixos: dá para subir e atravessar, sem prender.
      const top = this.cabinFloorY + 0.38;
      return Math.abs(lx) <= CABIN.width / 2 + 0.3
        && Math.abs(lz) <= CABIN.depth / 2 + 0.3 && top <= feetY + 0.68
        ? top : null;
    }
    const floorY = this.cabinFloorY;
    const candidates: number[] = [];
    const piso = this.cabinRemaining('piso');
    if (piso > 0 && Math.abs(lx) <= CABIN.width / 2 + 0.15) {
      // Tábuas somem da frente para o fundo: o piso presente vai do
      // fundo até onde as tábuas restantes alcançam.
      const frontEdge = -CABIN.depth / 2 + piso * 0.6;
      if (lz >= -CABIN.depth / 2 - 0.1 && lz <= frontEdge + 0.1) candidates.push(floorY);
      // Degraus da porta.
      if (Math.abs(lx) <= 0.7 && lz > CABIN.depth / 2 && lz <= CABIN.depth / 2 + 1.7) {
        const step = Math.min(2, Math.floor((lz - CABIN.depth / 2) / 0.5));
        if (piso > step) candidates.push(floorY - 0.3 * (step + 1));
      }
    }
    if (this.cabinRemaining('mesa') > 0
      && Math.abs(lx + 0.9) <= 0.8 && Math.abs(lz + 0.9) <= 0.48) {
      candidates.push(floorY + 0.84);
    }
    if (this.cabinRemaining('telhado') > 0 && Math.abs(lx) <= CABIN.width / 2 + 0.45) {
      const roof = cabinRoofHeightAt(lz);
      if (roof !== null) candidates.push(floorY + roof - this.cabinRoofSag());
    }
    const reachable = candidates.filter((y) => y <= feetY + 0.68);
    return reachable.length > 0 ? Math.max(...reachable) : null;
  }

  /**
   * Colisores dinâmicos da cabana: paredes fileira a fileira (topo
   * acompanha o que resta — parede baixa dá para pular por cima),
   * vão da porta livre, mesa e cerca enquanto existirem. Somem
   * junto com cada componente extraído; sem teleporte nem prender
   * dentro (a porta e as fileiras removidas sempre dão saída).
   */
  cabinColliders(): CircleCollider[] {
    const out: CircleCollider[] = [];
    const push = (lx: number, lz: number, radius: number, topY: number): void => {
      const w = this.cabinToWorld(lx, 0, lz);
      out.push({ x: w.x, z: w.z, radius, topY });
    };
    const pushYard = (lx: number, lz: number, radius: number, topY: number): void => {
      const w = this.cabinBaseToWorldXZ(lx, lz);
      out.push({ x: w.x, z: w.z, radius, topY });
    };
    if (this.cabinCollapsed && !this.cabinGone) {
      // Escombros: pilha baixa e atravessável pulando, com os
      // componentes ainda coletáveis nela — sem parede invisível
      // alta prendendo o jogador dentro.
      for (let lx = -1.8; lx <= 1.81; lx += 0.9) {
        for (let lz = -1.35; lz <= 1.36; lz += 0.9) {
          push(lx, lz, 0.52, this.cabinFloorY + 0.55);
        }
      }
    } else if (!this.cabinGone) {
    const wallTop = (rowsLeft: number): number => this.cabinFloorY + 0.2 + rowsLeft * 0.36;
    // Círculos densos e finos ao longo das toras: parede colide na
    // espessura da tora, sem "barriga" invisível entre colisores.
    if (this.cabinRemaining('parede-fundo') > 0) {
      const top = wallTop(this.cabinRemaining('parede-fundo'));
      for (let lx = -2.0; lx <= 2.01; lx += 0.5) push(lx, -CABIN.depth / 2, 0.3, top);
    }
    if (this.cabinRemaining('paredes-laterais') > 0) {
      const top = wallTop(Math.ceil(this.cabinRemaining('paredes-laterais') / 2));
      for (const side of [-1, 1]) {
        for (let lz = -1.6; lz <= 1.61; lz += 0.53) push(side * CABIN.width / 2, lz, 0.3, top);
      }
    }
    if (this.cabinRemaining('parede-frente') > 0) {
      const top = wallTop(this.cabinRemaining('parede-frente'));
      // Segmentos fora do vão da porta (meio livre para entrar).
      for (const lx of [-2.05, -1.5, -0.95, 0.95, 1.5, 2.05]) push(lx, CABIN.depth / 2, 0.3, top);
    }
    if (this.cabinRemaining('mesa') > 0) {
      push(-0.9, -0.9, 0.62, this.cabinFloorY + 0.8);
    }
    }
    if (this.cabinRemaining('cerca') > 0) {
      for (let i = 0; i < 4; i++) {
        if (this.cabinRemaining('cerca') > i) {
          pushYard(-3.6 + i * 0.85, CABIN.depth / 2 + 1.7, 0.24, this.cabinBaseFloorY + 0.55);
        }
      }
    }
    return out;
  }

  /** Colisores dinâmicos de exploração (naufrágio + cabana). */
  dynamicColliders(): CircleCollider[] {
    if (this.village) return [];
    return [...this.wreckColliders(), ...this.cabinColliders(), ...this.ruinColliders()];
  }

  /** Plataformas da vila/porto (piso, varanda, telhado, píer). */
  villagePlatformHeightAt(x: number, z: number, feetY: number): number | null {
    return this.village?.platformHeightAt(x, z, feetY) ?? null;
  }

  villageSupportCandidatesAt(x: number, z: number): VillageSupportHit[] {
    return this.village?.supportCandidatesAt(x, z) ?? [];
  }

  villageSupportHeightAt(
    x: number, z: number, feetY: number,
  ): VillageSupportHit | null {
    return this.village?.supportHeightAt(x, z, feetY) ?? null;
  }

  /** Cômodo da casa da vila onde o ponto está (v27). */
  villageRoomAt(x: number, z: number): string | null {
    return this.village?.roomAt(x, z) ?? null;
  }

  /** Mobília individual das casas (v27), para a bancada. */
  villageFurnitureState(): {
    modelsLoaded: number; piecesPlaced: number; houses: number;
  } | null {
    return this.village?.furnitureState() ?? null;
  }

  private buildCave(spot: { x: number; z: number }): void {
    const g = this.caveGroup;
    const y = terrainHeight(spot.x, spot.z);
    g.position.set(spot.x, y - 0.4, spot.z);
    // Boca virada para fora da colina (longe do centro).
    g.rotation.y = Math.atan2(spot.x, spot.z);

    // Arco de pedras grandes ao redor da boca escura.
    const rng = makeRng(CONFIG.seed ^ 0xca7e);
    for (let i = 0; i < 9; i++) {
      const a = (i / 8) * Math.PI; // semicírculo superior
      const r = 1.9;
      const rock = new THREE.Mesh(new THREE.DodecahedronGeometry(0.75 + rng() * 0.55, 0), MATS.rock);
      rock.position.set(Math.cos(a) * r, Math.sin(a) * r * 0.92, -0.3 - rng() * 0.5);
      rock.rotation.set(rng() * 2, rng() * 2, rng() * 2);
      rock.castShadow = true;
      rock.receiveShadow = true;
      g.add(rock);
    }
    for (const side of [-1, 1]) {
      const rock = new THREE.Mesh(new THREE.DodecahedronGeometry(1.15, 0), MATS.rock);
      rock.position.set(side * 2.1, 0.5, -0.4);
      rock.castShadow = true;
      g.add(rock);
      const back = new THREE.Mesh(new THREE.DodecahedronGeometry(1.5, 0), MATS.rock);
      back.position.set(side * 1.4, 1.7, -1.8);
      back.castShadow = true;
      g.add(back);
    }
    // Interior escuro simples: disco preto recuado + túnel curto.
    const mouth = new THREE.Mesh(new THREE.CircleGeometry(1.75, 18), MATS.dark);
    mouth.position.set(0, 1.35, -1.15);
    g.add(mouth);
    const tunnel = new THREE.Mesh(
      new THREE.CylinderGeometry(1.75, 1.75, 2.2, 14, 1, true),
      new THREE.MeshBasicMaterial({ color: 0x0a0e12, side: THREE.BackSide }),
    );
    tunnel.rotation.x = Math.PI / 2;
    tunnel.position.set(0, 1.35, -0.1);
    g.add(tunnel);
    // Ossos/restos na entrada: sinal de quem veio antes.
    cyl(g, MATS.page, 0.05, 0.05, 0.8, 1.3, 0.12, 1.1, Math.PI / 2, 0, 0.7, 5);
    cyl(g, MATS.page, 0.04, 0.04, 0.6, 1.05, 0.1, 1.35, Math.PI / 2, 0, -0.4, 5);

    this.group.add(g);
    const cos = Math.cos(g.rotation.y);
    const sin = Math.sin(g.rotation.y);
    const local = (lx: number, lz: number, r: number): void => {
      this.colliders.push({
        x: spot.x + lx * cos + lz * sin,
        z: spot.z - lx * sin + lz * cos,
        radius: r,
      });
    };
    local(-2.1, -0.4, 1.0);
    local(2.1, -0.4, 1.0);
    local(0, -1.6, 1.3); // fundo da caverna: não atravessa a colina
  }

  // --- Livro e páginas ------------------------------------------------------

  private bookGroup(): THREE.Group {
    const g = new THREE.Group();
    box(g, MATS.bookCover, 0.42, 0.09, 0.56, 0, 0.05, 0, 0, 0.4, 0);
    box(g, MATS.page, 0.38, 0.05, 0.52, 0.01, 0.1, 0, 0, 0.4, 0);
    box(g, MATS.bookCover, 0.42, 0.03, 0.56, 0, 0.14, 0, 0, 0.4, 0);
    return g;
  }

  private pageGroup(): THREE.Group {
    const g = new THREE.Group();
    const sheet = new THREE.Mesh(new THREE.PlaneGeometry(0.44, 0.58), MATS.page);
    sheet.rotation.set(-Math.PI / 2 + 0.25, 0, 0.5);
    sheet.position.y = 0.06;
    g.add(sheet);
    return g;
  }

  /** Posição do livro/página em cada ponto (dentro/perto da estrutura). */
  private keepsakePos(spot: BookSpot): THREE.Vector3 {
    const s = this.spots[spot];
    const rotate = (lx: number, lz: number, rotY: number): { x: number; z: number } => ({
      x: s.x + lx * Math.cos(rotY) + lz * Math.sin(rotY),
      z: s.z - lx * Math.sin(rotY) + lz * Math.cos(rotY),
    });
    if (spot === 'naufragio') {
      // Na areia ao lado da popa (a caixa é colhível; o livro fica).
      const w = rotate(-2.2, -4.6, Math.atan2(s.x, s.z));
      return new THREE.Vector3(w.x, terrainHeight(w.x, w.z) + 0.14, w.z);
    }
    if (spot === 'cabana') {
      // Sobre a mesa quebrada, dentro da cabana. Se a mesa já foi
      // extraída, desce para o piso/chão — nunca some com a
      // estrutura: continua coletável durante a demolição.
      const w = this.cabinToWorld(-0.9, 0, -0.9);
      if (this.cabinCollapsed) {
        const ground = this.groundProvider
          ? this.groundProvider(w.x, w.z) : terrainHeight(w.x, w.z);
        return new THREE.Vector3(w.x, ground + 0.42, w.z);
      }
      const y = this.cabinRemaining('mesa') > 0
        ? this.cabinToWorld(-0.9, 0.9, -0.9).y
        : this.cabinRemaining('piso') > 0
          ? this.cabinToWorld(-0.9, 0.16, -0.9).y
          : (this.groundProvider
            ? this.groundProvider(w.x, w.z) : terrainHeight(w.x, w.z)) + 0.16;
      return new THREE.Vector3(w.x, y, w.z);
    }
    // Na boca da caverna, ao lado dos ossos.
    const w = rotate(1.0, 1.2, Math.atan2(s.x, s.z));
    return new THREE.Vector3(w.x, terrainHeight(w.x, w.z) + 0.12, w.z);
  }

  private placeBookAndPages(): void {
    (Object.keys(this.spots) as BookSpot[]).forEach((spot) => {
      const pos = this.keepsakePos(spot);
      if (spot === this.bookSpot) {
        const book = this.bookGroup();
        book.position.copy(pos);
        this.group.add(book);
        this.bookMeshes.set(spot, book);
      } else {
        const page = this.pageGroup();
        page.position.copy(pos);
        this.group.add(page);
        this.pageMeshes.set(spot, page);
      }
    });
  }

  /**
   * Lote estático (v16): as ~155 pecinhas do naufrágio/cabana/
   * caverna viram uma malha mesclada por material em cada raiz —
   * eram 173 chamadas de desenho para 4,6 mil triângulos. As
   * peças originais saem da cena mas continuam existindo como
   * estado (visibilidade/escala que o refresh decide); o lote é
   * reconstruído a cada refresh, que só acontece ao coletar/
   * carregar. Telhado é raiz própria porque cede com a demolição.
   */
  private rebuildBatches(): void {
    const roots: Array<{ root: THREE.Group; exclude?: THREE.Group }> = [
      { root: this.wreckGroup },
      { root: this.cabinGroup, exclude: this.cabinRoofGroup },
      { root: this.cabinRoofGroup },
      { root: this.cabinYardGroup },
      { root: this.caveGroup },
    ];
    for (const { root, exclude } of roots) {
      for (const old of this.batchMeshes.get(root) ?? []) {
        root.remove(old);
        old.geometry.dispose();
      }
      root.updateMatrixWorld(true);
      const rootInverse = new THREE.Matrix4().copy(root.matrixWorld).invert();
      const byKey = new Map<string, {
        material: THREE.Material; cast: boolean; receive: boolean;
        geos: THREE.BufferGeometry[];
      }>();
      const collect = (obj: THREE.Object3D, ancestorsVisible: boolean, inverse: THREE.Matrix4): void => {
        if (obj === exclude) return;
        const visible = ancestorsVisible && obj.visible;
        const mesh = obj as THREE.Mesh;
        if (mesh.isMesh && visible && !obj.userData.batchMesh) {
          const material = mesh.material as THREE.Material;
          const key = `${material.uuid}|${mesh.castShadow}|${mesh.receiveShadow}`;
          const entry = byKey.get(key) ?? {
            material, cast: mesh.castShadow, receive: mesh.receiveShadow, geos: [],
          };
          const geo = (mesh.geometry as THREE.BufferGeometry).clone();
          geo.applyMatrix4(
            new THREE.Matrix4().multiplyMatrices(inverse, mesh.matrixWorld),
          );
          entry.geos.push(geo);
          byKey.set(key, entry);
        }
        for (const child of [...obj.children]) collect(child, visible, inverse);
      };
      // Peças já retiradas da cena em lotes anteriores voltam só
      // como estado: o refresh decidiu a visibilidade delas.
      for (const child of [...root.children]) collect(child, true, rootInverse);
      for (const detached of this.detachedPieces.get(root) ?? []) {
        // Fora da cena, a matriz do mundo da peça é a local dela em
        // relação à raiz (era filha direta): inversa é identidade.
        detached.updateMatrixWorld(true);
        collect(detached, true, new THREE.Matrix4());
      }
      const meshes: THREE.Mesh[] = [];
      for (const entry of byKey.values()) {
        if (entry.geos.length === 0) continue;
        const merged = mergeGeometries(entry.geos);
        // Oclusão de contato assada (v16): vértice perto da base
        // da estrutura escurece — interior da cabana e pé de
        // parede ganham profundidade sem luz nova nem custo por
        // quadro. O sol não é assado: ele anda com dia/noite.
        const mpos = merged.attributes.position as THREE.BufferAttribute;
        const mcol = merged.attributes.color as THREE.BufferAttribute;
        for (let i = 0; i < mpos.count; i++) {
          const k = 0.62 + 0.38 * Math.min(1, Math.max(0, mpos.getY(i) / 1.1));
          mcol.setXYZ(i, mcol.getX(i) * k, mcol.getY(i) * k, mcol.getZ(i) * k);
        }
        const baked = (entry.material as THREE.MeshStandardMaterial).clone();
        if ('vertexColors' in baked) baked.vertexColors = true;
        const mesh = new THREE.Mesh(merged, baked);
        mesh.castShadow = entry.cast;
        mesh.receiveShadow = entry.receive;
        mesh.name = 'exploracao-lote';
        mesh.userData.batchMesh = true;
        mesh.matrixAutoUpdate = false;
        mesh.updateMatrix();
        root.add(mesh);
        meshes.push(mesh);
      }
      this.batchMeshes.set(root, meshes);
      // Retira as pecinhas originais da cena (ficam como estado).
      const detached = this.detachedPieces.get(root) ?? [];
      for (const child of [...root.children]) {
        if (child === exclude || child.userData.batchMesh) continue;
        root.remove(child);
        if (!detached.includes(child)) detached.push(child);
      }
      this.detachedPieces.set(root, detached);
    }
  }

  /** Atualiza visibilidade/escala conforme o estado (save/coletas). */
  refresh(): void {
    if (this.village) return;
    for (const [spot, mesh] of this.bookMeshes) {
      mesh.visible = spot === this.bookSpot && !this.state.bookTaken;
    }
    for (const [spot, mesh] of this.pageMeshes) {
      mesh.visible = !this.state.pagesTaken.includes(spot);
    }
    // Cada componente perde peças conforme é colhido e some ao
    // esgotar; o naufrágio inteiro some quando tudo foi colhido.
    this.wreckGroup.visible = !this.wreckGone;
    for (const spec of WRECK_COMPONENTS) {
      const left = this.wreckRemaining(spec.id);
      const group = this.componentGroups.get(spec.id);
      if (group) group.visible = left > 0;
      const pieces = this.componentPieces.get(spec.id) ?? [];
      if (pieces.length === 0) continue;
      const frac = left / spec.max;
      if (spec.id === 'vela') {
        // A vela encolhe ao cortar (sem mastro, cai sobre o convés).
        const sail = pieces[0];
        const k = Math.max(0.12, Math.sqrt(frac));
        sail.scale.set(k, k, 1);
        sail.position.y = this.wreckRemaining('mastro') > 0 ? 6.15 : 2.1;
      } else if (spec.id === 'barril' || spec.id === 'caixa') {
        const k = 0.45 + frac * 0.55;
        for (const obj of pieces) obj.scale.setScalar(k);
      } else {
        // Peças somem uma a uma (mastro de cima para baixo: as peças
        // foram registradas da base ao topo, então esconde do fim).
        const visibleCount = left <= 0
          ? 0
          : Math.max(1, Math.ceil(frac * pieces.length));
        pieces.forEach((obj, i) => {
          obj.visible = spec.id === 'mastro'
            ? i < visibleCount
            : i >= pieces.length - visibleCount;
        });
      }
    }
    // Sem mastro, os estais somem (os rolos de corda no convés ficam).
    if (this.wreckRemaining('mastro') <= 0) {
      const ropes = this.componentPieces.get('cordas') ?? [];
      ropes.slice(0, 4).forEach((obj) => { obj.visible = false; });
    }
    // Cabana: cada peça some quando o resto do componente cai ao
    // limiar dela; sem parede, o telhado cede e desaba sobre o
    // interior em vez de flutuar. Estrutura toda extraída some
    // (a fogueira apagada fica como ruína no chão).
    this.cabinGroup.visible = !this.cabinGone;
    this.cabinYardGroup.visible = true;
    for (const { item, local } of this.cabinInteractables) {
      item.position.copy(this.cabinToWorld(...local));
    }
    for (const spec of CABIN_COMPONENTS) {
      const group = this.cabinComponentGroups.get(spec.id);
      if (group) group.visible = this.cabinRemaining(spec.id) > 0;
    }
    for (const part of this.cabinPieces) {
      part.obj.visible = this.cabinRemaining(part.id) > part.threshold;
    }
    const sag = this.cabinRoofSag();
    this.cabinRoofGroup.position.y = -sag;
    this.cabinRoofGroup.rotation.z = sag * 0.045;
    // Livro/página da cabana acompanha a demolição (mesa → piso →
    // chão), sempre coletável; posição do interagível idem.
    const cabinKeepsake = this.bookSpot === 'cabana'
      ? this.bookMeshes.get('cabana')
      : this.pageMeshes.get('cabana');
    if (cabinKeepsake) cabinKeepsake.position.copy(this.keepsakePos('cabana'));
    for (const [id, item] of this.keepsakeInteractables) {
      const spot = id === 'livro' ? this.bookSpot : (id.replace('pagina-', '') as BookSpot);
      item.position.copy(this.keepsakePos(spot));
    }
    this.rebuildBatches();
  }

  /** Interagíveis para o sistema de mira/coletas. */
  interactables(): Interactable[] {
    const list: Interactable[] = [];
    if (this.village) {
      list.push({
        id: 'vila-placa-porto',
        label: 'Ler a placa do porto',
        position: this.village.signPosition.clone(),
        aimRadius: 1.15,
        available: () => true,
        action: () => this.onVillageSign?.(),
      });
      this.village.houseDoors.forEach((door, i) => {
        list.push({
          id: `vila-casa-${i}`,
          label: 'Casa da vila',
          position: door.clone(),
          aimRadius: 1.05,
          available: () => true,
          action: () => this.onVillageHouse?.(),
        });
      });
      return list;
    }
    for (const spec of WRECK_COMPONENTS) {
      list.push({
        id: `naufragio-${spec.id}`,
        label: `${spec.label} — precisa de ${spec.toolLabel}`,
        labelFor: (tool) => (tool && spec.tools.includes(tool)
          ? spec.verb
          : `${spec.label} — precisa de ${spec.toolLabel}`),
        position: this.wreckToWorld(...spec.local),
        aimRadius: spec.aimRadius,
        available: () => this.wreckRemaining(spec.id) > 0,
        action: () => this.onCollectWreck?.(spec.id),
      });
    }
    this.cabinInteractables = [];
    for (const spec of CABIN_COMPONENTS) {
      spec.aimPoints.forEach((local, i) => {
        const item: Interactable = {
          id: `cabana-${spec.id}-${i}`,
          label: `${spec.label} — precisa de ${spec.toolLabel}`,
          labelFor: (tool) => (tool && spec.tools.includes(tool)
            ? spec.verb
            : `${spec.label} — precisa de ${spec.toolLabel}`),
          position: this.cabinToWorld(...local),
          aimRadius: spec.aimRadius,
          available: () => this.cabinRemaining(spec.id) > 0,
          action: () => this.onCollectCabin?.(spec.id),
        };
        this.cabinInteractables.push({ item, local });
        list.push(item);
      });
    }
    const bookItem: Interactable = {
      id: 'livro',
      label: 'Pegar o livro velho',
      position: this.keepsakePos(this.bookSpot),
      available: () => !this.state.bookTaken,
      action: () => this.onTakeBook?.(),
    };
    this.keepsakeInteractables.set('livro', bookItem);
    list.push(bookItem);
    for (const spot of Object.keys(this.spots) as BookSpot[]) {
      if (spot === this.bookSpot) continue;
      const pageItem: Interactable = {
        id: `pagina-${spot}`,
        label: 'Ler a página solta',
        position: this.keepsakePos(spot),
        available: () => !this.state.pagesTaken.includes(spot),
        action: () => this.onTakePage?.(spot),
      };
      this.keepsakeInteractables.set(`pagina-${spot}`, pageItem);
      list.push(pageItem);
    }
    return list;
  }

}
