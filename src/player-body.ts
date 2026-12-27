import * as THREE from 'three';
import {
  buildHumanBody, loadHumanTemplates, type HumanBody,
} from './npcs';
import { settleNpcFeetPose } from './npc-feet';
import { buildToolModels, type HandViewModels } from './handview';
import type { ItemId, ToolKind } from './items';
import {
  bodyAngleDelta, playerBodyClip, playerBodyMotion,
  playerBodyWalkRate, type PlayerBodyInput, type PlayerBodyMotion,
} from './third-person';

/**
 * Corpo do jogador em terceira pessoa (Camada 7 · v16, desenho
 * do Thiago): o MESMO modelo importado dos moradores (Quaternius
 * CC0, paleta própria verde-azulada da manga da primeira
 * pessoa), com pés, rosto e o item que a mão segura em primeira
 * pessoa preso ao punho direito. Andar/correr usam o Walk do
 * modelo no ritmo do passo; pular/nadar/voar/leme/montado são
 * poses do corpo inteiro sobre o Idle, sem clipe inventado.
 */

export interface PlayerBodyState extends PlayerBodyInput {
  /** Posição do olho (player.position). */
  x: number; y: number; z: number;
  /** Altura dos pés/apoio sob o corpo. */
  feetY: number;
  viewYaw: number;
  /** Direção do movimento no mundo; null parado. */
  moveYaw: number | null;
  /** Golpe em curso 0..1 (sin), 0 fora do gesto. */
  swing: number;
  /** Segurando tronco: Walk_Carry, mãos ocupadas. */
  carryingLog: boolean;
  dt: number;
}

export interface PlayerHeld {
  tool: ToolKind | null;
  shell: boolean;
  shellWater: boolean;
  item: ItemId | null;
  torchLit: boolean;
  skewerMeat: boolean;
  skewerMeatColor: number;
}

const PLAYER_DEF = {
  id: 'jogador',
  height: 1.8,
  palette: [0x2e6f6a, 0x4a4238, 0x241a10, 0xb57a52] as
    [number, number, number, number],
};

export class PlayerBody {
  readonly group = new THREE.Group();
  private body: HumanBody | null = null;
  private held: HandViewModels;
  private holder = new THREE.Group();
  private currentClip = 'Idle';
  private yaw = 0;
  private pitch = 0;
  private phase = 0;
  motion: PlayerBodyMotion = 'parado';
  ready = false;
  loadError = '';
  private disposed = false;
  private heldNow: PlayerHeld = {
    tool: null, shell: false, shellWater: false, item: null,
    torchLit: false, skewerMeat: false, skewerMeatColor: 0xc9574a,
  };

  constructor() {
    this.group.name = 'corpo-do-jogador';
    this.group.visible = false;
    // Item da mão: mesmos modelos da primeira pessoa, sem a mão
    // procedural — quem segura é o punho do corpo.
    this.held = buildToolModels();
    for (const model of this.held.models.values()) this.holder.add(model);
    for (const model of this.held.items.values()) this.holder.add(model);
    this.holder.add(this.held.shell);
    this.holder.traverse((obj) => {
      const mesh = obj as THREE.Mesh;
      if (!mesh.isMesh) return;
      mesh.frustumCulled = false;
      mesh.renderOrder = 0;
      mesh.castShadow = true;
      const mats = Array.isArray(mesh.material)
        ? mesh.material : [mesh.material];
      for (const mat of mats) {
        // No mundo de verdade: profundidade, névoa e sombra reais
        // (o viewmodel desligava tudo para ficar sobre a tela).
        mat.depthTest = true;
        mat.depthWrite = true;
        mat.transparent = false;
        (mat as THREE.MeshStandardMaterial).fog = true;
      }
    });
    // Empunhadura no punho: cabo ao longo do antebraço, ponta
    // para a frente do corpo. Ajustado no close da bancada.
    this.holder.position.set(0, -0.02, 0.03);
    this.holder.rotation.set(1.15, 0, 0.12);
    this.holder.scale.setScalar(1.05);
    this.refreshHeld();
    void loadHumanTemplates().then((templates) => {
      if (this.disposed) return;
      this.body = buildHumanBody(templates.homem, PLAYER_DEF);
      this.group.add(this.body.root);
      const fist = this.body.bones.get('FistR')
        ?? this.body.bones.get('Fist.R');
      if (fist) fist.add(this.holder);
      else this.body.root.add(this.holder);
      this.ready = true;
      this.refreshHeld();
    }).catch((error: unknown) => {
      // Sem corpo a terceira pessoa vira câmera recuada sem
      // modelo — nunca trava o jogo.
      this.loadError = String(error);
    });
  }

