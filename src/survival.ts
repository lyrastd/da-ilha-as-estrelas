/**
 * Camada 6 · Parte 1 — fome, sede e fraqueza.
 *
 * Lógica pura e testável: a necessidade só nasce depois das fontes
 * (animais, pesca, fruta, fogueira/espeto/tripé e concha). Tempo e
 * esforço consomem; comida e água recuperam. Crua tem risco real,
 * queimada rende menos e também faz mal. O corpo avisa em etapas —
 * barriga, sede, fraqueza, velocidade menor e tremor de mira — antes
 * de qualquer desmaio. Não há morte seca sem aviso.
 */

export type FoodId =
  | 'fruta' | 'fruta_dourada' | 'flor'
  | 'carne_crua' | 'carne_assada' | 'carne_queimada'
  | 'peixe' | 'peixe_assado';

export type DrinkKind = 'concha-doce' | 'concha-salgada' | 'fonte';

export interface SurvivalState {
  /** 0 = faminto, 100 = saciado. */
  hunger: number;
  /** 0 = desidratado, 100 = hidratado. */
  thirst: number;
  /** 0 = desmaia, 100 = inteiro. Recupera comendo e bebendo. */
  health: number;
  /** Segundos restantes de mal-estar por comida/água ruim. */
  sickness: number;
  /** Quantas conchas com água da mochila são de água doce. */
  freshShellWater: number;
  /** Relógio interno do ronco da barriga (não é som por timer solto:
   *  só anda enquanto a fome está baixa de verdade). */
  stomachT: number;
}

export interface SurvivalEffects {
  /** 0 = inteiro, 1 = no limite. */
  weakness: number;
  /** Multiplicador de velocidade (nunca trava o jogador). */
  speedFactor: number;
  /** Tremor angular da mira, em radianos. */
  aimTremor: number;
  /** Rótulo curto do estado, para HUD/objetivo. */
  label: 'bem' | 'com fome' | 'com sede' | 'fraco' | 'muito fraco' | 'doente';
}

export type SurvivalEvent =
  | 'fome-aviso' | 'fome-critica' | 'sede-aviso' | 'sede-critica'
  | 'barriga' | 'fraqueza' | 'desmaio';

export interface FoodProfile {
  hunger: number;
  thirst: number;
  health: number;
  /** Chance de mal-estar ao comer (0..1). */
  sicknessChance: number;
  /** Duração do mal-estar se ele vier, em segundos. */
  sicknessSeconds: number;
  label: string;
}

/**
 * Quanto cada comida sustenta. Carne assada é refeição; fruta é
 * lanche com água; crua sustenta menos que assada e pode fazer mal;
 * queimada é o pior negócio — pouco sustento, seca a boca e pesa.
 */
export const FOOD_PROFILES: Record<FoodId, FoodProfile> = {
  fruta: {
    hunger: 14, thirst: 5, health: 1,
    sicknessChance: 0, sicknessSeconds: 0, label: 'Fruta',
  },
  fruta_dourada: {
    hunger: 22, thirst: 8, health: 2,
    sicknessChance: 0, sicknessSeconds: 0, label: 'Fruta dourada',
  },
  flor: {
    hunger: 4, thirst: 1, health: 0,
    sicknessChance: 0, sicknessSeconds: 0, label: 'Flor',
  },
  carne_assada: {
    hunger: 42, thirst: -2, health: 5,
    sicknessChance: 0, sicknessSeconds: 0, label: 'Carne assada',
  },
  peixe_assado: {
    hunger: 34, thirst: -1, health: 4,
    sicknessChance: 0, sicknessSeconds: 0, label: 'Peixe assado',
  },
  carne_crua: {
    hunger: 24, thirst: -1, health: -2,
    sicknessChance: 0.42, sicknessSeconds: 150, label: 'Carne crua',
  },
  peixe: {
    hunger: 20, thirst: 1, health: -1,
    sicknessChance: 0.28, sicknessSeconds: 120, label: 'Peixe cru',
  },
  carne_queimada: {
    hunger: 12, thirst: -6, health: -3,
    sicknessChance: 0.18, sicknessSeconds: 90, label: 'Carne queimada',
  },
};

