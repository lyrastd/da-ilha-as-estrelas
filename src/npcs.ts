import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { clone as cloneSkeleton } from 'three/examples/jsm/utils/SkeletonUtils.js';
import homemUrl from './assets/npc-homem.glb?url';
import mulherUrl from './assets/npc-mulher.glb?url';
import { sounds } from './audio';
import {
  NPC_DEFINITIONS, NPC_LABEL_RANGE, NPC_RADIUS, NPC_TALK_RANGE,
  advanceNpc, createNpcState, findAimedNpc, loadNpc,
  normalizeKnownNpcIds, saveNpc, talkToNpc,
  type NpcObstacle, type NpcState, type NpcWorld, type SavedNpc,
} from './npc-logic';
import type { CircleCollider } from './island';
import type { VillageSupportHit } from './village';

/**
 * Moradores da vila (Camada 7 · v10–v13): modelo humano importado
 * livre — Quaternius, "Ultimate Animated Character Pack", CC0
 * (licença conferida na página do autor), enxugado por
 * scripts/enxugar-npcs.py como o braço PSX do jogador. Dois corpos
 * (homem/mulher) clonados com paleta, altura e temperamento por
 * morador; rotina e percepção puras em npc-logic.ts.
 *
 * v13 (travamento): as 6 primitivas/materiais de cada corpo viram
 * 1 malha skinada com cor por vértice (48 → 8 chamadas de desenho
 * com todos visíveis), frustum culling com esfera generosa volta,
 * e população/desenho/animação/sombra/pensamento/rótulo têm LOD
 * por distância ajustável no menu. O pé lê o apoio exato da
 * superfície pisável (calçada, ponte, piso…) por continuidade.
 */

export interface NpcPerformanceSettings {
  population: number;
  drawDistance: number;
  animationDistance: number;
  shadowDistance: number;
  logicDistance: number;
  labelDistance: number;
}

export const DEFAULT_NPC_SETTINGS: NpcPerformanceSettings = {
  population: 8,
  drawDistance: 120,
  animationDistance: 42,
  shadowDistance: 38,
  logicDistance: 55,
  labelDistance: NPC_LABEL_RANGE,
};

export type NpcSupportProvider = (
  x: number, z: number, feetY: number | null,
) => VillageSupportHit;

interface NpcTemplate {
  scene: THREE.Group;
  clips: THREE.AnimationClip[];
  /** Altura e pé do modelo cru (para escalar à altura do morador). */
  height: number;
  minY: number;
}

let templatesPromise: Promise<Record<'homem' | 'mulher', NpcTemplate>> | null = null;

function loadTemplates(): Promise<Record<'homem' | 'mulher', NpcTemplate>> {
  if (!templatesPromise) {
    const loader = new GLTFLoader();
    const load = async (url: string): Promise<NpcTemplate> => {
      const gltf = await loader.loadAsync(url);
      const box = new THREE.Box3().setFromObject(gltf.scene);
      return {
        scene: gltf.scene,
        clips: gltf.animations,
        height: Math.max(0.1, box.max.y - box.min.y),
        minY: box.min.y,
      };
    };
    templatesPromise = Promise.all([load(homemUrl), load(mulherUrl)])
      .then(([homem, mulher]) => ({ homem, mulher }));
  }
  return templatesPromise;
}

interface NpcVisual {
  root: THREE.Group;
  mixer: THREE.AnimationMixer;
  actions: Map<string, THREE.AnimationAction>;
  current: string;
  /** Corpo mesclado: 1 malha, 1 material, cor por vértice. */
  mesh: THREE.SkinnedMesh;
  triangles: number;
  displayX: number;
  displayZ: number;
  displayYaw: number;
  displayY: number | null;
  fallVy: number;
  supportY: number;
  supportKind: string;
  supportX: number;
  supportZ: number;
  supportT: number;
  logicAccum: number;
  animAccum: number;
  visibleNow: boolean;
  /** Rótulo do nome (v12): conhecido + mirado + no alcance. */
  label: THREE.Sprite;
  labelMaterial: THREE.SpriteMaterial;
}

