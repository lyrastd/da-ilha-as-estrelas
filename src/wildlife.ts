import * as THREE from 'three';
import {
  ANIMAL_POPULATION_VERSION, HOLE_CELL, HOLE_MAX_LEVEL, SPECIES,
  SPECIES_LIST, TRAP_LEVEL,
  buriedSpots, diggableSoil, fleeRadius, habitatOk, holeCellAt, holeCenter,
  holeDepression, holeKey, huntDamage, initialAnimalSpots, populationHealth,
  type BuriedSpot, type HoleCell, type Species,
} from './animals';
import { CONFIG } from './config';
import { mergeGeometries } from './geometry';
import { deformTerrain, terrainHeight, terrainSlope } from './island';
import { ITEM_META, type ItemId, type ToolKind } from './items';
import { clamp, lerp, makeRng } from './noise';

/**
 * Camada 4 — animais e pá no mundo.
 *
 * Cinco espécies low poly procedural (caranguejo, gaivota,
 * tartaruga, porco do mato e peixe), comportamento por estado:
 * pastar/andar, perceber o jogador conforme a velocidade dele
 * (correr espanta de longe), fugir do jeito da espécie —
 * caranguejo de lado para a água, gaivota levantando voo, peixe
 * para o fundo. Nada de random fingindo vida: o estado sai da
 * distância, da velocidade e do habitat. Nascem e reciclam fora
 * da vista, como as nuvens.
 *
 * Caça pelo golpe da ferramenta equipada (mira e alcance);
 * carcaça é fonte por partes (carne/couro/osso/pena, uma coleta
 * por vez) e o animal renasce longe depois. A pá cava em grade
 * de células só em solo macio: buraco deforma a malha do terreno
 * e o apoio lê a mesma depressão, fosso fundo prende bicho
 * pequeno e cavar a célula certa desenterra o que foi soterrado.
 */

export interface SavedCarcass {
  species: Species;
  x: number;
  z: number;
  rot: number;
  parts: ItemId[];
  expiresAt: number;
}

export interface Layer4Save {
  holes?: HoleCell[];
  buriedTaken?: number[];
  carcasses?: SavedCarcass[];
  /** Distribuição da população em que o save foi gravado. */
  populationVersion?: number;
}

export interface Layer4Callbacks {
  gainItem: (id: ItemId) => void;
  popup: (text: string, icon?: string) => void;
  discover: (key: string) => void;
  save: () => void;
}

export interface AimedLayer4 {
  label: string;
  action: () => void;
}

type AnimalState =
  | 'pastar' | 'andar' | 'fugir' | 'voar' | 'preso' | 'morto' | 'sumido';

interface Animal {
  species: Species;
  group: THREE.Group;
  material: THREE.MeshStandardMaterial;
  parts: Record<string, THREE.Object3D>;
  heading: number;
  state: AnimalState;
  hp: number;
  timer: number;
  target: { x: number; z: number };
  phase: number;
  scale: number;
  rng: () => number;
  flashT: number;
  respawnAt: number;
  carcassParts: ItemId[];
  expiresAt: number;
  flyHeight: number;
  wounded: boolean;
}

const tmpVec = new THREE.Vector3();

/** Pinta todos os vértices de uma geometria (cor facetada). */
function paint(geo: THREE.BufferGeometry, color: number): THREE.BufferGeometry {
  const c = new THREE.Color(color);
  const count = (geo.attributes.position as THREE.BufferAttribute).count;
  const colors = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) {
    colors[i * 3] = c.r;
    colors[i * 3 + 1] = c.g;
    colors[i * 3 + 2] = c.b;
  }
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  return geo;
}

type PartSpec = [
  geo: THREE.BufferGeometry, color: number,
  x: number, y: number, z: number,
  rx?: number, ry?: number, rz?: number,
  sx?: number, sy?: number, sz?: number,
];

function mergedMesh(specs: PartSpec[], mat: THREE.Material): THREE.Mesh {
  const geos = specs.map(([geo, color, x, y, z, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1]) => {
    const m = new THREE.Matrix4().compose(
      new THREE.Vector3(x, y, z),
      new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)),
      new THREE.Vector3(sx, sy, sz),
    );
    geo.applyMatrix4(m);
    return paint(geo, color);
  });
  const mesh = new THREE.Mesh(mergeGeometries(geos), mat);
  mesh.castShadow = true;
  return mesh;
}

const sph = (r: number) => new THREE.SphereGeometry(r, 7, 5);
const cone = (r: number, h: number) => new THREE.ConeGeometry(r, h, 6);
const cyl = (r1: number, r2: number, h: number) => new THREE.CylinderGeometry(r1, r2, h, 6);
const box = (x: number, y: number, z: number) => new THREE.BoxGeometry(x, y, z);

/**
 * Modelo low poly de cada espécie, cabeça para +Z, origem no chão
 * (peixe: origem no centro do corpo). Poucos meshes por bicho:
 * corpo mesclado + partes que animam (pernas, asas, cauda).
 */
