import {
  digKernel, moundKernel, HOLE_MAX_DEPTH, type DigStroke,
} from './animals';
import { clamp } from './noise';

/**
 * Terra conservada (v15) — buraco e monte no mesmo campo de
 * alturas, com valores NATIVOS em blocos contínuos (typed
 * arrays), como o Thiago pediu: durante o jogo nenhum cálculo
 * de escavação/monte converte valor para texto; as colunas
 * (x, z, raio, profundidade/altura, nascimento, material) vivem
 * em Float32Array/Uint8Array e a consulta varre só os índices
 * da vizinhança (grade espacial de índices inteiros).
 *
 * Conservação: cavar uma fatia mede o volume realmente removido
 * (integral da diferença entre a depressão nova e a atual) e
 * deposita o MESMO volume num monte ao lado, com a mesma curva
 * de queda e sinal trocado. Terra não some da ilha: aterrar é
 * devolver volume do monte para o buraco, e mover um monte é
 * cavar dele e depositar ao lado de novo.
 */

export type EarthMaterial = 'areia' | 'terra' | 'terra_dura' | 'cascalho' | 'pedra' | 'rocha' | 'raiz';
export const EARTH_MATERIALS: EarthMaterial[] = [
  'areia', 'terra', 'terra_dura', 'cascalho', 'pedra', 'rocha', 'raiz',
];
export const EARTH_MATERIAL_COLOR: Record<EarthMaterial, number> = {
  areia: 0xc7a56d, terra: 0x7d5a38, terra_dura: 0x5f432a,
  cascalho: 0x8d7c62, pedra: 0x6f6c64, rocha: 0x504d47, raiz: 0x5d4126,
};

/** Integral de um perfil no disco unitário: ∫k(t)·2πt dt. */
function profileIntegral(kernel: (t: number) => number): number {
  let sum = 0;
  const steps = 800;
  for (let i = 0; i < steps; i++) {
    const t = (i + 0.5) / steps;
    sum += kernel(t) * 2 * Math.PI * t / steps;
  }
  return sum;
}

/** Integral do perfil do buraco (fundo utilizável, ombro redondo). */
export const DIG_KERNEL_VOLUME = profileIntegral(digKernel);
/**
 * Integral do perfil do monte (cúpula assentada, v18). Menor que
 * a do buraco: para o mesmo volume sem virar pico, o monte nasce
 * mais espalhado (raio maior), com a mesma altura de antes.
 */
export const MOUND_KERNEL_VOLUME = profileIntegral(moundKernel);
/** Compatibilidade: integral do perfil do monte. */
export const KERNEL_VOLUME = MOUND_KERNEL_VOLUME;

/** Volume de um monte de raio r e altura h, no perfil em cúpula. */
export function kernelVolume(r: number, h: number): number {
  return MOUND_KERNEL_VOLUME * r * r * h;
}

/** Volume nominal de um golpe de buraco de raio r e profundidade h. */
export function digKernelVolume(r: number, h: number): number {
  return DIG_KERNEL_VOLUME * r * r * h;
}

/**
 * Raio assentado para um volume de monte (v18): terra solta não
 * empilha em pico — conforme o volume cresce, a base espalha
 * para a altura ficar em ~38% do raio, cúpula larga e baixa.
 */
export function moundRadiusForVolume(volume: number, minRadius: number): number {
  const settled = Math.cbrt(Math.max(0, volume) / (MOUND_KERNEL_VOLUME * 0.38));
  return Math.max(minRadius, settled);
}

const CELL = 2;
const MAX_ENTRIES = 1600;

function gridKey(ix: number, iz: number): number {
  return (ix + 512) * 2048 + (iz + 512);
}

/**
 * Campo de terra escavada/depositada em blocos contínuos.
 * Golpes (buraco) e montes são colunas paralelas; a grade
 * espacial guarda índices inteiros por célula de 2 m.
 */
/**
 * Posição ±512 m em int16 (v25, ilha triplicada): passo de
 * 15,6 mm, erro máx. 7,8 mm — imperceptível ao recarregar e
 * cobre a costa nova (até ~270 m) com folga. Saves v2/v3
 * guardavam ±256 m e são lidos na escala antiga.
 */
export function quantizePos(v: number): number {
  return Math.round(clamp(v, -512, 511.984) / 512 * 32767);
}
export function dequantizePos(q: number, range = 512): number {
  return q / 32767 * range;
}
/** Raio/profundidade 0–4 m em uint16: passo de 0,06 mm. */
export function quantizeSize(v: number): number {
  return Math.round(clamp(v, 0, 4) / 4 * 65535);
}
export function dequantizeSize(q: number): number {
  return q / 65535 * 4;
}

