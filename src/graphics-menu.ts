import {
  SHADOW_MAP_SIZES, defaultGraphicsSettings, graphicsPreset,
  normalizeGraphicsSettings,
  type GraphicsPreset, type GraphicsSettings,
} from './graphics';

/**
 * Menu de opções gráficas (v19): controle fino próprio para cada
 * opção perceptível. Predefinição só preenche os controles; a
 * chave do ajuste dinâmico fica separada e explícita.
 *
 * Regra do Thiago (v7): adaptação dinâmica ligada desabilita os
 * ajustes manuais de desempenho — visíveis mas travados, quem
 * manda é o dinâmico. Desligou, os manuais voltam a valer
 * exatamente como configurados. Som, campo de visão e brilho
 * são gosto do jogador e continuam editáveis.
 */
interface ControlDef {
  key: keyof GraphicsSettings;
  group: string;
  label: string;
  note: string;
  /**
   * Pontas do controle (pedido do Thiago): qual lado é
   * desempenho e qual é qualidade, quando aplicável — nos de
   * gosto, o que cada ponta faz. Renderizadas sob o slider.
   */
  ends: [string, string];
  /**
   * Potencial de impacto computacional do ajuste (pedido do
   * Thiago): quanto ele pesa no quadro quando sobe.
   */
  impact: 'baixo' | 'médio' | 'alto';
  min: number;
  max: number;
  step: number;
  toSlider: (settings: GraphicsSettings) => number;
  fromSlider: (settings: GraphicsSettings, value: number) => void;
  format: (settings: GraphicsSettings) => string;
}

const percent = (value: number): string => `${Math.round(value * 100)}%`;
const meters = (value: number): string => `${Math.round(value)} m`;

