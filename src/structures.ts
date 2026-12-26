/**
 * Medidas das construções colocáveis (Camada 6 · v4) — lógica
 * pura, lida pelo visual e pelos testes da mesma fonte.
 */

/**
 * Torre de vigia: plataforma, guarda-corpo e telhado de duas
 * águas ALTO, com a cumeeira no meio e as águas descendo para
 * as bordas. A rotação de cada água tem o sinal que levanta o
 * lado da cumeeira e baixa o beiral — o contrário forma uma
 * calha em V invertido (defeito apontado pelo Thiago).
 */
export const WATCHTOWER = {
  platformY: 3.22,
  guardY: 4,
  /** Centro de cada água do telhado (Y e |Z| locais). */
  roofCenterY: 5.03,
  roofCenterZ: 0.8,
  roofWidth: 3.1,
  roofDepth: 1.95,
  roofThickness: 0.09,
  /** Inclinação de cada água (rad); sinal aplicado por lado. */
  roofSlope: 0.5,
  /** Topo dos apoios que seguram a cumeeira. */
  ridgeSupportY: 5.42,
  /** Altura total para o impostor de longe. */
  billboardHeight: 5.65,
} as const;

/** Y das duas bordas de uma água: cumeeira e beiral. */
export function watchtowerRoofEdges(): { ridgeY: number; eaveY: number } {
  const halfRise = Math.sin(WATCHTOWER.roofSlope)
    * (WATCHTOWER.roofDepth / 2);
  return {
    ridgeY: WATCHTOWER.roofCenterY + halfRise,
    eaveY: WATCHTOWER.roofCenterY - halfRise,
  };
}

/**
 * Rotação X de cada água. Lado +Z (frente): rotação positiva
 * baixa a borda +Z (beiral) e levanta a borda da cumeeira;
 * lado −Z é o espelho. Sinal trocado = telhado ao contrário.
 */
export function watchtowerRoofRotationX(side: -1 | 1): number {
  return side * WATCHTOWER.roofSlope;
}
