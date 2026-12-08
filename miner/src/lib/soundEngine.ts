/**
 * Every sound in MINER, synthesised with the Web Audio API: no audio files.
 * The AudioContext is created on the first user gesture (browsers require it).
 */

type Wave = OscillatorType;

class SoundEngine {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private noise: AudioBuffer | null = null;
  private lastHover = 0;
  muted = false;

  /** Call from a click/key handler; safe to call repeatedly. */
  unlock(): void {
    if (typeof window === "undefined") return;
    if (!this.ctx) {
      const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AC) return;
      this.ctx = new AC();
      this.master = this.ctx.createGain();
      this.master.gain.value = this.muted ? 0 : 0.7;
      // a gentle limiter so stacked sounds never clip
      const comp = this.ctx.createDynamicsCompressor();
      comp.threshold.value = -10;
      comp.ratio.value = 6;
      this.master.connect(comp).connect(this.ctx.destination);
      const len = this.ctx.sampleRate;
      this.noise = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
      const d = this.noise.getChannelData(0);
      for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    }
    if (this.ctx.state === "suspended") void this.ctx.resume();
  }

  setMuted(m: boolean): void {
    this.muted = m;
    if (this.master && this.ctx) this.master.gain.setTargetAtTime(m ? 0 : 0.7, this.ctx.currentTime, 0.02);
  }

  private ready(): AudioContext | null {
    if (this.muted || !this.ctx || !this.master) return null;
    return this.ctx;
  }

  private tone(freq: number, dur: number, opts: { type?: Wave; gain?: number; delay?: number; slideTo?: number; attack?: number } = {}): void {
    const c = this.ready();
    if (!c || !this.master) return;
    const t = c.currentTime + (opts.delay ?? 0);
    const o = c.createOscillator();
    const g = c.createGain();
    o.type = opts.type ?? "sine";
    o.frequency.setValueAtTime(freq, t);
    if (opts.slideTo) o.frequency.exponentialRampToValueAtTime(opts.slideTo, t + dur);
    const peak = opts.gain ?? 0.2;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(peak, t + (opts.attack ?? 0.008));
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(this.master);
    o.start(t);
    o.stop(t + dur + 0.05);
  }

  private burst(dur: number, opts: { freq?: number; q?: number; type?: BiquadFilterType; gain?: number; delay?: number } = {}): void {
    const c = this.ready();
    if (!c || !this.master || !this.noise) return;
    const t = c.currentTime + (opts.delay ?? 0);
    const s = c.createBufferSource();
    s.buffer = this.noise;
    const f = c.createBiquadFilter();
    f.type = opts.type ?? "bandpass";
    f.frequency.value = opts.freq ?? 2000;
    f.Q.value = opts.q ?? 1;
    const g = c.createGain();
    g.gain.setValueAtTime(opts.gain ?? 0.3, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(f).connect(g).connect(this.master);
    s.start(t, Math.random() * 0.5);
    s.stop(t + dur + 0.05);
  }

  /** A soft tick as the pointer moves over a tile (throttled). */
  hover(): void {
    const now = performance.now();
    if (now - this.lastHover < 45) return;
    this.lastHover = now;
    this.burst(0.03, { freq: 5200, q: 6, gain: 0.05 });
  }

  /** The flip as a tile turns over. */
  flip(): void {
    this.burst(0.07, { freq: 1600, q: 0.8, gain: 0.12 });
  }

  /** A crisp gem chime that climbs in pitch stage by stage: tension builds as you go deeper. */
  gem(stage: number): void {
    const base = 440 * Math.pow(2, (Math.min(stage, 30) - 1) / 12); // one semitone per stage, A4 to ~D#7
    this.tone(base, 0.35, { type: "triangle", gain: 0.22 });
    this.tone(base * 1.5, 0.3, { type: "sine", gain: 0.12, delay: 0.04 });
    this.tone(base * 2, 0.45, { type: "sine", gain: 0.08, delay: 0.08 });
    this.burst(0.06, { freq: 7000, q: 4, gain: 0.06 });
  }

  /** The heartbeat under the deep stages (15+). */
  heartbeat(intensity: number): void {
    const g = 0.18 + 0.22 * intensity;
    this.tone(62, 0.16, { type: "sine", gain: g, slideTo: 40 });
    this.tone(58, 0.14, { type: "sine", gain: g * 0.7, slideTo: 38, delay: 0.19 });
  }

  /** A deep boom with a crackle of debris. */
  explosion(): void {
    this.tone(90, 1.1, { type: "sine", gain: 0.9, slideTo: 28, attack: 0.004 });
    this.tone(160, 0.5, { type: "square", gain: 0.12, slideTo: 40, attack: 0.002 });
    this.burst(0.9, { type: "lowpass", freq: 900, q: 0.7, gain: 0.8 });
    this.burst(0.5, { freq: 3200, q: 0.5, gain: 0.25, delay: 0.05 });
    for (let i = 0; i < 6; i++) this.burst(0.05, { freq: 2500 + Math.random() * 3000, q: 3, gain: 0.1, delay: 0.25 + Math.random() * 0.6 });
  }

  /** A short cash-register blip when Nuggets land. */
  coin(): void {
    this.tone(1318, 0.08, { type: "square", gain: 0.05 });
    this.tone(1760, 0.14, { type: "square", gain: 0.05, delay: 0.06 });
  }

  /** The 30/30 fanfare: a rising arpeggio and a held chord. */
  fanfare(): void {
    const notes = [523.25, 659.25, 783.99, 1046.5, 783.99, 1046.5, 1318.5, 1567.98];
    notes.forEach((f, i) => this.tone(f, 0.22, { type: "square", gain: 0.09, delay: i * 0.11 }));
    [1046.5, 1318.5, 1567.98, 2093].forEach((f) => this.tone(f, 1.4, { type: "triangle", gain: 0.1, delay: notes.length * 0.11 }));
    this.burst(1.2, { freq: 8000, q: 0.5, gain: 0.05, delay: notes.length * 0.11 });
  }

  /** A UI click for buttons and purchases. */
  click(): void {
    this.tone(880, 0.06, { type: "triangle", gain: 0.08 });
  }
}

export const sound = new SoundEngine();
