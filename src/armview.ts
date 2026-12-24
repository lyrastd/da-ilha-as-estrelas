import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { buildToolModels } from './handview';
import type { ToolKind } from './items';
// Braço importado enxugado (só direito, animações usadas, textura
// 256px) embutido em base64 no HTML único via assetsInlineLimit.
// PSX First Person Arms, de Drillimpact, licença CC0 — ver README.
import bracoGlbUrl from './assets/braco-direito.glb?url';

/**
 * Encaixe EXATO ajustado pelo Thiago no editor de encaixe
 * (encaixe-thiago-2026-12-24.json). Não "corrigir" os números:
 * adaga com rotação Y 48° e escala 0,88 contra a base -35°/1,65
 * é escolha dele. Ferramenta não ajustada segue a base dele.
 * Escala da ferramenta no osso = escala × fatorModelo (0,45),
 * como no editor; a concha usa a escala direta, sem o fator.
 */
const FATOR_MODELO = 0.45;
interface Encaixe {
  posicao: { x: number; y: number; z: number };
  rotacaoGraus: { x: number; y: number; z: number };
  escala: number;
  maoRotacaoGraus: { x: number; y: number; z: number };
  dedosGraus: Record<string, number>;
}
const dedosZerados = (): Record<string, number> => ({
  geral: 0, indicador: 0, medio: 0, anelar: 0, minimo: 0, polegar: 0,
});
const baseEncaixe = (escala = 1.65): Encaixe => ({
  posicao: { x: -0.021, y: 0.09, z: 0.01 },
  rotacaoGraus: { x: 81.5, y: -35, z: 4 },
  escala,
  maoRotacaoGraus: { x: 0, y: 0, z: 0 },
  dedosGraus: dedosZerados(),
});
const ENCAIXE: Record<ToolKind, Encaixe> = {
  adaga: {
    posicao: { x: -0.021, y: 0.09, z: 0.01 },
    rotacaoGraus: { x: 81.5, y: 48, z: 4 },
    escala: 0.88,
    maoRotacaoGraus: { x: 0, y: 0, z: 0 },
    dedosGraus: dedosZerados(),
  },
  faca_pedra: baseEncaixe(),
  faca: baseEncaixe(),
  espada: baseEncaixe(),
  machado: baseEncaixe(0.88),
  machado_grande: baseEncaixe(),
  lanca: baseEncaixe(1.43),
  lanca_longa: baseEncaixe(),
  picareta: baseEncaixe(),
  picareta_reforcada: baseEncaixe(),
  martelo: baseEncaixe(),
  martelo_pedra: baseEncaixe(),
};
const ENCAIXE_CONCHA: Encaixe = {
  posicao: { x: 0, y: 0.12, z: 0 },
  rotacaoGraus: { x: 90, y: 0, z: 0 },
  escala: 0.55,
  maoRotacaoGraus: { x: -90, y: 0, z: 0 },
  dedosGraus: { ...dedosZerados(), geral: -28 },
};

const DEG = Math.PI / 180;
const FINGER_PREFIX: Record<string, string> = {
  indicador: 'f_index', medio: 'f_middle', anelar: 'f_ring',
  minimo: 'f_pinky', polegar: 'thumb',
};
const PHALANX_FACTOR = [1, 0.8, 0.6];

/**
 * Viewmodel do braço importado: mão direita com rig, ferramenta
 * anexada ao osso da mão com o encaixe do Thiago, concha na pose
 * dele, knife_idle de repouso e knife_hit_01 no golpe. Se o GLB
 * falhar, `ready` nunca vira true e quem chama mostra a mão
 * procedural — nunca mão invisível.
 */
export class ArmView {
  readonly group = new THREE.Group();
  ready = false;
  failed = false;

  private mixer: THREE.AnimationMixer | null = null;
  private idle: THREE.AnimationAction | null = null;
  private hit: THREE.AnimationAction | null = null;
  private handBone: THREE.Object3D | null = null;
  private fingerBones = new Map<string, THREE.Object3D[]>();
  private toolHolder = new THREE.Group();
  private shellHolder = new THREE.Group();
  private tools: Map<ToolKind, THREE.Group>;
  private shell: THREE.Group;
  private shellWater: THREE.Mesh;
  private kind: ToolKind | null = null;
  private showShell = false;
  private waterVisible = false;
  private hitUntil = 0;
  private wrap: THREE.Group | null = null;

