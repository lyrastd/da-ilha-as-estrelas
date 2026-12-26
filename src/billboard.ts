import * as THREE from 'three';

/**
 * Billboard/impostor (Camada 5 · v7).
 *
 * Nuvem vira vapor: poucos sprites macios sempre de frente para a
 * câmera, fundindo ao encostar e dispersando pelo vento com a
 * mesma inteligência de antes — sem sólido facetado fingindo
 * volume. Objeto distante dentro do raio de instância (árvore,
 * pedra grande, estrutura) vira a imagem dele mesmo: dois
 * triângulos por objeto, troca desvanecendo na faixa de distância
 * e modelo de verdade de perto. Bicho fica fora: ele se move,
 * gira e reage — billboard de bicho entrega na hora.
 *
 * Texturas são desenhadas por código num canvas (sem arquivo
 * novo no HTML único): vapor de nuvem, silhueta de árvore/pedra
 * e das estruturas. A qualidade ajustável mexe na densidade dos
 * tufos da nuvem e na largura/contraste do desvanecimento.
 */

export type BillboardKind =
  | 'nuvem' | 'arvore' | 'pinheiro' | 'palmeira' | 'pedra' | 'cabana' | 'naufragio'
  | 'caverna' | 'abrigo' | 'mesa' | 'fogueira' | 'patio';

const textureCache = new Map<BillboardKind, THREE.CanvasTexture>();

function canvasTexture(
  kind: BillboardKind,
  draw: (ctx: CanvasRenderingContext2D, size: number) => void,
): THREE.CanvasTexture {
  const cached = textureCache.get(kind);
  if (cached) return cached;
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  draw(ctx, size);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  textureCache.set(kind, texture);
  return texture;
}

