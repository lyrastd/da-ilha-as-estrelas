/**
 * Editor de mundo arrastar e soltar (Camada 7 · v29, desenho
 * aprovado pelo Thiago) — lógica pura, sem Three e sem DOM.
 *
 * O editor mostra a vila e as duas ilhas, deixa arrastar casas,
 * calçadas e os demais itens existentes, adicionar itens de um
 * catálogo amplo (barracos, ruínas, vila/cidade, natureza,
 * embarcações…), duplicar, girar, redimensionar e excluir — e
 * lista/exporta SOMENTE as informações modificadas (delta).
 * Nada daqui é aplicado no jogo: o delta só entra quando o
 * Thiago colar o JSON no chat e mandar aplicar.
 *
 * Identidade estável: item colocado à mão guarda o id que já
 * tem no jogo (vila:casa:3, vila:banca:1…); item procedural
 * guarda ilha + tipo + índice do sorteio determinístico
 * (origem:procedural:arvore:17), o mesmo índice que o save já
 * usa para árvore derrubada/pedra coletada. Item novo nasce
 * com id novo-<área>-<n>, único dentro do delta.
 *
 * Item com função (casa com morador/dono, poço, banca da rota,
 * calçada/praça, porto/navio, naufrágio/cabana/caverna do
 * livro, árvore/pedra-fonte) carrega o aviso da ligação que a
 * mudança quebra — mover a casa tem que levar porta, rotina e
 * pets do dono junto, ou o delta avisa que não levou.
 */

import {
  ISLAND_PROFILES, VILLAGE_CENTER, VILLAGE_HOUSES, VILLAGE_PORT,
  type IslandId,
} from './world';
import { NPC_DEFINITIONS, NPC_WAYPOINTS } from './npc-logic';

export type WorldEditorArea = IslandId;
export type WorldEditorOrigin = 'existente' | 'procedural' | 'novo';

export interface WorldEditorPose {
  x: number;
  z: number;
  /** Giro em radianos (atan2(x,z), como o resto do jogo). */
  rot: number;
  /** Escala uniforme sobre o tamanho de catálogo/existente. */
  scale: number;
}

export interface WorldEditorItem extends WorldEditorPose {
  id: string;
  area: WorldEditorArea;
  type: string;
  origin: WorldEditorOrigin;
  /** Comprimento próprio (calçada/píer): metros antes da escala. */
  length?: number;
  /** Largura própria (calçada/praça): metros antes da escala. */
  width?: number;
  /** Aviso da ligação funcional, quando o item tem função. */
  link?: string;
}

export interface WorldEditorCatalogItem {
  type: string;
  label: string;
  category: string;
  /** Pegada no chão (largura × profundidade, m) na escala 1. */
  footprint: readonly [number, number];
  /** Altura visual aproximada (m) na escala 1. */
  height: number;
  /** Forma do volume simples desenhado no editor. */
  shape: string;
  /** Assenta na água (nível 0) em vez do fundo/terreno. */
  water?: boolean;
  /** Deslocamento da base sobre o chão (calçada, praça, píer). */
  baseOffset?: number;
  /** Ligação que um item novo deste tipo exigiria ao aplicar. */
  link?: string;
}

const cat = (
  type: string, label: string, category: string,
  footprint: readonly [number, number], height: number,
  shape: string, extra: Partial<WorldEditorCatalogItem> = {},
): WorldEditorCatalogItem => ({
  type, label, category, footprint, height, shape, ...extra,
});

/**
 * Catálogo adicional do editor: barracos de madeira, ruínas,
 * itens de vila/cidade/ilhas, árvores, plantas, embarcações e
 * outros. É catálogo de edição — item daqui só vira item do
 * jogo quando o delta for aplicado depois de colado.
 */
