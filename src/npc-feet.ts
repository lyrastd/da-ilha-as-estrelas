import * as THREE from 'three';

/**
 * Pés dos moradores (Camada 7 · v15, apontado pelo Thiago): o
 * modelo importado (Quaternius CC0) termina a perna afilada, sem
 * pé — parecia afundado no chão. Pé procedural descalço em
 * UMA forma simples só (v16, pedido do Thiago: sem dedos dos
 * pés e sem as outras formas acima), preso ao osso FootL/FootR do próprio
 * modelo: esses ossos acompanham o tornozelo e inclinam no
 * passo (calcanhar, apoio, ponta) nas animações Walk/Walk_Carry
 * e ficam assentados no Idle/PickUp/Victory. A sola nasce em
 * y=0 do referencial do morador, então assenta na superfície
 * pisável que o apoio já lê (calçada, ponte, piso…) sem mudar
 * altura nenhuma — o editor de altura continua valendo para o
 * Thiago regular o conjunto.
 *
 * Compartilhado entre o jogo (src/npcs.ts) e o editor de
 * altura (editor-moradores/main.ts): o que ele regula no
 * editor é o mesmo pé que anda na vila.
 */

export interface NpcFootDef {
  id: string;
  /** Altura do morador em metros (escala do pé). */
  height: number;
  /** Paleta [camisa, calça, cabelo, pele]. */
  palette: readonly [number, number, number, number];
}

/** Tornozelo no referencial do morador, em fração da altura. */
const ANKLE_X = 0.0804;
const ANKLE_Z = -0.0137;

function buildFootGeometry(
  def: NpcFootDef, side: 1 | -1,
): THREE.BufferGeometry {
  void side; // forma simples é igual dos dois lados
  const s = def.height / 1.7;
  const skin = new THREE.Color(def.palette[3]);
  // Uma forma só: elipsoide achatado e comprido, sola em y=0,
  // ponta à frente (+z), cobrindo a terminação afilada da
  // perna sem dedo, unha, peito nem volta de tornozelo.
  const geo = new THREE.SphereGeometry(1, 12, 8);
  geo.applyMatrix4(new THREE.Matrix4().compose(
    new THREE.Vector3(0, 0.037 * s, 0.042 * s),
    new THREE.Quaternion(),
    new THREE.Vector3(0.052 * s, 0.037 * s, 0.138 * s),
  ));
  const count = geo.attributes.position.count;
  const colors = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) {
    colors[i * 3] = skin.r;
    colors[i * 3 + 1] = skin.g;
    colors[i * 3 + 2] = skin.b;
  }
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  return geo;
}

/**
 * Cria os dois pés no referencial do morador (sola em y=0,
 * ponta para +z) e entrega cada um ao osso FootL/FootR do
 * modelo clonado, que passa a mandar na pose. Devolve as
 * malhas para sombra/descarte de quem chamou.
 */
export function attachNpcFeet(
  root: THREE.Group,
  model: THREE.Object3D,
  def: NpcFootDef,
): THREE.Mesh[] {
  const material = new THREE.MeshStandardMaterial({
    vertexColors: true, roughness: 0.92, metalness: 0,
  });
  const feet: THREE.Mesh[] = [];
  const bones = new Map<string, THREE.Object3D>();
  model.traverse((object) => {
    if (object.name === 'FootL' || object.name === 'FootR') {
      bones.set(object.name, object);
    }
  });
  for (const side of [1, -1] as const) {
    const foot = new THREE.Mesh(buildFootGeometry(def, side), material);
    foot.name = `pe-${def.id}-${side > 0 ? 'esquerdo' : 'direito'}`;
    foot.position.set(
      side * ANKLE_X * def.height, 0.001, ANKLE_Z * def.height,
    );
    foot.castShadow = true;
    foot.receiveShadow = true;
    // Preso ao osso: a esfera de culling da geometria não
    // acompanha a pose; quem esconde é a raiz do morador (LOD).
    foot.frustumCulled = false;
    root.add(foot);
    feet.push(foot);
  }
  root.updateMatrixWorld(true);
  const left = bones.get('FootL');
  const right = bones.get('FootR');
  for (const [bone, foot] of [[left, feet[0]], [right, feet[1]]] as const) {
    if (!bone) continue;
    // Pose de repouso do osso, para assentar ao parar: os
    // clipes parados (Idle/PickUp/Victory) não animam o osso
    // do pé e ele congelaria na pose do último passo.
    bone.userData.peRepouso = {
      position: bone.position.clone(),
      quaternion: bone.quaternion.clone(),
    };
    bone.attach(foot);
  }
  return feet;
}

/**
 * Assenta os pés na pose de repouso (parado/gesticulando/
 * acenando): interpola o osso do pé de volta ao bind, sem
 * salto ao sair do andar. Andando não chama — quem manda é
 * a animação Walk/Walk_Carry.
 */
export function settleNpcFeetPose(feet: THREE.Mesh[], dt: number): void {
  if (dt <= 0) return;
  const k = 1 - Math.exp(-dt * 14);
  for (const foot of feet) {
    const bone = foot.parent;
    const bind = bone?.userData.peRepouso as {
      position: THREE.Vector3; quaternion: THREE.Quaternion;
    } | undefined;
    if (!bone || !bind) continue;
    bone.position.lerp(bind.position, k);
    bone.quaternion.slerp(bind.quaternion, k);
  }
}
