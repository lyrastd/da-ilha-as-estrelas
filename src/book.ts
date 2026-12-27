import { iconSvg } from './icons';
import {
  BOOK_RECIPES, PAGE_RECIPES, RECIPE_TEXT,
  type BookSpot,
} from './items';

/**
 * Livro de receitas físico (refinamento da Camada 3).
 *
 * Nada de painel de texto: capa de couro, lombada, papel envelhecido
 * manchado, letra à mão, desenhos das construções e folha que VIRA sobre a
 * lombada (CSS 3D, frente e verso com conteúdo, sombra durante a
 * virada). Em tela larga abre em duas páginas; no celular em pé, uma
 * página por vez, com a mesma linguagem. Página solta é folha única
 * rasgada que se desdobra. Sem biblioteca externa; animação só dura
 * o tempo da virada.
 *
 * A lógica de páginas/navegação é pura e testável em Node; a parte de
 * DOM (BookView) só roda no navegador.
 */

// --- Páginas (lógica pura) ------------------------------------------------

export type BookPageKind = 'cover' | 'intro' | 'recipe' | 'torn' | 'note' | 'loose';

export interface BookPage {
  id: string;
  kind: BookPageKind;
  /** Chave em RECIPE_TEXT (páginas de construção e folha solta). */
  recipe?: string;
  /** Variação anotada na mesma folha solta (segunda construção). */
  extraRecipe?: string;
  /** Ponto onde a folha solta foi achada (define o verso dela). */
  spot?: BookSpot;
  /** Página solta recuperada e colada de volta no livro. */
  recovered?: boolean;
}

/**
 * Monta as páginas do livro: capa, recado inicial, construções que o livro
 * explica, páginas soltas já recuperadas coladas de volta, páginas
 * rasgadas e o recado final. O que não está aqui é experimento livre.
 */
export function buildBookPages(pagesTaken: readonly BookSpot[]): BookPage[] {
  const pages: BookPage[] = [
    { id: 'capa', kind: 'cover' },
    { id: 'recado-inicial', kind: 'intro' },
  ];
  for (const key of BOOK_RECIPES) {
    pages.push({ id: `receita-${key}`, kind: 'recipe', recipe: key });
  }
  for (const spot of pagesTaken) {
    for (const key of PAGE_RECIPES[spot]) {
      pages.push({ id: `recuperada-${spot}-${key}`, kind: 'recipe', recipe: key, recovered: true });
    }
  }
  pages.push({ id: 'rasgadas', kind: 'torn' });
  pages.push({ id: 'recado-final', kind: 'note' });
  return pages;
}

/** Folha solta encontrada num ponto de exploração: uma construção só. */
export function buildLoosePage(spot: BookSpot): BookPage {
  const [recipe, extraRecipe] = PAGE_RECIPES[spot];
  return { id: `solta-${spot}`, kind: 'loose', recipe, extraRecipe, spot };
}

/** Conteúdo próprio do VERSO de cada folha solta (nunca a frente espelhada). */
export interface LoosePageBack {
  title: string;
  body: string;
  note: string;
  icon: string;
  label: string;
}

const LOOSE_BACKS: Record<BookSpot, LoosePageBack> = {
  naufragio: {
    title: 'Um mapa torto',
    body: 'Desenhei a costa como vi do convés: a praia curva, a mata fechada ' +
      'e um X onde o casco encalhou. Se o mar trouxer outro barco, ' +
      'é por ali que ele vai parar.',
    note: 'a maré leva o que não estiver amarrado.',
    icon: 'mapa',
    label: 'a costa, do convés',
  },
  cabana: {
    title: 'Contas e riscos',
    body: 'Contei os dias em riscos na margem: quarenta e três, depois ' +
      'parei de contar. A cabana aguenta a chuva se o telhado estiver ' +
      'inteiro — folha por folha, amarrada nas toras.',
    note: 'não deixe a fogueira acesa ao sair.',
    icon: 'cabana',
    label: 'a cabana, de frente',
  },
  caverna: {
    title: 'Pegadas',
    body: 'Copiei as pegadas que achei na boca da caverna. Não são minhas. ' +
      'De noite ouço bicho rondando a mata — lança na mão e costas ' +
      'para a pedra, sempre.',
    note: 'o que a ilha dá, ela pode tomar de volta.',
    icon: 'pegadas',
    label: 'pegadas na areia',
  },
};

/** Verso da folha solta daquele ponto (conteúdo distinto da frente). */
export function loosePageBack(spot: BookSpot): LoosePageBack {
  return LOOSE_BACKS[spot];
}

/** Inícios de cada abertura (spread) para 1 ou 2 páginas por vista. */
export function spreadStarts(pageCount: number, perView: 1 | 2): number[] {
  const starts: number[] = [];
  for (let i = 0; i < Math.max(1, pageCount); i += perView) starts.push(i);
  return starts;
}

export interface TurnResult {
  fromStart: number;
  toStart: number;
  direction: 1 | -1;
}

/**
 * Navegação do livro: abertura atual, virar para frente/trás e troca
 * de 2 páginas (tela larga) para 1 (celular em pé) sem perder o lugar.
 */
export class BookNavigator {
  readonly pageCount: number;
  private perView: 1 | 2;
  private start: number;

  constructor(pageCount: number, perView: 1 | 2, initialPage = 0) {
    this.pageCount = Math.max(1, pageCount);
    this.perView = perView;
    this.start = this.align(initialPage);
  }

  private align(page: number): number {
    const clamped = Math.max(0, Math.min(this.pageCount - 1, Math.floor(page) || 0));
    return clamped - (clamped % this.perView);
  }

  get pagesPerView(): 1 | 2 {
    return this.perView;
  }

  get startPage(): number {
    return this.start;
  }

  /** Índices das páginas visíveis na abertura atual. */
  visiblePages(): number[] {
    const out: number[] = [];
    for (let i = this.start; i < Math.min(this.pageCount, this.start + this.perView); i++) {
      out.push(i);
    }
    return out;
  }

  get canPrev(): boolean {
    return this.start > 0;
  }

  get canNext(): boolean {
    return this.start + this.perView < this.pageCount;
  }

  /** Vira uma abertura; null se já está na ponta. */
  turn(direction: 1 | -1): TurnResult | null {
    if (direction === 1 && !this.canNext) return null;
    if (direction === -1 && !this.canPrev) return null;
    const fromStart = this.start;
    this.start += direction * this.perView;
    return { fromStart, toStart: this.start, direction };
  }

  /** Volta a uma abertura (arrasto cancelado desfaz a virada). */
  jumpTo(start: number): void {
    this.start = this.align(start);
  }

  /** Troca 2↔1 páginas por vista mantendo a página atual à vista. */
  setPerView(perView: 1 | 2): void {
    if (perView === this.perView) return;
    const current = this.start;
    this.perView = perView;
    this.start = this.align(current);
  }
}

// --- Virada por arrasto (lógica pura) ---------------------------------------

