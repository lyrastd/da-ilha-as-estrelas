/**
 * Opções gráficas perceptíveis (Camada 4 · v19).
 *
 * O Thiago notou o embaço da resolução dinâmica e pediu o menu bem
 * personalizável: cada opção que se vê tem controle fino próprio,
 * predefinição é só atalho e a abordagem dinâmica atual tem uma
 * chave explícita. Dinâmico ligado: a resolução escolhida é o teto
 * e o jogo pode descer degraus para manter a fluidez, voltando ao
 * teto quando sobra folga. Dinâmico desligado: vale exatamente o
 * que ele configurou, sem o jogo mexer sozinho em nada.
 *
 * Otimização invisível (corte por blocos, dirty flags, tick por
 * distância, quantização) não vira opção: não se percebe e não há
 * o que escolher nela.
 *
 * Regra do Thiago (Camada 5 · v7): com a adaptação dinâmica
 * LIGADA, os ajustes manuais de desempenho ficam desabilitados
 * no menu — visíveis mas travados, quem manda é o dinâmico
 * (resolução, nitidez, sombra, distâncias, névoa, ambiente e
 * billboarding apertam/afrouxam pelo desempenho). Desligou, os
 * manuais voltam a valer exatamente como configurados. Som,
 * campo de visão e brilho são gosto do jogador, não desempenho:
 * continuam dele nos dois modos.
 */
import { LEGACY_SAVE_KEYS, SHARED_SAVE_KEY } from './world';

export interface GraphicsSettings {
  /** Abordagem dinâmica atual: ajuste automático de resolução. */
  dynamicResolution: boolean;
  /** Resolução interna do mundo 3D (0,50–1,00 da densidade base). */
  resolutionScale: number;
  /** Teto de densidade de pixels sobre a tela (1,75 = padrão atual). */
  pixelDensityCap: number;
  /** Filtro de nitidez estilo CAS na ampliação do mundo 3D. */
  sharpnessEnabled: boolean;
  /**
   * Intensidade manual da nitidez (0–1). Com o dinâmico ligado ela
   * é o teto: a intensidade efetiva acompanha o degrau de resolução
   * e some em resolução cheia. Desligado, vale exatamente ela.
   */
  sharpnessIntensity: number;
  /** Mapa de sombra: 0 desliga; 256/512/1024/2048/4096. */
  shadowMapSize: number;
  /** Borda da sombra: 0 nítida, 1 suave (padrão atual), até 10 bem borrada. */
  shadowBlur: number;
  /** Alcance da sombra ao redor do jogador, em metros (70 = atual). */
  shadowDistance: number;
  /** Multiplicador da distância de desenho de vegetação e fontes. */
  vegetationDistance: number;
  /** Detalhe fino do bicho (pernas/pinças/olhos) até esta distância (m). */
  animalDetailDistance: number;
  /** Bicho terrestre desenhado até esta distância (m). */
  animalDrawDistance: number;
  /**
   * Billboard/impostor (v7): a partir desta distância árvore,
   * pedra grande e estrutura viram a imagem deles mesmos;
   * perto disso, modelo de verdade. Menor = impostor mais cedo.
   */
  billboardDistance: number;
  /** Qualidade do billboard (0,5–1,5): densidade do vapor da
   * nuvem e firmeza da silhueta/desvanecimento do impostor. */
  billboardQuality: number;
  /** Névoa: onde começa e onde fecha a vista, em metros. */
  fogNear: number;
  fogFar: number;
  /** Campo de visão vertical da câmera, em graus. */
  fieldOfView: number;
  /** Brilho geral (exposição), 1,08 = padrão atual. */
  brightness: number;
  /** Nuvens: opacidade/presença no céu (0 some, 1 = atual). */
  cloudAmount: number;
  /** Brilho e espuma do oceano (1 = atual). */
  oceanShine: number;
  /** Brilho das estrelas à noite (1 = atual). */
  starBrightness: number;
  /** Efeitos sonoros ligados (v24). */
  soundEnabled: boolean;
  /** Volume geral dos sons (0–1). */
  soundVolume: number;
  /** Moradores ativos na vila (0–8; reduzir alivia CPU/GPU). */
  npcPopulation: number;
  /** Morador desenhado até esta distância (m); lógica continua. */
  npcDrawDistance: number;
  /** Animação em tempo real até aqui; além, taxa cai por faixas. */
  npcAnimationDistance: number;
  /** Sombra do morador até aqui (m); 0 desliga a sombra deles. */
  npcShadowDistance: number;
  /** Percepção/rotina em tempo real até aqui; além, tick espaça. */
  npcLogicDistance: number;
  /** Rótulo do nome conhecido até aqui (m); 0 esconde. */
  npcLabelDistance: number;
}

