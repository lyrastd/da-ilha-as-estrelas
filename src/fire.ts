/**
 * Fogo que pega (Camada 6 · v9) — lógica pura, sem Three.js nem DOM.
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
 * calor acumulado do vizinho queimando e estado de queima. O jogo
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
}

export const FIRE_MATERIALS: Record<FlammableMaterial, MaterialSpec> = {
  'madeira-seca': { igniteEase: 1, maxIntensity: 1, soakRate: 1 },
  vela: { igniteEase: 1.9, maxIntensity: 1.15, soakRate: 1.7 },
  corda: { igniteEase: 1.5, maxIntensity: 0.8, soakRate: 1.4 },
  // Galho verde: seiva e folha — não pega, nem com tocha encostada.
  'galho-verde': { igniteEase: 0, maxIntensity: 0, soakRate: 0.6 },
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

/** Encosta a tocha: pega na hora se estiver seca e fora da água. */
export function igniteNode(node: FireNode): IgniteRefusal | null {
  const refusal = igniteRefusal(node);
  if (refusal) return refusal;
  node.burning = true;
  node.intensity = Math.max(node.intensity, 0.35);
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
    if (node.consumed) continue;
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
    // Chama cresce até o teto do material; madeira úmida (abaixo
    // do limite) queima mais fraca e devagar.
    const wetDrag = 1 - node.wetness * 0.55;
    const target = spec.maxIntensity * wetDrag
      * (rain > RAIN_DOUSE_START ? 0.55 : 1);
    node.intensity += Math.sign(target - node.intensity)
      * Math.min(Math.abs(target - node.intensity), dt * 0.22);
    node.intensity = Math.max(0.08, node.intensity);
    // Queimando, a própria madeira seca por dentro.
    node.wetness = clamp01(node.wetness - dt * 0.03);

    if (!node.external) {
      node.remaining -= dt * (0.55 + node.intensity * 0.75) * wetDrag;
      node.charred = clamp01(1 - node.remaining / node.fuelSeconds);
      if (node.remaining <= 0) {
        node.remaining = 0;
        node.burning = false;
        node.intensity = 0;
        node.consumed = true;
        node.charred = 1;
        events.push(eventOf('consumiu', node));
      }
    }
  }

  // Propagação: vizinho seco encostado/perto acumula calor até
  // pegar; quanto mais perto e mais forte a chama, mais rápido.
  for (const source of burning) {
    if (!source.burning || source.consumed) continue;
    for (const target of nodes) {
      if (target === source || target.burning || target.consumed) continue;
      if (!canIgnite(target)) continue;
      const dist = Math.hypot(
        target.x - source.x, target.y - source.y, target.z - source.z,
      );
      const reach = spreadReach(source, target);
      if (dist > reach) continue;
      const closeness = 1 - dist / reach;
      const spec = FIRE_MATERIALS[target.material];
      target.heat += dt * source.intensity * spec.igniteEase
        * (0.25 + closeness * 1.5)
        * (1 - target.wetness * 0.8);
      // ~4–10 s de calor forte para a madeira vizinha pegar.
      if (target.heat >= 3.2) {
        target.heat = 0;
        if (igniteNode(target) === null) {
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
}

export function saveFireNode(node: FireNode): SavedFireNode {
  return {
    remaining: node.remaining,
    wetness: node.wetness,
    burning: node.burning,
    charred: node.charred,
    consumed: node.consumed,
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
  node.burning = !node.consumed && saved.burning === true
    && canIgnite({ ...node, burning: false });
  node.intensity = node.burning ? 0.6 : 0;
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
    };
  }
  return out;
}
