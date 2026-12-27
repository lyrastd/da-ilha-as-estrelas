/**
 * Ondas do oceano (Camada 6 · v13) — lógica pura.
 *
 * A mesma soma de ondas que o shader do oceano desenha é a que
 * o casco amostra: nível, inclinação longitudinal e lateral
 * nascem da superfície real da água, não de um balanço solto
 * com fase própria. `offsetZ` é a compensação do rebasing da
 * travessia (a fase não pula quando as coordenadas mudam) e
 * `amplitude` cresce com vento/tempestade do clima.
 */
export interface WaveSample {
  height: number;
  /** Inclinação da superfície (dh/dx, dh/dz). */
  slopeX: number;
  slopeZ: number;
}

/** Altura da superfície da água em (x,z) no instante dado. */
export function waveHeightAt(
  x: number, z: number, time: number,
  offsetZ = 0, amplitude = 1,
): number {
  const wz = z + offsetZ;
  const amp = Math.max(0, amplitude);
  return amp * (
    Math.sin(x * 0.11 + time * 1.15) * 0.14
    + Math.cos(wz * 0.09 + time * 0.85) * 0.14
    + Math.sin((x + wz) * 0.045 + time * 0.5) * 0.1
    // Marola curta cruzada: é ela que faz o casco responder
    // dentro do próprio comprimento, não só subir e descer.
    + Math.sin(x * 0.31 - wz * 0.23 + time * 1.72) * 0.038
    + Math.cos(x * 0.19 + wz * 0.27 - time * 1.31) * 0.03
  );
}

/** Altura + inclinação analítica da superfície no ponto. */
export function waveSampleAt(
  x: number, z: number, time: number,
  offsetZ = 0, amplitude = 1,
): WaveSample {
  const wz = z + offsetZ;
  const amp = Math.max(0, amplitude);
  const height = waveHeightAt(x, z, time, offsetZ, amplitude);
  const slopeX = amp * (
    Math.cos(x * 0.11 + time * 1.15) * 0.14 * 0.11
    + Math.cos((x + wz) * 0.045 + time * 0.5) * 0.1 * 0.045
    + Math.cos(x * 0.31 - wz * 0.23 + time * 1.72) * 0.038 * 0.31
    - Math.sin(x * 0.19 + wz * 0.27 - time * 1.31) * 0.03 * 0.19
  );
  const slopeZ = amp * (
    -Math.sin(wz * 0.09 + time * 0.85) * 0.14 * 0.09
    + Math.cos((x + wz) * 0.045 + time * 0.5) * 0.1 * 0.045
    - Math.cos(x * 0.31 - wz * 0.23 + time * 1.72) * 0.038 * 0.23
    - Math.sin(x * 0.19 + wz * 0.27 - time * 1.31) * 0.03 * 0.27
  );
  return { height, slopeX, slopeZ };
}

/** Amplitude pelo clima: calmaria 0,82; vento/tempestade até ~1,55. */
export function waveAmplitudeForWeather(
  wind: number, rain: number,
): number {
  const w = Math.min(1, Math.max(0, wind));
  const r = Math.min(1, Math.max(0, rain));
  return 0.82 + w * 0.42 + r * 0.31;
}
