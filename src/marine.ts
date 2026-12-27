import { clamp, fbm, lerp, makeRng } from './noise';
import { SimScheduler } from './simtick';

/**
 * Vida marinha (Camada 7 · v6) — simulação pura, sem Three.js.
 *
 * Otimização é o desenho, não remendo: colunas SoA em typed
 * arrays (posição, rumo, profundidade, suspeita, estado), tick
 * por distância com o mesmo agendador dos bichos de terra
 * (perto tempo real, longe espaçado com dt acumulado — mesma
 * velocidade média), cardume pensado pelo centro (membro segue
 * vaga própria, sem O(n²) de vizinhos) e predador varrendo
 * presas poucas vezes por segundo. Quem desenha (marineview)
 * só escreve matriz de quem está dentro do raio de streaming.
 *
 * Comportamento coerente com o resto do jogo: percepção como
 * processo (suspeita acumula conforme distância/velocidade do
 * que assusta, temperamento decide o limiar, alarme espalha no
 * cardume), profundidade por espécie entre superfície e leito,
 * maior comendo menor com saciedade, e rumo próprio de cada
 * grupo/bicho — nada de teleporte nem fuga sem perceber.
 */

export type MarineShape =
  | 'pequeno' | 'palhaco' | 'disco' | 'robusto' | 'longo'
  | 'tubarao' | 'arraia' | 'medusa';

export interface MarineSpecies {
  id: string;
  nome: string;
  shape: MarineShape;
  /** Grupos (cardumes/pares) e tamanho de cada um; 1 = sozinho. */
  groups: number;
  groupSize: number;
  /** Comprimento do corpo (m), faixa sorteada por indivíduo. */
  size: [number, number];
  /** Velocidade de cruzeiro (m/s). */
  speed: number;
  /** Faixa de profundidade abaixo da superfície (m). */
  depth: [number, number];
  /** Folga mínima acima do leito (m). */
  clearance: number;
  /** Come presas de até este comprimento (m); 0 = não preda. */
  eatsUpTo: number;
  /** É presa de quem come (pequeno em cardume). */
  prey: boolean;
  /** Raio de percepção do jogador/predador (m). */
  perception: number;
  /** Paleta de cores do corpo (variação por indivíduo). */
  colors: number[];
  /** Raio de desenho/streaming do arquétipo (m). */
  drawRadius: number;
}

export const MARINE_SPECIES: MarineSpecies[] = [
  {
    id: 'sardinha', nome: 'Sardinha', shape: 'pequeno',
    groups: 3, groupSize: 22, size: [0.22, 0.34], speed: 1.15,
    depth: [0.7, 4.5], clearance: 0.5, eatsUpTo: 0, prey: true,
    perception: 9, drawRadius: 58,
    colors: [0xb8c9d4, 0x9fb6c6, 0xc7d5dd, 0x8fa9bd],
  },
  {
    id: 'castanhola', nome: 'Castanhola', shape: 'pequeno',
    groups: 2, groupSize: 18, size: [0.16, 0.26], speed: 0.95,
    depth: [1.2, 6], clearance: 0.45, eatsUpTo: 0, prey: true,
    perception: 8, drawRadius: 55,
    colors: [0x2fa8a0, 0x35b5a8, 0x27918e, 0x3fc2b2],
  },
  {
    id: 'anthias', nome: 'Anthias', shape: 'pequeno',
    groups: 2, groupSize: 16, size: [0.15, 0.24], speed: 0.9,
    depth: [2, 7.5], clearance: 0.5, eatsUpTo: 0, prey: true,
    perception: 8, drawRadius: 55,
    colors: [0xf28bb4, 0xf6a15c, 0xef7fa8, 0xf9b26b],
  },
  {
    id: 'palhaco', nome: 'Peixe-palhaço', shape: 'palhaco',
    groups: 4, groupSize: 3, size: [0.14, 0.2], speed: 0.55,
    depth: [1, 4], clearance: 0.35, eatsUpTo: 0, prey: true,
    perception: 6, drawRadius: 50,
    colors: [0xffffff, 0xfff2e6, 0xffe9d6],
  },
  {
    id: 'cirurgiao', nome: 'Peixe-cirurgião', shape: 'disco',
    groups: 2, groupSize: 6, size: [0.3, 0.42], speed: 0.85,
    depth: [1.5, 6.5], clearance: 0.5, eatsUpTo: 0, prey: true,
    perception: 9, drawRadius: 60,
    colors: [0xffffff, 0xeaf2ff, 0xdfeaff],
  },
  {
    id: 'garoupa', nome: 'Garoupa', shape: 'robusto',
    groups: 4, groupSize: 1, size: [0.8, 1.15], speed: 0.8,
    depth: [2.5, 9], clearance: 0.55, eatsUpTo: 0.3, prey: false,
    perception: 11, drawRadius: 70,
    colors: [0x8a6b4a, 0x7a5f42, 0x96754f, 0x6e5638],
  },
  {
    id: 'barracuda', nome: 'Barracuda', shape: 'longo',
    groups: 5, groupSize: 1, size: [0.62, 0.88], speed: 1.5,
    depth: [1, 6], clearance: 0.7, eatsUpTo: 0.36, prey: false,
    perception: 14, drawRadius: 78,
    colors: [0xaebfc6, 0x9db2ba, 0xbccdd2],
  },
  {
    id: 'tubarao', nome: 'Tubarão', shape: 'tubarao',
    groups: 2, groupSize: 1, size: [1.45, 1.85], speed: 1.7,
    depth: [2.5, 10], clearance: 1.1, eatsUpTo: 0.45, prey: false,
    perception: 20, drawRadius: 95,
    colors: [0xffffff, 0xeef3f6],
  },
  {
    id: 'arraia', nome: 'Arraia', shape: 'arraia',
    groups: 3, groupSize: 1, size: [0.78, 1.12], speed: 0.95,
    depth: [1.5, 9], clearance: 0.4, eatsUpTo: 0, prey: false,
    perception: 10, drawRadius: 75,
    colors: [0x8d8272, 0x7c7264, 0x9a8d78],
  },
  {
    id: 'medusa', nome: 'Água-viva', shape: 'medusa',
    groups: 14, groupSize: 1, size: [0.35, 0.65], speed: 0.28,
    depth: [0.6, 5], clearance: 0.8, eatsUpTo: 0, prey: false,
    perception: 3, drawRadius: 60,
    colors: [0xf3c6dd, 0xc9d8f5, 0xf7e3b8, 0xd9c6f2],
  },
];

