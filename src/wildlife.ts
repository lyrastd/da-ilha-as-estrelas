import * as THREE from 'three';
import {
  ANIMAL_POPULATION_VERSION, DIG_MAX_STROKES, DIG_RADIUS,
  EXCAVATION_VERSION, HOLE_MAX_DEPTH, HOLE_MAX_LEVEL,
  HOLE_MIN_FLOOR_Y, HOLE_STEP, SPECIES, SPECIES_LIST, TRAP_DEPTH,
  advanceAnimalBody, animalBrushFactorAt, animalGroupId, animalPathBlocked,
  animalPlacementFree, resolveAnimalSeparation,
  animalWaterState, buriedSpots, carcassPrompt, carcassStage,
  compactStrokes, diggableSoil, excavationHit, fleeCommitment,
  groupAlarmDelay, habitatOk, huntDamage, initialAnimalSpots,
  hostileDecision, hostileProfile, singedCoat, torchBurnDamage,
  touchReaction,
  migrateCarcassParts, migrateCellsToStrokes, populationHealth,
  flightCruiseAltitude, resolveAnimalCollision, rollTemperament,
  rootAllowedDepression, stepFlightAltitude, stepFlightPose,
  stepFlightReference,
  rootSoilLayer, rootZoneAtPoint, rootZoneRadius, soilLayerAt,
  stepPerception,
  RIDEABLE, animalBackSupport, animalBodyTopOffset,
  carriedRidePoint, initialRideBalance, isRideable,
  rideLocalOffset, rideReactionDelay, stepRideBalance,
  animalSexLabel, isDomestic, isFlyingBird,
  type AnimalBody, type AnimalBrushZone, type AnimalObstacle,
  type AnimalSex, type AnimalTemperament,
  type AnimalWaterState, type BuriedSpot, type DigStroke,
  type HoleCell, type RootObstacle, type SoilLayer, type Species,
} from './animals';
import {
  createImportedAnimal, loadAnimalModels,
  type ImportedAnimalVisual,
} from './animal-models';
import {
  animalBondFor, animalBondLabel, animalHasCollar,
  animalInteractionProfile, clampPointToBondHome,
  gainAnimalTrust, initialAnimalTrust,
  type AnimalBond, type AnimalInteractionMode,
} from './animal-bonds';
import { CONFIG } from './config';
import { hourOfDay, START_HOUR, sunState } from './daynight';
import {
  EARTH_MATERIAL_COLOR, EarthField, digKernelVolume,
  moundMaterialForOrigin, regrowthFactor, regrowthSurface,
  type EarthMaterial,
} from './earth';
import { coastMetrics } from './density';
import { mergeGeometries } from './geometry';
import {
  deformTerrain, EarthContinuityShell, grassyAt, groundAlignQuaternion, terrainHeight, terrainSlope,
  type CircleCollider,
} from './island';
import { ITEM_META, TOOL_META, type ItemId, type ToolKind } from './items';
import { clamp, lerp, makeRng, smoothstep } from './noise';
import { SimScheduler } from './simtick';
import { sounds } from './audio';
import { ACTIVE_ISLAND, ACTIVE_PROFILE, insideVillageBuiltArea } from './world';

/**
 * Camada 4 — animais e pá no mundo.
 *
 * Nove espécies low poly procedural (caranguejo, gaivota,
 * tartaruga, porco do mato, peixe, lagarto, cabra, garça e
 * borboleta decorativa), comportamento por estado:
 * pastar/andar, vigiar e ficar distraído, perceber o jogador
 * como processo — campo de visão, suspeita que acumula,
 * audição fraca que só gera alerta genérico sem mirar o
 * jogador, temperamento individual e atraso de resposta — e
 * fugir do jeito da espécie: caranguejo de lado para a água
 * (reação instantânea ao ver), gaivota levantando voo, peixe
 * para o fundo. Nada de interruptor de distância: fora da
 * periferia do olhar, o bicho não percebe nem olha para o
 * jogador; a fuga tem distância própria e, ao terminar, só
 * foge de novo após perceber outra vez.
 * Nascem e reciclam fora da vista, como as nuvens.
 *
 * Caça pelo golpe da ferramenta equipada (mira e alcance);
 * carcaça é fonte por partes (carne/couro/osso/pena, uma coleta
 * por vez) e o animal renasce longe depois. A escavação suave
 * (v14) guarda golpes (posição, raio, profundidade): o buraco é
 * depressão arredondada no campo de alturas da malha existente,
 * o apoio lê a mesma altura, fosso fundo prende bicho pequeno e
 * cavar até a profundidade desenterra o que foi soterrado.
 */

export interface SavedCarcass {
  species: Species;
  x: number;
  z: number;
  rot: number;
  parts: ItemId[];
  expiresAt: number;
}

export interface Layer4Save {
  /** Terra (buracos+montes) em bloco binário nativo base64 (v15). */
  earth?: string;
  /** Golpes de escavação suaves (formato 3, só para migrar). */
  strokes?: DigStroke[];
  /** Buracos dos formatos de grade antigos (só para migrar). */
  holes?: HoleCell[];
  /** Formato da escavação (3 = golpes suaves no campo de alturas). */
  excavationVersion?: number;
  buriedTaken?: number[];
  carcasses?: SavedCarcass[];
  /** Distribuição da população em que o save foi gravado. */
  populationVersion?: number;
}

export interface Layer4Callbacks {
  gainItem: (id: ItemId) => void;
  popup: (text: string, icon?: string) => void;
  discover: (key: string) => void;
  save: () => void;
  /** Golpe escavado/aterrado: apoio de objetos/estruturas muda. */
  excavationChanged?: (x: number, z: number) => void;
  /** Bicho hostil acertou o jogador (v11): dano no corpo. */
  damagePlayer?: (species: Species, damage: number, pos: { x: number; y: number; z: number }) => void;
}

export interface AimedLayer4 {
  label: string;
  action: () => void;
  /** O que é o alvo para o golpe de clique (carcaça/soterrado/terra). */
  hitKind?: 'carcaca' | 'soterrado' | 'terra';
  hitPos?: { x: number; z: number };
  /** Texto do botão touch (padrão PEGAR). */
  button?: string;
  /** Desgaste na ferramenta equipada ao executar (tampar com a pá). */
  wear?: number;
}

type AnimalState =
  | 'pastar' | 'andar' | 'alerta' | 'fugir' | 'voar' | 'nadar' | 'preso' | 'morto' | 'sumido'
  | 'atacar';

interface Animal {
  species: Species;
  /** Sexo do indivíduo: nome/detalhe; boi/vaca troca o modelo. */
  sex: AnimalSex;
  /** Visual importado (v14); null = procedural de reserva. */
  imported: ImportedAnimalVisual | null;
  /** Índice na espécie e grupo social (vara/bando/cardume). */
  index: number;
  groupId: number;
  /** Temperamento do indivíduo, mantido enquanto ele vive. */
  temperament: AnimalTemperament;
  /** Suspeita acumulada; identificar exige cruzar o limiar dele. */
  suspicion: number;
  /** Já identificou o perigo e está no atraso de resposta/fuga. */
  identified: boolean;
  /** Tempo restante entre identificar e fugir (s); null = sem episódio. */
  reactionT: number | null;
  /** Teto de tempo da fuga comprometida (s). */
  fleeT: number;
  /** Distância própria que a fuga ainda vai percorrer (m). */
  fleeDistance: number;
  /** Alerta genérico (ouvido/alarme) sem olhar para o jogador. */
  genericAlertT: number;
  /** Alarme social agendado, com atraso próprio de cada um. */
  pendingAlarmT: number | null;
  pendingAlarmStrength: number;
  /** Direção do olhar (corpo + cabeça), independente do rumo. */
  gazeHeading: number;
  /** Para onde o olhar está virando (vigia, som, jogador). */
  gazeTarget: number;
  gazeTimer: number;
  /** Comendo/pastando distraído: percepção bem mais lenta. */
  distractedT: number;
  /** Cabeça levantada vigiando entre distrações. */
  vigilanceT: number;
  /** Postura de alerta suavizada 0..1 para a animação ler. */
  alertPose: number;
  group: THREE.Group;
  material: THREE.MeshStandardMaterial;
  parts: Record<string, THREE.Object3D>;
  /** Partes de detalhe (perna/pinça/asa) em lista pronta (v4). */
  detailParts: THREE.Object3D[];
  detailVisible?: boolean;
  heading: number;
  state: AnimalState;
  hp: number;
  timer: number;
  target: { x: number; z: number };
  phase: number;
  scale: number;
  rng: () => number;
  flashT: number;
  /** Último estado sonorizado (som só em mudança de estado, v24). */
  soundState?: string;
  soundAt?: number;
  /** Streaming: acordado simula/desenha; dormente só existe no registro. */
  streamAwake?: boolean;
  respawnAt: number;
  carcassParts: ItemId[];
  expiresAt: number;
  flyHeight: number;
  /** Altitude absoluta do voo livre da ave (v20), sem nivelar com o solo. */
  flyY: number;
  /** Referência do terreno original suavizada para o cruzeiro. */
  flyRefY: number;
  /** Velocidade vertical atual do voo (pitch legível). */
  flyVy: number;
  /** Postura de voo 0..1 (v10): 0 em pé, 1 corpo deitado. */
  flightPose: number;
  wounded: boolean;
  /** Velocidade real suavizada (m/s), para passada sem deslizar. */
  speed: number;
  /** Inclinação lateral em voo/curva, suavizada. */
  bank: number;
  /** Lado do corpo voltado para o rumo (caranguejo anda de lado). */
  side: number;
  /** Estado na água neste quadro (terra/vadear/nadar/flutuar). */
  waterState: AnimalWaterState;
  /** Fôlego nadando: quem nada mal cansa e procura a margem. */
  swimStamina: number;
  /** Fator de arbusto atual e esforço visível ao atravessar. */
  brushFactor: number;
  brushEffort: number;
  /** Último desvio de obstáculo, para não tremer no tronco/pedra. */
  avoidSide: number;
  /** Queda sem apoio (cavaram embaixo): velocidade e altura inicial. */
  fallVy: number;
  fallStartY: number;
  airborne: boolean;
  /** Jogador em cima do dorso (v11): peso freia e assusta. */
  carryingPlayer: boolean;
  /** Envelope da sacudida para se livrar do peso (0..1). */
  rideShake: number;
  rideShakePhase: number;
  /** Susto de raio/trovão (v12): ponto da queda e até quando foge dele. */
  scareX?: number;
  scareZ?: number;
  scareUntil?: number;
  /** Tato (Camada 6 · v11): contato com o jogador e reação dele. */
  touchingPlayer: boolean;
  touchContactT: number;
  touchCooldownT: number;
  touchBackT: number;
  touchAlertT: number;
  touchLevel: number;
  /** Pena/pelo/casco chamuscado pela tocha (0..1), sem incêndio. */
  singed: number;
  /** Hostilidade (v11): perseguição, preparação e respiro do golpe. */
  aggressionT: number;
  attackPhase: 'nenhuma' | 'preparando' | 'respiro';
  attackT: number;
  hostileCalmT: number;
  threatWarned: boolean;
  /** Dono/casa/pasto na vila (v24); null = sem dono. */
  bond: AnimalBond | null;
  /** Confiança no jogador, sobe com interação calma (v24). */
  trust: number;
  /** Reação calma em curso e respiro entre interações (v24). */
  interactionT: number;
  interactionCooldownT: number;
  interactionMode: AnimalInteractionMode | null;
  interactionDistance: number;
  /** Superfície sob as patas: solo, calcada, praca… (v24). */
  supportKind: string;
  supportY: number;
}

const tmpVec = new THREE.Vector3();

/** Pinta todos os vértices de uma geometria (cor facetada). */
function paint(geo: THREE.BufferGeometry, color: number): THREE.BufferGeometry {
  const c = new THREE.Color(color);
  const count = (geo.attributes.position as THREE.BufferAttribute).count;
  const colors = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) {
    colors[i * 3] = c.r;
    colors[i * 3 + 1] = c.g;
    colors[i * 3 + 2] = c.b;
  }
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  return geo;
}

type PartSpec = [
  geo: THREE.BufferGeometry, color: number,
  x: number, y: number, z: number,
  rx?: number, ry?: number, rz?: number,
  sx?: number, sy?: number, sz?: number,
];

function mergedMesh(specs: PartSpec[], mat: THREE.Material): THREE.Mesh {
  const geos = specs.map(([geo, color, x, y, z, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1]) => {
    const m = new THREE.Matrix4().compose(
      new THREE.Vector3(x, y, z),
      new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)),
      new THREE.Vector3(sx, sy, sz),
    );
    geo.applyMatrix4(m);
    return paint(geo, color);
  });
  const mesh = new THREE.Mesh(mergeGeometries(geos), mat);
  mesh.castShadow = true;
  return mesh;
}

const sph = (r: number) => new THREE.SphereGeometry(r, 7, 5);
const cone = (r: number, h: number) => new THREE.ConeGeometry(r, h, 6);
const cyl = (r1: number, r2: number, h: number) => new THREE.CylinderGeometry(r1, r2, h, 6);
const box = (x: number, y: number, z: number) => new THREE.BoxGeometry(x, y, z);

/**
 * Modelo low poly de cada espécie, cabeça para +Z, origem no chão
 * (peixe: origem no centro do corpo). Silhueta e detalhe que leem
 * à distância de jogo: pinças/olhos do caranguejo, bico/asa da
 * gaivota, casco/cabeça da tartaruga, focinho/orelhas/presas do
 * porco, cauda/barbatana do peixe. Partes que animam são pivôs
 * próprios (pernas uma a uma, cabeça, asas, cauda); o resto é um
 * corpo mesclado só, sem pesar.
 */
/**
 * Estágios visuais da carcaça, na ordem do Thiago: inteira →
 * sem couro (carne exposta; ave depenada perde as asas) →
 * esqueleto (ossos legíveis da espécie) → some ao coletar os
 * ossos. Carne e esqueleto são grupos próprios, escondidos
 * enquanto o bicho vive; o estágio é aplicado em
 * applyCarcassStage conforme o que ainda resta coletar.
 */
const CARCASS_DIMS: Record<Species, {
  len: number; wid: number; hgt: number; cy: number; headZ: number;
}> = {
  caranguejo: { len: 0.65, wid: 0.85, hgt: 0.3, cy: 0.17, headZ: 0.3 },
  gaivota: { len: 0.95, wid: 0.55, hgt: 0.5, cy: 0.36, headZ: 0.48 },
  tartaruga: { len: 1.25, wid: 1.05, hgt: 0.55, cy: 0.3, headZ: 0.72 },
  porco: { len: 1.5, wid: 0.95, hgt: 0.95, cy: 0.62, headZ: 0.78 },
  peixe: { len: 0.95, wid: 0.3, hgt: 0.45, cy: 0, headZ: 0.45 },
  lagarto: { len: 1.1, wid: 0.45, hgt: 0.3, cy: 0.18, headZ: 0.55 },
  cabra: { len: 1.3, wid: 0.8, hgt: 1, cy: 0.78, headZ: 0.72 },
  garca: { len: 1, wid: 0.55, hgt: 0.95, cy: 0.8, headZ: 0.55 },
  borboleta: { len: 0.4, wid: 0.2, hgt: 0.15, cy: 0.05, headZ: 0.22 },
  onca: { len: 1.55, wid: 0.72, hgt: 0.78, cy: 0.52, headZ: 0.82 },
  javali: { len: 1.6, wid: 0.95, hgt: 0.95, cy: 0.62, headZ: 0.85 },
  cachorro: { len: 1.05, wid: 0.55, hgt: 0.62, cy: 0.42, headZ: 0.58 },
  gato: { len: 0.85, wid: 0.45, hgt: 0.5, cy: 0.34, headZ: 0.48 },
  papagaio: { len: 0.85, wid: 0.5, hgt: 0.62, cy: 0.44, headZ: 0.46 },
  cobra: { len: 1.5, wid: 0.4, hgt: 0.28, cy: 0.16, headZ: 0.72 },
  macaco: { len: 1.0, wid: 0.55, hgt: 0.72, cy: 0.46, headZ: 0.54 },
  boi: { len: 2.1, wid: 1.05, hgt: 1.35, cy: 0.88, headZ: 1.12 },
};

function buildCarcassOverlays(
  species: Species,
  mat: THREE.Material,
): { meat: THREE.Group; skeleton: THREE.Group } {
  const d = CARCASS_DIMS[species];
  const bird = isFlyingBird(species);
  // Carne exposta POR ESPÉCIE (v25, pedido do Thiago): o corpo
  // sem couro/depenado continua sendo aquele bicho — peito com
  // quilha na ave, presunto/ombro no porco, pescoço em S na
  // garça, cauda longa no lagarto, filé e cabeça no peixe,
  // chifres e barba na cabra, nadadeiras na tartaruga.
  const meatDark = 0x8e2f26;
  const meatMid = 0xa83c2c;
  const meatLight = 0xc96a52;
  const fat = 0xd8a08a;
  const meatSpecs: PartSpec[] = [];
  const legMeat = (
    x: number, y: number, z: number, len: number, r: number,
    color = meatMid, tiltZ = 0,
  ) => {
    meatSpecs.push(
      [sph(r * 1.7), color, x, y, z, 0, 0, tiltZ, 0.82, 1.25, 0.95],
      [cyl(r * 0.72, r * 0.5, len), meatLight, x, y - len * 0.62, z,
        0, 0, tiltZ * 0.6],
    );
  };
  switch (species) {
    case 'caranguejo': {
      // Carapaça aberta: carne clara no centro, pinças e patas.
      meatSpecs.push(
        [sph(0.34), 0xe8c9a8, 0, 0.2, 0, 0, 0, 0, 1.25, 0.42, 0.9],
        [sph(0.26), 0xf2ddba, 0, 0.27, 0.03, 0, 0, 0, 1.15, 0.4, 0.82],
        [box(0.42, 0.045, 0.3), 0xc9502f, 0, 0.35, -0.02, 0.1],
      );
      for (const side of [-1, 1]) {
        meatSpecs.push(
          [sph(0.17), 0xf2a06e, side * 0.42, 0.16, 0.34, 0, side * -0.3, 0, 0.82, 0.9, 1.3],
          [cone(0.08, 0.3), 0xf7b98a, side * 0.46, 0.18, 0.58, 1.35, 0, side * 0.2, 0.72, 1, 1],
        );
        for (let i = 0; i < 3; i++) {
          meatSpecs.push([
            cyl(0.028, 0.014, 0.52), 0xe87a4e,
            side * 0.52, 0.1, 0.14 - i * 0.17, 0.1, 0, side * 1.15,
          ]);
        }
      }
      break;
    }
    case 'gaivota': {
      // Depenada: peito rosado com quilha, pescoço, bico, cotos
      // de asa e pernas amarelas finas.
      meatSpecs.push(
        [sph(0.26), 0xc96a5e, 0, 0.36, 0.02, -0.18, 0, 0, 0.78, 0.82, 1.5],
        [box(0.045, 0.24, 0.52), fat, 0, 0.28, 0.08, -0.25],
        [sph(0.19), meatLight, -0.13, 0.44, -0.14, 0, 0, 0.25, 0.72, 0.62, 1.15],
        [sph(0.19), meatLight, 0.13, 0.44, -0.14, 0, 0, -0.25, 0.72, 0.62, 1.15],
        [cyl(0.055, 0.075, 0.3), 0xc96a5e, 0, 0.56, 0.34, 0.65],
        [sph(0.13), 0xd88a72, 0, 0.62, 0.46, 0, 0, 0, 0.82, 0.88, 1.05],
        [cone(0.042, 0.34), 0xe8a33d, 0, 0.58, 0.72, Math.PI / 2 + 0.12, 0, 0, 0.72, 1, 1],
        [box(0.2, 0.03, 0.3), 0xb85a4c, 0, 0.42, -0.52, -0.25],
      );
      for (const side of [-1, 1]) {
        meatSpecs.push(
          [cyl(0.035, 0.022, 0.52), meatLight, side * 0.34, 0.48, -0.08, 0.2, 0, side * 1.15],
          [cyl(0.016, 0.016, 0.3), 0xe8a33d, side * 0.09, 0.16, 0.03],
          [box(0.13, 0.025, 0.2), 0xe8a33d, side * 0.09, 0.02, 0.08],
        );
      }
      break;
    }
    case 'tartaruga': {
      // Sem o couro/casco por cima: massa oval sob a borda,
      // pescoço/cabeça e nadadeiras de carne.
      meatSpecs.push(
        [sph(0.5), meatDark, 0, 0.3, 0, 0, 0, 0, 0.96, 0.58, 1.18],
        [sph(0.42), meatMid, 0, 0.4, 0.05, 0, 0, 0, 0.9, 0.52, 1.08],
        [cyl(0.52, 0.56, 0.1), fat, 0, 0.18, 0, 0, 0, 0, 1, 1, 1.18],
        [cyl(0.07, 0.09, 0.3), meatLight, 0, 0.3, 0.62, Math.PI / 2.4],
        [sph(0.14), meatLight, 0, 0.36, 0.82, 0, 0, 0, 0.88, 0.82, 1.05],
        [cone(0.06, 0.2), meatDark, 0, 0.22, -0.68, -1.2],
      );
      for (const side of [-1, 1]) {
        for (const front of [true, false]) {
          meatSpecs.push([
            sph(0.2), meatLight, side * 0.56, 0.16, front ? 0.38 : -0.44,
            0, side * (front ? 0.45 : -0.45), side * -0.12, 1.3, 0.3, 0.82,
          ]);
        }
      }
      break;
    }
    case 'porco': {
      // Esfolado: barril de carne, ombro e presunto marcados,
      // cabeça com focinho/orelhas, pernas com casco e rabo.
      meatSpecs.push(
        [sph(0.54), meatDark, 0, 0.66, -0.04, 0, 0, 0, 0.94, 0.92, 1.34],
        [sph(0.45), meatMid, 0, 0.84, 0.2, 0, 0, 0, 0.94, 0.8, 1.05],
        [sph(0.43), meatMid, 0, 0.72, -0.5, 0, 0, 0, 0.92, 0.86, 0.95],
        [sph(0.3), fat, -0.34, 0.78, -0.42, 0, 0, 0.3, 0.55, 0.72, 1],
        [sph(0.3), fat, 0.34, 0.78, -0.42, 0, 0, -0.3, 0.55, 0.72, 1],
        [box(0.08, 0.1, 0.9), fat, 0, 1.08, -0.05, -0.06],
        [sph(0.34), meatMid, 0, 0.72, 0.7, 0.12, 0, 0, 0.9, 0.92, 1.05],
        [cone(0.24, 0.42), meatLight, 0, 0.64, 1.0, Math.PI / 2 + 0.18, 0, 0, 0.88, 1, 1],
        [cyl(0.13, 0.16, 0.16), 0xc49a8a, 0, 0.58, 1.2, Math.PI / 2 + 0.18],
        [cone(0.12, 0.3), meatLight, -0.22, 1.04, 0.6, -0.25, 0, 0.42, 0.72, 1, 1],
        [cone(0.12, 0.3), meatLight, 0.22, 1.04, 0.6, -0.25, 0, -0.42, 0.72, 1, 1],
        [cone(0.035, 0.24), 0xf2e4c8, -0.17, 0.56, 1.12, 0.55, 0, 0.55],
        [cone(0.035, 0.24), 0xf2e4c8, 0.17, 0.56, 1.12, 0.55, 0, -0.55],
        [cyl(0.026, 0.016, 0.36), meatLight, 0, 0.78, -0.92, 0.8],
      );
      for (const front of [true, false]) {
        for (const side of [-1, 1]) {
          legMeat(side * 0.3, 0.5, front ? 0.42 : -0.52, 0.34, 0.15);
          meatSpecs.push([
            box(0.14, 0.09, 0.2), 0x3e2a1c,
            side * 0.3, 0.05, (front ? 0.42 : -0.52) + 0.05,
          ]);
        }
      }
      break;
    }
    case 'peixe': {
      // Filé exposto: corpo afunilado, faixa de gordura, cabeça
      // com guelra e cauda bifurcada de carne.
      meatSpecs.push(
        [sph(0.3), 0xc95a4a, 0, 0, 0, 0, 0, 0, 0.48, 0.8, 1.65],
        [sph(0.24), 0xe8a08a, 0, -0.08, 0.1, 0, 0, 0, 0.44, 0.64, 1.35],
        [box(0.025, 0.06, 0.7), fat, -0.14, 0.02, -0.02],
        [box(0.025, 0.06, 0.7), fat, 0.14, 0.02, -0.02],
        [box(0.02, 0.3, 0.05), meatDark, -0.15, 0, 0.3, 0, 0, 0.25],
        [box(0.02, 0.3, 0.05), meatDark, 0.15, 0, 0.3, 0, 0, -0.25],
        [sph(0.042), 0x17384a, -0.12, 0.08, 0.38],
        [sph(0.042), 0x17384a, 0.12, 0.08, 0.38],
        [cone(0.09, 0.18), meatLight, 0, -0.03, 0.52, Math.PI / 2, 0, 0, 0.72, 0.72, 1],
        [cone(0.18, 0.4), 0xc95a4a, 0, 0.14, -0.72, -Math.PI / 2 - 0.38, 0, 0, 0.16, 1, 1],
        [cone(0.18, 0.4), 0xc95a4a, 0, -0.14, -0.72, -Math.PI / 2 + 0.38, 0, 0, 0.16, 1, 1],
      );
      for (const side of [-1, 1]) {
        meatSpecs.push([
          cone(0.11, 0.28), meatLight, side * 0.22, -0.1, 0.12,
          0.25, 0, side * 1.15, 0.22, 1, 1,
        ]);
      }
      break;
    }
    case 'lagarto': {
      // Corpo comprido e baixo, crista, cabeça triangular,
      // patas abertas e cauda longa afunilando.
      meatSpecs.push(
        [sph(0.3), meatDark, 0, 0.18, 0, 0, 0, 0, 0.72, 0.48, 1.68],
        [sph(0.24), meatMid, 0, 0.25, 0.16, 0, 0, 0, 0.66, 0.42, 1.28],
        [box(0.045, 0.08, 0.74), fat, 0, 0.35, -0.05, -0.08],
        [cone(0.17, 0.44), meatLight, 0, 0.2, 0.62, Math.PI / 2 + 0.08, 0, 0, 0.82, 0.62, 1],
        [box(0.16, 0.035, 0.3), meatDark, 0, 0.13, 0.66],
        [cone(0.13, 0.92), meatMid, 0, 0.18, -0.9, -Math.PI / 2 - 0.06, 0, 0, 0.72, 0.55, 1],
        [box(0.04, 0.06, 0.62), fat, 0, 0.27, -0.88, -0.06],
      );
      for (const front of [true, false]) {
        for (const side of [-1, 1]) {
          meatSpecs.push(
            [cyl(0.045, 0.03, 0.36), meatLight, side * 0.32, 0.14,
              front ? 0.32 : -0.34, 0, 0, side * 1.05],
            [box(0.17, 0.035, 0.2), meatDark, side * 0.52, 0.03,
              front ? 0.42 : -0.44],
          );
        }
      }
      break;
    }
    case 'cabra': {
      // Esfolada mas cabra: tronco enxuto, pescoço erguido,
      // cabeça com chifres/barba/orelhas e pernas finas.
      meatSpecs.push(
        [sph(0.48), meatDark, 0, 0.78, -0.03, 0, 0, 0, 0.86, 0.9, 1.34],
        [sph(0.38), meatMid, 0, 0.92, 0.22, 0, 0, 0, 0.84, 0.78, 1],
        [sph(0.3), fat, -0.26, 0.84, -0.36, 0, 0, 0.2, 0.6, 0.7, 1],
        [sph(0.24), fat, 0.28, 0.74, 0.08, 0, 0, -0.15, 0.55, 0.68, 1],
        [cyl(0.13, 0.17, 0.52), meatMid, 0, 1.02, 0.5, 0.55],
        [sph(0.27), meatLight, 0, 1.24, 0.66, 0.18, 0, 0, 0.78, 0.92, 1.05],
        [cone(0.17, 0.4), meatLight, 0, 1.12, 0.94, Math.PI / 2 + 0.28, 0, 0, 0.72, 0.82, 1],
        [cone(0.055, 0.26), 0x8a6a4c, 0, 0.86, 0.98, 0.25],
        [cone(0.055, 0.5), 0x8a7a68, -0.16, 1.58, 0.48, -0.95, 0, 0.38],
        [cone(0.055, 0.5), 0x8a7a68, 0.16, 1.58, 0.48, -0.95, 0, -0.38],
        [cone(0.09, 0.3), meatLight, -0.3, 1.32, 0.58, -0.2, 0, 1.05, 0.55, 1, 1],
        [cone(0.09, 0.3), meatLight, 0.3, 1.32, 0.58, -0.2, 0, -1.05, 0.55, 1, 1],
        [cone(0.07, 0.34), meatLight, 0, 1.1, -0.74, -0.7],
      );
      for (const front of [true, false]) {
        for (const side of [-1, 1]) {
          legMeat(side * 0.25, 0.62, front ? 0.38 : -0.44, 0.48, 0.11);
          meatSpecs.push([
            box(0.11, 0.08, 0.17), 0x5d4a38,
            side * 0.25, 0.04, (front ? 0.38 : -0.44) + 0.04,
          ]);
        }
      }
      break;
    }
    case 'garca': {
      // Depenada: peito com quilha, pescoço em S de carne,
      // bico-lança, cotos de asa e pernas longas.
      meatSpecs.push(
        [sph(0.3), 0xc96a5e, 0, 0.78, -0.02, -0.12, 0, 0, 0.76, 0.82, 1.5],
        [box(0.045, 0.3, 0.58), fat, 0, 0.66, 0.04, -0.2],
        [sph(0.22), meatLight, -0.14, 0.9, -0.16, 0, 0, 0.22, 0.68, 0.58, 1.2],
        [sph(0.22), meatLight, 0.14, 0.9, -0.16, 0, 0, -0.22, 0.68, 0.58, 1.2],
        [cyl(0.055, 0.07, 0.52), 0xc96a5e, 0, 1.02, 0.22, 0.48],
        [cyl(0.05, 0.058, 0.46), meatLight, 0, 1.34, 0.34, -0.42],
        [sph(0.13), 0xd88a72, 0, 1.54, 0.46, 0, 0, 0, 0.78, 0.82, 1.25],
        [cone(0.045, 0.58), 0xe8b83d, 0, 1.51, 0.82, Math.PI / 2 + 0.06, 0, 0, 0.62, 1, 1],
        [box(0.24, 0.035, 0.4), 0xb85a4c, 0, 0.86, -0.54, -0.2],
      );
      for (const side of [-1, 1]) {
        meatSpecs.push(
          [cyl(0.04, 0.024, 0.62), meatLight, side * 0.42, 0.94, -0.1, 0.2, 0, side * 1.18],
          [cyl(0.022, 0.018, 0.72), 0x5d6a72, side * 0.11, 0.38, 0.02],
          [box(0.2, 0.025, 0.26), 0x5d6a72, side * 0.11, 0.02, 0.08],
        );
      }
      break;
    }
    default: {
      meatSpecs.push(
        [sph(0.5), meatDark, 0, d.cy, 0, 0, 0, 0, d.wid, d.hgt, d.len],
        [sph(0.5), meatMid, 0, d.cy + d.hgt * 0.1, d.headZ, 0.15, 0, 0,
          d.wid * 0.55, d.hgt * 0.55, d.len * 0.42],
      );
    }
  }
  const meat = new THREE.Group();
  meat.add(mergedMesh(meatSpecs, mat));
  meat.visible = false;

  // Esqueleto por espécie: coluna/costelas/crânio de base mais
  // a assinatura óssea de cada bicho (casco da tartaruga,
  // chifres da cabra, presas do porco, quilha da ave, espinha
  // e rabo do peixe/lagarto, pinças do caranguejo).
  const bone = 0xe8dcc0;
  const boneDark = 0xd3c096;
  const specs: PartSpec[] = [
    [cyl(0.045, 0.055, d.len), bone, 0, d.cy + d.hgt * 0.22, 0,
      Math.PI / 2, 0, 0],
    [sph(0.5), bone, 0, d.cy + d.hgt * 0.28, d.headZ, 0, 0, 0,
      d.wid * 0.5, d.hgt * 0.52, d.len * 0.4],
    [sph(0.045), 0x4a3d2c, -d.wid * 0.2, d.cy + d.hgt * 0.38, d.headZ + d.len * 0.1],
    [sph(0.045), 0x4a3d2c, d.wid * 0.2, d.cy + d.hgt * 0.38, d.headZ + d.len * 0.1],
  ];
  const ribs = species === 'peixe' ? 7 : species === 'lagarto' ? 6 : 5;
  for (let i = 0; i < ribs; i++) {
    const t = i / (ribs - 1);
    const z = d.len * (0.32 - t * 0.68);
    const reach = d.wid * (0.34 + Math.sin(t * Math.PI) * 0.2);
    for (const side of [-1, 1]) {
      specs.push([
        cyl(0.024, 0.018, d.hgt * 0.72), i % 2 ? boneDark : bone,
        side * reach * 0.6, d.cy - d.hgt * 0.02, z,
        0.12, 0, side * 0.72,
      ]);
    }
  }
  // Pelve/ombro: blocos ósseos onde as pernas prendem.
  if (!bird && species !== 'peixe' && species !== 'caranguejo') {
    specs.push(
      [box(d.wid * 0.62, 0.09, 0.22), boneDark, 0, d.cy + d.hgt * 0.18, d.len * 0.34],
      [box(d.wid * 0.66, 0.1, 0.24), bone, 0, d.cy + d.hgt * 0.2, -d.len * 0.36],
    );
  }
  if (bird) {
    // Quilha do peito, bico, ossos das asas e pernas.
    specs.push(
      [box(0.035, d.hgt * 0.52, d.len * 0.55), bone, 0, d.cy - d.hgt * 0.08, d.len * 0.05, -0.18],
      [cone(0.5, d.len * (species === 'garca' ? 0.62 : 0.4)), boneDark,
        0, d.cy + d.hgt * 0.2, d.headZ + d.len * 0.32,
        Math.PI / 2 + 0.08, 0, 0, d.wid * 0.3, 1, d.hgt * 0.36],
    );
    if (species === 'garca') {
      // Vértebras do pescoço em S.
      specs.push(
        [cyl(0.03, 0.04, 0.52), bone, 0, 1.02, 0.22, 0.48],
        [cyl(0.028, 0.034, 0.46), boneDark, 0, 1.34, 0.34, -0.42],
      );
    }
    for (const side of [-1, 1]) {
      specs.push(
        [cyl(0.028, 0.02, d.len * 0.72), bone, side * d.wid * 0.7,
          d.cy + d.hgt * 0.3, -d.len * 0.05, 0.15, 0, side * 1.25],
        [cyl(0.02, 0.014, d.len * 0.5), boneDark, side * d.wid * 1.16,
          d.cy + d.hgt * 0.04, -d.len * 0.24, 0.5, 0, side * 1.5],
        [cyl(0.016, 0.013, d.cy + 0.05), boneDark, side * d.wid * 0.22,
          (d.cy + 0.05) / 2, d.len * 0.05, 0.08, 0, side * 0.08],
        [box(0.16, 0.025, 0.24), boneDark, side * d.wid * 0.22, 0.02, d.len * 0.12],
      );
    }
  } else if (species === 'tartaruga') {
    // Casco ósseo fica: cúpula de placas + borda + nadadeiras.
    specs.push(
      [sph(0.54), boneDark, 0, 0.3, 0, 0, 0, 0, 1, 0.55, 1.2],
      [cyl(0.52, 0.57, 0.1), bone, 0, 0.16, 0, 0, 0, 0, 1, 1, 1.18],
      [sph(0.2), bone, 0, 0.56, 0.18, 0, 0, 0, 1, 0.36, 1],
      [sph(0.18), bone, 0, 0.54, -0.26, 0, 0, 0, 1, 0.36, 1],
      [cyl(0.045, 0.06, 0.3), bone, 0, 0.32, 0.66, Math.PI / 2.4],
    );
    for (const side of [-1, 1]) {
      for (const front of [true, false]) {
        specs.push([
          sph(0.19), bone, side * 0.58, 0.14, front ? 0.38 : -0.44,
          0, side * (front ? 0.45 : -0.45), 0, 1.3, 0.24, 0.82,
        ]);
      }
    }
  } else if (species === 'caranguejo') {
    // Carapaça vazia com placas, pinças e patas articuladas.
    specs.push(
      [sph(0.34), 0xd88a62, 0, 0.22, 0, 0, 0, 0, 1.3, 0.42, 0.94],
      [box(0.36, 0.04, 0.3), 0xe8a878, 0, 0.34, 0.02, 0.08],
    );
    for (const side of [-1, 1]) {
      specs.push(
        [sph(0.16), 0xe8a878, side * 0.44, 0.16, 0.36, 0, side * -0.3, 0, 0.82, 0.9, 1.3],
        [cone(0.075, 0.3), bone, side * 0.48, 0.18, 0.62, 1.35, 0, side * 0.2, 0.72, 1, 1],
      );
      for (let i = 0; i < 3; i++) {
        specs.push([
          cyl(0.026, 0.012, 0.56), boneDark,
          side * 0.56, 0.1, 0.14 - i * 0.17, 0.1, 0, side * 1.18,
        ]);
      }
    }
  } else if (species !== 'peixe') {
    // Quatro pernas com junta; focinho/presas/chifres/cauda.
    for (const front of [true, false]) {
      for (const side of [-1, 1]) {
        const x = side * d.wid * 0.42;
        const z = (front ? 1 : -1) * d.len * 0.34;
        specs.push(
          [cyl(0.034, 0.027, d.cy * 0.62), bone, x, d.cy * 0.72, z,
            front ? 0.1 : -0.1, 0, side * 0.12],
          [sph(0.048), boneDark, x + side * 0.03, d.cy * 0.42, z],
          [cyl(0.025, 0.018, d.cy * 0.5), boneDark, x + side * 0.04,
            d.cy * 0.2, z + (front ? 0.03 : -0.03), front ? -0.08 : 0.08, 0, side * 0.06],
          [box(0.1, 0.04, 0.18), boneDark, x + side * 0.05, 0.025, z + 0.05],
        );
      }
    }
    if (species === 'porco') {
      specs.push(
        [cone(0.2, 0.44), bone, 0, 0.62, 1.02, Math.PI / 2 + 0.18, 0, 0, 0.88, 1, 1],
        [cone(0.035, 0.26), bone, -0.18, 0.54, 1.14, 0.55, 0, 0.55],
        [cone(0.035, 0.26), bone, 0.18, 0.54, 1.14, 0.55, 0, -0.55],
        [cyl(0.02, 0.01, 0.38), boneDark, 0, 0.8, -0.94, 0.8],
      );
    } else if (species === 'cabra') {
      specs.push(
        [cone(0.15, 0.42), bone, 0, 1.12, 0.96, Math.PI / 2 + 0.28, 0, 0, 0.72, 0.82, 1],
        [cone(0.055, 0.52), boneDark, -0.16, 1.6, 0.46, -0.95, 0, 0.38],
        [cone(0.055, 0.52), boneDark, 0.16, 1.6, 0.46, -0.95, 0, -0.38],
        [cyl(0.09, 0.13, 0.5), bone, 0, 1.04, 0.52, 0.55],
      );
    } else if (species === 'lagarto') {
      // Mandíbula e cauda de vértebras decrescentes.
      specs.push(
        [box(0.18, 0.035, 0.42), bone, 0, 0.13, 0.68],
        [cone(0.15, 0.44), bone, 0, 0.22, 0.64, Math.PI / 2 + 0.08, 0, 0, 0.82, 0.6, 1],
      );
      for (let i = 0; i < 6; i++) {
        specs.push([
          sph(0.055 - i * 0.006), i % 2 ? boneDark : bone,
          0, 0.18 - i * 0.012, -0.52 - i * 0.15,
        ]);
      }
    }
  }
  if (species === 'peixe') {
    // Espinha com costelas finas, crânio e leque da cauda.
    specs.push(
      [cone(0.14, 0.34), bone, 0, 0, 0.52, Math.PI / 2, 0, 0, 0.72, 0.8, 1],
    );
    for (const tilt of [-0.55, -0.25, 0, 0.25, 0.55]) {
      specs.push([
        cyl(0.012, 0.007, d.len * 0.46), boneDark, 0,
        Math.sin(tilt) * d.hgt * 0.62, -d.len * 0.8,
        Math.PI / 2 + tilt, 0, 0,
      ]);
    }
    for (const side of [-1, 1]) {
      specs.push([
        cyl(0.014, 0.009, 0.3), boneDark, side * 0.2, -0.08, 0.12,
        0.25, 0, side * 1.15,
      ]);
    }
  }
  const skeleton = new THREE.Group();
  skeleton.add(mergedMesh(specs, mat));
  skeleton.visible = false;
  return { meat, skeleton };
}

function buildAnimalModel(
  species: Species,
  mat: THREE.Material,
): { group: THREE.Group; parts: Record<string, THREE.Object3D> } {
  const group = new THREE.Group();
  const parts: Record<string, THREE.Object3D> = {};
  const add = (name: string, mesh: THREE.Object3D, x = 0, y = 0, z = 0) => {
    mesh.position.set(x, y, z);
    group.add(mesh);
    parts[name] = mesh;
    return mesh;
  };
  const noShadow = (mesh: THREE.Mesh) => {
    mesh.castShadow = false;
    return mesh;
  };
  switch (species) {
    case 'caranguejo': {
      add('body', mergedMesh([
        // Carapaça larga e achatada com borda e placas.
        [sph(0.32), 0xc9502f, 0, 0.17, 0, 0, 0, 0, 1.35, 0.48, 0.95],
        [sph(0.27), 0xe06a3e, 0, 0.24, 0.02, 0, 0, 0, 1.3, 0.48, 0.9],
        [box(0.34, 0.05, 0.3), 0xf08a55, 0, 0.32, 0.02, 0.08],
        [box(0.2, 0.04, 0.2), 0xd95f3d, -0.24, 0.29, -0.05, 0.05, 0.3, 0.08],
        [box(0.2, 0.04, 0.2), 0xd95f3d, 0.24, 0.29, -0.05, 0.05, -0.3, -0.08],
        // Olhos em pedúnculo, bem visíveis de frente.
        [cyl(0.018, 0.024, 0.2), 0xa63e24, -0.1, 0.4, 0.24, 0.35, 0, 0.12],
        [cyl(0.018, 0.024, 0.2), 0xa63e24, 0.1, 0.4, 0.24, 0.35, 0, -0.12],
        [sph(0.052), 0x241209, -0.13, 0.52, 0.3],
        [sph(0.052), 0x241209, 0.13, 0.52, 0.3],
        [sph(0.018), 0xfff2dd, -0.15, 0.56, 0.34],
        [sph(0.018), 0xfff2dd, 0.11, 0.56, 0.34],
        [box(0.5, 0.025, 0.045), 0xa63e24, 0, 0.335, 0.14, 0.1],
        [box(0.56, 0.025, 0.045), 0xa63e24, 0, 0.325, -0.04, 0.05],
        [box(0.46, 0.025, 0.04), 0xa63e24, 0, 0.3, -0.2, 0],
        [cyl(0.008, 0.012, 0.3), 0x8a341f, -0.16, 0.3, 0.36, 1.15, 0, 0.5],
        [cyl(0.008, 0.012, 0.3), 0x8a341f, 0.16, 0.3, 0.36, 1.15, 0, -0.5],
        [box(0.16, 0.035, 0.05), 0x7a2c18, 0, 0.16, 0.34],
      ], mat));
      // Pinças separadas: palma + dedo fixo + dedo móvel curvado.
      for (const side of [-1, 1]) {
        const claw = mergedMesh([
          [cyl(0.045, 0.06, 0.24), 0xc9502f, side * 0.08, 0.02, 0.08, 1.1, 0, side * -0.5],
          [sph(0.17), 0xe87a4e, side * 0.13, 0.06, 0.24, 0, side * -0.25, 0, 0.82, 0.95, 1.3],
          [cone(0.085, 0.3), 0xf2a06e, side * 0.1, 0.1, 0.5, 1.35, 0, side * 0.28, 0.75, 1, 1],
          [cone(0.065, 0.26), 0xf7b98a, side * 0.2, 0.02, 0.47, 1.5, 0, side * -0.18, 0.7, 1, 1],
        ], mat);
        add(side < 0 ? 'clawL' : 'clawR', claw, side * 0.28, 0.14, 0.18);
      }
      // Três patas articuladas por lado, pivô no corpo.
      for (const side of [-1, 1]) {
        for (let i = 0; i < 3; i++) {
          const z = 0.14 - i * 0.17;
          const leg = noShadow(mergedMesh([
            [cyl(0.032, 0.024, 0.34), 0xc24e30, side * 0.16, 0.1, 0, 0, 0, side * 1.05],
            [cyl(0.022, 0.01, 0.34), 0xa63e24, side * 0.34, -0.06, -0.02, 0.15, 0, side * 0.45],
            [cone(0.025, 0.14), 0x8a341f, side * 0.44, -0.2, -0.04, 0.4, 0, side * 0.25],
          ], mat));
          add(`${side < 0 ? 'legL' : 'legR'}${i}`, leg, side * 0.3, 0.2, z);
        }
      }
      break;
    }
    case 'gaivota': {
      add('body', mergedMesh([
        // Corpo alongado, peito branco e manto cinza-azulado.
        [sph(0.25), 0xf2f6f8, 0, 0.34, 0.02, -0.18, 0, 0, 0.82, 0.82, 1.55],
        [sph(0.23), 0x8fa8b8, 0, 0.45, -0.1, -0.12, 0, 0, 0.78, 0.55, 1.4],
        [box(0.3, 0.035, 0.34), 0x74909f, 0, 0.42, -0.48, -0.18],
        [box(0.2, 0.03, 0.18), 0xdfe8ec, 0, 0.4, -0.58, -0.3],
        [cyl(0.09, 0.12, 0.3), 0xf2f6f8, 0, 0.44, 0.3, 0.55],
        [cone(0.09, 0.3), 0xdfe8ec, -0.07, 0.4, -0.62, -1.35, 0, 0.18, 0.7, 0.35, 1],
        [cone(0.09, 0.3), 0xdfe8ec, 0.07, 0.4, -0.62, -1.35, 0, -0.18, 0.7, 0.35, 1],
      ], mat));
      const head = mergedMesh([
        [sph(0.15), 0xf7fafc, 0, 0.06, 0.05, 0, 0, 0, 0.9, 0.95, 1.05],
        [cone(0.045, 0.34), 0xe8a33d, 0, 0.02, 0.3, Math.PI / 2 + 0.12, 0, 0, 0.75, 1, 1],
        [sph(0.022), 0xc23b2a, 0, -0.03, 0.38],
        [sph(0.03), 0x22303a, -0.1, 0.11, 0.13],
        [sph(0.03), 0x22303a, 0.1, 0.11, 0.13],
      ], mat);
      add('head', head, 0, 0.52, 0.34);
      for (const side of [-1, 1]) {
        const leg = noShadow(mergedMesh([
          [cyl(0.016, 0.016, 0.3), 0xe8a33d, 0, -0.15, 0],
          [box(0.13, 0.025, 0.2), 0xe8a33d, 0, -0.3, 0.05],
          [cone(0.035, 0.12), 0xd98f2e, -0.045, -0.3, 0.14, Math.PI / 2, 0.35, 0, 0.5, 1, 1],
          [cone(0.035, 0.12), 0xd98f2e, 0.045, -0.3, 0.14, Math.PI / 2, -0.35, 0, 0.5, 1, 1],
        ], mat));
        add(side < 0 ? 'legL' : 'legR', leg, side * 0.09, 0.31, 0.03);
      }
      // Asa em dois trechos afunilados, ponta preta; pivô no ombro
      // e ponta com atraso próprio na batida.
      for (const side of [-1, 1]) {
        const wingGroup = new THREE.Group();
        const inner = mergedMesh([
          [box(0.62, 0.035, 0.36), 0xa9bfcc, side * 0.31, 0, -0.03, 0, side * -0.08, 0],
          [box(0.5, 0.03, 0.24), 0x8fa8b8, side * 0.34, -0.012, -0.14, 0, side * -0.18, 0],
          [box(0.56, 0.04, 0.07), 0xf2f6f8, side * 0.32, 0.012, -0.16, 0, side * -0.1, 0],
          [box(0.5, 0.038, 0.06), 0x5d7684, side * 0.34, 0.014, 0.08, 0, side * -0.06, 0],
        ], mat);
        wingGroup.add(inner);
        const tip = mergedMesh([
          [box(0.58, 0.028, 0.27), 0x74909f, side * 0.29, 0, -0.05, 0, side * -0.16, 0],
          [box(0.34, 0.026, 0.18), 0x33424e, side * 0.62, 0, -0.12, 0, side * -0.3, 0],
        ], mat);
        tip.position.set(side * 0.6, 0, -0.04);
        wingGroup.add(tip);
        parts[side < 0 ? 'wingTipL' : 'wingTipR'] = tip;
        add(side < 0 ? 'wingL' : 'wingR', wingGroup, side * 0.15, 0.47, 0.05);
      }
      break;
    }
    case 'tartaruga': {
      add('body', mergedMesh([
        // Casco em cúpula com borda/plastrão e placas em relevo.
        [sph(0.54), 0x4c7a3c, 0, 0.24, 0, 0, 0, 0, 1, 0.62, 1.2],
        [sph(0.5), 0x5d8a4a, 0, 0.34, 0, 0, 0, 0, 0.96, 0.62, 1.16],
        [cyl(0.52, 0.56, 0.12), 0x8a9a5e, 0, 0.16, 0, 0, 0, 0, 1, 1, 1.18],
        [sph(0.21), 0x7fae5e, 0, 0.58, 0.18, 0, 0, 0, 1, 0.42, 1],
        [sph(0.19), 0x6a9a52, 0, 0.56, -0.24, 0, 0, 0, 1, 0.42, 1],
        [sph(0.16), 0x86b464, -0.27, 0.5, 0.02, 0, 0, 0.25, 1, 0.42, 1],
        [sph(0.16), 0x86b464, 0.27, 0.5, 0.02, 0, 0, -0.25, 1, 0.42, 1],
        [cone(0.07, 0.2), 0x6a9a52, 0, 0.2, -0.68, -1.2],
        [box(0.2, 0.07, 0.12), 0x6a9a52, -0.42, 0.24, 0.42, 0, 0.65, 0.2],
        [box(0.2, 0.07, 0.12), 0x6a9a52, 0.42, 0.24, 0.42, 0, -0.65, -0.2],
        [box(0.12, 0.07, 0.22), 0x7fae5e, -0.54, 0.22, 0, 0, 0, 0.25],
        [box(0.12, 0.07, 0.22), 0x7fae5e, 0.54, 0.22, 0, 0, 0, -0.25],
        [box(0.2, 0.07, 0.12), 0x6a9a52, -0.42, 0.24, -0.44, 0, -0.65, 0.2],
        [box(0.2, 0.07, 0.12), 0x6a9a52, 0.42, 0.24, -0.44, 0, 0.65, -0.2],
        [box(0.24, 0.05, 0.1), 0x8a9a5e, 0, 0.3, 0.58, 0.25],
      ], mat));
      const head = mergedMesh([
        [cyl(0.075, 0.095, 0.28), 0x7fae5e, 0, 0, 0.08, Math.PI / 2.4],
        [sph(0.145), 0x8ab86a, 0, 0.05, 0.28, 0, 0, 0, 0.88, 0.82, 1.05],
        [cone(0.07, 0.16), 0x74975a, 0, 0.01, 0.44, Math.PI / 2, 0, 0, 0.8, 0.65, 1],
        [sph(0.032), 0x22301a, -0.1, 0.1, 0.36],
        [sph(0.032), 0x22301a, 0.1, 0.1, 0.36],
      ], mat);
      add('head', head, 0, 0.27, 0.55);
      // Quatro nadadeiras/pernas presas sob a borda do casco.
      for (const side of [-1, 1]) {
        for (const front of [true, false]) {
          const flipper = noShadow(mergedMesh([
            [sph(0.2), 0x7fae5e, side * 0.16, -0.03, front ? 0.04 : -0.04,
              0, side * (front ? 0.45 : -0.45), side * -0.12, 1.3, 0.3, 0.82],
            [cone(0.045, 0.13), 0xe8e0c8, side * 0.34, -0.06, front ? 0.16 : -0.16,
              Math.PI / 2, side * (front ? -0.5 : 0.5), 0, 0.6, 1, 1],
          ], mat));
          add(
            `${front ? 'legF' : 'legB'}${side < 0 ? 'L' : 'R'}`,
            flipper, side * 0.42, 0.17, front ? 0.36 : -0.42,
          );
        }
      }
      break;
    }
    case 'porco': {
      add('body', mergedMesh([
        // Corpo barriludo, ombro alto e crina de cerdas.
        [sph(0.54), 0x74523e, 0, 0.66, -0.04, 0, 0, 0, 0.92, 0.9, 1.32],
        [sph(0.44), 0x86644c, 0, 0.82, 0.18, 0, 0, 0, 0.92, 0.78, 1.05],
        [sph(0.42), 0x7d5c44, 0, 0.72, -0.48, 0, 0, 0, 0.9, 0.84, 0.95],
        [cone(0.09, 0.3), 0x4c3423, 0, 1.16, 0.34, -0.45, 0, 0, 0.45, 1, 1],
        [cone(0.09, 0.34), 0x4c3423, 0, 1.18, 0.08, -0.55, 0, 0, 0.45, 1, 1],
        [cone(0.08, 0.3), 0x543a28, 0, 1.14, -0.2, -0.65, 0, 0, 0.45, 1, 1],
        [cone(0.07, 0.24), 0x543a28, 0, 1.06, -0.46, -0.75, 0, 0, 0.45, 1, 1],
        [sph(0.42), 0x9a7a62, 0, 0.42, -0.05, 0, 0, 0, 0.88, 0.62, 1.2],
        [sph(0.26), 0x86644c, -0.36, 0.78, 0.3, 0, 0, 0.25, 0.55, 0.85, 1],
        [sph(0.26), 0x86644c, 0.36, 0.78, 0.3, 0, 0, -0.25, 0.55, 0.85, 1],
        [sph(0.3), 0x5d4030, -0.3, 0.92, -0.42, 0, 0, 0.2, 0.6, 0.7, 1],
        [sph(0.3), 0x5d4030, 0.3, 0.92, -0.42, 0, 0, -0.2, 0.6, 0.7, 1],
      ], mat));
      const head = mergedMesh([
        [sph(0.34), 0x86644c, 0, 0, 0.08, 0.12, 0, 0, 0.9, 0.92, 1.05],
        [cone(0.24, 0.42), 0x7d5c44, 0, -0.08, 0.38, Math.PI / 2 + 0.18, 0, 0, 0.88, 1, 1],
        [cyl(0.13, 0.16, 0.16), 0xc49a8a, 0, -0.14, 0.58, Math.PI / 2 + 0.18],
        [sph(0.032), 0x6e4c42, -0.055, -0.13, 0.67],
        [sph(0.032), 0x6e4c42, 0.055, -0.13, 0.67],
        [cone(0.12, 0.3), 0x6e4c36, -0.22, 0.32, -0.02, -0.25, 0, 0.42, 0.72, 1, 1],
        [cone(0.12, 0.3), 0x6e4c36, 0.22, 0.32, -0.02, -0.25, 0, -0.42, 0.72, 1, 1],
        [cone(0.07, 0.18), 0xa87a68, -0.23, 0.3, 0.02, -0.2, 0, 0.42, 0.55, 1, 1],
        [cone(0.07, 0.18), 0xa87a68, 0.23, 0.3, 0.02, -0.2, 0, -0.42, 0.55, 1, 1],
        [cone(0.035, 0.24), 0xf2e4c8, -0.17, -0.16, 0.5, 0.55, 0, 0.55],
        [cone(0.035, 0.24), 0xf2e4c8, 0.17, -0.16, 0.5, 0.55, 0, -0.55],
        [sph(0.042), 0x2e2018, -0.21, 0.12, 0.3],
        [sph(0.042), 0x2e2018, 0.21, 0.12, 0.3],
        [sph(0.13), 0x9a7a62, -0.24, -0.08, 0.22, 0, 0, 0.2, 0.7, 0.85, 1],
        [sph(0.13), 0x9a7a62, 0.24, -0.08, 0.22, 0, 0, -0.2, 0.7, 0.85, 1],
        [box(0.2, 0.045, 0.08), 0x4c3423, -0.18, 0.2, 0.3, 0, 0, 0.25],
        [box(0.2, 0.045, 0.08), 0x4c3423, 0.18, 0.2, 0.3, 0, 0, -0.25],
      ], mat);
      add('head', head, 0, 0.72, 0.62);
      const tail = noShadow(mergedMesh([
        [cyl(0.028, 0.018, 0.34), 0x6e4c36, 0, -0.1, -0.12, 0.8],
        [sph(0.07), 0x4c3423, 0, -0.28, -0.24, 0, 0, 0, 0.8, 1.25, 0.8],
      ], mat));
      add('tail', tail, 0, 0.86, -0.78);
      // Quatro pernas com coxa, canela e casco, pivô no quadril.
      for (const front of [true, false]) {
        for (const side of [-1, 1]) {
          const leg = noShadow(mergedMesh([
            [sph(0.16), 0x74523e, 0, -0.12, 0, 0, 0, 0, 0.78, 1.25, 0.95],
            [cyl(0.075, 0.055, 0.42), 0x6e4c36, 0, -0.38, 0.01],
            [box(0.14, 0.09, 0.2), 0x3e2a1c, 0, -0.62, 0.05],
            [box(0.055, 0.07, 0.1), 0x2e2018, -0.04, -0.64, 0.15],
            [box(0.055, 0.07, 0.1), 0x2e2018, 0.04, -0.64, 0.15],
          ], mat));
          add(
            `${front ? 'legF' : 'legB'}${side < 0 ? 'L' : 'R'}`,
            leg, side * 0.29, 0.68, front ? 0.42 : -0.5,
          );
        }
      }
      break;
    }
    case 'peixe': {
      add('body', mergedMesh([
        // Corpo fusiforme estreito, barriga clara e faixa lateral.
        [sph(0.3), 0x2f9ec4, 0, 0, 0, 0, 0, 0, 0.5, 0.82, 1.65],
        [sph(0.24), 0x8fc6de, 0, -0.08, 0.1, 0, 0, 0, 0.46, 0.66, 1.35],
        [box(0.025, 0.07, 0.72), 0xe87a3d, -0.145, 0.01, -0.02],
        [box(0.025, 0.07, 0.72), 0xe87a3d, 0.145, 0.01, -0.02],
        [cone(0.16, 0.4), 0xe87a3d, 0, 0.3, -0.08, -0.42, 0, 0, 0.18, 1, 1],
        [cone(0.1, 0.24), 0x2f9ec4, 0, -0.24, -0.22, 0.5, 0, 0, 0.18, 1, 1],
        [sph(0.042), 0x17384a, -0.12, 0.08, 0.36],
        [sph(0.042), 0x17384a, 0.12, 0.08, 0.36],
        [cone(0.09, 0.18), 0x2786ab, 0, -0.03, 0.5, Math.PI / 2, 0, 0, 0.72, 0.72, 1],
        [box(0.02, 0.34, 0.055), 0x1f6e8c, -0.15, 0, 0.28, 0, 0, 0.28],
        [box(0.02, 0.34, 0.055), 0x1f6e8c, 0.15, 0, 0.28, 0, 0, -0.28],
        [sph(0.045), 0x8fc6de, -0.145, 0.12, 0.02, 0, 0, 0, 0.35, 1, 1],
        [sph(0.045), 0x8fc6de, 0.145, 0.12, 0.02, 0, 0, 0, 0.35, 1, 1],
        [sph(0.04), 0xe8a33d, -0.14, -0.1, -0.2, 0, 0, 0, 0.35, 1, 1],
        [sph(0.04), 0xe8a33d, 0.14, -0.1, -0.2, 0, 0, 0, 0.35, 1, 1],
        [box(0.03, 0.05, 0.16), 0x1f6e8c, 0, 0.26, 0.16, -0.3],
        [box(0.03, 0.05, 0.16), 0x1f6e8c, 0, 0.27, -0.02, -0.3],
        [box(0.03, 0.05, 0.16), 0x1f6e8c, 0, 0.25, -0.2, -0.3],
      ], mat));
      for (const side of [-1, 1]) {
        const fin = noShadow(mergedMesh([
          [cone(0.12, 0.3), 0xe87a3d, side * 0.1, -0.05, -0.04, 0.25, 0, side * 1.15, 0.22, 1, 1],
        ], mat));
        add(side < 0 ? 'finL' : 'finR', fin, side * 0.13, -0.06, 0.16);
      }
      // Cauda bifurcada em pivô próprio, ondulando atrás do corpo.
      const tail = mergedMesh([
        [cyl(0.055, 0.085, 0.24), 0x2f9ec4, 0, 0, -0.1, Math.PI / 2],
        [cone(0.19, 0.42), 0xe87a3d, 0, 0.13, -0.34, -Math.PI / 2 - 0.38, 0, 0, 0.16, 1, 1],
        [cone(0.19, 0.42), 0xe87a3d, 0, -0.13, -0.34, -Math.PI / 2 + 0.38, 0, 0, 0.16, 1, 1],
      ], mat);
      add('tail', tail, 0, 0, -0.44);
      break;
    }
    case 'lagarto': {
      add('body', mergedMesh([
        // Corpo baixo e comprido, dorso com crista e manchas.
        [sph(0.3), 0x6f8f3e, 0, 0.18, 0, 0, 0, 0, 0.72, 0.48, 1.65],
        [sph(0.24), 0x87a94e, 0, 0.24, 0.16, 0, 0, 0, 0.66, 0.42, 1.25],
        [box(0.05, 0.09, 0.72), 0xd8c95e, 0, 0.34, -0.05, -0.08],
        [sph(0.07), 0x4c6e2e, -0.13, 0.3, 0.22, 0, 0, 0, 1, 0.45, 1],
        [sph(0.06), 0x4c6e2e, 0.14, 0.29, -0.08, 0, 0, 0, 1, 0.45, 1],
        [sph(0.055), 0xd8c95e, -0.1, 0.28, -0.34, 0, 0, 0, 1, 0.45, 1],
        [cone(0.045, 0.16), 0xd8c95e, 0, 0.42, 0.3, -0.25, 0, 0, 0.4, 1, 1],
        [cone(0.05, 0.19), 0xd8c95e, 0, 0.44, 0.1, -0.3, 0, 0, 0.4, 1, 1],
        [cone(0.05, 0.19), 0xd8c95e, 0, 0.43, -0.12, -0.35, 0, 0, 0.4, 1, 1],
        [cone(0.045, 0.16), 0xd8c95e, 0, 0.4, -0.34, -0.4, 0, 0, 0.4, 1, 1],
        [sph(0.16), 0xd8c95e, 0, 0.08, 0.34, 0, 0, 0, 0.75, 0.55, 1],
      ], mat));
      const head = mergedMesh([
        [cone(0.17, 0.42), 0x7fa34a, 0, 0, 0.14, Math.PI / 2 + 0.08, 0, 0, 0.82, 0.62, 1],
        [sph(0.045), 0x2e3d1a, -0.11, 0.07, 0.13],
        [sph(0.045), 0x2e3d1a, 0.11, 0.07, 0.13],
        [box(0.035, 0.018, 0.2), 0xc94f68, 0, -0.035, 0.4],
        [box(0.035, 0.018, 0.2), 0xc94f68, 0, -0.035, 0.4],
        [cone(0.035, 0.12), 0xc94f68, -0.035, -0.04, 0.55, Math.PI / 2, 0.35, 0, 0.5, 0.5, 1],
        [cone(0.035, 0.12), 0xc94f68, 0.035, -0.04, 0.55, Math.PI / 2, -0.35, 0, 0.5, 0.5, 1],
        [box(0.2, 0.04, 0.3), 0x557534, 0, -0.07, 0.16],
      ], mat);
      add('head', head, 0, 0.2, 0.48);
      const tail = mergedMesh([
        [cone(0.13, 0.85), 0x64863a, 0, 0.02, -0.42, -Math.PI / 2 - 0.06, 0, 0, 0.72, 0.55, 1],
        [box(0.04, 0.07, 0.58), 0xd8c95e, 0, 0.1, -0.42, -0.06],
      ], mat);
      add('tail', tail, 0, 0.16, -0.46);
      for (const front of [true, false]) {
        for (const side of [-1, 1]) {
          const leg = noShadow(mergedMesh([
            [cyl(0.045, 0.032, 0.34), 0x64863a, side * 0.14, -0.03, 0, 0, 0, side * 1.05],
            [cyl(0.03, 0.018, 0.3), 0x557534, side * 0.3, -0.13, front ? 0.04 : -0.04,
              front ? -0.25 : 0.25, 0, side * 0.42],
            [box(0.16, 0.035, 0.2), 0x4c6e2e, side * 0.38, -0.24, front ? 0.1 : -0.1],
          ], mat));
          add(`${front ? 'legF' : 'legB'}${side < 0 ? 'L' : 'R'}`,
            leg, side * 0.18, 0.24, front ? 0.32 : -0.34);
        }
      }
      break;
    }
    case 'cabra': {
      add('body', mergedMesh([
        [sph(0.48), 0xd8cbb8, 0, 0.78, -0.03, 0, 0, 0, 0.86, 0.9, 1.32],
        [sph(0.38), 0xe6dccb, 0, 0.9, 0.22, 0, 0, 0, 0.84, 0.78, 1],
        [sph(0.3), 0xb89a78, -0.24, 0.82, -0.34, 0, 0, 0.2, 0.7, 0.72, 1],
        [sph(0.24), 0x9a7a5c, 0.28, 0.72, 0.08, 0, 0, -0.15, 0.65, 0.7, 1],
        [cyl(0.14, 0.18, 0.52), 0xd8cbb8, 0, 1.0, 0.48, 0.55],
        [box(0.42, 0.07, 0.62), 0x9a7a5c, 0, 1.16, -0.08, -0.06],
        [sph(0.3), 0xe6dccb, 0, 0.52, -0.05, 0, 0, 0, 0.85, 0.6, 1.15],
      ], mat));
      const head = mergedMesh([
        [sph(0.27), 0xe6dccb, 0, 0, 0.05, 0.18, 0, 0, 0.78, 0.92, 1.05],
        [cone(0.17, 0.4), 0xd8cbb8, 0, -0.12, 0.34, Math.PI / 2 + 0.28, 0, 0, 0.72, 0.82, 1],
        [sph(0.075), 0xb89a78, 0, -0.2, 0.52, 0, 0, 0, 0.85, 0.62, 0.8],
        [cone(0.055, 0.24), 0x8a6a4c, 0, -0.38, 0.38, 0.25],
        // Chifres curvos para trás e orelhas caídas.
        [cone(0.055, 0.48), 0x8a7a68, -0.16, 0.34, -0.12, -0.95, 0, 0.38],
        [cone(0.055, 0.48), 0x8a7a68, 0.16, 0.34, -0.12, -0.95, 0, -0.38],
        [cone(0.09, 0.3), 0xcbb99e, -0.3, 0.08, -0.02, -0.2, 0, 1.05, 0.55, 1, 1],
        [cone(0.09, 0.3), 0xcbb99e, 0.3, 0.08, -0.02, -0.2, 0, -1.05, 0.55, 1, 1],
        [sph(0.04), 0x33261a, -0.17, 0.1, 0.24],
        [sph(0.04), 0x33261a, 0.17, 0.1, 0.24],
        [sph(0.04), 0x33261a, 0.17, 0.1, 0.24],
        [cyl(0.062, 0.062, 0.045), 0x6e5c4a, -0.2, 0.42, -0.2, -0.95, 0, 0.38],
        [cyl(0.062, 0.062, 0.045), 0x6e5c4a, 0.2, 0.42, -0.2, -0.95, 0, -0.38],
        [cyl(0.05, 0.05, 0.04), 0x6e5c4a, -0.25, 0.52, -0.3, -0.95, 0, 0.38],
        [cyl(0.05, 0.05, 0.04), 0x6e5c4a, 0.25, 0.52, -0.3, -0.95, 0, -0.38],
        [box(0.07, 0.025, 0.12), 0x33261a, -0.17, 0.12, 0.27, 0, 0, 0.5],
        [box(0.07, 0.025, 0.12), 0x33261a, 0.17, 0.12, 0.27, 0, 0, -0.5],
      ], mat);
      add('head', head, 0, 1.02, 0.58);
      const tail = noShadow(mergedMesh([
        [cone(0.07, 0.34), 0xd8cbb8, 0, 0.1, -0.08, -0.7],
      ], mat));
      add('tail', tail, 0, 0.98, -0.66);
      for (const front of [true, false]) {
        for (const side of [-1, 1]) {
          const leg = noShadow(mergedMesh([
            [cyl(0.075, 0.052, 0.52), 0xd8cbb8, 0, -0.26, 0],
            [cyl(0.048, 0.038, 0.42), 0xcbb99e, 0, -0.66, 0.01],
            [box(0.11, 0.08, 0.17), 0x5d4a38, 0, -0.9, 0.04],
          ], mat));
          add(`${front ? 'legF' : 'legB'}${side < 0 ? 'L' : 'R'}`,
            leg, side * 0.25, 0.94, front ? 0.38 : -0.44);
        }
      }
      break;
    }
    case 'garca': {
      add('body', mergedMesh([
        [sph(0.3), 0xe8edf0, 0, 0.78, -0.02, -0.12, 0, 0, 0.78, 0.82, 1.5],
        [sph(0.26), 0xb9c8d2, 0, 0.9, -0.14, -0.1, 0, 0, 0.74, 0.58, 1.35],
        [box(0.26, 0.035, 0.42), 0x8fa8b8, 0, 0.86, -0.52, -0.2],
        [sph(0.2), 0xd7e2e8, -0.2, 0.94, 0.08, 0, 0, 0.2, 0.65, 0.6, 1.15],
        [sph(0.2), 0xd7e2e8, 0.2, 0.94, 0.08, 0, 0, -0.2, 0.65, 0.6, 1.15],
        [box(0.2, 0.04, 0.3), 0x46545e, 0, 0.98, -0.3, -0.15],
      ], mat));
      // Pescoço em S em pivô próprio (v10): voando ele dobra
      // para a frente e a cabeça, em pivô separado, compensa
      // para o bico continuar na linha do corpo deitado.
      const neck = mergedMesh([
        [cyl(0.055, 0.07, 0.52), 0xf2f5f7, 0, 0.16, -0.08, 0.48],
        [cyl(0.05, 0.058, 0.46), 0xe8edf0, 0, 0.48, 0.04, -0.42],
      ], mat);
      add('neck', neck, 0, 0.86, 0.3);
      const head = mergedMesh([
        [sph(0.13), 0xf7fafc, 0, 0, 0, 0, 0, 0, 0.78, 0.82, 1.25],
        [cone(0.045, 0.58), 0xe8b83d, 0, -0.03, 0.36, Math.PI / 2 + 0.06, 0, 0, 0.62, 1, 1],
        [cone(0.035, 0.3), 0x33424e, 0, 0.08, -0.18, -1.15],
        [sph(0.03), 0x22303a, -0.085, 0.04, 0.08],
        [sph(0.03), 0x22303a, 0.085, 0.04, 0.08],
        [box(0.025, 0.035, 0.24), 0x33424e, -0.095, 0.05, -0.02, 0, 0.15, 0],
        [box(0.025, 0.035, 0.24), 0x33424e, 0.095, 0.05, -0.02, 0, -0.15, 0],
        [cone(0.03, 0.34), 0x46545e, 0, 0.14, -0.24, -1.3],
      ], mat);
      add('head', head, 0, 1.54, 0.46);
      for (const side of [-1, 1]) {
        const leg = noShadow(mergedMesh([
          [cyl(0.022, 0.018, 0.72), 0x5d6a72, 0, -0.36, 0],
          [box(0.2, 0.025, 0.26), 0x5d6a72, 0, -0.73, 0.06],
          [cone(0.035, 0.18), 0x4c5a62, -0.06, -0.73, 0.18, Math.PI / 2, 0.4, 0, 0.45, 1, 1],
          [cone(0.035, 0.18), 0x4c5a62, 0.06, -0.73, 0.18, Math.PI / 2, -0.4, 0, 0.45, 1, 1],
        ], mat));
        add(side < 0 ? 'legL' : 'legR', leg, side * 0.11, 0.74, 0.02);
      }
      for (const side of [-1, 1]) {
        const wingGroup = new THREE.Group();
        const inner = mergedMesh([
          [box(0.78, 0.035, 0.42), 0xc3d2dc, side * 0.39, 0, -0.05, 0, side * -0.07, 0],
          [box(0.62, 0.03, 0.28), 0xa9bfcc, side * 0.42, -0.012, -0.17, 0, side * -0.16, 0],
        ], mat);
        wingGroup.add(inner);
        const tip = mergedMesh([
          [box(0.72, 0.028, 0.3), 0x8fa8b8, side * 0.36, 0, -0.06, 0, side * -0.14, 0],
          [box(0.42, 0.026, 0.2), 0x46545e, side * 0.76, 0, -0.14, 0, side * -0.28, 0],
        ], mat);
        tip.position.set(side * 0.74, 0, -0.05);
        wingGroup.add(tip);
        parts[side < 0 ? 'wingTipL' : 'wingTipR'] = tip;
        add(side < 0 ? 'wingL' : 'wingR', wingGroup, side * 0.16, 0.92, 0.04);
      }
      break;
    }
    case 'onca': {
      // Corpo musculoso e baixo, pelagem dourada com rosetas
      // escuras legíveis de longe — é o sinal de perigo da mata.
      const spots: PartSpec[] = [];
      const spotAt = (x: number, y: number, z: number, r: number) => {
        spots.push([sph(r), 0x3a2812, x, y, z, 0, 0, 0, 1, 0.42, 1]);
      };
      for (const [x, y, z, r] of [
        [-0.3, 0.92, 0.32, 0.085], [0.28, 0.95, 0.18, 0.075],
        [-0.36, 0.78, -0.02, 0.09], [0.37, 0.8, -0.16, 0.085],
        [-0.3, 0.9, -0.38, 0.08], [0.3, 0.92, -0.5, 0.075],
        [0, 1.02, 0.05, 0.08], [-0.16, 1.0, -0.28, 0.07],
        [0.18, 1.01, -0.42, 0.065], [0.05, 1.03, 0.42, 0.06],
      ] as const) spotAt(x, y, z, r);
      add('body', mergedMesh([
        [sph(0.5), 0xd8a84e, 0, 0.68, -0.05, 0, 0, 0, 0.84, 0.86, 1.42],
        [sph(0.42), 0xe2b45e, 0, 0.78, 0.3, 0, 0, 0, 0.88, 0.84, 1.0],
        [sph(0.4), 0xd8a84e, 0, 0.72, -0.52, 0, 0, 0, 0.86, 0.86, 0.95],
        [sph(0.4), 0xf0dcb0, 0, 0.44, -0.02, 0, 0, 0, 0.8, 0.6, 1.25],
        [sph(0.24), 0xd8a84e, -0.34, 0.72, 0.36, 0, 0, 0.2, 0.62, 0.95, 1],
        [sph(0.24), 0xd8a84e, 0.34, 0.72, 0.36, 0, 0, -0.2, 0.62, 0.95, 1],
        [sph(0.27), 0xc9983e, -0.32, 0.74, -0.52, 0, 0, 0.18, 0.62, 0.95, 1],
        [sph(0.27), 0xc9983e, 0.32, 0.74, -0.52, 0, 0, -0.18, 0.62, 0.95, 1],
        ...spots,
      ], mat));
      const head = mergedMesh([
        [sph(0.3), 0xe2b45e, 0, 0, 0.05, 0.08, 0, 0, 0.92, 0.9, 1.0],
        [sph(0.2), 0xf0dcb0, 0, -0.14, 0.24, 0, 0, 0, 0.9, 0.72, 1.0],
        [box(0.13, 0.07, 0.1), 0x8a4a3a, 0, -0.05, 0.42],
        [box(0.2, 0.035, 0.06), 0x3a2812, 0, -0.2, 0.4],
        [cone(0.035, 0.14), 0xfff6e0, -0.09, -0.26, 0.36, Math.PI],
        [cone(0.035, 0.14), 0xfff6e0, 0.09, -0.26, 0.36, Math.PI],
        [sph(0.11), 0xd8a84e, -0.22, 0.28, -0.08, 0, 0, 0.25, 1, 1, 0.55],
        [sph(0.11), 0xd8a84e, 0.22, 0.28, -0.08, 0, 0, -0.25, 1, 1, 0.55],
        [sph(0.06), 0x3a2812, -0.22, 0.3, -0.04, 0, 0, 0.25, 1, 1, 0.5],
        [sph(0.06), 0x3a2812, 0.22, 0.3, -0.04, 0, 0, -0.25, 1, 1, 0.5],
        [sph(0.045), 0x2a1a08, -0.16, 0.1, 0.3],
        [sph(0.045), 0x2a1a08, 0.16, 0.1, 0.3],
        [sph(0.05), 0x3a2812, -0.12, 0.3, 0.14, 0, 0, 0, 1, 0.5, 1],
        [sph(0.05), 0x3a2812, 0.14, 0.32, 0.1, 0, 0, 0, 1, 0.5, 1],
        [box(0.16, 0.04, 0.07), 0x3a2812, -0.16, 0.19, 0.32, 0, 0, 0.3],
        [box(0.16, 0.04, 0.07), 0x3a2812, 0.16, 0.19, 0.32, 0, 0, -0.3],
      ], mat);
      add('head', head, 0, 0.78, 0.68);
      const tail = noShadow(mergedMesh([
        [cyl(0.045, 0.035, 0.72), 0xd8a84e, 0, -0.18, -0.3, 0.85],
        [sph(0.055), 0x3a2812, 0, -0.34, -0.52, 0, 0, 0, 1, 0.7, 1],
        [sph(0.06), 0xd8a84e, 0, -0.46, -0.62],
        [sph(0.055), 0x3a2812, 0, -0.58, -0.7],
      ], mat));
      add('tail', tail, 0, 0.82, -0.82);
      for (const front of [true, false]) {
        for (const side of [-1, 1]) {
          const leg = noShadow(mergedMesh([
            [sph(0.15), 0xd8a84e, 0, -0.14, 0, 0, 0, 0, 0.8, 1.3, 0.95],
            [cyl(0.065, 0.05, 0.44), 0xe2b45e, 0, -0.42, 0.01],
            [sph(0.05), 0x3a2812, side * 0.06, -0.3, 0.05, 0, 0, 0, 0.7, 1, 1],
            [box(0.15, 0.09, 0.22), 0xf0dcb0, 0, -0.68, 0.05],
          ], mat));
          add(
            `${front ? 'legF' : 'legB'}${side < 0 ? 'L' : 'R'}`,
            leg, side * 0.27, 0.72, front ? 0.44 : -0.52,
          );
        }
      }
      break;
    }
    case 'javali': {
      // Maior e mais escuro que o porco do mato, ombro alto,
      // crina eriçada e presas curvas bem visíveis de frente.
      add('body', mergedMesh([
        [sph(0.58), 0x4c3826, 0, 0.68, -0.05, 0, 0, 0, 0.94, 0.92, 1.34],
        [sph(0.48), 0x5d4630, 0, 0.88, 0.2, 0, 0, 0, 0.94, 0.82, 1.05],
        [sph(0.44), 0x543e2a, 0, 0.74, -0.52, 0, 0, 0, 0.9, 0.86, 0.95],
        [cone(0.1, 0.42), 0x2e2014, 0, 1.28, 0.38, -0.4, 0, 0, 0.42, 1, 1],
        [cone(0.1, 0.46), 0x2e2014, 0, 1.3, 0.1, -0.5, 0, 0, 0.42, 1, 1],
        [cone(0.09, 0.4), 0x382818, 0, 1.24, -0.2, -0.6, 0, 0, 0.42, 1, 1],
        [cone(0.08, 0.32), 0x382818, 0, 1.14, -0.48, -0.7, 0, 0, 0.42, 1, 1],
        [sph(0.44), 0x6e543c, 0, 0.44, -0.05, 0, 0, 0, 0.88, 0.62, 1.2],
        [sph(0.28), 0x5d4630, -0.38, 0.82, 0.32, 0, 0, 0.25, 0.55, 0.9, 1],
        [sph(0.28), 0x5d4630, 0.38, 0.82, 0.32, 0, 0, -0.25, 0.55, 0.9, 1],
      ], mat));
      const head = mergedMesh([
        [sph(0.36), 0x5d4630, 0, 0, 0.08, 0.14, 0, 0, 0.9, 0.94, 1.08],
        [cone(0.26, 0.48), 0x543e2a, 0, -0.1, 0.42, Math.PI / 2 + 0.2, 0, 0, 0.88, 1, 1],
        [cyl(0.14, 0.17, 0.17), 0xa87a68, 0, -0.16, 0.64, Math.PI / 2 + 0.2],
        [sph(0.035), 0x5d4038, -0.06, -0.15, 0.73],
        [sph(0.035), 0x5d4038, 0.06, -0.15, 0.73],
        // Presas grandes curvadas para cima, o sinal do javali.
        [cone(0.045, 0.42), 0xf7ecd2, -0.2, -0.02, 0.52, 0.35, 0, 0.62],
        [cone(0.045, 0.42), 0xf7ecd2, 0.2, -0.02, 0.52, 0.35, 0, -0.62],
        [cone(0.13, 0.34), 0x463222, -0.24, 0.36, -0.04, -0.3, 0, 0.45, 0.72, 1, 1],
        [cone(0.13, 0.34), 0x463222, 0.24, 0.36, -0.04, -0.3, 0, -0.45, 0.72, 1, 1],
        [sph(0.045), 0x1e140c, -0.22, 0.13, 0.32],
        [sph(0.045), 0x1e140c, 0.22, 0.13, 0.32],
        [box(0.22, 0.05, 0.09), 0x2e2014, -0.19, 0.23, 0.32, 0, 0, 0.3],
        [box(0.22, 0.05, 0.09), 0x2e2014, 0.19, 0.23, 0.32, 0, 0, -0.3],
        [sph(0.15), 0x8a6a4e, -0.26, -0.1, 0.24, 0, 0, 0.2, 0.7, 0.9, 1],
        [sph(0.15), 0x8a6a4e, 0.26, -0.1, 0.24, 0, 0, -0.2, 0.7, 0.9, 1],
      ], mat);
      add('head', head, 0, 0.76, 0.66);
      const tail = noShadow(mergedMesh([
        [cyl(0.03, 0.02, 0.4), 0x463222, 0, -0.12, -0.14, 0.8],
        [sph(0.08), 0x2e2014, 0, -0.32, -0.28, 0, 0, 0, 0.8, 1.3, 0.8],
      ], mat));
      add('tail', tail, 0, 0.9, -0.84);
      for (const front of [true, false]) {
        for (const side of [-1, 1]) {
          const leg = noShadow(mergedMesh([
            [sph(0.17), 0x4c3826, 0, -0.12, 0, 0, 0, 0, 0.8, 1.25, 0.95],
            [cyl(0.08, 0.058, 0.44), 0x463222, 0, -0.4, 0.01],
            [box(0.15, 0.09, 0.21), 0x2e2014, 0, -0.65, 0.05],
          ], mat));
          add(
            `${front ? 'legF' : 'legB'}${side < 0 ? 'L' : 'R'}`,
            leg, side * 0.31, 0.7, front ? 0.45 : -0.53,
          );
        }
      }
      break;
    }
    case 'cachorro':
    case 'gato':
    case 'macaco':
    case 'boi': {
      // Quadrúpede de reserva (o importado cobre no jogo):
      // corpo, cabeça, orelhas/chifres, pernas e cauda.
      const dims = {
        cachorro: { body: 0xc98a4e, belly: 0xe8c9a0, h: 0.42, len: 0.52 },
        gato: { body: 0x8a8f96, belly: 0xc9ced4, h: 0.34, len: 0.42 },
        macaco: { body: 0x7a5a3e, belly: 0xd8b896, h: 0.46, len: 0.44 },
        boi: { body: 0x8a6a52, belly: 0xc9a88a, h: 0.88, len: 0.85 },
      }[species];
      add('body', mergedMesh([
        [sph(0.5), dims.body, 0, dims.h, 0, 0, 0, 0,
          dims.len * 0.72, dims.h * 0.72, dims.len],
        [sph(0.5), dims.belly, 0, dims.h * 0.82, dims.len * 0.18, 0, 0, 0,
          dims.len * 0.55, dims.h * 0.5, dims.len * 0.7],
      ], mat));
      add('head', mergedMesh([
        [sph(0.5), dims.body, 0, 0, 0, 0, 0, 0,
          dims.len * 0.5, dims.h * 0.52, dims.len * 0.55],
        [sph(0.5), dims.belly, 0, -dims.h * 0.12, dims.len * 0.3, 0, 0, 0,
          dims.len * 0.34, dims.h * 0.3, dims.len * 0.34],
        [sph(0.045), 0x241a10, -dims.len * 0.2, dims.h * 0.12, dims.len * 0.42],
        [sph(0.045), 0x241a10, dims.len * 0.2, dims.h * 0.12, dims.len * 0.42],
        ...(species === 'boi'
          ? [
            [cone(0.05, 0.44), 0xe8dcc0, -0.3, 0.24, -0.02, -0.4, 0, 0.95],
            [cone(0.05, 0.44), 0xe8dcc0, 0.3, 0.24, -0.02, -0.4, 0, -0.95],
          ] as PartSpec[]
          : [
            [cone(0.07, 0.2), dims.body, -dims.len * 0.24, dims.h * 0.34, -0.04, -0.2, 0, 0.3],
            [cone(0.07, 0.2), dims.body, dims.len * 0.24, dims.h * 0.34, -0.04, -0.2, 0, -0.3],
          ] as PartSpec[]),
      ], mat), 0, dims.h * 1.28, dims.len * 0.92);
      for (const front of [true, false]) {
        for (const side of [-1, 1]) {
          const leg = mergedMesh([
            [cyl(0.055, 0.04, dims.h * 0.95), dims.body,
              0, -dims.h * 0.48, 0],
            [box(0.11, 0.06, 0.17), dims.belly, 0, -dims.h * 0.95, 0.04],
          ], mat);
          add(
            front ? (side < 0 ? 'legFL' : 'legFR')
              : (side < 0 ? 'legBL' : 'legBR'),
            leg, side * dims.len * 0.34, dims.h * 0.95,
            front ? dims.len * 0.55 : -dims.len * 0.55,
          );
        }
      }
      add('tail', mergedMesh([
        [cyl(0.03, 0.018, dims.len * 0.8), dims.body,
          0, dims.len * 0.24, -dims.len * 0.2, 0.85],
      ], mat), 0, dims.h * 1.05, -dims.len * 0.92);
      break;
    }
    case 'papagaio': {
      add('body', mergedMesh([
        [sph(0.3), 0x3f9e4d, 0, 0.36, 0, -0.25, 0, 0, 0.72, 0.95, 1],
        [sph(0.22), 0x57b864, 0, 0.44, 0.14, -0.2, 0, 0, 0.66, 0.8, 0.9],
        [box(0.16, 0.04, 0.52), 0x2e6db0, 0, 0.24, -0.42, 0.5],
      ], mat));
      add('head', mergedMesh([
        [sph(0.17), 0x57b864, 0, 0, 0],
        [cone(0.09, 0.24), 0xe8d8c8, 0, -0.05, 0.18, 2.2],
        [sph(0.04), 0x14240f, -0.11, 0.05, 0.1],
        [sph(0.04), 0x14240f, 0.11, 0.05, 0.1],
      ], mat), 0, 0.66, 0.24);
      for (const side of [-1, 1]) {
        add(side < 0 ? 'wingL' : 'wingR', mergedMesh([
          [sph(0.3), 0x2e7d3a, side * 0.24, 0, -0.05, 0, side * -0.2, 0,
            0.9, 0.16, 1.1],
        ], mat), side * 0.14, 0.46, 0.02);
        add(side < 0 ? 'legL' : 'legR', mergedMesh([
          [cyl(0.02, 0.016, 0.24), 0x5d6a72, 0, -0.12, 0],
          [box(0.13, 0.025, 0.18), 0x5d6a72, 0, -0.24, 0.04],
        ], mat), side * 0.09, 0.24, 0.02);
      }
      break;
    }
    case 'cobra': {
      add('body', mergedMesh([
        [sph(0.34), 0x5d7a3a, 0, 0.15, -0.1, 0, 0, 0, 0.62, 0.42, 1.9],
        [sph(0.28), 0x6e8a44, 0.1, 0.14, -0.55, 0, 0.4, 0, 0.55, 0.38, 1.5],
        [box(0.2, 0.04, 0.7), 0x3e5526, 0, 0.27, -0.12, 0.04],
      ], mat));
      add('head', mergedMesh([
        [sph(0.17), 0x6e8a44, 0, 0, 0, 0, 0, 0, 0.85, 0.6, 1.2],
        [sph(0.04), 0x1e2a10, -0.09, 0.06, 0.1],
        [sph(0.04), 0x1e2a10, 0.09, 0.06, 0.1],
        [box(0.025, 0.012, 0.2), 0xc93a3a, 0, -0.02, 0.28],
      ], mat), 0, 0.24, 0.62);
      add('tail', mergedMesh([
        [cone(0.09, 0.7), 0x5d7a3a, 0, 0.1, -0.3, -Math.PI / 2 - 0.1],
      ], mat), 0.05, 0.06, -0.75);
      break;
    }
    case 'borboleta': {
      add('body', mergedMesh([
        [cyl(0.035, 0.025, 0.42), 0x3d2c4a, 0, 0, 0, Math.PI / 2],
        [sph(0.075), 0x3d2c4a, 0, 0.015, 0.24],
        [cyl(0.008, 0.008, 0.24), 0x3d2c4a, -0.07, 0.1, 0.34, 0.7, 0, 0.55],
        [cyl(0.008, 0.008, 0.24), 0x3d2c4a, 0.07, 0.1, 0.34, 0.7, 0, -0.55],
        [sph(0.025), 0xe87aa8, -0.14, 0.19, 0.42],
        [sph(0.025), 0xe87aa8, 0.14, 0.19, 0.42],
      ], mat));
      for (const side of [-1, 1]) {
        const wing = noShadow(mergedMesh([
          [sph(0.28), 0xe87aa8, side * 0.28, 0.02, 0.12, 0, side * -0.25, 0, 1.15, 0.08, 0.82],
          [sph(0.22), 0x9a6ad8, side * 0.24, 0, -0.2, 0, side * 0.3, 0, 1, 0.08, 0.85],
          [sph(0.07), 0xf4e6f8, side * 0.4, 0.045, 0.18, 0, 0, 0, 1, 0.18, 1],
          [sph(0.055), 0xf4c46a, side * 0.32, 0.04, -0.24, 0, 0, 0, 1, 0.18, 1],
          [sph(0.055), 0xf4c46a, side * 0.32, 0.04, -0.24, 0, 0, 0, 1, 0.18, 1],
          [sph(0.3), 0x3d2c4a, side * 0.3, 0.008, 0.12, 0, side * -0.25, 0, 1.18, 0.055, 0.85],
          [box(0.42, 0.018, 0.035), 0x3d2c4a, side * 0.28, 0.05, 0.14, 0, side * -0.2, 0],
          [box(0.36, 0.018, 0.03), 0x3d2c4a, side * 0.26, 0.05, -0.02, 0, side * 0.35, 0],
          [sph(0.05), 0xf4e6f8, side * 0.18, 0.045, -0.3, 0, 0, 0, 1, 0.18, 1],
        ], mat));
        add(side < 0 ? 'wingL' : 'wingR', wing, side * 0.035, 0.03, 0.02);
      }
      break;
    }
  }
  const overlays = buildCarcassOverlays(species, mat);
  add('carcassMeat', overlays.meat);
  add('carcassSkeleton', overlays.skeleton);
  return { group, parts };
}
export class Wildlife {
  readonly group = new THREE.Group();
  private animals: Animal[] = [];
  /** Detalhe fino do bicho até aqui (m); menu de opções, v18. */
  private animalDetailDistance = 45;
  /** Bicho terrestre desenhado até aqui (m); menu de opções, v18. */
  private animalDrawDistance = 130;
  private weatherStreamScale = 1;
  /** Atividade da estação (v12): inverno recolhe, verão agita. */
  private seasonActivity = 1;
  setSeasonActivity(scale: number): void {
    this.seasonActivity = Math.min(1.25, Math.max(0.7, scale));
  }

  /**
   * Relâmpago/trovão (v12): bicho reage conforme distância e
   * temperamento — perto foge do ponto da queda (ave levanta
   * voo), longe levanta a cabeça para o clarão. Sem fugir do
   * jogador que não viu: a fuga é do raio, não dele.
   */
  startleAt(x: number, z: number): number {
    let reacted = 0;
    for (const animal of this.animals) {
      if (animal.state === 'morto' || animal.state === 'sumido'
        || animal.state === 'preso') continue;
      const pos = animal.group.position;
      const dist = Math.hypot(pos.x - x, pos.z - z);
      const bird = isFlyingBird(animal.species);
      const startleRange = (bird ? 46 : 30)
        * (0.75 + animal.temperament.reaction * 0.6);
      if (dist < startleRange && animal.species !== 'peixe') {
        animal.scareX = x;
        animal.scareZ = z;
        animal.scareUntil = this.elapsed + 7;
        animal.distractedT = 0;
        animal.vigilanceT = Math.max(animal.vigilanceT, 3);
        this.startFlee(animal, animal.fleeDistance > 0);
        this.alertGroup(animal, 1.4);
        reacted++;
      } else if (dist < 95) {
        animal.gazeTarget = Math.atan2(x - pos.x, z - pos.z);
        animal.gazeTimer = Math.max(animal.gazeTimer, 1.2);
        animal.genericAlertT = Math.max(animal.genericAlertT, 2);
        animal.vigilanceT = Math.max(animal.vigilanceT, 2.4);
        animal.distractedT = 0;
        reacted++;
      }
    }
    return reacted;
  }

  /** Distâncias de desenho do bicho vindas do menu (v18). */
  setAnimalDrawDistances(detailDistance: number, drawDistance: number): void {
    this.animalDetailDistance = detailDistance;
    this.animalDrawDistance = drawDistance;
  }
  /** Chuva/calor encurtam a leitura: bicho dorme mais cedo. */
  setWeatherStreamScale(scale: number): void {
    this.weatherStreamScale = Math.min(1, Math.max(0.45, scale));
  }
  /** Tick por distância (v17): longe pensa em câmera lenta. */
  private simScheduler: SimScheduler | null = null;
  /**
   * Terra conservada em blocos contínuos nativos (typed arrays):
   * buracos e montes, sem conversão para texto durante o jogo.
   */
  readonly earth = new EarthField();
  /** Hora total do jogo (relógio em resources; rebrota/noite leem daqui). */
  gameHours = START_HOUR;
  private regrowthCheckT = 0;
  private lastRegrowthHours = 0;
  /** Rebrota amortizada (v4): regiões em fila, poucas por quadro. */
  private regrowthQueue: { x: number; z: number; radius: number }[] = [];
  /** Fatia rachando: golpes já dados no ponto/material atuais. */
  private pendingDig: {
    x: number; z: number; material: string; hits: number;
  } | null = null;
  private crackMesh: THREE.Mesh | null = null;
  private buried!: BuriedSpot[];
  private buriedTaken = new Set<number>();
  private buriedRevealed = new Set<number>();
  private buriedGroup = new THREE.Group();
  private terrain: THREE.Object3D | null = null;
  /** Casca visual de continuidade sobre monte/buraco (v19). */
  private earthShell = new EarthContinuityShell();
  private elapsed = 0;
  /** Montaria (v11): bicho com o jogador em cima, se houver. */
  private rideAnimal: Animal | null = null;
  private rideBalance = 0;
  private rideT = 0;
  private rideReactionAt = 0;
  private rideShakeT = 0;
  private rideShakeDuration = 0;
  private rideShakeCooldown = 0;
  private rideCooldown = 0;
  private ridePrevAnimal = { x: 0, z: 0, heading: 0 };
  private ridePrevPlayer: { x: number; y: number; z: number } | null = null;
  private playerMoveSpeed = 0;
  /** Corpo do jogador como obstáculo sólido para os bichos. */
  private lastPlayerBody: { x: number; z: number; feetY: number } | null = null;
  /** Colisores de bicho para o jogador, reusados por quadro. */
  private animalColliders: CircleCollider[] = [];
  /** Save antigo ganhou a população redistribuída ao carregar. */
  populationMigrated = false;
  private populationCheckT = 0;
  private rng = makeRng(CONFIG.seed ^ 0xb1c40);
  /** Colisores reais do mundo e arbustos, ligados pelos recursos. */
  private obstacleGrid = new Map<string, AnimalObstacle[]>();
  private dynamicObstacleGrid = new Map<string, AnimalObstacle[]>();
  private brushGrid = new Map<string, AnimalBrushZone[]>();
  private staticGridBuilt = false;
  private dynamicObstacles: (() => CircleCollider[]) | null = null;
  /** Apoio de calçada/praça/piso da vila para as patas (v24). */
  private animalSupportProvider: ((
    x: number, z: number, feetY: number | null, species: Species,
  ) => { y: number; kind: string }) | null = null;

  /** Liga o apoio pisável da vila antes de a fauna nascer. */
  attachAnimalSupport(provider: (
    x: number, z: number, feetY: number | null, species: Species,
  ) => { y: number; kind: string }): void {
    this.animalSupportProvider = provider;
    for (const animal of this.animals) {
      if (animal.state !== 'voar' && animal.species !== 'peixe') {
        this.placeOnGround(animal, 0, true);
      }
    }
  }

  /** Topo pisável sob a pata; sem provedor, o chão cru. */
  private supportAt(
    species: Species,
    x: number,
    z: number,
    feetY: number | null,
  ): { y: number; kind: string } {
    const ground = this.groundHeightAt(x, z);
    if (!this.animalSupportProvider || species === 'peixe'
      || species === 'borboleta') {
      return { y: ground, kind: 'solo' };
    }
    const hit = this.animalSupportProvider(x, z, feetY, species);
    return hit.y >= ground ? hit : { y: ground, kind: 'solo' };
  }
  private staticObstacles: CircleCollider[] = [];
  private brushZones: AnimalBrushZone[] = [];
  private environmentRefreshT = 0;
  /** Bases de raiz das árvores/tocos (escavação respeita a base). */
  private rootProvider: (() => RootObstacle[]) | null = null;
  private roots: RootObstacle[] = [];
  private rootGrid = new Map<string, RootObstacle[]>();
  /** Partículas de impacto da escavação (terra/pedra voando). */
  private digParticles: Array<{
    points: THREE.Points;
    velocities: Float32Array;
    life: number;
  }> = [];

  constructor(private cb: Layer4Callbacks, deferred = false) {
    this.group.name = 'vida-selvagem';
    // Modelos importados (v14): carregam em paralelo; quem já
    // nasceu procedural troca de visual ao chegarem, e quem
    // nascer depois já nasce importado. Falha = procedural.
    void loadAnimalModels().then(() => {
      for (const animal of this.animals) this.attachImported(animal);
    });
    this.group.add(this.buriedGroup);
    if (!deferred) {
      const steps = this.constructSteps();
      let step = steps.next();
      while (!step.done) step = steps.next();
    }
  }

  /** Fauna em fatias (v16): uma espécie por vez, sem travar. */
  *constructSteps(): Generator<void, void> {
    this.buried = buriedSpots(
      CONFIG.seed, terrainHeight, terrainSlope, 9,
      ACTIVE_ISLAND === 'vila'
        ? (x, z) => !insideVillageBuiltArea(x, z)
        : undefined,
    );
    yield;
    for (const species of SPECIES_LIST) {
      // População inicial já distribuída pelos habitats, com vida
      // visível perto da praia do spawn (a exclusão antiga de
      // 30 m deixava o bicho mais perto a 31 m e a mediana a
      // mais de 100 m — ilha vazia andando).
      const spots = this.initialSpots(species);
      for (let i = 0; i < (ACTIVE_PROFILE.faunaCounts[species] ?? SPECIES[species].count); i++) {
        this.animals.push(this.spawnAnimal(species, i, spots[i]));
      }
      yield;
    }
    this.rebuildBuriedMarkers();
  }

  // --- Terreno / buracos ---------------------------------------------------

  attachTerrain(mesh: THREE.Object3D): void {
    this.terrain = mesh;
    mesh.add(this.earthShell.group);
    this.deform();
  }

  /**
   * Liga os colisores reais (troncos, copas, pedras médias/
   * grandes/matacões, naufrágio/cabana e mesas colocadas) e as
   * zonas de arbusto. Grade espacial: consultar só a vizinhança,
   * sem varrer a ilha inteira por animal e por quadro.
   */
  attachEnvironment(
    staticColliders: readonly CircleCollider[],
    brushZones: readonly AnimalBrushZone[],
    dynamicColliders?: () => CircleCollider[],
    roots?: () => RootObstacle[],
  ): void {
    const steps = this.attachEnvironmentSteps(
      staticColliders, brushZones, dynamicColliders, roots,
    );
    let step = steps.next();
    while (!step.done) step = steps.next();
  }

  *attachEnvironmentSteps(
    staticColliders: readonly CircleCollider[],
    brushZones: readonly AnimalBrushZone[],
    dynamicColliders?: () => CircleCollider[],
    roots?: () => RootObstacle[],
  ): Generator<void, void> {
    this.staticObstacles = [...staticColliders];
    this.brushZones = [...brushZones];
    this.dynamicObstacles = dynamicColliders ?? null;
    this.rootProvider = roots ?? null;
    this.staticGridBuilt = false;
    this.refreshRoots();
    this.rebuildEnvironmentGrid();
    // Nascimento conferido com o mundo ligado (v7): quem
    // nasceu dentro de tronco/pedra/construção ou sobreposto a
    // outro bicho muda para o chão livre mais perto do lugar.
    let checked = 0;
    for (const animal of this.animals) {
      if (++checked % 6 === 0) yield;
      if (animal.state === 'morto' || animal.state === 'sumido') continue;
      const pos = animal.group.position;
      const margin = animal.bond ? 0.55 : 0.1;
      if (!this.placementFree(animal, pos.x, pos.z, margin)) {
        const free = this.findFreeNear(
          animal, pos.x, pos.z, animal.bond ? 8 : 18, margin,
        );
        if (free) {
          pos.x = free.x;
          pos.z = free.z;
          animal.target = { ...free };
        } else {
          this.resolveObstacleCollision(animal);
          this.separateAnimal(animal);
        }
      }
      this.placeOnGround(animal, 0, true);
    }
  }

  /** Relê colisores dinâmicos/arbustos/raízes (estrutura caiu/mudou). */
  refreshEnvironment(): void {
    this.refreshRoots();
    this.rebuildEnvironmentGrid();
  }

  private refreshRoots(): void {
    const provided = this.rootProvider ? this.rootProvider() : [];
    // Mesmo array (cache de quem fornece, só o `live` muda no
    // lugar): grade continua válida, não reinsere 1.548 raízes.
    if (provided === this.roots && this.rootGrid.size > 0) return;
    this.roots = provided;
    this.rootGrid.clear();
    const cell = 4;
    for (const root of this.roots) {
      const radius = rootZoneRadius(root.trunkRadius);
      const minX = Math.floor((root.x - radius) / cell);
      const maxX = Math.floor((root.x + radius) / cell);
      const minZ = Math.floor((root.z - radius) / cell);
      const maxZ = Math.floor((root.z + radius) / cell);
      for (let ix = minX; ix <= maxX; ix++) {
        for (let iz = minZ; iz <= maxZ; iz++) {
          const key = `${ix},${iz}`;
          const list = this.rootGrid.get(key) ?? [];
          list.push(root);
          this.rootGrid.set(key, list);
        }
      }
    }
  }

  private nearbyRoots(x: number, z: number): RootObstacle[] {
    const cell = 4;
    return this.rootGrid.get(
      `${Math.floor(x / cell)},${Math.floor(z / cell)}`,
    ) ?? [];
  }

  private rebuildEnvironmentGrid(): void {
    const cell = 4;
    const addToGrid = <T extends { x: number; z: number; radius: number }>(
      grid: Map<string, T[]>, item: T,
    ) => {
      const minX = Math.floor((item.x - item.radius) / cell);
      const maxX = Math.floor((item.x + item.radius) / cell);
      const minZ = Math.floor((item.z - item.radius) / cell);
      const maxZ = Math.floor((item.z + item.radius) / cell);
      for (let ix = minX; ix <= maxX; ix++) {
        for (let iz = minZ; iz <= maxZ; iz++) {
          const key = `${ix},${iz}`;
          const list = grid.get(key) ?? [];
          list.push(item);
          grid.set(key, list);
        }
      }
    };
    // Estático + arbustos: grade uma vez (v25, ilha ×9). Só os
    // dinâmicos (cabana/naufrágio/mesas/fogueiras) são refeitos
    // a cada refresh — dezenas, não milhares.
    if (!this.staticGridBuilt) {
      this.obstacleGrid.clear();
      for (const collider of this.staticObstacles) {
        addToGrid(this.obstacleGrid, collider);
      }
      this.brushGrid.clear();
      for (const zone of this.brushZones) addToGrid(this.brushGrid, zone);
      this.staticGridBuilt = true;
    }
    this.dynamicObstacleGrid.clear();
    if (this.dynamicObstacles) {
      for (const collider of this.dynamicObstacles()) {
        addToGrid(this.dynamicObstacleGrid, collider);
      }
    }
  }

  private nearbyObstacles(
    x: number, z: number, reach = 3.2, species?: Species,
  ): AnimalObstacle[] {
    const cell = 4;
    const out: AnimalObstacle[] = [];
    const seen = new Set<AnimalObstacle>();
    const minX = Math.floor((x - reach) / cell);
    const maxX = Math.floor((x + reach) / cell);
    const minZ = Math.floor((z - reach) / cell);
    const maxZ = Math.floor((z + reach) / cell);
    for (let ix = minX; ix <= maxX; ix++) {
      for (let iz = minZ; iz <= maxZ; iz++) {
        for (const obstacle of [
          ...(this.obstacleGrid.get(`${ix},${iz}`) ?? []),
          ...(this.dynamicObstacleGrid.get(`${ix},${iz}`) ?? []),
        ]) {
          if (seen.has(obstacle)) continue;
          seen.add(obstacle);
          // Borboleta passa entre as folhas: copa não é sólida
          // para ela; tronco e pedra continuam sendo.
          if (species === 'borboleta' && obstacle.centerY !== undefined) continue;
          if (Math.hypot(obstacle.x - x, obstacle.z - z)
            <= reach + obstacle.radius + 1) out.push(obstacle);
        }
      }
    }
    return out;
  }

  private nearbyBrush(x: number, z: number): AnimalBrushZone[] {
    const cell = 4;
    const key = `${Math.floor(x / cell)},${Math.floor(z / cell)}`;
    return this.brushGrid.get(key) ?? [];
  }

  private animalFeetY(animal: Animal): number {
    // Voando, os pés são a altura de voo sobre o solo daqui —
    // é ela que decide se copa/pedra alcançam o corpo ao descer.
    if (animal.state === 'voar') {
      // Ave em voo livre: os pés são a altitude absoluta dela,
      // não o solo embaixo — buraco/monte não movem a ave.
      if (isFlyingBird(animal.species)) {
        return animal.flyY;
      }
      return this.groundHeightAt(
        animal.group.position.x, animal.group.position.z,
      ) + animal.flyHeight
        - (animal.species === 'borboleta' ? 0.22 : 0);
    }
    return animal.group.position.y;
  }

  private animalBodyHeight(animal: Animal): number {
    return Math.max(0.35, SPECIES[animal.species].bodyHeight * 2.2 * animal.scale);
  }

  /** Empurra para fora de tronco/pedra/estrutura, deslizando. */
  private resolveObstacleCollision(animal: Animal): boolean {
    // Voando alto, o raio efetivo de tronco/pedra é zero e nada
    // empurra; descendo, copa/pedra voltam a ser sólidas.
    const pos = animal.group.position;
    const resolved = resolveAnimalCollision(
      { x: pos.x, z: pos.z },
      SPECIES[animal.species].bodyRadius * animal.scale,
      this.nearbyObstacles(pos.x, pos.z, 3.2, animal.species),
      this.animalFeetY(animal),
      this.animalBodyHeight(animal),
      animal.heading,
    );
    pos.x = resolved.x;
    pos.z = resolved.z;
    return resolved.hit;
  }

  /** Corpos dos outros bichos vivos (carcaça também ocupa chão). */
  private otherBodies(self: Animal, x: number, z: number, reach = 7): AnimalBody[] {
    const out: AnimalBody[] = [];
    for (const other of this.animals) {
      if (other === self || other.state === 'sumido') continue;
      const p = other.group.position;
      if (Math.hypot(p.x - x, p.z - z) > reach) continue;
      out.push({
        x: p.x, z: p.z,
        radius: SPECIES[other.species].bodyRadius * other.scale,
        feetY: this.animalFeetY(other),
        height: this.animalBodyHeight(other),
      });
    }
    // O jogador também é corpo sólido (v11): bicho contorna,
    // não atravessa nem nasce sobreposto a ele. Quem carrega o
    // jogador é a exceção — o peso está no dorso, não no chão.
    if (this.lastPlayerBody && self !== this.rideAnimal) {
      const body = this.lastPlayerBody;
      if (Math.hypot(body.x - x, body.z - z) <= reach) {
        out.push({
          x: body.x, z: body.z, radius: 0.35,
          feetY: body.feetY, height: 1.7,
        });
      }
    }
    return out;
  }

  private placementFeetY(species: Species, x: number, z: number): number {
    if (species === 'peixe') {
      return clamp(terrainHeight(x, z) + 0.48, -4.6, -0.55);
    }
    const ground = this.supportAt(species, x, z, null).y;
    return species === 'borboleta' ? ground + 0.93 : ground;
  }

  /**
   * Nascimento/reciclagem só em espaço livre (v7): fora de
   * pedra, árvore, construção e naufrágio, sem sobrepor outro
   * bicho. Sem lugar livre, não nasce ali.
   */
  private placementFree(
    animal: Animal, x: number, z: number, margin = 0.1,
  ): boolean {
    return animalPlacementFree(
      { x, z },
      SPECIES[animal.species].bodyRadius * animal.scale,
      this.placementFeetY(animal.species, x, z),
      this.animalBodyHeight(animal),
      this.nearbyObstacles(x, z, 5.5, animal.species),
      this.otherBodies(animal, x, z),
      margin,
    );
  }

  /** Chão livre em espiral ao redor do ponto, no habitat. */
  private findFreeNear(
    animal: Animal, cx: number, cz: number, maxRadius: number,
    margin = 0.1,
  ): { x: number; z: number } | null {
    for (let i = 0; i < 420; i++) {
      const angle = i * 2.39996 + animal.index;
      const radius = 0.7 + (i / 420) * maxRadius;
      const x = cx + Math.cos(angle) * radius;
      const z = cz + Math.sin(angle) * radius;
      if (!this.habitatOk(animal.species, x, z, animal)) continue;
      if (this.placementFree(animal, x, z, margin)) return { x, z };
    }
    return null;
  }

  /** Corpo não atravessa corpo: separa e reconfere obstáculo. */
  private separateAnimal(animal: Animal): boolean {
    if (animal.state === 'morto' || animal.state === 'sumido') return false;
    const pos = animal.group.position;
    let hit = false;
    for (let pass = 0; pass < 3; pass++) {
      const resolved = resolveAnimalSeparation(
        { x: pos.x, z: pos.z },
        SPECIES[animal.species].bodyRadius * animal.scale,
        this.animalFeetY(animal),
        this.animalBodyHeight(animal),
        this.otherBodies(animal, pos.x, pos.z, 4),
        animal.heading,
      );
      pos.x = resolved.x;
      pos.z = resolved.z;
      hit = hit || resolved.hit;
      if (this.resolveObstacleCollision(animal)) hit = true;
      if (!resolved.hit) break;
    }
    return hit;
  }

  private deform(region?: { x: number; z: number; radius: number }): void {
    if (this.terrain) {
      // Cor por camada/material com cache fino (0,25 m) — o
      // trecho de 2 m de antes desenhava a borda do buraco em
      // quadrados de cor (v22). A rebrota mistura o verde
      // de volta conforme as horas de jogo desde o golpe/monte,
      // só onde o solo original tinha textura de grama.
      // Chave inteira empacotada (v20): nada de string por
      // vértice no caminho do golpe. O cache vive só nesta
      // deformação, então a hora não precisa entrar na chave.
      const colorCache = new Map<number, { color: THREE.Color; amount: number }>();
      const grassGreen = new THREE.Color(0x5d9c46);
      const offsetAt = (x: number, z: number) =>
        this.earth.moundAt(x, z) - this.depressionAt(x, z);
      const exposedColorAt = (x: number, z: number, depth: number, mound: number) => {
          const key = ((Math.round(x / 0.25) + 4096) * 8192
            + (Math.round(z / 0.25) + 4096)) * 16384
            + Math.min(127, Math.round(depth * 24)) * 128
            + Math.min(127, Math.round(mound * 24));
          let entry = colorCache.get(key);
          if (!entry) {
            const moundInfo = mound > 0.015 ? this.earth.moundInfoAt(x, z) : null;
            if (moundInfo && mound >= depth) {
              // Material e grama vêm da ORIGEM do monte: monte
              // de buraco gramado é terra (mesmo save antigo
              // gravado areia) e reverdece; areia de origem
              // arenosa continua areia, sem verde.
              const color = new THREE.Color(EARTH_MATERIAL_COLOR[
                moundMaterialForOrigin(moundInfo.material, moundInfo.grass)
              ]);
              const green = moundInfo.grass
                ? regrowthFactor(this.gameHours - moundInfo.bornHours, true)
                : 0;
              // Maduro lê grama de verdade: sobre base gramada
              // a cor exposta some (amount→0) e a textura
              // original volta; sobre areia, verde pleno.
              const surface = regrowthSurface(
                green, green > 0 && grassyAt(x, z),
              );
              color.lerp(grassGreen, surface.grassMix);
              entry = {
                color,
                amount: 0.97 * smoothstep(0, 0.55, mound)
                  * surface.amountScale,
              };
            } else {
              const color = new THREE.Color(soilLayerAt(
                CONFIG.seed, x, z, depth,
                coastMetrics(x, z).sandiness, terrainSlope(x, z),
              ).color);
              // Faixa de camada com transição borrada (v22):
              // nada de alternar 0,8/1,0 num limiar seco.
              const bandPhase = depth / HOLE_STEP;
              const bandT = 0.5 + 0.5 * Math.cos(bandPhase * Math.PI);
              color.multiplyScalar(0.86 + bandT * 0.14);
              const digInfo = this.earth.digInfoAt(x, z);
              const green = digInfo?.grass
                ? regrowthFactor(this.gameHours - digInfo.bornHours, false)
                : 0;
              // Buraco gramado maduro: amount→0 devolve a
              // textura de grama original à superfície/parede;
              // buraco em areia (sem flag) nunca reverdece.
              const surface = regrowthSurface(green, green > 0);
              color.lerp(grassGreen, surface.grassMix);
              entry = {
                color,
                amount: 0.97 * smoothstep(0, 1.1, depth)
                  * surface.amountScale,
              };
            }
            colorCache.set(key, entry);
          }
          return entry;
      };
      deformTerrain(this.terrain, offsetAt, region, exposedColorAt, true);
      // Casca fina só visual sobre a terra mexida; interação
      // continua lendo o campo de alturas, sem mudar conta.
      const bounds: { x: number; z: number; r: number }[] = [];
      for (let i = 0; i < this.earth.digCount; i++) {
        if (this.earth.digDepth[i] > 0.005) {
          bounds.push({
            x: this.earth.digX[i], z: this.earth.digZ[i],
            r: this.earth.digR[i],
          });
        }
      }
      for (let i = 0; i < this.earth.moundCount; i++) {
        if (this.earth.moundH[i] > 0.005) {
          bounds.push({
            x: this.earth.moundX[i], z: this.earth.moundZ[i],
            r: this.earth.moundR[i],
          });
        }
      }
      this.earthShell.update(region, bounds, offsetAt, exposedColorAt);
    }
    this.updateCrackVisual();
  }

  /** Deforma cobrindo buraco e monte de uma vez (região única). */
  private deformAround(
    ax: number, az: number, bx: number, bz: number,
  ): void {
    const cx = (ax + bx) / 2;
    const cz = (az + bz) / 2;
    const radius = Math.hypot(bx - ax, bz - az) / 2 + DIG_RADIUS + 0.6;
    this.deform({ x: cx, z: cz, radius });
  }

  /** Registra um golpe nos blocos nativos da terra. */
  private addStroke(stroke: DigStroke): void {
    this.earth.addDig(
      stroke.x, stroke.z, stroke.r, stroke.depth,
      this.gameHours, grassyAt(stroke.x, stroke.z), !!stroke.root,
    );
  }

  /** Altura do monte depositado no ponto. */
  moundAt(x: number, z: number): number {
    return this.earth.moundAt(x, z);
  }

  depressionAt(x: number, z: number): number {
    if (this.earth.digCount === 0) return 0;
    const depression = this.earth.depressionAt(x, z);
    if (depression <= 0 || this.roots.length === 0) return depression;
    // Pedestal em CONE da raiz: mesmo buraco antigo sob o tronco
    // não deixa a árvore flutuando. A depressão permitida cresce
    // com a distância do tronco (rampa do cone) até o raio
    // máximo; além dele, parede vertical livre. O solo que sobra
    // ao cavar o entorno tem exatamente esse perfil inclinado,
    // abrindo para baixo.
    let allowed = depression;
    for (const root of this.nearbyRoots(x, z)) {
      const dist = Math.hypot(x - root.x, z - root.z);
      allowed = Math.min(
        allowed, rootAllowedDepression(root.trunkRadius, dist),
      );
    }
    return Math.min(depression, allowed);
  }

  /**
   * Chão de verdade: terreno menos o buraco mais o monte —
   * jogador, bichos e objetos sobem no monte e descem no
   * buraco pela mesma altura (colisão do monte é a altura dele).
   */
  groundHeightAt(x: number, z: number): number {
    return terrainHeight(x, z) - this.depressionAt(x, z)
      + this.earth.moundAt(x, z);
  }

  holeLevelAt(x: number, z: number): number {
    return Math.round(this.depressionAt(x, z) / HOLE_STEP);
  }

  /** Zona de raiz do ponto: base intocável, raiz cortável ou nada. */
  rootZoneAt(x: number, z: number, depth: number): 'base' | 'raiz' | null {
    return rootZoneAtPoint(x, z, depth, this.nearbyRoots(x, z));
  }

  /** Camada do subsolo na fatia atual de um ponto. */
  private layerAtPoint(x: number, z: number, depth: number): SoilLayer {
    if (this.rootZoneAt(x, z, depth) === 'raiz') return rootSoilLayer();
    return soilLayerAt(
      CONFIG.seed, x, z, depth + HOLE_STEP / 2,
      coastMetrics(x, z).sandiness, terrainSlope(x, z),
    );
  }

  /**
   * Mancha de rachadura da fatia em andamento — um disco só,
   * seguindo o ponto mirado. Parede/fundo do buraco são a
   * própria malha do terreno deformada e colorida por camada;
   * nenhuma geometria por célula para reconstruir a cada golpe.
   */
  private updateCrackVisual(): void {
    if (!this.pendingDig || this.pendingDig.hits <= 0) {
      if (this.crackMesh) this.crackMesh.visible = false;
      return;
    }
    if (!this.crackMesh) {
      this.crackMesh = new THREE.Mesh(
        new THREE.CircleGeometry(0.3, 10),
        new THREE.MeshBasicMaterial({
          color: 0x2e2118, transparent: true, opacity: 0.45,
          depthWrite: false,
        }),
      );
      this.crackMesh.rotation.x = -Math.PI / 2;
      this.group.add(this.crackMesh);
    }
    const { x, z, hits } = this.pendingDig;
    this.crackMesh.visible = true;
    (this.crackMesh.material as THREE.MeshBasicMaterial).opacity
      = 0.3 + Math.min(0.4, hits * 0.15);
    this.crackMesh.position.set(x, this.groundHeightAt(x, z) + 0.04, z);
  }

  /** Partículas do impacto: terra/pedra voando do ponto do golpe. */
  private spawnDigParticles(
    pos: THREE.Vector3, colorHex: number, count: number, spark = false,
  ): void {
    const positions = new Float32Array(count * 3);
    const velocities = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      positions[i * 3] = pos.x;
      positions[i * 3 + 1] = pos.y;
      positions[i * 3 + 2] = pos.z;
      const a = Math.random() * Math.PI * 2;
      const r = (spark ? 0.9 : 0.55) * Math.random();
      velocities[i * 3] = Math.cos(a) * r;
      velocities[i * 3 + 1] = (spark ? 1.6 : 1.15) * (0.5 + Math.random());
      velocities[i * 3 + 2] = Math.sin(a) * r;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    const points = new THREE.Points(geo, new THREE.PointsMaterial({
      color: colorHex, size: spark ? 0.035 : 0.055, sizeAttenuation: true,
    }));
    this.group.add(points);
    this.digParticles.push({ points, velocities, life: 0.55 });
  }

  private updateDigParticles(dt: number): void {
    for (let i = this.digParticles.length - 1; i >= 0; i--) {
      const p = this.digParticles[i];
      p.life -= dt;
      const attr = p.points.geometry.attributes.position as THREE.BufferAttribute;
      for (let j = 0; j < attr.count; j++) {
        p.velocities[j * 3 + 1] -= 5.5 * dt;
        attr.setXYZ(
          j,
          attr.getX(j) + p.velocities[j * 3] * dt,
          attr.getY(j) + p.velocities[j * 3 + 1] * dt,
          attr.getZ(j) + p.velocities[j * 3 + 2] * dt,
        );
      }
      attr.needsUpdate = true;
      if (p.life <= 0) {
        this.group.remove(p.points);
        p.points.geometry.dispose();
        (p.points.material as THREE.Material).dispose();
        this.digParticles.splice(i, 1);
      }
    }
  }

  /** Poeira de impacto/desabamento num ponto (estrutura caindo). */
  spawnDust(pos: THREE.Vector3, count = 42): void {
    this.spawnDigParticles(pos, 0xa68a63, count);
    this.spawnDigParticles(
      pos.clone().add(new THREE.Vector3(0, 0.35, 0)), 0xcbb489,
      Math.round(count * 0.6),
    );
  }

  /** Soterrado revelado cai solto se cavarem mais embaixo dele. */
  private updateBuriedFalls(dt: number): void {
    for (const child of this.buriedGroup.children) {
      if (typeof child.userData.buriedId !== 'number') continue;
      const target = this.groundHeightAt(child.position.x, child.position.z)
        + 0.18;
      if (child.position.y > target + 0.015) {
        child.userData.vy = (child.userData.vy ?? 0) - 9.8 * dt;
        child.position.y += child.userData.vy * dt;
        child.rotation.x += dt * 2.4;
        child.rotation.z += dt * 1.7;
        if (child.position.y <= target) {
          child.position.y = target;
          child.userData.vy = 0;
        }
      } else if (child.position.y < target) {
        child.position.y = target;
        child.userData.vy = 0;
      }
    }
  }

  /**
   * Alvo da escavação pela mira: marcha o raio até a superfície
   * escavada. Mirando o fundo, cava naquele ponto; mirando a
   * PAREDE (superfície íngreme do buraco, olhar não vertical), o
   * golpe entra atrás da parede, na direção mirada — é assim
   * que se alarga e se abre passagem lateral.
   */
  private aimedExcavation(
    playerPos: THREE.Vector3,
    camDir: THREE.Vector3,
  ): {
    x: number; z: number; hit: THREE.Vector3; wall: boolean;
    depth: number; layer: SoilLayer;
  } | null {
    let hit: THREE.Vector3 | null = null;
    for (let d = 0.35; d <= 3.9; d += 0.06) {
      const x = playerPos.x + camDir.x * d;
      const y = playerPos.y + camDir.y * d;
      const z = playerPos.z + camDir.z * d;
      if (y <= this.groundHeightAt(x, z) + 0.03) {
        hit = new THREE.Vector3(x, y, z);
        break;
      }
    }
    if (!hit) {
      // Olhando um pouco para baixo sem acertar o chão no alcance:
      // cava à frente dos pés, como antes. Olhando reto para o
      // horizonte não cava nada — mira é mira.
      const flat = Math.hypot(camDir.x, camDir.z);
      if (flat < 0.05 || camDir.y > -0.08) return null;
      const x = playerPos.x + (camDir.x / flat) * 1.5;
      const z = playerPos.z + (camDir.z / flat) * 1.5;
      hit = new THREE.Vector3(x, this.groundHeightAt(x, z), z);
    }
    const e = 0.18;
    const gx = (this.groundHeightAt(hit.x + e, hit.z)
      - this.groundHeightAt(hit.x - e, hit.z)) / (2 * e);
    const gz = (this.groundHeightAt(hit.x, hit.z + e)
      - this.groundHeightAt(hit.x, hit.z - e)) / (2 * e);
    const steep = Math.hypot(gx, gz) > 0.85;
    const wall = steep && camDir.y > -0.55
      && this.depressionAt(hit.x, hit.z) > 0.1;
    let tx = hit.x;
    let tz = hit.z;
    if (wall) {
      const flat = Math.hypot(camDir.x, camDir.z) || 1;
      tx += (camDir.x / flat) * 0.4;
      tz += (camDir.z / flat) * 0.4;
    }
    const depth = this.depressionAt(tx, tz);
    return {
      x: tx, z: tz, hit, wall, depth,
      layer: this.layerAtPoint(tx, tz, depth),
    };
  }

  /** Por que não dá para escavar aqui (null = dá). */
  private excavationBlock(
    x: number, z: number, depth: number,
  ): string | null {
    const surfaceY = terrainHeight(x, z);
    if (this.rootZoneAt(x, z, depth) === 'base') {
      return 'Base da raiz — a árvore se apoia aqui; cave só o entorno';
    }
    if (surfaceY < -0.25) return 'Debaixo d\'água não se cava';
    if (depth >= HOLE_MAX_DEPTH - 0.01) {
      return 'Fundo demais — a terra não cede mais';
    }
    if (surfaceY - depth - HOLE_STEP < HOLE_MIN_FLOOR_Y) {
      return 'O lençol d\'água aparece — não dá para aprofundar';
    }
    if (depth <= 0.01 && this.earth.digCount >= DIG_MAX_STROKES) {
      return 'Escavação grande demais — aterre um trecho antes';
    }
    return null;
  }

  /** Golpes já dados na fatia do ponto/material (rachando). */
  private pendingHits(x: number, z: number, material: string): number {
    if (!this.pendingDig || this.pendingDig.material !== material) return 0;
    return Math.hypot(this.pendingDig.x - x, this.pendingDig.z - z) < 0.5
      ? this.pendingDig.hits : 0;
  }

  /** Lado do buraco onde a terra cai: perpendicular à mira. */
  private depositSide(
    playerPos: THREE.Vector3, x: number, z: number,
  ): { x: number; z: number } {
    const dx = x - playerPos.x;
    const dz = z - playerPos.z;
    const len = Math.hypot(dx, dz) || 1;
    // Alterna o lado pelo lugar, para não empilhar sempre igual.
    const sign = Math.round(x * 3 + z * 7) % 2 === 0 ? 1 : -1;
    return { x: (-dz / len) * sign, z: (dx / len) * sign };
  }

  /** Rótulo do prompt de escavação para a ferramenta na mão. */
  digLabel(
    playerPos: THREE.Vector3,
    camDir: THREE.Vector3,
    toolKind: ToolKind = 'pa',
    quality = 0,
  ): string | null {
    const target = this.aimedExcavation(playerPos, camDir);
    if (!target) return null;
    // Monte mirado: cavar dele move a terra para o lado — é o
    // compartimento que o jogador arranja para continuar fundo.
    const moundInfo = this.earth.moundInfoAt(target.x, target.z);
    if (moundInfo && moundInfo.height > 0.1) {
      const hard = moundInfo.material === 'cascalho'
        || moundInfo.material === 'pedra' || moundInfo.material === 'rocha';
      if (hard && toolKind === 'pa') {
        return `Monte de ${moundInfo.material} — precisa da picareta`;
      }
      if (!hard && toolKind !== 'pa') {
        return 'Monte de terra — tire com a pá';
      }
      return 'Cavar o monte — a terra vai para o lado';
    }
    const block = this.excavationBlock(target.x, target.z, target.depth);
    if (block) return block;
    const { layer } = target;
    const hit = excavationHit(layer, toolKind, quality);
    if (!hit.effective) {
      return layer.tool === 'picareta'
        ? `${layer.label} — precisa da picareta`
        : layer.tool === 'machado'
          ? `${layer.label} — raiz dura, corte com o machado`
          : `${layer.label} — a picareta só fura, tire com a pá`;
    }
    const done = this.pendingHits(target.x, target.z, layer.material);
    const progress = done > 0 ? ` (${done}/${hit.hitsNeeded})` : '';
    if (layer.material === 'raiz') {
      return `Cortar a raiz exposta${progress} — a base fica firme`;
    }
    if (target.wall) return `Cavar a parede — ${layer.label}${progress}`;
    return target.depth > 0.01
      ? `Cavar mais fundo — ${layer.label}${progress}`
      : `Cavar aqui — ${layer.label}${progress}`;
  }

  /**
   * Mira numa raiz/base de árvore? Devolve o rótulo de escavação
   * só nesse caso — machado mirando o chão da raiz corta a raiz;
   * mirando o tronco, continua cortando a árvore.
   */
  rootAimLabel(
    playerPos: THREE.Vector3,
    camDir: THREE.Vector3,
    toolKind: ToolKind,
    quality = 0,
  ): string | null {
    const target = this.aimedExcavation(playerPos, camDir);
    if (!target) return null;
    const zone = this.rootZoneAt(target.x, target.z, target.depth);
    if (zone === null) return null;
    return this.digLabel(playerPos, camDir, toolKind, quality);
  }

  /**
   * Um golpe de escavação com pá ou picareta, no ponto mirado
   * (fundo ou parede). Camada dura leva vários golpes rachando;
   * ferramenta errada bate e não tira nada. Fatia removida vira
   * um golpe suave salvo; pedra escavada rende pedra; soterrado
   * aparece ao escavar até a profundidade dele.
   */
  dig(
    playerPos: THREE.Vector3,
    camDir: THREE.Vector3,
    toolKind: ToolKind = 'pa',
    quality = 0,
  ): {
    ok: boolean; hit: boolean; message: string; wear: number; cooldown: number;
  } {
    const target = this.aimedExcavation(playerPos, camDir);
    if (!target) {
      // Golpe no ar: anima, mas não acerta nem desgasta.
      return {
        ok: false, hit: false, message: 'Mire o chão ou a parede do buraco',
        wear: 0, cooldown: 0.3,
      };
    }
    // Cavar o monte: tira uma fatia dele e deposita ao lado —
    // mover terra é o mesmo gesto de cavar, volume conservado.
    const moundInfo = this.earth.moundInfoAt(target.x, target.z);
    if (moundInfo && moundInfo.height > 0.1) {
      const hard = moundInfo.material === 'cascalho'
        || moundInfo.material === 'pedra' || moundInfo.material === 'rocha';
      const isPick = toolKind === 'picareta' || toolKind === 'picareta_reforcada';
      if ((hard && !isPick) || (!hard && toolKind !== 'pa')) {
        sounds.dig(isPick ? 'picareta' : 'pa', moundInfo.material, false, target.hit);
        this.spawnDigParticles(target.hit, 0xcfd4d8, 7, true);
        return {
          ok: false, hit: true,
          message: hard
            ? `${TOOL_META[toolKind].label} raspa no monte de ${moundInfo.material} e não tira nada — precisa da picareta`
            : `${TOOL_META[toolKind].label} só fura o monte — tire com a pá`,
          wear: 0.02, cooldown: 0.45,
        };
      }
      const sliceVolume = digKernelVolume(DIG_RADIUS, HOLE_STEP) * 0.6;
      const taken = this.earth.takeMoundVolume(
        target.x, target.z, sliceVolume, 1.4,
      );
      if (taken <= 0.001) {
        return { ok: false, hit: true, message: 'Monte já retirado', wear: 0.008, cooldown: 0.3 };
      }
      const side = this.depositSide(playerPos, target.x, target.z);
      // Mover o monte carrega a origem dele: material e flag
      // de grama do monte movido, não do lugar do depósito.
      const movedMaterial = moundMaterialForOrigin(
        moundInfo.material, moundInfo.grass,
      );
      const placed = this.earth.deposit(
        taken, target.x, target.z, side.x, side.z,
        movedMaterial, this.gameHours, moundInfo.grass,
        terrainHeight, terrainSlope,
      );
      sounds.dig(toolKind === 'pa' ? 'pa' : 'picareta', movedMaterial, true, target.hit);
      sounds.mound({ x: placed.x, z: placed.z });
      this.spawnDigParticles(target.hit, EARTH_MATERIAL_COLOR[movedMaterial], 9);
      this.deformAround(target.x, target.z, placed.x, placed.z);
      this.cb.excavationChanged?.(target.x, target.z);
      this.cb.excavationChanged?.(placed.x, placed.z);
      this.cb.save();
      return {
        ok: true, hit: true,
        message: 'Terra do monte movida para o lado',
        wear: 0.004, cooldown: 0.38,
      };
    }
    const block = this.excavationBlock(target.x, target.z, target.depth);
    if (block) {
      // Acertou o chão/base, só não escava: desgasta o acerto.
      sounds.impact('terra', target.hit);
      return { ok: false, hit: true, message: block, wear: 0.012, cooldown: 0.3 };
    }
    const { layer } = target;
    const hit = excavationHit(layer, toolKind, quality);
    if (!hit.effective) {
      sounds.dig(
        toolKind === 'pa' ? 'pa'
          : toolKind === 'machado' || toolKind === 'machado_grande' ? 'machado'
          : 'picareta',
        layer.material, false, target.hit,
      );
      this.spawnDigParticles(target.hit, 0xcfd4d8, 7, true);
      return {
        ok: false, hit: true,
        message: layer.tool === 'picareta'
          ? `${TOOL_META[toolKind].label} raspa na ${layer.label} e não tira nada — precisa da picareta`
          : layer.tool === 'machado'
            ? `${TOOL_META[toolKind].label} enrosca na raiz — corte com o machado`
            : `${TOOL_META[toolKind].label} só fura a ${layer.label} — tire com a pá`,
        wear: hit.wear, cooldown: hit.cooldown + 0.15,
      };
    }
    const done = this.pendingHits(target.x, target.z, layer.material) + 1;
    this.pendingDig = {
      x: target.x, z: target.z, material: layer.material, hits: done,
    };
    sounds.dig(
      toolKind === 'pa' ? 'pa'
        : toolKind === 'machado' || toolKind === 'machado_grande' ? 'machado'
        : 'picareta',
      layer.material, true, target.hit,
    );
    this.spawnDigParticles(
      target.hit, layer.color, 6 + layer.hardness * 3,
    );
    if (done < hit.hitsNeeded) {
      this.updateCrackVisual();
      return {
        ok: true, hit: true,
        message: `${layer.label} rachando (${done}/${hit.hitsNeeded})`,
        wear: hit.wear, cooldown: hit.cooldown,
      };
    }
    this.pendingDig = null;
    const newDepth = Math.min(HOLE_MAX_DEPTH, target.depth + HOLE_STEP);
    // Terra conservada: mede o volume que a fatia remove (com o
    // teto do cone de raiz) e deposita o mesmo volume ao lado
    // do buraco — dentro de outro buraco, o monte fica ao lado
    // do buraco interno, ocupando o compartimento.
    const volume = this.earth.excavatedVolume(
      target.x, target.z, DIG_RADIUS, newDepth,
      (px, pz, depth) => {
        let allowed = depth;
        for (const root of this.nearbyRoots(px, pz)) {
          allowed = Math.min(allowed, rootAllowedDepression(
            root.trunkRadius, Math.hypot(px - root.x, pz - root.z),
          ));
        }
        return allowed;
      },
    );
    this.addStroke({
      x: target.x, z: target.z, r: DIG_RADIUS, depth: newDepth,
      ...(layer.material === 'raiz' ? { root: true } : {}),
    });
    const side = this.depositSide(playerPos, target.x, target.z);
    // Origem manda: buraco onde era grama deposita monte de
    // terra com flag de grama (rebrota), mesmo se a camada
    // leu areia; buraco em areia deposita areia sem rebrota.
    const originGrass = grassyAt(target.x, target.z);
    const placed = this.earth.deposit(
      Math.max(volume, 0.02), target.x, target.z, side.x, side.z,
      moundMaterialForOrigin(layer.material as EarthMaterial, originGrass),
      this.gameHours, originGrass,
      terrainHeight, terrainSlope, DIG_RADIUS,
    );
    sounds.mound({ x: placed.x, z: placed.z });
    this.deformAround(target.x, target.z, placed.x, placed.z);
    this.cb.excavationChanged?.(placed.x, placed.z);
    // Soterrado aparece ao escavar até a profundidade dele.
    let revealed = false;
    for (const spot of this.buried) {
      if (this.buriedTaken.has(spot.id) || this.buriedRevealed.has(spot.id)) {
        continue;
      }
      if (Math.hypot(spot.x - target.x, spot.z - target.z) < 1.25
        && this.depressionAt(spot.x, spot.z) >= spot.depth - 0.13) {
        this.buriedRevealed.add(spot.id);
        revealed = true;
      }
    }
    if (revealed) {
      sounds.buried({ x: target.x, z: target.z });
      this.rebuildBuriedMarkers();
      this.cb.discover('soterrado');
    }
    if (newDepth >= TRAP_DEPTH) this.cb.discover('fosso');
    // Pedra escavada vira pedra na mochila; cascalho, às vezes.
    // Raiz cortada rende madeira uma vez por trecho; a coroa sob
    // o tronco continua intocável e a árvore em pé.
    let yielded = false;
    let rootYielded = false;
    const hash = Math.abs(Math.round(
      target.x * 31 + target.z * 17 + newDepth * 13,
    )) % 3;
    if (layer.material === 'pedra' || layer.material === 'rocha'
      || (layer.material === 'cascalho' && hash === 0)) {
      this.cb.gainItem('pedra');
      yielded = true;
    } else if (layer.material === 'raiz') {
      const already = this.earth.hasRootStrokeNear(target.x, target.z, 1.2);
      if (!already) {
        this.cb.gainItem('madeira');
        rootYielded = true;
      }
    }
    if (this.buriedRevealed.size > 0) this.rebuildBuriedMarkers();
    this.cb.excavationChanged?.(target.x, target.z);
    this.cb.save();
    return {
      ok: true, hit: true,
      message: revealed
        ? 'Algo estava enterrado aqui!'
        : rootYielded
          ? 'Raiz cortada — +1 madeira; a base da árvore continua firme'
          : layer.material === 'raiz'
            ? 'Raiz cortada — a base da árvore continua firme'
            : yielded
              ? `${layer.label} quebrada — +1 pedra`
              : target.wall
                ? 'Parede escavada — passagem abrindo'
                : newDepth >= TRAP_DEPTH
                  ? 'Fosso fundo — bicho pequeno que cair fica preso'
                  : `${layer.label} removida`,
      wear: hit.wear, cooldown: hit.cooldown,
    };
  }

  /**
   * Golpe a aterrar: o que mais contribui para a depressão no
   * ponto mirado. Aterrar é DEVOLVER terra do monte (v15):
   * sem monte aproveitável por perto, não há terra para voltar
   * — a terra da ilha se conserva, não nasce do nada.
   */
  private aimedFillDig(
    playerPos: THREE.Vector3,
    camDir: THREE.Vector3,
  ): number {
    const target = this.aimedExcavation(playerPos, camDir);
    const cx = target ? target.hit.x : playerPos.x;
    const cz = target ? target.hit.z : playerPos.z;
    const index = this.earth.dominantDig(cx, cz, 3.6);
    if (index < 0) return -1;
    if (Math.hypot(
      this.earth.digX[index] - playerPos.x,
      this.earth.digZ[index] - playerPos.z,
    ) > 3.6) return -1;
    const sliceVolume = digKernelVolume(
      this.earth.digR[index], HOLE_STEP,
    ) * 0.6;
    const available = this.earth.moundVolumeNear(
      this.earth.digX[index], this.earth.digZ[index], 4.5,
    );
    return available >= sliceVolume * 0.35 ? index : -1;
  }

  /** Há buraco aterrável mirado, com monte por perto? */
  canFill(playerPos: THREE.Vector3, camDir: THREE.Vector3): boolean {
    return this.aimedFillDig(playerPos, camDir) >= 0;
  }

  /** Aterrar uma fatia devolvendo terra do monte (E com a pá). */
  fill(playerPos: THREE.Vector3, camDir: THREE.Vector3): boolean {
    const index = this.aimedFillDig(playerPos, camDir);
    if (index < 0) return false;
    const x = this.earth.digX[index];
    const z = this.earth.digZ[index];
    const sliceVolume = digKernelVolume(this.earth.digR[index], HOLE_STEP) * 0.6;
    const taken = this.earth.takeMoundVolume(x, z, sliceVolume, 4.5);
    if (taken <= 0.001) return false;
    const fraction = Math.min(1, taken / sliceVolume);
    this.earth.digDepth[index] = Math.max(
      0, this.earth.digDepth[index] - HOLE_STEP * fraction,
    );
    this.pendingDig = null;
    sounds.fillHole({ x, z });
    this.deform({ x, z, radius: this.earth.digR[index] + 3.4 });
    // Aterrou por cima do soterrado: ele volta a ficar escondido.
    let changed = false;
    for (const spot of this.buried) {
      if (this.buriedRevealed.has(spot.id)
        && this.depressionAt(spot.x, spot.z) < spot.depth - 0.13) {
        this.buriedRevealed.delete(spot.id);
        changed = true;
      }
    }
    if (changed || this.buriedRevealed.size > 0) {
      this.rebuildBuriedMarkers();
    }
    this.cb.excavationChanged?.(x, z);
    this.cb.save();
    return true;
  }

  /**
   * Tampar pelo monte (v23): mirando o monte com a pá, E devolve
   * terra DELE ao buraco vizinho — monte encolhe, buraco enche na
   * mesma proporção, volume conservado. Clique continua cavando
   * o monte para o lado; aterrar mirando o buraco continua igual.
   */
  private moundFillTarget(
    playerPos: THREE.Vector3, camDir: THREE.Vector3,
  ): { mound: number; dig: number } | null {
    const target = this.aimedExcavation(playerPos, camDir);
    if (!target) return null;
    const info = this.earth.moundInfoAt(target.x, target.z);
    if (!info || info.height <= 0.05) return null;
    if (info.material === 'cascalho' || info.material === 'pedra'
      || info.material === 'rocha') return null;
    const mx = this.earth.moundX[info.index];
    const mz = this.earth.moundZ[info.index];
    const dig = this.earth.nearestDig(mx, mz, 7);
    if (dig < 0) return null;
    return { mound: info.index, dig };
  }

  /** Uma pá de terra do monte mirado para o buraco vizinho. */
  fillFromMound(playerPos: THREE.Vector3, camDir: THREE.Vector3): boolean {
    const found = this.moundFillTarget(playerPos, camDir);
    if (!found) return false;
    const { mound, dig } = found;
    const stepDepth = Math.min(HOLE_STEP, this.earth.digDepth[dig]);
    const sliceVolume = digKernelVolume(this.earth.digR[dig], stepDepth);
    const taken = this.earth.takeMoundByIndex(mound, sliceVolume);
    if (taken <= 0.001) return false;
    const fraction = Math.min(1, taken / sliceVolume);
    this.earth.digDepth[dig] = Math.max(
      0, this.earth.digDepth[dig] - stepDepth * fraction,
    );
    this.pendingDig = null;
    const mx = this.earth.moundX[mound];
    const mz = this.earth.moundZ[mound];
    const x = this.earth.digX[dig];
    const z = this.earth.digZ[dig];
    sounds.fillHole({ x, z });
    this.spawnDigParticles(
      new THREE.Vector3(mx, this.groundHeightAt(mx, mz) + 0.2, mz),
      0xa68a63, 7,
    );
    this.deformAround(mx, mz, x, z);
    let changed = false;
    for (const spot of this.buried) {
      if (this.buriedRevealed.has(spot.id)
        && this.depressionAt(spot.x, spot.z) < spot.depth - 0.13) {
        this.buriedRevealed.delete(spot.id);
        changed = true;
      }
    }
    if (changed || this.buriedRevealed.size > 0) {
      this.rebuildBuriedMarkers();
    }
    this.cb.excavationChanged?.(x, z);
    this.cb.excavationChanged?.(mx, mz);
    this.cb.save();
    return true;
  }

  private rebuildBuriedMarkers(): void {
    // Item revelado que já estava no mundo mantém a altura e
    // CAI para o fundo novo, em vez de teleportar com a fatia.
    const previousY = new Map<number, number>();
    for (const child of this.buriedGroup.children) {
      if (typeof child.userData.buriedId === 'number') {
        previousY.set(child.userData.buriedId, child.position.y);
      }
    }
    this.buriedGroup.clear();
    const colors: Partial<Record<ItemId, number>> = {
      metal: 0xaab4bc, corda: 0xc2a878, tabua: 0xb0824e, pedra: 0x8d8578,
      concha: 0xf2c9b8, osso: 0xf2e4c8, tecido: 0x7a9ab8,
    };
    for (const spot of this.buried) {
      if (this.buriedTaken.has(spot.id)) continue;
      if (this.buriedRevealed.has(spot.id)) {
        // Item desenterrado no fundo do buraco, coletável.
        const mat = new THREE.MeshStandardMaterial({
          color: colors[spot.loot] ?? 0xffffff, flatShading: true, roughness: 0.8,
        });
        const item = new THREE.Mesh(new THREE.DodecahedronGeometry(0.24, 0), mat);
        item.position.set(
          spot.x,
          previousY.get(spot.id)
            ?? this.groundHeightAt(spot.x, spot.z) + 0.18,
          spot.z,
        );
        item.rotation.set(0.4, spot.id * 1.3, 0.2);
        item.userData.buriedId = spot.id;
        item.userData.vy = 0;
        item.castShadow = true;
        this.buriedGroup.add(item);
      } else {
        // Sem marca óbvia: só uma manchinha de terra um fio mais
        // escura, quase imperceptível andando.
        const mat = new THREE.MeshStandardMaterial({
          color: 0x8a6f45, flatShading: true, roughness: 1,
          transparent: true, opacity: 0.35,
        });
        const patch = new THREE.Mesh(new THREE.CircleGeometry(0.5, 8), mat);
        patch.rotation.x = -Math.PI / 2;
        patch.position.set(spot.x, terrainHeight(spot.x, spot.z) + 0.03, spot.z);
        this.buriedGroup.add(patch);
      }
    }
  }

  // --- Animais ---------------------------------------------------------------

  /** Nome do indivíduo conforme o sexo (cachorro/cadela…). */
  private sexLabel(animal: Animal): string {
    return animalBondLabel(animal.species, animal.sex, animal.bond);
  }

  /**
   * Troca o visual procedural pelo importado (v14), escondendo
   * as partes vivas do procedural — carcaça continua dele.
   */
  private attachImported(animal: Animal): void {
    if (animal.imported) return;
    const visual = createImportedAnimal(animal.species, animal.sex, {
      // Coleira só com dono (v24): fora da vila, sem coleira.
      collar: animalHasCollar(animal.species, animal.bond),
    });
    if (!visual) return;
    animal.imported = visual;
    animal.group.add(visual.group);
    if (animal.state === 'morto') {
      this.applyCarcassStage(animal);
    } else {
      for (const [name, part] of Object.entries(animal.parts)) {
        if (name !== 'carcassMeat' && name !== 'carcassSkeleton') {
          part.visible = false;
        }
      }
    }
  }

  private habitatOk(
    species: Species, x: number, z: number, animal?: Animal,
  ): boolean {
    // Com dono, a vida normal fica no entorno da casa/pasto
    // (v24). Fugir pode sair; nascer/reciclar/rotina, não.
    if (animal?.bond) {
      const distHome = Math.hypot(
        x - animal.bond.home.x, z - animal.bond.home.z,
      );
      return distHome <= animal.bond.radius + 2.5
        && terrainHeight(x, z) > -0.25;
    }
    // Doméstico mora na vila: rua, praça e quintal são casa
    // dele (colisor de parede continua barrando a entrada).
    if (ACTIVE_ISLAND === 'vila' && insideVillageBuiltArea(x, z)
      && !isDomestic(species)) return false;
    if (!habitatOk(species, terrainHeight(x, z), terrainSlope(x, z))) return false;
    const coast = coastMetrics(x, z);
    switch (species) {
      case 'caranguejo':
        return coast.sandiness > 0.35 && coast.inland > -2 && coast.inland < 11;
      case 'gaivota':
        return coast.sandiness > 0.3 && coast.inland > -1 && coast.inland < 17;
      case 'tartaruga':
        return coast.sandiness > 0.45 && coast.inland > -1 && coast.inland < 13;
      case 'porco':
        return coast.inland > 8;
      case 'peixe':
        return true;
      case 'lagarto':
        // Pedra quente e borda seca: costa rochosa ou interior.
        return coast.inland > -3 && coast.inland < 76;
      case 'cabra':
        return coast.inland > 9;
      case 'garca':
        return coast.inland > -7 && coast.inland < 15;
      case 'borboleta':
        return coast.inland > 5;
      case 'onca':
        // Mata do interior, longe da praia do nascimento.
        return coast.inland > 16;
      case 'javali':
        return coast.inland > 12;
      case 'cachorro':
      case 'gato':
      case 'papagaio':
        // Doméstico: vila e arredores, nunca praia distante.
        return ACTIVE_ISLAND === 'vila' && coast.inland > 2;
      case 'cobra':
        return coast.inland > 6;
      case 'macaco':
        return coast.inland > 12;
      case 'boi':
        return coast.inland > 8;
    }
  }

  private initialSpots(species: Species): { x: number; z: number }[] {
    const count = ACTIVE_PROFILE.faunaCounts[species] ?? 0;
    // Com dono, nasce livre perto da casa/pasto (v24) — nunca
    // no bolso entre banca, poste e poço da praça.
    const bonded = Array.from({ length: count }, (_, i) =>
      animalBondFor(ACTIVE_ISLAND, species, i)?.spawn ?? null);
    if (bonded.some((spot) => spot !== null)) {
      return bonded.map((spot, i) => spot
        ?? this.habitatPoint(species, null, null, makeRng(i + 17))
        ?? { x: 0, z: 34 });
    }
    if (isDomestic(species)) {
      return Array.from({ length: count }, () => ({ x: 0, z: 34 }));
    }
    return initialAnimalSpots(
      species, ACTIVE_PROFILE.faunaCounts[species] ?? SPECIES[species].count, CONFIG.seed,
      CONFIG.player.spawn, terrainHeight, terrainSlope,
      (x, z) => this.habitatOk(species, x, z),
    );
  }

  /** Ponto de habitat longe do jogador e fora da vista dele. */
  private habitatPoint(
    species: Species,
    playerPos: THREE.Vector3 | null,
    camDir: THREE.Vector3 | null,
    rng: () => number,
    self?: Animal,
  ): { x: number; z: number } | null {
    const free = (x: number, z: number): boolean => !self
      || this.placementFree(self, x, z);
    // Primeiro na região do jogador (30–55 m, fora do cone
    // central): repovoar não exila para o outro lado da ilha,
    // mas também não entrega presa fácil no caminho (v5).
    if (playerPos) {
      for (let i = 0; i < 70; i++) {
        const angle = rng() * Math.PI * 2;
        const dist = 30 + rng() * 25;
        const x = playerPos.x + Math.cos(angle) * dist;
        const z = playerPos.z + Math.sin(angle) * dist;
        if (!this.habitatOk(species, x, z, self) || !free(x, z)) continue;
        if (camDir && dist < 55) {
          tmpVec.set(x - playerPos.x, 0, z - playerPos.z).normalize();
          if (tmpVec.x * camDir.x + tmpVec.z * camDir.z > 0.3) continue;
        }
        return { x, z };
      }
    }
    for (let i = 0; i < 90; i++) {
      const angle = rng() * Math.PI * 2;
      const radius = species === 'porco' || species === 'cabra' || species === 'borboleta'
        ? rng() * 68 : species === 'lagarto' ? 24 + rng() * 72 : 42 + rng() * 64;
      const x = Math.cos(angle) * radius;
      const z = Math.sin(angle) * radius;
      if (!this.habitatOk(species, x, z, self) || !free(x, z)) continue;
      if (playerPos) {
        // Reciclagem fora da vista, mas sem empurrar a população
        // para o outro lado da ilha: 22 m e fora do cone central
        // já não aparece nascendo.
        const dist = Math.hypot(x - playerPos.x, z - playerPos.z);
        if (dist < 22) continue;
        if (camDir && dist < 55) {
          tmpVec.set(x - playerPos.x, 0, z - playerPos.z).normalize();
          if (tmpVec.x * camDir.x + tmpVec.z * camDir.z > 0.3) continue;
        }
      }
      return { x, z };
    }
    return null;
  }

  private spawnAnimal(
    species: Species,
    index: number,
    point: { x: number; z: number },
  ): Animal {
    const rng = makeRng(CONFIG.seed ^ (0xa11ce + index * 7919 + species.length * 104729));
    const material = new THREE.MeshStandardMaterial({
      vertexColors: true, flatShading: true, roughness: 0.95,
    });
    const { group, parts } = buildAnimalModel(species, material);
    // Tamanho legível à distância de jogo, por espécie.
    const scaleBase: Record<Species, [number, number]> = {
      caranguejo: [1.15, 0.3], gaivota: [1.1, 0.2], tartaruga: [1.05, 0.25],
      porco: [1.15, 0.25], peixe: [0.74, 0.16],
      lagarto: [1.05, 0.25], cabra: [1.02, 0.18],
      garca: [1.02, 0.16], borboleta: [1.15, 0.3],
      onca: [1.08, 0.14], javali: [1.12, 0.16],
      cachorro: [1.05, 0.18], gato: [1.02, 0.16],
      papagaio: [1.05, 0.16], cobra: [1.08, 0.2],
      macaco: [1.05, 0.16], boi: [1.06, 0.14],
    };
    const [base, spread] = scaleBase[species];
    const scale = base + rng() * spread;
    group.scale.setScalar(scale);
    group.name = species;
    group.position.set(point.x, 0, point.z);
    this.group.add(group);
    // Uma gaivota já nasce voando longe à frente do spawn,
    // cruzando a vista inicial (-Z) mesmo no retrato do
    // celular: sinal de vida no céu, sem presa fácil no chão
    // (população menor e espalhada da v5).
    const flying = (species === 'gaivota' && index === 2) || species === 'borboleta';
    if (species === 'gaivota' && index === 2) {
      group.position.set(
        CONFIG.player.spawn.x - 18, 0, CONFIG.player.spawn.z - 38,
      );
    }
    const temperament = rollTemperament(
      species,
      makeRng(CONFIG.seed ^ (0x7e57 + index * 104729 + species.length * 7919)),
    );
    const heading = species === 'gaivota' && index === 2 ? Math.PI / 2 : rng() * Math.PI * 2;
    // Sexo alternado por índice com sorteio: grupo misto de
    // verdade (boi e vaca juntos no pasto, cachorro e cadela
    // na vila), determinístico pela seed.
    const bond = animalBondFor(ACTIVE_ISLAND, species, index);
    const sex: AnimalSex = bond?.sex
      ?? ((index + (rng() < 0.5 ? 0 : 1)) % 2 === 0
        ? 'macho' : 'femea');
    const animal: Animal = {
      species, sex, imported: null,
      index, groupId: animalGroupId(species, index),
      temperament, suspicion: 0, identified: false, reactionT: null,
      fleeT: 0, fleeDistance: 0, genericAlertT: 0,
      pendingAlarmT: null, pendingAlarmStrength: 0,
      gazeHeading: heading, gazeTarget: heading, gazeTimer: 1 + rng() * 2,
      distractedT: 0, vigilanceT: 1 + rng() * 2, alertPose: 0,
      group, material, parts,
      detailParts: Object.entries(parts)
        .filter(([name]) => name.startsWith('leg') || name.startsWith('claw')
          || name.startsWith('fin') || name.startsWith('wingTip')
          || name.startsWith('eye') || name.startsWith('ear')
          || name === 'tail')
        .map(([, part]) => part),
      heading,
      state: flying ? 'voar' : 'pastar',
      hp: SPECIES[species].hp,
      timer: species === 'gaivota' && index === 2 ? 20 : species === 'borboleta' ? 8 + rng() * 6 : 2 + rng() * 5,
      target: { ...point },
      phase: rng() * 10,
      scale, rng,
      flashT: 0, respawnAt: 0,
      carcassParts: [], expiresAt: 0,
      flyHeight: species === 'gaivota' && index === 2 ? 11
        : species === 'borboleta' ? 1.15 : 0,
      flyY: 0, flyRefY: 0, flyVy: 0, flightPose: flying ? 1 : 0,
      wounded: false, speed: 0, bank: 0, side: 1,
      waterState: species === 'peixe' ? 'aquatico'
        : species === 'borboleta' ? 'voar' : 'terra',
      swimStamina: 1, brushFactor: 1, brushEffort: 0,
      avoidSide: rng() < 0.5 ? -1 : 1,
      fallVy: 0, fallStartY: 0, airborne: false,
      carryingPlayer: false, rideShake: 0, rideShakePhase: rng() * 10,
      touchingPlayer: false, touchContactT: 0, touchCooldownT: 0,
      touchBackT: 0, touchAlertT: 0, touchLevel: 0, singed: 0,
      aggressionT: 0, attackPhase: 'nenhuma', attackT: 0,
      hostileCalmT: 0, threatWarned: false,
      bond, trust: initialAnimalTrust(bond),
      interactionT: 0, interactionCooldownT: 0,
      interactionMode: null, interactionDistance: 1.15,
      supportKind: 'solo', supportY: 0,
    };
    this.placeOnGround(animal, 0, true);
    this.attachImported(animal);
    this.animateAnimal(animal, 0, flying ? SPECIES[species].walkSpeed : 0);
    return animal;
  }

  private placeOnGround(animal: Animal, dt = 0, snap = false): void {
    const { x, z } = animal.group.position;
    const prevY = animal.group.position.y;
    const prevSupportKind = animal.supportKind;
    // Pata sobre a calçada/praça/piso (v24): o apoio é o topo
    // desenhado da vila, não o terreno cru embaixo dela.
    const support = animal.state === 'voar'
      || animal.species === 'peixe'
      ? { y: this.groundHeightAt(x, z), kind: 'solo' }
      : this.supportAt(
        animal.species, x, z, snap ? null : prevY,
      );
    const ground = support.y;
    animal.supportKind = support.kind;
    animal.supportY = support.y;
    const water = animalWaterState(animal.species, ground);
    animal.waterState = animal.state === 'voar' ? 'voar' : water.state;
    let targetQ: THREE.Quaternion;
    if (animal.species === 'peixe') {
      // Acompanha o leito descendo gradual (v8): perto do fundo
      // no raso, mais fundo onde o fundo desce, sem sumir no
      // escuro nem encostar na superfície.
      const bottom = terrainHeight(x, z);
      animal.group.position.y = clamp(bottom + 0.48, -4.6, -0.55);
      targetQ = new THREE.Quaternion().setFromEuler(new THREE.Euler(
        Math.sin(animal.phase) * 0.05,
        animal.heading,
        Math.sin(animal.phase) * 0.1,
        'YXZ',
      ));
    } else if (animal.state === 'voar') {
      const bird = isFlyingBird(animal.species);
      if (bird) {
        // Voo livre (v20): altitude absoluta integrada no
        // update; aqui só assenta o corpo nela. Cavar embaixo
        // não desce a ave, monte embaixo não levanta.
        if (snap) {
          animal.flyRefY = terrainHeight(x, z);
          animal.flyY = Math.max(ground, animal.flyRefY)
            + Math.max(animal.flyHeight, 0.4);
          animal.flyVy = 0;
        }
        animal.group.position.y = animal.flyY;
      } else {
        const base = Math.max(ground, 0);
        animal.group.position.y = base + animal.flyHeight
          + Math.sin(this.elapsed * 2.7 + animal.phase) * 0.22;
      }
      const pitch = animal.species === 'borboleta'
        ? Math.sin(animal.phase) * 0.12
        : clamp(-animal.flyVy * 0.09, -0.22, 0.3);
      targetQ = new THREE.Quaternion().setFromEuler(new THREE.Euler(
        pitch, animal.heading, animal.bank, 'YXZ',
      ));
    } else if (water.state === 'nadar' || water.state === 'flutuar') {
      // Cair na água também é queda: sem apoio, desce com
      // gravidade até a linha d'água em vez de teleportar.
      // Corpo na linha d'água, nunca andando no fundo: quem nada
      // bem flutua alto; quem nada mal fica baixo, debatendo-se,
      // com a cabeça fora e o corpo inclinado pelo esforço.
      const swim = SPECIES[animal.species].swim;
      const floatY = swim === 'bom' ? -0.28
        : swim === 'flutua' ? -0.34
        : swim === 'ruim' ? -0.46 : -0.52;
      animal.group.position.y = Math.max(ground, floatY)
        + Math.sin(this.elapsed * 2.1 + animal.phase) * 0.035;
      const struggle = swim === 'ruim' || swim === 'nao_nada' ? 1 : 0.35;
      targetQ = new THREE.Quaternion().setFromEuler(new THREE.Euler(
        -0.08 * struggle + Math.sin(animal.phase) * 0.07 * struggle,
        animal.heading,
        Math.sin(animal.phase * 0.8) * 0.1 * struggle,
        'YXZ',
      ));
      if (animal.state === 'morto') {
        targetQ.multiply(new THREE.Quaternion().setFromEuler(
          new THREE.Euler(0, 0, 1.25),
        ));
      }
    } else {
      animal.group.position.y = ground;
      if (support.kind !== 'solo' && animal.state !== 'morto') {
        // Superfície plana da vila: corpo nivelado pelo rumo,
        // sem inclinar pela encosta do terreno cru e enfiar
        // a pata de um lado na calçada.
        targetQ = new THREE.Quaternion().setFromEuler(
          new THREE.Euler(0, animal.heading, 0, 'YXZ'),
        );
      } else {
        const alignAmount = animal.state === 'morto' ? 0.9
          : animal.species === 'porco' || animal.species === 'cabra' ? 0.82
          : isFlyingBird(animal.species) ? 0.8
          : 0.95;
        targetQ = groundAlignQuaternion(x, z, alignAmount, animal.heading);
      }
      if (animal.state === 'morto') {
        targetQ.multiply(new THREE.Quaternion().setFromEuler(
          new THREE.Euler(0, 0, 1.25),
        ));
        animal.group.position.y += 0.1;
      }
    }
    // Sem apoio (cavaram embaixo, borda do fosso, carcaça sobre
    // o buraco): cai solto com gravidade, sem teleportar para o
    // fundo. Descida normal de encosta (poucos cm por quadro)
    // continua assentando direto, sem virar queda.
    const canFall = animal.species !== 'peixe' && animal.state !== 'voar';
    if (canFall && !snap && dt > 0) {
      const desiredY = animal.group.position.y;
      const stepDown = support.kind !== 'solo'
        || prevSupportKind !== 'solo' ? 0.48 : 0.14;
      if (!animal.airborne && prevY > desiredY + stepDown) {
        animal.airborne = true;
        animal.fallStartY = prevY;
        animal.fallVy = Math.min(animal.fallVy, 0);
      }
      if (animal.airborne) {
        animal.fallVy -= 9.8 * dt;
        const nextY = prevY + animal.fallVy * dt;
        if (nextY <= desiredY) {
          const fallHeight = animal.fallStartY - desiredY;
          animal.group.position.y = desiredY;
          animal.airborne = false;
          animal.fallVy = 0;
          // Pouso de queda de verdade assusta: ave levanta voo,
          // terrestre foge se der (fosso fundo prende no quadro
          // seguinte pela regra do fosso). Carcaça só assenta.
          if (animal.state !== 'morto' && animal.state !== 'preso'
            && fallHeight > 0.32) {
            this.spawnDust(
              new THREE.Vector3(x, desiredY + 0.12, z), 12,
            );
            if (isFlyingBird(animal.species)
              || animal.species === 'borboleta') {
              animal.state = 'voar';
              animal.timer = Math.max(animal.timer, 7);
              animal.flyHeight = Math.max(animal.flyHeight, 0.5);
              animal.flyY = animal.group.position.y;
              animal.flyRefY = terrainHeight(x, z);
              animal.flyVy = 0;
              animal.identified = true;
              animal.suspicion = animal.temperament.threshold;
              this.startFlee(animal);
            } else {
              animal.identified = true;
              animal.suspicion = animal.temperament.threshold;
              animal.distractedT = 0;
              animal.reactionT = animal.species === 'caranguejo'
                ? 0
                : Math.max(0.08, animal.temperament.responseDelay * 0.45);
              this.alertGroup(animal);
            }
          }
        } else {
          animal.group.position.y = nextY;
          // Corpo tomba um pouco na queda, sem girar como peça.
          targetQ.multiply(new THREE.Quaternion().setFromEuler(
            new THREE.Euler(
              clamp(-animal.fallVy * 0.045, 0, 0.34), 0,
              animal.avoidSide * 0.08,
            ),
          ));
        }
      }
    } else if (snap) {
      animal.airborne = false;
      animal.fallVy = 0;
    }
    if (snap || dt <= 0) animal.group.quaternion.copy(targetQ);
    else animal.group.quaternion.slerp(targetQ, 1 - Math.exp(-dt * 7));
  }

  // --- Vida em grupo ---------------------------------------------------------

  /** Companheiros vivos do mesmo grupo social. */
  private groupMates(animal: Animal): Animal[] {
    if (SPECIES[animal.species].groupRadius <= 0) return [];
    return this.animals.filter((a) => {
      if (a === animal || a.species !== animal.species
        || a.state === 'morto' || a.state === 'sumido') return false;
      // Com dono, grupo é quem divide dono/pasto (v24): o
      // cachorro da Marta não é arrastado para a casa da Bia;
      // o boi e a vaca do Rui continuam juntos.
      if (animal.bond || a.bond) {
        return !!animal.bond && !!a.bond
          && animal.bond.ownerId === a.bond.ownerId
          && animal.bond.home.x === a.bond.home.x
          && animal.bond.home.z === a.bond.home.z;
      }
      return a.groupId === animal.groupId;
    });
  }

  /** Centro do grupo (sem o próprio animal), ou null se solitário. */
  private groupCentroid(animal: Animal): { x: number; z: number } | null {
    const mates = this.groupMates(animal)
      .filter((a) => a.state !== 'preso');
    if (mates.length === 0) return null;
    return {
      x: mates.reduce((sum, a) => sum + a.group.position.x, 0) / mates.length,
      z: mates.reduce((sum, a) => sum + a.group.position.z, 0) / mates.length,
    };
  }

  /** Zera o episódio de percepção (renascimento/redistribuição). */
  private resetPerception(animal: Animal, reroll = false): void {
    if (reroll) animal.temperament = rollTemperament(animal.species, animal.rng);
    animal.suspicion = 0;
    animal.identified = false;
    animal.reactionT = null;
    animal.fleeT = 0;
    animal.fleeDistance = 0;
    animal.genericAlertT = 0;
    animal.pendingAlarmT = null;
    animal.pendingAlarmStrength = 0;
    animal.gazeHeading = animal.heading;
    animal.gazeTarget = animal.heading;
    animal.gazeTimer = 0.8 + animal.rng() * 2;
    animal.distractedT = 0;
    animal.vigilanceT = 0.8 + animal.rng() * 2.4;
    animal.alertPose = 0;
    animal.touchingPlayer = false;
    animal.touchContactT = 0;
    animal.touchCooldownT = 0;
    animal.touchBackT = 0;
    animal.touchAlertT = 0;
    animal.touchLevel = 0;
    animal.aggressionT = 0;
    animal.attackPhase = 'nenhuma';
    animal.attackT = 0;
    animal.hostileCalmT = 0;
    animal.threatWarned = false;
    animal.interactionT = 0;
    animal.interactionCooldownT = 0;
    animal.interactionMode = null;
  }

  /**
   * Começa (ou estende, ao levar golpe fugindo) a fuga com
   * compromisso próprio: distância e teto de tempo decididos
   * pelo bicho e pelo temperamento, sem depender de o jogador
   * parar ou seguir correndo.
   */
  private startFlee(animal: Animal, extend = false): void {
    const commitment = fleeCommitment(
      animal.species, animal.temperament, animal.rng, animal.wounded,
    );
    if (extend) {
      animal.fleeDistance += commitment.distance * 0.55;
      animal.fleeT += commitment.duration * 0.55;
    } else {
      animal.fleeDistance = commitment.distance;
      animal.fleeT = commitment.duration;
    }
    animal.genericAlertT = 0;
    animal.aggressionT = 0;
    animal.attackPhase = 'nenhuma';
    animal.attackT = 0;
    animal.threatWarned = false;
  }

  /**
   * Fuga cumprida: o episódio de percepção zera inteiro. O
   * bicho volta a vigia/pasto e só foge de novo se perceber o
   * jogador outra vez — entrar na periferia do olhar, ser
   * visto, identificar e reagir. Sem memória instantânea que
   * responda ao movimento do jogador fora do olhar.
   */
  private finishFlee(animal: Animal): void {
    animal.fleeT = 0;
    animal.fleeDistance = 0;
    animal.suspicion = 0;
    animal.identified = false;
    animal.reactionT = null;
    animal.pendingAlarmT = null;
    animal.pendingAlarmStrength = 0;
    animal.genericAlertT = 0;
    animal.wounded = false;
    animal.distractedT = 0;
    animal.vigilanceT = 1.6 + animal.rng() * 2.2;
    animal.gazeTarget = animal.heading
      + (animal.rng() * 2 - 1) * 0.9;
    animal.gazeTimer = 0.9 + animal.rng() * 1.4;
  }

  /**
   * Alerta genérico de ouvido/alarme: levanta a cabeça e olha
   * ao redor, para o lado oposto ao do jogador — nunca mira o
   * jogador fora do cone periférico. Se numa varredura dessas
   * o jogador entrar na periferia, aí sim a visão assume.
   */
  private genericLookAround(animal: Animal, bearing: number): void {
    const side = this.angleDelta(animal.heading, bearing) >= 0 ? -1 : 1;
    // Varredura genérica nunca aponta para o jogador: o alvo do
    // olhar fica fora do cone periférico em relação a ele, mesmo
    // em espécie de olhos largos como o caranguejo.
    const bearingOffset = Math.abs(this.angleDelta(animal.heading, bearing));
    const maxOffset = Math.max(
      0.3,
      bearingOffset - (SPECIES[animal.species].visionHalfAngle + 0.18),
    );
    const offset = Math.min(0.75 + animal.rng() * 1.45, maxOffset);
    animal.gazeTarget = animal.heading + side * offset;
    animal.gazeTimer = 0.8 + animal.rng() * 1.1;
    animal.vigilanceT = Math.max(animal.vigilanceT, 1.8);
    animal.genericAlertT = Math.max(animal.genericAlertT, 1.6);
  }

  /**
   * Susto contagia o grupo com atraso: quem identifica o perigo
   * (ou leva o golpe) agenda o alarme dos companheiros, e cada
   * um reage no seu tempo — distância, temperamento e sorte do
   * momento espalham as fugas, nunca todos no mesmo instante.
   */
  private alertGroup(animal: Animal, strength = 1): void {
    const radius = SPECIES[animal.species].alarmRadius;
    if (radius <= 0) return;
    for (const mate of this.groupMates(animal)) {
      // Ave voando também recebe o alarme (v20): olha ao redor
      // em voo e, se o jogador entrar na periferia, muda a rota.
      if (mate.state === 'fugir' || mate.state === 'preso') continue;
      if (mate.state === 'voar'
        && !isFlyingBird(mate.species)) continue;
      const dist = Math.hypot(
        mate.group.position.x - animal.group.position.x,
        mate.group.position.z - animal.group.position.z,
      );
      if (dist > radius) continue;
      const delay = groupAlarmDelay(dist, mate.temperament, mate.rng)
        * (strength > 1 ? 0.55 : 1);
      if (mate.pendingAlarmT === null || delay < mate.pendingAlarmT) {
        mate.pendingAlarmT = delay;
      }
      mate.pendingAlarmStrength = Math.max(mate.pendingAlarmStrength, strength);
    }
  }

  /** Jogador ao alcance do corpo do bicho (não em torre/barco alto). */
  private playerReachable(animal: Animal, playerPos: THREE.Vector3): boolean {
    const feetY = playerPos.y - CONFIG.player.eyeHeight;
    const animalFeet = this.animalFeetY(animal);
    const top = animalFeet
      + animalBodyTopOffset(animal.species) * animal.scale;
    return feetY < top + 0.55 && feetY + 1.7 > animalFeet - 0.25;
  }

  /**
   * Tato (Camada 6 · v11): encostar no bicho é percebido pelo
   * corpo, mesmo sem ele ver o jogador. A reação vem da lógica
   * pura (espécie, temperamento, velocidade da encostada e
   * pressão sustentada): calmo levanta a cabeça e olha para
   * quem encostou, afasta recua de lado, foge identifica e
   * dispara com o atraso curto do tato. Som só no contato que
   * dispara/escala a reação, com respiro contra repetição.
   */
  private updateTouch(
    animal: Animal,
    dt: number,
    playerPos: THREE.Vector3,
    playerSpeed: number,
    distPlayer: number,
  ): { level: 'calmo' | 'afasta' | 'foge'; firm: boolean } | null {
    animal.touchCooldownT = Math.max(0, animal.touchCooldownT - dt);
    animal.touchBackT = Math.max(0, animal.touchBackT - dt);
    animal.touchAlertT = Math.max(0, animal.touchAlertT - dt);
    animal.hostileCalmT = Math.max(0, animal.hostileCalmT - dt);
    if (animal.carryingPlayer || animal.state === 'preso'
      || (animal.state === 'voar' && animal.species !== 'borboleta')) {
      animal.touchingPlayer = false;
      animal.touchContactT = 0;
      return null;
    }
    const spec = SPECIES[animal.species];
    const contactRadius = spec.bodyRadius * animal.scale + 0.38;
    const contact = distPlayer <= contactRadius
      && this.playerReachable(animal, playerPos);
    if (!contact) {
      animal.touchingPlayer = false;
      animal.touchContactT = Math.max(0, animal.touchContactT - dt * 2.5);
      if (animal.touchContactT <= 0) animal.touchLevel = 0;
      return null;
    }
    const newContact = !animal.touchingPlayer;
    animal.touchingPlayer = true;
    animal.touchContactT += dt;
    const approach = Math.max(playerSpeed, animal.speed);
    const reaction = touchReaction(animal.species, animal.temperament, {
      approachSpeed: approach,
      contactSeconds: animal.touchContactT,
      wounded: animal.wounded,
    });
    const rank = reaction.level === 'foge' ? 3
      : reaction.level === 'afasta' ? 2 : 1;
    const firm = reaction.level === 'foge'
      || animal.touchContactT > 1.3 || approach > 4.5;
    const trigger = newContact
      || (animal.touchCooldownT <= 0 && rank > animal.touchLevel)
      || (animal.touchCooldownT <= 0 && rank >= 2);
    if (!trigger) return { level: reaction.level, firm };
    animal.touchLevel = Math.max(animal.touchLevel, rank);
    animal.touchCooldownT = 1.4;
    const pos = animal.group.position;
    const bearing = Math.atan2(playerPos.x - pos.x, playerPos.z - pos.z);
    animal.gazeTarget = bearing;
    animal.gazeHeading = bearing;
    animal.distractedT = 0;
    animal.vigilanceT = Math.max(animal.vigilanceT, 2.2);
    animal.touchAlertT = 1.4;
    animal.suspicion = Math.max(
      animal.suspicion,
      animal.temperament.threshold * reaction.suspicionShare,
    );
    sounds.touchAnimal(animal.species, pos, reaction.intensity);
    if (reaction.level === 'afasta') {
      animal.touchBackT = Math.max(
        animal.touchBackT, reaction.backAwaySeconds,
      );
    } else if (reaction.level === 'foge'
      && animal.aggressionT <= 0
      && animal.fleeDistance <= 0) {
      // Sentiu e concluiu: identifica pelo tato e foge com o
      // atraso curto dele (hostil pode trocar fuga por ataque
      // logo depois, na decisão de hostilidade).
      animal.identified = true;
      animal.suspicion = Math.max(
        animal.suspicion, animal.temperament.threshold,
      );
      if (animal.reactionT === null) {
        animal.reactionT = reaction.reactionDelay;
      }
      this.alertGroup(animal, 1.2);
    }
    return { level: reaction.level, firm };
  }

  /** Decisão hostil deste quadro, com o contexto do mundo. */
  private hostileDecisionFor(
    animal: Animal,
    distPlayer: number,
    playerSpeed: number,
    touchedFirm: boolean,
    night: boolean,
  ): 'atacar' | 'fugir' | 'observar' {
    if (!hostileProfile(animal.species)) return 'observar';
    if (animal.hostileCalmT > 0 && !animal.wounded && !touchedFirm) {
      return 'observar';
    }
    const cornered = distPlayer < 3.4 && playerSpeed > 3;
    return hostileDecision(animal.species, {
      distance: distPlayer,
      identified: animal.identified,
      wounded: animal.wounded,
      hpShare: animal.hp / SPECIES[animal.species].hp,
      touched: touchedFirm,
      cornered,
      night,
    });
  }

  /** Entra em agressão: encara, avisa e passa a perseguir. */
  private enterAggression(animal: Animal): void {
    if (animal.aggressionT > 0) return;
    animal.aggressionT = 0.0001;
    animal.attackPhase = 'nenhuma';
    animal.attackT = 0;
    animal.fleeT = 0;
    animal.fleeDistance = 0;
    animal.reactionT = null;
    animal.state = 'atacar';
    animal.identified = true;
    animal.suspicion = Math.max(
      animal.suspicion, animal.temperament.threshold,
    );
    animal.distractedT = 0;
    if (!animal.threatWarned) {
      animal.threatWarned = true;
      const spec = SPECIES[animal.species];
      sounds.hostileThreat(animal.species, animal.group.position);
      this.cb.discover('hostil');
      this.cb.popup(
        animal.species === 'onca'
          ? 'A onça-pintada identificou você — corra ou se defenda!'
          : animal.species === 'javali'
            ? 'O javali vai investir — saia da frente ou se defenda!'
            : `O ${this.sexLabel(animal).toLowerCase()} se defendeu — recue!`,
        animal.species,
      );
    }
  }

  /** Desiste da agressão: acalma por um tempo ou foge de vez. */
  private breakAggression(animal: Animal, flee: boolean): void {
    animal.aggressionT = 0;
    animal.attackPhase = 'nenhuma';
    animal.attackT = 0;
    animal.threatWarned = false;
    animal.hostileCalmT = flee ? 2 : 7;
    if (flee && animal.state !== 'preso' && animal.state !== 'voar') {
      animal.identified = true;
      this.startFlee(animal);
      animal.state = 'fugir';
    } else if (animal.state === 'atacar') {
      animal.state = 'alerta';
      animal.identified = false;
      animal.suspicion = Math.min(
        animal.suspicion, animal.temperament.threshold * 0.45,
      );
    }
  }

  /**
   * Perseguição e golpe do hostil: aproxima (onça espreita de
   * longe e dispara de perto), prepara o golpe de forma legível
   * — agacha, rosna/funga, raspa — e só acerta se o jogador
   * continuar no alcance; depois respira, que é a janela para
   * fugir ou defender com a ferramenta. Correr escapa: nenhum
   * hostil corre mais que o jogador em fuga.
   */
  private updateAggression(
    animal: Animal,
    dt: number,
    playerPos: THREE.Vector3,
    distPlayer: number,
  ): void {
    const profile = hostileProfile(animal.species);
    if (!profile) return;
    const pos = animal.group.position;
    animal.aggressionT += dt;
    animal.state = 'atacar';
    animal.alertPose = lerp(animal.alertPose, 1, Math.min(1, dt * 6));
    const bearing = Math.atan2(playerPos.x - pos.x, playerPos.z - pos.z);
    animal.gazeTarget = bearing;
    animal.gazeHeading = bearing;
    const maxTime = profile.kind === 'predador' ? 32 : 16;
    if (distPlayer > profile.giveUpDistance
      || animal.aggressionT > maxTime
      || !this.playerReachable(animal, playerPos)) {
      // Escapou: longe demais, tempo demais ou subiu onde o
      // bicho não alcança (torre, pedra alta, convés).
      this.breakAggression(animal, false);
      this.placeOnGround(animal, dt);
      this.animateAnimal(animal, dt, animal.speed);
      return;
    }
    const dir = {
      x: Math.sin(bearing), z: Math.cos(bearing),
    };
    if (animal.attackPhase === 'preparando') {
      animal.attackT -= dt;
      animal.speed = lerp(animal.speed, 0, Math.min(1, dt * 8));
      animal.phase += dt * 3;
      // Encara o jogador preparando: corpo vira para ele.
      const turn = this.angleDelta(animal.heading, bearing);
      animal.heading += clamp(turn, -2.6 * dt, 2.6 * dt);
      if (animal.attackT <= 0) {
        animal.attackPhase = 'respiro';
        animal.attackT = profile.cooldownSeconds;
        if (distPlayer <= profile.strikeRange + 0.65
          && this.playerReachable(animal, playerPos)) {
          sounds.hostileAttack(animal.species, pos);
          this.cb.damagePlayer?.(animal.species, profile.damage, {
            x: pos.x, y: pos.y, z: pos.z,
          });
        } else {
          // Golpe no vazio: o jogador saiu do alcance a tempo.
          sounds.hostileThreat(animal.species, pos);
        }
      }
      this.placeOnGround(animal, dt);
      this.animateAnimal(animal, dt, animal.speed);
      return;
    }
    if (animal.attackPhase === 'respiro') {
      animal.attackT -= dt;
      if (animal.attackT <= 0) animal.attackPhase = 'nenhuma';
      // Respirando, recua um passo ou cerca devagar.
      const back = distPlayer < profile.strikeRange * 0.9;
      this.moveAnimal(
        animal,
        back ? { x: -dir.x, z: -dir.z } : dir,
        back ? SPECIES[animal.species].walkSpeed * 0.8
          : SPECIES[animal.species].walkSpeed * 1.15,
        dt,
      );
      this.placeOnGround(animal, dt);
      this.animateAnimal(animal, dt, animal.speed);
      return;
    }
    if (distPlayer <= profile.strikeRange + 0.3) {
      animal.attackPhase = 'preparando';
      animal.attackT = profile.windupSeconds;
      sounds.hostileThreat(animal.species, pos);
      this.placeOnGround(animal, dt);
      this.animateAnimal(animal, dt, 0);
      return;
    }
    // Aproximação: predador espreita de longe (mais devagar,
    // corpo baixo) e dispara quando chega perto.
    const stalking = profile.kind === 'predador' && distPlayer > 13;
    const speed = stalking ? 3.1 : profile.chaseSpeed;
    this.moveAnimal(animal, dir, speed, dt);
    this.placeOnGround(animal, dt);
    this.animateAnimal(animal, dt, animal.speed);
  }

  /** Diferença angular assinada de `from` para `to`, em [-π, π]. */
  private angleDelta(from: number, to: number): number {
    let d = to - from;
    while (d > Math.PI) d -= Math.PI * 2;
    while (d < -Math.PI) d += Math.PI * 2;
    return d;
  }

  /**
   * Percepção de um animal neste quadro. Regras do Thiago:
   * só percebe e olha para o jogador quem tem o jogador na
   * periferia do campo de visão; ouvido e alarme do grupo só
   * geram alerta genérico olhando ao redor, nunca mirada nem
   * fuga sem ver. Caranguejo que viu reage instantâneo; as
   * outras espécies acumulam suspeita e respondem com atraso
   * do temperamento. A fuga tem distância própria: não para
   * em sincronia com o jogador parar, e ao terminar zera o
   * episódio — fugir de novo exige perceber de novo.
   */
  private updatePerception(
    animal: Animal,
    dt: number,
    playerPos: THREE.Vector3,
    playerSpeed: number,
    distPlayer: number,
  ): { fleeing: boolean; inView: boolean; genericAlert: boolean } {
    const spec = SPECIES[animal.species];
    const pos = animal.group.position;
    const bearing = Math.atan2(playerPos.x - pos.x, playerPos.z - pos.z);
    const flying = animal.state === 'voar';
    animal.genericAlertT = Math.max(0, animal.genericAlertT - dt);

    // Fuga em curso: compromisso próprio, decidido ao começar.
    // O jogador parar ou seguir correndo atrás não encurta nem
    // estende a fuga; ela termina pela distância do bicho (ou
    // pelo teto de tempo, se travar) e zera a percepção.
    if (animal.fleeDistance > 0 && animal.fleeT > 0) {
      animal.fleeT = Math.max(0, animal.fleeT - dt);
      animal.pendingAlarmT = null;
      animal.pendingAlarmStrength = 0;
      animal.gazeTarget = animal.heading;
      const gazeRate = 2.6;
      const gazeTurn = this.angleDelta(animal.gazeHeading, animal.gazeTarget);
      animal.gazeHeading += clamp(gazeTurn, -gazeRate * dt, gazeRate * dt);
      animal.alertPose = lerp(animal.alertPose, 1, Math.min(1, dt * 5));
      if (animal.fleeDistance <= 0.01 || animal.fleeT <= 0) {
        this.finishFlee(animal);
        return { fleeing: false, inView: false, genericAlert: false };
      }
      return { fleeing: true, inView: false, genericAlert: false };
    }
    if (animal.fleeDistance > 0 || animal.fleeT > 0) {
      // Distância cumprida no movimento do quadro anterior.
      this.finishFlee(animal);
      return { fleeing: false, inView: false, genericAlert: false };
    }

    // Alarme social agendado chega: alerta genérico, olhar ao
    // redor sem mirar o jogador e suspeita com teto abaixo da
    // identificação. Fugir continua exigindo ver o jogador.
    if (animal.pendingAlarmT !== null) {
      animal.pendingAlarmT -= dt;
      if (animal.pendingAlarmT <= 0) {
        animal.pendingAlarmT = null;
        animal.pendingAlarmStrength = 0;
        animal.distractedT = 0;
        animal.suspicion = Math.max(
          animal.suspicion, animal.temperament.threshold * 0.46,
        );
        this.genericLookAround(animal, bearing);
      }
    }

    // Companheiro fugindo à vista é estímulo visual de alerta,
    // mas também não identifica o jogador sozinho: teto abaixo
    // do limiar até o jogador entrar na periferia do olhar.
    let socialRate = 0;
    if (!flying && animal.state !== 'fugir') {
      for (const mate of this.groupMates(animal)) {
        if (mate.state !== 'fugir' && mate.state !== 'voar') continue;
        const dx = mate.group.position.x - pos.x;
        const dz = mate.group.position.z - pos.z;
        const dist = Math.hypot(dx, dz);
        if (dist > spec.alarmRadius || dist < 0.01) continue;
        const angle = Math.abs(this.angleDelta(
          animal.gazeHeading, Math.atan2(dx, dz),
        ));
        if (angle <= spec.visionHalfAngle) {
          socialRate = Math.max(
            socialRate,
            0.55 * (1 - dist / Math.max(spec.alarmRadius, 1))
              * (0.6 + animal.temperament.reaction),
          );
        }
      }
    }

    const distracted = animal.distractedT > 0 && animal.suspicion
      < animal.temperament.threshold * 0.4;
    const angle = Math.abs(this.angleDelta(animal.gazeHeading, bearing));
    const step = stepPerception(
      animal.species,
      animal.temperament,
      animal.suspicion,
      {
        distance: distPlayer,
        angle,
        playerSpeed,
        distracted,
        wounded: animal.wounded,
      },
      dt,
    );
    animal.suspicion = step.suspicion;
    if (socialRate > 0 && !animal.identified && !step.inView) {
      animal.suspicion = Math.min(
        animal.temperament.threshold * 0.85,
        animal.suspicion + socialRate * dt,
      );
    }

    // Olhar dirigido ao jogador SÓ com ele na periferia do
    // campo de visão. Ouvido ou suspeita sem visão: alerta
    // genérico, cabeça levantada olhando ao redor.
    if (step.inView) {
      animal.gazeTarget = bearing;
      animal.gazeTimer = Math.max(animal.gazeTimer, 0.9);
      animal.genericAlertT = 0;
      if (animal.suspicion > animal.temperament.threshold * 0.35) {
        animal.distractedT = 0;
        animal.vigilanceT = Math.max(animal.vigilanceT, 1.6);
      }
    } else if (animal.touchAlertT > 0) {
      // Tato: sabe exatamente de onde veio o encostão e olha
      // para lá, mesmo fora do cone de visão.
      animal.gazeTarget = bearing;
      animal.gazeTimer = Math.max(animal.gazeTimer, 0.8);
      animal.genericAlertT = 0;
    } else if (step.audible
      || animal.suspicion > animal.temperament.threshold * 0.22) {
      animal.gazeTimer -= dt;
      if (animal.gazeTimer <= 0 || animal.genericAlertT <= 0) {
        this.genericLookAround(animal, bearing);
      }
      if (animal.suspicion > animal.temperament.threshold * 0.35) {
        animal.distractedT = 0;
      }
    }

    // Ciclo vigia × distração quando calmo: pastando de cabeça
    // baixa alguns segundos, depois cabeça levantada olhando ao
    // redor. A varredura pode trazer o jogador para a periferia
    // do olhar — só então a visão percebe e mira.
    if (!animal.identified && animal.suspicion < animal.temperament.threshold * 0.35
      && animal.genericAlertT <= 0
      && !flying && animal.state !== 'fugir') {
      if (animal.distractedT > 0) {
        animal.distractedT -= dt;
        if (animal.distractedT <= 0) {
          animal.vigilanceT = 1.1 + animal.rng() * 2.2
            * (0.6 + animal.temperament.reaction);
        }
      } else if (animal.vigilanceT > 0) {
        animal.vigilanceT -= dt;
        animal.gazeTimer -= dt;
        if (animal.gazeTimer <= 0) {
          // Ave pousada varre mais largo e mais seguido (v10):
          // olho de ave não fica parado olhando um ponto só.
          const bird = isFlyingBird(animal.species);
          const scan = animal.species === 'caranguejo' ? 0.9
            : animal.species === 'peixe' || animal.species === 'borboleta' ? 0.7
            : bird ? 1.45
            : animal.species === 'lagarto' ? 1.5 : 1.25;
          animal.gazeTarget = animal.heading
            + (animal.rng() * 2 - 1) * scan;
          animal.gazeTimer = bird
            ? 0.35 + animal.rng() * 0.75
            : 0.7 + animal.rng() * 1.5;
        }
        if (animal.vigilanceT <= 0
          && animal.rng() < animal.temperament.distractionBias) {
          animal.distractedT = 2.4 + animal.rng() * 4.6
            * (0.55 + animal.temperament.distractionBias);
        } else if (animal.vigilanceT <= 0) {
          animal.vigilanceT = 1 + animal.rng() * 2;
        }
      } else {
        animal.vigilanceT = 0.8 + animal.rng() * 1.6;
      }
    } else if (animal.distractedT > 0
      && animal.suspicion >= animal.temperament.threshold * 0.4) {
      animal.distractedT = 0;
    }

    // Em voo, o olhar varre ao redor do rumo (v20): é a
    // varredura que traz o jogador para a periferia do campo
    // de visão da ave — sem ela, ave voando nunca percebia.
    if (flying && !step.inView && animal.genericAlertT <= 0) {
      animal.gazeTimer -= dt;
      if (animal.gazeTimer <= 0) {
        // Em voo a varredura é mais larga e rápida (v10).
        const bird = isFlyingBird(animal.species);
        animal.gazeTarget = animal.heading
          + (animal.rng() * 2 - 1) * (bird ? 1.35 : 1.15);
        animal.gazeTimer = bird
          ? 0.3 + animal.rng() * 0.6
          : 0.6 + animal.rng() * 1.1;
      }
    }

    // O olhar vira com taxa própria: cabeça rápida em gaivota,
    // lenta em tartaruga, e temperamento arisco vira antes.
    const gazeRate = (animal.species === 'tartaruga' ? 1.15
      : isFlyingBird(animal.species) ? 5.2
      : animal.species === 'caranguejo' ? 2.2
      : animal.species === 'borboleta' ? 4
      : animal.species === 'lagarto' ? 3
      : animal.species === 'peixe' ? 2.8 : 2.35)
      * (0.72 + animal.temperament.reaction * 0.55)
      * (distracted ? 0.55 : 1);
    const gazeTurn = this.angleDelta(animal.gazeHeading, animal.gazeTarget);
    animal.gazeHeading += clamp(gazeTurn, -gazeRate * dt, gazeRate * dt);

    // Identificação só com o jogador visto na periferia do
    // olhar. Caranguejo: reação instantânea, sem atraso. Os
    // outros: atraso de resposta do indivíduo, variado pelo
    // momento — distraído demora mais, perigo perto/correndo
    // encurta, mas nunca zera.
    if (!animal.identified && step.inView
      && animal.suspicion >= animal.temperament.threshold) {
      animal.identified = true;
      if (animal.species === 'caranguejo') {
        animal.reactionT = 0;
      } else {
        const urgency = clamp(1.25 - distPlayer / (spec.visionRange * 0.9), 0.45, 1.25)
          * (playerSpeed > 6 ? 0.72 : 1);
        animal.reactionT = Math.max(
          isFlyingBird(animal.species)
            ? 0.03 : 0.14,
          animal.temperament.responseDelay
            * (0.7 + animal.rng() * 0.75)
            * urgency
            * (distracted ? 1.45 : 1),
        );
      }
      animal.distractedT = 0;
      animal.vigilanceT = Math.max(animal.vigilanceT, 2.4);
    }
    // Calmo que só observava: se o jogador recua/some antes da
    // resposta e a suspeita esfria, desiste — e a suspeita cai
    // abaixo do limiar, para não reidentificar sem ver de novo.
    if (animal.identified && animal.reactionT !== null
      && animal.suspicion < animal.temperament.threshold * 0.52
      && distPlayer > spec.visionRange * 0.55) {
      animal.identified = false;
      animal.reactionT = null;
      animal.suspicion = Math.min(
        animal.suspicion, animal.temperament.threshold * 0.45,
      );
    }
    let fleeing = false;
    if (animal.reactionT !== null) {
      animal.reactionT -= dt;
      if (animal.reactionT <= 0) {
        animal.reactionT = null;
        this.startFlee(animal);
        fleeing = true;
        // Quem foge agenda o alarme do grupo, com atraso de cada um.
        this.alertGroup(animal);
      }
    }

    // Postura de alerta legível: sobe com a suspeita, cheia ao
    // identificar/fugir, e relaxa devagar.
    const alertTarget = animal.identified || fleeing ? 1
      : clamp(animal.suspicion / animal.temperament.threshold, 0, 1) * 0.9;
    animal.alertPose = lerp(
      animal.alertPose, alertTarget,
      Math.min(1, dt * (alertTarget > animal.alertPose ? 5 : 1.6)),
    );
    return {
      fleeing,
      inView: step.inView,
      genericAlert: animal.genericAlertT > 0 && !step.inView,
    };
  }

  /**
   * Direção social: mistura o rumo desejado com coesão (voltar
   * para perto do grupo quando afastou), separação (não colar
   * um no outro) e alinhamento leve com quem anda junto.
   */
  private socialDirection(
    animal: Animal,
    base: { x: number; z: number },
    cohesionWeight: number,
  ): { x: number; z: number } {
    const spec = SPECIES[animal.species];
    if (spec.groupRadius <= 0) return base;
    const pos = animal.group.position;
    let x = base.x;
    let z = base.z;
    const centroid = this.groupCentroid(animal);
    if (centroid && cohesionWeight > 0) {
      const dx = centroid.x - pos.x;
      const dz = centroid.z - pos.z;
      const dist = Math.hypot(dx, dz);
      if (dist > spec.groupRadius) {
        const pull = cohesionWeight
          * clamp((dist - spec.groupRadius) / spec.groupRadius, 0, 1.6);
        x += (dx / dist) * pull;
        z += (dz / dist) * pull;
      }
    }
    for (const mate of this.groupMates(animal)) {
      const dx = pos.x - mate.group.position.x;
      const dz = pos.z - mate.group.position.z;
      const dist = Math.hypot(dx, dz);
      const personal = animal.species === 'porco' || animal.species === 'cabra' ? 1.9
        : animal.species === 'peixe' || animal.species === 'borboleta' ? 0.85
        : animal.species === 'lagarto' ? 1 : 1.25;
      if (dist > 0.01 && dist < personal) {
        const push = (1 - dist / personal) * 1.15;
        x += (dx / dist) * push;
        z += (dz / dist) * push;
      }
      if (mate.speed > 0.25 && dist < spec.groupRadius * 2.2) {
        x += Math.sin(mate.heading) * 0.16;
        z += Math.cos(mate.heading) * 0.16;
      }
    }
    const len = Math.hypot(x, z) || 1;
    return { x: x / len, z: z / len };
  }

  private ensurePopulation(
    playerPos: THREE.Vector3,
    camDir: THREE.Vector3,
  ): void {
    const alive = this.animals.filter(
      (a) => a.state !== 'morto' && a.state !== 'sumido',
    );
    const health = populationHealth(
      alive.map((a) => Math.hypot(
        a.group.position.x - playerPos.x,
        a.group.position.z - playerPos.z,
      )),
      this.animals.length,
    );
    if (!health.needsRepopulate) return;
    // População baixa: renasce quem estava sumido, perto e fora
    // da vista (carcaça em coleta não é ressuscitada).
    let revived = 0;
    for (const animal of this.animals) {
      if (health.alive + revived >= Math.ceil(this.animals.length * 0.7)) break;
      if (animal.state !== 'sumido') continue;
      this.recycle(animal, playerPos, camDir);
      if (animal.state !== 'sumido') revived++;
    }
    if (health.near70 > 0) return;
    // Nada a até 70 m: traz poucos dos mais distantes (fora da
    // vista ou atrás da câmera) para habitats na região.
    const far = alive
      // Com dono não é arrastado para perto do jogador (v24).
      .filter((a) => !a.bond
        && (a.state === 'pastar' || a.state === 'andar' || a.state === 'voar'))
      .map((a) => {
        const dx = a.group.position.x - playerPos.x;
        const dz = a.group.position.z - playerPos.z;
        const dist = Math.hypot(dx, dz);
        const dot = dist > 0 ? (dx * camDir.x + dz * camDir.z) / dist : 0;
        return { animal: a, dist, dot };
      })
      .filter((e) => e.dist > 70 || e.dot < 0)
      .sort((a, b) => b.dist - a.dist)
      .slice(0, 3);
    for (const entry of far) this.recycle(entry.animal, playerPos, camDir);
  }

  /** População inicial redistribuída pelos habitats (migração/reset). */
  private redistributePopulation(): void {
    const counters = new Map<Species, number>();
    const spotsBySpecies = new Map<Species, { x: number; z: number }[]>();
    for (const species of SPECIES_LIST) {
      spotsBySpecies.set(species, this.initialSpots(species));
    }
    for (const animal of this.animals) {
      const index = counters.get(animal.species) ?? 0;
      counters.set(animal.species, index + 1);
      const flying = (animal.species === 'gaivota' && index === 2)
        || animal.species === 'borboleta';
      animal.state = flying ? 'voar' : 'pastar';
      animal.flyHeight = animal.species === 'gaivota' && index === 2 ? 11
        : animal.species === 'borboleta' ? 1.15 : 0;
      animal.swimStamina = 1;
      animal.brushFactor = 1;
      animal.brushEffort = 0;
      this.resetPerception(animal);
      animal.trust = initialAnimalTrust(animal.bond);
      animal.timer = animal.species === 'gaivota' && index === 2 ? 20
        : animal.species === 'borboleta' ? 8 + animal.rng() * 6
        : 2 + animal.rng() * 5;
      animal.hp = SPECIES[animal.species].hp;
      animal.wounded = false;
      animal.carcassParts = [];
      this.clearRideAnimal(animal);
      this.restoreAliveVisual(animal);
      animal.group.visible = true;
      animal.speed = 0;
      animal.bank = 0;
      const point = spotsBySpecies.get(animal.species)?.[index];
      if (point) animal.group.position.set(point.x, 0, point.z);
      if (animal.species === 'gaivota' && index === 2) {
        animal.group.position.set(
          CONFIG.player.spawn.x - 18, 0, CONFIG.player.spawn.z - 38,
        );
        animal.heading = Math.PI / 2;
      }
      const rp = animal.group.position;
      const margin = animal.bond ? 0.55 : 0.1;
      if (animal.state !== 'voar'
        && !this.placementFree(animal, rp.x, rp.z, margin)) {
        const free = this.findFreeNear(
          animal, rp.x, rp.z, animal.bond ? 8 : 18, margin,
        );
        if (free) {
          rp.x = free.x;
          rp.z = free.z;
        }
      }
      this.placeOnGround(animal);
    }
  }

  private recycle(
    animal: Animal,
    playerPos: THREE.Vector3,
    camDir: THREE.Vector3,
  ): void {
    // Renasce/recicla perto do grupo quando dá (fora da vista e
    // longe do jogador): a vara/bando/cardume se recompõe em vez
    // de o bicho reaparecer sozinho do outro lado da ilha.
    let point: { x: number; z: number } | null = null;
    if (animal.bond) {
      // Com dono, renasce/recicla só perto da casa/pasto, com
      // folga de saída e fora da vista quando dá (v24).
      const bond = animal.bond;
      const candidates = [
        bond.spawn,
        ...Array.from({ length: 90 }, () => {
          const angle = animal.rng() * Math.PI * 2;
          const radius = 1.5 + animal.rng() * bond.radius * 0.82;
          return {
            x: bond.home.x + Math.cos(angle) * radius,
            z: bond.home.z + Math.sin(angle) * radius,
          };
        }),
      ];
      for (const candidate of candidates) {
        if (!this.habitatOk(animal.species, candidate.x, candidate.z, animal)) continue;
        if (!this.placementFree(animal, candidate.x, candidate.z, 0.45)) continue;
        const dist = Math.hypot(
          candidate.x - playerPos.x, candidate.z - playerPos.z,
        );
        if (dist < 18) continue;
        if (dist < 55) {
          tmpVec.set(
            candidate.x - playerPos.x, 0, candidate.z - playerPos.z,
          ).normalize();
          if (tmpVec.x * camDir.x + tmpVec.z * camDir.z > 0.25) continue;
        }
        point = candidate;
        break;
      }
      if (!point) {
        if (animal.state === 'sumido') {
          animal.respawnAt = Date.now() + 20_000;
        }
        return;
      }
    }
    const centroid = animal.bond ? null : this.groupCentroid(animal);
    if (centroid) {
      const spec = SPECIES[animal.species];
      for (let i = 0; i < 60 && !point; i++) {
        const angle = animal.rng() * Math.PI * 2;
        const radius = spec.groupRadius * (0.5 + animal.rng() * 0.9);
        const x = centroid.x + Math.cos(angle) * radius;
        const z = centroid.z + Math.sin(angle) * radius;
        if (!this.habitatOk(animal.species, x, z, animal)) continue;
        if (!this.placementFree(animal, x, z)) continue;
        const dist = Math.hypot(x - playerPos.x, z - playerPos.z);
        if (dist < 26) continue;
        if (dist < 60) {
          tmpVec.set(x - playerPos.x, 0, z - playerPos.z).normalize();
          if (tmpVec.x * camDir.x + tmpVec.z * camDir.z > 0.25) continue;
        }
        point = { x, z };
      }
    }
    point ??= this.habitatPoint(animal.species, playerPos, camDir, animal.rng, animal);
    if (!point) return;
    animal.group.position.set(point.x, 0, point.z);
    animal.hp = SPECIES[animal.species].hp;
    animal.wounded = false;
    animal.trust = Math.max(
      initialAnimalTrust(animal.bond), animal.trust * 0.55,
    );
    this.resetPerception(animal, true);
    animal.state = animal.species === 'borboleta' ? 'voar' : 'pastar';
    animal.flyHeight = animal.species === 'borboleta' ? 1.15 : 0;
    animal.swimStamina = 1;
    animal.brushFactor = 1;
    animal.brushEffort = 0;
    animal.timer = animal.species === 'borboleta'
      ? 8 + animal.rng() * 6 : 2 + animal.rng() * 5;
    animal.target = { ...point };
    animal.speed = 0;
    animal.bank = 0;
    animal.carcassParts = [];
    this.clearRideAnimal(animal);
    this.restoreAliveVisual(animal);
    animal.group.visible = true;
    this.resolveObstacleCollision(animal);
    this.separateAnimal(animal);
    this.placeOnGround(animal);
  }

  /** Direção de fuga da espécie (caranguejo/tartaruga: para a água). */
  private fleeDirection(animal: Animal, playerPos: THREE.Vector3): { x: number; z: number } {
    const pos = animal.group.position;
    // Susto de raio (v12): foge do ponto da queda, não do jogador.
    const scare = animal.scareUntil !== undefined
      && this.elapsed < animal.scareUntil;
    let dx = pos.x - (scare ? (animal.scareX ?? playerPos.x) : playerPos.x);
    let dz = pos.z - (scare ? (animal.scareZ ?? playerPos.z) : playerPos.z);
    const len = Math.hypot(dx, dz) || 1;
    dx /= len;
    dz /= len;
    const e = 2;
    const gx = terrainHeight(pos.x + e, pos.z) - terrainHeight(pos.x - e, pos.z);
    const gz = terrainHeight(pos.x, pos.z + e) - terrainHeight(pos.x, pos.z - e);
    const gl = Math.hypot(gx, gz);
    if (gl > 0.01) {
      if (animal.species === 'caranguejo' || animal.species === 'tartaruga'
        || animal.species === 'peixe' || animal.species === 'garca') {
        // Para a água / para o fundo: desce a altura do terreno.
        // No peixe isso é o que impede nadar para dentro da ilha
        // quando o jogador está do lado do mar.
        const weight = animal.species === 'peixe' ? 1.15 : 0.85;
        dx = dx * 0.45 + (-gx / gl) * weight;
        dz = dz * 0.45 + (-gz / gl) * weight;
      } else if (animal.species === 'porco' || animal.species === 'cabra'
        || animal.species === 'lagarto' || animal.species === 'borboleta') {
        // Para a mata/encosta: sobe para o interior, longe da
        // praia e da água — terrestre ruim de nado não foge
        // para o mar se houver terra.
        const weight = animal.species === 'cabra' ? 0.72 : 0.5;
        dx = dx * 0.8 + (gx / gl) * weight;
        dz = dz * 0.8 + (gz / gl) * weight;
      }
      const l2 = Math.hypot(dx, dz) || 1;
      dx /= l2;
      dz /= l2;
    }
    return { x: dx, z: dz };
  }

  /**
   * Movimento com rumo, habitat e passada coerentes: escolhe um
   * rumo válido olhando à frente (peixe vira antes da margem,
   * terrestre não atravessa encosta íngreme), gira o corpo com
   * taxa da espécie — caranguejo de lado, com a frente
   * perpendicular ao deslocamento — e avança a fase da passada
   * pela distância real percorrida, sem deslizar como peça rígida.
   */
  private moveAnimal(
    animal: Animal,
    dir: { x: number; z: number },
    speed: number,
    dt: number,
  ): number {
    if (dt <= 0) return 0;
    const pos = animal.group.position;
    const spec = SPECIES[animal.species];
    const flying = animal.state === 'voar';
    const currentSupport = flying
      ? { y: this.groundHeightAt(pos.x, pos.z), kind: 'solo' }
      : this.supportAt(animal.species, pos.x, pos.z, pos.y);
    const currentGround = currentSupport.y;
    const currentWater = animalWaterState(animal.species, currentGround);
    animal.waterState = flying ? 'voar' : currentWater.state;

    // Quem nada mal/não nada e caiu na água procura a margem:
    // sobe o gradiente do fundo em vez de usar o mar como atalho.
    let desiredDir = dir;
    if (!flying && (currentWater.state === 'nadar' || currentWater.state === 'flutuar')
      && (spec.swim === 'ruim' || spec.swim === 'nao_nada')) {
      const e = 2.2;
      const gx = terrainHeight(pos.x + e, pos.z) - terrainHeight(pos.x - e, pos.z);
      const gz = terrainHeight(pos.x, pos.z + e) - terrainHeight(pos.x, pos.z - e);
      const gl = Math.hypot(gx, gz);
      if (gl > 0.01) {
        const shoreWeight = animal.state === 'fugir' ? 0.95 : 1.35;
        const x = dir.x * 0.32 + (gx / gl) * shoreWeight;
        const z = dir.z * 0.32 + (gz / gl) * shoreWeight;
        const l = Math.hypot(x, z) || 1;
        desiredDir = { x: x / l, z: z / l };
      }
    }
    const desired = Math.atan2(desiredDir.x, desiredDir.z);
    const maxSlope = animal.species === 'cabra' ? 0.78
      : animal.species === 'lagarto' ? 0.8
      : animal.species === 'porco' ? 0.62
      : animal.species === 'tartaruga' ? 0.48
      : 0.58;
    const validAt = (x: number, z: number): boolean => {
      if (flying) return true;
      const h = terrainHeight(x, z);
      if (animal.species === 'peixe') {
        // Profundidade mínima dura, fugindo ou não: nunca sobre
        // areia/terra, nunca atravessando a costa; acompanha o
        // leito descendo até água funda legível (v8).
        return h < -0.85 && h > -7.0;
      }
      const support = this.supportAt(animal.species, x, z, pos.y);
      if (support.kind === 'solo'
        && terrainSlope(x, z) > maxSlope && h > -0.2) return false;
      // Parede de escavação: bicho não escala parede de fosso
      // (subida de chão escavado acima de ~2 fatias barra o
      // rumo; rampa rasa ele sobe) e andando normal não entra
      // de propósito em fosso fundo — fugindo, pode cair nele.
      const candidateGround = support.y;
      if (candidateGround - currentGround > 0.58) return false;
      if (support.kind !== 'solo') {
        // Calçada/praça/piso/ponte: pata pisa no topo (v24).
        // Pet/gado e quem foge atravessam; selvagem calmo não
        // ganha a vila como habitat só pela calçada.
        return !!animal.bond || isDomestic(animal.species)
          || animal.state === 'fugir' || animal.state === 'alerta'
          || currentSupport.kind !== 'solo'
          || this.habitatOk(animal.species, x, z, animal);
      }
      if (animal.state !== 'fugir' && animal.state !== 'alerta'
        && this.depressionAt(x, z) >= TRAP_DEPTH
        && this.depressionAt(pos.x, pos.z) < TRAP_DEPTH) {
        return false;
      }
      const depth = Math.max(0, -h);
      const inWater = currentWater.state === 'nadar'
        || currentWater.state === 'flutuar' || currentWater.state === 'vadear';
      if (inWater) {
        // Já na água: pode sair para o raso/terra e nadar ao
        // longo da margem, mas não mergulhar para o fundo sem
        // limite — principalmente quem nada mal.
        const maxDepth = spec.swim === 'bom' ? 2.6
          : spec.swim === 'flutua' ? 2.2
          : Math.max(currentWater.depth + 0.28, spec.wadeDepth + 0.55);
        if (depth > maxDepth) return false;
      } else if (depth > spec.wadeDepth + 0.08) {
        // Em terra, entrar fundo só fugindo/assustado; andando
        // normal o bicho contorna a margem. A pontuação abaixo
        // ainda prefere terra firme quando há desvio.
        if (animal.state !== 'fugir' && animal.state !== 'alerta') return false;
        if (spec.swim === 'nao_nada' && depth > 0.75) return false;
        if (spec.swim === 'ruim' && depth > 1.7) return false;
      }
      if (this.habitatOk(animal.species, x, z, animal)) return true;
      // Fora do habitat preferido ainda pode atravessar/fugir,
      // dentro de limites físicos da espécie.
      if (animal.species === 'caranguejo') {
        return h > -0.75 && h < 1.35 && coastMetrics(x, z).sandiness > 0.18;
      }
      if (animal.species === 'tartaruga') {
        return h > -1.1 && h < 2.2 && coastMetrics(x, z).sandiness > 0.2;
      }
      if (isFlyingBird(animal.species)) {
        return h > -1.4 && h < 3.6;
      }
      if (animal.species === 'lagarto') return h > -0.65 && h < 13.9;
      return h > -1.7 && h < 14.2;
    };

    const bodyRadius = spec.bodyRadius * animal.scale;
    const feetAt = (x: number, z: number) => animal.species === 'peixe'
      ? pos.y - spec.bodyHeight * animal.scale
      : flying
        ? (isFlyingBird(animal.species)
          ? animal.flyY
          : this.groundHeightAt(x, z) + animal.flyHeight - 0.22)
        : this.supportAt(animal.species, x, z, pos.y).y;
    // Corpo vizinho também é sólido no rumo (v7): fugindo em
    // grupo ninguém atravessa o companheiro.
    const bodyObstacles: AnimalObstacle[] = this.otherBodies(
      animal, pos.x, pos.z, 6,
    ).map((body) => ({
      x: body.x, z: body.z, radius: body.radius,
      centerY: body.feetY + body.height / 2,
      verticalRadius: Math.max(0.18, body.height / 2),
    }));
    const pathClear = (x: number, z: number): boolean => !animalPathBlocked(
      { x: pos.x, z: pos.z }, { x, z }, bodyRadius,
      [
        ...this.nearbyObstacles((pos.x + x) / 2, (pos.z + z) / 2, 4.2, animal.species),
        ...bodyObstacles,
      ],
      feetAt(x, z), this.animalBodyHeight(animal),
    );
    const brushAt = (x: number, z: number): number => {
      if (flying || animal.species === 'peixe') return 1;
      const support = this.supportAt(animal.species, x, z, pos.y);
      if (support.kind !== 'solo') return 1;
      const zoneFactor = animalBrushFactorAt(
        this.nearbyBrush(x, z), x, z, support.y,
      );
      const sensitivity = animal.species === 'caranguejo' ? 0.55
        : animal.species === 'lagarto' ? 0.5
        : animal.species === 'tartaruga' ? 0.85
        : isFlyingBird(animal.species) ? 0.8
        : 1;
      return 1 - (1 - zoneFactor) * sensitivity;
    };

    const lookahead = clamp(speed * 0.55, 1, 3);
    let bestHeading: number | null = null;
    let bestScore = -Infinity;
    const offsets = [0, 0.28, -0.28, 0.55, -0.55, 0.85, -0.85,
      1.2, -1.2, 1.6, -1.6, 2.1, -2.1];
    for (const offset of offsets) {
      const heading = desired + offset;
      const sx = Math.sin(heading);
      const sz = Math.cos(heading);
      const nearX = pos.x + sx * Math.min(lookahead, 1.15);
      const nearZ = pos.z + sz * Math.min(lookahead, 1.15);
      const farX = pos.x + sx * lookahead;
      const farZ = pos.z + sz * lookahead;
      if (!validAt(nearX, nearZ) || !validAt(farX, farZ)) continue;
      // Tronco, pedra média/grande/matacão e estrutura são
      // sólidos: rumo que cruza o colisor nem entra na disputa.
      if (!pathClear(nearX, nearZ) || !pathClear(farX, farZ)) continue;
      let score = Math.cos(offset) * 2.2 - Math.abs(offset) * 0.14;
      // Lado de desvio estável: contorna o obstáculo sem tremer
      // alternando esquerda/direita a cada quadro.
      if (Math.abs(offset) > 0.2) score += Math.sign(offset) === animal.avoidSide ? 0.08 : -0.03;
      if (animal.species === 'peixe') {
        score += clamp(-terrainHeight(farX, farZ), 0, 2.4) * 0.45;
      } else if (!flying) {
        const farSupport = this.supportAt(
          animal.species, farX, farZ, pos.y,
        );
        if (farSupport.kind === 'solo') {
          score -= terrainSlope(farX, farZ) * 0.75;
        }
        if (!this.habitatOk(animal.species, farX, farZ, animal)) score -= 0.35;
        // Arbusto segura: fugindo, prefere contornar se o desvio
        // for curto; sem desvio, atravessa devagar e com esforço.
        const brush = brushAt(farX, farZ);
        score -= (1 - brush) * (animal.state === 'fugir' ? 2.4 : 1.15);
        const depth = Math.max(0, -terrainHeight(farX, farZ));
        if (depth > spec.wadeDepth) {
          const waterPenalty = spec.swim === 'bom' ? 0.25
            : spec.swim === 'flutua' ? 0.7
            : spec.swim === 'ruim' ? 2.6 : 4.2;
          score -= waterPenalty * clamp(depth - spec.wadeDepth, 0, 1.6);
          if (currentWater.state === 'nadar' || currentWater.state === 'flutuar') {
            // Já nadando, raso à frente vale muito: é a saída.
            score += clamp(currentWater.depth - depth, 0, 1.5) * 1.5;
          }
        }
      } else if (animal.species === 'borboleta') {
        // Borboleta fica sobre a flora/terra, sem cruzar o mar.
        if (terrainHeight(farX, farZ) < 0.1) score -= 2.2;
      }
      if (score > bestScore) {
        bestScore = score;
        bestHeading = heading;
      }
    }
    if (bestHeading === null) {
      // Cercado por pedra/tronco/margem: freia, desliza para
      // fora do colisor e gira para o lado de desvio dele.
      this.resolveObstacleCollision(animal);
      this.separateAnimal(animal);
      animal.speed = lerp(animal.speed, 0, Math.min(1, dt * 8));
      animal.heading += dt * 1.7 * animal.avoidSide;
      animal.brushFactor = brushAt(pos.x, pos.z);
      animal.brushEffort = 1 - animal.brushFactor;
      return 0;
    }
    if (Math.abs(this.angleDelta(desired, bestHeading)) > 0.45) {
      animal.avoidSide = this.angleDelta(desired, bestHeading) >= 0 ? 1 : -1;
    }

    let targetFacing = bestHeading;
    if (animal.species === 'caranguejo') {
      const options = [bestHeading + Math.PI / 2, bestHeading - Math.PI / 2];
      targetFacing = Math.abs(this.angleDelta(options[0], animal.heading))
        <= Math.abs(this.angleDelta(options[1], animal.heading))
        ? options[0] : options[1];
      animal.side = this.angleDelta(bestHeading, targetFacing) >= 0 ? 1 : -1;
    }
    const turn = this.angleDelta(animal.heading, targetFacing);
    const swimming = currentWater.state === 'nadar' || currentWater.state === 'flutuar';
    const turnRate = (animal.species === 'tartaruga' ? 1.15
      : flying && (isFlyingBird(animal.species))
        ? (animal.state === 'fugir' || animal.identified ? 2.3 : 1.55)
      : animal.species === 'porco' || animal.species === 'cabra' ? 2.5
      : animal.species === 'peixe' ? 3.4
      : animal.species === 'borboleta' ? 4.2
      : animal.species === 'lagarto' ? 3.6
      : 3.1) * (swimming && spec.swim !== 'bom' ? 0.62 : 1);
    const burden = animal.carryingPlayer
      ? (RIDEABLE[animal.species]?.burdenFactor ?? 1) : 1;
    const appliedTurn = clamp(
      turn, -turnRate * (animal.carryingPlayer ? 0.78 : 1) * dt,
      turnRate * (animal.carryingPlayer ? 0.78 : 1) * dt,
    );
    animal.heading += appliedTurn;
    animal.bank = lerp(
      animal.bank,
      flying ? clamp(-appliedTurn / Math.max(dt, 0.001) * 0.22, -0.55, 0.55) : 0,
      Math.min(1, dt * 4),
    );

    // Velocidade real: alinhamento, arbusto e água mandam.
    // Quem nada mal cansa; o fôlego volta em terra.
    if (swimming && (spec.swim === 'ruim' || spec.swim === 'nao_nada')) {
      animal.swimStamina = clamp(
        animal.swimStamina - dt * (spec.swim === 'ruim' ? 0.055 : 0.09),
        0, 1,
      );
    } else if (currentWater.state === 'terra') {
      animal.swimStamina = clamp(animal.swimStamina + dt * 0.2, 0, 1);
    }
    const staminaFactor = swimming && (spec.swim === 'ruim' || spec.swim === 'nao_nada')
      ? 0.5 + animal.swimStamina * 0.5
      : 1;
    animal.brushFactor = brushAt(pos.x, pos.z);
    animal.brushEffort = lerp(
      animal.brushEffort, 1 - animal.brushFactor, Math.min(1, dt * 6),
    );
    const velocityHeading = animal.species === 'caranguejo'
      ? animal.heading - animal.side * Math.PI / 2
      : animal.heading;
    const alignment = Math.cos(velocityHeading - bestHeading);
    const targetSpeed = speed * clamp(alignment, 0.18, 1)
      * burden
      * animal.brushFactor
      * (flying ? 1 : currentWater.speedFactor)
      * staminaFactor;
    animal.speed = lerp(animal.speed, targetSpeed, Math.min(1, dt * 5));

    // Avanço em subpassos varridos: nenhum quadro atravessa
    // tronco/pedra, mesmo fugindo rápido. Se o rumo direto
    // fechar, desliza ao redor do colisor.
    const wanted = animal.speed * dt;
    const steps = Math.max(1, Math.ceil(wanted / Math.max(0.08, bodyRadius * 0.45)));
    let traveled = 0;
    for (let step = 0; step < steps; step++) {
      const stepDistance = wanted / steps;
      let moved = false;
      for (const slide of [0, 0.45, -0.45, 0.9, -0.9]) {
        const heading = velocityHeading + slide * animal.avoidSide;
        const nx = pos.x + Math.sin(heading) * stepDistance;
        const nz = pos.z + Math.cos(heading) * stepDistance;
        if (!validAt(nx, nz)) continue;
        // Avanço varrido compartilhado com a simulação: mesmo
        // fugindo contra casa/porto/construção, o corpo desliza
        // ao redor e nunca entra no colisor (Camada 6 · v2).
        const advanced = advanceAnimalBody(
          pos, heading, stepDistance, bodyRadius, feetAt(nx, nz),
          [
            ...this.nearbyObstacles(
              (pos.x + nx) / 2, (pos.z + nz) / 2, 4.2, animal.species,
            ),
            ...bodyObstacles,
          ],
          this.animalBodyHeight(animal),
        );
        const movedDist = Math.hypot(
          advanced.x - pos.x, advanced.z - pos.z,
        );
        if (movedDist < stepDistance * 0.08) continue;
        if (!validAt(advanced.x, advanced.z)) continue;
        pos.x = advanced.x;
        pos.z = advanced.z;
        traveled += movedDist;
        moved = true;
        break;
      }
      if (!moved) {
        animal.speed = lerp(animal.speed, 0, Math.min(1, dt * 8));
        break;
      }
      if (this.resolveObstacleCollision(animal)) {
        // Encostou: o próximo rumo contorna pelo lado estável.
        animal.speed *= 0.82;
      }
      this.separateAnimal(animal);
    }
    const fleeBlend = smoothstep(spec.walkSpeed, spec.fleeSpeed, animal.speed);
    // v22/v23: cachorro/gato/onça correndo têm passada longa de
    // galope — a fase acompanha a distância sem vibrar a
    // perna a 10 Hz nem deslizar com passada de andar.
    const stride = animal.species === 'cachorro'
      ? lerp(0.75, 2.6, fleeBlend)
      : animal.species === 'gato' ? lerp(0.45, 1.8, fleeBlend)
      : animal.species === 'onca' ? lerp(0.85, 2.55, fleeBlend)
      : animal.species === 'porco' ? lerp(0.68, 1.08, fleeBlend)
      : animal.species === 'cabra' ? lerp(0.62, 1.05, fleeBlend)
      : animal.species === 'tartaruga' ? 0.42
      : animal.species === 'caranguejo' ? 0.3
      : animal.species === 'lagarto' ? lerp(0.34, 0.58, fleeBlend)
      : isFlyingBird(animal.species)
        ? (flying ? 2.5 : 0.4)
      : animal.species === 'borboleta' ? 0.5
      : 0.58;
    animal.phase += (traveled / (stride * animal.scale)) * Math.PI * 2;
    return traveled;
  }

  // --- Colisão e subida em bicho maior (v11) -------------------------------

  /** Estado da montaria para resources (som/balanço) e bancada. */
  get rideState(): {
    species: Species; balance: number; shake: number;
    speed: number; state: AnimalState;
  } | null {
    if (!this.rideAnimal) return null;
    return {
      species: this.rideAnimal.species,
      balance: this.rideBalance,
      shake: this.rideAnimal.rideShake,
      speed: this.rideAnimal.speed,
      state: this.rideAnimal.state,
    };
  }

  /** Estado dos hostis e do tato para bancada/estatística (v11). */
  /** Bichos vivos para a percepção dos moradores (v11). */
  private perceivedPool: Array<{
    x: number; z: number; species: string;
    hostile: boolean; attacking: boolean; fleeing: boolean;
    speed: number; heading: number; agitated: boolean;
  }> = [];

  perceivedAnimals(): Array<{
    x: number; z: number; species: string;
    hostile: boolean; attacking: boolean; fleeing: boolean;
    speed: number; heading: number; agitated: boolean;
  }> {
    // Pool reaproveitado (v13): percepção dos moradores lê todo
    // quadro sem alocar filter/map novos; consumo é imediato.
    let count = 0;
    for (const a of this.animals) {
      if (a.state === 'morto' || a.state === 'sumido'
        || a.species === 'peixe') continue;
      let entry = this.perceivedPool[count];
      if (!entry) {
        entry = {
          x: 0, z: 0, species: '',
          hostile: false, attacking: false, fleeing: false,
          speed: 0, heading: 0, agitated: false,
        };
        this.perceivedPool.push(entry);
      }
      entry.x = a.group.position.x;
      entry.z = a.group.position.z;
      entry.species = a.species;
      entry.hostile = hostileProfile(a.species) !== null;
      entry.attacking = a.state === 'atacar' || a.aggressionT > 0;
      entry.fleeing = a.state === 'fugir';
      // Comportamento real para a percepção do morador (v32):
      // hostil calmo longe não dispara fuga como hostil vindo.
      entry.speed = a.speed;
      entry.heading = a.heading;
      entry.agitated = a.state === 'alerta' || a.state === 'atacar'
        || a.aggressionT > 0 || a.alertPose > 0.65;
      count++;
    }
    this.perceivedPool.length = count;
    return this.perceivedPool;
  }

  hostileState(): Array<Record<string, unknown>> {
    return this.animals
      .filter((a) => hostileProfile(a.species)
        || a.touchingPlayer || a.singed > 0)
      .map((a) => ({
        species: a.species,
        state: a.state,
        hp: Number(a.hp.toFixed(2)),
        identified: a.identified,
        aggressionT: Number(a.aggressionT.toFixed(2)),
        attackPhase: a.attackPhase,
        touching: a.touchingPlayer,
        singed: Number(a.singed.toFixed(2)),
        x: Number(a.group.position.x.toFixed(1)),
        z: Number(a.group.position.z.toFixed(1)),
      }));
  }

  /**
   * Bancada v11: traz um hostil para a frente do jogador, já
   * identificado, para close e simulação de ataque/defesa.
   */
  benchPlaceHostile(
    species: Species,
    playerPos: THREE.Vector3,
    camDir: THREE.Vector3,
    distance = 7,
  ): Record<string, unknown> | null {
    const animal = this.animals.find((a) => a.species === species
      && a.state !== 'morto' && a.state !== 'sumido');
    if (!animal) return null;
    const dir = tmpVec.set(camDir.x, 0, camDir.z);
    if (dir.lengthSq() < 0.001) dir.set(0, 0, -1);
    dir.normalize();
    animal.group.position.set(
      playerPos.x + dir.x * distance, 0, playerPos.z + dir.z * distance,
    );
    animal.heading = Math.atan2(-dir.x, -dir.z);
    animal.gazeHeading = animal.heading;
    animal.gazeTarget = animal.heading;
    animal.hp = SPECIES[species].hp;
    animal.wounded = false;
    animal.singed = 0;
    animal.material.color.setHex(0xffffff);
    animal.material.emissive.setHex(0x000000);
    animal.identified = true;
    animal.suspicion = animal.temperament.threshold;
    animal.hostileCalmT = 0;
    animal.streamAwake = true;
    animal.group.visible = true;
    this.placeOnGround(animal, 0, true);
    this.enterAggression(animal);
    return {
      species,
      x: animal.group.position.x,
      y: animal.group.position.y,
      z: animal.group.position.z,
      view: {
        x: playerPos.x, y: playerPos.y, z: playerPos.z,
        yaw: Math.atan2(-dir.x, -dir.z), pitch: -0.1,
      },
    };
  }

  /**
   * Colisores dos bichos para o jogador: corpo sólido de verdade.
   * Bicho maior tem folga de escalada no topo (pular entra sobre
   * o dorso, andar no chão bate na lateral); bicho menor barra
   * até o topo do corpo; ave voando/peixe são esfera no corpo,
   * sem parede invisível no chão embaixo deles. Cache reusado:
   * os objetos são os mesmos, só posição/raio/topo mudam.
   */
  animalCollidersForPlayer(): CircleCollider[] {
    if (this.animalColliders.length !== this.animals.length) {
      this.animalColliders = this.animals.map(() => ({
        x: 0, z: 0, radius: 0, topY: -999,
      }));
    }
    for (let i = 0; i < this.animals.length; i++) {
      const animal = this.animals[i];
      const collider = this.animalColliders[i];
      const pos = animal.group.position;
      collider.x = pos.x;
      collider.z = pos.z;
      if (animal.state === 'morto' || animal.state === 'sumido'
        || animal.species === 'borboleta') {
        collider.radius = 0;
        collider.topY = -999;
        collider.centerY = undefined;
        collider.verticalRadius = undefined;
        continue;
      }
      const spec = SPECIES[animal.species];
      const ride = RIDEABLE[animal.species];
      collider.radius = ride
        ? Math.max(
          ride.halfWidth * animal.scale,
          spec.bodyRadius * animal.scale * 0.94,
        )
        : spec.bodyRadius * animal.scale;
      if (animal.state === 'voar' || animal.species === 'peixe') {
        const top = animalBodyTopOffset(animal.species) * animal.scale;
        collider.centerY = this.animalFeetY(animal) + top / 2;
        collider.verticalRadius = Math.max(0.16, top / 2);
        collider.topY = undefined;
      } else if (ride) {
        collider.centerY = undefined;
        collider.verticalRadius = undefined;
        collider.topY = pos.y
          + (ride.backHeight - ride.climbAllowance) * animal.scale;
      } else {
        collider.centerY = undefined;
        collider.verticalRadius = undefined;
        collider.topY = pos.y
          + animalBodyTopOffset(animal.species) * animal.scale;
      }
    }
    return this.animalColliders;
  }

  /**
   * Plataforma móvel: o dorso elíptico de porco/cabra/tartaruga.
   * Só apoia quem já está perto do topo (pousando do pulo ou
   * subindo de pedra/encosta) — andar contra a lateral continua
   * barrado pelo colisor, sem teleporte para cima.
   */
  animalPlatformHeightAt(
    x: number, z: number, feetY: number,
  ): number | null {
    let best: number | null = null;
    for (const animal of this.animals) {
      if (!isRideable(animal.species)) continue;
      if (animal.state === 'morto' || animal.state === 'sumido'
        || animal.state === 'preso' || animal.state === 'voar'
        || animal.state === 'nadar') continue;
      if (animal.waterState === 'nadar'
        || animal.waterState === 'flutuar') continue;
      const pos = animal.group.position;
      if (Math.hypot(pos.x - x, pos.z - z) > 2.2) continue;
      const support = animalBackSupport(
        animal.species, animal.scale,
        { x: pos.x, y: pos.y, z: pos.z, heading: animal.heading },
        { x, z },
      );
      if (!support) continue;
      if (support.topY > feetY + 0.68) continue;
      if (best === null || support.topY > best) best = support.topY;
    }
    return best;
  }

  private rideSupportOf(
    animal: Animal, playerPos: THREE.Vector3,
  ): ReturnType<typeof animalBackSupport> {
    const pos = animal.group.position;
    return animalBackSupport(
      animal.species, animal.scale,
      { x: pos.x, y: pos.y, z: pos.z, heading: animal.heading },
      playerPos,
    );
  }

  private clearRideAnimal(animal: Animal): void {
    animal.carryingPlayer = false;
    animal.rideShake = 0;
    if (this.rideAnimal === animal) this.rideAnimal = null;
  }

  private mountAnimal(animal: Animal, playerPos: THREE.Vector3): void {
    this.rideAnimal = animal;
    animal.carryingPlayer = true;
    this.rideBalance = initialRideBalance(
      animal.species, animal.temperament,
    );
    this.rideT = 0;
    this.rideReactionAt = rideReactionDelay(
      animal.species, animal.temperament,
    );
    this.rideShakeT = 0;
    this.rideShakeCooldown = 0;
    animal.rideShake = 0;
    // Peso no dorso é percebido pelo tato, fora do cone de
    // visão — mas a resposta é do indivíduo: reação com o
    // atraso dele, grupo avisado com atraso de cada um.
    animal.identified = true;
    animal.suspicion = animal.temperament.threshold;
    animal.distractedT = 0;
    animal.vigilanceT = Math.max(animal.vigilanceT, 2.4);
    animal.alertPose = Math.max(animal.alertPose, 0.7);
    animal.reactionT = this.rideReactionAt;
    animal.gazeTarget = Math.atan2(
      playerPos.x - animal.group.position.x,
      playerPos.z - animal.group.position.z,
    );
    this.alertGroup(animal, 1.2);
    sounds.rideMount(animal.species, animal.group.position);
    animal.soundState = 'alerta';
    animal.soundAt = this.elapsed;
    this.ridePrevAnimal = {
      x: animal.group.position.x,
      z: animal.group.position.z,
      heading: animal.heading,
    };
    this.cb.popup(
      `Você subiu no ${this.sexLabel(animal).toLowerCase()}`,
      animal.species,
    );
  }

  private detachRide(
    playerPos: THREE.Vector3,
    reason: 'saiu' | 'pulou' | 'derrubou' | 'bicho',
  ): void {
    const animal = this.rideAnimal;
    if (!animal) return;
    const support = this.rideSupportOf(animal, playerPos);
    if (reason === 'derrubou') {
      // Disparou/sacudiu e derruba para o lado: sai da elipse
      // do dorso com um empurrão, cai no chão ao lado do bicho.
      const ride = RIDEABLE[animal.species];
      const local = rideLocalOffset(
        {
          x: animal.group.position.x,
          z: animal.group.position.z,
          heading: animal.heading,
        },
        playerPos,
      );
      const side = local.x >= 0 ? 1 : -1;
      const thrown = carriedRidePoint(
        {
          x: side * ((ride?.halfWidth ?? 0.45) * animal.scale + 0.62),
          z: clamp(local.z, -0.5, 0.5),
        },
        {
          x: animal.group.position.x,
          z: animal.group.position.z,
          heading: animal.heading,
        },
      );
      playerPos.x = thrown.x;
      playerPos.z = thrown.z;
      playerPos.y = (support?.topY ?? animal.group.position.y + 1)
        + CONFIG.player.eyeHeight + 0.14;
      this.rideCooldown = 1.15;
    } else if (reason === 'saiu') {
      this.rideCooldown = 0.35;
    } else if (reason === 'bicho') {
      this.rideCooldown = 0.8;
    } else {
      this.rideCooldown = 0.25;
    }
    if (reason !== 'pulou') {
      sounds.rideFall(animal.species, animal.group.position);
    }
    this.clearRideAnimal(animal);
  }

  /**
   * Começo do quadro da montaria: valida quem está em cima
   * (saiu da elipse, pulou, bicho morreu/prendeu/entrou na
   * água), agenda sacudida pelo temperamento e detecta pouso
   * novo sobre dorso maior. O transporte em si fecha o quadro,
   * depois de o bicho andar/virar.
   */
  private beginRideFrame(dt: number, playerPos: THREE.Vector3): void {
    this.rideCooldown = Math.max(0, this.rideCooldown - dt);
    const feetY = playerPos.y - CONFIG.player.eyeHeight;
    this.playerMoveSpeed = this.ridePrevPlayer && dt > 0
      ? Math.hypot(
        playerPos.x - this.ridePrevPlayer.x,
        playerPos.z - this.ridePrevPlayer.z,
      ) / dt
      : 0;
    this.lastPlayerBody = { x: playerPos.x, z: playerPos.z, feetY };

    const animal = this.rideAnimal;
    if (animal) {
      const support = this.rideSupportOf(animal, playerPos);
      if (animal.state === 'morto' || animal.state === 'sumido'
        || animal.state === 'preso' || animal.state === 'voar'
        || animal.state === 'nadar'
        || animal.waterState === 'nadar'
        || animal.waterState === 'flutuar') {
        this.detachRide(playerPos, 'bicho');
      } else if (!support) {
        this.detachRide(playerPos, 'saiu');
      } else if (feetY > support.topY + 0.34) {
        this.detachRide(playerPos, 'pulou');
      } else if (feetY < support.topY - 0.26) {
        this.detachRide(playerPos, 'saiu');
      } else {
        this.rideT += dt;
        // Peso continua percebido: se a fuga cumpriu e o
        // episódio zerou, o corpo sente de novo e responde
        // outra vez — ninguém esquece gente em cima.
        animal.identified = true;
        animal.suspicion = Math.max(
          animal.suspicion, animal.temperament.threshold,
        );
        animal.distractedT = 0;
        const fleeing = animal.fleeDistance > 0 && animal.fleeT > 0;
        if (!fleeing && animal.reactionT === null
          && this.rideT >= this.rideReactionAt) {
          animal.reactionT = Math.max(
            0.14, this.rideReactionAt * 0.45,
          );
        }
        // Sacudida em rajadas: começa com a reação, repete
        // conforme o temperamento (arisco mais seguido).
        this.rideShakeCooldown -= dt;
        this.rideShakeT -= dt;
        const ride = RIDEABLE[animal.species];
        if (this.rideT >= this.rideReactionAt
          && this.rideShakeCooldown <= 0) {
          this.rideShakeT = animal.species === 'tartaruga' ? 0.55 : 0.42;
          this.rideShakeDuration = this.rideShakeT;
          this.rideShakeCooldown = lerp(
            1.55, 0.78, animal.temperament.reaction,
          ) + animal.rng() * 0.35;
          sounds.rideWeight(
            animal.species, animal.group.position,
            ride?.shakeStrength ?? 0.7,
          );
          animal.soundState = 'fuga';
          animal.soundAt = this.elapsed;
        }
        if (this.rideShakeT > 0 && this.rideShakeDuration > 0) {
          const t = 1 - this.rideShakeT / this.rideShakeDuration;
          animal.rideShake = Math.sin(Math.PI * clamp(t, 0, 1))
            * (ride?.shakeStrength ?? 0.7);
        } else {
          animal.rideShake = Math.max(0, animal.rideShake - dt * 4);
        }
        this.ridePrevAnimal = {
          x: animal.group.position.x,
          z: animal.group.position.z,
          heading: animal.heading,
        };
        return;
      }
    }

    if (this.rideCooldown > 0) return;
    // Pouso sobre dorso maior: pé perto do topo, dentro da
    // elipse. Andar no chão ao lado nunca monta — o colisor
    // mantém o centro fora da elipse e o pé longe do topo.
    let best: Animal | null = null;
    let bestNorm = Infinity;
    for (const candidate of this.animals) {
      if (!isRideable(candidate.species)) continue;
      if (candidate.state === 'morto' || candidate.state === 'sumido'
        || candidate.state === 'preso' || candidate.state === 'voar'
        || candidate.state === 'nadar') continue;
      if (candidate.waterState === 'nadar'
        || candidate.waterState === 'flutuar') continue;
      const pos = candidate.group.position;
      if (Math.hypot(pos.x - playerPos.x, pos.z - playerPos.z) > 2.2) {
        continue;
      }
      const support = this.rideSupportOf(candidate, playerPos);
      if (!support) continue;
      if (feetY < support.topY - 0.18
        || feetY > support.topY + 0.3) continue;
      if (support.norm < bestNorm) {
        bestNorm = support.norm;
        best = candidate;
      }
    }
    if (best) this.mountAnimal(best, playerPos);
  }

  /**
   * Fim do quadro: quem está em cima acompanha o bicho —
   * deslocamento local preservado através de andar e virar,
   * olho no topo do dorso com o balanço da passada/sacudida.
   * Equilíbrio drena com velocidade, curva, sacudida, borda do
   * dorso e andar sobre ele; acabou, o bicho derruba.
   */
  private finishRideFrame(dt: number, playerPos: THREE.Vector3): void {
    const animal = this.rideAnimal;
    if (animal && dt > 0) {
      const local = rideLocalOffset(this.ridePrevAnimal, playerPos);
      const carried = carriedRidePoint(local, {
        x: animal.group.position.x,
        z: animal.group.position.z,
        heading: animal.heading,
      });
      playerPos.x = carried.x;
      playerPos.z = carried.z;
      const support = this.rideSupportOf(animal, playerPos);
      if (!support) {
        this.detachRide(playerPos, 'saiu');
      } else {
        const turnRate = this.angleDelta(
          this.ridePrevAnimal.heading, animal.heading,
        ) / dt;
        const step = stepRideBalance(
          animal.species, animal.temperament, this.rideBalance,
          {
            speed: animal.speed,
            turnRate,
            shake: animal.rideShake,
            offsetNorm: support.norm,
            playerMoveSpeed: this.playerMoveSpeed,
          },
          dt,
        );
        this.rideBalance = step.balance;
        const bob = Math.sin(animal.phase) * 0.018
          * clamp(animal.speed / 3, 0, 1)
          + Math.sin(this.elapsed * 31 + animal.rideShakePhase)
            * 0.035 * animal.rideShake;
        playerPos.y = support.topY + CONFIG.player.eyeHeight + bob;
        if (step.throwOff) this.detachRide(playerPos, 'derrubou');
      }
    }
    this.resolvePlayerAnimalOverlap(playerPos);
    this.ridePrevPlayer = {
      x: playerPos.x, y: playerPos.y, z: playerPos.z,
    };
    this.lastPlayerBody = {
      x: playerPos.x, z: playerPos.z,
      feetY: playerPos.y - CONFIG.player.eyeHeight,
    };
  }

  /**
   * Rede de segurança do corpo sólido: se um bicho encostou no
   * jogador (separação empurrou, pouso sobre bicho menor, ave
   * baixa), ninguém fica dentro de ninguém — o jogador desliza
   * para fora do corpo e cai ao lado. Quem está montado é a
   * exceção: o dorso é apoio, não sobreposição.
   */
  private resolvePlayerAnimalOverlap(playerPos: THREE.Vector3): void {
    const feetY = playerPos.y - CONFIG.player.eyeHeight;
    for (const animal of this.animals) {
      if (animal === this.rideAnimal) continue;
      if (animal.state === 'morto' || animal.state === 'sumido'
        || animal.species === 'borboleta') continue;
      const pos = animal.group.position;
      const top = this.animalFeetY(animal)
        + animalBodyTopOffset(animal.species) * animal.scale;
      if (feetY >= top - 0.03) continue;
      if (feetY + 1.7 <= this.animalFeetY(animal) + 0.05) continue;
      const radius = SPECIES[animal.species].bodyRadius * animal.scale
        + 0.35;
      let dx = playerPos.x - pos.x;
      let dz = playerPos.z - pos.z;
      let dist = Math.hypot(dx, dz);
      if (dist >= radius) continue;
      if (dist < 0.001) {
        dx = Math.sin(animal.heading + Math.PI / 2);
        dz = Math.cos(animal.heading + Math.PI / 2);
        dist = 1;
      }
      playerPos.x = pos.x + (dx / dist) * radius;
      playerPos.z = pos.z + (dz / dist) * radius;
    }
  }

  update(
    dt: number,
    playerPos: THREE.Vector3,
    camDir: THREE.Vector3,
    playerSpeed: number,
  ): void {
    this.elapsed += dt;
    this.beginRideFrame(dt, playerPos);
    this.updateDigParticles(dt);
    this.updateBuriedFalls(dt);
    // Rebrota: de tempos em tempos a cor da terra mexida é
    // refeita — o verde volta por horas de jogo, sem apagar a
    // forma do monte/buraco (só onde tinha textura de grama).
    this.regrowthCheckT -= dt;
    if (this.regrowthCheckT <= 0) {
      this.regrowthCheckT = 18;
      if ((this.earth.digCount > 0 || this.earth.moundCount > 0)
        && this.gameHours - this.lastRegrowthHours > 0.4
        && this.regrowthQueue.length === 0) {
        this.lastRegrowthHours = this.gameHours;
        // Em vez de deformar a ilha inteira num quadro, enfileira
        // cada buraco/monte e refaz a cor em fatias (v4).
        for (let i = 0; i < this.earth.digCount; i++) {
          if (this.earth.digDepth[i] > 0.005) {
            this.regrowthQueue.push({
              x: this.earth.digX[i], z: this.earth.digZ[i],
              radius: this.earth.digR[i] + 1.5,
            });
          }
        }
        for (let i = 0; i < this.earth.moundCount; i++) {
          if (this.earth.moundH[i] > 0.005) {
            this.regrowthQueue.push({
              x: this.earth.moundX[i], z: this.earth.moundZ[i],
              radius: this.earth.moundR[i] + 1.5,
            });
          }
        }
      }
    }
    for (let i = 0; i < 2 && this.regrowthQueue.length > 0; i++) {
      this.deform(this.regrowthQueue.shift());
    }
    // Ciclo do dia (v15): noite recolhe ave e borboleta e
    // acalma porco/cabra; fuga continua fuga (sobrevivência).
    const night = sunState(hourOfDay(this.gameHours)).night;
    const now = Date.now();
    // Ilha nunca vazia: a cada poucos segundos confere se a
    // população viva basta e se há bicho por perto; se não,
    // repovoa fora da vista, mas perto, nos habitats.
    this.populationCheckT -= dt;
    if (this.populationCheckT <= 0) {
      this.populationCheckT = 4;
      this.ensurePopulation(playerPos, camDir);
    }
    // Mesas colocadas e estruturas desmontadas mudam os
    // colisores dinâmicos: grade refeita de tempos em tempos.
    this.environmentRefreshT -= dt;
    if (this.environmentRefreshT <= 0 && this.dynamicObstacles) {
      this.environmentRefreshT = 0.35;
      this.rebuildEnvironmentGrid();
    }
    for (let animalIndex = 0; animalIndex < this.animals.length; animalIndex++) {
      const animal = this.animals[animalIndex];
      const spec = SPECIES[animal.species];
      const pos = animal.group.position;
      const distPlayer = Math.hypot(pos.x - playerPos.x, pos.z - playerPos.z);

      if (animal.flashT > 0) {
        animal.flashT -= dt;
        animal.material.emissive.setHex(
          animal.flashT > 0 ? 0x7a1a10
            : animal.singed > 0 ? 0x2a1408 : 0x000000,
        );
        animal.imported?.setFlash(animal.flashT > 0, animal.singed);
      }

      if (animal.state === 'sumido') {
        if (now >= animal.respawnAt) this.recycle(animal, playerPos, camDir);
        continue;
      }
      if (animal.state === 'morto') {
        // Carcaça sem apoio cai para o fundo onde pousar.
        this.placeOnGround(animal, dt);
        if (now >= animal.expiresAt) {
          animal.state = 'sumido';
          animal.group.visible = false;
          animal.respawnAt = now + (240 + animal.rng() * 180) * 1000;
          this.cb.save();
        }
        continue;
      }
      // Streaming do bicho: fora do raio ele dorme — sem
      // simulação, sem desenho, posição guardada no registro.
      // O raio acompanha o clima (108/116 m limpo, menos na
      // chuva), sempre além do que a condição deixa ler.
      // Preso no fosso e carcaça nunca dormem: são alteração do
      // jogador e voltam exatamente como ficaram.
      if (animal.state !== 'preso') {
        if (animal.streamAwake === false
          && distPlayer > 108 * this.weatherStreamScale) {
          animal.group.visible = false;
          continue;
        }
        if (distPlayer > 116 * this.weatherStreamScale) {
          animal.streamAwake = false;
          animal.group.visible = false;
          continue;
        }
        animal.streamAwake = true;
      }
      // Longe demais de verdade: recicla para habitat fora da
      // vista (como nuvem), sem exilar a população.
      if (distPlayer > 154 && animal.state !== 'preso') {
        this.recycle(animal, playerPos, camDir);
        continue;
      }
      // Câmera lenta longe (v17): perto (< 35 m) ou urgente, o
      // dt é o do quadro intacto — percepção/fuga idênticas.
      // Longe, pensa 10/5/2,5×/s com o dt acumulado do intervalo.
      if (!this.simScheduler
        || this.simScheduler.dist.length !== this.animals.length) {
        this.simScheduler = new SimScheduler(this.animals.length);
      }
      const urgent = animal.carryingPlayer
        || animal.aggressionT > 0 || distPlayer < 3.2
        || animal.identified || animal.reactionT !== null
        || animal.state === 'preso' || animal.state === 'fugir'
        || animal.airborne
        // Ave com o jogador se aproximando reage em tempo real,
        // inclusive em voo (v20): nada de esperar o tick longe.
        || ((isFlyingBird(animal.species))
          && distPlayer < spec.visionRange * 1.8);
      const simDt = this.simScheduler.tick(
        animalIndex, dt, distPlayer, urgent,
      );
      if (simDt === 0) continue;
      const dtTick = simDt;
      animal.interactionCooldownT = Math.max(
        0, animal.interactionCooldownT - dtTick,
      );
      // Som de bicho só em mudança de estado (v24): alerta ao
      // entrar em alerta, fuga ao começar a fugir/levantar voo
      // fugindo, fosso ao cair preso. Nada de vocalização solta.
      {
        const fleeingNow = animal.fleeDistance > 0 && animal.fleeT > 0;
        const soundKey = animal.state === 'preso' ? 'fosso'
          : animal.state === 'atacar' ? 'alerta'
          : fleeingNow ? 'fuga'
          : animal.state === 'alerta' ? 'alerta'
          : 'calmo';
        if (soundKey !== animal.soundState) {
          const cooled = this.elapsed - (animal.soundAt ?? -99) > 2.5;
          if (soundKey !== 'calmo' && cooled && distPlayer < 70) {
            sounds.animal(animal.species, soundKey, pos);
            animal.soundAt = this.elapsed;
          }
          animal.soundState = soundKey;
        }
      }

      // Fosso: bicho pequeno sobre escavação funda cai e fica
      // preso onde caiu — vale poço ou trincheira, pela
      // profundidade real sob os pés.
      const holeDepth = this.depressionAt(pos.x, pos.z);
      if (spec.trappable && animal.state !== 'preso' && !animal.airborne
        && holeDepth >= TRAP_DEPTH) {
        animal.state = 'preso';
        this.cb.discover('fosso');
        this.cb.popup(`${this.sexLabel(animal)} preso no fosso!`, animal.species);
      }
      if (animal.state === 'preso') {
        if (holeDepth < TRAP_DEPTH) {
          animal.state = 'fugir';
          animal.identified = true;
          animal.reactionT = null;
          this.startFlee(animal);
          animal.suspicion = animal.temperament.threshold;
        } else {
          // Tenta sair pulando, sem conseguir; olha para o jogador.
          animal.phase += dtTick * 6;
          animal.heading = Math.atan2(playerPos.x - pos.x, playerPos.z - pos.z);
          this.placeOnGround(animal, dtTick);
          if (!animal.airborne) pos.y += Math.abs(Math.sin(animal.phase)) * 0.22;
          this.animateAnimal(animal, dtTick, 0);
          continue;
        }
      }

      // Detalhe de perna/pinça/barbatana só de perto: longe fica
      // a silhueta do corpo/asa/cauda, sem pesar em draw calls.
      // Com visual importado, NUNCA: era isto que religava as
      // pernas/rabo procedurais por cima do modelo (v20, defeito
      // do Thiago — "tocos" em volta de todos os bichos).
      const detailVisible = !animal.imported
        && distPlayer < this.animalDetailDistance;
      if (animal.detailVisible !== detailVisible) {
        animal.detailVisible = detailVisible;
        for (const part of animal.detailParts) part.visible = detailVisible;
      }
      // Bicho terrestre longe demais: além da distância do menu
      // (160 m no padrão) é meia dúzia de pixels na névoa leve —
      // o grupo inteiro sai do desenho (ave voando fica, é
      // silhueta no céu, até dormir no streaming).
      if (animal.state !== 'voar') {
        animal.group.visible = distPlayer < this.animalDrawDistance;
      }
      // Rede de segurança do peixe: se algo o colocou raso demais
      // (save antigo, empurrão), volta para água funda perto.
      if (animal.species === 'peixe' && terrainHeight(pos.x, pos.z) > -0.85) {
        const point = this.habitatPoint('peixe', playerPos, camDir, animal.rng, animal);
        if (point) {
          pos.x = point.x;
          pos.z = point.z;
          this.placeOnGround(animal, 0, true);
        }
      }
      // Percepção como processo: olhar dirigido só com o
      // jogador na periferia do campo de visão; ouvido/alarme
      // é alerta genérico sem mirada. `fleeing` é compromisso
      // próprio do bicho, sem sincronia com o jogador.
      // Rede de segurança: ninguém fica dentro de tronco,
      // pedra ou copa — nem quem nasceu/reciclou encostado,
      // nem ave descendo para pousar sobre um colisor.
      if (this.resolveObstacleCollision(animal)
        || this.separateAnimal(animal)) {
        this.placeOnGround(animal, 0, true);
      }
      // Tato antes da percepção: encostar é estímulo do corpo,
      // mesmo com o jogador fora do campo de visão.
      const touch = this.updateTouch(
        animal, dtTick, playerPos, playerSpeed, distPlayer,
      );
      const perception = this.updatePerception(
        animal, dtTick, playerPos, playerSpeed, distPlayer,
      );
      let fleeing = perception.fleeing;
      if (animal.interactionT > 0) {
        // Interação calma não vira fuga só porque o jogador
        // está perto olhando; correr/encostar firme/ferir cancela.
        if (animal.wounded || playerSpeed > 6 || touch?.firm) {
          animal.interactionT = 0;
          animal.interactionMode = null;
        } else {
          fleeing = false;
          animal.identified = false;
          animal.reactionT = null;
          animal.suspicion = Math.min(
            animal.suspicion, animal.temperament.threshold * 0.4,
          );
        }
      }
      // Hostilidade depois de perceber: quem identificou (ou
      // foi encostado/ferido) pode trocar a fuga pelo ataque.
      const hostile = hostileProfile(animal.species);
      if (hostile && animal.state !== 'voar') {
        const decision = this.hostileDecisionFor(
          animal, distPlayer, playerSpeed, !!touch?.firm, night,
        );
        if (decision === 'atacar'
          && this.playerReachable(animal, playerPos)) {
          this.enterAggression(animal);
          fleeing = false;
        } else if (decision === 'fugir' && animal.aggressionT > 0) {
          this.breakAggression(animal, true);
          fleeing = true;
        }
      }
      if (animal.aggressionT > 0) {
        this.updateAggression(animal, dtTick, playerPos, distPlayer);
        continue;
      }
      if (!fleeing && this.updateInteraction(
        animal, dtTick, playerPos, distPlayer,
      )) continue;
      const visualAlert = !fleeing && animal.state !== 'voar'
        && (animal.identified
          || (perception.inView
            && animal.suspicion > animal.temperament.threshold * 0.3));
      const alerted = visualAlert
        || (!fleeing && animal.state !== 'voar' && perception.genericAlert);

      if (animal.species === 'borboleta') {
        // Borboleta recolhe à noite, escondida na flora.
        animal.group.visible = !night;
      }
      if (isFlyingBird(animal.species)
        || animal.species === 'borboleta') {
        if (night && !fleeing && animal.species !== 'borboleta'
          && animal.state === 'voar') {
          // Ave recolhe: para de circular e procura pouso.
          animal.timer = Math.min(animal.timer, 0);
        }
        if (animal.state !== 'voar' && fleeing) {
          animal.state = 'voar';
          animal.timer = 7 + animal.rng() * 6;
          animal.flyHeight = Math.max(animal.flyHeight, 0.4);
          animal.flyY = pos.y;
          animal.flyRefY = terrainHeight(pos.x, pos.z);
          animal.flyVy = 0;
        }
        if (animal.state === 'voar') {
          animal.timer -= dtTick;
          const dir = this.fleeDirection(animal, playerPos);
          // Circula subindo, depois procura praia longe para pousar.
          // Sem susto (jogador longe), circula a costa devagar em
          // vez de fugir em linha reta até sumir no horizonte.
          const calm = !fleeing && !animal.identified;
          // Circular é voo calmo: identificou o jogador, a rota
          // muda na hora para longe dele, em curva legível —
          // nada de continuar o círculo como se não tivesse visto.
          const circling = animal.species !== 'borboleta'
            && animal.timer > 3 && calm;
          let moveDir = circling
            ? { x: dir.x * 0.4 - dir.z * 0.9, z: dir.z * 0.4 + dir.x * 0.9 }
            : dir;
          if (animal.species === 'borboleta') {
            // Voo baixo e errático sobre a flora: alvo muda de
            // tempos em tempos, fugindo só acelera e sobe um fio.
            if (animal.timer <= 0) {
              const centroid = this.groupCentroid(animal);
              const base = centroid ?? pos;
              const a = animal.rng() * Math.PI * 2;
              const r = 3 + animal.rng() * 8;
              animal.target = {
                x: base.x + Math.cos(a) * r,
                z: base.z + Math.sin(a) * r,
              };
              animal.timer = 5 + animal.rng() * 6;
            }
            const dx = animal.target.x - pos.x;
            const dz = animal.target.z - pos.z;
            const l = Math.hypot(dx, dz) || 1;
            const flutter = Math.sin(this.elapsed * 2.3 + animal.phase) * 0.55;
            moveDir = {
              x: dx / l - (dz / l) * flutter,
              z: dz / l + (dx / l) * flutter,
            };
            const ml = Math.hypot(moveDir.x, moveDir.z) || 1;
            moveDir = { x: moveDir.x / ml, z: moveDir.z / ml };
          } else if (calm && animal.timer > 14) {
            // Voo inicial de sinal de vida: cruza a vista do
            // spawn em linha, longe e alto, antes de circular.
            moveDir = { x: Math.sin(animal.heading), z: Math.cos(animal.heading) };
          } else if (calm && animal.species === 'papagaio') {
            // Papagaio com dono circula a casa dele (v24).
            const home = animal.bond?.home ?? { x: 0, z: 34 };
            const dx = pos.x - home.x;
            const dz = pos.z - home.z;
            const ring = Math.hypot(dx, dz) || 1;
            const radial = (ring - (animal.bond?.radius ?? 24) * 0.78) / 12;
            moveDir = {
              x: dz / ring - (dx / ring) * radial,
              z: -dx / ring - (dz / ring) * radial,
            };
            const l = Math.hypot(moveDir.x, moveDir.z) || 1;
            moveDir = { x: moveDir.x / l, z: moveDir.z / l };
          } else if (calm) {
            const ring = Math.hypot(pos.x, pos.z) || 1;
            const tx = pos.z / ring;
            const tz = -pos.x / ring;
            const radial = (ring - 74) / 40;
            moveDir = {
              x: tx - (pos.x / ring) * radial,
              z: tz - (pos.z / ring) * radial,
            };
            const l = Math.hypot(moveDir.x, moveDir.z) || 1;
            moveDir = { x: moveDir.x / l, z: moveDir.z / l };
          }
          const flySpeed = animal.species === 'borboleta'
            ? (fleeing ? spec.fleeSpeed : spec.walkSpeed)
            : calm ? 4.6 : spec.fleeSpeed;
          const traveled = this.moveAnimal(
            animal,
            this.socialDirection(animal, moveDir, calm ? 0.35 : 0),
            flySpeed, dtTick,
          );
          if (fleeing) {
            animal.fleeDistance = Math.max(0, animal.fleeDistance - traveled);
          }
          // Altitude de voo livre (v20): absoluta, referenciada
          // ao terreno original suavizado — buraco e monte não
          // movem a ave. Cruzeiro com térmica, fuga sobe,
          // pouso desce até o chão de verdade do lugar.
          // Não pousa perto do jogador: continua alto (vida no
          // céu) e só desce com a praia livre.
          if (animal.species === 'borboleta') {
            const targetH = (fleeing ? 2 : 1.15)
              + Math.sin(this.elapsed * 1.9 + animal.phase) * 0.35;
            animal.flyHeight = lerp(
              animal.flyHeight, targetH, Math.min(1, dtTick * 0.9),
            );
          } else {
            animal.flyRefY = stepFlightReference(
              animal.flyRefY, terrainHeight(pos.x, pos.z), dtTick,
            );
            const landing = animal.timer <= 0 && calm;
            const targetY = landing
              ? this.groundHeightAt(pos.x, pos.z)
              : flightCruiseAltitude(
                animal.flyRefY,
                fleeing || animal.identified ? 11.5 : 8.5,
                this.elapsed * 0.35 + animal.phase,
              );
            const stepped = stepFlightAltitude(
              animal.flyY, targetY, dtTick,
              fleeing ? 3.4 : 2.4, landing ? 1.6 : 1.9,
            );
            animal.flyY = stepped.y;
            animal.flyVy = stepped.vy;
            animal.flyHeight = Math.max(
              0, animal.flyY - this.groundHeightAt(pos.x, pos.z),
            );
          }
          if (animal.species !== 'borboleta' && animal.timer <= 0
            && animal.flyHeight < 0.6
            && this.habitatOk(animal.species, pos.x, pos.z, animal) && distPlayer > 18) {
            animal.state = 'pastar';
            animal.flyHeight = 0;
            animal.flyVy = 0;
            animal.timer = 3 + animal.rng() * 5;
          } else if (animal.species !== 'borboleta' && animal.timer <= -6) {
            if (distPlayer < 85) {
              animal.timer = 9 + animal.rng() * 5;
            } else {
              this.recycle(animal, playerPos, camDir);
              continue;
            }
          }
          // Descer não pode enfiar a ave na copa/pedra: resolve
          // na nova altura antes de assentar o corpo.
          this.resolveObstacleCollision(animal);
          this.separateAnimal(animal);
          this.placeOnGround(animal, dtTick);
          this.animateAnimal(animal, dtTick, animal.speed);
          continue;
        }
      }

      const waterNow = animalWaterState(
        animal.species,
        this.supportAt(animal.species, pos.x, pos.z, pos.y).y,
      );
      if (!fleeing && animal.species !== 'peixe'
        && (waterNow.state === 'nadar' || waterNow.state === 'flutuar')) {
        // Caiu na água: nada/flutua procurando a margem, sem
        // andar no fundo. Quem sabe nadar sai com calma; quem
        // nada mal debate-se e cansa até encostar no raso.
        animal.state = 'nadar';
        const e = 2.2;
        const gx = terrainHeight(pos.x + e, pos.z) - terrainHeight(pos.x - e, pos.z);
        const gz = terrainHeight(pos.x, pos.z + e) - terrainHeight(pos.x, pos.z - e);
        const gl = Math.hypot(gx, gz) || 1;
        const centroid = this.groupCentroid(animal);
        let dir = { x: gx / gl, z: gz / gl };
        if (centroid && spec.swim === 'bom') {
          const dx = centroid.x - pos.x;
          const dz = centroid.z - pos.z;
          const l = Math.hypot(dx, dz) || 1;
          dir = {
            x: dir.x * 0.55 + (dx / l) * 0.45,
            z: dir.z * 0.55 + (dz / l) * 0.45,
          };
          const dl = Math.hypot(dir.x, dir.z) || 1;
          dir = { x: dir.x / dl, z: dir.z / dl };
        }
        const swimSpeed = spec.swim === 'bom' ? spec.walkSpeed * 1.5
          : spec.swim === 'flutua' ? spec.walkSpeed
          : spec.fleeSpeed * 0.72;
        this.moveAnimal(animal, dir, swimSpeed, dtTick);
        this.placeOnGround(animal, dtTick);
        this.animateAnimal(animal, dtTick, animal.speed);
        continue;
      }
      if (animal.state === 'nadar') {
        animal.state = 'pastar';
        animal.timer = Math.max(animal.timer, 2.5);
      }

      if (!fleeing && animal.touchBackT > 0) {
        // Afastou pelo tato: recua de lado olhando quem encostou,
        // sem virar fuga — encostada devagar em bicho calmo não
        // dispara a debandada.
        animal.state = 'alerta';
        const dir = this.fleeDirection(animal, playerPos);
        this.moveAnimal(
          animal, dir, spec.walkSpeed * 1.45, dtTick,
        );
        this.placeOnGround(animal, dtTick);
        this.animateAnimal(animal, dtTick, animal.speed);
        continue;
      }
      if (fleeing) {
        animal.state = waterNow.state === 'nadar' || waterNow.state === 'flutuar'
          ? 'nadar' : 'fugir';
        // Com gente em cima, foge para a frente do corpo (o
        // peso está no dorso, não num ponto do chão): rumo
        // atual misturado ao desvio da água/mata de sempre.
        const baseDir = this.fleeDirection(animal, playerPos);
        const dir = animal.carryingPlayer
          ? (() => {
            const x = Math.sin(animal.heading) * 1.15 + baseDir.x * 0.45;
            const z = Math.cos(animal.heading) * 1.15 + baseDir.z * 0.45;
            const l = Math.hypot(x, z) || 1;
            return { x: x / l, z: z / l };
          })()
          : baseDir;
        const speed = spec.fleeSpeed * (animal.wounded ? 1.12 : 1);
        // Fugindo junto, sem colar um no outro. A distância
        // realmente percorrida (arbusto/água/obstáculo seguram)
        // consome o compromisso da fuga dele.
        const traveled = this.moveAnimal(
          animal, this.socialDirection(animal, dir, 0.18), speed, dtTick,
        );
        animal.fleeDistance = Math.max(0, animal.fleeDistance - traveled);
        this.placeOnGround(animal, dtTick);
        this.animateAnimal(animal, dtTick, animal.speed);
        continue;
      }

      if (alerted) {
        // Alerta visual: para de pastar, levanta a cabeça e vira
        // o corpo para olhar o jogador que está na periferia do
        // olhar. Alerta genérico (ouvido/alarme, jogador fora do
        // cone): congela tenso olhando ao redor, sem virar o
        // corpo nem a cabeça para o jogador.
        animal.state = 'alerta';
        if (visualAlert && !animal.carryingPlayer) {
          const bearing = Math.atan2(playerPos.x - pos.x, playerPos.z - pos.z);
          const bodyTurn = this.angleDelta(animal.heading, bearing);
          const headReach = animal.species === 'caranguejo' ? 0.55 : 1.05;
          if (Math.abs(bodyTurn) > headReach) {
            const turnRate = (animal.species === 'tartaruga' ? 0.75
              : animal.species === 'caranguejo' ? 1.5 : 1.65)
              * (0.7 + animal.temperament.reaction * 0.6);
            animal.heading += clamp(bodyTurn, -turnRate * dtTick, turnRate * dtTick);
          }
        }
        const calmBacking = visualAlert && !animal.carryingPlayer
          && !animal.identified
          && animal.temperament.reaction < 0.55
          && distPlayer < spec.visionRange * 0.55
          && playerSpeed < 6;
        if (animal.carryingPlayer) {
          // Sentiu o peso e ainda está no atraso de resposta:
          // sai andando assustado com o passageiro em cima,
          // antes de sacudir/disparar — não congela debaixo dele.
          const dir = {
            x: Math.sin(animal.heading), z: Math.cos(animal.heading),
          };
          this.moveAnimal(
            animal, dir,
            spec.walkSpeed * (animal.species === 'tartaruga' ? 1.15 : 0.8),
            dtTick,
          );
        } else if (calmBacking) {
          const dir = this.fleeDirection(animal, playerPos);
          this.moveAnimal(animal, dir, spec.walkSpeed * 0.5, dtTick);
        } else {
          animal.speed = lerp(animal.speed, 0, Math.min(1, dtTick * 7));
          animal.phase += dtTick * 2.2;
        }
        this.placeOnGround(animal, dtTick);
        this.animateAnimal(animal, dtTick, animal.speed);
        continue;
      }
      if (animal.state === 'alerta' || animal.state === 'fugir') {
        // Acalmou: volta a pastar olhando ao redor, sem apagar a
        // suspeita de uma vez (ela esfria na percepção).
        animal.state = 'pastar';
        animal.timer = Math.max(animal.timer, 2.5);
        animal.vigilanceT = Math.max(animal.vigilanceT, 1.8);
      }

      // Vida normal: pastar parado, andar com o grupo. Quem
      // ficou para trás volta para a vara/bando/cardume; o alvo
      // de andar é um lugar ao redor do centro do grupo, não um
      // ponto qualquer do habitat — bicho prefere os seus.
      // Cachorro doméstico: calmo e com gente perto, acompanha
      // a alguns metros, abanando — sem colar nem fugir.
      const distHome = animal.bond
        ? Math.hypot(pos.x - animal.bond.home.x, pos.z - animal.bond.home.z)
        : 0;
      const playerNearHome = !animal.bond
        || Math.hypot(
          playerPos.x - animal.bond.home.x,
          playerPos.z - animal.bond.home.z,
        ) <= animal.bond.radius + 4;
      if (animal.species === 'cachorro' && !animal.wounded
        && playerNearHome
        && distPlayer > 3.2 && distPlayer < 15) {
        animal.state = 'andar';
        animal.target = {
          x: playerPos.x + Math.sin(this.elapsed * 0.4 + animal.phase) * 2.6,
          z: playerPos.z + Math.cos(this.elapsed * 0.4 + animal.phase) * 2.6,
        };
        if (animal.bond) {
          animal.target = clampPointToBondHome(
            animal.bond, animal.target, 1,
          );
        }
        animal.timer = Math.max(animal.timer, 2);
      } else if (animal.bond && distHome > animal.bond.radius) {
        // Fugiu ou foi empurrado para longe: a vida normal
        // volta para a casa/pasto do dono.
        animal.state = 'andar';
        animal.target = { ...animal.bond.spawn };
        animal.timer = Math.max(animal.timer, 6);
      }
      const centroid = this.groupCentroid(animal);
      const groupDist = centroid
        ? Math.hypot(centroid.x - pos.x, centroid.z - pos.z)
        : 0;
      animal.timer -= dtTick;
      if (animal.state === 'pastar' && centroid
        && groupDist > spec.groupRadius * 1.7) {
        animal.state = 'andar';
        animal.timer = Math.max(animal.timer, 5);
      }
      if (animal.timer <= 0) {
        if (animal.state === 'pastar') {
          animal.state = 'andar';
          if (animal.bond) {
            const a = animal.rng() * Math.PI * 2;
            const r = animal.bond.radius * (0.22 + animal.rng() * 0.58);
            animal.target = clampPointToBondHome(animal.bond, {
              x: animal.bond.home.x + Math.cos(a) * r,
              z: animal.bond.home.z + Math.sin(a) * r,
            }, 1);
          } else if (centroid) {
            const a = animal.index * 2.4 + animal.rng() * 1.6;
            const r = spec.groupRadius * (0.35 + animal.rng() * 0.6);
            animal.target = {
              x: centroid.x + Math.cos(a) * r,
              z: centroid.z + Math.sin(a) * r,
            };
          } else {
            const a = animal.rng() * Math.PI * 2;
            const r = 4 + animal.rng() * 10;
            animal.target = { x: pos.x + Math.cos(a) * r, z: pos.z + Math.sin(a) * r };
          }
          animal.timer = 6 + animal.rng() * 6;
        } else {
          animal.state = 'pastar';
          animal.timer = 3 + animal.rng() * 6;
          if (animal.suspicion < animal.temperament.threshold * 0.3) {
            animal.wounded = false;
          }
        }
      }
      if (animal.state === 'andar') {
        const dx = animal.target.x - pos.x;
        const dz = animal.target.z - pos.z;
        if (Math.hypot(dx, dz) < 0.7) {
          animal.state = 'pastar';
          animal.timer = 3 + animal.rng() * 6;
        } else {
          const len = Math.hypot(dx, dz);
          const dir = this.socialDirection(
            animal, { x: dx / len, z: dz / len }, 0.85,
          );
          // Atrasado do grupo anda mais rápido para alcançar.
          const catchUp = centroid && groupDist > spec.groupRadius * 1.7 ? 1.45 : 1;
          // Porco e cabra menos ativos à noite (andam devagar,
          // pastam mais); os outros mantêm o ritmo.
          const nightPace = night
            && (animal.species === 'porco' || animal.species === 'cabra')
            ? 0.5 : 1;
          this.moveAnimal(
            animal, dir, spec.walkSpeed * catchUp * nightPace * this.seasonActivity, dtTick,
          );
        }
        this.placeOnGround(animal, dtTick);
        this.animateAnimal(animal, dtTick, animal.speed);
      } else {
        animal.phase += dtTick * 1.6;
        this.placeOnGround(animal, dtTick);
        this.animateAnimal(animal, dtTick, 0);
      }
    }
    this.finishRideFrame(dt, playerPos);
  }
  /**
   * Animação procedural por espécie, presa à passada real:
   * pernas alternando em ciclo coerente com a velocidade, corpo
   * balançando e cabeça acompanhando. Porco anda em sequência
   * lateral pastando e trota em pares diagonais fugindo;
   * caranguejo anda de lado com as patas em sequência; tartaruga
   * tem passada lenta e pesada; gaivota bate asa e plana; peixe
   * ondula corpo e cauda.
   */
  private animateAnimal(animal: Animal, dt: number, speed: number): void {
    const p = animal.parts;
    if (animal.imported && animal.state !== 'morto') {
      const spec = SPECIES[animal.species];
      animal.imported.update(dt, {
        speed: animal.speed,
        walkSpeed: spec.walkSpeed,
        fleeSpeed: spec.fleeSpeed,
        state: animal.state,
        alert: animal.alertPose,
        distracted: animal.distractedT > 0,
        flying: animal.state === 'voar',
        swimming: animal.waterState === 'nadar'
          || animal.waterState === 'flutuar',
        phase: animal.phase,
        elapsed: this.elapsed,
      });
    }
    if (dt <= 0) animal.speed = speed;
    else if (speed <= 0.05) animal.speed = lerp(animal.speed, 0, Math.min(1, dt * 6));
    const moving = animal.speed > 0.05 && animal.state !== 'morto';
    const phase = animal.phase;
    const fleeBlend = smoothstep(
      SPECIES[animal.species].walkSpeed,
      SPECIES[animal.species].fleeSpeed,
      animal.speed,
    );
    // Olhar em relação ao corpo e postura de alerta: cabeça
    // levantada virando para o perigo, corpo tenso, pinça/asa
    // prontas — o jogador lê que foi percebido antes da fuga.
    const gazeOffset = clamp(
      this.angleDelta(animal.heading, animal.gazeHeading), -1.2, 1.2,
    );
    const alert = animal.state === 'morto' ? 0 : animal.alertPose;
    const distracted = animal.distractedT > 0 && alert < 0.35;
    const effort = animal.brushEffort;
    const swimming = animal.waterState === 'nadar'
      || animal.waterState === 'flutuar';
    const legSwing = (name: string, offset: number, amplitude: number) => {
      const leg = p[name];
      if (!leg) return;
      leg.rotation.x = moving ? Math.sin(phase + offset) * amplitude : 0;
      leg.position.y = (leg.userData.baseY as number | undefined) ?? leg.position.y;
      if (leg.userData.baseY === undefined) leg.userData.baseY = leg.position.y;
      leg.position.y = (leg.userData.baseY as number)
        + (moving ? Math.max(0, Math.cos(phase + offset)) * amplitude * 0.045 : 0);
    };

    if (animal.species === 'porco') {
      const amp = lerp(0.48, 0.72, fleeBlend) * (1 + effort * 0.35 + (swimming ? 0.45 : 0));
      // Andar: sequência lateral. Trote: pares diagonais.
      const walkOffsets = { legFL: 0, legBR: Math.PI / 2, legFR: Math.PI, legBL: Math.PI * 1.5 };
      const trotOffsets = { legFL: 0, legBR: 0, legFR: Math.PI, legBL: Math.PI };
      for (const name of Object.keys(walkOffsets) as Array<keyof typeof walkOffsets>) {
        legSwing(name, lerp(walkOffsets[name], trotOffsets[name], fleeBlend), amp);
      }
      if (p.body) {
        p.body.position.y = moving
          ? Math.abs(Math.sin(phase + fleeBlend * Math.PI / 2)) * lerp(0.025, 0.06, fleeBlend)
          : Math.sin(this.elapsed * 1.5 + phase) * 0.008;
        p.body.rotation.z = moving ? Math.sin(phase) * lerp(0.045, 0.015, fleeBlend) : 0;
        p.body.rotation.x = (moving ? Math.sin(phase * 2) * 0.025 * fleeBlend : 0)
          - alert * 0.045 + effort * 0.12
          + (swimming ? Math.sin(phase) * 0.06 : 0);
        p.body.scale.set(1 + alert * 0.025, 1 - alert * 0.035, 1);
      }
      if (p.head) {
        const graze = animal.state === 'pastar' && distracted
          ? Math.max(0, Math.sin(this.elapsed * 0.85 + phase)) * 0.42
          : animal.state === 'pastar' && alert < 0.25
            ? Math.max(0, Math.sin(this.elapsed * 0.85 + phase)) * 0.2
            : 0;
        p.head.rotation.y = gazeOffset * (1 - fleeBlend * 0.65);
        p.head.rotation.x = graze - alert * 0.14
          + (moving ? Math.sin(phase + 0.7) * lerp(0.07, 0.13, fleeBlend) : 0);
        p.head.position.y = 0.72 - graze * 0.22 + alert * 0.07
          + (moving ? Math.sin(phase * 2 + 0.5) * 0.018 : 0);
        p.head.position.z = 0.62 + graze * 0.12 + alert * 0.03;
      }
      if (p.tail) p.tail.rotation.y = Math.sin(this.elapsed * 3.2 + phase) * (moving ? 0.45 : 0.25);
    } else if (animal.species === 'tartaruga') {
      const amp = lerp(0.34, 0.48, fleeBlend) * (1 + effort * 0.3 + (swimming ? 0.5 : 0));
      legSwing('legFL', 0, amp);
      legSwing('legBR', 0.25, amp);
      legSwing('legFR', Math.PI, amp);
      legSwing('legBL', Math.PI + 0.25, amp);
      if (p.body) {
        p.body.position.y = moving ? Math.abs(Math.sin(phase)) * 0.018 : 0;
        p.body.rotation.z = moving ? Math.sin(phase) * 0.055 : 0;
        p.body.rotation.x = moving ? Math.sin(phase * 2) * 0.018 : 0;
      }
      if (p.head) {
        const graze = animal.state === 'pastar' && distracted
          ? Math.max(0, Math.sin(this.elapsed * 0.7 + phase)) * 0.3
          : 0;
        p.head.rotation.y = gazeOffset * 0.9;
        p.head.rotation.x = graze - alert * 0.18
          + (moving ? Math.sin(phase + 0.5) * 0.08 : 0);
        p.head.position.z = 0.55 + alert * 0.09
          + (moving ? Math.sin(phase) * 0.035 : graze * 0.08);
        p.head.position.y = 0.27 - graze * 0.1 + alert * 0.06;
      }
    } else if (animal.species === 'caranguejo') {
      for (const sideName of ['legL', 'legR'] as const) {
        for (let i = 0; i < 3; i++) {
          const leg = p[`${sideName}${i}`];
          if (!leg) continue;
          const offset = i * (Math.PI * 2 / 3) + (sideName === 'legR' ? Math.PI / 3 : 0);
          leg.rotation.y = moving ? Math.sin(phase + offset) * (0.22 + effort * 0.16 + (swimming ? 0.18 : 0)) : 0;
          leg.rotation.z = moving ? Math.max(0, Math.cos(phase + offset)) * 0.12 : 0;
        }
      }
      const raised = animal.state === 'fugir' ? 0.55 : 0.1 + alert * 0.48;
      for (const [name, side] of [['clawL', -1], ['clawR', 1]] as const) {
        const claw = p[name];
        if (!claw) continue;
        claw.rotation.x = -raised + Math.sin(this.elapsed * 2.4 + phase + side) * 0.07;
        claw.rotation.y = side * (0.12 + raised * 0.25);
      }
      if (p.body) {
        p.body.position.y = moving ? Math.abs(Math.sin(phase * 1.5)) * 0.025 : Math.sin(this.elapsed * 1.8 + phase) * 0.006;
        p.body.rotation.z = moving ? Math.sin(phase) * 0.05 : 0;
        p.body.rotation.y = gazeOffset * 0.45
          + (moving ? Math.sin(phase * 0.5) * 0.04 : 0);
        p.body.rotation.x = -alert * 0.12;
      }
    } else if (isFlyingBird(animal.species)) {
      // Postura de voo (v10): corpo deitado na horizontal,
      // pescoço/cabeça na linha do corpo e patas para trás.
      // flightPose transiciona com taxa limitada: decolando
      // deita, pousando volta a ficar em pé, sem teleporte.
      animal.flightPose = stepFlightPose(
        animal.flightPose, animal.state === 'voar', dt,
      );
      const pose = smoothstep(0, 1, animal.flightPose);
      const garca = animal.species === 'garca';
      legSwing('legL', 0, garca ? 0.5 : 0.62);
      legSwing('legR', Math.PI, garca ? 0.5 : 0.62);
      // Patas estendidas para trás em voo (garça: pernas
      // longas passando da cauda, como na vida real); no chão
      // voltam para baixo para pousar e andar.
      const legTrail = garca ? 1.32 : 1.38;
      for (const name of ['legL', 'legR']) {
        const leg = p[name];
        if (leg) leg.rotation.x = lerp(leg.rotation.x, legTrail, pose);
      }
      if (p.body) {
        p.body.position.y = (moving && animal.state !== 'voar'
          ? Math.abs(Math.sin(phase)) * 0.03
          : Math.sin(this.elapsed * 1.7 + phase) * 0.008) * (1 - pose);
        p.body.rotation.z = moving && animal.state !== 'voar'
          ? Math.sin(phase) * 0.09 * (1 - pose) : 0;
        // Corpo nivela na horizontal do voo: peito para a
        // frente, cauda atrás, sem a inclinação de quem está
        // em pé sobre as patas.
        const standingPitch = (animal.state === 'pastar' && distracted
          ? Math.max(0, Math.sin(this.elapsed * 1.1 + phase)) * 0.18
          : 0) - alert * 0.1;
        p.body.rotation.x = lerp(standingPitch, garca ? 0.06 : 0.1, pose);
      }
      if (p.neck) {
        // Pescoço da garça dobra para a frente em voo, saindo
        // do S erguido para a linha do corpo deitado.
        p.neck.rotation.x = pose * 0.95;
        p.neck.position.y = lerp(0.86, 0.8, pose);
        p.neck.position.z = lerp(0.3, 0.36, pose);
      }
      if (p.head) {
        const peck = animal.state === 'pastar' && distracted
          ? Math.max(0, Math.sin(this.elapsed * 1.6 + phase)) * 0.55
          : 0;
        p.head.rotation.y = gazeOffset
          * lerp(1, 0.35, pose);
        const standingHeadPitch = peck - alert * 0.1
          + (moving && animal.state !== 'voar' ? Math.sin(phase) * 0.1 : 0);
        // Cabeça na linha do corpo: gaivota abaixa e avança o
        // pescoço curto; garça compensa a dobra do pescoço e o
        // bico-lança aponta para a frente, horizontal.
        p.head.rotation.x = lerp(
          standingHeadPitch, garca ? -0.06 : 0.2, pose,
        );
        const headBaseZ = garca ? 0.46 : 0.34;
        const headBaseY = garca ? 1.54 : 0.52;
        const standingZ = headBaseZ + alert * 0.03
          + (moving && animal.state !== 'voar' ? Math.sin(phase) * 0.045 : peck * 0.05);
        const standingY = headBaseY - peck * (garca ? 0.34 : 0.12)
          + alert * 0.045;
        p.head.position.z = lerp(standingZ, garca ? 0.82 : 0.52, pose);
        p.head.position.y = lerp(standingY, garca ? 0.94 : 0.42, pose);
      }
      // Ombro acompanha o corpo deitado, asa batendo/planando
      // a partir da postura horizontal.
      const wingBaseY = garca ? 0.92 : 0.47;
      const wingBaseZ = garca ? 0.04 : 0.05;
      for (const name of ['wingL', 'wingR']) {
        const wing = p[name];
        if (!wing) continue;
        wing.position.y = lerp(wingBaseY, wingBaseY - 0.05, pose);
        wing.position.z = lerp(wingBaseZ, wingBaseZ - 0.03, pose);
      }
      if (p.wingL && p.wingR) {
        if (animal.state === 'voar' || pose > 0.02) {
          // Batida com pausa de planeio: envelope lento liga e
          // desliga a amplitude; planando, asa em diedro. A
          // abertura acompanha a postura: decolando abre,
          // pousando fecha só quando o corpo já levantou.
          const glide = smoothstep(0.15, 0.75, Math.sin(this.elapsed * 0.55 + phase * 0.12));
          const flapAmp = lerp(0.88, 0.1, glide) * pose;
          const flap = Math.sin(phase) * flapAmp + glide * 0.18 * pose;
          const foldZ = 0.58 - alert * 0.34;
          const foldY = 1.02 - alert * 0.42;
          p.wingL.rotation.z = lerp(foldZ, flap, pose);
          p.wingR.rotation.z = lerp(-foldZ, -flap, pose);
          p.wingL.rotation.y = lerp(-foldY, 0.08, pose);
          p.wingR.rotation.y = lerp(foldY, -0.08, pose);
          const tipFlap = Math.sin(phase - 0.65) * flapAmp * 0.55;
          if (p.wingTipL) p.wingTipL.rotation.z = lerp(0.35, tipFlap, pose);
          if (p.wingTipR) p.wingTipR.rotation.z = lerp(-0.35, -tipFlap, pose);
        } else {
          const fold = dt <= 0 ? 1 : Math.min(1, dt * 5);
          // Asa entreaberta no alerta: pronta para levantar voo.
          p.wingL.rotation.z = lerp(p.wingL.rotation.z, 0.58 - alert * 0.34, fold);
          p.wingR.rotation.z = lerp(p.wingR.rotation.z, -0.58 + alert * 0.34, fold);
          p.wingL.rotation.y = lerp(p.wingL.rotation.y, -1.02 + alert * 0.42, fold);
          p.wingR.rotation.y = lerp(p.wingR.rotation.y, 1.02 - alert * 0.42, fold);
          if (p.wingTipL) p.wingTipL.rotation.z = lerp(p.wingTipL.rotation.z, 0.35, fold);
          if (p.wingTipR) p.wingTipR.rotation.z = lerp(p.wingTipR.rotation.z, -0.35, fold);
        }
      }
    } else if (animal.species === 'onca' || animal.species === 'javali') {
      // Quadrúpede hostil: passada de porco/cabra, mas cabeça
      // baixa e corpo tenso no alerta; preparando o golpe,
      // agacha e fixa o olhar — a ameaça se lê antes do dano.
      const amp = lerp(0.5, 0.78, fleeBlend)
        * (1 + effort * 0.35 + (swimming ? 0.45 : 0));
      const walkOffsets = { legFL: 0, legBR: Math.PI / 2, legFR: Math.PI, legBL: Math.PI * 1.5 };
      const trotOffsets = { legFL: 0, legBR: 0, legFR: Math.PI, legBL: Math.PI };
      for (const name of Object.keys(walkOffsets) as Array<keyof typeof walkOffsets>) {
        legSwing(name, lerp(walkOffsets[name], trotOffsets[name], fleeBlend), amp);
      }
      const preparing = animal.attackPhase === 'preparando';
      const crouch = preparing ? 0.09 : alert * 0.04;
      if (p.body) {
        p.body.position.y = (moving
          ? Math.abs(Math.sin(phase)) * lerp(0.025, 0.065, fleeBlend)
          : Math.sin(this.elapsed * 1.6 + phase) * 0.008) - crouch;
        p.body.rotation.z = moving ? Math.sin(phase) * 0.04 : 0;
        p.body.rotation.x = (moving ? Math.sin(phase * 2) * 0.03 * fleeBlend : 0)
          + crouch * 0.7 + effort * 0.12;
        p.body.scale.set(1 + alert * 0.03, 1 - crouch * 0.35, 1);
      }
      if (p.head) {
        const graze = animal.species === 'javali'
          && animal.state === 'pastar' && distracted
          ? Math.max(0, Math.sin(this.elapsed * 0.85 + phase)) * 0.4
          : 0;
        p.head.rotation.y = gazeOffset * (1 - fleeBlend * 0.6);
        p.head.rotation.x = graze + alert * 0.16
          + (preparing ? 0.22 : 0)
          + (moving ? Math.sin(phase + 0.7) * 0.08 : 0);
        p.head.position.y = (animal.species === 'onca' ? 0.78 : 0.76)
          - graze * 0.2 - crouch * 0.8;
        p.head.position.z = (animal.species === 'onca' ? 0.68 : 0.66)
          + graze * 0.1 + (preparing ? 0.06 : 0);
      }
      if (p.tail) {
        // Cauda da onça chicoteia no alerta; a do javali balança.
        p.tail.rotation.y = Math.sin(
          this.elapsed * (animal.species === 'onca' ? 2.2 + alert * 2.4 : 3),
        ) * (0.25 + alert * 0.4);
        p.tail.rotation.x = alert * 0.25;
      }
    } else if (animal.species === 'lagarto') {
      const amp = lerp(0.55, 0.8, fleeBlend) * (1 + effort * 0.35 + (swimming ? 0.5 : 0));
      legSwing('legFL', 0, amp);
      legSwing('legBR', 0.35, amp);
      legSwing('legFR', Math.PI, amp);
      legSwing('legBL', Math.PI + 0.35, amp);
      if (p.body) {
        p.body.position.y = moving ? Math.abs(Math.sin(phase)) * 0.02 : 0;
        p.body.rotation.y = moving ? Math.sin(phase) * 0.16 : gazeOffset * 0.25;
        p.body.rotation.z = moving ? Math.sin(phase) * 0.06 : 0;
        p.body.rotation.x = effort * 0.14 - alert * 0.08;
      }
      if (p.head) {
        p.head.rotation.y = gazeOffset * 0.95;
        p.head.rotation.x = (animal.state === 'pastar' && distracted
          ? Math.max(0, Math.sin(this.elapsed * 1.3 + phase)) * 0.22 : 0)
          - alert * 0.16;
        p.head.position.y = 0.2 + alert * 0.07;
        p.head.position.z = 0.48 + alert * 0.05;
      }
      if (p.tail) {
        p.tail.rotation.y = moving
          ? Math.sin(phase - 0.9) * (0.5 + fleeBlend * 0.25)
          : Math.sin(this.elapsed * 1.1 + phase) * 0.14;
      }
    } else if (animal.species === 'cabra') {
      const amp = lerp(0.5, 0.78, fleeBlend) * (1 + effort * 0.35 + (swimming ? 0.45 : 0));
      const walkOffsets = { legFL: 0, legBR: Math.PI / 2, legFR: Math.PI, legBL: Math.PI * 1.5 };
      const trotOffsets = { legFL: 0, legBR: 0, legFR: Math.PI, legBL: Math.PI };
      for (const name of Object.keys(walkOffsets) as Array<keyof typeof walkOffsets>) {
        legSwing(name, lerp(walkOffsets[name], trotOffsets[name], fleeBlend), amp);
      }
      if (p.body) {
        p.body.position.y = moving
          ? Math.abs(Math.sin(phase + fleeBlend * Math.PI / 2)) * lerp(0.025, 0.07, fleeBlend)
          : Math.sin(this.elapsed * 1.4 + phase) * 0.008;
        p.body.rotation.z = moving ? Math.sin(phase) * lerp(0.04, 0.015, fleeBlend) : 0;
        p.body.rotation.x = effort * 0.13 - alert * 0.05
          + (swimming ? Math.sin(phase) * 0.06 : 0);
      }
      if (p.head) {
        const graze = animal.state === 'pastar' && distracted
          ? Math.max(0, Math.sin(this.elapsed * 0.8 + phase)) * 0.62
          : animal.state === 'pastar' && alert < 0.25
            ? Math.max(0, Math.sin(this.elapsed * 0.8 + phase)) * 0.3
            : 0;
        p.head.rotation.y = gazeOffset * (1 - fleeBlend * 0.6);
        p.head.rotation.x = graze - alert * 0.12
          + (moving ? Math.sin(phase + 0.6) * lerp(0.06, 0.12, fleeBlend) : 0);
        p.head.position.y = 1.02 - graze * 0.42 + alert * 0.06;
        p.head.position.z = 0.58 + graze * 0.16 + alert * 0.02;
      }
      if (p.tail) p.tail.rotation.y = Math.sin(this.elapsed * 3.6 + phase) * (moving ? 0.5 : 0.3);
    } else if (animal.species === 'borboleta') {
      // Borboleta já nasce deitada: corpo horizontal alinhado
      // ao voo, cabeça na frente e abdômen atrás, só o balanço
      // da batida por cima (v10, no que couber).
      animal.flightPose = stepFlightPose(
        animal.flightPose, animal.state === 'voar', dt,
      );
      const flap = Math.sin(phase * 3.2) * 0.95;
      if (p.wingL) p.wingL.rotation.z = flap;
      if (p.wingR) p.wingR.rotation.z = -flap;
      if (p.body) {
        p.body.rotation.y = gazeOffset * 0.3 + Math.sin(phase * 0.7) * 0.12;
        p.body.rotation.x = -0.16 * animal.flightPose
          + Math.sin(phase * 1.6) * 0.1 - alert * 0.08;
        p.body.position.y = Math.sin(phase * 3.2) * 0.025;
      }
    } else if (animal.species === 'peixe') {
      if (p.body) {
        p.body.rotation.y = gazeOffset * 0.4
          + (moving ? Math.sin(phase) * (0.16 + alert * 0.1)
            : Math.sin(this.elapsed * 1.4 + phase) * 0.05);
        p.body.rotation.z = moving ? Math.sin(phase + 0.4) * 0.06 : 0;
      }
      if (p.tail) {
        p.tail.rotation.y = moving
          ? Math.sin(phase - 0.85) * 0.62
          : Math.sin(this.elapsed * 1.8 + phase) * 0.22;
      }
      if (p.finL) p.finL.rotation.z = Math.sin(phase * 1.5) * (moving ? 0.45 : 0.18) - alert * 0.3;
      if (p.finR) p.finR.rotation.z = -Math.sin(phase * 1.5) * (moving ? 0.45 : 0.18) + alert * 0.3;
    }
    // Sacudida com gente em cima (v11): corpo rola e torce,
    // cabeça joga de lado — o jogador lê o bicho tentando se
    // livrar do peso antes de cair.
    if (animal.rideShake > 0.01 && animal.state !== 'morto') {
      const shake = animal.rideShake;
      const w = Math.sin(this.elapsed * 27 + animal.rideShakePhase);
      const w2 = Math.cos(this.elapsed * 23 + animal.rideShakePhase);
      if (p.body) {
        p.body.rotation.z += w * 0.16 * shake;
        p.body.rotation.x += w2 * 0.09 * shake;
        p.body.position.y += Math.abs(w) * 0.035 * shake;
      }
      if (p.head) {
        p.head.rotation.y += w * 0.38 * shake;
        p.head.rotation.x += w2 * 0.16 * shake;
      }
      if (p.tail) p.tail.rotation.y += w * 0.5 * shake;
    }
  }
  /** Bancada v14: bichos vivos, sexo, visual importado e custo. */
  benchAnimals(): Record<string, unknown> {
    const list = this.animals.map((a) => ({
      species: a.species,
      index: a.index,
      sex: a.sex,
      label: this.sexLabel(a),
      owner: a.bond?.ownerName ?? null,
      ownerId: a.bond?.ownerId ?? null,
      bondKind: a.bond?.kind ?? null,
      home: a.bond ? { ...a.bond.home } : null,
      homeRadius: a.bond?.radius ?? null,
      collar: a.imported?.hasCollar
        ?? animalHasCollar(a.species, a.bond),
      trust: Number(a.trust.toFixed(3)),
      interactionMode: a.interactionMode,
      supportKind: a.supportKind,
      supportY: Number(a.supportY.toFixed(3)),
      groundY: Number(this.groundHeightAt(
        a.group.position.x, a.group.position.z,
      ).toFixed(3)),
      state: a.state,
      x: Number(a.group.position.x.toFixed(1)),
      y: Number(a.group.position.y.toFixed(2)),
      z: Number(a.group.position.z.toFixed(1)),
      imported: a.imported !== null,
      triangles: a.imported?.triangles ?? 0,
      visible: a.group.visible,
    }));
    return {
      total: list.length,
      imported: list.filter((a) => a.imported).length,
      trianglesImported: list.reduce((sum, a) => sum + a.triangles, 0),
      animals: list,
    };
  }

  // --- Caça e coleta ---------------------------------------------------------

  /** Bicho vivo mirado dentro do alcance, o mais bem alinhado. */
  private pickAimedAnimal(
    playerPos: THREE.Vector3,
    camDir: THREE.Vector3,
    reach: number,
    includeButterfly = false,
  ): Animal | null {
    let best: Animal | null = null;
    let bestScore = Infinity;
    for (const animal of this.animals) {
      if (animal.state === 'morto' || animal.state === 'sumido') continue;
      const spec = SPECIES[animal.species];
      if (!spec.huntable && !includeButterfly) continue;
      const pos = animal.group.position.clone();
      pos.y += spec.bodyHeight * animal.scale;
      tmpVec.copy(pos).sub(playerPos);
      const dist = tmpVec.length();
      if (dist > reach + spec.bodyRadius) continue;
      const dot = tmpVec.normalize().dot(camDir);
      const aimed = dot > 0.82 || dist < 1.1 || animal.state === 'preso';
      if (!aimed) continue;
      const score = dist - dot;
      if (score < bestScore) {
        bestScore = score;
        best = animal;
      }
    }
    return best;
  }

  /**
   * Dano num bicho, comum ao golpe de caça e à queimadura de
   * tocha: identifica o perigo, interrompe a preparação do
   * ataque hostil (defesa com ferramenta funciona), e a
   * resposta vem da decisão — fugir, ou atacar de volta se for
   * hostil/defensivo e ainda tiver corpo para isso. Queimadura
   * sempre espanta: chama na cara faz até a onça recuar.
   */
  private damageAnimal(
    best: Animal,
    damage: number,
    playerPos: THREE.Vector3,
    burn: boolean,
  ): void {
    const spec = SPECIES[best.species];
    best.hp -= damage;
    best.flashT = 0.22;
    best.wounded = true;
    best.interactionT = 0;
    best.interactionMode = null;
    best.trust = Math.max(0, best.trust - 0.35);
    best.suspicion = Math.max(best.suspicion, best.temperament.threshold);
    best.identified = true;
    best.distractedT = 0;
    best.gazeTarget = Math.atan2(playerPos.x - best.group.position.x,
      playerPos.z - best.group.position.z);
    // Defesa: acertar quem preparava o golpe cancela o golpe.
    if (best.attackPhase === 'preparando') {
      best.attackPhase = 'respiro';
      best.attackT = Math.max(best.attackT, 0.9);
    }
    const dist = Math.hypot(
      best.group.position.x - playerPos.x,
      best.group.position.z - playerPos.z,
    );
    const profile = hostileProfile(best.species);
    const hpShare = best.hp / spec.hp;
    const strongHit = damage >= 2.1;
    if (best.hp > 0 && best.state !== 'preso' && best.state !== 'voar') {
      if (burn || (profile && (hpShare <= profile.fleeBelowHpShare
        || strongHit))) {
        // Chama ou golpe forte/muito ferido: desiste e foge.
        this.breakAggression(best, true);
        best.hostileCalmT = Math.max(best.hostileCalmT, burn ? 6 : 3);
      } else if (profile && this.hostileDecisionFor(
        best, dist, 0, false, false,
      ) === 'atacar') {
        this.enterAggression(best);
      } else if (best.state !== 'fugir') {
        best.reactionT = 0.08 + best.rng() * 0.16
          * (1.15 - best.temperament.reaction * 0.6);
        best.state = 'alerta';
      } else {
        this.startFlee(best, true);
      }
    } else if (best.hp > 0
      && (best.state === 'fugir' || best.state === 'voar')) {
      this.startFlee(best, true);
    }
    this.alertGroup(best, 1.6);
    if (burn) {
      sounds.burnAnimal(best.species, best.group.position);
    } else {
      sounds.impact('carne', best.group.position);
      sounds.animal(
        best.species, best.hp <= 0 ? 'morto' : 'atingido',
        best.group.position,
      );
    }
    this.cb.discover('caca');
    if (best.hp <= 0 && !spec.huntable) {
      // Borboleta queimada cai chamuscada e some: decorativa,
      // nunca vira carcaça coletável.
      best.state = 'sumido';
      best.carcassParts = [];
      best.speed = 0;
      best.aggressionT = 0;
      best.attackPhase = 'nenhuma';
      best.group.visible = false;
      best.respawnAt = Date.now() + (240 + best.rng() * 180) * 1000;
      this.cb.popup(
        `${this.sexLabel(best)} caiu com as asas chamuscadas`,
        best.species,
      );
      this.cb.save();
    } else if (best.hp <= 0) {
      best.state = 'morto';
      best.carcassParts = [...spec.yields];
      best.expiresAt = Date.now() + 10 * 60 * 1000;
      best.flyHeight = 0;
      best.speed = 0;
      best.alertPose = 0;
      best.reactionT = null;
      best.pendingAlarmT = null;
      best.aggressionT = 0;
      best.attackPhase = 'nenhuma';
      this.applyCarcassStage(best);
      this.placeOnGround(best, 0, true);
      this.animateAnimal(best, 0, 0);
      this.cb.popup(
        spec.yields.length
          ? `${this.sexLabel(best)} abatido — ${carcassPrompt(best.carcassParts[0], best.species).toLowerCase()}`
          : `${this.sexLabel(best)} abatido`,
        best.species,
      );
      this.cb.save();
    } else if (burn) {
      const coat = singedCoat(best.species);
      const coatLabel = coat === 'pena' ? 'penas chamuscadas'
        : coat === 'pelo' ? 'pelo chamuscado'
        : coat === 'casco' ? 'casco chamuscado'
        : coat === 'escama' ? 'escamas chamuscadas' : 'pele chamuscada';
      this.cb.popup(
        `Queimou o ${this.sexLabel(best).toLowerCase()} — ${coatLabel}, ele fugiu`,
        best.species,
      );
    } else {
      this.cb.popup(`Acertou: ${this.sexLabel(best).toLowerCase()}`, best.species);
    }
  }

  /**
   * Golpe da ferramenta equipada: acerta o animal mirado dentro do
   * alcance. Devolve true se acertou (quem chama desgasta a
   * ferramenta e anima o golpe).
   */
  tryHit(
    kind: ToolKind,
    integrity: number,
    playerPos: THREE.Vector3,
    camDir: THREE.Vector3,
    reach: number,
  ): boolean {
    const best = this.pickAimedAnimal(playerPos, camDir, reach);
    if (!best) return false;
    this.damageAnimal(best, huntDamage(kind, integrity), playerPos, false);
    return true;
  }

  /**
   * Clicar com a tocha acesa no bicho (v11): queima de verdade
   * — dano de queimadura, pena/pelo/casco chamuscado visível no
   * corpo enquanto o indivíduo vive, e fuga. O bicho não vira
   * incêndio: nenhuma chama nasce nele nem se espalha.
   */
  tryBurnWithTorch(
    integrity: number,
    playerPos: THREE.Vector3,
    camDir: THREE.Vector3,
    reach: number,
  ): boolean {
    const best = this.pickAimedAnimal(playerPos, camDir, reach, true);
    if (!best) return false;
    best.singed = Math.min(1, best.singed + 0.6);
    // Chamuscado legível: corpo escurece e ganha brasa fosca,
    // sem apagar a leitura da espécie nem virar fogo.
    const shade = 1 - best.singed * 0.42;
    best.material.color.setRGB(shade, shade * 0.9, shade * 0.82);
    best.material.emissive.setHex(0x2a1408);
    this.damageAnimal(
      best, torchBurnDamage(best.species, integrity), playerPos, true,
    );
    return true;
  }

  /**
   * Nome do bicho vivo mirado, só dentro do alcance e do ângulo
   * dos prompts de recurso — de longe nenhum rótulo revela bicho
   * escondido na mata. Carcaça não entra: ela tem o prompt dela.
   */
  private pickAimedAnimalLabel(
    playerPos: THREE.Vector3,
    camDir: THREE.Vector3,
    reach: number,
  ): Animal | null {
    let best: Animal | null = null;
    let bestScore = Infinity;
    for (const animal of this.animals) {
      if (animal.state === 'morto' || animal.state === 'sumido') continue;
      const spec = SPECIES[animal.species];
      const pos = animal.group.position.clone();
      pos.y += spec.bodyHeight * animal.scale;
      tmpVec.copy(pos).sub(playerPos);
      const dist = tmpVec.length();
      if (dist > reach + spec.bodyRadius) continue;
      const dot = tmpVec.normalize().dot(camDir);
      if (!(dot > 0.94 || dist < 0.9)) continue;
      const score = dist - dot * 1.2;
      if (score < bestScore) {
        bestScore = score;
        best = animal;
      }
    }
    return best;
  }

  aimedAnimalLabel(
    playerPos: THREE.Vector3,
    camDir: THREE.Vector3,
    reach: number,
  ): string | null {
    const best = this.pickAimedAnimalLabel(playerPos, camDir, reach);
    return best ? this.sexLabel(best) : null;
  }

  /** Perfil de interação disponível agora, ou null. */
  private interactionProfileFor(animal: Animal) {
    if (animal.state === 'morto' || animal.state === 'sumido'
      || animal.state === 'preso' || animal.state === 'atacar'
      || animal.state === 'fugir' || animal.state === 'voar'
      || animal.aggressionT > 0 || animal.carryingPlayer
      || animal.interactionT > 0
      || animal.interactionCooldownT > 0) return null;
    return animalInteractionProfile(
      animal.species, animal.bond,
      animal.temperament.reaction, animal.trust, animal.wounded,
    );
  }

  /**
   * Bicho mirado com dono e gesto calmo disponível (v24):
   * prompt nomeia carinho/conversa/aproximação, nunca comando.
   */
  aimedAnimalInfo(
    playerPos: THREE.Vector3,
    camDir: THREE.Vector3,
    reach: number,
  ): { label: string; prompt: string; interactable: boolean } | null {
    const animal = this.pickAimedAnimalLabel(playerPos, camDir, reach);
    if (!animal) return null;
    const label = this.sexLabel(animal);
    const profile = this.interactionProfileFor(animal);
    return {
      label,
      prompt: profile ? `${profile.prompt} — ${label}` : label,
      interactable: profile !== null,
    };
  }

  /**
   * Interagir com pet/gado/algum selvagem (v24): gesto calmo,
   * sem senta/deita. O bicho escolhe a reação; confiança sobe
   * devagar quando ele aceita ficar por perto.
   */
  interactAimedAnimal(
    playerPos: THREE.Vector3,
    camDir: THREE.Vector3,
    reach: number,
  ): boolean {
    const animal = this.pickAimedAnimalLabel(playerPos, camDir, reach);
    if (!animal) return false;
    const profile = this.interactionProfileFor(animal);
    if (!profile) return false;
    const pos = animal.group.position;
    animal.interactionMode = profile.mode;
    animal.interactionT = profile.duration;
    animal.interactionCooldownT = profile.duration + profile.cooldown;
    animal.interactionDistance = profile.approachDistance;
    animal.state = 'pastar';
    animal.timer = Math.max(animal.timer, profile.duration + 2);
    animal.identified = false;
    animal.reactionT = null;
    animal.suspicion = Math.min(
      animal.suspicion, animal.temperament.threshold * 0.25,
    );
    animal.distractedT = 0;
    animal.vigilanceT = Math.max(animal.vigilanceT, 2);
    animal.gazeTarget = Math.atan2(playerPos.x - pos.x, playerPos.z - pos.z);
    animal.gazeHeading = animal.gazeTarget;
    const calm = profile.mode !== 'recuar'
      && profile.mode !== 'recolher';
    animal.trust = gainAnimalTrust(
      animal.trust, calm ? profile.trustGain : 0.01,
    );
    sounds.animalInteraction(animal.species, profile.mode, pos);
    const label = this.sexLabel(animal);
    const text = profile.mode === 'esfregar'
      ? `${label} se esfregou em você`
      : profile.mode === 'aproximar'
        ? animal.species === 'cachorro'
          ? `${label} veio pedir carinho`
          : `${label} chegou mais perto`
        : profile.mode === 'responder'
          ? animal.species === 'papagaio'
            ? `${label} respondeu e inclinou a cabeça`
            : `${label} respondeu de longe`
          : profile.mode === 'cheirar'
            ? `${label} cheirou sua mão e ficou por perto`
            : profile.mode === 'recolher'
              ? `${label} se recolheu um pouco`
              : profile.mode === 'recuar'
                ? `${label} preferiu manter distância`
                : `${label} ficou observando você`;
    this.cb.popup(text, animal.species);
    return true;
  }

  /** Reação calma em curso; devolve true se consumiu o quadro. */
  private updateInteraction(
    animal: Animal,
    dt: number,
    playerPos: THREE.Vector3,
    distPlayer: number,
  ): boolean {
    if (animal.interactionT <= 0 || !animal.interactionMode) return false;
    animal.interactionT = Math.max(0, animal.interactionT - dt);
    const mode = animal.interactionMode;
    const pos = animal.group.position;
    const bearing = Math.atan2(playerPos.x - pos.x, playerPos.z - pos.z);
    animal.gazeTarget = bearing;
    animal.gazeHeading = bearing;
    animal.suspicion = Math.min(
      animal.suspicion, animal.temperament.threshold * 0.4,
    );
    if (distPlayer > 9.5 || animal.wounded) {
      animal.interactionT = 0;
      animal.interactionMode = null;
      return false;
    }
    const spec = SPECIES[animal.species];
    const toward = {
      x: Math.sin(bearing), z: Math.cos(bearing),
    };
    if (mode === 'recuar') {
      this.moveAnimal(
        animal, { x: -toward.x, z: -toward.z },
        spec.walkSpeed * 1.3, dt,
      );
    } else if (mode === 'esfregar'
      && distPlayer <= animal.interactionDistance + 0.3) {
      // Gato roçando: anda de lado ao redor da perna, olhando
      // para quem fez carinho — escolha dele, não comando.
      const side = animal.avoidSide;
      this.moveAnimal(
        animal,
        { x: toward.z * side, z: -toward.x * side },
        spec.walkSpeed * 0.55, dt,
      );
    } else if ((mode === 'aproximar' || mode === 'esfregar'
      || mode === 'cheirar')
      && distPlayer > animal.interactionDistance + 0.18) {
      const pace = animal.species === 'cachorro' ? 1.2
        : animal.species === 'gato' ? 1
        : animal.species === 'boi' ? 0.8 : 0.85;
      this.moveAnimal(animal, toward, spec.walkSpeed * pace, dt);
    } else {
      animal.speed = lerp(animal.speed, 0, Math.min(1, dt * 7));
      animal.phase += dt * (mode === 'responder' ? 5 : 3);
      if (mode !== 'recolher') {
        const turn = this.angleDelta(animal.heading, bearing);
        animal.heading += clamp(turn, -1.8 * dt, 1.8 * dt);
      }
    }
    this.placeOnGround(animal, dt);
    this.animateAnimal(animal, dt, animal.speed);
    // Corpo contente legível sem trocar o modelo: balanço curto
    // no carinho/resposta, roçada lateral no gato.
    if (mode === 'aproximar' || mode === 'responder'
      || mode === 'esfregar') {
      animal.group.position.y += Math.abs(
        Math.sin(this.elapsed * 7 + animal.phase),
      ) * (animal.species === 'papagaio' ? 0.035 : 0.022);
      if (mode === 'esfregar') {
        animal.group.rotateZ(
          Math.sin(this.elapsed * 5 + animal.phase) * 0.07,
        );
      }
    }
    if (animal.interactionT <= 0) animal.interactionMode = null;
    return true;
  }

  /**
   * Alvo coletável da Camada 4 mirado: carcaça (parte a parte),
   * soterrado revelado, ou aterrar o buraco com a pá na mão.
   */
  aimed(
    playerPos: THREE.Vector3,
    camDir: THREE.Vector3,
    reach: number,
    shovelEquipped: boolean,
  ): AimedLayer4 | null {
    let best: { score: number; aimed: AimedLayer4 } | null = null;
    const consider = (x: number, y: number, z: number, aimed: AimedLayer4) => {
      tmpVec.set(x, y, z).sub(playerPos);
      const dist = tmpVec.length();
      if (dist > reach + 0.4) return;
      const dot = tmpVec.normalize().dot(camDir);
      if (!(dot > 0.86 || dist < 1.0)) return;
      const score = dist - dot;
      if (!best || score < best.score) best = { score, aimed };
    };
    for (const animal of this.animals) {
      if (animal.state !== 'morto' || animal.carcassParts.length === 0) continue;
      const pos = animal.group.position;
      const next = animal.carcassParts[0];
      consider(pos.x, pos.y + 0.3, pos.z, {
        label: carcassPrompt(next, animal.species),
        action: () => this.collectCarcass(animal),
        hitKind: 'carcaca', hitPos: { x: pos.x, z: pos.z },
      });
    }
    for (const spot of this.buried) {
      if (this.buriedTaken.has(spot.id) || !this.buriedRevealed.has(spot.id)) continue;
      consider(spot.x, this.groundHeightAt(spot.x, spot.z) + 0.25, spot.z, {
        label: `Pegar ${ITEM_META[spot.loot].label.toLowerCase()} desenterrado`,
        hitKind: 'soterrado', hitPos: { x: spot.x, z: spot.z },
        action: () => {
          sounds.collect('geral', { x: spot.x, z: spot.z });
          this.buriedTaken.add(spot.id);
          this.rebuildBuriedMarkers();
          this.cb.gainItem(spot.loot);
          this.cb.save();
        },
      });
    }
    if (shovelEquipped && this.moundFillTarget(playerPos, camDir)) {
      const score = 1.1;
      const current = best as { score: number; aimed: AimedLayer4 } | null;
      if (!current || score < current.score) {
        best = {
          score,
          aimed: {
            label: 'Tampar o buraco com terra do monte (clique cava o monte)',
            button: 'TAMPAR', hitKind: 'terra',
            wear: 0.004,
            action: () => {
              if (this.fillFromMound(playerPos, camDir)) {
                this.cb.popup('Terra do monte no buraco', 'pa');
              }
            },
          },
        };
      }
    } else if (shovelEquipped && this.canFill(playerPos, camDir)) {
      {
        const score = 1.2;
        const current = best as { score: number; aimed: AimedLayer4 } | null;
        if (!current || score < current.score) {
          best = {
            score,
            aimed: {
              label: 'Aterrar um palmo', hitKind: 'terra',
              action: () => {
                if (this.fill(playerPos, camDir)) {
                  this.cb.popup('Aterrado um palmo', 'pa');
                }
              },
            },
          };
        }
      }
    }
    return best?.aimed ?? null;
  }

  /**
   * Visual do estágio da carcaça: inteira com o modelo do
   * bicho; sem couro com a carne exposta por cima (ave
   * depenada perde as asas) e tom avermelhado no resto; só
   * ossos, o modelo some e fica o esqueleto da espécie.
   */
  private applyCarcassStage(animal: Animal): void {
    const stage = carcassStage(animal.species, animal.carcassParts);
    for (const [name, part] of Object.entries(animal.parts)) {
      if (name === 'carcassMeat') part.visible = stage === 'sem_couro';
      else if (name === 'carcassSkeleton') part.visible = stage === 'esqueleto';
      else if (stage === 'esqueleto' || stage === 'esgotada') part.visible = false;
      else if (stage === 'sem_couro'
        && (name === 'body' || name.startsWith('wing') || name === 'head'
          || name.startsWith('leg') || name.startsWith('claw')
          || name.startsWith('fin')
          || name === 'tail')) part.visible = false;
      else part.visible = true;
    }
    animal.material.color.setHex(stage === 'sem_couro' ? 0xd9a08e : 0xffffff);
    if (animal.imported) {
      animal.imported.setCarcassStage(stage);
      // Com importado, parte viva procedural nunca aparece —
      // nem na inteira (importado deitado), nem sobrando olho/
      // orelha sobre a carne/esqueleto (v20).
      for (const [name, part] of Object.entries(animal.parts)) {
        part.visible = (name === 'carcassMeat' && stage === 'sem_couro')
          || (name === 'carcassSkeleton' && stage === 'esqueleto');
      }
    }
    if (stage === 'esqueleto') {
      // Esqueleto persiste no chão até coletar os ossos: sem
      // prazo de validade nem renascimento por cima dele.
      animal.expiresAt = Date.now() + 365 * 24 * 3600 * 1000;
    }
  }

  /** Devolve o visual do bicho vivo (renascimento/reciclagem). */
  private restoreAliveVisual(animal: Animal): void {
    animal.detailVisible = undefined;
    for (const [name, part] of Object.entries(animal.parts)) {
      part.visible = !animal.imported
        && name !== 'carcassMeat' && name !== 'carcassSkeleton';
    }
    animal.imported?.setCarcassStage('vivo');
    animal.imported?.setFlash(false, 0);
    animal.singed = 0;
    animal.material.color.setHex(0xffffff);
    animal.material.emissive.setHex(0x000000);
  }

  private collectCarcass(animal: Animal): void {
    const before = carcassStage(animal.species, animal.carcassParts);
    const part = animal.carcassParts.shift();
    if (!part) return;
    sounds.collect('carcaca', animal.group.position);
    this.cb.gainItem(part);
    if (animal.carcassParts.length === 0) {
      animal.state = 'sumido';
      animal.group.visible = false;
      animal.respawnAt = Date.now() + (240 + animal.rng() * 180) * 1000;
      this.cb.popup('Carcaça esgotada', animal.species);
    } else {
      this.applyCarcassStage(animal);
      const after = carcassStage(animal.species, animal.carcassParts);
      if (after === 'esqueleto' && before !== 'esqueleto') {
        this.cb.popup('Restou o esqueleto', animal.species);
      }
    }
    this.cb.save();
  }

  // --- Persistência ------------------------------------------------------------

  saveData(): Layer4Save {
    const carcasses: SavedCarcass[] = this.animals
      .filter((a) => a.state === 'morto' && a.carcassParts.length > 0)
      .map((a) => ({
        species: a.species,
        x: a.group.position.x,
        z: a.group.position.z,
        rot: a.heading,
        parts: [...a.carcassParts],
        expiresAt: a.expiresAt,
      }));
    return {
      // Terra em bloco binário nativo (typed arrays gravados
      // como estão; base64 só porque o localStorage é texto).
      earth: this.earth.toBase64(),
      excavationVersion: 4,
      buriedTaken: [...this.buriedTaken],
      carcasses,
      populationVersion: ANIMAL_POPULATION_VERSION,
    };
  }

  loadSave(data: Layer4Save | undefined, layoutMigrated = false, positionScale = 1): void {
    // Save de antes da redistribuição (Camada 3 sem layer4, ou
    // Camada 4 v1/v2 sem populationVersion): a população viva
    // nunca foi salva, então redistribuir pelos habitats uma
    // vez não apaga nada do jogador — buracos, soterrados e
    // carcaças do save entram logo abaixo, por cima.
    if (!data || layoutMigrated
      || data.populationVersion !== ANIMAL_POPULATION_VERSION) {
      this.redistributePopulation();
      this.populationMigrated = true;
    }
    if (!data) return;
    // Escavação: formato 3 entra como golpes; grades antigas
    // (1 = 1,4 m nível 0,5 m; 2 = 0,7 m nível 0,25 m) migram
    // para golpes suaves preservando centro e profundidade —
    // o que ele cavou continua lá, só perde as quinas.
    if (typeof data.earth === 'string') {
      // Bloco binário nativo: buracos e montes voltam como foram.
      const restored = EarthField.fromBase64(data.earth);
      if (restored) {
        restored.scalePositions(positionScale);
        Object.assign(this.earth, restored);
      }
    } else {
      // Save JSON antigo: golpes entram nos blocos e cada buraco
      // ganha o monte correspondente ao lado (terra conservada
      // também na migração — nada do que ele cavou se perde).
      let incoming: DigStroke[] = [];
      if (Array.isArray(data.strokes)) {
        incoming = compactStrokes(data.strokes);
      } else if (Array.isArray(data.holes)) {
        incoming = (data.excavationVersion ?? 1) >= 2
          ? migrateCellsToStrokes(data.holes, 0.7, HOLE_STEP)
          : migrateCellsToStrokes(data.holes, 1.4, 0.5);
      }
      let migratedIndex = 0;
      for (const rawStroke of incoming) {
        const stroke = positionScale === 1 ? rawStroke : {
          ...rawStroke, x: rawStroke.x * positionScale, z: rawStroke.z * positionScale,
        };
        if (layoutMigrated
          && !(terrainHeight(stroke.x, stroke.z) > 0.1
            && diggableSoil(
              terrainHeight(stroke.x, stroke.z),
              terrainSlope(stroke.x, stroke.z),
            ))) continue;
        const volume = this.earth.excavatedVolume(
          stroke.x, stroke.z, stroke.r, stroke.depth,
        );
        this.earth.addDig(
          stroke.x, stroke.z, stroke.r, stroke.depth,
          this.gameHours - 30, grassyAt(stroke.x, stroke.z), !!stroke.root,
        );
        if (volume > 0.02) {
          const angle = migratedIndex * 2.4;
          // Flag de grama da origem (o buraco migrado), não
          // do lugar onde o monte assentou.
          this.earth.deposit(
            volume, stroke.x, stroke.z,
            Math.cos(angle), Math.sin(angle),
            'terra', this.gameHours - 30, grassyAt(stroke.x, stroke.z),
            terrainHeight, terrainSlope, stroke.r,
          );
        }
        migratedIndex++;
      }
    }
    // Layout novo: soterrados mudaram de lugar, então o já pego
    // volta inteiro em vez de apagar um soterrado diferente.
    if (!layoutMigrated && Array.isArray(data.buriedTaken)) {
      for (const id of data.buriedTaken) {
        if (Number.isInteger(id)) this.buriedTaken.add(id);
      }
    }
    // Soterrado já escavado até a profundidade dele continua
    // revelado ao carregar.
    for (const spot of this.buried) {
      if (!this.buriedTaken.has(spot.id)
        && this.depressionAt(spot.x, spot.z) >= spot.depth - 0.13) {
        this.buriedRevealed.add(spot.id);
      }
    }
    if (Array.isArray(data.carcasses)) {
      for (const rawSaved of data.carcasses) {
        const saved = positionScale === 1 ? rawSaved : {
          ...rawSaved,
          x: rawSaved.x * positionScale,
          z: rawSaved.z * positionScale,
        };
        if (!saved || !SPECIES[saved.species] || !Array.isArray(saved.parts)
          || saved.parts.length === 0) continue;
        const migratedParts = migrateCarcassParts(
          saved.species,
          saved.parts.filter((part) => ITEM_META[part]),
        );
        if (migratedParts.length === 0) continue;
        // Esqueleto persiste até coletar: prazo vencido não apaga.
        if (saved.expiresAt <= Date.now()
          && carcassStage(saved.species, migratedParts) !== 'esqueleto') continue;
        if (layoutMigrated) {
          const h = terrainHeight(saved.x, saved.z);
          const valid = saved.species === 'peixe'
            ? h < -0.5
            : h > -0.3 && terrainSlope(saved.x, saved.z) < 0.65;
          if (!valid) continue;
        }
        // Carcaça toma o animal mais longe do spawn: as âncoras
        // perto da praia continuam vivas e visíveis ao carregar.
        const animal = this.animals
          .filter((a) => a.species === saved.species && a.state !== 'morto')
          .sort((a, b) => {
            const da = Math.hypot(
              a.group.position.x - CONFIG.player.spawn.x,
              a.group.position.z - CONFIG.player.spawn.z,
            );
            const db = Math.hypot(
              b.group.position.x - CONFIG.player.spawn.x,
              b.group.position.z - CONFIG.player.spawn.z,
            );
            return db - da;
          })[0];
        if (!animal) continue;
        animal.state = 'morto';
        animal.group.position.set(saved.x, 0, saved.z);
        animal.heading = saved.rot ?? 0;
        animal.carcassParts = migratedParts;
        animal.expiresAt = saved.expiresAt;
        animal.group.visible = true;
        animal.speed = 0;
        this.applyCarcassStage(animal);
        this.placeOnGround(animal, 0, true);
        this.animateAnimal(animal, 0, 0);
      }
    }
    // Monte antigo salvo sobre o buraco assenta ao lado (v22).
    this.earth.settleMoundsAwayFromDigs();
    this.deform();
    this.rebuildBuriedMarkers();
  }

  reset(): void {
    this.earth.clear();
    this.pendingDig = null;
    this.buriedTaken.clear();
    this.buriedRevealed.clear();
    this.redistributePopulation();
    this.deform();
    this.rebuildBuriedMarkers();
  }

  // --- Bancada de closes (preview) --------------------------------------------

  /** Fotografia da população (bancada/teste visual). */
  populationSnapshot(): Array<{
    species: Species; state: AnimalState; x: number; y: number; z: number;
    visible: boolean; groupId: number; index: number;
    suspicion: number; threshold: number; reaction: number;
    identified: boolean; distracted: boolean; alertPose: number;
    heading: number; gazeHeading: number;
    waterState: AnimalWaterState; brushFactor: number; swimStamina: number;
    carryingPlayer: boolean; rideShake: number; speed: number;
  }> {
    return this.animals.map((a) => ({
      species: a.species,
      state: a.state,
      groupId: a.groupId,
      index: a.index,
      x: a.group.position.x,
      y: a.group.position.y,
      z: a.group.position.z,
      visible: a.group.visible,
      suspicion: a.suspicion,
      threshold: a.temperament.threshold,
      reaction: a.temperament.reaction,
      identified: a.identified,
      distracted: a.distractedT > 0,
      alertPose: a.alertPose,
      heading: a.heading,
      gazeHeading: a.gazeHeading,
      waterState: a.waterState,
      brushFactor: a.brushFactor,
      swimStamina: a.swimStamina,
      carryingPlayer: a.carryingPlayer,
      rideShake: a.rideShake,
      speed: a.speed,
    }));
  }

  /** Posiciona um animal da espécie para a bancada de closes. */
  debugPlace(species: Species, x: number, z: number, heading: number, dead = false): void {
    const animal = this.animals.find((a) => a.species === species && a.state !== 'morto')
      ?? this.animals.find((a) => a.species === species);
    if (!animal) return;
    animal.group.position.set(x, 0, z);
    animal.heading = heading;
    animal.state = dead ? 'morto' : species === 'borboleta' ? 'voar' : 'pastar';
    animal.flyHeight = species === 'borboleta' && !dead ? 1.15 : 0;
    if (dead) {
      animal.carcassParts = [...SPECIES[species].yields];
      animal.expiresAt = Date.now() + 600_000;
    }
    animal.group.visible = true;
    animal.speed = 0;
    this.resetPerception(animal);
    if (dead) this.applyCarcassStage(animal);
    else this.restoreAliveVisual(animal);
    this.placeOnGround(animal, 0, true);
    this.animateAnimal(animal, 0, 0);
  }

  /** Carcaça num estágio da ordem, para a bancada de closes. */
  debugCarcass(
    species: Species, x: number, z: number, heading: number,
    stage: 'inteira' | 'sem_couro' | 'esqueleto',
  ): void {
    this.debugPlace(species, x, z, heading, true);
    const animal = this.animals.find(
      (a) => a.species === species && a.state === 'morto'
        && Math.abs(a.group.position.x - x) < 0.01
        && Math.abs(a.group.position.z - z) < 0.01,
    );
    if (!animal) return;
    const full = SPECIES[species].yields;
    animal.carcassParts = stage === 'inteira' ? [...full]
      : stage === 'esqueleto' ? full.filter((part) => part === 'osso')
      : full.slice(full.findIndex((part) => part === 'carne_crua'));
    if (animal.carcassParts.length === 0) animal.carcassParts = [...full];
    this.applyCarcassStage(animal);
    this.placeOnGround(animal, 0, true);
    this.animateAnimal(animal, 0, 0);
  }

  /** Cava direto num ponto (bancada/teste visual). */
  debugDig(x: number, z: number, level: number): void {
    const depth = Math.min(HOLE_MAX_DEPTH, Math.max(0, level * HOLE_STEP));
    let near = -1;
    for (let i = 0; i < this.earth.digCount; i++) {
      if (Math.hypot(this.earth.digX[i] - x, this.earth.digZ[i] - z) < 0.2) {
        near = i; break;
      }
    }
    if (near >= 0) this.earth.digDepth[near] = depth;
    else if (depth > 0) {
      const volume = this.earth.excavatedVolume(x, z, DIG_RADIUS, depth);
      this.addStroke({ x, z, r: DIG_RADIUS, depth });
      const placed = this.earth.deposit(
        Math.max(volume, 0.02), x, z, 1, 0.35,
        'terra', this.gameHours, grassyAt(x, z),
        terrainHeight, terrainSlope, DIG_RADIUS,
      );
      this.deformAround(x, z, placed.x, placed.z);
      return;
    }
    this.deform({ x, z, radius: DIG_RADIUS + 0.45 });
  }

  /** Fotografia da terra (bancada/teste): buracos, montes, volumes. */
  debugEarth(): {
    digs: number; mounds: number; moundVolume: number;
    depressionAt: (x: number, z: number) => number;
    moundAt: (x: number, z: number) => number;
  } {
    return {
      digs: this.earth.digCount,
      mounds: this.earth.moundCount,
      moundVolume: this.earth.moundVolumeTotal(),
      depressionAt: (x, z) => this.depressionAt(x, z),
      moundAt: (x, z) => this.moundAt(x, z),
    };
  }

  /** Perfil do subsolo num ponto (bancada/teste): camadas por fatia. */
  debugSoilProfile(x: number, z: number): SoilLayer[] {
    return Array.from(
      { length: HOLE_MAX_LEVEL },
      (_, level) => this.layerAtPoint(x, z, level * HOLE_STEP),
    );
  }

  /** Soterrados e profundidade (bancada/teste). */
  debugBuried(): BuriedSpot[] {
    return this.buried.map((spot) => ({ ...spot }));
  }
}
