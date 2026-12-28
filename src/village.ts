import * as THREE from 'three';
import type { Clearing } from './density';
import { mergeGeometries } from './geometry';
import { terrainHeight, type CircleCollider } from './island';
import {
  VILLAGE_CENTER, VILLAGE_HOUSES, VILLAGE_HOUSE_PLAN, VILLAGE_PORT,
  villageFurniture, villageHouseColliders, villageHouseRoomAt,
  villagePortAnimalColliders,
  type VillageHouse, type VillageRoom,
} from './world';
import {
  buildFurniturePiece, loadFurnitureModels,
} from './furniture-models';
import { villageHouseDoors } from './building-doors';
import {
  discGrid, discGridHeightAt,
  sidewalkGrid, sidewalkGridHeightAt,
  VILLAGE_BARRELS, VILLAGE_CLEARING_HOUSES, VILLAGE_CRATES,
  VILLAGE_GARDENS, VILLAGE_LAMPS, VILLAGE_SHIP_BERTHS,
  VILLAGE_SIDEWALKS, VILLAGE_STALLS,
  type DiscGrid, type LayoutSegment, type SidewalkGrid,
} from './world-layout';

/**
 * Vila da segunda ilha (Camada 5 · v14): praça, dez casas
 * entráveis, poço, bancas, cercas, hortas e porto de madeira para
 * atracar — base habitada para futuras melhorias (tribo, comércio,
 * plantio), sem NPC ainda. Geometria estática mesclada por
 * material: a vila inteira são poucas chamadas de desenho.
 *
 * Janelas lendo a luz real (v16): vão de verdade na parede com
 * moldura, travessas e vidro. De dia o vidro é escuro/reflete o
 * céu; à noite só acende onde há lampião interno de verdade
 * iluminando o interior ao entrar — casa sem luz fica escura.
 * Poste de lampião da praça segue a mesma regra: só à noite.
 *
 * Fogo melhor (Camada 6 · v10): cada peça inflamável da vila
 * (casa, banca, telhado do poço, trecho da ponte/píer, caixa,
 * barril) é um grupo próprio, mesmo mesclado por material por
 * dentro — consumida pelo fogo, a peça some de verdade (grupo,
 * colisor, plataforma e luz interna), restando cinza e fumaça
 * do sistema de incêndio. Pedra, caminho, praça, horta e os
 * postes na água ficam: não são madeira seca fora d'água.
 *
 * Casas maiores com cômodos (Camada 7 · v27, desenho do
 * Thiago antes do editor da vila): a casca cresceu para
 * 7,6×6,2 m com sala, cozinha, quarto e banheiro em anel,
 * vãos de porta entre eles e folha aberta em cada vão. A
 * casa nasce sem mobília embutida — cada peça é um modelo
 * individual do Furniture Kit de Kenney (CC0), posto um a
 * um no cômodo pela planta de world.ts, dentro do grupo da
 * casa (queimou, some junto). Colisor e apoio leem a mesma
 * planta, então a mobília sólida é a mobília desenhada.
 */

const MATS = {
  wallA: new THREE.MeshStandardMaterial({ color: 0xe8dcc2, flatShading: true, roughness: 1 }),
  wallB: new THREE.MeshStandardMaterial({ color: 0xd9b98c, flatShading: true, roughness: 1 }),
  wallC: new THREE.MeshStandardMaterial({ color: 0xc7d2c0, flatShading: true, roughness: 1 }),
  wallD: new THREE.MeshStandardMaterial({ color: 0xe2c4a8, flatShading: true, roughness: 1 }),
  // Divisória dos cômodos (v27): reboco claro por dentro.
  wallInner: new THREE.MeshStandardMaterial({ color: 0xf0e6d2, flatShading: true, roughness: 1 }),
  roofA: new THREE.MeshStandardMaterial({ color: 0x9a4a32, flatShading: true, roughness: 1 }),
  roofB: new THREE.MeshStandardMaterial({ color: 0x6e5638, flatShading: true, roughness: 1 }),
  roofC: new THREE.MeshStandardMaterial({ color: 0x4f6e5a, flatShading: true, roughness: 1 }),
  wood: new THREE.MeshStandardMaterial({ color: 0x8a6238, flatShading: true, roughness: 1 }),
  woodDark: new THREE.MeshStandardMaterial({ color: 0x654626, flatShading: true, roughness: 1 }),
  woodPale: new THREE.MeshStandardMaterial({ color: 0xb08a58, flatShading: true, roughness: 1 }),
  stone: new THREE.MeshStandardMaterial({ color: 0x8d8578, flatShading: true, roughness: 1 }),
  path: new THREE.MeshStandardMaterial({ color: 0xcbb489, flatShading: true, roughness: 1 }),
  plaza: new THREE.MeshStandardMaterial({ color: 0xbfae8d, flatShading: true, roughness: 1 }),
  // Vidro de casa COM luz interna: de dia vidro de céu, à noite
  // aceso pelo lampião de dentro (updateLighting manda).
  windowLit: new THREE.MeshStandardMaterial({
    color: 0x8fb4c4, emissive: 0xff9a3c, emissiveIntensity: 0,
    flatShading: true, roughness: 0.25, transparent: true, opacity: 0.5,
  }),
  // Vidro de casa SEM luz: escuro de dia e de noite.
  windowDark: new THREE.MeshStandardMaterial({
    color: 0x5d7684, emissive: 0x000000, emissiveIntensity: 0,
    flatShading: true, roughness: 0.25, transparent: true, opacity: 0.55,
  }),
  // Lampião (interno e poste da praça): apagado de dia.
  lampGlow: new THREE.MeshStandardMaterial({
    color: 0xd8cfb8, emissive: 0xffa64d, emissiveIntensity: 0,
    flatShading: true, roughness: 0.4,
  }),
  clothA: new THREE.MeshStandardMaterial({ color: 0xb84a3a, flatShading: true, roughness: 1, side: THREE.DoubleSide }),
  clothB: new THREE.MeshStandardMaterial({ color: 0x3a6e8a, flatShading: true, roughness: 1, side: THREE.DoubleSide }),
  leaf: new THREE.MeshStandardMaterial({ color: 0x5d8a42, flatShading: true, roughness: 1 }),
  soil: new THREE.MeshStandardMaterial({ color: 0x6e5136, flatShading: true, roughness: 1 }),
  metal: new THREE.MeshStandardMaterial({ color: 0x9aa4ac, flatShading: true, roughness: 0.55, metalness: 0.5 }),
};
type MatKey = keyof typeof MATS;
const WALLS: MatKey[] = ['wallA', 'wallB', 'wallC', 'wallD'];
const ROOFS: MatKey[] = ['roofA', 'roofB', 'roofC', 'roofA'];

/** Vagas dos navios (Camada 7): um de cada lado do píer.
 * O casco em si é embarcação de verdade (resources.ts, v3):
 * sobe-se no convés, pilota-se e ele sai da vaga — a vila só
 * guarda onde cada um nasce atracado e de que lado fica o tanque.
 * v26 (decisão do Thiago): os navios anteriores saíram; os dois
 * cascos são o modelo importado da v14, duplicado. */
export const VILLAGE_SHIPS = VILLAGE_SHIP_BERTHS;

export interface VillageSupportHit {
  y: number;
  /** Superfície real sob o pé: praca, calcada, ponte, piso… */
  kind: string;
}

