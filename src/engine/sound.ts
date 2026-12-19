// Procedural Web Audio API synthesizer — zero external audio assets.
// Unlocks strictly after the first user gesture, respects mute & reduced-motion preferences.

class SoundFX {
  private ctx: AudioContext | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private unlocked = false;
  public enabled = true;
  public animationsEnabled = true;

  // Continuous engine & rain beds
  private engineOsc: OscillatorNode | null = null;
  private engineSubOsc: OscillatorNode | null = null;
  private engineNoise: AudioBufferSourceNode | null = null;
  private engineFilter: BiquadFilterNode | null = null;
  private engineGain: GainNode | null = null;
  private engineActive = false;

  private rainSource: AudioBufferSourceNode | null = null;
  private rainGain: GainNode | null = null;
  private rainActive = false;

  constructor() {
    if (typeof window !== 'undefined') {
      const unlock = () => {
        this.unlocked = true;
        if (this.ctx && this.ctx.state === 'suspended') {
          this.ctx.resume().catch(() => {});
        }
        window.removeEventListener('pointerdown', unlock);
        window.removeEventListener('keydown', unlock);
      };
      window.addEventListener('pointerdown', unlock, { passive: true });
      window.addEventListener('keydown', unlock, { passive: true });
    }
  }

  private ensureCtx(): AudioContext | null {
    if (!this.enabled || !this.unlocked) return null;
    if (typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AC =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AC) return null;
      this.ctx = new AC();
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  private getNoiseBuffer(ctx: AudioContext): AudioBuffer {
    if (this.noiseBuffer && this.noiseBuffer.sampleRate === ctx.sampleRate) {
      return this.noiseBuffer;
    }
    const len = ctx.sampleRate * 2;
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    this.noiseBuffer = buf;
    return buf;
  }

  public setEnabled(enabled: boolean) {
    this.enabled = enabled;
    if (!enabled) {
      this.stopEngine();
      this.stopRain();
    }
  }

  public tone(freq: number, duration = 0.08, type: OscillatorType = 'sine', volume = 0.05) {
    const ctx = this.ensureCtx();
    if (!ctx) return;
    try {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, ctx.currentTime);
      gain.gain.setValueAtTime(volume, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + duration);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start();
      osc.stop(ctx.currentTime + duration);
    } catch {
      // ignore audio errors
    }
  }

  // ---- Engine loop (filtered noise + dual oscillator with RPM modulation) ----
  public startEngine(initialRpm = 0.45) {
    if (!this.enabled || !this.unlocked || this.engineActive) return;
    const ctx = this.ensureCtx();
    if (!ctx) return;
    try {
      const now = ctx.currentTime;
      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.linearRampToValueAtTime(this.animationsEnabled ? 0.028 : 0.018, now + 0.35);

      const filter = ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.Q.setValueAtTime(2.6, now);

      const osc = ctx.createOscillator();
      osc.type = 'sawtooth';

      const subOsc = ctx.createOscillator();
      subOsc.type = 'triangle';

      const noise = ctx.createBufferSource();
      noise.buffer = this.getNoiseBuffer(ctx);
      noise.loop = true;

      const noiseGain = ctx.createGain();
      noiseGain.gain.setValueAtTime(0.18, now);

      osc.connect(filter);
      subOsc.connect(filter);
      noise.connect(noiseGain);
      noiseGain.connect(filter);
      filter.connect(gain);
      gain.connect(ctx.destination);

      this.engineOsc = osc;
      this.engineSubOsc = subOsc;
      this.engineNoise = noise;
      this.engineFilter = filter;
      this.engineGain = gain;
      this.engineActive = true;

      this.setEngineRpm(initialRpm, 0.2);

      osc.start(now);
      subOsc.start(now);
      noise.start(now);
    } catch {
      this.engineActive = false;
    }
  }

