import * as THREE from 'three';
import {
  rainCoverageAt, type ClimateState, type RainCell,
} from './climate';
import { clamp, makeRng } from './noise';

/**
 * Chuva estrategicamente leve (Camada 5 · v3/v9): gotas são linhas
 * instanciadas por um único LineSegments ao redor do jogador,
 * recicladas em cilindro no shader — custo fixo pequeno, nada de
 * partícula por gota na CPU. Respingos são pontos no chão/água
 * ao redor, reposicionados poucas vezes por segundo. v9: gota
 * e respingo só existem sob célula de nuvem densa — a máscara
 * da célula corta no shader (gota) e na amostragem (respingo),
 * então entrar/sair da chuva andando tem borda de verdade.
 * A cortina distante mora em sky.ts; aqui, o que se vê de perto.
 */
const DROP_COUNT = 720;
const SPLASH_COUNT = 170;
const RADIUS = 27;
const HEIGHT = 24;

const RAIN_VERT = /* glsl */ `
  attribute float aSeed;
  uniform float uTime;
  uniform vec3 uCenter;
  uniform vec2 uWind;
  uniform float uRain;
  uniform vec4 uCells[12];
  varying float vFade;
  varying float vCover;
  void main() {
    vec3 base = position;
    float angle = aSeed * 39.478;
    float radius = ${RADIUS.toFixed(1)} * sqrt(fract(aSeed * 5.13));
    // Paralaxe: gota perto cai mais rápido que a velocidade
    // base, longe mais devagar — mesma fórmula de
    // rainParallaxSpeed (climate.ts) pelo raio da gota:
    // 0 m → 1,60×, ~10 m → 0,98×, 27 m → 0,69×. O raio é fixo
    // por semente, então a fase não pula ao andar.
    float parallax = 0.14 + 1.46 / pow(1.0 + radius / 7.0, 0.62);
    float fall = fract(aSeed * 7.31
      + uTime * (0.55 + fract(aSeed * 3.7) * 0.35) * parallax);
    base.x = cos(angle) * radius;
    base.z = sin(angle) * radius;
    base.y = (1.0 - fall) * ${HEIGHT.toFixed(1)};
    // Inclina com o vento e estica a gota na queda.
    float stretch = position.y;
    base.x += uWind.x * (fall * 1.15 + stretch * 0.22);
    base.z += uWind.y * (fall * 1.15 + stretch * 0.22);
    // Gota perto também estica um pouco mais (risco rápido).
    base.y += stretch * (0.3 + uRain * 0.22) * (0.7 + 0.3 * parallax);
    vec3 world = uCenter + base;
    // Máscara da célula (v9): fora da nuvem densa, sem gota.
    // Células sobrepostas acumulam com retorno decrescente,
    // igual a rainCoverageAt: sob acúmulo de nuvens densas a
    // chuva aperta; nuvem isolada fica fraca (a intensidade
    // da célula já vem lida do acúmulo em sky.ts).
    float dry = 1.0;
    for (int i = 0; i < 12; i++) {
      vec4 cell = uCells[i];
      if (cell.w <= 0.01) continue;
      float dist = distance(world.xz, cell.xy);
      float edge = 1.0 - smoothstep(cell.z * 0.72, cell.z, dist);
      dry *= 1.0 - clamp(cell.w, 0.0, 1.0) * edge;
    }
    vCover = 1.0 - dry;
    vFade = (1.0 - radius / ${RADIUS.toFixed(1)}) * smoothstep(0.0, 0.08, fall);
    gl_Position = projectionMatrix * viewMatrix * vec4(world, 1.0);
  }
`;

const RAIN_FRAG = /* glsl */ `
  varying float vFade;
  varying float vCover;
  void main() {
    // A cobertura da célula manda no alfa (Camada 6 · v2):
    // gota fora da nuvem densa não aparece, mesmo com a frente
    // ativa — entrar e sair da chuva andando tem borda real.
    float alpha = vCover * (0.1 + vFade * 0.24);
    if (alpha < 0.004) discard;
    gl_FragColor = vec4(0.78, 0.86, 0.95, alpha);
  }
`;

const SPLASH_VERT = /* glsl */ `
  attribute float aSeed;
  uniform float uTime;
  uniform float uRain;
  varying float vLife;
  void main() {
    vLife = fract(aSeed * 9.17 + uTime * (1.4 + fract(aSeed * 4.3)));
    vec4 mv = modelViewMatrix * vec4(position, 1.0);
    gl_PointSize = (2.0 + vLife * 7.0) * uRain * (18.0 / max(1.0, -mv.z));
    gl_Position = projectionMatrix * mv;
  }
`;

const SPLASH_FRAG = /* glsl */ `
  uniform float uRain;
  varying float vLife;
  void main() {
    vec2 p = gl_PointCoord - 0.5;
    float ring = smoothstep(0.5, 0.34, length(p))
      * smoothstep(0.08, 0.3, length(p));
    gl_FragColor = vec4(0.82, 0.9, 0.97, ring * (1.0 - vLife) * uRain * 0.55);
  }
`;

export class WeatherVisual {
  readonly group = new THREE.Group();
  private rainMat: THREE.ShaderMaterial;
  private splashMat: THREE.ShaderMaterial;
  private splashGeo: THREE.BufferGeometry;
  private splashTimer = 0;
  private rng = makeRng(20261226);

