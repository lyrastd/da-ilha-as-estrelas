/**
 * Camada 4 — lógica pura de animais, caça e pá.
 *
 * Nada aqui depende de Three.js ou DOM: espécies, fuga, dano de
 * caça, rendimento da carcaça, grade de buracos e pontos
 * soterrados são regra testável em Node. O desenho e o
 * comportamento no mundo vivem em wildlife.ts.
 *
 * Regra do Thiago que ordena as camadas: recurso antes da
 * necessidade — animais são o recurso de comida, então eles vêm
 * antes de fome/sede. Carne crua/assada, couro, osso e pena
 * entram na mochila agora; comer e usar são camadas futuras.
 */
import type { ItemId, ToolKind } from './items';
import { clamp, fbm, lerp, makeRng, smoothstep, valueNoise } from './noise';

export type Species =
  | 'caranguejo' | 'gaivota' | 'tartaruga' | 'porco' | 'peixe'
  | 'lagarto' | 'cabra' | 'garca' | 'borboleta'
  | 'onca' | 'javali'
  // Camada 7 · v14 (desenho do Thiago): domésticos da vila e
  // selvagens novos. Boi/vaca é uma espécie só ('boi') com dois
  // modelos conforme o sexo; o restante muda só detalhe e nome.
  | 'cachorro' | 'gato' | 'papagaio'
  | 'cobra' | 'macaco' | 'boi';

/** Sexo do indivíduo: muda nome e detalhe; só boi/vaca troca o modelo. */
export type AnimalSex = 'macho' | 'femea';

const SEX_LABELS: Record<Species, Record<AnimalSex, string>> = {
  caranguejo: { macho: 'Caranguejo', femea: 'Carangueja' },
  gaivota: { macho: 'Gaivota macho', femea: 'Gaivota fêmea' },
  tartaruga: { macho: 'Tartaruga macho', femea: 'Tartaruga fêmea' },
  porco: { macho: 'Porco do mato', femea: 'Porca do mato' },
  peixe: { macho: 'Peixe', femea: 'Peixe fêmea' },
  lagarto: { macho: 'Lagarto', femea: 'Lagarta' },
  cabra: { macho: 'Bode', femea: 'Cabra' },
  garca: { macho: 'Garça macho', femea: 'Garça fêmea' },
  borboleta: { macho: 'Borboleta macho', femea: 'Borboleta fêmea' },
  onca: { macho: 'Onça-pintada macho', femea: 'Onça-pintada fêmea' },
  javali: { macho: 'Javali', femea: 'Javalina' },
  cachorro: { macho: 'Cachorro', femea: 'Cadela' },
  gato: { macho: 'Gato', femea: 'Gata' },
  papagaio: { macho: 'Papagaio', femea: 'Papagaia' },
  cobra: { macho: 'Cobra macho', femea: 'Cobra fêmea' },
  macaco: { macho: 'Macaco', femea: 'Macaca' },
  boi: { macho: 'Boi', femea: 'Vaca' },
};

/** Nome do bicho conforme o sexo (cachorro/cadela, boi/vaca…). */
export function animalSexLabel(species: Species, sex: AnimalSex): string {
  return SEX_LABELS[species][sex];
}

/** Domésticos moram na vila, perto das casas e dos moradores. */
export function isDomestic(species: Species): boolean {
  return species === 'cachorro' || species === 'gato'
    || species === 'papagaio';
}

/** Aves que voam de verdade (levantam voo fugindo). */
export function isFlyingBird(species: Species): boolean {
  return species === 'gaivota' || species === 'garca'
    || species === 'papagaio';
}

/** Como a espécie se vira na água: só nada quem sabe nadar. */
export type SwimKind = 'aquatico' | 'bom' | 'flutua' | 'ruim' | 'nao_nada' | 'voa';

export interface SpeciesSpec {
  label: string;
  plural: string;
  /** Quantos vivos na ilha ao mesmo tempo (orçamento leve). */
  count: number;
  /** Vida conforme o tamanho (casco da tartaruga aguenta). */
  hp: number;
  /** Velocidade pastando/andando (m/s). */
  walkSpeed: number;
  /** Velocidade fugindo (m/s). */
  fleeSpeed: number;
  /** Alcance máximo da visão em condições boas (m). */
  visionRange: number;
  /** Meio-ângulo do campo de visão ao redor do olhar (rad). */
  visionHalfAngle: number;
  /** Alcance da audição com o jogador correndo (m); devagar, quase nada. */
  hearingRange: number;
  /** Tendência da espécie a ficar distraída comendo/pastando. */
  distractionChance: number;
  /** Raio do corpo para mira/acerto (m). */
  bodyRadius: number;
  /** Altura do centro do corpo sobre o apoio (m). */
  bodyHeight: number;
  /** Bicho pequeno cai e fica preso no fosso. */
  trappable: boolean;
  /** Tamanhos dos grupos sociais (vara/bando/cardume); tartaruga é solitária. */
  groupSizes: number[];
  /** Raio em que o grupo se mantém junto, sem colar um no outro (m). */
  groupRadius: number;
  /** Distância em que o susto de um assusta o grupo (m). */
  alarmRadius: number;
  /** Partes da carcaça na ordem de coleta: couro/penas, carne, ossos. */
  yields: ItemId[];
  /** Relação com a água (nadar/flutuar/passar dificuldade). */
  swim: SwimKind;
  /** Profundidade confortável vadeando antes de precisar nadar (m). */
  wadeDepth: number;
  /** Caçável rende carcaça; decorativa só vive na ilha. */
  huntable: boolean;
}

export const SPECIES: Record<Species, SpeciesSpec> = {
  caranguejo: {
    label: 'Caranguejo', plural: 'Caranguejos', count: 5, hp: 2,
    walkSpeed: 0.55, fleeSpeed: 2.8, visionRange: 10,
    visionHalfAngle: 2.25, hearingRange: 7, distractionChance: 0.46,
    bodyRadius: 0.34, bodyHeight: 0.16, trappable: true,
    groupSizes: [3, 2], groupRadius: 3.2, alarmRadius: 12,
    yields: ['carne_crua'], swim: 'bom', wadeDepth: 0.65, huntable: true,
  },
  gaivota: {
    label: 'Gaivota', plural: 'Gaivotas', count: 4, hp: 2,
    walkSpeed: 0.8, fleeSpeed: 7.8, visionRange: 36,
    visionHalfAngle: 1.62, hearingRange: 12, distractionChance: 0.14,
    bodyRadius: 0.36, bodyHeight: 0.32, trappable: false,
    groupSizes: [2, 2], groupRadius: 4.5, alarmRadius: 20,
    yields: ['pena', 'pena', 'carne_crua', 'osso'], swim: 'flutua', wadeDepth: 0.35, huntable: true,
  },
  tartaruga: {
    label: 'Tartaruga', plural: 'Tartarugas', count: 2, hp: 6,
    walkSpeed: 0.35, fleeSpeed: 1, visionRange: 9,
    visionHalfAngle: 1.18, hearingRange: 5, distractionChance: 0.3,
    bodyRadius: 0.55, bodyHeight: 0.3, trappable: true,
    groupSizes: [1, 1], groupRadius: 0, alarmRadius: 0,
    yields: ['couro', 'carne_crua', 'carne_crua', 'osso'], swim: 'bom', wadeDepth: 0.8, huntable: true,
  },
  porco: {
    label: 'Porco do mato', plural: 'Porcos do mato', count: 5, hp: 9,
    walkSpeed: 1.1, fleeSpeed: 5.9, visionRange: 26,
    visionHalfAngle: 1.06, hearingRange: 16, distractionChance: 0.42,
    bodyRadius: 0.62, bodyHeight: 0.55, trappable: true,
    groupSizes: [3, 2], groupRadius: 5.5, alarmRadius: 18,
    yields: ['couro', 'couro', 'carne_crua', 'carne_crua', 'carne_crua', 'osso', 'osso'],
    swim: 'ruim', wadeDepth: 0.32, huntable: true,
  },
  peixe: {
    label: 'Peixe', plural: 'Peixes', count: 6, hp: 1.5,
    walkSpeed: 1.2, fleeSpeed: 4.5, visionRange: 10,
    visionHalfAngle: 2.35, hearingRange: 6, distractionChance: 0.26,
    bodyRadius: 0.22, bodyHeight: 0, trappable: false,
    groupSizes: [3, 3], groupRadius: 2.6, alarmRadius: 10,
    yields: ['carne_crua', 'osso'], swim: 'aquatico', wadeDepth: 99, huntable: true,
  },
  lagarto: {
    label: 'Lagarto', plural: 'Lagartos', count: 2, hp: 2.5,
    walkSpeed: 0.75, fleeSpeed: 4.2, visionRange: 15,
    visionHalfAngle: 1.85, hearingRange: 8, distractionChance: 0.38,
    bodyRadius: 0.3, bodyHeight: 0.18, trappable: true,
    groupSizes: [1, 1], groupRadius: 0, alarmRadius: 0,
    yields: ['couro', 'carne_crua'], swim: 'nao_nada', wadeDepth: 0.1,
    huntable: true,
  },
  cabra: {
    label: 'Cabra', plural: 'Cabras', count: 3, hp: 7,
    walkSpeed: 1.15, fleeSpeed: 6.4, visionRange: 28,
    visionHalfAngle: 1.22, hearingRange: 15, distractionChance: 0.34,
    bodyRadius: 0.52, bodyHeight: 0.62, trappable: false,
    groupSizes: [2, 1], groupRadius: 5, alarmRadius: 19,
    yields: ['couro', 'couro', 'carne_crua', 'carne_crua', 'carne_crua', 'osso'],
    swim: 'ruim', wadeDepth: 0.3, huntable: true,
  },
  garca: {
    label: 'Garça', plural: 'Garças', count: 2, hp: 2.5,
    walkSpeed: 0.65, fleeSpeed: 8.4, visionRange: 40,
    visionHalfAngle: 1.58, hearingRange: 12, distractionChance: 0.16,
    bodyRadius: 0.34, bodyHeight: 0.72, trappable: false,
    groupSizes: [1, 1], groupRadius: 4.2, alarmRadius: 20,
    yields: ['pena', 'pena', 'carne_crua', 'osso'],
    swim: 'flutua', wadeDepth: 0.55, huntable: true,
  },
  borboleta: {
    label: 'Borboleta', plural: 'Borboletas', count: 2, hp: 0.5,
    walkSpeed: 1.25, fleeSpeed: 2.6, visionRange: 7,
    visionHalfAngle: 2.5, hearingRange: 3, distractionChance: 0.55,
    bodyRadius: 0.14, bodyHeight: 0.1, trappable: false,
    groupSizes: [1, 1], groupRadius: 3.2, alarmRadius: 6,
    yields: [], swim: 'voa', wadeDepth: 0, huntable: false,
  },
  // Hostis (Camada 6 · v11): onça é o predador da mata —
  // solitária, enxerga longe e caça quem ela identifica;
  // javali é o defensivo de presas — anda em grupo pequeno e
  // investe em quem encurrala, fere ou encosta nele.
  onca: {
    label: 'Onça-pintada', plural: 'Onças-pintadas', count: 1, hp: 14,
    walkSpeed: 1.5, fleeSpeed: 7.4, visionRange: 34,
    visionHalfAngle: 1.08, hearingRange: 20, distractionChance: 0.12,
    bodyRadius: 0.62, bodyHeight: 0.62, trappable: false,
    groupSizes: [1], groupRadius: 0, alarmRadius: 0,
    yields: ['couro', 'couro', 'carne_crua', 'carne_crua', 'osso', 'osso'],
    swim: 'bom', wadeDepth: 0.42, huntable: true,
  },
  javali: {
    label: 'Javali', plural: 'Javalis', count: 2, hp: 12,
    walkSpeed: 1.15, fleeSpeed: 6.6, visionRange: 24,
    visionHalfAngle: 1.02, hearingRange: 17, distractionChance: 0.3,
    bodyRadius: 0.66, bodyHeight: 0.6, trappable: false,
    groupSizes: [2], groupRadius: 5, alarmRadius: 18,
    yields: ['couro', 'couro', 'carne_crua', 'carne_crua', 'carne_crua', 'carne_crua', 'osso', 'osso'],
    swim: 'ruim', wadeDepth: 0.32, huntable: true,
  },
  // Domésticos (v14): mansos, acostumados com gente — percebem
  // de perto e fogem pouco; cachorro acompanha quem passa,
  // gato é arisco do seu jeito, papagaio voa entre os telhados.
  cachorro: {
    label: 'Cachorro', plural: 'Cachorros', count: 0, hp: 7,
    walkSpeed: 1.5, fleeSpeed: 6.8, visionRange: 24,
    visionHalfAngle: 1.25, hearingRange: 20, distractionChance: 0.3,
    bodyRadius: 0.42, bodyHeight: 0.5, trappable: false,
    groupSizes: [2, 1], groupRadius: 6, alarmRadius: 14,
    yields: ['couro', 'carne_crua', 'carne_crua', 'osso'],
    swim: 'bom', wadeDepth: 0.35, huntable: true,
  },
  gato: {
    label: 'Gato', plural: 'Gatos', count: 0, hp: 4,
    walkSpeed: 1.05, fleeSpeed: 6.2, visionRange: 22,
    visionHalfAngle: 1.35, hearingRange: 16, distractionChance: 0.36,
    bodyRadius: 0.32, bodyHeight: 0.38, trappable: false,
    groupSizes: [1, 1], groupRadius: 4, alarmRadius: 10,
    yields: ['couro', 'carne_crua', 'osso'],
    swim: 'ruim', wadeDepth: 0.18, huntable: true,
  },
  papagaio: {
    label: 'Papagaio', plural: 'Papagaios', count: 0, hp: 2.5,
    walkSpeed: 0.55, fleeSpeed: 8.8, visionRange: 34,
    visionHalfAngle: 1.6, hearingRange: 15, distractionChance: 0.2,
    bodyRadius: 0.3, bodyHeight: 0.42, trappable: false,
    groupSizes: [2], groupRadius: 5, alarmRadius: 18,
    yields: ['pena', 'pena', 'carne_crua', 'osso'],
    swim: 'voa', wadeDepth: 0.2, huntable: true,
  },
  // Selvagens novos (v14): cobra defensiva no chão da mata,
  // macaco em bando que foge gritando, boi/vaca de pasto que
  // só investe provocado.
  cobra: {
    label: 'Cobra', plural: 'Cobras', count: 2, hp: 4,
    walkSpeed: 0.7, fleeSpeed: 3.4, visionRange: 13,
    visionHalfAngle: 1.5, hearingRange: 9, distractionChance: 0.34,
    bodyRadius: 0.34, bodyHeight: 0.2, trappable: true,
    groupSizes: [1, 1], groupRadius: 0, alarmRadius: 0,
    yields: ['couro', 'carne_crua', 'osso'],
    swim: 'bom', wadeDepth: 0.3, huntable: true,
  },
  macaco: {
    label: 'Macaco', plural: 'Macacos', count: 3, hp: 5,
    walkSpeed: 1.35, fleeSpeed: 6.4, visionRange: 30,
    visionHalfAngle: 1.3, hearingRange: 19, distractionChance: 0.28,
    bodyRadius: 0.4, bodyHeight: 0.55, trappable: false,
    groupSizes: [3], groupRadius: 6.5, alarmRadius: 22,
    yields: ['couro', 'carne_crua', 'carne_crua', 'osso'],
    swim: 'ruim', wadeDepth: 0.3, huntable: true,
  },
  boi: {
    label: 'Boi', plural: 'Bois e vacas', count: 2, hp: 18,
    walkSpeed: 0.95, fleeSpeed: 5.6, visionRange: 26,
    visionHalfAngle: 1.15, hearingRange: 15, distractionChance: 0.4,
    bodyRadius: 0.78, bodyHeight: 0.95, trappable: false,
    groupSizes: [2], groupRadius: 7, alarmRadius: 18,
    yields: ['couro', 'couro', 'carne_crua', 'carne_crua',
      'carne_crua', 'carne_crua', 'osso', 'osso'],
    swim: 'ruim', wadeDepth: 0.45, huntable: true,
  },
};