export const WORLD_EDITOR_CATALOG: WorldEditorCatalogItem[] = [
  // Casas, barracos e construções
  cat('casa-vila', 'Casa da vila (cômodos)', 'Casas e barracos', [7.6, 6.2], 5.2, 'casa',
    { link: 'Casa nova precisa de morador/dono, porta, rotina e mobília definidos ao aplicar.' }),
  cat('casa-cidade', 'Casa de cidade (sobrado)', 'Casas e barracos', [7, 7], 8.5, 'sobrado',
    { link: 'Sobrado novo precisa de interior, morador/dono e rotina definidos ao aplicar.' }),
  cat('barraco-madeira', 'Barraco de madeira', 'Casas e barracos', [4.2, 3.4], 3.1, 'barraco'),
  cat('cabana', 'Cabana', 'Casas e barracos', [4.4, 3.6], 3.4, 'barraco'),
  cat('celeiro', 'Celeiro', 'Casas e barracos', [8, 6], 6, 'celeiro'),
  cat('tenda', 'Tenda', 'Casas e barracos', [3.2, 3.2], 2.4, 'tenda'),
  cat('torre-vigia', 'Torre de vigia', 'Casas e barracos', [3, 3], 7.5, 'torre'),
  cat('moinho', 'Moinho', 'Casas e barracos', [5, 5], 9, 'moinho'),
  // Vila e cidade
  cat('calcada', 'Calçada / caminho', 'Vila e cidade', [2.2, 6], 0.12, 'calcada',
    { baseOffset: 0.09, link: 'Calçada faz parte da rota dos moradores e do apoio dos pés; redesenhar pede conferir a rota.' }),
  cat('praca', 'Praça', 'Vila e cidade', [14.4, 14.4], 0.14, 'praca',
    { baseOffset: 0.12, link: 'A praça concentra poço, bancas e rota dos moradores; mover pede levar o conjunto.' }),
  cat('poco', 'Poço', 'Vila e cidade', [2.4, 2.4], 3.2, 'poco',
    { link: 'O poço é ponto da rotina dos moradores (pegar água).' }),
  cat('banca-feira', 'Banca de feira', 'Vila e cidade', [3.4, 2.1], 2.6, 'banca',
    { link: 'Banca é ponto da rotina/comércio dos moradores.' }),
  cat('poste-lampiao', 'Poste de lampião', 'Vila e cidade', [0.5, 0.5], 3.6, 'poste'),
  cat('cerca', 'Cerca', 'Vila e cidade', [4, 0.3], 1.1, 'cerca'),
  cat('portao', 'Portão', 'Vila e cidade', [2.4, 0.4], 2.2, 'portao'),
  cat('horta', 'Horta', 'Vila e cidade', [2.8, 2.1], 0.5, 'horta'),
  cat('caixa', 'Caixa', 'Vila e cidade', [1.05, 1.05], 1.05, 'caixa'),
  cat('barril', 'Barril', 'Vila e cidade', [0.95, 0.95], 1.05, 'barril'),
  cat('placa', 'Placa', 'Vila e cidade', [2.1, 0.4], 2.7, 'placa'),
  cat('banco', 'Banco', 'Vila e cidade', [1.9, 0.6], 0.9, 'banco'),
  cat('mesa-externa', 'Mesa externa', 'Vila e cidade', [1.8, 1.1], 0.95, 'mesa'),
  cat('fogueira', 'Fogueira', 'Vila e cidade', [1.5, 1.5], 0.7, 'fogueira'),
  cat('pier', 'Píer / ponte de madeira', 'Vila e cidade', [5.2, 12], 1, 'pier',
    { baseOffset: 0.78, link: 'Píer é apoio, colisão e caminho de embarque; mover pede conferir vagas e rampa.' }),
  cat('porto', 'Porto (conjunto)', 'Vila e cidade', [12, 30], 2, 'pier',
    { baseOffset: 0.78, link: 'Porto novo precisa de vagas, rampa, apoio e rota definidos ao aplicar.' }),
  // Ruínas
  cat('ruina-parede', 'Ruína: parede', 'Ruínas', [5, 0.7], 2.6, 'ruina-parede'),
  cat('ruina-arco', 'Ruína: arco', 'Ruínas', [4.4, 0.8], 4.2, 'ruina-arco'),
  cat('ruina-torre', 'Ruína: torre', 'Ruínas', [4, 4], 6.5, 'ruina-torre'),
  cat('coluna-quebrada', 'Coluna quebrada', 'Ruínas', [0.9, 0.9], 2.2, 'coluna'),
  cat('ruina-casa', 'Ruína: casa caída', 'Ruínas', [6, 5], 2.8, 'ruina-casa'),
  cat('naufragio', 'Naufrágio', 'Ruínas', [4, 11], 7.6, 'naufragio',
    { link: 'Naufrágio guarda componentes desmontáveis e pode guardar o livro/página.' }),
  cat('caverna', 'Boca de caverna', 'Ruínas', [7.4, 4], 5.2, 'caverna',
    { link: 'A caverna pode guardar o livro/página e é ponto de exploração.' }),
  // Natureza
  cat('arvore-mata', 'Árvore da mata', 'Natureza', [3.4, 3.4], 5.4, 'arvore',
    { link: 'Árvore é fonte (galho/corte/toco) e colisor; o índice dela entra no save.' }),
  cat('pinheiro', 'Pinheiro', 'Natureza', [2.8, 2.8], 5.4, 'pinheiro',
    { link: 'Árvore é fonte (galho/corte/toco) e colisor; o índice dela entra no save.' }),
  cat('palmeira', 'Palmeira', 'Natureza', [3.2, 3.2], 5.2, 'palmeira',
    { link: 'Árvore é fonte (galho/corte/toco) e colisor; o índice dela entra no save.' }),
  cat('arbusto', 'Arbusto', 'Natureza', [1.6, 1.6], 1.3, 'arbusto'),
  cat('planta-flor', 'Planta com flor', 'Natureza', [1.1, 1.1], 0.9, 'planta'),
  cat('bambu', 'Moita de bambu', 'Natureza', [1.6, 1.6], 3.4, 'bambu'),
  cat('tufo-grama', 'Tufo de grama', 'Natureza', [1.2, 1.2], 0.8, 'tufo'),
  cat('pedra', 'Pedra do cenário', 'Natureza', [1.7, 1.7], 1.3, 'pedra',
    { link: 'Pedra é fonte coletável e plataforma/colisor conforme o tamanho; o índice entra no save.' }),
  cat('pedra-grande', 'Matacão', 'Natureza', [3.4, 3.4], 2.6, 'pedra',
    { link: 'Pedra é fonte coletável e plataforma/colisor conforme o tamanho; o índice entra no save.' }),
  cat('tronco-caido', 'Tronco caído', 'Natureza', [3.6, 0.8], 0.8, 'tronco'),
  // Embarcações
  cat('canoa', 'Canoa', 'Embarcações', [1.1, 4.6], 0.8, 'canoa', { water: true }),
  cat('barco-remo', 'Barco a remo', 'Embarcações', [1.9, 5.2], 1.2, 'barco', { water: true }),
  cat('jangada', 'Jangada', 'Embarcações', [3.2, 5.4], 1.6, 'jangada', { water: true }),
  cat('barco-motor', 'Barco a motor', 'Embarcações', [2.6, 7.4], 2.2, 'barco-motor',
    { water: true, link: 'Embarcação nova precisa de vaga, tanque/combustível e save próprios ao aplicar.' }),
  cat('navio', 'Navio importado', 'Embarcações', [6.5, 19], 11, 'navio',
    { water: true, link: 'Navio precisa de vaga no porto, tanque roubável, convés e save próprios ao aplicar.' }),
  // Ilha e praia
  cat('abrigo', 'Abrigo primitivo', 'Ilha e praia', [3.4, 3], 2.2, 'barraco'),
  cat('mesa-trabalho', 'Mesa de trabalho', 'Ilha e praia', [1.9, 1.1], 1, 'mesa',
    { link: 'Mesa de trabalho é estação de construção com progresso próprio.' }),
  cat('aparato', 'Aparato evolutivo', 'Ilha e praia', [4.5, 4.5], 5, 'torre',
    { link: 'O aparato é sistema próprio (elevação/roldana/cobertura e experimento).' }),
  cat('estaca-placa', 'Estaca com placa', 'Ilha e praia', [1.2, 0.3], 1.6, 'placa'),
];

