/**
 * Camada 3 — lógica pura de itens, construção e reaproveitamento.
 *
 * Nada aqui depende de Three.js ou DOM: é a regra do jogo isolada,
 * testável em Node. Princípios do Thiago:
 * - Descoberta por experimento livre: a construção avalia PROPRIEDADES
 *   físicas (fio, cabo, amarra, combustível, estrutura), não uma lista
 *   aberta de receitas. Combinação inválida não consome nada e NÃO dá
 *   dica do que falta (regra do Thiago): só "Não deu certo." — a
 *   descoberta é por experimento e pelo livro.
 * - Item criado guarda suas PARTES (papel + material + origem).
 *   Desmontar devolve as partes ao inventário: o cabo do machado pode
 *   virar cabo da adaga. Nada se perde.
 * - DESGASTE É DA PARTE (regra do Thiago): cada parte tem condição
 *   própria (1 = íntegra, 0 = quebrada). Usar desgasta conforme o
 *   papel (fio/ponta mais, amarra no meio, cabo menos) e o material
 *   (melhor dura mais). Desmontar devolve cada parte COM o desgaste
 *   que tinha; reaproveitar parte gasta gera ferramenta já gasta
 *   naquela parte. Nada volta novo.
 * - INTEGRIDADE DE SEIS COMPONENTES (regra do Thiago): item construído
 *   registra até 6 componentes; a integridade exibida é a média das
 *   condições ponderada pelo papel (fio/ponta pesa mais) e pela
 *   quantidade — ver toolIntegrity. Parte zerada continua quebrando
 *   só ela.
 * - CONSTRUÇÃO À MÃO LIMITADA: à mão só o simples (corda, faca curta
 *   de concha, adaga de pedra, fogueira simples, martelo com corda e a
 *   própria mesa de trabalho). O resto exige ferramenta de auxílio
 *   presente/equipada OU estar perto de uma mesa de trabalho colocada,
 *   e/ou recurso específico (corda, metal, tábua). Auxílio e recurso
 *   específico dão RESISTÊNCIA: o componente nasce marcado (cabo
 *   talhado, amarra de corda, ponta de metal) e desgasta mais devagar
 *   — e a marca acompanha a parte ao desmontar. A mesa substitui o
 *   requisito de auxílio, mas não a resistência que o auxílio dá.
 * - ADAGA É SÓ DE PEDRA: concha é cortante de baixa resistência — com
 *   cabo e amarra vira faca curta (lâmina desgasta rápido); sozinha,
 *   serve de recipiente para beber água.
 * - QUANTIDADE POR COMPONENTE (pedido do Thiago): cada tipo entra com
 *   quantidade ajustável (teto MAX_QTY_PER_TYPE); mais unidades =
 *   componente maior — a faixa de quantidade muda o produto (1 pedra
 *   = ponta; 2–3 pedras = lâmina/cabeça maior), a integridade pondera
 *   pela quantidade e o desgaste por parte cai conforme as unidades.
 *   Variações emergem de material + quantidade, não de receita rígida.
 */

import { makeRng } from './noise';

/** Itens empilháveis do inventário (recursos + produtos simples). */
export type ItemId =
  | 'galho'
  | 'pedra'
  | 'fibra'
  | 'fruta'
  | 'concha'
  | 'madeira'
  | 'tabua'
  | 'metal'
  | 'corda'
  | 'corda_grossa'
  | 'fogueira'
  | 'fogueira_grande'
  | 'abrigo'
  | 'abrigo_reforcado'
  | 'tecido'
  | 'mesa'
  | 'concha_agua';

export const ITEM_IDS: ItemId[] = [
  'galho', 'pedra', 'fibra', 'fruta', 'concha',
  'madeira', 'tabua', 'metal', 'corda', 'corda_grossa',
  'fogueira', 'fogueira_grande', 'abrigo', 'abrigo_reforcado',
  'tecido', 'mesa', 'concha_agua',
];

export const ITEM_META: Record<ItemId, { label: string; plural: string; icon: string }> = {
  galho: { label: 'Galho', plural: 'Galhos', icon: '🪵' },
  pedra: { label: 'Pedra', plural: 'Pedras', icon: '🪨' },
  fibra: { label: 'Fibra', plural: 'Fibras', icon: '🌿' },
  fruta: { label: 'Fruta', plural: 'Frutas', icon: '🍎' },
  concha: { label: 'Concha', plural: 'Conchas', icon: '🐚' },
  madeira: { label: 'Madeira', plural: 'Madeiras', icon: '🪓' },
  tabua: { label: 'Tábua', plural: 'Tábuas', icon: '🟫' },
  metal: { label: 'Metal', plural: 'Metais', icon: '🔩' },
  corda: { label: 'Corda', plural: 'Cordas', icon: '🪢' },
  corda_grossa: { label: 'Corda grossa', plural: 'Cordas grossas', icon: '🧶' },
  fogueira: { label: 'Fogueira', plural: 'Fogueiras', icon: '🔥' },
  fogueira_grande: { label: 'Fogueira grande', plural: 'Fogueiras grandes', icon: '🔥' },
  abrigo: { label: 'Abrigo', plural: 'Abrigos', icon: '⛺' },
  abrigo_reforcado: { label: 'Abrigo reforçado', plural: 'Abrigos reforçados', icon: '⛺' },
  tecido: { label: 'Tecido', plural: 'Tecidos', icon: '🧵' },
  mesa: { label: 'Mesa de trabalho', plural: 'Mesas de trabalho', icon: '🪑' },
  concha_agua: { label: 'Concha com água', plural: 'Conchas com água', icon: '💧' },
};

/** Propriedades físicas que a construção enxerga. */
export type Property = 'fio' | 'impacto' | 'cabo' | 'amarra' | 'combustivel' | 'estrutura' | 'comida';

export const ITEM_PROPERTIES: Record<ItemId, Property[]> = {
  galho: ['cabo', 'combustivel', 'estrutura'],
  pedra: ['fio', 'impacto', 'estrutura'],
  fibra: ['amarra', 'combustivel'],
  fruta: ['comida'],
  concha: ['fio'],
  madeira: ['cabo', 'combustivel', 'estrutura'],
  tabua: ['estrutura', 'combustivel'],
  metal: ['fio', 'impacto', 'estrutura'],
  corda: ['amarra'],
  corda_grossa: ['amarra'],
  fogueira: [],
  fogueira_grande: [],
  abrigo: [],
  abrigo_reforcado: [],
  tecido: ['amarra', 'estrutura'],
  mesa: [],
  concha_agua: [],
};

/** Qualidade do material (0..2): entra no item criado, sem complicar. */
const MATERIAL_QUALITY: Partial<Record<ItemId, number>> = {
  concha: 0,
  pedra: 1,
  metal: 2,
  galho: 0,
  madeira: 1,
  fibra: 0,
  corda: 1,
  corda_grossa: 2,
  tabua: 1,
  tecido: 1,
};

export type ToolKind =
  | 'machado' | 'machado_grande'
  | 'adaga' | 'faca' | 'faca_pedra'
  | 'lanca' | 'lanca_longa'
  | 'picareta' | 'picareta_reforcada'
  | 'martelo' | 'martelo_pedra';

export const TOOL_META: Record<ToolKind, { label: string; icon: string }> = {
  machado: { label: 'Machado de pedra', icon: '🪓' },
  machado_grande: { label: 'Machado grande', icon: '🪓' },
  adaga: { label: 'Adaga de pedra', icon: '🗡️' },
  faca: { label: 'Faca curta de concha', icon: '🔪' },
  faca_pedra: { label: 'Faca de pedra', icon: '🔪' },
  lanca: { label: 'Lança', icon: '🔱' },
  lanca_longa: { label: 'Lança longa', icon: '🔱' },
  picareta: { label: 'Picareta de pedra', icon: '⛏️' },
  picareta_reforcada: { label: 'Picareta reforçada', icon: '⛏️' },
  martelo: { label: 'Martelo', icon: '🔨' },
  martelo_pedra: { label: 'Martelo de pedra maciça', icon: '🔨' },
};

