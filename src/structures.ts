/**
 * Medidas das construções colocáveis (Camada 6 · v5) — lógica
 * pura, lida pelo visual, pela colisão e pelos testes da mesma
 * fonte.
 */

/**
 * Torre de vigia: plataforma, parapeito e telhado de duas águas
 * ALTO, com a cumeeira no meio e as águas descendo para as
 * bordas. A rotação de cada água tem o sinal que levanta o lado
 * da cumeeira e baixa o beiral — o contrário forma uma calha em
 * V invertido (defeito apontado pelo Thiago).
 *
 * v5: o teto subiu de verdade. Antes o beiral ficava a só
 * ~1,34 m da plataforma (abaixo do olho, a 1,7 m) e quem subia
 * a escada atravessava a água do telhado para entrar. Agora a
 * face de baixo do telhado fica a mais de 2,2 m da plataforma
 * em qualquer ponto dela, inclusive na borda da escada.
 */
export const WATCHTOWER = {
  platformY: 3.22,
  /** Meia-largura da plataforma (piso) nos dois eixos. */
  platformHalf: 1.18,
  /** Meia-largura do parapeito (cerca do topo). */
  guardHalf: 1.1,
  /** Topo do parapeito: ~0,8 m acima da plataforma. */
  guardTopY: 4.02,
  /** Meia-largura da abertura do parapeito onde a escada chega. */
  ladderOpeningHalf: 0.68,
  /** Centro de cada água do telhado (Y e |Z| locais). */
  roofCenterY: 5.72,
  roofCenterZ: 0.8,
  roofWidth: 3.1,
  roofDepth: 1.95,
  roofThickness: 0.09,
  /** Inclinação de cada água (rad); sinal aplicado por lado. */
  roofSlope: 0.5,
  /** Topo dos apoios que seguram a cumeeira. */
  ridgeSupportY: 6.11,
  /** Altura total para o impostor de longe. */
  billboardHeight: 6.34,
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

/**
 * Altura da face de BAIXO do telhado sobre o ponto local z
 * (a cumeeira corre em X, no meio). É a altura que a cabeça de
 * quem está na plataforma/escada não pode alcançar.
 */
export function watchtowerRoofUndersideY(z: number): number {
  const slope = Math.tan(WATCHTOWER.roofSlope);
  const centerY = WATCHTOWER.roofCenterY
    - slope * (Math.abs(z) - WATCHTOWER.roofCenterZ);
  return centerY
    - (WATCHTOWER.roofThickness / 2) / Math.cos(WATCHTOWER.roofSlope);
}

/** Folga livre sobre os pés na plataforma, no ponto local z. */
export function watchtowerHeadClearance(z: number): number {
  return watchtowerRoofUndersideY(z) - WATCHTOWER.platformY;
}

/**
 * Apoio guiado da escada (v6): rampa contínua do pé da escada
 * (z local 2,02, no chão) até a borda da plataforma (z 1,18,
 * platformY). Degrau a degrau, correndo com quadro longo o
 * passo pulava o apoio alcançável e atravessava a escada; a
 * rampa lê a mesma subida em qualquer velocidade e o jogador
 * é subdividido em subpassos curtos (player.ts).
 */
export function watchtowerLadderSupportY(lz: number): number | null {
  const footZ = 2.02;
  const topZ = WATCHTOWER.platformHalf;
  if (lz < topZ - 0.16 || lz > footZ) return null;
  const t = Math.min(1, Math.max(0, (footZ - lz) / (footZ - topZ)));
  return t * WATCHTOWER.platformY;
}

/** Degraus da escada da frente: topo e z local de cada um. */
export function watchtowerLadderSteps(): Array<{ topY: number; z: number }> {
  const steps: Array<{ topY: number; z: number }> = [];
  for (let step = 0; step < 6; step++) {
    steps.push({ topY: 0.52 + step * 0.45, z: 1.72 - step * 0.16 });
  }
  return steps;
}

/** Colisor local do parapeito (antes de girar/mover a torre). */
export interface WatchtowerGuardCollider {
  lx: number;
  lz: number;
  radius: number;
  /** Só bloqueia corpo que alcança esta faixa vertical. */
  bottomY: number;
  topY: number;
}

/**
 * Parapeito da torre (v5): cerca em volta da plataforma com
 * abertura SÓ onde a escada chega (frente, +Z, no meio). Quem
 * sobe entra pela abertura e o parapeito do fundo/lados para o
 * passo — não passa direto nem cai do topo andando. A faixa
 * vertical começa na plataforma: no chão, embaixo da torre, o
 * parapeito não vira parede invisível.
 */
export function watchtowerGuardColliders(): WatchtowerGuardCollider[] {
  const out: WatchtowerGuardCollider[] = [];
  const half = WATCHTOWER.guardHalf;
  const radius = 0.14;
  const push = (lx: number, lz: number): void => {
    out.push({
      lx, lz, radius,
      bottomY: WATCHTOWER.platformY,
      topY: WATCHTOWER.guardTopY,
    });
  };
  // Fundo e lados fechados.
  for (let t = -half; t <= half + 0.001; t += 0.27) {
    push(t, -half);
    push(-half, t);
    push(half, t);
  }
  // Frente: só os trechos fora da abertura da escada.
  for (const side of [-1, 1]) {
    for (let t = 0.81; t <= half + 0.001; t += 0.27) {
      push(side * t, half);
    }
  }
  return out;
}
