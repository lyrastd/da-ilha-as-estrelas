/**
 * Fogo que pega (Camada 6 · v9/v10) — lógica pura, sem Three.js nem DOM.
 *
 * Regra do Thiago: tocha acesa coloca fogo em qualquer madeira seca
 * — construção, embarcação, naufrágio, galho seco, caixa, ponte/píer,
 * madeira da fogueira, vela, barril — e o fogo se espalha pela
 * madeira seca vizinha, consome e deixa cinza/escombro. Não pega em
 * galho verde, na parte encostando na água nem em madeira molhada:
 * madeira que molhou precisa de tempo sem contato com a água (e sem
 * chuva) para secar antes de pegar de novo. Chuva molha a madeira e
 * apaga incêndio, tocha e fogueira conforme a força.
 *
 * Cada pedaço inflamável do mundo é um nó com posição, raio,
 * material, combustível (segundos até consumir), umidade 0..1,
 * calor acumulado do vizinho queimando e estado de queima. Na
 * v10 o fogo nasce pequeno no ponto encostado (origem) e a
 * frente de queima alastra a partir dali: chama, fumaça, luz e
 * propagação leem a frente, não o nó inteiro de uma vez. Na
 * v12 a frente é física do formato: cada peça registra suas
 * dimensões, disposição, espessura, exposição e veio, e a
 * frente elipsoidal anda por esse formato — sobe mais rápido
 * que desce, corre ao longo do veio, material fino/exposto
 * alastra e consome antes do grosso/abafado, vento empurra a
 * frente e o calor para sotavento. Construção, casa,
 * embarcação e item queimam diferente segundo a origem e o
 * caminho. O jogo registra os nós das entidades reais,
 * alimenta chuva/contato/vento e aplica as consequências
 * (consumir, desabar, afundar, virar cinza) pelos eventos.
 */

export type FlammableMaterial =
  | 'madeira-seca'
  | 'vela'
  | 'corda'
  | 'galho-verde';

export interface FirePoint { x: number; y: number; z: number }

export interface FireNode {
  id: string;
  /** Nome legível para prompt/popup ("Casco do barco"). */
  label: string;
  x: number;
  y: number;
  z: number;
  /** Raio da pegada inflamável (m): mira, vizinhança e chama. */
  radius: number;
  material: FlammableMaterial;
  /** Segundos de queima até consumir o nó inteiro. */
  fuelSeconds: number;
  /** Combustível restante (s). 0 = consumido. */
  remaining: number;
  /** Umidade 0 (seca) .. 1 (encharcada). */
  wetness: number;
  burning: boolean;
  /** Força da chama 0..~1,2 enquanto queima. */
  intensity: number;
  /** Calor acumulado de vizinho queimando, rumo a pegar. */
  heat: number;
  /** Fração carbonizada 0..1 (visual de queimado/cinza). */
  charred: number;
  consumed: boolean;
  /** Parte encostando na água agora (linha d'água): não pega. */
  waterContact: boolean;
  /** Ponto onde a chama encostou (v10); null = nunca pegou. */
  origin: { x: number; y: number; z: number } | null;
  /** Segundos queimando desde que pegou nesta vez (v10). */
  burnAge: number;
  /** Raio da frente de queima a partir da origem, em metros (v10). */
  frontRadius: number;
  /** Formato/disposição reais da peça (v12). */
  shape: FireShape;
  /** Extensão da frente elipsoidal por eixo local, em metros. */
  frontExtent: FirePoint;
  /** Deslocamento do centro da frente: sobe e vai a sotavento. */
  frontDrift: FirePoint;
  /** Segundos desde que consumiu: cinza fumegando e assentando. */
  ashAge: number;
  /**
   * Nó espelho de sistema próprio (fogueira): queima é do sistema
   * dele; aqui ele só espalha/recebe fogo, sem consumir por esta via.
   */
  external?: boolean;
}

export interface FireNodeSpec {
  id: string;
  label: string;
  x: number;
  y: number;
  z: number;
  radius: number;
  material: FlammableMaterial;
  fuelSeconds: number;
  wetness?: number;
  waterContact?: boolean;
  external?: boolean;
  shape?: FireShape;
}

export function createFireNode(spec: FireNodeSpec): FireNode {
  return {
    id: spec.id,
    label: spec.label,
    x: spec.x,
    y: spec.y,
    z: spec.z,
    radius: Math.max(0.15, spec.radius),
    material: spec.material,
    fuelSeconds: Math.max(1, spec.fuelSeconds),
    remaining: Math.max(1, spec.fuelSeconds),
    wetness: clamp01(spec.wetness ?? 0),
    burning: false,
    intensity: 0,
    heat: 0,
    charred: 0,
    consumed: false,
    waterContact: spec.waterContact === true,
    external: spec.external === true,
    origin: null,
    burnAge: 0,
    frontRadius: 0,
    shape: normalizeFireShape(
      spec.shape, Math.max(0.15, spec.radius), spec.material,
    ),
    frontExtent: { x: 0, y: 0, z: 0 },
    frontDrift: { x: 0, y: 0, z: 0 },
    ashAge: 0,
  };
}

function clamp01(value: number): number {
  return Math.min(1, Math.max(0, Number.isFinite(value) ? value : 0));
}

/**
 * Formato real da peça combustível (Camada 6 · v12, regra do
 * Thiago): nada de animação fixa — a frente anda pelo formato
 * e pela disposição do material. `half` são as semi-dimensões
 * nos eixos locais da peça (vela fina e alta, convés largo e
 * deitado, mastro estreito e vertical, parede, telhado, casco
 * comprido), os eixos dizem como a peça está disposta no mundo,
 * `thickness` é a espessura do material, `exposure` quanto ar
 * ele recebe e `grain` o eixo do veio/fibra. Origem no canto,
 * no centro, embaixo ou em cima produz caminhos diferentes.
 */
export type FireAxis = 'x' | 'y' | 'z';

