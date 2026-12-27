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

/**
 * Moradores da vila (Camada 7 · v10): modelo humano importado
 * livre — Quaternius, "Ultimate Animated Character Pack", CC0
 * (licença conferida na página do autor), enxugado por
 * scripts/enxugar-npcs.py como o braço PSX do jogador. Dois corpos
 * (homem/mulher) clonados com paleta, altura e temperamento por
 * morador; rotina e percepção puras em npc-logic.ts. Longe do
 * jogador a lógica espaça e o mixer dorme (tick por distância).
 */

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
  meshes: THREE.Mesh[];
  /** Y exibido suavizado (v11): sem degrau ao trocar de superfície. */
  displayY: number | null;
  /** timeScale do andar suavizado, sincronia preservada na média. */
  walkScale: number;
  /** Rótulo do nome (v12): só visível depois de conhecer. */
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

export class VillageNpcs {
  readonly group = new THREE.Group();
  private states: NpcState[] = NPC_DEFINITIONS.map((_, i) => createNpcState(i));
  private visuals: Array<NpcVisual | null> = NPC_DEFINITIONS.map(() => null);
  private loaded = false;
  private loadError = '';
  private tickAccum = 0;
  /** dt do mixer suavizado (v11): quadro irregular não trava o gesto. */
  private mixerDt = 1 / 60;
  private disposed = false;
  /** Quem o jogador já conhece pelo nome (v12): rótulo só deles. */
  private knownIds = new Set<string>();
  /** Custo medido do update (ms, média móvel) para a bancada. */
  updateMs = 0;

