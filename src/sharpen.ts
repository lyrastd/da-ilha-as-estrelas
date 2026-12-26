import * as THREE from 'three';

/**
 * Filtro de nitidez estilo CAS (Camada 4 · v19).
 *
 * O mundo renderiza direto como sempre, na resolução interna
 * escolhida; o quadro pronto é copiado para uma textura e esta
 * passada de tela cheia realça só a borda na ampliação, amenizando
 * o embaço sem renderizar o mundo maior. Copiar o quadro pronto
 * preserva exatamente tone mapping, cor do céu/oceano e antialias
 * do render direto — o filtro só mexe na borda. HUD, mochila e
 * livro são DOM por cima do canvas e não passam pelo filtro.
 *
 * A conta é adaptativa como no CAS: o peso cai onde o contraste
 * local já é alto e o resultado fica preso entre o menor e o maior
 * vizinho, para não criar halo claro/escuro ao redor das bordas.
 * Intensidade zero nem entra: nenhuma cópia, nenhuma passada.
 */
export class SharpenPass {
  private texture: THREE.FramebufferTexture;
  private readonly scene = new THREE.Scene();
  private readonly camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  private readonly material: THREE.ShaderMaterial;
  private readonly size = new THREE.Vector2(1, 1);
  private readonly bufferSize = new THREE.Vector2();
  /** Triângulos/chamadas da cena (antes da passada apagar o contador). */
  readonly lastSceneStats = { triangles: 0, calls: 0 };

  constructor() {
    this.texture = SharpenPass.makeTexture(1, 1);

    this.material = new THREE.ShaderMaterial({
      depthTest: false,
      depthWrite: false,
      toneMapped: false,
      uniforms: {
        tDiffuse: { value: this.texture },
        texelSize: { value: new THREE.Vector2(1, 1) },
        intensity: { value: 0 },
      },
      vertexShader: /* glsl */ `
        varying vec2 vUv;
        void main() {
          vUv = position.xy * 0.5 + 0.5;
          gl_Position = vec4(position.xy, 0.0, 1.0);
        }
      `,
      fragmentShader: /* glsl */ `
        uniform sampler2D tDiffuse;
        uniform vec2 texelSize;
        uniform float intensity;
        varying vec2 vUv;

        void main() {
          vec2 uv = vUv;
          vec3 e = texture2D(tDiffuse, uv).rgb;
          vec3 b = texture2D(tDiffuse, uv + vec2(0.0, -texelSize.y)).rgb;
          vec3 d = texture2D(tDiffuse, uv + vec2(-texelSize.x, 0.0)).rgb;
          vec3 f = texture2D(tDiffuse, uv + vec2(texelSize.x, 0.0)).rgb;
          vec3 h = texture2D(tDiffuse, uv + vec2(0.0, texelSize.y)).rgb;
          vec3 a = texture2D(tDiffuse, uv + vec2(-texelSize.x, -texelSize.y)).rgb;
          vec3 c = texture2D(tDiffuse, uv + vec2(texelSize.x, -texelSize.y)).rgb;
          vec3 g = texture2D(tDiffuse, uv + vec2(-texelSize.x, texelSize.y)).rgb;
          vec3 i = texture2D(tDiffuse, uv + vec2(texelSize.x, texelSize.y)).rgb;

          // Janela local do CAS: menor/maior entre centro, cruz e
          // diagonais. O peso adaptativo some onde já há contraste
          // forte; o clamp final impede halo além dos vizinhos.
          vec3 mn = min(e, min(min(b, d), min(f, h)));
          mn = min(mn, min(min(a, c), min(g, i)));
          vec3 mx = max(e, max(max(b, d), max(f, h)));
          mx = max(mx, max(max(a, c), max(g, i)));
          vec3 amp = sqrt(clamp(
            min(mn, 2.0 - mx) / max(mx, vec3(1e-5)), 0.0, 1.0
          ));
          // Pico do CAS: -1/5 no máximo. A intensidade do menu
          // escala esse pico; 0 desliga sem trocar o caminho.
          vec3 w = -amp * (0.2 * intensity);
          vec3 sharpened = ((b + d + f + h) * w + e) / (1.0 + 4.0 * w);
          gl_FragColor = vec4(clamp(sharpened, mn, mx), 1.0);
        }
      `,
    });

    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute([
      -1, -1, 0,
      3, -1, 0,
      -1, 3, 0,
    ], 3));
    const triangle = new THREE.Mesh(geometry, this.material);
    triangle.frustumCulled = false;
    this.scene.add(triangle);
  }

  private static makeTexture(
    width: number, height: number,
  ): THREE.FramebufferTexture {
    const texture = new THREE.FramebufferTexture(width, height);
    texture.minFilter = THREE.LinearFilter;
    texture.magFilter = THREE.LinearFilter;
    texture.generateMipmaps = false;
    texture.colorSpace = THREE.NoColorSpace;
    return texture;
  }

  /**
   * Acompanha o tamanho real do buffer de desenho (resolução
   * interna). Trocar só `image.width/height` + needsUpdate NÃO
   * realoca a textura na GPU (texStorage é imutável e o Three só
   * aloca na primeira subida): a cópia do quadro menor caía no
   * canto inferior esquerdo da textura antiga e o resto da margem
   * ficava congelado, empilhando retângulos a cada degrau que
   * descia (defeito v19/v20 relatado pelo Thiago). Textura nova
   * no tamanho certo, antiga descartada.
   */
  setSize(width: number, height: number): void {
    const w = Math.max(1, Math.floor(width));
    const h = Math.max(1, Math.floor(height));
    if (w === this.size.x && h === this.size.y) return;
    this.size.set(w, h);
    const old = this.texture;
    this.texture = SharpenPass.makeTexture(w, h);
    this.material.uniforms.tDiffuse.value = this.texture;
    old.dispose();
    (this.material.uniforms.texelSize.value as THREE.Vector2)
      .set(1 / w, 1 / h);
  }

  /**
   * Desenha o mundo. Intensidade zero (ou quase) usa só o render
   * direto de sempre: nenhuma cópia, nenhuma passada, nenhum custo.
   */
  render(
    renderer: THREE.WebGLRenderer,
    scene: THREE.Scene,
    camera: THREE.Camera,
    intensity: number,
  ): void {
    renderer.setRenderTarget(null);
    // Viewport sempre no buffer inteiro: nenhuma passada herda
    // recorte de degrau anterior nem deixa margem sem redesenhar.
    const buffer = renderer.getDrawingBufferSize(this.bufferSize);
    if (buffer.x !== this.size.x || buffer.y !== this.size.y) {
      this.setSize(buffer.x, buffer.y);
    }
    renderer.setViewport(0, 0, buffer.x / renderer.getPixelRatio(),
      buffer.y / renderer.getPixelRatio());
    renderer.setScissorTest(false);
    renderer.render(scene, camera);
    this.lastSceneStats.triangles = renderer.info.render.triangles;
    this.lastSceneStats.calls = renderer.info.render.calls;
    if (!(intensity > 0.001)) return;
    this.material.uniforms.intensity.value =
      Math.min(1, Math.max(0, intensity));
    renderer.copyFramebufferToTexture(this.texture);
    renderer.render(this.scene, this.camera);
  }
}