export interface FireShape {
  half: FirePoint;
  axisX: FirePoint;
  axisY: FirePoint;
  axisZ: FirePoint;
  thickness: number;
  exposure: number;
  grain: FireAxis;
}

export interface FireShapeSpec {
  half: FirePoint;
  /** Giro no plano (rad), convenção do jogo: eixo local Z = proa. */
  yaw?: number;
  /** Inclinação longitudinal/lateral da disposição (rad). */
  pitch?: number;
  roll?: number;
  thickness?: number;
  exposure?: number;
  grain?: FireAxis;
}

/** Caixa orientada: base dos formatos registrados pelo jogo. */
export function fireShapeBox(spec: FireShapeSpec): FireShape {
  const yaw = spec.yaw ?? 0;
  const pitch = spec.pitch ?? 0;
  const roll = spec.roll ?? 0;
  const cy = Math.cos(yaw); const sy = Math.sin(yaw);
  const cp = Math.cos(pitch); const sp = Math.sin(pitch);
  const cr = Math.cos(roll); const sr = Math.sin(roll);
  // Euler YXZ (mesma ordem dos grupos do jogo).
  const axisX = {
    x: cy * cr + sy * sp * sr,
    y: cp * sr,
    z: -sy * cr + cy * sp * sr,
  };
  const axisY = {
    x: -cy * sr + sy * sp * cr,
    y: cp * cr,
    z: sy * sr + cy * sp * cr,
  };
  const axisZ = { x: sy * cp, y: -sp, z: cy * cp };
  return {
    half: {
      x: Math.max(0.02, Math.abs(spec.half.x)),
      y: Math.max(0.02, Math.abs(spec.half.y)),
      z: Math.max(0.02, Math.abs(spec.half.z)),
    },
    axisX, axisY, axisZ,
    thickness: Math.max(0.015, spec.thickness ?? 0.16),
    exposure: clamp01(spec.exposure ?? 0.7),
    grain: spec.grain ?? 'z',
  };
}

function defaultFireShape(
  radius: number, material: FlammableMaterial,
): FireShape {
  return fireShapeBox({
    half: { x: radius, y: radius, z: radius },
    thickness: material === 'vela' ? 0.03
      : material === 'corda' ? 0.06 : 0.18,
    exposure: material === 'vela' ? 1 : 0.7,
    grain: material === 'vela' || material === 'corda' ? 'y' : 'z',
  });
}

function normalizeFireShape(
  shape: FireShape | undefined,
  radius: number,
  material: FlammableMaterial,
): FireShape {
  if (!shape) return defaultFireShape(radius, material);
  const unit = (v: FirePoint, fallback: FirePoint): FirePoint => {
    const len = Math.hypot(v.x, v.y, v.z);
    return len > 0.001 && Number.isFinite(len)
      ? { x: v.x / len, y: v.y / len, z: v.z / len } : fallback;
  };
  return {
    half: {
      x: Math.max(0.02, Math.abs(shape.half.x) || radius),
      y: Math.max(0.02, Math.abs(shape.half.y) || radius),
      z: Math.max(0.02, Math.abs(shape.half.z) || radius),
    },
    axisX: unit(shape.axisX, { x: 1, y: 0, z: 0 }),
    axisY: unit(shape.axisY, { x: 0, y: 1, z: 0 }),
    axisZ: unit(shape.axisZ, { x: 0, y: 0, z: 1 }),
    thickness: Math.max(0.015, shape.thickness || 0.16),
    exposure: clamp01(shape.exposure ?? 0.7),
    grain: shape.grain ?? 'z',
  };
}

const AXES: FireAxis[] = ['x', 'y', 'z'];

function shapeAxis(shape: FireShape, axis: FireAxis): FirePoint {
  return axis === 'x' ? shape.axisX : axis === 'y' ? shape.axisY : shape.axisZ;
}

/** Ponto do mundo em coordenadas locais da peça. */
export function fireWorldToLocal(node: FireNode, point: FirePoint): FirePoint {
  const dx = point.x - node.x;
  const dy = point.y - node.y;
  const dz = point.z - node.z;
  const dot = (axis: FirePoint): number =>
    dx * axis.x + dy * axis.y + dz * axis.z;
  return {
    x: dot(node.shape.axisX),
    y: dot(node.shape.axisY),
    z: dot(node.shape.axisZ),
  };
}

/** Ponto local da peça no mundo. */
export function fireLocalToWorld(node: FireNode, local: FirePoint): FirePoint {
  const { axisX, axisY, axisZ } = node.shape;
  return {
    x: node.x + local.x * axisX.x + local.y * axisY.x + local.z * axisZ.x,
    y: node.y + local.x * axisX.y + local.y * axisY.y + local.z * axisZ.y,
    z: node.z + local.x * axisX.z + local.y * axisY.z + local.z * axisZ.z,
  };
}

