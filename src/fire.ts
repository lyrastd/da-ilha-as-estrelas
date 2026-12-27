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
 * propagação leem a frente, não o nó inteiro de uma vez. O jogo
 * (resources.ts) registra os nós das entidades reais, alimenta
 * chuva/contato com a água por nó e aplica as consequências
 * (consumir componente, desabar, virar cinza) pelos eventos daqui.
 */

export type FlammableMaterial =
  | 'madeira-seca'
  | 'vela'
  | 'corda'
  | 'galho-verde';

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
}

export interface FirePoint { x: number; y: number; z: number }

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
    ashAge: 0,
  };
}

function clamp01(value: number): number {
  return Math.min(1, Math.max(0, Number.isFinite(value) ? value : 0));
}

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
 * Ponto de contato preso à pegada do nó: a tocha encosta numa
 * borda/canto da peça e é ali que a chama nasce — nunca no
 * centro por teleporte, nunca fora da peça.
 */
export function clampFireOrigin(node: FireNode, point?: FirePoint): FirePoint {
  if (!point || !Number.isFinite(point.x + point.y + point.z)) {
    return { x: node.x, y: node.y, z: node.z };
  }
  const dx = point.x - node.x;
  const dy = point.y - node.y;
  const dz = point.z - node.z;
  const dist = Math.hypot(dx, dy, dz);
  const max = node.radius * 0.96;
  if (dist <= max || dist < 0.0001) return { ...point };
  const k = max / dist;
  return { x: node.x + dx * k, y: node.y + dy * k, z: node.z + dz * k };
}

/** Distância da origem até a borda mais distante da peça. */
export function fireFrontMax(node: FireNode): number {
  if (!node.origin) return node.radius;
  return node.radius + Math.hypot(
    node.origin.x - node.x, node.origin.y - node.y, node.origin.z - node.z,
  );
}

/**
 * Fração da peça já tomada pela frente (0..1). Área, não raio:
 * frente a meio caminho já cobre boa parte, mas o nascimento
 * continua pequeno e legível no ponto encostado.
 */
export function fireCoverage(node: FireNode): number {
  if (node.consumed) return 1;
  if (!node.origin || node.frontRadius <= 0) return 0;
  const linear = Math.min(1, node.frontRadius / Math.max(0.2, fireFrontMax(node)));
  return Math.min(1, Math.pow(linear, 1.35) * 1.12);
}

/**
 * Encosta a tocha: pega pequeno no ponto encostado, se estiver
 * seca e fora da água. Reacender peça já carbonizada retoma a
 * frente de onde o carvão já tinha chegado, sem voltar ao zero
 * nem pular para a peça inteira.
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
  const resumed = node.charred > 0.02
    ? fireFrontMax(node) * Math.pow(node.charred / 1.12, 1 / 1.35) * 0.85
    : 0;
  node.frontRadius = Math.max(0.1, Math.min(0.22, node.radius * 0.14), resumed);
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
    // Frente alastrando a partir do ponto encostado: tecido
    // corre, tábua grossa anda devagar, umidade e chuva seguram.
    // Os primeiros instantes são só a linguinha no contato.
    const wetDrag = 1 - node.wetness * 0.55;
    const rainDrag = rain > RAIN_DOUSE_START ? 0.45 : 1;
    const kindling = Math.min(1, 0.35 + node.burnAge / 2.5);
    node.frontRadius = Math.min(
      fireFrontMax(node),
      node.frontRadius + dt * spec.spreadSpeed * wetDrag * rainDrag * kindling
        * (0.55 + node.intensity * 0.65),
    );
    const coverage = fireCoverage(node);
    // Chama cresce com a área tomada até o teto do material;
    // madeira úmida (abaixo do limite) queima mais fraca.
    const target = spec.maxIntensity * wetDrag
      * (0.16 + coverage * 0.84)
      * (rain > RAIN_DOUSE_START ? 0.55 : 1);
    node.intensity += Math.sign(target - node.intensity)
      * Math.min(Math.abs(target - node.intensity), dt * 0.3);
    node.intensity = Math.max(0.05, node.intensity);
    // Queimando, a própria madeira seca por dentro.
    node.wetness = clamp01(node.wetness - dt * 0.03);

    if (!node.external) {
      // Consumo acompanha a frente: linguinha no canto não
      // devora a casa inteira; peça tomada consome de verdade.
      node.remaining -= dt * (0.18 + coverage * 1.05)
        * (0.55 + node.intensity * 0.75) * wetDrag;
      node.charred = clamp01(1 - node.remaining / node.fuelSeconds);
      if (node.remaining <= 0) {
        node.remaining = 0;
        node.burning = false;
        node.intensity = 0;
        node.burnAge = 0;
        node.ashAge = 0;
        node.frontRadius = fireFrontMax(node);
        node.consumed = true;
        node.charred = 1;
        events.push(eventOf('consumiu', node));
      }
    }
  }

  // Propagação (v10): o vizinho só esquenta quando a FRENTE da
  // peça em chamas chega perto dele — fogo no canto oposto da
  // casa não acende a banca do outro lado por teleporte. Ao
  // pegar, nasce no ponto do vizinho voltado para a frente que
  // chegou, pequeno, e alastra dali.
  for (const source of burning) {
    if (!source.burning || source.consumed) continue;
    const origin = source.origin ?? source;
    for (const target of nodes) {
      if (target === source || target.burning || target.consumed) continue;
      if (!canIgnite(target)) continue;
      const dist = Math.hypot(
        target.x - source.x, target.y - source.y, target.z - source.z,
      );
      if (dist > spreadReach(source, target)) continue;
      const frontDist = Math.hypot(
        target.x - origin.x, target.y - origin.y, target.z - origin.z,
      );
      // Folga de calor radiante além da frente, curta de propósito.
      const heatReach = source.frontRadius + target.radius + 0.85;
      if (frontDist > heatReach) continue;
      const closeness = Math.max(0, 1 - frontDist / heatReach);
      const spec = FIRE_MATERIALS[target.material];
      target.heat += dt * source.intensity * spec.igniteEase
        * (0.18 + closeness * 1.65)
        * (1 - target.wetness * 0.8);
      // ~4–10 s de calor forte para a madeira vizinha pegar.
      if (target.heat >= 3.2) {
        target.heat = 0;
        // Ponto de contato: borda do vizinho virada para a frente.
        const dx = origin.x - target.x;
        const dy = origin.y - target.y;
        const dz = origin.z - target.z;
        const len = Math.hypot(dx, dy, dz) || 1;
        const contact = {
          x: target.x + (dx / len) * target.radius * 0.9,
          y: target.y + (dy / len) * target.radius * 0.9,
          z: target.z + (dz / len) * target.radius * 0.9,
        };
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
  node.burnAge = typeof saved.burnAge === 'number'
    && Number.isFinite(saved.burnAge) ? Math.max(0, saved.burnAge) : 0;
  node.ashAge = typeof saved.ashAge === 'number'
    && Number.isFinite(saved.ashAge) ? Math.max(0, saved.ashAge) : 0;
  node.burning = !node.consumed && saved.burning === true
    && canIgnite({ ...node, burning: false });
  if (node.burning && !node.origin) {
    node.origin = { x: node.x, y: node.y, z: node.z };
    node.frontRadius = Math.max(node.frontRadius, node.radius * 0.5);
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
