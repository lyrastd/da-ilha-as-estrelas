/**
 * Coerência de interface (Camada 7 · v2): lógica pura do fluxo
 * desktop × celular. No desktop o cursor vive travado na mira,
 * então botão de HUD é beco — quem abre painel é tecla. No
 * celular quem abre é o botão, e o prompt não pode falar de
 * tecla que não existe na tela.
 */

/**
 * Tecla de extrair combustível do tanque do navio (desktop,
 * Camada 7 · v4): outro botão, porque o E é assumir o leme —
 * no convés perto do tanque, E roubava em vez de pilotar.
 * No celular o mesmo gesto é o botão ENCHER (useBtn), com o
 * botão grande continuando LEME/EMBARCAR.
 */
export const SHIP_FUEL_KEY = 'KeyF';

/** Tecla do painel de clima/hora/turno do criativo (desktop). */
export const CREATIVE_WORLD_KEY = 'KeyV';

/**
 * Com modal aberto, tecla de jogo não vaza para trás do painel:
 * só fechar/trocar de painel (M/Tab/Esc) e virar página do
 * livro (setas, tratadas antes) continuam valendo.
 */
export function modalBlocksGameKey(code: string): boolean {
  return code !== 'KeyM' && code !== 'Tab' && code !== 'Escape';
}

/**
 * Prompt no celular: troca a linguagem de teclado/mouse pelos
 * botões que estão na tela (USAR/COLETAR/FOGUEIRA/mochila).
 * O rótulo original continua sendo a fonte única da ação.
 */
export function touchPromptLabel(label: string): string {
  // Embarcação: W/A/D/S/E não existem no celular; o joystick
  // rema/vira e o botão grande larga/volta ao leme.
  if (label.startsWith('Motor (')) {
    return label.replace(
      / — .*$/,
      ' — alavanca acelera sozinho, timão vira, FREIO segura, CONVÉS larga o leme',
    );
  }
  if (label.startsWith('Jangada a vela')) {
    return 'Jangada a vela — joystick avança e vira, CONVÉS larga o leme';
  }
  if (label.startsWith('Barco encalhado')) {
    return 'Barco encalhado — joystick para trás desencalha, CONVÉS larga o leme';
  }
  if (label.startsWith('Remando')) {
    return 'Remando — joystick rema e vira, CONVÉS larga o leme';
  }
  if (label.startsWith('Sobre o convés')) {
    return label.includes('segue andando')
      ? 'Sobre o convés — o barco segue andando; LEME volta ao leme, pule ou saia pela borda'
      : 'Sobre o convés — ande livre; LEME volta ao leme, pule ou saia pela borda';
  }
  return label
    .replace(/F enche o recipiente/g, 'ENCHER enche o recipiente')
    .replace(/; E volta ao leme/g, '; LEME volta ao leme')
    .replace(/\(F — [^)]*\)/g, '(botão FOGUEIRA)')
    .replace(/\(M\)/g, '(mochila)')
    .replace(/Clique\/E/g, 'USAR/COLETAR')
    .replace(/Clique ou E/g, 'USAR ou COLETAR')
    .replace(/Segure o clique/g, 'Segure USAR')
    .replace(/segure o clique/g, 'segure USAR')
    .replace(/segurar clique/g, 'segurar USAR')
    .replace(/Clique comer/g, 'USAR para comer')
    .replace(/Clique para fisgar/g, 'FISGAR para fisgar')
    .replace(/clique recolhe/g, 'USAR recolhe')
    .replace(/Clique — /g, 'USAR — ')
    .replace(/Clique /g, 'USAR ')
    .replace(/clique /g, 'USAR ')
    .replace(/· E coletar/g, '· COLETAR')
    .replace(/· E tirar/g, '· COLETAR')
    .replace(/— E raspa/g, '— COLETAR raspa')
    .replace(/E raspa/g, 'COLETAR raspa');
}