const CONTROLS: ControlDef[] = [
  {
    key: 'resolutionScale', group: 'Qualidade da imagem',
    label: 'Resolução interna',
    note: 'Nitidez do mundo 3D. Com o dinâmico ligado fica travado e quem manda é a adaptação; desligado, é exato.',
    ends: ['◀ Desempenho', 'Qualidade ▶'], impact: 'alto',
    min: 50, max: 100, step: 1,
    toSlider: (s) => s.resolutionScale * 100,
    fromSlider: (s, v) => { s.resolutionScale = v / 100; },
    format: (s) => percent(s.resolutionScale),
  },
  {
    key: 'pixelDensityCap', group: 'Qualidade da imagem',
    label: 'Densidade de pixels',
    note: 'Quantos pixels reais a tela usa. Maior é mais nítido e mais pesado.',
    ends: ['◀ Desempenho', 'Qualidade ▶'], impact: 'alto',
    min: 0.75, max: 3, step: 0.05,
    toSlider: (s) => s.pixelDensityCap,
    fromSlider: (s, v) => { s.pixelDensityCap = v; },
    format: (s) => `${s.pixelDensityCap.toFixed(2).replace('.', ',')}×`,
  },
  {
    key: 'sharpnessIntensity', group: 'Qualidade da imagem',
    label: 'Intensidade da nitidez',
    note: 'Realce de borda na ampliação. Com o dinâmico ligado fica travado e acompanha o degrau sozinho; desligado, vale exatamente este valor.',
    ends: ['◀ Sem realce', 'Realce forte ▶'], impact: 'baixo',
    min: 0, max: 100, step: 1,
    toSlider: (s) => s.sharpnessIntensity * 100,
    fromSlider: (s, v) => { s.sharpnessIntensity = v / 100; },
    format: (s) => s.sharpnessIntensity === 0
      ? 'Sem realce'
      : percent(s.sharpnessIntensity),
  },
  {
    key: 'soundVolume', group: 'Som',
    label: 'Volume dos efeitos',
    note: 'Mar, mata, fogo, bichos, impactos e interface. O som só começa depois do primeiro toque ou tecla.',
    ends: ['◀ Mudo', 'Alto ▶'], impact: 'baixo',
    min: 0, max: 100, step: 1,
    toSlider: (s) => s.soundVolume * 100,
    fromSlider: (s, v) => { s.soundVolume = v / 100; },
    format: (s) => s.soundVolume === 0 ? 'Mudo' : percent(s.soundVolume),
  },
  {
    key: 'brightness', group: 'Qualidade da imagem',
    label: 'Brilho',
    note: 'Exposição geral da cena, de dia e de noite.',
    ends: ['◀ Escuro', 'Claro ▶'], impact: 'baixo',
    min: 65, max: 145, step: 1,
    toSlider: (s) => s.brightness * 100,
    fromSlider: (s, v) => { s.brightness = v / 100; },
    format: (s) => percent(s.brightness),
  },
  {
    key: 'fieldOfView', group: 'Qualidade da imagem',
    label: 'Campo de visão',
    note: 'Quanto da ilha cabe na tela. Maior enxerga mais para os lados.',
    ends: ['◀ Estreito', 'Amplo ▶'], impact: 'médio',
    min: 52, max: 102, step: 1,
    toSlider: (s) => s.fieldOfView,
    fromSlider: (s, v) => { s.fieldOfView = v; },
    format: (s) => `${Math.round(s.fieldOfView)}°`,
  },
  {
    key: 'shadowMapSize', group: 'Sombra',
    label: 'Qualidade da sombra',
    note: 'Tamanho do mapa de sombra. Desligada some com a sombra do sol.',
    ends: ['◀ Desempenho', 'Qualidade ▶'], impact: 'alto',
    min: 0, max: SHADOW_MAP_SIZES.length - 1, step: 1,
    toSlider: (s) => Math.max(0, SHADOW_MAP_SIZES.indexOf(
      s.shadowMapSize as typeof SHADOW_MAP_SIZES[number],
    )),
    fromSlider: (s, v) => { s.shadowMapSize = SHADOW_MAP_SIZES[Math.round(v)]; },
    format: (s) => s.shadowMapSize === 0 ? 'Desligada' : `${s.shadowMapSize} px`,
  },
  {
    key: 'shadowBlur', group: 'Sombra',
    label: 'Borda da sombra',
    note: '0 é nítida, 1 é a suave atual; acima disso borra mais.',
    ends: ['◀ Nítida', 'Suave ▶'], impact: 'baixo',
    min: 0, max: 10, step: 0.25,
    toSlider: (s) => s.shadowBlur,
    fromSlider: (s, v) => { s.shadowBlur = v; },
    format: (s) => s.shadowBlur === 0
      ? 'Nítida'
      : s.shadowBlur === 1
        ? 'Suave'
        : s.shadowBlur.toFixed(2).replace(/0$/, '').replace('.', ','),
  },
  {
    key: 'shadowDistance', group: 'Sombra',
    label: 'Alcance da sombra',
    note: 'Até onde a sombra acompanha você. Alcance menor concentra a qualidade perto.',
    ends: ['◀ Desempenho', 'Alcance ▶'], impact: 'alto',
    min: 30, max: 140, step: 2,
    toSlider: (s) => s.shadowDistance,
    fromSlider: (s, v) => { s.shadowDistance = v; },
    format: (s) => meters(s.shadowDistance),
  },
  {
    key: 'vegetationDistance', group: 'Distâncias de desenho',
    label: 'Vegetação e fontes',
    note: 'Gramas, mato, flores, raízes e recursos coletáveis longe.',
    ends: ['◀ Desempenho', 'Qualidade ▶'], impact: 'alto',
    min: 30, max: 200, step: 5,
    toSlider: (s) => s.vegetationDistance * 100,
    fromSlider: (s, v) => { s.vegetationDistance = v / 100; },
    format: (s) => percent(s.vegetationDistance),
  },
  {
    key: 'animalDetailDistance', group: 'Distâncias de desenho',
    label: 'Detalhe dos bichos',
    note: 'Pernas, pinças, olhos, orelhas e cauda aparecem até aqui.',
    ends: ['◀ Desempenho', 'Qualidade ▶'], impact: 'médio',
    min: 10, max: 180, step: 5,
    toSlider: (s) => s.animalDetailDistance,
    fromSlider: (s, v) => { s.animalDetailDistance = v; },
    format: (s) => meters(s.animalDetailDistance),
  },
  {
    key: 'animalDrawDistance', group: 'Distâncias de desenho',
    label: 'Bichos terrestres longe',
    note: 'Além daqui o bicho terrestre sai do desenho; a simulação continua.',
    ends: ['◀ Desempenho', 'Qualidade ▶'], impact: 'médio',
    min: 35, max: 420, step: 5,
    toSlider: (s) => s.animalDrawDistance,
    fromSlider: (s, v) => { s.animalDrawDistance = v; },
    format: (s) => meters(s.animalDrawDistance),
  },
  {
    key: 'billboardDistance', group: 'Distâncias de desenho',
    label: 'Billboard distante',
    note: 'A partir daqui árvore, pedra grande e estrutura viram a imagem deles mesmos; perto, modelo de verdade. Menor troca mais cedo e alivia.',
    ends: ['◀ Desempenho', 'Qualidade ▶'], impact: 'alto',
    min: 30, max: 160, step: 2,
    toSlider: (s) => s.billboardDistance,
    fromSlider: (s, v) => { s.billboardDistance = v; },
    format: (s) => meters(s.billboardDistance),
  },
  {
    key: 'billboardQuality', group: 'Distâncias de desenho',
    label: 'Qualidade do billboard',
    note: 'Densidade do vapor das nuvens e firmeza da silhueta distante. Maior é mais bonito e um pouco mais pesado.',
    ends: ['◀ Desempenho', 'Qualidade ▶'], impact: 'médio',
    min: 50, max: 150, step: 5,
    toSlider: (s) => s.billboardQuality * 100,
    fromSlider: (s, v) => { s.billboardQuality = v / 100; },
    format: (s) => percent(s.billboardQuality),
  },
  {
    key: 'fogNear', group: 'Névoa e vista',
    label: 'Névoa começa',
    note: 'Distância em que a névoa começa a lavar a paisagem.',
    ends: ['◀ Desempenho', 'Vista aberta ▶'], impact: 'médio',
    min: 15, max: 300, step: 5,
    toSlider: (s) => s.fogNear,
    fromSlider: (s, v) => {
      s.fogNear = v;
      if (s.fogFar < v + 40) s.fogFar = v + 40;
    },
    format: (s) => meters(s.fogNear),
  },
  {
    key: 'fogFar', group: 'Névoa e vista',
    label: 'Vista fecha na névoa',
    note: 'Distância em que a névoa fecha a vista por completo. A cor dela toma gradualmente a cor original do corpo que ela ofusca — mar, mata ou areia, sem o céu claro esbranquiçar.',
    ends: ['◀ Desempenho', 'Vista aberta ▶'], impact: 'médio',
    min: 80, max: 1000, step: 10,
    toSlider: (s) => s.fogFar,
    fromSlider: (s, v) => {
      s.fogFar = v;
      if (s.fogNear > v - 40) s.fogNear = Math.max(15, v - 40);
    },
    format: (s) => meters(s.fogFar),
  },
  {
    key: 'cloudAmount', group: 'Ambiente',
    label: 'Nuvens',
    note: 'Presença das nuvens no céu. Em 0%, o céu fica limpo.',
    ends: ['◀ Céu limpo', 'Muitas nuvens ▶'], impact: 'médio',
    min: 0, max: 100, step: 5,
    toSlider: (s) => s.cloudAmount * 100,
    fromSlider: (s, v) => { s.cloudAmount = v / 100; },
    format: (s) => percent(s.cloudAmount),
  },
  {
    key: 'oceanShine', group: 'Ambiente',
    label: 'Brilho do oceano',
    note: 'Reflexo das ondas e espuma na superfície.',
    ends: ['◀ Desempenho', 'Qualidade ▶'], impact: 'médio',
    min: 0, max: 200, step: 5,
    toSlider: (s) => s.oceanShine * 100,
    fromSlider: (s, v) => { s.oceanShine = v / 100; },
    format: (s) => percent(s.oceanShine),
  },
  {
    key: 'starBrightness', group: 'Ambiente',
    label: 'Estrelas à noite',
    note: 'Brilho das estrelas quando escurece.',
    ends: ['◀ Apagadas', 'Brilhantes ▶'], impact: 'baixo',
    min: 0, max: 200, step: 5,
    toSlider: (s) => s.starBrightness * 100,
    fromSlider: (s, v) => { s.starBrightness = v / 100; },
    format: (s) => percent(s.starBrightness),
  },
  {
    key: 'npcPopulation', group: 'Moradores da vila',
    label: 'População de moradores',
    note: 'Quantos moradores vivem na vila. Reduzir é o alívio mais direto: menos animação, desenho, sombra e percepção.',
    ends: ['◀ Desempenho', 'Qualidade ▶'], impact: 'alto',
    min: 0, max: 8, step: 1,
    toSlider: (s) => s.npcPopulation,
    fromSlider: (s, v) => { s.npcPopulation = Math.round(v); },
    format: (s) => s.npcPopulation === 0 ? 'Nenhum' : `${s.npcPopulation} moradores`,
  },
  {
    key: 'npcDrawDistance', group: 'Moradores da vila',
    label: 'Moradores desenhados até',
    note: 'Além daqui o corpo sai do desenho e da animação; a rotina continua espaçada e ele volta ao aproximar.',
    ends: ['◀ Desempenho', 'Qualidade ▶'], impact: 'médio',
    min: 25, max: 200, step: 5,
    toSlider: (s) => s.npcDrawDistance,
    fromSlider: (s, v) => { s.npcDrawDistance = v; },
    format: (s) => meters(s.npcDrawDistance),
  },
  {
    key: 'npcAnimationDistance', group: 'Moradores da vila',
    label: 'Animação cheia até',
    note: 'Perto disso o gesto anima a cada quadro; mais longe a taxa cai em faixas com o tempo acumulado, sem mudar a velocidade.',
    ends: ['◀ Desempenho', 'Qualidade ▶'], impact: 'médio',
    min: 8, max: 90, step: 2,
    toSlider: (s) => s.npcAnimationDistance,
    fromSlider: (s, v) => { s.npcAnimationDistance = v; },
    format: (s) => meters(s.npcAnimationDistance),
  },
  {
    key: 'npcShadowDistance', group: 'Moradores da vila',
    label: 'Sombra dos moradores até',
    note: 'Morador longe não entra no mapa de sombra. Em 0 m, nenhum morador projeta sombra.',
    ends: ['◀ Desempenho', 'Qualidade ▶'], impact: 'médio',
    min: 0, max: 90, step: 2,
    toSlider: (s) => s.npcShadowDistance,
    fromSlider: (s, v) => { s.npcShadowDistance = v; },
    format: (s) => s.npcShadowDistance === 0 ? 'Sem sombra' : meters(s.npcShadowDistance),
  },
  {
    key: 'npcLogicDistance', group: 'Moradores da vila',
    label: 'Pensamento em tempo real até',
    note: 'Percepção e rotina a cada quadro até aqui; além, o pensamento espaça em faixas desencontradas entre moradores.',
    ends: ['◀ Desempenho', 'Qualidade ▶'], impact: 'médio',
    min: 12, max: 120, step: 3,
    toSlider: (s) => s.npcLogicDistance,
    fromSlider: (s, v) => { s.npcLogicDistance = v; },
    format: (s) => meters(s.npcLogicDistance),
  },
  {
    key: 'npcLabelDistance', group: 'Moradores da vila',
    label: 'Nome conhecido até',
    note: 'O nome de quem você já conhece só aparece mirando nele e dentro desta distância. Em 0 m, o nome não aparece.',
    ends: ['◀ Escondido', 'De longe ▶'], impact: 'baixo',
    min: 0, max: 45, step: 1,
    toSlider: (s) => s.npcLabelDistance,
    fromSlider: (s, v) => { s.npcLabelDistance = v; },
    format: (s) => s.npcLabelDistance === 0 ? 'Escondido' : meters(s.npcLabelDistance),
  },
];

