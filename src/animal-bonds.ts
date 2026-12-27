/**
 * Vínculos e interação com bichos (Camada 7 · v24) — lógica pura.
 *
 * Desenho do Thiago: pet da vila tem dono e casa; fora da vila,
 * cachorro/gato sem dono não usa coleira. Morador pode ter um
 * pet ou vários — cachorro/gato e boi/vaca seguem a mesma regra
 * de dono 1 para 1 ou 1 para vários. Interagir
 * é carinho, chamada e aproximação calma, nunca comando de
 * treino: quem decide aproximar, observar ou recuar é o bicho,
 * pela espécie, pelo temperamento e pela confiança acumulada.
 */
import {
  animalSexLabel, type AnimalSex, type Species,
} from './animals';
import { NPC_DEFINITIONS, NPC_WAYPOINTS } from './npc-logic';

export type AnimalBondKind = 'pet' | 'gado';

export interface AnimalBond {
  kind: AnimalBondKind;
  ownerId: string;
  ownerName: string;
  /** Casa do pet ou pasto do gado: centro da rotina dele. */
  home: { x: number; z: number };
  /** Nascimento livre, perto da casa/pasto e longe da praça. */
  spawn: { x: number; z: number };
  /** Raio normal da rotina ao redor da casa/pasto (m). */
  radius: number;
  /** Sexo fixo do indivíduo nomeado pelo vínculo. */
  sex: AnimalSex;
}

const doorOf = (ownerId: string): { x: number; z: number } => {
  const def = NPC_DEFINITIONS.find((npc) => npc.id === ownerId);
  const door = def ? NPC_WAYPOINTS[def.home] : NPC_WAYPOINTS[0];
  return { x: door.x, z: door.z };
};

const ownerName = (ownerId: string): string =>
  NPC_DEFINITIONS.find((npc) => npc.id === ownerId)?.name ?? ownerId;

const pet = (
  ownerId: string,
  spawn: { x: number; z: number },
  radius: number,
  sex: AnimalSex,
): AnimalBond => ({
  kind: 'pet',
  ownerId,
  ownerName: ownerName(ownerId),
  home: doorOf(ownerId),
  spawn,
  radius,
  sex,
});

const cattle = (
  ownerId: string,
  home: { x: number; z: number },
  spawn: { x: number; z: number },
  sex: AnimalSex,
): AnimalBond => ({
  kind: 'gado',
  ownerId,
  ownerName: ownerName(ownerId),
  home,
  spawn,
  radius: 13,
  sex,
});

/**
 * Quem mora com quem na vila. Menos cachorro/gato que antes
 * (2 e 1); papagaio continua 2. Nos pets, Marta tem cachorro
 * e gata (1 para vários) e Bia tem uma cachorra (1 para 1).
 * No gado, Rui tem boi e vaca (1 para vários) e Otto tem uma
 * vaca (1 para 1).
 */
export const VILLAGE_ANIMAL_BONDS: Record<string, AnimalBond> = {
  'cachorro:0': pet('marta', { x: -12.4, z: 27.2 }, 14, 'macho'),
  'cachorro:1': pet('bia', { x: 12.2, z: 55.2 }, 14, 'femea'),
  'gato:0': pet('marta', { x: -15.8, z: 28.4 }, 11, 'femea'),
  'papagaio:0': pet('caio', { x: -17.8, z: 32.4 }, 18, 'macho'),
  'papagaio:1': pet('nara', { x: -5.0, z: 17.0 }, 18, 'femea'),
  'boi:0': cattle(
    'rui', { x: -20, z: 60 }, { x: -22, z: 58.5 }, 'macho',
  ),
  'boi:1': cattle(
    'rui', { x: -20, z: 60 }, { x: -18, z: 62 }, 'femea',
  ),
  'boi:2': cattle(
    'otto', { x: 14, z: 2 }, { x: 14, z: 2 }, 'femea',
  ),
};

/** Vínculo do indivíduo; só a ilha da vila tem dono/casa/pasto. */
export function animalBondFor(
  island: string,
  species: Species,
  index: number,
): AnimalBond | null {
  if (island !== 'vila') return null;
  return VILLAGE_ANIMAL_BONDS[`${species}:${index}`] ?? null;
}

