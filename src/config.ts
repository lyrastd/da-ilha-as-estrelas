/**
 * Configuração central (Camada 3: coleta, construção, ferramentas, exploração).
 * A seed fixa garante a mesma ilha em toda execução (determinística).
 * Camadas futuras leem daqui em vez de espalhar números pelo código.
 */
export const CONFIG = {
  seed: 20261223,
  island: {
    /**
     * Camada 5 · v4: meio-termo (raio 160 → 120 m, costa
     * ~78–114 m) e gerenciamento amortizado por quadros.
     * Conteúdo proporcional à área (×0,5625): mesma densidade
     * da v3, menos instância total para gerenciar.
     */
    radius: 120,
    /** Tamanho do plano de terreno gerado. */
    terrainSize: 340,
    /** Resolução da malha (segmentos por lado; passo ~1,77 m). */
    terrainSegments: 192,
    trees: 242,
    rocks: 132,
    /** Tufos de grama instanciados, em streaming por raio. */
    grassTufts: 1180,
    /** Mato baixo rasteiro instanciado, em streaming por raio. */
    groundCover: 1350,
    /** Flores decorativas não coletáveis (caule + cabeça, instanciadas). */
    decorativeFlowers: 191,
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
    seaCurrentRadius: 171,
    /** Limite absoluto no mar (a corrente impede chegar seco aqui). */
    seaLimitRadius: 203,
    /** Nasce na praia sul, olhando para o centro da ilha (-Z). */
    spawn: { x: 5, z: 86 },
  },
  resources: {
    /** Quantidade por tipo espalhada pela ilha. */
    counts: {
      galho: 30, pedra: 29, fibra: 32, fruta: 25, concha: 27,
      fruta_dourada: 12, erva: 19, bambu: 10, flor: 15, galho_seco: 22,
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
