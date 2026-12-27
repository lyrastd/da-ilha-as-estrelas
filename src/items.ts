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
 * - RECEITA DEFINE, EXCEDENTE REFORÇA (decisão do Thiago, estilo
 *   Minecraft): a combinação EXATA de quantidades por encaixe
 *   (lâmina/cabeça, cabo, amarra, estrutura) define o item —
 *   3 pedras + 2 galhos + 1 fibra = picareta; 2 pedras + 1 galho +
 *   1 fibra = espada. Unidade acima da receita, no mesmo encaixe,
 *   vira REFORÇO daquele componente (resistência e eficiência sobem
 *   com retorno decrescente, teto MAX_REINFORCEMENT por componente).
 *   Se o excedente completa outra receita exata, vale a receita
 *   exata: 2 pedras + 2 galhos + 1 fibra é machado, não espada de
 *   cabo reforçado. Tipo fora dos encaixes da receita não entra.
 *   Mesmo encaixe, outro material = versão daquele material (metal
 *   no lugar da pedra, concha fraca no fio, corda/corda grossa no
 *   lugar da fibra). As variações grandes têm receita própria com
 *   quantidades maiores (machado grande, picareta reforçada, lança
 *   longa, martelo maciço) — um caminho só por item, sem duplicar
 *   com o reforço. Item empilhável/colocável (corda, fogueira,
 *   abrigo, mesa) não guarda componente, então não tem onde morar
 *   reforço: quantidade exata ou a variação maior dele.
 */

import { makeRng } from './noise';

/** Itens empilháveis do inventário (recursos + produtos simples). */
export type ItemId =
  | 'galho'
  | 'pedra'
  | 'fibra'
  | 'fruta'
  | 'concha'
  | 'fruta_dourada'
  | 'erva'
  | 'bambu'
  | 'flor'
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
  | 'concha_agua'
  // Camada 4: caça (recurso de comida antes da fome).
  | 'carne_crua'
  | 'carne_assada'
  | 'couro'
  | 'osso'
  | 'pena'
  | 'cinza'
  // v11: assar de verdade — o galho (fresco) vira espeto preparado;
  // tripé sobre a fogueira, carne que passou do ponto.
  | 'galho_seco'
  | 'tripe'
  | 'carne_queimada'
  // Camada 5: kit do pátio do aparato (base fixa evolutiva).
  | 'patio'
  // v12: barco colocável e peixe pescado (recurso de comida).
  | 'barco'
  | 'peixe'
  // v13: papel, caderno, folha de projetos, prensa e jangada.
  | 'papel'
  | 'caderno'
  | 'folha_projeto'
  | 'prensa_papel'
  | 'jangada'
  | 'barco_motor'
  // Camada 6: peixe assado e torre de vigia do aparato coberto.
  | 'peixe_assado'
  | 'torre_vigia'
  // Camada 7: resina, destilador e recipiente de combustível.
  | 'resina'
  | 'destilador'
  | 'recipiente'
  | 'combustivel';

export const ITEM_IDS: ItemId[] = [
  'galho', 'pedra', 'fibra', 'fruta', 'concha',
  'fruta_dourada', 'erva', 'bambu', 'flor',
  'madeira', 'tabua', 'metal', 'corda', 'corda_grossa',
  'fogueira', 'fogueira_grande', 'abrigo', 'abrigo_reforcado',
  'tecido', 'mesa', 'concha_agua',
  'carne_crua', 'carne_assada', 'couro', 'osso', 'pena', 'cinza',
  'galho_seco', 'tripe', 'carne_queimada', 'patio', 'barco', 'peixe',
  'papel', 'caderno', 'folha_projeto', 'prensa_papel', 'jangada', 'barco_motor',
  'peixe_assado', 'torre_vigia',
  'resina', 'destilador', 'recipiente', 'combustivel',
];

export const ITEM_META: Record<ItemId, { label: string; plural: string }> = {
  galho: { label: 'Galho', plural: 'Galhos' },
  pedra: { label: 'Pedra', plural: 'Pedras' },
  fibra: { label: 'Fibra', plural: 'Fibras' },
  fruta: { label: 'Fruta', plural: 'Frutas' },
  concha: { label: 'Concha', plural: 'Conchas' },
  fruta_dourada: { label: 'Fruta dourada', plural: 'Frutas douradas' },
  erva: { label: 'Erva', plural: 'Ervas' },
  bambu: { label: 'Bambu', plural: 'Bambus' },
  flor: { label: 'Flor', plural: 'Flores' },
  madeira: { label: 'Madeira', plural: 'Madeiras' },
  tabua: { label: 'Tábua', plural: 'Tábuas' },
  metal: { label: 'Metal', plural: 'Metais' },
  corda: { label: 'Corda', plural: 'Cordas' },
  corda_grossa: { label: 'Corda grossa', plural: 'Cordas grossas' },
  fogueira: { label: 'Fogueira', plural: 'Fogueiras' },
  fogueira_grande: { label: 'Fogueira grande', plural: 'Fogueiras grandes' },
  abrigo: { label: 'Abrigo', plural: 'Abrigos' },
  abrigo_reforcado: { label: 'Abrigo reforçado', plural: 'Abrigos reforçados' },
  tecido: { label: 'Tecido', plural: 'Tecidos' },
  mesa: { label: 'Mesa de trabalho', plural: 'Mesas de trabalho' },
  concha_agua: { label: 'Concha com água', plural: 'Conchas com água' },
  carne_crua: { label: 'Carne crua', plural: 'Carnes cruas' },
  carne_assada: { label: 'Carne assada', plural: 'Carnes assadas' },
  couro: { label: 'Couro', plural: 'Couros' },
  osso: { label: 'Osso', plural: 'Ossos' },
  pena: { label: 'Pena', plural: 'Penas' },
  cinza: { label: 'Cinza', plural: 'Cinzas' },
  galho_seco: { label: 'Galho seco', plural: 'Galhos secos' },
  tripe: { label: 'Tripé de churrasco', plural: 'Tripés de churrasco' },
  carne_queimada: { label: 'Carne queimada', plural: 'Carnes queimadas' },
  patio: { label: 'Pátio do aparato', plural: 'Pátios do aparato' },
  barco: { label: 'Barco de troncos', plural: 'Barcos de troncos' },
  peixe: { label: 'Peixe', plural: 'Peixes' },
  papel: { label: 'Papel', plural: 'Papéis' },
  caderno: { label: 'Caderno', plural: 'Cadernos' },
  folha_projeto: { label: 'Folha de projeto', plural: 'Folhas de projeto' },
  prensa_papel: { label: 'Prensa de papel', plural: 'Prensas de papel' },
  jangada: { label: 'Jangada com vela', plural: 'Jangadas com vela' },
  barco_motor: { label: 'Barco a motor', plural: 'Barcos a motor' },
  peixe_assado: { label: 'Peixe assado', plural: 'Peixes assados' },
  torre_vigia: { label: 'Torre de vigia', plural: 'Torres de vigia' },
  resina: { label: 'Resina', plural: 'Resinas' },
  destilador: { label: 'Destilador primitivo', plural: 'Destiladores primitivos' },
  recipiente: { label: 'Recipiente vazio', plural: 'Recipientes vazios' },
  combustivel: { label: 'Recipiente com combustível', plural: 'Recipientes com combustível' },
};

/** Propriedades físicas que a construção enxerga. */
export type Property = 'fio' | 'impacto' | 'cabo' | 'amarra' | 'combustivel' | 'estrutura' | 'comida';

export const ITEM_PROPERTIES: Record<ItemId, Property[]> = {
  // Galho é o fresco (verde): caído perto de árvore ou cortado
  // dela — flexível e úmido, é o material do espeto preparado.
  galho: ['cabo', 'combustivel', 'estrutura'],
  pedra: ['fio', 'impacto', 'estrutura'],
  fibra: ['amarra', 'combustivel'],
  fruta: ['comida'],
  concha: ['fio'],
  fruta_dourada: ['comida'],
  // Erva: amarra leve/fraca (tier 0, como a fibra) — uso medicinal é futuro.
  erva: ['amarra', 'combustivel'],
  // Bambu: cabo leve e resistente; também estrutura e lenha.
  bambu: ['cabo', 'estrutura', 'combustivel'],
  // Flor coletável: comida leve por ora, sem receita (não ambígua).
  flor: ['comida', 'combustivel'],
  madeira: ['cabo', 'combustivel', 'estrutura'],
  tabua: ['estrutura', 'combustivel'],
  metal: ['fio', 'impacto', 'estrutura'],
  corda: ['amarra', 'combustivel'],
  corda_grossa: ['amarra', 'combustivel'],
  fogueira: [],
  fogueira_grande: [],
  abrigo: [],
  abrigo_reforcado: [],
  tecido: ['amarra', 'estrutura', 'combustivel'],
  mesa: [],
  concha_agua: [],
  carne_crua: ['comida'],
  carne_assada: ['comida'],
  couro: ['estrutura', 'combustivel'],
  // Osso guardado como recurso (ponta/amuleto é camada futura,
  // sem receita inventada agora).
  osso: ['fio', 'impacto'],
  pena: ['combustivel'],
  cinza: [],
  // Galho seco: longe das árvores, sem folha — combustível bom
  // e cabo/estrutura, mas NÃO vira espeto (seco pega fogo).
  galho_seco: ['cabo', 'combustivel', 'estrutura'],
  tripe: [],
  carne_queimada: ['comida'],
  patio: [],
  barco: [],
  peixe: ['comida'],
  papel: ['combustivel'],
  caderno: ['combustivel'],
  folha_projeto: ['combustivel'],
  prensa_papel: [],
  jangada: [],
  barco_motor: [],
  peixe_assado: ['comida'],
  torre_vigia: [],
  // Resina é matéria-prima inflamável; destilador/recipiente são
  // equipamento, não material de construção.
  resina: ['combustivel'],
  destilador: [],
  recipiente: [],
  combustivel: [],
};

/** Qualidade do material (0..2): entra no item criado, sem complicar. */
const MATERIAL_QUALITY: Partial<Record<ItemId, number>> = {
  concha: 0,
  pedra: 1,
  metal: 2,
  galho: 0,
  bambu: 1,
  madeira: 1,
  fibra: 0,
  erva: 0,
  flor: 0,
  fruta_dourada: 0,
  corda: 1,
  corda_grossa: 2,
  tabua: 1,
  tecido: 1,
  osso: 1,
  couro: 1,
  papel: 1,
};

export type ToolKind =
  | 'machado' | 'machado_grande'
  | 'adaga' | 'faca' | 'faca_pedra' | 'espada'
  | 'lanca' | 'lanca_longa'
  | 'picareta' | 'picareta_reforcada'
  | 'martelo' | 'martelo_pedra'
  | 'pa'
  | 'espeto'
  // v12: luz portátil e pesca.
  | 'tocha' | 'lampiao' | 'vara_pesca'
  // v13: arma de projeto desenhado na folha.
  | 'espada_longa';

export const TOOL_KINDS: ToolKind[] = [
  'machado', 'machado_grande', 'adaga', 'faca', 'faca_pedra',
  'espada', 'lanca', 'lanca_longa', 'picareta', 'picareta_reforcada',
  'martelo', 'martelo_pedra', 'pa', 'espeto', 'tocha', 'lampiao',
  'vara_pesca', 'espada_longa',
];

export const TOOL_META: Record<ToolKind, { label: string }> = {
  machado: { label: 'Machado de pedra' },
  machado_grande: { label: 'Machado grande' },
  adaga: { label: 'Adaga de pedra' },
  faca: { label: 'Faca curta de concha' },
  faca_pedra: { label: 'Faca de pedra' },
  espada: { label: 'Espada de pedra' },
  lanca: { label: 'Lança' },
  lanca_longa: { label: 'Lança longa' },
  picareta: { label: 'Picareta de pedra' },
  picareta_reforcada: { label: 'Picareta reforçada' },
  martelo: { label: 'Martelo' },
  martelo_pedra: { label: 'Martelo de pedra maciça' },
  pa: { label: 'Pá' },
  espeto: { label: 'Espeto de galho' },
  tocha: { label: 'Tocha' },
  lampiao: { label: 'Lampião rudimentar' },
  vara_pesca: { label: 'Vara de pesca' },
  espada_longa: { label: 'Espada longa' },
};

