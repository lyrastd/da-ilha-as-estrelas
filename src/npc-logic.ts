/**
 * Moradores da vila (Camada 7 · v10; base viva na v32) —
 * lógica pura, sem Three.
 *
 * Cada morador é uma base humana genérica com temperamento,
 * personalidade, necessidades, memória e aprendizado próprios:
 * percebe como processo (cone de visão, suspeita/alerta que
 * acumulam, comportamento do bicho — não só a espécie), avalia
 * por prioridade e AGE conforme o estado interno: fugir para
 * dentro de casa pela porta que a construção comunicou ao
 * jogo (building-doors.ts), abrigar da chuva, buscar água no
 * poço, comida na banca, descansar, socializar, observar com
 * cautela aprendida. A consciência simulada aparece nas ações
 * e nas percepções, não em fala: estado só existe enquanto a
 * percepção o sustenta — perigo que passou expira, e quem
 * está parado abrigado volta a conversar.
 */

import {
  villageFrontDoor, villageHouseDoors, villageRoomCenter,
} from './building-doors';
import {
  VILLAGE_HOUSES, villageHouseRoomAt, type VillageRoom,
} from './world';

export type NpcActivity = 'parado' | 'pegar' | 'carregar';
export type NpcMode =
  | 'parado' | 'andando' | 'gesticulando' | 'olhando' | 'acenando';

export interface NpcWaypoint {
  id: string;
  x: number;
  z: number;
  /** O que faz ao chegar (gesto da rotina). */
  activity: NpcActivity;
  /** Para onde olha parado (rad, atan2(x,z)); null = rumo da chegada. */
  faceYaw: number | null;
}

/** Personalidade do morador (v32): traços 0..1 que mudam
 * limiares e escolhas — sociável procura gente, curioso para
 * para observar, cauteloso foge antes, diligente adia a
 * pausa e cumpre a rotina. */
export interface NpcPersonality {
  sociability: number;
  curiosity: number;
  caution: number;
  diligence: number;
}

export interface NpcDefinition {
  id: string;
  name: string;
  model: 'homem' | 'mulher';
  /** Altura alvo em metros (escala do modelo importado). */
  height: number;
  /** Velocidade de andar (m/s). */
  speed: number;
  /** 0.7 calmo … 1.3 atento: atraso de percepção inverso. */
  temperament: number;
  personality: NpcPersonality;
  /** Casa dele (índice em VILLAGE_HOUSES): portas e cômodos. */
  homeHouse: number;
  /** Paleta [camisa, calça, cabelo, pele] aplicada aos materiais. */
  palette: [number, number, number, number];
  /** Rota de dia (índices em NPC_WAYPOINTS). */
  route: number[];
  /** Porta de casa para a noite (índice em NPC_WAYPOINTS). */
  home: number;
  /** Fase inicial da rotina (segundos de adianto, dessincroniza). */
  phase: number;
}

const wp = (
  id: string, x: number, z: number,
  activity: NpcActivity = 'parado', faceYaw: number | null = null,
): NpcWaypoint => ({ id, x, z, activity, faceYaw });

/**
 * Pontos da vila (coordenadas locais da ilha): praça em (0,34),
 * bancas nas poses do delta do Thiago (v30), poço no centro e
 * caminho do porto até o píer. As portas (18–25) são derivadas
 * do registro de portas (v32). Os pontos ficam fora dos
 * colisores com folga para o corpo (r=0.36).
 */
const portaWaypoint = (houseIndex: number): NpcWaypoint => {
  const door = villageFrontDoor(houseIndex);
  // Aproximação livre além da varanda, no rumo de saída da
  // porta comunicada — gira/move a casa e o ponto acompanha.
  const reach = 1.35 * door.building.scale;
  return wp(
    `porta-${houseIndex}`,
    door.approachX + door.outX * reach,
    door.approachZ + door.outZ * reach,
    'parado', door.yawOut,
  );
};

export const NPC_WAYPOINTS: NpcWaypoint[] = [
  wp('praca-oeste', -3.9, 34, 'parado', Math.PI / 2), // 0
  wp('praca-leste', 3.9, 34, 'parado', -Math.PI / 2), // 1
  wp('praca-norte', 0, 30.2, 'parado', 0), // 2
  wp('praca-sul', 0, 37.8, 'parado', Math.PI), // 3
  wp('banca-no', -5.5, 31.1, 'pegar', Math.PI), // 4
  wp('banca-ne', 6.4, 34.65, 'pegar', 1.64), // 5
  wp('banca-so', -6.4, 34.65, 'pegar', -1.64), // 6
  wp('banca-se', 1.74, 39.91, 'pegar', 0.12), // 7
  wp('poco-oeste', -2.55, 34, 'pegar', Math.PI / 2), // 8
  wp('poco-leste', 2.55, 34, 'pegar', -Math.PI / 2), // 9
  wp('caminho-46', -0.7, 46), // 10
  wp('caminho-56', -2.3, 56), // 11
  wp('porto-placa', 1.6, 65, 'parado', Math.PI), // 12
  wp('porto-caixas', -2.4, 72.6, 'pegar', -Math.PI / 2), // 13
  wp('pier-meio', 1.1, 84, 'parado', Math.PI), // 14
  wp('pier-ponta', 0, 95.5, 'parado', 0), // 15
  wp('rua-oeste', -14, 38.5), // 16
  wp('rua-leste', 14, 38.5), // 17
  // Portas das casas 0..7, identificadas pelo registro de
  // portas da construção (v32) — não ponto fixo guardado.
  portaWaypoint(0), // 18
  portaWaypoint(1), // 19
  portaWaypoint(2), // 20
  portaWaypoint(3), // 21
  portaWaypoint(4), // 22
  portaWaypoint(5), // 23
  portaWaypoint(6), // 24
  portaWaypoint(7), // 25
];

/** Oito moradores: dois modelos importados, paletas/alturas próprias. */
export const NPC_DEFINITIONS: NpcDefinition[] = [
  {
    id: 'marta', name: 'Marta', model: 'mulher', height: 1.66,
    speed: 1.02, temperament: 1.15,
    personality: { sociability: 0.85, curiosity: 0.55, caution: 0.6, diligence: 0.7 }, homeHouse: 0,
    palette: [0xb84a3a, 0x4a3a5a, 0x2a1c12, 0xb57a52],
    route: [4, 2, 8, 1, 7, 3], home: 18, phase: 0,
  },
  {
    id: 'rui', name: 'Rui', model: 'homem', height: 1.78,
    speed: 1.12, temperament: 0.85,
    personality: { sociability: 0.45, curiosity: 0.4, caution: 0.45, diligence: 0.85 }, homeHouse: 2,
    palette: [0x3a6e8a, 0x5a4a38, 0x191410, 0x96683c],
    route: [12, 10, 3, 6, 0, 11, 13], home: 20, phase: 7,
  },
  {
    id: 'lina', name: 'Lina', model: 'mulher', height: 1.62,
    speed: 1.08, temperament: 1.3,
    personality: { sociability: 0.7, curiosity: 0.9, caution: 0.75, diligence: 0.5 }, homeHouse: 3,
    palette: [0x3f7a4e, 0x8a6a42, 0x6e4a22, 0xc9976e],
    route: [1, 5, 9, 0, 4, 2], home: 21, phase: 13,
  },
  {
    id: 'tomas', name: 'Tomás', model: 'homem', height: 1.84,
    speed: 0.95, temperament: 0.75,
    personality: { sociability: 0.35, curiosity: 0.3, caution: 0.35, diligence: 0.65 }, homeHouse: 4,
    palette: [0x8a6238, 0x3c4652, 0x3a2c1c, 0xbf875a],
    route: [14, 12, 11, 3, 17, 22], home: 22, phase: 21,
  },
  {
    id: 'bia', name: 'Bia', model: 'mulher', height: 1.7,
    speed: 1.15, temperament: 1.05,
    personality: { sociability: 0.9, curiosity: 0.65, caution: 0.5, diligence: 0.45 }, homeHouse: 5,
    palette: [0xd9a441, 0x7a3a4a, 0x120e0c, 0x7c4e2e],
    route: [7, 1, 17, 3, 10, 12, 11], home: 23, phase: 4,
  },
  {
    id: 'caio', name: 'Caio', model: 'homem', height: 1.72,
    speed: 1.18, temperament: 1.2,
    personality: { sociability: 0.6, curiosity: 0.8, caution: 0.4, diligence: 0.55 }, homeHouse: 1,
    palette: [0x5a7a3a, 0x6e5136, 0x241a10, 0xb57a52],
    route: [16, 0, 8, 2, 5, 1], home: 19, phase: 17,
  },
  {
    id: 'nara', name: 'Nara', model: 'mulher', height: 1.74,
    speed: 1.0, temperament: 0.95,
    personality: { sociability: 0.5, curiosity: 0.7, caution: 0.65, diligence: 0.75 }, homeHouse: 6,
    palette: [0x6a4a8a, 0x2e4a5a, 0x4a2c18, 0xcf9c74],
    route: [3, 10, 13, 14, 12, 11], home: 24, phase: 27,
  },
  {
    id: 'otto', name: 'Otto', model: 'homem', height: 1.76,
    speed: 0.9, temperament: 0.8,
    personality: { sociability: 0.3, curiosity: 0.35, caution: 0.55, diligence: 0.8 }, homeHouse: 7,
    palette: [0x9a4a32, 0x4e4234, 0x8a8078, 0xbf875a],
    route: [15, 14, 12, 10, 3, 6], home: 25, phase: 33,
  },
];