export const SPECIES_LIST = Object.keys(SPECIES) as Species[];

/**
 * Temperamento individual: sorteado no nascimento e mantido
 * enquanto o indivíduo vive. `reaction` perto de 1 é arisco
 * (identifica cedo e responde rápido); perto de 0 é calmo ou
 * distraído (observa mais, demora a concluir que é perigo).
 */
export interface AnimalTemperament {
  reaction: number;
  /** Suspeita acumulada necessária para identificar o perigo. */
  threshold: number;
  /** Atraso base entre identificar e fugir (s). */
  responseDelay: number;
  /** Quanto este indivíduo tende a ficar distraído comendo. */
  distractionBias: number;
}

export function rollTemperament(
  species: Species,
  rng: () => number,
): AnimalTemperament {
  // Média de dois sorteios: maioria no meio, poucos extremos.
  const reaction = clamp(0.06 + 0.88 * ((rng() + rng()) / 2), 0.04, 0.96);
  const distractionBias = clamp(
    SPECIES[species].distractionChance
      + (0.5 - reaction) * 0.34
      + (rng() - 0.5) * 0.16,
    0.05,
    0.82,
  );
  return {
    reaction,
    threshold: lerp(1.28, 0.62, reaction),
    // Caranguejo que viu reage na hora; ave (gaivota/garça) tem
    // percepção aguçada de verdade (v10): alcance e cone maiores
    // que os terrestres, identificação e resposta mais rápidas,
    // com o temperamento ainda espalhando os indivíduos.
    responseDelay: species === 'caranguejo'
      ? 0
      : isFlyingBird(species)
        ? lerp(0.22, 0.03, reaction) * (0.7 + rng() * 0.6)
        : lerp(1.18, 0.2, reaction) * (0.68 + rng() * 0.85),
    distractionBias,
  };
}

export interface PerceptionStimulus {
  /** Distância até o jogador (m). */
  distance: number;
  /** Ângulo absoluto entre o olhar do bicho e o jogador (rad). */
  angle: number;
  /** Velocidade do jogador (m/s). */
  playerSpeed: number;
  /** Comendo/pastando distraído neste momento. */
  distracted: boolean;
  /** Ferido: dor e memória do golpe deixam o bicho mais atento. */
  wounded?: boolean;
}

export interface PerceptionStep {
  suspicion: number;
  /** Jogador dentro do campo de visão e do alcance visual. */
  inView: boolean;
  /** Barulho bastante para virar e olhar, sem identificar sozinho. */
  audible: boolean;
  visualRate: number;
  hearingRate: number;
}

/**
 * Percepção como processo, não interruptor de distância.
 *
 * Visão: só acumula suspeita dentro do campo de visão da
 * espécie; fora dele, distância e velocidade sozinhas não
 * identificam ninguém. Perto, de frente e em movimento acumula
 * rápido; longe, na borda do olhar, parado ou com o bicho
 * distraído acumula devagar.
 *
 * Audição: canal separado e fraco. Correr perto atrás só gera
 * alerta genérico (olhar ao redor, sem mirar o jogador), com
 * teto de suspeita abaixo do limiar de identificação — fugir
 * exige o jogador entrar na periferia do campo de visão e ser
 * visto (ou o bicho levar o golpe). Passo devagar atrás passa
 * despercebido. Caranguejo é a exceção de tempo: entrou no
 * campo de visão dele e ele olhou, a reação é instantânea.
 */
export function stepPerception(
  species: Species,
  temperament: AnimalTemperament,
  suspicion: number,
  stimulus: PerceptionStimulus,
  dt: number,
): PerceptionStep {
  const spec = SPECIES[species];
  const { distance, angle, playerSpeed, distracted } = stimulus;
  const inView = distance <= spec.visionRange && angle <= spec.visionHalfAngle;
  let visualRate = 0;
  if (inView) {
    const distanceFactor = Math.pow(
      clamp(1 - distance / spec.visionRange, 0, 1),
      1.3,
    );
    const centrality = 0.42 + 0.58 * clamp(1 - angle / spec.visionHalfAngle, 0, 1);
    const motion = 0.34 + clamp(playerSpeed / 8, 0, 1) * 1.18;
    visualRate = (0.16 + 2.15 * distanceFactor)
      * centrality
      * motion
      * (0.55 + temperament.reaction)
      * (distracted ? 0.2 : 1)
      * (stimulus.wounded ? 1.45 : 1);
    // Olho de ave (v10): em voo ou pousada, fecha a
    // identificação mais rápido que qualquer terrestre dentro
    // do alcance dela, sem sair da periferia do olhar nem
    // apagar o temperamento (arisco antes do calmo). Atrás do
    // cone continua sem perceber: inView já barrou.
    if (isFlyingBird(species)) {
      visualRate *= 4.4;
    }
    // Perto demais na frente não tem como não ver, mesmo distraído.
    if (distance < 2.2) visualRate = Math.max(visualRate, distracted ? 0.85 : 1.8);
  }

  // Ouvido: só barulho de verdade. Andando devagar o alcance
  // desaba; correndo, chega ao alcance da espécie.
  const noise = clamp((playerSpeed - 1.9) / 6.1, 0, 1);
  const hearingReach = spec.hearingRange * noise;
  const audible = noise > 0.04 && distance <= hearingReach;
  let hearingRate = 0;
  if (audible) {
    const closeness = clamp(1 - distance / Math.max(hearingReach, 0.001), 0, 1);
    hearingRate = (0.05 + 0.34 * closeness * noise)
      * (0.6 + temperament.reaction * 0.7)
      * (distracted ? 0.45 : 1);
  }

  let next = suspicion;
  if (visualRate > 0) {
    next += visualRate * dt;
  } else if (hearingRate > 0) {
    // Só ouvido: sobe até o teto da curiosidade/alerta e para.
    // Identificar e fugir exige olhar para o jogador.
    const hearingCap = temperament.threshold * 0.46;
    next = Math.min(hearingCap, next + hearingRate * dt);
    if (suspicion > hearingCap) next = Math.max(hearingCap, suspicion - dt * 0.08);
  } else {
    // Sem estímulo, a suspeita esfria devagar: parar de correr
    // atrás não apaga o que o bicho já viu, nem congela o medo.
    next -= dt * (suspicion > temperament.threshold ? 0.055 : 0.13);
  }
  // Caranguejo viu = reagiu: sem acumulação nem atraso. Fora do
  // cone periférico dele, continua sem perceber nada.
  if (species === 'caranguejo' && inView) {
    next = Math.max(next, temperament.threshold);
  }
  return {
    suspicion: clamp(next, 0, temperament.threshold * 1.6),
    inView,
    audible,
    visualRate,
    hearingRate,
  };
}

/**
 * Voo livre das aves (v20): a altitude é absoluta e referenciada
 * ao terreno ORIGINAL suavizado — buraco cavado e monte
 * depositado não existem para quem voa, então a ave não desce
 * sobre o fosso nem sobe sobre o monte copiando o chão. A
 * referência acompanha colina de verdade devagar (passa-baixa),
 * a altura de cruzeiro varia com térmica/manobra e a altitude
 * integra com taxa de subida/descida limitada: curva de voo
 * legível, sem teleporte vertical nem nivelamento com o solo.
 */
export function stepFlightReference(
  referenceY: number,
  originalTerrainY: number,
  dt: number,
): number {
  // Passa-baixa lento: colina entra na referência em segundos,
  // detalhe curto do relevo não vira ondulação do voo.
  const rate = 1 - Math.exp(-dt * 0.22);
  return referenceY + (originalTerrainY - referenceY) * rate;
}

/** Altitude-alvo absoluta do cruzeiro sobre a referência. */
export function flightCruiseAltitude(
  referenceY: number,
  cruiseAbove: number,
  thermalPhase: number,
): number {
  // Térmica: sobe e desce devagar dentro do cruzeiro, sem
  // copiar o chão — variação própria do voo.
  const thermal = Math.sin(thermalPhase) * 1.6;
  return Math.max(2.5, referenceY) + cruiseAbove + thermal;
}