export class EarthField {
  // Colunas dos golpes de escavação (buraco).
  digCount = 0;
  digX = new Float32Array(256);
  digZ = new Float32Array(256);
  digR = new Float32Array(256);
  digDepth = new Float32Array(256);
  /** Hora total do jogo em que a fatia foi cavada (rebrota). */
  digBorn = new Float32Array(256);
  /** Solo original tinha textura de grama (só aí o verde volta). */
  digGrass = new Uint8Array(256);
  digRoot = new Uint8Array(256);
  // Colunas dos montes (terra depositada).
  moundCount = 0;
  moundX = new Float32Array(256);
  moundZ = new Float32Array(256);
  moundR = new Float32Array(256);
  moundH = new Float32Array(256);
  moundBorn = new Float32Array(256);
  moundGrass = new Uint8Array(256);
  moundMaterial = new Uint8Array(256);

  private digGrid = new Map<number, number[]>();
  private moundGrid = new Map<number, number[]>();

  private ensureDig(capacity: number): void {
    if (capacity <= this.digX.length) return;
    const n = Math.min(MAX_ENTRIES, Math.max(capacity, this.digX.length * 2));
    const grow = <T extends Float32Array | Uint8Array>(a: T, make: (n: number) => T): T => {
      const b = make(n); b.set(a); return b;
    };
    this.digX = grow(this.digX, (m) => new Float32Array(m));
    this.digZ = grow(this.digZ, (m) => new Float32Array(m));
    this.digR = grow(this.digR, (m) => new Float32Array(m));
    this.digDepth = grow(this.digDepth, (m) => new Float32Array(m));
    this.digBorn = grow(this.digBorn, (m) => new Float32Array(m));
    this.digGrass = grow(this.digGrass, (m) => new Uint8Array(m));
    this.digRoot = grow(this.digRoot, (m) => new Uint8Array(m));
  }

  private ensureMound(capacity: number): void {
    if (capacity <= this.moundX.length) return;
    const n = Math.min(MAX_ENTRIES, Math.max(capacity, this.moundX.length * 2));
    const grow = <T extends Float32Array | Uint8Array>(a: T, make: (n: number) => T): T => {
      const b = make(n); b.set(a); return b;
    };
    this.moundX = grow(this.moundX, (m) => new Float32Array(m));
    this.moundZ = grow(this.moundZ, (m) => new Float32Array(m));
    this.moundR = grow(this.moundR, (m) => new Float32Array(m));
    this.moundH = grow(this.moundH, (m) => new Float32Array(m));
    this.moundBorn = grow(this.moundBorn, (m) => new Float32Array(m));
    this.moundGrass = grow(this.moundGrass, (m) => new Uint8Array(m));
    this.moundMaterial = grow(this.moundMaterial, (m) => new Uint8Array(m));
  }

  private indexInto(
    grid: Map<number, number[]>, index: number, x: number, z: number, r: number,
  ): void {
    const minX = Math.floor((x - r) / CELL);
    const maxX = Math.floor((x + r) / CELL);
    const minZ = Math.floor((z - r) / CELL);
    const maxZ = Math.floor((z + r) / CELL);
    for (let ix = minX; ix <= maxX; ix++) {
      for (let iz = minZ; iz <= maxZ; iz++) {
        const key = gridKey(ix, iz);
        let list = grid.get(key);
        if (!list) { list = []; grid.set(key, list); }
        list.push(index);
      }
    }
  }

  private rebuildGrids(): void {
    this.digGrid.clear();
    this.moundGrid.clear();
    for (let i = 0; i < this.digCount; i++) {
      this.indexInto(this.digGrid, i, this.digX[i], this.digZ[i], this.digR[i]);
    }
    for (let i = 0; i < this.moundCount; i++) {
      this.indexInto(this.moundGrid, i, this.moundX[i], this.moundZ[i], this.moundR[i]);
    }
  }

  // Lista vazia compartilhada: consulta que erra a célula não
  // aloca array novo no caminho do golpe (v20).
  private static readonly EMPTY: number[] = [];

  /** Índices de golpes que alcançam o ponto (vizinhança só). */
  private nearbyDig(x: number, z: number): number[] {
    return this.digGrid.get(gridKey(Math.floor(x / CELL), Math.floor(z / CELL)))
      ?? EarthField.EMPTY;
  }

  private nearbyMound(x: number, z: number): number[] {
    return this.moundGrid.get(gridKey(Math.floor(x / CELL), Math.floor(z / CELL)))
      ?? EarthField.EMPTY;
  }

  addDig(
    x: number, z: number, r: number, depth: number,
    bornHours: number, grass: boolean, root = false,
  ): number {
    if (this.digCount >= MAX_ENTRIES) this.compact();
    const i = this.digCount++;
    this.ensureDig(this.digCount);
    this.digX[i] = x; this.digZ[i] = z; this.digR[i] = r;
    this.digDepth[i] = Math.min(HOLE_MAX_DEPTH, depth);
    this.digBorn[i] = bornHours;
    this.digGrass[i] = grass ? 1 : 0;
    this.digRoot[i] = root ? 1 : 0;
    this.indexInto(this.digGrid, i, x, z, r);
    return i;
  }

