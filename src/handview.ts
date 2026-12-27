import * as THREE from 'three';
import type { ItemId, ToolKind } from './items';

/**
 * Viewmodel da mão + ferramenta/concha (primeira pessoa).
 * Módulo separado de resources.ts para poder renderizar closes
 * isolados e criticar o visual sem subir o jogo inteiro
 * (preview em preview-mao/). Materiais sem teste de profundidade
 * e renderOrder alto: água/nuvem nunca cobrem a mão.
 */
export interface HandViewModels {
  models: Map<ToolKind, THREE.Group>;
  /** Item empilhável segurado na mão (barra de segurar, v7). */
  items: Map<ItemId, THREE.Group>;
  shell: THREE.Group;
  shellWater: THREE.Mesh;
  /** Carne espetada (visível só com carne no espeto; cor = assado). */
  skewerMeat: THREE.Mesh;
}

/** Medidas da adaga ajustadas pelo Thiago no editor de encaixe. */
export const DAGGER_DIMS = { caboComprimento: 0.3, caboRaio: 0.023, laminaComprimento: 0.32 };

interface ViewParts extends HandViewModels {
  skewerMeatMat: THREE.MeshStandardMaterial;
  grips: Map<ToolKind, number>;
  buildHand: (gripRadius: number) => THREE.Group;
  buildCupHand: () => THREE.Group;
}

function buildParts(): ViewParts {
  const steps = buildPartsSteps();
  let step = steps.next();
  while (!step.done) step = steps.next();
  return step.value;
}

