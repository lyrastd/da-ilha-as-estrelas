import { clamp, lerp } from './noise';

/**
 * Cor dominante da névoa (Camada 7 · v28, correção do Thiago
 * na v29): em vez de esbranquiçar sempre para a mesma cor
 * clara, a névoa de distância toma gradualmente a cor
 * ORIGINAL do corpo que ela ofusca — mar puxa para o azul,
 * mata para o verde, areia para o quente. Céu e horizonte
 * claro NÃO entram na avaliação: raio que não acerta corpo
 * nenhum é descartado, senão o horizonte dominava e a névoa
 * voltava a ficar branca.
 *
 * Lógica pura, sem Three.js: quem chama (main) amostra só os
 * corpos à frente com os dados do mundo (terreno, mata e mar,
 * sem ler pixel da tela — a própria névoa nunca contamina a
 * amostra nem há leitura de volta da GPU) e aqui ficam a média
 * ponderada pela fração ofuscada de cada corpo e a suavização
 * anti-oscilação em duas etapas: o alvo aceito anda só um
 * pedaço rumo a cada amostra nova e a cor vigente persegue o
 * alvo com constante de tempo bem longa e teto de velocidade
 * de mudança. A própria cor da névoa muda gradualmente, sem
 * salto quando a dominante percebida muda de repente (virar a
 * cabeça do mar para a mata, por exemplo) — a ideia é
 * disfarçar a própria névoa, não anunciar a troca.
 */
export type FogRgb = [number, number, number];

export interface FogSample {
  color: FogRgb;
  weight: number;
}

/** A cor do corpo ofuscado vale inteira, sem paleta clara. */
export const FOG_DOMINANT_STRENGTH = 1;
/** Constante de tempo (s) da cor vigente rumo ao alvo. */
export const FOG_DOMINANT_TAU = 6;
/** Pedaço que o alvo aceito anda rumo a cada amostra nova. */
export const FOG_TARGET_ACCEPT = 0.18;
/** Teto da mudança da cor vigente (distância RGB por segundo). */
export const FOG_MAX_COLOR_RATE = 0.045;
/** Intervalo (s) entre avaliações da cor dominante. */
export const FOG_SAMPLE_INTERVAL = 0.8;

const clampRgb = (rgb: FogRgb): FogRgb => [
  clamp(rgb[0], 0, 1), clamp(rgb[1], 0, 1), clamp(rgb[2], 0, 1),
];

/**
 * Peso de uma amostra: a fração do corpo que a névoa de fato
 * ofusca naquela distância (0 antes de ela começar, 1 onde
 * fecha) vezes o centro da vista. Corpo perto, ainda nítido,
 * não manda na cor da névoa que nem o cobre.
 */
export function fogSampleWeight(
  distance: number,
  fogNear: number,
  fogFar: number,
  angularWeight = 1,
): number {
  const covered = clamp(
    (distance - Math.max(1, fogNear))
      / Math.max(1, fogFar - Math.max(1, fogNear)),
    0, 1,
  );
  return Math.max(0, angularWeight) * covered;
}

/** Cor dominante: média ponderada das amostras da área. */
export function dominantFogColor(
  samples: readonly FogSample[],
): FogRgb | null {
  let total = 0;
  let r = 0;
  let g = 0;
  let b = 0;
  for (const sample of samples) {
    const weight = Math.max(0, sample.weight);
    if (!(weight > 0)) continue;
    total += weight;
    r += sample.color[0] * weight;
    g += sample.color[1] * weight;
    b += sample.color[2] * weight;
  }
  if (!(total > 0)) return null;
  return clampRgb([r / total, g / total, b / total]);
}

/**
 * Cor final da névoa: a cor original do corpo ofuscado, sem
 * mistura com a paleta clara da hora — era essa mistura (e o
 * céu na amostra) que esbranquiçava tudo. A luz da hora já
 * entra na amostra do corpo em quem chama.
 */
export function fogTargetColor(
  base: FogRgb,
  dominant: FogRgb,
  strength = FOG_DOMINANT_STRENGTH,
): FogRgb {
  const t = clamp(strength, 0, 1);
  return clampRgb([
    lerp(base[0], dominant[0], t),
    lerp(base[1], dominant[1], t),
    lerp(base[2], dominant[2], t),
  ]);
}

/**
 * Alvo aceito a partir de uma amostra nova: anda só um pedaço
 * do caminho, para um raio que acerta/erro um pico entre duas
 * avaliações não fazer a cor pular. Sem alvo anterior, a
 * primeira amostra vale inteira (abrir o jogo já na cor certa).
 */
export function acceptFogTarget(
  previous: FogRgb | null,
  raw: FogRgb,
  accept = FOG_TARGET_ACCEPT,
): FogRgb {
  if (!previous) return clampRgb(raw);
  const t = clamp(accept, 0, 1);
  return clampRgb([
    lerp(previous[0], raw[0], t),
    lerp(previous[1], raw[1], t),
    lerp(previous[2], raw[2], t),
  ]);
}

/**
 * Cor vigente perseguindo o alvo: exponencial pela constante
 * de tempo, independente da taxa de quadros, com zona morta
 * para assentar de vez em vez de tremer no último milésimo.
 */
export function smoothFogColor(
  current: FogRgb,
  target: FogRgb,
  dt: number,
  tau = FOG_DOMINANT_TAU,
): FogRgb {
  const distance = Math.hypot(
    target[0] - current[0],
    target[1] - current[1],
    target[2] - current[2],
  );
  if (distance < 0.002) return clampRgb(current);
  const t = 1 - Math.exp(-Math.max(0, dt) / Math.max(0.05, tau));
  // Teto de velocidade: mesmo com o alvo longe (dominante
  // percebida trocou de repente), a cor anda no máximo isto
  // por segundo — mudança brusca nunca, disfarçando a névoa.
  const capped = Math.min(t, (FOG_MAX_COLOR_RATE * Math.max(0, dt)) / distance);
  return clampRgb([
    lerp(current[0], target[0], capped),
    lerp(current[1], target[1], capped),
    lerp(current[2], target[2], capped),
  ]);
}