/** Progresso da virada pelo arrasto: 0 = folha assentada, 1 = virada. */
export function dragTurnProgress(dx: number, pageWidth: number): number {
  if (pageWidth <= 0) return 0;
  return Math.max(0, Math.min(1, Math.abs(dx) / pageWidth));
}

/**
 * Ao soltar, completa a virada se passou do ponto (35% do caminho)
 * ou se foi um deslize rápido; senão a folha volta assentando.
 */
export function shouldCompleteDrag(progress: number, dx: number, durationMs: number): boolean {
  if (progress >= 0.35) return true;
  return Math.abs(dx) > 48 && durationMs > 0 && Math.abs(dx) / durationMs > 0.45;
}

/** Ângulo da folha (graus) num progresso da virada. */
export function dragTurnAngle(startAngle: number, endAngle: number, progress: number): number {
  const t = Math.max(0, Math.min(1, progress));
  return startAngle + (endAngle - startAngle) * t;
}

// --- Livro fechado girável (lógica pura) ------------------------------------

/**
 * O livro aparece FECHADO e arrastar gira o objeto em 3D (capa,
 * lombada, verso). Abrir é só pelo botão; aberto, arrastar volta a
 * virar a página. Fechar volta ao estado fechado girável.
 */
export class ClosedBookState {
  closed = true;
  rotY = -18;
  rotX = 6;

  /** Arrastar gira o livro fechado, acompanhando o gesto. */
  drag(dx: number, dy: number): void {
    if (!this.closed) return;
    this.rotY = Math.max(-168, Math.min(168, this.rotY + dx * 0.45));
    this.rotX = Math.max(-32, Math.min(38, this.rotX - dy * 0.25));
  }

  open(): void {
    this.closed = false;
  }

  /** Volta ao fechado girável, na pose inicial de apresentação. */
  closeToCover(): void {
    this.closed = true;
    this.rotY = -18;
    this.rotX = 6;
  }
}

// --- Folha solta girando no eixo central (lógica pura) ----------------------

/**
 * A folha solta gira arrastando em torno do EIXO VERTICAL CENTRAL
 * dela, apenas girando no lugar — sem sair da posição e sem virada
 * sobre borda/lombada (regra do Thiago). Frente e verso são faces
 * distintas; ao soltar, a folha assenta na face mais próxima
 * (múltiplo de 180°), nos dois sentidos de arrasto.
 */
export class LoosePageSpin {
  /** Ângulo atual em graus (0 = frente, ±180 = verso). */
  angle = 0;

  /** Arrastar gira acompanhando o gesto: largura da folha = meia-volta. */
  dragBy(dx: number, pageWidth: number): void {
    this.angle += (dx / Math.max(80, pageWidth)) * 180;
  }

  /** Face assentada mais próxima do ângulo atual. */
  get flipped(): boolean {
    return Math.abs(Math.round(this.angle / 180)) % 2 === 1;
  }

  /** Ângulo onde a folha assenta ao soltar (face mais próxima). */
  settleTarget(): number {
    return Math.round(this.angle / 180) * 180;
  }

  reset(): void {
    this.angle = 0;
  }
}

// --- Desenhos das construções (SVG simples, traço de lápis) --------------------

interface SketchItem {
  icon: string;
  label: string;
}

const DIAGRAMS: Record<string, { ingredients: SketchItem[]; result: SketchItem }> = {
  corda: {
    ingredients: [{ icon: 'fibra', label: '3× fibra' }],
    result: { icon: 'corda', label: 'corda' },
  },
  machado: {
    ingredients: [
      { icon: 'pedra', label: '2× pedra' },
      { icon: 'galho', label: '2× galho' },
      { icon: 'fibra', label: '1× fibra' },
    ],
    result: { icon: 'machado', label: 'machado' },
  },
  fogueira: {
    ingredients: [
      { icon: 'pedra', label: '3× pedra' },
      { icon: 'galho', label: '3× lenha' },
    ],
    result: { icon: 'fogueira', label: 'fogueira' },
  },
  adaga: {
    ingredients: [
      { icon: 'pedra', label: '1× pedra' },
      { icon: 'galho', label: '1× galho' },
      { icon: 'fibra', label: '1× fibra' },
    ],
    result: { icon: 'adaga', label: 'adaga de pedra' },
  },
  espada: {
    ingredients: [
      { icon: 'pedra', label: '2× pedra' },
      { icon: 'galho', label: '1× galho' },
      { icon: 'fibra', label: '1× fibra' },
    ],
    result: { icon: 'espada', label: 'espada de pedra' },
  },
  faca: {
    ingredients: [
      { icon: 'concha', label: '1× concha' },
      { icon: 'galho', label: '1× galho' },
      { icon: 'fibra', label: '1× fibra' },
    ],
    result: { icon: 'faca', label: 'faca curta' },
  },
  mesa: {
    ingredients: [
      { icon: 'galho', label: '2× tábua/madeira' },
      { icon: 'galho', label: '2× galho' },
      { icon: 'fibra', label: '1× amarra' },
    ],
    result: { icon: 'mesa', label: 'mesa de trabalho' },
  },
  lanca: {
    ingredients: [
      { icon: 'pedra', label: '1× pedra' },
      { icon: 'galho', label: '3× galho' },
      { icon: 'fibra', label: '1× fibra' },
    ],
    result: { icon: 'lanca', label: 'lança' },
  },
  picareta: {
    ingredients: [
      { icon: 'pedra', label: '3× pedra' },
      { icon: 'galho', label: '2× galho' },
      { icon: 'fibra', label: '1× fibra' },
    ],
    result: { icon: 'picareta', label: 'picareta' },
  },
  martelo: {
    ingredients: [
      { icon: 'pedra', label: '2× pedra' },
      { icon: 'galho', label: '1× galho' },
      { icon: 'corda', label: '2× corda' },
    ],
    result: { icon: 'martelo', label: 'martelo' },
  },
  abrigo: {
    ingredients: [
      { icon: 'galho', label: '6× estrutura' },
      { icon: 'corda', label: '1× corda' },
    ],
    result: { icon: 'abrigo', label: 'abrigo' },
  },
  faca_pedra: {
    ingredients: [
      { icon: 'pedra', label: '1× pedra' },
      { icon: 'galho', label: '1× galho' },
    ],
    result: { icon: 'faca', label: 'faca de pedra' },
  },
  corda_grossa: {
    ingredients: [{ icon: 'fibra', label: '5× fibra' }],
    result: { icon: 'corda', label: 'corda grossa' },
  },
  fogueira_grande: {
    ingredients: [
      { icon: 'pedra', label: '5× pedra' },
      { icon: 'galho', label: '5× lenha' },
    ],
    result: { icon: 'fogueira', label: 'fogueira grande' },
  },
  martelo_pedra: {
    ingredients: [
      { icon: 'pedra', label: '3× pedra' },
      { icon: 'galho', label: '1× galho' },
      { icon: 'corda', label: '2× corda' },
    ],
    result: { icon: 'martelo', label: 'martelo maciço' },
  },
  machado_grande: {
    ingredients: [
      { icon: 'pedra', label: '2× pedra' },
      { icon: 'galho', label: '3× galho' },
      { icon: 'corda', label: '1× corda grossa' },
    ],
    result: { icon: 'machado', label: 'machado grande' },
  },
  picareta_reforcada: {
    ingredients: [
      { icon: 'pedra', label: '4× pedra' },
      { icon: 'galho', label: '2× galho' },
      { icon: 'corda', label: '1× corda grossa' },
    ],
    result: { icon: 'picareta', label: 'picareta reforçada' },
  },
  lanca_longa: {
    ingredients: [
      { icon: 'pedra', label: '1× pedra' },
      { icon: 'galho', label: '4× galho' },
      { icon: 'fibra', label: '1× fibra' },
    ],
    result: { icon: 'lanca', label: 'lança longa' },
  },
  abrigo_reforcado: {
    ingredients: [
      { icon: 'galho', label: '10× estrutura' },
      { icon: 'corda', label: '1× corda grossa' },
    ],
    result: { icon: 'abrigo', label: 'abrigo reforçado' },
  },
  pa: {
    ingredients: [
      { icon: 'pedra', label: '1× pedra larga' },
      { icon: 'galho', label: '2× galho' },
      { icon: 'fibra', label: '2× fibra' },
    ],
    result: { icon: 'pa', label: 'pá' },
  },
  espeto: {
    ingredients: [{ icon: 'galho', label: '1× galho + corte' }],
    result: { icon: 'espeto', label: 'espeto preparado' },
  },
  tripe: {
    ingredients: [
      { icon: 'galho', label: '3× galho' },
      { icon: 'fibra', label: '1× amarra' },
    ],
    result: { icon: 'tripe', label: 'tripé' },
  },
  prensa_papel: {
    ingredients: [
      { icon: 'galho', label: '2× prancha + 2× pé' },
      { icon: 'pedra', label: '1× pedra de peso' },
      { icon: 'fibra', label: '3× fibra + água' },
    ],
    result: { icon: 'papel', label: 'papel' },
  },
  caderno: {
    ingredients: [
      { icon: 'papel', label: '3× papel' },
      { icon: 'fibra', label: '1× amarra' },
    ],
    result: { icon: 'caderno', label: 'caderno' },
  },
  folha_projeto: {
    ingredients: [
      { icon: 'papel', label: '2× papel' },
      { icon: 'fibra', label: '1× fibra' },
    ],
    result: { icon: 'folha_projeto', label: 'folha de projeto' },
  },
  destilador: {
    ingredients: [
      { icon: 'pedra', label: '2× metal + 2× pé' },
      { icon: 'resina', label: '3× resina + lenha seca' },
    ],
    result: { icon: 'combustivel', label: 'combustível refinado' },
  },
  recipiente: {
    ingredients: [
      { icon: 'pedra', label: '2× metal' },
      { icon: 'corda', label: '1× corda (alça)' },
    ],
    result: { icon: 'recipiente', label: 'recipiente vazio' },
  },
  caca: {
    ingredients: [
      { icon: 'lanca', label: 'chegar devagar' },
      { icon: 'fogueira', label: 'couro, carne, ossos' },
    ],
    result: { icon: 'carne', label: 'carne assada' },
  },
};