/** Placa do nome conhecido: texto desenhado, sem emoji. */
function nameLabelSprite(name: string): {
  sprite: THREE.Sprite; material: THREE.SpriteMaterial;
} {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 64;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = 'rgba(18, 24, 20, 0.62)';
  ctx.beginPath();
  ctx.roundRect(28, 8, 200, 48, 24);
  ctx.fill();
  ctx.font = '600 32px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#f4ecd8';
  ctx.fillText(name, 128, 34);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  const material = new THREE.SpriteMaterial({
    map: texture, transparent: true, depthWrite: false,
  });
  const sprite = new THREE.Sprite(material);
  sprite.scale.set(1.15, 0.29, 1);
  sprite.visible = false;
  return { sprite, material };
}

const CLIP_BY_MODE: Record<NpcState['mode'], string> = {
  parado: 'Idle',
  andando: 'Walk',
  gesticulando: 'PickUp',
  olhando: 'Idle',
  acenando: 'Victory',
};


function angleDelta(a: number, b: number): number {
  let d = a - b;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return d;
}

/**
 * Mescla as primitivas skinadas do corpo numa malha só, com a
 * paleta do morador em cor por vértice. Preserva posição, normal,
 * skinIndex/skinWeight e índices (remapeados por grupo); o
 * esqueleto clonado continua mandando na pose.
 */
function mergeSkinnedBody(
  source: THREE.SkinnedMesh,
  palette: Record<string, number>,
): { geometry: THREE.BufferGeometry; triangles: number } {
  const geometry = source.geometry;
  const position = geometry.getAttribute('position');
  const normal = geometry.getAttribute('normal');
  const skinIndex = geometry.getAttribute('skinIndex');
  const skinWeight = geometry.getAttribute('skinWeight');
  const index = geometry.getIndex();
  const materials = Array.isArray(source.material)
    ? source.material : [source.material];
  const groups = geometry.groups.length > 0
    ? geometry.groups
    : [{ start: 0, count: index ? index.count : position.count, materialIndex: 0 }];
  const positions: number[] = [];
  const normals: number[] = [];
  const colors: number[] = [];
  const skinIndices: number[] = [];
  const skinWeights: number[] = [];
  const indices: number[] = [];
  const color = new THREE.Color();
  for (const group of groups) {
    const material = materials[group.materialIndex ?? 0] as
      THREE.MeshStandardMaterial | undefined;
    const hex = material ? palette[material.name] : undefined;
    if (hex !== undefined) color.setHex(hex);
    else if (material?.color) color.copy(material.color);
    else color.setHex(0xffffff);
    const remap = new Map<number, number>();
    const vertex = (oldIndex: number): number => {
      const existing = remap.get(oldIndex);
      if (existing !== undefined) return existing;
      const next = positions.length / 3;
      remap.set(oldIndex, next);
      positions.push(position.getX(oldIndex), position.getY(oldIndex), position.getZ(oldIndex));
      normals.push(normal.getX(oldIndex), normal.getY(oldIndex), normal.getZ(oldIndex));
      colors.push(color.r, color.g, color.b);
      skinIndices.push(
        skinIndex.getX(oldIndex), skinIndex.getY(oldIndex),
        skinIndex.getZ(oldIndex), skinIndex.getW(oldIndex),
      );
      skinWeights.push(
        skinWeight.getX(oldIndex), skinWeight.getY(oldIndex),
        skinWeight.getZ(oldIndex), skinWeight.getW(oldIndex),
      );
      return next;
    };
    for (let i = group.start; i < group.start + group.count; i++) {
      indices.push(vertex(index ? index.getX(i) : i));
    }
  }
  const merged = new THREE.BufferGeometry();
  merged.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  merged.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  merged.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  merged.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(skinIndices, 4));
  merged.setAttribute('skinWeight', new THREE.Float32BufferAttribute(skinWeights, 4));
  merged.setIndex(indices);
  return { geometry: merged, triangles: indices.length / 3 };
}

