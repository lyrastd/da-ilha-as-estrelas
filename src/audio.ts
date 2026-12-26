import {
  distanceGain, panFor, type SoundEvent,
} from './sound-events';
import marUrl from './assets/sons/mar.ogg?url';
import mataUrl from './assets/sons/mata.ogg?url';
import fogoUrl from './assets/sons/fogo.ogg?url';
import gaivotaUrl from './assets/sons/gaivota.ogg?url';
import garcaUrl from './assets/sons/garca.ogg?url';
import porco1Url from './assets/sons/porco1.ogg?url';
import porco2Url from './assets/sons/porco2.ogg?url';
import cabra1Url from './assets/sons/cabra1.ogg?url';
import cabra2Url from './assets/sons/cabra2.ogg?url';

/**
 * Motor de áudio (Camada 4 · v24) — mistura escolhida pelo Thiago:
 * ambiente e bichos são gravações reais CC0 (mar, mata brasileira,
 * fogo, gaivota, garça, porco, cabra — créditos no README);
 * impactos, passos, escavação e interface são gerados por código
 * (ruído filtrado + tom), sincronizados ao gesto e variando a cada
 * vez para não repetir idêntico.
 *
 * Som só nasce de evento real chamado pelo jogo; ambiente e fogo
 * são camadas contínuas com volume pelo lugar/distância. Áudio só
 * depois do primeiro gesto do jogador; se o navegador recusar ou
 * uma amostra falhar, o jogo segue sem som e sem travar. Volume e
 * ligar/desligar vivem no menu de Opções e persistem no save.
 */

export interface SoundPos { x: number; y?: number; z: number }

const SAMPLE_URLS: Record<string, string> = {
  mar: marUrl, mata: mataUrl, fogo: fogoUrl,
  gaivota: gaivotaUrl, garca: garcaUrl,
  porco1: porco1Url, porco2: porco2Url,
  cabra1: cabra1Url, cabra2: cabra2Url,
};

/** Peso das gravações reais embutidas (bytes dos .ogg). */
export const SAMPLE_BYTES = 530_014;

interface LoopLayer {
  source: AudioBufferSourceNode | null;
  gain: GainNode;
  pan: StereoPannerNode | null;
  target: number;
}

class SoundEngine {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private samples = new Map<string, AudioBuffer>();
  private layers = new Map<string, LoopLayer>();
  private enabled = true;
  private volume = 0.8;
  private listener = { x: 0, y: 0, z: 0, fx: 0, fz: -1 };
  private voices = 0;
  private lastVariant = new Map<string, number>();
  /** Registro de disparos para a bancada conferir evento × órfão. */
  readonly log: Array<{ event: SoundEvent; at: number }> = [];

  constructor() {
    if (typeof window === 'undefined') return;
    const unlock = () => { void this.unlock(); };
    window.addEventListener('pointerdown', unlock, { passive: true });
    window.addEventListener('keydown', unlock);
    window.addEventListener('touchstart', unlock, { passive: true });
    // Bancada: registro legível sem expor o motor inteiro.
    (window as unknown as { __ilhaSons?: unknown }).__ilhaSons = {
      log: this.log,
      state: () => ({
        unlocked: !!this.ctx,
        contextState: this.ctx?.state ?? 'sem-contexto',
        samples: [...this.samples.keys()],
        layers: [...this.layers.entries()].map(([name, layer]) => ({
          name, target: layer.target,
        })),
      }),
    };
  }

  setSettings(enabled: boolean, volume: number): void {
    this.enabled = enabled;
    this.volume = Math.min(1, Math.max(0, volume));
    if (this.master && this.ctx) {
      this.master.gain.setTargetAtTime(
        this.enabled ? this.volume : 0, this.ctx.currentTime, 0.05,
      );
    }
  }

  setListener(x: number, y: number, z: number, fx: number, fz: number): void {
    this.listener = { x, y, z, fx, fz };
  }

