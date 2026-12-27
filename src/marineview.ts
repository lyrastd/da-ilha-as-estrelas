import * as THREE from 'three';
import { ChunkedInstances } from './culling';
import { mergeGeometries } from './geometry';
import {
  MARINE_SPECIES, MarineSim, reefPlacements,
  type MarineEvent, type MarinePlayer, type ReefKind,
} from './marine';

/**
 * Vida marinha desenhada (Camada 7 · v6): instanciamento por
 * espécie, streaming por raio e detalhe por distância.
 *
 * - Bicho que nada: UM InstancedMesh por espécie (10 chamadas de
 *   desenho no teto), matriz só de quem está dentro do raio da
 *   espécie — longe nem matriz escreve, a contagem compacta.
 * - Nado sem osso: a cauda balança no shader pela posição local
 *   e fase da instância; arraia bate a asa e água-viva pulsa do
 *   mesmo jeito. Custo por vértice, zero por quadro na CPU.
 * - Recife parado (coral, alga, pedra, estrela, ouriço): blocos
 *   espaciais do streaming existente, saindo da cena fora do
 *   raio com desvanecimento — fundo por proximidade respeitado,
 *   nada de recife desenhado do alto da ilha.
 */

const marineTime = { value: 0 };

type SwimMode = 'wag' | 'pulse' | 'flap' | 'sway' | 'none';

function swimMaterial(
  options: THREE.MeshStandardMaterialParameters,
  mode: SwimMode,
  amp: number,
  freq: number,
): THREE.MeshStandardMaterial {
  const material = new THREE.MeshStandardMaterial({
    flatShading: true, roughness: 0.62, metalness: 0.04,
    vertexColors: true, ...options,
  });
  if (mode === 'none') return material;
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uMarineTime = marineTime;
    const body = {
      wag: `
        float tailF = smoothstep(0.28, -0.72, position.z);
        transformed.x += sin(uMarineTime * ${freq.toFixed(2)}
          + phase * 6.2831 + position.z * 3.1) * ${amp.toFixed(3)}
          * (0.22 + tailF);`,
      pulse: `
        float pulse = sin(uMarineTime * ${freq.toFixed(2)} + phase * 6.2831);
        transformed.xz *= 1.0 + pulse * ${amp.toFixed(3)};
        transformed.y *= 1.0 - pulse * ${(amp * 0.7).toFixed(3)};`,
      flap: `
        transformed.y += sin(uMarineTime * ${freq.toFixed(2)}
          + phase * 6.2831) * abs(position.x) * ${amp.toFixed(3)};
        transformed.x += sin(uMarineTime * ${(freq * 0.7).toFixed(2)}
          + phase * 6.2831) * 0.03 * smoothstep(0.0, -0.9, position.z);`,
      sway: `
        float bendF = pow(max(position.y, 0.0), 1.4);
        transformed.x += sin(uMarineTime * ${freq.toFixed(2)}
          + phase * 6.2831 + position.y * 1.8) * ${amp.toFixed(3)} * bendF;
        transformed.z += cos(uMarineTime * ${(freq * 0.83).toFixed(2)}
          + phase * 6.2831) * ${(amp * 0.6).toFixed(3)} * bendF;`,
    }[mode];
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>
        uniform float uMarineTime;`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        #ifdef USE_INSTANCING
          float phase = fract(sin(dot(
            (modelMatrix * instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xz,
            vec2(12.9898, 78.233))) * 43758.5453);
        #else
          float phase = 0.37;
        #endif
        ${body}`);
  };
  material.customProgramCacheKey = () =>
    `marine-${mode}-${amp}-${freq}`;
  return material;
}

/** Pinta vértices de uma geometria (cor cheia ou por posição). */
function paint(
  geo: THREE.BufferGeometry,
  color: number | ((x: number, y: number, z: number) => [number, number, number]),
): THREE.BufferGeometry {
  const pos = geo.attributes.position as THREE.BufferAttribute;
  const colors = new Float32Array(pos.count * 3);
  const base = new THREE.Color(typeof color === 'number' ? color : 0xffffff);
  for (let i = 0; i < pos.count; i++) {
    const rgb = typeof color === 'function'
      ? color(pos.getX(i), pos.getY(i), pos.getZ(i))
      : [base.r, base.g, base.b] as [number, number, number];
    colors.set(rgb, i * 3);
  }
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  return geo;
}