  constructor(
    private groundHeightAt: (x: number, z: number) => number,
  ) {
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
    model.traverse((object) => {
      const mesh = object as THREE.Mesh;
      if (!mesh.isMesh) return;
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      // Esqueleto animado: a esfera da malha crua não cobre a pose.
      mesh.frustumCulled = false;
      const materials = Array.isArray(mesh.material)
        ? mesh.material : [mesh.material];
      const cloned = materials.map((material) => {
        const copy = (material as THREE.MeshStandardMaterial).clone();
        const color = palette[copy.name];
        if (color !== undefined) copy.color.setHex(color);
        copy.roughness = 0.92;
        copy.metalness = 0;
        return copy;
      });
      mesh.material = Array.isArray(mesh.material) ? cloned : cloned[0];
    });
    const meshes: THREE.Mesh[] = [];
    model.traverse((object) => {
      const mesh = object as THREE.Mesh;
      if (mesh.isMesh) meshes.push(mesh);
    });
    const root = new THREE.Group();
    root.name = `morador-${def.id}`;
    root.add(model);
    // Rótulo do nome (v12): nasce invisível; só aparece depois
    // que o jogador pergunta e passa a conhecer o morador.
    const { sprite: label, material: labelMaterial } = nameLabelSprite(def.name);
    label.position.y = def.height + 0.34;
    label.visible = this.knownIds.has(def.id);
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
    return {
      root, mixer, actions, current: 'Idle', meshes,
      displayY: null, walkScale: 1, label, labelMaterial,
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

  private groundY(index: number): number {
    const state = this.states[index];
    return this.groundHeightAt(state.x, state.z);
  }

  private syncVisuals(dt: number, player?: { x: number; z: number }): void {
    // dt do mixer suavizado: média móvel curta absorve o quadro
    // irregular do aparelho sem dessincronizar o andar (a média
    // continua o dt real).
    if (dt > 0) {
      const capped = Math.min(dt, 0.05);
      this.mixerDt += (capped - this.mixerDt) * 0.35;
    }
    this.states.forEach((state, i) => {
      const visual = this.visuals[i];
      if (!visual) return;
      const ground = this.groundY(i);
      if (visual.displayY === null || dt <= 0
        || Math.abs(ground - visual.displayY) > 0.6) {
        visual.displayY = ground;
      } else {
        // Sobe/desce o degrau praça→caminho→grama em ~0,15 s,
        // sem o tranco de trocar de superfície num quadro só.
        const k = 1 - Math.exp(-dt * 14);
        visual.displayY += (ground - visual.displayY) * k;
      }
      visual.root.position.set(state.x, visual.displayY, state.z);
      visual.root.rotation.y = state.yaw;
      const clip = state.mode === 'andando' && state.carrying
        ? 'Walk_Carry' : CLIP_BY_MODE[state.mode];
      this.playClip(visual, clip);
      const walk = visual.actions.get(clip);
      if (walk && state.mode === 'andando') {
        const target = Math.max(0.55, state.speedNow / 1.05);
        visual.walkScale += (target - visual.walkScale)
          * (dt > 0 ? 1 - Math.exp(-dt * 8) : 1);
        walk.timeScale = visual.walkScale;
      }
      // Sombra só de perto (v11): esqueleto longe não redesenha
      // no mapa de sombra a cada quadro.
      if (player) {
        const dist = Math.hypot(state.x - player.x, state.z - player.z);
        const near = dist < 38;
        for (const mesh of visual.meshes) {
          if (mesh.castShadow !== near) mesh.castShadow = near;
        }
        // Nome conhecido lê de perto e some longe (v12); quem
        // o jogador não conhece nunca ganha rótulo.
        const known = this.knownIds.has(NPC_DEFINITIONS[i].id);
        visual.label.visible = known && dist < NPC_LABEL_RANGE;
        if (visual.label.visible) {
          visual.labelMaterial.opacity = Math.max(
            0, Math.min(1, (NPC_LABEL_RANGE - dist) / 4),
          );
        }
      }
      if (dt > 0) visual.mixer.update(this.mixerDt);
    });
  }

  /**
   * Avança a vila habitada. `playerSpeed` alimenta a percepção
   * (correndo chama atenção antes); `hour` recolhe à noite.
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
    // Tick por distância: jogador longe (outra ponta da ilha ou
    // mar aberto) espaça a rotina; o mixer só anima quem está
    // no raio de leitura.
    const nearest = Math.min(...this.states.map(
      (s) => Math.hypot(s.x - player.x, s.z - player.z),
    ));
    let step = dt;
    if (nearest > 70) {
      this.tickAccum += dt;
      if (this.tickAccum < 0.3) return;
      step = this.tickAccum;
      this.tickAccum = 0;
    }
    const positions = this.states.map((s) => ({
      x: s.x, z: s.z, planKind: s.plan.kind,
    }));
    this.states.forEach((state, i) => {
      const others = positions.filter((_, j) => j !== i);
      const events = advanceNpc(
        state, step, player, obstacles, others, night,
        Math.random, world,
      );
      const dist = Math.hypot(state.x - player.x, state.z - player.z);
      if (events.reaction && dist < 30) {
        sounds.npcGreet(
          { x: state.x, z: state.z },
          NPC_DEFINITIONS[i].model === 'mulher',
        );
      }
      if (events.greeted && dist < 30) {
        sounds.npcGreet(
          { x: state.x, z: state.z },
          NPC_DEFINITIONS[i].model === 'mulher',
        );
      }
      if (events.steps > 0 && dist < 26) {
        const surface = state.z > 62 ? 'madeira'
          : Math.hypot(state.x, state.z - 34) < 7.5 ? 'pedra' : 'terra';
        for (let s = 0; s < events.steps; s++) {
          sounds.npcStep({ x: state.x, z: state.z }, surface);
        }
      }
    });
    this.syncVisuals(nearest <= 70 ? dt : step, player);
    const elapsed = performance.now() - started;
    this.updateMs = this.updateMs === 0
      ? elapsed : this.updateMs * 0.92 + elapsed * 0.08;
  }

  /** Corpos sólidos para o jogador (não atravessa morador). */
  colliders(): CircleCollider[] {
    return this.states.map((state, i) => ({
      x: state.x,
      z: state.z,
      radius: NPC_RADIUS,
      topY: this.groundY(i) + NPC_DEFINITIONS[i].height,
    }));
  }

  /** Conhecidos vindos do save do jogador (v12). */
  setKnown(ids: readonly string[]): void {
    this.knownIds = new Set(normalizeKnownNpcIds([...ids]));
    this.visuals.forEach((visual, i) => {
      if (visual) {
        visual.label.visible = this.knownIds.has(NPC_DEFINITIONS[i].id);
      }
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
    return findAimedNpc(this.states, player, dir, NPC_TALK_RANGE, minDot);
  }

  /**
   * Perguntar o nome (v12): ele para, olha e responde — aí o
   * rótulo passa a aparecer. Fugindo de emergência não responde
   * (answered=false) e o jogador não aprende o nome assim.
   */
  askName(
    index: number,
    player: { x: number; z: number },
  ): { answered: boolean; firstTime: boolean; name: string } {
    const def = NPC_DEFINITIONS[index];
    const firstTime = !this.knownIds.has(def.id);
    const answered = talkToNpc(this.states[index], player, firstTime);
    if (!answered) return { answered, firstTime, name: def.name };
    this.knownIds.add(def.id);
    const visual = this.visuals[index];
    if (visual) visual.label.visible = true;
    sounds.npcName(
      { x: this.states[index].x, z: this.states[index].z },
      def.model === 'mulher', firstTime,
    );
    this.syncVisuals(0, player);
    return { answered, firstTime, name: def.name };
  }

  saveData(): SavedNpc[] {
    return this.states.map(saveNpc);
  }

  loadData(saved: unknown): void {
    if (!Array.isArray(saved)) return;
    saved.forEach((entry, i) => {
      if (this.states[i]) loadNpc(this.states[i], entry);
    });
    this.syncVisuals(0);
  }

  /** Estado legível para bancada/teste. */
  stats(): Record<string, unknown> {
    return {
      loaded: this.loaded,
      loadError: this.loadError,
      count: this.states.length,
      updateMs: Number(this.updateMs.toFixed(3)),
      known: [...this.knownIds],
      npcs: this.states.map((state, i) => ({
        name: NPC_DEFINITIONS[i].name,
        known: this.knownIds.has(NPC_DEFINITIONS[i].id),
        labelVisible: this.visuals[i]?.label.visible ?? false,
        model: NPC_DEFINITIONS[i].model,
        x: Number(state.x.toFixed(1)),
        y: Number(this.groundY(i).toFixed(2)),
        z: Number(state.z.toFixed(1)),
        yaw: Number(state.yaw.toFixed(2)),
        mode: state.mode,
        carrying: state.carrying,
        suspicion: Number(state.suspicion.toFixed(2)),
        clip: this.visuals[i]?.current ?? null,
        plan: state.plan.kind,
        alert: Number(state.alert.toFixed(2)),
      })),
    };
  }

  dispose(): void {
    this.disposed = true;
    // Geometria é do template compartilhado (cache entre ilhas):
    // sai da cena sem liberar; só os materiais clonados morrem.
    for (const visual of this.visuals) {
      if (!visual) continue;
      visual.mixer.stopAllAction();
      visual.labelMaterial.map?.dispose();
      visual.labelMaterial.dispose();
      visual.root.traverse((object) => {
        const mesh = object as THREE.Mesh;
        if (!mesh.isMesh) return;
        const materials = Array.isArray(mesh.material)
          ? mesh.material : [mesh.material];
        for (const material of materials) material.dispose();
      });
      this.group.remove(visual.root);
    }
    this.visuals = NPC_DEFINITIONS.map(() => null);
  }
}