export const DRINK_PROFILES: Record<DrinkKind, {
  thirst: number; health: number; sicknessChance: number;
  sicknessSeconds: number; label: string;
}> = {
  'concha-doce': {
    thirst: 34, health: 1, sicknessChance: 0, sicknessSeconds: 0,
    label: 'água doce da concha',
  },
  fonte: {
    thirst: 46, health: 2, sicknessChance: 0, sicknessSeconds: 0,
    label: 'água da fonte',
  },
  // Água do mar molha a boca e cobra depois: sobe um pouco agora,
  // mas o sal puxa a sede de volta e pode dar mal-estar.
  'concha-salgada': {
    thirst: 9, health: -2, sicknessChance: 0.22, sicknessSeconds: 90,
    label: 'água salgada da concha',
  },
};

/** Taxas-base por segundo parado (esforço multiplica). */
export const SURVIVAL_RATES = {
  /** Fome cheia → vazia em ~36 min parado. */
  hungerPerSecond: 100 / (36 * 60),
  /** Sede cheia → vazia em ~24 min parado. */
  thirstPerSecond: 100 / (24 * 60),
  /** Esforço máximo (correr/nadar/carregar) acelera nesta razão. */
  hungerEffort: 0.85,
  thirstEffort: 1.0,
} as const;

const clamp100 = (value: number): number =>
  Math.max(0, Math.min(100, Number.isFinite(value) ? value : 100));

export function initialSurvival(): SurvivalState {
  return {
    hunger: 82,
    thirst: 78,
    health: 100,
    sickness: 0,
    freshShellWater: 0,
    stomachT: 0,
  };
}

/** Migra save antigo (sem o campo) sem punir quem já jogava. */
export function normalizeSurvival(raw: unknown): SurvivalState {
  if (!raw || typeof raw !== 'object') return initialSurvival();
  const data = raw as Partial<SurvivalState>;
  return {
    hunger: clamp100(data.hunger ?? 82),
    thirst: clamp100(data.thirst ?? 78),
    health: Math.max(1, clamp100(data.health ?? 100)),
    sickness: Math.max(0, Math.min(900,
      Number.isFinite(data.sickness) ? data.sickness! : 0)),
    freshShellWater: Math.max(0, Math.min(99,
      Math.floor(Number.isFinite(data.freshShellWater)
        ? data.freshShellWater! : 0))),
    stomachT: Math.max(0, Math.min(120,
      Number.isFinite(data.stomachT) ? data.stomachT! : 0)),
  };
}

export function isFoodId(id: string): id is FoodId {
  return id in FOOD_PROFILES;
}

/**
 * Efeitos graduais: nada acontece de repente. Acima de ~45 o corpo
 * está bem; abaixo disso a fraqueza cresce suave, a velocidade cai
 * até o piso de 0,58 e a mira treme até ~0,7°. Doença e saúde baixa
 * somam fraqueza sem nunca travar o jogador.
 */
export function survivalEffects(state: SurvivalState): SurvivalEffects {
  const need = Math.min(state.hunger, state.thirst);
  const needWeakness = Math.max(0, (48 - need) / 48);
  const healthWeakness = Math.max(0, (55 - state.health) / 55) * 0.55;
  const sicknessWeakness = state.sickness > 0 ? 0.22 : 0;
  const weakness = Math.min(1,
    needWeakness * 0.92 + healthWeakness + sicknessWeakness);
  const label = state.sickness > 0
    ? 'doente'
    : weakness >= 0.72 ? 'muito fraco'
      : weakness >= 0.34 ? 'fraco'
        : state.thirst < state.hunger && state.thirst < 42 ? 'com sede'
          : state.hunger < 42 ? 'com fome' : 'bem';
  return {
    weakness,
    speedFactor: 1 - weakness * 0.42,
    aimTremor: weakness * weakness * 0.012,
    label,
  };
}