function part(
  geo: THREE.BufferGeometry,
  color: number | ((x: number, y: number, z: number) => [number, number, number]),
  sx: number, sy: number, sz: number,
  x: number, y: number, z: number,
  rx = 0, ry = 0, rz = 0,
): THREE.BufferGeometry {
  geo.scale(sx, sy, sz);
  if (rx) geo.rotateX(rx);
  if (ry) geo.rotateY(ry);
  if (rz) geo.rotateZ(rz);
  geo.translate(x, y, z);
  return paint(geo, color);
}

/** Corpo de peixe low poly, focinho em +Z, comprimento ~1,35. */
function fishGeometry(
  width: number, height: number, length: number,
  bodyPaint: (x: number, y: number, z: number) => [number, number, number],
  finColor: number,
  tailSize = 1,
): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  // Corpo: esfera facetada achatada, barriga clara, dorso escuro.
  parts.push(part(
    new THREE.SphereGeometry(0.5, 8, 6), bodyPaint,
    width, height, length, 0, 0, 0,
  ));
  // Cauda vertical fina.
  parts.push(part(
    new THREE.ConeGeometry(0.24 * tailSize, 0.42, 6), finColor,
    0.14, 1, 1, 0, 0, -length / 2 - 0.14, Math.PI / 2,
  ));
  // Nadadeira dorsal.
  parts.push(part(
    new THREE.ConeGeometry(0.16, 0.3, 5), finColor,
    0.14, 1, 1.1, 0, height / 2 + 0.05, -0.08,
  ));
  // Peitorais.
  for (const side of [-1, 1]) {
    parts.push(part(
      new THREE.ConeGeometry(0.11, 0.3, 5), finColor,
      1, 1, 0.16, side * width * 0.62, -height * 0.18, 0.08,
      0, 0, side * 1.15,
    ));
    // Olho.
    parts.push(part(
      new THREE.SphereGeometry(0.045, 6, 5), 0x14181c,
      1, 1, 1, side * width * 0.44, height * 0.14, length * 0.34,
    ));
  }
  return mergeGeometries(parts);
}

const shadePaint = (top: number, belly: number) =>
  (_x: number, y: number): [number, number, number] => {
    const t = Math.min(1, Math.max(0, y * 2.4 + 0.5));
    const v = belly + (top - belly) * t;
    return [v, v, v];
  };

