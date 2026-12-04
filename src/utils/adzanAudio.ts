import { AdzanPresetId } from '../types/dragonland';

export const ADZAN_PRESET_OPTIONS: Array<{
  id: AdzanPresetId;
  label: string;
  subtitle: string;
  url?: string;
}> = [
  {
    id: 'mishary',
    label: 'Mishary Rashid Alafasy',
    subtitle: 'Suara Adzan merdu (Online stream)',
    url: 'https://cdn.islamic.network/adhan/mishary-rashid-alafasy.mp3',
  },
  {
    id: 'makkah',
    label: 'Adzan Makkah',
    subtitle: 'Masjidil Haram klasik (Online stream)',
    url: 'https://www.islamcan.com/audio/adhan/azan1.mp3',
  },
  {
    id: 'local',
    label: 'Lokal / Nada Lembut',
    subtitle: 'public/sounds/adzan.mp3 atau chime offline',
  },
  {
    id: 'custom',
    label: 'File MP3 Sendiri',
    subtitle: 'Gunakan file audio lokal pilihan Anda',
  },
];

export interface AdzanPlayOptions {
  volume?: number;
  preset?: AdzanPresetId;
  customPath?: string;
}

class AdzanAudioPlayer {
  private audioEl: HTMLAudioElement | null = null;
  private audioCtx: AudioContext | null = null;
  private chimeTimer: number | null = null;
  private playing = false;
  private playToken = 0;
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

  setVolume(volume: number): void {
    const clampedVol = Math.max(0.05, Math.min(1, volume));
    if (this.audioEl) {
      this.audioEl.volume = clampedVol;
    }
  }

  play(optionsOrVolume: number | AdzanPlayOptions = 0.7): void {
    const opts: AdzanPlayOptions =
      typeof optionsOrVolume === 'number'
        ? { volume: optionsOrVolume }
        : optionsOrVolume;

    const clampedVol = Math.max(0.05, Math.min(1, opts.volume ?? 0.7));
    const preset: AdzanPresetId = opts.preset ?? 'mishary';
    const customPath = opts.customPath ?? '';

    this.stop();
    const myToken = ++this.playToken;
    this.playing = true;
    this.notify();

    void this.startSourceChain(myToken, clampedVol, preset, customPath);
  }

  private async startSourceChain(
    token: number,
    volume: number,
    preset: AdzanPresetId,
    customPath: string
  ) {
    const candidates: string[] = [];

    if (preset === 'custom' && customPath.trim()) {
      try {
        const dataUrl = await window.dragonland?.readAudioFileDataUrl(
          customPath.trim()
        );
        if (dataUrl) {
          candidates.push(dataUrl);
        }
      } catch {
        // Fall through to local/chime
      }
    } else if (preset === 'mishary' || preset === 'makkah') {
      const presetObj = ADZAN_PRESET_OPTIONS.find((p) => p.id === preset);
      if (presetObj?.url) {
        candidates.push(presetObj.url);
      }
    }

    candidates.push('./sounds/adzan.mp3');

    if (token !== this.playToken || !this.playing) return;
    this.tryCandidate(token, volume, candidates, 0);
  }

  private tryCandidate(
    token: number,
    volume: number,
    candidates: string[],
    index: number
  ) {
    if (token !== this.playToken || !this.playing) return;
    if (index >= candidates.length) {
      this.playGentleFallbackChime(token, volume);
      return;
    }

    const src = candidates[index];
    try {
      const audio = new Audio(src);
      audio.volume = volume;
      this.audioEl = audio;

      const handleFail = () => {
        if (this.audioEl === audio) {
          this.audioEl = null;
        }
        if (token === this.playToken && this.playing) {
          this.tryCandidate(token, volume, candidates, index + 1);
        }
      };

      audio.onended = () => {
        if (this.audioEl === audio) {
          this.audioEl = null;
          this.playing = false;
          this.notify();
        }
      };

      audio.onerror = handleFail;
      void audio.play().catch(handleFail);
    } catch {
      this.tryCandidate(token, volume, candidates, index + 1);
    }
  }

  private playGentleFallbackChime(token: number, volume: number) {
    if (token !== this.playToken || !this.playing) return;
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
        if (token === this.playToken) {
          this.stop();
        }
      }, 4200);
    } catch {
      this.playing = false;
      this.notify();
    }
  }

  stop(): void {
    this.playToken++;

    if (this.chimeTimer !== null) {
      window.clearTimeout(this.chimeTimer);
      this.chimeTimer = null;
    }

    if (this.audioEl) {
      try {
        this.audioEl.onended = null;
        this.audioEl.onerror = null;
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