/** Integra a altitude com subida/descida limitadas (m/s). */
export function stepFlightAltitude(
  altitudeY: number,
  targetY: number,
  dt: number,
  climbRate = 2.6,
  descentRate = 1.9,
): { y: number; vy: number } {
  const diff = targetY - altitudeY;
  // Aproximação suave perto do alvo, taxa cheia longe dele.
  const wanted = clamp(diff * 0.85, -descentRate, climbRate);
  const step = clamp(wanted * dt, -Math.abs(diff), Math.abs(diff));
  return { y: altitudeY + step, vy: dt > 0 ? step / dt : 0 };
}

/**
 * Postura de voo (v10): 0 = em pé no chão (pescoço erguido,
 * patas para baixo), 1 = corpo deitado na horizontal do voo
 * (pescoço e cabeça na linha do corpo, patas estendidas para
 * trás). A transição integra com taxa limitada — decolagem
 * deita o corpo ao subir, pouso volta a ficar em pé ao descer,
 * sem teleporte de pose em nenhum dos dois sentidos.
 */
export function stepFlightPose(
  pose: number,
  flying: boolean,
  dt: number,
): number {
  const target = flying ? 1 : 0;
  if (dt <= 0) return target;
  // Decolar deita um pouco mais rápido que pousar levanta:
  // a ave já sai do chão se alinhando ao voo.
  const rate = 1 - Math.exp(-dt * (flying ? 2.6 : 2.1));
  return clamp(pose + (target - pose) * rate, 0, 1);
}

/**
 * Colisão e subida em bicho maior (Camada 5 · v11).
 *
 * Todo bicho vivo é corpo sólido: o topo abaixo é a altura
 * física do corpo no modelo (antes da escala do indivíduo),
 * usada para o jogador não atravessar nem ficar dentro dele.
 * Porco, cabra e tartaruga têm dorso de verdade: uma elipse
 * orientada pelo rumo do corpo, com topo abaulado — centro
 * mais alto, borda descendo. É essa elipse que apoia o pé de
 * quem pula/sobe em cima; fora dela, não há apoio e cai.
 */
const ANIMAL_BODY_TOP: Record<Species, number> = {
  caranguejo: 0.38,
  gaivota: 0.58,
  tartaruga: 0.67,
  porco: 1.16,
  peixe: 0.3,
  lagarto: 0.52,
  cabra: 1.22,
  garca: 1.08,
  borboleta: 0.16,
  onca: 1.08,
  javali: 1.18,
  cachorro: 0.82,
  gato: 0.62,
  papagaio: 0.72,
  cobra: 0.34,
  macaco: 0.86,
  boi: 1.72,
};

export function animalBodyTopOffset(species: Species): number {
  return ANIMAL_BODY_TOP[species];
}

export interface RideableSpec {
  /** Meia-extensão do dorso ao longo do corpo (m, sem escala). */
  halfLength: number;
  /** Meia-extensão do dorso de lado a lado (m, sem escala). */
  halfWidth: number;
  /** Altura do centro do dorso sobre o apoio do bicho (m). */
  backHeight: number;
  /** Quanto o topo desce do centro até a borda da elipse (m). */
  edgeDrop: number;
  /**
   * Folga de escalada: a lateral só empurra quem está abaixo
   * deste tanto sob o topo. Quem pula (pulo ~1,13 m) ou vem de
   * pedra/encosta entra sobre o dorso em vez de bater numa
   * parede invisível; quem anda no chão continua barrado.
   */
  climbAllowance: number;
  /** Equilíbrio inicial de um indivíduo médio (s de margem). */
  balanceBase: number;
  /** Força típica da sacudida para se livrar do peso (0..1). */
  shakeStrength: number;
  /** Quanto o peso freia o bicho (multiplicador de velocidade). */
  burdenFactor: number;
}

export const RIDEABLE: Partial<Record<Species, RideableSpec>> = {
  porco: {
    halfLength: 0.78, halfWidth: 0.42, backHeight: 1.1,
    edgeDrop: 0.24, climbAllowance: 0.62, balanceBase: 2.7,
    shakeStrength: 0.9, burdenFactor: 0.82,
  },
  cabra: {
    halfLength: 0.72, halfWidth: 0.38, backHeight: 1.14,
    edgeDrop: 0.26, climbAllowance: 0.64, balanceBase: 2.45,
    shakeStrength: 1, burdenFactor: 0.8,
  },
  tartaruga: {
    halfLength: 0.62, halfWidth: 0.5, backHeight: 0.64,
    edgeDrop: 0.2, climbAllowance: 0.34, balanceBase: 4.4,
    shakeStrength: 0.5, burdenFactor: 0.62,
  },
};

export function isRideable(species: Species): boolean {
  return RIDEABLE[species] !== undefined;
}

export interface AnimalBackSupport {
  /** Deslocamento no quadro do corpo: x lado, z frente/trás. */
  localX: number;
  localZ: number;
  /** 0 no centro do dorso, 1 na borda da elipse. */
  norm: number;
  /** Altura do topo do dorso neste ponto (m no mundo). */
  topY: number;
}

/**
 * Apoio do dorso num ponto do mundo, ou null fora da elipse.
 * O quadro local gira com o rumo do bicho: frente é +Z local
 * (direção sin/cos do heading), lado é +X local.
 */
export function animalBackSupport(
  species: Species,
  scale: number,
  animal: { x: number; y: number; z: number; heading: number },
  point: { x: number; z: number },
): AnimalBackSupport | null {
  const spec = RIDEABLE[species];
  if (!spec) return null;
  const dx = point.x - animal.x;
  const dz = point.z - animal.z;
  const sin = Math.sin(animal.heading);
  const cos = Math.cos(animal.heading);
  const localX = dx * cos - dz * sin;
  const localZ = dx * sin + dz * cos;
  const nx = localX / (spec.halfWidth * scale);
  const nz = localZ / (spec.halfLength * scale);
  const norm = Math.hypot(nx, nz);
  if (norm > 1) return null;
  const topY = animal.y
    + (spec.backHeight - spec.edgeDrop * norm * norm) * scale;
  return { localX, localZ, norm, topY };
}

/**
 * Transporte de quem está em cima: o deslocamento local no
 * dorso é o mesmo antes e depois de o bicho andar/virar; o
 * ponto do mundo é que acompanha. Preservar o local (em vez
 * de somar só o delta de posição) faz a curva do bicho girar
 * o passageiro junto, sem deslizar para fora do dorso.
 */
export function carriedRidePoint(
  local: { x: number; z: number },
  animal: { x: number; z: number; heading: number },
): { x: number; z: number } {
  const sin = Math.sin(animal.heading);
  const cos = Math.cos(animal.heading);
  return {
    x: animal.x + local.x * cos + local.z * sin,
    z: animal.z - local.x * sin + local.z * cos,
  };
}

export function rideLocalOffset(
  animal: { x: number; z: number; heading: number },
  point: { x: number; z: number },
): { x: number; z: number } {
  const dx = point.x - animal.x;
  const dz = point.z - animal.z;
  const sin = Math.sin(animal.heading);
  const cos = Math.cos(animal.heading);
  return { x: dx * cos - dz * sin, z: dx * sin + dz * cos };
}

/**
 * Tempo entre sentir o peso e responder: tato não depende do
 * cone de visão — quem sobe é percebido pelo corpo. Mas a
 * resposta continua do indivíduo: arisco sacode/dispara quase
 * na hora, calmo demora, tartaruga é lenta por natureza.
 */
export function rideReactionDelay(
  species: Species,
  temperament: AnimalTemperament,
): number {
  if (species === 'tartaruga') {
    return lerp(1.7, 0.85, temperament.reaction);
  }
  return Math.max(
    0.16,
    temperament.responseDelay * 0.55 + lerp(0.34, 0.05, temperament.reaction),
  );
}

export function initialRideBalance(
  species: Species,
  temperament: AnimalTemperament,
): number {
  const spec = RIDEABLE[species];
  if (!spec) return 0;
  // Calmo aguenta mais tempo em cima; arisco se livra cedo.
  return spec.balanceBase * lerp(1.25, 0.72, temperament.reaction);
}

export interface RideBalanceStep {
  balance: number;
  /** Equilíbrio acabou: o bicho disparou/sacudiu e derruba. */
  throwOff: boolean;
}

/**
 * Equilíbrio de quem está em cima, drenado pelo que o bicho
 * faz: parado/andando devagar e passageiro centrado, quase
 * não drena (e recupera um pouco); fugindo, virando e
 * sacudindo, drena rápido até derrubar. Perto da borda do
 * dorso ou andando sobre ele, drena mais. Tartaruga lenta
 * tolera bem mais que porco/cabra disparados.
 */
export function stepRideBalance(
  species: Species,
  temperament: AnimalTemperament,
  balance: number,
  motion: {
    speed: number;
    turnRate: number;
    shake: number;
    offsetNorm: number;
    playerMoveSpeed: number;
  },
  dt: number,
): RideBalanceStep {
  const spec = RIDEABLE[species];
  if (!spec || dt <= 0) return { balance, throwOff: balance <= 0 };
  const flee = SPECIES[species].fleeSpeed;
  const speedRatio = clamp(motion.speed / Math.max(flee, 0.01), 0, 1.25);
  let drain = 0.07
    + speedRatio * speedRatio * 0.62
    + clamp(Math.abs(motion.turnRate) / 2.4, 0, 1) * 0.34
    + clamp(motion.shake, 0, 1) * spec.shakeStrength * 0.95
    + Math.pow(clamp(motion.offsetNorm, 0, 1), 2) * 0.3
    + clamp(motion.playerMoveSpeed / 4.6, 0, 1) * 0.22;
  drain *= lerp(0.82, 1.3, temperament.reaction);
  // Calmo, devagar e centrado: recupera fôlego, sem passar do
  // teto inicial — ficar em cima para sempre, não.
  const cap = initialRideBalance(species, temperament);
  let next = balance - drain * dt;
  if (motion.speed < SPECIES[species].walkSpeed * 1.15
    && motion.shake < 0.08 && motion.offsetNorm < 0.55
    && next < cap * 0.72) {
    next = Math.min(cap, next + dt * 0.16);
  }
  return { balance: next, throwOff: next <= 0 };
}

/**
 * Atraso do alarme social: quem percebe alerta o grupo, mas
 * cada um reage no seu tempo — distância do companheiro,
 * temperamento e sorte do momento espalham as fugas.
 */
export function groupAlarmDelay(
  distance: number,
  temperament: AnimalTemperament,
  rng: () => number,
): number {
  return 0.22
    + distance * 0.045
    + (1 - temperament.reaction) * 0.55
    + rng() * 0.75;
}

/**
 * Compromisso da fuga, decidido pelo bicho ao começar a fugir:
 * distância própria para percorrer e teto de tempo, conforme
 * espécie, temperamento e sorte do momento. Não depende de o
 * jogador parar ou continuar correndo — o porco não para em
 * sincronia com quem persegue, para quando cumpre a fuga dele.
 * Ao terminar, o episódio de percepção zera e só uma nova
 * percepção (jogador de novo na periferia do olhar) faz fugir
 * outra vez.
 */
export function fleeCommitment(
  species: Species,
  temperament: AnimalTemperament,
  rng: () => number,
  wounded = false,
): { duration: number; distance: number } {
  const base: Record<Species, [number, number]> = {
    // [distância mínima, distância máxima] da fuga (m).
    caranguejo: [5, 11],
    gaivota: [26, 46],
    tartaruga: [2.5, 5.5],
    porco: [17, 31],
    peixe: [8, 16],
    lagarto: [6, 13],
    cabra: [19, 34],
    garca: [28, 48],
    borboleta: [4, 9],
    onca: [24, 42],
    javali: [15, 28],
    cachorro: [8, 16],
    gato: [10, 20],
    papagaio: [24, 42],
    cobra: [4, 9],
    macaco: [16, 30],
    boi: [12, 24],
  };
  const [min, max] = base[species];
  const distance = lerp(min, max, clamp(
    temperament.reaction * 0.55 + rng() * 0.55, 0, 1,
  )) * (wounded ? 1.35 : 1);
  // Teto de tempo folgado sobre a distância na velocidade de
  // fuga: quem trava em obstáculo não foge para sempre, mas o
  // normal é parar por distância cumprida, não pelo relógio.
  const duration = (distance / SPECIES[species].fleeSpeed) * 1.7 + 0.8;
  return { duration, distance };
}

