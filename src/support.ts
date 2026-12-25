/**
 * Apoio, queda e desabamento (Camada 4 · v13): lógica pura,
 * sem Three.js — a mesma regra vale para cabana, mesa, abrigo,
 * fogueira/tripé e objeto pequeno sem solo embaixo.
 *
 * Regra do Thiago para casa/barraca: mantém-se em pé enquanto
 * tiver base — duas ou mais pontas/apoios ainda sobre o solo,
 * OU metade da base ainda sobre o solo, em qualquer
 * orientação. Fora disso, desaba.
 */

export interface SupportPoint {
  x: number;
  z: number;
  /** Solo ainda encosta neste apoio (depressão escavada pequena). */
  supported: boolean;
  /** Depressão escavada sob o ponto (m), quando conhecida. */
  depression?: number;
}

export interface StructureSupport {
  /** Pontas/apoios ainda sobre o solo. */
  supportedTips: number;
  totalTips: number;
  /** Fração da base (amostras da pegada) ainda sobre o solo. */
  baseFraction: number;
  /** Em pé pela regra: >= 2 pontas OU >= metade da base. */
  stable: boolean;
  /** Centro dos apoios que restam (null se nenhum). */
  supportedCentroid: { x: number; z: number } | null;
  /** Centro do que perdeu o solo (para onde tende a cair). */
  unsupportedCentroid: { x: number; z: number } | null;
  /** Depressão média sob a parte sem apoio (m). */
  unsupportedDepression: number;
}

/**
 * Avalia o apoio de uma estrutura: pontas são os apoios
 * discretos (estacas da cabana, pernas da mesa, pontas do
 * abrigo, pedras do círculo da fogueira); base é a pegada
 * amostrada. Estável com duas ou mais pontas sobre o solo ou
 * metade da base sobre o solo — em qualquer orientação, sem
 * exigir que as pontas sejam vizinhas.
 */
export function evaluateStructureSupport(
  tips: readonly SupportPoint[],
  base: readonly SupportPoint[],
): StructureSupport {
  const supportedTips = tips.filter((p) => p.supported).length;
  const baseFraction = base.length > 0
    ? base.filter((p) => p.supported).length / base.length
    : 0;
  const centroid = (
    points: readonly SupportPoint[],
  ): { x: number; z: number } | null => (points.length === 0
    ? null
    : {
      x: points.reduce((sum, p) => sum + p.x, 0) / points.length,
      z: points.reduce((sum, p) => sum + p.z, 0) / points.length,
    });
  const all = [...tips, ...base];
  const unsupported = all.filter((p) => !p.supported);
  return {
    supportedTips,
    totalTips: tips.length,
    baseFraction,
    stable: supportedTips >= 2 || baseFraction >= 0.5,
    supportedCentroid: centroid(all.filter((p) => p.supported)),
    unsupportedCentroid: centroid(unsupported),
    unsupportedDepression: unsupported.length > 0
      ? unsupported.reduce((sum, p) => sum + (p.depression ?? 0), 0)
        / unsupported.length
      : 0,
  };
}

/**
 * Um ponto está apoiado se a escavação sob ele não passou da
 * tolerância: uma fatia de pá (0,25 m) sob a ponta já tira o
 * apoio dela; depressão parcial da borda do buraco ainda
 * encosta. Estaca enterrada tolera até a profundidade dela.
 */
export function pointSupported(
  depression: number,
  tolerance = 0.12,
): boolean {
  return depression <= tolerance;
}

/** Amostras de uma pegada retangular girada (grade divisions×divisions). */
export function footprintSamples(
  cx: number,
  cz: number,
  halfX: number,
  halfZ: number,
  rot: number,
  divisions = 5,
): Array<{ x: number; z: number }> {
  const cos = Math.cos(rot);
  const sin = Math.sin(rot);
  const out: Array<{ x: number; z: number }> = [];
  for (let i = 0; i < divisions; i++) {
    for (let j = 0; j < divisions; j++) {
      const lx = divisions === 1
        ? 0
        : -halfX + (2 * halfX * i) / (divisions - 1);
      const lz = divisions === 1
        ? 0
        : -halfZ + (2 * halfZ * j) / (divisions - 1);
      out.push({
        x: cx + lx * cos + lz * sin,
        z: cz - lx * sin + lz * cos,
      });
    }
  }
  return out;
}

/** Ponto local de uma estrutura girada -> mundo (x/z). */
export function rotatedPoint(
  cx: number,
  cz: number,
  lx: number,
  lz: number,
  rot: number,
): { x: number; z: number } {
  const cos = Math.cos(rot);
  const sin = Math.sin(rot);
  return {
    x: cx + lx * cos + lz * sin,
    z: cz - lx * sin + lz * cos,
  };
}

/**
 * Direção do desabamento: para o lado que perdeu o solo
 * (centro sem apoio menos centro da estrutura). Sem lado
 * claro, usa o ângulo determinístico dado — nunca aleatório
 * por quadro.
 */
export function collapseDirection(
  support: StructureSupport,
  cx: number,
  cz: number,
  fallbackAngle: number,
): { x: number; z: number } {
  const target = support.unsupportedCentroid;
  if (target) {
    const dx = target.x - cx;
    const dz = target.z - cz;
    const len = Math.hypot(dx, dz);
    if (len > 0.05) return { x: dx / len, z: dz / len };
  }
  return { x: Math.sin(fallbackAngle), z: Math.cos(fallbackAngle) };
}

