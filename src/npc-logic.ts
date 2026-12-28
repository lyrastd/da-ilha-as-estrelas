/**
 * Moradores da vila (Camada 7 · v10) — lógica pura, sem Three.
 *
 * Rotina simples e legível: cada morador tem uma rota de pontos
 * coerentes da vila (praça, bancas, poço, caminho do porto, píer,
 * porta de casa), anda entre eles, para, gesticula (pegar algo na
 * banca/caixa), às vezes carrega na perna seguinte e, à noite,
 * recolhe para a porta de casa. Percepção como processo, igual à
 * dos bichos: cone de visão → suspeita acumulando por proximidade
 * e velocidade do jogador → olhar/reagir depois de um atraso pelo
 * temperamento. Atrás do cone não percebe (só encostar chama
 * atenção, devagar); sem telepatia.
 */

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
 * bancas nas poses do delta do Thiago (v30), poço no centro,
 * caminho do porto em x=-1,5 até o píer (z 62–99) e portas
 * das casas movidas (2/4/5) nas poses novas. Os pontos
 * ficam fora dos colisores (poço r=1.25, banca r=1.45) com folga
 * para o corpo (r=0.36).
 */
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
  // Portas (fora da casa, sobre o caminho): casas 0..7 de VILLAGE_HOUSES.
  wp('porta-0', -13.6, 25.4, 'parado', 0.55), // 18
  wp('porta-1', -19.2, 35.4, 'parado', 1.25), // 19
  wp('porta-2', -10.64, 50.54, 'parado', 2.3911), // 20
  wp('porta-3', 13.6, 23.4, 'parado', -0.55), // 21
  wp('porta-4', 23.15, 38.67, 'parado', -1.3963), // 22
  wp('porta-5', 11.18, 55.42, 'parado', -2.426), // 23
  wp('porta-6', -6.4, 15.4, 'parado', 0.12), // 24
  wp('porta-7', 7.4, 14.4, 'parado', -0.14), // 25
];

