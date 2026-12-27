/**
 * Embarcações e convés (Camada 6 · v4/v8) — lógica pura.
 *
 * Desembarcar não é teleportar para a margem nem frear o casco:
 * o jogador larga o leme e continua SOBRE a embarcação, livre
 * para andar pelo convés, pular ou sair pela borda. A força e a
 * direção do movimento ficam no barco e só a inércia/água/encalhe
 * as dissipam. Este módulo guarda as medidas que o visual, a
 * plataforma do jogador e os testes leem da mesma fonte.
 *
 * v13: o casco acompanha a nivelação e o balanço das ondas —
 * a pose alvo é amostrada na mesma superfície que o oceano
 * desenha (waves.ts), nos pontos de flutuação do casco, com
 * inércia própria e folga garantida para a água não atravessar
 * o chão/convés.
 */
import { waveHeightAt } from './waves';

export type BoatKind = 'barco' | 'jangada' | 'barco_motor' | 'navio';

export interface BoatPose {
  x: number;
  y: number;
  z: number;
  rot: number;
  /** Inclinação longitudinal do balanço/afundamento (rad). */
  pitch?: number;
  /** Inclinação lateral do balanço/afundamento (rad). */
  roll?: number;
}

export interface BoatDeckSpec {
  /** Meia-largura útil do convés (m), sem contar a borda. */
  halfWidth: number;
  /** Meio-comprimento útil do convés (m), proa em +Z local. */
  halfLength: number;
  /** Altura dos pés sobre o convés, relativa à origem do casco. */
  deckY: number;
  /** Posição local do leme/banco (Z local; negativo = popa). */
  helmZ: number;
  /** Altura do olho no leme, relativa à origem do casco. */
  helmEyeY: number;
  /** Distância do centro até a proa/popa para encalhe. */
  bowDistance: number;
  /** Velocidade máxima para a frente e de ré (m/s). */
  maxSpeed: number;
  maxReverseSpeed: number;
}

export const BOAT_DECK_SPECS: Record<BoatKind, BoatDeckSpec> = {
  barco: {
    halfWidth: 0.72,
    halfLength: 2.05,
    deckY: 0.46,
    helmZ: -0.55,
    helmEyeY: 1.3,
    bowDistance: 2.5,
    maxSpeed: 5,
    maxReverseSpeed: 1.3,
  },
  jangada: {
    halfWidth: 1.18,
    halfLength: 2.55,
    deckY: 0.42,
    helmZ: -0.7,
    helmEyeY: 1.32,
    bowDistance: 2.9,
    maxSpeed: 6.2,
    maxReverseSpeed: 1.3,
  },
  barco_motor: {
    halfWidth: 1.02,
    halfLength: 3,
    deckY: 0.48,
    // Leme em pé atrás da cabine baixa: o olho fica acima do
    // teto dela e enxerga a proa e o horizonte (v4).
    helmZ: -0.62,
    helmEyeY: 1.92,
    bowDistance: 3.4,
    maxSpeed: 9.5,
    maxReverseSpeed: 2,
  },
  // Navio da vila (Camada 7 · v3): casco grande de verdade,
  // convés alto e andável, leme à frente da cabine enxergando
  // a proa; pesado para acelerar, virar e responder à onda.
  navio: {
    halfWidth: 1.92,
    halfLength: 6.3,
    deckY: 1.23,
    helmZ: -1.35,
    helmEyeY: 2.95,
    bowDistance: 7.6,
    maxSpeed: 7.5,
    maxReverseSpeed: 1.8,
  },
};

/**
 * Perfil do casco do navio (Camada 7 · v9): a mesma curva que
 * desenha o casco loftado manda na largura do convés em cada
 * ponto — atrás o chão chega ao espelho da popa e na proa ele
 * afila com o casco, sem canto quadrado vazando pela borda.
 */
export const SHIP_HULL_PROFILE = {
  length: 15.2,
  halfBeam: 2.22,
  depth: 0.95,
  sheerMid: 1.52,
  sheerBow: 2.0,
  sheerStern: 1.78,
} as const;

/** Itens do convés do navio: dentro da borda, assentados nele. */
export const SHIP_DECK_ITEMS = {
  tank: { x: 1.16, z: 0, radius: 0.72 },
  crate: { x: 0.78, z: 3.35, half: 0.46 },
  barrel: { x: 0.68, z: 4.15, radius: 0.36 },
} as const;

function shipSmooth(a: number, b: number, x: number): number {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
}

/** Seção do casco do navio num Z local: meia-largura, borda e quilha. */
export function shipHullSectionAt(localZ: number): {
  half: number; sheer: number; keel: number;
} {
  const p = SHIP_HULL_PROFILE;
  const t = Math.max(-1, Math.min(1, localZ / (p.length / 2)));
  const bowTaper = Math.pow(1 - shipSmooth(0.05, 1, t), 0.62);
  const sternTaper = 1 - 0.24 * shipSmooth(0.45, 1, -t);
  const half = Math.max(0.015, p.halfBeam
    * Math.min(1, bowTaper + 0.02) * sternTaper
    * (0.94 + 0.06 * Math.cos(t * Math.PI * 0.5)));
  const sheer = p.sheerMid
    + (p.sheerBow - p.sheerMid) * Math.pow(shipSmooth(0.3, 1, t), 1.6)
    + (p.sheerStern - p.sheerMid) * Math.pow(shipSmooth(0.35, 1, -t), 1.6);
  const keel = -p.depth
    * (1 - Math.pow(shipSmooth(0.45, 1, t), 1.7))
    * (1 - 0.42 * shipSmooth(0.5, 1, -t))
    + (sheer - 0.04) * Math.pow(shipSmooth(0.82, 1, t), 2.2);
  return { half, sheer, keel };
}

/**
 * Meia-largura do chão do navio num Z local, na altura do
 * convés: lê a seção em V do casco naquela altura e recua uma
 * margem da borda — o visual e o apoio andável usam o mesmo
 * número, então ninguém anda sobre chão que não existe nem vê
 * chão fora do casco.
 */
export function shipDeckHalfWidthAt(
  localZ: number,
  deckY: number = BOAT_DECK_SPECS.navio.deckY,
): number {
  const { half, sheer, keel } = shipHullSectionAt(localZ);
  if (deckY >= sheer || deckY <= keel) return 0;
  const u = Math.pow((deckY - keel) / (sheer - keel), 1 / 2.35);
  return Math.max(0, half * Math.pow(u, 0.72) - 0.07);
}

/** Cabine do barco a motor: baixa e para a proa, fora da vista. */
export const MOTOR_CABIN = {
  width: 1.12,
  height: 0.62,
  depth: 1.3,
  centerY: 0.72,
  centerZ: 1.45,
  roofY: 1.08,
  roofWidth: 1.34,
  roofDepth: 1.48,
} as const;

/**
 * O olho no leme enxerga por cima da cabine? A reta olho→proa
 * precisa passar acima do teto na posição da cabine.
 */