  addMound(
    x: number, z: number, r: number, height: number,
    material: EarthMaterial, bornHours: number, grass: boolean,
  ): number {
    // Monte no mesmo lugar funde: volume soma e a base espalha
    // assentada (v18), em vez de só crescer em ponta.
    for (let i = 0; i < this.moundCount; i++) {
      if (this.moundH[i] <= 0.005) continue;
      if (Math.hypot(this.moundX[i] - x, this.moundZ[i] - z) < 0.55) {
        const volume = kernelVolume(this.moundR[i], this.moundH[i])
          + kernelVolume(r, height);
        const settledR = moundRadiusForVolume(
          volume, Math.max(this.moundR[i], r),
        );
        const grew = settledR > this.moundR[i] + 0.02;
        this.moundR[i] = settledR;
        this.moundH[i] = volume / (MOUND_KERNEL_VOLUME * settledR * settledR);
        this.moundMaterial[i] = EARTH_MATERIALS.indexOf(material);
        this.moundBorn[i] = bornHours; // terra fresca por cima: rebrota recomeça
        this.moundGrass[i] = grass ? 1 : 0;
        if (grew) this.rebuildGrids();
        return i;
      }
    }
    if (this.moundCount >= MAX_ENTRIES) this.compact();
    const i = this.moundCount++;
    this.ensureMound(this.moundCount);
    this.moundX[i] = x; this.moundZ[i] = z; this.moundR[i] = r;
    this.moundH[i] = height;
    this.moundBorn[i] = bornHours;
    this.moundGrass[i] = grass ? 1 : 0;
    this.moundMaterial[i] = EARTH_MATERIALS.indexOf(material);
    this.indexInto(this.moundGrid, i, x, z, r);
    return i;
  }

  /** Depressão escavada no ponto (golpe mais fundo manda). */
  depressionAt(x: number, z: number): number {
    let depth = 0;
    for (const i of this.nearbyDig(x, z)) {
      const d = this.digDepth[i];
      if (d <= depth) continue;
      const dx = x - this.digX[i];
      const r = this.digR[i];
      if (dx > r || dx < -r) continue;
      const dz = z - this.digZ[i];
      if (dz > r || dz < -r) continue;
      const dist = Math.hypot(dx, dz);
      if (dist >= r) continue;
      const value = d * digKernel(dist / r);
      if (value > depth) depth = value;
    }
    return Math.min(depth, HOLE_MAX_DEPTH);
  }

  /** Altura do monte no ponto (monte mais alto manda). */
  moundAt(x: number, z: number): number {
    let height = 0;
    for (const i of this.nearbyMound(x, z)) {
      const h = this.moundH[i];
      if (h <= height) continue;
      const dx = x - this.moundX[i];
      const r = this.moundR[i];
      if (dx > r || dx < -r) continue;
      const dz = z - this.moundZ[i];
      if (dz > r || dz < -r) continue;
      const dist = Math.hypot(dx, dz);
      if (dist >= r) continue;
      const value = h * moundKernel(dist / r);
      if (value > height) height = value;
    }
    return height;
  }

  /** Monte dominante no ponto (material/idade p/ cor e rebrota). */
  moundInfoAt(x: number, z: number): {
    index: number; height: number; material: EarthMaterial;
    bornHours: number; grass: boolean;
  } | null {
    let best = -1;
    let height = 0;
    for (const i of this.nearbyMound(x, z)) {
      const r = this.moundR[i];
      const dist = Math.hypot(x - this.moundX[i], z - this.moundZ[i]);
      if (dist >= r) continue;
      const value = this.moundH[i] * moundKernel(dist / r);
      if (value > height) { height = value; best = i; }
    }
    if (best < 0 || height <= 0.005) return null;
    return {
      index: best, height,
      material: EARTH_MATERIALS[this.moundMaterial[best]] ?? 'terra',
      bornHours: this.moundBorn[best],
      grass: this.moundGrass[best] === 1,
    };
  }

  /** Golpe dominante no ponto (idade/grama p/ rebrota da parede). */
  digInfoAt(x: number, z: number): {
    index: number; depth: number; bornHours: number; grass: boolean;
  } | null {
    let best = -1;
    let depth = 0;
    for (const i of this.nearbyDig(x, z)) {
      const r = this.digR[i];
      const dist = Math.hypot(x - this.digX[i], z - this.digZ[i]);
      if (dist >= r) continue;
      const value = this.digDepth[i] * digKernel(dist / r);
      if (value > depth) { depth = value; best = i; }
    }
    if (best < 0 || depth <= 0.005) return null;
    return {
      index: best, depth,
      bornHours: this.digBorn[best], grass: this.digGrass[best] === 1,
    };
  }

