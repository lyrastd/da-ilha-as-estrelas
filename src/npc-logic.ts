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
 * bancas em (±5.5,29/40), poço no centro, caminho do porto pelo
 * eixo x=0 até o píer (z 62–99) e portas das casas. Os pontos
 * ficam fora dos colisores (poço r=1.25, banca r=1.45) com folga
 * para o corpo (r=0.36).
 */
export const NPC_WAYPOINTS: NpcWaypoint[] = [
  wp('praca-oeste', -3.9, 34, 'parado', Math.PI / 2), // 0
  wp('praca-leste', 3.9, 34, 'parado', -Math.PI / 2), // 1
  wp('praca-norte', 0, 30.2, 'parado', 0), // 2
  wp('praca-sul', 0, 37.8, 'parado', Math.PI), // 3
  wp('banca-no', -5.5, 31.1, 'pegar', Math.PI), // 4
  wp('banca-ne', 5.5, 31.1, 'pegar', Math.PI), // 5
  wp('banca-so', -5.5, 37.9, 'pegar', 0), // 6
  wp('banca-se', 5.5, 37.9, 'pegar', 0), // 7
  wp('poco-oeste', -2.55, 34, 'pegar', Math.PI / 2), // 8
  wp('poco-leste', 2.55, 34, 'pegar', -Math.PI / 2), // 9
  wp('caminho-46', 0.8, 46), // 10
  wp('caminho-56', -0.8, 56), // 11
  wp('porto-placa', 1.6, 65, 'parado', Math.PI), // 12
  wp('porto-caixas', -2.6, 72.6, 'pegar', -Math.PI / 2), // 13
  wp('pier-meio', 1.1, 84, 'parado', Math.PI), // 14
  wp('pier-ponta', 0, 95.5, 'parado', 0), // 15
  wp('rua-oeste', -14, 34), // 16
  wp('rua-leste', 14, 34), // 17
  // Portas (fora da casa, sobre o caminho): casas 0..7 de VILLAGE_HOUSES.
  wp('porta-0', -13.6, 25.4, 'parado', 0.55), // 18
  wp('porta-1', -19.2, 35.4, 'parado', 1.25), // 19
  wp('porta-2', -14.1, 55.4, 'parado', 0.2), // 20
  wp('porta-3', 13.6, 23.4, 'parado', -0.55), // 21
  wp('porta-4', 19.6, 34.6, 'parado', -1.15), // 22
  wp('porta-5', 14.1, 55.4, 'parado', -0.2), // 23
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
/** Alcance do cone de visão do morador. */
export const NPC_SIGHT_RANGE = 18;
/** Meio-ângulo do cone (rad): ~124° de campo total. */
export const NPC_SIGHT_HALF_ANGLE = 1.08;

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
}

export interface NpcObstacle { x: number; z: number; radius: number }

export interface NpcEvents {
  /** Percebeu o jogador agora (presença/aceno soa aqui). */
  greeted: boolean;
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
  };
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
  others: readonly { x: number; z: number }[],
  night: boolean,
  roll: () => number = Math.random,
): NpcEvents {
  const def = NPC_DEFINITIONS[state.defIndex];
  const events: NpcEvents = { greeted: false, steps: 0 };
  state.speedNow = 0;
  state.greetCooldown = Math.max(0, state.greetCooldown - dt);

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

  if (state.noticedT > 0) {
    state.noticedT -= dt;
    turnToward(state, Math.atan2(player.x - state.x, player.z - state.z), dt);
    if (state.noticedT <= 0) {
      state.mode = 'parado';
      state.timer = 0.8 + roll() * 1.6;
    }
    return events;
  }

  // À noite o destino é a porta de casa; de dia, a rota.
  let target = NPC_WAYPOINTS[night ? def.home : state.target];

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
      if (!night) {
        state.routeIndex = (state.routeIndex + 1) % def.route.length;
        state.target = def.route[state.routeIndex];
      }
      state.mode = 'andando';
      target = NPC_WAYPOINTS[night ? def.home : state.target];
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
    if (target.activity === 'pegar' && !night) {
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
  let vx = dx / dist;
  let vz = dz / dist;
  for (const obstacle of obstacles) {
    const ox = state.x - obstacle.x;
    const oz = state.z - obstacle.z;
    const od = Math.hypot(ox, oz);
    const clear = obstacle.radius + NPC_RADIUS + 0.38;
    if (od > 0.001 && od < clear) {
      const push = (clear - od) / clear * 1.9;
      vx += (ox / od) * push;
      vz += (oz / od) * push;
    }
  }
  for (const other of others) {
    const ox = state.x - other.x;
    const oz = state.z - other.z;
    const od = Math.hypot(ox, oz);
    if (od > 0.001 && od < 1.05) {
      const push = (1.05 - od) * 1.6;
      vx += (ox / od) * push;
      vz += (oz / od) * push;
    }
  }
  // Jogador no caminho: contorna, não atravessa nem empurra.
  {
    const ox = state.x - player.x;
    const oz = state.z - player.z;
    const od = Math.hypot(ox, oz);
    if (od > 0.001 && od < 1.15) {
      const push = (1.15 - od) * 2.0;
      vx += (ox / od) * push;
      vz += (oz / od) * push;
    }
  }
  const vlen = Math.hypot(vx, vz) || 1;
  const speed = def.speed * (night ? 0.85 : 1)
    * Math.min(1, 0.35 + dist / 1.6);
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
