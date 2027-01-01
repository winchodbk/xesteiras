import { inject, Injectable, signal } from '@angular/core';
import { PersistenceService } from './persistence.service';

export type Sound = 'moneda' | 'hacha' | 'cae' | 'tronco' | 'relincho' | 'nacer' | 'aviso' | 'golpe' | 'claxon' | 'grito' | 'jornada' | 'fiesta' | 'visto';

/** Aire de muiñeira lenta en sol mixolidio: [acorde, melodía]. Notas MIDI; cada nota, [altura, corcheas]. Seis corcheas por compás. */
type Bar = [number[], [number, number][]];
const G = [43, 50, 59, 62];
const F = [41, 53, 57, 60];
const C = [48, 55, 60, 64];
const AM = [45, 52, 57, 60];
const EM = [40, 52, 55, 59];
const DM = [38, 50, 57, 62];

const INTRO: Bar[] = [[G, []], [F, []], [G, []], [C, []]];
const THEME: Bar[] = [
  [G, [[74, 2], [71, 1], [74, 2], [76, 1]]], [F, [[77, 2], [76, 1], [72, 3]]], [C, [[76, 2], [72, 1], [76, 1], [74, 1], [72, 1]]], [G, [[74, 6]]],
  [G, [[74, 2], [71, 1], [74, 2], [79, 1]]], [EM, [[78, 2], [76, 1], [74, 3]]], [AM, [[72, 2], [74, 1], [76, 1], [74, 1], [72, 1]]], [G, [[71, 6]]],
];
const BRIDGE: Bar[] = [
  [C, [[79, 3], [76, 3]]], [G, [[74, 2], [76, 1], [74, 3]]], [AM, [[72, 1], [74, 1], [76, 1], [77, 3]]], [G, [[74, 6]]],
  [C, [[79, 2], [81, 1], [79, 3]]], [EM, [[76, 2], [74, 1], [71, 3]]], [DM, [[72, 2], [71, 1], [69, 3]]], [G, [[67, 6]]],
];
const REST: Bar[] = [[G, []], [EM, []], [C, []], [F, []]];
const SONG = [...INTRO, ...THEME, ...THEME, ...REST, ...BRIDGE, ...THEME, ...REST];
/** Orden en que el arpa recorre el acorde, en corcheas */
const HARP = [0, 2, 3, 1, 3, 2];

const hertz = (note: number) => 440 * 2 ** ((note - 69) / 12);

/** Música y efectos sintetizados: ni un solo archivo de sonido */
@Injectable({ providedIn: 'root' })
export class AudioService {
  private readonly store = inject(PersistenceService);
  readonly muted = signal(this.store.muted);
  /** En la Rapa, más viva */
  party = false;

  private ctx?: AudioContext;
  private master!: GainNode;
  private music!: GainNode;
  private echo!: ConvolverNode;
  private bar = 0;
  private next = 0;

  /** Suena desde el primer gesto, que es cuando el navegador lo permite. Devuelve la función que lo para. */
  start(): () => void {
    const stop = new AbortController();
    const wake = () => {
      if (stop.signal.aborted) return;
      this.open();
      if (!document.hidden) void this.ctx?.resume();
    };
    for (const type of ['pointerdown', 'pointerup', 'keydown']) addEventListener(type, wake, { signal: stop.signal });
    document.addEventListener('visibilitychange', () => void (document.hidden ? this.ctx?.suspend() : this.ctx?.resume()), { signal: stop.signal });
    // Si se llega desde la portada ya ha habido un clic
    if (navigator.userActivation?.hasBeenActive) wake();
    const timer = setInterval(() => this.schedule(), 120);
    return () => {
      stop.abort();
      clearInterval(timer);
      void this.ctx?.close();
      this.ctx = undefined;
      this.engine = undefined;
    };
  }

  toggle(): void {
    this.muted.update((m) => !m);
    this.store.muted = this.muted();
    if (this.ctx) this.master.gain.setTargetAtTime(this.muted() ? 0 : 1, this.ctx.currentTime, 0.08);
  }