/** Teto de unidades por tipo no painel de construção. */
export const MAX_QTY_PER_TYPE = 5;

/** Uma parte de um item criado: papel, material e de onde veio. */
export type PartRole = 'lamina' | 'cabeca' | 'cabo' | 'amarra' | 'cunha' | 'reforco';

/** Máximo de componentes registrados num item construído. */
export const MAX_COMPONENTS = 6;

export interface ItemPart {
  role: PartRole;
  item: ItemId;
  qty: number;
  /** Origem legível ("cabo do machado") — reaproveitar conta a história. */
  origin: string;
  /** Condição da parte: 1 = íntegra, 0 = quebrada. Persiste no save. */
  condition: number;
  /**
   * Marca de qualidade/resistência ("cabo talhado", "amarra de
   * corda", "ponta de metal"): nasce do auxílio de outra ferramenta
   * ou de recurso específico e acompanha a parte ao desmontar.
   */
  trait?: string;
  /** Multiplicador de desgaste (< 1 = mais resistente). */
  wearFactor?: number;
}

/**
 * Parte solta no inventário com desgaste próprio. Parte gasta NÃO
 * empilha como nova: fica como instância marcada com a condição, e a
 * construção consome as mais gastas primeiro (reaproveitar é a regra).
 * Parte íntegra volta para a pilha comum do inventário.
 */
export interface LoosePart {
  id: string;
  item: ItemId;
  qty: number;
  condition: number;
  origin: string;
  /** Marca de qualidade mantida ao desmontar (cabo talhado etc.). */
  trait?: string;
  /** Multiplicador de desgaste mantido ao desmontar. */
  wearFactor?: number;
}

/** Ferramenta construída: guarda os componentes para desmontar depois. */
export interface CraftedItem {
  id: string;
  kind: ToolKind;
  parts: ItemPart[];
  /** 0 = simples, 1 = boa, 2 = excelente (pelos materiais). */
  quality: number;
  /**
   * Legado da primeira versão da Camada 3 (desgaste único da
   * ferramenta). Saves novos não gravam; na migração, vira condição
   * por parte (lâmina mais gasta, cabo menos). Ver migrateCrafted.
   */
  wear?: number;
}

export type Inventory = Record<ItemId, number>;

export function emptyInventory(): Inventory {
  return {
    galho: 0, pedra: 0, fibra: 0, fruta: 0, concha: 0,
    madeira: 0, tabua: 0, metal: 0, corda: 0, corda_grossa: 0,
    fogueira: 0, fogueira_grande: 0, abrigo: 0, abrigo_reforcado: 0,
    tecido: 0, mesa: 0, concha_agua: 0,
  };
}

/** Seleção do painel de construção: até 6 tipos com quantidades. */
export type ConstructionSelection = Partial<Record<ItemId, number>>;
/** Nome antigo, mantido para compatibilidade interna. */
export type FusionSelection = ConstructionSelection;

/**
 * Contexto da construção: quais ferramentas o jogador tem (equipada
 * ou presente na mochila) e se está perto de uma mesa de trabalho.
 * Construção complexa exige auxílio OU mesa; sem nenhum, recusa sem
 * consumir nada e sem dica (só "Não deu certo.").
 */
export interface ConstructionContext {
  /** Ferramentas presentes (equipada + mochila). */
  tools?: readonly ToolKind[];
  /** Ferramenta na mão agora, se houver. */
  equipped?: ToolKind | null;
  /** Perto de uma mesa de trabalho colocada (libera o complexo). */
  nearWorkbench?: boolean;
}

export interface ConstructionResult {
  ok: boolean;
  /** O que sai: item empilhável ou ferramenta com partes. */
  product?: { item: ItemId } | { tool: ToolKind; parts: ItemPart[]; quality: number };
  /** O que é consumido de fato (só quando ok). */
  consumed: Partial<Record<ItemId, number>>;
  /** Mensagem ao jogador: descoberta, ou falha neutra sem dica. */
  message: string;
  /** Chave da descoberta para o diário (só quando ok). */
  discovery?: string;
  /** Ferramenta de auxílio usada (desgasta um pouco ao construir). */
  aidUsed?: ToolKind;
}

/** Nome antigo, mantido para compatibilidade interna. */
export type FusionResult = ConstructionResult;

function qty(sel: FusionSelection, id: ItemId): number {
  return Math.max(0, Math.floor(sel[id] ?? 0));
}

function has(sel: FusionSelection, prop: Property): ItemId[] {
  return ITEM_IDS.filter((id) => qty(sel, id) > 0 && ITEM_PROPERTIES[id].includes(prop));
}

/** Melhor material da seleção para um papel (qualidade maior primeiro). */
function bestOf(candidates: ItemId[]): ItemId | null {
  if (candidates.length === 0) return null;
  return [...candidates].sort(
    (a, b) => (MATERIAL_QUALITY[b] ?? 0) - (MATERIAL_QUALITY[a] ?? 0),
  )[0];
}

/** Ferramentas que servem de auxílio de corte (talhar, entalhar). */
const CUTTING_AID: ToolKind[] = ['faca', 'faca_pedra', 'adaga', 'machado', 'machado_grande'];
/** Ferramentas que servem de auxílio de impacto (moldar pedra). */
const IMPACT_AID: ToolKind[] = [
  'machado', 'machado_grande', 'martelo', 'martelo_pedra', 'picareta', 'picareta_reforcada',
];

function aidAvailable(ctx: ConstructionContext, kinds: ToolKind[]): ToolKind | null {
  const present = new Set<ToolKind>(ctx.tools ?? []);
  if (ctx.equipped) present.add(ctx.equipped);
  // Equipada primeiro: é a que está na mão para ajudar.
  if (ctx.equipped && kinds.includes(ctx.equipped)) return ctx.equipped;
  return kinds.find((k) => present.has(k)) ?? null;
}

/**
 * Marca de resistência de um componente: auxílio de ferramenta ou
 * recurso específico (corda, metal, madeira maciça, tábua) faz o
 * componente desgastar mais devagar. A marca fica registrada e
 * acompanha a parte ao desmontar/reaproveitar.
 */
function traitFor(
  role: PartRole,
  item: ItemId,
  aid: ToolKind | null,
): { trait?: string; wearFactor?: number } {
  if (role === 'cabo' && aid) return { trait: 'cabo talhado', wearFactor: 0.62 };
  if (role === 'cabo' && item === 'madeira') return { trait: 'cabo de madeira maciça', wearFactor: 0.82 };
  if (role === 'amarra' && item === 'corda_grossa') return { trait: 'amarra de corda grossa', wearFactor: 0.55 };
  if (role === 'amarra' && item === 'corda') return { trait: 'amarra de corda', wearFactor: 0.78 };
  if ((role === 'lamina' || role === 'cabeca' || role === 'cunha') && item === 'metal') {
    return { trait: role === 'lamina' ? 'ponta de metal' : 'reforço de metal', wearFactor: 0.72 };
  }
  if (role === 'reforco' && item === 'tabua') return { trait: 'reforço de tábua', wearFactor: 0.8 };
  if (role === 'reforco' && aid) return { trait: 'reforço entalhado', wearFactor: 0.75 };
  return {};
}

interface ToolSpec {
  kind: ToolKind;
  /** Componentes-base (antes dos reforços extras da seleção). */
  parts: ItemPart[];
  aidUsed?: ToolKind;
}

/**
 * Monta o resultado de uma ferramenta e incorpora componentes extras
 * da seleção (cunha, reforço, amarra extra) até o limite de 6
 * componentes registrados. Extra selecionado além do limite não é
 * consumido. Auxílio/recurso específico marca resistência.
 */