function speciesGeometry(id: string): THREE.BufferGeometry {
  switch (id) {
    case 'palhaco': {
      const orange = new THREE.Color(0xf2762e);
      const white = new THREE.Color(0xffffff);
      const black = new THREE.Color(0x222222);
      return fishGeometry(0.34, 0.52, 0.92, (_x, _y, z) => {
        const band = Math.abs(z - 0.18) < 0.09
          || Math.abs(z + 0.16) < 0.08 || z < -0.4;
        const edge = Math.abs(Math.abs(z - 0.18) - 0.11) < 0.025;
        const c = edge ? black : band ? white : orange;
        return [c.r, c.g, c.b];
      }, 0xf2762e, 0.85);
    }
    case 'cirurgiao': {
      const blue = new THREE.Color(0x2456c8);
      const dark = new THREE.Color(0x16264a);
      return fishGeometry(0.2, 0.72, 0.95, (_x, y, z) => {
        const c = y > 0.12 && z > -0.1 ? dark : blue;
        return [c.r, c.g, c.b];
      }, 0xf2c832, 0.9);
    }
    case 'garoupa':
      return fishGeometry(0.46, 0.52, 1.05, (x, y, z) => {
        const spot = Math.sin(x * 31 + z * 47) * Math.sin(y * 39 - z * 23);
        const v = spot > 0.55 ? 0.62 : 0.92 + y * 0.25;
        return [v, v * 0.96, v * 0.9];
      }, 0x6e5638, 0.95);
    case 'barracuda':
      return fishGeometry(0.24, 0.3, 1.3, shadePaint(0.72, 1.12),
        0x8fa5ad, 0.8);
    case 'tubarao': {
      const top = new THREE.Color(0x71808a);
      const belly = new THREE.Color(0xe8ecec);
      const parts: THREE.BufferGeometry[] = [];
      parts.push(part(
        new THREE.SphereGeometry(0.5, 9, 7),
        (_x, y) => {
          const c = y > -0.02 ? top : belly;
          return [c.r, c.g, c.b];
        },
        0.42, 0.48, 1.18, 0, 0, 0,
      ));
      // Focinho.
      parts.push(part(
        new THREE.ConeGeometry(0.17, 0.42, 7), 0x71808a,
        1, 0.85, 1, 0, -0.02, 0.72, Math.PI / 2,
      ));
      // Dorsal grande e peitorais largas.
      parts.push(part(
        new THREE.ConeGeometry(0.13, 0.34, 5), 0x66757f,
        0.13, 1, 1.15, 0, 0.36, -0.05, -0.35,
      ));
      for (const side of [-1, 1]) {
        parts.push(part(
          new THREE.ConeGeometry(0.13, 0.5, 5), 0x66757f,
          1, 1, 0.14, side * 0.36, -0.14, 0.22,
          0, side * -0.5, side * 1.85,
        ));
        parts.push(part(
          new THREE.SphereGeometry(0.04, 6, 5), 0x10141a,
          1, 1, 1, side * 0.17, 0.08, 0.52,
        ));
      }
      // Cauda em crescente: lobo de cima maior que o de baixo.
      parts.push(part(
        new THREE.ConeGeometry(0.15, 0.46, 5), 0x66757f,
        0.12, 1, 1, 0, 0.18, -0.74, -0.7,
      ));
      parts.push(part(
        new THREE.ConeGeometry(0.11, 0.3, 5), 0x66757f,
        0.12, 1, 1, 0, -0.12, -0.7, 0.75,
      ));
      return mergeGeometries(parts);
    }
    case 'arraia': {
      const parts: THREE.BufferGeometry[] = [];
      parts.push(part(
        new THREE.SphereGeometry(0.5, 10, 6), shadePaint(0.9, 1.1),
        1.9, 0.16, 1.25, 0, 0, 0,
      ));
      // Cauda fina comprida.
      parts.push(part(
        new THREE.CylinderGeometry(0.012, 0.03, 1.15, 5), 0x6e6355,
        1, 1, 1, 0, 0, -1.05, Math.PI / 2,
      ));
      for (const side of [-1, 1]) {
        parts.push(part(
          new THREE.SphereGeometry(0.045, 6, 5), 0x14181c,
          1, 1, 1, side * 0.24, 0.07, 0.42,
        ));
      }
      return mergeGeometries(parts);
    }
    case 'medusa': {
      const parts: THREE.BufferGeometry[] = [];
      // Sino.
      parts.push(part(
        new THREE.SphereGeometry(0.5, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2),
        shadePaint(1.05, 0.9), 1, 0.85, 1, 0, 0.1, 0,
      ));
      // Braços orais e tentáculos finos.
      parts.push(part(
        new THREE.ConeGeometry(0.16, 0.55, 7), 0xf7dce9,
        1, 1, 1, 0, -0.32, 0, Math.PI,
      ));
      for (let k = 0; k < 9; k++) {
        const a = (k / 9) * Math.PI * 2;
        parts.push(part(
          new THREE.CylinderGeometry(0.008, 0.02, 0.85, 4), 0xf3e2ee,
          1, 1, 1, Math.sin(a) * 0.42, -0.42, Math.cos(a) * 0.42,
          Math.cos(a) * 0.16, 0, Math.sin(a) * -0.16,
        ));
      }
      return mergeGeometries(parts);
    }
    default:
      return fishGeometry(0.3, 0.42, 0.95, shadePaint(0.78, 1.14),
        0xd8dee2, 1);
  }
}

