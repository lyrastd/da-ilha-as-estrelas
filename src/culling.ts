import * as THREE from 'three';

/**
 * Streaming por raio em blocos espaciais (Camada 4 · v16;
 * Camada 5 · v2 vira streaming de verdade).
 *
 * Bloco fora do raio do tipo SAI da cena (não só invisível):
 * o motor nem atravessa nem tenta desenhar/sombrear o que está
 * longe. Dentro do raio, a instância desvanesce por dissolução
 * estável na faixa final do raio — nascimento dentro da névoa
 * leve, nunca objeto aparecendo de repente na tela. Histerese
 * de saída evita bloco ligando/desligando na fronteira.
 *
 * O problema medido na bancada v40: cada tipo de vegetação/recurso
 * era UM InstancedMesh da ilha inteira — a esfera envolvente cobre
 * a ilha toda, então o corte pelo campo de visão nunca descartava
 * nada: ~475 mil triângulos por quadro olhando para qualquer lado,
 * inclusive dentro da cabana e de costas para a ilha.
 *
 * A abordagem que acumulou ganho sem perda perceptível: partir as
 * instâncias em blocos de 40 m. Cada bloco tem esfera envolvente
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
  /** Modelo com impostor distante (v7): desvanece na faixa e o
   * bloco sai de cena além dela. */
  impostor?: boolean;
}

interface Chunk {
  mesh: THREE.InstancedMesh;
  centerX: number;
  centerZ: number;
  radius: number;
  /** Na cena agora (streaming); fora do raio, fora da cena. */
  active: boolean;
  /** Estado que o streaming quer (fila amortizada, v4). */
  wanted: boolean;
  /** Distância² à câmera na última varredura (prioridade). */
  distSq: number;
  instances: number;
}

/** Faixa de desvanecimento no fim do raio de streaming (m). */
export function streamFadeBand(maxDistance: number): [number, number] {
  if (!Number.isFinite(maxDistance)) return [Infinity, Infinity];
  const band = Math.min(42, Math.max(14, maxDistance * 0.22));
  return [maxDistance - band, maxDistance];
}

/**
 * Material com dissolução estável por distância: cada instância
 * tem um limiar próprio (hash da posição); conforme o jogador se
 * aproxima e o alfa sobe na faixa, instâncias surgem uma a uma
 * dentro da névoa leve — sem pop de bloco inteiro.
 */