/** Raio do corpo do morador (colisão com jogador e obstáculos). */
export const NPC_RADIUS = 0.36;
/** Distância de conversa: perguntar o nome só de perto (v12). */
export const NPC_TALK_RANGE = 3.4;
/** Rótulo do nome conhecido lê até aqui; longe some (v12). */
export const NPC_LABEL_RANGE = 20;

/**
 * Nome conhecido (Camada 7 · v12, desenho do Thiago): cada
 * morador tem nome, mas ele NÃO aparece na tela. Só depois que
 * o jogador interage e pergunta o nome é que passa a conhecer —
 * aí o rótulo aparece. Conhecidos são ids estáveis, guardados
 * no save do jogador (viajam entre ilhas, como as descobertas).
 */
export function normalizeKnownNpcIds(saved: unknown): string[] {
  if (!Array.isArray(saved)) return [];
  const valid = new Set(NPC_DEFINITIONS.map((d) => d.id));
  const known: string[] = [];
  for (const entry of saved) {
    if (typeof entry === 'string' && valid.has(entry)
      && !known.includes(entry)) {
      known.push(entry);
    }
  }
  return known;
}

/** Nome para exibir: null enquanto o jogador não conhece. */
export function npcKnownName(
  id: string, known: readonly string[],
): string | null {
  if (!known.includes(id)) return null;
  return NPC_DEFINITIONS.find((d) => d.id === id)?.name ?? null;
}

/**
 * Perguntar o nome: devolve a lista nova de conhecidos, o nome
 * dito e se foi a primeira vez (a apresentação). Id inválido
 * não aprende nada.
 */
export function askNpcName(
  known: readonly string[], id: string,
): { known: string[]; name: string | null; firstTime: boolean } {
  const def = NPC_DEFINITIONS.find((d) => d.id === id);
  if (!def) return { known: [...known], name: null, firstTime: false };
  const firstTime = !known.includes(id);
  return {
    known: firstTime ? [...known, id] : [...known],
    name: def.name,
    firstTime,
  };
}

/**
 * Morador mirado para conversar: perto e na direção da mira
 * (horizontal). Perto demais (< 0,9 m) vale sem mirar fino,
 * como o resto da interação; o mais bem mirado/perto vence.
 */
export function findAimedNpc(
  states: readonly { x: number; z: number }[],
  player: { x: number; z: number },
  dir: { x: number; z: number },
  range: number = NPC_TALK_RANGE,
  minDot = 0.82,
  activeCount: number = states.length,
): number | null {
  const dirLen = Math.hypot(dir.x, dir.z);
  if (dirLen < 0.001) return null;
  let best: number | null = null;
  let bestScore = Infinity;
  states.forEach((state, i) => {
    if (i >= activeCount) return;
    const dx = state.x - player.x;
    const dz = state.z - player.z;
    const dist = Math.hypot(dx, dz);
    if (dist > range) return;
    const dot = dist < 0.001
      ? 1 : (dx * dir.x + dz * dir.z) / (dist * dirLen);
    if (dot <= minDot && dist >= 0.9) return;
    const score = dist - dot * 1.2;
    if (score < bestScore) { bestScore = score; best = i; }
  });
  return best;
}
/**
 * Mira precisa do rótulo de nome (v30, apontado pelo Thiago):
 * o nome só aparece com a mira de fato sobre o corpo do
 * morador — distância perpendicular do raio ao eixo dele
 * dentro da meia-largura do corpo (0,42 m, braços inclusos),
 * altura do raio naquela distância entre o pé e um pouco
 * acima da cabeça, e o mais próximo na linha da mira vence.
 * Antes era cone largo (~35°), que acendia nome de quem
 * estava só na direção geral. `marginScale` afrouxa no toque.
 */
export function findAimedNpcLabel(
  states: readonly {
    x: number; z: number; y?: number; height?: number;
  }[],
  player: { x: number; y?: number; z: number },
  dir: { x: number; y?: number; z: number },
  range: number,
  marginScale = 1,
  activeCount: number = states.length,
): number | null {
  const dirLen = Math.hypot(dir.x, dir.z);
  if (dirLen < 0.001) return null;
  const ux = dir.x / dirLen;
  const uz = dir.z / dirLen;
  const halfWidth = 0.42 * Math.max(0.5, marginScale);
  let best: number | null = null;
  let bestT = Infinity;
  states.forEach((state, i) => {
    if (i >= activeCount) return;
    const dx = state.x - player.x;
    const dz = state.z - player.z;
    const dist = Math.hypot(dx, dz);
    if (dist > range) return;
    const t = dx * ux + dz * uz;
    if (t <= 0) return;
    const perp = Math.abs(dx * uz - dz * ux);
    if (perp > halfWidth) return;
    if (player.y !== undefined && dir.y !== undefined
      && state.y !== undefined) {
      const rayY = player.y + (dir.y / dirLen) * t;
      const top = state.y + (state.height ?? 1.75) + 0.25 * marginScale;
      if (rayY < state.y - 0.15 * marginScale || rayY > top) return;
    }
    if (t < bestT) { bestT = t; best = i; }
  });
  return best;
}
/** Alcance do cone de visão do morador. */
export const NPC_SIGHT_RANGE = 18;
/** Meio-ângulo do cone (rad): ~124° de campo total. */
export const NPC_SIGHT_HALF_ANGLE = 1.08;

/**
 * Base de tarefas (v11, desenho do Thiago): plano corrente com
 * prioridade, motivo e destino — cancelar e recalcular são
 * operações do plano. Tarefas com fluxos programados adaptáveis
 * ficam para futuramente; a rotina e as reações já passam por
 * aqui, então a tarefa futura entra como um plano a mais.
 */
export type NpcPlanKind =
  | 'rotina' | 'fugir' | 'abrigo' | 'observar' | 'cumprimentar'
  | 'beber' | 'comer' | 'descansar' | 'recolher';
export interface NpcPlan {
  kind: NpcPlanKind;
  /** Maior vence (prioridades do Thiago): ataque a si 100 >
   * ataque a outro 90 > ameaça percebida 85 > clima 70/55 >
   * necessidade urgente ~48 > recolher à noite 45 > olhar
   * bicho 30 > presença de morador 20 > rotina 0.
   * Emergência interrompe o resto; necessidade interrompe a
   * rotina, nunca a fuga. */
  priority: number;
  reason: string;
  targetX: number;
  targetZ: number;
  /** Tempo de vida do plano (s); rotina não expira. */
  ttl: number;
  /** Destino dentro de uma casa (v32): rota pelas portas. */
  destHouse?: number | null;
  destRoom?: VillageRoom | null;
}
export const routinePlan = (): NpcPlan => ({
  kind: 'rotina', priority: 0, reason: 'rotina',
  targetX: 0, targetZ: 0, ttl: Infinity,
});
/** Propõe plano: só entra se vencer o corrente (ou ele expirou). */
export function setNpcPlan(state: NpcState, plan: NpcPlan): boolean {
  if (plan.priority < state.plan.priority && state.plan.ttl > 0) {
    return false;
  }
  state.plan = plan;
  return true;
}
/** Cancela o plano corrente e volta à rotina (recalcular depois). */
export function cancelNpcPlan(state: NpcState, _reason = ''): void {
  state.plan = routinePlan();
  if (state.mode === 'andando') {
    state.mode = 'parado';
    state.timer = Math.min(state.timer, 0.6);
  }
}

/** Bicho percebido pelo morador (posição/espécie/estado). */
export interface NpcPerceivedAnimal {
  x: number; z: number; species: string;
  hostile: boolean; attacking: boolean; fleeing: boolean;
  /** Comportamento percebido (v32): velocidade e rumo do bicho
   * e se está agitado/alerta — hostil calmo longe não é o
   * mesmo perigo que hostil vindo na direção do morador. */
  speed?: number;
  heading?: number;
  agitated?: boolean;
}
/** Mundo ao redor percebido neste avanço (clima e bichos). */
export interface NpcWorld {
  animals?: readonly NpcPerceivedAnimal[];
  /** Chuva local 0..1 sobre a vila. */
  rain?: number;
}

/**
 * Estado interno legível do morador (v32): o que ele está
 * fazendo por dentro, derivado de percepção + necessidades +
 * memória — é isto que manda nas ações e na conversa, não um
 * rótulo solto. Conversável: tudo menos fugindo de ameaça
 * fresca e forte.
 */
export type NpcMindState =
  | 'rotina' | 'atento' | 'conversando' | 'fugindo' | 'abrigado'
  | 'observando' | 'socializando' | 'buscando-agua'
  | 'buscando-comida' | 'descansando' | 'recolhendo' | 'em-casa';

/** Necessidades como urgência 0..1 (1 = precisa resolver). */
export interface NpcNeeds {
  fatigue: number;
  hunger: number;
  thirst: number;
  loneliness: number;
  insecurity: number;
}

/** Memória do morador: quem/o que ele já viveu muda o agir. */
export interface NpcMemory {
  /** Familiaridade com o jogador 0..1 (encontros/conversas). */
  playerFamiliarity: number;
  /** Confiança no jogador 0..1 (calma sobe, susto desce). */
  playerTrust: number;
  conversations: number;
  /** Último perigo real lembrado (espécie/lugar/força). */
  lastDangerSpecies: string | null;
  lastDangerX: number;
  lastDangerZ: number;
  lastDangerStrength: number;
  /** Exposições calmas a hostil sem ataque (dessensibiliza). */
  calmExposures: number;
  /** Lugares frequentados (contagem por id de ponto/plano). */
  places: Record<string, number>;
}

/** Aprendizado: cautela por espécie e uso do espaço. */
export interface NpcLearning {
  /** Cautela aprendida por espécie 0..1: ataque/ameaça perto
   * ensina; exposição calma repetida desensina devagar. */
  dangerCaution: Record<string, number>;
  /** Vezes que atravessou porta conhecida (espaço aprendido). */
  doorUses: number;
  /** Vezes que o abrigo em casa resolveu o perigo/chuva. */
  shelterUses: number;
}