export function motorHelmSeesOverCabin(): boolean {
  const spec = BOAT_DECK_SPECS.barco_motor;
  const bowZ = spec.halfLength;
  const bowY = 0.62;
  const t = (MOTOR_CABIN.centerZ - spec.helmZ) / (bowZ - spec.helmZ);
  const sightYAtCabin = spec.helmEyeY + (bowY - spec.helmEyeY) * t;
  return spec.helmEyeY > MOTOR_CABIN.roofY
    && sightYAtCabin > MOTOR_CABIN.roofY;
}

/** Ponto local do casco → mundo. Proa local é +Z. */
export function boatLocalToWorld(
  pose: BoatPose, localX: number, localZ: number,
): { x: number; z: number } {
  const cos = Math.cos(pose.rot);
  const sin = Math.sin(pose.rot);
  return {
    x: pose.x + localX * cos + localZ * sin,
    z: pose.z - localX * sin + localZ * cos,
  };
}

/**
 * Ponto local 3D do casco → mundo, com o balanço aplicado na
 * mesma ordem do grupo visual (YXZ: rumo, arfagem, balanço).
 * Convés, leme, carga e fogo leem daqui — ninguém flutua num
 * referencial plano enquanto o casco inclina na onda.
 */
export function boatLocalPointToWorld(
  pose: BoatPose, localX: number, localY: number, localZ: number,
): { x: number; y: number; z: number } {
  const pitch = pose.pitch ?? 0;
  const roll = pose.roll ?? 0;
  // Balanço (Z local): estibordo sobe com roll positivo.
  const x1 = localX * Math.cos(roll) - localY * Math.sin(roll);
  const y1 = localX * Math.sin(roll) + localY * Math.cos(roll);
  // Arfagem (X local): proa (+Z) desce com pitch positivo.
  const y2 = y1 * Math.cos(pitch) - localZ * Math.sin(pitch);
  const z2 = y1 * Math.sin(pitch) + localZ * Math.cos(pitch);
  const cos = Math.cos(pose.rot);
  const sin = Math.sin(pose.rot);
  return {
    x: pose.x + x1 * cos + z2 * sin,
    y: pose.y + y2,
    z: pose.z - x1 * sin + z2 * cos,
  };
}

/** Ponto do mundo → coordenadas locais do casco. */
export function boatWorldToLocal(
  pose: BoatPose, x: number, z: number,
): { x: number; z: number } {
  const dx = x - pose.x;
  const dz = z - pose.z;
  const cos = Math.cos(pose.rot);
  const sin = Math.sin(pose.rot);
  return {
    x: dx * cos - dz * sin,
    z: dx * sin + dz * cos,
  };
}

// --- Referencial do casco (Camada 7 · v5) -------------------------
// Quem está no leme ou sobre o convés pertence ao referencial
// da embarcação, não ao do mundo: parado, a posição local não
// muda enquanto o casco anda/vira; andando, o passo é somado
// nesse referencial; olhando, o ângulo escolhido é em relação
// ao casco e vira junto quando ele vira. Sem isso, sair do
// leme no meio do mar deslizava sobre o convés em movimento e
// a visão ficava presa à direção do mundo.
export interface DeckAnchor {
  x: number;
  z: number;
}

/** Diferença angular curta (-π..π), sem salto ao cruzar ±π. */
export function angleDelta(from: number, to: number): number {
  let delta = (to - from) % (Math.PI * 2);
  if (delta > Math.PI) delta -= Math.PI * 2;
  if (delta < -Math.PI) delta += Math.PI * 2;
  return delta;
}

/**
 * Yaw da câmera (0 = olhando -Z) → ângulo em relação ao casco
 * (0 = olhando para a proa, que é +Z local do barco).
 */
export function boatRelativeViewYaw(
  worldYaw: number, boatRot: number,
): number {
  return angleDelta(boatRot + Math.PI, worldYaw);
}

/** Ângulo em relação ao casco → yaw da câmera no mundo. */
export function boatWorldViewYaw(
  relativeYaw: number, boatRot: number,
): number {
  return boatRot + Math.PI + relativeYaw;
}

/**
 * O casco virou de prevRot para nextRot: o yaw no mundo gira
 * o mesmo tanto, preservando exatamente o ângulo em relação
 * à embarcação que o jogador escolheu olhar.
 */
export function advanceBoatRelativeView(
  worldYaw: number, prevRot: number, nextRot: number,
): number {
  return worldYaw + angleDelta(prevRot, nextRot);
}

/**
 * Âncora do convés: posição local guardada de quem está sobre
 * ele. O passo do jogador entra como deslocamento local
 * (walkX/walkZ já no referencial do casco); sem passo, a
 * âncora é a mesma e o mundo dela acompanha o casco.
 */
export function advanceDeckAnchor(
  anchor: DeckAnchor, walkX = 0, walkZ = 0,
): DeckAnchor {
  return { x: anchor.x + walkX, z: anchor.z + walkZ };
}


/**
 * Passo sobre o convés (Camada 7 · v7): só o andar de verdade
 * entra na âncora. Empurrão que não é passo — corrente do mar
 * lendo o fundo sob o casco, colisor expulsando, quadro
 * perdido — vem maior que qualquer passo possível no quadro
 * e é cortado aqui, para o jogador parado não deslizar sobre
 * o convés em movimento nem cair do barco sem se mover.
 */
export function clampDeckWalk(
  walkX: number, walkZ: number, dt: number, maxSpeed = 8,
): { x: number; z: number } {
  const maxStep = Math.max(0.02, maxSpeed * Math.max(0, dt)) + 0.03;
  const len = Math.hypot(walkX, walkZ);
  if (!Number.isFinite(len) || len <= maxStep) {
    return { x: Number.isFinite(walkX) ? walkX : 0, z: Number.isFinite(walkZ) ? walkZ : 0 };
  }
  const scale = maxStep / len;
  return { x: walkX * scale, z: walkZ * scale };
}

// --- Âncora (Camada 7 · v7) -----------------------------------
// Lançar a âncora prende a proa a um ponto do fundo por uma
// corrente de comprimento fixo por casco: a embarcação não
// deriva com onda/corrente para longe, mas gira/swinga em
// torno da âncora conforme o mar empurra — a proa procura o
// ponto da âncora e o casco balança nas ondas como sempre.
export interface BoatAnchorState {
  down: boolean;
  /** Ponto da âncora no fundo (mundo da ilha carregada). */
  x: number;
  z: number;
}

export function normalizeBoatAnchor(
  raw: Partial<BoatAnchorState> | null | undefined,
): BoatAnchorState | undefined {
  if (!raw || raw.down !== true
    || !Number.isFinite(raw.x) || !Number.isFinite(raw.z)) {
    return undefined;
  }
  return { down: true, x: raw.x as number, z: raw.z as number };
}

/** Comprimento horizontal útil da corrente, por casco (m). */
export function anchorRodeLength(kind: BoatKind): number {
  return kind === 'navio' ? 15
    : kind === 'barco_motor' ? 9.5
    : kind === 'jangada' ? 8.5 : 7.5;
}