/** Ícones desenhados à mão (SVG inline, sem imagem externa). */
const SKETCH_PATHS: Record<string, string> = {
  fibra:
    '<path d="M32 56 C30 38 26 24 14 12 M32 56 C32 36 32 20 32 8 M32 56 C34 38 40 24 50 14" fill="none"/><path d="M14 12 q-6 2 -7 9 q7 0 10 -4 M50 14 q6 1 8 8 q-7 1 -11 -3" fill="rgba(106,140,74,.35)"/>',
  corda:
    '<circle cx="30" cy="30" r="17" fill="none"/><circle cx="30" cy="30" r="10" fill="none"/><circle cx="30" cy="30" r="3.5" fill="none"/><path d="M43 42 q10 6 8 14" fill="none"/>',
  pedra:
    '<path d="M10 44 L18 20 L38 12 L54 26 L50 46 L28 52 Z" fill="rgba(120,120,125,.35)"/><path d="M18 20 L34 34 L50 46 M34 34 L38 12" fill="none"/>',
  galho:
    '<path d="M12 54 L46 14" fill="none" stroke-width="5"/><path d="M30 34 L20 24 M38 24 L44 12 M24 42 L12 38" fill="none"/><path d="M20 24 q-10 -2 -12 -11 q10 0 13 7 Z M44 12 q3 -9 11 -10 q-1 10 -9 12 Z" fill="rgba(106,140,74,.4)"/>',
  concha:
    '<path d="M32 54 L12 30 A24 24 0 0 1 52 30 Z" fill="rgba(242,167,184,.4)"/><path d="M32 54 L18 22 M32 54 L32 14 M32 54 L46 22" fill="none"/>',
  machado:
    '<path d="M24 58 L40 16" fill="none" stroke-width="5"/><path d="M34 8 L56 14 L52 30 L36 26 Z" fill="rgba(120,120,125,.45)"/>',
  adaga:
    '<path d="M18 50 L34 34" fill="none" stroke-width="6"/><path d="M34 34 L54 10 L50 34 L38 40 Z" fill="rgba(120,120,125,.5)"/>',
  espada:
    '<path d="M14 54 L28 40" fill="none" stroke-width="6"/><path d="M24 44 L40 28" fill="none" stroke-width="4"/><path d="M32 36 L56 8 L52 34 L38 42 Z" fill="rgba(120,120,125,.5)"/>',
  faca:
    '<path d="M16 52 L32 36" fill="none" stroke-width="6"/><path d="M32 36 L50 16 L48 36 L36 42 Z" fill="rgba(242,167,184,.5)"/>',
  mesa:
    '<path d="M8 24 L56 24" fill="none" stroke-width="5"/><path d="M14 24 L12 54 M50 24 L52 54 M12 42 L52 42" fill="none" stroke-width="4"/>',
  lanca:
    '<path d="M14 58 L44 20" fill="none" stroke-width="4"/><path d="M44 20 L54 6 L50 24 Z" fill="rgba(120,120,125,.5)"/><path d="M40 26 l6 4 M37 30 l6 4" fill="none"/>',
  fogueira:
    '<path d="M14 52 L50 44 M14 44 L50 52" fill="none" stroke-width="5"/><path d="M32 12 C24 24 22 30 28 38 C24 30 34 24 32 12 M32 12 C40 22 42 30 36 38" fill="rgba(224,122,58,.45)"/><circle cx="12" cy="54" r="4"/><circle cx="52" cy="54" r="4"/><circle cx="32" cy="56" r="4"/>',
  picareta:
    '<path d="M26 58 L38 18" fill="none" stroke-width="5"/><path d="M38 18 C26 8 14 10 8 20 M38 18 C46 10 54 10 58 16" fill="none" stroke-width="4"/>',
  martelo:
    '<path d="M24 58 L38 26" fill="none" stroke-width="5"/><path d="M20 12 L52 16 L50 30 L22 28 Z" fill="rgba(120,120,125,.45)"/>',
  abrigo:
    '<path d="M10 54 L32 14 L54 54" fill="none" stroke-width="4"/><path d="M20 54 L32 30 L44 54 M32 14 L32 54" fill="none"/><path d="M16 42 L48 42" fill="none"/>',
  mapa:
    '<path d="M8 48 C20 30 30 38 40 22 C46 13 52 12 56 14" fill="none"/><path d="M8 56 C22 44 34 50 56 34" fill="none" stroke-dasharray="3 4"/><path d="M42 40 l10 10 M52 40 L42 50" fill="none" stroke="#7a2e22"/><circle cx="16" cy="18" r="5" fill="none"/>',
  cabana:
    '<path d="M8 30 L32 12 L56 30" fill="none" stroke-width="4"/><path d="M14 28 L14 54 M50 28 L50 54 M14 40 L50 40 M14 54 L50 54" fill="none"/><path d="M27 54 L27 38 L37 38 L37 54" fill="none"/>',
  pa:
    '<path d="M28 58 L38 26" fill="none" stroke-width="5"/><path d="M30 8 L50 8 L52 26 C52 36 30 36 30 26 Z" fill="rgba(120,120,125,.45)"/>',
  carne:
    '<path d="M14 38 C10 24 24 10 38 13 C52 16 57 30 50 42 C43 54 26 57 18 49 Z" fill="rgba(201,87,74,.45)"/><circle cx="18" cy="50" r="5" fill="none"/>',
  espeto:
    '<path d="M10 58 L50 14" fill="none" stroke-width="4.4"/><path d="M50 14 L57 5 L53 18 Z" fill="rgba(216,230,184,.6)"/><path d="M34 38 C31 29 39 23 46 26 C53 29 54 37 49 42 C44 47 36 46 34 38 Z" fill="rgba(201,87,74,.5)"/>',
  tripe:
    '<path d="M32 8 L12 56 M32 8 L52 56 M32 8 L32 56" fill="none" stroke-width="4.4"/><path d="M25 15 L39 15 M32 18 L32 30" fill="none"/><path d="M23 42 C21 33 29 28 36 30 C44 32 46 40 41 46 C36 52 26 50 23 42 Z" fill="rgba(154,90,48,.5)"/>',
  papel:
    '<path d="M16 6 L44 6 L54 16 L54 58 L16 58 Z" fill="rgba(244,234,210,.7)"/><path d="M44 6 L44 16 L54 16 M22 24 L48 24 M22 32 L48 32" fill="none"/>',
  caderno:
    '<path d="M16 6 L50 6 L50 58 L16 58 Z" fill="rgba(122,90,61,.45)"/><path d="M22 6 L22 58 M28 14 L46 14 L46 50 L28 50 Z" fill="none"/>',
  folha_projeto:
    '<path d="M10 8 L54 8 L54 56 L10 56 Z" fill="rgba(239,227,194,.7)"/><path d="M16 44 L30 20 L38 34 L44 26 L50 44" fill="none"/>',
  resina:
    '<path d="M32 6 C32 6 15 28 15 41 A17 15 0 0 0 49 41 C49 28 32 6 32 6 Z" fill="rgba(216,138,46,.5)"/><ellipse cx="25" cy="40" rx="4.6" ry="7" fill="rgba(240,180,94,.6)"/>',
  recipiente:
    '<path d="M20 22 L44 22 L47 56 L17 56 Z" fill="rgba(154,164,172,.45)"/><path d="M26 22 C26 13 38 13 38 22" fill="none"/>',
  combustivel:
    '<path d="M20 22 L44 22 L47 56 L17 56 Z" fill="rgba(184,69,46,.45)"/><path d="M26 22 C26 13 38 13 38 22" fill="none"/><path d="M32 36 C27 42 27 47 32 50 C37 47 37 42 32 36 Z" fill="rgba(244,196,106,.7)"/>',
  pegadas:
    '<ellipse cx="22" cy="20" rx="6" ry="9" fill="rgba(91,67,38,.35)"/><ellipse cx="42" cy="38" rx="6" ry="9" fill="rgba(91,67,38,.35)"/><circle cx="16" cy="9" r="2.4"/><circle cx="22" cy="7" r="2.4"/><circle cx="28" cy="9" r="2.4"/><circle cx="36" cy="27" r="2.4"/><circle cx="42" cy="25" r="2.4"/><circle cx="48" cy="27" r="2.4"/>',
};

