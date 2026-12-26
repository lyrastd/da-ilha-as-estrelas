/**
 * Modo criativo para testes (Camada 6 · v3) — lógica pura.
 *
 * O criativo tem namespace de save próprio: jogador, as duas
 * ilhas e a ilha ativa são chaves separadas das do progresso
 * normal. Ligar/desligar pelo menu recarrega o jogo já no
 * namespace certo, então nenhum dos dois saves sobrescreve o
 * outro — e "novo jogo"/"recomeçar" só apaga o modo vigente.
 */

export const CREATIVE_MODE_KEY = 'da-ilha-as-estrelas-modo-criativo-v3';

/** Estoque mínimo de cada item empilhável no criativo. */
export const CREATIVE_STOCK = 99;

/** Janela do duplo toque no espaço para ligar/desligar o voo. */
export const CREATIVE_DOUBLE_TAP_MS = 340;

export interface CreativeSaveKeys {
  activeIsland: string;
  shared: string;
  islands: { origem: string; vila: string };
  legacy: readonly string[];
}

/**
 * Chaves de save do modo: normal é exatamente o que já existia;
 * criativo é um conjunto disjunto, sem legado para migrar (o
 * progresso normal nunca entra nem sai do criativo).
 */
export function creativeSaveKeys(creative: boolean): CreativeSaveKeys {
  if (!creative) {
    return {
      activeIsland: 'da-ilha-as-estrelas-ilha-ativa-v14',
      shared: 'da-ilha-as-estrelas-jogador-v14',
      islands: {
        origem: 'da-ilha-as-estrelas-ilha-origem-v14',
        vila: 'da-ilha-as-estrelas-ilha-vila-v14',
      },
      legacy: [
        'da-ilha-as-estrelas-camada3-v1',
        'da-ilha-as-estrelas-camada2-v1',
      ],
    };
  }
  return {
    activeIsland: 'da-ilha-as-estrelas-criativo-ilha-ativa-v3',
    shared: 'da-ilha-as-estrelas-criativo-jogador-v3',
    islands: {
      origem: 'da-ilha-as-estrelas-criativo-ilha-origem-v3',
      vila: 'da-ilha-as-estrelas-criativo-ilha-vila-v3',
    },
    legacy: [],
  };
}

interface StorageLike {
  getItem(key: string): string | null;
}

/** Modo guardado no navegador; sem storage, jogo normal. */
export function readCreativeMode(storage?: StorageLike | null): boolean {
  try {
    const store = storage
      ?? (typeof window === 'undefined' ? null : window.localStorage);
    return store?.getItem(CREATIVE_MODE_KEY) === '1';
  } catch {
    return false;
  }
}

/** Duplo toque rápido: segundo toque dentro da janela do primeiro. */
export function isDoubleTap(
  previousMs: number,
  nowMs: number,
  windowMs: number = CREATIVE_DOUBLE_TAP_MS,
): boolean {
  return previousMs > 0 && nowMs >= previousMs
    && nowMs - previousMs <= windowMs;
}

/** Velocidade horizontal do voo: Shift é o turbo de teste. */
export function creativeFlightSpeed(fast: boolean): number {
  return fast ? 22 : 10.5;
}

/** Velocidade vertical alvo do voo (subir/descer, turbo dobra). */
export function creativeFlightVerticalVelocity(
  up: boolean,
  down: boolean,
  fast: boolean,
): number {
  return ((up ? 1 : 0) - (down ? 1 : 0)) * (fast ? 16 : 8);
}

/** Estoque criativo nunca cai abaixo do mínimo liberado. */
export function creativeStockValue(current: number): number {
  return Math.max(
    CREATIVE_STOCK,
    Number.isFinite(current) ? Math.floor(current) : 0,
  );
}
