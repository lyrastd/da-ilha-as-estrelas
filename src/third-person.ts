/**
 * Visão em terceira pessoa (Camada 7 · v16, desenho do Thiago):
 * corpo do jogador com o mesmo modelo dos moradores, item da
 * primeira pessoa continua na mão. Este módulo é a lógica pura:
 * qual animação o corpo faz e até onde a câmera pode recuar sem
 * atravessar parede/chão — sem DOM, sem Three.js, testável.
 */

export type PlayerBodyMotion =
  | 'parado' | 'andando' | 'correndo' | 'pulando'
  | 'nadando' | 'voando' | 'leme' | 'conves' | 'montado';

export interface PlayerBodyInput {
  /** Velocidade horizontal relativa ao apoio (convés não conta o casco). */
  speed: number;
  airborne: boolean;
  swimming: boolean;
  flying: boolean;
  atHelm: boolean;
  onDeck: boolean;
  riding: boolean;
}

/**
 * Estado do corpo pela situação real: emergência de meio manda
 * (voo/nado/ar), depois vínculo (leme/montado), depois passo.
 * No convés andando é andar; parado no leme é pose de leme.
 */
export function playerBodyMotion(input: PlayerBodyInput): PlayerBodyMotion {
  if (input.flying) return 'voando';
  if (input.swimming) return 'nadando';
  if (input.airborne) return 'pulando';
  if (input.atHelm) return 'leme';
  if (input.riding) return 'montado';
  if (input.speed > 5.6) return 'correndo';
  if (input.speed > 0.35) return input.onDeck ? 'conves' : 'andando';
  return input.onDeck ? 'conves' : 'parado';
}

/** Clipe do modelo do morador para cada estado (sem clipe novo). */
export function playerBodyClip(motion: PlayerBodyMotion): string {
  switch (motion) {
    case 'andando':
    case 'correndo':
    case 'conves':
      return 'Walk';
    case 'pulando':
    case 'nadando':
    case 'voando':
    case 'leme':
    case 'montado':
    case 'parado':
      return 'Idle';
  }
}

/**
 * Ritmo do passo: Walk do morador casa a ~1,05 m/s; andar do
 * jogador (4,6) e correr (8) aceleram o mesmo clipe com teto,
 * sem virar desenho animado.
 */
export function playerBodyWalkRate(speed: number): number {
  return Math.max(0.7, Math.min(2.6, speed / 2.4));
}

export interface CameraProbe {
  x: number; y: number; z: number;
}

/**
 * Recuo da câmera sem atravessar: amostra o caminho olho→desejado
 * e para antes do primeiro ponto bloqueado (parede, chão, teto).
 * `blocked` lê o mundo real de quem chama; aqui só a geometria.
 * Devolve a fração 0..1 do recuo que cabe.
 */
export function cameraRetreatFraction(
  from: CameraProbe,
  to: CameraProbe,
  blocked: (x: number, y: number, z: number) => boolean,
  steps = 24,
): number {
  let free = 0;
  for (let i = 1; i <= steps; i++) {
    const t = i / steps;
    const x = from.x + (to.x - from.x) * t;
    const y = from.y + (to.y - from.y) * t;
    const z = from.z + (to.z - from.z) * t;
    if (blocked(x, y, z)) break;
    free = t;
  }
  return free;
}

/**
 * Suaviza o recuo: aproxima rápido ao bater (não atravessa),
 * volta devagar ao liberar (não pula para trás de uma vez).
 */
export function smoothCameraDistance(
  current: number,
  target: number,
  dt: number,
): number {
  if (dt <= 0) return current;
  const rate = target < current ? 18 : 4.5;
  const next = current + (target - current) * (1 - Math.exp(-dt * rate));
  return Math.abs(target - next) < 0.01 ? target : next;
}

/** Diferença angular curta (-π..π) para o corpo virar sem rodar à toa. */
export function bodyAngleDelta(from: number, to: number): number {
  let d = to - from;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return d;
}
