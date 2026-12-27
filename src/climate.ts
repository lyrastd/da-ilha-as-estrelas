import { clamp, lerp, smoothstep } from './noise';
import { hourOfDay, sunState } from './daynight';

/**
 * Clima estrategicamente leve (Camada 5 · v3/v9/v12): lógica pura.
 *
 * v12: estações de 6 dias de jogo (ano de 24 dias = 4h48 reais),
 * frentes sorteadas por janela de 6 h de jogo (3 min reais) com
 * chances comparadas a clima tropical real — estação úmida chove
 * mais, tarde convectiva aperta, inverno seco alivia — e quatro
 * variações: chuva leve, chuva forte, tempestade com vento e
 * tempestade elétrica (só esta tem relâmpago/raio/trovão).
 *
 * v9: taxa de nebulosidade própria — limpo, parcialmente
 * nublado e nublado se sucedem devagar — e a chuva deixa de
 * ser global: ela é potencial da frente, e só cai sob as
 * nuvens densas (células em sky.ts, cobertura aqui).
 *
 * A névoa deixa de ser um número fixo e vira leitura do tempo:
 * calor tremulando ao meio-dia, poeira dourada no entardecer,
 * umidade baixa à noite perto do mar/mata e chuva cuja cortina
 * fecha a vista por si. O ciclo de chuva é determinístico pelas
 * horas acumuladas do jogo (save/reabrir não sorteia outro céu):
 * fecha, chove, aperta, alivia, passa e a terra seca depois.
 */
export type WeatherPhase =
  | 'limpo' | 'fechando' | 'chuva' | 'aliviando' | 'secando';

/** Variações de tempestade (v12); elétrica é a única com raio. */
export type StormKind =
  | 'nenhuma' | 'chuva-leve' | 'chuva-forte'
  | 'tempestade-vento' | 'tempestade-eletrica';

export type Season = 'primavera' | 'verao' | 'outono' | 'inverno';

/** Estação dura 6 dias de jogo; ano = 24 dias (4h48 reais). */
export const SEASON_DAYS = 6;
export const YEAR_DAYS = SEASON_DAYS * 4;
/** Janela de sorteio da frente: 6 h de jogo = 3 min reais. */
export const FRONT_WINDOW_HOURS = 6;

export interface SeasonState {
  season: Season;
  label: string;
  /** Dia absoluto desde o início (0 = primeiro dia). */
  day: number;
  dayOfYear: number;
  dayInSeason: number;
  /** 0 no começo da estação, 1 no fim (transição suave). */
  progress: number;
  /** Temperatura relativa 0–1 da estação. */
  temperature: number;
  /** Multiplicador do calor tremulando. */
  heatFactor: number;
  /** Cor da vegetação na estação (multiplicador RGB). */
  vegetationTint: [number, number, number];
  /** Atividade leve da fauna: inverno recolhe, verão agita. */
  faunaActivity: number;
}

const SEASONS: readonly {
  season: Season; label: string; temperature: number;
  heatFactor: number; vegetationTint: [number, number, number];
  faunaActivity: number; rainChance: number;
  shares: Record<Exclude<StormKind, 'nenhuma'>, number>;
}[] = [
  { season: 'primavera', label: 'primavera', temperature: 0.62,
    heatFactor: 0.85, vegetationTint: [0.92, 1.08, 0.9],
    faunaActivity: 1.05, rainChance: 0.40,
    shares: { 'chuva-leve': 0.42, 'chuva-forte': 0.28,
      'tempestade-vento': 0.16, 'tempestade-eletrica': 0.14 } },
  { season: 'verao', label: 'verão', temperature: 0.9,
    heatFactor: 1.2, vegetationTint: [0.85, 1.05, 0.78],
    faunaActivity: 1.12, rainChance: 0.56,
    shares: { 'chuva-leve': 0.34, 'chuva-forte': 0.30,
      'tempestade-vento': 0.14, 'tempestade-eletrica': 0.22 } },
  { season: 'outono', label: 'outono', temperature: 0.55,
    heatFactor: 0.7, vegetationTint: [1.12, 0.92, 0.68],
    faunaActivity: 0.95, rainChance: 0.44,
    shares: { 'chuva-leve': 0.44, 'chuva-forte': 0.27,
      'tempestade-vento': 0.19, 'tempestade-eletrica': 0.10 } },
  { season: 'inverno', label: 'inverno', temperature: 0.28,
    heatFactor: 0.35, vegetationTint: [0.88, 0.94, 0.86],
    faunaActivity: 0.82, rainChance: 0.26,
    shares: { 'chuva-leve': 0.56, 'chuva-forte': 0.24,
      'tempestade-vento': 0.15, 'tempestade-eletrica': 0.05 } },
];