  setHeld(held: PlayerHeld): void {
    this.heldNow = held;
    this.refreshHeld();
  }

  private refreshHeld(): void {
    const h = this.heldNow;
    for (const [kind, model] of this.held.models) {
      model.visible = !h.shell && !h.item && kind === h.tool;
    }
    for (const [id, model] of this.held.items) {
      model.visible = !h.shell && id === h.item;
    }
    this.held.shell.visible = h.shell;
    this.held.shellWater.visible = h.shell && h.shellWater;
    this.held.skewerMeat.visible = h.skewerMeat && h.tool === 'espeto';
    (this.held.skewerMeat.material as THREE.MeshStandardMaterial)
      .color.setHex(h.skewerMeatColor);
  }

  private playClip(name: string, rate: number): void {
    if (!this.body) return;
    const action = this.body.actions.get(name)
      ?? this.body.actions.get('Idle');
    if (!action) return;
    if (this.currentClip !== name) {
      const prev = this.body.actions.get(this.currentClip);
      action.reset().setEffectiveWeight(1).play();
      if (prev && prev !== action) prev.crossFadeTo(action, 0.18, false);
      this.currentClip = name;
    }
    action.timeScale = rate;
  }

  /** Pose de braço por código sobre o clipe (golpe, leme, nado). */
  private poseArms(state: PlayerBodyState): void {
    if (!this.body) return;
    const bone = (name: string) => this.body!.bones.get(name)
      ?? this.body!.bones.get(name.replace(/([LR])$/, '.$1'));
    const upperR = bone('UpperArmR');
    const lowerR = bone('LowerArmR');
    const upperL = bone('UpperArmL');
    const lowerL = bone('LowerArmL');
    const holding = this.heldNow.tool !== null || this.heldNow.shell
      || this.heldNow.item !== null;
    if (state.swing > 0.01 && upperR) {
      // Golpe: braço direito levanta e desce com o gesto real.
      upperR.rotation.x -= state.swing * 1.5;
      upperR.rotation.z += state.swing * 0.35;
      if (lowerR) lowerR.rotation.x -= state.swing * 0.5;
    } else if (holding && upperR
      && this.motion !== 'nadando' && this.motion !== 'voando') {
      // Segurando: antebraço à frente, item legível de trás.
      upperR.rotation.x -= 0.55;
      if (lowerR) lowerR.rotation.x -= 0.75;
    }
    if (this.motion === 'leme') {
      // Duas mãos no timão/alavanca, corpo firme atrás dele.
      if (upperR) upperR.rotation.x -= 0.85;
      if (upperL) upperL.rotation.x -= 0.85;
      if (lowerR) lowerR.rotation.x -= 0.35;
      if (lowerL) lowerL.rotation.x -= 0.35;
    }
    if (this.motion === 'nadando') {
      // Braçada alternada no ritmo do nado.
      const stroke = Math.sin(this.phase * 2.2);
      if (upperR) upperR.rotation.x -= 1.4 + stroke * 0.9;
      if (upperL) upperL.rotation.x -= 1.4 - stroke * 0.9;
      if (lowerR) lowerR.rotation.x -= 0.4 + Math.max(0, stroke) * 0.5;
      if (lowerL) lowerL.rotation.x -= 0.4 + Math.max(0, -stroke) * 0.5;
    }
    if (this.motion === 'pulando') {
      // Braços abertos para equilibrar, pernas recolhidas.
      if (upperR) upperR.rotation.z += 0.7;
      if (upperL) upperL.rotation.z -= 0.7;
      const legR = bone('UpperLegR');
      const legL = bone('UpperLegL');
      if (legR) legR.rotation.x -= 0.55;
      if (legL) legL.rotation.x += 0.35;
    }
    if (this.motion === 'montado') {
      const legR = bone('UpperLegR');
      const legL = bone('UpperLegL');
      if (legR) { legR.rotation.x -= 0.9; legR.rotation.z += 0.45; }
      if (legL) { legL.rotation.x -= 0.9; legL.rotation.z -= 0.45; }
    }
  }

