import * as THREE from 'three';
import type { ClimateState } from './climate';
import { clamp, makeRng } from './noise';

/**
 * Chuva estrategicamente leve (Camada 5 · v3): gotas são linhas
 * instanciadas por um único LineSegments ao redor do jogador,
 * recicladas em cilindro no shader — custo fixo pequeno, nada de
 * partícula por gota na CPU. Respingos são pontos no chão/água
 * ao redor, reposicionados poucas vezes por segundo. A cortina
 * que limita a visão é a névoa do clima (climate.ts); aqui só
 * mora o que se vê de perto.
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
  varying float vFade;
  void main() {
    float fall = fract(aSeed * 7.31 + uTime * (0.55 + fract(aSeed * 3.7) * 0.35));
    vec3 base = position;
    float angle = aSeed * 39.478;
    float radius = ${RADIUS.toFixed(1)} * sqrt(fract(aSeed * 5.13));
    base.x = cos(angle) * radius;
    base.z = sin(angle) * radius;
    base.y = (1.0 - fall) * ${HEIGHT.toFixed(1)};
    // Inclina com o vento e estica a gota na queda.
    float stretch = position.y;
    base.x += uWind.x * (fall * 1.15 + stretch * 0.22);
    base.z += uWind.y * (fall * 1.15 + stretch * 0.22);
    base.y += stretch * (0.3 + uRain * 0.22);
    vec3 world = uCenter + base;
    vFade = (1.0 - radius / ${RADIUS.toFixed(1)}) * smoothstep(0.0, 0.08, fall);
    gl_Position = projectionMatrix * viewMatrix * vec4(world, 1.0);
  }
`;

const RAIN_FRAG = /* glsl */ `
  uniform float uRain;
  varying float vFade;
  void main() {
    gl_FragColor = vec4(0.78, 0.86, 0.95, uRain * (0.1 + vFade * 0.24));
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
  ): void {
    const rain = clamp(climate.rain, 0, 1);
    this.group.visible = rain > 0.015;
    if (!this.group.visible) return;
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
    this.splashMat.uniforms.uRain.value = rain;
    this.splashTimer -= dt;
    if (this.splashTimer > 0) return;
    this.splashTimer = 0.14;
    const attr = this.splashGeo.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < SPLASH_COUNT; i++) {
      const angle = this.rng() * Math.PI * 2;
      const radius = 18 * Math.sqrt(this.rng());
      const x = focus.x + Math.cos(angle) * radius;
      const z = focus.z + Math.sin(angle) * radius;
      // Respingo no chão de verdade; sobre o mar, na superfície.
      const y = Math.max(0.04, groundHeightAt(x, z) + 0.05);
      attr.setXYZ(i, x, y, z);
    }
    attr.needsUpdate = true;
  }
}
