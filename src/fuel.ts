/**
 * Combustível refinado (Camada 7 · v1) — lógica pura.
 *
 * Dois caminhos do desenho do Thiago para o mesmo tanque:
 * o construtor raspa resina das árvores da ilha de origem e
 * destila no destilador primitivo; o oportunista enche o
 * recipiente no tanque dos navios atracados no porto da vila,
 * com sino/alarme e luzes como consequência (sem NPC ainda).
 *
 * Taxas/capacidades/tempos abaixo são ESCOLHAS de implementação
 * desta parte, declaradas no README — não validadas pelo Thiago.
 * Unidade de combustível refinado é abstrata (não é litro medido):
 * um recipiente cheio carrega CONTAINER_FUEL_UNITS unidades.
 */
import { motorFuelRate, type MotorThrottleLevel } from './boats';

// --- Resina: fonte ≠ rendimento -------------------------------------
/** Porções de resina que uma árvore dá antes de precisar repor. */
export const RESIN_PER_TREE = 3;
/** Reposição da resina da árvore (ms), só longe do jogador. */
export const RESIN_RESPAWN_MS = 8 * 60 * 1000;
/** Distância mínima do jogador para a resina repor (m). */
export const RESIN_RESPAWN_MIN_DIST = 25;

export interface ResinTreeState {
  /** Porções já raspadas desta árvore. */
  taken: number;
  /** Epoch ms em que a resina pode repor (0 = tem resina). */
  until: number;
}

export function initialResinTree(): ResinTreeState {
  return { taken: 0, until: 0 };
}

export function normalizeResinTree(raw: unknown): ResinTreeState {
  if (!raw || typeof raw !== 'object') return initialResinTree();
  const data = raw as Partial<ResinTreeState>;
  return {
    taken: typeof data.taken === 'number' && Number.isFinite(data.taken)
      ? Math.max(0, Math.min(RESIN_PER_TREE, Math.floor(data.taken))) : 0,
    until: typeof data.until === 'number' && Number.isFinite(data.until)
      ? Math.max(0, data.until) : 0,
  };
}

/** Porções disponíveis agora; reposição só acontece longe. */
export function resinAvailable(
  state: ResinTreeState, nowMs: number, playerDist: number,
): number {
  if (state.taken < RESIN_PER_TREE) return RESIN_PER_TREE - state.taken;
  if (nowMs >= state.until && playerDist >= RESIN_RESPAWN_MIN_DIST) {
    return RESIN_PER_TREE;
  }
  return 0;
}

/**
 * Raspa uma porção de resina do tronco. Esgotou: agenda a
 * reposição; ela só se materializa com o jogador longe (a
 * fonte não renasce na frente dele).
 */
export function harvestResin(
  state: ResinTreeState, nowMs: number, playerDist: number,
): boolean {
  if (state.taken >= RESIN_PER_TREE
    && nowMs >= state.until && playerDist >= RESIN_RESPAWN_MIN_DIST) {
    state.taken = 0;
    state.until = 0;
  }
  if (state.taken >= RESIN_PER_TREE) return false;
  state.taken++;
  if (state.taken >= RESIN_PER_TREE) {
    state.until = nowMs + RESIN_RESPAWN_MS;
  }
  return true;
}

// --- Destilador primitivo -------------------------------------------
/** Resinas por fornada (uma fornada = um recipiente cheio). */
export const RESIN_PER_BATCH = 3;
/** Segundos de destilação por fornada. */
export const DISTILL_SECONDS = 60;
/** Resina guardada no destilador (teto). */
export const DISTILLER_RESIN_CAP = 9;
/** Lenha seca guardada para aquecer (teto); 1 por fornada. */
export const DISTILLER_HEAT_CAP = 3;
/** Recipientes cheios prontos esperando coleta (teto). */
export const DISTILLER_READY_CAP = 3;

export interface DistillerState {
  resin: number;
  /** Lenha seca de aquecimento guardada. */
  heat: number;
  /** Recipientes cheios prontos para coletar. */
  ready: number;
  /** Segundos restantes da fornada; null = destilador livre. */
  distilling: number | null;
}

export function initialDistiller(): DistillerState {
  return { resin: 0, heat: 0, ready: 0, distilling: null };
}