export interface Village {
  group: THREE.Group;
  colliders: CircleCollider[];
  houseCount: number;
  platformHeightAt: (x: number, z: number, feetY: number) => number | null;
  /**
   * Apoio exato da vila (Camada 7 · v13): todas as superfícies
   * pisáveis desenhadas — praça/calçada, poço/banca, fundação/
   * piso/varanda/degrau/horta/mobília/telhado das casas, rampa/
   * tábuas/vigas/postes/cabeços da ponte e caixas/barris do
   * porto — com o topo da própria geometria, pré-calculado na
   * montagem (sem reler o terreno a cada consulta).
   */
  supportCandidatesAt: (x: number, z: number) => VillageSupportHit[];
  supportHeightAt: (
    x: number, z: number, feetY: number,
  ) => VillageSupportHit | null;
  insideInterior: (x: number, z: number) => boolean;
  /** Cômodo da casa onde o ponto está (v27), ou null fora. */
  roomAt: (x: number, z: number) => VillageRoom | null;
  /** Mobília individual carregada/postada (v27), p/ bancada. */
  furnitureState: () => {
    modelsLoaded: number; piecesPlaced: number; houses: number;
  };
  signPosition: THREE.Vector3;
  houseDoors: THREE.Vector3[];
  /** Quais casas têm luz interna de verdade (v16). */
  litHouses: boolean[];
  /**
   * Janela lendo a luz real (v16): daylight 1 = dia, 0 = noite.
   * Vidro, emissivo e luzes internas/postes acompanham juntos.
   */
  updateLighting: (daylight: number, playerX: number, playerZ: number) => void;
  /** Estado legível p/ bancada/teste. */
  lightingState: () => {
    nightFactor: number;
    litEmissive: number;
    darkEmissive: number;
    lampEmissive: number;
    interiorLightsOn: number;
  };
  /** Peça consumida pelo fogo some (v10); false restaura. */
  setBurned: (id: string, burned: boolean) => void;
  burnedState: () => string[];
  /**
   * Cedimento da peça queimando (v13): inclina/afunda ao redor
   * do pivô real da peça (geometria nasce em coordenadas do
   * mundo), para o lado onde o fogo comeu a estrutura.
   */
  setBurnPose: (
    id: string,
    pivot: { x: number; y: number; z: number },
    sag: number,
    tiltX: number,
    tiltZ: number,
  ) => void;
}

/**
 * Superfície pisável da praça e dos caminhos (Camada 7 · v11;
 * calçada flexível na v31): o disco da praça e a fita de cada
 * calçada nascem acima do terreno cru — quem lê só o terreno
 * afunda até meia canela neles. Devolve a altura do topo onde
 * (x,z) está sobre praça/calçada, ou null fora deles. Mesma
 * grade desenhada em buildVillageSteps (world-layout.ts).
 */
export function villageSurfaceHeightAt(
  x: number, z: number,
): number | null {
  let best: number | null = null;
  const consider = (y: number) => {
    if (best === null || y > best) best = y;
  };
  // Disco flexível da praça (v31): grade radial assentada no
  // terreno, sem borda enterrada pelo relevo.
  const plaza = discGridHeightAt(
    discGrid(VILLAGE_CENTER.x, VILLAGE_CENTER.z, 7.2, terrainHeight),
    x, z,
  );
  if (plaza !== null) consider(plaza);
  // Trechos finais do delta do Thiago (v30), fita flexível
  // assentada vértice a vértice no terreno (v31).
  for (const seg of VILLAGE_SIDEWALKS) {
    const y = sidewalkGridHeightAt(
      sidewalkGrid(seg, terrainHeight), x, z,
    );
    if (y !== null) consider(y);
  }
  return best;
}

/** Clareiras para vegetação/fontes não nascerem dentro da vila. */
export function villageClearings(): Clearing[] {
  return [
    { x: VILLAGE_CENTER.x, z: VILLAGE_CENTER.z, radius: 10, feather: 6 },
    // Clareiras congeladas nas casas da v29 (world-layout.ts):
    // a geração procedural não pode res-sortear os índices.
    ...VILLAGE_CLEARING_HOUSES.map((house) => ({
      x: house.x, z: house.z, radius: 8.0 * house.scale, feather: 5,
    })),
    { x: 0, z: 52, radius: 6, feather: 5 },
    { x: 0, z: 66, radius: 6, feather: 5 },
    { x: VILLAGE_PORT.x, z: 80, radius: 7, feather: 5 },
  ];
}

class Batch {
  private parts = new Map<MatKey, THREE.BufferGeometry[]>();

  add(
    mat: MatKey, geo: THREE.BufferGeometry,
    x: number, y: number, z: number,
    rx = 0, ry = 0, rz = 0,
    sx = 1, sy = 1, sz = 1,
  ): void {
    const matrix = new THREE.Matrix4().compose(
      new THREE.Vector3(x, y, z),
      new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)),
      new THREE.Vector3(sx, sy, sz),
    );
    geo.applyMatrix4(matrix);
    const list = this.parts.get(mat) ?? [];
    list.push(geo);
    this.parts.set(mat, list);
  }

  box(
    mat: MatKey, sx: number, sy: number, sz: number,
    x: number, y: number, z: number,
    rx = 0, ry = 0, rz = 0,
  ): void {
    this.add(mat, new THREE.BoxGeometry(sx, sy, sz), x, y, z, rx, ry, rz);
  }

  cyl(
    mat: MatKey, rTop: number, rBottom: number, h: number,
    x: number, y: number, z: number,
    rx = 0, ry = 0, rz = 0, segments = 8,
  ): void {
    this.add(
      mat, new THREE.CylinderGeometry(rTop, rBottom, h, segments),
      x, y, z, rx, ry, rz,
    );
  }

  cone(
    mat: MatKey, radius: number, h: number,
    x: number, y: number, z: number,
    rx = 0, ry = 0, rz = 0, segments = 7,
  ): void {
    this.add(mat, new THREE.ConeGeometry(radius, h, segments), x, y, z, rx, ry, rz);
  }

  build(group: THREE.Group, prefix = 'vila'): void {
    for (const [mat, geos] of this.parts) {
      if (geos.length === 0) continue;
      const mesh = new THREE.Mesh(mergeGeometries(geos), MATS[mat]);
      mesh.castShadow = mat !== 'path' && mat !== 'plaza'
        && mat !== 'windowLit' && mat !== 'windowDark'
        && mat !== 'lampGlow';
      mesh.receiveShadow = true;
      if (mat === 'windowLit' || mat === 'windowDark') {
        mesh.renderOrder = 2;
      }
      mesh.name = `${prefix}-${mat}`;
      mesh.matrixAutoUpdate = false;
      mesh.updateMatrix();
      group.add(mesh);
    }
    this.parts.clear();
  }
}

function rotateLocal(
  house: VillageHouse, lx: number, lz: number,
): { x: number; z: number } {
  const cos = Math.cos(house.rot);
  const sin = Math.sin(house.rot);
  const mx = lx * house.mirror;
  return {
    x: house.x + (mx * cos + lz * sin) * house.scale,
    z: house.z + (-mx * sin + lz * cos) * house.scale,
  };
}

export function buildVillage(): Village {
  const steps = buildVillageSteps();
  let step = steps.next();
  while (!step.done) step = steps.next();
  return step.value;
}