function sketchSvg(icon: string): string {
  const inner = SKETCH_PATHS[icon] ?? '<circle cx="32" cy="32" r="16" fill="none"/>';
  return (
    `<svg class="sketch" viewBox="0 0 64 64" aria-hidden="true" ` +
    `stroke="#5b4326" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round">${inner}</svg>`
  );
}

function diagramHtml(recipeKey: string): string {
  const diagram = DIAGRAMS[recipeKey];
  if (!diagram) return '';
  const item = (s: SketchItem): string =>
    `<span class="sketch-item">${sketchSvg(s.icon)}<span class="sketch-label">${s.label}</span></span>`;
  const parts = diagram.ingredients.map(item).join('<span class="sketch-op">+</span>');
  return (
    `<div class="recipe-diagram">${parts}` +
    `<span class="sketch-op sketch-arrow">${iconSvg('seta', 26)}</span>${item(diagram.result)}</div>`
  );
}

// --- Vista do livro (DOM) --------------------------------------------------

export interface BookOpenOptions {
  /** Folha solta: página única rasgada, sem capa/lombada. */
  loose?: boolean;
  /** Página onde reabrir (lembrada do save). */
  initialPage?: number;
  /** Avisa a página atual para persistir. */
  onPageChange?: (page: number) => void;
}

const TURN_MS = 720;

/** Virada em andamento (botão, seta ou arrasto seguindo o dedo/mouse). */
interface ActiveTurn {
  direction: 1 | -1;
  fromStart: number;
  toStart: number;
  singlePrev: boolean;
  startAngle: number;
  endAngle: number;
  progress: number;
  crossed: boolean;
}

export class BookView {
  private root: HTMLElement | null;
  private objectEl: HTMLElement | null;
  private spreadEl: HTMLElement | null;
  private sheetEl: HTMLElement | null;
  private staticEl: HTMLElement | null;
  private prevBtn: HTMLButtonElement | null;
  private nextBtn: HTMLButtonElement | null;
  private indicatorEl: HTMLElement | null;
  private pages: BookPage[] = [];
  private nav: BookNavigator | null = null;
  private loose = false;
  private turning = false;
  private onPageChange: ((page: number) => void) | null = null;
  /** Guardou de vez (modal fechou): main relocka a mira. */
  onClose: (() => void) | null = null;
  private activeTurn: ActiveTurn | null = null;
  /** Folha solta girando no eixo vertical central, no lugar. */
  private looseSpin = new LoosePageSpin();
  private looseAnim: { from: number; to: number; startedAt: number; duration: number } | null = null;

