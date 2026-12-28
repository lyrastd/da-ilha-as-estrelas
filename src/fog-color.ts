import { clamp, lerp, smoothstep } from './noise';

/**
 * Cor dominante da névoa (Camada 7 · v28, desenho do Thiago):
 * em vez de esbranquiçar sempre para a mesma cor clara, a névoa
 * de distância toma gradualmente a cor dominante da área que
 * ela cobre na vista — mar puxa para o azul, mata para o verde,
 * areia para o quente, céu para o horizonte da hora.
 *
 * Lógica pura, sem Three.js: quem chama (main) amostra a área à
 * frente com os dados do mundo (terreno, mata, mar e céu, sem
 * ler pixel da tela — a própria névoa nunca contamina a
 * amostra nem há leitura de volta da GPU) e aqui ficam a média
 * ponderada, a mistura com a cor base da paleta e a suavização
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

/** Quanto da cor dominante entra na névoa (resto é a paleta). */
export const FOG_DOMINANT_STRENGTH = 0.62;
/** Constante de tempo (s) da cor vigente rumo ao alvo. */
export const FOG_DOMINANT_TAU = 6;
/** Pedaço que o alvo aceito anda rumo a cada amostra nova. */
export const FOG_TARGET_ACCEPT = 0.18;
/** Teto da mudança da cor vigente (distância RGB por segundo). */
export const FOG_MAX_COLOR_RATE = 0.045;
/** Intervalo (s) entre avaliações da cor dominante. */
export const FOG_SAMPLE_INTERVAL = 0.4;

const clampRgb = (rgb: FogRgb): FogRgb => [
  clamp(rgb[0], 0, 1), clamp(rgb[1], 0, 1), clamp(rgb[2], 0, 1),
];

/**
 * Peso de uma amostra da área: manda mais o que a névoa já
 * cobre (distância entre onde ela começa e onde fecha) e o
 * centro da vista; encostado na câmera quase não conta, porque
 * ali a névoa nem aparece.
 */
export function fogSampleWeight(
  distance: number,
  fogNear: number,
  fogFar: number,
  angularWeight = 1,
): number {
  const covered = smoothstep(
    Math.max(1, fogNear), Math.max(fogNear + 1, fogFar), distance,
  );
  const nearFactor = clamp((distance - 4) / 18, 0.12, 1);
  return Math.max(0, angularWeight) * nearFactor * (0.22 + 0.78 * covered);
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
 * Cor final da névoa: a dominante manda no matiz, a paleta da
 * hora segura a claridade — perspectiva aérea clareia, não
 * pinta a paisagem de verde/mar saturado.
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