export interface AdvanceInput {
  /** 0 parado, ~0,55 andando, 1 correndo/nadando/carregando pesado. */
  effort: number;
  /** Calor do lugar/hora: 1 normal, até ~1,35 no meio-dia seco. */
  heat?: number;
  /** Embarcado/nadando longe: saúde não zera no meio do mar. */
  cannotCollapse?: boolean;
}

export interface AdvanceResult {
  state: SurvivalState;
  events: SurvivalEvent[];
  effects: SurvivalEffects;
}

/**
 * Avança fome/sede/saúde por `dt` segundos reais de jogo.
 * Avisos nascem da travessia dos limiares (35 e 16), a barriga ronca
 * só com fome baixa e a saúde só cai depois de a necessidade zerar —
 * sempre com aviso antes. Desmaio é evento, não morte: quem chama
 * acorda o jogador num lugar seguro com o mínimo para se recuperar.
 */
export function advanceSurvival(
  state: SurvivalState,
  dt: number,
  input: AdvanceInput,
): AdvanceResult {
  const next: SurvivalState = { ...state };
  const events: SurvivalEvent[] = [];
  if (!(dt > 0)) {
    return { state: next, events, effects: survivalEffects(next) };
  }
  const effort = Math.max(0, Math.min(1.25,
    Number.isFinite(input.effort) ? input.effort : 0));
  const heat = Math.max(0.75, Math.min(1.4,
    Number.isFinite(input.heat) ? input.heat! : 1));
  const sick = next.sickness > 0;
  const beforeHunger = next.hunger;
  const beforeThirst = next.thirst;
  const beforeWeakness = survivalEffects(next).weakness;

  next.hunger = clamp100(next.hunger
    - SURVIVAL_RATES.hungerPerSecond
      * (1 + effort * SURVIVAL_RATES.hungerEffort)
      * (sick ? 1.25 : 1) * dt);
  next.thirst = clamp100(next.thirst
    - SURVIVAL_RATES.thirstPerSecond
      * (1 + effort * SURVIVAL_RATES.thirstEffort)
      * heat * (sick ? 1.35 : 1) * dt);
  next.sickness = Math.max(0, next.sickness - dt);

  const crossed = (before: number, after: number, limit: number) =>
    before > limit && after <= limit;
  if (crossed(beforeHunger, next.hunger, 35)) events.push('fome-aviso');
  if (crossed(beforeHunger, next.hunger, 16)) events.push('fome-critica');
  if (crossed(beforeThirst, next.thirst, 35)) events.push('sede-aviso');
  if (crossed(beforeThirst, next.thirst, 16)) events.push('sede-critica');

  // Barriga: ronca em intervalos irregulares enquanto a fome aperta.
  if (next.hunger < 30) {
    next.stomachT -= dt;
    if (next.stomachT <= 0) {
      events.push('barriga');
      // Intervalo determinístico pelo nível: mais fome, mais seguido.
      next.stomachT = 14 + next.hunger * 0.55;
    }
  } else {
    next.stomachT = Math.min(next.stomachT, 6);
  }

  // Saúde: só cai com necessidade zerada ou doença; recupera devagar
  // quando o corpo está alimentado e hidratado.
  let healthDelta = 0;
  if (next.hunger <= 0) healthDelta -= 0.045;
  if (next.thirst <= 0) healthDelta -= 0.07;
  if (sick) healthDelta -= 0.02;
  if (healthDelta === 0) {
    if (next.hunger > 38 && next.thirst > 38) healthDelta = 0.09;
    else if (next.hunger > 18 && next.thirst > 18) healthDelta = 0.03;
  }
  next.health = clamp100(next.health + healthDelta * dt);
  if (input.cannotCollapse) next.health = Math.max(1, next.health);

  const effects = survivalEffects(next);
  if (beforeWeakness < 0.62 && effects.weakness >= 0.62) {
    events.push('fraqueza');
  }
  if (next.health <= 0 && !input.cannotCollapse) {
    events.push('desmaio');
  }
  return { state: next, events, effects };
}