/** Modelos da mão em fatias (v16): pré-montagem sem travar. */
function* buildPartsSteps(): Generator<void, ViewParts> {
  const models = new Map<ToolKind, THREE.Group>();
  const grips = new Map<ToolKind, number>();
  const wood = new THREE.MeshStandardMaterial({ color: 0x9a6f3e, flatShading: true, roughness: 1, emissive: 0x1c1005 });
  const stone = new THREE.MeshStandardMaterial({ color: 0x9a9284, flatShading: true, roughness: 1, emissive: 0x141210 });
  const shell = new THREE.MeshStandardMaterial({ color: 0xf6e3d3, flatShading: true, roughness: 0.65, emissive: 0x2a1a14 });
  const rope = new THREE.MeshStandardMaterial({ color: 0xc2a878, flatShading: true, roughness: 1, emissive: 0x1a1206 });
  const metal = new THREE.MeshStandardMaterial({ color: 0xaab4bc, flatShading: true, roughness: 0.45, metalness: 0.6, emissive: 0x10151a });
  // Pele com sombreamento SUAVE e um tom só: flat shading +
  // tons alternados por dedo caía no vale da estranheza
  // (observação do Thiago). Forma limpa e legível > detalhe.
  const skin = new THREE.MeshStandardMaterial({ color: 0xb57a54, flatShading: false, roughness: 0.82, emissive: 0x2a1408 });
  // Variação sutil de tom: palma/eminência um pouco mais clara,
  // dorso dos dedos um pouco mais fundo — pele, não plástico.
  const skinPalm = new THREE.MeshStandardMaterial({ color: 0xbf8862, flatShading: false, roughness: 0.88, emissive: 0x2a1408 });
  const skinDark = new THREE.MeshStandardMaterial({ color: 0xa96f4b, flatShading: false, roughness: 0.85, emissive: 0x241106 });
  const nail = new THREE.MeshStandardMaterial({ color: 0xe8c8b0, flatShading: false, roughness: 0.45, emissive: 0x201209 });
  const shellOuterBlade = new THREE.MeshStandardMaterial({ color: 0xdfb08e, flatShading: true, roughness: 0.6, emissive: 0x241208 });
  const sleeve = new THREE.MeshStandardMaterial({ color: 0x2e6f6a, flatShading: true, roughness: 1, emissive: 0x061414 });
  // Galho fresco: casca esverdeada; ponta descascada pálida.
  const greenWood = new THREE.MeshStandardMaterial({ color: 0x5d7a38, flatShading: true, roughness: 1, emissive: 0x141c08 });
  const peeledWood = new THREE.MeshStandardMaterial({ color: 0xd8e6b8, flatShading: true, roughness: 0.9, emissive: 0x1c2010 });
  const leaf = new THREE.MeshStandardMaterial({ color: 0x6fae4e, flatShading: true, roughness: 1, emissive: 0x16240c });
  // Carne espetada: cor muda com o assado (crua → assada → queimada).
  const meatMat = new THREE.MeshStandardMaterial({ color: 0xc9574a, flatShading: true, roughness: 0.85, emissive: 0x2a0f0a });
  const allMats = [wood, stone, shell, rope, metal, skin, skinPalm, skinDark, nail, sleeve, shellOuterBlade, greenWood, peeledWood, leaf, meatMat];
  for (const mat of allMats) {
    // Viewmodel sempre por cima do mundo: sem teste de profundidade
    // e na fila dos transparentes com renderOrder altíssimo — a
    // água e as nuvens (transparentes, desenhadas depois dos
    // opacos) não cobrem mais a mão/ferramenta, nem de longe.
    // Névoa desligada: distância não lava o viewmodel.
    mat.depthTest = false;
    mat.depthWrite = false;
    mat.transparent = true;
    mat.fog = false;
  }

  const add = (g: THREE.Group, geo: THREE.BufferGeometry, mat: THREE.Material,
    x: number, y: number, z: number, rx = 0, ry = 0, rz = 0,
    sx = 1, sy = 1, sz = 1, order = 995): THREE.Mesh => {
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(x, y, z);
    mesh.rotation.set(rx, ry, rz);
    mesh.scale.set(sx, sy, sz);
    mesh.frustumCulled = false;
    mesh.renderOrder = order;
    g.add(mesh);
    return mesh;
  };

  /** Segmento cilíndrico entre dois pontos (antebraço alinhado). */
  const limb = (
    g: THREE.Group,
    from: THREE.Vector3,
    to: THREE.Vector3,
    radiusFrom: number,
    radiusTo: number,
    mat: THREE.Material,
    order: number,
  ): THREE.Mesh => {
    const dir = to.clone().sub(from);
    const length = dir.length();
    const mesh = add(
      g,
      new THREE.CylinderGeometry(radiusTo, radiusFrom, length, 12),
      mat,
      (from.x + to.x) / 2,
      (from.y + to.y) / 2,
      (from.z + to.z) / 2,
      0, 0, 0, 1, 1, 1, order,
    );
    mesh.quaternion.setFromUnitVectors(
      new THREE.Vector3(0, 1, 0),
      dir.normalize(),
    );
    return mesh;
  };

  /** Cápsula entre dois pontos: dedo/polegar sem articulação marcada. */
  const capsule = (
    g: THREE.Group,
    from: THREE.Vector3,
    to: THREE.Vector3,
    radius: number,
    mat: THREE.Material,
    order: number,
  ): THREE.Mesh => {
    const dir = to.clone().sub(from);
    const length = Math.max(0.001, dir.length());
    const mesh = add(
      g,
      new THREE.CapsuleGeometry(radius, length, 3, 10),
      mat,
      (from.x + to.x) / 2,
      (from.y + to.y) / 2,
      (from.z + to.z) / 2,
      0, 0, 0, 1, 1, 1, order,
    );
    mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
    return mesh;
  };

  /**
   * Mão segurando um cabo vertical (eixo Y) com empunhadura na
   * origem: antebraço vindo do canto inferior direito, palma atrás
   * do cabo, quatro dedos enrolados ao redor dele e polegar na
   * frente. `gripRadius` acompanha a grossura do cabo.
   */
  const buildHand = (gripRadius: number): THREE.Group => {
    const hand = new THREE.Group();
    // Punho de primeira pessoa lido no close: quatro dedos como
    // segmentos empilhados cruzando a FRENTE do cabo, nós à
    // esquerda, palma atrás à direita, polegar curto e fino
    // fechando sobre o indicador. Sem unhas: nos closes elas
    // liam como ovais brancos flutuando (vale da estranheza).
    const wrist = new THREE.Vector3(gripRadius + 0.032, -0.07, 0.005);
    const elbow = new THREE.Vector3(0.34, -0.52, 0.19);
    limb(hand, elbow, wrist, 0.054, 0.037, skin, 990);
    limb(hand, elbow.clone(), elbow.clone().lerp(wrist, 0.32), 0.068, 0.06, sleeve, 990);
    // Dorso/palma atrás do cabo, achatado: não vira bola ao lado.
    add(hand, new THREE.SphereGeometry(0.068, 20, 16), skin,
      gripRadius + 0.034, -0.014, -0.016, 0.1, 0.3, -0.15, 0.58, 1.08, 0.68, 994);
    // Eminência do polegar, fundida na palma.
    add(hand, new THREE.SphereGeometry(0.046, 18, 14), skinPalm,
      gripRadius + 0.032, 0.032, 0.02, 0.3, 0.15, -0.5, 0.72, 1.25, 0.66, 995);
    // Dedos enrolando o cabo, bem juntos, pontas fechando atrás.
    const fingerY = [0.048, 0.016, -0.016, -0.047];
    const fingerSweep = [3.9, 4.15, 4.0, 3.45];
    const fingerR = [0.0175, 0.0185, 0.0175, 0.015];
    fingerY.forEach((fy, i) => {
      const r = gripRadius + 0.011;
      const start = 0.55;
      const end = start + fingerSweep[i];
      const segments = 5;
      let prev = new THREE.Vector3(Math.cos(start) * r, fy, Math.sin(start) * r);
      for (let seg = 1; seg <= segments; seg++) {
        const a = start + ((end - start) * seg) / segments;
        const point = new THREE.Vector3(Math.cos(a) * r, fy, Math.sin(a) * r);
        const taper = 1 - (seg / segments) * 0.3;
        capsule(hand, prev, point, fingerR[i] * taper, skin, 997);
        prev = point;
      }
    });
    // Polegar curto: sai da eminência, cruza só sobre o indicador
    // e fecha na lateral do cabo. Fino — não é uma salsicha.
    const thumbBase = new THREE.Vector3(gripRadius + 0.034, 0.045, 0.028);
    const thumbMid = new THREE.Vector3(0.012, 0.062, gripRadius + 0.03);
    const thumbTip = new THREE.Vector3(-gripRadius - 0.014, 0.045, gripRadius + 0.012);
    capsule(hand, thumbBase, thumbMid, 0.0165, skinPalm, 998);
    capsule(hand, thumbMid, thumbTip, 0.014, skin, 998);
    return hand;
  };


  /**
   * Lâmina de pedra lascada: perfil de folha com bordas serrilhadas
   * extrudado e chanfrado — lê como pedra trabalhada, não cone liso
   * de metal. Base na origem, ponta em +Y.
   */
  const stoneBlade = (length: number, width: number, thickness: number): THREE.BufferGeometry => {
    const s = new THREE.Shape();
    const w = width / 2;
    s.moveTo(-w * 0.82, 0);
    const steps = 7;
    const profile = (f: number): number =>
      f < 0.38 ? 0.82 + (f / 0.38) * 0.18 : 1 - ((f - 0.38) / 0.62) * 0.94;
    for (let i = 1; i <= steps; i++) {
      const f = i / steps;
      const jag = i % 2 ? 0.92 : 1.0;
      s.lineTo(-w * profile(f) * jag, length * f);
    }
    for (let i = steps - 1; i >= 1; i--) {
      const f = i / steps;
      const jag = i % 2 ? 1.0 : 0.92;
      s.lineTo(w * profile(f) * jag, length * f);
    }
    s.lineTo(w * 0.82, 0);
    s.closePath();
    const geo = new THREE.ExtrudeGeometry(s, {
      depth: thickness, bevelEnabled: true, bevelThickness: 0.004,
      bevelSize: 0.005, bevelSegments: 1, steps: 1,
    });
    geo.translate(0, 0, -thickness / 2);
    return geo;
  };

  /**
   * Lâmina de concha: leque de vieira com sulcos radiais em relevo
   * e borda ondulada, menor e mais larga que a de pedra. Grupo com
   * a charneira na origem e o leque abrindo para +Y.
   */
  const shellBlade = (length: number, width: number): THREE.Group => {
    const g = new THREE.Group();
    // Perfil de faca curta: base larga de concha, um fio curvo
    // subindo até a ponta — lê como lâmina, não como leque.
    const s = new THREE.Shape();
    const w = width / 2;
    s.moveTo(-w * 0.9, 0);
    s.quadraticCurveTo(-w * 1.05, length * 0.45, -w * 0.35, length * 0.88);
    s.quadraticCurveTo(-w * 0.1, length * 0.99, w * 0.18, length);
    s.quadraticCurveTo(w * 0.75, length * 0.72, w * 0.92, length * 0.34);
    s.quadraticCurveTo(w * 0.95, length * 0.12, w * 0.85, 0);
    s.closePath();
    const geo = new THREE.ExtrudeGeometry(s, {
      depth: 0.011, bevelEnabled: true, bevelThickness: 0.003,
      bevelSize: 0.004, bevelSegments: 1, steps: 1,
    });
    geo.translate(0, 0, -0.0055);
    add(g, geo, shell, 0, 0, 0, 0, 0, 0, 1, 1, 1, 995);
    // Sulcos radiais discretos da charneira (base) ao fio, dos
    // dois lados — é o que denuncia a concha.
    for (let i = 0; i <= 4; i++) {
      const f = i / 4;
      const tip = new THREE.Vector3(
        -w * 0.75 + f * w * 1.5, length * (0.55 + Math.sin(f * Math.PI) * 0.34), 0);
      capsule(g, new THREE.Vector3(0, 0.01, 0.0085), tip.clone().setZ(0.0085), 0.0018, shellOuterBlade, 996);
      capsule(g, new THREE.Vector3(0, 0.01, -0.0085), tip.clone().setZ(-0.0085), 0.0018, shellOuterBlade, 996);
    }
    return g;
  };

  /** Amarra de verdade: voltas finas de fibra ao redor do cabo. */
  const binding = (g: THREE.Group, y: number, radius: number): void => {
    add(g, new THREE.CylinderGeometry(radius + 0.003, radius + 0.003, 0.054, 12), rope,
      0, y + 0.016, 0, 0, 0, 0, 1, 1, 1, 995);
    for (let i = 0; i < 3; i++) {
      add(g, new THREE.TorusGeometry(radius - 0.004, 0.0095, 6, 14), rope,
        0, y + i * 0.016, 0, Math.PI / 2, 0, 0, 1, 1, 1, 996);
    }
  };

  /**
   * Mão DIREITA em concha segurando a concha-recipiente por baixo:
   * palma para cima, dedos apontando para longe da câmera e
   * curvando na borda da frente, polegar do lado ESQUERDO de quem
   * olha (é assim que a mão direita fica com a palma para cima —
   * a versão anterior estava espelhada, observação do Thiago).
   */
  const buildCupHand = (): THREE.Group => {
    const hand = new THREE.Group();
    // Mão POR BAIXO da concha: palma sob a tigela, só as pontas
    // dos dedos aparecem na borda da frente, polegar apoiando a
    // lateral esquerda. Nada cobre a água (defeito visto no close:
    // dedos verticais sobre a tigela escondiam a concha).
    const wrist = new THREE.Vector3(0.035, -0.085, 0.02);
    const elbow = new THREE.Vector3(0.36, -0.52, 0.2);
    limb(hand, elbow, wrist, 0.054, 0.037, skin, 990);
    limb(hand, elbow.clone(), elbow.clone().lerp(wrist, 0.32), 0.068, 0.06, sleeve, 990);
    // Dorso da mão sob a concha, achatado.
    add(hand, new THREE.SphereGeometry(0.078, 20, 16), skin,
      0.0, -0.095, -0.015, 0.35, 0.05, -0.2, 0.95, 0.36, 1.0, 994);
    // Eminência do polegar à esquerda, sob a lateral da concha.
    add(hand, new THREE.SphereGeometry(0.047, 18, 14), skinPalm,
      -0.062, -0.07, 0.02, 0.45, -0.15, 0.6, 0.72, 1.2, 0.66, 995);
    // Dedos sob a borda da frente: base escondida sob a tigela,
    // pontas curvando para cima só na borda.
    const fingerX = [-0.05, -0.017, 0.016, 0.047];
    const fingerLen = [1.0, 1.1, 1.03, 0.82];
    fingerX.forEach((fx, i) => {
      const len = fingerLen[i];
      const base = new THREE.Vector3(fx, -0.085, -0.055);
      const mid = new THREE.Vector3(fx * 1.05, -0.062, -0.055 - 0.045 * len);
      const tip = new THREE.Vector3(fx * 1.03, -0.028 + (len - 0.82) * 0.015, -0.06 - 0.058 * len);
      capsule(hand, base, mid, 0.0165, skin, 993);
      capsule(hand, mid, tip, 0.0145, skin, 993);
    });
    // Polegar na lateral esquerda, apoiando a borda sem cobrir.
    const thumbBase = new THREE.Vector3(-0.075, -0.075, 0.035);
    const thumbMid = new THREE.Vector3(-0.112, -0.04, -0.01);
    const thumbTip = new THREE.Vector3(-0.106, -0.018, -0.05);
    capsule(hand, thumbBase, thumbMid, 0.018, skinPalm, 996);
    capsule(hand, thumbMid, thumbTip, 0.015, skin, 996);
    return hand;
  };

  // Concha-recipiente de verdade: leque/vieira com charneira
  // perto do pulso, sulcos radiais, borda ondulada e interior
  // perolado côncavo segurando a água. Geometria em grade polar:
  // raio e ângulo a partir da charneira, altura de tigela rasa.
  const shellCup = new THREE.Group();
  const shellInner = new THREE.MeshStandardMaterial({
    color: 0xf3d9c8, flatShading: false, roughness: 0.32,
    emissive: 0x2e1c16, side: THREE.DoubleSide,
  });
  const shellOuter = new THREE.MeshStandardMaterial({
    color: 0xe0a37e, flatShading: false, roughness: 0.6,
    emissive: 0x241208, side: THREE.DoubleSide,
  });
  const waterMat = new THREE.MeshStandardMaterial({
    color: 0x4db2e8, flatShading: false, roughness: 0.15,
    emissive: 0x17557f, side: THREE.DoubleSide,
  });
  for (const mat of [shellInner, shellOuter, waterMat]) {
    mat.depthTest = false;
    mat.depthWrite = false;
    mat.transparent = true;
    mat.fog = false;
  }
  const SHELL_R = 0.165;
  const shellPoint = (radiusFrac: number, angle: number): THREE.Vector3 => {
    // Borda ondulada: o raio final varia com o ângulo (vieira).
    const edge = 1 + Math.sin(angle * 9) * 0.035;
    const r = SHELL_R * radiusFrac * edge;
    // Charneira atrás (+Z, perto do pulso), leque abrindo p/ -Z.
    const x = Math.sin(angle) * r;
    const z = 0.082 - Math.cos(angle) * r;
    // Tigela côncava + ondulação dos sulcos radiais.
    const y = -0.048 + radiusFrac * radiusFrac * 0.088
      + Math.sin(angle * 9) * 0.0055 * radiusFrac;
    return new THREE.Vector3(x, y, z);
  };
  const shellGeometry = (): THREE.BufferGeometry => {
    const rings = 9;
    const spokes = 28;
    const positions: number[] = [];
    const indices: number[] = [];
    for (let ring = 0; ring <= rings; ring++) {
      for (let spoke = 0; spoke <= spokes; spoke++) {
        const angle = -1.08 + (spoke / spokes) * 2.16;
        const p = shellPoint(ring / rings, angle);
        positions.push(p.x, p.y, p.z);
      }
    }
    for (let ring = 0; ring < rings; ring++) {
      for (let spoke = 0; spoke < spokes; spoke++) {
        const a = ring * (spokes + 1) + spoke;
        const b = a + spokes + 1;
        indices.push(a, b, a + 1, b, b + 1, a + 1);
      }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geo.setIndex(indices);
    geo.computeVertexNormals();
    return geo;
  };
  // Fora rosada um fio abaixo, dentro perolado por cima.
  const shellOuterMesh = add(shellCup, shellGeometry(), shellOuter, 0, -0.007, 0, 0, 0, 0, 1.01, 1, 1.01, 994);
  shellOuterMesh.frustumCulled = false;
  const shellInnerMesh = add(shellCup, shellGeometry(), shellInner, 0, 0, 0, 0, 0, 0, 1, 1, 1, 995);
  shellInnerMesh.frustumCulled = false;
  // Sulcos radiais em relevo, da charneira até a borda ondulada.
  for (let i = 0; i <= 10; i++) {
    const angle = -1.0 + i * 0.2;
    capsule(shellCup, shellPoint(0.12, angle).add(new THREE.Vector3(0, -0.009, 0)),
      shellPoint(0.99, angle).add(new THREE.Vector3(0, -0.009, 0)),
      0.0027, shellOuter, 993);
  }
  for (let i = 0; i <= 8; i++) {
    const angle = -0.88 + i * 0.22;
    capsule(shellCup, shellPoint(0.18, angle).add(new THREE.Vector3(0, 0.0025, 0)),
      shellPoint(0.97, angle).add(new THREE.Vector3(0, 0.0025, 0)),
      0.0018, shellOuter, 996);
  }
  // Charneira (orelhas da vieira) atrás, perto do pulso: pequenas
  // e rentes à tigela — grandes liam como ovais soltos na mão.
  add(shellCup, new THREE.SphereGeometry(0.02, 14, 10), shellOuter,
    -0.032, -0.04, 0.08, 0, 0.4, 0, 1.05, 0.42, 0.6, 993);
  add(shellCup, new THREE.SphereGeometry(0.02, 14, 10), shellOuter,
    0.032, -0.04, 0.08, 0, -0.4, 0, 1.05, 0.42, 0.6, 993);
  // Água assentada DENTRO da tigela: superfície plana em leque,
  // seguindo o contorno interno da vieira até ~80% do raio, na
  // altura em que a parede da tigela cruza esse raio — sem disco
  // flutuando, sem vazar pelas laterais nem fatiar a concha.
  const waterGeometry = (): THREE.BufferGeometry => {
    const spokes = 28;
    const positions: number[] = [];
    const indices: number[] = [];
    const level = 0.008;
    const frac = 0.8;
    // Centro do leque de água, recuado da charneira.
    positions.push(0, level, 0.082 - SHELL_R * 0.18);
    for (let spoke = 0; spoke <= spokes; spoke++) {
      const angle = -1.0 + (spoke / spokes) * 2.0;
      const edge = 1 + Math.sin(angle * 9) * 0.035;
      const r = SHELL_R * frac * edge;
      positions.push(Math.sin(angle) * r, level, 0.082 - Math.cos(angle) * r);
    }
    for (let spoke = 0; spoke < spokes; spoke++) {
      indices.push(0, spoke + 2, spoke + 1);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geo.setIndex(indices);
    geo.computeVertexNormals();
    return geo;
  };
  const shellWater = add(shellCup, waterGeometry(), waterMat,
    0, 0, 0, 0, 0, 0, 1, 1, 1, 999);
  // Alinhamento da água em relação à vieira, valores EXATOS do
  // Thiago no editor (concha-agua-thiago-2026-12-25.json), mesma
  // semântica do aplicarAgua de lá: posição x/z direta, y =
  // posicao.y + (nivel - 0,008) porque o nível 0,008 já vem
  // embutido na geometria do leque; rotação em graus e escala
  // sobre a malha, que é filha do grupo inclinado da concha —
  // girar a concha leva a água junto. Não "corrigir" os números.
  shellWater.position.set(0.008, 0.005 + (0.003 - 0.008), -0.011);
  shellWater.rotation.set(
    48.5 * Math.PI / 180, 3.5 * Math.PI / 180, 1 * Math.PI / 180,
  );
  shellWater.scale.setScalar(1.07);
  // Inclina a tigela para quem olha: interior perolado e água
  // visíveis, borda da frente mais baixa que a charneira.
  const shellTilt = new THREE.Group();
  for (const child of [...shellCup.children]) shellTilt.add(child);
  shellTilt.rotation.x = -0.58;
  shellTilt.position.set(0, 0.045, -0.01);
  shellTilt.scale.setScalar(1.12);
  shellCup.add(shellTilt);
  shellCup.visible = false;

  // Machado: cabo grosso, cabeça de pedra no topo.
  const axe = new THREE.Group();
  add(axe, new THREE.CylinderGeometry(0.026, 0.032, 0.66, 7), wood, 0, 0.1, 0);
  add(axe, new THREE.DodecahedronGeometry(0.15, 0), stone, -0.07, 0.42, -0.02, 0.4, 0.3, 0.35, 1.25, 0.85, 0.55);
  binding(axe, 0.33, 0.03);
  grips.set('machado', 0.03);
  models.set('machado', axe);
  yield;

  // Adaga: cabo curto visível acima e abaixo do punho, amarra de
  // voltas de fibra e lâmina de pedra lascada encaixada no cabo,
  // proporcional à mão (não uma espada gigante).
  const dagger = new THREE.Group();
  const { caboComprimento, caboRaio, laminaComprimento } = DAGGER_DIMS;
  const daggerTop = -0.02 + caboComprimento / 2;
  add(dagger, new THREE.CylinderGeometry(caboRaio, caboRaio * 1.22, caboComprimento, 9), wood, 0, -0.02, 0);
  add(dagger, new THREE.SphereGeometry(caboRaio * 1.35, 12, 10), wood, 0, -0.02 - caboComprimento / 2, 0, 0, 0, 0, 1, 0.75, 1);
  binding(dagger, daggerTop - 0.045, caboRaio + 0.003);
  add(dagger, stoneBlade(laminaComprimento, 0.072, 0.016), stone, 0, daggerTop - 0.03, 0, 0, -0.12, 0.03);
  grips.set('adaga', 0.026);
  models.set('adaga', dagger);
  yield;

  // Espada: punho curto com guarda e lâmina longa de pedra lascada.
  const sword = new THREE.Group();
  add(sword, new THREE.CylinderGeometry(0.022, 0.027, 0.3, 9), wood, 0, -0.02, 0);
  add(sword, new THREE.SphereGeometry(0.03, 12, 10), wood, 0, -0.17, 0, 0, 0, 0, 1, 0.75, 1);
  binding(sword, 0.085, 0.025);
  add(sword, new THREE.BoxGeometry(0.17, 0.028, 0.042), wood, 0, 0.135, 0, 0, 0, 0.04);
  add(sword, stoneBlade(0.58, 0.085, 0.018), stone, 0, 0.14, 0, 0, -0.1, 0.02);
  grips.set('espada', 0.025);
  models.set('espada', sword);
  yield;

  // Espada longa (v13, projeto desenhado): lâmina bem mais longa,
  // guarda larga e punho de duas mãos.
  const longSword = new THREE.Group();
  add(longSword, new THREE.CylinderGeometry(0.023, 0.028, 0.42, 9), wood, 0, -0.05, 0);
  add(longSword, new THREE.SphereGeometry(0.032, 12, 10), wood, 0, -0.26, 0, 0, 0, 0, 1, 0.75, 1);
  binding(longSword, 0.1, 0.026);
  binding(longSword, -0.12, 0.027);
  add(longSword, new THREE.BoxGeometry(0.24, 0.03, 0.045), wood, 0, 0.165, 0, 0, 0, 0.04);
  add(longSword, stoneBlade(0.86, 0.09, 0.018), stone, 0, 0.17, 0, 0, -0.1, 0.02);
  grips.set('espada_longa', 0.026);
  models.set('espada_longa', longSword);
  yield;

  // Faca curta: lâmina de concha em leque com sulcos, menor e
  // mais frágil que a adaga, amarrada ao cabo curto.
  const knife = new THREE.Group();
  add(knife, new THREE.CylinderGeometry(0.021, 0.026, 0.27, 9), wood, 0, -0.03, 0);
  add(knife, new THREE.SphereGeometry(0.029, 12, 10), wood, 0, -0.165, 0, 0, 0, 0, 1, 0.75, 1);
  const knifeBlade = shellBlade(0.2, 0.105);
  knifeBlade.position.set(0, 0.075, 0);
  knifeBlade.rotation.set(0, -0.15, 0.05);
  knife.add(knifeBlade);
  binding(knife, 0.07, 0.024);
  grips.set('faca', 0.024);
  models.set('faca', knife);
  yield;

  // Lança: haste longa na diagonal, ponta de pedra no alto.
  const spear = new THREE.Group();
  add(spear, new THREE.CylinderGeometry(0.02, 0.026, 1.3, 7), wood, 0, 0.22, 0);
  binding(spear, 0.79, 0.024);
  add(spear, new THREE.ConeGeometry(0.055, 0.34, 6), stone, 0, 1.0, 0, 0, 0, 0, 1, 1, 0.5);
  spear.scale.setScalar(0.68);
  grips.set('lanca', 0.024);
  models.set('lanca', spear);
  yield;

  // Picareta: cabo longo, ponta curva de pedra atravessada no topo.
  const pick = new THREE.Group();
  add(pick, new THREE.CylinderGeometry(0.024, 0.03, 0.78, 7), wood, 0, 0.16, 0);
  binding(pick, 0.45, 0.028);
  add(pick, new THREE.ConeGeometry(0.07, 0.44, 6), stone, -0.16, 0.52, -0.02, 0, 0, 1.85, 1, 1, 0.5);
  add(pick, new THREE.ConeGeometry(0.06, 0.3, 6), stone, 0.12, 0.54, -0.02, 0, 0, -1.7, 1, 1, 0.5);
  grips.set('picareta', 0.028);
  models.set('picareta', pick);
  yield;

  // Martelo: cabo curto, cabeça pesada de pedra dos dois lados.
  const hammer = new THREE.Group();
  add(hammer, new THREE.CylinderGeometry(0.026, 0.032, 0.56, 7), wood, 0, 0.08, 0);
  binding(hammer, 0.29, 0.03);
  add(hammer, new THREE.DodecahedronGeometry(0.14, 0), stone, -0.1, 0.4, -0.02, 0.3, 0.5, 0.2, 1.1, 0.9, 0.8);
  add(hammer, new THREE.DodecahedronGeometry(0.12, 0), stone, 0.1, 0.41, -0.02, 0.7, 0.2, 0.4, 1.05, 0.9, 0.8);
  grips.set('martelo', 0.03);
  models.set('martelo', hammer);
  yield;

  // Espeto de galho: haste fresca esverdeada e fina, ponta
  // descascada/apontada pálida, folhinhas perto da mão denunciando
  // o galho recém-cortado. A carne vai espetada perto da ponta.
  const skewer = new THREE.Group();
  add(skewer, new THREE.CylinderGeometry(0.013, 0.02, 1.18, 7), greenWood, 0, 0.2, 0);
  add(skewer, new THREE.ConeGeometry(0.013, 0.17, 7), peeledWood, 0, 0.87, 0);
  add(skewer, new THREE.CylinderGeometry(0.015, 0.016, 0.12, 7), peeledWood, 0, 0.74, 0);
  // Folhas do galho fresco perto da empunhadura.
  add(skewer, new THREE.ConeGeometry(0.055, 0.17, 5), leaf, -0.07, -0.3, 0.01, 0, 0, 1.15, 1, 1, 0.4);
  add(skewer, new THREE.ConeGeometry(0.045, 0.14, 5), leaf, 0.06, -0.22, -0.01, 0, 0, -1.0, 1, 1, 0.4);
  add(skewer, new THREE.ConeGeometry(0.04, 0.12, 5), leaf, -0.05, -0.12, 0.02, 0.4, 0, 0.9, 1, 1, 0.4);
  // Carne espetada: pedaço irregular atravessado pela haste.
  const skewerMeat = add(skewer, new THREE.DodecahedronGeometry(0.095, 0), meatMat,
    0, 0.6, 0, 0.4, 0.3, 0.2, 1.35, 1.05, 1.0, 996);
  skewerMeat.name = 'carne-espeto';
  skewerMeat.visible = false;
  skewer.scale.setScalar(0.72);
  grips.set('espeto', 0.02);
  models.set('espeto', skewer);
  yield;

  // Tocha (v12): cabo seco com mecha enrolada; chama nomeada
  // 'chama-tocha' acende/apaga pelo estado real do combustível.
  const torch = new THREE.Group();
  add(torch, new THREE.CylinderGeometry(0.024, 0.03, 0.62, 7), wood, 0, 0.12, 0);
  binding(torch, 0.36, 0.034);
  binding(torch, 0.44, 0.036);
  const torchFlameMat = new THREE.MeshBasicMaterial({ color: 0xf2761d, transparent: true, opacity: 0.88 });
  const torchFlame = add(torch, new THREE.ConeGeometry(0.068, 0.3, 8), torchFlameMat, 0, 0.64, 0);
  torchFlame.name = 'chama-tocha';
  torchFlame.visible = false;
  const torchCore = add(torch, new THREE.ConeGeometry(0.045, 0.22, 8),
    new THREE.MeshBasicMaterial({ color: 0xffd97a, transparent: true, opacity: 0.95 }), 0, 0.6, 0);
  torchCore.name = 'chama-tocha';
  torchCore.visible = false;
  grips.set('tocha', 0.028);
  models.set('tocha', torch);
  yield;

  // Lampião rudimentar (v12): base, cuba de concha com chama
  // protegida dentro de armação de galhos e alça.
  const lamp = new THREE.Group();
  add(lamp, new THREE.CylinderGeometry(0.09, 0.11, 0.05, 9), stone, 0, -0.16, 0);
  add(lamp, new THREE.CylinderGeometry(0.085, 0.05, 0.07, 9), shell, 0, -0.1, 0);
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2 + 0.4;
    add(lamp, new THREE.CylinderGeometry(0.011, 0.011, 0.34, 5), wood,
      Math.cos(a) * 0.085, 0.02, Math.sin(a) * 0.085);
  }
  add(lamp, new THREE.TorusGeometry(0.088, 0.012, 5, 14), wood, 0, 0.19, 0, Math.PI / 2, 0, 0);
  add(lamp, new THREE.TorusGeometry(0.07, 0.011, 5, 12, Math.PI), wood, 0, 0.19, 0);
  const lampFlame = add(lamp, new THREE.ConeGeometry(0.045, 0.18, 8),
    new THREE.MeshBasicMaterial({ color: 0xffc46a, transparent: true, opacity: 0.95 }), 0, 0.0, 0);
  lampFlame.name = 'chama-lampiao';
  lampFlame.visible = false;
  grips.set('lampiao', 0.03);
  models.set('lampiao', lamp);
  yield;

  // Vara de pesca (v12): vara longa fina, linha e boia vermelha.
  const rod = new THREE.Group();
  add(rod, new THREE.CylinderGeometry(0.008, 0.02, 1.5, 7), wood, 0, 0.45, 0);
  binding(rod, -0.18, 0.022);
  add(rod, new THREE.CylinderGeometry(0.0022, 0.0022, 0.55, 4),
    new THREE.MeshBasicMaterial({ color: 0xd8e2ea }), 0.01, 0.92, 0);
  add(rod, new THREE.SphereGeometry(0.028, 10, 8),
    new THREE.MeshStandardMaterial({ color: 0xc93b2e, flatShading: true, roughness: 0.6, emissive: 0x2a0a08 }),
    0.01, 0.66, 0);
  rod.scale.setScalar(0.72);
  grips.set('vara_pesca', 0.02);
  models.set('vara_pesca', rod);
  yield;

  // --- Variações (quantidade/material mudam o tamanho na mão) ---
  // Machado grande: cabo grosso e cabeça dupla de pedra.
  const bigAxe = new THREE.Group();
  add(bigAxe, new THREE.CylinderGeometry(0.034, 0.042, 0.82, 7), wood, 0, 0.14, 0);
  add(bigAxe, new THREE.DodecahedronGeometry(0.19, 0), stone, -0.1, 0.52, -0.02, 0.4, 0.3, 0.35, 1.3, 0.9, 0.55);
  add(bigAxe, new THREE.DodecahedronGeometry(0.14, 0), stone, 0.08, 0.55, -0.02, 0.2, 0.6, 0.2, 1.1, 0.85, 0.55);
  binding(bigAxe, 0.4, 0.04);
  grips.set('machado_grande', 0.038);
  models.set('machado_grande', bigAxe);
  yield;

  // Faca de pedra: lâmina lascada menor que a adaga, encaixada
  // direto no cabo, sem amarra.
  const stoneKnife = new THREE.Group();
  add(stoneKnife, new THREE.CylinderGeometry(0.022, 0.027, 0.28, 9), wood, 0, -0.03, 0);
  add(stoneKnife, new THREE.SphereGeometry(0.03, 12, 10), wood, 0, -0.17, 0, 0, 0, 0, 1, 0.75, 1);
  add(stoneKnife, stoneBlade(0.24, 0.064, 0.015), stone, 0, 0.085, 0, 0, -0.12, 0.04);
  grips.set('faca_pedra', 0.025);
  models.set('faca_pedra', stoneKnife);
  yield;

  // Lança longa: haste bem mais comprida que a comum.
  const longSpear = new THREE.Group();
  add(longSpear, new THREE.CylinderGeometry(0.018, 0.025, 1.75, 7), wood, 0, 0.34, 0);
  binding(longSpear, 1.11, 0.022);
  add(longSpear, new THREE.ConeGeometry(0.055, 0.36, 6), stone, 0, 1.36, 0, 0, 0, 0, 1, 1, 0.5);
  longSpear.scale.setScalar(0.62);
  grips.set('lanca_longa', 0.024);
  models.set('lanca_longa', longSpear);
  yield;

  // Picareta reforçada: pontas de metal e amarra dupla.
  const reinfPick = new THREE.Group();
  add(reinfPick, new THREE.CylinderGeometry(0.026, 0.033, 0.84, 7), wood, 0, 0.18, 0);
  binding(reinfPick, 0.47, 0.032);
  add(reinfPick, new THREE.ConeGeometry(0.075, 0.5, 6), metal, -0.18, 0.56, -0.02, 0, 0, 1.85, 1, 1, 0.5);
  add(reinfPick, new THREE.ConeGeometry(0.065, 0.34, 6), metal, 0.14, 0.58, -0.02, 0, 0, -1.7, 1, 1, 0.5);
  grips.set('picareta_reforcada', 0.03);
  models.set('picareta_reforcada', reinfPick);
  yield;

  // Martelo de pedra maciça: cabeça tripla, bem maior.
  const bigHammer = new THREE.Group();
  add(bigHammer, new THREE.CylinderGeometry(0.03, 0.037, 0.62, 7), wood, 0, 0.1, 0);
  binding(bigHammer, 0.33, 0.035);
  add(bigHammer, new THREE.DodecahedronGeometry(0.18, 0), stone, -0.12, 0.46, -0.02, 0.3, 0.5, 0.2, 1.15, 0.95, 0.85);
  add(bigHammer, new THREE.DodecahedronGeometry(0.16, 0), stone, 0.12, 0.47, -0.02, 0.7, 0.2, 0.4, 1.1, 0.95, 0.85);
  add(bigHammer, new THREE.DodecahedronGeometry(0.13, 0), stone, 0, 0.58, -0.02, 0.5, 0.4, 0.3, 1, 0.9, 0.8);
  grips.set('martelo_pedra', 0.034);
  models.set('martelo_pedra', bigHammer);
  yield;

  // Pá: cabo longo com pegada no fim e lâmina larga de pedra
  // achatada, ponta arredondada — lê como pá, não como martelo.
  const shovel = new THREE.Group();
  add(shovel, new THREE.CylinderGeometry(0.024, 0.03, 0.86, 7), wood, 0, 0.18, 0);
  add(shovel, new THREE.TorusGeometry(0.055, 0.016, 6, 12), wood, 0, -0.29, 0, 0, 0, 0, 1, 1.25, 1);
  binding(shovel, 0.5, 0.03);
  const shovelBlade = new THREE.Shape();
  shovelBlade.moveTo(-0.11, 0);
  shovelBlade.lineTo(0.11, 0);
  shovelBlade.quadraticCurveTo(0.13, 0.2, 0.07, 0.3);
  shovelBlade.quadraticCurveTo(0, 0.36, -0.07, 0.3);
  shovelBlade.quadraticCurveTo(-0.13, 0.2, -0.11, 0);
  const shovelGeo = new THREE.ExtrudeGeometry(shovelBlade, {
    depth: 0.02, bevelEnabled: true, bevelThickness: 0.005,
    bevelSize: 0.006, bevelSegments: 1, steps: 1,
  });
  shovelGeo.translate(0, 0, -0.01);
  add(shovel, shovelGeo, stone, 0, 0.52, -0.015, -0.12, 1.25, 0, 1.25, 1, 1);
  grips.set('pa', 0.028);
  models.set('pa', shovel);
  yield;

  // Item empilhável na mão (v7): pedra legível na mão para a
  // fricção e forma coerente para o resto que o jogador arrastar
  // para a barra — origem no punho, corpo acima dos dedos.
  const items = new Map<ItemId, THREE.Group>();
  const itemMat = (color: number, rough = 1): THREE.MeshStandardMaterial => {
    const mat = new THREE.MeshStandardMaterial({
      color, flatShading: true, roughness: rough,
      emissive: new THREE.Color(color).multiplyScalar(0.12),
    });
    mat.depthTest = false; mat.depthWrite = false;
    mat.transparent = true; mat.fog = false;
    return mat;
  };
  const mkItem = (id: ItemId, build: (g: THREE.Group) => void): void => {
    const g = new THREE.Group();
    build(g);
    g.visible = false;
    items.set(id, g);
  };
  mkItem('pedra', (g) => {
    add(g, new THREE.DodecahedronGeometry(0.085, 0), stone, 0, 0.1, 0, 0.4, 0.7, 0.2, 1, 0.85, 0.9);
    add(g, new THREE.DodecahedronGeometry(0.045, 0), stone, 0.05, 0.16, 0.02, 1, 0.2, 0.5);
  });
  for (const [id, mat, len] of [
    ['galho', greenWood, 0.62], ['galho_seco', wood, 0.58], ['bambu', leaf, 0.7],
  ] as Array<[ItemId, THREE.Material, number]>) {
    mkItem(id, (g) => {
      add(g, new THREE.CylinderGeometry(0.02, 0.028, len, 7), mat, 0, len / 2 - 0.12, 0, 0, 0, 0.08);
      if (id === 'galho') add(g, new THREE.CylinderGeometry(0.01, 0.016, 0.2, 6), greenWood, 0.07, 0.34, 0, 0, 0, -0.8);
    });
  }
  for (const [id, color] of [
    ['fruta', 0xd94f3d], ['fruta_dourada', 0xf2b83b], ['cinza', 0x9b968c],
  ] as Array<[ItemId, number]>) {
    mkItem(id, (g) => {
      add(g, new THREE.SphereGeometry(0.075, 10, 8), itemMat(color, 0.7), 0, 0.1, 0, 0, 0, 0, 1, 0.92, 1);
      if (id !== 'cinza') add(g, new THREE.CylinderGeometry(0.008, 0.012, 0.07, 5), wood, 0, 0.19, 0, 0, 0, 0.25);
    });
  }
  for (const [id, mat] of [
    ['fibra', leaf], ['erva', leaf], ['flor', itemMat(0xe87fb0, 0.7)],
  ] as Array<[ItemId, THREE.Material]>) {
    mkItem(id, (g) => {
      for (let i = 0; i < 5; i++) {
        const a = (i / 5) * Math.PI * 2;
        add(g, new THREE.ConeGeometry(0.025, 0.3, 5), mat,
          Math.cos(a) * 0.035, 0.16, Math.sin(a) * 0.035,
          Math.sin(a) * 0.35, 0, -Math.cos(a) * 0.35);
      }
      if (id === 'flor') add(g, new THREE.SphereGeometry(0.045, 8, 6), itemMat(0xf6d860, 0.7), 0, 0.3, 0);
    });
  }
  mkItem('madeira', (g) => add(g, new THREE.BoxGeometry(0.11, 0.42, 0.11), wood, 0, 0.14, 0, 0, 0.4, 0.05));
  mkItem('tabua', (g) => add(g, new THREE.BoxGeometry(0.2, 0.46, 0.035), wood, 0, 0.16, 0, 0, 0.25, 0.04));
  mkItem('metal', (g) => add(g, new THREE.DodecahedronGeometry(0.08, 0), metal, 0, 0.1, 0, 0.3, 0.9, 0.1, 1.15, 0.75, 0.9));
  for (const [id, r] of [['corda', 0.075], ['corda_grossa', 0.095]] as Array<[ItemId, number]>) {
    mkItem(id, (g) => {
      add(g, new THREE.TorusGeometry(r, 0.028, 7, 18), rope, 0, 0.1, 0, 0.5, 0.2, 0);
      add(g, new THREE.TorusGeometry(r * 0.8, 0.026, 7, 18), rope, 0.01, 0.16, 0.01, 0.9, 0.4, 0);
    });
  }
  for (const [id, color] of [
    ['carne_crua', 0xc9574a], ['carne_assada', 0x9a5a34],
    ['carne_queimada', 0x3a3230], ['peixe', 0x7fa8b8], ['peixe_assado', 0xb8864a],
  ] as Array<[ItemId, number]>) {
    mkItem(id, (g) => {
      const fish = id.startsWith('peixe');
      add(g, new THREE.SphereGeometry(0.09, 10, 8), itemMat(color, 0.8), 0, 0.12, 0, 0, 0, fish ? 0.5 : 0.15, fish ? 1.5 : 1.15, 0.62, 0.8);
      if (fish) add(g, new THREE.ConeGeometry(0.055, 0.11, 6), itemMat(color, 0.8), -0.15, 0.05, 0, 0, 0, 1.9, 1, 1, 0.35);
    });
  }
  mkItem('couro', (g) => add(g, new THREE.BoxGeometry(0.24, 0.3, 0.03), itemMat(0xa97a4e), 0, 0.14, 0, 0.15, 0.3, 0.1));
  mkItem('tecido', (g) => add(g, new THREE.BoxGeometry(0.22, 0.28, 0.035), itemMat(0xcfc4ae), 0, 0.13, 0, -0.1, -0.3, 0.12));
  mkItem('osso', (g) => {
    add(g, new THREE.CylinderGeometry(0.022, 0.022, 0.3, 7), itemMat(0xf0e8d8, 0.8), 0, 0.13, 0, 0, 0, 0.12);
    for (const y of [-0.01, 0.27]) for (const x of [-0.035, 0.035]) {
      add(g, new THREE.SphereGeometry(0.04, 8, 6), itemMat(0xf0e8d8, 0.8), x, y, 0);
    }
  });
  mkItem('pena', (g) => add(g, new THREE.ConeGeometry(0.06, 0.42, 7), itemMat(0xf4f0e6, 0.8), 0, 0.2, 0, 0, 0, 0.18, 1, 1, 0.28));
  for (const [id, color] of [
    ['papel', 0xf6efdc], ['folha_projeto', 0xf2e6c8], ['caderno', 0x7a4a30],
  ] as Array<[ItemId, number]>) {
    mkItem(id, (g) => add(g, new THREE.BoxGeometry(0.22, 0.3, id === 'caderno' ? 0.05 : 0.012),
      itemMat(color, 0.85), 0, 0.15, 0, -0.12, 0.3, 0.06));
  }
  // Construções/veículos na barra: miniatura legível do kit.
  for (const id of [
    'fogueira', 'fogueira_grande', 'abrigo', 'abrigo_reforcado', 'mesa',
    'tripe', 'patio', 'barco', 'jangada', 'barco_motor', 'prensa_papel',
    'torre_vigia',
  ] as ItemId[]) {
    mkItem(id, (g) => {
      add(g, new THREE.BoxGeometry(0.24, 0.07, 0.18), wood, 0, 0.06, 0, 0, 0.35, 0);
      add(g, new THREE.BoxGeometry(0.2, 0.07, 0.15), itemMat(0xb08a58), 0.01, 0.13, 0, 0, 0.1, 0.04);
      add(g, new THREE.TorusGeometry(0.07, 0.02, 6, 16), rope, -0.02, 0.2, 0.02, 1.1, 0.2, 0);
      if (id === 'fogueira' || id === 'fogueira_grande') {
        add(g, new THREE.ConeGeometry(0.05, 0.14, 7), itemMat(0xf08a3c, 0.6), 0, 0.24, 0);
      }
    });
  }
  // Camada 7: gota de resina e recipiente (vazio de metal,
  // cheio vermelho) legíveis na mão/barra.
  mkItem('resina', (g) => {
    add(g, new THREE.ConeGeometry(0.07, 0.17, 9), itemMat(0xd88a2e, 0.45), 0, 0.14, 0);
    add(g, new THREE.SphereGeometry(0.068, 10, 8), itemMat(0xe09a3a, 0.45), 0, 0.06, 0, 0, 0, 0, 1, 0.85, 1);
  });
  for (const [id, color] of [
    ['recipiente', 0x9aa4ac], ['combustivel', 0xb8452e],
  ] as Array<[ItemId, number]>) {
    mkItem(id, (g) => {
      add(g, new THREE.CylinderGeometry(0.085, 0.095, 0.24, 11),
        itemMat(color, 0.55), 0, 0.12, 0);
      add(g, new THREE.CylinderGeometry(0.09, 0.09, 0.045, 11),
        itemMat(0x5d6a72, 0.55), 0, 0.26, 0);
      add(g, new THREE.TorusGeometry(0.055, 0.013, 6, 14, Math.PI),
        itemMat(0x5d6a72, 0.55), 0, 0.28, 0);
      if (id === 'combustivel') {
        add(g, new THREE.ConeGeometry(0.04, 0.11, 7),
          itemMat(0xf4c46a, 0.5), 0, 0.13, 0.095);
      }
    });
  }
  mkItem('destilador', (g) => {
    add(g, new THREE.CylinderGeometry(0.1, 0.085, 0.16, 10), metal, 0, 0.14, 0);
    add(g, new THREE.ConeGeometry(0.095, 0.09, 10), metal, 0, 0.26, 0);
    add(g, new THREE.BoxGeometry(0.24, 0.05, 0.18), wood, 0, 0.03, 0, 0, 0.3, 0);
  });
  mkItem('concha', (g) => add(g, new THREE.SphereGeometry(0.09, 10, 7), shell, 0, 0.1, 0, 0.4, 0, 0, 1.15, 0.55, 1));
  mkItem('concha_agua', (g) => add(g, new THREE.SphereGeometry(0.09, 10, 7), shell, 0, 0.1, 0, 0.4, 0, 0, 1.15, 0.55, 1));
  yield;

  for (const model of models.values()) model.visible = false;
  return {
    models, items, shell: shellCup, shellWater, skewerMeat,
    skewerMeatMat: meatMat, grips, buildHand, buildCupHand,
  };
}

/** Só as ferramentas e a concha, sem mão — para anexar ao osso da
 * mão do braço importado (armview.ts). */
export function buildToolModels(): HandViewModels {
  const { models, items, shell, shellWater, skewerMeat } = buildParts();
  return { models, items, shell, shellWater, skewerMeat };
}

export function* buildToolModelsSteps(): Generator<void, HandViewModels> {
  const { models, items, shell, shellWater, skewerMeat } = yield* buildPartsSteps();
  return { models, items, shell, shellWater, skewerMeat };
}

/** Mão procedural + ferramenta/concha: fallback se o GLB falhar. */
export function buildHandViewModels(): HandViewModels {
  const steps = buildHandViewModelsSteps();
  let step = steps.next();
  while (!step.done) step = steps.next();
  return step.value;
}

export function* buildHandViewModelsSteps(): Generator<void, HandViewModels> {
  const parts = yield* buildPartsSteps();
  for (const [kind, model] of parts.models) {
    model.add(parts.buildHand(parts.grips.get(kind) ?? 0.026));
    yield;
  }
  parts.shell.add(parts.buildCupHand());
  for (const model of parts.items.values()) {
    model.add(parts.buildHand(0.05));
    yield;
  }
  return {
    models: parts.models, items: parts.items, shell: parts.shell,
    shellWater: parts.shellWater, skewerMeat: parts.skewerMeat,
  };
}