export function worldEditorCatalogItem(
  type: string,
): WorldEditorCatalogItem {
  return WORLD_EDITOR_CATALOG.find((item) => item.type === type)
    ?? WORLD_EDITOR_CATALOG[0];
}

export function worldEditorCategories(): string[] {
  return [...new Set(WORLD_EDITOR_CATALOG.map((item) => item.category))];
}

/** Id estável de item procedural: ilha + tipo + índice do sorteio. */
export function worldEditorProceduralId(
  area: WorldEditorArea, kind: 'arvore' | 'pedra', index: number,
): string {
  return `${area}:procedural:${kind}:${index}`;
}

const round = (v: number, places = 3): number => {
  const f = 10 ** places;
  return Math.round(v * f) / f;
};

export function worldEditorPose(item: WorldEditorPose): WorldEditorPose {
  return {
    x: round(item.x), z: round(item.z),
    rot: round(item.rot, 4), scale: round(item.scale, 4),
  };
}

function samePose(a: WorldEditorPose, b: WorldEditorPose): boolean {
  const pa = worldEditorPose(a);
  const pb = worldEditorPose(b);
  return pa.x === pb.x && pa.z === pb.z
    && pa.rot === pb.rot && pa.scale === pb.scale;
}

/** Dono da casa pelo waypoint de porta (home) do morador. */
function houseOwner(houseIndex: number): string | null {
  const doorId = `porta-${houseIndex}`;
  const doorIndex = NPC_WAYPOINTS.findIndex((wp) => wp.id === doorId);
  if (doorIndex < 0) return null;
  return NPC_DEFINITIONS.find((npc) => npc.home === doorIndex)?.name ?? null;
}

