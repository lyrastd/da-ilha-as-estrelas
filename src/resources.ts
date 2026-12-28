import * as THREE from 'three';
import { CONFIG } from './config';
import {
  advanceGameHours, dayPeriod, formatHour, hourOfDay, START_HOUR,
  sunState,
} from './daynight';
import { BookView, buildBookPages, buildLoosePage } from './book';
import {
  clearOfTrees, coastMetrics, coastRadiusAtAngle, sourceDensity, type Clearing,
} from './density';
import { iconSvg } from './icons';
import { ArmView } from './armview';
import { PlayerBody } from './player-body';
import {
  SHIP_FUEL_KEY, modalBlocksGameKey, touchPromptLabel,
} from './ui-flow';
import {
  buildHandViewModelsSteps, buildToolModelsSteps,
} from './handview';
import {
  Exploration, cabinSpec, fullCabinComponents, fullWreckComponents,
  migrateLegacyWreck, wreckSpec,
  type CabinComponentId, type Interactable, type WreckComponentId, type WreckResource,
} from './exploration';
import { ChunkedInstances } from './culling';
import { cachedGrid, PointGrid } from './spatial';
import {
  defaultGraphicsSettings, normalizeGraphicsSettings,
  type GraphicsSettings,
} from './graphics';
import { mergeGeometries } from './geometry';
import {
  brushSlowFactorAt, groundAlignQuaternion, pushOutOfRocks, rockClass,
  rockTopHeight, rockVisualScale,
  rockYield, terrainHeight, terrainSlope,
  type CircleCollider, type RockSpot, type SlowZone, type Vegetation,
} from './island';
import {
  ALL_PROJECT_KEYS, ALL_RECIPE_KEYS, AXE_KINDS, BOOK_RECIPES, BOOK_SPOTS,
  CUT_KINDS, IMPACT_KINDS, ITEM_IDS, ITEM_META, MAX_COMPONENTS, MAX_QTY_PER_TYPE,
  PAGE_RECIPES, PICK_KINDS, RECIPE_TEXT, RECIPES, TOOL_KINDS, TOOL_META,
  allocateConsumption, assignPartConditions, breakTool, disassemble,
  emptyInventory, evaluateConstruction, migrateCrafted, migrateLoose,
  CONSTRUCTION_FAIL_MESSAGE, drinkShell, fillShell, returnPart, toolComponentUnits, toolIntegrity,
  recipeLine, toolDisplayName, toolPower, toolReachBonus, toolSwingCooldown, toolSwingFactor,
  MOTOR_FUEL_SECONDS, MOTOR_INITIAL_FUEL, MOTOR_MAX_SPEED, PAPER_FIBER_PER_SHEET,
  PAPER_PRESS_FIBER_CAP, PAPER_PRESS_WATER_CAP, PROJECTS, addNotebookPage,
  advancePaperPress, annotateNotebook, craftTargetProgress, craftTargets,
  initialPaperPress, normalizeNotebook, normalizePaperPress,
  notebookBlankPages, projectByKey, projectProgress, projectToolParts,
  recipeDrawing, startPaperPress,
  toolApplicability, toolDurabilityHits, totalAvailable, weakestPartCondition, wearToolParts,
  type AllocatedUnit, type BookSpot, type ConstructionContext,
  type ConstructionSelection, type CraftedItem, type Inventory,
  type ItemId, type LoosePart, type NotebookState, type PaperPressState,
  type ToolKind, type ToolTargetKind,
} from './items';
import { lerp, makeRng } from './noise';
import { SHELL_PALETTE, shellCluster, type ShellSpec } from './shells';
import { Wildlife, type AimedLayer4, type Layer4Save } from './wildlife';
import { chooseAnimalSupport } from './animal-bonds';
import type { Species } from './animals';
import { MarineLife } from './marineview';
import { sounds } from './audio';
import { SEASON_DAYS, seasonAt, type ClimateState } from './climate';
import {
  APPARATUS_UPGRADE_META, APPARATUS_UPGRADE_ORDER,
  EXPERIMENT_JOINT_LABEL, LOG_SPECS, STACK_CAPACITY, YARD_RADIUS,
  applyExperimentTest, cutLog, distanceToLogAxis, emptyApparatusUpgrades,
  emptyExperiment, evaluateExperiment, experimentMaxLevel,
  heldSpeedFactor, insideYard, logRestPose, nextApparatusUpgrade,
  normalizeLayer5, stackSlotWorld, yardPlacement,
  type ApparatusUpgrade, type ApparatusYard, type ExperimentJoint,
  type ExperimentPiece, type Layer5Save, type LogSize, type PhysicalLog,
} from './logs';
import { footstepStride } from './sound-events';
import { waveHeightAt } from './waves';
import { wheelSteps } from './hand-cycle';
import {
  HOTBAR_SLOTS, emptyHotbar, hotbarIndexOf, nextHotbarIndex,
  normalizeHotbar, placeHotbarEntry, seedHotbar, type HotbarEntry,
} from './hotbar';
import {
  handUseAction, withinAimReach, type HandUseAction,
} from './hand-use';
import {
  advanceFire, canIgnite, createFireNode, fireCollapseState,
  fireCoverage, fireFrontSample, fireLocalToWorld, fireNodeSeed,
  fireShapeBox, fireWorldToLocal, igniteNode,
  igniteRefusal, normalizeSavedFire, restoreFireNode, saveFireNode,
  type FireAxis, type FireNode, type FirePoint, type FireShape,
  type FlammableMaterial, type SavedFireNode,
} from './fire';
import {
  advanceSurvival, applyAnimalDamage, drinkWater, eatFood,
  initialSurvival, isFoodId, normalizeSurvival, recoverFromCollapse,
  recoverFromDeath, survivalEffects,
  type FoodId, type SurvivalEffects, type SurvivalState,
} from './survival';
import {
  BillboardSprite, impostorFade, type BillboardKind,
} from './billboard';
import {
  collapseDirection, evaluateStructureSupport, footprintSamples,
  looseBodyAt, pointSupported, rotatedPoint, stepLooseBody,
  type LooseBody, type LooseBodyOptions, type SupportPoint,
} from './support';
import {
  advanceRoast, flipRoast, heatRate, meatColorHex, newRoast,
  normalizeRoast, roastProgress, roastStage, ROAST_TIMES,
  type RoastFood, type RoastState,
} from './roasting';
import {
  addFuel, advanceCampfire, campfirePlacement, campfireRadius, collectAsh,
  collectableAsh, dismantleReturns, fireIntensity, formatBurnTime, fuelSpec,
  igniteCampfire, igniteSeconds, initialCampfire, isFuel, makeFuelLoad,
  normalizeCampfire, portableFireSubmerged, portableFuelSeconds,
  smotherCampfire, totalFuelSeconds,
  type Campfire, type CampfireKind,
} from './campfire';
import { creativeStockValue } from './creative';
import { VILLAGE_SHIPS, type VillageSupportHit } from './village';
import {
  VILLAGE_BARRELS, VILLAGE_CRATES, VILLAGE_SHIP_OLD_BERTHS,
  VILLAGE_STALLS,
} from './world-layout';
import {
  buildImportedShip, updateImportedShip,
  type ImportedShipVisual,
} from './ship-model';
import { VillageNpcs, type NpcPerformanceSettings } from './npcs';
import {
  NPC_DEFINITIONS, askNpcName, normalizeKnownNpcIds,
  type SavedNpc,
} from './npc-logic';
import {
  BOAT_TANK_CAPACITY, CONTAINER_FUEL_UNITS, DISTILLER_HEAT_CAP,
  DISTILLER_READY_CAP, DISTILLER_RESIN_CAP, RESIN_PER_BATCH,
  SHIP_TANK_CAPACITY, advanceDistiller, advanceShipTanks,
  consumeMotorFuel, consumeShipFuel, harvestResin, initialDistiller, initialShipTanks,
  motorFuelSource, motorPower, normalizeDistiller, normalizeRefined,
  normalizeResinTree, normalizeShipTanks, pourContainerIntoTank,
  resinAvailable, shipAlarmActive, startDistilling, stealShipFuel,
  tankPercent, type DistillerState, type ShipTank, type ShipTanksState,
} from './fuel';
import {
  BOAT_DECK_SPECS, HELM_CONTROLS, MOTOR_CABIN, MOTOR_THROTTLE_LABELS,
  SHIP_DECK_ITEMS, SHIP_HULL_PROFILE, shipDeckHalfWidthAt,
  shipHullSectionAt,
  advanceBoatWaveState, advanceMotorSpeed, boatCoastSpeed,
  advanceAnchoredBoat, advanceDeckAnchor, advanceHelmSteering,
  advanceShipSailAmount, advanceShipSailSpeed, anchorDropPoint,
  helmGripPoints, initialShipSail, normalizeShipSail,
  shipSailCloth, shipSailDrive,
  boatDeckContains, boatDeckHeightAt, boatHelmEye, clampDeckWalk,
  deckAnchorWorld, isLandingOnBoatDeck, normalizeBoatAnchor,
  boatCollisionCircles, boatLocalPointToWorld, boatLocalToWorld, boatOverlapDepth,
  boatWavePose, type BoatWaveState,
  boatWorldToLocal, motorFuelRate, motorTargetSpeed, motorTurnRate,
  normalizeMotorRudder, normalizeMotorThrottle,
  resolveBoatCollision, resolveBoatPlayerCollision,
  type BoatAnchorState, type BoatCollisionBody, type BoatKind,
  type ShipSailState,
  type DeckAnchor,
  type MotorThrottleLevel,
} from './boats';
import {
  BOAT_PART_LABELS, advanceBoatSinking, armBoatLeak,
  boatPartBurnProgress, boatSalvageYield, initialBoatSinking,
  normalizeBoatSinking,
  type BoatBurnPart, type BoatSinkingState,
} from './sinking';
import {
  WATCHTOWER, watchtowerGuardColliders, watchtowerLadderSteps,
  watchtowerLadderSupportY,
  watchtowerRoofRotationX,
} from './structures';
import {
  ACTIVE_ISLAND, ACTIVE_ISLAND_KEY, CREATIVE_MODE, CROSSING_ROUTE_HALF_WIDTH,
  ISLAND_PROFILES, ISLAND_SAVE_KEYS, LEGACY_SAVE_KEYS, SHARED_SAVE_KEY,
  VILLAGE_CENTER, VILLAGE_HOUSES, VILLAGE_PORT, crossingDestination, globalPosition,
  insideVillageBuiltArea, mergeSave, partitionSave, seaCurrentAt,
  type IslandId,
} from './world';

/**
 * Camada 2: coleta de recursos + inventário base.
 * Cinco recursos determinísticos pela seed, coerentes com o bioma:
 * galhos na mata, pedras em encostas/praia, fibra em tufos altos,
 * frutas em arbustos e conchas na faixa de praia.
 * Coletar esconde a instância, sobe o contador e agenda respawn lento
 * que só acontece longe do jogador. Inventário e coletados persistem
 * em localStorage. Sem crafting/ferramentas/fome — camadas futuras.
 * Fonte ≠ rendimento: arbusto de fruta e tufo de fibra são fontes
 * permanentes — colher tira uma porção por vez (frutinha/lâmina,
 * quantidade limitada) e as porções renascem devagar; esvaziada, a
 * fonte fica no mundo sem prompt. Itens soltos (galho, pedra, concha)
 * somem ao coletar.
 *
 * Camada 3: construção de itens compatíveis por experimento livre (lógica
 * pura em items.ts), ferramentas com partes reaproveitáveis, fogueira/
 * abrigo colocáveis e pontos de exploração com livro escondido
 * (exploration.ts). Este sistema continua dono de inventário, mira,
 * HUD e persistência — tudo num save só, migrando o da Camada 2.
 */

export type ResourceType =
  | 'galho' | 'pedra' | 'fibra' | 'fruta' | 'concha'
  | 'fruta_dourada' | 'erva' | 'bambu' | 'flor' | 'galho_seco';

// Ordem importa: tipos antigos primeiro (posições/índices do save
// não mudam), flora nova entra depois no mesmo sorteio.
const TYPES: ResourceType[] = [
  'galho', 'pedra', 'fibra', 'fruta', 'concha',
  'fruta_dourada', 'erva', 'bambu', 'flor',
  // Galho seco entra por último: o sorteio dos tipos antigos (e
  // os índices do save) não se desloca.
  'galho_seco',
];

const META: Record<ResourceType, { label: string; plural: string }> = {
  galho: { label: 'Galho', plural: 'Galhos' },
  pedra: { label: 'Pedra', plural: 'Pedras' },
  fibra: { label: 'Fibra', plural: 'Fibras' },
  fruta: { label: 'Fruta', plural: 'Frutas' },
  concha: { label: 'Concha', plural: 'Conchas' },
  fruta_dourada: { label: 'Fruta dourada', plural: 'Frutas douradas' },
  erva: { label: 'Erva', plural: 'Ervas' },
  bambu: { label: 'Bambu', plural: 'Bambus' },
  flor: { label: 'Flor', plural: 'Flores' },
  galho_seco: { label: 'Galho seco', plural: 'Galhos secos' },
};

// No criativo não há legado: as chaves vazias nunca são lidas
// nem apagadas (o progresso normal fica intacto).
const SAVE_KEY = LEGACY_SAVE_KEYS[0] ?? '';
const OLD_SAVE_KEY = LEGACY_SAVE_KEYS[1] ?? '';
/**
 * Versão do layout do mundo (posições de árvores/pedras/fontes).
 * 2 = regiões de densidade (orla limpa, mata densa, clareiras).
 * 3 = vegetação no meio da ilha (tetos de altura corrigidos) e
 * arbusto fora de tronco.
 * 4 = ilha assimétrica, relevo mais suave, areia larga x costa
 * rochosa com matacões: as posições mudaram de novo, então o
 * estado de esgotamento guardado por índice/id do layout antigo é
 * descartado na migração — fonte, árvore e pedra voltam inteiras
 * no lugar novo, em vez de o estado cair numa fonte diferente da
 * que o jogador colheu. Inventário, itens construídos, livro,
 * naufrágio, cabana e estruturas colocadas são preservados.
 * 5 = ilha triplicada (v25). 6 = ilha no dobro + streaming
 * (Camada 5 · v2). 7 = ilha de 160 m e densidade menor
 * (Camada 5 · v3). 8 = meio-termo de 120 m (Camada 5 · v4).
 * 9 = volta ao raio original de 95 m (Camada 5 · v6):
 * posições acompanham a razão dos raios, mesmo lugar
 * relativo, sem perder alteração do jogador.
 */
const WORLD_LAYOUT_VERSION = 9;
/** Distância mínima do jogador para um recurso reaparecer. */
const RESPAWN_MIN_PLAYER_DIST = 25;

/** Porções por fonte: quantidade limitada, colhe uma a uma. */
const PORTIONS: Partial<Record<ResourceType, number>> = {
  fruta: 9, fibra: 6, fruta_dourada: 7, erva: 5, bambu: 5, flor: 4,
};

/** Fonte permanente (arbusto/tufo) em vez de item solto que some. */
function isSource(type: ResourceType): boolean {
  return PORTIONS[type] !== undefined;
}

interface ResourceItem {
  id: string;
  type: ResourceType;
  index: number;
  x: number;
  y: number;
  z: number;
  scale: number;
  rotation: number;
  tint: number;
  /**
   * Coletável agora. Item solto: está no mundo. Fonte: tem porção
   * (a fonte em si é permanente e nunca some).
   */
  available: boolean;
  /** Epoch ms em que pode reaparecer (0 = disponível; não vale p/ fonte). */
  respawnAt: number;
  /** Deslocamentos das frutinhas (só fruta), relativos ao arbusto. */
  berries?: THREE.Vector3[];
  /** Lâminas do tufo (só fibra): posição/inclinação de cada porção. */
  blades?: Array<{ x: number; z: number; tiltX: number; tiltZ: number; h: number }>;
  /** Conchas do ponto, em conjunto variado (só concha). */
  shells?: ShellSpec[];
  /** Primeira instância das conchas deste ponto no InstancedMesh. */
  shellStart?: number;
  /** Quais porções estão na fonte (só fruta/fibra). */
  portionPresent?: boolean[];
  /** Epoch ms em que cada porção ausente pode renascer (só fruta/fibra). */
  portionRespawnAt?: number[];
  /** Ponto original de nascimento (renascimento volta para cá). */
  originX: number;
  originY: number;
  originZ: number;
  /** Corpo solto: sem apoio, cai/tomba/rola até pousar (v13). */
  body: LooseBody;
  falling: boolean;
  /** Conchas espalhadas depois da queda (0 = conjunto original). */
  shellSpread?: number;
}

/** Estrutura colocável no chão (fogueira/abrigo/mesa e variações). */
export type PlacedKind =
  | 'fogueira' | 'fogueira_grande' | 'abrigo' | 'abrigo_reforcado' | 'mesa'
  | 'lampiao' | 'barco'
  // v13: prensa de papel e veículos de projeto.
  | 'prensa_papel' | 'jangada' | 'barco_motor' | 'torre_vigia'
  // Camada 7: destilador primitivo (estrutura processadora) e
  // navio da vila pilotável (v3; nunca item de inventário).
  | 'destilador' | 'navio';

/** Mesa guardando itens de verdade (v13): unidades com desgaste. */
export interface WorkbenchState {
  mode: 'inventar' | 'alvo';
  target: string | null;
  stored: AllocatedUnit[];
}

/** Projeto desenhado na folha, com as partes já depositadas. */
export interface ActiveProject {
  key: string;
  stored: AllocatedUnit[];
}
export interface PlacedStructure {
  kind: PlacedKind;
  x: number; y: number; z: number; rot: number;
  /** Identidade do navio da vila (0/1, modelo importado duplicado v26): tanque e vaga dele. */
  shipIndex?: number;
  /** Legado: epoch ms em que o fogo apagava (migra para combustível). */
  until?: number;
  /** Legado: fogo já apagou (migra para cinzas). */
  expired?: boolean;
  /** Estado da fogueira como sistema (v10): combustível, cinzas, pedras. */
  fire?: Campfire;
  /** Tripé de churrasco montado sobre a fogueira (v11) + carne. */
  tripe?: { meat: RoastState | null };
  /** Integridade da estrutura (abrigo reforçado = 2, simples = 1). */
  integrity?: number;
  /** Partes consumidas pelo fogo (vela, cabine…), v9. */
  burnedParts?: string[];
  /** Desabou por falta de base (v13): vira escombro coletável. */
  collapsed?: boolean;
  collapseDirX?: number;
  collapseDirZ?: number;
  /** Pose atual: quanto desceu e inclinação local (persiste). */
  drop?: number;
  tiltX?: number;
  tiltZ?: number;
  /** Balanço vigente da embarcação nas ondas (v13, runtime). */
  pitch?: number;
  roll?: number;
  /** Lampião colocado/pendurado: a ferramenta inteira guardada. */
  lamp?: { tool: CraftedItem; hung: boolean };
  /** Barco: velocidade com inércia, encalhe e tronco de carga. */
  boat?: {
    speed: number;
    grounded: boolean;
    cargoLogId: string | null;
    /** Segundos de lenha na caldeira (só barco a motor). */
    fuel?: number;
    /** Refinado no tanque (Camada 7), em unidades; viaja. */
    refined?: number;
    /** Alavanca deixável do motor (v8): -1 ré … 4 máxima. */
    throttle?: MotorThrottleLevel;
    /** Timão/leme do motor (v8): -1 bombordo … 1 estibordo. */
    rudder?: number;
    /** Direção suavizada da cana (v26, barco/jangada; runtime). */
    steering?: number;
    /** Queimando sobre a água: vazamento, alagamento e naufrágio (v12). */
    sinking?: BoatSinkingState;
    /** Âncora lançada (Camada 7 · v7): ponto no fundo; persiste. */
    anchor?: BoatAnchorState;
    /** Vela do navio (Camada 7 · v8): enrolada/desenrolada; persiste. */
    sail?: ShipSailState;
  };
  /** Mesa de trabalho guardando itens/modo/alvo (v13). */
  workbench?: WorkbenchState;
  /** Prensa de papel: fibra, água, folhas prontas, prensando. */
  press?: PaperPressState;
  /** Destilador (Camada 7): resina, calor, prontos, fornada. */
  distiller?: DistillerState;
}
const PLACED_KINDS: PlacedKind[] = [
  'fogueira', 'fogueira_grande', 'abrigo', 'abrigo_reforcado', 'mesa',
  'lampiao', 'barco', 'prensa_papel', 'jangada', 'barco_motor', 'torre_vigia',
  'destilador', 'navio',
];
const BOAT_KINDS: BoatKind[] = ['barco', 'jangada', 'barco_motor', 'navio'];
function isBoatKind(kind: PlacedKind): kind is BoatKind {
  return (BOAT_KINDS as PlacedKind[]).includes(kind);
}
/** Motor com alavanca/freio/timão na tela: barco a motor e navio. */
function isMotorKind(kind: PlacedKind): boolean {
  return kind === 'barco_motor' || kind === 'navio';
}
/** Lado do tanque do navio (local X): voltado para o píer na vaga. */
function shipTankSide(shipIndex: number): number {
  const ship = VILLAGE_SHIPS[shipIndex];
  return ship ? Math.sign(ship.tankX - ship.x) || 1 : 1;
}

/**
 * Identidade do navio v26: os dois cascos são o importado
 * duplicado (índices 0/1). Save da v14–v25 tinha três: o
 * importado era o 2 e vira 0; os anteriores 0/1 somem (o
 * duplicado nasce na vaga que faltar). Índice avulso fora de
 * 0/1/2 volta null.
 */
function migrateShipIndex(index: unknown): number | null {
  if (index === 2) return 0;
  if (index === 0 || index === 1) return index;
  return null;
}

/**
 * Casco loftado (Camada 7 · v8): estações ao longo do eixo Z
 * (proa +Z) com meia-largura, borda (sheer) subindo para a
 * proa e quilha em V que encontra a roda de proa — silhueta
 * de barco de verdade, não tábua plana com cone nas pontas.
 * Popa com espelho (transom) mais estreito que o meio. Faixas
 * de tábua por cor de vértice, borda/cinta seguindo a curva
 * da sheer e roda de proa inclinada. O material do casco deve
 * ter vertexColors para as faixas aparecerem.
 */
function buildHullGroup(options: {
  length: number;
  halfBeam: number;
  depth: number;
  sheerMid: number;
  sheerBow: number;
  sheerStern: number;
  railRadius: number;
}, hullMat: THREE.Material, railMat: THREE.Material): THREE.Group {
  const group = new THREE.Group();
  const stations = 15;
  const rows = 7; // borda esq → quilha → borda dir
  const smooth = (a: number, b: number, x: number): number => {
    const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
    return t * t * (3 - 2 * t);
  };
  const profile = (t: number) => {
    // t: -1 popa … +1 proa
    const bowTaper = Math.pow(1 - smooth(0.05, 1, t), 0.62);
    const sternTaper = 1 - 0.24 * smooth(0.45, 1, -t);
    const half = Math.max(0.015, options.halfBeam
      * Math.min(1, bowTaper + 0.02) * sternTaper
      * (0.94 + 0.06 * Math.cos(t * Math.PI * 0.5)));
    const sheer = options.sheerMid
      + (options.sheerBow - options.sheerMid) * Math.pow(smooth(0.3, 1, t), 1.6)
      + (options.sheerStern - options.sheerMid) * Math.pow(smooth(0.35, 1, -t), 1.6);
    const keel = -options.depth
      * (1 - Math.pow(smooth(0.45, 1, t), 1.7))
      * (1 - 0.42 * smooth(0.5, 1, -t))
      + (sheer - 0.04) * Math.pow(smooth(0.82, 1, t), 2.2);
    return { half, sheer, keel, z: t * options.length / 2 };
  };
  const sectionPoint = (
    t: number, row: number,
  ): [number, number, number] => {
    const { half, sheer, keel, z } = profile(t);
    // row 0..6: -1..1 atravessando a seção em V arredondado
    const u = row / (rows - 1) * 2 - 1;
    const x = Math.sign(u) * half * Math.pow(Math.abs(u), 0.72);
    const y = keel + (sheer - keel) * Math.pow(Math.abs(u), 2.35);
    return [x, y, z];
  };
  const positions: number[] = [];
  const colors: number[] = [];
  const pushTri = (
    a: [number, number, number], b: [number, number, number],
    c: [number, number, number], shade: number,
  ) => {
    positions.push(...a, ...b, ...c);
    for (let i = 0; i < 3; i++) colors.push(shade, shade, shade);
  };
  for (let i = 0; i < stations - 1; i++) {
    const t0 = i / (stations - 1) * 2 - 1;
    const t1 = (i + 1) / (stations - 1) * 2 - 1;
    for (let row = 0; row < rows - 1; row++) {
      const shade = row % 2 === 0 ? 1 : 0.82;
      const a = sectionPoint(t0, row);
      const b = sectionPoint(t1, row);
      const c = sectionPoint(t1, row + 1);
      const d = sectionPoint(t0, row + 1);
      pushTri(a, b, d, shade);
      pushTri(b, c, d, shade);
    }
  }
  // Espelho da popa fechando a seção de trás.
  const sternCenter: [number, number, number] = [
    0, (profile(-1).sheer + profile(-1).keel) / 2, -options.length / 2,
  ];
  for (let row = 0; row < rows - 1; row++) {
    pushTri(
      sectionPoint(-1, row + 1), sectionPoint(-1, row), sternCenter, 0.9,
    );
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geo.computeVertexNormals();
  const hull = new THREE.Mesh(geo, hullMat);
  hull.castShadow = true;
  hull.receiveShadow = true;
  group.add(hull);
  // Borda (gunwale) e cinta lateral seguindo a sheer.
  const segment = (
    a: THREE.Vector3, b: THREE.Vector3, radius: number,
  ) => {
    const dir = b.clone().sub(a);
    const len = dir.length();
    if (len < 0.01) return;
    const mesh = new THREE.Mesh(
      new THREE.CylinderGeometry(radius, radius, len, 6), railMat,
    );
    mesh.position.copy(a).add(b).multiplyScalar(0.5);
    mesh.quaternion.setFromUnitVectors(
      new THREE.Vector3(0, 1, 0), dir.normalize(),
    );
    mesh.castShadow = true;
    group.add(mesh);
  };
  for (const side of [-1, 1]) {
    let prevRail: THREE.Vector3 | null = null;
    let prevStrake: THREE.Vector3 | null = null;
    for (let i = 0; i < stations; i++) {
      const t = i / (stations - 1) * 2 - 1;
      const { half, sheer, keel, z } = profile(t);
      const rail = new THREE.Vector3(side * half, sheer + 0.02, z);
      const strakeY = keel + (sheer - keel) * 0.62;
      const strake = new THREE.Vector3(
        side * (half * 0.93 + 0.015), strakeY, z,
      );
      if (prevRail) segment(prevRail, rail, options.railRadius);
      if (prevStrake && t < 0.92) {
        segment(prevStrake, strake, options.railRadius * 0.62);
      }
      prevRail = rail;
      prevStrake = strake;
    }
  }
  // Roda de proa: peça inclinada da quilha até o topo da proa.
  const bow = profile(1);
  segment(
    new THREE.Vector3(0, bow.keel - options.depth * 0.55,
      options.length / 2 - options.length * 0.09),
    new THREE.Vector3(0, bow.sheer + 0.1, options.length / 2 + 0.03),
    options.railRadius * 1.25,
  );
  // Quilha aparente sob o fundo.
  segment(
    new THREE.Vector3(0, -options.depth - 0.03, -options.length * 0.34),
    new THREE.Vector3(0, -options.depth * 0.82, options.length * 0.3),
    options.railRadius * 0.9,
  );
  return group;
}

/**
 * Chão do navio moldado pelo casco (Camada 7 · v9): estações
 * ao longo do comprimento, cada uma com a meia-largura que a
 * seção do casco tem na altura do convés (shipDeckHalfWidthAt,
 * a mesma do apoio andável). Atrás chega ao espelho da popa,
 * na proa afila até a roda — nada de retângulo faltando atrás
 * e vazando nos cantos da frente. Tábuas por cor de vértice e
 * saia lateral descendo até encostar no casco.
 */
function buildShipDeckGroup(
  deckY: number, deckMat: THREE.Material,
): THREE.Group {
  const group = new THREE.Group();
  const stations = 41;
  const cols = 13;
  const zMin = -SHIP_HULL_PROFILE.length / 2 + 0.1;
  const zMax = 7.18;
  const positions: number[] = [];
  const colors: number[] = [];
  const point = (
    i: number, col: number, drop = 0,
  ): [number, number, number] => {
    const z = zMin + (zMax - zMin) * (i / (stations - 1));
    const half = shipDeckHalfWidthAt(z, deckY);
    const x = (col / (cols - 1) * 2 - 1) * half;
    return [x, deckY - drop, z];
  };
  const shadeAt = (x: number): number => {
    // Tábua longitudinal: faixa alternada com junta escura.
    const band = Math.floor((x + 3) / 0.62);
    const inBand = ((x + 3) % 0.62) / 0.62;
    const seam = inBand < 0.08 || inBand > 0.94 ? 0.55 : 1;
    return (band % 2 === 0 ? 1 : 0.88) * seam;
  };
  const pushTri = (
    a: [number, number, number], b: [number, number, number],
    c: [number, number, number], shade: number,
  ) => {
    positions.push(...a, ...b, ...c);
    for (let k = 0; k < 3; k++) colors.push(shade, shade, shade);
  };
  for (let i = 0; i < stations - 1; i++) {
    for (let col = 0; col < cols - 1; col++) {
      const a = point(i, col);
      const b = point(i + 1, col);
      const c = point(i + 1, col + 1);
      const d = point(i, col + 1);
      const shade = shadeAt((a[0] + c[0]) / 2);
      pushTri(a, d, b, shade);
      pushTri(b, d, c, shade);
    }
    // Saias laterais: a borda do chão desce e encosta no casco.
    for (const col of [0, cols - 1]) {
      const top0 = point(i, col);
      const top1 = point(i + 1, col);
      const low0 = point(i, col, 0.2);
      const low1 = point(i + 1, col, 0.2);
      if (col === 0) {
        pushTri(top0, top1, low0, 0.72);
        pushTri(top1, low1, low0, 0.72);
      } else {
        pushTri(top0, low0, top1, 0.72);
        pushTri(top1, low0, low1, 0.72);
      }
    }
  }
  // Fecho da popa: a última estação desce até o espelho.
  for (let col = 0; col < cols - 1; col++) {
    const a = point(0, col);
    const b = point(0, col + 1);
    const lowA = point(0, col, 0.2);
    const lowB = point(0, col + 1, 0.2);
    pushTri(a, lowA, b, 0.72);
    pushTri(b, lowA, lowB, 0.72);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geo.computeVertexNormals();
  const deck = new THREE.Mesh(geo, deckMat);
  deck.castShadow = true;
  deck.receiveShadow = true;
  group.add(deck);
  return group;
}

function isCampfireKind(kind: PlacedKind | 'tripe'): kind is CampfireKind {
  return kind === 'fogueira' || kind === 'fogueira_grande';
}

interface SaveData {
  /** Save marcado como criativo (namespace próprio, v3). */
  creative?: boolean;
  /** Layout do mundo em que o estado por índice/id foi guardado. */
  layoutVersion?: number;
  inventory: Partial<Record<ItemId, number>>;
  collected: Record<string, number>;
  /** Estado das fontes não cheias: máscara de porções + renascimento. */
  sources?: Record<string, { mask: number; at: number[] }>;
  /** Camada 3. */
  crafted?: CraftedItem[];
  /** Partes gastas soltas, com condição própria (não empilham como novas). */
  looseParts?: LoosePart[];
  discoveries?: string[];
  equippedId?: string | null;
  /** Concha-recipiente na mão (save antigo sem o campo = guardada). */
  shellEquipped?: boolean;
  /** Barra de segurar (v7): 5 espaços + selecionado (-1 = mão vazia). */
  hotbar?: HotbarEntry[];
  hotbarIndex?: number;
  bookTaken?: boolean;
  pagesTaken?: BookSpot[];
  /** Página do livro onde o jogador parou de ler. */
  bookPage?: number;
  /** Legado: pilhas do naufrágio (migra para componentes). */
  wreck?: Record<WreckResource, number>;
  wreckComponents?: Partial<Record<WreckComponentId, number>>;
  cabinComponents?: Partial<Record<CabinComponentId, number>>;
  cabinCollapse?: import('./exploration').CabinCollapseState | null;
  /** Fontes/itens que caíram e pousaram fora do ponto original. */
  displaced?: Record<string, {
    x: number; y: number; z: number; tiltX: number; tiltZ: number;
  }>;
  placed?: PlacedStructure[];
  /** Carne espetada no espeto (v11), com o assado por lados. */
  skewerMeat?: { toolId: string; roast: RoastState } | null;
  trees?: Record<string, {
    hits: number; felledUntil: number;
    /** Resina raspada (Camada 7); save antigo nasce sem raspar. */
    resinTaken?: number; resinUntil?: number;
  }>;
  /** Pedras do cenário já coletadas: resto e renascimento por índice. */
  rocks?: Record<string, { remaining: number; respawnAt: number }>;
  /** Camada 4: buracos, soterrados pegos e carcaças. */
  layer4?: Layer4Save;
  /** Horas totais do jogo (dia/noite e rebrota; v15). */
  gameHours?: number;
  /** Dia/estação derivados das horas (v12), gravados legíveis. */
  day?: number;
  season?: string;
  dayInSeason?: number;
  /** Opções gráficas do menu (v18); save antigo = padrão atual. */
  graphics?: GraphicsSettings;
  /** Camada 5: troncos físicos, pátio do aparato e tronco segurado. */
  layer5?: Layer5Save;
  /** v13: caderno, projetos desenhados e receitas completadas. */
  notebook?: NotebookState | null;
  projects?: ActiveProject[];
  completedSelections?: Record<string, ConstructionSelection>;
  craftMode?: 'inventar' | 'alvo';
  craftTarget?: string | null;
  /** Travessia em curso (v14/v15): barco ou nado, e o que viaja. */
  voyage?: VoyageState | null;
  /** Camada 6: fome, sede, saúde e mal-estar do jogador (viaja). */
  survival?: SurvivalState;
  /** Camada 6 · v9: incêndio/umidade por nó inflamável (fica na ilha). */
  fire?: Record<string, SavedFireNode>;
  /** Camada 7: tanque dos navios (na ilha onde o casco está). */
  layer7?: ShipTanksState;
  /** Camada 7 · v10: moradores da vila (posição/rotina). */
  npcs?: SavedNpc[];
  /** Camada 7 · v12: moradores que o jogador conhece pelo nome
   * (ids; viaja com o jogador — conhecimento é dele, não da ilha). */
  knownNpcs?: string[];
  /** Posição/status do jogador (v9): onde e como ele estava. */
  player?: SavedPlayerState | null;
}

/**
 * Jogador gravado (Camada 7 · v9): posição do olho, olhar,
 * ilha e vínculo com embarcação — salvar pelo menu guarda o
 * momento inteiro, e abrir o jogo volta para esse ponto, não
 * para a praia inicial. Itens/necessidades já vivem nos
 * campos próprios do save (inventory/crafted/survival/...).
 */
export interface SavedPlayerState {
  island: IslandId;
  x: number; y: number; z: number;
  yaw: number; pitch: number;
  mode: 'terra' | 'leme' | 'conves';
  boatKind?: BoatKind;
  shipIndex?: number;
  deckAnchor?: { x: number; z: number } | null;
  savedAt: number;
}

/** Travessia entre ilhas (save do jogador): embarcado ou a nado. */
export interface VoyageState {
  destination: IslandId;
  x: number;
  z: number;
  rot: number;
  /** Barco que viaja; null quando a travessia é a nado (v15). */
  boat: PlacedStructure | null;
  /** Travessia a nado: chega nadando, sem barco nascendo. */
  swimming?: boolean;
  /** Tanque do navio em travessia legada (v3). */
  shipTank?: { index: number; tank: ShipTank; alarmUntil: number } | null;
  cargoLog: PhysicalLog | null;
  heldLog: PhysicalLog | null;
}

/**
 * Estado do jogador que viaja entre ilhas (v16): transferido
 * por objeto no rebasing da travessia contínua, sem passar por
 * recarregar a página. Barco/troncos já vêm com z deslocado
 * para o referencial da ilha de destino.
 */
export interface TravelerState {
  inventory: Inventory;
  crafted: CraftedItem[];
  looseParts: LoosePart[];
  discoveries: string[];
  equippedId: string | null;
  shellEquipped: boolean;
  /** Barra de segurar viaja com o jogador (v7). */
  hotbar: HotbarEntry[];
  hotbarIndex: number;
  bookTaken: boolean;
  pagesTaken: BookSpot[];
  bookPage: number;
  skewerMeat: { toolId: string; roast: RoastState } | null;
  gameHours: number;
  graphics: GraphicsSettings;
  notebook: NotebookState | null;
  projects: ActiveProject[];
  completedSelections: Record<string, ConstructionSelection>;
  craftMode: 'inventar' | 'alvo';
  craftTarget: string | null;
  fusionSelection: ConstructionSelection;
  /** Fome/sede viajam com o corpo, não ficam na ilha. */
  survival: SurvivalState;
  boat: PlacedStructure | null;
  /** No leme ou livre sobre o convés ao cruzar (v4). */
  boatControl: 'leme' | 'conves' | null;
  /** Tanque do navio que cruza junto (v3): nível/marca viajam. */
  shipTank: { index: number; tank: ShipTank; alarmUntil: number } | null;
  cargoLog: PhysicalLog | null;
  heldLog: PhysicalLog | null;
  /** Mão/braço herdados (v16): não reconstruir nem recarregar GLB. */
  hand: {
    group: THREE.Group;
    models: Map<ToolKind, THREE.Group>;
    itemModels: Map<ItemId, THREE.Group>;
    shell: THREE.Group | null;
    shellWater: THREE.Mesh | null;
    skewerMeat: THREE.Mesh | null;
    armView: ArmView | null;
  } | null;
}

const dummy = new THREE.Object3D();
const tmpColor = new THREE.Color();
const tmpVec = new THREE.Vector3();
const tmpDir = new THREE.Vector3();

// HUD mostra sempre os cinco clássicos; flora nova aparece ao coletar.
const BASE_TYPES: ResourceType[] = ['galho', 'pedra', 'fibra', 'fruta', 'concha'];

/** Aplica rotação/escala/posição a uma geometria e devolve a mesma. */
function place(
  geo: THREE.BufferGeometry,
  x: number,
  y: number,
  z: number,
  euler: [number, number, number] = [0, 0, 0],
  scale: [number, number, number] = [1, 1, 1],
): THREE.BufferGeometry {
  const m = new THREE.Matrix4().compose(
    new THREE.Vector3(x, y, z),
    new THREE.Quaternion().setFromEuler(new THREE.Euler(...euler)),
    new THREE.Vector3(...scale),
  );
  geo.applyMatrix4(m);
  return geo;
}

/**
 * Uma concha em leque (vieira) paramétrica de raio 1: dobradiça
 * atrás, abertura em leque com sulcos radiais de verdade na
 * geometria — o raio e a altura ondulam com o ângulo, e a cor de
 * vértice (neutra) escurece nos sulcos. Cada concha do conjunto
 * é uma instância com tamanho e cor próprios (shells.ts); nada
 * de sempre 3 por ponto.
 */
function buildShellGeometry(): THREE.BufferGeometry {
  const positions: number[] = [];
  const colors: number[] = [];
  const cream = new THREE.Color(0xffffff);
  const pink = new THREE.Color(0xe8e2e2);
  const groove = new THREE.Color(0x9a9296);
  const tmp = new THREE.Color();

  const addShell = (
    cx: number, cz: number, rotY: number, tilt: number, radius: number,
  ): void => {
    const ANG = 16;
    const RAD = 5;
    const SPREAD = 1.25; // meia-abertura do leque (rad)
    const cosR = Math.cos(rotY);
    const sinR = Math.sin(rotY);
    // Ponto da superfície: a = ângulo no leque, t = 0 (dobradiça) .. 1 (borda).
    const point = (a: number, t: number, underside: boolean): [number, number, number] => {
      const ridge = Math.cos((a / SPREAD) * Math.PI * 7); // 7 sulcos radiais
      const r = radius * t * (1 + 0.045 * ridge * t); // borda ondulada
      const lx = Math.sin(a) * r;
      const lz = Math.cos(a) * r;
      // Cúpula suave + relevo dos sulcos crescendo para a borda.
      let y = Math.sin(t * Math.PI * 0.82) * radius * 0.34 + ridge * 0.035 * radius * t;
      if (underside) y -= 0.028;
      // Inclina a concha (borda para cima) e gira/posiciona no grupo.
      const ty = y + lz * tilt;
      return [cx + lx * cosR + lz * sinR, ty, cz - lx * sinR + lz * cosR];
    };
    const colorAt = (a: number, t: number, underside: boolean): THREE.Color => {
      const ridge = Math.cos((a / SPREAD) * Math.PI * 7);
      tmp.copy(cream).lerp(pink, 0.25 + t * 0.55);
      if (ridge < 0) tmp.lerp(groove, -ridge * 0.55 * t); // sulco mais escuro
      if (underside) tmp.lerp(cream, 0.5);
      return tmp;
    };
    const tri = (
      p1: [number, number, number], p2: [number, number, number], p3: [number, number, number],
      c1: THREE.Color, c2: THREE.Color, c3: THREE.Color,
    ): void => {
      positions.push(...p1, ...p2, ...p3);
      colors.push(c1.r, c1.g, c1.b, c2.r, c2.g, c2.b, c3.r, c3.g, c3.b);
    };
    for (const underside of [false, true]) {
      for (let i = 0; i < ANG; i++) {
        const a0 = -SPREAD + (i / ANG) * SPREAD * 2;
        const a1 = -SPREAD + ((i + 1) / ANG) * SPREAD * 2;
        for (let j = 0; j < RAD; j++) {
          const t0 = j / RAD;
          const t1 = (j + 1) / RAD;
          const p00 = point(a0, t0, underside);
          const p10 = point(a1, t0, underside);
          const p01 = point(a0, t1, underside);
          const p11 = point(a1, t1, underside);
          const c00 = colorAt(a0, t0, underside).clone();
          const c10 = colorAt(a1, t0, underside).clone();
          const c01 = colorAt(a0, t1, underside).clone();
          const c11 = colorAt(a1, t1, underside).clone();
          if (!underside) {
            tri(p00, p01, p11, c00, c01, c11);
            tri(p00, p11, p10, c00, c11, c10);
          } else {
            tri(p00, p11, p01, c00, c11, c01);
            tri(p00, p10, p11, c00, c10, c11);
          }
        }
      }
    }
  };

  // Centrada no conjunto: dobradiça atrás do centro, borda à frente.
  addShell(0, -0.36, 0, 0.08, 1);

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array((positions.length / 3) * 2), 2));
  geo.computeVertexNormals();
  return geo;
}

/** Geometria principal de cada recurso (origem no chão, low poly). */
function buildGeometry(type: ResourceType): THREE.BufferGeometry {
  switch (type) {
    case 'galho': {
      // Galho fresco caído perto da árvore: tronco fino deitado,
      // gravetos e folhas ainda verdes denunciando o frescor —
      // é o galho do espeto (o seco é outro recurso, sem folha).
      const main = place(new THREE.CylinderGeometry(0.06, 0.095, 1.55, 6), 0, 0.09, 0, [0, 0, Math.PI / 2]);
      const twigA = place(new THREE.CylinderGeometry(0.028, 0.045, 0.7, 5), 0.34, 0.2, 0.18, [0.9, 0, 1.05]);
      const twigB = place(new THREE.CylinderGeometry(0.024, 0.04, 0.58, 5), -0.36, 0.18, -0.15, [-0.8, 0, 2.0]);
      const leafA = place(new THREE.ConeGeometry(0.17, 0.42, 5), 0.52, 0.3, 0.3, [0.7, 0, -0.8], [1, 1, 0.45]);
      const leafB = place(new THREE.ConeGeometry(0.14, 0.36, 5), -0.52, 0.26, -0.26, [-0.6, 0, 0.9], [1, 1, 0.45]);
      const leafC = place(new THREE.ConeGeometry(0.12, 0.3, 5), 0.1, 0.3, -0.14, [0.4, 0, -0.4], [1, 1, 0.45]);
      return mergeGeometries([main, twigA, twigB, leafA, leafB, leafC]);
    }
    case 'galho_seco': {
      // Galho seco longe das árvores: fino, quebradiço, sem folha
      // nenhuma — lenha, não espeto.
      const main = place(new THREE.CylinderGeometry(0.045, 0.075, 1.45, 6), 0, 0.08, 0, [0, 0, Math.PI / 2]);
      const twigA = place(new THREE.CylinderGeometry(0.02, 0.036, 0.62, 5), 0.3, 0.18, 0.16, [0.9, 0, 1.05]);
      const twigB = place(new THREE.CylinderGeometry(0.018, 0.032, 0.52, 5), -0.32, 0.16, -0.14, [-0.8, 0, 2.0]);
      const twigC = place(new THREE.CylinderGeometry(0.015, 0.028, 0.44, 5), 0.02, 0.2, -0.1, [-0.5, 0, 1.2]);
      return mergeGeometries([main, twigA, twigB, twigC]);
    }
    case 'pedra': {
      // Três pedras pequenas agrupadas — lê como "pedra coletável".
      const a = place(new THREE.DodecahedronGeometry(0.3, 0), 0, 0.16, 0, [0.4, 0.7, 0.2], [1, 0.75, 1]);
      const b = place(new THREE.DodecahedronGeometry(0.2, 0), 0.34, 0.1, 0.16, [0.2, 1.9, 0.5], [1, 0.8, 1]);
      const c = place(new THREE.DodecahedronGeometry(0.16, 0), -0.3, 0.08, 0.2, [0.7, 0.3, 0.1], [1, 0.7, 1]);
      return mergeGeometries([a, b, c]);
    }
    case 'fibra': {
      // Base baixa permanente do tufo (fica mesmo esvaziado); as lâminas
      // altas coletáveis são outro InstancedMesh, uma por porção.
      const stubs: THREE.BufferGeometry[] = [];
      for (let i = 0; i < 7; i++) {
        const angle = (i / 7) * Math.PI * 2 + 0.25;
        const tilt = 0.3 + (i % 3) * 0.12;
        stubs.push(
          place(
            new THREE.ConeGeometry(0.09, 0.42, 4),
            Math.cos(angle) * 0.17,
            0.18,
            Math.sin(angle) * 0.17,
            [Math.sin(angle) * tilt, 0, -Math.cos(angle) * tilt],
          ),
        );
      }
      return mergeGeometries(stubs);
    }
    case 'fruta': {
      // Arbusto redondo achatado; as frutinhas são outro InstancedMesh.
      const bush = new THREE.IcosahedronGeometry(0.78, 0);
      bush.scale(1, 0.72, 1);
      bush.translate(0, 0.52, 0);
      return bush;
    }
    case 'fruta_dourada': {
      // Arbusto mais alto e estreito que o da fruta vermelha, com
      // copa amarelada; as frutas douradas são as porções.
      const bush = new THREE.IcosahedronGeometry(0.66, 0);
      bush.scale(0.92, 1.08, 0.92);
      bush.translate(0, 0.66, 0);
      const trunk = place(new THREE.CylinderGeometry(0.05, 0.08, 0.55, 5), 0, 0.26, 0);
      return mergeGeometries([bush, trunk]);
    }
    case 'erva': {
      // Roseta baixa de folhas largas; as folhas coletáveis são porções.
      const leaves: THREE.BufferGeometry[] = [];
      for (let i = 0; i < 8; i++) {
        const angle = (i / 8) * Math.PI * 2 + 0.4;
        leaves.push(
          place(
            new THREE.ConeGeometry(0.14, 0.5, 4),
            Math.cos(angle) * 0.2,
            0.14,
            Math.sin(angle) * 0.2,
            [Math.sin(angle) * 0.85, 0, -Math.cos(angle) * 0.85],
            [1, 1, 0.45],
          ),
        );
      }
      return mergeGeometries(leaves);
    }
    case 'bambu': {
      // Base da moita: tocos curtos de colmo + folhas; os colmos
      // altos coletáveis são as porções (um bambu por colmo).
      const parts: THREE.BufferGeometry[] = [];
      for (let i = 0; i < 6; i++) {
        const angle = (i / 6) * Math.PI * 2 + 0.3;
        const x = Math.cos(angle) * 0.3;
        const z = Math.sin(angle) * 0.3;
        parts.push(place(new THREE.CylinderGeometry(0.055, 0.065, 0.5, 6), x, 0.24, z,
          [Math.sin(angle) * 0.12, 0, -Math.cos(angle) * 0.12]));
        parts.push(place(new THREE.ConeGeometry(0.16, 0.55, 4), x * 1.5, 0.62, z * 1.5,
          [Math.sin(angle) * 0.7, 0, -Math.cos(angle) * 0.7], [1, 1, 0.4]));
      }
      return mergeGeometries(parts);
    }
    case 'flor': {
      // Canteiro baixo e folhudo; as flores coloridas são as porções.
      const mound = new THREE.IcosahedronGeometry(0.55, 0);
      mound.scale(1.15, 0.45, 1.15);
      mound.translate(0, 0.2, 0);
      return mound;
    }
    case 'concha':
      return buildShellGeometry();
  }
}

function buildMaterial(type: ResourceType): THREE.MeshStandardMaterial {
  const base = { flatShading: true, roughness: 1 };
  switch (type) {
    case 'galho':
    case 'galho_seco':
      return new THREE.MeshStandardMaterial({ ...base, color: 0xffffff });
    case 'pedra':
      return new THREE.MeshStandardMaterial({ ...base, color: 0xffffff });
    case 'fibra':
      return new THREE.MeshStandardMaterial({ ...base, color: 0xffffff });
    case 'fruta':
      return new THREE.MeshStandardMaterial({ ...base, color: 0xffffff });
    case 'fruta_dourada':
    case 'erva':
    case 'bambu':
    case 'flor':
      return new THREE.MeshStandardMaterial({ ...base, color: 0xffffff });
    case 'concha':
      // Sombreamento neutro nos vértices (sulcos escuros) multiplicado
      // pela cor de cada concha na instância + leve emissivo rosado
      // para destacar na areia clara, distinta da pedra cinzenta.
      return new THREE.MeshStandardMaterial({
        ...base,
        color: 0xffffff,
        vertexColors: true,
        side: THREE.DoubleSide,
        emissive: 0x5a2e36,
        emissiveIntensity: 0.32,
      });
  }
}

function instanceColor(type: ResourceType, tint: number): THREE.Color {
  switch (type) {
    case 'galho':
      // Fresco: verde-amarronzado, com folha.
      return tmpColor.setHSL(0.19 + tint * 0.03, 0.42, 0.3 + tint * 0.12).clone();
    case 'galho_seco':
      // Seco: marrom acinzentado, sem verde nenhum.
      return tmpColor.setHSL(0.07, 0.32, 0.3 + tint * 0.12).clone();
    case 'pedra':
      return tmpColor.setHSL(0.08, 0.06 + tint * 0.05, 0.46 + tint * 0.18).clone();
    case 'fibra':
      return tmpColor.setHSL(0.16 + tint * 0.05, 0.55, 0.42 + tint * 0.14).clone();
    case 'fruta':
      return tmpColor.setHSL(0.3 + tint * 0.04, 0.5, 0.28 + tint * 0.12).clone();
    case 'fruta_dourada':
      return tmpColor.setHSL(0.2 + tint * 0.05, 0.5, 0.34 + tint * 0.12).clone();
    case 'erva':
      return tmpColor.setHSL(0.36 + tint * 0.05, 0.55, 0.34 + tint * 0.14).clone();
    case 'bambu':
      return tmpColor.setHSL(0.24 + tint * 0.04, 0.5, 0.4 + tint * 0.14).clone();
    case 'flor':
      return tmpColor.setHSL(0.3 + tint * 0.04, 0.48, 0.3 + tint * 0.1).clone();
    case 'concha':
      // Multiplica a cor de vértice: varia entre creme e rosado.
      return tmpColor.setRGB(1, 0.92 - tint * 0.14, 0.9 - tint * 0.1).clone();
  }
}

/** Peças animáveis de uma fogueira colocada (chama/fumaça/brasas/luz). */
interface CampfireVisual {
  group: THREE.Group;
  flames: THREE.Group;
  flameTongues: Array<{ mesh: THREE.Mesh; phase: number; baseY: number; baseScale: number }>;
  smoke: THREE.Points;
  smokeData: Array<{ phase: number; radius: number; speed: number }>;
  embers: THREE.Points;
  emberData: Array<{ phase: number; radius: number; speed: number }>;
  light: THREE.PointLight;
  fuelGroup: THREE.Group;
  ashMesh: THREE.Mesh;
  phase: number;
  /** Assinatura do combustível/cinza: reconstrói a pilha só ao mudar. */
  fuelSignature: string;
  /** Carne pendurada no tripé (cor/giro atualizados por quadro). */
  tripeMeat: THREE.Mesh | null;
  tripeMeatGroup: THREE.Group | null;
  tripeFlipAngle: number;
}

export class ResourceSystem {
  readonly group = new THREE.Group();
  /** Ilha desta instância (v16): cada pacote é de uma ilha. */
  readonly islandId: IslandId;
  /**
   * Instância vigente (v16): a dormente pré-montada além da
   * névoa não responde input/HUD nem grava o save do jogador.
   */
  active = false;
  private abort = new AbortController();
  private hudBuilt = false;
  private inputBound = false;
  private cameraRef: THREE.PerspectiveCamera;
  private deferredBuild = false;
  /**
   * Pedido de travessia contínua (v16): cruzou o meio do
   * caminho; o main rebasa se o destino já estiver pronto.
   * Retorna true se o rebasing aconteceu neste quadro.
   */
  onCrossingRequest: ((destination: IslandId) => boolean) | null = null;
  private crossingPending: IslandId | null = null;
  /** Seção da construção em fatias (bancada mede a pior). */
  constructLabel = 'inicio';
  private landSightedDone = false;
  /** Opções gráficas vigentes (menu, v18); persistem neste save. */
  graphicsSettings: GraphicsSettings;
  /** Relógio do jogo: horas acumuladas (dia = 12 min reais). */
  gameHours = START_HOUR;
  /** Clima vigente (main calcula; fogueira/ambiente reagem). */
  private weatherRain = 0;
  /** Chuva local por célula de nuvem densa (v9). */
  private rainAt: ((x: number, z: number) => number) | null = null;
  private weatherWind = 0;
  private weatherWindAngle = 0.7;
  private weatherStreamScale = 1;
  private rainDousing = new Map<PlacedStructure, number>();
  private clockSaveT = 0;
  private clockEl: HTMLElement | null = null;
  private lastClockText = '';

  /** Hora do dia 0..24 para céu/névoa (main lê daqui). */
  get hour(): number {
    return hourOfDay(this.gameHours);
  }
  /** Colisores dos pontos de exploração (main soma aos da vegetação). */
  colliders: CircleCollider[] = [];
  private items: ResourceItem[] = [];
  private meshes = new Map<ResourceType, ChunkedInstances>();
  /** Instâncias das porções coletáveis (frutinhas / lâminas). */
  private portionMeshes = new Map<ResourceType, ChunkedInstances>();
  private streamSetsCache: ChunkedInstances[] | null = null;
  private streamCursor = 0;
  private get streamSets(): ChunkedInstances[] {
    if (!this.streamSetsCache) {
      this.streamSetsCache = [...this.meshes.values(), ...this.portionMeshes.values()];
    }
    return this.streamSetsCache;
  }
  private inventory: Inventory = emptyInventory();
  private aimed: ResourceItem | null = null;
  private aimedExtra: Interactable | null = null;
  private aimedTree: number | null = null;
  private aimedRock: number | null = null;
  /** Alvo da Camada 4: carcaça, soterrado revelado ou aterrar. */
  private aimedLayer4: AimedLayer4 | null = null;
  /** Nome do bicho vivo mirado (só no alcance do prompt). */
  private aimedAnimalLabel: string | null = null;
  /** Gesto calmo disponível no bicho mirado (v24). */
  private aimedAnimalPrompt: string | null = null;
  private aimedAnimalInteractable = false;
  /** Fogueira mirada em qualquer estado (assar/acender/painel). */
  private aimedCampfire: PlacedStructure | null = null;
  /** Lampião/barco mirados (recolher/embarcar). */
  private aimedLamp: PlacedStructure | null = null;
  private aimedBoat: PlacedStructure | null = null;
  /** Luz da tocha/lampião na mão (uma só, econômica). */
  private handLight = new THREE.PointLight(0xffa54d, 0, 17, 1.7);
  private igniteGesture: { toolId: string; t: number; duration: number } | null = null;
  private crackleT = 0;
  private portableSaveT = 0;
  private placedFlames = new Map<PlacedStructure, {
    flame: THREE.Mesh; light: THREE.PointLight;
  }>();
  /** Pesca: boia lançada esperando beliscada. */
  private fishing: {
    x: number; z: number; t: number; biteAt: number;
    state: 'esperando' | 'beliscando'; biteLeft: number;
  } | null = null;
  private fishingGroup = new THREE.Group();
  private bobber: THREE.Mesh | null = null;
  private fishingLine: THREE.Line | null = null;
  /** Barco no leme agora + pontes com o jogador (main liga). */
  private boatAboard: PlacedStructure | null = null;
  /**
   * Desembarcado SOBRE o convés (v4): largou o leme, mas continua
   * em cima da embarcação, livre para andar/pular/sair pela
   * borda enquanto o casco mantém força e direção.
   */
  private deckBoat: PlacedStructure | null = null;
  /**
   * Âncora no referencial do casco (Camada 7 · v5): posição
   * local de quem está sobre o convés. Parado, ela não muda
   * enquanto o barco anda/vira — o mundo dela é recalculado
   * da pose nova a cada quadro, sem deslizar. Andando, só o
   * passo relativo ao casco entra na âncora.
   */
  private deckAnchor: (DeckAnchor & { boat: PlacedStructure }) | null = null;
  /** Deslocamento do convés neste quadro (não é passo do jogador). */
  private deckCarry = { x: 0, z: 0 };
  /** Travessia legada no save (v14/v15): só chegada inicial. */
  private voyage: VoyageState | null = null;
  /** Chegada de travessia: main posiciona o jogador (barco ou nado). */
  arrival: {
    x: number; z: number; rot: number; island: IslandId; swimming?: boolean;
    /** Leme da embarcação que chegou (v4): posição/olho certos. */
    helmZ?: number; helmEyeY?: number;
  } | null = null;
  /** Posição gravada (v9): main recoloca o jogador nela. */
  savedPlayer: SavedPlayerState | null = null;
  private playerPoseKnown = false;
  private dockedAtPort = false;
  private openSeaSoundT = 0;
  private currentWarnT = 0;
  /** Aviso da corrente nadando (v15), sem repetir a cada quadro. */
  private swimCurrentWarnT = 0;
  private swimRouteWarned = false;
  private mapDrawT = 0;
  private rowSoundT = 0;
  private hullSoundT = 0;
  onBoatMode: ((aboard: boolean) => void) | null = null;
  /**
   * Câmera do veículo ativa no leme (v25): main sincroniza;
   * manda no corpo visível, no pano do navio (só desvanece na
   * primeira pessoa do leme) e no texto do prompt.
   */
  vehicleCameraActive = false;
  /** Scroll de zoom da câmera (v25); true = consumido. */
  cameraWheel: ((deltaY: number, deltaMode: number) => boolean) | null = null;
  /** Remo/motor/vela empurrando a embarcação do leme agora. */
  private vehiclePropelling = false;
  /** Leme do motor ativo: main libera o mouse p/ controles (v8). */
  onMotorControls: ((active: boolean) => void) | null = null;
  private motorBraking = false;
  private boatCollisionSoundT = 0;
  private motorUiKey = '';
  /** Modal fechou de vez: main trava o cursor de volta na mira. */
  onModalClosed: (() => void) | null = null;
  /** Esc sem modal aberto: main abre o menu. */
  onEscapeMenu: (() => void) | null = null;

  /** Algum modal do jogo aberto (mochila, livro, fogueira). */
  get modalOpen(): boolean {
    return this.bookView.isOpen || this.panelCampfire !== null
      || (this.panelEl !== null
        && !this.panelEl.classList.contains('hidden'));
  }

  /** Colocação em andamento (fogueira/pátio): Esc cancela. */
  get placementOpen(): boolean {
    return this.placement !== null || this.yardPlacementMode !== null;
  }

  cancelPlacement(): void {
    if (this.yardPlacementMode) this.cancelYardPlacement();
    if (this.placement) this.cancelCampfirePlacement();
  }

  private notifyModalClosed(): void {
    if (!this.modalOpen) this.onModalClosed?.();
  }
  boatInput: (() => { x: number; z: number; run: boolean }) | null = null;
  /** Carne espetada no espeto (assa segurando o clique/botão). */
  private skewerMeat: { toolId: string; roast: RoastState } | null = null;
  /** Clique/botão pressionado mantendo o espeto sobre o fogo. */
  private roastHold = false;
  /** Fração repouso→esticado do espeto (animação da lança). */
  private roastAmount = 0;
  private skewerFlipAngle = 0;
  private skewerWearAcc = 0;
  /** Gesto de comer do espeto (v5): a carne some na mordida,
   *  no meio do gesto de levar o espeto à boca. */
  private skewerEatAnim: { t: number; consumed: boolean } | null = null;
  private roastSaveT = 0;
  /** Modo de armar: prévia da região seguindo a mira no chão. */
  private placement: {
    kind: CampfireKind;
    x: number; y: number; z: number;
    valid: boolean; reason: string;
  } | null = null;
  private placementGroup = new THREE.Group();
  private placementRing: THREE.Mesh | null = null;
  private placementDisc: THREE.Mesh | null = null;
  /** Fogueira aberta no painel (combustível/ações). */
  private panelCampfire: PlacedStructure | null = null;
  /** Gesto em andamento: acender por fricção ou abafar as brasas. */
  private panelRefreshT = 0;
  private fireGesture: {
    kind: 'acender' | 'abafar';
    fire: PlacedStructure;
    t: number;
    duration: number;
  } | null = null;
  private wildlife!: Wildlife;
  /** Vida marinha (Camada 7 · v6): cardumes, predadores e recife. */
  private marine!: MarineLife;
  /** Moradores da vila (v10); null na ilha de origem. */
  private npcs: VillageNpcs | null = null;
  /** Moradores conhecidos pelo nome (v12): ids, save do jogador. */
  private knownNpcs = new Set<string>();
  /** Morador mirado para conversar/perguntar o nome (v12). */
  private aimedNpc: number | null = null;
  private npcObstacles: CircleCollider[] = [];
  private npcObstacleT = 0;
  private underwaterCueT = 0;
  private ring!: THREE.Mesh;
  private ringPhase = 0;

  // --- Camada 3 ---
  private vegetation: Vegetation;
  private exploration: Exploration;
  private interactables!: Interactable[];
  private crafted: CraftedItem[] = [];
  private looseParts: LoosePart[] = [];
  private discoveries = new Set<string>();
  private equippedId: string | null = null;
  /** Barra de segurar (v7): poucos espaços, arrastar da mochila. */
  private hotbar: HotbarEntry[] = emptyHotbar();
  private hotbarIndex = -1;
  /** Item empilhável na mão (pedra p/ fricção, comida, etc.). */
  private heldItemId: ItemId | null = null;
  /** Criativo já semeou a mão uma vez: mão vazia do scroll fica vazia (v6). */
  private creativeHandSeeded = false;
  /** Resto do scroll do mouse aguardando virar passo (v4). */
  private wheelAccumulated = 0;
  private fusionSelection: ConstructionSelection = {};
  // v13: construção com progresso, caderno e projetos.
  private craftMode: 'inventar' | 'alvo' = 'inventar';
  private craftTarget: string | null = null;
  private notebook: NotebookState | null = null;
  private projects: ActiveProject[] = [];
  private completedSelections: Record<string, ConstructionSelection> = {};
  private aimedPress: PlacedStructure | null = null;
  /** Destilador mirado/perto (Camada 7). */
  private aimedDistiller: PlacedStructure | null = null;
  /** Tanque de navio mirado/perto no porto (Camada 7): índice. */
  private aimedShip: number | null = null;
  /** Tanques dos navios: persistem na ilha onde o casco está. */
  private shipTanks: ShipTanksState = initialShipTanks(Date.now());
  /** Medidor/luz de alarme de cada navio (visual acompanha o casco). */
  private shipGaugeFills = new Map<PlacedStructure, THREE.Mesh>();
  private shipAlarmVisuals = new Map<PlacedStructure, {
    lamp: THREE.Mesh; light: THREE.PointLight;
  }>();
  /** Vela do navio (v8): pano animado + rolo que encolhe. */
  private shipSailVisuals = new Map<PlacedStructure, {
    cloth: THREE.Mesh;
    furled: THREE.Mesh;
    base: Float32Array;
  }>();
  /** Navios importados (v14, duplicados na v26): velas/bandeiras. */
  private importedShipVisuals = new Map<PlacedStructure, ImportedShipVisual>();
  /** Comando físico (v26): roda do timão ou cana que gira. */
  private helmVisuals = new Map<PlacedStructure, THREE.Group>();
  /** Casco cujo GLB importado falhou: visual de reserva (v26). */
  private importedShipFailed = new WeakSet<PlacedStructure>();
  /** Última direção sonorizada da cana, por embarcação (v26). */
  private tillerSoundMark = new WeakMap<PlacedStructure, number>();
  private sailSoundT = 0;
  /** Resfriamento do borbulhar audível e do sino do alarme. */
  private distillerBubbleT = 0;
  private portAlarmSoundT = 0;
  private motorSoundT = 0;
  private motorWasRunning = false;
  private shipEngineWasRunning = false;
  private motorNoFuelWarned = false;
  private backpackTab: 'recursos' | 'ferramentas' | 'construir' | 'diario' = 'recursos';
  private fusionMsg = '';
  private placed: PlacedStructure[] = [];
  /** Grupo visual e animação de pose de cada estrutura colocada. */
  private placedGroups = new Map<PlacedStructure, THREE.Group>();
  /** Corrente + âncora no fundo por embarcação (v7). */
  private anchorVisuals = new Map<PlacedStructure, THREE.Group>();
  /** Impostor distante de cada estrutura colocada (v7). */
  private placedBillboards = new Map<PlacedStructure, BillboardSprite>();
  private yardBillboard: BillboardSprite | null = null;
  private billboardDistance = 64;
  private billboardQuality = 1;
  private effectiveVegetationDistance = 1;
  private placedPoseTarget = new Map<PlacedStructure, {
    drop: number; tiltX: number; tiltZ: number;
  }>();
  /** Escombro de mesa/abrigo desabado mirado (coletável). */
  private aimedRubble: PlacedStructure | null = null;
  /** Último centro escavado/aterrado (varredura de apoio). */
  private excavationCenter: { x: number; z: number } | null = null;
  private currentPlayerPos: THREE.Vector3 | null = null;
  /** Próximo golpe permitido (ferramenta grande é pesada/lenta). */
  private nextSwingAt = 0;
  private placedGroup = new THREE.Group();
  private fireVisuals = new Map<PlacedStructure, CampfireVisual>();
  private treeState = new Map<number, {
    hits: number; felledUntil: number;
    /** Galhos frescos cortados dela + quando rebrotam. */
    green: number; greenUntil: number;
    /** Resina raspada dela + quando repõe (Camada 7). */
    resinTaken: number; resinUntil: number;
  }>();
  private treeShake = new Map<number, number>();
  /** Pedras do cenário: resto coletável e renascimento por índice. */
  private rockState = new Map<number, { remaining: number; respawnAt: number }>();
  private handGroup = new THREE.Group();
  private handModels = new Map<ToolKind, THREE.Group>();
  private handItemModels = new Map<ItemId, THREE.Group>();
  private swingT = 1;
  /** Balanço de andar do viewmodel (mão + ferramenta). */
  // Fase alinhada ao passo: pé toca quando sin(2φ) está no vale.
  private bobPhase = -Math.PI / 4;
  private bobAmount = 0;
  private prevPlayerPos = new THREE.Vector3();
  private hasPrevPos = false;
  private daggerCounter = 0;
  /** Ação de água contextual: encher/beber com a concha. */
  private waterAction: 'encher' | 'encher-chuva' | 'beber' | null = null;
  /** Camada 6: corpo do jogador (fome/sede/saúde/mal-estar). */
  private survival: SurvivalState = initialSurvival();
  /** Morte por bicho (v11): tela aberta até acordar no lugar seguro. */
  private playerDead = false;
  private survivalHudT = 0;
  private survivalSaveT = 0;
  /** Reposição do estoque criativo (sem custo, v3). */
  private creativeT = 0;
  /** Poço da praça da vila mirado/perto: fonte de água doce. */
  private aimedWell = false;
  /** Concha-recipiente equipada na mão (barra, como ferramenta). */
  private shellEquipped = false;
  private shellModel: THREE.Group | null = null;
  private fallbackSkewerMeat: THREE.Mesh | null = null;
  /** Braço importado (viewmodel principal); procedural é fallback. */
  private armView: ArmView | null = null;
  /** Corpo em terceira pessoa (v16): mesmo modelo do morador. */
  private playerBody = new PlayerBody();
  private thirdPerson = false;
  /** Movimento do jogador lido do main (nado/voo/ar) p/ o corpo. */
  playerMotion = { swimming: false, flying: false, airborne: false };
  private bodySpeed = 0;
  private bodyMoveYaw: number | null = null;
  private prevSwingT = 1;
  private shellWaterMesh: THREE.Mesh | null = null;
  /** Animação de encher/beber: mão leva a concha à água/à boca. */
  private shellAnim: { kind: 'encher' | 'beber'; t: number } | null = null;
  private lastPlayerPos = new THREE.Vector3();
  private lastCamDir = new THREE.Vector3(0, 0, -1);
  private craftSeq = 0;
  private bookView: BookView;
  private bookPage = 0;
  /** Zonas de resistência dos arbustos/tufos (atravessar desacelera). */
  private brushZones: Array<SlowZone & { y: number; id: string }> = [];
  /** Grades espaciais (v25): mira/apoio só leem a vizinhança. */
  private itemGrid: PointGrid<ResourceItem> | null = null;
  private brushGrid: PointGrid<SlowZone & { y: number; id: string }> | null = null;
  private respawnCheckT = 0;
  private rootCache: Array<{
    x: number; z: number; trunkRadius: number; live: boolean;
  }> | null = null;
  private rockGrid: PointGrid<{ x: number; z: number; index: number }> | null = null;
  private treeGrid: PointGrid<{ x: number; z: number; index: number }> | null = null;
  /** Arbustos/tufos balançando porque o jogador está dentro. */
  private activeBrush = new Set<string>();
  private lastSpeed = 0;
  /**
   * Passo por distância percorrida (v25): passada fixa em metros,
   * cadência = velocidade real ÷ passada. Aterrissagem tem
   * prioridade: zera o acumulador e segura o passo por um fio,
   * mesmo com andar/correr pressionado no ar.
   */
  private stepAcc = 0;
  private stepFoot = 0;
  private wasAirborne = false;
  private wasInWater = false;
  private prevFeetY = 0;
  private airApexY = 0;
  private landingSuppressT = 0;
  /** Cômodo da casa da vila no quadro anterior (v27). */
  private lastVillageRoom: string | null = null;
  private roomCreakCooldown = 0;
  /** Estava montado em bicho maior no quadro anterior (v11). */
  private wasRiding = false;

  // --- Camada 5: troncos físicos e pátio do aparato ---
  private logs: PhysicalLog[] = [];
  private yard: ApparatusYard | null = null;
  private heldLogId: string | null = null;
  private logNextId = 1;
  private logsSeeded = false;
  private aimedLog: PhysicalLog | null = null;
  private selectedExperimentLogId: string | null = null;
  private logGroup = new THREE.Group();
  private yardGroup = new THREE.Group();
  private logVisuals = new Map<string, THREE.Group>();
  private logVy = new Map<string, number>();
  private dragSoundAcc = 0;
  private yardPlacementMode: {
    x: number; y: number; z: number; valid: boolean; reason: string;
  } | null = null;
  private yardPreviewGroup = new THREE.Group();

  // --- Camada 6 · v9/v10: fogo que pega, nasce pequeno e alastra ---
  private fireNodes = new Map<string, FireNode>();
  private fireMeta = new Map<string, {
    kind: 'placed' | 'log' | 'resource' | 'exploration' | 'village' | 'yard' | 'campfire' | 'remnant';
    pl?: PlacedStructure;
    part?: string;
    log?: PhysicalLog;
    item?: ResourceItem;
    secondsPerUnit?: number;
  }>();
  private fireGroup = new THREE.Group();
  private wildfireVisuals = new Map<string, {
    group: THREE.Group;
    tongues: Array<{
      mesh: THREE.Mesh; sample: [number, number, number];
      phase: number; speed: number;
    }>;
    core: THREE.Mesh;
    embers: THREE.Points;
    emberData: Array<{
      phase: number; sample: [number, number, number]; speed: number;
    }>;
    smoke: THREE.Points;
    smokeData: Array<{
      phase: number; sample: [number, number, number]; speed: number;
    }>;
    char: THREE.Mesh;
    charPatches: Array<{
      mesh: THREE.Mesh; sample: [number, number, number];
    }>;
    ashPatches: Array<{
      mesh: THREE.Mesh; sample: [number, number]; seed: number;
    }>;
  }>();
  private benchFireBoat: PlacedStructure | null = null;
  private benchSinkingBoat: PlacedStructure | null = null;
  private benchWavesBoat: PlacedStructure | null = null;
  private benchWavesShelter: PlacedStructure | null = null;
  private benchWaveClock = 0;
  /** Onda desenhada pelo céu (v13): casco amostra a mesma água. */
  private waveHeightProvider: ((x: number, z: number) => number) | null = null;
  private benchWaveProvider: ((x: number, z: number) => number) | null = null;
  private boatWaveStates = new Map<PlacedStructure, BoatWaveState>();
  private boatWaveSoundT = new Map<PlacedStructure, number>();
  private boatWaveClock = 0;
  /** Madeiras despencando da construção queimando (v13). */
  private fireDebris: Array<{
    mesh: THREE.Group; vx: number; vy: number; vz: number;
    rx: number; rz: number; landed: boolean; bounces: number;
  }> = [];
  private fireDebrisSpawned = new Map<string, number>();
  private fireCollapseStage = new Map<string, number>();
  private placedFireBasePose = new Map<PlacedStructure, {
    drop: number; tiltX: number; tiltZ: number;
  }>();
  /** Temporizadores de som do alagamento (não persistem). */
  private sinkingSaveT = 0;
  private sinkingSoundT = new Map<PlacedStructure, {
    water: number; creak: number; sink: number;
    lastSink: number; lastList: number;
  }>();
  private fireLight = new THREE.PointLight(0xff8a3c, 0, 26, 1.8);
  private fireTimer = 0;
  private fireCrackleT = 0;
  private torchRainT = 0;
  private aimedFireCache: FireNode | null = null;
  private savedFire: Record<string, SavedFireNode> = {};
  private yardPreviewDisc: THREE.Mesh | null = null;
  private yardPreviewRing: THREE.Mesh | null = null;

  private promptEl: HTMLElement | null;
  private inventoryEl: HTMLElement | null;
  private objectiveEl: HTMLElement | null;
  private popupsEl: HTMLElement | null;
  private collectBtn: HTMLElement | null;
  private useBtn: HTMLElement | null;
  private panelEl: HTMLElement | null;
  private panelListEl: HTMLElement | null;
  private resetBtn: HTMLButtonElement | null;
  private resetArmed = false;
  private countEls = new Map<ItemId, HTMLElement>();
  private chipEls = new Map<ItemId, HTMLElement>();

  constructor(
    vegetation: Vegetation,
    camera: THREE.PerspectiveCamera,
    graphicsSettings?: GraphicsSettings,
    options: { deferred?: boolean; islandId?: IslandId } = {},
  ) {
    this.group.name = 'recursos';
    this.islandId = options.islandId ?? ACTIVE_ISLAND;
    this.deferredBuild = options.deferred === true;
    this.cameraRef = camera;
    this.bookView = new BookView(this.abort.signal);
    this.bookView.onClose = () => this.notifyModalClosed();
    this.vegetation = vegetation;
    this.graphicsSettings = graphicsSettings
      ?? defaultGraphicsSettings(Math.min(window.innerWidth, window.innerHeight) < 700);
    this.promptEl = document.getElementById('prompt');
    this.inventoryEl = document.getElementById('inventory');
    this.objectiveEl = document.getElementById('objective');
    this.clockEl = document.getElementById('clock');
    this.popupsEl = document.getElementById('popups');
    this.collectBtn = document.getElementById('btn-collect');
    this.useBtn = document.getElementById('btn-use');
    this.panelEl = document.getElementById('backpack');
    this.panelListEl = document.getElementById('backpack-list');
    this.resetBtn = document.getElementById('btn-reset') as HTMLButtonElement | null;

    this.rockGrid = new PointGrid(
      vegetation.rockSpots.map((rock, index) => ({ x: rock.x, z: rock.z, index })), 8,
    );
    this.treeGrid = new PointGrid(
      vegetation.treeSpots.map((tree, index) => ({ x: tree.x, z: tree.z, index })), 8,
    );
    this.exploration = new Exploration(options.deferred === true);
    this.group.add(this.exploration.group);
    this.group.add(this.placedGroup);
    this.group.add(this.placementGroup);
    this.handLight.name = 'luz-portatil';
    this.group.add(this.handLight);
    this.group.add(this.playerBody.group);
    this.fishingGroup.name = 'pesca';
    this.fishingGroup.visible = false;
    this.group.add(this.fishingGroup);
    this.buildPlacementPreview();
    if (!options.deferred) {
      const steps = this.constructSteps();
      let step = steps.next();
      while (!step.done) step = steps.next();
      this.activate();
      if (this.arrival) {
        // Chegada legada (save v14/v15 com travessia gravada):
        // som e aviso no evento real; grava sem a travessia.
        sounds.landSighted({ x: this.arrival.x, z: this.arrival.z });
        this.showTextPopup(
          this.arrival.island === 'vila'
            ? 'Terra à vista — a vila e seu porto ao norte'
            : 'Terra à vista — de volta à ilha do naufrágio',
          this.boatAboard?.kind,
        );
        this.save();
      }
    }
  }

  /**
   * Construção em fatias (v16): exploração, fontes, malhas,
   * fauna, save da ilha, troncos e mão — cada seção cede o
   * quadro para a travessia não travar enquanto o destino
   * nasce além da névoa.
   */
  *constructSteps(): Generator<void, void> {
    const vegetation = this.vegetation;
    const camera = this.cameraRef;
    this.constructLabel = 'exploracao';
    yield* this.exploration.constructSteps();
    this.colliders = this.exploration.colliders;
    this.wireExploration();
    this.interactables = this.exploration.interactables();
    yield;

    this.constructLabel = 'fontes';
    yield* this.placeItemsSteps(vegetation.treeSpots, vegetation.rockSpots);
    // Arbusto de fruta segura mais (fator 0,42 no centro); tufo alto
    // de fibra segura menos (0,68). Raio acompanha o tamanho visual.
    const brushSpec: Partial<Record<ResourceType, { radius: number; factor: number }>> = {
      fruta: { radius: 0.85, factor: 0.42 },
      fruta_dourada: { radius: 0.75, factor: 0.48 },
      fibra: { radius: 0.5, factor: 0.68 },
      erva: { radius: 0.45, factor: 0.78 },
      bambu: { radius: 0.65, factor: 0.55 },
      flor: { radius: 0.55, factor: 0.8 },
    };
    this.brushZones = this.items
      .filter((i) => brushSpec[i.type] !== undefined)
      .map((i) => ({
        id: i.id,
        x: i.x,
        y: i.y,
        z: i.z,
        radius: brushSpec[i.type]!.radius * i.scale,
        factor: brushSpec[i.type]!.factor,
      }));
    this.brushGrid = new PointGrid(this.brushZones, 6);
    yield;
    this.constructLabel = 'malhas-fontes';
    yield* this.buildMeshesSteps();
    yield;
    // Camada 4: animais, carcaças, buracos e soterrados. Os
    // callbacks ligam o sistema ao inventário/HUD/save daqui.
    this.constructLabel = 'fauna';
    this.wildlife = new Wildlife({
      gainItem: (id) => this.gainItem(id, 1),
      popup: (text, icon) => this.showTextPopup(text, icon),
      discover: (key) => {
        if (!this.discoveries.has(key)) {
          this.discoveries.add(key);
          this.updateObjective();
        }
      },
      save: () => this.save(),
      excavationChanged: (x, z) => this.onExcavationChanged(x, z),
      damagePlayer: (species, damage, pos) => {
        this.damagePlayer(species, damage, pos);
      },
    }, true);
    // Pata sobre calçada/praça/piso da vila (v24): apoio ligado
    // antes de a fauna nascer, para ninguém nascer afundado.
    this.wildlife.attachAnimalSupport(
      (x, z, feetY, species) => this.animalSupportAt(x, z, feetY, species),
    );
    yield* this.wildlife.constructSteps();
    // Bicho não atravessa tronco/pedra/estrutura e sente o
    // arbusto: colisores reais da vegetação + dinâmicos do
    // naufrágio/cabana/mesas, e as mesmas zonas do jogador.
    yield* this.wildlife.attachEnvironmentSteps(
      // Vegetação/pedras + caverna (estático da exploração):
      // bicho não atravessa nenhum dos dois (v7).
      [...vegetation.colliders, ...this.exploration.colliders],
      this.brushZones,
      () => this.dynamicColliders(),
      // Bases de raiz: árvore viva resiste no entorno; toco
      // morto mantém só o cone da base.
      () => {
        // Cache (v25): mesmo array sempre, só `live` atualiza no
        // lugar — refresh não realoca 1.548 objetos de raiz.
        if (!this.rootCache) {
          this.rootCache = vegetation.treeSpots.map((tree) => ({
            x: tree.x, z: tree.z,
            trunkRadius: 0.28 * tree.scale, live: true,
          }));
        }
        const now = Date.now();
        for (let index = 0; index < this.rootCache.length; index++) {
          const felledUntil = this.treeState.get(index)?.felledUntil ?? 0;
          this.rootCache[index].live = !felledUntil || felledUntil <= now;
        }
        return this.rootCache;
      },
    );
    this.exploration.attachGroundProvider((x, z) => this.groundHeightAt(x, z));
    this.group.add(this.wildlife.group);
    // Vida marinha (Camada 7 · v6): nasce do mesmo leito analítico
    // do fundo por proximidade, seed da ilha — cada ilha tem seu mar.
    this.constructLabel = 'vida-marinha';
    this.marine = new MarineLife(
      CONFIG.seed + (this.islandId === 'vila' ? 7919 : 0),
      (x, z) => terrainHeight(x, z),
    );
    this.group.add(this.marine.group);
    // Moradores da vila (v10): só na ilha da vila, modelo humano
    // importado CC0; o pé lê o mesmo chão do jogador (praça,
    // caminho e convés do píer pela plataforma da vila).
    if (this.islandId === 'vila') {
      this.constructLabel = 'moradores';
      this.npcs = new VillageNpcs(
        (x, z, feetY) => this.npcSupportAt(x, z, feetY),
        this.npcSettingsFrom(this.graphicsSettings),
      );
      this.group.add(this.npcs.group);
    }
    yield;
    this.logGroup.name = 'troncos-fisicos';
    this.yardGroup.name = 'patio-aparato';
    this.yardPreviewGroup.name = 'patio-previa';
    this.yardPreviewGroup.visible = false;
    this.group.add(this.yardGroup);
    this.group.add(this.logGroup);
    this.fireGroup.name = 'incendio';
    this.group.add(this.fireGroup);
    this.fireGroup.add(this.fireLight);
    this.group.add(this.yardPreviewGroup);
    this.buildYardPreview();
    yield;
    this.constructLabel = 'save';
    this.loadSave();
    this.constructLabel = 'troncos';
    this.initLayer5();
    yield;
    // Save antigo ganhou a população redistribuída: grava a
    // versão nova para a migração acontecer uma vez só, com
    // inventário/construções/livro/buracos já carregados.
    if (this.wildlife.populationMigrated) this.save();
    // Save com buracos: vegetação/objetos assentam onde o solo
    // sumiu e estruturas conferem o apoio restante já na entrada.
    this.constructLabel = 'assentar';
    yield* this.vegetation.settleExcavationSteps(
      (x, z) => this.groundHeightAt(x, z),
      (x, z) => this.wildlife.depressionAt(x, z),
    );
    yield;
    this.settleItemsOnLoad();
    yield;
    this.evaluateAllSupports(true);
    yield;
    let refreshed = 0;
    for (const item of this.items) {
      this.refreshInstance(item);
      if (++refreshed % 60 === 0) yield;
    }
    this.itemGrid = new PointGrid(this.items, 8);
    this.exploration.refresh();
    yield;
    this.constructLabel = 'estruturas';
    this.rebuildPlaced();
    yield;
    for (const [index, state] of this.treeState) {
      if (state.felledUntil > Date.now()) vegetation.setTreeFelled(index, true);
    }
    for (const [index, state] of this.rockState) {
      const rock = vegetation.rockSpots[index];
      if (rock) vegetation.setRockFraction(index, state.remaining / rockYield(rock.scale));
    }

    // Anel sutil no chão marcando o recurso mirado.
    this.ring = new THREE.Mesh(
      new THREE.RingGeometry(0.55, 0.72, 28),
      new THREE.MeshBasicMaterial({ color: 0xffd97a, transparent: true, opacity: 0.85, side: THREE.DoubleSide, depthWrite: false }),
    );
    this.ring.rotation.x = -Math.PI / 2;
    this.ring.visible = false;
    this.group.add(this.ring);

    // Ferramenta na mão (primeira pessoa), presa à câmera ao
    // ativar — a instância dormente não rouba a mão do jogador.
    yield;
    this.constructLabel = 'mao';
    // Dormente não constrói mão/braço (v16): herda os da ilha
    // de partida no rebasing — sem reconstruir modelos nem
    // recarregar o GLB no meio da travessia.
    if (!this.deferredBuild) yield* this.buildHandModelsSteps();
    this.constructLabel = 'mao-layout';
    yield;
    this.layoutHand(camera);
    this.constructLabel = 'mao-refresh';
    yield;
    this.refreshHand();
  }

  /**
   * Vira a instância vigente (v16): mão na câmera, HUD e input
   * passam a ser dela. A dormente nunca chamou isto.
   */
  activate(): void {
    this.active = true;
    this.cameraRef.add(this.handGroup);
    if (!this.hudBuilt) {
      this.buildHud();
      this.hudBuilt = true;
    } else {
      this.refreshCounts();
      this.refreshPanel();
      this.refreshHotbar();
    }
    if (!this.inputBound) {
      this.bindInput();
      this.inputBound = true;
    }
    this.refreshSurvivalHud(true);
    this.updateObjective();
    this.refreshHand();
    this.refreshPrompt();
    this.refreshMotorControls(true);
  }

  /** Sai de cena (v16): solta mão, listeners e livro. */
  deactivate(): void {
    this.active = false;
    this.motorBraking = false;
    this.handGroup.removeFromParent();
    this.bookView.close(true);
    this.abort.abort();
  }

  /** Descarta a ilha antiga atrás da névoa (v16). */
  dispose(): void {
    this.deactivate();
    // Moradores: geometria compartilhada do template não libera.
    this.npcs?.dispose();
    this.playerBody.dispose();
    this.group.traverse((object) => {
      const mesh = object as THREE.Mesh;
      if (!mesh.isMesh && !(object as THREE.Points).isPoints) return;
      mesh.geometry?.dispose();
      const materials = Array.isArray(mesh.material)
        ? mesh.material : [mesh.material];
      for (const material of materials) material?.dispose();
    });
    this.handGroup.traverse((object) => {
      const mesh = object as THREE.Mesh;
      if (!mesh.isMesh) return;
      mesh.geometry?.dispose();
      const materials = Array.isArray(mesh.material)
        ? mesh.material : [mesh.material];
      for (const material of materials) material?.dispose();
    });
  }

  /**
   * Exporta o viajante deslocando barco/troncos de `shiftZ`
   * para o referencial do destino (v16). Barco e troncos que
   * viajam saem desta ilha — salvar depois não duplica nada.
   */
  exportTravelerState(shiftZ: number): TravelerState {
    // No leme ou livre sobre o convés, o barco viaja junto (v4).
    const boat = this.boatAboard ?? this.deckBoat;
    const boatControl = this.boatAboard ? 'leme' as const
      : this.deckBoat ? 'conves' as const : null;
    const cargoLog = boat?.boat?.cargoLogId
      ? this.logs.find((l) => l.id === boat.boat!.cargoLogId) ?? null
      : null;
    const heldLog = this.heldLog();
    // Navio cruzando (v3): tanque viaja com o casco e a ilha de
    // partida marca a vaga como vazia — voltar sem ele não
    // renasce outro; voltar com ele não duplica.
    let shipTank: TravelerState['shipTank'] = null;
    if (boat?.kind === 'navio'
      && (boat.shipIndex !== undefined && boat.shipIndex >= 0 && boat.shipIndex < VILLAGE_SHIPS.length)) {
      const tank = this.shipTanks.ships[boat.shipIndex];
      if (tank) {
        shipTank = {
          index: boat.shipIndex,
          tank: { ...tank, away: false },
          alarmUntil: this.shipTanks.alarmUntil,
        };
        tank.away = true;
      }
    }
    if (boat) {
      boat.z += shiftZ;
      this.placed = this.placed.filter((pl) => pl !== boat);
      this.boatAboard = null;
      this.deckBoat = null;
    }
    const traveling = new Set(
      [cargoLog?.id, heldLog?.id].filter(Boolean) as string[],
    );
    for (const log of [cargoLog, heldLog]) {
      if (log) log.z += shiftZ;
    }
    if (cargoLog) cargoLog.state = 'barco';
    this.logs = this.logs.filter((l) => !traveling.has(l.id));
    if (heldLog) this.heldLogId = null;
    this.voyage = null;
    const handGroup = this.handGroup;
    handGroup.removeFromParent();
    this.handGroup = new THREE.Group();
    // Captura ANTES de zerar (v6): zerar primeiro mandava
    // armView null no viajante e o destino desenhava a mão
    // procedural POR CIMA do braço importado herdado no grupo
    // — dois braços, um com outra ferramenta.
    const armView = this.armView;
    this.armView = null;
    return {
      inventory: this.inventory,
      crafted: this.crafted,
      looseParts: this.looseParts,
      discoveries: [...this.discoveries],
      equippedId: this.equippedId,
      shellEquipped: this.shellEquipped,
      hotbar: this.hotbar.map((entry) => (entry ? { ...entry } : null)),
      hotbarIndex: this.hotbarIndex,
      bookTaken: this.exploration.state.bookTaken,
      pagesTaken: [...this.exploration.state.pagesTaken],
      bookPage: this.bookPage,
      skewerMeat: this.skewerMeat,
      gameHours: this.gameHours,
      graphics: this.graphicsSettings,
      notebook: this.notebook,
      projects: this.projects,
      completedSelections: this.completedSelections,
      craftMode: this.craftMode,
      craftTarget: this.craftTarget,
      fusionSelection: this.fusionSelection,
      survival: { ...this.survival },
      boat,
      boatControl,
      shipTank,
      cargoLog,
      heldLog,
      hand: {
        group: handGroup,
        models: this.handModels,
        itemModels: this.handItemModels,
        shell: this.shellModel,
        shellWater: this.shellWaterMesh,
        skewerMeat: this.fallbackSkewerMeat,
        armView,
      },
    };
  }

  /** Recebe o viajante no rebasing (v16), já no referencial daqui. */
  applyTravelerState(
    state: TravelerState, playerPos?: THREE.Vector3,
  ): void {
    if (playerPos) {
      this.lastPlayerPos.copy(playerPos);
      this.currentPlayerPos = playerPos;
      this.playerPoseKnown = true;
    }
    this.inventory = state.inventory;
    this.crafted = state.crafted;
    this.looseParts = state.looseParts;
    this.discoveries = new Set(state.discoveries);
    this.discoveries.add(this.islandId === 'vila' ? 'vila' : 'retorno');
    this.equippedId = state.equippedId;
    this.shellEquipped = state.shellEquipped;
    this.hotbar = normalizeHotbar(
      state.hotbar,
      new Set(this.crafted.map((tool) => tool.id)),
      new Set(ITEM_IDS),
    );
    this.hotbarIndex = Math.max(-1, Math.min(
      HOTBAR_SLOTS - 1, Math.floor(state.hotbarIndex ?? -1),
    ));
    this.creativeHandSeeded = true;
    this.exploration.state.bookTaken = state.bookTaken;
    this.exploration.state.pagesTaken = [...state.pagesTaken];
    this.bookPage = state.bookPage;
    this.skewerMeat = state.skewerMeat;
    this.roastHold = false;
    this.gameHours = state.gameHours;
    this.wildlife.gameHours = state.gameHours;
    this.graphicsSettings = state.graphics;
    this.notebook = state.notebook;
    this.projects = state.projects;
    this.completedSelections = state.completedSelections;
    this.craftMode = state.craftMode;
    this.craftTarget = state.craftTarget;
    this.fusionSelection = state.fusionSelection;
    this.survival = normalizeSurvival(state.survival);
    this.voyage = null;
    this.arrival = null;
    this.crossingPending = null;
    this.landSightedDone = false;
    this.dockedAtPort = false;
    // Troncos que viajam: id novo se colidir com tronco daqui.
    const adoptLog = (log: PhysicalLog | null): PhysicalLog | null => {
      if (!log) return null;
      if (this.logs.some((l) => l.id === log.id)) {
        log.id = `log-${this.logNextId++}`;
      }
      this.logs.push(log);
      return log;
    };
    const cargoLog = adoptLog(state.cargoLog);
    const heldLog = adoptLog(state.heldLog);
    if (heldLog) this.heldLogId = heldLog.id;
    const travelingShipIndex = state.shipTank
      ? migrateShipIndex(state.shipTank.index) : null;
    if (state.shipTank && travelingShipIndex !== null) {
      this.shipTanks.ships[travelingShipIndex] = {
        ...state.shipTank.tank, away: false,
      };
      this.shipTanks.alarmUntil = Math.max(
        this.shipTanks.alarmUntil, state.shipTank.alarmUntil ?? 0,
      );
    }
    if (state.boat?.boat) {
      // Âncora é ponto do fundo da ilha que ficou para trás:
      // cruzando, ela não viaja grudada em coordenada errada.
      state.boat.boat.anchor = undefined;
      if (cargoLog) state.boat.boat.cargoLogId = cargoLog.id;
      if (state.boat.kind === 'navio') {
        const migrated = migrateShipIndex(state.boat.shipIndex);
        if (migrated !== null) state.boat.shipIndex = migrated;
      }
      if (state.boat.kind === 'navio'
        && (state.boat.shipIndex !== undefined && state.boat.shipIndex >= 0 && state.boat.shipIndex < VILLAGE_SHIPS.length)) {
        // Mesmo navio nunca duas vezes na mesma ilha.
        this.placed = this.placed.filter((pl) => !(
          pl.kind === 'navio' && pl.shipIndex === state.boat!.shipIndex
        ));
        const tank = this.shipTanks.ships[state.boat.shipIndex];
        if (tank) tank.away = false;
      }
      this.placed.push(state.boat);
      // Quem cruzou sobre o convés continua sobre ele (v4).
      if (state.boatControl === 'conves') this.deckBoat = state.boat;
      else this.boatAboard = state.boat;
    }
    if (state.hand) {
      this.handGroup = state.hand.group;
      this.handModels = state.hand.models;
      this.handItemModels = state.hand.itemModels;
      this.shellModel = state.hand.shell;
      this.shellWaterMesh = state.hand.shellWater;
      this.fallbackSkewerMeat = state.hand.skewerMeat;
      this.armView = state.hand.armView;
      this.armView?.setOnReady(() => this.refreshHand());
      this.layoutHand(this.cameraRef);
    }
    this.ensureCreativeUnlocks();
    this.rebuildPlaced();
    this.rebuildLogVisuals();
    this.exploration.refresh();
    this.refreshHand();
    this.refreshSurvivalHud(true);
    this.updateObjective();
  }

  /** Janelas da vila lendo a luz real (v16), se houver vila. */
  updateVillageLighting(
    daylight: number, playerX: number, playerZ: number,
  ): void {
    this.exploration.village?.updateLighting(daylight, playerX, playerZ);
  }

  /** Estado das janelas p/ bancada/teste (v16). */
  villageLightingState(): Record<string, unknown> | null {
    const village = this.exploration.village;
    if (!village) return null;
    return { litHouses: village.litHouses, ...village.lightingState() };
  }

  /**
   * Ilha dormente pré-montada (v16): só o visual acompanha —
   * impostores, streaming, janelas da vila e fauna longe do
   * jogador no referencial dela. Input/HUD/save, nunca.
   */
  updateDormantVisuals(
    dt: number,
    camLocal: THREE.Vector3,
    daylight: number,
    playerLocalX: number,
    playerLocalZ: number,
    gameHours: number,
  ): void {
    if (this.active) return;
    this.gameHours = gameHours;
    this.wildlife.gameHours = gameHours;
    this.exploration.update(dt);
    this.exploration.updateBillboards(camLocal);
    this.updateStructureBillboards(camLocal);
    this.updateVillageLighting(daylight, playerLocalX, playerLocalZ);
    const sets = this.streamSets;
    for (let i = 0; i < Math.min(3, sets.length); i++) {
      sets[this.streamCursor % sets.length]
        .updateVisibility(camLocal, 2);
      this.streamCursor++;
    }
    tmpVec.set(playerLocalX, CONFIG.player.swimEyeHeight, playerLocalZ);
    this.wildlife.update(dt, tmpVec, tmpDir, 0);
    // Mar da ilha dormente também vive, no tick espaçado de longe.
    this.marine.update(dt, {
      x: playerLocalX, y: CONFIG.player.swimEyeHeight,
      z: playerLocalZ, speed: 0, submerged: false,
    }, () => {});
  }

  /**
   * Vida marinha no quadro (Camada 7 · v6): simulação com tick
   * por distância, eventos sonoros do fato real (cardume
   * passando, tubarão perto, predação, fuga) e fundo submerso
   * enquanto o olho está debaixo d'água.
   */
  private updateMarine(dt: number, playerPos: THREE.Vector3): void {
    const submerged = playerPos.y < -0.25;
    this.marine.update(dt, {
      x: playerPos.x, y: playerPos.y, z: playerPos.z,
      speed: this.lastSpeed, submerged,
    }, (event) => {
      const pos = { x: event.x, y: event.y, z: event.z };
      if (event.type === 'cardume') sounds.marineSchool(pos);
      else if (event.type === 'tubarao') sounds.marineShark(pos);
      else if (event.type === 'predacao') sounds.marinePredation(pos);
      else sounds.marineFlee(pos);
    });
    if (submerged) {
      this.underwaterCueT -= dt;
      if (this.underwaterCueT <= 0) {
        this.underwaterCueT = 5.5;
        sounds.underwater({
          x: playerPos.x, y: playerPos.y, z: playerPos.z,
        });
      }
    } else {
      this.underwaterCueT = 0;
    }
  }

  /** Streaming inicial da ilha pré-montada ao ficar pronta (v16). */
  refreshStreamVisibility(camLocal: THREE.Vector3): void {
    for (const set of this.streamSets) {
      set.updateVisibility(camLocal, Infinity);
    }
    this.exploration.updateBillboards(camLocal);
    this.updateStructureBillboards(camLocal);
  }

  /** Terra à vista quando a costa de destino entra na névoa (v16). */
  noteLandSighted(pos: { x: number; z: number }): void {
    if (this.landSightedDone) return;
    this.landSightedDone = true;
    sounds.landSighted(pos);
    this.showTextPopup(
      this.islandId === 'origem'
        ? 'Terra à vista — a vila e seu porto ao norte'
        : 'Terra à vista — de volta à ilha do naufrágio',
      this.boatAboard?.kind,
    );
  }

  private wireExploration(): void {
    this.exploration.onCollectWreck = (component) => {
      const spec = wreckSpec(component);
      const tool = this.equipped();
      // Coleta do mundo nomeia a ferramenta (sem dicas é só construção).
      if (!tool || !spec.tools.includes(tool.kind)) {
        this.showTextPopup(`${spec.label} — precisa de ${spec.toolLabel}`);
        return;
      }
      const yielded = this.exploration.harvestWreck(component);
      if (!yielded) return;
      sounds.impact('madeira', this.lastPlayerPos);
      this.wearTool(tool, tool.kind === 'faca' ? 0.03 : tool.kind === 'faca_pedra' ? 0.022 : tool.kind === 'adaga' ? 0.025 : tool.kind === 'espada' ? 0.03 : 0.04);
      this.gainItem(yielded, 1);
      if (this.exploration.wreckGone) {
        this.showTextPopup('O naufrágio foi todo desmontado');
        this.setAimedExtra(null);
      } else if (this.exploration.wreckRemaining(component) === 0) {
        this.showTextPopup(`${spec.label}: esgotado`);
        this.setAimedExtra(null);
      }
      this.save();
    };
    this.exploration.onCollectCabin = (component) => {
      const spec = cabinSpec(component);
      const tool = this.equipped();
      // Coleta do mundo nomeia a ferramenta (sem dicas é só construção).
      if (!tool || !spec.tools.includes(tool.kind)) {
        this.showTextPopup(`${spec.label} — precisa de ${spec.toolLabel}`);
        return;
      }
      const yielded = this.exploration.harvestCabin(component);
      if (!yielded) return;
      sounds.impact('madeira', this.lastPlayerPos);
      this.wearTool(tool, tool.kind === 'faca' ? 0.03 : tool.kind === 'faca_pedra' ? 0.022 : tool.kind === 'adaga' ? 0.025 : tool.kind === 'espada' ? 0.03 : 0.04);
      this.gainItem(yielded, 1);
      if (this.exploration.cabinGone) {
        this.showTextPopup('A cabana foi toda desmontada');
        this.setAimedExtra(null);
      } else if (this.exploration.cabinRemaining(component) === 0) {
        this.showTextPopup(`${spec.label}: esgotado`);
        this.setAimedExtra(null);
      }
      this.save();
    };
    this.exploration.onTakeBook = () => {
      this.exploration.state.bookTaken = true;
      this.exploration.refresh();
      this.setAimedExtra(null);
      this.discoveries.add('livro');
      sounds.found('livro', this.lastPlayerPos);
      this.showTextPopup('Livro de receitas!', 'livro');
      this.openBook();
      this.updateObjective();
      this.save();
    };
    this.exploration.onTakePage = (spot) => {
      if (!this.exploration.state.pagesTaken.includes(spot)) {
        this.exploration.state.pagesTaken.push(spot);
      }
      this.exploration.refresh();
      this.setAimedExtra(null);
      sounds.found('pagina', this.lastPlayerPos);
      this.showTextPopup('Página solta!', 'pagina');
      this.openBook(spot);
      this.save();
    };
    this.exploration.onVillageSign = () => {
      sounds.villageBell(this.lastPlayerPos);
      this.showTextPopup(
        'Porto da vila — navegando para o sul, volta-se à ilha do naufrágio',
      );
    };
    this.exploration.onVillageHouse = () => {
      sounds.villageDoor(this.lastPlayerPos);
      this.showTextPopup('Casa da vila — moradia pronta para quem chegar');
    };
  }

  /** Liga a malha do terreno (buracos deformam a malha). */
  attachTerrain(mesh: THREE.Object3D): void {
    this.wildlife.attachTerrain(mesh);
  }

  /** Jogador em interior (portal de desenho, v16). */
  insideInterior(x: number, z: number): boolean {
    return this.exploration.insideInterior(x, z);
  }

  /** Bancada das casas maiores (v27): mobília e cômodo atual. */
  benchHouses(): Record<string, unknown> {
    return {
      furniture: this.exploration.villageFurnitureState(),
      room: this.exploration.villageRoomAt(
        this.lastPlayerPos.x, this.lastPlayerPos.z,
      ),
    };
  }

  /**
   * Opções gráficas do menu (v18): guarda no save e aplica as
   * distâncias que são deste sistema (fontes e bichos). O resto
   * (resolução, sombra, névoa, céu) quem aplica é o main.
   */
  /** Jogador no leme agora (chegada de travessia, v14). */
  get isAboardBoat(): boolean {
    return this.boatAboard !== null;
  }

  /** Sobre o convés, livre do leme (Camada 7 · v7). */
  get isOnDeck(): boolean {
    return this.deckBoat !== null;
  }

  /**
   * Embarcação do jogador agora — no leme ou sobre o convés
   * (Camada 7 · v5). O main lê identidade + rumo dela para
   * girar a visão junto com o casco, mantendo o ângulo que o
   * jogador escolheu em relação à embarcação.
   */
  get playerBoat(): PlacedStructure | null {
    return this.boatAboard ?? this.deckBoat;
  }

  /**
   * Pose/propulsão para a câmera do veículo (v25): centro e
   * rumo reais do casco pilotado, distância conforme o porte
   * (navio pede câmera bem mais afastada que o barco a remo).
   */
  vehicleCameraState(): {
    kind: string; x: number; y: number; z: number; rot: number;
    speed: number; propelling: boolean; throttle: number | null;
    baseDistance: number; minDistance: number;
    maxDistance: number; targetHeight: number;
  } | null {
    const pl = this.boatAboard;
    if (!pl || !isBoatKind(pl.kind) || !pl.boat) return null;
    const framing = {
      barco: { baseDistance: 8, minDistance: 4.5, maxDistance: 14, targetHeight: 1 },
      jangada: { baseDistance: 9, minDistance: 5, maxDistance: 15, targetHeight: 1 },
      barco_motor: { baseDistance: 11, minDistance: 6, maxDistance: 19, targetHeight: 1.25 },
      navio: { baseDistance: 19, minDistance: 10, maxDistance: 32, targetHeight: 2.6 },
    }[pl.kind];
    return {
      kind: pl.kind,
      x: pl.x, y: pl.y, z: pl.z, rot: pl.rot,
      speed: pl.boat.speed,
      propelling: this.vehiclePropelling,
      throttle: isMotorKind(pl.kind)
        ? normalizeMotorThrottle(pl.boat.throttle) : null,
      ...framing,
    };
  }

  /** Troca de câmera no leme: prompt e pano acompanham (v25). */
  noteCameraModeChanged(): void {
    if (this.boatAboard) this.syncShipSailVisual(this.boatAboard);
    this.refreshPrompt();
  }

  /** Estado da embarcação para bancada/teste (v4). */
  boatState(): Record<string, unknown> {
    const pl = this.boatAboard ?? this.deckBoat;
    const local = pl
      ? boatWorldToLocal(pl, this.lastPlayerPos.x, this.lastPlayerPos.z)
      : null;
    return {
      control: this.boatAboard ? 'leme'
        : this.deckBoat ? 'conves' : null,
      kind: pl?.kind ?? null,
      y: pl?.y ?? null,
      speed: pl?.boat?.speed ?? 0,
      grounded: pl?.boat?.grounded ?? false,
      fuel: pl?.boat?.fuel ?? null,
      refined: pl?.boat ? normalizeRefined(pl.boat.refined) : null,
      throttle: pl && isMotorKind(pl.kind)
        ? normalizeMotorThrottle(pl.boat?.throttle) : null,
      throttleLabel: pl && isMotorKind(pl.kind)
        ? MOTOR_THROTTLE_LABELS[normalizeMotorThrottle(pl.boat?.throttle)]
        : null,
      rudder: pl && isMotorKind(pl.kind)
        ? normalizeMotorRudder(pl.boat?.rudder) : null,
      steering: pl ? this.boatSteering(pl) : null,
      helm: pl && isBoatKind(pl.kind)
        ? helmGripPoints(pl.kind, this.boatSteering(pl)) : null,
      shipIndex: pl?.shipIndex ?? null,
      shipLevel: pl?.kind === 'navio' && pl.shipIndex !== undefined
        ? this.shipTanks.ships[pl.shipIndex]?.level ?? null : null,
      braking: this.motorBraking,
      anchored: pl?.boat?.anchor?.down === true,
      sail: pl?.kind === 'navio'
        ? normalizeShipSail(pl.boat?.sail) : null,
      sailDrive: pl?.kind === 'navio'
        ? shipSailDrive(pl.rot, normalizeShipSail(pl.boat?.sail),
          this.weatherWind, this.weatherWindAngle) : null,
      anchor: pl?.boat?.anchor
        ? { x: pl.boat.anchor.x, z: pl.boat.anchor.z } : null,
      x: pl?.x ?? null,
      z: pl?.z ?? null,
      rot: pl?.rot ?? null,
      playerLocal: local,
      deckAnchor: this.deckAnchor?.boat === pl
        ? { x: this.deckAnchor.x, z: this.deckAnchor.z } : null,
      playerY: this.lastPlayerPos.y,
      deckY: pl && isBoatKind(pl.kind)
        ? pl.y + BOAT_DECK_SPECS[pl.kind].deckY : null,
      sinking: pl?.boat?.sinking ? { ...pl.boat.sinking } : null,
      burnedParts: pl?.burnedParts ?? [],
    };
  }

  /** No leme do barco a motor (controles na tela, v8). */
  get isMotorHelm(): boolean {
    return !!this.boatAboard && isMotorKind(this.boatAboard.kind);
  }

  /** Hora total escolhida no painel criativo (v8), salva no modo. */
  setCreativeGameHours(totalHours: number): void {
    if (!CREATIVE_MODE || !Number.isFinite(totalHours)) return;
    this.gameHours = Math.max(0, totalHours);
    this.wildlife.gameHours = this.gameHours;
    this.lastClockText = '';
    this.save();
  }

  /**
   * Salvamento imediato (v9, botão no menu): grava tudo —
   * posição, olhar, status, itens, necessidades, construções
   * e o resto do save — e devolve se gravou de verdade.
   * Com feedback, confirma na tela e no som do evento.
   */
  saveNow(feedback = false): boolean {
    const ok = this.save();
    if (feedback) {
      sounds.saveNow(ok);
      this.showTextPopup(ok
        ? 'Salvo — posição, itens e necessidades guardados'
        : 'Não deu para salvar neste navegador');
    }
    return ok;
  }

  /** Fotografia do jogador para o save (v9). */
  private playerSnapshot(): SavedPlayerState | null {
    if (!this.playerPoseKnown) return this.savedPlayer;
    const boat = this.boatAboard ?? this.deckBoat;
    const dir = this.lastCamDir;
    const snapshot: SavedPlayerState = {
      island: this.islandId,
      x: this.lastPlayerPos.x,
      y: this.lastPlayerPos.y,
      z: this.lastPlayerPos.z,
      yaw: Math.atan2(-dir.x, -dir.z),
      pitch: Math.asin(Math.max(-1, Math.min(1, dir.y))),
      mode: this.boatAboard ? 'leme' : this.deckBoat ? 'conves' : 'terra',
      boatKind: boat && isBoatKind(boat.kind) ? boat.kind : undefined,
      shipIndex: boat?.kind === 'navio' ? boat.shipIndex : undefined,
      deckAnchor: this.deckAnchor
        ? { x: this.deckAnchor.x, z: this.deckAnchor.z } : null,
      savedAt: Date.now(),
    };
    this.savedPlayer = snapshot;
    return snapshot;
  }

  /** Recoloca vínculo/posição do save (v9); lixo é ignorado. */
  private restoreSavedPlayer(raw: SavedPlayerState | null | undefined): void {
    if (!raw || raw.island !== this.islandId) return;
    const nums = [raw.x, raw.y, raw.z, raw.yaw, raw.pitch];
    if (!nums.every((n) => typeof n === 'number' && Number.isFinite(n))) return;
    const saved: SavedPlayerState = {
      island: raw.island,
      x: raw.x, y: raw.y, z: raw.z,
      yaw: raw.yaw,
      pitch: Math.max(-1.45, Math.min(1.45, raw.pitch)),
      mode: raw.mode === 'leme' || raw.mode === 'conves' ? raw.mode : 'terra',
      boatKind: raw.boatKind,
      shipIndex: migrateShipIndex(raw.shipIndex) ?? undefined,
      deckAnchor: raw.deckAnchor
        && Number.isFinite(raw.deckAnchor.x)
        && Number.isFinite(raw.deckAnchor.z)
        ? { x: raw.deckAnchor.x, z: raw.deckAnchor.z } : null,
      savedAt: typeof raw.savedAt === 'number' ? raw.savedAt : 0,
    };
    if (saved.mode !== 'terra' && saved.boatKind) {
      const boat = this.placed
        .filter((pl) => pl.kind === saved.boatKind
          && (saved.boatKind !== 'navio'
            || pl.shipIndex === saved.shipIndex))
        .sort((a, b) => Math.hypot(a.x - saved.x, a.z - saved.z)
          - Math.hypot(b.x - saved.x, b.z - saved.z))[0];
      if (boat) {
        if (saved.mode === 'leme') this.boatAboard = boat;
        else {
          this.deckBoat = boat;
          if (saved.deckAnchor) {
            this.deckAnchor = { ...saved.deckAnchor, boat };
          }
        }
      } else {
        saved.mode = 'terra';
      }
    }
    this.savedPlayer = saved;
    this.lastPlayerPos.set(saved.x, saved.y, saved.z);
  }

  /** Estado do criativo para bancada/estatística. */
  creativeState(): Record<string, unknown> {
    return {
      enabled: CREATIVE_MODE,
      items: ITEM_IDS.length,
      tools: this.crafted.map((tool) => tool.kind),
      recipes: ALL_RECIPE_KEYS.filter((key) => this.discoveries.has(key)).length,
      projects: ALL_PROJECT_KEYS.filter((key) => this.discoveries.has(key)).length,
      minStock: Math.min(...ITEM_IDS.map((id) => this.inventory[id])),
    };
  }

  /** Ferramenta íntegra do catálogo criativo, pelas partes reais. */
  private creativeTool(kind: ToolKind): CraftedItem {
    const materialFor = (slot: {
      materials: ItemId[]; minTier?: number;
    }): ItemId => {
      if ((slot.minTier ?? 0) >= 2 && slot.materials.includes('corda_grossa')) {
        return 'corda_grossa';
      }
      if ((slot.minTier ?? 0) >= 1 && slot.materials.includes('corda')) {
        return 'corda';
      }
      return slot.materials[0];
    };
    let parts: CraftedItem['parts'] = [];
    if (kind === 'espada_longa') {
      const project = projectByKey(kind)!;
      const units = project.slots.flatMap((slot) =>
        Array.from({ length: slot.qty }, () => ({
          item: materialFor(slot), condition: 1, origin: slot.origin,
        })));
      parts = projectToolParts(kind, units);
    } else {
      const def = RECIPES.find((recipe) => recipe.tool === kind)!;
      const selection: ConstructionSelection = {};
      for (const slot of def.slots) {
        const material = materialFor(slot);
        selection[material] = (selection[material] ?? 0) + slot.qty;
      }
      const result = evaluateConstruction(selection, {
        tools: TOOL_KINDS,
        nearWorkbench: true,
        nearYard: true,
        apparatus: { elevacao: true, roldana: true, cobertura: true },
      });
      if (result.ok && result.product && 'tool' in result.product) {
        parts = result.product.parts;
      }
    }
    const tool: CraftedItem = {
      id: `criativo-${kind}`,
      kind,
      parts: parts.map((part) => ({ ...part, condition: 1 })),
      quality: 2,
      reinforcements: {},
    };
    if (kind === 'tocha' || kind === 'lampiao') {
      tool.fuel = portableFuelSeconds(kind, tool.parts);
      tool.lit = false;
    }
    return tool;
  }

  /**
   * Modo criativo (Camada 6 · v3): qualquer ferramenta, veículo
   * ou item liberado na mochila sem custo, receitas e projetos
   * todos abertos, corpo sempre inteiro. Repõe o que for usado,
   * colocado, desmontado ou quebrado — testar não consome nada.
   * Só roda no namespace criativo; o progresso normal não sente.
   */
  private ensureCreativeUnlocks(): boolean {
    if (!CREATIVE_MODE) return false;
    let changed = false;
    for (const id of ITEM_IDS) {
      const stocked = creativeStockValue(this.inventory[id]);
      if (stocked !== this.inventory[id]) {
        this.inventory[id] = stocked;
        changed = true;
      }
    }
    for (const part of this.looseParts) {
      if (part.condition !== 1) {
        part.condition = 1;
        changed = true;
      }
    }
    for (const kind of TOOL_KINDS) {
      if (!this.crafted.some((tool) => tool.kind === kind)) {
        this.crafted.push(this.creativeTool(kind));
        changed = true;
      }
    }
    for (const tool of this.crafted) {
      for (const part of tool.parts) {
        if (part.condition !== 1) {
          part.condition = 1;
          changed = true;
        }
      }
      if (tool.kind === 'tocha' || tool.kind === 'lampiao') {
        const full = portableFuelSeconds(tool.kind, tool.parts);
        if ((tool.fuel ?? 0) < full) {
          tool.fuel = full;
          changed = true;
        }
      }
    }
    // Só semeia a mão na primeira liberação: depois, mão vazia
    // escolhida no scroll é escolha do jogador e fica vazia —
    // reequipar a cada quadro apagava o gesto de mão vazia (v6).
    if (this.equippedId || this.shellEquipped) {
      this.creativeHandSeeded = true;
    } else if (!this.creativeHandSeeded) {
      this.equippedId = this.crafted[0]?.id ?? null;
      this.creativeHandSeeded = true;
      changed = true;
    }
    for (const key of [
      ...ALL_RECIPE_KEYS, ...ALL_PROJECT_KEYS,
      'livro', 'caca', 'pa', 'aparato', 'comer', 'beber',
      this.islandId === 'vila' ? 'vila' : 'retorno',
    ]) {
      if (!this.discoveries.has(key)) {
        this.discoveries.add(key);
        changed = true;
      }
    }
    if (!this.exploration.state.bookTaken) {
      this.exploration.state.bookTaken = true;
      changed = true;
    }
    for (const spot of BOOK_SPOTS) {
      if (!this.exploration.state.pagesTaken.includes(spot)) {
        this.exploration.state.pagesTaken.push(spot);
        changed = true;
      }
    }
    // Caderno com todas as receitas/projetos anotados e páginas
    // de sobra; combinação guardada para anotar de novo se quiser.
    if (!this.notebook) {
      this.notebook = { pages: 48, notes: [] };
      changed = true;
    }
    if (this.notebook.pages < 48) {
      this.notebook.pages = 48;
      changed = true;
    }
    for (const key of [...ALL_RECIPE_KEYS, ...ALL_PROJECT_KEYS]) {
      if (!this.completedSelections[key]) {
        const project = projectByKey(key);
        this.completedSelections[key] = project && !project.locked
          ? Object.fromEntries(project.slots.map((slot) => [
            slot.materials[0], slot.qty,
          ]))
          : recipeDrawing(key).reduce<ConstructionSelection>(
            (selection, entry) => {
              selection[entry.item] = (selection[entry.item] ?? 0) + entry.qty;
              return selection;
            }, {},
          );
        changed = true;
      }
      if (!this.notebook.notes.some((note) => note.key === key)) {
        this.notebook.notes.push({
          key,
          selection: { ...this.completedSelections[key] },
        });
        changed = true;
      }
    }
    if (this.yard) {
      for (const upgrade of ['elevacao', 'roldana', 'cobertura'] as const) {
        if (!this.yard.upgrades[upgrade]) {
          this.yard.upgrades[upgrade] = true;
          changed = true;
        }
      }
    }
    for (const pl of this.placed) {
      if (pl.kind === 'lampiao' && pl.lamp) {
        for (const part of pl.lamp.tool.parts) part.condition = 1;
        pl.lamp.tool.fuel = Math.max(
          pl.lamp.tool.fuel ?? 0,
          portableFuelSeconds('lampiao', pl.lamp.tool.parts),
        );
      }
      if (pl.kind === 'barco_motor' && pl.boat
        && (pl.boat.fuel ?? 0) < MOTOR_INITIAL_FUEL) {
        pl.boat.fuel = MOTOR_INITIAL_FUEL;
        changed = true;
      }
      // Criativo: tanque refinado cheio para testar (Camada 7).
      if (pl.kind === 'barco_motor' && pl.boat
        && normalizeRefined(pl.boat.refined) < BOAT_TANK_CAPACITY) {
        pl.boat.refined = BOAT_TANK_CAPACITY;
        changed = true;
      }
      // Criativo: tanque do navio cheio para pilotar testando.
      if (pl.kind === 'navio' && pl.shipIndex !== undefined) {
        const tank = this.shipTanks.ships[pl.shipIndex];
        if (tank && !tank.destroyed && tank.level < SHIP_TANK_CAPACITY) {
          tank.level = SHIP_TANK_CAPACITY;
          changed = true;
        }
      }
    }
    this.survival = {
      hunger: 100,
      thirst: 100,
      health: 100,
      sickness: 0,
      freshShellWater: this.inventory.concha_agua,
      stomachT: 0,
    };
    return changed;
  }

  /** Clima do quadro: chuva na fogueira/ambiente, streaming curto. */
  setWeather(
    climate: ClimateState,
    rainAt?: (x: number, z: number) => number,
  ): void {
    this.weatherRain = climate.rain;
    if (rainAt) this.rainAt = rainAt;
    this.weatherWind = climate.wind;
    this.weatherWindAngle = climate.windAngle;
    this.wildlife.setSeasonActivity(climate.season.faunaActivity);
    if (Math.abs(climate.streamScale - this.weatherStreamScale) > 0.02) {
      this.weatherStreamScale = climate.streamScale;
      const scale = this.effectiveVegetationDistance
        * this.weatherStreamScale;
      for (const set of this.meshes.values()) set.setDistanceScale(scale);
      for (const set of this.portionMeshes.values()) set.setDistanceScale(scale);
      this.wildlife.setWeatherStreamScale(climate.streamScale);
      this.marine?.setDrawScale(
        this.graphicsSettings.animalDrawDistance, climate.streamScale,
      );
    }
  }

  /** Liga o casco à onda que o oceano desenha (v13). */
  attachWaveProvider(provider: (x: number, z: number) => number): void {
    this.waveHeightProvider = provider;
    // Provedor real reassume: bancada de teste não sequestra o mar.
    this.benchWaveProvider = null;
  }

  private effectiveWaveProvider(): ((x: number, z: number) => number) | undefined {
    return this.benchWaveProvider ?? this.waveHeightProvider ?? undefined;
  }

  private npcSettingsFrom(
    settings: GraphicsSettings,
  ): NpcPerformanceSettings {
    return {
      population: settings.npcPopulation,
      drawDistance: settings.npcDrawDistance,
      animationDistance: settings.npcAnimationDistance,
      shadowDistance: settings.npcShadowDistance,
      logicDistance: settings.npcLogicDistance,
      labelDistance: settings.npcLabelDistance,
    };
  }

  /**
   * Manual guardado × efetivo aplicado (v7): com o dinâmico
   * ligado quem manda é a adaptação, mas o save guarda os
   * manuais travados para voltarem ao desligar.
   */
  setGraphicsSettings(
    settings: GraphicsSettings,
    persist = true,
    effective: GraphicsSettings = settings,
  ): void {
    const small = Math.min(window.innerWidth, window.innerHeight) < 700;
    this.graphicsSettings = normalizeGraphicsSettings(settings, small);
    const applied = normalizeGraphicsSettings(effective, small);
    this.effectiveVegetationDistance = applied.vegetationDistance;
    const streamScale = applied.vegetationDistance
      * this.weatherStreamScale;
    for (const set of this.meshes.values()) set.setDistanceScale(streamScale);
    for (const set of this.portionMeshes.values()) {
      set.setDistanceScale(streamScale);
    }
    sounds.setSettings(
      this.graphicsSettings.soundEnabled, this.graphicsSettings.soundVolume,
    );
    this.wildlife.setAnimalDrawDistances(
      applied.animalDetailDistance,
      applied.animalDrawDistance,
    );
    this.marine?.setDrawScale(
      applied.animalDrawDistance, this.weatherStreamScale,
    );
    this.billboardDistance = applied.billboardDistance;
    this.billboardQuality = applied.billboardQuality;
    this.exploration.setBillboardSettings(
      applied.billboardDistance, applied.billboardQuality,
    );
    for (const sprite of this.placedBillboards.values()) {
      sprite.setQuality(applied.billboardQuality);
    }
    this.yardBillboard?.setQuality(applied.billboardQuality);
    this.npcs?.setSettings(this.npcSettingsFrom(applied));
    if (persist) this.save();
  }

  /** Raio caiu (v12): bichos reagem ao clarão/estrondo. */
  startleAnimals(x: number, z: number): number {
    return this.wildlife.startleAt(x, z);
  }

  /** Chão com buracos: apoio do jogador lê a mesma depressão. */
  groundHeightAt(x: number, z: number): number {
    return this.wildlife.groundHeightAt(x, z);
  }

  platformHeightAt(x: number, z: number, feetY: number): number | null {
    return this.platformHitAt(x, z, feetY, 'player', true)?.y ?? null;
  }

  /**
   * Plataformas com a superfície nomeada (v13): naufrágio, cabana,
   * vila, pedras, construções do jogador, troncos e — só para o
   * jogador — convés móvel e dorso de bicho. Morador não ancora
   * em plataforma móvel: a rotina 2D dele não acompanha o casco.
   */
  private platformHitAt(
    x: number, z: number, feetY: number,
    audience: 'player' | 'npc', includeVillage: boolean,
  ): VillageSupportHit | null {
    const candidates: VillageSupportHit[] = [];
    const add = (y: number | null, kind: string): void => {
      if (y !== null) candidates.push({ y, kind });
    };
    add(this.exploration.wreckPlatformHeightAt(x, z, feetY), 'naufragio');
    add(this.exploration.cabinPlatformHeightAt(x, z, feetY), 'cabana');
    add(this.exploration.ruinPlatformHeightAt(x, z, feetY), 'ruina');
    if (includeVillage) {
      const village = this.exploration.villageSupportHeightAt(x, z, feetY);
      if (village) candidates.push(village);
    }
    // Pular sobre pedras: média/grande é plataforma conforme a
    // altura atual (encolhe com a coleta). Só apoia quem já está
    // perto do topo (pousando ou subindo degrau baixo) — andar
    // contra a lateral não teleporta para cima.
    this.rockGrid?.forEachNear(x, z, 3.5, ({ index }) => {
      const rock = this.vegetation.rockSpots[index];
      const remaining = this.rockRemaining(index);
      if (remaining <= 0) return;
      const fraction = remaining / rockYield(rock.scale);
      const top = rockTopHeight(rock, fraction);
      if (top === null || top > feetY + 0.68) return;
      const radius = 0.68 * rockVisualScale(rock.scale, fraction) + 0.22;
      if (Math.hypot(x - rock.x, z - rock.z) <= radius) add(top, 'pedra');
    });
    for (const pl of this.placed) {
      if (pl.kind !== 'mesa' && pl.kind !== 'prensa_papel'
        && pl.kind !== 'destilador'
        && pl.kind !== 'torre_vigia' && !(pl.collapsed
        && (pl.kind === 'abrigo' || pl.kind === 'abrigo_reforcado'))) continue;
      const dx = x - pl.x;
      const dz = z - pl.z;
      const cos = Math.cos(pl.rot);
      const sin = Math.sin(pl.rot);
      const lx = dx * cos - dz * sin;
      const lz = dx * sin + dz * cos;
      // Mesa em pé é plataforma de trabalho; desabada, escombro
      // baixo que dá para subir/atravessar sem prender.
      if (pl.kind === 'torre_vigia' && !pl.collapsed) {
        const baseY = pl.y - (pl.drop ?? 0);
        const top = baseY + WATCHTOWER.platformY;
        if (Math.abs(lx) <= WATCHTOWER.platformHalf
          && Math.abs(lz) <= WATCHTOWER.platformHalf
          && top <= feetY + 0.68) add(top, 'torre');
        // Escada da frente (v5 degraus, v6 rampa guiada): o
        // apoio é a rampa contínua pé→plataforma, então subir
        // correndo não pula o degrau alcançável nem atravessa
        // a escada — a subida é guiada em qualquer velocidade.
        if (Math.abs(lx) <= 0.52) {
          const ramp = watchtowerLadderSupportY(lz);
          if (ramp !== null) {
            const rampTop = baseY + ramp;
            if (rampTop <= feetY + 0.68) add(rampTop, 'escada-torre');
          }
          for (const step of watchtowerLadderSteps()) {
            const stepTop = baseY + step.topY;
            if (Math.abs(lz - step.z) <= 0.24
              && stepTop <= feetY + 0.68) {
              add(stepTop, 'degrau-torre');
            }
          }
        }
        continue;
      }
      const top = pl.collapsed ? pl.y - (pl.drop ?? 0) + 0.38
        : pl.y + (pl.kind === 'destilador' ? 1.32 : 0.84);
      const halfX = pl.kind === 'mesa' || pl.kind === 'prensa_papel'
        || pl.kind === 'destilador' ? 0.95 : 1.7;
      const halfZ = pl.kind === 'mesa' || pl.kind === 'prensa_papel'
        || pl.kind === 'destilador' ? 0.55 : 1.3;
      if (Math.abs(lx) <= halfX && Math.abs(lz) <= halfZ && top <= feetY + 0.68) {
        add(top, pl.collapsed ? 'escombro' : pl.kind);
      }
    }
    // Convés de embarcação é plataforma móvel (v4): desembarcar
    // mantém o jogador sobre o barco, andando pelo convés; pular
    // de uma pedra/margem e pousar nele também apoia.
    if (audience === 'player') {
      for (const pl of this.placed) {
        if (!isBoatKind(pl.kind) || !pl.boat) continue;
        add(boatDeckHeightAt(pl.kind, pl, x, z, feetY), 'conves');
      }
    }
    // Tronco deitado é degrau/plataforma: sobe quem pousa em cima,
    // sem teleportar quem anda contra a lateral.
    for (const log of this.logs) {
      if (log.state === 'carregando' || log.state === 'arrastando') continue;
      const spec = LOG_SPECS[log.size];
      if (Math.hypot(x - log.x, z - log.z) > spec.length / 2 + 0.6) continue;
      if (distanceToLogAxis(log, x, z) > spec.radius + 0.22) continue;
      const top = log.y + spec.radius;
      if (top <= feetY + 0.68) add(top, 'tronco');
    }
    // Dorso de bicho maior (v11): plataforma móvel elíptica.
    if (audience === 'player') {
      add(this.wildlife.animalPlatformHeightAt(x, z, feetY), 'dorso-bicho');
    }
    let best: VillageSupportHit | null = null;
    for (const hit of candidates) {
      if (!best || hit.y > best.y) best = hit;
    }
    return best;
  }

  /**
   * Apoio da pata (Camada 7 · v24): topo real de praça,
   * calçada, ponte, piso/varanda/degrau/horta e pátio, por
   * continuidade da altura anterior. Superfície alta (balcão,
   * telhado, caixa, poço) nunca vira apoio de bicho.
   */
  private animalSupportAt(
    x: number, z: number, feetY: number | null, species: Species,
  ): VillageSupportHit {
    const ground = this.groundHeightAt(x, z);
    const candidates: VillageSupportHit[] = [
      { y: ground, kind: 'solo' },
      ...this.exploration.villageSupportCandidatesAt(x, z),
    ];
    if (this.yard
      && Math.hypot(x - this.yard.x, z - this.yard.z) <= YARD_RADIUS) {
      candidates.push({ y: ground + 0.045, kind: 'patio' });
    }
    const maxStep = species === 'boi' ? 0.34
      : species === 'gato' || species === 'cachorro' ? 0.48 : 0.42;
    return chooseAnimalSupport(candidates, ground, feetY, maxStep);
  }

  /**
   * Apoio do pé do morador (Camada 7 · v13): solo escavado/monte,
   * toda superfície pisável da vila pelo topo desenhado, pátio do
   * aparato e plataformas dinâmicas alcançáveis — sempre por
   * continuidade da altura anterior do pé (degrau até 0,68 m),
   * nunca teleportando do chão para telhado/balcão/caixa alta.
   * `feetY` null é nascimento/save: só superfície de nível do
   * chão conta, para quem nasce no píer/piso não cair no leito
   * nem acordar no telhado.
   */
  private npcSupportAt(
    x: number, z: number, feetY: number | null,
  ): VillageSupportHit {
    const ground = this.groundHeightAt(x, z);
    const candidates: VillageSupportHit[] = [{ y: ground, kind: 'solo' }];
    candidates.push(...this.exploration.villageSupportCandidatesAt(x, z));
    if (this.yard
      && Math.hypot(x - this.yard.x, z - this.yard.z) <= YARD_RADIUS) {
      candidates.push({ y: ground + 0.045, kind: 'patio' });
    }
    const dynamic = this.platformHitAt(
      x, z, feetY ?? ground, 'npc', false,
    );
    if (dynamic) candidates.push(dynamic);
    if (feetY === null) {
      const groundLevel = new Set([
        'solo', 'praca', 'calcada', 'ponte', 'rampa', 'viga-ponte',
        'fundacao', 'piso', 'varanda', 'degrau', 'horta', 'patio',
        'pedra', 'tronco', 'escombro', 'naufragio', 'cabana',
      ]);
      let best = candidates[0];
      for (const hit of candidates) {
        if (groundLevel.has(hit.kind) && hit.y > best.y) best = hit;
      }
      return best;
    }
    let best: VillageSupportHit | null = null;
    for (const hit of candidates) {
      if (hit.y <= feetY + 0.68 && (!best || hit.y > best.y)) best = hit;
    }
    return best ?? { y: ground, kind: 'solo' };
  }

  /**
   * Colisores do jogador: estruturas dinâmicas + corpos dos
   * bichos (v11). Separado de dynamicColliders porque esse é
   * também o ambiente dos bichos — bicho não vira obstáculo
   * de si mesmo; corpo×corpo já se resolve na fauna.
   */
  playerColliders(): CircleCollider[] {
    return [
      ...this.dynamicColliders('player'),
      ...this.wildlife.animalCollidersForPlayer(),
      // Morador é corpo sólido: não atravessa (v10).
      ...(this.npcs?.colliders() ?? []),
    ];
  }

  /**
   * Colisores dinâmicos: naufrágio e cabana (somem ao colher) e
   * mesas. Embarcação difere por audiência (v4): para o bicho o
   * casco é parede; para o jogador o topo do casco é o convés
   * onde ele anda, e só cabine/caldeira/mastro barram o passo.
   */
  dynamicColliders(
    audience: 'animal' | 'player' = 'animal',
  ): CircleCollider[] {
    const out = this.exploration.dynamicColliders();
    for (const pl of this.placed) {
      if (pl.kind === 'mesa' || pl.kind === 'prensa_papel'
        || pl.kind === 'destilador') {
        out.push({
          x: pl.x, z: pl.z, radius: 0.8,
          topY: pl.collapsed ? pl.y - (pl.drop ?? 0) + 0.5
            : pl.y + (pl.kind === 'destilador' ? 1.3 : 0.8),
        });
      }
      if (pl.kind === 'torre_vigia' && !pl.collapsed) {
        const cos = Math.cos(pl.rot);
        const sin = Math.sin(pl.rot);
        const baseY = pl.y - (pl.drop ?? 0);
        for (const sx of [-1, 1]) {
          for (const sz of [-1, 1]) {
            out.push({
              x: pl.x + sx * 1.02 * cos + sz * 1.02 * sin,
              z: pl.z - sx * 1.02 * sin + sz * 1.02 * cos,
              radius: 0.24,
              topY: baseY + WATCHTOWER.platformY,
            });
          }
        }
        // Parapeito do topo (v5): cerca em volta da plataforma
        // com abertura só na escada — quem sobe não passa direto
        // nem cai do topo andando; o fundo/lados param o passo.
        // A faixa vertical começa na plataforma, então no chão,
        // embaixo da torre, não vira parede invisível.
        for (const guard of watchtowerGuardColliders()) {
          out.push({
            x: pl.x + guard.lx * cos + guard.lz * sin,
            z: pl.z - guard.lx * sin + guard.lz * cos,
            radius: guard.radius,
            bottomY: baseY + guard.bottomY,
            topY: baseY + guard.topY,
          });
        }
        // Escada sólida (v6): montantes e degraus barram quem
        // entra por baixo ou de lado e barram bicho sempre.
        // Quem está subindo pela rampa (pés perto do apoio
        // guiado) não é empurrado pelos próprios degraus.
        const pdx = this.lastPlayerPos.x - pl.x;
        const pdz = this.lastPlayerPos.z - pl.z;
        const plx = pdx * cos - pdz * sin;
        const plz = pdx * sin + pdz * cos;
        const pFeet = this.lastPlayerPos.y - CONFIG.player.eyeHeight;
        const rampHere = watchtowerLadderSupportY(plz)
          ?? (plz > 2.02 ? 0 : null);
        const climbing = audience === 'player'
          && Math.abs(plx) <= 0.75
          && plz <= 2.5
          && rampHere !== null
          && pFeet >= baseY + rampHere - 0.9;
        if (!climbing) {
          const pushLadder = (
            lx: number, lz: number, radius: number,
            bottomY: number, topY: number,
          ): void => {
            out.push({
              x: pl.x + lx * cos + lz * sin,
              z: pl.z - lx * sin + lz * cos,
              radius,
              bottomY: baseY + bottomY,
              topY: baseY + topY,
            });
          };
          for (const step of watchtowerLadderSteps()) {
            for (const lx of [-0.36, 0, 0.36]) {
              pushLadder(lx, step.z, 0.2, step.topY - 0.1, step.topY);
            }
          }
          for (const sx of [-0.48, 0.48]) {
            for (let i = 0; i <= 4; i++) {
              const t = i / 4;
              pushLadder(
                sx, 1.86 + (0.92 - 1.86) * t, 0.09,
                0.12 + (3.05 - 0.12) * t - 0.12,
                0.12 + (3.05 - 0.12) * t + 0.12,
              );
            }
          }
        }
      }
      if (pl.collapsed && (pl.kind === 'abrigo' || pl.kind === 'abrigo_reforcado'
        || pl.kind === 'torre_vigia')) {
        out.push({
          x: pl.x, z: pl.z, radius: 1.25,
          topY: pl.y - (pl.drop ?? 0) + 0.55,
        });
      }
      // Abrigo em pé é construção sólida (v7): águas laterais e
      // fundo bloqueiam jogador e bicho; a boca da frente fica
      // livre para entrar, como no modelo.
      if (!pl.collapsed && (pl.kind === 'abrigo' || pl.kind === 'abrigo_reforcado')) {
        const scale = pl.kind === 'abrigo_reforcado' ? 1.22 : 1;
        const cos = Math.cos(pl.rot);
        const sin = Math.sin(pl.rot);
        const pushLocal = (
          lx: number, lz: number, radius: number, top: number,
        ): void => {
          out.push({
            x: pl.x + (lx * cos + lz * sin) * scale,
            z: pl.z + (-lx * sin + lz * cos) * scale,
            radius: radius * scale,
            topY: pl.y - (pl.drop ?? 0) + top * scale,
          });
        };
        for (const side of [-1, 1]) {
          for (const lz of [-1.05, -0.35, 0.35, 1.05]) {
            pushLocal(side * 1.08, lz, 0.44, 1.18);
          }
        }
        for (const lx of [-0.85, 0, 0.85]) pushLocal(lx, -1.15, 0.38, 1.7);
      }
      // Lampião colocado e embarcações são sólidos (Camada 6
      // · v2): bicho contorna o casco, não atravessa.
      if (pl.kind === 'lampiao') {
        out.push({
          x: pl.x, z: pl.z, radius: 0.24,
          topY: pl.y + (pl.lamp?.hung ? 1.7 : 0.68),
        });
      }
      if (isBoatKind(pl.kind)) {
        const spec = BOAT_DECK_SPECS[pl.kind];
        if (pl.kind === 'navio') {
          // Casco grande: mesma cápsula da colisão entre barcos.
          // Jogador no píer/água é barrado pela borda; pés no
          // convés já passaram do topo e andam livres (v3).
          for (const circle of boatCollisionCircles(pl.kind, pl)) {
            out.push({
              x: circle.x, z: circle.z, radius: circle.radius,
              topY: audience === 'player'
                ? pl.y + spec.deckY - 0.02
                : pl.y + 1.55,
            });
          }
        } else {
          const ax = Math.sin(pl.rot);
          const az = Math.cos(pl.rot);
          const halfLength = pl.kind === 'jangada' ? 1.7
            : pl.kind === 'barco_motor' ? 2.3 : 2.0;
          const radius = pl.kind === 'jangada' ? 1.05 : 0.82;
          for (const t of [-0.62, 0, 0.62]) {
            out.push({
              x: pl.x + ax * halfLength * t,
              z: pl.z + az * halfLength * t,
              radius,
              // Para o jogador, o topo é o convés: nadando ao lado
              // o casco barra; sobre ele, os pés já passaram do
              // topo e nada empurra para fora (v4).
              topY: audience === 'player'
                ? pl.y + spec.deckY - 0.02
                : pl.y + 0.72,
            });
          }
        }
        if (audience === 'player') {
          const obstacle = (
            lx: number, lz: number, r: number, top: number,
          ): void => {
            const at = boatLocalToWorld(pl, lx, lz);
            out.push({ x: at.x, z: at.z, radius: r, topY: pl.y + top });
          };
          if (pl.kind === 'navio') {
            // Convés andável com obstáculos reais: cabine (com
            // passagem lateral estreita), mastro, chaminé,
            // tanque, caixas/barril e pedestais do timão. O
            // lugar do leme fica livre para desembarcar nele.
            const side = shipTankSide(pl.shipIndex ?? 0);
            const burned = new Set(pl.burnedParts ?? []);
            if (!burned.has('cabine')) {
              obstacle(0, -3.4, 1.18, 3.3);
              obstacle(-0.95, -3.4, 0.52, 3.3);
              obstacle(0.95, -3.4, 0.52, 3.3);
            }
            if (!burned.has('mastro')) obstacle(0, 1.6, 0.22, 7.6);
            obstacle(-side * 1.1, -0.6, 0.42, 2.95);
            if (!burned.has('tanque')) obstacle(side * SHIP_DECK_ITEMS.tank.x, SHIP_DECK_ITEMS.tank.z, 0.8, 3.3);
            obstacle(-side * SHIP_DECK_ITEMS.crate.x, SHIP_DECK_ITEMS.crate.z, 0.58, 2.25);
            obstacle(side * SHIP_DECK_ITEMS.barrel.x, SHIP_DECK_ITEMS.barrel.z, 0.44, 2.2);
            obstacle(-0.55, -1.0, 0.22, 2.0);
            obstacle(0.55, -1.0, 0.22, 2.0);
          } else if (pl.kind === 'barco_motor') {
            // Cabine baixa e caldeira: anda-se ao redor, não
            // através; o leme atrás da cabine fica livre.
            obstacle(0, MOTOR_CABIN.centerZ, 0.62, MOTOR_CABIN.roofY);
            obstacle(0, -1.65, 0.48, 1.42);
          } else if (pl.kind === 'jangada') {
            obstacle(0, 0.7, 0.17, 3.4);
            obstacle(0, -1.5, 0.17, 2.4);
          } else {
            // Banco do barco a remo: degrau baixo, dá para subir.
            obstacle(0, -0.55, 0.42, 0.5);
          }
        }
      }
      // Círculo de pedras é sólido: jogador e bicho contornam.
      if (isCampfireKind(pl.kind)) {
        out.push({
          x: pl.x, z: pl.z,
          radius: campfireRadius(pl.kind) * 0.82,
          topY: pl.y - (pl.drop ?? 0) + 0.42,
        });
      }
    }
    // Pátio do aparato (v7): estacas e trilhos são sólidos
    // para o bicho contornar; a terra batida e as pedrinhas de
    // delimitação continuam atravessáveis a pé.
    if (this.yard) {
      const yard = this.yard;
      const cos = Math.cos(yard.rot);
      const sin = Math.sin(yard.rot);
      const pushYard = (
        lx: number, lz: number, radius: number, top: number,
      ): void => {
        out.push({
          x: yard.x + lx * cos + lz * sin,
          z: yard.z - lx * sin + lz * cos,
          radius,
          topY: yard.y + top,
        });
      };
      for (const sx of [-1, 1]) {
        for (const sz of [-1, 1]) {
          const d = (YARD_RADIUS - 0.25) / Math.SQRT2;
          pushYard(sx * d, sz * d, 0.22, 1.05);
        }
      }
      for (const side of [-1, 1]) {
        for (const lx of [-2.4, -1.2, 0, 1.2, 2.4]) {
          pushYard(lx, side * 1.7, 0.3, 0.3);
        }
      }
      if (yard.upgrades.elevacao) {
        for (const sx of [-1, 1]) {
          for (const sz of [-1, 1]) {
            pushYard(sx * 2.72, sz * 2.72, 0.24,
              yard.upgrades.cobertura ? 4.15 : 3.25);
          }
        }
      }
    }
    // Tronco físico sólido (jogador e bicho contornam; o segurado
    // e o arrastado não prendem quem está movendo).
    for (const log of this.logs) {
      if (log.state === 'carregando' || log.state === 'arrastando') continue;
      const spec = LOG_SPECS[log.size];
      const ax = Math.sin(log.rot);
      const az = Math.cos(log.rot);
      for (const t of [-0.36, 0, 0.36]) {
        out.push({
          x: log.x + ax * spec.length * t,
          z: log.z + az * spec.length * t,
          radius: spec.radius + 0.12,
          topY: log.y + spec.radius * 0.9,
        });
      }
    }
    return out;
  }

  /**
   * Resistência de arbusto/tufo para o jogador: fator de velocidade
   * em (x,z) — 1 fora, menor dentro, sem bloquear. Só vale com os
   * pés perto do chão do arbusto (em cima de plataforma não segura).
   */
  brushSlowFactorAt(x: number, z: number, feetY: number): number {
    // Peso do tronco segurado/arrastado segura o passo (Camada 5).
    let result = heldSpeedFactor(this.heldLog());
    this.brushGrid?.forEachNear(x, z, 2, (zone) => {
      if (Math.abs(feetY - zone.y) >= 1.6) return;
      result = Math.min(result, brushSlowFactorAt([zone], x, z));
    });
    return result;
  }

  /** Mesa de trabalho válida mais próxima (guarda itens, v13). */
  private nearestWorkbench(): PlacedStructure | null {
    let best: PlacedStructure | null = null;
    let bestDist = Infinity;
    for (const pl of this.placed) {
      if (pl.kind !== 'mesa' || pl.collapsed) continue;
      const dist = Math.hypot(
        pl.x - this.lastPlayerPos.x, pl.z - this.lastPlayerPos.z,
      );
      if (dist > 3.2 || dist >= bestDist) continue;
      if (Math.abs(this.lastPlayerPos.y - (pl.y + CONFIG.player.eyeHeight)) >= 2.5) continue;
      best = pl;
      bestDist = dist;
    }
    if (best && !best.workbench) {
      best.workbench = { mode: 'inventar', target: null, stored: [] };
    }
    return best;
  }

  /** Perto de uma mesa de trabalho colocada (libera o complexo). */
  private nearWorkbench(): boolean {
    // Criativo constrói o complexo em qualquer lugar.
    return CREATIVE_MODE || this.nearestWorkbench() !== null;
  }

  /** Dentro/perto do pátio do aparato (projeto grande entra). */
  private nearYard(): boolean {
    return CREATIVE_MODE || (this.yard !== null
      && Math.hypot(
        this.yard.x - this.lastPlayerPos.x,
        this.yard.z - this.lastPlayerPos.z,
      ) <= YARD_RADIUS + 1.5);
  }

  private constructionContext(): ConstructionContext {
    return {
      tools: CREATIVE_MODE ? TOOL_KINDS : this.crafted.map((c) => c.kind),
      equipped: this.equipped()?.kind ?? null,
      nearWorkbench: this.nearWorkbench(),
      nearYard: this.nearYard(),
      apparatus: CREATIVE_MODE
        ? { elevacao: true, roldana: true, cobertura: true }
        : this.yard?.upgrades,
    };
  }

  /** Chaves conhecidas: descobertas + livro/páginas lidos. */
  private knownRecipeKeys(): Set<string> {
    const known = new Set<string>(this.discoveries);
    if (CREATIVE_MODE) {
      for (const key of ALL_RECIPE_KEYS) known.add(key);
    }
    if (this.exploration.state.bookTaken) {
      for (const key of BOOK_RECIPES) known.add(key);
    }
    for (const spot of this.exploration.state.pagesTaken) {
      for (const key of PAGE_RECIPES[spot]) known.add(key);
    }
    return known;
  }

  /** Seleção (contagem) das unidades guardadas numa mesa/projeto. */
  private selectionFromUnits(
    units: readonly AllocatedUnit[],
  ): ConstructionSelection {
    const selection: ConstructionSelection = {};
    for (const unit of units) {
      selection[unit.item] = (selection[unit.item] ?? 0) + 1;
    }
    return selection;
  }

  /** Normaliza unidades guardadas vindas do save (sem inventar). */
  private normalizeStoredUnits(raw: unknown): AllocatedUnit[] {
    if (!Array.isArray(raw)) return [];
    const out: AllocatedUnit[] = [];
    for (const unit of raw) {
      if (!unit || typeof unit !== 'object') continue;
      const data = unit as Partial<AllocatedUnit>;
      if (!data.item || !ITEM_IDS.includes(data.item)) continue;
      out.push({
        item: data.item,
        condition: typeof data.condition === 'number'
          && Number.isFinite(data.condition)
          ? Math.max(0, Math.min(1, data.condition)) : 1,
        origin: typeof data.origin === 'string' ? data.origin : 'guardado',
        trait: typeof data.trait === 'string' ? data.trait : undefined,
        wearFactor: typeof data.wearFactor === 'number'
          && Number.isFinite(data.wearFactor) ? data.wearFactor : undefined,
      });
      if (out.length >= 72) break;
    }
    return out;
  }


  // --- Apoio, queda e desabamento (v13) -----------------------------------
  // Cavar embaixo de parede/objeto é permitido: quem decide é o
  // apoio restante. Objeto pequeno sem apoio cai solto; casa/
  // barraca fica em pé com duas ou mais pontas sobre o solo OU
  // metade da base sobre o solo, em qualquer orientação; sem
  // isso desaba em escombros coletáveis, sem sumir do nada.

  private itemLooseOptions(item: ResourceItem): LooseBodyOptions {
    switch (item.type) {
      case 'pedra':
        return { rollFactor: 0.85, restitution: 0.22, friction: 1.6, restTilt: 1.1 };
      case 'concha':
        return { rollFactor: 0.8, restitution: 0.18, friction: 1.8, restTilt: 0.7 };
      case 'galho':
      case 'galho_seco':
        return { rollFactor: 0.55, restitution: 0.15, friction: 2, restTilt: 1.25 };
      case 'bambu':
        return { rollFactor: 0.2, restitution: 0, friction: 2.4, restTilt: 0.65 };
      case 'flor':
        return { rollFactor: 0.08, restitution: 0, friction: 3, restTilt: 1.0 };
      default:
        return { rollFactor: 0.14, restitution: 0, friction: 2.8, restTilt: 0.8 };
    }
  }

  private itemRadius(item: ResourceItem): number {
    const base = item.type === 'fruta' ? 0.72
      : item.type === 'fruta_dourada' ? 0.62
      : item.type === 'bambu' ? 0.55
      : isSource(item.type) ? 0.45
      : 0.3;
    return base * item.scale;
  }

  private syncItemBody(item: ResourceItem): void {
    item.x = item.body.x;
    item.y = item.body.y;
    item.z = item.body.z;
    const zone = this.brushZones.find((z) => z.id === item.id);
    if (zone) {
      zone.x = item.x;
      zone.y = item.y;
      zone.z = item.z;
    }
    this.refreshInstance(item, this.aimed === item);
  }

  private itemSupport(item: ResourceItem) {
    const radius = this.itemRadius(item);
    const depCenter = this.wildlife.depressionAt(item.body.x, item.body.z);
    let depMax = depCenter;
    let unsupported = depCenter > 0.12 ? 1 : 0;
    let groundMin = this.groundHeightAt(item.body.x, item.body.z);
    let ux = 0;
    let uz = 0;
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      const sx = item.body.x + Math.cos(a) * radius;
      const sz = item.body.z + Math.sin(a) * radius;
      const dep = this.wildlife.depressionAt(sx, sz);
      depMax = Math.max(depMax, dep);
      groundMin = Math.min(groundMin, this.groundHeightAt(sx, sz));
      if (dep > 0.12) {
        unsupported++;
        ux += Math.cos(a);
        uz += Math.sin(a);
      }
    }
    return {
      depCenter, depMax,
      unsupportedFraction: unsupported / 9,
      groundCenter: this.groundHeightAt(item.body.x, item.body.z),
      groundMin,
      unsupportedDir: { x: ux, z: uz },
    };
  }

  /** Fatia escavada/aterrada: objetos e estruturas conferem apoio. */
  private onExcavationChanged(x: number, z: number): void {
    this.excavationCenter = { x, z };
    for (const item of this.items) {
      if (Math.hypot(item.x - x, item.z - z) > 3.4) continue;
      const support = this.itemSupport(item);
      if (support.depMax > 0.12 || item.body.y < support.groundCenter - 0.05) {
        if (!item.falling) {
          item.falling = true;
          item.body.settled = false;
          const dir = support.unsupportedDir;
          const len = Math.hypot(dir.x, dir.z);
          if (len > 0.1 && support.unsupportedFraction < 0.8) {
            item.body.tiltVx += (dir.z / len) * 1.3;
            item.body.tiltVz += -(dir.x / len) * 1.3;
          }
          if (item.type === 'concha') item.shellSpread = 1;
        }
      }
    }
    this.evaluateAllSupports(false);
    this.wildlife.refreshEnvironment();
  }

  private updateFallingItems(dt: number): void {
    let settledAny = false;
    for (const item of this.items) {
      if (!item.falling) continue;
      const support = this.itemSupport(item);
      // Fonte com metade da base apoiada inclina, sem cair: o
      // resto da raiz/base segura (mesma regra das estruturas).
      if (isSource(item.type) && support.depCenter <= 0.12
        && support.unsupportedFraction < 0.5 && !item.body.airborne) {
        const dir = support.unsupportedDir;
        const len = Math.hypot(dir.x, dir.z) || 1;
        const tilt = Math.min(0.32, support.depMax * 0.4);
        item.body.tiltX += ((dir.z / len) * tilt - item.body.tiltX)
          * Math.min(1, dt * 5);
        item.body.tiltZ += ((-(dir.x / len)) * tilt - item.body.tiltZ)
          * Math.min(1, dt * 5);
        const targetY = item.originY - support.depMax * 0.12;
        item.body.y += (targetY - item.body.y) * Math.min(1, dt * 5);
        this.syncItemBody(item);
        if (support.depMax <= 0.12) item.falling = false;
        continue;
      }
      const e = 0.35;
      const gradient = {
        x: (this.groundHeightAt(item.body.x + e, item.body.z)
          - this.groundHeightAt(item.body.x - e, item.body.z)) / (2 * e),
        z: (this.groundHeightAt(item.body.x, item.body.z + e)
          - this.groundHeightAt(item.body.x, item.body.z - e)) / (2 * e),
      };
      const floor = Math.min(
        support.groundCenter, support.groundMin + 0.05,
      );
      stepLooseBody(
        item.body, dt, floor, gradient, this.itemLooseOptions(item),
      );
      this.syncItemBody(item);
      if (item.body.settled && !item.body.airborne) {
        item.falling = false;
        settledAny = true;
      }
    }
    if (settledAny) {
      this.wildlife.refreshEnvironment();
      this.save();
    }
  }

  private settleItemsOnLoad(): void {
    for (const item of this.items) {
      const support = this.itemSupport(item);
      if (support.depMax <= 0.12) continue;
      if (isSource(item.type) && support.depCenter <= 0.12
        && support.unsupportedFraction < 0.5) {
        const dir = support.unsupportedDir;
        const len = Math.hypot(dir.x, dir.z) || 1;
        const tilt = Math.min(0.32, support.depMax * 0.4);
        item.body.tiltX = (dir.z / len) * tilt;
        item.body.tiltZ = -(dir.x / len) * tilt;
        item.body.y = item.originY - support.depMax * 0.12;
      } else {
        item.body.y = Math.min(
          support.groundCenter, support.groundMin + 0.05,
        );
        const dir = support.unsupportedDir;
        const len = Math.hypot(dir.x, dir.z) || 1;
        const tilt = Math.min(
          this.itemLooseOptions(item).restTilt, support.depMax * 0.45,
        );
        item.body.tiltX = (dir.z / len) * tilt;
        item.body.tiltZ = -(dir.x / len) * tilt;
        if (item.type === 'concha') item.shellSpread = 1;
      }
      item.body.settled = true;
      item.x = item.body.x;
      item.y = item.body.y;
      item.z = item.body.z;
      const zone = this.brushZones.find((z) => z.id === item.id);
      if (zone) { zone.x = item.x; zone.y = item.y; zone.z = item.z; }
    }
  }

  private supportPoints(
    points: Array<{ x: number; z: number }>,
    tolerance: number,
  ): SupportPoint[] {
    return points.map((point) => {
      const depression = this.wildlife.depressionAt(point.x, point.z);
      return {
        x: point.x, z: point.z, depression,
        supported: pointSupported(depression, tolerance),
      };
    });
  }

  private placedSupportSpec(pl: PlacedStructure): {
    tips: Array<{ x: number; z: number }>;
    base: Array<{ x: number; z: number }>;
    tipTolerance: number;
  } {
    const local = (lx: number, lz: number) => rotatedPoint(
      pl.x, pl.z, lx, lz, pl.rot,
    );
    if (pl.kind === 'mesa' || pl.kind === 'prensa_papel'
      || pl.kind === 'destilador') {
      return {
        tips: [local(-0.8, -0.42), local(0.8, -0.42),
          local(-0.8, 0.42), local(0.8, 0.42)],
        base: footprintSamples(pl.x, pl.z, 0.95, 0.55, pl.rot, 5),
        tipTolerance: 0.12,
      };
    }
    if (pl.kind === 'torre_vigia') {
      return {
        tips: [local(-1.15, -1.15), local(1.15, -1.15),
          local(-1.15, 1.15), local(1.15, 1.15)],
        base: footprintSamples(pl.x, pl.z, 1.15, 1.15, pl.rot, 6),
        tipTolerance: 0.12,
      };
    }
    if (pl.kind === 'abrigo' || pl.kind === 'abrigo_reforcado') {
      const k = pl.kind === 'abrigo_reforcado' ? 1.22 : 1;
      return {
        tips: [local(-1.55 * k, -1.05 * k), local(1.55 * k, -1.05 * k),
          local(-1.55 * k, 1.05 * k), local(1.55 * k, 1.05 * k)],
        base: footprintSamples(pl.x, pl.z, 1.55 * k, 1.2 * k, pl.rot, 6),
        tipTolerance: 0.12,
      };
    }
    const scale = pl.kind === 'fogueira_grande' ? 1.42 : 1;
    const radius = campfireRadius(pl.kind as CampfireKind);
    const tips = Array.from({ length: 6 }, (_, i) => {
      const a = (i / 6) * Math.PI * 2 + pl.rot;
      return {
        x: pl.x + Math.cos(a) * 0.64 * scale,
        z: pl.z + Math.sin(a) * 0.64 * scale,
      };
    });
    const base: Array<{ x: number; z: number }> = [{ x: pl.x, z: pl.z }];
    for (const ring of [0.45, 0.85]) {
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2 + pl.rot;
        base.push({
          x: pl.x + Math.cos(a) * radius * ring,
          z: pl.z + Math.sin(a) * radius * ring,
        });
      }
    }
    return { tips, base, tipTolerance: 0.12 };
  }

  private tiltForDirection(
    rot: number, dir: { x: number; z: number }, amount: number,
  ): { tiltX: number; tiltZ: number } {
    const cos = Math.cos(rot);
    const sin = Math.sin(rot);
    const lx = dir.x * cos - dir.z * sin;
    const lz = dir.x * sin + dir.z * cos;
    return { tiltX: lz * amount, tiltZ: -lx * amount };
  }

  private evaluateAllSupports(instant: boolean): void {
    for (const pl of this.placed) this.evaluatePlacedSupport(pl, instant);
    this.evaluateCabinSupport(instant);
  }

  private evaluatePlacedSupport(pl: PlacedStructure, instant: boolean): void {
    // Lampião é pequeno/pendurado e barco flutua: sem apoio de estrutura.
    if (pl.kind === 'lampiao' || isBoatKind(pl.kind)) return;
    if (pl.collapsed) {
      this.placedPoseTarget.set(pl, {
        drop: pl.drop ?? 0.8, tiltX: pl.tiltX ?? 0, tiltZ: pl.tiltZ ?? 0,
      });
      if (instant) this.applyPlacedPose(pl);
      return;
    }
    const spec = this.placedSupportSpec(pl);
    const support = evaluateStructureSupport(
      this.supportPoints(spec.tips, spec.tipTolerance),
      this.supportPoints(spec.base, 0.12),
    );
    // Tripé sobre a fogueira: três pés próprios; sem apoio ele
    // tomba (carne volta para a mochila, nada some).
    if (isCampfireKind(pl.kind) && pl.tripe) {
      const scale = pl.kind === 'fogueira_grande' ? 1.42 : 1;
      const feet = Array.from({ length: 3 }, (_, i) => {
        const a = (i / 3) * Math.PI * 2 + 0.5 + pl.rot;
        return {
          x: pl.x + Math.cos(a) * 0.78 * scale,
          z: pl.z + Math.sin(a) * 0.78 * scale,
        };
      });
      const tripeSupport = evaluateStructureSupport(
        this.supportPoints(feet, 0.12),
        this.supportPoints(feet, 0.12),
      );
      if (!support.stable || !tripeSupport.stable) {
        this.toppleTripe(pl, instant);
      }
    }
    if (support.stable) {
      const dir = collapseDirection(support, pl.x, pl.z, pl.rot);
      const amount = Math.min(
        0.14,
        (1 - support.baseFraction) * 0.16
          + support.unsupportedDepression * 0.03,
      );
      const tilt = support.unsupportedDepression > 0.02
        ? this.tiltForDirection(pl.rot, dir, amount)
        : { tiltX: 0, tiltZ: 0 };
      this.placedPoseTarget.set(pl, {
        drop: Math.min(0.4, support.unsupportedDepression * 0.28),
        ...tilt,
      });
      if (instant) {
        const target = this.placedPoseTarget.get(pl)!;
        pl.drop = target.drop;
        pl.tiltX = target.tiltX;
        pl.tiltZ = target.tiltZ;
        this.applyPlacedPose(pl);
      }
      return;
    }
    // Sem base: desaba para o lado que perdeu o solo.
    const dir = collapseDirection(support, pl.x, pl.z, pl.rot + 1.3);
    const depCenter = this.wildlife.depressionAt(pl.x, pl.z);
    const tiltAmount = isCampfireKind(pl.kind) ? 0.3
      : pl.kind === 'mesa' || pl.kind === 'prensa_papel' || pl.kind === 'destilador' ? 0.52 : 0.56;
    const tilt = this.tiltForDirection(pl.rot, dir, tiltAmount);
    pl.collapsed = true;
    pl.collapseDirX = dir.x;
    pl.collapseDirZ = dir.z;
    const target = {
      drop: Math.min(2.2, Math.max(0.55, depCenter + 0.3)),
      ...tilt,
    };
    this.placedPoseTarget.set(pl, target);
    if (isCampfireKind(pl.kind) && pl.fire?.state === 'acesa') {
      pl.fire = smotherCampfire(pl.fire);
    }
    if (instant) {
      pl.drop = target.drop;
      pl.tiltX = target.tiltX;
      pl.tiltZ = target.tiltZ;
      this.applyPlacedPose(pl);
    } else {
      this.pushPlayerOut(pl.x, pl.z, pl.kind === 'mesa' || pl.kind === 'prensa_papel' || pl.kind === 'destilador' ? 1.3 : 2.1);
      this.wildlife.spawnDust(
        new THREE.Vector3(pl.x, pl.y + 0.4, pl.z), 46,
      );
      this.showTextPopup(
        pl.kind === 'mesa'
          ? 'A mesa desabou sem base — escombros coletáveis'
          : pl.kind === 'prensa_papel'
            ? 'A prensa desabou sem base — escombros coletáveis'
            : pl.kind === 'destilador'
              ? 'O destilador desabou sem base — escombros coletáveis'
          : pl.kind === 'torre_vigia'
            ? 'A torre desabou sem base — escombros coletáveis'
            : pl.kind === 'abrigo' || pl.kind === 'abrigo_reforcado'
              ? 'O abrigo desabou sem base — escombros coletáveis'
            : 'A fogueira desabou sem base — pedras e cinzas ficam',
        pl.kind,
      );
    }
    this.save();
  }

  private toppleTripe(pl: PlacedStructure, instant: boolean): void {
    if (!pl.tripe) return;
    const meat = pl.tripe.meat;
    pl.tripe = undefined;
    this.inventory.tripe++;
    if (meat) {
      this.inventory[this.roastResultItem(meat)]++;
    }
    if (!instant) {
      this.wildlife.spawnDust(
        new THREE.Vector3(pl.x, pl.y + 0.7, pl.z), 22,
      );
      this.showTextPopup(
        'O tripé tombou sem apoio — voltou para a mochila', 'tripe',
      );
    }
    this.rebuildPlaced();
    this.refreshCounts();
    this.save();
  }

  private evaluateCabinSupport(instant: boolean): void {
    if (this.exploration.cabinGone || this.exploration.cabinCollapsed) {
      return;
    }
    const points = this.exploration.cabinSupportPoints();
    const support = evaluateStructureSupport(
      this.supportPoints(points.tips, 0.3),
      this.supportPoints(points.base, 0.12),
    );
    if (support.stable) {
      const dir = collapseDirection(
        support, points.center.x, points.center.z, points.rot,
      );
      const amount = Math.min(
        0.13,
        (1 - support.baseFraction) * 0.15
          + support.unsupportedDepression * 0.025,
      );
      const tilt = support.unsupportedDepression > 0.02
        ? this.exploration.cabinTiltForDirection(dir.x, dir.z, amount)
        : { tiltX: 0, tiltZ: 0 };
      const drop = Math.min(0.45, support.unsupportedDepression * 0.3);
      this.exploration.setCabinPose(drop, tilt.tiltX, tilt.tiltZ, instant);
      this.exploration.state.cabinCollapse = drop > 0.01 || amount > 0.01
        ? {
          collapsed: false, dirX: dir.x, dirZ: dir.z,
          drop, tiltX: tilt.tiltX, tiltZ: tilt.tiltZ,
        }
        : null;
      return;
    }
    const dir = collapseDirection(
      support, points.center.x, points.center.z, points.rot + 0.7,
    );
    const depCenter = this.wildlife.depressionAt(
      points.center.x, points.center.z,
    );
    const drop = Math.min(1.9, Math.max(0.85, depCenter + 0.45));
    const tilt = this.exploration.cabinTiltForDirection(dir.x, dir.z, 0.42);
    this.exploration.state.cabinCollapse = {
      collapsed: true, dirX: dir.x, dirZ: dir.z,
      drop, tiltX: tilt.tiltX, tiltZ: tilt.tiltZ,
    };
    if (!instant) this.pushPlayerOutOfCabin();
    this.exploration.setCabinPose(drop, tilt.tiltX, tilt.tiltZ, instant);
    if (!instant) {
      const groundY = this.groundHeightAt(points.center.x, points.center.z);
      this.wildlife.spawnDust(
        new THREE.Vector3(points.center.x, groundY + 0.8, points.center.z), 70,
      );
      for (const tip of points.tips) {
        this.wildlife.spawnDust(
          new THREE.Vector3(tip.x, this.groundHeightAt(tip.x, tip.z) + 0.4, tip.z),
          18,
        );
      }
      this.showTextPopup(
        'A cabana desabou sem base — o que restou está nos escombros',
        'abrigo',
      );
    }
    this.save();
  }

  /** Empurra o jogador para fora da pegada que vai desabar. */
  private pushPlayerOut(cx: number, cz: number, radius: number): void {
    const pos = this.currentPlayerPos ?? this.lastPlayerPos;
    const dx = pos.x - cx;
    const dz = pos.z - cz;
    const dist = Math.hypot(dx, dz);
    if (dist >= radius) return;
    const len = dist || 1;
    const nx = dist > 0.01 ? dx / len : 1;
    const nz = dist > 0.01 ? dz / len : 0;
    pos.x = cx + nx * (radius + 0.35);
    pos.z = cz + nz * (radius + 0.35);
  }

  private pushPlayerOutOfCabin(): void {
    const points = this.exploration.cabinSupportPoints();
    const pos = this.currentPlayerPos ?? this.lastPlayerPos;
    const dx = pos.x - points.center.x;
    const dz = pos.z - points.center.z;
    const cos = Math.cos(points.rot);
    const sin = Math.sin(points.rot);
    const lx = dx * cos - dz * sin;
    const lz = dx * sin + dz * cos;
    if (Math.abs(lx) > 2.9 || Math.abs(lz) > 2.5) return;
    // Sai pelo lado mais perto (porta ou parede mais próxima).
    const options = [
      { lx: -3.1, lz }, { lx: 3.1, lz },
      { lx, lz: -2.7 }, { lx, lz: 2.7 },
    ].sort((a, b) => Math.hypot(a.lx - lx, a.lz - lz)
      - Math.hypot(b.lx - lx, b.lz - lz));
    const out = rotatedPoint(
      points.center.x, points.center.z,
      options[0].lx, options[0].lz, points.rot,
    );
    pos.x = out.x;
    pos.z = out.z;
  }

  private applyPlacedPose(pl: PlacedStructure): void {
    const group = this.placedGroups.get(pl)
      ?? this.fireVisuals.get(pl)?.group;
    if (!group) return;
    group.position.set(pl.x, pl.y - (pl.drop ?? 0), pl.z);
    group.rotation.order = 'YXZ';
    if (isBoatKind(pl.kind)) {
      // pitch/roll já somam onda + afundamento (v13).
      group.rotation.set(pl.pitch ?? 0, pl.rot, pl.roll ?? 0);
    } else {
      group.rotation.set(pl.tiltX ?? 0, pl.rot, pl.tiltZ ?? 0);
    }
  }

  private updatePlacedPoses(dt: number): void {
    for (const pl of this.placed) {
      const target = this.placedPoseTarget.get(pl);
      if (!target) continue;
      const k = 1 - Math.exp(-dt * (pl.collapsed ? 2.6 : 3.2));
      const drop = (pl.drop ?? 0) + (target.drop - (pl.drop ?? 0)) * k;
      const tiltX = (pl.tiltX ?? 0) + (target.tiltX - (pl.tiltX ?? 0)) * k;
      const tiltZ = (pl.tiltZ ?? 0) + (target.tiltZ - (pl.tiltZ ?? 0)) * k;
      if (Math.abs(drop - (pl.drop ?? 0)) < 0.0004
        && Math.abs(tiltX - (pl.tiltX ?? 0)) < 0.0004
        && Math.abs(tiltZ - (pl.tiltZ ?? 0)) < 0.0004) continue;
      pl.drop = drop;
      pl.tiltX = tiltX;
      pl.tiltZ = tiltZ;
      this.applyPlacedPose(pl);
    }
  }

  /** Coletar escombros de mesa/abrigo desabado: recursos voltam. */
  private collectRubble(pl: PlacedStructure): void {
    const returns: Array<[ItemId, number]> = pl.kind === 'mesa'
      ? [['tabua', 1], ['madeira', 2], ['corda', 1]]
      : pl.kind === 'prensa_papel'
        ? [['tabua', 1], ['madeira', 2], ['pedra', 1], ['corda', 1]]
        : pl.kind === 'destilador'
          ? [['metal', 1], ['tabua', 1], ['madeira', 1], ['pedra', 1], ['corda', 1]]
        : pl.kind === 'torre_vigia'
          ? [['tabua', 3], ['madeira', 7], ['corda_grossa', 2], ['pedra', 2]]
          : pl.kind === 'abrigo_reforcado'
            ? [['madeira', 7], ['corda_grossa', 1]]
            : [['madeira', 4], ['corda', 1]];
    for (const [id, qty] of returns) this.gainItem(id, qty, true);
    // Nada guardado some no desabamento: itens da mesa voltam
    // com o desgaste, fibra/folhas da prensa voltam também.
    if (pl.workbench) {
      for (const unit of pl.workbench.stored) {
        returnPart(
          this.inventory, this.looseParts, unit.item, 1,
          unit.condition, unit.origin, unit.trait, unit.wearFactor,
        );
      }
    }
    if (pl.press) {
      if (pl.press.fiber > 0) this.gainItem('fibra', pl.press.fiber, true);
      if (pl.press.ready > 0) this.gainItem('papel', pl.press.ready, true);
    }
    if (pl.distiller) {
      // Resina/lenha guardadas e destilado pronto voltam também.
      if (pl.distiller.resin > 0) this.gainItem('resina', pl.distiller.resin, true);
      if (pl.distiller.heat > 0) this.gainItem('galho_seco', pl.distiller.heat, true);
      if (pl.distiller.ready > 0) this.gainItem('combustivel', pl.distiller.ready, true);
    }
    this.placed = this.placed.filter((other) => other !== pl);
    this.placedGroups.delete(pl);
    this.placedPoseTarget.delete(pl);
    this.aimedRubble = null;
    this.rebuildPlaced();
    this.showTextPopup('Escombros coletados', pl.kind);
    this.refreshCounts();
    this.refreshPanel();
    this.save();
  }

  // --- Posicionamento determinístico por bioma ---------------------------

  private *placeItemsSteps(
    treeSpots: readonly { x: number; z: number }[],
    rockSpots: readonly RockSpot[],
  ): Generator<void, void> {
    const rng = makeRng(CONFIG.seed ^ 0xca2a);
    const { spawn } = CONFIG.player;
    const counts = CONFIG.resources.counts;

    // Grade incremental (v25): espaçamento só olha a vizinhança,
    // não os 583 itens a cada candidato.
    const placedGrid = new PointGrid<ResourceItem>([], 9);
    const farEnough = (type: ResourceType, x: number, z: number): boolean => {
      const floraNova = type === 'fruta_dourada' || type === 'erva' || type === 'bambu' || type === 'flor';
      return !placedGrid.someNear(x, z, 9, (other) => {
        const min = other.type === type
          ? (type === 'concha' ? 5 : type === 'bambu' ? 9 : floraNova ? 5 : 7)
          : floraNova ? 2.2 : 3.5;
        return Math.hypot(other.x - x, other.z - z) < min;
      });
    };

    const accept = (
      type: ResourceType, x: number, z: number, h: number, s: number,
    ): boolean => {
      switch (type) {
        case 'galho':
          return h > 1.0 && h < 17 && s < 0.62;
        case 'pedra':
          return (h > 0.2 && s > 0.3 && s < 0.85) || (h > -0.1 && h < 1.3 && s < 0.5);
        case 'fibra':
          return h > 0.8 && h < 16 && s < 0.55;
        case 'fruta':
          return h > 1.2 && h < 16 && s < 0.55;
        case 'concha': {
          // Concha só em praia de areia de verdade, assentada na
          // inclinação do solo (nunca em costa rochosa).
          const coast = coastMetrics(x, z);
          return coast.sandiness > 0.5 && coast.inland > -0.5
            && coast.inland < Math.max(3, coast.sandWidth)
            && h > 0.03 && h < 0.95 && s < 0.38;
        }
        case 'fruta_dourada':
          return h > 1.5 && h < 15 && s < 0.52;
        case 'erva':
          return h > 0.8 && h < 16 && s < 0.55;
        case 'bambu': {
          // Moita em terreno baixo e úmido atrás da praia arenosa,
          // não na escarpa rochosa.
          const coast = coastMetrics(x, z);
          return coast.sandiness > 0.35 && coast.inland > 2 && coast.inland < 34
            && h > 0.7 && h < 4.2 && s < 0.4;
        }
        case 'flor':
          return h > 0.9 && h < 16 && s < 0.55;
        case 'galho_seco':
          // Seco nasce longe das árvores (clareira, orla, encosta):
          // perto de árvore o galho caído ainda está fresco.
          return h > 0.35 && h < 17 && s < 0.62
            && !cachedGrid(treeSpots as {x:number;z:number}[]).someNear(x, z, 6.5, (t) => Math.hypot(t.x - x, t.z - z) <= 6.5);
      }
    };

    const candidate = (type: ResourceType, nearSpawn: boolean): { x: number; z: number } => {
      if (type === 'galho' && treeSpots.length > 0) {
        // Galho nasce perto de uma árvore de verdade (chão da mata).
        const pool = nearSpawn
          ? treeSpots.filter((t) => Math.hypot(t.x - spawn.x, t.z - spawn.z) < 45)
          : treeSpots;
        const tree = pool[Math.floor(rng() * pool.length)] ?? treeSpots[0];
        const angle = rng() * Math.PI * 2;
        const dist = 1.2 + rng() * 2.4;
        return { x: tree.x + Math.cos(angle) * dist, z: tree.z + Math.sin(angle) * dist };
      }
      if (type === 'concha') {
        // Concha segue a costa assimétrica real: ângulo + distância
        // da linha d'água dentro da faixa de areia daquele trecho.
        const baseAngle = Math.atan2(spawn.z, spawn.x);
        const angle = nearSpawn ? baseAngle + (rng() - 0.5) * 1.1 : rng() * Math.PI * 2;
        const inland = lerp(0.4, 9, Math.pow(rng(), 1.4));
        const dist = coastRadiusAtAngle(angle) - inland;
        return { x: Math.cos(angle) * dist, z: Math.sin(angle) * dist };
      }
      if (type === 'bambu') {
        // Moita atrás da praia: distância real da linha d'água na
        // costa assimétrica, em trecho arenoso/úmido.
        const baseAngle = Math.atan2(spawn.z, spawn.x);
        const angle = nearSpawn ? baseAngle + (rng() - 0.5) * 1.4 : rng() * Math.PI * 2;
        const inland = lerp(8, 30, rng());
        const dist = coastRadiusAtAngle(angle) - inland;
        return { x: Math.cos(angle) * dist, z: Math.sin(angle) * dist };
      }
      if (nearSpawn) {
        const angle = rng() * Math.PI * 2;
        const dist = 7 + rng() * 14;
        return { x: spawn.x + Math.cos(angle) * dist, z: spawn.z + Math.sin(angle) * dist };
      }
      const angle = rng() * Math.PI * 2;
      const dist = Math.sqrt(rng()) * 192;
      return { x: Math.cos(angle) * dist, z: Math.sin(angle) * dist };
    };

    for (const type of TYPES) {
      let placed = 0;
      let guard = counts[type] * 300;
      let attempts = 0;
      while (placed < counts[type] && guard-- > 0) {
        if (++attempts % 200 === 0) yield;
        // O primeiro de cada tipo nasce perto do spawn: o jogador
        // encontra algo coletável logo no começo, sem procurar a ilha toda.
        const nearSpawn = placed === 0;
        let { x, z } = candidate(type, nearSpawn);
        // Mato não atravessa pedra: arbusto/tufo que cairia dentro
        // de uma pedra nasce encostado na borda dela (empurrão
        // determinístico, sem consumir RNG a mais).
        if (isSource(type)) {
          const out = pushOutOfRocks(x, z, rockSpots, 0.3);
          x = out.x;
          z = out.z;
        }
        const h = terrainHeight(x, z);
        if (this.islandId === 'vila' && insideVillageBuiltArea(x, z)) continue;
        if (!accept(type, x, z, h, terrainSlope(x, z))
          || !farEnough(type, x, z)) continue;
        // Arbusto/fonte não sobrepõe tronco (observação do Thiago).
        // Galho caído pode ficar perto da árvore, só não dentro dela.
        const treeClearance = type === 'fruta' || type === 'fruta_dourada' ? 1.25
          : type === 'bambu' ? 1.05
          : isSource(type) ? 0.9
          : 0.65;
        if (!clearOfTrees(x, z, treeSpots, treeClearance)) continue;
        // Regiões de densidade: fonte da flora acompanha o mato
        // (orla limpa, interior concentrado, clareira espaçada mas
        // com recurso). O primeiro de cada tipo, perto do spawn, é
        // isento — começo jogável garantido. Galho segue as árvores,
        // pedra/concha/bambu seguem costa/encosta como já era.
        if (!nearSpawn && isSource(type) && type !== 'bambu') {
          const spots = this.exploration.spots;
          const clearings: Clearing[] = [
            { x: spawn.x, z: spawn.z, radius: 5, feather: 7 },
            { x: spots.naufragio.x, z: spots.naufragio.z, radius: 7, feather: 6 },
            { x: spots.cabana.x, z: spots.cabana.z, radius: 6.5, feather: 7 },
            { x: spots.caverna.x, z: spots.caverna.z, radius: 6, feather: 6 },
          ];
          if (rng() >= sourceDensity(x, z, h, clearings)) continue;
        }
        const item: ResourceItem = {
          id: `${type}-${placed}`,
          type,
          index: placed,
          x,
          y: h,
          z,
          scale: lerp(0.85, 1.3, rng()),
          rotation: rng() * Math.PI * 2,
          tint: rng(),
          available: true,
          respawnAt: 0,
          originX: x,
          originY: h,
          originZ: z,
          body: looseBodyAt(x, h, z),
          falling: false,
        };
        if (type === 'fruta') {
          item.berries = [];
          for (let b = 0; b < PORTIONS.fruta!; b++) {
            const theta = rng() * Math.PI * 2;
            const phi = rng() * Math.PI * 0.62; // hemisfério de cima/lados
            item.berries.push(
              new THREE.Vector3(
                Math.cos(theta) * Math.sin(phi) * 0.74,
                0.52 + Math.cos(phi) * 0.52,
                Math.sin(theta) * Math.sin(phi) * 0.74,
              ),
            );
          }
        }
        if (type === 'fibra') {
          item.blades = [];
          for (let b = 0; b < PORTIONS.fibra!; b++) {
            const angle = (b / PORTIONS.fibra!) * Math.PI * 2 + rng() * 0.7;
            const tilt = 0.16 + rng() * 0.22;
            item.blades.push({
              x: Math.cos(angle) * 0.15,
              z: Math.sin(angle) * 0.15,
              tiltX: Math.sin(angle) * tilt,
              tiltZ: -Math.cos(angle) * tilt,
              h: 0.85 + rng() * 0.4,
            });
          }
        }
        if (type === 'fruta_dourada' || type === 'flor') {
          // Porções em esfera (frutas douradas / flores do canteiro).
          item.berries = [];
          const n = PORTIONS[type]!;
          const spread = type === 'flor' ? 0.48 : 0.58;
          const baseY = type === 'flor' ? 0.34 : 0.66;
          const lift = type === 'flor' ? 0.16 : 0.5;
          for (let b = 0; b < n; b++) {
            const theta = rng() * Math.PI * 2;
            const phi = rng() * Math.PI * 0.62;
            item.berries.push(
              new THREE.Vector3(
                Math.cos(theta) * Math.sin(phi) * spread,
                baseY + Math.cos(phi) * lift,
                Math.sin(theta) * Math.sin(phi) * spread,
              ),
            );
          }
        }
        if (type === 'erva' || type === 'bambu') {
          // Porções em lâmina/colmo (folha de erva / colmo de bambu).
          item.blades = [];
          const n = PORTIONS[type]!;
          for (let b = 0; b < n; b++) {
            const angle = (b / n) * Math.PI * 2 + rng() * 0.7;
            const tilt = type === 'bambu' ? 0.05 + rng() * 0.1 : 0.3 + rng() * 0.3;
            const ring = type === 'bambu' ? 0.28 : 0.16;
            item.blades.push({
              x: Math.cos(angle) * ring,
              z: Math.sin(angle) * ring,
              tiltX: Math.sin(angle) * tilt,
              tiltZ: -Math.cos(angle) * tilt,
              h: type === 'bambu' ? 0.85 + rng() * 0.35 : 0.55 + rng() * 0.35,
            });
          }
        }
        if (type === 'concha') {
          // Conjunto variado por ponto (1, 2, 3, 4+), cada concha
          // com tamanho/cor próprios. RNG próprio do ponto: não
          // desloca o sorteio dos outros recursos nem do save.
          item.shells = shellCluster(
            makeRng(CONFIG.seed ^ 0x5e11 ^ (placed * 7919)),
          );
        }
        if (isSource(type)) {
          const n = PORTIONS[type]!;
          item.portionPresent = new Array<boolean>(n).fill(true);
          item.portionRespawnAt = new Array<number>(n).fill(0);
        }
        this.items.push(item);
        placedGrid.insert(item);
        placed++;
      }
      yield;
    }
  }

  /** Alcance de desenho do recurso (m) — corte por blocos, v16. */
  private drawDistance(type: ResourceType): number {
    if (type === 'bambu') return 105;
    if (type === 'fruta' || type === 'fruta_dourada') return 105;
    if (type === 'concha') return 68;
    return 92;
  }

  private *buildMeshesSteps(): Generator<void, void> {
    for (const type of TYPES) {
      yield;
      const items = this.items.filter((i) => i.type === type);
      if (type === 'concha') {
        // Uma instância por concha: conjunto variado por ponto,
        // cada uma com tamanho e cor próprios.
        const positions = items.flatMap((i) =>
          Array.from({ length: i.shells?.length ?? 1 }, () => i));
        const mesh = new ChunkedInstances(
          buildGeometry(type), buildMaterial(type), positions,
          { name: 'recurso-concha', receiveShadow: true, maxDistance: this.drawDistance(type) },
        );
        let cursor = 0;
        for (const item of items) {
          item.shellStart = cursor;
          for (const shell of item.shells ?? []) {
            const color = new THREE.Color(SHELL_PALETTE[shell.color])
              .offsetHSL(0, (shell.tint - 0.5) * 0.06, (shell.tint - 0.5) * 0.07);
            mesh.setColorAt(cursor, color);
            cursor++;
          }
        }
        this.meshes.set(type, mesh);
        this.group.add(mesh.group);
        continue;
      }
      const mesh = new ChunkedInstances(buildGeometry(type), buildMaterial(type), items, {
        name: `recurso-${type}`,
        castShadow: type === 'fruta' || type === 'fruta_dourada' || type === 'bambu',
        receiveShadow: true,
        maxDistance: this.drawDistance(type),
      });
      items.forEach((item, i) => mesh.setColorAt(i, instanceColor(type, item.tint)));
      this.meshes.set(type, mesh);
      this.group.add(mesh.group);
    }
    // Porções coletáveis de cada fonte (uma instância por porção;
    // a base permanente é a geometria principal do tipo).
    const portionGeo = (type: ResourceType): THREE.BufferGeometry => {
      switch (type) {
        case 'fruta':
          return new THREE.IcosahedronGeometry(0.11, 0);
        case 'fruta_dourada': {
          const g = new THREE.IcosahedronGeometry(0.13, 0);
          g.scale(1, 1.15, 1);
          return g;
        }
        case 'flor': {
          const g = new THREE.IcosahedronGeometry(0.1, 0);
          g.scale(1, 0.72, 1);
          return g;
        }
        case 'erva': {
          const g = new THREE.ConeGeometry(0.13, 0.85, 4);
          g.scale(1, 1, 0.45);
          g.translate(0, 0.42, 0);
          return g;
        }
        case 'bambu': {
          // Colmo alto com nós (anéis) — lê como bambu, não galho.
          const parts: THREE.BufferGeometry[] = [
            place(new THREE.CylinderGeometry(0.042, 0.055, 2.3, 6), 0, 1.15, 0),
          ];
          for (const y of [0.55, 1.15, 1.75]) {
            parts.push(place(new THREE.TorusGeometry(0.052, 0.014, 4, 8), 0, y, 0, [Math.PI / 2, 0, 0]));
          }
          parts.push(place(new THREE.ConeGeometry(0.15, 0.6, 4), 0.14, 2.15, 0, [0, 0, -0.8], [1, 1, 0.4]));
          parts.push(place(new THREE.ConeGeometry(0.13, 0.5, 4), -0.12, 1.9, 0.05, [0.5, 0, 0.8], [1, 1, 0.4]));
          return mergeGeometries(parts);
        }
        default: {
          const g = new THREE.ConeGeometry(0.08, 1.3, 4);
          g.translate(0, 0.65, 0); // origem na base da lâmina
          return g;
        }
      }
    };
    const portionMaterial = (type: ResourceType): THREE.MeshStandardMaterial => {
      if (type === 'fruta') {
        return new THREE.MeshStandardMaterial({
          color: 0xd63a2e, flatShading: true, roughness: 0.6,
          emissive: 0x7a1408, emissiveIntensity: 0.55,
        });
      }
      if (type === 'fruta_dourada') {
        return new THREE.MeshStandardMaterial({
          color: 0xe8930c, flatShading: true, roughness: 0.55,
          emissive: 0x6a3403, emissiveIntensity: 0.5,
        });
      }
      return new THREE.MeshStandardMaterial({ color: 0xffffff, flatShading: true, roughness: 1 });
    };
    const FLOWER_HUES = [0.92, 0.78, 0.13, 0.05, 0.55];
    for (const type of TYPES) {
      if (!isSource(type)) continue;
      const sources = this.items.filter((i) => i.type === type);
      const n = PORTIONS[type]!;
      const mesh = new ChunkedInstances(
        portionGeo(type), portionMaterial(type),
        sources.flatMap((item) => Array.from({ length: n }, () => item)),
        { name: `porcoes-${type}`, maxDistance: this.drawDistance(type) },
      );
      if (type === 'fibra' || type === 'erva' || type === 'bambu' || type === 'flor') {
        sources.forEach((item) => {
          for (let b = 0; b < n; b++) {
            const color = type === 'flor'
              ? tmpColor.setHSL(FLOWER_HUES[(item.index + b) % FLOWER_HUES.length], 0.72, 0.62).clone()
              : instanceColor(type, item.tint);
            mesh.setColorAt(item.index * n + b, color);
          }
        });
      }
      this.portionMeshes.set(type, mesh);
      this.group.add(mesh.group);
    }
  }

  /**
   * Escreve a matriz da instância (escala 0 = coletado/escondido).
   * Fonte (arbusto/tufo) nunca some: só as porções ausentes escondem.
   */
  private refreshInstance(item: ResourceItem, highlight = false, sway = 0): void {
    const mesh = this.meshes.get(item.type);
    if (!mesh) return;
    if (item.type === 'concha' && item.shells && item.shellStart !== undefined) {
      // Cada concha do conjunto na sua posição, assentada na
      // orientação do solo daquele ponto da areia; coletar o
      // ponto esconde o conjunto inteiro, como antes.
      const cosR = Math.cos(item.rotation);
      const sinR = Math.sin(item.rotation);
      const spread = 1 + (item.shellSpread ?? 0) * 0.85;
      item.shells.forEach((shell, i) => {
        const wx = item.x + (shell.dx * cosR + shell.dz * sinR) * spread;
        const wz = item.z + (-shell.dx * sinR + shell.dz * cosR) * spread;
        // Caindo, o conjunto desce junto; pousado, cada concha
        // assenta no chão escavado do seu ponto, espalhada.
        const wy = item.body.airborne
          ? item.y - 0.01 - (item.shellSpread ?? 0) * 0.04 * i
          : this.wildlife
            ? this.groundHeightAt(wx, wz) - 0.01
            : terrainHeight(wx, wz) - 0.01;
        dummy.position.set(wx, wy, wz);
        dummy.quaternion.copy(
          groundAlignQuaternion(wx, wz, 0.95, item.rotation + shell.rotation),
        ).multiply(new THREE.Quaternion().setFromEuler(
          new THREE.Euler(shell.tilt, 0, (shell.tint - 0.5) * 0.12),
        ));
        const s = item.available
          ? item.scale * shell.radius * (highlight ? 1.13 : 1)
          : 0.0001;
        dummy.scale.setScalar(s);
        dummy.updateMatrix();
        mesh.setMatrixAt(item.shellStart! + i, dummy.matrix);
      });
      return;
    }
    const visible = isSource(item.type) || item.available;
    const s = visible ? item.scale * (highlight ? 1.13 : 1) : 0.0001;
    // Arbusto/fonte assentado na encosta: eixo Y na normal do solo
    // (pedido do Thiago), bambu um pouco mais em pé que o arbusto.
    // Concha coletável também respeita a orientação do solo, sem
    // flutuar nem enterrar um lado; galho/pedra soltos ficam como
    // estavam.
    const alignAmount = item.type === 'concha' ? 0.95
      : item.type === 'bambu' ? 0.55
      : isSource(item.type) ? 0.85 : 0;
    const baseQ = groundAlignQuaternion(item.x, item.z, alignAmount, item.rotation);
    const swayQ = new THREE.Quaternion().setFromEuler(
      new THREE.Euler(sway * 0.6, 0, sway),
    );
    const fallQ = new THREE.Quaternion().setFromEuler(
      new THREE.Euler(item.body.tiltX, 0, item.body.tiltZ),
    );
    const itemQ = baseQ.clone().multiply(fallQ).multiply(swayQ);
    dummy.position.set(item.x + sway * 0.35, item.y - (item.type === 'concha' ? 0.01 : 0.03), item.z);
    dummy.quaternion.copy(itemQ);
    dummy.scale.setScalar(s);
    dummy.updateMatrix();
    mesh.setMatrixAt(item.index, dummy.matrix);

    const portionMesh = this.portionMeshes.get(item.type);
    if (!portionMesh || !item.portionPresent) return;
    const n = PORTIONS[item.type]!;
    const grow = highlight ? 1.13 : 1;
    const origin = new THREE.Vector3(item.x + sway * 0.35, item.y - 0.03, item.z);
    for (let b = 0; b < n; b++) {
      const present = item.portionPresent[b];
      if ((item.type === 'fruta' || item.type === 'fruta_dourada' || item.type === 'flor') && item.berries) {
        const offset = item.berries[b].clone().multiplyScalar(item.scale).applyQuaternion(itemQ);
        dummy.position.copy(origin).add(offset);
        dummy.quaternion.copy(itemQ).multiply(
          new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), b),
        );
        dummy.scale.setScalar(present ? item.scale * grow : 0.0001);
      } else if ((item.type === 'fibra' || item.type === 'erva' || item.type === 'bambu') && item.blades) {
        const blade = item.blades[b];
        const offset = new THREE.Vector3(blade.x, 0, blade.z)
          .multiplyScalar(item.scale).applyQuaternion(itemQ);
        dummy.position.set(item.x, item.y - 0.03, item.z).add(offset);
        dummy.quaternion.copy(itemQ).multiply(
          new THREE.Quaternion().setFromEuler(
            new THREE.Euler(blade.tiltX + sway * 0.8, 0, blade.tiltZ + sway),
          ),
        );
        const bs = present ? item.scale * grow : 0.0001;
        dummy.scale.set(bs, bs * blade.h, bs);
      } else {
        continue;
      }
      dummy.updateMatrix();
      portionMesh.setMatrixAt(item.index * n + b, dummy.matrix);
    }
  }

  /** Recalcula `available` de uma fonte a partir das porções. */
  private syncSource(item: ResourceItem): void {
    item.available = item.portionPresent?.some(Boolean) ?? false;
  }

  // --- Persistência -------------------------------------------------------

  private loadSave(): void {
    try {
      // Save da Camada 3; se não houver, migra o da Camada 2 sem
      // apagar o inventário do jogador.
      // v14: save dividido — jogador (viaja) + ilha ativa (fica).
      // Save antigo inteiro migra como jogador + ilha de origem.
      const sharedRaw = window.localStorage.getItem(SHARED_SAVE_KEY);
      const islandRaw = window.localStorage.getItem(ISLAND_SAVE_KEYS[this.islandId]);
      let merged: Record<string, unknown> | null = null;
      if (sharedRaw || islandRaw) {
        merged = mergeSave(
          sharedRaw ? JSON.parse(sharedRaw) as Record<string, unknown> : null,
          islandRaw ? JSON.parse(islandRaw) as Record<string, unknown> : null,
        );
      } else {
        const raw = window.localStorage.getItem(SAVE_KEY)
          ?? window.localStorage.getItem(OLD_SAVE_KEY);
        if (raw) {
          const legacy = JSON.parse(raw) as Record<string, unknown>;
          if (this.islandId === 'origem') {
            merged = legacy;
          } else {
            // Ativa é a vila mas só há save antigo: jogador viaja,
            // vila nasce nova; origem antiga fica no legado.
            merged = partitionSave(legacy).shared;
          }
        }
      }
      if (!merged) {
        // Criativo novo já nasce liberado, sem save anterior.
        this.ensureVillageShips();
        this.ensureCreativeUnlocks();
        return;
      }
      const data = merged as Partial<SaveData>;
      // Layout do mundo mudou (regiões de densidade): estado de
      // esgotamento por índice/id não corresponde mais às posições
      // novas — descarta só isso, preservando o resto do save.
      const sameLayout = data.layoutVersion === WORLD_LAYOUT_VERSION;
      // Ilha de 95 m (Camada 5 · v6): layout 8 acompanha
      // ×19/24, layout 7 ×19/32, dobro ×1/2, triplicada
      // ×1/3 e original ×1 (mesmo raio, lugar novo).
      // Construções, terra mexida,
      // carcaças, troncos e pátio vão ao mesmo lugar relativo,
      // reassentados na altura nova; inventário, ferramentas,
      // livro, páginas e componentes preservados. Estado por
      // índice (fonte/árvore/pedra/soterrado) e objetos
      // deslocados resetam: índices são do layout novo.
      const positionScale = sameLayout ? 1
        : data.layoutVersion === 8 ? 19 / 24
        : data.layoutVersion === 7 ? 19 / 32
        : data.layoutVersion === 6 ? 0.5
        : data.layoutVersion === 5 ? 1 / 3 : 1;
      if (data.inventory) {
        for (const id of ITEM_IDS) {
          const v = data.inventory[id];
          if (typeof v === 'number' && Number.isFinite(v) && v >= 0) {
            this.inventory[id] = Math.floor(v);
          }
        }
      }
      for (const item of this.items) {
        if (!sameLayout) break;
        if (isSource(item.type)) {
          const saved = data.sources?.[item.id];
          if (saved && typeof saved.mask === 'number' && Array.isArray(saved.at)) {
            for (let b = 0; b < PORTIONS[item.type]!; b++) {
              item.portionPresent![b] = (saved.mask & (1 << b)) !== 0;
              const at = saved.at[b];
              item.portionRespawnAt![b] =
                !item.portionPresent![b] && typeof at === 'number' && at > 0 ? at : 0;
            }
          } else {
            const at = data.collected?.[item.id];
            if (typeof at === 'number' && at > 0) {
              for (let b = 0; b < PORTIONS[item.type]!; b++) {
                item.portionPresent![b] = false;
                item.portionRespawnAt![b] = at + b * 30_000;
              }
            }
          }
          this.syncSource(item);
        } else {
          const at = data.collected?.[item.id];
          if (typeof at === 'number' && at > 0) {
            item.available = false;
            item.respawnAt = at;
          }
        }
        const displaced = data.displaced?.[item.id];
        if (displaced && Number.isFinite(displaced.x)
          && Number.isFinite(displaced.y) && Number.isFinite(displaced.z)) {
          item.x = displaced.x;
          item.y = displaced.y;
          item.z = displaced.z;
          item.body = looseBodyAt(displaced.x, displaced.y, displaced.z);
          item.body.tiltX = displaced.tiltX ?? 0;
          item.body.tiltZ = displaced.tiltZ ?? 0;
          if (item.type === 'concha' && displaced.y < item.originY - 0.08) {
            item.shellSpread = 1;
          }
        }
      }
      // --- Camada 3 ---
      if (Array.isArray(data.crafted)) {
        // Migração: desgaste único antigo vira condição por parte,
        // sem apagar inventário nem itens do jogador.
        this.crafted = data.crafted
          .filter((c) => c && typeof c.id === 'string' && Array.isArray(c.parts))
          .map((c) => migrateCrafted(c))
          .filter((c) => c.parts.length > 0);
        this.craftSeq = this.crafted.length;
      }
      for (const tool of this.crafted) {
        if ((tool.kind === 'tocha' || tool.kind === 'lampiao')
          && typeof tool.fuel !== 'number') {
          tool.fuel = portableFuelSeconds(tool.kind, tool.parts);
          tool.lit = false;
        }
      }
      this.looseParts = migrateLoose(data.looseParts);
      if (Array.isArray(data.discoveries)) {
        this.discoveries = new Set(data.discoveries.filter((d) => typeof d === 'string'));
      }
      this.equippedId =
        typeof data.equippedId === 'string' && this.crafted.some((c) => c.id === data.equippedId)
          ? data.equippedId
          : data.equippedId === undefined
            ? (this.crafted[0]?.id ?? null)
            : null;
      this.shellEquipped = data.shellEquipped === true
        && (this.inventory.concha > 0 || this.inventory.concha_agua > 0);
      if (this.shellEquipped) this.equippedId = null;
      // Barra de segurar (v7): save novo lê os espaços; save
      // antigo semeia com as ferramentas/concha que já existiam
      // e seleciona o que estava na mão — nada some ao atualizar.
      if (Array.isArray(data.hotbar)) {
        this.hotbar = normalizeHotbar(
          data.hotbar,
          new Set(this.crafted.map((tool) => tool.id)),
          new Set(ITEM_IDS),
        );
        this.hotbarIndex = typeof data.hotbarIndex === 'number'
          ? Math.max(-1, Math.min(HOTBAR_SLOTS - 1, Math.floor(data.hotbarIndex)))
          : -1;
      } else {
        const seeded = seedHotbar(
          this.crafted.map((tool) => tool.id),
          this.inventory.concha > 0 || this.inventory.concha_agua > 0,
          this.equippedId,
          this.shellEquipped,
        );
        this.hotbar = seeded.slots;
        this.hotbarIndex = seeded.index;
      }
      this.syncHandFromHotbar();
      this.exploration.state.bookTaken = data.bookTaken === true;
      this.bookPage = typeof data.bookPage === 'number' && Number.isFinite(data.bookPage)
        ? Math.max(0, Math.floor(data.bookPage))
        : 0;
      if (Array.isArray(data.pagesTaken)) {
        this.exploration.state.pagesTaken = data.pagesTaken.filter(
          (spot): spot is BookSpot => spot === 'naufragio' || spot === 'cabana' || spot === 'caverna',
        );
      }
      if (sameLayout && data.cabinCollapse && typeof data.cabinCollapse === 'object') {
        this.exploration.state.cabinCollapse = data.cabinCollapse;
        this.exploration.setCabinPose(
          data.cabinCollapse.drop ?? 0,
          data.cabinCollapse.tiltX ?? 0,
          data.cabinCollapse.tiltZ ?? 0,
          true,
        );
      }
      if (data.cabinComponents) {
        // Save sem cabana (anterior a este refinamento) = cabana
        // inteira; com cabana, o já extraído não volta.
        this.exploration.setCabinComponents(data.cabinComponents);
      }
      if (data.wreckComponents) {
        this.exploration.setWreckComponents(data.wreckComponents);
      } else if (data.wreck) {
        // Save antigo das pilhas: o já colhido desconta dos componentes.
        this.exploration.state.wreckComponents = migrateLegacyWreck(data.wreck);
        this.exploration.refresh();
      }
      // Adaga de concha antiga virou faca curta na migração.
      if (this.crafted.some((c) => c.kind === 'faca')) this.discoveries.add('faca');
      if (Array.isArray(data.placed)) {
        this.placed = data.placed
          .filter((pl) => pl && PLACED_KINDS.includes(pl.kind)
            && Number.isFinite(pl.x) && Number.isFinite(pl.z))
          .map((pl, index) => {
            // Layout novo: colocável é preservado, mas reassentado
            // na altura nova; se o ponto antigo caiu na água ou em
            // encosta inadequada, reloca para o ponto válido mais
            // próximo em espiral determinística.
            let x = pl.x * positionScale;
            let z = pl.z * positionScale;
            if (!sameLayout) {
              const valid = (vx: number, vz: number): boolean => {
                const coast = coastMetrics(vx, vz);
                return coast.inland > 1 && terrainHeight(vx, vz) > 0.25
                  && terrainSlope(vx, vz) < 0.45;
              };
              if (!isBoatKind(pl.kind) && pl.kind !== 'lampiao' && !valid(x, z)) {
                let found = false;
                for (let ring = 2; ring <= 20 && !found; ring += 2) {
                  for (let step = 0; step < 16; step++) {
                    const angle = (step / 16) * Math.PI * 2 + index * 0.7;
                    const vx = x + Math.cos(angle) * ring;
                    const vz = z + Math.sin(angle) * ring;
                    if (valid(vx, vz)) {
                      x = vx;
                      z = vz;
                      found = true;
                      break;
                    }
                  }
                }
                if (!found) {
                  x = CONFIG.player.spawn.x + 3 + index * 2;
                  z = CONFIG.player.spawn.z - 4;
                }
              }
            }
            const placed: PlacedStructure = {
              kind: pl.kind,
              shipIndex: pl.kind === 'navio'
                && (pl.shipIndex !== undefined && pl.shipIndex >= 0 && pl.shipIndex < VILLAGE_SHIPS.length)
                ? pl.shipIndex : undefined,
              x,
              y: sameLayout && Number.isFinite(pl.y) ? pl.y : terrainHeight(x, z),
              z,
              rot: Number.isFinite(pl.rot) ? pl.rot : 0,
              integrity: typeof pl.integrity === 'number' && Number.isFinite(pl.integrity)
                ? pl.integrity
                : pl.kind === 'abrigo_reforcado' ? 2 : 1,
              collapsed: sameLayout && pl.collapsed === true,
              collapseDirX: pl.collapseDirX,
              collapseDirZ: pl.collapseDirZ,
              drop: sameLayout && Number.isFinite(pl.drop) ? pl.drop : 0,
              tiltX: sameLayout && Number.isFinite(pl.tiltX) ? pl.tiltX : 0,
              tiltZ: sameLayout && Number.isFinite(pl.tiltZ) ? pl.tiltZ : 0,
              burnedParts: Array.isArray(pl.burnedParts)
                ? pl.burnedParts.filter(
                  (part): part is string => typeof part === 'string',
                ) : undefined,
            };
            if (pl.kind === 'lampiao' && pl.lamp?.tool) {
              placed.lamp = {
                tool: migrateCrafted(pl.lamp.tool),
                hung: pl.lamp.hung === true,
              };
              if (typeof placed.lamp.tool.fuel !== 'number') {
                placed.lamp.tool.fuel = portableFuelSeconds('lampiao', placed.lamp.tool.parts);
              }
            }
            if (isBoatKind(pl.kind)) {
              placed.boat = {
                speed: 0,
                grounded: pl.boat?.grounded === true,
                cargoLogId: typeof pl.boat?.cargoLogId === 'string'
                  ? pl.boat.cargoLogId : null,
                fuel: pl.kind === 'barco_motor'
                  ? (typeof pl.boat?.fuel === 'number'
                    && Number.isFinite(pl.boat.fuel)
                    ? Math.max(0, pl.boat.fuel) : MOTOR_INITIAL_FUEL)
                  : undefined,
                // Camada 7: save antigo nasce tanque vazio.
                refined: pl.kind === 'barco_motor'
                  ? normalizeRefined(pl.boat?.refined) : undefined,
                throttle: isMotorKind(pl.kind)
                  ? normalizeMotorThrottle(pl.boat?.throttle) : undefined,
                rudder: isMotorKind(pl.kind)
                  ? normalizeMotorRudder(pl.boat?.rudder) : undefined,
                sinking: normalizeBoatSinking(pl.boat?.sinking, pl.kind),
                anchor: normalizeBoatAnchor(pl.boat?.anchor),
                sail: pl.kind === 'navio'
                  ? normalizeShipSail(pl.boat?.sail) : undefined,
              };
              // Naufrágio/alagamento volta onde pousou (v12); barco
              // são não nasce soterrado por save antigo.
              if (!placed.boat.sinking?.wrecked
                && (placed.boat.sinking?.flood ?? 0) <= 0) {
                placed.y = Math.max(placed.y, -0.12);
              }
            }
            if (pl.kind === 'mesa') {
              const wb = (pl as PlacedStructure).workbench;
              placed.workbench = {
                mode: wb?.mode === 'alvo' ? 'alvo' : 'inventar',
                target: typeof wb?.target === 'string' ? wb.target : null,
                stored: this.normalizeStoredUnits(wb?.stored),
              };
            }
            if (pl.kind === 'prensa_papel') {
              placed.press = normalizePaperPress(
                (pl as PlacedStructure).press,
              );
            }
            if (pl.kind === 'destilador') {
              placed.distiller = normalizeDistiller(
                (pl as PlacedStructure).distiller,
              );
            }
            if (isCampfireKind(pl.kind)) {
              // Save antigo (acesa com prazo / apagada) migra para
              // combustível equivalente ou cinzas; save novo já
              // traz o estado e a queima offline é contabilizada.
              let fire = normalizeCampfire(pl.kind, pl.fire, {
                until: typeof pl.until === 'number' && Number.isFinite(pl.until) ? pl.until : undefined,
                expired: pl.expired === true,
              });
              let litSeconds = 0;
              if (fire.state === 'acesa' && fire.lastBurnAt !== undefined) {
                const elapsed = Math.max(0, (Date.now() - fire.lastBurnAt) / 1000);
                litSeconds = Math.min(elapsed, totalFuelSeconds(fire));
                fire = advanceCampfire(fire, elapsed).fire;
                if (fire.state === 'acesa') fire.lastBurnAt = Date.now();
              }
              placed.fire = fire;
              // Tripé montado sobre a fogueira + carne pendurada:
              // o assado avança pelo tempo em que o fogo ficou
              // aceso fora do jogo (vira sozinho, pode queimar).
              const rawTripe = (pl as PlacedStructure).tripe;
              if (rawTripe && typeof rawTripe === 'object') {
                let meat = normalizeRoast(rawTripe.meat, 'tripe');
                if (meat && litSeconds > 0) {
                  meat = advanceRoast(meat, litSeconds, 1).state;
                }
                placed.tripe = { meat };
              }
            }
            return placed;
          });
      }
      if (sameLayout && data.rocks) {
        for (const [key, value] of Object.entries(data.rocks)) {
          const index = Number(key);
          const rock = this.vegetation.rockSpots[index];
          if (Number.isInteger(index) && rock && value && typeof value === 'object') {
            this.rockState.set(index, {
              remaining: Math.max(0, Math.min(rockYield(rock.scale), Math.floor(value.remaining ?? 0))),
              respawnAt: Math.max(0, value.respawnAt ?? 0),
            });
          }
        }
      }
      if (typeof data.gameHours === 'number'
        && Number.isFinite(data.gameHours) && data.gameHours >= 0) {
        this.gameHours = data.gameHours;
      }
      // Camada 6: save antigo nasce alimentado/hidratado; save novo
      // volta exatamente como estava (inclusive mal-estar).
      this.survival = normalizeSurvival(data.survival);
      // Camada 7: navios cheios no save antigo; reposição pelo
      // tempo real passado, inclusive longe da vila.
      this.shipTanks = advanceShipTanks(
        normalizeShipTanks(data.layer7, Date.now()), Date.now(),
      );
      this.refreshShipVisuals();
      // Moradores (v10): save antigo nasce na rotina inicial.
      this.npcs?.loadData(data.npcs);
      // Conhecidos pelo nome (v12): save antigo não conhece
      // ninguém — nenhum rótulo aparece até perguntar.
      this.knownNpcs = new Set(normalizeKnownNpcIds(data.knownNpcs));
      this.npcs?.setKnown([...this.knownNpcs]);
      if (!data.survival) {
        // Conchas com água de save antigo contam como água doce.
        this.survival.freshShellWater = this.inventory.concha_agua;
      }
      this.survival.freshShellWater = Math.min(
        this.survival.freshShellWater, this.inventory.concha_agua,
      );
      // Camada 6 · v9: incêndio/umidade salvos da ilha; save antigo
      // sem o campo nasce tudo seco e inteiro.
      this.savedFire = normalizeSavedFire(data.fire);
      if (data.graphics) {
        // Padrão antigo de névoa vira a névoa discreta de tempo
        // limpo; ajuste personalizado do jogador fica como está.
        if (!sameLayout) {
          if (data.graphics.fogNear === 90 || data.graphics.fogNear === 120) {
            data.graphics.fogNear = 160;
          }
          if (data.graphics.fogFar === 340 || data.graphics.fogFar === 520) {
            data.graphics.fogFar = 460;
          }
          if (data.graphics.animalDrawDistance === 125) {
            data.graphics.animalDrawDistance = 160;
          }
        }
        this.graphicsSettings = normalizeGraphicsSettings(
          data.graphics,
          Math.min(window.innerWidth, window.innerHeight) < 700,
        );
      }
      this.wildlife.gameHours = this.gameHours;
      this.wildlife.loadSave(data.layer4, !sameLayout, positionScale);
      if (sameLayout && data.trees) {
        for (const [key, value] of Object.entries(data.trees)) {
          const index = Number(key);
          if (Number.isInteger(index) && value && typeof value === 'object') {
            const v = value as {
              hits?: number; felledUntil?: number;
              green?: number; greenUntil?: number;
              resinTaken?: number; resinUntil?: number;
            };
            const resin = normalizeResinTree({
              taken: v.resinTaken, until: v.resinUntil,
            });
            this.treeState.set(index, {
              hits: Math.max(0, Math.floor(v.hits ?? 0)),
              felledUntil: Math.max(0, v.felledUntil ?? 0),
              green: Math.max(0, Math.floor(v.green ?? 0)),
              greenUntil: Math.max(0, v.greenUntil ?? 0),
              resinTaken: resin.taken,
              resinUntil: resin.until,
            });
          }
        }
      }
      // Carne espetada guardada no espeto (save antigo: nenhuma).
      const layer5 = normalizeLayer5(data.layer5);
      if (layer5) {
        // Troncos e pátio acompanham a escala da ilha e
        // reassentam na altura nova (empilhado segue a pilha).
        if (positionScale !== 1) {
          for (const log of layer5.logs) {
            log.x *= positionScale;
            log.z *= positionScale;
            if (log.state !== 'empilhado') {
              log.y = this.groundHeightAt(log.x, log.z);
            }
          }
          if (layer5.yard) {
            layer5.yard.x *= positionScale;
            layer5.yard.z *= positionScale;
            layer5.yard.y = terrainHeight(layer5.yard.x, layer5.yard.z);
          }
        }
        this.logs = layer5.logs;
        this.yard = layer5.yard;
        this.heldLogId = layer5.heldId;
        this.logNextId = layer5.nextId;
        this.logsSeeded = layer5.seeded === true;
        if (this.heldLogId) {
          this.equippedId = null;
          this.shellEquipped = false;
        }
      }
      if (data.skewerMeat && typeof data.skewerMeat === 'object'
        && this.crafted.some((c) => c.id === data.skewerMeat!.toolId
          && c.kind === 'espeto')) {
        const roast = normalizeRoast(data.skewerMeat.roast, 'espeto');
        if (roast) this.skewerMeat = { toolId: data.skewerMeat.toolId, roast };
      }
      // v13: caderno, projetos desenhados e modo de construção.
      this.notebook = normalizeNotebook(data.notebook);
      if (this.notebook) this.inventory.caderno = Math.max(1, this.inventory.caderno);
      if (Array.isArray(data.projects)) {
        this.projects = data.projects
          .filter((project) => project && typeof project.key === 'string'
            && projectByKey(project.key)
            && (CREATIVE_MODE || !projectByKey(project.key)!.locked))
          .map((project) => ({
            key: project.key,
            stored: this.normalizeStoredUnits(project.stored),
          }));
      }
      if (data.completedSelections && typeof data.completedSelections === 'object') {
        for (const [key, selection] of Object.entries(data.completedSelections)) {
          if (!selection || typeof selection !== 'object') continue;
          const clean: ConstructionSelection = {};
          for (const id of ITEM_IDS) {
            const value = selection[id];
            if (typeof value === 'number' && Number.isFinite(value) && value > 0) {
              clean[id] = Math.min(MAX_QTY_PER_TYPE, Math.floor(value));
            }
          }
          if (Object.keys(clean).length > 0) this.completedSelections[key] = clean;
        }
      }
      this.craftMode = data.craftMode === 'alvo' ? 'alvo' : 'inventar';
      this.craftTarget = typeof data.craftTarget === 'string'
        ? data.craftTarget : null;
      // Chegada de travessia (v14/v15): embarcado, barco, carga e
      // tronco segurado nascem na ilha de destino com o jogador já
      // a bordo; a nado, só o jogador (e o tronco segurado) chega,
      // nadando rumo à costa.
      if (data.voyage && data.voyage.destination === this.islandId
        && ((data.voyage.boat && isBoatKind(data.voyage.boat.kind))
          || data.voyage.swimming === true)) {
        const voyage = data.voyage;
        if (voyage.boat && isBoatKind(voyage.boat.kind)) {
          const boat: PlacedStructure = {
            ...voyage.boat,
            x: voyage.x,
            y: -0.04,
            z: voyage.z,
            rot: voyage.rot,
            boat: {
              speed: Math.min(2.2, Math.abs(voyage.boat.boat?.speed ?? 0)),
              grounded: false,
              cargoLogId: voyage.cargoLog?.id ?? null,
              fuel: voyage.boat.boat?.fuel,
              refined: voyage.boat.kind === 'barco_motor'
                ? normalizeRefined(voyage.boat.boat?.refined) : undefined,
              throttle: isMotorKind(voyage.boat.kind)
                ? normalizeMotorThrottle(voyage.boat.boat?.throttle)
                : undefined,
              rudder: isMotorKind(voyage.boat.kind)
                ? normalizeMotorRudder(voyage.boat.boat?.rudder)
                : undefined,
              sinking: normalizeBoatSinking(
                voyage.boat.boat?.sinking, voyage.boat.kind,
              ),
              sail: voyage.boat.kind === 'navio'
                ? normalizeShipSail(voyage.boat.boat?.sail) : undefined,
            },
          };
          if (boat.kind === 'navio') {
            const migrated = migrateShipIndex(boat.shipIndex);
            if (migrated !== null) boat.shipIndex = migrated;
          }
          const voyageShipIndex = voyage.shipTank
            ? migrateShipIndex(voyage.shipTank.index) : null;
          if (voyage.shipTank && voyageShipIndex !== null) {
            this.shipTanks.ships[voyageShipIndex] = {
              ...voyage.shipTank.tank, away: false,
            };
            this.shipTanks.alarmUntil = Math.max(
              this.shipTanks.alarmUntil, voyage.shipTank.alarmUntil ?? 0,
            );
          }
          this.placed.push(boat);
          this.boatAboard = boat;
        }
        this.arrival = {
          x: voyage.x, z: voyage.z, rot: voyage.rot, island: this.islandId,
          swimming: voyage.swimming === true && !this.boatAboard,
          helmZ: this.boatAboard && isBoatKind(this.boatAboard.kind)
            ? BOAT_DECK_SPECS[this.boatAboard.kind].helmZ : undefined,
          helmEyeY: this.boatAboard && isBoatKind(this.boatAboard.kind)
            ? BOAT_DECK_SPECS[this.boatAboard.kind].helmEyeY : undefined,
        };
        const addLog = (log: PhysicalLog | null): void => {
          if (!log || typeof log.id !== 'string') return;
          this.logs = this.logs.filter((l) => l.id !== log.id);
          this.logs.push({ ...log });
        };
        addLog(voyage.cargoLog);
        addLog(voyage.heldLog);
        if (voyage.heldLog) this.heldLogId = voyage.heldLog.id;
        this.voyage = null;
        this.discoveries.add(this.islandId === 'vila' ? 'vila' : 'retorno');
      }
      this.ensureVillageShips();
      // Posição gravada (v9): volta onde salvou; travessia
      // legada em curso continua mandando na chegada.
      if (!this.arrival) this.restoreSavedPlayer(data.player);
      // Criativo repõe/libera tudo por cima do save dele.
      this.ensureCreativeUnlocks();
    } catch {
      // localStorage indisponível (arquivo local restrito): joga sem salvar.
      this.ensureVillageShips();
      this.ensureCreativeUnlocks();
    }
  }

  private save(): boolean {
    try {
      const collected: Record<string, number> = {};
      const sources: NonNullable<SaveData['sources']> = {};
      for (const item of this.items) {
        if (isSource(item.type)) {
          let mask = 0;
          item.portionPresent!.forEach((present, b) => {
            if (present) mask |= 1 << b;
          });
          const full = (1 << PORTIONS[item.type]!) - 1;
          if (mask !== full) sources[item.id] = { mask, at: [...item.portionRespawnAt!] };
        } else if (!item.available) {
          collected[item.id] = item.respawnAt;
        }
      }
      const trees: NonNullable<SaveData['trees']> = {};
      for (const [index, state] of this.treeState) {
        if (state.hits > 0 || state.felledUntil > Date.now()
          || state.green > 0 || state.greenUntil > Date.now()
          || state.resinTaken > 0 || state.resinUntil > Date.now()) {
          trees[String(index)] = { ...state };
        }
      }
      const rocks: NonNullable<SaveData['rocks']> = {};
      for (const [index, state] of this.rockState) {
        const rock = this.vegetation.rockSpots[index];
        if (rock && state.remaining < rockYield(rock.scale)) rocks[String(index)] = { ...state };
      }
      const displaced: NonNullable<SaveData['displaced']> = {};
      for (const item of this.items) {
        if (Math.hypot(item.x - item.originX, item.z - item.originZ) > 0.05
          || Math.abs(item.y - item.originY) > 0.05
          || Math.abs(item.body.tiltX) > 0.05
          || Math.abs(item.body.tiltZ) > 0.05) {
          displaced[item.id] = {
            x: item.x, y: item.y, z: item.z,
            tiltX: item.body.tiltX, tiltZ: item.body.tiltZ,
          };
        }
      }
      const data: SaveData = {
        creative: CREATIVE_MODE,
        layoutVersion: WORLD_LAYOUT_VERSION,
        inventory: { ...this.inventory },
        collected,
        sources,
        crafted: this.crafted,
        looseParts: this.looseParts,
        discoveries: [...this.discoveries],
        equippedId: this.equippedId,
        shellEquipped: this.shellEquipped,
        hotbar: this.hotbar.map((entry) => (entry ? { ...entry } : null)),
        hotbarIndex: this.hotbarIndex,
        bookTaken: this.exploration.state.bookTaken,
        pagesTaken: [...this.exploration.state.pagesTaken],
        bookPage: this.bookPage,
        wreckComponents: { ...this.exploration.state.wreckComponents },
        cabinComponents: { ...this.exploration.state.cabinComponents },
        cabinCollapse: this.exploration.state.cabinCollapse ?? null,
        displaced,
        placed: [...this.placed],
        skewerMeat: this.skewerMeat,
        trees,
        rocks,
        layer4: this.wildlife.saveData(),
        gameHours: this.gameHours,
        day: seasonAt(this.gameHours).day,
        season: seasonAt(this.gameHours).season,
        dayInSeason: seasonAt(this.gameHours).dayInSeason,
        graphics: { ...this.graphicsSettings },
        notebook: this.notebook,
        projects: this.projects,
        completedSelections: this.completedSelections,
        craftMode: this.craftMode,
        craftTarget: this.craftTarget,
        voyage: this.voyage,
        survival: { ...this.survival },
        player: this.playerSnapshot(),
        fire: {
          // Cinza de peça que já sumiu continua salva (v10).
          ...this.savedFire,
          ...Object.fromEntries(
            [...this.fireNodes.values()]
              .filter((node) => !node.external
                && (node.burning || node.consumed || node.charred > 0.01
                  || node.wetness > 0.03 || node.remaining < node.fuelSeconds))
              .map((node) => [node.id, saveFireNode(node)]),
          ),
        },
        // Camada 7: tanque dos navios fica na ilha do casco (partição).
        layer7: advanceShipTanks(this.shipTanks, Date.now()),
        npcs: this.npcs?.saveData(),
        knownNpcs: [...this.knownNpcs],
        layer5: {
          seeded: this.logsSeeded,
          logs: this.logs.map((l) => ({ ...l })),
          yard: this.yard ? { ...this.yard } : null,
          heldId: this.heldLogId,
          nextId: this.logNextId,
        },
      };
      const parts = partitionSave(data as unknown as Record<string, unknown>);
      // Dormente pré-montada (v16) só grava a partição da
      // própria ilha; o save do jogador e a chave da ilha
      // ativa são da instância vigente, nunca dela.
      if (this.active) {
        window.localStorage.setItem(
          SHARED_SAVE_KEY, JSON.stringify(parts.shared),
        );
        window.localStorage.setItem(ACTIVE_ISLAND_KEY, this.islandId);
      }
      window.localStorage.setItem(
        ISLAND_SAVE_KEYS[this.islandId], JSON.stringify(parts.island),
      );
      return true;
    } catch {
      // Sem persistência neste contexto; o jogo segue normalmente.
      return false;
    }
  }

  // --- HUD ----------------------------------------------------------------

  private buildHud(): void {
    if (this.inventoryEl) {
      this.inventoryEl.innerHTML = '';
      for (const id of ITEM_IDS) {
        const chip = document.createElement('div');
        chip.className = 'inv-chip';
        chip.title = ITEM_META[id].plural;
        const icon = document.createElement('span');
        icon.innerHTML = iconSvg(id, 22);
        const count = document.createElement('span');
        count.className = 'inv-count';
        count.textContent = String(this.inventory[id]);
        chip.append(icon, count);
        this.inventoryEl.appendChild(chip);
        this.countEls.set(id, count);
        this.chipEls.set(id, chip);
      }
      this.inventoryEl.addEventListener(
        'click', () => this.togglePanel(), { signal: this.abort.signal },
      );
    }
    this.refreshCounts();
    this.refreshPanel();
    this.refreshHotbar();
  }

  /** Total de um item: pilha íntegra + partes gastas soltas. */
  private total(id: ItemId): number {
    return totalAvailable(this.inventory, this.looseParts, id);
  }

  /** Atualiza contadores; extras (madeira/tábua/…) só aparecem com >0. */
  private refreshCounts(bump?: ItemId): void {
    for (const id of ITEM_IDS) {
      const el = this.countEls.get(id);
      if (el) el.textContent = String(this.total(id));
      const chip = this.chipEls.get(id);
      if (chip) {
        const isBase = (BASE_TYPES as string[]).includes(id);
        chip.classList.toggle('zero-extra', !isBase && this.total(id) === 0);
      }
    }
    if (bump) {
      const chip = this.chipEls.get(bump);
      chip?.classList.remove('bump');
      void chip?.offsetWidth;
      chip?.classList.add('bump');
    }
  }

  /** Ganha item empilhável com popup/contador/objetivo/save. */
  private gainItem(id: ItemId, qty: number, silent = false): void {
    if (!silent) {
      sounds.collect(
        id === 'concha' || id === 'concha_agua' ? 'concha'
          : id === 'fibra' || id === 'erva' ? 'fibra'
          : id === 'fruta' || id === 'fruta_dourada' || id === 'flor' ? 'fruta'
          : 'geral',
        this.lastPlayerPos,
      );
    }
    this.inventory[id] += qty;
    this.refreshCounts(id);
    if (!silent) this.showTextPopup(`+${qty} ${ITEM_META[id].label}`, id);
    this.updateObjective();
    this.save();
  }

  // --- Camada 6: fome, sede e fraqueza ---------------------------------
  // O corpo avisa em etapas e nunca morre seco: barriga, sede,
  // fraqueza com velocidade/tremor graduais e, no limite, desmaio
  // acordando num lugar seguro com o mínimo para se recuperar.

  /** Efeitos atuais para o jogador (velocidade e tremor de mira). */
  currentSurvivalEffects(): SurvivalEffects {
    return survivalEffects(this.survival);
  }

  /** Estado legível para bancada/estatística. */
  survivalState(): SurvivalState & { label: string; weakness: number } {
    const effects = survivalEffects(this.survival);
    return {
      ...this.survival,
      label: effects.label,
      weakness: Number(effects.weakness.toFixed(3)),
    };
  }

  private refreshSurvivalHud(force = false): void {
    if (!this.active && !force) return;
    const setBar = (
      rowId: string, fillId: string, value: number,
    ): void => {
      const row = document.getElementById(rowId);
      const fill = document.getElementById(fillId);
      if (!row || !fill) return;
      fill.style.width = `${Math.round(Math.max(0, Math.min(100, value)))}%`;
      row.classList.toggle('low', value < 35 && value >= 16);
      row.classList.toggle('critical', value < 16);
      row.title = `${Math.round(value)}%`;
    };
    setBar('survival-hunger-row', 'survival-hunger-fill', this.survival.hunger);
    setBar('survival-thirst-row', 'survival-thirst-fill', this.survival.thirst);
    const healthRow = document.getElementById('survival-health-row');
    healthRow?.classList.toggle('visible',
      this.survival.health < 92 || this.survival.sickness > 0);
    setBar('survival-health-row', 'survival-health-fill', this.survival.health);
  }

  /** Come um item da mochila; crua/queimada podem dar mal-estar. */
  private eatItem(id: ItemId): void {
    if (!isFoodId(id) || this.total(id) <= 0) return;
    allocateConsumption(this.inventory, this.looseParts, { [id]: 1 });
    this.applyEat(id);
  }

  /** Aplica comer (mochila ou direto do espeto, v5) com som,
   *  aviso e save. Quem chama já tirou a comida de onde estava. */
  private applyEat(id: ItemId): void {
    const result = eatFood(this.survival, id as FoodId);
    this.survival = result.state;
    sounds.eat(
      id === 'fruta' || id === 'fruta_dourada' || id === 'flor' ? 'fruta'
        : id === 'carne_queimada' ? 'queimada'
          : id === 'peixe' || id === 'peixe_assado' ? 'peixe' : 'carne',
    );
    if (result.sickened) {
      sounds.sickness();
      this.showTextPopup(
        id === 'carne_queimada'
          ? 'A carne queimada pesou mal no estômago'
          : 'O estômago revirou — comida crua tem risco',
        id,
      );
    } else {
      this.showTextPopup(
        `Comeu ${ITEM_META[id].label.toLowerCase()} · fome ${Math.round(this.survival.hunger)}%`,
        id,
      );
    }
    this.discoveries.add('comer');
    this.refreshCounts(id);
    this.refreshPanel();
    this.refreshSurvivalHud(true);
    this.updateObjective();
    this.save();
  }

  /** Aplica beber (concha/fonte) com som, aviso e save. */
  private applyDrink(
    kind: 'concha-doce' | 'concha-salgada' | 'fonte',
    icon: string,
  ): void {
    const result = drinkWater(this.survival, kind);
    this.survival = result.state;
    if (result.sickened) {
      sounds.sickness();
      this.showTextPopup('A água salgada revirou o estômago', icon);
    } else if (kind === 'concha-salgada') {
      this.showTextPopup(
        `Água salgada: molha a boca, mas a sede volta · ${Math.round(this.survival.thirst)}%`,
        icon,
      );
    } else {
      this.showTextPopup(
        `Bebeu água · sede ${Math.round(this.survival.thirst)}%`, icon,
      );
    }
    this.discoveries.add('beber');
    this.refreshSurvivalHud(true);
    this.updateObjective();
    this.save();
  }

  /** Poço da praça da vila: beber direto ou encher a concha de água doce. */
  private useWell(): void {
    const well = {
      x: VILLAGE_CENTER.x,
      y: this.groundHeightAt(VILLAGE_CENTER.x, VILLAGE_CENTER.z) + 1,
      z: VILLAGE_CENTER.z,
    };
    if (this.inventory.concha > 0 && this.survival.thirst >= 72) {
      if (!fillShell(this.inventory)) return;
      this.survival.freshShellWater = Math.min(
        this.inventory.concha_agua, this.survival.freshShellWater + 1,
      );
      sounds.sourceWater('encher', well);
      this.shellAnim = { kind: 'encher', t: 0 };
      this.refreshHand();
      this.showTextPopup('Concha cheia de água doce do poço', 'concha_agua');
      this.refreshHotbar();
      this.refreshCounts('concha_agua');
      this.refreshPanel();
      this.refreshPrompt();
      this.save();
      return;
    }
    sounds.sourceWater('beber', well);
    this.shellAnim = { kind: 'beber', t: 0 };
    this.applyDrink('fonte', 'gota');
    this.refreshPrompt();
  }

  /**
   * Avança o corpo pelo tempo/esforço real do quadro. Esforço lê a
   * velocidade de verdade, tronco segurado/arrastado, nado e barco;
   * calor lê a hora (meio-dia puxa mais sede). Eventos viram som e
   * aviso no mesmo quadro em que o limiar é cruzado.
   */
  private updateSurvival(dt: number, playerPos: THREE.Vector3): void {
    if (CREATIVE_MODE) {
      // Sem fome/sede no criativo: corpo sempre inteiro.
      this.survival = {
        hunger: 100, thirst: 100, health: 100, sickness: 0,
        freshShellWater: this.inventory.concha_agua, stomachT: 0,
      };
      this.survivalHudT -= dt;
      if (this.survivalHudT <= 0) {
        this.survivalHudT = 0.35;
        this.refreshSurvivalHud();
      }
      return;
    }
    const held = this.heldLog();
    const inWater = this.groundHeightAt(playerPos.x, playerPos.z) < -0.05;
    const effort = this.boatAboard
      ? 0.22
      : Math.min(1.2,
        this.lastSpeed / 7.2
        + (held ? (held.size === 'grande' ? 0.34 : held.size === 'medio' ? 0.24 : 0.08) : 0)
        + (inWater && this.lastSpeed > 0.4 ? 0.18 : 0));
    const hour = this.hour;
    const heat = hour >= 10 && hour <= 16
      ? 1.22
      : hour >= 8 && hour <= 18 ? 1.08 : 0.92;
    const result = advanceSurvival(this.survival, dt, {
      effort,
      heat,
      cannotCollapse: !!this.boatAboard || inWater,
    });
    this.survival = result.state;
    for (const event of result.events) {
      if (event === 'barriga') {
        sounds.stomach();
        if (this.survival.hunger < 18) {
          this.showTextPopup('A barriga está roncando de fome', 'fruta');
        }
      } else if (event === 'fome-aviso') {
        this.showTextPopup('A fome começou a apertar', 'fruta');
        this.updateObjective();
      } else if (event === 'fome-critica') {
        sounds.stomach();
        this.showTextPopup('Fome crítica — coma alguma coisa', 'carne_assada');
        this.updateObjective();
      } else if (event === 'sede-aviso') {
        this.showTextPopup('A sede começou a apertar', 'gota');
        this.updateObjective();
      } else if (event === 'sede-critica') {
        sounds.weakness(false);
        this.showTextPopup('Sede crítica — beba água doce', 'gota');
        this.updateObjective();
      } else if (event === 'fraqueza') {
        sounds.weakness(false);
        this.showTextPopup('O corpo enfraqueceu — passo curto e mira tremendo', 'alerta');
      } else if (event === 'desmaio') {
        this.collapseFromWeakness(playerPos);
      }
    }
    this.survivalHudT -= dt;
    if (this.survivalHudT <= 0) {
      this.survivalHudT = 0.35;
      this.refreshSurvivalHud();
    }
    this.survivalSaveT -= dt;
    if (this.survivalSaveT <= 0) {
      this.survivalSaveT = 15;
      this.save();
    }
  }

  /**
   * Desmaio sem morte seca: acorda no abrigo mais próximo, na praça
   * da vila ou na praia do spawn, fraco mas com mínimo de fome/sede.
   * Inventário fica; tronco segurado pousa onde caiu.
   */
  private collapseFromWeakness(playerPos: THREE.Vector3): void {
    sounds.weakness(true);
    this.togglePanel(false);
    this.closeCampfirePanel();
    this.bookView.close(true);
    this.stopRoastHold();
    this.fishing = null;
    const held = this.heldLog();
    if (held) {
      held.state = 'chao';
      held.x = playerPos.x;
      held.z = playerPos.z;
      held.y = this.logRestY(held) + 0.2;
      this.heldLogId = null;
      this.syncLogVisual(held);
    }
    let wake = this.islandId === 'vila'
      ? { x: VILLAGE_CENTER.x + 3, z: VILLAGE_CENTER.z + 3 }
      : { x: CONFIG.player.spawn.x, z: CONFIG.player.spawn.z };
    let bestDist = Infinity;
    for (const pl of this.placed) {
      if (pl.collapsed || (pl.kind !== 'abrigo' && pl.kind !== 'abrigo_reforcado')) continue;
      const dist = Math.hypot(pl.x - playerPos.x, pl.z - playerPos.z);
      if (dist < bestDist) {
        bestDist = dist;
        wake = { x: pl.x, z: pl.z + 1.6 };
      }
    }
    playerPos.x = wake.x;
    playerPos.z = wake.z;
    playerPos.y = this.groundHeightAt(wake.x, wake.z) + CONFIG.player.eyeHeight;
    this.lastPlayerPos.copy(playerPos);
    this.prevPlayerPos.copy(playerPos);
    this.survival = recoverFromCollapse(this.survival);
    this.showTextPopup(
      'Você desmaiou de fraqueza e acordou em lugar seguro — coma e beba',
      'alerta',
    );
    this.refreshHand();
    this.refreshSurvivalHud(true);
    this.updateObjective();
    this.save();
  }

  /** Morto esperando acordar: main pausa o corpo do jogador. */
  get isDead(): boolean {
    return this.playerDead;
  }

  /**
   * Golpe de bicho hostil acertou (v11): dano direto no corpo,
   * clarão vermelho, som de ferimento e barra do corpo visível.
   * Zerou o corpo, é morte de verdade — diferente do desmaio de
   * fraqueza: perde os recursos soltos da mochila (ferramentas,
   * descobertas, construções e livro ficam) e acorda no lugar
   * seguro machucado. No criativo, bicho não fere.
   */
  private damagePlayer(
    species: string,
    damage: number,
    pos: { x: number; y: number; z: number },
  ): void {
    void pos;
    if (CREATIVE_MODE || this.playerDead || this.boatAboard
      || this.deckBoat) return;
    const result = applyAnimalDamage(this.survival, damage);
    this.survival = result.state;
    sounds.playerHurt();
    const flash = document.getElementById('damage-flash');
    if (flash) {
      flash.classList.add('visible');
      window.setTimeout(() => flash.classList.remove('visible'), 140);
    }
    this.refreshSurvivalHud(true);
    const label = species === 'onca' ? 'A onça-pintada'
      : species === 'javali' ? 'O javali'
      : species === 'porco' ? 'O porco do mato'
      : species === 'cabra' ? 'A cabra' : 'O bicho';
    if (!result.died) {
      this.showTextPopup(
        `${label} feriu você — corpo em ${Math.round(result.health)}%`,
        species,
      );
      this.save();
      return;
    }
    // Morte: consequência clara e contada na tela.
    this.playerDead = true;
    sounds.playerDied();
    this.togglePanel(false);
    this.closeCampfirePanel();
    this.bookView.close(true);
    this.stopRoastHold();
    this.fishing = null;
    let lost = 0;
    for (const id of ITEM_IDS) lost += this.inventory[id] ?? 0;
    for (const part of this.looseParts) lost += part.qty;
    this.inventory = emptyInventory();
    this.looseParts = [];
    this.heldItemId = null;
    this.shellEquipped = false;
    this.hotbar = this.hotbar.map((entry) => (
      entry?.kind === 'tool' ? entry : null
    ));
    if (this.hotbarIndex >= 0
      && this.hotbar[this.hotbarIndex]?.kind !== 'tool') {
      this.hotbarIndex = -1;
      this.equippedId = null;
    }
    this.survival = {
      ...this.survival, freshShellWater: 0,
    };
    const overlay = document.getElementById('death-overlay');
    const text = document.getElementById('death-text');
    if (text) {
      text.textContent = `${label} matou você. `
        + (lost > 0
          ? `Você perdeu os ${lost} recursos soltos que carregava na mochila. `
          : 'Você não carregava recursos soltos. ')
        + 'Ferramentas, descobertas e construções ficaram. '
        + 'Você acorda machucado no lugar seguro — coma, beba e '
        + 'não encurrale bicho hostil sem ferramenta na mão.';
    }
    overlay?.classList.add('visible');
    document.exitPointerLock?.();
    this.refreshCounts();
    this.refreshHotbar();
    this.refreshHand();
    this.refreshPanel();
    this.save();
  }

  /** Acorda depois da morte: lugar seguro, corpo machucado. */
  private respawnFromDeath(): void {
    if (!this.playerDead) return;
    const playerPos = this.currentPlayerPos ?? this.lastPlayerPos;
    const held = this.heldLog();
    if (held) {
      held.state = 'chao';
      held.x = playerPos.x;
      held.z = playerPos.z;
      held.y = this.logRestY(held) + 0.2;
      this.heldLogId = null;
      this.syncLogVisual(held);
    }
    let wake = this.islandId === 'vila'
      ? { x: VILLAGE_CENTER.x + 3, z: VILLAGE_CENTER.z + 3 }
      : { x: CONFIG.player.spawn.x, z: CONFIG.player.spawn.z };
    let bestDist = Infinity;
    for (const pl of this.placed) {
      if (pl.collapsed
        || (pl.kind !== 'abrigo' && pl.kind !== 'abrigo_reforcado')) continue;
      const dist = Math.hypot(pl.x - playerPos.x, pl.z - playerPos.z);
      if (dist < bestDist) {
        bestDist = dist;
        wake = { x: pl.x, z: pl.z + 1.6 };
      }
    }
    playerPos.x = wake.x;
    playerPos.z = wake.z;
    playerPos.y = this.groundHeightAt(wake.x, wake.z)
      + CONFIG.player.eyeHeight;
    this.lastPlayerPos.copy(playerPos);
    this.prevPlayerPos.copy(playerPos);
    this.survival = recoverFromDeath(this.survival);
    this.playerDead = false;
    document.getElementById('death-overlay')?.classList.remove('visible');
    this.showTextPopup(
      'Você acordou machucado no lugar seguro — coma e beba',
      'alerta',
    );
    this.refreshHand();
    this.refreshSurvivalHud(true);
    this.updateObjective();
    this.save();
  }

  /** Troca a aba da mochila (Recursos/Ferramentas/Construir/Diário). */
  private setBackpackTab(tab: typeof this.backpackTab): void {
    this.backpackTab = tab;
    document.querySelectorAll('.backpack-tab').forEach((el) => {
      el.classList.toggle('active', (el as HTMLElement).dataset.tab === tab);
    });
    document.querySelectorAll('.backpack-pane').forEach((el) => {
      el.classList.toggle('hidden', (el as HTMLElement).dataset.pane !== tab);
    });
  }

  private refreshPanel(): void {
    this.setBackpackTab(this.backpackTab);
    if (this.panelListEl) {
      // Grade de células: cada recurso ocupa um espaço com ícone,
      // nome curto e quantidade; espaços vazios completam a grade.
      this.panelListEl.innerHTML = '';
      let cells = 0;
      for (const id of ITEM_IDS) {
        const isBase = (BASE_TYPES as string[]).includes(id);
        if (!isBase && this.total(id) === 0) continue;
        cells++;
        const cell = document.createElement('div');
        cell.className = 'cell';
        const worn = this.looseParts.filter((l) => l.item === id);
        const wornNote = worn.length > 0
          ? worn.map((l) => `${l.qty}× ${l.trait ?? 'gasto'} ${Math.round(l.condition * 100)}%`).join(' · ')
          : '';
        cell.title = `${ITEM_META[id].plural}${wornNote ? ` (${wornNote})` : ''}`;
        const icon = document.createElement('span');
        icon.className = 'cell-icon';
        icon.innerHTML = iconSvg(id);
        const name = document.createElement('span');
        name.className = 'cell-name';
        name.textContent = ITEM_META[id].label;
        const qty = document.createElement('span');
        qty.className = 'cell-qty';
        qty.textContent = String(this.total(id));
        cell.append(icon, name, qty);
        if (wornNote) {
          const note = document.createElement('span');
          note.className = 'cell-note';
          note.textContent = wornNote;
          cell.appendChild(note);
        }
        const actions = document.createElement('div');
        actions.className = 'cell-actions';
        // Arrastar para a barra de segurar (v7); no toque, o
        // botão "Na barra" faz o mesmo sem arrastar.
        if (this.total(id) > 0) {
          this.attachDragSource(cell, { kind: 'item', id });
          cell.title += ' — arraste para um espaço de segurar';
          if (id !== 'concha') {
            const barBtn = document.createElement('button');
            barBtn.type = 'button';
            const at = hotbarIndexOf(this.hotbar, { kind: 'item', id });
            barBtn.textContent = at >= 0 && at === this.hotbarIndex
              ? 'Na mão' : 'Na barra';
            barBtn.addEventListener('click', () => {
              this.putInHotbar({ kind: 'item', id });
              this.refreshPanel();
            });
            actions.appendChild(barBtn);
          }
        }
        if (id === 'patio' && this.inventory[id] > 0) {
          const placeBtn = document.createElement('button');
          placeBtn.type = 'button';
          placeBtn.textContent = this.yard
            ? 'Pátio já colocado' : 'Escolher lugar do pátio…';
          placeBtn.disabled = !!this.yard;
          placeBtn.addEventListener('click', () => this.startYardPlacement());
          actions.appendChild(placeBtn);
        }
        if (((PLACED_KINDS as string[]).includes(id) || id === 'tripe')
          && this.inventory[id] > 0) {
          const placeBtn = document.createElement('button');
          placeBtn.type = 'button';
          const isFire = id === 'fogueira' || id === 'fogueira_grande';
          placeBtn.textContent = isFire ? 'Armar no chão…'
            : id === 'tripe' ? 'Montar na fogueira mirada'
              : isBoatKind(id as PlacedKind)
                ? 'Colocar na água…' : 'Colocar aqui';
          placeBtn.addEventListener('click', () => {
            if (isFire) this.startCampfirePlacement(id as CampfireKind);
            else this.placeStructure(id as PlacedKind | 'tripe');
          });
          actions.appendChild(placeBtn);
        }
        if (id === 'concha_agua' && this.inventory[id] > 0) {
          const drinkBtn = document.createElement('button');
          drinkBtn.type = 'button';
          drinkBtn.textContent = 'Beber';
          drinkBtn.addEventListener('click', () => { this.togglePanel(false); this.drinkShellWater(); });
          actions.appendChild(drinkBtn);
        }
        if (isFoodId(id) && this.total(id) > 0) {
          const eatBtn = document.createElement('button');
          eatBtn.type = 'button';
          eatBtn.textContent = id === 'carne_crua' || id === 'peixe'
            ? 'Comer (cru: risco)'
            : id === 'carne_queimada' ? 'Comer (queimada)' : 'Comer';
          eatBtn.addEventListener('click', () => {
            this.togglePanel(false);
            this.eatItem(id);
          });
          actions.appendChild(eatBtn);
        }
        if (id === 'papel' && this.inventory[id] > 0 && this.notebook) {
          const pageBtn = document.createElement('button');
          pageBtn.type = 'button';
          pageBtn.textContent = 'Adicionar página ao caderno';
          pageBtn.addEventListener('click', () => this.addPaperToNotebook());
          actions.appendChild(pageBtn);
        }
        if (id === 'caderno' && this.notebook) {
          const openBtn = document.createElement('button');
          openBtn.type = 'button';
          openBtn.textContent = 'Abrir no Diário';
          openBtn.addEventListener('click', () => this.setBackpackTab('diario'));
          actions.appendChild(openBtn);
        }
        if (id === 'folha_projeto' && this.inventory[id] > 0) {
          const drawBtn = document.createElement('button');
          drawBtn.type = 'button';
          drawBtn.textContent = 'Desenhar projeto…';
          drawBtn.addEventListener('click', () => this.setBackpackTab('construir'));
          actions.appendChild(drawBtn);
        }
        if (this.boatAboard?.kind === 'barco_motor'
          && MOTOR_FUEL_SECONDS[id] !== undefined && this.inventory[id] > 0) {
          const fuelBtn = document.createElement('button');
          fuelBtn.type = 'button';
          fuelBtn.textContent = 'Abastecer a caldeira';
          fuelBtn.addEventListener('click', () => this.refuelMotor(id));
          actions.appendChild(fuelBtn);
        }
        // Camada 7: recipiente cheio despeja no tanque refinado.
        if (this.boatAboard?.kind === 'barco_motor'
          && id === 'combustivel' && this.inventory[id] > 0) {
          const tankBtn = document.createElement('button');
          tankBtn.type = 'button';
          tankBtn.textContent = 'Abastecer o tanque';
          tankBtn.addEventListener('click', () => this.pourRefinedIntoTank());
          actions.appendChild(tankBtn);
        }
        if ((id === 'concha' || id === 'concha_agua')
          && this.inventory.concha + this.inventory.concha_agua > 0) {
          const holdBtn = document.createElement('button');
          holdBtn.type = 'button';
          holdBtn.textContent = this.shellEquipped ? 'Na mão' : 'Segurar';
          holdBtn.addEventListener('click', () => this.equipShell());
          actions.appendChild(holdBtn);
        }
        if (actions.children.length > 0) cell.appendChild(actions);
        this.panelListEl.appendChild(cell);
      }
      // Espaços vazios: a grade lê como mochila com lugares, não lista.
      const padded = Math.max(12, Math.ceil(cells / 4) * 4);
      for (let i = cells; i < padded; i++) {
        const empty = document.createElement('div');
        empty.className = 'cell empty';
        this.panelListEl.appendChild(empty);
      }
    }
    this.refreshFusionUi();
    this.refreshCraftedUi();
    this.refreshDiaryUi();
    this.refreshHotbar();
    const bookBtn = document.getElementById('btn-book');
    if (bookBtn) bookBtn.style.display = this.exploration.state.bookTaken ? '' : 'none';
  }

  // --- Construção (painel) ------------------------------------------------

  /**
   * Construção com progresso (v13): INVENTAR é o experimento livre
   * de sempre; PRETENDO CRIAR escolhe entre básico/descoberto sem
   * ver a receita e o progresso sobe conforme os recursos certos
   * entram — quanto falta, nunca o quê. Perto de uma mesa, os
   * itens ficam guardados nela de verdade; à mão, a seleção é
   * temporária e o complexo trava antes de completar, sem dica.
   */
  private refreshFusionUi(): void {
    const grid = document.getElementById('fusion-grid');
    const slots = document.getElementById('fusion-slots');
    const fuseBtn = document.getElementById('btn-fuse') as HTMLButtonElement | null;
    const msg = document.getElementById('fusion-msg');
    if (!grid || !slots || !fuseBtn) return;
    const bench = this.nearestWorkbench();
    const mode = bench ? bench.workbench!.mode : this.craftMode;
    const target = bench ? bench.workbench!.target : this.craftTarget;
    const selection = bench
      ? this.selectionFromUnits(bench.workbench!.stored)
      : this.fusionSelection;
    const contextEl = document.getElementById('craft-context');
    if (contextEl) {
      contextEl.textContent = bench
        ? 'Na mesa de trabalho — os itens colocados ficam guardados nela.'
        : 'À mão — tentativa rápida; o complexo trava sem mesa ou auxílio.';
    }
    const inventBtn = document.getElementById('btn-craft-invent');
    const targetBtn = document.getElementById('btn-craft-target');
    inventBtn?.classList.toggle('active', mode === 'inventar');
    targetBtn?.classList.toggle('active', mode === 'alvo');
    const title = document.getElementById('fusion-title');
    if (title) {
      title.textContent = mode === 'alvo'
        ? 'Coloque os recursos: o progresso sobe conforme acerta'
        : 'Inventar: a proporção define, o excedente reforça (até 6 tipos, quantidade com +/−)';
    }
    // Alvos: básicos sempre; não liberado fica oculto.
    const targetsEl = document.getElementById('craft-targets');
    if (targetsEl) {
      targetsEl.innerHTML = '';
      if (mode === 'alvo') {
        for (const craftTarget of craftTargets(this.knownRecipeKeys())) {
          const btn = document.createElement('button');
          btn.type = 'button';
          btn.className = `craft-target${target === craftTarget.key ? ' selected' : ''}`;
          btn.innerHTML = `${iconSvg(craftTarget.icon, 30)}<span></span>`;
          btn.lastElementChild!.textContent = craftTarget.label;
          btn.addEventListener('click', () => {
            if (bench) bench.workbench!.target = craftTarget.key;
            else this.craftTarget = craftTarget.key;
            sounds.ui('confirmar');
            this.refreshFusionUi();
            this.save();
          });
          targetsEl.appendChild(btn);
        }
      }
    }
    // Progresso do alvo escolhido (quanto falta, nunca o quê).
    const progressEl = document.getElementById('craft-progress');
    if (progressEl) {
      const show = mode === 'alvo' && target !== null;
      progressEl.classList.toggle('hidden', !show);
      if (show) {
        const progress = craftTargetProgress(
          target, selection, this.constructionContext(),
        );
        const label = document.getElementById('craft-progress-label');
        const pct = document.getElementById('craft-progress-pct');
        const fill = document.getElementById('craft-progress-fill');
        const targetLabel = craftTargets(this.knownRecipeKeys())
          .find((t) => t.key === target)?.label ?? target;
        if (label) label.textContent = targetLabel;
        if (pct) pct.textContent = `${Math.round(progress.percent * 100)}%`;
        if (fill) fill.style.width = `${Math.round(progress.percent * 100)}%`;
        progressEl.classList.toggle('complete', progress.complete);
      }
    }
    grid.innerHTML = '';
    for (const id of ITEM_IDS) {
      if ((PLACED_KINDS as string[]).includes(id) || id === 'concha_agua' || id === 'tripe' || id === 'patio') continue;
      const have = this.total(id);
      const selected = (selection[id] ?? 0) > 0;
      if (have === 0 && !selected) continue;
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `fusion-item${selected ? ' selected' : ''}`;
      const wornHere = this.looseParts.filter((l) => l.item === id);
      const wornLabel = wornHere.length > 0
        ? ` · ${wornHere.reduce((sum, l) => sum + l.qty, 0)} gasto (${Math.round(Math.min(...wornHere.map((l) => l.condition)) * 100)}%)`
        : '';
      btn.title = `${ITEM_META[id].label} ×${have}${wornLabel}`;
      const icon = document.createElement('span');
      icon.className = 'cell-icon';
      icon.innerHTML = iconSvg(id, 22);
      const name = document.createElement('span');
      name.className = 'cell-name';
      name.textContent = ITEM_META[id].label;
      const qty = document.createElement('span');
      qty.className = 'cell-qty';
      qty.textContent = String(have);
      btn.append(icon, name, qty);
      if (wornLabel) {
        const note = document.createElement('span');
        note.className = 'cell-note';
        note.textContent = wornLabel.replace(/^ · /, '');
        btn.appendChild(note);
      }
      btn.disabled = have === 0 && !selected;
      btn.addEventListener('click', () => {
        if (selected) this.changeCraftQty(id, -(selection[id] ?? 0));
        else if (Object.keys(selection).length < MAX_COMPONENTS) {
          this.changeCraftQty(id, 1);
        } else {
          this.fusionMsg = CONSTRUCTION_FAIL_MESSAGE;
          this.refreshFusionUi();
        }
      });
      grid.appendChild(btn);
    }
    if (grid.children.length === 0) {
      grid.innerHTML = '<div class="empty-note">Colete recursos primeiro.</div>';
    }
    slots.innerHTML = '';
    for (const id of ITEM_IDS) {
      const q = selection[id] ?? 0;
      if (q <= 0) continue;
      const row = document.createElement('div');
      row.className = 'fusion-slot';
      const label = document.createElement('span');
      label.innerHTML = `${iconSvg(id, 20)} ${ITEM_META[id].label}${bench ? ' · na mesa' : ''}`;
      label.style.flex = '1';
      const minus = document.createElement('button');
      minus.type = 'button'; minus.className = 'qty-btn'; minus.textContent = '−';
      minus.addEventListener('click', () => this.changeCraftQty(id, -1));
      const qtyEl = document.createElement('strong');
      qtyEl.textContent = `${q}/${MAX_QTY_PER_TYPE}`;
      const plus = document.createElement('button');
      plus.type = 'button'; plus.className = 'qty-btn'; plus.textContent = '+';
      plus.disabled = q >= MAX_QTY_PER_TYPE || this.total(id) <= 0;
      plus.addEventListener('click', () => this.changeCraftQty(id, 1));
      row.append(label, minus, qtyEl, plus);
      slots.appendChild(row);
    }
    fuseBtn.disabled = Object.keys(selection).length === 0;
    if (msg) msg.textContent = this.fusionMsg;
    this.refreshApparatusUi();
    this.refreshProjectUi();
  }

  /** Progresso atual do alvo (para som quando sobe/completa). */
  private currentCraftProgress(): number | null {
    const bench = this.nearestWorkbench();
    const mode = bench ? bench.workbench!.mode : this.craftMode;
    const target = bench ? bench.workbench!.target : this.craftTarget;
    if (mode !== 'alvo' || !target) return null;
    const selection = bench
      ? this.selectionFromUnits(bench.workbench!.stored)
      : this.fusionSelection;
    return craftTargetProgress(
      target, selection, this.constructionContext(),
    ).percent;
  }

  /**
   * Muda a quantidade de um item na construção: na mesa, deposita
   * ou retira unidade de verdade (com desgaste); à mão, só a
   * seleção temporária. Progresso que sobe toca o som dele.
   */
  private changeCraftQty(id: ItemId, delta: number): void {
    const before = this.currentCraftProgress();
    const bench = this.nearestWorkbench();
    if (bench) {
      const stored = bench.workbench!.stored;
      if (delta > 0) {
        const take = Math.min(
          delta, this.total(id),
          MAX_QTY_PER_TYPE - (this.selectionFromUnits(stored)[id] ?? 0),
        );
        if (take > 0) {
          stored.push(...allocateConsumption(
            this.inventory, this.looseParts, { [id]: take },
          ));
        }
      } else {
        let remove = Math.min(-delta, stored.filter((u) => u.item === id).length);
        while (remove > 0) {
          const idx = stored.map((u) => u.item).lastIndexOf(id);
          if (idx < 0) break;
          const unit = stored.splice(idx, 1)[0];
          returnPart(
            this.inventory, this.looseParts, unit.item, 1,
            unit.condition, unit.origin, unit.trait, unit.wearFactor,
          );
          remove--;
        }
      }
      this.refreshCounts();
      this.save();
    } else if (delta > 0) {
      const q = this.fusionSelection[id] ?? 0;
      this.fusionSelection[id] = Math.min(
        this.total(id), q + delta, MAX_QTY_PER_TYPE,
      );
    } else {
      const next = (this.fusionSelection[id] ?? 0) + delta;
      if (next <= 0) delete this.fusionSelection[id];
      else this.fusionSelection[id] = next;
    }
    const after = this.currentCraftProgress();
    if (before !== null && after !== null && after > before + 0.001) {
      if (after >= 0.999) sounds.craftComplete();
      else sounds.craftProgress(after);
    }
    this.refreshFusionUi();
  }

  /** Troca inventar ↔ pretendo criar (na mesa ou à mão). */
  private setCraftMode(mode: 'inventar' | 'alvo'): void {
    const bench = this.nearestWorkbench();
    if (bench) bench.workbench!.mode = mode;
    else this.craftMode = mode;
    sounds.ui('confirmar');
    this.refreshFusionUi();
    this.save();
  }

  /**
   * Tenta construir a seleção: inválida ou sem auxílio/mesa/recurso
   * específico não consome nada e NÃO dá dica — só "Não deu certo.".
   * No modo alvo, produto diferente do pretendido também falha
   * sem consumir: o progresso já dizia que não estava completo.
   */
  private tryFuse(): void {
    const bench = this.nearestWorkbench();
    const mode = bench ? bench.workbench!.mode : this.craftMode;
    const target = bench ? bench.workbench!.target : this.craftTarget;
    const selection = bench
      ? this.selectionFromUnits(bench.workbench!.stored)
      : { ...this.fusionSelection };
    const result = evaluateConstruction(selection, this.constructionContext());
    if (!result.ok || !result.product
      || (mode === 'alvo' && target !== null && result.discovery !== target)) {
      this.fusionMsg = CONSTRUCTION_FAIL_MESSAGE;
      sounds.craft(false);
      this.refreshFusionUi();
      return;
    }
    this.fusionMsg = result.message;
    sounds.craft(true);
    // Consome gastas primeiro: a condição de cada unidade entra no
    // produto — reaproveitar parte gasta gera item já gasto nela.
    // Na mesa, as unidades guardadas são as consumidas.
    const units = bench
      ? bench.workbench!.stored.splice(0, bench.workbench!.stored.length)
      : allocateConsumption(this.inventory, this.looseParts, result.consumed);
    if ('item' in result.product) {
      const wornUnits = units.filter((u) => u.condition < 0.999);
      if ((result.product.item === 'corda' || result.product.item === 'corda_grossa') && wornUnits.length > 0) {
        // Corda trançada de fibra gasta nasce gasta (condição da pior).
        const cond = Math.min(...units.map((u) => u.condition));
        const grossa = result.product.item === 'corda_grossa';
        returnPart(
          this.inventory, this.looseParts, result.product.item, 1, cond,
          grossa ? 'corda grossa de fibra reaproveitada' : 'corda de fibra reaproveitada',
          grossa ? 'amarra de corda grossa' : 'amarra de corda',
          grossa ? 0.55 : 0.78,
        );
      } else if (result.product.item === 'caderno' && this.notebook) {
        // Caderno novo com um já existente: as folhas somam
        // páginas ao mesmo caderno, sem duplicar sem estado.
        this.notebook.pages += 3;
        sounds.notebook('pagina');
        this.fusionMsg = 'As folhas novas entraram no seu caderno: +3 páginas.';
        this.showTextPopup('Caderno +3 páginas', 'caderno');
      } else {
        this.inventory[result.product.item]++;
        if (result.product.item === 'caderno') {
          this.notebook = { pages: 3, notes: [] };
        }
        if (result.product.item === 'prensa_papel') {
          this.discoveries.add('prensa_papel');
        }
        if (result.product.item === 'destilador') {
          this.discoveries.add('destilador');
        }
        if (result.product.item === 'recipiente') {
          this.discoveries.add('recipiente');
        }
        this.showTextPopup(`${ITEM_META[result.product.item].label}!`, result.product.item);
      }
    } else {
      const tool: CraftedItem = {
        id: `tool-${Date.now()}-${this.craftSeq++}`,
        kind: result.product.tool,
        parts: assignPartConditions(result.product.parts, units),
        quality: result.product.quality,
        reinforcements: result.product.reinforcements,
      };
      if (tool.kind === 'tocha' || tool.kind === 'lampiao') {
        tool.fuel = portableFuelSeconds(tool.kind, tool.parts);
        tool.lit = false;
      }
      this.crafted.push(tool);
      if (!this.equippedId && !this.shellEquipped && !this.heldItemId) this.equippedId = tool.id;
      this.showTextPopup(`${toolDisplayName(tool)}!`, tool.kind);
    }
    if (result.discovery && !this.discoveries.has(result.discovery)) {
      sounds.discovery();
    }
    if (result.discovery) {
      this.discoveries.add(result.discovery);
      // Receita completada a 100%: guarda a combinação usada para
      // poder anotar no caderno com o desenho dela.
      this.completedSelections[result.discovery] = selection;
    }
    // A ferramenta de auxílio trabalha junto e desgasta um pouco.
    if (result.aidUsed) {
      const aid = this.crafted.find(
        (c) => c.kind === result.aidUsed && c.id !== this.crafted[this.crafted.length - 1]?.id,
      ) ?? this.crafted.find((c) => c.kind === result.aidUsed);
      if (aid) this.wearTool(aid, 0.012);
    }
    if (!bench) this.fusionSelection = {};
    this.refreshCounts();
    this.refreshPanel();
    this.refreshHotbar();
    this.refreshHand();
    this.updateObjective();
    this.save();
  }

  // --- Folha de projetos (v13) ---------------------------------------------
  // Projeto grande desenhado na folha antes de construir: veículo
  // básico, barco a motor e arma melhor agora; foguete é desenho
  // futuro bloqueado. As partes entram na mesa ou no pátio do
  // aparato e o progresso sobe por partes, sem gabarito.


  // --- Camada 6: aparato evolutivo e experimento -------------------------
  // O pátio cresce em sequência (elevação → roldana → cobertura),
  // cada melhoria liberando construção maior. O experimento usa
  // troncos reais da pilha/chão do pátio, posicionados livres na
  // grade, com junta escolhida; o teste calcula apoio, centro de
  // massa, juntas, carga e integridade (logs.ts) e aplica a
  // consequência física nos troncos.

  private apparatusCostLabel(cost: Partial<Record<string, number>>): string {
    return Object.entries(cost).map(([id, qty]) => id === 'estrutura'
      ? `${qty}× estrutura (galho/madeira/tábua/bambu)`
      : `${qty}× ${ITEM_META[id as ItemId].label.toLowerCase()}`).join(' · ');
  }

  private apparatusAffordable(cost: Partial<Record<string, number>>): boolean {
    return Object.entries(cost).every(([id, qty]) => id === 'estrutura'
      ? (['galho', 'madeira', 'tabua', 'bambu'] as ItemId[])
        .reduce((sum, item) => sum + this.total(item), 0) >= (qty ?? 0)
      : this.total(id as ItemId) >= (qty ?? 0));
  }

  private consumeApparatusCost(cost: Partial<Record<string, number>>): void {
    for (const [id, qty] of Object.entries(cost)) {
      let need = qty ?? 0;
      if (id === 'estrutura') {
        for (const item of ['galho', 'bambu', 'madeira', 'tabua'] as ItemId[]) {
          if (need <= 0) break;
          const take = Math.min(need, this.total(item));
          if (take > 0) {
            allocateConsumption(this.inventory, this.looseParts, { [item]: take });
            need -= take;
          }
        }
      } else if (need > 0) {
        allocateConsumption(
          this.inventory, this.looseParts, { [id as ItemId]: need },
        );
      }
    }
  }

  private buildApparatusUpgrade(): void {
    if (!this.yard || !this.nearYard()) return;
    const next = nextApparatusUpgrade(this.yard.upgrades);
    if (!next) return;
    const meta = APPARATUS_UPGRADE_META[next];
    if (!this.apparatusAffordable(meta.cost)) {
      this.fusionMsg = `Falta material para ${meta.label.toLowerCase()}: ${this.apparatusCostLabel(meta.cost)}.`;
      sounds.craft(false);
      this.refreshFusionUi();
      return;
    }
    this.consumeApparatusCost(meta.cost);
    this.yard.upgrades[next] = true;
    sounds.apparatusUpgrade(next, this.yard);
    this.discoveries.add('aparato');
    this.rebuildYardVisual();
    this.fusionMsg = `${meta.label} pronta — ${meta.unlock}.`;
    this.showTextPopup(`${meta.label} pronta`, 'aparato');
    this.refreshCounts();
    this.refreshPanel();
    this.updateObjective();
    this.save();
  }

  private experimentCandidates(): PhysicalLog[] {
    if (!this.yard) return [];
    const used = new Set(this.yard.experiment.pieces.map((piece) => piece.logId));
    const stacked = this.logs.filter((log) => log.state === 'empilhado');
    const top = stacked.length
      ? stacked.reduce((a, b) => ((a.stackIndex ?? 0) > (b.stackIndex ?? 0) ? a : b))
      : null;
    return this.logs.filter((log) => !used.has(log.id) && (
      log === top
      || log.id === this.heldLogId
      || (log.state === 'chao' && insideYard(this.yard, log.x, log.z, 0.4))
    ));
  }

  private syncExperimentLog(piece: ExperimentPiece): void {
    if (!this.yard) return;
    const log = this.logs.find((entry) => entry.id === piece.logId);
    if (!log) return;
    const yard = this.yard;
    const cos = Math.cos(yard.rot);
    const sin = Math.sin(yard.rot);
    log.x = yard.x + piece.x * cos + piece.z * sin;
    log.z = yard.z - piece.x * sin + piece.z * cos;
    log.rot = yard.rot + piece.rot;
    log.y = yard.y + 0.3 + piece.level * 0.58 - piece.drop
      + LOG_SPECS[piece.size].radius * 0.45;
    if (!piece.fallen) log.state = 'experimento';
    log.stackIndex = undefined;
    this.syncLogVisual(log, 0, piece.lean);
  }

  private syncExperimentLogs(): void {
    if (!this.yard) return;
    for (const piece of this.yard.experiment.pieces) {
      this.syncExperimentLog(piece);
    }
  }

  private addExperimentPiece(size: LogSize): void {
    if (!this.yard || !this.nearYard()) return;
    const experiment = this.yard.experiment;
    if (experiment.pieces.length >= 12) {
      this.fusionMsg = 'O experimento já tem 12 troncos — teste ou retire algum.';
      this.refreshFusionUi();
      return;
    }
    const log = this.experimentCandidates().find((entry) => entry.size === size);
    if (!log) return;
    if (log.id === this.heldLogId) this.heldLogId = null;
    const count = experiment.pieces.length;
    const piece: ExperimentPiece = {
      logId: log.id,
      size: log.size,
      x: -1.5 + (count % 3) * 1.5,
      z: -1.5 + Math.floor(count / 3) * 1.5,
      rot: count % 2 === 0 ? Math.PI / 2 : 0,
      level: 0,
      joint: 'apoio',
      lean: 0,
      drop: 0,
      fallen: false,
    };
    experiment.pieces.push(piece);
    experiment.status = 'montando';
    this.selectedExperimentLogId = log.id;
    this.syncExperimentLog(piece);
    sounds.experimentFit(log);
    this.fusionMsg = `${LOG_SPECS[size].label} no experimento — clique na grade para posicionar, gire, suba de andar e escolha a junta.`;
    this.rebuildYardVisual();
    this.refreshHand();
    this.refreshPanel();
    this.save();
  }

  private selectedExperimentPiece(): ExperimentPiece | null {
    if (!this.yard) return null;
    return this.yard.experiment.pieces.find(
      (piece) => piece.logId === this.selectedExperimentLogId,
    ) ?? this.yard.experiment.pieces[0] ?? null;
  }

  private touchExperimentPiece(piece: ExperimentPiece): void {
    if (!this.yard) return;
    piece.lean = 0;
    piece.drop = 0;
    piece.fallen = false;
    this.yard.experiment.status = 'montando';
    this.syncExperimentLog(piece);
    const log = this.logs.find((entry) => entry.id === piece.logId);
    sounds.experimentFit(log);
    this.rebuildYardVisual();
    this.refreshPanel();
    this.save();
  }

  private moveExperimentPiece(x: number, z: number): void {
    const piece = this.selectedExperimentPiece();
    if (!piece || !this.nearYard()) return;
    piece.x = x;
    piece.z = z;
    this.touchExperimentPiece(piece);
  }

  private rotateExperimentPiece(): void {
    const piece = this.selectedExperimentPiece();
    if (!piece || !this.nearYard()) return;
    piece.rot += Math.PI / 4;
    this.touchExperimentPiece(piece);
  }

  private levelExperimentPiece(delta: number): void {
    const piece = this.selectedExperimentPiece();
    if (!piece || !this.yard || !this.nearYard()) return;
    const max = experimentMaxLevel(this.yard.upgrades);
    const next = Math.max(0, Math.min(max, piece.level + delta));
    if (next === piece.level) {
      this.fusionMsg = delta > 0
        ? 'Andar mais alto pede a próxima melhoria do aparato.'
        : 'Já está no chão do pátio.';
      this.refreshFusionUi();
      return;
    }
    piece.level = next;
    this.touchExperimentPiece(piece);
  }

  private jointMaterial(joint: ExperimentJoint): ItemId | null {
    return joint === 'fibra' || joint === 'corda' || joint === 'corda_grossa'
      ? joint : null;
  }

  private cycleExperimentJoint(): void {
    const piece = this.selectedExperimentPiece();
    if (!piece || !this.nearYard()) return;
    const order: ExperimentJoint[] = [
      'apoio', 'fibra', 'corda', 'corda_grossa', 'encaixe',
    ];
    const next = order[(order.indexOf(piece.joint) + 1) % order.length];
    if (next === 'encaixe'
      && !this.crafted.some((tool) => CUT_KINDS.includes(tool.kind))) {
      this.fusionMsg = 'Encaixe entalhado pede ferramenta de corte na mochila.';
      sounds.craft(false);
      this.refreshFusionUi();
      return;
    }
    const material = this.jointMaterial(next);
    if (material && this.total(material) <= 0) {
      this.fusionMsg = `Sem ${ITEM_META[material].label.toLowerCase()} para essa amarra.`;
      sounds.craft(false);
      this.refreshFusionUi();
      return;
    }
    const oldMaterial = this.jointMaterial(piece.joint);
    if (oldMaterial) this.inventory[oldMaterial]++;
    if (material) {
      allocateConsumption(this.inventory, this.looseParts, { [material]: 1 });
    }
    piece.joint = next;
    this.fusionMsg = `Junta: ${EXPERIMENT_JOINT_LABEL[next]}.`;
    this.refreshCounts();
    this.touchExperimentPiece(piece);
  }

  private removeExperimentPiece(refund = true): void {
    if (!this.yard) return;
    const piece = this.selectedExperimentPiece();
    if (!piece) return;
    this.syncExperimentLog(piece);
    const log = this.logs.find((entry) => entry.id === piece.logId);
    if (refund) {
      const material = this.jointMaterial(piece.joint);
      if (material && !piece.fallen) this.inventory[material]++;
    }
    this.yard.experiment.pieces = this.yard.experiment.pieces
      .filter((entry) => entry !== piece);
    this.yard.experiment.status = 'montando';
    if (log) {
      log.state = 'chao';
      log.y = Math.max(log.y, this.logRestY(log) + 0.2);
      this.logVy.set(log.id, 0);
      this.syncLogVisual(log);
      sounds.logLand(log.size, log);
    }
    this.selectedExperimentLogId = this.yard.experiment.pieces[0]?.logId ?? null;
    this.rebuildYardVisual();
    this.refreshCounts();
    this.refreshPanel();
    this.save();
  }

  private clearExperiment(): void {
    if (!this.yard || !this.nearYard()) return;
    while (this.yard.experiment.pieces.length > 0) {
      this.selectedExperimentLogId = this.yard.experiment.pieces[0].logId;
      this.removeExperimentPiece(true);
    }
    this.fusionMsg = 'Experimento desmontado — troncos e amarras voltaram.';
    this.refreshPanel();
  }

  private testExperiment(): void {
    if (!this.yard || !this.nearYard()) return;
    const experiment = this.yard.experiment;
    if (experiment.pieces.length === 0) return;
    const evaluation = evaluateExperiment(experiment, this.logs, {
      rain: this.rainHere(this.yard.x, this.yard.z),
      covered: this.yard.upgrades.cobertura,
    });
    applyExperimentTest(experiment, this.logs, evaluation);
    sounds.experimentTest(evaluation.outcome, this.yard);
    this.discoveries.add('aparato');
    const pct = Math.round(evaluation.integrity * 100);
    const detail = `integridade ${pct}% · apoio ${Math.round(evaluation.support * 100)}%`
      + ` · centro de massa ${Math.round(evaluation.balance * 100)}%`
      + ` · juntas ${Math.round(evaluation.joint * 100)}%`
      + ` · carga ${Math.round(evaluation.load * 100)}%`;
    this.fusionMsg = evaluation.outcome === 'firme'
      ? `Experimento firme — ${detail}.`
      : evaluation.outcome === 'cedendo'
        ? `Cedeu no teste — ${detail}. Reforce apoio ou junta.`
        : evaluation.outcome === 'entortado'
          ? `Entortou no teste — ${detail}. O peso está fora do apoio.`
          : `Desabou no teste — ${detail}. Troncos de cima caíram e guardaram o dano.`;
    this.showTextPopup(
      evaluation.outcome === 'firme' ? 'Experimento firme'
        : evaluation.outcome === 'cedendo' ? 'O experimento cedeu'
          : evaluation.outcome === 'entortado' ? 'O experimento entortou'
            : 'O experimento desabou',
      'aparato',
    );
    // Caído sai do experimento e volta a ser tronco no chão;
    // amarra de peça caída se perde no tombo.
    const fallen = experiment.pieces.filter((piece) => piece.fallen);
    for (const piece of fallen) {
      this.syncExperimentLog(piece);
      const log = this.logs.find((entry) => entry.id === piece.logId);
      if (log) {
        log.state = 'chao';
        log.y = Math.max(this.logRestY(log) + 0.25, log.y - piece.drop);
        this.logVy.set(log.id, 0);
      }
    }
    experiment.pieces = experiment.pieces.filter((piece) => !piece.fallen);
    this.selectedExperimentLogId = experiment.pieces[0]?.logId ?? null;
    this.syncExperimentLogs();
    this.rebuildYardVisual();
    this.refreshPanel();
    this.updateObjective();
    this.save();
  }

  private refreshApparatusUi(): void {
    const panel = document.getElementById('apparatus-panel');
    if (!panel) return;
    panel.innerHTML = '';
    if (!this.yard && this.inventory.patio <= 0) return;
    const heading = document.createElement('h3');
    heading.textContent = 'Aparato evolutivo';
    panel.appendChild(heading);
    if (!this.yard) {
      const note = document.createElement('div');
      note.className = 'empty-note';
      note.textContent = 'Coloque o kit do pátio em chão firme; o aparato cresce sobre ele.';
      panel.appendChild(note);
      return;
    }
    const yard = this.yard;
    const near = this.nearYard();
    const card = document.createElement('div');
    card.className = 'apparatus-card';
    const head = document.createElement('div');
    head.className = 'apparatus-head';
    head.innerHTML = `${iconSvg('aparato', 28)}<span></span>`;
    head.lastElementChild!.textContent = near
      ? 'Pátio do aparato' : 'Pátio do aparato — chegue perto para trabalhar';
    card.appendChild(head);
    const next = nextApparatusUpgrade(yard.upgrades);
    for (const key of APPARATUS_UPGRADE_ORDER) {
      const meta = APPARATUS_UPGRADE_META[key];
      const line = document.createElement('div');
      line.className = 'empty-note';
      line.textContent = yard.upgrades[key]
        ? `${meta.label}: pronta — ${meta.unlock}.`
        : key === next
          ? `${meta.label}: próxima — ${meta.unlock}. Custa ${this.apparatusCostLabel(meta.cost)}.`
          : `${meta.label}: depois da anterior — ${meta.unlock}.`;
      card.appendChild(line);
    }
    if (next) {
      const actions = document.createElement('div');
      actions.className = 'apparatus-actions';
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.disabled = !near
        || !this.apparatusAffordable(APPARATUS_UPGRADE_META[next].cost);
      btn.textContent = `Erguer: ${APPARATUS_UPGRADE_META[next].label}`;
      btn.addEventListener('click', () => this.buildApparatusUpgrade());
      actions.appendChild(btn);
      card.appendChild(actions);
    }
    panel.appendChild(card);

    const experiment = yard.experiment;
    const expCard = document.createElement('div');
    expCard.className = 'apparatus-card';
    const expHead = document.createElement('div');
    expHead.className = 'apparatus-head';
    expHead.innerHTML = `${iconSvg('patio', 28)}<span></span><strong></strong>`;
    expHead.children[1].textContent = 'Experimento de encaixes livres';
    expHead.children[2].textContent = experiment.pieces.length
      ? `${experiment.status} · ${Math.round(experiment.integrity * 100)}%`
      : 'vazio';
    expCard.appendChild(expHead);
    const note = document.createElement('div');
    note.className = 'empty-note';
    note.textContent = 'Troncos reais da pilha ou do pátio: posicione na grade, gire, suba de andar e escolha a junta. O teste calcula apoio, centro de massa, juntas, carga e integridade.';
    expCard.appendChild(note);
    const addActions = document.createElement('div');
    addActions.className = 'apparatus-actions';
    const candidates = this.experimentCandidates();
    for (const size of ['galho', 'medio', 'grande'] as LogSize[]) {
      const count = candidates.filter((log) => log.size === size).length;
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.disabled = !near || count === 0 || experiment.pieces.length >= 12;
      btn.textContent = `+ ${LOG_SPECS[size].label} (${count})`;
      btn.addEventListener('click', () => this.addExperimentPiece(size));
      addActions.appendChild(btn);
    }
    expCard.appendChild(addActions);
    if (experiment.pieces.length > 0) {
      const selected = this.selectedExperimentPiece();
      if (selected) this.selectedExperimentLogId = selected.logId;
      const chips = document.createElement('div');
      chips.className = 'experiment-pieces';
      experiment.pieces.forEach((piece, index) => {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = piece.logId === this.selectedExperimentLogId ? 'selected' : '';
        const log = this.logs.find((entry) => entry.id === piece.logId);
        btn.textContent = `${index + 1}. ${LOG_SPECS[piece.size].label} · andar ${piece.level}`
          + ` · ${EXPERIMENT_JOINT_LABEL[piece.joint]}`
          + ` · são ${Math.round((log?.condition ?? 1) * 100)}%`;
        btn.addEventListener('click', () => {
          this.selectedExperimentLogId = piece.logId;
          this.refreshPanel();
        });
        chips.appendChild(btn);
      });
      expCard.appendChild(chips);
      const grid = document.createElement('div');
      grid.className = 'experiment-grid';
      for (let gz = -3; gz <= 3; gz++) {
        for (let gx = -3; gx <= 3; gx++) {
          const btn = document.createElement('button');
          btn.type = 'button';
          const here = experiment.pieces
            .map((piece, index) => ({ piece, index }))
            .filter(({ piece }) => Math.round(piece.x) === gx
              && Math.round(piece.z) === gz);
          btn.textContent = here.length
            ? here.map(({ piece, index }) => `${index + 1}·${piece.level}`).join(' ')
            : '·';
          btn.className = selected
            && Math.round(selected.x) === gx && Math.round(selected.z) === gz
            ? 'selected' : '';
          btn.disabled = !near;
          btn.title = `Posicionar peça selecionada em ${gx}, ${gz}`;
          btn.addEventListener('click', () => this.moveExperimentPiece(gx, gz));
          grid.appendChild(btn);
        }
      }
      expCard.appendChild(grid);
      const evaluation = evaluateExperiment(experiment, this.logs, {
        rain: this.rainHere(yard.x, yard.z),
        covered: yard.upgrades.cobertura,
      });
      const calc = document.createElement('div');
      calc.className = 'empty-note';
      calc.textContent = `Cálculo agora: apoio ${Math.round(evaluation.support * 100)}%`
        + ` · centro de massa ${Math.round(evaluation.balance * 100)}%`
        + ` · juntas ${Math.round(evaluation.joint * 100)}%`
        + ` · carga ${Math.round(evaluation.load * 100)}%`
        + ` · integridade ${Math.round(evaluation.integrity * 100)}%`
        + (yard.upgrades.cobertura ? ' · coberto da chuva' : '');
      expCard.appendChild(calc);
      const actions = document.createElement('div');
      actions.className = 'apparatus-actions';
      const make = (label: string, fn: () => void): void => {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.disabled = !near;
        btn.textContent = label;
        btn.addEventListener('click', fn);
        actions.appendChild(btn);
      };
      make('Girar 45°', () => this.rotateExperimentPiece());
      make('Descer andar', () => this.levelExperimentPiece(-1));
      make('Subir andar', () => this.levelExperimentPiece(1));
      make('Trocar junta', () => this.cycleExperimentJoint());
      make('Retirar peça', () => this.removeExperimentPiece(true));
      make('Desmontar tudo', () => this.clearExperiment());
      make('TESTAR EXPERIMENTO', () => this.testExperiment());
      expCard.appendChild(actions);
    }
    panel.appendChild(expCard);
  }

  private refreshProjectUi(): void {
    const panel = document.getElementById('project-panel');
    if (!panel) return;
    panel.innerHTML = '';
    const sheets = this.inventory.folha_projeto;
    if (sheets <= 0 && this.projects.length === 0) return;
    const heading = document.createElement('h3');
    heading.textContent = 'Folha de projetos';
    panel.appendChild(heading);
    if (sheets > 0) {
      const note = document.createElement('div');
      note.className = 'empty-note';
      note.textContent = `${sheets} folha(s) em branco — desenhe o projeto antes de construir:`;
      panel.appendChild(note);
      const actions = document.createElement('div');
      actions.className = 'project-actions';
      for (const project of PROJECTS) {
        const btn = document.createElement('button');
        btn.type = 'button';
        // Criativo abre todos os projetos para teste, inclusive
        // o desenho futuro do foguete (sem peças nesta camada).
        btn.disabled = project.locked === true && !CREATIVE_MODE;
        btn.innerHTML = `${iconSvg(project.icon, 20)} <span></span>`;
        btn.lastElementChild!.textContent = project.locked && !CREATIVE_MODE
          ? `${project.label} — ainda não`
          : `Desenhar: ${project.label}`;
        btn.addEventListener('click', () => this.drawProject(project.key));
        actions.appendChild(btn);
      }
      panel.appendChild(actions);
    }
    const canDeposit = this.nearWorkbench() || this.nearYard();
    for (const active of this.projects) {
      const project = projectByKey(active.key);
      if (!project) continue;
      const selection = this.selectionFromUnits(active.stored);
      const progress = projectProgress(
        active.key, selection, this.constructionContext(),
      );
      const card = document.createElement('div');
      card.className = 'project-card';
      const head = document.createElement('div');
      head.className = 'project-head';
      head.innerHTML = `${iconSvg(project.icon, 28)}<span></span><strong></strong>`;
      head.children[1].textContent = project.label;
      head.children[2].textContent = `${Math.round(progress.percent * 100)}%`;
      card.appendChild(head);
      const track = document.createElement('div');
      track.className = 'craft-progress-track';
      const fill = document.createElement('div');
      fill.style.cssText = `height:100%;border-radius:7px;width:${Math.round(progress.percent * 100)}%;`
        + `background:${progress.complete ? 'linear-gradient(90deg,#58b368,#a8e063)' : 'linear-gradient(90deg,#c98a2e,#ffd97a)'}`;
      track.appendChild(fill);
      card.appendChild(track);
      const storedNote = document.createElement('div');
      storedNote.className = 'empty-note';
      const storedText = Object.entries(selection)
        .map(([id, q]) => `${q}× ${ITEM_META[id as ItemId].label.toLowerCase()}`)
        .join(' · ');
      storedNote.textContent = storedText
        ? `Partes no projeto: ${storedText}`
        : 'Nenhuma parte depositada ainda.';
      card.appendChild(storedNote);
      if (!canDeposit) {
        const where = document.createElement('div');
        where.className = 'empty-note';
        where.textContent = 'Leve as partes à mesa de trabalho ou ao pátio do aparato.';
        card.appendChild(where);
      }
      if (!CREATIVE_MODE && project.requiredUpgrade
        && !this.yard?.upgrades[project.requiredUpgrade]) {
        const need = document.createElement('div');
        need.className = 'empty-note';
        need.textContent = `Construção maior: pede ${APPARATUS_UPGRADE_META[project.requiredUpgrade].label.toLowerCase()} no aparato.`;
        card.appendChild(need);
      }
      // Depositar/retirar partes: só mesa/pátio, unidade de verdade.
      const deposit = document.createElement('div');
      deposit.className = 'project-deposit';
      for (const id of ITEM_IDS) {
        if ((PLACED_KINDS as string[]).includes(id)
          || id === 'concha_agua' || id === 'tripe' || id === 'patio') continue;
        const have = this.total(id);
        const inProject = selection[id] ?? 0;
        if (have <= 0 && inProject <= 0) continue;
        if (have > 0) {
          const add = document.createElement('button');
          add.type = 'button';
          add.disabled = !canDeposit;
          add.textContent = `+ ${ITEM_META[id].label}`;
          add.addEventListener('click', () => this.changeProjectQty(active, id, 1));
          deposit.appendChild(add);
        }
        if (inProject > 0) {
          const remove = document.createElement('button');
          remove.type = 'button';
          remove.disabled = !canDeposit;
          remove.textContent = `− ${ITEM_META[id].label}`;
          remove.addEventListener('click', () => this.changeProjectQty(active, id, -1));
          deposit.appendChild(remove);
        }
      }
      card.appendChild(deposit);
      const actions = document.createElement('div');
      actions.className = 'project-actions';
      const completeBtn = document.createElement('button');
      completeBtn.type = 'button';
      completeBtn.textContent = 'Completar projeto';
      completeBtn.disabled = !progress.complete;
      completeBtn.addEventListener('click', () => this.completeProject(active));
      const discardBtn = document.createElement('button');
      discardBtn.type = 'button';
      discardBtn.textContent = 'Rasgar desenho (partes voltam)';
      discardBtn.addEventListener('click', () => this.discardProject(active));
      actions.append(completeBtn, discardBtn);
      card.appendChild(actions);
      panel.appendChild(card);
    }
  }

  /** Desenha o projeto numa folha em branco (consome a folha). */
  private drawProject(key: string): void {
    const project = projectByKey(key);
    if (!project || (project.locked && !CREATIVE_MODE)
      || this.inventory.folha_projeto <= 0) return;
    this.inventory.folha_projeto--;
    this.projects.push({ key, stored: [] });
    sounds.project('desenhar');
    this.fusionMsg = project.locked
      ? `Projeto desenhado: ${project.label}. Ainda é só desenho: as peças não existem nesta camada.`
      : CREATIVE_MODE
        ? `Projeto desenhado: ${project.label}. Deposite as partes em qualquer lugar.`
        : project.requiredUpgrade
      ? `Projeto desenhado: ${project.label}. Deposite as partes no pátio com ${APPARATUS_UPGRADE_META[project.requiredUpgrade].label.toLowerCase()}.`
      : `Projeto desenhado: ${project.label}. Deposite as partes na mesa ou no pátio.`;
    this.refreshCounts();
    this.refreshPanel();
    this.save();
  }

  private changeProjectQty(active: ActiveProject, id: ItemId, delta: number): void {
    if (!this.nearWorkbench() && !this.nearYard()) return;
    const before = projectProgress(
      active.key, this.selectionFromUnits(active.stored),
      this.constructionContext(),
    ).percent;
    if (delta > 0) {
      if (this.total(id) <= 0) return;
      active.stored.push(...allocateConsumption(
        this.inventory, this.looseParts, { [id]: 1 },
      ));
    } else {
      const idx = active.stored.map((u) => u.item).lastIndexOf(id);
      if (idx < 0) return;
      const unit = active.stored.splice(idx, 1)[0];
      returnPart(
        this.inventory, this.looseParts, unit.item, 1,
        unit.condition, unit.origin, unit.trait, unit.wearFactor,
      );
    }
    const after = projectProgress(
      active.key, this.selectionFromUnits(active.stored),
      this.constructionContext(),
    ).percent;
    if (after > before + 0.001) {
      if (after >= 0.999) sounds.craftComplete();
      else sounds.craftProgress(after);
    }
    this.refreshCounts();
    this.refreshFusionUi();
    this.save();
  }

  private discardProject(active: ActiveProject): void {
    for (const unit of active.stored) {
      returnPart(
        this.inventory, this.looseParts, unit.item, 1,
        unit.condition, unit.origin, unit.trait, unit.wearFactor,
      );
    }
    this.projects = this.projects.filter((p) => p !== active);
    sounds.ui('voltar');
    this.refreshCounts();
    this.refreshPanel();
    this.save();
  }

  /** Projeto a 100% na mesa/pátio vira o produto desenhado. */
  private completeProject(active: ActiveProject): void {
    const project = projectByKey(active.key);
    if (!project || project.locked) return;
    const selection = this.selectionFromUnits(active.stored);
    const progress = projectProgress(
      active.key, selection, this.constructionContext(),
    );
    if (!progress.complete) {
      this.fusionMsg = CONSTRUCTION_FAIL_MESSAGE;
      sounds.craft(false);
      this.refreshFusionUi();
      return;
    }
    const units = active.stored.splice(0, active.stored.length);
    this.projects = this.projects.filter((p) => p !== active);
    sounds.project('completo');
    sounds.craft(true);
    if (project.productTool) {
      const tool: CraftedItem = {
        id: `tool-${Date.now()}-${this.craftSeq++}`,
        kind: project.productTool,
        parts: projectToolParts(active.key, units),
        quality: 2,
        reinforcements: {},
      };
      this.crafted.push(tool);
      if (!this.equippedId && !this.shellEquipped && !this.heldItemId) this.equippedId = tool.id;
      this.showTextPopup(`${toolDisplayName(tool)}!`, tool.kind);
    } else if (project.productItem) {
      this.inventory[project.productItem]++;
      this.showTextPopup(
        `${ITEM_META[project.productItem].label}!`, project.productItem,
      );
    }
    if (!this.discoveries.has(active.key)) sounds.discovery();
    this.discoveries.add(active.key);
    this.completedSelections[active.key] = selection;
    this.fusionMsg = project.message;
    this.refreshCounts();
    this.refreshPanel();
    this.refreshHotbar();
    this.refreshHand();
    this.updateObjective();
    this.save();
  }

  // --- Caderno (v13) -------------------------------------------------------
  // Receitas completadas a 100% podem ser anotadas numa página em
  // branco, com o desenho da combinação usada; papel novo adiciona
  // página ao mesmo caderno. Anotar é escolha.

  private addPaperToNotebook(): void {
    if (!this.notebook || this.inventory.papel <= 0) return;
    this.inventory.papel--;
    addNotebookPage(this.notebook);
    sounds.notebook('pagina');
    this.showTextPopup(
      `Página nova no caderno (${this.notebook.pages} páginas)`, 'caderno',
    );
    this.refreshCounts();
    this.refreshPanel();
    this.save();
  }

  private annotateRecipe(key: string): void {
    if (!this.notebook) return;
    if (!this.completedSelections[key]) return;
    if (!annotateNotebook(
      this.notebook, key, this.completedSelections[key],
    )) return;
    sounds.notebook('anotar');
    this.showTextPopup('Receita anotada no caderno', 'caderno');
    this.refreshPanel();
    this.save();
  }

  private refreshCraftedUi(): void {
    const list = document.getElementById('crafted-list');
    if (!list) return;
    list.innerHTML = '';
    if (this.crafted.length === 0) {
      list.innerHTML = '<div class="empty-note">Nada construído ainda.</div>';
      return;
    }
    // Cada item construído ocupa a própria célula, com integridade,
    // reforço (no nome) e partes no detalhe.
    for (const tool of this.crafted) {
      const cell = document.createElement('div');
      cell.className = `cell${this.equippedId === tool.id ? ' equipped' : ''}`;
      const qualityLabel = tool.quality >= 2 ? ' · excelente' : tool.quality === 1 ? ' · boa' : '';
      const cond = toolIntegrity(tool);
      const partsText = tool.parts
        .map((part) => `${part.trait ?? part.origin} ×${part.qty} (${Math.round(part.condition * 100)}%)`)
        .join(' · ');
      cell.title = `${toolDisplayName(tool)}${qualityLabel} · integridade ${Math.round(cond * 100)}%`
        + ` · resistência ~${toolDurabilityHits(tool)} usos`
        + ` (${toolComponentUnits(tool)} componentes · força ${toolPower(tool).toFixed(1)}) — ${partsText}`;
      const icon = document.createElement('span');
      icon.className = 'cell-icon';
      icon.innerHTML = iconSvg(tool.kind);
      const name = document.createElement('span');
      name.className = 'cell-name';
      name.textContent = toolDisplayName(tool);
      const note = document.createElement('span');
      note.className = 'cell-note';
      note.textContent = `${Math.round(cond * 100)}% · ~${toolDurabilityHits(tool)} usos${qualityLabel}`;
      const bar = document.createElement('span');
      bar.className = 'cond-bar';
      const fill = document.createElement('span');
      fill.className = `cond-fill${cond < 0.25 ? ' critical' : cond < 0.55 ? ' worn' : ''}`;
      fill.style.width = `${Math.round(cond * 100)}%`;
      bar.appendChild(fill);
      this.attachDragSource(cell, { kind: 'tool', id: tool.id });
      cell.title += ' — arraste para um espaço de segurar';
      const actions = document.createElement('div');
      actions.className = 'cell-actions';
      const equipBtn = document.createElement('button');
      equipBtn.type = 'button';
      equipBtn.textContent = this.equippedId === tool.id ? 'Na mão'
        : hotbarIndexOf(this.hotbar, { kind: 'tool', id: tool.id }) >= 0
          ? 'Segurar' : 'Na barra';
      equipBtn.addEventListener('click', () => this.equip(tool.id));
      const dismantleBtn = document.createElement('button');
      dismantleBtn.type = 'button';
      dismantleBtn.textContent = 'Desmontar';
      dismantleBtn.title = 'Devolve todas as partes, com o desgaste atual';
      dismantleBtn.addEventListener('click', () => this.dismantle(tool.id));
      actions.append(equipBtn, dismantleBtn);
      if (tool.kind === 'lampiao') {
        const placeBtn = document.createElement('button');
        placeBtn.type = 'button';
        placeBtn.textContent = 'Colocar / pendurar';
        placeBtn.addEventListener('click', () => this.placeLamp(tool));
        actions.appendChild(placeBtn);
      }
      if (tool.kind === 'tocha' || tool.kind === 'lampiao') {
        const feedBtn = document.createElement('button');
        feedBtn.type = 'button';
        feedBtn.textContent = `Alimentar mecha (${formatBurnTime(tool.fuel ?? 0)})`;
        feedBtn.addEventListener('click', () => this.feedPortableFire(tool));
        actions.appendChild(feedBtn);
      }
      cell.append(icon, name, bar, note, actions);
      list.appendChild(cell);
    }
    const padded = Math.max(8, Math.ceil(this.crafted.length / 4) * 4);
    for (let i = this.crafted.length; i < padded; i++) {
      const empty = document.createElement('div');
      empty.className = 'cell empty';
      list.appendChild(empty);
    }
  }

  private refreshDiaryUi(): void {
    // Caderno (v13): páginas, anotações com desenho da combinação
    // e receitas completadas esperando anotação (escolha).
    const notebookPanel = document.getElementById('notebook-panel');
    if (notebookPanel) {
      notebookPanel.innerHTML = '';
      if (this.notebook) {
        const card = document.createElement('div');
        card.className = 'notebook-card';
        const blank = notebookBlankPages(this.notebook);
        const head = document.createElement('div');
        head.className = 'project-head';
        head.innerHTML = `${iconSvg('caderno', 28)}<span></span>`;
        head.lastElementChild!.textContent =
          `Caderno — ${this.notebook.pages} páginas, ${blank} em branco`;
        card.appendChild(head);
        for (const note of this.notebook.notes) {
          const row = document.createElement('div');
          row.className = 'notebook-note';
          const drawing = recipeDrawing(note.key, note.selection)
            .map((part) => `${part.qty}× ${ITEM_META[part.item].label.toLowerCase()}`)
            .join(' + ');
          const project = projectByKey(note.key);
          const title = RECIPE_TEXT[note.key]?.title ?? project?.label ?? note.key;
          row.innerHTML = `${iconSvg(project?.icon ?? note.key, 24)}<span></span>`;
          row.lastElementChild!.textContent =
            `${title} — desenho: ${drawing || 'combinação anotada'}`;
          card.appendChild(row);
        }
        const actions = document.createElement('div');
        actions.className = 'notebook-actions';
        if (this.inventory.papel > 0) {
          const pageBtn = document.createElement('button');
          pageBtn.type = 'button';
          pageBtn.textContent = 'Adicionar página (1 papel)';
          pageBtn.addEventListener('click', () => this.addPaperToNotebook());
          actions.appendChild(pageBtn);
        }
        for (const key of Object.keys(this.completedSelections)) {
          if (this.notebook.notes.some((note) => note.key === key)) continue;
          const project = projectByKey(key);
          const title = RECIPE_TEXT[key]?.title ?? project?.label ?? key;
          const btn = document.createElement('button');
          btn.type = 'button';
          btn.disabled = blank <= 0;
          btn.textContent = blank > 0
            ? `Anotar: ${title}` : `Sem página em branco: ${title}`;
          btn.addEventListener('click', () => this.annotateRecipe(key));
          actions.appendChild(btn);
        }
        if (actions.children.length > 0) card.appendChild(actions);
        notebookPanel.appendChild(card);
      }
    }
    const list = document.getElementById('diary-list');
    if (!list) return;
    list.innerHTML = '';
    const known = this.knownRecipeKeys();
    const entries = [...known].filter((k) => RECIPE_TEXT[k]);
    if (entries.length === 0) {
      list.innerHTML = '<div class="empty-note">Nenhuma descoberta ainda.</div>';
      return;
    }
    for (const key of entries) {
      const el = document.createElement('div');
      el.className = 'diary-entry';
      const discovered = this.discoveries.has(key);
      el.innerHTML = `${iconSvg(key, 26)}<span></span>`;
      const line = recipeLine(key);
      el.lastElementChild!.textContent = `${RECIPE_TEXT[key].title}${line ? ` — ${line}` : ''}${discovered ? ' · descoberto por você' : ' · lido no livro/página'}`;
      list.appendChild(el);
    }
  }

  private togglePanel(force?: boolean): void {
    if (!this.panelEl) return;
    const wasOpen = !this.panelEl.classList.contains('hidden');
    const open = force ?? !wasOpen;
    if (open !== wasOpen) sounds.backpack(open);
    this.panelEl.classList.toggle('hidden', !open);
    if (open) {
      if (this.yardPlacementMode) this.cancelYardPlacement();
      if (this.placement) this.cancelCampfirePlacement();
      this.closeCampfirePanel();
      this.refreshPanel();
      if (document.pointerLockElement) document.exitPointerLock();
    } else {
      this.resetArmed = false;
      if (this.resetBtn) this.resetBtn.textContent = 'Recomeçar do zero';
      if (wasOpen) this.notifyModalClosed();
    }
  }

  private updateObjective(): void {
    if (!this.objectiveEl) return;
    const total = ITEM_IDS.reduce((sum, id) => sum + this.total(id), 0);
    let text: string;
    if (CREATIVE_MODE) {
      text = 'Tudo liberado para testes — save separado do progresso normal';
    } else if (this.survival.thirst < 16) {
      text = 'Sede crítica: beba água doce da concha ou da fonte';
    } else if (this.survival.hunger < 16) {
      text = 'Fome crítica: coma fruta, peixe assado ou carne assada';
    } else if (this.survival.sickness > 0) {
      text = 'Mal-estar: descanse, beba água doce e coma leve';
    } else if (this.survival.thirst < 35) {
      text = 'A sede apertou: encha a concha numa fonte de água doce';
    } else if (this.survival.hunger < 35) {
      text = 'A fome apertou: colha fruta, pesque ou cace e asse';
    } else if (this.islandId === 'vila') {
      text = 'Vila: casas, praça e porto — suba no convés dos navios, E assume o leme e F enche o recipiente no tanque deles';
    } else if (this.discoveries.size === 0) {
      text = total >= 3
        ? 'Experimente construir com os itens na mochila (M)'
        : 'Colete recursos para sobreviver';
    } else if (!this.exploration.state.bookTaken && this.exploration.state.pagesTaken.length === 0) {
      text = 'Explore a ilha: há sinais de alguém que veio antes';
    } else if (!this.exploration.state.bookTaken) {
      text = 'Alguém viveu aqui… procure o livro dessa pessoa';
    } else if (!this.discoveries.has('caca')) {
      text = 'A ilha tem bicho: chegue devagar e cace (lança e espada servem melhor)';
    } else if (!this.discoveries.has('pa')) {
      text = 'Experimente construir uma pá e cavar onde mirar — fundo ou parede';
    } else if (this.hasRawFood()) {
      text = 'Prepare a comida crua no fogo: espeto de galho ou tripé sobre a fogueira';
    } else {
      text = this.yard
        ? (nextApparatusUpgrade(this.yard.upgrades)
          ? `Aparato: erga ${APPARATUS_UPGRADE_META[nextApparatusUpgrade(this.yard.upgrades)!].label.toLowerCase()} e experimente encaixes de troncos`
          : 'Aparato completo: experimente encaixes e construa a torre de vigia')
        : 'Derrube uma árvore, arraste o tronco e experimente delimitar um pátio (4 estruturas + 2 pedras + 1 corda)';
    }
    if (this.objectiveEl.textContent !== text) this.objectiveEl.textContent = text;
  }

  private showPopup(type: ResourceType): void {
    this.showTextPopup(`+1 ${META[type].label}`, type);
  }

  private showTextPopup(
    text: string,
    iconKey?: string,
    options?: { durationMs?: number; replaceKey?: string },
  ): void {
    if (!this.popupsEl) return;
    if (options?.replaceKey) {
      this.popupsEl
        .querySelectorAll(`[data-replace-key="${options.replaceKey}"]`)
        .forEach((old) => old.remove());
    }
    const el = document.createElement('div');
    el.className = 'popup';
    if (options?.replaceKey) el.dataset.replaceKey = options.replaceKey;
    if (iconKey) el.innerHTML = `${iconSvg(iconKey, 22)}<span></span>`;
    (el.lastElementChild ?? el).textContent = text;
    this.popupsEl.appendChild(el);
    while (this.popupsEl.children.length > 4) this.popupsEl.firstChild?.remove();
    window.setTimeout(() => el.remove(), options?.durationMs ?? 1700);
  }

  // --- Livro de receitas ----------------------------------------------------

  /** Abre o livro físico (completo) ou uma página solta recém-encontrada. */
  private openBook(pageSpot?: BookSpot): void {
    sounds.book(true);
    this.togglePanel(false);
    if (document.pointerLockElement) document.exitPointerLock();
    if (pageSpot) {
      this.bookView.open([buildLoosePage(pageSpot)], {
        loose: true, onPageChange: () => sounds.page(),
      });
    } else {
      this.bookView.open(buildBookPages(this.exploration.state.pagesTaken), {
        initialPage: this.bookPage,
        onPageChange: (page) => {
          sounds.page();
          this.bookPage = page;
          this.save();
        },
      });
    }
  }

  private closeBook(force = false): void {
    if (this.bookView.isOpen) sounds.book(false);
    this.bookView.close(force);
  }

  // --- Interação ----------------------------------------------------------

  private bindInput(): void {
    // Listeners morrem com a instância (v16): ilha antiga
    // descartada não responde input nem duplica toggles.
    const signal = this.abort.signal;
    this.bindMotorControls(signal);
    window.addEventListener('keydown', (e) => {
      if (!this.active) return;
      if (this.bookView.isOpen) {
        if (e.code === 'ArrowRight') this.bookView.turn(1);
        else if (e.code === 'ArrowLeft') this.bookView.turn(-1);
        else if (e.code === 'Escape') this.closeBook(true); // Esc guarda e volta ao jogo
        return;
      }
      if (e.repeat) return;
      // Modal aberto: E/F/1–5 não agem atrás do painel (v2);
      // M/Tab/Esc continuam fechando/trocando de painel.
      if (this.modalOpen && modalBlocksGameKey(e.code)) return;
      if (e.code === 'KeyE') {
        if (this.yardPlacementMode) this.confirmYardPlacement();
        // Segurar E também mantém o espeto sobre o fogo.
        else if (this.canRoastHold()) this.startRoastHold();
        else this.interact();
      }
      // Extrair combustível é outro botão (v4): F junto ao
      // tanque do navio enche o recipiente; o E fica só para
      // assumir/largar o leme, sem conflito no convés. Longe
      // do tanque, F continua abrindo o painel da fogueira.
      if (e.code === SHIP_FUEL_KEY && this.aimedShip !== null
        && !this.boatAboard) {
        this.interactShip(this.aimedShip);
      } else if (e.code === 'KeyF' && this.aimedCampfire && !this.placement) {
        this.openCampfirePanel(this.aimedCampfire);
      }
      // Âncora (Camada 7 · v7): G lança/recolhe no leme ou
      // sobre o convés; no celular é o botão ÂNCORA.
      if (e.code === 'KeyG' && (this.boatAboard || this.deckBoat)) {
        this.toggleAnchor();
      }
      // Vela do navio (Camada 7 · v8): T desenrola/enrola no
      // leme ou sobre o convés; no celular é o botão VELA.
      if (e.code === 'KeyT' && (this.boatAboard || this.deckBoat)) {
        this.toggleShipSail();
      }
      if (e.code === 'KeyM' || e.code === 'Tab') {
        e.preventDefault();
        this.togglePanel();
      }
      if (e.code === 'Escape') {
        // Esc (Camada 6 · v2): colocação cancela, modal fecha
        // (e o cursor trava de volta na mira); sem nada aberto,
        // abre o menu. Com pointer lock o navegador reserva o
        // Esc e o main abre o menu no pointerlockchange.
        if (this.yardPlacementMode || this.placement) {
          if (this.yardPlacementMode) this.cancelYardPlacement();
          if (this.placement) this.cancelCampfirePlacement();
        } else if (this.modalOpen) {
          this.closeCampfirePanel();
          this.togglePanel(false);
          this.closeBook(true);
        } else {
          this.onEscapeMenu?.();
        }
      }
      if (['Digit1', 'Digit2', 'Digit3', 'Digit4', 'Digit5'].includes(e.code)) {
        // Teclas 1–5 selecionam os espaços da barra (v7).
        if (!this.heldLog()) {
          this.selectHotbar(Number(e.code.slice(-1)) - 1, true);
        }
      }
    }, { signal });
    // Clique conforme o que está na mão (Camada 6 · v5):
    // espeto com comida pronta come, concha com água bebe,
    // ferramenta golpeia/usa no alvo dentro do alcance da mira
    // com animação sempre, mesmo no ar. O primeiro clique
    // também trava o mouse na mira (Player), sem perder a ação.
    // Botão de HUD/modal não usa — só o canvas do jogo.
    window.addEventListener('mousedown', (e) => {
      if (e.button !== 0 || this.bookView.isOpen) return;
      if (document.body.classList.contains('touch')) return;
      if (this.panelEl && !this.panelEl.classList.contains('hidden')) return;
      if (this.panelCampfire) return;
      if (this.yardPlacementMode) {
        if (document.pointerLockElement) this.confirmYardPlacement();
        return;
      }
      if (this.placement) {
        if (document.pointerLockElement) this.confirmCampfirePlacement();
        return;
      }
      if (e.target instanceof Element
        && e.target.closest('#motor-controls')) return;
      if (!document.pointerLockElement
        && !(e.target instanceof HTMLCanvasElement)) return;
      // Na câmera do veículo (v25) arrastar é orbitar a
      // embarcação — a mão está no leme, não golpeia.
      if (this.vehicleCameraActive) return;
      // Espeto assando: clique LONGO mantém sobre o fogo;
      // soltou, recua (mouseup). Comida pronta: clique come.
      this.useTool();
    }, { signal });
    // Scroll do mouse (v4/v25): na primeira pessoa troca a
    // ferramenta da mão; em terceira pessoa e na câmera do
    // veículo aproxima/afasta o zoom. Com modal/menu/livro
    // abertos, o scroll é deles — não troca nem zooma.
    window.addEventListener('wheel', (e) => {
      if (!this.active || this.bookView.isOpen || this.modalOpen) return;
      if (document.body.classList.contains('menu-open')) return;
      if (document.body.classList.contains('touch')) return;
      if (e.target instanceof Element
        && e.target.closest('#motor-controls')) return;
      if (this.cameraWheel?.(e.deltaY, e.deltaMode)) {
        e.preventDefault();
        return;
      }
      const result = wheelSteps(
        this.wheelAccumulated, e.deltaY, e.deltaMode,
      );
      this.wheelAccumulated = result.accumulated;
      if (result.steps === 0) return;
      e.preventDefault();
      const direction = result.steps > 0 ? 1 : -1;
      for (let i = 0; i < Math.abs(result.steps); i++) {
        this.cycleHand(direction as 1 | -1);
      }
    }, { signal, passive: false });
    window.addEventListener('mouseup', () => this.stopRoastHold(), { signal });
    window.addEventListener('blur', () => this.stopRoastHold(), { signal });
    window.addEventListener('keyup', (e) => {
      if (e.code === 'KeyE') this.stopRoastHold();
    }, { signal });
    if (this.collectBtn) {
      let lastCollectAt = 0;
      const collect = (e: Event) => {
        e.preventDefault();
        if (this.modalOpen
          || document.body.classList.contains('menu-open')) return;
        // touchstart + pointerdown do mesmo toque não podem
        // coletar/interagir duas vezes (v2).
        const nowMs = performance.now();
        if (nowMs - lastCollectAt < 350) return;
        lastCollectAt = nowMs;
        if (this.yardPlacementMode) this.confirmYardPlacement();
        // Botão ASSAR segurado = clique longo no celular.
        else if (this.canRoastHold()) this.startRoastHold();
        else this.interact();
      };
      this.collectBtn.addEventListener('touchstart', collect, { passive: false, signal });
      this.collectBtn.addEventListener('pointerdown', collect, { signal });
      const release = () => this.stopRoastHold();
      this.collectBtn.addEventListener('touchend', release, { signal });
      this.collectBtn.addEventListener('pointerup', release, { signal });
      this.collectBtn.addEventListener('pointerleave', release, { signal });
      this.collectBtn.addEventListener('pointercancel', release, { signal });
    }
    const anchorBtn = document.getElementById('btn-anchor');
    if (anchorBtn) {
      let lastAnchorAt = 0;
      const toggle = (e: Event) => {
        e.preventDefault();
        e.stopPropagation();
        if (this.modalOpen
          || document.body.classList.contains('menu-open')) return;
        const nowMs = performance.now();
        if (nowMs - lastAnchorAt < 350) return;
        lastAnchorAt = nowMs;
        this.toggleAnchor();
      };
      anchorBtn.addEventListener('touchstart', toggle, { passive: false, signal });
      anchorBtn.addEventListener('pointerdown', toggle, { signal });
    }
    const sailBtn = document.getElementById('btn-sail');
    if (sailBtn) {
      let lastSailAt = 0;
      const toggleSail = (e: Event) => {
        e.preventDefault();
        e.stopPropagation();
        if (this.modalOpen
          || document.body.classList.contains('menu-open')) return;
        const nowMs = performance.now();
        if (nowMs - lastSailAt < 350) return;
        lastSailAt = nowMs;
        this.toggleShipSail();
      };
      sailBtn.addEventListener('touchstart', toggleSail, { passive: false, signal });
      sailBtn.addEventListener('pointerdown', toggleSail, { signal });
    }
    if (this.useBtn) {
      let lastUseAt = 0;
      const use = (e: Event) => {
        e.preventDefault();
        if (this.modalOpen
          || document.body.classList.contains('menu-open')) return;
        // touchstart + pointerdown do mesmo toque não podem
        // beber/comer duas vezes.
        const nowMs = performance.now();
        if (nowMs - lastUseAt < 350) return;
        lastUseAt = nowMs;
        // Junto ao tanque do navio, o botão secundário é
        // ENCHER (v4, o F do desktop): extrair sem roubar o
        // botão grande, que continua LEME/EMBARCAR.
        if (this.aimedShip !== null && !this.boatAboard) {
          this.interactShip(this.aimedShip);
          return;
        }
        // Mesmo clique do desktop, conforme o que está na mão:
        // comer do espeto, beber da concha, assar segurando ou
        // golpear com a ferramenta.
        this.useTool();
      };
      this.useBtn.addEventListener('touchstart', use, { passive: false, signal });
      this.useBtn.addEventListener('pointerdown', use, { signal });
      const release = () => this.stopRoastHold();
      this.useBtn.addEventListener('touchend', release, { signal });
      this.useBtn.addEventListener('pointerup', release, { signal });
      this.useBtn.addEventListener('pointerleave', release, { signal });
      this.useBtn.addEventListener('pointercancel', release, { signal });
    }
    document.getElementById('btn-fuse')?.addEventListener('click', () => this.tryFuse(), { signal });
    document.getElementById('btn-craft-invent')?.addEventListener(
      'click', () => this.setCraftMode('inventar'), { signal },
    );
    document.getElementById('btn-craft-target')?.addEventListener(
      'click', () => this.setCraftMode('alvo'), { signal },
    );
    document.querySelectorAll('.backpack-tab').forEach((el) => {
      el.addEventListener('click', () => {
        this.setBackpackTab((el as HTMLElement).dataset.tab as typeof this.backpackTab);
      }, { signal });
    });
    document.getElementById('btn-book')?.addEventListener('click', () => this.openBook(), { signal });
    document.getElementById('death-respawn')?.addEventListener(
      'click', () => this.respawnFromDeath(), { signal },
    );
    if (this.resetBtn) {
      this.resetBtn.addEventListener('click', () => {
        if (!this.resetArmed) {
          this.resetArmed = true;
          this.resetBtn!.textContent = 'Tem certeza? Toque de novo';
          return;
        }
        this.resetAll();
        this.togglePanel(false);
      }, { signal });
    }
    document.getElementById('btn-close-backpack')?.addEventListener('click', () => this.togglePanel(false), { signal });
    document.getElementById('btn-close-campfire')?.addEventListener('click', () => this.closeCampfirePanel(), { signal });
    window.addEventListener('contextmenu', (e) => {
      if (this.yardPlacementMode) {
        e.preventDefault();
        this.cancelYardPlacement();
      }
      if (this.placement) {
        e.preventDefault();
        this.cancelCampfirePlacement();
      }
    }, { signal });
  }

  private resetAll(): void {
    this.inventory = emptyInventory();
    this.crafted = [];
    this.looseParts = [];
    this.discoveries.clear();
    this.equippedId = null;
    this.shellEquipped = false;
    this.hotbar = emptyHotbar();
    this.hotbarIndex = -1;
    this.heldItemId = null;
    this.shellAnim = null;
    this.fusionSelection = {};
    this.fusionMsg = '';
    this.craftMode = 'inventar';
    this.craftTarget = null;
    this.notebook = null;
    this.projects = [];
    this.completedSelections = {};
    this.aimedPress = null;
    this.placed = [];
    this.boatAboard = null;
    this.deckBoat = null;
    this.deckAnchor = null;
    this.savedPlayer = null;
    this.onBoatMode?.(false);
    this.fishing = null;
    this.fishingGroup.visible = false;
    this.skewerMeat = null;
    this.roastHold = false;
    this.roastAmount = 0;
    this.rebuildPlaced();
    this.closeBook(true);
    this.bookPage = 0;
    this.exploration.state = {
      bookTaken: false,
      pagesTaken: [],
      wreckComponents: fullWreckComponents(),
      cabinComponents: fullCabinComponents(),
    };
    this.exploration.refresh();
    for (const [index] of this.treeState) this.vegetation.setTreeFelled(index, false);
    this.treeState.clear();
    for (const [index] of this.rockState) this.vegetation.setRockFraction(index, 1);
    this.rockState.clear();
    this.setAimedRock(null);
    for (const item of this.items) {
      item.available = true;
      item.respawnAt = 0;
      item.portionPresent?.fill(true);
      item.portionRespawnAt?.fill(0);
      this.refreshInstance(item);
    }
    try {
      // Só o namespace do modo vigente é apagado.
      if (SAVE_KEY) window.localStorage.removeItem(SAVE_KEY);
      if (OLD_SAVE_KEY) window.localStorage.removeItem(OLD_SAVE_KEY);
      window.localStorage.removeItem(SHARED_SAVE_KEY);
      window.localStorage.removeItem(ISLAND_SAVE_KEYS.origem);
      window.localStorage.removeItem(ISLAND_SAVE_KEYS.vila);
      window.localStorage.setItem(ACTIVE_ISLAND_KEY, 'origem');
    } catch {
      // ignore
    }
    this.wildlife.reset();
    this.yard = null;
    this.heldLogId = null;
    this.aimedLog = null;
    this.cancelYardPlacement();
    this.logs = [];
    this.logNextId = 1;
    this.seedInitialLogs();
    this.logsSeeded = true;
    this.rebuildLogVisuals();
    this.rebuildYardVisual();
    this.setAimed(null);
    this.setAimedExtra(null);
    // Recomeçar no criativo já nasce liberado de novo.
    this.ensureCreativeUnlocks();
    this.refreshCounts();
    this.refreshHotbar();
    this.refreshHand();
    this.updateObjective();
    this.refreshPanel();
    if (CREATIVE_MODE) this.save();
  }

  // --- Mira unificada: recurso, exploração, árvore ou pedra do cenário --

  /** Resto coletável de uma pedra do cenário (fonte por tamanho). */
  private rockRemaining(index: number): number {
    const rock = this.vegetation.rockSpots[index];
    if (!rock) return 0;
    return this.rockState.get(index)?.remaining ?? rockYield(rock.scale);
  }

  /**
   * Requisito da pedra pelo tamanho: pequena à mão; média exige
   * ferramenta de impacto equipada (machado/martelo/picareta);
   * grande/matacão exige picareta. Devolve a pista do que falta.
   */
  private rockRequirement(index: number): { ok: boolean; hint: string } {
    const rock = this.vegetation.rockSpots[index];
    if (!rock) return { ok: false, hint: '' };
    const cls = rockClass(rock.scale);
    const tool = this.equipped()?.kind;
    if (cls === 'pequena') return { ok: true, hint: 'Coletar pedra' };
    if (cls === 'media') {
      const ok = tool !== undefined && IMPACT_KINDS.includes(tool);
      return {
        ok,
        hint: ok ? 'Quebrar pedra' : 'Pedra média — equipe uma ferramenta de impacto (machado ou martelo)',
      };
    }
    const ok = tool !== undefined && PICK_KINDS.includes(tool);
    return { ok, hint: ok ? 'Quebrar matacão' : 'Matacão — precisa de uma picareta' };
  }

  // --- Painel e gestos da fogueira -----------------------------------------

  private openCampfirePanel(pl: PlacedStructure): void {
    this.panelCampfire = pl;
    this.togglePanel(false);
    document.getElementById('campfire-panel')?.classList.remove('hidden');
    if (document.pointerLockElement) document.exitPointerLock();
    this.refreshCampfirePanel();
  }

  private closeCampfirePanel(): void {
    const wasOpen = this.panelCampfire !== null;
    this.panelCampfire = null;
    document.getElementById('campfire-panel')?.classList.add('hidden');
    if (wasOpen) this.notifyModalClosed();
  }

  private refreshCampfirePanel(): void {
    const pl = this.panelCampfire;
    const panel = document.getElementById('campfire-panel');
    if (!pl || !panel || panel.classList.contains('hidden')) return;
    if (!this.placed.includes(pl)) {
      this.closeCampfirePanel();
      return;
    }
    const kind = pl.kind as CampfireKind;
    const fire = pl.fire!;
    const title = document.getElementById('campfire-title');
    if (title) title.textContent = kind === 'fogueira_grande' ? 'Fogueira grande' : 'Fogueira';
    const stateEl = document.getElementById('campfire-state');
    if (stateEl) {
      stateEl.textContent = fire.state;
      stateEl.className = `cf-state ${fire.state}`;
    }
    const total = totalFuelSeconds(fire);
    const status = document.getElementById('campfire-status');
    if (status) {
      status.textContent = fire.state === 'acesa'
        ? `Queimando — combustível para mais ${formatBurnTime(total)}. Carne só assa no espeto segurado sobre o fogo ou pendurada no tripé.`
        : fire.state === 'apagada'
          ? `Armada e apagada, com combustível para ${formatBurnTime(total)}. Acenda por fricção com uma pedra segurada na mão.`
          : 'Só restam cinzas e as pedras da borda. Coloque combustível novo ou desmonte para recuperar as pedras.';
    }
    const fuelEl = document.getElementById('campfire-fuel');
    if (fuelEl) {
      fuelEl.innerHTML = '';
      for (const load of fire.fuel) {
        const chip = document.createElement('span');
        chip.className = 'cf-chip';
        chip.innerHTML = `${iconSvg(load.item, 18)}<span>${ITEM_META[load.item].label} · ${formatBurnTime(load.remaining)}</span>`;
        fuelEl.appendChild(chip);
      }
      const ashChip = document.createElement('span');
      ashChip.className = 'cf-chip';
      ashChip.innerHTML = `${iconSvg('cinza', 18)}<span>Cinzas · ${Math.floor(fire.ash)}</span>`;
      fuelEl.appendChild(ashChip);
      const stoneChip = document.createElement('span');
      stoneChip.className = 'cf-chip';
      stoneChip.innerHTML = `${iconSvg('pedra', 18)}<span>Pedras da borda · ${fire.stones}</span>`;
      fuelEl.appendChild(stoneChip);
      if (pl.tripe) {
        const tripeChip = document.createElement('span');
        tripeChip.className = 'cf-chip';
        const meat = pl.tripe.meat;
        const foodLabel = meat ? this.roastFoodLabel(meat) : 'comida';
        const meatLabel = !meat ? 'sem comida'
          : roastStage(meat) === 'pronta' ? `${foodLabel} pronto!`
            : roastStage(meat) === 'queimada' ? `${foodLabel} queimado`
              : roastStage(meat) === 'virar' ? `virando o ${foodLabel}…`
                : `${foodLabel} assando (${Math.round(roastProgress(meat) * 100)}%)`;
        tripeChip.innerHTML = `${iconSvg('tripe', 18)}<span>Tripé · ${meatLabel}</span>`;
        fuelEl.appendChild(tripeChip);
      }
    }

    const actions = document.getElementById('campfire-actions');
    if (actions) {
      actions.innerHTML = '';
      const addAction = (label: string, fn: () => void, disabled = false, danger = false) => {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.textContent = label;
        btn.disabled = disabled;
        if (danger) btn.className = 'danger';
        btn.addEventListener('click', fn);
        actions.appendChild(btn);
      };
      if (fire.state === 'apagada') {
        const holdingStone = this.heldItemId === 'pedra';
        addAction(
          total <= 0 ? 'Sem combustível para acender'
            : holdingStone
              ? `Acender por fricção com a pedra (${formatBurnTime(igniteSeconds(fire))})`
              : 'Segure uma pedra na mão para a fricção (arraste para a barra)',
          () => this.startFireGesture('acender', pl),
          total <= 0 || this.fireGesture !== null || !holdingStone,
        );
      }
      if (fire.state === 'acesa') {
        addAction('Abafar as brasas (apagar sem molhar)', () => this.startFireGesture('abafar', pl),
          this.fireGesture !== null);
      }
      // Tripé sobre a fogueira (armada ou acesa): pendurar, coletar,
      // retirar. Assar direto mirando a fogueira não existe mais.
      if (!pl.tripe && this.inventory.tripe > 0) {
        addAction('Montar tripé de churrasco sobre a fogueira', () => this.mountTripe(pl));
      }
      if (pl.tripe && !pl.tripe.meat && this.inventory.carne_crua > 0) {
        addAction('Pendurar 1 carne crua no tripé', () => this.hangTripeMeat(pl, 'carne'));
      }
      if (pl.tripe && !pl.tripe.meat && this.inventory.peixe > 0) {
        addAction('Pendurar 1 peixe cru no tripé', () => this.hangTripeMeat(pl, 'peixe'));
      }
      if (pl.tripe?.meat && (pl.tripe.meat.ready || pl.tripe.meat.burned)) {
        addAction(
          `Coletar ${ITEM_META[this.roastResultItem(pl.tripe.meat)].label.toLowerCase()} do tripé`,
          () => this.collectTripeMeat(pl),
        );
      }
      if (pl.tripe) {
        addAction('Retirar o tripé', () => this.removeTripe(pl));
      }
      if (collectableAsh(fire) > 0) {
        addAction(`Coletar cinzas (${collectableAsh(fire)})`, () => this.collectCampfireAsh(pl));
      }
      addAction(
        fire.state === 'acesa' ? 'Desmontar (abafa antes)' : 'Desmontar e recuperar',
        () => this.dismantleCampfire(pl), false, true,
      );
    }

    const addEl = document.getElementById('campfire-add');
    if (addEl) {
      addEl.innerHTML = '';
      let any = false;
      for (const id of ITEM_IDS) {
        if (!isFuel(id)) continue;
        const available = totalAvailable(this.inventory, this.looseParts, id);
        if (available <= 0) continue;
        any = true;
        const spec = fuelSpec(id)!;
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.innerHTML = `${iconSvg(id, 24)}<span>Colocar 1 ${ITEM_META[id].label.toLowerCase()} (${available} na mochila)</span>`
          + `<span class="cf-burn">+${formatBurnTime(spec.seconds)}</span>`;
        btn.addEventListener('click', () => this.addLooseFuel(pl, id));
        addEl.appendChild(btn);
      }
      // Combustível montado em ferramenta: o cabo/amarras queimam pelo
      // material; o que não queima (pedra, metal) volta para a mochila.
      for (const tool of [...this.crafted]) {
        const fuelParts = tool.parts.filter((part) => isFuel(part.item));
        if (fuelParts.length === 0) continue;
        any = true;
        const burn = fuelParts.reduce(
          (sum, part) => sum + (fuelSpec(part.item)?.seconds ?? 0) * part.qty * Math.max(0.05, part.condition), 0,
        );
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.innerHTML = `${iconSvg(tool.kind, 24)}<span>Queimar ${toolDisplayName(tool)} `
          + `(${Math.round(toolIntegrity(tool) * 100)}%) — partes que não queimam voltam</span>`
          + `<span class="cf-burn">+${formatBurnTime(burn)}</span>`;
        btn.addEventListener('click', () => this.addToolAsFuel(pl, tool));
        addEl.appendChild(btn);
      }
      if (!any) {
        const empty = document.createElement('div');
        empty.className = 'cf-note';
        empty.textContent = 'Nada combustível na mochila. Galho, madeira, corda, tecido, fibra — até o cabo de uma ferramenta velha serve.';
        addEl.appendChild(empty);
      }
    }
    const note = document.getElementById('campfire-note');
    if (note) {
      note.textContent = 'Abafar espalha e cobre as brasas sem molhar: apaga preservando o combustível que não queimou, '
        + 'para reacender depois. Carne assa no espeto de galho segurado sobre o fogo ou pendurada no tripé, por lados; '
        + 'esquecer no fogo queima. O que queima até o fim vira cinza coletável; as pedras da borda sempre voltam ao desmontar.';
    }
  }

  private afterCampfireChange(pl: PlacedStructure): void {
    const visual = this.fireVisuals.get(pl);
    if (visual) this.refreshCampfireFuel(pl, visual);
    this.refreshCounts();
    this.refreshPanel();
    this.refreshPrompt();
    this.refreshCampfirePanel();
    this.save();
  }

  private addLooseFuel(pl: PlacedStructure, id: ItemId): void {
    const units = allocateConsumption(this.inventory, this.looseParts, { [id]: 1 });
    if (units.length === 0) return;
    const unit = units[0];
    const load = makeFuelLoad(id, 1, unit.condition, unit.origin);
    if (load) pl.fire = addFuel(pl.fire!, load);
    sounds.fuel(pl);
    this.showTextPopup(
      `${ITEM_META[id].label} no fogo (+${formatBurnTime(fuelSpec(id)?.seconds ?? 0)})`, id,
    );
    this.afterCampfireChange(pl);
  }

  private addToolAsFuel(pl: PlacedStructure, tool: CraftedItem): void {
    const index = this.crafted.indexOf(tool);
    if (index < 0) return;
    this.crafted.splice(index, 1);
    if (this.equippedId === tool.id) this.equippedId = null;
    const returned: string[] = [];
    for (const part of tool.parts) {
      if (isFuel(part.item)) {
        const load = makeFuelLoad(part.item, part.qty, part.condition, part.origin);
        if (load) pl.fire = addFuel(pl.fire!, load);
      } else {
        returnPart(this.inventory, this.looseParts, part.item, part.qty,
          part.condition, part.origin, part.trait, part.wearFactor);
        returned.push(`${part.qty}× ${ITEM_META[part.item].label.toLowerCase()}`);
      }
    }
    sounds.fuel(pl);
    this.refreshHand();
    this.showTextPopup(
      returned.length > 0
        ? `${toolDisplayName(tool)} no fogo — voltou: ${returned.join(', ')}`
        : `${toolDisplayName(tool)} inteiro no fogo`,
      tool.kind,
    );
    this.afterCampfireChange(pl);
  }

  private collectCampfireAsh(pl: PlacedStructure): void {
    const result = collectAsh(pl.fire!);
    if (result.gained <= 0) return;
    pl.fire = result.fire;
    sounds.ash(pl);
    this.inventory.cinza += result.gained;
    this.showTextPopup(`+${result.gained} cinza${result.gained > 1 ? 's' : ''}`, 'cinza');
    this.afterCampfireChange(pl);
  }

  private dismantleCampfire(pl: PlacedStructure): void {
    sounds.dismantle();
    let fire = pl.fire!;
    if (fire.state === 'acesa') fire = smotherCampfire(fire);
    const returns = dismantleReturns(fire);
    this.inventory.pedra += returns.stones;
    if (returns.ash > 0) this.inventory.cinza += returns.ash;
    const recovered: string[] = [`${returns.stones} pedras`];
    if (returns.ash > 0) recovered.push(`${returns.ash} cinza${returns.ash > 1 ? 's' : ''}`);
    for (const part of returns.fuel) {
      returnPart(this.inventory, this.looseParts, part.item, part.qty, part.condition,
        part.origin ?? ITEM_META[part.item].label.toLowerCase());
      recovered.push(`${part.qty}× ${ITEM_META[part.item].label.toLowerCase()}`);
    }
    if (pl.tripe) {
      this.inventory.tripe++;
      recovered.push('tripé');
      if (pl.tripe.meat) {
        const meatItem = this.roastResultItem(pl.tripe.meat);
        this.inventory[meatItem]++;
        recovered.push(ITEM_META[meatItem].label.toLowerCase());
      }
    }
    this.placed = this.placed.filter((other) => other !== pl);
    if (this.aimedCampfire === pl) this.aimedCampfire = null;
    this.closeCampfirePanel();
    this.rebuildPlaced();
    this.showTextPopup(`Fogueira desmontada — recuperou ${recovered.join(', ')}`, pl.kind);
    this.refreshCounts();
    this.refreshPanel();
    this.refreshPrompt();
    this.save();
  }

  /** Chuva caindo neste ponto: só sob nuvem densa (v9). */
  private rainHere(x: number, z: number): number {
    return this.rainAt ? this.rainAt(x, z) : this.weatherRain;
  }

  private startFireGesture(kind: 'acender' | 'abafar', pl: PlacedStructure): void {
    if (this.fireGesture) return;
    // Fricção com pedra na mão (regra do Thiago, v7): sem pedra
    // segurada num espaço da barra, não acende — orienta e para.
    if (kind === 'acender' && this.heldItemId !== 'pedra') {
      sounds.swing();
      this.showTextPopup(
        this.total('pedra') > 0
          ? 'Segure uma pedra na mão para a fricção — arraste a pedra para a barra (M)'
          : 'Precisa de uma pedra na mão para a fricção',
        'pedra',
      );
      return;
    }
    const duration = kind === 'acender'
      ? igniteSeconds(pl.fire!) * (1 + this.rainHere(pl.x, pl.z) * 1.4) : 1.6;
    if (!Number.isFinite(duration)) return;
    this.fireGesture = { kind, fire: pl, t: 0, duration };
    const progress = document.getElementById('campfire-progress');
    if (progress) progress.style.display = 'block';
    this.refreshCampfirePanel();
  }

  private finishFireGesture(): void {
    const gesture = this.fireGesture;
    if (!gesture) return;
    this.fireGesture = null;
    const progress = document.getElementById('campfire-progress');
    if (progress) progress.style.display = 'none';
    const pl = gesture.fire;
    if (!this.placed.includes(pl)) return;
    if (gesture.kind === 'acender' && this.rainHere(pl.x, pl.z) > 0.78) {
      sounds.rainOnFire(pl);
      this.showTextPopup(
        'Chuva forte demais para acender por fricção agora', pl.kind,
      );
    } else if (gesture.kind === 'acender') {
      sounds.ignite(pl);
      pl.fire = igniteCampfire(pl.fire!);
      this.showTextPopup('O fogo pegou!', pl.kind);
      if (this.objectiveEl) {
        this.objectiveEl.textContent = 'Fogueira acesa — asse carne, alimente o fogo, abafe para guardar';
      }
    } else {
      sounds.smother(pl);
      pl.fire = smotherCampfire(pl.fire!);
      this.showTextPopup(
        pl.fire.state === 'cinzas'
          ? 'Abafou — só restaram cinzas'
          : 'Abafou as brasas — o resto do combustível ficou guardado',
        pl.kind,
      );
    }
    this.afterCampfireChange(pl);
  }

  // --- Assar de verdade: espeto segurado + tripé --------------------------

  /** Próxima comida crua para assar: carne primeiro, peixe depois. */
  private nextRoastFood(
    prefer?: RoastFood,
  ): { item: 'carne_crua' | 'peixe'; food: RoastFood; label: string } | null {
    const meat = this.inventory.carne_crua > 0
      ? { item: 'carne_crua' as const, food: 'carne' as const, label: 'carne crua' }
      : null;
    const fish = this.inventory.peixe > 0
      ? { item: 'peixe' as const, food: 'peixe' as const, label: 'peixe cru' }
      : null;
    if (prefer === 'peixe') return fish ?? meat;
    if (prefer === 'carne') return meat ?? fish;
    return meat ?? fish;
  }

  private hasRawFood(): boolean {
    return this.inventory.carne_crua > 0 || this.inventory.peixe > 0;
  }

  /** Item que volta do assado, conforme comida e ponto. */
  private roastResultItem(roast: RoastState): ItemId {
    if (roast.burned) return 'carne_queimada';
    if (roast.food === 'peixe') return roast.ready ? 'peixe_assado' : 'peixe';
    return roast.ready ? 'carne_assada' : 'carne_crua';
  }

  private roastFoodLabel(roast: RoastState): string {
    return roast.food === 'peixe' ? 'peixe' : 'carne';
  }

  /** Espeto equipado com carne espetada nele. */
  private skewerReady(): boolean {
    const tool = this.equipped();
    return tool?.kind === 'espeto' && this.skewerMeat?.toolId === tool.id;
  }

  /** Dá para manter assando agora (espeto com carne + fogo aceso mirado). */
  private canRoastHold(): boolean {
    return this.skewerReady()
      && !this.skewerMeat!.roast.ready && !this.skewerMeat!.roast.burned
      && this.aimedCampfire?.fire?.state === 'acesa';
  }

  private startRoastHold(): void {
    if (this.roastHold || !this.canRoastHold()) return;
    // Soltar e apertar de novo com o lado assado VIRA a carne.
    const flip = flipRoast(this.skewerMeat!.roast);
    if (flip.flipped) {
      sounds.roastFlip(this.aimedCampfire ?? undefined);
      this.skewerMeat!.roast = flip.state;
      this.showTextPopup(`Virou o ${this.roastFoodLabel(this.skewerMeat!.roast)} no espeto`, 'espeto');
      this.save();
    }
    this.roastHold = true;
    this.refreshPrompt();
  }

  private stopRoastHold(): void {
    if (!this.roastHold) return;
    this.roastHold = false;
    this.refreshPrompt();
  }

  /**
   * Comer direto do espeto (v5): clique com comida pronta (ou
   * queimada) leva o espeto à boca; a carne some na mordida, no
   * meio do gesto, com o som de comer do evento. E mirando a
   * fogueira continua coletando para a mochila.
   */
  private eatSkewerMeat(): void {
    if (!this.skewerReady() || this.skewerEatAnim) return;
    const roast = this.skewerMeat!.roast;
    if (!roast.ready && !roast.burned) return;
    this.stopRoastHold();
    this.skewerEatAnim = { t: 0, consumed: false };
    this.refreshPrompt();
  }

  /** Orientação curta do espeto, sem virar dica de receita. */
  private skewerHint(): void {
    if (this.skewerReady() && this.skewerMeat!.roast.ready) {
      this.showTextPopup(`${ITEM_META[this.roastResultItem(this.skewerMeat!.roast)].label} no espeto — clique para comer, E na fogueira coleta`, this.roastResultItem(this.skewerMeat!.roast));
    } else if (this.skewerReady() && this.skewerMeat!.roast.burned) {
      this.showTextPopup('Queimou no espeto — clique para comer assim mesmo, E na fogueira tira', 'carne_queimada');
    } else if (this.skewerReady()) {
      this.showTextPopup('Segure o clique sobre a fogueira acesa para assar', 'espeto');
    } else if (this.hasRawFood()) {
      this.showTextPopup('Mire a fogueira acesa e espete a comida crua', 'espeto');
    } else {
      this.showTextPopup('Espeto pronto para carne ou peixe cru', 'espeto');
    }
  }

  private loadSkewerMeat(prefer?: RoastFood): void {
    const tool = this.equipped();
    const next = this.nextRoastFood(prefer);
    if (tool?.kind !== 'espeto' || this.skewerMeat || !next) return;
    this.inventory[next.item]--;
    sounds.skewerMeat(this.aimedCampfire ?? undefined);
    this.skewerMeat = { toolId: tool.id, roast: newRoast('espeto', next.food) };
    this.skewerFlipAngle = 0;
    this.showTextPopup(
      `${next.food === 'peixe' ? 'Peixe' : 'Carne'} espetado — segure o clique sobre o fogo para assar`,
      next.item,
    );
    this.refreshCounts(next.item);
    this.refreshHand();
    this.refreshPrompt();
    this.save();
  }

  private collectSkewerMeat(): void {
    if (!this.skewerMeat) return;
    const roast = this.skewerMeat.roast;
    if (!roast.ready && !roast.burned) return;
    this.skewerMeat = null;
    this.stopRoastHold();
    const item = this.roastResultItem(roast);
    if (!roast.burned) this.discoveries.add(item);
    this.gainItem(item, 1);
    this.refreshHand();
    this.refreshPrompt();
    this.save();
  }

  private mountTripe(pl: PlacedStructure): void {
    if (pl.tripe || this.inventory.tripe <= 0) return;
    sounds.place(pl);
    this.inventory.tripe--;
    pl.tripe = { meat: null };
    this.rebuildPlaced();
    this.showTextPopup('Tripé montado sobre a fogueira — pendure carne ou peixe', 'tripe');
    this.refreshCounts('tripe');
    this.refreshPanel();
    this.refreshPrompt();
    this.refreshCampfirePanel();
    this.save();
  }

  private hangTripeMeat(pl: PlacedStructure, prefer?: RoastFood): void {
    const next = this.nextRoastFood(prefer);
    if (!pl.tripe || pl.tripe.meat || !next) return;
    this.inventory[next.item]--;
    sounds.skewerMeat(pl);
    pl.tripe.meat = newRoast('tripe', next.food);
    this.rebuildPlaced();
    this.showTextPopup(
      pl.fire?.state === 'acesa'
        ? `${next.food === 'peixe' ? 'Peixe' : 'Carne'} pendurado — assa sozinho, vira sozinho`
        : `${next.food === 'peixe' ? 'Peixe' : 'Carne'} pendurado — acenda o fogo para assar`,
      'tripe',
    );
    this.refreshCounts(next.item);
    this.refreshPrompt();
    this.refreshCampfirePanel();
    this.save();
  }

  private collectTripeMeat(pl: PlacedStructure): void {
    const meat = pl.tripe?.meat;
    if (!meat || (!meat.ready && !meat.burned)) return;
    pl.tripe!.meat = null;
    this.rebuildPlaced();
    const item = this.roastResultItem(meat);
    if (!meat.burned) this.discoveries.add(item);
    this.gainItem(item, 1);
    this.refreshPrompt();
    this.refreshCampfirePanel();
    this.save();
  }

  private removeTripe(pl: PlacedStructure): void {
    if (!pl.tripe) return;
    const meat = pl.tripe.meat;
    pl.tripe = undefined;
    this.inventory.tripe++;
    if (meat) {
      const item = this.roastResultItem(meat);
      this.inventory[item]++;
    }
    this.rebuildPlaced();
    this.showTextPopup('Tripé retirado e guardado', 'tripe');
    this.refreshCounts();
    this.refreshPanel();
    this.refreshPrompt();
    this.refreshCampfirePanel();
    this.save();
  }

  /**
   * Prompt/botão da fogueira mirada: assado manda (coletar,
   * espetar, pendurar, segurar), depois acender/cinzas/painel.
   * Orienta a ação sem ensinar receita — receita é do livro.
   */
  private campfirePrompt(pl: PlacedStructure): { label: string; button: string } {
    const fire = pl.fire!;
    const tripeMeat = pl.tripe?.meat;
    if (tripeMeat?.ready) {
      return { label: `Coletar ${ITEM_META[this.roastResultItem(tripeMeat)].label.toLowerCase()} do tripé (F — fogueira)`, button: 'COLETAR' };
    }
    if (tripeMeat?.burned) {
      return { label: 'Coletar comida queimada do tripé (F — fogueira)', button: 'COLETAR' };
    }
    if (this.skewerReady() && this.skewerMeat!.roast.ready) {
      return { label: `Clique comer ${ITEM_META[this.roastResultItem(this.skewerMeat!.roast)].label.toLowerCase()} do espeto · E coletar (F — fogueira)`, button: 'COLETAR' };
    }
    if (this.skewerReady() && this.skewerMeat!.roast.burned) {
      return { label: 'Clique comer a comida queimada do espeto · E tirar (F — fogueira)', button: 'COLETAR' };
    }
    if (this.roastHold && this.skewerMeat) {
      const roast = this.skewerMeat.roast;
      const stage = roastStage(roast);
      return {
        label: stage === 'virar'
          ? 'Lado assado — solte e aperte de novo para virar (segurar além queima)'
          : `Assando no espeto, lado ${roast.side + 1} (${Math.round(roastProgress(roast) * 100)}%) — segure para manter`,
        button: 'ASSAR',
      };
    }
    if (this.canRoastHold()) {
      const stage = roastStage(this.skewerMeat!.roast);
      return {
        label: stage === 'virar'
          ? 'Segure o clique para virar e assar o outro lado (F — fogueira)'
          : 'Segure o clique para assar no espeto (F — fogueira)',
        button: 'ASSAR',
      };
    }
    if (fire.state === 'acesa' && this.equipped()?.kind === 'espeto'
      && !this.skewerMeat && this.hasRawFood()) {
      return { label: `Espetar 1 ${this.nextRoastFood()!.label} (F — fogueira)`, button: 'ESPETAR' };
    }
    if (pl.tripe && !tripeMeat && this.hasRawFood()) {
      return { label: `Pendurar 1 ${this.nextRoastFood()!.label} no tripé (F — fogueira)`, button: 'PENDURAR' };
    }
    if (tripeMeat) {
      return {
        label: fire.state === 'acesa'
          ? `${this.roastFoodLabel(tripeMeat)} assando no tripé (${Math.round(roastProgress(tripeMeat) * 100)}%) — vira sozinho (F — fogueira)`
          : `${this.roastFoodLabel(tripeMeat)} pendurado no tripé — acenda o fogo para assar (F — fogueira)`, 
        button: 'FOGUEIRA',
      };
    }
    if (fire.state === 'acesa' && this.hasRawFood()
      && this.equipped()?.kind !== 'espeto' && !pl.tripe) {
      return {
        label: 'Comida crua não assa solta no fogo (F — fogueira)',
        button: 'FOGUEIRA',
      };
    }
    if (fire.state === 'apagada') {
      if (totalFuelSeconds(fire) <= 0) {
        return { label: 'Fogueira sem combustível (F — colocar combustível)', button: 'FOGUEIRA' };
      }
      return this.heldItemId === 'pedra'
        ? { label: 'Clique/E acender por fricção com a pedra (F — combustível e ações)', button: 'ACENDER' }
        : { label: 'Segure uma pedra na mão para acender por fricção — arraste a pedra para a barra (M)', button: 'FOGUEIRA' };
    }
    if (fire.state === 'cinzas') {
      return collectableAsh(fire) > 0
        ? { label: 'Coletar cinzas (F — fogueira)', button: 'COLETAR' }
        : { label: 'Cinzas e pedras (F — fogueira)', button: 'FOGUEIRA' };
    }
    return {
      label: `Fogueira acesa — combustível para ${formatBurnTime(totalFuelSeconds(fire))} (F — ações)`,
      button: 'FOGUEIRA',
    };
  }

  private refreshPrompt(): void {
    this.refreshAnchorButton();
    this.refreshSailButton();
    const touch = document.body.classList.contains('touch');
    let label: string | null = null;
    // Clique golpeia, E interage/coletas (Camada 6 · v2): o
    // prompt nomeia o gesto certo de cada alvo.
    let action: 'E' | 'Clique' | 'Clique ou E' | 'nenhum' = 'E';
    let interactable = true;
    if (this.yardPlacementMode) {
      label = this.yardPlacementMode.valid
        ? `Colocar o pátio do aparato aqui (${this.yardPlacementMode.reason.toLowerCase()})`
        : this.yardPlacementMode.reason;
    }
    else if (this.placement) {
      label = this.placement.valid
        ? `Armar a fogueira aqui (${this.placement.reason.toLowerCase()})`
        : this.placement.reason;
    }
    // Clique conforme a mão (v5/v7): comida pronta no espeto,
    // comida na mão e água na concha mandam no clique,
    // indiferente de onde a mira aponta — o prompt nomeia
    // comer/beber mesmo mirando alvo, barco ou fogueira.
    else if (this.currentHandUse() === 'comer-espeto'
      && !this.aimedCampfire) {
      action = 'Clique';
      interactable = false;
      label = `comer ${ITEM_META[this.roastResultItem(this.skewerMeat!.roast)].label.toLowerCase()} do espeto`;
    }
    else if (this.currentHandUse() === 'comer-item' && this.heldItemId) {
      action = 'Clique';
      interactable = false;
      label = `comer ${ITEM_META[this.heldItemId].label.toLowerCase()} da mão`;
    }
    else if (this.currentHandUse() === 'beber-concha'
      && !this.aimedCampfire) {
      action = 'Clique';
      interactable = false;
      label = 'beber a água da concha';
    }
    else if (this.boatAboard) {
      action = 'nenhum';
      label = this.boatAboard.kind === 'navio'
        ? `Navio (${this.shipTankLabel(this.boatAboard)}; vela ${this.boatAboard.boat?.sail?.open ? 'desenrolada' : 'enrolada'}) — alavanca acelera sozinho, timão vira, FREIO segura, T ${this.boatAboard.boat?.sail?.open ? 'enrola' : 'desenrola'} a vela, E larga o leme sobre o convés, G ${this.boatAboard.boat?.anchor?.down ? 'recolhe' : 'lança'} a âncora`
        : this.boatAboard.kind === 'barco_motor'
        ? `Motor (${this.motorTankLabel(this.boatAboard)}) — alavanca acelera sozinho, timão vira, FREIO segura, E larga o leme`
        : this.boatAboard.kind === 'jangada'
          ? 'Jangada a vela — W avança, A/D vira, S freia, E larga o leme'
          : this.boatAboard.boat?.grounded
            ? 'Barco encalhado — S rema para trás, E larga o leme'
            : 'Remando — W rema, A/D vira, S freia, E larga o leme';
    }
    else if (this.deckBoat) {
      if (this.aimedShip !== null
        && this.deckBoat.kind === 'navio'
        && this.deckBoat.shipIndex === this.aimedShip) {
        // Perto do tanque os dois gestos aparecem nomeados:
        // F/ENCHER extrai, E assume o leme (v4).
        action = 'nenhum';
        label = `${this.shipPrompt(this.aimedShip).label}; E volta ao leme`;
      } else {
        const sailHint = this.deckBoat.kind === 'navio'
          ? `, T ${this.deckBoat.boat?.sail?.open ? 'enrola' : 'desenrola'} a vela` : '';
        label = Math.abs(this.deckBoat.boat?.speed ?? 0) > 0.35
          ? `Sobre o convés — a embarcação segue andando; E volta ao leme${sailHint}, G ${this.deckBoat.boat?.anchor?.down ? 'recolhe' : 'lança'} a âncora, pule ou saia pela borda`
          : `Sobre o convés — ande livre; E volta ao leme${sailHint}, G ${this.deckBoat.boat?.anchor?.down ? 'recolhe' : 'lança'} a âncora, pule ou saia pela borda`;
      }
    }
    else if (this.fishing?.state === 'beliscando') {
      action = 'nenhum';
      label = 'Beliscou! Clique para fisgar';
    }
    else if (this.fishing) {
      action = 'nenhum';
      label = 'Esperando beliscar… clique recolhe a linha';
    }
    else if (this.aimedBoat) {
      label = this.aimedBoat.boat?.sinking?.wrecked
        ? this.boatSalvagePrompt(this.aimedBoat)
        : (this.aimedBoat.boat?.sinking?.flood ?? 0) > 0.02
          ? `Embarcar — vazando e alagando (${Math.round(
            (this.aimedBoat.boat!.sinking!.flood) * 100,
          )}%)`
          : this.aimedBoat.kind === 'navio'
        ? `Subir no navio e ir ao leme (${this.shipTankLabel(this.aimedBoat)}) — ou ande do píer para o convés${this.aimedShip !== null ? '; F enche o recipiente no tanque' : ''}`
          : this.aimedBoat.kind === 'barco_motor'
        ? `Embarcar no barco a motor (${this.motorTankLabel(this.aimedBoat)})`
        : this.aimedBoat.kind === 'jangada'
          ? 'Embarcar na jangada com vela' : 'Embarcar no barco';
    }
    else if (this.aimedPress) label = this.pressPrompt(this.aimedPress).label;
    else if (this.aimedDistiller) label = this.distillerPrompt(this.aimedDistiller).label;
    else if (this.aimedShip !== null) {
      label = `Subir no navio e ir ao leme; ${this.shipPrompt(this.aimedShip).label}`;
    }
    else if (this.aimedNpc !== null) {
      // Nome não aparece antes de conhecer (v12): o prompt só
      // oferece perguntar; conhecido, conversa pelo nome.
      const def = NPC_DEFINITIONS[this.aimedNpc];
      label = this.knownNpcs.has(def.id)
        ? `Conversar com ${def.name}`
        : 'Perguntar o nome';
    }
    else if (this.aimedLamp) {
      label = this.aimedLamp.lamp?.hung
        ? 'Recolher o lampião pendurado' : 'Recolher o lampião';
    }
    else if (this.heldLog()) label = this.heldPrompt().label;
    else if (this.aimedLog) label = this.logPrompt(this.aimedLog).label;
    else if (this.aimedLayer4) label = this.aimedLayer4.label;
    else if (this.aimedRubble) {
      label = this.aimedRubble.kind === 'mesa'
        ? 'Coletar escombros da mesa desabada'
        : this.aimedRubble.kind === 'prensa_papel'
          ? 'Coletar escombros da prensa desabada'
          : this.aimedRubble.kind === 'destilador'
            ? 'Coletar escombros do destilador desabado'
          : this.aimedRubble.kind === 'torre_vigia'
            ? 'Coletar escombros da torre desabada'
            : 'Coletar escombros do abrigo desabado';
    }
    else if (this.equipped()
      && this.wildlife.rootAimLabel(
        this.lastPlayerPos, this.lastCamDir,
        this.equipped()!.kind, this.equipped()!.quality,
      )) {
      action = 'Clique';
      interactable = false;
      label = this.wildlife.rootAimLabel(
        this.lastPlayerPos, this.lastCamDir,
        this.equipped()!.kind, this.equipped()!.quality,
      );
    }
    else if (this.aimed) {
      const tool = this.equipped();
      const target: ToolTargetKind = this.aimed.type === 'pedra' ? 'pedra'
        : this.aimed.type === 'concha' ? 'concha'
          : this.aimed.type === 'galho' || this.aimed.type === 'galho_seco'
            || this.aimed.type === 'bambu' ? 'galho' : 'fibra';
      action = tool && toolApplicability(tool.kind, target).yields
        && (isSource(this.aimed.type) || target === 'galho')
        ? 'Clique ou E' : 'E';
      label = `Coletar ${META[this.aimed.type].label.toLowerCase()}`;
    }
    else if (this.aimedExtra) {
      const toolTarget = this.aimedExtra.id.startsWith('naufragio-')
        || this.aimedExtra.id.startsWith('cabana-');
      action = toolTarget ? 'Clique' : 'E';
      interactable = !toolTarget;
      label = this.aimedExtra.labelFor
        ? this.aimedExtra.labelFor(this.equipped()?.kind ?? null)
        : this.aimedExtra.label;
    } else if (this.aimedRock !== null) {
      const rock = this.vegetation.rockSpots[this.aimedRock];
      const small = rockClass(rock.scale) === 'pequena';
      action = small ? 'E' : 'Clique';
      interactable = small;
      label = this.rockRequirement(this.aimedRock).hint;
    }
    else if (this.aimedTree !== null) {
      const cut = CUT_KINDS.includes(this.equipped()?.kind ?? 'pa');
      // Clique corta; E raspa a resina do tronco (Camada 7).
      action = cut ? 'Clique ou E' : 'Clique';
      interactable = cut;
      label = AXE_KINDS.includes(this.equipped()?.kind ?? 'adaga')
        ? 'Cortar árvore com o machado — E raspa resina do tronco'
        : cut
          ? 'Cortar galho fresco da árvore — E raspa resina do tronco'
          : 'Árvore — machado corta o tronco, corte tira o galho fresco e raspa resina';
    }
    else if (this.aimedCampfire) label = this.campfirePrompt(this.aimedCampfire).label;
    else if (this.aimedWell && !this.aimedAnimalLabel) {
      label = this.inventory.concha > 0 && this.survival.thirst >= 72
        ? 'Encher a concha no poço (água doce)'
        : 'Beber água doce do poço';
    }
    else if (this.equipped() && !this.aimedAnimalLabel) {
      const tool = this.equipped()!;
      label = this.wildlife.digLabel(
        this.lastPlayerPos, this.lastCamDir, tool.kind, tool.quality,
      );
      if (label) {
        action = 'Clique';
        interactable = false;
      }
    }
    else if (this.waterAction === 'encher-chuva' && !this.aimedAnimalLabel) label = 'Encher a concha na chuva (água doce)';
    else if (this.waterAction === 'encher' && !this.aimedAnimalLabel) label = 'Encher a concha com água do mar';
    else if (this.waterAction === 'beber' && !this.aimedAnimalLabel) label = 'Beber a água da concha';
    // Bicho vivo mirado: nome com dono e, quando ele aceita,
    // gesto calmo no E/botão (v24) — carinho/conversa/
    // aproximação, nunca comando. Sem gesto, só o nome.
    const animalLabel = !label ? this.aimedAnimalLabel : null;
    if (animalLabel && !label) {
      if (this.aimedAnimalInteractable && this.aimedAnimalPrompt) {
        label = this.aimedAnimalPrompt;
        action = 'E';
        interactable = true;
      } else {
        action = 'Clique';
        interactable = false;
      }
    }
    if (this.promptEl) {
      // Desktop: clique também usa a ferramenta — o prompt diz isso
      // (o Thiago não achou o botão de usar no desktop). Com
      // ferramenta equipada e sem alvo, o prompt ensina o golpe.
      const tool = this.equipped();
      if (tool?.kind === 'tocha' && tool.lit && this.aimedAnimalLabel) {
        action = 'Clique';
        interactable = false;
        label = `queimar ${this.aimedAnimalLabel.toLowerCase()} com a tocha`;
      } else if (tool?.kind === 'tocha' && tool.lit && this.aimedFireCache
        && !this.aimedFireCache.consumed) {
        action = 'Clique';
        label = `colocar fogo: ${this.aimedFireCache.label.toLowerCase()}`;
      } else if (!label && !animalLabel && tool && !touch) {
        action = 'Clique';
        interactable = false;
        label = tool.kind === 'espeto'
          ? 'usar o espeto'
          : `golpear com ${toolDisplayName(tool).toLowerCase()}`;
      }
      if (label || animalLabel) {
        const rawShown = animalLabel && !label ? animalLabel : label!;
        const shown = touch ? touchPromptLabel(rawShown) : rawShown;
        const text = (this.placement && !this.placement.valid)
          || (this.yardPlacementMode && !this.yardPlacementMode.valid)
          || touch || action === 'nenhum'
          ? shown
          : `${action} — ${shown}`;
        if (this.promptEl.textContent !== text) this.promptEl.textContent = text;
        this.promptEl.classList.add('visible');
      } else {
        this.promptEl.classList.remove('visible');
      }
    }
    this.collectBtn?.classList.toggle(
      'visible', label !== null && interactable,
    );
    if (this.collectBtn) {
      const rockCls = this.aimedRock !== null
        ? rockClass(this.vegetation.rockSpots[this.aimedRock].scale)
        : null;
      const btnText = this.boatAboard
        ? 'CONVÉS'
        : this.deckBoat
          ? 'LEME'
        : this.fishing?.state === 'beliscando'
          ? 'FISGAR'
          : this.aimedBoat
            ? (this.aimedBoat.boat?.sinking?.wrecked
              ? 'DESMONTAR' : 'EMBARCAR')
            : this.aimedAnimalInteractable && this.aimedAnimalPrompt
              ? (this.aimedAnimalPrompt.startsWith('Conversar')
                ? 'CONVERSAR'
                : this.aimedAnimalPrompt.startsWith('Fazer carinho')
                  ? 'CARINHO' : 'APROXIMAR')
            : this.aimedNpc !== null && this.aimedShip === null
              ? 'CONVERSAR'
            : this.aimedLamp
              ? 'RECOLHER'
              : this.aimedPress
                ? this.pressPrompt(this.aimedPress).button
              : this.aimedDistiller
                ? this.distillerPrompt(this.aimedDistiller).button
              : this.aimedShip !== null
                ? 'EMBARCAR'
              : this.yardPlacementMode
        ? 'COLOCAR'
        : this.heldLog()
          ? this.heldPrompt().button
          : this.aimedLog
            ? this.logPrompt(this.aimedLog).button
        : this.placement
        ? 'ARMAR'
        : this.aimedLayer4
        ? (this.aimedLayer4.button ?? 'PEGAR')
        : this.aimedCampfire
          ? this.campfirePrompt(this.aimedCampfire).button
          : this.aimedRubble
            ? 'COLETAR'
          : this.equipped()
            && this.wildlife.rootAimLabel(
              this.lastPlayerPos, this.lastCamDir,
              this.equipped()!.kind, this.equipped()!.quality,
            )
            ? 'OLHAR'
          : this.aimedWell
            ? (this.inventory.concha > 0 && this.survival.thirst >= 72
              ? 'ENCHER' : 'BEBER')
          : this.aimedTree !== null
              ? (CUT_KINDS.includes(this.equipped()?.kind ?? 'pa')
                ? 'RESINA' : 'OLHAR')
        : rockCls && rockCls !== 'pequena'
          ? 'OLHAR'
          : this.waterAction
            ? (this.waterAction === 'beber' ? 'BEBER' : 'ENCHER')
            : 'COLETAR';
      if (this.collectBtn.textContent !== btnText) {
        this.collectBtn.textContent = btnText;
      }
    }
    this.useBtn?.classList.toggle(
      'visible',
      this.equipped() !== null || this.shellEquipped
        || this.heldItemId !== null
        || (this.aimedShip !== null && !this.boatAboard),
    );
    if (this.useBtn) {
      const handAction = this.currentHandUse();
      const useText = this.aimedShip !== null && !this.boatAboard
        ? this.shipPrompt(this.aimedShip).button
        : this.roastHold || handAction === 'assar-espeto'
        ? 'ASSAR'
        : handAction === 'comer-espeto' || handAction === 'comer-item'
          ? 'COMER'
          : handAction === 'beber-concha' ? 'BEBER'
            : handAction === 'encher-concha' ? 'ENCHER'
              : handAction === 'friccao-pedra' ? 'ACENDER'
                : handAction === 'queimar-bicho' ? 'QUEIMAR' : 'USAR';
      if (this.useBtn.textContent !== useText) this.useBtn.textContent = useText;
    }
  }

  private setAimed(item: ResourceItem | null): void {
    if (this.aimed === item) return;
    if (this.aimed) this.refreshInstance(this.aimed, false);
    this.aimed = item;
    if (item) this.refreshInstance(item, true);
    this.ring.visible = item !== null;
    if (item) this.ring.position.set(item.x, item.y + 0.06, item.z);
    this.refreshPrompt();
  }

  private setAimedExtra(extra: Interactable | null): void {
    if (this.aimedExtra === extra) return;
    this.aimedExtra = extra;
    this.refreshPrompt();
  }

  private setAimedTree(index: number | null): void {
    if (this.aimedTree === index) return;
    this.aimedTree = index;
    this.refreshPrompt();
  }

  private setAimedRock(index: number | null): void {
    if (this.aimedRock === index) return;
    this.aimedRock = index;
    if (index !== null) {
      const rock = this.vegetation.rockSpots[index];
      this.ring.visible = true;
      this.ring.position.set(rock.x, rock.y + 0.06, rock.z);
      this.ring.scale.setScalar(Math.max(0.55, rockVisualScale(rock.scale)));
    } else if (!this.aimed) {
      this.ring.visible = false;
    }
    this.refreshPrompt();
  }

  /**
   * Coleta da pedra do cenário: rende 1 pedra por vez, a fonte
   * encolhe e só some ao esgotar; renasce devagar longe do jogador.
   * Sem a ferramenta certa, só a pista — nada é consumido.
   */
  /** Clique na pedra: certa quebra rendendo, errada só bate. */
  private hitRock(index: number, tool: CraftedItem): void {
    const rock = this.vegetation.rockSpots[index];
    if (!rock) return;
    if (rockClass(rock.scale) === 'pequena') {
      this.hitWithTool(tool, 'pedra', rock, 0.02,
        'Pedra pequena — E coleta');
      return;
    }
    const req = this.rockRequirement(index);
    if (!req.ok) {
      this.hitWithTool(tool, 'pedra', rock, 0.035, req.hint);
      return;
    }
    this.collectRock(index, true);
  }

  private collectRock(index: number, fromTool = false): void {
    const rock = this.vegetation.rockSpots[index];
    if (!rock) return;
    const req = this.rockRequirement(index);
    if (!req.ok) {
      this.showTextPopup(req.hint);
      return;
    }
    if (rockClass(rock.scale) !== 'pequena' && !fromTool) {
      this.showTextPopup(`Clique — ${req.hint}`);
      return;
    }
    const total = rockYield(rock.scale);
    const remaining = this.rockRemaining(index);
    if (remaining <= 0) return;
    // Variação forte rende 2 por golpe: picareta reforçada no
    // matacão, martelo de pedra maciça/picareta reforçada na média.
    const equippedKind = this.equipped()?.kind;
    const perHit = (rockClass(rock.scale) === 'grande' && equippedKind === 'picareta_reforcada')
      || (rockClass(rock.scale) === 'media'
        && (equippedKind === 'martelo_pedra' || equippedKind === 'picareta_reforcada'))
      ? 2 : 1;
    const gained = Math.min(remaining, perHit);
    const next = remaining - gained;
    const jitter = ((index * 41 + 17) % 100) / 100;
    this.rockState.set(index, {
      remaining: next,
      // Pedra renasce mais devagar que recurso solto: 6–10 min.
      respawnAt: next <= 0 ? Date.now() + lerp(360, 600, jitter) * 1000 : 0,
    });
    this.vegetation.setRockFraction(index, next / total);
    const tool = this.equipped();
    const cls = rockClass(rock.scale);
    sounds.impact('pedra', rock);
    if (next <= 0) sounds.rockDepleted(rock);
    if (fromTool && tool && cls !== 'pequena') {
      this.wearTool(tool, cls === 'grande' ? 0.045 : 0.035);
    }
    this.gainItem('pedra', gained);
    if (next <= 0) {
      this.showTextPopup('A pedra se esgotou — ela renasce devagar');
      this.setAimedRock(null);
    }
    this.save();
  }

  /** Concha como recipiente: mar = salgada; chuva = água doce. */
  private fillShellWater(): void {
    const rain = this.waterAction === 'encher-chuva';
    if (!fillShell(this.inventory)) return;
    if (rain) {
      this.survival.freshShellWater = Math.min(
        this.inventory.concha_agua, this.survival.freshShellWater + 1,
      );
      sounds.sourceWater('encher', this.lastPlayerPos);
    } else {
      sounds.shellWater('encher');
    }
    this.shellAnim = { kind: 'encher', t: 0 };
    this.refreshHand();
    this.showTextPopup(
      rain ? 'Concha cheia de água da chuva (doce)' : 'Concha com água do mar (salgada)',
      'concha_agua',
    );
    this.refreshHotbar();
    this.refreshCounts('concha_agua');
    this.refreshPanel();
    this.refreshPrompt();
    this.save();
  }

  /** Beber esvazia a concha; água doce mata a sede, salgada cobra. */
  private drinkShellWater(): void {
    if (!drinkShell(this.inventory)) return;
    const fresh = this.survival.freshShellWater > 0;
    if (fresh) this.survival.freshShellWater--;
    this.survival.freshShellWater = Math.min(
      this.survival.freshShellWater, this.inventory.concha_agua,
    );
    sounds.shellWater('beber');
    this.shellAnim = { kind: 'beber', t: 0 };
    this.refreshHand();
    this.applyDrink(fresh ? 'concha-doce' : 'concha-salgada', 'concha_agua');
    this.refreshHotbar();
    this.refreshCounts('concha');
    this.refreshPanel();
    this.refreshPrompt();
    this.save();
  }

  /** E / botão COLETAR: recurso, exploração, pedra, árvore ou água. */
  private interact(): void {
    if (this.boatAboard) this.disembarkBoat(this.currentPlayerPos ?? this.lastPlayerPos);
    // E é assumir o controle (v4): sobre o convés volta ao
    // leme mesmo perto do tanque — extrair combustível é F
    // no desktop e o botão ENCHER no celular.
    else if (this.deckBoat) this.boardBoat(this.deckBoat);
    else if (this.fishing?.state === 'beliscando'
      && this.equipped()?.kind === 'vara_pesca') {
      this.reelFishing(this.equipped()!);
    }
    else if (this.aimedBoat?.boat?.sinking?.wrecked) {
      // Naufrágio desmonta no clique com a ferramenta certa,
      // como o naufrágio fixo; E lembra o requisito.
      this.showTextPopup(
        `Clique — ${this.boatSalvagePrompt(this.aimedBoat)}`,
        this.aimedBoat.kind,
      );
    }
    else if (this.aimedBoat) this.boardBoat(this.aimedBoat);
    else if (this.aimedLamp) this.pickUpLamp(this.aimedLamp);
    else if (this.aimedPress) this.interactPress(this.aimedPress);
    else if (this.aimedDistiller) this.interactDistiller(this.aimedDistiller);
    else if (this.aimedShip !== null) {
      // Perto do tanque sem mirar o casco: E ainda assume o
      // leme do navio; encher o recipiente é F/ENCHER (v4).
      const ship = this.shipPlaced(this.aimedShip);
      if (ship) this.boardBoat(ship);
    }
    else if (this.aimedNpc !== null) this.askNpcName(this.aimedNpc);
    else if (this.yardPlacementMode) this.confirmYardPlacement();
    else if (this.heldLog()) this.dropHeldLog();
    else if (this.aimedLog) this.pickUpLog(this.aimedLog);
    else if (this.aimedLayer4) {
      const action = this.aimedLayer4.action;
      const wear = this.aimedLayer4.wear ?? 0;
      this.aimedLayer4 = null;
      action();
      const tool = this.equipped();
      if (wear > 0 && tool) this.wearTool(tool, wear);
      this.refreshPrompt();
    }
    else if (this.aimedRubble) this.collectRubble(this.aimedRubble);
    else if (this.aimed) this.collectAimed();
    else if (this.aimedExtra
      && (this.aimedExtra.id.startsWith('naufragio-')
        || this.aimedExtra.id.startsWith('cabana-'))) {
      // Desmontar é golpe de clique com a ferramenta certa;
      // E só lembra o requisito, sem golpear nem desgastar.
      const label = this.aimedExtra.labelFor?.(this.equipped()?.kind ?? null)
        ?? this.aimedExtra.label;
      this.showTextPopup(`Clique — ${label}`);
    }
    else if (this.aimedExtra) this.aimedExtra.action();
    else if (this.aimedRock !== null) {
      const rock = this.vegetation.rockSpots[this.aimedRock];
      if (rockClass(rock.scale) === 'pequena') {
        this.collectRock(this.aimedRock);
      } else {
        this.showTextPopup(`Clique — ${this.rockRequirement(this.aimedRock).hint}`);
      }
    }
    else if (this.aimedTree !== null) {
      if (CUT_KINDS.includes(this.equipped()?.kind ?? 'pa')) {
        this.harvestResinFromTree(this.aimedTree);
      } else {
        this.showTextPopup(
          'Árvore — machado corta o tronco, corte tira o galho fresco e raspa resina',
        );
      }
    }
    else if (this.aimedCampfire) this.interactCampfire(this.aimedCampfire);
    else if (this.aimedWell) this.useWell();
    else if (this.aimedAnimalInteractable
      && this.wildlife.interactAimedAnimal(
        this.lastPlayerPos, this.lastCamDir,
        CONFIG.resources.interactRadius
          + toolReachBonus(this.equipped()?.kind),
      )) {
      this.refreshPrompt();
    }
    else if (this.equipped()) {
      const tool = this.equipped()!;
      const label = this.wildlife.digLabel(
        this.lastPlayerPos, this.lastCamDir, tool.kind, tool.quality,
      );
      if (label) this.showTextPopup(`Clique — ${label}`, tool.kind);
      else if (this.waterAction === 'encher'
        || this.waterAction === 'encher-chuva') this.fillShellWater();
      else if (this.waterAction === 'beber') this.drinkShellWater();
    }
    else if (this.waterAction === 'encher' || this.waterAction === 'encher-chuva') this.fillShellWater();
    else if (this.waterAction === 'beber') this.drinkShellWater();
  }

  /**
   * Perguntar o nome (Camada 7 · v12): ele responde, o jogador
   * passa a conhecer e o rótulo aparece sobre o morador daí em
   * diante. Conhecido grava no save do jogador na hora. Quem
   * está fugindo de emergência não para para se apresentar.
   */
  private askNpcName(index: number): void {
    if (!this.npcs) return;
    const def = NPC_DEFINITIONS[index];
    const result = this.npcs.askName(index, this.lastPlayerPos);
    if (!result.answered) {
      this.showTextPopup('Agora não — fugindo do perigo, sem conversa');
      return;
    }
    const learned = askNpcName([...this.knownNpcs], def.id);
    this.knownNpcs = new Set(learned.known);
    this.showTextPopup(
      result.firstTime
        ? `— Meu nome é ${result.name}.`
        : `— ${result.name}, lembra?`,
      undefined,
      { durationMs: 2600, replaceKey: 'npc-nome' },
    );
    this.refreshPrompt();
    this.save();
  }

  /**
   * E/botão na fogueira: coletar carne pronta, espetar, pendurar,
   * acender, coletar cinzas — ou abrir o painel. Assar direto
   * mirando a fogueira não existe mais (espeto segurado/tripé).
   */
  private interactCampfire(pl: PlacedStructure): void {
    const fire = pl.fire!;
    if (pl.tripe?.meat && (pl.tripe.meat.ready || pl.tripe.meat.burned)) {
      this.collectTripeMeat(pl);
    } else if (this.skewerReady()
      && (this.skewerMeat!.roast.ready || this.skewerMeat!.roast.burned)) {
      this.collectSkewerMeat();
    } else if (fire.state === 'acesa' && this.equipped()?.kind === 'espeto'
      && !this.skewerMeat && this.hasRawFood()) {
      this.loadSkewerMeat();
    } else if (pl.tripe && !pl.tripe.meat && this.hasRawFood()) {
      this.hangTripeMeat(pl);
    } else if (fire.state === 'apagada' && totalFuelSeconds(fire) > 0) {
      this.startFireGesture('acender', pl);
      this.refreshPrompt();
    } else if (fire.state === 'cinzas' && collectableAsh(fire) > 0) {
      this.collectCampfireAsh(pl);
    } else {
      this.openCampfirePanel(pl);
    }
  }

  /**
   * Cortar galho fresco da árvore viva com ferramenta de corte:
   * é o GALHO do espeto (o seco do chão, longe das árvores, é
   * lenha). Cada árvore dá poucos galhos baixos e depois precisa
   * rebrotar — fonte ≠ rendimento, como o resto da ilha.
   */
  private cutGreenBranch(index: number): void {
    const tool = this.equipped();
    if (!tool || !CUT_KINDS.includes(tool.kind)) return;
    const state = this.treeState.get(index)
      ?? { hits: 0, felledUntil: 0, green: 0, greenUntil: 0, resinTaken: 0, resinUntil: 0 };
    if (state.felledUntil > Date.now()) return;
    if (state.greenUntil > 0 && state.greenUntil <= Date.now()) {
      state.green = 0;
      state.greenUntil = 0;
    }
    if (state.green >= 3) {
      this.showTextPopup('Os galhos baixos acabaram — a árvore precisa rebrotar', 'galho');
      this.treeState.set(index, state);
      return;
    }
    state.green++;
    sounds.impact('arbusto', this.vegetation.treeSpots[index]);
    if (state.green >= 3) state.greenUntil = Date.now() + 5 * 60 * 1000;
    this.treeState.set(index, state);
    this.treeShake.set(index, 0.07);
    this.vegetation.shakeTree(index, 0.07);
    this.discoveries.add('galho');
    this.wearTool(tool, 0.015);
    this.gainItem('galho', 1);
    this.refreshPrompt();
    this.save();
  }

  private collectAimed(fromTool = false): void {
    const item = this.aimed;
    if (!item || !item.available) return;
    const { respawnMinSeconds, respawnMaxSeconds } = CONFIG.resources;
    if (isSource(item.type)) {
      const b = item.portionPresent!.indexOf(true);
      if (b < 0) return;
      item.portionPresent![b] = false;
      const jitter = ((item.index * 37 + b * 53 + item.type.length * 13) % 100) / 100;
      const delay = lerp(respawnMinSeconds, respawnMaxSeconds, jitter);
      item.portionRespawnAt![b] = Date.now() + delay * 1000;
      this.syncSource(item);
    } else {
      item.available = false;
      const jitter = ((item.index * 37 + item.type.length * 13) % 100) / 100;
      const delay = lerp(respawnMinSeconds, respawnMaxSeconds, jitter);
      item.respawnAt = Date.now() + delay * 1000;
    }
    this.refreshInstance(item, item.available);
    // Adaga de pedra colhe melhor: +1 extra a cada 4 colheitas de
    // fonte. Faca curta de concha corta fonte também, mas a lâmina
    // de concha desgasta rápido e não rende extra.
    let gained = 1;
    const tool = fromTool ? this.equipped() : null;
    if (tool?.kind === 'espada_longa' && isSource(item.type)) {
      // Lâmina longa corta a fonte melhor: extra a cada 2.
      this.daggerCounter++;
      if (this.daggerCounter % 2 === 0) gained = 2;
      this.wearTool(tool, 0.02);
    } else if (tool?.kind === 'espada' && isSource(item.type)) {
      // Espada corta melhor que a adaga: extra a cada 3 colheitas.
      this.daggerCounter++;
      if (this.daggerCounter % 3 === 0) gained = 2;
      this.wearTool(tool, 0.018);
    } else if (tool?.kind === 'adaga' && isSource(item.type)) {
      this.daggerCounter++;
      if (this.daggerCounter % 4 === 0) gained = 2;
      this.wearTool(tool, 0.02);
    } else if (tool?.kind === 'faca_pedra' && isSource(item.type)) {
      // Melhor que a de concha (rende extra de vez em quando e gasta
      // menos), pior que a adaga amarrada (extra a cada 6, não 4).
      this.daggerCounter++;
      if (this.daggerCounter % 6 === 0) gained = 2;
      this.wearTool(tool, 0.016);
    } else if (tool?.kind === 'faca' && isSource(item.type)) {
      this.wearTool(tool, 0.02);
    } else if (tool && AXE_KINDS.includes(tool.kind) && isSource(item.type)) {
      this.daggerCounter++;
      if (this.daggerCounter % 4 === 0) gained = 2;
      this.wearTool(tool, 0.03);
    } else if (tool && item.type === 'galho') {
      // Corte em galho solto: coleta pelo golpe, desgaste do fio.
      this.wearTool(tool, 0.012);
    }
    this.gainItem(item.type, gained);
    if (!item.available) this.setAimed(null);
  }

  // --- Ferramentas: equipar, usar, desgastar, desmontar -------------------

  private equipped(): CraftedItem | null {
    return this.crafted.find((c) => c.id === this.equippedId) ?? null;
  }

  // --- Barra de segurar (v7) -------------------------------------------
  // Poucos espaços estilo Minecraft (pedido do Thiago): arrastar
  // itens/ferramentas da mochila para os espaços, scroll cicla
  // os espaços, pedra na mão para a fricção da fogueira. A
  // mochila guarda tudo; a barra é só o que está à mão.

  /** Mão lê do espaço selecionado: ferramenta, concha, item ou vazia. */
  private syncHandFromHotbar(): void {
    const entry = this.hotbarIndex >= 0
      ? this.hotbar[this.hotbarIndex] : null;
    this.equippedId = null;
    this.shellEquipped = false;
    this.heldItemId = null;
    // Tronco nas mãos guarda o espaço selecionado; ao pousar,
    // o espaço volta para a mão (dropHeldLog sincroniza).
    if (!entry || this.heldLogId) return;
    if (entry.kind === 'tool') {
      if (this.crafted.some((tool) => tool.id === entry.id)) {
        this.equippedId = entry.id;
      }
    } else if (entry.id === 'concha' || entry.id === 'concha_agua') {
      this.shellEquipped = this.inventory.concha > 0
        || this.inventory.concha_agua > 0;
    } else if (entry.id === 'recipiente' || entry.id === 'combustivel') {
      // Mesmo recipiente na barra: cheio lê vermelho na mão.
      this.heldItemId = this.inventory.combustivel > 0
        ? 'combustivel'
        : this.inventory.recipiente > 0 ? 'recipiente' : null;
    } else if (this.total(entry.id) > 0) {
      this.heldItemId = entry.id;
    }
  }

  /**
   * Mantém barra e mão coerentes quando outro sistema mexe na
   * mão direto (criar ferramenta, recolher lampião, bancada):
   * o que foi posto na mão ganha espaço e fica selecionado;
   * ferramenta que sumiu sai do espaço.
   */
  private reconcileHotbar(): void {
    this.hotbar = this.hotbar.map((entry) =>
      entry?.kind === 'tool'
        && !this.crafted.some((tool) => tool.id === entry.id)
        ? null : entry);
    const selected = this.hotbarIndex >= 0
      ? this.hotbar[this.hotbarIndex] : null;
    if (this.equippedId
      && !(selected?.kind === 'tool' && selected.id === this.equippedId)) {
      this.hotbarIndex = this.ensureHotbarEntry(
        { kind: 'tool', id: this.equippedId },
      );
    } else if (this.shellEquipped
      && !(selected?.kind === 'item' && selected.id === 'concha')) {
      this.hotbarIndex = this.ensureHotbarEntry(
        { kind: 'item', id: 'concha' },
      );
    }
    this.syncHandFromHotbar();
  }

  /** Garante a entrada num espaço (livre, ou o selecionado). */
  private ensureHotbarEntry(
    entry: Exclude<HotbarEntry, null>,
  ): number {
    const existing = hotbarIndexOf(this.hotbar, entry);
    if (existing >= 0) return existing;
    const free = this.hotbar.findIndex((slot) => slot === null);
    const at = free >= 0 ? free
      : this.hotbarIndex >= 0 ? this.hotbarIndex : HOTBAR_SLOTS - 1;
    this.hotbar = placeHotbarEntry(this.hotbar, at, entry);
    return at;
  }

  private hotbarEntryLabel(entry: HotbarEntry): { name: string; icon: string } {
    if (!entry) return { name: 'Mão vazia', icon: 'mao' };
    if (entry.kind === 'tool') {
      const tool = this.crafted.find((c) => c.id === entry.id);
      return tool
        ? { name: toolDisplayName(tool), icon: tool.kind }
        : { name: 'Mão vazia', icon: 'mao' };
    }
    if (entry.id === 'concha' && this.inventory.concha_agua > 0) {
      return { name: 'Concha com água', icon: 'concha_agua' };
    }
    return { name: ITEM_META[entry.id].label, icon: entry.id };
  }

  /** Seleciona um espaço (-1 = mão vazia) com som da troca. */
  private selectHotbar(index: number, announce = false): string {
    this.stopRoastHold();
    this.shellAnim = null;
    this.hotbarIndex = Math.max(-1, Math.min(HOTBAR_SLOTS - 1, index));
    this.syncHandFromHotbar();
    const { name, icon } = this.hotbarEntryLabel(
      this.hotbarIndex >= 0 ? this.hotbar[this.hotbarIndex] : null,
    );
    sounds.equip();
    if (announce) {
      this.showTextPopup(name, icon, {
        durationMs: 1150, replaceKey: 'troca-ferramenta',
      });
    }
    this.refreshHotbar();
    this.refreshHand();
    this.refreshCraftedUi();
    this.refreshPrompt();
    this.save();
    return name;
  }

  /** Arrastar para um espaço: troca de lugar, nunca duplica. */
  private assignHotbar(
    index: number, entry: Exclude<HotbarEntry, null>,
  ): void {
    this.hotbar = placeHotbarEntry(this.hotbar, index, entry);
    this.syncHandFromHotbar();
    sounds.equip();
    this.refreshHotbar();
    this.refreshHand();
    this.refreshPanel();
    this.refreshPrompt();
    this.save();
  }

  /** Botão "Na barra" (toque, sem arrastar): põe e seleciona. */
  private putInHotbar(entry: Exclude<HotbarEntry, null>): void {
    if (this.heldLog()) {
      this.showTextPopup('Mãos ocupadas com o tronco — pouse antes de equipar', 'madeira');
      return;
    }
    const at = this.ensureHotbarEntry(entry);
    this.selectHotbar(at);
  }

  private clearHotbarSlot(index: number): void {
    if (index < 0 || !this.hotbar[index]) return;
    this.hotbar[index] = null;
    this.syncHandFromHotbar();
    sounds.equip();
    this.refreshHotbar();
    this.refreshHand();
    this.refreshPanel();
    this.refreshPrompt();
    this.save();
  }

  /** Fonte de arrastar (célula da mochila ou espaço da barra). */
  private attachDragSource(
    el: HTMLElement, entry: Exclude<HotbarEntry, null>,
  ): void {
    el.draggable = true;
    el.addEventListener('dragstart', (e) => {
      e.dataTransfer?.setData('text/plain', JSON.stringify(entry));
      if (e.dataTransfer) e.dataTransfer.effectAllowed = 'move';
    });
  }

  private equip(id: string): void {
    if (this.heldLog()) {
      this.showTextPopup('Mãos ocupadas com o tronco — pouse antes de equipar', 'madeira');
      return;
    }
    const selected = this.hotbarIndex >= 0
      ? this.hotbar[this.hotbarIndex] : null;
    if (selected?.kind === 'tool' && selected.id === id) {
      this.selectHotbar(-1);
      return;
    }
    this.putInHotbar({ kind: 'tool', id });
    // Equipar pela mochila fecha o painel e devolve a mira,
    // igual segurar a concha e comer/beber (v2). Organizar a
    // barra sem equipar continua com o painel aberto.
    if (this.panelEl && !this.panelEl.classList.contains('hidden')) {
      this.togglePanel(false);
    }
  }

  /** Segura/guarda a concha-recipiente pelo espaço dela na barra. */
  private equipShell(): void {
    if (this.heldLog()) {
      this.showTextPopup('Mãos ocupadas com o tronco — pouse antes', 'madeira');
      return;
    }
    if (this.inventory.concha <= 0 && this.inventory.concha_agua <= 0) return;
    const selected = this.hotbarIndex >= 0
      ? this.hotbar[this.hotbarIndex] : null;
    if (selected?.kind === 'item' && selected.id === 'concha') {
      this.selectHotbar(-1);
      return;
    }
    this.putInHotbar({ kind: 'item', id: 'concha' });
    // Segurar pela mochila fecha o painel: a mão com a concha aparece.
    this.togglePanel(false);
  }

  /**
   * Scroll do mouse (v7): cicla os espaços da barra de segurar
   * — e a mão vazia — não mais todas as ferramentas da mochila.
   * Rolar para baixo avança, para cima volta; nome breve no HUD.
   */
  cycleHand(direction: 1 | -1): string {
    if (this.heldLog()) {
      this.showTextPopup(
        'Mãos ocupadas com o tronco — pouse antes de trocar',
        'madeira',
        { durationMs: 1100, replaceKey: 'troca-ferramenta' },
      );
      return 'ocupada';
    }
    return this.selectHotbar(
      nextHotbarIndex(this.hotbarIndex, direction), true,
    );
  }

  /** Desmonta devolvendo todas as partes COM o desgaste atual. */
  private dismantle(id: string): void {
    const tool = this.crafted.find((c) => c.id === id);
    if (!tool) return;
    // Carne espetada volta para a mochila antes de desmontar.
    if (this.skewerMeat?.toolId === id) {
      const roast = this.skewerMeat.roast;
      this.inventory[this.roastResultItem(roast)]++;
      this.skewerMeat = null;
      this.stopRoastHold();
    }
    sounds.dismantle();
    const parts = disassemble(this.inventory, tool, this.looseParts);
    this.crafted = this.crafted.filter((c) => c.id !== id);
    this.showTextPopup(
      `Desmontado: ${parts.map((p) => `+${p.qty} ${ITEM_META[p.item].label} (${Math.round(p.condition * 100)}%)`).join(', ')}`,
    );
    this.refreshCounts();
    this.refreshPanel();
    this.refreshHotbar();
    this.refreshHand();
    this.refreshPrompt();
    this.save();
  }

  /**
   * Desgaste por parte: fio/ponta sofre mais, cabo menos, material
   * melhor dura mais. Parte que zera quebra SÓ ela (vira resto menor);
   * as outras voltam com o desgaste atual. Aviso antes de quebrar.
   */
  private wearTool(tool: CraftedItem, amount: number): void {
    // Sem desgaste no criativo: ferramenta sempre íntegra.
    if (CREATIVE_MODE) return;
    const { broken, becameCritical } = wearToolParts(tool, amount);
    if (broken.length > 0) {
      sounds.toolBroke(this.lastPlayerPos);
      const { scraps } = breakTool(this.inventory, this.looseParts, tool, broken);
      this.crafted = this.crafted.filter((c) => c.id !== tool.id);
      const brokenNames = broken.map((p) => p.origin).join(', ');
      this.showTextPopup(
        `Quebrou: ${brokenNames} — resto e demais partes recuperados (${scraps.map((p) => ITEM_META[p.item].label).join(', ')})`, 'quebra',
      );
      this.refreshCounts();
      this.refreshPanel();
      this.refreshHand();
      this.refreshPrompt();
    } else if (becameCritical) {
      sounds.toolCritical();
      this.showTextPopup(`${toolDisplayName(tool)} quase quebrando (componente a ${Math.round(weakestPartCondition(tool) * 100)}%)`, 'alerta');
    }
    this.refreshHotbar();
    this.save();
  }

  /**
   * Barra de segurar (v7): cinco espaços no HUD e a mesma barra
   * dentro da mochila, onde dá para arrastar itens/ferramentas
   * para os espaços (toque usa o botão "Na barra"). Clicar num
   * espaço seleciona; clicar de novo, mão vazia; clique duplo
   * esvazia o espaço sem apagar nada da mochila.
   */
  private refreshHotbar(): void {
    this.reconcileHotbar();
    const renderInto = (bar: HTMLElement | null): void => {
      if (!bar) return;
      bar.innerHTML = '';
      bar.classList.add('visible');
      this.hotbar.forEach((entry, i) => {
        const slot = document.createElement('div');
        const selected = i === this.hotbarIndex;
        slot.className = `hot-slot${selected ? ' equipped' : ''}${entry ? '' : ' empty-slot'}`;
        const { name, icon } = this.hotbarEntryLabel(entry);
        slot.title = entry
          ? `${name} — espaço ${i + 1} (scroll/tecla ${i + 1}; clique duplo esvazia)`
          : `Espaço ${i + 1} vazio — arraste um item ou ferramenta da mochila`;
        let inner = `<span class="hot-key">${i + 1}</span>`;
        if (entry) {
          inner += iconSvg(icon, 30);
          if (entry.kind === 'item') {
            const qty = entry.id === 'concha'
              ? this.inventory.concha + this.inventory.concha_agua
              : this.total(entry.id);
            inner += `<span class="hot-qty">${qty}</span>`;
            if (qty <= 0) slot.classList.add('depleted');
          } else {
            const tool = this.crafted.find((c) => c.id === entry.id);
            if (tool) {
              const cond = toolIntegrity(tool);
              inner += `<span class="hot-cond"><span class="hot-cond-fill${cond < 0.25 ? ' critical' : cond < 0.55 ? ' worn' : ''}" style="width:${Math.round(cond * 100)}%"></span></span>`;
            }
          }
        }
        slot.innerHTML = inner;
        if (entry) this.attachDragSource(slot, entry);
        slot.addEventListener('click', () => {
          if (this.heldLog()) {
            this.showTextPopup('Mãos ocupadas com o tronco — pouse antes de trocar', 'madeira');
            return;
          }
          this.selectHotbar(selected ? -1 : i);
        });
        slot.addEventListener('dblclick', () => this.clearHotbarSlot(i));
        slot.addEventListener('dragover', (e) => {
          e.preventDefault();
          slot.classList.add('drop-target');
        });
        slot.addEventListener('dragleave', () => {
          slot.classList.remove('drop-target');
        });
        slot.addEventListener('drop', (e) => {
          e.preventDefault();
          slot.classList.remove('drop-target');
          try {
            const entry = JSON.parse(
              e.dataTransfer?.getData('text/plain') ?? '',
            ) as Exclude<HotbarEntry, null>;
            if (entry && (entry.kind === 'tool' || entry.kind === 'item')) {
              this.assignHotbar(i, entry);
            }
          } catch { /* arrastar de fora do jogo: ignora */ }
        });
        bar.appendChild(slot);
      });
    };
    renderInto(document.getElementById('hotbar'));
    renderInto(document.getElementById('backpack-hotbar-slots'));
  }

  /**
   * Viewmodel em primeira pessoa: MÃO + antebraço low poly procedural
   * segurando a ferramenta (dedos envolvendo o cabo), no canto
   * inferior direito. Correção do defeito visto pelo Thiago: a posição
   * antiga (x=0,42 a 0,75 m) ficava FORA do frustum horizontal no
   * celular em pé (meia-largura visível ≈0,33 m nesse aspecto), então
   * a adaga equipada não aparecia. Agora a posição é calculada do
   * frustum real (fov/aspecto): sempre dentro da tela, sem cobrir o
   * centro, no celular e no PC. depthTest desligado + renderOrder
   * alto: a mão não atravessa parede de forma gritante (padrão FPS).
   */
  private layoutHand(camera: THREE.PerspectiveCamera): void {
    const dist = 0.68;
    const halfH = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)) * dist;
    const halfW = halfH * camera.aspect;
    const x = Math.min(0.34, Math.max(0.13, halfW * 0.56));
    const y = -halfH * 0.64;
    this.handGroup.position.set(x, y, -dist);
    // Inclinação da lâmina para cima/esquerda, menor no celular em pé
    // (tela estreita): a ponta fica no quadrante inferior direito,
    // sem cobrir a mira nem sair do frustum.
    this.handTiltZ = camera.aspect < 0.8 ? 0.1 : camera.aspect < 1.2 ? 0.18 : 0.3;
    this.handGroup.rotation.set(0.18, -0.22, this.handTiltZ);
    const scale = camera.aspect < 0.8 ? 0.8 : 1.0;
    this.handScale = scale;
    this.handGroup.scale.setScalar(scale);
    this.handBase = { x, y, z: -dist };
  }

  private handBase = { x: 0.3, y: -0.31, z: -0.68 };
  private handScale = 1;
  private handTiltZ = 0.3;

  private *buildHandModelsSteps(): Generator<void, void> {
    const built = yield* buildHandViewModelsSteps();
    this.handModels = built.models;
    this.handItemModels = built.items;
    this.shellModel = built.shell;
    this.fallbackSkewerMeat = built.skewerMeat;
    this.shellWaterMesh = built.shellWater;
    this.handGroup.add(built.shell);
    for (const model of built.models.values()) this.handGroup.add(model);
    for (const model of built.items.values()) this.handGroup.add(model);
    yield;
    // Braço importado por cima: quando o GLB carrega, ele assume o
    // viewmodel; se falhar, a mão procedural continua (nunca invisível).
    const toolModels = yield* buildToolModelsSteps();
    this.armView = new ArmView(() => this.refreshHand(), toolModels);
    this.handGroup.add(this.armView.group);
  }


  /** Terceira pessoa (v16): corpo aparece, mão da câmera some. */
  setThirdPerson(on: boolean): void {
    this.thirdPerson = on;
    this.playerBody.group.visible = on;
    this.handGroup.visible = !on;
    this.refreshHand();
  }

  get isThirdPerson(): boolean {
    return this.thirdPerson;
  }

  thirdPersonState(): Record<string, unknown> {
    return {
      on: this.thirdPerson,
      handVisible: this.handGroup.visible,
      body: this.playerBody.stats(),
    };
  }

  private refreshHand(): void {
    // Item do corpo espelha o da primeira pessoa (v16).
    {
      const tool = this.equipped();
      const showShell = this.shellEquipped || this.shellAnim !== null;
      this.playerBody.setHeld({
        tool: this.heldLog() ? null : tool?.kind ?? null,
        shell: !this.heldLog() && showShell,
        shellWater: this.inventory.concha_agua > 0,
        item: this.heldLog() || showShell || tool ? null : this.heldItemId,
        torchLit: tool?.kind === 'tocha' && tool.lit === true,
        skewerMeat: this.skewerReady(),
        skewerMeatColor: this.skewerReady()
          ? meatColorHex(this.skewerMeat!.roast) : 0xc9574a,
      });
    }
    if (this.heldLog()) {
      // Mãos no tronco: ferramenta/concha/item guardados.
      for (const model of this.handModels.values()) model.visible = false;
      for (const model of this.handItemModels.values()) model.visible = false;
      if (this.shellModel) this.shellModel.visible = false;
      if (this.fallbackSkewerMeat) this.fallbackSkewerMeat.visible = false;
      this.armView?.show(null, false, false);
      return;
    }
    const tool = this.equipped();
    const showShell = this.shellEquipped || this.shellAnim !== null;
    // Beber: a água some no meio do gesto, não no clique.
    const drinking = this.shellAnim?.kind === 'beber' && this.shellAnim.t < 0.55;
    const waterVisible = this.inventory.concha_agua > 0 || drinking;
    const meatVisible = this.skewerReady();
    const meatColor = meatVisible ? meatColorHex(this.skewerMeat!.roast) : 0xc9574a;
    if (this.armView?.ready) {
      for (const model of this.handModels.values()) model.visible = false;
      for (const model of this.handItemModels.values()) model.visible = false;
      if (this.shellModel) this.shellModel.visible = false;
      this.armView.show(
        tool?.kind ?? null, showShell, waterVisible,
        showShell || tool ? null : this.heldItemId,
        tool?.kind === 'tocha' && tool.lit === true,
      );
      this.armView.setSkewerMeat(meatVisible, meatColor, this.skewerFlipAngle);
      return;
    }
    if (this.fallbackSkewerMeat) {
      this.fallbackSkewerMeat.visible = meatVisible;
      (this.fallbackSkewerMeat.material as THREE.MeshStandardMaterial)
        .color.setHex(meatColor);
      this.fallbackSkewerMeat.rotation.y = this.skewerFlipAngle;
    }
    for (const [kind, model] of this.handModels) {
      model.visible = !showShell && tool?.kind === kind;
    }
    for (const [id, model] of this.handItemModels) {
      model.visible = !showShell && !tool && this.heldItemId === id;
    }
    if (this.shellModel) this.shellModel.visible = showShell;
    if (this.shellWaterMesh) this.shellWaterMesh.visible = waterVisible;
  }

  /**
   * Acerto sem rendimento: impacto pelo material real e
   * desgaste do acerto, maior fora da aplicabilidade.
   */
  private hitWithTool(
    tool: CraftedItem,
    target: ToolTargetKind,
    pos: { x: number; z: number },
    baseWear: number,
    message?: string,
  ): void {
    const material = target === 'madeira' || target === 'estrutura'
      ? 'madeira'
      : target === 'pedra' || target === 'concha' ? 'pedra'
        : target === 'terra' ? 'terra'
          : target === 'carne' ? 'carne' : 'arbusto';
    sounds.impact(material, pos);
    this.wearTool(
      tool, baseWear * toolApplicability(tool.kind, target).wearMultiplier,
    );
    if (message) this.showTextPopup(message, tool.kind);
  }

  /**
   * Construção mirado pelo raio da mira contra os colisores
   * reais (vila, porto, praça, bancas, colocadas, pátio): o
   * golpe acerta a parede e desgasta, sem interagir.
   */
  private aimedStructureHit(): { x: number; z: number } | null {
    const origin = this.lastPlayerPos;
    const dir = this.lastCamDir;
    // Alcance da mira de verdade (v5): acertar construção fora
    // dele não desgasta — o golpe no ar só anima.
    const reach = CONFIG.resources.interactRadius
      + toolReachBonus(this.equipped()?.kind);
    let best: { x: number; z: number; dist: number } | null = null;
    const colliders = [
      ...this.exploration.colliders,
      ...this.dynamicColliders(),
    ];
    for (const collider of colliders) {
      if (collider.radius <= 0) continue;
      const ox = collider.x - origin.x;
      const oz = collider.z - origin.z;
      const along = ox * dir.x + oz * dir.z;
      if (along < 0 || along > reach + collider.radius) continue;
      const closestX = origin.x + dir.x * along;
      const closestZ = origin.z + dir.z * along;
      const miss = Math.hypot(
        closestX - collider.x, closestZ - collider.z,
      );
      if (miss > collider.radius) continue;
      const hitDist = Math.max(
        0, along - Math.sqrt(collider.radius ** 2 - miss ** 2),
      );
      if (!withinAimReach(hitDist, reach)) continue;
      const hitY = origin.y + dir.y * hitDist;
      if (collider.topY !== undefined && hitY > collider.topY + 0.25) continue;
      if (collider.bottomY !== undefined
        && hitY < collider.bottomY - 0.25) continue;
      if (collider.centerY !== undefined
        && collider.verticalRadius !== undefined
        && Math.abs(hitY - collider.centerY) > collider.verticalRadius) continue;
      if (!best || hitDist < best.dist) {
        best = {
          x: origin.x + dir.x * hitDist,
          z: origin.z + dir.z * hitDist,
          dist: hitDist,
        };
      }
    }
    return best;
  }

  /** Decisão do clique pelo que está na mão (hand-use.ts). */
  private currentHandUse(): HandUseAction {
    const tool = this.equipped();
    const roast = this.skewerReady() ? this.skewerMeat!.roast : null;
    return handUseAction({
      toolKind: tool?.kind ?? null,
      skewerStage: !roast ? 'nenhuma'
        : roast.burned ? 'queimada'
          : roast.ready ? 'pronta' : 'crua',
      canRoast: this.canRoastHold(),
      shellEquipped: this.shellEquipped,
      shellHasWater: this.inventory.concha_agua > 0,
      waterAction: this.waterAction,
      heldItemId: this.heldItemId,
      heldItemFood: this.heldItemId !== null && isFoodId(this.heldItemId),
      aimedUnlitCampfire: !!this.aimedCampfire
        && this.aimedCampfire.fire?.state === 'apagada'
        && totalFuelSeconds(this.aimedCampfire.fire) > 0,
      torchLit: tool?.kind === 'tocha' && tool.lit === true,
      aimedAnimal: !!this.aimedAnimalLabel,
      aimedFlammable: tool?.kind === 'tocha' && tool.lit === true
        ? this.aimedFireNode() !== null : false,
    });
  }

  /**
   * Clique conforme o que está na mão (Camada 6 · v5, regra do
   * Thiago): espeto com carne assada come, concha com água bebe
   * em qualquer lugar, ferramenta bate/usa conforme o que mira
   * dentro do alcance da mira — com animação de golpe SEMPRE,
   * mesmo mirando no ar sem acertar nada. Só desgasta se
   * acertar algo; rendimento só na aplicabilidade da
   * ferramenta. E continua interagindo/coletando.
   */
  private useTool(): void {
    const tool = this.equipped();
    const action = this.currentHandUse();
    if (action === 'comer-espeto') {
      this.eatSkewerMeat();
      return;
    }
    if (action === 'assar-espeto') {
      this.startRoastHold();
      return;
    }
    if (action === 'beber-concha') {
      this.drinkShellWater();
      return;
    }
    if (action === 'encher-concha') {
      this.fillShellWater();
      return;
    }
    if (action === 'comer-item' && this.heldItemId) {
      // Comida na mão: clique come, mire onde mirar (v7).
      sounds.swing();
      this.swingT = 0;
      this.eatItem(this.heldItemId);
      this.refreshHotbar();
      this.refreshHand();
      return;
    }
    if (action === 'friccao-pedra' && this.aimedCampfire) {
      // Pedra segurada mirando a fogueira apagada: fricção.
      this.startFireGesture('acender', this.aimedCampfire);
      this.refreshPrompt();
      return;
    }
    if (action === 'golpear-item' && this.heldItemId) {
      // Golpe com o item segurado: anima e bate no alvo mirado,
      // sem consumir o item nem desgastar nada.
      sounds.swing();
      this.swingT = 0;
      const pos = this.aimed ?? this.aimedLog ?? this.aimedCampfire
        ?? this.aimedExtra?.position ?? null;
      if (pos) {
        sounds.impact(
          this.heldItemId === 'pedra' || this.heldItemId === 'metal'
            ? 'pedra' : 'arbusto',
          pos,
        );
      }
      return;
    }
    if (action === 'gesto' || !tool) {
      // Mão vazia, espeto sem comida pronta fora do fogo ou
      // concha vazia fora d'água: gesto no ar com som, sem
      // desgastar nada. Espeto ainda orienta o próximo passo.
      sounds.swing();
      this.swingT = 0;
      if (tool?.kind === 'espeto') this.skewerHint();
      return;
    }
    if (action === 'queimar-bicho') {
      // Tocha acesa clicando no bicho: queima e chamusca, sem
      // apagar a tocha e sem o bicho virar incêndio (v11).
      sounds.swing();
      this.swingT = 0;
      const nowMs = performance.now();
      if (nowMs < this.nextSwingAt) return;
      this.nextSwingAt = nowMs + 550;
      if (this.wildlife.tryBurnWithTorch(
        toolIntegrity(tool),
        this.lastPlayerPos,
        this.lastCamDir,
        CONFIG.resources.interactRadius + 0.35,
      )) {
        this.wearTool(tool, 0.012);
        this.refreshPrompt();
      }
      return;
    }
    if (action === 'colocar-fogo') {
      // Tocha acesa mirando madeira: encosta a chama e coloca
      // fogo (ou explica por que não pega: verde/molhada/água).
      sounds.swing();
      this.swingT = 0;
      const node = this.aimedFireNode();
      if (node) this.torchSetFire(node);
      return;
    }
    // Usos próprios não viram golpe comum: tocha/lampião
    // acendem/apagam, vara pesca — todos com o gesto na mão.
    if (tool.kind === 'tocha' || tool.kind === 'lampiao') {
      this.swingT = 0;
      this.togglePortableFire(tool);
      return;
    }
    if (tool.kind === 'vara_pesca') {
      this.swingT = 0;
      this.castFishing(tool);
      return;
    }
    const nowMs = performance.now();
    // Animação sempre, mesmo clicando rápido demais para o
    // próximo golpe valer: o gesto reinicia, mas acerto e
    // desgaste esperam o intervalo da ferramenta pesada.
    sounds.swing();
    this.swingT = 0;
    if (nowMs < this.nextSwingAt) return;
    this.nextSwingAt = nowMs + toolSwingCooldown(tool.kind) * 1000;

    // Bicho vivo mirado: caça pelo golpe, dano pela ferramenta.
    if (this.aimedAnimalLabel && this.wildlife.tryHit(
      tool.kind,
      toolIntegrity(tool),
      this.lastPlayerPos,
      this.lastCamDir,
      CONFIG.resources.interactRadius + toolReachBonus(tool.kind),
    )) {
      this.wearTool(
        tool,
        0.025 * toolApplicability(tool.kind, 'carne').wearMultiplier,
      );
      return;
    }
    // Tronco físico: machado corta; outra ferramenta só bate.
    if (this.aimedLog) {
      if (AXE_KINDS.includes(tool.kind)) this.cutAimedLog(this.aimedLog, tool);
      else {
        this.hitWithTool(tool, 'madeira', this.aimedLog, 0.03,
          'Tronco — corte com o machado');
      }
      return;
    }
    // Escombro: clique bate, E coleta.
    if (this.aimedRubble) {
      this.hitWithTool(tool, 'estrutura', this.aimedRubble, 0.026);
      return;
    }
    // Carcaça/soterrado: clique bate, E coleta. Monte/aterrar
    // com a pá segue o gesto de escavar abaixo.
    if (this.aimedLayer4 && this.aimedLayer4.hitKind !== 'terra') {
      const pos = this.aimedLayer4.hitPos ?? this.lastPlayerPos;
      this.hitWithTool(
        tool,
        this.aimedLayer4.hitKind === 'carcaca' ? 'carne' : 'terra',
        pos, 0.022,
      );
      return;
    }
    // Naufrágio/cabana: ferramenta certa desmonta rendendo;
    // errada acerta a estrutura, desgasta e não rende.
    if (this.aimedExtra
      && (this.aimedExtra.id.startsWith('naufragio-')
        || this.aimedExtra.id.startsWith('cabana-'))) {
      const label = this.aimedExtra.labelFor?.(tool.kind)
        ?? this.aimedExtra.label;
      if (label.includes('precisa de')) {
        this.hitWithTool(
          tool, 'estrutura', this.aimedExtra.position, 0.03, label,
        );
      } else {
        this.aimedExtra.action();
      }
      return;
    }
    // Árvore: machado derruba, corte tira galho fresco,
    // outra ferramenta só bate no tronco.
    if (this.aimedTree !== null) {
      const tree = this.vegetation.treeSpots[this.aimedTree];
      if (AXE_KINDS.includes(tool.kind)) {
        this.chopTree(this.aimedTree, tool);
      } else if (CUT_KINDS.includes(tool.kind)) {
        this.cutGreenBranch(this.aimedTree);
      } else {
        this.hitWithTool(tool, 'madeira', tree, 0.03,
          'Árvore — machado corta o tronco, corte tira o galho fresco');
      }
      return;
    }
    // Pedra do cenário: impacto certo quebra rendendo;
    // errada acerta e desgasta sem render. Pequena é coleta (E).
    if (this.aimedRock !== null) {
      this.hitRock(this.aimedRock, tool);
      return;
    }
    // Fonte/recurso mirado: corte colhe com eficiência;
    // outra ferramenta bate na fonte sem colher.
    if (this.aimed) {
      const item = this.aimed;
      const target: ToolTargetKind = item.type === 'pedra' ? 'pedra'
        : item.type === 'concha' ? 'concha'
          : item.type === 'galho' || item.type === 'galho_seco'
            || item.type === 'bambu' ? 'galho' : 'fibra';
      if (toolApplicability(tool.kind, target).yields
        && (isSource(item.type) || target === 'galho')) {
        this.collectAimed(true);
      } else {
        this.hitWithTool(tool, target, item, 0.022,
          isSource(item.type)
            ? 'Fonte — corte colhe melhor; E coleta'
            : undefined);
      }
      return;
    }
    // Naufrágio da própria embarcação (v12): clique com a
    // ferramenta certa desmonta rendendo, onde pousou.
    if (this.aimedBoat?.boat?.sinking?.wrecked) {
      this.salvageBoatWreck(this.aimedBoat, tool);
      return;
    }
    // Construções colocadas/vila miradas: acerta e desgasta.
    const placedHit = this.aimedCampfire ?? this.aimedLamp
      ?? this.aimedBoat ?? this.aimedPress;
    if (placedHit) {
      this.hitWithTool(tool, 'estrutura', placedHit, 0.026);
      return;
    }
    if (this.aimedWell) {
      this.hitWithTool(tool, 'pedra', VILLAGE_CENTER, 0.03);
      return;
    }
    if (this.aimedExtra) {
      // Livro, página, placa, porta: clique bate; E interage.
      this.hitWithTool(tool, 'estrutura', this.aimedExtra.position, 0.02);
      return;
    }
    const structureHit = this.aimedStructureHit();
    if (structureHit) {
      this.hitWithTool(tool, 'estrutura', structureHit, 0.028);
      return;
    }
    // Chão/parede/raiz/monte: pá tira terra, picareta tira
    // pedra, machado corta raiz; outra ferramenta acerta o
    // chão, desgasta e não tira nada. Sem chão na mira, é ar:
    // anima e não desgasta.
    const result = this.wildlife.dig(
      this.lastPlayerPos, this.lastCamDir, tool.kind, tool.quality,
    );
    if (result.hit) {
      this.showTextPopup(result.message, tool.kind);
      if (result.wear > 0) this.wearTool(tool, result.wear);
      this.nextSwingAt = Math.max(
        this.nextSwingAt, nowMs + result.cooldown * 1000,
      );
    }
  }

  private chopTree(index: number, tool: CraftedItem): void {
    const state = this.treeState.get(index)
      ?? { hits: 0, felledUntil: 0, green: 0, greenUntil: 0, resinTaken: 0, resinUntil: 0 };
    if (state.felledUntil > Date.now()) return;
    // Machado grande corta mais rápido: cada golpe vale por ~dois.
    state.hits += tool.kind === 'machado_grande' ? 2 : 1;
    sounds.impact('madeira', this.vegetation.treeSpots[index]);
    this.treeShake.set(index, 0.09);
    this.vegetation.shakeTree(index, 0.09);
    this.gainItem('madeira', 1);
    const hitsNeeded = 5 - tool.quality; // ferramenta melhor derruba antes
    if (state.hits >= hitsNeeded) {
      state.hits = 0;
      // Renasce devagar (10 min) e só longe do jogador — fonte no ciclo.
      state.felledUntil = Date.now() + 10 * 60 * 1000;
      this.vegetation.setTreeFelled(index, true);
      sounds.treeFall(this.vegetation.treeSpots[index]);
      this.spawnFelledLogs(this.vegetation.treeSpots[index]);
      this.wildlife.refreshEnvironment();
      if (tool.kind === 'machado_grande') this.gainItem('madeira', 2, true);
      this.showTextPopup(tool.kind === 'machado_grande'
        ? 'Árvore derrubada — troncos no chão para arrastar e cortar'
        : 'Árvore derrubada — ficou o toco e os troncos no chão', 'arvore');
      this.setAimedTree(null);
    }
    this.treeState.set(index, state);
    this.wearTool(tool, 0.045);
    this.save();
  }

  /** Bancada v13: progresso, prensa, caderno, projetos e veículos. */
  /**
   * Bancada da travessia (v14): barco embarcado a 12 m do meio do
   * caminho, rumo à outra ilha — segurar W cruza e troca a ilha.
   */
  benchVoyage(): Record<string, unknown> {
    const toVillage = this.islandId === 'origem';
    const boat: PlacedStructure = {
      kind: 'barco',
      x: 0, y: -0.04, z: toVillage ? -238 : 238,
      rot: toVillage ? Math.PI : 0,
      boat: { speed: 3.4, grounded: false, cargoLogId: null },
    };
    this.placed.push(boat);
    this.deckBoat = null;
    this.boatAboard = boat;
    this.onBoatMode?.(true);
    this.inventory.pedra = Math.max(this.inventory.pedra, 7);
    this.rebuildPlaced();
    this.save();
    return {
      island: this.islandId, x: boat.x, z: boat.z, rot: boat.rot,
      pedra: this.inventory.pedra,
    };
  }

  /**
   * Bancada da travessia a nado (v15): nadador a 12 m do meio do
   * caminho, rumo à outra ilha — segurar W cruza contra a
   * corrente e troca a ilha, sem barco.
   */
  benchSwimVoyage(): Record<string, unknown> {
    const toVillage = this.islandId === 'origem';
    this.boatAboard = null;
    this.deckBoat = null;
    this.onBoatMode?.(false);
    this.inventory.pedra = Math.max(this.inventory.pedra, 7);
    this.save();
    return {
      island: this.islandId, x: 0, z: toVillage ? -238 : 238,
      rot: toVillage ? Math.PI : 0, pedra: this.inventory.pedra,
      swimming: true,
    };
  }

  /** Estado da mão para bancada/teste (v4 scroll, v5 clique). */
  handState(): Record<string, unknown> {
    const tool = this.equipped();
    return {
      name: this.shellEquipped
        ? (this.inventory.concha_agua > 0 ? 'Concha com água' : 'Concha')
        : tool ? toolDisplayName(tool)
          : this.heldItemId ? ITEM_META[this.heldItemId].label : 'Mão vazia',
      equippedId: this.equippedId,
      shellEquipped: this.shellEquipped,
      heldItemId: this.heldItemId,
      hotbar: this.hotbar.map((entry) => (entry ? { ...entry } : null)),
      hotbarIndex: this.hotbarIndex,
      handUse: this.currentHandUse(),
      swingT: this.swingT,
      armSwing: this.armView?.swingFraction ?? null,
      armReady: !!this.armView?.ready,
      torchLit: tool?.kind === 'tocha' && tool.lit === true,
      // Um braço só (v6): importado visível XOR procedural.
      armVisible: !!this.armView?.group.visible,
      fallbackVisible: [...this.handModels.values()]
        .filter((model) => model.visible).length
        + [...this.handItemModels.values()]
          .filter((model) => model.visible).length,
      tools: this.crafted.map((c) => toolDisplayName(c)),
    };
  }

  /**
   * Bancada das correções v4/v5: torre de vigia em chão firme
   * (teto alto e parapeito com abertura na escada), barco a
   * motor em água funda já no leme e andando — para close do
   * telhado, da vista à frente e do desembarque sobre o convés
   * mantendo o movimento.
   */
  benchCorrections(): Record<string, unknown> {
    const p = this.lastPlayerPos;
    const dir = tmpVec.set(this.lastCamDir.x, 0, this.lastCamDir.z);
    if (dir.lengthSq() < 0.001) dir.set(0, 0, -1);
    dir.normalize();
    this.placed = this.placed.filter(
      (pl) => pl.kind !== 'torre_vigia' && pl.kind !== 'barco_motor',
    );
    const towerX = p.x + dir.x * 7;
    const towerZ = p.z + dir.z * 7;
    const tower: PlacedStructure = {
      kind: 'torre_vigia',
      x: towerX,
      y: this.groundHeightAt(towerX, towerZ),
      z: towerZ,
      rot: Math.atan2(dir.x, dir.z) + 0.55,
      integrity: 2,
    };
    this.placed.push(tower);
    let boatSpot: { x: number; z: number } | null = null;
    for (let r = 6; r < 110 && !boatSpot; r += 3) {
      for (let i = 0; i < 32; i++) {
        const a = (i / 32) * Math.PI * 2;
        const x = p.x + Math.cos(a) * r;
        const z = p.z + Math.sin(a) * r;
        if (this.groundHeightAt(x, z) < -1.2) {
          boatSpot = { x, z };
          break;
        }
      }
    }
    let boat: PlacedStructure | null = null;
    if (boatSpot) {
      boat = {
        kind: 'barco_motor',
        x: boatSpot.x, y: -0.04, z: boatSpot.z,
        // Proa para longe da ilha: vista à frente é mar/horizonte.
        rot: Math.atan2(boatSpot.x, boatSpot.z),
        boat: {
          speed: 6, grounded: false, cargoLogId: null,
          fuel: MOTOR_INITIAL_FUEL,
        },
      };
      this.placed.push(boat);
      this.deckBoat = null;
      this.boatAboard = boat;
      this.onBoatMode?.(true);
    }
    this.rebuildPlaced();
    this.refreshPrompt();
    this.save();
    return {
      tower: {
        x: tower.x, y: tower.y, z: tower.z, rot: tower.rot,
        platformY: tower.y + WATCHTOWER.platformY,
        guardTopY: tower.y + WATCHTOWER.guardTopY,
        roofCenterY: tower.y + WATCHTOWER.roofCenterY,
        guardColliders: watchtowerGuardColliders().length,
      },
      boat: boat ? {
        x: boat.x, y: boat.y, z: boat.z, rot: boat.rot,
        speed: boat.boat?.speed,
        helmEye: boatHelmEye('barco_motor', boat),
      } : null,
      boatState: this.boatState(),
      hand: this.handState(),
    };
  }

  /**
   * Bancada v6: torre em chão firme com a escada de frente
   * para o jogador e ponto de partida para subir correndo.
   */
  /** Bancada: congela o golpe numa fração para o close. */
  benchSwingPreview(amount: number | null): Record<string, unknown> {
    this.armView?.previewSwing(amount);
    return this.handState();
  }

  benchTowerRun(): Record<string, unknown> {
    const p = this.lastPlayerPos;
    const dir = tmpVec.set(this.lastCamDir.x, 0, this.lastCamDir.z);
    if (dir.lengthSq() < 0.001) dir.set(0, 0, -1);
    dir.normalize();
    this.placed = this.placed.filter((pl) => pl.kind !== 'torre_vigia');
    const towerX = p.x + dir.x * 10;
    const towerZ = p.z + dir.z * 10;
    const tower: PlacedStructure = {
      kind: 'torre_vigia',
      x: towerX,
      y: this.groundHeightAt(towerX, towerZ),
      z: towerZ,
      // Frente local +Z apontando de volta para o jogador.
      rot: Math.atan2(-dir.x, -dir.z),
      integrity: 2,
    };
    this.placed.push(tower);
    this.boatAboard = null;
    this.deckBoat = null;
    this.onBoatMode?.(false);
    this.rebuildPlaced();
    this.refreshPrompt();
    this.save();
    const startX = towerX - dir.x * 5;
    const startZ = towerZ - dir.z * 5;
    return {
      tower: {
        x: tower.x, y: tower.y, z: tower.z, rot: tower.rot,
        platformY: tower.y + WATCHTOWER.platformY,
      },
      start: {
        x: startX, z: startZ,
        y: this.groundHeightAt(startX, startZ) + CONFIG.player.eyeHeight,
        yaw: Math.atan2(-dir.x, -dir.z),
      },
      hand: this.handState(),
    };
  }

  /** Bancada v4: fixa a velocidade do casco para close parado. */
  benchBoatSpeed(speed: number): Record<string, unknown> {
    const pl = this.boatAboard ?? this.deckBoat;
    if (pl?.boat) pl.boat.speed = speed;
    return this.boatState();
  }

  /**
   * Bancada Camada 7 · v1: destilador destilando com fornada
   * pronta na frente do jogador, itens novos na mochila e o
   * estado dos tanques/alarme dos navios (na vila). Só monta a
   * cena do close — visual continua aguardando o olho dele.
   */
  /** Bancada v3: navio no porto, no leme andando, ou no convés. */
  /** Bancada v8: as embarcações em fila para close do casco. */
  benchBoats(): Record<string, unknown> {
    const p = this.lastPlayerPos;
    const dir = tmpVec.set(this.lastCamDir.x, 0, this.lastCamDir.z);
    if (dir.lengthSq() < 0.001) dir.set(0, 0, -1);
    dir.normalize();
    const side = { x: -dir.z, z: dir.x };
    const kinds = ['barco', 'jangada', 'barco_motor'] as const;
    this.placed = this.placed.filter(
      (pl) => !(kinds as readonly string[]).includes(pl.kind),
    );
    const out: Record<string, unknown>[] = [];
    kinds.forEach((kind, i) => {
      const x = p.x + dir.x * 9 + side.x * (i - 1) * 10;
      const z = p.z + dir.z * 9 + side.z * (i - 1) * 10;
      const pl: PlacedStructure = {
        kind, x, y: this.groundHeightAt(x, z) + 0.35, z,
        rot: Math.atan2(dir.x, dir.z) + 0.5,
        integrity: 1,
        boat: {
          speed: 0, throttle: 0, rudder: 0, grounded: false, cargoLogId: null,
          fuel: kind === 'barco_motor' ? 20 : 0,
        },
      };
      this.placed.push(pl);
      out.push({ kind, x, y: pl.y, z, rot: pl.rot });
    });
    this.rebuildPlaced();
    this.refreshShipVisuals();
    return { island: this.islandId, boats: out };
  }

  benchShip(
    mode: 'porto' | 'leme' | 'conves' | 'vela',
    index = 0,
  ): Record<string, unknown> {
    this.ensureVillageShips();
    const pl = this.shipPlaced(index) ?? this.shipPlaced(0);
    if (!pl?.boat) return { island: this.islandId, ship: null };
    if (mode === 'vela') {
      // Close externo: pano todo fora, jogador livre da embarcação.
      pl.boat.sail = { open: true, amount: 1 };
      pl.boat.throttle = 0;
      pl.boat.speed = 0;
      this.boatAboard = null;
      this.deckBoat = null;
      this.deckAnchor = null;
      this.onBoatMode?.(false);
    }
    if (mode === 'leme' || mode === 'conves') {
      // Bancada do leme já com pano fora: é a vista que tapava.
      pl.boat.sail = { open: true, amount: 1 };
      this.boatAboard = null;
      this.deckBoat = null;
      this.deckAnchor = null;
      this.boardBoat(pl);
      pl.boat.throttle = 2;
      pl.boat.speed = Math.max(pl.boat.speed, 2.4);
      this.refreshMotorControls(true);
      if (mode === 'conves') {
        this.disembarkBoat(this.currentPlayerPos ?? this.lastPlayerPos);
      }
    }
    this.rebuildPlaced();
    this.refreshShipVisuals();
    this.refreshPrompt();
    return {
      island: this.islandId,
      ship: {
        index: pl.shipIndex, x: pl.x, y: pl.y, z: pl.z, rot: pl.rot,
        speed: pl.boat.speed, throttle: pl.boat.throttle,
        level: pl.shipIndex !== undefined
          ? this.shipTanks.ships[pl.shipIndex]?.level : null,
      },
      boat: this.boatState(),
    };
  }

  benchLayer7(): Record<string, unknown> {
    const p = this.lastPlayerPos;
    const dir = tmpVec.set(this.lastCamDir.x, 0, this.lastCamDir.z);
    if (dir.lengthSq() < 0.001) dir.set(0, 0, -1);
    dir.normalize();
    this.placed = this.placed.filter((pl) => pl.kind !== 'destilador');
    const x = p.x + dir.x * 4.2;
    const z = p.z + dir.z * 4.2;
    const distiller: PlacedStructure = {
      kind: 'destilador',
      x, y: this.groundHeightAt(x, z), z,
      rot: Math.atan2(-dir.x, -dir.z),
      integrity: 1,
      distiller: { resin: 6, heat: 1, ready: 1, distilling: 42 },
    };
    this.placed.push(distiller);
    this.inventory.resina = Math.max(this.inventory.resina, 6);
    this.inventory.recipiente = Math.max(this.inventory.recipiente, 2);
    this.inventory.combustivel = Math.max(this.inventory.combustivel, 1);
    this.boatAboard = null;
    this.deckBoat = null;
    this.onBoatMode?.(false);
    this.rebuildPlaced();
    this.refreshCounts();
    this.refreshPrompt();
    this.refreshShipVisuals();
    this.save();
    return {
      island: this.islandId,
      distiller: {
        x: distiller.x, y: distiller.y, z: distiller.z,
        rot: distiller.rot, state: { ...distiller.distiller },
        prompt: this.distillerPrompt(distiller),
      },
      ships: this.shipTanks.ships.map((ship, i) => {
        const pl = this.shipPlaced(i);
        const tankPos = this.shipTankWorld(i);
        return {
          index: i, ...ship,
          placed: pl ? { x: pl.x, y: pl.y, z: pl.z, rot: pl.rot } : null,
          tankX: tankPos?.x ?? null, tankZ: tankPos?.z ?? null,
          prompt: this.shipPrompt(i),
        };
      }),
      alarmActive: shipAlarmActive(this.shipTanks, Date.now()),
      inventory: {
        resina: this.inventory.resina,
        recipiente: this.inventory.recipiente,
        combustivel: this.inventory.combustivel,
      },
    };
  }

  /** Bancada v4: desembarca sobre o convés na posição real. */
  benchDisembark(playerPos: THREE.Vector3): Record<string, unknown> {
    this.disembarkBoat(playerPos);
    return this.boatState();
  }

  benchLote(): Record<string, unknown> {
    const mk = (kind: ToolKind, parts: CraftedItem['parts']): CraftedItem => {
      const tool: CraftedItem = {
        id: `bench-${kind}`, kind, parts, quality: 1, reinforcements: {},
      };
      if (kind === 'tocha' || kind === 'lampiao') {
        tool.fuel = portableFuelSeconds(kind, parts);
        tool.lit = kind === 'tocha';
      }
      return tool;
    };
    const part = (role: CraftedItem['parts'][number]['role'], item: ItemId, qty = 1) => ({
      role, item, qty, origin: 'bancada', condition: 1,
    });
    this.crafted = this.crafted.filter((c) => !c.id.startsWith('bench-'));
    const torch = mk('tocha', [part('cabo', 'galho_seco'), part('amarra', 'fibra', 2)]);
    const lamp = mk('lampiao', [
      part('cabeca', 'pedra'), part('lamina', 'concha', 2),
      part('cabo', 'galho'), part('amarra', 'fibra'),
    ]);
    const rod = mk('vara_pesca', [
      part('cabo', 'galho', 2), part('amarra', 'corda'), part('lamina', 'pedra'),
    ]);
    const longSword = mk('espada_longa', [
      part('lamina', 'metal', 3), part('cabo', 'madeira', 2),
      part('amarra', 'corda_grossa'),
    ]);
    this.crafted.push(torch, lamp, rod, longSword);
    this.equippedId = torch.id;
    this.shellEquipped = false;
    const p = this.lastPlayerPos;
    const dir = tmpVec.set(this.lastCamDir.x, 0, this.lastCamDir.z).normalize();
    const lampPl: PlacedStructure = {
      kind: 'lampiao',
      x: p.x + dir.x * 2.6 - dir.z * 0.7,
      y: this.groundHeightAt(p.x + dir.x * 2.6, p.z + dir.z * 2.6),
      z: p.z + dir.z * 2.6 + dir.x * 0.7,
      rot: 0,
      lamp: { tool: { ...lamp, id: 'bench-lamp-placed', lit: true }, hung: false },
    };
    this.placed = this.placed.filter((pl) => pl.kind !== 'lampiao'
      && !isBoatKind(pl.kind)
      && pl.kind !== 'mesa' && pl.kind !== 'prensa_papel');
    this.placed.push(lampPl);
    // v13: mesa guardando itens com alvo e progresso parcial,
    // prensa com fibra/água/folha, caderno anotado e projetos.
    const benchAt = (forward: number, side: number) => {
      const x = p.x + dir.x * forward - dir.z * side;
      const z = p.z + dir.z * forward + dir.x * side;
      return { x, y: this.groundHeightAt(x, z), z };
    };
    const mesaSpot = benchAt(2.8, -1.5);
    this.placed.push({
      kind: 'mesa', ...mesaSpot, rot: Math.atan2(dir.x, dir.z) + 0.55,
      workbench: {
        mode: 'alvo', target: 'adaga',
        stored: [
          { item: 'pedra', condition: 1, origin: 'bancada' },
          { item: 'galho', condition: 0.8, origin: 'bancada' },
        ],
      },
    });
    const pressSpot = benchAt(2.8, 1.5);
    this.placed.push({
      kind: 'prensa_papel', ...pressSpot, rot: Math.atan2(dir.x, dir.z) + 0.55,
      press: { fiber: 5, water: 1, ready: 2, pressing: null },
    });
    this.inventory.papel = Math.max(this.inventory.papel, 4);
    this.inventory.folha_projeto = Math.max(this.inventory.folha_projeto, 2);
    this.inventory.fibra = Math.max(this.inventory.fibra, 9);
    this.inventory.concha_agua = Math.max(this.inventory.concha_agua, 1);
    this.inventory.caderno = 1;
    this.inventory.tabua = Math.max(this.inventory.tabua, 6);
    this.inventory.madeira = Math.max(this.inventory.madeira, 6);
    this.inventory.metal = Math.max(this.inventory.metal, 4);
    this.inventory.tecido = Math.max(this.inventory.tecido, 2);
    this.inventory.corda = Math.max(this.inventory.corda, 3);
    this.inventory.galho_seco = Math.max(this.inventory.galho_seco, 3);
    this.notebook = {
      pages: 5,
      notes: [{
        key: 'corda', selection: { fibra: 3 },
      }],
    };
    this.completedSelections = {
      corda: { fibra: 3 },
      adaga: { pedra: 1, galho: 1, fibra: 1 },
    };
    this.discoveries.add('corda');
    this.discoveries.add('adaga');
    this.discoveries.add('prensa_papel');
    this.discoveries.add('caderno');
    this.discoveries.add('folha_projeto');
    this.projects = [
      {
        key: 'jangada_vela',
        stored: [
          { item: 'tabua', condition: 1, origin: 'bancada' },
          { item: 'tabua', condition: 1, origin: 'bancada' },
          { item: 'tabua', condition: 0.9, origin: 'bancada' },
          { item: 'tabua', condition: 1, origin: 'bancada' },
          { item: 'tecido', condition: 1, origin: 'bancada' },
          { item: 'corda', condition: 1, origin: 'bancada' },
        ],
      },
      {
        key: 'barco_motor',
        stored: [
          { item: 'tabua', condition: 1, origin: 'bancada' },
          { item: 'tabua', condition: 1, origin: 'bancada' },
          { item: 'tabua', condition: 1, origin: 'bancada' },
          { item: 'tabua', condition: 1, origin: 'bancada' },
          { item: 'tabua', condition: 1, origin: 'bancada' },
          { item: 'metal', condition: 1, origin: 'bancada' },
          { item: 'metal', condition: 1, origin: 'bancada' },
          { item: 'galho_seco', condition: 1, origin: 'bancada' },
        ],
      },
    ];
    // Barco na água mais perto: procura em volta.
    let boatSpot: { x: number; z: number } | null = null;
    for (let r = 4; r < 90 && !boatSpot; r += 3) {
      for (let i = 0; i < 24; i++) {
        const a = (i / 24) * Math.PI * 2;
        const x = p.x + Math.cos(a) * r;
        const z = p.z + Math.sin(a) * r;
        if (this.groundHeightAt(x, z) < -0.8) { boatSpot = { x, z }; break; }
      }
    }
    if (boatSpot) {
      this.placed.push({
        kind: 'jangada', x: boatSpot.x, y: -0.12, z: boatSpot.z,
        rot: Math.atan2(-boatSpot.x, -boatSpot.z),
        boat: { speed: 0, grounded: false, cargoLogId: null },
      });
      this.placed.push({
        kind: 'barco_motor',
        x: boatSpot.x + 11, y: -0.12, z: boatSpot.z - 5,
        rot: Math.atan2(-boatSpot.x, -boatSpot.z),
        boat: {
          speed: 0, grounded: false, cargoLogId: null,
          fuel: MOTOR_INITIAL_FUEL,
        },
      });
    }
    this.rebuildPlaced();
    this.refreshCounts();
    this.refreshPanel();
    this.refreshHotbar();
    this.refreshHand();
    return {
      torchFuel: torch.fuel, lampFuel: lamp.fuel,
      boat: boatSpot, equipped: this.equipped()?.kind,
      notebook: this.notebook,
      projects: this.projects.map((project) => ({
        key: project.key,
        progress: projectProgress(
          project.key, this.selectionFromUnits(project.stored),
          { nearWorkbench: true },
        ).percent,
      })),
      mesa: mesaSpot, prensa: pressSpot,
    };
  }

  // --- v12: tocha, lampião, pesca e barco ------------------------------

  private portableTool(): CraftedItem | null {
    const tool = this.equipped();
    return tool && (tool.kind === 'tocha' || tool.kind === 'lampiao')
      ? tool : null;
  }

  /** Dentro d'água de verdade (v8): convés/ar sobre o mar não conta. */
  private portableFireInWater(pos: THREE.Vector3): boolean {
    return portableFireSubmerged({
      groundY: this.groundHeightAt(pos.x, pos.z),
      feetY: pos.y - CONFIG.player.eyeHeight,
      onBoat: !!(this.boatAboard || this.deckBoat),
    });
  }

  // --- Camada 6 · v12: embarcação queimando afunda ---------------------
  // O fogo sobre a água queima até uma parte variada (limiar
  // sorteado por incêndio), abre vazamento no lado/ponta da
  // queima, a água entra e pesa, o casco inclina para onde ela
  // acumula, desce apagando o fogo ao encostar na água e pousa
  // naufragado no fundo, com marcas e desmonte onde parou.

  private boatSinking(pl: PlacedStructure): BoatSinkingState | null {
    if (!isBoatKind(pl.kind) || !pl.boat) return null;
    if (!pl.boat.sinking) pl.boat.sinking = initialBoatSinking();
    return pl.boat.sinking;
  }

  /** Fundo sob o casco e profundidade até pousar (m). */
  private boatBottom(pl: PlacedStructure): {
    ground: number; bottomY: number; bottomDepth: number; onWater: boolean;
  } {
    const ground = this.groundHeightAt(pl.x, pl.z);
    const bottomY = ground + 0.08;
    return {
      ground,
      bottomY,
      bottomDepth: Math.max(0, -0.04 - bottomY),
      onWater: ground < -0.25,
    };
  }

  /**
   * Parte mais queimada da embarcação agora, lida dos nós de
   * fogo dela; de quebra grava as marcas de queimadura que
   * ficam na madeira depois que o fogo apaga.
   */
  private boatBurnState(pl: PlacedStructure): {
    worstPart: BoatBurnPart | null;
    progress: number;
    localX: number;
    localZ: number;
    burning: boolean;
    marksChanged: boolean;
  } {
    const sinking = this.boatSinking(pl);
    let worstPart: BoatBurnPart | null = null;
    let progress = 0;
    let localX = 0;
    let localZ = 0;
    let burning = false;
    let marksChanged = false;
    for (const [id, node] of this.fireNodes) {
      const meta = this.fireMeta.get(id);
      if (meta?.kind !== 'placed' || meta.pl !== pl || !meta.part) continue;
      const part = meta.part as BoatBurnPart;
      if (sinking && node.charred > (sinking.burnMarks[part] ?? 0)) {
        const before = sinking.burnMarks[part] ?? 0;
        sinking.burnMarks[part] = node.charred;
        if (Math.floor(before * 5) !== Math.floor(node.charred * 5)) {
          marksChanged = true;
        }
      }
      if (node.burning) burning = true;
      const partProgress = boatPartBurnProgress(
        node.charred, fireCoverage(node),
      );
      if (partProgress > progress) {
        progress = partProgress;
        worstPart = part;
        const origin = node.origin ?? node;
        const local = boatWorldToLocal(pl, origin.x, origin.z);
        localX = local.x;
        localZ = local.z;
      }
    }
    return { worstPart, progress, localX, localZ, burning, marksChanged };
  }

  /** Solta o jogador do casco alagado: ele nada, não afunda junto. */
  private releasePlayerFromSinkingBoat(
    pl: PlacedStructure,
    playerPos: THREE.Vector3,
  ): void {
    if (this.boatAboard !== pl && this.deckBoat !== pl) return;
    const spec = isBoatKind(pl.kind) ? BOAT_DECK_SPECS[pl.kind] : null;
    const side = this.boatSinking(pl)?.leakSide === 1 ? -1 : 1;
    const at = spec
      ? boatLocalToWorld(pl, side * (spec.halfWidth + 1.1), 0)
      : { x: pl.x + 2, z: pl.z };
    playerPos.set(at.x, CONFIG.player.swimEyeHeight, at.z);
    this.lastPlayerPos.copy(playerPos);
    this.prevPlayerPos.copy(playerPos);
    this.hasPrevPos = true;
    this.boatAboard = null;
    this.deckBoat = null;
    this.motorBraking = false;
    this.onBoatMode?.(false);
    this.hideMotorControls();
    sounds.boat('desembarcar', pl, 0.9);
    this.showTextPopup(
      'O convés alagou — você se soltou e está nadando', pl.kind,
    );
    this.refreshHand();
    this.refreshPrompt();
  }

  /**
   * Avança vazamento/alagamento de todas as embarcações e os
   * sons do evento real: rombo abrindo, água entrando, casco
   * rangendo com o peso/inclinação, borbulho afundando e o
   * pouso no fundo. O apagar do fogo ao descer até a água é
   * do sistema de incêndio (nó encostando apaga chiando).
   */
  private updateBoatSinking(
    dt: number,
    playerPos: THREE.Vector3,
  ): void {
    let changed = false;
    for (const pl of [...this.placed]) {
      if (!isBoatKind(pl.kind) || !pl.boat) continue;
      const sinking = this.boatSinking(pl)!;
      const burn = this.boatBurnState(pl);
      if (burn.marksChanged) {
        this.rebuildPlaced();
        changed = true;
      }
      const bottom = this.boatBottom(pl);
      if (burn.burning && bottom.onWater && !sinking.wrecked) {
        armBoatLeak(sinking, Math.random(), Math.random());
      }
      if (!sinking.leakPart && !burn.burning) continue;
      if (sinking.wrecked) continue;
      const spec = BOAT_DECK_SPECS[pl.kind];
      const events = advanceBoatSinking(sinking, dt, {
        worstPart: burn.worstPart,
        burnProgress: burn.progress,
        burnLocalX: burn.localX,
        burnLocalZ: burn.localZ,
        halfWidth: spec.halfWidth,
        halfLength: spec.halfLength,
        onWater: bottom.onWater,
        bottomDepth: bottom.bottomDepth,
        rollSide: Math.random(),
      });
      for (const event of events) {
        changed = true;
        if (event.kind === 'vazamento-abriu') {
          sounds.boat('vazamento', pl, 0.85);
          sounds.boat('rangendo', pl, 0.7);
          const part = event.part
            ? BOAT_PART_LABELS[event.part] : 'casco';
          const side = sinking.leakSide > 0 ? 'estibordo' : 'bombordo';
          const along = sinking.leakAlong > 0.3 ? ', para a proa'
            : sinking.leakAlong < -0.3 ? ', para a popa' : '';
          this.showTextPopup(
            `O fogo abriu um vazamento no ${part} (${side}${along}) — água entrando!`,
            pl.kind,
          );
          this.rebuildPlaced();
        } else if (event.kind === 'convés-alagado') {
          this.releasePlayerFromSinkingBoat(pl, playerPos);
        } else if (event.kind === 'naufragou') {
          pl.boat.speed = 0;
          pl.boat.grounded = true;
          if (pl.boat.throttle !== undefined) pl.boat.throttle = 0;
          if (!sinking.salvageReady) {
            sinking.salvage = boatSalvageYield(
              pl.kind, sinking.burnMarks, pl.burnedParts ?? [],
            );
            sinking.salvageReady = true;
            sinking.salvageTotal = Object.values(sinking.salvage)
              .reduce((sum, qty) => sum + qty, 0);
          }
          // Carga solta no fundo junto do naufrágio.
          const cargo = pl.boat.cargoLogId
            ? this.logs.find((l) => l.id === pl.boat!.cargoLogId) : null;
          if (cargo) {
            cargo.state = 'chao';
            cargo.y = this.logRestY(cargo);
            pl.boat.cargoLogId = null;
            this.syncLogVisual(cargo);
          }
          this.releasePlayerFromSinkingBoat(pl, playerPos);
          sounds.boat('naufragou', pl, 1);
          this.showTextPopup(
            'A embarcação naufragou no fundo — desmontável onde pousou',
            pl.kind,
          );
          this.rebuildPlaced();
        }
      }
      // Sons contínuos amarrados ao alagamento real, perto do
      // jogador: água entrando pelo rombo, rangido conforme a
      // inclinação muda e borbulho conforme desce.
      if (sinking.leakPart && !sinking.wrecked && bottom.onWater) {
        let timers = this.sinkingSoundT.get(pl);
        if (!timers) {
          timers = {
            water: 0.4, creak: 1.6, sink: 1.1,
            lastSink: sinking.sinkDepth, lastList: sinking.listRoll,
          };
          this.sinkingSoundT.set(pl, timers);
        }
        const near = Math.hypot(
          pl.x - playerPos.x, pl.z - playerPos.z,
        ) < 55;
        timers.water -= dt;
        timers.creak -= dt;
        timers.sink -= dt;
        if (near && timers.water <= 0) {
          timers.water = 1.5 - sinking.flood * 0.7 + Math.random() * 0.7;
          sounds.boat('agua-entrando', pl, 0.25 + sinking.flood * 0.75);
        }
        const listMoved = Math.abs(sinking.listRoll - timers.lastList)
          + Math.abs(sinking.pitch) * 0.4;
        if (near && timers.creak <= 0
          && (listMoved > 0.035 || sinking.flood > 0.35)) {
          timers.creak = 2.6 + Math.random() * 2.4;
          timers.lastList = sinking.listRoll;
          sounds.boat('rangendo', pl, 0.3 + sinking.flood * 0.7);
        }
        if (near && timers.sink <= 0
          && sinking.sinkDepth > timers.lastSink + 0.05) {
          timers.sink = 1.4 + Math.random() * 1.1;
          timers.lastSink = sinking.sinkDepth;
          sounds.boat('afundando', pl, 0.3 + sinking.flood * 0.7);
        }
        if (sinking.flood > 0.02) {
          this.sinkingSaveT -= dt;
          if (this.sinkingSaveT <= 0) {
            this.sinkingSaveT = 2;
            changed = true;
          }
        }
      }
    }
    if (changed) this.save();
  }

  /** Próximo item desmontável do naufrágio e a ferramenta dele. */
  private boatSalvageNext(pl: PlacedStructure): {
    item: ItemId;
    qty: number;
    tools: string[];
    toolLabel: string;
  } | null {
    const sinking = this.boatSinking(pl);
    if (!sinking?.wrecked) return null;
    const order: ItemId[] = ['tabua', 'madeira', 'corda', 'tecido', 'metal'];
    for (const item of order) {
      const qty = sinking.salvage[item] ?? 0;
      if (qty <= 0) continue;
      if (item === 'metal') {
        return {
          item, qty,
          tools: ['martelo', 'martelo_pedra', 'picareta', 'picareta_reforcada'],
          toolLabel: 'martelo ou picareta',
        };
      }
      if (item === 'corda' || item === 'tecido') {
        return {
          item, qty,
          tools: ['adaga', 'espada', 'espada_longa', 'faca', 'faca_pedra'],
          toolLabel: 'adaga ou faca',
        };
      }
      return {
        item, qty,
        tools: ['machado', 'machado_grande'],
        toolLabel: 'machado',
      };
    }
    return null;
  }

  private boatSalvagePrompt(pl: PlacedStructure): string {
    const next = this.boatSalvageNext(pl);
    if (!next) return 'Naufrágio queimado já desmontado';
    const tool = this.equipped();
    const label = ITEM_META[next.item].label.toLowerCase();
    return tool && next.tools.includes(tool.kind)
      ? `Desmontar o naufrágio queimado: ${label} (${next.qty} restantes)`
      : `Naufrágio queimado: ${label} — precisa de ${next.toolLabel}`;
  }

  /** Clique com a ferramenta certa desmonta o naufrágio (v12). */
  private salvageBoatWreck(pl: PlacedStructure, tool: CraftedItem): void {
    const next = this.boatSalvageNext(pl);
    if (!next) {
      this.hitWithTool(tool, 'estrutura', pl, 0.02,
        'Naufrágio já desmontado');
      return;
    }
    if (!next.tools.includes(tool.kind)) {
      this.hitWithTool(
        tool, 'estrutura', pl, 0.03,
        `${ITEM_META[next.item].label} do naufrágio — precisa de ${next.toolLabel}`,
      );
      return;
    }
    const sinking = this.boatSinking(pl)!;
    sinking.salvage[next.item] = Math.max(
      0, (sinking.salvage[next.item] ?? 0) - 1,
    );
    sounds.impact('madeira', pl);
    this.wearTool(tool, 0.04);
    this.gainItem(next.item, 1);
    if (!this.boatSalvageNext(pl)) {
      // Desmontou tudo: o casco some onde pousou, sem resíduo
      // invisível bloqueando a água. Navio desmontado não
      // renasce na vaga do porto (v3).
      this.markShipDestroyed(pl);
      this.placed = this.placed.filter((other) => other !== pl);
      this.sinkingSoundT.delete(pl);
      if (this.aimedBoat === pl) this.aimedBoat = null;
      this.syncFireNodes();
      this.rebuildPlaced();
      this.showTextPopup('O naufrágio foi todo desmontado', pl.kind);
    } else {
      this.rebuildPlaced();
    }
    this.refreshPrompt();
    this.save();
  }

  /**
   * Fogo que pega (Camada 6 · v9): registra os nós inflamáveis
   * das entidades reais — construções, embarcações (casco na
   * água não pega; convés/vela/cabine pegam), naufrágio, cabana,
   * galho seco/verde, troncos, pátio/aparato, casas/bancas/
   * poço/ponte-píer/caixas/barris da vila e a madeira da
   * fogueira (nó espelho: espalha e recebe, quem queima é ela).
   */
  private syncFireNodes(): void {
    interface Desired {
      id: string;
      label: string;
      x: number; y: number; z: number;
      radius: number;
      material: FlammableMaterial;
      fuelSeconds: number;
      waterContact: boolean;
      external?: boolean;
      shape?: FireShape;
      meta: {
        kind: 'placed' | 'log' | 'resource' | 'exploration' | 'village' | 'yard' | 'campfire' | 'remnant';
        pl?: PlacedStructure;
        part?: string;
        log?: PhysicalLog;
        item?: ResourceItem;
        secondsPerUnit?: number;
      };
    }
    const desired: Desired[] = [];
    const waterAt = (x: number, y: number, z: number): boolean =>
      y <= 0.12 && this.groundHeightAt(x, z) < 0.12;
    // Formato real da peça (v12): dimensões, disposição,
    // espessura, exposição e veio mandam no caminho da frente.
    const shape = (
      hx: number, hy: number, hz: number, yaw: number,
      thickness: number, exposure: number, grain: FireAxis,
      pitch = 0, roll = 0,
    ): FireShape => fireShapeBox({
      half: { x: hx, y: hy, z: hz },
      yaw, pitch, roll, thickness, exposure, grain,
    });
    const kindCount = new Map<string, number>();

    for (const pl of this.placed) {
      const index = kindCount.get(pl.kind) ?? 0;
      kindCount.set(pl.kind, index + 1);
      const base = `colocada:${pl.kind}:${index}`;
      const burned = new Set(pl.burnedParts ?? []);
      const add = (
        part: string, label: string, dy: number, radius: number,
        fuelSeconds: number, material: FlammableMaterial = 'madeira-seca',
        external = false, partShape?: FireShape,
        localOffset: { x: number; z: number } = { x: 0, z: 0 },
      ): void => {
        if (burned.has(part)) return;
        // Peça da embarcação acompanha o balanço da onda (v13):
        // centro e formato inclinam com o casco, não com o plano.
        const at = isBoatKind(pl.kind)
          ? boatLocalPointToWorld(pl, localOffset.x, dy, localOffset.z)
          : { ...boatLocalToWorld(pl, localOffset.x, localOffset.z),
            y: pl.y + dy - (pl.drop ?? 0) };
        desired.push({
          id: `${base}:${part}`, label,
          x: at.x, y: at.y, z: at.z,
          radius, material, fuelSeconds, external, shape: partShape,
          waterContact: waterAt(at.x, at.y, at.z),
          meta: { kind: external ? 'campfire' : 'placed', pl, part },
        });
      };
      if (isCampfireKind(pl.kind)) {
        add('madeira', 'Madeira da fogueira', 0.35,
          Math.max(0.7, campfireRadius(pl.kind)), 9999, 'madeira-seca', true,
          shape(0.55, 0.28, 0.55, pl.rot, 0.12, 0.95, 'x'));
      } else if (!pl.collapsed) {
        const boatPitch = pl.pitch ?? pl.boat?.sinking?.pitch ?? 0;
        const boatRoll = pl.roll ?? pl.boat?.sinking?.listRoll ?? 0;
        if (pl.kind === 'abrigo') add('estrutura', 'Abrigo', 1.0, 1.7, 190,
          'madeira-seca', false, shape(1.5, 1.0, 1.25, pl.rot, 0.16, 0.82, 'z'));
        else if (pl.kind === 'abrigo_reforcado') add('estrutura', 'Abrigo reforçado', 1.1, 1.9, 280,
          'madeira-seca', false, shape(1.8, 1.15, 1.5, pl.rot, 0.24, 0.75, 'z'));
        else if (pl.kind === 'mesa') add('estrutura', 'Mesa de trabalho', 0.7, 1.0, 100,
          'madeira-seca', false, shape(0.95, 0.45, 0.55, pl.rot, 0.13, 0.82, 'x'));
        else if (pl.kind === 'prensa_papel') add('estrutura', 'Prensa de papel', 0.7, 1.0, 120,
          'madeira-seca', false, shape(0.85, 0.5, 0.6, pl.rot, 0.15, 0.8, 'x'));
        else if (pl.kind === 'destilador') add('estrutura', 'Destilador primitivo', 0.8, 1.0, 150,
          'madeira-seca', false, shape(0.85, 0.65, 0.6, pl.rot, 0.15, 0.8, 'x'));
        else if (pl.kind === 'torre_vigia') add('estrutura', 'Torre de vigia', 2.2, 1.6, 260,
          'madeira-seca', false, shape(0.95, 2.6, 0.95, pl.rot, 0.22, 0.88, 'y'));
        else if (pl.kind === 'lampiao') add('estrutura', 'Lampião', 0.5, 0.45, 45,
          'madeira-seca', false, shape(0.24, 0.36, 0.24, pl.rot, 0.06, 0.9, 'y'));
        else if (pl.kind === 'barco') {
          add('casco', 'Casco do barco', 0.18, 1.7, 210,
            'madeira-seca', false,
            shape(0.9, 0.3, 2.45, pl.rot, 0.3, 0.55, 'z', boatPitch, boatRoll));
          add('conves', 'Convés e banco do barco', 0.62, 1.25, 130,
            'madeira-seca', false,
            shape(0.78, 0.13, 2.0, pl.rot, 0.12, 0.86, 'z', boatPitch, boatRoll),
            { x: 0, z: -0.3 });
        } else if (pl.kind === 'jangada') {
          add('plataforma', 'Plataforma da jangada', 0.28, 1.8, 170,
            'madeira-seca', false,
            shape(1.3, 0.2, 2.7, pl.rot, 0.34, 0.72, 'z', boatPitch, boatRoll));
          add('mastro', 'Mastro da jangada', 1.7, 0.55, 95,
            'madeira-seca', false,
            shape(0.1, 1.75, 0.1, pl.rot, 0.14, 0.92, 'y', boatPitch, boatRoll),
            { x: 0, z: 0.7 });
          add('vela', 'Vela da jangada', 2.35, 1.15, 50, 'vela', false,
            shape(1.05, 1.05, 0.04, pl.rot, 0.025, 1, 'y', boatPitch, boatRoll),
            { x: 0, z: 0.7 });
        } else if (pl.kind === 'barco_motor') {
          add('casco', 'Casco do barco a motor', 0.2, 2.0, 300,
            'madeira-seca', false,
            shape(1.05, 0.36, 3.0, pl.rot, 0.38, 0.5, 'z', boatPitch, boatRoll));
          add('conves', 'Convés do barco a motor', 0.72, 1.4, 150,
            'madeira-seca', false,
            shape(0.95, 0.13, 2.6, pl.rot, 0.14, 0.86, 'z', boatPitch, boatRoll),
            { x: 0, z: -0.4 });
          add('cabine', 'Cabine do barco a motor', 1.25, 1.25, 170,
            'madeira-seca', false,
            shape(0.82, 0.68, 1.0, pl.rot, 0.16, 0.72, 'y', boatPitch, boatRoll),
            { x: 0, z: 1.45 });
        } else if (pl.kind === 'navio') {
          // Navio pilotável (v3): queima por parte acompanhando
          // o casco; casco consumido na água abre vazamento e
          // afunda como as outras embarcações; tanque queimado
          // zera o combustível e não dá mais para roubar.
          const side = shipTankSide(pl.shipIndex ?? 0);
          add('casco', 'Casco do navio', 0.85, 4.4, 560,
            'madeira-seca', false,
            shape(2.2, 0.62, 6.9, pl.rot, 0.34, 0.62, 'z', boatPitch, boatRoll));
          add('conves', 'Convés do navio', 1.3, 3.4, 300,
            'madeira-seca', false,
            shape(1.95, 0.14, 6.3, pl.rot, 0.16, 0.88, 'z', boatPitch, boatRoll));
          add('cabine', 'Cabine do navio', 2.2, 2.1, 280,
            'madeira-seca', false,
            shape(1.45, 0.95, 1.7, pl.rot, 0.18, 0.78, 'y', boatPitch, boatRoll),
            { x: 0, z: -3.4 });
          add('mastro', 'Mastro do navio', 4.4, 1.4, 180,
            'madeira-seca', false,
            shape(0.14, 3.2, 0.14, pl.rot, 0.2, 0.94, 'y', boatPitch, boatRoll),
            { x: 0, z: 1.6 });
          add('vela', 'Vela enrolada do navio', 6.5, 1.9, 80, 'vela', false,
            shape(2.05, 0.2, 0.2, pl.rot, 0.05, 1, 'x', boatPitch, boatRoll),
            { x: 0, z: 1.6 });
          add('tanque', 'Tanque de combustível do navio', 2.2, 1.25, 140,
            'madeira-seca', false,
            shape(0.88, 0.95, 0.88, pl.rot, 0.12, 0.9, 'y', boatPitch, boatRoll),
            { x: side * SHIP_DECK_ITEMS.tank.x, z: SHIP_DECK_ITEMS.tank.z });
        }
      }
    }

    for (const log of this.logs) {
      const green = log.size === 'galho';
      desired.push({
        id: `tronco:${log.id}`,
        label: green ? 'Galho verde' : log.size === 'medio' ? 'Tronco médio' : 'Tronco grande',
        x: log.x, y: log.y + 0.32, z: log.z,
        radius: green ? 0.85 : log.size === 'medio' ? 1.15 : 1.55,
        material: green ? 'galho-verde' : 'madeira-seca',
        fuelSeconds: green ? 60 : log.size === 'medio' ? 150 : 230,
        waterContact: waterAt(log.x, log.y + 0.1, log.z),
        shape: shape(
          LOG_SPECS[log.size].radius, LOG_SPECS[log.size].radius,
          LOG_SPECS[log.size].length / 2, log.rot,
          LOG_SPECS[log.size].radius * 2, 0.68, 'z',
        ),
        meta: { kind: 'log', log },
      });
    }

    for (const item of this.items) {
      if (item.type !== 'galho' && item.type !== 'galho_seco') continue;
      const id = `recurso:${item.id}`;
      const existing = this.fireNodes.get(id);
      const near = Math.hypot(
        item.x - this.lastPlayerPos.x, item.z - this.lastPlayerPos.z,
      ) < 95;
      if (!near && !existing?.burning) continue;
      if (!item.available && !existing) continue;
      desired.push({
        id,
        label: item.type === 'galho' ? 'Galho verde' : 'Galho seco',
        x: item.x, y: item.y + 0.18, z: item.z,
        radius: 0.55 * item.scale,
        material: item.type === 'galho' ? 'galho-verde' : 'madeira-seca',
        fuelSeconds: 42,
        waterContact: waterAt(item.x, item.y + 0.05, item.z),
        shape: shape(
          0.07 * item.scale, 0.07 * item.scale, 0.55 * item.scale,
          item.rotation, 0.09, 0.9, 'z',
        ),
        meta: { kind: 'resource', item },
      });
    }

    for (const anchor of this.exploration.fireAnchors()) {
      const existing = this.fireNodes.get(anchor.id);
      if (anchor.units <= 0 && !existing) continue;
      const secondsPerUnit = anchor.material === 'vela' ? 16
        : anchor.material === 'corda' ? 14 : 34;
      desired.push({
        id: anchor.id, label: anchor.label,
        x: anchor.x, y: anchor.y, z: anchor.z,
        radius: anchor.radius, material: anchor.material,
        fuelSeconds: Math.max(20, anchor.maxUnits * secondsPerUnit),
        waterContact: waterAt(anchor.x, anchor.y - anchor.radius * 0.55, anchor.z),
        shape: fireShapeBox(anchor.shape),
        meta: { kind: 'exploration', secondsPerUnit },
      });
    }

    if (this.yard) {
      const yard = this.yard;
      desired.push({
        id: 'patio:estrutura', label: 'Pátio do aparato',
        x: yard.x, y: yard.y + 0.7, z: yard.z, radius: 2.4,
        material: 'madeira-seca', fuelSeconds: 220,
        waterContact: waterAt(yard.x, yard.y + 0.2, yard.z),
        shape: shape(3.6, 0.35, 3.6, yard.rot, 0.2, 0.8, 'x'),
        meta: { kind: 'yard', part: 'estrutura' },
      });
      if (yard.upgrades.elevacao) {
        desired.push({
          id: 'patio:elevacao', label: 'Elevação do aparato',
          x: yard.x, y: yard.y + 2.2, z: yard.z, radius: 1.8,
          material: 'madeira-seca', fuelSeconds: 200,
          waterContact: false,
          shape: shape(1.5, 1.9, 1.5, yard.rot, 0.24, 0.88, 'y'),
          meta: { kind: 'yard', part: 'elevacao' },
        });
      }
      if (yard.upgrades.cobertura) {
        desired.push({
          id: 'patio:cobertura', label: 'Cobertura do aparato',
          x: yard.x, y: yard.y + 3.4, z: yard.z, radius: 2.2,
          material: 'madeira-seca', fuelSeconds: 180,
          waterContact: false,
          shape: shape(2.1, 0.35, 2.1, yard.rot, 0.12, 0.92, 'x'),
          meta: { kind: 'yard', part: 'cobertura' },
        });
      }
    }

    if (ACTIVE_ISLAND === 'vila') {
      VILLAGE_HOUSES.forEach((house, i) => {
        const y = this.groundHeightAt(house.x, house.z);
        desired.push({
          id: `vila:casa:${i}`, label: 'Casa da vila',
          x: house.x, y: y + 2.3 * house.scale, z: house.z,
          radius: 4.4 * house.scale, material: 'madeira-seca',
          fuelSeconds: 560, waterContact: false,
          shape: shape(
            3.9 * house.scale, 2.6 * house.scale, 3.3 * house.scale,
            house.rot, 0.22, 0.72, 'y',
          ),
          meta: { kind: 'village' },
        });
      });
      // Ponte/píer em trechos: convés acima da água pega; o fogo
      // anda trecho a trecho e a parte na água não sustenta chama.
      for (let z = 65; z <= 97; z += 6.4) {
        desired.push({
          id: `vila:ponte:${Math.round(z)}`, label: 'Ponte do porto',
          x: VILLAGE_PORT.x, y: VILLAGE_PORT.deckY + 0.22, z,
          radius: 2.5, material: 'madeira-seca', fuelSeconds: 170,
          waterContact: false,
          shape: shape(1.35, 0.16, 3.2, 0, 0.18, 0.85, 'z'),
          meta: { kind: 'village' },
        });
      }
      VILLAGE_CRATES.forEach((crate, i) => {
        const { x, z, y: dy } = crate;
        const baseY = z > 78 ? VILLAGE_PORT.deckY + 0.1
          : this.groundHeightAt(x, z);
        desired.push({
          id: `vila:caixa:${i}`, label: 'Caixa de madeira',
          x, y: baseY + 0.55 + dy, z, radius: 0.75,
          material: 'madeira-seca', fuelSeconds: 85,
          waterContact: waterAt(x, baseY + 0.1, z),
          shape: shape(0.46, 0.46, 0.46, crate.rot, 0.12, 0.78, 'x'),
          meta: { kind: 'village' },
        });
      });
      VILLAGE_BARRELS.forEach(({ x, z }, i) => {
        const baseY = z > 78 ? VILLAGE_PORT.deckY + 0.1
          : this.groundHeightAt(x, z);
        desired.push({
          id: `vila:barril:${i}`, label: 'Barril de madeira',
          x, y: baseY + 0.55, z, radius: 0.6,
          material: 'madeira-seca', fuelSeconds: 80,
          waterContact: waterAt(x, baseY + 0.1, z),
          shape: shape(0.42, 0.5, 0.42, 0, 0.16, 0.72, 'y'),
          meta: { kind: 'village' },
        });
      });
      VILLAGE_STALLS.forEach((stall, i) => {
        const { x, z } = stall;
        desired.push({
          id: `vila:banca:${i}`, label: 'Banca da feira',
          x, y: this.groundHeightAt(x, z) + 1.5, z, radius: 1.7,
          material: 'vela', fuelSeconds: 95, waterContact: false,
          shape: shape(1.45, 0.75, 0.95, stall.rot, 0.04, 0.96, 'x'),
          meta: { kind: 'village' },
        });
      });
      // Navios (v3) queimam como embarcação colocada, por
      // parte e acompanhando o casco — sem nó estático aqui.
      desired.push({
        id: 'vila:poco', label: 'Telhado do poço',
        x: VILLAGE_CENTER.x,
        y: this.groundHeightAt(VILLAGE_CENTER.x, VILLAGE_CENTER.z) + 2.4,
        z: VILLAGE_CENTER.z, radius: 1.5, material: 'madeira-seca',
        fuelSeconds: 120, waterContact: false,
        shape: shape(1.25, 0.42, 1.25, 0.4, 0.12, 0.9, 'x'),
        meta: { kind: 'village' },
      });
    }

    const seen = new Set<string>();
    const keepAshRemnant = (old: FireNode): void => {
      if (!old.consumed) return;
      const remnantId = `${old.id}:cinza:${Math.round(old.x * 10)}:${Math.round(old.z * 10)}`;
      if (!this.fireNodes.has(remnantId)) {
        const remnant = { ...old, id: remnantId, origin: old.origin ? { ...old.origin } : null };
        this.fireNodes.set(remnantId, remnant);
        this.fireMeta.set(remnantId, { kind: 'remnant' });
        this.savedFire[remnantId] = saveFireNode(remnant);
      }
    };
    for (const want of desired) {
      seen.add(want.id);
      let node = this.fireNodes.get(want.id);
      const oldMeta = this.fireMeta.get(want.id);
      // Peça nova ocupando o id de uma consumida (reconstruída,
      // renascida ou índice deslocado): cinza antiga fica como
      // resíduo no lugar dela e a peça nova nasce inteira (v10).
      const identityChanged = !!node && !!oldMeta && (
        (want.meta.pl !== undefined && oldMeta.pl !== want.meta.pl)
        || (want.meta.log !== undefined && oldMeta.log !== want.meta.log)
        || (want.meta.item !== undefined && oldMeta.item !== want.meta.item)
      );
      const rebuilt = !!node?.consumed && (
        want.meta.kind === 'yard'
        || (want.meta.kind === 'resource' && want.meta.item?.available === true)
      );
      if (node && (identityChanged || rebuilt)) {
        keepAshRemnant(node);
        this.removeFireVisual(want.id);
        node = createFireNode(want);
        this.fireNodes.set(want.id, node);
        delete this.savedFire[want.id];
        if (want.meta.kind === 'village') {
          this.exploration.village?.setBurned(want.id, false);
        }
      } else if (!node) {
        node = createFireNode(want);
        restoreFireNode(node, this.savedFire[want.id]);
        this.fireNodes.set(want.id, node);
        // Save com peça consumida que voltou a existir porque foi
        // reconstruída/renasceu: mesmo tratamento do resíduo.
        const restoredRebuilt = node.consumed && (
          want.meta.kind === 'yard'
          || (want.meta.kind === 'resource' && want.meta.item?.available === true)
        );
        if (restoredRebuilt) {
          keepAshRemnant(node);
          node = createFireNode(want);
          this.fireNodes.set(want.id, node);
          delete this.savedFire[want.id];
        }
      } else {
        // Origem acompanha a peça em movimento (barco/tronco,
        // inclusive inclinando ao afundar): a frente continua
        // no mesmo ponto do FORMATO dela, não flutuando no
        // ponto do mundo onde a tocha encostou.
        const originLocal = node.origin
          ? fireWorldToLocal(node, node.origin) : null;
        node.label = want.label;
        node.x = want.x;
        node.y = want.y;
        node.z = want.z;
        node.radius = want.radius;
        node.material = want.material;
        node.waterContact = want.waterContact;
        node.external = want.external === true;
        if (want.shape) node.shape = want.shape;
        if (originLocal) node.origin = fireLocalToWorld(node, originLocal);
      }
      this.fireMeta.set(want.id, want.meta);
      if (want.meta.kind === 'village') {
        this.exploration.village?.setBurned(want.id, node.consumed);
      }
      // Fogueira espelho: queimando = fogueira acesa de verdade.
      if (want.meta.kind === 'campfire' && want.meta.pl) {
        const lit = want.meta.pl.fire?.state === 'acesa';
        node.burning = lit;
        node.intensity = lit
          ? Math.max(0.35, fireIntensity(want.meta.pl.kind as CampfireKind, want.meta.pl.fire!))
          : 0;
        node.consumed = false;
        node.remaining = node.fuelSeconds;
      }
    }
    for (const [id, node] of [...this.fireNodes]) {
      if (seen.has(id)) continue;
      if (this.fireMeta.get(id)?.kind === 'remnant') continue;
      this.savedFire[id] = saveFireNode(node);
      if (node.consumed) {
        // Peça sumiu consumida: cinza e fumaça ficam no lugar
        // como resíduo (v10), sem bloquear peça nova no mesmo id.
        this.fireMeta.set(id, { kind: 'remnant' });
        continue;
      }
      // Nó que sumiu do mundo (coletado/desmontado): apaga junto,
      // guardando o estado salvo se voltar a existir.
      this.fireNodes.delete(id);
      this.fireMeta.delete(id);
      this.removeFireVisual(id);
    }
    // Cinza salva de peça que não existe mais no mundo volta
    // como resíduo no lugar onde queimou (save v10 com retrato).
    for (const [id, saved] of Object.entries(this.savedFire)) {
      if (seen.has(id) || this.fireNodes.has(id) || !saved.consumed) continue;
      if (saved.x === undefined || saved.y === undefined || saved.z === undefined
        || !saved.material || !saved.fuelSeconds) continue;
      const node = createFireNode({
        id,
        label: saved.label ?? 'Cinza',
        x: saved.x, y: saved.y, z: saved.z,
        radius: saved.radius ?? 1,
        material: saved.material,
        fuelSeconds: saved.fuelSeconds,
      });
      restoreFireNode(node, saved);
      if (!node.consumed) continue;
      this.fireNodes.set(id, node);
      this.fireMeta.set(id, { kind: 'remnant' });
    }
  }

  private removeFireVisual(id: string): void {
    const visual = this.wildfireVisuals.get(id);
    if (!visual) return;
    this.fireGroup.remove(visual.group);
    this.wildfireVisuals.delete(id);
  }

  /** Nó inflamável mirado dentro do alcance (tocha acesa). */
  private aimedFireNode(): FireNode | null {
    this.syncFireNodes();
    const origin = this.lastPlayerPos;
    const dir = this.lastCamDir;
    const reach = CONFIG.resources.interactRadius + 1.6;
    let best: FireNode | null = null;
    let bestScore = Infinity;
    for (const node of this.fireNodes.values()) {
      if (node.consumed) continue;
      const dx = node.x - origin.x;
      const dy = node.y - origin.y;
      const dz = node.z - origin.z;
      const dist = Math.hypot(dx, dy, dz);
      if (dist > reach + node.radius) continue;
      const dot = dist > 0.001
        ? (dx * dir.x + dy * dir.y + dz * dir.z) / dist : 1;
      // Cone generoso para alvo grande encostado (casco, casa).
      const cone = dist < node.radius + 1.2 ? 0.25 : 0.72;
      if (dot < cone) continue;
      const score = dist - dot * 2.2 - node.radius * 0.35;
      if (score < bestScore) {
        bestScore = score;
        best = node;
      }
    }
    return best;
  }

  /**
   * Ponto exato da mira sobre a peça (v10): projeção do raio da
   * câmera presa à pegada do nó — é nesse canto que a chama
   * nasce pequena, não no centro da construção/embarcação.
   */
  private aimedFirePoint(node: FireNode): FirePoint {
    const origin = this.lastPlayerPos;
    const dir = this.lastCamDir;
    const t = Math.max(0,
      (node.x - origin.x) * dir.x
      + (node.y - origin.y) * dir.y
      + (node.z - origin.z) * dir.z);
    return {
      x: origin.x + dir.x * t,
      y: origin.y + dir.y * t,
      z: origin.z + dir.z * t,
    };
  }

  /** Clique da tocha acesa no alvo mirado: coloca fogo ou explica. */
  private torchSetFire(node: FireNode, point?: FirePoint): void {
    const meta = this.fireMeta.get(node.id);
    // Madeira da fogueira: tocha acende a fogueira apagada com
    // combustível seco; molhada/chuva forte não deixa pegar.
    if (meta?.kind === 'campfire' && meta.pl?.fire) {
      const pl = meta.pl;
      if (pl.fire!.state === 'acesa') {
        this.showTextPopup('A fogueira já está acesa', pl.kind);
        return;
      }
      if (totalFuelSeconds(pl.fire!) <= 0) {
        this.showTextPopup('Sem madeira na fogueira para pegar fogo', pl.kind);
        return;
      }
      if (node.waterContact || this.groundHeightAt(pl.x, pl.z) <= 0.05) {
        sounds.wildfire('apagou', pl);
        this.showTextPopup('A água encostando não deixa a fogueira pegar', pl.kind);
        return;
      }
      if (node.wetness >= 0.55 || this.rainHere(pl.x, pl.z) > 0.68) {
        sounds.wildfire('apagou', pl);
        this.showTextPopup('A madeira da fogueira está molhada — precisa secar', pl.kind);
        return;
      }
      pl.fire = igniteCampfire(pl.fire!);
      sounds.ignite(pl);
      sounds.wildfire('pegou', pl);
      this.showTextPopup('A tocha acendeu a fogueira', pl.kind);
      this.save();
      return;
    }
    const refusal = igniteNode(node, point ?? this.aimedFirePoint(node));
    if (refusal === null) {
      sounds.wildfire('pegou', node);
      this.showTextPopup(`${node.label} pegou fogo!`, 'tocha');
      this.save();
      return;
    }
    if (refusal === 'acesa') {
      this.showTextPopup(`${node.label} já está queimando`, 'tocha');
    } else if (refusal === 'verde') {
      this.showTextPopup('Galho verde não pega fogo', 'galho');
    } else if (refusal === 'agua') {
      sounds.wildfire('apagou', node);
      this.showTextPopup('A parte encostando na água não pega fogo', 'tocha');
    } else if (refusal === 'molhada') {
      sounds.wildfire('apagou', node);
      this.showTextPopup('Madeira molhada não pega — precisa de tempo para secar', 'tocha');
    }
  }

  /** Consequência real de um nó consumido pelo fogo. */
  private applyFireConsumed(node: FireNode): void {
    const meta = this.fireMeta.get(node.id);
    if (!meta) return;
    if (meta.kind === 'resource' && meta.item) {
      meta.item.available = false;
      meta.item.respawnAt = Date.now() + 4 * 60_000;
      this.refreshInstance(meta.item);
    } else if (meta.kind === 'log' && meta.log) {
      this.logs = this.logs.filter((log) => log !== meta.log);
      const visual = this.logVisuals.get(meta.log.id);
      if (visual) {
        this.logGroup.remove(visual);
        this.logVisuals.delete(meta.log.id);
      }
      if (this.heldLogId === meta.log.id) this.heldLogId = null;
    } else if (meta.kind === 'exploration') {
      this.exploration.burnComponent(node.id, 0);
    } else if (meta.kind === 'yard' && this.yard) {
      if (meta.part === 'elevacao') {
        // Elevação some e leva roldana/cobertura apoiadas nela.
        this.yard.upgrades = { elevacao: false, roldana: false, cobertura: false };
      }
      if (meta.part === 'cobertura') this.yard.upgrades.cobertura = false;
      if (meta.part === 'estrutura') {
        // Pátio consumido some de verdade: troncos empilhados e
        // do experimento caem no chão onde estavam, sem pátio
        // invisível segurando pilha no ar.
        for (const log of this.logs) {
          if (log.state === 'empilhado' || log.state === 'experimento') {
            log.state = 'chao';
            log.stackIndex = undefined;
            log.y = this.logRestY(log);
          }
        }
        this.yard = null;
        this.rebuildLogVisuals();
      }
      this.rebuildYardVisual();
    } else if (meta.kind === 'placed' && meta.pl && meta.part) {
      const pl = meta.pl;
      pl.burnedParts = [...new Set([...(pl.burnedParts ?? []), meta.part])];
      if (pl.kind === 'navio' && meta.part === 'tanque'
        && pl.shipIndex !== undefined) {
        const tank = this.shipTanks.ships[pl.shipIndex];
        if (tank) tank.level = 0;
      }
      const hullGone = meta.part === 'casco' || meta.part === 'plataforma';
      const sinking = isBoatKind(pl.kind) ? this.boatSinking(pl) : null;
      if (sinking) {
        sinking.burnMarks[meta.part as BoatBurnPart] = 1;
      }
      if (hullGone && sinking && this.boatBottom(pl).onWater
        && !sinking.wrecked) {
        // Sobre a água o casco consumido não some no ar (v12):
        // é o rombo máximo — alaga, inclina para o acúmulo,
        // apaga descendo e pousa naufragado no fundo.
        if (!sinking.leakPart) {
          sinking.leakPart = meta.part as BoatBurnPart;
          const local = boatWorldToLocal(
            pl, node.origin?.x ?? node.x, node.origin?.z ?? node.z,
          );
          sinking.leakSide = local.x < 0 ? -1 : 1;
          const spec = BOAT_DECK_SPECS[pl.kind as BoatKind];
          sinking.leakAlong = Math.max(-0.92, Math.min(
            0.92, local.z / Math.max(0.1, spec.halfLength),
          ));
          sounds.boat('vazamento', pl, 1);
          this.showTextPopup(
            'O casco queimou até abrir — água entrando!', pl.kind,
          );
        }
        sinking.flood = Math.max(sinking.flood, 0.38);
      } else if (hullGone || pl.kind === 'lampiao'
        || meta.part === 'estrutura') {
        // Madeira/tecido consumido some de verdade (v10): casco,
        // abrigo, mesa, prensa e torre viram cinza e fumaça no
        // lugar, sem escombro carbonizado fingindo a peça.
        if (this.boatAboard === pl) this.boatAboard = null;
        if (this.deckBoat === pl) this.deckBoat = null;
        this.markShipDestroyed(pl);
        this.placed = this.placed.filter((other) => other !== pl);
        this.rainDousing.delete(pl);
      }
      this.rebuildPlaced();
    } else if (meta.kind === 'village') {
      // Casa/banca/ponte/caixa/barril/poço consumido some por
      // peça (grupo, colisor, plataforma e luz), v10.
      this.exploration.village?.setBurned(node.id, true);
    }
  }


  /**
   * Construção queimando desmorona (v13), mesmas regras da
   * embarcação: alastra do ponto de contato, enfraquece a
   * seção, cede para o lado queimado e madeiras despencam em
   * limiares variados conforme a estrutura perde apoio.
   * Vale para construção colocada, vila, cabana e aparato;
   * embarcação segue a regra do vazamento/afundamento (v12).
   */
  private updateFireCollapse(
    dt: number, playerPos: THREE.Vector3,
  ): void {
    let cabinWeakening = 0;
    let cabinSag = 0;
    let cabinTiltX = 0;
    let cabinTiltZ = 0;
    for (const node of this.fireNodes.values()) {
      const meta = this.fireMeta.get(node.id);
      if (!meta || node.external) continue;
      const structural = meta.kind === 'village' || meta.kind === 'yard'
        || (meta.kind === 'placed' && meta.part === 'estrutura')
        || (meta.kind === 'exploration' && node.id.startsWith('cabana:'));
      if (!structural) continue;
      if (!node.burning && node.charred <= 0.01 && !node.consumed) continue;
      const collapse = fireCollapseState(node);
      if (collapse.weakening <= 0.01) continue;
      const origin = node.origin ?? node;
      const sideX = Math.max(-1, Math.min(1, (origin.x - node.x)
        / Math.max(0.3, node.shape.half.x)));
      const sideZ = Math.max(-1, Math.min(1, (origin.z - node.z)
        / Math.max(0.3, node.shape.half.z)));
      const tiltMag = Math.pow(collapse.weakening, 1.8) * 0.22;
      if (meta.kind === 'placed' && meta.pl) {
        const pl = meta.pl;
        if (!this.placedFireBasePose.has(pl)) {
          this.placedFireBasePose.set(pl, {
            drop: pl.drop ?? 0,
            tiltX: pl.tiltX ?? 0,
            tiltZ: pl.tiltZ ?? 0,
          });
        }
        const base = this.placedFireBasePose.get(pl)!;
        this.placedPoseTarget.set(pl, {
          drop: base.drop + collapse.sag,
          tiltX: base.tiltX + collapse.tiltX,
          tiltZ: base.tiltZ + collapse.tiltZ,
        });
      } else if (meta.kind === 'village') {
        this.exploration.village?.setBurnPose(
          node.id,
          {
            x: node.x,
            y: Math.max(
              this.groundHeightAt(node.x, node.z),
              node.y - node.shape.half.y,
            ),
            z: node.z,
          },
          collapse.sag,
          sideZ * tiltMag,
          -sideX * tiltMag,
        );
      } else if (meta.kind === 'yard' && this.yard) {
        const pivot = {
          x: this.yard.x, y: this.yard.y, z: this.yard.z,
        };
        const rotation = new THREE.Euler(
          sideZ * tiltMag * 0.7, 0, -sideX * tiltMag * 0.7,
        );
        const rotated = new THREE.Vector3(pivot.x, pivot.y, pivot.z)
          .applyEuler(rotation);
        this.yardGroup.rotation.copy(rotation);
        this.yardGroup.position.set(
          pivot.x - rotated.x,
          pivot.y - rotated.y - collapse.sag * 0.55,
          pivot.z - rotated.z,
        );
      } else if (meta.kind === 'exploration') {
        if (collapse.weakening > cabinWeakening) {
          cabinWeakening = collapse.weakening;
          cabinSag = collapse.sag * 0.72;
          cabinTiltX = sideZ * tiltMag;
          cabinTiltZ = -sideX * tiltMag;
        }
      }
      // Ranger/ceder audível nos estágios reais do enfraquecimento.
      const stage = collapse.weakening >= 0.84 ? 3
        : collapse.weakening >= 0.62 ? 2
          : collapse.weakening >= 0.38 ? 1 : 0;
      if (stage > (this.fireCollapseStage.get(node.id) ?? 0)) {
        this.fireCollapseStage.set(node.id, stage);
        sounds.collapse('desmoronando', node, 0.35 + stage * 0.22);
        this.wildlife.spawnDust(
          new THREE.Vector3(node.x, node.y, node.z),
          12 + stage * 10,
        );
      }
      // Madeiras despencando: nascem de pontos reais alcançados
      // pela frente, caem com gravidade/rotação e pousam
      // carbonizadas entre as cinzas, sem colisor invisível.
      const spawned = this.fireDebrisSpawned.get(node.id) ?? 0;
      for (let i = spawned; i < collapse.debrisDue; i++) {
        this.spawnFireDebris(node, i);
      }
      if (collapse.debrisDue > spawned) {
        this.fireDebrisSpawned.set(node.id, collapse.debrisDue);
      }
    }
    if (cabinWeakening > 0.03 && !this.exploration.cabinCollapsed) {
      this.exploration.setCabinPose(cabinSag, cabinTiltX, cabinTiltZ);
    }
    this.updateFireDebris(dt, playerPos);
  }

  private spawnFireDebris(node: FireNode, index: number): void {
    if (this.fireDebris.length > 90) {
      const old = this.fireDebris.find((debris) => debris.landed)
        ?? this.fireDebris[0];
      this.fireGroup.remove(old.mesh);
      this.fireDebris = this.fireDebris.filter((debris) => debris !== old);
    }
    const frac = (n: number): number => n - Math.floor(n);
    const seed = fireNodeSeed(node);
    const sample = fireFrontSample(
      node,
      frac(seed * 13.7 + index * 0.618) * 2 - 1,
      0.15 + frac(seed * 7.9 + index * 0.754) * 0.8,
      frac(seed * 11.3 + index * 0.569) * 2 - 1,
    );
    const group = new THREE.Group();
    const length = 0.65 + frac(seed * 17.1 + index * 0.37) * 1.15;
    const radius = 0.032 + frac(seed * 5.3 + index * 0.29) * 0.04;
    const beam = new THREE.Mesh(
      new THREE.CylinderGeometry(radius * 0.82, radius, length, 6),
      new THREE.MeshStandardMaterial({
        color: index % 3 === 0 ? 0x3a2a1c : 0x1d1712,
        flatShading: true, roughness: 1,
      }),
    );
    beam.castShadow = true;
    group.add(beam);
    const ember = new THREE.Mesh(
      new THREE.SphereGeometry(radius * 1.25, 7, 5),
      new THREE.MeshBasicMaterial({
        color: 0xff7a26, transparent: true, opacity: 0.9,
        blending: THREE.AdditiveBlending, depthWrite: false,
      }),
    );
    ember.position.y = length * 0.5;
    group.add(ember);
    const groundY = this.groundHeightAt(sample.point.x, sample.point.z);
    group.position.set(
      sample.point.x,
      Math.max(sample.point.y, groundY + 0.65 + index * 0.12),
      sample.point.z,
    );
    group.rotation.set(
      frac(seed + index) * 1.4 - 0.7,
      seed * Math.PI * 2 + index,
      frac(seed * 3 + index) * 1.4 - 0.7,
    );
    this.fireGroup.add(group);
    const origin = node.origin ?? node;
    const awayX = sample.point.x - origin.x;
    const awayZ = sample.point.z - origin.z;
    const awayLen = Math.hypot(awayX, awayZ) || 1;
    this.fireDebris.push({
      mesh: group,
      vx: (awayX / awayLen) * (0.25 + frac(seed + index * 2) * 0.55),
      vy: 0,
      vz: (awayZ / awayLen) * (0.25 + frac(seed * 2 + index) * 0.55),
      rx: (frac(seed * 19 + index) - 0.5) * 5.2,
      rz: (frac(seed * 23 + index) - 0.5) * 5.2,
      landed: false,
      bounces: 0,
    });
    sounds.collapse('desmoronando', group.position, 0.32);
  }

  private updateFireDebris(
    dt: number, playerPos: THREE.Vector3,
  ): void {
    for (const debris of this.fireDebris) {
      if (debris.landed) continue;
      debris.vy -= 12.5 * dt;
      debris.mesh.position.x += debris.vx * dt;
      debris.mesh.position.y += debris.vy * dt;
      debris.mesh.position.z += debris.vz * dt;
      debris.mesh.rotation.x += debris.rx * dt;
      debris.mesh.rotation.z += debris.rz * dt;
      const groundY = this.groundHeightAt(
        debris.mesh.position.x, debris.mesh.position.z,
      );
      const restY = Math.max(groundY, -0.16) + 0.07;
      if (debris.mesh.position.y > restY) continue;
      debris.mesh.position.y = restY;
      const impact = Math.abs(debris.vy);
      if (impact > 2.1 && debris.bounces < 1) {
        debris.bounces++;
        debris.vy = impact * 0.22;
        debris.vx *= 0.55;
        debris.vz *= 0.55;
        debris.rx *= 0.45;
        debris.rz *= 0.45;
      } else {
        debris.landed = true;
        debris.vy = 0;
        // Pousa deitado, irregular entre as cinzas.
        debris.mesh.rotation.x = Math.PI / 2
          + (Math.random() - 0.5) * 0.24;
        debris.mesh.rotation.z = (Math.random() - 0.5) * 0.3;
      }
      if (Math.hypot(
        debris.mesh.position.x - playerPos.x,
        debris.mesh.position.z - playerPos.z,
      ) < 62) {
        sounds.collapse(
          'madeira', debris.mesh.position,
          Math.min(1, 0.25 + impact / 6),
        );
      }
      this.wildlife.spawnDust(debris.mesh.position.clone(), 7);
    }
  }

  /**
   * Avança o incêndio: umidade/secagem, propagação, chuva e água
   * apagando, consumo com consequência e sons do evento real.
   */
  private updateWildfire(dt: number, playerPos: THREE.Vector3): void {
    this.fireTimer += dt;
    const step = this.fireTimer >= 0.2;
    if (step) {
      const elapsed = this.fireTimer;
      this.fireTimer = 0;
      this.syncFireNodes();
      this.aimedFireCache = this.aimedFireNode();
      const nodes = [...this.fireNodes.values()];
      const events = advanceFire(nodes, elapsed, {
        rainAt: (node) => this.rainHere(node.x, node.z),
        wind: {
          x: Math.cos(this.weatherWindAngle),
          z: Math.sin(this.weatherWindAngle),
          strength: this.weatherWind,
        },
      });
      let changed = false;
      for (const event of events) {
        const node = this.fireNodes.get(event.nodeId);
        const near = Math.hypot(
          event.x - playerPos.x, event.z - playerPos.z,
        ) < 55;
        if (event.kind === 'espalhou') {
          sounds.wildfire('espalhou', event);
          if (near) this.showTextPopup(`O fogo se espalhou: ${event.label}`, 'tocha');
          changed = true;
        } else if (event.kind === 'apagou-chuva' || event.kind === 'apagou-agua') {
          sounds.wildfire('apagou', event);
          if (near) {
            this.showTextPopup(
              event.kind === 'apagou-agua'
                ? `A água apagou o fogo: ${event.label}`
                : `A chuva apagou o fogo: ${event.label}`,
              'tocha',
            );
          }
          changed = true;
        } else if (event.kind === 'consumiu' && node) {
          sounds.wildfire('consumiu', event);
          if (near) this.showTextPopup(`${event.label} queimou até virar cinza`, 'tocha');
          this.applyFireConsumed(node);
          changed = true;
        }
      }
      // Consumo parcial já morde o mundo: componente do
      // naufrágio/cabana encolhe e estrutura perde integridade.
      for (const node of nodes) {
        if (!node.burning && node.charred <= 0) continue;
        const meta = this.fireMeta.get(node.id);
        if (!meta) continue;
        if (meta.kind === 'exploration' && meta.secondsPerUnit) {
          const units = Math.ceil(node.remaining / meta.secondsPerUnit);
          this.exploration.burnComponent(node.id, units);
        } else if (meta.kind === 'placed' && meta.pl
          && meta.part === 'estrutura') {
          meta.pl.integrity = Math.min(
            meta.pl.integrity ?? 1,
            Math.max(0.05, node.remaining / node.fuelSeconds),
          );
        }
      }
      this.updateFireCollapse(elapsed, playerPos);
      if (changed) this.save();
    } else {
      this.updateFireDebris(dt, playerPos);
    }
    this.updateFireVisuals(dt, playerPos);
  }

  /**
   * Partícula do fogo (Camada 6 · v12): línguas de chama,
   * brasas e fumaça moram em pontos reais do material e só
   * aparecem quando a frente elipsoidal chega neles — borda
   * viva mais quente/alta, miolo carbonizado mais baixo,
   * núcleo e luz no centro quente da frente, carvão com o
   * formato dela. v13: línguas curvas em ondas de velocidade
   * variada por combustível/posição/calor, forma abrindo com
   * a cobertura, manchas de carvão no caminho da frente e
   * cinza final em montículos irregulares assentados no chão
   * — nunca elipsoide uniforme flutuando. Custo fechado por nó.
   */
  private buildWildfireVisual(node: FireNode): {
    group: THREE.Group;
    tongues: Array<{
      mesh: THREE.Mesh; sample: [number, number, number];
      phase: number; speed: number;
    }>;
    core: THREE.Mesh;
    embers: THREE.Points;
    emberData: Array<{
      phase: number; sample: [number, number, number]; speed: number;
    }>;
    smoke: THREE.Points;
    smokeData: Array<{
      phase: number; sample: [number, number, number]; speed: number;
    }>;
    char: THREE.Mesh;
    charPatches: Array<{
      mesh: THREE.Mesh; sample: [number, number, number];
    }>;
    ashPatches: Array<{
      mesh: THREE.Mesh; sample: [number, number]; seed: number;
    }>;
  } {
    const group = new THREE.Group();
    group.name = `incendio-${node.id}`;
    const flameColors = [0xd93c0e, 0xe64a12, 0xf0641e, 0xf5821f, 0xff9a2e, 0xffc95e];
    // Pontos REAIS do material (v12): cada língua/brasa/fumaça
    // mora num ponto do formato da peça e só aparece quando a
    // frente chega nele — nada de emissor circular fixo.
    const materialSample = (i: number, salt: number): [number, number, number] => {
      const frac = (n: number): number => n - Math.floor(n);
      return [
        frac(i * 0.618034 + salt * 0.37) * 2 - 1,
        frac(i * 0.754878 + salt * 0.53) * 2 - 1,
        frac(i * 0.56984 + salt * 0.71) * 2 - 1,
      ];
    };
    const tongues: Array<{
      mesh: THREE.Mesh; sample: [number, number, number];
      phase: number; speed: number;
    }> = [];
    for (let i = 0; i < 26; i++) {
      // Língua curva e torcida (v13), não cone uniforme: a
      // ponta dobra e gira conforme sobe, cada uma com dobra
      // própria — o conjunto lê como chama viva, não pinheiro.
      const geo = new THREE.ConeGeometry(0.16, 1, 7, 5);
      geo.translate(0, 0.5, 0);
      const bend = 0.1 + ((i * 37) % 10) * 0.028;
      const twist = ((i * 53) % 10) * 0.16;
      const pos = geo.getAttribute('position') as THREE.BufferAttribute;
      for (let v = 0; v < pos.count; v++) {
        const y = pos.getY(v);
        const angle = y * twist;
        const x = pos.getX(v);
        const z = pos.getZ(v);
        pos.setX(v, x * Math.cos(angle) - z * Math.sin(angle)
          + bend * y * y);
        pos.setZ(v, x * Math.sin(angle) + z * Math.cos(angle)
          + bend * 0.35 * y * y);
      }
      geo.computeVertexNormals();
      const mesh = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({
        color: flameColors[i % flameColors.length],
        transparent: true,
        opacity: 0.55,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      }));
      mesh.renderOrder = 9;
      group.add(mesh);
      const originLocal = node.origin
        ? fireWorldToLocal(node, node.origin) : { x: 0, y: 0, z: 0 };
      tongues.push({
        mesh,
        // Língua 0 mora no ponto encostado; as outras, no material.
        sample: i === 0
          ? [
            Math.max(-1, Math.min(1, originLocal.x / node.shape.half.x)),
            Math.max(-1, Math.min(1, originLocal.y / node.shape.half.y)),
            Math.max(-1, Math.min(1, originLocal.z / node.shape.half.z)),
          ]
          : materialSample(i, 1),
        phase: i * 1.73,
        speed: 0.72 + ((i * 29) % 11) * 0.09,
      });
    }
    const core = new THREE.Mesh(
      new THREE.SphereGeometry(0.32, 10, 8),
      new THREE.MeshBasicMaterial({
        color: 0xff8a2e, transparent: true, opacity: 0.42,
        blending: THREE.AdditiveBlending, depthWrite: false,
      }),
    );
    core.renderOrder = 9;
    group.add(core);
    const makePoints = (
      count: number, color: number, size: number,
      opacity: number, additive: boolean,
    ): {
      points: THREE.Points;
      data: Array<{
        phase: number; sample: [number, number, number]; speed: number;
      }>;
    } => {
      const positions = new Float32Array(count * 3);
      const data = Array.from({ length: count }, (_, i) => ({
        phase: (i * 0.618034) % 1,
        sample: materialSample(i + 3, additive ? 2 : 3),
        speed: 0.72 + ((i * 17) % 10) * 0.07,
      }));
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
      geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 30);
      const points = new THREE.Points(geo, new THREE.PointsMaterial({
        color, size, map: this.particleTexture(), transparent: true,
        opacity, depthWrite: false, sizeAttenuation: true,
        blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending,
      }));
      points.frustumCulled = false;
      points.renderOrder = additive ? 10 : 8;
      group.add(points);
      return { points, data };
    };
    const embers = makePoints(54, 0xffa03c, 0.075, 0.95, true);
    const smoke = makePoints(44, 0x8f979e, 0.9, 0.3, false);
    // Mancha carbonizada acompanhando a frente (não a peça toda).
    const char = new THREE.Mesh(
      new THREE.SphereGeometry(1, 12, 8),
      new THREE.MeshStandardMaterial({
        color: 0x171310, roughness: 1, transparent: true, opacity: 0,
        depthWrite: false,
      }),
    );
    char.renderOrder = 3;
    group.add(char);
    // Manchas de carvão (v13): marcas de queima espalhadas
    // pelo caminho real da frente, tamanhos/opacidades variados.
    const charPatches = Array.from({ length: 14 }, (_, i) => {
      const mesh = new THREE.Mesh(
        new THREE.SphereGeometry(1, 9, 6),
        new THREE.MeshStandardMaterial({
          color: i % 3 === 0 ? 0x241a12 : 0x120e0b,
          flatShading: true, roughness: 1,
          transparent: true, opacity: 0, depthWrite: false,
        }),
      );
      mesh.renderOrder = 3;
      mesh.visible = false;
      group.add(mesh);
      return { mesh, sample: materialSample(i + 11, 5) };
    });
    // Cinza final (v13): campo de montículos achatados e
    // irregulares sobre a pegada da peça, cada um assentado
    // no chão dele — corrige a cinza uniforme flutuando.
    const ashColors = [0x9b948a, 0x8d867c, 0xaaa198, 0x7f786f, 0xb5aea3];
    const ashPatches = Array.from({ length: 20 }, (_, i) => {
      const mesh = new THREE.Mesh(
        new THREE.SphereGeometry(1, 10, 6),
        new THREE.MeshStandardMaterial({
          color: ashColors[i % ashColors.length],
          flatShading: true, roughness: 1,
        }),
      );
      mesh.visible = false;
      mesh.receiveShadow = true;
      group.add(mesh);
      const sample = materialSample(i + 23, 7);
      return {
        mesh,
        sample: [sample[0], sample[2]] as [number, number],
        seed: (i * 0.618034 + fireNodeSeed(node)) % 1,
      };
    });
    this.fireGroup.add(group);
    const visual = {
      group, tongues, core,
      embers: embers.points, emberData: embers.data,
      smoke: smoke.points, smokeData: smoke.data,
      char, charPatches, ashPatches,
    };
    this.wildfireVisuals.set(node.id, visual);
    return visual;
  }

  private updateFireVisuals(dt: number, playerPos: THREE.Vector3): void {
    const now = performance.now() * 0.001;
    let nearest: FireNode | null = null;
    let nearestDist = Infinity;
    for (const node of this.fireNodes.values()) {
      const show = node.burning || node.charred > 0.03 || node.consumed;
      let visual = this.wildfireVisuals.get(node.id);
      if (!show || node.external) {
        if (visual) visual.group.visible = false;
        continue;
      }
      if (!visual) visual = this.buildWildfireVisual(node);
      visual.group.visible = true;
      const origin = node.origin ?? node;
      const coverage = fireCoverage(node);
      const front = Math.max(0.08, node.frontRadius);
      // Grupo na origem: chama/brasa/fumaça nascem no ponto
      // encostado; carvão/cinza se posicionam sobre a peça.
      visual.group.position.set(origin.x, origin.y, origin.z);
      const flicker = 0.84
        + Math.sin(now * 11.3 + node.x) * 0.08
        + Math.sin(now * 23.7 + node.z * 1.7) * 0.06
        + Math.sin(now * 5.1 + node.x * 0.4) * 0.04;
      const heightScale = (0.3 + node.intensity * 0.95)
        * Math.min(1.9, 0.55 + node.radius * 0.42)
        * (0.75 + node.shape.exposure * 0.45);
      const windX = Math.cos(this.weatherWindAngle) * this.weatherWind;
      const windZ = Math.sin(this.weatherWindAngle) * this.weatherWind;
      // Centroides reais da frente para núcleo/luz.
      let hotX = 0; let hotY = 0; let hotZ = 0; let hotWeight = 0;
      for (const tongue of visual.tongues) {
        // Língua mora num ponto do material e só acende quando
        // a frente elipsoidal chega nele; a borda viva da
        // frente queima mais alto que o miolo já carbonizado.
        const sample = fireFrontSample(node, ...tongue.sample);
        tongue.mesh.visible = node.burning && sample.reached;
        if (!tongue.mesh.visible) continue;
        const heat = sample.heat;
        hotX += sample.point.x * heat;
        hotY += sample.point.y * heat;
        hotZ += sample.point.z * heat;
        hotWeight += heat;
        // Chamas em ondas (v13): a onda viaja pela frente e
        // cada língua pulsa na velocidade do combustível, da
        // posição e da concentração de calor onde ela mora.
        const waveSpeed = (4.2 + sample.concentration * 6.5
          + node.intensity * 2.4) * tongue.speed;
        const wave = Math.sin(
          now * waveSpeed + tongue.phase - sample.distance * 4.4,
        ) + Math.sin(
          now * waveSpeed * 1.83 + tongue.phase * 2.1
            - sample.distance * 7.1,
        ) * 0.55;
        const opening = 0.72 + coverage * 0.62;
        const width = (0.11 + Math.min(0.3, node.shape.thickness * 0.55))
          * (0.55 + heat * 0.65) * (1 - wave * 0.08)
          * (0.7 + node.intensity * 0.5) * opening
          * (0.78 + sample.concentration * 0.34);
        tongue.mesh.position.set(
          sample.point.x - origin.x,
          sample.point.y - origin.y - 0.03,
          sample.point.z - origin.z,
        );
        tongue.mesh.scale.set(
          width / 0.16,
          heightScale * (0.3 + heat * 0.68) * flicker
            * (0.82 + wave * 0.16)
            * (0.68 + sample.concentration * 0.48)
            * (0.8 + coverage * 0.34),
          (width / 0.16) * 0.55,
        );
        // Chama sobe e deita a sotavento conforme o vento real.
        tongue.mesh.rotation.set(
          Math.cos(now * waveSpeed * 0.62 + tongue.phase) * 0.13
            + windZ * 0.42,
          tongue.phase + now * 0.22 * tongue.speed,
          Math.sin(now * waveSpeed * 0.58 + tongue.phase) * 0.15
            - windX * 0.42,
        );
        const mat = tongue.mesh.material as THREE.MeshBasicMaterial;
        mat.opacity = (0.34 + heat * 0.5)
          * Math.min(1, 0.35 + node.intensity);
        mat.color.setHex(
          heat > 0.88 ? 0xffc95e
            : heat > 0.72 ? 0xff9a2e
              : heat > 0.58 ? 0xf0641e : 0xd93c0e,
        );
      }
      const frontCenter = hotWeight > 0.01
        ? {
          x: hotX / hotWeight, y: hotY / hotWeight, z: hotZ / hotWeight,
        }
        : origin;
      visual.core.visible = node.burning;
      if (node.burning) {
        // Núcleo brilhante no centro quente da frente, com o
        // tamanho da extensão dela — não um círculo fixo.
        const coreR = Math.max(0.07, Math.min(
          Math.max(node.frontExtent.x, node.frontExtent.z) * 0.36,
          node.radius * 0.5,
        ));
        visual.core.scale.set(
          coreR / 0.32,
          Math.max(0.1, node.frontExtent.y * 0.3) / 0.32,
          coreR / 0.32,
        );
        visual.core.position.set(
          frontCenter.x - origin.x,
          frontCenter.y - origin.y + 0.06 + node.intensity * 0.08,
          frontCenter.z - origin.z,
        );
        (visual.core.material as THREE.MeshBasicMaterial).opacity =
          0.42 * flicker * Math.min(1, 0.3 + node.intensity);
      }
      // Brasas: nascem nos pontos quentes do material já
      // alcançados, sobem girando e derivam a sotavento.
      const emberPos = visual.embers.geometry
        .getAttribute('position') as THREE.BufferAttribute;
      visual.embers.visible = node.burning;
      if (node.burning) {
        visual.emberData.forEach((particle, i) => {
          const sample = fireFrontSample(node, ...particle.sample);
          if (!sample.reached) {
            emberPos.setXYZ(i, 0, -50, 0);
            return;
          }
          const life = (now * 0.5 * particle.speed
            * (0.62 + sample.concentration * 0.72) + particle.phase) % 1;
          const swirl = 0.08 + life * 0.3;
          emberPos.setXYZ(
            i,
            sample.point.x - origin.x
              + Math.cos(particle.phase * 9 + life * 6) * swirl
              + life * life * (0.25 + windX * 2.1),
            sample.point.y - origin.y + 0.1
              + life * heightScale * (0.9 + sample.heat * 0.8),
            sample.point.z - origin.z
              + Math.sin(particle.phase * 7 + life * 5) * swirl
              + life * life * windZ * 2.1,
          );
        });
        emberPos.needsUpdate = true;
        (visual.embers.material as THREE.PointsMaterial).opacity =
          0.95 * Math.min(1, 0.25 + node.intensity)
          * Math.min(1, 0.3 + coverage * 1.4);
        (visual.embers.material as THREE.PointsMaterial).size =
          0.045 + node.intensity * 0.05;
      }
      // Fumaça: sai do material queimado/queimando, sobe,
      // abre e deriva com o vento; tecido/corda escurece,
      // madeira molhada solta vapor mais claro.
      const smokeAmount = node.burning
        ? Math.min(1, 0.25 + coverage * 1.2) * Math.min(1, 0.3 + node.intensity)
        : node.consumed
          ? Math.max(0, 1 - node.ashAge / 55)
          : node.charred > 0.03 ? 0.22 : 0;
      visual.smoke.visible = smokeAmount > 0.02;
      if (visual.smoke.visible) {
        const smokePos = visual.smoke.geometry
          .getAttribute('position') as THREE.BufferAttribute;
        visual.smokeData.forEach((particle, i) => {
          const sample = fireFrontSample(node, ...particle.sample);
          if (!sample.reached && !node.consumed) {
            smokePos.setXYZ(i, 0, -50, 0);
            return;
          }
          const life = (now * 0.13 * particle.speed
            * (0.7 + sample.concentration * 0.55) + particle.phase) % 1;
          const spread = 0.1 + life * (0.5 + coverage * 0.7);
          smokePos.setXYZ(
            i,
            sample.point.x - origin.x
              + Math.cos(particle.phase * 8 + now * 0.35) * spread
              + life * life * (0.7 + windX * 4.2),
            sample.point.y - origin.y + 0.3
              + life * (1.5 + heightScale * 2.0),
            sample.point.z - origin.z
              + Math.sin(particle.phase * 6 + now * 0.3) * spread
              + life * life * windZ * 4.2,
          );
        });
        smokePos.needsUpdate = true;
        const smokeMat = visual.smoke.material as THREE.PointsMaterial;
        smokeMat.opacity = 0.23 * smokeAmount;
        smokeMat.size = 0.36 + coverage * 0.72 + node.radius * 0.08;
        smokeMat.color.setHex(
          node.wetness > 0.45 ? 0xc7ced4
            : node.material === 'vela' || node.material === 'corda'
              ? 0x4c5359 : 0x8f979e,
        );
      }
      // Carvão com o formato da frente (elipsoide orientado
      // pelos eixos da peça) e cinza sobre o formato inteiro
      // quando consumiu: a peça some, o resíduo fica no lugar.
      const basis = new THREE.Matrix4().makeBasis(
        new THREE.Vector3(
          node.shape.axisX.x, node.shape.axisX.y, node.shape.axisX.z,
        ),
        new THREE.Vector3(
          node.shape.axisY.x, node.shape.axisY.y, node.shape.axisY.z,
        ),
        new THREE.Vector3(
          node.shape.axisZ.x, node.shape.axisZ.y, node.shape.axisZ.z,
        ),
      );
      const originLocal = fireWorldToLocal(node, origin);
      const charCenter = fireLocalToWorld(node, {
        x: originLocal.x + node.frontDrift.x,
        y: originLocal.y + node.frontDrift.y,
        z: originLocal.z + node.frontDrift.z,
      });
      visual.char.visible = !node.consumed && node.charred > 0.02;
      visual.char.position.set(
        charCenter.x - origin.x,
        charCenter.y - origin.y,
        charCenter.z - origin.z,
      );
      visual.char.quaternion.setFromRotationMatrix(basis);
      visual.char.scale.set(
        Math.max(0.06, Math.min(
          node.frontExtent.x, node.shape.half.x + 0.08,
        )),
        Math.max(0.05, Math.min(
          node.frontExtent.y, node.shape.half.y + 0.08,
        )),
        Math.max(0.06, Math.min(
          node.frontExtent.z, node.shape.half.z + 0.08,
        )),
      );
      (visual.char.material as THREE.MeshStandardMaterial).opacity =
        Math.min(0.16, Math.max(node.charred, coverage * 0.72) * 0.2);
      // Marcas de queima (v13): manchas onde a frente passou,
      // mais escuras perto da origem e da borda viva.
      for (const patch of visual.charPatches) {
        const sample = fireFrontSample(node, ...patch.sample);
        patch.mesh.visible = !node.consumed && sample.reached
          && node.charred > 0.02;
        if (!patch.mesh.visible) continue;
        patch.mesh.position.set(
          sample.point.x - origin.x,
          sample.point.y - origin.y,
          sample.point.z - origin.z,
        );
        patch.mesh.quaternion.setFromRotationMatrix(basis);
        const patchR = Math.min(
          node.shape.half.x, node.shape.half.z,
        ) * (0.2 + sample.concentration * 0.16);
        patch.mesh.scale.set(
          Math.max(0.05, patchR),
          Math.max(0.025, patchR * 0.42),
          Math.max(0.05, patchR * (0.72 + sample.irregularity * 0.3)),
        );
        (patch.mesh.material as THREE.MeshStandardMaterial).opacity =
          Math.min(0.62, 0.18 + node.charred * 0.5)
          * (0.55 + sample.heat * 0.45);
      }
      // Cinza final assentada e não uniforme (v13): cada
      // montículo lê o chão sob ele; sobre água a cinza
      // afunda/dissipa em vez de flutuar no ar.
      for (const patch of visual.ashPatches) {
        patch.mesh.visible = node.consumed;
        if (!node.consumed) continue;
        const local = {
          x: patch.sample[0] * node.shape.half.x * 0.94,
          y: -node.shape.half.y,
          z: patch.sample[1] * node.shape.half.z * 0.94,
        };
        const at = fireLocalToWorld(node, local);
        const groundY = this.groundHeightAt(at.x, at.z);
        const onWater = groundY < -0.14;
        const radius = (0.16 + patch.seed * 0.34)
          * Math.min(1.65, 0.55 + node.radius * 0.42);
        const height = 0.028 + ((patch.seed * 7.3) % 1) * 0.075;
        patch.mesh.position.set(
          at.x - origin.x,
          (onWater ? -0.09 : groundY + height * 0.42) - origin.y,
          at.z - origin.z,
        );
        patch.mesh.rotation.set(
          (patch.seed - 0.5) * 0.22,
          patch.seed * Math.PI * 2,
          ((patch.seed * 3.7) % 1 - 0.5) * 0.22,
        );
        patch.mesh.scale.set(
          radius,
          height,
          radius * (0.58 + ((patch.seed * 5.1) % 1) * 0.72),
        );
      }
      if (node.burning) {
        const dist = Math.hypot(origin.x - playerPos.x, origin.z - playerPos.z);
        if (dist < nearestDist) {
          nearestDist = dist;
          nearest = node;
        }
      }
    }
    if (nearest?.origin) {
      const originLocal = fireWorldToLocal(nearest, nearest.origin);
      const hot = fireLocalToWorld(nearest, {
        x: originLocal.x + nearest.frontDrift.x,
        y: originLocal.y + nearest.frontDrift.y,
        z: originLocal.z + nearest.frontDrift.z,
      });
      this.fireLight.position.set(hot.x, hot.y + 0.7, hot.z);
      this.fireLight.distance = 12 + fireCoverage(nearest) * 20;
      this.fireLight.intensity = 30 * nearest.intensity * (0.9 + Math.sin(now * 11) * 0.1 + Math.sin(now * 23) * 0.05);
      this.fireCrackleT -= dt;
      if (this.fireCrackleT <= 0) {
        this.fireCrackleT = 0.12 + Math.random() * 0.38;
        sounds.wildfire('crepitar', nearest.origin, nearest.intensity);
      }
    } else {
      this.fireLight.intensity = 0;
    }
  }

  /** Estado do incêndio para bancada/teste. */
  fireState(): Record<string, unknown> {
    this.syncFireNodes();
    const nodes = [...this.fireNodes.values()];
    const detail = (node: FireNode) => ({
      id: node.id,
      label: node.label,
      burning: node.burning,
      consumed: node.consumed,
      intensity: Number(node.intensity.toFixed(3)),
      frontRadius: Number(node.frontRadius.toFixed(3)),
      frontExtent: node.frontExtent,
      frontDrift: node.frontDrift,
      shape: {
        half: node.shape.half, thickness: node.shape.thickness,
        exposure: node.shape.exposure, grain: node.shape.grain,
      },
      coverage: Number(fireCoverage(node).toFixed(3)),
      collapse: fireCollapseState(node),
      charred: Number(node.charred.toFixed(3)),
      origin: node.origin,
      ashAge: Number(node.ashAge.toFixed(1)),
      visual: this.wildfireVisuals.has(node.id),
      visualPos: this.wildfireVisuals.get(node.id)?.group.position.toArray(),
      tongue0: this.wildfireVisuals.get(node.id)?.tongues[0]?.mesh.position.toArray(),
      tongue0Scale: this.wildfireVisuals.get(node.id)?.tongues[0]?.mesh.scale.toArray(),
      tongue0Visible: this.wildfireVisuals.get(node.id)?.tongues[0]?.mesh.visible,
    });
    return {
      nodes: nodes.length,
      burning: nodes.filter((n) => n.burning).map((n) => n.id),
      consumed: nodes.filter((n) => n.consumed).map((n) => n.id),
      wet: nodes.filter((n) => n.wetness >= 0.55).length,
      detail: nodes
        .filter((n) => n.burning || n.consumed || n.charred > 0.03)
        .map(detail),
      villageBurned: this.exploration.village?.burnedState() ?? [],
      debris: this.fireDebris.map((debris) => ({
        pos: debris.mesh.position.toArray(),
        landed: debris.landed,
      })),
    };
  }

  /**
   * Bancada v10: jangada em chão firme à frente, fogo aceso no
   * canto inferior da vela (tecido) — seconds=0 nasce pequeno;
   * chamadas seguintes avançam o incêndio simulado para close
   * do alastramento e do consumo virando cinza/fumaça.
   */
  /** Bancada v11: hostil identificado à frente, para close/ataque. */
  benchHostile(
    species: string,
    playerPos: THREE.Vector3,
    seconds = 0,
  ): Record<string, unknown> {
    const placed = seconds > 0
      ? null
      : this.wildlife.benchPlaceHostile(
        species as never, playerPos, this.lastCamDir, 7,
      );
    // Bancada: avança os bichos em passos fixos (SwiftShader é
    // lento demais para esperar o ataque em tempo real).
    for (let t = 0; t < seconds; t += 0.05) {
      this.wildlife.update(0.05, playerPos, this.lastCamDir, 0);
      if (this.playerDead) break;
    }
    return {
      placed,
      hostile: this.wildlife.hostileState(),
      survival: this.survivalState(),
      dead: this.playerDead,
      deathVisible: document.getElementById('death-overlay')
        ?.classList.contains('visible') ?? false,
    };
  }

  /** Bancada v11: tocha na mão, acesa ou apagada, para close. */
  benchTorch(lit: boolean): Record<string, unknown> {
    let tool = this.crafted.find((c) => c.kind === 'tocha');
    if (!tool) {
      tool = {
        id: 'tocha-bancada', kind: 'tocha', parts: [],
        quality: 1, reinforcements: {}, fuel: 180, lit,
      };
      this.crafted.push(tool);
    }
    tool.lit = lit;
    tool.fuel = Math.max(tool.fuel ?? 0, 180);
    this.equippedId = tool.id;
    this.shellEquipped = false;
    this.heldItemId = null;
    this.refreshHand();
    return this.handState();
  }

  /** Bancada v14: lampião na mão, aceso ou apagado, para close. */
  benchLamp(lit: boolean): Record<string, unknown> {
    let tool = this.crafted.find((c) => c.kind === 'lampiao');
    if (!tool) {
      tool = {
        id: 'lampiao-bancada', kind: 'lampiao', parts: [],
        quality: 1, reinforcements: {}, fuel: 360, lit,
      };
      this.crafted.push(tool);
    }
    tool.lit = lit;
    tool.fuel = Math.max(tool.fuel ?? 0, 360);
    this.equippedId = tool.id;
    this.shellEquipped = false;
    this.heldItemId = null;
    this.refreshHand();
    return this.handState();
  }

  /** Bichos para bancada (v14): espécies, sexo e importados. */
  benchAnimals(): Record<string, unknown> {
    return this.wildlife.benchAnimals();
  }

  /** Bancada: os dois navios importados do porto (v26). */
  benchShips(): Record<string, unknown> {
    this.ensureVillageShips();
    return {
      island: this.islandId,
      ships: this.placed
        .filter((pl) => pl.kind === 'navio')
        .map((pl) => ({
          index: pl.shipIndex,
          imported: !this.importedShipFailed.has(pl),
          visualLoaded: this.importedShipVisuals.has(pl),
          triangles: this.importedShipVisuals.get(pl)?.triangles ?? null,
          x: pl.x, y: pl.y, z: pl.z, rot: pl.rot,
          sail: pl.boat?.sail ?? null,
          level: pl.shipIndex !== undefined
            ? this.shipTanks.ships[pl.shipIndex]?.level : null,
        })),
    };
  }

  /** Moradores da vila para bancada (v10). */
  npcState(): Record<string, unknown> | null {
    return this.npcs?.stats() ?? null;
  }

  /** Bancada v10: avança a rotina N segundos de jogo de uma vez. */
  benchNpcs(seconds: number): Record<string, unknown> | null {
    if (!this.npcs) return null;
    const obstacles = [
      ...(this.exploration.village?.colliders ?? [])
        .filter((c) => c.radius > 0 && !c.animalOnly),
    ];
    const steps = Math.max(1, Math.round(seconds * 20));
    for (let i = 0; i < steps; i++) {
      this.npcs.update(
        seconds / steps,
        {
          x: this.lastPlayerPos.x, z: this.lastPlayerPos.z, speed: 0,
        },
        this.hour, obstacles,
      );
    }
    return this.npcs.stats();
  }

  /**
   * Bancada v13: moradores postos em ponte/rampa, piso/varanda/
   * degrau e calçada/praça/horta para close do pé nivelado.
   */
  benchNpcSurfaces(): Record<string, unknown> | null {
    if (!this.npcs) return null;
    const house = VILLAGE_HOUSES[0];
    const local = (lx: number, lz: number) => {
      const cos = Math.cos(house.rot);
      const sin = Math.sin(house.rot);
      return {
        x: house.x + (lx * cos + lz * sin) * house.scale,
        z: house.z + (-lx * sin + lz * cos) * house.scale,
      };
    };
    // Planta maior da v27: piso da sala, varanda e degrau na
    // porta deslocada, horta ao lado da sala.
    const floor = local(-1.7, 2.2);
    const veranda = local(-1.7, 3.9);
    const step = local(-1.7, 4.8);
    const garden = local(-6.0, 0.6);
    const spots: Array<[number, number, number]> = [
      [0, 84, Math.PI],        // tábua da ponte/píer
      [0, 68.5, Math.PI],      // rampa do porto
      [floor.x, floor.z, house.rot],     // piso da casa
      [veranda.x, veranda.z, house.rot], // varanda
      [step.x, step.z, house.rot],       // degrau
      [0, 52, Math.PI],        // calçada porto→praça
      [-3, 34, Math.PI / 2],   // praça
      [garden.x, garden.z, house.rot],   // horta
    ];
    spots.forEach(([x, z, yaw], i) => {
      this.npcs?.placeForBench(i, x, z, yaw);
    });
    return this.npcs.stats();
  }

  /** Estado dos hostis/tato para bancada. */
  hostileState(): Array<Record<string, unknown>> {
    return this.wildlife.hostileState();
  }

  /** Bancada da vida marinha (v6): custo desenhado e onde olhar. */
  marineBench(): Record<string, unknown> {
    const sim = this.marine.sim;
    const school = sim.groupCenter(5); // anthias, colorido p/ close
    let shark: Record<string, number> | null = null;
    for (let i = 0; i < sim.count; i++) {
      if (sim.speciesOf[i] === 7) {
        shark = { x: sim.x[i], y: sim.y[i], z: sim.z[i] };
        break;
      }
    }
    return {
      ...this.marine.stats(),
      creatures: sim.count,
      alive: sim.aliveCount(),
      eaten: sim.eatenTotal,
      drawn: this.marine.drawnLastFrame,
      matrices: this.marine.matricesWritten,
      school, shark,
    };
  }

  benchFire(seconds = 0): Record<string, unknown> {
    const p = this.lastPlayerPos;
    const dir = tmpVec.set(this.lastCamDir.x, 0, this.lastCamDir.z);
    if (dir.lengthSq() < 0.001) dir.set(0, 0, -1);
    dir.normalize();
    if (seconds <= 0 || !this.benchFireBoat
      || !this.placed.includes(this.benchFireBoat)) {
      this.placed = this.placed.filter((pl) => pl.kind !== 'jangada');
      for (const [id, node] of [...this.fireNodes]) {
        if (!id.startsWith('colocada:jangada:')) continue;
        this.fireNodes.delete(id);
        this.fireMeta.delete(id);
        this.removeFireVisual(id);
        delete this.savedFire[id];
        void node;
      }
      const x = p.x + dir.x * 6.5;
      const z = p.z + dir.z * 6.5;
      const boat: PlacedStructure = {
        kind: 'jangada',
        x, y: this.groundHeightAt(x, z) + 0.05, z,
        rot: Math.atan2(dir.x, dir.z) + 0.55,
        boat: { speed: 0, grounded: true, cargoLogId: null },
      };
      this.benchFireBoat = boat;
      this.placed.push(boat);
      this.rebuildPlaced();
      this.syncFireNodes();
      const sail = [...this.fireNodes.values()]
        .find((node) => node.id.endsWith(':vela'));
      if (sail) {
        // Canto inferior esquerdo da vela, no referencial dela.
        const cos = Math.cos(boat.rot);
        const sin = Math.sin(boat.rot);
        const lx = 0.72;
        const lz = 0.7;
        this.torchSetFire(sail, {
          x: boat.x + lx * cos + lz * sin,
          y: boat.y + 1.5,
          z: boat.z - lx * sin + lz * cos,
        });
      }
    } else {
      let remaining = seconds;
      while (remaining > 0) {
        const step = Math.min(0.5, remaining);
        remaining -= step;
        this.syncFireNodes();
        const events = advanceFire(
          [...this.fireNodes.values()], step,
          { rainAt: () => 0 },
        );
        for (const event of events) {
          const node = this.fireNodes.get(event.nodeId);
          if (event.kind === 'espalhou') sounds.wildfire('espalhou', event);
          if (event.kind === 'consumiu' && node) {
            sounds.wildfire('consumiu', event);
            this.applyFireConsumed(node);
          }
        }
      }
      this.syncFireNodes();
    }
    this.updateFireVisuals(0, p);
    this.save();
    const boat = this.benchFireBoat;
    return {
      boat: boat ? { x: boat.x, y: boat.y, z: boat.z, rot: boat.rot } : null,
      burnedParts: boat?.burnedParts ?? [],
      placedKinds: this.placed.map((pl) => pl.kind),
      view: boat ? {
        x: p.x, y: p.y, z: p.z,
        yaw: Math.atan2(-dir.x, -dir.z), pitch: -0.08,
      } : null,
      fire: this.fireState(),
    };
  }


  /**
   * Bancada v12: jangada sobre água funda pegando fogo —
   * avança a simulação (fogo + vazamento + alagamento +
   * inclinação para o acúmulo + pouso no fundo) em passos,
   * para close/simulação queimando até afundar.
   */
  benchSinking(seconds = 0): Record<string, unknown> {
    const p = this.lastPlayerPos;
    const dir = tmpVec.set(this.lastCamDir.x, 0, this.lastCamDir.z);
    if (dir.lengthSq() < 0.001) dir.set(0, 0, -1);
    dir.normalize();
    if (seconds <= 0 || !this.benchSinkingBoat
      || !this.placed.includes(this.benchSinkingBoat)) {
      this.placed = this.placed.filter((pl) => pl.kind !== 'jangada');
      for (const id of [...this.fireNodes.keys()]) {
        if (!id.startsWith('colocada:jangada:')) continue;
        this.fireNodes.delete(id);
        this.fireMeta.delete(id);
        this.removeFireVisual(id);
        delete this.savedFire[id];
      }
      // Água funda de verdade perto do jogador (preferindo a
      // direção da vista), para o close ler o afundamento.
      let spot: { x: number; z: number } | null = null;
      let bestScore = Infinity;
      for (let dist = 9; dist <= 105; dist += 3) {
        for (let i = 0; i < 24; i++) {
          const angle = (i / 24) * Math.PI * 2;
          const x = p.x + Math.sin(angle) * dist;
          const z = p.z + Math.cos(angle) * dist;
          if (this.groundHeightAt(x, z) >= -2.6) continue;
          const facing = Math.sin(angle) * dir.x + Math.cos(angle) * dir.z;
          const score = dist + (1 - facing) * 22;
          if (score < bestScore) {
            bestScore = score;
            spot = { x, z };
          }
        }
      }
      if (!spot) spot = { x: p.x + dir.x * 48, z: p.z + dir.z * 48 };
      const boat: PlacedStructure = {
        kind: 'jangada',
        x: spot.x, y: -0.04, z: spot.z,
        rot: Math.atan2(dir.x, dir.z) + 0.55,
        boat: {
          speed: 0, grounded: false, cargoLogId: null,
          sinking: initialBoatSinking(),
        },
      };
      this.benchSinkingBoat = boat;
      this.placed.push(boat);
      this.rebuildPlaced();
      this.syncFireNodes();
      const sail = [...this.fireNodes.values()]
        .find((node) => node.id.endsWith(':vela'));
      if (sail) {
        const cos = Math.cos(boat.rot);
        const sin = Math.sin(boat.rot);
        const lx = 0.72;
        const lz = 0.7;
        this.torchSetFire(sail, {
          x: boat.x + lx * cos + lz * sin,
          y: boat.y + 1.5,
          z: boat.z - lx * sin + lz * cos,
        });
      }
    } else {
      let remaining = seconds;
      const player = p.clone();
      while (remaining > 0) {
        const step = Math.min(0.5, remaining);
        remaining -= step;
        this.syncFireNodes();
        const events = advanceFire(
          [...this.fireNodes.values()], step,
          { rainAt: () => 0 },
        );
        for (const event of events) {
          const node = this.fireNodes.get(event.nodeId);
          if (event.kind === 'espalhou') sounds.wildfire('espalhou', event);
          if (event.kind === 'apagou-agua' || event.kind === 'apagou-chuva') {
            sounds.wildfire('apagou', event);
          }
          if (event.kind === 'consumiu' && node) {
            sounds.wildfire('consumiu', event);
            this.applyFireConsumed(node);
          }
        }
        this.updateBoatSinking(step, player);
        this.updateBoat(step, player);
      }
      this.syncFireNodes();
    }
    this.updateFireVisuals(0, p);
    this.save();
    const boat = this.benchSinkingBoat;
    const sinking = boat?.boat?.sinking;
    const burn = boat ? this.boatBurnState(boat) : null;
    return {
      boat: boat ? {
        x: boat.x, y: boat.y, z: boat.z, rot: boat.rot,
        ground: this.groundHeightAt(boat.x, boat.z),
      } : null,
      sinking: sinking ? { ...sinking } : null,
      burnProgress: burn?.progress ?? 0,
      worstPart: burn?.worstPart ?? null,
      burning: burn?.burning ?? false,
      burnedParts: boat?.burnedParts ?? [],
      salvageNext: boat ? this.boatSalvageNext(boat) : null,
      view: boat ? (() => {
        const dx = p.x - boat.x;
        const dz = p.z - boat.z;
        const len = Math.hypot(dx, dz) || 1;
        const vx = boat.x + (dx / len) * 15;
        const vz = boat.z + (dz / len) * 15;
        return {
          x: vx, y: 2.4, z: vz,
          yaw: Math.atan2(-(boat.x - vx), -(boat.z - vz)), pitch: -0.1,
        };
      })() : null,
      fire: this.fireState(),
    };
  }


  /**
   * Bancada v13: jangada em água funda acompanhando as ondas
   * + abrigo reforçado queimando do canto, cedendo com
   * madeiras despencando até cinza irregular no chão.
   * seconds=0 monta/acende; chamadas seguintes avançam onda,
   * fogo, desmoronamento e flutuação em passos.
   */
  benchWavesFire(seconds = 0): Record<string, unknown> {
    const p = this.lastPlayerPos;
    const dir = tmpVec.set(this.lastCamDir.x, 0, this.lastCamDir.z);
    if (dir.lengthSq() < 0.001) dir.set(0, 0, -1);
    dir.normalize();
    // Relógio de onda da bancada: mesma fórmula do oceano,
    // amplitude de vento para o balanço ler no close.
    this.benchWaveProvider = (x, z) => waveHeightAt(
      x, z, this.benchWaveClock, 0, 1.3,
    );
    if (seconds <= 0 || !this.benchWavesBoat
      || !this.placed.includes(this.benchWavesBoat)) {
      this.placed = this.placed.filter(
        (pl) => pl.kind !== 'jangada' && pl.kind !== 'abrigo_reforcado',
      );
      for (const id of [...this.fireNodes.keys()]) {
        if (!id.startsWith('colocada:jangada:')
          && !id.startsWith('colocada:abrigo_reforcado:')) continue;
        this.fireNodes.delete(id);
        this.fireMeta.delete(id);
        this.removeFireVisual(id);
        delete this.savedFire[id];
        this.fireDebrisSpawned.delete(id);
        this.fireCollapseStage.delete(id);
      }
      for (const id of Object.keys(this.savedFire)) {
        if (id.startsWith('colocada:jangada:')
          || id.startsWith('colocada:abrigo_reforcado:')) {
          delete this.savedFire[id];
        }
      }
      this.fireDebris = [];
      this.benchWaveClock = 0;
      // Água funda perto, preferindo a direção da vista.
      let spot: { x: number; z: number } | null = null;
      let bestScore = Infinity;
      for (let dist = 10; dist <= 105; dist += 3) {
        for (let i = 0; i < 24; i++) {
          const angle = (i / 24) * Math.PI * 2;
          const x = p.x + Math.sin(angle) * dist;
          const z = p.z + Math.cos(angle) * dist;
          if (this.groundHeightAt(x, z) >= -2.4) continue;
          const facing = Math.sin(angle) * dir.x + Math.cos(angle) * dir.z;
          const score = dist + (1 - facing) * 22;
          if (score < bestScore) {
            bestScore = score;
            spot = { x, z };
          }
        }
      }
      if (!spot) spot = { x: p.x + dir.x * 48, z: p.z + dir.z * 48 };
      const boat: PlacedStructure = {
        kind: 'jangada',
        x: spot.x, y: -0.04, z: spot.z,
        rot: Math.atan2(dir.x, dir.z) + 0.55,
        boat: { speed: 0, grounded: false, cargoLogId: null },
      };
      this.benchWavesBoat = boat;
      this.placed.push(boat);
      // Abrigo em chão firme à frente do jogador.
      let shelterSpot = {
        x: p.x + dir.x * 7, z: p.z + dir.z * 7,
      };
      let shelterScore = Infinity;
      for (let dist = 5; dist <= 14; dist += 1) {
        for (let i = 0; i < 16; i++) {
          const angle = Math.atan2(dir.x, dir.z) + (i / 16 - 0.5) * 1.6;
          const x = p.x + Math.sin(angle) * dist;
          const z = p.z + Math.cos(angle) * dist;
          const ground = this.groundHeightAt(x, z);
          if (ground < 0.25 || ground > 3.2) continue;
          const score = dist + Math.abs(ground - 1) * 2;
          if (score < shelterScore) {
            shelterScore = score;
            shelterSpot = { x, z };
          }
        }
      }
      const shelter: PlacedStructure = {
        kind: 'abrigo_reforcado',
        x: shelterSpot.x,
        y: this.groundHeightAt(shelterSpot.x, shelterSpot.z),
        z: shelterSpot.z,
        rot: Math.atan2(dir.x, dir.z) + 0.4,
        integrity: 2,
      };
      this.benchWavesShelter = shelter;
      this.placed.push(shelter);
      this.rebuildPlaced();
      this.syncFireNodes();
      const node = [...this.fireNodes.values()].find(
        (entry) => entry.id.startsWith('colocada:abrigo_reforcado:'),
      );
      if (node) {
        const cos = Math.cos(shelter.rot);
        const sin = Math.sin(shelter.rot);
        const lx = -1.65;
        const lz = -1.35;
        this.torchSetFire(node, {
          x: shelter.x + lx * cos + lz * sin,
          y: shelter.y + 0.3,
          z: shelter.z - lx * sin + lz * cos,
        });
      }
    } else {
      let remaining = seconds;
      const player = p.clone();
      while (remaining > 0) {
        const step = Math.min(0.5, remaining);
        remaining -= step;
        this.benchWaveClock += step;
        this.syncFireNodes();
        const events = advanceFire(
          [...this.fireNodes.values()], step,
          { rainAt: () => 0 },
        );
        for (const event of events) {
          const node = this.fireNodes.get(event.nodeId);
          if (event.kind === 'consumiu' && node) {
            this.applyFireConsumed(node);
          }
        }
        this.updateFireCollapse(step, player);
        this.updatePlacedPoses(step);
        this.updateBoat(step, player);
      }
      this.syncFireNodes();
    }
    this.updateBoat(0.016, p.clone());
    this.updateFireVisuals(0, p);
    this.save();
    const boat = this.benchWavesBoat;
    const shelter = this.benchWavesShelter;
    const wave = boat ? boatWavePose(
      'jangada', boat.x, boat.z, boat.rot, this.benchWaveClock,
      { sample: this.effectiveWaveProvider() },
    ) : null;
    const viewFor = (
      target: PlacedStructure | null, dist: number, height: number,
    ) => {
      if (!target) return null;
      const dx = p.x - target.x;
      const dz = p.z - target.z;
      const len = Math.hypot(dx, dz) || 1;
      const vx = target.x + (dx / len) * dist;
      const vz = target.z + (dz / len) * dist;
      return {
        x: vx, y: height, z: vz,
        yaw: Math.atan2(-(target.x - vx), -(target.z - vz)),
        pitch: -0.12,
      };
    };
    return {
      boat: boat ? {
        x: boat.x, y: boat.y, z: boat.z, rot: boat.rot,
        pitch: boat.pitch ?? 0, roll: boat.roll ?? 0,
        ground: this.groundHeightAt(boat.x, boat.z),
        waveY: wave?.waveY ?? null,
        clearance: wave?.clearance ?? null,
      } : null,
      shelter: shelter ? {
        x: shelter.x, y: shelter.y, z: shelter.z, rot: shelter.rot,
        drop: shelter.drop ?? 0,
        tiltX: shelter.tiltX ?? 0, tiltZ: shelter.tiltZ ?? 0,
        placed: this.placed.includes(shelter),
      } : null,
      waveClock: this.benchWaveClock,
      boatView: viewFor(boat, 13, 2.6),
      shelterView: viewFor(
        shelter, 9, (shelter?.y ?? 1) + 2.4,
      ),
      fire: this.fireState(),
    };
  }

  /** Clique com tocha/lampião: acende (fogueira/fricção) ou apaga. */
  private togglePortableFire(tool: CraftedItem): void {
    const kind = tool.kind as 'tocha' | 'lampiao';
    if (tool.lit) {
      tool.lit = false;
      sounds.portableFire(kind, 'apagar', this.lastPlayerPos);
      this.showTextPopup(
        kind === 'tocha' ? 'Tocha apagada' : 'Lampião apagado', kind,
      );
      this.refreshHand();
      this.save();
      return;
    }
    if ((tool.fuel ?? 0) <= 0) {
      this.showTextPopup(
        kind === 'tocha'
          ? 'A mecha acabou — alimente com fibra pela mochila ou refaça a tocha'
          : 'O pavio acabou — alimente com fibra pela mochila',
        kind,
      );
      return;
    }
    if (this.portableFireInWater(this.lastPlayerPos)) {
      this.showTextPopup('Dentro da água não acende', kind);
      return;
    }
    // Encostar numa fogueira acesa (ou lampião aceso) pega na hora.
    const nearFire = this.placed.some((pl) => {
      const d = Math.hypot(pl.x - this.lastPlayerPos.x, pl.z - this.lastPlayerPos.z);
      if (d > 2.8) return false;
      return (isCampfireKind(pl.kind) && pl.fire?.state === 'acesa')
        || (pl.kind === 'lampiao' && pl.lamp?.tool.lit === true);
    });
    if (nearFire) {
      tool.lit = true;
      sounds.portableFire(kind, 'acender', this.lastPlayerPos);
      this.showTextPopup(
        kind === 'tocha' ? 'Tocha acesa na fogueira' : 'Lampião aceso na fogueira',
        kind,
      );
      this.refreshHand();
      this.save();
      return;
    }
    if (kind === 'tocha'
      && this.rainHere(this.lastPlayerPos.x, this.lastPlayerPos.z) > 0.55) {
      this.showTextPopup('A chuva não deixa a tocha pegar', kind);
      return;
    }
    // Sem fogo: fricção, demorando — gesto com tempo próprio.
    this.igniteGesture = {
      toolId: tool.id, t: 0, duration: kind === 'tocha' ? 2.2 : 3.0,
    };
    this.showTextPopup(
      kind === 'tocha'
        ? 'Esfregando a mecha por fricção…'
        : 'Esfregando o pavio por fricção…',
      kind,
    );
  }

  /** Queima, luz, chama e sons da luz portátil (mão e colocada). */
  private updatePortableFire(dt: number, playerPos: THREE.Vector3): void {
    const now = performance.now() * 0.001;
    if (this.igniteGesture) {
      const gesture = this.igniteGesture;
      gesture.t += dt;
      if (gesture.t >= gesture.duration) {
        this.igniteGesture = null;
        const tool = this.crafted.find((c) => c.id === gesture.toolId);
        if (tool && (tool.fuel ?? 0) > 0
          && !this.portableFireInWater(playerPos)
          && !(tool.kind === 'tocha'
            && this.rainHere(playerPos.x, playerPos.z) > 0.68)) {
          tool.lit = true;
          sounds.portableFire(
            tool.kind as 'tocha' | 'lampiao', 'acender', playerPos,
          );
          this.showTextPopup(
            tool.kind === 'tocha' ? 'A tocha pegou fogo' : 'O lampião acendeu',
            tool.kind,
          );
          this.refreshHand();
          this.save();
        }
      }
    }
    let changed = false;
    const burn = (tool: CraftedItem, x: number, z: number): void => {
      if (!tool.lit) return;
      // Criativo: chama acesa sem consumir combustível.
      if (!CREATIVE_MODE) tool.fuel = Math.max(0, (tool.fuel ?? 0) - dt);
      if ((tool.fuel ?? 0) <= 0) {
        tool.lit = false;
        sounds.portableFire(
          tool.kind as 'tocha' | 'lampiao', 'apagar', { x, z },
        );
        this.showTextPopup(
          tool.kind === 'tocha'
            ? 'A tocha queimou até o fim'
            : 'O lampião apagou — pavio no fim',
          tool.kind,
        );
        changed = true;
      }
    };
    for (const tool of this.crafted) {
      if (tool.kind === 'tocha' || tool.kind === 'lampiao') {
        burn(tool, playerPos.x, playerPos.z);
      }
    }
    for (const pl of this.placed) {
      if (pl.kind === 'lampiao' && pl.lamp) {
        burn(pl.lamp.tool, pl.x, pl.z);
        const visual = this.placedFlames.get(pl);
        if (visual) {
          const lit = pl.lamp.tool.lit === true;
          visual.flame.visible = lit;
          visual.flame.scale.set(
            1, 1 + Math.sin(now * 7 + pl.x) * 0.06, 1,
          );
          visual.light.intensity = lit
            ? 13 + Math.sin(now * 5.3 + pl.z) * 0.8 : 0;
        }
      }
    }
    // Chuva/água apagam a tocha na mão; lampião protegido resiste
    // à chuva e só apaga mergulhando.
    const tool = this.portableTool();
    if (tool?.lit) {
      const submerged = this.portableFireInWater(playerPos);
      const rain = this.rainHere(playerPos.x, playerPos.z);
      // Chuva média também apaga a tocha, só demora mais (v9).
      if (tool.kind === 'tocha' && rain > 0.5 && rain <= 0.68) {
        this.torchRainT += dt * (rain - 0.4);
      } else {
        this.torchRainT = 0;
      }
      if (submerged || (tool.kind === 'tocha'
        && (rain > 0.68 || this.torchRainT > 4))) {
        this.torchRainT = 0;
        tool.lit = false;
        sounds.portableFire(
          tool.kind as 'tocha' | 'lampiao', 'apagar', playerPos,
        );
        this.showTextPopup(
          submerged
            ? (tool.kind === 'tocha' ? 'A água apagou a tocha' : 'A água apagou o lampião')
            : 'A chuva apagou a tocha',
          tool.kind,
        );
        changed = true;
      }
    }
    // Luz e chama na mão: tocha treme, lampião é estável.
    const litTool = tool?.lit ? tool : null;
    if (litTool) {
      const flicker = litTool.kind === 'tocha'
        ? 1 + Math.sin(now * 11) * 0.14 + Math.sin(now * 23.7) * 0.09
        : 1 + Math.sin(now * 5.3) * 0.035;
      this.handLight.position.set(playerPos.x, playerPos.y + 0.15, playerPos.z);
      this.handLight.intensity = (litTool.kind === 'tocha' ? 16 : 13) * flicker;
      this.handLight.distance = litTool.kind === 'tocha' ? 17 : 15;
      this.crackleT -= dt;
      if (this.crackleT <= 0) {
        this.crackleT = 0.25 + Math.random() * 0.7;
        sounds.portableFire('tocha', 'crepitar', playerPos);
      }
    } else {
      this.handLight.intensity = 0;
    }
    this.syncHandFlames((litTool?.kind as 'tocha' | 'lampiao' | undefined) ?? null, now);
    this.portableSaveT += dt;
    if (changed || this.portableSaveT > 10) {
      this.portableSaveT = 0;
      if (changed) this.refreshHand();
      this.save();
    }
  }

  /** Chama do viewmodel acompanha o estado real (braço ou fallback). */
  private syncHandFlames(kind: 'tocha' | 'lampiao' | null, now: number): void {
    const wanted = kind === 'tocha' ? 'chama-tocha'
      : kind === 'lampiao' ? 'chama-lampiao' : null;
    this.handGroup.traverse((obj) => {
      if (obj.name === 'chama-tocha' || obj.name === 'chama-lampiao') {
        obj.visible = obj.name === wanted;
        if (obj.visible) {
          const s = 1 + Math.sin(now * 13 + obj.position.y * 9) * 0.16;
          obj.scale.set(1, s, 1);
          obj.rotation.z = Math.sin(now * 9.1) * 0.09;
        }
      }
    });
  }

  /** Alimenta mecha/pavio com 1 fibra ou tecido da mochila. */
  private feedPortableFire(tool: CraftedItem): void {
    const food: ItemId | null = this.inventory.tecido > 0 ? 'tecido'
      : this.inventory.fibra > 0 ? 'fibra' : null;
    if (!food) {
      this.showTextPopup('Sem fibra ou tecido para alimentar', tool.kind);
      return;
    }
    this.inventory[food]--;
    const spec = fuelSpec(food)!;
    const factor = tool.kind === 'lampiao' ? 1.9 : 0.55;
    tool.fuel = (tool.fuel ?? 0) + spec.seconds * factor;
    sounds.fuel(this.lastPlayerPos);
    this.showTextPopup(
      `Mecha alimentada — fogo para ${formatBurnTime(tool.fuel)}`,
      tool.kind,
    );
    this.refreshCounts();
    this.refreshPanel();
    this.save();
  }

  /** Lampião pela mochila: no chão, ou pendurado perto do abrigo. */
  private placeLamp(tool: CraftedItem): void {
    const dir = tmpVec.set(this.lastCamDir.x, 0, this.lastCamDir.z);
    if (dir.lengthSq() < 0.001) dir.set(0, 0, -1);
    dir.normalize();
    const x = this.lastPlayerPos.x + dir.x * 1.5;
    const z = this.lastPlayerPos.z + dir.z * 1.5;
    const shelter = this.placed.find((pl) =>
      (pl.kind === 'abrigo' || pl.kind === 'abrigo_reforcado')
      && !pl.collapsed
      && Math.hypot(pl.x - x, pl.z - z) < 2.6);
    const y = shelter
      ? shelter.y + (shelter.kind === 'abrigo_reforcado' ? 1.85 : 1.5)
      : this.groundHeightAt(x, z);
    this.crafted = this.crafted.filter((c) => c.id !== tool.id);
    if (this.equippedId === tool.id) this.equippedId = null;
    this.placed.push({
      kind: 'lampiao', x, y, z,
      rot: Math.atan2(dir.x, dir.z) + 0.55,
      lamp: { tool, hung: shelter !== undefined },
    });
    sounds.place({ x, z });
    this.rebuildPlaced();
    this.togglePanel(false);
    this.showTextPopup(
      shelter ? 'Lampião pendurado no abrigo' : 'Lampião colocado no chão',
      'lampiao',
    );
    this.refreshHotbar();
    this.refreshHand();
    this.refreshPanel();
    this.save();
  }

  private pickUpLamp(pl: PlacedStructure): void {
    if (!pl.lamp) return;
    this.placed = this.placed.filter((other) => other !== pl);
    this.crafted.push(pl.lamp.tool);
    this.equippedId = pl.lamp.tool.id;
    this.shellEquipped = false;
    this.aimedLamp = null;
    sounds.equip();
    this.rebuildPlaced();
    this.showTextPopup('Lampião recolhido', 'lampiao');
    this.refreshHotbar();
    this.refreshHand();
    this.refreshPrompt();
    this.save();
  }

  // --- Pesca ---------------------------------------------------------

  private castFishing(tool: CraftedItem): void {
    if (this.fishing) {
      this.reelFishing(tool);
      return;
    }
    const dir = tmpVec.set(this.lastCamDir.x, 0, this.lastCamDir.z);
    if (dir.lengthSq() < 0.001) dir.set(0, 0, -1);
    dir.normalize();
    // Lança até a boia cair em água de verdade (5–11 m).
    let spot: { x: number; z: number } | null = null;
    for (const dist of [7.5, 9, 6, 10.5, 5]) {
      const x = this.lastPlayerPos.x + dir.x * dist;
      const z = this.lastPlayerPos.z + dir.z * dist;
      if (this.groundHeightAt(x, z) < -0.55) {
        spot = { x, z };
        break;
      }
    }
    if (!spot) {
      this.showTextPopup('Mire em água funda para lançar a linha', 'vara_pesca');
      return;
    }
    // Beliscada conforme lugar/hora/clima: amanhecer/entardecer e
    // chuva leve ajudam; tempestade e meio-dia espantam; água
    // mais funda e longe da margem rende peixe mais rápido.
    const depth = -this.groundHeightAt(spot.x, spot.z);
    const hour = this.hour;
    const dawnDusk = Math.min(
      Math.abs(hour - 6.5), Math.abs(hour - 17.5),
    );
    let rate = 0.55 + Math.min(depth, 4) * 0.12;
    rate *= dawnDusk < 2 ? 1.7 : dawnDusk < 4 ? 1.15 : 0.75;
    if (this.weatherRain > 0.05 && this.weatherRain < 0.45) rate *= 1.35;
    if (this.weatherRain >= 0.65) rate *= 0.35;
    if (hour > 19.5 || hour < 5) rate *= 0.8;
    const biteAt = Math.max(2.5, (7 + Math.random() * 9) / rate);
    this.fishing = {
      x: spot.x, z: spot.z, t: 0, biteAt,
      state: 'esperando', biteLeft: 0,
    };
    sounds.fishing('lancar', spot);
    this.swingT = 0;
    this.wearTool(tool, 0.006);
    this.buildFishingVisual();
    this.showTextPopup('Linha lançada — espere a boia afundar', 'vara_pesca');
    this.refreshPrompt();
  }

  private buildFishingVisual(): void {
    this.fishingGroup.clear();
    const bobber = new THREE.Mesh(
      new THREE.SphereGeometry(0.09, 10, 8),
      new THREE.MeshStandardMaterial({
        color: 0xc93b2e, flatShading: true, roughness: 0.55,
      }),
    );
    bobber.name = 'boia';
    this.bobber = bobber;
    this.fishingGroup.add(bobber);
    const lineGeo = new THREE.BufferGeometry().setFromPoints([
      new THREE.Vector3(), new THREE.Vector3(),
    ]);
    this.fishingLine = new THREE.Line(
      lineGeo,
      new THREE.LineBasicMaterial({ color: 0xd8e2ea, transparent: true, opacity: 0.75 }),
    );
    this.fishingGroup.add(this.fishingLine);
    this.fishingGroup.visible = true;
  }

  private endFishing(): void {
    this.fishing = null;
    this.fishingGroup.visible = false;
    this.refreshPrompt();
  }

  private reelFishing(tool: CraftedItem): void {
    const fishing = this.fishing;
    if (!fishing) return;
    if (fishing.state === 'beliscando') {
      sounds.fishing('fisgar', fishing);
      sounds.fishing('recolher', fishing);
      this.swingT = 0;
      this.wearTool(tool, 0.012);
      this.discoveries.add('peixe');
      this.endFishing();
      this.gainItem('peixe', 1);
      this.showTextPopup('Peixe fisgado!', 'peixe');
      this.save();
    } else {
      sounds.fishing('recolher', fishing);
      this.endFishing();
      this.showTextPopup('Recolheu a linha — ainda não tinha beliscado', 'vara_pesca');
    }
  }

  private updateFishing(dt: number, playerPos: THREE.Vector3): void {
    const fishing = this.fishing;
    if (!fishing) return;
    if (this.equipped()?.kind !== 'vara_pesca'
      || Math.hypot(fishing.x - playerPos.x, fishing.z - playerPos.z) > 16) {
      this.endFishing();
      return;
    }
    fishing.t += dt;
    const now = performance.now() * 0.001;
    if (fishing.state === 'esperando' && fishing.t >= fishing.biteAt) {
      fishing.state = 'beliscando';
      fishing.biteLeft = 1.15;
      sounds.fishing('belisca', fishing);
      this.showTextPopup('Beliscou! Clique para fisgar!', 'peixe');
      this.refreshPrompt();
    } else if (fishing.state === 'beliscando') {
      fishing.biteLeft -= dt;
      if (fishing.biteLeft <= 0) {
        sounds.fishing('recolher', fishing);
        this.showTextPopup('O peixe escapou… lance de novo', 'vara_pesca');
        this.endFishing();
        return;
      }
    }
    if (this.bobber) {
      const dip = fishing.state === 'beliscando'
        ? -0.16 + Math.sin(now * 22) * 0.03
        : Math.sin(now * 2.2 + fishing.x) * 0.035;
      this.bobber.position.set(fishing.x, 0.05 + dip, fishing.z);
    }
    if (this.fishingLine) {
      const pos = this.fishingLine.geometry.getAttribute('position') as THREE.BufferAttribute;
      const dir = this.lastCamDir;
      pos.setXYZ(0,
        playerPos.x + dir.x * 1.3, playerPos.y + 0.05, playerPos.z + dir.z * 1.3);
      pos.setXYZ(1, fishing.x, 0.12, fishing.z);
      pos.needsUpdate = true;
    }
  }

  // --- Barco ---------------------------------------------------------

  // --- Prensa de papel (v13) ------------------------------------------------
  // Item exclusivo do papel: fibra macerada e molhada, prensada
  // sob a pedra e secando com o tempo vira folha. Guarda a fibra
  // em processamento; papel só nasce nela.

  private pressPrompt(pl: PlacedStructure): { label: string; button: string } {
    const press = pl.press ?? initialPaperPress();
    if (press.ready > 0) {
      return {
        label: `Coletar papel pronto (${press.ready} folha(s))`,
        button: 'PEGAR',
      };
    }
    if (press.pressing !== null) {
      return {
        label: `Prensa secando a folha — ${Math.ceil(press.pressing)}s`,
        button: 'PRENSA',
      };
    }
    if (press.fiber >= PAPER_FIBER_PER_SHEET && press.water >= 1) {
      return { label: 'Prensar a folha (fibra molhada sob a pedra)', button: 'PRENSAR' };
    }
    if (press.fiber >= PAPER_FIBER_PER_SHEET && this.inventory.concha_agua > 0) {
      return { label: 'Molhar a fibra macerada com a concha', button: 'MOLHAR' };
    }
    if (press.fiber < PAPER_PRESS_FIBER_CAP && this.inventory.fibra > 0) {
      return {
        label: `Macerar fibra na prensa (${press.fiber}/${PAPER_FIBER_PER_SHEET} por folha)`,
        button: 'MACERAR',
      };
    }
    return {
      label: `Prensa de papel — ${press.fiber} fibra, ${press.water} água guardadas`,
      button: 'PRENSA',
    };
  }

  private interactPress(pl: PlacedStructure): void {
    if (!pl.press) pl.press = initialPaperPress();
    const press = pl.press;
    if (press.ready > 0) {
      const sheets = press.ready;
      press.ready = 0;
      sounds.collect('geral', pl);
      this.gainItem('papel', sheets);
      this.refreshPrompt();
      return;
    }
    if (press.pressing !== null) {
      this.showTextPopup(
        `A folha está prensando e secando — faltam ${Math.ceil(press.pressing)}s`,
        'prensa_papel',
      );
      return;
    }
    if (startPaperPress(press)) {
      sounds.paperPress('prensar', pl);
      this.showTextPopup('Prensando: a pedra aperta, o tempo seca', 'prensa_papel');
      this.rebuildPlaced();
      this.refreshPrompt();
      this.save();
      return;
    }
    if (press.fiber >= PAPER_FIBER_PER_SHEET
      && press.water < PAPER_PRESS_WATER_CAP
      && this.inventory.concha_agua > 0) {
      const freshBefore = this.survival.freshShellWater;
      const totalBefore = this.inventory.concha_agua;
      this.inventory.concha_agua--;
      this.inventory.concha++;
      this.survival.freshShellWater = freshBefore >= totalBefore
        ? Math.max(0, freshBefore - 1)
        : Math.min(freshBefore, this.inventory.concha_agua);
      press.water++;
      sounds.shellWater('encher');
      this.showTextPopup('Fibra molhada — agora prense', 'concha_agua');
      this.refreshCounts();
      this.rebuildPlaced();
      this.refreshPrompt();
      this.save();
      return;
    }
    if (press.fiber < PAPER_PRESS_FIBER_CAP && this.inventory.fibra > 0) {
      this.inventory.fibra--;
      press.fiber++;
      sounds.collect('fibra', pl);
      this.showTextPopup(
        `Fibra macerada na prensa (${press.fiber}/${PAPER_FIBER_PER_SHEET} por folha)`,
        'fibra',
      );
      this.refreshCounts();
      this.rebuildPlaced();
      this.refreshPrompt();
      this.save();
      return;
    }
    this.showTextPopup(
      press.fiber < PAPER_FIBER_PER_SHEET
        ? 'A prensa pede fibra para macerar'
        : 'A prensa pede água da concha para molhar a fibra',
      'prensa_papel',
    );
  }

  /** Tempo passa nas prensas: folha seca fica pronta (som real). */
  private updatePresses(dt: number): void {
    for (const pl of this.placed) {
      if (pl.kind !== 'prensa_papel' || !pl.press) continue;
      if (pl.press.pressing === null) continue;
      const result = advancePaperPress(pl.press, dt);
      if (result.finished) {
        sounds.paperPress('pronto', pl);
        this.showTextPopup('Papel pronto na prensa!', 'papel');
        this.rebuildPlaced();
        this.refreshPrompt();
        this.save();
      }
    }
  }

  // --- Destilador e combustível refinado (Camada 7 · v1) ----------
  // Caminho do construtor: resina raspada das árvores destila
  // com calor de lenha seca e enche o recipiente. Caminho do
  // oportunista: encher o recipiente no tanque dos navios do
  // porto da vila, com sino/luzes e reposição lenta de
  // consequência — sem NPC ainda.

  private distillerPrompt(pl: PlacedStructure): { label: string; button: string } {
    const d = pl.distiller ?? initialDistiller();
    if (d.ready > 0 && this.inventory.recipiente > 0) {
      return {
        label: `Encher recipiente com o destilado pronto (${d.ready} fornada(s))`,
        button: 'ENCHER',
      };
    }
    if (d.distilling !== null) {
      return {
        label: `Destilando a resina — borbulhando, faltam ${Math.ceil(d.distilling)}s`,
        button: 'DESTILADOR',
      };
    }
    if (d.ready > 0) {
      return {
        label: 'Destilado pronto — falta um recipiente vazio para encher',
        button: 'DESTILADOR',
      };
    }
    if (d.resin >= RESIN_PER_BATCH && d.heat >= 1) {
      return { label: 'Acender a fornalha e destilar a resina', button: 'DESTILAR' };
    }
    if (d.resin >= RESIN_PER_BATCH && this.inventory.galho_seco > 0) {
      return { label: 'Pôr lenha seca na fornalha do destilador', button: 'LENHA' };
    }
    if (d.resin < DISTILLER_RESIN_CAP && this.inventory.resina > 0) {
      return {
        label: `Pôr resina na cuba (${d.resin}/${RESIN_PER_BATCH} por fornada)`,
        button: 'RESINA',
      };
    }
    return {
      label: `Destilador primitivo — ${d.resin} resina, ${d.heat} lenha guardadas`,
      button: 'DESTILADOR',
    };
  }

  private interactDistiller(pl: PlacedStructure): void {
    if (!pl.distiller) pl.distiller = initialDistiller();
    const d = pl.distiller;
    const creative = CREATIVE_MODE;
    if (d.ready > 0 && this.inventory.recipiente > 0) {
      d.ready--;
      if (!creative) this.inventory.recipiente--;
      sounds.tankPour(pl);
      this.gainItem('combustivel', 1);
      this.showTextPopup(
        'Recipiente cheio de combustível refinado — despeje no tanque do barco a motor pela mochila, no leme',
        'combustivel',
      );
      this.refreshCounts();
      this.rebuildPlaced();
      this.refreshPrompt();
      this.save();
      return;
    }
    if (d.distilling !== null) {
      this.showTextPopup(
        `A resina está destilando — faltam ${Math.ceil(d.distilling)}s de borbulha`,
        'destilador',
      );
      return;
    }
    if (creative && d.ready < DISTILLER_READY_CAP) {
      d.resin = Math.max(d.resin, RESIN_PER_BATCH);
      d.heat = Math.max(d.heat, 1);
    }
    if (startDistilling(d)) {
      sounds.distiller('borbulhando', pl);
      this.showTextPopup('Fornalha acesa: a resina começou a destilar', 'destilador');
      this.rebuildPlaced();
      this.refreshPrompt();
      this.save();
      return;
    }
    if (d.resin >= RESIN_PER_BATCH && d.heat < DISTILLER_HEAT_CAP
      && this.inventory.galho_seco > 0) {
      if (!creative) this.inventory.galho_seco--;
      d.heat++;
      sounds.fuel(pl);
      this.showTextPopup('Lenha seca na fornalha — agora destile', 'galho_seco');
      this.refreshCounts();
      this.rebuildPlaced();
      this.refreshPrompt();
      this.save();
      return;
    }
    if (d.resin < DISTILLER_RESIN_CAP && this.inventory.resina > 0) {
      if (!creative) this.inventory.resina--;
      d.resin++;
      sounds.collect('geral', pl);
      this.showTextPopup(
        `Resina na cuba (${d.resin}/${RESIN_PER_BATCH} por fornada)`,
        'resina',
      );
      this.refreshCounts();
      this.rebuildPlaced();
      this.refreshPrompt();
      this.save();
      return;
    }
    this.showTextPopup(
      d.ready > 0
        ? 'O destilado está pronto — falta um recipiente vazio para encher'
        : d.resin < RESIN_PER_BATCH
          ? 'A cuba pede resina raspada das árvores (E mirando o tronco, com ferramenta de corte)'
          : 'A fornalha pede lenha seca para aquecer a cuba',
      'destilador',
    );
  }

  /** Tempo passa nos destiladores: borbulha e fornada pronta. */
  private updateDistillers(dt: number): void {
    this.distillerBubbleT -= dt;
    for (const pl of this.placed) {
      if (pl.kind !== 'destilador' || !pl.distiller) continue;
      if (pl.distiller.distilling === null) continue;
      const result = advanceDistiller(pl.distiller, dt);
      if (result.bubbling && this.distillerBubbleT <= 0) {
        // Borbulhar nasce da fornada em curso, com resfriamento.
        sounds.distiller('borbulhando', pl);
        this.distillerBubbleT = 2.6;
      }
      if (result.finished) {
        sounds.distiller('pronto', pl);
        this.showTextPopup('Combustível destilado pronto no destilador!', 'combustivel');
        this.rebuildPlaced();
        this.refreshPrompt();
        this.save();
      }
    }
  }

  /** Nível legível dos dois combustíveis do barco a motor. */
  private motorTankLabel(pl: PlacedStructure): string {
    const refined = normalizeRefined(pl.boat?.refined);
    const wood = pl.boat?.fuel ?? 0;
    return `tanque refinado ${tankPercent(refined)}%`
      + ` (${Math.floor(refined)}/${BOAT_TANK_CAPACITY})`
      + ` · lenha da caldeira ${formatBurnTime(wood)}`;
  }

  /** Despeja um recipiente cheio no tanque refinado (no leme). */
  private pourRefinedIntoTank(): void {
    const pl = this.boatAboard;
    if (!pl?.boat || pl.kind !== 'barco_motor') return;
    if (this.inventory.combustivel <= 0) return;
    const result = pourContainerIntoTank(pl.boat.refined ?? 0);
    if (!result.emptied) {
      this.showTextPopup(
        'O tanque está quase cheio — o recipiente despeja inteiro, sem desperdiçar',
        'combustivel',
      );
      return;
    }
    pl.boat.refined = result.refined;
    if (!CREATIVE_MODE) {
      this.inventory.combustivel--;
      this.inventory.recipiente++;
    }
    sounds.tankPour(pl);
    this.showTextPopup(
      `Tanque abastecido — ${this.motorTankLabel(pl)}`,
      'combustivel',
    );
    this.refreshCounts();
    this.refreshPanel();
    this.refreshMotorControls();
    this.refreshPrompt();
    this.save();
  }

  /**
   * Navios da vila como embarcações de verdade (v3): nascem nas
   * vagas do porto se ainda não existem nesta ilha, não estão
   * fora (pilotados para a outra ilha) nem foram destruídos.
   * Save antigo (navio estático da v1/v2) migra assim, com o
   * tanque vindo do layer7; navio queimado no save antigo
   * (vila:navio:i consumido) não renasce.
   */
  private ensureVillageShips(): void {
    if (this.islandId !== 'vila') return;
    // Migração v26: save com o importado no índice 2 — os
    // navios anteriores 0/1 saem e o importado vira o 0 (o
    // duplicado nasce na vaga 1 abaixo, se não estiver fora/
    // destruído). Fogo gravado do casco 2 acompanha o 0.
    if (this.placed.some((pl) => pl.kind === 'navio' && pl.shipIndex === 2)) {
      this.placed = this.placed.filter((pl) => !(
        pl.kind === 'navio' && (pl.shipIndex === 0 || pl.shipIndex === 1)
      ));
      for (const pl of this.placed) {
        if (pl.kind === 'navio' && pl.shipIndex === 2) pl.shipIndex = 0;
      }
      if (this.savedFire['vila:navio:2'] && !this.savedFire['vila:navio:0']) {
        this.savedFire['vila:navio:0'] = this.savedFire['vila:navio:2'];
      }
      delete this.savedFire['vila:navio:2'];
    }
    // Identidade: navio sem índice ganha a vaga livre mais
    // perto; duplicado do mesmo índice sai (um casco por navio).
    const seen = new Set<number>();
    this.placed = this.placed.filter((pl) => {
      if (pl.kind !== 'navio') return true;
      if (pl.shipIndex === undefined || pl.shipIndex < 0 || pl.shipIndex >= VILLAGE_SHIPS.length) {
        const free = VILLAGE_SHIPS.map((_, i) => i).find((i) => !seen.has(i)
          && !this.placed.some((other) => other !== pl
            && other.kind === 'navio' && other.shipIndex === i));
        if (free === undefined) return false;
        pl.shipIndex = free;
      }
      if (seen.has(pl.shipIndex)) return false;
      seen.add(pl.shipIndex);
      return true;
    });
    // Delta do Thiago (v30): casco ainda atracado na vaga
    // antiga muda para a vaga nova dele; casco que o jogador
    // já navegou fica onde está (nada de teleporte).
    for (const pl of this.placed) {
      if (pl.kind !== 'navio' || pl.shipIndex === undefined) continue;
      const old = VILLAGE_SHIP_OLD_BERTHS[pl.shipIndex];
      const berth = VILLAGE_SHIPS[pl.shipIndex];
      if (old && berth
        && Math.hypot(pl.x - old.x, pl.z - old.z) < 0.6
        && Math.abs(pl.rot) < 0.05) {
        pl.x = berth.x;
        pl.z = berth.z;
      }
    }
    VILLAGE_SHIPS.forEach((berth, index) => {
      const tank = this.shipTanks.ships[index];
      if (!tank) return;
      if (this.savedFire[`vila:navio:${index}`]?.consumed) {
        tank.destroyed = true;
        tank.away = true;
        tank.level = 0;
      }
      const exists = this.placed.some(
        (pl) => pl.kind === 'navio' && pl.shipIndex === index,
      );
      if (exists || tank.away || tank.destroyed) return;
      this.placed.push({
        kind: 'navio',
        shipIndex: index,
        x: berth.x, y: -0.04, z: berth.z, rot: 0,
        integrity: 3,
        boat: {
          speed: 0, grounded: false, cargoLogId: null,
          throttle: 0, rudder: 0, sinking: initialBoatSinking(),
          sail: initialShipSail(),
        },
      });
    });
  }

  /** Navio colocado pelo índice, onde ele estiver. */
  private shipPlaced(index: number): PlacedStructure | null {
    return this.placed.find(
      (pl) => pl.kind === 'navio' && pl.shipIndex === index,
    ) ?? null;
  }

  /** Posição mundial da válvula do tanque, acompanhando o casco. */
  private shipTankWorld(index: number): { x: number; y: number; z: number } | null {
    const pl = this.shipPlaced(index);
    if (!pl || (pl.burnedParts ?? []).includes('tanque')) return null;
    return boatLocalPointToWorld(pl, shipTankSide(index) * SHIP_DECK_ITEMS.tank.x, BOAT_DECK_SPECS.navio.deckY + 0.92, SHIP_DECK_ITEMS.tank.z);
  }

  /** Nível legível do tanque do navio (prompt/controles). */
  private shipTankLabel(pl: PlacedStructure): string {
    advanceShipTanks(this.shipTanks, Date.now());
    const tank = pl.shipIndex !== undefined
      ? this.shipTanks.ships[pl.shipIndex] : undefined;
    const level = Math.floor(tank?.level ?? 0);
    return `tanque do navio ${level}/${SHIP_TANK_CAPACITY}`;
  }

  /** Navio consumido/desmontado não renasce na vaga. */
  private markShipDestroyed(pl: PlacedStructure): void {
    if (pl.kind !== 'navio'
      || pl.shipIndex === undefined || pl.shipIndex < 0 || pl.shipIndex >= VILLAGE_SHIPS.length) return;
    const tank = this.shipTanks.ships[pl.shipIndex];
    if (tank) {
      tank.destroyed = true;
      tank.away = true;
      tank.level = 0;
    }
  }

  /** Medidores dos navios e luzes do alarme conforme o estado. */
  private refreshShipVisuals(): void {
    advanceShipTanks(this.shipTanks, Date.now());
    const active = shipAlarmActive(this.shipTanks, Date.now());
    const blink = active && Math.floor(Date.now() / 420) % 2 === 0;
    for (const pl of this.placed) {
      if (pl.kind !== 'navio' || pl.shipIndex === undefined) continue;
      const tank = this.shipTanks.ships[pl.shipIndex];
      const fill = this.shipGaugeFills.get(pl);
      if (fill && tank) {
        const t = Math.min(1, Math.max(0, tank.level / SHIP_TANK_CAPACITY));
        fill.scale.y = Math.max(0.001, t);
        // Base do medidor fixa no tanque: nível sobe de baixo.
        fill.position.y = 1.42 + (1.42 * t) / 2;
        fill.visible = t > 0.005
          && !(pl.burnedParts ?? []).includes('tanque');
      }
      const alarm = this.shipAlarmVisuals.get(pl);
      if (alarm) {
        const material = alarm.lamp.material as THREE.MeshStandardMaterial;
        material.emissiveIntensity = blink ? 2.6 : 0;
        alarm.light.visible = blink;
        alarm.light.intensity = blink ? 22 : 0;
      }
    }
  }

  private shipPrompt(index: number): { label: string; button: string } {
    advanceShipTanks(this.shipTanks, Date.now());
    const ship = this.shipTanks.ships[index];
    const level = ship ? Math.floor(ship.level) : 0;
    if (this.inventory.recipiente <= 0) {
      return {
        label: `Tanque do navio (${level}/${SHIP_TANK_CAPACITY}) — sem recipiente vazio para encher`,
        button: 'NAVIO',
      };
    }
    if (level < CONTAINER_FUEL_UNITS) {
      return {
        label: `Tanque do navio quase vazio (${level}/${SHIP_TANK_CAPACITY}) — repondo devagar`,
        button: 'NAVIO',
      };
    }
    return {
      label: `Tanque do navio (${level}/${SHIP_TANK_CAPACITY}) — F enche o recipiente, o sino do porto vai tocar`,
      button: 'ENCHER',
    };
  }

  /** Rouba combustível do navio: sino, luzes e tanque que baixa. */
  private interactShip(index: number): void {
    const pos = this.shipTankWorld(index);
    if (!pos) return;
    if (this.inventory.recipiente <= 0) {
      this.showTextPopup(
        'O tanque do navio está cheio de combustível pronto — falta um recipiente vazio para encher',
        'recipiente',
      );
      return;
    }
    const result = stealShipFuel(
      this.shipTanks, index, Date.now(), CREATIVE_MODE,
    );
    if (!result.ok) {
      this.showTextPopup(
        'O tanque do navio está quase vazio — a reposição é lenta depois que mexem nele',
        'combustivel',
      );
      this.refreshShipVisuals();
      this.refreshPrompt();
      return;
    }
    if (!CREATIVE_MODE) this.inventory.recipiente--;
    sounds.shipSteal(pos);
    this.gainItem('combustivel', 1);
    if (result.alarm) {
      sounds.portAlarm({ x: VILLAGE_PORT.x, y: 3, z: VILLAGE_PORT.z });
      this.portAlarmSoundT = 3.2;
      this.showTextPopup(
        'Recipiente cheio — e o sino do porto disparou! As luzes do navio acenderam; o tanque vai demorar a repor',
        'combustivel',
      );
    } else {
      this.showTextPopup('Recipiente cheio de combustível do navio', 'combustivel');
    }
    this.refreshCounts();
    this.refreshShipVisuals();
    this.refreshPrompt();
    this.save();
  }

  /** Alarme do porto em curso: sino repetindo e luzes piscando. */
  private updatePortAlarm(dt: number): void {
    const now = Date.now();
    const active = shipAlarmActive(this.shipTanks, now);
    this.refreshShipVisuals();
    if (!active || this.islandId !== 'vila') return;
    this.portAlarmSoundT -= dt;
    if (this.portAlarmSoundT <= 0) {
      sounds.portAlarm({ x: VILLAGE_PORT.x, y: 3, z: VILLAGE_PORT.z });
      this.portAlarmSoundT = 3.2;
    }
  }

  /**
   * Raspar resina do tronco com ferramenta de corte (E mirando
   * a árvore; clique continua cortando galho/tronco). Poucas
   * porções por árvore e reposição lenta só longe — fonte ≠
   * rendimento, como o galho fresco.
   */
  private harvestResinFromTree(index: number): void {
    const tool = this.equipped();
    if (!tool || !CUT_KINDS.includes(tool.kind)) return;
    const spot = this.vegetation.treeSpots[index];
    if (!spot) return;
    const state = this.treeState.get(index)
      ?? { hits: 0, felledUntil: 0, green: 0, greenUntil: 0, resinTaken: 0, resinUntil: 0 };
    if (state.felledUntil > Date.now()) return;
    const dist = Math.hypot(
      this.lastPlayerPos.x - spot.x, this.lastPlayerPos.z - spot.z,
    );
    const resin = { taken: state.resinTaken, until: state.resinUntil };
    if (resinAvailable(resin, Date.now(), dist) <= 0) {
      this.showTextPopup(
        'A resina desta árvore acabou — ela repõe devagar, com você longe',
        'resina',
      );
      this.treeState.set(index, state);
      return;
    }
    if (!CREATIVE_MODE) {
      harvestResin(resin, Date.now(), dist);
      state.resinTaken = resin.taken;
      state.resinUntil = resin.until;
    }
    this.treeState.set(index, state);
    sounds.resin(spot);
    this.gainItem('resina', 1);
    this.wearTool(tool, 0.012);
    this.refreshPrompt();
    this.save();
  }

  /** Abastece a caldeira do barco a motor com lenha da mochila. */
  private refuelMotor(id: ItemId): void {
    const pl = this.boatAboard;
    if (!pl?.boat || pl.kind !== 'barco_motor') return;
    const seconds = MOTOR_FUEL_SECONDS[id];
    if (!seconds || this.inventory[id] <= 0) return;
    this.inventory[id]--;
    pl.boat.fuel = (pl.boat.fuel ?? 0) + seconds;
    sounds.fuel(pl);
    this.showTextPopup(
      `Caldeira abastecida — motor para ${formatBurnTime(pl.boat.fuel)}`,
      'barco_motor',
    );
    this.refreshCounts();
    this.refreshPanel();
    this.save();
  }

  private placeBoat(kind: 'barco' | 'jangada' | 'barco_motor' = 'barco'): void {
    if (this.inventory[kind] <= 0) return;
    const dir = tmpVec.set(this.lastCamDir.x, 0, this.lastCamDir.z);
    if (dir.lengthSq() < 0.001) dir.set(0, 0, -1);
    dir.normalize();
    let spot: { x: number; z: number } | null = null;
    let waterSpot = false;
    for (const dist of [4.2, 5.5, 3.2, 7, 9]) {
      for (const side of [0, -2.8, 2.8, -5.2, 5.2]) {
        const x = this.lastPlayerPos.x + dir.x * dist - dir.z * side;
        const z = this.lastPlayerPos.z + dir.z * dist + dir.x * side;
        if (this.groundHeightAt(x, z) >= -0.4) continue;
        waterSpot = true;
        const candidate: BoatCollisionBody = {
          kind, x, z, rot: Math.atan2(dir.x, dir.z) + 0.55, speed: 0,
        };
        const overlaps = this.placed.some((pl) =>
          isBoatKind(pl.kind) && !!pl.boat && boatOverlapDepth(candidate, {
            kind: pl.kind, x: pl.x, z: pl.z, rot: pl.rot,
            speed: pl.boat.speed, grounded: pl.boat.grounded,
          }) > 0);
        if (!overlaps) {
          spot = { x, z };
          break;
        }
      }
      if (spot) break;
    }
    if (!spot) {
      this.showTextPopup(
        waterSpot
          ? 'Outra embarcação está ocupando esse espaço'
          : 'Mire em água funda para colocar na água',
        kind,
      );
      return;
    }
    this.inventory[kind]--;
    this.placed.push({
      kind, x: spot.x, y: -0.12, z: spot.z,
      rot: Math.atan2(dir.x, dir.z) + 0.55,
      boat: {
        speed: 0, grounded: false, cargoLogId: null,
        fuel: kind === 'barco_motor' ? MOTOR_INITIAL_FUEL : undefined,
        throttle: kind === 'barco_motor' ? 0 : undefined,
        rudder: kind === 'barco_motor' ? 0 : undefined,
      },
    });
    sounds.boat('casco', spot, 1);
    this.rebuildPlaced();
    this.togglePanel(false);
    this.showTextPopup('Na água — mire e embarque', kind);
    this.refreshCounts();
    this.refreshPanel();
    this.save();
  }


  // --- Controles do barco a motor na tela (Camada 6 · v8) -------
  private hideMotorControls(): void {
    const el = document.getElementById('motor-controls');
    if (el) el.hidden = true;
    if (this.motorUiKey !== 'oculto') {
      this.motorUiKey = 'oculto';
      this.onMotorControls?.(false);
    }
  }

  private refreshMotorControls(force = false): void {
    const el = document.getElementById('motor-controls');
    const pl = this.boatAboard;
    if (!el || !this.active || !pl || !isMotorKind(pl.kind) || !pl.boat
      || this.modalOpen) {
      if (el && this.active) this.hideMotorControls();
      return;
    }
    el.hidden = false;
    const throttle = normalizeMotorThrottle(pl.boat.throttle);
    const rudder = normalizeMotorRudder(pl.boat.rudder);
    const key = [
      pl.kind, throttle, rudder.toFixed(2), this.motorBraking ? 1 : 0,
      Math.round(pl.boat.speed * 2),
      Math.round((pl.boat.fuel ?? 0) / 5),
      Math.round(normalizeRefined(pl.boat.refined)),
      pl.kind === 'navio' && pl.shipIndex !== undefined
        ? Math.round(this.shipTanks.ships[pl.shipIndex]?.level ?? 0) : 0,
      pl.kind === 'navio'
        ? `${pl.boat.sail?.open ? 1 : 0}:${Math.round((pl.boat.sail?.amount ?? 0) * 4)}` : '',
    ].join('|');
    if (!force && key === this.motorUiKey) return;
    const wasHidden = this.motorUiKey === 'oculto' || this.motorUiKey === '';
    this.motorUiKey = key;
    el.querySelectorAll<HTMLElement>('.motor-level').forEach((button) => {
      const active = Number(button.dataset.level) === throttle;
      button.classList.toggle('active', active);
      button.setAttribute('aria-pressed', String(active));
    });
    const readout = document.getElementById('motor-readout');
    if (readout) {
      const speed = Math.abs(pl.boat.speed).toFixed(1).replace('.', ',');
      const power = pl.kind === 'navio' ? 1 : motorPower({
        woodSeconds: pl.boat.fuel ?? 0,
        refined: normalizeRefined(pl.boat.refined),
      }, CREATIVE_MODE);
      const target = motorTargetSpeed(
        throttle, pl.kind as BoatKind,
      ) * power;
      readout.innerHTML = '';
      const main = document.createElement('span');
      main.textContent = this.motorBraking
        ? `FREIO · ${speed} m/s`
        : `Alavanca ${MOTOR_THROTTLE_LABELS[throttle]} · ${speed} m/s`;
      const small = document.createElement('small');
      small.textContent = CREATIVE_MODE
        ? `Acelera sozinho até ${Math.abs(target).toFixed(1).replace('.', ',')} m/s · criativo sem consumo`
        : `Acelera sozinho até ${Math.abs(target).toFixed(1).replace('.', ',')} m/s · ${pl.kind === 'navio' ? `${this.shipTankLabel(pl)} · vela ${pl.boat.sail?.open ? 'desenrolada (T enrola)' : 'enrolada (T desenrola)'}` : this.motorTankLabel(pl)}`;
      readout.append(main, small);
    }
    const rotor = document.getElementById('motor-wheel-rotor');
    if (rotor) rotor.style.transform = `rotate(${rudder * 135}deg)`;
    const wheel = document.getElementById('motor-wheel');
    wheel?.setAttribute('aria-valuenow', String(Math.round(rudder * 100)));
    const rudderReadout = document.getElementById('motor-rudder-readout');
    if (rudderReadout) {
      rudderReadout.textContent = Math.abs(rudder) < 0.04
        ? 'Leme no centro'
        : rudder > 0
          ? `Leme a estibordo ${Math.round(rudder * 100)}%`
          : `Leme a bombordo ${Math.round(-rudder * 100)}%`;
    }
    document.getElementById('motor-brake')
      ?.classList.toggle('active', this.motorBraking);
    if (wasHidden) this.onMotorControls?.(true);
  }

  private setMotorThrottle(level: MotorThrottleLevel): void {
    const pl = this.boatAboard;
    if (!this.active || !pl || !isMotorKind(pl.kind) || !pl.boat) return;
    if (normalizeMotorThrottle(pl.boat.throttle) === level) return;
    pl.boat.throttle = level;
    if (pl.kind === 'navio') sounds.shipHelm(pl, (level + 1) / 5);
    else sounds.motorControl('alavanca', pl, (level + 1) / 5);
    this.refreshMotorControls(true);
    this.refreshPrompt();
    this.save();
  }

  private lastRudderSound = 0;
  private setMotorRudder(value: number): void {
    const pl = this.boatAboard;
    if (!this.active || !pl || !isMotorKind(pl.kind) || !pl.boat) return;
    const rudder = normalizeMotorRudder(value);
    if (Math.abs(rudder - normalizeMotorRudder(pl.boat.rudder)) < 0.005) {
      return;
    }
    pl.boat.rudder = rudder;
    if (Math.abs(rudder - this.lastRudderSound) > 0.22) {
      this.lastRudderSound = rudder;
      if (pl.kind === 'navio') sounds.shipHelm(pl, Math.abs(rudder));
      else sounds.motorControl('timao', pl, Math.abs(rudder));
    }
    this.refreshMotorControls(true);
  }

  private setMotorBraking(braking: boolean): void {
    const pl = this.boatAboard;
    if (!this.active || !pl || !isMotorKind(pl.kind) || !pl.boat) return;
    if (this.motorBraking === braking) return;
    this.motorBraking = braking;
    if (braking) {
      if (pl.kind === 'navio') {
        sounds.shipHelm(pl, Math.min(1, Math.abs(pl.boat.speed) / 6 + 0.25));
      } else {
        sounds.motorControl(
          'freio', pl, Math.min(1, Math.abs(pl.boat.speed) / 6 + 0.25),
        );
      }
    }
    this.refreshMotorControls(true);
  }

  private bindMotorControls(signal: AbortSignal): void {
    const root = document.getElementById('motor-controls');
    if (!root) return;
    root.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      e.stopPropagation();
    }, { signal });
    root.addEventListener('keydown', (e) => {
      // Foco num controle não pula nem usa ferramenta com Espaço.
      if (e.code === 'Space' || e.code === 'Enter') e.stopPropagation();
    }, { signal });

    root.querySelectorAll<HTMLElement>('.motor-level').forEach((button) => {
      button.addEventListener('click', (e) => {
        e.preventDefault();
        e.stopPropagation();
        this.setMotorThrottle(
          normalizeMotorThrottle(Number(button.dataset.level)),
        );
      }, { signal });
    });
    const track = document.getElementById('motor-throttle-track');
    const throttleFromPointer = (clientY: number): void => {
      if (!track) return;
      const rect = track.getBoundingClientRect();
      const ratio = Math.max(0, Math.min(1,
        (clientY - rect.top) / Math.max(1, rect.height)));
      const levels: MotorThrottleLevel[] = [4, 3, 2, 1, 0, -1];
      this.setMotorThrottle(levels[Math.round(ratio * (levels.length - 1))]);
    };
    let throttleDragging = false;
    track?.addEventListener('pointerdown', (e) => {
      throttleDragging = true;
      track.setPointerCapture(e.pointerId);
      throttleFromPointer(e.clientY);
    }, { signal });
    track?.addEventListener('pointermove', (e) => {
      if (throttleDragging) throttleFromPointer(e.clientY);
    }, { signal });
    const endThrottle = (): void => { throttleDragging = false; };
    track?.addEventListener('pointerup', endThrottle, { signal });
    track?.addEventListener('pointercancel', endThrottle, { signal });

    const wheel = document.getElementById('motor-wheel');
    let wheelDragging = false;
    let lastWheelAngle = 0;
    const wheelAngle = (e: PointerEvent): number => {
      const rect = wheel!.getBoundingClientRect();
      return Math.atan2(
        e.clientY - (rect.top + rect.height / 2),
        e.clientX - (rect.left + rect.width / 2),
      );
    };
    wheel?.addEventListener('pointerdown', (e) => {
      wheelDragging = true;
      wheel.setPointerCapture(e.pointerId);
      lastWheelAngle = wheelAngle(e);
    }, { signal });
    wheel?.addEventListener('pointermove', (e) => {
      if (!wheelDragging) return;
      const angle = wheelAngle(e);
      let delta = angle - lastWheelAngle;
      if (delta > Math.PI) delta -= Math.PI * 2;
      if (delta < -Math.PI) delta += Math.PI * 2;
      lastWheelAngle = angle;
      const current = normalizeMotorRudder(this.boatAboard?.boat?.rudder);
      this.setMotorRudder(current + delta / 2.1);
    }, { signal });
    const endWheel = (): void => { wheelDragging = false; };
    wheel?.addEventListener('pointerup', endWheel, { signal });
    wheel?.addEventListener('pointercancel', endWheel, { signal });
    wheel?.addEventListener('dblclick', (e) => {
      e.preventDefault();
      this.setMotorRudder(0);
    }, { signal });

    const brake = document.getElementById('motor-brake');
    brake?.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      brake.setPointerCapture(e.pointerId);
      this.setMotorBraking(true);
    }, { signal });
    const endBrake = (): void => this.setMotorBraking(false);
    brake?.addEventListener('pointerup', endBrake, { signal });
    brake?.addEventListener('pointercancel', endBrake, { signal });
    brake?.addEventListener('lostpointercapture', endBrake, { signal });
    brake?.addEventListener('keydown', (e) => {
      if (e.code === 'Space' || e.code === 'Enter') {
        e.preventDefault();
        this.setMotorBraking(true);
      }
    }, { signal });
    brake?.addEventListener('keyup', (e) => {
      if (e.code === 'Space' || e.code === 'Enter') {
        e.preventDefault();
        this.setMotorBraking(false);
      }
    }, { signal });
    window.addEventListener('blur', endBrake, { signal });
  }

  /**
   * Visual do alagamento (v12): água dentro do casco subindo
   * com o flood, rombo escuro com espuma no lado/ponta do
   * vazamento e manchas de queimadura nas partes marcadas.
   * Criado uma vez por rebuild; sync só move/escala.
   */
  private buildBoatSinkingVisual(
    pl: PlacedStructure,
    group: THREE.Group,
  ): void {
    if (!isBoatKind(pl.kind)) return;
    const spec = BOAT_DECK_SPECS[pl.kind];
    const water = new THREE.Mesh(
      new THREE.BoxGeometry(
        spec.halfWidth * 1.72, 0.07, spec.halfLength * 1.82,
      ),
      new THREE.MeshStandardMaterial({
        color: 0x1d5f7a, transparent: true, opacity: 0.62,
        roughness: 0.25, metalness: 0.05,
      }),
    );
    water.name = 'agua-embarcacao';
    group.add(water);
    const hole = new THREE.Mesh(
      new THREE.CircleGeometry(0.24, 10),
      new THREE.MeshBasicMaterial({ color: 0x0d0906, side: THREE.DoubleSide }),
    );
    hole.name = 'rombo-embarcacao';
    group.add(hole);
    const foam = new THREE.Mesh(
      new THREE.TorusGeometry(0.3, 0.055, 6, 14),
      new THREE.MeshBasicMaterial({
        color: 0xeaf6ff, transparent: true, opacity: 0.75,
      }),
    );
    foam.name = 'espuma-vazamento';
    group.add(foam);
    // Manchas de queimadura: discos escuros achatados sobre
    // casco/convés/cabine/vela conforme a marca de cada parte.
    const sinking = pl.boat?.sinking;
    const patchAt: Array<[BoatBurnPart, number, number, number, number]> = [
      ['casco', 0.82, 0.34, -0.8, 0.85],
      ['casco', -0.82, 0.34, 0.9, 0.7],
      ['plataforma', 0.7, 0.4, -0.6, 0.9],
      ['conves', 0.25, 0.56, -0.4, 0.65],
      ['cabine', 0.58, 0.85, 1.45, 0.6],
      ['vela', 0.3, 2.1, 0.72, 0.75],
      ['mastro', 0.08, 1.6, 0.7, 0.4],
    ];
    for (const [part, x, y, z, radius] of patchAt) {
      const mark = (pl.burnedParts ?? []).includes(part)
        ? 1 : (sinking?.burnMarks[part] ?? 0);
      if (mark <= 0.04) continue;
      const patch = new THREE.Mesh(
        new THREE.CircleGeometry(radius * (0.45 + mark * 0.65), 9),
        new THREE.MeshBasicMaterial({
          color: 0x120d09, transparent: true,
          opacity: 0.35 + mark * 0.55, side: THREE.DoubleSide,
          depthWrite: false,
        }),
      );
      patch.name = `marca-queimadura-${part}`;
      patch.position.set(
        x * (spec.halfWidth / 0.9), y, z * (spec.halfLength / 2.4),
      );
      patch.rotation.set(-Math.PI / 2.6, 0, x > 0 ? 0.5 : -0.5);
      group.add(patch);
    }
  }

  private syncBoatSinkingVisual(
    pl: PlacedStructure,
    group: THREE.Group,
  ): void {
    if (!isBoatKind(pl.kind) || !pl.boat) return;
    const sinking = pl.boat.sinking;
    const spec = BOAT_DECK_SPECS[pl.kind];
    const water = group.getObjectByName('agua-embarcacao');
    if (water) {
      const flood = sinking?.flood ?? 0;
      water.visible = flood > 0.015;
      // Superfície da água interna procura o nível: contrapõe
      // a inclinação do casco e sobe com o alagamento.
      water.position.set(
        (sinking?.leakSide ?? 1) * flood * spec.halfWidth * 0.22,
        0.16 + flood * 0.42,
        (sinking?.leakAlong ?? 0) * flood * spec.halfLength * 0.16,
      );
      water.rotation.set(
        -(sinking?.pitch ?? 0) * 0.82, 0, -(sinking?.listRoll ?? 0) * 0.82,
      );
      const scale = 0.55 + flood * 0.45;
      water.scale.set(scale, 1, scale);
    }
    if (sinking?.wrecked && sinking.salvageTotal > 0) {
      const left = Object.values(sinking.salvage)
        .reduce((sum, qty) => sum + qty, 0);
      const fraction = Math.max(0, Math.min(1, left / sinking.salvageTotal));
      group.scale.set(
        0.62 + fraction * 0.38, 0.5 + fraction * 0.5, 0.62 + fraction * 0.38,
      );
    } else {
      group.scale.set(1, 1, 1);
    }
    const hole = group.getObjectByName('rombo-embarcacao');
    const foam = group.getObjectByName('espuma-vazamento');
    const leaking = !!sinking?.leakPart && !sinking.wrecked;
    const leakX = (sinking?.leakSide ?? 1) * (spec.halfWidth + 0.16);
    const leakZ = (sinking?.leakAlong ?? 0) * spec.halfLength * 0.84;
    if (hole) {
      hole.visible = !!sinking?.leakPart;
      hole.position.set(leakX, 0.2, leakZ);
      hole.rotation.set(0, sinking?.leakSide === 1 ? Math.PI / 2 : -Math.PI / 2, 0);
    }
    if (foam) {
      foam.visible = leaking;
      const pulse = 1 + Math.sin(performance.now() * 0.006) * 0.16;
      foam.position.set(leakX * 1.04, 0.14, leakZ);
      foam.rotation.set(Math.PI / 2, 0, 0);
      foam.scale.setScalar(pulse * (0.7 + (sinking?.flood ?? 0) * 0.6));
    }
  }


  /** Corrente da proa até a âncora no fundo (v7), com folga. */
  private syncAnchorVisual(pl: PlacedStructure): void {
    if (!isBoatKind(pl.kind) || !pl.boat) return;
    let group = this.anchorVisuals.get(pl);
    if (!pl.boat.anchor?.down) {
      if (group) group.visible = false;
      return;
    }
    if (!group) {
      group = new THREE.Group();
      group.name = 'ancora-corrente';
      const chainGeo = new THREE.BufferGeometry();
      chainGeo.setAttribute(
        'position',
        new THREE.BufferAttribute(new Float32Array(14 * 3), 3),
      );
      const chain = new THREE.Line(
        chainGeo,
        new THREE.LineBasicMaterial({ color: 0x2e2a26 }),
      );
      chain.name = 'corrente';
      chain.frustumCulled = false;
      group.add(chain);
      const iron = new THREE.MeshStandardMaterial({
        color: 0x33302c, flatShading: true, roughness: 0.7,
      });
      const shank = new THREE.Mesh(
        new THREE.CylinderGeometry(0.05, 0.05, 0.9, 6), iron,
      );
      shank.name = 'ancora-haste';
      const arms = new THREE.Mesh(
        new THREE.TorusGeometry(0.34, 0.05, 6, 10, Math.PI), iron,
      );
      arms.name = 'ancora-bracos';
      arms.rotation.z = Math.PI;
      group.add(shank, arms);
      this.anchorVisuals.set(pl, group);
      this.placedGroup.add(group);
    }
    group.visible = true;
    const spec = BOAT_DECK_SPECS[pl.kind];
    const bow = boatLocalPointToWorld(
      pl, 0, spec.deckY + 0.18, spec.halfLength * 0.82,
    );
    const anchor = pl.boat.anchor;
    const bedY = this.groundHeightAt(anchor.x, anchor.z) + 0.12;
    const chain = group.getObjectByName('corrente') as THREE.Line;
    const attr = chain.geometry.getAttribute(
      'position',
    ) as THREE.BufferAttribute;
    for (let i = 0; i < 14; i++) {
      const t = i / 13;
      const sag = Math.sin(t * Math.PI) * 0.35;
      attr.setXYZ(
        i,
        bow.x + (anchor.x - bow.x) * t,
        bow.y + (bedY - bow.y) * t - sag * Math.min(1, (bow.y - bedY) / 4),
        bow.z + (anchor.z - bow.z) * t,
      );
    }
    attr.needsUpdate = true;
    const shank = group.getObjectByName('ancora-haste');
    if (shank) shank.position.set(anchor.x, bedY + 0.3, anchor.z);
    const arms = group.getObjectByName('ancora-bracos');
    if (arms) arms.position.set(anchor.x, bedY + 0.12, anchor.z);
  }

  /**
   * Pano do navio (v8): amount manda quanto desceu da verga e
   * quanto sobrou no rolo; o vento do clima manda na barriga —
   * cheio empurrando, murcho batendo contra o vento. Só mexe
   * nos vértices do pano (13×9), sem reconstruir o navio.
   */
  private syncShipSailVisual(pl: PlacedStructure): void {
    if (pl.kind !== 'navio' || !pl.boat) return;
    const burned = pl.burnedParts ?? [];
    const usable = !burned.includes('vela') && !burned.includes('mastro');
    const sail = normalizeShipSail(pl.boat.sail);
    const amount = usable ? sail.amount : 0;
    const imported = this.importedShipVisuals.get(pl);
    if (imported) {
      updateImportedShip(
        imported, amount, this.weatherWind, performance.now() * 0.001,
        // Pano translúcido só na primeira pessoa do leme (v15);
        // na câmera do veículo (v25) a vela aparece inteira.
        this.boatAboard === pl && !this.vehicleCameraActive,
      );
    }
    const visual = this.shipSailVisuals.get(pl);
    if (!visual) return;
    visual.cloth.visible = usable && amount > 0.015;
    visual.furled.visible = usable;
    const rollScale = 1 - amount * 0.72;
    visual.furled.scale.set(rollScale, 1, rollScale);
    if (!visual.cloth.visible) return;
    visual.cloth.scale.set(1, Math.max(0.02, amount), 1);
    const clothState = shipSailCloth(
      pl.rot, sail, this.weatherWind, this.weatherWindAngle,
      pl.boat.speed, performance.now() * 0.001,
      (pl.x * 0.37 + pl.z * 0.53) % 6.28,
    );
    const time = performance.now() * 0.001;
    const attr = visual.cloth.geometry.getAttribute(
      'position',
    ) as THREE.BufferAttribute;
    for (let i = 0; i < attr.count; i++) {
      const bx = visual.base[i * 3];
      const by = visual.base[i * 3 + 1];
      const u = bx / 4 + 0.5;
      const v = -by / 3.15;
      // Barriga com draft deslocado: curva assimétrica que
      // enche com o vento aparente e murcha contra ele.
      const draftCurve = Math.exp(
        -Math.pow((u - clothState.draft) / 0.34, 2),
      );
      const bellyShape = draftCurve * Math.sin(v * Math.PI * 0.92);
      // Batida: ondas correndo pelo tecido, fortes na valuma
      // (borda livre) e no topo quando o pano murcha.
      const edge = Math.pow(Math.abs(u - 0.5) * 2, 2.2);
      const flap = Math.sin(
        time * (5 + clothState.flutter * 11) - u * 9 + v * 5,
      ) * clothState.flutter * (0.05 + edge * 0.17 + v * 0.05);
      const ripple = Math.sin(time * 2.2 + u * 5 - v * 3)
        * 0.025 * clothState.fill;
      attr.setXYZ(
        i,
        bx * (1 - v * 0.1)
          + clothState.twist * v * v * 0.55
          + flap * clothState.apparentLateral,
        by - (1 - clothState.fill) * v * v * 0.14,
        bellyShape * clothState.belly + flap + ripple,
      );
    }
    attr.needsUpdate = true;
    visual.cloth.geometry.computeVertexNormals();
  }

  /**
   * Direção vigente do comando (v26): timão virtual do motor/
   * navio ou cana suavizada do barco/jangada — uma só verdade
   * para o visual físico, as mãos do avatar e a bancada.
   */
  private boatSteering(pl: PlacedStructure): number {
    if (!pl.boat) return 0;
    return isMotorKind(pl.kind)
      ? normalizeMotorRudder(pl.boat.rudder)
      : normalizeMotorRudder(pl.boat.steering);
  }

  /** Pegadas do comando no mundo, com pitch/roll do casco. */
  private helmGripWorld(pl: PlacedStructure): {
    left: { x: number; y: number; z: number };
    right: { x: number; y: number; z: number };
    steering: number;
  } | null {
    if (!isBoatKind(pl.kind) || !pl.boat) return null;
    const steering = this.boatSteering(pl);
    const grips = helmGripPoints(pl.kind, steering);
    return {
      left: boatLocalPointToWorld(pl, grips.left.x, grips.left.y, grips.left.z),
      right: boatLocalPointToWorld(pl, grips.right.x, grips.right.y, grips.right.z),
      steering,
    };
  }

  /** Roda/cana física gira com a direção real (v26). */
  private syncHelmVisual(pl: PlacedStructure): void {
    const visual = this.helmVisuals.get(pl);
    if (!visual || !isBoatKind(pl.kind)) return;
    const grips = helmGripPoints(pl.kind, this.boatSteering(pl));
    if (isMotorKind(pl.kind)) visual.rotation.z = grips.angle;
    else visual.rotation.y = grips.angle;
  }

  private syncBoatVisual(pl: PlacedStructure): void {
    if (!isBoatKind(pl.kind) || !pl.boat) return;
    const group = this.placedGroups.get(pl);
    if (group) {
      group.position.set(pl.x, pl.y, pl.z);
      group.rotation.order = 'YXZ';
      group.rotation.y = pl.rot;
      group.rotation.x = pl.pitch ?? pl.boat.sinking?.pitch ?? 0;
      group.rotation.z = pl.roll ?? pl.boat.sinking?.listRoll ?? 0;
      this.syncBoatSinkingVisual(pl, group);
    }
    this.syncShipSailVisual(pl);
    this.syncAnchorVisual(pl);
    this.syncHelmVisual(pl);
    const cargo = pl.boat.cargoLogId
      ? this.logs.find((l) => l.id === pl.boat!.cargoLogId) : null;
    if (cargo) {
      const spec = BOAT_DECK_SPECS[pl.kind];
      const at = boatLocalPointToWorld(
        pl, spec.halfWidth * 0.55, 0.42, spec.halfLength * 0.55,
      );
      cargo.x = at.x;
      cargo.z = at.z;
      cargo.y = at.y;
      cargo.rot = pl.rot;
      this.syncLogVisual(cargo);
    }
  }

  /**
   * Colisão sólida das embarcações (v8): casco × casco empurra e
   * desliza sem sobrepor; casco × jogador fora do convés empurra
   * o corpo e freia a atravessia. Quem está no leme/convés é
   * carregado junto se o próprio casco for empurrado.
   */
  private resolveBoatCollisions(
    dt: number,
    playerPos: THREE.Vector3,
  ): void {
    this.boatCollisionSoundT -= dt;
    const boats = this.placed.filter(
      (pl): pl is PlacedStructure & { kind: BoatKind } =>
        isBoatKind(pl.kind) && !!pl.boat
        // Naufrágio fundo não é parede na superfície (v12);
        // raso continua sólido onde pousou.
        && pl.y + BOAT_DECK_SPECS[pl.kind].deckY > -1.05,
    );
    if (boats.length === 0) return;
    const playerBoat = this.boatAboard ?? this.deckBoat;
    // Âncora do convés (v5): casco empurrado na colisão leva
    // quem está sobre ele pela mesma posição local.
    const deckLocal = this.deckBoat
      ? (this.deckAnchor?.boat === this.deckBoat
        ? this.deckAnchor
        : boatWorldToLocal(this.deckBoat, playerPos.x, playerPos.z))
      : null;
    const bodies = new Map<PlacedStructure, BoatCollisionBody>();
    for (const pl of boats) {
      bodies.set(pl, {
        kind: pl.kind, x: pl.x, z: pl.z, rot: pl.rot,
        speed: pl.boat!.speed, grounded: pl.boat!.grounded,
      });
    }
    let impact = 0;
    let impactAt: { x: number; z: number } | null = null;
    for (let pass = 0; pass < 3; pass++) {
      for (let i = 0; i < boats.length; i++) {
        for (let j = i + 1; j < boats.length; j++) {
          const a = bodies.get(boats[i])!;
          const b = bodies.get(boats[j])!;
          const hit = resolveBoatCollision(a, b);
          if (hit > impact) {
            impact = hit;
            impactAt = { x: (a.x + b.x) / 2, z: (a.z + b.z) / 2 };
          }
        }
      }
    }
    const feetY = playerPos.y - CONFIG.player.eyeHeight;
    if (!playerBoat) {
      for (const pl of boats) {
        const deckTop = pl.y + BOAT_DECK_SPECS[pl.kind].deckY;
        if (feetY > deckTop + 0.28) continue;
        // Pousando sobre o convés (v4, inclusive voando no
        // criativo): dentro da pegada e na altura do convés,
        // o casco não expulsa para o lado — a adoção do
        // convés vem logo abaixo, no mesmo quadro. Nadando
        // ao lado continua barrado pela borda.
        if (isLandingOnBoatDeck(
          pl.kind, pl, playerPos.x, playerPos.z, feetY,
        )) continue;
        const body = bodies.get(pl)!;
        const hit = resolveBoatPlayerCollision(body, playerPos);
        if (hit > impact) {
          impact = hit;
          impactAt = { x: playerPos.x, z: playerPos.z };
        }
      }
    }
    for (const pl of boats) {
      const body = bodies.get(pl)!;
      pl.x = body.x;
      pl.z = body.z;
      pl.boat!.speed = body.speed;
      this.syncBoatVisual(pl);
    }
    if (this.boatAboard && isBoatKind(this.boatAboard.kind)) {
      const eye = boatHelmEye(this.boatAboard.kind, this.boatAboard);
      playerPos.set(eye.x, eye.y, eye.z);
      this.lastPlayerPos.copy(playerPos);
    } else if (this.deckBoat && deckLocal) {
      const carried = boatLocalToWorld(
        this.deckBoat, deckLocal.x, deckLocal.z,
      );
      this.deckCarry.x += carried.x - playerPos.x;
      this.deckCarry.z += carried.z - playerPos.z;
      playerPos.x = carried.x;
      playerPos.z = carried.z;
      this.lastPlayerPos.copy(playerPos);
    }
    if (impact > 0.45 && impactAt && this.boatCollisionSoundT <= 0) {
      this.boatCollisionSoundT = 0.45;
      sounds.boat('colisao', impactAt, Math.min(1, impact / 4));
    }
  }


  /**
   * Âncora (Camada 7 · v7): G no desktop, botão ÂNCORA no
   * celular, no leme ou sobre o convés. Lançada, a embarcação
   * não deriva com onda/corrente — gira em torno do ponto
   * conforme o mar; recolhida, volta a navegar livre.
   */
  private toggleAnchor(): void {
    const pl = this.boatAboard ?? this.deckBoat;
    if (!pl?.boat || !isBoatKind(pl.kind)) return;
    if (pl.boat.sinking?.wrecked) return;
    if (pl.boat.anchor?.down) {
      pl.boat.anchor = undefined;
      sounds.boat('ancora-corrente', pl, 0.8);
      sounds.boat('ancora-recolher', pl, 0.9);
      this.showTextPopup(
        'Âncora recolhida — a embarcação está livre', pl.kind,
      );
    } else {
      if (this.groundHeightAt(pl.x, pl.z) > -0.35) {
        this.showTextPopup(
          'Água rasa demais para ancorar aqui', pl.kind,
        );
        return;
      }
      const at = anchorDropPoint(pl.kind, pl);
      pl.boat.anchor = { down: true, x: at.x, z: at.z };
      sounds.boat('ancora-lancar', pl, 1);
      sounds.boat('ancora-corrente', pl, 0.9);
      this.showTextPopup(
        'Âncora lançada — o casco gira em torno dela conforme o mar',
        pl.kind,
      );
    }
    this.syncBoatVisual(pl);
    this.refreshPrompt();
    this.refreshMotorControls(true);
    this.save();
  }

  /** Botão ÂNCORA: só no leme/convés, nomeando o gesto. */
  private refreshAnchorButton(): void {
    const btn = document.getElementById('btn-anchor');
    if (!btn) return;
    const pl = this.boatAboard ?? this.deckBoat;
    const show = !!pl && this.active
      && !document.body.classList.contains('menu-open');
    btn.classList.toggle('visible', show);
    if (show) {
      const text = pl!.boat?.anchor?.down ? 'RECOLHER ÂNCORA' : 'ÂNCORA';
      if (btn.textContent !== text) btn.textContent = text;
      btn.classList.toggle('active', pl!.boat?.anchor?.down === true);
    }
  }

  /**
   * Vela do navio (Camada 7 · v8): T no desktop, botão VELA no
   * celular, no leme ou sobre o convés. Desenrolada, o vento do
   * clima empurra conforme direção/força — sem combustível — e
   * combina com o motor quando houver tanque. Vela/mastro
   * queimados não desenrolam: o pano não existe mais.
   */
  private toggleShipSail(): void {
    const pl = this.boatAboard ?? this.deckBoat;
    if (!pl?.boat || pl.kind !== 'navio') return;
    if (pl.boat.sinking?.wrecked) return;
    const burned = pl.burnedParts ?? [];
    if (burned.includes('vela') || burned.includes('mastro')) {
      this.showTextPopup(
        'A vela queimou — só o motor move este navio', pl.kind,
      );
      return;
    }
    const sail = normalizeShipSail(pl.boat.sail);
    pl.boat.sail = { ...sail, open: !sail.open };
    sounds.shipSail(pl.boat.sail.open ? 'desenrolar' : 'enrolar', pl);
    // Desenrolar é querer navegar (v26): âncora lançada recolhe
    // junto, com o som dela — nunca vela aberta e navio preso
    // em silêncio, que lia como "a vela não move".
    const anchorWasDown = pl.boat.sail.open && pl.boat.anchor?.down === true;
    if (anchorWasDown) {
      pl.boat.anchor = undefined;
      sounds.boat('ancora-corrente', pl, 0.8);
      sounds.boat('ancora-recolher', pl, 0.9);
      this.syncBoatVisual(pl);
    }
    const drive = shipSailDrive(
      pl.rot, { ...pl.boat.sail, amount: 1 },
      this.weatherWind, this.weatherWindAngle,
    );
    this.showTextPopup(
      pl.boat.sail.open
        ? drive.efficiency <= 0.03
          ? 'Vela desenrolando — mas a proa está no olho do vento; vire o timão para o pano encher'
          : anchorWasDown
            ? 'Âncora recolhida e vela desenrolando — o vento empurra sem gastar combustível'
            : 'Vela desenrolando — o vento empurra sem gastar combustível'
        : 'Enrolando a vela — o pano sai do vento',
      pl.kind,
    );
    this.refreshPrompt();
    this.refreshMotorControls(true);
    this.save();
  }

  /** Botão VELA: só no navio, no leme/convés, nomeando o gesto. */
  private refreshSailButton(): void {
    const btn = document.getElementById('btn-sail');
    if (!btn) return;
    const pl = this.boatAboard ?? this.deckBoat;
    const show = pl?.kind === 'navio' && this.active
      && !document.body.classList.contains('menu-open');
    btn.classList.toggle('visible', show);
    if (show) {
      const open = pl!.boat?.sail?.open === true;
      const text = open ? 'ENROLAR VELA' : 'DESENROLAR VELA';
      if (btn.textContent !== text) btn.textContent = text;
      btn.classList.toggle('active', open);
    }
  }

  private boardBoat(pl: PlacedStructure): void {
    if (!pl.boat || this.boatAboard) return;
    if (pl.boat.sinking?.wrecked || (pl.boat.sinking?.flood ?? 0) >= 0.72) {
      this.showTextPopup(
        pl.boat.sinking?.wrecked
          ? 'Naufragado — desmonte com a ferramenta certa'
          : 'O convés já alagou — não dá para embarcar',
        pl.kind,
      );
      return;
    }
    // Voltar ao leme estando sobre o convés (v4): o casco não
    // freia nem muda de direção por isso.
    const fromDeck = this.deckBoat === pl;
    if (!fromDeck) {
      const held = this.heldLog();
      if (held) {
        // Tronco segurado vai de carga no casco.
        held.state = 'barco';
        pl.boat.cargoLogId = held.id;
        this.heldLogId = null;
        this.showTextPopup('Tronco acomodado no casco', 'madeira');
      }
    }
    this.deckBoat = null;
    this.deckAnchor = null;
    this.boatAboard = pl;
    this.aimedBoat = null;
    this.onBoatMode?.(true);
    if (pl.kind === 'navio') sounds.shipHelm(pl, 0.8);
    else sounds.boat('casco', pl, 0.7);
    this.showTextPopup(
      fromDeck
        ? 'De volta ao leme'
        : pl.kind === 'navio'
          ? `No leme do navio — alavanca de aceleração, timão e FREIO na tela; T desenrola a vela para navegar sem combustível, E larga o leme sobre o convés (${this.shipTankLabel(pl)})`
        : pl.kind === 'barco_motor'
          ? `Embarcado — alavanca de aceleração, timão e FREIO na tela; E larga o leme (lenha: ${formatBurnTime(pl.boat.fuel ?? 0)})`
          : pl.kind === 'jangada'
            ? 'Embarcado — a vela empurra: W avança, A/D vira, S freia, E larga o leme'
            : 'Embarcado — W rema, A/D vira, S freia, E larga o leme',
      pl.kind,
    );
    this.refreshHand();
    this.refreshPrompt();
    this.refreshMotorControls(true);
    this.save();
  }

  /**
   * Desembarcar (v4, pedido do Thiago): larga o leme e fica
   * SOBRE a embarcação, livre para andar pelo convés, pular ou
   * sair pela borda. Força e direção do movimento ficam no
   * casco — nada é zerado, ninguém é teleportado para a margem
   * nem para o píer; sair é gesto do jogador.
   */
  private disembarkBoat(playerPos: THREE.Vector3): void {
    const pl = this.boatAboard;
    if (!pl?.boat || !isBoatKind(pl.kind)) return;
    const spec = BOAT_DECK_SPECS[pl.kind];
    const at = boatLocalPointToWorld(pl, 0, spec.deckY, spec.helmZ);
    playerPos.set(
      at.x,
      at.y + CONFIG.player.eyeHeight,
      at.z,
    );
    this.lastPlayerPos.copy(playerPos);
    this.prevPlayerPos.copy(playerPos);
    this.hasPrevPos = true;
    this.boatAboard = null;
    this.deckBoat = pl;
    // Âncora nasce no lugar do leme, no referencial do casco:
    // parado ali, o jogador acompanha o barco sem deslizar.
    this.deckAnchor = { boat: pl, x: 0, z: spec.helmZ };
    this.motorBraking = false;
    this.aimedBoat = null;
    this.onBoatMode?.(false);
    this.hideMotorControls();
    if (pl.kind === 'navio') sounds.shipHelm(pl, 0.65);
    sounds.boat('desembarcar', pl, 0.8);
    this.showTextPopup(
      'Sobre o convés — ande livre, E volta ao leme, pule ou saia pela borda',
      pl.kind,
    );
    this.refreshHand();
    this.refreshPrompt();
    this.save();
  }

  /**
   * Travessia contínua entre ilhas (v16, embarcado ou a nado):
   * cruzou o meio do caminho, pede o rebasing ao main — a ilha
   * de destino já nasceu além da névoa, pré-montada em fatias
   * durante a navegação; jogador e destino mudam de
   * referencial juntos, sem fade, sem recarregar, e a ilha
   * antiga é apagada atrás. Se o destino ainda estiver
   * montando, segue navegando e o pedido repete no próximo
   * quadro — ainda longe da costa de destino.
   */
  private requestCrossing(
    destination: IslandId,
    boat: PlacedStructure | null,
    swimmerPos?: THREE.Vector3,
  ): boolean {
    if (boat && !boat.boat) return false;
    if (this.crossingPending !== destination) {
      this.crossingPending = destination;
      sounds.openSea(boat ?? swimmerPos);
      this.showTextPopup(
        'Mar aberto — a ilha ficou para trás', boat?.kind,
      );
    }
    const done = this.onCrossingRequest?.(destination) ?? false;
    if (done) this.crossingPending = null;
    return done;
  }

  /**
   * Travessia a nado (v15): nadando no canal entre as ilhas, cruzar
   * o meio do caminho troca a ilha igual ao barco — a corrente
   * contrária e o cansaço dificultam, sem travar. Fora do canal,
   * o aviso diz para onde fica a outra ilha enquanto a corrente
   * empurra de volta (sem prender: sempre dá para contornar).
   */
  private updateSwimCrossing(dt: number, playerPos: THREE.Vector3): void {
    if (this.boatAboard || this.deckBoat) return;
    const ground = this.groundHeightAt(playerPos.x, playerPos.z);
    const swimming = ground < -CONFIG.player.swimDepth
      && playerPos.y <= CONFIG.player.swimEyeHeight + 0.3;
    // Voando no criativo também cruza: meio do caminho troca a
    // ilha igual ao barco e ao nado, sem tela de transição.
    const flyingOverSea = CREATIVE_MODE
      && ground < -CONFIG.player.swimDepth
      && playerPos.y > CONFIG.player.swimEyeHeight + 0.3;
    if (!swimming && !flyingOverSea) {
      this.swimRouteWarned = false;
      return;
    }
    const destination = crossingDestination(
      this.islandId, playerPos.x, playerPos.z,
    );
    if (destination
      && Math.abs(playerPos.x) <= CROSSING_ROUTE_HALF_WIDTH) {
      this.requestCrossing(destination, null, playerPos);
      return;
    }
    const dist = Math.hypot(playerPos.x, playerPos.z);
    if (dist < 150) return;
    const current = seaCurrentAt(this.islandId, playerPos.x, playerPos.z);
    this.swimCurrentWarnT -= dt;
    if (current.route >= 0.5) {
      // No canal: avisa uma vez que a corrente é contrária e cansa,
      // mas a travessia a nado é possível.
      if (!this.swimRouteWarned) {
        this.swimRouteWarned = true;
        sounds.openSea(playerPos);
        this.showTextPopup(
          this.islandId === 'origem'
            ? 'Corrente contrária — nadando cansa, mas a vila fica ao norte'
            : 'Corrente contrária — nadando cansa, mas a origem fica ao sul',
        );
      }
    } else if (this.swimCurrentWarnT <= 0) {
      this.swimCurrentWarnT = 6;
      sounds.openSea(playerPos);
      this.showTextPopup(
        this.islandId === 'origem'
          ? 'A corrente empurra de volta — a outra ilha fica ao norte'
          : 'A corrente empurra de volta — a ilha de origem fica ao sul',
      );
    }
  }

  /** Mapa HUD provisório de testes (v14): duas ilhas + jogador. */
  private drawTestMap(playerPos: THREE.Vector3): void {
    const canvas = document.getElementById('test-map') as HTMLCanvasElement | null;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) return;
    const w = canvas.width;
    const h = canvas.height;
    // Mundo global: x −130..130, z −630..130 (vila ao norte).
    const px = (x: number): number => ((x + 130) / 260) * w;
    const pz = (z: number): number => ((z + 630) / 760) * h;
    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = 'rgba(18,52,74,0.88)';
    ctx.fillRect(0, 0, w, h);
    // Rota entre as ilhas.
    ctx.strokeStyle = 'rgba(255,217,122,0.55)';
    ctx.setLineDash([4, 4]);
    ctx.beginPath();
    ctx.moveTo(px(0), pz(-80));
    ctx.lineTo(px(0), pz(-420));
    ctx.stroke();
    ctx.setLineDash([]);
    for (const id of ['origem', 'vila'] as IslandId[]) {
      const profile = ISLAND_PROFILES[id];
      ctx.beginPath();
      profile.coast.forEach((control, i) => {
        const angle = (control.angle * Math.PI) / 180;
        const x = profile.center.x + Math.cos(angle) * control.radius;
        const z = profile.center.z + Math.sin(angle) * control.radius;
        if (i === 0) ctx.moveTo(px(x), pz(z));
        else ctx.lineTo(px(x), pz(z));
      });
      ctx.closePath();
      ctx.fillStyle = id === this.islandId ? '#7fae56' : '#5d7d4a';
      ctx.fill();
      ctx.strokeStyle = '#e8dcc2';
      ctx.lineWidth = 1.4;
      ctx.stroke();
      ctx.fillStyle = '#fff7e0';
      ctx.font = 'bold 10px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(
        id === 'vila' ? 'VILA' : 'ORIGEM',
        px(profile.center.x), pz(profile.center.z) + 3,
      );
      if (id === 'vila') {
        ctx.fillStyle = '#ffd97a';
        ctx.fillRect(px(-4), pz(profile.center.z + 99) - 2, 8, 3);
        ctx.font = '9px system-ui, sans-serif';
        ctx.fillText('porto', px(0), pz(profile.center.z + 112));
      }
    }
    const global = globalPosition(this.islandId, playerPos.x, playerPos.z);
    ctx.beginPath();
    ctx.arc(px(global.x), pz(global.z), 4.2, 0, Math.PI * 2);
    ctx.fillStyle = '#ffd97a';
    ctx.fill();
    ctx.strokeStyle = '#24303a';
    ctx.lineWidth = 1.6;
    ctx.stroke();
    ctx.fillStyle = 'rgba(255,247,224,0.9)';
    ctx.font = '9px system-ui, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText('N ↑', 5, 12);
    ctx.fillText('mapa de teste', 5, h - 6);
  }

  /**
   * Física de TODAS as embarcações (v4): casco com velocidade
   * avança sempre — no leme, com o jogador sobre o convés ou
   * solto. O leme só acelera/freia/vira; desembarcar não zera
   * força nem direção, só a inércia/água/encalhe dissipam.
   */
  private updateBoat(dt: number, playerPos: THREE.Vector3): void {
    this.deckCarry.x = 0;
    this.deckCarry.z = 0;
    this.vehiclePropelling = false;
    const input = this.boatInput?.() ?? { x: 0, z: 0, run: false };
    const forward = -input.z; // W = -1
    let motorRunning = false;
    let shipEngineRunning = false;
    for (const pl of [...this.placed]) {
      if (!isBoatKind(pl.kind) || !pl.boat) continue;
      const boat = pl.boat;
      const spec = BOAT_DECK_SPECS[pl.kind];
      const atHelm = this.boatAboard === pl;
      const onDeck = this.deckBoat === pl;
      const isMotor = isMotorKind(pl.kind);
      const isShip = pl.kind === 'navio';
      const isRaft = pl.kind === 'jangada';
      // Alagamento (v12): água dentro pesa — força, resposta e
      // velocidade caem; naufrágio não navega mais.
      const sinking = boat.sinking;
      const flood = sinking?.flood ?? 0;
      const wrecked = sinking?.wrecked === true;
      if (wrecked) {
        boat.speed = 0;
        boat.grounded = true;
      }
      // Pose anterior: quem está sobre o convés é carregado
      // pela diferença, preservando a posição relativa.
      const prevPose = {
        x: pl.x, y: pl.y, z: pl.z, rot: pl.rot,
        pitch: pl.pitch ?? 0, roll: pl.roll ?? 0,
      };
      const prevDeckLocal = onDeck
        ? boatWorldToLocal(pl, playerPos.x, playerPos.z) : null;

      let motorDriving = false;
      let sailDriving = false;
      let sailHeel = 0;
      if (isMotor) {
        // Controles na tela (v8): a alavanca fica no nível e o
        // motor acelera sozinho até ele — no leme, sobre o
        // convés ou largado. Freio segurado vence a alavanca;
        // timão guardado continua virando enquanto anda.
        const throttle = normalizeMotorThrottle(boat.throttle);
        const rudder = normalizeMotorRudder(boat.rudder);
        // Camada 7: refinado primeiro (rende mais, anda
        // melhor); lenha da caldeira é a reserva de sempre.
        const tank = {
          woodSeconds: boat.fuel ?? 0,
          refined: normalizeRefined(boat.refined),
        };
        // Navio (v3): o motor bebe do tanque dele mesmo — o
        // mesmo que dá para roubar com recipiente. Tanque
        // queimado ou vazio: só a inércia empurra.
        if (isShip) advanceShipTanks(this.shipTanks, Date.now());
        const shipTank = isShip && pl.shipIndex !== undefined
          ? this.shipTanks.ships[pl.shipIndex] : undefined;
        const fueled = !wrecked && flood < 0.45
          && (CREATIVE_MODE || (isShip
            ? !!shipTank && !shipTank.destroyed
              && !(pl.burnedParts ?? []).includes('tanque')
              && shipTank.level > 0
            : motorFuelSource(tank) !== 'nenhum'));
        const braking = atHelm && this.motorBraking;
        const advanced = advanceMotorSpeed(boat.speed, throttle, dt, {
          fueled, braking, grounded: boat.grounded,
          power: isShip ? 1 : motorPower(tank, CREATIVE_MODE),
          kind: pl.kind,
        });
        boat.speed = advanced.speed;
        motorDriving = advanced.running;
        if (advanced.running) {
          if (isShip) shipEngineRunning = true;
          else motorRunning = true;
          this.motorNoFuelWarned = false;
          if (!braking) {
            if (isShip && pl.shipIndex !== undefined) {
              const consumed = consumeShipFuel(
                this.shipTanks, pl.shipIndex, throttle,
                boat.speed, dt, CREATIVE_MODE,
              );
              if (consumed.emptied && (atHelm || onDeck)) {
                this.showTextPopup(
                  'O tanque do navio acabou — desenrole a vela com T ou siga na inércia; a reposição é lenta',
                  'navio',
                );
                this.refreshPrompt();
              }
            } else {
              const consumed = consumeMotorFuel(
                tank, throttle, boat.speed, dt, CREATIVE_MODE,
              );
              boat.fuel = tank.woodSeconds;
              boat.refined = tank.refined;
              if (consumed.emptied && (atHelm || onDeck)) {
                this.showTextPopup(
                  consumed.source === 'refinado'
                    && (boat.fuel ?? 0) > 0
                    ? 'O refinado acabou — o motor caiu para a lenha da caldeira'
                    : 'Combustível acabou — abasteça pela mochila (lenha na caldeira ou recipiente no tanque)',
                  'barco_motor',
                );
                this.refreshPrompt();
              }
            }
          }
        } else if (throttle !== 0 && !fueled && atHelm
          && !this.motorNoFuelWarned) {
          this.motorNoFuelWarned = true;
          this.showTextPopup(
            isShip
              ? 'Navio sem combustível no tanque — desenrole a vela com T e navegue com o vento'
              : 'Motor sem combustível — lenha na caldeira ou recipiente cheio no tanque, pela mochila',
            pl.kind,
          );
        }
        if (throttle === 0) this.motorNoFuelWarned = false;
        // Sob vela (v26) o leme responde mesmo devagar: o pano
        // aberto conta como fluxo mínimo sobre o leme, para
        // conseguir virar e sair do olho do vento.
        const sailFlow = isShip
          ? normalizeShipSail(boat.sail).amount * 1.6 : 0;
        if (throttle !== 0 || Math.abs(boat.speed) > 0.2
          || sailFlow > 0.25) {
          const flowSpeed = Math.abs(boat.speed) < sailFlow
            ? Math.sign(boat.speed || 1) * sailFlow : boat.speed;
          pl.rot += motorTurnRate(flowSpeed, rudder, pl.kind)
            * (1 - flood * 0.65) * dt;
        }
      } else {
        // Cana de leme (v26): direção suavizada segue A/D ou o
        // joystick no leme e volta ao centro ao largar — a
        // cana física e as mãos acompanham este mesmo valor.
        const before = normalizeMotorRudder(boat.steering);
        boat.steering = advanceHelmSteering(
          before, atHelm && !wrecked ? input.x : 0, dt,
        );
        const mark = this.tillerSoundMark.get(pl) ?? 0;
        if (atHelm && Math.abs(boat.steering - mark) >= 0.34) {
          this.tillerSoundMark.set(pl, boat.steering);
          sounds.helmTiller(pl, Math.abs(boat.steering - mark));
        } else if (!atHelm) {
          this.tillerSoundMark.set(pl, boat.steering);
        }
        if (atHelm && !wrecked) {
          const accel = (isRaft ? 0.85 : 1.55) * (1 - flood * 0.72);
          if (forward > 0.05) {
            boat.speed += (boat.grounded ? 0.25 : accel) * forward * dt;
          } else if (forward < -0.05) {
            boat.speed += 1.1 * forward * dt; // freio e ré
          }
          // Virar: mais velocidade, mais resposta; parado, devagar.
          const turnRate = (0.22 + Math.min(Math.abs(boat.speed), 3) * 0.16)
            * (1 - flood * 0.6);
          pl.rot -= boat.steering * turnRate * dt
            * (boat.speed < -0.1 ? -1 : 1);
        }
      }
      // Vela do navio (v8): pano sobe/desce devagar e o vento
      // do clima empurra conforme direção/força — sem tanque,
      // sem consumo. Com motor empurrando, soma sem frear a
      // máquina; freio segurado vence o pano também. Vela ou
      // mastro queimados: o pano recolhe e não empurra mais.
      if (isShip) {
        const sailUsable = !wrecked
          && !(pl.burnedParts ?? []).includes('vela')
          && !(pl.burnedParts ?? []).includes('mastro');
        boat.sail = advanceShipSailAmount(
          normalizeShipSail(boat.sail), dt, sailUsable,
        );
        if (boat.sail.amount > 0.01 && sailUsable) {
          const throttle = normalizeMotorThrottle(boat.throttle);
          const sailStep = advanceShipSailSpeed(
            boat.speed, pl.rot, boat.sail,
            this.weatherWind, this.weatherWindAngle, dt,
            {
              braking: atHelm && this.motorBraking,
              grounded: boat.grounded,
              flood,
              motorDriving,
              motorTargetSpeed: motorTargetSpeed(throttle, 'navio'),
            },
          );
          boat.speed = sailStep.speed;
          sailDriving = sailStep.driving;
          sailHeel = sailStep.heel;
          // Pano batendo quando murcho/contra o vento; vento
          // na vela quando o pano cheio empurra — som do
          // estado real do pano, perto do jogador.
          const nearSail = Math.hypot(
            pl.x - playerPos.x, pl.z - playerPos.z,
          ) < 52;
          if (nearSail && boat.sail.amount > 0.25) {
            this.sailSoundT -= dt;
            if (this.sailSoundT <= 0) {
              if (shipSailCloth(pl.rot, boat.sail, this.weatherWind,
                this.weatherWindAngle, boat.speed,
                performance.now() * 0.001).fill < 0.34) {
                this.sailSoundT = 0.9 + Math.random() * 0.7;
                sounds.shipSail('pano-batendo', pl,
                  0.35 + this.weatherWind * 0.65);
              } else if (sailDriving) {
                this.sailSoundT = 1.6 + Math.random() * 1.1;
                sounds.shipSail('vento-vela', pl,
                  Math.min(1, sailStep.efficiency
                    * (0.35 + this.weatherWind)));
              } else {
                this.sailSoundT = 0.5;
              }
            }
          }
        }
      }
      if (atHelm) {
        // Propulsão real para a câmera do veículo centralizar
        // ao começar a acelerar (v25): freio não é aceleração.
        this.vehiclePropelling = !wrecked && !this.motorBraking
          && (motorDriving || sailDriving
            || (!isMotor && Math.abs(forward) > 0.05));
      }
      // Inércia: o casco desliza e perde velocidade devagar.
      // Motor/vela empurrando ou freando já mandaram na
      // velocidade do passo.
      if (!motorDriving && !sailDriving
        && !(isMotor && atHelm && this.motorBraking)) {
        boat.speed = boatCoastSpeed(boat.speed, dt, boat.grounded);
      }
      if (flood > 0) {
        // Arrasto do casco cheio de água.
        boat.speed *= Math.exp(-dt * (0.12 + flood * 0.85));
      }
      // Motor mais rápido que a vela (v26): nem motor+vela
      // passa da máxima da máquina.
      const maxSpeed = (pl.kind === 'barco' && atHelm && !input.run
        ? 4.2 : spec.maxSpeed
          * (isShip ? 1 : isMotor ? motorPower({
            woodSeconds: boat.fuel ?? 0,
            refined: normalizeRefined(boat.refined),
          }, CREATIVE_MODE) : 1)) * (1 - flood * 0.68);
      boat.speed = Math.max(
        -spec.maxReverseSpeed, Math.min(maxSpeed, boat.speed),
      );

      const fx = Math.sin(pl.rot);
      const fz = Math.cos(pl.rot);
      const bowGround = this.groundHeightAt(
        pl.x + fx * spec.bowDistance * Math.sign(boat.speed || 1),
        pl.z + fz * spec.bowDistance * Math.sign(boat.speed || 1),
      );
      if (bowGround > (isShip ? -0.85 : -0.28)
        && Math.abs(boat.speed) > 0.45) {
        if (!boat.grounded) {
          sounds.boat('encalhar', pl, 1);
          if (atHelm || onDeck) {
            this.showTextPopup(
              isMotor
              ? 'Encalhou — alavanca em Ré ou saia pelo convés'
              : 'Encalhou na areia — volte de ré (S) ou saia pelo convés',
              pl.kind,
            );
          }
        }
        boat.grounded = true;
        boat.speed *= 0.25;
      } else if (boat.grounded && bowGround < (isShip ? -1.05 : -0.45)) {
        boat.grounded = false;
      }
      if (boat.anchor?.down && !wrecked) {
        // Ancorada (v7): onda/corrente empurram e o casco gira
        // em torno do ponto da âncora, sem derivar para longe.
        // Motor/remar contra a corrente só estica a corrente.
        const current = seaCurrentAt(this.islandId, pl.x, pl.z);
        const anchored = advanceAnchoredBoat(
          pl.kind, { x: pl.x, y: pl.y, z: pl.z, rot: pl.rot, speed: boat.speed },
          boat.anchor, dt,
          { x: current.x * 0.55, z: current.z * 0.55 },
          this.boatWaveClock,
        );
        pl.x = anchored.x;
        pl.z = anchored.z;
        pl.rot = anchored.rot;
        boat.speed = anchored.speed;
      } else {
        pl.x += fx * boat.speed * dt;
        pl.z += fz * boat.speed * dt;
      }

      // Travessia contínua (v16): só cruza com o jogador junto —
      // no leme ou sobre o convés. Casco sozinho não troca a
      // ilha nem some para o outro save.
      if ((atHelm || onDeck) && !wrecked && flood < 0.72) {
        const destination = crossingDestination(this.islandId, pl.x, pl.z);
        if (destination && Math.abs(pl.x) <= CROSSING_ROUTE_HALF_WIDTH) {
          if (this.requestCrossing(destination, pl)) return;
        }
      }
      // Fora da rota, a corrente do mar aberto segura o casco:
      // navegar a perder de vista só entre as duas ilhas.
      const fromCenter = Math.hypot(pl.x, pl.z);
      if (fromCenter > 305 && !this.crossingPending) {
        const back = 305 / fromCenter;
        pl.x *= back;
        pl.z *= back;
        boat.speed *= 0.4;
        if (atHelm || onDeck) {
          this.currentWarnT -= dt;
          if (this.currentWarnT <= 0) {
            this.currentWarnT = 6;
            sounds.openSea(pl);
            this.showTextPopup(
              this.islandId === 'origem'
                ? 'A corrente segura o barco — a outra ilha fica ao norte'
                : 'A corrente segura o barco — a ilha de origem fica ao sul',
              pl.kind,
            );
          }
        }
      }
      // Porto da vila: casco encostando no píer atraca de verdade
      // (também desembarcado, deslizando pelo convés).
      if (this.islandId === 'vila') {
        const nearPier = Math.abs(pl.x - VILLAGE_PORT.x)
          <= VILLAGE_PORT.halfWidth + 2.1
          && pl.z > 74 && pl.z < VILLAGE_PORT.seaZ + 3;
        if (nearPier && !this.dockedAtPort && (atHelm || onDeck)) {
          this.dockedAtPort = true;
          sounds.dock(pl);
          this.showTextPopup(
            'Atracou no porto da vila — saia pelo convés para o píer',
            pl.kind,
          );
          this.save();
        } else if (!nearPier && Math.hypot(pl.x, pl.z - 88) > 22) {
          this.dockedAtPort = false;
        }
        // O píer é sólido: o casco não atravessa o convés.
        // Navio é largo: a borda dele para a 2,25 m do centro
        // do píer, sem prender na vaga ao sair de ré.
        const pierClearance = isShip ? 2.25 : 1.15;
        if (Math.abs(pl.x - VILLAGE_PORT.x)
            < VILLAGE_PORT.halfWidth + pierClearance
          && pl.z > (isShip ? 64 : 70)
          && pl.z < VILLAGE_PORT.seaZ + (isShip ? 6 : 1)) {
          pl.x = VILLAGE_PORT.x
            + Math.sign(pl.x - VILLAGE_PORT.x || 1)
            * (VILLAGE_PORT.halfWidth + pierClearance);
          boat.speed *= 0.35;
        }
      }

      // Flutuação nas ondas (v13): o casco amostra a MESMA
      // superfície que o oceano desenha — sobe, desce e
      // inclina com a nivelação/balanço da água, com inércia
      // do tamanho dele e folga garantida para a onda não
      // atravessar o chão/convés. Alagando, o calado desce e
      // a inclinação do acúmulo soma; encalhado/no fundo, a
      // onda perde para o apoio do chão.
      const ground = this.groundHeightAt(pl.x, pl.z);
      const bottomY = ground + 0.08;
      this.boatWaveClock += dt;
      let waveState = this.boatWaveStates.get(pl);
      if (!waveState) {
        waveState = {
          y: pl.y, pitch: pl.pitch ?? 0, roll: pl.roll ?? 0,
          vy: 0, pitchVel: 0, rollVel: 0,
        };
        this.boatWaveStates.set(pl, waveState);
      }
      const floating = !wrecked && ground < -0.42;
      if (floating) {
        const target = boatWavePose(pl.kind, pl.x, pl.z, pl.rot,
          this.boatWaveClock, {
            sample: this.effectiveWaveProvider(),
            draft: (sinking?.sinkDepth ?? 0) * 0.85,
            clearance: 0.17 * (1 - flood * 0.72),
            response: (pl.kind === 'navio' ? 0.48
              : pl.kind === 'jangada' ? 0.72
              : pl.kind === 'barco_motor' ? 0.82 : 0.92)
              * (1 - flood * 0.45),
          });
        target.pitch += -boat.speed * 0.008 * (1 - flood);
        const prevWaveY = waveState.y;
        advanceBoatWaveState(waveState, target, dt, pl.kind);
        pl.y = Math.max(bottomY, waveState.y);
        pl.pitch = waveState.pitch + (sinking?.pitch ?? 0);
        pl.roll = waveState.roll + (sinking?.listRoll ?? 0) + sailHeel;
        // Som do casco na onda: crista empurrando o casco para
        // cima perto do jogador, força pelo empurrão real.
        const push = (waveState.y - prevWaveY) / Math.max(dt, 0.001);
        const cooldown = (this.boatWaveSoundT.get(pl) ?? 0) - dt;
        this.boatWaveSoundT.set(pl, cooldown);
        if (cooldown <= 0 && push > 0.09
          && Math.hypot(pl.x - playerPos.x, pl.z - playerPos.z) < 46) {
          this.boatWaveSoundT.set(pl, 1.5 + Math.random() * 0.9);
          sounds.boat('onda', pl, Math.min(1, push * 2.4));
        }
      } else {
        const restY = wrecked ? bottomY
          : Math.max(bottomY, Math.max(ground + 0.08, -0.04)
            - (sinking?.sinkDepth ?? 0));
        const k = 1 - Math.exp(-dt * 3.2);
        waveState.y += (restY - waveState.y) * k;
        waveState.pitch += (0 - waveState.pitch) * k;
        waveState.roll += (0 - waveState.roll) * k;
        waveState.vy = 0;
        pl.y = waveState.y;
        pl.pitch = waveState.pitch + (sinking?.pitch ?? 0);
        pl.roll = waveState.roll + (sinking?.listRoll ?? 0) + sailHeel;
      }
      const group = this.placedGroups.get(pl);
      if (group) {
        group.position.set(pl.x, pl.y, pl.z);
        group.rotation.order = 'YXZ';
        group.rotation.set(pl.pitch ?? 0, pl.rot, pl.roll ?? 0);
        this.syncBoatSinkingVisual(pl, group);
      }
      this.syncShipSailVisual(pl);
      this.syncAnchorVisual(pl);
      this.syncHelmVisual(pl);
      const cargo = boat.cargoLogId
        ? this.logs.find((l) => l.id === boat.cargoLogId) : null;
      if (cargo) {
        // Carga na lateral da proa, acompanhando o balanço:
        // não fecha a passagem do convés nem flutua fora dele.
        const at = boatLocalPointToWorld(
          pl, spec.halfWidth * 0.55, 0.42, spec.halfLength * 0.55,
        );
        cargo.x = at.x;
        cargo.z = at.z;
        cargo.y = at.y;
        cargo.rot = pl.rot;
        this.syncLogVisual(cargo);
      }

      // Sons do gesto e do casco deslizando (perto do jogador).
      const nearPlayer = Math.hypot(
        pl.x - playerPos.x, pl.z - playerPos.z,
      ) < 42;
      if (nearPlayer) {
        this.rowSoundT -= dt;
        if (atHelm && pl.kind === 'barco' && forward > 0.05
          && this.rowSoundT <= 0) {
          this.rowSoundT = input.run ? 0.85 : 1.15;
          sounds.boat(
            'remar', pl, Math.min(1, Math.abs(boat.speed) / 3 + 0.3),
          );
        }
        this.hullSoundT -= dt;
        if (Math.abs(boat.speed) > 0.7 && this.hullSoundT <= 0) {
          this.hullSoundT = 1.6;
          sounds.boat('casco', pl, Math.min(1, Math.abs(boat.speed) / 4));
        }
      }

      if (atHelm) {
        // Corpo no leme acompanhando o casco; no motor, em pé
        // atrás da cabine baixa, enxergando à frente (v4).
        const eye = boatHelmEye(pl.kind, pl);
        playerPos.set(eye.x, eye.y, eye.z);
        this.lastPlayerPos.copy(playerPos);
      } else if (onDeck && prevDeckLocal) {
        const feetY = playerPos.y - CONFIG.player.eyeHeight;
        // Âncora autoritativa (v7): quem decide se continua no
        // convés é a posição local guardada, não o corpo no
        // mundo — empurrão externo (corrente, colisor, quadro
        // perdido) não expulsa nem desliza quem está parado;
        // o corpo é reassentado na âncora a cada quadro. Só
        // sair andando pela borda ou cair/pular para fora
        // solta o vínculo.
        const anchorBefore = this.deckAnchor?.boat === pl
          ? this.deckAnchor : prevDeckLocal;
        const walk = clampDeckWalk(
          prevDeckLocal.x - anchorBefore.x,
          prevDeckLocal.z - anchorBefore.z,
          dt, CONFIG.player.runSpeed,
        );
        const anchor = advanceDeckAnchor(anchorBefore, walk.x, walk.z);
        const deckTop = boatLocalPointToWorld(
          pl, anchor.x, spec.deckY, anchor.z,
        ).y;
        const stillOnDeck = boatDeckContains(
          pl.kind, anchor.x, anchor.z, 0.32,
        ) && feetY > deckTop - 0.85 && feetY < deckTop + 1.55;
        if (stillOnDeck) {
          // Referencial do casco (v5/v7): parado, a âncora não
          // muda e o mundo dela acompanha o barco andando e
          // virando; andando, só o passo relativo entra nela.
          // Vale pulando reto também: segue sob os pés.
          this.deckAnchor = { boat: pl, ...anchor };
          const carried = deckAnchorWorld(pl.kind, pl, anchor);
          this.deckCarry.x = carried.x - playerPos.x;
          this.deckCarry.z = carried.z - playerPos.z;
          playerPos.x = carried.x;
          playerPos.z = carried.z;
          // O pé sobe/desce com o ponto do convés na onda.
          playerPos.y += carried.y - boatLocalPointToWorld(
            prevPose, anchor.x, spec.deckY, anchor.z,
          ).y;
          this.lastPlayerPos.copy(playerPos);
        } else {
          // Saiu pela borda/pulou para fora: solta o vínculo e
          // cai na água/terra com o movimento que já tinha.
          this.deckBoat = null;
          this.deckAnchor = null;
          this.refreshPrompt();
        }
      }
    }

    this.resolveBoatCollisions(dt, playerPos);
    this.refreshMotorControls();
    if (motorRunning && !this.motorWasRunning) {
      const pl = this.boatAboard ?? this.deckBoat;
      if (pl) sounds.motor('ligar', pl);
    }
    this.motorWasRunning = motorRunning;
    if (shipEngineRunning && !this.shipEngineWasRunning) {
      const pl = this.placed.find((c) => c.kind === 'navio'
        && normalizeMotorThrottle(c.boat?.throttle) !== 0);
      if (pl) sounds.shipEngine('ligar', pl);
    }
    this.shipEngineWasRunning = shipEngineRunning;
    this.motorSoundT -= dt;
    if (shipEngineRunning && this.motorSoundT <= 0) {
      const pl = this.placed.find((c) => c.kind === 'navio'
        && (Math.abs(c.boat?.speed ?? 0) > 0.2
          || normalizeMotorThrottle(c.boat?.throttle) !== 0));
      if (pl?.boat) {
        this.motorSoundT = 0.8;
        sounds.shipEngine(
          'andando', pl, Math.abs(pl.boat.speed) / BOAT_DECK_SPECS.navio.maxSpeed,
        );
      }
    } else if (motorRunning && this.motorSoundT <= 0) {
      const pl = this.placed.find(
        (candidate) => candidate.kind === 'barco_motor'
          && (Math.abs(candidate.boat?.speed ?? 0) > 0.2
            || normalizeMotorThrottle(candidate.boat?.throttle) !== 0),
      );
      if (pl?.boat) {
        this.motorSoundT = 0.55;
        sounds.motor(
          'andando', pl, Math.abs(pl.boat.speed) / MOTOR_MAX_SPEED,
        );
      }
    }
    // Pousou sobre um convés (pulando da margem/pedra ou de
    // volta): adota a embarcação e o passo vira madeira.
    if (!this.boatAboard && !this.deckBoat) {
      const feetY = playerPos.y - CONFIG.player.eyeHeight;
      for (const pl of this.placed) {
        if (!isBoatKind(pl.kind) || !pl.boat) continue;
        if (pl.boat.sinking?.wrecked) continue;
        const deck = boatDeckHeightAt(
          pl.kind, pl, playerPos.x, playerPos.z, feetY,
        );
        if (deck !== null && feetY - deck < 0.22
          && feetY >= deck - 0.35) {
          this.deckBoat = pl;
          const local = boatWorldToLocal(pl, playerPos.x, playerPos.z);
          this.deckAnchor = { boat: pl, x: local.x, z: local.z };
          sounds.boat('desembarcar', pl, 0.55);
          this.refreshPrompt();
          break;
        }
      }
    }
  }

  // --- Fogueira / abrigo colocáveis ----------------------------------------

  private placeStructure(kind: PlacedKind | 'tripe'): void {
    if (kind === 'navio') return; // navio só nasce da vila/travessia
    if (kind === 'barco' || kind === 'jangada' || kind === 'barco_motor') {
      this.placeBoat(kind);
      return;
    }
    if (isCampfireKind(kind)) {
      this.startCampfirePlacement(kind);
      return;
    }
    if (kind === 'tripe') {
      // Tripé monta SOBRE a fogueira mirada (armada ou acesa).
      const pl = this.aimedCampfire;
      if (!pl) {
        this.showTextPopup('Mire numa fogueira para montar o tripé sobre ela', 'tripe');
        return;
      }
      if (pl.tripe) {
        this.showTextPopup('Essa fogueira já tem tripé', 'tripe');
        return;
      }
      this.togglePanel(false);
      this.mountTripe(pl);
      return;
    }
    const placedKind = kind as Exclude<PlacedKind, 'lampiao' | 'navio'>;
    if (this.inventory[placedKind] <= 0) return;
    const dir = tmpVec.set(this.lastCamDir.x, 0, this.lastCamDir.z).normalize();
    const x = this.lastPlayerPos.x + dir.x * 2.3;
    const z = this.lastPlayerPos.z + dir.z * 2.3;
    const y = this.groundHeightAt(x, z);
    if (y < 0.15) {
      this.fusionMsg = CONSTRUCTION_FAIL_MESSAGE;
      this.refreshFusionUi();
      return;
    }
    this.inventory[placedKind]--;
    sounds.place({ x, z });
    this.placed.push({
      kind: placedKind, x, y, z, rot: Math.atan2(dir.x, dir.z) + 0.55,
      integrity: placedKind === 'abrigo_reforcado' || placedKind === 'torre_vigia' ? 2 : 1,
      workbench: placedKind === 'mesa'
        ? { mode: 'inventar', target: null, stored: [] } : undefined,
      press: placedKind === 'prensa_papel' ? initialPaperPress() : undefined,
      distiller: placedKind === 'destilador' ? initialDistiller() : undefined,
    });
    this.rebuildPlaced();
    this.togglePanel(false);
    this.showTextPopup(
      placedKind === 'mesa' ? 'Mesa de trabalho colocada'
        : placedKind === 'prensa_papel'
          ? 'Prensa de papel colocada — mire nela e macere fibra'
          : placedKind === 'destilador'
            ? 'Destilador colocado — mire nele e ponha resina na cuba'
          : placedKind === 'torre_vigia'
            ? 'Torre de vigia colocada — suba pela escada da frente'
            : placedKind === 'abrigo_reforcado' ? 'Abrigo reforçado colocado'
              : 'Abrigo colocado', placedKind,
    );
    this.refreshCounts();
    this.refreshPanel();
    this.save();
  }

  // --- Armar fogueira: selecionar a região no chão ------------------------

  /** Prévia da região: disco + anel + pedras/lenha translúcidas. */
  private buildPlacementPreview(): void {
    const disc = new THREE.Mesh(
      new THREE.CircleGeometry(1, 36),
      new THREE.MeshBasicMaterial({
        color: 0x7ed957, transparent: true, opacity: 0.28,
        side: THREE.DoubleSide, depthWrite: false,
      }),
    );
    disc.rotation.x = -Math.PI / 2;
    disc.position.y = 0.04;
    const ring = new THREE.Mesh(
      new THREE.RingGeometry(0.92, 1.04, 40),
      new THREE.MeshBasicMaterial({
        color: 0x7ed957, transparent: true, opacity: 0.95,
        side: THREE.DoubleSide, depthWrite: false,
      }),
    );
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.06;
    this.placementDisc = disc;
    this.placementRing = ring;
    this.placementGroup.add(disc, ring);
    const ghostStone = new THREE.MeshStandardMaterial({
      color: 0xb8b0a0, flatShading: true, transparent: true, opacity: 0.75,
    });
    const ghostWood = new THREE.MeshStandardMaterial({
      color: 0x9a6a3d, flatShading: true, transparent: true, opacity: 0.8,
    });
    for (let i = 0; i < 9; i++) {
      const a = (i / 9) * Math.PI * 2;
      const stone = new THREE.Mesh(new THREE.DodecahedronGeometry(0.17, 0), ghostStone);
      stone.position.set(Math.cos(a) * 0.82, 0.1, Math.sin(a) * 0.82);
      this.placementGroup.add(stone);
    }
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2 + 0.4;
      const log = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.07, 0.85, 6), ghostWood);
      log.position.set(Math.cos(a) * 0.1, 0.13 + (i % 2) * 0.07, Math.sin(a) * 0.1);
      log.rotation.order = 'YXZ';
      log.rotation.y = a;
      log.rotation.z = Math.PI / 2 - 0.18;
      this.placementGroup.add(log);
    }
    this.placementGroup.visible = false;
    this.placementGroup.renderOrder = 5;
  }

  private startCampfirePlacement(kind: CampfireKind): void {
    if (this.inventory[kind] <= 0) return;
    this.togglePanel(false);
    this.closeCampfirePanel();
    const dir = tmpVec.set(this.lastCamDir.x, 0, this.lastCamDir.z);
    if (dir.lengthSq() < 0.001) dir.set(0, 0, -1);
    dir.normalize();
    const x = this.lastPlayerPos.x + dir.x * 2.6;
    const z = this.lastPlayerPos.z + dir.z * 2.6;
    this.placement = { kind, x, y: this.groundHeightAt(x, z), z, valid: false, reason: '' };
    this.placementGroup.visible = true;
    this.updatePlacementPreview();
    this.showTextPopup('Mire no chão para escolher onde armar — E confirma, Esc cancela', kind);
    this.refreshPrompt();
  }

  private cancelCampfirePlacement(): void {
    if (!this.placement) return;
    this.placement = null;
    this.placementGroup.visible = false;
    this.refreshPrompt();
  }

  /** Ponto do chão sob a mira (marcha do raio contra o terreno). */
  private groundAimPoint(): { x: number; y: number; z: number } {
    const origin = this.lastPlayerPos;
    const dir = this.lastCamDir;
    let prevT = 0.3;
    let prevDiff = (origin.y + dir.y * prevT)
      - this.groundHeightAt(origin.x + dir.x * prevT, origin.z + dir.z * prevT);
    for (let t = 0.45; t <= 7.5; t += 0.15) {
      const x = origin.x + dir.x * t;
      const z = origin.z + dir.z * t;
      const diff = (origin.y + dir.y * t) - this.groundHeightAt(x, z);
      if (diff <= 0 && prevDiff > 0) {
        const f = prevDiff / (prevDiff - diff);
        const hitT = prevT + (t - prevT) * f;
        const hx = origin.x + dir.x * hitT;
        const hz = origin.z + dir.z * hitT;
        return { x: hx, y: this.groundHeightAt(hx, hz), z: hz };
      }
      prevT = t;
      prevDiff = diff;
    }
    // Mirando o horizonte/céu: região à frente, a distância de armar.
    const flat = tmpVec.set(dir.x, 0, dir.z);
    if (flat.lengthSq() < 0.001) flat.set(0, 0, -1);
    flat.normalize();
    const x = origin.x + flat.x * 2.6;
    const z = origin.z + flat.z * 2.6;
    return { x, y: this.groundHeightAt(x, z), z };
  }

  private placementVerdictAt(kind: CampfireKind, x: number, z: number) {
    const radius = campfireRadius(kind);
    const y = this.groundHeightAt(x, z);
    let minH = y;
    let maxH = y;
    let brush = this.brushSlowFactorAt(x, z, y);
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      const sx = x + Math.cos(a) * radius;
      const sz = z + Math.sin(a) * radius;
      const h = this.groundHeightAt(sx, sz);
      minH = Math.min(minH, h);
      maxH = Math.max(maxH, h);
      brush = Math.min(brush, this.brushSlowFactorAt(sx, sz, h));
    }
    let blocked = false;
    blocked = this.treeGrid?.someNear(
      x, z, radius + 1, ({ index }) => {
        const tree = this.vegetation.treeSpots[index];
        return Math.hypot(tree.x - x, tree.z - z) < radius + 0.34 * tree.scale;
      },
    ) ?? false;
    if (!blocked) {
      this.rockGrid?.forEachNear(x, z, radius + 2, ({ index }) => {
        if (blocked) return;
        const rock = this.vegetation.rockSpots[index];
        if (this.rockRemaining(index) <= 0) return;
        const frac = this.rockRemaining(index) / rockYield(rock.scale);
        if (Math.hypot(rock.x - x, rock.z - z)
          < radius + rockVisualScale(rock.scale, frac) * 0.72) blocked = true;
      });
    }
    if (!blocked) {
      for (const pl of this.placed) {
        const other = isCampfireKind(pl.kind) ? campfireRadius(pl.kind)
          : pl.kind === 'mesa' ? 0.95 : 1.45;
        if (Math.hypot(pl.x - x, pl.z - z) < radius + other) { blocked = true; break; }
      }
    }
    if (!blocked) {
      for (const c of [...this.colliders, ...this.exploration.dynamicColliders()]) {
        if (c.centerY !== undefined) continue; // copa alta não bloqueia o chão
        if (Math.hypot(c.x - x, c.z - z) < radius + c.radius * 0.8) { blocked = true; break; }
      }
    }
    return campfirePlacement({
      distance: Math.hypot(x - this.lastPlayerPos.x, z - this.lastPlayerPos.z),
      height: y,
      slope: terrainSlope(x, z),
      heightRange: maxH - minH,
      brushFactor: brush,
      blocked,
      inHole: terrainHeight(x, z) - y > 0.12,
    });
  }

  private updatePlacementPreview(): void {
    if (!this.placement) return;
    const point = this.groundAimPoint();
    const verdict = this.placementVerdictAt(this.placement.kind, point.x, point.z);
    this.placement = {
      kind: this.placement.kind, x: point.x, y: point.y, z: point.z,
      valid: verdict.valid, reason: verdict.reason,
    };
    const radius = campfireRadius(this.placement.kind);
    // Sobre a água a prévia flutua na superfície: o vermelho precisa
    // ser visto, não ficar escondido sob o oceano.
    this.placementGroup.position.set(point.x, Math.max(point.y, 0.07), point.z);
    this.placementGroup.scale.setScalar(radius);
    const color = verdict.valid ? 0x7ed957 : 0xff5a4e;
    (this.placementDisc?.material as THREE.MeshBasicMaterial).color.setHex(color);
    (this.placementRing?.material as THREE.MeshBasicMaterial).color.setHex(color);
  }

  private confirmCampfirePlacement(): void {
    const placement = this.placement;
    if (!placement) return;
    if (!placement.valid) {
      this.showTextPopup(placement.reason, placement.kind);
      return;
    }
    if (this.inventory[placement.kind] <= 0) {
      this.cancelCampfirePlacement();
      return;
    }
    this.inventory[placement.kind]--;
    sounds.campfireArm(placement);
    const dir = tmpVec.set(this.lastCamDir.x, 0, this.lastCamDir.z);
    this.placed.push({
      kind: placement.kind,
      x: placement.x, y: placement.y, z: placement.z,
      rot: Math.atan2(dir.x, dir.z) + 0.55,
      // Armada nasce apagada: acender é o próximo gesto.
      fire: initialCampfire(placement.kind),
      integrity: 1,
    });
    this.placement = null;
    this.placementGroup.visible = false;
    this.rebuildPlaced();
    this.showTextPopup(
      placement.kind === 'fogueira_grande'
        ? 'Fogueira grande armada — mire nela e acenda'
        : 'Fogueira armada — mire nela e acenda',
      placement.kind,
    );
    this.refreshCounts();
    this.refreshPanel();
    this.refreshPrompt();
    this.save();
  }

  /** Textura macia de partícula (fumaça/brasas), gerada uma vez. */
  private static particleTexture: THREE.Texture | null = null;
  private particleTexture(): THREE.Texture {
    if (ResourceSystem.particleTexture) return ResourceSystem.particleTexture;
    const canvas = document.createElement('canvas');
    canvas.width = 64;
    canvas.height = 64;
    const ctx = canvas.getContext('2d')!;
    const grad = ctx.createRadialGradient(32, 32, 2, 32, 32, 30);
    grad.addColorStop(0, 'rgba(255,255,255,1)');
    grad.addColorStop(0.55, 'rgba(255,255,255,.45)');
    grad.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 64, 64);
    ResourceSystem.particleTexture = new THREE.CanvasTexture(canvas);
    return ResourceSystem.particleTexture;
  }

  /**
   * Visual da fogueira conforme o estado: pedras da borda, pilha de
   * combustível que encolhe/escurece queimando, monte de cinzas que
   * cresce, e — acesa — línguas de chama orgânicas, fumaça, brasas
   * e luz tremulando conforme a intensidade do combustível.
   */
  private buildCampfireVisual(pl: PlacedStructure): THREE.Group {
    const kind = pl.kind as CampfireKind;
    const grande = kind === 'fogueira_grande';
    const scale = grande ? 1.42 : 1;
    if (!pl.fire) pl.fire = initialCampfire(kind);
    const g = new THREE.Group();
    g.position.set(pl.x, pl.y, pl.z);
    g.rotation.y = pl.rot;

    const stoneMat = new THREE.MeshStandardMaterial({ color: 0x8d8578, flatShading: true, roughness: 1 });
    const stoneCount = grande ? 13 : 9;
    for (let i = 0; i < stoneCount; i++) {
      const a = (i / stoneCount) * Math.PI * 2;
      const stone = new THREE.Mesh(
        new THREE.DodecahedronGeometry((0.16 + ((i * 37) % 10) * 0.008) * scale, 0), stoneMat,
      );
      stone.position.set(Math.cos(a) * 0.64 * scale, 0.09 * scale, Math.sin(a) * 0.64 * scale);
      stone.rotation.set(i * 1.3, i * 2.1, i * 0.7);
      stone.castShadow = true;
      stone.receiveShadow = true;
      g.add(stone);
    }

    // Monte de cinzas no centro: cresce com o que já queimou.
    const ashMesh = new THREE.Mesh(
      new THREE.SphereGeometry(0.42 * scale, 10, 6),
      new THREE.MeshStandardMaterial({ color: 0x989084, flatShading: true, roughness: 1 }),
    );
    ashMesh.scale.set(1, 0.22, 1);
    ashMesh.position.y = 0.03 * scale;
    ashMesh.receiveShadow = true;
    g.add(ashMesh);

    const fuelGroup = new THREE.Group();
    g.add(fuelGroup);

    // Chama em línguas: cones achatados e inclinados, cada um com
    // fase própria — o conjunto dança em vez de girar como peça.
    const flames = new THREE.Group();
    flames.position.y = 0.16 * scale;
    const flameColors = [0xe64a12, 0xf0641e, 0xf5821f, 0xff9a2e, 0xffb03a, 0xffc95e];
    const flameTongues: CampfireVisual['flameTongues'] = [];
    const tongueCount = grande ? 15 : 11;
    for (let i = 0; i < tongueCount; i++) {
      const ring = i === 0 ? 0 : 0.1 + ((i * 29) % 10) * 0.018;
      const angle = (i / tongueCount) * Math.PI * 2 + i * 0.7;
      const height = (i === 0 ? 1.05 : 0.62 + ((i * 41) % 10) * 0.045) * scale;
      const geo = new THREE.ConeGeometry(0.15 * scale, height, 6);
      geo.translate(0, height / 2, 0);
      const mat = new THREE.MeshBasicMaterial({
        color: flameColors[i % flameColors.length],
        transparent: true,
        opacity: i === 0 ? 0.45 : 0.34,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const tongue = new THREE.Mesh(geo, mat);
      tongue.position.set(Math.cos(angle) * ring * scale, 0, Math.sin(angle) * ring * scale);
      tongue.scale.set(1, 1, 0.55);
      tongue.rotation.y = angle;
      tongue.renderOrder = 8;
      flames.add(tongue);
      flameTongues.push({ mesh: tongue, phase: i * 1.73, baseY: 0, baseScale: 1 });
    }
    // Núcleo brilhante rente às brasas.
    const core = new THREE.Mesh(
      new THREE.SphereGeometry(0.3 * scale, 10, 8),
      new THREE.MeshBasicMaterial({
        color: 0xff9a2e, transparent: true, opacity: 0.3,
        blending: THREE.AdditiveBlending, depthWrite: false,
      }),
    );
    core.scale.set(1, 0.55, 1);
    core.position.y = 0.08 * scale;
    core.renderOrder = 8;
    flames.add(core);
    g.add(flames);

    const makePoints = (
      count: number, color: number, size: number, opacity: number, additive: boolean,
    ): { points: THREE.Points; data: Array<{ phase: number; radius: number; speed: number }> } => {
      const positions = new Float32Array(count * 3);
      const data = Array.from({ length: count }, (_, i) => ({
        phase: (i * 0.618) % 1,
        radius: 0.06 + ((i * 31) % 10) * 0.022,
        speed: 0.75 + ((i * 17) % 10) * 0.06,
      }));
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
      const mat = new THREE.PointsMaterial({
        color, size, map: this.particleTexture(), transparent: true, opacity,
        depthWrite: false,
        blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending,
        sizeAttenuation: true,
      });
      const points = new THREE.Points(geo, mat);
      points.frustumCulled = false;
      points.renderOrder = 9;
      return { points, data };
    };
    const smoke = makePoints(grande ? 34 : 24, 0x9aa0a4, grande ? 0.85 : 0.62, 0.34, false);
    const embers = makePoints(grande ? 30 : 20, 0xffa03c, 0.07, 0.95, true);
    g.add(smoke.points, embers.points);

    const light = new THREE.PointLight(0xff9a3c, 0, grande ? 21 : 14, 1.8);
    light.position.y = 1.05 * scale;
    g.add(light);

    // Tripé de churrasco sobre a fogueira: três pernas amarradas
    // no topo, gancho e carne pendurada sobre a chama — a carne
    // muda de cor com o assado e gira ao virar de lado.
    let tripeMeat: THREE.Mesh | null = null;
    let tripeMeatGroup: THREE.Group | null = null;
    if (pl.tripe) {
      const poleMat = new THREE.MeshStandardMaterial({
        color: 0x7a5230, flatShading: true, roughness: 1,
      });
      const apex = new THREE.Vector3(0, 1.32 * scale, 0);
      for (let i = 0; i < 3; i++) {
        const a = (i / 3) * Math.PI * 2 + 0.5;
        const foot = new THREE.Vector3(
          Math.cos(a) * 0.78 * scale, 0, Math.sin(a) * 0.78 * scale,
        );
        const dir = apex.clone().sub(foot);
        const pole = new THREE.Mesh(
          new THREE.CylinderGeometry(0.032 * scale, 0.042 * scale, dir.length(), 6),
          poleMat,
        );
        pole.position.copy(foot).add(apex).multiplyScalar(0.5);
        pole.quaternion.setFromUnitVectors(
          new THREE.Vector3(0, 1, 0), dir.normalize(),
        );
        pole.castShadow = true;
        g.add(pole);
      }
      const lashing = new THREE.Mesh(
        new THREE.TorusGeometry(0.09 * scale, 0.028 * scale, 6, 12),
        new THREE.MeshStandardMaterial({ color: 0xc2a878, flatShading: true, roughness: 1 }),
      );
      lashing.position.copy(apex).y -= 0.06 * scale;
      lashing.rotation.x = Math.PI / 2;
      g.add(lashing);
      if (pl.tripe.meat) {
        tripeMeatGroup = new THREE.Group();
        tripeMeatGroup.position.set(0, apex.y - 0.08 * scale, 0);
        const hook = new THREE.Mesh(
          new THREE.CylinderGeometry(0.012 * scale, 0.012 * scale, 0.34 * scale, 5),
          poleMat,
        );
        hook.position.y = -0.17 * scale;
        tripeMeatGroup.add(hook);
        tripeMeat = new THREE.Mesh(
          new THREE.DodecahedronGeometry(0.17 * scale, 0),
          new THREE.MeshStandardMaterial({
            color: meatColorHex(pl.tripe.meat), flatShading: true, roughness: 0.85,
          }),
        );
        tripeMeat.position.y = -0.52 * scale;
        tripeMeat.scale.set(1.3, 1.05, 1);
        tripeMeat.rotation.set(0.4, pl.tripe.meat.side * Math.PI, 0.2);
        tripeMeat.castShadow = true;
        tripeMeatGroup.add(tripeMeat);
        g.add(tripeMeatGroup);
      }
    }

    const visual: CampfireVisual = {
      group: g, flames, flameTongues,
      smoke: smoke.points, smokeData: smoke.data,
      embers: embers.points, emberData: embers.data,
      light, fuelGroup, ashMesh,
      phase: (pl.x * 1.7 + pl.z * 2.3) % 10,
      fuelSignature: '',
      tripeMeat,
      tripeMeatGroup,
      tripeFlipAngle: pl.tripe?.meat ? pl.tripe.meat.side * Math.PI : 0,
    };
    this.fireVisuals.set(pl, visual);
    this.refreshCampfireFuel(pl, visual);
    return g;
  }

  /** Pilha de combustível/cinzas conforme o estado (só reconstrói ao mudar). */
  private refreshCampfireFuel(pl: PlacedStructure, visual: CampfireVisual): void {
    const kind = pl.kind as CampfireKind;
    const fire = pl.fire!;
    const signature = [
      fire.state,
      fire.fuel.map((l) => `${l.item}:${Math.round(l.remaining / 20)}`).join(','),
      Math.round(fire.ash * 4),
    ].join('|');
    if (signature === visual.fuelSignature) return;
    visual.fuelSignature = signature;
    const scale = kind === 'fogueira_grande' ? 1.42 : 1;
    visual.fuelGroup.clear();

    const total = totalFuelSeconds(fire);
    const totalOriginal = fire.fuel.reduce((sum, l) => sum + l.total, 0);
    const burnedFraction = totalOriginal > 0 ? 1 - total / totalOriginal : 1;
    // Lenha visível conforme a reserva; cinzas sem lenha = tocos carbonizados.
    const logCount = fire.fuel.length === 0
      ? (fire.ash > 0.05 ? 3 : 0)
      : Math.max(2, Math.min(9, Math.round(2 + total / 260)));
    const charColor = new THREE.Color(0x2e2622);
    const woodColor = new THREE.Color(0x7a5230);
    const logColor = woodColor.clone().lerp(charColor, Math.min(0.85, burnedFraction));
    if (fire.state === 'cinzas') logColor.copy(charColor);
    const logMat = new THREE.MeshStandardMaterial({ color: logColor, flatShading: true, roughness: 1 });
    for (let i = 0; i < logCount; i++) {
      const a = (i / Math.max(1, logCount)) * Math.PI * 2 + 0.4;
      const log = new THREE.Mesh(
        new THREE.CylinderGeometry(0.055 * scale, 0.075 * scale, 0.92 * scale, 6), logMat,
      );
      log.position.set(
        Math.cos(a) * 0.13 * scale,
        (0.13 + (i % 3) * 0.055) * scale,
        Math.sin(a) * 0.13 * scale,
      );
      log.rotation.order = 'YXZ';
      log.rotation.y = a + 0.35;
      log.rotation.z = Math.PI / 2 - 0.22;
      log.castShadow = true;
      visual.fuelGroup.add(log);
    }
    // Isca/fibra no meio quando há material leve na pilha.
    const hasTinder = fire.fuel.some((l) => (fuelSpec(l.item)?.tinder ?? 0) >= 0.7);
    if (hasTinder) {
      const nest = new THREE.Mesh(
        new THREE.IcosahedronGeometry(0.17 * scale, 0),
        new THREE.MeshStandardMaterial({ color: 0xc2a878, flatShading: true, roughness: 1 }),
      );
      nest.scale.set(1, 0.55, 1);
      nest.position.y = 0.14 * scale;
      visual.fuelGroup.add(nest);
    }
    // Brasas vivas sob a chama / resto quente ao abafar.
    if (fire.state === 'acesa') {
      const embersBed = new THREE.Mesh(
        new THREE.SphereGeometry(0.3 * scale, 9, 6),
        new THREE.MeshBasicMaterial({ color: 0xff6a26 }),
      );
      embersBed.scale.set(1, 0.3, 1);
      embersBed.position.y = 0.07 * scale;
      visual.fuelGroup.add(embersBed);
    }
    const ashScale = Math.min(1.65, 0.45 + fire.ash * 0.42);
    visual.ashMesh.scale.set(ashScale, 0.16 + Math.min(0.3, fire.ash * 0.08), ashScale);
    visual.ashMesh.visible = fire.ash > 0.03 || fire.state === 'cinzas';
    visual.flames.visible = fire.state === 'acesa';
    visual.smoke.visible = fire.state === 'acesa';
    visual.embers.visible = fire.state === 'acesa';
    if (fire.state !== 'acesa') visual.light.intensity = 0;
  }

  /**
   * Comando físico (v26): roda de timão giratória no barco a
   * motor/navio e cana de leme no barco/jangada, nas medidas
   * de HELM_CONTROLS — as mesmas pegadas que as mãos do avatar
   * seguram. O grupo guardado gira com a direção real em
   * syncHelmVisual; pedestal/eixo ficam parados no casco.
   */
  private buildHelmVisual(pl: PlacedStructure, g: THREE.Group): void {
    if (!isBoatKind(pl.kind)) return;
    const burned = new Set(pl.burnedParts ?? []);
    if (burned.has('conves') || burned.has('plataforma')) return;
    const spec = HELM_CONTROLS[pl.kind];
    const wood = new THREE.MeshStandardMaterial({
      color: pl.kind === 'navio' ? 0x654626 : 0x6e4c28,
      flatShading: true, roughness: 1,
    });
    const dark = new THREE.MeshStandardMaterial({
      color: 0x3a2c20, flatShading: true, roughness: 0.9,
    });
    const add = (
      parent: THREE.Object3D, geo: THREE.BufferGeometry,
      mat: THREE.Material, x: number, y: number, z: number,
    ): THREE.Mesh => {
      const mesh = new THREE.Mesh(geo, mat);
      mesh.position.set(x, y, z);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      parent.add(mesh);
      return mesh;
    };
    if (spec.kind === 'timao') {
      const deckY = BOAT_DECK_SPECS[pl.kind].deckY;
      // Pedestal fixo: coluna e caixa do eixo até o centro.
      add(g, new THREE.BoxGeometry(0.34, spec.center.y - deckY, 0.34),
        wood, 0, (deckY + spec.center.y) / 2, spec.center.z + 0.16);
      const axle = add(g, new THREE.CylinderGeometry(0.055, 0.055, 0.42, 8),
        dark, spec.center.x, spec.center.y, spec.center.z + 0.1);
      axle.rotation.x = Math.PI / 2;
      // Roda: aro, raios com pegas saindo e cubo — gira inteira.
      const wheel = new THREE.Group();
      wheel.name = 'timao-fisico';
      wheel.position.set(spec.center.x, spec.center.y, spec.center.z);
      add(wheel, new THREE.TorusGeometry(spec.radius, 0.045, 7, 24),
        wood, 0, 0, 0);
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2;
        const spoke = add(
          wheel,
          new THREE.CylinderGeometry(0.026, 0.026, spec.radius * 2 + 0.22, 6),
          wood, 0, 0, 0,
        );
        spoke.rotation.z = a + Math.PI / 2;
        for (const end of [-1, 1]) {
          const knob = add(
            wheel, new THREE.SphereGeometry(0.045, 7, 6), dark,
            Math.cos(a) * end * (spec.radius + 0.11),
            Math.sin(a) * end * (spec.radius + 0.11), 0,
          );
          knob.scale.set(1, 1, 1.35);
        }
      }
      const hub = add(wheel, new THREE.CylinderGeometry(0.1, 0.1, 0.16, 10),
        dark, 0, 0, 0);
      hub.rotation.x = Math.PI / 2;
      g.add(wheel);
      this.helmVisuals.set(pl, wheel);
    } else {
      // Eixo vertical na popa + pá do leme atrás dele (fixos
      // no referencial da cana: giram juntos, como leme real).
      const tiller = new THREE.Group();
      tiller.name = 'cana-de-leme';
      tiller.position.set(spec.pivot.x, spec.pivot.y, spec.pivot.z);
      const post = add(
        g, new THREE.CylinderGeometry(0.055, 0.07, spec.pivot.y, 8),
        dark, spec.pivot.x, spec.pivot.y / 2, spec.pivot.z,
      );
      post.castShadow = true;
      const dz = spec.grip.z - spec.pivot.z;
      const dy = spec.grip.y - spec.pivot.y;
      const length = Math.hypot(dz, dy);
      const arm = add(
        tiller, new THREE.CylinderGeometry(0.035, 0.045, length, 7),
        wood, 0, dy / 2, dz / 2,
      );
      arm.rotation.x = Math.atan2(dz, dy);
      // Travessa na ponta: as duas mãos, uma de cada lado.
      const bar = add(
        tiller,
        new THREE.CylinderGeometry(0.032, 0.032, spec.gripHalfWidth * 2 + 0.14, 7),
        wood, 0, dy, dz,
      );
      bar.rotation.z = Math.PI / 2;
      for (const end of [-1, 1]) {
        add(tiller, new THREE.SphereGeometry(0.045, 7, 6), dark,
          end * spec.gripHalfWidth, dy, dz);
      }
      // Pá do leme atrás do eixo, entrando na água.
      add(tiller, new THREE.BoxGeometry(0.07, 0.85, 0.55),
        wood, 0, -0.42, -0.34);
      g.add(tiller);
      this.helmVisuals.set(pl, tiller);
    }
    this.syncHelmVisual(pl);
  }

  private rebuildPlaced(): void {
    this.placedGroup.clear();
    this.fireVisuals.clear();
    this.placedFlames.clear();
    this.placedGroups.clear();
    this.anchorVisuals.clear();
    this.shipGaugeFills.clear();
    this.shipAlarmVisuals.clear();
    this.shipSailVisuals.clear();
    this.importedShipVisuals.clear();
    this.helmVisuals.clear();
    this.placedBillboards.clear();
    const woodMat = new THREE.MeshStandardMaterial({ color: 0x7a5230, flatShading: true, roughness: 1 });
    const leafMat = new THREE.MeshStandardMaterial({ color: 0x557f3a, flatShading: true, roughness: 1 });
    const stoneMat = new THREE.MeshStandardMaterial({ color: 0x8d8578, flatShading: true, roughness: 1 });
    // Marca de queimadura (v12): a madeira escurece conforme a
    // parte queimou e continua assim depois do fogo apagado.
    const scorched = (hex: number, mark: number): number =>
      new THREE.Color(hex).lerp(
        new THREE.Color(0x17110d), Math.min(1, mark) * 0.84,
      ).getHex();
    const burnMark = (pl: PlacedStructure, part: BoatBurnPart): number =>
      (pl.burnedParts ?? []).includes(part)
        ? 1 : (pl.boat?.sinking?.burnMarks[part] ?? 0);
    for (const pl of this.placed) {
      if (isCampfireKind(pl.kind)) {
        const fireGroup = this.buildCampfireVisual(pl);
        this.placedGroups.set(pl, fireGroup);
        this.placedGroup.add(fireGroup);
        this.applyPlacedPose(pl);
        continue;
      }
      const g = new THREE.Group();
      g.position.set(pl.x, pl.y, pl.z);
      g.rotation.y = pl.rot;
      if (pl.kind === 'lampiao') {
        // Lampião no chão ou pendurado: base, cuba, armação,
        // chama protegida e luz estável própria.
        const base = new THREE.Mesh(
          new THREE.CylinderGeometry(0.16, 0.2, 0.09, 9), stoneMat,
        );
        base.position.y = 0.05;
        base.castShadow = true;
        g.add(base);
        const bowl = new THREE.Mesh(
          new THREE.CylinderGeometry(0.15, 0.08, 0.12, 9),
          new THREE.MeshStandardMaterial({ color: 0xf2c9b8, flatShading: true, roughness: 0.65 }),
        );
        bowl.position.y = 0.15;
        g.add(bowl);
        for (let i = 0; i < 4; i++) {
          const a = (i / 4) * Math.PI * 2 + 0.4;
          const post = new THREE.Mesh(
            new THREE.CylinderGeometry(0.02, 0.02, 0.55, 5), woodMat,
          );
          post.position.set(Math.cos(a) * 0.15, 0.36, Math.sin(a) * 0.15);
          post.castShadow = true;
          g.add(post);
        }
        const ringTop = new THREE.Mesh(
          new THREE.TorusGeometry(0.155, 0.02, 5, 14), woodMat,
        );
        ringTop.rotation.x = Math.PI / 2;
        ringTop.position.y = 0.64;
        g.add(ringTop);
        const handle = new THREE.Mesh(
          new THREE.TorusGeometry(0.12, 0.018, 5, 12, Math.PI), woodMat,
        );
        handle.position.y = 0.64;
        g.add(handle);
        const flame = new THREE.Mesh(
          new THREE.ConeGeometry(0.055, 0.22, 8),
          new THREE.MeshBasicMaterial({ color: 0xffc46a, transparent: true, opacity: 0.95 }),
        );
        flame.position.y = 0.32;
        flame.visible = pl.lamp?.tool.lit === true;
        g.add(flame);
        const light = new THREE.PointLight(0xffb45e, flame.visible ? 14 : 0, 15, 1.7);
        light.position.y = 0.45;
        g.add(light);
        this.placedFlames.set(pl, { flame, light });
      } else if (pl.kind === 'barco') {
        // Barco a remo (v8): casco loftado com proa levantada
        // e afilada, espelho de popa, borda seguindo a sheer,
        // fundo interno e banco. Eixo local Z, proa em +Z.
        const hullMat = new THREE.MeshStandardMaterial({
          color: scorched(0xa97c4c, burnMark(pl, 'casco')),
          flatShading: true, roughness: 1,
          vertexColors: true, side: THREE.DoubleSide,
        });
        const darkMat = new THREE.MeshStandardMaterial({
          color: scorched(0x6e4c28, burnMark(pl, 'conves')),
          flatShading: true, roughness: 1,
        });
        if (!(pl.burnedParts ?? []).includes('casco')) {
          g.add(buildHullGroup({
            length: 5.0, halfBeam: 0.88, depth: 0.34,
            sheerMid: 0.52, sheerBow: 0.8, sheerStern: 0.64,
            railRadius: 0.045,
          }, hullMat, darkMat));
          const floor = new THREE.Mesh(
            new THREE.BoxGeometry(1.05, 0.07, 3.5), darkMat,
          );
          floor.position.set(0, 0.16, -0.15);
          floor.receiveShadow = true;
          g.add(floor);
          for (const bz of [0.75, -1.45]) {
            const bench = new THREE.Mesh(
              new THREE.BoxGeometry(1.3, 0.08, 0.34), darkMat,
            );
            bench.position.set(0, 0.44, bz);
            bench.castShadow = true;
            g.add(bench);
          }
        }
        const deckBurned = (pl.burnedParts ?? []).includes('conves');
        const seat = new THREE.Mesh(
          new THREE.BoxGeometry(1.35, 0.09, 0.42), darkMat,
        );
        seat.position.set(0, 0.42, -0.55);
        seat.castShadow = true;
        if (!deckBurned) g.add(seat);
        const oar = new THREE.Mesh(
          new THREE.CylinderGeometry(0.03, 0.035, 2.1, 6), woodMat,
        );
        oar.position.set(0.55, 0.5, -0.2);
        oar.rotation.set(0.5, 0.3, 1.15);
        if (!deckBurned) g.add(oar);
        const blade = new THREE.Mesh(
          new THREE.BoxGeometry(0.16, 0.05, 0.55), darkMat,
        );
        blade.position.set(1.28, 0.22, 0.28);
        blade.rotation.set(0.4, 0.3, 0.4);
        if (!deckBurned) g.add(blade);
      } else if (pl.kind === 'jangada' || pl.kind === 'barco_motor') {
        // Veículos de projeto (v13): jangada de plataforma com
        // mastros e vela de tecido; barco a motor de casco maior
        // com caldeira, chaminé e hélice. Eixo local Z, proa +Z.
        const hullMat = new THREE.MeshStandardMaterial({
          color: scorched(
            0xa97c4c,
            burnMark(pl, pl.kind === 'jangada' ? 'plataforma' : 'casco'),
          ),
          flatShading: true, roughness: 1,
        });
        const darkMat = new THREE.MeshStandardMaterial({
          color: scorched(
            0x6e4c28,
            burnMark(pl, pl.kind === 'jangada' ? 'mastro' : 'cabine'),
          ),
          flatShading: true, roughness: 1,
        });
        const metalMat = new THREE.MeshStandardMaterial({
          color: 0x7d766c, flatShading: true, roughness: 0.55, metalness: 0.35,
        });
        if (pl.kind === 'jangada') {
          for (let i = -3; i <= 3; i++) {
            const log = new THREE.Mesh(
              new THREE.CylinderGeometry(0.17, 0.17, 5.4 - Math.abs(i) * 0.35, 8),
              i % 2 === 0 ? hullMat : darkMat,
            );
            log.rotation.x = Math.PI / 2;
            log.position.set(i * 0.36, 0.16, 0);
            log.castShadow = true;
            log.receiveShadow = true;
            g.add(log);
            // Proa da jangada (v8): pontas dos troncos
            // curvadas para cima, mais no meio — corta a onda
            // em vez de bater de frente; popa sobe só um pouco.
            const logLen = 5.4 - Math.abs(i) * 0.35;
            const bowTip = new THREE.Mesh(
              new THREE.CylinderGeometry(0.1, 0.17, 1.05, 8),
              i % 2 === 0 ? hullMat : darkMat,
            );
            bowTip.rotation.x = Math.PI / 2 - 0.62 + Math.abs(i) * 0.05;
            bowTip.position.set(
              i * 0.36, 0.42 - Math.abs(i) * 0.03, logLen / 2 + 0.28,
            );
            bowTip.castShadow = true;
            g.add(bowTip);
            const sternTip = new THREE.Mesh(
              new THREE.CylinderGeometry(0.12, 0.17, 0.7, 8),
              i % 2 === 0 ? hullMat : darkMat,
            );
            sternTip.rotation.x = Math.PI / 2 + 0.34;
            sternTip.position.set(i * 0.36, 0.3, -logLen / 2 - 0.18);
            sternTip.castShadow = true;
            g.add(sternTip);
          }
          for (const t of [-1.9, 0, 1.9]) {
            const lash = new THREE.Mesh(
              new THREE.BoxGeometry(2.7, 0.09, 0.22), darkMat,
            );
            lash.position.set(0, 0.36, t);
            lash.castShadow = true;
            g.add(lash);
          }
          for (const [mz, mh] of [[0.7, 3.4], [-1.5, 2.4]] as const) {
            // Vela/mastro consumidos pelo fogo somem (v9).
            if ((pl.burnedParts ?? []).includes('mastro')) break;
            const mast = new THREE.Mesh(
              new THREE.CylinderGeometry(0.05, 0.07, mh, 7), darkMat,
            );
            mast.position.set(0, 0.3 + mh / 2, mz);
            mast.castShadow = true;
            g.add(mast);
            const yard = new THREE.Mesh(
              new THREE.CylinderGeometry(0.035, 0.035, mh * 0.62, 6), darkMat,
            );
            yard.rotation.z = Math.PI / 2;
            yard.position.set(0, 0.3 + mh * 0.88, mz);
            g.add(yard);
            const sailGeo = new THREE.BufferGeometry();
            const w = mh * 0.3;
            const top = 0.3 + mh * 0.86;
            const bottom = 0.3 + mh * 0.3;
            sailGeo.setAttribute('position', new THREE.BufferAttribute(
              new Float32Array([
                -w, top, mz, w, top, mz, w * 0.82, bottom, mz + 0.24,
                -w, top, mz, w * 0.82, bottom, mz + 0.24, -w * 0.82, bottom, mz + 0.24,
              ]), 3,
            ));
            sailGeo.computeVertexNormals();
            const sail = new THREE.Mesh(sailGeo, new THREE.MeshStandardMaterial({
              color: scorched(0xefe3c2, burnMark(pl, 'vela')),
              flatShading: true, roughness: 1,
              side: THREE.DoubleSide,
            }));
            sail.castShadow = true;
            if (!(pl.burnedParts ?? []).includes('vela')) g.add(sail);
          }
          const seat = new THREE.Mesh(
            new THREE.BoxGeometry(1.5, 0.1, 0.45), darkMat,
          );
          seat.position.set(0, 0.45, -0.7);
          seat.castShadow = true;
          g.add(seat);
        } else {
          // Barco a motor (v8): casco loftado maior, proa
          // levantada cortando a água, espelho de popa para a
          // hélice, convés interno, cabine, caldeira e chaminé.
          hullMat.vertexColors = true;
          hullMat.side = THREE.DoubleSide;
          if (!(pl.burnedParts ?? []).includes('casco')) {
            g.add(buildHullGroup({
              length: 6.8, halfBeam: 1.2, depth: 0.44,
              sheerMid: 0.68, sheerBow: 1.0, sheerStern: 0.82,
              railRadius: 0.055,
            }, hullMat, darkMat));
            const deckFloor = new THREE.Mesh(
              new THREE.BoxGeometry(1.85, 0.09, 5.2), darkMat,
            );
            deckFloor.position.set(0, 0.3, -0.2);
            deckFloor.receiveShadow = true;
            g.add(deckFloor);
            const bowDeck = new THREE.Mesh(
              new THREE.CylinderGeometry(0.02, 0.72, 1.5, 4), hullMat,
            );
            bowDeck.rotation.set(Math.PI / 2, Math.PI / 4, 0);
            bowDeck.scale.set(1, 1, 0.16);
            bowDeck.position.set(0, 0.82, 2.55);
            bowDeck.castShadow = true;
            g.add(bowDeck);
          }
          // Cabine baixa e para a proa (v4): o leme em pé atrás
          // dela enxerga por cima do teto até a proa/horizonte,
          // e sobra passagem lateral pelo convés.
          const cabin = new THREE.Mesh(
            new THREE.BoxGeometry(
              MOTOR_CABIN.width, MOTOR_CABIN.height, MOTOR_CABIN.depth,
            ), darkMat,
          );
          cabin.position.set(0, MOTOR_CABIN.centerY, MOTOR_CABIN.centerZ);
          cabin.castShadow = true;
          if (!(pl.burnedParts ?? []).includes('cabine')) g.add(cabin);
          const cabinRoof = new THREE.Mesh(
            new THREE.BoxGeometry(
              MOTOR_CABIN.roofWidth, 0.1, MOTOR_CABIN.roofDepth,
            ), hullMat,
          );
          cabinRoof.position.set(0, MOTOR_CABIN.roofY, MOTOR_CABIN.centerZ);
          cabinRoof.castShadow = true;
          if (!(pl.burnedParts ?? []).includes('cabine')) g.add(cabinRoof);
          const boiler = new THREE.Mesh(
            new THREE.CylinderGeometry(0.42, 0.46, 1.05, 12), metalMat,
          );
          boiler.position.set(0, 0.85, -1.65);
          boiler.castShadow = true;
          g.add(boiler);
          const stack = new THREE.Mesh(
            new THREE.CylinderGeometry(0.13, 0.17, 1.15, 9), metalMat,
          );
          stack.position.set(0, 1.85, -1.65);
          stack.castShadow = true;
          g.add(stack);
          const firebox = new THREE.Mesh(
            new THREE.BoxGeometry(0.55, 0.4, 0.12),
            new THREE.MeshStandardMaterial({
              color: 0x3a2c20, flatShading: true, roughness: 1,
              emissive: (pl.boat?.fuel ?? 0) > 0 ? 0x903c08 : 0x000000,
              emissiveIntensity: 0.8,
            }),
          );
          firebox.position.set(0, 0.55, -1.16);
          g.add(firebox);
          const shaft = new THREE.Mesh(
            new THREE.CylinderGeometry(0.045, 0.045, 1.1, 7), metalMat,
          );
          shaft.rotation.x = Math.PI / 2;
          shaft.position.set(0, 0.12, -3.15);
          g.add(shaft);
          for (let i = 0; i < 3; i++) {
            const blade = new THREE.Mesh(
              new THREE.BoxGeometry(0.1, 0.62, 0.04), metalMat,
            );
            blade.position.set(0, 0.12, -3.68);
            blade.rotation.z = (i / 3) * Math.PI * 2;
            blade.rotation.y = 0.5;
            g.add(blade);
          }
          // Banco do leme atrás da cabine; quem pilota fica em
          // pé nele/atrás dele, olho acima do teto (v4).
          const seat = new THREE.Mesh(
            new THREE.BoxGeometry(1.6, 0.1, 0.45), darkMat,
          );
          seat.position.set(0, 0.55, -0.95);
          seat.castShadow = true;
          if (!(pl.burnedParts ?? []).includes('conves')) g.add(seat);
        }
      } else if (pl.kind === 'navio') {
        // Navio da vila pilotável (v3): mesmo casco grande do
        // porto, agora em coordenadas locais — convés andável,
        // cabine atrás, timão à frente dela, mastro/vela
        // enrolada, chaminé e tanque lateral com medidor e
        // válvula. Tudo acompanha o casco (onda, rumo, fogo).
        const side = shipTankSide(pl.shipIndex ?? 0);
        const burned = new Set(pl.burnedParts ?? []);
        // v26: os dois cascos são o modelo importado (Kenney
        // CC0) duplicado; convés/timão/tanque/alarme seguem os
        // do jogo, nas mesmas medidas e recursos. O visual
        // anterior só aparece se o GLB falhar (reserva).
        const imported = !this.importedShipFailed.has(pl);
        const hullMat = new THREE.MeshStandardMaterial({
          color: scorched(0x7a4a26, burnMark(pl, 'casco')),
          flatShading: true, roughness: 1,
        });
        const deckMat = new THREE.MeshStandardMaterial({
          color: scorched(0xb08a58, burnMark(pl, 'conves')),
          flatShading: true, roughness: 1, vertexColors: true,
          side: THREE.DoubleSide,
        });
        const cabinMat = new THREE.MeshStandardMaterial({
          color: scorched(0xd9b98c, burnMark(pl, 'cabine')),
          flatShading: true, roughness: 1,
        });
        const roofMat = new THREE.MeshStandardMaterial({
          color: scorched(0x8a3b2e, burnMark(pl, 'cabine')),
          flatShading: true, roughness: 1,
        });
        const mastMat = new THREE.MeshStandardMaterial({
          color: scorched(0x654626, burnMark(pl, 'mastro')),
          flatShading: true, roughness: 1,
        });
        const sailMat = new THREE.MeshStandardMaterial({
          color: scorched(0x3a6e8a, burnMark(pl, 'vela')),
          flatShading: true, roughness: 1, side: THREE.DoubleSide,
        });
        const metalMat = new THREE.MeshStandardMaterial({
          color: scorched(0x9aa4ac, burnMark(pl, 'tanque')),
          flatShading: true, roughness: 0.5, metalness: 0.4,
        });
        const darkMat = new THREE.MeshStandardMaterial({
          color: 0x2c3844, flatShading: true, roughness: 0.6,
        });
        const addBox = (
          mat: THREE.Material, w: number, h: number, d: number,
          x: number, y: number, z: number, part?: BoatBurnPart,
        ): THREE.Mesh => {
          const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
          mesh.position.set(x, y, z);
          mesh.castShadow = true;
          mesh.receiveShadow = true;
          if (!part || !burned.has(part)) g.add(mesh);
          return mesh;
        };
        const deckY = BOAT_DECK_SPECS.navio.deckY;
        // Casco loftado (v8): proa alta e afilada com roda de
        // proa, borda subindo nas pontas, espelho de popa,
        // cinta lateral e faixas de tábua — navio de verdade.
        hullMat.vertexColors = true;
        hullMat.side = THREE.DoubleSide;
        if (imported && !burned.has('casco')) {
          void buildImportedShip().then((visual) => {
            if (!visual) {
              // GLB falhou: reconstrói este casco com o visual
              // de reserva inteiro — nunca navio invisível ou
              // sem cabine/mastro/vela/tanque.
              if (!this.importedShipFailed.has(pl)) {
                this.importedShipFailed.add(pl);
                this.rebuildPlaced();
              }
              return;
            }
            if (burned.has('vela') || burned.has('mastro')) {
              for (const sail of visual.sails) sail.node.visible = false;
            }
            this.importedShipVisuals.set(pl, visual);
            g.add(visual.group);
          });
        }
        if (!imported && !burned.has('casco')) {
          g.add(buildHullGroup({
            ...SHIP_HULL_PROFILE, railRadius: 0.09,
          }, hullMat, mastMat));
          // Postes da amurada seguindo a borda real do casco
          // em cada ponto (v9): na proa eles entram junto com
          // o afilamento, sem flutuar fora do navio.
          for (const sx of [-1, 1]) {
            for (const pz of [-6.6, -5.2, -3.6, -1.8, 0, 1.8, 3.6, 5.0, 6.1]) {
              const edge = shipDeckHalfWidthAt(pz, deckY);
              if (edge < 0.3) continue;
              const sheer = shipHullSectionAt(pz).sheer;
              addBox(mastMat, 0.12, 0.34, 0.12,
                sx * (edge - 0.02), sheer - 0.1, pz, 'casco');
            }
          }
        }
        // Convés andável moldado pelo casco (v9): chega à
        // popa e afila na proa, sem faltar nem vazar.
        if (!burned.has('conves')) g.add(buildShipDeckGroup(deckY, deckMat));
        // Cabine atrás do leme, com janelas e telhado (no
        // importado, a cabine é a do modelo).
        if (!imported) {
          addBox(cabinMat, 2.9, 1.9, 3.4, 0, deckY + 0.95, -3.4, 'cabine');
          addBox(roofMat, 3.25, 0.22, 3.8, 0, deckY + 2.02, -3.4, 'cabine');
          for (const sx of [-1, 1]) {
            for (const wz of [-4.35, -3.4, -2.45]) {
              addBox(darkMat, 0.06, 0.62, 0.62, sx * 1.47, deckY + 1.2, wz, 'cabine');
            }
          }
          addBox(darkMat, 0.72, 1.45, 0.07, 0, deckY + 0.74, -1.68, 'cabine');
        }
        // Timão físico giratório (v26): buildHelmVisual, nas
        // medidas de HELM_CONTROLS — o lugar de quem pilota
        // (z −1,35) fica livre para desembarcar.
        // Mastro, verga e vela enrolada; luz do alarme no topo.
        const mast = new THREE.Mesh(
          new THREE.CylinderGeometry(0.09, 0.14, 6.4, 8), mastMat,
        );
        mast.position.set(0, deckY + 3.2, 1.6);
        mast.castShadow = true;
        if (!imported && !burned.has('mastro')) g.add(mast);
        const yard = new THREE.Mesh(
          new THREE.CylinderGeometry(0.05, 0.05, 4.4, 7), mastMat,
        );
        yard.rotation.z = Math.PI / 2;
        yard.position.set(0, deckY + 5.5, 1.6);
        if (!imported && !burned.has('mastro')) g.add(yard);
        const furled = new THREE.Mesh(
          new THREE.CylinderGeometry(0.17, 0.17, 4.1, 8), sailMat,
        );
        furled.rotation.z = Math.PI / 2;
        furled.position.set(0, deckY + 5.28, 1.6);
        furled.castShadow = true;
        if (!imported && !burned.has('vela') && !burned.has('mastro')) g.add(furled);
        // Pano desenrolado (v8): nasce preso na verga e desce
        // conforme amount; syncShipSailVisual enche/murcha o
        // tecido conforme o vento real do clima.
        const clothGeo = new THREE.PlaneGeometry(4.0, 3.15, 16, 10);
        clothGeo.translate(0, -1.575, 0);
        const cloth = new THREE.Mesh(clothGeo, sailMat);
        cloth.position.set(0, deckY + 5.42, 1.6);
        cloth.castShadow = true;
        cloth.visible = false;
        if (!imported && !burned.has('vela') && !burned.has('mastro')) g.add(cloth);
        if (!imported) this.shipSailVisuals.set(pl, {
          cloth,
          furled,
          base: new Float32Array(
            (clothGeo.getAttribute('position') as THREE.BufferAttribute)
              .array as Float32Array,
          ),
        });
        const alarmLamp = new THREE.Mesh(
          new THREE.SphereGeometry(0.17, 10, 8),
          new THREE.MeshStandardMaterial({
            color: 0x7a1f16, emissive: 0xff2a18, emissiveIntensity: 0,
            flatShading: true, roughness: 0.5,
          }),
        );
        alarmLamp.position.set(0, imported ? 8.55 : deckY + 6.62, imported ? -0.42 : 1.6);
        g.add(alarmLamp);
        const alarmLight = new THREE.PointLight(0xff3a24, 0, 34, 1.6);
        alarmLight.position.copy(alarmLamp.position);
        alarmLight.visible = false;
        g.add(alarmLight);
        this.shipAlarmVisuals.set(pl, { lamp: alarmLamp, light: alarmLight });
        // Chaminé do motor, do lado oposto ao tanque.
        const stack = new THREE.Mesh(
          new THREE.CylinderGeometry(0.3, 0.38, 2.5, 10), metalMat,
        );
        stack.position.set(-side * 1.1, deckY + 1.25, -0.6);
        stack.castShadow = true;
        g.add(stack);
        const stackCap = new THREE.Mesh(
          new THREE.CylinderGeometry(0.42, 0.42, 0.16, 10), darkMat,
        );
        stackCap.position.set(-side * 1.1, deckY + 2.56, -0.6);
        g.add(stackCap);
        // Caixas e barril assentados no convés, dentro da
        // borda moldada (v9) — antes vazavam pela proa afilada.
        const crateMat = new THREE.MeshStandardMaterial({
          color: scorched(0x9a7648, burnMark(pl, 'conves')),
          flatShading: true, roughness: 1,
        });
        addBox(crateMat, 0.92, 0.92, 0.92,
          -side * SHIP_DECK_ITEMS.crate.x, deckY + 0.46,
          SHIP_DECK_ITEMS.crate.z, 'conves');
        addBox(mastMat, 0.7, 0.7, 0.7,
          -side * SHIP_DECK_ITEMS.crate.x, deckY + 1.27,
          SHIP_DECK_ITEMS.crate.z - 0.05, 'conves');
        const barrel = new THREE.Mesh(
          new THREE.CylinderGeometry(
            SHIP_DECK_ITEMS.barrel.radius,
            SHIP_DECK_ITEMS.barrel.radius, 0.9, 10),
          mastMat,
        );
        barrel.position.set(
          side * SHIP_DECK_ITEMS.barrel.x, deckY + 0.45,
          SHIP_DECK_ITEMS.barrel.z);
        barrel.castShadow = true;
        if (!burned.has('conves')) g.add(barrel);
        // Tanque assentado sobre o convés, dentro do casco
        // (v9): base no chão moldado, medidor e válvula na
        // face voltada ao píer, sem flutuar ao lado do navio.
        const tankX = side * SHIP_DECK_ITEMS.tank.x;
        const tankMesh = new THREE.Mesh(
          new THREE.CylinderGeometry(
            SHIP_DECK_ITEMS.tank.radius,
            SHIP_DECK_ITEMS.tank.radius, 1.72, 14),
          metalMat,
        );
        tankMesh.position.set(tankX, deckY + 0.92, SHIP_DECK_ITEMS.tank.z);
        tankMesh.castShadow = true;
        tankMesh.receiveShadow = true;
        if (!burned.has('tanque')) g.add(tankMesh);
        const tankTop = new THREE.Mesh(
          new THREE.CylinderGeometry(0.78, 0.78, 0.14, 14), darkMat,
        );
        tankTop.position.set(tankX, deckY + 1.85, SHIP_DECK_ITEMS.tank.z);
        if (!burned.has('tanque')) g.add(tankTop);
        const tankBase = new THREE.Mesh(
          new THREE.CylinderGeometry(0.78, 0.78, 0.14, 14), darkMat,
        );
        tankBase.position.set(tankX, deckY + 0.07, SHIP_DECK_ITEMS.tank.z);
        if (!burned.has('tanque')) g.add(tankBase);
        // Medidor na face externa: tubo fixo + nível que sobe.
        const gaugeTube = new THREE.Mesh(
          new THREE.CylinderGeometry(0.085, 0.085, 1.5, 8),
          new THREE.MeshStandardMaterial({
            color: 0xcfe4ec, transparent: true, opacity: 0.45,
            flatShading: true, roughness: 0.3,
          }),
        );
        gaugeTube.position.set(side * 1.8, deckY + 0.92, 0.48);
        if (!burned.has('tanque')) g.add(gaugeTube);
        const gaugeFill = new THREE.Mesh(
          new THREE.CylinderGeometry(0.058, 0.058, 1.42, 8),
          new THREE.MeshStandardMaterial({
            color: 0xd88a2e, emissive: 0x6e3c08, emissiveIntensity: 0.55,
            flatShading: true, roughness: 0.45,
          }),
        );
        gaugeFill.position.set(side * 1.8, deckY + 0.92, 0.48);
        if (!burned.has('tanque')) g.add(gaugeFill);
        this.shipGaugeFills.set(pl, gaugeFill);
        // Válvula com roda e mangueira curta enrolada no tanque.
        const valve = new THREE.Mesh(
          new THREE.TorusGeometry(0.24, 0.045, 7, 16),
          new THREE.MeshStandardMaterial({
            color: 0xa83a2a, flatShading: true, roughness: 0.6,
          }),
        );
        valve.position.set(side * 1.82, deckY + 0.55, -0.42);
        valve.rotation.y = Math.PI / 2;
        if (!burned.has('tanque')) g.add(valve);
        const hose = new THREE.Mesh(
          new THREE.CylinderGeometry(0.055, 0.055, 1.15, 7), darkMat,
        );
        hose.position.set(side * 1.76, deckY + 0.28, -0.42);
        hose.rotation.z = side * 0.32;
        if (!burned.has('tanque')) g.add(hose);
        // Hélice e leme atrás, debaixo d'água.
        const shaft = new THREE.Mesh(
          new THREE.CylinderGeometry(0.06, 0.06, 1.2, 7), metalMat,
        );
        shaft.rotation.x = Math.PI / 2;
        shaft.position.set(0, 0.05, -7.15);
        g.add(shaft);
        for (let i = 0; i < 3; i++) {
          const blade = new THREE.Mesh(
            new THREE.BoxGeometry(0.14, 0.95, 0.05), metalMat,
          );
          blade.position.set(0, 0.05, -7.72);
          blade.rotation.z = (i / 3) * Math.PI * 2;
          blade.rotation.y = 0.5;
          g.add(blade);
        }
        addBox(mastMat, 0.12, 1.0, 0.7, 0, 0.05, -7.95, 'casco');
      } else if (pl.kind === 'prensa_papel') {
        // Prensa de papel: pés, duas pranchas, pedra de peso e o
        // estado visível — fibra macerada, pasta molhada ou folha.
        const press = pl.press ?? initialPaperPress();
        const topMat = new THREE.MeshStandardMaterial({
          color: 0xa97c4c, flatShading: true, roughness: 1,
        });
        for (const sx of [-1, 1]) {
          for (const sz of [-1, 1]) {
            const leg = new THREE.Mesh(
              new THREE.BoxGeometry(0.13, 0.72, 0.13), woodMat,
            );
            leg.position.set(sx * 0.72, 0.36, sz * 0.42);
            leg.castShadow = true;
            g.add(leg);
          }
        }
        const lower = new THREE.Mesh(
          new THREE.BoxGeometry(1.75, 0.1, 1.05), topMat,
        );
        lower.position.y = 0.72;
        lower.castShadow = true;
        lower.receiveShadow = true;
        g.add(lower);
        const pressing = press.pressing !== null;
        const upper = new THREE.Mesh(
          new THREE.BoxGeometry(1.6, 0.1, 0.95), topMat,
        );
        upper.position.y = pressing ? 0.86 : 1.06;
        upper.castShadow = true;
        g.add(upper);
        for (const sx of [-1, 1]) {
          const post = new THREE.Mesh(
            new THREE.BoxGeometry(0.09, 0.62, 0.09), woodMat,
          );
          post.position.set(sx * 0.78, 0.98, 0);
          post.castShadow = true;
          g.add(post);
        }
        const weight = new THREE.Mesh(
          new THREE.DodecahedronGeometry(0.34, 0), stoneMat,
        );
        weight.position.set(0, pressing ? 1.16 : 1.36, 0);
        weight.scale.y = 0.78;
        weight.castShadow = true;
        g.add(weight);
        if (press.fiber > 0 && !pressing) {
          const pulp = new THREE.Mesh(
            new THREE.CylinderGeometry(0.42, 0.5, 0.1 + press.fiber * 0.018, 10),
            new THREE.MeshStandardMaterial({
              color: press.water > 0 ? 0x9db38a : 0xc9d6a8,
              flatShading: true, roughness: 1,
            }),
          );
          pulp.position.y = 0.82;
          pulp.castShadow = true;
          g.add(pulp);
        }
        if (press.ready > 0) {
          for (let i = 0; i < Math.min(4, press.ready); i++) {
            const sheet = new THREE.Mesh(
              new THREE.BoxGeometry(0.72, 0.018, 0.52),
              new THREE.MeshStandardMaterial({
                color: 0xf4ead2, flatShading: true, roughness: 0.9,
              }),
            );
            sheet.position.set(0.32, 0.79 + i * 0.022, 0.18);
            sheet.rotation.y = i * 0.12;
            sheet.castShadow = true;
            g.add(sheet);
          }
        }
      } else if (pl.kind === 'destilador') {
        // Destilador primitivo (Camada 7): fornalha de pedra,
        // cuba de metal sobre pés de madeira, serpentina que
        // desce para o recipiente — e o estado visível: resina
        // na cuba, chama/bolhas destilando, recipiente cheio.
        const d = pl.distiller ?? initialDistiller();
        const metalMat = new THREE.MeshStandardMaterial({
          color: 0x9aa4ac, flatShading: true, roughness: 0.55,
          metalness: 0.35,
        });
        const resinMat = new THREE.MeshStandardMaterial({
          color: 0xd88a2e, flatShading: true, roughness: 0.45,
          emissive: 0x5e3205, emissiveIntensity: 0.4,
        });
        for (const sx of [-1, 1]) {
          for (const sz of [-1, 1]) {
            const leg = new THREE.Mesh(
              new THREE.BoxGeometry(0.13, 0.78, 0.13), woodMat,
            );
            leg.position.set(sx * 0.62, 0.39, sz * 0.4);
            leg.castShadow = true;
            g.add(leg);
          }
        }
        // Fornalha de pedra embaixo da cuba, boca para a frente.
        for (const [fx, fz] of [[-0.45, 0], [0.45, 0], [0, -0.42]] as const) {
          const stone = new THREE.Mesh(
            new THREE.DodecahedronGeometry(0.34, 0), stoneMat,
          );
          stone.position.set(fx, 0.24, fz);
          stone.scale.y = 0.8;
          stone.castShadow = true;
          g.add(stone);
        }
        const mouth = new THREE.Mesh(
          new THREE.BoxGeometry(0.5, 0.34, 0.1),
          new THREE.MeshStandardMaterial({
            color: 0x241a12, flatShading: true, roughness: 1,
          }),
        );
        mouth.position.set(0, 0.24, 0.44);
        g.add(mouth);
        const distilling = d.distilling !== null;
        if (distilling) {
          const flame = new THREE.Mesh(
            new THREE.ConeGeometry(0.19, 0.42, 7),
            new THREE.MeshStandardMaterial({
              color: 0xe87a2e, emissive: 0xb34d08,
              emissiveIntensity: 1.6, flatShading: true,
            }),
          );
          flame.position.set(0, 0.3, 0.4);
          g.add(flame);
          const light = new THREE.PointLight(0xff8a3a, 5, 7, 1.8);
          light.position.set(0, 0.55, 0.55);
          g.add(light);
        } else if (d.heat > 0) {
          for (let i = 0; i < Math.min(3, d.heat); i++) {
            const log = new THREE.Mesh(
              new THREE.CylinderGeometry(0.05, 0.05, 0.55, 7), woodMat,
            );
            log.rotation.z = Math.PI / 2;
            log.rotation.y = i * 0.5;
            log.position.set(0, 0.16 + i * 0.07, 0.42);
            log.castShadow = true;
            g.add(log);
          }
        }
        // Cuba de metal com tampa cônica.
        const vat = new THREE.Mesh(
          new THREE.CylinderGeometry(0.52, 0.44, 0.62, 12), metalMat,
        );
        vat.position.y = 1.02;
        vat.castShadow = true;
        vat.receiveShadow = true;
        g.add(vat);
        const lid = new THREE.Mesh(
          new THREE.ConeGeometry(0.5, 0.34, 12), metalMat,
        );
        lid.position.y = 1.5;
        lid.castShadow = true;
        g.add(lid);
        if (d.resin > 0) {
          const resin = new THREE.Mesh(
            new THREE.CylinderGeometry(0.44, 0.44, 0.06 + d.resin * 0.02, 12),
            resinMat,
          );
          resin.position.y = 1.34;
          g.add(resin);
        }
        if (distilling) {
          for (let i = 0; i < 5; i++) {
            const bubble = new THREE.Mesh(
              new THREE.IcosahedronGeometry(0.05 + (i % 3) * 0.02, 0),
              resinMat,
            );
            bubble.position.set(
              Math.cos(i * 2.4) * 0.28, 1.42 + (i % 2) * 0.08,
              Math.sin(i * 2.4) * 0.28,
            );
            g.add(bubble);
          }
        }
        // Serpentina: tubo que sai da tampa, dobra e desce
        // para o recipiente ao lado.
        const pipe = (
          a: THREE.Vector3, b: THREE.Vector3,
        ): void => {
          const dir = b.clone().sub(a);
          const mesh = new THREE.Mesh(
            new THREE.CylinderGeometry(0.055, 0.055, dir.length(), 8),
            metalMat,
          );
          mesh.position.copy(a).add(b).multiplyScalar(0.5);
          mesh.quaternion.setFromUnitVectors(
            new THREE.Vector3(0, 1, 0), dir.normalize(),
          );
          mesh.castShadow = true;
          g.add(mesh);
        };
        pipe(new THREE.Vector3(0, 1.62, 0), new THREE.Vector3(0.72, 1.62, 0));
        pipe(new THREE.Vector3(0.72, 1.62, 0), new THREE.Vector3(0.72, 0.78, 0));
        const drip = new THREE.Mesh(
          new THREE.CylinderGeometry(0.035, 0.035, 0.16, 7), resinMat,
        );
        drip.position.set(0.72, 0.68, 0);
        g.add(drip);
        // Recipiente sob a saída: cheio (vermelho) quando há
        // fornada pronta, vazio (metal) esperando.
        const can = new THREE.Mesh(
          new THREE.CylinderGeometry(0.2, 0.23, 0.52, 10),
          d.ready > 0
            ? new THREE.MeshStandardMaterial({
              color: 0xb8452e, flatShading: true, roughness: 0.6,
            })
            : metalMat,
        );
        can.position.set(0.72, 0.28, 0);
        can.castShadow = true;
        g.add(can);
        if (d.ready > 1) {
          for (let i = 1; i < Math.min(3, d.ready); i++) {
            const extra = new THREE.Mesh(
              new THREE.CylinderGeometry(0.2, 0.23, 0.52, 10),
              new THREE.MeshStandardMaterial({
                color: 0xb8452e, flatShading: true, roughness: 0.6,
              }),
            );
            extra.position.set(0.72 + i * 0.48, 0.28, 0.34);
            extra.castShadow = true;
            g.add(extra);
          }
        }
      } else if (pl.kind === 'mesa') {
        // Mesa de trabalho: tampo de tábuas, pernas e travessas.
        const topMat = new THREE.MeshStandardMaterial({ color: 0xa97c4c, flatShading: true, roughness: 1 });
        for (let i = 0; i < 3; i++) {
          const plank = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.1, 0.34), topMat);
          plank.position.set(0, 0.8, -0.36 + i * 0.36);
          plank.castShadow = true;
          plank.receiveShadow = true;
          g.add(plank);
        }
        for (const sx of [-1, 1]) {
          for (const sz of [-1, 1]) {
            const leg = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.8, 0.13), woodMat);
            leg.position.set(sx * 0.8, 0.4, sz * 0.42);
            leg.castShadow = true;
            g.add(leg);
          }
          const brace = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.08, 0.9), woodMat);
          brace.position.set(sx * 0.8, 0.28, 0);
          g.add(brace);
        }
        const shelf = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.07, 0.8), woodMat);
        shelf.position.y = 0.24;
        shelf.castShadow = true;
        g.add(shelf);
        // Ferramentinha sobre o tampo: lê como lugar de trabalho.
        const mini = new THREE.Mesh(new THREE.DodecahedronGeometry(0.11, 0), stoneMat);
        mini.position.set(-0.55, 0.92, 0.1);
        mini.castShadow = true;
        g.add(mini);
        // Itens guardados na mesa (v13) aparecem sobre o tampo.
        const storedCount = pl.workbench?.stored.length ?? 0;
        for (let i = 0; i < Math.min(8, storedCount); i++) {
          const piece = new THREE.Mesh(
            new THREE.DodecahedronGeometry(0.075, 0),
            i % 2 === 0 ? stoneMat : woodMat,
          );
          piece.position.set(
            -0.25 + (i % 4) * 0.28, 0.9, -0.22 + Math.floor(i / 4) * 0.34,
          );
          piece.castShadow = true;
          g.add(piece);
        }
      } else if (pl.kind === 'torre_vigia') {
        // Torre de vigia do aparato coberto: pernas inclinadas,
        // contraventamento, plataforma, guarda-corpo, cobertura e
        // escada física na frente (degraus = plataforma).
        const darkMat = new THREE.MeshStandardMaterial({
          color: 0x6e4c28, flatShading: true, roughness: 1,
        });
        const plankMat = new THREE.MeshStandardMaterial({
          color: 0xa97c4c, flatShading: true, roughness: 1,
        });
        const beam = (
          a: THREE.Vector3, b: THREE.Vector3, radius: number,
        ): void => {
          const dir = b.clone().sub(a);
          const mesh = new THREE.Mesh(
            new THREE.CylinderGeometry(radius, radius, dir.length(), 7),
            woodMat,
          );
          mesh.position.copy(a).add(b).multiplyScalar(0.5);
          mesh.quaternion.setFromUnitVectors(
            new THREE.Vector3(0, 1, 0), dir.normalize(),
          );
          mesh.castShadow = true;
          mesh.receiveShadow = true;
          g.add(mesh);
        };
        for (const sx of [-1, 1]) {
          for (const sz of [-1, 1]) {
            beam(new THREE.Vector3(sx * 1.15, 0, sz * 1.15),
              new THREE.Vector3(sx * 0.92, 3.2, sz * 0.92), 0.1);
            const foot = new THREE.Mesh(
              new THREE.DodecahedronGeometry(0.22, 0), stoneMat,
            );
            foot.position.set(sx * 1.15, 0.1, sz * 1.15);
            foot.castShadow = true;
            g.add(foot);
          }
        }
        for (const sz of [-1, 1]) {
          beam(new THREE.Vector3(-1.08, 0.35, sz * 1.08),
            new THREE.Vector3(0.98, 2.75, sz * 0.98), 0.05);
          beam(new THREE.Vector3(1.08, 0.35, sz * 1.08),
            new THREE.Vector3(-0.98, 2.75, sz * 0.98), 0.05);
        }
        for (let i = 0; i < 6; i++) {
          const plank = new THREE.Mesh(
            new THREE.BoxGeometry(
              WATCHTOWER.platformHalf * 2, 0.1, 0.36,
            ), plankMat,
          );
          plank.position.set(
            0, WATCHTOWER.platformY - 0.05, -1.0 + i * 0.4,
          );
          plank.castShadow = true;
          plank.receiveShadow = true;
          g.add(plank);
        }
        // Parapeito (v5): cerca em volta da plataforma — trilho
        // de cima e do meio, montantes — com abertura SÓ na
        // frente, onde a escada chega. O visual lê as mesmas
        // medidas dos colisores (structures.ts): quem sobe entra
        // pela abertura e o fundo/lados param o passo no topo.
        const guardHalf = WATCHTOWER.guardHalf;
        const guardTop = WATCHTOWER.guardTopY;
        const guardMid = WATCHTOWER.platformY + 0.4;
        const opening = WATCHTOWER.ladderOpeningHalf;
        for (const sx of [-1, 1]) {
          for (const sz of [-1, 1]) {
            beam(
              new THREE.Vector3(
                sx * guardHalf, WATCHTOWER.platformY, sz * guardHalf,
              ),
              new THREE.Vector3(sx * guardHalf, guardTop, sz * guardHalf),
              0.045,
            );
          }
          // Lados fechados: trilhos e montantes.
          for (const y of [guardTop - 0.02, guardMid]) {
            beam(new THREE.Vector3(sx * guardHalf, y, -guardHalf),
              new THREE.Vector3(sx * guardHalf, y, guardHalf), 0.04);
          }
          for (const z of [-0.55, 0, 0.55]) {
            beam(
              new THREE.Vector3(
                sx * guardHalf, WATCHTOWER.platformY, z,
              ),
              new THREE.Vector3(sx * guardHalf, guardTop, z),
              0.032,
            );
          }
          // Frente: trecho fechado fora da abertura da escada.
          for (const y of [guardTop - 0.02, guardMid]) {
            beam(new THREE.Vector3(sx * opening, y, guardHalf),
              new THREE.Vector3(sx * guardHalf, y, guardHalf), 0.04);
          }
          beam(
            new THREE.Vector3(
              sx * opening, WATCHTOWER.platformY, guardHalf,
            ),
            new THREE.Vector3(sx * opening, guardTop, guardHalf),
            0.04,
          );
        }
        // Fundo fechado: trilhos e montantes.
        for (const y of [guardTop - 0.02, guardMid]) {
          beam(new THREE.Vector3(-guardHalf, y, -guardHalf),
            new THREE.Vector3(guardHalf, y, -guardHalf), 0.04);
        }
        for (const x of [-0.55, 0, 0.55]) {
          beam(
            new THREE.Vector3(x, WATCHTOWER.platformY, -guardHalf),
            new THREE.Vector3(x, guardTop, -guardHalf),
            0.032,
          );
        }
        // Telhado alto de duas águas (v5 mais alto): cumeeira no
        // meio, águas descendo para os beirais — sinal da
        // rotação levanta o lado da cumeeira, nunca forma calha.
        // A face de baixo fica a mais de 2,2 m da plataforma:
        // subir a escada não atravessa mais o teto.
        for (const side of [-1, 1] as const) {
          const roof = new THREE.Mesh(
            new THREE.BoxGeometry(
              WATCHTOWER.roofWidth,
              WATCHTOWER.roofThickness,
              WATCHTOWER.roofDepth,
            ), leafMat,
          );
          roof.position.set(
            0, WATCHTOWER.roofCenterY, side * WATCHTOWER.roofCenterZ,
          );
          roof.rotation.x = watchtowerRoofRotationX(side);
          roof.castShadow = true;
          roof.receiveShadow = true;
          g.add(roof);
          // Postes dos cantos até perto do beiral e escoras do
          // topo do parapeito até a cumeeira.
          for (const sz of [-1, 1]) {
            beam(
              new THREE.Vector3(side * guardHalf, guardTop, sz * guardHalf),
              new THREE.Vector3(side * guardHalf, 5.48, sz * guardHalf),
              0.05,
            );
            beam(
              new THREE.Vector3(side * guardHalf, guardTop, sz * guardHalf),
              new THREE.Vector3(
                side * guardHalf, WATCHTOWER.ridgeSupportY, 0,
              ),
              0.045,
            );
          }
        }
        const ridgeBeam = new THREE.Mesh(
          new THREE.CylinderGeometry(0.055, 0.055, 3.15, 7), woodMat,
        );
        ridgeBeam.rotation.z = Math.PI / 2;
        ridgeBeam.position.set(0, WATCHTOWER.ridgeSupportY + 0.04, 0);
        ridgeBeam.castShadow = true;
        g.add(ridgeBeam);
        // Escada: dois montantes e degraus que a plataforma lê,
        // chegando na abertura do parapeito.
        beam(new THREE.Vector3(-0.48, 0.12, 1.86),
          new THREE.Vector3(-0.48, 3.05, 0.92), 0.05);
        beam(new THREE.Vector3(0.48, 0.12, 1.86),
          new THREE.Vector3(0.48, 3.05, 0.92), 0.05);
        for (const step of watchtowerLadderSteps()) {
          const rung = new THREE.Mesh(
            new THREE.BoxGeometry(0.96, 0.07, 0.3), darkMat,
          );
          rung.position.set(0, step.topY - 0.035, step.z);
          rung.castShadow = true;
          rung.receiveShadow = true;
          g.add(rung);
        }
      } else {
        // Abrigo em A: duas águas de galhos/folhas + fundo. O
        // reforçado é maior, com cobertura mais grossa e mais varas.
        const reforcado = pl.kind === 'abrigo_reforcado';
        if (reforcado) g.scale.setScalar(1.22);
        for (const side of [-1, 1]) {
          const roof = new THREE.Mesh(
            new THREE.BoxGeometry(2.6, reforcado ? 0.22 : 0.12, 2.5), leafMat,
          );
          roof.position.set(side * 0.82, 1.05, 0);
          roof.rotation.z = side * -0.82;
          roof.castShadow = true;
          roof.receiveShadow = true;
          g.add(roof);
          const poleCount = reforcado ? 5 : 3;
          for (let i = 0; i < poleCount; i++) {
            const pole = new THREE.Mesh(
              new THREE.CylinderGeometry(reforcado ? 0.07 : 0.05, reforcado ? 0.085 : 0.06, 2.3, 6), woodMat,
            );
            pole.position.set(side * 0.85, 1.0, -1.0 + (i * 2.0) / (poleCount - 1));
            pole.rotation.z = side * -0.82;
            pole.castShadow = true;
            g.add(pole);
          }
        }
        const back = new THREE.Mesh(new THREE.BoxGeometry(2.3, 1.7, 0.12), leafMat);
        back.position.set(0, 0.85, -1.15);
        back.castShadow = true;
        g.add(back);
        const ridge = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 2.7, 6), woodMat);
        ridge.rotation.x = Math.PI / 2;
        ridge.position.y = 1.78;
        g.add(ridge);
      }
      if (isBoatKind(pl.kind)) {
        this.buildBoatSinkingVisual(pl, g);
        this.buildHelmVisual(pl, g);
      }
      this.placedGroups.set(pl, g);
      this.placedGroup.add(g);
      this.applyPlacedPose(pl);
      if (isBoatKind(pl.kind)) this.syncBoatSinkingVisual(pl, g);
    }
    // Impostor de cada estrutura colocada (v7): longe vira a
    // imagem dela; perto, modelo de verdade com pose e fogo.
    for (const pl of this.placed) {
      if (pl.kind === 'lampiao' || isBoatKind(pl.kind)) continue;
      const kind: BillboardKind = isCampfireKind(pl.kind)
        ? 'fogueira'
        : pl.kind === 'mesa' || pl.kind === 'prensa_papel'
          || pl.kind === 'destilador' ? 'mesa' : 'abrigo';
      const big = pl.kind === 'abrigo_reforcado' || pl.kind === 'fogueira_grande';
      const tower = pl.kind === 'torre_vigia';
      const sprite = new BillboardSprite(kind, {
        x: pl.x, y: pl.y - 0.05, z: pl.z,
        width: tower ? 3.4
          : (pl.kind === 'mesa' || pl.kind === 'prensa_papel' || pl.kind === 'destilador' ? 2.4 : isCampfireKind(pl.kind) ? 2.2 : 3.6)
            * (big ? 1.22 : 1),
        height: tower ? WATCHTOWER.billboardHeight
          : (pl.kind === 'mesa' || pl.kind === 'prensa_papel' || pl.kind === 'destilador' ? 1.5 : isCampfireKind(pl.kind) ? 1.7 : 2.5)
            * (big ? 1.22 : 1),
      }, `estrutura-billboard-${pl.kind}`);
      sprite.setQuality(this.billboardQuality);
      this.placedBillboards.set(pl, sprite);
      this.placedGroup.add(sprite.mesh);
    }
    this.refreshShipVisuals();
    // Construção nova/movida entra na grade dos bichos já,
    // sem janela para atravessar (Camada 6 · v2).
    this.wildlife.refreshEnvironment();
  }

  /** Luz da hora nos impostores (shader sem luz própria). */
  setBillboardTint(color: THREE.Color): void {
    this.exploration.setBillboardTint(color);
    for (const sprite of this.placedBillboards.values()) sprite.setTint(color);
    this.yardBillboard?.setTint(color);
  }

  /** Troca modelo↔imagem das estruturas pela distância (v7). */
  private updateStructureBillboards(camPos: THREE.Vector3): void {
    this.exploration.updateBillboards(camPos);
    const near = this.billboardDistance;
    const band = Math.min(30, Math.max(12, near * 0.3))
      * (1.18 - this.billboardQuality * 0.16);
    const far = near + band;
    for (const pl of this.placed) {
      const dist = Math.hypot(pl.x - camPos.x, pl.z - camPos.z);
      const fade = impostorFade(dist, near, far);
      const group = this.placedGroups.get(pl);
      if (group) group.visible = fade < 1;
      const sprite = this.placedBillboards.get(pl);
      if (sprite) {
        sprite.setOpacity(fade);
        sprite.setPosition(pl.x, pl.y - 0.05, pl.z);
        sprite.setAlpha(pl.collapsed
          ? 0.45
          : isCampfireKind(pl.kind) && pl.fire?.state !== 'acesa'
            ? 0.4
            : 1);
      }
    }
    if (this.yard && this.yardBillboard) {
      const dist = Math.hypot(
        this.yard.x - camPos.x, this.yard.z - camPos.z,
      );
      const fade = impostorFade(dist, near, far);
      this.yardGroup.visible = true;
      for (const child of this.yardGroup.children) {
        if (child !== this.yardBillboard.mesh) child.visible = fade < 1;
      }
      this.yardBillboard.setOpacity(fade);
      this.yardBillboard.setPosition(this.yard.x, this.yard.y - 0.05, this.yard.z);
    }
  }

  // --- Camada 5: troncos físicos e pátio do aparato ----------------------
  // Parte 1: troncos em três tamanhos (galho na mão, médio no
  // ombro devagar, grande arrastado), machado cortando em pedaços
  // menores e o pátio fixo onde empilhar/retirar. Elevação,
  // roldana, cobertura e encaixe livre são as partes seguintes.

  private heldLog(): PhysicalLog | null {
    return this.logs.find((l) => l.id === this.heldLogId) ?? null;
  }

  private initLayer5(): void {
    if (!this.logsSeeded) {
      this.seedInitialLogs();
      this.logsSeeded = true;
    }
    // Assenta no chão real (terra mexida inclusa) já na entrada;
    // empilhado volta à vaga da pilha.
    this.syncExperimentLogs();
    for (const log of this.logs) {
      if (log.state === 'empilhado' && this.yard) {
        const slot = stackSlotWorld(this.yard, log.stackIndex ?? 0);
        log.x = slot.x; log.y = slot.y; log.z = slot.z; log.rot = slot.rot;
      } else if (log.state === 'chao') {
        log.y = this.logRestY(log);
      }
    }
    this.rebuildYardVisual();
    this.rebuildLogVisuals();
  }

  /**
   * Troncos caídos iniciais, determinísticos perto de árvores da
   * mata (e um médio + um grande a caminho do interior, para o
   * sistema se apresentar sem precisar derrubar nada). Save que
   * já tem troncos não ganha de novo.
   */
  private seedInitialLogs(): void {
    const rng = makeRng(CONFIG.seed ^ 0x5eed10);
    const spawn = CONFIG.player.spawn;
    const add = (size: LogSize, x: number, z: number, rot: number): void => {
      const log: PhysicalLog = {
        id: `log-${this.logNextId++}`, size, x, y: 0, z, rot,
        state: 'chao', cutProgress: 0,
      };
      log.y = this.logRestY(log);
      this.logs.push(log);
    };
    // Apresentação perto do spawn, para o interior (norte).
    add('medio', spawn.x - 6, spawn.z - 26, 0.7);
    add('grande', spawn.x + 9, spawn.z - 44, -0.5);
    add('galho', spawn.x + 3, spawn.z - 16, 1.9);
    const trees = this.vegetation.treeSpots;
    let placedCount = 0;
    for (let i = 0; i < trees.length && placedCount < 45; i += 31) {
      const tree = trees[(i + Math.floor(rng() * 17)) % trees.length];
      const angle = rng() * Math.PI * 2;
      const dist = 3.5 + rng() * 5;
      const x = tree.x + Math.cos(angle) * dist;
      const z = tree.z + Math.sin(angle) * dist;
      if (this.groundHeightAt(x, z) < 0.5 || terrainSlope(x, z) > 0.55) continue;
      if (Math.hypot(x - spawn.x, z - spawn.z) < 14) continue;
      const size: LogSize = placedCount % 5 === 4 ? 'grande'
        : placedCount % 2 === 0 ? 'medio' : 'galho';
      add(size, x, z, rng() * Math.PI * 2);
      placedCount++;
    }
  }

  private logRestY(log: PhysicalLog): number {
    const spec = LOG_SPECS[log.size];
    const ax = Math.sin(log.rot);
    const az = Math.cos(log.rot);
    return logRestPose(log.size, (t) => this.groundHeightAt(
      log.x + ax * spec.length * t,
      log.z + az * spec.length * t,
    )).y;
  }

  private buildLogVisual(log: PhysicalLog): THREE.Group {
    const spec = LOG_SPECS[log.size];
    const bark = new THREE.MeshStandardMaterial({
      color: log.size === 'galho' ? 0x75854a : 0x7d5a36,
      flatShading: true, roughness: 1,
    });
    const cut = new THREE.MeshStandardMaterial({
      color: 0xc9a06a, flatShading: true, roughness: 1,
    });
    const g = new THREE.Group();
    g.name = `tronco-${log.size}`;
    // Eixo local Z (giro do grupo = rot do tronco).
    const body = new THREE.Mesh(
      new THREE.CylinderGeometry(
        spec.radius * 0.86, spec.radius, spec.length, 9,
      ),
      bark,
    );
    body.rotation.x = Math.PI / 2;
    body.castShadow = true;
    body.receiveShadow = true;
    g.add(body);
    for (const side of [-1, 1]) {
      const cap = new THREE.Mesh(
        new THREE.CylinderGeometry(
          spec.radius * (side > 0 ? 0.86 : 1) * 0.98,
          spec.radius * (side > 0 ? 0.86 : 1) * 0.98, 0.05, 9,
        ),
        cut,
      );
      cap.rotation.x = Math.PI / 2;
      cap.position.z = side * (spec.length / 2 - 0.02);
      cap.castShadow = true;
      g.add(cap);
      const ring = new THREE.Mesh(
        new THREE.TorusGeometry(spec.radius * 0.55, spec.radius * 0.09, 5, 12),
        new THREE.MeshStandardMaterial({ color: 0xa97c4c, flatShading: true, roughness: 1 }),
      );
      ring.position.z = side * (spec.length / 2 + 0.012);
      g.add(ring);
    }
    // Nós/tocos de galho: lê como tronco de verdade, não cano.
    const stubs = log.size === 'galho' ? 3 : 4;
    for (let i = 0; i < stubs; i++) {
      const t = -0.36 + (i / Math.max(1, stubs - 1)) * 0.72;
      const stub = new THREE.Mesh(
        new THREE.CylinderGeometry(0.02, 0.04, spec.radius * 1.7, 6),
        bark,
      );
      const a = i * 2.4 + spec.length;
      stub.position.set(
        Math.cos(a) * spec.radius * 0.95,
        Math.sin(a) * spec.radius * 0.95,
        t * spec.length,
      );
      // Toco inclinado ao longo do tronco, não pino vertical.
      stub.rotation.order = 'YXZ';
      stub.rotation.y = -a;
      stub.rotation.x = 1.05;
      stub.castShadow = true;
      g.add(stub);
    }
    if (log.size === 'galho') {
      const leafMat = new THREE.MeshStandardMaterial({
        color: 0x5d8a3d, flatShading: true, roughness: 1,
      });
      for (const t of [-0.3, 0.05, 0.38]) {
        const leaves = new THREE.Mesh(new THREE.IcosahedronGeometry(0.16, 0), leafMat);
        leaves.position.set(0.09, 0.13, t * spec.length);
        leaves.castShadow = true;
        g.add(leaves);
      }
    }
    return g;
  }

  private rebuildLogVisuals(): void {
    this.logGroup.clear();
    this.logVisuals.clear();
    for (const log of this.logs) {
      const visual = this.buildLogVisual(log);
      this.logVisuals.set(log.id, visual);
      this.logGroup.add(visual);
      this.syncLogVisual(log);
    }
    this.wildlife.refreshEnvironment();
  }

  private syncLogVisual(log: PhysicalLog, pitch = 0, roll = 0): void {
    const visual = this.logVisuals.get(log.id);
    if (!visual) return;
    visual.position.set(log.x, log.y, log.z);
    visual.rotation.order = 'YXZ';
    visual.rotation.y = log.rot;
    visual.rotation.x = -pitch; // +pitch = ponta +eixo para cima
    visual.rotation.z = roll;
  }

  private rebuildYardVisual(): void {
    this.yardGroup.clear();
    if (!this.yard) {
      this.wildlife.refreshEnvironment();
      return;
    }
    const yard = this.yard;
    const g = new THREE.Group();
    g.name = 'patio';
    g.position.set(yard.x, yard.y, yard.z);
    g.rotation.y = yard.rot;
    // Terra batida: disco que acompanha o chão real por vértice.
    const discGeo = new THREE.CircleGeometry(YARD_RADIUS, 36);
    discGeo.rotateX(-Math.PI / 2);
    const pos = discGeo.getAttribute('position') as THREE.BufferAttribute;
    const cos = Math.cos(yard.rot);
    const sin = Math.sin(yard.rot);
    for (let i = 0; i < pos.count; i++) {
      const lx = pos.getX(i);
      const lz = pos.getZ(i);
      const wx = yard.x + lx * cos + lz * sin;
      const wz = yard.z - lx * sin + lz * cos;
      pos.setY(i, this.groundHeightAt(wx, wz) - yard.y + 0.045);
    }
    discGeo.computeVertexNormals();
    const disc = new THREE.Mesh(discGeo, new THREE.MeshStandardMaterial({
      color: 0xb59a6e, flatShading: true, roughness: 1,
    }));
    disc.receiveShadow = true;
    g.add(disc);
    // Delimitação: pedras ao redor + 4 estacas com corda — a base
    // simples que depois ganha elevação, roldana e cobertura.
    const stoneMat = new THREE.MeshStandardMaterial({
      color: 0x8d8578, flatShading: true, roughness: 1,
    });
    const woodMat = new THREE.MeshStandardMaterial({
      color: 0x7a5230, flatShading: true, roughness: 1,
    });
    for (let i = 0; i < 28; i++) {
      const a = (i / 28) * Math.PI * 2;
      const lx = Math.cos(a) * YARD_RADIUS;
      const lz = Math.sin(a) * YARD_RADIUS;
      const wx = yard.x + lx * cos + lz * sin;
      const wz = yard.z - lx * sin + lz * cos;
      const stone = new THREE.Mesh(
        new THREE.DodecahedronGeometry(0.17 + (i % 3) * 0.035, 0), stoneMat,
      );
      stone.position.set(lx, this.groundHeightAt(wx, wz) - yard.y + 0.1, lz);
      stone.rotation.set(i * 0.7, i * 1.3, 0);
      stone.castShadow = true;
      stone.receiveShadow = true;
      g.add(stone);
    }
    const stakeTops: THREE.Vector3[] = [];
    for (let i = 0; i < 4; i++) {
      const a = Math.PI / 4 + (i / 4) * Math.PI * 2;
      const lx = Math.cos(a) * (YARD_RADIUS - 0.25);
      const lz = Math.sin(a) * (YARD_RADIUS - 0.25);
      const wx = yard.x + lx * cos + lz * sin;
      const wz = yard.z - lx * sin + lz * cos;
      const baseY = this.groundHeightAt(wx, wz) - yard.y;
      const stake = new THREE.Mesh(
        new THREE.CylinderGeometry(0.05, 0.075, 1.05, 7), woodMat,
      );
      stake.position.set(lx, baseY + 0.5, lz);
      stake.rotation.z = Math.cos(a) * 0.08;
      stake.rotation.x = -Math.sin(a) * 0.08;
      stake.castShadow = true;
      g.add(stake);
      stakeTops.push(new THREE.Vector3(lx, baseY + 0.98, lz));
    }
    const ropeMat = new THREE.LineBasicMaterial({ color: 0xc2a878 });
    const ropePts: THREE.Vector3[] = [];
    for (let i = 0; i < 4; i++) {
      const a = stakeTops[i];
      const b = stakeTops[(i + 1) % 4];
      for (let t = 0; t < 8; t++) {
        const f = t / 8;
        ropePts.push(new THREE.Vector3(
          a.x + (b.x - a.x) * f,
          a.y + (b.y - a.y) * f - Math.sin(f * Math.PI) * 0.16,
          a.z + (b.z - a.z) * f,
        ));
      }
    }
    ropePts.push(stakeTops[0].clone());
    g.add(new THREE.Line(
      new THREE.BufferGeometry().setFromPoints(ropePts), ropeMat,
    ));
    // Trilhos da pilha: dois troncos-guia no chão marcam onde empilha.
    for (const side of [-1, 1]) {
      const rail = new THREE.Mesh(
        new THREE.CylinderGeometry(0.09, 0.09, 5.6, 7), woodMat,
      );
      rail.rotation.z = Math.PI / 2;
      rail.position.set(0, 0.09, side * 1.7);
      rail.castShadow = true;
      rail.receiveShadow = true;
      g.add(rail);
    }
    // Camada 6: o aparato cresce sobre o pátio — elevação com
    // pórticos e contraventamento, roldana com guincho no topo e
    // cobertura de duas águas. Postes nos cantos para não prender
    // jogador, bicho nem a pilha de troncos.
    const darkWood = new THREE.MeshStandardMaterial({
      color: 0x6e4c28, flatShading: true, roughness: 1,
    });
    const beam = (
      a: THREE.Vector3, b: THREE.Vector3, radius: number,
      material: THREE.Material = woodMat,
    ): void => {
      const dir = b.clone().sub(a);
      const length = dir.length();
      const mesh = new THREE.Mesh(
        new THREE.CylinderGeometry(radius, radius, length, 7), material,
      );
      mesh.position.copy(a).add(b).multiplyScalar(0.5);
      mesh.quaternion.setFromUnitVectors(
        new THREE.Vector3(0, 1, 0), dir.normalize(),
      );
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      g.add(mesh);
    };
    if (yard.upgrades.elevacao) {
      const postH = yard.upgrades.cobertura ? 4.15 : 3.25;
      for (const sx of [-1, 1]) {
        for (const sz of [-1, 1]) {
          beam(
            new THREE.Vector3(sx * 2.85, 0, sz * 2.85),
            new THREE.Vector3(sx * 2.55, postH, sz * 2.55),
            0.11, darkWood,
          );
          const foot = new THREE.Mesh(
            new THREE.DodecahedronGeometry(0.24, 0), stoneMat,
          );
          foot.position.set(sx * 2.85, 0.12, sz * 2.85);
          foot.castShadow = true;
          g.add(foot);
        }
      }
      for (const sz of [-1, 1]) {
        beam(new THREE.Vector3(-2.55, postH, sz * 2.55),
          new THREE.Vector3(2.55, postH, sz * 2.55), 0.09);
        beam(new THREE.Vector3(-2.8, 0.35, sz * 2.8),
          new THREE.Vector3(2.62, postH - 0.45, sz * 2.62), 0.055);
        beam(new THREE.Vector3(2.8, 0.35, sz * 2.8),
          new THREE.Vector3(-2.62, postH - 0.45, sz * 2.62), 0.055);
      }
      for (const sx of [-1, 1]) {
        beam(new THREE.Vector3(sx * 2.55, postH, -2.55),
          new THREE.Vector3(sx * 2.55, postH, 2.55), 0.09);
      }
      // Plataforma de trabalho vazada num canto da elevação.
      for (let i = 0; i < 4; i++) {
        const plank = new THREE.Mesh(
          new THREE.BoxGeometry(1.55, 0.08, 0.34),
          new THREE.MeshStandardMaterial({
            color: 0xa97c4c, flatShading: true, roughness: 1,
          }),
        );
        plank.position.set(-1.85, 2.05, -2.35 + i * 0.38);
        plank.castShadow = true;
        plank.receiveShadow = true;
        g.add(plank);
      }
    }
    if (yard.upgrades.roldana) {
      beam(new THREE.Vector3(-2.55, 3.42, 0),
        new THREE.Vector3(2.55, 3.42, 0), 0.1, darkWood);
      const wheel = new THREE.Mesh(
        new THREE.TorusGeometry(0.34, 0.07, 8, 18),
        new THREE.MeshStandardMaterial({
          color: 0x8d8578, flatShading: true, roughness: 0.6,
          metalness: 0.25,
        }),
      );
      wheel.position.set(0, 3.28, 0);
      wheel.castShadow = true;
      g.add(wheel);
      const hub = new THREE.Mesh(
        new THREE.CylinderGeometry(0.09, 0.09, 0.22, 8), darkWood,
      );
      hub.rotation.x = Math.PI / 2;
      hub.position.copy(wheel.position);
      g.add(hub);
      for (let i = 0; i < 4; i++) {
        const spoke = new THREE.Mesh(
          new THREE.BoxGeometry(0.06, 0.62, 0.06), darkWood,
        );
        spoke.position.copy(wheel.position);
        spoke.rotation.z = i * Math.PI / 4;
        g.add(spoke);
      }
      const ropePts = [
        new THREE.Vector3(0.34, 3.28, 0),
        new THREE.Vector3(0.34, 1.65, 0),
        new THREE.Vector3(0.22, 1.45, 0),
      ];
      g.add(new THREE.Line(
        new THREE.BufferGeometry().setFromPoints(ropePts),
        new THREE.LineBasicMaterial({ color: 0xc2a878 }),
      ));
      const hook = new THREE.Mesh(
        new THREE.TorusGeometry(0.14, 0.035, 6, 12, Math.PI * 1.35),
        new THREE.MeshStandardMaterial({
          color: 0x6e675c, flatShading: true, roughness: 0.55,
          metalness: 0.35,
        }),
      );
      hook.position.set(0.3, 1.38, 0);
      hook.rotation.z = Math.PI * 0.75;
      hook.castShadow = true;
      g.add(hook);
      // Guincho lateral com manivela.
      const winch = new THREE.Mesh(
        new THREE.CylinderGeometry(0.17, 0.17, 0.72, 9), darkWood,
      );
      winch.rotation.x = Math.PI / 2;
      winch.position.set(2.62, 1.05, 0.7);
      winch.castShadow = true;
      g.add(winch);
      beam(new THREE.Vector3(2.62, 1.05, 1.08),
        new THREE.Vector3(2.95, 1.32, 1.08), 0.04, darkWood);
    }
    if (yard.upgrades.cobertura) {
      const roofMat = new THREE.MeshStandardMaterial({
        color: 0x557f3a, flatShading: true, roughness: 1,
        side: THREE.DoubleSide,
      });
      const plankMat = new THREE.MeshStandardMaterial({
        color: 0xa97c4c, flatShading: true, roughness: 1,
        side: THREE.DoubleSide,
      });
      for (const side of [-1, 1]) {
        const roof = new THREE.Mesh(
          new THREE.BoxGeometry(6.7, 0.09, 3.55),
          side < 0 ? roofMat : plankMat,
        );
        roof.position.set(0, 4.72, side * 1.48);
        roof.rotation.x = side * -0.34;
        roof.castShadow = true;
        roof.receiveShadow = true;
        g.add(roof);
        for (let i = -2; i <= 2; i++) {
          beam(
            new THREE.Vector3(i * 1.35, 4.32, side * 2.72),
            new THREE.Vector3(i * 1.35, 5.18, side * 0.08),
            0.045, darkWood,
          );
        }
      }
      beam(new THREE.Vector3(-3.25, 5.22, 0),
        new THREE.Vector3(3.25, 5.22, 0), 0.09, darkWood);
    }
    // Juntas do experimento visíveis no tronco: amarra colorida
    // por material; encaixe entalhado ganha cunha clara.
    const jointColors: Record<ExperimentJoint, number> = {
      apoio: 0x8d8578, fibra: 0x7fae4e, corda: 0xc2a878,
      corda_grossa: 0xb08c54, encaixe: 0xe8dcc2,
    };
    for (const piece of yard.experiment.pieces) {
      if (piece.joint === 'apoio') continue;
      const ring = new THREE.Mesh(
        new THREE.TorusGeometry(
          LOG_SPECS[piece.size].radius + 0.035,
          piece.joint === 'corda_grossa' ? 0.045 : 0.03,
          6, 14,
        ),
        new THREE.MeshStandardMaterial({
          color: jointColors[piece.joint], flatShading: true, roughness: 1,
        }),
      );
      ring.position.set(
        piece.x,
        0.3 + piece.level * 0.58 - piece.drop
          + LOG_SPECS[piece.size].radius * 0.45,
        piece.z,
      );
      ring.rotation.order = 'YXZ';
      ring.rotation.y = piece.rot;
      ring.rotation.z = piece.lean;
      ring.castShadow = true;
      g.add(ring);
    }
    this.yardGroup.add(g);
    this.yardBillboard = new BillboardSprite('patio', {
      x: yard.x, y: yard.y - 0.05, z: yard.z,
      width: YARD_RADIUS * 2.1,
      height: yard.upgrades.cobertura ? 5.6
        : yard.upgrades.elevacao ? 3.8 : 2.6,
    }, 'patio-billboard');
    this.yardBillboard.setQuality(this.billboardQuality);
    this.yardGroup.add(this.yardBillboard.mesh);
    this.wildlife.refreshEnvironment();
  }

  private buildYardPreview(): void {
    const disc = new THREE.Mesh(
      new THREE.CircleGeometry(YARD_RADIUS, 40),
      new THREE.MeshBasicMaterial({
        color: 0x7ed957, transparent: true, opacity: 0.22,
        side: THREE.DoubleSide, depthWrite: false,
      }),
    );
    disc.rotation.x = -Math.PI / 2;
    disc.position.y = 0.05;
    const ring = new THREE.Mesh(
      new THREE.RingGeometry(YARD_RADIUS - 0.14, YARD_RADIUS + 0.02, 48),
      new THREE.MeshBasicMaterial({
        color: 0x7ed957, transparent: true, opacity: 0.95,
        side: THREE.DoubleSide, depthWrite: false,
      }),
    );
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.07;
    this.yardPreviewDisc = disc;
    this.yardPreviewRing = ring;
    this.yardPreviewGroup.add(disc, ring);
    this.yardPreviewGroup.renderOrder = 5;
  }

  private startYardPlacement(): void {
    if (this.yard) {
      this.showTextPopup('O pátio do aparato já está colocado — ele é fixo', 'patio');
      return;
    }
    if (this.inventory.patio <= 0) return;
    this.togglePanel(false);
    const dir = tmpVec.set(this.lastCamDir.x, 0, this.lastCamDir.z);
    if (dir.lengthSq() < 0.001) dir.set(0, 0, -1);
    dir.normalize();
    const x = this.lastPlayerPos.x + dir.x * 5;
    const z = this.lastPlayerPos.z + dir.z * 5;
    this.yardPlacementMode = {
      x, y: this.groundHeightAt(x, z), z, valid: false, reason: '',
    };
    this.yardPreviewGroup.visible = true;
    this.updateYardPreview();
    this.showTextPopup('Mire no chão para escolher o pátio — E confirma, Esc cancela', 'patio');
    this.refreshPrompt();
  }

  private cancelYardPlacement(): void {
    if (!this.yardPlacementMode) return;
    this.yardPlacementMode = null;
    this.yardPreviewGroup.visible = false;
    this.refreshPrompt();
  }

  private yardVerdictAt(x: number, z: number): { valid: boolean; reason: string } {
    const y = this.groundHeightAt(x, z);
    let minH = y;
    let maxH = y;
    let brush = 1;
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      for (const r of [YARD_RADIUS * 0.55, YARD_RADIUS]) {
        const sx = x + Math.cos(a) * r;
        const sz = z + Math.sin(a) * r;
        const h = this.groundHeightAt(sx, sz);
        minH = Math.min(minH, h);
        maxH = Math.max(maxH, h);
        brush = Math.min(brush, this.brushSlowFactorAt(sx, sz, h)
          / Math.max(0.01, heldSpeedFactor(this.heldLog())));
      }
    }
    let blocked = this.treeGrid?.someNear(
      x, z, YARD_RADIUS + 1.5, ({ index }) => {
        const tree = this.vegetation.treeSpots[index];
        const state = this.treeState.get(index);
        if (state && state.felledUntil > Date.now()) return false;
        return Math.hypot(tree.x - x, tree.z - z) < YARD_RADIUS + 0.4 * tree.scale;
      },
    ) ?? false;
    if (!blocked) {
      this.rockGrid?.forEachNear(x, z, YARD_RADIUS + 2, ({ index }) => {
        if (blocked) return;
        const rock = this.vegetation.rockSpots[index];
        if (this.rockRemaining(index) <= 0) return;
        const frac = this.rockRemaining(index) / rockYield(rock.scale);
        if (Math.hypot(rock.x - x, rock.z - z)
          < YARD_RADIUS + rockVisualScale(rock.scale, frac) * 0.72) blocked = true;
      });
    }
    if (!blocked) {
      for (const pl of this.placed) {
        const other = isCampfireKind(pl.kind) ? campfireRadius(pl.kind)
          : pl.kind === 'mesa' ? 0.95 : 1.45;
        if (Math.hypot(pl.x - x, pl.z - z) < YARD_RADIUS + other) {
          blocked = true;
          break;
        }
      }
    }
    if (!blocked) {
      for (const c of [...this.colliders, ...this.exploration.dynamicColliders()]) {
        if (c.centerY !== undefined) continue;
        if (Math.hypot(c.x - x, c.z - z) < YARD_RADIUS + c.radius * 0.8) {
          blocked = true;
          break;
        }
      }
    }
    return yardPlacement({
      distance: Math.hypot(x - this.lastPlayerPos.x, z - this.lastPlayerPos.z),
      height: y,
      slope: terrainSlope(x, z),
      heightRange: maxH - minH,
      brushFactor: brush,
      blocked,
      inHole: terrainHeight(x, z) - y > 0.12,
    });
  }

  private updateYardPreview(): void {
    if (!this.yardPlacementMode) return;
    const point = this.groundAimPoint();
    // Mira perto demais empurra o centro para caber o pátio inteiro.
    const dx = point.x - this.lastPlayerPos.x;
    const dz = point.z - this.lastPlayerPos.z;
    const dist = Math.hypot(dx, dz);
    let x = point.x;
    let z = point.z;
    if (dist < YARD_RADIUS + 0.6 && dist > 0.01) {
      x = this.lastPlayerPos.x + (dx / dist) * (YARD_RADIUS + 0.6);
      z = this.lastPlayerPos.z + (dz / dist) * (YARD_RADIUS + 0.6);
    }
    const verdict = this.yardVerdictAt(x, z);
    this.yardPlacementMode = {
      x, y: this.groundHeightAt(x, z), z,
      valid: verdict.valid, reason: verdict.reason,
    };
    this.yardPreviewGroup.position.set(
      x, Math.max(this.yardPlacementMode.y, 0.07), z,
    );
    const color = verdict.valid ? 0x7ed957 : 0xff5a4e;
    (this.yardPreviewDisc?.material as THREE.MeshBasicMaterial).color.setHex(color);
    (this.yardPreviewRing?.material as THREE.MeshBasicMaterial).color.setHex(color);
  }

  private confirmYardPlacement(): void {
    const mode = this.yardPlacementMode;
    if (!mode) return;
    if (!mode.valid) {
      this.showTextPopup(mode.reason, 'patio');
      return;
    }
    if (this.inventory.patio <= 0 || this.yard) {
      this.cancelYardPlacement();
      return;
    }
    this.inventory.patio--;
    const dir = tmpVec.set(this.lastCamDir.x, 0, this.lastCamDir.z);
    this.yard = {
      x: mode.x, y: mode.y, z: mode.z,
      rot: Math.atan2(dir.x, dir.z) + 0.55,
      upgrades: emptyApparatusUpgrades(),
      experiment: emptyExperiment(),
    };
    this.yardPlacementMode = null;
    this.yardPreviewGroup.visible = false;
    sounds.yardArm(this.yard);
    this.discoveries.add('patio');
    this.rebuildYardVisual();
    this.showTextPopup(
      'Pátio do aparato colocado — leve troncos para dentro e empilhe', 'patio',
    );
    this.refreshCounts();
    this.refreshPanel();
    this.refreshPrompt();
    this.updateObjective();
    this.save();
  }

  /** Tronco mirado no alcance (eixo inteiro conta, não só o centro). */
  private findAimedLog(
    playerPos: THREE.Vector3,
    dir: THREE.Vector3,
    reach: number,
  ): PhysicalLog | null {
    let best: PhysicalLog | null = null;
    let bestScore = Infinity;
    for (const log of this.logs) {
      if (log.state === 'carregando' || log.state === 'arrastando') continue;
      const spec = LOG_SPECS[log.size];
      const distCenter = Math.hypot(log.x - playerPos.x, log.z - playerPos.z);
      if (distCenter > reach + spec.length / 2 + 1) continue;
      // Ponto do eixo mais perto do jogador é o alvo da mira.
      const ax = Math.sin(log.rot);
      const az = Math.cos(log.rot);
      const along = Math.max(-spec.length / 2, Math.min(
        spec.length / 2,
        (playerPos.x - log.x) * ax + (playerPos.z - log.z) * az,
      ));
      tmpVec.set(
        log.x + ax * along, log.y, log.z + az * along,
      ).sub(playerPos);
      const dist = tmpVec.length();
      if (dist > reach + 0.4) continue;
      const dot = tmpVec.normalize().dot(dir);
      if (dot < 0.9 && dist > 1.1) continue;
      const score = dist - dot * 1.2;
      if (score < bestScore) {
        bestScore = score;
        best = log;
      }
    }
    return best;
  }

  private logPrompt(log: PhysicalLog): { label: string; button: string } {
    const spec = LOG_SPECS[log.size];
    const axe = AXE_KINDS.includes(this.equipped()?.kind ?? 'adaga');
    if (log.state === 'experimento') {
      return {
        label: `${spec.label} no experimento do aparato — ajuste pela mochila (Construir)`,
        button: 'EXPERIMENTO',
      };
    }
    if (log.state === 'empilhado') {
      const top = Math.max(
        ...this.logs.filter((l) => l.state === 'empilhado')
          .map((l) => l.stackIndex ?? 0),
      );
      return (log.stackIndex ?? 0) >= top
        ? {
          label: `Retirar ${spec.label.toLowerCase()} do topo da pilha (${spec.weight} kg)`,
          button: 'RETIRAR',
        }
        : {
          label: `${spec.label} na pilha — só sai o tronco do topo`,
          button: 'PILHA',
        };
    }
    const move = spec.carry === 'mao' ? 'Pegar na mão'
      : spec.carry === 'ombro' ? 'Carregar no ombro (devagar)'
        : 'Arrastar pelo chão';
    return {
      label: axe
        ? `${move}: ${spec.label.toLowerCase()} (${spec.weight} kg) — clique corta com o machado`
        : `${move}: ${spec.label.toLowerCase()} (${spec.weight} kg)`,
      button: spec.carry === 'arrastar' ? 'ARRASTAR' : 'PEGAR',
    };
  }

  private heldPrompt(): { label: string; button: string } {
    const log = this.heldLog()!;
    const spec = LOG_SPECS[log.size];
    if (this.yard && insideYard(this.yard, this.lastPlayerPos.x, this.lastPlayerPos.z, 0.6)) {
      const stacked = this.logs.filter((l) => l.state === 'empilhado').length;
      return stacked >= STACK_CAPACITY
        ? { label: 'Pilha do pátio cheia — pousar o tronco aqui', button: 'POUSAR' }
        : {
          label: `Empilhar ${spec.label.toLowerCase()} no pátio (${stacked}/${STACK_CAPACITY})`,
          button: 'EMPILHAR',
        };
    }
    return {
      label: log.state === 'arrastando'
        ? `Soltar ${spec.label.toLowerCase()} arrastado (${spec.weight} kg)`
        : `Pousar ${spec.label.toLowerCase()} (${spec.weight} kg)`,
      button: 'POUSAR',
    };
  }

  private pickUpLog(log: PhysicalLog): void {
    if (this.heldLog()) return;
    if (log.state === 'experimento') {
      this.showTextPopup('Tronco do experimento — retire pela mochila (Construir)', 'aparato');
      return;
    }
    if (log.state === 'empilhado') {
      const top = Math.max(
        ...this.logs.filter((l) => l.state === 'empilhado')
          .map((l) => l.stackIndex ?? 0),
      );
      if ((log.stackIndex ?? 0) < top) {
        this.showTextPopup('Só sai o tronco do topo da pilha', 'patio');
        return;
      }
      log.stackIndex = undefined;
    }
    const spec = LOG_SPECS[log.size];
    log.state = spec.carry === 'arrastar' ? 'arrastando' : 'carregando';
    this.heldLogId = log.id;
    // Mãos ocupadas: ferramenta e concha guardam.
    this.equippedId = null;
    this.shellEquipped = false;
    this.stopRoastHold();
    sounds.logPickup(log.size, log);
    this.showTextPopup(
      spec.carry === 'mao' ? `${spec.label} na mão (${spec.weight} kg)`
        : spec.carry === 'ombro' ? `${spec.label} no ombro — devagar (${spec.weight} kg)`
          : `Arrastando ${spec.label.toLowerCase()} (${spec.weight} kg)`,
      'madeira',
    );
    this.refreshHotbar();
    this.refreshHand();
    this.refreshPrompt();
    this.save();
  }

  private dropHeldLog(): void {
    const log = this.heldLog();
    if (!log) return;
    const spec = LOG_SPECS[log.size];
    const inYard = this.yard
      && insideYard(this.yard, this.lastPlayerPos.x, this.lastPlayerPos.z, 0.6);
    const stacked = this.logs.filter((l) => l.state === 'empilhado').length;
    if (inYard && stacked < STACK_CAPACITY) {
      const slot = stackSlotWorld(this.yard!, stacked);
      log.state = 'empilhado';
      log.stackIndex = stacked;
      log.x = slot.x;
      log.y = slot.y;
      log.z = slot.z;
      log.rot = slot.rot;
      this.heldLogId = null;
      this.syncLogVisual(log);
      sounds.logStack(log);
      this.showTextPopup(
        `${spec.label} empilhado no pátio (${stacked + 1}/${STACK_CAPACITY})`,
        'patio',
      );
    } else {
      // Pousa à frente, alinhado à vista, e assenta pela física.
      const dir = tmpVec.set(this.lastCamDir.x, 0, this.lastCamDir.z);
      if (dir.lengthSq() < 0.001) dir.set(0, 0, -1);
      dir.normalize();
      log.state = 'chao';
      log.x = this.lastPlayerPos.x + dir.x * (1.1 + spec.length * 0.18);
      log.z = this.lastPlayerPos.z + dir.z * (1.1 + spec.length * 0.18);
      log.rot = Math.atan2(dir.x, dir.z) + Math.PI / 2;
      log.y = Math.max(log.y, this.logRestY(log) + 0.25);
      this.logVy.set(log.id, 0);
      this.heldLogId = null;
      sounds.logLand(log.size, log);
      this.showTextPopup(`${spec.label} pousado`, 'madeira');
    }
    this.syncHandFromHotbar();
    this.refreshHotbar();
    this.refreshHand();
    this.refreshPrompt();
    this.updateObjective();
    this.save();
  }

  /** Machado no tronco mirado: golpe conta, completou vira pedaços. */
  private cutAimedLog(log: PhysicalLog, tool: CraftedItem): void {
    if (log.state === 'empilhado') {
      this.showTextPopup('Retire o tronco da pilha para cortar', 'patio');
      return;
    }
    if (log.state === 'experimento') {
      this.showTextPopup('Retire o tronco do experimento para cortar', 'aparato');
      return;
    }
    const result = cutLog(log, tool.kind === 'machado_grande' ? 2 : 1);
    sounds.logCut(result.cut, log);
    this.wearTool(tool, 0.04);
    if (!result.cut) {
      const spec = LOG_SPECS[log.size];
      this.showTextPopup(
        `Cortando ${spec.label.toLowerCase()}: ${log.cutProgress}/${spec.cutHits}`,
        tool.kind,
      );
      this.save();
      return;
    }
    const { x, z, rot, size } = log;
    this.logs = this.logs.filter((l) => l.id !== log.id);
    const visual = this.logVisuals.get(log.id);
    if (visual) this.logGroup.remove(visual);
    this.logVisuals.delete(log.id);
    this.logVy.delete(log.id);
    if (this.aimedLog?.id === log.id) this.aimedLog = null;
    const ax = Math.sin(rot);
    const az = Math.cos(rot);
    const px = Math.cos(rot);
    const pz = -Math.sin(rot);
    result.pieces.forEach((pieceSize, i) => {
      const side = i === 0 ? -1 : 1;
      const piece: PhysicalLog = {
        id: `log-${this.logNextId++}`,
        size: pieceSize,
        x: x + ax * side * LOG_SPECS[pieceSize].length * 0.28
          + px * side * 0.22,
        y: 0,
        z: z + az * side * LOG_SPECS[pieceSize].length * 0.28
          + pz * side * 0.22,
        rot: rot + side * 0.16,
        state: 'chao',
        cutProgress: 0,
      };
      piece.y = this.logRestY(piece) + 0.3;
      this.logVy.set(piece.id, 0);
      this.logs.push(piece);
      const pieceVisual = this.buildLogVisual(piece);
      this.logVisuals.set(piece.id, pieceVisual);
      this.logGroup.add(pieceVisual);
      this.syncLogVisual(piece);
    });
    if (result.madeira > 0) this.gainItem('madeira', result.madeira);
    this.showTextPopup(
      size === 'grande' ? 'Tronco grande cortado em dois médios'
        : size === 'medio' ? 'Tronco médio cortado em dois galhos'
          : 'Galho cortado: +2 madeiras',
      tool.kind,
    );
    this.refreshPrompt();
    this.save();
  }

  /** Árvore derrubada deixa tronco físico de verdade no chão. */
  private spawnFelledLogs(tree: { x: number; z: number; scale: number }): void {
    const baseRot = Math.atan2(
      this.lastPlayerPos.x - tree.x, this.lastPlayerPos.z - tree.z,
    ) + Math.PI / 2;
    const sizes: LogSize[] = tree.scale >= 1.05
      ? ['grande', 'medio'] : ['medio', 'galho'];
    sizes.forEach((size, i) => {
      const log: PhysicalLog = {
        id: `log-${this.logNextId++}`,
        size,
        x: tree.x + Math.sin(baseRot) * (i === 0 ? 1.6 : -1.4),
        y: 0,
        z: tree.z + Math.cos(baseRot) * (i === 0 ? 1.6 : -1.4),
        rot: baseRot + (i === 0 ? 0.12 : -0.3),
        state: 'chao',
        cutProgress: 0,
      };
      log.y = this.logRestY(log) + 0.5;
      this.logVy.set(log.id, 0);
      this.logs.push(log);
      const visual = this.buildLogVisual(log);
      this.logVisuals.set(log.id, visual);
      this.logGroup.add(visual);
      this.syncLogVisual(log);
    });
  }

  /**
   * Física leve dos troncos: pouso no terreno/terra mexida com
   * queda e som de aterrissagem, pilha seguindo a base do pátio,
   * segurado no ombro/mão e grande arrastado atrás com a ponta
   * riscando o chão (som pela distância arrastada).
   */
  private updateLogs(
    dt: number,
    playerPos: THREE.Vector3,
    camDir: THREE.Vector3,
    moved: number,
  ): void {
    const held = this.heldLog();
    const flatDir = tmpVec.set(camDir.x, 0, camDir.z);
    if (flatDir.lengthSq() < 0.001) flatDir.set(0, 0, -1);
    flatDir.normalize();
    const feetY = playerPos.y - CONFIG.player.eyeHeight;
    for (const log of this.logs) {
      const spec = LOG_SPECS[log.size];
      if (log === held && log.state === 'carregando') {
        if (spec.carry === 'mao') {
          // Na mão, baixo e atravessado à frente.
          log.x = playerPos.x + flatDir.x * 0.55 - flatDir.z * 0.28;
          log.z = playerPos.z + flatDir.z * 0.55 + flatDir.x * 0.28;
          log.y = feetY + 0.95;
          log.rot = Math.atan2(flatDir.x, flatDir.z) + Math.PI / 2;
          this.syncLogVisual(log, 0.12);
        } else {
          // No ombro: atravessado, alto, balançando com o passo.
          log.x = playerPos.x + flatDir.x * 0.15;
          log.z = playerPos.z + flatDir.z * 0.15;
          log.y = feetY + 1.52 + Math.sin(this.bobPhase * 2) * 0.03 * this.bobAmount;
          log.rot = Math.atan2(flatDir.x, flatDir.z) + Math.PI / 2;
          this.syncLogVisual(log, Math.sin(this.bobPhase) * 0.05 * this.bobAmount);
        }
        continue;
      }
      if (log === held && log.state === 'arrastando') {
        // Arrastado atrás: ponta da frente levantada na mão, a de
        // trás riscando o chão; segue com atraso, sem teleportar.
        const targetX = playerPos.x - flatDir.x * (spec.length * 0.42);
        const targetZ = playerPos.z - flatDir.z * (spec.length * 0.42);
        const follow = Math.min(1, dt * 3.2);
        log.x += (targetX - log.x) * follow;
        log.z += (targetZ - log.z) * follow;
        const targetRot = Math.atan2(
          playerPos.x - log.x, playerPos.z - log.z,
        );
        let delta = targetRot - log.rot;
        while (delta > Math.PI) delta -= Math.PI * 2;
        while (delta < -Math.PI) delta += Math.PI * 2;
        log.rot += delta * Math.min(1, dt * 2.6);
        const restY = this.logRestY(log);
        log.y += ((restY + 0.32) - log.y) * Math.min(1, dt * 5);
        this.syncLogVisual(log, 0.16);
        this.dragSoundAcc += moved;
        if (moved > 0.001 && this.dragSoundAcc >= 0.75) {
          this.dragSoundAcc = 0;
          sounds.logDrag(log);
        }
        continue;
      }
      if (log.state === 'empilhado' && this.yard) {
        const slot = stackSlotWorld(this.yard, log.stackIndex ?? 0);
        // Base escavada: a pilha desce junto, sem flutuar.
        const baseDrop = Math.max(0, this.yard.y
          - this.groundHeightAt(this.yard.x, this.yard.z));
        log.x = slot.x;
        log.z = slot.z;
        log.rot = slot.rot;
        log.y = slot.y - baseDrop;
        this.syncLogVisual(log);
        continue;
      }
      if (log.state === 'experimento' && this.yard) {
        const piece = this.yard.experiment.pieces
          .find((entry) => entry.logId === log.id);
        if (piece) this.syncExperimentLog(piece);
        continue;
      }
      if (log.state === 'barco') continue; // carga: o casco posiciona
      // No chão: só simula perto do jogador ou caindo.
      const dist = Math.hypot(log.x - playerPos.x, log.z - playerPos.z);
      const vy = this.logVy.get(log.id) ?? 0;
      if (dist > 70 && vy === 0) continue;
      const rest = logRestPose(log.size, (t) => this.groundHeightAt(
        log.x + Math.sin(log.rot) * spec.length * t,
        log.z + Math.cos(log.rot) * spec.length * t,
      ));
      if (log.y > rest.y + 0.02) {
        const nextVy = vy - 17 * dt;
        log.y += nextVy * dt;
        if (log.y <= rest.y) {
          log.y = rest.y;
          this.logVy.set(log.id, 0);
          if (nextVy < -1.4) sounds.logLand(log.size, log);
        } else {
          this.logVy.set(log.id, nextVy);
        }
      } else {
        // Chão subiu (aterrado/monte) ou desceu (escavado): acompanha.
        log.y = rest.y;
        this.logVy.set(log.id, 0);
      }
      this.syncLogVisual(log, rest.pitch);
    }
  }

  /** Chamado a cada quadro: mira, destaque, respawn longe do jogador. */
  update(dt: number, camera: THREE.PerspectiveCamera, playerPos: THREE.Vector3): void {
    if (!this.active) return;
    if (this.playerDead) {
      this.currentPlayerPos = playerPos;
      return;
    }
    // Criativo sem custo: estoque/ferramentas repõem sozinhos.
    if (CREATIVE_MODE) {
      this.creativeT -= dt;
      if (this.creativeT <= 0) {
        this.creativeT = 0.5;
        if (this.ensureCreativeUnlocks()) {
          this.refreshCounts();
          this.refreshHotbar();
          if (this.modalOpen) this.refreshPanel();
        }
      }
    }
    // Relógio do jogo: dia/noite, rebrota e bicho leem a mesma hora.
    this.gameHours = advanceGameHours(this.gameHours, dt);
    this.wildlife.gameHours = this.gameHours;
    this.clockSaveT -= dt;
    if (this.clockSaveT <= 0) {
      this.clockSaveT = 20;
      this.save();
    }
    if (this.clockEl) {
      const season = seasonAt(this.gameHours);
      // Calendário reduzido (v12): estação + dia dela, sem
      // mês/ano/data — base para tribo/plantio/colheita depois.
      const text = `${formatHour(this.hour)} · ${dayPeriod(this.hour)}`
        + ` · ${season.label} · dia ${season.dayInSeason + 1} de ${SEASON_DAYS}`;
      if (text !== this.lastClockText) {
        this.lastClockText = text;
        this.clockEl.textContent = text;
      }
    }
    this.mapDrawT -= dt;
    if (this.mapDrawT <= 0) {
      this.mapDrawT = 0.25;
      this.drawTestMap(playerPos);
    }
    // Fontes em rodízio amortizado (v4): poucos conjuntos por
    // quadro, orçamento pequeno de trocas — urgente perto
    // continua na hora dentro de cada conjunto.
    {
      const sets = this.streamSets;
      const perFrame = Math.min(5, sets.length);
      for (let i = 0; i < perFrame; i++) {
        sets[this.streamCursor % sets.length]
          .updateVisibility(camera.position, 2);
        this.streamCursor++;
      }
    }
    camera.getWorldDirection(tmpDir);
    this.currentPlayerPos = playerPos;
    // Janela lendo a luz real (v16): vidro/emissivo/luz interna
    // acompanham a hora do jogo juntos.
    this.updateVillageLighting(
      sunState(this.hour).daylight, playerPos.x, playerPos.z,
    );
    this.lastPlayerPos.copy(playerPos);
    this.playerPoseKnown = true;
    // Queda de objetos/vegetação e pose de estruturas (v13).
    this.updateFallingItems(dt);
    this.vegetation.updateExcavation(
      dt,
      (x, z) => this.groundHeightAt(x, z),
      (x, z) => this.wildlife.depressionAt(x, z),
      this.excavationCenter,
    );
    this.exploration.update(dt);
    // Moradores da vila (v10): rotina/percepção com a velocidade
    // real do jogador; obstáculos são os colisores da vila e das
    // construções/embarcações (sem os fechamentos só-pra-bicho).
    if (this.npcs) {
      const playerSpeed = this.hasPrevPos && dt > 0
        ? Math.hypot(
          playerPos.x - this.prevPlayerPos.x,
          playerPos.z - this.prevPlayerPos.z,
        ) / dt : 0;
      this.npcObstacleT -= dt;
      if (this.npcObstacleT <= 0) {
        this.npcObstacleT = 0.5;
        this.npcObstacles = [
          ...(this.exploration.village?.colliders ?? [])
            .filter((c) => c.radius > 0 && !c.animalOnly),
          ...this.dynamicColliders('animal')
            .filter((c) => c.radius > 0 && c.radius < 3.2),
        ];
      }
      this.npcs.update(
        dt,
        { x: playerPos.x, z: playerPos.z, speed: playerSpeed },
        this.hour, this.npcObstacles,
        {
          animals: this.wildlife.perceivedAnimals(),
          rain: this.rainHere(0, 34),
        },
      );
    }
    this.updatePlacedPoses(dt);
    this.updateStructureBillboards(camera.position);
    this.lastCamDir.copy(tmpDir);
    this.updateSurvival(dt, playerPos);
    const touch = document.body.classList.contains('touch');
    // Lança longa alcança mais longe (haste tripla).
    const reach = CONFIG.resources.interactRadius + toolReachBonus(this.equipped()?.kind);

    // Armar fogueira: a prévia segue a mira no chão.
    if (this.placement) this.updatePlacementPreview();
    if (this.yardPlacementMode) this.updateYardPreview();
    // Troncos físicos: física leve, segurado e arrastado.
    this.updateLogs(
      dt, playerPos, tmpDir,
      this.hasPrevPos
        ? Math.hypot(
          playerPos.x - this.prevPlayerPos.x,
          playerPos.z - this.prevPlayerPos.z,
        ) : 0,
    );

    // Queima por tempo real: cada combustível consome o seu tempo;
    // acabando tudo, restam cinzas e pedras (sem apagar por prazo).
    const nowMs = performance.now();
    let campfireChanged = false;
    let roastingActive = false;
    for (const pl of this.placed) {
      if (!isCampfireKind(pl.kind) || !pl.fire) continue;
      const visual = this.fireVisuals.get(pl);
      if (pl.fire.state === 'acesa') {
        const rawIntensity = fireIntensity(pl.kind, pl.fire);
        // Chuva só sob a cortina da nuvem densa (v9): fogueira
        // fora da célula não esfria nem apaga.
        const rainHere = this.rainHere(pl.x, pl.z);
        const intensity = rawIntensity * (1 - rainHere * 0.55);
        const advanced = advanceCampfire(
          pl.fire, dt * (1 + rainHere * 0.3),
        );
        // Água encostando apaga na hora (v9): fogueira armada
        // perto da água que desceu/foi escavada até a linha
        // d'água chiando apaga, combustível molhado guardado.
        if (advanced.fire.state === 'acesa'
          && this.groundHeightAt(pl.x, pl.z) <= 0.04) {
          advanced.fire.state = 'apagada';
          advanced.fire.lastBurnAt = undefined;
          this.rainDousing.set(pl, 0);
          sounds.wildfire('apagou', pl);
          sounds.smother(pl);
          campfireChanged = true;
          this.showTextPopup(
            'A água encostou e apagou a fogueira — a madeira ficou molhada',
            pl.kind,
          );
        } else if (rainHere > 0.55
          && advanced.fire.state === 'acesa') {
          // Chuva apaga conforme a força (v9): forte derruba
          // até fogueira boa com o tempo; fraca só esfria.
          const exposure = (this.rainDousing.get(pl) ?? 0)
            + dt * (rainHere - 0.35) * Math.max(0.25, 1.6 - rawIntensity)
              * (pl.kind === 'fogueira_grande' ? 0.45 : 1);
          this.rainDousing.set(pl, exposure);
          if (exposure > 6) {
            advanced.fire.state = 'apagada';
            advanced.fire.lastBurnAt = undefined;
            this.rainDousing.set(pl, 0);
            sounds.rainOnFire(pl);
            sounds.smother(pl);
            campfireChanged = true;
            this.showTextPopup(
              'A chuva apagou a fogueira — o combustível ficou guardado',
              pl.kind,
            );
          }
        } else {
          this.rainDousing.set(pl, 0);
        }
        pl.fire = advanced.fire;
        if (pl.fire.state === 'acesa') pl.fire.lastBurnAt = Date.now();
        if (advanced.burnedOut) {
          sounds.smother(pl);
          campfireChanged = true;
          this.showTextPopup(
            pl.kind === 'fogueira_grande'
              ? 'A fogueira grande queimou até as cinzas'
              : 'A fogueira queimou até as cinzas', pl.kind,
          );
        }
        // Carne no tripé assa sozinha com o fogo aceso, vira
        // sozinha e queima se esquecida depois de pronta.
        const meat = pl.tripe?.meat;
        if (meat && !meat.burned) {
          roastingActive = true;
          const result = advanceRoast(meat, dt, heatRate(intensity));
          pl.tripe!.meat = result.state;
          for (const event of result.events) {
            if (event === 'virou') {
              sounds.roastFlip(pl);
              this.showTextPopup(`O ${this.roastFoodLabel(result.state)} virou no tripé`, 'tripe');
            } else if (event === 'pronta' && !result.state.notifiedReady) {
              result.state.notifiedReady = true;
              sounds.roastReady(false, pl);
              this.showTextPopup(`${ITEM_META[this.roastResultItem(result.state)].label} no tripé!`, this.roastResultItem(result.state));
              campfireChanged = true;
            } else if (event === 'queimou' && !result.state.notifiedBurned) {
              result.state.notifiedBurned = true;
              sounds.roastReady(true, pl);
              this.showTextPopup('Queimou no tripé — esquecido no fogo', 'carne_queimada');
              campfireChanged = true;
            }
          }
          if (result.events.length > 0) campfireChanged = true;
        }
      }
      if (visual) this.refreshCampfireFuel(pl, visual);
      // Cor/giro da carne pendurada acompanham o assado.
      if (visual?.tripeMeat && pl.tripe?.meat) {
        const meat = pl.tripe.meat;
        (visual.tripeMeat.material as THREE.MeshStandardMaterial)
          .color.setHex(meatColorHex(meat));
        const target = meat.side * Math.PI;
        visual.tripeFlipAngle += (target - visual.tripeFlipAngle)
          * Math.min(1, dt * 3.5);
        visual.tripeMeat.rotation.y = visual.tripeFlipAngle;
        if (visual.tripeMeatGroup) {
          visual.tripeMeatGroup.rotation.z = Math.sin(nowMs * 0.0016 + visual.phase) * 0.045;
        }
      }
    }
    // Espeto segurado: estica sobre o fogo mantendo o clique,
    // recua ao soltar; só assa esticado, mirando fogo aceso.
    const skewerEquipped = this.equipped()?.kind === 'espeto';
    if (this.roastHold && !this.canRoastHold()) this.roastHold = false;
    const roastTarget = this.roastHold ? 1 : 0;
    const roastRate = this.roastHold ? dt / 0.35 : dt / 0.3;
    this.roastAmount += Math.max(-roastRate,
      Math.min(roastRate, roastTarget - this.roastAmount));
    if (this.skewerMeat) {
      const target = this.skewerMeat.roast.side * Math.PI;
      this.skewerFlipAngle += (target - this.skewerFlipAngle)
        * Math.min(1, dt * 4);
    }
    if (this.roastHold && this.roastAmount > 0.85 && this.skewerMeat
      && this.aimedCampfire?.fire?.state === 'acesa') {
      roastingActive = true;
      const pl = this.aimedCampfire;
      const intensity = fireIntensity(pl.kind as CampfireKind, pl.fire!)
        * (1 - this.rainHere(pl.x, pl.z) * 0.55);
      const result = advanceRoast(
        this.skewerMeat.roast, dt, heatRate(intensity),
      );
      this.skewerMeat.roast = result.state;
      for (const event of result.events) {
        if (event === 'lado-assado' && !result.state.notifiedSide) {
          result.state.notifiedSide = true;
          this.showTextPopup('Lado assado — solte e aperte de novo para virar', 'espeto');
        } else if (event === 'pronta' && !result.state.notifiedReady) {
          result.state.notifiedReady = true;
          sounds.roastReady(false, pl);
          this.showTextPopup(`${ITEM_META[this.roastResultItem(result.state)].label} no espeto!`, this.roastResultItem(result.state));
          campfireChanged = true;
        } else if (event === 'queimou' && !result.state.notifiedBurned) {
          result.state.notifiedBurned = true;
          sounds.roastReady(true, pl);
          this.showTextPopup('Queimou no espeto — passou do ponto', 'carne_queimada');
          campfireChanged = true;
        }
      }
      // Galho fresco aguenta a chama, mas gasta: ~6% por assada
      // completa, então dura muitas assadas antes de quebrar.
      this.skewerWearAcc += dt;
      if (this.skewerWearAcc >= 1) {
        this.skewerWearAcc = 0;
        const tool = this.equipped();
        if (tool?.kind === 'espeto') {
          this.wearTool(tool, 0.01);
          if (!this.crafted.some((c) => c.id === tool.id) && this.skewerMeat) {
            this.skewerMeat = null;
            this.roastHold = false;
            this.gainItem('carne_queimada', 1);
            this.showTextPopup('O espeto quebrou — a comida caiu no fogo e queimou', 'carne_queimada');
          }
        }
      }
      this.refreshHand();
      this.refreshPrompt();
    }
    if (roastingActive) {
      this.roastSaveT += dt;
      if (this.roastSaveT >= 5) {
        this.roastSaveT = 0;
        this.save();
      }
    }
    if (campfireChanged) {
      this.refreshPrompt();
      this.refreshCampfirePanel();
      this.save();
    }
    // Gesto de acender/abafar com progresso visível no painel.
    if (this.fireGesture) {
      this.fireGesture.t += dt;
      const fill = document.getElementById('campfire-progress-fill');
      if (fill) {
        fill.style.width = `${Math.min(100, (this.fireGesture.t / this.fireGesture.duration) * 100)}%`;
      }
      if (this.fireGesture.t >= this.fireGesture.duration) this.finishFireGesture();
    }
    if (this.panelCampfire) {
      this.panelRefreshT += dt;
      if (this.panelRefreshT >= 1) {
        this.panelRefreshT = 0;
        this.refreshCampfirePanel();
      }
    }

    // Candidatos: recursos, exploração e árvores (com machado na mão).
    type Candidate =
      | { kind: 'resource'; item: ResourceItem; score: number }
      | { kind: 'extra'; extra: Interactable; score: number }
      | { kind: 'tree'; index: number; score: number }
      | { kind: 'rock'; index: number; score: number };
    let best: Candidate | null = null;
    // Mira precisa (regra do Thiago): tolerância diminuída — antes
    // dot > 0,86 (ou perto < 1,3 m) e celular aceitava dist < 2,6 com
    // dot > 0,15; agora dot > 0,94 (ou < 0,9 m) e celular dist < 1,7
    // com dot > 0,55. Alvo grande (componente do casco) usa o raio
    // angular dele, com piso de precisão. Apontar de verdade coleta.
    const consider = (
      pos: THREE.Vector3,
      make: (score: number) => Candidate,
      aimRadius = 0,
    ): void => {
      tmpVec.copy(pos).sub(playerPos);
      const dist = tmpVec.length();
      if (dist > reach + aimRadius) return;
      const dot = tmpVec.normalize().dot(tmpDir);
      const angular = aimRadius > 0
        ? Math.max(0.9, Math.cos(Math.atan2(aimRadius, Math.max(dist, 0.01))))
        : 0.94;
      const aimedOk = dot > angular || dist < 0.9;
      const nearOk = touch && dist < 1.7 && dot > 0.55;
      if (!aimedOk && !nearOk) return;
      const score = dist - dot * 1.2;
      if (!best || score < best.score) best = make(score);
    };

    this.itemGrid?.forEachNear(playerPos.x, playerPos.z, reach + 4, (item) => {
      if (!item.available || item.body.airborne) return;
      consider(tmpVec.set(item.x, item.y + 0.45, item.z), (score) => ({ kind: 'resource', item, score }));
    });
    for (const extra of this.interactables) {
      if (!extra.available()) continue;
      consider(extra.position, (score) => ({ kind: 'extra', extra, score }), extra.aimRadius ?? 0);
    }
    // Pedras do cenário: todas miráveis (o prompt diz o requisito).
    // Alcance medido até a borda da pedra, não até o centro.
    this.rockGrid?.forEachNear(
      playerPos.x, playerPos.z, reach + 4, ({ index }) => {
      const rock = this.vegetation.rockSpots[index];
      if (this.rockRemaining(index) <= 0) return;
      tmpVec.set(rock.x, rock.y + rockVisualScale(rock.scale) * 0.45, rock.z).sub(playerPos);
      const dist = Math.max(0, tmpVec.length() - rockVisualScale(rock.scale) * 0.7);
      if (dist > reach) return;
      const dot = tmpVec.normalize().dot(tmpDir);
      const aimedOk = dot > 0.92 || dist < 0.9;
      const nearOk = touch && dist < 1.7 && dot > 0.55;
      if (!aimedOk && !nearOk) return;
      const score = dist - dot * 1.2 + 0.15;
      if (!best || score < best.score) best = { kind: 'rock', index, score };
      });
    if (this.equipped()) {
      this.treeGrid?.forEachNear(
        playerPos.x, playerPos.z, reach + 4, ({ index }) => {
          const tree = this.vegetation.treeSpots[index];
          const state = this.treeState.get(index);
          if (state && state.felledUntil > Date.now()) return;
          consider(
            tmpVec.set(tree.x, tree.y + 1.3 * tree.scale, tree.z),
            (score) => ({ kind: 'tree', index, score: score + 0.25 }),
          );
        },
      );
    }

    const chosen = best as Candidate | null;
    // Camada 4: animais se movem sempre; carcaça/soterrado/aterrar
    // entram na mira junto com o resto.
    this.wildlife.update(dt, playerPos, tmpDir, this.lastSpeed);
    this.updateMarine(dt, playerPos);
    const layer4 = this.wildlife.aimed(
      playerPos, tmpDir, reach, this.equipped()?.kind === 'pa',
    );
    const animalInfo = this.wildlife.aimedAnimalInfo(playerPos, tmpDir, reach);
    this.aimedAnimalLabel = animalInfo?.label ?? null;
    this.aimedAnimalPrompt = animalInfo?.prompt ?? null;
    this.aimedAnimalInteractable = animalInfo?.interactable ?? false;
    if (layer4?.label !== this.aimedLayer4?.label) {
      this.aimedLayer4 = layer4;
    } else if (layer4) {
      this.aimedLayer4 = layer4;
    }
    // Fogueira mirada em qualquer estado (assar no espeto/tripé,
    // acender, painel). Carne solta não assa mais.
    this.aimedCampfire = null;
    for (const pl of this.placed) {
      if (!isCampfireKind(pl.kind) || !pl.fire) continue;
      tmpVec.set(pl.x, pl.y - (pl.drop ?? 0) + 0.5, pl.z).sub(playerPos);
      const dist = tmpVec.length();
      if (dist > reach + 0.4) continue;
      if (tmpVec.normalize().dot(tmpDir) > 0.82 || dist < 1.2) {
        this.aimedCampfire = pl;
        break;
      }
    }
    this.updatePortableFire(dt, playerPos);
    this.updateWildfire(dt, playerPos);
    this.updateBoatSinking(dt, playerPos);
    this.updateFishing(dt, playerPos);
    this.updateBoat(dt, playerPos);
    if (!this.active) return; // rebasing trocou a ilha neste quadro
    this.updateSwimCrossing(dt, playerPos);
    if (!this.active) return;
    this.updatePresses(dt);
    this.updateDistillers(dt);
    this.updatePortAlarm(dt);
    // Lampião/barco mirados (recolher/embarcar).
    this.aimedLamp = null;
    this.aimedBoat = null;
    this.aimedPress = null;
    this.aimedDistiller = null;
    if (!this.boatAboard) {
      for (const pl of this.placed) {
        const isBoat = isBoatKind(pl.kind);
        if (pl.kind !== 'lampiao' && !isBoat
          && !(pl.kind === 'prensa_papel' && !pl.collapsed)
          && !(pl.kind === 'destilador' && !pl.collapsed)) continue;
        if (pl.kind === 'navio') {
          // Mira no ponto mais perto do convés: o centro do
          // casco comprido fica longe demais do píer.
          const local = boatWorldToLocal(pl, playerPos.x, playerPos.z);
          const spec = BOAT_DECK_SPECS.navio;
          const near = boatLocalPointToWorld(
            pl,
            Math.max(-spec.halfWidth, Math.min(spec.halfWidth, local.x)),
            spec.deckY,
            Math.max(-spec.halfLength, Math.min(spec.halfLength, local.z)),
          );
          tmpVec.set(near.x, near.y, near.z).sub(playerPos);
        } else {
          tmpVec.set(pl.x, pl.y + (isBoat ? 0.5 : 0.55), pl.z)
            .sub(playerPos);
        }
        const dist = tmpVec.length();
        const maxDist = pl.kind === 'navio' ? reach + 2.8
          : isBoat ? reach + 1.6 : reach + 0.3;
        if (dist > maxDist) continue;
        if (tmpVec.normalize().dot(tmpDir) > (pl.kind === 'navio' ? 0.5 : 0.8)
          || dist < (pl.kind === 'navio' ? 2.4 : 1.4)) {
          if (pl.kind === 'lampiao') this.aimedLamp = pl;
          else if (pl.kind === 'prensa_papel') this.aimedPress = pl;
          else if (pl.kind === 'destilador') this.aimedDistiller = pl;
          else this.aimedBoat = pl;
        }
      }
    }
    this.aimedRubble = null;
    // Escombro de mesa/abrigo desabado: coletável mirando nele.

    let rubbleDist = Infinity;
    for (const pl of this.placed) {
      if (!pl.collapsed || (pl.kind !== 'mesa' && pl.kind !== 'prensa_papel'
        && pl.kind !== 'abrigo' && pl.kind !== 'abrigo_reforcado'
        && pl.kind !== 'torre_vigia' && pl.kind !== 'destilador')) continue;
      tmpVec.set(pl.x, pl.y - (pl.drop ?? 0) + 0.4, pl.z).sub(playerPos);
      const dist = tmpVec.length();
      if (dist > reach + 0.7 || dist >= rubbleDist) continue;
      if (tmpVec.normalize().dot(tmpDir) > 0.8 || dist < 1.3) {
        this.aimedRubble = pl;
        rubbleDist = dist;
      }
    }
    this.aimedLog = this.heldLog() || this.yardPlacementMode
      ? null
      : this.findAimedLog(playerPos, tmpDir, reach);
    this.setAimed(chosen?.kind === 'resource' && !this.aimedLayer4 && !this.aimedLog ? chosen.item : null);
    this.setAimedExtra(chosen?.kind === 'extra' ? chosen.extra : null);
    this.setAimedTree(chosen?.kind === 'tree' ? chosen.index : null);
    this.setAimedRock(chosen?.kind === 'rock' ? chosen.index : null);

    // Concha-recipiente: na água (vadear/nadar), encher; com água e
    // sem concha vazia, beber. Prompt só sem alvo mirado.
    const inWater = this.groundHeightAt(playerPos.x, playerPos.z) < -0.05;
    const rainingHere = this.rainHere(playerPos.x, playerPos.z) > 0.35;
    const nextWater = this.boatAboard || this.deckBoat ? null
      : rainingHere && !inWater && this.inventory.concha > 0
      ? 'encher-chuva'
      : inWater && this.inventory.concha > 0
        ? 'encher'
        : inWater && this.inventory.concha_agua > 0
          ? 'beber'
          : null;
    if (nextWater !== this.waterAction) this.waterAction = nextWater;
    // Fonte de água doce: poço da praça da vila, mirado ou bem perto.
    if (this.islandId === 'vila' && !this.boatAboard && !this.deckBoat) {
      tmpVec.set(
        VILLAGE_CENTER.x,
        this.groundHeightAt(VILLAGE_CENTER.x, VILLAGE_CENTER.z) + 1.1,
        VILLAGE_CENTER.z,
      ).sub(playerPos);
      const wellDist = tmpVec.length();
      this.aimedWell = wellDist <= 4.2
        && (wellDist < 2.3 || tmpVec.normalize().dot(tmpDir) > 0.55);
    } else {
      this.aimedWell = false;
    }
    // Tanque do navio (Camada 7): válvula acompanha o casco —
    // alcançável do píer atracado ou do convés com ele fora.
    // No leme não rouba pilotando.
    this.aimedShip = null;
    if (!this.boatAboard) {
      for (let i = 0; i < VILLAGE_SHIPS.length; i++) {
        const pos = this.shipTankWorld(i);
        if (!pos) continue;
        tmpVec.set(pos.x, pos.y, pos.z).sub(playerPos);
        const shipDist = tmpVec.length();
        if (shipDist <= 5.0
          && (shipDist < 2.8 || tmpVec.normalize().dot(tmpDir) > 0.45)) {
          this.aimedShip = i;
          break;
        }
      }
    }
    // Morador para conversar (v12): de perto e mirando nele.
    // No leme/convés o E é do barco, então não mira conversa.
    this.aimedNpc = this.npcs && !this.boatAboard && !this.deckBoat
      ? this.npcs.aimedIndex(
        playerPos, tmpDir, touch ? 0.45 : 0.82,
      )
      : null;
    // Nome conhecido só mirando e no alcance (v13); no leme/
    // convés a mira é do barco e o rótulo some junto.
    this.npcs?.updateLabelAim(
      playerPos,
      this.boatAboard || this.deckBoat ? { x: 0, z: 0 } : tmpDir,
      touch ? 1.9 : 1,
    );
    this.refreshPrompt();

    if (this.aimed) {
      this.ringPhase += dt * 3.2;
      const pulse = 1 + Math.sin(this.ringPhase) * 0.1;
      this.ring.scale.setScalar(pulse * this.aimed.scale);
      this.ring.position.y = this.aimed.y + 0.06;
    } else if (this.aimedRock !== null) {
      const rock = this.vegetation.rockSpots[this.aimedRock];
      this.ringPhase += dt * 3.2;
      const pulse = 1 + Math.sin(this.ringPhase) * 0.08;
      const frac = this.rockRemaining(this.aimedRock) / rockYield(rock.scale);
      this.ring.scale.setScalar(pulse * Math.max(0.55, rockVisualScale(rock.scale, frac)));
      this.ring.position.set(rock.x, rock.y + 0.06, rock.z);
    }

    // Viewmodel: posição pelo frustum (celular em pé incluso),
    // balanço ao andar e golpe ao usar — mão e ferramenta juntas.
    this.layoutHand(camera);
    if (this.hasPrevPos && dt > 0) {
      const speed = Math.hypot(
        playerPos.x - this.prevPlayerPos.x,
        playerPos.z - this.prevPlayerPos.z,
      ) / dt;
      // Montado, a velocidade que o mundo percebe soma a do
      // bicho; o passo do jogador, não — quem anda é o bicho.
      const rideNow = this.wildlife.rideState;
      this.lastSpeed = rideNow
        ? Math.hypot(speed, rideNow.speed) : speed;
      // Sobre o convés, ser carregado pelo casco não balança a
      // mão: só o passo relativo ao barco conta (v4).
      const relativeSpeed = this.deckBoat && dt > 0
        ? Math.hypot(
          playerPos.x - this.prevPlayerPos.x - this.deckCarry.x,
          playerPos.z - this.prevPlayerPos.z - this.deckCarry.z,
        ) / dt
        : speed;
      const target = Math.min(
        1, (rideNow ? rideNow.speed : relativeSpeed) / 4.6,
      );
      this.bobAmount += (target - this.bobAmount) * Math.min(1, dt * 6);
      // A fase do balanço avança pela distância do passo, no
      // bloco de som abaixo — mão e som no mesmo ciclo.
    }
    // --- Som pelo lugar e pelo gesto (v24) ---
    sounds.setListener(
      playerPos.x, playerPos.y, playerPos.z, tmpDir.x, tmpDir.z,
    );
    {
      const ground = this.groundHeightAt(playerPos.x, playerPos.z);
      const feetY = playerPos.y - CONFIG.player.eyeHeight;
      // Ambiente pela distância real da costa (v25): mar forte na
      // praia e some no interior da ilha grande; mata pelo campo
      // de densidade; vento por altura e exposição da costa.
      const coast = coastMetrics(playerPos.x, playerPos.z);
      const sea = Math.min(1, Math.max(0,
        1 - Math.max(0, coast.inland) / 85
        + (ground < 1.2 ? 0.25 : 0)
        - Math.max(0, ground - 2) * 0.05));
      const forest = Math.min(1, Math.max(0,
        sourceDensity(playerPos.x, playerPos.z, ground) * 1.15
        * (ground > 0.7 ? 1 : 0.25)));
      const wind = Math.min(1, Math.max(0,
        (Math.max(0, ground) - 3) / 14
        + (coast.inland < 12 ? 0.25 : 0)));
      sounds.ambient(sea, forest,
        Math.min(1, wind + this.weatherWind * 0.55));
      let nearestFire: PlacedStructure | null = null;
      let nearestDist = Infinity;
      let nearestIntensity = 0;
      for (const pl of this.placed) {
        if (!isCampfireKind(pl.kind) || pl.fire?.state !== 'acesa') continue;
        const dist = Math.hypot(pl.x - playerPos.x, pl.z - playerPos.z);
        if (dist < nearestDist) {
          nearestDist = dist;
          nearestFire = pl;
          nearestIntensity = fireIntensity(pl.kind, pl.fire);
        }
      }
      sounds.fire(nearestFire, nearestIntensity);
      const sizzlePos = this.roastHold && this.aimedCampfire
        ? this.aimedCampfire
        : nearestFire?.tripe?.meat && !nearestFire.tripe.meat.burned
          ? nearestFire : null;
      sounds.sizzle(!!sizzlePos && roastingActive, sizzlePos ?? undefined);
      // Passo por distância real, superfície pelo chão real.
      const moved = this.hasPrevPos
        ? Math.hypot(
          playerPos.x - this.prevPlayerPos.x - this.deckCarry.x,
          playerPos.z - this.prevPlayerPos.z - this.deckCarry.z,
        ) : 0;
      const stepSpeed = dt > 0 ? moved / dt : 0;
      this.bodySpeed = stepSpeed;
      this.bodyMoveYaw = moved > 0.001 && this.hasPrevPos
        ? Math.atan2(
          playerPos.x - this.prevPlayerPos.x - this.deckCarry.x,
          playerPos.z - this.prevPlayerPos.z - this.deckCarry.z,
        ) : null;
      const onDeck = this.deckBoat !== null;
      const atHelm = this.boatAboard !== null;
      const deckTop = this.deckBoat && isBoatKind(this.deckBoat.kind)
        ? this.deckBoat.y + BOAT_DECK_SPECS[this.deckBoat.kind].deckY
        : ground;
      const inWater = !onDeck && !atHelm && ground < -0.35;
      const ride = this.wildlife.rideState;
      // Em cima do dorso/convés não é voo: sem passo fantasma,
      // sem aterrissagem genérica — subir/cair têm som próprio.
      const supportY = onDeck ? deckTop : ground;
      const airborne = !ride && !atHelm && !inWater
        && feetY - supportY > 0.32;
      // Superfície construída da vila manda no passo (v27):
      // piso da casa tem som próprio de assoalho, varanda/
      // degrau/ponte são madeira, praça/calçada/fundação são
      // pedra, horta é terra — lido do apoio real sob o pé.
      const villageKind = (() => {
        if (onDeck) return null;
        let best: { kind: string; dy: number } | null = null;
        for (const hit of this.exploration.villageSupportCandidatesAt(
          playerPos.x, playerPos.z,
        )) {
          const dy = Math.abs(hit.y - feetY);
          if (dy <= 0.4 && (!best || dy < best.dy)) {
            best = { kind: hit.kind, dy };
          }
        }
        // Ruína da origem (v30): laje/parede de pedra sob o pé
        // soa pedra, lido do apoio real dela.
        const ruinY = this.exploration.ruinPlatformHeightAt(
          playerPos.x, playerPos.z, feetY,
        );
        if (ruinY !== null && Math.abs(ruinY - feetY) <= 0.4) {
          return 'ruina';
        }
        return best?.kind ?? null;
      })();
      const surface = onDeck ? 'madeira' as const
        : villageKind === 'piso' ? 'piso-casa' as const
        : villageKind !== null && (
          villageKind === 'varanda' || villageKind === 'degrau'
          || villageKind === 'ponte' || villageKind === 'rampa'
          || villageKind.startsWith('mobilia-')
        ) ? 'madeira' as const
        : villageKind === 'horta' ? 'terra' as const
        : villageKind !== null ? 'pedra' as const
        : ground < 0.12 ? 'agua' as const
        : this.wildlife.depressionAt(playerPos.x, playerPos.z) > 0.12
          ? 'terra' as const
          : terrainSlope(playerPos.x, playerPos.z) > 0.55 ? 'pedra' as const
          : ground < 0.85 ? 'areia' as const : 'grama' as const;
      // Assoalho rangendo ao cruzar o vão entre cômodos (v27):
      // nasce da troca real de cômodo andando, com respiro
      // para não virar metralhadora no limiar.
      this.roomCreakCooldown = Math.max(0, this.roomCreakCooldown - dt);
      const villageRoom = this.exploration.villageRoomAt(
        playerPos.x, playerPos.z,
      );
      if (villageRoom && this.lastVillageRoom
        && villageRoom !== this.lastVillageRoom
        && moved > 0 && !airborne && this.roomCreakCooldown <= 0) {
        sounds.houseFloorCreak();
        this.roomCreakCooldown = 1.4;
      }
      this.lastVillageRoom = villageRoom;
      if (inWater && !this.wasInWater && this.lastSpeed > 1.2) {
        sounds.splash(true);
      } else if (!inWater && this.wasInWater) {
        sounds.splash(false);
      }
      this.landingSuppressT = Math.max(0, this.landingSuppressT - dt);
      if (ride) {
        this.wasAirborne = false;
        this.airApexY = feetY;
        this.stepAcc = 0;
        this.landingSuppressT = 0.16;
        // Mão balança com a passada do bicho, não com passo meu.
        this.bobPhase += dt * ride.speed * 1.7;
      } else if (this.wasRiding && airborne) {
        // Saiu/foi derrubado do dorso: queda de verdade a
        // partir da altura do dorso, sem som de pulo inventado.
        this.wasAirborne = true;
        this.airApexY = Math.max(feetY, this.prevFeetY);
      }
      if (airborne) {
        if (!this.wasAirborne) {
          this.airApexY = Math.max(feetY, this.prevFeetY);
          if (feetY > this.prevFeetY + 0.02) sounds.jump();
        }
        this.airApexY = Math.max(this.airApexY, feetY);
        // No ar não acumula passo: andar/correr pressionado não
        // vira passo fantasma ao tocar o chão.
        this.bobAmount += (0 - this.bobAmount) * Math.min(1, dt * 8);
      } else if (this.wasAirborne && !inWater) {
        // Aterrissagem primeiro, sem passo por cima: força pela
        // altura real da queda (ápice → toque) e pelo solo.
        const fallHeight = Math.max(0, this.airApexY - feetY);
        if (fallHeight > 0.28) {
          sounds.land(surface, fallHeight, stepSpeed);
        }
        this.stepAcc = 0;
        this.landingSuppressT = 0.16;
        this.bobPhase = -Math.PI / 4;
      }
      this.wasInWater = inWater;
      this.wasAirborne = airborne;
      this.wasRiding = !!ride;
      this.prevFeetY = feetY;
      if (!ride && !atHelm && !airborne && moved > 0 && stepSpeed > 0.4) {
        const stride = footstepStride(inWater);
        this.stepAcc += moved;
        // Balanço da mão no mesmo ciclo do passo: π de fase por
        // passada, vale do balanço no toque do pé.
        this.bobPhase += (moved / stride) * Math.PI;
        if (this.landingSuppressT > 0) {
          // Segura sem perder o ritmo: o próximo passo nasce da
          // distância depois do toque, nunca sobre a aterrissagem.
          this.stepAcc = Math.min(this.stepAcc, stride * 0.92);
        } else {
          let guard = 0;
          while (this.stepAcc >= stride && guard++ < 2) {
            this.stepAcc -= stride;
            if (inWater) sounds.swimStroke(stepSpeed);
            else sounds.step(surface, stepSpeed, this.stepFoot++);
          }
          if (this.stepAcc >= stride) this.stepAcc = stride * 0.5;
        }
      } else if (!ride && !atHelm && !airborne && stepSpeed <= 0.4) {
        // Parou: próximo arranque começa o ciclo, sem passo herdado.
        this.stepAcc = Math.min(this.stepAcc, footstepStride(inWater) * 0.35);
      }
    }
    this.prevPlayerPos.copy(playerPos);
    this.hasPrevPos = true;
    const bobY = Math.sin(this.bobPhase * 2) * 0.014 * this.bobAmount;
    const bobX = Math.cos(this.bobPhase) * 0.01 * this.bobAmount;
    let swing = 0;
    // Golpe da ferramenta grande é mais lento (peso): a mesma
    // duração vale para a interpolação inicial→final do braço
    // importado e para o gesto do conjunto na mão procedural.
    // Mão vazia gesticula um pouco mais devagar, para o gesto
    // ler na tela (v6); ferramenta segue o peso dela.
    const swingSpeed = this.equipped()
      ? 3.4 * toolSwingFactor(this.equipped()!.kind)
      : 2.2;
    if (this.swingT < this.prevSwingT) this.armView?.swing(1 / swingSpeed);
    this.prevSwingT = this.swingT;
    // Espeto assando: a fração inicial→final é a do clique
    // segurado (mesma pose da lança). Comer do espeto ou gesto
    // no ar (v5) usa o golpe normal, sem a pose de assar
    // apagar a animação do clique.
    const skewerGesture = this.equipped()?.kind === 'espeto'
      && !this.roastHold
      && (this.skewerEatAnim !== null || this.swingT < 1);
    if (this.equipped()?.kind === 'espeto' && !skewerGesture) {
      this.armView?.setHoldAmount(this.roastAmount);
      swing = this.roastAmount;
    } else {
      this.armView?.setHoldAmount(null);
    }
    this.armView?.update(dt);
    if (this.swingT < 1) {
      this.swingT = Math.min(1, this.swingT + dt * swingSpeed);
      if (!this.roastHold && !this.skewerEatAnim) {
        swing = Math.sin(this.swingT * Math.PI);
      }
    }
    // Comer do espeto (v5): leva à boca aproximando do centro
    // como a concha; a carne some na mordida, no meio do gesto,
    // e o som de comer nasce nesse instante. Trocar de mão ou
    // coletar no meio cancela sem comer.
    let skewerSip = 0;
    if (this.skewerEatAnim) {
      if (!this.skewerReady()) {
        this.skewerEatAnim = null;
      } else {
        this.skewerEatAnim.t = Math.min(
          1, this.skewerEatAnim.t + dt / 0.85,
        );
        skewerSip = Math.sin(this.skewerEatAnim.t * Math.PI);
        if (this.skewerEatAnim.t >= 0.52
          && !this.skewerEatAnim.consumed) {
          this.skewerEatAnim.consumed = true;
          const item = this.roastResultItem(this.skewerMeat!.roast);
          this.skewerMeat = null;
          if (item !== 'carne_queimada') this.discoveries.add(item);
          this.applyEat(item);
          this.refreshHand();
          this.refreshPrompt();
        }
        if (this.skewerEatAnim.t >= 1) this.skewerEatAnim = null;
      }
    }
    // Com o braço importado, o golpe é SÓ a interpolação
    // inicial→final que o Thiago configurou (ferramenta, mão,
    // dedos, cotovelo e ombro): girar/deslocar o conjunto por
    // fora deformaria a posição final dele e poderia mostrar o
    // buraco do ombro. O balanço de andar continua sobre a
    // inicial. Sem o braço (fallback procedural), o conjunto
    // faz o gesto como antes.
    const importedTool = !!this.armView?.ready
      && !this.shellEquipped && !this.shellAnim;
    const groupSwing = importedTool ? 0 : swing;
    // Encher/beber com a concha: a mão mergulha a concha na água
    // ou a leva à boca aproximando do centro, e volta. Beber não
    // gira o conjunto: girar jogava o braço importado na câmera e
    // mostrava o buraco do ombro/interior do antebraço; aproximar
    // em z mantém o corte atrás da câmera o gesto inteiro.
    let shellDip = 0;
    let shellSip = 0;
    if (this.shellAnim) {
      this.shellAnim.t = Math.min(1, this.shellAnim.t + dt / 0.95);
      const wave = Math.sin(this.shellAnim.t * Math.PI);
      if (this.shellAnim.kind === 'encher') shellDip = wave;
      else shellSip = wave;
      this.refreshHand();
      if (this.shellAnim.t >= 1) {
        this.shellAnim = null;
        this.refreshHand();
      }
    }
    // Tocha acesa (v11): mão mais erguida e afastada SÓ com ela
    // acesa — no fallback procedural aqui; com o braço importado
    // quem acerta é POSES_TOCHA_ACESA, sem mexer no conjunto.
    const equippedTool = this.equipped();
    const torchLitHand = !importedTool
      && equippedTool?.kind === 'tocha' && equippedTool.lit === true
      && !this.shellEquipped && !this.shellAnim ? 1 : 0;
    this.handGroup.position.set(
      this.handBase.x + bobX - groupSwing * 0.03
        - shellSip * this.handBase.x * 0.72
        - skewerSip * this.handBase.x * 0.55 + torchLitHand * 0.035,
      this.handBase.y + bobY + groupSwing * 0.035
        - shellDip * 0.16 + shellSip * 0.1 + skewerSip * 0.07
        + torchLitHand * 0.045,
      this.handBase.z - groupSwing * 0.07
        - shellDip * 0.1 + shellSip * 0.25 + skewerSip * 0.18
        - torchLitHand * 0.03,
    );
    // Aperto da empunhadura: no golpe (e ao levar concha/espeto
    // à boca) a mão fecha de leve ao redor do cabo — escala
    // sutil, sem deformar a ferramenta a ponto de ler como erro.
    const squeeze = Math.max(groupSwing, shellSip * 0.7, skewerSip * 0.6);
    this.handGroup.scale.set(
      this.handScale * (1 + squeeze * 0.035),
      this.handScale * (1 - squeeze * 0.02),
      this.handScale * (1 + squeeze * 0.035),
    );
    // Golpe contido no fallback procedural: a amplitude antiga
    // jogava o braço e mostrava a parte de trás/corte do
    // antebraço (observação do Thiago). Com o braço importado,
    // groupSwing é 0 e quem se move é a pose inicial→final dele;
    // aqui restam a inclinação da composição e o balanço de andar.
    this.handGroup.rotation.set(
      0.18 - groupSwing * 0.32 + Math.sin(this.bobPhase * 2) * 0.02 * this.bobAmount
        + shellDip * 0.55 - shellSip * 0.05 - skewerSip * 0.04
        - torchLitHand * 0.22,
      -0.22 - groupSwing * 0.1 + shellSip * 0.18 + skewerSip * 0.12,
      this.handTiltZ - groupSwing * 0.16 + Math.cos(this.bobPhase) * 0.015 * this.bobAmount
        - shellSip * this.handTiltZ * 0.7 - torchLitHand * 0.08,
    );

    // Corpo em terceira pessoa (v16): mesmo estado real do
    // jogador — passo relativo ao convés, nado/voo do main,
    // leme/montado do vínculo, golpe do clique.
    if (this.thirdPerson) {
      const atHelmNow = this.boatAboard !== null;
      const deckTopNow = this.deckBoat && isBoatKind(this.deckBoat.kind)
        ? this.deckBoat.y + BOAT_DECK_SPECS[this.deckBoat.kind].deckY
        : this.boatAboard && isBoatKind(this.boatAboard.kind)
          ? this.boatAboard.y
            + BOAT_DECK_SPECS[this.boatAboard.kind].deckY
          : playerPos.y - CONFIG.player.eyeHeight;
      this.playerBody.update({
        x: playerPos.x, y: playerPos.y, z: playerPos.z,
        feetY: atHelmNow ? deckTopNow
          : playerPos.y - CONFIG.player.eyeHeight,
        // No leme o corpo encara a proa; orbitar a câmera do
        // veículo (v25) não gira o avatar junto.
        viewYaw: atHelmNow && this.boatAboard
          ? this.boatAboard.rot - Math.PI
          : Math.atan2(-tmpDir.x, -tmpDir.z),
        moveYaw: this.bodyMoveYaw,
        speed: this.bodySpeed,
        airborne: this.playerMotion.airborne,
        swimming: this.playerMotion.swimming,
        flying: this.playerMotion.flying,
        atHelm: atHelmNow,
        onDeck: this.deckBoat !== null,
        riding: this.wildlife.rideState !== null,
        swing,
        carryingLog: this.heldLog() !== null,
        // Mãos no comando físico (v26): pegadas do timão/cana
        // no mundo; a câmera não entra nesta conta.
        helmGrip: atHelmNow && this.boatAboard
          ? this.helmGripWorld(this.boatAboard) : null,
        dt,
      });
    }

    const now = Date.now();
    // Fogo orgânico: línguas de chama com fase própria, fumaça e
    // brasas subindo, luz tremulando — tudo conforme a intensidade
    // do combustível que está queimando (grande lê maior).
    for (const pl of this.placed) {
      if (!isCampfireKind(pl.kind) || !pl.fire) continue;
      const visual = this.fireVisuals.get(pl);
      if (!visual) continue;
      const kind = pl.kind;
      const grande = kind === 'fogueira_grande';
      const scale = grande ? 1.42 : 1;
      const gesturing = this.fireGesture?.fire === pl;
      const gestureFrac = gesturing
        ? Math.min(1, this.fireGesture!.t / this.fireGesture!.duration) : 0;
      let intensity = fireIntensity(kind, pl.fire)
        * (1 - this.rainHere(pl.x, pl.z) * 0.55);
      if (gesturing && this.fireGesture!.kind === 'acender') {
        intensity = Math.max(intensity, gestureFrac * 0.45);
      }
      if (gesturing && this.fireGesture!.kind === 'abafar') {
        intensity *= 1 - gestureFrac * 0.85;
      }
      const showFire = intensity > 0.02;
      visual.flames.visible = showFire;
      visual.smoke.visible = showFire || gesturing;
      visual.embers.visible = showFire;
      if (!showFire && !gesturing) {
        visual.light.intensity = 0;
        continue;
      }
      const t = now * 0.001 + visual.phase;
      const flicker = 0.82
        + Math.sin(t * 11.3) * 0.08
        + Math.sin(t * 23.7 + 1.7) * 0.06
        + Math.sin(t * 5.1 + 0.4) * 0.04;
      visual.flames.scale.set(
        (0.55 + intensity * 0.55) * (1 + Math.sin(t * 7.9) * 0.05),
        (0.35 + intensity * 0.85) * flicker,
        (0.55 + intensity * 0.55) * (1 + Math.cos(t * 6.7) * 0.05),
      );
      // Vento leve inclinando a chama, sem virar peça girando.
      visual.flames.rotation.z = Math.sin(t * 2.3) * 0.07 + 0.04;
      visual.flames.rotation.x = Math.cos(t * 1.9) * 0.05;
      for (const tongue of visual.flameTongues) {
        const wave = Math.sin(t * 9.5 + tongue.phase)
          + Math.sin(t * 17.3 + tongue.phase * 2.1) * 0.55;
        tongue.mesh.scale.y = 0.82 + wave * 0.16;
        tongue.mesh.scale.x = 1 - wave * 0.07;
        tongue.mesh.rotation.z = Math.sin(t * 6.1 + tongue.phase) * 0.14;
      }
      visual.light.intensity = (grande ? 19 : 11) * intensity * flicker;
      visual.light.position.x = Math.sin(t * 8.7) * 0.08 * scale;
      visual.light.position.z = Math.cos(t * 7.3) * 0.08 * scale;
      // Fumaça: sobe, abre e deriva com o vento; abafando/acendendo
      // fumega mais do que queimando limpo.
      const smokeBoost = gesturing ? 1.8 : 1 + this.rainHere(pl.x, pl.z) * 1.3;
      const smokePos = visual.smoke.geometry.getAttribute('position') as THREE.BufferAttribute;
      visual.smokeData.forEach((particle, i) => {
        const life = (t * 0.14 * particle.speed * smokeBoost + particle.phase) % 1;
        const drift = life * life * 0.9 * scale;
        smokePos.setXYZ(
          i,
          Math.cos(particle.phase * 40 + t * 0.7) * particle.radius * scale * (0.4 + life) + drift,
          (0.75 + life * (grande ? 3.4 : 2.6)) * scale * (0.5 + intensity * 0.6),
          Math.sin(particle.phase * 40 + t * 0.6) * particle.radius * scale * (0.4 + life),
        );
      });
      smokePos.needsUpdate = true;
      (visual.smoke.material as THREE.PointsMaterial).opacity =
        (gesturing ? 0.5 : 0.3) * Math.min(1, intensity + 0.25);
      const emberPos = visual.embers.geometry.getAttribute('position') as THREE.BufferAttribute;
      visual.emberData.forEach((particle, i) => {
        const life = (t * 0.55 * particle.speed + particle.phase) % 1;
        emberPos.setXYZ(
          i,
          Math.cos(particle.phase * 60 + life * 5) * particle.radius * scale
            + life * life * 0.35 * scale,
          (0.35 + life * (grande ? 2.0 : 1.5)) * scale * (0.5 + intensity * 0.7),
          Math.sin(particle.phase * 60 + life * 4) * particle.radius * scale,
        );
      });
      emberPos.needsUpdate = true;
      (visual.embers.material as THREE.PointsMaterial).opacity = 0.95 * Math.min(1, intensity + 0.2);
    }

    // Arbusto/tufo balança quando o jogador atravessa (resistência
    // visual); ao sair, a instância volta ao repouso uma vez.
    const brushCandidates = new Set<ResourceItem>();
    this.itemGrid?.forEachNear(playerPos.x, playerPos.z, 2, (item) => brushCandidates.add(item));
    for (const id of this.activeBrush) {
      const item = this.items.find((i) => i.id === id);
      if (item) brushCandidates.add(item);
    }
    for (const item of brushCandidates) {
      if (!isSource(item.type)) continue;
      const radius = (item.type === 'fruta' ? 0.85 : item.type === 'bambu' ? 0.65 : 0.55) * item.scale;
      const inside = Math.hypot(item.x - playerPos.x, item.z - playerPos.z) < radius
        && Math.abs(playerPos.y - CONFIG.player.eyeHeight - item.y) < 1.6;
      if (inside && this.lastSpeed > 0.2) {
        this.activeBrush.add(item.id);
        const sway = Math.sin(now * 0.018 + item.index * 1.7) * 0.07
          * Math.min(1, this.lastSpeed / 4);
        this.refreshInstance(item, this.aimed === item, sway);
      } else if (this.activeBrush.has(item.id)) {
        this.activeBrush.delete(item.id);
        this.refreshInstance(item, this.aimed === item);
      }
    }

    // Balanço das árvores acertadas volta ao normal.
    for (const [index, amount] of this.treeShake) {
      const next = amount * Math.exp(-9 * dt);
      if (next < 0.004) {
        this.treeShake.delete(index);
        this.vegetation.shakeTree(index, 0);
      } else {
        this.treeShake.set(index, next);
        this.vegetation.shakeTree(index, next * Math.sin(now * 0.045));
      }
    }

    // Árvores derrubadas renascem devagar, longe do jogador.
    let changed = false;
    for (const [index, state] of this.treeState) {
      if (state.felledUntil > 0 && now >= state.felledUntil) {
        const tree = this.vegetation.treeSpots[index];
        if (tree && Math.hypot(tree.x - playerPos.x, tree.z - playerPos.z) >= RESPAWN_MIN_PLAYER_DIST) {
          state.felledUntil = 0;
          state.hits = 0;
          this.vegetation.setTreeFelled(index, false);
          this.wildlife.refreshEnvironment();
          changed = true;
        }
      }
    }

    // Pedras esgotadas renascem devagar, só longe do jogador.
    for (const [index, state] of this.rockState) {
      if (state.remaining > 0 || state.respawnAt <= 0 || now < state.respawnAt) continue;
      const rock = this.vegetation.rockSpots[index];
      if (!rock) continue;
      if (Math.hypot(rock.x - playerPos.x, rock.z - playerPos.z) < RESPAWN_MIN_PLAYER_DIST) continue;
      state.remaining = rockYield(rock.scale);
      state.respawnAt = 0;
      this.vegetation.resetRock(index);
      this.vegetation.setRockFraction(index, 1);
      this.excavationCenter = { x: rock.x, z: rock.z };
      changed = true;
    }

    // Respawn lento, e só com o jogador longe do ponto (nada surge na
    // frente dele). Porções de fonte renascem uma a uma pelos seus
    // horários individuais. Conferência a 4×/s (v25): respawn é de
    // minutos, varrer as fontes a cada quadro não muda nada.
    this.respawnCheckT -= dt;
    if (this.respawnCheckT > 0) {
      if (changed) this.save();
      return;
    }
    this.respawnCheckT = 0.25;
    for (const item of this.items) {
      const far = Math.hypot(item.x - playerPos.x, item.z - playerPos.z) >= RESPAWN_MIN_PLAYER_DIST;
      if (!far) continue;
      if (isSource(item.type)) {
        let regrew = false;
        for (let b = 0; b < PORTIONS[item.type]!; b++) {
          const at = item.portionRespawnAt![b];
          if (!item.portionPresent![b] && at > 0 && now >= at) {
            item.portionPresent![b] = true;
            item.portionRespawnAt![b] = 0;
            regrew = true;
          }
        }
        if (regrew) {
          this.syncSource(item);
          this.refreshInstance(item);
          changed = true;
        }
      } else if (!item.available && item.respawnAt > 0 && now >= item.respawnAt) {
        item.available = true;
        item.respawnAt = 0;
        // Renasce no ponto original declarado; se o buraco
        // continuar lá, cai de novo para onde pousar.
        item.body = looseBodyAt(item.originX, item.originY, item.originZ);
        item.x = item.originX;
        item.y = item.originY;
        item.z = item.originZ;
        item.shellSpread = 0;
        this.refreshInstance(item);
        this.onExcavationChanged(item.originX, item.originZ);
        changed = true;
      }
    }
    if (changed) this.save();
  }
}