/** Estação/dia determinísticos pelas horas acumuladas (save). */
export function seasonAt(totalHours: number): SeasonState {
  const day = Math.max(0, Math.floor(totalHours / 24));
  const dayOfYear = day % YEAR_DAYS;
  const index = Math.floor(dayOfYear / SEASON_DAYS);
  const spec = SEASONS[index];
  const dayInSeason = dayOfYear % SEASON_DAYS;
  const progress = clamp(
    (dayInSeason + hourOfDay(totalHours) / 24) / SEASON_DAYS, 0, 1,
  );
  // Transição suave de cor/temperatura na virada da estação.
  const next = SEASONS[(index + 1) % 4];
  const blend = smoothstep(0.82, 1, progress);
  const mix3 = (a: [number, number, number], b: [number, number, number]):
  [number, number, number] => [
    lerp(a[0], b[0], blend), lerp(a[1], b[1], blend),
    lerp(a[2], b[2], blend),
  ];
  return {
    season: spec.season, label: spec.label, day, dayOfYear,
    dayInSeason, progress,
    temperature: lerp(spec.temperature, next.temperature, blend),
    heatFactor: lerp(spec.heatFactor, next.heatFactor, blend),
    vegetationTint: mix3(spec.vegetationTint, next.vegetationTint),
    faunaActivity: lerp(spec.faunaActivity, next.faunaActivity, blend),
  };
}

/**
 * Chances declaradas (v12), comparadas a clima tropical real e
 * reduzidas ao ritmo do jogo: por janela de 6 h de jogo, chance
 * base da estação × fator da hora (tarde convectiva 14–19h
 * aperta ×1,3; madrugada/manhã aliviam). Condicional é a fatia
 * de cada variação quando chove; absoluta = chuva × fatia.
 */
export function stormChances(season: Season, hour: number): {
  rainChance: number;
  conditional: Record<Exclude<StormKind, 'nenhuma'>, number>;
  absolute: Record<Exclude<StormKind, 'nenhuma'>, number>;
} {
  const spec = SEASONS.find((s) => s.season === season) ?? SEASONS[0];
  const h = hourOfDay(hour);
  const hourFactor = h >= 14 && h < 19 ? 1.3
    : h >= 11 && h < 14 ? 1.1
      : h >= 19 && h < 23 ? 1.0
        : h >= 6 && h < 11 ? 0.8 : 0.9;
  const rainChance = clamp(spec.rainChance * hourFactor, 0, 0.78);
  const conditional = { ...spec.shares };
  const absolute = Object.fromEntries(
    Object.entries(conditional).map(([k, v]) => [k, rainChance * v]),
  ) as Record<Exclude<StormKind, 'nenhuma'>, number>;
  return { rainChance, conditional, absolute };
}

export const STORM_LABELS: Record<StormKind, string> = {
  nenhuma: 'sem chuva',
  'chuva-leve': 'chuva leve',
  'chuva-forte': 'chuva forte',
  'tempestade-vento': 'tempestade com vento',
  'tempestade-eletrica': 'tempestade elétrica',
};