  private get looseFlipped(): boolean {
    return this.looseSpin.flipped;
  }
  private drag: {
    id: number;
    startX: number;
    lastX: number;
    startTime: number;
    pageWidth: number;
    direction: 1 | -1;
    started: boolean;
  } | null = null;
  /** Clique da borda logo após arrastar não vira outra página. */
  private suppressClickUntil = 0;
  /** Livro fechado girável (abrir só pelo botão). */
  private cover = new ClosedBookState();
  private closedEl: HTMLElement | null;
  private openBtn: HTMLButtonElement | null;
  /** Guardar: sai de vez, volta ao jogo (sempre visível). */
  private closeBtn: HTMLButtonElement | null;
  /** Fechar: livro aberto volta ao fechado girável (só aberto). */
  private foldBtn: HTMLButtonElement | null;
  private coverDrag: { id: number; lastX: number; lastY: number } | null = null;

  constructor(signal?: AbortSignal) {
    const opts = signal ? { signal } : undefined;
    this.root = document.getElementById('book');
    this.objectEl = document.getElementById('book-object');
    this.spreadEl = document.getElementById('book-spread');
    this.sheetEl = document.getElementById('book-sheet');
    this.staticEl = document.getElementById('book-static');
    this.prevBtn = document.getElementById('btn-book-prev') as HTMLButtonElement | null;
    this.nextBtn = document.getElementById('btn-book-next') as HTMLButtonElement | null;
    this.indicatorEl = document.getElementById('book-indicator');
    this.closedEl = document.getElementById('book-closed');
    this.openBtn = document.getElementById('btn-open-book') as HTMLButtonElement | null;
    this.closeBtn = document.getElementById('btn-close-book') as HTMLButtonElement | null;
    this.foldBtn = document.getElementById('btn-fold-book') as HTMLButtonElement | null;

    this.prevBtn?.addEventListener('click', () => this.turn(-1), opts);
    this.nextBtn?.addEventListener('click', () => this.turn(1), opts);
    this.openBtn?.addEventListener('click', () => this.openCover(), opts);
    // Guardar é direto: fecha e volta ao jogo, sem passar pelo
    // livro fechado (o Thiago não achou como guardar).
    this.closeBtn?.addEventListener('click', () => this.close(true), opts);
    this.foldBtn?.addEventListener('click', () => this.close(), opts);
    const edgeTurn = (direction: 1 | -1) => (): void => {
      if (Date.now() < this.suppressClickUntil) return;
      this.turn(direction);
    };
    document.getElementById('book-edge-prev')?.addEventListener('click', edgeTurn(-1), opts);
    document.getElementById('book-edge-next')?.addEventListener('click', edgeTurn(1), opts);

    // Arrastar gira a página acompanhando o dedo/mouse (folha solta
    // inclusive, para o verso e de volta); soltar completa a virada
    // ou a folha volta assentando, conforme o ponto/velocidade.
    const stage = document.getElementById('book-stage');
    stage?.addEventListener('pointerdown', (e) => {
      if (!this.isOpen || this.turning || this.drag || this.coverDrag) return;
      // Fechado: arrastar gira o livro inteiro em 3D.
      if (!this.loose && this.cover.closed) {
        this.coverDrag = { id: e.pointerId, lastX: e.clientX, lastY: e.clientY };
        stage.setPointerCapture?.(e.pointerId);
        return;
      }
      const rect = stage.getBoundingClientRect();
      const perView = this.loose ? 1 : (this.nav?.pagesPerView ?? 1);
      this.drag = {
        id: e.pointerId,
        startX: e.clientX,
        lastX: e.clientX,
        startTime: performance.now(),
        pageWidth: Math.max(80, rect.width / perView),
        direction: 1,
        started: false,
      };
      stage.setPointerCapture?.(e.pointerId);
    }, opts);
    stage?.addEventListener('pointermove', (e) => {
      if (this.coverDrag && e.pointerId === this.coverDrag.id) {
        this.cover.drag(e.clientX - this.coverDrag.lastX, e.clientY - this.coverDrag.lastY);
        this.coverDrag.lastX = e.clientX;
        this.coverDrag.lastY = e.clientY;
        this.applyCoverTransform();
        return;
      }
      const drag = this.drag;
      if (!drag || e.pointerId !== drag.id) return;
      const dx = e.clientX - drag.startX;
      if (this.loose) {
        // Folha solta: gira no eixo vertical central, no lugar,
        // acompanhando o gesto nos dois sentidos.
        if (!drag.started && Math.abs(dx) < 4) return;
        if (!drag.started) {
          drag.started = true;
          this.buildLooseSheet();
        }
        this.looseSpin.dragBy(e.clientX - drag.lastX, drag.pageWidth);
        drag.lastX = e.clientX;
        this.applyLooseAngle();
        return;
      }
      if (!drag.started) {
        if (Math.abs(dx) < 10) return;
        drag.direction = dx < 0 ? 1 : -1;
        if (!this.beginTurn(drag.direction)) {
          this.drag = null;
          return;
        }
        drag.started = true;
      }
      const signed = drag.direction === 1 ? -dx : dx;
      const progress = Math.max(0, Math.min(1, signed / drag.pageWidth));
      this.setTurnProgress(progress);
    }, opts);
    const endDrag = (e: PointerEvent, cancelled: boolean): void => {
      if (this.coverDrag && e.pointerId === this.coverDrag.id) {
        this.coverDrag = null;
        return;
      }
      const drag = this.drag;
      if (!drag || e.pointerId !== drag.id) return;
      this.drag = null;
      if (!drag.started) return;
      this.suppressClickUntil = Date.now() + 350;
      if (this.loose) {
        // Soltar assenta na face mais próxima (frente ou verso).
        this.animateLooseTo(cancelled
          ? Math.round((this.looseSpin.angle - (e.clientX - drag.startX)) / 180) * 180
          : this.looseSpin.settleTarget());
        return;
      }
      if (!this.activeTurn) return;
      const dx = e.clientX - drag.startX;
      const complete = !cancelled && shouldCompleteDrag(
        this.activeTurn.progress,
        dx,
        performance.now() - drag.startTime,
      );
      this.animateTurnTo(complete ? 1 : 0, complete);
    };
    stage?.addEventListener('pointerup', (e) => endDrag(e, false), opts);
    stage?.addEventListener('pointercancel', (e) => endDrag(e, true), opts);

    window.addEventListener('resize', () => {
      if (!this.isOpen || !this.nav || this.loose) return;
      const perView = this.pagesPerView();
      if (perView !== this.nav.pagesPerView) {
        this.nav.setPerView(perView);
        this.renderSpread(this.nav.startPage);
        this.refreshControls();
      }
    }, opts);
  }

  get isOpen(): boolean {
    return this.root !== null && !this.root.classList.contains('hidden');
  }

  /** Duas páginas em tela larga; uma no celular em pé. */
  private pagesPerView(): 1 | 2 {
    return window.innerWidth >= 720 && window.innerWidth > window.innerHeight * 0.85 ? 2 : 1;
  }