  constructor(private onReady: () => void) {
    const built = buildToolModels();
    this.tools = built.models;
    this.shell = built.shell;
    this.shellWater = built.shellWater;
    for (const model of this.tools.values()) this.toolHolder.add(model);
    this.shellHolder.add(this.shell);
    this.group.visible = false;
    void this.load();
  }

  private async load(): Promise<void> {
    try {
      const buffer = await this.glbBuffer();
      const gltf = await new GLTFLoader().parseAsync(buffer, '');
      const model = gltf.scene;
      // Mesmo material do editor, mas viewmodel sempre por cima do
      // mundo: água/nuvem nunca cobrem a mão.
      model.traverse((obj) => {
        const mesh = obj as THREE.Mesh;
        if (!mesh.isMesh) return;
        mesh.frustumCulled = false;
        mesh.renderOrder = 990;
        const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
        for (const mat of mats) {
          mat.depthTest = false;
          mat.depthWrite = false;
          mat.transparent = true;
          (mat as THREE.MeshStandardMaterial).fog = false;
        }
      });
      this.mixer = new THREE.AnimationMixer(model);
      const clip = (name: string) => gltf.animations.find((a) => a.name === name);
      const idleClip = clip('knife_idle') ?? gltf.animations[0];
      this.idle = this.mixer.clipAction(idleClip);
      this.idle.play();
      // Âncora no meio do knife_idle, como no editor.
      this.mixer.update(idleClip.duration * 0.5);
      const hitClip = clip('knife_hit_01');
      if (hitClip) {
        this.hit = this.mixer.clipAction(hitClip);
        this.hit.setLoop(THREE.LoopOnce, 1);
        this.hit.clampWhenFinished = true;
        // Golpe do jogo dura ~0,3 s; o clipe tem 0,7 s.
        this.hit.timeScale = 2.3;
      }
      const hand = model.getObjectByName('handR');
      if (!hand) throw new Error('osso handR não encontrado');
      this.handBone = hand;
      model.traverse((obj) => {
        for (const [finger, prefix] of Object.entries(FINGER_PREFIX)) {
          if (obj.name.startsWith(prefix) && obj.name.endsWith('R')) {
            const list = this.fingerBones.get(finger) ?? [];
            list.push(obj);
            this.fingerBones.set(finger, list);
          }
        }
      });
      for (const list of this.fingerBones.values()) {
        list.sort((a, b) => a.name.localeCompare(b.name));
      }
      hand.add(this.toolHolder);
      hand.add(this.shellHolder);
      // Ancora o modelo pela mão: a origem do grupo é o punho, como
      // no viewmodel procedural, e o antebraço sai pelo canto.
      model.updateWorldMatrix(true, true);
      const handPos = new THREE.Vector3().setFromMatrixPosition(hand.matrixWorld);
      model.position.sub(handPos);
      const wrap = new THREE.Group();
      wrap.add(model);
      wrap.rotation.set(MODEL_ROTATION.x, MODEL_ROTATION.y, MODEL_ROTATION.z);
      wrap.scale.setScalar(MODEL_SCALE);
      wrap.position.set(MODEL_OFFSET.x, MODEL_OFFSET.y, MODEL_OFFSET.z);
      this.wrap = wrap;
      this.group.add(wrap);
      this.ready = true;
      this.applyShow();
      this.onReady();
    } catch (err) {
      this.failed = true;
      console.warn('Braço importado não carregou; usando mão procedural.', err);
    }
  }

  private async glbBuffer(): Promise<ArrayBuffer> {
    if (bracoGlbUrl.startsWith('data:')) {
      const base64 = bracoGlbUrl.slice(bracoGlbUrl.indexOf(',') + 1);
      const binary = atob(base64);
      const bytes = new Uint8Array(binary.length);
      for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
      return bytes.buffer;
    }
    const res = await fetch(bracoGlbUrl);
    if (!res.ok) throw new Error(`GLB ${res.status}`);
    return res.arrayBuffer();
  }

