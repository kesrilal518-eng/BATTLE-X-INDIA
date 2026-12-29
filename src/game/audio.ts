export class Sfx {
  private ctx: AudioContext | null = null;
  private noise: AudioBuffer | null = null;
  volume = 0.7;
  private rumble: OscillatorNode | null = null;
  private rumbleGain: GainNode | null = null;

  unlock() {
    if (this.ctx) {
      if (this.ctx.state === "suspended") void this.ctx.resume();
      return;
    }
    const AC = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    this.ctx = new AC();
    const n = this.ctx.createBuffer(1, this.ctx.sampleRate * 0.4, this.ctx.sampleRate);
    const data = n.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    this.noise = n;
  }

  private burst(freq: number, dur: number, type: OscillatorType, gain: number) {
    if (!this.ctx || this.volume <= 0) return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t);
    osc.frequency.exponentialRampToValueAtTime(Math.max(40, freq * 0.5), t + dur);
    g.gain.setValueAtTime(gain * this.volume, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    osc.connect(g);
    g.connect(this.ctx.destination);
    osc.start(t);
    osc.stop(t + dur + 0.02);
  }

  private noiseHit(dur: number, gain: number, rate = 1) {
    if (!this.ctx || !this.noise || this.volume <= 0) return;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noise;
    src.playbackRate.value = rate;
    const filter = this.ctx.createBiquadFilter();
    filter.type = "bandpass";
    filter.frequency.value = 900 * rate;
    const g = this.ctx.createGain();
    const t = this.ctx.currentTime;
    g.gain.setValueAtTime(gain * this.volume, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    src.connect(filter);
    filter.connect(g);
    g.connect(this.ctx.destination);
    src.start(t);
    src.stop(t + dur + 0.02);
  }

  shot(kind: string) {
    if (kind === "shotgun") {
      this.noiseHit(0.18, 0.45, 0.55);
      this.burst(140, 0.12, "triangle", 0.2);
    } else if (kind === "sniper") {
      this.noiseHit(0.16, 0.4, 0.4);
      this.burst(90, 0.2, "sawtooth", 0.12);
    } else if (kind === "smg") {
      this.noiseHit(0.05, 0.18, 1.6);
    } else {
      this.noiseHit(0.07, 0.28, 1.1);
      this.burst(180, 0.06, "square", 0.05);
    }
  }

  hit() {
    this.burst(880, 0.05, "square", 0.08);
  }

  hurt() {
    this.burst(140, 0.18, "sawtooth", 0.12);
  }

  pickup() {
    this.burst(520, 0.08, "triangle", 0.08);
    this.burst(740, 0.1, "sine", 0.06);
  }

  win() {
    this.burst(523, 0.15, "triangle", 0.12);
    setTimeout(() => this.burst(659, 0.18, "triangle", 0.12), 120);
    setTimeout(() => this.burst(784, 0.28, "triangle", 0.12), 240);
  }

  plane(on: boolean) {
    if (!this.ctx || this.volume <= 0) return;
    if (on && !this.rumble) {
      this.rumble = this.ctx.createOscillator();
      this.rumble.type = "sawtooth";
      this.rumble.frequency.value = 62;
      this.rumbleGain = this.ctx.createGain();
      this.rumbleGain.gain.value = 0.015 * this.volume;
      this.rumble.connect(this.rumbleGain);
      this.rumbleGain.connect(this.ctx.destination);
      this.rumble.start();
    } else if (!on && this.rumble) {
      this.rumble.stop();
      this.rumble.disconnect();
      this.rumble = null;
      this.rumbleGain = null;
    }
  }
}
