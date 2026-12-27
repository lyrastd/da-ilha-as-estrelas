import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { buildToolModels } from './handview';
import type { ItemId, ToolKind } from './items';
import { HandSwing } from './hand-use';
// Braço importado enxugado (só direito, animações usadas, textura
// 256px) embutido em base64 no HTML único via assetsInlineLimit.
// PSX First Person Arms, de Drillimpact, licença CC0 — ver README.
import bracoGlbUrl from './assets/braco-direito.glb?url';

/**
 * Posições inicial e final do golpe configuradas pelo Thiago no
 * editor de encaixe (graus; posição x,y,z; escala; mão x,y,z;
 * braço cotovelo/ombroLevantar/ombroAbrir/ombroGirar). Não
 * "corrigir" os números dele. A inicial padrão de todas as
 * ferramentas menos a adaga é a base que ele configurou; a final
 * de cada uma é onde o uso termina. Picareta reforçada, martelo e
 * martelo maciço foram completados por Muse no mesmo padrão dele
 * (ferramenta mais pesada = golpe mais amplo/comprometido).
 * Escala da ferramenta no osso = escala × fatorModelo (0,45),
 * como no editor; a concha usa a escala direta, sem o fator.
 */
const FATOR_MODELO = 0.45;
interface BracoGraus {
  cotovelo: number;
  ombroLevantar: number;
  ombroAbrir: number;
  ombroGirar: number;
}
interface Encaixe {
  posicao: { x: number; y: number; z: number };
  rotacaoGraus: { x: number; y: number; z: number };
  escala: number;
  maoRotacaoGraus: { x: number; y: number; z: number };
  dedosGraus: Record<string, number>;
  bracoGraus: BracoGraus;
}
const dedosZerados = (): Record<string, number> => ({
  geral: 0, indicador: 0, medio: 0, anelar: 0, minimo: 0, polegar: 0,
});
const bracoZerado = (): BracoGraus => ({
  cotovelo: 0, ombroLevantar: 0, ombroAbrir: 0, ombroGirar: 0,
});
type Vec3 = [number, number, number];
type Vec4 = [number, number, number, number];
const encaixe = (
  posicao: Vec3,
  rotacaoGraus: Vec3,
  escala: number,
  maoRotacaoGraus: Vec3 = [0, 0, 0],
  braco: Vec4 = [0, 0, 0, 0],
  dedosGraus: Record<string, number> = dedosZerados(),
): Encaixe => ({
  posicao: { x: posicao[0], y: posicao[1], z: posicao[2] },
  rotacaoGraus: { x: rotacaoGraus[0], y: rotacaoGraus[1], z: rotacaoGraus[2] },
  escala,
  maoRotacaoGraus: {
    x: maoRotacaoGraus[0], y: maoRotacaoGraus[1], z: maoRotacaoGraus[2],
  },
  dedosGraus,
  bracoGraus: {
    cotovelo: braco[0], ombroLevantar: braco[1],
    ombroAbrir: braco[2], ombroGirar: braco[3],
  },
});
/** Inicial padrão dele (todas menos a adaga). */
const inicialPadrao = (): Encaixe => encaixe(
  [-0.018, 0.078, 0.03], [61, -51, 11.5], 1.65,
);
interface PosesGolpe { inicial: Encaixe; final: Encaixe }
const POSES_GOLPE: Record<ToolKind, PosesGolpe> = {
  adaga: {
    inicial: encaixe([-0.021, 0.09, 0.01], [81.5, 48, 4], 0.88),
    final: encaixe(
      [-0.021, 0.09, 0.01], [81.5, 48, 4], 0.88,
      [-26.5, 3.5, 1], [-60, 33, 8, 17],
    ),
  },
  faca_pedra: {
    inicial: inicialPadrao(),
    final: encaixe(
      [-0.021, 0.09, 0.03], [81.5, 1, 4], 1.65,
      [-6, 13.5, 19], [-55.5, -0.5, 5.5, 14.5],
    ),
  },
  faca: {
    inicial: inicialPadrao(),
    final: encaixe(
      [-0.021, 0.09, 0.03], [81.5, 1, 4], 1.65,
      [-23.5, 19, 11.5], [-51, 5.5, 0.5, 10.5],
    ),
  },
  espada: {
    inicial: inicialPadrao(),
    final: encaixe(
      [-0.021, 0.09, 0.03], [81.5, -63.5, 4], 1.65,
      [-18.5, 21.5, 19], [-48, 4, 3, 20.5],
    ),
  },
  // Espada longa (v13, projeto): mesma pose da espada dele,
  // golpe um pouco mais amplo pelo comprimento.
  espada_longa: {
    inicial: inicialPadrao(),
    final: encaixe(
      [-0.021, 0.09, 0.03], [81.5, -63.5, 4], 1.65,
      [-24, 26, 22], [-54, 5, 4, 24],
    ),
  },
  machado: {
    inicial: inicialPadrao(),
    final: encaixe(
      [-0.018, 0.09, 0.03], [81.5, -68.5, 4], 1.65,
      [-4, 29, 11.5], [-57, 8.5, 14.5, 25.5],
    ),
  },
  machado_grande: {
    inicial: inicialPadrao(),
    final: encaixe(
      [-0.018, 0.09, 0.03], [81.5, -68.5, 4], 1.65,
      [-28.5, 6.5, 3.5], [-68, 36, -3, 35.5],
    ),
  },
  lanca: {
    inicial: inicialPadrao(),
    final: encaixe(
      [-0.034, 0.134, 0.082], [9, 81, 46], 1.65,
      [-18.5, -6, -1], [-65, 24, -3, 23],
      {
        geral: 0, indicador: -24, medio: -11,
        anelar: -6, minimo: 25.5, polegar: -25.5,
      },
    ),
  },
  lanca_longa: {
    inicial: inicialPadrao(),
    final: encaixe(
      [-0.02, 0.097, 0.034], [101.5, -89, 46], 1.65,
      [-28.5, 34, 36], [-57, 21, 0, -2],
      {
        geral: 0, indicador: 2.5, medio: 23,
        anelar: 26.5, minimo: 31.5, polegar: 23,
      },
    ),
  },
  picareta: {
    inicial: inicialPadrao(),
    final: encaixe(
      [-0.018, 0.078, 0.03], [61, -51, 11.5], 1.65,
      [1, 44, -16.5], [-63.5, 16, 14.5, -0.5],
    ),
  },
  // Completadas por Muse no padrão dele (ele não fez estas três):
  picareta_reforcada: {
    inicial: inicialPadrao(),
    final: encaixe(
      [-0.018, 0.09, 0.03], [81.5, -63.5, 4], 1.65,
      [4, 52, -22], [-72, 24, 18, 6],
    ),
  },
  martelo: {
    inicial: inicialPadrao(),
    final: encaixe(
      [-0.018, 0.09, 0.03], [81.5, -68.5, 4], 1.65,
      [-8, 34, 14], [-62, 13, 16, 29],
    ),
  },
  martelo_pedra: {
    inicial: inicialPadrao(),
    final: encaixe(
      [-0.018, 0.09, 0.03], [81.5, -68.5, 4], 1.65,
      [-30, 10, 5], [-74, 40, -2, 39],
    ),
  },
  // Espeto (v11): MESMA animação da lança, por desenho do
  // Thiago — inicial é o repouso da lança e final é a estocada
  // dela, mantida enquanto ele segura o clique assando.
  espeto: {
    inicial: inicialPadrao(),
    final: encaixe(
      [-0.034, 0.134, 0.082], [9, 81, 46], 1.65,
      [-18.5, -6, -1], [-65, 24, -3, 23],
      {
        geral: 0, indicador: -24, medio: -11,
        anelar: -6, minimo: 25.5, polegar: -25.5,
      },
    ),
  },
  // Pá (Camada 4): pose completada no padrão do martelo dele —
  // cavar é golpe para baixo com o cotovelo esticando.
  pa: {
    inicial: inicialPadrao(),
    final: encaixe(
      [-0.018, 0.09, 0.03], [81.5, -68.5, 4], 1.65,
      [-8, 34, 14], [-62, 13, 16, 29],
    ),
  },
  // Tocha apagada mantém a inicial padrão dele; acesa usa
  // POSES_TOCHA_ACESA abaixo (somente-acesa). Vara lança como
  // a estocada da lança dele.
  tocha: {
    inicial: inicialPadrao(),
    final: encaixe(
      [-0.018, 0.09, 0.03], [81.5, -68.5, 4], 1.65,
      [-8, 34, 14], [-62, 13, 16, 29],
    ),
  },
  // Lampião (Camada 6 · v14): valores EXATOS do Thiago no
  // editor (tocha-lampiao-thiago-2026-12-27.json), mesma pose
  // aceso e apagado — inicial e final, mão, dedos e braço.
  lampiao: {
    inicial: encaixe(
      [-0.15, 0.024, 0.15], [-93.5, -28.5, -61.5], 1.65,
      [34, -41, -6], [-6.5, 5.5, -4.5, 0.5],
      {
        geral: -10.5, indicador: -2.5, medio: 0,
        anelar: 0, minimo: 0, polegar: 0,
      },
    ),
    final: encaixe(
      [-0.018, 0.09, 0.03], [81.5, -68.5, 4], 1.65,
      [-8, 34, 14], [-62, 13, 16, 29],
    ),
  },
  vara_pesca: {
    inicial: inicialPadrao(),
    final: encaixe(
      [-0.034, 0.134, 0.082], [9, 81, 46], 1.65,
      [-18.5, -6, -1], [-65, 24, -3, 23],
    ),
  },
};
/**
 * Tocha ACESA (Camada 6 · v14): valores EXATOS do Thiago no
 * editor (tocha-lampiao-thiago-2026-12-27.json), pose
 * somente-acesa — inicial e final, mão, dedos e braço, sem
 * "corrigir" nenhum número. Tocha apagada e TODAS as outras
 * ferramentas mantêm as poses configuradas dele acima; a base
 * e as iniciais resetadas no JSON exportado NÃO foram
 * aplicadas, os encaixes validados foram preservados.
 */
