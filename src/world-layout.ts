/**
 * Layout aplicado do delta do editor de mundo do Thiago
 * (Camada 7 · v30; JSON em mundo-thiago-2026-12-27.json).
 *
 * Estes números são as poses finais que ele deixou no editor
 * v29 — visual, colisão, apoio, rotas e o próprio editor leem
 * daqui, para o jogo não divergir do que ele viu. Divergências
 * declaradas da simplificação do editor:
 * - a casa no editor é a pegada 7,6×6,2 m; no jogo a varanda
 *   avança até 4,45 m do centro (antes da escala) e a horta é
 *   item próprio — centro/rotação/escala são os dele;
 * - a calçada no editor é um trecho reto; no jogo ela é uma
 *   fita flexível subdividida ao longo e através da largura,
 *   com cada vértice assentado no terreno (+0,11 m) — centro,
 *   comprimento, largura e giro são os dele (v31: a caixa
 *   plana de ~3 m era coberta pelo chão nas curvas);
 * - caixa empilhada (vila:caixa:2) guarda a altura da pilha,
 *   que o editor não mostrava; ela não foi modificada;
 * - a árvore vila:procedural:arvore:60 foi para (219,5; 337,5),
 *   fora da ilha: aplicada exatamente, ela sai da vila e do
 *   alcance normal, mantendo o índice estável do save.
 */

export interface LayoutPose {
  x: number;
  z: number;
  rot: number;
  scale: number;
}

export interface LayoutSegment {
  id: string;
  x1: number;
  z1: number;
  x2: number;
  z2: number;
  width: number;
}

/**
 * Calçada flexível (Camada 7 · v31, apontado pelo Thiago):
 * antes cada ~3 m era uma caixa plana com o topo na altura do
 * centro do trecho — onde o terreno curvava para cima dentro
 * da caixa (ao longo ou através da largura), o chão cobria a
 * calçada. Agora a calçada é uma fita: grade de vértices a
 * cada ~0,6 m ao longo e ~0,55 m através, cada vértice com o
 * topo no terreno daquele ponto + SIDEWALK_LIFT. Visual e
 * apoio leem a MESMA grade (interpolação triangular idêntica),
 * então o pé pisa exatamente na superfície desenhada e ela
 * nunca fica enterrada na curvatura.
 */
export const SIDEWALK_LIFT = 0.11;
export const SIDEWALK_ALONG_STEP = 0.6;
export const SIDEWALK_ACROSS_STEP = 0.55;

export interface SidewalkGridPoint {
  x: number;
  y: number;
  z: number;
}

export interface SidewalkGrid {
  segment: LayoutSegment;
  length: number;
  /** Direção unitária do trecho (x1,z1) → (x2,z2). */
  dirX: number;
  dirZ: number;
  /** Perpendicular unitária (lado positivo da largura). */
  perpX: number;
  perpZ: number;
  alongSteps: number;
  acrossSteps: number;
  /** Grade [linha ao longo][coluna através], topo da fita. */
  points: SidewalkGridPoint[][];
}

/** Monta a grade da fita lendo a altura real do terreno. */
export function sidewalkGrid(
  segment: LayoutSegment,
  heightAt: (x: number, z: number) => number,
): SidewalkGrid {
  const dx = segment.x2 - segment.x1;
  const dz = segment.z2 - segment.z1;
  const length = Math.max(0.001, Math.hypot(dx, dz));
  const dirX = dx / length;
  const dirZ = dz / length;
  const perpX = -dirZ;
  const perpZ = dirX;
  const alongSteps = Math.max(
    1, Math.ceil(length / SIDEWALK_ALONG_STEP),
  );
  const acrossSteps = Math.max(
    1, Math.ceil(segment.width / SIDEWALK_ACROSS_STEP),
  );
  const points: SidewalkGridPoint[][] = [];
  for (let i = 0; i <= alongSteps; i++) {
    const along = (i / alongSteps) * length;
    const row: SidewalkGridPoint[] = [];
    for (let j = 0; j <= acrossSteps; j++) {
      const across = (j / acrossSteps - 0.5) * segment.width;
      const x = segment.x1 + dirX * along + perpX * across;
      const z = segment.z1 + dirZ * along + perpZ * across;
      row.push({ x, y: heightAt(x, z) + SIDEWALK_LIFT, z });
    }
    points.push(row);
  }
  return {
    segment, length, dirX, dirZ, perpX, perpZ,
    alongSteps, acrossSteps, points,
  };
}