export const SHADOW_MAP_SIZES = [0, 256, 512, 1024, 2048, 4096] as const;

/**
 * Padrão = valores atuais do jogo. A sombra padrão continua
 * dependendo da tela, como na v17: 512 no celular, 1024 na tela
 * grande. O dinâmico continua ligado por padrão — foi ele que
 * embaçou — mas agora dá para desligar e travar em cheia.
 */
export function defaultGraphicsSettings(smallScreen: boolean): GraphicsSettings {
  return {
    dynamicResolution: true,
    resolutionScale: 1,
    pixelDensityCap: 1.75,
    sharpnessEnabled: true,
    sharpnessIntensity: 0.65,
    shadowMapSize: smallScreen ? 512 : 1024,
    shadowBlur: 1,
    shadowDistance: 52,
    vegetationDistance: 1,
    animalDetailDistance: 45,
    animalDrawDistance: 130,
    billboardDistance: 64,
    billboardQuality: 1,
    // Névoa discreta de tempo limpo (Camada 5 · v2).
    fogNear: 160,
    fogFar: 460,
    fieldOfView: 72,
    brightness: 1.08,
    cloudAmount: 1,
    oceanShine: 1,
    starBrightness: 1,
    soundEnabled: true,
    soundVolume: 0.8,
    npcPopulation: 8,
    npcDrawDistance: 120,
    npcAnimationDistance: 42,
    npcShadowDistance: 38,
    npcLogicDistance: 55,
    npcLabelDistance: 20,
  };
}

const clamp = (value: number, min: number, max: number): number =>
  Math.min(max, Math.max(min, value));

function numberOr(value: unknown, fallback: number): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : fallback;
}

/** Save antigo/adulterado nunca quebra o menu: tudo volta ao trilho. */
export function normalizeGraphicsSettings(
  raw: unknown,
  smallScreen: boolean,
): GraphicsSettings {
  const base = defaultGraphicsSettings(smallScreen);
  if (!raw || typeof raw !== 'object') return base;
  const data = raw as Partial<Record<keyof GraphicsSettings, unknown>>;
  const shadowRaw = numberOr(data.shadowMapSize, base.shadowMapSize);
  const shadowMapSize = SHADOW_MAP_SIZES.reduce((best, size) =>
    Math.abs(size - shadowRaw) < Math.abs(best - shadowRaw) ? size : best,
  SHADOW_MAP_SIZES[0] as number);
  const fogNear = clamp(numberOr(data.fogNear, base.fogNear), 15, 300);
  const fogFar = clamp(
    Math.max(numberOr(data.fogFar, base.fogFar), fogNear + 40),
    80,
    1000,
  );
  return {
    dynamicResolution: typeof data.dynamicResolution === 'boolean'
      ? data.dynamicResolution
      : base.dynamicResolution,
    resolutionScale: clamp(numberOr(data.resolutionScale, base.resolutionScale), 0.5, 1),
    pixelDensityCap: clamp(numberOr(data.pixelDensityCap, base.pixelDensityCap), 0.75, 3),
    sharpnessEnabled: typeof data.sharpnessEnabled === 'boolean'
      ? data.sharpnessEnabled
      : base.sharpnessEnabled,
    sharpnessIntensity: clamp(
      numberOr(data.sharpnessIntensity, base.sharpnessIntensity), 0, 1,
    ),
    shadowMapSize,
    shadowBlur: clamp(numberOr(data.shadowBlur, base.shadowBlur), 0, 10),
    shadowDistance: clamp(numberOr(data.shadowDistance, base.shadowDistance), 30, 140),
    vegetationDistance: clamp(
      numberOr(data.vegetationDistance, base.vegetationDistance), 0.3, 2,
    ),
    animalDetailDistance: clamp(
      numberOr(data.animalDetailDistance, base.animalDetailDistance), 10, 180,
    ),
    animalDrawDistance: clamp(
      numberOr(data.animalDrawDistance, base.animalDrawDistance), 35, 420,
    ),
    billboardDistance: clamp(
      numberOr(data.billboardDistance, base.billboardDistance), 30, 160,
    ),
    billboardQuality: clamp(
      numberOr(data.billboardQuality, base.billboardQuality), 0.5, 1.5,
    ),
    fogNear,
    fogFar,
    fieldOfView: clamp(numberOr(data.fieldOfView, base.fieldOfView), 52, 102),
    brightness: clamp(numberOr(data.brightness, base.brightness), 0.65, 1.45),
    cloudAmount: clamp(numberOr(data.cloudAmount, base.cloudAmount), 0, 1),
    oceanShine: clamp(numberOr(data.oceanShine, base.oceanShine), 0, 2),
    starBrightness: clamp(numberOr(data.starBrightness, base.starBrightness), 0, 2),
    soundEnabled: typeof data.soundEnabled === 'boolean'
      ? data.soundEnabled
      : base.soundEnabled,
    soundVolume: clamp(numberOr(data.soundVolume, base.soundVolume), 0, 1),
    npcPopulation: Math.round(clamp(
      numberOr(data.npcPopulation, base.npcPopulation), 0, 8,
    )),
    npcDrawDistance: clamp(
      numberOr(data.npcDrawDistance, base.npcDrawDistance), 25, 200,
    ),
    npcAnimationDistance: clamp(
      numberOr(data.npcAnimationDistance, base.npcAnimationDistance), 8, 90,
    ),
    npcShadowDistance: clamp(
      numberOr(data.npcShadowDistance, base.npcShadowDistance), 0, 90,
    ),
    npcLogicDistance: clamp(
      numberOr(data.npcLogicDistance, base.npcLogicDistance), 12, 120,
    ),
    npcLabelDistance: clamp(
      numberOr(data.npcLabelDistance, base.npcLabelDistance), 0, 45,
    ),
  };
}

