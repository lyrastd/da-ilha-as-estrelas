import * as THREE from 'three';

/**
 * Mescla geometrias simples (posição/normal/uv) numa só, para vários
 * volumes low poly virarem um único mesh/instância sem custo extra.
 */
export function mergeGeometries(geos: THREE.BufferGeometry[]): THREE.BufferGeometry {
  const parts = geos.map((g) => (g.index ? g.toNonIndexed() : g));
  let total = 0;
  for (const p of parts) total += (p.attributes.position as THREE.BufferAttribute).count;

  const position = new Float32Array(total * 3);
  const normal = new Float32Array(total * 3);
  const uv = new Float32Array(total * 2);
  const color = new Float32Array(total * 3).fill(1);
  let offset = 0;
  for (const p of parts) {
    const pos = p.attributes.position as THREE.BufferAttribute;
    const nor = p.attributes.normal as THREE.BufferAttribute;
    const uvs = p.attributes.uv as THREE.BufferAttribute | undefined;
    const cols = p.attributes.color as THREE.BufferAttribute | undefined;
    position.set(pos.array as Float32Array, offset * 3);
    normal.set(nor.array as Float32Array, offset * 3);
    if (uvs) uv.set(uvs.array as Float32Array, offset * 2);
    if (cols) color.set(cols.array as Float32Array, offset * 3);
    offset += pos.count;
  }

  const merged = new THREE.BufferGeometry();
  merged.setAttribute('position', new THREE.BufferAttribute(position, 3));
  merged.setAttribute('normal', new THREE.BufferAttribute(normal, 3));
  merged.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  merged.setAttribute('color', new THREE.BufferAttribute(color, 3));
  for (const g of geos) g.dispose();
  for (const p of parts) p.dispose();
  return merged;
}