/**
 * Dano de caça por ferramenta: lança e espada são as de caçar,
 * adaga/faca servem, machado serve mal (pesado e desajeitado
 * para bicho que foge), martelo/picareta/pá quase nada.
 */
const HUNT_DAMAGE: Record<ToolKind, number> = {
  lanca_longa: 3.4,
  lanca: 2.8,
  espada_longa: 3.1,
  espada: 2.5,
  adaga: 1.6,
  faca_pedra: 1.25,
  faca: 0.95,
  machado_grande: 1.7,
  machado: 1.15,
  picareta_reforcada: 1.1,
  picareta: 0.9,
  martelo_pedra: 0.85,
  martelo: 0.7,
  pa: 0.65,
  espeto: 0.4,
  tocha: 0.5,
  lampiao: 0.3,
  vara_pesca: 0.35,
};

export function huntDamage(kind: ToolKind, integrity = 1): number {
  return HUNT_DAMAGE[kind] * (0.72 + 0.28 * clamp(integrity, 0, 1));
}

/** Golpes para abater com a ferramenta íntegra (para o teste). */
export function hitsToKill(species: Species, kind: ToolKind): number {
  return Math.ceil(SPECIES[species].hp / huntDamage(kind, 1));
}

/**
 * Tato (Camada 6 · v11): bicho sente quando encostam nele,
 * mesmo sem ver quem encostou. Não é interruptor: a reação lê
 * a velocidade da encostada, quanto tempo o contato continua
 * pressionando, a espécie e o temperamento do indivíduo.
 * Encostar devagar e breve num bicho calmo só levanta a cabeça
 * ('calmo', sem fuga); contato mais firme faz afastar de lado
 * ('afasta'); encostada correndo, espécie arisca ou pressão
 * sustentada dispara a fuga ('foge'). Tartaruga sente pelo
 * casco, mas demora e foge pouco; ave e caranguejo sentem na
 * hora. Quem chama decide movimento/som pelo nível daqui.
 */
export type TouchReactionLevel = 'calmo' | 'afasta' | 'foge';

export interface TouchStimulus {
  /** Velocidade relativa ao encostar (m/s). */
  approachSpeed: number;
  /** Há quanto tempo o contato vem pressionando (s). */
  contactSeconds?: number;
  /** Ferido sente qualquer encostada como ameaça maior. */
  wounded?: boolean;
}

export interface TouchReaction {
  level: TouchReactionLevel;
  /** Força do susto 0..1 (som, postura e afastamento leem daqui). */
  intensity: number;
  /** Suspeita que o tato soma, como fração do limiar do indivíduo. */
  suspicionShare: number;
  /** Atraso entre sentir e responder (s). */
  reactionDelay: number;
  /** Tempo afastando de lado quando o nível é 'afasta' (s). */
  backAwaySeconds: number;
}

const TOUCH_SENSITIVITY: Record<Species, number> = {
  caranguejo: 1.25, gaivota: 1.3, tartaruga: 0.42, porco: 0.92,
  peixe: 1.05, lagarto: 1.15, cabra: 0.98, garca: 1.28,
  borboleta: 1.2, onca: 1.05, javali: 1.0,
  cachorro: 0.55, gato: 1.1, papagaio: 1.25,
  cobra: 1.2, macaco: 1.0, boi: 0.7,
};

export function touchReaction(
  species: Species,
  temperament: AnimalTemperament,
  stimulus: TouchStimulus,
): TouchReaction {
  const speed = Math.max(0, stimulus.approachSpeed);
  const contact = Math.max(0, stimulus.contactSeconds ?? 0);
  // Encostada: devagar é toque, andando é empurrão, correndo
  // é trombada. Pressão sustentada soma devagar — segurar o
  // bicho no lugar acaba assustando até o calmo.
  const impact = clamp(speed / 6.4, 0, 1.15);
  const pressure = clamp(contact / 2.6, 0, 1) * 0.42;
  const intensity = clamp(
    TOUCH_SENSITIVITY[species]
      * (0.16 + impact * 0.78 + pressure)
      * (0.52 + temperament.reaction * 0.78)
      * (stimulus.wounded ? 1.3 : 1),
    0, 1,
  );
  const level: TouchReactionLevel = intensity >= 0.68
    ? 'foge'
    : intensity >= 0.36 ? 'afasta' : 'calmo';
  const baseDelay = species === 'caranguejo' ? 0.02
    : isFlyingBird(species) ? 0.05
    : species === 'tartaruga' ? 0.5
    : species === 'borboleta' ? 0.04 : 0.16;
  return {
    level,
    intensity,
    suspicionShare: level === 'foge' ? 1
      : level === 'afasta' ? 0.72 : 0.42,
    reactionDelay: baseDelay
      * (1.25 - temperament.reaction * 0.7)
      * (level === 'foge' ? 1 : 1.35),
    backAwaySeconds: level === 'afasta'
      ? lerp(0.7, 1.6, intensity) : 0,
  };
}

/**
 * Queimadura de tocha acesa (Camada 6 · v11): encostar a chama
 * no bicho queima de verdade — dano de queimadura, não golpe
 * de caça — e chamusca pena/pelo/casco/escama conforme a
 * espécie, sem o bicho virar incêndio ambulante: a chama é da
 * tocha, o corpo não pega fogo nem espalha para a mata.
 * Casco de tartaruga e carapaça de caranguejo protegem; pena e
 * pelo fino queimam fácil; peixe na água quase não queima.
 */
export type SingedCoat = 'pena' | 'pelo' | 'casco' | 'escama' | 'pele';

const SINGED_COAT: Record<Species, SingedCoat> = {
  caranguejo: 'casco', gaivota: 'pena', tartaruga: 'casco',
  porco: 'pelo', peixe: 'escama', lagarto: 'escama',
  cabra: 'pelo', garca: 'pena', borboleta: 'pena',
  onca: 'pelo', javali: 'pelo',
  cachorro: 'pelo', gato: 'pelo', papagaio: 'pena',
  cobra: 'escama', macaco: 'pelo', boi: 'pelo',
};

export function singedCoat(species: Species): SingedCoat {
  return SINGED_COAT[species];
}

const TORCH_BURN_DAMAGE: Record<Species, number> = {
  caranguejo: 0.55, gaivota: 0.85, tartaruga: 0.4, porco: 1.05,
  peixe: 0.45, lagarto: 0.7, cabra: 0.95, garca: 0.85,
  borboleta: 0.5, onca: 0.9, javali: 1.0,
  cachorro: 0.95, gato: 0.85, papagaio: 0.85,
  cobra: 0.7, macaco: 0.9, boi: 0.95,
};

export function torchBurnDamage(species: Species, integrity = 1): number {
  return TORCH_BURN_DAMAGE[species]
    * (0.78 + 0.22 * clamp(integrity, 0, 1));
}

/**
 * Hostilidade (Camada 6 · v11): alguns bichos atacam e podem
 * matar. Onça é predador — identificou o jogador na mata,
 * caça. Javali é defensivo — investe em quem encurrala, fere
 * ou encosta. Porco e cabra só se defendem feridos ou
 * encurralados de perto, e desistem cedo. A percepção é a
 * mesma de sempre (visão periférica → suspeita → identificar
 * → atraso de resposta); hostilidade só troca o que vem depois
 * da identificação: em vez de fugir, encara e ataca. Dano é em
 * pontos do corpo (0–100): onça morde pesado, javali fere com
 * a presa, porco/cabra empurram e mordem leve. Fugir correndo
 * funciona (nenhum corre mais que o jogador em fuga), defender
 * com ferramenta interrompe o ataque e ferir bastante faz o
 * bicho desistir e fugir.
 */
export type HostilityKind = 'predador' | 'defensivo' | 'defesa-fraca';

export interface HostileProfile {
  kind: HostilityKind;
  /** Dano de um acerto cheio no corpo do jogador (0–100). */
  damage: number;
  /** Velocidade perseguindo/investindo (m/s) — abaixo da corrida. */
  chaseSpeed: number;
  /** Distância em que o golpe alcança (m, centro a centro). */
  strikeRange: number;
  /** Preparação legível antes do golpe (s): agacha, rosna, raspa. */
  windupSeconds: number;
  /** Respiro entre golpes (s) — janela para fugir ou defender. */
  cooldownSeconds: number;
  /** Longe assim do jogador, desiste da perseguição (m). */
  giveUpDistance: number;
  /** Fração de vida abaixo da qual prefere fugir a atacar. */
  fleeBelowHpShare: number;
}

const HOSTILE_PROFILES: Partial<Record<Species, HostileProfile>> = {
  onca: {
    kind: 'predador', damage: 17, chaseSpeed: 7.25,
    strikeRange: 1.85, windupSeconds: 0.55, cooldownSeconds: 1.5,
    giveUpDistance: 34, fleeBelowHpShare: 0.3,
  },
  javali: {
    kind: 'defensivo', damage: 13, chaseSpeed: 6.9,
    strikeRange: 1.8, windupSeconds: 0.7, cooldownSeconds: 1.7,
    giveUpDistance: 24, fleeBelowHpShare: 0.34,
  },
  porco: {
    kind: 'defesa-fraca', damage: 7, chaseSpeed: 6.2,
    strikeRange: 1.65, windupSeconds: 0.8, cooldownSeconds: 2,
    giveUpDistance: 13, fleeBelowHpShare: 0.45,
  },
  cabra: {
    kind: 'defesa-fraca', damage: 6, chaseSpeed: 6.4,
    strikeRange: 1.65, windupSeconds: 0.75, cooldownSeconds: 2,
    giveUpDistance: 13, fleeBelowHpShare: 0.45,
  },
  // Cobra morde quem encurrala/encosta; boi investe provocado
  // (vaca, defesa mais fraca — o perfil é o da espécie).
  cobra: {
    kind: 'defensivo', damage: 9, chaseSpeed: 3.6,
    strikeRange: 1.35, windupSeconds: 0.6, cooldownSeconds: 1.8,
    giveUpDistance: 10, fleeBelowHpShare: 0.4,
  },
  boi: {
    kind: 'defensivo', damage: 15, chaseSpeed: 6.1,
    strikeRange: 1.95, windupSeconds: 0.85, cooldownSeconds: 2.1,
    giveUpDistance: 18, fleeBelowHpShare: 0.32,
  },
  cachorro: {
    kind: 'defesa-fraca', damage: 6, chaseSpeed: 6.6,
    strikeRange: 1.45, windupSeconds: 0.5, cooldownSeconds: 1.6,
    giveUpDistance: 12, fleeBelowHpShare: 0.5,
  },
  macaco: {
    kind: 'defesa-fraca', damage: 5, chaseSpeed: 6.2,
    strikeRange: 1.4, windupSeconds: 0.55, cooldownSeconds: 1.7,
    giveUpDistance: 12, fleeBelowHpShare: 0.45,
  },
};

export function hostileProfile(species: Species): HostileProfile | null {
  return HOSTILE_PROFILES[species] ?? null;
}

export interface HostileStimulus {
  /** Distância até o jogador (m). */
  distance: number;
  /** Já identificou o jogador pelo processo de percepção. */
  identified: boolean;
  /** Está ferido (levou golpe/queimadura). */
  wounded: boolean;
  /** Fração de vida restante 0..1. */
  hpShare: number;
  /** Encostaram nele agora (tato). */
  touched: boolean;
  /** Jogador encurralando: muito perto e fechando a saída. */
  cornered: boolean;
  /** Noite: onça caça mais confiante; defensivo, igual. */
  night?: boolean;
}

export type HostileDecision = 'atacar' | 'fugir' | 'observar';

/**
 * Decide o que o bicho hostil faz depois de perceber. Sem
 * identificar, ninguém ataca (percepção é processo, não
 * telepatia). Predador ataca quem identificou no território
 * dele; defensivo só com provocação (ferido, encostado ou
 * encurralado); defesa fraca só ferido/encurralado de perto.
 * Muito ferido, qualquer um prefere fugir.
 */
