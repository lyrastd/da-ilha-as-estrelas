/**
 * Embarcação queimando afunda (Camada 6 · v12) — lógica pura.
 *
 * Regra do Thiago: embarcação sobre a água pegando fogo queima
 * até uma parte variada conforme a progressão da queima, abre
 * vazamento, a água entra e pesa, ela afunda lentamente
 * inclinando para onde a água acumula (o lado/ponta do
 * vazamento, não uma inclinação genérica), o fogo apaga
 * conforme as partes descem até a água, ficam as marcas de
 * queimadura e ela termina naufragada no fundo, desmontável
 * onde pousou. Este módulo guarda o estado e a física; o jogo
 * (resources.ts) lê a progressão dos nós de fogo, posiciona o
 * casco, solta o jogador quando o convés alaga e aplica sons,
 * popup e salvamento pelos eventos daqui.
 */

import type { BoatKind } from './boats';

export type BoatBurnPart =
  | 'casco' | 'conves' | 'plataforma' | 'mastro' | 'vela' | 'cabine'
  | 'tanque';

export const BOAT_BURN_PARTS: Record<BoatKind, BoatBurnPart[]> = {
  barco: ['casco', 'conves'],
  jangada: ['plataforma', 'mastro', 'vela'],
  barco_motor: ['casco', 'conves', 'cabine'],
  navio: ['casco', 'conves', 'cabine', 'mastro', 'vela', 'tanque'],
};

export const BOAT_PART_LABELS: Record<BoatBurnPart, string> = {
  casco: 'casco',
  conves: 'convés',
  plataforma: 'plataforma',
  mastro: 'mastro',
  vela: 'vela',
  cabine: 'cabine',
  tanque: 'tanque de combustível',
};

/** Rendimento desmontável do naufrágio, por tipo de embarcação. */
export type BoatSalvage = Record<string, number>;

export interface BoatSinkingState {
  /**
   * Progressão de queima (0..1) em que o vazamento abre: sorteada
   * quando o fogo começa sobre a água, variando a cada incêndio.
   * null = ainda não armou (nunca queimou sobre a água).
   */
  leakThreshold: number | null;
  /** Parte cuja queima abriu o vazamento (null = sem vazamento). */
  leakPart: BoatBurnPart | null;
  /** Lado do vazamento no casco: -1 bombordo, +1 estibordo. */
  leakSide: -1 | 1;
  /** Posição ao longo do casco: -1 popa … +1 proa. */
  leakAlong: number;
  /** Tamanho do rombo: manda na velocidade do alagamento. */
  leakRate: number;
  /** Água dentro do casco 0..1: é o peso que afunda. */
  flood: number;
  /** Quanto o casco desceu abaixo da flutuação normal (m). */
  sinkDepth: number;
  /** Inclinação lateral (rad, sinal visual): para o lado que pesa. */
  listRoll: number;
  /** Inclinação longitudinal (rad): para a ponta que pesa. */
  pitch: number;
  /** Pousou no fundo alagada: naufrágio desmontável. */
  wrecked: boolean;
  /** Marcas de queimadura por parte 0..1 (ficam depois do fogo). */
  burnMarks: Partial<Record<BoatBurnPart, number>>;
  /** Resto desmontável/coletável do naufrágio. */
  salvage: BoatSalvage;
  /** Salvamento já calculado a partir das marcas (uma vez). */
  salvageReady: boolean;
  /** Total inicial desmontável (visual encolhe ao desmontar). */
  salvageTotal: number;
}

export function initialBoatSinking(): BoatSinkingState {
  return {
    leakThreshold: null,
    leakPart: null,
    leakSide: 1,
    leakAlong: 0,
    leakRate: 0.016,
    flood: 0,
    sinkDepth: 0,
    listRoll: 0,
    pitch: 0,
    wrecked: false,
    burnMarks: {},
    salvage: {},
    salvageReady: false,
    salvageTotal: 0,
  };
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, Number.isFinite(value) ? value : min));
}

