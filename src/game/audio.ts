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
    this.tone(240, 560, 0.12, 'sine', 0.08);
  }

  playBoing() {
    this.tone(180, 740, 0.18, 'sine', 0.11);
    this.tone(360, 920, 0.16, 'triangle', 0.09, 0.07);
  }

  playGrab() {
    this.tone(280, 520, 0.08, 'triangle', 0.1);
    this.tone(520, 780, 0.09, 'triangle', 0.09, 0.05);
  }

  playYeet() {
    this.tone(620, 190, 0.18, 'sawtooth', 0.07);
    this.tone(420, 880, 0.12, 'sine', 0.06, 0.04);
  }

  playGnomeScream() {
    this.tone(680, 1280, 0.12, 'triangle', 0.09);
    this.tone(1280, 520, 0.24, 'sine', 0.08, 0.1);
  }

  playHorn() {
    this.tone(392, 392, 0.12, 'sawtooth', 0.07);
    this.tone(523, 523, 0.12, 'sawtooth', 0.07, 0.12);
    this.tone(659, 784, 0.28, 'sawtooth', 0.08, 0.24);
  }

  playAlarm() {
    this.tone(660, 880, 0.14, 'square', 0.06);
    this.tone(880, 660, 0.14, 'square', 0.06, 0.14);
    this.tone(660, 920, 0.16, 'square', 0.06, 0.28);
  }

  playGiantMode() {
    this.tone(140, 320, 0.18, 'sawtooth', 0.09);
    this.tone(220, 520, 0.22, 'triangle', 0.1, 0.14);
    this.tone(330, 780, 0.26, 'sine', 0.1, 0.28);
  }

  playClatter() {
    this.tone(210, 95, 0.08, 'square', 0.055);
    this.tone(340, 150, 0.07, 'triangle', 0.055, 0.04);
  }

  playCombo(combo: number) {
    const base = 360 + Math.min(combo, 10) * 65;
    this.tone(base, base * 1.35, 0.11, 'triangle', 0.085);
  }

  playScore() {
    this.tone(523, 659, 0.1, 'triangle', 0.1);
    this.tone(659, 784, 0.1, 'triangle', 0.1, 0.07);
    this.tone(784, 1046, 0.22, 'sine', 0.11, 0.14);
    this.tone(1046, 1318, 0.22, 'triangle', 0.09, 0.22);
  }

  playBonk() {
    this.tone(220, 70, 0.2, 'sawtooth', 0.11);
    this.tone(480, 170, 0.24, 'sine', 0.09, 0.05);
  }

  playCustomDrop() {
    this.tone(220, 880, 0.35, 'sine', 0.09);
    this.tone(440, 1174, 0.28, 'triangle', 0.08, 0.14);
    this.tone(140, 55, 0.22, 'square', 0.09, 0.36);
  }

  playSwap() {
    this.tone(392, 587, 0.12, 'triangle', 0.08);
    this.tone(587, 784, 0.16, 'sine', 0.09, 0.09);
  }

  playSmackWhistle() {
    this.tone(1100, 260, 0.55, 'sine', 0.09);
  }

  playSlipperSlam() {
    this.tone(130, 38, 0.28, 'sawtooth', 0.14);
    this.tone(95, 32, 0.32, 'square', 0.11, 0.03);
  }

  playPanClang() {
    // Classic cast-iron frying pan BONK-CLANG!
    this.tone(860, 620, 0.42, 'triangle', 0.13);
    this.tone(1310, 980, 0.36, 'sine', 0.1, 0.01);
    this.tone(495, 370, 0.48, 'square', 0.07, 0.015);
    this.tone(160, 52, 0.2, 'sawtooth', 0.11);
  }

  playSwatterSnap() {
    // Lightning-fast whip-crack slap!
    this.tone(1650, 220, 0.1, 'sawtooth', 0.12);
    this.tone(920, 140, 0.14, 'square', 0.09, 0.02);
    this.tone(420, 820, 0.12, 'triangle', 0.07, 0.05);
  }

  playMalletSqueak() {
    // Carnival rubber squeaky hammer: THUD + double SQUEAK!
    this.tone(165, 58, 0.22, 'sawtooth', 0.12);
    this.tone(920, 1520, 0.09, 'sine', 0.11, 0.02);
    this.tone(1480, 820, 0.11, 'sine', 0.1, 0.11);
    this.tone(340, 690, 0.16, 'triangle', 0.08, 0.16);
  }

  playPancakePop() {
    this.tone(220, 740, 0.14, 'sine', 0.09);
    this.tone(420, 880, 0.12, 'triangle', 0.07, 0.06);
  }

  playPosterStamp() {
    this.tone(160, 65, 0.16, 'square', 0.1);
    this.tone(523, 784, 0.18, 'triangle', 0.08, 0.1);
    this.tone(784, 1046, 0.24, 'sine', 0.09, 0.2);
  }

  playMissionComplete() {
    this.tone(587, 587, 0.09, 'triangle', 0.1);
    this.tone(740, 740, 0.09, 'triangle', 0.1, 0.08);
    this.tone(880, 1174, 0.24, 'sine', 0.11, 0.16);
  }

  playContractJackpot() {
    const notes = [523, 659, 784, 1046, 1318];
    notes.forEach((n, idx) => {
      this.tone(n, n * 1.02, idx === notes.length - 1 ? 0.34 : 0.12, 'triangle', 0.11, idx * 0.085);
    });
  }
}

export const audio = new HeistAudio();