export function hostileDecision(
  species: Species,
  stimulus: HostileStimulus,
): HostileDecision {
  const profile = hostileProfile(species);
  if (!profile) return 'observar';
  if (stimulus.hpShare <= profile.fleeBelowHpShare) return 'fugir';
  if (!stimulus.identified && !stimulus.touched && !stimulus.wounded
    && !stimulus.cornered) {
    return 'observar';
  }
  if (stimulus.distance > profile.giveUpDistance) return 'observar';
  switch (profile.kind) {
    case 'predador':
      return stimulus.identified || stimulus.touched || stimulus.wounded
        ? 'atacar' : 'observar';
    case 'defensivo':
      return stimulus.wounded || stimulus.touched || stimulus.cornered
        || stimulus.distance < 7
        ? 'atacar' : 'observar';
    case 'defesa-fraca':
      return (stimulus.wounded || stimulus.cornered || stimulus.touched)
        && stimulus.distance < 8
        ? 'atacar' : 'fugir';
  }
}

// --- Carcaça em ordem coerente ----------------------------------------------

/**
 * Ordem de coleta da carcaça, desenho do Thiago: primeira
 * coleta apenas o couro (nas aves, as penas — depenar antes de
 * abrir), depois a carne, restando o esqueleto no chão, e no
 * final coletar os ossos do esqueleto. Quantidades por espécie
 * são as de sempre, só reordenadas; caranguejo (só carne) e
 * lagarto (couro + carne) não deixam osso coletável.
 */
const CARCASS_RANK: Partial<Record<ItemId, number>> = {
  couro: 0, pena: 0, carne_crua: 1, osso: 2,
};

export function carcassOrder(parts: readonly ItemId[]): ItemId[] {
  return [...parts].sort(
    (a, b) => (CARCASS_RANK[a] ?? 1) - (CARCASS_RANK[b] ?? 1),
  );
}

/**
 * Estágio visual da carcaça pelo que ainda resta nela:
 * inteira (nada coletado), sem couro (esfolando/depenando ou
 * carne exposta) e esqueleto (só ossos, persiste no chão até
 * coletar). Save antigo com partes fora de ordem migra
 * reordenando o que resta — quantidades preservadas, estágio
 * equivalente ao que já foi tirado.
 */
export type CarcassStage = 'inteira' | 'sem_couro' | 'esqueleto' | 'esgotada';

export function carcassStage(
  species: Species,
  remaining: readonly ItemId[],
): CarcassStage {
  if (remaining.length === 0) return 'esgotada';
  if (remaining.every((p) => p === 'osso')) return 'esqueleto';
  if (remaining.length >= SPECIES[species].yields.length) return 'inteira';
  return 'sem_couro';
}

export function migrateCarcassParts(
  species: Species,
  saved: readonly ItemId[],
): ItemId[] {
  const valid = saved.filter((p) => CARCASS_RANK[p] !== undefined);
  void species;
  return carcassOrder(valid);
}

/** Verbo do prompt conforme a próxima parte a tirar. */
export function carcassPrompt(part: ItemId, species: Species): string {
  const label = SPECIES[species].label.toLowerCase();
  switch (part) {
    case 'couro': return `Tirar o couro (${label})`;
    case 'pena': return `Arrancar as penas (${label})`;
    case 'carne_crua': return `Cortar a carne (${label})`;
    case 'osso': return `Coletar os ossos do esqueleto (${label})`;
    default: return `Tirar parte (${label})`;
  }
}

// --- Distribuição inicial ---------------------------------------------------

/** Habitat de cada espécie pela altura (e inclinação) do terreno. */
export function habitatOk(
  species: Species,
  height: number,
  slope: number,
): boolean {
  switch (species) {
    case 'caranguejo': return height > -0.2 && height < 1.0 && slope < 0.5;
    case 'gaivota': return height > 0.15 && height < 2.8 && slope < 0.5;
    case 'tartaruga': return height > 0.1 && height < 1.8 && slope < 0.45;
    case 'porco': return height > 1.7 && height < 16.5 && slope < 0.58;
    // Peixe só em água com profundidade mínima de verdade: fundo
    // a pelo menos 0,85 m abaixo da superfície, nunca sobre
    // areia/terra nem na lâmina da margem. Com o leito descendo
    // gradual (v8), o cardume acompanha até água mais funda,
    // sem ir para o fundo escuro onde ninguém o lê.
    case 'peixe': return height < -0.85 && height > -7.0;
    case 'lagarto': return height > 0.15 && height < 16.5 && slope < 0.78;
    case 'cabra': return height > 1.8 && height < 16.8 && slope < 0.72;
    case 'garca': return height > -0.35 && height < 2.4 && slope < 0.48;
    case 'borboleta': return height > 0.8 && height < 16.5 && slope < 0.62;
    case 'onca': return height > 1.9 && height < 16.5 && slope < 0.62;
    case 'javali': return height > 1.7 && height < 16.5 && slope < 0.58;
    // Domésticos: chão da vila e arredores (a distribuição
    // inicial deles é ancorada na vila, em wildlife.ts).
    case 'cachorro': return height > 0.4 && height < 16.5 && slope < 0.6;
    case 'gato': return height > 0.4 && height < 16.5 && slope < 0.72;
    case 'papagaio': return height > 0.4 && height < 16.5 && slope < 0.7;
    case 'cobra': return height > 0.5 && height < 16.5 && slope < 0.62;
    case 'macaco': return height > 1.8 && height < 16.5 && slope < 0.66;
    case 'boi': return height > 0.8 && height < 15.5 && slope < 0.5;
  }
}

/**
 * Grupo social de um animal pelo índice na espécie: porcos em
 * varas, gaivotas em bandos, caranguejos agrupados, peixes em
 * cardumes e tartaruga solitária (grupo de um). O comportamento
 * de coesão/alarme em wildlife.ts lê daqui.
 */
export function animalGroupId(species: Species, index: number): number {
  let rest = index;
  const sizes = SPECIES[species].groupSizes;
  for (let g = 0; g < sizes.length; g++) {
    if (rest < sizes[g]) return g;
    rest -= sizes[g];
  }
  return sizes.length - 1;
}

/**
 * Versão da distribuição da população. Save antigo (sem o campo
 * ou com versão menor) ganha a população nova — menor, agrupada
 * e espalhada — uma vez ao carregar, sem apagar inventário,
 * construções, livro ou buracos.
 */
export const ANIMAL_POPULATION_VERSION = 13;

/**
 * Saúde da população: viva o bastante e com algum bicho na
 * região do jogador. Com a população menor e espalhada da v5, a
 * guarda não pode arrastar bicho para perto a toda hora (caça
 * fácil demais): só repovoa se esvaziar ou se não houver nada
 * a até 70 m — ilha vazia andando continua inaceitável.
 */
export function populationHealth(
  aliveDistances: number[],
  total: number,
): { alive: number; near45: number; near70: number; needsRepopulate: boolean } {
  const alive = aliveDistances.length;
  const near45 = aliveDistances.filter((d) => d <= 45).length;
  const near70 = aliveDistances.filter((d) => d <= 70).length;
  return {
    alive,
    near45,
    near70,
    needsRepopulate: alive < Math.ceil(total * 0.55) || near70 === 0,
  };
}

/** Distância mínima do spawn: sem presa fácil na vista inicial. */
const SPAWN_MIN_DIST: Record<Species, number> = {
  // Peixe no raso e borboleta são só sinal de vida; o resto
  // nasce longe o bastante para ter que procurar.
  caranguejo: 30, gaivota: 34, tartaruga: 32, porco: 30, peixe: 19,
  lagarto: 28, cabra: 34, garca: 32, borboleta: 22,
  onca: 46, javali: 40,
  cachorro: 0, gato: 0, papagaio: 0,
  cobra: 36, macaco: 38, boi: 34,
};

/** Afastamento mínimo entre centros de grupo da mesma espécie. */
const GROUP_SEPARATION: Record<Species, number> = {
  caranguejo: 40, gaivota: 51, tartaruga: 48, porco: 48, peixe: 40,
  lagarto: 45, cabra: 53, garca: 51, borboleta: 45,
  onca: 70, javali: 56,
  cachorro: 18, gato: 16, papagaio: 18,
  cobra: 46, macaco: 52, boi: 54,
};

/**
 * População inicial menor, agrupada e espalhada pelos habitats:
 * cada grupo (vara/bando/cardume) ganha um centro no seu setor
 * da ilha, longe do spawn e longe dos outros grupos, e os
 * membros nascem ao redor do centro no raio social da espécie.
 * Sem âncoras entregando bicho na vista inicial — o sinal de
 * vida cedo é a gaivota voando longe e o peixe no raso.
 * Determinístico pela seed. Nascimento fora da vista continua
 * valendo só para reciclagem/renascimento durante o jogo.
 */