/** Teto de unidades por tipo no painel de construção. */
export const MAX_QTY_PER_TYPE = 12;

/** Teto de unidades excedentes reforçando um componente. */
export const MAX_REINFORCEMENT = 3;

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
   * Reforço por componente: unidades excedentes da receita que
   * entraram naquele encaixe (0..MAX_REINFORCEMENT). As unidades já
   * estão contadas em parts.qty — desmontar devolve tudo.
   */
  reinforcements?: Partial<Record<PartRole, number>>;
  /** Tocha/lampião: segundos de combustível restantes (v12). */
  fuel?: number;
  /** Tocha/lampião aceso agora (v12). */
  lit?: boolean;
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
    fruta_dourada: 0, erva: 0, bambu: 0, flor: 0,
    madeira: 0, tabua: 0, metal: 0, corda: 0, corda_grossa: 0,
    fogueira: 0, fogueira_grande: 0, abrigo: 0, abrigo_reforcado: 0,
    tecido: 0, mesa: 0, concha_agua: 0,
    carne_crua: 0, carne_assada: 0, couro: 0, osso: 0, pena: 0, cinza: 0,
    galho_seco: 0, tripe: 0, carne_queimada: 0, patio: 0, barco: 0, peixe: 0,
    papel: 0, caderno: 0, folha_projeto: 0, prensa_papel: 0, jangada: 0, barco_motor: 0,
    peixe_assado: 0, torre_vigia: 0,
    resina: 0, destilador: 0, recipiente: 0, combustivel: 0,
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
  /** Dentro/perto do pátio do aparato (construção grande). */
  nearYard?: boolean;
  /** Melhorias já construídas no aparato (Camada 6). */
  apparatus?: Partial<Record<'elevacao' | 'roldana' | 'cobertura', boolean>>;
}

export interface ConstructionResult {
  ok: boolean;
  /** O que sai: item empilhável ou ferramenta com partes. */
  product?:
    | { item: ItemId }
    | {
        tool: ToolKind;
        parts: ItemPart[];
        quality: number;
        reinforcements: Partial<Record<PartRole, number>>;
      };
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

/** Ferramentas que servem de auxílio de corte (talhar, entalhar). */
const CUTTING_AID: ToolKind[] = ['faca', 'faca_pedra', 'adaga', 'espada', 'machado', 'machado_grande'];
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
  // Marcas COMBINAM (v24): auxílio adequado + material melhor na
  // mesma parte multiplicam a resistência, e o nome diz os dois —
  // nada de número escondido. Desmontar devolve a parte marcada.
  const marks: Array<{ trait: string; wearFactor: number }> = [];
  if (role === 'cabo' && aid) marks.push({ trait: 'cabo talhado', wearFactor: 0.62 });
  if (role === 'cabo' && item === 'madeira') marks.push({ trait: 'cabo de madeira maciça', wearFactor: 0.82 });
  if (role === 'cabo' && item === 'bambu') marks.push({ trait: 'cabo de bambu', wearFactor: 0.8 });
  if (role === 'amarra' && item === 'corda_grossa') marks.push({ trait: 'amarra de corda grossa', wearFactor: 0.55 });
  if (role === 'amarra' && item === 'corda') marks.push({ trait: 'amarra de corda', wearFactor: 0.78 });
  if (role === 'amarra' && item === 'tecido') marks.push({ trait: 'amarra de tecido', wearFactor: 0.88 });
  if ((role === 'lamina' || role === 'cabeca' || role === 'cunha') && item === 'metal') {
    marks.push({
      trait: role === 'lamina' ? 'ponta de metal' : 'reforço de metal',
      wearFactor: 0.72,
    });
  }
  if ((role === 'lamina' || role === 'cabeca' || role === 'cunha') && aid) {
    marks.push({
      trait: role === 'lamina' ? 'fio talhado' : 'cabeça moldada',
      wearFactor: 0.78,
    });
  }
  if (role === 'reforco' && item === 'tabua') marks.push({ trait: 'reforço de tábua', wearFactor: 0.8 });
  if (role === 'reforco' && aid) marks.push({ trait: 'reforço entalhado', wearFactor: 0.75 });
  if (marks.length === 0) return {};
  return {
    trait: marks.map((m) => m.trait).join(' + '),
    wearFactor: Math.max(0.3, marks.reduce((acc, m) => acc * m.wearFactor, 1)),
  };
}

/**
 * Encaixe de uma receita: papel do componente, materiais que cabem
 * nele (substituição de material) e quantidade EXATA que define o
 * item. Unidade acima da quantidade, no mesmo encaixe, reforça.
 */
export interface RecipeSlot {
  role: PartRole;
  materials: ItemId[];
  qty: number;
  /** Nome do encaixe na origem da parte ("ponta", "cabo longo"…). */
  origin: string;
  /**
   * Qualidade mínima de TODA unidade do encaixe (amarra: fibra 0,
   * tecido/corda 1, corda grossa 2). Martelo pede corda de verdade;
   * machado grande e abrigo reforçado pedem corda grossa.
   */
  minTier?: number;
}

export interface RecipeDef {
  /** Chave da descoberta/diário/livro. */
  key: string;
  tool?: ToolKind;
  item?: ItemId;
  slots: RecipeSlot[];
  /** Auxílio exigido (ou mesa de trabalho perto). Sem ele: falha. */
  aid?: 'corte' | 'impacto';
  /** Construção grande: exige mesa perto OU pátio do aparato. */
  bigBuild?: boolean;
  /**
   * Ferramenta guarda componentes: excedente reforça. Item
   * empilhável/colocável não guarda: quantidade exata, sem excedente.
   */
  allowSurplus: boolean;
  /** Receita legível com quantidades, para livro e diário. */
  recipe: string;
  message?: string;
}

/** Famílias de material por encaixe — substituição é trocar dentro dela. */
const FIO_DURO: ItemId[] = ['pedra', 'metal'];
const FIO: ItemId[] = ['pedra', 'metal', 'concha'];
const CABO: ItemId[] = ['galho', 'galho_seco', 'madeira', 'bambu'];
const AMARRA: ItemId[] = ['fibra', 'erva', 'tecido', 'corda', 'corda_grossa'];
const ESTRUTURA: ItemId[] = ['galho', 'galho_seco', 'madeira', 'tabua', 'bambu'];
const TAMPO: ItemId[] = ['tabua', 'madeira'];

/** Qualidade da amarra: fibra solta 0, tecido/corda 1, corda grossa 2. */
const BINDING_TIER: Partial<Record<ItemId, number>> = {
  fibra: 0, erva: 0, tecido: 1, corda: 1, corda_grossa: 2,
};

/**
 * Tabela de receitas — a quantidade exata por encaixe DEFINE o item
 * (decisão do Thiago, estilo Minecraft). Variações grandes têm
 * receita própria com quantidades maiores; reforço é o excedente
 * sobre qualquer receita, sem duplicar caminho para o mesmo item.
 */
