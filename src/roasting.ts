/**
 * Assar de verdade (Camada 4 · v11): lógica pura, sem Three.js
 * nem DOM, para o estado ser testável em Node.
 *
 * Carne crua não assa solta no fogo. Assa de dois jeitos, sempre
 * por LADOS e com tempo:
 * - ESPETO de galho fresco segurado pelo jogador: estica sobre a
 *   fogueira acesa mantendo o clique/botão pressionado; soltou,
 *   recua e para de assar. Um lado assa, o jogador solta e aperta
 *   de novo para virar, o outro lado assa. Esquecer segurando
 *   depois do ponto queima.
 * - TRIPÉ de churrasco primitivo sobre a fogueira: a carne fica
 *   pendurada assando sozinha com o fogo aceso, vira sozinha ao
 *   assar um lado, e o jogador coleta quando pronta. Fogo
 *   apagando pausa o assado; esquecer no fogo depois de pronta
 *   também queima.
 *
 * Tempos declarados (fogo típico, intensidade ~1): espeto 12 s
 * por lado, tripé 18 s por lado (pendurada mais alto, assa mais
 * devagar); depois de pronta — ou com um lado esquecido no
 * espeto — são mais 10 s (espeto) / 15 s (tripé) até queimar.
 * Fogo forte acelera um pouco, fogo fraco atrasa (heatRate).
 */

export type RoastMethod = 'espeto' | 'tripe';
/** O que está assando: carne de caça ou peixe pescado (Camada 6). */
export type RoastFood = 'carne' | 'peixe';

export interface RoastState {
  method: RoastMethod;
  /** Carne ou peixe; save antigo sem o campo é carne. */
  food?: RoastFood;
  /** Lado voltado para o fogo agora (0 = primeiro, 1 = virado). */
  side: 0 | 1;
  /** Segundos de fogo que cada lado já levou. */
  cooked: [number, number];
  /** Já virou uma vez (espeto: gesto do jogador; tripé: sozinho). */
  flipped: boolean;
  /** Os dois lados assados: pronta para coletar. */
  ready: boolean;
  /** Passou do ponto: carne queimada. */
  burned: boolean;
  /** Tempo além do ponto (pronta esquecida no fogo). */
  overcooked: number;
  /** Avisos já dados (popup uma vez só, inclusive após o save). */
  notifiedReady?: boolean;
  notifiedBurned?: boolean;
  notifiedSide?: boolean;
}

export const ROAST_TIMES: Record<RoastMethod, { side: number; burnGrace: number }> = {
  espeto: { side: 12, burnGrace: 10 },
  tripe: { side: 18, burnGrace: 15 },
};

export function newRoast(method: RoastMethod, food: RoastFood = 'carne'): RoastState {
  return {
    method, food, side: 0, cooked: [0, 0], flipped: false,
    ready: false, burned: false, overcooked: 0,
  };
}

/** Normaliza um assado vindo do save (ou devolve null). */
export function normalizeRoast(raw: unknown, method: RoastMethod): RoastState | null {
  if (!raw || typeof raw !== 'object') return null;
  const data = raw as Partial<RoastState>;
  const cooked: [number, number] = [
    Math.max(0, Number.isFinite(data.cooked?.[0]) ? data.cooked![0] : 0),
    Math.max(0, Number.isFinite(data.cooked?.[1]) ? data.cooked![1] : 0),
  ];
  const sideTime = ROAST_TIMES[method].side;
  const burned = data.burned === true;
  const ready = !burned && (data.ready === true
    || (cooked[0] >= sideTime && cooked[1] >= sideTime));
  return {
    method,
    food: data.food === 'peixe' ? 'peixe' : 'carne',
    side: data.side === 1 ? 1 : 0,
    cooked,
    flipped: data.flipped === true || data.side === 1,
    ready,
    burned,
    overcooked: Math.max(0, Number.isFinite(data.overcooked) ? data.overcooked! : 0),
    notifiedReady: data.notifiedReady === true,
    notifiedBurned: data.notifiedBurned === true,
    notifiedSide: data.notifiedSide === true,
  };
}

/**
 * Ritmo do assado conforme a força do fogo (fireIntensity da
 * fogueira): fogo típico ~0,95 assa no tempo declarado; chama
 * forte acelera até ~1,35×, brasa fraca cai para ~0,55×.
 */
export function heatRate(intensity: number): number {
  if (!Number.isFinite(intensity) || intensity <= 0) return 0;
  return Math.max(0.55, Math.min(1.35, intensity / 0.95));
}

export type RoastEvent = 'lado-assado' | 'virou' | 'pronta' | 'queimou';

export interface RoastAdvance {
  state: RoastState;
  events: RoastEvent[];
}

/**
 * Avança o assado por `dt` segundos de relógio com ritmo `heat`
 * (0 = fogo apagado/fora do fogo: pausa, nada muda). No tripé a
 * virada é automática ao assar o primeiro lado e o tempo que
 * sobra continua no outro lado; no espeto, lado assado espera o
 * gesto de virar — e segurar além da graça queima a carne.
 * Pronta e esquecida no fogo queima depois da graça.
 */