export class VillageNpcs {
  readonly group = new THREE.Group();
  private states: NpcState[] = NPC_DEFINITIONS.map((_, i) => createNpcState(i));
  private visuals: Array<NpcVisual | null> = NPC_DEFINITIONS.map(() => null);
  private loaded = false;
  private loadError = '';
  private disposed = false;
  private settings: NpcPerformanceSettings;
  /** Quem o jogador já conhece pelo nome (v12): rótulo só deles. */
  private knownIds = new Set<string>();
  /** Morador sob a mira para o rótulo (v13): sem mira, sem nome. */
  private aimedLabelIndex: number | null = null;
  private otherPositions = this.states.map((state) => ({
    x: state.x, z: state.z, planKind: state.plan.kind,
  }));
  /** Custo medido do update (ms, média móvel) para a bancada. */
  updateMs = 0;

  constructor(
    private supportAt: NpcSupportProvider,
    settings: NpcPerformanceSettings = DEFAULT_NPC_SETTINGS,
  ) {
    this.settings = { ...settings };
    this.group.name = 'moradores-da-vila';
    void loadTemplates().then((templates) => {
      if (this.disposed) return;
      NPC_DEFINITIONS.forEach((def, i) => {
        this.visuals[i] = this.buildVisual(templates[def.model], i);
        this.group.add(this.visuals[i]!.root);
      });
      this.loaded = true;
      this.syncVisuals(0);
    }).catch((error: unknown) => {
      // Modelo que falha vira vila sem moradores, nunca trava o jogo.
      this.loadError = String(error);
    });
  }

  /** Ajustes efetivos do menu/dinâmico (v13). */
  setSettings(settings: NpcPerformanceSettings): void {
    this.settings = {
      population: Math.max(0, Math.min(
        NPC_DEFINITIONS.length, Math.round(settings.population),
      )),
      drawDistance: Math.max(5, settings.drawDistance),
      animationDistance: Math.max(2, settings.animationDistance),
      shadowDistance: Math.max(0, settings.shadowDistance),
      logicDistance: Math.max(4, settings.logicDistance),
      labelDistance: Math.max(0, settings.labelDistance),
    };
    this.visuals.forEach((visual, i) => {
      if (!visual) return;
      if (i >= this.settings.population) {
        visual.root.visible = false;
        visual.visibleNow = false;
        visual.label.visible = false;
      } else {
        visual.supportT = 0;
      }
    });
    if (this.aimedLabelIndex !== null
      && this.aimedLabelIndex >= this.settings.population) {
      this.aimedLabelIndex = null;
    }
  }