function toolResult(sel: ConstructionSelection, spec: ToolSpec): ConstructionResult {
  const parts: ItemPart[] = spec.parts.map((part) => {
    const trait = traitFor(part.role, part.item, spec.aidUsed ?? null);
    return {
      ...part,
      ...trait,
      // Desgaste próprio da parte (ex.: lâmina de concha da faca curta
      // desgasta rápido) não é apagado pela marca de resistência.
      wearFactor: part.wearFactor !== undefined
        ? Math.max(part.wearFactor, trait.wearFactor ?? 0)
        : trait.wearFactor,
    };
  });
  const consumed: Partial<Record<ItemId, number>> = {};
  for (const part of parts) consumed[part.item] = (consumed[part.item] ?? 0) + part.qty;

  // Componentes extras: o que sobrou da seleção vira reforço de
  // verdade (não some, não é ignorado) até completar 6 componentes.
  let componentUnits = parts.reduce((sum, part) => sum + part.qty, 0);
  const extraRole = (id: ItemId): { role: PartRole; origin: string } => {
    if (id === 'pedra' || id === 'metal' || id === 'concha') {
      return { role: 'cunha', origin: `cunha de ${ITEM_META[id].label.toLowerCase()}` };
    }
    if (id === 'fibra' || id === 'corda' || id === 'corda_grossa') {
      return { role: 'amarra', origin: `amarra extra de ${ITEM_META[id].label.toLowerCase()}` };
    }
    return { role: 'reforco', origin: `reforço de ${ITEM_META[id].label.toLowerCase()}` };
  };
  for (const id of ITEM_IDS) {
    let leftover = qty(sel, id) - (consumed[id] ?? 0);
    while (leftover > 0 && componentUnits < MAX_COMPONENTS) {
      const { role, origin } = extraRole(id);
      parts.push({
        role, item: id, qty: 1, origin, condition: 1,
        ...traitFor(role, id, spec.aidUsed ?? null),
      });
      consumed[id] = (consumed[id] ?? 0) + 1;
      componentUnits++;
      leftover--;
    }
  }

  const qualityBase = parts.reduce(
    (sum, part) => sum + (MATERIAL_QUALITY[part.item] ?? 0),
    0,
  ) / Math.max(1, parts.length);
  const quality = Math.min(2, Math.round(qualityBase + (spec.aidUsed ? 0.5 : 0)));
  const traits = [...new Set(parts.map((part) => part.trait).filter(Boolean))];
  return {
    ok: true,
    product: { tool: spec.kind, parts, quality },
    consumed,
    message:
      `Você construiu: ${TOOL_META[spec.kind].label}` +
      `${quality >= 2 ? ' (excelente)' : quality === 1 ? ' (boa)' : ''}` +
      `${traits.length > 0 ? ` — ${traits.join(', ')}` : ''}!`,
    discovery: spec.kind,
    aidUsed: spec.aidUsed,
  };
}

function stackResult(
  item: ItemId,
  consumed: Partial<Record<ItemId, number>>,
  message: string,
  aidUsed?: ToolKind,
): ConstructionResult {
  return { ok: true, product: { item }, consumed, message, discovery: item, aidUsed };
}

/** Falha de construção: neutra, sem dica do que falta (regra do Thiago). */
export const CONSTRUCTION_FAIL_MESSAGE = 'Não deu certo.';

function fail(): ConstructionResult {
  return { ok: false, consumed: {}, message: CONSTRUCTION_FAIL_MESSAGE };
}

function basePart(role: PartRole, item: ItemId, qtyPart: number, origin: string): ItemPart {
  return { role, item, qty: qtyPart, origin, condition: 1 };
}

/**
 * Avalia uma combinação pelas propriedades físicas. Nunca consome em
 * caso de falha: `consumed` só vem preenchido quando `ok`.
 *
 * Construção à mão é LIMITADA (regra do Thiago): à mão só corda, faca
 * curta de concha, adaga de pedra, fogueira simples, martelo (este
 * pede corda) e a mesa de trabalho. Machado e lança pedem auxílio de
 * corte (faca/adaga/machado) OU mesa de trabalho perto; picareta pede
 * auxílio de impacto (machado/martelo) ou mesa, e corda; abrigo pede
 * corda e auxílio de corte ou mesa. Sem o requisito: recusa sem
 * consumir e sem dica — só "Não deu certo.".
 */