export const MARINE_COUNT = MARINE_SPECIES.reduce(
  (sum, s) => sum + s.groups * s.groupSize, 0,
);

export type MarineEventType = 'cardume' | 'tubarao' | 'predacao' | 'fuga';
export interface MarineEvent {
  type: MarineEventType;
  x: number; y: number; z: number;
}

export interface MarinePlayer {
  x: number; y: number; z: number;
  /** Velocidade do jogador (m/s) — rápido assusta, devagar não. */
  speed: number;
  /** Olho abaixo da superfície. */
  submerged: boolean;
}

const STATE_CRUISE = 0;
const STATE_FLEE = 1;
const STATE_HUNT = 2;
const STATE_EATEN = 3;

interface Group {
  species: number;
  centerX: number; centerY: number; centerZ: number;
  heading: number;
  depthTarget: number;
  phase: number;
  members: number[];
  /** Âncora de recife (palhaço/cirurgião giram em volta dela). */
  anchorX: number; anchorZ: number;
  anchored: boolean;
  alert: number;
}

function angleDelta(a: number, b: number): number {
  let d = (a - b) % (Math.PI * 2);
  if (d > Math.PI) d -= Math.PI * 2;
  if (d < -Math.PI) d += Math.PI * 2;
  return d;
}

/**
 * Ponto de habitat: anel ao redor da ilha onde o leito está na
 * profundidade pedida. Amostra determinística com tentativas —
 * mesmo seed, mesmo mar.
 */
function habitatPoint(
  rng: () => number,
  depthAt: (x: number, z: number) => number,
  minDepth: number,
  maxDepth: number,
): { x: number; z: number; depth: number } {
  let best = { x: 0, z: 120, depth: 4 };
  let bestScore = Infinity;
  for (let tries = 0; tries < 90; tries++) {
    const angle = rng() * Math.PI * 2;
    const radius = 58 + rng() * 95;
    const x = Math.sin(angle) * radius;
    const z = Math.cos(angle) * radius;
    const depth = -depthAt(x, z);
    if (depth < minDepth || depth > maxDepth) {
      const score = Math.abs(depth - (minDepth + maxDepth) / 2);
      if (score < bestScore) {
        bestScore = score;
        best = { x, z, depth };
      }
      continue;
    }
    return { x, z, depth };
  }
  return best;
}