export interface ClimateState {
  phase: WeatherPhase;
  /** Estação/dia vigentes (v12). */
  season: SeasonState;
  /** Variação da frente atual; 'nenhuma' fora de frente. */
  stormKind: StormKind;
  stormLabel: string;
  /** Chance de chuva da janela vigente (declarada, v12). */
  rainChance: number;
  /** Relâmpago/raio possíveis: só tempestade elétrica chovendo. */
  lightning: boolean;
  /** 0 = sem chuva, 1 = chuva forte. */
  rain: number;
  /** Céu fechando (0 limpo, 1 encoberto) = taxa de nebulosidade. */
  cloudCover: number;
  /** Taxa de nebulosidade 0–1 (limpo/parcial/nublado). */
  cloudiness: number;
  /** Rótulo da taxa para bancada/leitura. */
  cloudinessLabel: 'limpo' | 'parcialmente nublado' | 'nublado';
  /** Densidade média das nuvens: vapor leve → carregada escura. */
  cloudDensity: number;
  /** Ondas de calor distantes em dia quente e limpo. */
  heat: number;
  /** Poeira dourada do entardecer. */
  duskDust: number;
  /** Névoa baixa noturna conforme umidade do lugar. */
  nightFog: number;
  /** Terra molhada: sobe na chuva e seca devagar depois. */
  wetness: number;
  /** Vento relativo 0–1, acompanhando frente/chuva. */
  wind: number;
  /** Direção do vento no plano XZ (rad). */
  windAngle: number;
  /** Trovão distante é possível neste trecho da chuva. */
  thunder: boolean;
  /** Progresso da frente 0–1: fechando → chuva → aliviando. */
  frontProgress: number;
  /** Visibilidade efetiva antes do ajuste fino do menu (m). */
  fogNear: number;
  fogFar: number;
  /**
   * Escala do streaming: o raio dos marcos (árvore/pedra, 500 m
   * de base) fica sempre além da visibilidade; calor/chuva
   * encurtam a leitura e aliviam o desenho junto.
   */
  streamScale: number;
  /**
   * Clima forçado no modo criativo (Camada 6 · v8): acúmulo
   * denso sempre carregado e faixa da frente centrada, para o
   * teste ver a chuva/tempestade escolhida sem depender do
   * sorteio. Fora do criativo, nunca vem ligado.
   */
  creativeForced?: boolean;
}

export interface ClimatePlace {
  /** 0 = alto seco, 1 = mar/mata úmidos. */
  humidity: number;
}


function hash01(n: number): number {
  const x = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return x - Math.floor(x);
}

/** Célula de chuva sob uma nuvem densa (v9): cortina móvel. */
export interface RainCell {
  x: number;
  z: number;
  radius: number;
  /** 0 = sem chuva, 1 = chuva forte sob esta nuvem. */
  intensity: number;
  /** Altura da base da nuvem que chove (m). */
  height: number;
}

/**
 * Quanto chove num ponto do chão: só sob célula de nuvem
 * densa, com borda legível mas não cortada a faca — o núcleo
 * chove cheio e a margem desvanece em ~28% do raio, para o
 * jogador entrar e sair da chuva andando. Células sobrepostas
 * ACUMULAM com retorno decrescente (1 − Π(1 − cᵢ)): o ponto
 * sob várias nuvens densas juntas chove mais forte que sob
 * uma só, sem passar de 1 — chuva forte é leitura do acúmulo
 * no lugar, não de uma nuvem isolada (regra do Thiago).
 */
export function rainCoverageAt(
  cells: readonly RainCell[], x: number, z: number,
): number {
  let dry = 1;
  for (const cell of cells) {
    if (cell.intensity <= 0.01) continue;
    const dist = Math.hypot(x - cell.x, z - cell.z);
    if (dist >= cell.radius) continue;
    const edge = 1 - smoothstep(cell.radius * 0.72, cell.radius, dist);
    dry *= 1 - clamp(cell.intensity, 0, 1) * edge;
  }
  return clamp(1 - dry, 0, 1);
}

/**
 * Peso de uma nuvem densa vizinha no acúmulo de outra: 1
 * encostada/sobreposta, 0 além do alcance (soma dos raios
 * × 1,9, ~90–110 m entre nuvens típicas). Pura e testável;
 * quem chama soma peso × densidade chuvosa de cada vizinha.
 */
export function rainAccumulationWeight(
  distance: number, reach: number,
): number {
  if (!(reach > 0)) return 0;
  return 1 - smoothstep(reach * 0.35, reach, Math.max(0, distance));
}

/**
 * Intensidade pelo acúmulo de nuvens densas (regra do
 * Thiago): chuva forte só em ALGUNS acúmulos, em céu
 * parcialmente nublado/nublado — nebulosidade não garante
 * chuva, o acúmulo CARREGADO decide. `accumulation` é a soma
 * ponderada de nuvens densas equivalentes (a própria conta 1
 * se estiver cheia; vizinha encostada, ~1; longe, 0) e
 * `charged` é 1 só no acúmulo carregado (rainChargeRoll),
 * 0 no denso que não chove:
 *   1 isolada carregada → 0,24 (chuva isolada fraca, no máximo)
 *   2 juntas carregadas → 0,50 (fraca/média)
 *   3 → 0,70 · 4 → 0,83 · 6 → 0,95 (forte, cortina fecha)
 *   qualquer acúmulo não carregado → 0, mesmo nublado
 * Céu limpo (nebulosidade < ~0,30) não chove: o portão fecha
 * até 0,40, já dentro do parcialmente nublado.
 */