  /**
   * Volume que um golpe novo realmente remove: integral, no
   * disco do golpe, do quanto a depressão nova passa da atual
   * (o golpe mais fundo manda — recavar o mesmo lugar remove
   * só a fatia nova). Amostragem em grade fina sobre typed
   * arrays, sem texto e sem objeto por amostra.
   */
  excavatedVolume(
    x: number, z: number, r: number, newDepth: number,
    capAt?: (x: number, z: number, depth: number) => number,
  ): number {
    const step = 0.18;
    let volume = 0;
    for (let gx = -r; gx <= r; gx += step) {
      for (let gz = -r; gz <= r; gz += step) {
        const dist = Math.hypot(gx, gz);
        if (dist >= r) continue;
        let target = newDepth * digKernel(dist / r);
        if (capAt) target = capAt(x + gx, z + gz, target);
        const current = this.depressionAt(x + gx, z + gz);
        if (target > current) volume += (target - current) * step * step;
      }
    }
    return volume;
  }

  /** Volume total guardado nos montes (conferência de conservação). */
  moundVolumeTotal(): number {
    let total = 0;
    for (let i = 0; i < this.moundCount; i++) {
      if (this.moundH[i] > 0) total += kernelVolume(this.moundR[i], this.moundH[i]);
    }
    return total;
  }

  /**
   * Deposita `volume` de terra ao lado de (x,z), na direção
   * preferida (lado do buraco), assentando em encosta/água:
   * candidato em água funda ou rampa forte perde para o vizinho
   * mais firme; monte em encosta espalha (raio maior, altura
   * menor, mesmo volume) e escorre um passo morro abaixo, sem
   * parede de terra flutuando. Devolve onde o monte ficou.
   */
  deposit(
    volume: number, x: number, z: number,
    dirX: number, dirZ: number,
    material: EarthMaterial, bornHours: number, grass: boolean,
    terrainAt: (x: number, z: number) => number,
    slopeAt: (x: number, z: number) => number,
    sourceRadius = 1.15,
  ): { x: number; z: number; r: number; height: number } {
    const baseAngle = Math.atan2(dirZ, dirX);
    // Raio que o monte terá ao assentar: o centro nasce longe o
    // bastante para o pé não invadir o buraco. Antes o centro
    // ficava a 2,35 m com raio de 1,9 m+ sobre um buraco de
    // 1,8 m de raio — a cúpula atravessava a depressão como uma
    // ponte e lia flutuando sobre ela (v22).
    const estimatedR = moundRadiusForVolume(volume, 1.3);
    const minDist = sourceRadius + estimatedR * 0.82 + 0.25;
    let best: { x: number; z: number; score: number } | null = null;
    // Leque de candidatos ao lado do buraco, já fora da pegada
    // dele; candidato cuja pegada ainda lê depressão (outro
    // buraco vizinho) perde forte para chão firme.
    for (const offset of [0, 0.55, -0.55, 1.1, -1.1, 1.7, -1.7, 2.4, -2.4, Math.PI]) {
      for (const dist of [minDist, minDist + 0.75, minDist + 1.6]) {
        const cx = x + Math.cos(baseAngle + offset) * dist;
        const cz = z + Math.sin(baseAngle + offset) * dist;
        const h = terrainAt(cx, cz);
        const slope = slopeAt(cx, cz);
        let score = Math.abs(offset) * 1.6 + (dist - minDist) * 0.7;
        if (h < 0.15) score += 6 + (0.15 - h) * 8; // água: último recurso
        score += Math.max(0, slope - 0.3) * 5;
        score += this.moundAt(cx, cz) * 1.9; // não empilha tudo num pico só
        // Depressão sob o centro e sob o pé voltado ao buraco:
        // monte assenta em chão firme, não sobre a escavação.
        score += this.depressionAt(cx, cz) * 14;
        const footX = cx - Math.cos(baseAngle + offset) * estimatedR * 0.72;
        const footZ = cz - Math.sin(baseAngle + offset) * estimatedR * 0.72;
        score += this.depressionAt(footX, footZ) * 7;
        if (!best || score < best.score) best = { x: cx, z: cz, score };
      }
    }
    let cx = best!.x;
    let cz = best!.z;
    const slope = slopeAt(cx, cz);
    // Escorre morro abaixo e espalha: mesmo volume, base maior.
    // O escorregamento não pode trazer o pé de volta ao buraco:
    // se aproximar demais da origem, mantém a distância mínima.
    if (slope > 0.32) {
      const e = 0.6;
      const gx = terrainAt(cx + e, cz) - terrainAt(cx - e, cz);
      const gz = terrainAt(cx, cz + e) - terrainAt(cx, cz - e);
      const gl = Math.hypot(gx, gz) || 1;
      const nx = cx - (gx / gl) * 0.55;
      const nz = cz - (gz / gl) * 0.55;
      if (Math.hypot(nx - x, nz - z) >= minDist) { cx = nx; cz = nz; }
    }
    const baseR = 1.3 * (slope > 0.32 ? 1.4 : slope > 0.18 ? 1.18 : 1);
    const r = moundRadiusForVolume(volume, baseR);
    const height = volume / (MOUND_KERNEL_VOLUME * r * r);
    const index = this.addMound(cx, cz, r, height, material, bornHours, grass);
    // Fundiu com monte existente e o raio cresceu: empurra o
    // centro para fora até o pé sair do buraco, seguindo o
    // chão ao lado. Volume não muda — só onde ele assenta.
    const actualR = this.moundR[index];
    const required = sourceRadius + actualR * 0.82 + 0.25;
    const dx = this.moundX[index] - x;
    const dz = this.moundZ[index] - z;
    const distNow = Math.hypot(dx, dz);
    if (distNow < required) {
      const ux = distNow > 0.01 ? dx / distNow : Math.cos(baseAngle);
      const uz = distNow > 0.01 ? dz / distNow : Math.sin(baseAngle);
      this.moundX[index] = x + ux * required;
      this.moundZ[index] = z + uz * required;
      this.rebuildGrids();
    }
    return {
      x: this.moundX[index], z: this.moundZ[index],
      r: this.moundR[index], height: this.moundH[index],
    };
  }

