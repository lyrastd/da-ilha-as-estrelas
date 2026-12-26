/**
 * Catálogo de eventos sonoros (Camada 4 · v24) — lógica pura.
 *
 * Regra central do mapa de sons: som nasce do evento real do jogo,
 * nunca de temporizador solto. Este catálogo é a lista fechada do
 * que pode soar; o motor (audio.ts) só toca o que está aqui, e o
 * registro de disparos permite conferir na bancada que cada evento
 * soou e que nenhum som órfão tocou fora do evento.
 *
 * Mistura escolhida pelo Thiago: ambiente e bichos são gravações
 * reais livres (CC0, créditos no README); impactos, passos e
 * interface são gerados por código, sincronizados ao gesto.
 */
export const SOUND_EVENTS = [
  // Movimento
  'passo-areia', 'passo-grama', 'passo-terra', 'passo-pedra',
  'passo-agua', 'pulo', 'aterrissagem', 'mergulho', 'emersao',
  'bracada', 'escorregao',
  // Ferramenta e coleta
  'vento-golpe', 'impacto-madeira', 'impacto-pedra', 'impacto-terra',
  'impacto-areia', 'impacto-arbusto', 'impacto-carne', 'impacto-agua',
  'arvore-caindo', 'pedra-esgotada', 'coleta', 'coleta-concha',
  'coleta-fibra', 'coleta-fruta', 'coleta-carcaca',
  // Construção e mochila
  'construir', 'construir-falha', 'colocar-estrutura', 'desmontar',
  'mochila-abrir', 'mochila-fechar', 'livro-abrir', 'livro-fechar',
  'pagina', 'trocar-ferramenta', 'ferramenta-critica',
  'ferramenta-quebrou', 'diario-descoberta',
  // Fogo e comida
  'fogueira-armar', 'fogueira-acender', 'fogueira-abafar',
  'combustivel', 'cinzas', 'assar-chiado', 'carne-pronta',
  'carne-queimou', 'carne-virar', 'espetar-carne',
  // Ambiente (camadas reais, cruzam conforme o lugar)
  'ambiente-mar', 'ambiente-mata', 'ambiente-vento', 'fogo-crepitar',
  // Bichos (só em mudança de estado, pela posição)
  'bicho-porco', 'bicho-cabra', 'bicho-gaivota', 'bicho-garca',
  'bicho-caranguejo', 'bicho-tartaruga', 'bicho-lagarto',
  'bicho-peixe', 'bicho-atingido', 'bicho-morto', 'bicho-fosso',
  'bicho-fuga',
  // Escavação e água na concha
  'cavar-pa', 'cavar-picareta', 'cavar-machado-raiz', 'cavar-falha',
  'monte-assentando', 'tampar-buraco', 'soterrado-revelado',
  'concha-encher', 'concha-beber',
  // Descoberta e interface mínima
  'livro-encontrado', 'pagina-encontrada', 'interface-confirmar',
  'interface-voltar',
] as const;

export type SoundEvent = typeof SOUND_EVENTS[number];

/**
 * Atenuação por distância: 1 perto, caindo suave até 0 no alcance.
 * É a conta que faz bicho/fogo longe soarem longe — sem corte seco.
 */
export function distanceGain(distance: number, range: number): number {
  if (range <= 0) return 0;
  const t = Math.min(1, Math.max(0, distance / range));
  const fall = 1 - t;
  return fall * fall * (3 - 2 * fall) * (1 / (1 + distance * 0.08));
}

/** Panorama pela direção: -1 esquerda, +1 direita, 0 na frente/atrás. */
export function panFor(
  listenerX: number, listenerZ: number,
  forwardX: number, forwardZ: number,
  sourceX: number, sourceZ: number,
): number {
  const dx = sourceX - listenerX;
  const dz = sourceZ - listenerZ;
  const len = Math.hypot(dx, dz);
  if (len < 0.001) return 0;
  // Direita do ouvinte = frente girado -90° no plano XZ.
  const rightX = -forwardZ;
  const rightZ = forwardX;
  return Math.min(1, Math.max(-1, (dx * rightX + dz * rightZ) / len));
}
