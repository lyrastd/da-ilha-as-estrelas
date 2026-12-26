/**
 * Configuração central (Camada 3: coleta, construção, ferramentas, exploração).
 * A seed fixa garante a mesma ilha em toda execução (determinística).
 * Camadas futuras leem daqui em vez de espalhar números pelo código.
 */
export const CONFIG = {
  seed: 20261223,
  island: {
    /**
     * Camada 5 · v6: volta ao raio original validado
     * (120 → 95 m, costa ~62–90 m), mantendo densidade,
     * streaming, amortização, clima e sons. Conteúdo
     * proporcional à área (×0,63): mesma densidade da v5,
     * menos instância total para gerenciar.
     */
    radius: 95,
    /** Tamanho do plano de terreno gerado. */
    terrainSize: 270,
    /** Resolução da malha (segmentos por lado; passo ~1,69 m). */
    terrainSegments: 160,
    trees: 152,
    rocks: 83,
    /** Tufos de grama instanciados, em streaming por raio. */
    grassTufts: 740,
    /** Mato baixo rasteiro instanciado, em streaming por raio. */
    groundCover: 846,
    /** Flores decorativas não coletáveis (caule + cabeça, instanciadas). */
    decorativeFlowers: 120,
  },
  player: {
    eyeHeight: 1.7,
    walkSpeed: 4.6,
    runSpeed: 8,
    jumpSpeed: 6.2,
    gravity: 17,
    /** Profundidade (m) a partir da qual vadear vira nado. */
    swimDepth: 1.25,
    /** Altura do olho sobre a superfície nadando. */
    swimEyeHeight: 0.45,
    swimSpeed: 2.6,
    swimFastSpeed: 4.3,
    /** Velocidade vertical ao subir/mergulhar. */
    diveSpeed: 2.4,
    /** Raio onde a corrente do mar aberto começa a empurrar de volta. */
    seaCurrentRadius: 135,
    /** Limite absoluto no mar (a corrente impede chegar seco aqui). */
    seaLimitRadius: 161,
    /** Nasce na praia sul, olhando para o centro da ilha (-Z). */
    spawn: { x: 4, z: 68 },
  },
  resources: {
    /** Quantidade por tipo espalhada pela ilha. */
    counts: {
      galho: 19, pedra: 18, fibra: 20, fruta: 16, concha: 17,
      fruta_dourada: 8, erva: 12, bambu: 6, flor: 9, galho_seco: 14,
    },
    /** Alcance da coleta (m). Diminuído de 3,4 para 2,7 (mira precisa). */
    interactRadius: 2.7,
    /** Respawn lento: entre 3 e 5 minutos, só longe do jogador. */
    respawnMinSeconds: 180,
    respawnMaxSeconds: 300,
  },
  render: {
    maxPixelRatio: 1.75,
    // Névoa discreta de tempo limpo: só ofusca o distante.
    fogNear: 160,
    fogFar: 460,
  },
} as const;