// --- Objeto pequeno solto caindo -------------------------------------------

export interface LooseBody {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  /** Inclinação atual (rad) e velocidade angular de tombamento. */
  tiltX: number;
  tiltZ: number;
  tiltVx: number;
  tiltVz: number;
  airborne: boolean;
  /** Já pousou e parou (não precisa mais de física). */
  settled: boolean;
}

export interface LooseBodyOptions {
  /** 0 = planta enraizada que tomba sem rolar; 1 = pedra/concha. */
  rollFactor: number;
  /** Quique ao bater (pedra/concha um pouco; planta nada). */
  restitution: number;
  /** Atrito horizontal ao rolar/arrastar (1/s). */
  friction: number;
  /** Inclinação de repouso conforme o formato (rad). */
  restTilt: number;
}

export const LOOSE_GRAVITY = 9.8;

/**
 * Um passo do objeto solto sem apoio: cai com gravidade, rola
 * ou desliza para o fundo conforme o formato (gradiente do
 * chão escavado aponta a descida), quica pouco se for duro e
 * assenta tombado. `groundY` é o chão sob o objeto agora;
 * `gradient` é a subida do chão por metro em x/z (descida é o
 * negativo). Devolve o mesmo corpo atualizado.
 */
export function stepLooseBody(
  body: LooseBody,
  dt: number,
  groundY: number,
  gradient: { x: number; z: number },
  options: LooseBodyOptions,
): LooseBody {
  if (dt <= 0) return body;
  const slope = Math.hypot(gradient.x, gradient.z);
  if (body.y > groundY + 0.015 || body.vy > 0) {
    // No ar: gravidade manda; o rumo horizontal que já tinha
    // continua (caiu da borda, segue para dentro do buraco).
    body.airborne = true;
    body.settled = false;
    body.vy -= LOOSE_GRAVITY * dt;
    body.x += body.vx * dt;
    body.z += body.vz * dt;
    body.y += body.vy * dt;
    body.tiltX += body.tiltVx * dt;
    body.tiltZ += body.tiltVz * dt;
    if (body.y <= groundY) {
      body.y = groundY;
      const impact = -body.vy;
      if (impact > 1.35 && options.restitution > 0) {
        body.vy = impact * options.restitution;
        body.vx *= 0.72;
        body.vz *= 0.72;
        body.tiltVx *= -0.45;
        body.tiltVz *= -0.45;
      } else {
        body.vy = 0;
        body.airborne = false;
        // Bateu e tomba para o lado da descida.
        body.tiltVx += gradient.z * 1.6 * (0.35 + options.rollFactor);
        body.tiltVz += -gradient.x * 1.6 * (0.35 + options.rollFactor);
      }
    }
    return body;
  }
  body.y = groundY;
  body.airborne = false;
  body.vy = 0;
  // No chão: rola/desliza descida abaixo se a parede do buraco
  // for íngreme o bastante para o formato dele; planta só
  // tomba um pouco e fica onde caiu.
  // Atrito estático pelo formato: planta enraizada segura em
  // rampa que pedra redonda não segura. Só o excesso de
  // inclinação acelera o rolamento.
  const rollThreshold = 0.62 - options.rollFactor * 0.52;
  const excess = Math.max(0, slope - rollThreshold);
  const rollAccel = slope > 0.001
    ? LOOSE_GRAVITY * options.rollFactor * (excess / slope)
    : 0;
  body.vx += -gradient.x * rollAccel * dt;
  body.vz += -gradient.z * rollAccel * dt;
  const damp = Math.exp(-options.friction * dt);
  body.vx *= damp;
  body.vz *= damp;
  body.x += body.vx * dt;
  body.z += body.vz * dt;
  const speed = Math.hypot(body.vx, body.vz);
  // Tombamento acompanha o rolamento e assenta na inclinação
  // do chão, limitada pelo formato (galho deita, arbusto inclina).
  const targetTiltX = clampTilt(gradient.z * 0.55, options.restTilt);
  const targetTiltZ = clampTilt(-gradient.x * 0.55, options.restTilt);
  body.tiltVx += ((targetTiltX - body.tiltX) * 14 - body.tiltVx * 5) * dt;
  body.tiltVz += ((targetTiltZ - body.tiltZ) * 14 - body.tiltVz * 5) * dt;
  body.tiltX += body.tiltVx * dt + body.vz * dt * options.rollFactor * 0.7;
  body.tiltZ += body.tiltVz * dt - body.vx * dt * options.rollFactor * 0.7;
  body.settled = speed < 0.045 && slope <= rollThreshold + 0.02
    && Math.abs(body.tiltVx) < 0.08 && Math.abs(body.tiltVz) < 0.08;
  if (body.settled) {
    body.vx = 0;
    body.vz = 0;
    body.tiltVx = 0;
    body.tiltVz = 0;
  }
  return body;
}

function clampTilt(value: number, limit: number): number {
  return Math.max(-limit, Math.min(limit, value));
}

/** Corpo solto parado num ponto (estado inicial do objeto). */
export function looseBodyAt(x: number, y: number, z: number): LooseBody {
  return {
    x, y, z, vx: 0, vy: 0, vz: 0,
    tiltX: 0, tiltZ: 0, tiltVx: 0, tiltVz: 0,
    airborne: false, settled: true,
  };
}
