import { clamp, lerp, smoothstep } from './noise';

/**
 * Fundo do mar por proximidade (Camada 5 · v8).
 *
 * O leito continua existindo como função analítica em qualquer
 * distância — nado, mergulho, peixe e colisão leem a mesma
 * profundidade — mas a GEOMETRIA só é desenhada onde o olho
 * alcança: fora d'água, só o raso perto do jogador; nadando ou
 * submerso, um raio ao redor que desvanece na distância que a
 * água turva já limita. Longe e fundo, quem cobre é a cor da
 * superfície, que fecha com a profundidade antes de o fundo
 * precisar aparecer. Era o defeito visto do alto da ilha: o
 * LOD do terreno desenhava o leito distante em blocos sob a
 * água transparente.
 */

/** Profundidade máxima do leito longe da costa (m abaixo de 0). */
export const SEABED_MAX_DEPTH = 14;

/**
 * Profundidade do leito a `offshore` metros da linha d'água.
 * Perto da costa o perfil é o raso de sempre (areia desce
 * devagar, rocha desce rápido — concha, soterrado na areia rasa
 * e cardume do raso intactos); afastando, o leito continua
 * descendo gradual até o fundo, sem degrau nem platô quadrado.
 */
export function seabedDepth(offshore: number, sandiness: number): number {
  if (offshore <= 0) return 0;
  const sand = clamp(sandiness, 0, 1);
  // Raso costeiro: mesma curva de antes, saturando aos ~28 m
  // para a descida longa assumir sem quina.
  const shallow = (0.16 + 0.26 * (1 - sand))
    * Math.pow(Math.min(offshore, 28), 0.82);
  // Descida longa: começa ainda no raso e só fecha longe, então
  // a cor da água já fechou quando o fundo some de vista.
  const deepening = smoothstep(16, 105, offshore) * 9.8;
  return Math.min(SEABED_MAX_DEPTH, shallow + deepening);
}

/**
 * Faixa de desvanecimento do leito (m da câmera): fora d'água
 * o fundo some antes de virar bloco distante; submerso some
 * dentro da névoa da água (far 55), sem nascimento percebido.
 * `amount`: 0 fora d'água, ~0,35 nadando na superfície,
 * 1 submerso.
 */
export function seabedFadeRange(amount: number): { near: number; far: number } {
  const t = clamp(amount, 0, 1);
  return { near: lerp(36, 23, t), far: lerp(62, 51, t) };
}

/**
 * Um bloco de leito entra no desenho? Fora d'água só bloco com
 * algum raso visível (topo acima de −4,8 m) e perto do jogador;
 * dentro d'água o bloco precisa estar a uma distância vertical
 * que a água turva ainda deixa ler. Histerese de 9 m para o
 * bloco não cintilar na fronteira andando/nadando.
 */
export function seabedTileVisible(
  centerDistance: number,
  tileMaxY: number,
  cameraY: number,
  amount: number,
  wasVisible: boolean,
): boolean {
  const { far } = seabedFadeRange(amount);
  const radius = far + 18 + (wasVisible ? 9 : 0);
  if (centerDistance > radius) return false;
  if (amount < 0.2) return tileMaxY > -4.8;
  // Dentro d'água: leito muito abaixo da câmera não se lê;
  // aproximando do fundo (descendo), ele volta a entrar.
  return tileMaxY > cameraY - 21;
}
