/**
 * Camada 5 · Parte 1 — troncos físicos e pátio do aparato.
 * Lógica pura (sem Three.js/DOM), testável em Node: tamanhos,
 * peso, modo de transporte, corte em pedaços menores, vaga da
 * pilha no pátio, veredito de colocação e normalização do save.
 *
 * Desenho aprovado pelo Thiago: aparato FIXO e evolutivo. Nesta
 * parte só o pátio (base simples onde troncos são levados e
 * empilhados) — estrutura de elevação, roldana, cobertura e o
 * experimento de encaixe livre vêm nas partes seguintes.
 */

export type LogSize = 'galho' | 'medio' | 'grande';
export type LogState = 'chao' | 'carregando' | 'arrastando' | 'empilhado' | 'barco';

export interface LogSpec {
  label: string;
  /** Comprimento do tronco (m). */
  length: number;
  /** Raio do tronco (m). */
  radius: number;
  /** Peso aproximado (kg) — manda no ritmo de quem carrega/arrasta. */
  weight: number;
  /** Como o jogador move: na mão, carregado devagar ou arrastado. */
  carry: 'mao' | 'ombro' | 'arrastar';
  /** Fator de velocidade do jogador com este tronco. */
  speedFactor: number;
  /** Golpes de machado comum para cortar em pedaços menores. */
  cutHits: number;
}

export const LOG_SPECS: Record<LogSize, LogSpec> = {
  // Galho carregável na mão: leve, quase não segura o passo.
  galho: {
    label: 'Galho comprido', length: 1.7, radius: 0.07, weight: 3,
    carry: 'mao', speedFactor: 0.92, cutHits: 2,
  },
  // Tronco médio: vai no ombro, carregado devagar.
  medio: {
    label: 'Tronco médio', length: 3.2, radius: 0.16, weight: 18,
    carry: 'ombro', speedFactor: 0.55, cutHits: 3,
  },
  // Tronco grande: não carrega — arrasta pelo chão, ponta no solo.
  grande: {
    label: 'Tronco grande', length: 5.2, radius: 0.28, weight: 55,
    carry: 'arrastar', speedFactor: 0.38, cutHits: 4,
  },
};

export interface PhysicalLog {
  id: string;
  size: LogSize;
  x: number;
  y: number;
  z: number;
  /** Giro no plano (rad): eixo do tronco = (sin rot, cos rot). */
  rot: number;
  state: LogState;
  /** Vaga na pilha do pátio (só empilhado). */
  stackIndex?: number;
  /** Golpes de machado já dados para cortar (persiste). */
  cutProgress: number;
}

export interface ApparatusYard {
  x: number;
  y: number;
  z: number;
  rot: number;
}

/** Raio do pátio: cabe o tronco grande (5,2 m) com folga de giro. */
export const YARD_RADIUS = 4.2;
/** Troncos por camada da pilha e camadas — pilha legível, sem torre. */
export const STACK_PER_LAYER = 5;
export const STACK_LAYERS = 5;
export const STACK_CAPACITY = STACK_PER_LAYER * STACK_LAYERS;

export interface Layer5Save {
  /** Troncos iniciais já semeados (cortar todos não ressuscita). */
  seeded?: boolean;
  logs: PhysicalLog[];
  yard: ApparatusYard | null;
  heldId: string | null;
  nextId: number;
}

const SIZES: LogSize[] = ['galho', 'medio', 'grande'];
const STATES: LogState[] = ['chao', 'carregando', 'arrastando', 'empilhado', 'barco'];

function finite(value: unknown, fallback = 0): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : fallback;
}

