/**
 * Conchas coletáveis em conjuntos variados (pedido do Thiago na
 * Camada 4 v7): nada de sempre 3 por ponto — cada ponto sorteia
 * quantas conchas tem (individual é o mais comum, conjunto de
 * 4+ é raro) e cada concha tem tamanho, cor, giro e inclinação
 * próprios. Lógica pura e determinística pelo RNG do mundo; o
 * desenho e a coleta vivem em resources.ts, sem mudar: o ponto
 * continua coletando como um item só.
 */
import { clamp, lerp } from './noise';

export interface ShellSpec {
  /** Deslocamento dentro do conjunto (m, antes do giro do ponto). */
  dx: number;
  dz: number;
  /** Giro próprio da concha (rad). */
  rotation: number;
  /** Inclinação da borda (rad), pequena e variada. */
  tilt: number;
  /** Raio da vieira (m): concha pequena e concha grande no mesmo ponto. */
  radius: number;
  /** Índice na paleta de cores da concha. */
  color: number;
  /** Variação fina de tom dentro da cor (0..1). */
  tint: number;
}

/** Paleta das conchas: creme, rosada, coral, lilás, areia, branca. */
export const SHELL_PALETTE = [
  0xfff1dd, 0xf2a7b8, 0xf6b17a, 0xcdb4e4, 0xe8d29a, 0xffffff, 0xf7c8c8,
] as const;

/**
 * Quantas conchas no ponto: 1 é o mais comum, 2 e 3 aparecem,
 * 4+ é conjunto raro. Sem padrão fixo de 3 em 3.
 */
export function shellClusterCount(rng: () => number): number {
  const roll = rng();
  if (roll < 0.3) return 1;
  if (roll < 0.57) return 2;
  if (roll < 0.77) return 3;
  if (roll < 0.9) return 4;
  if (roll < 0.96) return 5;
  return 6;
}

/** Conjunto de conchas de um ponto coletável, sorteado pelo RNG. */
export function shellCluster(rng: () => number): ShellSpec[] {
  const count = shellClusterCount(rng);
  const shells: ShellSpec[] = [];
  for (let i = 0; i < count; i++) {
    const radius = lerp(0.24, 0.58, Math.pow(rng(), 1.25));
    let dx = 0;
    let dz = 0;
    if (count > 1) {
      // Espalha ao redor do ponto sem colar uma na outra: anel
      // irregular, mais aberto quanto maior o conjunto.
      for (let tries = 0; tries < 24; tries++) {
        const angle = rng() * Math.PI * 2;
        const dist = lerp(0.14, 0.3 + count * 0.09, rng());
        dx = Math.cos(angle) * dist;
        dz = Math.sin(angle) * dist;
        const overlaps = shells.some((other) => Math.hypot(
          other.dx - dx, other.dz - dz,
        ) < (other.radius + radius) * 0.72);
        if (!overlaps) break;
      }
    }
    shells.push({
      dx,
      dz,
      rotation: rng() * Math.PI * 2,
      tilt: lerp(-0.06, 0.2, rng()),
      radius,
      color: Math.floor(rng() * SHELL_PALETTE.length),
      tint: clamp(rng(), 0, 1),
    });
  }
  return shells;
}