export class MarineSim {
  readonly count = MARINE_COUNT;
  // Colunas SoA lidas pela vista (marineview) sem alocar.
  readonly x = new Float32Array(MARINE_COUNT);
  readonly y = new Float32Array(MARINE_COUNT);
  readonly z = new Float32Array(MARINE_COUNT);
  readonly heading = new Float32Array(MARINE_COUNT);
  readonly pitch = new Float32Array(MARINE_COUNT);
  readonly roll = new Float32Array(MARINE_COUNT);
  readonly size = new Float32Array(MARINE_COUNT);
  /** 0..1 crescimento ao (re)nascer — vista escala por ele. */
  readonly grow = new Float32Array(MARINE_COUNT).fill(1);
  readonly speciesOf = new Uint8Array(MARINE_COUNT);
  readonly colorOf = new Uint8Array(MARINE_COUNT);
  readonly state = new Uint8Array(MARINE_COUNT);

  private readonly suspicion = new Float32Array(MARINE_COUNT);
  private readonly temperament = new Float32Array(MARINE_COUNT);
  private readonly stateT = new Float32Array(MARINE_COUNT);
  private readonly phase = new Float32Array(MARINE_COUNT);
  private readonly slotAngle = new Float32Array(MARINE_COUNT);
  private readonly slotRadius = new Float32Array(MARINE_COUNT);
  private readonly slotY = new Float32Array(MARINE_COUNT);
  private readonly groupOf = new Int16Array(MARINE_COUNT).fill(-1);
  private readonly satiation = new Float32Array(MARINE_COUNT);
  private readonly targetOf = new Int16Array(MARINE_COUNT).fill(-1);
  private readonly scanT = new Float32Array(MARINE_COUNT);

  private readonly groups: Group[] = [];
  private readonly scheduler = new SimScheduler(MARINE_COUNT);
  private readonly depthAt: (x: number, z: number) => number;
  private readonly rng: () => number;
  private time = 0;
  private sharkCueT = 0;
  private schoolCueT = 0;
  private fleeCueT = 0;
  private readonly predatorIndices: number[] = [];

  readonly events: MarineEvent[] = [];
  eatenTotal = 0;
  fleeTotal = 0;
  /** Ticks individuais executados (bancada de custo). */
  ticksRun = 0;

  constructor(
    seed: number,
    depthAt: (x: number, z: number) => number,
  ) {
    this.depthAt = depthAt;
    this.rng = makeRng(seed ^ 0x6d617269);
    let index = 0;
    MARINE_SPECIES.forEach((species, speciesIndex) => {
      for (let g = 0; g < species.groups; g++) {
        const home = habitatPoint(
          this.rng, depthAt,
          Math.max(1.1, species.depth[0] + 0.6),
          species.depth[1] + 3.5,
        );
        const anchored = species.id === 'palhaco'
          || species.id === 'cirurgiao';
        const group: Group = {
          species: speciesIndex,
          centerX: home.x,
          centerY: -clamp(
            (species.depth[0] + species.depth[1]) / 2,
            0.6, Math.max(0.7, home.depth - species.clearance),
          ),
          centerZ: home.z,
          heading: this.rng() * Math.PI * 2,
          depthTarget: (species.depth[0] + species.depth[1]) / 2,
          phase: this.rng() * Math.PI * 2,
          members: [],
          anchorX: home.x,
          anchorZ: home.z,
          anchored,
          alert: 0,
        };
        for (let m = 0; m < species.groupSize; m++) {
          const i = index++;
          group.members.push(i);
          this.groupOf[i] = this.groups.length;
          this.speciesOf[i] = speciesIndex;
          this.colorOf[i] = Math.floor(
            this.rng() * species.colors.length,
          );
          this.size[i] = lerp(species.size[0], species.size[1], this.rng());
          this.temperament[i] = 0.65 + this.rng() * 0.9;
          this.phase[i] = this.rng() * Math.PI * 2;
          // Vaga no cardume: elipse alongada no rumo, camadas em Y.
          this.slotAngle[i] = this.rng() * Math.PI * 2;
          this.slotRadius[i] = species.groupSize > 1
            ? 0.5 + Math.sqrt(this.rng()) * (1.1 + species.groupSize * 0.09)
            : 0;
          this.slotY[i] = (this.rng() - 0.5) * 1.1;
          this.x[i] = home.x + (this.rng() - 0.5) * 3;
          this.z[i] = home.z + (this.rng() - 0.5) * 3;
          this.y[i] = group.centerY + this.slotY[i];
          this.heading[i] = group.heading;
          this.satiation[i] = 20 + this.rng() * 70;
          if (species.eatsUpTo > 0) this.predatorIndices.push(i);
        }
        this.groups.push(group);
      }
    });
  }