export function normalizeDistiller(raw: unknown): DistillerState {
  if (!raw || typeof raw !== 'object') return initialDistiller();
  const data = raw as Partial<DistillerState>;
  const num = (value: unknown, cap: number): number =>
    typeof value === 'number' && Number.isFinite(value)
      ? Math.max(0, Math.min(cap, Math.floor(value))) : 0;
  return {
    resin: num(data.resin, DISTILLER_RESIN_CAP),
    heat: num(data.heat, DISTILLER_HEAT_CAP),
    ready: num(data.ready, DISTILLER_READY_CAP),
    distilling: typeof data.distilling === 'number'
      && Number.isFinite(data.distilling) && data.distilling > 0
      ? Math.min(DISTILL_SECONDS, data.distilling) : null,
  };
}

/** Começa uma fornada: consome resina e a lenha de aquecimento. */
export function startDistilling(state: DistillerState): boolean {
  if (state.distilling !== null) return false;
  if (state.ready >= DISTILLER_READY_CAP) return false;
  if (state.resin < RESIN_PER_BATCH || state.heat < 1) return false;
  state.resin -= RESIN_PER_BATCH;
  state.heat -= 1;
  state.distilling = DISTILL_SECONDS;
  return true;
}

/**
 * Tempo passa no destilador: fornada pronta vira recipiente
 * cheio guardado. `bubbling` marca o borbulhar audível da
 * fornada em curso (o som nasce do processo real, com
 * resfriamento de quem chama — nunca de temporizador solto).
 */
export function advanceDistiller(
  state: DistillerState, dt: number,
): { finished: boolean; bubbling: boolean } {
  if (state.distilling === null || dt <= 0) {
    return { finished: false, bubbling: false };
  }
  state.distilling -= dt;
  if (state.distilling > 0) return { finished: false, bubbling: true };
  state.distilling = null;
  state.ready = Math.min(DISTILLER_READY_CAP, state.ready + 1);
  return { finished: true, bubbling: false };
}

// --- Recipiente, tanque do barco e consumo --------------------------
/** Unidades de refinado num recipiente cheio. */
export const CONTAINER_FUEL_UNITS = 10;
/** Capacidade do tanque de refinado do barco a motor. */
export const BOAT_TANK_CAPACITY = 40;
/**
 * Refinado rende mais que lenha: a mesma alavanca consome esta
 * fração (em unidades/s) da taxa da caldeira a lenha (s/s).
 * Um recipiente (10 un.) dura ~3× uma madeira (90 s de caldeira)
 * na mesma alavanca.
 */
export const REFINED_RATE_FACTOR = 0.022;
/** Refinado anda melhor: velocidade-alvo ×1,18 sobre a lenha. */
export const REFINED_POWER = 1.18;

export function normalizeRefined(raw: unknown): number {
  return typeof raw === 'number' && Number.isFinite(raw)
    ? Math.max(0, Math.min(BOAT_TANK_CAPACITY, raw)) : 0;
}

/** Percentual legível do tanque (0–100, inteiro). */
export function tankPercent(refined: number): number {
  return Math.round(
    (normalizeRefined(refined) / BOAT_TANK_CAPACITY) * 100,
  );
}

/**
 * Despeja um recipiente cheio no tanque. O recipiente é uma
 * unidade inteira da mochila, então só despeja se couber
 * inteiro — tanque quase cheio recusa sem consumir nada (nada
 * de despejo parcial duplicando combustível).
 */
export function pourContainerIntoTank(refined: number): {
  refined: number; poured: number; emptied: boolean;
} {
  const current = normalizeRefined(refined);
  if (BOAT_TANK_CAPACITY - current < CONTAINER_FUEL_UNITS) {
    return { refined: current, poured: 0, emptied: false };
  }
  return {
    refined: current + CONTAINER_FUEL_UNITS,
    poured: CONTAINER_FUEL_UNITS,
    emptied: true,
  };
}

export type MotorFuelSource = 'refinado' | 'lenha' | 'nenhum';

export interface MotorTank {
  /** Segundos de lenha na caldeira (sistema que já existia). */
  woodSeconds: number;
  /** Unidades de refinado no tanque. */
  refined: number;
}

/**
 * Fonte vigente do motor: refinado primeiro (rende mais e anda
 * melhor), lenha da caldeira como reserva — a caldeira continua
 * funcionando exatamente como antes sem refinado.
 */
export function motorFuelSource(tank: MotorTank): MotorFuelSource {
  if (normalizeRefined(tank.refined) > 0) return 'refinado';
  if (tank.woodSeconds > 0) return 'lenha';
  return 'nenhum';
}