export interface ConsumeResult {
  state: SurvivalState;
  /** Mal-estar pegou (crua/queimada/água salgada). */
  sickened: boolean;
  hungerDelta: number;
  thirstDelta: number;
}

/** Come um item: recupera pelo perfil e rola o risco do cru/queimado. */
export function eatFood(
  state: SurvivalState,
  food: FoodId,
  roll = Math.random(),
): ConsumeResult {
  const profile = FOOD_PROFILES[food];
  const next: SurvivalState = { ...state };
  const beforeHunger = next.hunger;
  const beforeThirst = next.thirst;
  next.hunger = clamp100(next.hunger + profile.hunger);
  next.thirst = clamp100(next.thirst + profile.thirst);
  next.health = Math.max(1, clamp100(next.health + profile.health));
  const sickened = roll < profile.sicknessChance;
  if (sickened) {
    next.sickness = Math.max(next.sickness, profile.sicknessSeconds);
  }
  if (next.hunger >= 30) next.stomachT = Math.min(next.stomachT, 6);
  return {
    state: next,
    sickened,
    hungerDelta: next.hunger - beforeHunger,
    thirstDelta: next.thirst - beforeThirst,
  };
}

/** Bebe da concha ou da fonte, pelo perfil da água. */
export function drinkWater(
  state: SurvivalState,
  kind: DrinkKind,
  roll = Math.random(),
): ConsumeResult {
  const profile = DRINK_PROFILES[kind];
  const next: SurvivalState = { ...state };
  const beforeThirst = next.thirst;
  next.thirst = clamp100(next.thirst + profile.thirst);
  next.health = Math.max(1, clamp100(next.health + profile.health));
  const sickened = roll < profile.sicknessChance;
  if (sickened) {
    next.sickness = Math.max(next.sickness, profile.sicknessSeconds);
  }
  return {
    state: next,
    sickened,
    hungerDelta: 0,
    thirstDelta: next.thirst - beforeThirst,
  };
}

export interface DamageResult {
  state: SurvivalState;
  /** O golpe zerou o corpo: morte de verdade, não desmaio. */
  died: boolean;
  /** Saúde restante depois do golpe (0–100). */
  health: number;
}

/**
 * Dano de bicho hostil (Camada 6 · v11): morde/fere o corpo
 * direto, sem passar por fome/sede. Diferente do desmaio de
 * fraqueza — que acorda em lugar seguro sem perder nada —,
 * zerar o corpo por ataque é morte: quem chama mostra a tela
 * de morte, aplica a consequência (perde os recursos soltos da
 * mochila; ferramentas, descobertas e construções ficam) e
 * acorda o jogador no abrigo/praia/praça. Comer/beber antes
 * não salva de mordida: saúde é o corpo, não o estômago.
 */
export function applyAnimalDamage(
  state: SurvivalState,
  damage: number,
): DamageResult {
  const amount = Math.max(0, Number.isFinite(damage) ? damage : 0);
  const health = Math.max(0, Math.min(100, state.health - amount));
  return {
    state: { ...state, health },
    died: health <= 0,
    health,
  };
}

/**
 * Depois da morte por bicho: acorda machucado e com fome/sede
 * apertadas, mas com o mínimo para se recuperar. A consequência
 * material (recursos soltos perdidos) é de quem chama; aqui é
 * só o corpo voltando.
 */
export function recoverFromDeath(state: SurvivalState): SurvivalState {
  return {
    ...state,
    hunger: Math.max(24, Math.min(state.hunger, 46)),
    thirst: Math.max(28, Math.min(state.thirst, 50)),
    health: 46,
    sickness: 0,
    stomachT: 10,
  };
}

/**
 * Depois do desmaio: acorda fraco, mas vivo e com o mínimo para
 * procurar comida e água. Nada de inventário apagado nem morte seca.
 */
export function recoverFromCollapse(state: SurvivalState): SurvivalState {
  return {
    ...state,
    hunger: Math.max(state.hunger, 20),
    thirst: Math.max(state.thirst, 24),
    health: 38,
    sickness: Math.min(state.sickness, 45),
    stomachT: 8,
  };
}