  /**
   * Monte salvo sobre buraco (versões até a v21 depositavam com
   * o pé dentro da depressão) assenta ao lado ao carregar:
   * centro empurrado para fora do buraco dominante até o pé
   * sair dele. Volume e altura intactos.
   */
  settleMoundsAwayFromDigs(): void {
    let moved = false;
    for (let m = 0; m < this.moundCount; m++) {
      if (this.moundH[m] <= 0.005) continue;
      for (let d = 0; d < this.digCount; d++) {
        if (this.digDepth[d] <= 0.05) continue;
        const dx = this.moundX[m] - this.digX[d];
        const dz = this.moundZ[m] - this.digZ[d];
        const dist = Math.hypot(dx, dz);
        const required = this.digR[d] + this.moundR[m] * 0.82 + 0.25;
        if (dist >= required) continue;
        // Só corrige invasão de verdade: pé lendo depressão.
        const ux = dist > 0.01 ? dx / dist : 1;
        const uz = dist > 0.01 ? dz / dist : 0;
        const footX = this.moundX[m] - ux * this.moundR[m] * 0.72;
        const footZ = this.moundZ[m] - uz * this.moundR[m] * 0.72;
        if (this.depressionAt(footX, footZ) < 0.04
          && this.depressionAt(this.moundX[m], this.moundZ[m]) < 0.04) continue;
        this.moundX[m] = this.digX[d] + ux * required;
        this.moundZ[m] = this.digZ[d] + uz * required;
        moved = true;
      }
    }
    if (moved) this.rebuildGrids();
  }

  /**
   * Tira `volume` dos montes perto de (x,z) (aterrar/mover).
   * Devolve quanto conseguiu tirar; monte esgotado some.
   */
  takeMoundVolume(
    x: number, z: number, volume: number, maxDist: number,
  ): number {
    const order: number[] = [];
    for (let i = 0; i < this.moundCount; i++) {
      if (this.moundH[i] <= 0.005) continue;
      const dist = Math.hypot(this.moundX[i] - x, this.moundZ[i] - z);
      if (dist <= maxDist + this.moundR[i]) order.push(i);
    }
    order.sort((a, b) => Math.hypot(this.moundX[a] - x, this.moundZ[a] - z)
      - Math.hypot(this.moundX[b] - x, this.moundZ[b] - z));
    let taken = 0;
    for (const i of order) {
      if (taken >= volume) break;
      const available = kernelVolume(this.moundR[i], this.moundH[i]);
      const use = Math.min(available, volume - taken);
      this.moundH[i] -= use / (MOUND_KERNEL_VOLUME * this.moundR[i] * this.moundR[i]);
      if (this.moundH[i] < 0.01) this.moundH[i] = 0;
      taken += use;
    }
    return taken;
  }

  /** Há monte aproveitável perto do ponto? (aterrar exige terra). */
  moundVolumeNear(x: number, z: number, maxDist: number): number {
    let total = 0;
    for (let i = 0; i < this.moundCount; i++) {
      if (this.moundH[i] <= 0.005) continue;
      if (Math.hypot(this.moundX[i] - x, this.moundZ[i] - z)
        <= maxDist + this.moundR[i]) {
        total += kernelVolume(this.moundR[i], this.moundH[i]);
      }
    }
    return total;
  }

  /** Volume de um monte pelo índice. */
  moundVolume(index: number): number {
    return this.moundH[index] > 0
      ? kernelVolume(this.moundR[index], this.moundH[index]) : 0;
  }


  /** Tira volume de UM monte (tampar pelo monte mirado). */
  takeMoundByIndex(index: number, volume: number): number {
    const available = this.moundVolume(index);
    const use = Math.min(available, Math.max(0, volume));
    if (use <= 0) return 0;
    this.moundH[index] -= use
      / (MOUND_KERNEL_VOLUME * this.moundR[index] * this.moundR[index]);
    if (this.moundH[index] < 0.01) this.moundH[index] = 0;
    return use;
  }

