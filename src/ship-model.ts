import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import navioUrl from './assets/navio-importado.glb?url';

/**
 * Outro modelo de navio (Camada 7 · v14, pedido do Thiago):
 * importado livre AO LADO do navio anterior, sem excluir o
 * anterior — ele compara no jogo e decide qual deixar. É o
 * terceiro casco do porto (índice 2), opcional de usar, com
 * os mesmos recursos do anterior porque é o mesmo tipo
 * 'navio': convés andável, leme/alavanca/freio/timão, tanque
 * roubável em F, sino/luzes, âncora em G, vela em T, colisão,
 * ondas, fogo e save. Só o visual do casco/cabine/mastro troca;
 * convés, timão, tanque, medidor, válvula e alarme continuam
 * os do jogo, assentados nas mesmas medidas.
 *
 * Fonte: "ship-large" do Pirate Kit 2.1 de Kenney
 * (kenney.nl/assets/pirate-kit), licença CC0 conferida na
 * página do autor e no LICENSE do pacote em 2026-12-27.
 * Enxugado por scripts/enxugar-bichos.py (textura colormap
 * embutida, posição/UV quantizadas): 112.788 bytes,
 * 1.849 triângulos, 6 malhas, sem clipes — a animação é por
 * código, amarrada aos eventos reais: velas desenrolam com o
 * mesmo amount da vela do navio anterior (tecla T), bandeiras
 * ondulam com o vento do clima, e o casco balança nas ondas
 * pelo mesmo referencial de todos os barcos.
 */

export const IMPORTED_SHIP_INDEX = 2;

interface SailNode {
  node: THREE.Object3D;
  baseY: number;
  height: number;
}

export interface ImportedShipVisual {
  group: THREE.Group;
  sails: SailNode[];
  flags: THREE.Object3D[];
  triangles: number;
  /** Opacidade atual do pano (desvanece na vista do leme). */
  sailOpacity: number;
  sailMaterials: THREE.Material[];
}

let cached: THREE.Group | null = null;
let loading: Promise<THREE.Group | null> | null = null;

function loadShip(): Promise<THREE.Group | null> {
  if (cached) return Promise.resolve(cached);
  if (!loading) {
    loading = new GLTFLoader().loadAsync(navioUrl)
      .then((gltf) => {
        cached = gltf.scene;
        return cached;
      })
      .catch(() => null);
  }
  return loading;
}

/**
 * Monta o visual importado escalado para as medidas do navio
 * do jogo (15,2 m de comprimento, convés a 1,23 m): largura
 * quase igual, comprimento esticado até a proa/popa do casco
 * anterior, quilha abaixo da linha d'água. Devolve null se o
 * GLB falhar — quem chama mantém o visual anterior de reserva.
 */
export async function buildImportedShip(): Promise<ImportedShipVisual | null> {
  const scene = await loadShip();
  if (!scene) return null;
  const group = new THREE.Group();
  const model = scene.clone(true);
  // Modelo cru: 4,8 × 9,96 × 13,1 m, origem na quilha, proa +Z.
  model.scale.set(0.96, 1.02, 1.16);
  model.position.y = -0.62;
  let triangles = 0;
  const sails: SailNode[] = [];
  const flags: THREE.Object3D[] = [];
  const sailMaterials: THREE.Material[] = [];
  model.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (mesh.isMesh) {
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      // v15 (defeito do Thiago): no leme sumiam chão, mastros,
      // cabine e outras partes. O modelo é UMA malha só para
      // casco/convés/cabine/mastros: de dentro, o verso das
      // faces era descartado (material de um lado só) e a
      // esfera envolvente podia tirar a malha inteira do
      // quadro. Frente-e-verso + sem culling: parte nenhuma
      // some, de nenhum ângulo — são 6 malhas, custo nulo.
      mesh.frustumCulled = false;
      const isSail = obj.name.startsWith('sail-');
      const list = Array.isArray(mesh.material)
        ? mesh.material : [mesh.material];
      const cloned = list.map((m) => {
        const c = m.clone();
        c.side = THREE.DoubleSide;
        if (isSail) {
          c.transparent = true;
          sailMaterials.push(c);
        }
        return c;
      });
      mesh.material = Array.isArray(mesh.material) ? cloned : cloned[0];
      const geo = mesh.geometry as THREE.BufferGeometry;
      const index = geo.getIndex();
      triangles += (index ? index.count : geo.getAttribute('position').count) / 3;
    }
    if (obj.name.startsWith('sail-')) {
      sails.push({
        node: obj,
        baseY: obj.position.y,
        // Geometria enxugada em 1/16 (raiz escala 16 de volta).
        height: (obj.name === 'sail-a' ? 4.725 : 3.625) / 16,
      });
    }
    if (obj.name.startsWith('flag-')) flags.push(obj);
  });
  group.add(model);
  return { group, sails, flags, triangles, sailOpacity: 1, sailMaterials };
}

/**
 * Animação do navio importado, amarrada ao estado real:
 * amount é o mesmo desenrolar da vela (T) do navio anterior —
 * pano recolhido vira rolo junto à verga, aberto desce cheio
 * e balança com o vento; bandeiras ondulam sempre que há
 * vento, mais forte com ele.
 */
export function updateImportedShip(
  visual: ImportedShipVisual,
  sailAmount: number,
  wind: number,
  time: number,
  helmView = false,
): void {
  const amount = Math.max(0, Math.min(1, sailAmount));
  // v15 (defeito do Thiago): a vela principal desenrolada
  // desce a menos de 1 m do leme, na altura do olho, e tapava
  // a visão inteira de quem pilota. Na vista do leme o pano
  // desvanece (continua lá, translúcido, balançando com o
  // vento); fora do leme volta a ser pano cheio. Quem está no
  // convés ou fora vê a vela normal.
  const targetOpacity = helmView && amount > 0.02 ? 0.2 : 1;
  visual.sailOpacity += (targetOpacity - visual.sailOpacity) * 0.12;
  if (Math.abs(targetOpacity - visual.sailOpacity) < 0.01) {
    visual.sailOpacity = targetOpacity;
  }
  for (const m of visual.sailMaterials) {
    m.opacity = visual.sailOpacity;
    m.depthWrite = visual.sailOpacity > 0.6;
  }
  const scaleY = 0.07 + 0.93 * amount;
  for (const sail of visual.sails) {
    sail.node.scale.y = scaleY;
    // Topo preso na verga: quem desce é a barra de baixo.
    sail.node.position.y = sail.baseY + sail.height * (1 - scaleY);
    sail.node.rotation.x = Math.sin(time * 1.7 + sail.baseY) * 0.02
      * (0.4 + wind) * amount;
  }
  visual.flags.forEach((flag, i) => {
    flag.rotation.y = Math.sin(time * (2.2 + wind * 2.4) + i * 1.7)
      * (0.18 + wind * 0.35);
    flag.rotation.z = Math.cos(time * 1.9 + i) * 0.06 * (0.5 + wind);
  });
}
