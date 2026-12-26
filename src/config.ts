/**
 * Configuração central (Camada 3: coleta, construção, ferramentas, exploração).
 * A seed fixa garante a mesma ilha em toda execução (determinística).
 * Camadas futuras leem daqui em vez de espalhar números pelo código.
 */
export const CONFIG = {
  seed: 20261223,
  island: {
    /**
     * Camada 5 · v3: desempenho pela densidade primeiro e ilha um
     * pouco menor (raio 190 → 160 m, costa ~104–152 m). As
     * contagens caem mais que a área: mata continua mata nas
     * manchas densas, mas clareira/orla respiram e o raio ao
     * redor do jogador desenha bem menos instância.
     */
    radius: 160,
    /** Tamanho do plano de terreno gerado. */
    terrainSize: 440,
    /** Resolução da malha (segmentos por lado; passo ~1,72 m). */
    terrainSegments: 256,
    trees: 430,
    rocks: 235,
    /** Tufos de grama instanciados, em streaming por raio. */
    grassTufts: 2100,
    /** Mato baixo rasteiro instanciado, em streaming por raio. */
    groundCover: 2400,
    /** Flores decorativas não coletáveis (caule + cabeça, instanciadas). */
    decorativeFlowers: 340,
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
    seaCurrentRadius: 228,
    /** Limite absoluto no mar (a corrente impede chegar seco aqui). */
    seaLimitRadius: 270,
    /** Nasce na praia sul, olhando para o centro da ilha (-Z). */
    spawn: { x: 7, z: 115 },
  },
  resources: {
    /** Quantidade por tipo espalhada pela ilha. */
    counts: {
      galho: 54, pedra: 52, fibra: 56, fruta: 45, concha: 48,
      fruta_dourada: 21, erva: 33, bambu: 18, flor: 27, galho_seco: 39,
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