export function advanceRoast(state: RoastState, dt: number, heat = 1): RoastAdvance {
  const next: RoastState = { ...state, cooked: [...state.cooked] as [number, number] };
  const events: RoastEvent[] = [];
  if (next.burned || dt <= 0 || heat <= 0) return { state: next, events };
  const { side: sideTime, burnGrace } = ROAST_TIMES[next.method];
  let left = dt * heat;

  while (left > 0 && !next.burned) {
    if (next.ready) {
      next.overcooked += left;
      left = 0;
      if (next.overcooked >= burnGrace) {
        next.burned = true;
        next.ready = false;
        events.push('queimou');
      }
      break;
    }
    const side = next.side;
    const remaining = sideTime - next.cooked[side];
    if (remaining > 0) {
      const take = Math.min(left, remaining);
      next.cooked[side] += take;
      left -= take;
      if (next.cooked[side] < sideTime) break;
      // Lado acabou de assar.
      if (next.method === 'tripe' && side === 0) {
        next.side = 1;
        next.flipped = true;
        events.push('virou');
        continue;
      }
      if (side === 1 && next.cooked[0] >= sideTime) {
        next.ready = true;
        events.push('pronta');
        continue;
      }
      events.push('lado-assado');
      if (left <= 0) break;
      continue;
    }
    // Lado já assado e ainda no fogo sem virar (espeto): o tempo
    // além do ponto conta para queimar.
    next.cooked[side] += left;
    left = 0;
    if (next.cooked[side] >= sideTime + burnGrace) {
      next.burned = true;
      events.push('queimou');
    }
  }
  return { state: next, events };
}

/**
 * Virar a carne no espeto: só quando o primeiro lado assou
 * (soltar e apertar de novo). Antes disso, apertar de novo só
 * continua assando o mesmo lado.
 */
export function flipRoast(state: RoastState): { state: RoastState; flipped: boolean } {
  if (state.method !== 'espeto' || state.side !== 0 || state.ready || state.burned) {
    return { state, flipped: false };
  }
  if (state.cooked[0] < ROAST_TIMES.espeto.side) return { state, flipped: false };
  return {
    state: { ...state, cooked: [...state.cooked] as [number, number], side: 1, flipped: true },
    flipped: true,
  };
}

export type RoastStage = 'crua' | 'assando' | 'virar' | 'pronta' | 'queimada';

export function roastStage(state: RoastState): RoastStage {
  if (state.burned) return 'queimada';
  if (state.ready) return 'pronta';
  const { side: sideTime } = ROAST_TIMES[state.method];
  if (state.side === 0 && state.cooked[0] >= sideTime) return 'virar';
  if (state.cooked[0] + state.cooked[1] <= 0.01) return 'crua';
  return 'assando';
}

/** Progresso total 0..1 (os dois lados), para prompt e cor. */
export function roastProgress(state: RoastState): number {
  const { side: sideTime } = ROAST_TIMES[state.method];
  const total = Math.min(sideTime, state.cooked[0]) + Math.min(sideTime, state.cooked[1]);
  return Math.max(0, Math.min(1, total / (sideTime * 2)));
}

const RAW = [0xc9, 0x57, 0x4a];
const RAW_FISH = [0x7e, 0xb8, 0xc9];
const ROASTED_FISH = [0xb0, 0x7a, 0x42];
const ROASTED = [0x8a, 0x4f, 0x26];
const BURNT = [0x24, 0x1c, 0x18];

/**
 * Cor da carne conforme o assado: vermelha crua → marrom assada
 * → preta queimada. O lado no fogo manda; pronta lê marrom
 * uniforme, queimada escurece com o tempo além do ponto.
 */
export function meatColorHex(state: RoastState): number {
  const { side: sideTime, burnGrace } = ROAST_TIMES[state.method];
  const raw = state.food === 'peixe' ? RAW_FISH : RAW;
  const roasted = state.food === 'peixe' ? ROASTED_FISH : ROASTED;
  let rgb: number[];
  if (state.burned) {
    rgb = BURNT;
  } else if (state.ready) {
    const f = Math.min(1, state.overcooked / burnGrace);
    rgb = roasted.map((c, i) => Math.round(c + (BURNT[i] - c) * f * 0.85));
  } else {
    const sideFrac = Math.min(1, state.cooked[state.side] / sideTime);
    const overall = roastProgress(state);
    const f = Math.max(overall, sideFrac * 0.75);
    rgb = raw.map((c, i) => Math.round(c + (roasted[i] - c) * f));
    // Lado esquecido além do ponto escurece para o preto.
    const over = Math.max(0, state.cooked[state.side] - sideTime) / burnGrace;
    if (over > 0) {
      const g = Math.min(1, over);
      rgb = rgb.map((c, i) => Math.round(c + (BURNT[i] - c) * g * 0.9));
    }
  }
  return (rgb[0] << 16) | (rgb[1] << 8) | rgb[2];
}