export function evaluateConstruction(
  sel: ConstructionSelection,
  ctx: ConstructionContext = {},
): ConstructionResult {
  const types = ITEM_IDS.filter((id) => qty(sel, id) > 0);
  if (types.length === 0) return fail();
  if (types.length > MAX_COMPONENTS) return fail();

  const fibra = qty(sel, 'fibra');
  const corda = qty(sel, 'corda');
  const cordaGrossa = qty(sel, 'corda_grossa');
  const galho = qty(sel, 'galho');
  const madeira = qty(sel, 'madeira');
  const pedra = qty(sel, 'pedra');
  const metal = qty(sel, 'metal');
  const tabua = qty(sel, 'tabua');
  const tecido = qty(sel, 'tecido');
  const nearWorkbench = ctx.nearWorkbench === true;
  const cuttingAid = aidAvailable(ctx, CUTTING_AID);
  const impactAid = aidAvailable(ctx, IMPACT_AID);
  const hasFio = has(sel, 'fio').length > 0;

  // Fruta é comida: não entra em construção (sem consumir, sem dica).
  if (qty(sel, 'fruta') > 0) return fail();
  // Produto pronto não vira ingrediente (corda/corda grossa entram).
  if (
    qty(sel, 'fogueira') > 0 || qty(sel, 'fogueira_grande') > 0
    || qty(sel, 'abrigo') > 0 || qty(sel, 'abrigo_reforcado') > 0
    || qty(sel, 'mesa') > 0 || qty(sel, 'concha_agua') > 0
  ) return fail();

  // Cordas: quantidade muda o produto. 3 fibras = corda; 5 fibras,
  // 2 cordas trançadas ou corda + 3 fibras = corda grossa (amarra
  // das construções grandes, desgaste bem menor).
  if (types.every((id) => id === 'fibra' || id === 'corda')) {
    if (fibra >= 5) {
      return stackResult('corda_grossa', { fibra: 5 }, 'Você trançou uma corda grossa!');
    }
    if (corda >= 2) {
      return stackResult('corda_grossa', { corda: 2 }, 'Você trançou duas cordas numa corda grossa!');
    }
    if (corda >= 1 && fibra >= 3) {
      return stackResult('corda_grossa', { corda: 1, fibra: 3 }, 'Você reforçou a corda com fibra: corda grossa!');
    }
    if (types.length === 1 && types[0] === 'fibra' && fibra >= 3) {
      return stackResult('corda', { fibra: 3 }, 'Você trançou uma corda!');
    }
    return fail();
  }

  // Fogueira: 3 pedras + 3 lenhas = simples; 5 + 5 = grande (mais
  // luz, dura bem mais). Quantidade é o que separa as duas.
  const fuel = galho + madeira + tabua;
  if (pedra >= 3 && fuel >= 3 && has(sel, 'fio').every((id) => id === 'pedra')) {
    const grande = pedra >= 5 && fuel >= 5;
    const need = grande ? 5 : 3;
    const consumed: Partial<Record<ItemId, number>> = { pedra: need };
    let left = need;
    for (const id of ['galho', 'madeira', 'tabua'] as ItemId[]) {
      const take = Math.min(qty(sel, id), left);
      if (take > 0) consumed[id] = take;
      left -= take;
      if (left === 0) break;
    }
    return grande
      ? stackResult('fogueira_grande', consumed, 'Você construiu uma fogueira grande! Coloque no chão pela mochila.')
      : stackResult('fogueira', consumed, 'Você construiu uma fogueira! Coloque no chão pela mochila.');
  }

  // Abrigo: estrutura + amarra. Simples: 6 de estrutura e amarra 4
  // com corda de verdade. Reforçado: 10 de estrutura, amarra 8 e
  // corda grossa (ou 2 cordas) — integridade bem maior. Ambos pedem
  // auxílio de corte ou mesa; fibra solta não segura estrutura.
  const structure = galho + madeira + tabua;
  const bindingScore = fibra + tecido * 2 + corda * 2 + cordaGrossa * 4;
  const consumeStructure = (need: number, strongFirst: boolean): Partial<Record<ItemId, number>> => {
    const consumed: Partial<Record<ItemId, number>> = {};
    let left = need;
    const order: ItemId[] = strongFirst ? ['madeira', 'tabua', 'galho'] : ['galho', 'madeira', 'tabua'];
    for (const id of order) {
      const take = Math.min(qty(sel, id), left);
      if (take > 0) consumed[id] = take;
      left -= take;
      if (left === 0) break;
    }
    return consumed;
  };
  const consumeBinding = (
    consumed: Partial<Record<ItemId, number>>,
    needScore: number,
    grossaFirst: boolean,
  ): void => {
    let left = needScore;
    const take = (id: ItemId, score: number, maxUnits: number): void => {
      if (left <= 0 || maxUnits <= 0) return;
      const units = Math.min(qty(sel, id), maxUnits, Math.ceil(left / score));
      if (units > 0) {
        consumed[id] = (consumed[id] ?? 0) + units;
        left -= units * score;
      }
    };
    if (grossaFirst) take('corda_grossa', 4, 1);
    take('corda', 2, grossaFirst ? 5 : 5);
    take('tecido', 2, 5);
    take('fibra', 1, 5);
    if (!grossaFirst) take('corda_grossa', 4, 1);
  };
  if (!hasFio && structure >= 10 && bindingScore >= 8) {
    if (cordaGrossa < 1 && corda < 2) return fail();
    if (!cuttingAid && !nearWorkbench) return fail();
    const consumed = consumeStructure(10, true);
    consumeBinding(consumed, 8, true);
    return stackResult(
      'abrigo_reforcado', consumed,
      'Você construiu um abrigo reforçado! Coloque no chão pela mochila.',
      cuttingAid ?? undefined,
    );
  }
  if (!hasFio && structure >= 6 && bindingScore >= 4) {
    if (corda < 1 && cordaGrossa < 1) return fail();
    if (!cuttingAid && !nearWorkbench) return fail();
    const consumed = consumeStructure(6, false);
    consumeBinding(consumed, 4, false);
    return stackResult(
      'abrigo', consumed,
      'Você construiu um abrigo simples! Coloque no chão pela mochila.',
      cuttingAid ?? undefined,
    );
  }

  // Mesa de trabalho: tampo e pernas de tábua/madeira com estrutura e
  // amarra. Sai à mão (é ela que libera o resto); colocável no chão.
  const mesaStructure = tabua + madeira + galho;
  if (
    !hasFio
    && mesaStructure >= 4
    && (tabua >= 1 || madeira >= 3)
    && (fibra + corda + cordaGrossa + tecido) >= 1
    && !(structure >= 6 && bindingScore >= 4)
  ) {
    const consumed: Partial<Record<ItemId, number>> = {};
    let left = 4;
    for (const id of ['tabua', 'madeira', 'galho'] as ItemId[]) {
      const take = Math.min(qty(sel, id), left);
      if (take > 0) consumed[id] = take;
      left -= take;
      if (left === 0) break;
    }
    // Amarra preferindo a mais simples, guardando corda grossa.
    if (fibra >= 1) consumed.fibra = 1;
    else if (tecido >= 1) consumed.tecido = 1;
    else if (corda >= 1) consumed.corda = 1;
    else consumed.corda_grossa = 1;
    return stackResult(
      'mesa', consumed,
      'Você construiu uma mesa de trabalho! Coloque no chão pela mochila.',
      cuttingAid ?? undefined,
    );
  }

  // Ferramentas: fio/impacto + cabo + amarra, e a QUANTIDADE de cada
  // componente decide a variação — experimento livre, não receita
  // decorada:
  // - faca de pedra: pedra encaixada em cabo curto, sem amarra;
  // - adaga: pedra + cabo curto + amarra leve (à mão);
  // - faca curta: concha + cabo curto + amarra leve (à mão);
  // - machado: 1 fio pesado + cabo + amarra firme (auxílio de corte);
  // - machado grande: 2 pedras + cabo duplo + amarra muito firme
  //   (corda grossa, 2 cordas ou 2 tecidos) — corta mais rápido,
  //   golpe mais lento;
  // - lança: ponta + cabo duplo + amarra leve; lança longa: cabo
  //   triplo — alcance maior;
  // - picareta: ponta + cabo duplo + corda; reforçada: ponta dupla
  //   com metal (ou 3 pedras com corda grossa) — quebra mais rápido;
  // - martelo: cabeça dupla + cabo + corda (à mão); de pedra maciça:
  //   cabeça tripla — impacto maior, pede auxílio/mesa para moldar.
  const fioCandidates = has(sel, 'fio');
  const caboCandidates = has(sel, 'cabo');
  const lamina = bestOf(fioCandidates);
  const cabo = bestOf(caboCandidates);
  const caboQty = cabo ? qty(sel, cabo) : 0;
  const impactQty = pedra + metal;
  type Binding = { item: ItemId; qty: number };
  const veryFirmBinding: Binding | null =
    cordaGrossa >= 1 ? { item: 'corda_grossa', qty: 1 }
      : corda >= 2 ? { item: 'corda', qty: 2 }
        : tecido >= 2 ? { item: 'tecido', qty: 2 } : null;
  const firmBinding: Binding | null =
    cordaGrossa >= 1 ? { item: 'corda_grossa', qty: 1 }
      : corda >= 1 ? { item: 'corda', qty: 1 }
        : tecido >= 1 ? { item: 'tecido', qty: 1 }
          : fibra >= 2 ? { item: 'fibra', qty: 2 } : null;
  const lightBinding: Binding | null =
    fibra >= 1 ? { item: 'fibra', qty: 1 }
      : tecido >= 1 ? { item: 'tecido', qty: 1 }
        : corda >= 1 ? { item: 'corda', qty: 1 }
          : cordaGrossa >= 1 ? { item: 'corda_grossa', qty: 1 } : null;
  const ropeBinding: Binding | null =
    corda >= 1 ? { item: 'corda', qty: 1 }
      : cordaGrossa >= 1 ? { item: 'corda_grossa', qty: 1 } : null;
  const bindingPart = (binding: Binding): ItemPart => basePart(
    'amarra', binding.item, binding.qty,
    `amarra de ${ITEM_META[binding.item].label.toLowerCase()}`,
  );
  const caboPart = (units: number, label: string): ItemPart => basePart(
    'cabo', cabo!, units, `${label} de ${ITEM_META[cabo!].label.toLowerCase()}`,
  );

  if (cabo && caboQty === 1 && impactQty >= 3 && ropeBinding) {
    // Cabeça tripla: martelo de pedra maciça. Moldar pede auxílio de
    // impacto ou mesa; impacto bem maior que o martelo comum.
    if (!impactAid && !nearWorkbench) return fail();
    const headParts: ItemPart[] = [];
    let leftHead = 3;
    for (const id of ['metal', 'pedra'] as ItemId[]) {
      const take = Math.min(qty(sel, id), leftHead);
      if (take > 0) {
        headParts.push(basePart(
          'cabeca', id, take,
          `cabeça maciça de ${ITEM_META[id].label.toLowerCase()} ×${take}`,
        ));
        leftHead -= take;
      }
      if (leftHead === 0) break;
    }
    return toolResult(sel, {
      kind: 'martelo_pedra',
      aidUsed: impactAid ?? undefined,
      parts: [...headParts, caboPart(1, 'cabo'), bindingPart(ropeBinding)],
    });
  }

  // Faixa exata: 2 pedras = machado grande; 3 pedras com corda
  // grossa já é ponta de picareta reforçada (abaixo).
  if (cabo && caboQty >= 2 && pedra === 2 && metal === 0 && veryFirmBinding) {
    // Lâmina dupla de pedra, cabo duplo e amarra muito firme:
    // machado grande. Talhar o cabo grosso pede auxílio de corte.
    if (!cuttingAid && !nearWorkbench) return fail();
    return toolResult(sel, {
      kind: 'machado_grande',
      aidUsed: cuttingAid ?? undefined,
      parts: [
        basePart('lamina', 'pedra', 2, 'lâmina grande de 2 pedras'),
        caboPart(2, 'cabo grosso'),
        bindingPart(veryFirmBinding),
      ],
    });
  }

  if (
    cabo && caboQty >= 2 && ropeBinding
    && ((metal >= 1 && pedra >= 1) || metal >= 2 || (pedra >= 3 && cordaGrossa >= 1))
  ) {
    // Ponta dupla com metal (ou pedra tripla com corda grossa):
    // picareta reforçada — quebra pedra grande bem mais rápido.
    if (!impactAid && !nearWorkbench) return fail();
    const tipParts: ItemPart[] = [];
    let leftTip = 2;
    for (const id of ['metal', 'pedra'] as ItemId[]) {
      const take = Math.min(qty(sel, id), leftTip);
      if (take > 0) {
        tipParts.push(basePart(
          'lamina', id, take,
          `ponta reforçada de ${ITEM_META[id].label.toLowerCase()} ×${take}`,
        ));
        leftTip -= take;
      }
      if (leftTip === 0) break;
    }
    return toolResult(sel, {
      kind: 'picareta_reforcada',
      aidUsed: impactAid ?? undefined,
      parts: [...tipParts, caboPart(2, 'cabo longo'), bindingPart(ropeBinding)],
    });
  }

  if (lamina && cabo && caboQty >= 3 && (fibra >= 1 || tecido >= 1)) {
    // Cabo triplo com ponta e amarra leve: lança longa, alcance
    // maior. Emendar três hastes pede auxílio de corte ou mesa.
    if (!cuttingAid && !nearWorkbench) return fail();
    const binding: Binding = fibra >= 1 ? { item: 'fibra', qty: 1 } : { item: 'tecido', qty: 1 };
    return toolResult(sel, {
      kind: 'lanca_longa',
      aidUsed: cuttingAid ?? undefined,
      parts: [
        basePart('lamina', lamina, 1, `ponta de ${ITEM_META[lamina].label.toLowerCase()}`),
        caboPart(3, 'haste longa'),
        bindingPart(binding),
      ],
    });
  }

  if (cabo && impactQty >= 2 && caboQty === 1) {
    // Cabeça pesada de impacto: martelo. Pede corda (fibra solta
    // arrebenta no impacto) — recurso específico, mas sai à mão.
    if (!ropeBinding) return fail();
    const head: ItemId = metal >= 1 && pedra >= 1 ? 'metal' : pedra >= 2 ? 'pedra' : 'metal';
    const secondHead: ItemId = head === 'metal' && pedra >= 1 ? 'pedra' : head;
    return toolResult(sel, {
      kind: 'martelo',
      parts: [
        basePart('cabeca', head, 1, `cabeça de ${ITEM_META[head].label.toLowerCase()}`),
        basePart('cabeca', secondHead, 1, `contrapeso de ${ITEM_META[secondHead].label.toLowerCase()}`),
        caboPart(1, 'cabo'),
        bindingPart(ropeBinding),
      ],
    });
  }

  if (lamina && cabo && caboQty >= 2 && (lamina === 'pedra' || lamina === 'metal') && ropeBinding) {
    // Ponta dura, cabo longo e corda firme: picareta. Moldar a ponta
    // pede auxílio de impacto (machado ou martelo presente/equipado).
    if (!impactAid && !nearWorkbench) return fail();
    return toolResult(sel, {
      kind: 'picareta',
      aidUsed: impactAid ?? undefined,
      parts: [
        basePart('lamina', lamina, 1, `ponta de ${ITEM_META[lamina].label.toLowerCase()}`),
        caboPart(2, 'cabo longo'),
        bindingPart(ropeBinding),
      ],
    });
  }

  if (lamina && cabo && caboQty >= 2 && lightBinding) {
    // Cabo longo com ponta e amarra leve: lança. Emendar e afiar o
    // cabo longo pede auxílio de corte.
    if (!cuttingAid && !nearWorkbench) return fail();
    return toolResult(sel, {
      kind: 'lanca',
      aidUsed: cuttingAid ?? undefined,
      parts: [
        basePart('lamina', lamina, 1, `ponta de ${ITEM_META[lamina].label.toLowerCase()}`),
        caboPart(2, 'haste'),
        bindingPart(lightBinding),
      ],
    });
  }

  if (lamina && cabo && (lamina === 'pedra' || lamina === 'metal') && firmBinding) {
    // Fio pesado bem amarrado: machado. Talhar o cabo para o fio
    // assentar pede auxílio de corte (adaga primeiro, à mão).
    if (!cuttingAid && !nearWorkbench) return fail();
    return toolResult(sel, {
      kind: 'machado',
      aidUsed: cuttingAid ?? undefined,
      parts: [
        basePart('lamina', lamina, 1, `lâmina de ${ITEM_META[lamina].label.toLowerCase()}`),
        caboPart(1, 'cabo'),
        bindingPart(firmBinding),
      ],
    });
  }

  if (lamina === 'concha' && cabo && caboQty === 1 && lightBinding) {
    // Concha NÃO faz adaga: cortante de baixa resistência num cabo
    // curto vira faca curta — simples, sai à mão, lâmina gasta rápido.
    return toolResult(sel, {
      kind: 'faca',
      parts: [
        { ...basePart('lamina', 'concha', 1, 'lâmina de concha'), wearFactor: 1.45 },
        caboPart(1, 'cabo'),
        bindingPart(lightBinding),
      ],
    });
  }

  if (lamina === 'pedra' && cabo && caboQty === 1 && lightBinding) {
    // Adaga é SÓ de pedra: fio leve num cabo curto — simples, à mão.
    return toolResult(sel, {
      kind: 'adaga',
      parts: [
        basePart('lamina', lamina, 1, `lâmina de ${ITEM_META[lamina].label.toLowerCase()}`),
        caboPart(1, 'cabo'),
        bindingPart(lightBinding),
      ],
    });
  }

  if (pedra >= 1 && cabo && caboQty === 1 && !lightBinding && metal === 0 && qty(sel, 'concha') === 0) {
    // Pedra encaixada em cabo curto, SEM amarra: faca de pedra —
    // corta melhor que a de concha, pior que a adaga amarrada.
    return toolResult(sel, {
      kind: 'faca_pedra',
      parts: [
        basePart('lamina', 'pedra', 1, 'lâmina de pedra encaixada'),
        caboPart(1, 'cabo curto'),
      ],
    });
  }

  // Sem encaixe: falha neutra, sem dica do que falta.
  return fail();
}