const segment = (
  id: string, type: string,
  x1: number, z1: number, x2: number, z2: number, width: number,
  link?: string,
): WorldEditorItem => ({
  id, area: 'vila', type, origin: 'existente',
  x: (x1 + x2) / 2, z: (z1 + z2) / 2,
  rot: Math.atan2(x2 - x1, z2 - z1),
  scale: 1,
  length: round(Math.hypot(x2 - x1, z2 - z1)),
  width,
  link,
});

/**
 * Itens colocados à mão da vila, com os ids que já têm no jogo
 * (vila:casa:N, vila:banca:N, vila:caixa:N…) e o aviso da
 * ligação de cada um. Calçadas são os trechos desenhados em
 * village.ts (porto→praça, rua leste-oeste, atalhos e o caminho
 * de cada porta até a praça), um item arrastável por trecho.
 */
export function worldEditorVillageItems(): WorldEditorItem[] {
  const items: WorldEditorItem[] = [];
  const routeLink = 'Trecho da rota dos moradores e apoio dos pés (calçada); mover pede conferir a rota.';
  items.push({
    id: 'vila:praca', area: 'vila', type: 'praca', origin: 'existente',
    x: VILLAGE_CENTER.x, z: VILLAGE_CENTER.z, rot: 0, scale: 1,
    link: 'A praça concentra poço, bancas, postes e a rota dos moradores; mover pede levar o conjunto.',
  });
  items.push(segment('vila:calcada:porto-praca', 'calcada',
    0, 76, 0, VILLAGE_CENTER.z, 3.4, routeLink));
  items.push(segment('vila:calcada:rua-leste-oeste', 'calcada',
    -24, 34, 24, 34, 2.6, routeLink));
  items.push(segment('vila:calcada:atalho-oeste', 'calcada',
    -16, 22, -7, 11, 2, routeLink));
  items.push(segment('vila:calcada:atalho-leste', 'calcada',
    16, 20, 8, 10, 2, routeLink));
  VILLAGE_HOUSES.forEach((house, index) => {
    const owner = houseOwner(index);
    items.push({
      id: `vila:casa:${index}`, area: 'vila', type: 'casa-vila',
      origin: 'existente',
      x: house.x, z: house.z, rot: house.rot, scale: house.scale,
      link: owner
        ? `Casa de ${owner}: porta, rotina da noite, mobília, horta e pets/gado do dono precisam acompanhar.`
        : 'Casa sem morador nomeado: mobília, horta, caminho da porta e luz interna precisam acompanhar.',
    });
    // Horta ao lado da sala (planta v27: local -6,0 × 0,6).
    const cos = Math.cos(house.rot);
    const sin = Math.sin(house.rot);
    const mx = -6.0 * house.mirror;
    items.push({
      id: `vila:horta:${index}`, area: 'vila', type: 'horta',
      origin: 'existente',
      x: round(house.x + (mx * cos + 0.6 * sin) * house.scale),
      z: round(house.z + (-mx * sin + 0.6 * cos) * house.scale),
      rot: house.rot, scale: house.scale,
      link: `Horta da casa ${index}; mover separada da casa quebra o quintal dela.`,
    });
    // Caminho da porta até a praça (mesmo trecho de village.ts).
    const doorLocalX = -1.7 * house.mirror;
    const door = {
      x: house.x + (doorLocalX * cos + 5.0 * sin) * house.scale,
      z: house.z + (-doorLocalX * sin + 5.0 * cos) * house.scale,
    };
    items.push(segment(`vila:calcada:casa-${index}`, 'calcada',
      door.x, door.z, VILLAGE_CENTER.x, VILLAGE_CENTER.z, 1.7, routeLink));
  });
  items.push({
    id: 'vila:poco', area: 'vila', type: 'poco', origin: 'existente',
    x: VILLAGE_CENTER.x, z: VILLAGE_CENTER.z, rot: 0, scale: 1,
    link: 'O poço é ponto da rotina dos moradores (pegar água) e peça inflamável própria.',
  });
  const stalls: Array<[number, number, number]> = [
    [-5.5, 29, 0.5], [5.5, 29, -0.5], [-5.5, 40, 2.6], [5.5, 40, -2.6],
  ];
  stalls.forEach(([x, z, rot], index) => {
    items.push({
      id: `vila:banca:${index}`, area: 'vila', type: 'banca-feira',
      origin: 'existente', x, z, rot, scale: 1,
      link: 'Banca é ponto da rotina/comércio dos moradores e peça inflamável própria.',
    });
  });
  const lamps: Array<[number, number]> = [
    [-7, 27], [7, 27], [-7, 42], [7, 42], [0, 58], [0, 70],
  ];
  lamps.forEach(([x, z], index) => {
    items.push({
      id: `vila:poste:${index}`, area: 'vila', type: 'poste-lampiao',
      origin: 'existente', x, z, rot: 0, scale: 1,
    });
  });
  // Píer em trechos inflamáveis (mesmos centros de village.ts).
  for (let center = 65; center <= 97; center += 6.4) {
    const id = `vila:ponte:${Math.round(center)}`;
    items.push({
      id, area: 'vila', type: 'pier', origin: 'existente',
      x: VILLAGE_PORT.x, z: round(center), rot: 0, scale: 1,
      length: 6.4, width: VILLAGE_PORT.halfWidth * 2,
      link: 'Trecho do píer: apoio, colisão, embarque e fogo por trecho; mover pede conferir rampa e vagas.',
    });
  }
  const crates: Array<[number, number]> = [
    [-3.8, 72], [-3.8, 73.3], [-3.7, 72.6],
    [3.9, 74], [4.1, 82], [-4.0, 86],
  ];
  crates.forEach(([x, z], index) => {
    items.push({
      id: `vila:caixa:${index}`, area: 'vila', type: 'caixa',
      origin: 'existente', x, z, rot: round(x * 0.3), scale: 1,
    });
  });
  const barrels: Array<[number, number]> = [
    [4.2, 70], [4.9, 71.2], [-4.3, 90], [4.3, 94],
  ];
  barrels.forEach(([x, z], index) => {
    items.push({
      id: `vila:barril:${index}`, area: 'vila', type: 'barril',
      origin: 'existente', x, z, rot: 0, scale: 1,
    });
  });
  items.push({
    id: 'vila:placa-porto', area: 'vila', type: 'placa',
    origin: 'existente', x: 3.4, z: 66, rot: -0.35, scale: 1,
    link: 'Placa do porto: interagir com ela conta a chegada à vila.',
  });
  // Vagas dos navios importados (VILLAGE_SHIPS em village.ts).
  const berths = [{ x: -8.2, z: 90 }, { x: 8.2, z: 84 }];
  berths.forEach((berth, index) => {
    items.push({
      id: `vila:navio:${index}`, area: 'vila', type: 'navio',
      origin: 'existente', x: berth.x, z: berth.z, rot: 0, scale: 1,
      link: 'Navio pilotável com tanque roubável, convés, sino/luzes e save próprios; mover a vaga pede conferir tanque e embarque.',
    });
  });
  return items;
}