/** Potência vigente: refinado empurra mais que lenha. */
export function motorPower(tank: MotorTank, creative = false): number {
  return creative || motorFuelSource(tank) === 'refinado'
    ? REFINED_POWER : 1;
}

/**
 * Um passo de consumo do motor andando: debita da fonte vigente
 * conforme a alavanca/velocidade (mesma curva da lenha). No
 * criativo nada consome. Devolve a fonte que pagou o passo e se
 * ela acabou neste passo (para o aviso nascer do evento real).
 */
export function consumeMotorFuel(
  tank: MotorTank,
  level: MotorThrottleLevel,
  speed: number,
  dt: number,
  creative = false,
): { source: MotorFuelSource; emptied: boolean } {
  const source = motorFuelSource(tank);
  if (creative || dt <= 0 || level === 0 || source === 'nenhum') {
    return { source, emptied: false };
  }
  const rate = motorFuelRate(level, speed);
  if (source === 'refinado') {
    tank.refined = Math.max(
      0, normalizeRefined(tank.refined) - dt * rate * REFINED_RATE_FACTOR,
    );
    return { source, emptied: tank.refined <= 0 };
  }
  tank.woodSeconds = Math.max(0, tank.woodSeconds - dt * rate);
  return { source, emptied: tank.woodSeconds <= 0 };
}

// --- Navios do porto: tanque roubável -------------------------------
/** Navios atracados no porto da vila: dois cascos do modelo
 * importado (v14), duplicado na v26 por decisão do Thiago —
 * os anteriores foram removidos. */
export const SHIP_COUNT = 2;
/** Capacidade do tanque de cada navio (unidades). */
export const SHIP_TANK_CAPACITY = 60;
/** Reposição do tanque do navio: unidades por segundo real. */
export const SHIP_REFILL_PER_SECOND = 60 / (20 * 60);
/** Alarme (sino + luzes) após roubar, em ms reais. */
export const SHIP_ALARM_MS = 45 * 1000;

export interface ShipTank {
  level: number;
  /** Total já roubado deste navio (marca persistida). */
  stolenTotal: number;
  /** Epoch ms do último roubo (0 = nunca). */
  lastTheftAt: number;
  /**
   * Navio fora desta ilha (pilotado para a outra, v3): a vila
   * não renasce outro no lugar enquanto ele estiver fora.
   */
  away?: boolean;
  /** Navio consumido/desmontado: não renasce nem repõe. */
  destroyed?: boolean;
}

export interface ShipTanksState {
  ships: ShipTank[];
  /** Epoch ms até quando o alarme do porto fica aceso/tocando. */
  alarmUntil: number;
  /** Epoch ms da última contabilidade de reposição. */
  updatedAt: number;
}

export function initialShipTanks(nowMs = 0): ShipTanksState {
  return {
    ships: Array.from({ length: SHIP_COUNT }, () => ({
      level: SHIP_TANK_CAPACITY, stolenTotal: 0, lastTheftAt: 0,
      away: false, destroyed: false,
    })),
    alarmUntil: 0,
    updatedAt: nowMs,
  };
}

/**
 * Migração/normalização: save antigo (sem o campo) nasce com os
 * navios cheios e sem marca de roubo; save novo volta exato,
 * com níveis/totais limitados às capacidades. Save da v14–v25
 * tinha três tanques (dois navios anteriores + importado no
 * índice 2): o importado vira o navio 0 com tanque/marca/fora/
 * destruído dele, e o duplicado nasce cheio no índice 1 (v26).
 */
export function normalizeShipTanks(
  raw: unknown, nowMs = 0,
): ShipTanksState {
  const base = initialShipTanks(nowMs);
  if (!raw || typeof raw !== 'object') return base;
  const data = raw as Partial<ShipTanksState>;
  const rawShips = Array.isArray(data.ships) ? data.ships : [];
  const ships = rawShips.length >= 3
    ? [rawShips[2], undefined]
    : rawShips;
  base.ships = base.ships.map((fallback, i) => {
    const ship = ships[i] as Partial<ShipTank> | undefined;
    if (!ship || typeof ship !== 'object') return fallback;
    const num = (value: unknown, cap: number): number =>
      typeof value === 'number' && Number.isFinite(value)
        ? Math.max(0, Math.min(cap, value)) : 0;
    return {
      level: typeof ship.level === 'number' && Number.isFinite(ship.level)
        ? num(ship.level, SHIP_TANK_CAPACITY) : SHIP_TANK_CAPACITY,
      stolenTotal: num(ship.stolenTotal, Number.MAX_SAFE_INTEGER),
      lastTheftAt: num(ship.lastTheftAt, Number.MAX_SAFE_INTEGER),
      away: ship.away === true,
      destroyed: ship.destroyed === true,
    };
  });
  base.alarmUntil = typeof data.alarmUntil === 'number'
    && Number.isFinite(data.alarmUntil)
    ? Math.max(0, data.alarmUntil) : 0;
  base.updatedAt = typeof data.updatedAt === 'number'
    && Number.isFinite(data.updatedAt) && data.updatedAt > 0
    ? data.updatedAt : nowMs;
  return base;
}

