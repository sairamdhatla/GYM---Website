/**
 * Procedural Web Audio synthesizer for Orugallu's Gym.
 * Produces a quiet 5 AM industrial room tone and realistic metallic iron clinks
 * entirely in code (zero audio files, zero network calls).
 * Off by default until the visitor toggles the sound button.
 */

export class GymAudio {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private droneGain: GainNode | null = null;
  private enabled = false;
  private initialized = false;

  public isEnabled(): boolean {
    return this.enabled;
  }

  public async setEnabled(next: boolean): Promise<boolean> {
    if (next) {
      if (!this.initialized) {
        this.init();
      }
      if (this.ctx && this.ctx.state === "suspended") {
        await this.ctx.resume().catch(() => undefined);
      }
      this.enabled = true;
      if (this.ctx && this.masterGain) {
        const now = this.ctx.currentTime;
        this.masterGain.gain.cancelScheduledValues(now);
        this.masterGain.gain.setTargetAtTime(0.45, now, 0.22);
      }
      this.playClink(0.75);
    } else {
      this.enabled = false;
      if (this.ctx && this.masterGain) {
        const now = this.ctx.currentTime;
        this.masterGain.gain.cancelScheduledValues(now);
        this.masterGain.gain.setTargetAtTime(0.0, now, 0.14);
      }
    }
    return this.enabled;
  }

  private init(): void {
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;

    try {
      const ctx = new AudioCtx();
      this.ctx = ctx;

      const master = ctx.createGain();
      master.gain.value = 0;
      master.connect(ctx.destination);
      this.masterGain = master;

      // Subtle 5 AM low room tone: filtered brown-ish noise + deep 54 Hz transformer hum
      const drone = ctx.createGain();
      drone.gain.value = 0.22;
      drone.connect(master);
      this.droneGain = drone;

      const humOsc = ctx.createOscillator();
      humOsc.type = "sine";
      humOsc.frequency.value = 54;
      const humGain = ctx.createGain();
      humGain.gain.value = 0.16;
      humOsc.connect(humGain);
      humGain.connect(drone);
      humOsc.start();

      // Subtle harmonic fifth
      const fifthOsc = ctx.createOscillator();
      fifthOsc.type = "triangle";
      fifthOsc.frequency.value = 81;
      const fifthFilter = ctx.createBiquadFilter();
      fifthFilter.type = "lowpass";
      fifthFilter.frequency.value = 140;
      const fifthGain = ctx.createGain();
      fifthGain.gain.value = 0.05;
      fifthOsc.connect(fifthFilter);
      fifthFilter.connect(fifthGain);
      fifthGain.connect(drone);
      fifthOsc.start();

      // Soft air-room noise bed
      const bufferSize = ctx.sampleRate * 2;
      const noiseBuffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
      const output = noiseBuffer.getChannelData(0);
      let lastOut = 0;
      for (let i = 0; i < bufferSize; i++) {
        const white = Math.random() * 2 - 1;
        output[i] = (lastOut + 0.02 * white) / 1.02;
        lastOut = output[i];
        output[i] *= 2.4;
      }
      const noiseSource = ctx.createBufferSource();
      noiseSource.buffer = noiseBuffer;
      noiseSource.loop = true;

      const noiseFilter = ctx.createBiquadFilter();
      noiseFilter.type = "bandpass";
      noiseFilter.frequency.value = 165;
      noiseFilter.Q.value = 0.7;

      const noiseGain = ctx.createGain();
      noiseGain.gain.value = 0.25;

      noiseSource.connect(noiseFilter);
      noiseFilter.connect(noiseGain);
      noiseGain.connect(drone);
      noiseSource.start();

      this.initialized = true;
    } catch {
      this.initialized = false;
    }
  }

  /** Synthesized cast-iron plate clink (inharmonic FM-like partials + crisp transient) */
  public playClink(strength = 1.0): void {
    if (!this.enabled || !this.ctx || !this.masterGain) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;
    const vol = Math.max(0.05, Math.min(1, strength)) * 0.22;

    // Inharmonic metal ring ratios mimicking machined iron sleeve & plate face
    const partials = [
      { freq: 412, gain: 0.45, decay: 0.36 },
      { freq: 928, gain: 0.32, decay: 0.28 },
      { freq: 1684, gain: 0.22, decay: 0.19 },
      { freq: 2740, gain: 0.14, decay: 0.11 },
    ];

    for (const p of partials) {
      const osc = ctx.createOscillator();
      osc.type = p.freq > 1500 ? "triangle" : "sine";
      osc.frequency.setValueAtTime(p.freq * (0.98 + Math.random() * 0.04), now);
      osc.frequency.exponentialRampToValueAtTime(p.freq * 0.96, now + p.decay);

      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, now);
      g.gain.linearRampToValueAtTime(vol * p.gain, now + 0.003);
      g.gain.exponentialRampToValueAtTime(0.0001, now + p.decay);

      osc.connect(g);
      g.connect(this.masterGain);
      osc.start(now);
      osc.stop(now + p.decay + 0.02);
    }

    // Short dull thud for iron mass
    const thud = ctx.createOscillator();
    thud.type = "sine";
    thud.frequency.setValueAtTime(118, now);
    thud.frequency.exponentialRampToValueAtTime(48, now + 0.14);
    const thudG = ctx.createGain();
    thudG.gain.setValueAtTime(0.0001, now);
    thudG.gain.linearRampToValueAtTime(vol * 0.8, now + 0.005);
    thudG.gain.exponentialRampToValueAtTime(0.0001, now + 0.18);
    thud.connect(thudG);
    thudG.connect(this.masterGain);
    thud.start(now);
    thud.stop(now + 0.2);
  }

  public dispose(): void {
    if (this.droneGain) this.droneGain.disconnect();
    if (this.masterGain) this.masterGain.disconnect();
    if (this.ctx) {
      void this.ctx.close().catch(() => undefined);
    }
    this.ctx = null;
    this.initialized = false;
  }
}