  private buildVisual(template: NpcTemplate, index: number): NpcVisual {
    const def = NPC_DEFINITIONS[index];
    const model = cloneSkeleton(template.scene) as THREE.Group;
    const scale = def.height / template.height;
    model.scale.setScalar(scale);
    model.position.y = -template.minY * scale;
    const palette: Record<string, number> = {
      Shirt: def.palette[0], Vest: def.palette[0], Hat: def.palette[0],
      Pants: def.palette[1], Hair: def.palette[2],
      Skin: def.palette[3], Face: def.palette[3],
    };
    // Corpo mesclado (v13): 1 chamada de desenho por morador.
    let source: THREE.SkinnedMesh | null = null;
    model.traverse((object) => {
      const mesh = object as THREE.SkinnedMesh;
      if (mesh.isSkinnedMesh && !source) source = mesh;
    });
    if (!source) throw new Error('modelo de morador sem malha skinada');
    const body = source as THREE.SkinnedMesh;
    const { geometry, triangles } = mergeSkinnedBody(body, palette);
    geometry.boundingSphere = new THREE.Sphere(
      new THREE.Vector3(0, template.minY + template.height / 2, 0),
      template.height * 0.72,
    );
    const mesh = new THREE.SkinnedMesh(
      geometry,
      new THREE.MeshStandardMaterial({
        vertexColors: true, roughness: 0.92, metalness: 0,
      }),
    );
    mesh.name = `corpo-${def.id}`;
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    mesh.frustumCulled = true;
    const parent = body.parent ?? model;
    parent.add(mesh);
    mesh.bind(body.skeleton, body.bindMatrix);
    parent.remove(body);
    const root = new THREE.Group();
    root.name = `morador-${def.id}`;
    root.add(model);
    // Rótulo do nome (v12/v13): nasce invisível; só aparece para
    // conhecido, mirado e dentro do alcance ajustado.
    const { sprite: label, material: labelMaterial } = nameLabelSprite(def.name);
    label.position.y = def.height + 0.34;
    label.visible = false;
    root.add(label);
    const mixer = new THREE.AnimationMixer(model);
    const actions = new Map<string, THREE.AnimationAction>();
    for (const clip of template.clips) {
      const action = mixer.clipAction(clip);
      if (clip.name === 'PickUp' || clip.name === 'Victory') {
        action.setLoop(THREE.LoopOnce, 1);
        action.clampWhenFinished = true;
      }
      actions.set(clip.name, action);
    }
    actions.get('Idle')?.play();
    const state = this.states[index];
    const support = this.supportAt(state.x, state.z, null);
    return {
      root, mixer, actions, current: 'Idle', mesh, triangles,
      displayX: state.x, displayZ: state.z, displayYaw: state.yaw,
      displayY: null, fallVy: 0,
      supportY: support.y, supportKind: support.kind,
      supportX: state.x, supportZ: state.z, supportT: index * 0.07,
      logicAccum: index * 0.011, animAccum: index * 0.007,
      visibleNow: true, label, labelMaterial,
    };
  }

  private playClip(visual: NpcVisual, name: string): void {
    if (visual.current === name) return;
    const next = visual.actions.get(name);
    if (!next) return;
    const prev = visual.actions.get(visual.current);
    next.reset().setEffectiveWeight(1);
    if (prev && prev !== next) prev.crossFadeTo(next, 0.22, false);
    next.play();
    visual.current = name;
  }

  /**
   * Apoio sob o pé exibido, com pegada: centro manda; se o centro
   * cai numa fresta (entre tábuas da ponte) ou na beira, a amostra
   * da pegada que alcança a superfície segura o pé nela — sem
   * flutuar fora da calçada quando o centro já saiu dela.
   */
  private refreshSupport(visual: NpcVisual, index: number): void {
    const feetY = visual.displayY ?? visual.supportY;
    const center = this.supportAt(visual.displayX, visual.displayZ, feetY);
    let best = center;
    if (center.kind === 'solo') {
      const fx = Math.sin(visual.displayYaw);
      const fz = Math.cos(visual.displayYaw);
      for (const [ox, oz] of [
        [fx * 0.2, fz * 0.2], [-fx * 0.2, -fz * 0.2],
        [fz * 0.2, -fx * 0.2], [-fz * 0.2, fx * 0.2],
      ] as const) {
        const hit = this.supportAt(
          visual.displayX + ox, visual.displayZ + oz, feetY,
        );
        if (hit.kind !== 'solo' && hit.y > best.y + 0.03
          && hit.y <= feetY + 0.68) best = hit;
      }
    }
    visual.supportY = best.y;
    visual.supportKind = best.kind;
    visual.supportX = visual.displayX;
    visual.supportZ = visual.displayZ;
    visual.supportT = 0.35 + (index % 4) * 0.06;
  }