export function rainAccumulationIntensity(
  accumulation: number, cloudiness = 1, charged = 1,
): number {
  const a = Math.max(0, accumulation);
  const gathered = 1 - Math.exp(-Math.pow(a / 2.6, 1.35));
  return clamp(
    gathered * smoothstep(0.30, 0.40, cloudiness) * clamp(charged, 0, 1),
    0, 1,
  );
}

/**
 * Chance de um acúmulo estar carregado, pela variação da
 * frente: nem toda nuvem densa chove — frente leve carrega
 * poucos acúmulos, elétrica carrega mais, nenhuma carrega
 * todos. Sem frente, nenhum.
 */
export function rainChargeChance(stormKind: StormKind): number {
  switch (stormKind) {
    case 'chuva-leve': return 0.18;
    case 'chuva-forte': return 0.32;
    case 'tempestade-vento': return 0.28;
    case 'tempestade-eletrica': return 0.42;
    default: return 0;
  }
}

/**
 * Sorteio determinístico do acúmulo carregado: seed do mundo
 * + índice da célula/nuvem + janela da frente (6 h de jogo,
 * a mesma do rainCycle) → [0,1). Mesmo save, mesma frente,
 * mesmos acúmulos chovendo; a janela seguinte sorteia outros.
 * A troca cai entre frentes (a chuva da janela termina antes
 * das 6 h), então nenhum acúmulo liga/desliga no meio da chuva.
 */
export function rainChargeRoll(
  seed: number, cellIndex: number, frontWindow: number,
): number {
  let h = (seed >>> 0)
    ^ Math.imul((cellIndex | 0) + 1, 0x9e3779b1)
    ^ Math.imul((frontWindow | 0) + 0x85eb, 0x27d4eb2d);
  h = Math.imul(h ^ (h >>> 15), 0x85ebca6b);
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}

/**
 * Paralaxe da chuva: multiplicador da velocidade de queda
 * pela distância ao jogador — gota perto cruza a vista rápido,
 * cortina longe desce devagar, como a perspectiva manda.
 *   0 m → 1,60 · 3 m → 1,31 · ~10 m → 0,98 (cruza 1)
 *   27 m (borda das gotas locais) → 0,69
 *   170 m → 0,34 · 640 m → 0,23 (cortina distante)
 * Monotônica decrescente. A mesma fórmula vive no shader das
 * gotas locais (weather.ts, pelo raio da gota); a cortina
 * (sky.ts) integra a fase na CPU com esta função, para a
 * velocidade mudar com a distância sem a fase pular.
 */
export function rainParallaxSpeed(distance: number): number {
  const d = Math.max(0, distance);
  return 0.14 + 1.46 / Math.pow(1 + d / 7, 0.62);
}

/**
 * Faixa da frente ancorada no cenário (Camada 6 · v2): a frente
 * atravessa a ilha na direção do vento conforme o progresso —
 * entra por um lado, cobre o meio e sai pelo outro. A posição
 * do jogador NÃO entra na conta: nuvem fora da faixa não chove
 * mesmo sobre a cabeça dele, e nuvem dentro da faixa chove na
 * posição dela, perto ou longe. O campo de nuvens ao redor do
 * jogador só recicla nuvem longe além da névoa.
 */
export function rainFrontBandFactor(
  x: number,
  z: number,
  windAngle: number,
  frontProgress: number,
): number {
  const progress = clamp(frontProgress, 0, 1);
  // Centro da faixa anda de -190 m a +190 m ao longo do vento:
  // fechando (0–0,15) ela ainda está chegando, chovendo
  // (0,15–0,8) atravessa a ilha, aliviando (0,8–1) já saiu.
  const center = lerp(-190, 190, progress);
  // Ângulo no plano XZ: direção (cos, sin), a mesma das nuvens
  // e da inclinação das gotas.
  const along = x * Math.cos(windAngle) + z * Math.sin(windAngle);
  const distance = Math.abs(along - center);
  return 1 - smoothstep(88, 172, distance);
}

/**
 * Clarão do raio pela distância real (Camada 6 · v2): raio na
 * cabeça clareia tudo; raio do outro lado da ilha é só um
 * brilho na nuvem dele. Inversamente proporcional ao quadrado
 * com piso pequeno — nunca some de vez, nunca finge perto.
 */
