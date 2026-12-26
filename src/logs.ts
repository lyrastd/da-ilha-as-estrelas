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
export type LogState = 'chao' | 'carregando' | 'arrastando' | 'empilhado' | 'barco' | 'experimento';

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
  /** Integridade do tronco (1 = são; teste ruim do experimento gasta). */
  condition?: number;
}

export type ApparatusUpgrade = 'elevacao' | 'roldana' | 'cobertura';

export interface ApparatusUpgrades {
  elevacao: boolean;
  roldana: boolean;
  cobertura: boolean;
}

export type ExperimentJoint =
  | 'apoio' | 'fibra' | 'corda' | 'corda_grossa' | 'encaixe';

export type ExperimentStatus =
  | 'montando' | 'firme' | 'cedendo' | 'entortado' | 'desabado';

export interface ExperimentPiece {
  logId: string;
  size: LogSize;
  /** Centro local no pátio, antes do giro do pátio (m). */
  x: number;
  z: number;
  /** Giro local do tronco (rad). */
  rot: number;
  /** Andar do encaixe: 0 no chão, sobe com as melhorias. */
  level: number;
  joint: ExperimentJoint;
  /** Inclinação que o teste deixou (rad) e queda (m). */
  lean: number;
  drop: number;
  fallen: boolean;
}

export interface ApparatusExperiment {
  pieces: ExperimentPiece[];
  status: ExperimentStatus;
  /** Última integridade calculada no teste (0..1). */
  integrity: number;
  tests: number;
}

export interface ApparatusYard {
  x: number;
  y: number;
  z: number;
  rot: number;
  /** Camada 6: melhorias construídas, em sequência. */
  upgrades: ApparatusUpgrades;
  /** Camada 6: experimento de encaixes livres com troncos reais. */
  experiment: ApparatusExperiment;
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
const STATES: LogState[] = ['chao', 'carregando', 'arrastando', 'empilhado', 'barco', 'experimento'];

function finite(value: unknown, fallback = 0): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : fallback;
}


export const APPARATUS_UPGRADE_ORDER: ApparatusUpgrade[] = [
  'elevacao', 'roldana', 'cobertura',
];

export const APPARATUS_UPGRADE_META: Record<ApparatusUpgrade, {
  label: string;
  unlock: string;
  cost: Partial<Record<string, number>>;
}> = {
  elevacao: {
    label: 'Estrutura de elevação',
    unlock: 'libera a jangada com vela e o 2º andar do experimento',
    cost: { estrutura: 8, corda: 2, pedra: 2 },
  },
  roldana: {
    label: 'Roldana e guincho',
    unlock: 'libera o barco a motor e o 3º andar do experimento',
    cost: { madeira: 6, corda_grossa: 1, pedra: 2 },
  },
  cobertura: {
    label: 'Cobertura do aparato',
    unlock: 'libera a torre de vigia e protege o experimento da chuva',
    cost: { tabua: 6, estrutura: 6, corda: 2 },
  },
};

export function emptyApparatusUpgrades(): ApparatusUpgrades {
  return { elevacao: false, roldana: false, cobertura: false };
}

export function emptyExperiment(): ApparatusExperiment {
  return { pieces: [], status: 'montando', integrity: 0, tests: 0 };
}

export function normalizeApparatusUpgrades(raw: unknown): ApparatusUpgrades {
  const data = raw && typeof raw === 'object'
    ? raw as Partial<ApparatusUpgrades> : {};
  const elevacao = data.elevacao === true;
  const roldana = elevacao && data.roldana === true;
  const cobertura = roldana && data.cobertura === true;
  return { elevacao, roldana, cobertura };
}

export function nextApparatusUpgrade(
  upgrades: ApparatusUpgrades,
): ApparatusUpgrade | null {
  return APPARATUS_UPGRADE_ORDER.find((key) => !upgrades[key]) ?? null;
}

/** Andar máximo do experimento conforme o aparato cresceu. */
export function experimentMaxLevel(upgrades: ApparatusUpgrades): number {
  if (upgrades.cobertura) return 3;
  if (upgrades.roldana) return 3;
  if (upgrades.elevacao) return 2;
  return 1;
}

const JOINTS: ExperimentJoint[] = [
  'apoio', 'fibra', 'corda', 'corda_grossa', 'encaixe',
];
const EXPERIMENT_STATUSES: ExperimentStatus[] = [
  'montando', 'firme', 'cedendo', 'entortado', 'desabado',
];