export function initialAnimalSpots(
  species: Species,
  count: number,
  seed: number,
  spawn: { x: number; z: number },
  heightAt: (x: number, z: number) => number,
  slopeAt: (x: number, z: number) => number,
  extraOk?: (x: number, z: number) => boolean,
): { x: number; z: number }[] {
  const rng = makeRng(seed ^ (0x51ab + species.length * 31337));
  const spec = SPECIES[species];
  const ok = (x: number, z: number) => habitatOk(species, heightAt(x, z), slopeAt(x, z))
    && (extraOk ? extraOk(x, z) : true);
  const distSpawn = (x: number, z: number) => Math.hypot(x - spawn.x, z - spawn.z);
  const spots: { x: number; z: number }[] = [];
  const centers: { x: number; z: number }[] = [];

  // Grupos até fechar a contagem pedida (a última pode cortar).
  const groups: number[] = [];
  let remaining = count;
  for (const size of spec.groupSizes) {
    if (remaining <= 0) break;
    groups.push(Math.min(size, remaining));
    remaining -= size;
  }
  while (remaining > 0) {
    groups.push(Math.min(3, remaining));
    remaining -= 3;
  }

  const radiusRange: Record<Species, [number, number]> = {
    porco: [18, 76],
    caranguejo: [58, 122],
    gaivota: [58, 122],
    tartaruga: [58, 122],
    peixe: [74, 134],
    lagarto: [38, 116],
    cabra: [20, 83],
    garca: [58, 124],
    borboleta: [23, 91],
    onca: [24, 72],
    javali: [20, 74],
    cachorro: [10, 60],
    gato: [10, 60],
    papagaio: [10, 60],
    cobra: [26, 96],
    macaco: [22, 80],
    boi: [18, 72],
  };
  const memberSpread: Record<Species, [number, number]> = {
    porco: [2.2, 4.8],
    caranguejo: [1.1, 2.6],
    gaivota: [1.6, 3.6],
    tartaruga: [0, 0],
    peixe: [0.9, 2.2],
    lagarto: [0, 0],
    cabra: [2, 4.4],
    garca: [1.8, 3.8],
    borboleta: [0.8, 2.2],
    onca: [0, 0],
    javali: [2.2, 4.6],
    cachorro: [1.8, 4],
    gato: [0, 0],
    papagaio: [1.6, 3.6],
    cobra: [0, 0],
    macaco: [2, 4.6],
    boi: [2.6, 5.2],
  };

  groups.forEach((groupSize, groupIndex) => {
    // Centro do grupo no seu setor, longe do spawn e dos outros
    // grupos; relaxa a separação só se o habitat apertar.
    // Primeiro cardume fica no raso da praia do spawn: sinal de
    // vida na água ao virar para o mar, longe da mão. Os outros
    // cardumes espalham pelos setores como o resto.
    const nearSpawnSchool = species === 'peixe' && groupIndex === 0;
    const sectorCenter = nearSpawnSchool
      ? Math.atan2(spawn.z, spawn.x)
      : species.length * 0.7
        + ((groupIndex + 0.5) / groups.length) * Math.PI * 2;
    let center: { x: number; z: number } | null = null;
    for (let relax = 0; relax < 3 && !center; relax++) {
      const minSeparation = GROUP_SEPARATION[species] * (1 - relax * 0.3);
      const sectorWidth = (Math.PI * 2 / groups.length) * (relax === 2 ? 2.2 : 1.15);
      let bestScore = Infinity;
      for (let i = 0; i < 520; i++) {
        const angle = sectorCenter + (rng() - 0.5) * sectorWidth;
        const [rMin, rMax] = nearSpawnSchool ? [96, 103] as const : radiusRange[species];
        const radius = rMin + rng() * (rMax - rMin);
        const x = Math.cos(angle) * radius;
        const z = Math.sin(angle) * radius;
        if (!ok(x, z)) continue;
        if (distSpawn(x, z) < SPAWN_MIN_DIST[species] + 3) continue;
        if (nearSpawnSchool && distSpawn(x, z) > 38) continue;
        if (centers.some((c) => Math.hypot(c.x - x, c.z - z) < minSeparation)) continue;
        // Porco prefere mata baixa/média, não o topo do platô.
        if ((species === 'porco' || species === 'cabra') && heightAt(x, z) > 14 && rng() < 0.65) continue;
        const score = Math.abs(angle - sectorCenter)
          + (nearSpawnSchool ? Math.abs(distSpawn(x, z) - 29) * 0.06 : 0)
          + centers.reduce(
            (sum, c) => sum + 18 / Math.max(8, Math.hypot(c.x - x, c.z - z)),
            0,
          );
        if (score < bestScore) {
          bestScore = score;
          center = { x, z };
        }
      }
    }
    if (!center) {
      // Último recurso: qualquer habitat longe do spawn.
      for (let i = 0; i < 600 && !center; i++) {
        const angle = rng() * Math.PI * 2;
        const [rMin, rMax] = radiusRange[species];
        const radius = rMin + rng() * (rMax - rMin);
        const x = Math.cos(angle) * radius;
        const z = Math.sin(angle) * radius;
        if (ok(x, z) && distSpawn(x, z) >= SPAWN_MIN_DIST[species]) {
          center = { x, z };
        }
      }
    }
    center ??= { x: 0, z: -101 };
    centers.push(center);

    for (let member = 0; member < groupSize; member++) {
      if (member === 0) {
        spots.push({ ...center });
        continue;
      }
      const [spreadMin, spreadMax] = memberSpread[species];
      let placed: { x: number; z: number } | null = null;
      for (let i = 0; i < 140 && !placed; i++) {
        const widen = i > 90 ? 1.7 : 1;
        const angle = rng() * Math.PI * 2;
        const radius = (spreadMin + rng() * (spreadMax - spreadMin)) * widen;
        const x = center.x + Math.cos(angle) * radius;
        const z = center.z + Math.sin(angle) * radius;
        if (!ok(x, z)) continue;
        if (distSpawn(x, z) < SPAWN_MIN_DIST[species]) continue;
        if (spots.some((s) => Math.hypot(s.x - x, s.z - z)
          < spec.bodyRadius * 2.6 + 0.25)) continue;
        placed = { x, z };
      }
      // Sem lugar no raio do grupo (costa estreita): nasce no
      // habitat mais perto do centro que der — a coesão puxa
      // ele para a vara/bando andando.
      if (!placed) {
        let bestScore = Infinity;
        for (let i = 0; i < 600; i++) {
          const angle = rng() * Math.PI * 2;
          const radius = rng() * 22;
          const x = center.x + Math.cos(angle) * radius;
          const z = center.z + Math.sin(angle) * radius;
          if (!ok(x, z) || distSpawn(x, z) < SPAWN_MIN_DIST[species]) continue;
          // Nunca sobreposto: nem no último recurso nasce dentro
          // do companheiro de grupo (v7).
          if (spots.some((s) => Math.hypot(s.x - x, s.z - z)
            < spec.bodyRadius * 2.6 + 0.25)) continue;
          const score = Math.hypot(x - center.x, z - center.z);
          if (score < bestScore) {
            bestScore = score;
            placed = { x, z };
          }
        }
      }
      // Sem lugar livre no habitat do grupo: desloca em espiral
      // até achar chão sem sobreposição, nunca o centro ocupado.
      if (!placed) {
        for (let i = 0; i < 240 && !placed; i++) {
          const angle = i * 2.39996;
          const radius = 1 + i * 0.14;
          const x = center.x + Math.cos(angle) * radius;
          const z = center.z + Math.sin(angle) * radius;
          if (spots.some((s) => Math.hypot(s.x - x, s.z - z)
            < spec.bodyRadius * 2.6 + 0.25)) continue;
          if (ok(x, z) && distSpawn(x, z) >= SPAWN_MIN_DIST[species]) {
            placed = { x, z };
          }
        }
      }
      spots.push(placed ?? { x: center.x + 24, z: center.z });
    }
  });
  return spots;
}

// --- Colisão, arbusto e água ----------------------------------------------

/** Colisor circular do mundo (tronco, pedra, estrutura, copa). */
export interface AnimalObstacle {
  x: number;
  z: number;
  radius: number;
  /** Só bloqueia abaixo desta altura (topo da pedra/plataforma). */
  topY?: number;
  /** Só bloqueia corpo que alcança esta altura (parapeito, v5). */
  bottomY?: number;
  /** Esfera (copa): centro e raio vertical. */
  centerY?: number;
  verticalRadius?: number;
}

/** Raio XZ efetivo do obstáculo para o corpo do animal. */
export function animalObstacleRadius(
  obstacle: AnimalObstacle,
  feetY: number,
  bodyHeight: number,
): number {
  if (obstacle.radius <= 0) return 0;
  if (obstacle.bottomY !== undefined
    && feetY + bodyHeight <= obstacle.bottomY) return 0;
  if (obstacle.topY !== undefined && feetY >= obstacle.topY - 0.08) return 0;
  if (obstacle.centerY === undefined || obstacle.verticalRadius === undefined) {
    return obstacle.radius;
  }
  const nearestY = clamp(obstacle.centerY, feetY, feetY + bodyHeight);
  const dy = nearestY - obstacle.centerY;
  const vr = obstacle.verticalRadius;
  if (Math.abs(dy) >= vr) return 0;
  return obstacle.radius * Math.sqrt(1 - (dy / vr) * (dy / vr));
}

/**
 * O segmento de movimento cruza algum obstáculo? Varredura
 * contínua (não só o ponto final): fuga rápida não atravessa
 * tronco nem pedra entre um quadro e outro.
 */
export function animalPathBlocked(
  from: { x: number; z: number },
  to: { x: number; z: number },
  bodyRadius: number,
  obstacles: readonly AnimalObstacle[],
  feetY: number,
  bodyHeight: number,
): boolean {
  const dx = to.x - from.x;
  const dz = to.z - from.z;
  const len2 = dx * dx + dz * dz;
  for (const obstacle of obstacles) {
    const radius = animalObstacleRadius(obstacle, feetY, bodyHeight) + bodyRadius;
    if (radius <= bodyRadius) continue;
    const t = len2 <= 1e-9 ? 0 : clamp(
      ((obstacle.x - from.x) * dx + (obstacle.z - from.z) * dz) / len2,
      0, 1,
    );
    const px = from.x + dx * t - obstacle.x;
    const pz = from.z + dz * t - obstacle.z;
    if (px * px + pz * pz < radius * radius) return true;
  }
  return false;
}

/**
 * Empurra o centro do animal para fora de todos os obstáculos
 * que ele invade, deslizando ao redor em vez de travar tremendo.
 * Repetir algumas passadas resolve canto entre dois troncos.
 */
export function resolveAnimalCollision(
  point: { x: number; z: number },
  bodyRadius: number,
  obstacles: readonly AnimalObstacle[],
  feetY: number,
  bodyHeight: number,
  fallbackHeading = 0,
): { x: number; z: number; hit: boolean } {
  let { x, z } = point;
  let hit = false;
  for (let pass = 0; pass < 8; pass++) {
    let moved = false;
    for (const obstacle of obstacles) {
      const radius = animalObstacleRadius(obstacle, feetY, bodyHeight) + bodyRadius;
      if (radius <= bodyRadius) continue;
      let dx = x - obstacle.x;
      let dz = z - obstacle.z;
      let dist = Math.hypot(dx, dz);
      if (dist >= radius) continue;
      hit = true;
      moved = true;
      if (dist < 1e-6) {
        dx = Math.sin(fallbackHeading);
        dz = Math.cos(fallbackHeading);
        dist = 1;
      }
      x = obstacle.x + (dx / dist) * radius;
      z = obstacle.z + (dz / dist) * radius;
    }
    if (!moved) break;
  }
  return { x, z, hit };
}

/**
 * Avanço varrido do corpo (Camada 6 · v2): subpassos curtos,
 * cada um conferido contra os colisores próximos — encostou,
 * desliza tangente; nunca entra no colisor, nem fugindo em
 * velocidade contra casa/porto/construção. O jogo e a
 * simulação da bancada usam esta mesma função.
 */
export function advanceAnimalBody(
  pos: { x: number; z: number },
  heading: number,
  distance: number,
  bodyRadius: number,
  feetY: number,
  obstacles: readonly AnimalObstacle[],
  bodyHeight = 0.9,
): { x: number; z: number } {
  const steps = Math.max(1, Math.ceil(distance / 0.09));
  const stepDist = distance / steps;
  let x = pos.x;
  let z = pos.z;
  const hits = (nx: number, nz: number): AnimalObstacle | null => {
    for (const c of obstacles) {
      const radius = animalObstacleRadius(c, feetY, bodyHeight);
      if (radius <= 0) continue;
      const minDist = radius + bodyRadius;
      const dx = nx - c.x;
      const dz = nz - c.z;
      if (dx * dx + dz * dz < minDist * minDist) return c;
    }
    return null;
  };
  for (let i = 0; i < steps; i++) {
    const nx = x + Math.sin(heading) * stepDist;
    const nz = z + Math.cos(heading) * stepDist;
    const hit = hits(nx, nz);
    if (!hit) {
      x = nx;
      z = nz;
      continue;
    }
    const dx = nx - hit.x;
    const dz = nz - hit.z;
    const dist = Math.max(1e-5, Math.hypot(dx, dz));
    const minDist = animalObstacleRadius(hit, feetY, bodyHeight)
      + bodyRadius;
    const px = hit.x + (dx / dist) * minDist;
    const pz = hit.z + (dz / dist) * minDist;
    const tangentX = -dz / dist;
    const tangentZ = dx / dist;
    const along = Math.sin(heading) * tangentX
      + Math.cos(heading) * tangentZ;
    const sx = px + tangentX * along * stepDist;
    const sz = pz + tangentZ * along * stepDist;
    if (!hits(sx, sz)) {
      x = sx;
      z = sz;
    } else if (!hits(px, pz)) {
      x = px;
      z = pz;
    }
    // Sem saída neste subpasso: fica onde está (nunca dentro).
  }
  return { x, z };
}

/** Corpo de outro bicho para nascimento/separação (v7). */
export interface AnimalBody {
  x: number;
  z: number;
  radius: number;
  feetY: number;
  height: number;
}

function bodiesOverlapVertically(
  feetY: number, height: number, other: AnimalBody,
): boolean {
  return feetY < other.feetY + other.height
    && other.feetY < feetY + height;
}

/**
 * Espaço livre de verdade para nascer/reciclar (regra do
 * Thiago, v7): fora de pedra, árvore, construção e naufrágio
 * e sem corpo sobreposto a outro bicho. Altura conta: ave
 * voando sobre o porco não está sobreposta; peixe sob a
 * garça também não.
 */
export function animalPlacementFree(
  point: { x: number; z: number },
  bodyRadius: number,
  feetY: number,
  bodyHeight: number,
  obstacles: readonly AnimalObstacle[],
  others: readonly AnimalBody[],
  margin = 0.08,
): boolean {
  for (const obstacle of obstacles) {
    const radius = animalObstacleRadius(obstacle, feetY, bodyHeight);
    if (radius <= 0) continue;
    if (Math.hypot(point.x - obstacle.x, point.z - obstacle.z)
      < radius + bodyRadius + margin) return false;
  }
  for (const other of others) {
    if (!bodiesOverlapVertically(feetY, bodyHeight, other)) continue;
    if (Math.hypot(point.x - other.x, point.z - other.z)
      < bodyRadius + other.radius + margin) return false;
  }
  return true;
}

/**
 * Separação entre corpos em movimento (v7): fugindo em grupo,
 * ninguém atravessa nem fica dentro do outro — empurra o
 * centro para a borda do corpo vizinho, deslizando.
 */
