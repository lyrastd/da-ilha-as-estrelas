import { CONFIG } from './config';
import { clamp, fbm, lerp, smoothstep } from './noise';
import { cachedGrid } from './spatial';

/**
 * Forma da costa e campo de densidade da vegetação (pedidos do
 * Thiago): ilha assimétrica com enseadas e pontas, faixa de areia
 * larga em alguns trechos e costa rochosa sem areia em outros;
 * orla limpa de mato, faixa de transição e interior com manchas
 * densas de mata e clareiras entre elas, sem fronteira dura.
 *
 * A costa é uma curva fechada por ângulo: cada direção tem raio e
 * "arenosidade" próprios, interpolados suavemente entre pontos de
 * controle. Ângulo 0 = leste (+X), +90° = sul do spawn (+Z),
 * -90° = norte, ±180° = oeste. O sul/sudeste é baía arenosa larga;
 * nordeste e sudoeste são pontas rochosas; o oeste entra numa
 * enseada e o noroeste avança num lóbulo. `terrainHeight`
 * (island.ts) lê daqui, então malha, cor, vegetação, recursos,
 * animais e colisão enxergam a mesma costa.
 *
 * A densidade combina a distância real da costa/arenosidade com
 * ruído de baixa frequência (manchas de ~60–90 m): onde o ruído
 * sobe vira mata fechada, onde desce vira clareira. Dois ruídos
 * deslocados — um para árvores, outro para mato — fazem regiões
 * com pouca árvore mas com mato, e regiões sem quase nada.
 *
 * Tudo determinístico pela seed. O valor devolvido é a probabilidade
 * de um candidato nascer naquele ponto (0–1); quem sorteia usa
 * rejeição suave, então a contagem total não muda — só redistribui.
 */

interface CoastControl {
  /** Ângulo em graus (atan2(z,x)). */
  angle: number;
  /** Raio da linha d'água nessa direção (m). */
  radius: number;
  /** 1 = praia de areia larga; 0 = costa rochosa sem areia. */
  sandiness: number;
}

const COAST_CONTROLS: CoastControl[] = [
  { angle: -180, radius: 104, sandiness: 0.75 }, // enseada oeste
  { angle: -150, radius: 138, sandiness: 0.25 }, // lóbulo noroeste
  { angle: -120, radius: 145, sandiness: 0.45 },
  { angle: -90, radius: 131, sandiness: 0.8 }, // praia do norte
  { angle: -60, radius: 152, sandiness: 0.05 }, // ponta nordeste rochosa
  { angle: -30, radius: 141, sandiness: 0.15 },
  { angle: 0, radius: 121, sandiness: 0.55 }, // leste misto
  { angle: 30, radius: 111, sandiness: 0.95 }, // baía sudeste
  { angle: 60, radius: 128, sandiness: 1 },
  { angle: 90, radius: 125, sandiness: 1 }, // praia larga do spawn
  { angle: 120, radius: 138, sandiness: 0.35 },
  { angle: 150, radius: 128, sandiness: 0.1 }, // sudoeste rochoso
];

/** Interpola um campo dos controles da costa (Catmull-Rom periódico). */
function coastField(angle: number, field: 'radius' | 'sandiness'): number {
  const deg = ((angle * 180 / Math.PI + 180) % 360 + 360) % 360 - 180;
  const n = COAST_CONTROLS.length;
  let i = n - 1;
  for (let k = 0; k < n; k++) {
    const next = COAST_CONTROLS[(k + 1) % n];
    const nextAngle = k === n - 1 ? next.angle + 360 : next.angle;
    if (deg >= COAST_CONTROLS[k].angle && deg < nextAngle) {
      i = k;
      break;
    }
  }
  const p0 = COAST_CONTROLS[(i - 1 + n) % n][field];
  const p1 = COAST_CONTROLS[i][field];
  const p2 = COAST_CONTROLS[(i + 1) % n][field];
  const p3 = COAST_CONTROLS[(i + 2) % n][field];
  const span = 360 / n;
  const start = COAST_CONTROLS[i].angle;
  const t = clamp((deg - start) / span, 0, 1);
  const value = 0.5 * (
    2 * p1
    + (-p0 + p2) * t
    + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t * t
    + (-p0 + 3 * p1 - 3 * p2 + p3) * t * t * t
  );
  return field === 'sandiness' ? clamp(value, 0, 1) : value;
}

