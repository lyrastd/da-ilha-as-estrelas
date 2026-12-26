/**
 * Resolução interna ajustável (v17): o mundo 3D renderiza abaixo da
 * tela e amplia com suavidade (canvas CSS em tela cheia, filtragem
 * linear do navegador). HUD, mochila e livro são DOM — sempre
 * nítidos na resolução da tela; só o mundo amplia.
 *
 * Degraus de escala sobre a densidade base (min(dpr, teto)):
 * 1 → 0,85 → 0,72 → 0,60 → 0,50 (pixels: 100% → 72% → 52% → 36%
 * → 25%). O ajuste é automático pelo tempo de quadro: desce quando
 * o quadro aperta de forma sustentada, sobe quando sobra folga por
 * um tempo longo. Histerese + espera entre trocas evitam cintilação;
 * se subir e logo precisar descer, o teto aprendido baixa e ele não
 * fica oscilando no mesmo degrau.
 */
export const RESOLUTION_STEPS = [1, 0.85, 0.72, 0.6, 0.5] as const;

/** Quadro acima disso (ms, média móvel) = apertado: descer. */
const DOWN_MS = 18.2;
/** Quadro abaixo disso (ms, média móvel) = folga: pode subir. */
const UP_MS = 16.8;
/** Tempo apertado sustentado antes de descer (s). */
const DOWN_AFTER = 0.45;
/** Tempo com folga sustentado antes de subir (s). */
const UP_AFTER = 6;
/** Espera mínima entre trocas de degrau (s). */
const COOLDOWN = 0.9;

export class DynamicResolution {
  /** Degrau atual (0 = teto escolhido pelo jogador). */
  step = 0;
  /** Melhor degrau permitido (teto aprendido anti-oscilação). */
  private ceiling = 0;
  /**
   * Teto escolhido no menu (v18): o dinâmico desce a partir dele
   * e volta até ele, nunca acima do que o jogador configurou.
   */
  private ceilingScale = 1;
  private emaMs = 16.7;
  private tightFor = 0;
  private slackFor = 0;
  private sinceChange = COOLDOWN;
  private lastUpAt = -Infinity;
  private clock = 0;

  /** Escala atual sobre a densidade base, sem passar do teto. */
  get scale(): number {
    return Math.min(this.ceilingScale, RESOLUTION_STEPS[this.step]);
  }

  /**
   * Novo teto do menu: recomeça nele e reaprende a oscilação.
   * Desligar o dinâmico no menu nem chama update — vale a escala
   * exata configurada, sem o jogo mexer sozinho.
   */
  setCeilingScale(scale: number): void {
    this.ceilingScale = Math.min(1, Math.max(0.5, scale));
    this.step = 0;
    this.ceiling = 0;
    this.emaMs = 16.7;
    this.lastUpAt = -Infinity;
    this.reset();
    this.sinceChange = COOLDOWN;
  }

  /**
   * Alimenta um quadro (dt em segundos). Retorna true quando o
   * degrau mudou e o renderizador precisa reaplicar o tamanho.
   */
  update(dt: number): boolean {
    if (!(dt > 0)) return false;
    // Quadro acima de 250 ms não é ignorado (v5): é justamente
    // o travamento feio que precisa descer degrau. Entra
    // limitado a 100 ms na média e 250 ms nos temporizadores;
    // aba oculta volta, desce um degrau e sobe com a folga.
    const sampleDt = Math.min(dt, 0.25);
    this.clock += sampleDt;
    this.sinceChange += sampleDt;
    const ms = Math.min(dt * 1000, 100);
    // Média móvel rápida o bastante para reagir, lenta para não
    // perseguir um quadro isolado de carregamento.
    this.emaMs += (ms - this.emaMs) * Math.min(1, sampleDt * 4);

    if (this.emaMs > DOWN_MS) {
      this.tightFor += sampleDt;
      this.slackFor = 0;
    } else if (this.emaMs < UP_MS) {
      this.slackFor += sampleDt;
      this.tightFor = 0;
    } else {
      this.tightFor = 0;
      this.slackFor = 0;
    }

    if (this.sinceChange < COOLDOWN) return false;

    if (this.tightFor >= DOWN_AFTER && this.step < RESOLUTION_STEPS.length - 1) {
      // Desceu logo depois de subir: o degrau de cima não se sustenta.
      if (this.clock - this.lastUpAt < 20) {
        this.ceiling = Math.max(this.ceiling, this.step + 1);
      }
      // Travando feio (média acima de 34 ms): desce dois
      // degraus de uma vez — um só não tira do sufoco e o
      // jogador sente segundos de travamento até o próximo.
      this.step = Math.min(
        RESOLUTION_STEPS.length - 1,
        this.step + (this.emaMs > 34 ? 2 : 1),
      );
      this.reset();
      return true;
    }
    if (this.slackFor >= UP_AFTER && this.step > this.ceiling) {
      this.step--;
      this.lastUpAt = this.clock;
      this.reset();
      return true;
    }
    return false;
  }

  private reset(): void {
    this.tightFor = 0;
    this.slackFor = 0;
    this.sinceChange = 0;
  }
}