function clamp01(value: number): number {
  return clamp(value, 0, 1);
}

/**
 * Arma o vazamento deste incêndio: o limiar varia (queima
 * curta numa vela fina, longa numa tábua grossa) e o rombo
 * tem tamanho próprio. `roll` 0..1 vem do jogo (Math.random).
 */
export function armBoatLeak(
  state: BoatSinkingState, rollThreshold: number, rollRate: number,
): void {
  if (state.leakPart || state.wrecked) return;
  if (state.leakThreshold === null) {
    state.leakThreshold = 0.32 + clamp01(rollThreshold) * 0.36;
    state.leakRate = 0.011 + clamp01(rollRate) * 0.011;
  }
}

/**
 * Progressão de uma parte queimando: carbonizado pesa mais que
 * a frente — é o material já comido que abre o rombo.
 */
export function boatPartBurnProgress(charred: number, coverage: number): number {
  return clamp01(clamp01(charred) * 0.78 + clamp01(coverage) * 0.34);
}

export interface BoatSinkingEnvironment {
  /** Parte mais queimada agora e a progressão dela (0..1). */
  worstPart: BoatBurnPart | null;
  burnProgress: number;
  /** Origem da queima em coordenadas locais do casco (m). */
  burnLocalX: number;
  burnLocalZ: number;
  halfWidth: number;
  halfLength: number;
  /** Sobre água de verdade (fundo abaixo da linha d'água). */
  onWater: boolean;
  /** Profundidade do fundo abaixo da flutuação normal (m). */
  bottomDepth: number;
  /** Sorteio para lado do rombo quando a queima é no centro. */
  rollSide: number;
}

export type BoatSinkingEventKind =
  | 'vazamento-abriu'
  | 'convés-alagado'
  | 'naufragou';

export interface BoatSinkingEvent {
  kind: BoatSinkingEventKind;
  part: BoatBurnPart | null;
}

/**
 * Centro de peso da água acumulada: nasce no vazamento e, com
 * o alagamento, escorre ainda mais para o lado/ponta baixos —
 * a inclinação segue esse acúmulo, crescendo com o flood.
 */
export function boatWaterCenter(state: BoatSinkingState): {
  side: number; along: number;
} {
  const settle = 0.62 + clamp01(state.flood) * 0.38;
  return {
    side: state.leakSide * settle,
    along: clamp(state.leakAlong, -1, 1) * (0.55 + clamp01(state.flood) * 0.45),
  };
}

/** Inclinação alvo para o flood atual (rad, sinais visuais). */
export function boatListTarget(state: BoatSinkingState): {
  listRoll: number; pitch: number;
} {
  const flood = clamp01(state.flood);
  const center = boatWaterCenter(state);
  // Rolagem: rotation.z positivo levanta o lado +X; para o
  // lado que pesa descer, o sinal é o contrário do lado.
  const listRoll = -center.side * Math.pow(flood, 1.25) * 0.46;
  // Arfagem: rotation.x positivo abaixa a proa (+Z local).
  const pitch = center.along * Math.pow(flood, 1.2) * 0.3;
  return { listRoll, pitch };
}

/**
 * Avança vazamento/alagamento/afundamento. Sem vazamento, só
 * abre quando a progressão da parte mais queimada cruza o
 * limiar sorteado sobre a água. Com vazamento, a água entra
 * mais rápido conforme o casco desce (pressão no rombo), o
 * peso derruba a flutuação e a inclinação persegue o centro
 * de acúmulo. Encalhada fora d'água, para de entrar e drena
 * devagar — dá para salvar o casco na margem, com o rombo
 * esperando a próxima flutuação.
 */
