import * as THREE from 'three';
import type { Clearing } from './density';
import { mergeGeometries } from './geometry';
import { terrainHeight, type CircleCollider } from './island';
import {
  VILLAGE_CENTER, VILLAGE_HOUSES, VILLAGE_PORT, type VillageHouse,
} from './world';

/**
 * Vila da segunda ilha (Camada 5 · v14): praça, dez casas
 * entráveis, poço, bancas, cercas, hortas e porto de madeira para
 * atracar — base habitada para futuras melhorias (tribo, comércio,
 * plantio), sem NPC ainda. Geometria estática mesclada por
 * material: a vila inteira são poucas chamadas de desenho.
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
  window: new THREE.MeshStandardMaterial({
    color: 0xffd98a, emissive: 0xcc7a1e, emissiveIntensity: 0.75,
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

export interface Village {
  group: THREE.Group;
  colliders: CircleCollider[];
  houseCount: number;
  platformHeightAt: (x: number, z: number, feetY: number) => number | null;
  insideInterior: (x: number, z: number) => boolean;
  signPosition: THREE.Vector3;
  houseDoors: THREE.Vector3[];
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

  build(group: THREE.Group): void {
    for (const [mat, geos] of this.parts) {
      if (geos.length === 0) continue;
      const mesh = new THREE.Mesh(mergeGeometries(geos), MATS[mat]);
      mesh.castShadow = mat !== 'path' && mat !== 'plaza';
      mesh.receiveShadow = true;
      mesh.name = `vila-${mat}`;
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
  const group = new THREE.Group();
  group.name = 'vila-e-porto';
  const batch = new Batch();
  const colliders: CircleCollider[] = [];
  const houseDoors: THREE.Vector3[] = [];
  const houseFloors: Array<{
    house: VillageHouse; floorY: number;
  }> = [];

  const pathSegment = (
    x1: number, z1: number, x2: number, z2: number, width = 2.6,
  ): void => {
    const length = Math.hypot(x2 - x1, z2 - z1);
    const steps = Math.max(1, Math.ceil(length / 3));
    for (let i = 0; i < steps; i++) {
      const t = (i + 0.5) / steps;
      const x = x1 + (x2 - x1) * t;
      const z = z1 + (z2 - z1) * t;
      const yaw = Math.atan2(x2 - x1, z2 - z1);
      batch.box(
        'path', width, 0.09, length / steps + 0.25,
        x, terrainHeight(x, z) + 0.045, z, 0, yaw, 0,
      );
    }
  };

  // Praça e caminhos: porto → praça → casas.
  batch.cyl(
    'plaza', 7.2, 7.5, 0.14,
    VILLAGE_CENTER.x, terrainHeight(VILLAGE_CENTER.x, VILLAGE_CENTER.z) + 0.05,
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
    const y = terrainHeight(x, z);
    batch.cyl('stone', 1.05, 1.2, 0.95, x, y + 0.48, z, 0, 0, 0, 10);
    batch.cyl('woodDark', 0.09, 0.11, 2.3, x - 1.05, y + 1.15, z);
    batch.cyl('woodDark', 0.09, 0.11, 2.3, x + 1.05, y + 1.15, z);
    batch.cyl('wood', 0.07, 0.07, 2.3, x, y + 2.18, z, 0, 0, Math.PI / 2);
    batch.cone('roofA', 1.75, 0.85, x, y + 2.75, z, 0, Math.PI / 4, 0, 4);
    batch.cyl('woodPale', 0.34, 0.28, 0.5, x, y + 1.55, z, 0, 0, 0, 8);
    colliders.push({ x, z, radius: 1.25, topY: y + 1.0 });
  }

  // Bancas de feira e postes de lampião da praça (base p/ comércio).
  for (const [x, z, rot, cloth] of [
    [-5.5, 29, 0.5, 'clothA'], [5.5, 29, -0.5, 'clothB'],
    [-5.5, 40, 2.6, 'clothB'], [5.5, 40, -2.6, 'clothA'],
  ] as const) {
    const y = terrainHeight(x, z);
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
    colliders.push({ x, z, radius: 1.45, topY: y + 1.1 });
  }
  for (const [x, z] of [[-7, 27], [7, 27], [-7, 42], [7, 42], [0, 58], [0, 70]] as const) {
    const y = terrainHeight(x, z);
    batch.cyl('woodDark', 0.07, 0.1, 3.0, x, y + 1.5, z);
    batch.box('window', 0.42, 0.55, 0.42, x, y + 3.15, z);
    batch.cone('woodDark', 0.42, 0.35, x, y + 3.58, z, 0, Math.PI / 4, 0, 4);
    colliders.push({ x, z, radius: 0.22, topY: y + 3 });
  }

  // Casas entráveis: parede com vão de porta, piso, telhado de
  // duas águas, janela acesa, varanda, chaminé e mobília simples.
  for (const house of VILLAGE_HOUSES) {
    const s = house.scale;
    const floorY = terrainHeight(house.x, house.z) + 0.22;
    houseFloors.push({ house, floorY });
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
    // Fundo e laterais inteiros; frente com vão de porta no meio.
    boxLocal(wall, 5.4, 2.55, 0.24, 0, 1.48, -2.18);
    boxLocal(wall, 0.24, 2.55, 4.6, -2.58, 1.48, 0);
    boxLocal(wall, 0.24, 2.55, 4.6, 2.58, 1.48, 0);
    boxLocal(wall, 1.95, 2.55, 0.24, -1.72, 1.48, 2.18);
    boxLocal(wall, 1.95, 2.55, 0.24, 1.72, 1.48, 2.18);
    boxLocal(wall, 1.5, 0.5, 0.24, 0, 2.52, 2.18);
    // Vigas de canto e lintel.
    for (const [lx, lz] of [[-2.58, -2.18], [2.58, -2.18], [-2.58, 2.18], [2.58, 2.18]] as const) {
      boxLocal('woodDark', 0.3, 2.8, 0.3, lx, 1.55, lz);
    }
    boxLocal('woodDark', 1.7, 0.22, 0.34, 0, 2.32, 2.2);
    // Janelas acesas na frente e nas laterais.
    boxLocal('window', 0.85, 0.95, 0.08, -1.72, 1.65, 2.33);
    boxLocal('window', 0.85, 0.95, 0.08, 1.72, 1.65, 2.33);
    boxLocal('window', 0.08, 0.85, 0.95, -2.73, 1.65, 0.4);
    boxLocal('window', 0.08, 0.85, 0.95, 2.73, 1.65, -0.4);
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
    // Horta cercada ao lado (base para plantio futuro).
    const garden = rotateLocal(house, -4.3, 0.6);
    const gy = terrainHeight(garden.x, garden.z);
    batch.box('soil', 2.8 * s, 0.18, 2.1 * s, garden.x, gy + 0.09, garden.z, 0, house.rot, 0);
    for (let i = 0; i < 6; i++) {
      const p = rotateLocal(house, -5.25 + (i % 3) * 0.95, 0.05 + Math.floor(i / 3) * 1.05);
      batch.cone('leaf', 0.34 * s, 0.72 * s, p.x, terrainHeight(p.x, p.z) + 0.42 * s, p.z);
    }
    // Colisores das paredes (vão da porta livre).
    const wallCollider = (lx: number, lz: number, radius = 0.42): void => {
      const p = rotateLocal(house, lx, lz);
      colliders.push({
        x: p.x, z: p.z, radius: radius * s,
        topY: floorY + 2.75 * s,
      });
    };
    for (let lx = -2.4; lx <= 2.41; lx += 0.8) wallCollider(lx, -2.18);
    for (let lz = -1.8; lz <= 1.81; lz += 0.9) {
      wallCollider(-2.58, lz);
      wallCollider(2.58, lz);
    }
    for (const lx of [-2.3, -1.55, 1.55, 2.3]) wallCollider(lx, 2.18);
    const door = rotateLocal(house, 0, 3.1);
    houseDoors.push(new THREE.Vector3(door.x, floorY + 1.25 * s, door.z));
  }

  // Porto: píer de madeira sobre a água, postes, defensas,
  // caixas, barris e placa — atracar ao lado e subir pela rampa.
  const port = VILLAGE_PORT;
  const deckY = port.deckY;
  for (let z = port.landZ; z <= port.seaZ; z += 1.55) {
    const y = z < 76
      ? Math.max(deckY, terrainHeight(0, z) + 0.32)
      : deckY;
    batch.box('woodPale', port.halfWidth * 2, 0.18, 1.42, port.x, y, z);
  }
  for (const side of [-1, 1]) {
    batch.box(
      'woodDark', 0.28, 0.3, port.seaZ - port.landZ + 2,
      port.x + side * (port.halfWidth - 0.18), deckY - 0.22,
      (port.landZ + port.seaZ) / 2,
    );
    for (let z = 68; z <= port.seaZ; z += 5.2) {
      batch.cyl(
        'woodDark', 0.17, 0.2, 2.5,
        port.x + side * (port.halfWidth - 0.25), deckY - 0.85, z,
      );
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
    }
  }
  // Rampa da praia para o convés do píer.
  batch.box('wood', 3.6, 0.16, 7.5, 0, 0.72, 68.5, -0.1, 0, 0);
  // Caixas e barris do porto.
  for (const [x, z, y] of [
    [-3.8, 72, 0], [-3.8, 73.3, 0], [-3.7, 72.6, 0.95],
    [3.9, 74, 0], [4.1, 82, 0], [-4.0, 86, 0],
  ] as const) {
    const baseY = z > 78 ? deckY + 0.1 : terrainHeight(x, z);
    batch.box('woodPale', 1.05, 1.05, 1.05, x, baseY + 0.53 + y, z, 0, x * 0.3, 0);
    colliders.push({ x, z, radius: 0.72, topY: baseY + 1.1 + y });
  }
  for (const [x, z] of [[4.2, 70], [4.9, 71.2], [-4.3, 90], [4.3, 94]] as const) {
    const baseY = z > 78 ? deckY + 0.1 : terrainHeight(x, z);
    batch.cyl('wood', 0.46, 0.46, 1.05, x, baseY + 0.53, z, 0, 0, 0, 9);
    batch.cyl('woodDark', 0.49, 0.49, 0.12, x, baseY + 0.88, z, 0, 0, 0, 9);
    colliders.push({ x, z, radius: 0.55, topY: baseY + 1.05 });
  }
  // Placa do porto.
  const signX = 3.4;
  const signZ = 66;
  const signY = terrainHeight(signX, signZ);
  batch.cyl('woodDark', 0.09, 0.12, 2.7, signX, signY + 1.35, signZ);
  batch.box('woodPale', 2.1, 0.62, 0.1, signX, signY + 2.35, signZ, 0, -0.35, 0);
  batch.box('wood', 1.7, 0.45, 0.1, signX, signY + 1.68, signZ, 0, 0.3, 0);
  colliders.push({ x: signX, z: signZ, radius: 0.25, topY: signY + 2.7 });
  const signPosition = new THREE.Vector3(signX, signY + 2.0, signZ);

  batch.build(group);

  const platformHeightAt = (
    x: number, z: number, feetY: number,
  ): number | null => {
    const candidates: number[] = [];
    // Convés do píer e rampa.
    if (Math.abs(x - port.x) <= port.halfWidth
      && z >= port.landZ - 1 && z <= port.seaZ + 0.8) {
      candidates.push(z < 72 ? Math.max(deckY, terrainHeight(0, z) + 0.4) : deckY + 0.1);
    }
    // Piso e varanda das casas.
    for (const { house, floorY } of houseFloors) {
      const dx = x - house.x;
      const dz = z - house.z;
      if (Math.hypot(dx, dz) > 6.5 * house.scale) continue;
      const cos = Math.cos(house.rot);
      const sin = Math.sin(house.rot);
      const lx = (dx * cos - dz * sin) / house.scale;
      const lz = (dx * sin + dz * cos) / house.scale;
      if (Math.abs(lx) <= 2.7 && lz >= -2.3 && lz <= 3.5) {
        candidates.push(floorY + 0.24 * house.scale);
      }
      // Telhado alcançável de cima, sem teleporte de dentro.
      if (Math.abs(lx) <= 3.0 && Math.abs(lz) <= 2.75) {
        candidates.push(floorY + (4.3 - Math.abs(lx) * 0.62) * house.scale);
      }
    }
    const reachable = candidates.filter((y) => y <= feetY + 0.68);
    return reachable.length > 0 ? Math.max(...reachable) : null;
  };

  const insideInterior = (x: number, z: number): boolean =>
    houseFloors.some(({ house }) => {
      const dx = x - house.x;
      const dz = z - house.z;
      if (Math.hypot(dx, dz) > 6 * house.scale) return false;
      const cos = Math.cos(house.rot);
      const sin = Math.sin(house.rot);
      const lx = (dx * cos - dz * sin) / house.scale;
      const lz = (dx * sin + dz * cos) / house.scale;
      return Math.abs(lx) < 2.9 && Math.abs(lz) < 2.6;
    });

  return {
    group,
    colliders,
    houseCount: VILLAGE_HOUSES.length,
    platformHeightAt,
    insideInterior,
    signPosition,
    houseDoors,
  };
}
