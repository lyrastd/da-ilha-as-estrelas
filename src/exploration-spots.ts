/**
 * Pontos de exploração determinísticos pela seed (naufrágio,
 * cabana e caverna), separados de exploration.ts na Camada 7 ·
 * v29 para o editor de mundo ler os mesmos pontos sem carregar
 * a geometria da vila/mobília. O sorteio é o mesmo de sempre.
 */
import { CONFIG } from './config';
import { coastMetrics } from './density';
import { terrainHeight, terrainSlope } from './island';
import type { BookSpot } from './items';
import { makeRng } from './noise';
import { ACTIVE_ISLAND, VILLAGE_CENTER, VILLAGE_PORT } from './world';

/** Procura um ponto determinístico com os critérios do bioma. */
function findSpot(
  rng: () => number,
  accept: (x: number, z: number, h: number, slope: number) => boolean,
  others: { x: number; z: number }[],
  minSep: number,
): { x: number; z: number } {
  const { spawn } = CONFIG.player;
  // Relaxa separação/distância do spawn se o bioma for apertado,
  // mas nunca coloca ponto de exploração de cara no nascimento.
  for (const [sepWanted, spawnWanted] of [[minSep, 43], [minSep * 0.6, 35], [24, 29]] as const) {
  let best: { x: number; z: number } | null = null;
  let bestScore = -Infinity;
  for (let i = 0; i < 6000; i++) {
    const angle = rng() * Math.PI * 2;
    const dist = 19 + Math.sqrt(rng()) * 123;
    const x = Math.cos(angle) * dist;
    const z = Math.sin(angle) * dist;
    const h = terrainHeight(x, z);
    const slope = terrainSlope(x, z);
    if (!accept(x, z, h, slope)) continue;
    const fromSpawn = Math.hypot(x - spawn.x, z - spawn.z);
    if (fromSpawn < spawnWanted) continue; // nunca de cara
    const sep = Math.min(...others.map((o) => Math.hypot(o.x - x, o.z - z)), 999);
    if (sep < sepWanted) continue;
    const score = Math.min(fromSpawn, 111) + Math.min(sep, 79);
    if (score > bestScore) {
      bestScore = score;
      best = { x, z };
    }
  }
  if (best) return best;
  }
  throw new Error('Sem ponto válido para exploração');
}

/**
 * Pontos dos três lugares, determinísticos pela seed. Exportado para
 * a vegetação nascer com clareira legível ao redor de cada um (a
 * mata não engole a cabana nem a boca da caverna).
 */
export function explorationSpots(): Record<BookSpot, { x: number; z: number }> {
  if (ACTIVE_ISLAND === 'vila') {
    // Na vila não há naufrágio/cabana/caverna nem livro novo: os
    // pontos viram só referência de clareira (praça e porto).
    return {
      naufragio: { x: VILLAGE_PORT.x, z: 80 },
      cabana: { ...VILLAGE_CENTER },
      caverna: { x: 0, z: 52 },
    };
  }
  const rng = makeRng(CONFIG.seed ^ 0xe901);
  // Costa assimétrica: naufrágio encalha em praia de areia, cabana
  // fica na mata acessível e caverna num trecho inclinado do
  // interior — nunca em costa rochosa nem parede inacessível.
  const wreck = findSpot(rng, (x, z, h, s) => {
    const coast = coastMetrics(x, z);
    return coast.sandiness > 0.55 && coast.inland > -1 && coast.inland < 10
      && h > -0.35 && h < 1.15 && s < 0.32;
  }, [], 0);
  const cabin = findSpot(rng, (x, z, h, s) => {
    const coast = coastMetrics(x, z);
    return coast.inland > 20 && h > 2 && h < 11 && s < 0.38;
  }, [wreck], 30);
  const cave = findSpot(rng, (x, z, h, s) => {
    const coast = coastMetrics(x, z);
    return coast.inland > 15 && h > 5 && s > 0.22 && s < 0.62;
  }, [wreck, cabin], 28);
  return { naufragio: wreck, cabana: cabin, caverna: cave };
}