export function advanceBoatSinking(
  state: BoatSinkingState,
  dt: number,
  env: BoatSinkingEnvironment,
): BoatSinkingEvent[] {
  const events: BoatSinkingEvent[] = [];
  if (!(dt > 0) || state.wrecked) return events;
  const bottomDepth = Math.max(0, env.bottomDepth);

  if (!state.leakPart) {
    if (!env.onWater || !env.worstPart || state.leakThreshold === null) {
      return events;
    }
    if (env.burnProgress < state.leakThreshold) return events;
    state.leakPart = env.worstPart;
    const localSide = env.halfWidth > 0.01
      ? env.burnLocalX / env.halfWidth : 0;
    state.leakSide = Math.abs(localSide) > 0.18
      ? (localSide > 0 ? 1 : -1)
      : (env.rollSide < 0.5 ? -1 : 1);
    state.leakAlong = clamp(
      env.halfLength > 0.01 ? env.burnLocalZ / env.halfLength : 0,
      -0.92, 0.92,
    );
    state.flood = Math.max(state.flood, 0.02);
    events.push({ kind: 'vazamento-abriu', part: state.leakPart });
  }

  const wasDeckAwash = state.flood >= 0.72;
  if (env.onWater) {
    // Pressão no rombo cresce com o calado: começo lento,
    // fim inevitável — alaga em dezenas de segundos.
    const pressure = 0.55 + state.flood * 1.25
      + Math.min(0.5, state.sinkDepth * 0.16);
    state.flood = clamp01(state.flood + dt * state.leakRate * pressure);
  } else if (state.flood > 0) {
    // Na margem/encalhada o rombo sai da água e o casco drena.
    state.flood = clamp01(state.flood - dt * 0.005);
    if (state.flood <= 0.001) {
      state.flood = 0;
      state.sinkDepth = Math.max(0, state.sinkDepth - dt * 0.05);
    }
  }
  if (!wasDeckAwash && state.flood >= 0.72) {
    events.push({ kind: 'convés-alagado', part: state.leakPart });
  }

  // Peso da água derruba a flutuação: primeiro acompanha o
  // flood, depois continua descendo até o fundo mesmo cheia.
  const floodSink = Math.pow(state.flood, 1.12) * 2.35;
  let target = Math.min(bottomDepth, floodSink);
  if (state.flood >= 0.985 && env.onWater) target = bottomDepth;
  const sinkSpeed = state.flood <= 0.001
    ? 0.06 : 0.05 + state.flood * 0.16;
  if (state.sinkDepth < target) {
    state.sinkDepth = Math.min(target, state.sinkDepth + dt * sinkSpeed);
  } else if (state.sinkDepth > target) {
    state.sinkDepth = Math.max(target, state.sinkDepth - dt * 0.05);
  }

  // Inclinação persegue o acúmulo com inércia de casco pesado:
  // não salta, vai pesando para o lado/ponta do vazamento.
  const list = boatListTarget(state);
  const k = 1 - Math.exp(-dt * (0.55 + state.flood * 0.8));
  state.listRoll += (list.listRoll - state.listRoll) * k;
  state.pitch += (list.pitch - state.pitch) * k;

  if (env.onWater && state.flood >= 0.92
    && state.sinkDepth >= bottomDepth - 0.03) {
    state.sinkDepth = bottomDepth;
    state.flood = Math.max(state.flood, 0.985);
    state.wrecked = true;
    const finalList = boatListTarget(state);
    state.listRoll = finalList.listRoll;
    state.pitch = finalList.pitch;
    events.push({ kind: 'naufragou', part: state.leakPart });
  }
  return events;
}

/**
 * Rendimento do naufrágio: o que sobrou desmontável depois do
 * fogo — parte muito queimada rende menos, vela/cabine
 * consumidas não rendem tecido/tábua de novo.
 */