/**
 * Pontos de exploração da ilha de origem (posições sorteadas
 * pela seed, lidas de explorationSpots por quem chama).
 */
export function worldEditorOriginItems(
  spots: Record<'naufragio' | 'cabana' | 'caverna', { x: number; z: number }>,
): WorldEditorItem[] {
  return [
    {
      id: 'origem:naufragio', area: 'origem', type: 'naufragio',
      origin: 'existente',
      x: spots.naufragio.x, z: spots.naufragio.z,
      rot: Math.atan2(spots.naufragio.x, spots.naufragio.z), scale: 1,
      link: 'Naufrágio desmontável por componentes; pode guardar o livro ou uma página.',
    },
    {
      id: 'origem:cabana', area: 'origem', type: 'cabana',
      origin: 'existente',
      x: spots.cabana.x, z: spots.cabana.z,
      rot: Math.atan2(-spots.cabana.x, -spots.cabana.z) + 0.6, scale: 1,
      link: 'Cabana desmontável por componentes; pode guardar o livro ou uma página.',
    },
    {
      id: 'origem:caverna', area: 'origem', type: 'caverna',
      origin: 'existente',
      x: spots.caverna.x, z: spots.caverna.z,
      rot: Math.atan2(-spots.caverna.x, -spots.caverna.z), scale: 1,
      link: 'Boca de caverna: ponto de exploração; pode guardar o livro ou uma página.',
    },
  ];
}