export function normalizeExperiment(
  raw: unknown,
  logs: PhysicalLog[],
): ApparatusExperiment {
  if (!raw || typeof raw !== 'object') return emptyExperiment();
  const data = raw as Partial<ApparatusExperiment>;
  const byId = new Map(logs.map((log) => [log.id, log]));
  const pieces: ExperimentPiece[] = [];
  const seen = new Set<string>();
  if (Array.isArray(data.pieces)) {
    for (const entry of data.pieces as ExperimentPiece[]) {
      if (!entry || typeof entry.logId !== 'string' || seen.has(entry.logId)) continue;
      const log = byId.get(entry.logId);
      if (!log) continue;
      seen.add(entry.logId);
      pieces.push({
        logId: entry.logId,
        size: log.size,
        x: Math.max(-3.4, Math.min(3.4, finite(entry.x))),
        z: Math.max(-3.4, Math.min(3.4, finite(entry.z))),
        rot: finite(entry.rot),
        level: Math.max(0, Math.min(3, Math.floor(finite(entry.level)))),
        joint: JOINTS.includes(entry.joint) ? entry.joint : 'apoio',
        lean: Math.max(-0.6, Math.min(0.6, finite(entry.lean))),
        drop: Math.max(0, Math.min(2.4, finite(entry.drop))),
        fallen: entry.fallen === true,
      });
      if (entry.fallen !== true) log.state = 'experimento';
    }
  }
  return {
    pieces,
    status: EXPERIMENT_STATUSES.includes(data.status as ExperimentStatus)
      ? data.status as ExperimentStatus : 'montando',
    integrity: Math.max(0, Math.min(1, finite(data.integrity))),
    tests: Math.max(0, Math.floor(finite(data.tests))),
  };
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
      condition: Math.max(0.15, Math.min(1, finite(entry.condition, 1))),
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
      upgrades: normalizeApparatusUpgrades(yardRaw.upgrades),
      experiment: normalizeExperiment(yardRaw.experiment, logs),
    }
    : null;
  // Empilhado sem pátio não existe: volta ao chão onde estava.
  if (!yard) {
    for (const log of logs) {
      if (log.state === 'empilhado' || log.state === 'experimento') {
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

// --- Camada 6: experimento de encaixes livres ---------------------------
//
// O jogador posiciona troncos reais no pátio (centro, giro, andar
// e junta de cada um). O teste NÃO é receita disfarçada: o jogo
// calcula apoio, centro de massa, qualidade das juntas, carga e
// integridade dos troncos. Bem apoiado e amarrado fica firme;
// apoio/junta fracos cedem ou entortam; centro de massa fora da
// base ou integridade baixa desaba — e o tronco guarda o dano.

export const EXPERIMENT_JOINT_QUALITY: Record<ExperimentJoint, number> = {
  apoio: 0.35,
  fibra: 0.55,
  corda: 0.78,
  corda_grossa: 0.95,
  encaixe: 0.88,
};

export const EXPERIMENT_JOINT_LABEL: Record<ExperimentJoint, string> = {
  apoio: 'só apoiado',
  fibra: 'amarra de fibra',
  corda: 'amarra de corda',
  corda_grossa: 'amarra de corda grossa',
  encaixe: 'encaixe entalhado',
};

export interface ExperimentEvaluation {
  integrity: number;
  outcome: Exclude<ExperimentStatus, 'montando'>;
  support: number;
  balance: number;
  joint: number;
  load: number;
  condition: number;
  centerMass: { x: number; z: number };
  weakestLogId: string | null;
  pieceScores: Record<string, number>;
}

interface SegmentPoint { x: number; z: number; t: number }

function pieceEndpoints(piece: ExperimentPiece): [SegmentPoint, SegmentPoint] {
  const spec = LOG_SPECS[piece.size];
  const ax = Math.sin(piece.rot);
  const az = Math.cos(piece.rot);
  return [
    { x: piece.x - ax * spec.length / 2, z: piece.z - az * spec.length / 2, t: -0.5 },
    { x: piece.x + ax * spec.length / 2, z: piece.z + az * spec.length / 2, t: 0.5 },
  ];
}

function pointOnPiece(piece: ExperimentPiece, t: number): SegmentPoint {
  const spec = LOG_SPECS[piece.size];
  return {
    x: piece.x + Math.sin(piece.rot) * spec.length * t,
    z: piece.z + Math.cos(piece.rot) * spec.length * t,
    t,
  };
}

/** Ponto mais próximo entre dois troncos no plano (amostragem fina). */
function segmentContact(
  a: ExperimentPiece,
  b: ExperimentPiece,
): { distance: number; onA: SegmentPoint; onB: SegmentPoint } {
  let best = {
    distance: Infinity,
    onA: pointOnPiece(a, 0),
    onB: pointOnPiece(b, 0),
  };
  for (let i = 0; i <= 10; i++) {
    const pa = pointOnPiece(a, -0.5 + i / 10);
    for (let j = 0; j <= 10; j++) {
      const pb = pointOnPiece(b, -0.5 + j / 10);
      const distance = Math.hypot(pa.x - pb.x, pa.z - pb.z);
      if (distance < best.distance) best = { distance, onA: pa, onB: pb };
    }
  }
  return best;
}

function clamp01(value: number): number {
  return Math.max(0, Math.min(1, value));
}

export function evaluateExperiment(
  experiment: ApparatusExperiment,
  logs: readonly PhysicalLog[],
  options: { rain?: number; covered?: boolean } = {},
): ExperimentEvaluation {
  const pieces = experiment.pieces.filter((piece) => !piece.fallen);
  const byId = new Map(logs.map((log) => [log.id, log]));
  if (pieces.length === 0) {
    return {
      integrity: 0, outcome: 'desabado', support: 0, balance: 0,
      joint: 0, load: 0, condition: 0,
      centerMass: { x: 0, z: 0 }, weakestLogId: null, pieceScores: {},
    };
  }
  const contacts = new Map<string, SegmentPoint[]>();
  const supporters = new Map<string, string[]>();
  for (const piece of pieces) {
    const found: SegmentPoint[] = [];
    const below: string[] = [];
    if (piece.level === 0) {
      for (const t of [-0.42, 0, 0.42]) {
        const point = pointOnPiece(piece, t);
        if (Math.hypot(point.x, point.z) <= YARD_RADIUS - 0.25) found.push(point);
      }
    } else {
      for (const other of pieces) {
        if (other.level !== piece.level - 1) continue;
        const contact = segmentContact(piece, other);
        const reach = LOG_SPECS[piece.size].radius
          + LOG_SPECS[other.size].radius + 0.24;
        if (contact.distance <= reach) {
          found.push(contact.onA);
          below.push(other.logId);
        }
      }
      // Junta forte com vizinho do mesmo andar também trava o
      // conjunto (contraventamento), mas não substitui apoio.
      if (piece.joint !== 'apoio') {
        for (const other of pieces) {
          if (other === piece || other.level !== piece.level) continue;
          const contact = segmentContact(piece, other);
          if (contact.distance <= LOG_SPECS[piece.size].radius
            + LOG_SPECS[other.size].radius + 0.2) {
            found.push(contact.onA);
            break;
          }
        }
      }
    }
    contacts.set(piece.logId, found);
    supporters.set(piece.logId, below);
  }

  // Carga desce andar a andar: quem apoia recebe o peso de cima.
  const loadKg = new Map<string, number>(
    pieces.map((piece) => [piece.logId, LOG_SPECS[piece.size].weight]),
  );
  const byLevelDesc = [...pieces].sort((a, b) => b.level - a.level);
  for (const piece of byLevelDesc) {
    const below = supporters.get(piece.logId) ?? [];
    if (below.length === 0) continue;
    const share = (loadKg.get(piece.logId) ?? 0) / below.length;
    for (const id of below) loadKg.set(id, (loadKg.get(id) ?? 0) + share);
  }
  const capacityKg: Record<LogSize, number> = {
    galho: 22, medio: 85, grande: 210,
  };

  let massTotal = 0;
  let massX = 0;
  let massZ = 0;
  for (const piece of pieces) {
    const mass = LOG_SPECS[piece.size].weight * (1 + piece.level * 0.35);
    massTotal += mass;
    massX += piece.x * mass;
    massZ += piece.z * mass;
  }
  const centerMass = { x: massX / massTotal, z: massZ / massTotal };
  const baseContacts = pieces
    .filter((piece) => piece.level === 0)
    .flatMap((piece) => contacts.get(piece.logId) ?? []);
  let balance = 0;
  if (baseContacts.length > 0) {
    const cx = baseContacts.reduce((sum, p) => sum + p.x, 0) / baseContacts.length;
    const cz = baseContacts.reduce((sum, p) => sum + p.z, 0) / baseContacts.length;
    const baseRadius = Math.max(
      0.65,
      ...baseContacts.map((p) => Math.hypot(p.x - cx, p.z - cz)),
    );
    const offset = Math.hypot(centerMass.x - cx, centerMass.z - cz);
    balance = clamp01(1 - offset / (baseRadius + 0.75));
    if (pieces.some((piece) => piece.level > 0) && baseContacts.length < 3) {
      balance *= 0.72;
    }
  }

  const pieceScores: Record<string, number> = {};
  let supportSum = 0;
  let jointSum = 0;
  let loadSum = 0;
  let conditionSum = 0;
  let weakestLogId: string | null = null;
  let weakestScore = Infinity;
  for (const piece of pieces) {
    const found = contacts.get(piece.logId) ?? [];
    let support = 0;
    if (found.length === 1) support = 0.32;
    else if (found.length >= 2) {
      const ts = found.map((point) => point.t);
      const spread = Math.max(...ts) - Math.min(...ts);
      support = found.length >= 3
        ? 0.78 + 0.22 * clamp01(spread / 0.8)
        : 0.52 + 0.42 * clamp01(spread / 0.7);
    }
    const [endA, endB] = pieceEndpoints(piece);
    const outside = Math.max(
      Math.hypot(endA.x, endA.z), Math.hypot(endB.x, endB.z),
    ) - (YARD_RADIUS - 0.2);
    if (outside > 0) support *= clamp01(1 - outside / 1.6);
    const joint = EXPERIMENT_JOINT_QUALITY[piece.joint]
      * (piece.level === 0 ? 0.82 + 0.18 * support : 1);
    const loadRatio = (loadKg.get(piece.logId) ?? 0)
      / (capacityKg[piece.size] * (0.55 + joint * 0.65));
    const load = clamp01(1.12 - loadRatio * 0.72);
    const condition = clamp01(byId.get(piece.logId)?.condition ?? 1);
    const score = clamp01(
      support * 0.42 + joint * 0.24 + load * 0.18 + condition * 0.16
      - Math.max(0, piece.level - 1) * 0.035,
    );
    pieceScores[piece.logId] = score;
    supportSum += support;
    jointSum += joint;
    loadSum += load;
    conditionSum += condition;
    if (score < weakestScore) {
      weakestScore = score;
      weakestLogId = piece.logId;
    }
  }
  const count = pieces.length;
  const support = supportSum / count;
  const joint = jointSum / count;
  const load = loadSum / count;
  const condition = conditionSum / count;
  const maxLevel = Math.max(...pieces.map((piece) => piece.level));
  let integrity = clamp01(
    support * 0.34 + joint * 0.22 + balance * 0.2
    + load * 0.14 + condition * 0.1
    - Math.max(0, maxLevel - 1) * 0.025
    - (options.covered ? 0 : clamp01(options.rain ?? 0) * 0.08),
  );
  // Peça alta sem apoio nenhum derruba o conjunto inteiro.
  if (pieces.some((piece) => piece.level > 0
    && (supporters.get(piece.logId) ?? []).length === 0)) {
    integrity = Math.min(integrity, 0.3);
  }
  if (baseContacts.length === 0) integrity = Math.min(integrity, 0.25);
  const outcome = integrity >= 0.72 ? 'firme'
    : integrity >= 0.54 ? 'cedendo'
      : integrity >= 0.36 ? 'entortado' : 'desabado';
  return {
    integrity, outcome, support, balance, joint, load, condition,
    centerMass, weakestLogId, pieceScores,
  };
}

/**
 * Aplica a consequência física do teste: firme assenta, cedendo
 * inclina pouco, entortado desloca e desabado derruba os andares
 * de cima. O dano fica na integridade de cada tronco.
 */
export function applyExperimentTest(
  experiment: ApparatusExperiment,
  logs: PhysicalLog[],
  evaluation: ExperimentEvaluation,
): void {
  experiment.status = evaluation.outcome;
  experiment.integrity = evaluation.integrity;
  experiment.tests++;
  const byId = new Map(logs.map((log) => [log.id, log]));
  const direction = evaluation.centerMass.x + evaluation.centerMass.z >= 0 ? 1 : -1;
  for (const piece of experiment.pieces) {
    if (piece.fallen) continue;
    const log = byId.get(piece.logId);
    const damage = evaluation.outcome === 'firme' ? 0
      : evaluation.outcome === 'cedendo' ? 0.05 + piece.level * 0.02
        : evaluation.outcome === 'entortado' ? 0.11 + piece.level * 0.04
          : 0.16 + piece.level * 0.09;
    if (log) {
      log.condition = Math.max(0.15, (log.condition ?? 1) - damage);
    }
    if (evaluation.outcome === 'firme') {
      piece.lean *= 0.35;
      piece.drop = 0;
    } else if (evaluation.outcome === 'cedendo') {
      piece.lean += direction * (0.05 + piece.level * 0.035);
      piece.drop = Math.min(0.22, piece.drop + 0.05 + piece.level * 0.03);
    } else if (evaluation.outcome === 'entortado') {
      piece.lean += direction * (0.13 + piece.level * 0.07);
      piece.drop = Math.min(0.55, piece.drop + 0.14 + piece.level * 0.08);
      piece.x = Math.max(-3.4, Math.min(3.4,
        piece.x + evaluation.centerMass.x * 0.08));
      piece.z = Math.max(-3.4, Math.min(3.4,
        piece.z + evaluation.centerMass.z * 0.08));
    } else if (piece.level > 0) {
      piece.fallen = true;
      piece.drop = piece.level * 0.55;
      piece.lean = direction * (0.32 + piece.level * 0.08);
      if (log) log.state = 'chao';
    } else {
      piece.lean += direction * 0.16;
      piece.drop = Math.min(0.3, piece.drop + 0.08);
    }
  }
}