/** Ponto de lançamento: à frente da proa, onde ela cai. */
export function anchorDropPoint(
  kind: BoatKind, pose: BoatPose,
): { x: number; z: number } {
  const spec = BOAT_DECK_SPECS[kind];
  const ahead = spec.halfLength + 1.2;
  return {
    x: pose.x + Math.sin(pose.rot) * ahead,
    z: pose.z + Math.cos(pose.rot) * ahead,
  };
}

export interface AnchoredBoatStep {
  x: number; z: number; rot: number; speed: number;
  /** Corrente esticada neste passo (o casco chegou no limite). */
  taut: boolean;
  /** Distância proa→âncora depois do passo (m). */
  bowDistance: number;
}

/**
 * Um passo ancorado: a velocidade própria e a deriva do mar
 * (corrente/vento) empurram, mas a proa nunca passa do
 * comprimento da corrente — o excesso radial some e o
 * tangencial vira giro em torno da âncora. A proa procura
 * apontar para a âncora com um balanço lento do mar, então
 * o rumo muda sem a embarcação ir embora.
 */
export function advanceAnchoredBoat(
  kind: BoatKind,
  pose: BoatPose & { speed: number },
  anchor: BoatAnchorState,
  dt: number,
  drift: { x: number; z: number } = { x: 0, z: 0 },
  time = 0,
): AnchoredBoatStep {
  const spec = BOAT_DECK_SPECS[kind];
  const rode = anchorRodeLength(kind);
  const bowArm = spec.halfLength * 0.82;
  const step = Math.max(0, Math.min(dt, 0.1));
  let { x, z, rot } = pose;
  let speed = pose.speed;
  // Deriva tangencial do mar + inércia própria, amortecidos:
  // ancorado, o casco perde o embalo em segundos.
  const vx = Math.sin(rot) * speed + drift.x;
  const vz = Math.cos(rot) * speed + drift.z;
  x += vx * step;
  z += vz * step;
  speed *= Math.exp(-step * (kind === 'navio' ? 0.55 : 0.9));
  if (Math.abs(speed) < 0.02) speed = 0;
  let bowX = x + Math.sin(rot) * bowArm;
  let bowZ = z + Math.cos(rot) * bowArm;
  let dx = bowX - anchor.x;
  let dz = bowZ - anchor.z;
  let dist = Math.hypot(dx, dz);
  let taut = false;
  if (dist > rode && dist > 1e-6) {
    // Corrente esticou: volta pelo radial até o limite; o
    // movimento que sobra é o giro em torno da âncora.
    taut = true;
    const pull = (dist - rode) / dist;
    x -= dx * pull;
    z -= dz * pull;
    bowX = x + Math.sin(rot) * bowArm;
    bowZ = z + Math.cos(rot) * bowArm;
    dx = bowX - anchor.x;
    dz = bowZ - anchor.z;
    dist = Math.hypot(dx, dz);
    // Embalo para fora morre na corrente; para dentro, fica.
    const radialSpeed = speed * (
      Math.sin(rot) * (dx / Math.max(dist, 1e-6))
      + Math.cos(rot) * (dz / Math.max(dist, 1e-6)));
    if (radialSpeed > 0) speed -= radialSpeed;
  }
  // Proa procurando a âncora, com balanço lento conforme o
  // mar: é o giro em torno dela, sem derivar para longe.
  const sway = Math.sin(time * 0.16 + anchor.x * 0.05) * 0.14
    + Math.sin(time * 0.043 + anchor.z * 0.03) * 0.1;
  const targetRot = Math.atan2(anchor.x - x, anchor.z - z) + sway;
  const turnRate = kind === 'navio' ? 0.07 : 0.14;
  const delta = angleDelta(rot, targetRot);
  rot += Math.max(-turnRate * step, Math.min(turnRate * step, delta * step * 0.6));
  bowX = x + Math.sin(rot) * bowArm;
  bowZ = z + Math.cos(rot) * bowArm;
  dist = Math.hypot(bowX - anchor.x, bowZ - anchor.z);
  if (dist > rode && dist > 1e-6) {
    const pull = (dist - rode) / dist;
    x -= (bowX - anchor.x) * pull;
    z -= (bowZ - anchor.z) * pull;
    bowX = x + Math.sin(rot) * bowArm;
    bowZ = z + Math.cos(rot) * bowArm;
    dist = Math.hypot(bowX - anchor.x, bowZ - anchor.z);
    taut = true;
  }
  return { x, z, rot, speed, taut, bowDistance: dist };
}

/** Mundo da âncora numa pose do casco (convés inclinado incluso). */
export function deckAnchorWorld(
  kind: BoatKind, pose: BoatPose, anchor: DeckAnchor,
): { x: number; y: number; z: number } {
  return boatLocalPointToWorld(
    pose, anchor.x, BOAT_DECK_SPECS[kind].deckY, anchor.z,
  );
}

/**
 * Dentro do convés útil? Retângulo arredondado: os cantos da
 * proa/popa estreitam como o casco, sem plataforma invisível
 * flutuando fora da borda.
 */
export function boatDeckContains(
  kind: BoatKind, localX: number, localZ: number, margin = 0,
): boolean {
  const spec = BOAT_DECK_SPECS[kind];
  const ax = Math.abs(localX);
  const az = Math.abs(localZ);
  if (kind === 'navio') {
    // Apoio moldado pelo casco (v9): chega perto da popa e
    // afila na proa junto do chão desenhado, sem retângulo.
    return az <= 7.05 + margin
      && ax <= Math.min(
        spec.halfWidth, shipDeckHalfWidthAt(localZ) - 0.1,
      ) + margin;
  }
  const halfWidth = spec.halfWidth + margin;
  const halfLength = spec.halfLength + margin;
  if (ax > halfWidth || az > halfLength) return false;
  // Canto arredondado pela largura, não pelo comprimento:
  // no navio comprido, o convés apoia até perto da proa/popa.
  const corner = halfWidth * 0.48;
  const cornerX = Math.max(0, ax - halfWidth * 0.62);
  const cornerZ = Math.max(0, az - (halfLength - corner));
  return Math.hypot(cornerX, cornerZ) <= corner;
}

/**
 * Altura de apoio do convés em (x,z), ou null fora dele. Só
 * apoia quem já está perto do convés (pousando, subindo da
 * margem ou andando nele) — nadando ao lado não teleporta
 * para cima; embarcar continua sendo o gesto E.
 */
export function boatDeckHeightAt(
  kind: BoatKind,
  pose: BoatPose,
  x: number,
  z: number,
  feetY: number,
): number | null {
  const local = boatWorldToLocal(pose, x, z);
  if (!boatDeckContains(kind, local.x, local.z)) return null;
  // Apoio no convés inclinado pela onda: o pé acompanha o
  // ponto real do convés sob ele, não um plano médio.
  const top = boatLocalPointToWorld(
    pose, local.x, BOAT_DECK_SPECS[kind].deckY, local.z,
  ).y;
  return top <= feetY + 0.68 ? top : null;
}

