/**
 * Simular longe em câmera lenta (v17): tick rate por distância.
 *
 * Perto do jogador (< 35 m) o bicho pensa em todo quadro, tempo
 * real — percepção, atraso de reação e fuga idênticos aos de
 * antes, porque o dt que ele recebe é o mesmo. Longe, ele pensa
 * poucas vezes por segundo e recebe o dt acumulado do intervalo,
 * então anda/pasta/voa na mesma velocidade média, só com passos
 * de simulação maiores onde ninguém lê detalhe:
 *   < 35 m: todo quadro   35–70 m: 15×/s
 *   70–110 m: 8×/s        > 110 m: 4×/s
 * Urgente (identificou o jogador, atraso de reação correndo,
 * fugindo, preso no fosso, caindo) volta a tempo real em
 * qualquer distância.
 *
 * Amortização: cada bicho tem fase própria no acumulador, então
 * os ticks dos bichos longe se espalham pelos quadros em vez de
 * caírem todos no mesmo. As colunas do agendador (acumulador,
 * distância, intervalo) vivem em blocos contínuos typed arrays.
 *
 * LOD de simulação por fluxo (multidão virando campo) NÃO entra
 * agora: os 31 bichos com temperamento individual continuam
 * indivíduos. Fica guardado para multidão/tribo.
 */
export function tickInterval(dist: number): number {
  if (dist < 35) return 0; // tempo real
  if (dist < 70) return 1 / 15;
  if (dist < 110) return 1 / 8;
  return 1 / 4;
}

export class SimScheduler {
  // Colunas SoA do agendador, uma linha por bicho.
  private acc: Float32Array;
  readonly dist: Float32Array;
  readonly interval: Float32Array;

  constructor(count: number) {
    this.acc = new Float32Array(count);
    this.dist = new Float32Array(count);
    this.interval = new Float32Array(count);
    for (let i = 0; i < count; i++) {
      // Fase espalhada (razão áurea): ticks longe não sincronizam.
      this.acc[i] = ((i * 0.618034) % 1) * 0.25;
    }
  }

  /**
   * Avança o relógio do bicho `i`. Retorna o dt de simulação
   * deste quadro (0 = pular, câmera lenta) — perto ou urgente,
   * retorna o dt do quadro intacto.
   */
  tick(i: number, dt: number, dist: number, urgent: boolean): number {
    this.dist[i] = dist;
    const interval = urgent ? 0 : tickInterval(dist);
    this.interval[i] = interval;
    if (interval === 0) {
      this.acc[i] = 0;
      return dt;
    }
    this.acc[i] += dt;
    if (this.acc[i] < interval) return 0;
    const simDt = Math.min(this.acc[i], 0.34);
    this.acc[i] = 0;
    return simDt;
  }
}
