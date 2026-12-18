// Gentle procedural Web Audio API feedback (respects user mute setting)

class SoundFX {
  private ctx: AudioContext | null = null;
  public enabled = false;

  private ensureCtx(): AudioContext | null {
    if (!this.enabled) return null;
    if (typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AC = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (AC) this.ctx = new AC();
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  public tone(freq: number, duration = 0.08, type: OscillatorType = 'sine', volume = 0.06) {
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

  public lightBeep() {
    this.tone(440, 0.12, 'triangle', 0.07);
  }

  public lightsOut() {
    this.tone(880, 0.22, 'sawtooth', 0.08);
  }

  public click() {
    this.tone(620, 0.04, 'sine', 0.04);
  }

  public achievement() {
    this.tone(523.25, 0.1, 'triangle', 0.06);
    setTimeout(() => this.tone(659.25, 0.1, 'triangle', 0.06), 80);
    setTimeout(() => this.tone(783.99, 0.18, 'triangle', 0.07), 160);
  }

  public alert() {
    this.tone(330, 0.12, 'square', 0.05);
  }

  public vibrate(pattern: number | number[] = 25) {
    if (!this.enabled) return;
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