  private syncVisual(
    index: number,
    dt: number,
    player?: { x: number; z: number },
    mixerDt = 0,
    logicInterval = 0,
  ): void {
    const state = this.states[index];
    const visual = this.visuals[index];
    if (!visual) return;
    if (index >= this.settings.population) {
      visual.root.visible = false;
      visual.visibleNow = false;
      visual.label.visible = false;
      return;
    }
    const dist = player
      ? Math.hypot(state.x - player.x, state.z - player.z) : 0;
    const drawn = !player || dist <= this.settings.drawDistance;
    visual.root.visible = drawn;
    visual.visibleNow = drawn;
    if (dt <= 0 || logicInterval <= 0) {
      visual.displayX = state.x;
      visual.displayZ = state.z;
      visual.displayYaw = state.yaw;
    } else {
      const k = 1 - Math.exp(-dt * Math.max(7, 0.95 / logicInterval));
      visual.displayX += (state.x - visual.displayX) * k;
      visual.displayZ += (state.z - visual.displayZ) * k;
      visual.displayYaw += angleDelta(state.yaw, visual.displayYaw) * k;
    }
    visual.supportT -= dt;
    if (dt <= 0 || visual.supportT <= 0
      || Math.hypot(
        visual.displayX - visual.supportX,
        visual.displayZ - visual.supportZ,
      ) > 0.03) {
      this.refreshSupport(visual, index);
    }
    if (visual.displayY === null || dt <= 0) {
      visual.displayY = visual.supportY;
      visual.fallVy = 0;
    } else {
      const diff = visual.supportY - visual.displayY;
      if (diff < -0.75) {
        visual.fallVy = Math.min(7, visual.fallVy + dt * 18);
        visual.displayY = Math.max(
          visual.supportY, visual.displayY - visual.fallVy * dt,
        );
        if (visual.displayY <= visual.supportY + 0.001) {
          visual.displayY = visual.supportY;
          visual.fallVy = 0;
        }
      } else {
        visual.fallVy = 0;
        const rate = diff > 0 ? 22 : 16;
        visual.displayY += diff * (1 - Math.exp(-dt * rate));
        if (Math.abs(visual.supportY - visual.displayY) < 0.002) {
          visual.displayY = visual.supportY;
        }
      }
    }
    visual.root.position.set(
      visual.displayX, visual.displayY, visual.displayZ,
    );
    visual.root.rotation.y = visual.displayYaw;
    const clip = state.mode === 'andando' && state.carrying
      ? 'Walk_Carry' : CLIP_BY_MODE[state.mode];
    this.playClip(visual, clip);
    const walk = visual.actions.get(clip);
    if (walk && state.mode === 'andando') {
      // Sincronia pé/raiz: gesto na velocidade do corpo agora, sem
      // média que dessincronize em quadro irregular.
      walk.timeScale = Math.max(0.55, state.speedNow / 1.05);
    }
    if (player) {
      const shadow = drawn && dist <= this.settings.shadowDistance;
      if (visual.mesh.castShadow !== shadow) {
        visual.mesh.castShadow = shadow;
      }
      this.syncLabel(index, dist);
    }
    if (drawn && mixerDt > 0) visual.mixer.update(mixerDt);
  }

  private syncLabel(index: number, dist: number): void {
    const visual = this.visuals[index];
    if (!visual) return;
    const range = this.settings.labelDistance;
    const visible = index < this.settings.population
      && visual.visibleNow
      && this.knownIds.has(NPC_DEFINITIONS[index].id)
      && this.aimedLabelIndex === index
      && range > 0 && dist <= range;
    visual.label.visible = visible;
    if (visible) {
      visual.labelMaterial.opacity = Math.max(
        0, Math.min(1, (range - dist) / Math.min(4, range)),
      );
    }
  }

  private syncVisuals(dt: number, player?: { x: number; z: number }): void {
    this.states.forEach((_, i) => this.syncVisual(i, dt, player));
  }