/**
 * Pousando/andando sobre o convés (Camada 7 · v4): dentro da
 * pegada do convés e com os pés na altura dele (ou um pouco
 * abaixo, penetrando no quadro do pouso, ou logo acima, ainda
 * descendo). Quem está assim NÃO é empurrado para fora pelo
 * casco — antes, voando no criativo e descendo para o navio,
 * a colisão casco×jogador expulsava para o lado antes de o
 * convés ser adotado, e só saltando dava para subir. Nadando
 * ao lado fica fora da pegada ou bem abaixo do convés e o
 * casco continua barrando.
 */
export function isLandingOnBoatDeck(
  kind: BoatKind,
  pose: BoatPose,
  x: number,
  z: number,
  feetY: number,
): boolean {
  const deck = boatDeckHeightAt(kind, pose, x, z, feetY);
  return deck !== null && feetY >= deck - 0.35;
}

/** Posição do olho no leme, no mundo (com o balanço da onda). */
export function boatHelmEye(
  kind: BoatKind, pose: BoatPose,
): { x: number; y: number; z: number } {
  const spec = BOAT_DECK_SPECS[kind];
  return boatLocalPointToWorld(pose, 0, spec.helmEyeY, spec.helmZ);
}

// --- Flutuação nas ondas (Camada 6 · v13) -------------------------
// Pontos de flutuação ao longo e através do casco amostram a
// superfície real: o nível médio manda no sobe-e-desce, a
// diferença proa×popa na arfagem e bombordo×estibordo no
// balanço. A pose alvo garante folga mínima entre a onda e o
// chão do convés em TODOS os pontos amostrados — a água pode
// lamber a borda, não atravessar o piso.
export interface BoatWavePose {
  /** Y alvo da origem do casco. */
  y: number;
  pitch: number;
  roll: number;
  /** Altura média da onda sob o casco. */
  waveY: number;
  /** Menor folga onda→convés com a pose alvo (m). */
  clearance: number;
  /** Y mínimo para a folga pedida, sem inércia. */
  minY: number;
}

export function boatWavePose(
  kind: BoatKind,
  x: number,
  z: number,
  rot: number,
  time: number,
  options: {
    offsetZ?: number;
    amplitude?: number;
    /** Calado extra (alagamento/carga): desce a flutuação. */
    draft?: number;
    /** Folga mínima onda→convés pedida (m). */
    clearance?: number;
    /** Amostrador alternativo (céu vigente); padrão = waves.ts. */
    sample?: (x: number, z: number) => number;
    /** Resposta do casco à inclinação (jangada larga responde menos). */
    response?: number;
  } = {},
): BoatWavePose {
  const spec = BOAT_DECK_SPECS[kind];
  const sample = options.sample
    ?? ((sx: number, sz: number) => waveHeightAt(
      sx, sz, time, options.offsetZ ?? 0, options.amplitude ?? 1,
    ));
  const at = (localX: number, localZ: number): number => {
    const world = boatLocalToWorld({ x, y: 0, z, rot }, localX, localZ);
    return sample(world.x, world.z);
  };
  const bowZ = spec.halfLength * 0.82;
  const sideX = spec.halfWidth * 0.86;
  const center = at(0, 0);
  const bow = at(0, bowZ);
  const stern = at(0, -bowZ);
  const starboard = at(sideX, 0);
  const port = at(-sideX, 0);
  const waveY = center * 0.34 + (bow + stern) * 0.18
    + (starboard + port) * 0.15;
  const response = options.response
    ?? (kind === 'jangada' ? 0.72 : kind === 'barco_motor' ? 0.82
      : kind === 'navio' ? 0.48 : 0.92);
  // Proa na crista levanta a proa (pitch negativo); estibordo
  // na crista levanta esse lado (roll positivo).
  const pitch = Math.atan2(stern - bow, bowZ * 2) * response;
  const roll = Math.atan2(starboard - port, sideX * 2) * response;
  const draft = Math.max(0, options.draft ?? 0);
  const wanted = options.clearance ?? 0.17;
  // Flutuação natural: origem um pouco abaixo do nível médio,
  // convés acima da água pelo bordo livre do tipo.
  let y = waveY - 0.04 - draft;
  // Folga garantida: levanta só o necessário para nenhum ponto
  // amostrado do convés ficar abaixo da onda + folga pedida.
  let minY = -Infinity;
  const probes: Array<[number, number, number]> = [
    [0, 0, center], [0, bowZ, bow], [0, -bowZ, stern],
    [sideX, 0, starboard], [-sideX, 0, port],
    [sideX, bowZ * 0.72, at(sideX, bowZ * 0.72)],
    [-sideX, bowZ * 0.72, at(-sideX, bowZ * 0.72)],
    [sideX, -bowZ * 0.72, at(sideX, -bowZ * 0.72)],
    [-sideX, -bowZ * 0.72, at(-sideX, -bowZ * 0.72)],
  ];
  for (const [localX, localZ, wave] of probes) {
    const deckLift = boatLocalPointToWorld(
      { x: 0, y: 0, z: 0, rot: 0, pitch, roll },
      localX, spec.deckY, localZ,
    ).y;
    minY = Math.max(minY, wave + wanted - deckLift);
  }
  // Alagando, a folga cede de propósito (o convés alaga de
  // verdade); o piso da garantia desce com o calado.
  minY -= draft * 0.72;
  y = Math.max(y, minY);
  let clearance = Infinity;
  for (const [localX, localZ, wave] of probes) {
    const deckY = boatLocalPointToWorld(
      { x: 0, y, z: 0, rot: 0, pitch, roll },
      localX, spec.deckY, localZ,
    ).y;
    clearance = Math.min(clearance, deckY - wave);
  }
  return { y, pitch, roll, waveY, clearance, minY };
}

export interface BoatWaveState {
  y: number;
  pitch: number;
  roll: number;
  vy: number;
  pitchVel: number;
  rollVel: number;
}

/**
 * Inércia do casco na onda: mola amortecida rumo à pose alvo —
 * casco pesado atrasa e passa um pouco do ponto, sem copiar a
 * superfície quadro a quadro nem tremer. A garantia de folga
 * continua valendo: nunca desce abaixo do mínimo da onda.
 */
export function advanceBoatWaveState(
  state: BoatWaveState,
  target: BoatWavePose,
  dt: number,
  kind: BoatKind,
): BoatWaveState {
  if (!(dt > 0)) return state;
  // dt grande (quadro travado/bancada) subdivide: a mola não
  // pode explodir pitch/roll num passo só.
  if (dt > 1 / 30) {
    const steps = Math.min(240, Math.ceil(dt / (1 / 30)));
    for (let i = 0; i < steps; i++) {
      advanceBoatWaveState(state, target, dt / steps, kind);
    }
    return state;
  }
  const mass = kind === 'navio' ? 3.4
    : kind === 'barco_motor' ? 1.35
    : kind === 'jangada' ? 1.15 : 0.9;
  const spring = (value: number, vel: number, goal: number, k: number) => {
    const accel = (goal - value) * k - vel * 2 * Math.sqrt(k) * 0.82;
    const nextVel = vel + accel * dt;
    return { value: value + nextVel * dt, vel: nextVel };
  };
  const heave = spring(state.y, state.vy, target.y, 7.5 / mass);
  const pitch = spring(state.pitch, state.pitchVel, target.pitch, 9 / mass);
  const roll = spring(state.roll, state.rollVel, target.roll, 10 / mass);
  state.y = Math.max(heave.value, target.minY);
  state.vy = state.y > heave.value ? Math.max(0, heave.vel) : heave.vel;
  state.pitch = pitch.value;
  state.pitchVel = pitch.vel;
  state.roll = roll.value;
  state.rollVel = roll.vel;
  return state;
}

