import * as THREE from 'three';

/**
 * Corte de desenho por blocos espaciais (Camada 4 · v16).
 *
 * O problema medido na bancada v40: cada tipo de vegetação/recurso
 * era UM InstancedMesh da ilha inteira — a esfera envolvente cobre
 * a ilha toda, então o corte pelo campo de visão nunca descartava
 * nada: ~475 mil triângulos por quadro olhando para qualquer lado,
 * inclusive dentro da cabana e de costas para a ilha.
 *
 * A abordagem que acumulou ganho sem perda perceptível: partir as
 * instâncias em blocos de 40 m (v25, ilha triplicada). Cada bloco tem esfera envolvente
 * própria (o motor descarta bloco fora do enquadramento e fora da
 * câmera de sombra) e distância máxima de desenho por tipo (grama
 * longe é subpixel; árvore é marco e não some). O índice global de
 * cada instância não muda — quem escreve matriz/cor pelo índice de
 * sempre continua escrevendo igual, só cai no bloco certo.
 *
 * Occlusion culling e portais/PVS foram avaliados e descartados
 * nesta cena aberta: depois dos blocos, o que sobra atrás de morro
 * ou parede já sai pelo enquadramento/distância, e a consulta de
 * oclusão custaria mais que o desenho economizado (medido na v40).
 */

export const CHUNK_CELL = 40;

/** Célula espacial de um ponto (bloco de CHUNK_CELL metros). */
export function chunkKey(x: number, z: number, cell = CHUNK_CELL): string {
  return `${Math.floor(x / cell)},${Math.floor(z / cell)}`;
}

/**
 * Bloco visível pela distância: a borda mais perto do bloco ainda
 * dentro do alcance do tipo. Sem alcance (Infinity), sempre visível
 * — quem corta é só o enquadramento.
 */
export function chunkWithinDistance(
  centerX: number,
  centerZ: number,
  radius: number,
  camX: number,
  camZ: number,
  maxDistance: number,
): boolean {
  if (!Number.isFinite(maxDistance)) return true;
  const dist = Math.hypot(centerX - camX, centerZ - camZ) - radius;
  return dist < maxDistance;
}

export interface ChunkedOptions {
  name: string;
  /** Distância máxima de desenho do tipo (m); Infinity = só enquadramento. */
  maxDistance?: number;
  castShadow?: boolean;
  receiveShadow?: boolean;
  cellSize?: number;
}

interface Chunk {
  mesh: THREE.InstancedMesh;
  centerX: number;
  centerZ: number;
  radius: number;
}

/**
 * Instâncias de um tipo partidas em blocos espaciais. A API de
 * escrita é a do InstancedMesh (setMatrixAt/setColorAt pelo índice
 * global); `group` entra na cena no lugar da malha única.
 */
export class ChunkedInstances {
  readonly group = new THREE.Group();
  private readonly chunks: Chunk[] = [];
  private readonly slotMesh: THREE.InstancedMesh[] = [];
  private readonly slotLocal: number[] = [];
  /** Distância do tipo no padrão (v16); o menu escala a partir dela. */
  private readonly baseMaxDistance: number;
  private maxDistance: number;
  /** Quantas instâncias existem no total (índice global). */
  readonly count: number;

  constructor(
    geometry: THREE.BufferGeometry,
    material: THREE.Material,
    positions: ReadonlyArray<{ x: number; z: number }>,
    options: ChunkedOptions,
  ) {
    this.count = positions.length;
    this.baseMaxDistance = options.maxDistance ?? Infinity;
    this.maxDistance = this.baseMaxDistance;
    const cell = options.cellSize ?? CHUNK_CELL;
    this.group.name = options.name;

    const byCell = new Map<string, number[]>();
    positions.forEach((p, i) => {
      const key = chunkKey(p.x, p.z, cell);
      const list = byCell.get(key) ?? [];
      list.push(i);
      byCell.set(key, list);
    });

    for (const [key, indices] of byCell) {
      const [cx, cz] = key.split(',').map(Number);
      const centerX = (cx + 0.5) * cell;
      const centerZ = (cz + 0.5) * cell;
      // Raio cobre a célula inteira mais a altura do que cresce nela
      // (copa, bambu, encosta): esfera generosa nunca corta o que
      // aparece; quem decide fino é o enquadramento do motor.
      const radius = Math.hypot(cell / 2, cell / 2) + 5;
      const mesh = new THREE.InstancedMesh(geometry, material, indices.length);
      mesh.name = options.name;
      // Bloco parado: matriz nunca muda (dirty flag, v16).
      mesh.matrixAutoUpdate = false;
      mesh.updateMatrix();
      mesh.castShadow = options.castShadow ?? false;
      mesh.receiveShadow = options.receiveShadow ?? false;
      mesh.boundingSphere = new THREE.Sphere(
        new THREE.Vector3(centerX, 6, centerZ),
        radius,
      );
      indices.forEach((global, local) => {
        this.slotMesh[global] = mesh;
        this.slotLocal[global] = local;
      });
      this.chunks.push({ mesh, centerX, centerZ, radius });
      this.group.add(mesh);
    }
  }

  setMatrixAt(index: number, matrix: THREE.Matrix4): void {
    const mesh = this.slotMesh[index];
    if (!mesh) return;
    mesh.setMatrixAt(this.slotLocal[index], matrix);
    mesh.instanceMatrix.needsUpdate = true;
  }

  setColorAt(index: number, color: THREE.Color): void {
    const mesh = this.slotMesh[index];
    if (!mesh) return;
    mesh.setColorAt(this.slotLocal[index], color);
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  }

  private lastCamX = Infinity;
  private lastCamZ = Infinity;

  /**
   * Distância de desenho do menu (v18): escala a distância do
   * tipo sem mudar a proporção entre tipos. Marco sem distância
   * máxima (árvore/pedra) continua marco em qualquer ajuste.
   */
  setDistanceScale(scale: number): void {
    this.maxDistance = Number.isFinite(this.baseMaxDistance)
      ? this.baseMaxDistance * Math.max(0.05, scale)
      : Infinity;
    // Invalida o cache: a próxima consulta reaplica na hora.
    this.lastCamX = Infinity;
    this.lastCamZ = Infinity;
  }

  /** Distância máxima vigente (bancada/teste). */
  currentMaxDistance(): number {
    return this.maxDistance;
  }

  /** Liga/desliga blocos pela distância da câmera (barato: dezenas). */
  updateVisibility(camPos: THREE.Vector3): void {
    if (!Number.isFinite(this.maxDistance)) return;
    // Cache entre quadros próximos (dirty flag, v16): câmera andou
    // menos de 2 m, a visibilidade dos blocos é a mesma.
    if (Math.hypot(camPos.x - this.lastCamX, camPos.z - this.lastCamZ) < 2) return;
    this.lastCamX = camPos.x;
    this.lastCamZ = camPos.z;
    for (const chunk of this.chunks) {
      chunk.mesh.visible = chunkWithinDistance(
        chunk.centerX, chunk.centerZ, chunk.radius,
        camPos.x, camPos.z, this.maxDistance,
      );
    }
  }

  /** Blocos atualmente ligados (bancada/teste). */
  visibleChunks(): number {
    return this.chunks.filter((c) => c.mesh.visible).length;
  }

  totalChunks(): number {
    return this.chunks.length;
  }
}