export const RECIPES: RecipeDef[] = [
  // --- Cordas (empilhável: quantidade exata) ---
  {
    key: 'corda', item: 'corda', allowSurplus: false,
    recipe: '3× fibra',
    slots: [{ role: 'amarra', materials: ['fibra'], qty: 3, origin: 'fibra trançada' }],
    message: 'Você trançou uma corda!',
  },
  {
    key: 'corda_grossa', item: 'corda_grossa', allowSurplus: false,
    recipe: '5× fibra — ou 2× corda — ou 1× corda + 3× fibra',
    slots: [{ role: 'amarra', materials: ['fibra'], qty: 5, origin: 'fibra trançada' }],
    message: 'Você trançou uma corda grossa!',
  },
  {
    key: 'corda_grossa', item: 'corda_grossa', allowSurplus: false,
    recipe: '5× fibra — ou 2× corda — ou 1× corda + 3× fibra',
    slots: [{ role: 'amarra', materials: ['corda'], qty: 2, origin: 'corda torcida' }],
    message: 'Você trançou duas cordas numa corda grossa!',
  },
  {
    key: 'corda_grossa', item: 'corda_grossa', allowSurplus: false,
    recipe: '5× fibra — ou 2× corda — ou 1× corda + 3× fibra',
    slots: [
      { role: 'amarra', materials: ['corda'], qty: 1, origin: 'corda' },
      { role: 'reforco', materials: ['fibra'], qty: 3, origin: 'fibra de reforço' },
    ],
    message: 'Você reforçou a corda com fibra: corda grossa!',
  },
  // --- Fogueiras (colocável: quantidade exata) ---
  {
    key: 'fogueira', item: 'fogueira', allowSurplus: false,
    recipe: '3× pedra + 3× lenha (galho/madeira/tábua)',
    slots: [
      { role: 'reforco', materials: ['pedra'], qty: 3, origin: 'círculo de pedras' },
      { role: 'cabo', materials: ESTRUTURA, qty: 3, origin: 'lenha' },
    ],
    message: 'Você montou o kit da fogueira! Arme no chão pela mochila, em local nivelado — ela nasce apagada.',
  },
  {
    key: 'fogueira_grande', item: 'fogueira_grande', allowSurplus: false,
    recipe: '5× pedra + 5× lenha (galho/madeira/tábua)',
    slots: [
      { role: 'reforco', materials: ['pedra'], qty: 5, origin: 'círculo de pedras' },
      { role: 'cabo', materials: ESTRUTURA, qty: 5, origin: 'lenha' },
    ],
    message: 'Você montou o kit da fogueira grande! Arme no chão pela mochila, em local nivelado — ela nasce apagada.',
  },
  // --- Mesa e abrigos (colocável: quantidade exata) ---
  {
    key: 'mesa', item: 'mesa', allowSurplus: false,
    recipe: '2× tábua/madeira (tampo) + 2× galho/madeira/tábua (pernas) + 1× amarra',
    slots: [
      { role: 'reforco', materials: TAMPO, qty: 2, origin: 'tampo' },
      { role: 'cabo', materials: ESTRUTURA, qty: 2, origin: 'pernas' },
      { role: 'amarra', materials: AMARRA, qty: 1, origin: 'amarra' },
    ],
    message: 'Você construiu uma mesa de trabalho! Coloque no chão pela mochila.',
  },
  {
    key: 'abrigo', item: 'abrigo', allowSurplus: false, aid: 'corte',
    recipe: '6× estrutura (galho/madeira/tábua) + 1× corda',
    slots: [
      { role: 'cabo', materials: ESTRUTURA, qty: 6, origin: 'estrutura' },
      { role: 'amarra', materials: AMARRA, qty: 1, origin: 'amarra', minTier: 1 },
    ],
    message: 'Você construiu um abrigo simples! Coloque no chão pela mochila.',
  },
  {
    key: 'abrigo_reforcado', item: 'abrigo_reforcado', allowSurplus: false, aid: 'corte',
    recipe: '10× estrutura (galho/madeira/tábua) + 1× corda grossa',
    slots: [
      { role: 'cabo', materials: ESTRUTURA, qty: 10, origin: 'estrutura' },
      { role: 'amarra', materials: AMARRA, qty: 1, origin: 'amarra', minTier: 2 },
    ],
    message: 'Você construiu um abrigo reforçado! Coloque no chão pela mochila.',
  },
  // --- Ferramentas de corte curto (à mão) ---
  {
    key: 'faca_pedra', tool: 'faca_pedra', allowSurplus: true,
    recipe: '1× pedra + 1× galho (sem amarra)',
    slots: [
      { role: 'lamina', materials: FIO_DURO, qty: 1, origin: 'lâmina encaixada' },
      { role: 'cabo', materials: CABO, qty: 1, origin: 'cabo curto' },
    ],
  },
  {
    key: 'faca', tool: 'faca', allowSurplus: true,
    recipe: '1× concha + 1× galho + 1× fibra',
    slots: [
      { role: 'lamina', materials: ['concha'], qty: 1, origin: 'lâmina de concha' },
      { role: 'cabo', materials: CABO, qty: 1, origin: 'cabo curto' },
      { role: 'amarra', materials: AMARRA, qty: 1, origin: 'amarra' },
    ],
  },
  {
    // Adaga é SÓ de pedra (ou metal): concha não aguenta esse serviço.
    key: 'adaga', tool: 'adaga', allowSurplus: true,
    recipe: '1× pedra + 1× galho + 1× fibra',
    slots: [
      { role: 'lamina', materials: FIO_DURO, qty: 1, origin: 'lâmina' },
      { role: 'cabo', materials: CABO, qty: 1, origin: 'cabo curto' },
      { role: 'amarra', materials: AMARRA, qty: 1, origin: 'amarra' },
    ],
  },
  {
    key: 'espada', tool: 'espada', allowSurplus: true, aid: 'corte',
    recipe: '2× pedra + 1× galho + 1× fibra',
    slots: [
      { role: 'lamina', materials: FIO, qty: 2, origin: 'lâmina longa' },
      { role: 'cabo', materials: CABO, qty: 1, origin: 'punho' },
      { role: 'amarra', materials: AMARRA, qty: 1, origin: 'amarra' },
    ],
  },
  // --- Machado e variação grande ---
  {
    key: 'machado', tool: 'machado', allowSurplus: true, aid: 'corte',
    recipe: '2× pedra + 2× galho + 1× fibra',
    slots: [
      { role: 'lamina', materials: FIO_DURO, qty: 2, origin: 'lâmina' },
      { role: 'cabo', materials: CABO, qty: 2, origin: 'cabo' },
      { role: 'amarra', materials: AMARRA, qty: 1, origin: 'amarra' },
    ],
  },
  {
    key: 'machado_grande', tool: 'machado_grande', allowSurplus: true, aid: 'corte',
    recipe: '2× pedra + 3× galho + 1× corda grossa',
    slots: [
      { role: 'lamina', materials: FIO_DURO, qty: 2, origin: 'lâmina grande' },
      { role: 'cabo', materials: CABO, qty: 3, origin: 'cabo grosso' },
      { role: 'amarra', materials: AMARRA, qty: 1, origin: 'amarra muito firme', minTier: 2 },
    ],
  },
  // --- Lança e variação longa ---
  {
    key: 'lanca', tool: 'lanca', allowSurplus: true, aid: 'corte',
    recipe: '1× pedra + 3× galho + 1× fibra',
    slots: [
      { role: 'lamina', materials: FIO, qty: 1, origin: 'ponta' },
      { role: 'cabo', materials: CABO, qty: 3, origin: 'haste' },
      { role: 'amarra', materials: AMARRA, qty: 1, origin: 'amarra' },
    ],
  },
  {
    key: 'lanca_longa', tool: 'lanca_longa', allowSurplus: true, aid: 'corte',
    recipe: '1× pedra + 4× galho + 1× fibra',
    slots: [
      { role: 'lamina', materials: FIO, qty: 1, origin: 'ponta' },
      { role: 'cabo', materials: CABO, qty: 4, origin: 'haste longa' },
      { role: 'amarra', materials: AMARRA, qty: 1, origin: 'amarra' },
    ],
  },
  // --- Picareta e variação reforçada ---
  {
    key: 'picareta', tool: 'picareta', allowSurplus: true, aid: 'impacto',
    recipe: '3× pedra + 2× galho + 1× fibra',
    slots: [
      { role: 'lamina', materials: FIO_DURO, qty: 3, origin: 'ponta' },
      { role: 'cabo', materials: CABO, qty: 2, origin: 'cabo longo' },
      { role: 'amarra', materials: AMARRA, qty: 1, origin: 'amarra' },
    ],
  },
  {
    key: 'picareta_reforcada', tool: 'picareta_reforcada', allowSurplus: true, aid: 'impacto',
    recipe: '4× pedra + 2× galho + 1× corda grossa',
    slots: [
      { role: 'lamina', materials: FIO_DURO, qty: 4, origin: 'ponta reforçada' },
      { role: 'cabo', materials: CABO, qty: 2, origin: 'cabo longo' },
      { role: 'amarra', materials: AMARRA, qty: 1, origin: 'amarra muito firme', minTier: 2 },
    ],
  },
  // --- Martelo e variação maciça (amarra de corda, 2 unidades) ---
  {
    key: 'martelo', tool: 'martelo', allowSurplus: true,
    recipe: '2× pedra + 1× galho + 2× corda',
    slots: [
      { role: 'cabeca', materials: FIO_DURO, qty: 2, origin: 'cabeça' },
      { role: 'cabo', materials: CABO, qty: 1, origin: 'cabo' },
      { role: 'amarra', materials: AMARRA, qty: 2, origin: 'amarra', minTier: 1 },
    ],
  },
  {
    key: 'martelo_pedra', tool: 'martelo_pedra', allowSurplus: true, aid: 'impacto',
    recipe: '3× pedra + 1× galho + 2× corda',
    slots: [
      { role: 'cabeca', materials: FIO_DURO, qty: 3, origin: 'cabeça maciça' },
      { role: 'cabo', materials: CABO, qty: 1, origin: 'cabo' },
      { role: 'amarra', materials: AMARRA, qty: 2, origin: 'amarra', minTier: 1 },
    ],
  },
  // --- Pá (Camada 4): lâmina larga + cabo longo + amarra ---
  {
    key: 'pa', tool: 'pa', allowSurplus: true, aid: 'corte',
    recipe: '1× pedra/madeira/tábua larga + 2× galho + 2× fibra',
    slots: [
      { role: 'cabeca', materials: ['pedra', 'madeira', 'tabua', 'metal'], qty: 1, origin: 'lâmina larga' },
      { role: 'cabo', materials: CABO, qty: 2, origin: 'cabo longo' },
      // Amarra dupla: lâmina larga solta na terra arrebenta fibra simples.
      { role: 'amarra', materials: AMARRA, qty: 2, origin: 'amarra dupla' },
    ],
  },
  // --- Assar de verdade (v11): espeto preparado + tripé ---
  {
    // Espeto NÃO é qualquer galho: só o GALHO fresco (caído perto
    // de árvore ou removido dela), e só depois de PREPARADO —
    // descascado e apontado com ferramenta de corte (a mesa não
    // substitui o corte: sem faca/adaga/espada/machado, falha sem
    // dica). Galho seco é outro tipo: combustível, nunca espeto.
    key: 'espeto', tool: 'espeto', allowSurplus: true, aid: 'corte',
    recipe: '1× galho, descascado e apontado com ferramenta de corte',
    slots: [
      { role: 'cabo', materials: ['galho'], qty: 1, origin: 'galho descascado e apontado' },
    ],
    message: 'Você preparou um espeto de galho! Espete a carne e segure sobre o fogo.',
  },
  {
    key: 'tripe', item: 'tripe', allowSurplus: false,
    recipe: '3× galho + 1× amarra (fibra/corda)',
    slots: [
      { role: 'cabo', materials: ESTRUTURA, qty: 3, origin: 'pernas do tripé' },
      { role: 'amarra', materials: AMARRA, qty: 1, origin: 'amarra do topo' },
    ],
    message: 'Você amarrou um tripé de churrasco! Monte sobre uma fogueira e pendure a carne.',
  },
  // --- Camada 5: pátio do aparato (base fixa evolutiva) ---
  {
    key: 'patio', item: 'patio', allowSurplus: false,
    recipe: '4× estrutura (galho/madeira/tábua) + 2× pedra + 1× corda',
    slots: [
      { role: 'cabo', materials: ESTRUTURA, qty: 4, origin: 'estacas do pátio' },
      { role: 'reforco', materials: ['pedra'], qty: 2, origin: 'pedras de delimitação' },
      { role: 'amarra', materials: AMARRA, qty: 1, origin: 'corda de delimitação', minTier: 1 },
    ],
    message: 'Você preparou o pátio do aparato! Escolha o lugar pela mochila, em chão firme e nivelado — é a base fixa onde os troncos se empilham.',
  },
  // --- v12: tocha, lampião, vara de pesca e barco ---
  {
    // Tocha: cabo seco com mecha de fibra/tecido enrolada na
    // ponta — o combustível é o das partes (sistema da fogueira).
    key: 'tocha', tool: 'tocha', allowSurplus: true,
    recipe: '1× galho seco/madeira + 2× fibra/tecido (mecha)',
    slots: [
      { role: 'cabo', materials: ['galho_seco', 'madeira', 'bambu'], qty: 1, origin: 'cabo da tocha' },
      { role: 'amarra', materials: ['fibra', 'tecido', 'erva'], qty: 2, origin: 'mecha enrolada' },
    ],
    message: 'Você fez uma tocha! Clique com ela na mão para acender — na fogueira pega na hora; sem fogo, é fricção. Chuva e água apagam.',
  },
  {
    // Lampião rudimentar: cuba de concha sobre base de pedra,
    // pavio de fibra e alça de galho — chama protegida, dura
    // mais que a tocha e pode ficar no chão ou pendurado.
    key: 'lampiao', tool: 'lampiao', allowSurplus: true,
    recipe: '1× pedra (base) + 2× concha (cuba) + 1× galho (alça) + 1× fibra/tecido (pavio)',
    slots: [
      { role: 'cabeca', materials: ['pedra'], qty: 1, origin: 'base de pedra' },
      { role: 'lamina', materials: ['concha'], qty: 2, origin: 'cuba de conchas' },
      { role: 'cabo', materials: CABO, qty: 1, origin: 'alça' },
      { role: 'amarra', materials: ['fibra', 'tecido', 'erva'], qty: 1, origin: 'pavio' },
    ],
    message: 'Você fez um lampião rudimentar! A chama vai protegida na cuba: dura mais, a chuva não apaga e dá para deixar no chão ou pendurar no abrigo pela mochila.',
  },
  {
    key: 'vara_pesca', tool: 'vara_pesca', allowSurplus: true, aid: 'corte',
    recipe: '2× galho/bambu + 1× corda (linha) + 1× pedra (anzol lascado)',
    slots: [
      { role: 'cabo', materials: ['galho', 'bambu'], qty: 2, origin: 'vara emendada' },
      { role: 'amarra', materials: AMARRA, qty: 1, origin: 'linha', minTier: 1 },
      { role: 'lamina', materials: ['pedra', 'metal', 'osso'], qty: 1, origin: 'anzol lascado' },
    ],
    message: 'Você fez uma vara de pesca! Mire na água e clique para lançar; quando a boia afundar, clique de novo para fisgar.',
  },
  {
    // Barco: casco de peças amarradas — construção grande, pede
    // mesa de trabalho perto ou o pátio do aparato.
    key: 'barco', item: 'barco', allowSurplus: false, aid: 'corte', bigBuild: true,
    recipe: '5× tábua/madeira/bambu (casco) + 2× corda (amarração)',
    slots: [
      { role: 'cabo', materials: ['tabua', 'madeira', 'bambu'], qty: 5, origin: 'casco amarrado' },
      { role: 'amarra', materials: AMARRA, qty: 2, origin: 'amarração do casco', minTier: 1 },
    ],
    message: 'Você construiu um barco de troncos amarrados! Coloque na água pela mochila, mire nele e embarque — W rema, A/D vira, E desembarca.',
  },
  // --- v13: prensa de papel, caderno e folha de projeto ---
  {
    // Item exclusivo do papel: estrutura de tábua com pedra de
    // peso. Papel não sai na mão nem na mesa — só prensando
    // fibra macerada e molhada nela, secando com o tempo.
    key: 'prensa_papel', item: 'prensa_papel', allowSurplus: false, aid: 'corte',
    recipe: '2× tábua/madeira (pranchas) + 2× estrutura (pés) + 1× pedra (peso) + 1× amarra',
    slots: [
      { role: 'reforco', materials: TAMPO, qty: 2, origin: 'pranchas da prensa' },
      { role: 'cabo', materials: ESTRUTURA, qty: 2, origin: 'pés da prensa' },
      { role: 'cabeca', materials: ['pedra'], qty: 1, origin: 'pedra de peso' },
      { role: 'amarra', materials: AMARRA, qty: 1, origin: 'amarra da prensa' },
    ],
    message: 'Você construiu uma prensa de papel! Coloque no chão pela mochila e alimente com fibra e água da concha.',
  },
  {
    key: 'caderno', item: 'caderno', allowSurplus: false,
    recipe: '3× papel + 1× amarra na lombada',
    slots: [
      { role: 'reforco', materials: ['papel'], qty: 3, origin: 'folhas do caderno' },
      { role: 'amarra', materials: AMARRA, qty: 1, origin: 'lombada amarrada' },
    ],
    message: 'Você encadernou um caderno! Receitas completadas podem ser anotadas nas páginas em branco, na aba Diário.',
  },
  {
    key: 'folha_projeto', item: 'folha_projeto', allowSurplus: false,
    recipe: '2× papel + 1× fibra',
    slots: [
      { role: 'reforco', materials: ['papel'], qty: 2, origin: 'folha grande colada' },
      { role: 'amarra', materials: ['fibra'], qty: 1, origin: 'cola de fibra' },
    ],
    message: 'Você fez uma folha de projeto! Desenhe nela, na aba Construir, o que é grande demais para receita simples.',
  },
  // --- Camada 7: destilador primitivo e recipiente ---
  {
    // Estrutura processadora colocável, como a prensa: cuba e
    // serpentina de metal sobre pés de madeira, fornalha de
    // pedra embaixo. Resina destilada vira combustível refinado.
    key: 'destilador', item: 'destilador', allowSurplus: false, aid: 'corte',
    recipe: '2× metal (cuba e serpentina) + 2× tábua/madeira (pés) + 1× pedra (fornalha) + 1× amarra',
    slots: [
      { role: 'cabeca', materials: ['metal'], qty: 2, origin: 'cuba e serpentina do destilador' },
      { role: 'reforco', materials: TAMPO, qty: 2, origin: 'pés do destilador' },
      { role: 'cunha', materials: ['pedra'], qty: 1, origin: 'fornalha do destilador' },
      { role: 'amarra', materials: AMARRA, qty: 1, origin: 'amarra do destilador' },
    ],
    message: 'Você construiu um destilador primitivo! Coloque no chão pela mochila, alimente com resina raspada das árvores e lenha seca, e destile.',
  },
  {
    key: 'recipiente', item: 'recipiente', allowSurplus: false, aid: 'corte',
    recipe: '2× metal (corpo e tampa) + 1× corda (alça)',
    slots: [
      { role: 'cabeca', materials: ['metal'], qty: 2, origin: 'corpo e tampa do recipiente' },
      { role: 'amarra', materials: AMARRA, qty: 1, origin: 'alça do recipiente', minTier: 1 },
    ],
    message: 'Você fez um recipiente vazio! Enche no destilador — ou, se tiver coragem, no tanque dos navios do porto da vila. Vazio, ele é reutilizável.',
  },
];

