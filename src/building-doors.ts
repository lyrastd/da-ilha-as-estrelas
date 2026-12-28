/**
 * Portas comunicadas ao jogo (Camada 7 · v32, desenho do
 * Thiago): a construção declara as portas em coordenadas
 * próprias (planta local, antes de escala/espelho) e o jogo
 * identifica cada uma no mundo a partir da posição, do ângulo,
 * da escala e do espelho da construção. Mover/girar a casa
 * (editor de mundo) move as portas junto, calculadas — ninguém
 * precisa adivinhar a entrada pela colisão nem guardar ponto
 * fixo de porta que envelhece quando a casa muda de pose.
 *
 * É a fundação espacial da base viva dos moradores: entrar,
 * sair, abrigar e circular entre cômodos passam a ser rotas
 * por portas conhecidas (fora → limiar → dentro → cômodo),
 * não linha reta atravessando parede.
 */

import {
  VILLAGE_HOUSES, VILLAGE_HOUSE_PLAN,
  type VillageHouse, type VillageRoom,
} from './world';

/** Pose de uma construção no mundo (centro, giro, escala). */
export interface BuildingPose {
  id: string;
  x: number;
  z: number;
  /** Ângulo da construção (rad, convenção atan2(x,z) do jogo). */
  rot: number;
  scale: number;
  /** Espelho da planta: -1 inverte o eixo local X. */
  mirror: 1 | -1;
}

/**
 * Porta declarada pela construção, em coordenadas da planta
 * local (sem espelho, antes da escala). `normalX/normalZ` é a
 * direção local de saída pelo vão (unitária): para a porta da
 * frente, +Z; para as internas, do cômodo de origem ao destino.
 */
export interface BuildingDoorSpec {
  id: string;
  kind: 'externa' | 'interna';
  lx: number;
  lz: number;
  width: number;
  normalX: number;
  normalZ: number;
  /** Cômodo de onde se vem (null = rua/fora). */
  fromRoom: VillageRoom | null;
  /** Cômodo para onde se vai (null = rua/fora). */
  toRoom: VillageRoom | null;
}

/** Porta identificada no mundo, pronta para rota/percepção. */
export interface ResolvedDoor {
  buildingId: string;
  doorId: string;
  kind: 'externa' | 'interna';
  /** Centro do vão no mundo. */
  x: number;
  z: number;
  /** Largura real do vão (planta × escala). */
  width: number;
  /** Rumo de saída pelo vão no mundo (rad, atan2(x,z)). */
  yawOut: number;
  /** Direção unitária de saída no mundo. */
  outX: number;
  outZ: number;
  /** Ponto livre logo fora do vão (aproximação). */
  approachX: number;
  approachZ: number;
  /** Ponto livre logo dentro do vão. */
  insideX: number;
  insideZ: number;
  fromRoom: VillageRoom | null;
  toRoom: VillageRoom | null;
  /** Pose da construção que comunicou a porta. */
  building: BuildingPose;
  spec: BuildingDoorSpec;
}

/**
 * Planta local → mundo, a mesma conta do desenho/colisão da
 * vila: espelho no X local, escala e giro da construção.
 */
export function buildingLocalToWorld(
  building: BuildingPose, lx: number, lz: number,
): { x: number; z: number } {
  const cos = Math.cos(building.rot);
  const sin = Math.sin(building.rot);
  const mx = lx * building.mirror;
  return {
    x: building.x + (mx * cos + lz * sin) * building.scale,
    z: building.z + (-mx * sin + lz * cos) * building.scale,
  };
}

/** Mundo → planta local (desfaz giro, escala e espelho). */
export function buildingWorldToLocal(
  building: BuildingPose, x: number, z: number,
): { lx: number; lz: number } {
  const dx = (x - building.x) / building.scale;
  const dz = (z - building.z) / building.scale;
  const cos = Math.cos(building.rot);
  const sin = Math.sin(building.rot);
  return {
    lx: (dx * cos - dz * sin) * building.mirror,
    lz: dx * sin + dz * cos,
  };
}

/**
 * Resolve as portas declaradas de uma construção: centro do
 * vão, rumo de saída e pontos livres dos dois lados, tudo no
 * mundo. `clearance` é quanto os pontos de aproximação/entrada
 * se afastam do vão (antes da escala da construção).
 */
export function resolveBuildingDoors(
  building: BuildingPose,
  specs: readonly BuildingDoorSpec[],
  clearance = 1.15,
): ResolvedDoor[] {
  return specs.map((spec) => {
    const center = buildingLocalToWorld(building, spec.lx, spec.lz);
    const tip = buildingLocalToWorld(
      building, spec.lx + spec.normalX, spec.lz + spec.normalZ,
    );
    let outX = tip.x - center.x;
    let outZ = tip.z - center.z;
    const len = Math.hypot(outX, outZ) || 1;
    outX /= len;
    outZ /= len;
    const reach = clearance * building.scale;
    return {
      buildingId: building.id,
      doorId: spec.id,
      kind: spec.kind,
      x: center.x,
      z: center.z,
      width: spec.width * building.scale,
      yawOut: Math.atan2(outX, outZ),
      outX,
      outZ,
      approachX: center.x + outX * reach,
      approachZ: center.z + outZ * reach,
      insideX: center.x - outX * reach,
      insideZ: center.z - outZ * reach,
      fromRoom: spec.fromRoom,
      toRoom: spec.toRoom,
      building,
      spec,
    };
  });
}