function buildAnimalModel(
  species: Species,
  mat: THREE.Material,
): { group: THREE.Group; parts: Record<string, THREE.Object3D> } {
  const group = new THREE.Group();
  const parts: Record<string, THREE.Object3D> = {};
  const add = (name: string, mesh: THREE.Object3D, x = 0, y = 0, z = 0) => {
    mesh.position.set(x, y, z);
    group.add(mesh);
    parts[name] = mesh;
    return mesh;
  };
  switch (species) {
    case 'caranguejo': {
      add('body', mergedMesh([
        [sph(0.3), 0xd95f3d, 0, 0.2, 0, 0, 0, 0, 1.25, 0.55, 0.95],
        [sph(0.2), 0xe87a4e, 0, 0.28, 0.05, 0, 0, 0, 1.15, 0.5, 0.85],
        [cyl(0.02, 0.02, 0.16), 0xb34a2e, -0.09, 0.38, 0.2, 0.3],
        [cyl(0.02, 0.02, 0.16), 0xb34a2e, 0.09, 0.38, 0.2, 0.3],
        [sph(0.045), 0x2e1a12, -0.1, 0.47, 0.24],
        [sph(0.045), 0x2e1a12, 0.1, 0.47, 0.24],
        // Garras grandes na frente.
        [sph(0.16), 0xe87a4e, -0.33, 0.2, 0.28, 0, 0.4, 0, 0.8, 0.9, 1.25],
        [sph(0.16), 0xe87a4e, 0.33, 0.2, 0.28, 0, -0.4, 0, 0.8, 0.9, 1.25],
        [cone(0.09, 0.24), 0xf09a6a, -0.38, 0.22, 0.46, 1.2, 0, 0.4],
        [cone(0.09, 0.24), 0xf09a6a, 0.38, 0.22, 0.46, 1.2, 0, -0.4],
      ], mat));
      for (const side of [-1, 1]) {
        const legs: PartSpec[] = [];
        for (let i = 0; i < 3; i++) {
          legs.push([
            cyl(0.028, 0.016, 0.34), 0xc24e30,
            side * 0.38, 0.1, 0.12 - i * 0.16, 0, 0, side * 1.15,
          ]);
        }
        add(side < 0 ? 'legL' : 'legR', mergedMesh(legs, mat), side * 0.1, 0.05, 0);
      }
      break;
    }
    case 'gaivota': {
      add('body', mergedMesh([
        [sph(0.24), 0xdfe8ec, 0, 0.3, 0, 0, 0, 0, 0.85, 0.8, 1.5],
        [sph(0.22), 0x8fa8b8, 0, 0.4, -0.08, 0, 0, 0, 0.8, 0.55, 1.35],
        [sph(0.14), 0xf7fafc, 0, 0.46, 0.34],
        [cone(0.05, 0.26), 0xe8a33d, 0, 0.44, 0.55, Math.PI / 2],
        [sph(0.028), 0x22303a, -0.09, 0.52, 0.42],
        [sph(0.028), 0x22303a, 0.09, 0.52, 0.42],
        [box(0.24, 0.04, 0.3), 0x8fa8b8, 0, 0.34, -0.42, -0.25],
        [cyl(0.018, 0.018, 0.24), 0xe8a33d, -0.09, 0.12, 0.02],
        [cyl(0.018, 0.018, 0.24), 0xe8a33d, 0.09, 0.12, 0.02],
        [box(0.12, 0.03, 0.18), 0xe8a33d, -0.09, 0.02, 0.06],
        [box(0.12, 0.03, 0.18), 0xe8a33d, 0.09, 0.02, 0.06],
      ], mat));
      for (const side of [-1, 1]) {
        const wing = mergedMesh([
          [box(0.85, 0.035, 0.34), 0xa9bfcc, side * 0.45, 0, -0.02, 0, side * -0.12, 0],
          [box(0.5, 0.03, 0.26), 0x74909f, side * 0.95, 0, -0.1, 0, side * -0.3, 0],
        ], mat);
        const wingMesh = add(side < 0 ? 'wingL' : 'wingR', wing, side * 0.16, 0.42, 0.02);
        wingMesh.rotation.z = side * -0.95;
      }
      break;
    }
    case 'tartaruga': {
      add('body', mergedMesh([
        [sph(0.52), 0x5d8a4a, 0, 0.3, 0, 0, 0, 0, 1, 0.58, 1.18],
        [sph(0.4), 0x7fae5e, 0, 0.42, 0, 0, 0, 0, 0.95, 0.5, 1.1],
        [sph(0.2), 0x4c7a3c, 0, 0.52, 0.12, 0, 0, 0, 1, 0.45, 1],
        [sph(0.15), 0x6a9a52, -0.24, 0.47, -0.28, 0, 0, 0, 1, 0.45, 1],
        [sph(0.15), 0x6a9a52, 0.24, 0.47, -0.28, 0, 0, 0, 1, 0.45, 1],
        [sph(0.15), 0x8ab86a, 0, 0.28, 0.68, 0, 0, 0, 0.85, 0.8, 1],
        [sph(0.03), 0x22301a, -0.09, 0.34, 0.78],
        [sph(0.03), 0x22301a, 0.09, 0.34, 0.78],
      ], mat));
      for (const side of [-1, 1]) {
        const flipper = mergedMesh([
          [sph(0.2), 0x7fae5e, side * 0.18, 0, 0.3, 0, side * 0.5, 0, 1.25, 0.32, 0.8],
          [sph(0.17), 0x7fae5e, side * 0.16, 0, -0.42, 0, side * -0.5, 0, 1.2, 0.32, 0.75],
        ], mat);
        add(side < 0 ? 'legL' : 'legR', flipper, side * 0.3, 0.14, 0);
      }
      break;
    }
    case 'porco': {
      add('body', mergedMesh([
        [sph(0.52), 0x7a5a44, 0, 0.62, 0, 0, 0, 0, 0.92, 0.88, 1.3],
        [sph(0.4), 0x8a6a50, 0, 0.78, -0.1, 0, 0, 0, 0.95, 0.75, 1.2],
        [sph(0.34), 0x8a6a50, 0, 0.66, 0.68, 0, 0, 0, 0.9, 0.9, 1],
        [cyl(0.15, 0.19, 0.3), 0xc49a8a, 0, 0.58, 1.02, Math.PI / 2],
        [cone(0.11, 0.26), 0x6e4c36, -0.2, 0.98, 0.58, -0.3, 0, 0.35],
        [cone(0.11, 0.26), 0x6e4c36, 0.2, 0.98, 0.58, -0.3, 0, -0.35],
        [cone(0.035, 0.2), 0xf2e4c8, -0.17, 0.52, 1.05, 0.7, 0, 0.5],
        [cone(0.035, 0.2), 0xf2e4c8, 0.17, 0.52, 1.05, 0.7, 0, -0.5],
        [sph(0.04), 0x2e2018, -0.2, 0.76, 0.88],
        [sph(0.04), 0x2e2018, 0.2, 0.76, 0.88],
        [cyl(0.03, 0.015, 0.4), 0x6e4c36, 0, 0.78, -0.72, 0.9],
      ], mat));
      for (const [name, z] of [['legF', 0.42], ['legB', -0.45]] as const) {
        add(name, mergedMesh([
          [cyl(0.09, 0.07, 0.52), 0x6e4c36, -0.28, -0.26, 0],
          [cyl(0.09, 0.07, 0.52), 0x6e4c36, 0.28, -0.26, 0],
          [box(0.15, 0.09, 0.2), 0x4c3423, -0.28, -0.52, 0.03],
          [box(0.15, 0.09, 0.2), 0x4c3423, 0.28, -0.52, 0.03],
        ], mat), 0, 0.56, z);
      }
      break;
    }
    case 'peixe': {
      add('body', mergedMesh([
        [sph(0.3), 0x2f9ec4, 0, 0, 0, 0, 0, 0, 0.55, 0.85, 1.6],
        [sph(0.22), 0x8fc6de, 0, -0.06, 0.12, 0, 0, 0, 0.5, 0.7, 1.3],
        [cone(0.14, 0.3), 0xe87a3d, 0, 0.24, -0.05, -0.5, 0, 0, 0.25, 1, 1],
        [sph(0.04), 0x17384a, -0.13, 0.07, 0.34],
        [sph(0.04), 0x17384a, 0.13, 0.07, 0.34],
        [cone(0.11, 0.26), 0xe87a3d, -0.18, -0.08, 0.05, 0, 0, 1.1, 0.3, 1, 1],
        [cone(0.11, 0.26), 0xe87a3d, 0.18, -0.08, 0.05, 0, 0, -1.1, 0.3, 1, 1],
      ], mat));
      const tail = mergedMesh([
        [cone(0.26, 0.42), 0xe87a3d, 0, 0, -0.2, -Math.PI / 2, 0, 0, 0.18, 1, 1],
      ], mat);
      add('tail', tail, 0, 0, -0.42);
      break;
    }
  }
  return { group, parts };
}