/** Valida/migra o save da Camada 5; save antigo (sem campo) = null. */
export function normalizeLayer5(raw: unknown): Layer5Save | null {
  if (!raw || typeof raw !== 'object') return null;
  const data = raw as Partial<Layer5Save>;
  if (!Array.isArray(data.logs)) return null;
  const logs: PhysicalLog[] = [];
  const seen = new Set<string>();
  for (const entry of data.logs as PhysicalLog[]) {
    if (!entry || typeof entry.id !== 'string' || seen.has(entry.id)) continue;
    if (!SIZES.includes(entry.size)) continue;
    if (!Number.isFinite(entry.x) || !Number.isFinite(entry.z)) continue;
    seen.add(entry.id);
    const state = STATES.includes(entry.state) ? entry.state : 'chao';
    logs.push({
      id: entry.id,
      size: entry.size,
      x: entry.x,
      y: finite(entry.y),
      z: entry.z,
      rot: finite(entry.rot),
      state,
      stackIndex: state === 'empilhado'
        && typeof entry.stackIndex === 'number' && Number.isFinite(entry.stackIndex)
        ? Math.max(0, Math.min(STACK_CAPACITY - 1, Math.floor(entry.stackIndex)))
        : undefined,
      cutProgress: Math.max(0, Math.floor(finite(entry.cutProgress))),
    });
  }
  // Pilha sem buraco nem vaga repetida: reordena pela vaga salva.
  const stacked = logs.filter((l) => l.state === 'empilhado')
    .sort((a, b) => (a.stackIndex ?? 0) - (b.stackIndex ?? 0));
  stacked.forEach((log, index) => { log.stackIndex = index; });
  const yardRaw = data.yard;
  const yard = yardRaw && Number.isFinite(yardRaw.x) && Number.isFinite(yardRaw.z)
    ? {
      x: yardRaw.x, y: finite(yardRaw.y), z: yardRaw.z, rot: finite(yardRaw.rot),
    }
    : null;
  // Empilhado sem pátio não existe: volta ao chão onde estava.
  if (!yard) {
    for (const log of logs) {
      if (log.state === 'empilhado') {
        log.state = 'chao';
        log.stackIndex = undefined;
      }
    }
  }
  const heldId = typeof data.heldId === 'string'
    && logs.some((l) => l.id === data.heldId
      && (l.state === 'carregando' || l.state === 'arrastando'))
    ? data.heldId
    : null;
  // Carregando/arrastando sem ser o segurado volta ao chão.
  for (const log of logs) {
    if ((log.state === 'carregando' || log.state === 'arrastando')
      && log.id !== heldId) log.state = 'chao';
  }
  const maxNumericId = logs.reduce((max, log) => {
    const match = /^log-(\d+)$/.exec(log.id);
    return match ? Math.max(max, Number(match[1])) : max;
  }, 0);
  return {
    seeded: data.seeded === true,
    logs,
    yard,
    heldId,
    nextId: Math.max(maxNumericId + 1, Math.floor(finite(data.nextId, 1))),
  };
}

/**
 * Cortar com machado: cada golpe conta (machado grande vale 2);
 * completou, o tronco vira pedaços menores — grande em dois
 * médios, médio em dois galhos, galho em madeira de mochila.
 */
export function cutLog(
  log: PhysicalLog,
  axePower: number,
): { cut: boolean; pieces: LogSize[]; madeira: number } {
  log.cutProgress += Math.max(1, Math.floor(axePower));
  if (log.cutProgress < LOG_SPECS[log.size].cutHits) {
    return { cut: false, pieces: [], madeira: 0 };
  }
  if (log.size === 'grande') return { cut: true, pieces: ['medio', 'medio'], madeira: 0 };
  if (log.size === 'medio') return { cut: true, pieces: ['galho', 'galho'], madeira: 0 };
  return { cut: true, pieces: [], madeira: 2 };
}

/** Fator de velocidade com o tronco segurado (1 = mãos livres). */
export function heldSpeedFactor(log: PhysicalLog | null): number {
  return log ? LOG_SPECS[log.size].speedFactor : 1;
}

/**
 * Vaga da pilha: fileiras lado a lado, camada sobre camada, todos
 * alinhados ao eixo do pátio. Devolve centro local (antes do giro
 * do pátio) e altura sobre a base.
 */
