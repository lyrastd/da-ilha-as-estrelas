/**
 * Clique conforme o que está na mão (Camada 6 · v5) — lógica
 * pura, lida pelo input e pelos testes da mesma fonte.
 *
 * Regra do Thiago: o clique interage conforme o que o jogador
 * está segurando — espeto com carne assada come, concha com
 * água bebe, ferramenta bate/usa conforme o que mira dentro do
 * alcance da mira, com animação de golpe sempre, mesmo mirando
 * no ar. Desgaste só ao acertar (quem chama resolve o acerto).
 */

export type HandUseAction =
  /** Espeto com comida pronta/queimada: comer direto do espeto. */
  | 'comer-espeto'
  /** Espeto com comida crua sobre fogo aceso: segurar assando. */
  | 'assar-espeto'
  /** Concha com água na mão: beber, em qualquer lugar. */
  | 'beber-concha'
  /** Concha vazia na água/chuva: encher. */
  | 'encher-concha'
  /** Comida empilhável na mão: clique come, mire onde mirar. */
  | 'comer-item'
  /** Pedra na mão mirando fogueira apagada: fricção (v7). */
  | 'friccao-pedra'
  /** Tocha acesa mirando madeira: colocar fogo (v9). */
  | 'colocar-fogo'
  /** Tocha acesa mirando bicho vivo: queimar (v11). */
  | 'queimar-bicho'
  /** Item empilhável: golpe com o item, sem consumir nem desgastar. */
  | 'golpear-item'
  /** Ferramenta: golpe/uso no alvo mirado dentro do alcance. */
  | 'golpear'
  /** Mão vazia, espeto sem comida pronta, concha vazia fora
   *  d'água: gesto no ar, sem desgastar nada. */
  | 'gesto';

export interface HandUseState {
  /** Ferramenta equipada (kind), ou null (mão vazia/concha). */
  toolKind: string | null;
  /** Comida no espeto equipado: nenhuma, crua, pronta ou queimada. */
  skewerStage: 'nenhuma' | 'crua' | 'pronta' | 'queimada';
  /** Dá para manter assando agora (fogo aceso mirado). */
  canRoast: boolean;
  /** Concha-recipiente segurada na mão. */
  shellEquipped: boolean;
  /** Há concha com água (a segurada lê como cheia). */
  shellHasWater: boolean;
  /** Ação de água contextual: encher na água/chuva, ou nenhuma. */
  waterAction: 'encher' | 'encher-chuva' | 'beber' | null;
  /** Item empilhável segurado (barra de segurar, v7), ou null. */
  heldItemId?: string | null;
  /** O item segurado é comida (clique come). */
  heldItemFood?: boolean;
  /** Mira numa fogueira apagada com combustível (fricção). */
  aimedUnlitCampfire?: boolean;
  /** Tocha equipada está acesa (v9). */
  torchLit?: boolean;
  /** Mira num nó inflamável dentro do alcance (v9). */
  aimedFlammable?: boolean;
  /** Mira num bicho vivo dentro do alcance (v11). */
  aimedAnimal?: boolean;
}

/**
 * O que o clique faz com o que está na mão. Comida pronta no
 * espeto e água na concha mandam no clique — mirar um alvo não
 * transforma comer/beber em golpe; E continua coletando.
 */
export function handUseAction(state: HandUseState): HandUseAction {
  // Espeto com comida pronta manda no clique indiferente da
  // mira (regra do Thiago, reforçada na v7): comer do espeto
  // é só clicar segurando o espeto com a carne.
  if (state.toolKind === 'espeto') {
    if (state.skewerStage === 'pronta'
      || state.skewerStage === 'queimada') return 'comer-espeto';
    if (state.canRoast) return 'assar-espeto';
    return 'gesto';
  }
  if (state.shellEquipped) {
    if (state.shellHasWater) return 'beber-concha';
    if (state.waterAction === 'encher'
      || state.waterAction === 'encher-chuva') return 'encher-concha';
    return 'gesto';
  }
  // Bicho na frente da madeira: a chama encosta nele primeiro.
  if (state.toolKind === 'tocha' && state.torchLit
    && state.aimedAnimal) return 'queimar-bicho';
  if (state.toolKind === 'tocha' && state.torchLit
    && state.aimedFlammable) return 'colocar-fogo';
  if (state.toolKind) return 'golpear';
  if (state.heldItemId) {
    if (state.heldItemFood) return 'comer-item';
    if (state.heldItemId === 'pedra' && state.aimedUnlitCampfire) {
      return 'friccao-pedra';
    }
    return 'golpear-item';
  }
  return 'gesto';
}