/** Todas as chaves de receita, sem repetir variantes (criativo). */
export const ALL_RECIPE_KEYS: string[] = [
  ...new Set(RECIPES.map((recipe) => recipe.key)),
];

/** Receita legível de uma construção (livro/diário), com quantidades. */
export function recipeLine(key: string): string {
  return RECIPES.find((r) => r.key === key)?.recipe ?? '';
}

/** Nome do componente reforçado, conforme a ferramenta. */
function reinforcementLabel(kind: ToolKind, role: PartRole): string {
  if (role === 'lamina') {
    return kind === 'picareta' || kind === 'picareta_reforcada'
      || kind === 'lanca' || kind === 'lanca_longa'
      ? 'ponta reforçada'
      : 'lâmina reforçada';
  }
  if (role === 'cabeca') return 'cabeça reforçada';
  if (role === 'cabo') return 'cabo reforçado';
  if (role === 'amarra') return 'amarra reforçada';
  return 'reforço extra';
}

/**
 * Nome exibido da ferramenta: material do fio/cabeça manda na versão
 * (metal no lugar da pedra, concha fraca) e o reforço aparece —
 * "Picareta de metal · ponta reforçada +2".
 */
export function toolDisplayName(tool: CraftedItem): string {
  let label = TOOL_META[tool.kind].label;
  const head = tool.parts
    .filter((p) => p.role === 'lamina' || p.role === 'cabeca')
    .sort((a, b) => (MATERIAL_QUALITY[b.item] ?? 0) - (MATERIAL_QUALITY[a.item] ?? 0))[0];
  if (head?.item === 'metal' && !label.includes('metal')) {
    label = label.includes('de pedra')
      ? label.replace('de pedra maciça', 'de metal').replace('de pedra', 'de metal')
      : `${label} de metal`;
  } else if (head?.item === 'concha' && tool.kind !== 'faca') {
    label = label.includes('de pedra')
      ? label.replace('de pedra', 'de concha')
      : `${label} de concha`;
  }
  const suffix = (Object.entries(tool.reinforcements ?? {}) as Array<[PartRole, number]>)
    .filter(([, level]) => level > 0)
    .map(([role, level]) => `${reinforcementLabel(tool.kind, role)} +${level}`);
  return suffix.length > 0 ? `${label} · ${suffix.join(' · ')}` : label;
}

interface RecipeMatch {
  def: RecipeDef;
  order: number;
  /** Unidades por encaixe e material. */
  allocation: Array<Map<ItemId, number>>;
  /** Excedente total sobre a receita (0 = receita exata). */
  surplus: number;
  reinforcements: Partial<Record<PartRole, number>>;
}

/**
 * Tenta encaixar a seleção numa receita: cada tipo selecionado tem
 * que caber num encaixe, cada encaixe recebe pelo menos a quantidade
 * da receita e no máximo receita + teto de reforço. Tipo fora dos
 * encaixes não entra — sem encaixe, sem construção.
 */
function matchRecipe(
  sel: ConstructionSelection,
  def: RecipeDef,
  order: number,
): RecipeMatch | null {
  const types = ITEM_IDS.filter((id) => qty(sel, id) > 0);
  const cap = def.allowSurplus ? MAX_REINFORCEMENT : 0;
  const eligible = types.map((id) =>
    def.slots
      .map((slot, i) => ({ slot, i }))
      .filter(({ slot }) =>
        slot.materials.includes(id)
        && (slot.minTier === undefined || (BINDING_TIER[id] ?? 0) >= slot.minTier))
      .map(({ i }) => i),
  );
  if (eligible.some((slots) => slots.length === 0)) return null;

  const totals = def.slots.map(() => 0);
  const allocation: Array<Map<ItemId, number>> = def.slots.map(() => new Map());
  let best: RecipeMatch | null = null;

  const consider = (): void => {
    if (def.slots.some((slot, i) => totals[i] < slot.qty)) return;
    const surplus = def.slots.reduce((sum, slot, i) => sum + (totals[i] - slot.qty), 0);
    if (best && surplus >= best.surplus) return;
    const reinforcements: Partial<Record<PartRole, number>> = {};
    def.slots.forEach((slot, i) => {
      const extra = totals[i] - slot.qty;
      if (extra > 0) {
        reinforcements[slot.role] = (reinforcements[slot.role] ?? 0) + extra;
      }
    });
    best = {
      def,
      order,
      allocation: allocation.map((m) => new Map(m)),
      surplus,
      reinforcements,
    };
  };

  const assignType = (typeIndex: number): void => {
    if (typeIndex >= types.length) {
      consider();
      return;
    }
    const id = types[typeIndex];
    const units = qty(sel, id);
    const slots = eligible[typeIndex];
    const distribute = (slotPos: number, left: number): void => {
      if (slotPos >= slots.length) {
        if (left === 0) assignType(typeIndex + 1);
        return;
      }
      const i = slots[slotPos];
      const room = def.slots[i].qty + cap - totals[i];
      const maxTake = Math.min(left, room);
      for (let take = 0; take <= maxTake; take++) {
        if (take > 0) {
          totals[i] += take;
          allocation[i].set(id, take);
        }
        distribute(slotPos + 1, left - take);
        if (take > 0) {
          totals[i] -= take;
          allocation[i].delete(id);
        }
      }
    };
    distribute(0, units);
  };
  assignType(0);
  return best;
}

/** Falha de construção: neutra, sem dica do que falta (regra do Thiago). */
export const CONSTRUCTION_FAIL_MESSAGE = 'Não deu certo.';

function fail(): ConstructionResult {
  return { ok: false, consumed: {}, message: CONSTRUCTION_FAIL_MESSAGE };
}

/**
 * Avalia uma combinação pelas receitas: a quantidade exata por
 * encaixe define o item, excedente no mesmo encaixe reforça (teto
 * por componente), material substituído muda a versão. Receita
 * exata tem prioridade sobre qualquer leitura com excedente — e se
 * a receita exata pede auxílio/mesa e não há, falha sem reinterpretar
 * a combinação como outra coisa. Nunca consome em caso de falha e
 * nunca dá dica: só "Não deu certo.".
 *
 * Construção à mão é LIMITADA (regra do Thiago): à mão só o simples
 * (cordas, faca de pedra, faca curta de concha, adaga, fogueiras,
 * martelo e a mesa). O resto pede auxílio de corte/impacto presente
 * ou mesa de trabalho perto; auxílio marca resistência nos
 * componentes (cabo talhado etc.) e desgasta um pouco ao ajudar.
 */
/**
 * Teto do progresso no contexto atual (v13): à mão, construção
 * complexa sem auxílio/mesa trava antes de completar — o progresso
 * para de subir sem dizer o que falta nem por quê. Na mesa (ou com
 * auxílio presente) o teto é 100%. Construção grande fora da
 * mesa/pátio trava mais cedo; espeto sem corte, também.
 */
export function recipeContextCap(
  def: RecipeDef,
  ctx: ConstructionContext = {},
): number {
  const aid = def.aid === 'corte'
    ? aidAvailable(ctx, CUTTING_AID)
    : def.aid === 'impacto'
      ? aidAvailable(ctx, IMPACT_AID)
      : null;
  if (def.key === 'espeto' && !aid) return 0.55;
  if (def.bigBuild && !ctx.nearWorkbench && ctx.nearYard !== true) return 0.45;
  if (def.aid && !aid && !ctx.nearWorkbench) return 0.65;
  return 1;
}

export function evaluateConstruction(
  sel: ConstructionSelection,
  ctx: ConstructionContext = {},
): ConstructionResult {
  const types = ITEM_IDS.filter((id) => qty(sel, id) > 0);
  if (types.length === 0) return fail();
  if (types.length > MAX_COMPONENTS) return fail();

  const matches = RECIPES
    .map((def, order) => matchRecipe(sel, def, order))
    .filter((m): m is RecipeMatch => m !== null)
    .sort((a, b) => a.surplus - b.surplus || a.order - b.order);
  const match = matches[0];
  if (!match) return fail();
  const { def } = match;

  const aid = def.aid === 'corte'
    ? aidAvailable(ctx, CUTTING_AID)
    : def.aid === 'impacto'
      ? aidAvailable(ctx, IMPACT_AID)
      : null;
  // Sem auxílio/mesa/pátio que a receita pede: falha sem dica,
  // como qualquer construção (mesmo teto do progresso exibido).
  if (recipeContextCap(def, ctx) < 1) return fail();
  // Auxílio presente ajuda mesmo quando a mesa dispensaria: marca
  // resistência. Sem requisito, auxílio de corte talha o cabo.
  const helpAid = aid ?? aidAvailable(ctx, CUTTING_AID);

  const consumed: Partial<Record<ItemId, number>> = {};
  for (const id of types) consumed[id] = qty(sel, id);

  if (def.item) {
    return {
      ok: true,
      product: { item: def.item },
      consumed,
      message: def.message ?? `Você construiu: ${ITEM_META[def.item].label}!`,
      discovery: def.key,
      aidUsed: def.aid ? (aid ?? undefined) : undefined,
    };
  }

  const kind = def.tool!;
  const parts: ItemPart[] = [];
  def.slots.forEach((slot, i) => {
    for (const [item, units] of match.allocation[i]) {
      const trait = traitFor(slot.role, item, helpAid);
      // Lâmina de concha desgasta rápido, mesmo reforçada/amarrada.
      const fragile = slot.role === 'lamina' && item === 'concha' ? 1.45 : undefined;
      parts.push({
        role: slot.role,
        item,
        qty: units,
        origin: `${slot.origin} de ${ITEM_META[item].label.toLowerCase()}`,
        condition: 1,
        trait: trait.trait,
        wearFactor: fragile !== undefined
          ? Math.max(fragile, trait.wearFactor ?? 0)
          : trait.wearFactor,
      });
    }
  });

  const qualityBase = parts.reduce(
    (sum, part) => sum + (MATERIAL_QUALITY[part.item] ?? 0) * part.qty,
    0,
  ) / Math.max(1, parts.reduce((sum, part) => sum + part.qty, 0));
  const quality = Math.min(2, Math.round(qualityBase + (helpAid ? 0.5 : 0)));
  const display = toolDisplayName({
    id: '', kind, parts, quality, reinforcements: match.reinforcements,
  });
  const traits = [...new Set(parts.map((part) => part.trait).filter(Boolean))];
  const durability = toolDurabilityHits({
    id: '', kind, parts: parts.map((p) => ({ ...p })), quality,
    reinforcements: match.reinforcements,
  });
  return {
    ok: true,
    product: { tool: kind, parts, quality, reinforcements: match.reinforcements },
    consumed,
    message:
      `Você construiu: ${display}` +
      `${quality >= 2 ? ' (excelente)' : quality === 1 ? ' (boa)' : ''}` +
      `${traits.length > 0 ? ` — ${traits.join(', ')}` : ''}` +
      ` · resistência ~${durability} usos!`,
    discovery: def.key,
    aidUsed: def.aid ? (aid ?? undefined) : undefined,
  };
}