export function stackSlot(index: number): { across: number; height: number } {
  const clamped = Math.max(0, Math.min(STACK_CAPACITY - 1, Math.floor(index)));
  const layer = Math.floor(clamped / STACK_PER_LAYER);
  const row = clamped % STACK_PER_LAYER;
  return {
    across: (row - (STACK_PER_LAYER - 1) / 2) * 0.64,
    height: 0.3 + layer * 0.52,
  };
}

/** Centro mundial de uma vaga da pilha. */
export function stackSlotWorld(
  yard: ApparatusYard,
  index: number,
): { x: number; y: number; z: number; rot: number } {
  const slot = stackSlot(index);
  // Tronco empilhado atravessado em relação à frente do pátio:
  // quem chega vê a pilha de lado, fileira abrindo ao longo do
  // eixo do pátio.
  const ax = Math.sin(yard.rot);
  const az = Math.cos(yard.rot);
  return {
    x: yard.x + ax * slot.across,
    y: yard.y + slot.height,
    z: yard.z + az * slot.across,
    rot: yard.rot + Math.PI / 2,
  };
}

/** Jogador/tronco dentro do pátio (margem para empilhar da borda)? */
export function insideYard(
  yard: ApparatusYard | null,
  x: number,
  z: number,
  margin = 0,
): boolean {
  if (!yard) return false;
  return Math.hypot(x - yard.x, z - yard.z) <= YARD_RADIUS + margin;
}

export interface YardPlacementInput {
  distance: number;
  height: number;
  slope: number;
  heightRange: number;
  brushFactor: number;
  blocked: boolean;
  inHole: boolean;
}

/**
 * Local compatível do pátio: chão firme e nivelado o bastante
 * para a base que vai crescer (elevação/roldana depois), fora da
 * água, do arbusto fechado, do buraco e de tronco/pedra/estrutura.
 */
export function yardPlacement(
  input: YardPlacementInput,
): { valid: boolean; reason: string } {
  if (input.distance > 9) {
    return { valid: false, reason: 'Longe demais — chegue perto do lugar do pátio' };
  }
  if (input.height < 0.35) {
    return { valid: false, reason: 'Na água ou na areia molhada o pátio afunda' };
  }
  if (input.inHole) {
    return { valid: false, reason: 'Dentro de buraco não é base — tampe ou escolha outro lugar' };
  }
  if (input.blocked) {
    return { valid: false, reason: 'Tem tronco, pedra ou construção no meio do pátio' };
  }
  if (input.brushFactor < 0.8) {
    return { valid: false, reason: 'Mato fechado aqui — o pátio precisa de clareira' };
  }
  if (input.slope > 0.32 || input.heightRange > 1.15) {
    return { valid: false, reason: 'Encosta demais — a base do aparato pede chão nivelado' };
  }
  return { valid: true, reason: 'Chão firme e nivelado para o pátio' };
}

/**
 * Altura de repouso do tronco deitado: lê o chão nas duas pontas
 * e no meio (terra mexida inclusa, quem chama fornece), apoia na
 * média alta — não flutua sobre o buraco nem enterra na encosta.
 * Devolve também a inclinação ao longo do eixo.
 */
export function logRestPose(
  size: LogSize,
  groundAt: (t: number) => number,
): { y: number; pitch: number } {
  const spec = LOG_SPECS[size];
  const endA = groundAt(-0.42);
  const mid = groundAt(0);
  const endB = groundAt(0.42);
  const support = Math.max(mid, (endA + endB) / 2);
  const pitch = Math.atan2(endB - endA, spec.length * 0.84);
  return { y: support + spec.radius * 0.92, pitch };
}

/** Distância de um ponto ao eixo do tronco (colisão/plataforma). */
export function distanceToLogAxis(
  log: PhysicalLog,
  x: number,
  z: number,
): number {
  const spec = LOG_SPECS[log.size];
  const ax = Math.sin(log.rot);
  const az = Math.cos(log.rot);
  const dx = x - log.x;
  const dz = z - log.z;
  const along = Math.max(
    -spec.length / 2,
    Math.min(spec.length / 2, dx * ax + dz * az),
  );
  const px = log.x + ax * along;
  const pz = log.z + az * along;
  return Math.hypot(x - px, z - pz);
}
