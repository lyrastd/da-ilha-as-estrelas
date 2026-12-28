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
  'passo-agua', 'passo-madeira', 'pulo', 'aterrissagem', 'mergulho', 'emersao',
  // Camada 7 · v27: piso de madeira da casa maior e o
  // assoalho rangendo ao cruzar o vão entre cômodos
  'passo-piso-casa', 'casa-assoalho-rangendo',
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
  'ambiente-mar', 'ambiente-mata', 'ambiente-vento', 'ambiente-onda',
  'ambiente-folhas', 'ambiente-rajada', 'ambiente-bicho-distante',
  'ambiente-chuva', 'trovao-distante', 'relampago-trovao', 'fogueira-chuva',
  'fogo-crepitar',
  // Bichos (só em mudança de estado, pela posição)
  'bicho-porco', 'bicho-cabra', 'bicho-gaivota', 'bicho-garca',
  'bicho-caranguejo', 'bicho-tartaruga', 'bicho-lagarto',
  'bicho-peixe', 'bicho-atingido', 'bicho-morto', 'bicho-fosso',
  'bicho-fuga',
  'bicho-cachorro', 'bicho-gato', 'bicho-papagaio',
  'bicho-cobra', 'bicho-macaco', 'bicho-boi',
  // Subir em bicho maior (v11): peso, susto e queda do dorso
  'bicho-subir', 'bicho-peso', 'bicho-cair',
  // Camada 6 · v11: tato ao encostar e queimadura de tocha
  'bicho-toque', 'bicho-queimadura',
  // Hostis (v11): ameaça, golpe que acerta, corpo ferido e morte
  'bicho-ameaca', 'bicho-ataque', 'jogador-ferido', 'jogador-morreu',
  // Escavação e água na concha
  'cavar-pa', 'cavar-picareta', 'cavar-machado-raiz', 'cavar-falha',
  'monte-assentando', 'tampar-buraco', 'soterrado-revelado',
  'concha-encher', 'concha-beber',
  // Descoberta e interface mínima
  // Camada 5: troncos físicos e pátio do aparato
  'tronco-pegar', 'tronco-arrastar', 'tronco-pousar',
  'tronco-cortar', 'tronco-empilhar', 'patio-armar',
  // Camada 6 · v9: fogo que pega — ignição, propagação, crepitar
  // do incêndio e apagar chiando (água/chuva)
  'incendio-pegou', 'incendio-espalhou', 'incendio-crepitar',
  'incendio-apagou-chiando', 'incendio-consumiu',
  // v12: luz portátil, pesca e barco
  'tocha-acender', 'tocha-crepitar', 'tocha-apagar',
  'lampiao-acender', 'lampiao-apagar',
  'pesca-lancar', 'pesca-belisca', 'pesca-fisgar', 'pesca-recolher',
  'barco-remar', 'barco-casco', 'barco-encalhar',
  'barco-desembarcar-conves',
  // v13: progresso, prensa de papel, caderno e projetos
  'construir-progresso', 'construir-completo', 'prensa-prensar',
  'papel-pronto', 'caderno-anotar', 'caderno-pagina',
  'projeto-desenhar', 'projeto-completo', 'motor-ligar', 'motor-andando',
  'livro-encontrado', 'pagina-encontrada', 'interface-confirmar',
  'interface-voltar',
  // v14: travessia entre ilhas, vila e porto
  'travessia-mar-aberto', 'ilha-avistada', 'porto-atracar',
  'vila-sino', 'vila-porta',
  // Camada 6: corpo (comer, barriga, fraqueza) e fonte de água
  'comer', 'barriga-ronco', 'fraqueza', 'desmaio', 'mal-estar',
  'fonte-beber', 'fonte-encher',
  // Camada 6: aparato evolutivo e experimento físico
  'aparato-melhorar', 'aparato-roldana', 'aparato-cobertura',
  'experimento-encaixar', 'experimento-testar', 'experimento-firme',
  'experimento-ceder', 'experimento-entortar', 'experimento-desabar',
  // Camada 6 · v3: modo criativo (voo de teste)
  'criativo-voo-ligar', 'criativo-voo-desligar', 'criativo-pouso',
  // Camada 6 · v8: cascos sólidos, controles do motor e painel criativo
  'barco-colisao', 'motor-alavanca', 'motor-freio', 'motor-timao',
  'criativo-clima',
  // Camada 6 · v12: embarcação queimando afunda — rombo, água
  // entrando, casco rangendo com o peso, afundar e pousar no fundo
  'barco-vazamento', 'barco-agua-entrando', 'barco-casco-rangendo',
  'barco-afundando', 'barco-naufragou',
  // Camada 6 · v13: casco acompanhando a onda e construção
  // queimando desmoronando com madeiras despencando
  'barco-onda', 'construcao-desmoronando', 'madeira-despencando',
  // Camada 7 · v1: resina, destilador, tanque e roubo no porto
  'coleta-resina', 'destilador-borbulhando', 'destilador-pronto',
  'tanque-abastecer', 'navio-roubar', 'porto-alarme',
  // Camada 7 · v3: subir/pilotar o navio da vila
  'navio-leme', 'navio-motor',
  // Camada 7 · v6: vida marinha — fundo submerso, cardume
  // passando, tubarão próximo, predação e fuga do cardume
  'ambiente-submerso', 'marinho-cardume', 'marinho-tubarao',
  'marinho-predacao', 'marinho-fuga',
  // Camada 7 · v7: âncora — lançar, corrente e recolher
  'barco-ancora-lancar', 'barco-ancora-corrente',
  'barco-ancora-recolher',
  // Camada 7 · v8: vela do navio — desenrolar/enrolar, pano
  // batendo murcho e vento no pano cheio
  'navio-vela-desenrolar', 'navio-vela-enrolar',
  'navio-vela-pano-batendo', 'navio-vela-vento',
  // Camada 7 · v9: salvamento imediato pelo menu
  'salvar-agora',
  // Camada 7 · v10: moradores da vila — passo no ciclo de andar
  // e presença ao perceber o jogador (aceno/olhar)
  'npc-passo', 'npc-presenca',
  // Camada 7 · v12: morador respondendo o nome ao ser perguntado
  'npc-nome',
  // Camada 7 · v24: interação calma com pet/gado/selvagem —
  // carinho, ronrono, resposta, cheirada, recuo e plaquinha
  'bicho-carinho', 'bicho-ronrono', 'bicho-resposta',
  'bicho-cheirando', 'bicho-recuo', 'coleira-plaquinha',
  // Camada 7 · v32: base viva dos moradores — alerta ao
  // perceber ameaça, porta cruzada na rota espacial, beber,
  // comer e descansar nas ações das necessidades
  'npc-alerta', 'npc-porta', 'npc-beber', 'npc-comer',
  'npc-descansar',
  // Camada 7 · v26: cana de leme do barco a remo/jangada
  // rangendo no movimento real da direção
  'barco-cana-leme',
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