/**
 * Topo da fita em (x,z) pela grade pré-montada, ou null fora
 * do trecho. A interpolação é a dos triângulos desenhados
 * (diagonal de (i,j) para (i+1,j+1) em cada célula).
 */
export function sidewalkGridHeightAt(
  grid: SidewalkGrid, x: number, z: number,
): number | null {
  const relX = x - grid.segment.x1;
  const relZ = z - grid.segment.z1;
  const half = grid.segment.width / 2;
  const alongRaw = relX * grid.dirX + relZ * grid.dirZ;
  const acrossRaw = relX * grid.perpX + relZ * grid.perpZ;
  if (alongRaw < -1e-6 || alongRaw > grid.length + 1e-6
    || acrossRaw < -half - 1e-6 || acrossRaw > half + 1e-6) {
    return null;
  }
  const along = Math.min(grid.length, Math.max(0, alongRaw));
  const across = Math.min(half, Math.max(-half, acrossRaw));
  const u = Math.min(
    grid.alongSteps - 1e-9, (along / grid.length) * grid.alongSteps,
  );
  const v = Math.min(
    grid.acrossSteps - 1e-9,
    ((across + half) / grid.segment.width) * grid.acrossSteps,
  );
  const i = Math.floor(u);
  const j = Math.floor(v);
  const fu = u - i;
  const fv = v - j;
  const a = grid.points[i][j].y;
  const b = grid.points[i + 1][j].y;
  const c = grid.points[i][j + 1].y;
  const d = grid.points[i + 1][j + 1].y;
  // Triângulos (a,b,d) e (a,d,c): a mesma diagonal do desenho.
  return fu >= fv
    ? a + (b - a) * fu + (d - b) * fv
    : a + (d - c) * fu + (c - a) * fv;
}

/**
 * Disco flexível da praça (v31): o cilindro plano antigo tinha
 * o topo na altura do centro +0,12 — na borda o terreno sobe
 * até ~0,28 m acima disso e cobria a praça (e a calçada
 * central que a cruza). Grade radial (anéis × setores) com
 * cada vértice no terreno + lift, igual à fita da calçada;
 * apoio interpola os mesmos triângulos desenhados.
 */
export interface DiscGrid {
  cx: number;
  cz: number;
  radius: number;
  ringSteps: number;
  sectors: number;
  centerY: number;
  /** Anéis 1..ringSteps, cada um com `sectors` vértices. */
  rings: SidewalkGridPoint[][];
}

export function discGrid(
  cx: number, cz: number, radius: number,
  heightAt: (x: number, z: number) => number,
  lift = 0.12,
): DiscGrid {
  const ringSteps = Math.max(1, Math.ceil(radius / 0.6));
  const sectors = 56;
  const rings: SidewalkGridPoint[][] = [];
  for (let ring = 1; ring <= ringSteps; ring++) {
    const r = (ring / ringSteps) * radius;
    const row: SidewalkGridPoint[] = [];
    for (let s = 0; s < sectors; s++) {
      const angle = (s / sectors) * Math.PI * 2;
      const x = cx + Math.cos(angle) * r;
      const z = cz + Math.sin(angle) * r;
      row.push({ x, y: heightAt(x, z) + lift, z });
    }
    rings.push(row);
  }
  return {
    cx, cz, radius, ringSteps, sectors,
    centerY: heightAt(cx, cz) + lift, rings,
  };
}