/**
 * Inércia do casco solto: sem leme, a velocidade só cai pelo
 * arrasto da água (ou da areia, encalhado) — desembarcar não
 * zera força nem muda a direção.
 */
export function boatCoastSpeed(
  speed: number, dt: number, grounded: boolean,
): number {
  if (!Number.isFinite(speed) || dt <= 0) return speed;
  const next = speed * Math.exp(-dt * (grounded ? 1.6 : 0.32));
  return Math.abs(next) < 0.015 ? 0 : next;
}

/** Distância que o casco ainda desliza até parar (água livre). */
export function boatCoastDistance(speed: number): number {
  return Math.abs(speed) / 0.32;
}


// --- Colisão de cascos (Camada 6 · v8) ---------------------------
// O casco é uma cápsula de círculos ao longo do comprimento:
// jogador nadando, outra embarcação e o próprio movimento leem
// a mesma pegada. Encostar separa os corpos e troca só a
// componente do movimento ao longo da normal — o resto desliza,
// sem sobrepor nem atravessar.
export interface BoatCollisionBody {
  kind: BoatKind;
  x: number;
  z: number;
  rot: number;
  speed: number;
  grounded?: boolean;
}

export interface BoatCollisionCircle {
  x: number;
  z: number;
  radius: number;
}

export function boatCollisionCircles(
  kind: BoatKind,
  pose: Pick<BoatPose, 'x' | 'z' | 'rot'>,
): BoatCollisionCircle[] {
  const spec = BOAT_DECK_SPECS[kind];
  const radius = spec.halfWidth + 0.14;
  const reach = Math.max(0, spec.halfLength - radius * 0.55);
  // Casco comprido (navio) ganha círculos intermediários: três
  // círculos deixariam vãos laterais por onde outro casco
  // entraria sem encostar.
  const count = Math.max(3, Math.ceil((reach * 2) / (radius * 1.25)) + 1);
  const offsets = Array.from({ length: count }, (_, i) =>
    count === 1 ? 0 : -reach + (2 * reach * i) / (count - 1));
  return offsets.map((localZ) => {
    const at = boatLocalToWorld(
      { x: pose.x, y: 0, z: pose.z, rot: pose.rot }, 0, localZ,
    );
    return { x: at.x, z: at.z, radius };
  });
}

interface DeepestOverlap {
  nx: number;
  nz: number;
  depth: number;
}

function deepestBoatOverlap(
  a: BoatCollisionBody,
  b: BoatCollisionBody,
): DeepestOverlap | null {
  let best: DeepestOverlap | null = null;
  for (const ca of boatCollisionCircles(a.kind, a)) {
    for (const cb of boatCollisionCircles(b.kind, b)) {
      const dx = cb.x - ca.x;
      const dz = cb.z - ca.z;
      const dist = Math.hypot(dx, dz);
      const depth = ca.radius + cb.radius - dist;
      if (depth <= 0) continue;
      if (!best || depth > best.depth) {
        // Centros coincidentes: separa pelo rumo de A, sem NaN.
        const nx = dist > 0.0001 ? dx / dist : Math.sin(a.rot);
        const nz = dist > 0.0001 ? dz / dist : Math.cos(a.rot);
        best = { nx, nz, depth };
      }
    }
  }
  return best;
}

/** Quanto os cascos se sobrepõem agora (0 = livres). */
export function boatOverlapDepth(
  a: BoatCollisionBody,
  b: BoatCollisionBody,
): number {
  return deepestBoatOverlap(a, b)?.depth ?? 0;
}

function boatVelocity(body: BoatCollisionBody): { x: number; z: number } {
  return {
    x: Math.sin(body.rot) * body.speed,
    z: Math.cos(body.rot) * body.speed,
  };
}

function projectBoatSpeed(
  body: BoatCollisionBody,
  vx: number,
  vz: number,
): void {
  const spec = BOAT_DECK_SPECS[body.kind];
  const along = vx * Math.sin(body.rot) + vz * Math.cos(body.rot);
  body.speed = Math.max(
    -spec.maxReverseSpeed,
    Math.min(spec.maxSpeed, along),
  );
}

/**
 * Resolve um par de cascos: separa até não sobrepor e, se
 * estavam se aproximando, troca a componente normal do
 * movimento com restituição pequena (batida de madeira, não
 * borracha). Casco encalhado é quase parede: o outro recua e
 * perde a aproximação. Devolve a força do impacto (0 só
 * encostando/deslizando) para o som nascer do evento real.
 */
export function resolveBoatCollision(
  a: BoatCollisionBody,
  b: BoatCollisionBody,
): number {
  let impact = 0;
  for (let pass = 0; pass < 4; pass++) {
    const hit = deepestBoatOverlap(a, b);
    if (!hit) break;
    const aWeight = a.grounded ? 0.12 : 0.5;
    const bWeight = b.grounded ? 0.12 : 0.5;
    const totalWeight = aWeight + bWeight;
    const push = hit.depth + 0.002;
    a.x -= hit.nx * push * (aWeight / totalWeight);
    a.z -= hit.nz * push * (aWeight / totalWeight);
    b.x += hit.nx * push * (bWeight / totalWeight);
    b.z += hit.nz * push * (bWeight / totalWeight);

    if (pass === 0) {
      const va = boatVelocity(a);
      const vb = boatVelocity(b);
      const closing = (va.x - vb.x) * hit.nx
        + (va.z - vb.z) * hit.nz;
      if (closing > 0) {
        impact = closing;
        // Impulso de massas iguais; encalhado recebe menos e
        // devolve mais para quem bateu.
        const restitution = 0.16;
        const impulse = closing * (1 + restitution) / 2;
        const aShare = a.grounded ? 1.65 : 1;
        const bShare = b.grounded ? 1.65 : 1;
        projectBoatSpeed(
          a, va.x - hit.nx * impulse * aShare,
          va.z - hit.nz * impulse * aShare,
        );
        projectBoatSpeed(
          b, vb.x + hit.nx * impulse * bShare,
          vb.z + hit.nz * impulse * bShare,
        );
      }
    }
  }
  return impact;
}

/**
 * Casco × jogador fora do convés (nadando, vadendo ou na
 * margem): o jogador é empurrado para fora da pegada e o
 * casco perde a componente que o atravessaria. Quem está
 * sobre um convés não entra aqui — lá o apoio é a plataforma.
 */