/** Nome antigo, mantido para compatibilidade interna. */
export const evaluateFusion = evaluateConstruction;

/**
 * Construção com progresso (v13, desenho do Thiago): o jogador
 * escolhe o que pretende criar entre o básico e o já descoberto,
 * sem ver a receita; conforme os recursos certos entram, o
 * progresso sobe — mostrando QUANTO falta, nunca O QUÊ. Item
 * errado ou excedente além do reforço derruba o progresso.
 * Ferramenta não liberada fica oculta: começa pelas básicas e
 * abre conforme descobre (ou lê no livro/página). Modo INVENTAR
 * continua sendo o experimento livre de sempre, sem progresso.
 */
export const BASIC_CRAFT_KEYS = [
  'corda', 'faca_pedra', 'faca', 'adaga', 'fogueira', 'martelo',
  'mesa', 'tocha', 'tripe',
] as const;

export interface CraftTarget {
  key: string;
  label: string;
  icon: string;
  basic: boolean;
}

/** Alvos visíveis: básicos sempre; o resto só liberado/descoberto. */
export function craftTargets(known: ReadonlySet<string>): CraftTarget[] {
  const seen = new Set<string>();
  const out: CraftTarget[] = [];
  for (const def of RECIPES) {
    if (seen.has(def.key)) continue;
    seen.add(def.key);
    const basic = (BASIC_CRAFT_KEYS as readonly string[]).includes(def.key);
    if (!basic && !known.has(def.key)) continue;
    out.push({
      key: def.key,
      label: def.item ? ITEM_META[def.item].label : TOOL_META[def.tool!].label,
      icon: def.item ?? def.tool ?? def.key,
      basic,
    });
  }
  // Básicos primeiro (começo do jogo), depois o liberado.
  return out.sort((a, b) => Number(b.basic) - Number(a.basic));
}

export interface SlotProgress {
  /** 0..1 só pelo material (antes do teto do contexto). */
  material: number;
  correct: number;
  required: number;
  valid: number;
  wrong: number;
  completeMaterial: boolean;
}

/**
 * Progresso material de uma seleção contra encaixes: conta o
 * máximo de unidades certas que cabem nos encaixes (material e
 * qualidade da amarra mandam), excedente válido reforça sem
 * passar de 100%, e unidade que não cabe em encaixe nenhum é
 * erro e derruba o progresso. Não diz o que falta.
 */
export function slotProgress(
  sel: ConstructionSelection,
  slots: readonly RecipeSlot[],
  allowSurplus: boolean,
): SlotProgress {
  const types = ITEM_IDS.filter((id) => qty(sel, id) > 0);
  const total = types.reduce((sum, id) => sum + qty(sel, id), 0);
  const required = slots.reduce((sum, slot) => sum + slot.qty, 0);
  if (total === 0 || required === 0) {
    return { material: 0, correct: 0, required, valid: 0, wrong: total, completeMaterial: false };
  }
  const eligible = (id: ItemId, slot: RecipeSlot): boolean =>
    slot.materials.includes(id)
    && (slot.minTier === undefined || (BINDING_TIER[id] ?? 0) >= slot.minTier);
  // flow[tipo][encaixe]: alocação corrente; aumento unidade a
  // unidade com remanejamento (Kuhn com capacidades) — pequeno
  // (≤6 tipos, ≤4 encaixes) e exato, sem heurística que mente.
  const flow = types.map(() => slots.map(() => 0));
  const slotTotal = slots.map(() => 0);
  const augment = (
    typeIndex: number,
    capacity: readonly number[],
    visited: Set<number>,
  ): boolean => {
    for (let j = 0; j < slots.length; j++) {
      if (visited.has(j) || !eligible(types[typeIndex], slots[j])) continue;
      visited.add(j);
      if (slotTotal[j] < capacity[j]) {
        flow[typeIndex][j]++;
        slotTotal[j]++;
        return true;
      }
      for (let other = 0; other < types.length; other++) {
        if (other === typeIndex || flow[other][j] <= 0) continue;
        flow[other][j]--;
        slotTotal[j]--;
        if (augment(other, capacity, visited)) {
          flow[typeIndex][j]++;
          slotTotal[j]++;
          return true;
        }
        flow[other][j]++;
        slotTotal[j]++;
      }
    }
    return false;
  };
  const remaining = types.map((id) => qty(sel, id));
  // Primeiro o exigido pela receita; depois o excedente válido.
  const requiredCap = slots.map((slot) => slot.qty);
  for (let i = 0; i < types.length; i++) {
    while (remaining[i] > 0 && augment(i, requiredCap, new Set())) remaining[i]--;
  }
  const correct = slotTotal.reduce((sum, n) => sum + n, 0);
  if (allowSurplus) {
    const surplusCap = slots.map((slot) => slot.qty + MAX_REINFORCEMENT);
    for (let i = 0; i < types.length; i++) {
      while (remaining[i] > 0 && augment(i, surplusCap, new Set())) remaining[i]--;
    }
  }
  const valid = slotTotal.reduce((sum, n) => sum + n, 0);
  const wrong = total - valid;
  const completeMaterial = correct >= required && wrong === 0;
  const material = completeMaterial
    ? 1
    : Math.min(0.99, (correct / required) * (valid / total));
  return { material, correct, required, valid, wrong, completeMaterial };
}

export interface CraftProgress extends SlotProgress {
  /** Progresso exibido 0..1, já com o teto do contexto. */
  percent: number;
  /** Teto do contexto (à mão complexo trava antes de 100%). */
  cap: number;
  /** Material completo E contexto liberando: dá para construir. */
  complete: boolean;
}

/** Progresso de um alvo escolhido (melhor variante da receita). */
export function craftTargetProgress(
  key: string,
  sel: ConstructionSelection,
  ctx: ConstructionContext = {},
): CraftProgress {
  const variants = RECIPES.filter((def) => def.key === key);
  let best: CraftProgress | null = null;
  for (const def of variants) {
    const slot = slotProgress(sel, def.slots, def.allowSurplus);
    const cap = recipeContextCap(def, ctx);
    const percent = Math.min(slot.material, cap);
    const candidate: CraftProgress = {
      ...slot, percent, cap,
      complete: slot.completeMaterial && cap >= 1,
    };
    if (!best || candidate.percent > best.percent
      || (candidate.percent === best.percent && candidate.material > best.material)) {
      best = candidate;
    }
  }
  return best ?? {
    material: 0, correct: 0, required: 0, valid: 0, wrong: 0,
    completeMaterial: false, percent: 0, cap: 1, complete: false,
  };
}

/** Desenho da combinação para o caderno: ícones e quantidades. */
export function recipeDrawing(
  key: string,
  selection?: ConstructionSelection,
): Array<{ item: ItemId; qty: number }> {
  if (selection && Object.keys(selection).length > 0) {
    return ITEM_IDS
      .filter((id) => qty(selection, id) > 0)
      .map((id) => ({ item: id, qty: qty(selection, id) }));
  }
  const def = RECIPES.find((r) => r.key === key);
  if (!def) return [];
  return def.slots.map((slot) => ({ item: slot.materials[0], qty: slot.qty }));
}

/**
 * Folha de projetos (v13): projeto grande é desenhado na folha
 * antes de construir — veículo básico e arma melhor agora, e a
 * estrutura pronta para o foguete depois (desenho futuro, ainda
 * sem peças nesta ilha). As partes entram na mesa ou no pátio do
 * aparato e o progresso sobe por partes, sem gabarito.
 */
export interface ProjectDef {
  key: string;
  label: string;
  icon: string;
  /** Desenho futuro: estrutura pronta, ainda não construível. */
  locked?: boolean;
  /** Melhoria do aparato que libera este projeto grande. */
  requiredUpgrade?: 'elevacao' | 'roldana' | 'cobertura';
  slots: RecipeSlot[];
  productItem?: ItemId;
  productTool?: ToolKind;
  message: string;
}

export const PROJECTS: ProjectDef[] = [
  {
    key: 'jangada_vela',
    label: 'Jangada com vela',
    icon: 'jangada',
    requiredUpgrade: 'elevacao',
    slots: [
      { role: 'cabo', materials: ['tabua', 'madeira', 'bambu'], qty: 8, origin: 'casco da jangada' },
      { role: 'reforco', materials: ['galho', 'madeira', 'bambu'], qty: 2, origin: 'mastro' },
      { role: 'amarra', materials: ['tecido'], qty: 2, origin: 'vela de tecido' },
      { role: 'amarra', materials: AMARRA, qty: 3, origin: 'amarração da jangada', minTier: 1 },
    ],
    productItem: 'jangada',
    message: 'Projeto completo: jangada com vela! Coloque na água pela mochila — a vela empurra bem mais que o remo.',
  },
  {
    key: 'espada_longa',
    label: 'Espada longa',
    icon: 'espada_longa',
    slots: [
      { role: 'lamina', materials: FIO_DURO, qty: 3, origin: 'lâmina longa projetada' },
      { role: 'cabo', materials: CABO, qty: 2, origin: 'punho longo' },
      { role: 'amarra', materials: AMARRA, qty: 1, origin: 'amarra firme', minTier: 2 },
    ],
    productTool: 'espada_longa',
    message: 'Projeto completo: espada longa! Alcance e corte acima da espada comum.',
  },
  {
    // Barco a motor (ideia do Thiago): casco maior que o barco a
    // remo, motor rudimentar a vapor/lenha desenhado na folha.
    // Progresso por partes no aparato/mesa, como todo projeto.
    key: 'barco_motor',
    label: 'Barco a motor',
    icon: 'barco_motor',
    requiredUpgrade: 'roldana',
    slots: [
      { role: 'cabo', materials: ['tabua', 'madeira'], qty: 10, origin: 'casco grande' },
      { role: 'cabeca', materials: ['metal'], qty: 4, origin: 'motor rudimentar' },
      { role: 'reforco', materials: ['metal'], qty: 2, origin: 'eixo e hélice' },
      { role: 'amarra', materials: AMARRA, qty: 2, origin: 'amarração do casco', minTier: 1 },
      { role: 'cunha', materials: ['galho_seco', 'madeira', 'tabua'], qty: 3, origin: 'lenha da caldeira' },
    ],
    productItem: 'barco_motor',
    message: 'Projeto completo: barco a motor! Casco grande e motor rudimentar a lenha — abasteça a caldeira com lenha seca ou madeira e acelere.',
  },
  {
    key: 'torre_vigia',
    label: 'Torre de vigia',
    icon: 'torre_vigia',
    requiredUpgrade: 'cobertura',
    slots: [
      { role: 'cabo', materials: ['galho', 'madeira', 'tabua', 'bambu'], qty: 12, origin: 'pernas e travessas da torre' },
      { role: 'reforco', materials: ['tabua', 'madeira'], qty: 4, origin: 'plataforma da torre' },
      { role: 'amarra', materials: AMARRA, qty: 3, origin: 'amarração da torre', minTier: 2 },
      { role: 'cunha', materials: ['pedra'], qty: 2, origin: 'base de pedra da torre' },
    ],
    productItem: 'torre_vigia',
    message: 'Projeto completo: torre de vigia! Coloque no chão pela mochila e suba pela escada para enxergar longe.',
  },
  {
    // Estrutura pronta para a era do foguete: o desenho existe,
    // as peças ainda não — nada de construir foguete nesta camada.
    key: 'foguete',
    label: 'Foguete (desenho futuro)',
    icon: 'folha_projeto',
    locked: true,
    slots: [],
    message: 'Ainda é só desenho: as peças do foguete não existem nesta ilha.',
  },
];