  open(pages: BookPage[], options: BookOpenOptions = {}): void {
    if (!this.root || pages.length === 0) return;
    this.pages = pages;
    this.loose = options.loose === true;
    this.onPageChange = options.onPageChange ?? null;
    this.turning = false;
    this.activeTurn = null;
    this.looseSpin.reset();
    this.looseAnim = null;
    this.drag = null;
    this.clearSheet();
    const perView = this.loose ? 1 : this.pagesPerView();
    this.nav = new BookNavigator(pages.length, perView, options.initialPage ?? 0);
    this.objectEl?.classList.toggle('loose', this.loose);
    this.objectEl?.classList.toggle('single', perView === 1);
    // Livro inteiro aparece FECHADO e girável; abrir é só pelo
    // botão. Folha solta mantém o comportamento de sempre.
    if (this.loose) this.cover.open();
    else this.cover.closeToCover();
    this.coverDrag = null;
    this.applyCoverState();
    this.root.classList.remove('hidden');
    this.renderSpread(this.nav.startPage);
    this.refreshControls();
    // Abertura: o livro assenta na tela / a folha se desdobra.
    this.objectEl?.classList.remove('opening');
    void this.objectEl?.offsetWidth; // reinicia a animação
    this.objectEl?.classList.add('opening');
    this.root.focus({ preventScroll: true });
  }

  /**
   * Fechar: livro aberto volta ao estado fechado girável; já
   * fechado (ou folha solta, ou force) guarda de vez.
   */
  close(force = false): void {
    if (!force && this.isOpen && !this.loose && !this.cover.closed) {
      this.cover.closeToCover();
      this.turning = false;
      this.activeTurn = null;
      this.drag = null;
      this.clearSheet();
      this.applyCoverState();
      this.refreshControls();
      return;
    }
    const wasOpen = this.isOpen;
    this.root?.classList.add('hidden');
    this.root?.classList.remove('closed-book');
    this.objectEl?.classList.remove('closed');
    this.turning = false;
    this.activeTurn = null;
    this.looseSpin.reset();
    this.looseAnim = null;
    this.drag = null;
    this.coverDrag = null;
    this.clearSheet();
    if (wasOpen) this.onClose?.();
  }

  /** Botão "Abrir o livro": único caminho do fechado para as páginas. */
  private openCover(): void {
    if (!this.isOpen || this.loose || !this.cover.closed) return;
    this.cover.open();
    this.applyCoverState();
    if (this.nav) this.renderSpread(this.nav.startPage);
    this.refreshControls();
    this.objectEl?.classList.remove('opening');
    void this.objectEl?.offsetWidth;
    this.objectEl?.classList.add('opening');
  }

  private applyCoverTransform(): void {
    if (this.closedEl) {
      this.closedEl.style.transform =
        `rotateX(${this.cover.rotX}deg) rotateY(${this.cover.rotY}deg)`;
    }
  }

  private applyCoverState(): void {
    const closed = !this.loose && this.cover.closed;
    this.objectEl?.classList.toggle('closed', closed);
    this.root?.classList.toggle('closed-book', closed);
    if (this.closeBtn) {
      this.closeBtn.textContent = this.loose ? 'Guardar a página' : 'Guardar o livro';
    }
    if (this.foldBtn) {
      this.foldBtn.style.display = !this.loose && !closed ? '' : 'none';
    }
    this.applyCoverTransform();
  }