/** Raio da linha d'água na direção `angle` (rad, atan2(z,x)). */
export function coastRadiusAtAngle(angle: number): number {
  return coastField(angle, 'radius');
}

/** Arenosidade da costa na direção `angle`: 1 areia larga, 0 rocha. */
export function coastSandinessAtAngle(angle: number): number {
  return coastField(angle, 'sandiness');
}

/**
 * Largura da faixa de areia nessa direção (m a partir da linha
 * d'água): costa rochosa não tem areia; praia larga chega a ~18 m.
 */
export function sandWidthAtAngle(angle: number): number {
  const sandiness = coastSandinessAtAngle(angle);
  if (sandiness < 0.18) return 0;
  return lerp(2, 18, smoothstep(0.18, 1, sandiness));
}

export interface CoastMetrics {
  angle: number;
  distance: number;
  coastRadius: number;
  sandiness: number;
  sandWidth: number;
  /** Metros para dentro da linha d'água (negativo = mar). */
  inland: number;
  /** Distância normalizada pelo raio da costa nessa direção. */
  normalizedRadius: number;
}

/** Métricas da costa num ponto do mundo. */
export function coastMetrics(x: number, z: number): CoastMetrics {
  const distance = Math.hypot(x, z);
  const angle = Math.atan2(z, x);
  const coastRadius = coastRadiusAtAngle(angle);
  return {
    angle,
    distance,
    coastRadius,
    sandiness: coastSandinessAtAngle(angle),
    sandWidth: sandWidthAtAngle(angle),
    inland: coastRadius - distance,
    normalizedRadius: distance / coastRadius,
  };
}

/** Clareira forçada (spawn, naufrágio, cabana, caverna). */
export interface Clearing {
  x: number;
  z: number;
  /** Raio onde nada nasce; a borda volta suave até radius + feather. */
  radius: number;
  feather?: number;
}

/**
 * Fator de orla: 0 na praia/costa, 1 no interior. Com coordenadas,
 * lê a costa de verdade: praia larga fica aberta por toda a faixa
 * de areia (mesmo já subindo de altura), costa rochosa libera a
 * vegetação mais perto da água, atrás dos matacões. Sem
 * coordenadas, vale só a altura (compatibilidade dos testes).
 */
export function shoreFactor(height: number, x?: number, z?: number): number {
  const byHeight = smoothstep(1.15, 4.0, height);
  if (x === undefined || z === undefined) return byHeight;
  const coast = coastMetrics(x, z);
  const openBeach = coast.sandiness
    * (1 - smoothstep(coast.sandWidth * 0.55, coast.sandWidth + 12, coast.inland));
  const rockyEdge = (1 - coast.sandiness)
    * (1 - smoothstep(4, 15, coast.inland));
  return byHeight * (1 - 0.94 * openBeach) * (1 - 0.55 * rockyEdge);
}

/**
 * Fator de interior pela distância normalizada da costa assimétrica:
 * perto do centro vale ~1,3, na faixa da costa ~0,45, em qualquer
 * direção — a enseada oeste não vira "interior" só por estar a
 * 120 m do centro, nem a ponta nordeste vira perímetro vazio.
 * A orla continua limpa pelo shoreFactor.
 */
export function interiorFactor(x: number, z: number): number {
  const q = coastMetrics(x, z).normalizedRadius;
  return 0.45 + 0.85 * smoothstep(0.94, 0.48, q);
}

/**
 * Afastamento de troncos: arbusto/fonte/mato não pode sobrepor uma
 * árvore (observação do Thiago: arbusto atravessando o tronco).
 * `minDist` é a distância mínima do centro do tronco.
 */