export class GraphicsMenu {
  private settings: GraphicsSettings;
  private readonly root: HTMLElement | null;
  private readonly dynamicInput: HTMLInputElement | null;
  private readonly dynamicNote: HTMLElement | null;
  private readonly sharpnessInput: HTMLInputElement | null;
  private readonly sharpnessNote: HTMLElement | null;
  private readonly soundInput: HTMLInputElement | null;
  private readonly soundNote: HTMLElement | null;
  private readonly rows = new Map<keyof GraphicsSettings, {
    def: ControlDef;
    input: HTMLInputElement;
    value: HTMLElement;
    row: HTMLElement;
  }>();
  private returnFocus: HTMLElement | null = null;

  constructor(
    initial: GraphicsSettings,
    private readonly smallScreen: () => boolean,
    private readonly onChange: (settings: GraphicsSettings, final: boolean) => void,
    private readonly onOpenChange: (open: boolean) => void,
  ) {
    this.settings = normalizeGraphicsSettings(initial, smallScreen());
    this.root = document.getElementById('graphics-menu');
    this.dynamicInput = document.getElementById('graphics-dynamic') as HTMLInputElement | null;
    this.dynamicNote = document.getElementById('graphics-dynamic-note');
    this.sharpnessInput = document.getElementById('graphics-sharpness') as HTMLInputElement | null;
    this.sharpnessNote = document.getElementById('graphics-sharpness-note');
    this.soundInput = document.getElementById('graphics-sound') as HTMLInputElement | null;
    this.soundNote = document.getElementById('graphics-sound-note');
    this.buildControls();
    this.wire();
    this.refresh();
  }