export function lightningFlashScale(distance: number): number {
  const d = Math.max(0, distance);
  return clamp(1 / (1 + (d / 95) * (d / 95)), 0.04, 1);
}

/**
 * Cortina de chuva distante pela distância (Camada 6 · v2):
 * perto é véu denso; longe afina com a perspectiva e a névoa,
 * sem sumir — dá para ver onde está chovendo do outro lado.
 */
export function rainCurtainAlphaScale(distance: number): number {
  const d = Math.max(0, distance);
  return 1 - smoothstep(170, 640, d) * 0.74;
}

export function cloudinessLabel(
  cloudiness: number,
): ClimateState['cloudinessLabel'] {
  return cloudiness < 0.32 ? 'limpo'
    : cloudiness < 0.68 ? 'parcialmente nublado' : 'nublado';
}

/**
 * Taxa de nebulosidade determinística pelas horas do jogo:
 * alvos sorteados a cada ~4 h entre limpo, parcial e
 * nublado, interpolados suave — o céu fecha e abre devagar,
 * sem sorteio novo ao reabrir o save. A frente de chuva
 * (rainCycle) empurra a taxa para nublado ao chegar.
 */
export function cloudinessAt(totalHours: number): number {
  const knotHours = 4.0;
  const shifted = totalHours + 15.5; // manhã/meio-dia do 1º dia limpos
  const knot = Math.floor(shifted / knotHours);
  const t = (shifted - knot * knotHours) / knotHours;
  // Estação empurra a taxa: verão úmido fecha mais, inverno
  // seco abre (v12) — mesmo sorteio, limiares deslocados.
  const season = seasonAt(totalHours).season;
  const wet = season === 'verao' ? 0.14
    : season === 'inverno' ? -0.16
      : season === 'outono' ? 0.04 : 0;
  const target = (k: number): number => {
    const h = hash01(k * 3 + 771);
    const within = hash01(k * 5 + 913);
    if (h < 0.34 - wet) return 0.06 + within * 0.2; // limpo
    if (h < 0.72 - wet) return 0.36 + within * 0.28; // parcial
    return 0.74 + within * 0.22; // nublado
  };
  const eased = t * t * (3 - 2 * t);
  return clamp(lerp(target(knot), target(knot + 1), eased), 0, 1);
}

/**
 * Frente de chuva por janela (v12): a cada 6 h de jogo sorteia,
 * deterministicamente pela seed das horas, se chove — chance da
 * estação × hora (stormChances) — e qual variação. Nem toda
 * janela chove, nem toda tempestade é elétrica. Primeira manhã
 * nasce limpa. Duração/picos por variação, intervalos já na
 * escala do dia de 12 min: frente de 1,2–2,6 h de jogo dura
 * 36–78 s reais de chuva.
 */
const STORM_PROFILE: Record<Exclude<StormKind, 'nenhuma'>, {
  peak: [number, number]; hold: [number, number]; wind: number;
}> = {
  'chuva-leve': { peak: [0.3, 0.46], hold: [0.8, 1.4], wind: 0.34 },
  'chuva-forte': { peak: [0.66, 0.9], hold: [1.0, 1.8], wind: 0.55 },
  'tempestade-vento': { peak: [0.52, 0.76], hold: [0.9, 1.6], wind: 0.92 },
  'tempestade-eletrica': { peak: [0.72, 1], hold: [0.8, 1.5], wind: 0.68 },
};

export interface RainFront {
  phase: WeatherPhase; rain: number; cloudCover: number;
  wetness: number; thunder: boolean; frontProgress: number;
  stormKind: StormKind; rainChance: number; wind: number;
}

export function rainCycle(totalHours: number): RainFront {
  return rainCycleCore(totalHours, true);
}