export function resolveBoatPlayerCollision(
  boat: BoatCollisionBody,
  player: { x: number; z: number },
  playerRadius = 0.38,
): number {
  let impact = 0;
  for (let pass = 0; pass < 3; pass++) {
    let best: DeepestOverlap | null = null;
    for (const circle of boatCollisionCircles(boat.kind, boat)) {
      const dx = player.x - circle.x;
      const dz = player.z - circle.z;
      const dist = Math.hypot(dx, dz);
      const depth = circle.radius + playerRadius - dist;
      if (depth <= 0) continue;
      if (!best || depth > best.depth) {
        const nx = dist > 0.0001 ? dx / dist : Math.sin(boat.rot);
        const nz = dist > 0.0001 ? dz / dist : Math.cos(boat.rot);
        best = { nx, nz, depth };
      }
    }
    if (!best) break;
    player.x += best.nx * (best.depth + 0.002);
    player.z += best.nz * (best.depth + 0.002);
    if (pass === 0) {
      const velocity = boatVelocity(boat);
      const closing = velocity.x * best.nx + velocity.z * best.nz;
      if (closing > 0) {
        impact = closing;
        // O corpo na água freia o casco sem virar parede seca:
        // sobra o deslize tangencial, some a atravessia.
        projectBoatSpeed(
          boat,
          velocity.x - best.nx * closing * 0.82,
          velocity.z - best.nz * closing * 0.82,
        );
      }
    }
  }
  return impact;
}

// --- Controles do barco a motor (Camada 6 · v8) ------------------
// Alavanca deixável em níveis, freio de segurar e timão na
// tela: o motor acelera sozinho até a velocidade do nível e
// continua assim ao largar o leme, enquanto houver lenha.
export const MOTOR_THROTTLE_LEVELS = [-1, 0, 1, 2, 3, 4] as const;
export type MotorThrottleLevel = typeof MOTOR_THROTTLE_LEVELS[number];

export const MOTOR_THROTTLE_LABELS: Record<MotorThrottleLevel, string> = {
  [-1]: 'Ré',
  0: 'Neutro',
  1: 'Lenta',
  2: 'Média',
  3: 'Rápida',
  4: 'Máxima',
};

export function normalizeMotorThrottle(value: unknown): MotorThrottleLevel {
  const level = typeof value === 'number' && Number.isFinite(value)
    ? Math.round(value) : 0;
  return Math.max(-1, Math.min(4, level)) as MotorThrottleLevel;
}

export function normalizeMotorRudder(value: unknown): number {
  return typeof value === 'number' && Number.isFinite(value)
    ? Math.max(-1, Math.min(1, value)) : 0;
}

/** Velocidade que cada nível da alavanca persegue sozinho. */
export function motorTargetSpeed(
  level: MotorThrottleLevel,
  kind: BoatKind = 'barco_motor',
): number {
  const spec = BOAT_DECK_SPECS[kind];
  switch (level) {
    case -1: return -spec.maxReverseSpeed;
    case 1: return spec.maxSpeed * 0.23;
    case 2: return spec.maxSpeed * 0.48;
    case 3: return spec.maxSpeed * 0.75;
    case 4: return spec.maxSpeed;
    default: return 0;
  }
}

/**
 * Consumo de lenha por segundo conforme o nível: neutro com
 * o motor girando gasta pouco; máxima gasta o dobro da lenta.
 * Sem nível, sem consumo — inércia não queima lenha.
 */
export function motorFuelRate(
  level: MotorThrottleLevel,
  speed: number,
  kind: BoatKind = 'barco_motor',
): number {
  if (level === 0) return 0;
  const effort = level < 0 ? 0.75 : 0.42 + level * 0.34;
  return effort + Math.abs(speed) / BOAT_DECK_SPECS[kind].maxSpeed * 0.55;
}

export interface MotorAdvance {
  speed: number;
  running: boolean;
}

/**
 * Um passo do motor: alavanca manda na velocidade-alvo, freio
 * segurado vence a alavanca e para sem dar ré, sem lenha só
 * resta a inércia (boatCoastSpeed, aplicada por quem chama).
 */
export function advanceMotorSpeed(
  speed: number,
  level: MotorThrottleLevel,
  dt: number,
  options: {
    fueled: boolean; braking?: boolean; grounded?: boolean;
    /** Potência do combustível (Camada 7: refinado > lenha). */
    power?: number;
    /** Casco do motor: navio acelera/freia com peso próprio. */
    kind?: BoatKind;
  },
): MotorAdvance {
  if (!(dt > 0)) return { speed, running: false };
  const heavy = options.kind === 'navio';
  if (options.braking) {
    const brakeRate = heavy ? 1.15 : 3.4;
    const stopped = Math.abs(speed) <= brakeRate * dt
      ? 0 : speed - Math.sign(speed) * brakeRate * dt;
    return { speed: stopped, running: options.fueled && level !== 0 };
  }
  if (!options.fueled || level === 0) {
    return { speed, running: false };
  }
  const power = Math.max(0.5, Math.min(1.6, options.power ?? 1));
  let target = motorTargetSpeed(level, options.kind ?? 'barco_motor') * power;
  if (options.grounded && target > 0) target = Math.min(target, 0.55);
  const accel = (heavy
    ? (level < 0 ? 0.42 : 0.3 + level * 0.13)
    : (level < 0 ? 1.25 : 0.85 + level * 0.34)) * power;
  const delta = target - speed;
  const step = Math.max(-accel * dt, Math.min(accel * dt, delta));
  return { speed: speed + step, running: true };
}

/**
 * Timão na tela: leme -1..1 (positivo vira para estibordo,
 * rot diminui no referencial do jogo). Parado quase não vira;
 * andando, a resposta cresce com a velocidade e inverte de ré.
 */
export function motorTurnRate(
  speed: number, rudder: number, kind: BoatKind = 'barco_motor',
): number {
  const helm = normalizeMotorRudder(rudder);
  const response = kind === 'navio'
    ? 0.025 + Math.min(Math.abs(speed), 5) * 0.038
    : 0.1 + Math.min(Math.abs(speed), 4.5) * 0.14;
  return -helm * response * (speed < -0.1 ? -1 : 1);
}

// --- Avatar no comando (Camada 7 · v26, desenho do Thiago) -------
// Assumiu o veículo, o avatar fica segurando o comando físico,
// encarando a proa — orbitar a câmera não gira o corpo junto.
// Barco a motor e navio têm timão de roda: a roda física gira o
// MESMO ângulo do timão virtual da tela (±135°). As mãos seguem
// o aro com a troca de pegada de quem pilota (mão sobre mão):
// acompanham o giro sem cruzar os braços no extremo. Barco a
// remo e jangada têm cana de leme: empurrar a cana para bombordo
// (esquerda de quem encara a proa, +X local) vira a proa para
// estibordo — direção positiva é sempre estibordo, como no leme
// do motor. Tudo em coordenadas locais do casco (proa +Z,
// bombordo +X, estibordo −X); quem chama leva ao mundo.
export const HELM_WHEEL_MAX_ANGLE = (135 * Math.PI) / 180;
/** Quanto da volta da roda as mãos acompanham antes de repegar. */
export const HELM_GRIP_FOLLOW = 0.34;

