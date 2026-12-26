import { clamp, lerp, smoothstep } from './noise';

/**
 * Tempo do jogo (v15): horas próprias, dia e noite respeitando
 * a hora. Um dia completo dura 12 minutos reais (jogável: dá
 * para caçar, construir e voltar antes de escurecer; a noite
 * dura ~5 min e a fogueira ganha importância). Nascer do sol
 * às 6h, pôr do sol às 18h, como leitura simples do céu.
 * O relógio é discreto no HUD: hora do náufrago (HH:MM) com o
 * período do dia — ele lê o céu, não um aparelho.
 */
export const DAY_LENGTH_SECONDS = 720;
export const START_HOUR = 9.5;
export const SUNRISE = 6;
export const SUNSET = 18;

/** Avança o relógio total (horas acumuladas) por dt real. */
export function advanceGameHours(totalHours: number, dtSeconds: number): number {
  return totalHours + (dtSeconds / DAY_LENGTH_SECONDS) * 24;
}

export function hourOfDay(totalHours: number): number {
  return ((totalHours % 24) + 24) % 24;
}

export interface SunState {
  /** Direção PARA o sol (normalizada, y pode ser negativa). */
  dirX: number; dirY: number; dirZ: number;
  /** 0 = noite fechada, 1 = dia claro. */
  daylight: number;
  /** 0..1 perto do nascer/pôr do sol (céu laranja). */
  twilight: number;
  /** Intensidade da luz direcional (sol de dia, lua fraca à noite). */
  lightIntensity: number;
  /** É noite de verdade (bicho recolhe, fogueira manda). */
  night: boolean;
}

/**
 * Posição do sol pela hora: nasce no leste (+X), culmina ao
 * meio-dia inclinado para o sul, põe-se no oeste (−X). À noite
 * a luz direcional vira luar fraco vindo do lado oposto.
 */
export function sunState(hour: number): SunState {
  const dayAngle = ((hour - SUNRISE) / (SUNSET - SUNRISE)) * Math.PI;
  const elevation = Math.sin(dayAngle); // 0 no horizonte, 1 ao meio-dia
  const azimuth = Math.cos(dayAngle); // +1 leste de manhã, −1 oeste à tarde
  const daylight = smoothstep(-0.06, 0.22, elevation);
  const twilight = clamp(1 - Math.abs(elevation) / 0.34, 0, 1)
    * (hour > 4.5 && hour < 19.5 ? 1 : 0);
  const night = elevation < -0.08;
  if (night) {
    // Luar: fraco, azulado, do lado oposto ao sol escondido.
    return {
      dirX: -azimuth * 0.55, dirY: 0.72, dirZ: 0.42,
      daylight: 0, twilight: 0, lightIntensity: 0.16, night: true,
    };
  }
  const len = Math.hypot(azimuth, Math.max(elevation, 0.02), 0.38);
  return {
    dirX: azimuth / len,
    dirY: Math.max(elevation, 0.02) / len,
    dirZ: -0.38 / len,
    daylight,
    twilight,
    lightIntensity: lerp(0.25, 2.15, daylight),
    night: false,
  };
}

export interface SkyPalette {
  horizon: [number, number, number];
  mid: [number, number, number];
  zenith: [number, number, number];
  sunColor: [number, number, number];
  fog: [number, number, number];
  hemiIntensity: number;
  starOpacity: number;
}

const DAY: SkyPalette = {
  horizon: [0.86, 0.9, 0.94], mid: [0.55, 0.75, 0.92],
  zenith: [0.24, 0.5, 0.85], sunColor: [1, 0.88, 0.66],
  fog: [0.81, 0.88, 0.92], hemiIntensity: 0.85, starOpacity: 0,
};
const DUSK: SkyPalette = {
  horizon: [0.99, 0.62, 0.34], mid: [0.72, 0.52, 0.62],
  zenith: [0.22, 0.3, 0.58], sunColor: [1, 0.55, 0.28],
  fog: [0.88, 0.66, 0.52], hemiIntensity: 0.5, starOpacity: 0.25,
};
const NIGHT: SkyPalette = {
  horizon: [0.07, 0.1, 0.18], mid: [0.04, 0.07, 0.15],
  zenith: [0.015, 0.03, 0.09], sunColor: [0.55, 0.65, 0.9],
  fog: [0.05, 0.08, 0.14], hemiIntensity: 0.16, starOpacity: 1,
};