  play(sound: Sound): void {
    if (!this.ctx || this.muted()) return;
    const t = this.ctx.currentTime;
    const tune = (notes: number[], gap: number, level = 0.13) => notes.forEach((n, i) => this.bell(n, t + i * gap, 0.5, level, this.master));
    if (sound === 'moneda') tune([86, 91], 0.07);
    else if (sound === 'visto') tune([79, 86], 0.06, 0.1);
    else if (sound === 'tronco') tune([62, 67], 0.05, 0.16);
    else if (sound === 'nacer') tune([74, 79, 83, 86], 0.1, 0.15);
    else if (sound === 'fiesta') tune([67, 71, 74, 79, 83, 86, 91], 0.09, 0.15);
    else if (sound === 'jornada') tune([67, 74, 79], 0.16, 0.12);
    else if (sound === 'aviso') tune([69, 65], 0.16, 0.18);
    else if (sound === 'hacha') {
      this.splash(t, 0.09, 1500, 0.5);
      this.voice('triangle', 45, t, 0.002, 0.13, 0.35, this.master);
    } else if (sound === 'cae') {
      for (let i = 0; i < 4; i++) this.splash(t + i * 0.16, 0.1, 1900 - i * 250, 0.12 + i * 0.05);
      this.splash(t + 1.15, 0.5, 260, 0.9);
    } else if (sound === 'golpe') this.splash(t, 0.22, 240, 0.7);
    else if (sound === 'claxon') for (const n of [64, 68]) this.voice('sawtooth', n, t, 0.02, 0.4, 0.06, this.master);
    else if (sound === 'grito') this.glide('sawtooth', [340, 520, 300], t, 0.45, 0.09, 1100);
    else this.glide('sawtooth', [900, 1250, 780, 980, 520], t, 0.95, 0.05, 1700);
  }

  /** Ronroneo del motor: revoluciones de 0 a 1, o null si está parado */
  motor(revs: number | null): void {
    if (!this.ctx) return;
    if (!this.engine) {
      const osc = this.ctx.createOscillator();
      const beat = this.ctx.createOscillator();
      const wobble = this.ctx.createGain();
      const filter = this.ctx.createBiquadFilter();
      const gain = this.ctx.createGain();
      osc.type = 'sawtooth';
      beat.frequency.value = 13;
      wobble.gain.value = 3;
      filter.type = 'lowpass';
      gain.gain.value = 0;
      beat.connect(wobble).connect(osc.frequency);
      osc.connect(filter).connect(gain).connect(this.master);
      osc.start();
      beat.start();
      this.engine = { osc, filter, gain };
    }
    const t = this.ctx.currentTime;
    const r = revs ?? 0;
    this.engine.osc.frequency.setTargetAtTime(38 + r * 62, t, 0.12);
    this.engine.filter.frequency.setTargetAtTime(150 + r * 330, t, 0.12);
    this.engine.gain.gain.setTargetAtTime(revs === null ? 0 : 0.045 + r * 0.05, t, 0.15);
  }
  private engine?: { osc: OscillatorNode; filter: BiquadFilterNode; gain: GainNode };

  /** Voz que sube y baja: relinchos y gritos de arreo */
  private glide(type: OscillatorType, path: number[], at: number, length: number, level: number, tone: number): void {
    const ctx = this.ctx!;
    const osc = ctx.createOscillator();
    const filter = ctx.createBiquadFilter();
    const gain = ctx.createGain();
    osc.type = type;
    path.forEach((f, i) => (i ? osc.frequency.linearRampToValueAtTime(f, at + (i / (path.length - 1)) * length) : osc.frequency.setValueAtTime(f, at)));
    filter.type = 'bandpass';
    filter.frequency.value = tone;
    gain.gain.setValueAtTime(0.0001, at);
    gain.gain.linearRampToValueAtTime(level, at + 0.05);
    gain.gain.exponentialRampToValueAtTime(0.0001, at + length);
    osc.connect(filter).connect(gain).connect(this.master);
    osc.start(at);
    osc.stop(at + length + 0.02);
  }

