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

/** Zoom da terceira pessoa (Camada 7 · v25, desenho do Thiago). */
export const THIRD_PERSON_ZOOM = {
  min: 1.8,
  max: 9,
  initial: 4.3,
} as const;

/**
 * Scroll vira distância multiplicativa: para cima aproxima,
 * para baixo afasta; trackpad (delta pequeno) anda pouco e
 * roda dentada (deltaMode linha/página) não salta de uma vez.
 */
export function zoomCameraDistance(
  current: number,
  deltaY: number,
  deltaMode: number,
  min: number,
  max: number,
): number {
  if (!Number.isFinite(current) || !Number.isFinite(deltaY)
    || deltaY === 0) {
    return Math.max(min, Math.min(max, current));
  }
  const unit = deltaMode === 1 ? 16 : deltaMode === 2 ? 400 : 1;
  const pixels = Math.max(-240, Math.min(240, deltaY * unit));
  const next = current * Math.exp(pixels * 0.0016);
  return Math.max(min, Math.min(max, next));
}

/** Espera depois de orbitar em movimento antes de centralizar. */
export const VEHICLE_CAMERA_CENTER_DELAY = 2.5;
/** Inclinação da câmera centrada atrás da embarcação. */
export const VEHICLE_CAMERA_CENTER_PITCH = -0.18;

export interface VehicleCameraInput {
  speed: number;
  /** Remo/motor/vela empurrando de verdade neste quadro. */
  propelling: boolean;
  /** Nível da alavanca quando há motor; null nos demais. */
  throttle: number | null;
}

export interface VehicleCameraState {
  /** Tempo desde o último gesto de orbitar. */
  orbitIdle: number;
  /** Centralizando atrás da embarcação agora. */
  centering: boolean;
  wasPropelling: boolean;
  lastThrottle: number | null;
}

export function initialVehicleCameraState(): VehicleCameraState {
  return {
    orbitIdle: VEHICLE_CAMERA_CENTER_DELAY,
    centering: false,
    wasPropelling: false,
    lastThrottle: null,
  };
}

/** Gesto do mouse/touch: o jogador assumiu a órbita. */
export function noteVehicleCameraOrbit(
  state: VehicleCameraState,
): VehicleCameraState {
  return { ...state, orbitIdle: 0, centering: false };
}

/**
 * Regra do Thiago (v25): começar a acelerar centraliza; se o
 * jogador orbitar com a embarcação em movimento, a câmera só
 * volta a centralizar depois que ele para de orbitar e passa
 * o intervalo. Parado, orbitar é livre — nada puxa a câmera
 * até a próxima aceleração. Subir a alavanca também é começar
 * a acelerar, mesmo com o motor já empurrando.
 */
export function advanceVehicleCamera(
  state: VehicleCameraState,
  input: VehicleCameraInput,
  dt: number,
): VehicleCameraState {
  const orbitIdle = state.orbitIdle + Math.max(0, dt);
  const throttle = input.throttle;
  const throttleRose = throttle !== null
    && state.lastThrottle !== null
    && ((throttle > 0 && throttle > state.lastThrottle)
      || (throttle < 0 && state.lastThrottle >= 0));
  const accelerationStarted = input.propelling
    && (!state.wasPropelling || throttleRose);
  const moving = Math.abs(input.speed) > 0.35;
  const centering = accelerationStarted
    || state.centering
    || (moving && orbitIdle >= VEHICLE_CAMERA_CENTER_DELAY);
  return {
    orbitIdle,
    centering,
    wasPropelling: input.propelling,
    lastThrottle: throttle,
  };
}

/**
 * Um passo da centralização: yaw mira a proa (câmera atrás da
 * popa) e pitch assenta na inclinação de veículo, suaves e
 * sem salto ao cruzar ±π. `done` quando já está centrada.
 */
export function centerVehicleCameraAngles(
  yaw: number,
  pitch: number,
  heading: number,
  dt: number,
): { yaw: number; pitch: number; done: boolean } {
  const targetYaw = heading - Math.PI;
  const dyaw = bodyAngleDelta(yaw, targetYaw);
  const dpitch = VEHICLE_CAMERA_CENTER_PITCH - pitch;
  if (Math.abs(dyaw) < 0.002 && Math.abs(dpitch) < 0.002) {
    return { yaw: targetYaw, pitch: VEHICLE_CAMERA_CENTER_PITCH, done: true };
  }
  const t = 1 - Math.exp(-Math.max(0, dt) * 2.4);
  return {
    yaw: yaw + dyaw * t,
    pitch: pitch + dpitch * t,
    done: false,
  };
}
