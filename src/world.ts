/**
 * Mundo de duas ilhas (Camada 5 · v14, travessia contínua v16) —
 * lógica pura e perfis.
 *
 * As duas ocupam o mesmo espaço local (centro em 0,0, raio de
 * 95 m) e diferem por seed, costa, relevo, vegetação, fauna e
 * construções; no mapa global provisório a vila fica 500 m ao
 * norte da ilha de origem. Navegando/nadando para o mar aberto,
 * a ilha de destino é pré-montada em segundo plano, deslocada
 * além da névoa, em fatias por quadro; cruzar o meio do caminho
 * só rebasa as coordenadas (jogador e destino mudam juntos,
 * sem fade, sem recarregar) e a ilha antiga é apagada atrás.
 * Voltar é o mesmo gesto para o sul, a partir do porto da vila.
 */

import { creativeSaveKeys, readCreativeMode } from './creative';

export type IslandId = 'origem' | 'vila';

export interface CoastControl {
  angle: number;
  radius: number;
  sandiness: number;
}

export interface IslandProfile {
  id: IslandId;
  label: string;
  seed: number;
  /** Centro no mapa global provisório (m). */
  center: { x: number; z: number };
  spawn: { x: number; z: number };
  trees: number;
  rocks: number;
  coastalRocks: number;
  grassTufts: number;
  groundCover: number;
  decorativeFlowers: number;
  /** Espécies de árvore da ilha (leitura visual distinta). */
  treeKind: 'mata' | 'pinheiro-palmeira';
  resourceCounts: Record<string, number>;
  faunaCounts: Record<string, number>;
  coast: CoastControl[];
}

/**
 * Modo criativo (Camada 6 · v3): lido uma vez na abertura e
 * trocado pelo menu com recarregamento. As chaves abaixo já
 * nascem no namespace do modo vigente — save criativo e save
 * normal nunca se encontram.
 */
export const CREATIVE_MODE = readCreativeMode();
const SAVE_KEYS = creativeSaveKeys(CREATIVE_MODE);
export const ACTIVE_ISLAND_KEY = SAVE_KEYS.activeIsland;
export const SHARED_SAVE_KEY = SAVE_KEYS.shared;
export const ISLAND_SAVE_KEYS: Record<IslandId, string> = SAVE_KEYS.islands;
export const LEGACY_SAVE_KEYS: readonly string[] = SAVE_KEYS.legacy;

/** Distância entre os centros no mapa global provisório. */
export const ISLAND_SEPARATION = 500;
/** Meio do caminho: cruzar navegando troca a ilha carregada. */
export const CROSSING_Z = ISLAND_SEPARATION / 2;
/** Meia-largura do canal entre as ilhas onde a travessia vale. */
export const CROSSING_ROUTE_HALF_WIDTH = 75;
/**
 * Teto da corrente do mar aberto (m/s). Fica abaixo do nado
 * normal já cansado (2,6 × 0,78 ≈ 2,0 m/s): a corrente dificulta,
 * mas nunca iguala o nado — sem ponto de equilíbrio onde o
 * jogador fica preso sem se mover (defeito da v14).
 */
export const SEA_CURRENT_MAX_SPEED = 1.7;
/** Corrente contrária no canal entre as ilhas (m/s). */
export const SEA_ROUTE_CURRENT_SPEED = 0.85;
/** Raio onde o mar aberto acaba fora da rota (como o barco). */
export const SEA_LIMIT_RADIUS = 305;