/**
 * Árvores/pedras procedurais com o índice estável do sorteio
 * (o mesmo do save). Quem chama lê os pontos da vegetação
 * gerada de verdade; aqui só vira item editável.
 */
export function worldEditorProceduralItems(
  area: WorldEditorArea,
  trees: ReadonlyArray<{ x: number; z: number; scale: number; rotation: number }>,
  rocks: ReadonlyArray<{ x: number; z: number; scale: number; rotation: number }>,
  treeType: string,
): WorldEditorItem[] {
  const items: WorldEditorItem[] = [];
  trees.forEach((tree, index) => {
    items.push({
      id: worldEditorProceduralId(area, 'arvore', index),
      area, type: treeType, origin: 'procedural',
      x: tree.x, z: tree.z, rot: tree.rotation, scale: tree.scale,
      link: 'Árvore procedural é fonte (galho/corte/toco), colisor e índice do save; mover/excluir vale pelo id estável.',
    });
  });
  rocks.forEach((rock, index) => {
    items.push({
      id: worldEditorProceduralId(area, 'pedra', index),
      area, type: 'pedra', origin: 'procedural',
      x: rock.x, z: rock.z, rot: rock.rotation, scale: rock.scale,
      link: 'Pedra procedural é fonte coletável, plataforma/colisor e índice do save; mover/excluir vale pelo id estável.',
    });
  });
  return items;
}

export interface WorldEditorDeltaEntry {
  id: string;
  tipo: string;
  origem: WorldEditorOrigin;
  de?: WorldEditorPose & { comprimento?: number; largura?: number };
  para?: WorldEditorPose & { comprimento?: number; largura?: number };
  avisoVinculo?: string;
}

export interface WorldEditorAreaDelta {
  ilha: string;
  seed: number;
  modificados: WorldEditorDeltaEntry[];
  adicionados: WorldEditorDeltaEntry[];
  excluidos: WorldEditorDeltaEntry[];
}

export interface WorldEditorDelta {
  editor: 'mundo-arrastar-e-soltar';
  versao: 'Camada 7 · v29';
  observacao: string;
  areas: Partial<Record<WorldEditorArea, WorldEditorAreaDelta>>;
}

function poseWithSize(
  item: WorldEditorItem,
): WorldEditorPose & { comprimento?: number; largura?: number } {
  const pose: WorldEditorPose & { comprimento?: number; largura?: number } =
    worldEditorPose(item);
  if (item.length !== undefined) pose.comprimento = round(item.length);
  if (item.width !== undefined) pose.largura = round(item.width);
  return pose;
}

