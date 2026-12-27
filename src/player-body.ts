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
 * pessoa seguindo o punho direito. Andar/correr usam o Walk do
 * modelo no ritmo do passo; pular/nadar/voar/leme/montado são
 * poses do corpo inteiro sobre o Idle, sem clipe inventado.
 *
 * v22 (defeitos apontados pelo Thiago): avatar deitado
 * flutuando, sem animação e ferramenta gigantesca. Causas:
 * (1) a inclinação de nado/voo tinha o sinal trocado e girava
 * pela sola — corpo de costas no ar; agora inclina para a
 * frente com pivô na cabeça/olho e membros animados.
 * (2) o Idle do modelo não anima braço: a pose por código
 * somava rotação a cada quadro sem restaurar a base, girando
 * os braços sem parar; agora a base é restaurada antes do
 * deslocamento. (3) o item era filho do osso FistR, cuja
 * escala mundial é ~55x (armadura 100x do modelo) — a
 * ferramenta nascia gigante; agora o item segue a posição do
 * punho em espaço do grupo, em escala real de metros.
 *
 * v26 (desenho do Thiago): no leme o avatar segura o comando
 * físico de verdade — as duas mãos vão aos pontos de pegada do
 * timão/cana por IK de dois ossos, o corpo encara a proa com
 * uma torção leve conforme a direção e nada disso lê a câmera:
 * orbitar ao redor do veículo não arrasta o avatar junto. O
 * item da mão some no leme: mão ocupada não segura ferramenta.
 */

