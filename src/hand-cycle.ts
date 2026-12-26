/**
 * Ciclo da mão pelo scroll do mouse (Camada 6 · v4) — lógica pura.
 *
 * Rolar para baixo avança, para cima volta, sempre em roda:
 * ferramentas equipáveis da mochila, concha-recipiente (quando
 * existe) e a mão vazia fazem parte do ciclo — nunca é beco
 * sem saída nem pula a mão vazia.
 */

/** Entrada do ciclo: id da ferramenta, concha ou mão vazia. */
export type HandEntry = string | null;

export const SHELL_HAND_ENTRY = 'concha-recipiente';

/**
 * Próxima entrada do ciclo. `entries` são as equipáveis na
 * ordem da barra (sem a mão vazia, que entra aqui no fim).
 * Direção +1 = scroll para baixo, −1 = para cima.
 */
export function nextHandEntry(
  entries: readonly string[],
  current: HandEntry,
  direction: 1 | -1,
): HandEntry {
  const cycle: HandEntry[] = [...entries, null];
  const index = cycle.indexOf(current);
  const from = index >= 0 ? index : cycle.length - 1;
  const next = (from + direction + cycle.length) % cycle.length;
  return cycle[next];
}

/**
 * Acumulador do scroll: mouse de clique entrega um passo por
 * entalhe; trackpad entrega muitos deltas pequenos que somam
 * até um passo — sem ciclar dez ferramentas num gesto só.
 */
export function wheelSteps(
  accumulated: number,
  deltaY: number,
  deltaMode: number,
): { steps: number; accumulated: number } {
  // deltaMode: 0 = pixel, 1 = linha, 2 = página.
  const pixels = deltaMode === 1 ? deltaY * 33
    : deltaMode === 2 ? deltaY * 400
      : deltaY;
  if (!Number.isFinite(pixels) || pixels === 0) {
    return { steps: 0, accumulated };
  }
  // Mudou de sentido: o resto antigo não cancela o gesto novo.
  const base = Math.sign(pixels) === Math.sign(accumulated)
    ? accumulated : 0;
  // Entalhe do mouse (delta grande de uma vez) é UM passo,
  // nunca dois; trackpad soma deltas pequenos até o passo.
  if (Math.abs(pixels) >= 50) {
    return { steps: Math.sign(pixels), accumulated: 0 };
  }
  const total = base + pixels;
  const threshold = 50;
  const steps = Math.trunc(total / threshold);
  return {
    steps,
    accumulated: steps === 0 ? total : total - steps * threshold,
  };
}