/** Percepção corrente: foco, confiança e ameaça avaliada. */
export interface NpcPerception {
  focus: 'jogador' | 'bicho' | 'morador' | 'clima' | null;
  species: string | null;
  x: number;
  z: number;
  /** Confiança no estímulo 0..1 (processo, não telepatia). */
  confidence: number;
  /** Ameaça avaliada 0..1 pelo comportamento percebido. */
  threat: number;
  /** Segundos desde o último estímulo fresco. */
  age: number;
}

export interface NpcMind {
  state: NpcMindState;
  needs: NpcNeeds;
  /** Medo corrente 0..1: sobe com ameaça, cai em segurança. */
  fear: number;
  memory: NpcMemory;
  learning: NpcLearning;
  perception: NpcPerception;
  /** Casa onde está dentro agora (índice) e cômodo, ou null. */
  insideHouse: number | null;
  room: VillageRoom | null;
}

/** Ponto de rota espacial (porta, limiar, cômodo, destino). */
export interface NpcNavPoint {
  x: number;
  z: number;
  /** 'porta' soa ao cruzar o limiar; resto é só caminho. */
  label: 'porta' | 'caminho';
}

export interface NpcState {
  defIndex: number;
  x: number;
  z: number;
  yaw: number;
  mode: NpcMode;
  /** Tempo restante do modo atual (parado/gesto/olhar/aceno). */
  timer: number;
  /** Índice na rota (próximo destino ao andar). */
  routeIndex: number;
  /** Destino vigente (índice em NPC_WAYPOINTS). */
  target: number;
  /** Carregando na perna atual (Walk_Carry). */
  carrying: boolean;
  /** Suspeita acumulada 0..1 (percepção como processo). */
  suspicion: number;
  /** Reação em curso depois de perceber (segundos restantes). */
  noticedT: number;
  /** Espera antes de reagir de novo ao jogador. */
  greetCooldown: number;
  /** Distância acumulada para o passo soar no ciclo de andar. */
  stepAccum: number;
  /** Velocidade real do último avanço (animação/passo leem). */
  speedNow: number;
  /** Plano corrente (base de tarefas: cancelar/recalcular). */
  plan: NpcPlan;
  /** Alerta acumulado vendo perigo (percepção como processo). */
  alert: number;
  /** Espera antes de cumprimentar outro morador de novo. */
  socialCooldown: number;
  /** Conversando com o jogador (v12): parado, olhando para ele. */
  talkT: number;
  /**
   * Desvio comprometido (v31): lado escolhido para contornar a
   * colisão à frente (-1/+1, 0 = nenhum) e tempo de compromisso.
   * Sem compromisso, as tangentes dos círculos de uma parede se
   * cancelam e o morador nada contra ela no equilíbrio.
   */
  detourSide: number;
  detourT: number;
  /** Escape forçado após travar: ângulo mínimo de desvio (s). */
  escapeT: number;
  /** Tempo andando quase sem sair do lugar (recalcular). */
  stuckT: number;
  /** Base viva (v32): necessidades, memória, aprendizado. */
  mind: NpcMind;
  /** Rota espacial por portas até o destino do plano. */
  navQueue: NpcNavPoint[];
  /** Chave da rota vigente (não reconstruir a cada quadro). */
  navKey: string;
  /** Ação corporal em curso ao chegar (beber/comer/descansar). */
  actionT: number;
}

export interface NpcObstacle { x: number; z: number; radius: number }

export interface NpcEvents {
  /** Percebeu o jogador agora (presença/aceno soa aqui). */
  greeted: boolean;
  /** Reação nova ao espaço/clima/bicho (som de presença aqui). */
  reaction: NpcPlanKind | null;
  /** Passos completados neste avanço (pé no chão). */
  steps: number;
  /** Ação corporal real agora (som nasce do gesto, v32). */
  action: 'porta' | 'beber' | 'comer' | 'descansar' | null;
}

/** Mente inicial: necessidades dessincronizadas pela fase,
 * confiança neutra, nenhuma cautela aprendida ainda. */
export function createNpcMind(defIndex: number): NpcMind {
  const def = NPC_DEFINITIONS[defIndex];
  const phase = (def.phase % 17) / 17;
  return {
    state: 'rotina',
    needs: {
      fatigue: 0.18 + phase * 0.25,
      hunger: 0.22 + ((phase * 7) % 1) * 0.3,
      thirst: 0.2 + ((phase * 11) % 1) * 0.32,
      loneliness: 0.25 + def.personality.sociability * 0.2,
      insecurity: 0,
    },
    fear: 0,
    memory: {
      playerFamiliarity: 0,
      playerTrust: 0.5,
      conversations: 0,
      lastDangerSpecies: null,
      lastDangerX: 0,
      lastDangerZ: 0,
      lastDangerStrength: 0,
      calmExposures: 0,
      places: {},
    },
    learning: { dangerCaution: {}, doorUses: 0, shelterUses: 0 },
    perception: {
      focus: null, species: null, x: 0, z: 0,
      confidence: 0, threat: 0, age: Infinity,
    },
    insideHouse: null,
    room: null,
  };
}

export function createNpcState(defIndex: number): NpcState {
  const def = NPC_DEFINITIONS[defIndex];
  const start = NPC_WAYPOINTS[def.route[0]];
  return {
    defIndex,
    x: start.x, z: start.z,
    yaw: start.faceYaw ?? 0,
    mode: 'parado',
    timer: 2 + (def.phase % 5),
    routeIndex: 0,
    target: def.route[0],
    carrying: false,
    suspicion: 0,
    noticedT: 0,
    greetCooldown: 0,
    stepAccum: 0,
    speedNow: 0,
    plan: routinePlan(),
    alert: 0,
    socialCooldown: 0,
    talkT: 0,
    detourSide: 0,
    detourT: 0,
    escapeT: 0,
    stuckT: 0,
    mind: createNpcMind(defIndex),
    navQueue: [],
    navKey: '',
    actionT: 0,
  };
}

/**
 * Pode conversar agora? (v32) Só a fuga de ameaça fresca e
 * forte bloqueia: quem chegou ao abrigo, está parado em casa
 * ou viu hostil calmo longe conversa — o defeito era o plano
 * de fuga velho travar a conversa com o morador parado.
 */
export function npcCanTalk(state: NpcState): boolean {
  const mind = state.mind;
  return !(state.plan.kind === 'fugir'
    && mind.perception.threat >= 0.62
    && mind.perception.age < 2.5
    && mind.fear >= 0.45);
}

/**
 * Jogador perguntou o nome (v12; base viva v32): ele para e
 * olha para ele enquanto responde — acena na apresentação, só
 * olha nas conversas seguintes. A conversa alimenta memória
 * (familiaridade/confiança) e a necessidade social; morador
 * cauteloso/desconfiado mantém um passo de distância no olhar
 * (não acena), sociável acena mesmo já conhecendo.
 */
export function talkToNpc(
  state: NpcState,
  player: { x: number; z: number },
  firstTime: boolean,
): boolean {
  if (!npcCanTalk(state)) return false;
  const def = NPC_DEFINITIONS[state.defIndex];
  const mind = state.mind;
  mind.memory.conversations++;
  mind.memory.playerFamiliarity = Math.min(
    1, mind.memory.playerFamiliarity + (firstTime ? 0.35 : 0.12),
  );
  mind.memory.playerTrust = Math.min(
    1, mind.memory.playerTrust + 0.04
      + def.personality.sociability * 0.03,
  );
  mind.needs.loneliness = Math.max(
    0, mind.needs.loneliness - 0.45,
  );
  mind.fear = Math.max(0, mind.fear - 0.12);
  mind.state = 'conversando';
  const warm = firstTime
    || (def.personality.sociability > 0.65
      && mind.memory.playerTrust > 0.55);
  state.talkT = firstTime ? 2.4 : 1.6;
  state.mode = warm ? 'acenando' : 'olhando';
  state.timer = state.talkT;
  state.noticedT = 0;
  state.greetCooldown = Math.max(state.greetCooldown, state.talkT + 6);
  state.suspicion = Math.max(state.suspicion, 0.55);
  state.yaw = Math.atan2(player.x - state.x, player.z - state.z);
  return true;
}

/** Save enxuto do morador (posição/rotina ficam na ilha da vila). */
export interface SavedNpc {
  x: number; z: number; yaw: number;
  routeIndex: number; target: number; carrying: boolean;
  /** Mente resumida (v32): necessidades, memória e aprendizado
   * viajam no save da ilha — o morador lembra ao voltar. */
  mind?: {
    needs: NpcNeeds;
    fear: number;
    playerFamiliarity: number;
    playerTrust: number;
    conversations: number;
    lastDangerSpecies: string | null;
    lastDangerStrength: number;
    dangerCaution: Record<string, number>;
    doorUses: number;
    shelterUses: number;
  };
}

export function saveNpc(state: NpcState): SavedNpc {
  const mind = state.mind;
  return {
    x: state.x, z: state.z, yaw: state.yaw,
    routeIndex: state.routeIndex, target: state.target,
    carrying: state.carrying,
    mind: {
      needs: { ...mind.needs },
      fear: mind.fear,
      playerFamiliarity: mind.memory.playerFamiliarity,
      playerTrust: mind.memory.playerTrust,
      conversations: mind.memory.conversations,
      lastDangerSpecies: mind.memory.lastDangerSpecies,
      lastDangerStrength: mind.memory.lastDangerStrength,
      dangerCaution: { ...mind.learning.dangerCaution },
      doorUses: mind.learning.doorUses,
      shelterUses: mind.learning.shelterUses,
    },
  };
}