function rainCycleCore(totalHours: number, inherit = false): RainFront {
  const windowIndex = Math.floor(totalHours / FRONT_WINDOW_HOURS);
  const windowStart = windowIndex * FRONT_WINDOW_HOURS;
  const t = totalHours - windowStart;
  const centerHour = windowStart + FRONT_WINDOW_HOURS / 2;
  const season = seasonAt(centerHour).season;
  const chances = stormChances(season, centerHour);
  const dry: RainFront = {
    phase: 'limpo', rain: 0, cloudCover: 0, wetness: 0,
    thunder: false, frontProgress: 0, stormKind: 'nenhuma',
    rainChance: chances.rainChance, wind: 0.28,
  };
  // Janela anterior pode estar secando (terra molhada atravessa
  // a fronteira da janela sem salto).
  const prevWet = inherit ? previousWetness(totalHours) : 0;
  if (windowStart < 15) return { ...dry, wetness: prevWet };
  if (hash01(windowIndex * 7) >= chances.rainChance) {
    return {
      ...dry, wetness: prevWet,
      phase: prevWet > 0.03 ? 'secando' : 'limpo',
    };
  }
  // Variação pela fatia condicional da estação.
  const roll = hash01(windowIndex * 11 + 2027);
  let stormKind: Exclude<StormKind, 'nenhuma'> = 'chuva-leve';
  let acc = 0;
  for (const [kind, share] of Object.entries(chances.conditional)) {
    acc += share;
    if (roll < acc) {
      stormKind = kind as Exclude<StormKind, 'nenhuma'>;
      break;
    }
    stormKind = kind as Exclude<StormKind, 'nenhuma'>;
  }
  const profile = STORM_PROFILE[stormKind];
  const start = 0.9 + hash01(windowIndex * 13 + 3037) * 1.9;
  const peak = lerp(profile.peak[0], profile.peak[1],
    hash01(windowIndex * 17 + 4049));
  const ramp = 0.55;
  const hold = lerp(profile.hold[0], profile.hold[1],
    hash01(windowIndex * 19 + 5051));
  const ease = 0.8;
  const rainEnd = start + ramp + hold + ease;
  let rain = 0;
  let phase: WeatherPhase = 'limpo';
  if (t >= start - 1.1 && t < start) {
    phase = 'fechando';
  } else if (t >= start && t < start + ramp) {
    phase = 'chuva';
    rain = peak * smoothstep(start, start + ramp, t);
  } else if (t >= start + ramp && t < start + ramp + hold) {
    phase = 'chuva';
    const wave = 0.88 + 0.12 * Math.sin((t - start) * 5.1 + windowIndex);
    rain = peak * wave;
  } else if (t >= start + ramp + hold && t < rainEnd) {
    phase = 'aliviando';
    rain = peak * (1 - smoothstep(start + ramp + hold, rainEnd, t));
  } else if (t >= rainEnd && t < rainEnd + 2.6) {
    phase = 'secando';
  }
  const cloudCover = phase === 'fechando'
    ? smoothstep(start - 1.1, start, t) * 0.88
    : phase === 'chuva'
      ? clamp(0.82 + rain * 0.22, 0, 1)
      : phase === 'aliviando'
        ? clamp(0.7 + rain * 0.3, 0, 1)
        : clamp(phase === 'secando'
          ? 0.55 * (1 - smoothstep(rainEnd, rainEnd + 2, t)) : 0, 0, 1);
  const wetness = Math.max(prevWet, t < start ? 0
    : t < rainEnd
      ? clamp(0.2 + rain * 0.9, 0, 1)
      : clamp(1 - smoothstep(rainEnd, rainEnd + 2.6, t), 0, 1));
  const frontProgress = phase === 'fechando'
    ? smoothstep(start - 1.1, start, t) * 0.15
    : phase === 'chuva'
      ? 0.15 + 0.65 * clamp((t - start) / (ramp + hold), 0, 1)
      : phase === 'aliviando'
        ? 0.8 + 0.2 * smoothstep(start + ramp + hold, rainEnd, t)
        : phase === 'secando' ? 1 : 0;
  const active = phase !== 'limpo' && phase !== 'secando';
  return {
    phase, rain: clamp(rain, 0, 1), cloudCover, wetness,
    // Trovão/raio só na elétrica chovendo de verdade (v12).
    thunder: stormKind === 'tempestade-eletrica' && rain > 0.35,
    frontProgress,
    stormKind: active || phase === 'secando' ? stormKind : 'nenhuma',
    rainChance: chances.rainChance,
    wind: profile.wind,
  };
}

