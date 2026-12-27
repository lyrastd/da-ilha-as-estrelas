/**
 * Atalhos do navegador durante o jogo (Camada 6 · v8) — lógica pura.
 *
 * Dentro do jogo, combinações que o navegador entregaria à página
 * (Ctrl/Meta/Alt, Shift+tecla como Shift+S, F1–F12, Tab, teclas
 * de navegador/mídia) têm o comportamento padrão bloqueado, sem
 * impedir o próprio jogo de receber a tecla. Fora do jogo nada é
 * bloqueado; em campo de texto/seleção/contenteditable, digitar e
 * editar continuam intactos; em painel/menu do jogo, navegação
 * por teclado (Tab, Enter, Espaço, setas) continua acessível.
 * Combinações reservadas pelo sistema/navegador que nem chegam à
 * página (ex.: Alt+Tab, tecla do sistema) não são interceptáveis.
 */

export interface ShortcutEventLike {
  code: string;
  key?: string;
  ctrlKey?: boolean;
  metaKey?: boolean;
  altKey?: boolean;
  shiftKey?: boolean;
}

export interface ShortcutTargetLike {
  tagName?: string;
  type?: string;
  isContentEditable?: boolean;
}

export interface ShortcutContext {
  /** Jogo iniciado e fora do menu principal. */
  inGame: boolean;
  /** Painel/modal/menu do jogo aberto (teclado navega a interface). */
  uiOpen?: boolean;
}

const TEXT_INPUT_TYPES = new Set([
  '', 'text', 'search', 'email', 'password', 'url', 'tel', 'number',
  'date', 'time', 'datetime-local', 'month', 'week',
]);

/** Alvo onde a tecla é digitação/edição, nunca atalho do jogo. */
export function isEditableShortcutTarget(
  target: ShortcutTargetLike | null | undefined,
): boolean {
  if (!target) return false;
  if (target.isContentEditable) return true;
  const tag = (target.tagName ?? '').toUpperCase();
  if (tag === 'TEXTAREA' || tag === 'SELECT') return true;
  if (tag === 'INPUT') {
    return TEXT_INPUT_TYPES.has((target.type ?? '').toLowerCase());
  }
  return false;
}

const UI_NAVIGATION_CODES = new Set([
  'Tab', 'Enter', 'NumpadEnter', 'Space', 'Escape',
  'ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown',
  'Home', 'End', 'PageUp', 'PageDown',
]);

const BROWSER_CODES = new Set([
  'Tab', 'F1', 'F2', 'F3', 'F4', 'F5', 'F6', 'F7', 'F8', 'F9',
  'F10', 'F11', 'F12', 'BrowserBack', 'BrowserForward',
  'BrowserRefresh', 'BrowserStop', 'BrowserSearch',
  'BrowserFavorites', 'BrowserHome', 'Help', 'PrintScreen',
  'ContextMenu', 'Find', 'Open', 'Save', 'Print',
]);

function isModifierCode(code: string): boolean {
  return code === 'ShiftLeft' || code === 'ShiftRight'
    || code === 'ControlLeft' || code === 'ControlRight'
    || code === 'AltLeft' || code === 'AltRight'
    || code === 'MetaLeft' || code === 'MetaRight'
    || code === 'CapsLock' || code === 'NumLock'
    || code === 'ScrollLock';
}

/**
 * Deve bloquear o comportamento padrão desta tecla?
 * Não para a propagação: o jogo continua recebendo WASD, Shift
 * para correr, E, M, 1–5 etc. — só o navegador não executa o
 * atalho dele (salvar, buscar, recarregar, trocar de foco…).
 */
export function shouldBlockBrowserShortcut(
  event: ShortcutEventLike,
  target: ShortcutTargetLike | null | undefined,
  context: ShortcutContext,
): boolean {
  if (!context.inGame) return false;
  if (isEditableShortcutTarget(target)) return false;
  const code = event.code ?? '';
  if (!code || isModifierCode(code)) return false;

  const modified = !!(event.ctrlKey || event.metaKey || event.altKey);
  if (modified) return true;

  if (context.uiOpen) {
    // Acessibilidade dentro dos painéis: Tab/Shift+Tab, Enter,
    // Espaço e setas operam botões, sliders e seleções. Shift+
    // letra e F1–F12 continuam bloqueados também aqui.
    if (UI_NAVIGATION_CODES.has(code)) return false;
    if (event.shiftKey) return true;
    return BROWSER_CODES.has(code);
  }

  // Jogando: Shift+S (correr para trás) e qualquer Shift+tecla
  // são do jogo, não do navegador; Tab/F5/F11 etc. idem.
  if (event.shiftKey) return true;
  return BROWSER_CODES.has(code);
}

/** Ctrl+scroll (zoom da página) e gestos equivalentes no jogo. */
export function shouldBlockBrowserWheel(
  event: { ctrlKey?: boolean; metaKey?: boolean },
  context: ShortcutContext,
): boolean {
  return context.inGame && !!(event.ctrlKey || event.metaKey);
}

/** Clique com modificador/botão do meio abrindo aba/menu no jogo. */
export function shouldBlockBrowserMouseShortcut(
  event: {
    button?: number;
    ctrlKey?: boolean;
    metaKey?: boolean;
    altKey?: boolean;
    shiftKey?: boolean;
  },
  target: ShortcutTargetLike | null | undefined,
  context: ShortcutContext,
): boolean {
  if (!context.inGame || isEditableShortcutTarget(target)) return false;
  if (event.button === 1 || event.button === 2) return true;
  return !!(event.ctrlKey || event.metaKey || event.altKey
    || event.shiftKey);
}