/** Coleira é sinal de dono: só cachorro/gato com vínculo usa. */
export function animalHasCollar(
  species: Species,
  bond: AnimalBond | null,
): boolean {
  return (species === 'cachorro' || species === 'gato') && bond !== null;
}

/** Rótulo mirado: espécie/sexo e, havendo dono, de quem é. */
export function animalBondLabel(
  species: Species,
  sex: AnimalSex,
  bond: AnimalBond | null,
): string {
  const label = animalSexLabel(species, sex);
  return bond ? `${label} de ${bond.ownerName}` : label;
}

/** Confiança inicial com o jogador: pet conhece gente; selvagem, não. */
export function initialAnimalTrust(bond: AnimalBond | null): number {
  if (!bond) return 0.08;
  return bond.kind === 'pet' ? 0.55 : 0.35;
}

/** Confiança sobe devagar com contato calmo e nunca passa de 1. */
export function gainAnimalTrust(trust: number, gain: number): number {
  return Math.min(1, Math.max(0, trust + gain));
}

/**
 * Alvo de rotina preso ao entorno da casa/pasto. Fugir continua
 * livre; isto só impede a vida normal/reciclagem de exilar o
 * bicho com dono para longe de quem cuida dele.
 */
export function clampPointToBondHome(
  bond: AnimalBond,
  point: { x: number; z: number },
  margin = 0,
): { x: number; z: number } {
  const dx = point.x - bond.home.x;
  const dz = point.z - bond.home.z;
  const dist = Math.hypot(dx, dz);
  const limit = Math.max(1, bond.radius - margin);
  if (dist <= limit || dist < 0.001) return { ...point };
  return {
    x: bond.home.x + (dx / dist) * limit,
    z: bond.home.z + (dz / dist) * limit,
  };
}

export type AnimalInteractionMode =
  | 'aproximar' | 'esfregar' | 'responder' | 'cheirar'
  | 'observar' | 'recuar' | 'recolher';

export interface AnimalInteractionProfile {
  /** Verbo do prompt, sem comando de treino. */
  prompt: string;
  mode: AnimalInteractionMode;
  /** Duração da reação escolhida pelo bicho (s). */
  duration: number;
  /** Respiro antes de interagir de novo com o mesmo indivíduo. */
  cooldown: number;
  /** Confiança ganha se a reação for calma. */
  trustGain: number;
  /** Distância que ele tenta manter do jogador durante a reação. */
  approachDistance: number;
  /** Família do som novo que nasce com a interação. */
  sound: 'pet' | 'gado' | 'selvagem';
}

/** Espécies que aceitam aproximação calma; hostil/pequeno, não. */
export function canInteractWithAnimal(species: Species): boolean {
  return species === 'cachorro' || species === 'gato'
    || species === 'papagaio' || species === 'boi'
    || species === 'cabra' || species === 'porco'
    || species === 'macaco' || species === 'tartaruga';
}

/**
 * Reação à interação. Não é obediência: o mesmo gesto pode
 * render aproximação, observação ou recuo conforme confiança,
 * temperamento, ferimento e espécie. Selvagem arisco recua;
 * pet conhecido procura carinho; gato decide se esfrega.
 */