const clamp01 = (value: unknown, fallback: number): number =>
  Number.isFinite(value)
    ? Math.max(0, Math.min(1, value as number)) : fallback;

export function loadNpc(state: NpcState, saved: unknown): void {
  if (!saved || typeof saved !== 'object') return;
  const s = saved as Partial<SavedNpc>;
  if (Number.isFinite(s.x) && Number.isFinite(s.z)
    && Math.abs(s.x!) < 110 && Math.abs(s.z!) < 115) {
    state.x = s.x!;
    state.z = s.z!;
  }
  if (Number.isFinite(s.yaw)) state.yaw = s.yaw!;
  const def = NPC_DEFINITIONS[state.defIndex];
  if (Number.isInteger(s.routeIndex)) {
    state.routeIndex = ((s.routeIndex! % def.route.length)
      + def.route.length) % def.route.length;
  }
  if (Number.isInteger(s.target)
    && s.target! >= 0 && s.target! < NPC_WAYPOINTS.length) {
    state.target = s.target!;
  }
  state.carrying = s.carrying === true;
  // Mente guardada (v32), saneada: save antigo sem mente nasce
  // com a inicial; valor fora do trilho volta ao limite.
  if (s.mind && typeof s.mind === 'object') {
    const saved = s.mind;
    const mind = state.mind;
    if (saved.needs && typeof saved.needs === 'object') {
      mind.needs.fatigue = clamp01(saved.needs.fatigue, mind.needs.fatigue);
      mind.needs.hunger = clamp01(saved.needs.hunger, mind.needs.hunger);
      mind.needs.thirst = clamp01(saved.needs.thirst, mind.needs.thirst);
      mind.needs.loneliness = clamp01(
        saved.needs.loneliness, mind.needs.loneliness);
      mind.needs.insecurity = clamp01(
        saved.needs.insecurity, mind.needs.insecurity);
    }
    mind.fear = clamp01(saved.fear, 0);
    mind.memory.playerFamiliarity = clamp01(
      saved.playerFamiliarity, 0);
    mind.memory.playerTrust = clamp01(saved.playerTrust, 0.5);
    if (Number.isInteger(saved.conversations)
      && saved.conversations >= 0) {
      mind.memory.conversations = saved.conversations;
    }
    if (typeof saved.lastDangerSpecies === 'string'
      || saved.lastDangerSpecies === null) {
      mind.memory.lastDangerSpecies = saved.lastDangerSpecies;
    }
    mind.memory.lastDangerStrength = clamp01(
      saved.lastDangerStrength, 0);
    if (saved.dangerCaution && typeof saved.dangerCaution === 'object') {
      for (const [species, value] of Object.entries(saved.dangerCaution)) {
        if (/^[a-z-]{2,24}$/.test(species)) {
          mind.learning.dangerCaution[species] = clamp01(value, 0);
        }
      }
    }
    if (Number.isInteger(saved.doorUses) && saved.doorUses >= 0) {
      mind.learning.doorUses = saved.doorUses;
    }
    if (Number.isInteger(saved.shelterUses) && saved.shelterUses >= 0) {
      mind.learning.shelterUses = saved.shelterUses;
    }
  }
  state.plan = routinePlan();
  state.navQueue = [];
  state.navKey = '';
  state.actionT = 0;
  state.mode = 'parado';
  state.timer = 1.5;
}

function angleDelta(a: number, b: number): number {
  let d = a - b;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return d;
}

function turnToward(state: NpcState, targetYaw: number, dt: number): void {
  const delta = angleDelta(targetYaw, state.yaw);
  const maxTurn = 2.6 * dt;
  state.yaw += Math.max(-maxTurn, Math.min(maxTurn, delta));
}

/**
 * Suspeita do morador vendo o jogador: só dentro do cone (ou
 * encostando), acumulando mais rápido perto e com o jogador
 * correndo, decaindo fora de vista. Devolve a suspeita nova.
 */
export function advanceSuspicion(
  state: NpcState, dt: number,
  player: { x: number; z: number; speed: number },
): number {
  const def = NPC_DEFINITIONS[state.defIndex];
  const dx = player.x - state.x;
  const dz = player.z - state.z;
  const dist = Math.hypot(dx, dz);
  const bearing = Math.atan2(dx, dz);
  const inCone = dist <= NPC_SIGHT_RANGE
    && Math.abs(angleDelta(bearing, state.yaw)) <= NPC_SIGHT_HALF_ANGLE;
  const touching = dist < 1.25;
  if (inCone || touching) {
    const closeness = 1 - Math.min(1, dist / NPC_SIGHT_RANGE);
    const rush = Math.min(1, Math.max(0, (player.speed - 1.2) / 5));
    // Perto e correndo identifica rápido; longe e devagar demora.
    // Encostando por trás: tato chama atenção, mas devagar.
    const rate = touching && !inCone
      ? 0.55 * def.temperament
      : (0.22 + closeness * 0.85 + rush * 0.55) * def.temperament;
    state.suspicion = Math.min(1, state.suspicion + rate * dt);
  } else {
    state.suspicion = Math.max(0, state.suspicion - dt * 0.16);
  }
  return state.suspicion;
}

/**
 * Ameaça avaliada pelo comportamento percebido (v32), não só
 * pela espécie: hostil calmo longe é cautela/observação;
 * hostil vindo na direção, agitado ou atacando é perigo.
 * Cautela aprendida com a espécie e personalidade cautelosa
 * pesam — quem já foi atacado por onça lê a próxima antes.
 */
export function npcThreatScore(
  state: NpcState, animal: NpcPerceivedAnimal, dist: number,
): number {
  if (!animal.hostile && !animal.attacking) return 0;
  if (animal.attacking) return 1;
  const def = NPC_DEFINITIONS[state.defIndex];
  const learned = state.mind.learning.dangerCaution[animal.species] ?? 0;
  let score = Math.max(0.18, Math.min(0.85, 1.22 - dist / 16));
  const speed = animal.speed ?? 0;
  if (speed > 0.05 && animal.heading !== undefined && dist > 0.01) {
    const vx = Math.sin(animal.heading) * speed;
    const vz = Math.cos(animal.heading) * speed;
    const approach = (vx * (state.x - animal.x)
      + vz * (state.z - animal.z)) / dist;
    score += Math.max(0, Math.min(0.35, approach / 6));
    if (approach < -0.8) score -= 0.18;
  }
  if (animal.agitated) score += 0.15;
  if (animal.fleeing) score -= 0.25;
  score += learned * 0.1 + def.personality.caution * 0.05;
  return Math.max(0, Math.min(1, score));
}

/** Limiar de fuga: cauteloso e quem aprendeu foge antes. */
export function npcFleeThreshold(state: NpcState, species: string): number {
  const def = NPC_DEFINITIONS[state.defIndex];
  const learned = state.mind.learning.dangerCaution[species] ?? 0;
  return 0.62 - def.personality.caution * 0.14 - learned * 0.18;
}

/** Casa/cômodo onde o morador está dentro agora, ou null. */
export function npcInsideAt(
  x: number, z: number,
): { house: number; room: VillageRoom } | null {
  for (let i = 0; i < VILLAGE_HOUSES.length; i++) {
    const room = villageHouseRoomAt(VILLAGE_HOUSES[i], x, z);
    if (room) return { house: i, room };
  }
  return null;
}

const ROOM_EDGES: Array<{
  a: VillageRoom; b: VillageRoom; doorId: string;
}> = [
  { a: 'sala', b: 'cozinha', doorId: 'sala-cozinha' },
  { a: 'sala', b: 'quarto', doorId: 'sala-quarto' },
  { a: 'cozinha', b: 'banheiro', doorId: 'cozinha-banheiro' },
  { a: 'quarto', b: 'banheiro', doorId: 'quarto-banheiro' },
];

/** Pontos de travessia de uma porta interna, cômodo a cômodo. */
function innerDoorPoints(
  houseIndex: number, from: VillageRoom, to: VillageRoom,
): NpcNavPoint[] {
  // BFS curto no anel de cômodos, pelas portas comunicadas.
  const prev = new Map<VillageRoom, { room: VillageRoom; doorId: string }>();
  const queue: VillageRoom[] = [from];
  const seen = new Set<VillageRoom>([from]);
  while (queue.length > 0) {
    const room = queue.shift()!;
    if (room === to) break;
    for (const edge of ROOM_EDGES) {
      const next = edge.a === room ? edge.b
        : edge.b === room ? edge.a : null;
      if (next && !seen.has(next)) {
        seen.add(next);
        prev.set(next, { room, doorId: edge.doorId });
        queue.push(next);
      }
    }
  }
  if (from !== to && !prev.has(to)) return [];
  const doors = villageHouseDoors(VILLAGE_HOUSES[houseIndex], houseIndex);
  const points: NpcNavPoint[] = [];
  const chain: Array<{ from: VillageRoom; to: VillageRoom; doorId: string }> = [];
  let cursor = to;
  while (cursor !== from) {
    const step = prev.get(cursor)!;
    chain.unshift({ from: step.room, to: cursor, doorId: step.doorId });
    cursor = step.room;
  }
  for (const step of chain) {
    const door = doors.find((d) => d.doorId === step.doorId)!;
    const forward = door.fromRoom === step.from;
    points.push(
      forward
        ? { x: door.insideX, z: door.insideZ, label: 'caminho' }
        : { x: door.approachX, z: door.approachZ, label: 'caminho' },
      { x: door.x, z: door.z, label: 'porta' },
      forward
        ? { x: door.approachX, z: door.approachZ, label: 'caminho' }
        : { x: door.insideX, z: door.insideZ, label: 'caminho' },
    );
  }
  return points;
}