const POSES_TOCHA_ACESA: PosesGolpe = {
  inicial: encaixe(
    [-0.034, 0.097, 0.041], [96.5, -78.5, 11.5], 1.65,
    [-1, 22, 10], [-32, 14, 12, 20.5],
    {
      geral: -24.5, indicador: 3, medio: 3,
      anelar: 4, minimo: -1, polegar: -28,
    },
  ),
  final: encaixe(
    [-0.02, 0.1, 0.06], [66, -52, 10], 1.65,
    [-10, 26, 12], [-58, 16, 12, 26],
  ),
};
/**
 * Concha segurada: valores EXATOS ajustados pelo Thiago no
 * editor (concha-agua-thiago-2026-12-25.json), sobre a base
 * corrigida da v19 — clipe `relax` congelado (mão aberta),
 * deltas absolutos sobre a base capturada, mixer parado na
 * concha (dedos sem girar) e água alinhada por ele dentro da
 * tigela (transform da água em handview.ts).
 * Não "corrigir" os números dele. Braço sem delta: a composição
 * na tela abaixo é a que estica o braço e tira o buraco do
 * ombro do quadro.
 */
const ENCAIXE_CONCHA: Encaixe = {
  posicao: { x: -0.068, y: 0.157, z: 0.029 },
  rotacaoGraus: { x: -91, y: 180, z: -159 },
  escala: 0.64,
  maoRotacaoGraus: { x: 13.5, y: 61, z: -1 },
  dedosGraus: {
    geral: 0, indicador: -7, medio: 20,
    anelar: 20, minimo: 20, polegar: -3,
  },
  bracoGraus: bracoZerado(),
};
/**
 * Composição da concha na tela. Partiu do ajuste dele no editor
 * (x -0,05) e foi recuada para trás da câmera a pedido dele na
 * v19 — "estique o braço e chegue um pouco ele pra trás da
 * câmera, pois está dando para ver o buraco no ombro": girar o
 * conjunto ao redor do punho (z 13° → 38°) estica o antebraço
 * para baixo e nivela a concha, recuar +0,14 em z e descer
 * -0,06 tira o corte do ombro do quadro em retrato e paisagem,
 * sem a concha sair da tela nem encolher (escala 1,12). O
 * encaixe da concha na mão continua o dele, intacto.
 */
