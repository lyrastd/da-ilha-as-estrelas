/**
 * Configuração central (Camada 3: coleta, construção, ferramentas, exploração).
 * A seed fixa garante a mesma ilha em toda execução (determinística).
 * Camadas futuras leem daqui em vez de espalhar números pelo código.
 */
export const CONFIG = {
  seed: 20261223,
  island: {
    /** Raio aproximado da ilha em metros. */
    radius: 95,
    /** Tamanho do plano de terreno gerado. */
    terrainSize: 260,
    /** Resolução da malha (segmentos por lado). */
    terrainSegments: 190,
    trees: 258,
    rocks: 140,
    /** Tufos de grama (reduzidos de 2.600: flora nova entra sem pesar). */
    grassTufts: 1495,
    /** Mato baixo rasteiro (reduzido de 3.000 a pedido do Thiago). */
    groundCover: 1700,
    /** Flores decorativas não coletáveis (caule + cabeça, instanciadas). */
    decorativeFlowers: 240,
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
    seaCurrentRadius: 175,
    /** Limite absoluto no mar (a corrente impede chegar seco aqui). */
    seaLimitRadius: 195,
    /** Nasce na praia sul, olhando para o centro da ilha (-Z). */
    spawn: { x: 4, z: 68 },
  },
  resources: {
    /** Quantidade por tipo espalhada pela ilha. */
    counts: {
      galho: 36, pedra: 34, fibra: 38, fruta: 30, concha: 32,
      fruta_dourada: 14, erva: 22, bambu: 12, flor: 18, galho_seco: 26,
    },
    /** Alcance da coleta (m). Diminuído de 3,4 para 2,7 (mira precisa). */
    interactRadius: 2.7,
    /** Respawn lento: entre 3 e 5 minutos, só longe do jogador. */
    respawnMinSeconds: 180,
    respawnMaxSeconds: 300,
  },
  render: {
    maxPixelRatio: 1.75,
    fogNear: 90,
    fogFar: 340,
  },
} as const;
