/**
 * Grade espacial simples (v25): com a ilha triplicada, varrer
 * árvores/pedras/fontes/colisores inteiros a cada quadro ou a
 * cada candidato de sorteio vira custo quadrático. A grade
 * guarda referências por célula e consulta só a vizinhança do
 * raio pedido, sem alocar lista nova no caminho quente.
 */
export class PointGrid<T extends { x: number; z: number }> {
  private readonly cells = new Map<number, T[]>();

  constructor(
    items: readonly T[],
    private readonly cellSize = 8,
  ) {
    for (const item of items) this.insert(item);
  }

  /** Insere um item (grade incremental de sorteio/construção). */
  insert(item: T): void {
    const key = this.key(item.x, item.z);
    const list = this.cells.get(key);
    if (list) list.push(item);
    else this.cells.set(key, [item]);
  }

  private key(x: number, z: number): number {
    const ix = Math.floor(x / this.cellSize) + 512;
    const iz = Math.floor(z / this.cellSize) + 512;
    return ix * 2048 + iz;
  }

  /** Visita itens cujas células cruzam o disco (x,z,radius). */
  forEachNear(
    x: number,
    z: number,
    radius: number,
    visit: (item: T) => void,
  ): void {
    const minX = Math.floor((x - radius) / this.cellSize);
    const maxX = Math.floor((x + radius) / this.cellSize);
    const minZ = Math.floor((z - radius) / this.cellSize);
    const maxZ = Math.floor((z + radius) / this.cellSize);
    for (let ix = minX; ix <= maxX; ix++) {
      for (let iz = minZ; iz <= maxZ; iz++) {
        const list = this.cells.get((ix + 512) * 2048 + iz + 512);
        if (!list) continue;
        for (const item of list) visit(item);
      }
    }
  }

  /** Algum item perto satisfaz o teste? Para no primeiro. */
  someNear(
    x: number,
    z: number,
    radius: number,
    test: (item: T) => boolean,
  ): boolean {
    const minX = Math.floor((x - radius) / this.cellSize);
    const maxX = Math.floor((x + radius) / this.cellSize);
    const minZ = Math.floor((z - radius) / this.cellSize);
    const maxZ = Math.floor((z + radius) / this.cellSize);
    for (let ix = minX; ix <= maxX; ix++) {
      for (let iz = minZ; iz <= maxZ; iz++) {
        const list = this.cells.get((ix + 512) * 2048 + iz + 512);
        if (!list) continue;
        for (const item of list) if (test(item)) return true;
      }
    }
    return false;
  }
}

/**
 * Grade em cache por identidade do array: listas estáticas do
 * mundo (árvores, pedras) ganham grade uma vez, sem mudar a
 * assinatura de quem já recebia o array.
 */
const gridCache = new WeakMap<object, PointGrid<{ x: number; z: number }>>();

export function cachedGrid<T extends { x: number; z: number }>(
  items: readonly T[],
  cellSize = 8,
): PointGrid<T> {
  let grid = gridCache.get(items as object);
  if (!grid) {
    grid = new PointGrid(items, cellSize);
    gridCache.set(items as object, grid);
  }
  return grid as PointGrid<T>;
}