  aliveCount(): number {
    let alive = 0;
    for (let i = 0; i < this.count; i++) {
      if (this.state[i] !== STATE_EATEN) alive++;
    }
    return alive;
  }

  /** Centro de um cardume (bancada/teste de coesão). */
  groupCenter(groupIndex: number): { x: number; y: number; z: number } {
    const g = this.groups[groupIndex];
    return { x: g.centerX, y: g.centerY, z: g.centerZ };
  }

  groupCount(): number {
    return this.groups.length;
  }

  /** Bancada: fome imediata de um predador da espécie. */
  makeHungry(speciesId: string): number {
    let n = 0;
    for (let i = 0; i < this.count; i++) {
      if (MARINE_SPECIES[this.speciesOf[i]].id === speciesId) {
        this.satiation[i] = 0;
        n++;
      }
    }
    return n;
  }

  update(dt: number, player: MarinePlayer): void {
    if (dt <= 0) return;
    this.time += dt;
    this.sharkCueT = Math.max(0, this.sharkCueT - dt);
    this.schoolCueT = Math.max(0, this.schoolCueT - dt);
    this.fleeCueT = Math.max(0, this.fleeCueT - dt);
    for (const group of this.groups) this.updateGroup(group, dt, player);
    for (let i = 0; i < this.count; i++) {
      const dx = this.x[i] - player.x;
      const dz = this.z[i] - player.z;
      const dist = Math.hypot(dx, dz);
      const urgent = this.state[i] === STATE_FLEE
        || this.state[i] === STATE_HUNT
        || dist < 22;
      const simDt = this.scheduler.tick(i, dt, dist, urgent);
      if (simDt <= 0) continue;
      this.ticksRun++;
      this.updateCreature(i, simDt, player, dist);
    }
  }

  private updateGroup(group: Group, dt: number, player: MarinePlayer): void {
    const species = MARINE_SPECIES[group.species];
    group.alert = Math.max(0, group.alert - dt * 0.25);
    // Centro pensa no tick do grupo: longe, passos maiores.
    const distPlayer = Math.hypot(
      group.centerX - player.x, group.centerZ - player.z,
    );
    const step = distPlayer < 60 ? dt : Math.min(dt * 4, 0.4);
    if (distPlayer >= 60 && (this.time * 2.5 + group.phase) % 1 > dt * 2.5) {
      return;
    }
    if (group.anchored) {
      // Recife: gira devagar em volta da âncora, sem ir embora.
      const angle = this.time * 0.14 + group.phase;
      const radius = species.id === 'palhaco' ? 1.6 : 4.2;
      group.centerX = group.anchorX + Math.sin(angle) * radius;
      group.centerZ = group.anchorZ + Math.cos(angle) * radius;
      group.heading = angle + Math.PI / 2;
    } else if (species.groupSize > 1) {
      // Cardume em rumo próprio: curva lenta por ruído do tempo,
      // desvia da costa rasa e do fundo aberto demais.
      const turn = Math.sin(this.time * 0.07 + group.phase) * 0.16
        + Math.sin(this.time * 0.023 + group.phase * 2.7) * 0.1;
      group.heading += turn * step;
      const aheadX = group.centerX + Math.sin(group.heading) * 14;
      const aheadZ = group.centerZ + Math.cos(group.heading) * 14;
      const aheadDepth = -this.depthAt(aheadX, aheadZ);
      if (aheadDepth < species.depth[0] + 0.8) {
        // Costa à frente: vira para o largo (longe do centro).
        const outward = Math.atan2(group.centerX, group.centerZ);
        group.heading += angleDelta(outward, group.heading) * step * 0.9;
      } else if (aheadDepth > 13.5) {
        const inward = Math.atan2(-group.centerX, -group.centerZ);
        group.heading += angleDelta(inward, group.heading) * step * 0.5;
      }
      const speed = species.speed * (1 + group.alert * 0.9);
      group.centerX += Math.sin(group.heading) * speed * step;
      group.centerZ += Math.cos(group.heading) * speed * step;
    }
    // Profundidade do centro oscila devagar dentro da faixa.
    const mid = (species.depth[0] + species.depth[1]) / 2;
    const amp = (species.depth[1] - species.depth[0]) / 2;
    group.depthTarget = mid
      + Math.sin(this.time * 0.05 + group.phase) * amp * 0.8;
    const seabed = this.depthAt(group.centerX, group.centerZ);
    const targetY = clamp(
      -group.depthTarget, seabed + species.clearance + 0.4, -0.55,
    );
    group.centerY += (targetY - group.centerY) * Math.min(1, step * 0.5);
    // Som do cardume passando: só submerso e perto, com respiro.
    if (species.groupSize >= 12 && player.submerged
      && distPlayer < 16 && this.schoolCueT <= 0) {
      this.schoolCueT = 14;
      this.events.push({
        type: 'cardume',
        x: group.centerX, y: group.centerY, z: group.centerZ,
      });
    }
  }