function reefGeometry(kind: ReefKind): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  switch (kind) {
    case 'coral-cerebro':
      return part(
        new THREE.IcosahedronGeometry(0.55, 1),
        (x, y, z) => {
          const groove = Math.sin(x * 14 + Math.sin(z * 11) * 2.4);
          const v = groove > 0.45 ? 0.66 : 1;
          return [v, v, v];
        },
        1, 0.58, 1, 0, 0.16, 0,
      );
    case 'coral-chifre': {
      const rng = (n: number) => {
        const s = Math.sin(n * 127.1) * 43758.5453;
        return s - Math.floor(s);
      };
      for (let k = 0; k < 6; k++) {
        const a = rng(k + 1) * Math.PI * 2;
        const tilt = 0.25 + rng(k + 20) * 0.65;
        const h = 0.55 + rng(k + 40) * 0.55;
        parts.push(part(
          new THREE.CylinderGeometry(0.035, 0.075, h, 4, 1, true),
          shadePaint(1.08, 0.82), 1, 1, 1,
          Math.sin(a) * 0.16, h / 2, Math.cos(a) * 0.16,
          Math.cos(a) * tilt, 0, Math.sin(a) * -tilt,
        ));
      }
      return mergeGeometries(parts);
    }
    case 'coral-leque': {
      const fan = new THREE.CircleGeometry(0.62, 10, 0, Math.PI);
      return part(fan, (x, y) => {
        const stripe = Math.sin(Math.atan2(y, x) * 16) > 0.2 ? 0.78 : 1.05;
        return [stripe, stripe, stripe];
      }, 1, 1.25, 1, 0, 0.04, 0);
    }
    case 'anemona': {
      parts.push(part(
        new THREE.CylinderGeometry(0.24, 0.32, 0.3, 8),
        shadePaint(0.85, 0.7), 1, 1, 1, 0, 0.15, 0,
      ));
      for (let k = 0; k < 10; k++) {
        const a = (k / 10) * Math.PI * 2;
        const r = k % 2 === 0 ? 0.2 : 0.1;
        parts.push(part(
          new THREE.ConeGeometry(0.04, 0.34, 4),
          shadePaint(1.12, 0.9), 1, 1, 1,
          Math.sin(a) * r, 0.42, Math.cos(a) * r,
          Math.cos(a) * 0.4, 0, Math.sin(a) * -0.4,
        ));
      }
      return mergeGeometries(parts);
    }
    case 'alga': {
      for (let k = 0; k < 3; k++) {
        const a = (k / 3) * Math.PI * 2 + 0.4;
        parts.push(part(
          new THREE.ConeGeometry(0.1, 1.15, 5),
          shadePaint(1.1, 0.72), 1, 1, 0.3,
          Math.sin(a) * 0.14, 0.55, Math.cos(a) * 0.14,
          Math.cos(a) * 0.14, a, Math.sin(a) * -0.14,
        ));
      }
      return mergeGeometries(parts);
    }
    case 'pedra-marinha':
      return part(
        new THREE.IcosahedronGeometry(0.6, 0),
        shadePaint(1.02, 0.78), 1, 0.72, 0.85, 0, 0.2, 0, 0.2, 0.7,
      );
    case 'estrela': {
      parts.push(part(
        new THREE.SphereGeometry(0.16, 7, 5),
        shadePaint(1.05, 0.9), 1, 0.42, 1, 0, 0.05, 0,
      ));
      for (let k = 0; k < 5; k++) {
        const a = (k / 5) * Math.PI * 2;
        parts.push(part(
          new THREE.ConeGeometry(0.11, 0.5, 6),
          shadePaint(1.05, 0.88), 1, 0.45, 1,
          Math.sin(a) * 0.3, 0.05, Math.cos(a) * 0.3,
          Math.cos(a) * Math.PI / 2, 0, Math.sin(a) * -Math.PI / 2,
        ));
      }
      return mergeGeometries(parts);
    }
    case 'ourico': {
      parts.push(part(
        new THREE.SphereGeometry(0.2, 7, 5),
        shadePaint(1.1, 0.8), 1, 0.85, 1, 0, 0.14, 0,
      ));
      for (let k = 0; k < 12; k++) {
        const a = (k / 12) * Math.PI * 2;
        const tilt = 0.5 + (k % 3) * 0.42;
        parts.push(part(
          new THREE.ConeGeometry(0.016, 0.34, 4),
          0xffffff, 1, 1, 1,
          Math.sin(a) * 0.2, 0.22, Math.cos(a) * 0.2,
          Math.cos(a) * tilt, 0, Math.sin(a) * -tilt,
        ));
      }
      return mergeGeometries(parts);
    }
  }
}