  constructor() {
    this.group.name = 'clima-chuva';
    const positions = new Float32Array(DROP_COUNT * 2 * 3);
    const seeds = new Float32Array(DROP_COUNT * 2);
    for (let i = 0; i < DROP_COUNT; i++) {
      const seed = this.rng();
      seeds[i * 2] = seed;
      seeds[i * 2 + 1] = seed;
      positions[i * 6 + 1] = 0;
      positions[i * 6 + 4] = 1;
    }
    const rainGeo = new THREE.BufferGeometry();
    rainGeo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    rainGeo.setAttribute('aSeed', new THREE.BufferAttribute(seeds, 1));
    rainGeo.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 60);
    this.rainMat = new THREE.ShaderMaterial({
      vertexShader: RAIN_VERT,
      fragmentShader: RAIN_FRAG,
      uniforms: {
        uTime: { value: 0 },
        uCenter: { value: new THREE.Vector3() },
        uWind: { value: new THREE.Vector2() },
        uRain: { value: 0 },
        uCells: {
          value: Array.from(
            { length: 12 }, () => new THREE.Vector4(0, 0, 1, 0),
          ),
        },
      },
      transparent: true,
      depthWrite: false,
    });
    const rain = new THREE.LineSegments(rainGeo, this.rainMat);
    rain.name = 'chuva-gotas';
    rain.frustumCulled = false;
    rain.renderOrder = 8;
    this.group.add(rain);

    const splashPos = new Float32Array(SPLASH_COUNT * 3);
    const splashSeeds = new Float32Array(SPLASH_COUNT);
    for (let i = 0; i < SPLASH_COUNT; i++) splashSeeds[i] = this.rng();
    this.splashGeo = new THREE.BufferGeometry();
    this.splashGeo.setAttribute(
      'position', new THREE.BufferAttribute(splashPos, 3),
    );
    this.splashGeo.setAttribute(
      'aSeed', new THREE.BufferAttribute(splashSeeds, 1),
    );
    this.splashGeo.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 80);
    this.splashMat = new THREE.ShaderMaterial({
      vertexShader: SPLASH_VERT,
      fragmentShader: SPLASH_FRAG,
      uniforms: { uTime: { value: 0 }, uRain: { value: 0 } },
      transparent: true,
      depthWrite: false,
    });
    const splashes = new THREE.Points(this.splashGeo, this.splashMat);
    splashes.name = 'chuva-respingos';
    splashes.frustumCulled = false;
    splashes.renderOrder = 7;
    this.group.add(splashes);
    this.group.visible = false;
  }

  update(
    dt: number,
    elapsed: number,
    climate: ClimateState,
    focus: THREE.Vector3,
    groundHeightAt: (x: number, z: number) => number,
    cells: readonly RainCell[] = [],
  ): void {
    // Chuva local (v9): potencial da frente × cobertura da
    // célula aqui — fora da nuvem densa, não cai nada.
    const local = rainCoverageAt(cells, focus.x, focus.z);
    const nearCells = cells
      .filter((cell) => cell.intensity > 0.01
        && Math.hypot(cell.x - focus.x, cell.z - focus.z)
          < cell.radius + RADIUS)
      .sort((a, b) => b.intensity - a.intensity)
      .slice(0, 12);
    const rain = Math.max(
      local,
      ...nearCells.map((cell) => cell.intensity
        * clamp(1 - Math.max(0,
          Math.hypot(cell.x - focus.x, cell.z - focus.z)
          - cell.radius) / RADIUS, 0, 1)),
      0,
    );
    this.group.visible = rain > 0.015 && nearCells.length > 0;
    if (!this.group.visible) return;
    const cellUniforms = this.rainMat.uniforms.uCells
      .value as THREE.Vector4[];
    cellUniforms.forEach((uniform, i) => {
      const cell = nearCells[i];
      if (cell) uniform.set(cell.x, cell.z, cell.radius, cell.intensity);
      else uniform.set(0, 0, 1, 0);
    });
    this.rainMat.uniforms.uTime.value = elapsed;
    this.rainMat.uniforms.uRain.value = rain;
    (this.rainMat.uniforms.uCenter.value as THREE.Vector3).set(
      focus.x, Math.max(0, focus.y - 2), focus.z,
    );
    (this.rainMat.uniforms.uWind.value as THREE.Vector2).set(
      Math.cos(climate.windAngle) * climate.wind * 2.4,
      Math.sin(climate.windAngle) * climate.wind * 2.4,
    );
    this.splashMat.uniforms.uTime.value = elapsed;
    this.splashMat.uniforms.uRain.value = Math.max(local, rain * 0.6);
    this.splashTimer -= dt;
    if (this.splashTimer > 0) return;
    this.splashTimer = 0.14;
    const attr = this.splashGeo.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < SPLASH_COUNT; i++) {
      const angle = this.rng() * Math.PI * 2;
      const radius = 18 * Math.sqrt(this.rng());
      const x = focus.x + Math.cos(angle) * radius;
      const z = focus.z + Math.sin(angle) * radius;
      // Respingo só sob a cortina (v9); fora, some do chão.
      if (rainCoverageAt(cells, x, z) < 0.08) {
        attr.setXYZ(i, x, -10, z);
        continue;
      }
      // Respingo no chão de verdade; sobre o mar, na superfície.
      const y = Math.max(0.04, groundHeightAt(x, z) + 0.05);
      attr.setXYZ(i, x, y, z);
    }
    attr.needsUpdate = true;
  }
}