  private updateCreature(
    i: number, dt: number, player: MarinePlayer, distPlayer: number,
  ): void {
    const species = MARINE_SPECIES[this.speciesOf[i]];
    const group = this.groups[this.groupOf[i]];
    this.stateT[i] += dt;
    this.grow[i] = Math.min(1, this.grow[i] + dt * 0.5);

    if (this.state[i] === STATE_EATEN) {
      // Recicla longe do olho: volta ao cardume depois do tempo,
      // nunca nascendo na frente do jogador.
      if (this.stateT[i] > 18 && distPlayer > 26) {
        this.state[i] = STATE_CRUISE;
        this.stateT[i] = 0;
        this.grow[i] = 0.15;
        this.x[i] = group.centerX;
        this.y[i] = group.centerY;
        this.z[i] = group.centerZ;
      }
      return;
    }

    // --- Percepção como processo ---------------------------------
    // Suspeita acumula com proximidade e velocidade de quem
    // assusta; parado/devagar quase não assusta. Limiar pelo
    // temperamento: medroso dispara cedo, calmo aguenta.
    let threatX = 0;
    let threatZ = 0;
    let threat = 0;
    if (species.prey || species.shape === 'arraia') {
      const playerThreat = this.threatFrom(
        i, player.x, player.z, distPlayer,
        player.submerged || player.y < 1.2 ? player.speed : 0,
        species.perception,
      );
      if (playerThreat > 0) {
        threat = playerThreat;
        threatX = player.x;
        threatZ = player.z;
      }
      // Predador próximo também entra na percepção da presa.
      for (const j of this.predatorIndices) {
        if (this.state[j] === STATE_EATEN) continue;
        const dx = this.x[j] - this.x[i];
        const dz = this.z[j] - this.z[i];
        const d = Math.hypot(dx, dz);
        if (d > species.perception + 4) continue;
        const hunting = this.state[j] === STATE_HUNT;
        const t = this.threatFrom(
          i, this.x[j], this.z[j], d,
          hunting ? 3.2 : 0.55,
          hunting ? species.perception + 4 : species.perception * 0.72,
        );
        if (t > threat) {
          threat = t;
          threatX = this.x[j];
          threatZ = this.z[j];
        }
      }
    }
    if (threat > 0) {
      this.suspicion[i] += threat * dt / this.temperament[i];
    } else {
      this.suspicion[i] = Math.max(0, this.suspicion[i] - dt * 0.35);
    }
    if (this.suspicion[i] >= 1 && this.state[i] !== STATE_FLEE) {
      this.state[i] = STATE_FLEE;
      this.stateT[i] = 0;
      this.fleeTotal++;
      // Alarme espalha no cardume: vizinhos ficam de orelha em pé.
      group.alert = Math.min(1, group.alert + 0.55);
      for (const mate of group.members) {
        if (mate !== i) {
          this.suspicion[mate] = Math.max(this.suspicion[mate], 0.55);
        }
      }
      if (distPlayer < 20 && this.fleeCueT <= 0) {
        this.fleeCueT = 7;
        this.events.push({
          type: 'fuga', x: this.x[i], y: this.y[i], z: this.z[i],
        });
      }
    }
    if (this.state[i] === STATE_FLEE && this.stateT[i] > 1.6) {
      this.state[i] = STATE_CRUISE;
      this.suspicion[i] = 0.25;
    }

    // --- Predação --------------------------------------------------
    if (species.eatsUpTo > 0) {
      this.satiation[i] = Math.max(0, this.satiation[i] - dt);
      this.scanT[i] -= dt;
      if (this.state[i] !== STATE_HUNT && this.satiation[i] <= 0
        && this.scanT[i] <= 0) {
        this.scanT[i] = 0.6;
        const prey = this.findPrey(i, species);
        if (prey >= 0) {
          this.state[i] = STATE_HUNT;
          this.stateT[i] = 0;
          this.targetOf[i] = prey;
        }
      }
      if (this.state[i] === STATE_HUNT) {
        const prey = this.targetOf[i];
        if (prey < 0 || this.state[prey] === STATE_EATEN
          || this.stateT[i] > 10) {
          this.state[i] = STATE_CRUISE;
          this.targetOf[i] = -1;
          this.satiation[i] = Math.max(this.satiation[i], 6);
        } else {
          const dx = this.x[prey] - this.x[i];
          const dy = this.y[prey] - this.y[i];
          const dz = this.z[prey] - this.z[i];
          const d = Math.hypot(dx, dy, dz);
          if (d < 0.55 + this.size[i] * 0.35) {
            this.state[prey] = STATE_EATEN;
            this.stateT[prey] = 0;
            this.eatenTotal++;
            this.state[i] = STATE_CRUISE;
            this.targetOf[i] = -1;
            this.satiation[i] = 75 + this.rng() * 85;
            if (distPlayer < 34) {
              this.events.push({
                type: 'predacao',
                x: this.x[i], y: this.y[i], z: this.z[i],
              });
            }
          } else {
            this.steerToward(i, this.x[prey], this.y[prey], this.z[prey],
              Math.max(species.speed * 2.5, 3.9), dt, 2.6);
            this.clampToWater(i, species, dt);
            return;
          }
        }
      }
      // Tubarão curioso: submerso por perto, ele circula olhando —
      // não ataca o jogador, mas o som avisa que está ali.
      if (species.id === 'tubarao' && player.submerged
        && distPlayer < 30 && distPlayer > 7) {
        const orbit = Math.atan2(
          this.x[i] - player.x, this.z[i] - player.z,
        ) + dt * 0.22;
        const tx = player.x + Math.sin(orbit) * 11;
        const tz = player.z + Math.cos(orbit) * 11;
        this.steerToward(i, tx, clamp(player.y, -8, -1.6), tz,
          species.speed * 1.25, dt, 1.1);
        this.clampToWater(i, species, dt);
        if (distPlayer < 17 && this.sharkCueT <= 0) {
          this.sharkCueT = 45;
          this.events.push({
            type: 'tubarao', x: this.x[i], y: this.y[i], z: this.z[i],
          });
        }
        return;
      }
    }

    // --- Cruzeiro ----------------------------------------------------
    if (this.state[i] === STATE_FLEE) {
      const away = Math.atan2(this.x[i] - threatX, this.z[i] - threatZ);
      const burst = species.speed * 2.6 + 0.7;
      this.heading[i] += angleDelta(away, this.heading[i])
        * Math.min(1, dt * 5);
      this.x[i] += Math.sin(this.heading[i]) * burst * dt;
      this.z[i] += Math.cos(this.heading[i]) * burst * dt;
      // Fuga muda de profundidade: pequeno desce, arraia sobe do fundo.
      const dive = species.shape === 'arraia' ? 0.9 : -1.1;
      this.y[i] += dive * dt;
      this.pitch[i] = lerp(this.pitch[i], dive * -0.35, dt * 4);
    } else if (species.groupSize > 1) {
      // Membro persegue a vaga no cardume (elipse no rumo do grupo,
      // girando devagar) — coesão sem consultar vizinho nenhum.
      const slotA = this.slotAngle[i] + this.time * 0.12;
      const localX = Math.sin(slotA) * this.slotRadius[i] * 0.75;
      const localZ = Math.cos(slotA) * this.slotRadius[i] * 1.5;
      const cos = Math.cos(group.heading);
      const sin = Math.sin(group.heading);
      const tx = group.centerX + localX * cos + localZ * sin;
      const tz = group.centerZ - localX * sin + localZ * cos;
      const ty = group.centerY + this.slotY[i]
        + Math.sin(this.time * 0.9 + this.phase[i]) * 0.14;
      const distSlot = Math.hypot(tx - this.x[i], tz - this.z[i]);
      const speed = species.speed * clamp(0.75 + distSlot * 0.35, 0.75, 2.1)
        * (1 + group.alert * 0.7);
      this.steerToward(i, tx, ty, tz, speed, dt, 3.2);
    } else {
      // Sozinho: rumo próprio com curva lenta, desvio de costa e
      // profundidade oscilando na faixa da espécie.
      const wander = Math.sin(this.time * 0.11 + this.phase[i]) * 0.35
        + Math.sin(this.time * 0.031 + this.phase[i] * 3.1) * 0.22;
      this.heading[i] += wander * dt;
      const aheadX = this.x[i] + Math.sin(this.heading[i]) * 12;
      const aheadZ = this.z[i] + Math.cos(this.heading[i]) * 12;
      const aheadDepth = -this.depthAt(aheadX, aheadZ);
      if (aheadDepth < species.depth[0] + 0.7) {
        const outward = Math.atan2(this.x[i], this.z[i]);
        this.heading[i] += angleDelta(outward, this.heading[i]) * dt * 1.1;
      } else if (aheadDepth > 13.5) {
        const inward = Math.atan2(-this.x[i], -this.z[i]);
        this.heading[i] += angleDelta(inward, this.heading[i]) * dt * 0.6;
      }
      const mid = (species.depth[0] + species.depth[1]) / 2;
      const amp = (species.depth[1] - species.depth[0]) / 2;
      let targetY = -(mid
        + Math.sin(this.time * 0.07 + this.phase[i]) * amp * 0.85);
      if (species.shape === 'arraia') {
        targetY = this.depthAt(this.x[i], this.z[i]) + 0.55
          + Math.sin(this.time * 0.4 + this.phase[i]) * 0.25;
      }
      if (species.shape === 'medusa') {
        // Deriva com a correnteza leve e pulsa subindo/descendo.
        targetY += Math.sin(this.time * 0.8 + this.phase[i]) * 0.35;
      }
      const speed = species.speed
        * (0.85 + Math.sin(this.time * 0.23 + this.phase[i]) * 0.2);
      this.x[i] += Math.sin(this.heading[i]) * speed * dt;
      this.z[i] += Math.cos(this.heading[i]) * speed * dt;
      const dy = targetY - this.y[i];
      this.y[i] += clamp(dy, -dt * 0.55, dt * 0.55);
      this.pitch[i] = lerp(
        this.pitch[i], clamp(-dy * 0.3, -0.4, 0.4), dt * 2.5,
      );
      this.roll[i] = lerp(
        this.roll[i],
        species.shape === 'arraia'
          ? Math.sin(this.time * 1.7 + this.phase[i]) * 0.16
          : wander * -0.35,
        dt * 2.5,
      );
    }
    this.clampToWater(i, species, dt);
  }