  /** Mostra a ferramenta equipada ou a concha (null = nada na mão). */
  show(kind: ToolKind | null, shell: boolean, waterVisible: boolean): void {
    this.kind = kind;
    this.showShell = shell;
    this.waterVisible = waterVisible;
    this.applyShow();
  }

  private applyShow(): void {
    if (!this.ready) return;
    const encaixe = this.showShell
      ? ENCAIXE_CONCHA
      : this.kind ? ENCAIXE[this.kind] : null;
    this.group.visible = encaixe !== null;
    if (!encaixe) return;
    this.toolHolder.visible = !this.showShell;
    this.shellHolder.visible = this.showShell;
    for (const [kind, model] of this.tools) {
      model.visible = !this.showShell && kind === this.kind;
    }
    this.shell.visible = this.showShell;
    this.shellWater.visible = this.waterVisible;
    // Composição na tela: a concha entra um pouco mais no quadro
    // (o encaixe dela no osso continua o do Thiago, sem mexer).
    if (this.wrap) {
      this.wrap.position.set(
        MODEL_OFFSET.x + (this.showShell ? -0.07 : 0),
        MODEL_OFFSET.y + (this.showShell ? 0.03 : 0),
        MODEL_OFFSET.z,
      );
    }
    const holder = this.showShell ? this.shellHolder : this.toolHolder;
    holder.position.set(encaixe.posicao.x, encaixe.posicao.y, encaixe.posicao.z);
    holder.rotation.set(
      encaixe.rotacaoGraus.x * DEG,
      encaixe.rotacaoGraus.y * DEG,
      encaixe.rotacaoGraus.z * DEG,
    );
    holder.scale.setScalar(
      this.showShell ? encaixe.escala : encaixe.escala * FATOR_MODELO,
    );
  }

  /** Golpe: knife_hit_01 por cima do repouso, voltando ao idle. */
  swing(): void {
    if (!this.ready || !this.hit || !this.idle || this.showShell) return;
    this.hit.reset();
    this.hit.enabled = true;
    this.hit.setEffectiveWeight(1);
    this.idle.crossFadeTo(this.hit, 0.05, false);
    this.hit.play();
    this.hitUntil = performance.now()
      + (this.hit.getClip().duration / this.hit.timeScale) * 1000;
  }

  update(dt: number): void {
    if (!this.ready || !this.mixer) return;
    if (this.hit && this.idle && this.hitUntil > 0
      && performance.now() >= this.hitUntil) {
      this.hitUntil = 0;
      this.idle.reset();
      this.idle.enabled = true;
      this.idle.setEffectiveWeight(1);
      this.hit.crossFadeTo(this.idle, 0.12, false);
      this.idle.play();
    }
    this.mixer.update(dt);
    // Pose da mão e curvatura dos dedos do Thiago por cima da
    // animação, como no editor (base congelada + deslocamento).
    const encaixe = this.showShell
      ? ENCAIXE_CONCHA
      : this.kind ? ENCAIXE[this.kind] : null;
    if (!encaixe || !this.handBone) return;
    const mao = encaixe.maoRotacaoGraus;
    if (mao.x || mao.y || mao.z) {
      const offset = new THREE.Quaternion().setFromEuler(
        new THREE.Euler(mao.x * DEG, mao.y * DEG, mao.z * DEG),
      );
      this.handBone.quaternion.multiply(offset);
    }
    const dedos = encaixe.dedosGraus;
    for (const [finger, bones] of this.fingerBones) {
      const angle = (dedos.geral + (dedos[finger] ?? 0)) * DEG;
      if (!angle) continue;
      bones.forEach((bone, i) => {
        const offset = new THREE.Quaternion().setFromAxisAngle(
          new THREE.Vector3(1, 0, 0), angle * (PHALANX_FACTOR[i] ?? 0.6),
        );
        bone.quaternion.multiply(offset);
      });
    }
  }
}

// Orientação do modelo importado dentro do grupo da mão (câmera do
// jogo): antebraço vindo do canto inferior direito, punho na origem.
const MODEL_ROTATION = { x: 0, y: Math.PI, z: 25 * DEG };
const MODEL_OFFSET = { x: 0.02, y: -0.04, z: 0 };
const MODEL_SCALE = 1.05;