export class Wildlife {
  readonly group = new THREE.Group();
  private animals: Animal[] = [];
  private holes = new Map<string, HoleCell>();
  private holeGroup = new THREE.Group();
  private buried: BuriedSpot[];
  private buriedTaken = new Set<number>();
  private buriedRevealed = new Set<number>();
  private buriedGroup = new THREE.Group();
  private terrain: THREE.Mesh | null = null;
  private elapsed = 0;
  /** Save antigo ganhou a população redistribuída ao carregar. */
  populationMigrated = false;
  private populationCheckT = 0;
  private rng = makeRng(CONFIG.seed ^ 0xb1c40);

  constructor(private cb: Layer4Callbacks) {
    this.group.name = 'vida-selvagem';
    this.group.add(this.holeGroup, this.buriedGroup);
    this.buried = buriedSpots(CONFIG.seed, terrainHeight, terrainSlope);
    for (const species of SPECIES_LIST) {
      // População inicial já distribuída pelos habitats, com vida
      // visível perto da praia do spawn (a exclusão antiga de
      // 30 m deixava o bicho mais perto a 31 m e a mediana a
      // mais de 100 m — ilha vazia andando).
      const spots = initialAnimalSpots(
        species, SPECIES[species].count, CONFIG.seed,
        CONFIG.player.spawn, terrainHeight, terrainSlope,
      );
      for (let i = 0; i < SPECIES[species].count; i++) {
        this.animals.push(this.spawnAnimal(species, i, spots[i]));
      }
    }
    this.rebuildBuriedMarkers();
  }

  // --- Terreno / buracos ---------------------------------------------------

  attachTerrain(mesh: THREE.Mesh): void {
    this.terrain = mesh;
    this.deform();
  }

  private deform(): void {
    if (this.terrain) deformTerrain(this.terrain, (x, z) => this.depressionAt(x, z));
    this.rebuildHoleVisuals();
  }

  depressionAt(x: number, z: number): number {
    return holeDepression(this.holes, x, z);
  }

  /** Chão de verdade: terreno menos a depressão dos buracos. */
  groundHeightAt(x: number, z: number): number {
    return terrainHeight(x, z) - this.depressionAt(x, z);
  }

  holeLevelAt(x: number, z: number): number {
    const cell = holeCellAt(x, z);
    return this.holes.get(holeKey(cell.cx, cell.cz))?.level ?? 0;
  }