/**
 * Rota espacial por portas (v32): sair de casa passa por
 * cômodo → porta interna → sala → limiar → aproximação;
 * entrar é o inverso. Fora→fora não inventa desvio: o desvio
 * de colisão à frente (v31) cuida do contorno na rua.
 */
export function buildNpcNavQueue(
  state: NpcState,
  final: { x: number; z: number },
  destHouse: number | null,
  destRoom: VillageRoom | null,
): NpcNavPoint[] {
  const inside = npcInsideAt(state.x, state.z);
  const points: NpcNavPoint[] = [];
  const exitHouse = (houseIndex: number, room: VillageRoom): void => {
    points.push(...innerDoorPoints(houseIndex, room, 'sala'));
    const door = villageFrontDoor(houseIndex);
    const reach = 1.35 * door.building.scale;
    points.push(
      { x: door.insideX, z: door.insideZ, label: 'caminho' },
      { x: door.x, z: door.z, label: 'porta' },
      { x: door.approachX, z: door.approachZ, label: 'caminho' },
      {
        x: door.approachX + door.outX * reach,
        z: door.approachZ + door.outZ * reach,
        label: 'caminho',
      },
    );
  };
  const enterHouse = (houseIndex: number, room: VillageRoom): void => {
    const door = villageFrontDoor(houseIndex);
    const reach = 1.35 * door.building.scale;
    points.push(
      {
        x: door.approachX + door.outX * reach,
        z: door.approachZ + door.outZ * reach,
        label: 'caminho',
      },
      { x: door.approachX, z: door.approachZ, label: 'caminho' },
      { x: door.x, z: door.z, label: 'porta' },
      { x: door.insideX, z: door.insideZ, label: 'caminho' },
    );
    points.push(...innerDoorPoints(houseIndex, 'sala', room));
  };
  if (inside && destHouse !== inside.house) {
    exitHouse(inside.house, inside.room);
  }
  if (destHouse !== null && destRoom) {
    if (!inside || inside.house !== destHouse) {
      enterHouse(destHouse, destRoom);
    } else if (inside.room !== destRoom) {
      points.push(...innerDoorPoints(destHouse, inside.room, destRoom));
    }
  }
  void final;
  return points;
}

/**
 * Avança um morador: percepção, mente, plano por prioridade e
 * passo. `night` recolhe para dentro de casa pelas portas;
 * `obstacles` são os colisores da vila e `others` os corpos
 * dos outros moradores (separação e vida social).
 */