const CONCHA_TELA = {
  posicao: { x: -0.05, y: -0.06, z: 0.14 },
  rotacaoGraus: { x: 0, y: 180, z: 38 },
  escala: 1.12,
};

const DEG = Math.PI / 180;
const FINGER_PREFIX: Record<string, string> = {
  indicador: 'f_index', medio: 'f_middle', anelar: 'f_ring',
  minimo: 'f_pinky', polegar: 'thumb',
};
const PHALANX_FACTOR = [1, 0.8, 0.6];

/**
 * Viewmodel do braço importado: mão direita com rig, ferramenta
 * anexada ao osso da mão, concha na pose dele. Repouso é o
 * knife_idle CONGELADO no meio do clipe (a mesma base do editor,
 * onde ele configurou inicial/final); o golpe interpola
 * gradualmente da posição inicial à final dele e volta, sem
 * clipe genérico por baixo. Se o GLB falhar, `ready` nunca vira
 * true e quem chama mostra a mão procedural — nunca invisível.
 */
export class ArmView {
  readonly group = new THREE.Group();
  ready = false;
  failed = false;

  private mixer: THREE.AnimationMixer | null = null;
  private idle: THREE.AnimationAction | null = null;
  private idleMidTime = 0;
  private relax: THREE.AnimationAction | null = null;
  private relaxMidTime = 0;
  private shellPoseActive = false;
  private handBone: THREE.Object3D | null = null;
  private shoulderBone: THREE.Object3D | null = null;
  private elbowBone: THREE.Object3D | null = null;
  private fingerBones = new Map<string, THREE.Object3D[]>();
  // Bases congeladas (mão + dedos + ombro/cotovelo) de cada pose:
  // os deltas são aplicados de forma ABSOLUTA sobre a base.
  // Multiplicar delta a cada quadro sobre animação pausada
  // acumulava rotação — os dedos giravam sozinhos (Thiago).
  private idleHandBase: THREE.Quaternion | null = null;
  private idleFingerBase = new Map<THREE.Object3D, THREE.Quaternion>();
  private idleArmBase: { ombro: THREE.Quaternion; cotovelo: THREE.Quaternion } | null = null;
  private relaxHandBase: THREE.Quaternion | null = null;
  private relaxFingerBase = new Map<THREE.Object3D, THREE.Quaternion>();
  private relaxArmBase: { ombro: THREE.Quaternion; cotovelo: THREE.Quaternion } | null = null;
  private toolHolder = new THREE.Group();
  private shellHolder = new THREE.Group();
  private itemHolder = new THREE.Group();
  private tools: Map<ToolKind, THREE.Group>;
  private items: Map<ItemId, THREE.Group>;
  private skewerMeat: THREE.Mesh;
  private shell: THREE.Group;
  private shellWater: THREE.Mesh;
  private kind: ToolKind | null = null;
  private itemId: ItemId | null = null;
  private showShell = false;
  private waterVisible = false;
  /** Tocha acesa na mão (v11): só ela usa POSES_TOCHA_ACESA. */
  private torchLit = false;
  // Estado do golpe separado do segurar/prévia (v6): soltar o
  // segurar a cada quadro não apaga mais o golpe do clique.
  private swingState = new HandSwing();
  private swingKind: ToolKind | null = null;
  // Relógio do jogo (v6): o golpe avança pelo dt dos quadros,
  // não pelo relógio real — com quadro lento ele não some
  // entre um quadro e outro; sempre interpola na tela.
  private clockMs = 0;
  // Mão vazia também gesticula no clique (v6): o braço entra
  // em quadro só durante o gesto, na pose da adaga dele sem a
  // lâmina — fora do gesto, nada na tela como antes.
  private swingEmpty = false;
  private aspect = 16 / 9;
  private wrap: THREE.Group | null = null;

