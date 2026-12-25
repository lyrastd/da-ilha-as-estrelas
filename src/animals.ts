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
  /** Partes da carcaça, uma coleta por parte (fonte ≠ rendimento). */
  yields: ItemId[];
}

export const SPECIES: Record<Species, SpeciesSpec> = {
  caranguejo: {
    label: 'Caranguejo', plural: 'Caranguejos', count: 10, hp: 2,
    walkSpeed: 0.55, fleeSpeed: 2.6, senseRadius: 6,
    bodyRadius: 0.34, bodyHeight: 0.16, trappable: true,
    yields: ['carne_crua'],
  },
  gaivota: {
    label: 'Gaivota', plural: 'Gaivotas', count: 7, hp: 2,
    walkSpeed: 0.8, fleeSpeed: 7.5, senseRadius: 11,
    bodyRadius: 0.36, bodyHeight: 0.32, trappable: false,
    yields: ['carne_crua', 'pena', 'pena', 'osso'],
  },
  tartaruga: {
    label: 'Tartaruga', plural: 'Tartarugas', count: 5, hp: 6,
    walkSpeed: 0.35, fleeSpeed: 0.9, senseRadius: 4.5,
    bodyRadius: 0.55, bodyHeight: 0.3, trappable: true,
    yields: ['carne_crua', 'carne_crua', 'couro', 'osso'],
  },
  porco: {
    label: 'Porco do mato', plural: 'Porcos do mato', count: 8, hp: 9,
    walkSpeed: 1.1, fleeSpeed: 5.6, senseRadius: 13,
    bodyRadius: 0.62, bodyHeight: 0.55, trappable: true,
    yields: ['carne_crua', 'carne_crua', 'carne_crua', 'couro', 'couro', 'osso', 'osso'],
  },
  peixe: {
    label: 'Peixe', plural: 'Peixes', count: 14, hp: 1.5,
    walkSpeed: 1.2, fleeSpeed: 4.2, senseRadius: 5,
    bodyRadius: 0.3, bodyHeight: 0, trappable: false,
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
  const factor = 0.55 + clamp(playerSpeed / 8, 0, 1) * 1.15;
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
  if (slope > 0.62) return false; // encosta de pedra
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
    const radius = 18 + rng() * 58;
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
