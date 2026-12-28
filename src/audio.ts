import {
  ambientInterval, chooseAmbientKind, distanceGain,
  footstepIntensity, landingIntensity, panFor,
  type AmbientKind, type SoundEvent,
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
 * Motor de áudio (Camada 4 · v25) — mistura escolhida pelo Thiago:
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
  // Fundo sem loop percebido (v25): base baixa com deriva lenta
  // irregular + acontecimentos sorteados pelo lugar.
  private ambientDrift = { sea: 0.9, forest: 0.9, wind: 0.9 };
  private ambientDriftTarget = { sea: 0.9, forest: 0.9, wind: 0.9 };
  private nextAmbientDriftAt = 0;
  private nextAmbientEventAt = 0;
  private lastAmbientAt = 0;
  private lastAmbientKind: AmbientKind | '' = '';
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
      delay?: number; pan?: number; rate?: number;
    },
  ): void {
    this.record(event);
    if (!this.ready() || !this.noiseBuffer) return;
    const sp = this.spatial(opts.pos, opts.range);
    const dest = this.out(opts.gain * sp.gain, opts.pan ?? sp.pan);
    if (!dest || !this.ctx) return;
    const t0 = this.ctx.currentTime + (opts.delay ?? 0);
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    src.playbackRate.value = (opts.rate ?? 1) * (0.9 + Math.random() * 0.25);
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
    opts: {
      gain: number; pos?: SoundPos; range?: number; rate?: number;
      pan?: number; offset?: number; dur?: number; fade?: number;
    },
  ): void {
    this.record(event);
    if (!this.ready() || !this.ctx) return;
    const buffer = this.samples.get(name);
    if (!buffer) return;
    const sp = this.spatial(opts.pos, opts.range ?? 55);
    const dest = this.out(opts.gain * sp.gain, opts.pan ?? sp.pan);
    if (!dest) return;
    const src = this.ctx.createBufferSource();
    src.buffer = buffer;
    src.playbackRate.value = (opts.rate ?? 1) * (0.94 + Math.random() * 0.12);
    const offset = Math.min(
      Math.max(0, opts.offset ?? 0),
      Math.max(0, buffer.duration - 0.1),
    );
    if (opts.dur && opts.fade) {
      // Trecho com entrada/saída suaves: o fundo não repete o
      // loop inteiro nem corta seco nas bordas do recorte.
      const t0 = this.ctx.currentTime;
      const env = this.ctx.createGain();
      env.gain.setValueAtTime(0, t0);
      env.gain.linearRampToValueAtTime(1, t0 + opts.fade);
      env.gain.setValueAtTime(1, t0 + Math.max(opts.fade, opts.dur - opts.fade));
      env.gain.linearRampToValueAtTime(0, t0 + opts.dur);
      src.connect(env).connect(dest);
      this.voices++;
      src.onended = () => { this.voices--; };
      src.start(t0, offset, opts.dur + 0.05);
      return;
    }
    src.connect(dest);
    this.voices++;
    src.onended = () => { this.voices--; };
    src.start(0, offset);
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
    } else if (name === 'chuva' && this.noiseBuffer) {
      // Chuva gerada: ruído largo filtrado, sem loop de gravação.
      const src = this.ctx.createBufferSource();
      src.buffer = this.noiseBuffer;
      src.loop = true;
      src.playbackRate.value = 0.82;
      const filter = this.ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.value = 1450;
      filter.Q.value = 0.42;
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
    const now = this.ctx.currentTime;
    const dt = Math.min(0.25, Math.max(0, now - this.lastAmbientAt));
    this.lastAmbientAt = now;
    // Deriva lenta e irregular da base: mar/mata/vento respiram
    // em ritmos diferentes, sem período que o ouvido reconheça.
    if (now >= this.nextAmbientDriftAt) {
      this.ambientDriftTarget = {
        sea: 0.58 + Math.random() * 0.62,
        forest: 0.55 + Math.random() * 0.65,
        wind: 0.45 + Math.random() * 0.85,
      };
      this.nextAmbientDriftAt = now + 2.5 + Math.random() * 6.5;
      // A velocidade do loop também deriva um fio, quebrando a
      // assinatura periódica da gravação.
      for (const name of ['mar', 'mata', 'vento']) {
        const source = this.layers.get(name)?.source;
        if (source) {
          source.playbackRate.setTargetAtTime(
            0.96 + Math.random() * 0.08, now, 2.5,
          );
        }
      }
    }
    const ease = 1 - Math.exp(-dt / 2.8);
    for (const key of ['sea', 'forest', 'wind'] as const) {
      this.ambientDrift[key] +=
        (this.ambientDriftTarget[key] - this.ambientDrift[key]) * ease;
    }
    // Base mais baixa que na v24: quem conta a história são os
    // acontecimentos abaixo, não o loop em volume constante.
    this.setLayer('mar', 'ambiente-mar', sea * 0.34 * this.ambientDrift.sea);
    this.setLayer('mata', 'ambiente-mata', forest * 0.27 * this.ambientDrift.forest);
    this.setLayer('vento', 'ambiente-vento', wind * 0.13 * this.ambientDrift.wind);
    // Acontecimentos variados em intervalos irregulares, pesos
    // pelo lugar real: onda na praia, folhas na mata, rajada no
    // alto/exposto, bicho distante onde há habitat.
    const intensity = Math.max(sea, forest, wind * 0.8);
    if (!this.ready() || intensity < 0.08 || now < this.nextAmbientEventAt) return;
    const kind = chooseAmbientKind({
      onda: sea * 1.25,
      folhas: forest * 1.15,
      rajada: wind * 0.95 + 0.06,
      bicho: Math.max(sea, forest) * 0.34,
    }, Math.random(), this.lastAmbientKind);
    this.lastAmbientKind = kind;
    this.nextAmbientEventAt = now
      + ambientInterval(Math.random(), Math.random(), intensity);
    const pan = (Math.random() * 2 - 1) * 0.75;
    if (kind === 'onda') {
      const dur = 3.5 + Math.random() * 3.5;
      const buffer = this.samples.get('mar');
      if (buffer) {
        this.sample('ambiente-onda', 'mar', {
          gain: 0.1 + sea * 0.24, pan, rate: 0.92 + Math.random() * 0.14,
          offset: Math.random() * Math.max(0, buffer.duration - dur),
          dur, fade: 1.1,
        });
      } else {
        this.noise('ambiente-onda', {
          dur, freq: 520, sweepTo: 240, type: 'lowpass',
          gain: 0.05 + sea * 0.1, pan,
        });
      }
    } else if (kind === 'folhas') {
      const dur = 2.5 + Math.random() * 3.5;
      const buffer = this.samples.get('mata');
      if (buffer) {
        this.sample('ambiente-folhas', 'mata', {
          gain: 0.06 + forest * 0.17, pan,
          rate: 0.93 + Math.random() * 0.14,
          offset: Math.random() * Math.max(0, buffer.duration - dur),
          dur, fade: 0.9,
        });
      }
      this.noise('ambiente-folhas', {
        dur: 0.7 + Math.random() * 1.1, freq: 2600, sweepTo: 1700,
        type: 'highpass', gain: 0.018 + forest * 0.035, pan,
      });
    } else if (kind === 'rajada') {
      this.noise('ambiente-rajada', {
        dur: 2 + Math.random() * 2.5, freq: 340 + wind * 260,
        sweepTo: 820 + wind * 420, type: 'lowpass',
        gain: 0.035 + wind * 0.13, pan,
      });
    } else {
      // Bicho distante: gravação real, baixa e fora de centro.
      const coastal = sea >= forest;
      const name = coastal
        ? (Math.random() < 0.65 ? 'gaivota' : 'garca')
        : (Math.random() < 0.5
          ? (Math.random() < 0.5 ? 'porco1' : 'porco2')
          : (Math.random() < 0.5 ? 'cabra1' : 'cabra2'));
      const buffer = this.samples.get(name);
      const dur = buffer ? Math.min(buffer.duration, 1.6 + Math.random() * 2.2) : 0;
      this.sample('ambiente-bicho-distante', name, {
        gain: 0.05 + intensity * 0.1, pan,
        rate: 0.9 + Math.random() * 0.16,
        offset: buffer && buffer.duration > dur
          ? Math.random() * (buffer.duration - dur) : 0,
        dur: dur || undefined, fade: dur ? 0.35 : undefined,
      });
    }
  }

  /**
   * Chuva/vento do clima (v12): trovão não nasce aqui — nasce
   * do raio que caiu, agendado pelo main com o atraso da
   * distância. O parâmetro fica pela chamada existente.
   */
  weather(rain: number, wind: number, thunder: boolean): void {
    void thunder;
    if (!this.ctx) return;
    this.setLayer('chuva', 'ambiente-chuva', Math.min(1, rain) * 0.34);
    if (wind > 0.62) {
      const layer = this.layers.get('vento');
      if (layer) {
        layer.gain.gain.setTargetAtTime(
          Math.max(layer.target, (wind - 0.55) * 0.22),
          this.ctx.currentTime, 0.8,
        );
      }
    }
  }

  /**
   * Trovão do raio (v12): estalo seco se perto, estrondo grave
   * rolando se longe, chegando `delay` segundos depois do
   * clarão — distância ÷ velocidade do som, como na vida real.
   */
  thunderStrike(delay: number, distance: number, pan: number): void {
    if (!this.ready()) return;
    const closeness = Math.max(0, 1 - distance / 320);
    if (distance < 130) {
      this.noise('relampago-trovao', {
        dur: 0.32, freq: 2600, sweepTo: 420, type: 'highpass',
        gain: 0.1 + closeness * 0.3, pan, delay,
      });
    }
    this.noise('relampago-trovao', {
      dur: 2.6 + closeness * 1.6, freq: 150 - closeness * 40,
      sweepTo: 42, type: 'lowpass',
      gain: 0.08 + closeness * 0.3, pan, delay: delay + 0.06,
    });
    this.noise('trovao-distante', {
      dur: 1.8, freq: 280, sweepTo: 80, type: 'lowpass',
      gain: 0.03 + closeness * 0.08, pan, delay: delay + 0.5,
    });
  }

  /** Chiado da chuva apagando/fumegando a fogueira. */
  rainOnFire(pos?: SoundPos): void {
    this.noise('fogueira-chuva', {
      dur: 0.8, freq: 3400, sweepTo: 1900, type: 'highpass',
      gain: 0.11, pos, range: 24,
    });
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

  /**
   * Passo pelo ritmo real (v25): cadência vem da distância no
   * jogo; aqui velocidade vira intensidade, duração e brilho —
   * correndo o passo é mais forte, curto e agudo, andando é
   * macio. Pés alternam um fio de panorama.
   */
  step(
    surface: 'areia' | 'grama' | 'terra' | 'pedra' | 'agua' | 'madeira'
      | 'piso-casa',
    speed: number, foot = 0,
  ): void {
    const v = this.variant(`passo-${surface}`, 4);
    const base = { areia: 900, grama: 1500, terra: 700, pedra: 2400, agua: 1100, madeira: 620, 'piso-casa': 470 }[surface];
    const intensity = footstepIntensity(speed);
    this.noise(`passo-${surface}` as SoundEvent, {
      dur: (surface === 'agua' ? 0.24 : 0.13) * (1 - intensity * 0.34),
      freq: base * (0.85 + v * 0.12) * (0.92 + intensity * 0.38),
      q: surface === 'pedra' ? 2.2
        : surface === 'piso-casa' ? 2.6
        : surface === 'madeira' ? 1.6 : 0.8,
      type: surface === 'terra' || surface === 'areia' ? 'lowpass' : 'bandpass',
      gain: 0.065 + intensity * 0.125,
      rate: 0.92 + intensity * 0.5,
      pan: foot % 2 === 0 ? -0.09 : 0.09,
      sweepTo: surface === 'agua' ? 500 : undefined,
    });
    if (intensity > 0.55 && surface !== 'agua') {
      // Impacto do calcanhar correndo: corpo grave sob o ruído.
      this.noise(`passo-${surface}` as SoundEvent, {
        dur: 0.09, freq: 240, type: 'lowpass',
        gain: 0.05 + intensity * 0.06,
        pan: foot % 2 === 0 ? -0.09 : 0.09,
      });
    }
  }

  jump(): void {
    this.noise('pulo', { dur: 0.14, freq: 700, sweepTo: 1400, gain: 0.05 });
  }

  /**
   * Aterrissagem com prioridade (v25): quem chama suprime o
   * passo do toque; aqui altura da queda + solo mandam na força.
   */
  land(
    surface: 'areia' | 'grama' | 'terra' | 'pedra' | 'agua' | 'madeira'
      | 'piso-casa',
    fallHeight: number, speed: number,
  ): void {
    const intensity = landingIntensity(fallHeight, speed);
    const spec = {
      areia: { freq: 620, type: 'lowpass' as const, gain: 0.8 },
      grama: { freq: 980, type: 'bandpass' as const, gain: 0.72 },
      terra: { freq: 420, type: 'lowpass' as const, gain: 1 },
      pedra: { freq: 2100, type: 'bandpass' as const, gain: 0.9 },
      agua: { freq: 1300, type: 'bandpass' as const, gain: 1.05 },
      madeira: { freq: 560, type: 'bandpass' as const, gain: 0.95 },
      'piso-casa': { freq: 430, type: 'bandpass' as const, gain: 1.0 },
    }[surface];
    this.noise('aterrissagem', {
      dur: 0.14 + intensity * 0.2,
      freq: spec.freq * (0.9 + intensity * 0.25),
      type: spec.type,
      gain: (0.07 + intensity * 0.24) * spec.gain,
      sweepTo: surface === 'agua' ? 480 : spec.freq * 0.55,
      rate: 0.9 + intensity * 0.3,
    });
    if (intensity > 0.42) {
      // Peso do corpo chegando: baque grave sob o solo.
      this.noise('aterrissagem', {
        dur: 0.18 + intensity * 0.14, freq: 190, type: 'lowpass',
        gain: 0.05 + intensity * 0.13,
      });
    }
    if (surface === 'agua' && fallHeight > 0.8) this.splash(true);
  }

  splash(big = false): void {
    this.noise(big ? 'mergulho' : 'emersao', {
      dur: big ? 0.55 : 0.35, freq: 1600, sweepTo: 450,
      gain: big ? 0.3 : 0.18,
    });
  }

  swimStroke(speed = 2.6): void {
    const intensity = footstepIntensity(speed * 1.55);
    this.noise('bracada', {
      dur: 0.34 - intensity * 0.12, freq: 1000 + intensity * 350,
      sweepTo: 550, gain: 0.06 + intensity * 0.07,
      rate: 0.92 + intensity * 0.4,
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
      case 'onca':
        // Rosnado grave gerado: fundamental baixa com aspereza.
        this.tone('bicho-ameaca', {
          freq: urgent ? 92 : 78, dur: urgent ? 0.7 : 0.55,
          gain: 0.24, type: 'sawtooth', slideTo: urgent ? 64 : 58,
          pos, range: 60,
        });
        this.noise('bicho-ameaca', {
          dur: 0.5, freq: 420, sweepTo: 180, type: 'lowpass',
          gain: 0.16, pos, range: 60,
        });
        break;
      case 'javali':
        // Grunhido pesado: amostra do porco mais grave + fungada.
        this.sample('bicho-porco', urgent ? 'porco2' : 'porco1', {
          gain: urgent ? 0.95 : 0.7, pos, rate: urgent ? 0.82 : 0.76,
        });
        this.noise('bicho-ameaca', {
          dur: 0.28, freq: 650, sweepTo: 240, type: 'bandpass', q: 0.8,
          gain: 0.18, pos, range: 50,
        });
        break;
      case 'cachorro':
        // Latido curto gerado: dois pulsos ásperos.
        this.tone('bicho-cachorro', {
          freq: urgent ? 520 : 440, dur: 0.11, gain: 0.16,
          type: 'square', slideTo: 300, pos, range: 55,
        });
        this.tone('bicho-cachorro', {
          freq: urgent ? 560 : 470, dur: 0.1, gain: 0.13,
          type: 'square', slideTo: 320, pos, range: 55, delay: 0.16,
        });
        break;
      case 'gato':
        // Miado: senóide que sobe e desce.
        this.tone('bicho-gato', {
          freq: urgent ? 760 : 640, dur: urgent ? 0.42 : 0.34,
          gain: 0.11, type: 'sine', slideTo: urgent ? 480 : 520,
          pos, range: 40,
        });
        break;
      case 'papagaio':
        // Grito de papagaio: áspero e descendente.
        this.tone('bicho-papagaio', {
          freq: urgent ? 1900 : 1600, dur: 0.22, gain: 0.1,
          type: 'sawtooth', slideTo: 900, pos, range: 55,
        });
        this.noise('bicho-papagaio', {
          dur: 0.18, freq: 3400, sweepTo: 1800, gain: 0.06,
          pos, range: 45,
        });
        break;
      case 'cobra':
        // Chiado de aviso, sem voz.
        this.noise('bicho-cobra', {
          dur: urgent ? 0.55 : 0.4, freq: 5200, sweepTo: 3800,
          type: 'highpass', gain: urgent ? 0.11 : 0.07, pos, range: 30,
        });
        break;
      case 'macaco':
        // Tagarelice: pulsos rápidos alternando altura.
        for (let i = 0; i < (urgent ? 5 : 3); i++) {
          this.tone('bicho-macaco', {
            freq: i % 2 ? 980 : 1240, dur: 0.07, gain: 0.09,
            type: 'triangle', slideTo: 700, pos, range: 50,
            delay: i * 0.09,
          });
        }
        break;
      case 'boi':
        // Mugido grave e longo.
        this.tone('bicho-boi', {
          freq: urgent ? 150 : 132, dur: urgent ? 0.8 : 0.65,
          gain: 0.2, type: 'sawtooth', slideTo: 96, pos, range: 65,
        });
        this.noise('bicho-boi', {
          dur: 0.5, freq: 380, sweepTo: 170, type: 'lowpass',
          gain: 0.1, pos, range: 60,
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

  /**
   * Subir em bicho maior (v11): baque macio do peso pousando
   * no dorso + voz real do bicho assustado (porco/cabra) ou
   * ruído grave do casco (tartaruga). Dispara no pouso em cima,
   * nunca por temporizador.
   */
  rideMount(species: string, pos: SoundPos): void {
    this.noise('bicho-subir', {
      dur: 0.24, freq: species === 'tartaruga' ? 340 : 460,
      sweepTo: 190, type: 'lowpass', gain: 0.3, pos, range: 30,
    });
    this.animal(species, 'alerta', pos);
  }

  /** Bicho sacudindo com o peso: corpo/roçando + voz urgente. */
  rideWeight(species: string, pos: SoundPos, intensity = 1): void {
    const k = Math.min(1, Math.max(0.25, intensity));
    this.noise('bicho-peso', {
      dur: 0.34, freq: species === 'tartaruga' ? 420 : 760,
      sweepTo: 260, type: 'bandpass', q: 0.7,
      gain: 0.16 + k * 0.16, pos, range: 35,
    });
    this.animal(species, 'fuga', pos);
  }

  /**
   * Tato (v11): roçada curta do corpo ao encostar + voz do
   * bicho conforme a força do susto. Só no contato real que
   * dispara a reação, nunca por temporizador.
   */
  touchAnimal(species: string, pos: SoundPos, intensity = 0.5): void {
    const k = Math.min(1, Math.max(0.1, intensity));
    this.noise('bicho-toque', {
      dur: 0.16 + k * 0.12,
      freq: species === 'tartaruga' || species === 'caranguejo' ? 520 : 900,
      sweepTo: 320, type: 'bandpass', q: 0.8,
      gain: 0.08 + k * 0.16, pos, range: 26,
    });
    this.animal(species, k >= 0.68 ? 'fuga' : 'alerta', pos);
  }

  /**
   * Interação calma (Camada 7 · v24): som nasce da reação real
   * do bicho ao carinho/chamada — cachorro choraminga macio e a
   * plaquinha tilinta, gato ronrona, papagaio responde, gado e
   * selvagem cheiram; quem recua faz roçada de corpo/vegetação.
   * Nada de comando nem de vocalização por temporizador.
   */
  animalInteraction(species: string, mode: string, pos: SoundPos): void {
    if (mode === 'recuar' || mode === 'recolher') {
      this.noise('bicho-recuo', {
        dur: species === 'tartaruga' ? 0.42 : 0.3,
        freq: species === 'tartaruga' ? 420 : 950,
        sweepTo: 260, type: 'bandpass', q: 0.7,
        gain: 0.1, pos, range: 28,
      });
      if (species === 'macaco' || species === 'papagaio') {
        this.animal(species, 'alerta', pos);
      }
      return;
    }
    if (species === 'cachorro') {
      this.tone('bicho-carinho', {
        freq: 520, slideTo: 760, dur: 0.24, gain: 0.055,
        type: 'triangle', pos, range: 30,
      });
      this.tone('coleira-plaquinha', {
        freq: 2350, dur: 0.09, gain: 0.035, type: 'sine',
        pos, range: 18, delay: 0.12,
      });
      this.noise('bicho-carinho', {
        dur: 0.28, freq: 1100, sweepTo: 650, type: 'bandpass',
        q: 0.7, gain: 0.045, pos, range: 24,
      });
      return;
    }
    if (species === 'gato') {
      // Ronrono: pulsos graves ritmados, não miado de alerta.
      for (let i = 0; i < 5; i++) {
        this.tone('bicho-ronrono', {
          freq: 58, slideTo: 52, dur: 0.16, gain: 0.075,
          type: 'sine', pos, range: 18, delay: i * 0.19,
        });
        this.tone('bicho-ronrono', {
          freq: 116, slideTo: 104, dur: 0.13, gain: 0.028,
          type: 'triangle', pos, range: 18, delay: i * 0.19,
        });
      }
      this.tone('coleira-plaquinha', {
        freq: 2650, dur: 0.07, gain: 0.025, type: 'sine',
        pos, range: 14, delay: 0.2,
      });
      return;
    }
    if (species === 'papagaio') {
      for (const [freq, delay] of [[1450, 0], [1720, 0.18]] as const) {
        this.tone('bicho-resposta', {
          freq, slideTo: freq * 0.72, dur: 0.16, gain: 0.055,
          type: 'triangle', pos, range: 38, delay,
        });
      }
      return;
    }
    // Gado e selvagem calmo: fungada/cheirada primeiro.
    this.noise('bicho-cheirando', {
      dur: 0.34, freq: species === 'boi' ? 620 : 980,
      sweepTo: 240, type: 'bandpass', q: 0.8,
      gain: 0.11, pos, range: 30,
    });
    this.noise('bicho-cheirando', {
      dur: 0.24, freq: 760, sweepTo: 320, type: 'bandpass',
      q: 0.8, gain: 0.07, pos, range: 28, delay: 0.3,
    });
    if (species === 'boi') {
      this.tone('bicho-resposta', {
        freq: 128, slideTo: 104, dur: 0.55, gain: 0.075,
        type: 'triangle', pos, range: 42, delay: 0.42,
      });
    } else if (species === 'cabra') {
      this.sample('bicho-resposta', 'cabra2', {
        gain: 0.32, pos, rate: 0.94,
      });
    } else if (species === 'porco') {
      this.sample('bicho-resposta', 'porco1', {
        gain: 0.34, pos, rate: 0.92,
      });
    } else if (species === 'macaco') {
      for (let i = 0; i < 3; i++) {
        this.tone('bicho-resposta', {
          freq: i % 2 ? 920 : 1180, slideTo: 760, dur: 0.09,
          gain: 0.045, type: 'triangle', pos, range: 34,
          delay: i * 0.13,
        });
      }
    }
  }

  /**
   * Queimadura de tocha (v11): chiado curto da chama encostando
   * em pena/pelo/casco + voz atingida do bicho. Não é incêndio:
   * sem crepitar contínuo depois do encostão.
   */
  burnAnimal(species: string, pos: SoundPos): void {
    this.noise('bicho-queimadura', {
      dur: 0.34, freq: 3400, sweepTo: 900, type: 'highpass',
      gain: 0.2, pos, range: 30,
    });
    this.noise('bicho-queimadura', {
      dur: 0.22, freq: 700, sweepTo: 260, type: 'bandpass', q: 0.7,
      gain: 0.14, pos, range: 30,
    });
    this.animal(species, 'atingido', pos);
    this.animal(species, 'fuga', pos);
  }

  /** Ameaça legível (v11): rosnado/fungada na preparação do golpe. */
  hostileThreat(species: string, pos: SoundPos): void {
    this.animal(species, 'alerta', pos);
    this.noise('bicho-ameaca', {
      dur: 0.32, freq: species === 'onca' ? 360 : 560,
      sweepTo: 170, type: 'lowpass', gain: 0.2, pos, range: 55,
    });
  }

  /** Golpe hostil que acerta (v11): impacto + voz do bicho. */
  hostileAttack(species: string, pos: SoundPos): void {
    this.noise('bicho-ataque', {
      dur: 0.3, freq: 300, sweepTo: 110, type: 'lowpass',
      gain: 0.36, pos, range: 45,
    });
    this.animal(species, 'fuga', pos);
  }

  /** Corpo do jogador ferido (v11): baque e respiração cortada. */
  playerHurt(): void {
    this.noise('jogador-ferido', {
      dur: 0.34, freq: 520, sweepTo: 190, type: 'bandpass', q: 0.7,
      gain: 0.3,
    });
    this.tone('jogador-ferido', {
      freq: 196, dur: 0.32, gain: 0.16, type: 'triangle', slideTo: 130,
    });
  }

  /** Morte por bicho (v11): queda grave, sem fanfarra. */
  playerDied(): void {
    this.noise('jogador-morreu', {
      dur: 0.9, freq: 700, sweepTo: 120, type: 'lowpass', gain: 0.32,
    });
    this.tone('jogador-morreu', {
      freq: 147, dur: 1.1, gain: 0.2, type: 'sine', slideTo: 73,
    });
  }

  /** Cair do dorso: escorregão curto; o baque no chão é a aterrissagem. */
  rideFall(species: string, pos: SoundPos): void {
    this.noise('bicho-cair', {
      dur: 0.3, freq: 950, sweepTo: 320, type: 'bandpass',
      gain: 0.2, pos, range: 30,
    });
    if (species === 'porco' || species === 'cabra') {
      this.animal(species, 'fuga', pos);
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

  // --- Camada 6: corpo e fonte --------------------------------------
  // Gerados por código, no evento real: mastigar ao comer, ronco
  // quando a barriga aperta, respiração pesada na fraqueza.

  eat(kind: 'fruta' | 'carne' | 'peixe' | 'queimada'): void {
    const base = kind === 'fruta' ? 1500 : kind === 'queimada' ? 700 : 950;
    for (let i = 0; i < 3; i++) {
      const v = this.variant(`comer-${kind}`, 4);
      this.noise('comer', {
        dur: 0.13, freq: base * (0.85 + v * 0.12), sweepTo: base * 0.55,
        type: kind === 'fruta' ? 'bandpass' : 'lowpass',
        gain: kind === 'queimada' ? 0.16 : 0.13, delay: i * 0.21,
      });
    }
    this.tone('comer', {
      freq: 330, dur: 0.18, gain: 0.035, type: 'sine',
      slideTo: 240, delay: 0.66,
    });
  }

  stomach(): void {
    const v = this.variant('barriga-ronco', 4);
    this.tone('barriga-ronco', {
      freq: 92 + v * 14, dur: 0.55, gain: 0.11, type: 'sine',
      slideTo: 64 + v * 9,
    });
    this.noise('barriga-ronco', {
      dur: 0.4, freq: 260 + v * 60, sweepTo: 150, type: 'lowpass',
      gain: 0.05, delay: 0.08,
    });
  }

  weakness(collapse = false): void {
    const event = collapse ? 'desmaio' : 'fraqueza';
    this.noise(event, {
      dur: collapse ? 1.1 : 0.65, freq: 620, sweepTo: 240,
      type: 'bandpass', gain: collapse ? 0.16 : 0.1,
    });
    this.tone(event, {
      freq: collapse ? 196 : 262, dur: collapse ? 0.9 : 0.5,
      gain: 0.06, type: 'triangle', slideTo: collapse ? 98 : 174,
      delay: 0.12,
    });
  }

  sickness(): void {
    this.tone('mal-estar', {
      freq: 220, dur: 0.5, gain: 0.07, type: 'sine', slideTo: 146,
    });
    this.noise('mal-estar', {
      dur: 0.45, freq: 480, sweepTo: 220, type: 'lowpass', gain: 0.07,
      delay: 0.1,
    });
  }

  sourceWater(kind: 'beber' | 'encher', pos?: SoundPos): void {
    if (kind === 'encher') {
      this.noise('fonte-encher', {
        dur: 0.55, freq: 1250, sweepTo: 720, gain: 0.15, pos, range: 24,
      });
    } else {
      this.noise('fonte-beber', {
        dur: 0.55, freq: 850, sweepTo: 1350, gain: 0.1, pos, range: 24,
      });
      this.tone('fonte-beber', {
        freq: 392, dur: 0.28, gain: 0.04, type: 'sine', slideTo: 294,
        delay: 0.3, pos, range: 24,
      });
    }
  }

  /** Salvamento imediato (v9): confirmação curta, sucesso ou falha. */
  saveNow(ok: boolean): void {
    this.tone('salvar-agora', {
      freq: ok ? 659 : 220, dur: 0.22, gain: 0.08,
      type: 'sine', slideTo: ok ? 988 : 165,
    });
    if (ok) {
      this.tone('salvar-agora', {
        freq: 1319, dur: 0.3, gain: 0.05, type: 'sine', delay: 0.12,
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

  // --- Camada 5: troncos físicos e pátio do aparato ----------------------
  // Gerados por código (impacto/interface na mistura aprovada),
  // cada um disparado pelo gesto real: pegar, arrastar pela
  // distância percorrida, pousar, cortar, empilhar, armar o pátio.

  logPickup(size: 'galho' | 'medio' | 'grande', pos?: SoundPos): void {
    const heavy = size === 'grande' ? 1 : size === 'medio' ? 0.6 : 0.25;
    this.noise('tronco-pegar', {
      dur: 0.22 + heavy * 0.18, freq: 520 - heavy * 240, sweepTo: 220,
      type: 'lowpass', gain: 0.14 + heavy * 0.14, pos, range: 25,
    });
  }

  logDrag(pos?: SoundPos): void {
    const v = this.variant('tronco-arrastar', 4);
    this.noise('tronco-arrastar', {
      dur: 0.3, freq: 340 * (0.88 + v * 0.1), sweepTo: 180,
      type: 'lowpass', gain: 0.16, pos, range: 25,
    });
  }

  logLand(size: 'galho' | 'medio' | 'grande', pos?: SoundPos): void {
    const heavy = size === 'grande' ? 1 : size === 'medio' ? 0.6 : 0.25;
    this.noise('tronco-pousar', {
      dur: 0.2 + heavy * 0.22, freq: 420 - heavy * 200, sweepTo: 120,
      type: 'lowpass', gain: 0.18 + heavy * 0.2, pos, range: 30,
    });
    this.tone('tronco-pousar', {
      freq: 150 - heavy * 55, dur: 0.16, gain: 0.1, type: 'triangle',
      pos, range: 30,
    });
  }

  logCut(split: boolean, pos?: SoundPos): void {
    this.noise('tronco-cortar', {
      dur: split ? 0.42 : 0.18, freq: split ? 700 : 460,
      sweepTo: split ? 160 : 240, type: 'lowpass',
      gain: split ? 0.34 : 0.3, pos, range: 30,
    });
    if (split) {
      this.tone('tronco-cortar', {
        freq: 130, dur: 0.2, gain: 0.1, type: 'triangle', pos, range: 30,
      });
    }
  }

  logStack(pos?: SoundPos): void {
    this.noise('tronco-empilhar', {
      dur: 0.28, freq: 380, sweepTo: 150, type: 'lowpass',
      gain: 0.3, pos, range: 30,
    });
    this.tone('tronco-empilhar', {
      freq: 210, dur: 0.14, gain: 0.09, type: 'triangle', delay: 0.05,
      pos, range: 30,
    });
  }

  yardArm(pos?: SoundPos): void {
    this.noise('patio-armar', {
      dur: 0.4, freq: 600, sweepTo: 280, type: 'lowpass',
      gain: 0.24, pos, range: 30,
    });
    this.tone('patio-armar', {
      freq: 392, dur: 0.25, gain: 0.07, type: 'triangle', delay: 0.12,
      pos, range: 30,
    });
  }


  /** Melhoria do aparato erguida: madeira, amarra e assentamento. */
  apparatusUpgrade(
    kind: 'elevacao' | 'roldana' | 'cobertura',
    pos?: SoundPos,
  ): void {
    const event = kind === 'roldana' ? 'aparato-roldana'
      : kind === 'cobertura' ? 'aparato-cobertura' : 'aparato-melhorar';
    this.noise(event, {
      dur: 0.55, freq: kind === 'cobertura' ? 1500 : 520,
      sweepTo: kind === 'cobertura' ? 700 : 240,
      type: kind === 'cobertura' ? 'bandpass' : 'lowpass',
      gain: 0.28, pos, range: 34,
    });
    this.tone(event, {
      freq: kind === 'roldana' ? 880 : 330,
      slideTo: kind === 'roldana' ? 1240 : 392,
      dur: 0.32, gain: 0.08, type: 'triangle', delay: 0.16,
      pos, range: 34,
    });
    if (kind === 'roldana') {
      this.noise(event, {
        dur: 0.34, freq: 2600, sweepTo: 3400, type: 'bandpass',
        gain: 0.07, delay: 0.28, pos, range: 34,
      });
    }
  }

  /** Tronco encaixado/ajustado no experimento. */
  experimentFit(pos?: SoundPos): void {
    this.noise('experimento-encaixar', {
      dur: 0.24, freq: 430, sweepTo: 190, type: 'lowpass',
      gain: 0.24, pos, range: 30,
    });
    this.tone('experimento-encaixar', {
      freq: 196, dur: 0.16, gain: 0.08, type: 'triangle',
      delay: 0.04, pos, range: 30,
    });
  }

  /** Teste físico do experimento: ranger e consequência real. */
  experimentTest(
    outcome: 'firme' | 'cedendo' | 'entortado' | 'desabado',
    pos?: SoundPos,
  ): void {
    this.noise('experimento-testar', {
      dur: 0.5, freq: 760, sweepTo: 420, type: 'bandpass',
      gain: 0.13, pos, range: 34,
    });
    const event = outcome === 'firme' ? 'experimento-firme'
      : outcome === 'cedendo' ? 'experimento-ceder'
        : outcome === 'entortado' ? 'experimento-entortar'
          : 'experimento-desabar';
    if (outcome === 'firme') {
      this.tone(event, {
        freq: 392, slideTo: 523, dur: 0.34, gain: 0.09,
        type: 'triangle', delay: 0.28, pos, range: 34,
      });
      return;
    }
    this.noise(event, {
      dur: outcome === 'desabado' ? 1.05 : 0.62,
      freq: outcome === 'desabado' ? 300 : 620,
      sweepTo: outcome === 'desabado' ? 90 : 260,
      type: 'lowpass',
      gain: outcome === 'desabado' ? 0.42 : 0.26,
      delay: 0.24, pos, range: 40,
    });
    this.tone(event, {
      freq: outcome === 'desabado' ? 82 : 147,
      slideTo: outcome === 'desabado' ? 49 : 98,
      dur: outcome === 'desabado' ? 0.8 : 0.45,
      gain: 0.14, type: 'triangle', delay: 0.3, pos, range: 40,
    });
  }

  // --- v12: tocha, lampião, pesca e barco ------------------------------
  portableFire(
    kind: 'tocha' | 'lampiao',
    action: 'acender' | 'apagar' | 'crepitar',
    pos?: SoundPos,
  ): void {
    if (action === 'crepitar') {
      const v = this.variant('tocha-crepitar', 5);
      this.noise('tocha-crepitar', {
        dur: 0.09 + v * 0.03, freq: 2400 + v * 500, type: 'highpass',
        gain: 0.05, pos, range: 18,
      });
      return;
    }
    const event = kind === 'tocha'
      ? (action === 'acender' ? 'tocha-acender' : 'tocha-apagar')
      : (action === 'acender' ? 'lampiao-acender' : 'lampiao-apagar');
    this.noise(event, {
      dur: action === 'acender' ? 0.55 : 0.45,
      freq: action === 'acender' ? 1600 : 1100,
      sweepTo: action === 'acender' ? 800 : 300,
      type: action === 'acender' ? 'bandpass' : 'lowpass',
      gain: 0.16, pos, range: 25,
    });
  }

  /**
   * Incêndio (Camada 6 · v9): som do evento real — pegou com a
   * tocha, espalhou para o vizinho, crepitar enquanto queima,
   * apagar chiando na água/chuva e desabar consumido.
   */
  wildfire(
    action: 'pegou' | 'espalhou' | 'crepitar' | 'apagou' | 'consumiu',
    pos?: SoundPos,
    intensity = 1,
  ): void {
    if (action === 'pegou' || action === 'espalhou') {
      const event = action === 'pegou'
        ? 'incendio-pegou' : 'incendio-espalhou';
      this.noise(event, {
        dur: 0.7, freq: 900, sweepTo: 2600, type: 'bandpass',
        gain: 0.2, pos, range: 45,
      });
      this.noise(event, {
        dur: 0.35, freq: 2800, sweepTo: 1400, type: 'highpass',
        gain: 0.1, delay: 0.08, pos, range: 40,
      });
    } else if (action === 'crepitar') {
      const v = this.variant('incendio-crepitar', 7);
      this.noise('incendio-crepitar', {
        dur: 0.07 + v * 0.025, freq: 1800 + v * 650, type: 'highpass',
        gain: 0.035 + Math.min(1.2, intensity) * 0.05, pos, range: 55,
      });
      if (v > 4) {
        this.noise('incendio-crepitar', {
          dur: 0.16, freq: 420 + v * 40, type: 'lowpass',
          gain: 0.05, pos, range: 55,
        });
      }
    } else if (action === 'apagou') {
      this.noise('incendio-apagou-chiando', {
        dur: 1.1, freq: 5200, sweepTo: 1600, type: 'highpass',
        gain: 0.18, pos, range: 45,
      });
      this.noise('incendio-apagou-chiando', {
        dur: 0.7, freq: 2400, sweepTo: 900, type: 'bandpass',
        gain: 0.1, delay: 0.12, pos, range: 45,
      });
    } else {
      this.noise('incendio-consumiu', {
        dur: 0.9, freq: 300, sweepTo: 90, type: 'lowpass',
        gain: 0.24, pos, range: 55,
      });
      this.noise('incendio-consumiu', {
        dur: 0.5, freq: 1500, sweepTo: 500, type: 'bandpass',
        gain: 0.08, delay: 0.05, pos, range: 50,
      });
    }
  }

  /**
   * Construção queimando desmorona (v13): ranger/ceder da
   * estrutura enfraquecida e cada madeira despencando batendo
   * no chão — força pelo tamanho/altura real da queda.
   */
  collapse(
    action: 'desmoronando' | 'madeira',
    pos?: SoundPos,
    strength = 1,
  ): void {
    const force = Math.min(1, Math.max(0.1, strength));
    if (action === 'madeira') {
      const v = this.variant('madeira-despencando', 7);
      this.noise('madeira-despencando', {
        dur: 0.34 + v * 0.035, freq: 680 + v * 90, sweepTo: 170,
        type: 'bandpass', gain: 0.08 + force * 0.2, pos, range: 58,
      });
      this.tone('madeira-despencando', {
        freq: 104 + v * 11, slideTo: 58 + v * 5, dur: 0.42,
        type: 'triangle', gain: 0.04 + force * 0.09, pos, range: 58,
      });
      this.noise('madeira-despencando', {
        dur: 0.22, freq: 2100 + v * 260, sweepTo: 700,
        type: 'highpass', gain: 0.025 + force * 0.05,
        delay: 0.05, pos, range: 52,
      });
      return;
    }
    const v = this.variant('construcao-desmoronando', 6);
    this.noise('construcao-desmoronando', {
      dur: 1.15 + v * 0.12, freq: 360 + v * 45, sweepTo: 82,
      type: 'lowpass', gain: 0.1 + force * 0.24, pos, range: 68,
    });
    this.tone('construcao-desmoronando', {
      freq: 66 + v * 7, slideTo: 43 + v * 4, dur: 0.95,
      type: 'triangle', gain: 0.05 + force * 0.1, pos, range: 68,
    });
    this.noise('construcao-desmoronando', {
      dur: 0.55, freq: 1250 + v * 180, sweepTo: 420,
      type: 'bandpass', gain: 0.035 + force * 0.07,
      delay: 0.14, pos, range: 62,
    });
  }

  fishing(
    action: 'lancar' | 'belisca' | 'fisgar' | 'recolher',
    pos?: SoundPos,
  ): void {
    if (action === 'lancar') {
      this.noise('pesca-lancar', {
        dur: 0.4, freq: 3200, sweepTo: 900, type: 'highpass',
        gain: 0.1, pos, range: 25,
      });
      this.noise('pesca-lancar', {
        dur: 0.22, freq: 900, sweepTo: 350, type: 'lowpass',
        gain: 0.14, delay: 0.38, pos, range: 25,
      });
    } else if (action === 'belisca') {
      this.noise('pesca-belisca', {
        dur: 0.16, freq: 1200, sweepTo: 500, type: 'lowpass',
        gain: 0.16, pos, range: 25,
      });
      this.tone('pesca-belisca', {
        freq: 980, dur: 0.12, gain: 0.05, type: 'sine', pos, range: 25,
      });
    } else if (action === 'fisgar') {
      this.noise('pesca-fisgar', {
        dur: 0.35, freq: 700, sweepTo: 1800, type: 'bandpass',
        gain: 0.2, pos, range: 25,
      });
    } else {
      this.noise('pesca-recolher', {
        dur: 0.5, freq: 1000, sweepTo: 420, type: 'lowpass',
        gain: 0.16, pos, range: 25,
      });
    }
  }

  boat(
    action: 'remar' | 'casco' | 'encalhar' | 'desembarcar' | 'colisao'
      | 'vazamento' | 'agua-entrando' | 'rangendo' | 'afundando'
      | 'naufragou' | 'onda'
      | 'ancora-lancar' | 'ancora-corrente' | 'ancora-recolher',
    pos?: SoundPos,
    strength = 1,
  ): void {
    const force = Math.min(1, Math.max(0.08, strength));
    if (action === 'ancora-lancar') {
      // Âncora caindo: corrente correndo, baque na água e o
      // peso assentando no fundo.
      this.noise('barco-ancora-lancar', {
        dur: 0.9, freq: 2600, sweepTo: 700, type: 'bandpass',
        gain: 0.12 + force * 0.12, pos, range: 44,
      });
      this.noise('barco-ancora-lancar', {
        dur: 0.7, freq: 900, sweepTo: 240, type: 'lowpass',
        gain: 0.16 + force * 0.14, delay: 0.35, pos, range: 44,
      });
      this.tone('barco-ancora-lancar', {
        freq: 96, slideTo: 58, dur: 0.6, type: 'triangle',
        gain: 0.08 + force * 0.06, delay: 0.4, pos, range: 44,
      });
      return;
    }
    if (action === 'ancora-corrente') {
      // Elos de ferro correndo/esticando: tilintar metálico
      // curto em rajada, força pelo gesto real.
      const v = this.variant('barco-ancora-corrente', 6);
      for (let i = 0; i < 4; i++) {
        this.tone('barco-ancora-corrente', {
          freq: 1900 + v * 220 + i * 260, dur: 0.09,
          type: 'square', gain: 0.02 + force * 0.035,
          delay: i * 0.09, pos, range: 40,
        });
        this.noise('barco-ancora-corrente', {
          dur: 0.08, freq: 3400, sweepTo: 1800, type: 'highpass',
          gain: 0.03 + force * 0.04, delay: i * 0.09, pos, range: 40,
        });
      }
      return;
    }
    if (action === 'ancora-recolher') {
      // Recolher: corrente subindo molhada e a âncora batendo
      // no casco ao chegar.
      this.noise('barco-ancora-recolher', {
        dur: 0.85, freq: 1500, sweepTo: 2600, type: 'bandpass',
        gain: 0.08 + force * 0.1, pos, range: 42,
      });
      this.noise('barco-ancora-recolher', {
        dur: 0.4, freq: 520, sweepTo: 190, type: 'bandpass',
        gain: 0.12 + force * 0.12, delay: 0.55, pos, range: 42,
      });
      this.tone('barco-ancora-recolher', {
        freq: 118, slideTo: 76, dur: 0.45, type: 'triangle',
        gain: 0.06 + force * 0.05, delay: 0.58, pos, range: 42,
      });
      return;
    }
    if (action === 'onda') {
      // Crista/encosta da onda empurrando o casco (v13): água
      // lambendo a madeira + rangido curto, força pelo empurrão
      // real da flutuação — não é temporizador de fundo.
      const v = this.variant('barco-onda', 6);
      this.noise('barco-onda', {
        dur: 0.85 + v * 0.08, freq: 1150 + v * 170, sweepTo: 380,
        type: 'bandpass', gain: 0.025 + force * 0.11, pos, range: 42,
      });
      this.tone('barco-onda', {
        freq: 82 + v * 9, slideTo: 61 + v * 6, dur: 0.55,
        type: 'triangle', gain: 0.012 + force * 0.045, pos, range: 42,
      });
      return;
    }
    if (action === 'vazamento') {
      // Rombo abrindo: madeira estalando + jato de água entrando.
      this.noise('barco-vazamento', {
        dur: 0.5, freq: 760, sweepTo: 190, type: 'bandpass',
        gain: 0.16 + force * 0.18, pos, range: 52,
      });
      this.noise('barco-vazamento', {
        dur: 0.9, freq: 2400, sweepTo: 900, type: 'highpass',
        gain: 0.1 + force * 0.12, delay: 0.1, pos, range: 48,
      });
      this.tone('barco-vazamento', {
        freq: 118, slideTo: 64, dur: 0.6, type: 'triangle',
        gain: 0.08 + force * 0.08, pos, range: 52,
      });
      return;
    }
    if (action === 'agua-entrando') {
      // Água entrando pelo rombo e batendo dentro do casco:
      // força acompanha o alagamento real.
      const v = this.variant('barco-agua-entrando', 5);
      this.noise('barco-agua-entrando', {
        dur: 0.75 + v * 0.12, freq: 1500 + v * 260, sweepTo: 520,
        type: 'bandpass', gain: 0.05 + force * 0.16, pos, range: 46,
      });
      this.noise('barco-agua-entrando', {
        dur: 0.55, freq: 430 + v * 70, sweepTo: 190, type: 'lowpass',
        gain: 0.04 + force * 0.1, delay: 0.16, pos, range: 44,
      });
      return;
    }
    if (action === 'rangendo') {
      // Casco rangendo sob o peso da água acumulada, inclinando.
      const v = this.variant('barco-casco-rangendo', 6);
      this.tone('barco-casco-rangendo', {
        freq: 74 + v * 13, slideTo: 52 + v * 9, dur: 0.85,
        type: 'sawtooth', gain: 0.025 + force * 0.07, pos, range: 50,
      });
      this.noise('barco-casco-rangendo', {
        dur: 0.4, freq: 520 + v * 90, sweepTo: 240, type: 'bandpass',
        gain: 0.04 + force * 0.08, delay: 0.08, pos, range: 48,
      });
      return;
    }
    if (action === 'afundando') {
      // Bolhas e borbulho do ar saindo conforme o casco desce.
      const v = this.variant('barco-afundando', 6);
      this.noise('barco-afundando', {
        dur: 1.15, freq: 980 + v * 180, sweepTo: 300, type: 'lowpass',
        gain: 0.06 + force * 0.14, pos, range: 52,
      });
      this.tone('barco-afundando', {
        freq: 210 + v * 36, slideTo: 92, dur: 0.7, type: 'sine',
        gain: 0.03 + force * 0.05, delay: 0.12, pos, range: 48,
      });
      return;
    }
    if (action === 'naufragou') {
      // Pouso no fundo: baque abafado, madeira rangendo e a
      // última bolha subindo.
      this.noise('barco-naufragou', {
        dur: 1.25, freq: 360, sweepTo: 80, type: 'lowpass',
        gain: 0.24 + force * 0.16, pos, range: 58,
      });
      this.tone('barco-naufragou', {
        freq: 68, slideTo: 42, dur: 1.05, type: 'triangle',
        gain: 0.12 + force * 0.08, pos, range: 58,
      });
      this.noise('barco-naufragou', {
        dur: 0.8, freq: 1700, sweepTo: 620, type: 'bandpass',
        gain: 0.07, delay: 0.28, pos, range: 50,
      });
      return;
    }
    if (action === 'remar') {
      const v = this.variant('barco-remar', 4);
      this.noise('barco-remar', {
        dur: 0.55, freq: 620 + v * 90, sweepTo: 260, type: 'lowpass',
        gain: 0.1 + strength * 0.1, pos, range: 35,
      });
    } else if (action === 'casco') {
      this.noise('barco-casco', {
        dur: 0.7, freq: 480, sweepTo: 220, type: 'lowpass',
        gain: 0.05 + strength * 0.08, pos, range: 35,
      });
      this.tone('barco-casco', {
        freq: 110, dur: 0.4, gain: 0.04 + strength * 0.04,
        type: 'triangle', pos, range: 35,
      });
    } else if (action === 'desembarcar') {
      // Largar o leme e pisar no convés: baque de madeira oca
      // + água batendo no casco que segue andando.
      this.noise('barco-desembarcar-conves', {
        dur: 0.32, freq: 520, sweepTo: 210, type: 'bandpass',
        gain: 0.1 + strength * 0.14, pos, range: 30,
      });
      this.tone('barco-desembarcar-conves', {
        freq: 132, dur: 0.42, gain: 0.05 + strength * 0.05,
        type: 'triangle', pos, range: 30,
      });
    } else if (action === 'colisao') {
      // Casco batendo em casco/corpo: baque oco de madeira com
      // água espirrando, força pelo impacto real da batida.
      const hit = Math.min(1, Math.max(0.15, strength));
      this.noise('barco-colisao', {
        dur: 0.42, freq: 620, sweepTo: 170, type: 'bandpass',
        gain: 0.12 + hit * 0.24, pos, range: 48,
      });
      this.tone('barco-colisao', {
        freq: 92, slideTo: 58, dur: 0.5, type: 'triangle',
        gain: 0.06 + hit * 0.12, pos, range: 48,
      });
    } else {
      this.noise('barco-encalhar', {
        dur: 0.8, freq: 900, sweepTo: 180, type: 'lowpass',
        gain: 0.3, pos, range: 40,
      });
      this.tone('barco-encalhar', {
        freq: 85, dur: 0.5, gain: 0.14, type: 'triangle', pos, range: 40,
      });
    }
  }

  // --- v13: progresso, prensa, caderno e projetos -------------------
  /** Progresso subindo: tom curto que sobe com o percentual. */
  craftProgress(percent: number): void {
    const t = Math.min(1, Math.max(0, percent));
    this.tone('construir-progresso', {
      freq: 520 + t * 520, dur: 0.12, gain: 0.055, type: 'triangle',
    });
  }

  /** Chegou a 100%: completa, antes mesmo de construir. */
  craftComplete(): void {
    this.tone('construir-completo', {
      freq: 784, dur: 0.22, gain: 0.08, type: 'sine',
    });
    this.tone('construir-completo', {
      freq: 1175, dur: 0.34, gain: 0.07, type: 'sine', delay: 0.11,
    });
  }

  paperPress(action: 'prensar' | 'pronto', pos?: SoundPos): void {
    if (action === 'prensar') {
      this.noise('prensa-prensar', {
        dur: 0.55, freq: 420, sweepTo: 180, type: 'lowpass',
        gain: 0.24, pos, range: 28,
      });
      this.tone('prensa-prensar', {
        freq: 130, dur: 0.3, gain: 0.1, type: 'triangle', delay: 0.08,
        pos, range: 28,
      });
    } else {
      this.noise('papel-pronto', {
        dur: 0.3, freq: 2600, sweepTo: 1700, type: 'highpass',
        gain: 0.08, pos, range: 28,
      });
      this.tone('papel-pronto', {
        freq: 880, dur: 0.25, gain: 0.06, type: 'sine', delay: 0.08,
        pos, range: 28,
      });
    }
  }

  notebook(action: 'anotar' | 'pagina'): void {
    if (action === 'anotar') {
      this.noise('caderno-anotar', {
        dur: 0.4, freq: 3200, sweepTo: 2200, type: 'highpass', gain: 0.06,
      });
      this.tone('caderno-anotar', {
        freq: 660, dur: 0.2, gain: 0.05, type: 'sine', delay: 0.3,
      });
    } else {
      this.noise('caderno-pagina', {
        dur: 0.28, freq: 2800, sweepTo: 1500, type: 'highpass', gain: 0.08,
      });
    }
  }

  project(action: 'desenhar' | 'completo'): void {
    if (action === 'desenhar') {
      this.noise('projeto-desenhar', {
        dur: 0.6, freq: 3000, sweepTo: 2000, type: 'highpass', gain: 0.06,
      });
    } else {
      for (const [freq, delay] of [[659, 0], [880, 0.12], [1319, 0.24]] as const) {
        this.tone('projeto-completo', {
          freq, dur: 0.32, gain: 0.075, type: 'sine', delay,
        });
      }
    }
  }

  /** Motor rudimentar: partida estalando e ronco conforme acelera. */
  motor(action: 'ligar' | 'andando', pos?: SoundPos, strength = 1): void {
    if (action === 'ligar') {
      this.noise('motor-ligar', {
        dur: 0.7, freq: 700, sweepTo: 240, type: 'bandpass',
        gain: 0.2, pos, range: 60,
      });
      this.tone('motor-ligar', {
        freq: 82, dur: 0.8, gain: 0.14, type: 'triangle', delay: 0.15,
        pos, range: 60,
      });
    } else {
      const t = Math.min(1, Math.max(0, strength));
      this.tone('motor-andando', {
        freq: 68 + t * 55, dur: 0.55, gain: 0.07 + t * 0.07,
        type: 'triangle', pos, range: 70,
      });
      this.noise('motor-andando', {
        dur: 0.4, freq: 500 + t * 500, type: 'bandpass',
        gain: 0.05 + t * 0.05, pos, range: 70,
      });
    }
  }

  // --- v14: travessia, vila e porto -----------------------------------
  /** Mar aberto: vento e onda crescem quando a ilha some de vista. */
  openSea(pos?: SoundPos): void {
    this.noise('travessia-mar-aberto', {
      dur: 2.4, freq: 520, sweepTo: 980, type: 'bandpass',
      gain: 0.16, pos, range: 90,
    });
    this.noise('travessia-mar-aberto', {
      dur: 1.8, freq: 760, sweepTo: 340, type: 'lowpass',
      gain: 0.13, delay: 0.7, pos, range: 90,
    });
  }

  /** Terra à vista: sino distante e gaivota, no evento da chegada. */
  landSighted(pos?: SoundPos): void {
    for (const [freq, delay] of [[523, 0], [784, 0.22], [1047, 0.46]] as const) {
      this.tone('ilha-avistada', {
        freq, dur: 0.55, gain: 0.055, type: 'sine', delay, pos, range: 120,
      });
    }
    this.sample('ilha-avistada', 'gaivota', {
      gain: 0.35, pos, range: 120, rate: 0.96,
    });
  }

  /** Casco encostando no píer e corda esticando ao atracar. */
  dock(pos?: SoundPos): void {
    this.noise('porto-atracar', {
      dur: 0.55, freq: 420, sweepTo: 150, type: 'lowpass',
      gain: 0.26, pos, range: 45,
    });
    this.tone('porto-atracar', {
      freq: 98, dur: 0.45, gain: 0.12, type: 'triangle', pos, range: 45,
    });
    this.noise('porto-atracar', {
      dur: 0.35, freq: 1800, sweepTo: 900, type: 'bandpass',
      gain: 0.07, delay: 0.28, pos, range: 45,
    });
  }

  /** Sino da vila ao ler a placa do porto / chegar à praça. */
  villageBell(pos?: SoundPos): void {
    for (const [freq, delay] of [[659, 0], [659, 0.42]] as const) {
      this.tone('vila-sino', {
        freq, dur: 0.8, gain: 0.075, type: 'sine', delay, pos, range: 90,
      });
      this.tone('vila-sino', {
        freq: freq * 2.01, dur: 0.45, gain: 0.03, type: 'sine',
        delay, pos, range: 90,
      });
    }
  }

  /**
   * Passo do morador (v10): soa no pé que toca o chão durante o
   * andar da rotina, pela posição dele — praça de pedra, caminho
   * de terra e píer de madeira leem diferente.
   */
  npcStep(pos: SoundPos, surface: 'pedra' | 'terra' | 'madeira'): void {
    const v = this.variant(`npc-passo-${surface}`, 4);
    const base = { pedra: 2100, terra: 680, madeira: 590 }[surface];
    this.noise('npc-passo', {
      dur: 0.11, freq: base * (0.86 + v * 0.11),
      q: surface === 'pedra' ? 2.0 : 0.9,
      type: surface === 'terra' ? 'lowpass' : 'bandpass',
      gain: 0.055, pos, range: 26,
    });
  }

  /**
   * Presença do morador (v10): ele percebeu o jogador e acena/
   * olha — chamada curta de voz gerada, tom por morador, só no
   * evento real da percepção (nunca em temporizador).
   */
  npcGreet(pos: SoundPos, female: boolean): void {
    const base = female ? 392 : 262;
    const v = this.variant('npc-presenca', 3);
    this.tone('npc-presenca', {
      freq: base * (0.94 + v * 0.06), slideTo: base * 1.22,
      dur: 0.22, gain: 0.05, type: 'triangle', pos, range: 30,
    });
    this.tone('npc-presenca', {
      freq: base * 2.02, slideTo: base * 2.4, dur: 0.16,
      gain: 0.016, type: 'sine', delay: 0.03, pos, range: 30,
    });
  }

  /**
   * Resposta do nome (v12): o morador diz quem é quando o
   * jogador pergunta — duas sílabas de voz gerada, tom por
   * morador, mais aberta na apresentação. Só no evento real
   * da pergunta (nunca em temporizador).
   */
  npcName(pos: SoundPos, female: boolean, firstTime: boolean): void {
    const base = female ? 392 : 262;
    const v = this.variant('npc-nome', 3);
    const root = base * (0.94 + v * 0.06);
    this.tone('npc-nome', {
      freq: root, slideTo: root * 1.08,
      dur: 0.16, gain: 0.05, type: 'triangle', pos, range: 18,
    });
    this.tone('npc-nome', {
      freq: root * (firstTime ? 1.26 : 1.12),
      slideTo: root * (firstTime ? 1.34 : 1.16),
      dur: 0.24, gain: 0.055, type: 'triangle',
      delay: 0.17, pos, range: 18,
    });
    this.tone('npc-nome', {
      freq: root * 2.02, slideTo: root * 2.2,
      dur: 0.18, gain: 0.014, type: 'sine',
      delay: 0.18, pos, range: 18,
    });
  }

  /**
   * Assoalho da casa maior rangendo (v27): só ao cruzar o vão
   * e trocar de cômodo andando — a tábua do limiar cede sob o
   * peso, com o estalo grave da madeira oca por baixo.
   */
  houseFloorCreak(): void {
    const v = this.variant('casa-assoalho-rangendo', 4);
    this.noise('casa-assoalho-rangendo', {
      dur: 0.34, freq: 520 + v * 90, sweepTo: 340 + v * 60,
      type: 'bandpass', q: 7, gain: 0.075,
    });
    this.tone('casa-assoalho-rangendo', {
      freq: 196 + v * 24, slideTo: 164 + v * 18,
      dur: 0.3, gain: 0.045, type: 'triangle', delay: 0.05,
    });
  }

  /**
   * Alerta do morador (v32): ele percebeu ameaça de verdade e
   * muda de plano — chamada curta e tensa, no evento real da
   * percepção, nunca em temporizador.
   */
  npcAlert(pos: SoundPos, female: boolean): void {
    const base = female ? 523 : 349;
    const v = this.variant('npc-alerta', 3);
    this.tone('npc-alerta', {
      freq: base * (0.96 + v * 0.05), slideTo: base * 1.3,
      dur: 0.16, gain: 0.055, type: 'triangle', pos, range: 30,
    });
    this.tone('npc-alerta', {
      freq: base * 1.32, slideTo: base * 1.18,
      dur: 0.2, gain: 0.045, type: 'triangle',
      delay: 0.15, pos, range: 30,
    });
  }

  /**
   * Morador cruzando porta conhecida (v32): folha rangendo e
   * trinco ao passar pelo limiar na rota espacial dele.
   */
  npcDoor(pos: SoundPos): void {
    const v = this.variant('npc-porta', 4);
    this.noise('npc-porta', {
      dur: 0.34, freq: 560 + v * 70, sweepTo: 880 + v * 60,
      type: 'bandpass', q: 6, gain: 0.06, pos, range: 24,
    });
    this.tone('npc-porta', {
      freq: 165, dur: 0.18, gain: 0.04, type: 'triangle',
      slideTo: 124, delay: 0.26, pos, range: 24,
    });
  }

  /** Morador bebendo (v32): goles no poço/cozinha, no gesto. */
  npcDrink(pos: SoundPos): void {
    const v = this.variant('npc-beber', 3);
    for (let i = 0; i < 3; i++) {
      this.noise('npc-beber', {
        dur: 0.14, freq: 900 + v * 120 - i * 90,
        sweepTo: 620, type: 'bandpass', q: 3,
        gain: 0.035, delay: i * 0.34, pos, range: 16,
      });
    }
  }

  /** Morador comendo (v32): mordidas curtas na banca/cozinha. */
  npcEat(pos: SoundPos): void {
    const v = this.variant('npc-comer', 4);
    for (let i = 0; i < 3; i++) {
      this.noise('npc-comer', {
        dur: 0.09, freq: 1500 + v * 160, sweepTo: 800,
        type: 'bandpass', q: 2, gain: 0.03,
        delay: i * 0.52, pos, range: 14,
      });
    }
  }

  /** Morador descansando (v32): suspiro e tecido assentando. */
  npcRest(pos: SoundPos, female: boolean): void {
    const base = female ? 330 : 220;
    this.noise('npc-descansar', {
      dur: 0.5, freq: 700, sweepTo: 380, type: 'lowpass',
      gain: 0.035, pos, range: 16,
    });
    this.tone('npc-descansar', {
      freq: base, slideTo: base * 0.82, dur: 0.55,
      gain: 0.028, type: 'sine', delay: 0.08, pos, range: 16,
    });
  }

  /** Porta de casa da vila: madeira rangendo ao interagir. */
  villageDoor(pos?: SoundPos): void {
    this.noise('vila-porta', {
      dur: 0.5, freq: 640, sweepTo: 980, type: 'bandpass',
      gain: 0.14, pos, range: 30,
    });
    this.tone('vila-porta', {
      freq: 147, dur: 0.3, gain: 0.07, type: 'triangle',
      slideTo: 110, delay: 0.32, pos, range: 30,
    });
  }

  /**
   * Controles do barco a motor na tela (v8): alavanca encaixando
   * no nível, freio segurado rangendo e timão girando — cada um
   * no gesto real do jogador.
   */
  motorControl(
    action: 'alavanca' | 'freio' | 'timao',
    pos?: SoundPos,
    strength = 1,
  ): void {
    const t = Math.min(1, Math.max(0, strength));
    if (action === 'alavanca') {
      this.noise('motor-alavanca', {
        dur: 0.16, freq: 1500, sweepTo: 700, type: 'bandpass',
        gain: 0.1 + t * 0.05, pos, range: 24,
      });
      this.tone('motor-alavanca', {
        freq: 330 + t * 220, dur: 0.12, gain: 0.045,
        type: 'triangle', pos, range: 24,
      });
    } else if (action === 'freio') {
      this.noise('motor-freio', {
        dur: 0.55, freq: 980, sweepTo: 420, type: 'bandpass',
        gain: 0.08 + t * 0.13, pos, range: 34,
      });
      this.tone('motor-freio', {
        freq: 146, slideTo: 98, dur: 0.45, gain: 0.05 + t * 0.05,
        type: 'triangle', pos, range: 34,
      });
    } else {
      this.noise('motor-timao', {
        dur: 0.3, freq: 540, sweepTo: 760, type: 'bandpass',
        gain: 0.05 + t * 0.07, pos, range: 24,
      });
    }
  }

  /** Painel criativo mudando clima/hora/turno (v8). */
  creativeWeather(): void {
    this.noise('criativo-clima', {
      dur: 0.45, freq: 900, sweepTo: 1900, type: 'bandpass', gain: 0.08,
    });
    this.tone('criativo-clima', {
      freq: 740, slideTo: 1108, dur: 0.28, gain: 0.045, type: 'sine',
    });
  }

  /** Voo criativo ligando/desligando e pouso de volta ao normal. */
  creativeFlight(state: 'ligar' | 'desligar' | 'pouso'): void {
    if (state === 'pouso') {
      this.noise('criativo-pouso', {
        dur: 0.22, freq: 520, sweepTo: 240, gain: 0.14,
      });
      return;
    }
    const on = state === 'ligar';
    this.noise(on ? 'criativo-voo-ligar' : 'criativo-voo-desligar', {
      dur: 0.38, freq: on ? 700 : 1500,
      sweepTo: on ? 1900 : 650, type: 'bandpass', gain: 0.11,
    });
    this.tone(on ? 'criativo-voo-ligar' : 'criativo-voo-desligar', {
      freq: on ? 880 : 660, dur: 0.22, gain: 0.045, type: 'sine',
      slideTo: on ? 1320 : 440,
    });
  }

  // --- Camada 7 · v1: combustível refinado ---------------------
  /** Raspar resina do tronco: raspagem pegajosa curta. */
  resin(pos?: SoundPos): void {
    const v = this.variant('coleta-resina', 4);
    this.noise('coleta-resina', {
      dur: 0.22, freq: 900 + v * 120, sweepTo: 420, type: 'bandpass',
      gain: 0.14, pos, range: 24,
    });
    this.tone('coleta-resina', {
      freq: 340 + v * 30, dur: 0.14, gain: 0.05, type: 'triangle',
      delay: 0.05, pos, range: 24,
    });
  }

  /** Destilador: borbulhar da fornada em curso e pronto ao fim. */
  distiller(action: 'borbulhando' | 'pronto', pos?: SoundPos): void {
    if (action === 'borbulhando') {
      const v = this.variant('destilador-borbulhando', 5);
      this.noise('destilador-borbulhando', {
        dur: 0.5, freq: 480 + v * 90, sweepTo: 760 + v * 60,
        type: 'bandpass', gain: 0.09, pos, range: 26,
      });
      this.tone('destilador-borbulhando', {
        freq: 210 + v * 36, dur: 0.2, gain: 0.045, type: 'sine',
        slideTo: 300 + v * 40, delay: 0.08, pos, range: 26,
      });
    } else {
      this.noise('destilador-pronto', {
        dur: 0.35, freq: 1500, sweepTo: 900, type: 'bandpass',
        gain: 0.1, pos, range: 30,
      });
      for (const [freq, delay] of [[784, 0.05], [1047, 0.18]] as const) {
        this.tone('destilador-pronto', {
          freq, dur: 0.3, gain: 0.06, type: 'sine', delay, pos, range: 30,
        });
      }
    }
  }

  /** Despejar o recipiente no tanque: líquido gluglugando. */
  tankPour(pos?: SoundPos): void {
    this.noise('tanque-abastecer', {
      dur: 0.7, freq: 620, sweepTo: 300, type: 'bandpass',
      gain: 0.16, pos, range: 26,
    });
    for (const [freq, delay] of [[260, 0.05], [210, 0.24], [170, 0.43]] as const) {
      this.tone('tanque-abastecer', {
        freq, dur: 0.16, gain: 0.07, type: 'sine',
        slideTo: freq * 0.72, delay, pos, range: 26,
      });
    }
  }

  /** Encher no tanque do navio: válvula rangendo e líquido. */
  shipSteal(pos?: SoundPos): void {
    this.noise('navio-roubar', {
      dur: 0.45, freq: 1100, sweepTo: 640, type: 'bandpass',
      gain: 0.13, pos, range: 30,
    });
    this.noise('navio-roubar', {
      dur: 0.65, freq: 540, sweepTo: 280, type: 'bandpass',
      gain: 0.14, delay: 0.18, pos, range: 30,
    });
  }

  /** Alarme do porto: sino insistente, mais agudo que o da vila. */
  portAlarm(pos?: SoundPos): void {
    for (const [freq, delay] of [[988, 0], [988, 0.34], [988, 0.68]] as const) {
      this.tone('porto-alarme', {
        freq, dur: 0.55, gain: 0.09, type: 'sine', delay, pos, range: 110,
      });
      this.tone('porto-alarme', {
        freq: freq * 2.02, dur: 0.32, gain: 0.035, type: 'sine',
        delay, pos, range: 110,
      });
    }
  }

  /** Assumir/largar o leme do navio: madeira grande rangendo. */
  shipHelm(pos?: SoundPos, strength = 1): void {
    const t = Math.min(1, Math.max(0.1, strength));
    this.noise('navio-leme', {
      dur: 0.55, freq: 420, sweepTo: 180, type: 'bandpass',
      gain: 0.1 + t * 0.12, pos, range: 42,
    });
    this.tone('navio-leme', {
      freq: 76, slideTo: 54, dur: 0.65, type: 'triangle',
      gain: 0.05 + t * 0.06, pos, range: 42,
    });
  }

  /** Motor grande do navio: ronco grave conforme alavanca/velocidade. */
  shipEngine(action: 'ligar' | 'andando', pos?: SoundPos, strength = 1): void {
    const t = Math.min(1, Math.max(0, strength));
    if (action === 'ligar') {
      this.noise('navio-motor', {
        dur: 1.0, freq: 520, sweepTo: 170, type: 'bandpass',
        gain: 0.22, pos, range: 80,
      });
      this.tone('navio-motor', {
        freq: 52, slideTo: 74, dur: 1.1, type: 'triangle', delay: 0.18,
        gain: 0.16, pos, range: 80,
      });
    } else {
      this.tone('navio-motor', {
        freq: 44 + t * 34, dur: 0.7, gain: 0.09 + t * 0.08,
        type: 'triangle', pos, range: 90,
      });
      this.noise('navio-motor', {
        dur: 0.55, freq: 340 + t * 360, type: 'bandpass',
        gain: 0.05 + t * 0.06, pos, range: 90,
      });
    }
  }

  /**
   * Vela do navio (v8): pano pesado desenrolando/enrolando na
   * verga, pano batendo murcho contra o vento e vento cheio
   * no tecido empurrando — força pelo vento/estado real.
   */
  shipSail(
    action: 'desenrolar' | 'enrolar' | 'pano-batendo' | 'vento-vela',
    pos?: SoundPos,
    strength = 1,
  ): void {
    const t = Math.min(1, Math.max(0.08, strength));
    if (action === 'desenrolar' || action === 'enrolar') {
      const event = action === 'desenrolar'
        ? 'navio-vela-desenrolar' : 'navio-vela-enrolar';
      // Corda correndo + pano pesado caindo/subindo em ondas.
      this.noise(event, {
        dur: 1.15, freq: action === 'desenrolar' ? 900 : 620,
        sweepTo: action === 'desenrolar' ? 2400 : 1500,
        type: 'bandpass', gain: 0.1 + t * 0.1, pos, range: 48,
      });
      for (const delay of [0.18, 0.52, 0.86]) {
        this.noise(event, {
          dur: 0.42, freq: 480, sweepTo: 190, type: 'lowpass',
          gain: 0.09 + t * 0.09, delay, pos, range: 46,
        });
      }
      this.tone(event, {
        freq: 92, slideTo: 64, dur: 0.7, type: 'triangle',
        gain: 0.035 + t * 0.04, delay: 0.3, pos, range: 44,
      });
      return;
    }
    if (action === 'pano-batendo') {
      const v = this.variant('navio-vela-pano-batendo', 6);
      for (let i = 0; i < 3; i++) {
        this.noise('navio-vela-pano-batendo', {
          dur: 0.16, freq: 1500 + v * 180, sweepTo: 520,
          type: 'bandpass', gain: 0.05 + t * 0.11,
          delay: i * (0.16 + v * 0.02), pos, range: 46,
        });
      }
      return;
    }
    const v = this.variant('navio-vela-vento', 5);
    this.noise('navio-vela-vento', {
      dur: 1.7, freq: 620 + v * 90, sweepTo: 1180 + t * 520,
      type: 'bandpass', gain: 0.035 + t * 0.11, pos, range: 54,
    });
    this.noise('navio-vela-vento', {
      dur: 1.25, freq: 240, sweepTo: 150, type: 'lowpass',
      gain: 0.025 + t * 0.06, delay: 0.22, pos, range: 50,
    });
  }

  /**
   * Cana de leme (v26): madeira rangendo no eixo conforme a
   * direção muda de verdade — força pelo quanto a cana varreu.
   */
  helmTiller(pos?: SoundPos, strength = 1): void {
    const t = Math.min(1, Math.max(0.08, strength));
    const v = this.variant('barco-cana-leme', 5);
    this.noise('barco-cana-leme', {
      dur: 0.34, freq: 380 + v * 60, sweepTo: 620 + t * 260,
      type: 'bandpass', gain: 0.045 + t * 0.075, pos, range: 24,
    });
    this.tone('barco-cana-leme', {
      freq: 118 + v * 9, slideTo: 92, dur: 0.3,
      type: 'triangle', gain: 0.025 + t * 0.04, pos, range: 24,
    });
  }

  // --- Camada 7 · v6: vida marinha --------------------------------
  /** Fundo submerso: pressão grave e bolhas, enquanto mergulhado. */
  underwater(pos?: SoundPos): void {
    const v = this.variant('ambiente-submerso', 5);
    this.noise('ambiente-submerso', {
      dur: 2.6, freq: 240 + v * 30, sweepTo: 150, type: 'lowpass',
      gain: 0.17, pos, range: 30,
    });
    for (const [freq, delay] of [[420, 0.4], [560, 1.1], [380, 1.8]] as const) {
      this.tone('ambiente-submerso', {
        freq: freq + v * 24, slideTo: freq * 1.5, dur: 0.22,
        gain: 0.035, type: 'sine', delay, pos, range: 24,
      });
    }
  }

  /** Cardume passando: farfalhar de muitas caudas na água. */
  marineSchool(pos?: SoundPos): void {
    const v = this.variant('marinho-cardume', 4);
    this.noise('marinho-cardume', {
      dur: 1.5, freq: 900 + v * 140, sweepTo: 1500, type: 'bandpass',
      gain: 0.1, pos, range: 34,
    });
    this.noise('marinho-cardume', {
      dur: 1.1, freq: 1500, sweepTo: 800, type: 'bandpass',
      gain: 0.07, delay: 0.35, pos, range: 34,
    });
  }

  /** Tubarão próximo: deslocamento grave e lento da água. */
  marineShark(pos?: SoundPos): void {
    this.noise('marinho-tubarao', {
      dur: 1.9, freq: 190, sweepTo: 110, type: 'lowpass',
      gain: 0.24, pos, range: 46,
    });
    this.tone('marinho-tubarao', {
      freq: 58, slideTo: 44, dur: 1.7, type: 'sine',
      gain: 0.13, pos, range: 46,
    });
  }

  /** Predação: bote e estalo curto na água. */
  marinePredation(pos?: SoundPos): void {
    this.noise('marinho-predacao', {
      dur: 0.4, freq: 1700, sweepTo: 500, type: 'bandpass',
      gain: 0.17, pos, range: 42,
    });
    this.tone('marinho-predacao', {
      freq: 300, slideTo: 130, dur: 0.28, type: 'triangle',
      gain: 0.09, delay: 0.05, pos, range: 42,
    });
  }

  /** Cardume fugindo: arrancada coletiva para longe. */
  marineFlee(pos?: SoundPos): void {
    this.noise('marinho-fuga', {
      dur: 0.8, freq: 1200, sweepTo: 2600, type: 'bandpass',
      gain: 0.12, pos, range: 36,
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
