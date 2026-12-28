import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';

import loungeSofaUrl from './assets/mobilia-loungeSofa.glb?url';
import loungeChairUrl from './assets/mobilia-loungeChair.glb?url';
import tableCoffeeUrl from './assets/mobilia-tableCoffee.glb?url';
import bookcaseOpenUrl from './assets/mobilia-bookcaseOpen.glb?url';
import bookcaseClosedUrl from './assets/mobilia-bookcaseClosed.glb?url';
import lampRoundFloorUrl from './assets/mobilia-lampRoundFloor.glb?url';
import rugRectangleUrl from './assets/mobilia-rugRectangle.glb?url';
import rugRoundUrl from './assets/mobilia-rugRound.glb?url';
import pottedPlantUrl from './assets/mobilia-pottedPlant.glb?url';
import coatRackStandingUrl from './assets/mobilia-coatRackStanding.glb?url';
import tableUrl from './assets/mobilia-table.glb?url';
import chairUrl from './assets/mobilia-chair.glb?url';
import kitchenCabinetUrl from './assets/mobilia-kitchenCabinet.glb?url';
import kitchenCabinetDrawerUrl from './assets/mobilia-kitchenCabinetDrawer.glb?url';
import kitchenSinkUrl from './assets/mobilia-kitchenSink.glb?url';
import kitchenStoveUrl from './assets/mobilia-kitchenStove.glb?url';
import kitchenFridgeUrl from './assets/mobilia-kitchenFridge.glb?url';
import kitchenBarUrl from './assets/mobilia-kitchenBar.glb?url';
import stoolBarUrl from './assets/mobilia-stoolBar.glb?url';
import bedDoubleUrl from './assets/mobilia-bedDouble.glb?url';
import bedSingleUrl from './assets/mobilia-bedSingle.glb?url';
import cabinetBedDrawerTableUrl from './assets/mobilia-cabinetBedDrawerTable.glb?url';
import deskUrl from './assets/mobilia-desk.glb?url';
import sideTableUrl from './assets/mobilia-sideTable.glb?url';
import bathtubUrl from './assets/mobilia-bathtub.glb?url';
import toiletUrl from './assets/mobilia-toilet.glb?url';
import bathroomSinkSquareUrl from './assets/mobilia-bathroomSinkSquare.glb?url';
import bathroomCabinetUrl from './assets/mobilia-bathroomCabinet.glb?url';
import booksUrl from './assets/mobilia-books.glb?url';
import lampSquareTableUrl from './assets/mobilia-lampSquareTable.glb?url';

/**
 * Mobília individual das casas da vila (Camada 7 · v27,
 * desenho do Thiago: casas maiores com mais cômodos
 * acessíveis e NÃO mobiliadas na casca; a mobília entra
 * peça a peça, de outros modelos).
 *
 * Fonte: Furniture Kit 2.0 de Kenney
 * (kenney.nl/assets/furniture-kit), licença CC0 conferida na
 * página do autor e no License.txt do pacote em 2026-12-27.
 * Trinta peças enxugadas por scripts/enxugar-mobilia.py
 * (228.124 bytes no total, sem textura — o kit usa cor de
 * material). O kit nasce em meia escala (cadeira de 0,47 m):
 * a escala 2 devolve o porte real ao lado do morador, e a
 * origem de canto de cada modelo é recentrada na base, para
 * a planta de world.ts (villageFurniture) mandar na posição.
 * Se um GLB falhar, a peça simplesmente não nasce — a casa
 * continua entrável e os cômodos, acessíveis.
 */

const URLS: Record<string, string> = {
  loungeSofa: loungeSofaUrl,
  loungeChair: loungeChairUrl,
  tableCoffee: tableCoffeeUrl,
  bookcaseOpen: bookcaseOpenUrl,
  bookcaseClosed: bookcaseClosedUrl,
  lampRoundFloor: lampRoundFloorUrl,
  rugRectangle: rugRectangleUrl,
  rugRound: rugRoundUrl,
  pottedPlant: pottedPlantUrl,
  coatRackStanding: coatRackStandingUrl,
  table: tableUrl,
  chair: chairUrl,
  kitchenCabinet: kitchenCabinetUrl,
  kitchenCabinetDrawer: kitchenCabinetDrawerUrl,
  kitchenSink: kitchenSinkUrl,
  kitchenStove: kitchenStoveUrl,
  kitchenFridge: kitchenFridgeUrl,
  kitchenBar: kitchenBarUrl,
  stoolBar: stoolBarUrl,
  bedDouble: bedDoubleUrl,
  bedSingle: bedSingleUrl,
  cabinetBedDrawerTable: cabinetBedDrawerTableUrl,
  desk: deskUrl,
  sideTable: sideTableUrl,
  bathtub: bathtubUrl,
  toilet: toiletUrl,
  bathroomSinkSquare: bathroomSinkSquareUrl,
  bathroomCabinet: bathroomCabinetUrl,
  books: booksUrl,
  lampSquareTable: lampSquareTableUrl,
};

export const FURNITURE_MODEL_NAMES = Object.keys(URLS);

const templates = new Map<string, THREE.Group>();
let loadPromise: Promise<number> | null = null;

/** Carrega os moldes uma vez; devolve quantas peças vieram. */
export function loadFurnitureModels(): Promise<number> {
  if (!loadPromise) {
    const loader = new GLTFLoader();
    loadPromise = Promise.all(
      Object.entries(URLS).map(async ([name, url]) => {
        try {
          const gltf = await loader.loadAsync(url);
          const scene = gltf.scene;
          // Recentra na base: centro da planta em (0,0), pé em y=0.
          const box = new THREE.Box3().setFromObject(scene);
          const center = box.getCenter(new THREE.Vector3());
          const wrap = new THREE.Group();
          scene.position.set(-center.x, -box.min.y, -center.z);
          wrap.add(scene);
          wrap.traverse((obj) => {
            if (obj instanceof THREE.Mesh) {
              obj.castShadow = true;
              obj.receiveShadow = true;
            }
          });
          templates.set(name, wrap);
        } catch {
          // Peça que falhar não nasce; a casa segue entrável.
        }
      }),
    ).then(() => templates.size);
  }
  return loadPromise;
}

/**
 * Uma peça individual pronta para pôr no cômodo, já na escala
 * pedida (2 = porte real do kit), ou null se o molde não veio.
 */
export function buildFurniturePiece(
  model: string, modelScale = 2,
): THREE.Group | null {
  const template = templates.get(model);
  if (!template) return null;
  const piece = template.clone(true);
  piece.scale.setScalar(modelScale);
  piece.name = `mobilia-${model}`;
  return piece;
}