/**
 * Reposição lenta do tanque dos navios pelo tempo real passado
 * (inclusive fora do jogo e na outra ilha): durante o alarme a
 * reposição pausa — consequência do roubo sem NPC.
 */
export function advanceShipTanks(
  state: ShipTanksState, nowMs: number,
): ShipTanksState {
  if (nowMs <= state.updatedAt) return state;
  let refillFrom = state.updatedAt;
  if (state.alarmUntil > refillFrom) {
    refillFrom = Math.min(nowMs, state.alarmUntil);
  }
  const seconds = Math.max(0, (nowMs - refillFrom) / 1000);
  if (seconds > 0) {
    for (const ship of state.ships) {
      if (ship.destroyed) continue;
      ship.level = Math.min(
        SHIP_TANK_CAPACITY,
        ship.level + seconds * SHIP_REFILL_PER_SECOND,
      );
    }
  }
  state.updatedAt = nowMs;
  return state;
}

export function shipAlarmActive(
  state: ShipTanksState, nowMs: number,
): boolean {
  return nowMs < state.alarmUntil;
}

/**
 * Rouba um recipiente cheio do tanque do navio: sai o que
 * houver (até um recipiente), o tanque baixa, a marca fica e o
 * alarme do porto dispara/renova. No criativo enche sem baixar
 * o tanque nem disparar alarme (testar não consome nem pune).
 */
export function stealShipFuel(
  state: ShipTanksState,
  shipIndex: number,
  nowMs: number,
  creative = false,
): { ok: boolean; amount: number; alarm: boolean } {
  advanceShipTanks(state, nowMs);
  const ship = state.ships[shipIndex];
  if (!ship || ship.destroyed) return { ok: false, amount: 0, alarm: false };
  if (creative) {
    return { ok: true, amount: CONTAINER_FUEL_UNITS, alarm: false };
  }
  // Recipiente enche inteiro ou não enche: tanque abaixo de um
  // recipiente está quase vazio e repondo — nada de meio item.
  if (ship.level < CONTAINER_FUEL_UNITS) {
    return { ok: false, amount: 0, alarm: false };
  }
  const amount = CONTAINER_FUEL_UNITS;
  ship.level -= amount;
  ship.stolenTotal += amount;
  ship.lastTheftAt = nowMs;
  state.alarmUntil = nowMs + SHIP_ALARM_MS;
  state.updatedAt = nowMs;
  return { ok: true, amount, alarm: true };
}

/**
 * Consumo do motor do navio pilotado (v3): debita do tanque
 * dele mesmo, na mesma curva de alavanca/velocidade do barco a
 * motor, em unidades de refinado. Escolha declarada: na máxima
 * um tanque cheio (60) dura ~8 min; na lenta, ~20 min. Criativo
 * e neutro não consomem; acabou, só resta a inércia.
 */
export const SHIP_ENGINE_RATE_FACTOR = 0.055;

export function consumeShipFuel(
  state: ShipTanksState,
  shipIndex: number,
  level: MotorThrottleLevel,
  speed: number,
  dt: number,
  creative = false,
): { fueled: boolean; emptied: boolean; level: number } {
  const ship = state.ships[shipIndex];
  if (!ship || ship.destroyed) return { fueled: false, emptied: false, level: 0 };
  if (creative) return { fueled: true, emptied: false, level: ship.level };
  if (dt <= 0 || level === 0) {
    return { fueled: ship.level > 0, emptied: false, level: ship.level };
  }
  if (ship.level <= 0) return { fueled: false, emptied: false, level: 0 };
  const rate = motorFuelRate(level, speed, 'navio') * SHIP_ENGINE_RATE_FACTOR;
  ship.level = Math.max(0, ship.level - rate * dt);
  return { fueled: true, emptied: ship.level <= 0, level: ship.level };
}
