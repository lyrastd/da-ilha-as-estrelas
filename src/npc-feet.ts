import * as THREE from 'three';

/**
 * Pés dos moradores (Camada 7 · v15, apontado pelo Thiago): o
 * modelo importado (Quaternius CC0) termina a perna afilada, sem
 * pé — parecia afundado no chão. Pé procedural descalço (sola,
 * peito, calcanhar/tornozelo e dedos, uma malha mesclada com
 * cor por vértice por pé) preso ao osso FootL/FootR do próprio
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
  const s = def.height / 1.7;
  const skin = def.palette[3];
  const sole = new THREE.Color(skin).multiplyScalar(0.82).getHex();
  const nail = new THREE.Color(skin).lerp(new THREE.Color(0xf2e4d8), 0.55)
    .getHex();
  const geos: THREE.BufferGeometry[] = [];
  const add = (
    geo: THREE.BufferGeometry, color: number,
    x: number, y: number, z: number,
    rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1,
  ) => {
    const m = new THREE.Matrix4().compose(
      new THREE.Vector3(x * s, y * s, z * s),
      new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)),
      new THREE.Vector3(sx * s, sy * s, sz * s),
    );
    geo.applyMatrix4(m);
    const c = new THREE.Color(color);
    const count = geo.attributes.position.count;
    const colors = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      colors[i * 3] = c.r; colors[i * 3 + 1] = c.g; colors[i * 3 + 2] = c.b;
    }
    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    geos.push(geo);
  };
  const sph = (r: number) => new THREE.SphereGeometry(r, 10, 7);

  // Sola/planta: elipsoide achatado, calcanhar atrás do
  // tornozelo e ponta à frente; fundo encostando em y=0.
  add(sph(1), sole, 0, 0.027, 0.035, 0, 0, 0, 0.053, 0.027, 0.126);
  // Peito do pé subindo do meio para o tornozelo.
  add(sph(1), skin, 0, 0.046, 0.008, -0.18, 0, 0, 0.048, 0.041, 0.104);
  // Calcanhar e volta do tornozelo, cobrindo a ponta afilada
  // onde a perna do modelo termina.
  add(sph(1), skin, 0, 0.052, -0.042, 0.12, 0, 0, 0.046, 0.054, 0.058);
  add(sph(1), skin, 0, 0.096, -0.018, 0.25, 0, 0, 0.041, 0.052, 0.047);
  // Dedos: dedão do lado de dentro, diminuindo para fora.
  const toes: Array<[number, number, number]> = [
    // [distância do centro p/ fora, raio, z da ponta]
    [-0.033, 0.0215, 0.166],
    [-0.011, 0.0165, 0.172],
    [0.009, 0.015, 0.168],
    [0.027, 0.0135, 0.16],
    [0.043, 0.012, 0.15],
  ];
  for (const [out, r, z] of toes) {
    const x = side * out;
    add(sph(r), skin, x, 0.021, z - r * 0.55, 0, 0, 0, 0.92, 0.78, 1.25);
    // Unha clara sobre a ponta do dedo.
    add(sph(r * 0.52), nail, x, 0.021 + r * 0.62, z - r * 0.28,
      -0.5, 0, 0, 0.95, 0.4, 1.1);
  }
  // Mescla manual (posição/normal/cor/índice) numa malha só.
  const positions: number[] = [];
  const normals: number[] = [];
  const colors: number[] = [];
  const indices: number[] = [];
  for (const geo of geos) {
    const pos = geo.attributes.position;
    const nor = geo.attributes.normal;
    const col = geo.attributes.color;
    const base = positions.length / 3;
    for (let i = 0; i < pos.count; i++) {
      positions.push(pos.getX(i), pos.getY(i), pos.getZ(i));
      normals.push(nor.getX(i), nor.getY(i), nor.getZ(i));
      colors.push(col.getX(i), col.getY(i), col.getZ(i));
    }
    const idx = geo.index;
    if (idx) {
      for (let i = 0; i < idx.count; i++) indices.push(base + idx.getX(i));
    } else {
      for (let i = 0; i < pos.count; i++) indices.push(base + i);
    }
  }
  const merged = new THREE.BufferGeometry();
  merged.setAttribute('position',
    new THREE.Float32BufferAttribute(positions, 3));
  merged.setAttribute('normal',
    new THREE.Float32BufferAttribute(normals, 3));
  merged.setAttribute('color',
    new THREE.Float32BufferAttribute(colors, 3));
  merged.setIndex(indices);
  return merged;
}

/**
 * Cria os dois pés no referencial do morador (sola em y=0,
 * dedos para +z) e entrega cada um ao osso FootL/FootR do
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