  /** Força da ameaça: perto + rápido assusta; longe/devagar, não. */
  private threatFrom(
    i: number, tx: number, tz: number, dist: number,
    threatSpeed: number, perception: number,
  ): number {
    if (dist > perception) return 0;
    const closeness = 1 - dist / perception;
    const speedFactor = clamp(threatSpeed / 2.6, 0.08, 1.25);
    // Encostar assusta mesmo devagar (tato, como em terra).
    const touch = dist < 1.6 ? 1.6 : 0;
    void i;
    return closeness * closeness * 2.4 * speedFactor + touch;
  }

  private findPrey(i: number, species: MarineSpecies): number {
    let best = -1;
    let bestDist = species.id === 'tubarao' ? 46 : 30;
    for (let j = 0; j < this.count; j++) {
      if (this.state[j] === STATE_EATEN) continue;
      const preySpecies = MARINE_SPECIES[this.speciesOf[j]];
      if (!preySpecies.prey || this.size[j] > species.eatsUpTo) continue;
      const d = Math.hypot(
        this.x[j] - this.x[i], this.y[j] - this.y[i],
        this.z[j] - this.z[i],
      );
      if (d < bestDist) {
        bestDist = d;
        best = j;
      }
    }
    return best;
  }

  private steerToward(
    i: number, tx: number, ty: number, tz: number,
    speed: number, dt: number, turnRate: number,
  ): void {
    const dx = tx - this.x[i];
    const dz = tz - this.z[i];
    const desired = Math.atan2(dx, dz);
    const delta = angleDelta(desired, this.heading[i]);
    this.heading[i] += clamp(delta, -turnRate * dt, turnRate * dt);
    this.roll[i] = lerp(this.roll[i], clamp(delta * -0.55, -0.6, 0.6), dt * 4);
    this.x[i] += Math.sin(this.heading[i]) * speed * dt;
    this.z[i] += Math.cos(this.heading[i]) * speed * dt;
    const dy = ty - this.y[i];
    this.y[i] += clamp(dy, -dt * speed * 0.6, dt * speed * 0.6);
    this.pitch[i] = lerp(
      this.pitch[i], clamp(-dy * 0.32, -0.55, 0.55), dt * 3.5,
    );
  }