  get isOpen(): boolean {
    return !!this.root && !this.root.classList.contains('hidden');
  }

  open(): void {
    if (!this.root || this.isOpen) return;
    this.returnFocus = document.activeElement instanceof HTMLElement
      ? document.activeElement
      : null;
    this.root.classList.remove('hidden');
    this.onOpenChange(true);
    document.getElementById('btn-close-graphics')?.focus();
  }

  close(): void {
    if (!this.root || !this.isOpen) return;
    this.root.classList.add('hidden');
    this.onChange({ ...this.settings }, true);
    this.onOpenChange(false);
    this.returnFocus?.focus();
  }

  toggle(): void {
    if (this.isOpen) this.close();
    else this.open();
  }

  setSettings(settings: GraphicsSettings): void {
    this.settings = normalizeGraphicsSettings(settings, this.smallScreen());
    this.refresh();
  }

  private buildControls(): void {
    const host = document.getElementById('graphics-controls');
    if (!host) return;
    let lastGroup = '';
    for (const def of CONTROLS) {
      if (def.group !== lastGroup) {
        lastGroup = def.group;
        const title = document.createElement('h3');
        title.className = 'graphics-group-title';
        title.textContent = def.group;
        host.appendChild(title);
      }
      const row = document.createElement('div');
      row.className = 'graphics-row';
      const head = document.createElement('div');
      head.className = 'graphics-row-head';
      const label = document.createElement('label');
      label.htmlFor = `graphics-${def.key}`;
      label.textContent = def.label;
      const value = document.createElement('span');
      value.className = 'graphics-value';
      const impact = document.createElement('span');
      impact.className = `graphics-impact impact-${def.impact}`;
      const dots = def.impact === 'alto' ? '●●●'
        : def.impact === 'médio' ? '●●○' : '●○○';
      impact.textContent = `${dots} impacto ${def.impact}`;
      impact.title = 'Potencial de impacto computacional deste ajuste';
      head.append(label, impact, value);
      const note = document.createElement('p');
      note.textContent = def.note;
      const input = document.createElement('input');
      input.id = `graphics-${def.key}`;
      input.type = 'range';
      input.min = String(def.min);
      input.max = String(def.max);
      input.step = String(def.step);
      input.setAttribute('aria-label', def.label);
      input.addEventListener('input', () => {
        if (input.disabled) return;
        def.fromSlider(this.settings, Number(input.value));
        this.settings = normalizeGraphicsSettings(this.settings, this.smallScreen());
        this.refresh();
        this.onChange({ ...this.settings }, false);
      });
      input.addEventListener('change', () => {
        this.onChange({ ...this.settings }, true);
      });
      const ends = document.createElement('div');
      ends.className = 'graphics-ends';
      const left = document.createElement('span');
      left.textContent = def.ends[0];
      const right = document.createElement('span');
      right.textContent = def.ends[1];
      ends.append(left, right);
      input.setAttribute(
        'aria-label',
        `${def.label} — esquerda: ${def.ends[0]}, `
        + `direita: ${def.ends[1]}; impacto ${def.impact}`,
      );
      row.append(head, note, input, ends);
      host.appendChild(row);
      this.rows.set(def.key, { def, input, value, row });
    }
  }

