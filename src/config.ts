/**
 * Configuração central (Camada 3: coleta, construção, ferramentas, exploração).
 * A seed fixa garante a mesma ilha em toda execução (determinística).
 * Camadas futuras leem daqui em vez de espalhar números pelo código.
 */
export const CONFIG = {
  seed: 20261223,
  island: {
    /**
     * Ilha no dobro (Camada 5 · v2): dimensões lineares ×2 em
     * relação à original (costa de 62–90 m para 124–180 m; área
     * ~×4). A triplicada da v25 travava no aparelho do Thiago;
     * o dobro + streaming por raio mantém ilha grande com folga.
     * Contagens proporcionais à área da triplicada (×4/9), mesma
     * densidade local legível.
     */
    radius: 190,
    /** Tamanho do plano de terreno gerado. */
    terrainSize: 520,
    /** Resolução da malha (segmentos por lado; passo ~2,03 m). */
    terrainSegments: 256,
    trees: 688,
    rocks: 373,
    /** Tufos de grama instanciados, em streaming por raio. */
    grassTufts: 3987,
    /** Mato baixo rasteiro instanciado, em streaming por raio. */
    groundCover: 4533,
    /** Flores decorativas não coletáveis (caule + cabeça, instanciadas). */
    decorativeFlowers: 640,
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
    seaCurrentRadius: 270,
    /** Limite absoluto no mar (a corrente impede chegar seco aqui). */
    seaLimitRadius: 320,
    /** Nasce na praia sul, olhando para o centro da ilha (-Z). */
    spawn: { x: 8, z: 136 },
  },
  resources: {
    /** Quantidade por tipo espalhada pela ilha. */
    counts: {
      galho: 80, pedra: 76, fibra: 84, fruta: 67, concha: 71,
      fruta_dourada: 31, erva: 49, bambu: 27, flor: 40, galho_seco: 58,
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
