/**
 * Simular longe em câmera lenta (v17): tick rate por distância.
 *
 * Perto do jogador (< 35 m) o bicho pensa em todo quadro, tempo
 * real — percepção, atraso de reação e fuga idênticos aos de
 * antes, porque o dt que ele recebe é o mesmo. Longe, ele pensa
 * poucas vezes por segundo e recebe o dt acumulado do intervalo,
 * então anda/pasta/voa na mesma velocidade média, só com passos
 * de simulação maiores onde ninguém lê detalhe:
 *   < 35 m: todo quadro   35–60 m: 10×/s
 *   60–95 m: 5×/s         > 95 m: 2,5×/s (v5: longe dorme
 *   mais cedo e pensa mais espaçado; perto idêntico)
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
  if (dist < 60) return 1 / 10;
  if (dist < 95) return 1 / 5;
  return 1 / 2.5;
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
      this.acc[i] = ((i * 0.618034) % 1) * 0.4;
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
    const simDt = Math.min(this.acc[i], 0.5);
    this.acc[i] = 0;
    return simDt;
  }
}