  private logicInterval(dist: number): number {
    const full = this.settings.logicDistance;
    if (dist <= full) return 0;
    if (dist <= full * 1.8) return 1 / 20;
    if (dist <= Math.max(this.settings.drawDistance, full * 1.8)) {
      return 1 / 8;
    }
    return 1 / 3;
  }

  private animationInterval(dist: number): number | null {
    if (dist > this.settings.drawDistance) return null;
    const full = this.settings.animationDistance;
    if (dist <= full) return 0;
    if (dist <= full * 1.8) return 1 / 30;
    return 1 / 15;
  }

  /**
   * Avança a vila habitada. `playerSpeed` alimenta a percepção
   * (correndo chama atenção antes); `hour` recolhe à noite.
   * LOD por morador (v13): pensamento e animação espaçam por
   * distância em faixas desencontradas, com o dt acumulado
   * conservado — velocidade e rotina não mudam, só a taxa.
   */
  update(
    dt: number,
    player: { x: number; z: number; speed: number },
    hour: number,
    obstacles: readonly NpcObstacle[],
    world: NpcWorld = {},
  ): void {
    const started = performance.now();
    const night = hour >= 19.2 || hour < 5.6;
    this.states.forEach((state, i) => {
      const entry = this.otherPositions[i];
      entry.x = state.x;
      entry.z = state.z;
      entry.planKind = state.plan.kind;
    });
    this.states.forEach((state, i) => {
      const visual = this.visuals[i];
      if (i >= this.settings.population) {
        if (visual) this.syncVisual(i, dt, player);
        return;
      }
      const dist = Math.hypot(state.x - player.x, state.z - player.z);
      const interval = this.logicInterval(dist);
      let step = 0;
      if (visual) {
        visual.logicAccum += dt;
        if (interval <= 0 || visual.logicAccum >= interval) {
          step = Math.min(visual.logicAccum, 0.25);
          visual.logicAccum = Math.max(0, visual.logicAccum - step);
          if (interval <= 0) visual.logicAccum = 0;
        }
      } else {
        step = dt;
      }
      if (step > 0) {
        const others = this.otherPositions.filter(
          (_, j) => j !== i && j < this.settings.population,
        );
        const nearObstacles = obstacles.filter((obstacle) =>
          Math.hypot(obstacle.x - state.x, obstacle.z - state.z)
            < obstacle.radius + 2.4);
        const events = advanceNpc(
          state, step, player, nearObstacles, others, night,
          Math.random, world,
        );
        const distNow = Math.hypot(state.x - player.x, state.z - player.z);
        if (events.reaction && distNow < 30) {
          sounds.npcGreet(
            { x: state.x, z: state.z },
            NPC_DEFINITIONS[i].model === 'mulher',
          );
        }
        if (events.greeted && distNow < 30) {
          sounds.npcGreet(
            { x: state.x, z: state.z },
            NPC_DEFINITIONS[i].model === 'mulher',
          );
        }
        if (events.steps > 0 && distNow < 26) {
          const kind = visual?.supportKind ?? 'solo';
          const surface = [
            'ponte', 'rampa', 'viga-ponte', 'piso', 'varanda',
            'degrau', 'tronco', 'mesa', 'mesa-casa', 'balcao-banca',
            'caixa-porto', 'caixa-casa', 'cabana', 'naufragio',
          ].includes(kind) ? 'madeira'
            : ['praca', 'calcada', 'fundacao', 'pedra', 'poco']
              .includes(kind) ? 'pedra' : 'terra';
          for (let stepIndex = 0; stepIndex < events.steps; stepIndex++) {
            sounds.npcStep({ x: state.x, z: state.z }, surface);
          }
        }
      }
      if (!visual) return;
      const animInterval = this.animationInterval(dist);
      let mixerDt = 0;
      if (animInterval !== null) {
        visual.animAccum += dt;
        if (animInterval <= 0 || visual.animAccum >= animInterval) {
          mixerDt = Math.min(visual.animAccum, 0.25);
          visual.animAccum = Math.max(0, visual.animAccum - mixerDt);
          if (animInterval <= 0) visual.animAccum = 0;
        }
      } else {
        visual.animAccum = 0;
      }
      this.syncVisual(i, dt, player, mixerDt, interval);
    });
    const elapsed = performance.now() - started;
    this.updateMs = this.updateMs === 0
      ? elapsed : this.updateMs * 0.92 + elapsed * 0.08;
  }