/** Topo do disco em (x,z), ou null fora do raio. */
export function discGridHeightAt(
  grid: DiscGrid, x: number, z: number,
): number | null {
  const dx = x - grid.cx;
  const dz = z - grid.cz;
  const dist = Math.hypot(dx, dz);
  if (dist > grid.radius + 1e-6) return null;
  if (dist < 1e-9) return grid.centerY;
  let angle = Math.atan2(dz, dx);
  if (angle < 0) angle += Math.PI * 2;
  const sectorFloat = (angle / (Math.PI * 2)) * grid.sectors;
  const sector = Math.floor(sectorFloat) % grid.sectors;
  const next = (sector + 1) % grid.sectors;
  const ringFloat = Math.min(
    grid.ringSteps - 1e-9, (dist / grid.radius) * grid.ringSteps,
  );
  const ring = Math.floor(ringFloat);
  // Triângulo desenhado que contém o ponto, interpolado por
  // baricentro no plano — apoio e desenho são a mesma malha.
  const center = { x: grid.cx, y: grid.centerY, z: grid.cz };
  const innerA = ring === 0 ? center : grid.rings[ring - 1][sector];
  const innerB = ring === 0 ? center : grid.rings[ring - 1][next];
  const outerA = grid.rings[ring][sector];
  const outerB = grid.rings[ring][next];
  const barycentric = (
    a: SidewalkGridPoint, b: SidewalkGridPoint, c: SidewalkGridPoint,
  ): number | null => {
    const denom = (b.z - c.z) * (a.x - c.x)
      + (c.x - b.x) * (a.z - c.z);
    if (Math.abs(denom) < 1e-12) return null;
    const wa = ((b.z - c.z) * (x - c.x)
      + (c.x - b.x) * (z - c.z)) / denom;
    const wb = ((c.z - a.z) * (x - c.x)
      + (a.x - c.x) * (z - c.z)) / denom;
    const wc = 1 - wa - wb;
    if (wa < -1e-6 || wb < -1e-6 || wc < -1e-6) return null;
    return wa * a.y + wb * b.y + wc * c.y;
  };
  // Ponto sobre o arco entre vértices cai fora do triângulo
  // desenhado (corda): interpola polar em vez de cair para o
  // centro/borda, que afundaria o pé na divisa dos anéis.
  const sectorFrac = sectorFloat - Math.floor(sectorFloat);
  const ringFrac = ringFloat - ring;
  const lerp = (a: number, b: number, t: number): number =>
    a + (b - a) * t;
  const polar = lerp(
    ring === 0 ? grid.centerY : lerp(innerA.y, innerB.y, sectorFrac),
    lerp(outerA.y, outerB.y, sectorFrac),
    ringFrac,
  );
  if (ring === 0) {
    return barycentric(center, outerA, outerB) ?? polar;
  }
  // Quad do anel com diagonal innerA→outerB (a do desenho).
  return barycentric(innerA, outerA, outerB)
    ?? barycentric(innerA, outerB, innerB)
    ?? polar;
}

/** Calçadas finais da vila (movidas as dele, excluídos atalhos
 * e caminhos das casas 1/4/8/9; casa-2 ficou como estava). */
export const VILLAGE_SIDEWALKS: LayoutSegment[] = [
  { id: 'vila:calcada:porto-praca', x1: -1.5, z1: 62, x2: -1.5, z2: 20, width: 3.4 },
  { id: 'vila:calcada:rua-leste-oeste', x1: -22, z1: 38.5, x2: 26, z2: 38.5, width: 2.6 },
  { id: 'vila:calcada:casa-0', x1: -18.889, z1: 24.205, x2: -4.111, z2: 30.795, width: 1.7 },
  // Casa 2 mudou de lugar/giro, mas o caminho dela não entrou
  // no delta: fica o trecho antigo porta→praça, como ele deixou.
  { id: 'vila:calcada:casa-2', x1: -15.753, z1: 56.867, x2: 0, z2: 34, width: 1.7 },
  { id: 'vila:calcada:casa-3', x1: 14.949, z1: 17.597, x2: 6.051, z2: 32.403, width: 1.7 },
  { id: 'vila:calcada:casa-5', x1: 13.81, z1: 53.909, x2: -1.81, z2: 32.091, width: 1.7 },
  { id: 'vila:calcada:casa-6', x1: -9.99, z1: 9.325, x2: -2.01, z2: 27.675, width: 1.7 },
  { id: 'vila:calcada:casa-7', x1: 6.981, z1: 8.809, x2: 3.019, z2: 29.191, width: 1.7 },
];

/** Hortas finais: 2/4/5/8 nas poses dele, separadas da casa;
 * as demais seguem ao lado da sala como na v27. */
export const VILLAGE_GARDENS: LayoutPose[] = [
  { x: -21.042, z: 25.83, rot: 0.55, scale: 1.05 },
  { x: -20.662, z: 31.771, rot: 1.25, scale: 0.95 },
  { x: -19, z: 45.5, rot: 0.2, scale: 1.12 },
  { x: 20.802, z: 23.648, rot: -0.55, scale: 1 },
  { x: 23.5, z: 42.5, rot: -1.4312, scale: 1.08 },
  { x: 10.5, z: 55, rot: 0.6807, scale: 0.92 },
  { x: -12.297, z: 12.183, rot: 0.12, scale: 0.9 },
  { x: 13.975, z: 11.46, rot: -0.14, scale: 1.02 },
  { x: -27.5, z: 27, rot: 0.9, scale: 0.88 },
  { x: 32.064, z: 21.769, rot: -0.9, scale: 0.94 },
];