export interface HelmPoint { x: number; y: number; z: number }

export type HelmControlSpec =
  | {
    kind: 'timao';
    center: HelmPoint;
    radius: number;
  }
  | {
    kind: 'cana';
    pivot: HelmPoint;
    grip: HelmPoint;
    gripHalfWidth: number;
    /** Deslocamento lateral da ponta da cana no extremo. */
    swing: number;
  };

export const HELM_CONTROLS: Record<BoatKind, HelmControlSpec> = {
  barco: {
    kind: 'cana',
    pivot: { x: 0, y: 0.72, z: -2.05 },
    grip: { x: 0, y: 0.98, z: -0.18 },
    gripHalfWidth: 0.17,
    swing: 0.38,
  },
  jangada: {
    kind: 'cana',
    pivot: { x: 0, y: 0.66, z: -2.4 },
    grip: { x: 0, y: 0.98, z: -0.28 },
    gripHalfWidth: 0.19,
    swing: 0.42,
  },
  barco_motor: {
    kind: 'timao',
    center: {
      x: 0,
      y: BOAT_DECK_SPECS.barco_motor.deckY + 0.94,
      z: -0.12,
    },
    radius: 0.38,
  },
  navio: {
    kind: 'timao',
    center: {
      x: 0,
      y: BOAT_DECK_SPECS.navio.deckY + 1.02,
      z: -1.02,
    },
    radius: 0.48,
  },
};

/** Ângulo da roda física: o mesmo do timão virtual (±135°). */
export function helmWheelAngle(steering: number): number {
  return normalizeMotorRudder(steering) * HELM_WHEEL_MAX_ANGLE;
}

/**
 * Direção suavizada do barco a remo/jangada (A/D ou joystick):
 * a cana acompanha a mão sem salto e volta ao centro ao largar.
 */
export function advanceHelmSteering(
  current: number, target: number, dt: number,
): number {
  const from = normalizeMotorRudder(current);
  const to = normalizeMotorRudder(target);
  if (!(dt > 0)) return from;
  const step = Math.max(-1, Math.min(1, (to - from) * (1 - Math.exp(-dt * 7))));
  return normalizeMotorRudder(from + step);
}

/**
 * Onde cada mão segura, no referencial do casco. Esquerda é a
 * mão de bombordo (+X local), direita a de estibordo (−X).
 * No timão as pegadas nascem às 10h/2h vistas da popa e giram
 * com a roda na fração de repegada; na cana, as duas mãos vão
 * na travessa da ponta e a ponta varre para o lado oposto ao
 * rumo, como cana de verdade.
 */
export function helmGripPoints(
  kind: BoatKind, steering: number,
): { left: HelmPoint; right: HelmPoint; angle: number } {
  const helm = normalizeMotorRudder(steering);
  const spec = HELM_CONTROLS[kind];
  if (spec.kind === 'timao') {
    const angle = helmWheelAngle(helm);
    const gripAngle = angle * HELM_GRIP_FOLLOW;
    const base = (35 * Math.PI) / 180;
    const point = (a: number): HelmPoint => ({
      x: spec.center.x + Math.cos(a) * spec.radius,
      y: spec.center.y + Math.sin(a) * spec.radius,
      // Palma no lado da popa do aro, dedos envolvendo a roda.
      z: spec.center.z - 0.04,
    });
    return {
      left: point(base + gripAngle),
      right: point(Math.PI - base + gripAngle),
      angle,
    };
  }
  const length = Math.hypot(
    spec.grip.z - spec.pivot.z, spec.grip.y - spec.pivot.y,
  );
  const lateral = helm * spec.swing;
  const forward = Math.sqrt(Math.max(0.01, length * length - lateral * lateral));
  const rise = (spec.grip.y - spec.pivot.y) * (forward / length);
  const center: HelmPoint = {
    x: spec.pivot.x + lateral,
    y: spec.pivot.y + rise,
    z: spec.pivot.z + (spec.grip.z - spec.pivot.z) * (forward / length),
  };
  return {
    left: { ...center, x: center.x + spec.gripHalfWidth },
    right: { ...center, x: center.x - spec.gripHalfWidth },
    angle: Math.asin(Math.max(-1, Math.min(1, lateral / length))),
  };
}

// --- Vela do navio da vila (Camada 7 · v8, corrigida na v26) ----
// A vela desenrola e empurra com o vento do clima — direção e
// força reais, não um botão de velocidade. Vento de popa rende
// cheio, través rende bem e rumo fechado contra o vento ainda
// navega devagar, orçando: o vento predominante sopra para o
// sul e a volta da vila para a origem é para o norte — com a
// zona morta larga da v8, a vela desenrolada não movia o navio
// justamente na rota principal (defeito apontado pelo Thiago).
// Só proa quase exatamente no olho do vento morre. O teto da
// vela fica abaixo do motor (decisão dele): sozinha ela nunca
// alcança a máxima da máquina, e motor+vela não passa dela.
export interface ShipSailState {
  /** Comando do jogador: true = desenrolar, false = enrolar. */
  open: boolean;
  /** Quanto pano está fora agora (0 enrolada … 1 toda fora). */
  amount: number;
}

export function initialShipSail(): ShipSailState {
  return { open: false, amount: 0 };
}

export function normalizeShipSail(
  raw: Partial<ShipSailState> | null | undefined,
): ShipSailState {
  const open = raw?.open === true;
  const amount = typeof raw?.amount === 'number'
    && Number.isFinite(raw.amount)
    ? Math.max(0, Math.min(1, raw.amount))
    : open ? 1 : 0;
  return { open, amount };
}

/** Pano sobe/desce devagar: navio grande não abre vela num clique. */
export function advanceShipSailAmount(
  sail: ShipSailState, dt: number, usable = true,
): ShipSailState {
  const target = usable && sail.open ? 1 : 0;
  const step = Math.max(0, Math.min(dt, 0.25)) / 2.8;
  const amount = target > sail.amount
    ? Math.min(target, sail.amount + step)
    : Math.max(target, sail.amount - step);
  return { open: usable && sail.open, amount };
}

export interface ShipSailDrive {
  /** Velocidade que o pano persegue neste rumo/vento (m/s). */
  targetSpeed: number;
  /** 0 = pano morto contra o vento … 1 = vento de popa cheio. */
  efficiency: number;
  /** Componente do vento ao longo da proa (-1 contra … 1 a favor). */
  along: number;
  /** Componente lateral do vento (-1 bombordo … 1 estibordo). */
  lateral: number;
  /** Inclinação lateral que o pano impõe ao casco (rad). */
  heel: number;
}

/**
 * Empurrão da vela pelo vento do clima. `windAngle` segue a
 * convenção do clima/céu: vetor (cos, sin) no plano XZ para
 * onde o vento sopra; a proa do casco é (sin rot, cos rot).
 */