/** Nome antigo, mantido para compatibilidade interna. */
export const evaluateFusion = evaluateConstruction;

/** Concha como recipiente: encher na água vira "concha com água". */
export function fillShell(inv: Inventory): boolean {
  if (inv.concha <= 0) return false;
  inv.concha--;
  inv.concha_agua++;
  return true;
}

/** Beber esvazia a concha, que volta a ser concha comum. */
export function drinkShell(inv: Inventory): boolean {
  if (inv.concha_agua <= 0) return false;
  inv.concha_agua--;
  inv.concha++;
  return true;
}

/** Aplica o consumo ao inventário (só chamar com resultado ok). */
export function applyConsumption(inv: Inventory, consumed: Partial<Record<ItemId, number>>): void {
  for (const id of ITEM_IDS) {
    const c = consumed[id] ?? 0;
    if (c > 0) inv[id] = Math.max(0, inv[id] - c);
  }
}

/**
 * Peso de cada papel na integridade: fio/ponta e cabeça mandam mais,
 * cabo sustenta, amarra/cunha/reforço pesam menos.
 */
const ROLE_WEIGHT: Record<PartRole, number> = {
  lamina: 3,
  cabeca: 3,
  cabo: 2,
  amarra: 1.5,
  cunha: 1,
  reforco: 1.5,
};