function smoothstepWorld(edge0: number, edge1: number, value: number): number {
  const t = Math.max(0, Math.min(1, (value - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

/**
 * Corrente do mar aberto em (x,z) da ilha carregada (v15).
 *
 * No canal entre as ilhas ela é contrária moderada até o meio do
 * caminho — nadar cruza, só demora mais e cansa; passado o meio,
 * a mesma corrente passa a empurrar para a ilha de destino.
 * Fora do canal, empurra de volta para a ilha, com teto abaixo
 * do nado cansado: sempre dá para avançar, voltar ou contornar,
 * nunca existe o ponto em que corrente e nado se anulam.
 * `route` (0–1) diz quanto o ponto está no canal da travessia.
 */
export function seaCurrentAt(
  id: IslandId, x: number, z: number,
): { x: number; z: number; route: number } {
  // Rumo da outra ilha no eixo Z local: origem → norte (−Z),
  // vila → sul (+Z). `along` cresce rumo à outra ilha.
  const travel = id === 'origem' ? -1 : 1;
  const along = travel * z;
  const lateral = 1 - smoothstepWorld(55, 95, Math.abs(x));
  const ahead = smoothstepWorld(0, 70, along);
  const route = lateral * ahead;
  // Canal: contrária mar adentro, com um empurrãozinho lateral
  // para o meio do canal — quem deriva para a borda volta.
  const offshore = smoothstepWorld(95, 165, along);
  const routeVec = {
    x: -Math.sign(x) * 0.18 * offshore * lateral,
    z: -travel * SEA_ROUTE_CURRENT_SPEED * offshore,
  };
  // Fora da rota: de volta para a ilha, crescendo com a distância
  // e parando no teto abaixo do nado cansado.
  const dist = Math.hypot(x, z);
  let backVec = { x: 0, z: 0 };
  if (dist > 135) {
    const push = Math.min(SEA_CURRENT_MAX_SPEED, (dist - 135) * 0.035);
    backVec = { x: -(x / dist) * push, z: -(z / dist) * push };
  }
  return {
    x: routeVec.x * route + backVec.x * (1 - route),
    z: routeVec.z * route + backVec.z * (1 - route),
    route,
  };
}

const ORIGIN_COAST: CoastControl[] = [
  { angle: -180, radius: 62, sandiness: 0.75 },
  { angle: -150, radius: 82, sandiness: 0.25 },
  { angle: -120, radius: 86, sandiness: 0.45 },
  { angle: -90, radius: 78, sandiness: 0.8 },
  { angle: -60, radius: 90, sandiness: 0.05 },
  { angle: -30, radius: 84, sandiness: 0.15 },
  { angle: 0, radius: 72, sandiness: 0.55 },
  { angle: 30, radius: 66, sandiness: 0.95 },
  { angle: 60, radius: 76, sandiness: 1 },
  { angle: 90, radius: 74, sandiness: 1 },
  { angle: 120, radius: 82, sandiness: 0.35 },
  { angle: 150, radius: 76, sandiness: 0.1 },
];

/**
 * Vila: mesmo tamanho (raio 95 m, costa 62–90 m), forma diferente —
 * baía larga e arenosa ao sul para o porto, lóbulo alto a leste,
 * enseada rochosa a noroeste e ponta longa ao norte.
 */
const VILLAGE_COAST: CoastControl[] = [
  { angle: -180, radius: 76, sandiness: 0.2 },
  { angle: -150, radius: 64, sandiness: 0.1 },
  { angle: -120, radius: 72, sandiness: 0.35 },
  { angle: -90, radius: 88, sandiness: 0.55 },
  { angle: -60, radius: 80, sandiness: 0.3 },
  { angle: -30, radius: 68, sandiness: 0.45 },
  { angle: 0, radius: 86, sandiness: 0.25 },
  { angle: 30, radius: 78, sandiness: 0.6 },
  { angle: 60, radius: 84, sandiness: 0.9 },
  { angle: 90, radius: 82, sandiness: 0.95 },
  { angle: 120, radius: 74, sandiness: 0.85 },
  { angle: 150, radius: 66, sandiness: 0.5 },
];

export const ISLAND_PROFILES: Record<IslandId, IslandProfile> = {
  origem: {
    id: 'origem',
    label: 'Ilha do naufrágio',
    seed: 20261223,
    center: { x: 0, z: 0 },
    spawn: { x: 4, z: 68 },
    trees: 152,
    rocks: 83,
    coastalRocks: 264,
    grassTufts: 740,
    groundCover: 846,
    decorativeFlowers: 120,
    treeKind: 'mata',
    resourceCounts: {
      galho: 19, pedra: 18, fibra: 20, fruta: 16, concha: 17,
      fruta_dourada: 8, erva: 12, bambu: 6, flor: 9, galho_seco: 14,
    },
    faunaCounts: {
      caranguejo: 5, gaivota: 4, tartaruga: 2, porco: 5, peixe: 6,
      lagarto: 2, cabra: 3, garca: 2, borboleta: 2,
      onca: 1, javali: 2,
      // Selvagens novos (v14); doméstico só mora na vila.
      cobra: 2, macaco: 3, boi: 2,
      cachorro: 0, gato: 0, papagaio: 0,
    },
    coast: ORIGIN_COAST,
  },
  vila: {
    id: 'vila',
    label: 'Ilha da vila',
    seed: 20261226,
    center: { x: 0, z: -ISLAND_SEPARATION },
    // Nascimento em terra firme na vila (quem chega vem de barco
    // pelo porto ao sul; o spawn é só o ponto de referência).
    spawn: { x: 0, z: 58 },
    // Menos árvores, de espécies diferentes (pinheiro e palmeira).
    trees: 68,
    rocks: 46,
    coastalRocks: 72,
    grassTufts: 520,
    groundCover: 560,
    decorativeFlowers: 150,
    treeKind: 'pinheiro-palmeira',
    resourceCounts: {
      galho: 11, pedra: 12, fibra: 14, fruta: 12, concha: 13,
      fruta_dourada: 4, erva: 9, bambu: 4, flor: 12, galho_seco: 9,
    },
    // Menos bichos: vila habitada, fauna só nas bordas.
    faunaCounts: {
      caranguejo: 3, gaivota: 3, tartaruga: 1, porco: 2, peixe: 4,
      lagarto: 1, cabra: 2, garca: 1, borboleta: 2,
      // Vila habitada: onça não mora aqui; javali só na borda.
      onca: 0, javali: 1,
      // Domésticos da vila + selvagens nas bordas (v14).
      // v24 (Thiago): menos cachorro/gato, todos com dono;
      // gado com dono 1→vários (Rui) e 1→1 (Otto).
      cachorro: 2, gato: 1, papagaio: 2,
      cobra: 1, macaco: 2, boi: 3,
    },
    coast: VILLAGE_COAST,
  },
};

export function isIslandId(value: unknown): value is IslandId {
  return value === 'origem' || value === 'vila';
}

/**
 * Ilha ativa: começa na guardada e muda no rebasing da
 * travessia contínua (v16), sem recarregar a página. Durante a
 * pré-montagem da ilha de destino, cada fatia de construção roda
 * com o perfil dela e devolve o perfil vigente ao terminar —
 * a ilha onde o jogador está nunca sente a troca.
 */
function readActiveIsland(): IslandId {
  try {
    if (typeof window === 'undefined') return 'origem';
    const saved = window.localStorage.getItem(ACTIVE_ISLAND_KEY);
    return isIslandId(saved) ? saved : 'origem';
  } catch {
    return 'origem';
  }
}

export let ACTIVE_ISLAND: IslandId = readActiveIsland();
export let ACTIVE_PROFILE: IslandProfile = ISLAND_PROFILES[ACTIVE_ISLAND];

/** Troca a ilha vigente (rebasing da travessia, v16). */
export function setActiveIsland(id: IslandId): void {
  ACTIVE_ISLAND = id;
  ACTIVE_PROFILE = ISLAND_PROFILES[id];
}

/**
 * Roda uma fatia de construção com o perfil de `id` vigente e
 * restaura o anterior ao sair — é assim que a ilha de destino
 * nasce em segundo plano sem perturbar a ilha atual (v16).
 */
export function withIsland<T>(id: IslandId, fn: () => T): T {
  const previous = ACTIVE_ISLAND;
  if (previous === id) return fn();
  setActiveIsland(id);
  try {
    return fn();
  } finally {
    setActiveIsland(previous);
  }
}

/**
 * Deslocamento do centro de `destination` no referencial da
 * ilha `from` (v16): a vila pré-montada fica 500 m ao norte de
 * quem sai da origem; a origem, 500 m ao sul de quem volta.
 */
export function destinationOffsetZ(from: IslandId, destination: IslandId): number {
  return ISLAND_PROFILES[destination].center.z
    - ISLAND_PROFILES[from].center.z;
}

/**
 * Pré-montagem deve começar? Mar aberto no canal da travessia,
 * já longe da costa — tempo de sobra para montar em fatias
 * antes do meio do caminho, a remo, vela, motor ou nado (v16).
 */
export function shouldPreloadDestination(
  id: IslandId, x: number, z: number,
): boolean {
  const along = (id === 'origem' ? -1 : 1) * z;
  return along > 92 && Math.abs(x) <= CROSSING_ROUTE_HALF_WIDTH + 20;
}

export function otherIsland(id: IslandId): IslandId {
  return id === 'origem' ? 'vila' : 'origem';
}

/** Posição no mapa global a partir da posição local da ilha. */
export function globalPosition(
  id: IslandId, x: number, z: number,
): { x: number; z: number } {
  const center = ISLAND_PROFILES[id].center;
  return { x: center.x + x, z: center.z + z };
}

/**
 * Travessia: embarcado ou a nado (v15), cruzar o meio do caminho
 * entre as ilhas troca a ilha carregada. Da origem é para o norte
 * (z local ≤ −250); da vila, de volta para o sul (z local ≥ +250).
 * Fora do rumo da outra ilha não há travessia — o mar aberto tem
 * corrente de volta, sem travar quem nada (seaCurrentAt).
 */
export function crossingDestination(
  id: IslandId, x: number, z: number,
): IslandId | null {
  void x;
  if (id === 'origem' && z <= -CROSSING_Z) return 'vila';
  if (id === 'vila' && z >= CROSSING_Z) return 'origem';
  return null;
}

/**
 * Ponto de chegada na ilha de destino: do lado de quem vem, já
 * além do meio do caminho (sem disparar a volta na hora) e a
 * perder de vista da costa — a ilha nova emerge da névoa conforme
 * o barco avança. O x da travessia é preservado com folga.
 */
export function arrivalPoint(
  destination: IslandId, crossingX: number,
): { x: number; z: number; rot: number } {
  const x = Math.max(-60, Math.min(60, crossingX));
  return destination === 'vila'
    // Chega ao sul da vila, rumo ao porto (norte, −Z).
    ? { x, z: CROSSING_Z - 8, rot: Math.PI }
    // Volta ao norte da origem, rumo à ilha (sul, +Z).
    : { x, z: -CROSSING_Z + 8, rot: 0 };
}

/** Campos do save que viajam com o jogador entre as ilhas. */
export const SHARED_SAVE_FIELDS = [
  'creative',
  'inventory', 'crafted', 'looseParts', 'discoveries', 'equippedId',
  'shellEquipped', 'hotbar', 'hotbarIndex',
  'bookTaken', 'pagesTaken', 'bookPage',
  'skewerMeat', 'gameHours', 'day', 'season', 'dayInSeason',
  'graphics', 'notebook', 'projects', 'completedSelections',
  'craftMode', 'craftTarget', 'voyage', 'survival', 'player',
  // Camada 7 · v12: quem o jogador conhece pelo nome viaja com ele.
  'knownNpcs',
] as const;

/** Campos do save que são alteração da ilha e ficam nela. */
export const ISLAND_SAVE_FIELDS = [
  'layoutVersion', 'collected', 'sources', 'wreck', 'wreckComponents',
  'cabinComponents', 'cabinCollapse', 'displaced', 'placed',
  'trees', 'rocks', 'layer4', 'layer5', 'fire',
  // Camada 7: tanque dos navios fica na ilha onde o casco está
  // (v3: pilotado para a outra ilha, o tanque viaja com ele).
  'layer7',
  // Camada 7 · v10: moradores da vila ficam na ilha deles.
  'npcs',
] as const;

/**
 * Separa o save inteiro em jogador (viaja) × ilha (fica). O barco
 * embarcado é retirado das estruturas da ilha de partida por quem
 * chama (ele viaja com o jogador e nasce na chegada).
 */
export function partitionSave(
  data: Record<string, unknown>,
): { shared: Record<string, unknown>; island: Record<string, unknown> } {
  const shared: Record<string, unknown> = {};
  const island: Record<string, unknown> = {};
  for (const field of SHARED_SAVE_FIELDS) {
    if (field in data) shared[field] = data[field];
  }
  for (const field of ISLAND_SAVE_FIELDS) {
    if (field in data) island[field] = data[field];
  }
  return { shared, island };
}

/** Junta jogador + ilha de volta no save inteiro que o jogo lê. */
export function mergeSave(
  shared: Record<string, unknown> | null,
  island: Record<string, unknown> | null,
): Record<string, unknown> | null {
  if (!shared && !island) return null;
  return { ...(shared ?? {}), ...(island ?? {}) };
}

/** Vila (v14): base habitada para futuras melhorias. */
export const VILLAGE_CENTER = { x: 0, z: 34 } as const;
export const VILLAGE_PORT = {
  x: 0, z: 88, deckY: 0.78, halfWidth: 2.6, landZ: 62, seaZ: 99,
} as const;
export interface VillageHouse {
  x: number; z: number; rot: number; scale: number; palette: number;
}
export const VILLAGE_HOUSES: VillageHouse[] = [
  { x: -16, z: 22, rot: 0.55, scale: 1.05, palette: 0 },
  { x: -23, z: 37, rot: 1.25, scale: 0.95, palette: 1 },
  { x: -15, z: 51, rot: 0.2, scale: 1.12, palette: 2 },
  { x: 16, z: 20, rot: -0.55, scale: 1.0, palette: 3 },
  { x: 24, z: 36, rot: -1.15, scale: 1.08, palette: 1 },
  { x: 15, z: 51, rot: -0.2, scale: 0.92, palette: 0 },
  { x: -7, z: 11, rot: 0.12, scale: 0.9, palette: 3 },
  { x: 8, z: 10, rot: -0.14, scale: 1.02, palette: 2 },
  { x: -29, z: 17, rot: 0.9, scale: 0.88, palette: 2 },
  { x: 29, z: 17, rot: -0.9, scale: 0.94, palette: 0 },
];

/** Ponto dentro de casa/porto/caminho principal da vila? */
export function insideVillageBuiltArea(x: number, z: number): boolean {
  if (Math.abs(x - VILLAGE_PORT.x) < 4.2
    && z > VILLAGE_PORT.landZ - 4 && z < VILLAGE_PORT.seaZ + 2) return true;
  if (Math.hypot(x - VILLAGE_CENTER.x, z - VILLAGE_CENTER.z) < 7) return true;
  return VILLAGE_HOUSES.some((house) => Math.hypot(x - house.x, z - house.z)
    < 5.2 * house.scale);
}

/** Colisor circular da vila (lógica pura, sem Three). */
export interface VillageCollider {
  x: number;
  z: number;
  radius: number;
  topY?: number;
  animalOnly?: boolean;
}

/** Ponto local da casa (antes da escala) para o mundo. */
export function villageHouseLocalToWorld(
  house: VillageHouse, lx: number, lz: number,
): { x: number; z: number } {
  const cos = Math.cos(house.rot);
  const sin = Math.sin(house.rot);
  return {
    x: house.x + (lx * cos + lz * sin) * house.scale,
    z: house.z + (-lx * sin + lz * cos) * house.scale,
  };
}

/**
 * Colisores de uma casa da vila (Camada 6 · v2): paredes,
 * mobília e postes da varanda sólidos para todos; o vão da
 * porta é livre para o jogador e fechado só para bicho
 * (animalOnly) — fugindo, ele contorna a casa, não entra nem
 * atravessa. A horta ao lado também é só-de-bicho.
 */
export function villageHouseColliders(
  house: VillageHouse, floorY: number,
): VillageCollider[] {
  const s = house.scale;
  const out: VillageCollider[] = [];
  const push = (
    lx: number, lz: number, radius: number, top: number,
    animalOnly = false,
  ): void => {
    const p = villageHouseLocalToWorld(house, lx, lz);
    out.push({
      x: p.x, z: p.z, radius: radius * s,
      topY: floorY + top * s,
      ...(animalOnly ? { animalOnly: true } : {}),
    });
  };
  // Paredes (fundo, laterais e frente fora da porta/janelas).
  for (let lx = -2.4; lx <= 2.41; lx += 0.8) push(lx, -2.18, 0.42, 2.75);
  for (let lz = -1.8; lz <= 1.81; lz += 0.9) {
    push(-2.58, lz, 0.42, 2.75);
    push(2.58, lz, 0.42, 2.75);
  }
  for (const lx of [-2.3, -1.55, 1.55, 2.3]) push(lx, 2.18, 0.42, 2.75);
  // Vão da porta: jogador passa, bicho não.
  for (const lx of [-0.78, 0, 0.78]) push(lx, 2.18, 0.5, 2.35, true);
  // Postes da varanda.
  for (const lx of [-2.05, 2.05]) push(lx, 3.35, 0.2, 2.6);
  // Mobília: mesa, cama e caixote sólidos.
  push(-1.35, -1.1, 0.78, 0.95);
  push(1.65, -0.75, 0.85, 0.7);
  push(1.85, 1.35, 0.55, 1.0);
  // Horta cercada ao lado: bicho contorna, jogador atravessa.
  for (const lx of [-5.25, -4.3, -3.35]) {
    for (const lz of [-0.25, 0.6, 1.45]) push(lx, lz, 0.62, 0.85, true);
  }
  return out;
}

/**
 * Porto fechado para bicho (Camada 6 · v2): o convés/rampa é
 * construção — terrestre não anda por baixo nem por cima do
 * píer atravessando postes e caixas. Jogador usa normalmente.
 */
export function villagePortAnimalColliders(): VillageCollider[] {
  const out: VillageCollider[] = [];
  for (let z = VILLAGE_PORT.landZ - 2; z <= VILLAGE_PORT.seaZ + 1; z += 1.55) {
    out.push({
      x: VILLAGE_PORT.x, z, radius: 1.55,
      topY: VILLAGE_PORT.deckY + 1.25, animalOnly: true,
    });
  }
  return out;
}