  private async unlock(): Promise<void> {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') {
        try { await this.ctx.resume(); } catch { /* sem som, jogo segue */ }
      }
      return;
    }
    try {
      const Ctor = window.AudioContext
        ?? (window as unknown as { webkitAudioContext?: typeof AudioContext })
          .webkitAudioContext;
      if (!Ctor) return;
      this.ctx = new Ctor();
      this.master = this.ctx.createGain();
      this.master.gain.value = this.enabled ? this.volume : 0;
      // Limitador simples: pico de impacto+bicho não estoura.
      const comp = this.ctx.createDynamicsCompressor();
      comp.threshold.value = -18;
      comp.ratio.value = 6;
      this.master.connect(comp).connect(this.ctx.destination);
      const len = this.ctx.sampleRate * 2;
      this.noiseBuffer = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
      const data = this.noiseBuffer.getChannelData(0);
      let seed = 22222;
      for (let i = 0; i < len; i++) {
        seed = (seed * 1103515245 + 12345) & 0x7fffffff;
        data[i] = seed / 0x40000000 - 1;
      }
      await this.ctx.resume();
      void this.loadSamples();
    } catch {
      this.ctx = null;
      this.master = null;
    }
  }

  private async loadSamples(): Promise<void> {
    if (!this.ctx) return;
    await Promise.all(Object.entries(SAMPLE_URLS).map(async ([name, url]) => {
      try {
        const response = await fetch(url);
        const bytes = await response.arrayBuffer();
        const buffer = await this.ctx!.decodeAudioData(bytes);
        this.samples.set(name, buffer);
        this.startLayerIfWanted(name);
      } catch { /* amostra que falha vira silêncio, nunca erro no jogo */ }
    }));
  }

  private ready(): boolean {
    return !!this.ctx && !!this.master && this.enabled && this.volume > 0;
  }

  private record(event: SoundEvent): void {
    this.log.push({ event, at: performance.now() });
    if (this.log.length > 400) this.log.splice(0, this.log.length - 400);
  }

  /** Variação sem repetir a anterior (passo/impacto/coleta). */
  private variant(key: string, count: number): number {
    let next = Math.floor(Math.random() * count);
    if (count > 1 && next === this.lastVariant.get(key)) {
      next = (next + 1 + Math.floor(Math.random() * (count - 1))) % count;
    }
    this.lastVariant.set(key, next);
    return next;
  }

  private spatial(pos?: SoundPos, range = 45): { gain: number; pan: number } {
    if (!pos) return { gain: 1, pan: 0 };
    const dist = Math.hypot(
      pos.x - this.listener.x, pos.z - this.listener.z,
    );
    return {
      gain: distanceGain(dist, range),
      pan: panFor(
        this.listener.x, this.listener.z,
        this.listener.fx, this.listener.fz, pos.x, pos.z,
      ) * 0.8,
    };
  }

  private out(gainValue: number, pan: number): GainNode | null {
    if (!this.ctx || !this.master || gainValue <= 0.001) return null;
    if (this.voices > 24) return null;
    const gain = this.ctx.createGain();
    gain.gain.value = gainValue;
    if (pan !== 0 && this.ctx.createStereoPanner) {
      const panner = this.ctx.createStereoPanner();
      panner.pan.value = pan;
      gain.connect(panner).connect(this.master);
    } else {
      gain.connect(this.master);
    }
    return gain;
  }

  /** Ruído filtrado: a matéria-prima dos impactos gerados. */
  private noise(
    event: SoundEvent,
    opts: {
      dur: number; freq: number; q?: number; type?: BiquadFilterType;
      gain: number; sweepTo?: number; pos?: SoundPos; range?: number;
      delay?: number;
    },
  ): void {
    this.record(event);
    if (!this.ready() || !this.noiseBuffer) return;
    const sp = this.spatial(opts.pos, opts.range);
    const dest = this.out(opts.gain * sp.gain, sp.pan);
    if (!dest || !this.ctx) return;
    const t0 = this.ctx.currentTime + (opts.delay ?? 0);
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    src.playbackRate.value = 0.9 + Math.random() * 0.25;
    const filter = this.ctx.createBiquadFilter();
    filter.type = opts.type ?? 'bandpass';
    filter.frequency.setValueAtTime(opts.freq, t0);
    if (opts.sweepTo) {
      filter.frequency.exponentialRampToValueAtTime(
        Math.max(40, opts.sweepTo), t0 + opts.dur,
      );
    }
    filter.Q.value = opts.q ?? 0.9;
    const env = this.ctx.createGain();
    env.gain.setValueAtTime(0, t0);
    env.gain.linearRampToValueAtTime(1, t0 + Math.min(0.012, opts.dur * 0.25));
    env.gain.exponentialRampToValueAtTime(0.001, t0 + opts.dur);
    src.connect(filter).connect(env).connect(dest);
    this.voices++;
    src.onended = () => { this.voices--; };
    src.start(t0, Math.random() * 1.2, opts.dur + 0.05);
  }

  /** Tom curto: interface, coleta, descoberta — discreto. */
  private tone(
    event: SoundEvent,
    opts: {
      freq: number; dur: number; gain: number; type?: OscillatorType;
      slideTo?: number; pos?: SoundPos; range?: number; delay?: number;
    },
  ): void {
    this.record(event);
    if (!this.ready() || !this.ctx) return;
    const sp = this.spatial(opts.pos, opts.range);
    const dest = this.out(opts.gain * sp.gain, sp.pan);
    if (!dest) return;
    const t0 = this.ctx.currentTime + (opts.delay ?? 0);
    const osc = this.ctx.createOscillator();
    osc.type = opts.type ?? 'sine';
    osc.frequency.setValueAtTime(opts.freq, t0);
    if (opts.slideTo) {
      osc.frequency.exponentialRampToValueAtTime(opts.slideTo, t0 + opts.dur);
    }
    const env = this.ctx.createGain();
    env.gain.setValueAtTime(0, t0);
    env.gain.linearRampToValueAtTime(1, t0 + 0.01);
    env.gain.exponentialRampToValueAtTime(0.001, t0 + opts.dur);
    osc.connect(env).connect(dest);
    this.voices++;
    osc.onended = () => { this.voices--; };
    osc.start(t0);
    osc.stop(t0 + opts.dur + 0.05);
  }

  /** Gravação real (bicho): posição e distância mandam no volume. */
  private sample(
    event: SoundEvent, name: string,
    opts: { gain: number; pos?: SoundPos; range?: number; rate?: number },
  ): void {
    this.record(event);
    if (!this.ready() || !this.ctx) return;
    const buffer = this.samples.get(name);
    if (!buffer) return;
    const sp = this.spatial(opts.pos, opts.range ?? 55);
    const dest = this.out(opts.gain * sp.gain, sp.pan);
    if (!dest) return;
    const src = this.ctx.createBufferSource();
    src.buffer = buffer;
    src.playbackRate.value = (opts.rate ?? 1) * (0.94 + Math.random() * 0.12);
    src.connect(dest);
    this.voices++;
    src.onended = () => { this.voices--; };
    src.start();
  }

  // --- Camadas contínuas: ambiente e fogo -------------------------------

  private layer(name: string): LoopLayer | null {
    if (!this.ctx || !this.master) return null;
    let layer = this.layers.get(name);
    if (layer) return layer;
    const gain = this.ctx.createGain();
    gain.gain.value = 0;
    const pan = this.ctx.createStereoPanner
      ? this.ctx.createStereoPanner() : null;
    if (pan) gain.connect(pan).connect(this.master);
    else gain.connect(this.master);
    layer = { source: null, gain, pan, target: 0 };
    this.layers.set(name, layer);
    this.startLayerIfWanted(name);
    return layer;
  }

  private startLayerIfWanted(name: string): void {
    if (!this.ctx) return;
    const layer = this.layers.get(name);
    if (!layer || layer.source) return;
    const buffer = this.samples.get(name);
    if (buffer) {
      const src = this.ctx.createBufferSource();
      src.buffer = buffer;
      src.loop = true;
      src.connect(layer.gain);
      src.start();
      layer.source = src;
    } else if (name === 'vento' && this.noiseBuffer) {
      // Vento gerado: ruído grave filtrado, sobe com altura/exposição.
      const src = this.ctx.createBufferSource();
      src.buffer = this.noiseBuffer;
      src.loop = true;
      const filter = this.ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 420;
      src.connect(filter).connect(layer.gain);
      src.start();
      layer.source = src;
    } else if (name === 'chiado' && this.noiseBuffer) {
      const src = this.ctx.createBufferSource();
      src.buffer = this.noiseBuffer;
      src.loop = true;
      src.playbackRate.value = 1.7;
      const filter = this.ctx.createBiquadFilter();
      filter.type = 'highpass';
      filter.frequency.value = 3200;
      src.connect(filter).connect(layer.gain);
      src.start();
      layer.source = src;
    }
  }

  private setLayer(name: string, event: SoundEvent, level: number, pan = 0): void {
    const layer = this.layer(name);
    if (!layer || !this.ctx) return;
    const target = this.enabled ? Math.min(1, Math.max(0, level)) : 0;
    if (Math.abs(target - layer.target) > 0.02) {
      if (target > 0.01 && layer.target <= 0.01) this.record(event);
      layer.target = target;
      layer.gain.gain.setTargetAtTime(target, this.ctx.currentTime, 0.6);
    }
    if (layer.pan) {
      layer.pan.pan.setTargetAtTime(pan, this.ctx.currentTime, 0.4);
    }
  }

  /**
   * Ambiente pelo lugar: mar perto da costa, mata no interior,
   * vento na altura/exposição. Níveis 0–1 calculados pelo jogo.
   */
  ambient(sea: number, forest: number, wind: number): void {
    if (!this.ctx) return;
    this.setLayer('mar', 'ambiente-mar', sea * 0.5);
    this.setLayer('mata', 'ambiente-mata', forest * 0.42);
    this.setLayer('vento', 'ambiente-vento', wind * 0.16);
  }

  /** Fogo aceso mais próximo: crepitar real pela distância. */
  fire(pos: SoundPos | null, intensity: number): void {
    if (!this.ctx) return;
    if (!pos || intensity <= 0) {
      this.setLayer('fogo', 'fogo-crepitar', 0);
      return;
    }
    const sp = this.spatial(pos, 26);
    this.setLayer(
      'fogo', 'fogo-crepitar',
      Math.min(0.85, intensity) * sp.gain * 1.6, sp.pan,
    );
  }

  /** Chiado da carne assando, só enquanto assa de verdade. */
  sizzle(active: boolean, pos?: SoundPos): void {
    if (!this.ctx) return;
    const sp = active ? this.spatial(pos, 18) : { gain: 0, pan: 0 };
    this.setLayer('chiado', 'assar-chiado', active ? 0.05 * sp.gain * 2 : 0, sp.pan);
  }

  // --- Movimento ----------------------------------------------------------

  step(surface: 'areia' | 'grama' | 'terra' | 'pedra' | 'agua', running: boolean): void {
    const v = this.variant(`passo-${surface}`, 4);
    const base = { areia: 900, grama: 1500, terra: 700, pedra: 2400, agua: 1100 }[surface];
    this.noise(`passo-${surface}` as SoundEvent, {
      dur: surface === 'agua' ? 0.22 : 0.11,
      freq: base * (0.85 + v * 0.12),
      q: surface === 'pedra' ? 2.2 : 0.8,
      type: surface === 'terra' || surface === 'areia' ? 'lowpass' : 'bandpass',
      gain: (running ? 0.16 : 0.1),
      sweepTo: surface === 'agua' ? 500 : undefined,
    });
  }

  jump(): void {
    this.noise('pulo', { dur: 0.14, freq: 700, sweepTo: 1400, gain: 0.05 });
  }

  land(hard = false): void {
    this.noise('aterrissagem', {
      dur: hard ? 0.24 : 0.15, freq: 320, type: 'lowpass',
      gain: hard ? 0.22 : 0.12,
    });
  }

  splash(big = false): void {
    this.noise(big ? 'mergulho' : 'emersao', {
      dur: big ? 0.55 : 0.35, freq: 1600, sweepTo: 450,
      gain: big ? 0.3 : 0.18,
    });
  }

  swimStroke(): void {
    this.noise('bracada', {
      dur: 0.3, freq: 1000, sweepTo: 550, gain: 0.09,
    });
  }

  slide(): void {
    this.noise('escorregao', {
      dur: 0.35, freq: 800, sweepTo: 350, gain: 0.1,
    });
  }

  // --- Ferramenta, coleta, construção -------------------------------------

  swing(): void {
    this.noise('vento-golpe', {
      dur: 0.16, freq: 900, sweepTo: 2400, q: 1.6, gain: 0.06,
    });
  }

  impact(
    material: 'madeira' | 'pedra' | 'terra' | 'areia' | 'arbusto' | 'carne' | 'agua',
    pos?: SoundPos,
  ): void {
    const v = this.variant(`impacto-${material}`, 4);
    const spec = {
      madeira: { freq: 480, dur: 0.14, gain: 0.3, type: 'bandpass' as const },
      pedra: { freq: 2600, dur: 0.1, gain: 0.26, type: 'bandpass' as const },
      terra: { freq: 380, dur: 0.16, gain: 0.28, type: 'lowpass' as const },
      areia: { freq: 1100, dur: 0.18, gain: 0.18, type: 'bandpass' as const },
      arbusto: { freq: 1900, dur: 0.2, gain: 0.16, type: 'highpass' as const },
      carne: { freq: 300, dur: 0.15, gain: 0.3, type: 'lowpass' as const },
      agua: { freq: 1300, dur: 0.25, gain: 0.2, type: 'bandpass' as const },
    }[material];
    this.noise(`impacto-${material}` as SoundEvent, {
      ...spec, freq: spec.freq * (0.88 + v * 0.1), pos, range: 30,
    });
    if (material === 'madeira' || material === 'pedra') {
      this.tone(`impacto-${material}` as SoundEvent, {
        freq: material === 'madeira' ? 190 : 720,
        dur: 0.09, gain: 0.08, type: 'triangle', pos, range: 30,
      });
    }
  }

  treeFall(pos?: SoundPos): void {
    this.noise('arvore-caindo', {
      dur: 0.9, freq: 600, sweepTo: 120, type: 'lowpass',
      gain: 0.4, pos, range: 60,
    });
  }

  rockDepleted(pos?: SoundPos): void {
    this.noise('pedra-esgotada', {
      dur: 0.4, freq: 900, sweepTo: 300, gain: 0.22, pos, range: 30,
    });
  }

  collect(kind: 'geral' | 'concha' | 'fibra' | 'fruta' | 'carcaca', pos?: SoundPos): void {
    const event = (kind === 'geral' ? 'coleta' : `coleta-${kind}`) as SoundEvent;
    const v = this.variant(event, 4);
    if (kind === 'concha') {
      this.tone(event, {
        freq: 1900 + v * 160, dur: 0.12, gain: 0.1, type: 'sine', pos,
      });
    } else if (kind === 'carcaca') {
      this.noise(event, {
        dur: 0.28, freq: 420, sweepTo: 180, type: 'lowpass', gain: 0.22, pos,
      });
    } else {
      this.noise(event, {
        dur: 0.12, freq: (kind === 'fibra' ? 2100 : 800) * (0.9 + v * 0.08),
        gain: 0.12, pos,
      });
    }
  }

  craft(ok: boolean): void {
    if (!ok) {
      // Falha sem dica: som neutro, não entrega a solução.
      this.tone('construir-falha', {
        freq: 220, dur: 0.16, gain: 0.07, type: 'triangle', slideTo: 185,
      });
      return;
    }
    this.noise('construir', { dur: 0.18, freq: 650, gain: 0.16 });
    this.tone('construir', {
      freq: 520, dur: 0.22, gain: 0.09, type: 'triangle', delay: 0.07,
    });
    this.tone('construir', {
      freq: 780, dur: 0.26, gain: 0.07, type: 'triangle', delay: 0.15,
    });
  }

  place(pos?: SoundPos): void {
    this.noise('colocar-estrutura', {
      dur: 0.22, freq: 300, type: 'lowpass', gain: 0.26, pos,
    });
  }

  dismantle(): void {
    this.noise('desmontar', { dur: 0.25, freq: 900, sweepTo: 400, gain: 0.16 });
  }

  backpack(open: boolean): void {
    this.noise(open ? 'mochila-abrir' : 'mochila-fechar', {
      dur: 0.16, freq: open ? 1400 : 1000, sweepTo: open ? 2100 : 650,
      gain: 0.07,
    });
  }

  book(open: boolean): void {
    this.noise(open ? 'livro-abrir' : 'livro-fechar', {
      dur: 0.3, freq: 2400, type: 'highpass', gain: 0.06,
    });
  }

  page(): void {
    this.noise('pagina', {
      dur: 0.22, freq: 2800, sweepTo: 1700, type: 'highpass', gain: 0.07,
    });
  }

  equip(): void {
    this.noise('trocar-ferramenta', { dur: 0.1, freq: 1200, gain: 0.09 });
  }

  toolCritical(): void {
    this.tone('ferramenta-critica', {
      freq: 980, dur: 0.14, gain: 0.08, type: 'triangle',
    });
    this.tone('ferramenta-critica', {
      freq: 980, dur: 0.14, gain: 0.08, type: 'triangle', delay: 0.18,
    });
  }

  toolBroke(pos?: SoundPos): void {
    this.noise('ferramenta-quebrou', {
      dur: 0.35, freq: 1600, sweepTo: 300, gain: 0.3, pos,
    });
  }

  discovery(): void {
    this.tone('diario-descoberta', {
      freq: 660, dur: 0.3, gain: 0.07, type: 'sine',
    });
    this.tone('diario-descoberta', {
      freq: 990, dur: 0.4, gain: 0.06, type: 'sine', delay: 0.12,
    });
  }

  // --- Fogo e comida --------------------------------------------------------

  campfireArm(pos?: SoundPos): void {
    this.noise('fogueira-armar', {
      dur: 0.3, freq: 700, sweepTo: 350, gain: 0.2, pos,
    });
  }

  ignite(pos?: SoundPos): void {
    this.noise('fogueira-acender', {
      dur: 0.7, freq: 1800, sweepTo: 700, gain: 0.2, pos, range: 30,
    });
  }

  smother(pos?: SoundPos): void {
    this.noise('fogueira-abafar', {
      dur: 0.6, freq: 900, sweepTo: 250, type: 'lowpass',
      gain: 0.22, pos, range: 30,
    });
  }

  fuel(pos?: SoundPos): void {
    this.noise('combustivel', {
      dur: 0.2, freq: 550, gain: 0.16, pos,
    });
  }

  ash(pos?: SoundPos): void {
    this.noise('cinzas', {
      dur: 0.3, freq: 1500, sweepTo: 700, gain: 0.1, pos,
    });
  }

  roastReady(burned: boolean, pos?: SoundPos): void {
    if (burned) {
      this.tone('carne-queimou', {
        freq: 330, dur: 0.4, gain: 0.09, type: 'triangle',
        slideTo: 220, pos, range: 40,
      });
    } else {
      this.tone('carne-pronta', {
        freq: 880, dur: 0.3, gain: 0.09, type: 'sine', pos, range: 40,
      });
      this.tone('carne-pronta', {
        freq: 1175, dur: 0.4, gain: 0.08, type: 'sine', delay: 0.14,
        pos, range: 40,
      });
    }
  }

  roastFlip(pos?: SoundPos): void {
    this.noise('carne-virar', {
      dur: 0.18, freq: 2600, type: 'highpass', gain: 0.08, pos,
    });
  }

  skewerMeat(pos?: SoundPos): void {
    this.noise('espetar-carne', {
      dur: 0.16, freq: 500, sweepTo: 240, type: 'lowpass',
      gain: 0.18, pos,
    });
  }

  // --- Bichos ----------------------------------------------------------------

  animal(
    species: string,
    event: 'alerta' | 'fuga' | 'atingido' | 'morto' | 'fosso',
    pos: SoundPos,
  ): void {
    if (event === 'atingido' || event === 'morto' || event === 'fosso') {
      this.noise(
        event === 'fosso' ? 'bicho-fosso'
          : event === 'morto' ? 'bicho-morto' : 'bicho-atingido',
        {
          dur: event === 'fosso' ? 0.45 : 0.25,
          freq: event === 'fosso' ? 500 : 380,
          sweepTo: 160, type: 'lowpass', gain: 0.3, pos, range: 55,
        },
      );
      if (event === 'atingido') return;
    }
    const urgent = event === 'fuga' || event === 'morto';
    switch (species) {
      case 'porco':
        this.sample('bicho-porco', urgent ? 'porco2' : 'porco1', {
          gain: urgent ? 0.85 : 0.6, pos, rate: urgent ? 1.08 : 1,
        });
        break;
      case 'cabra':
        this.sample('bicho-cabra', urgent ? 'cabra1' : 'cabra2', {
          gain: urgent ? 0.8 : 0.55, pos, rate: urgent ? 1.05 : 1,
        });
        break;
      case 'gaivota':
        this.sample('bicho-gaivota', 'gaivota', {
          gain: urgent ? 0.8 : 0.55, pos, rate: urgent ? 1.12 : 1,
        });
        if (urgent) {
          this.sample('bicho-fuga', 'gaivota', {
            gain: 0.5, pos, rate: 1.2,
          });
        }
        break;
      case 'garca':
        this.sample('bicho-garca', 'garca', {
          gain: urgent ? 0.75 : 0.5, pos, rate: urgent ? 1.06 : 1,
        });
        break;
      case 'caranguejo':
        // Caranguejo não vocaliza: pinças/areia curta e seca.
        this.noise('bicho-caranguejo', {
          dur: 0.12, freq: 3200, type: 'highpass', gain: 0.1, pos, range: 25,
        });
        break;
      case 'tartaruga':
        this.noise('bicho-tartaruga', {
          dur: 0.3, freq: 300, type: 'lowpass', gain: 0.12, pos, range: 25,
        });
        break;
      case 'lagarto':
        this.noise('bicho-lagarto', {
          dur: 0.18, freq: 2300, sweepTo: 1400, gain: 0.08, pos, range: 25,
        });
        break;
      case 'peixe':
        this.noise('bicho-peixe', {
          dur: 0.3, freq: 1200, sweepTo: 500, gain: 0.16, pos, range: 35,
        });
        break;
      default:
        break; // borboleta: sem som, como no mapa
    }
    if (urgent && species !== 'gaivota') {
      this.noise('bicho-fuga', {
        dur: 0.4, freq: species === 'garca' ? 900 : 700,
        sweepTo: 350, gain: 0.12, pos, range: 55,
      });
    }
  }

  // --- Escavação e concha ------------------------------------------------------

  dig(tool: 'pa' | 'picareta' | 'machado', material: string, effective: boolean, pos?: SoundPos): void {
    if (!effective) {
      this.noise('cavar-falha', {
        dur: 0.14, freq: material === 'raiz' ? 500 : 2400,
        gain: 0.14, pos, range: 25,
      });
      return;
    }
    if (tool === 'pa') {
      const sandy = material === 'areia';
      this.noise('cavar-pa', {
        dur: 0.24, freq: sandy ? 1300 : 520,
        sweepTo: sandy ? 700 : 260,
        type: sandy ? 'bandpass' : 'lowpass', gain: 0.26, pos, range: 25,
      });
    } else if (tool === 'picareta') {
      this.noise('cavar-picareta', {
        dur: 0.16, freq: 2300, gain: 0.26, pos, range: 25,
      });
      this.tone('cavar-picareta', {
        freq: 640, dur: 0.1, gain: 0.08, type: 'triangle', pos, range: 25,
      });
    } else {
      this.noise('cavar-machado-raiz', {
        dur: 0.18, freq: 460, gain: 0.28, pos, range: 25,
      });
    }
  }

  mound(pos?: SoundPos): void {
    this.noise('monte-assentando', {
      dur: 0.35, freq: 600, sweepTo: 280, type: 'lowpass',
      gain: 0.14, pos, range: 25,
    });
  }

  fillHole(pos?: SoundPos): void {
    this.noise('tampar-buraco', {
      dur: 0.28, freq: 700, sweepTo: 320, gain: 0.2, pos, range: 25,
    });
  }

  buried(pos?: SoundPos): void {
    this.tone('soterrado-revelado', {
      freq: 740, dur: 0.35, gain: 0.08, type: 'sine', pos, range: 30,
    });
    this.noise('soterrado-revelado', {
      dur: 0.2, freq: 1800, gain: 0.08, pos, range: 30,
    });
  }

  shellWater(kind: 'encher' | 'beber'): void {
    if (kind === 'encher') {
      this.noise('concha-encher', {
        dur: 0.45, freq: 1500, sweepTo: 800, gain: 0.16,
      });
    } else {
      this.noise('concha-beber', {
        dur: 0.5, freq: 900, sweepTo: 1400, gain: 0.1,
      });
      this.tone('concha-beber', {
        freq: 420, dur: 0.3, gain: 0.05, type: 'sine', slideTo: 300,
        delay: 0.25,
      });
    }
  }

  found(kind: 'livro' | 'pagina', pos?: SoundPos): void {
    const event = kind === 'livro' ? 'livro-encontrado' : 'pagina-encontrada';
    this.noise(event, {
      dur: 0.35, freq: 2600, type: 'highpass', gain: 0.08, pos, range: 30,
    });
    this.tone(event, {
      freq: 587, dur: 0.4, gain: 0.07, type: 'sine', delay: 0.08,
      pos, range: 30,
    });
  }

  ui(kind: 'confirmar' | 'voltar'): void {
    this.tone(kind === 'confirmar' ? 'interface-confirmar' : 'interface-voltar', {
      freq: kind === 'confirmar' ? 700 : 480,
      dur: 0.1, gain: 0.05, type: 'triangle',
    });
  }
}

export const sounds = new SoundEngine();