/**
 * Integridade do item construído (regra do Thiago): calculada dos
 * componentes registrados (até 6) — média das condições ponderada
 * pelo papel e pela quantidade de cada componente:
 *   integridade = Σ(peso do papel × qty × condição) / Σ(peso × qty).
 * Não é mais só a parte mais gasta; mas parte zerada continua
 * quebrando só ela (ver wearToolParts/breakTool).
 */
export function toolIntegrity(tool: CraftedItem): number {
  if (tool.parts.length === 0) return 1;
  let weighted = 0;
  let totalWeight = 0;
  for (const part of tool.parts) {
    const w = (ROLE_WEIGHT[part.role] ?? 1) * Math.max(1, part.qty);
    weighted += w * clampCondition(part.condition);
    totalWeight += w;
  }
  return totalWeight > 0 ? weighted / totalWeight : 1;
}

/** Condição exibida = integridade calculada dos componentes. */
export function toolCondition(tool: CraftedItem): number {
  return toolIntegrity(tool);
}

/** Condição do componente mais gasto (alerta de quebra iminente). */
export function weakestPartCondition(tool: CraftedItem): number {
  if (tool.parts.length === 0) return 1;
  return Math.min(...tool.parts.map((part) => clampCondition(part.condition)));
}

/** Unidades totais de componentes registrados (até 6). */
export function toolComponentUnits(tool: CraftedItem): number {
  return tool.parts.reduce((sum, part) => sum + Math.max(1, part.qty), 0);
}

const TOOL_BASE_POWER: Record<ToolKind, number> = {
  faca: 0.7, faca_pedra: 1.0, adaga: 1.25,
  machado: 1.4, machado_grande: 2.1,
  lanca: 1.1, lanca_longa: 1.35,
  picareta: 1.4, picareta_reforcada: 2.1,
  martelo: 1.3, martelo_pedra: 2.0,
};

/**
 * Força efetiva da ferramenta: base da variação × qualidade ×
 * tamanho dos componentes (quantidade) × integridade atual. É o que
 * faz machado grande/picareta reforçada renderem mais por golpe e
 * ferramenta gasta render menos.
 */
export function toolPower(tool: CraftedItem): number {
  const size = 1 + 0.07 * Math.max(0, toolComponentUnits(tool) - 3);
  const quality = 1 + tool.quality * 0.12;
  const condition = 0.55 + 0.45 * toolIntegrity(tool);
  return TOOL_BASE_POWER[tool.kind] * size * quality * condition;
}

/** Fator de velocidade do golpe (< 1 = golpe mais lento/pesado). */
export function toolSwingFactor(kind: ToolKind): number {
  switch (kind) {
    case 'machado_grande': return 0.6;
    case 'martelo_pedra': return 0.68;
    case 'picareta_reforcada': return 0.82;
    case 'lanca_longa': return 0.8;
    case 'machado': case 'martelo': case 'picareta': return 0.92;
    default: return 1;
  }
}

/** Intervalo mínimo entre golpes (s): ferramenta grande é pesada. */
export function toolSwingCooldown(kind: ToolKind): number {
  switch (kind) {
    case 'machado_grande': return 0.72;
    case 'martelo_pedra': return 0.62;
    case 'lanca_longa': return 0.52;
    case 'picareta_reforcada': return 0.45;
    default: return 0;
  }
}

/** Alcance extra de interação da haste longa. */
export function toolReachBonus(kind: ToolKind | null | undefined): number {
  if (kind === 'lanca_longa') return 1.4;
  if (kind === 'lanca') return 0.5;
  return 0;
}

export const AXE_KINDS: ToolKind[] = ['machado', 'machado_grande'];
export const PICK_KINDS: ToolKind[] = ['picareta', 'picareta_reforcada'];
export const IMPACT_KINDS: ToolKind[] = [
  'machado', 'machado_grande', 'martelo', 'martelo_pedra', 'picareta', 'picareta_reforcada',
];
export const CUT_KINDS: ToolKind[] = ['faca', 'faca_pedra', 'adaga', 'machado', 'machado_grande'];

export function clampWearFactor(v: unknown): number {
  return typeof v === 'number' && Number.isFinite(v) ? Math.min(2, Math.max(0.3, v)) : 1;
}

export function clampCondition(v: unknown): number {
  return typeof v === 'number' && Number.isFinite(v) ? Math.min(1, Math.max(0, v)) : 1;
}

/** Quanto cada papel sofre por uso: fio/ponta mais, cabo menos. */
const ROLE_WEAR: Record<PartRole, number> = {
  lamina: 1.6,
  cabeca: 1.35,
  amarra: 1.0,
  cunha: 0.8,
  reforco: 0.7,
  cabo: 0.55,
};

/** Material melhor desgasta mais devagar (qualidade 0/1/2). */
function materialWearFactor(item: ItemId): number {
  const q = MATERIAL_QUALITY[item] ?? 0;
  return q >= 2 ? 0.45 : q === 1 ? 0.7 : 1;
}

export interface WearOutcome {
  /** Partes que zeraram neste uso (quebraram). */
  broken: ItemPart[];
  /** Alguma parte cruzou para a faixa crítica (<25%) neste uso. */
  becameCritical: boolean;
}

/**
 * Desgasta as partes pelo uso. `amount` é o desgaste-base do golpe
 * (machado cortando ~0,045; adaga colhendo ~0,02); cada parte perde
 * conforme papel × material. Não remove nada: quem chama trata a
 * quebra (só a parte zerada quebra, o resto é recuperado).
 */
export function wearToolParts(tool: CraftedItem, amount: number): WearOutcome {
  const broken: ItemPart[] = [];
  let becameCritical = false;
  for (const part of tool.parts) {
    const before = clampCondition(part.condition);
    if (before <= 0) continue;
    // Componente com mais unidades é maior e reparte o esforço:
    // 2 unidades desgastam ~26% menos, 3 unidades ~41% menos.
    const qtyFactor = 1 / (1 + 0.35 * (Math.max(1, part.qty) - 1));
    const loss = amount * ROLE_WEAR[part.role] * materialWearFactor(part.item)
      * clampWearFactor(part.wearFactor) * qtyFactor;
    part.condition = Math.max(0, before - loss);
    if (part.condition <= 0) broken.push(part);
    else if (before >= 0.25 && part.condition < 0.25) becameCritical = true;
  }
  return { broken, becameCritical };
}

let looseSeq = 0;
function nextLooseId(): string {
  looseSeq++;
  return `parte-${Date.now()}-${looseSeq}`;
}

/**
 * Devolve uma parte ao inventário mantendo a condição: íntegra vai
 * para a pilha comum; gasta vira instância marcada em `loose`.
 */
export function returnPart(
  inv: Inventory,
  loose: LoosePart[],
  item: ItemId,
  qty: number,
  condition: number,
  origin: string,
  trait?: string,
  wearFactor?: number,
): void {
  if (qty <= 0) return;
  const cond = clampCondition(condition);
  const wf = wearFactor !== undefined ? clampWearFactor(wearFactor) : undefined;
  // Íntegra E sem marca de qualidade volta para a pilha comum; parte
  // com marca (cabo talhado etc.) fica instância marcada mesmo
  // íntegra, para a qualidade não se perder ao desmontar.
  if (cond >= 0.999 && !trait && (wf === undefined || Math.abs(wf - 1) < 0.001)) {
    inv[item] += qty;
    return;
  }
  const existing = loose.find(
    (l) => l.item === item && Math.abs(l.condition - cond) < 1e-9 && l.origin === origin
      && l.trait === trait && l.wearFactor === wf,
  );
  if (existing) existing.qty += qty;
  else loose.push({ id: nextLooseId(), item, qty, condition: cond, origin, trait, wearFactor: wf });
}