export type GraphicsPreset = 'desempenho' | 'equilibrado' | 'qualidade' | 'maxima';

/**
 * Predefinições são atalho, não substituto do ajuste fino: aplicam
 * um conjunto de valores aos controles, que continuam editáveis um
 * a um depois. A chave do dinâmico não muda sozinha.
 */
export function graphicsPreset(
  preset: GraphicsPreset,
  smallScreen: boolean,
  current: GraphicsSettings,
): GraphicsSettings {
  const base = defaultGraphicsSettings(smallScreen);
  const keep = {
    dynamicResolution: current.dynamicResolution,
    sharpnessEnabled: current.sharpnessEnabled,
    fieldOfView: current.fieldOfView,
    brightness: current.brightness,
    cloudAmount: current.cloudAmount,
    oceanShine: current.oceanShine,
    starBrightness: current.starBrightness,
    soundEnabled: current.soundEnabled,
    soundVolume: current.soundVolume,
  };
  switch (preset) {
    case 'desempenho':
      return {
        ...base, ...keep,
        resolutionScale: 0.72,
        pixelDensityCap: 1.25,
        sharpnessIntensity: 0.85,
        shadowMapSize: smallScreen ? 256 : 512,
        shadowBlur: 2,
        shadowDistance: 44,
        vegetationDistance: 0.62,
        animalDetailDistance: 34,
        animalDrawDistance: 88,
        billboardDistance: 44,
        billboardQuality: 0.7,
        fogNear: 110,
        fogFar: 360,
        npcPopulation: 4,
        npcDrawDistance: 70,
        npcAnimationDistance: 22,
        npcShadowDistance: 16,
        npcLogicDistance: 30,
        npcLabelDistance: 12,
      };
    case 'qualidade':
      return {
        ...base, ...keep,
        resolutionScale: 1,
        pixelDensityCap: 2.25,
        sharpnessIntensity: 0.45,
        shadowMapSize: smallScreen ? 1024 : 2048,
        shadowBlur: 1,
        shadowDistance: 88,
        vegetationDistance: 1.35,
        animalDetailDistance: 82,
        animalDrawDistance: 180,
        billboardDistance: 92,
        billboardQuality: 1.25,
        fogNear: 180,
        fogFar: 560,
        npcPopulation: 8,
        npcDrawDistance: 150,
        npcAnimationDistance: 55,
        npcShadowDistance: 50,
        npcLogicDistance: 75,
        npcLabelDistance: 24,
      };
    case 'maxima':
      return {
        ...base, ...keep,
        resolutionScale: 1,
        pixelDensityCap: 3,
        sharpnessIntensity: 0.3,
        shadowMapSize: smallScreen ? 2048 : 4096,
        shadowBlur: 1,
        shadowDistance: 112,
        vegetationDistance: 1.8,
        animalDetailDistance: 130,
        animalDrawDistance: 280,
        billboardDistance: 130,
        billboardQuality: 1.5,
        fogNear: 200,
        fogFar: 700,
        npcPopulation: 8,
        npcDrawDistance: 190,
        npcAnimationDistance: 75,
        npcShadowDistance: 70,
        npcLogicDistance: 100,
        npcLabelDistance: 32,
      };
    case 'equilibrado':
    default:
      return { ...base, ...keep };
  }
}