/** Todas as chaves de projeto, inclusive o desenho futuro. */
export const ALL_PROJECT_KEYS: string[] = PROJECTS.map((p) => p.key);

/**
 * Motor rudimentar do barco a motor: caldeira a lenha. Cada
 * unidade de combustível rende segundos de motor; velocidade e
 * consumo crescem juntos (acelerar fundo queima mais rápido).
 */
export const MOTOR_FUEL_SECONDS: Partial<Record<ItemId, number>> = {
  galho_seco: 45,
  bambu: 60,
  madeira: 90,
  tabua: 90,
  galho: 25,
};
export const MOTOR_MAX_SPEED = 9.5;
export const MOTOR_INITIAL_FUEL = 135;

export function projectByKey(key: string): ProjectDef | null {
  return PROJECTS.find((project) => project.key === key) ?? null;
}

/** Progresso de um projeto desenhado, por partes depositadas. */
export function projectProgress(
  key: string,
  sel: ConstructionSelection,
  ctx: ConstructionContext = {},
): CraftProgress {
  const project = projectByKey(key);
  if (!project || project.locked) {
    return {
      material: 0, correct: 0, required: 0, valid: 0, wrong: 0,
      completeMaterial: false, percent: 0, cap: 0, complete: false,
    };
  }
  const slot = slotProgress(sel, project.slots, false);
  // Projeto grande pede a melhoria certa do aparato: elevação
  // para a jangada, roldana para o motor, cobertura para a torre.
  // Sem ela o progresso trava (a folha mostra o que falta erguer).
  const cap = project.requiredUpgrade
    ? (ctx.nearYard && ctx.apparatus?.[project.requiredUpgrade] ? 1 : 0.45)
    : (ctx.nearWorkbench || ctx.nearYard ? 1 : 0.45);
  return {
    ...slot,
    percent: Math.min(slot.material, cap),
    cap,
    complete: slot.completeMaterial && cap >= 1,
  };
}

/**
 * Partes da arma de projeto a partir das unidades depositadas:
 * cada unidade entra no encaixe dela, com a condição que tinha.
 */
export function projectToolParts(
  key: string,
  units: readonly AllocatedUnit[],
): ItemPart[] {
  const project = projectByKey(key);
  if (!project) return [];
  const pool = [...units];
  const parts: ItemPart[] = [];
  for (const slot of project.slots) {
    let need = slot.qty;
    const byItem = new Map<string, ItemPart>();
    while (need > 0) {
      const idx = pool.findIndex((unit) =>
        slot.materials.includes(unit.item)
        && (slot.minTier === undefined
          || (BINDING_TIER[unit.item] ?? 0) >= slot.minTier));
      if (idx < 0) break;
      const unit = pool.splice(idx, 1)[0];
      const trait = traitFor(slot.role, unit.item, null);
      const mapKey = `${unit.item}|${unit.condition.toFixed(6)}`;
      const existing = byItem.get(mapKey);
      if (existing) existing.qty++;
      else {
        byItem.set(mapKey, {
          role: slot.role,
          item: unit.item,
          qty: 1,
          origin: `${slot.origin} de ${ITEM_META[unit.item].label.toLowerCase()}`,
          condition: unit.condition,
          trait: unit.trait ?? trait.trait,
          wearFactor: unit.wearFactor ?? trait.wearFactor,
        });
      }
      need--;
    }
    parts.push(...byItem.values());
  }
  return parts;
}

/**
 * Caderno do jogador (v13): folhas amarradas na lombada guardam
 * receitas completadas a 100% — anotar é escolha e consome uma
 * página em branco; papel novo adiciona página ao mesmo caderno.
 */
export interface NotebookNote {
  key: string;
  selection: ConstructionSelection;
}

export interface NotebookState {
  pages: number;
  notes: NotebookNote[];
}

export function normalizeNotebook(raw: unknown): NotebookState | null {
  if (!raw || typeof raw !== 'object') return null;
  const data = raw as Partial<NotebookState>;
  const notes: NotebookNote[] = [];
  if (Array.isArray(data.notes)) {
    for (const note of data.notes) {
      if (!note || typeof note.key !== 'string') continue;
      const selection: ConstructionSelection = {};
      if (note.selection && typeof note.selection === 'object') {
        for (const id of ITEM_IDS) {
          const value = note.selection[id];
          if (typeof value === 'number' && Number.isFinite(value) && value > 0) {
            selection[id] = Math.min(MAX_QTY_PER_TYPE, Math.floor(value));
          }
        }
      }
      if (!notes.some((n) => n.key === note.key)) {
        notes.push({ key: note.key, selection });
      }
    }
  }
  const pages = typeof data.pages === 'number' && Number.isFinite(data.pages)
    ? Math.max(notes.length, Math.floor(data.pages))
    : Math.max(3, notes.length);
  return { pages, notes };
}

export function notebookBlankPages(notebook: NotebookState): number {
  return Math.max(0, notebook.pages - notebook.notes.length);
}

/** Anota receita completada numa página em branco (escolha). */
export function annotateNotebook(
  notebook: NotebookState,
  key: string,
  selection: ConstructionSelection,
): boolean {
  if (notebookBlankPages(notebook) <= 0) return false;
  if (notebook.notes.some((note) => note.key === key)) return false;
  notebook.notes.push({ key, selection: { ...selection } });
  return true;
}

/** Papel novo costurado no caderno existente: +1 página. */
export function addNotebookPage(notebook: NotebookState): number {
  notebook.pages++;
  return notebook.pages;
}

/**
 * Prensa de papel (v13): fibra macerada e molhada, prensada sob
 * a pedra e secando com o tempo vira folha. A prensa guarda a
 * fibra em processamento; papel só nasce nela.
 */
export const PAPER_FIBER_PER_SHEET = 3;
export const PAPER_PRESS_SECONDS = 45;
export const PAPER_PRESS_FIBER_CAP = 9;
export const PAPER_PRESS_WATER_CAP = 3;

export interface PaperPressState {
  fiber: number;
  water: number;
  ready: number;
  /** Segundos restantes da folha prensando; null = prensa livre. */
  pressing: number | null;
}

export function initialPaperPress(): PaperPressState {
  return { fiber: 0, water: 0, ready: 0, pressing: null };
}

export function normalizePaperPress(raw: unknown): PaperPressState {
  const base = initialPaperPress();
  if (!raw || typeof raw !== 'object') return base;
  const data = raw as Partial<PaperPressState>;
  const num = (value: unknown, cap: number): number =>
    typeof value === 'number' && Number.isFinite(value)
      ? Math.max(0, Math.min(cap, Math.floor(value)))
      : 0;
  return {
    fiber: num(data.fiber, PAPER_PRESS_FIBER_CAP),
    water: num(data.water, PAPER_PRESS_WATER_CAP),
    ready: num(data.ready, 12),
    pressing: typeof data.pressing === 'number' && Number.isFinite(data.pressing)
      && data.pressing > 0
      ? Math.min(PAPER_PRESS_SECONDS, data.pressing)
      : null,
  };
}

/** Começa a prensar uma folha: consome fibra macerada e água. */
export function startPaperPress(state: PaperPressState): boolean {
  if (state.pressing !== null) return false;
  if (state.fiber < PAPER_FIBER_PER_SHEET || state.water < 1) return false;
  state.fiber -= PAPER_FIBER_PER_SHEET;
  state.water -= 1;
  state.pressing = PAPER_PRESS_SECONDS;
  return true;
}

/** Tempo passa na prensa: folha seca fica pronta para coletar. */
export function advancePaperPress(
  state: PaperPressState,
  dt: number,
): { finished: boolean } {
  if (state.pressing === null || dt <= 0) return { finished: false };
  state.pressing -= dt;
  if (state.pressing > 0) return { finished: false };
  state.pressing = null;
  state.ready++;
  return { finished: true };
}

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

/** Desgaste-base de um uso típico de cada ferramenta (o golpe comum dela). */
export function typicalWearAmount(kind: ToolKind): number {
  switch (kind) {
    case 'pa': return 0.0059; // cavar areia/terra (v24)
    case 'machado': case 'machado_grande': return 0.045;
    case 'picareta': case 'picareta_reforcada': return 0.035;
    case 'martelo': case 'martelo_pedra': return 0.035;
    case 'adaga': return 0.02;
    case 'espada': return 0.018;
    case 'espada_longa': return 0.016;
    case 'faca': return 0.02;
    case 'faca_pedra': return 0.016;
    case 'lanca': case 'lanca_longa': return 0.025;
    case 'espeto': return 0.01;
    default: return 0.02;
  }
}

/**
 * Resistência legível (v24): quantos usos típicos a ferramenta
 * aguenta até a primeira parte quebrar, simulando o desgaste real
 * parte a parte sobre uma cópia. É o número que a mochila mostra —
 * material melhor, amarra melhor, excedente e auxílio sobem ele
 * de forma visível, sem virar número escondido.
 */
export function toolDurabilityHits(tool: CraftedItem, amount?: number): number {
  const perUse = amount ?? typicalWearAmount(tool.kind);
  if (perUse <= 0 || tool.parts.length === 0) return 0;
  const copy: CraftedItem = {
    ...tool,
    parts: tool.parts.map((part) => ({ ...part })),
    reinforcements: { ...(tool.reinforcements ?? {}) },
  };
  let hits = 0;
  while (hits < 100000) {
    const { broken } = wearToolParts(copy, perUse);
    hits++;
    if (broken.length > 0) break;
  }
  return hits;
}

/** Unidades totais de componentes registrados (até 6). */
export function toolComponentUnits(tool: CraftedItem): number {
  return tool.parts.reduce((sum, part) => sum + Math.max(1, part.qty), 0);
}

const TOOL_BASE_POWER: Record<ToolKind, number> = {
  faca: 0.7, faca_pedra: 1.0, adaga: 1.25, espada: 1.55, espada_longa: 2.05,
  machado: 1.4, machado_grande: 2.1,
  lanca: 1.1, lanca_longa: 1.35,
  picareta: 1.4, picareta_reforcada: 2.1,
  martelo: 1.3, martelo_pedra: 2.0,
  pa: 0.9,
  espeto: 0.35,
  tocha: 0.3, lampiao: 0.25, vara_pesca: 0.3,
};

/** Peso de cada componente no bônus de eficiência do reforço. */
const REINFORCEMENT_WEIGHT: Record<PartRole, number> = {
  lamina: 1, cabeca: 1, cabo: 0.7, amarra: 0.5, cunha: 0.5, reforco: 0.5,
};

/**
 * Bônus de eficiência do reforço (excedente da receita): retorno
 * decrescente por componente — +1 rende mais que o segundo e o
 * terceiro (raiz quadrada do nível, teto MAX_REINFORCEMENT).
 */
export function reinforcementBonus(tool: CraftedItem): number {
  let bonus = 0;
  for (const [role, level] of Object.entries(tool.reinforcements ?? {}) as Array<[PartRole, number]>) {
    if (level > 0) bonus += 0.16 * (REINFORCEMENT_WEIGHT[role] ?? 0.5) * Math.sqrt(level);
  }
  return bonus;
}

/**
 * Força efetiva da ferramenta: base da receita × qualidade ×
 * reforço (excedente) × integridade atual. É o que faz a variação
 * grande e a ferramenta reforçada renderem mais por golpe, e a
 * gasta render menos.
 */
export function toolPower(tool: CraftedItem): number {
  const quality = 1 + tool.quality * 0.12;
  const condition = 0.55 + 0.45 * toolIntegrity(tool);
  return TOOL_BASE_POWER[tool.kind] * (1 + reinforcementBonus(tool)) * quality * condition;
}