/** Semente estável da peça+origem: o caminho irregular repete no save. */
export function fireNodeSeed(node: FireNode): number {
  let hash = 2166136261;
  const text = `${node.id}|${node.material}|${
    node.origin
      ? `${node.origin.x.toFixed(2)},${node.origin.y.toFixed(2)},${node.origin.z.toFixed(2)}`
      : 'sem-origem'}`;
  for (let i = 0; i < text.length; i++) {
    hash ^= text.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return (hash >>> 0) / 4294967296;
}

/**
 * Irregularidade da frente (v13): a queima alastra quase
 * líquida, mas devagar e sem uniformidade — dedos de fogo
 * correm por veio, junta e mancha de combustível, enquanto
 * trechos densos/abafados seguram a borda. É função estável
 * da direção e da posição no material (não do relógio), então
 * ponto alcançado nunca "desalcança" e o caminho persiste.
 * Devolve ~0,72..1,34: maior = a frente chega antes ali.
 */
export function fireFrontIrregularity(
  node: FireNode, local: FirePoint,
): number {
  const seed = fireNodeSeed(node) * Math.PI * 2;
  const u = local.x / Math.max(0.03, node.shape.half.x);
  const v = local.y / Math.max(0.03, node.shape.half.y);
  const w = local.z / Math.max(0.03, node.shape.half.z);
  const grainCoord = node.shape.grain === 'x' ? u
    : node.shape.grain === 'y' ? v : w;
  const crossA = node.shape.grain === 'x' ? v : u;
  const crossB = node.shape.grain === 'z' ? v : w;
  const lobes = Math.sin(crossA * 4.7 + seed)
    * Math.cos(crossB * 3.9 - seed * 1.37)
    + Math.sin((u + w) * 3.1 + seed * 2.11) * 0.62
    + Math.cos((v - grainCoord) * 5.3 - seed * 0.73) * 0.48;
  const patches = Math.sin(u * 7.3 + seed * 3.7)
    * Math.sin(v * 6.1 - seed * 1.9)
    * Math.sin(w * 6.7 + seed * 2.9);
  const material = node.material === 'vela' ? 0.2
    : node.material === 'corda' ? 0.17 : 0.15;
  return Math.max(0.68, Math.min(1.38,
    1 + lobes * material + patches * 0.09,
  ));
}

/**
 * Concentração local de combustível/calor (v13): manchas do
 * material queimam mais alto e rápido, vãos e juntas mais
 * baixo — é daqui que a chama em ondas tira velocidades
 * diferentes conforme combustível e posição.
 */
export function fireFuelConcentration(
  node: FireNode, local: FirePoint,
): number {
  const seed = fireNodeSeed(node) * Math.PI * 2;
  const u = local.x / Math.max(0.03, node.shape.half.x);
  const v = local.y / Math.max(0.03, node.shape.half.y);
  const w = local.z / Math.max(0.03, node.shape.half.z);
  const patch = 0.5
    + Math.sin(u * 5.9 + seed * 2.3) * 0.22
    + Math.cos(v * 4.7 - seed * 1.4) * 0.16
    + Math.sin(w * 6.4 + seed * 3.1) * 0.18
    + Math.sin((u - w) * 9.2 - seed) * 0.08;
  const exposure = 0.72 + node.shape.exposure * 0.42;
  const thin = Math.max(0.72, Math.min(1.3,
    Math.sqrt(0.14 / node.shape.thickness),
  ));
  return Math.max(0.35, Math.min(1.45, patch * exposure * thin));
}

/**
 * Distância normalizada do ponto local à frente: <= 1 já foi
 * alcançado pelo fogo; perto de 1 é a borda viva da frente
 * (mais quente), perto de 0 é o miolo já queimando. A base é
 * elipsoidal pelo formato (v12), deformada pelos dedos
 * irregulares da queima líquida (v13) — nunca um círculo liso.
 */
export function fireFrontDistance(node: FireNode, local: FirePoint): number {
  if (!node.origin) return Infinity;
  const origin = fireWorldToLocal(node, node.origin);
  const dx = (local.x - origin.x - node.frontDrift.x)
    / Math.max(0.03, node.frontExtent.x);
  const dy = (local.y - origin.y - node.frontDrift.y)
    / Math.max(0.03, node.frontExtent.y);
  const dz = (local.z - origin.z - node.frontDrift.z)
    / Math.max(0.03, node.frontExtent.z);
  return Math.hypot(dx, dy, dz) / fireFrontIrregularity(node, local);
}

export interface FireFrontSample {
  point: FirePoint;
  local: FirePoint;
  /** Distância normalizada à frente (<= 1 alcançado). */
  distance: number;
  reached: boolean;
  /** Calor no ponto: pico na borda da frente, menor no miolo. */
  heat: number;
  /** Concentração de combustível/calor no ponto (v13). */
  concentration: number;
  /** Dedo irregular da frente no ponto (v13). */
  irregularity: number;
}

/**
 * Amostra um ponto REAL do material (u,v,w em -1..1 dentro do
 * formato) e diz se a frente já chegou nele — é daqui que
 * chama, brasa e fumaça nascem, acompanhando a frente.
 */
export function fireFrontSample(
  node: FireNode, u: number, v: number, w: number,
): FireFrontSample {
  const local = {
    x: Math.max(-1, Math.min(1, u)) * node.shape.half.x,
    y: Math.max(-1, Math.min(1, v)) * node.shape.half.y,
    z: Math.max(-1, Math.min(1, w)) * node.shape.half.z,
  };
  const distance = fireFrontDistance(node, local);
  const reached = distance <= 1;
  const concentration = fireFuelConcentration(node, local);
  const edge = reached
    ? (0.38 + 0.62 * Math.exp(-Math.pow((distance - 0.86) / 0.3, 2)))
      * (0.62 + concentration * 0.48)
    : 0;
  return {
    point: fireLocalToWorld(node, local),
    local, distance, reached,
    heat: Math.max(0, Math.min(1.35, edge)),
    concentration,
    irregularity: fireFrontIrregularity(node, local),
  };
}

/** Amostras do volume do formato para a cobertura da frente. */
const COVERAGE_STEPS = [-0.82, -0.41, 0, 0.41, 0.82];

/** Umidade a partir da qual a madeira não pega mais. */
export const WET_IGNITION_LIMIT = 0.55;
/** Chuva a partir da qual o incêndio começa a perder para a água. */
export const RAIN_DOUSE_START = 0.35;
/** Chuva forte: apaga incêndio, tocha e fogueira fraca. */
export const RAIN_STRONG = 0.68;

interface MaterialSpec {
  /** Facilidade de pegar (vela/corda pegam antes de tábua grossa). */
  igniteEase: number;
  /** Força máxima da chama. */
  maxIntensity: number;
  /** Quanto a chuva molha (vela encharca rápido). */
  soakRate: number;
  /** Velocidade da frente de queima sobre a peça (m/s, v10). */
  spreadSpeed: number;
}

export const FIRE_MATERIALS: Record<FlammableMaterial, MaterialSpec> = {
  'madeira-seca': { igniteEase: 1, maxIntensity: 1, soakRate: 1, spreadSpeed: 0.34 },
  vela: { igniteEase: 1.9, maxIntensity: 1.15, soakRate: 1.7, spreadSpeed: 0.72 },
  corda: { igniteEase: 1.5, maxIntensity: 0.8, soakRate: 1.4, spreadSpeed: 0.55 },
  // Galho verde: seiva e folha — não pega, nem com tocha encostada.
  'galho-verde': { igniteEase: 0, maxIntensity: 0, soakRate: 0.6, spreadSpeed: 0 },
};

export type IgniteRefusal = 'verde' | 'molhada' | 'agua' | 'consumida' | 'acesa';

export function igniteRefusal(node: FireNode): IgniteRefusal | null {
  if (node.consumed || node.remaining <= 0) return 'consumida';
  if (node.burning) return 'acesa';
  if (node.material === 'galho-verde') return 'verde';
  if (node.waterContact) return 'agua';
  if (node.wetness >= WET_IGNITION_LIMIT) return 'molhada';
  return null;
}

export function canIgnite(node: FireNode): boolean {
  return igniteRefusal(node) === null;
}

/**
 * Ponto de contato preso ao FORMATO da peça: a tocha encosta
 * numa borda/canto dela e é ali que a chama nasce — nunca no
 * centro por teleporte, nunca fora do material.
 */
export function clampFireOrigin(node: FireNode, point?: FirePoint): FirePoint {
  if (!point || !Number.isFinite(point.x + point.y + point.z)) {
    return { x: node.x, y: node.y, z: node.z };
  }
  const local = fireWorldToLocal(node, point);
  const clamped = {
    x: Math.max(-node.shape.half.x * 0.98,
      Math.min(node.shape.half.x * 0.98, local.x)),
    y: Math.max(-node.shape.half.y * 0.98,
      Math.min(node.shape.half.y * 0.98, local.y)),
    z: Math.max(-node.shape.half.z * 0.98,
      Math.min(node.shape.half.z * 0.98, local.z)),
  };
  return fireLocalToWorld(node, clamped);
}

/** Distância da origem até o canto mais distante do formato. */
export function fireFrontMax(node: FireNode): number {
  if (!node.origin) {
    return Math.hypot(
      node.shape.half.x, node.shape.half.y, node.shape.half.z,
    );
  }
  const o = fireWorldToLocal(node, node.origin);
  return Math.hypot(
    node.shape.half.x + Math.abs(o.x),
    node.shape.half.y + Math.abs(o.y),
    node.shape.half.z + Math.abs(o.z),
  );
}

/**
 * Fração do formato já tomada pela frente elipsoidal (0..1),
 * amostrada no volume real da peça: origem no canto cobre
 * devagar e por um caminho; no centro, rápido e para todos os
 * lados; peça comprida/fina cobre ao longo dela. É cobertura
 * do material, não animação com tempo fixo.
 */
export function fireCoverage(node: FireNode): number {
  if (node.consumed) return 1;
  if (!node.origin) return 0;
  if (node.frontExtent.x <= 0 && node.frontExtent.y <= 0
    && node.frontExtent.z <= 0) return 0;
  let reached = 0;
  let total = 0;
  for (const u of COVERAGE_STEPS) {
    for (const v of COVERAGE_STEPS) {
      for (const w of COVERAGE_STEPS) {
        total++;
        const sample = fireFrontSample(node, u, v, w);
        if (sample.reached) reached++;
      }
    }
  }
  return reached / total;
}

export interface FireCollapseState {
  /** Enfraquecimento estrutural 0..1 (0 íntegra, 1 desmoronando). */
  weakening: number;
  /** Quanto a construção já cedeu para baixo (m). */
  sag: number;
  /** Inclinação para o lado queimado (rad, eixos locais). */
  tiltX: number;
  tiltZ: number;
  /** Madeiras que já perderam apoio e devem despencar. */
  debrisDue: number;
  /** Limiares variados de cada madeira (determinísticos). */
  debrisThresholds: number[];
}

/**
 * Desmoronamento da construção queimando (v13), mesma regra
 * para casa, item construído, aparato e cabana: a frente
 * alastra do ponto de contato, o carvão come a seção das
 * peças e a estrutura cede para o lado onde o fogo começou.
 * Origem embaixo, perto de apoio, enfraquece antes; origem no
 * telhado queima muito antes de derrubar a base. Madeiras
 * despencam em limiares variados, nunca todas de uma vez.
 */
export function fireCollapseState(node: FireNode): FireCollapseState {
  const seed = fireNodeSeed(node);
  const thresholds = Array.from({ length: 7 }, (_, i) => {
    const frac = (n: number): number => n - Math.floor(n);
    return 0.34 + i * 0.085 + frac(seed * 17.3 + i * 0.618) * 0.055;
  }).sort((a, b) => a - b);
  if (!node.origin || (node.charred <= 0.01 && !node.consumed)) {
    return {
      weakening: 0, sag: 0, tiltX: 0, tiltZ: 0,
      debrisDue: 0, debrisThresholds: thresholds,
    };
  }
  const coverage = fireCoverage(node);
  const originLocal = fireWorldToLocal(node, node.origin);
  const originHeight = Math.max(-1, Math.min(1,
    originLocal.y / Math.max(0.03, node.shape.half.y),
  ));
  // Fogo na base ataca apoio; no topo, primeiro o telhado.
  const supportAttack = 1.18 - (originHeight + 1) * 0.24;
  const sectionLoss = Math.max(0.55, Math.min(1.35,
    Math.sqrt(0.18 / node.shape.thickness),
  ));
  const weakening = node.consumed ? 1 : Math.max(0, Math.min(1,
    (coverage * 0.58 + node.charred * 0.72)
      * supportAttack * sectionLoss,
  ));
  const height = Math.max(0.35, node.shape.half.y * 2);
  const sag = Math.pow(weakening, 1.65) * Math.min(1.15, height * 0.34);
  const sideX = Math.max(-1, Math.min(1,
    originLocal.x / Math.max(0.03, node.shape.half.x),
  ));
  const sideZ = Math.max(-1, Math.min(1,
    originLocal.z / Math.max(0.03, node.shape.half.z),
  ));
  const tilt = Math.pow(weakening, 1.8) * 0.24;
  return {
    weakening,
    sag,
    // Cede para o lado/ponta onde a seção queimou.
    tiltX: sideZ * tilt,
    tiltZ: -sideX * tilt,
    debrisDue: thresholds.filter((limit) => weakening >= limit).length,
    debrisThresholds: thresholds,
  };
}

/**
 * Encosta a tocha: pega pequeno no ponto encostado, se estiver
 * seca e fora da água. Reacender peça já carbonizada retoma a
 * frente de onde o carvão já tinha chegado no formato, sem
 * voltar ao zero nem pular para a peça inteira.
 */
export function igniteNode(
  node: FireNode, point?: FirePoint,
): IgniteRefusal | null {
  const refusal = igniteRefusal(node);
  if (refusal) return refusal;
  node.origin = clampFireOrigin(node, point);
  node.burning = true;
  node.burnAge = 0;
  node.ashAge = 0;
  const start = Math.max(0.07, Math.min(0.16, node.radius * 0.1));
  const resumed = node.charred > 0.02
    ? Math.min(0.92, Math.pow(node.charred, 0.62)) : 0;
  for (const axis of AXES) {
    node.frontExtent[axis] = Math.max(
      start,
      (node.shape.half[axis] + Math.abs(
        fireWorldToLocal(node, node.origin)[axis],
      )) * resumed,
    );
  }
  node.frontDrift = { x: 0, y: 0, z: 0 };
  node.frontRadius = Math.max(
    node.frontExtent.x, node.frontExtent.y, node.frontExtent.z,
  );
  node.intensity = Math.max(0.07, 0.1 + fireCoverage(node) * 0.35);
  node.heat = 0;
  return null;
}

export type FireEventKind =
  | 'pegou'
  | 'espalhou'
  | 'apagou-chuva'
  | 'apagou-agua'
  | 'consumiu';

export interface FireEvent {
  kind: FireEventKind;
  nodeId: string;
  label: string;
  x: number;
  y: number;
  z: number;
  /** De onde o fogo veio (só 'espalhou'). */
  fromId?: string;
}

export interface FireEnvironment {
  /** Chuva local 0..1 no nó (cortina da nuvem sobre ele). */
  rainAt: (node: FireNode) => number;
  /** Vento do mundo: direção para onde sopra + força 0..1. */
  wind?: { x: number; z: number; strength: number };
}

/**
 * Umidade: chuva molha conforme a força e o material; contato com
 * a água encharca rápido; sem chuva nem contato, seca com o tempo
 * — é esse tempo que a madeira molhada precisa antes de pegar.
 */
export function advanceWetness(
  node: FireNode, dt: number, rain: number,
): void {
  if (dt <= 0 || node.consumed) return;
  const spec = FIRE_MATERIALS[node.material];
  if (node.waterContact) {
    // Encostando na água: encharca em segundos e não seca.
    node.wetness = clamp01(node.wetness + dt * 0.45);
    return;
  }
  if (rain > 0.03) {
    // Chuva forte encharca em ~20 s; garoa só umedece devagar.
    node.wetness = clamp01(
      node.wetness + dt * rain * rain * 0.055 * spec.soakRate,
    );
    return;
  }
  // Secagem: encharcada (1) volta a pegar (< 0,55) em ~1 min e
  // seca de vez em ~2 min sem contato com água nem chuva.
  node.wetness = clamp01(node.wetness - dt * 0.0085);
}

/**
 * Chuva apagando conforme a força: garoa só enfraquece a chama;
 * chuva média segura o fogo sem deixar crescer; chuva forte
 * derruba a intensidade até apagar, chiando. Devolve true se
 * apagou neste avanço.
 */
export function rainDousing(
  node: FireNode, dt: number, rain: number,
): boolean {
  if (!node.burning || dt <= 0) return false;
  if (rain <= RAIN_DOUSE_START) return false;
  const strength = (rain - RAIN_DOUSE_START) / (1 - RAIN_DOUSE_START);
  node.intensity -= dt * strength * strength * 0.55;
  if (rain >= RAIN_STRONG && node.intensity <= 0.12) {
    node.burning = false;
    node.intensity = 0;
    node.burnAge = 0;
    node.heat = 0;
    node.wetness = Math.max(node.wetness, 0.85);
    return true;
  }
  node.intensity = Math.max(0.08, node.intensity);
  return false;
}

/** Distância em que um nó queimando esquenta o vizinho. */
export function spreadReach(a: FireNode, b: FireNode): number {
  return a.radius + b.radius + 1.7;
}

/**
 * Avança o incêndio inteiro: umidade/secagem, queima e consumo,
 * chuva apagando, água apagando o que encosta nela e propagação
 * para a madeira seca vizinha (calor acumula; molhada/verde/na
 * água nunca pega, nem por propagação). Eventos saem para som,
 * popup e consequência no mundo.
 */
export function advanceFire(
  nodes: FireNode[], dt: number, env: FireEnvironment,
): FireEvent[] {
  const events: FireEvent[] = [];
  if (dt <= 0) return events;
  const burning = nodes.filter((node) => node.burning && !node.consumed);

  for (const node of nodes) {
    if (node.consumed) {
      node.ashAge += dt;
      continue;
    }
    const rain = clamp01(env.rainAt(node));
    advanceWetness(node, dt, rain);

    if (!node.burning) {
      // Calor de vizinho esfria quando ninguém esquenta mais.
      if (node.heat > 0) node.heat = Math.max(0, node.heat - dt * 0.05);
      continue;
    }

    // Água encostando apaga na hora, chiando — vale para a parte
    // do casco/ponte que desceu até a linha d'água queimando.
    if (node.waterContact) {
      node.burning = false;
      node.intensity = 0;
      node.burnAge = 0;
      node.heat = 0;
      node.wetness = 1;
      events.push(eventOf('apagou-agua', node));
      continue;
    }
    if (rainDousing(node, dt, rain)) {
      events.push(eventOf('apagou-chuva', node));
      continue;
    }

    const spec = FIRE_MATERIALS[node.material];
    node.burnAge += dt;
    if (!node.origin) node.origin = { x: node.x, y: node.y, z: node.z };
    // Frente física do formato (v12): velocidade por eixo local
    // conforme material, espessura, exposição, veio e disposição.
    // Tecido fino exposto corre; tábua grossa/abafada anda
    // devagar; ao longo do veio alastra antes de atravessar;
    // eixo vertical sobe (chama lambe para cima) e o centro da
    // frente deriva para cima e a sotavento — descer é o
    // caminho lento. Umidade e chuva seguram tudo.
    const wetDrag = 1 - node.wetness * 0.55;
    const rainDrag = rain > RAIN_DOUSE_START ? 0.45 : 1;
    const kindling = Math.min(1, 0.35 + node.burnAge / 2.5);
    const thicknessFactor = Math.max(0.42, Math.min(2.25,
      Math.sqrt(0.15 / node.shape.thickness),
    ));
    const exposureFactor = 0.55 + node.shape.exposure * 0.8;
    // Alastramento quase líquido, mas lento (v13): a frente
    // não corre uniforme — respira em ondas conforme o calor
    // concentra, e cada eixo lê a mancha de combustível que
    // está atravessando agora.
    const coverageBefore = fireCoverage(node);
    const heatConcentration = 0.72
      + coverageBefore * 0.42 + node.intensity * 0.24;
    const liquidPulse = 0.86
      + Math.sin(node.burnAge * 0.9 + fireNodeSeed(node) * 9.4) * 0.1
      + Math.sin(node.burnAge * 0.37 - fireNodeSeed(node) * 5.1) * 0.07;
    const baseSpeed = spec.spreadSpeed * thicknessFactor * exposureFactor
      * wetDrag * rainDrag * kindling
      * (0.55 + node.intensity * 0.65)
      * heatConcentration * liquidPulse * 0.92;
    const originLocal = fireWorldToLocal(node, node.origin);
    const wind = env.wind;
    const windStrength = wind ? clamp01(wind.strength) : 0;
    for (const [axisIndex, axis] of AXES.entries()) {
      const direction = shapeAxis(node.shape, axis);
      const grainFactor = axis === node.shape.grain ? 1.38 : 0.74;
      const verticalFactor = 1 + Math.abs(direction.y) * 0.5;
      const windAlong = wind
        ? Math.abs(direction.x * wind.x + direction.z * wind.z)
          * windStrength * 0.35 : 0;
      const edgeLocal = {
        x: originLocal.x + node.frontDrift.x,
        y: originLocal.y + node.frontDrift.y,
        z: originLocal.z + node.frontDrift.z,
      };
      edgeLocal[axis] += Math.sign(originLocal[axis] || 1)
        * node.frontExtent[axis] * 0.72;
      const localFuel = 0.68
        + fireFuelConcentration(node, edgeLocal) * 0.42;
      const axisWave = 0.88 + Math.sin(
        node.burnAge * (0.65 + axisIndex * 0.23)
          + fireNodeSeed(node) * (7 + axisIndex * 3.1),
      ) * 0.14;
      const speed = baseSpeed * grainFactor * verticalFactor
        * (1 + windAlong) * localFuel * axisWave;
      const cap = node.shape.half[axis] + Math.abs(originLocal[axis]) + 0.25;
      node.frontExtent[axis] = Math.min(
        cap, node.frontExtent[axis] + dt * speed,
      );
      // Deriva do centro: para cima no eixo mais vertical e a
      // sotavento nos eixos horizontais.
      node.frontDrift[axis] += dt * speed * direction.y * 0.3;
      if (wind) {
        node.frontDrift[axis] += dt * baseSpeed * windStrength * 0.4
          * (direction.x * wind.x + direction.z * wind.z);
      }
      const driftCap = node.frontExtent[axis] * 0.55;
      node.frontDrift[axis] = Math.max(
        -driftCap, Math.min(driftCap, node.frontDrift[axis]),
      );
    }
    node.frontRadius = Math.max(
      node.frontExtent.x, node.frontExtent.y, node.frontExtent.z,
    );
    const coverage = fireCoverage(node);
    // Chama cresce com o formato tomado, exposição e finura:
    // vela exposta levanta chama alta; casco grosso/abafado
    // queima rente e pesado. Úmida queima mais fraca.
    const target = spec.maxIntensity * wetDrag
      * (0.14 + coverage * 0.86)
      * (0.72 + node.shape.exposure * 0.45)
      * Math.max(0.7, Math.min(1.25, thicknessFactor))
      * (rain > RAIN_DOUSE_START ? 0.55 : 1);
    node.intensity += Math.sign(target - node.intensity)
      * Math.min(Math.abs(target - node.intensity), dt * 0.3);
    node.intensity = Math.max(0.05, node.intensity);
    // Queimando, a própria madeira seca por dentro.
    node.wetness = clamp01(node.wetness - dt * 0.03);

    if (!node.external) {
      // Consumo acompanha a frente e a espessura: linguinha no
      // canto não devora a casa; formato tomado consome, fino
      // antes do grosso.
      const consumeFactor = Math.max(0.5, Math.min(1.9,
        Math.sqrt(0.16 / node.shape.thickness),
      )) * (0.72 + node.shape.exposure * 0.45);
      node.remaining -= dt * (0.16 + coverage * 1.08)
        * (0.55 + node.intensity * 0.75) * wetDrag * consumeFactor;
      node.charred = clamp01(1 - node.remaining / node.fuelSeconds);
      if (node.remaining <= 0) {
        node.remaining = 0;
        node.burning = false;
        node.intensity = 0;
        node.burnAge = 0;
        node.ashAge = 0;
        for (const axis of AXES) {
          node.frontExtent[axis] = node.shape.half[axis]
            + Math.abs(originLocal[axis]) + 0.25;
        }
        node.frontRadius = fireFrontMax(node);
        node.consumed = true;
        node.charred = 1;
        events.push(eventOf('consumiu', node));
      }
    }
  }

  // Propagação pelo formato (v12): o vizinho só esquenta
  // quando a FRENTE elipsoidal da peça em chamas chega perto
  // do formato dele — fogo no canto oposto da casa não acende
  // a banca do outro lado. Calor sobe (vizinho acima pega
  // antes do de baixo), vento leva calor a sotavento e peça
  // fina/exposta pega antes da grossa/abafada. Ao pegar, nasce
  // no ponto do formato vizinho voltado para a frente.
  for (const source of burning) {
    if (!source.burning || source.consumed) continue;
    const origin = source.origin ?? source;
    for (const target of nodes) {
      if (target === source || target.burning || target.consumed) continue;
      if (!canIgnite(target)) continue;
      const dx = target.x - origin.x;
      const dy = target.y - origin.y;
      const dz = target.z - origin.z;
      const dist = Math.hypot(dx, dy, dz);
      if (dist > spreadReach(source, target) + source.frontRadius) continue;
      const dir = dist > 0.001
        ? { x: dx / dist, y: dy / dist, z: dz / dist }
        : { x: 0, y: 1, z: 0 };
      // Alcance da frente elipsoidal na direção do vizinho.
      const localDir = {
        x: dir.x * source.shape.axisX.x + dir.y * source.shape.axisX.y
          + dir.z * source.shape.axisX.z,
        y: dir.x * source.shape.axisY.x + dir.y * source.shape.axisY.y
          + dir.z * source.shape.axisY.z,
        z: dir.x * source.shape.axisZ.x + dir.y * source.shape.axisZ.y
          + dir.z * source.shape.axisZ.z,
      };
      const frontReach = Math.hypot(
        source.frontExtent.x * localDir.x,
        source.frontExtent.y * localDir.y,
        source.frontExtent.z * localDir.z,
      ) + source.frontDrift.x * localDir.x
        + source.frontDrift.y * localDir.y
        + source.frontDrift.z * localDir.z;
      // Meia-extensão do formato vizinho na direção da fonte.
      const targetLocalDir = {
        x: dir.x * target.shape.axisX.x + dir.y * target.shape.axisX.y
          + dir.z * target.shape.axisX.z,
        y: dir.x * target.shape.axisY.x + dir.y * target.shape.axisY.y
          + dir.z * target.shape.axisY.z,
        z: dir.x * target.shape.axisZ.x + dir.y * target.shape.axisZ.y
          + dir.z * target.shape.axisZ.z,
      };
      const targetReach = Math.abs(target.shape.half.x * targetLocalDir.x)
        + Math.abs(target.shape.half.y * targetLocalDir.y)
        + Math.abs(target.shape.half.z * targetLocalDir.z);
      const gap = dist - frontReach - targetReach;
      // Folga de calor radiante além da frente, curta de propósito.
      if (gap > 0.95) continue;
      const closeness = Math.max(0, 1 - Math.max(0, gap) / 0.95);
      const spec = FIRE_MATERIALS[target.material];
      const riseFactor = 1 + Math.max(-0.45, Math.min(0.55, dir.y * 0.65));
      const wind = env.wind;
      const windFactor = wind
        ? 1 + clamp01(wind.strength) * 0.9
          * Math.max(-0.7, dir.x * wind.x + dir.z * wind.z)
        : 1;
      const targetFactor = Math.max(0.45, Math.min(2.1,
        Math.sqrt(0.15 / target.shape.thickness),
      )) * (0.6 + target.shape.exposure * 0.65);
      target.heat += dt * source.intensity * spec.igniteEase
        * (0.16 + closeness * 1.7)
        * (1 - target.wetness * 0.8)
        * riseFactor * windFactor * targetFactor;
      if (target.heat >= 3.2) {
        target.heat = 0;
        // Contato na superfície do formato vizinho, do lado da
        // frente que chegou — não no centro da peça.
        const toward = {
          x: -targetLocalDir.x, y: -targetLocalDir.y, z: -targetLocalDir.z,
        };
        let scale = Infinity;
        for (const axis of AXES) {
          if (Math.abs(toward[axis]) > 0.001) {
            scale = Math.min(
              scale, (target.shape.half[axis] * 0.94) / Math.abs(toward[axis]),
            );
          }
        }
        if (!Number.isFinite(scale)) scale = 0;
        const contact = fireLocalToWorld(target, {
          x: toward.x * scale, y: toward.y * scale, z: toward.z * scale,
        });
        if (igniteNode(target, contact) === null) {
          events.push({ ...eventOf('espalhou', target), fromId: source.id });
        }
      }
    }
  }
  return events;
}

function eventOf(kind: FireEventKind, node: FireNode): FireEvent {
  return {
    kind, nodeId: node.id, label: node.label,
    x: node.x, y: node.y, z: node.z,
  };
}

/** Estado salvo de um nó (só o que difere do recém-registrado). */
export interface SavedFireNode {
  remaining: number;
  wetness: number;
  burning: boolean;
  charred: number;
  consumed: boolean;
  /** Origem/frente (v10) e retrato p/ cinza de peça que sumiu. */
  origin?: FirePoint | null;
  frontRadius?: number;
  /** Frente elipsoidal e deriva (v12). */
  frontExtent?: FirePoint;
  frontDrift?: FirePoint;
  burnAge?: number;
  ashAge?: number;
  label?: string;
  x?: number;
  y?: number;
  z?: number;
  radius?: number;
  material?: FlammableMaterial;
  fuelSeconds?: number;
}

export function saveFireNode(node: FireNode): SavedFireNode {
  return {
    remaining: node.remaining,
    wetness: node.wetness,
    burning: node.burning,
    charred: node.charred,
    consumed: node.consumed,
    origin: node.origin ? { ...node.origin } : null,
    frontRadius: node.frontRadius,
    frontExtent: { ...node.frontExtent },
    frontDrift: { ...node.frontDrift },
    burnAge: node.burnAge,
    ashAge: node.ashAge,
    label: node.label,
    x: node.x, y: node.y, z: node.z,
    radius: node.radius,
    material: node.material,
    fuelSeconds: node.fuelSeconds,
  };
}

export function restoreFireNode(
  node: FireNode, saved: Partial<SavedFireNode> | undefined,
): void {
  if (!saved || typeof saved !== 'object') return;
  if (typeof saved.remaining === 'number' && Number.isFinite(saved.remaining)) {
    node.remaining = Math.min(node.fuelSeconds, Math.max(0, saved.remaining));
  }
  node.wetness = clamp01(saved.wetness ?? node.wetness);
  node.charred = clamp01(saved.charred ?? node.charred);
  node.consumed = saved.consumed === true || node.remaining <= 0;
  node.origin = saved.origin
    && Number.isFinite(saved.origin.x + saved.origin.y + saved.origin.z)
    ? clampFireOrigin(node, saved.origin) : null;
  node.frontRadius = typeof saved.frontRadius === 'number'
    && Number.isFinite(saved.frontRadius)
    ? Math.min(fireFrontMax(node), Math.max(0, saved.frontRadius)) : 0;
  const savedExtent = saved.frontExtent;
  if (savedExtent
    && Number.isFinite(savedExtent.x + savedExtent.y + savedExtent.z)) {
    node.frontExtent = {
      x: Math.max(0, savedExtent.x),
      y: Math.max(0, savedExtent.y),
      z: Math.max(0, savedExtent.z),
    };
  } else if (node.frontRadius > 0) {
    // Save antigo só com raio: frente redonda equivalente.
    node.frontExtent = {
      x: node.frontRadius, y: node.frontRadius, z: node.frontRadius,
    };
  }
  const savedDrift = saved.frontDrift;
  node.frontDrift = savedDrift
    && Number.isFinite(savedDrift.x + savedDrift.y + savedDrift.z)
    ? { ...savedDrift } : { x: 0, y: 0, z: 0 };
  node.burnAge = typeof saved.burnAge === 'number'
    && Number.isFinite(saved.burnAge) ? Math.max(0, saved.burnAge) : 0;
  node.ashAge = typeof saved.ashAge === 'number'
    && Number.isFinite(saved.ashAge) ? Math.max(0, saved.ashAge) : 0;
  node.burning = !node.consumed && saved.burning === true
    && canIgnite({ ...node, burning: false });
  if (node.burning && !node.origin) {
    node.origin = { x: node.x, y: node.y, z: node.z };
    node.frontRadius = Math.max(node.frontRadius, node.radius * 0.5);
    for (const axis of AXES) {
      node.frontExtent[axis] = Math.max(
        node.frontExtent[axis], node.shape.half[axis] * 0.5,
      );
    }
  }
  node.intensity = node.burning
    ? Math.max(0.08, 0.16 + fireCoverage(node) * 0.7) : 0;
  if (node.consumed) {
    node.burning = false;
    node.intensity = 0;
    node.charred = 1;
  }
}

export function normalizeSavedFire(
  raw: unknown,
): Record<string, SavedFireNode> {
  const out: Record<string, SavedFireNode> = {};
  if (!raw || typeof raw !== 'object') return out;
  for (const [id, value] of Object.entries(raw as Record<string, unknown>)) {
    if (!value || typeof value !== 'object') continue;
    const v = value as Partial<SavedFireNode>;
    if (typeof v.remaining !== 'number' || !Number.isFinite(v.remaining)) continue;
    out[id] = {
      remaining: Math.max(0, v.remaining),
      wetness: clamp01(v.wetness ?? 0),
      burning: v.burning === true,
      charred: clamp01(v.charred ?? 0),
      consumed: v.consumed === true,
      origin: v.origin
        && Number.isFinite(v.origin.x + v.origin.y + v.origin.z)
        ? { x: v.origin.x, y: v.origin.y, z: v.origin.z } : null,
      frontRadius: typeof v.frontRadius === 'number'
        && Number.isFinite(v.frontRadius) ? Math.max(0, v.frontRadius) : 0,
      frontExtent: v.frontExtent
        && Number.isFinite(v.frontExtent.x + v.frontExtent.y + v.frontExtent.z)
        ? {
          x: Math.max(0, v.frontExtent.x),
          y: Math.max(0, v.frontExtent.y),
          z: Math.max(0, v.frontExtent.z),
        } : undefined,
      frontDrift: v.frontDrift
        && Number.isFinite(v.frontDrift.x + v.frontDrift.y + v.frontDrift.z)
        ? { ...v.frontDrift } : undefined,
      burnAge: typeof v.burnAge === 'number' && Number.isFinite(v.burnAge)
        ? Math.max(0, v.burnAge) : 0,
      ashAge: typeof v.ashAge === 'number' && Number.isFinite(v.ashAge)
        ? Math.max(0, v.ashAge) : 0,
      label: typeof v.label === 'string' ? v.label : undefined,
      x: typeof v.x === 'number' && Number.isFinite(v.x) ? v.x : undefined,
      y: typeof v.y === 'number' && Number.isFinite(v.y) ? v.y : undefined,
      z: typeof v.z === 'number' && Number.isFinite(v.z) ? v.z : undefined,
      radius: typeof v.radius === 'number' && Number.isFinite(v.radius)
        ? Math.max(0.15, v.radius) : undefined,
      material: v.material && v.material in FIRE_MATERIALS
        ? v.material : undefined,
      fuelSeconds: typeof v.fuelSeconds === 'number'
        && Number.isFinite(v.fuelSeconds) ? Math.max(1, v.fuelSeconds) : undefined,
    };
  }
  return out;
}