  // rpmNorm: 0 (pit limiter) -> 1 (high-speed straight / overtake)
  public setEngineRpm(rpmNorm: number, glideSec = 0.35) {
    if (!this.engineActive || !this.ctx || !this.engineOsc || !this.engineSubOsc || !this.engineFilter) return;
    const clamped = Math.max(0.15, Math.min(1.05, rpmNorm));
    const now = this.ctx.currentTime;
    const baseFreq = 72 + clamped * 165;
    const filterFreq = 260 + clamped * 760;
    try {
      this.engineOsc.frequency.setTargetAtTime(baseFreq, now, glideSec * 0.35);
      this.engineSubOsc.frequency.setTargetAtTime(baseFreq * 0.5, now, glideSec * 0.35);
      this.engineFilter.frequency.setTargetAtTime(filterFreq, now, glideSec * 0.35);
    } catch {
      // ignore scheduling issues
    }
  }

  public revBurst(targetRpm = 0.96, durationSec = 0.45) {
    if (!this.enabled || !this.unlocked) return;
    if (!this.engineActive) {
      this.startEngine(0.45);
    }
    this.setEngineRpm(targetRpm, 0.14);
    setTimeout(() => {
      if (this.engineActive) this.setEngineRpm(0.58, 0.4);
    }, durationSec * 1000);
  }

  public stopEngine() {
    if (!this.engineActive) return;
    try {
      const ctx = this.ctx;
      const now = ctx?.currentTime ?? 0;
      if (this.engineGain && ctx) {
        this.engineGain.gain.cancelScheduledValues(now);
        this.engineGain.gain.setTargetAtTime(0.0001, now, 0.08);
      }
      const osc = this.engineOsc;
      const sub = this.engineSubOsc;
      const noise = this.engineNoise;
      setTimeout(() => {
        try {
          osc?.stop();
          sub?.stop();
          noise?.stop();
          osc?.disconnect();
          sub?.disconnect();
          noise?.disconnect();
        } catch {
          // ignore already stopped
        }
      }, 220);
    } catch {
      // ignore
    }
    this.engineOsc = null;
    this.engineSubOsc = null;
    this.engineNoise = null;
    this.engineFilter = null;
    this.engineGain = null;
    this.engineActive = false;
  }

  // ---- Soft rain bed ----
  public setRain(active: boolean, heavy = false) {
    if (!active || !this.enabled || !this.unlocked) {
      this.stopRain();
      return;
    }
    const ctx = this.ensureCtx();
    if (!ctx) return;
    const targetVol = heavy ? 0.036 : 0.019;
    if (this.rainActive && this.rainGain) {
      try {
        this.rainGain.gain.setTargetAtTime(targetVol, ctx.currentTime, 0.4);
      } catch {
        // ignore
      }
      return;
    }
    try {
      const now = ctx.currentTime;
      const src = ctx.createBufferSource();
      src.buffer = this.getNoiseBuffer(ctx);
      src.loop = true;

      const filter = ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(1650, now);
      filter.Q.setValueAtTime(0.7, now);

      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.linearRampToValueAtTime(targetVol, now + 0.5);

      src.connect(filter);
      filter.connect(gain);
      gain.connect(ctx.destination);
      src.start(now);

      this.rainSource = src;
      this.rainGain = gain;
      this.rainActive = true;
    } catch {
      this.rainActive = false;
    }
  }

  public stopRain() {
    if (!this.rainActive) return;
    const src = this.rainSource;
    const gain = this.rainGain;
    try {
      if (gain && this.ctx) {
        gain.gain.setTargetAtTime(0.0001, this.ctx.currentTime, 0.15);
      }
      setTimeout(() => {
        try {
          src?.stop();
          src?.disconnect();
        } catch {
          // ignore
        }
      }, 300);
    } catch {
      // ignore
    }
    this.rainSource = null;
    this.rainGain = null;
    this.rainActive = false;
  }

  // ---- Short radio static chirp before engineer messages ----
  public radioStatic() {
    const ctx = this.ensureCtx();
    if (!ctx) return;
    try {
      const now = ctx.currentTime;
      const src = ctx.createBufferSource();
      src.buffer = this.getNoiseBuffer(ctx);

      const filter = ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(2400, now);
      filter.Q.setValueAtTime(3.2, now);

      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.linearRampToValueAtTime(0.045, now + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.0008, now + 0.13);

      src.connect(filter);
      filter.connect(gain);
      gain.connect(ctx.destination);
      src.start(now);
      src.stop(now + 0.14);

      this.tone(1180, 0.055, 'sine', 0.025);
    } catch {
      // ignore
    }
  }