  /** Nunca acima da superfície, nunca dentro do leito/costa. */
  private clampToWater(i: number, species: MarineSpecies, dt: number): void {
    const seabed = this.depthAt(this.x[i], this.z[i]);
    const floor = seabed + species.clearance;
    const ceiling = -0.45 - this.size[i] * 0.3;
    if (floor > ceiling) {
      // Raso demais para a espécie: empurra para o largo.
      const outward = Math.atan2(this.x[i], this.z[i]);
      this.x[i] += Math.sin(outward) * 2.4 * dt;
      this.z[i] += Math.cos(outward) * 2.4 * dt;
      this.y[i] = clamp(this.y[i], seabed + 0.18, -0.35);
      return;
    }
    this.y[i] = clamp(this.y[i], floor, ceiling);
  }
}

// --- Recife estático: coral, alga, pedra e miudezas do fundo -------

export type ReefKind =
  | 'coral-cerebro' | 'coral-chifre' | 'coral-leque' | 'anemona'
  | 'alga' | 'pedra-marinha' | 'estrela' | 'ourico';

export interface ReefPlacement {
  kind: ReefKind;
  x: number; y: number; z: number;
  rot: number;
  scale: number;
  color: number;
}

const REEF_SPECS: Array<{
  kind: ReefKind; count: number; depth: [number, number];
  scale: [number, number]; colors: number[]; patch: number;
}> = [
  {
    kind: 'coral-cerebro', count: 85, depth: [1.6, 8.5],
    scale: [0.5, 1.25], patch: 0.75,
    colors: [0xd98a5f, 0xc9a24d, 0xb87a8a, 0x9db873],
  },
  {
    kind: 'coral-chifre', count: 95, depth: [1.8, 9],
    scale: [0.6, 1.5], patch: 0.8,
    colors: [0xe8c39a, 0xd9a0b8, 0xc4b5e0, 0xf0d9a8],
  },
  {
    kind: 'coral-leque', count: 48, depth: [3, 10],
    scale: [0.8, 1.7], patch: 0.65,
    colors: [0xb45a8a, 0x8a5ab4, 0xd46a7a, 0x7a6ac4],
  },
  {
    kind: 'anemona', count: 60, depth: [1.2, 7],
    scale: [0.35, 0.8], patch: 0.7,
    colors: [0x7ad4a8, 0xf29ac4, 0x9ad4f2, 0xc4f29a],
  },
  {
    kind: 'alga', count: 240, depth: [0.9, 7.5],
    scale: [0.8, 2.4], patch: 0.55,
    colors: [0x3d7a4a, 0x4a8a52, 0x2f6b45, 0x5a9a5e, 0x7a8a3d],
  },
  {
    kind: 'pedra-marinha', count: 85, depth: [1, 12],
    scale: [0.7, 2.6], patch: 0.4,
    colors: [0x6e7a7d, 0x7d8580, 0x5f6e72, 0x8a8d84],
  },
  {
    kind: 'estrela', count: 55, depth: [0.6, 10],
    scale: [0.22, 0.45], patch: 0.35,
    colors: [0xe8875a, 0xd45a6a, 0xe8b45a, 0xb45ad4],
  },
  {
    kind: 'ourico', count: 65, depth: [1, 8.5],
    scale: [0.16, 0.34], patch: 0.6,
    colors: [0x2e2a3a, 0x3a2e4a, 0x24242e],
  },
];

