import type { ItemId } from './items';

/**
 * Fogueira como sistema (Camada 4 · v10): lógica pura, sem Three.js
 * nem DOM, para o estado ser testável em Node.
 *
 * A fogueira armada nasce APAGADA. Acender é gesto separado; o
 * combustível queima carga a carga, cada material com seu tempo,
 * e o que queima até o fim vira cinza. Apagar é abafar/espalhar as
 * brasas (escolha declarada enquanto o Thiago pensa no gesto final):
 * não molha nada e preserva o combustível que ainda não queimou,
 * então reacender depois é o mesmo gesto de acender. Desmontar
 * devolve pedras da borda, cinzas coletáveis e o combustível que
 * sobrou — unidade inteira volta inteira, resto parcial volta gasto
 * conforme a fração que restava, e o quase queimado vira cinza.
 */

export type CampfireKind = 'fogueira' | 'fogueira_grande';
export type CampfireState = 'apagada' | 'acesa' | 'cinzas';

/** Uma carga de combustível dentro da fogueira. */
export interface FuelLoad {
  item: ItemId;
  /** Unidades que entraram nesta carga. */
  qty: number;
  /** Segundos de queima que restam da carga inteira. */
  remaining: number;
  /** Segundos de queima da carga quando entrou (qty × material). */
  total: number;
  /** Condição original (parte gasta reaproveitada queima menos). */
  condition: number;
  /** Origem legível ("cabo do machado") quando veio de ferramenta. */
  origin?: string;
}

export interface Campfire {
  state: CampfireState;
  fuel: FuelLoad[];
  /** Cinzas acumuladas (unidades coletáveis = parte inteira). */
  ash: number;
  /** Pedras da borda, recuperáveis ao desmontar. */
  stones: number;
  /** Epoch ms da última queima contabilizada (fogo aceso). */
  lastBurnAt?: number;
}

export interface FuelSpec {
  /** Segundos de queima por unidade íntegra. */
  seconds: number;
  /** Cinza que uma unidade totalmente queimada deixa. */
  ash: number;
  /** Força da chama enquanto este material queima (0..~1.2). */
  heat: number;
  /** Facilidade de pegar fogo por fricção (1 = isca pronta). */
  tinder: number;
}

/**
 * Qualquer combustível serve: madeira em qualquer forma, corda,
 * fibra, tecido/papel, pena, couro. O tempo é do material — fibra
 * pega rápido e acaba rápido; madeira demora a pegar e dura.
 */
export const FUEL_SPECS: Partial<Record<ItemId, FuelSpec>> = {
  fibra: { seconds: 45, ash: 0.08, heat: 0.55, tinder: 1 },
  erva: { seconds: 35, ash: 0.06, heat: 0.45, tinder: 0.9 },
  flor: { seconds: 25, ash: 0.04, heat: 0.4, tinder: 0.8 },
  pena: { seconds: 20, ash: 0.03, heat: 0.35, tinder: 0.7 },
  // Tecido da vela faz as vezes de papel/pano: pega fácil, dura pouco.
  tecido: { seconds: 75, ash: 0.08, heat: 0.8, tinder: 0.85 },
  corda: { seconds: 150, ash: 0.12, heat: 0.75, tinder: 0.45 },
  corda_grossa: { seconds: 360, ash: 0.25, heat: 0.9, tinder: 0.3 },
  // Galho fresco (verde): úmido, demora a pegar e fumega — mau
  // combustível; o destino dele é virar espeto, não lenha.
  galho: { seconds: 150, ash: 0.14, heat: 0.55, tinder: 0.05 },
  // Galho seco: lenha de verdade, pega fácil e sustenta a chama.
  galho_seco: { seconds: 240, ash: 0.3, heat: 1, tinder: 0.35 },
  bambu: { seconds: 180, ash: 0.22, heat: 1.05, tinder: 0.35 },
  madeira: { seconds: 420, ash: 0.45, heat: 1.15, tinder: 0.15 },
  tabua: { seconds: 360, ash: 0.38, heat: 1.05, tinder: 0.2 },
  couro: { seconds: 180, ash: 0.18, heat: 0.65, tinder: 0.1 },
  // Resina (Camada 7): pega fácil e arde forte — mas o destino
  // dela é o destilador; queimar na fogueira é desperdício.
  resina: { seconds: 120, ash: 0.05, heat: 1.1, tinder: 0.6 },
};

export function fuelSpec(item: ItemId): FuelSpec | null {
  return FUEL_SPECS[item] ?? null;
}

export function isFuel(item: ItemId): boolean {
  return fuelSpec(item) !== null;
}