/**
 * Passo sincronizado à velocidade (v25): a passada em metros é a
 * mesma andando ou correndo, então a cadência (passos/s =
 * velocidade ÷ passada) acompanha o deslocamento real — correr
 * a 8 m/s soa ~1,74× mais rápido que andar a 4,6 m/s, sem o
 * passo "esticar" e atrasar. Vadear/nadar tem passada própria.
 */
export function footstepStride(inWater = false): number {
  return inWater ? 2.35 : 2.05;
}

export function footstepCadence(speed: number, inWater = false): number {
  return Math.max(0, speed) / footstepStride(inWater);
}

/** Intensidade do passo pelo ritmo real: 0 parado, 1 correndo. */
export function footstepIntensity(speed: number): number {
  return Math.min(1, Math.max(0, (speed - 0.4) / 7.6));
}

/**
 * Intensidade da aterrissagem: altura da queda manda, velocidade
 * horizontal soma um pouco. Pulo comum (~1,1 m) fica no meio;
 * cair de pedra alta pesa; descer degrau quase não soa.
 */
export function landingIntensity(fallHeight: number, speed: number): number {
  return Math.min(1, Math.max(0,
    0.16 + Math.max(0, fallHeight) / 3.1 + Math.max(0, speed) / 30));
}

export type AmbientKind = 'onda' | 'folhas' | 'rajada' | 'bicho';

/**
 * Intervalo irregular entre acontecimentos do fundo: às vezes
 * dois perto, às vezes um silêncio longo — nunca metrônomo.
 * `roll` 0–1 decide o regime; `roll2` sorteia dentro dele.
 */
export function ambientInterval(roll: number, roll2: number, intensity: number): number {
  const lively = Math.min(1, Math.max(0, intensity));
  if (roll < 0.18) return 0.8 + roll2 * 1.7; // agrupamento natural
  if (roll > 0.86) return 10 + roll2 * 9; // respiro longo
  return (3.2 + roll2 * 6.5) * (1.15 - lively * 0.45);
}

/**
 * Escolhe o acontecimento pelos pesos do lugar (mar/mata/vento),
 * evitando repetir o anterior quando há alternativa com peso.
 */
export function chooseAmbientKind(
  weights: Record<AmbientKind, number>, roll: number,
  last: AmbientKind | '',
): AmbientKind {
  const kinds: AmbientKind[] = ['onda', 'folhas', 'rajada', 'bicho'];
  const usable = kinds.filter((k) => weights[k] > 0.02 && k !== last);
  const pool = usable.length ? usable
    : kinds.filter((k) => weights[k] > 0.02);
  if (!pool.length) return 'rajada';
  const total = pool.reduce((sum, k) => sum + weights[k], 0);
  let pick = Math.min(0.999999, Math.max(0, roll)) * total;
  for (const kind of pool) {
    pick -= weights[kind];
    if (pick <= 0) return kind;
  }
  return pool[pool.length - 1];
}