  private wire(): void {
    document.getElementById('btn-options')?.addEventListener('click', () => this.open());
    document.getElementById('btn-graphics-backpack')?.addEventListener('click', () => {
      document.getElementById('backpack')?.classList.add('hidden');
      this.open();
    });
    document.getElementById('btn-close-graphics')
      ?.addEventListener('click', () => this.close());
    document.getElementById('btn-graphics-done')
      ?.addEventListener('click', () => this.close());
    document.getElementById('btn-graphics-reset')?.addEventListener('click', () => {
      if (this.settings.dynamicResolution) return;
      this.settings = defaultGraphicsSettings(this.smallScreen());
      this.refresh();
      this.onChange({ ...this.settings }, true);
    });
    document.querySelectorAll<HTMLButtonElement>('[data-graphics-preset]')
      .forEach((button) => {
        button.addEventListener('click', () => {
          if (this.settings.dynamicResolution) return;
          const preset = button.dataset.graphicsPreset as GraphicsPreset;
          this.settings = graphicsPreset(preset, this.smallScreen(), this.settings);
          this.refresh();
          this.onChange({ ...this.settings }, true);
        });
      });
    this.dynamicInput?.addEventListener('change', () => {
      this.settings.dynamicResolution = this.dynamicInput!.checked;
      this.refresh();
      this.onChange({ ...this.settings }, true);
    });
    this.soundInput?.addEventListener('change', () => {
      this.settings.soundEnabled = this.soundInput!.checked;
      this.refresh();
      this.onChange({ ...this.settings }, true);
    });
    this.sharpnessInput?.addEventListener('change', () => {
      if (this.settings.dynamicResolution) { this.refresh(); return; }
      this.settings.sharpnessEnabled = this.sharpnessInput!.checked;
      this.refresh();
      this.onChange({ ...this.settings }, true);
    });
    this.root?.addEventListener('pointerdown', (event) => {
      if (event.target === this.root) this.close();
    });
  }

