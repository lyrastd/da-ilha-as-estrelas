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
import { clamp, makeRng, smoothstep } from './noise';

export type Species = 'caranguejo' | 'gaivota' | 'tartaruga' | 'porco' | 'peixe';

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
  /** Distância em que percebe o jogador andando devagar (m). */
  senseRadius: number;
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
  /** Partes da carcaça, uma coleta por parte (fonte ≠ rendimento). */
  yields: ItemId[];
}

export const SPECIES: Record<Species, SpeciesSpec> = {
  caranguejo: {
    label: 'Caranguejo', plural: 'Caranguejos', count: 7, hp: 2,
    walkSpeed: 0.55, fleeSpeed: 2.8, senseRadius: 6,
    bodyRadius: 0.34, bodyHeight: 0.16, trappable: true,
    groupSizes: [3, 2, 2], groupRadius: 3.2, alarmRadius: 12,
    yields: ['carne_crua'],
  },
  gaivota: {
    label: 'Gaivota', plural: 'Gaivotas', count: 6, hp: 2,
    walkSpeed: 0.8, fleeSpeed: 7.8, senseRadius: 10.5,
    bodyRadius: 0.36, bodyHeight: 0.32, trappable: false,
    groupSizes: [3, 3], groupRadius: 4.5, alarmRadius: 20,
    yields: ['carne_crua', 'pena', 'pena', 'osso'],
  },
  tartaruga: {
    label: 'Tartaruga', plural: 'Tartarugas', count: 3, hp: 6,
    walkSpeed: 0.35, fleeSpeed: 1, senseRadius: 4.5,
    bodyRadius: 0.55, bodyHeight: 0.3, trappable: true,
    groupSizes: [1, 1, 1], groupRadius: 0, alarmRadius: 0,
    yields: ['carne_crua', 'carne_crua', 'couro', 'osso'],
  },
  porco: {
    label: 'Porco do mato', plural: 'Porcos do mato', count: 6, hp: 9,
    walkSpeed: 1.1, fleeSpeed: 5.9, senseRadius: 12.5,
    bodyRadius: 0.62, bodyHeight: 0.55, trappable: true,
    groupSizes: [3, 3], groupRadius: 5.5, alarmRadius: 18,
    yields: ['carne_crua', 'carne_crua', 'carne_crua', 'couro', 'couro', 'osso', 'osso'],
  },
  peixe: {
    label: 'Peixe', plural: 'Peixes', count: 9, hp: 1.5,
    walkSpeed: 1.2, fleeSpeed: 4.5, senseRadius: 5.5,
    bodyRadius: 0.22, bodyHeight: 0, trappable: false,
    groupSizes: [3, 3, 3], groupRadius: 2.6, alarmRadius: 10,
    yields: ['carne_crua', 'osso'],
  },
};

export const SPECIES_LIST = Object.keys(SPECIES) as Species[];

/**
 * Raio de fuga conforme a velocidade do jogador: parado/agachado
 * de leve ele chega perto; correndo, espanta de longe. É a regra
 * física da aproximação — caçar é chegar devagar.
 */
export function fleeRadius(species: Species, playerSpeed: number): number {
  const base = SPECIES[species].senseRadius;
  // Parado o jogador chega bem perto; andando percebe um pouco
  // além do raio da espécie; correndo espanta de 1,6×. Bicho
  // mais arisco que na v4 (caça fácil demais), sem virar
  // impossível: devagar ainda dá para chegar ao alcance.
  const factor = 0.5 + clamp(playerSpeed / 8, 0, 1) * 1.1;
  return base * factor;
}

/**
 * Dano de caça por ferramenta: lança e espada são as de caçar,
 * adaga/faca servem, machado serve mal (pesado e desajeitado
 * para bicho que foge), martelo/picareta/pá quase nada.
 */
const HUNT_DAMAGE: Record<ToolKind, number> = {
  lanca_longa: 3.4,
  lanca: 2.8,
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
};

export function huntDamage(kind: ToolKind, integrity = 1): number {
  return HUNT_DAMAGE[kind] * (0.72 + 0.28 * clamp(integrity, 0, 1));
}

/** Golpes para abater com a ferramenta íntegra (para o teste). */
export function hitsToKill(species: Species, kind: ToolKind): number {
  return Math.ceil(SPECIES[species].hp / huntDamage(kind, 1));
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
    case 'porco': return height > 1.7 && height < 13.5 && slope < 0.58;
    // Peixe só em água com profundidade mínima de verdade: fundo
    // a pelo menos 0,85 m abaixo da superfície, nunca sobre
    // areia/terra nem na lâmina da margem.
    case 'peixe': return height < -0.85 && height > -3.0;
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
export const ANIMAL_POPULATION_VERSION = 4;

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
  // Peixe no raso é só sinal de vida (na água, longe da mão);
  // o resto nasce longe o bastante para ter que procurar.
  caranguejo: 30, gaivota: 34, tartaruga: 32, porco: 30, peixe: 19,
};