  private open(): void {
    if (this.ctx) return;
    const ctx = (this.ctx = new AudioContext());
    this.master = ctx.createGain();
    this.master.gain.value = this.muted() ? 0 : 1;
    this.master.connect(ctx.destination);
    this.music = ctx.createGain();
    this.music.gain.value = 0.5;
    this.music.connect(this.master);
    // Eco de monte: ruido que se apaga
    const size = ctx.sampleRate * 2.4;
    const room = ctx.createBuffer(2, size, ctx.sampleRate);
    for (let c = 0; c < 2; c++) {
      const data = room.getChannelData(c);
      for (let i = 0; i < size; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / size) ** 3;
    }
    this.echo = ctx.createConvolver();
    this.echo.buffer = room;
    const wet = ctx.createGain();
    wet.gain.value = 0.35;
    this.music.connect(this.echo).connect(wet).connect(this.master);
    this.bar = 0;
    this.next = ctx.currentTime + 0.3;
  }

  /** Deja escritos los compases que empiezan enseguida */
  private schedule(): void {
    const { ctx } = this;
    if (!ctx || ctx.state !== 'running') return;
    // Tras un parón largo no se recupera lo perdido de golpe
    if (this.next < ctx.currentTime) this.next = ctx.currentTime + 0.05;
    while (this.next < ctx.currentTime + 0.4) {
      const [chord, melody] = SONG[this.bar % SONG.length];
      const beat = 60 / (this.party ? 400 : 250);
      this.pad(chord, this.next, beat * 6);
      HARP.forEach((n, i) => {
        if (!this.party && !melody.length && i % 2) return;
        this.pluck(chord[n] + (i ? 12 : 0), this.next + i * beat, i % 3 ? 0.07 : 0.15);
      });
      let at = this.next;
      for (const [note, beats] of melody) {
        this.bell(note, at, 0.5 + beats * beat * 0.9, this.party ? 0.15 : 0.11, this.music);
        at += beats * beat;
      }
      this.next += beat * 6;
      this.bar++;
    }
  }

  private voice(type: OscillatorType, note: number, at: number, attack: number, length: number, level: number, out: AudioNode): void {
    const ctx = this.ctx!;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.value = hertz(note);
    gain.gain.setValueAtTime(0.0001, at);
    gain.gain.linearRampToValueAtTime(level, at + attack);
    gain.gain.exponentialRampToValueAtTime(0.0001, at + length);
    osc.connect(gain).connect(out);
    osc.start(at);
    osc.stop(at + length + 0.02);
  }

  /** Campanilla: fundamental y un armónico agudo que se apaga antes */
  private bell(note: number, at: number, length: number, level: number, out: AudioNode): void {
    this.voice('sine', note, at, 0.006, length, level, out);
    this.voice('sine', note + 24, at, 0.004, length * 0.35, level * 0.25, out);
  }

  private pluck(note: number, at: number, level: number): void {
    this.voice('triangle', note, at, 0.008, 1.1, level, this.music);
  }

  private pad(chord: number[], at: number, length: number): void {
    for (const note of chord.slice(1)) this.voice('sine', note, at, length * 0.45, length * 1.25, 0.05, this.music);
  }

  private splash(at: number, length: number, tone: number, level: number): void {
    const ctx = this.ctx!;
    const size = Math.round(ctx.sampleRate * length);
    const noise = ctx.createBuffer(1, size, ctx.sampleRate);
    const data = noise.getChannelData(0);
    for (let i = 0; i < size; i++) data[i] = (Math.random() * 2 - 1) * Math.sin((i / size) * Math.PI) * (1 - i / size);
    const source = ctx.createBufferSource();
    source.buffer = noise;
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = tone;
    const gain = ctx.createGain();
    gain.gain.value = level * 2;
    source.connect(filter).connect(gain).connect(this.master);
    source.start(at);
  }
}
