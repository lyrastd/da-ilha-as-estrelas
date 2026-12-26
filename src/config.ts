/**
 * Configuração central (Camada 3: coleta, construção, ferramentas, exploração).
 * A seed fixa garante a mesma ilha em toda execução (determinística).
 * Camadas futuras leem daqui em vez de espalhar números pelo código.
 */
import { ACTIVE_PROFILE } from './world';

export const CONFIG = {
  // Seed da ilha carregada (v14): origem mantém a seed validada;
  // a vila tem seed própria, forma e conteúdo próprios.
  seed: ACTIVE_PROFILE.seed,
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
    trees: ACTIVE_PROFILE.trees,
    rocks: ACTIVE_PROFILE.rocks,
    /** Tufos de grama instanciados, em streaming por raio. */
    grassTufts: ACTIVE_PROFILE.grassTufts,
    /** Mato baixo rasteiro instanciado, em streaming por raio. */
    groundCover: ACTIVE_PROFILE.groundCover,
    /** Flores decorativas não coletáveis (caule + cabeça, instanciadas). */
    decorativeFlowers: ACTIVE_PROFILE.decorativeFlowers,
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
    /**
     * Corrente do mar aberto vive em world.ts (seaCurrentAt, v15):
     * no canal entre as ilhas é contrária moderada e nadar cruza;
     * fora da rota empurra de volta sem nunca igualar o nado.
     * Limite absoluto fora da rota, o mesmo do barco.
     */
    seaLimitRadius: 305,
    /** Nasce na praia sul, olhando para o centro da ilha (-Z). */
    spawn: { ...ACTIVE_PROFILE.spawn },
  },
  resources: {
    /** Quantidade por tipo espalhada pela ilha. */
    counts: ACTIVE_PROFILE.resourceCounts as {
      galho: number; pedra: number; fibra: number; fruta: number;
      concha: number; fruta_dourada: number; erva: number;
      bambu: number; flor: number; galho_seco: number;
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