export function resolveAnimalSeparation(
  point: { x: number; z: number },
  bodyRadius: number,
  feetY: number,
  bodyHeight: number,
  others: readonly AnimalBody[],
  fallbackHeading = 0,
): { x: number; z: number; hit: boolean } {
  let { x, z } = point;
  let hit = false;
  for (let pass = 0; pass < 6; pass++) {
    let moved = false;
    for (const other of others) {
      if (!bodiesOverlapVertically(feetY, bodyHeight, other)) continue;
      const radius = bodyRadius + other.radius + 0.03;
      let dx = x - other.x;
      let dz = z - other.z;
      let dist = Math.hypot(dx, dz);
      if (dist >= radius) continue;
      hit = true;
      moved = true;
      if (dist < 1e-6) {
        dx = Math.sin(fallbackHeading);
        dz = Math.cos(fallbackHeading);
        dist = 1;
      }
      x = other.x + (dx / dist) * radius;
      z = other.z + (dz / dist) * radius;
    }
    if (!moved) break;
  }
  return { x, z, hit };
}

/** Zona de arbusto/mato que segura a passagem. */
export interface AnimalBrushZone {
  x: number;
  z: number;
  radius: number;
  factor: number;
  y?: number;
}

/** Fator de velocidade no arbusto: 1 fora, `factor` no centro. */
export function animalBrushFactorAt(
  zones: readonly AnimalBrushZone[],
  x: number,
  z: number,
  feetY = 0,
): number {
  let result = 1;
  for (const zone of zones) {
    if (zone.y !== undefined && Math.abs(feetY - zone.y) > 1.7) continue;
    const dist = Math.hypot(x - zone.x, z - zone.z);
    if (dist >= zone.radius) continue;
    const edge = smoothstep(0.5, 1, dist / Math.max(zone.radius, 0.001));
    result = Math.min(result, zone.factor + (1 - zone.factor) * edge);
  }
  return result;
}

export type AnimalWaterState =
  | 'terra' | 'vadear' | 'nadar' | 'flutuar' | 'aquatico' | 'voar';

/**
 * Estado na água pela profundidade e pelo que a espécie sabe:
 * terrestre que não sabe nadar não anda no fundo — debate-se
 * devagar procurando a margem; quem nada mal cansa; gaivota e
 * garça flutuam; caranguejo/tartaruga estão em casa.
 */
export function animalWaterState(
  species: Species,
  groundHeight: number,
): { state: AnimalWaterState; depth: number; speedFactor: number } {
  const spec = SPECIES[species];
  const depth = Math.max(0, -groundHeight);
  if (spec.swim === 'aquatico') return { state: 'aquatico', depth, speedFactor: 1 };
  if (spec.swim === 'voa') return { state: 'voar', depth, speedFactor: 1 };
  if (depth <= 0.04) return { state: 'terra', depth, speedFactor: 1 };
  if (depth <= spec.wadeDepth) {
    const factor = spec.swim === 'bom' ? 0.92
      : spec.swim === 'flutua' ? 0.72
      : 1 - 0.42 * (depth / Math.max(spec.wadeDepth, 0.01));
    return { state: 'vadear', depth, speedFactor: clamp(factor, 0.48, 1) };
  }
  if (spec.swim === 'bom') return { state: 'nadar', depth, speedFactor: 0.82 };
  if (spec.swim === 'flutua') return { state: 'flutuar', depth, speedFactor: 0.42 };
  if (spec.swim === 'ruim') return { state: 'nadar', depth, speedFactor: 0.34 };
  return { state: 'nadar', depth, speedFactor: 0.2 };
}

// --- Escavação suave no campo de alturas (v14) ---------------------------
//
// O perfil do subsolo é do MUNDO, não do ato de cavar: areia/terra
// por cima, terra dura e cascalho no meio, pedra e rocha embaixo,
// com o teto da pedra variando por lugar (costa rochosa rasa,
// praia arenosa funda) e bolsões de pedra determinísticos pela
// seed. Cavar só REVELA o que já estava lá — a parede do buraco
// mostra as camadas porque elas existem antes da pá.
//
// Reforma do Thiago (buraco quadrado/abrupto e pesado): nada de
// grade de células com parede/fundo próprios. Cada fatia removida
// é um GOLPE salvo (posição, raio, profundidade) e a depressão é
// o máximo dos golpes com curva suave de queda — fundo arredondado,
// quina viva nenhuma, trincheira contínua ao cavar em linha. A
// malha do terreno existente desce nos vértices do entorno e a
// colisão lê a mesma altura; sem geometria nova por célula e sem
// recalcular o que já foi cavado longe dali. Mirar um ponto cava
// naquele ponto; mirar a PAREDE cava atrás dela, na direção
// mirada — alargar, aprofundar e abrir passagem lateral são o
// mesmo gesto. Sem teto de túnel: a passagem é trincheira aberta
// (o mundo é heightfield; declarar o limite em vez de fingir caverna).

/** Espessura de cada fatia removida por vez (m). */
export const HOLE_STEP = 0.25;
/** Profundidade máxima: 3,0 m abaixo da superfície original. */
export const HOLE_MAX_DEPTH = 3;
/** Fatias máximas (compatibilidade de leitura/bancada). */
export const HOLE_MAX_LEVEL = HOLE_MAX_DEPTH / HOLE_STEP;
/** Profundidade a partir da qual o buraco é fosso-armadilha (m). */
export const TRAP_DEPTH = 1;
export const TRAP_LEVEL = TRAP_DEPTH / HOLE_STEP;
/** Raio de influência de um golpe (v23: 1,8 → 1,15 m, golpe concentrado): fundo chato no miolo, ombro suave. */
export const DIG_RADIUS = 1.15;
/** Teto de golpes salvos (orçamento de save/consulta). */
export const DIG_MAX_STROKES = 900;
/** Versão do formato de escavação no save (3 = golpes suaves). */
export const EXCAVATION_VERSION = 3;
/** Piso absoluto: abaixo disso é lençol d'água, não se cava. */
export const HOLE_MIN_FLOOR_Y = -0.35;

/** Um golpe de escavação salvo: onde, com que raio, até que fundo. */
export interface DigStroke {
  x: number;
  z: number;
  /** Raio de influência (m). */
  r: number;
  /** Profundidade no centro do golpe (m abaixo da superfície). */
  depth: number;
  /** Golpe que cortou raiz lateral (não rende madeira de novo). */
  root?: boolean;
}

/** Célula dos formatos antigos de save (só para migrar). */
export interface HoleCell {
  cx: number;
  cz: number;
  level: number;
  hits?: number;
}

/**
 * Curva de queda do golpe: 1 no miolo (fundo utilizável do
 * fosso/trincheira), descendo com derivada zero nas duas pontas
 * até 0 na borda — ombro arredondado, sem degrau nem quina.
 */
export function digKernel(t: number): number {
  if (t >= 1) return 0;
  if (t <= 0.24) return 1;
  const u = (t - 0.24) / 0.76;
  return 1 - u * u * u * (u * (u * 6 - 15) + 10);
}

/**
 * Perfil do monte (v18): cúpula de terra assentada, não pirâmide.
 * Cosseno levantado — derivada zero no topo (sem ponta) e no pé
 * (encosta no solo sem quina), descendo redondo entre os dois.
 */
export function moundKernel(t: number): number {
  if (t >= 1) return 0;
  if (t <= 0) return 1;
  return (1 + Math.cos(Math.PI * t)) / 2;
}

/**
 * Depressão do terreno num ponto a partir dos golpes: o golpe
 * mais fundo manda (máximo, não soma — cavar em linha faz
 * trincheira de fundo contínuo, sem lombada nem aprofundar o
 * cruzamento). Malha, apoio do jogador e dos animais leem a
 * mesma função; quem consulta usa índice espacial e só passa
 * os golpes da vizinhança.
 */
export function strokeDepression(
  strokes: readonly DigStroke[],
  x: number,
  z: number,
): number {
  let depth = 0;
  for (const stroke of strokes) {
    if (stroke.depth <= depth) continue;
    const dx = x - stroke.x;
    if (dx > stroke.r || dx < -stroke.r) continue;
    const dz = z - stroke.z;
    if (dz > stroke.r || dz < -stroke.r) continue;
    const dist = Math.hypot(dx, dz);
    if (dist >= stroke.r) continue;
    const value = stroke.depth * digKernel(dist / stroke.r);
    if (value > depth) depth = value;
  }
  return Math.min(depth, HOLE_MAX_DEPTH);
}

/**
 * Compacta golpes para o save: funde duplicados no mesmo lugar
 * (fica o mais fundo), descarta rasos demais e arredonda — o
 * save guarda golpes, não o buraco inteiro célula a célula.
 */
export function compactStrokes(
  strokes: readonly DigStroke[],
): DigStroke[] {
  const out: DigStroke[] = [];
  for (const stroke of strokes) {
    if (!Number.isFinite(stroke.x) || !Number.isFinite(stroke.z)
      || !(stroke.depth > 0.01)) continue;
    const clean: DigStroke = {
      x: Math.round(stroke.x * 1000) / 1000,
      z: Math.round(stroke.z * 1000) / 1000,
      r: Math.round(clamp(stroke.r || DIG_RADIUS, 0.5, 2.2) * 1000) / 1000,
      depth: Math.round(
        Math.min(HOLE_MAX_DEPTH, stroke.depth) * 1000,
      ) / 1000,
      ...(stroke.root ? { root: true } : {}),
    };
    const near = out.find(
      (s) => Math.hypot(s.x - clean.x, s.z - clean.z) < 0.18
        && Math.abs(s.r - clean.r) < 0.2,
    );
    if (near) {
      if (clean.depth > near.depth) Object.assign(near, clean);
      else if (clean.root) near.root = true;
    } else {
      out.push(clean);
    }
    if (out.length >= DIG_MAX_STROKES) break;
  }
  return out;
}

/**
 * Migra buracos dos formatos de grade (1,4 m nível=0,5 m ou
 * 0,7 m nível=0,25 m) para golpes suaves: cada célula vira um
 * golpe no centro dela, com a mesma profundidade — o buraco do
 * jogador continua lá, só perde as quinas.
 */
export function migrateCellsToStrokes(
  cells: readonly HoleCell[],
  cellSize: number,
  depthPerLevel: number,
): DigStroke[] {
  const strokes: DigStroke[] = [];
  for (const cell of cells) {
    if (!cell || !Number.isInteger(cell.cx) || !Number.isInteger(cell.cz)
      || !(cell.level > 0)) continue;
    strokes.push({
      x: (cell.cx + 0.5) * cellSize,
      z: (cell.cz + 0.5) * cellSize,
      r: Math.max(DIG_RADIUS, cellSize * 1.15),
      depth: Math.min(HOLE_MAX_DEPTH, cell.level * depthPerLevel),
    });
  }
  return compactStrokes(strokes);
}

/**
 * Solo macio de superfície (areia/terra): onde soterrado pode
 * estar e onde a pá morde de primeira. Encosta de pedra e fundo
 * do mar não são solo macio — mas pedra se escava de picareta
 * (ver soilLayerAt), só não é lugar de enterrar coisa.
 */
export function diggableSoil(height: number, slope: number): boolean {
  if (height < -0.25) return false; // debaixo d'água não cava
  if (slope > 0.5) return false; // encosta de pedra
  return true;
}

// --- Perfil do subsolo ------------------------------------------------------

export type SoilMaterial =
  | 'areia' | 'terra' | 'terra_dura' | 'cascalho' | 'pedra' | 'rocha'
  | 'raiz';

export interface SoilLayer {
  material: SoilMaterial;
  /** Nome legível no prompt/parede (areia, terra dura, pedra…). */
  label: string;
  /** Ferramenta que remove esta fatia. */
  tool: 'pa' | 'picareta' | 'machado';
  /** 1 (solto) .. 5 (rocha) — ritmo, desgaste e golpes. */
  hardness: number;
  /** Golpes da ferramenta certa para tirar a fatia. */
  hits: number;
  /** Cor da camada exposta na parede/fundo. */
  color: number;
}