  /** Buraco vizinho a tampar: o mais fundo dentro do alcance. */
  nearestDig(x: number, z: number, maxDist: number): number {
    let best = -1;
    let bestScore = 0;
    for (let i = 0; i < this.digCount; i++) {
      if (this.digDepth[i] <= 0.01) continue;
      const dist = Math.hypot(this.digX[i] - x, this.digZ[i] - z);
      if (dist > maxDist) continue;
      const score = this.digDepth[i] - dist * 0.05;
      if (score > bestScore) { bestScore = score; best = i; }
    }
    return best;
  }

  /** Golpe que mais contribui no ponto (aterrar reduz esse). */
  dominantDig(x: number, z: number, maxDist: number): number {
    let best = -1;
    let bestValue = 0.04;
    for (let i = 0; i < this.digCount; i++) {
      if (this.digDepth[i] <= 0.01) continue;
      if (Math.hypot(this.digX[i] - x, this.digZ[i] - z) > maxDist) continue;
      const dist = Math.hypot(x - this.digX[i], z - this.digZ[i]);
      if (dist >= this.digR[i]) continue;
      const value = this.digDepth[i] * digKernel(dist / this.digR[i]);
      if (value > bestValue) { bestValue = value; best = i; }
    }
    return best;
  }

  hasRootStrokeNear(x: number, z: number, radius: number): boolean {
    for (let i = 0; i < this.digCount; i++) {
      if (this.digRoot[i] === 1
        && Math.hypot(this.digX[i] - x, this.digZ[i] - z) < radius
        && Math.hypot(this.digX[i] - x, this.digZ[i] - z) > 0.01) return true;
    }
    return false;
  }

  /** Compacta: descarta zerados, funde duplicados no mesmo lugar. */
  compact(): void {
    const digs: number[] = [];
    for (let i = 0; i < this.digCount; i++) {
      if (!(this.digDepth[i] > 0.01)) continue;
      const near = digs.find((j) => Math.hypot(
        this.digX[j] - this.digX[i], this.digZ[j] - this.digZ[i],
      ) < 0.18 && Math.abs(this.digR[j] - this.digR[i]) < 0.2);
      if (near === undefined) digs.push(i);
      else if (this.digDepth[i] > this.digDepth[near]) {
        this.digX[near] = this.digX[i]; this.digZ[near] = this.digZ[i];
        this.digR[near] = this.digR[i]; this.digDepth[near] = this.digDepth[i];
        this.digBorn[near] = this.digBorn[i];
        this.digGrass[near] = this.digGrass[i];
        this.digRoot[near] = this.digRoot[i];
      } else if (this.digRoot[i] === 1) this.digRoot[near] = 1;
    }
    const copyDig = (from: number, to: number) => {
      this.digX[to] = this.digX[from]; this.digZ[to] = this.digZ[from];
      this.digR[to] = this.digR[from]; this.digDepth[to] = this.digDepth[from];
      this.digBorn[to] = this.digBorn[from];
      this.digGrass[to] = this.digGrass[from];
      this.digRoot[to] = this.digRoot[from];
    };
    digs.forEach((from, to) => { if (from !== to) copyDig(from, to); });
    this.digCount = digs.length;

    const mounds: number[] = [];
    for (let i = 0; i < this.moundCount; i++) {
      if (!(this.moundH[i] > 0.01)) continue;
      const near = mounds.find((j) => Math.hypot(
        this.moundX[j] - this.moundX[i], this.moundZ[j] - this.moundZ[i],
      ) < 0.4);
      if (near === undefined) mounds.push(i);
      else {
        const volume = kernelVolume(this.moundR[near], this.moundH[near])
          + kernelVolume(this.moundR[i], this.moundH[i]);
        this.moundR[near] = moundRadiusForVolume(
          volume, Math.max(this.moundR[near], this.moundR[i]),
        );
        this.moundH[near] = volume
          / (MOUND_KERNEL_VOLUME * this.moundR[near] * this.moundR[near]);
      }
    }
    const copyMound = (from: number, to: number) => {
      this.moundX[to] = this.moundX[from]; this.moundZ[to] = this.moundZ[from];
      this.moundR[to] = this.moundR[from]; this.moundH[to] = this.moundH[from];
      this.moundBorn[to] = this.moundBorn[from];
      this.moundGrass[to] = this.moundGrass[from];
      this.moundMaterial[to] = this.moundMaterial[from];
    };
    mounds.forEach((from, to) => { if (from !== to) copyMound(from, to); });
    this.moundCount = mounds.length;
    this.rebuildGrids();
  }

  /**
   * Migração de layout (v25): terra mexida acompanha a ilha
   * triplicada — posição ×3 preserva o lugar relativo; raio,
   * profundidade e volume ficam os mesmos (buraco não vira
   * cratera, só muda de endereço junto com a ilha).
   */
  scalePositions(factor: number): void {
    if (factor === 1) return;
    for (let i = 0; i < this.digCount; i++) {
      this.digX[i] *= factor;
      this.digZ[i] *= factor;
    }
    for (let i = 0; i < this.moundCount; i++) {
      this.moundX[i] *= factor;
      this.moundZ[i] *= factor;
    }
    this.rebuildGrids();
  }