/** Carga nova: parte gasta queima proporcionalmente menos. */
export function makeFuelLoad(
  item: ItemId, qty = 1, condition = 1, origin?: string,
): FuelLoad | null {
  const spec = fuelSpec(item);
  if (!spec || qty <= 0) return null;
  const cond = Math.max(0.05, Math.min(1, condition));
  const total = spec.seconds * qty * cond;
  return { item, qty, remaining: total, total, condition: cond, origin };
}

/**
 * Fogueira recém-armada do kit construído: nasce apagada, com a
 * lenha da receita dentro (3 galhos secos = 12 min; 5 madeiras = 35 min,
 * os tempos de antes) e as pedras da borda recuperáveis.
 */
export function initialCampfire(kind: CampfireKind): Campfire {
  const grande = kind === 'fogueira_grande';
  const load = makeFuelLoad(grande ? 'madeira' : 'galho_seco', grande ? 5 : 3)!;
  return {
    state: 'apagada',
    fuel: [load],
    ash: 0,
    stones: grande ? 5 : 3,
  };
}

/**
 * Migração do save antigo (fogueira colocada já acesa com prazo):
 * acesa vira combustível equivalente ao tempo que restava; apagada
 * (expired) vira cinzas com as pedras da borda; sem prazo (legado
 * bem antigo) entra acesa com a lenha cheia da receita.
 */
export function migrateCampfire(
  kind: CampfireKind,
  legacy: { until?: number; expired?: boolean },
  now = Date.now(),
): Campfire {
  const grande = kind === 'fogueira_grande';
  const stones = grande ? 5 : 3;
  if (legacy.expired) {
    return { state: 'cinzas', fuel: [], ash: grande ? 2 : 1, stones };
  }
  if (legacy.until !== undefined) {
    const remainingSec = Math.max(0, (legacy.until - now) / 1000);
    if (remainingSec <= 0) {
      return { state: 'cinzas', fuel: [], ash: grande ? 2 : 1, stones };
    }
    const item: ItemId = grande ? 'madeira' : 'galho_seco';
    const perUnit = FUEL_SPECS[item]!.seconds;
    const qty = Math.max(1, Math.ceil(remainingSec / perUnit));
    return {
      state: 'acesa',
      fuel: [{ item, qty, remaining: remainingSec, total: qty * perUnit, condition: 1 }],
      ash: 0,
      stones,
      lastBurnAt: now,
    };
  }
  const fire = initialCampfire(kind);
  fire.state = 'acesa';
  fire.lastBurnAt = now;
  return fire;
}

/** Normaliza um estado vindo do save (ou migra o legado). */
export function normalizeCampfire(
  kind: CampfireKind,
  raw: unknown,
  legacy: { until?: number; expired?: boolean },
  now = Date.now(),
): Campfire {
  if (!raw || typeof raw !== 'object') return migrateCampfire(kind, legacy, now);
  const data = raw as Partial<Campfire>;
  const fuel: FuelLoad[] = Array.isArray(data.fuel)
    ? data.fuel
      .filter((load) => load && isFuel(load.item)
        && Number.isFinite(load.remaining) && load.remaining > 0)
      .map((load) => ({
        item: load.item,
        qty: Math.max(1, Math.floor(load.qty) || 1),
        remaining: load.remaining,
        total: Math.max(load.remaining, Number.isFinite(load.total) ? load.total : load.remaining),
        condition: Math.max(0.05, Math.min(1, load.condition ?? 1)),
        origin: typeof load.origin === 'string' ? load.origin : undefined,
      }))
    : [];
  const state: CampfireState = data.state === 'acesa' && fuel.length > 0
    ? 'acesa'
    : fuel.length > 0 ? 'apagada' : 'cinzas';
  return {
    state,
    fuel,
    ash: Math.max(0, Number.isFinite(data.ash) ? data.ash! : 0),
    stones: Math.max(0, Math.floor(data.stones ?? (kind === 'fogueira_grande' ? 5 : 3))),
    lastBurnAt: state === 'acesa'
      ? (Number.isFinite(data.lastBurnAt) ? data.lastBurnAt : now)
      : undefined,
  };
}

export function totalFuelSeconds(fire: Campfire): number {
  return fire.fuel.reduce((sum, load) => sum + Math.max(0, load.remaining), 0);
}

/**
 * Intensidade da chama (0 = apagada): material que está queimando
 * manda na força, reserva longa sustenta, fogueira grande lê maior.
 */
export function fireIntensity(kind: CampfireKind, fire: Campfire): number {
  if (fire.state !== 'acesa' || fire.fuel.length === 0) return 0;
  const current = fire.fuel[0];
  const heat = fuelSpec(current.item)?.heat ?? 0.6;
  const reserve = Math.min(0.35, totalFuelSeconds(fire) / 2700);
  const base = 0.32 + heat * 0.48 + reserve;
  return kind === 'fogueira_grande' ? base * 1.28 : base;
}