/**
 * Desmonta uma ferramenta: devolve TODAS as partes COM o desgaste
 * atual. O cabo gasto do machado volta gasto — e pode virar cabo
 * gasto da adaga. Nada volta novo.
 */
export function disassemble(inv: Inventory, tool: CraftedItem, loose: LoosePart[] = []): ItemPart[] {
  for (const part of tool.parts) {
    returnPart(inv, loose, part.item, part.qty, part.condition, part.origin, part.trait, part.wearFactor);
  }
  return tool.parts;
}

/**
 * Quebra: só a(s) parte(s) zerada(s) se perde(m) — e mesmo ela(s)
 * vira(m) resto reaproveitável menor (pedra lascada, cabo partido:
 * 1 unidade a 12% de condição). As demais partes voltam com o
 * desgaste atual. A ferramenta nunca some inteira sem aviso.
 */
export function breakTool(
  inv: Inventory,
  loose: LoosePart[],
  tool: CraftedItem,
  broken: ItemPart[],
): { salvaged: ItemPart[]; scraps: ItemPart[] } {
  const salvaged: ItemPart[] = [];
  const scraps: ItemPart[] = [];
  for (const part of tool.parts) {
    if (broken.includes(part) || clampCondition(part.condition) <= 0) {
      const scrap: ItemPart = { ...part, qty: 1, condition: 0.12, origin: `resto de ${part.origin}` };
      scraps.push(scrap);
      returnPart(inv, loose, scrap.item, 1, scrap.condition, scrap.origin, scrap.trait, scrap.wearFactor);
    } else {
      salvaged.push(part);
      returnPart(inv, loose, part.item, part.qty, part.condition, part.origin, part.trait, part.wearFactor);
    }
  }
  return { salvaged, scraps };
}

/** Total disponível de um item: pilha íntegra + partes gastas soltas. */
export function totalAvailable(inv: Inventory, loose: LoosePart[], id: ItemId): number {
  return inv[id] + loose.filter((l) => l.item === id).reduce((sum, l) => sum + l.qty, 0);
}

export interface AllocatedUnit {
  item: ItemId;
  condition: number;
  origin: string;
  trait?: string;
  wearFactor?: number;
}

/**
 * Consome do inventário para uma construção, gastas primeiro (a mais
 * gasta antes — reaproveitar é a regra), depois a pilha íntegra.
 * Devolve as unidades com a condição de cada uma, para a ferramenta
 * nova nascer com as partes exatamente como estavam.
 */
export function allocateConsumption(
  inv: Inventory,
  loose: LoosePart[],
  consumed: Partial<Record<ItemId, number>>,
): AllocatedUnit[] {
  const units: AllocatedUnit[] = [];
  for (const id of ITEM_IDS) {
    let need = consumed[id] ?? 0;
    if (need <= 0) continue;
    const worn = loose
      .filter((l) => l.item === id && l.qty > 0)
      .sort((a, b) => a.condition - b.condition);
    for (const entry of worn) {
      if (need === 0) break;
      const take = Math.min(entry.qty, need);
      for (let i = 0; i < take; i++) {
        units.push({ item: id, condition: entry.condition, origin: entry.origin, trait: entry.trait, wearFactor: entry.wearFactor });
      }
      entry.qty -= take;
      need -= take;
    }
    if (need > 0) {
      const take = Math.min(inv[id], need);
      for (let i = 0; i < take; i++) {
        units.push({ item: id, condition: 1, origin: ITEM_META[id].label.toLowerCase() });
      }
      inv[id] -= take;
      need -= take;
    }
  }
  // Limpa instâncias esvaziadas.
  for (let i = loose.length - 1; i >= 0; i--) {
    if (loose[i].qty <= 0) loose.splice(i, 1);
  }
  return units;
}

/**
 * Aplica às partes do produto as condições das unidades consumidas.
 * Parte com várias unidades de condições diferentes vira entradas
 * separadas (uma por condição) — nenhum valor é inventado nem
 * arredondado: desmontar devolve exatamente o que entrou.
 */
export function assignPartConditions(parts: ItemPart[], units: AllocatedUnit[]): ItemPart[] {
  const pool = [...units];
  const out: ItemPart[] = [];
  for (const part of parts) {
    let need = part.qty;
    const byCondition = new Map<string, ItemPart>();
    while (need > 0) {
      const idx = pool.findIndex((u) => u.item === part.item);
      if (idx < 0) break;
      const unit = pool.splice(idx, 1)[0];
      // Qualidade da unidade reaproveitada (cabo talhado) e a marca
      // nova da construção se combinam: fica a mais resistente.
      const trait = unit.trait ?? part.trait;
      const unitWf = clampWearFactor(unit.wearFactor);
      const partWf = clampWearFactor(part.wearFactor);
      // Fragilidade (concha > 1) manda; entre resistências, fica a maior.
      const wearFactor = Math.max(unitWf, partWf) > 1
        ? Math.max(unitWf, partWf)
        : Math.min(unitWf, partWf);
      const key = `${unit.condition.toFixed(6)}|${trait ?? ''}|${wearFactor.toFixed(3)}`;
      const existing = byCondition.get(key);
      if (existing) existing.qty++;
      else {
        byCondition.set(key, {
          ...part,
          qty: 1,
          condition: unit.condition,
          origin: unit.condition < 0.999 || unit.trait ? unit.origin : part.origin,
          trait,
          wearFactor: Math.abs(wearFactor - 1) > 0.001 ? wearFactor : undefined,
        });
      }
      need--;
    }
    if (need > 0) {
      // Não deveria acontecer (construção só roda com material suficiente);
      // completa íntegro para nunca travar o jogo.
      const key = '1.000000';
      const existing = byCondition.get(key);
      if (existing) existing.qty += need;
      else byCondition.set(key, { ...part, qty: need, condition: 1 });
    }
    out.push(...byCondition.values());
  }
  return out;
}

/**
 * Migração de ferramenta de save antigo: sem condição por parte,
 * deriva do desgaste único (`wear`) com os papéis — lâmina carrega o
 * desgaste cheio, amarra ~62%, cabo ~34% (mesmas proporções do uso).
 * Sem wear, parte antiga começa íntegra. Inventário não é tocado.
 */
export function migrateCrafted(raw: CraftedItem): CraftedItem {
  const wear = typeof raw.wear === 'number' && Number.isFinite(raw.wear)
    ? Math.min(0.99, Math.max(0, raw.wear))
    : 0;
  const roleShare: Record<PartRole, number> = { lamina: 1, cabeca: 0.85, amarra: 0.62, cunha: 0.5, reforco: 0.45, cabo: 0.34 };
  const parts = (raw.parts ?? [])
    .filter((p) => p && ITEM_IDS.includes(p.item) && p.qty > 0)
    .slice(0, MAX_COMPONENTS)
    .map((p) => ({
      role: (['lamina', 'cabeca', 'cabo', 'amarra', 'cunha', 'reforco'] as PartRole[]).includes(p.role)
        ? p.role
        : 'reforco',
      item: p.item,
      qty: Math.floor(p.qty),
      origin: typeof p.origin === 'string' ? p.origin : ITEM_META[p.item].label.toLowerCase(),
      condition: typeof p.condition === 'number' && Number.isFinite(p.condition)
        ? clampCondition(p.condition)
        : Math.max(0.01, 1 - wear * (roleShare[p.role] ?? 1)),
      trait: typeof p.trait === 'string' ? p.trait : undefined,
      wearFactor: typeof p.wearFactor === 'number' && Number.isFinite(p.wearFactor)
        ? clampWearFactor(p.wearFactor)
        : undefined,
    }));
  // Adaga de concha de save antigo vira faca curta, sem perda: mesmas
  // partes e condições; a lâmina de concha ganha o desgaste rápido.
  const shellDagger = raw.kind === 'adaga'
    && parts.some((p) => p.role === 'lamina' && p.item === 'concha');
  if (shellDagger) {
    for (const part of parts) {
      if (part.role === 'lamina' && part.item === 'concha' && part.wearFactor === undefined) {
        part.wearFactor = 1.45;
      }
    }
  }
  return {
    id: raw.id,
    kind: shellDagger ? 'faca' : raw.kind,
    parts,
    quality: raw.quality ?? 0,
  };
}