/** Fator de velocidade do golpe (< 1 = golpe mais lento/pesado). */
export function toolSwingFactor(kind: ToolKind): number {
  switch (kind) {
    case 'machado_grande': return 0.6;
    case 'martelo_pedra': return 0.68;
    case 'picareta_reforcada': return 0.82;
    case 'lanca_longa': return 0.8;
    case 'espada_longa': return 0.88;
    case 'machado': case 'martelo': case 'picareta': case 'pa': return 0.92;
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
    case 'espada_longa': return 0.28;
    case 'pa': return 0.3;
    default: return 0;
  }
}

/** Alcance extra de interação da haste longa. */
export function toolReachBonus(kind: ToolKind | null | undefined): number {
  if (kind === 'lanca_longa') return 1.4;
  if (kind === 'lanca') return 0.5;
  if (kind === 'espada_longa') return 0.65;
  if (kind === 'espada') return 0.3;
  if (kind === 'pa') return 0.2;
  if (kind === 'espeto') return 0.4;
  return 0;
}

export const AXE_KINDS: ToolKind[] = ['machado', 'machado_grande'];
export const PICK_KINDS: ToolKind[] = ['picareta', 'picareta_reforcada'];
export const IMPACT_KINDS: ToolKind[] = [
  'machado', 'machado_grande', 'martelo', 'martelo_pedra', 'picareta', 'picareta_reforcada',
];
export const CUT_KINDS: ToolKind[] = ['faca', 'faca_pedra', 'adaga', 'espada', 'espada_longa', 'machado', 'machado_grande'];

/** Material/alvo de um golpe de ferramenta (Camada 6 · v2). */
export type ToolTargetKind =
  | 'madeira' | 'pedra' | 'terra' | 'fibra' | 'galho'
  | 'carne' | 'estrutura' | 'concha';

export interface ToolApplicability {
  /** Eficiência relativa no alvo: 1 = ferramenta certa. */
  efficiency: number;
  /** Multiplicador de desgaste do acerto. */
  wearMultiplier: number;
  /** O golpe rende/progride neste alvo com esta ferramenta. */
  yields: boolean;
}

/**
 * Aplicabilidade ferramenta × material (Camada 6 · v2, regra
 * do Thiago): eficiência maior é limitada ao uso certo —
 * machado em madeira, picareta em pedra, pá em terra, corte em
 * galho/fibra. Fora do uso, o golpe ainda acerta e desgasta
 * (mais, porque força a ferramenta), mas não rende.
 */
export function toolApplicability(
  kind: ToolKind,
  target: ToolTargetKind,
): ToolApplicability {
  const axe = AXE_KINDS.includes(kind);
  const pick = PICK_KINDS.includes(kind);
  const hammer = kind === 'martelo' || kind === 'martelo_pedra';
  const blade = kind === 'faca' || kind === 'faca_pedra'
    || kind === 'adaga' || kind === 'espada' || kind === 'espada_longa';
  const spear = kind === 'lanca' || kind === 'lanca_longa';
  const strong = kind === 'machado_grande'
    || kind === 'picareta_reforcada' || kind === 'martelo_pedra'
    || kind === 'espada_longa' || kind === 'lanca_longa';
  switch (target) {
    case 'madeira':
      if (axe) return { efficiency: strong ? 1.5 : 1, wearMultiplier: 1, yields: true };
      if (blade) return { efficiency: 0.32, wearMultiplier: 1.7, yields: false };
      if (pick || hammer) return { efficiency: 0.28, wearMultiplier: 1.45, yields: false };
      return { efficiency: 0.1, wearMultiplier: 1.8, yields: false };
    case 'pedra':
      if (pick) return { efficiency: strong ? 1.5 : 1, wearMultiplier: 1, yields: true };
      if (hammer) return { efficiency: strong ? 1.25 : 0.85, wearMultiplier: 1.05, yields: true };
      if (axe) return { efficiency: 0.45, wearMultiplier: 1.55, yields: true };
      if (blade || spear) return { efficiency: 0.06, wearMultiplier: 2.2, yields: false };
      return { efficiency: 0.12, wearMultiplier: 1.9, yields: false };
    case 'terra':
      if (kind === 'pa') return { efficiency: 1, wearMultiplier: 0.55, yields: true };
      if (pick) return { efficiency: 0.42, wearMultiplier: 1.25, yields: false };
      if (axe) return { efficiency: 0.3, wearMultiplier: 1.5, yields: false };
      return { efficiency: 0.1, wearMultiplier: 1.7, yields: false };
    case 'fibra':
    case 'galho':
      if (blade) return { efficiency: strong ? 1.35 : 1, wearMultiplier: 1, yields: true };
      if (axe) return { efficiency: 0.82, wearMultiplier: 1.1, yields: true };
      if (spear) return { efficiency: 0.3, wearMultiplier: 1.6, yields: false };
      return { efficiency: 0.12, wearMultiplier: 1.8, yields: false };
    case 'carne':
      if (spear || blade) return { efficiency: strong ? 1.4 : 1, wearMultiplier: 1, yields: true };
      if (axe || pick || hammer) {
        return { efficiency: 0.72, wearMultiplier: 1.25, yields: true };
      }
      return { efficiency: 0.28, wearMultiplier: 1.7, yields: true };
    case 'estrutura':
      if (axe || pick || hammer) {
        return { efficiency: 0.55, wearMultiplier: 1.45, yields: false };
      }
      if (blade || spear) return { efficiency: 0.18, wearMultiplier: 1.9, yields: false };
      return { efficiency: 0.1, wearMultiplier: 1.8, yields: false };
    case 'concha':
      if (hammer || pick) return { efficiency: 0.5, wearMultiplier: 1.5, yields: false };
      return { efficiency: 0.12, wearMultiplier: 1.9, yields: false };
  }
}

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
    // Componente com mais unidades reparte o esforço: 2 unidades
    // desgastam ~26% menos, 3 unidades ~41% menos. Reforço
    // (excedente da receita) resiste ainda mais, com retorno
    // decrescente por nível.
    const qtyFactor = 1 / (1 + 0.35 * (Math.max(1, part.qty) - 1));
    const reinfLevel = Math.max(0, tool.reinforcements?.[part.role] ?? 0);
    const reinfFactor = 1 / (1 + 0.35 * Math.sqrt(reinfLevel));
    const loss = amount * ROLE_WEAR[part.role] * materialWearFactor(part.item)
      * clampWearFactor(part.wearFactor) * qtyFactor * reinfFactor;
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
      const trait = unit.trait && part.trait && unit.trait !== part.trait
        ? `${unit.trait} + ${part.trait}`
        : unit.trait ?? part.trait;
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
    // Sem corte de componentes na migração: parte registrada nunca
    // some do save (reforço e material misto somam entradas).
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
  // Reforço do save novo é preservado (limitado ao teto); item
  // antigo sem reforço continua existindo e usável como estava.
  const reinforcements: Partial<Record<PartRole, number>> = {};
  for (const role of ['lamina', 'cabeca', 'cabo', 'amarra', 'cunha', 'reforco'] as PartRole[]) {
    const level = raw.reinforcements?.[role];
    if (typeof level === 'number' && Number.isFinite(level) && level > 0) {
      reinforcements[role] = Math.min(MAX_REINFORCEMENT, Math.floor(level));
    }
  }
  return {
    id: raw.id,
    kind: shellDagger ? 'faca' : raw.kind,
    parts,
    quality: raw.quality ?? 0,
    reinforcements: Object.keys(reinforcements).length > 0 ? reinforcements : undefined,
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
  // Camada 4: caça e pá ganham página própria.
  'caca', 'pa',
  // v11: assar de verdade — espeto de galho e tripé.
  'espeto', 'tripe',
  // Camada 5: troncos físicos e pátio do aparato.
  'patio',
  // v12: luz portátil, pesca e barco.
  'tocha', 'lampiao', 'vara_pesca', 'barco',
  // v13: papel, caderno e folha de projetos.
  'prensa_papel', 'caderno', 'folha_projeto',
  // Camada 6: fome/sede e aparato evolutivo.
  'fome_sede', 'aparato',
  // Camada 7: combustível refinado (destilar ou roubar).
  'destilador', 'recipiente',
] as const;
/**
 * Cada página solta traz a construção dela E uma variação. As
 * grandes (machado grande, picareta reforçada, lança longa, abrigo
 * reforçado) ficam só por experimento — não estão em livro/página.
 */
export const PAGE_RECIPES: Record<BookSpot, string[]> = {
  naufragio: ['abrigo', 'martelo_pedra'],
  cabana: ['adaga', 'espada'],
  caverna: ['lanca', 'corda_grossa'],
};