/** Terra ainda molhada da frente da janela anterior. */
function previousWetness(totalHours: number): number {
  const windowStart = Math.floor(totalHours / FRONT_WINDOW_HOURS)
    * FRONT_WINDOW_HOURS;
  if (windowStart <= 0) return 0;
  // Amostra o fim da janela anterior sem recursão: se choveu
  // perto do fim dela, a umidade decai nas primeiras horas.
  const probe = rainCycleShallow(windowStart - 0.01);
  if (probe.rain <= 0.03 && probe.wetness <= 0.03) return 0;
  const since = totalHours - windowStart;
  return clamp(probe.wetness * (1 - smoothstep(0, 2.6, since)), 0, 1);
}

/** rainCycle sem a umidade herdada (evita recursão). */
function rainCycleShallow(totalHours: number): RainFront {
  const saved = totalHours;
  // Reusa a conta principal num instante em que a herdada é a
  // da janela retrasada — profundidade limitada a um nível
  // porque previousWetness só sonda o fim da janela anterior
  // e o decaimento já cobre o resto.
  void saved;
  return rainCycleCore(totalHours, false);
}

export function climateAt(
  totalHours: number,
  place: ClimatePlace = { humidity: 0.5 },
): ClimateState {
  const hour = hourOfDay(totalHours);
  const sun = sunState(hour);
  const cycle = rainCycle(totalHours);
  const season = seasonAt(totalHours);
  const humidity = clamp(place.humidity, 0, 1);

  // Nebulosidade = maior entre a taxa do tempo e a frente
  // chegando: chuva nunca cai de céu limpo.
  const cloudiness = clamp(
    Math.max(cloudinessAt(totalHours), cycle.cloudCover), 0, 1,
  );
  // Densidade: nublado carrega; frente de chuva carrega mais.
  const cloudDensity = clamp(
    smoothstep(0.3, 0.95, cloudiness) * 0.72 + cycle.rain * 0.45, 0, 1,
  );
  // Calor tremulando só em tempo limpo quente (v9).
  // Calor pela estação (v12): verão treme forte, inverno quase
  // não — mesma hora, leitura térmica diferente.
  const heat = clamp(smoothstep(10, 13, hour)
    * (1 - smoothstep(15.5, 17.6, hour))
    * sun.daylight * (1 - smoothstep(0.18, 0.45, cloudiness))
    * (1 - cycle.rain) * season.heatFactor, 0, 1);
  const duskDust = sun.twilight * (hour > 12 ? 1 : 0.35)
    * (1 - cycle.rain * 0.85);
  const nightFog = (1 - sun.daylight)
    * lerp(0.25, 1, humidity)
    * (1 - cycle.rain * 0.35);

  // Visibilidade por causa, não por número mágico: cada condição
  // puxa perto/longe para o seu limite e a mais fechada manda.
  let fogNear = 160;
  let fogFar = 460;
  const pull = (near: number, far: number, amount: number) => {
    fogNear = lerp(fogNear, Math.min(fogNear, near), amount);
    fogFar = lerp(fogFar, Math.min(fogFar, far), amount);
  };
  pull(92, 330, heat);
  pull(118, 392, duskDust * 0.8);
  pull(lerp(78, 34, humidity), lerp(302, 188, humidity), nightFog);
  // Nublado fecha a leitura um pouco; a cortina de chuva
  // fecha de verdade só para quem está sob ela (main mistura
  // pela chuva local) — aqui fica o potencial da frente.
  pull(112, 372, smoothstep(0.55, 1, cloudiness) * 0.75);
  pull(16, 112, cycle.rain);
  fogNear = Math.max(10, fogNear);
  fogFar = Math.max(fogNear + 55, fogFar);

  // Vento da variação (v12): tempestade com vento manda no
  // vento mesmo com chuva média; leve mal mexe nas folhas.
  const wind = clamp(
    Math.max(
      0.28 + cloudiness * 0.3 + cycle.rain * 0.42 + heat * 0.08,
      cycle.phase === 'chuva' || cycle.phase === 'fechando'
        ? cycle.wind * (0.55 + cycle.rain * 0.6) : 0,
    ),
    0, 1,
  );
  return {
    phase: cycle.phase,
    season,
    stormKind: cycle.stormKind,
    stormLabel: STORM_LABELS[cycle.stormKind],
    rainChance: cycle.rainChance,
    lightning: cycle.thunder,
    rain: cycle.rain,
    cloudCover: cloudiness,
    cloudiness,
    cloudinessLabel: cloudinessLabel(cloudiness),
    cloudDensity,
    heat,
    duskDust,
    nightFog,
    wetness: cycle.wetness,
    wind,
    windAngle: 0.7 + Math.sin(totalHours * 0.37) * 0.45
      + cycle.rain * 0.35,
    thunder: cycle.thunder,
    frontProgress: cycle.frontProgress,
    fogNear,
    fogFar,
    streamScale: clamp((fogFar + 38) / 500, 0.3, 1),
  };
}