function mixPalette(a: SkyPalette, b: SkyPalette, t: number): SkyPalette {
  const mix3 = (
    x: [number, number, number], y: [number, number, number],
  ): [number, number, number] => [
    lerp(x[0], y[0], t), lerp(x[1], y[1], t), lerp(x[2], y[2], t),
  ];
  return {
    horizon: mix3(a.horizon, b.horizon),
    mid: mix3(a.mid, b.mid),
    zenith: mix3(a.zenith, b.zenith),
    sunColor: mix3(a.sunColor, b.sunColor),
    fog: mix3(a.fog, b.fog),
    hemiIntensity: lerp(a.hemiIntensity, b.hemiIntensity, t),
    starOpacity: lerp(a.starOpacity, b.starOpacity, t),
  };
}

/** Paleta do céu pela hora: noite → crepúsculo → dia → crepúsculo. */
export function skyPalette(hour: number): SkyPalette {
  const sun = sunState(hour);
  const base = mixPalette(NIGHT, DAY, sun.daylight);
  return mixPalette(base, DUSK, sun.twilight * 0.85);
}

/** Período legível do dia para o relógio discreto do HUD. */
export function dayPeriod(hour: number): string {
  if (hour < 5) return 'madrugada';
  if (hour < 7.5) return 'amanhecer';
  if (hour < 11.5) return 'manhã';
  if (hour < 14) return 'meio-dia';
  if (hour < 17.5) return 'tarde';
  if (hour < 19.5) return 'entardecer';
  return 'noite';
}

/** HH:MM do relógio do náufrago. */
export function formatHour(hour: number): string {
  const h = Math.floor(hour) % 24;
  const m = Math.floor((hour - Math.floor(hour)) * 60);
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

/**
 * Lua (v12): ciclo de 12 dias de jogo acompanhando o calendário
 * reduzido (estação de 6 dias = meia lua; ano de 24 = duas luas).
 * Fase 0 = nova (junto do sol, nasce e põe com ele), 0,5 = cheia
 * (oposta ao sol: nasce ao pôr do sol, culmina à meia-noite,
 * põe ao amanhecer). Crescente aparece no céu da tarde/noite;
 * minguante, no da madrugada/manhã — como na vida real.
 */
export const MOON_CYCLE_DAYS = 12;
export interface MoonState {
  /** 0 = nova, 0,25 = quarto crescente, 0,5 = cheia, 0,75 = minguante. */
  phase: number;
  /** Fração iluminada do disco (0..1). */
  illumination: number;
  /** Direção PARA a lua (normalizada; y negativa = abaixo do horizonte). */
  dirX: number; dirY: number; dirZ: number;
  /** Acima do horizonte de verdade. */
  up: boolean;
  /** Força do luar (0..1): fase × altura no céu. */
  light: number;
  label: string;
}
export function moonPhaseAt(totalHours: number): number {
  const days = totalHours / 24;
  return ((days / MOON_CYCLE_DAYS) % 1 + 1) % 1;
}
export function moonLabel(phase: number): string {
  if (phase < 0.06 || phase > 0.94) return 'lua nova';
  if (phase < 0.19) return 'lua crescente';
  if (phase < 0.31) return 'quarto crescente';
  if (phase < 0.44) return 'lua gibosa crescente';
  if (phase < 0.56) return 'lua cheia';
  if (phase < 0.69) return 'lua gibosa minguante';
  if (phase < 0.81) return 'quarto minguante';
  return 'lua minguante';
}
export function moonState(totalHours: number): MoonState {
  const phase = moonPhaseAt(totalHours);
  const hour = hourOfDay(totalHours);
  // A lua atrasa ~2h de jogo por dia do ciclo: nasce às 6h na
  // nova e às 18h na cheia, culminando 6h depois de nascer.
  const riseHour = 6 + phase * 24;
  const angle = ((hour - riseHour) / 12) * Math.PI;
  const elevation = Math.sin(angle);
  const azimuth = Math.cos(angle);
  const len = Math.hypot(azimuth, Math.max(elevation, -0.4), 0.42);
  const illumination = (1 - Math.cos(phase * Math.PI * 2)) / 2;
  return {
    phase,
    illumination,
    dirX: azimuth / len,
    dirY: elevation / len,
    dirZ: 0.42 / len,
    up: elevation > -0.02,
    light: illumination * clamp(elevation, 0, 1),
    label: moonLabel(phase),
  };
}
