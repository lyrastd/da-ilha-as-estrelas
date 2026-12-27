/**
 * Embarcações e convés (Camada 6 · v4/v8) — lógica pura.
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
  return [-reach, 0, reach].map((localZ) => {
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
export function motorTargetSpeed(level: MotorThrottleLevel): number {
  switch (level) {
    case -1: return -BOAT_DECK_SPECS.barco_motor.maxReverseSpeed;
    case 1: return 2.2;
    case 2: return 4.6;
    case 3: return 7.1;
    case 4: return BOAT_DECK_SPECS.barco_motor.maxSpeed;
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
): number {
  if (level === 0) return 0;
  const effort = level < 0 ? 0.75 : 0.42 + level * 0.34;
  return effort + Math.abs(speed) / BOAT_DECK_SPECS.barco_motor.maxSpeed * 0.55;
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
  options: { fueled: boolean; braking?: boolean; grounded?: boolean },
): MotorAdvance {
  if (!(dt > 0)) return { speed, running: false };
  if (options.braking) {
    const stopped = Math.abs(speed) <= 3.4 * dt
      ? 0 : speed - Math.sign(speed) * 3.4 * dt;
    return { speed: stopped, running: options.fueled && level !== 0 };
  }
  if (!options.fueled || level === 0) {
    return { speed, running: false };
  }
  let target = motorTargetSpeed(level);
  if (options.grounded && target > 0) target = Math.min(target, 0.55);
  const accel = level < 0 ? 1.25 : 0.85 + level * 0.34;
  const delta = target - speed;
  const step = Math.max(-accel * dt, Math.min(accel * dt, delta));
  return { speed: speed + step, running: true };
}

/**
 * Timão na tela: leme -1..1 (positivo vira para estibordo,
 * rot diminui no referencial do jogo). Parado quase não vira;
 * andando, a resposta cresce com a velocidade e inverte de ré.
 */
export function motorTurnRate(speed: number, rudder: number): number {
  const helm = normalizeMotorRudder(rudder);
  const response = 0.1 + Math.min(Math.abs(speed), 4.5) * 0.14;
  return -helm * response * (speed < -0.1 ? -1 : 1);
}