  constructor(
    private onReady: () => void,
    prebuilt?: ReturnType<typeof buildToolModels>,
  ) {
    const built = prebuilt ?? buildToolModels();
    this.tools = built.models;
    this.items = built.items;
    this.skewerMeat = built.skewerMeat;
    this.shell = built.shell;
    this.shellWater = built.shellWater;
    for (const model of this.tools.values()) this.toolHolder.add(model);
    for (const model of this.items.values()) this.itemHolder.add(model);
    this.shellHolder.add(this.shell);
    // Ferramenta e concha com profundidade real, igual ao braço:
    // o punho cobre o trecho do cabo que ele segura.
    for (const holder of [this.toolHolder, this.shellHolder, this.itemHolder]) {
      holder.traverse((obj) => {
        const mesh = obj as THREE.Mesh;
        if (!mesh.isMesh) return;
        mesh.onBeforeRender = clearViewmodelDepth;
        const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
        for (const mat of mats) {
          mat.depthTest = true;
          mat.depthWrite = true;
          mat.transparent = true;
          (mat as THREE.MeshStandardMaterial).fog = false;
        }
      });
    }
    this.group.visible = false;
    void this.load();
  }

  private async load(): Promise<void> {
    try {
      const buffer = await this.glbBuffer();
      const gltf = await new GLTFLoader().parseAsync(buffer, '');
      const model = gltf.scene;
      // Viewmodel sempre por cima do mundo (água/nuvem nunca cobrem
      // a mão), mas com profundidade REAL entre mão e ferramenta:
      // sem depth, a ferramenta (renderOrder maior) desenhava por
      // cima do punho inteiro — cabo inteiro visível e parte
      // interna dos dedos aparecendo (observação do Thiago). O
      // clearDepth no primeiro desenho do viewmodel apaga a
      // profundidade do mundo; dentro do conjunto, quem está na
      // frente cobre quem está atrás, como geometria de verdade.
      model.traverse((obj) => {
        const mesh = obj as THREE.Mesh;
        if (!mesh.isMesh) return;
        mesh.frustumCulled = false;
        mesh.renderOrder = 990;
        mesh.onBeforeRender = clearViewmodelDepth;
        const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
        for (const mat of mats) {
          mat.depthTest = true;
          mat.depthWrite = true;
          mat.transparent = true;
          (mat as THREE.MeshStandardMaterial).fog = false;
        }
      });
      this.mixer = new THREE.AnimationMixer(model);
      const clip = (name: string) => gltf.animations.find((a) => a.name === name);
      const idleClip = clip('knife_idle') ?? gltf.animations[0];
      this.idle = this.mixer.clipAction(idleClip);
      this.idleMidTime = idleClip.duration * 0.5;
      this.idle.play();
      // Âncora CONGELADA no meio do knife_idle, como no editor:
      // é sobre essa base que inicial/final do Thiago foram
      // configuradas. Clipe em loop por baixo mexia mão/dedos/
      // braço fora do que ele modelou (e dedos giravam).
      this.mixer.update(this.idleMidTime);
      this.idle.paused = true;
      // Base da concha: relax (mão aberta) congelado no meio do
      // clipe, também como no editor.
      const relaxClip = clip('relax');
      if (relaxClip) {
        this.relax = this.mixer.clipAction(relaxClip);
        this.relaxMidTime = relaxClip.duration * 0.5;
        this.relax.enabled = false;
      }
      const hand = model.getObjectByName('handR');
      const shoulder = model.getObjectByName('upper_armR');
      const elbow = model.getObjectByName('forearmR');
      if (!hand || !shoulder || !elbow) {
        throw new Error('ossos handR/upper_armR/forearmR não encontrados');
      }
      this.handBone = hand;
      this.shoulderBone = shoulder;
      this.elbowBone = elbow;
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
      // Captura as bases congeladas (idle p/ ferramenta, relax
      // p/ concha): mão, dedos, ombro e cotovelo. Todos os deltas
      // — inclusive os do golpe interpolado — são absolutos
      // sobre a base, nunca multiplicados quadro a quadro.
      const captureBase = (
        handTarget: 'idleHandBase' | 'relaxHandBase',
        fingerTarget: Map<THREE.Object3D, THREE.Quaternion>,
        armTarget: 'idleArmBase' | 'relaxArmBase',
      ): void => {
        this[handTarget] = hand.quaternion.clone();
        for (const list of this.fingerBones.values()) {
          for (const bone of list) {
            fingerTarget.set(bone, bone.quaternion.clone());
          }
        }
        this[armTarget] = {
          ombro: shoulder.quaternion.clone(),
          cotovelo: elbow.quaternion.clone(),
        };
      };
      captureBase('idleHandBase', this.idleFingerBase, 'idleArmBase');
      if (this.relax && this.idle && this.mixer) {
        this.idle.enabled = false;
        this.relax.enabled = true;
        this.relax.setEffectiveWeight(1);
        this.relax.paused = false;
        this.relax.play();
        this.mixer.update(this.relaxMidTime);
        this.relax.paused = true;
        captureBase('relaxHandBase', this.relaxFingerBase, 'relaxArmBase');
        this.relax.enabled = false;
        this.idle.reset();
        this.idle.enabled = true;
        this.idle.setEffectiveWeight(1);
        this.idle.paused = false;
        this.idle.play();
        this.mixer.update(this.idleMidTime);
        this.idle.paused = true;
      }
      hand.add(this.toolHolder);
      hand.add(this.shellHolder);
      hand.add(this.itemHolder);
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

  /** Troca o dono do aviso de pronto (herança no rebasing, v16). */
  setOnReady(onReady: () => void): void {
    this.onReady = onReady;
  }

  /** Aspecto da tela, p/ composição em retrato (celular em pé). */
  setAspect(aspect: number): void {
    this.aspect = aspect;
  }

  /**
   * Mostra ferramenta, concha ou item empilhável segurado
   * (barra de segurar, v7; null = nada na mão). Item usa a
   * pose inicial/final da adaga configurada pelo Thiago.
   */
  show(
    kind: ToolKind | null, shell: boolean, waterVisible: boolean,
    itemId: ItemId | null = null, torchLit = false,
  ): void {
    if (kind !== this.kind || shell !== this.showShell
      || itemId !== this.itemId) {
      // Trocar de ferramenta/concha no meio do golpe cancela a
      // interpolação: a nova empunhadura nasce na inicial dela.
      this.swingState.cancel();
      this.swingKind = null;
      this.swingEmpty = false;
    }
    this.kind = kind;
    this.itemId = itemId;
    this.showShell = shell;
    this.waterVisible = waterVisible;
    // Acender/apagar troca só a pose da tocha, sem cancelar golpe.
    this.torchLit = torchLit && kind === 'tocha';
    this.applyShow();
  }

  private applyShow(): void {
    if (!this.ready) return;
    // Visibilidade ANTES do retorno de mão vazia (v6): sem
    // isso, a concha da empunhadura anterior continuava
    // visível flutuando ao lado do punho no gesto vazio.
    this.toolHolder.visible = !this.showShell && !this.itemId;
    this.itemHolder.visible = !this.showShell && !!this.itemId;
    this.shellHolder.visible = this.showShell;
    for (const [kind, model] of this.tools) {
      model.visible = !this.showShell && !this.itemId && kind === this.kind;
    }
    for (const [id, model] of this.items) {
      model.visible = !this.showShell && id === this.itemId;
    }
    this.shell.visible = this.showShell;
    this.shellWater.visible = this.showShell && this.waterVisible;
    const encaixe = this.currentPose();
    this.group.visible = encaixe !== null;
    if (!encaixe) return;
    // Composição na tela: ferramenta na composição do jogo; concha
    // na composição que o Thiago ajustou no editor (concha.tela).
    if (this.wrap) {
      if (this.showShell) {
        this.wrap.position.set(CONCHA_TELA.posicao.x, CONCHA_TELA.posicao.y, CONCHA_TELA.posicao.z);
        this.wrap.rotation.set(
          CONCHA_TELA.rotacaoGraus.x * DEG,
          CONCHA_TELA.rotacaoGraus.y * DEG,
          CONCHA_TELA.rotacaoGraus.z * DEG,
        );
        this.wrap.scale.setScalar(CONCHA_TELA.escala);
      } else {
        this.wrap.position.set(MODEL_OFFSET.x, MODEL_OFFSET.y, MODEL_OFFSET.z);
        this.wrap.rotation.set(MODEL_ROTATION.x, MODEL_ROTATION.y, MODEL_ROTATION.z);
        this.wrap.scale.setScalar(MODEL_SCALE);
      }
    }
    const holder = this.showShell ? this.shellHolder
      : this.itemId ? this.itemHolder : this.toolHolder;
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

  /**
   * Golpe da ferramenta equipada: anima gradualmente da posição
   * inicial à final configurada pelo Thiago e volta à inicial,
   * no tempo do golpe atual (quem chama passa a duração, que já
   * leva o peso da ferramenta). Sem clipe genérico por baixo.
   */
  swing(durationSeconds = 0.3): void {
    if (!this.ready || this.showShell) return;
    this.swingKind = this.kind;
    this.swingEmpty = !this.kind && !this.itemId;
    this.swingState.start(
      this.clockMs, Math.max(1, durationSeconds * 1000),
    );
    // Mão vazia: o gesto aparece já no quadro do clique,
    // sem ferramenta nem concha herdadas visíveis.
    if (this.swingEmpty) {
      this.applyShow();
      this.group.visible = true;
    }
  }

  /**
   * Segurar assando (espeto): fixa a interpolação inicial→final
   * da lança na fração dada — 0 repouso, 1 esticado sobre o
   * fogo. null devolve o golpe normal. Quem chama anima a
   * fração conforme o clique pressionado/solto.
   */
  setHoldAmount(amount: number | null): void {
    this.swingState.setHold(amount);
    if (amount !== null) {
      this.swingKind = null;
      this.swingEmpty = false;
    }
  }

  /** Carne no espeto: visível, cor do assado e giro da virada. */
  setSkewerMeat(visible: boolean, colorHex: number, flipAngle: number): void {
    this.skewerMeat.visible = visible;
    (this.skewerMeat.material as THREE.MeshStandardMaterial).color.setHex(colorHex);
    this.skewerMeat.rotation.y = flipAngle;
  }

  /** Bancada de closes: fixa o golpe numa fração inicial→final. */
  previewSwing(amount: number | null): void {
    this.swingState.setPreview(amount);
    if (amount !== null) {
      this.swingKind = null;
      // Prévia de mão vazia também aparece (close do gesto).
      this.swingEmpty = !this.kind && !this.itemId && !this.showShell;
      if (this.swingEmpty) this.group.visible = true;
    } else {
      this.swingEmpty = false;
    }
  }

  /** Fração do golpe agora, para bancada conferir o clique. */
  get swingFraction(): number {
    return this.swingAmount();
  }

  /** Fração inicial→final agora (0 = inicial, 1 = final). */
  private swingAmount(): number {
    const amount = this.swingState.amount(this.clockMs);
    if (!this.swingState.active && !this.swingState.held) {
      // Golpe terminou: a próxima pose é o repouso (ou nada,
      // na mão vazia — o braço sai de quadro).
      this.swingKind = null;
      this.swingEmpty = false;
    }
    return amount;
  }

  /** Pose atual: concha fixa, ou inicial↔final interpolada. */
  private currentPose(): Encaixe | null {
    if (this.showShell) return ENCAIXE_CONCHA;
    if (!this.kind && !this.itemId && !this.swingEmpty) return null;
    const poses = this.kind === 'tocha' && this.torchLit
      ? POSES_TOCHA_ACESA
      : POSES_GOLPE[this.kind ?? 'adaga'];
    const amount = this.swingAmount();
    if (amount <= 0) return poses.inicial;
    if (amount >= 1) return poses.final;
    return interpolatePose(poses.inicial, poses.final, amount);
  }

  /**
   * Aplica a pose de forma ABSOLUTA sobre a base congelada
   * (idle p/ ferramenta, relax p/ concha): ferramenta no osso da
   * mão, rotação da mão, dedos e braço cotovelo/ombro — mesma
   * ordem de composição do editor de encaixe.
   */
  private applyPose(encaixe: Encaixe): void {
    const holder = this.showShell ? this.shellHolder
      : this.itemId ? this.itemHolder : this.toolHolder;
    holder.position.set(encaixe.posicao.x, encaixe.posicao.y, encaixe.posicao.z);
    holder.rotation.set(
      encaixe.rotacaoGraus.x * DEG,
      encaixe.rotacaoGraus.y * DEG,
      encaixe.rotacaoGraus.z * DEG,
    );
    holder.scale.setScalar(
      this.showShell ? encaixe.escala : encaixe.escala * FATOR_MODELO,
    );
    if (!this.handBone || !this.shoulderBone || !this.elbowBone) return;
    const handBase = this.showShell ? this.relaxHandBase : this.idleHandBase;
    const fingerBase = this.showShell ? this.relaxFingerBase : this.idleFingerBase;
    const armBase = this.showShell ? this.relaxArmBase : this.idleArmBase;
    if (!handBase || !armBase) return;
    const mao = encaixe.maoRotacaoGraus;
    const handOffset = new THREE.Quaternion().setFromEuler(
      new THREE.Euler(mao.x * DEG, mao.y * DEG, mao.z * DEG),
    );
    this.handBone.quaternion.copy(handBase).multiply(handOffset);
    const dedos = encaixe.dedosGraus;
    for (const [finger, bones] of this.fingerBones) {
      const angle = (dedos.geral + (dedos[finger] ?? 0)) * DEG;
      bones.forEach((bone, i) => {
        const base = fingerBase.get(bone);
        if (!base) return;
        const offset = new THREE.Quaternion().setFromAxisAngle(
          new THREE.Vector3(1, 0, 0), angle * (PHALANX_FACTOR[i] ?? 0.6),
        );
        bone.quaternion.copy(base).multiply(offset);
      });
    }
    // Braço: ombro levanta (X), abre (Z) e gira (Y) nessa ordem,
    // cotovelo dobra (X) — idêntico ao aplicarBraco do editor.
    const braco = encaixe.bracoGraus;
    const q = (x: number, y: number, z: number): THREE.Quaternion =>
      new THREE.Quaternion().setFromEuler(
        new THREE.Euler(x * DEG, y * DEG, z * DEG),
      );
    this.shoulderBone.quaternion.copy(armBase.ombro)
      .multiply(q(braco.ombroLevantar, 0, 0))
      .multiply(q(0, 0, braco.ombroAbrir))
      .multiply(q(0, braco.ombroGirar, 0));
    this.elbowBone.quaternion.copy(armBase.cotovelo)
      .multiply(q(braco.cotovelo, 0, 0));
  }

  update(dt: number): void {
    this.clockMs += Math.max(0, dt) * 1000;
    if (!this.ready || !this.mixer) return;
    // Troca de base só na virada concha↔ferramenta: aplica o
    // clipe congelado uma vez. O mixer NÃO roda por quadro —
    // repouso e golpe são poses absolutas sobre a base, então
    // nada gira sozinho e o caminho é só inicial→final→inicial.
    // O balanço de andar continua por fora, no grupo da mão.
    if (this.relax && this.idle && this.showShell !== this.shellPoseActive) {
      this.shellPoseActive = this.showShell;
      if (this.showShell) {
        this.swingState.cancel();
        this.swingKind = null;
        this.swingEmpty = false;
        this.idle.enabled = false;
        this.relax.reset();
        this.relax.enabled = true;
        this.relax.setEffectiveWeight(1);
        this.relax.paused = false;
        this.relax.play();
        this.mixer.update(this.relaxMidTime);
        this.relax.paused = true;
      } else {
        this.relax.enabled = false;
        this.idle.reset();
        this.idle.enabled = true;
        this.idle.setEffectiveWeight(1);
        this.idle.paused = false;
        this.idle.play();
        this.mixer.update(this.idleMidTime);
        this.idle.paused = true;
      }
    }
    // Composição do golpe: a vista "jogo" do editor é orbital
    // (câmera em +z do modelo) e a do jogo vê o modelo do lado
    // oposto (wrap Y 180°) — a mesma pose, com os mesmos valores
    // dele, projetava a extensão do cotovelo em direção à câmera
    // aqui: braço jogado para frente, encurtado, e o corte do
    // ombro entrando pelo canto inferior (observação do Thiago
    // na v21). Girar o CONJUNTO em Y e recuá-lo para trás da
    // câmera conforme o golpe avança devolve a leitura diagonal
    // da prévia do editor — braço esticando atravessando a tela,
    // ombro fora do quadro — sem tocar em nenhum valor
    // configurado por ele: inicial intacta, final idêntica em
    // pose. Em retrato o giro/recuo é maior (tela estreita) e o
    // conjunto já nasce um pouco mais baixo, como antes.
    // Concha não mexe: composição dela já ajustada à parte.
    if (this.showShell) {
      this.group.position.set(0, 0, 0);
    } else {
      const amount = this.swingAmount();
      const retrato = Math.min(1, Math.max(0, (1.2 - this.aspect) / 0.4));
      this.group.position.set(0, this.aspect < 0.8 ? -0.056 : 0, 0);
      if (this.wrap) {
        this.wrap.rotation.set(
          MODEL_ROTATION.x,
          MODEL_ROTATION.y + (25 + 15 * retrato) * DEG * amount,
          MODEL_ROTATION.z,
        );
        this.wrap.position.set(
          MODEL_OFFSET.x + 0.08 * retrato * amount,
          MODEL_OFFSET.y,
          MODEL_OFFSET.z + (0.03 + 0.07 * retrato) * amount,
        );
      }
    }
    const encaixe = this.currentPose();
    // Mão vazia só aparece durante o gesto do clique (v6).
    this.group.visible = encaixe !== null;
    if (encaixe) this.applyPose(encaixe);
  }
}

/** Interpolação linear de todos os campos da pose, como a
 * prévia do editor: ferramenta, mão, dedos e braço juntos. */
function interpolatePose(a: Encaixe, b: Encaixe, t: number): Encaixe {
  const lerp = (from: number, to: number): number => from + (to - from) * t;
  const vec = (
    from: { x: number; y: number; z: number },
    to: { x: number; y: number; z: number },
  ) => ({ x: lerp(from.x, to.x), y: lerp(from.y, to.y), z: lerp(from.z, to.z) });
  const dedosGraus: Record<string, number> = {};
  for (const finger of Object.keys(b.dedosGraus)) {
    dedosGraus[finger] = lerp(a.dedosGraus[finger] ?? 0, b.dedosGraus[finger]);
  }
  return {
    posicao: vec(a.posicao, b.posicao),
    rotacaoGraus: vec(a.rotacaoGraus, b.rotacaoGraus),
    escala: lerp(a.escala, b.escala),
    maoRotacaoGraus: vec(a.maoRotacaoGraus, b.maoRotacaoGraus),
    dedosGraus,
    bracoGraus: {
      cotovelo: lerp(a.bracoGraus.cotovelo, b.bracoGraus.cotovelo),
      ombroLevantar: lerp(a.bracoGraus.ombroLevantar, b.bracoGraus.ombroLevantar),
      ombroAbrir: lerp(a.bracoGraus.ombroAbrir, b.bracoGraus.ombroAbrir),
      ombroGirar: lerp(a.bracoGraus.ombroGirar, b.bracoGraus.ombroGirar),
    },
  };
}

// Orientação do modelo importado dentro do grupo da mão (câmera do
// jogo): antebraço vindo do canto inferior direito, punho na origem.
const MODEL_ROTATION = { x: 0, y: Math.PI, z: 25 * DEG };
const MODEL_OFFSET = { x: 0.02, y: -0.04, z: 0 };
const MODEL_SCALE = 1.05;

/**
 * Apaga a profundidade do mundo uma vez por quadro, no primeiro
 * desenho do viewmodel (braço/ferramenta/concha). Depois disso a
 * profundidade é só do conjunto mão+ferramenta: punho cobre cabo,
 * dedo de trás não aparece por dentro, e água/nuvem/parede do
 * mundo não cobrem a mão.
 */
let lastClearedFrame = -1;
function clearViewmodelDepth(renderer: THREE.WebGLRenderer): void {
  const frame = renderer.info.render.frame;
  if (frame === lastClearedFrame) return;
  lastClearedFrame = frame;
  renderer.clearDepth();
}
