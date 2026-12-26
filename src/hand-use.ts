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
}

/**
 * O que o clique faz com o que está na mão. Comida pronta no
 * espeto e água na concha mandam no clique — mirar um alvo não
 * transforma comer/beber em golpe; E continua coletando.
 */
export function handUseAction(state: HandUseState): HandUseAction {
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
  if (state.toolKind) return 'golpear';
  return 'gesto';
}

/**
 * Alvo dentro do alcance da mira: só aí o golpe acerta e
 * desgasta. Fora do alcance é ar — anima e não desgasta.
 */
export function withinAimReach(distance: number, reach: number): boolean {
  return distance >= 0 && distance <= reach;
}