export interface HelmGripTarget {
  /** Pegada da mão esquerda (bombordo), no mundo. */
  left: { x: number; y: number; z: number };
  /** Pegada da mão direita (estibordo), no mundo. */
  right: { x: number; y: number; z: number };
  /** Direção -1 bombordo … 1 estibordo. */
  steering: number;
}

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
  /** Pegadas do comando no leme (v26); null fora do leme. */
  helmGrip?: HelmGripTarget | null;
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
  /** Punho direito: o item segue a posição dele, sem herdar a
   * escala ~55x da armadura (v22). */
  private fist: THREE.Object3D | null = null;
  /** Rotação de repouso dos braços (o Idle não os anima). */
  private armBase = new Map<string, THREE.Euler>();
  private rootY = 0;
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
  /** Erro mão→pegada do último quadro no leme (bancada, v26). */
  private helmGripError = { left: -1, right: -1 };
  private helmSteering = 0;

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
    // Item em escala real (metros), filho do grupo — nunca do
    // osso, cuja escala mundial multiplicaria o tamanho (v22).
    // A posição/orientação são sincronizadas ao punho a cada
    // quadro em syncHeldToFist.
    this.holder.name = 'item-na-mao-terceira-pessoa';
    this.holder.scale.setScalar(1);
    this.group.add(this.holder);
    this.refreshHeld();
    void loadHumanTemplates().then((templates) => {
      if (this.disposed) return;
      this.body = buildHumanBody(templates.homem, PLAYER_DEF);
      this.group.add(this.body.root);
      this.fist = this.body.bones.get('FistR')
        ?? this.body.bones.get('Fist.R') ?? null;
      // Os ossos do modelo têm ponto no nome (UpperArm.R): a
      // base guarda o nome real, senão a restauração da pose
      // não alcança osso nenhum e o deslocamento soma (v26).
      for (const name of [
        'UpperArm.R', 'LowerArm.R', 'UpperArm.L', 'LowerArm.L',
        'UpperArmR', 'LowerArmR', 'UpperArmL', 'LowerArmL',
      ]) {
        const bone = this.body.bones.get(name);
        if (bone) this.armBase.set(name, bone.rotation.clone());
      }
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
      action.reset().setEffectiveWeight(1);
      if (prev && prev !== action) prev.crossFadeTo(action, 0.18, false);
      action.play();
      this.currentClip = name;
    } else if (!action.isRunning()) {
      action.reset().setEffectiveWeight(1).play();
    }
    action.timeScale = rate;
  }

  /** Pose de braço por código sobre o clipe (golpe, leme, nado). */
  private poseArms(state: PlayerBodyState, clip: string): void {
    if (!this.body) return;
    // O Idle não anima os braços: sem restaurar a base, o
    // deslocamento abaixo somaria a cada quadro e os braços
    // girariam sem parar (v22). No Walk o mixer já assentou.
    if (!clip.startsWith('Walk')) {
      for (const [name, base] of this.armBase) {
        this.body.bones.get(name)?.rotation.copy(base);
      }
    }
    const bone = (name: string) => this.body!.bones.get(name)
      ?? this.body!.bones.get(name.replace(/([LR])$/, '.$1'));
    const upperR = bone('UpperArmR');
    const lowerR = bone('LowerArmR');
    const upperL = bone('UpperArmL');
    const lowerL = bone('LowerArmL');
    const holding = this.heldNow.tool !== null || this.heldNow.shell
      || this.heldNow.item !== null;
    const atHelmGrip = this.motion === 'leme' && !!state.helmGrip;
    if (atHelmGrip) {
      // Pré-pose do IK: braços à frente e cotovelos para baixo/
      // fora, para a solução nascer natural e não dobrar ao
      // contrário. Quem fecha a mão na pegada é solveHelmGrip.
      if (upperR) { upperR.rotation.x -= 0.8; upperR.rotation.z += 0.18; }
      if (upperL) { upperL.rotation.x -= 0.8; upperL.rotation.z -= 0.18; }
      if (lowerR) lowerR.rotation.x -= 0.3;
      if (lowerL) lowerL.rotation.x -= 0.3;
    } else if (state.swing > 0.01 && upperR) {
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
    if (this.motion === 'leme' && !atHelmGrip) {
      // Reserva sem pegada calculada: braços à frente.
      if (upperR) upperR.rotation.x -= 0.85;
      if (upperL) upperL.rotation.x -= 0.85;
      if (lowerR) lowerR.rotation.x -= 0.35;
      if (lowerL) lowerL.rotation.x -= 0.35;
    }
    if (this.motion === 'nadando' || this.motion === 'voando') {
      // Braçada alternada no ritmo do nado/voo e pernas
      // batendo atrás: corpo inclinado para a frente, nunca
      // deitado de costas parado no ar (v22).
      const stroke = Math.sin(this.phase * 2.2);
      if (upperR) upperR.rotation.x -= 1.4 + stroke * 0.9;
      if (upperL) upperL.rotation.x -= 1.4 - stroke * 0.9;
      if (lowerR) lowerR.rotation.x -= 0.4 + Math.max(0, stroke) * 0.5;
      if (lowerL) lowerL.rotation.x -= 0.4 + Math.max(0, -stroke) * 0.5;
      const legR = bone('UpperLegR');
      const legL = bone('UpperLegL');
      const kick = Math.sin(this.phase * 3.1) * 0.38;
      if (legR) legR.rotation.x += 0.25 + kick;
      if (legL) legL.rotation.x += 0.25 - kick;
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

  private bone(name: string): THREE.Object3D | undefined {
    return this.body?.bones.get(name)
      ?? this.body?.bones.get(name.replace(/([LR])$/, '.$1'));
  }

  /**
   * IK de dois ossos (CCD) levando o punho à pegada do comando:
   * gira antebraço e braço, nessa ordem, algumas passadas — a
   * mão assenta no aro/travessa e acompanha o giro do timão
   * quadro a quadro. Custo: só o avatar no leme, poucos ossos.
   */
  private solveArmGrip(
    side: 'L' | 'R', target: { x: number; y: number; z: number },
  ): number {
    const upper = this.bone(`UpperArm${side}`);
    const lower = this.bone(`LowerArm${side}`);
    const fist = this.bone(`Fist${side}`);
    if (!upper || !lower || !fist) return -1;
    const goal = new THREE.Vector3(target.x, target.y, target.z);
    const bonePos = new THREE.Vector3();
    const fistPos = new THREE.Vector3();
    const toFist = new THREE.Vector3();
    const toGoal = new THREE.Vector3();
    for (let pass = 0; pass < 8; pass++) {
      for (const bone of [lower, upper]) {
        this.group.updateMatrixWorld(true);
        bone.getWorldPosition(bonePos);
        fist.getWorldPosition(fistPos);
        toFist.copy(fistPos).sub(bonePos);
        toGoal.copy(goal).sub(bonePos);
        if (toFist.lengthSq() < 1e-8 || toGoal.lengthSq() < 1e-8) continue;
        const delta = new THREE.Quaternion().setFromUnitVectors(
          toFist.normalize(), toGoal.normalize(),
        );
        const parentQuat = bone.parent
          ? bone.parent.getWorldQuaternion(new THREE.Quaternion())
          : new THREE.Quaternion();
        const worldQuat = bone.getWorldQuaternion(new THREE.Quaternion());
        bone.quaternion.copy(parentQuat.invert())
          .multiply(delta).multiply(worldQuat);
        bone.updateMatrixWorld(true);
      }
      fist.getWorldPosition(fistPos);
      if (fistPos.distanceTo(goal) < 0.012) break;
    }
    fist.getWorldPosition(fistPos);
    return fistPos.distanceTo(goal);
  }

  private solveHelmGrip(grip: HelmGripTarget): void {
    this.helmSteering = grip.steering;
    this.helmGripError = {
      left: this.solveArmGrip('L', grip.left),
      right: this.solveArmGrip('R', grip.right),
    };
  }

  update(state: PlayerBodyState): void {
    if (!this.body || state.dt <= 0) return;
    this.phase += state.dt * Math.max(0.6, state.speed);
    this.motion = playerBodyMotion(state);
    // Rumo do corpo: movimento manda andando; parado/golpe o
    // corpo encara a mira. No leme (v26) viewYaw já vem do
    // casco (proa), nunca da câmera: o corpo assenta na proa
    // de uma vez, com torção leve para o lado da direção —
    // orbitar o veículo não gira o avatar junto.
    const helmGrip = this.motion === 'leme' ? state.helmGrip : null;
    const targetYaw = (state.swing > 0.01 || this.motion === 'leme'
      || state.moveYaw === null
      ? state.viewYaw + Math.PI
      : state.moveYaw)
      - (helmGrip ? helmGrip.steering * 0.16 : 0);
    if (this.motion === 'leme') {
      this.yaw = targetYaw;
    } else {
      this.yaw += bodyAngleDelta(this.yaw, targetYaw)
        * (1 - Math.exp(-state.dt * 10));
    }
    // Inclinação do corpo inteiro por meio: sinal positivo
    // inclina a cabeça para a frente do corpo (o sinal antigo
    // deitava o avatar de costas, flutuando — v22). Em terra o
    // corpo fica em pé assentado nos pés; nado/voo inclinam
    // para a frente com a cabeça no olho.
    const targetPitch = this.motion === 'nadando' ? 0.62
      : this.motion === 'voando' ? 0.72
        : this.motion === 'correndo' ? 0.16
          : this.motion === 'leme' ? 0.07
            : this.motion === 'andando' || this.motion === 'conves' ? 0.05
              : 0;
    this.pitch += (targetPitch - this.pitch)
      * (1 - Math.exp(-state.dt * 6));
    const root = this.body.root;
    if (this.motion === 'nadando' || this.motion === 'voando') {
      // Pivô na cabeça: a raiz recua para trás e para baixo do
      // olho pelo comprimento inclinado do corpo, em vez de
      // girar pela sola e jogar a cabeça longe do olho.
      const headAlongBody = 1.62;
      const fwdX = Math.sin(this.yaw);
      const fwdZ = Math.cos(this.yaw);
      const forward = headAlongBody * Math.sin(this.pitch);
      root.position.set(
        state.x - fwdX * forward,
        state.y - headAlongBody * Math.cos(this.pitch)
          + (this.motion === 'nadando' ? 0.16 : 0),
        state.z - fwdZ * forward,
      );
    } else {
      root.position.set(state.x, state.feetY, state.z);
    }
    this.rootY = root.position.y;
    root.rotation.set(this.pitch, this.yaw, 0, 'YXZ');
    const clip = state.carryingLog
      && (this.motion === 'andando' || this.motion === 'conves'
        || this.motion === 'correndo')
      ? 'Walk_Carry' : playerBodyClip(this.motion);
    const rate = clip.startsWith('Walk')
      ? playerBodyWalkRate(state.speed) : 1;
    this.playClip(clip, rate);
    this.body.mixer.update(state.dt);
    this.poseArms(state, clip);
    if (helmGrip) {
      // Mãos no comando físico (v26), depois do clipe/pose.
      this.group.updateMatrixWorld(true);
      this.solveHelmGrip(helmGrip);
    } else {
      this.helmGripError = { left: -1, right: -1 };
      this.helmSteering = 0;
    }
    if (!clip.startsWith('Walk')) {
      settleNpcFeetPose(this.body.feet, state.dt);
    }
    this.syncHeldToFist(state);
  }

  /**
   * Item na mão em escala real (v22): segue a posição mundial
   * do punho direito, com orientação do corpo (cabo inclinado
   * para a frente, acompanhando o golpe), sem herdar a escala
   * ~55x da armadura que deixava a ferramenta gigantesca.
   */
  private syncHeldToFist(state: PlayerBodyState): void {
    // No leme as duas mãos estão no comando: item guardado (v26).
    if (!this.body || !this.fist || this.motion === 'leme') {
      this.holder.visible = false;
      return;
    }
    this.holder.visible = true;
    this.group.updateMatrixWorld(true);
    const fistWorld = this.fist.getWorldPosition(new THREE.Vector3());
    this.holder.position.copy(this.group.worldToLocal(fistWorld));
    const groupQuat = this.group.getWorldQuaternion(
      new THREE.Quaternion(),
    ).invert();
    const bodyQuat = new THREE.Quaternion().setFromEuler(
      new THREE.Euler(this.pitch, this.yaw, 0, 'YXZ'),
    );
    const gripQuat = new THREE.Quaternion().setFromEuler(
      new THREE.Euler(0.42 - state.swing * 1.15, 0, 0.1),
    );
    this.holder.quaternion.copy(groupQuat).multiply(bodyQuat)
      .multiply(gripQuat);
    this.holder.scale.setScalar(1);
  }

  stats(): Record<string, unknown> {
    return {
      ready: this.ready,
      loadError: this.loadError,
      visible: this.group.visible,
      motion: this.motion,
      clip: this.currentClip,
      yaw: Number(this.yaw.toFixed(2)),
      pitch: Number(this.pitch.toFixed(2)),
      rootY: Number(this.rootY.toFixed(2)),
      heldScale: this.holder.scale.x,
      heldVisible: this.holder.visible,
      helmSteering: Number(this.helmSteering.toFixed(2)),
      helmGripError: {
        left: Number(this.helmGripError.left.toFixed(3)),
        right: Number(this.helmGripError.right.toFixed(3)),
      },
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