  private rebuildHoleVisuals(): void {
    this.holeGroup.clear();
    const dirtMat = new THREE.MeshStandardMaterial({
      color: 0x7a5c38, flatShading: true, roughness: 1,
    });
    const darkMat = new THREE.MeshStandardMaterial({
      color: 0x4c3822, flatShading: true, roughness: 1,
    });
    for (const hole of this.holes.values()) {
      if (hole.level <= 0) continue;
      const c = holeCenter(hole.cx, hole.cz);
      const g = new THREE.Group();
      // Terra mexida ao redor da boca: montinhos de terra tirada.
      const rng = makeRng(CONFIG.seed ^ (hole.cx * 131 + hole.cz * 17));
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2 + rng() * 0.5;
        const r = 1.05 + rng() * 0.35;
        const x = c.x + Math.cos(a) * r;
        const z = c.z + Math.sin(a) * r;
        const mound = new THREE.Mesh(
          new THREE.DodecahedronGeometry(0.3 + rng() * 0.2, 0), dirtMat,
        );
        mound.position.set(x, this.groundHeightAt(x, z) + 0.1, z);
        mound.scale.y = 0.55;
        mound.rotation.set(rng() * 3, rng() * 3, rng() * 3);
        mound.castShadow = true;
        g.add(mound);
      }
      // Fundo escuro do buraco, assentado na depressão.
      const bottom = new THREE.Mesh(new THREE.CircleGeometry(0.78, 9), darkMat);
      bottom.rotation.x = -Math.PI / 2;
      bottom.position.set(c.x, this.groundHeightAt(c.x, c.z) + 0.04, c.z);
      bottom.receiveShadow = true;
      g.add(bottom);
      this.holeGroup.add(g);
    }
  }

  /** Ponto do chão mirado (marcha do raio até cruzar o terreno). */
  private aimedGround(
    playerPos: THREE.Vector3,
    camDir: THREE.Vector3,
  ): { x: number; z: number; dist: number } | null {
    for (let d = 0.6; d <= 3.6; d += 0.15) {
      const x = playerPos.x + camDir.x * d;
      const y = playerPos.y + camDir.y * d;
      const z = playerPos.z + camDir.z * d;
      if (y <= this.groundHeightAt(x, z) + 0.05) return { x, z, dist: d };
    }
    // Olhando para frente sem mirar o chão: cava à frente dos pés.
    const flat = Math.hypot(camDir.x, camDir.z);
    if (flat < 0.05) return null;
    return {
      x: playerPos.x + (camDir.x / flat) * 1.5,
      z: playerPos.z + (camDir.z / flat) * 1.5,
      dist: 1.5,
    };
  }

  /** Rótulo do prompt da pá para o chão mirado. */
  digLabel(playerPos: THREE.Vector3, camDir: THREE.Vector3): string | null {
    const target = this.aimedGround(playerPos, camDir);
    if (!target) return null;
    const level = this.holeLevelAt(target.x, target.z);
    if (level >= HOLE_MAX_LEVEL) return 'Fosso fundo — E aterra um palmo';
    if (!diggableSoil(terrainHeight(target.x, target.z), terrainSlope(target.x, target.z))) {
      return 'Aqui a pá não morde (pedra ou água)';
    }
    return level > 0 ? 'Cavar mais fundo' : 'Cavar aqui';
  }

  /**
   * Cavar com a pá: aprofunda a célula mirada um nível, revela
   * soterrado se houver e devolve o que aconteceu. Solo duro ou
   * fosso no máximo não consome nada.
   */
  dig(playerPos: THREE.Vector3, camDir: THREE.Vector3): { ok: boolean; message: string } {
    const target = this.aimedGround(playerPos, camDir);
    if (!target) return { ok: false, message: 'Mire o chão para cavar' };
    const cell = holeCellAt(target.x, target.z);
    const center = holeCenter(cell.cx, cell.cz);
    const key = holeKey(cell.cx, cell.cz);
    const level = this.holes.get(key)?.level ?? 0;
    if (level >= HOLE_MAX_LEVEL) {
      return { ok: false, message: 'O fosso já está fundo — E aterra de volta' };
    }
    if (!diggableSoil(terrainHeight(center.x, center.z), terrainSlope(center.x, center.z))) {
      return { ok: false, message: 'Aqui a pá não morde (pedra ou água)' };
    }
    this.holes.set(key, { cx: cell.cx, cz: cell.cz, level: level + 1 });
    this.deform();
    // Soterrado nesta célula aparece no fundo.
    const spot = this.buried.find(
      (b) => !this.buriedTaken.has(b.id)
        && Math.hypot(b.x - center.x, b.z - center.z) < HOLE_CELL * 0.6,
    );
    if (spot && !this.buriedRevealed.has(spot.id)) {
      this.buriedRevealed.add(spot.id);
      this.rebuildBuriedMarkers();
      this.cb.discover('soterrado');
      this.cb.save();
      return { ok: true, message: 'Algo estava enterrado aqui!' };
    }
    if (level + 1 >= TRAP_LEVEL) this.cb.discover('fosso');
    this.cb.save();
    return {
      ok: true,
      message: level + 1 >= TRAP_LEVEL
        ? 'Fosso fundo — bicho pequeno que cair fica preso'
        : 'Buraco aberto',
    };
  }

  /** Aterrar um nível do buraco mirado (E com a pá na mão). */
  fill(playerPos: THREE.Vector3, camDir: THREE.Vector3): boolean {
    const target = this.aimedGround(playerPos, camDir);
    if (!target) return false;
    const cell = holeCellAt(target.x, target.z);
    const key = holeKey(cell.cx, cell.cz);
    const hole = this.holes.get(key);
    if (!hole || hole.level <= 0) return false;
    hole.level--;
    if (hole.level <= 0) this.holes.delete(key);
    this.deform();
    this.cb.save();
    return true;
  }

  private rebuildBuriedMarkers(): void {
    this.buriedGroup.clear();
    const colors: Partial<Record<ItemId, number>> = {
      metal: 0xaab4bc, corda: 0xc2a878, tabua: 0xb0824e, pedra: 0x8d8578,
      concha: 0xf2c9b8, osso: 0xf2e4c8, tecido: 0x7a9ab8,
    };
    for (const spot of this.buried) {
      if (this.buriedTaken.has(spot.id)) continue;
      if (this.buriedRevealed.has(spot.id)) {
        // Item desenterrado no fundo do buraco, coletável.
        const mat = new THREE.MeshStandardMaterial({
          color: colors[spot.loot] ?? 0xffffff, flatShading: true, roughness: 0.8,
        });
        const item = new THREE.Mesh(new THREE.DodecahedronGeometry(0.24, 0), mat);
        item.position.set(spot.x, this.groundHeightAt(spot.x, spot.z) + 0.18, spot.z);
        item.rotation.set(0.4, spot.id * 1.3, 0.2);
        item.castShadow = true;
        this.buriedGroup.add(item);
      } else {
        // Sem marca óbvia: só uma manchinha de terra um fio mais
        // escura, quase imperceptível andando.
        const mat = new THREE.MeshStandardMaterial({
          color: 0x8a6f45, flatShading: true, roughness: 1,
          transparent: true, opacity: 0.35,
        });
        const patch = new THREE.Mesh(new THREE.CircleGeometry(0.5, 8), mat);
        patch.rotation.x = -Math.PI / 2;
        patch.position.set(spot.x, terrainHeight(spot.x, spot.z) + 0.03, spot.z);
        this.buriedGroup.add(patch);
      }
    }
  }

  // --- Animais ---------------------------------------------------------------

  private habitatOk(species: Species, x: number, z: number): boolean {
    return habitatOk(species, terrainHeight(x, z), terrainSlope(x, z));
  }

  /** Ponto de habitat longe do jogador e fora da vista dele. */
  private habitatPoint(
    species: Species,
    playerPos: THREE.Vector3 | null,
    camDir: THREE.Vector3 | null,
    rng: () => number,
  ): { x: number; z: number } | null {
    // Primeiro perto do jogador (24–48 m, fora do cone central):
    // repovoar não pode exilar o bicho para o outro lado da ilha.
    if (playerPos) {
      for (let i = 0; i < 70; i++) {
        const angle = rng() * Math.PI * 2;
        const dist = 24 + rng() * 24;
        const x = playerPos.x + Math.cos(angle) * dist;
        const z = playerPos.z + Math.sin(angle) * dist;
        if (!this.habitatOk(species, x, z)) continue;
        if (camDir && dist < 55) {
          tmpVec.set(x - playerPos.x, 0, z - playerPos.z).normalize();
          if (tmpVec.x * camDir.x + tmpVec.z * camDir.z > 0.3) continue;
        }
        return { x, z };
      }
    }
    for (let i = 0; i < 90; i++) {
      const angle = rng() * Math.PI * 2;
      const radius = species === 'porco' ? rng() * 62 : 42 + rng() * 58;
      const x = Math.cos(angle) * radius;
      const z = Math.sin(angle) * radius;
      if (!this.habitatOk(species, x, z)) continue;
      if (playerPos) {
        // Reciclagem fora da vista, mas sem empurrar a população
        // para o outro lado da ilha: 22 m e fora do cone central
        // já não aparece nascendo.
        const dist = Math.hypot(x - playerPos.x, z - playerPos.z);
        if (dist < 22) continue;
        if (camDir && dist < 55) {
          tmpVec.set(x - playerPos.x, 0, z - playerPos.z).normalize();
          if (tmpVec.x * camDir.x + tmpVec.z * camDir.z > 0.3) continue;
        }
      }
      return { x, z };
    }
    return null;
  }

  private spawnAnimal(
    species: Species,
    index: number,
    point: { x: number; z: number },
  ): Animal {
    const rng = makeRng(CONFIG.seed ^ (0xa11ce + index * 7919 + species.length * 104729));
    const material = new THREE.MeshStandardMaterial({
      vertexColors: true, flatShading: true, roughness: 0.95,
    });
    const { group, parts } = buildAnimalModel(species, material);
    // Tamanho legível à distância de jogo, por espécie.
    const scaleBase: Record<Species, [number, number]> = {
      caranguejo: [1.15, 0.3], gaivota: [1.1, 0.2], tartaruga: [1.05, 0.25],
      porco: [1.15, 0.25], peixe: [1.2, 0.35],
    };
    const [base, spread] = scaleBase[species];
    const scale = base + rng() * spread;
    group.scale.setScalar(scale);
    group.name = species;
    group.position.set(point.x, 0, point.z);
    this.group.add(group);
    // Uma gaivota já nasce voando à frente do spawn, cruzando a
    // vista inicial (-Z) mesmo no retrato do celular: vida
    // visível no céu sem precisar virar para trás.
    const flying = species === 'gaivota' && index === 2;
    if (flying) {
      group.position.set(
        CONFIG.player.spawn.x - 7, 0, CONFIG.player.spawn.z - 24,
      );
    }
    const animal: Animal = {
      species, group, material, parts,
      heading: flying ? Math.PI / 2 : rng() * Math.PI * 2,
      state: flying ? 'voar' : 'pastar',
      hp: SPECIES[species].hp,
      timer: flying ? 14 : 2 + rng() * 5,
      target: { ...point },
      phase: rng() * 10,
      scale, rng,
      flashT: 0, respawnAt: 0,
      carcassParts: [], expiresAt: 0,
      flyHeight: flying ? 6 : 0, wounded: false,
    };
    this.placeOnGround(animal);
    return animal;
  }

  private placeOnGround(animal: Animal): void {
    const { x, z } = animal.group.position;
    if (animal.species === 'peixe') {
      // Rente à superfície: barbatana dorsal rompendo a água —
      // fundo demais sumia sob o oceano quase opaco.
      animal.group.position.y = -0.16;
    } else if (animal.state === 'voar') {
      animal.group.position.y = this.groundHeightAt(x, z) + animal.flyHeight;
    } else {
      animal.group.position.y = this.groundHeightAt(x, z);
    }
  }

  private ensurePopulation(
    playerPos: THREE.Vector3,
    camDir: THREE.Vector3,
  ): void {
    const alive = this.animals.filter(
      (a) => a.state !== 'morto' && a.state !== 'sumido',
    );
    const health = populationHealth(
      alive.map((a) => Math.hypot(
        a.group.position.x - playerPos.x,
        a.group.position.z - playerPos.z,
      )),
      this.animals.length,
    );
    if (!health.needsRepopulate) return;
    // População baixa: renasce quem estava sumido, perto e fora
    // da vista (carcaça em coleta não é ressuscitada).
    let revived = 0;
    for (const animal of this.animals) {
      if (health.alive + revived >= Math.ceil(this.animals.length * 0.7)) break;
      if (animal.state !== 'sumido') continue;
      this.recycle(animal, playerPos, camDir);
      if (animal.state !== 'sumido') revived++;
    }
    if (health.near45 > 0) return;
    // Tudo exilado longe: traz os mais distantes (fora da vista
    // ou atrás da câmera) para habitats perto do jogador.
    const far = alive
      .filter((a) => a.state === 'pastar' || a.state === 'andar' || a.state === 'voar')
      .map((a) => {
        const dx = a.group.position.x - playerPos.x;
        const dz = a.group.position.z - playerPos.z;
        const dist = Math.hypot(dx, dz);
        const dot = dist > 0 ? (dx * camDir.x + dz * camDir.z) / dist : 0;
        return { animal: a, dist, dot };
      })
      .filter((e) => e.dist > 70 || e.dot < 0)
      .sort((a, b) => b.dist - a.dist)
      .slice(0, 6);
    for (const entry of far) this.recycle(entry.animal, playerPos, camDir);
  }

  /** População inicial redistribuída pelos habitats (migração/reset). */
  private redistributePopulation(): void {
    const counters = new Map<Species, number>();
    const spotsBySpecies = new Map<Species, { x: number; z: number }[]>();
    for (const species of SPECIES_LIST) {
      spotsBySpecies.set(species, initialAnimalSpots(
        species, SPECIES[species].count, CONFIG.seed,
        CONFIG.player.spawn, terrainHeight, terrainSlope,
      ));
    }
    for (const animal of this.animals) {
      const index = counters.get(animal.species) ?? 0;
      counters.set(animal.species, index + 1);
      const flying = animal.species === 'gaivota' && index === 2;
      animal.state = flying ? 'voar' : 'pastar';
      animal.flyHeight = flying ? 6 : 0;
      animal.timer = flying ? 14 : 2 + animal.rng() * 5;
      animal.hp = SPECIES[animal.species].hp;
      animal.wounded = false;
      animal.carcassParts = [];
      animal.group.visible = true;
      animal.group.rotation.z = 0;
      const point = spotsBySpecies.get(animal.species)?.[index];
      if (point) animal.group.position.set(point.x, 0, point.z);
      if (flying) {
        animal.group.position.set(
          CONFIG.player.spawn.x - 7, 0, CONFIG.player.spawn.z - 24,
        );
        animal.heading = Math.PI / 2;
      }
      this.placeOnGround(animal);
    }
  }

  private recycle(
    animal: Animal,
    playerPos: THREE.Vector3,
    camDir: THREE.Vector3,
  ): void {
    const point = this.habitatPoint(animal.species, playerPos, camDir, animal.rng);
    if (!point) return;
    animal.group.position.set(point.x, 0, point.z);
    animal.hp = SPECIES[animal.species].hp;
    animal.wounded = false;
    animal.state = 'pastar';
    animal.timer = 2 + animal.rng() * 5;
    animal.target = { ...point };
    animal.group.rotation.set(0, animal.heading, 0);
    animal.group.visible = true;
    this.placeOnGround(animal);
  }

  /** Direção de fuga da espécie (caranguejo/tartaruga: para a água). */
  private fleeDirection(animal: Animal, playerPos: THREE.Vector3): { x: number; z: number } {
    const pos = animal.group.position;
    let dx = pos.x - playerPos.x;
    let dz = pos.z - playerPos.z;
    const len = Math.hypot(dx, dz) || 1;
    dx /= len;
    dz /= len;
    if (animal.species === 'caranguejo' || animal.species === 'tartaruga') {
      // Para a água: desce a altura do terreno (gradiente).
      const e = 2;
      const gx = terrainHeight(pos.x + e, pos.z) - terrainHeight(pos.x - e, pos.z);
      const gz = terrainHeight(pos.x, pos.z + e) - terrainHeight(pos.x, pos.z - e);
      const gl = Math.hypot(gx, gz);
      if (gl > 0.01) {
        dx = dx * 0.45 + (-gx / gl) * 0.85;
        dz = dz * 0.45 + (-gz / gl) * 0.85;
        const l2 = Math.hypot(dx, dz) || 1;
        dx /= l2;
        dz /= l2;
      }
    }
    if (animal.species === 'porco') {
      // Para a mata: foge para o interior, longe da praia.
      const dist = Math.hypot(pos.x, pos.z) || 1;
      dx = dx * 0.8 + (-pos.x / dist) * 0.45;
      dz = dz * 0.8 + (-pos.z / dist) * 0.45;
      const l2 = Math.hypot(dx, dz) || 1;
      dx /= l2;
      dz /= l2;
    }
    return { x: dx, z: dz };
  }

  private moveAnimal(
    animal: Animal,
    dir: { x: number; z: number },
    speed: number,
    dt: number,
  ): void {
    const pos = animal.group.position;
    const desired = Math.atan2(dir.x, dir.z);
    let turn = desired - animal.heading;
    while (turn > Math.PI) turn -= Math.PI * 2;
    while (turn < -Math.PI) turn += Math.PI * 2;
    const turnRate = animal.species === 'tartaruga' ? 1.1 : 3.2;
    animal.heading += clamp(turn, -turnRate * dt, turnRate * dt);
    const nx = pos.x + Math.sin(animal.heading) * speed * dt;
    const nz = pos.z + Math.cos(animal.heading) * speed * dt;
    // Não sai do habitat: bate na borda e vira ao longo dela.
    const flying = animal.state === 'voar';
    if (flying || this.habitatOk(animal.species, nx, nz)
      || animal.state === 'fugir') {
      pos.x = nx;
      pos.z = nz;
    } else {
      animal.heading += dt * 2.4;
      animal.timer = Math.min(animal.timer, 0.4);
    }
    animal.phase += dt * speed * (animal.species === 'peixe' ? 5 : 3.4);
  }

  update(
    dt: number,
    playerPos: THREE.Vector3,
    camDir: THREE.Vector3,
    playerSpeed: number,
  ): void {
    this.elapsed += dt;
    const now = Date.now();
    // Ilha nunca vazia: a cada poucos segundos confere se a
    // população viva basta e se há bicho por perto; se não,
    // repovoa fora da vista, mas perto, nos habitats.
    this.populationCheckT -= dt;
    if (this.populationCheckT <= 0) {
      this.populationCheckT = 4;
      this.ensurePopulation(playerPos, camDir);
    }
    for (const animal of this.animals) {
      const spec = SPECIES[animal.species];
      const pos = animal.group.position;
      const distPlayer = Math.hypot(pos.x - playerPos.x, pos.z - playerPos.z);

      if (animal.flashT > 0) {
        animal.flashT -= dt;
        animal.material.emissive.setHex(animal.flashT > 0 ? 0x7a1a10 : 0x000000);
      }

      if (animal.state === 'sumido') {
        if (now >= animal.respawnAt) this.recycle(animal, playerPos, camDir);
        continue;
      }
      if (animal.state === 'morto') {
        if (now >= animal.expiresAt) {
          animal.state = 'sumido';
          animal.group.visible = false;
          animal.respawnAt = now + (240 + animal.rng() * 180) * 1000;
          this.cb.save();
        }
        continue;
      }
      // Longe demais: recicla para habitat fora da vista (como nuvem).
      if (distPlayer > 125 && animal.state !== 'preso') {
        this.recycle(animal, playerPos, camDir);
        continue;
      }

      // Fosso: bicho pequeno sobre buraco fundo cai e fica preso.
      const holeLevel = this.holeLevelAt(pos.x, pos.z);
      if (spec.trappable && animal.state !== 'preso' && holeLevel >= TRAP_LEVEL) {
        const cell = holeCellAt(pos.x, pos.z);
        const center = holeCenter(cell.cx, cell.cz);
        if (Math.hypot(pos.x - center.x, pos.z - center.z) < 0.8) {
          animal.state = 'preso';
          pos.x = center.x;
          pos.z = center.z;
          this.cb.discover('fosso');
          this.cb.popup(`${spec.label} preso no fosso!`, animal.species);
        }
      }
      if (animal.state === 'preso') {
        if (holeLevel < TRAP_LEVEL) {
          animal.state = 'fugir';
        } else {
          // Tenta sair pulando, sem conseguir; olha para o jogador.
          animal.phase += dt * 6;
          animal.heading = Math.atan2(playerPos.x - pos.x, playerPos.z - pos.z);
          this.placeOnGround(animal);
          pos.y += Math.abs(Math.sin(animal.phase)) * 0.22;
          this.animateAnimal(animal, dt, 0);
          continue;
        }
      }

      const sense = fleeRadius(animal.species, playerSpeed)
        * (animal.wounded ? 1.5 : 1);
      const scared = distPlayer < sense
        || (animal.wounded && distPlayer < sense * 1.6);

      if (animal.species === 'gaivota') {
        if (animal.state !== 'voar' && scared) {
          animal.state = 'voar';
          animal.timer = 7 + animal.rng() * 6;
          animal.flyHeight = Math.max(animal.flyHeight, 0.4);
        }
        if (animal.state === 'voar') {
          animal.timer -= dt;
          const dir = this.fleeDirection(animal, playerPos);
          // Circula subindo, depois procura praia longe para pousar.
          // Sem susto (jogador longe), circula a costa devagar em
          // vez de fugir em linha reta até sumir no horizonte.
          const circling = animal.timer > 3;
          const calm = !scared && distPlayer > 18;
          let moveDir = circling
            ? { x: dir.x * 0.4 - dir.z * 0.9, z: dir.z * 0.4 + dir.x * 0.9 }
            : dir;
          if (calm) {
            const ring = Math.hypot(pos.x, pos.z) || 1;
            const tx = pos.z / ring;
            const tz = -pos.x / ring;
            const radial = (ring - 74) / 40;
            moveDir = {
              x: tx - (pos.x / ring) * radial,
              z: tz - (pos.z / ring) * radial,
            };
            const l = Math.hypot(moveDir.x, moveDir.z) || 1;
            moveDir = { x: moveDir.x / l, z: moveDir.z / l };
          }
          this.moveAnimal(animal, moveDir, calm ? 4.6 : spec.fleeSpeed, dt);
          // Não pousa perto do jogador: continua circulando alto
          // (vida no céu) e só desce com a praia livre.
          const targetH = circling || distPlayer <= 18
            ? 8.5 + Math.sin(this.elapsed * 0.7 + animal.phase) * 2 : 0;
          animal.flyHeight = lerp(animal.flyHeight, targetH, Math.min(1, dt * 0.9));
          if (animal.timer <= 0 && animal.flyHeight < 0.6
            && this.habitatOk('gaivota', pos.x, pos.z) && distPlayer > 18) {
            animal.state = 'pastar';
            animal.flyHeight = 0;
            animal.timer = 3 + animal.rng() * 5;
          } else if (animal.timer <= -6) {
            if (distPlayer < 55) {
              animal.timer = 9 + animal.rng() * 5;
            } else {
              this.recycle(animal, playerPos, camDir);
              continue;
            }
          }
          this.placeOnGround(animal);
          this.animateAnimal(animal, dt, spec.fleeSpeed);
          continue;
        }
      }

      if (scared) {
        animal.state = 'fugir';
        const dir = this.fleeDirection(animal, playerPos);
        const speed = spec.fleeSpeed * (animal.wounded ? 1.12 : 1);
        this.moveAnimal(animal, dir, speed, dt);
        this.placeOnGround(animal);
        this.animateAnimal(animal, dt, speed);
        continue;
      }

      // Vida normal: pastar parado, andar até um ponto do habitat.
      animal.timer -= dt;
      if (animal.timer <= 0) {
        if (animal.state === 'pastar') {
          animal.state = 'andar';
          const a = animal.rng() * Math.PI * 2;
          const r = 4 + animal.rng() * 10;
          animal.target = { x: pos.x + Math.cos(a) * r, z: pos.z + Math.sin(a) * r };
          animal.timer = 6 + animal.rng() * 6;
        } else {
          animal.state = 'pastar';
          animal.timer = 3 + animal.rng() * 6;
          animal.wounded = false;
        }
      }
      if (animal.state === 'andar') {
        const dx = animal.target.x - pos.x;
        const dz = animal.target.z - pos.z;
        if (Math.hypot(dx, dz) < 0.7) {
          animal.state = 'pastar';
          animal.timer = 3 + animal.rng() * 6;
        } else {
          const len = Math.hypot(dx, dz);
          this.moveAnimal(animal, { x: dx / len, z: dz / len }, spec.walkSpeed, dt);
        }
        this.placeOnGround(animal);
        this.animateAnimal(animal, dt, spec.walkSpeed);
      } else {
        animal.phase += dt * 1.6;
        this.placeOnGround(animal);
        this.animateAnimal(animal, dt, 0);
      }
    }
  }

  /** Animação procedural por espécie: pernas, asas, cauda, pastar. */
  private animateAnimal(animal: Animal, dt: number, speed: number): void {
    const p = animal.parts;
    const moving = speed > 0.05;
    const swing = moving ? Math.sin(animal.phase * 2.2) * 0.55 : 0;
    animal.group.rotation.y = animal.heading;
    animal.group.rotation.z = animal.state === 'morto' ? 1.35 : 0;
    if (p.legF) p.legF.rotation.x = swing;
    if (p.legB) p.legB.rotation.x = -swing;
    if (p.legL) p.legL.rotation.x = animal.species === 'caranguejo'
      ? Math.sin(animal.phase * 3.2) * (moving ? 0.3 : 0.06)
      : swing * 0.8;
    if (p.legR) p.legR.rotation.x = animal.species === 'caranguejo'
      ? -Math.sin(animal.phase * 3.2) * (moving ? 0.3 : 0.06)
      : -swing * 0.8;
    if (p.wingL && p.wingR) {
      if (animal.state === 'voar') {
        const flap = Math.sin(animal.phase * 3.4) * 0.85;
        p.wingL.rotation.z = flap;
        p.wingR.rotation.z = -flap;
      } else {
        // Asas dobradas sobre o corpo em terra.
        p.wingL.rotation.z = lerp(p.wingL.rotation.z, 0.95, Math.min(1, dt * 6));
        p.wingR.rotation.z = lerp(p.wingR.rotation.z, -0.95, Math.min(1, dt * 6));
      }
    }
    if (p.tail) p.tail.rotation.y = Math.sin(animal.phase * 2.6) * (moving ? 0.6 : 0.25);
    if (p.body) {
      // Pastar: corpo inclina a cabeça para o chão em ciclos;
      // andando, balanço leve do passo.
      const graze = animal.state === 'pastar'
        && (animal.species === 'porco' || animal.species === 'gaivota'
          || animal.species === 'tartaruga')
        ? Math.max(0, Math.sin(animal.phase * 0.9)) * 0.22
        : 0;
      p.body.rotation.x = graze + (moving ? Math.sin(animal.phase * 4.4) * 0.03 : 0);
      p.body.position.y = moving
        ? Math.abs(Math.sin(animal.phase * 2.2)) * 0.045
        : Math.sin(animal.phase * 1.4) * 0.012;
    }
  }

  // --- Caça e coleta ---------------------------------------------------------

  /**
   * Golpe da ferramenta equipada: acerta o animal mirado dentro do
   * alcance. Devolve true se acertou (quem chama desgasta a
   * ferramenta e anima o golpe).
   */
  tryHit(
    kind: ToolKind,
    integrity: number,
    playerPos: THREE.Vector3,
    camDir: THREE.Vector3,
    reach: number,
  ): boolean {
    let best: Animal | null = null;
    let bestScore = Infinity;
    for (const animal of this.animals) {
      if (animal.state === 'morto' || animal.state === 'sumido') continue;
      const spec = SPECIES[animal.species];
      const pos = animal.group.position.clone();
      pos.y += spec.bodyHeight * animal.scale;
      tmpVec.copy(pos).sub(playerPos);
      const dist = tmpVec.length();
      if (dist > reach + spec.bodyRadius) continue;
      const dot = tmpVec.normalize().dot(camDir);
      const aimed = dot > 0.82 || dist < 1.1 || animal.state === 'preso';
      if (!aimed) continue;
      const score = dist - dot;
      if (score < bestScore) {
        bestScore = score;
        best = animal;
      }
    }
    if (!best) return false;
    const spec = SPECIES[best.species];
    best.hp -= huntDamage(kind, integrity);
    best.flashT = 0.22;
    best.wounded = true;
    this.cb.discover('caca');
    if (best.hp <= 0) {
      best.state = 'morto';
      best.carcassParts = [...spec.yields];
      best.expiresAt = Date.now() + 10 * 60 * 1000;
      best.flyHeight = 0;
      this.placeOnGround(best);
      best.group.position.y += 0.12;
      this.animateAnimal(best, 0, 0);
      this.cb.popup(`${spec.label} abatido — tire as partes`, best.species);
      this.cb.save();
    } else {
      if (best.state !== 'preso') {
        best.state = best.species === 'gaivota' ? 'voar' : 'fugir';
        if (best.species === 'gaivota') {
          best.timer = 8;
          best.flyHeight = Math.max(best.flyHeight, 0.5);
        }
      }
      this.cb.popup(`Acertou: ${spec.label.toLowerCase()}`, best.species);
    }
    return true;
  }

  /**
   * Alvo coletável da Camada 4 mirado: carcaça (parte a parte),
   * soterrado revelado, ou aterrar o buraco com a pá na mão.
   */
  aimed(
    playerPos: THREE.Vector3,
    camDir: THREE.Vector3,
    reach: number,
    shovelEquipped: boolean,
  ): AimedLayer4 | null {
    let best: { score: number; aimed: AimedLayer4 } | null = null;
    const consider = (x: number, y: number, z: number, aimed: AimedLayer4) => {
      tmpVec.set(x, y, z).sub(playerPos);
      const dist = tmpVec.length();
      if (dist > reach + 0.4) return;
      const dot = tmpVec.normalize().dot(camDir);
      if (!(dot > 0.86 || dist < 1.0)) return;
      const score = dist - dot;
      if (!best || score < best.score) best = { score, aimed };
    };
    for (const animal of this.animals) {
      if (animal.state !== 'morto' || animal.carcassParts.length === 0) continue;
      const pos = animal.group.position;
      const next = animal.carcassParts[0];
      consider(pos.x, pos.y + 0.3, pos.z, {
        label: `Tirar ${ITEM_META[next].label.toLowerCase()} (${SPECIES[animal.species].label.toLowerCase()})`,
        action: () => this.collectCarcass(animal),
      });
    }
    for (const spot of this.buried) {
      if (this.buriedTaken.has(spot.id) || !this.buriedRevealed.has(spot.id)) continue;
      consider(spot.x, this.groundHeightAt(spot.x, spot.z) + 0.25, spot.z, {
        label: `Pegar ${ITEM_META[spot.loot].label.toLowerCase()} desenterrado`,
        action: () => {
          this.buriedTaken.add(spot.id);
          this.rebuildBuriedMarkers();
          this.cb.gainItem(spot.loot);
          this.cb.save();
        },
      });
    }
    if (shovelEquipped) {
      const target = this.aimedGround(playerPos, camDir);
      if (target && this.holeLevelAt(target.x, target.z) > 0) {
        const score = target.dist;
        const current = best as { score: number; aimed: AimedLayer4 } | null;
        if (!current || score < current.score) {
          best = {
            score,
            aimed: {
              label: 'Aterrar um palmo',
              action: () => {
                if (this.fill(playerPos, camDir)) {
                  this.cb.popup('Aterrado um palmo', 'pa');
                }
              },
            },
          };
        }
      }
    }
    return best?.aimed ?? null;
  }

  private collectCarcass(animal: Animal): void {
    const part = animal.carcassParts.shift();
    if (!part) return;
    this.cb.gainItem(part);
    if (animal.carcassParts.length === 0) {
      animal.state = 'sumido';
      animal.group.visible = false;
      animal.respawnAt = Date.now() + (240 + animal.rng() * 180) * 1000;
      this.cb.popup('Carcaça esgotada', animal.species);
    }
    this.cb.save();
  }

  // --- Persistência ------------------------------------------------------------

  saveData(): Layer4Save {
    const carcasses: SavedCarcass[] = this.animals
      .filter((a) => a.state === 'morto' && a.carcassParts.length > 0)
      .map((a) => ({
        species: a.species,
        x: a.group.position.x,
        z: a.group.position.z,
        rot: a.heading,
        parts: [...a.carcassParts],
        expiresAt: a.expiresAt,
      }));
    return {
      holes: [...this.holes.values()],
      buriedTaken: [...this.buriedTaken],
      carcasses,
      populationVersion: ANIMAL_POPULATION_VERSION,
    };
  }

  loadSave(data: Layer4Save | undefined): void {
    // Save de antes da redistribuição (Camada 3 sem layer4, ou
    // Camada 4 v1/v2 sem populationVersion): a população viva
    // nunca foi salva, então redistribuir pelos habitats uma
    // vez não apaga nada do jogador — buracos, soterrados e
    // carcaças do save entram logo abaixo, por cima.
    if (!data || data.populationVersion !== ANIMAL_POPULATION_VERSION) {
      this.redistributePopulation();
      this.populationMigrated = true;
    }
    if (!data) return;
    if (Array.isArray(data.holes)) {
      for (const hole of data.holes) {
        if (hole && Number.isInteger(hole.cx) && Number.isInteger(hole.cz)
          && hole.level > 0) {
          this.holes.set(holeKey(hole.cx, hole.cz), {
            cx: hole.cx, cz: hole.cz,
            level: Math.min(HOLE_MAX_LEVEL, Math.floor(hole.level)),
          });
        }
      }
    }
    if (Array.isArray(data.buriedTaken)) {
      for (const id of data.buriedTaken) {
        if (Number.isInteger(id)) this.buriedTaken.add(id);
      }
    }
    // Soterrado em célula já cavada continua revelado.
    for (const spot of this.buried) {
      if (!this.buriedTaken.has(spot.id) && this.holeLevelAt(spot.x, spot.z) > 0) {
        this.buriedRevealed.add(spot.id);
      }
    }
    if (Array.isArray(data.carcasses)) {
      for (const saved of data.carcasses) {
        if (!saved || !SPECIES[saved.species] || !Array.isArray(saved.parts)
          || saved.parts.length === 0 || saved.expiresAt <= Date.now()) continue;
        // Carcaça toma o animal mais longe do spawn: as âncoras
        // perto da praia continuam vivas e visíveis ao carregar.
        const animal = this.animals
          .filter((a) => a.species === saved.species && a.state !== 'morto')
          .sort((a, b) => {
            const da = Math.hypot(
              a.group.position.x - CONFIG.player.spawn.x,
              a.group.position.z - CONFIG.player.spawn.z,
            );
            const db = Math.hypot(
              b.group.position.x - CONFIG.player.spawn.x,
              b.group.position.z - CONFIG.player.spawn.z,
            );
            return db - da;
          })[0];
        if (!animal) continue;
        animal.state = 'morto';
        animal.group.position.set(saved.x, 0, saved.z);
        animal.heading = saved.rot ?? 0;
        animal.carcassParts = saved.parts.filter((p) => ITEM_META[p]);
        animal.expiresAt = saved.expiresAt;
        animal.group.visible = true;
        this.placeOnGround(animal);
        animal.group.position.y += 0.12;
        this.animateAnimal(animal, 0, 0);
      }
    }
    this.deform();
    this.rebuildBuriedMarkers();
  }

  reset(): void {
    this.holes.clear();
    this.buriedTaken.clear();
    this.buriedRevealed.clear();
    this.redistributePopulation();
    this.deform();
    this.rebuildBuriedMarkers();
  }

  // --- Bancada de closes (preview) --------------------------------------------

  /** Fotografia da população (bancada/teste visual). */
  populationSnapshot(): Array<{
    species: Species; state: AnimalState; x: number; y: number; z: number;
    visible: boolean;
  }> {
    return this.animals.map((a) => ({
      species: a.species,
      state: a.state,
      x: a.group.position.x,
      y: a.group.position.y,
      z: a.group.position.z,
      visible: a.group.visible,
    }));
  }

  /** Posiciona um animal da espécie para a bancada de closes. */
  debugPlace(species: Species, x: number, z: number, heading: number, dead = false): void {
    const animal = this.animals.find((a) => a.species === species && a.state !== 'morto')
      ?? this.animals.find((a) => a.species === species);
    if (!animal) return;
    animal.group.position.set(x, 0, z);
    animal.heading = heading;
    animal.state = dead ? 'morto' : 'pastar';
    if (dead) {
      animal.carcassParts = [...SPECIES[species].yields];
      animal.expiresAt = Date.now() + 600_000;
    }
    animal.group.visible = true;
    this.placeOnGround(animal);
    if (dead) animal.group.position.y += 0.12;
    this.animateAnimal(animal, 0, 0);
  }

  /** Cava direto numa célula (bancada/teste visual). */
  debugDig(x: number, z: number, level: number): void {
    const cell = holeCellAt(x, z);
    if (level <= 0) this.holes.delete(holeKey(cell.cx, cell.cz));
    else this.holes.set(holeKey(cell.cx, cell.cz), { ...cell, level });
    this.deform();
  }
}