/** Oito moradores: dois modelos importados, paletas/alturas próprias. */
export const NPC_DEFINITIONS: NpcDefinition[] = [
  {
    id: 'marta', name: 'Marta', model: 'mulher', height: 1.66,
    speed: 1.02, temperament: 1.15,
    palette: [0xb84a3a, 0x4a3a5a, 0x2a1c12, 0xb57a52],
    route: [4, 2, 8, 1, 7, 3], home: 18, phase: 0,
  },
  {
    id: 'rui', name: 'Rui', model: 'homem', height: 1.78,
    speed: 1.12, temperament: 0.85,
    palette: [0x3a6e8a, 0x5a4a38, 0x191410, 0x96683c],
    route: [12, 10, 3, 6, 0, 11, 13], home: 20, phase: 7,
  },
  {
    id: 'lina', name: 'Lina', model: 'mulher', height: 1.62,
    speed: 1.08, temperament: 1.3,
    palette: [0x3f7a4e, 0x8a6a42, 0x6e4a22, 0xc9976e],
    route: [1, 5, 9, 0, 4, 2], home: 21, phase: 13,
  },
  {
    id: 'tomas', name: 'Tomás', model: 'homem', height: 1.84,
    speed: 0.95, temperament: 0.75,
    palette: [0x8a6238, 0x3c4652, 0x3a2c1c, 0xbf875a],
    route: [14, 12, 11, 3, 17, 22], home: 22, phase: 21,
  },
  {
    id: 'bia', name: 'Bia', model: 'mulher', height: 1.7,
    speed: 1.15, temperament: 1.05,
    palette: [0xd9a441, 0x7a3a4a, 0x120e0c, 0x7c4e2e],
    route: [7, 1, 17, 3, 10, 12, 11], home: 23, phase: 4,
  },
  {
    id: 'caio', name: 'Caio', model: 'homem', height: 1.72,
    speed: 1.18, temperament: 1.2,
    palette: [0x5a7a3a, 0x6e5136, 0x241a10, 0xb57a52],
    route: [16, 0, 8, 2, 5, 1], home: 19, phase: 17,
  },
  {
    id: 'nara', name: 'Nara', model: 'mulher', height: 1.74,
    speed: 1.0, temperament: 0.95,
    palette: [0x6a4a8a, 0x2e4a5a, 0x4a2c18, 0xcf9c74],
    route: [3, 10, 13, 14, 12, 11], home: 24, phase: 27,
  },
  {
    id: 'otto', name: 'Otto', model: 'homem', height: 1.76,
    speed: 0.9, temperament: 0.8,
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
  | 'rotina' | 'fugir' | 'abrigo' | 'observar' | 'cumprimentar';
export interface NpcPlan {
  kind: NpcPlanKind;
  /** Maior vence (prioridades do Thiago): ataque a si 100 >
   * ataque a outro 90 > presença hostil 85 > clima 70/55 >
   * olhar bicho 30 > presença de morador 20 > rotina 0.
   * Emergência interrompe o resto. */
  priority: number;
  reason: string;
  targetX: number;
  targetZ: number;
  /** Tempo de vida do plano (s); rotina não expira. */
  ttl: number;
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
}
/** Mundo ao redor percebido neste avanço (clima e bichos). */
export interface NpcWorld {
  animals?: readonly NpcPerceivedAnimal[];
  /** Chuva local 0..1 sobre a vila. */
  rain?: number;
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
}

export interface NpcObstacle { x: number; z: number; radius: number }

export interface NpcEvents {
  /** Percebeu o jogador agora (presença/aceno soa aqui). */
  greeted: boolean;
  /** Reação nova ao espaço/clima/bicho (som de presença aqui). */
  reaction: NpcPlanKind | null;
  /** Passos completados neste avanço (pé no chão). */
  steps: number;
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
  };
}

/**
 * Jogador perguntou o nome (v12): o morador para e olha para
 * ele enquanto responde — acena na apresentação, só olha nas
 * conversas seguintes. Emergência (fuga) não é interrompida
 * por conversa: devolve false e ninguém aprende nome fugindo.
 */
export function talkToNpc(
  state: NpcState,
  player: { x: number; z: number },
  firstTime: boolean,
): boolean {
  if (state.plan.kind === 'fugir' && state.plan.priority >= 85) {
    return false;
  }
  state.talkT = firstTime ? 2.4 : 1.6;
  state.mode = firstTime ? 'acenando' : 'olhando';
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
}

export function saveNpc(state: NpcState): SavedNpc {
  return {
    x: state.x, z: state.z, yaw: state.yaw,
    routeIndex: state.routeIndex, target: state.target,
    carrying: state.carrying,
  };
}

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
 * Avança um morador: percepção, rotina e passo. `night` recolhe
 * para a porta de casa; `obstacles` são os colisores da vila e
 * `others` os corpos dos outros moradores (separação).
 */
export function advanceNpc(
  state: NpcState, dt: number,
  player: { x: number; z: number; speed: number },
  obstacles: readonly NpcObstacle[],
  others: readonly { x: number; z: number; planKind?: NpcPlanKind }[],
  night: boolean,
  roll: () => number = Math.random,
  world: NpcWorld = {},
): NpcEvents {
  const def = NPC_DEFINITIONS[state.defIndex];
  const events: NpcEvents = { greeted: false, reaction: null, steps: 0 };
  state.speedNow = 0;
  state.greetCooldown = Math.max(0, state.greetCooldown - dt);

  // Conversa (v12): parado olhando para o jogador enquanto
  // responde o nome; emergência percebida depois ainda manda
  // (o plano de fuga é proposto abaixo quando a conversa acaba
  // ou, se já fugia, a conversa nem começou).
  const emergencyNear = (world.animals ?? []).some((animal) =>
    (animal.hostile || animal.attacking)
    && Math.hypot(animal.x - state.x, animal.z - state.z) < 14);
  if (state.talkT > 0 && state.plan.priority < 85 && !emergencyNear) {
    state.talkT = Math.max(0, state.talkT - dt);
    turnToward(state, Math.atan2(player.x - state.x, player.z - state.z), dt);
    if (state.talkT <= 0) {
      state.mode = 'parado';
      state.timer = 0.8 + roll() * 1.6;
    }
    return events;
  }
  if (state.talkT > 0) state.talkT = 0;

  // Percepção primeiro: reagir interrompe a rotina um instante.
  advanceSuspicion(state, dt, player);
  if (state.suspicion >= 1 && state.noticedT <= 0
    && state.greetCooldown <= 0) {
    const dist = Math.hypot(player.x - state.x, player.z - state.z);
    state.noticedT = dist > 2.4 ? 1.9 : 1.3;
    state.mode = dist > 2.4 ? 'acenando' : 'olhando';
    state.timer = state.noticedT;
    state.greetCooldown = 20;
    state.suspicion = 0.55;
    events.greeted = true;
  }

  if (state.noticedT > 0 && state.plan.priority < 85) {
    state.noticedT -= dt;
    turnToward(state, Math.atan2(player.x - state.x, player.z - state.z), dt);
    if (state.noticedT <= 0) {
      state.mode = 'parado';
      state.timer = 0.8 + roll() * 1.6;
    }
    return events;
  }

  // Inteligência de espaço (v11): percebe bichos, clima e os
  // outros moradores pelo mesmo processo (cone + alerta que
  // acumula), e o plano corrente muda — fugir, abrigar, olhar —
  // cancelando e recalculando conforme o acontecimento passa.
  state.socialCooldown = Math.max(0, state.socialCooldown - dt);
  if (state.plan.ttl !== Infinity) state.plan.ttl -= dt;
  const sees = (x: number, z: number, range: number): number => {
    const d = Math.hypot(x - state.x, z - state.z);
    if (d > range) return -1;
    const bearing = Math.atan2(x - state.x, z - state.z);
    return d < 2.2
      || Math.abs(angleDelta(bearing, state.yaw)) <= NPC_SIGHT_HALF_ANGLE
      ? d : -1;
  };
  const homeWp = NPC_WAYPOINTS[def.home];
  let danger: NpcPerceivedAnimal | null = null;
  let dangerDist = Infinity;
  let curious: NpcPerceivedAnimal | null = null;
  for (const animal of world.animals ?? []) {
    const d = sees(animal.x, animal.z, animal.hostile ? 24 : 13);
    if (d < 0) continue;
    if (animal.hostile || animal.attacking) {
      if (d < dangerDist) { danger = animal; dangerDist = d; }
    } else if (animal.species === 'porco' || animal.species === 'cabra') {
      if (!curious && d < 9) curious = animal;
    }
  }
  // Outro morador fugindo à vista: alerta contagia.
  const otherFleeing = others.some(
    (o) => o.planKind === 'fugir' && sees(o.x, o.z, 18) >= 0,
  );
  // Prioridade da emergência: atacando ele mesmo (perto) acima
  // de atacando outro (NPC/jogador, mais longe), acima da mera
  // presença hostil.
  const dangerPriority = !danger ? 0
    : danger.attacking && dangerDist < 7 ? 100
    : danger.attacking ? 90 : 85;
  if (danger) {
    const rate = (dangerPriority === 100 ? 6
      : dangerPriority === 90 ? 2.6 : 0.9)
      * (1.4 - Math.min(1, dangerDist / 24)) * def.temperament;
    state.alert = Math.min(1, state.alert + rate * dt);
  } else if (otherFleeing) {
    state.alert = Math.min(1, state.alert + 0.8 * dt);
  } else {
    state.alert = Math.max(0, state.alert - dt * 0.12);
  }
  const rain = world.rain ?? 0;
  if ((danger && state.alert >= 0.55) || (otherFleeing && state.alert >= 0.7)) {
    // Foge para a porta de casa se ela afasta do perigo; senão,
    // para o lado oposto ao bicho.
    const awayX = danger ? state.x + (state.x - danger.x) * 2 : homeWp.x;
    const awayZ = danger ? state.z + (state.z - danger.z) * 2 : homeWp.z;
    const homeAway = !danger || Math.hypot(homeWp.x - danger.x, homeWp.z - danger.z)
      > dangerDist + 4;
    const was = state.plan.kind;
    if (setNpcPlan(state, {
      kind: 'fugir', priority: danger ? dangerPriority : 88,
      reason: !danger ? 'morador-fugindo'
        : dangerPriority === 100 ? `ataque-a-si:${danger.species}`
        : dangerPriority === 90 ? `ataque-a-outro:${danger.species}`
        : `bicho:${danger.species}`,
      targetX: homeAway ? homeWp.x : awayX,
      targetZ: homeAway ? homeWp.z : awayZ,
      ttl: 6,
    }) && was !== 'fugir') {
      events.reaction = 'fugir';
      state.mode = 'andando';
    } else if (state.plan.kind === 'fugir') {
      state.plan.ttl = 6;
      state.mode = 'andando';
    }
  } else if (rain > 0.35 && state.plan.kind !== 'fugir') {
    const was = state.plan.kind;
    if (setNpcPlan(state, {
      kind: 'abrigo', priority: rain > 0.7 ? 70 : 55,
      reason: rain > 0.7 ? 'tempestade' : 'chuva',
      targetX: homeWp.x, targetZ: homeWp.z, ttl: 4,
    }) && was !== 'abrigo') {
      events.reaction = 'abrigo';
      state.mode = 'andando';
    } else if (state.plan.kind === 'abrigo') {
      state.plan.ttl = 4;
    }
  } else if (curious && state.plan.kind === 'rotina'
    && state.mode !== 'andando') {
    // Bicho manso por perto: para e olha, sem sair da rotina.
    if (setNpcPlan(state, {
      kind: 'observar', priority: 30, reason: `bicho:${curious.species}`,
      targetX: curious.x, targetZ: curious.z, ttl: 2.4,
    })) {
      events.reaction = 'observar';
      state.mode = 'olhando';
      state.timer = 2.4;
    }
  }
  // Plano expirado ou acontecimento passou: cancela e recalcula.
  if (state.plan.kind !== 'rotina' && state.plan.ttl <= 0) {
    cancelNpcPlan(state, 'expirou');
  }
  if (state.plan.kind === 'observar' || state.plan.kind === 'cumprimentar') {
    turnToward(state,
      Math.atan2(state.plan.targetX - state.x, state.plan.targetZ - state.z),
      dt);
    return events;
  }
  // Cumprimenta morador próximo de frente, de vez em quando.
  if (state.plan.kind === 'rotina' && state.mode !== 'andando'
    && state.socialCooldown <= 0) {
    const near = others.find((o) => sees(o.x, o.z, 3.2) >= 0);
    if (near && setNpcPlan(state, {
      kind: 'cumprimentar', priority: 20, reason: 'morador-perto',
      targetX: near.x, targetZ: near.z, ttl: 1.4,
    })) {
      state.socialCooldown = 25 + roll() * 20;
      state.mode = 'acenando';
      state.timer = 1.4;
      events.reaction = 'cumprimentar';
      turnToward(state, Math.atan2(near.x - state.x, near.z - state.z), dt);
      return events;
    }
  }

  // À noite o destino é a porta de casa; de dia, a rota. Plano
  // de fuga/abrigo manda no destino enquanto durar.
  const planTarget = state.plan.kind === 'fugir'
    || state.plan.kind === 'abrigo'
    ? { x: state.plan.targetX, z: state.plan.targetZ,
        activity: 'parado' as NpcActivity, faceYaw: null }
    : null;
  let target: { x: number; z: number; activity: NpcActivity;
    faceYaw: number | null } = planTarget
    ?? NPC_WAYPOINTS[night ? def.home : state.target];

  if (state.mode !== 'andando') {
    state.timer -= dt;
    if (target.faceYaw !== null
      && Math.hypot(target.x - state.x, target.z - state.z) < 0.6) {
      turnToward(state, target.faceYaw, dt);
    }
    if (state.timer <= 0) {
      if (night
        && Math.hypot(target.x - state.x, target.z - state.z) < 0.6) {
        // Recolhido: fica na porta, pausas longas.
        state.mode = 'parado';
        state.timer = 14 + roll() * 18;
        return events;
      }
      if (!night && !planTarget) {
        state.routeIndex = (state.routeIndex + 1) % def.route.length;
        state.target = def.route[state.routeIndex];
      }
      state.mode = 'andando';
      state.detourSide = 0;
      state.detourT = 0;
      state.escapeT = 0;
      state.stuckT = 0;
      target = planTarget ?? NPC_WAYPOINTS[night ? def.home : state.target];
    } else {
      return events;
    }
  }

  // Andando: rumo ao destino com desvio de obstáculos e corpos.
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
    if (planTarget) {
      state.mode = 'parado';
      state.timer = state.plan.kind === 'fugir' ? 2.5 : 5;
    } else if (target.activity === 'pegar' && !night) {
      state.mode = 'gesticulando';
      state.timer = 1.25;
      // Depois de pegar na banca/caixa, às vezes carrega na volta.
      state.carrying = roll() < 0.45;
    } else {
      state.mode = 'parado';
      state.timer = night ? 14 + roll() * 18 : 3.5 + roll() * 6;
      if (roll() < 0.5) state.carrying = false;
    }
    return events;
  }
  const dirX = dx / dist;
  const dirZ = dz / dist;
  const speed = def.speed * (night ? 0.85 : 1)
    * (state.plan.kind === 'fugir' ? 1.75
      : state.plan.kind === 'abrigo' ? 1.3 : 1)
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
  state.detourT = Math.max(0, state.detourT - dt);
  state.escapeT = Math.max(0, state.escapeT - dt);
  const margin = dist < 1.4 ? 0.03 : 0.12;
  const lookahead = Math.min(dist, 1.7 + speed * 0.85);
  // Distância até a primeira colisão na direção sondada
  // (Infinity = livre no alcance da sonda). Corpos de outros
  // moradores e do jogador contam como colisão à frente.
  const probeHit = (px: number, pz: number): number => {
    let hit = Infinity;
    const test = (ox: number, oz: number, radius: number): void => {
      const relX = ox - state.x;
      const relZ = oz - state.z;
      const expanded = radius + NPC_RADIUS + margin;
      const t = relX * px + relZ * pz;
      if (t < -expanded || t > lookahead + expanded) return;
      const perp2 = relX * relX + relZ * relZ - t * t;
      if (perp2 >= expanded * expanded) return;
      const entry = Math.max(
        0, t - Math.sqrt(expanded * expanded - perp2),
      );
      if (entry < hit) hit = entry;
    };
    for (const obstacle of obstacles) {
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
      // Livre vence bloqueado; entre livres, menor desvio;
      // entre bloqueados, quem anda mais antes de bater.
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
    if (state.detourSide === 0 || state.detourT <= 0) {
      // Escolhe o lado uma vez, pelo melhor contorno; empate
      // quebra pelo morador (não dois de frente no mesmo lado).
      const left = bestOnSide(-1);
      const right = bestOnSide(1);
      const tie = Math.abs(left.score - right.score) < 0.05;
      state.detourSide = tie
        ? (state.defIndex % 2 === 0 ? 1 : -1)
        : (right.score > left.score ? 1 : -1);
    }
    let candidate = bestOnSide(state.detourSide);
    if (candidate.hit < 0.25 && state.escapeT <= 0) {
      // Lado comprometido fechou de vez e o outro está livre:
      // recalcula o lado em vez de insistir na parede.
      const other = bestOnSide(-state.detourSide);
      if (other.hit === Infinity) {
        state.detourSide = -state.detourSide;
        candidate = other;
      }
    }
    vx = candidate.x;
    vz = candidate.z;
    // Compromisso renovado enquanto o rumo segue bloqueado:
    // não troca de lado no meio do contorno.
    state.detourT = Math.max(state.detourT, 1.2);
  } else if (state.detourT <= 0) {
    state.detourSide = 0;
  }
  // Separação fina só encostando: não atravessa corpo nem
  // raspa parede, sem força bastante para equilibrar o rumo
  // (era esse equilíbrio que prendia o morador na parede).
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
  for (const obstacle of obstacles) {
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
  // Empurrão final para fora de colisor: nunca dentro da parede.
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
  // Travou andando (quase sem sair do lugar com destino longe):
  // vira o lado do contorno e força escape aberto — recalcular
  // a direção em vez de continuar contra a colisão.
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
  // Passo no ciclo de andar: passada de ~0,72 m por pé.
  state.stepAccum += Math.hypot(stepX, stepZ);
  while (state.stepAccum >= 0.72) {
    state.stepAccum -= 0.72;
    events.steps++;
  }
  return events;
}