export function shipSailDrive(
  rot: number,
  sail: ShipSailState,
  wind: number,
  windAngle: number,
): ShipSailDrive {
  const amount = Math.max(0, Math.min(1, sail.amount));
  const strength = Math.max(0, Math.min(1, wind));
  const windX = Math.cos(windAngle);
  const windZ = Math.sin(windAngle);
  const along = Math.sin(rot) * windX + Math.cos(rot) * windZ;
  // Direita local do casco (+X local) no mundo: (cos rot, -sin rot).
  const lateral = Math.cos(rot) * windX - Math.sin(rot) * windZ;
  // Popa cheia, través bem, orçando devagar e só o olho do
  // vento (along ≈ −1) sem empurrão nenhum.
  const efficiency = along >= -0.2
    ? 0.62 + along * 0.38
    : 0.544 * Math.sqrt(Math.max(0, (along + 0.98) / 0.78));
  // Teto da vela abaixo do motor do navio (7,5 m/s): nem com
  // tempestade de popa o pano alcança a máquina (v26).
  const targetSpeed = amount <= 0.01 || efficiency <= 0
    ? 0
    : Math.min(5.6, (0.9 + strength * 4.7) * efficiency) * amount;
  return {
    targetSpeed,
    efficiency,
    along,
    lateral,
    heel: -lateral * amount * strength * efficiency * 0.085,
  };
}

export interface ShipSailAdvance extends ShipSailDrive {
  speed: number;
  /** O pano está empurrando de verdade neste passo. */
  driving: boolean;
}

/**
 * Um passo a vela sobre a velocidade do casco. Acelera pesado
 * rumo ao alvo do pano; se o alvo cai (vento virou, pano
 * enrolando), o arrasto do pano morto só morde sem motor
 * empurrando — com motor, vela e máquina somam sem brigar.
 */
export function advanceShipSailSpeed(
  speed: number,
  rot: number,
  sail: ShipSailState,
  wind: number,
  windAngle: number,
  dt: number,
  options: {
    braking?: boolean;
    grounded?: boolean;
    flood?: number;
    motorDriving?: boolean;
    motorTargetSpeed?: number;
  } = {},
): ShipSailAdvance {
  const drive = shipSailDrive(rot, sail, wind, windAngle);
  const flood = Math.max(0, Math.min(1, options.flood ?? 0));
  let target = drive.targetSpeed * (1 - flood * 0.72);
  if (options.grounded) target = Math.min(target, 0.45);
  // Motor + vela: o pano soma um ganho pequeno sobre o alvo da
  // máquina, mas nunca passa da máxima do motor — motor é mais
  // rápido que vela, sozinho ou acompanhado (v26).
  if (options.motorDriving && target > 0.4) {
    target = Math.max(
      target,
      Math.min(
        BOAT_DECK_SPECS.navio.maxSpeed,
        (options.motorTargetSpeed ?? 0) + target * 0.1,
      ),
    );
  }
  if (!(dt > 0) || options.braking || target <= 0.02) {
    return { ...drive, targetSpeed: target, speed, driving: false };
  }
  if (target > speed) {
    // Arranque legível: desenrolou, o casco sai do lugar em
    // segundos — pesado, mas sem parecer parado (v26).
    const accel = (0.24 + drive.efficiency * 0.34)
      * Math.max(0.35, sail.amount) * (1 - flood * 0.6);
    return {
      ...drive,
      targetSpeed: target,
      speed: Math.min(target, speed + accel * dt),
      driving: true,
    };
  }
  if (!options.motorDriving && speed > target) {
    // Pano murcho/enrolando arrasta devagar; a inércia do
    // casco (boatCoastSpeed) continua dissipando por fora.
    const drag = 0.05 + (1 - drive.efficiency) * 0.08;
    return {
      ...drive,
      targetSpeed: target,
      speed: Math.max(target, speed - drag * dt),
      driving: false,
    };
  }
  return { ...drive, targetSpeed: target, speed, driving: false };
}

export interface ShipSailCloth {
  /** Quanto o pano encheu: 0 murcho batendo … 1 cheio. */
  fill: number;
  /** Barriga do tecido (m no centro), sinal = lado do vento. */
  belly: number;
  /** Batida do pano murcho / da valuma (0..1). */
  flutter: number;
  /** Torção do topo do pano com o vento aparente. */
  twist: number;
  /** Onde fica o fundo da barriga ao longo da largura (0..1). */
  draft: number;
  /** Vento aparente sobre o convés (m/s). */
  apparentSpeed: number;
  /** Componentes do vento aparente no referencial do casco. */
  apparentAlong: number;
  apparentLateral: number;
}

/**
 * Tecido nas correntes aéreas (v8): o pano sente o vento
 * APARENTE — vento do clima menos o andar do navio — então
 * correndo a favor ele murcha um pouco e contra o vento
 * enche/bate mais. Rajadas determinísticas (senos por fase do
 * casco) fazem a barriga respirar; vento de frente ou fraco
 * derruba o enchimento e o pano bate (flutter), com o fundo
 * da barriga andando para trás e o topo torcendo.
 */
export function shipSailCloth(
  rot: number,
  sail: ShipSailState,
  wind: number,
  windAngle: number,
  boatSpeed: number,
  time: number,
  phase = 0,
): ShipSailCloth {
  const amount = Math.min(1, Math.max(0, sail.amount));
  const trueSpeed = 1.5 + Math.min(1, Math.max(0, wind)) * 11;
  const windX = Math.cos(windAngle) * trueSpeed;
  const windZ = Math.sin(windAngle) * trueSpeed;
  const boatX = Math.sin(rot) * boatSpeed;
  const boatZ = Math.cos(rot) * boatSpeed;
  const appX = windX - boatX;
  const appZ = windZ - boatZ;
  const apparentSpeed = Math.hypot(appX, appZ);
  const apparentAngle = Math.atan2(appZ, appX);
  const apparentWind = Math.min(1, apparentSpeed / 12.5);
  const drive = shipSailDrive(
    rot, { open: sail.open, amount: 1 }, apparentWind, apparentAngle,
  );
  const gust = Math.min(1.18, Math.max(0.68,
    0.9 + 0.16 * Math.sin(time * 0.7 + phase)
    + 0.1 * Math.sin(time * 1.9 + phase * 2.3)));
  const pressure = Math.min(1, apparentSpeed / 9);
  const fill = amount <= 0.01 ? 0
    : Math.min(1, drive.efficiency * (0.35 + pressure * 0.85) * gust);
  const luffing = fill < 0.34;
  const flutter = amount <= 0.01 ? 0
    : Math.min(1, (luffing ? (0.34 - fill) * 2.4 : 0.08)
      + Math.max(0, pressure - 0.72) * 0.55) * amount;
  return {
    fill,
    belly: fill * (0.34 + pressure * 0.5) * Math.sign(drive.along || 1),
    flutter,
    twist: drive.lateral * fill * 0.38,
    draft: 0.36 + (1 - fill) * 0.24,
    apparentSpeed,
    apparentAlong: drive.along,
    apparentLateral: drive.lateral,
  };
}