export function advanceNpc(
  state: NpcState, dt: number,
  player: { x: number; z: number; speed: number },
  obstacles: readonly NpcObstacle[],
  others: readonly {
    x: number; z: number; planKind?: NpcPlanKind;
    index?: number; speedNow?: number;
  }[],
  night: boolean,
  roll: () => number = Math.random,
  world: NpcWorld = {},
): NpcEvents {
  const def = NPC_DEFINITIONS[state.defIndex];
  const mind = state.mind;
  const events: NpcEvents = {
    greeted: false, reaction: null, steps: 0, action: null,
  };
  state.speedNow = 0;
  state.greetCooldown = Math.max(0, state.greetCooldown - dt);
  state.socialCooldown = Math.max(0, state.socialCooldown - dt);
  if (state.plan.ttl !== Infinity) state.plan.ttl -= dt;

  // --- Mente: tempo passa nas necessidades e na memória ---
  const insideNow = npcInsideAt(state.x, state.z);
  mind.insideHouse = insideNow?.house ?? null;
  mind.room = insideNow?.room ?? null;
  mind.perception.age = Math.min(999, mind.perception.age + dt);
  const resting = mind.state === 'descansando'
    || mind.state === 'em-casa'
    || (state.actionT > 0 && state.plan.kind === 'descansar');
  mind.needs.fatigue = clamp01(
    mind.needs.fatigue + dt * (resting ? -1 / 180 : 1 / 780), 0.3);
  mind.needs.hunger = clamp01(mind.needs.hunger + dt / 1050, 0.3);
  mind.needs.thirst = clamp01(mind.needs.thirst + dt / 680, 0.3);
  mind.needs.loneliness = clamp01(
    mind.needs.loneliness
      + dt * (0.55 + def.personality.sociability) / 820, 0.3);
  mind.memory.lastDangerStrength = Math.max(
    0, mind.memory.lastDangerStrength - dt * 0.01);
  const safeHere = mind.insideHouse === def.homeHouse;
  mind.fear = Math.max(
    0, mind.fear - dt * (safeHere ? 0.09 : 0.035));
  mind.needs.insecurity = mind.fear;

  // --- Percepção como processo: jogador, bichos, moradores ---
  advanceSuspicion(state, dt, player);
  const playerDist = Math.hypot(player.x - state.x, player.z - state.z);
  if (playerDist < 2.4 && player.speed > 3.4
    && mind.memory.playerFamiliarity < 0.6) {
    // Jogador chegando correndo em cima assusta quem não o
    // conhece: medo sobe, confiança cai um fio — ação depois.
    mind.fear = Math.min(1, mind.fear + dt * 0.5);
    mind.memory.playerTrust = Math.max(
      0, mind.memory.playerTrust - dt * 0.02);
  } else if (playerDist < 3.2 && player.speed < 1.4
    && state.suspicion > 0.4) {
    mind.memory.playerFamiliarity = Math.min(
      1, mind.memory.playerFamiliarity + dt * 0.008);
  }
  const sees = (x: number, z: number, range: number): number => {
    const d = Math.hypot(x - state.x, z - state.z);
    if (d > range) return -1;
    const bearing = Math.atan2(x - state.x, z - state.z);
    return d < 2.2
      || Math.abs(angleDelta(bearing, state.yaw)) <= NPC_SIGHT_HALF_ANGLE
      ? d : -1;
  };
  let danger: NpcPerceivedAnimal | null = null;
  let dangerDist = Infinity;
  let dangerThreat = 0;
  let wary: NpcPerceivedAnimal | null = null;
  let waryThreat = 0;
  let curious: NpcPerceivedAnimal | null = null;
  for (const animal of world.animals ?? []) {
    // Ataque colado se percebe pelo barulho, mesmo atrás do
    // cone: ninguém fica parado com onça atacando a 4 m.
    const rawDist = Math.hypot(animal.x - state.x, animal.z - state.z);
    const d = animal.attacking && rawDist < 7
      ? rawDist
      : sees(animal.x, animal.z, animal.hostile ? 24 : 13);
    if (d < 0) continue;
    if (animal.hostile || animal.attacking) {
      const threat = npcThreatScore(state, animal, d);
      if (threat > dangerThreat) {
        danger = animal; dangerDist = d; dangerThreat = threat;
      }
      if (threat >= 0.28 && threat > waryThreat) {
        wary = animal; waryThreat = threat;
      }
      if (threat < 0.3 && !animal.attacking) {
        // Exposição calma ensina o contrário, devagar.
        mind.memory.calmExposures += dt;
        const learned = mind.learning.dangerCaution[animal.species] ?? 0;
        if (learned > 0) {
          mind.learning.dangerCaution[animal.species] = Math.max(
            0, learned - dt * 0.004);
        }
      }
    } else if ((animal.species === 'porco' || animal.species === 'cabra')
      && !curious && d < 9) {
      curious = animal;
    }
  }
  const otherFleeing = others.some(
    (o) => o.planKind === 'fugir' && (o.speedNow ?? 1) > 0.25
      && sees(o.x, o.z, 18) >= 0,
  );
  const rain = world.rain ?? 0;
  const fleeThreshold = danger
    ? npcFleeThreshold(state, danger.species) : 0.62;
  const dangerPriority = !danger ? 0
    : danger.attacking && dangerDist < 7 ? 100
    : danger.attacking ? 90 : 85;
  if (danger && dangerThreat >= fleeThreshold) {
    const rate = (dangerPriority === 100 ? 6
      : dangerPriority === 90 ? 2.6 : 1.1)
      * (0.5 + dangerThreat) * def.temperament;
    state.alert = Math.min(1, state.alert + rate * dt);
    mind.fear = Math.min(
      1, mind.fear + dt * (0.25 + dangerThreat * 0.8));
    mind.perception = {
      focus: 'bicho', species: danger.species,
      x: danger.x, z: danger.z,
      confidence: Math.min(1, state.alert + 0.3),
      threat: dangerThreat, age: 0,
    };
    if (dangerThreat >= 0.62) {
      mind.memory.lastDangerSpecies = danger.species;
      mind.memory.lastDangerX = danger.x;
      mind.memory.lastDangerZ = danger.z;
      mind.memory.lastDangerStrength = dangerThreat;
      const learned = mind.learning.dangerCaution[danger.species] ?? 0;
      mind.learning.dangerCaution[danger.species] = Math.min(
        1, learned + dt * (danger.attacking ? 0.22 : 0.07));
    }
  } else if (otherFleeing) {
    state.alert = Math.min(1, state.alert + 0.7 * dt);
    mind.fear = Math.min(1, mind.fear + dt * 0.3);
    mind.perception = {
      focus: 'morador', species: null,
      x: state.x, z: state.z, confidence: 0.6,
      threat: 0.55, age: 0,
    };
  } else {
    state.alert = Math.max(0, state.alert - dt * 0.14);
    if (wary) {
      mind.perception = {
        focus: 'bicho', species: wary.species,
        x: wary.x, z: wary.z, confidence: 0.65,
        threat: waryThreat, age: 0,
      };
    } else if (mind.perception.focus === 'bicho'
      && mind.perception.age < 7 && mind.perception.threat >= 0.5) {
      // Memória fresca de perigo não é apagada por clima ou
      // jogador: ela sustenta a fuga até o lugar seguro.
    } else if (rain > 0.35) {
      mind.perception = {
        focus: 'clima', species: null, x: state.x, z: state.z,
        confidence: rain, threat: rain > 0.7 ? 0.5 : 0.32, age: 0,
      };
    } else if (state.suspicion > 0.4) {
      mind.perception = {
        focus: 'jogador', species: null,
        x: player.x, z: player.z,
        confidence: state.suspicion, threat: 0, age: 0,
      };
    } else if (mind.perception.age > 3) {
      mind.perception.threat = Math.max(
        0, mind.perception.threat - dt * 0.2);
      if (mind.perception.threat <= 0.01) {
        mind.perception.focus = null;
        mind.perception.species = null;
      }
    }
  }
  mind.needs.insecurity = mind.fear;

  const homeDoor = villageFrontDoor(def.homeHouse);
  const propose = (plan: NpcPlan): boolean => {
    const was = state.plan.kind;
    const wasReason = state.plan.reason;
    if (!setNpcPlan(state, plan)) return false;
    if (was !== plan.kind || wasReason !== plan.reason) {
      state.navKey = '';
      state.navQueue = [];
      state.actionT = 0;
      if (plan.kind !== 'rotina') events.reaction = plan.kind;
    }
    return true;
  };

  // --- Emergência: fugir para dentro de casa, pelas portas ---
  const mustFlee = (danger !== null
      && dangerThreat >= fleeThreshold
      && (state.alert >= 0.5 || dangerThreat >= 0.85))
    || (otherFleeing && state.alert >= 0.72 && !danger);
  if (mustFlee) {
    state.talkT = 0;
    // Casa é refúgio se a porta está mais longe do perigo do
    // que ele está agora: correr para dentro ganha parede
    // entre ele e o bicho. Margem grande demais mandava
    // fugir para o mato com a porta do lado (v32).
    const homeAway = !danger
      || Math.hypot(homeDoor.x - danger.x, homeDoor.z - danger.z)
        > dangerDist + 0.5;
    const alreadyHome = mind.insideHouse === def.homeHouse;
    const room: VillageRoom = dangerPriority >= 90 ? 'quarto' : 'sala';
    const homePoint = villageRoomCenter(def.homeHouse, room);
    const awayX = danger ? state.x + (state.x - danger.x) * 2 : homePoint.x;
    const awayZ = danger ? state.z + (state.z - danger.z) * 2 : homePoint.z;
    const plan: NpcPlan = {
      kind: 'fugir',
      priority: danger ? dangerPriority : 88,
      reason: !danger ? 'morador-fugindo'
        : dangerPriority === 100 ? `ataque-a-si:${danger.species}`
        : dangerPriority === 90 ? `ataque-a-outro:${danger.species}`
        : `ameaca:${danger.species}`,
      targetX: homeAway || alreadyHome ? homePoint.x : awayX,
      targetZ: homeAway || alreadyHome ? homePoint.z : awayZ,
      ttl: 6,
      destHouse: homeAway || alreadyHome ? def.homeHouse : null,
      destRoom: homeAway || alreadyHome ? room : null,
    };
    if (state.plan.kind === 'fugir') {
      // Atualiza destino/tempo sem reiniciar a rota a cada quadro.
      const changed = Math.hypot(
        state.plan.targetX - plan.targetX,
        state.plan.targetZ - plan.targetZ) > 2.5
        || state.plan.destHouse !== plan.destHouse;
      state.plan = plan;
      if (changed) { state.navKey = ''; state.navQueue = []; }
    } else {
      propose(plan);
    }
    if (!(alreadyHome && state.mode !== 'andando')) {
      state.mode = 'andando';
    }
    mind.state = alreadyHome && state.mode !== 'andando'
      ? 'abrigado' : 'fugindo';
  } else if (state.plan.kind === 'fugir') {
    // Virar as costas não apaga o perigo da memória: enquanto
    // a percepção lembrada é fresca e forte e ele ainda não
    // chegou a um lugar seguro, a fuga continua até o abrigo
    // — não para no meio do caminho nem volta para o bicho.
    const remembered = mind.perception.focus === 'bicho'
      && mind.perception.age < 7 && mind.perception.threat >= 0.5;
    const safeHome = mind.insideHouse === def.homeHouse;
    if (remembered && !safeHome) {
      state.plan.ttl = Math.max(state.plan.ttl, 2.5);
      if (state.mode !== 'andando' && state.actionT <= 0) {
        state.mode = 'andando';
      }
      mind.state = 'fugindo';
    } else {
      // Perigo passou ou virou cautela: o plano expira rápido
      // — parado abrigado não fica "fugindo" para sempre,
      // recusando conversa sem perigo real (v32).
      state.plan.ttl = Math.min(state.plan.ttl, 1.2 + mind.fear * 3);
      mind.state = safeHome ? 'abrigado' : 'atento';
      if (dangerThreat < 0.3 && mind.fear < 0.32) {
        cancelNpcPlan(state, 'perigo-passou');
        state.navKey = '';
        state.navQueue = [];
      }
    }
  }

  // --- Chuva: abrigo dentro de casa, não só na porta ---
  if (!mustFlee && rain > 0.35 && state.plan.kind !== 'fugir') {
    const sala = villageRoomCenter(def.homeHouse, 'sala');
    const plan: NpcPlan = {
      kind: 'abrigo', priority: rain > 0.7 ? 70 : 55,
      reason: rain > 0.7 ? 'tempestade' : 'chuva',
      targetX: sala.x, targetZ: sala.z, ttl: 4,
      destHouse: def.homeHouse, destRoom: 'sala',
    };
    if (state.plan.kind === 'abrigo') {
      state.plan.ttl = 4;
    } else if (propose(plan)) {
      state.mode = 'andando';
    }
    mind.state = mind.insideHouse === def.homeHouse
      && state.mode !== 'andando' ? 'abrigado' : 'recolhendo';
  } else if (state.plan.kind === 'abrigo' && rain <= 0.35) {
    cancelNpcPlan(state, 'chuva-passou');
    state.navKey = '';
    state.navQueue = [];
  }

  // --- Conversa: só ameaça fresca e forte interrompe ---
  if (state.talkT > 0) {
    if (npcCanTalk(state) && !mustFlee) {
      state.talkT = Math.max(0, state.talkT - dt);
      mind.state = 'conversando';
      turnToward(
        state, Math.atan2(player.x - state.x, player.z - state.z), dt);
      if (state.talkT <= 0) {
        state.mode = 'parado';
        state.timer = 0.8 + roll() * 1.6;
        mind.state = 'rotina';
      }
      return events;
    }
    state.talkT = 0;
  }

  // --- Percebeu o jogador: reação conforme confiança/tração ---
  if (state.suspicion >= 1 && state.noticedT <= 0
    && state.greetCooldown <= 0 && !mustFlee
    && state.plan.priority < 55) {
    const warm = def.personality.sociability > 0.55
      || mind.memory.playerTrust > 0.62;
    state.noticedT = playerDist > 2.4 ? 1.9 : 1.3;
    state.mode = warm && playerDist > 2.4 ? 'acenando' : 'olhando';
    state.timer = state.noticedT;
    state.greetCooldown = 20;
    state.suspicion = 0.55;
    mind.memory.playerFamiliarity = Math.min(
      1, mind.memory.playerFamiliarity + 0.05);
    mind.needs.loneliness = Math.max(
      0, mind.needs.loneliness - (warm ? 0.18 : 0.06));
    mind.state = warm ? 'socializando' : 'atento';
    events.greeted = true;
  }
  if (state.noticedT > 0 && state.plan.priority < 55 && !mustFlee) {
    state.noticedT -= dt;
    turnToward(
      state, Math.atan2(player.x - state.x, player.z - state.z), dt);
    if (state.noticedT <= 0) {
      state.mode = 'parado';
      state.timer = 0.8 + roll() * 1.6;
      mind.state = 'rotina';
    }
    return events;
  }

  // --- Necessidades e noite: planos que viram ação visível ---
  const diligencePad = def.personality.diligence * 0.05;
  const needPlan = (): NpcPlan | null => {
    if (mustFlee || state.plan.priority >= 55) return null;
    const insideHome = mind.insideHouse === def.homeHouse;
    const kitchen = villageRoomCenter(def.homeHouse, 'cozinha');
    if (mind.needs.thirst > 0.74 + diligencePad * 0.4) {
      if (insideHome || night) {
        return {
          kind: 'beber', priority: 48, reason: 'sede-cozinha',
          targetX: kitchen.x, targetZ: kitchen.z, ttl: 45,
          destHouse: def.homeHouse, destRoom: 'cozinha',
        };
      }
      const well = NPC_WAYPOINTS[
        Math.hypot(NPC_WAYPOINTS[8].x - state.x, NPC_WAYPOINTS[8].z - state.z)
          < Math.hypot(NPC_WAYPOINTS[9].x - state.x,
            NPC_WAYPOINTS[9].z - state.z) ? 8 : 9];
      return {
        kind: 'beber', priority: 48, reason: 'sede-poco',
        targetX: well.x, targetZ: well.z, ttl: 45,
        destHouse: null, destRoom: null,
      };
    }
    if (mind.needs.hunger > 0.76 + diligencePad) {
      if (insideHome || night) {
        return {
          kind: 'comer', priority: 46, reason: 'fome-cozinha',
          targetX: kitchen.x, targetZ: kitchen.z, ttl: 45,
          destHouse: def.homeHouse, destRoom: 'cozinha',
        };
      }
      let best = NPC_WAYPOINTS[4];
      for (const index of [5, 6, 7]) {
        const wp = NPC_WAYPOINTS[index];
        if (Math.hypot(wp.x - state.x, wp.z - state.z)
          < Math.hypot(best.x - state.x, best.z - state.z)) best = wp;
      }
      return {
        kind: 'comer', priority: 46, reason: 'fome-banca',
        targetX: best.x, targetZ: best.z, ttl: 45,
        destHouse: null, destRoom: null,
      };
    }
    if (mind.needs.fatigue > 0.8 + diligencePad && !night) {
      const homeDist = Math.hypot(
        homeDoor.x - state.x, homeDoor.z - state.z);
      if (insideHome || homeDist < 38) {
        const sala = villageRoomCenter(def.homeHouse, 'sala');
        return {
          kind: 'descansar', priority: 42, reason: 'cansaco-casa',
          targetX: sala.x, targetZ: sala.z, ttl: 60,
          destHouse: def.homeHouse, destRoom: 'sala',
        };
      }
      const praca = NPC_WAYPOINTS[2];
      return {
        kind: 'descansar', priority: 42, reason: 'cansaco-praca',
        targetX: praca.x, targetZ: praca.z, ttl: 45,
        destHouse: null, destRoom: null,
      };
    }
    if (!night && mind.needs.loneliness
      > 0.82 - def.personality.sociability * 0.16
      && state.socialCooldown <= 0) {
      let near: { x: number; z: number } | null = null;
      let nearDist = Infinity;
      for (const other of others) {
        const d = Math.hypot(other.x - state.x, other.z - state.z);
        if (d < nearDist) { nearDist = d; near = other; }
      }
      if (near && nearDist < 26) {
        return {
          kind: 'cumprimentar', priority: 34, reason: 'socializar',
          targetX: near.x, targetZ: near.z, ttl: 25,
          destHouse: null, destRoom: null,
        };
      }
    }
    return null;
  };
  if (night && state.plan.kind !== 'fugir' && state.plan.kind !== 'abrigo') {
    const need = needPlan();
    if (need && (need.kind === 'beber' || need.kind === 'comer')) {
      if (state.plan.kind !== need.kind && propose(need)) {
        state.mode = 'andando';
      }
    } else if (state.plan.kind !== 'recolher') {
      const quarto = villageRoomCenter(def.homeHouse, 'quarto');
      if (propose({
        kind: 'recolher', priority: 45, reason: 'noite',
        targetX: quarto.x, targetZ: quarto.z, ttl: 90,
        destHouse: def.homeHouse, destRoom: 'quarto',
      })) {
        state.mode = 'andando';
      }
    }
    mind.state = mind.insideHouse === def.homeHouse
      && state.mode !== 'andando'
      ? (state.plan.kind === 'beber' ? 'buscando-agua'
        : state.plan.kind === 'comer' ? 'buscando-comida' : 'em-casa')
      : 'recolhendo';
  } else if (!night && state.plan.kind === 'recolher') {
    cancelNpcPlan(state, 'amanheceu');
    state.navKey = '';
    state.navQueue = [];
    mind.state = 'rotina';
  } else if (!night && state.plan.priority < 55) {
    const need = needPlan();
    if (need && state.plan.kind !== need.kind && propose(need)) {
      state.mode = 'andando';
    }
  }
  if (state.plan.kind === 'beber') mind.state = 'buscando-agua';
  else if (state.plan.kind === 'comer') mind.state = 'buscando-comida';
  else if (state.plan.kind === 'descansar') mind.state = 'descansando';
  else if (state.plan.kind === 'cumprimentar'
    && state.plan.reason === 'socializar') mind.state = 'socializando';

  // Observar bicho manso / hostil calmo com cautela aprendida.
  if (!mustFlee && state.plan.kind === 'rotina'
    && state.mode !== 'andando') {
    const watch = curious
      ?? (wary && def.personality.curiosity > 0.45 ? wary : null);
    if (watch && propose({
      kind: 'observar', priority: 30,
      reason: `bicho:${watch.species}`,
      targetX: watch.x, targetZ: watch.z, ttl: 2.4,
      destHouse: null, destRoom: null,
    })) {
      state.mode = 'olhando';
      state.timer = 2.4;
      mind.state = wary ? 'atento' : 'observando';
    }
  }
  if (state.plan.kind !== 'rotina' && state.plan.ttl <= 0
    && state.plan.kind !== 'recolher') {
    cancelNpcPlan(state, 'expirou');
    state.navKey = '';
    state.navQueue = [];
    if (mind.state !== 'abrigado') mind.state = 'rotina';
  }
  if (state.plan.kind === 'observar'
    || (state.plan.kind === 'cumprimentar'
      && state.plan.reason === 'morador-perto')) {
    turnToward(state,
      Math.atan2(state.plan.targetX - state.x,
        state.plan.targetZ - state.z), dt);
    if (state.plan.ttl <= 0) {
      cancelNpcPlan(state, 'olhou');
      state.mode = 'parado';
      state.timer = 0.8 + roll() * 1.6;
    }
    return events;
  }
  // Cumprimenta morador próximo de frente, de vez em quando.
  if (state.plan.kind === 'rotina' && state.mode !== 'andando'
    && state.socialCooldown <= 0 && !night) {
    const near = others.find((o) => sees(o.x, o.z, 3.2) >= 0);
    if (near && propose({
      kind: 'cumprimentar', priority: 20, reason: 'morador-perto',
      targetX: near.x, targetZ: near.z, ttl: 1.4,
      destHouse: null, destRoom: null,
    })) {
      state.socialCooldown = 25 + roll() * 20;
      state.mode = 'acenando';
      state.timer = 1.4;
      mind.state = 'socializando';
      mind.needs.loneliness = Math.max(
        0, mind.needs.loneliness - 0.25);
      turnToward(state, Math.atan2(near.x - state.x, near.z - state.z), dt);
      return events;
    }
  }

  // --- Destino vigente do plano/rotina ---
  const planKind = state.plan.kind;
  const hasPlanTarget = planKind !== 'rotina';
  const finalTarget = hasPlanTarget
    ? {
      x: state.plan.targetX, z: state.plan.targetZ,
      activity: 'parado' as NpcActivity, faceYaw: null,
    }
    : NPC_WAYPOINTS[state.target];
  const destHouse = hasPlanTarget
    ? (state.plan.destHouse ?? null) : null;
  const destRoom = hasPlanTarget
    ? (state.plan.destRoom ?? null) : null;

  if (state.mode !== 'andando') {
    if (state.actionT > 0) {
      state.actionT = Math.max(0, state.actionT - dt);
      if (state.plan.kind === 'descansar'
        || state.plan.kind === 'recolher') {
        mind.needs.fatigue = clamp01(
          mind.needs.fatigue - dt / 160, 0.2);
      }
    }
    state.timer -= dt;
    if (finalTarget.faceYaw !== null
      && Math.hypot(finalTarget.x - state.x,
        finalTarget.z - state.z) < 0.6) {
      turnToward(state, finalTarget.faceYaw, dt);
    }
    if (state.timer > 0) return events;
    // Ação/plano cumprido: cancela e recalcula (rotina volta).
    if (hasPlanTarget && state.actionT <= 0) {
      if (state.plan.kind === 'fugir' && mustFlee) {
        state.timer = 1;
        return events;
      }
      if (state.plan.kind === 'abrigo' && rain > 0.35) {
        state.timer = 2;
        return events;
      }
      if (state.plan.kind === 'recolher' && night) {
        // Em casa à noite: dorme em ciclos, sem sair.
        state.mode = 'parado';
        state.timer = 12 + roll() * 16;
        state.actionT = state.timer;
        mind.state = 'em-casa';
        return events;
      }
      cancelNpcPlan(state, 'cumprido');
      state.navKey = '';
      state.navQueue = [];
      mind.state = 'rotina';
      if (night) return events;
    }
    if (!night && state.plan.kind === 'rotina') {
      state.routeIndex = (state.routeIndex + 1) % def.route.length;
      state.target = def.route[state.routeIndex];
    }
    state.mode = 'andando';
    state.detourSide = 0;
    state.detourT = 0;
    state.escapeT = 0;
    state.stuckT = 0;
    state.navKey = '';
    state.navQueue = [];
  }

  // Rota espacial pelas portas até o destino vigente.
  const navKey = `${state.plan.kind}:${state.plan.reason}:`
    + `${finalTarget.x.toFixed(1)},${finalTarget.z.toFixed(1)}:`
    + `${destHouse ?? '-'}:${destRoom ?? '-'}:`
    + `${night ? 'noite' : 'dia'}`;
  if (state.navKey !== navKey) {
    state.navKey = navKey;
    state.navQueue = buildNpcNavQueue(
      state, finalTarget, destHouse, destRoom);
  }
  const target = state.navQueue[0] ?? finalTarget;
  const isFinal = state.navQueue.length === 0;

  // Andando: rumo ao ponto da rota com desvio de obstáculos.
  const dx = target.x - state.x;
  const dz = target.z - state.z;
  const dist = Math.hypot(dx, dz);
  if (dist < 0.42) {
    state.x = target.x;
    state.z = target.z;
    state.detourSide = 0;
    state.detourT = 0;
    state.escapeT = 0;
    state.stuckT = 0;
    if (!isFinal) {
      const crossed = state.navQueue.shift()!;
      if (crossed.label === 'porta') {
        mind.learning.doorUses++;
        events.action = 'porta';
      }
      return events;
    }
    // Chegada ao destino: a ação corporal acontece aqui.
    const placeKey = hasPlanTarget
      ? `${state.plan.kind}:${state.plan.reason}`
      : NPC_WAYPOINTS[state.target].id;
    mind.memory.places[placeKey] = (mind.memory.places[placeKey] ?? 0) + 1;
    if (state.plan.kind === 'beber') {
      state.mode = 'gesticulando';
      state.actionT = 2.2;
      state.timer = 2.2;
      mind.needs.thirst = Math.max(0, mind.needs.thirst - 0.78);
      events.action = 'beber';
    } else if (state.plan.kind === 'comer') {
      state.mode = 'gesticulando';
      state.actionT = 2.6;
      state.timer = 2.6;
      mind.needs.hunger = Math.max(0, mind.needs.hunger - 0.72);
      state.carrying = roll() < 0.4;
      events.action = 'comer';
    } else if (state.plan.kind === 'descansar') {
      state.mode = 'parado';
      state.actionT = 7;
      state.timer = 7;
      events.action = 'descansar';
    } else if (state.plan.kind === 'recolher') {
      state.mode = 'parado';
      state.actionT = 14 + roll() * 16;
      state.timer = state.actionT;
      mind.state = 'em-casa';
      events.action = 'descansar';
    } else if (state.plan.kind === 'abrigo'
      || state.plan.kind === 'fugir') {
      state.mode = 'olhando';
      state.actionT = state.plan.kind === 'fugir' ? 2.5 : 5;
      state.timer = state.actionT;
      if (mind.insideHouse === def.homeHouse) {
        mind.learning.shelterUses++;
        mind.state = 'abrigado';
      }
      if (mind.perception.focus === 'bicho') {
        turnToward(state, Math.atan2(
          mind.perception.x - state.x,
          mind.perception.z - state.z), 1);
      }
    } else if (state.plan.kind === 'cumprimentar') {
      state.mode = 'acenando';
      state.actionT = 1.6;
      state.timer = 1.6;
      state.socialCooldown = 30 + roll() * 25;
      mind.needs.loneliness = Math.max(
        0, mind.needs.loneliness - 0.55);
    } else if (finalTarget.activity === 'pegar' && !night) {
      state.mode = 'gesticulando';
      state.timer = 1.25;
      state.carrying = roll() < 0.45;
      // Pegar na banca/poço também mata fome/sede um pouco:
      // a rotina alimenta as necessidades sem plano próprio.
      if (placeKey.startsWith('banca')) {
        mind.needs.hunger = Math.max(0, mind.needs.hunger - 0.22);
      }
      if (placeKey.startsWith('poco')) {
        mind.needs.thirst = Math.max(0, mind.needs.thirst - 0.3);
      }
    } else {
      state.mode = 'parado';
      state.timer = night ? 14 + roll() * 18 : 3.5 + roll() * 6;
      if (roll() < 0.5) state.carrying = false;
    }
    return events;
  }
  const dirX = dx / dist;
  const dirZ = dz / dist;
  const speed = def.speed * (night ? 0.9 : 1)
    * (state.plan.kind === 'fugir' ? 1.75
      : state.plan.kind === 'abrigo' ? 1.3
      : state.plan.kind === 'recolher' ? 1.05
      : state.plan.kind === 'beber' || state.plan.kind === 'comer'
        ? 1.12 : 1)
    * (1 - mind.needs.fatigue * 0.12)
    * Math.min(1, 0.35 + dist / 1.6);
  // Desvio com sonda à frente e lado comprometido (v31,
  // apontado pelo Thiago: NPC andando contra parede). Antes,
  // repulsão radial + tangente por círculo se cancelavam numa
  // parede de colisores alinhados e o morador nadava contra
  // ela. Agora ele SONDA o rumo desejado: se uma colisão está
  // bem em frente dentro do alcance da sonda, escolhe o lado
  // de contorno uma vez (o de melhor saída) e se compromete
  // com ele até o rumo ao destino liberar — recalculando a
  // direção a cada passo dentro do lado escolhido. Travou
  // mesmo assim (canto côncavo, destino cercado), o lado vira
  // e o escape força ângulo aberto por um instante.
  // Hostil calmo percebido vira distância de respeito (v32):
  // contorna o bicho em vez de passar colado ou fugir à toa.
  const moveObstacles: NpcObstacle[] = wary && !mustFlee
    && mind.insideHouse === null
    ? [...obstacles, { x: wary.x, z: wary.z, radius: 1.7 }]
    : [...obstacles];
  state.detourT = Math.max(0, state.detourT - dt);
  state.escapeT = Math.max(0, state.escapeT - dt);
  const margin = dist < 1.4 ? 0.03 : 0.12;
  const lookahead = Math.min(dist, 1.7 + speed * 0.85);
  const probeHit = (px: number, pz: number): number => {
    let hit = Infinity;
    const test = (ox: number, oz: number, radius: number): void => {
      const relX = ox - state.x;
      const relZ = oz - state.z;
      const expanded = radius + NPC_RADIUS + margin;
      const t = relX * px + relZ * pz;
      // Colisor atrás ou ao lado não é batida na frente:
      // contá-lo fazia todo rumo "bater" ao raspar a esquina
      // e o menor desvio vencia para dentro da parede (v32).
      // Quem cuida do encostado é a separação fina.
      if (t <= 0 || t > lookahead + expanded) return;
      const perp2 = relX * relX + relZ * relZ - t * t;
      if (perp2 >= expanded * expanded) return;
      const entry = Math.max(
        0, t - Math.sqrt(expanded * expanded - perp2),
      );
      if (entry < hit) hit = entry;
    };
    for (const obstacle of moveObstacles) {
      test(obstacle.x, obstacle.z, obstacle.radius);
    }
    for (const other of others) test(other.x, other.z, NPC_RADIUS);
    test(player.x, player.z, 0.36);
    return hit;
  };
  const rotate = (angle: number): { x: number; z: number } => {
    const cos = Math.cos(angle);
    const sin = Math.sin(angle);
    return {
      x: dirX * cos + dirZ * sin,
      z: dirZ * cos - dirX * sin,
    };
  };
  interface DetourCandidate {
    x: number; z: number; angle: number; hit: number; score: number;
  }
  const bestOnSide = (side: number): DetourCandidate => {
    let best: DetourCandidate | null = null;
    for (const deg of [18, 32, 46, 60, 75, 90, 108, 128]) {
      if (state.escapeT > 0 && deg < 60) continue;
      const angle = side * deg * Math.PI / 180;
      const dir = rotate(angle);
      const hit = probeHit(dir.x, dir.z);
      const score = -Math.abs(angle) * 1.4
        + (hit === Infinity ? 0 : hit * 0.55 - 5);
      if (!best || score > best.score) {
        best = { x: dir.x, z: dir.z, angle, hit, score };
      }
    }
    return best!;
  };
  let vx = dirX;
  let vz = dirZ;
  const desiredHit = probeHit(dirX, dirZ);
  if (desiredHit !== Infinity || state.escapeT > 0) {
    // Lado comprometido até o rumo liberar de verdade:
    // reescolher no meio da parede fazia o morador ir e
    // voltar ao longo dela sem nunca contornar (v32).
    if (state.detourSide === 0) {
      const left = bestOnSide(-1);
      const right = bestOnSide(1);
      const tie = Math.abs(left.score - right.score) < 0.05;
      state.detourSide = tie
        ? (state.defIndex % 2 === 0 ? 1 : -1)
        : (right.score > left.score ? 1 : -1);
    }
    // Sem virar para o lado "livre" na esquina: ao chegar na
    // ponta da parede, o outro lado parece livre (paralelo a
    // ela) e virar desfazia o contorno inteiro, indo e
    // voltando ao longo da parede. Beco de verdade quem
    // resolve é o escape por travamento, abaixo.
    const candidate = bestOnSide(state.detourSide);
    vx = candidate.x;
    vz = candidate.z;
    state.detourT = Math.max(state.detourT, 3);
  } else if (state.detourT <= 0) {
    state.detourSide = 0;
  }
  const separate = (ox: number, oz: number, radius: number): void => {
    const relX = state.x - ox;
    const relZ = state.z - oz;
    const od = Math.hypot(relX, relZ);
    const clear = radius + NPC_RADIUS + 0.08;
    if (od > 0.001 && od < clear) {
      const push = (clear - od) / clear * 0.45;
      vx += (relX / od) * push;
      vz += (relZ / od) * push;
    }
  };
  for (const obstacle of moveObstacles) {
    separate(obstacle.x, obstacle.z, obstacle.radius);
  }
  for (const other of others) separate(other.x, other.z, NPC_RADIUS);
  separate(player.x, player.z, 0.36);
  const vlen = Math.hypot(vx, vz) || 1;
  const beforeX = state.x;
  const beforeZ = state.z;
  const stepX = (vx / vlen) * speed * dt;
  const stepZ = (vz / vlen) * speed * dt;
  state.x += stepX;
  state.z += stepZ;
  for (const obstacle of obstacles) {
    const ox = state.x - obstacle.x;
    const oz = state.z - obstacle.z;
    const od = Math.hypot(ox, oz);
    const min = obstacle.radius + NPC_RADIUS;
    if (od > 0.001 && od < min) {
      state.x = obstacle.x + (ox / od) * min;
      state.z = obstacle.z + (oz / od) * min;
    }
  }
  const moved = Math.hypot(state.x - beforeX, state.z - beforeZ);
  if (dist > 0.9 && moved < speed * dt * 0.3) {
    state.stuckT += dt;
    if (state.stuckT > 0.55) {
      state.detourSide = state.detourSide !== 0
        ? -state.detourSide
        : (state.defIndex % 2 === 0 ? 1 : -1);
      state.detourT = 3;
      state.escapeT = 1.1;
      state.stuckT = 0;
    }
  } else {
    state.stuckT = Math.max(0, state.stuckT - dt * 2);
  }
  state.speedNow = speed;
  turnToward(state, Math.atan2(vx, vz), dt);
  state.stepAccum += Math.hypot(stepX, stepZ);
  while (state.stepAccum >= 0.72) {
    state.stepAccum -= 0.72;
    events.steps++;
  }
  return events;
}