/**
 * Lê as opções guardadas no save do jogo (mesma chave do
 * ResourceSystem) antes de montar o renderizador, para a escolha
 * já valer na abertura. Sem save ou sem o campo: padrão atual.
 */
export function loadGraphicsSettings(smallScreen: boolean): GraphicsSettings {
  try {
    // Namespace do modo vigente (criativo não lê o save normal).
    let raw = window.localStorage.getItem(SHARED_SAVE_KEY);
    for (const key of LEGACY_SAVE_KEYS) {
      raw ??= window.localStorage.getItem(key);
    }
    if (!raw) return defaultGraphicsSettings(smallScreen);
    const data = JSON.parse(raw) as { graphics?: unknown };
    return normalizeGraphicsSettings(data.graphics, smallScreen);
  } catch {
    return defaultGraphicsSettings(smallScreen);
  }
}

/**
 * Intensidade efetiva do filtro de nitidez (v19).
 *
 * Dinâmico ligado: quem manda é o dinâmico (v7) — intensidade
 * própria acompanhando o degrau de resolução, cheia sem realce
 * e degrau menor realçando mais, sem ler o ajuste manual
 * travado. Dinâmico desligado: vale exatamente a intensidade
 * que o jogador configurou, em qualquer resolução. Filtro
 * desligado no manual: sem passada.
 */
export function effectiveSharpness(
  settings: GraphicsSettings,
  resolutionScale: number,
): number {
  if (!settings.dynamicResolution) {
    if (!settings.sharpnessEnabled || settings.sharpnessIntensity <= 0) return 0;
    return settings.sharpnessIntensity;
  }
  const t = clamp((1 - resolutionScale) / 0.5, 0, 1);
  return 0.65 * t * t * (3 - 2 * t);
}

/**
 * Ajustes que realmente valem (v7). Dinâmico desligado: os
 * manuais, exatamente como configurados. Dinâmico ligado: quem
 * manda é a adaptação — base equilibrada apertando conforme o
 * degrau de resolução vigente (pressão), sem ler os manuais
 * travados no menu. Som, campo de visão e brilho são gosto e
 * atravessam nos dois modos. Os manuais guardados não são
 * apagados: desligar o dinâmico devolve todos eles.
 */
export function effectiveGraphicsSettings(
  settings: GraphicsSettings,
  smallScreen: boolean,
  resolutionScale = 1,
): GraphicsSettings {
  if (!settings.dynamicResolution) return settings;
  const base = defaultGraphicsSettings(smallScreen);
  const pressure = clamp((1 - resolutionScale) / 0.5, 0, 1);
  const lerp = (a: number, b: number): number => a + (b - a) * pressure;
  return {
    ...base,
    dynamicResolution: true,
    fieldOfView: settings.fieldOfView,
    brightness: settings.brightness,
    soundEnabled: settings.soundEnabled,
    soundVolume: settings.soundVolume,
    shadowDistance: lerp(52, 40),
    vegetationDistance: lerp(1, 0.68),
    animalDetailDistance: lerp(45, 32),
    animalDrawDistance: lerp(130, 92),
    billboardDistance: lerp(82, 42),
    billboardQuality: lerp(1.15, 0.65),
    // Moradores sob pressão: menos corpos, desenho/animação/
    // sombra/pensamento mais curtos — manual guardado volta ao
    // desligar o dinâmico.
    npcPopulation: Math.round(lerp(8, 4)),
    npcDrawDistance: lerp(120, 70),
    npcAnimationDistance: lerp(42, 22),
    npcShadowDistance: lerp(38, 16),
    npcLogicDistance: lerp(55, 30),
    npcLabelDistance: lerp(20, 12),
  };
}