function withStreamFade(
  material: THREE.Material,
  uniforms: {
    uStreamNear: { value: number }; uStreamFar: { value: number };
    uImpostorNear: { value: number }; uImpostorFar: { value: number };
  },
): THREE.Material {
  const clone = material.clone();
  const previous = material.onBeforeCompile;
  clone.onBeforeCompile = (shader, renderer) => {
    previous?.call(material, shader, renderer);
    shader.uniforms.uStreamNear = uniforms.uStreamNear;
    shader.uniforms.uStreamFar = uniforms.uStreamFar;
    shader.uniforms.uImpostorNear = uniforms.uImpostorNear;
    shader.uniforms.uImpostorFar = uniforms.uImpostorFar;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>
        varying float vStreamDist;
        varying float vStreamHash;`)
      .replace('#include <project_vertex>', `
        #ifdef USE_INSTANCING
          vec4 streamWorld = modelMatrix * instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0);
          vStreamHash = fract(sin(dot(streamWorld.xz, vec2(12.9898, 78.233))) * 43758.5453);
        #else
          vec4 streamWorld = modelMatrix * vec4(0.0, 0.0, 0.0, 1.0);
          vStreamHash = 0.5;
        #endif
        vStreamDist = distance(cameraPosition, streamWorld.xyz);
        #include <project_vertex>`);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>
        uniform float uStreamNear;
        uniform float uStreamFar;
        uniform float uImpostorNear;
        uniform float uImpostorFar;
        varying float vStreamDist;
        varying float vStreamHash;`)
      .replace('#include <clipping_planes_fragment>', `
        #include <clipping_planes_fragment>
        float streamAlpha = 1.0 - smoothstep(uStreamNear, uStreamFar, vStreamDist);
        // Billboard (v7): na faixa do impostor o modelo desvanece
        // pela mesma semente com que a imagem entra — troca sem
        // pop e sem transparência ordenada.
        float impostorAlpha = uImpostorFar > uImpostorNear
          ? smoothstep(uImpostorNear, uImpostorFar, vStreamDist)
          : 0.0;
        float seededImpostor = smoothstep(
          vStreamHash * 0.55, vStreamHash * 0.55 + 0.45, impostorAlpha);
        streamAlpha *= 1.0 - seededImpostor;
        if (vStreamHash > streamAlpha) discard;`);
  };
  clone.customProgramCacheKey = () =>
    `${material.customProgramCacheKey()}|stream-fade-impostor`;
  return clone;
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
  private readonly fadeUniforms = {
    uStreamNear: { value: Infinity },
    uStreamFar: { value: Infinity },
    uImpostorNear: { value: 0 },
    uImpostorFar: { value: 0 },
  };
  private readonly hasImpostor: boolean;
  private impostorFar = Infinity;
  private distanceScale = 1;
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
    this.hasImpostor = options.impostor ?? false;
    const cell = options.cellSize ?? CHUNK_CELL;
    this.group.name = options.name;
    const [fadeNear, fadeFar] = streamFadeBand(this.maxDistance);
    this.fadeUniforms.uStreamNear.value = fadeNear;
    this.fadeUniforms.uStreamFar.value = fadeFar;
    const streamMaterial = Number.isFinite(this.maxDistance) || this.hasImpostor
      ? withStreamFade(material, this.fadeUniforms)
      : material;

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
      const mesh = new THREE.InstancedMesh(geometry, streamMaterial, indices.length);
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
      // Nasce fora da cena: quem entra é o streaming, pelo raio.
      this.chunks.push({
        mesh, centerX, centerZ, radius,
        active: false, wanted: false, distSq: Infinity,
        instances: indices.length,
      });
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
  /** Fila de trocas de bloco, reusada entre quadros (v4). */
  private readonly pending: Chunk[] = [];

  /**
   * Distância de desenho do menu (v18): escala a distância do
   * tipo sem mudar a proporção entre tipos. Marco sem distância
   * máxima (árvore/pedra) continua marco em qualquer ajuste.
   */
  setDistanceScale(scale: number): void {
    this.distanceScale = scale;
    const scaled = Number.isFinite(this.baseMaxDistance)
      ? this.baseMaxDistance * Math.max(0.05, scale)
      : Infinity;
    // Com impostor, além da faixa quem desenha é a imagem: o
    // bloco do modelo sai de cena em vez de só desvanecer.
    this.maxDistance = Math.min(scaled, this.impostorFar);
    const [fadeNear, fadeFar] = streamFadeBand(scaled);
    this.fadeUniforms.uStreamNear.value = fadeNear;
    this.fadeUniforms.uStreamFar.value = fadeFar;
    // Invalida o cache: a próxima consulta reaplica na hora.
    this.lastCamX = Infinity;
    this.lastCamZ = Infinity;
  }

  /**
   * Faixa do billboard (v7): modelo desvanece entre near e far
   * pela semente da instância e o bloco sai de cena além de far.
   * Sem impostor no conjunto, não faz nada.
   */
  setImpostorFade(near: number, far: number): void {
    if (!this.hasImpostor) return;
    this.fadeUniforms.uImpostorNear.value = near;
    this.fadeUniforms.uImpostorFar.value = Math.max(near + 1, far);
    this.impostorFar = Math.max(near + 1, far);
    const scaled = Number.isFinite(this.baseMaxDistance)
      ? this.baseMaxDistance * Math.max(0.05, this.distanceScale)
      : Infinity;
    this.maxDistance = Math.min(scaled, this.impostorFar);
    this.lastCamX = Infinity;
    this.lastCamZ = Infinity;
  }

  /** Distância máxima vigente (bancada/teste). */
  currentMaxDistance(): number {
    return this.maxDistance;
  }

  /**
   * Streaming amortizado (Camada 5 · v4): a varredura de
   * distâncias é aritmética barata e continua inteira, mas
   * entrar/sair da cena — o que dispara upload e recompila
   * lista de desenho — entra numa fila com orçamento por
   * quadro, do bloco mais perto para o mais longe. Bloco
   * perto (< 45 m) é urgente e troca na hora; o resto espera
   * poucos quadros dentro da névoa/desvanecimento, sem pico
   * coincidente com golpe, sombra ou clima. `budget`
   * Infinity (abertura/menu) aplica tudo de uma vez.
   * Devolve quantas trocas aplicou neste quadro.
   */
  updateVisibility(camPos: THREE.Vector3, budget = 3): number {
    if (!Number.isFinite(this.maxDistance)) {
      let applied = 0;
      for (const chunk of this.chunks) {
        chunk.wanted = true;
        if (!chunk.active) {
          chunk.active = true;
          this.group.add(chunk.mesh);
          applied++;
        }
      }
      this.pending.length = 0;
      return applied;
    }
    // Cache entre quadros próximos (dirty flag, v16): câmera
    // andou menos de 2 m, o conjunto querido é o mesmo — mas a
    // fila pendente continua drenando com o orçamento.
    if (Math.hypot(camPos.x - this.lastCamX, camPos.z - this.lastCamZ) >= 2) {
      this.lastCamX = camPos.x;
      this.lastCamZ = camPos.z;
      this.pending.length = 0;
      for (const chunk of this.chunks) {
        const dx = chunk.centerX - camPos.x;
        const dz = chunk.centerZ - camPos.z;
        chunk.distSq = dx * dx + dz * dz;
        const limit = chunk.active ? this.maxDistance + 12 : this.maxDistance;
        chunk.wanted = chunkWithinDistance(
          chunk.centerX, chunk.centerZ, chunk.radius,
          camPos.x, camPos.z, limit,
        );
        if (chunk.wanted !== chunk.active) this.pending.push(chunk);
      }
      this.pending.sort((a, b) => a.distSq - b.distSq);
    }
    let applied = 0;
    while (this.pending.length > 0) {
      const chunk = this.pending[0];
      const urgent = chunk.distSq < 45 * 45;
      if (!urgent && applied >= budget) break;
      this.pending.shift();
      if (chunk.wanted === chunk.active) continue;
      chunk.active = chunk.wanted;
      if (chunk.active) this.group.add(chunk.mesh);
      else this.group.remove(chunk.mesh);
      applied++;
    }
    return applied;
  }

  /** Trocas de bloco ainda na fila (bancada/teste). */
  pendingChunks(): number {
    return this.pending.length;
  }

  /** Blocos atualmente na cena (bancada/teste). */
  visibleChunks(): number {
    return this.chunks.filter((c) => c.active).length;
  }

  /** Instâncias atualmente na cena (bancada/teste). */
  activeInstances(): number {
    return this.chunks.reduce(
      (sum, c) => sum + (c.active ? c.instances : 0), 0,
    );
  }

  totalChunks(): number {
    return this.chunks.length;
  }
}