  // ---- Crowd cheer noise for race start, podium & victory ----
  public crowdCheer(durationSec = 1.6, intensity = 1) {
    const ctx = this.ensureCtx();
    if (!ctx) return;
    try {
      const now = ctx.currentTime;
      const src = ctx.createBufferSource();
      src.buffer = this.getNoiseBuffer(ctx);
      src.loop = true;

      const filter = ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(680, now);
      filter.frequency.linearRampToValueAtTime(980, now + durationSec * 0.45);
      filter.frequency.linearRampToValueAtTime(620, now + durationSec);
      filter.Q.setValueAtTime(1.1, now);

      const peak = Math.min(0.065, 0.042 * intensity);
      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.linearRampToValueAtTime(peak, now + 0.25);
      gain.gain.exponentialRampToValueAtTime(0.0008, now + durationSec);

      src.connect(filter);
      filter.connect(gain);
      gain.connect(ctx.destination);
      src.start(now);
      src.stop(now + durationSec + 0.05);
    } catch {
      // ignore
    }
  }

  // ---- Synthesized pneumatic wheel-gun bursts for pit stops ----
  public pitGun() {
    const ctx = this.ensureCtx();
    if (!ctx) return;
    const bursts = [0, 0.19, 0.38, 0.56];
    bursts.forEach((delay) => {
      try {
        const now = ctx.currentTime + delay;
        const osc = ctx.createOscillator();
        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(220, now);
        osc.frequency.exponentialRampToValueAtTime(590, now + 0.05);
        osc.frequency.exponentialRampToValueAtTime(340, now + 0.12);

        const filter = ctx.createBiquadFilter();
        filter.type = 'bandpass';
        filter.frequency.setValueAtTime(1250, now);
        filter.Q.setValueAtTime(2.0, now);

        const gain = ctx.createGain();
        gain.gain.setValueAtTime(0.0001, now);
        gain.gain.linearRampToValueAtTime(0.048, now + 0.015);
        gain.gain.exponentialRampToValueAtTime(0.0008, now + 0.13);

        osc.connect(filter);
        filter.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now);
        osc.stop(now + 0.14);
      } catch {
        // ignore
      }
    });
  }

  public lightBeep() {
    this.tone(440, 0.12, 'triangle', 0.06);
  }

  public lightsOut() {
    this.tone(880, 0.22, 'sawtooth', 0.065);
    this.crowdCheer(1.25, 0.75);
    this.revBurst(0.95, 0.8);
  }

  public overtake() {
    this.revBurst(0.98, 0.45);
    this.tone(740, 0.09, 'triangle', 0.032);
  }

  public click() {
    this.tone(620, 0.04, 'sine', 0.035);
  }

  public achievement() {
    this.tone(523.25, 0.1, 'triangle', 0.055);
    setTimeout(() => this.tone(659.25, 0.1, 'triangle', 0.055), 80);
    setTimeout(() => this.tone(783.99, 0.18, 'triangle', 0.06), 160);
    this.crowdCheer(1.8, 1.0);
  }

  public alert() {
    this.radioStatic();
    setTimeout(() => this.tone(330, 0.11, 'triangle', 0.045), 90);
  }

  public stopAllAmbient() {
    this.stopEngine();
    this.stopRain();
  }

  public vibrate(pattern: number | number[] = 25) {
    if (!this.enabled || !this.animationsEnabled) return;
    if (typeof window === 'undefined' || typeof navigator === 'undefined') return;
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches) return;
    if (typeof navigator.vibrate === 'function') {
      try {
        navigator.vibrate(pattern);
      } catch {
        // ignore vibration errors on unsupported browsers
      }
    }
  }
}

export const soundFX = new SoundFX();