/** Bancas finais (0 ficou; 1/2/3 nas poses dele). */
export const VILLAGE_STALLS: LayoutPose[] = [
  { x: -5.5, z: 29, rot: 0.5, scale: 1 },
  { x: 8.5, z: 34.5, rot: -1.501, scale: 1 },
  { x: -8.5, z: 34.5, rot: 1.501, scale: 1 },
  { x: 2, z: 42, rot: -3.0194, scale: 1 },
];

/** Postes finais (1/3/4/5 movidos por ele). */
export const VILLAGE_LAMPS: Array<{ x: number; z: number }> = [
  { x: -7, z: 27 },
  { x: 6, z: 29 },
  { x: -7, z: 42 },
  { x: 7, z: 41.5 },
  { x: 1.5, z: 60.5 },
  { x: -3, z: 60 },
];

/** Caixas do porto finais; `y` é a altura da pilha (a 2 fica
 * sobre as outras, como já era — o editor não mostrava). */
export const VILLAGE_CRATES: Array<{
  x: number; z: number; rot: number; y: number;
}> = [
  { x: -4, z: 71, rot: -1.14, y: 0 },
  { x: -4, z: 74.5, rot: -1.14, y: 0 },
  { x: -3.7, z: 72.6, rot: -1.11, y: 0.95 },
  { x: 3.9, z: 74, rot: 1.17, y: 0 },
  { x: 5.5, z: 73.5, rot: 1.23, y: 0 },
  { x: -4.5, z: 69.5, rot: -1.2, y: 0 },
];

/** Barris finais (2/3 saíram do píer para a margem, como ele
 * deixou — assentam no terreno, não no convés). */
export const VILLAGE_BARRELS: Array<{ x: number; z: number }> = [
  { x: 4.2, z: 70 },
  { x: 4.9, z: 71.2 },
  { x: -3.5, z: 67 },
  { x: 4.5, z: 68.5 },
];

/** Vagas finais dos navios importados duplicados. */
export const VILLAGE_SHIP_BERTHS = [
  { x: -8.5, z: 93, tankX: -5.4, tankZ: 93 },
  { x: 8, z: 93, tankX: 5.4, tankZ: 93 },
] as const;

/** Vagas antigas (v29), para migrar só o casco ainda atracado
 * nelas — navio que o jogador já navegou não é teleportado. */
export const VILLAGE_SHIP_OLD_BERTHS = [
  { x: -8.2, z: 90 },
  { x: 8.2, z: 84 },
] as const;

/**
 * Árvores procedurais da vila movidas por ele, pelo índice
 * estável do sorteio. A geração continua com as clareiras da
 * v29 (senão todos os índices mudariam); só estas quatro
 * mudam de lugar depois do sorteio, com fonte/colisor/save
 * acompanhando o mesmo índice.
 */
export const VILLAGE_TREE_OVERRIDES: Record<number, { x: number; z: number }> = {
  11: { x: 17, z: 34 },
  49: { x: 22.5, z: 16 },
  56: { x: 0, z: 11 },
  60: { x: 219.5, z: 337.5 },
};

/** Ruína de casa adicionada por ele na ilha de origem. */
export const ORIGIN_RUIN = {
  id: 'novo-origem-2', x: 14.5, z: -8.5, rot: 0, scale: 1,
} as const;

/**
 * Clareiras da geração procedural congeladas nas casas da v29:
 * mudar a clareira res-sortearia árvores/pedras e quebraria os
 * índices estáveis que o delta (e o save) usam. A casa nova
 * pode ficar perto de árvore antiga — quem ele moveu, moveu;
 * o resto da mata continua onde a semente pôs.
 */
export const VILLAGE_CLEARING_HOUSES = [
  { x: -16, z: 22, scale: 1.05 },
  { x: -23, z: 37, scale: 0.95 },
  { x: -15, z: 51, scale: 1.12 },
  { x: 16, z: 20, scale: 1.0 },
  { x: 24, z: 36, scale: 1.08 },
  { x: 15, z: 51, scale: 0.92 },
  { x: -7, z: 11, scale: 0.9 },
  { x: 8, z: 10, scale: 1.02 },
  { x: -29, z: 17, scale: 0.88 },
  { x: 29, z: 17, scale: 0.94 },
] as const;