const REEF_DRAW: Record<ReefKind, number> = {
  'coral-cerebro': 60, 'coral-chifre': 60, 'coral-leque': 58,
  anemona: 52, alga: 56, 'pedra-marinha': 66, estrela: 46,
  ourico: 46,
};

export class MarineLife {
  readonly group = new THREE.Group();
  readonly sim: MarineSim;
  private readonly meshes: THREE.InstancedMesh[] = [];
  private readonly speciesIndices: number[][] = [];
  private readonly reefSets: ChunkedInstances[] = [];
  private readonly reefTrisPerInstance: number[] = [];
  private readonly colors: THREE.Color[] = [];
  private drawScale = 1;
  private streamScale = 1;
  /** Matrizes escritas no último quadro (bancada de custo). */
  matricesWritten = 0;
  drawnLastFrame = 0;

  constructor(
    seed: number,
    depthAt: (x: number, z: number) => number,
  ) {
    this.group.name = 'vida-marinha';
    this.sim = new MarineSim(seed, depthAt);

    MARINE_SPECIES.forEach((species, speciesIndex) => {
      const indices: number[] = [];
      for (let i = 0; i < this.sim.count; i++) {
        if (this.sim.speciesOf[i] === speciesIndex) indices.push(i);
      }
      this.speciesIndices.push(indices);
      const mode: SwimMode = species.shape === 'medusa'
        ? 'pulse'
        : species.shape === 'arraia' ? 'flap' : 'wag';
      const amp = species.shape === 'tubarao' ? 0.09
        : species.shape === 'medusa' ? 0.16
          : species.shape === 'arraia' ? 0.34 : 0.13;
      const freq = species.shape === 'medusa' ? 2.4
        : species.shape === 'tubarao' ? 3.4
          : species.shape === 'arraia' ? 2.0 : 7.5;
      const material = swimMaterial(
        species.shape === 'medusa'
          ? { transparent: true, opacity: 0.55, depthWrite: false, roughness: 0.3 }
          : {},
        mode, amp, freq,
      );
      const mesh = new THREE.InstancedMesh(
        speciesGeometry(species.id), material, indices.length,
      );
      mesh.name = `marinho-${species.id}`;
      mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      mesh.frustumCulled = false;
      mesh.castShadow = false;
      mesh.receiveShadow = false;
      mesh.count = 0;
      this.meshes.push(mesh);
      this.group.add(mesh);
    });
    for (let i = 0; i < this.sim.count; i++) {
      const species = MARINE_SPECIES[this.sim.speciesOf[i]];
      this.colors.push(new THREE.Color(
        species.colors[this.sim.colorOf[i]],
      ));
    }

    // Recife parado em blocos do streaming existente.
    const placements = reefPlacements(seed, depthAt);
    const byKind = new Map<ReefKind, typeof placements>();
    for (const p of placements) {
      const list = byKind.get(p.kind) ?? [];
      list.push(p);
      byKind.set(p.kind, list);
    }
    const matrix = new THREE.Matrix4();
    const quat = new THREE.Quaternion();
    const euler = new THREE.Euler();
    const scaleV = new THREE.Vector3();
    const posV = new THREE.Vector3();
    for (const [kind, list] of byKind) {
      const sway = kind === 'alga' || kind === 'anemona'
        || kind === 'coral-leque';
      const material = swimMaterial(
        kind === 'coral-leque'
          ? { side: THREE.DoubleSide, transparent: true, opacity: 0.88 }
          : { roughness: 0.9 },
        sway ? 'sway' : 'none',
        kind === 'alga' ? 0.1 : 0.035,
        kind === 'alga' ? 1.25 : 1.6,
      );
      const geometry = reefGeometry(kind);
      const set = new ChunkedInstances(
        geometry, material, list,
        { name: `recife-${kind}`, maxDistance: REEF_DRAW[kind], cellSize: 26 },
      );
      this.reefTrisPerInstance.push(
        (geometry.index
          ? geometry.index.count
          : geometry.attributes.position.count) / 3,
      );
      list.forEach((p, index) => {
        euler.set(0, p.rot, 0);
        quat.setFromEuler(euler);
        posV.set(p.x, p.y - 0.04, p.z);
        scaleV.setScalar(p.scale);
        matrix.compose(posV, quat, scaleV);
        set.setMatrixAt(index, matrix);
        set.setColorAt(index, new THREE.Color(p.color));
      });
      this.reefSets.push(set);
      this.group.add(set.group);
    }
  }