export function animalInteractionProfile(
  species: Species,
  bond: AnimalBond | null,
  temperamentReaction: number,
  trust: number,
  wounded = false,
): AnimalInteractionProfile | null {
  if (!canInteractWithAnimal(species)) return null;
  const score = trust
    + (0.55 - temperamentReaction) * 0.35
    + (bond?.kind === 'pet' ? 0.12 : bond ? 0.06 : 0)
    - (wounded ? 0.45 : 0);
  const base = {
    duration: 3.2,
    cooldown: 2.4,
    trustGain: 0.045,
    approachDistance: 1.15,
    sound: bond?.kind === 'pet'
      ? 'pet' as const
      : species === 'boi' ? 'gado' as const : 'selvagem' as const,
  };
  switch (species) {
    case 'cachorro':
      return {
        ...base,
        prompt: 'Fazer carinho',
        mode: score > 0.28 ? 'aproximar' : 'observar',
        duration: 4.2,
        trustGain: 0.06,
        approachDistance: 0.95,
      };
    case 'gato':
      return {
        ...base,
        prompt: 'Fazer carinho',
        mode: score > 0.62 ? 'esfregar'
          : score > 0.38 ? 'aproximar' : 'recuar',
        duration: 4.6,
        trustGain: 0.055,
        approachDistance: 0.72,
      };
    case 'papagaio':
      return {
        ...base,
        prompt: 'Conversar',
        mode: wounded ? 'recuar' : 'responder',
        duration: 3.8,
        trustGain: 0.05,
        approachDistance: 1.35,
      };
    case 'boi':
      return {
        ...base,
        prompt: 'Aproximar-se com calma',
        mode: score > 0.48 ? 'cheirar'
          : score > 0.25 ? 'observar' : 'recuar',
        duration: 4.4,
        trustGain: 0.04,
        approachDistance: 1.45,
      };
    case 'cabra':
      return {
        ...base,
        prompt: 'Aproximar-se com calma',
        mode: score > 0.55 ? 'cheirar'
          : score > 0.3 ? 'observar' : 'recuar',
        approachDistance: 1.2,
      };
    case 'porco':
      return {
        ...base,
        prompt: 'Aproximar-se com calma',
        mode: score > 0.5 ? 'cheirar'
          : score > 0.28 ? 'observar' : 'recuar',
        approachDistance: 1.3,
      };
    case 'macaco':
      return {
        ...base,
        prompt: 'Chamar com calma',
        mode: score > 0.42 ? 'responder'
          : score > 0.24 ? 'observar' : 'recuar',
        approachDistance: 1.6,
      };
    case 'tartaruga':
      return {
        ...base,
        prompt: 'Observar de perto',
        mode: score > 0.32 ? 'observar' : 'recolher',
        duration: 3.6,
        approachDistance: 1.1,
      };
    default:
      return null;
  }
}

export interface AnimalSupportCandidate {
  y: number;
  kind: string;
}

/** Superfícies de nível do chão que pata pode pisar na vila. */
export const ANIMAL_GROUND_SUPPORT_KINDS = new Set([
  'solo', 'praca', 'calcada', 'ponte', 'rampa', 'viga-ponte',
  'fundacao', 'piso', 'varanda', 'degrau', 'horta', 'patio',
]);

/**
 * Apoio da pata: topo real da calçada/praça/piso, por
 * continuidade da altura anterior. Balcão, telhado, caixa e
 * poço nunca entram — bicho não teleporta para superfície alta
 * só porque o candidato existe sob ele.
 */
export function chooseAnimalSupport(
  candidates: readonly AnimalSupportCandidate[],
  groundY: number,
  feetY: number | null,
  maxStep = 0.42,
): AnimalSupportCandidate {
  let best: AnimalSupportCandidate = { y: groundY, kind: 'solo' };
  for (const hit of candidates) {
    if (!ANIMAL_GROUND_SUPPORT_KINDS.has(hit.kind)) continue;
    if (feetY !== null && hit.y > feetY + maxStep) continue;
    if (hit.y > best.y) best = hit;
  }
  return best;
}

/**
 * Acompanhamento da coleira do gato no galope (v24).
 *
 * Os números do Thiago não mudam; o que faltava era a coleira
 * seguir o pescoço deformado. No modelo, a cabeça fica para
 * −Z local e o grupo do jogo vira esse eixo para +Z: quando a
 * coluna estica, o pescoço avança para +Z no grupo (o sinal
 * antigo fazia o contrário e descolava a coleira). A altura
 * segue o arco do dorso: recolhido levanta, estendido abaixa.
 * Ao parar, run/move zeram e o deslocamento volta a zero —
 * sem resíduo da última passada.
 */
export function catCollarNeckFollow(
  phase: number,
  runBlend: number,
  moveBlend: number,
): { y: number; z: number } {
  const run = Math.min(1, Math.max(0, runBlend))
    * Math.min(1, Math.max(0, moveBlend));
  if (run <= 0) return { y: 0, z: 0 };
  const extension = Math.sin(phase);
  const gathered = Math.max(0, -extension) ** 1.15;
  const stretched = Math.max(0, extension);
  return {
    // Mesma deformação do ponto do pescoço em deformVertex,
    // já convertida para o espaço do grupo (cabeça em +Z).
    z: 0.04 * run * extension,
    y: (0.032 * gathered - 0.018 * stretched
      - Math.sin(phase + 0.55) * 0.009) * run,
  };
}
