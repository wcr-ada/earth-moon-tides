/**
 * Procedural deep-space ambient drone synthesizer using Web Audio API,
 * recreating the calm sci-fi harmonic atmosphere of the reference video.
 */
export class AmbientSynth {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private running = false;

  public toggle(): boolean {
    if (this.running) {
      this.stop();
      return false;
    }
    this.start();
    return true;
  }

  public start(): void {
    if (this.running) return;
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;

    this.ctx = new AudioCtx();
    const now = this.ctx.currentTime;

    const master = this.ctx.createGain();
    master.gain.setValueAtTime(0.0001, now);
    master.gain.exponentialRampToValueAtTime(0.14, now + 1.4);

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(420, now);
    filter.Q.setValueAtTime(1.8, now);

    filter.connect(master);
    master.connect(this.ctx.destination);

    // Subtle LFO modulating the lowpass filter for breathing cosmic movement
    const lfo = this.ctx.createOscillator();
    const lfoGain = this.ctx.createGain();
    lfo.frequency.setValueAtTime(0.11, now);
    lfoGain.gain.setValueAtTime(160, now);
    lfo.connect(lfoGain);
    lfoGain.connect(filter.frequency);
    lfo.start(now);

    // Layered harmonic drone (D2, A2, D3, F#3)
    const freqs = [73.42, 110.0, 146.83, 220.0];
    const gains = [0.42, 0.28, 0.18, 0.08];

    freqs.forEach((f, idx) => {
      if (!this.ctx) return;
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = idx % 2 === 0 ? 'sine' : 'triangle';
      osc.frequency.setValueAtTime(f, now);
      osc.detune.setValueAtTime((idx - 1.5) * 4.5, now);
      g.gain.setValueAtTime(gains[idx], now);
      osc.connect(g);
      g.connect(filter);
      osc.start(now);
    });

    this.masterGain = master;
    this.running = true;
  }

  public stop(): void {
    if (!this.running || !this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    this.masterGain.gain.cancelScheduledValues(now);
    this.masterGain.gain.setValueAtTime(Math.max(0.0001, this.masterGain.gain.value), now);
    this.masterGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.4);
    const ctxRef = this.ctx;
    setTimeout(() => {
      ctxRef.close().catch(() => {});
    }, 450);
    this.ctx = null;
    this.masterGain = null;
    this.running = false;
  }
}