  clear(): void {
    this.digCount = 0;
    this.moundCount = 0;
    this.digGrid.clear();
    this.moundGrid.clear();
  }

  /** Importa golpes do formato antigo (objetos JSON) p/ os blocos. */
  importStrokes(strokes: readonly DigStroke[], bornHours: number, grassAt: (x: number, z: number) => boolean): void {
    for (const s of strokes) {
      if (!Number.isFinite(s.x) || !Number.isFinite(s.z) || !(s.depth > 0.01)) continue;
      this.addDig(
        s.x, s.z, clamp(s.r || 1.8, 0.5, 2.2),
        Math.min(HOLE_MAX_DEPTH, s.depth), bornHours, grassAt(s.x, s.z),
        !!s.root,
      );
    }
  }

  // --- Save binário nativo -------------------------------------------------
  // O bloco vai gravado como está: cabeçalho + colunas Float32/
  // Uint8 copiadas byte a byte. No localStorage (que só guarda
  // texto) ele entra em base64 — a única conversão é a do meio
  // de armazenamento, nenhum valor vira texto decimal nem passa
  // por JSON. O resto do save continua JSON (inventário etc.).

  toBytes(): Uint8Array {
    this.compact();
    // Quantização 16 bits (v17): posição em ±256 m (passo de
    // 7,8 mm, erro máximo de 3,9 mm — imperceptível ao
    // recarregar), raio/profundidade em 0–4 m (passo de
    // 0,06 mm). Nascimento em minutos uint32 (rebrota lê em
    // horas; precisão de minuto basta e não estoura). Normal
    // não vai ao save: é recalculada da malha ao carregar.
    // Por entrada: 22 bytes (v1) → 14 bytes (v2).
    const bytes = new Uint8Array(
      16 + (this.digCount + this.moundCount) * 14,
    );
    const view = new DataView(bytes.buffer);
    view.setUint32(0, 0x45525448); // 'ERTH'
    view.setUint32(4, 4); // v4: posição ±512 m (ilha triplicada, v25)
    view.setUint32(8, this.digCount);
    view.setUint32(12, this.moundCount);
    let offset = 16;
    const putEntry = (
      x: number, z: number, r: number, h: number, born: number,
      flagA: number, flagB: number,
    ) => {
      view.setInt16(offset, quantizePos(x)); offset += 2;
      view.setInt16(offset, quantizePos(z)); offset += 2;
      view.setUint16(offset, quantizeSize(r)); offset += 2;
      view.setUint16(offset, quantizeSize(h)); offset += 2;
      view.setUint32(offset, Math.max(0, Math.round(born * 60)));
      offset += 4;
      bytes[offset++] = flagA;
      bytes[offset++] = flagB;
    };
    for (let i = 0; i < this.digCount; i++) {
      putEntry(
        this.digX[i], this.digZ[i], this.digR[i], this.digDepth[i],
        this.digBorn[i], this.digGrass[i], this.digRoot[i],
      );
    }
    for (let i = 0; i < this.moundCount; i++) {
      putEntry(
        this.moundX[i], this.moundZ[i], this.moundR[i], this.moundH[i],
        this.moundBorn[i], this.moundGrass[i], this.moundMaterial[i],
      );
    }
    return bytes;
  }