function entryFor(
  item: WorldEditorItem,
  de: WorldEditorItem | undefined,
  para: WorldEditorItem | undefined,
): WorldEditorDeltaEntry {
  const catalog = worldEditorCatalogItem(item.type);
  const entry: WorldEditorDeltaEntry = {
    id: item.id,
    tipo: item.type,
    origem: item.origin,
  };
  if (de) entry.de = poseWithSize(de);
  if (para) entry.para = poseWithSize(para);
  const aviso = item.link ?? catalog.link;
  if (aviso) entry.avisoVinculo = aviso;
  return entry;
}

/**
 * Delta de uma área: só o que mudou em relação à base.
 * Item existente/procedural movido, girado ou redimensionado
 * entra em modificados (de → para); item novo em adicionados;
 * item da base que sumiu em excluidos. Item intocado não
 * aparece — é a lista curta que o Thiago copia.
 */
export function worldEditorAreaDelta(
  area: WorldEditorArea,
  base: readonly WorldEditorItem[],
  current: readonly WorldEditorItem[],
): WorldEditorAreaDelta {
  const baseById = new Map(base.map((item) => [item.id, item]));
  const currentById = new Map(current.map((item) => [item.id, item]));
  const modificados: WorldEditorDeltaEntry[] = [];
  const adicionados: WorldEditorDeltaEntry[] = [];
  const excluidos: WorldEditorDeltaEntry[] = [];
  for (const item of current) {
    const before = baseById.get(item.id);
    if (!before) {
      adicionados.push(entryFor(item, undefined, item));
    } else if (!samePose(before, item)) {
      modificados.push(entryFor(item, before, item));
    }
  }
  for (const item of base) {
    if (!currentById.has(item.id)) {
      excluidos.push(entryFor(item, item, undefined));
    }
  }
  const byId = (a: WorldEditorDeltaEntry, b: WorldEditorDeltaEntry) =>
    a.id.localeCompare(b.id);
  modificados.sort(byId);
  adicionados.sort(byId);
  excluidos.sort(byId);
  return {
    ilha: ISLAND_PROFILES[area].label,
    seed: ISLAND_PROFILES[area].seed,
    modificados,
    adicionados,
    excluidos,
  };
}

export function worldEditorDeltaIsEmpty(
  delta: WorldEditorAreaDelta,
): boolean {
  return delta.modificados.length === 0
    && delta.adicionados.length === 0
    && delta.excluidos.length === 0;
}

/** JSON exportável: só áreas com modificação, só o delta. */
export function worldEditorExportDelta(
  areas: Partial<Record<WorldEditorArea, WorldEditorAreaDelta>>,
): WorldEditorDelta {
  const kept: WorldEditorDelta['areas'] = {};
  for (const area of ['vila', 'origem'] as const) {
    const delta = areas[area];
    if (delta && !worldEditorDeltaIsEmpty(delta)) kept[area] = delta;
  }
  return {
    editor: 'mundo-arrastar-e-soltar',
    versao: 'Camada 7 · v29',
    observacao: 'Somente as informações modificadas (delta). '
      + 'Nada disto está aplicado no jogo; aplicar só depois de colar no chat.',
    areas: kept,
  };
}

/** Próximo id de item novo, único mesmo após excluir outros. */
export function worldEditorNewId(
  area: WorldEditorArea,
  existing: ReadonlySet<string>,
  counter: number,
): { id: string; counter: number } {
  let n = counter;
  let id = `novo-${area}-${n}`;
  while (existing.has(id)) {
    n++;
    id = `novo-${area}-${n}`;
  }
  return { id, counter: n + 1 };
}

/**
 * Nível onde o item assenta ao soltar: terreno no ponto, com
 * o deslocamento da base do tipo (calçada/praça/píer); item de
 * água flutua no nível 0 quando o terreno está abaixo dele.
 */
export function worldEditorGroundY(
  type: string,
  terrainY: number,
): number {
  const catalog = worldEditorCatalogItem(type);
  if (catalog.water) return Math.max(0, terrainY);
  // Convés do píer/porto: nível do convés do jogo (0,78 m),
  // subindo com o terreno onde ele encosta na praia.
  if (type === 'pier' || type === 'porto') {
    return Math.max(0.78, terrainY + 0.32);
  }
  return terrainY + (catalog.baseOffset ?? 0);
}