export interface BurnResult {
  fire: Campfire;
  /** O fogo acabou neste avanço (virou cinzas). */
  burnedOut: boolean;
  /** Cargas que queimaram até o fim neste avanço. */
  loadsConsumed: number;
}

/**
 * Avança a queima: carga a carga, na ordem em que entraram. O que
 * queima até o fim vira cinza; acabando tudo, o estado é cinzas.
 * Apagada/cinzas não queimam nada — combustível preservado.
 */
export function advanceCampfire(fire: Campfire, elapsedSec: number): BurnResult {
  const next: Campfire = {
    ...fire,
    fuel: fire.fuel.map((load) => ({ ...load })),
  };
  if (next.state !== 'acesa' || elapsedSec <= 0) {
    return { fire: next, burnedOut: false, loadsConsumed: 0 };
  }
  let left = elapsedSec;
  let loadsConsumed = 0;
  while (left > 0 && next.fuel.length > 0) {
    const load = next.fuel[0];
    const spec = fuelSpec(load.item)!;
    if (load.remaining > left) {
      // Cinza proporcional ao que queimou desta carga.
      next.ash += spec.ash * load.qty * (left / load.total);
      load.remaining -= left;
      left = 0;
    } else {
      next.ash += spec.ash * load.qty * (load.remaining / load.total);
      left -= load.remaining;
      next.fuel.shift();
      loadsConsumed++;
    }
  }
  const burnedOut = next.fuel.length === 0;
  if (burnedOut) {
    next.state = 'cinzas';
    next.lastBurnAt = undefined;
  }
  return { fire: next, burnedOut, loadsConsumed };
}

/** Coloca combustível (acesa ou apagada); cinzas voltam a ser fogueira armada. */
export function addFuel(fire: Campfire, load: FuelLoad): Campfire {
  const next: Campfire = { ...fire, fuel: [...fire.fuel.map((l) => ({ ...l })), { ...load }] };
  if (next.state === 'cinzas') next.state = 'apagada';
  return next;
}

/**
 * Tempo do gesto de acender por fricção: isca (fibra/tecido) pega
 * rápido; só lenha grossa demora. Sem item novo de acender — o
 * gesto é fricção com o que já está na fogueira.
 */
export function igniteSeconds(fire: Campfire): number {
  if (fire.fuel.length === 0) return Infinity;
  const bestTinder = Math.max(...fire.fuel.map((load) => fuelSpec(load.item)?.tinder ?? 0));
  return 3.6 - bestTinder * 2.1; // 1,5 s com isca .. ~3,4 s só lenha
}

export function igniteCampfire(fire: Campfire, now = Date.now()): Campfire {
  if (fire.fuel.length === 0) return fire;
  return { ...fire, state: 'acesa', lastBurnAt: now };
}

/**
 * Abafar/espalhar as brasas: apaga sem molhar, preservando o
 * combustível não queimado (só o calor do gesto consome um fio).
 */
export function smotherCampfire(fire: Campfire): Campfire {
  if (fire.state !== 'acesa') return fire;
  const advanced = advanceCampfire(fire, 4).fire;
  if (advanced.state === 'cinzas') return advanced;
  return { ...advanced, state: 'apagada', lastBurnAt: undefined };
}

export interface DismantleReturn {
  stones: number;
  /** Unidades inteiras de cinza coletáveis. */
  ash: number;
  /** Combustível recuperado: inteiro ou gasto (condition < 1). */
  fuel: Array<{ item: ItemId; qty: number; condition: number; origin?: string }>;
}

/**
 * Desmontar devolve o que não queimou: unidade inteira volta para a
 * pilha, resto parcial volta gasto na fração que restava, e o quase
 * queimado (< 25% de uma unidade) vira cinza em vez de item.
 */
export function dismantleReturns(fire: Campfire): DismantleReturn {
  const fuel: DismantleReturn['fuel'] = [];
  let ash = fire.ash;
  for (const load of fire.fuel) {
    const spec = fuelSpec(load.item)!;
    const unitSeconds = spec.seconds * load.condition;
    const equivalent = load.remaining / unitSeconds;
    const whole = Math.floor(equivalent + 1e-9);
    const fraction = equivalent - whole;
    if (whole > 0) {
      fuel.push({ item: load.item, qty: whole, condition: load.condition, origin: load.origin });
    }
    if (fraction >= 0.25) {
      fuel.push({
        item: load.item, qty: 1,
        condition: Math.max(0.05, fraction * load.condition),
        origin: load.origin,
      });
    } else if (fraction > 0) {
      ash += spec.ash * fraction;
    }
  }
  return { stones: fire.stones, ash: Math.floor(ash), fuel };
}