export const RECIPE_TEXT: Record<string, { title: string; body: string }> = {
  corda: {
    title: 'Corda',
    body: 'Trance 3 fibras juntas, torcendo sempre para o mesmo lado. Fibra sozinha arrebenta; trançada, segura um machado.',
  },
  machado: {
    title: 'Machado de pedra',
    body: 'Duas pedras de lâmina, dois galhos de cabo e uma fibra amarrando. A proporção manda: uma pedra a mais e vira picareta. À mão não sai: talhe o cabo com faca, adaga ou espada, ou trabalhe numa mesa. Pedra a mais reforça a lâmina; galho a mais, o cabo.',
  },
  fogueira: {
    title: 'Fogueira',
    body: 'Círculo de 3 pedras segurando 3 galhos. Arme em chão nivelado, fora da água e do arbusto — ela nasce apagada; acenda por fricção, com fibra ou tecido de isca pega mais rápido. Qualquer combustível alimenta: madeira, corda, tecido, até o cabo de uma ferramenta velha. Abafar apaga sem molhar e guarda o que não queimou; o que queima até o fim vira cinza, e as pedras sempre voltam ao desmontar.',
  },
  adaga: {
    title: 'Adaga de pedra',
    body: 'Uma pedra, um galho, uma fibra. Adaga é só de pedra: concha não aguenta esse serviço. Colhe fruta e fibra num instante. Duas pedras no mesmo cabo já é espada.',
  },
  espada: {
    title: 'Espada de pedra',
    body: 'Duas pedras de lâmina longa num galho só, amarradas com fibra. Corta melhor que a adaga e colhe mais rápido. Talhe com faca ou adaga, ou numa mesa. Concha no lugar da pedra faz espada fraca; metal faz espada de verdade.',
  },
  faca: {
    title: 'Faca curta de concha',
    body: 'Concha afiada num cabo curto, amarrada com fibra. Corta fibra, corda e vela, mas a lâmina de concha gasta rápido. Sozinha, a concha também serve de recipiente para beber água.',
  },
  mesa: {
    title: 'Mesa de trabalho',
    body: 'Duas tábuas ou madeiras de tampo, dois galhos de perna e uma amarra. Perto dela dá para construir o que à mão não sai. Coloque no chão e trabalhe ao lado dela.',
  },
  lanca: {
    title: 'Lança',
    body: 'Uma ponta de pedra e três galhos emendados de haste, amarrados com fibra. Talhe a haste com faca, adaga ou machado, ou numa mesa; à mão ela entorta. Quatro galhos e a lança fica longa.',
  },
  picareta: {
    title: 'Picareta de pedra',
    body: 'Três pedras de ponta, dois galhos de cabo e uma fibra. Molde a ponta batendo com machado ou martelo, ou numa mesa de trabalho. É ela que quebra os matacões grandes. Metal no lugar da pedra dura bem mais.',
  },
  martelo: {
    title: 'Martelo de pedra',
    body: 'Cabeça de duas pedras num galho, amarrada com duas cordas. Fibra solta arrebenta no impacto. Quebra pedra média. Três pedras na cabeça e vira martelo maciço.',
  },
  abrigo: {
    title: 'Abrigo simples',
    body: 'Seis peças de estrutura — galho, madeira ou tábua — amarradas com uma corda de verdade. Talhe os troncos com faca, adaga ou machado, ou trabalhe numa mesa. Não é casa, mas a chuva respeita.',
  },
  faca_pedra: {
    title: 'Faca de pedra',
    body: 'Uma pedra encaixada num galho, sem amarra nenhuma. Corta melhor que a de concha e dura mais; pior que a adaga, que vai amarrada. O que você põe a mais reforça: pedra a mais, lâmina mais forte.',
  },
  corda_grossa: {
    title: 'Corda grossa',
    body: 'Cinco fibras trançadas, ou duas cordas torcidas juntas, ou uma corda reforçada com fibra. É a amarra das construções grandes: segura o que a corda comum não segura e gasta bem mais devagar.',
  },
  fogueira_grande: {
    title: 'Fogueira grande',
    body: 'Círculo de 5 pedras e 5 lenhas. Arme em chão nivelado e acenda depois de armar, como a simples — mas a chama é maior, a luz alcança mais longe e a reserva de combustível sustenta bem mais tempo. Vá colocando lenha conforme queima; abafar preserva o resto para reacender.',
  },
  martelo_pedra: {
    title: 'Martelo de pedra maciça',
    body: 'Cabeça de três pedras num galho, amarrada com duas cordas. Molde batendo com outro martelo ou numa mesa. Impacto de outro nível: pedra média racha de uma vez.',
  },
  machado_grande: {
    title: 'Machado grande',
    body: 'Descoberto por experimento: duas pedras de lâmina, três galhos de cabo grosso e corda grossa amarrando. Derruba árvore bem mais rápido — mas o golpe é lento, pelo peso.',
  },
  picareta_reforcada: {
    title: 'Picareta reforçada',
    body: 'Descoberta por experimento: quatro pedras de ponta, dois galhos de cabo e corda grossa. Matacão grande quebra em metade dos golpes. Com metal na ponta, dura ainda mais.',
  },
  lanca_longa: {
    title: 'Lança longa',
    body: 'Descoberta por experimento: haste de quatro galhos emendados com ponta amarrada. Alcança bem mais longe que a lança comum, de três.',
  },
  caca: {
    title: 'Caça',
    body: 'A ilha tem bicho: caranguejo e garça na costa, gaivota e tartaruga na praia, porco do mato e cabra na mata e nas encostas, lagarto nas pedras, peixe no raso e borboleta sobre as flores — essa é só enfeite, deixe ela viver. Chegue devagar — correndo, espanta de longe. Lança e espada caçam melhor; adaga serve; machado é lento e desajeitado para isso. Morto o bicho, tire as partes em ordem: primeiro o couro (nas aves, as penas), depois a carne, restando o esqueleto — e no final os ossos. Carne crua não assa solta no fogo: ou no espeto de galho segurado sobre a chama, ou pendurada no tripé. Fosso fundo aberto com a pá segura bicho pequeno que cair dentro.',
  },
  pa: {
    title: 'Pá',
    body: 'Uma pedra larga, madeira ou tábua de lâmina, dois galhos de cabo longo e duas fibras amarrando — amarra simples arrebenta na terra. Talhe com faca, adaga ou machado, ou numa mesa. Cave onde mirar, um palmo de cada vez — fundo ou parede do buraco, para aprofundar, alargar ou abrir passagem. O solo muda com a profundidade: areia e terra por cima, terra dura e cascalho no meio, pedra embaixo. A pá tira solo; onde há pedra, só a picareta continua — reveze. Quanto mais fundo, mais duro. E com a pá aterra de volta. Quem viveu aqui enterrou coisas — nem tudo está à vista, e nem tudo está raso. E cuidado onde cava: planta, pedra, galho e bicho sem solo embaixo caem soltos para o fundo. Casa e barraca aguentam enquanto tiverem base — duas pontas sobre o solo, ou metade da base, em qualquer orientação; sem isso desabam em escombros. Cavar embaixo de uma parede pode: quem segura é o resto da estrutura. Junto ao tronco, a raiz abre em cone conforme desce e segura a árvore em pé; raiz exposta na parede do cone se corta com machado, mas a base fica firme.',
  },
  galho: {
    title: 'Galho e galho seco',
    body: 'Galho é o fresco: caído no chão perto das árvores, ainda com folha, ou removido da árvore viva com faca, adaga, espada ou machado — mire a árvore e corte um galho baixo. A árvore só dá alguns de cada vez; depois precisa rebrotar. Galho seco é outro: longe das árvores, sem folha, estalando de seco — lenha boa, que pega fogo fácil. Para espeto só serve o galho fresco, úmido e flexível; o seco queimaria junto com a carne.',
  },
  espeto: {
    title: 'Espeto de galho',
    body: 'Nem todo galho vira espeto, e galho seco nunca: pegue um galho fresco — do chão perto das árvores ou cortado da árvore — e PREPARE, descascando e apontando com faca, adaga, espada ou machado, na mochila. Com o espeto na mão e carne crua ou peixe na mochila, mire a fogueira acesa e espete a comida; segure o clique (no celular, segure o botão) para esticar o braço sobre o fogo, como a estocada da lança. Soltou, recua e para de assar. Um lado assa em uns doze segundos: solte e aperte de novo para virar. Segurar além do ponto queima a comida. O galho fresco aguenta muitas assadas, mas vai gastando.',
  },
  tripe: {
    title: 'Tripé de churrasco',
    body: 'Três galhos amarrados no topo com fibra ou corda. Monte o tripé sobre a fogueira — armada ou acesa — e pendure carne crua ou peixe: assa sozinho enquanto o fogo estiver aceso, vira quando um lado assa, e você coleta quando estiver pronta. Uns dezoito segundos por lado; fogo apagando pausa o assado, e esquecer a comida pronta no fogo queima. Para quem quer caçar enquanto a carne assa.',
  },
  patio: {
    title: 'Troncos e pátio do aparato',
    body: 'Árvore derrubada não vira só madeira de mochila: deixa tronco de verdade no chão. Galho comprido vai na mão; tronco médio vai no ombro, devagar; tronco grande não carrega — arrasta pelo chão, ponta riscando a terra. Mire o tronco e pegue; mire de novo para pousar. Machado corta tronco em pedaços menores: grande vira dois médios, médio vira dois galhos, galho vira madeira. Para construir grande, primeiro o lugar: quatro peças de estrutura de estaca, duas pedras e uma corda de delimitação preparam o pátio do aparato — escolha chão firme e nivelado, fora da água e do mato, e ele fica fixo ali. Leve os troncos para dentro e empilhe; da pilha só sai o de cima. O pátio é só a base: sobre ele erguem-se, em sequência, a estrutura de elevação, a roldana e a cobertura — cada uma libera construção maior.',
  },
  tocha: {
    title: 'Tocha',
    body: 'Um galho seco ou madeira de cabo com duas fibras ou tecido enrolados de mecha na ponta. Clique com ela na mão: encostando numa fogueira acesa pega na hora; sem fogo, acende por fricção, demorando um pouco. A chama treme e ilumina o caminho na noite e na caverna, mas consome a mecha e o cabo — o tempo é o do combustível das partes, como na fogueira. Chuva forte e água apagam; mecha a mais na construção é tocha que dura mais.',
  },
  lampiao: {
    title: 'Lampião rudimentar',
    body: 'Base de pedra, cuba de duas conchas segurando a chama, pavio de fibra ou tecido e alça de galho. A chama protegida dura bem mais que a da tocha, a luz é estável e a chuva não apaga — só mergulhar apaga. Na mão ilumina o caminho; pela mochila dá para deixar no chão ou pendurar no abrigo, e mirar nele recolhe de volta. Acende na fogueira ou por fricção, como a tocha.',
  },
  vara_pesca: {
    title: 'Vara de pesca',
    body: 'Dois galhos ou bambus emendados de vara, uma corda de linha e uma pedra lascada de anzol. Talhe com faca, adaga ou machado, ou numa mesa. Mire na água e clique para lançar a boia; peixe belisca conforme o lugar, a hora e o clima — amanhecer e entardecer são os melhores, chuva leve ajuda, tempestade espanta. Quando a boia afundar e o som mudar, clique na hora para fisgar: cedo ou tarde demais, o peixe escapa.',
  },
  barco: {
    title: 'Barco de troncos',
    body: 'Cinco peças de tábua, madeira ou bambu amarradas com duas cordas viram casco. É construção grande: só sai perto de uma mesa de trabalho ou no pátio do aparato, talhando com ferramenta de corte. Coloque na água pela mochila, mire e embarque. W rema para a frente com inércia de verdade — o casco continua deslizando ao soltar — A e D viram remando, S freia e dá ré devagar. Na areia ele encalha: desembarque com E e empurre de volta remando para trás, ou lance de novo em água mais funda. Tronco segurado vai de carga no casco.',
  },
  prensa_papel: {
    title: 'Prensa de papel',
    body: 'Duas pranchas de tábua ou madeira, dois pés de estrutura, uma pedra de peso e uma amarra: é o item exclusivo do papel. Coloque no chão, macere fibra nela — três fibras por folha —, molhe com a concha de água e prense: a pedra aperta, o tempo seca, e a folha pronta se coleta mirando na prensa. Papel não sai na mão nem na mesa; só prensando.',
  },
  caderno: {
    title: 'Caderno',
    body: 'Três papéis amarrados na lombada viram caderno. Receita que você completar inteira pode ser anotada numa página em branco, com o desenho da combinação — anotar é escolha, porque página em branco é recurso. Papel novo costurado no caderno adiciona página ao mesmo caderno, na aba Diário.',
  },
  folha_projeto: {
    title: 'Folha de projeto',
    body: 'Dois papéis colados com fibra fazem folha grande, de projeto. Nela se desenha o que é grande demais para receita simples — jangada com vela, arma melhor, e um dia o foguete. Desenhado o projeto, as partes entram na mesa ou no pátio do aparato, e o progresso sobe por partes até completar.',
  },
  fome_sede: {
    title: 'Fome e sede',
    body: 'O corpo cobra: fome e sede caem com o tempo e mais rápido no esforço e no calor do meio-dia. Coma pela mochila — fruta ajuda, carne e peixe assados sustentam; cru pode dar mal-estar, e queimado rende pouco e seca a boca. Beba da concha ou de fonte de água doce: água do mar molha a boca, mas a sede volta e pode enjoar. Barriga roncando e mira tremendo são aviso: coma e beba antes de enfraquecer. Desmaiar não mata nem apaga a mochila — acorda-se no abrigo, fraco, precisando comer e beber.',
  },
  aparato: {
    title: 'Aparato evolutivo e experimento',
    body: 'No pátio, o aparato cresce em sequência: primeiro a estrutura de elevação, depois a roldana com guincho, por fim a cobertura. Cada melhoria libera construção maior — jangada com vela, barco a motor e torre de vigia — e andares mais altos do experimento. No experimento, troncos reais da pilha ou do pátio são posicionados livres: centro, giro, andar e junta de cada um. Apoio espalhado, centro de massa sobre a base, amarra boa e tronco são seguram; apoio curto, junta fraca ou peso fora da base cedem, entortam ou desabam no teste, e o tronco guarda o dano. Cobertura protege o experimento da chuva.',
  },
  destilador: {
    title: 'Destilador e combustível',
    body: 'O motor do barco anda a lenha, mas lenha é o caminho curto. O caminho longo é o combustível refinado: raspe a resina do tronco das árvores com ferramenta de corte (E mirando a árvore; cada árvore dá poucas porções e repõe devagar, longe de você), e destile no destilador primitivo — dois metais de cuba e serpentina, dois pés de tábua ou madeira, uma pedra de fornalha e uma amarra, talhando com corte ou numa mesa. Coloque no chão, ponha três resinas e uma lenha seca de aquecimento, e espere a fornada borbulhar até o recipiente encher. Refinado rende bem mais que lenha na mesma alavanca e o barco anda mais rápido; o tanque guarda quatro recipientes e o motor bebe o refinado primeiro, guardando a lenha de reserva.',
  },
  recipiente: {
    title: 'Recipiente de combustível',
    body: 'Dois metais de corpo e tampa com uma corda de alça fazem o recipiente: vazio ele é reutilizável, cheio ele despeja inteiro no tanque do barco a motor — pela mochila, embarcado no leme, como a lenha da caldeira. Encher é no destilador, com resina da própria ilha. Ou nos navios atracados no porto da vila: o tanque deles está cheio de combustível pronto, e encher de lá é rápido, com F junto ao tanque (o E é do leme) — mas o sino do porto toca, as luzes do navio acendem e o tanque esvaziado demora a repor. Quem mora lá vai perceber a falta. A escolha do caminho é sua.',
  },
  abrigo_reforcado: {
    title: 'Abrigo reforçado',
    body: 'Descoberto por experimento: dez peças de estrutura amarradas com corda grossa. Integridade de casa de verdade, não de acampamento.',
  },
};