export const REEF_TOTAL = REEF_SPECS.reduce((s, r) => s + r.count, 0);

/**
 * Recife determinístico em manchas (ruído de patch): coral e
 * alga nascem agrupados onde o fundo combina, não espalhados
 * uniformes. Só onde o leito está submerso na faixa do tipo —
 * fundo por proximidade continua mandando no desenho.
 */
export function reefPlacements(
  seed: number,
  depthAt: (x: number, z: number) => number,
): ReefPlacement[] {
  const rng = makeRng(seed ^ 0x72656566);
  const placements: ReefPlacement[] = [];
  for (const spec of REEF_SPECS) {
    let placed = 0;
    for (let tries = 0; tries < spec.count * 26 && placed < spec.count; tries++) {
      const angle = rng() * Math.PI * 2;
      const radius = 56 + rng() * 100;
      const x = Math.sin(angle) * radius;
      const z = Math.cos(angle) * radius;
      const seabed = depthAt(x, z);
      const depth = -seabed;
      if (depth < spec.depth[0] || depth > spec.depth[1]) continue;
      const patch = fbm(x * 0.021 + 13.7, z * 0.021 - 4.2, seed ^ 0x70617463, 3);
      if (patch < spec.patch * 0.62 && rng() > 0.14) continue;
      placements.push({
        kind: spec.kind,
        x, y: seabed, z,
        rot: rng() * Math.PI * 2,
        scale: lerp(spec.scale[0], spec.scale[1], rng()),
        color: spec.colors[Math.floor(rng() * spec.colors.length)],
      });
      placed++;
    }
  }
  return placements;
}
