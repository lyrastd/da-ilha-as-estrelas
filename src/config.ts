/**
 * Configuração central (Camada 3: coleta, construção, ferramentas, exploração).
 * A seed fixa garante a mesma ilha em toda execução (determinística).
 * Camadas futuras leem daqui em vez de espalhar números pelo código.
 */
export const CONFIG = {
  seed: 20261223,
  island: {
    /**
     * Ilha triplicada (v25): dimensões lineares ×3 em relação à
     * v24 (costa de 62–90 m para 186–270 m; área ~×9). Vegetação
     * e recursos crescem ×5–×6, não ×9: densidade local continua
     * legível e o culling por distância segura o custo visível.
     */
    radius: 285,
    /** Tamanho do plano de terreno gerado. */
    terrainSize: 780,
    /** Resolução da malha (segmentos por lado; passo ~2,03 m). */
    terrainSegments: 384,
    trees: 1548,
    rocks: 840,
    /** Tufos de grama instanciados, cortados por distância. */
    grassTufts: 8970,
    /** Mato baixo rasteiro instanciado, cortado por distância. */
    groundCover: 10200,
    /** Flores decorativas não coletáveis (caule + cabeça, instanciadas). */
    decorativeFlowers: 1440,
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
    seaCurrentRadius: 400,
    /** Limite absoluto no mar (a corrente impede chegar seco aqui). */
    seaLimitRadius: 470,
    /** Nasce na praia sul, olhando para o centro da ilha (-Z). */
    spawn: { x: 12, z: 204 },
  },
  resources: {
    /** Quantidade por tipo espalhada pela ilha. */
    counts: {
      galho: 180, pedra: 170, fibra: 190, fruta: 150, concha: 160,
      fruta_dourada: 70, erva: 110, bambu: 60, flor: 90, galho_seco: 130,
    },
    /** Alcance da coleta (m). Diminuído de 3,4 para 2,7 (mira precisa). */
    interactRadius: 2.7,
    /** Respawn lento: entre 3 e 5 minutos, só longe do jogador. */
    respawnMinSeconds: 180,
    respawnMaxSeconds: 300,
  },
  render: {
    maxPixelRatio: 1.75,
    fogNear: 120,
    fogFar: 520,
  },
} as const;
