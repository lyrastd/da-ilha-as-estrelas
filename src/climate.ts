import { clamp, lerp, smoothstep } from './noise';
import { hourOfDay, sunState } from './daynight';

/**
 * Clima estrategicamente leve (Camada 5 · v3): lógica pura.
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
  /** Céu fechando (0 limpo, 1 encoberto). */
  cloudCover: number;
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

/**
 * Chuva do ciclo: cada ciclo de 18 h de jogo tem uma frente com
 * começo/força próprios. O deslocamento faz o jogo começar limpo
 * de manhã e a primeira chuva chegar depois de algumas horas.
 */
export function rainCycle(totalHours: number): {
  phase: WeatherPhase; rain: number; cloudCover: number;
  wetness: number; thunder: boolean;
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
  const cloudCover = phase === 'fechando'
    ? smoothstep(start - 1.4, start, t) * 0.85
    : clamp(rain * 1.25 + (phase === 'secando'
      ? 0.45 * (1 - smoothstep(rainEnd, rainEnd + 2.4, t)) : 0), 0, 1);
  // Molha durante a frente e seca em ~3 h de jogo depois dela.
  const wetness = t < start ? 0
    : t < rainEnd
      ? clamp(0.25 + rain * 0.85, 0, 1)
      : clamp(1 - smoothstep(rainEnd, rainEnd + 3.2, t), 0, 1);
  return {
    phase, rain: clamp(rain, 0, 1), cloudCover,
    wetness, thunder: peak > 0.82 && rain > 0.55,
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

  const heat = smoothstep(10, 13, hour)
    * (1 - smoothstep(15.5, 17.6, hour))
    * sun.daylight * (1 - cycle.cloudCover) * (1 - cycle.rain);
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
  pull(16, 112, cycle.rain);
  fogNear = Math.max(10, fogNear);
  fogFar = Math.max(fogNear + 55, fogFar);

  const wind = clamp(
    0.28 + cycle.cloudCover * 0.34 + cycle.rain * 0.42
      + heat * 0.08,
    0, 1,
  );
  return {
    phase: cycle.phase,
    rain: cycle.rain,
    cloudCover: cycle.cloudCover,
    heat,
    duskDust,
    nightFog,
    wetness: cycle.wetness,
    wind,
    windAngle: 0.7 + Math.sin(totalHours * 0.37) * 0.45
      + cycle.rain * 0.35,
    thunder: cycle.thunder,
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
