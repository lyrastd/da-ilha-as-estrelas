/**
 * Embarcações e convés (Camada 6 · v4) — lógica pura.
 *
 * Desembarcar não é teleportar para a margem nem frear o casco:
 * o jogador larga o leme e continua SOBRE a embarcação, livre
 * para andar pelo convés, pular ou sair pela borda. A força e a
 * direção do movimento ficam no barco e só a inércia/água/encalhe
 * as dissipam. Este módulo guarda as medidas que o visual, a
 * plataforma do jogador e os testes leem da mesma fonte.
 */

export type BoatKind = 'barco' | 'jangada' | 'barco_motor';

export interface BoatPose {
  x: number;
  y: number;
  z: number;
  rot: number;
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
};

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

/**
 * Dentro do convés útil? Retângulo arredondado: os cantos da
 * proa/popa estreitam como o casco, sem plataforma invisível
 * flutuando fora da borda.
 */
export function boatDeckContains(
  kind: BoatKind, localX: number, localZ: number, margin = 0,
): boolean {
  const spec = BOAT_DECK_SPECS[kind];
  const halfWidth = spec.halfWidth + margin;
  const halfLength = spec.halfLength + margin;
  const ax = Math.abs(localX);
  const az = Math.abs(localZ);
  if (ax > halfWidth || az > halfLength) return false;
  const cornerX = Math.max(0, ax - halfWidth * 0.62);
  const cornerZ = Math.max(0, az - halfLength * 0.72);
  return Math.hypot(cornerX, cornerZ) <= halfWidth * 0.48;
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
  const top = pose.y + BOAT_DECK_SPECS[kind].deckY;
  return top <= feetY + 0.68 ? top : null;
}

/** Posição do olho no leme, no mundo. */
export function boatHelmEye(
  kind: BoatKind, pose: BoatPose,
): { x: number; y: number; z: number } {
  const spec = BOAT_DECK_SPECS[kind];
  const at = boatLocalToWorld(pose, 0, spec.helmZ);
  return { x: at.x, y: pose.y + spec.helmEyeY, z: at.z };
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