function blob(
  ctx: CanvasRenderingContext2D,
  x: number, y: number, rx: number, ry: number,
  color: string, alpha: number,
): void {
  const gradient = ctx.createRadialGradient(x, y, 0, x, y, Math.max(rx, ry));
  gradient.addColorStop(0, color);
  gradient.addColorStop(0.55, color);
  gradient.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.translate(x, y);
  ctx.scale(1, ry / rx);
  ctx.translate(-x, -y);
  ctx.fillStyle = gradient;
  ctx.beginPath();
  ctx.arc(x, y, rx, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function polygon(
  ctx: CanvasRenderingContext2D,
  points: Array<[number, number]>,
  color: string,
): void {
  ctx.fillStyle = color;
  ctx.beginPath();
  points.forEach(([x, y], i) => {
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  });
  ctx.closePath();
  ctx.fill();
}

export function billboardTexture(kind: BillboardKind): THREE.CanvasTexture {
  switch (kind) {
    case 'nuvem':
      return canvasTexture(kind, (ctx, s) => {
        // Vapor: tufos macios sobrepostos, base mais densa e
        // borda dissolvendo — encostar em outra nuvem funde sem
        // contorno duro de sólido.
        blob(ctx, s * 0.5, s * 0.58, s * 0.44, s * 0.26, 'rgba(255,255,255,0.95)', 0.92);
        blob(ctx, s * 0.34, s * 0.52, s * 0.29, s * 0.22, 'rgba(255,255,255,1)', 0.95);
        blob(ctx, s * 0.64, s * 0.5, s * 0.32, s * 0.24, 'rgba(255,255,255,1)', 0.95);
        blob(ctx, s * 0.5, s * 0.4, s * 0.28, s * 0.22, 'rgba(255,255,255,1)', 1);
        blob(ctx, s * 0.5, s * 0.66, s * 0.38, s * 0.13, 'rgba(214,226,238,0.8)', 0.55);
        blob(ctx, s * 0.42, s * 0.3, s * 0.2, s * 0.18, 'rgba(255,255,255,0.95)', 0.9);
        blob(ctx, s * 0.6, s * 0.34, s * 0.17, s * 0.15, 'rgba(255,255,255,0.9)', 0.85);
      });
    case 'arvore':
      return canvasTexture(kind, (ctx, s) => {
        // Mata da origem (v16): copa em lóbulos agrupados com
        // ombros e topo, fuste bifurcado entrando nela — a
        // silhueta do impostor acompanha o modelo novo, larga
        // e baixa, diferente do pinheiro/palmeira da vila.
        const lobe = (
          cx: number, cy: number, r: number, color: string,
        ): void => {
          const points: Array<[number, number]> = [];
          const n = 9;
          for (let i = 0; i < n; i++) {
            const a = (i / n) * Math.PI * 2;
            const rr = r * (1 + 0.12 * Math.sin(a * 3 + cx * 9));
            points.push([
              (cx + Math.cos(a) * rr) * s,
              (cy + Math.sin(a) * rr * 0.86) * s,
            ]);
          }
          polygon(ctx, points, color);
        };
        // Fuste bifurcado + galhos ligando à copa.
        polygon(ctx, [
          [s * 0.455, s * 0.99], [s * 0.545, s * 0.99],
          [s * 0.515, s * 0.58], [s * 0.485, s * 0.58],
        ], '#6d4a2c');
        polygon(ctx, [
          [s * 0.5, s * 0.64], [s * 0.3, s * 0.46],
          [s * 0.35, s * 0.435], [s * 0.515, s * 0.59],
        ], '#5d3f24');
        polygon(ctx, [
          [s * 0.5, s * 0.64], [s * 0.71, s * 0.44],
          [s * 0.66, s * 0.415], [s * 0.485, s * 0.59],
        ], '#5d3f24');
        lobe(0.5, 0.34, 0.31, '#3e6b2f');
        lobe(0.23, 0.47, 0.2, '#35602a');
        lobe(0.77, 0.45, 0.21, '#456f34');
        lobe(0.5, 0.15, 0.2, '#527f3d');
        lobe(0.38, 0.3, 0.17, '#4a7a38');
      });
    case 'pinheiro':
      return canvasTexture(kind, (ctx, s) => {
        // Pinheiro da vila (v14): tronco alto e camadas cônicas.
        polygon(ctx, [
          [s * 0.47, s * 0.99], [s * 0.53, s * 0.99],
          [s * 0.515, s * 0.62], [s * 0.485, s * 0.62],
        ], '#5d3f24');
        for (const [top, bottom, half, color] of [
          [0.02, 0.34, 0.17, '#2e5c3a'], [0.2, 0.56, 0.27, '#356845'],
          [0.4, 0.78, 0.38, '#2a5434'],
        ] as const) {
          polygon(ctx, [
            [s * 0.5, s * top], [s * (0.5 + half), s * bottom],
            [s * (0.5 - half), s * bottom],
          ], color);
        }
      });
    case 'palmeira':
      return canvasTexture(kind, (ctx, s) => {
        // Palmeira da vila (v14): tronco fino e folhas em leque.
        polygon(ctx, [
          [s * 0.475, s * 0.99], [s * 0.525, s * 0.99],
          [s * 0.515, s * 0.3], [s * 0.485, s * 0.3],
        ], '#7a5a34');
        for (const [dx, dy] of [
          [-0.42, 0.1], [-0.3, -0.02], [-0.12, -0.08], [0.12, -0.08],
          [0.3, -0.02], [0.42, 0.1], [-0.36, 0.24], [0.36, 0.24],
        ] as const) {
          polygon(ctx, [
            [s * 0.5, s * 0.3], [s * (0.5 + dx), s * (0.3 + dy)],
            [s * (0.5 + dx * 0.72), s * (0.34 + dy)],
          ], '#4d8a3d');
        }
        polygon(ctx, [
          [s * 0.44, s * 0.3], [s * 0.56, s * 0.3],
          [s * 0.53, s * 0.4], [s * 0.47, s * 0.4],
        ], '#6e5136');
      });
    case 'pedra':
      return canvasTexture(kind, (ctx, s) => {
        polygon(ctx, [
          [s * 0.08, s * 0.82], [s * 0.2, s * 0.42], [s * 0.44, s * 0.2],
          [s * 0.72, s * 0.26], [s * 0.92, s * 0.55], [s * 0.88, s * 0.84],
        ], '#8d8578');
        polygon(ctx, [
          [s * 0.44, s * 0.2], [s * 0.72, s * 0.26], [s * 0.62, s * 0.55],
          [s * 0.36, s * 0.5],
        ], '#a39a8a');
        polygon(ctx, [
          [s * 0.08, s * 0.82], [s * 0.2, s * 0.42], [s * 0.36, s * 0.5],
          [s * 0.4, s * 0.84],
        ], '#776f60');
        polygon(ctx, [
          [s * 0.62, s * 0.55], [s * 0.92, s * 0.55], [s * 0.88, s * 0.84],
          [s * 0.4, s * 0.84],
        ], '#6d6557');
      });
    case 'cabana':
      return canvasTexture(kind, (ctx, s) => {
        polygon(ctx, [
          [s * 0.18, s * 0.92], [s * 0.18, s * 0.52], [s * 0.82, s * 0.52],
          [s * 0.82, s * 0.92],
        ], '#8a6a44');
        polygon(ctx, [
          [s * 0.08, s * 0.54], [s * 0.5, s * 0.16], [s * 0.92, s * 0.54],
          [s * 0.78, s * 0.54], [s * 0.5, s * 0.3], [s * 0.22, s * 0.54],
        ], '#456f34');
        polygon(ctx, [
          [s * 0.44, s * 0.92], [s * 0.44, s * 0.64], [s * 0.58, s * 0.64],
          [s * 0.58, s * 0.92],
        ], '#3d2c1c');
        polygon(ctx, [
          [s * 0.26, s * 0.62], [s * 0.37, s * 0.62], [s * 0.37, s * 0.74],
          [s * 0.26, s * 0.74],
        ], '#2e2115');
      });
    case 'naufragio':
      return canvasTexture(kind, (ctx, s) => {
        polygon(ctx, [
          [s * 0.06, s * 0.72], [s * 0.2, s * 0.88], [s * 0.78, s * 0.88],
          [s * 0.95, s * 0.6], [s * 0.82, s * 0.58], [s * 0.72, s * 0.74],
          [s * 0.24, s * 0.74],
        ], '#6d4a2c');
        polygon(ctx, [
          [s * 0.48, s * 0.72], [s * 0.52, s * 0.72], [s * 0.56, s * 0.18],
          [s * 0.52, s * 0.16],
        ], '#5d3f24');
        polygon(ctx, [
          [s * 0.55, s * 0.2], [s * 0.82, s * 0.34], [s * 0.58, s * 0.52],
        ], '#e8dfca');
        polygon(ctx, [
          [s * 0.06, s * 0.72], [s * 0.24, s * 0.74], [s * 0.2, s * 0.88],
        ], '#54381f');
      });
    case 'caverna':
      return canvasTexture(kind, (ctx, s) => {
        polygon(ctx, [
          [s * 0.04, s * 0.94], [s * 0.14, s * 0.42], [s * 0.42, s * 0.14],
          [s * 0.72, s * 0.2], [s * 0.94, s * 0.52], [s * 0.96, s * 0.94],
        ], '#7d7668');
        polygon(ctx, [
          [s * 0.34, s * 0.94], [s * 0.36, s * 0.58], [s * 0.5, s * 0.42],
          [s * 0.64, s * 0.58], [s * 0.66, s * 0.94],
        ], '#171310');
        polygon(ctx, [
          [s * 0.42, s * 0.14], [s * 0.72, s * 0.2], [s * 0.62, s * 0.42],
          [s * 0.36, s * 0.4],
        ], '#948b7a');
      });
    case 'abrigo':
      return canvasTexture(kind, (ctx, s) => {
        polygon(ctx, [
          [s * 0.5, s * 0.14], [s * 0.94, s * 0.9], [s * 0.06, s * 0.9],
        ], '#456f34');
        polygon(ctx, [
          [s * 0.5, s * 0.14], [s * 0.94, s * 0.9], [s * 0.5, s * 0.9],
        ], '#476e31');
        polygon(ctx, [
          [s * 0.5, s * 0.44], [s * 0.66, s * 0.9], [s * 0.34, s * 0.9],
        ], '#2e2115');
      });
    case 'mesa':
      return canvasTexture(kind, (ctx, s) => {
        polygon(ctx, [
          [s * 0.06, s * 0.42], [s * 0.94, s * 0.42], [s * 0.9, s * 0.52],
          [s * 0.1, s * 0.52],
        ], '#a97c4c');
        for (const x of [0.16, 0.78]) {
          polygon(ctx, [
            [s * x, s * 0.52], [s * (x + 0.07), s * 0.52],
            [s * (x + 0.07), s * 0.92], [s * x, s * 0.92],
          ], '#7a5230');
        }
        polygon(ctx, [
          [s * 0.16, s * 0.72], [s * 0.85, s * 0.72], [s * 0.85, s * 0.79],
          [s * 0.16, s * 0.79],
        ], '#8a6238');
      });
    case 'fogueira':
      return canvasTexture(kind, (ctx, s) => {
        polygon(ctx, [
          [s * 0.14, s * 0.9], [s * 0.3, s * 0.76], [s * 0.48, s * 0.84],
          [s * 0.66, s * 0.76], [s * 0.86, s * 0.9], [s * 0.8, s * 0.96],
          [s * 0.2, s * 0.96],
        ], '#776f60');
        polygon(ctx, [
          [s * 0.5, s * 0.14], [s * 0.66, s * 0.52], [s * 0.6, s * 0.8],
          [s * 0.4, s * 0.8], [s * 0.34, s * 0.52],
        ], '#ff7a26');
        polygon(ctx, [
          [s * 0.5, s * 0.38], [s * 0.59, s * 0.62], [s * 0.55, s * 0.8],
          [s * 0.45, s * 0.8], [s * 0.41, s * 0.62],
        ], '#ffc95e');
      });
    case 'patio':
      return canvasTexture(kind, (ctx, s) => {
        polygon(ctx, [
          [s * 0.04, s * 0.86], [s * 0.96, s * 0.86], [s * 0.88, s * 0.96],
          [s * 0.12, s * 0.96],
        ], '#9a7d55');
        for (const x of [0.1, 0.86]) {
          polygon(ctx, [
            [s * x, s * 0.86], [s * (x + 0.045), s * 0.86],
            [s * (x + 0.045), s * 0.42], [s * x, s * 0.42],
          ], '#6d4a2c');
        }
        polygon(ctx, [
          [s * 0.1, s * 0.46], [s * 0.9, s * 0.46], [s * 0.9, s * 0.52],
          [s * 0.1, s * 0.52],
        ], '#c9b083');
        for (let i = 0; i < 3; i++) {
          const y = 0.62 + i * 0.09;
          polygon(ctx, [
            [s * 0.28, s * y], [s * 0.72, s * y], [s * 0.72, s * (y + 0.065)],
            [s * 0.28, s * (y + 0.065)],
          ], i % 2 ? '#7a5230' : '#8a6238');
        }
      });
  }
}

const BILLBOARD_VERT = /* glsl */ `
  attribute vec3 instanceOffset;
  attribute vec2 instanceSize;
  attribute vec3 instanceColor;
  attribute vec2 instanceSeedAlpha;
  uniform float uSpherical;
  uniform float uQuality;
  uniform float uFadeNear;
  uniform float uFadeFar;
  varying vec2 vUv;
  varying vec3 vColor;
  varying float vAlpha;
  varying float vDist;
  #include <fog_pars_vertex>
  void main() {
    vUv = uv;
    vColor = instanceColor;
    float seed = instanceSeedAlpha.x;
    // Centro no mundo de verdade (v16): a ilha de destino
    // pré-montada vive deslocada além da névoa; o impostor
    // acompanha o grupo, não fica na origem do referencial.
    vec3 center = (modelMatrix * vec4(instanceOffset, 1.0)).xyz;
    vec3 toCam = cameraPosition - center;
    vDist = length(toCam);
    vec3 viewDir = toCam / max(vDist, 0.001);
    // Cilíndrico (árvore/pedra/estrutura): só gira em Y, o pé
    // continua no chão. Esférico (nuvem): encara a câmera inteira.
    vec3 rightCyl = normalize(vec3(-viewDir.z, 0.0, viewDir.x) + vec3(0.0001));
    vec3 upCyl = vec3(0.0, 1.0, 0.0);
    vec3 rightSph = normalize(cross(vec3(0.0, 1.0, 0.0), viewDir) + vec3(0.0001));
    vec3 upSph = normalize(cross(viewDir, rightSph));
    vec3 right = mix(rightCyl, rightSph, uSpherical);
    vec3 up = mix(upCyl, upSph, uSpherical);
    // Ângulo adaptável da nuvem: de frente (olhando na horizontal)
    // o vapor é denso; de raspão, olhando muito para cima, afina
    // para não virar parede branca sobre a cabeça.
    float elevation = abs(viewDir.y);
    float angleDensity = mix(1.0, 0.45, smoothstep(0.35, 0.92, elevation) * uSpherical);
    // Qualidade = densidade de tufos: semente alta só aparece
    // com qualidade alta, desvanecendo em vez de pipocar.
    float qualityGate = uSpherical > 0.5
      ? 1.0 - smoothstep(uQuality - 0.18, uQuality + 0.08, seed * 1.08)
      : 1.0;
    float fade = uFadeFar > uFadeNear
      ? smoothstep(uFadeNear, uFadeFar, vDist)
      : 1.0;
    // Desvanecimento estocástico por semente: cada objeto entra
    // num ponto próprio da faixa, sem bloco inteiro trocando.
    float seededFade = smoothstep(seed * 0.55, seed * 0.55 + 0.45, fade);
    vAlpha = instanceSeedAlpha.y * angleDensity * qualityGate
      * mix(1.0, seededFade, step(0.5, uFadeFar - uFadeNear));
    vec3 world = center
      + right * position.x * instanceSize.x
      + up * position.y * instanceSize.y;
    vec4 mvPosition = viewMatrix * vec4(world, 1.0);
    gl_Position = projectionMatrix * mvPosition;
    #include <fog_vertex>
  }
`;

const BILLBOARD_FRAG = /* glsl */ `
  uniform sampler2D uMap;
  uniform vec3 uTint;
  uniform float uOpacity;
  uniform float uQuality;
  varying vec2 vUv;
  varying vec3 vColor;
  varying float vAlpha;
  varying float vDist;
  #include <fog_pars_fragment>
  void main() {
    vec4 tex = texture2D(uMap, vUv);
    // Qualidade baixa amacia a borda (some antes); alta segura
    // a silhueta até mais longe.
    float edge = pow(tex.a, mix(1.7, 0.75, clamp(uQuality, 0.0, 1.5) / 1.5));
    float alpha = edge * vAlpha * uOpacity;
    if (alpha < 0.012) discard;
    gl_FragColor = vec4(tex.rgb * vColor * uTint, alpha);
    #include <fog_fragment>
  }
`;

export interface BillboardItem {
  x: number;
  y: number;
  z: number;
  width: number;
  height: number;
  color?: THREE.Color;
  seed?: number;
  alpha?: number;
}

/**
 * Conjunto instanciado de billboards em blocos espaciais: bloco
 * só entra na cena quando alguma parte dele já está na faixa do
 * impostor; perto, quem desenha é o modelo.
 */
export class BillboardInstances {
  readonly group = new THREE.Group();
  private readonly material: THREE.ShaderMaterial;
  private readonly chunks: Array<{
    mesh: THREE.Mesh;
    centerX: number;
    centerZ: number;
    radius: number;
    active: boolean;
  }> = [];
  private readonly alphaAttrs: THREE.InstancedBufferAttribute[] = [];
  private readonly colorAttrs: THREE.InstancedBufferAttribute[] = [];
  private readonly offsetAttrs: THREE.InstancedBufferAttribute[] = [];
  private readonly sizeAttrs: THREE.InstancedBufferAttribute[] = [];
  private readonly slotChunk: number[] = [];
  private readonly slotLocal: number[] = [];
  private fadeNear = 52;
  private fadeFar = 72;
  private lastCamX = Infinity;
  private lastCamZ = Infinity;
  readonly count: number;

  constructor(
    kind: BillboardKind,
    items: readonly BillboardItem[],
    options: {
      name: string;
      spherical?: boolean;
      depthWrite?: boolean;
      renderOrder?: number;
      cellSize?: number;
      /** Quad centrado no ponto (nuvem); padrão é pé no chão. */
      centered?: boolean;
      /** Névoa da cena no impostor; nuvem fica fora (v9). */
      fog?: boolean;
    },
  ) {
    this.count = items.length;
    this.group.name = options.name;
    this.material = new THREE.ShaderMaterial({
      uniforms: THREE.UniformsUtils.merge([
        THREE.UniformsLib.fog,
        {
          uMap: { value: billboardTexture(kind) },
          uTint: { value: new THREE.Color(1, 1, 1) },
          uOpacity: { value: 1 },
          uQuality: { value: 1 },
          uSpherical: { value: options.spherical ? 1 : 0 },
          uFadeNear: { value: this.fadeNear },
          uFadeFar: { value: this.fadeFar },
        },
      ]),
      vertexShader: BILLBOARD_VERT,
      fragmentShader: BILLBOARD_FRAG,
      transparent: true,
      depthWrite: options.depthWrite ?? true,
      fog: options.fog ?? true,
      side: THREE.DoubleSide,
    });
    // UniformsUtils.merge clona: textura volta por referência.
    this.material.uniforms.uMap.value = billboardTexture(kind);

    const cell = options.cellSize ?? 40;
    const byCell = new Map<string, number[]>();
    items.forEach((item, i) => {
      const key = `${Math.floor(item.x / cell)},${Math.floor(item.z / cell)}`;
      const list = byCell.get(key) ?? [];
      list.push(i);
      byCell.set(key, list);
    });
    const quad = new THREE.PlaneGeometry(1, 1);
    if (!options.centered) quad.translate(0, 0.5, 0); // pé no chão: y=0 é a base
    for (const [key, indices] of byCell) {
      const [cx, cz] = key.split(',').map(Number);
      const geo = new THREE.InstancedBufferGeometry();
      geo.index = quad.index;
      geo.setAttribute('position', quad.attributes.position);
      geo.setAttribute('uv', quad.attributes.uv);
      const offsets = new Float32Array(indices.length * 3);
      const sizes = new Float32Array(indices.length * 2);
      const colors = new Float32Array(indices.length * 3);
      const seedAlpha = new Float32Array(indices.length * 2);
      indices.forEach((global, local) => {
        const item = items[global];
        offsets.set([item.x, item.y, item.z], local * 3);
        sizes.set([item.width, item.height], local * 2);
        const color = item.color ?? new THREE.Color(1, 1, 1);
        colors.set([color.r, color.g, color.b], local * 3);
        seedAlpha.set([
          item.seed ?? ((global * 0.618034) % 1),
          item.alpha ?? 1,
        ], local * 2);
        this.slotChunk[global] = this.chunks.length;
        this.slotLocal[global] = local;
      });
      const offsetAttr = new THREE.InstancedBufferAttribute(offsets, 3);
      const seedAlphaAttr = new THREE.InstancedBufferAttribute(seedAlpha, 2);
      geo.setAttribute('instanceOffset', offsetAttr);
      const sizeAttr = new THREE.InstancedBufferAttribute(sizes, 2);
      geo.setAttribute('instanceSize', sizeAttr);
      const colorAttr = new THREE.InstancedBufferAttribute(colors, 3);
      geo.setAttribute('instanceColor', colorAttr);
      geo.setAttribute('instanceSeedAlpha', seedAlphaAttr);
      geo.instanceCount = indices.length;
      const mesh = new THREE.Mesh(geo, this.material);
      mesh.name = options.name;
      mesh.frustumCulled = false;
      mesh.matrixAutoUpdate = false;
      mesh.renderOrder = options.renderOrder ?? 1;
      this.offsetAttrs.push(offsetAttr);
      this.sizeAttrs.push(sizeAttr);
      this.alphaAttrs.push(seedAlphaAttr);
      this.colorAttrs.push(colorAttr);
      this.chunks.push({
        mesh,
        centerX: (cx + 0.5) * cell,
        centerZ: (cz + 0.5) * cell,
        radius: Math.hypot(cell / 2, cell / 2) + 6,
        active: false,
      });
    }
  }

  /** Faixa em que o impostor assume (perto = modelo de verdade). */
  setFade(near: number, far: number, quality: number): void {
    this.fadeNear = near;
    this.fadeFar = Math.max(near + 1, far);
    this.material.uniforms.uFadeNear.value = this.fadeNear;
    this.material.uniforms.uFadeFar.value = this.fadeFar;
    this.material.uniforms.uQuality.value = quality;
    this.lastCamX = Infinity;
    this.lastCamZ = Infinity;
  }

  setTint(color: THREE.Color, opacity: number): void {
    (this.material.uniforms.uTint.value as THREE.Color).copy(color);
    this.material.uniforms.uOpacity.value = opacity;
  }

  /** Estado vivo do objeto (derrubada/esgotada some do impostor). */
  setAlpha(index: number, alpha: number): void {
    const chunk = this.slotChunk[index];
    const attr = this.alphaAttrs[chunk];
    if (!attr) return;
    attr.setY(this.slotLocal[index], alpha);
    attr.needsUpdate = true;
  }

  /** Posição viva (pedra que caiu/rolou leva o impostor junto). */
  setPosition(index: number, x: number, y: number, z: number): void {
    const chunk = this.slotChunk[index];
    const attr = this.offsetAttrs[chunk];
    if (!attr) return;
    attr.setXYZ(this.slotLocal[index], x, y, z);
    attr.needsUpdate = true;
  }

  /** Transformação viva (tufos da nuvem andam/fundem/dispersam). */
  setTransform(
    index: number, x: number, y: number, z: number,
    width: number, height: number, alpha: number,
  ): void {
    const chunk = this.slotChunk[index];
    const offset = this.offsetAttrs[chunk];
    const size = this.sizeAttrs[chunk];
    const seedAlpha = this.alphaAttrs[chunk];
    if (!offset || !size || !seedAlpha) return;
    const local = this.slotLocal[index];
    offset.setXYZ(local, x, y, z);
    size.setXY(local, width, height);
    seedAlpha.setY(local, alpha);
    offset.needsUpdate = true;
    size.needsUpdate = true;
    seedAlpha.needsUpdate = true;
  }

  /** Cor viva por instância (nuvem densa escurece, v9). */
  setColor(index: number, color: THREE.Color): void {
    const attr = this.colorAttrs[this.slotChunk[index]];
    if (!attr) return;
    attr.setXYZ(this.slotLocal[index], color.r, color.g, color.b);
    attr.needsUpdate = true;
  }

  updateVisibility(camPos: THREE.Vector3, force = false): number {
    if (!force
      && Math.hypot(camPos.x - this.lastCamX, camPos.z - this.lastCamZ) < 2) {
      return 0;
    }
    this.lastCamX = camPos.x;
    this.lastCamZ = camPos.z;
    let applied = 0;
    for (const chunk of this.chunks) {
      const dist = Math.hypot(chunk.centerX - camPos.x, chunk.centerZ - camPos.z);
      // Entra se alguma parte do bloco já passa do início da
      // faixa; sai quando o bloco inteiro voltou para perto.
      const wanted = dist + chunk.radius > this.fadeNear;
      if (wanted === chunk.active) continue;
      chunk.active = wanted;
      if (wanted) this.group.add(chunk.mesh);
      else this.group.remove(chunk.mesh);
      applied++;
    }
    return applied;
  }

  activeChunks(): number {
    return this.chunks.filter((c) => c.active).length;
  }

  totalChunks(): number {
    return this.chunks.length;
  }
}

/**
 * Sprite único de estrutura (cabana/naufrágio/abrigo/mesa/pátio):
 * mesmo shader cilíndrico, opacidade pela faixa de distância.
 */
export class BillboardSprite {
  readonly mesh: THREE.Mesh;
  private readonly material: THREE.ShaderMaterial;
  private readonly seedAlpha: THREE.InstancedBufferAttribute;
  private readonly offset: THREE.InstancedBufferAttribute;
  private readonly size: THREE.InstancedBufferAttribute;

  constructor(kind: BillboardKind, item: BillboardItem, name: string) {
    const set = new BillboardInstances(kind, [item], {
      name, depthWrite: true, renderOrder: 1, cellSize: 10000,
    });
    // Reaproveita o conjunto de um item como sprite solto: a
    // faixa é controlada pela opacidade de fora (crossfade).
    set.setFade(0, 0.001, 1);
    this.mesh = set.group.children[0] as THREE.Mesh
      ?? new THREE.Mesh();
    // O conjunto nasce fora da cena; sprite solto entra já.
    set.updateVisibility(new THREE.Vector3(item.x + 100, item.y, item.z), true);
    const child = set.group.children[0] as THREE.Mesh | undefined;
    if (child) this.mesh = child;
    this.material = this.mesh.material as THREE.ShaderMaterial;
    const geo = this.mesh.geometry as THREE.InstancedBufferGeometry;
    this.seedAlpha = geo.attributes.instanceSeedAlpha as THREE.InstancedBufferAttribute;
    this.offset = geo.attributes.instanceOffset as THREE.InstancedBufferAttribute;
    this.size = geo.attributes.instanceSize as THREE.InstancedBufferAttribute;
    this.mesh.name = name;
    this.mesh.frustumCulled = false;
    this.setOpacity(0);
  }

  setOpacity(opacity: number): void {
    this.material.uniforms.uOpacity.value = Math.max(0, Math.min(1, opacity));
    this.mesh.visible = opacity > 0.01;
  }

  setAlpha(alpha: number): void {
    this.seedAlpha.setY(0, alpha);
    this.seedAlpha.needsUpdate = true;
  }

  setPosition(x: number, y: number, z: number): void {
    this.offset.setXYZ(0, x, y, z);
    this.offset.needsUpdate = true;
  }

  setSize(width: number, height: number): void {
    this.size.setXY(0, width, height);
    this.size.needsUpdate = true;
  }

  setQuality(quality: number): void {
    this.material.uniforms.uQuality.value = quality;
  }

  setTint(color: THREE.Color): void {
    (this.material.uniforms.uTint.value as THREE.Color).copy(color);
  }
}

/** Fração do impostor na distância (0 = modelo, 1 = billboard). */
export function impostorFade(
  distance: number,
  fadeNear: number,
  fadeFar: number,
): number {
  if (fadeFar <= fadeNear) return distance >= fadeFar ? 1 : 0;
  const t = Math.min(1, Math.max(0, (distance - fadeNear) / (fadeFar - fadeNear)));
  return t * t * (3 - 2 * t);
}
