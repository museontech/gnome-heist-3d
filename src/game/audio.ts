class HeistAudio {
  private ctx: AudioContext | null = null;
  public muted = false;

  private ensure(): AudioContext | null {
    if (this.muted) return null;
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

  private tone(
    f1: number,
    f2: number,
    dur: number,
    type: OscillatorType = 'triangle',
    vol = 0.08,
    delay = 0
  ) {
    const ctx = this.ensure();
    if (!ctx) return;
    const now = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(f1, now);
    osc.frequency.exponentialRampToValueAtTime(Math.max(40, f2), now + dur);
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(vol, now + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0008, now + dur);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + dur + 0.02);
  }

  playJump() {
    this.tone(240, 520, 0.12, 'sine', 0.07);
  }

  playGrab() {
    this.tone(280, 480, 0.09, 'triangle', 0.09);
    this.tone(480, 680, 0.1, 'triangle', 0.08, 0.06);
  }

  playYeet() {
    this.tone(540, 210, 0.16, 'sawtooth', 0.06);
  }

  playClatter() {
    this.tone(190, 95, 0.08, 'square', 0.05);
    this.tone(310, 150, 0.07, 'triangle', 0.05, 0.04);
  }

  playScore() {
    this.tone(523, 659, 0.11, 'triangle', 0.09);
    this.tone(659, 784, 0.11, 'triangle', 0.09, 0.08);
    this.tone(784, 1046, 0.22, 'sine', 0.1, 0.16);
  }

  playBonk() {
    this.tone(220, 75, 0.2, 'sawtooth', 0.1);
    this.tone(460, 180, 0.24, 'sine', 0.08, 0.05);
  }

  playMeshyDrop() {
    this.tone(220, 880, 0.35, 'sine', 0.08);
    this.tone(440, 1174, 0.28, 'triangle', 0.07, 0.14);
    this.tone(140, 55, 0.22, 'square', 0.08, 0.36);
  }

  playSwap() {
    this.tone(392, 587, 0.12, 'triangle', 0.08);
    this.tone(587, 784, 0.16, 'sine', 0.09, 0.09);
  }
}

export const audio = new HeistAudio();