/** Vila em fatias (v16): pré-montagem da travessia sem travar. */
export function* buildVillageSteps(): Generator<void, Village> {
  const group = new THREE.Group();
  group.name = 'vila-e-porto';
  let batch = new Batch();
  const baseBatch = batch;
  const colliders: CircleCollider[] = [];
  // Peças inflamáveis em grupos próprios (v10).
  const entityGroups = new Map<string, THREE.Group>();
  const entityColliders = new Map<string, Array<{
    collider: CircleCollider; radius: number; topY: number;
  }>>();
  const burnedEntities = new Set<string>();
  const startEntity = (id: string): void => {
    batch = new Batch();
    const entityGroup = new THREE.Group();
    entityGroup.name = id;
    entityGroups.set(id, entityGroup);
    group.add(entityGroup);
  };
  const finishEntity = (id: string): void => {
    const entityGroup = entityGroups.get(id);
    if (entityGroup) batch.build(entityGroup, id.replaceAll(':', '-'));
    batch = baseBatch;
  };
  const registerColliders = (
    id: string, list: CircleCollider[],
  ): void => {
    entityColliders.set(id, list.map((collider) => ({
      collider, radius: collider.radius, topY: collider.topY ?? 999,
    })));
  };
  const houseDoors: THREE.Vector3[] = [];
  const houseFloors: Array<{
    house: VillageHouse; floorY: number; gardenTop: number;
  }> = [];
  // Especificações das superfícies pisáveis (v13): nascem junto
  // da geometria e o apoio lê as mesmas medidas/topos.
  // Calçadas flexíveis (v31): grade pré-montada por trecho —
  // o apoio interpola a mesma malha desenhada, sem reler o
  // terreno a cada consulta.
  const pathGroups: Array<{
    minX: number; maxX: number; minZ: number; maxZ: number;
    grid: SidewalkGrid;
  }> = [];
  const plazaY = terrainHeight(VILLAGE_CENTER.x, VILLAGE_CENTER.z);
  const wellY = plazaY;
  const stallSpecs: Array<{
    x: number; z: number; rot: number; y: number; index: number;
  }> = [];
  const lampSpecs: Array<{ x: number; z: number; y: number }> = [];
  const bridgePlanks: Array<{
    z: number; top: number; id: string;
  }> = [];
  const pierPosts: Array<{ x: number; z: number }> = [];
  const cleats: Array<{ x: number; z: number }> = [];
  const crateSpecs: Array<{
    x: number; z: number; top: number; index: number; rot: number;
  }> = [];
  const barrelSpecs: Array<{
    x: number; z: number; top: number; index: number;
  }> = [];
  const burnPoses = new Map<string, {
    pivot: { x: number; y: number; z: number };
    sag: number; tiltX: number; tiltZ: number;
  }>();

  /**
   * Fita flexível da calçada (v31): topo na grade assentada
   * no terreno vértice a vértice (curva com o chão ao longo e
   * através da largura, sem trecho enterrado), saia lateral e
   * de topo descendo para baixo do terreno — em ladeira a
   * borda não flutua nem abre fresta. Normais suaves da grade
   * indexada: a superfície lê como pavimentação contínua.
   */
  const pathSegment = (segment: LayoutSegment): void => {
    const grid = sidewalkGrid(segment, terrainHeight);
    pathGroups.push({
      minX: Math.min(segment.x1, segment.x2) - segment.width,
      maxX: Math.max(segment.x1, segment.x2) + segment.width,
      minZ: Math.min(segment.z1, segment.z2) - segment.width,
      maxZ: Math.max(segment.z1, segment.z2) + segment.width,
      grid,
    });
    const rows = grid.alongSteps + 1;
    const cols = grid.acrossSteps + 1;
    const positions: number[] = [];
    const uvs: number[] = [];
    const indices: number[] = [];
    // Topo da fita.
    for (let i = 0; i < rows; i++) {
      for (let j = 0; j < cols; j++) {
        const p = grid.points[i][j];
        positions.push(p.x, p.y, p.z);
        uvs.push(j / grid.acrossSteps, i / grid.alongSteps);
      }
    }
    for (let i = 0; i < grid.alongSteps; i++) {
      for (let j = 0; j < grid.acrossSteps; j++) {
        const a = i * cols + j;
        const b = (i + 1) * cols + j;
        const c = i * cols + j + 1;
        const d = (i + 1) * cols + j + 1;
        // Diagonal a→d: a mesma da interpolação do apoio.
        indices.push(a, d, b, a, c, d);
      }
    }
    // Saia: borda do topo descendo abaixo do terreno local.
    const skirt = (
      edge: Array<{ x: number; y: number; z: number }>,
      flip: boolean,
    ): void => {
      const base = positions.length / 3;
      edge.forEach((p, k) => {
        positions.push(p.x, p.y, p.z);
        uvs.push(k / Math.max(1, edge.length - 1), 0);
        positions.push(
          p.x, Math.min(p.y - 0.3, terrainHeight(p.x, p.z) - 0.22), p.z,
        );
        uvs.push(k / Math.max(1, edge.length - 1), 1);
      });
      for (let k = 0; k < edge.length - 1; k++) {
        const t0 = base + k * 2;
        const b0 = t0 + 1;
        const t1 = t0 + 2;
        const b1 = t0 + 3;
        if (flip) indices.push(t0, b1, b0, t0, t1, b1);
        else indices.push(t0, b0, b1, t0, b1, t1);
      }
    };
    skirt(grid.points.map((row) => row[0]), true);
    skirt(grid.points.map((row) => row[cols - 1]), false);
    skirt(grid.points[0], false);
    skirt(grid.points[rows - 1], true);
    const geo = new THREE.BufferGeometry();
    geo.setAttribute(
      'position', new THREE.Float32BufferAttribute(positions, 3),
    );
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    geo.setIndex(indices);
    geo.computeVertexNormals();
    batch.add('path', geo, 0, 0, 0);
  };

  // Praça e caminhos: porto → praça → casas. Praça em disco
  // flexível (v31): anéis assentados no terreno + saia na
  // borda, em vez do cilindro plano que o relevo cobria.
  const plazaGrid: DiscGrid = discGrid(
    VILLAGE_CENTER.x, VILLAGE_CENTER.z, 7.2, terrainHeight,
  );
  {
    const positions: number[] = [
      VILLAGE_CENTER.x, plazaGrid.centerY, VILLAGE_CENTER.z,
    ];
    const uvs: number[] = [0.5, 0.5];
    const indices: number[] = [];
    for (const ring of plazaGrid.rings) {
      for (const point of ring) {
        positions.push(point.x, point.y, point.z);
        uvs.push(
          0.5 + (point.x - VILLAGE_CENTER.x) / 14.4,
          0.5 + (point.z - VILLAGE_CENTER.z) / 14.4,
        );
      }
    }
    const at = (ring: number, sector: number): number =>
      1 + ring * plazaGrid.sectors
      + ((sector % plazaGrid.sectors) + plazaGrid.sectors)
        % plazaGrid.sectors;
    for (let sector = 0; sector < plazaGrid.sectors; sector++) {
      // Leque do centro (normal para cima) e quads dos anéis
      // com diagonal innerA→outerB, a mesma do apoio.
      indices.push(0, at(0, sector + 1), at(0, sector));
      for (let ring = 1; ring < plazaGrid.ringSteps; ring++) {
        const innerA = at(ring - 1, sector);
        const innerB = at(ring - 1, sector + 1);
        const outerA = at(ring, sector);
        const outerB = at(ring, sector + 1);
        indices.push(innerA, outerB, outerA, innerA, innerB, outerB);
      }
    }
    // Saia da borda descendo abaixo do terreno local.
    const outer = plazaGrid.rings[plazaGrid.ringSteps - 1];
    const skirtBase = positions.length / 3;
    outer.forEach((point, sector) => {
      positions.push(point.x, point.y, point.z);
      uvs.push(sector / plazaGrid.sectors, 0);
      positions.push(
        point.x,
        Math.min(point.y - 0.3, terrainHeight(point.x, point.z) - 0.22),
        point.z,
      );
      uvs.push(sector / plazaGrid.sectors, 1);
    });
    for (let sector = 0; sector < plazaGrid.sectors; sector++) {
      const next = (sector + 1) % plazaGrid.sectors;
      const t0 = skirtBase + sector * 2;
      const b0 = t0 + 1;
      const t1 = skirtBase + next * 2;
      const b1 = t1 + 1;
      indices.push(t0, b1, b0, t0, t1, b1);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute(
      'position', new THREE.Float32BufferAttribute(positions, 3),
    );
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    geo.setIndex(indices);
    geo.computeVertexNormals();
    batch.add('plaza', geo, 0, 0, 0);
  }
  for (const seg of VILLAGE_SIDEWALKS) {
    pathSegment(seg);
  }

  // Poço da praça.
  {
    const x = VILLAGE_CENTER.x;
    const z = VILLAGE_CENTER.z;
    const y = wellY;
    batch.cyl('stone', 1.05, 1.2, 0.95, x, y + 0.48, z, 0, 0, 0, 10);
    startEntity('vila:poco');
    batch.cyl('woodDark', 0.09, 0.11, 2.3, x - 1.05, y + 1.15, z);
    batch.cyl('woodDark', 0.09, 0.11, 2.3, x + 1.05, y + 1.15, z);
    batch.cyl('wood', 0.07, 0.07, 2.3, x, y + 2.18, z, 0, 0, Math.PI / 2);
    batch.cone('roofA', 1.75, 0.85, x, y + 2.75, z, 0, Math.PI / 4, 0, 4);
    batch.cyl('woodPale', 0.34, 0.28, 0.5, x, y + 1.55, z, 0, 0, 0, 8);
    finishEntity('vila:poco');
    colliders.push({ x, z, radius: 1.25, topY: y + 1.0 });
  }

  // Bancas de feira e postes de lampião da praça (base p/ comércio).
  for (const [stallIndex, stall] of VILLAGE_STALLS.entries()) {
    const { x, z, rot } = stall;
    const cloth = stallIndex % 2 === 0 ? 'clothA' : 'clothB';
    startEntity(`vila:banca:${stallIndex}`);
    const y = terrainHeight(x, z);
    stallSpecs.push({ x, z, rot, y, index: stallIndex });
    const cos = Math.cos(rot);
    const sin = Math.sin(rot);
    const local = (lx: number, lz: number) => ({
      x: x + lx * cos + lz * sin,
      z: z - lx * sin + lz * cos,
    });
    for (const [lx, lz] of [[-1.4, -0.7], [1.4, -0.7], [-1.4, 0.7], [1.4, 0.7]] as const) {
      const p = local(lx, lz);
      batch.cyl('woodDark', 0.06, 0.08, 2.2, p.x, y + 1.1, p.z);
    }
    batch.box('woodPale', 3.1, 0.14, 1.7, x, y + 1.02, z, 0, rot, 0);
    batch.box(cloth, 3.5, 0.08, 2.2, x, y + 2.35, z, 0.12, rot, 0);
    for (let i = 0; i < 5; i++) {
      const p = local(-1.1 + i * 0.55, (i % 2 ? 0.32 : -0.3));
      batch.add(
        i % 2 ? 'leaf' : 'clothA',
        new THREE.IcosahedronGeometry(0.24, 0),
        p.x, y + 1.28, p.z,
      );
    }
    finishEntity(`vila:banca:${stallIndex}`);
    const stallCollider = { x, z, radius: 1.45, topY: y + 1.1 };
    colliders.push(stallCollider);
    registerColliders(`vila:banca:${stallIndex}`, [stallCollider]);
  }
  for (const { x, z } of VILLAGE_LAMPS) {
    const y = terrainHeight(x, z);
    lampSpecs.push({ x, z, y });
    batch.cyl('woodDark', 0.07, 0.1, 3.0, x, y + 1.5, z);
    // Lampião do poste: vidro apagado de dia, aceso à noite (v16).
    batch.box('lampGlow', 0.42, 0.55, 0.42, x, y + 3.15, z);
    batch.cone('woodDark', 0.42, 0.35, x, y + 3.58, z, 0, Math.PI / 4, 0, 4);
    colliders.push({ x, z, radius: 0.22, topY: y + 3 });
  }
  yield;

  // Casas maiores com cômodos (v27): casca de 7,6×6,2 m sem
  // mobília embutida — sala, cozinha, quarto e banheiro em
  // anel, divisórias com vão de porta e folha aberta em cada
  // vão, janelas de verdade em todos os cômodos, varanda,
  // telhado de duas águas com empena fechada e chaminé. A
  // mobília entra depois, peça individual importada, no
  // grupo da casa. Parte das casas tem lampião interno de
  // verdade (v16) na sala; as outras ficam escuras à noite —
  // janela acesa só onde há luz.
  const plan = VILLAGE_HOUSE_PLAN;
  const LIT_HOUSES = new Set([0, 2, 3, 5, 7, 8]);
  const litHouses: boolean[] = [];
  const interiorLights: Array<{
    light: THREE.PointLight; x: number; z: number; houseIndex: number;
  }> = [];
  const furnitureHouses: Array<{
    house: VillageHouse; floorY: number; group: THREE.Group;
  }> = [];
  let furnitureModelsLoaded = 0;
  let furniturePiecesPlaced = 0;
  for (const [houseIndex, house] of VILLAGE_HOUSES.entries()) {
    const lit = LIT_HOUSES.has(houseIndex);
    litHouses.push(lit);
    startEntity(`vila:casa:${houseIndex}`);
    const s = house.scale;
    const floorY = terrainHeight(house.x, house.z) + 0.22;
    houseFloors.push({ house, floorY, gardenTop: floorY });
    const wall = WALLS[house.palette % WALLS.length];
    const roof = ROOFS[house.palette % ROOFS.length];
    const at = (lx: number, ly: number, lz: number) => {
      const p = rotateLocal(house, lx, lz);
      return { x: p.x, y: floorY + ly * s, z: p.z };
    };
    const boxLocal = (
      mat: MatKey, sx: number, sy: number, sz: number,
      lx: number, ly: number, lz: number, rz = 0, rx = 0,
    ): void => {
      const p = at(lx, ly, lz);
      batch.box(
        mat, sx * s, sy * s, sz * s, p.x, p.y, p.z,
        rx, house.rot, rz * house.mirror,
      );
    };
    // Fundação e piso da casca maior.
    boxLocal('stone', 8.0, 0.45, 6.6, 0, -0.05, 0);
    boxLocal('woodPale', 7.7, 0.16, 6.3, 0, 0.16, 0);
    // Parede reta com vãos de verdade (porta/janela): trechos
    // inteiros entre os vãos, peitoril abaixo e verga acima.
    interface Opening {
      center: number; width: number; sill: number; head: number;
    }
    const wallBottom = 0.2;
    const wallRun = (
      mat: MatKey, fixed: number, from: number, to: number,
      alongX: boolean, thickness: number, openings: Opening[],
    ): void => {
      const seg = (a: number, b: number, y0: number, y1: number): void => {
        if (b - a < 0.02 || y1 - y0 < 0.02) return;
        const mid = (a + b) / 2;
        const cy = (y0 + y1) / 2;
        if (alongX) {
          boxLocal(mat, b - a, y1 - y0, thickness, mid, cy, fixed);
        } else {
          boxLocal(mat, thickness, y1 - y0, b - a, fixed, cy, mid);
        }
      };
      let cursor = from;
      const sorted = [...openings].sort((a, b) => a.center - b.center);
      for (const opening of sorted) {
        const a = opening.center - opening.width / 2;
        const b = opening.center + opening.width / 2;
        seg(cursor, a, wallBottom, plan.wallTop);
        seg(a, b, wallBottom, opening.sill);
        seg(a, b, opening.head, plan.wallTop);
        cursor = b;
      }
      seg(cursor, to, wallBottom, plan.wallTop);
    };
    const win = (center: number): Opening => ({
      center, width: 0.95, sill: 1.18, head: 2.13,
    });
    const winSide = (center: number): Opening => ({
      center, width: 0.95, sill: 1.32, head: 2.22,
    });
    const doorOpening = (center: number, width: number): Opening => ({
      center, width, sill: plan.floorTop, head: 2.44,
    });
    // Externas: frente com a porta da sala e janela da sala e
    // da cozinha; fundo com janela do quarto e do banheiro;
    // laterais com janela em cada cômodo.
    wallRun(wall, plan.halfDepth, -plan.halfWidth, plan.halfWidth,
      true, 0.24, [
        doorOpening(plan.doorX, plan.doorWidth), win(-3.05), win(2.1),
      ]);
    wallRun(wall, -plan.halfDepth, -plan.halfWidth, plan.halfWidth,
      true, 0.24, [win(-1.7), win(2.1)]);
    wallRun(wall, -plan.halfWidth, -plan.halfDepth, plan.halfDepth,
      false, 0.24, [winSide(1.65), winSide(-1.45)]);
    wallRun(wall, plan.halfWidth, -plan.halfDepth, plan.halfDepth,
      false, 0.24, [winSide(1.65), winSide(-1.45)]);
    // Divisórias dos cômodos, com vão de porta em cada uma —
    // o anel sala→cozinha→banheiro→quarto→sala não tem beco.
    wallRun('wallInner', plan.partitionX, -plan.halfDepth,
      plan.halfDepth, false, 0.16, [
        doorOpening(plan.innerDoors.salaCozinha, plan.innerDoors.width),
        doorOpening(plan.innerDoors.quartoBanheiro, plan.innerDoors.width),
      ]);
    wallRun('wallInner', plan.partitionZ, -plan.halfWidth,
      plan.halfWidth, true, 0.16, [
        doorOpening(plan.innerDoors.salaQuarto, plan.innerDoors.width),
        doorOpening(plan.innerDoors.cozinhaBanheiro, plan.innerDoors.width),
      ]);
    // Vigas de canto, lintel da porta e vigas do teto.
    for (const [lx, lz] of [
      [-3.8, -3.1], [3.8, -3.1], [-3.8, 3.1], [3.8, 3.1],
    ] as const) {
      boxLocal('woodDark', 0.32, 2.85, 0.32, lx, 1.55, lz);
    }
    boxLocal('woodDark', 1.5, 0.22, 0.36, plan.doorX, 2.5, plan.halfDepth);
    for (const lz of [-2.325, -0.775, 0.775, 2.325]) {
      boxLocal('woodDark', 7.6, 0.18, 0.22, 0, 2.85, lz);
    }
    // Janela completa no vão: moldura, travessas em cruz e
    // vidro fino no plano da parede. O vidro é o da luz real
    // da casa — aceso à noite só onde há lampião dentro.
    const glass: MatKey = lit ? 'windowLit' : 'windowDark';
    const windowFront = (cx: number, z: number, opening: Opening): void => {
      const cy = (opening.sill + opening.head) / 2;
      const h = opening.head - opening.sill;
      boxLocal('woodDark', 1.13, 0.1, 0.36, cx, opening.head + 0.04, z);
      boxLocal('woodDark', 1.13, 0.1, 0.4, cx, opening.sill - 0.04, z);
      boxLocal('woodDark', 0.1, h + 0.18, 0.36, cx - 0.52, cy, z);
      boxLocal('woodDark', 0.1, h + 0.18, 0.36, cx + 0.52, cy, z);
      boxLocal('woodDark', 0.055, h, 0.07, cx, cy, z);
      boxLocal('woodDark', 0.95, 0.055, 0.07, cx, cy, z);
      boxLocal(glass, 0.95, h, 0.04, cx, cy, z);
    };
    const windowSide = (x: number, cz: number, opening: Opening): void => {
      const cy = (opening.sill + opening.head) / 2;
      const h = opening.head - opening.sill;
      boxLocal('woodDark', 0.36, 0.1, 1.13, x, opening.head + 0.04, cz);
      boxLocal('woodDark', 0.4, 0.1, 1.13, x, opening.sill - 0.04, cz);
      boxLocal('woodDark', 0.36, h + 0.18, 0.1, x, cy, cz - 0.52);
      boxLocal('woodDark', 0.36, h + 0.18, 0.1, x, cy, cz + 0.52);
      boxLocal('woodDark', 0.07, h, 0.055, x, cy, cz);
      boxLocal('woodDark', 0.07, 0.055, 0.95, x, cy, cz);
      boxLocal(glass, 0.04, h, 0.95, x, cy, cz);
    };
    windowFront(-3.05, plan.halfDepth, win(-3.05));
    windowFront(2.1, plan.halfDepth, win(2.1));
    windowFront(-1.7, -plan.halfDepth, win(-1.7));
    windowFront(2.1, -plan.halfDepth, win(2.1));
    for (const side of [-plan.halfWidth, plan.halfWidth]) {
      windowSide(side, 1.65, winSide(1.65));
      windowSide(side, -1.45, winSide(-1.45));
    }
    // Folhas de porta abertas, encostadas na parede — o vão
    // continua livre e a folha lê como porta de verdade.
    const leaf = (
      sx: number, sz: number, lx: number, lz: number,
    ): void => {
      boxLocal('wood', sx, 2.14, sz, lx, 1.31, lz);
      boxLocal('woodDark', sx === 0.07 ? 0.1 : sx, 0.16,
        sz === 0.07 ? 0.1 : sz, lx, 2.2, lz);
    };
    leaf(0.07, 1.02, 0.28, 2.55);
    leaf(0.95, 0.07, -0.72, 0.32);
    leaf(0.95, 0.07, 1.12, 0.08);
    leaf(0.07, 0.95, 0.55, 2.62);
    leaf(0.07, 0.95, 0.25, -0.48);
    // Lampião interno pendurado na sala (só nas casas acesas):
    // a fonte visível da luz que a janela mostra à noite.
    if (lit) {
      const lampAt = at(-1.7, 2.18, 1.65);
      const cordAt = at(-1.7, 3.2, 1.65);
      batch.cyl(
        'woodDark', 0.02 * s, 0.02 * s, 1.7 * s,
        cordAt.x, cordAt.y, cordAt.z,
      );
      batch.cone(
        'woodDark', 0.3 * s, 0.24 * s,
        lampAt.x, lampAt.y + 0.16 * s, lampAt.z, 0, 0, 0, 8,
      );
      batch.add(
        'lampGlow', new THREE.IcosahedronGeometry(0.15 * s, 0),
        lampAt.x, lampAt.y, lampAt.z,
      );
      const light = new THREE.PointLight(0xffa54d, 0, 13, 1.7);
      light.position.set(lampAt.x, lampAt.y, lampAt.z);
      light.visible = false;
      group.add(light);
      interiorLights.push({ light, x: house.x, z: house.z, houseIndex });
    }
    // Telhado de duas águas com beiral, cumeeira e empenas
    // fechadas na frente e no fundo.
    boxLocal(roof, 4.95, 0.18, 7.0, -2.18, 3.86, 0, 0.52);
    boxLocal(roof, 4.95, 0.18, 7.0, 2.18, 3.86, 0, -0.52);
    boxLocal('woodDark', 0.3, 0.26, 7.1, 0, 5.12, 0);
    const gable = (): THREE.BufferGeometry => {
      const a: [number, number, number] = [-3.8, 2.76, -0.12];
      const b: [number, number, number] = [3.8, 2.76, -0.12];
      const c: [number, number, number] = [0, 4.95, -0.12];
      const a2: [number, number, number] = [-3.8, 2.76, 0.12];
      const b2: [number, number, number] = [3.8, 2.76, 0.12];
      const c2: [number, number, number] = [0, 4.95, 0.12];
      const tris = [
        a, c, b, a2, b2, c2,
        a, a2, c, a2, c2, c,
        b, c, b2, b2, c, c2,
      ];
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute(
        tris.flat(), 3,
      ));
      geo.computeVertexNormals();
      return geo;
    };
    for (const sign of [-1, 1]) {
      const p = at(0, 0, sign * plan.halfDepth);
      batch.add(wall, gable(), p.x, floorY, p.z, 0, house.rot, 0, s, s, s);
    }
    // Chaminé de pedra sobre o banheiro.
    boxLocal('stone', 0.62, 2.6, 0.62, 2.6, 4.2, -1.8);
    // Varanda da frente com postes e degrau na porta.
    boxLocal('wood', 7.0, 0.16, 1.35, 0, 0.18, 3.78);
    boxLocal(roof, 7.3, 0.12, 1.7, 0, 2.78, 3.85, 0, 0.1);
    for (const lx of [-3.3, 0.2, 3.3]) {
      const p = at(lx, 1.45, 4.35);
      batch.cyl('woodDark', 0.08 * s, 0.1 * s, 2.5 * s, p.x, p.y, p.z);
    }
    boxLocal('woodPale', 1.7, 0.14, 0.7, plan.doorX, -0.02, 4.8);
    finishEntity(`vila:casa:${houseIndex}`);
    furnitureHouses.push({
      house, floorY, group: entityGroups.get(`vila:casa:${houseIndex}`)!,
    });
    // Horta na pose final do layout (v30): item próprio, pode
    // estar separada da casa como o Thiago deixou. Plantas e
    // colisor de bicho acompanham a pose dela, não a da casa.
    const garden = VILLAGE_GARDENS[houseIndex];
    const gs = garden.scale;
    const gy = terrainHeight(garden.x, garden.z);
    houseFloors[houseIndex].gardenTop = gy + 0.18;
    batch.box('soil', 2.8 * gs, 0.18, 2.1 * gs, garden.x, gy + 0.09, garden.z, 0, garden.rot, 0);
    const gardenLocal = (lx: number, lz: number) => {
      const cos = Math.cos(garden.rot);
      const sin = Math.sin(garden.rot);
      return {
        x: garden.x + (lx * cos + lz * sin) * gs,
        z: garden.z + (-lx * sin + lz * cos) * gs,
      };
    };
    for (let i = 0; i < 6; i++) {
      const p = gardenLocal(-0.9 + (i % 3) * 0.9, -0.55 + Math.floor(i / 3) * 1.1);
      batch.cone('leaf', 0.34 * gs, 0.72 * gs, p.x, terrainHeight(p.x, p.z) + 0.42 * gs, p.z);
    }
    for (const lx of [-1.1, 0, 1.1]) {
      for (const lz of [-0.8, 0, 0.8]) {
        const p = gardenLocal(lx, lz);
        colliders.push({
          x: p.x, z: p.z, radius: 0.62 * gs,
          topY: gy + 0.85 * gs, animalOnly: true,
        });
      }
    }
    // Colisores da casa (world.ts): paredes/divisórias/mobília
    // sólidos, porta livre para o jogador e fechada só para
    // bicho; vãos internos livres entre os cômodos.
    const houseColliders = villageHouseColliders(house, floorY);
    colliders.push(...houseColliders);
    registerColliders(`vila:casa:${houseIndex}`, houseColliders);
    // Porta identificada pelo registro da construção (v32):
    // a casa comunica a planta, o jogo resolve no mundo pela
    // pose/ângulo — interagível e NPC leem a mesma porta.
    const door = villageHouseDoors(house, houseIndex)[0];
    houseDoors.push(new THREE.Vector3(door.x, floorY + 1.25 * s, door.z));
    yield;
  }
  // Mobília individual (v27): cada peça é um modelo próprio
  // posto no cômodo pela planta, dentro do grupo da casa —
  // queimou a casa, a mobília some junto. Carrega uma vez;
  // peça que falhar não nasce e a casa segue entrável.
  void loadFurnitureModels().then((loaded) => {
    furnitureModelsLoaded = loaded;
    for (const { house, floorY, group: houseGroup } of furnitureHouses) {
      for (const piece of villageFurniture(house.variant)) {
        const obj = buildFurniturePiece(
          piece.model, (piece.modelScale ?? 2) * house.scale,
        );
        if (!obj) continue;
        const pos = rotateLocal(house, piece.lx, piece.lz);
        obj.position.set(
          pos.x,
          floorY + (plan.floorTop + (piece.lift ?? 0)) * house.scale,
          pos.z,
        );
        obj.rotation.y = house.rot + house.mirror * piece.yaw;
        houseGroup.add(obj);
        furniturePiecesPlaced++;
      }
    }
  });

  // Porto: píer de madeira sobre a água, postes, defensas,
  // caixas, barris e placa — atracar ao lado e subir pela rampa.
  const port = VILLAGE_PORT;
  const deckY = port.deckY;
  // Trechos inflamáveis da ponte/píer (v10): mesmos centros dos
  // nós de fogo — trecho consumido some sem levar o píer inteiro.
  const bridgeCenters: number[] = [];
  for (let z = 65; z <= 97; z += 6.4) bridgeCenters.push(z);
  const bridgeIdAt = (z: number): string => {
    let best = bridgeCenters[0];
    for (const center of bridgeCenters) {
      if (Math.abs(center - z) < Math.abs(best - z)) best = center;
    }
    return `vila:ponte:${Math.round(best)}`;
  };
  for (const center of bridgeCenters) startEntity(bridgeIdAt(center));
  // Reconstrói cada trecho no seu grupo: tábuas do convés e
  // vigas laterais segmentadas (poste na água fica como toco).
  for (const center of bridgeCenters) {
    const id = bridgeIdAt(center);
    batch = new Batch();
    entityGroups.set(id, entityGroups.get(id)!);
    const segmentBatch = batch;
    const buildInto = (): void => {
      segmentBatch.build(entityGroups.get(id)!, id.replaceAll(':', '-'));
    };
    for (let z = port.landZ; z <= port.seaZ; z += 1.55) {
      if (bridgeIdAt(z) !== id) continue;
      const y = z < 76
        ? Math.max(deckY, terrainHeight(0, z) + 0.32)
        : deckY;
      bridgePlanks.push({ z, top: y + 0.09, id });
      batch.box('woodPale', port.halfWidth * 2, 0.18, 1.42, port.x, y, z);
    }
    for (const side of [-1, 1]) {
      batch.box(
        'woodDark', 0.28, 0.3, 6.5,
        port.x + side * (port.halfWidth - 0.18), deckY - 0.22, center,
      );
    }
    if (id === 'vila:ponte:65') {
      // Rampa da praia para o convés entra no primeiro trecho.
      batch.box('wood', 3.6, 0.16, 7.5, 0, 0.72, 68.5, -0.1, 0, 0);
    }
    buildInto();
  }
  batch = baseBatch;
  for (const side of [-1, 1]) {
    for (let z = 68; z <= port.seaZ; z += 5.2) {
      batch.cyl(
        'woodDark', 0.17, 0.2, 2.5,
        port.x + side * (port.halfWidth - 0.25), deckY - 0.85, z,
      );
      pierPosts.push({ x: port.x + side * (port.halfWidth - 0.25), z });
      colliders.push({
        x: port.x + side * (port.halfWidth - 0.25), z,
        radius: 0.3, topY: deckY + 0.45,
      });
    }
    // Cabeços de amarração ao longo do píer.
    for (const z of [82, 90, 97]) {
      batch.cyl(
        'metal', 0.16, 0.2, 0.55,
        port.x + side * (port.halfWidth - 0.45), deckY + 0.32, z,
      );
      cleats.push({ x: port.x + side * (port.halfWidth - 0.45), z });
      colliders.push({
        x: port.x + side * (port.halfWidth - 0.45), z,
        radius: 0.28, topY: deckY + 0.6,
      });
    }
  }
  // Caixas e barris do porto.
  for (const [crateIndex, crate] of VILLAGE_CRATES.entries()) {
    const { x, z, y } = crate;
    const baseY = z > 78 ? deckY + 0.1 : terrainHeight(x, z);
    startEntity(`vila:caixa:${crateIndex}`);
    crateSpecs.push({ x, z, top: baseY + 1.055 + y, index: crateIndex, rot: crate.rot });
    batch.box('woodPale', 1.05, 1.05, 1.05, x, baseY + 0.53 + y, z, 0, crate.rot, 0);
    finishEntity(`vila:caixa:${crateIndex}`);
    const crateCollider = { x, z, radius: 0.72, topY: baseY + 1.1 + y };
    colliders.push(crateCollider);
    registerColliders(`vila:caixa:${crateIndex}`, [crateCollider]);
  }
  for (const [barrelIndex, { x, z }] of VILLAGE_BARRELS.entries()) {
    const baseY = z > 78 ? deckY + 0.1 : terrainHeight(x, z);
    startEntity(`vila:barril:${barrelIndex}`);
    barrelSpecs.push({ x, z, top: baseY + 1.055, index: barrelIndex });
    batch.cyl('wood', 0.46, 0.46, 1.05, x, baseY + 0.53, z, 0, 0, 0, 9);
    batch.cyl('woodDark', 0.49, 0.49, 0.12, x, baseY + 0.88, z, 0, 0, 0, 9);
    finishEntity(`vila:barril:${barrelIndex}`);
    const barrelCollider = { x, z, radius: 0.55, topY: baseY + 1.05 };
    colliders.push(barrelCollider);
    registerColliders(`vila:barril:${barrelIndex}`, [barrelCollider]);
  }
  // Navios (Camada 7 · v3) não são geometria da vila: são
  // embarcações pilotáveis de resources.ts, nas vagas de
  // VILLAGE_SHIPS — convés, tanque, medidor, alarme e fogo
  // acompanham o casco quando ele sai do porto.
  // Convés/rampa fechados para bicho (jogador usa o porto).
  colliders.push(...villagePortAnimalColliders());
  // Placa do porto.
  const signX = 3.4;
  const signZ = 66;
  const signY = terrainHeight(signX, signZ);
  batch.cyl('woodDark', 0.09, 0.12, 2.7, signX, signY + 1.35, signZ);
  batch.box('woodPale', 2.1, 0.62, 0.1, signX, signY + 2.35, signZ, 0, -0.35, 0);
  batch.box('wood', 1.7, 0.45, 0.1, signX, signY + 1.68, signZ, 0, 0.3, 0);
  colliders.push({ x: signX, z: signZ, radius: 0.25, topY: signY + 2.7 });
  const signPosition = new THREE.Vector3(signX, signY + 2.0, signZ);

  yield;
  batch.build(group);

  // Luz dos postes: praça e caminho do porto, só à noite (v16).
  const lampLights: Array<{
    light: THREE.PointLight; x: number; z: number;
  }> = [];
  for (const [x, z] of [
    [VILLAGE_CENTER.x, VILLAGE_CENTER.z + 0.5], [0, 64],
  ] as const) {
    const light = new THREE.PointLight(0xffa54d, 0, 17, 1.7);
    light.position.set(x, terrainHeight(x, z) + 3.3, z);
    light.visible = false;
    group.add(light);
    lampLights.push({ light, x, z });
  }

  // Janela lendo a luz real (v16): um fator de noite manda no
  // vidro, no emissivo e nas luzes — nunca um sem o outro.
  let nightFactor = 0;
  const dayGlass = new THREE.Color(0x8fb4c4);
  const warmGlass = new THREE.Color(0xffc978);
  const darkGlass = new THREE.Color(0x10161f);
  const dayLamp = new THREE.Color(0xd8cfb8);
  const warmLamp = new THREE.Color(0xffd9a0);
  const updateLighting = (
    daylight: number, playerX: number, playerZ: number,
  ): void => {
    const t = Math.min(1, Math.max(0, (0.55 - daylight) / 0.55));
    nightFactor = t * t * (3 - 2 * t);
    const n = nightFactor;
    MATS.windowLit.color.copy(dayGlass).lerp(warmGlass, n);
    MATS.windowLit.emissiveIntensity = 1.7 * n;
    MATS.windowLit.opacity = 0.5 + 0.38 * n;
    MATS.windowDark.color.copy(dayGlass).lerp(darkGlass, n);
    MATS.windowDark.emissiveIntensity = 0;
    MATS.windowDark.opacity = 0.55 + 0.25 * n;
    MATS.lampGlow.color.copy(dayLamp).lerp(warmLamp, n);
    MATS.lampGlow.emissiveIntensity = 2.3 * n;
    for (const { light, x, z, houseIndex } of interiorLights) {
      const near = Math.hypot(x - playerX, z - playerZ) < 70;
      light.visible = n > 0.03 && near
        && !burnedEntities.has(`vila:casa:${houseIndex}`);
      light.intensity = 11 * n;
    }
    for (const { light, x, z } of lampLights) {
      const near = Math.hypot(x - playerX, z - playerZ) < 80;
      light.visible = n > 0.03 && near;
      light.intensity = 15 * n;
    }
  };
  updateLighting(1, 0, 0);

  interface SupportCandidate extends VillageSupportHit {
    entityId?: string;
  }
  const supportCandidatesAt = (
    x: number, z: number,
  ): VillageSupportHit[] => {
    const candidates: SupportCandidate[] = [];
    const add = (y: number, kind: string, entityId?: string): void => {
      if (entityId && burnedEntities.has(entityId)) return;
      let adjusted = y;
      if (entityId) {
        const pose = burnPoses.get(entityId);
        if (pose) {
          adjusted -= pose.sag
            + (x - pose.pivot.x) * Math.sin(pose.tiltZ)
            - (z - pose.pivot.z) * Math.sin(pose.tiltX);
        }
      }
      candidates.push({ y: adjusted, kind, entityId });
    };
    const local = (
      cx: number, cz: number, rot: number,
    ): { lx: number; lz: number } => {
      const dx = x - cx;
      const dz = z - cz;
      const cos = Math.cos(rot);
      const sin = Math.sin(rot);
      return { lx: dx * cos - dz * sin, lz: dx * sin + dz * cos };
    };
    const inRect = (
      cx: number, cz: number, rot: number,
      halfX: number, halfZ: number,
    ): { lx: number; lz: number } | null => {
      const point = local(cx, cz, rot);
      return Math.abs(point.lx) <= halfX && Math.abs(point.lz) <= halfZ
        ? point : null;
    };

    // Praça flexível (v31): topo da grade radial desenhada.
    const plazaTop = discGridHeightAt(plazaGrid, x, z);
    if (plazaTop !== null) add(plazaTop, 'praca');
    // Calçadas/caminhos (v31): topo interpolado da fita
    // flexível desenhada — o pé acompanha a curvatura do chão
    // em vez de pisar no plano da caixa antiga.
    for (const group of pathGroups) {
      if (x < group.minX || x > group.maxX
        || z < group.minZ || z > group.maxZ) continue;
      const y = sidewalkGridHeightAt(group.grid, x, z);
      if (y !== null) add(y, 'calcada');
    }
    // Poço: borda de pedra sempre; balde/telhado somem queimados.
    const wellDist = Math.hypot(x - VILLAGE_CENTER.x, z - VILLAGE_CENTER.z);
    if (wellDist <= 1.2) {
      const drop = wellDist <= 1.05
        ? 0 : ((wellDist - 1.05) / 0.15) * 0.95;
      add(wellY + 0.955 - drop, 'poco');
    }
    if (wellDist <= 0.34) add(wellY + 1.8, 'balde-poco', 'vila:poco');
    if (wellDist <= 1.24) {
      add(wellY + 3.175 - wellDist * 0.486, 'telhado-poco', 'vila:poco');
    }
    // Bancas: balcão e toldo inclinado.
    for (const stall of stallSpecs) {
      if (Math.hypot(x - stall.x, z - stall.z) > 2.2) continue;
      const id = `vila:banca:${stall.index}`;
      if (inRect(stall.x, stall.z, stall.rot, 1.55, 0.85)) {
        add(stall.y + 1.09, 'balcao-banca', id);
      }
      const cloth = inRect(stall.x, stall.z, stall.rot, 1.75, 1.1);
      if (cloth) {
        add(
          stall.y + 2.39 + Math.tan(0.12) * cloth.lz,
          'telhado-banca', id,
        );
      }
    }
    // Postes de lampião: topo do cone.
    for (const lamp of lampSpecs) {
      const dist = Math.hypot(x - lamp.x, z - lamp.z);
      if (dist <= 0.42) {
        add(lamp.y + 3.405 + ((0.42 - dist) / 0.42) * 0.35, 'poste');
      }
    }
    // Casas e hortas (v27): cada peça com seu topo, na planta
    // desenhada — fundação/piso/varanda/degrau, topo de cada
    // mobília individual, telhado/cumeeira/chaminé. Horta é
    // da base (não queima com a casa).
    for (const [houseIndex, { house, floorY, gardenTop }]
      of houseFloors.entries()) {
      const dx = x - house.x;
      const dz = z - house.z;
      const gardenPose = VILLAGE_GARDENS[houseIndex];
      if (Math.hypot(dx, dz) > 9.5 * house.scale
        && Math.hypot(x - gardenPose.x, z - gardenPose.z)
          > 2.2 * gardenPose.scale) continue;
      const point = local(house.x, house.z, house.rot);
      const lx = (point.lx / house.scale) * house.mirror;
      const lz = point.lz / house.scale;
      const sc = house.scale;
      const id = `vila:casa:${houseIndex}`;
      const garden = VILLAGE_GARDENS[houseIndex];
      if (Math.hypot(x - garden.x, z - garden.z) <= 2.2 * garden.scale
        && inRect(garden.x, garden.z, garden.rot,
          1.4 * garden.scale, 1.05 * garden.scale)) {
        add(gardenTop, 'horta');
      }
      if (Math.abs(lx) <= 4.0 && Math.abs(lz) <= 3.3) {
        add(floorY + 0.175 * sc, 'fundacao', id);
      }
      if (Math.abs(lx) <= 3.85 && Math.abs(lz) <= 3.15) {
        add(floorY + VILLAGE_HOUSE_PLAN.floorTop * sc, 'piso', id);
      }
      if (Math.abs(lx) <= 3.5 && lz >= 3.1 && lz <= 4.45) {
        add(floorY + 0.26 * sc, 'varanda', id);
      }
      if (Math.abs(lx - VILLAGE_HOUSE_PLAN.doorX) <= 0.85
        && lz >= 4.45 && lz <= 5.15) {
        add(floorY + 0.05 * sc, 'degrau', id);
      }
      for (const piece of villageFurniture(house.variant)) {
        const ox0 = lx - piece.lx;
        const oz0 = lz - piece.lz;
        if (Math.abs(ox0) > 1.6 || Math.abs(oz0) > 1.6) continue;
        const cos = Math.cos(piece.yaw);
        const sin = Math.sin(piece.yaw);
        const ox = ox0 * cos - oz0 * sin;
        const oz = ox0 * sin + oz0 * cos;
        if (Math.abs(ox) <= piece.hw && Math.abs(oz) <= piece.hd) {
          add(floorY + piece.top * sc, `mobilia-${piece.model}`, id);
        }
      }
      if (Math.abs(lx) <= 3.65 && lz >= 3.0 && lz <= 4.7) {
        add(floorY + (2.84 + (3.85 - lz) * 0.1) * sc,
          'telhado-varanda', id);
      }
      if (Math.abs(lx) >= 0.03 && Math.abs(lx) <= 4.33
        && Math.abs(lz) <= 3.5) {
        const roofTop = 5.19 - Math.abs(lx) * Math.tan(0.52);
        add(floorY + roofTop * sc, 'telhado', id);
      }
      if (Math.abs(lx) <= 0.15 && Math.abs(lz) <= 3.55) {
        add(floorY + 5.25 * sc, 'cumeeira', id);
      }
      if (Math.abs(lx - 2.6) <= 0.31 && Math.abs(lz + 1.8) <= 0.31) {
        add(floorY + 5.5 * sc, 'chamine', id);
      }
    }
    // Ponte/píer: tábua a tábua (fresta entre elas não apoia),
    // vigas laterais, rampa inclinada, postes e cabeços.
    if (Math.abs(x - port.x) <= port.halfWidth + 0.2
      && z >= port.landZ - 2 && z <= port.seaZ + 1) {
      for (const plank of bridgePlanks) {
        if (Math.abs(x - port.x) <= port.halfWidth
          && Math.abs(z - plank.z) <= 0.71) {
          add(plank.top, 'ponte', plank.id);
        }
      }
      for (const center of bridgeCenters) {
        for (const side of [-1, 1]) {
          if (Math.abs(x - (port.x + side * (port.halfWidth - 0.18))) <= 0.14
            && Math.abs(z - center) <= 3.25) {
            add(deckY - 0.07, 'viga-ponte', bridgeIdAt(center));
          }
        }
      }
      if (Math.abs(x) <= 1.8 && z >= 64.761 && z <= 72.223) {
        add(0.7996 + 0.10033 * (z - 68.492), 'rampa', 'vila:ponte:65');
      }
      for (const post of pierPosts) {
        if (Math.hypot(x - post.x, z - post.z) <= 0.17) {
          add(deckY + 0.4, 'poste-pier');
        }
      }
      for (const cleat of cleats) {
        if (Math.hypot(x - cleat.x, z - cleat.z) <= 0.16) {
          add(deckY + 0.595, 'cabeco');
        }
      }
    }
    // Caixas e barris do porto.
    for (const crate of crateSpecs) {
      if (inRect(crate.x, crate.z, crate.rot, 0.525, 0.525)) {
        add(crate.top, 'caixa-porto', `vila:caixa:${crate.index}`);
      }
    }
    for (const barrel of barrelSpecs) {
      if (Math.hypot(x - barrel.x, z - barrel.z) <= 0.46) {
        add(barrel.top, 'barril', `vila:barril:${barrel.index}`);
      }
    }
    // Placa do porto: topo das tábuas.
    const signTop = inRect(signX, signZ, -0.35, 1.05, 0.05);
    if (signTop) add(signY + 2.66, 'placa');
    const signLow = inRect(signX, signZ, 0.3, 0.85, 0.05);
    if (signLow) add(signY + 1.905, 'placa');
    return candidates.map(({ y, kind }) => ({ y, kind }));
  };

  const supportHeightAt = (
    x: number, z: number, feetY: number,
  ): VillageSupportHit | null => {
    let best: VillageSupportHit | null = null;
    for (const hit of supportCandidatesAt(x, z)) {
      if (hit.y <= feetY + 0.68 && (!best || hit.y > best.y)) best = hit;
    }
    return best;
  };

  const platformHeightAt = (
    x: number, z: number, feetY: number,
  ): number | null => supportHeightAt(x, z, feetY)?.y ?? null;

  const insideInterior = (x: number, z: number): boolean =>
    houseFloors.some(({ house }, houseIndex) => {
      if (burnedEntities.has(`vila:casa:${houseIndex}`)) return false;
      return villageHouseRoomAt(house, x, z) !== null;
    });

  const roomAt = (x: number, z: number): VillageRoom | null => {
    for (const [houseIndex, { house }] of houseFloors.entries()) {
      if (burnedEntities.has(`vila:casa:${houseIndex}`)) continue;
      if (Math.hypot(x - house.x, z - house.z) > 7 * house.scale) continue;
      const room = villageHouseRoomAt(house, x, z);
      if (room) return room;
    }
    return null;
  };

  const setBurnPose = (
    id: string,
    pivot: { x: number; y: number; z: number },
    sag: number,
    tiltX: number,
    tiltZ: number,
  ): void => {
    burnPoses.set(id, { pivot, sag, tiltX, tiltZ });
    const entityGroup = entityGroups.get(id);
    if (!entityGroup) return;
    const rotation = new THREE.Euler(tiltX, 0, tiltZ);
    const rotatedPivot = new THREE.Vector3(pivot.x, pivot.y, pivot.z)
      .applyEuler(rotation);
    entityGroup.rotation.copy(rotation);
    entityGroup.position.set(
      pivot.x - rotatedPivot.x,
      pivot.y - rotatedPivot.y - Math.max(0, sag),
      pivot.z - rotatedPivot.z,
    );
  };

  const setBurned = (id: string, burned: boolean): void => {
    if (burned) burnedEntities.add(id);
    else burnedEntities.delete(id);
    const entityGroup = entityGroups.get(id);
    if (entityGroup) {
      entityGroup.visible = !burned;
      if (!burned) {
        burnPoses.delete(id);
        entityGroup.position.set(0, 0, 0);
        entityGroup.rotation.set(0, 0, 0);
      }
    }
    for (const entry of entityColliders.get(id) ?? []) {
      entry.collider.radius = burned ? 0 : entry.radius;
      entry.collider.topY = burned ? -999 : entry.topY;
    }
    if (id.startsWith('vila:casa:')) {
      const houseIndex = Number(id.slice('vila:casa:'.length));
      for (const item of interiorLights) {
        if (item.houseIndex === houseIndex && burned) {
          item.light.visible = false;
          item.light.intensity = 0;
        }
      }
    }
  };

  return {
    group,
    colliders,
    houseCount: VILLAGE_HOUSES.length,
    platformHeightAt,
    supportCandidatesAt,
    supportHeightAt,
    insideInterior,
    roomAt,
    furnitureState: () => ({
      modelsLoaded: furnitureModelsLoaded,
      piecesPlaced: furniturePiecesPlaced,
      houses: furnitureHouses.length,
    }),
    signPosition,
    houseDoors,
    litHouses,
    updateLighting,
    setBurned,
    setBurnPose,
    burnedState: () => [...burnedEntities],
    lightingState: () => ({
      nightFactor,
      litEmissive: MATS.windowLit.emissiveIntensity,
      darkEmissive: MATS.windowDark.emissiveIntensity,
      lampEmissive: MATS.lampGlow.emissiveIntensity,
      interiorLightsOn: interiorLights.filter(
        ({ light }) => light.visible && light.intensity > 0,
      ).length,
    }),
  };
}
