// ─── Web Audio API Procedural Sound Synthesizer ─────────────────────────────
// Synthesizes pleasant acoustic chimes and game fanfare with zero external audio assets.
// 100% client-side, zero latency, strictly adheres to user interaction policies.

class FrameSoundEngine {
  private ctx: AudioContext | null = null;
  private muted: boolean = false;

  constructor() {
    if (typeof window !== "undefined") {
      try {
        const saved = localStorage.getItem("study2earn-frame-audio");
        if (saved !== null) {
          this.muted = saved === "false";
        }
      } catch {
        // localStorage unavailable
      }
    }
  }

  private initContext(): AudioContext | null {
    if (this.muted || typeof window === "undefined") return null;
    try {
      if (!this.ctx) {
        const AudioCtx =
          window.AudioContext ||
          (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
        if (AudioCtx) this.ctx = new AudioCtx();
      }
      if (this.ctx && this.ctx.state === "suspended") {
        void this.ctx.resume();
      }
      return this.ctx;
    } catch {
      return null;
    }
  }

  public isMuted(): boolean {
    return this.muted;
  }

  public toggleMute(): boolean {
    this.muted = !this.muted;
    if (typeof window !== "undefined") {
      try {
        localStorage.setItem("study2earn-frame-audio", String(!this.muted));
      } catch {
        // ignore
      }
    }
    return this.muted;
  }

  /**
   * Plays a celestial harmonic chime when selecting or clicking a frame.
   * Pitch and shimmer scale with rarity.
   */
  public playChime(rarity: string = "COMMON") {
    const ctx = this.initContext();
    if (!ctx) return;

    try {
      const now = ctx.currentTime;

      // Base frequencies tuned to harmonious pentatonic & pythagorean ratios
      const baseFreq =
        rarity === "SSR"
          ? 880 // A5 (high crystalline)
          : rarity === "MYTHIC"
            ? 784 // G5
            : rarity === "LEGENDARY"
              ? 659.25 // E5
              : rarity === "EPIC"
                ? 587.33 // D5
                : rarity === "RARE"
                  ? 523.25 // C5
                  : 440; // A4 (starter)

      const masterGain = ctx.createGain();
      masterGain.gain.setValueAtTime(0.08, now);
      masterGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.85);
      masterGain.connect(ctx.destination);

      // Fundamental tone
      const osc1 = ctx.createOscillator();
      osc1.type = "sine";
      osc1.frequency.setValueAtTime(baseFreq, now);
      osc1.frequency.exponentialRampToValueAtTime(baseFreq * 1.02, now + 0.3);
      osc1.connect(masterGain);
      osc1.start(now);
      osc1.stop(now + 0.85);

      // Shimmer overtone (Major 3rd / 5th harmonic)
      const osc2 = ctx.createOscillator();
      osc2.type = rarity === "SSR" || rarity === "MYTHIC" ? "triangle" : "sine";
      const overtone = baseFreq * (rarity === "SSR" ? 2.5 : 1.5);
      osc2.frequency.setValueAtTime(overtone, now + 0.04);
      osc2.connect(masterGain);
      osc2.start(now + 0.04);
      osc2.stop(now + 0.7);
    } catch {
      // Audio playback gracefully suppressed if browser policies deny
    }
  }

  /**
   * Plays an triumphant ascending fanfare when a frame is equipped or unlocked.
   */
  public playEquipFanfare() {
    const ctx = this.initContext();
    if (!ctx) return;

    try {
      const now = ctx.currentTime;
      const notes = [523.25, 659.25, 783.99, 1046.5]; // C5, E5, G5, C6 arpeggio

      notes.forEach((freq, idx) => {
        const noteStart = now + idx * 0.09;
        const noteGain = ctx.createGain();
        noteGain.gain.setValueAtTime(0.09, noteStart);
        noteGain.gain.exponentialRampToValueAtTime(0.0001, noteStart + 0.6);
        noteGain.connect(ctx.destination);

        const osc = ctx.createOscillator();
        osc.type = "triangle";
        osc.frequency.setValueAtTime(freq, noteStart);
        osc.connect(noteGain);
        osc.start(noteStart);
        osc.stop(noteStart + 0.6);
      });
    } catch {
      // ignore
    }
  }
}

export const frameAudio = new FrameSoundEngine();