  /** Escala do menu (distância dos bichos) × clima (streaming). */
  setDrawScale(animalDrawDistance: number, streamScale: number): void {
    this.drawScale = Math.min(1.6, Math.max(0.45, animalDrawDistance / 130));
    this.streamScale = streamScale;
    for (const set of this.reefSets) {
      set.setDistanceScale(this.drawScale * streamScale);
    }
  }

  update(
    dt: number,
    player: MarinePlayer,
    onEvent: (event: MarineEvent) => void,
  ): void {
    marineTime.value += dt;
    this.sim.update(dt, player);
    for (const event of this.sim.events) onEvent(event);
    this.sim.events.length = 0;

    // Streaming do recife: orçamento de 1 troca por conjunto.
    const camPos = new THREE.Vector3(player.x, player.y, player.z);
    for (const set of this.reefSets) set.updateVisibility(camPos, 1);

    // Matriz só de quem está no raio da espécie (detalhe/streaming).
    const matrix = new THREE.Matrix4();
    const quat = new THREE.Quaternion();
    const euler = new THREE.Euler();
    const posV = new THREE.Vector3();
    const scaleV = new THREE.Vector3();
    this.matricesWritten = 0;
    this.drawnLastFrame = 0;
    MARINE_SPECIES.forEach((species, speciesIndex) => {
      const mesh = this.meshes[speciesIndex];
      const radius = species.drawRadius * this.drawScale * this.streamScale;
      const radiusSq = radius * radius;
      let slot = 0;
      for (const i of this.speciesIndices[speciesIndex]) {
        if (this.sim.state[i] === 3) continue; // comido
        const dx = this.sim.x[i] - player.x;
        const dz = this.sim.z[i] - player.z;
        if (dx * dx + dz * dz > radiusSq) continue;
        euler.set(
          this.sim.pitch[i], this.sim.heading[i], this.sim.roll[i], 'YXZ',
        );
        quat.setFromEuler(euler);
        posV.set(this.sim.x[i], this.sim.y[i], this.sim.z[i]);
        scaleV.setScalar(this.sim.size[i] * this.sim.grow[i]);
        matrix.compose(posV, quat, scaleV);
        mesh.setMatrixAt(slot, matrix);
        mesh.setColorAt(slot, this.colors[i]);
        slot++;
      }
      mesh.count = slot;
      mesh.visible = slot > 0;
      if (slot > 0) {
        mesh.instanceMatrix.needsUpdate = true;
        if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
      }
      this.matricesWritten += slot;
      this.drawnLastFrame += slot;
    });
  }

  /** Custo desenhado (bancada): chamadas e triângulos no teto. */
  stats(): {
    mobileDrawCalls: number; reefSets: number;
    mobileTriangles: number; reefTriangles: number;
    reefInstances: number; reefActive: number;
  } {
    let mobileTriangles = 0;
    for (const mesh of this.meshes) {
      const geo = mesh.geometry;
      const tris = (geo.index
        ? geo.index.count
        : geo.attributes.position.count) / 3;
      mobileTriangles += tris * mesh.count;
    }
    let reefTriangles = 0;
    let reefInstances = 0;
    let reefActive = 0;
    this.reefSets.forEach((set, index) => {
      reefInstances += set.count;
      reefActive += set.activeInstances();
      reefTriangles += set.activeInstances()
        * this.reefTrisPerInstance[index];
    });
    return {
      mobileDrawCalls: this.meshes.filter((m) => m.visible).length,
      reefSets: this.reefSets.length,
      mobileTriangles: Math.round(mobileTriangles),
      reefTriangles,
      reefInstances,
      reefActive,
    };
  }
}