  /**
   * Mira do rótulo (v13): nome conhecido só aparece com o jogador
   * mirando no morador e dentro do alcance ajustado. Separada da
   * mira de conversa (3,4 m): olhar de longe lê o nome, conversar
   * continua de perto.
   */
  updateLabelAim(
    player: { x: number; z: number },
    dir: { x: number; z: number },
    minDot = 0.82,
  ): number | null {
    this.aimedLabelIndex = this.settings.labelDistance > 0
      ? findAimedNpc(
        this.states, player, dir,
        this.settings.labelDistance, minDot,
        this.settings.population,
      )
      : null;
    this.states.forEach((state, i) => {
      this.syncLabel(i, Math.hypot(state.x - player.x, state.z - player.z));
    });
    return this.aimedLabelIndex;
  }

  /** Corpos sólidos para o jogador (não atravessa morador). */
  colliders(): CircleCollider[] {
    const out: CircleCollider[] = [];
    this.states.forEach((state, i) => {
      if (i >= this.settings.population) return;
      const visual = this.visuals[i];
      out.push({
        x: visual?.displayX ?? state.x,
        z: visual?.displayZ ?? state.z,
        radius: NPC_RADIUS,
        topY: (visual?.supportY
          ?? this.supportAt(state.x, state.z, null).y)
          + NPC_DEFINITIONS[i].height,
      });
    });
    return out;
  }

  /** Conhecidos vindos do save do jogador (v12). */
  setKnown(ids: readonly string[]): void {
    this.knownIds = new Set(normalizeKnownNpcIds([...ids]));
    this.visuals.forEach((visual) => {
      if (visual) visual.label.visible = false;
    });
  }

  isKnown(index: number): boolean {
    return this.knownIds.has(NPC_DEFINITIONS[index].id);
  }

  /** Morador mirado para conversar, se houver (v12). */
  aimedIndex(
    player: { x: number; z: number },
    dir: { x: number; z: number },
    minDot = 0.82,
  ): number | null {
    return findAimedNpc(
      this.states, player, dir, NPC_TALK_RANGE, minDot,
      this.settings.population,
    );
  }

  /**
   * Perguntar o nome (v12): ele para, olha e responde — aí o
   * rótulo passa a aparecer quando mirado. Fugindo de emergência
   * não responde (answered=false) e o jogador não aprende o nome.
   */
  askName(
    index: number,
    player: { x: number; z: number },
  ): { answered: boolean; firstTime: boolean; name: string } {
    const def = NPC_DEFINITIONS[index];
    const firstTime = !this.knownIds.has(def.id);
    if (index >= this.settings.population) {
      return { answered: false, firstTime, name: def.name };
    }
    const answered = talkToNpc(this.states[index], player, firstTime);
    if (!answered) return { answered, firstTime, name: def.name };
    this.knownIds.add(def.id);
    this.aimedLabelIndex = index;
    sounds.npcName(
      { x: this.states[index].x, z: this.states[index].z },
      def.model === 'mulher', firstTime,
    );
    this.syncVisuals(0, player);
    return { answered, firstTime, name: def.name };
  }