/**
 * Alvo dentro do alcance da mira: só aí o golpe acerta e
 * desgasta. Fora do alcance é ar — anima e não desgasta.
 */
export function withinAimReach(distance: number, reach: number): boolean {
  return distance >= 0 && distance <= reach;
}

/**
 * Estado do golpe da mão (Camada 6 · v6) — lógica pura.
 *
 * Causa do defeito apontado pelo Thiago ("a mão não está se
 * movendo ao clicar com a ferramenta empunhada"): o
 * setHoldAmount(null) chamado a cada quadro fora do espeto
 * assando caía no mesmo caminho da prévia e APAGAVA o golpe
 * recém-disparado pelo clique, antes de ele interpolar
 * inicial→final. Aqui os três estados são separados:
 * - golpe cronometrado (clique): inicial→final→inicial;
 * - segurar (espeto assando): fração fixa enquanto segura;
 * - prévia (bancada de closes): fração fixa para a foto.
 * Soltar o segurar (null) NUNCA cancela o golpe do clique;
 * segurar de verdade (fração) é que assume a pose.
 */
export class HandSwing {
  private preview: number | null = null;
  private hold: number | null = null;
  private startedAt = 0;
  private durationMs = 300;
  private timedActive = false;

  /** Clique: dispara o golpe cronometrado inicial→final→inicial. */
  start(nowMs: number, durationMs: number): void {
    this.preview = null;
    this.hold = null;
    this.startedAt = nowMs;
    this.durationMs = Math.max(1, durationMs);
    this.timedActive = true;
  }

  /**
   * Segurar assando: fração fixa assume a pose. null é só
   * "não está segurando" — não cancela golpe nenhum.
   */
  setHold(amount: number | null): void {
    this.hold = amount === null
      ? null
      : Math.min(1, Math.max(0, amount));
    if (amount !== null) this.timedActive = false;
  }

  /** Prévia da bancada: fração fixa, ou null devolve o normal. */
  setPreview(amount: number | null): void {
    this.preview = amount === null
      ? null
      : Math.min(1, Math.max(0, amount));
    if (amount !== null) {
      this.timedActive = false;
      this.hold = null;
    }
  }

  /** Troca de ferramenta/concha: nada herdado na nova mão. */
  cancel(): void {
    this.preview = null;
    this.hold = null;
    this.timedActive = false;
  }

  /** Golpe cronometrado ainda interpolando? */
  get active(): boolean {
    return this.timedActive;
  }

  /** Há pose fixa (segurar/prévia) mandando na mão? */
  get held(): boolean {
    return this.preview !== null || this.hold !== null;
  }

  /** Fração inicial→final agora (0 = inicial, 1 = final). */
  amount(nowMs: number): number {
    if (this.preview !== null) return this.preview;
    if (this.hold !== null) return this.hold;
    if (!this.timedActive) return 0;
    const progress = (nowMs - this.startedAt) / this.durationMs;
    if (progress >= 1) {
      this.timedActive = false;
      return 0;
    }
    if (progress <= 0) return 0;
    // Ida e volta com a mesma suavização da prévia do editor
    // (easeInOut por trecho), sem parada no fim: o tempo total
    // continua sendo o tempo do golpe do jogo.
    const easeInOut = (t: number): number => (t < 0.5
      ? 2 * t * t
      : 1 - Math.pow(-2 * t + 2, 2) / 2);
    return progress < 0.5
      ? easeInOut(progress * 2)
      : easeInOut((1 - progress) * 2);
  }
}