  private refresh(): void {
    if (this.dynamicInput) {
      this.dynamicInput.checked = this.settings.dynamicResolution;
    }
    const dynamic = this.settings.dynamicResolution;
    if (this.dynamicNote) {
      this.dynamicNote.textContent = dynamic
        ? 'Ligado: quem manda é o dinâmico. Resolução, nitidez, sombra, distâncias, névoa, ambiente e billboarding apertam e afrouxam pelo desempenho — os ajustes manuais abaixo ficam travados. Desligue para mandar você.'
        : 'Desligado: vale exatamente o que você configurou abaixo, sem o jogo mexer sozinho. Para travar nítido, deixe a resolução interna em 100%.';
    }
    // Travados com o dinâmico ligado: predefinições, padrão e a
    // chave da nitidez (o dinâmico decide a passada). Som continua.
    document.querySelectorAll<HTMLButtonElement>('[data-graphics-preset]')
      .forEach((button) => { button.disabled = dynamic; });
    const reset = document.getElementById('btn-graphics-reset') as HTMLButtonElement | null;
    if (reset) reset.disabled = dynamic;
    if (this.sharpnessInput) this.sharpnessInput.disabled = dynamic;
    if (this.soundInput) {
      this.soundInput.checked = this.settings.soundEnabled;
    }
    if (this.soundNote) {
      this.soundNote.textContent = this.settings.soundEnabled
        ? 'Ligado: ambiente e bichos reais, impactos e passos gerados ao gesto. Volume no controle abaixo.'
        : 'Desligado: nenhum efeito sonoro toca.';
    }
    if (this.sharpnessInput) {
      this.sharpnessInput.checked = this.settings.sharpnessEnabled;
    }
    if (this.sharpnessNote) {
      this.sharpnessNote.textContent = dynamic
        ? 'Com o dinâmico ligado, o filtro acompanha o degrau de resolução sozinho.'
        : this.settings.sharpnessEnabled
          ? 'Ligado: realça a borda na ampliação e ameniza o embaçado, só no mundo 3D. A intensidade fica no controle abaixo.'
          : 'Desligado: nenhuma passada de nitidez; a ampliação fica suave como antes.';
    }
    // Gosto do jogador atravessa o dinâmico; desempenho trava.
    const taste = new Set<keyof GraphicsSettings>([
      'soundVolume', 'fieldOfView', 'brightness',
    ]);
    for (const { def, input, value, row } of this.rows.values()) {
      const locked = dynamic && !taste.has(def.key);
      input.disabled = locked
        || (def.key === 'sharpnessIntensity'
          && !this.settings.sharpnessEnabled)
        || (def.key === 'soundVolume' && !this.settings.soundEnabled);
      row.classList.toggle('locked', locked);
      input.setAttribute('aria-disabled', String(input.disabled));
      input.title = locked
        ? 'Travado: quem manda é o ajuste dinâmico. Desligue-o para ajustar.'
        : '';
      input.value = String(def.toSlider(this.settings));
      value.textContent = def.format(this.settings);
      input.setAttribute('aria-valuetext', def.format(this.settings));
    }
  }
}