  update(state: PlayerBodyState): void {
    if (!this.body || state.dt <= 0) return;
    this.phase += state.dt * Math.max(0.6, state.speed);
    this.motion = playerBodyMotion(state);
    // Rumo do corpo: movimento manda andando; parado/golpe/leme
    // o corpo encara a mira, como quem usa a ferramenta.
    const targetYaw = state.swing > 0.01 || this.motion === 'leme'
      || state.moveYaw === null
      ? state.viewYaw + Math.PI
      : state.moveYaw;
    this.yaw += bodyAngleDelta(this.yaw, targetYaw)
      * (1 - Math.exp(-state.dt * 10));
    // Inclinação do corpo inteiro por meio: nado/voo deitado,
    // corrida inclinada, leme firme.
    const targetPitch = this.motion === 'nadando' ? -1.25
      : this.motion === 'voando' ? -1.05
        : this.motion === 'correndo' ? 0.16
          : this.motion === 'andando' || this.motion === 'conves' ? 0.05
            : 0;
    this.pitch += (targetPitch - this.pitch)
      * (1 - Math.exp(-state.dt * 6));
    const root = this.body.root;
    if (this.motion === 'nadando' || this.motion === 'voando') {
      // Corpo horizontal na superfície/no ar, cabeça no olho.
      root.position.set(state.x, state.y - 0.32, state.z);
    } else {
      root.position.set(state.x, state.feetY, state.z);
    }
    root.rotation.set(this.pitch, this.yaw, 0, 'YXZ');
    const clip = state.carryingLog
      && (this.motion === 'andando' || this.motion === 'conves'
        || this.motion === 'correndo')
      ? 'Walk_Carry' : playerBodyClip(this.motion);
    const rate = clip.startsWith('Walk')
      ? playerBodyWalkRate(state.speed) : 1;
    this.playClip(clip, rate);
    this.body.mixer.update(state.dt);
    this.poseArms(state);
    if (!clip.startsWith('Walk')) {
      settleNpcFeetPose(this.body.feet, state.dt);
    }
  }

  stats(): Record<string, unknown> {
    return {
      ready: this.ready,
      loadError: this.loadError,
      visible: this.group.visible,
      motion: this.motion,
      clip: this.currentClip,
      yaw: Number(this.yaw.toFixed(2)),
      heldTool: this.heldNow.tool,
      heldItem: this.heldNow.item,
      shell: this.heldNow.shell,
      triangles: this.body?.triangles ?? 0,
    };
  }

  dispose(): void {
    this.disposed = true;
    if (this.body) {
      this.body.mixer.stopAllAction();
      this.body.mesh.geometry.dispose();
      (this.body.mesh.material as THREE.Material).dispose();
      for (const foot of this.body.feet) {
        foot.geometry.dispose();
        (foot.material as THREE.Material).dispose();
      }
      this.group.remove(this.body.root);
    }
  }
}