/** Cinzas coletáveis agora (parte inteira; o resto é só visual). */
export function collectableAsh(fire: Campfire): number {
  return Math.floor(fire.ash);
}

export function collectAsh(fire: Campfire): { fire: Campfire; gained: number } {
  const gained = collectableAsh(fire);
  return { fire: { ...fire, ash: fire.ash - gained }, gained };
}

/** "12 min", "3 min 20 s", "45 s" — para o painel da fogueira. */
export function formatBurnTime(seconds: number): string {
  const total = Math.max(0, Math.round(seconds));
  if (total < 60) return `${total} s`;
  const min = Math.floor(total / 60);
  const sec = total % 60;
  return sec === 0 ? `${min} min` : `${min} min ${sec} s`;
}

// --- Região de armar -------------------------------------------------------

export interface PlacementMetrics {
  /** Distância do jogador ao centro da região. */
  distance: number;
  /** Altura do chão no centro (≤ 0 = água). */
  height: number;
  /** Inclinação do solo no centro. */
  slope: number;
  /** Diferença entre o ponto mais alto e o mais baixo da região. */
  heightRange: number;
  /** Fator de resistência de arbusto no centro (1 = livre). */
  brushFactor: number;
  /** Tronco/pedra/estrutura dentro da região. */
  blocked: boolean;
  /** Centro dentro de buraco cavado. */
  inHole: boolean;
}

export interface PlacementVerdict {
  valid: boolean;
  reason: string;
}

/**
 * Só arma em local compatível: chão firme e nivelado o bastante,
 * fora da água, de arbusto denso, de estrutura e de buraco — e ao
 * alcance do jogador, sem colar nele.
 */
export function campfirePlacement(metrics: PlacementMetrics): PlacementVerdict {
  if (metrics.distance < 1.1) return { valid: false, reason: 'Perto demais de você' };
  if (metrics.distance > 5.5) return { valid: false, reason: 'Longe demais — chegue mais perto' };
  if (metrics.height <= 0.22) return { valid: false, reason: 'Na água ou na areia molhada não arma' };
  if (metrics.inHole) return { valid: false, reason: 'Dentro de buraco não arma' };
  if (metrics.slope > 0.34 || metrics.heightRange > 0.5) {
    return { valid: false, reason: 'Chão inclinado demais — procure um trecho nivelado' };
  }
  if (metrics.brushFactor < 0.9) return { valid: false, reason: 'No meio do arbusto não arma' };
  if (metrics.blocked) return { valid: false, reason: 'Tem pedra, tronco ou estrutura no caminho' };
  return { valid: true, reason: 'Local bom para armar' };
}

/** Raio da região da fogueira (borda de pedras) por tamanho. */
export function campfireRadius(kind: CampfireKind): number {
  return kind === 'fogueira_grande' ? 1.05 : 0.78;
}

/**
 * Luz portátil (v12): tocha e lampião queimam o combustível das
 * próprias partes pelo mesmo sistema da fogueira — cada material
 * com seu tempo de FUEL_SPECS, parte gasta queimando menos. A
 * tocha expõe a mecha e queima mais rápido que lenha na fogueira;
 * o lampião protege a chama na cuba e dura bem mais com o mesmo
 * combustível. Excedente na construção entra como parte e alonga
 * a queima sozinho.
 */
export type PortableFireKind = 'tocha' | 'lampiao';
export const PORTABLE_BURN_FACTOR: Record<PortableFireKind, number> = {
  tocha: 0.55,
  lampiao: 1.9,
};
export function portableFuelSeconds(
  kind: PortableFireKind,
  parts: ReadonlyArray<{ item: ItemId; qty: number; condition: number }>,
): number {
  let total = 0;
  for (const part of parts) {
    const spec = fuelSpec(part.item);
    if (!spec) continue;
    total += spec.seconds * part.qty * Math.max(0.05, Math.min(1, part.condition));
  }
  return total * PORTABLE_BURN_FACTOR[kind];
}


/**
 * Luz portátil × água (Camada 6 · v8): o que apaga é estar
 * DENTRO d'água, não estar SOBRE ela. Sobre embarcação, no
 * ar (pulo/voo criativo) ou em pedra/convés acima da
 * superfície, a tocha acende e continua acesa; nadando,
 * mergulhando ou vadendo fundo com os pés abaixo da
 * superfície, não acende e apaga. Chuva forte continua
 * apagando a tocha por regra própria, fora daqui.
 */
export function portableFireSubmerged(input: {
  groundY: number;
  feetY: number;
  onBoat?: boolean;
}): boolean {
  if (input.onBoat) return false;
  if (input.feetY > 0.22) return false;
  return input.groundY < -0.45 && input.feetY < 0.18;
}