export function clearOfTrees(
  x: number,
  z: number,
  trees: readonly { x: number; z: number; scale?: number }[],
  minDist: number,
): boolean {
  // Grade espacial (v25): só troncos da vizinhança importam.
  return !cachedGrid(trees).someNear(x, z, minDist + 0.35, (t) => {
    // Árvore maior tem tronco mais grosso: a folga acompanha.
    const effective = minDist + 0.28 * Math.max(0, (t.scale ?? 1) - 0.8);
    return Math.hypot(t.x - x, t.z - z) < effective;
  });
}

/**
 * Mancha de mata em (x,z): 0 = clareira aberta, 1 = mata fechada.
 * Ruído de baixa frequência com contraste reforçado para as regiões
 * lerem como regiões, não como salpico uniforme.
 */
export function forestPatch(x: number, z: number): number {
  const n = fbm(x * 0.0138 + 13.7, z * 0.0138 - 4.2, CONFIG.seed ^ 0xde51, 3);
  return smoothstep(0.34, 0.68, n);
}

/** Mancha de mato: ruído próprio, deslocado do das árvores. */
export function brushPatch(x: number, z: number): number {
  const n = fbm(x * 0.017 - 8.4, z * 0.017 + 11.9, CONFIG.seed ^ 0xb705, 3);
  return smoothstep(0.3, 0.7, n);
}

export function clearingFactor(x: number, z: number, clearings: readonly Clearing[]): number {
  let factor = 1;
  for (const c of clearings) {
    const dist = Math.hypot(x - c.x, z - c.z);
    const feather = c.feather ?? 5;
    factor = Math.min(factor, smoothstep(c.radius, c.radius + feather, dist));
  }
  return factor;
}

/**
 * Probabilidade de uma árvore nascer em (x,z) com altura `height`.
 * Orla quase sem árvore; interior concentra nas manchas de mata,
 * com um piso baixo para a clareira não virar deserto total.
 */
export function treeDensity(
  x: number,
  z: number,
  height: number,
  clearings: readonly Clearing[] = [],
): number {
  const patch = forestPatch(x, z);
  // Perto do pico a mata afina um pouco (alto e seco), sem zerar.
  const peakThin = 1 - 0.3 * smoothstep(13, 17, height);
  const density = shoreFactor(height, x, z) * interiorFactor(x, z)
    * (0.03 + 0.97 * Math.pow(patch, 2.2)) * peakThin;
  return clamp(density, 0, 1) * clearingFactor(x, z, clearings);
}

/**
 * Probabilidade de mato (tufos, mato baixo, arbustos, ervas, flores)
 * nascer em (x,z). Orla limpa de verdade; no interior o mato segue a
 * mancha própria e engrossa um pouco sob a mata fechada.
 */
export function brushDensity(
  x: number,
  z: number,
  height: number,
  clearings: readonly Clearing[] = [],
): number {
  const patch = brushPatch(x, z);
  const underForest = 0.75 + 0.25 * forestPatch(x, z);
  const density = shoreFactor(height, x, z) * interiorFactor(x, z)
    * (0.025 + 0.975 * Math.pow(patch, 1.6)) * underForest;
  return clamp(density, 0, 1) * clearingFactor(x, z, clearings);
}

/**
 * Densidade para fonte coletável da flora: acompanha o mato, mas com
 * piso mais alto — clareira continua tendo recurso achável, só mais
 * espaçado. Nunca trava a progressão por falta de fonte numa região.
 */
export function sourceDensity(
  x: number,
  z: number,
  height: number,
  clearings: readonly Clearing[] = [],
): number {
  // O piso vale só para a mancha: orla e clareira forçada continuam
  // valendo inteiras (fonte não nasce na praia nem dentro da cabana).
  const patch = brushPatch(x, z);
  const density = shoreFactor(height, x, z) * interiorFactor(x, z) * (0.16 + 0.84 * patch * patch);
  return clamp(density, 0, 1) * clearingFactor(x, z, clearings);
}