/**
 * Portas que a casa da vila comunica (v32): a da frente
 * (rua ↔ sala) e as quatro internas do anel de cômodos, nas
 * coordenadas da planta de world.ts — a mesma planta que o
 * desenho, a colisão e a mobília leem.
 */
export function villageHouseDoorSpecs(): BuildingDoorSpec[] {
  const plan = VILLAGE_HOUSE_PLAN;
  const inner = plan.innerDoors;
  return [
    {
      id: 'frente', kind: 'externa',
      lx: plan.doorX, lz: plan.halfDepth, width: plan.doorWidth,
      normalX: 0, normalZ: 1, fromRoom: 'sala', toRoom: null,
    },
    {
      id: 'sala-cozinha', kind: 'interna',
      lx: plan.partitionX, lz: inner.salaCozinha, width: inner.width,
      normalX: 1, normalZ: 0, fromRoom: 'sala', toRoom: 'cozinha',
    },
    {
      id: 'cozinha-banheiro', kind: 'interna',
      lx: inner.cozinhaBanheiro, lz: plan.partitionZ, width: inner.width,
      normalX: 0, normalZ: -1, fromRoom: 'cozinha', toRoom: 'banheiro',
    },
    {
      id: 'quarto-banheiro', kind: 'interna',
      lx: plan.partitionX, lz: inner.quartoBanheiro, width: inner.width,
      normalX: 1, normalZ: 0, fromRoom: 'quarto', toRoom: 'banheiro',
    },
    {
      id: 'sala-quarto', kind: 'interna',
      lx: inner.salaQuarto, lz: plan.partitionZ, width: inner.width,
      normalX: 0, normalZ: -1, fromRoom: 'sala', toRoom: 'quarto',
    },
  ];
}

/** Pose comunicada de uma casa da vila. */
export function villageHousePose(
  house: VillageHouse, index: number,
): BuildingPose {
  return {
    id: `vila:casa:${index}`,
    x: house.x, z: house.z, rot: house.rot,
    scale: house.scale, mirror: house.mirror,
  };
}

/** Todas as portas de uma casa, identificadas no mundo. */
export function villageHouseDoors(
  house: VillageHouse, index: number,
): ResolvedDoor[] {
  return resolveBuildingDoors(
    villageHousePose(house, index), villageHouseDoorSpecs(),
  );
}

/** Porta da frente de uma casa (rua ↔ sala), no mundo. */
export function villageFrontDoor(index: number): ResolvedDoor {
  return villageHouseDoors(VILLAGE_HOUSES[index], index)[0];
}

/**
 * Registro de portas da vila: cada construção comunica as
 * suas e o jogo consulta por casa, por cômodo ou a mais perto
 * de um ponto. Recalculado da pose vigente — se a casa mudar
 * de lugar/giro, o registro acompanha sem ponto fixo velho.
 */
export const VILLAGE_DOORS: ResolvedDoor[] = VILLAGE_HOUSES.flatMap(
  (house, index) => villageHouseDoors(house, index),
);

/** Porta externa mais perto de um ponto (inteligência espacial). */
export function nearestVillageDoor(
  x: number, z: number,
): ResolvedDoor | null {
  let best: ResolvedDoor | null = null;
  let bestDist = Infinity;
  for (const door of VILLAGE_DOORS) {
    if (door.kind !== 'externa') continue;
    const dist = Math.hypot(door.x - x, door.z - z);
    if (dist < bestDist) { bestDist = dist; best = door; }
  }
  return best;
}

/**
 * Centros dos cômodos na planta local (antes do espelho):
 * destino legível dentro de casa, alcançado pelas portas.
 */
export const VILLAGE_ROOM_CENTERS: Record<
  VillageRoom, { lx: number; lz: number }
> = {
  sala: { lx: -1.7, lz: 1.65 },
  cozinha: { lx: 2.1, lz: 1.65 },
  quarto: { lx: -1.7, lz: -1.45 },
  banheiro: { lx: 2.1, lz: -1.45 },
};

/** Centro de um cômodo de uma casa, identificado no mundo. */
export function villageRoomCenter(
  houseIndex: number, room: VillageRoom,
): { x: number; z: number } {
  const center = VILLAGE_ROOM_CENTERS[room];
  return buildingLocalToWorld(
    villageHousePose(VILLAGE_HOUSES[houseIndex], houseIndex),
    center.lx, center.lz,
  );
}