export function boatSalvageYield(
  kind: BoatKind,
  burnMarks: Partial<Record<BoatBurnPart, number>>,
  burnedParts: readonly string[] = [],
): BoatSalvage {
  const mark = (part: BoatBurnPart): number =>
    burnedParts.includes(part) ? 1 : clamp01(burnMarks[part] ?? 0);
  const left = (base: number, part: BoatBurnPart): number =>
    burnedParts.includes(part)
      ? 0
      : Math.max(0, Math.round(base * (1 - mark(part) * 0.72)));
  const out: BoatSalvage = {};
  const add = (item: string, qty: number): void => {
    if (qty > 0) out[item] = (out[item] ?? 0) + qty;
  };
  if (kind === 'barco') {
    add('tabua', left(5, 'casco'));
    add('madeira', left(2, 'conves'));
    add('corda', left(2, 'casco'));
  } else if (kind === 'jangada') {
    add('madeira', left(6, 'plataforma'));
    add('corda', left(2, 'plataforma'));
    add('tecido', left(2, 'vela'));
  } else if (kind === 'navio') {
    add('tabua', left(14, 'casco') + left(4, 'cabine'));
    add('madeira', left(6, 'conves') + left(2, 'mastro'));
    add('metal', left(5, 'tanque'));
    add('tecido', left(2, 'vela'));
    add('corda', left(4, 'casco'));
  } else {
    add('tabua', left(7, 'casco') + left(2, 'cabine'));
    add('madeira', left(3, 'conves'));
    add('metal', 3);
    add('corda', left(2, 'casco'));
  }
  // Naufrágio nunca é só cenário: sempre sobra algo coletável.
  if (Object.keys(out).length === 0) out.madeira = 1;
  return out;
}

export function normalizeBoatSinking(
  raw: unknown,
  kind: BoatKind,
): BoatSinkingState {
  const state = initialBoatSinking();
  if (!raw || typeof raw !== 'object') return state;
  const data = raw as Partial<BoatSinkingState>;
  const parts = BOAT_BURN_PARTS[kind];
  state.leakThreshold = typeof data.leakThreshold === 'number'
    && Number.isFinite(data.leakThreshold)
    ? clamp(data.leakThreshold, 0.05, 0.95) : null;
  state.leakPart = data.leakPart && parts.includes(data.leakPart)
    ? data.leakPart : null;
  state.leakSide = data.leakSide === -1 ? -1 : 1;
  state.leakAlong = clamp(
    typeof data.leakAlong === 'number' ? data.leakAlong : 0, -0.92, 0.92,
  );
  state.leakRate = clamp(
    typeof data.leakRate === 'number' ? data.leakRate : 0.016,
    0.004, 0.05,
  );
  state.flood = clamp01(typeof data.flood === 'number' ? data.flood : 0);
  state.sinkDepth = clamp(
    typeof data.sinkDepth === 'number' ? data.sinkDepth : 0, 0, 30,
  );
  state.listRoll = clamp(
    typeof data.listRoll === 'number' ? data.listRoll : 0, -0.7, 0.7,
  );
  state.pitch = clamp(
    typeof data.pitch === 'number' ? data.pitch : 0, -0.5, 0.5,
  );
  state.wrecked = data.wrecked === true;
  if (state.wrecked) state.flood = Math.max(state.flood, 0.985);
  if (data.burnMarks && typeof data.burnMarks === 'object') {
    for (const part of parts) {
      const value = data.burnMarks[part];
      if (typeof value === 'number' && Number.isFinite(value) && value > 0) {
        state.burnMarks[part] = clamp01(value);
      }
    }
  }
  if (data.salvage && typeof data.salvage === 'object') {
    for (const [item, qty] of Object.entries(data.salvage)) {
      if (typeof qty === 'number' && Number.isFinite(qty) && qty > 0) {
        state.salvage[item] = Math.floor(qty);
      }
    }
  }
  state.salvageReady = data.salvageReady === true;
  const salvageLeft = Object.values(state.salvage)
    .reduce((sum, qty) => sum + qty, 0);
  state.salvageTotal = typeof data.salvageTotal === 'number'
    && Number.isFinite(data.salvageTotal)
    ? Math.max(salvageLeft, Math.floor(data.salvageTotal))
    : salvageLeft;
  return state;
}
