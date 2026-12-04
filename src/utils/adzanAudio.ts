// Plays local ./sounds/adzan.mp3 via HTML5 Audio with gentle WebAudio harmonic fallback

class AdzanAudioPlayer {
  private audioEl: HTMLAudioElement | null = null;
  private audioCtx: AudioContext | null = null;
  private chimeTimer: number | null = null;
  private playing = false;
  private listeners = new Set<() => void>();

  private notify() {
    for (const cb of this.listeners) cb();
  }

  subscribe(cb: () => void): () => void {
    this.listeners.add(cb);
    return () => {
      this.listeners.delete(cb);
    };
  }

  isPlaying(): boolean {
    return this.playing;
  }

  play(volume = 0.7): void {
    this.stop();
    const clampedVol = Math.max(0.05, Math.min(1, volume));
    this.playing = true;
    this.notify();

    try {
      const audio = new Audio('./sounds/adzan.mp3');
      audio.volume = clampedVol;
      this.audioEl = audio;

      audio.onended = () => {
        if (this.audioEl === audio) {
          this.audioEl = null;
          this.playing = false;
          this.notify();
        }
      };

      audio.onerror = () => {
        if (this.audioEl === audio) {
          this.audioEl = null;
          this.playGentleFallbackChime(clampedVol);
        }
      };

      void audio.play().catch(() => {
        if (this.audioEl === audio) {
          this.audioEl = null;
          this.playGentleFallbackChime(clampedVol);
        }
      });
    } catch {
      this.playGentleFallbackChime(clampedVol);
    }
  }

  private playGentleFallbackChime(volume: number) {
    try {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext })
          .webkitAudioContext;
      const ctx = new AudioCtx();
      this.audioCtx = ctx;

      // Soft warm serene ascending chime sequence (D4 - F#4 - A4 - D5)
      const notes = [293.66, 369.99, 440.0, 587.33];
      const masterGain = ctx.createGain();
      masterGain.gain.value = volume * 0.25;
      masterGain.connect(ctx.destination);

      notes.forEach((freq, idx) => {
        const osc = ctx.createOscillator();
        const noteGain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.value = freq;

        const startAt = ctx.currentTime + idx * 0.45;
        noteGain.gain.setValueAtTime(0.0001, startAt);
        noteGain.gain.exponentialRampToValueAtTime(0.8, startAt + 0.08);
        noteGain.gain.exponentialRampToValueAtTime(0.0001, startAt + 2.4);

        osc.connect(noteGain);
        noteGain.connect(masterGain);
        osc.start(startAt);
        osc.stop(startAt + 2.5);
      });

      this.chimeTimer = window.setTimeout(() => {
        this.stop();
      }, 4200);
    } catch {
      this.playing = false;
      this.notify();
    }
  }

  stop(): void {
    if (this.chimeTimer !== null) {
      window.clearTimeout(this.chimeTimer);
      this.chimeTimer = null;
    }

    if (this.audioEl) {
      try {
        this.audioEl.pause();
        this.audioEl.currentTime = 0;
      } catch {
        // Ignore media reset error
      }
      this.audioEl = null;
    }

    if (this.audioCtx) {
      try {
        void this.audioCtx.close();
      } catch {
        // Ignore AudioContext close error
      }
      this.audioCtx = null;
    }

    if (this.playing) {
      this.playing = false;
      this.notify();
    }
  }
}

export const adzanPlayer = new AdzanAudioPlayer();