  /** Bancada v13: põe um morador numa superfície para o close. */
  placeForBench(index: number, x: number, z: number, yaw: number): void {
    const state = this.states[index];
    if (!state) return;
    state.x = x;
    state.z = z;
    state.yaw = yaw;
    state.mode = 'parado';
    state.timer = 30;
    state.speedNow = 0;
    const visual = this.visuals[index];
    if (visual) {
      visual.displayX = x;
      visual.displayZ = z;
      visual.displayYaw = yaw;
      visual.displayY = null;
      const support = this.supportAt(x, z, null);
      visual.supportY = support.y;
      visual.supportKind = support.kind;
      visual.supportX = x;
      visual.supportZ = z;
      visual.supportT = 0;
      this.syncVisual(index, 0);
    }
  }

  saveData(): SavedNpc[] {
    return this.states.map(saveNpc);
  }

  loadData(saved: unknown): void {
    if (!Array.isArray(saved)) return;
    saved.forEach((entry, i) => {
      if (this.states[i]) loadNpc(this.states[i], entry);
    });
    this.visuals.forEach((visual, i) => {
      if (!visual) return;
      visual.displayX = this.states[i].x;
      visual.displayZ = this.states[i].z;
      visual.displayYaw = this.states[i].yaw;
      visual.displayY = null;
      const support = this.supportAt(
        this.states[i].x, this.states[i].z, null,
      );
      visual.supportY = support.y;
      visual.supportKind = support.kind;
      visual.supportT = 0;
    });
    this.syncVisuals(0);
  }

  /** Estado legível para bancada/teste. */
  stats(): Record<string, unknown> {
    const drawn = this.visuals.filter(
      (visual, i) => visual && i < this.settings.population
        && visual.visibleNow,
    );
    return {
      loaded: this.loaded,
      loadError: this.loadError,
      count: this.states.length,
      active: Math.min(this.settings.population, this.states.length),
      settings: { ...this.settings },
      aimedLabel: this.aimedLabelIndex,
      bodyDrawCalls: drawn.length,
      bodyTriangles: drawn.reduce(
        (sum, visual) => sum + (visual?.triangles ?? 0), 0,
      ),
      updateMs: Number(this.updateMs.toFixed(3)),
      known: [...this.knownIds],
      npcs: this.states.map((state, i) => {
        const visual = this.visuals[i];
        return {
          name: NPC_DEFINITIONS[i].name,
          active: i < this.settings.population,
          known: this.knownIds.has(NPC_DEFINITIONS[i].id),
          labelVisible: visual?.label.visible ?? false,
          model: NPC_DEFINITIONS[i].model,
          x: Number(state.x.toFixed(1)),
          y: Number((visual?.supportY
            ?? this.supportAt(state.x, state.z, null).y).toFixed(2)),
          displayY: visual?.displayY === null || !visual
            ? null : Number(visual.displayY.toFixed(2)),
          supportKind: visual?.supportKind ?? null,
          visible: visual?.visibleNow ?? false,
          meshCount: visual ? 1 : 0,
          triangles: visual?.triangles ?? 0,
          z: Number(state.z.toFixed(1)),
          yaw: Number(state.yaw.toFixed(2)),
          mode: state.mode,
          carrying: state.carrying,
          suspicion: Number(state.suspicion.toFixed(2)),
          clip: visual?.current ?? null,
          plan: state.plan.kind,
          alert: Number(state.alert.toFixed(2)),
        };
      }),
    };
  }

  dispose(): void {
    this.disposed = true;
    // Geometria mesclada e material são do morador (paleta própria);
    // o template compartilhado fica no cache entre ilhas.
    for (const visual of this.visuals) {
      if (!visual) continue;
      visual.mixer.stopAllAction();
      visual.labelMaterial.map?.dispose();
      visual.labelMaterial.dispose();
      visual.mesh.geometry.dispose();
      (visual.mesh.material as THREE.Material).dispose();
      this.group.remove(visual.root);
    }
    this.visuals = NPC_DEFINITIONS.map(() => null);
  }
}