/** Afastamento mínimo entre centros de grupo da mesma espécie. */
const GROUP_SEPARATION: Record<Species, number> = {
  caranguejo: 30, gaivota: 38, tartaruga: 36, porco: 36, peixe: 30,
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
    porco: [14, 60],
    caranguejo: [46, 96],
    gaivota: [46, 96],
    tartaruga: [46, 96],
    peixe: [58, 106],
  };
  const memberSpread: Record<Species, [number, number]> = {
    porco: [2.2, 4.8],
    caranguejo: [1.1, 2.6],
    gaivota: [1.6, 3.6],
    tartaruga: [0, 0],
    peixe: [0.9, 2.2],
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
        const [rMin, rMax] = nearSpawnSchool ? [78, 92] as const : radiusRange[species];
        const radius = rMin + rng() * (rMax - rMin);
        const x = Math.cos(angle) * radius;
        const z = Math.sin(angle) * radius;
        if (!ok(x, z)) continue;
        if (distSpawn(x, z) < SPAWN_MIN_DIST[species] + 3) continue;
        if (nearSpawnSchool && distSpawn(x, z) > 34) continue;
        if (centers.some((c) => Math.hypot(c.x - x, c.z - z) < minSeparation)) continue;
        // Porco prefere mata baixa/média, não o topo do platô.
        if (species === 'porco' && heightAt(x, z) > 10.5 && rng() < 0.75) continue;
        const score = Math.abs(angle - sectorCenter)
          + (nearSpawnSchool ? Math.abs(distSpawn(x, z) - 26) * 0.06 : 0)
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
    center ??= { x: 0, z: -60 };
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
        if (spots.some((s) => Math.hypot(s.x - x, s.z - z) < 0.9)) continue;
        placed = { x, z };
      }
      // Sem lugar no raio do grupo (costa estreita): nasce no
      // habitat mais perto do centro que der — a coesão puxa
      // ele para a vara/bando andando.
      if (!placed) {
        let bestScore = Infinity;
        for (let i = 0; i < 300; i++) {
          const angle = rng() * Math.PI * 2;
          const radius = rng() * 16;
          const x = center.x + Math.cos(angle) * radius;
          const z = center.z + Math.sin(angle) * radius;
          if (!ok(x, z) || distSpawn(x, z) < SPAWN_MIN_DIST[species]) continue;
          const score = Math.hypot(x - center.x, z - center.z);
          if (score < bestScore) {
            bestScore = score;
            placed = { x, z };
          }
        }
      }
      spots.push(placed ?? { ...center });
    }
  });
  return spots;
}

// --- Pá: grade de buracos -------------------------------------------------

/** Lado da célula da grade de escavação (m). */
export const HOLE_CELL = 1.4;
/** Profundidade de cada nível cavado (m). */
export const HOLE_STEP = 0.5;
/** Níveis máximos: fosso de 1,5 m — fundo para prender bicho. */
export const HOLE_MAX_LEVEL = 3;
/** Nível a partir do qual o buraco é fosso-armadilha. */
export const TRAP_LEVEL = 2;

export interface HoleCell {
  cx: number;
  cz: number;
  level: number;
}

export function holeKey(cx: number, cz: number): string {
  return `${cx},${cz}`;
}

/** Célula da grade que contém o ponto (centro alinhado à grade). */
export function holeCellAt(x: number, z: number): { cx: number; cz: number } {
  return {
    cx: Math.round(x / HOLE_CELL),
    cz: Math.round(z / HOLE_CELL),
  };
}

export function holeCenter(cx: number, cz: number): { x: number; z: number } {
  return { x: cx * HOLE_CELL, z: cz * HOLE_CELL };
}

/**
 * Depressão do terreno num ponto, somando os buracos próximos:
 * tigela suave de raio ~1,15 m por célula — a malha do terreno,
 * o apoio do jogador e o dos animais leem a mesma função, então
 * o buraco visual e o buraco físico são o mesmo buraco.
 */
export function holeDepression(
  holes: ReadonlyMap<string, HoleCell>,
  x: number,
  z: number,
): number {
  if (holes.size === 0) return 0;
  const { cx, cz } = holeCellAt(x, z);
  let depth = 0;
  for (let ix = cx - 1; ix <= cx + 1; ix++) {
    for (let iz = cz - 1; iz <= cz + 1; iz++) {
      const hole = holes.get(holeKey(ix, iz));
      if (!hole || hole.level <= 0) continue;
      const c = holeCenter(ix, iz);
      const dist = Math.hypot(x - c.x, z - c.z);
      const fall = 1 - smoothstep(0.35, 1.2, dist);
      depth = Math.max(depth, hole.level * HOLE_STEP * fall);
    }
  }
  return depth;
}

/**
 * Solo cavável: areia da praia e terra macia do interior. Rocha
 * (encosta íngreme), fundo do mar e platô alto de pedra não
 * cavam — a pá morde solo, não montanha.
 */
export function diggableSoil(height: number, slope: number): boolean {
  if (height < -0.25) return false; // debaixo d'água não cava
  if (slope > 0.5) return false; // encosta de pedra
  return true;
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
  count = 8,
): BuriedSpot[] {
  const rng = makeRng(seed ^ 0x50e77a);
  const spots: BuriedSpot[] = [];
  let guard = 0;
  while (spots.length < count && guard++ < 4000) {
    const angle = rng() * Math.PI * 2;
    const radius = 18 + rng() * 70;
    const x = Math.cos(angle) * radius;
    const z = Math.sin(angle) * radius;
    const h = heightAt(x, z);
    if (!diggableSoil(h, slopeAt(x, z)) || h < 0.25) continue;
    if (spots.some((s) => Math.hypot(s.x - x, s.z - z) < 14)) continue;
    // Alinha ao centro da célula: cavar a célula certa revela.
    const cell = holeCellAt(x, z);
    const center = holeCenter(cell.cx, cell.cz);
    spots.push({
      id: spots.length,
      x: center.x,
      z: center.z,
      loot: BURIED_LOOT[spots.length % BURIED_LOOT.length],
    });
  }
  return spots;
}
