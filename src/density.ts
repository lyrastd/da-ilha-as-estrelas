import { CONFIG } from './config';
import { clamp, fbm, smoothstep } from './noise';

/**
 * Campo de densidade da vegetação (pedido do Thiago): regiões
 * naturais — orla limpa de mato, faixa de transição, interior com
 * manchas densas de mata e clareiras entre elas, sem fronteira dura.
 *
 * Combina duas coisas suaves:
 * - altura do terreno (distância da costa na prática): abaixo de
 *   ~1,6 m é orla/praia, sem mato; a vegetação entra aos poucos até
 *   ~3,4 m e o meio da ilha fica livre para adensar;
 * - ruído de baixa frequência (manchas de ~40–60 m): onde o ruído
 *   sobe vira mata fechada, onde desce vira clareira com poucas
 *   árvores e pouco mato. Dois ruídos deslocados — um para árvores,
 *   outro para mato — fazem regiões com pouca árvore mas com mato,
 *   e regiões sem quase nada, como na natureza.
 *
 * Tudo determinístico pela seed. O valor devolvido é a probabilidade
 * de um candidato nascer naquele ponto (0–1); quem sorteia usa
 * rejeição suave, então a contagem total não muda — só redistribui.
 */

/** Clareira forçada (spawn, naufrágio, cabana, caverna). */
export interface Clearing {
  x: number;
  z: number;
  /** Raio onde nada nasce; a borda volta suave até radius + feather. */
  radius: number;
  feather?: number;
}

/** Fator de orla: 0 na praia, 1 no interior. */
export function shoreFactor(height: number): number {
  return smoothstep(1.55, 3.4, height);
}

/**
 * Mancha de mata em (x,z): 0 = clareira aberta, 1 = mata fechada.
 * Ruído de baixa frequência com contraste reforçado para as regiões
 * lerem como regiões, não como salpico uniforme.
 */
export function forestPatch(x: number, z: number): number {
  const n = fbm(x * 0.017 + 13.7, z * 0.017 - 4.2, CONFIG.seed ^ 0xde51, 3);
  return smoothstep(0.34, 0.68, n);
}

/** Mancha de mato: ruído próprio, deslocado do das árvores. */
export function brushPatch(x: number, z: number): number {
  const n = fbm(x * 0.021 - 8.4, z * 0.021 + 11.9, CONFIG.seed ^ 0xb705, 3);
  return smoothstep(0.3, 0.7, n);
}

function clearingFactor(x: number, z: number, clearings: readonly Clearing[]): number {
  let factor = 1;
  for (const c of clearings) {
    const dist = Math.hypot(x - c.x, z - c.z);
    const feather = c.feather ?? 5;
    factor = Math.min(factor, smoothstep(c.radius, c.radius + feather, dist));
  }
  return factor;
}

/**
 * Probabilidade de uma árvore nascer em (x,z) com altura `height`.
 * Orla quase sem árvore; interior concentra nas manchas de mata,
 * com um piso baixo para a clareira não virar deserto total.
 */
export function treeDensity(
  x: number,
  z: number,
  height: number,
  clearings: readonly Clearing[] = [],
): number {
  const patch = forestPatch(x, z);
  const density = shoreFactor(height) * (0.05 + 0.95 * patch * patch);
  return clamp(density, 0, 1) * clearingFactor(x, z, clearings);
}

/**
 * Probabilidade de mato (tufos, mato baixo, arbustos, ervas, flores)
 * nascer em (x,z). Orla limpa de verdade; no interior o mato segue a
 * mancha própria e engrossa um pouco sob a mata fechada.
 */
export function brushDensity(
  x: number,
  z: number,
  height: number,
  clearings: readonly Clearing[] = [],
): number {
  const patch = brushPatch(x, z);
  const underForest = 0.75 + 0.25 * forestPatch(x, z);
  const density = shoreFactor(height) * (0.04 + 0.96 * patch) * underForest;
  return clamp(density, 0, 1) * clearingFactor(x, z, clearings);
}

/**
 * Densidade para fonte coletável da flora: acompanha o mato, mas com
 * piso mais alto — clareira continua tendo recurso achável, só mais
 * espaçado. Nunca trava a progressão por falta de fonte numa região.
 */
export function sourceDensity(
  x: number,
  z: number,
  height: number,
  clearings: readonly Clearing[] = [],
): number {
  // O piso vale só para a mancha: orla e clareira forçada continuam
  // valendo inteiras (fonte não nasce na praia nem dentro da cabana).
  const patch = brushPatch(x, z);
  const density = shoreFactor(height) * (0.22 + 0.78 * patch);
  return clamp(density, 0, 1) * clearingFactor(x, z, clearings);
}