  static fromBytes(bytes: Uint8Array): EarthField | null {
    if (bytes.length < 16) return null;
    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    if (view.getUint32(0) !== 0x45525448) return null;
    const version = view.getUint32(4);
    if (version !== 1 && version !== 2 && version !== 3 && version !== 4) return null;
    const digCount = view.getUint32(8);
    const moundCount = view.getUint32(12);
    if (digCount > MAX_ENTRIES || moundCount > MAX_ENTRIES) return null;
    const field = new EarthField();
    field.ensureDig(Math.max(1, digCount));
    field.ensureMound(Math.max(1, moundCount));
    let offset = 16;
    if (version >= 2) {
      // Bloco quantizado (v17; v3 só marca o perfil novo do monte).
      const expected = 16 + (digCount + moundCount) * 14;
      if (bytes.length < expected) return null;
      const getEntry = (
        xs: Float32Array, zs: Float32Array, rs: Float32Array,
        hs: Float32Array, borns: Float32Array,
        flagsA: Uint8Array, flagsB: Uint8Array, i: number,
      ) => {
        const range = version >= 4 ? 512 : 256;
        xs[i] = dequantizePos(view.getInt16(offset), range); offset += 2;
        zs[i] = dequantizePos(view.getInt16(offset), range); offset += 2;
        rs[i] = dequantizeSize(view.getUint16(offset)); offset += 2;
        hs[i] = dequantizeSize(view.getUint16(offset)); offset += 2;
        borns[i] = view.getUint32(offset) / 60; offset += 4;
        flagsA[i] = bytes[offset++];
        flagsB[i] = bytes[offset++];
      };
      for (let i = 0; i < digCount; i++) {
        getEntry(
          field.digX, field.digZ, field.digR, field.digDepth,
          field.digBorn, field.digGrass, field.digRoot, i,
        );
      }
      for (let i = 0; i < moundCount; i++) {
        getEntry(
          field.moundX, field.moundZ, field.moundR, field.moundH,
          field.moundBorn, field.moundGrass, field.moundMaterial, i,
        );
      }
    } else {
      // Bloco v1 (Float32 byte a byte): migra preservando tudo;
      // o próximo save já sai quantizado em v2.
      const expected = 16 + (digCount + moundCount) * 5 * 4
        + digCount * 2 + moundCount * 2;
      if (bytes.length < expected) return null;
      const getFloats = (columns: Float32Array[], count: number) => {
        for (const column of columns) {
          new Uint8Array(column.buffer, column.byteOffset, count * 4)
            .set(bytes.subarray(offset, offset + count * 4));
          offset += count * 4;
        }
      };
      getFloats(
        [field.digX, field.digZ, field.digR, field.digDepth, field.digBorn],
        digCount,
      );
      field.digGrass.set(bytes.subarray(offset, offset + digCount));
      offset += digCount;
      field.digRoot.set(bytes.subarray(offset, offset + digCount));
      offset += digCount;
      getFloats(
        [field.moundX, field.moundZ, field.moundR, field.moundH, field.moundBorn],
        moundCount,
      );
      field.moundGrass.set(bytes.subarray(offset, offset + moundCount));
      offset += moundCount;
      field.moundMaterial.set(bytes.subarray(offset, offset + moundCount));
    }
    field.digCount = digCount;
    field.moundCount = moundCount;
    if (version < 3) {
      // Monte antigo tinha o perfil do buraco (integral ~1,382);
      // na cúpula (integral ~0,934) o raio espalha na razão das
      // raízes para guardar o mesmo volume com a mesma altura.
      const spread = Math.sqrt(1.3823 / MOUND_KERNEL_VOLUME);
      for (let i = 0; i < moundCount; i++) field.moundR[i] *= spread;
    }
    field.rebuildGrids();
    return field;
  }

  /** Base64 do bloco binário (meio texto do localStorage). */
  toBase64(): string {
    const bytes = this.toBytes();
    let binary = '';
    const chunk = 0x8000;
    for (let i = 0; i < bytes.length; i += chunk) {
      binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
    }
    return btoa(binary);
  }

  static fromBase64(text: string): EarthField | null {
    try {
      const binary = atob(text);
      const bytes = new Uint8Array(binary.length);
      for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
      return EarthField.fromBytes(bytes);
    } catch {
      return null;
    }
  }
}

/**
 * Material do monte pela ORIGEM (não pelo lugar do depósito):
 * buraco cavado onde era grama deposita TERRA — a camada pode
 * ler areia num bolsão arenoso sob a grama, mas o monte na
 * grama não nasce areia. Areia de origem arenosa continua
 * areia; material duro (terra dura/cascalho/pedra/rocha)
 * continua duro, é o que saiu do buraco.
 */
export function moundMaterialForOrigin(
  material: EarthMaterial, originGrass: boolean,
): EarthMaterial {
  if (!originGrass) return material;
  return material === 'areia' || material === 'raiz' ? 'terra' : material;
}

/**
 * Rebrota: fração de verde voltando na terra mexida, por horas
 * de jogo desde o golpe/depósito. Monte reverdece mais rápido
 * (terra solta por cima: começa às 3 h, maduro às 18 h),
 * parede de buraco mais devagar (começa às 8 h, madura às
 * 36 h) — antes eram 35 h/74 h e nunca lia grama de verdade.
 * Só vale onde a origem tinha grama — quem chama confere a
 * flag vinda da origem; areia continua areia.
 */
export function regrowthFactor(ageHours: number, mound: boolean): number {
  if (mound) return clamp((ageHours - 3) / 15, 0, 1);
  return clamp((ageHours - 8) / 28, 0, 1);
}

/**
 * Superfície madura lendo grama de verdade: como a rebrota
 * mistura a cor exposta. `grassMix` é quanto a cor exposta
 * vira verde pleno (1 na maturidade, não 0,85/0,7 de antes).
 * `amountScale` é quanto da cor exposta ainda manda sobre a
 * base do terreno: onde a base já é grama, vai a ~0 e a
 * textura original volta inteira; onde o monte de origem
 * gramada pousou sobre areia, fica alto e quem lê grama é a
 * cor verde plena carregada com a terra.
 */
export function regrowthSurface(
  green: number, baseIsGrass: boolean,
): { grassMix: number; amountScale: number } {
  const g = clamp(green, 0, 1);
  return {
    grassMix: g,
    amountScale: baseIsGrass ? 1 - g : 1 - g * 0.15,
  };
}