/** Migração/validação das partes soltas de um save. */
export function migrateLoose(raw: unknown): LoosePart[] {
  if (!Array.isArray(raw)) return [];
  const out: LoosePart[] = [];
  for (const entry of raw as LoosePart[]) {
    if (!entry || !ITEM_IDS.includes(entry.item)) continue;
    const qty = Math.floor(entry.qty ?? 0);
    if (qty <= 0) continue;
    out.push({
      id: typeof entry.id === 'string' ? entry.id : nextLooseId(),
      item: entry.item,
      qty,
      condition: clampCondition(entry.condition),
      origin: typeof entry.origin === 'string' ? entry.origin : ITEM_META[entry.item].label.toLowerCase(),
      trait: typeof entry.trait === 'string' ? entry.trait : undefined,
      wearFactor: typeof entry.wearFactor === 'number' && Number.isFinite(entry.wearFactor)
        ? clampWearFactor(entry.wearFactor)
        : undefined,
    });
  }
  return out;
}

/** Pontos de exploração onde o livro pode estar escondido. */
export type BookSpot = 'naufragio' | 'cabana' | 'caverna';
export const BOOK_SPOTS: BookSpot[] = ['naufragio', 'cabana', 'caverna'];

/** Sorteio determinístico do livro pela seed do mundo. */
export function drawBookSpot(seed: number): BookSpot {
  const rng = makeRng(seed ^ 0x11b20);
  return BOOK_SPOTS[Math.floor(rng() * BOOK_SPOTS.length)];
}

/**
 * O que o livro explica (algumas construções) e o que cada página
 * solta revela (1 construção). O resto é experimento livre.
 */
export const BOOK_RECIPES = [
  'corda', 'machado', 'fogueira',
  // Variações básicas ganham página no livro.
  'faca_pedra', 'corda_grossa', 'fogueira_grande',
] as const;
/**
 * Cada página solta traz a construção dela E uma variação. As
 * grandes (machado grande, picareta reforçada, lança longa, abrigo
 * reforçado) ficam só por experimento — não estão em livro/página.
 */
export const PAGE_RECIPES: Record<BookSpot, string[]> = {
  naufragio: ['abrigo', 'martelo_pedra'],
  cabana: ['adaga', 'faca_pedra'],
  caverna: ['lanca', 'corda_grossa'],
};

export const RECIPE_TEXT: Record<string, { title: string; body: string }> = {
  corda: {
    title: '🪢 Corda',
    body: 'Trance 3 fibras juntas, torcendo sempre para o mesmo lado. Fibra sozinha arrebenta; trançada, segura um machado.',
  },
  machado: {
    title: '🪓 Machado de pedra',
    body: 'Uma pedra com fio, um galho firme de cabo e amarra bem apertada — corda, ou fibra dobrada. À mão não sai: talhe o cabo com uma faca ou adaga, ou trabalhe numa mesa. Amarra frouxa, machado voando.',
  },
  fogueira: {
    title: '🔥 Fogueira',
    body: 'Círculo de 3 pedras segurando 3 galhos. A pedra guarda o fogo, a lenha alimenta. Longe da mata seca, pelo amor.',
  },
  adaga: {
    title: '🗡️ Adaga de pedra',
    body: 'Pedra com fio num cabo curto, amarrada com fibra. Adaga é só de pedra: concha não aguenta esse serviço. Colhe fruta e fibra num instante.',
  },
  faca: {
    title: '🔪 Faca curta de concha',
    body: 'Concha afiada num cabo curto, amarrada com fibra. Corta fibra, corda e vela, mas a lâmina de concha gasta rápido. Sozinha, a concha também serve de recipiente para beber água.',
  },
  mesa: {
    title: '🪑 Mesa de trabalho',
    body: 'Tampo de tábuas ou madeira sobre pernas firmes, amarrada. Perto dela dá para construir o que à mão não sai. Coloque no chão e trabalhe ao lado dela.',
  },
  lanca: {
    title: '🔱 Lança',
    body: 'Cabo bem longo — dois galhos emendados — com ponta de pedra amarrada com fibra. Talhe a haste com faca, adaga ou machado, ou numa mesa; à mão ela entorta.',
  },
  picareta: {
    title: '⛏️ Picareta de pedra',
    body: 'Ponta de pedra, cabo longo e corda firme. Molde a ponta batendo com machado ou martelo, ou numa mesa de trabalho. É ela que quebra os matacões grandes.',
  },
  martelo: {
    title: '🔨 Martelo de pedra',
    body: 'Cabeça pesada — duas pedras — num cabo curto, amarrada com corda. Fibra solta arrebenta no impacto. Quebra pedra média.',
  },
  abrigo: {
    title: '⛺ Abrigo simples',
    body: 'Seis galhos em estrutura, amarrados com corda de verdade, cobertura por cima. Talhe os troncos com faca, adaga ou machado, ou trabalhe numa mesa. Não é casa, mas a chuva respeita.',
  },
  faca_pedra: {
    title: '🔪 Faca de pedra',
    body: 'Pedra com fio encaixada num cabo curto, sem amarra nenhuma. Corta melhor que a de concha e dura mais; pior que a adaga, que vai amarrada. Quantidade importa: o que você põe a mais entra como reforço.',
  },
  corda_grossa: {
    title: '🧶 Corda grossa',
    body: 'Cinco fibras trançadas, ou duas cordas torcidas juntas, ou uma corda reforçada com fibra. É a amarra das construções grandes: segura o que a corda comum não segura e gasta bem mais devagar.',
  },
  fogueira_grande: {
    title: '🔥 Fogueira grande',
    body: 'Círculo de 5 pedras e 5 lenhas. Luz maior, calor de verdade e dura a noite quase toda. A simples, com 3 e 3, apaga bem antes.',
  },
  martelo_pedra: {
    title: '🔨 Martelo de pedra maciça',
    body: 'Cabeça de três pedras num cabo curto, amarrada com corda. Molde batendo com outro martelo ou numa mesa. Impacto de outro nível: pedra média racha de uma vez.',
  },
  machado_grande: {
    title: '🪓 Machado grande',
    body: 'Descoberto por experimento: lâmina de duas pedras, cabo duplo e amarra muito firme. Derruba árvore bem mais rápido — mas o golpe é lento, pelo peso.',
  },
  picareta_reforcada: {
    title: '⛏️ Picareta reforçada',
    body: 'Descoberta por experimento: ponta dupla com metal do naufrágio ou da cabana, cabo longo e corda. Matacão grande quebra em metade dos golpes.',
  },
  lanca_longa: {
    title: '🔱 Lança longa',
    body: 'Descoberta por experimento: haste de três galhos emendados com ponta amarrada. Alcança bem mais longe que a lança comum.',
  },
  abrigo_reforcado: {
    title: '⛺ Abrigo reforçado',
    body: 'Descoberto por experimento: estrutura dobrada, amarrada com corda grossa. Integridade de casa de verdade, não de acampamento.',
  },
};
