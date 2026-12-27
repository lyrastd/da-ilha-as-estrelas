import * as THREE from 'three';
import type { Clearing } from './density';
import { mergeGeometries } from './geometry';
import { terrainHeight, type CircleCollider } from './island';
import {
  VILLAGE_CENTER, VILLAGE_HOUSES, VILLAGE_PORT,
  villageHouseColliders, villagePortAnimalColliders,
  type VillageHouse,
} from './world';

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
 */

const MATS = {
  wallA: new THREE.MeshStandardMaterial({ color: 0xe8dcc2, flatShading: true, roughness: 1 }),
  wallB: new THREE.MeshStandardMaterial({ color: 0xd9b98c, flatShading: true, roughness: 1 }),
  wallC: new THREE.MeshStandardMaterial({ color: 0xc7d2c0, flatShading: true, roughness: 1 }),
  wallD: new THREE.MeshStandardMaterial({ color: 0xe2c4a8, flatShading: true, roughness: 1 }),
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
 * guarda onde cada um nasce atracado e de que lado fica o tanque. */
export const VILLAGE_SHIPS = [
  { x: -8.2, z: 90, tankX: -5.4, tankZ: 90 },
  { x: 8.2, z: 84, tankX: 5.4, tankZ: 84 },
  // v14: outro modelo de navio (importado livre), atracado ao
  // lado do primeiro para o Thiago comparar e decidir qual
  // deixar — opcional de usar, mesmos recursos dos anteriores.
  { x: -17.6, z: 90, tankX: -14.8, tankZ: 90 },
] as const;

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
 * Superfície pisável da praça e dos caminhos (Camada 7 · v11):
 * o disco da praça e as caixas dos caminhos nascem acima do
 * terreno cru (praça +0,12 no centro, caminho +0,09 sobre o
 * trecho) — quem lê só o terreno afunda até meia canela neles.
 * Devolve a altura do topo onde (x,z) está sobre praça/caminho,
 * ou null fora deles. Mesmos trechos desenhados em
 * buildVillageSteps.
 */
export function villageSurfaceHeightAt(
  x: number, z: number,
): number | null {
  let best: number | null = null;
  const consider = (y: number) => {
    if (best === null || y > best) best = y;
  };
  // Disco da praça: cilindro achatado, topo plano no centro+0,12.
  if (Math.hypot(x - VILLAGE_CENTER.x, z - VILLAGE_CENTER.z) <= 7.35) {
    consider(terrainHeight(VILLAGE_CENTER.x, VILLAGE_CENTER.z) + 0.12);
  }
  const segments: Array<[number, number, number, number, number]> = [
    [0, 76, 0, VILLAGE_CENTER.z, 3.4],
    [-24, 34, 24, 34, 2.6],
    [-16, 22, -7, 11, 2],
    [16, 20, 8, 10, 2],
    ...VILLAGE_HOUSES.map((house) => {
      const door = rotateLocal(house, 0, 3.4);
      return [door.x, door.z, VILLAGE_CENTER.x, VILLAGE_CENTER.z, 1.7] as
        [number, number, number, number, number];
    }),
  ];
  for (const [x1, z1, x2, z2, width] of segments) {
    const length = Math.hypot(x2 - x1, z2 - z1);
    const steps = Math.max(1, Math.ceil(length / 3));
    for (let i = 0; i < steps; i++) {
      const t = (i + 0.5) / steps;
      const mx = x1 + (x2 - x1) * t;
      const mz = z1 + (z2 - z1) * t;
      // Caixa do trecho: meia-largura e meio-comprimento (+folga).
      const along = ((x - mx) * (x2 - x1) + (z - mz) * (z2 - z1)) / length;
      const across = Math.abs(
        (x - mx) * (z2 - z1) - (z - mz) * (x2 - x1),
      ) / length;
      if (Math.abs(along) <= length / steps / 2 + 0.13
        && across <= width / 2) {
        consider(terrainHeight(mx, mz) + 0.09);
      }
    }
  }
  return best;
}

/** Clareiras para vegetação/fontes não nascerem dentro da vila. */
export function villageClearings(): Clearing[] {
  return [
    { x: VILLAGE_CENTER.x, z: VILLAGE_CENTER.z, radius: 10, feather: 6 },
    ...VILLAGE_HOUSES.map((house) => ({
      x: house.x, z: house.z, radius: 6.4 * house.scale, feather: 5,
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
  return {
    x: house.x + (lx * cos + lz * sin) * house.scale,
    z: house.z + (-lx * sin + lz * cos) * house.scale,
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
  interface PathBox {
    x: number; z: number; top: number; yaw: number;
    halfWidth: number; halfLength: number;
  }
  const pathGroups: Array<{
    minX: number; maxX: number; minZ: number; maxZ: number;
    boxes: PathBox[];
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
    x: number; z: number; top: number; index: number;
  }> = [];
  const barrelSpecs: Array<{
    x: number; z: number; top: number; index: number;
  }> = [];
  const burnPoses = new Map<string, {
    pivot: { x: number; y: number; z: number };
    sag: number; tiltX: number; tiltZ: number;
  }>();

  const pathSegment = (
    x1: number, z1: number, x2: number, z2: number, width = 2.6,
  ): void => {
    const length = Math.hypot(x2 - x1, z2 - z1);
    const steps = Math.max(1, Math.ceil(length / 3));
    const group = {
      minX: Math.min(x1, x2) - width,
      maxX: Math.max(x1, x2) + width,
      minZ: Math.min(z1, z2) - width,
      maxZ: Math.max(z1, z2) + width,
      boxes: [] as PathBox[],
    };
    pathGroups.push(group);
    for (let i = 0; i < steps; i++) {
      const t = (i + 0.5) / steps;
      const x = x1 + (x2 - x1) * t;
      const z = z1 + (z2 - z1) * t;
      const yaw = Math.atan2(x2 - x1, z2 - z1);
      const top = terrainHeight(x, z) + 0.09;
      group.boxes.push({
        x, z, top, yaw,
        halfWidth: width / 2,
        halfLength: (length / steps + 0.25) / 2,
      });
      batch.box(
        'path', width, 0.09, length / steps + 0.25,
        x, top - 0.045, z, 0, yaw, 0,
      );
    }
  };

  // Praça e caminhos: porto → praça → casas.
  batch.cyl(
    'plaza', 7.2, 7.5, 0.14,
    VILLAGE_CENTER.x, plazaY + 0.05,
    VILLAGE_CENTER.z, 0, 0, 0, 20,
  );
  pathSegment(0, 76, 0, VILLAGE_CENTER.z, 3.4);
  pathSegment(-24, 34, 24, 34, 2.6);
  pathSegment(-16, 22, -7, 11, 2);
  pathSegment(16, 20, 8, 10, 2);
  for (const house of VILLAGE_HOUSES) {
    const door = rotateLocal(house, 0, 3.4);
    pathSegment(door.x, door.z, VILLAGE_CENTER.x, VILLAGE_CENTER.z, 1.7);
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
  for (const [stallIndex, [x, z, rot, cloth]] of ([
    [-5.5, 29, 0.5, 'clothA'], [5.5, 29, -0.5, 'clothB'],
    [-5.5, 40, 2.6, 'clothB'], [5.5, 40, -2.6, 'clothA'],
  ] as const).entries()) {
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
  for (const [x, z] of [[-7, 27], [7, 27], [-7, 42], [7, 42], [0, 58], [0, 70]] as const) {
    const y = terrainHeight(x, z);
    lampSpecs.push({ x, z, y });
    batch.cyl('woodDark', 0.07, 0.1, 3.0, x, y + 1.5, z);
    // Lampião do poste: vidro apagado de dia, aceso à noite (v16).
    batch.box('lampGlow', 0.42, 0.55, 0.42, x, y + 3.15, z);
    batch.cone('woodDark', 0.42, 0.35, x, y + 3.58, z, 0, Math.PI / 4, 0, 4);
    colliders.push({ x, z, radius: 0.22, topY: y + 3 });
  }
  yield;

  // Casas entráveis: parede com vão de porta e de janela, piso,
  // telhado de duas águas, varanda, chaminé e mobília simples.
  // Parte das casas tem lampião interno de verdade (v16); as
  // outras ficam escuras à noite — janela acesa só onde há luz.
  const LIT_HOUSES = new Set([0, 2, 3, 5, 7, 8]);
  const litHouses: boolean[] = [];
  const interiorLights: Array<{
    light: THREE.PointLight; x: number; z: number; houseIndex: number;
  }> = [];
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
      lx: number, ly: number, lz: number, rz = 0,
    ): void => {
      const p = at(lx, ly, lz);
      batch.box(mat, sx * s, sy * s, sz * s, p.x, p.y, p.z, 0, house.rot, rz);
    };
    // Fundação e piso.
    boxLocal('stone', 5.7, 0.45, 4.9, 0, -0.05, 0);
    boxLocal('woodPale', 5.4, 0.16, 4.6, 0, 0.16, 0);
    // Fundo inteiro; frente e laterais com vão de janela de
    // verdade (v16): a luz de dentro sai pelo vidro e o
    // interior se lê de fora — nada de caixa amarela colada.
    boxLocal(wall, 5.4, 2.55, 0.24, 0, 1.48, -2.18);
    // Frente: porta no meio, janela de cada lado (centro ±1,72,
    // vão 0,85×0,95 com centro a 1,65 do piso).
    for (const sign of [-1, 1]) {
      boxLocal(wall, 0.55, 2.55, 0.24, sign * 2.42, 1.48, 2.18);
      boxLocal(wall, 0.55, 2.55, 0.24, sign * 1.02, 1.48, 2.18);
      boxLocal(wall, 0.85, 0.97, 0.24, sign * 1.72, 0.69, 2.18);
      boxLocal(wall, 0.85, 0.63, 0.24, sign * 1.72, 2.44, 2.18);
    }
    boxLocal(wall, 1.5, 0.5, 0.24, 0, 2.52, 2.18);
    // Laterais: uma janela em cada (vão 0,95×0,85, centro 1,65).
    for (const [sign, wz] of [[-1, 0.4], [1, -0.4]] as const) {
      const x = sign * 2.58;
      const z0 = -2.3;
      const z1 = 2.3;
      const w0 = wz - 0.475;
      const w1 = wz + 0.475;
      boxLocal(wall, 0.24, 2.55, w0 - z0, x, 1.48, (z0 + w0) / 2);
      boxLocal(wall, 0.24, 2.55, z1 - w1, x, 1.48, (w1 + z1) / 2);
      boxLocal(wall, 0.24, 1.02, 0.95, x, 0.72, wz);
      boxLocal(wall, 0.24, 0.68, 0.95, x, 2.42, wz);
    }
    // Vigas de canto e lintel.
    for (const [lx, lz] of [[-2.58, -2.18], [2.58, -2.18], [-2.58, 2.18], [2.58, 2.18]] as const) {
      boxLocal('woodDark', 0.3, 2.8, 0.3, lx, 1.55, lz);
    }
    boxLocal('woodDark', 1.7, 0.22, 0.34, 0, 2.32, 2.2);
    // Janela completa no vão: moldura, travessas em cruz e
    // vidro fino no plano da parede. O vidro é o da luz real
    // da casa — aceso à noite só onde há lampião dentro.
    const glass: MatKey = lit ? 'windowLit' : 'windowDark';
    const windowFront = (cx: number): void => {
      boxLocal('woodDark', 1.03, 0.1, 0.34, cx, 2.17, 2.18);
      boxLocal('woodDark', 1.03, 0.1, 0.38, cx, 1.13, 2.18);
      boxLocal('woodDark', 0.1, 1.14, 0.34, cx - 0.47, 1.65, 2.18);
      boxLocal('woodDark', 0.1, 1.14, 0.34, cx + 0.47, 1.65, 2.18);
      boxLocal('woodDark', 0.055, 0.95, 0.07, cx, 1.65, 2.18);
      boxLocal('woodDark', 0.85, 0.055, 0.07, cx, 1.65, 2.18);
      boxLocal(glass, 0.85, 0.95, 0.04, cx, 1.65, 2.18);
    };
    const windowSide = (sign: number, wz: number): void => {
      const x = sign * 2.58;
      boxLocal('woodDark', 0.34, 0.1, 1.13, x, 2.12, wz);
      boxLocal('woodDark', 0.38, 0.1, 1.13, x, 1.18, wz);
      boxLocal('woodDark', 0.34, 1.04, 0.1, x, 1.65, wz - 0.52);
      boxLocal('woodDark', 0.34, 1.04, 0.1, x, 1.65, wz + 0.52);
      boxLocal('woodDark', 0.07, 0.85, 0.055, x, 1.65, wz);
      boxLocal('woodDark', 0.07, 0.055, 0.95, x, 1.65, wz);
      boxLocal(glass, 0.04, 0.85, 0.95, x, 1.65, wz);
    };
    windowFront(-1.72);
    windowFront(1.72);
    windowSide(-1, 0.4);
    windowSide(1, -0.4);
    // Lampião interno pendurado (só nas casas acesas): a fonte
    // visível da luz que a janela mostra à noite.
    if (lit) {
      const lampAt = at(-0.55, 2.18, -0.15);
      const cordAt = at(-0.55, 2.62, -0.15);
      batch.cyl(
        'woodDark', 0.02 * s, 0.02 * s, 0.55 * s,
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
      const light = new THREE.PointLight(0xffa54d, 0, 11, 1.7);
      light.position.set(lampAt.x, lampAt.y, lampAt.z);
      light.visible = false;
      group.add(light);
      interiorLights.push({ light, x: house.x, z: house.z, houseIndex });
    }
    // Telhado de duas águas com beiral e cumeeira.
    boxLocal(roof, 3.45, 0.18, 5.35, -1.48, 3.42, 0, 0.62);
    boxLocal(roof, 3.45, 0.18, 5.35, 1.48, 3.42, 0, -0.62);
    boxLocal('woodDark', 0.28, 0.24, 5.45, 0, 4.28, 0);
    // Chaminé de pedra.
    boxLocal('stone', 0.62, 1.7, 0.62, 1.65, 3.85, -1.15);
    // Varanda da frente com postes e degrau.
    boxLocal('wood', 4.6, 0.16, 1.25, 0, 0.18, 2.85);
    boxLocal(roof, 4.9, 0.12, 1.55, 0, 2.72, 2.95);
    for (const lx of [-2.05, 2.05]) {
      const p = at(lx, 1.35, 3.35);
      batch.cyl('woodDark', 0.08 * s, 0.1 * s, 2.5 * s, p.x, p.y, p.z);
    }
    boxLocal('woodPale', 1.7, 0.14, 0.7, 0, -0.02, 3.75);
    // Mobília simples dentro: mesa, cama e caixote.
    boxLocal('wood', 1.5, 0.12, 0.9, -1.35, 0.82, -1.1);
    boxLocal('woodDark', 0.14, 0.72, 0.14, -1.95, 0.45, -1.42);
    boxLocal('woodDark', 0.14, 0.72, 0.14, -0.75, 0.45, -1.42);
    boxLocal('woodDark', 0.14, 0.72, 0.14, -1.95, 0.45, -0.78);
    boxLocal('woodDark', 0.14, 0.72, 0.14, -0.75, 0.45, -0.78);
    boxLocal('clothB', 1.15, 0.28, 2.25, 1.65, 0.48, -0.75);
    boxLocal('woodPale', 0.75, 0.75, 0.75, 1.85, 0.58, 1.35);
    finishEntity(`vila:casa:${houseIndex}`);
    // Horta cercada ao lado (base para plantio futuro).
    const garden = rotateLocal(house, -4.3, 0.6);
    const gy = terrainHeight(garden.x, garden.z);
    houseFloors[houseIndex].gardenTop = gy + 0.18;
    batch.box('soil', 2.8 * s, 0.18, 2.1 * s, garden.x, gy + 0.09, garden.z, 0, house.rot, 0);
    for (let i = 0; i < 6; i++) {
      const p = rotateLocal(house, -5.25 + (i % 3) * 0.95, 0.05 + Math.floor(i / 3) * 1.05);
      batch.cone('leaf', 0.34 * s, 0.72 * s, p.x, terrainHeight(p.x, p.z) + 0.42 * s, p.z);
    }
    // Colisores da casa (world.ts): paredes/mobília sólidos,
    // porta livre para o jogador e fechada só para bicho.
    const houseColliders = villageHouseColliders(house, floorY);
    colliders.push(...houseColliders);
    registerColliders(`vila:casa:${houseIndex}`, houseColliders);
    const door = rotateLocal(house, 0, 3.1);
    houseDoors.push(new THREE.Vector3(door.x, floorY + 1.25 * s, door.z));
    yield;
  }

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
  for (const [crateIndex, [x, z, y]] of ([
    [-3.8, 72, 0], [-3.8, 73.3, 0], [-3.7, 72.6, 0.95],
    [3.9, 74, 0], [4.1, 82, 0], [-4.0, 86, 0],
  ] as const).entries()) {
    const baseY = z > 78 ? deckY + 0.1 : terrainHeight(x, z);
    startEntity(`vila:caixa:${crateIndex}`);
    crateSpecs.push({ x, z, top: baseY + 1.055 + y, index: crateIndex });
    batch.box('woodPale', 1.05, 1.05, 1.05, x, baseY + 0.53 + y, z, 0, x * 0.3, 0);
    finishEntity(`vila:caixa:${crateIndex}`);
    const crateCollider = { x, z, radius: 0.72, topY: baseY + 1.1 + y };
    colliders.push(crateCollider);
    registerColliders(`vila:caixa:${crateIndex}`, [crateCollider]);
  }
  for (const [barrelIndex, [x, z]] of ([
    [4.2, 70], [4.9, 71.2], [-4.3, 90], [4.3, 94],
  ] as const).entries()) {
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

    // Praça: topo plano r≤7,2 e saia inclinada até a base 7,5.
    const plazaDist = Math.hypot(x - VILLAGE_CENTER.x, z - VILLAGE_CENTER.z);
    if (plazaDist <= 7.5) {
      const drop = plazaDist <= 7.2
        ? 0 : ((plazaDist - 7.2) / 0.3) * 0.14;
      add(plazaY + 0.12 - drop, 'praca');
    }
    // Calçadas/caminhos: a caixa exata de cada trecho desenhado.
    for (const group of pathGroups) {
      if (x < group.minX || x > group.maxX
        || z < group.minZ || z > group.maxZ) continue;
      for (const box of group.boxes) {
        if (inRect(box.x, box.z, box.yaw, box.halfWidth, box.halfLength)) {
          add(box.top, 'calcada');
        }
      }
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
    // Casas e hortas: cada peça com seu topo, na coordenada
    // local desenhada. Horta é da base (não queima com a casa).
    for (const [houseIndex, { house, floorY, gardenTop }]
      of houseFloors.entries()) {
      const dx = x - house.x;
      const dz = z - house.z;
      if (Math.hypot(dx, dz) > 8 * house.scale) continue;
      const point = local(house.x, house.z, house.rot);
      const lx = point.lx / house.scale;
      const lz = point.lz / house.scale;
      const sc = house.scale;
      const id = `vila:casa:${houseIndex}`;
      if (lx >= -5.7 && lx <= -2.9 && lz >= -0.45 && lz <= 1.65) {
        add(gardenTop, 'horta');
      }
      if (Math.abs(lx) <= 2.85 && Math.abs(lz) <= 2.45) {
        add(floorY + 0.175 * sc, 'fundacao', id);
      }
      if (Math.abs(lx) <= 2.7 && Math.abs(lz) <= 2.3) {
        add(floorY + 0.24 * sc, 'piso', id);
      }
      if (Math.abs(lx) <= 2.3 && lz >= 2.225 && lz <= 3.475) {
        add(floorY + 0.26 * sc, 'varanda', id);
      }
      if (Math.abs(lx) <= 0.85 && lz >= 3.4 && lz <= 4.1) {
        add(floorY + 0.05 * sc, 'degrau', id);
      }
      if (Math.abs(lx + 1.35) <= 0.75 && Math.abs(lz + 1.1) <= 0.45) {
        add(floorY + 0.88 * sc, 'mesa-casa', id);
      }
      if (Math.abs(lx - 1.65) <= 0.575 && Math.abs(lz + 0.75) <= 1.125) {
        add(floorY + 0.62 * sc, 'cama', id);
      }
      if (Math.abs(lx - 1.85) <= 0.375 && Math.abs(lz - 1.35) <= 0.375) {
        add(floorY + 0.955 * sc, 'caixa-casa', id);
      }
      if (Math.abs(lx) <= 2.45 && lz >= 2.175 && lz <= 3.725) {
        add(floorY + 2.78 * sc, 'telhado-varanda', id);
      }
      if (Math.abs(lx) >= 0.024 && Math.abs(lx) <= 2.936
        && Math.abs(lz) <= 2.675) {
        const roofTop = 3.42 + 0.09 / Math.cos(0.62)
          + Math.tan(0.62) * (1.48 - Math.abs(lx));
        add(floorY + roofTop * sc, 'telhado', id);
      }
      if (Math.abs(lx) <= 0.14 && Math.abs(lz) <= 2.725) {
        add(floorY + 4.4 * sc, 'cumeeira', id);
      }
      if (Math.abs(lx - 1.65) <= 0.31 && Math.abs(lz + 1.15) <= 0.31) {
        add(floorY + 4.7 * sc, 'chamine', id);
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
      if (inRect(crate.x, crate.z, crate.x * 0.3, 0.525, 0.525)) {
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
      const dx = x - house.x;
      const dz = z - house.z;
      if (Math.hypot(dx, dz) > 6 * house.scale) return false;
      const cos = Math.cos(house.rot);
      const sin = Math.sin(house.rot);
      const lx = (dx * cos - dz * sin) / house.scale;
      const lz = (dx * sin + dz * cos) / house.scale;
      return Math.abs(lx) < 2.9 && Math.abs(lz) < 2.6;
    });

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