  /** Vira a folha sobre a lombada, com frente/verso e sombra. */
  turn(direction: 1 | -1): void {
    if (!this.isOpen || !this.nav || this.turning) return;
    if (!this.loose && this.cover.closed) return; // fechado: só o botão abre
    if (this.loose) {
      // Folha solta: setas/botões giram meia-volta no eixo central.
      if (direction === 1 && this.looseFlipped) return;
      if (direction === -1 && !this.looseFlipped) return;
      this.buildLooseSheet();
      const base = this.looseSpin.settleTarget();
      this.animateLooseTo(base + (direction === 1 ? -180 : 180));
      return;
    }
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reduced || !this.sheetEl) {
      const result = this.nav.turn(direction);
      if (!result) return;
      this.onPageChange?.(result.toStart);
      this.renderSpread(result.toStart);
      this.refreshControls();
      return;
    }
    if (this.beginTurn(direction)) this.animateTurnTo(1, true);
  }

  /**
   * Prepara a folha que gira (frente/verso, base e página estática).
   * A navegação só se confirma ao completar; arrasto cancelado volta.
   */
  private beginTurn(direction: 1 | -1): boolean {
    if (!this.isOpen || !this.nav || this.turning || !this.sheetEl) return false;
    const fromStart = this.nav.startPage;
    const result = this.nav.turn(direction);
    if (!result) return false;
    const perView = this.nav.pagesPerView;
    this.turning = true;

    // Base já é o destino; a folha que gira cobre o que ainda é "antes".
    // Exceção: uma página por vez voltando — a folha anterior entra
    // girando da esquerda e pousa sobre a atual, então a base só vira
    // destino quando ela passa da metade.
    const singlePrev = perView === 1 && direction === -1;
    const frontPage = singlePrev
      ? this.pages[result.toStart]
      : direction === 1
        ? this.pages[fromStart + perView - 1]
        : this.pages[fromStart];
    const backPage = singlePrev
      ? this.pages[fromStart]
      : perView === 1
        ? undefined // verso em branco: o destino já está embaixo
        : direction === 1
          ? this.pages[result.toStart]
          : this.pages[result.toStart + perView - 1];
    this.renderSpread(singlePrev ? fromStart : result.toStart);

    // A página que não gira continua sendo a antiga até a folha pousar
    // sobre ela (senão o destino apareceria antes da hora).
    if (perView === 2 && this.staticEl) {
      const staticPage = direction === 1 ? this.pages[fromStart] : this.pages[fromStart + 1];
      if (staticPage) {
        this.staticEl.innerHTML = '';
        this.staticEl.appendChild(this.pageElement(staticPage, direction === 1 ? 'left' : 'right'));
        this.staticEl.className = `book-static ${direction === 1 ? 'left' : 'right'}`;
        this.staticEl.style.display = 'block';
      }
    }

    this.buildSheet(
      frontPage,
      backPage,
      perView === 1 ? 'full' : direction === 1 ? 'right' : 'left',
      direction === 1 ? 'right' : 'left',
      direction === 1 ? 'left' : 'right',
    );
    this.activeTurn = {
      direction,
      fromStart,
      toStart: result.toStart,
      singlePrev,
      startAngle: singlePrev ? 180 : 0,
      endAngle: singlePrev ? 0 : direction === 1 ? -180 : 180,
      progress: 0,
      crossed: false,
    };
    this.setTurnProgress(0);
    this.refreshControls();
    return true;
  }

  /**
   * Folha solta como objeto de duas faces distintas girando no eixo
   * VERTICAL CENTRAL, no lugar: frente é a construção anotada, verso
   * é outro conteúdo do náufrago (mapa/contas/pegadas conforme o
   * ponto), legível — nunca a frente espelhada. A face de trás usa
   * rotateY(180deg) próprio, então ao assentar no verso o texto lê
   * normal, não invertido.
   */
  private buildLooseSheet(): void {
    if (!this.sheetEl || this.pages.length === 0) return;
    if (this.sheetEl.classList.contains('loose-spin') && this.sheetEl.childElementCount > 0) return;
    const page = this.pages[0];
    const back = page.spot ? loosePageBack(page.spot) : null;
    const backEl = document.createElement('article');
    backEl.className = 'book-page single kind-loose loose-back';
    // Só as inscrições do náufrago: nenhum rótulo meta na folha.
    backEl.innerHTML = back
      ? '<span class="tape" aria-hidden="true"></span>' +
        `<h3>${back.title}</h3>` +
        `<div class="recipe-diagram"><span class="sketch-item">${sketchSvg(back.icon)}` +
        `<span class="sketch-label">${back.label}</span></span></div>` +
        `<p>${back.body}</p><p class="hand-note">${back.note}</p>` +
        '<p class="hand-note">— M.</p>'
      : '<span class="tape" aria-hidden="true"></span>';
    this.buildSheet(page, undefined, 'full', 'single', 'single', backEl);
    this.sheetEl.classList.add('loose-spin');
    if (this.spreadEl) this.spreadEl.style.visibility = 'hidden';
    this.applyLooseAngle();
  }

  /** Aplica o ângulo da folha solta: só rotateY no centro, sem sair do lugar. */
  private applyLooseAngle(): void {
    if (!this.sheetEl) return;
    const angle = this.looseSpin.angle;
    // Escurecimento por overlay nas faces (--sheet-shade), nunca
    // filter na folha: filter achata o preserve-3d e o verso vira
    // a frente espelhada (defeito visto pelo Thiago na v8).
    const shade = Math.abs(Math.sin((angle * Math.PI) / 180)) * 0.18;
    this.sheetEl.style.transform = `rotateY(${angle}deg)`;
    this.sheetEl.style.setProperty('--sheet-shade', shade.toFixed(3));
  }

  /** Anima a folha solta até assentar numa face (múltiplo de 180°). */
  private animateLooseTo(target: number): void {
    const from = this.looseSpin.angle;
    const distance = Math.abs(target - from);
    if (distance < 0.5) {
      this.looseSpin.angle = target;
      this.finishLooseSpin();
      return;
    }
    this.turning = true;
    this.refreshControls();
    const duration = Math.max(160, (TURN_MS * distance) / 180);
    const anim = { from, to: target, startedAt: performance.now(), duration };
    this.looseAnim = anim;
    const tick = (): void => {
      if (this.looseAnim !== anim) return;
      const t = Math.min(1, (performance.now() - anim.startedAt) / anim.duration);
      const eased = 1 - Math.pow(1 - t, 3);
      this.looseSpin.angle = anim.from + (anim.to - anim.from) * eased;
      this.applyLooseAngle();
      if (t < 1) {
        requestAnimationFrame(tick);
      } else {
        this.looseAnim = null;
        this.looseSpin.angle = anim.to;
        this.finishLooseSpin();
      }
    };
    requestAnimationFrame(tick);
  }

  private finishLooseSpin(): void {
    this.turning = false;
    this.applyLooseAngle();
    if (!this.looseFlipped) {
      // Frente assentada: volta à folha estática (arrastar reconstrói).
      this.clearSheet();
      this.renderSpread(0);
    }
    // Verso assentado: a folha fica, pronta para girar de volta.
    this.refreshControls();
  }

  private buildSheet(
    frontPage: BookPage | undefined,
    backPage: BookPage | undefined,
    sheetClass: 'full' | 'right' | 'left',
    frontSide: 'left' | 'right' | 'single',
    backSide: 'left' | 'right' | 'single',
    backElement?: HTMLElement,
  ): void {
    const sheet = this.sheetEl;
    if (!sheet) return;
    sheet.getAnimations().forEach((a) => a.cancel());
    sheet.innerHTML = '';
    const front = document.createElement('div');
    front.className = 'sheet-face sheet-front';
    if (frontPage) front.appendChild(this.pageElement(frontPage, frontSide));
    const back = document.createElement('div');
    back.className = 'sheet-face sheet-back';
    if (backElement) {
      back.appendChild(backElement);
    } else if (backPage) {
      back.appendChild(this.pageElement(backPage, backSide));
    } else {
      const blank = document.createElement('div');
      blank.className = 'book-page blank single';
      back.appendChild(blank);
    }
    sheet.append(front, back);
    sheet.className = `book-sheet ${sheetClass} turning`;
    sheet.style.display = 'block';
  }

  /** Posiciona a folha num progresso da virada (arrasto ou animação). */
  private setTurnProgress(progress: number): void {
    const active = this.activeTurn;
    const sheet = this.sheetEl;
    if (!active || !sheet) return;
    active.progress = Math.max(0, Math.min(1, progress));
    const angle = dragTurnAngle(active.startAngle, active.endAngle, active.progress);
    const bend = (active.direction === 1 ? -1 : 1) * Math.sin(active.progress * Math.PI) * 2.2;
    sheet.style.transform = `rotateY(${angle}deg) skewY(${bend}deg)`;
    sheet.style.setProperty(
      '--sheet-shade',
      (Math.sin(active.progress * Math.PI) * 0.22).toFixed(3),
    );
    // Passada a lombada, a folha cobre a página antiga: ela sai de cena
    // (e volta se o arrasto recuar para antes da metade).
    const crossed = active.progress > 0.52;
    if (crossed !== active.crossed) {
      active.crossed = crossed;
      if (this.staticEl) {
        this.staticEl.style.display = crossed ? 'none' : 'block';
      }
      if (active.singlePrev) {
        this.renderSpread(crossed ? active.toStart : active.fromStart);
      }
    }
  }

  /** Anima a folha do progresso atual até completar ou voltar. */
  private animateTurnTo(target: 0 | 1, complete: boolean): void {
    const active = this.activeTurn;
    const sheet = this.sheetEl;
    if (!active || !sheet) return;
    const from = active.progress;
    const distance = Math.abs(target - from);
    if (distance < 0.01) {
      this.setTurnProgress(target);
      this.finishTurn(complete);
      return;
    }
    const duration = Math.max(140, TURN_MS * distance);
    const bendSign = active.direction === 1 ? -1 : 1;
    const frame = (t: number): Keyframe => {
      const angle = dragTurnAngle(active.startAngle, active.endAngle, t);
      const bend = bendSign * Math.sin(t * Math.PI) * 2.2;
      // Sem filter no keyframe (achataria o 3D); o escurecimento
      // vem do tick via --sheet-shade em setTurnProgress.
      return { transform: `rotateY(${angle}deg) skewY(${bend}deg)` };
    };
    const animation = sheet.animate([frame(from), frame((from + target) / 2), frame(target)], {
      duration,
      easing: 'cubic-bezier(.45,.05,.35,1)',
      fill: 'forwards',
    });
    // Acompanha a metade para trocar base/página estática na hora certa.
    const startedAt = performance.now();
    const tick = (): void => {
      if (this.activeTurn !== active) return;
      const t = Math.min(1, (performance.now() - startedAt) / duration);
      this.setTurnProgress(from + (target - from) * t);
      if (t < 1) requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
    let done = false;
    const finish = (): void => {
      if (done || this.activeTurn !== active) return;
      done = true;
      this.setTurnProgress(target);
      this.finishTurn(complete);
    };
    animation.finished.then(finish).catch(finish);
    window.setTimeout(finish, duration + 120);
  }

  private finishTurn(complete: boolean): void {
    const active = this.activeTurn;
    if (!active) return;
    this.activeTurn = null;
    this.turning = false;
    if (!complete && this.nav) this.nav.jumpTo(active.fromStart);
    if (complete) this.onPageChange?.(active.toStart);
    this.clearSheet();
    this.renderSpread(complete ? active.toStart : active.fromStart);
    this.refreshControls();
  }

  private clearSheet(): void {
    if (this.sheetEl) {
      this.sheetEl.getAnimations().forEach((a) => a.cancel());
      this.sheetEl.style.display = 'none';
      this.sheetEl.style.transform = '';
      this.sheetEl.style.removeProperty('--sheet-shade');
      this.sheetEl.innerHTML = '';
      this.sheetEl.className = 'book-sheet';
    }
    if (this.staticEl) {
      this.staticEl.style.display = 'none';
      this.staticEl.innerHTML = '';
    }
    if (this.spreadEl) this.spreadEl.style.visibility = '';
  }

  private refreshControls(): void {
    const nav = this.nav;
    const closed = !this.loose && this.cover.closed;
    // Folha solta: ‹ volta da frente, › gira para o verso (e arrastar também).
    const canPrev = !closed && (this.loose ? this.looseFlipped : !!nav?.canPrev);
    const canNext = !closed && (this.loose ? !this.looseFlipped : !!nav?.canNext);
    if (this.prevBtn) this.prevBtn.disabled = !canPrev || this.turning;
    if (this.nextBtn) this.nextBtn.disabled = !canNext || this.turning;
    const edgePrev = document.getElementById('book-edge-prev') as HTMLButtonElement | null;
    const edgeNext = document.getElementById('book-edge-next') as HTMLButtonElement | null;
    if (edgePrev) edgePrev.disabled = !canPrev || this.turning;
    if (edgeNext) edgeNext.disabled = !canNext || this.turning;
    if (this.indicatorEl && nav) {
      const visible = nav.visiblePages();
      this.indicatorEl.textContent = closed
        ? 'arraste para girar o livro'
        : this.loose
        ? 'arraste para girar a página'
        : visible.length === 2
          ? `páginas ${visible[0] + 1}–${visible[1] + 1} de ${nav.pageCount}`
          : `página ${visible[0] + 1} de ${nav.pageCount}`;
    }
  }

  private renderSpread(start: number): void {
    if (!this.spreadEl || !this.nav) return;
    this.spreadEl.innerHTML = '';
    const perView = this.nav.pagesPerView;
    for (let i = 0; i < perView; i++) {
      const page = this.pages[start + i];
      if (page) {
        this.spreadEl.appendChild(
          this.pageElement(page, perView === 1 ? 'single' : i === 0 ? 'left' : 'right'),
        );
      } else {
        const blank = document.createElement('div');
        blank.className = 'book-page blank right';
        this.spreadEl.appendChild(blank);
      }
    }
  }

  /** Uma página física: papel, manchas, letra à mão e número. */
  private pageElement(page: BookPage, side: 'left' | 'right' | 'single'): HTMLElement {
    const el = document.createElement('article');
    el.className = `book-page ${side} kind-${page.kind}${page.recovered ? ' recovered' : ''}${page.extraRecipe ? ' has-extra' : ''}`;
    const index = this.pages.indexOf(page);
    const num = index >= 0 && page.kind !== 'cover'
      ? `<span class="page-number">${index + 1}</span>`
      : '';
    const tape = page.recovered || page.kind === 'loose'
      ? '<span class="tape" aria-hidden="true"></span>'
      : '';

    switch (page.kind) {
      case 'cover':
        el.innerHTML =
          `<div class="cover-frame">` +
          `<div class="cover-compass" aria-hidden="true">${iconSvg('bussola', 54)}</div>` +
          `<h2 class="cover-title">Diário de<br>um náufrago</h2>` +
          `<p class="cover-sub">o que aprendi nesta ilha,<br>para quem vier depois</p>` +
          `<div class="cover-rule" aria-hidden="true"></div>` +
          `<p class="cover-sign">— M.</p></div>`;
        break;
      case 'intro':
        el.innerHTML =
          `${tape}<h3>Para quem achou isto</h3>` +
          `<p>Se você está lendo, eu já fui embora — ou não consegui ir.</p>` +
          `<p>Anotei o que aprendi com as mãos. O resto, descubra você: ` +
          `junte o que a ilha dá e veja o que acontece. A proporção manda: ` +
          `quantas pedras, quantos galhos, quanta fibra — e o que puser ` +
          `a mais reforça aquele pedaço. A ilha ensina quem tenta.</p>` +
          `<p class="hand-note">não confie no mar à noite.</p>${num}`;
        break;
      case 'recipe':
      case 'loose': {
        const recipe = page.recipe ? RECIPE_TEXT[page.recipe] : undefined;
        const title = recipe ? recipe.title.replace(/^\S+\s/, '') : 'Anotação';
        // Folha solta e página colada de volta: só as inscrições do
        // náufrago na folha, nenhum rótulo de interface (regra do
        // Thiago) — a fita já diz que ela foi recuperada.
        const head = '';
        const foot = '';
        const extra = page.extraRecipe ? RECIPE_TEXT[page.extraRecipe] : undefined;
        const extraHtml = extra
          ? `<h3 class="loose-extra-title">${extra.title.replace(/^\S+\s/, '')}</h3>` +
            (page.extraRecipe ? diagramHtml(page.extraRecipe) : '') +
            `<p>${extra.body}</p>`
          : '';
        el.innerHTML =
          `${tape}${head}<h3>${title}</h3>` +
          (page.recipe ? diagramHtml(page.recipe) : '') +
          `<p>${recipe?.body ?? ''}</p>${extraHtml}${foot}${num}`;
        break;
      }
      case 'torn':
        el.innerHTML =
          `<h3>…</h3>` +
          `<p class="torn-fragment">…e foi assim que eu fiz a jangada. ` +
          `Primeiro amarre os troncos com</p>` +
          `<p class="torn-note">…o resto o mar levou.</p>${num}`;
        break;
      case 'note':
        el.innerHTML =
          `<h3>Última página</h3>` +
          `<p>Se o barco voltar, eu vou. Se não voltar, fico — e a ilha ` +
          `deixa de ser prisão para virar casa.</p>` +
          `<p>Cuide das ferramentas: o fio gasta, a amarra afrouxa, o cabo ` +
          `cansa. Nada volta novo — mas tudo pode virar outra coisa.</p>` +
          `<p class="hand-note">boa sorte. — M.</p>${num}`;
        break;
    }
    return el;
  }
}
