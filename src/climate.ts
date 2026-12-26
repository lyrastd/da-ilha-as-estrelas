import { clamp, lerp, smoothstep } from './noise';
import { hourOfDay, sunState } from './daynight';

/**
 * Clima estrategicamente leve (Camada 5 · v3/v9): lógica pura.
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

export interface ClimateState {
  phase: WeatherPhase;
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
}

export interface ClimatePlace {
  /** 0 = alto seco, 1 = mar/mata úmidos. */
  humidity: number;
}

const CYCLE_HOURS = 18;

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
 * jogador entrar e sair da chuva andando.
 */
export function rainCoverageAt(
  cells: readonly RainCell[], x: number, z: number,
): number {
  let best = 0;
  for (const cell of cells) {
    if (cell.intensity <= 0.01) continue;
    const dist = Math.hypot(x - cell.x, z - cell.z);
    if (dist >= cell.radius) continue;
    const edge = 1 - smoothstep(cell.radius * 0.72, cell.radius, dist);
    best = Math.max(best, cell.intensity * edge);
  }
  return clamp(best, 0, 1);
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
  const target = (k: number): number => {
    const h = hash01(k * 3 + 771);
    const within = hash01(k * 5 + 913);
    if (h < 0.34) return 0.06 + within * 0.2; // limpo
    if (h < 0.72) return 0.36 + within * 0.28; // parcial
    return 0.74 + within * 0.22; // nublado
  };
  const eased = t * t * (3 - 2 * t);
  return clamp(lerp(target(knot), target(knot + 1), eased), 0, 1);
}

/**
 * Chuva do ciclo: cada ciclo de 18 h de jogo tem uma frente com
 * começo/força próprios. O deslocamento faz o jogo começar limpo
 * de manhã e a primeira chuva chegar depois de algumas horas.
 */
export function rainCycle(totalHours: number): {
  phase: WeatherPhase; rain: number; cloudCover: number;
  wetness: number; thunder: boolean; frontProgress: number;
} {
  const shifted = totalHours - 5.5;
  const cycle = Math.floor(shifted / CYCLE_HOURS);
  const t = shifted - cycle * CYCLE_HOURS;
  const start = 7.2 + hash01(cycle) * 2.2;
  const peak = 0.58 + hash01(cycle + 101) * 0.38;
  const ramp = 0.75;
  const hold = 1.5 + hash01(cycle + 202) * 1.1;
  const ease = 1.0;
  const rainEnd = start + ramp + hold + ease;
  let rain = 0;
  let phase: WeatherPhase = 'limpo';
  if (t >= start - 1.4 && t < start) {
    phase = 'fechando';
  } else if (t >= start && t < start + ramp) {
    phase = 'chuva';
    rain = peak * smoothstep(start, start + ramp, t);
  } else if (t >= start + ramp && t < start + ramp + hold) {
    phase = 'chuva';
    // Aperta e alivia dentro do trecho forte, sem metrônomo.
    const wave = 0.88 + 0.12 * Math.sin((t - start) * 5.1 + cycle);
    rain = peak * wave;
  } else if (t >= start + ramp + hold && t < rainEnd) {
    phase = 'aliviando';
    rain = peak * (1 - smoothstep(start + ramp + hold, rainEnd, t));
  } else if (t >= rainEnd && t < rainEnd + 3.2) {
    phase = 'secando';
  }
  // Frente carregada mantém o céu nublado do começo ao fim
  // da chuva (v9): nunca abre ao começar a chover.
  const cloudCover = phase === 'fechando'
    ? smoothstep(start - 1.4, start, t) * 0.88
    : phase === 'chuva'
      ? clamp(0.82 + rain * 0.22, 0, 1)
      : phase === 'aliviando'
        ? clamp(0.7 + rain * 0.3, 0, 1)
        : clamp(phase === 'secando'
          ? 0.55 * (1 - smoothstep(rainEnd, rainEnd + 2.4, t)) : 0, 0, 1);
  // Molha durante a frente e seca em ~3 h de jogo depois dela.
  const wetness = t < start ? 0
    : t < rainEnd
      ? clamp(0.25 + rain * 0.85, 0, 1)
      : clamp(1 - smoothstep(rainEnd, rainEnd + 3.2, t), 0, 1);
  const frontProgress = phase === 'fechando'
    ? smoothstep(start - 1.4, start, t) * 0.15
    : phase === 'chuva'
      ? 0.15 + 0.65 * clamp((t - start) / (ramp + hold), 0, 1)
      : phase === 'aliviando'
        ? 0.8 + 0.2 * smoothstep(start + ramp + hold, rainEnd, t)
        : phase === 'secando' ? 1 : 0;
  return {
    phase, rain: clamp(rain, 0, 1), cloudCover,
    wetness, thunder: peak > 0.82 && rain > 0.55, frontProgress,
  };
}

export function climateAt(
  totalHours: number,
  place: ClimatePlace = { humidity: 0.5 },
): ClimateState {
  const hour = hourOfDay(totalHours);
  const sun = sunState(hour);
  const cycle = rainCycle(totalHours);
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
  const heat = smoothstep(10, 13, hour)
    * (1 - smoothstep(15.5, 17.6, hour))
    * sun.daylight * (1 - smoothstep(0.18, 0.45, cloudiness))
    * (1 - cycle.rain);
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

  const wind = clamp(
    0.28 + cloudiness * 0.3 + cycle.rain * 0.42
      + heat * 0.08,
    0, 1,
  );
  return {
    phase: cycle.phase,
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