/** Umidade do lugar: mar/mata molham o ar; alto seco limpa. */
export function humidityAt(
  inland: number,
  height: number,
  forest: number,
): number {
  return clamp(
    (1 - smoothstep(0, 72, Math.max(0, inland))) * 0.72
      + clamp(forest, 0, 1) * 0.38
      - smoothstep(7, 16, height) * 0.42,
    0, 1,
  );
}


// --- Controle de clima do modo criativo (Camada 6 · v8) ---------
export type CreativeWeather =
  | 'automatico' | 'limpo' | 'parcial' | 'nublado'
  | 'chuva-leve' | 'chuva-forte' | 'tempestade-vento'
  | 'tempestade-eletrica';

export const CREATIVE_WEATHER_LABELS: Record<CreativeWeather, string> = {
  automatico: 'Automático (clima do jogo)',
  limpo: 'Limpo',
  parcial: 'Parcialmente nublado',
  nublado: 'Nublado (sem chuva)',
  'chuva-leve': 'Chuva leve',
  'chuva-forte': 'Chuva forte',
  'tempestade-vento': 'Tempestade com vento',
  'tempestade-eletrica': 'Tempestade elétrica',
};

export function normalizeCreativeWeather(value: unknown): CreativeWeather {
  return typeof value === 'string'
    && value in CREATIVE_WEATHER_LABELS
    ? value as CreativeWeather : 'automatico';
}

/**
 * Aplica a escolha do criativo sobre o clima calculado: hora,
 * estação e lugar continuam os do jogo; nebulosidade, frente,
 * chuva, vento e névoa passam a ser os escolhidos, estáveis
 * enquanto o controle estiver ligado (sem a frente passar e
 * levar o teste embora). Automático devolve o clima intacto.
 */
export function applyCreativeWeather(
  base: ClimateState,
  choice: CreativeWeather,
): ClimateState {
  if (choice === 'automatico') return base;
  const stormKind: StormKind = choice === 'chuva-leve'
    || choice === 'chuva-forte'
    || choice === 'tempestade-vento'
    || choice === 'tempestade-eletrica' ? choice : 'nenhuma';
  const profile = stormKind === 'nenhuma' ? null : STORM_PROFILE[stormKind];
  const rain = profile
    ? (profile.peak[0] + profile.peak[1]) / 2 : 0;
  const cloudiness = choice === 'limpo' ? 0.08
    : choice === 'parcial' ? 0.5
      : choice === 'nublado' ? 0.92
        : 0.94;
  const cloudDensity = choice === 'limpo' ? 0.08
    : choice === 'parcial' ? 0.38
      : choice === 'nublado' ? 0.72 : 1;
  const wind = profile
    ? clamp(profile.wind * (0.7 + rain * 0.5), 0, 1)
    : choice === 'limpo' ? 0.24 : 0.42;
  const fogNear = rain > 0 ? lerp(90, 16, rain)
    : cloudiness > 0.8 ? 112 : 160;
  const fogFar = rain > 0 ? lerp(330, 112, rain)
    : cloudiness > 0.8 ? 372 : 460;
  return {
    ...base,
    phase: rain > 0 ? 'chuva' : 'limpo',
    stormKind,
    stormLabel: STORM_LABELS[stormKind],
    lightning: stormKind === 'tempestade-eletrica',
    rain,
    cloudCover: cloudiness,
    cloudiness,
    cloudinessLabel: cloudinessLabel(cloudiness),
    cloudDensity,
    heat: choice === 'limpo' ? base.heat : 0,
    duskDust: rain > 0 ? 0 : base.duskDust,
    wetness: rain > 0 ? Math.max(base.wetness, 0.75) : base.wetness,
    wind,
    thunder: stormKind === 'tempestade-eletrica',
    // Faixa centrada na ilha: a frente forçada não atravessa
    // e sai; quem manda é o controle, até voltar ao automático.
    frontProgress: rain > 0 ? 0.48 : 0,
    fogNear,
    fogFar,
    streamScale: clamp((fogFar + 38) / 500, 0.3, 1),
    creativeForced: true,
  };
}
