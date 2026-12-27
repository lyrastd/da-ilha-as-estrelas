/**
 * Barra de segurar (Camada 6 · v7) — lógica pura.
 *
 * Pedido do Thiago: em vez de células com todas as ferramentas,
 * poucos espaços estilo Minecraft para arrastar itens ou
 * ferramentas e segurar na mão — inclusive pedra, para a
 * fricção da fogueira. Cinco espaços; o scroll cicla os
 * espaços (e a mão vazia, índice -1, continua no ciclo).
 * A mochila guarda tudo; a barra é só o que está à mão.
 */

import type { ItemId } from './items';

export const HOTBAR_SLOTS = 5;

/** Um espaço da barra: ferramenta construída, item empilhável ou vazio. */
export type HotbarEntry =
  | { kind: 'tool'; id: string }
  | { kind: 'item'; id: ItemId }
  | null;

export function emptyHotbar(): HotbarEntry[] {
  return Array.from({ length: HOTBAR_SLOTS }, () => null);
}

function sameEntry(a: HotbarEntry, b: HotbarEntry): boolean {
  if (a === null || b === null) return a === b;
  // Concha cheia/vazia e recipiente cheio/vazio são o mesmo
  // recipiente na mão (Camada 7).
  const norm = (e: Exclude<HotbarEntry, null>): string =>
    e.kind === 'item' && e.id === 'concha_agua' ? 'item:concha'
      : e.kind === 'item' && e.id === 'combustivel' ? 'item:recipiente'
        : `${e.kind}:${e.id}`;
  return norm(a) === norm(b);
}

/**
 * Normaliza a barra vinda do save: tamanho fixo, sem duplicata,
 * sem ferramenta que não existe mais nem item desconhecido.
 * Concha com água vira a entrada da concha-recipiente.
 */
export function normalizeHotbar(
  raw: unknown,
  toolIds: ReadonlySet<string>,
  itemIds: ReadonlySet<string>,
): HotbarEntry[] {
  const slots = emptyHotbar();
  if (!Array.isArray(raw)) return slots;
  const seen = new Set<string>();
  for (let i = 0; i < Math.min(raw.length, HOTBAR_SLOTS); i++) {
    const entry = raw[i] as { kind?: unknown; id?: unknown } | null;
    if (!entry || typeof entry.id !== 'string') continue;
    let normalized: HotbarEntry = null;
    if (entry.kind === 'tool' && toolIds.has(entry.id)) {
      normalized = { kind: 'tool', id: entry.id };
    } else if (entry.kind === 'item' && itemIds.has(entry.id)) {
      normalized = {
        kind: 'item',
        id: (entry.id === 'concha_agua' ? 'concha'
          : entry.id === 'combustivel' ? 'recipiente' : entry.id) as ItemId,
      };
    }
    if (!normalized) continue;
    const key = `${normalized.kind}:${normalized.id}`;
    if (seen.has(key)) continue;
    seen.add(key);
    slots[i] = normalized;
  }
  return slots;
}

/**
 * Coloca uma entrada num espaço (arrastar da mochila): se ela já
 * estava em outro espaço, os dois trocam de lugar — arrastar
 * nunca duplica nem apaga o que estava no destino sem destino.
 */
export function placeHotbarEntry(
  slots: readonly HotbarEntry[],
  index: number,
  entry: Exclude<HotbarEntry, null>,
): HotbarEntry[] {
  const next = [...slots];
  while (next.length < HOTBAR_SLOTS) next.push(null);
  const at = Math.max(0, Math.min(HOTBAR_SLOTS - 1, Math.floor(index)));
  const normalized: HotbarEntry = entry.kind === 'item' && entry.id === 'concha_agua'
    ? { kind: 'item', id: 'concha' }
    : entry.kind === 'item' && entry.id === 'combustivel'
      ? { kind: 'item', id: 'recipiente' }
      : entry;
  const existing = next.findIndex((slot) => sameEntry(slot, normalized));
  if (existing >= 0 && existing !== at) {
    next[existing] = next[at];
  }
  next[at] = normalized;
  return next;
}

/** Índice do espaço onde a entrada mora, ou -1. */
export function hotbarIndexOf(
  slots: readonly HotbarEntry[],
  entry: Exclude<HotbarEntry, null>,
): number {
  return slots.findIndex((slot) => sameEntry(slot, entry));
}

/**
 * Scroll: cicla mão vazia (-1) e os cinco espaços em roda.
 * Direção +1 = rolar para baixo, -1 = para cima.
 */
export function nextHotbarIndex(current: number, direction: 1 | -1): number {
  const cycle = HOTBAR_SLOTS + 1; // mão vazia + espaços
  const from = Math.max(-1, Math.min(HOTBAR_SLOTS - 1, Math.floor(current))) + 1;
  return ((from + direction + cycle) % cycle) - 1;
}

/**
 * Migração do save antigo (sem barra): semeia os primeiros
 * espaços com as ferramentas que já existiam e a concha, e
 * seleciona o que estava na mão — nada some da mão ao atualizar.
 */
export function seedHotbar(
  toolIds: readonly string[],
  hasShell: boolean,
  equippedId: string | null,
  shellEquipped: boolean,
): { slots: HotbarEntry[]; index: number } {
  const slots = emptyHotbar();
  const entries: HotbarEntry[] = toolIds.map((id) => ({ kind: 'tool', id }));
  if (hasShell) entries.push({ kind: 'item', id: 'concha' });
  // O que estava na mão entra primeiro, para nunca ficar fora.
  const held: HotbarEntry = shellEquipped
    ? { kind: 'item', id: 'concha' }
    : equippedId ? { kind: 'tool', id: equippedId } : null;
  if (held) {
    const at = entries.findIndex((entry) => sameEntry(entry, held));
    if (at > 0) entries.unshift(entries.splice(at, 1)[0]);
    else if (at < 0) entries.unshift(held);
  }
  for (let i = 0; i < Math.min(entries.length, HOTBAR_SLOTS); i++) {
    slots[i] = entries[i];
  }
  const index = held ? hotbarIndexOf(slots, held) : -1;
  return { slots, index };
}