const SOIL_STYLE: Record<SoilMaterial, Omit<SoilLayer, 'material' | 'hits'>> = {
  areia: { label: 'areia', tool: 'pa', hardness: 1, color: 0xc7a56d },
  terra: { label: 'terra', tool: 'pa', hardness: 1, color: 0x7d5a38 },
  terra_dura: { label: 'terra dura', tool: 'pa', hardness: 3, color: 0x5f432a },
  cascalho: { label: 'cascalho', tool: 'picareta', hardness: 3, color: 0x8d7c62 },
  pedra: { label: 'pedra', tool: 'picareta', hardness: 4, color: 0x6f6c64 },
  rocha: { label: 'rocha', tool: 'picareta', hardness: 5, color: 0x504d47 },
  raiz: { label: 'raiz da árvore', tool: 'machado', hardness: 5, color: 0x5d4126 },
};

/** Camada de raiz exposta no entorno do tronco (v13). */
export function rootSoilLayer(): SoilLayer {
  return { material: 'raiz', ...SOIL_STYLE.raiz, hits: 4 };
}

/** Árvore/toco com base de raiz que a escavação precisa respeitar. */
export interface RootObstacle {
  x: number;
  z: number;
  /** Raio do tronco (m). */
  trunkRadius: number;
  /** Árvore viva: raiz externa resiste; toco morto, só a base fica. */
  live: boolean;
}

/** Raio da coroa da raiz na superfície: solo que mantém a árvore em pé. */
export function rootBaseRadius(trunkRadius: number): number {
  return Math.max(0.34, trunkRadius * 1.45);
}

/**
 * Cone de raiz (correção do Thiago): o limite de escavação NÃO
 * desce retinho na vertical junto ao tronco. Ele ABRE conforme
 * desce — a base protegida alarga com a profundidade até um
 * raio máximo e só a partir daí a parede pode descer vertical,
 * encostada nesse raio máximo. É o perfil de uma raiz de
 * verdade: coroa estreita em cima, prato de raízes abrindo
 * para baixo e para fora.
 */
/** Quanto o raio protegido abre por metro de profundidade. */
export const ROOT_CONE_SLOPE = 0.62;
/** Faixa de raízes laterais cortáveis logo fora do cone (m). */
export const ROOT_BAND = 0.34;

/** Raio máximo do cone: daí para baixo a parede desce vertical. */
export function rootConeMaxRadius(trunkRadius: number): number {
  return rootBaseRadius(trunkRadius) * 2.15;
}

/** Profundidade em que o cone atinge o raio máximo (m). */
export function rootConeMaxDepth(trunkRadius: number): number {
  return (rootConeMaxRadius(trunkRadius) - rootBaseRadius(trunkRadius))
    / ROOT_CONE_SLOPE;
}

/** Raio protegido do cone numa profundidade abaixo da superfície. */
export function rootConeRadiusAtDepth(
  trunkRadius: number,
  depth: number,
): number {
  return Math.min(
    rootConeMaxRadius(trunkRadius),
    rootBaseRadius(trunkRadius) + ROOT_CONE_SLOPE * Math.max(0, depth),
  );
}

/**
 * Maior depressão permitida a uma distância do tronco: dentro
 * da coroa, zero; na rampa do cone, a profundidade cresce com
 * a distância; além do raio máximo, sem limite (parede
 * vertical). É a inversa do cone — o pedestal que sobra ao
 * cavar o entorno tem exatamente esse perfil inclinado.
 */
export function rootAllowedDepression(
  trunkRadius: number,
  dist: number,
): number {
  const base = rootBaseRadius(trunkRadius);
  if (dist <= base) return 0;
  const max = rootConeMaxRadius(trunkRadius);
  if (dist >= max) return Number.POSITIVE_INFINITY;
  return (dist - base) / ROOT_CONE_SLOPE;
}

/** Raio do entorno com raízes laterais resistentes (cone + faixa). */
export function rootZoneRadius(trunkRadius: number): number {
  return rootConeMaxRadius(trunkRadius) + ROOT_BAND;
}

/** Profundidade das raízes laterais abaixo do ombro do cone (m). */
export const ROOT_ZONE_DEPTH = 0.25;

/**
 * O que a escavação encontra num ponto perto de tronco, na
 * profundidade atual dele: 'base' = cone de raiz sob o tronco,
 * solo que não se tira (é o apoio da árvore — cavar é só no
 * entorno, seguindo o cone que abre com a profundidade);
 * 'raiz' = raiz lateral exposta na parede do cone, dura,
 * cortável com machado; null = solo comum. A fatia conta pelo
 * FUNDO dela: tirar a fatia não pode morder o cone na
 * profundidade que ela abre. Abaixo do ombro do cone (raio
 * máximo), o ponto encostado no raio máximo continua base — a
 * parede desce vertical ali.
 */
export function rootZoneAtPoint(
  x: number,
  z: number,
  depth: number,
  roots: readonly RootObstacle[],
): 'base' | 'raiz' | null {
  const depthTop = Math.max(0, depth);
  const depthBottom = depthTop + HOLE_STEP;
  let inRootZone = false;
  for (const root of roots) {
    const dist = Math.hypot(x - root.x, z - root.z);
    if (dist <= rootConeRadiusAtDepth(root.trunkRadius, depthBottom)) {
      return 'base';
    }
    if (root.live
      && depthTop < rootConeMaxDepth(root.trunkRadius) + ROOT_ZONE_DEPTH
      && dist <= rootConeRadiusAtDepth(root.trunkRadius, depthTop) + ROOT_BAND) {
      inRootZone = true;
    }
  }
  return inRootZone ? 'raiz' : null;
}

/**
 * Camada do subsolo num ponto e profundidade (m abaixo da
 * superfície original). Determinística pela seed: o mesmo ponto
 * sempre tem a mesma camada, cavado ou não — é o perfil do
 * mundo sendo revelado, não sorteado pelo golpe.
 *
 * `sandiness` 0..1 (costa arenosa × rochosa) e `slope` da
 * superfície decidem onde a pedra começa: encosta rochosa tem
 * pedra rasa; praia arenosa, areia funda antes da pedra.
 */
export function soilLayerAt(
  seed: number,
  x: number,
  z: number,
  depth: number,
  sandiness: number,
  slope: number,
): SoilLayer {
  const d = Math.max(0, depth);
  // Teto da pedra variando devagar pelo lugar (camada geológica,
  // não ruído por célula): sobe na costa rochosa/encosta, desce
  // na areia funda.
  const strata = fbm(x * 0.045 + 13.7, z * 0.045 - 4.2, seed ^ 0x5eed1, 3);
  let rockTop = lerp(2.45, 0.6, clamp(slope * 1.25, 0, 1));
  rockTop += (strata - 0.5) * 1.2;
  rockTop -= (1 - clamp(sandiness, 0, 1)) * 0.45;
  rockTop = clamp(rockTop, 0.35, 2.85);
  // Bolsões de pedra enterrados: mais prováveis quanto mais fundo.
  const pocket = valueNoise(
    x * 0.55 + d * 1.7, z * 0.55 - d * 1.3, seed ^ 0xb015a0,
  );
  let material: SoilMaterial;
  if (d >= rockTop + 0.55) material = 'rocha';
  else if (d >= rockTop) material = 'pedra';
  else if (d > 0.55 && pocket > 0.88 - d * 0.06) {
    material = pocket > 0.94 - d * 0.04 ? 'pedra' : 'cascalho';
  } else if (d < 0.3) material = sandiness > 0.45 ? 'areia' : 'terra';
  else if (d < 0.85) material = sandiness > 0.62 ? 'areia' : 'terra';
  else if (d < 1.5) material = pocket > 0.8 ? 'cascalho' : 'terra_dura';
  else {
    // Faixas alternadas de terra dura e cascalho antes da pedra.
    const band = Math.floor((d + strata * 0.35) / 0.45) % 2;
    material = band === 0 ? 'terra_dura' : 'cascalho';
  }
  const style = SOIL_STYLE[material];
  // Quanto mais fundo, mais golpes na mesma camada: o solo
  // compacta com o peso do que está por cima.
  const depthBonus = d >= 2 ? 1 : 0;
  const hits = material === 'areia' || material === 'terra'
    ? 1 + (d >= 0.85 ? 1 : 0)
    : material === 'terra_dura'
      ? (d >= 1.25 ? 2 : 1) + depthBonus
      : material === 'cascalho'
        ? 2 + depthBonus
        : material === 'pedra' ? 3 + depthBonus : 4;
  return { material, ...style, hits };
}

export interface ExcavationHit {
  /** A ferramenta certa para esta camada? */
  effective: boolean;
  /** Golpes necessários na fatia (qualidade/reforço contam). */
  hitsNeeded: number;
  /** Desgaste do golpe (fração, no padrão do wearToolParts). */
  wear: number;
  /** Ritmo do golpe (s): camada dura bate mais devagar. */
  cooldown: number;
}

/**
 * Um golpe de escavação: pá tira areia/terra, picareta tira
 * cascalho/pedra/rocha, machado corta raiz exposta — revezar
 * é a regra do material, não preferência. Ferramenta errada
 * não progride (pá raspando pedra, picareta furando terra
 * sem tirar, pá enroscando na raiz) e desgasta à toa.
 */
export function excavationHit(
  layer: SoilLayer,
  toolKind: ToolKind,
  quality = 0,
): ExcavationHit {
  const isPick = toolKind === 'picareta' || toolKind === 'picareta_reforcada';
  const isAxe = toolKind === 'machado' || toolKind === 'machado_grande';
  const effective = layer.tool === 'picareta' ? isPick
    : layer.tool === 'machado' ? isAxe
    : toolKind === 'pa';
  const strong = toolKind === 'picareta_reforcada'
    || toolKind === 'machado_grande' ? 1 : 0;
  const hitsNeeded = Math.max(
    1, layer.hits - strong - (quality >= 2 ? 1 : 0),
  );
  return {
    effective,
    hitsNeeded,
    // Pá resistente (v23 45%, v24 28%): desgaste bem menor no
    // solo dela — cavar é o trabalho dela, não pode custar a
    // ferramenta em poucos buracos. Fora do solo dela também
    // alivia, sem virar ferramenta de pedra.
    wear: (effective
      ? 0.014 + layer.hardness * 0.007
      : layer.tool === 'pa' ? 0.012 : 0.035)
      * (toolKind === 'pa' ? 0.28 : 1),
    cooldown: 0.3 + layer.hardness * 0.09,
  };
}

// --- Soterrados -------------------------------------------------------------

/** O que pode estar enterrado (recurso de quem viveu aqui). */
export const BURIED_LOOT: ItemId[] = [
  'metal', 'corda', 'tabua', 'pedra', 'concha', 'osso', 'tecido', 'metal',
];

export interface BuriedSpot {
  id: number;
  x: number;
  z: number;
  loot: ItemId;
  /** Profundidade enterrada (m): só aparece escavando até ela. */
  depth: number;
}

/**
 * Pontos soterrados sorteados pela seed: mesma seed, mesmos
 * lugares e mesmos itens. Sem marca óbvia no mundo — quem cava
 * por experimento (ou seguindo o livro) encontra.
 */
export function buriedSpots(
  seed: number,
  heightAt: (x: number, z: number) => number,
  slopeAt: (x: number, z: number) => number,
  count = 9,
  extraOk?: (x: number, z: number) => boolean,
): BuriedSpot[] {
  const rng = makeRng(seed ^ 0x50e77a);
  const spots: BuriedSpot[] = [];
  let guard = 0;
  while (spots.length < count && guard++ < 20000) {
    const angle = rng() * Math.PI * 2;
    const radius = 21 + rng() * 83;
    const x = Math.cos(angle) * radius;
    const z = Math.sin(angle) * radius;
    const h = heightAt(x, z);
    if (!diggableSoil(h, slopeAt(x, z)) || h < 0.25) continue;
    if (extraOk && !extraOk(x, z)) continue;
    if (spots.some((s) => Math.hypot(s.x - x, s.z - z) < 17)) continue;
    spots.push({
      id: spots.length,
      x,
      z,
      loot: BURIED_LOOT[spots.length % BURIED_LOOT.length],
      depth: 0.5 + rng() * 0.75,
    });
  }
  return spots;
}
