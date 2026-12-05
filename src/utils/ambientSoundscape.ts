import { AmbientSoundPresetId } from '../types/dragonland';

export interface AmbientSoundscapeState {
  preset: AmbientSoundPresetId;
  isPlaying: boolean;
  volume: number; // 0.05 .. 1.0
  autoSyncPomodoro: boolean;
}

const STORAGE_KEY = 'landlord_soundscape_v1';

export const AMBIENT_PRESET_OPTIONS: Array<{
  id: AmbientSoundPresetId;
  label: string;
  subtitle: string;
}> = [
  { id: 'rain', label: 'Rain', subtitle: 'Hujan lembut' },
  { id: 'brown', label: 'Brown', subtitle: 'Deep focus' },
  { id: 'wind', label: 'Wind', subtitle: 'Angin malam' },
];

function loadSavedState(): Pick<
  AmbientSoundscapeState,
  'preset' | 'volume' | 'autoSyncPomodoro'
> {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      return { preset: 'rain', volume: 0.45, autoSyncPomodoro: true };
    }
    const parsed = JSON.parse(raw) as Partial<AmbientSoundscapeState>;
    const preset: AmbientSoundPresetId =
      parsed.preset === 'rain' ||
      parsed.preset === 'brown' ||
      parsed.preset === 'wind'
        ? parsed.preset
        : 'rain';
    const volume =
      typeof parsed.volume === 'number' && Number.isFinite(parsed.volume)
        ? Math.max(0.05, Math.min(1, parsed.volume))
        : 0.45;
    const autoSyncPomodoro =
      typeof parsed.autoSyncPomodoro === 'boolean'
        ? parsed.autoSyncPomodoro
        : true;
    return { preset, volume, autoSyncPomodoro };
  } catch {
    return { preset: 'rain', volume: 0.45, autoSyncPomodoro: true };
  }
}

function saveState(state: AmbientSoundscapeState) {
  try {
    window.localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify({
        preset: state.preset,
        volume: state.volume,
        autoSyncPomodoro: state.autoSyncPomodoro,
      })
    );
  } catch {
    // Ignore storage quota issues
  }
}

/**
 * Generates a short seamless-loop noise buffer with edge crossfading
 * so zero external audio files are needed and loop seams are inaudible.
 */
function createSeamlessNoiseBuffer(
  ctx: AudioContext,
  preset: AmbientSoundPresetId
): AudioBuffer {
  const durationSec = 4;
  const sampleRate = ctx.sampleRate;
  const length = sampleRate * durationSec;
  const buffer = ctx.createBuffer(2, length, sampleRate);
  const fadeSamples = Math.min(Math.floor(sampleRate * 0.2), Math.floor(length / 8));

  for (let ch = 0; ch < 2; ch++) {
    const data = buffer.getChannelData(ch);

    if (preset === 'brown') {
      let lastOut = 0;
      for (let i = 0; i < length; i++) {
        const white = Math.random() * 2 - 1;
        lastOut = (lastOut + 0.022 * white) / 1.022;
        data[i] = Math.max(-1, Math.min(1, lastOut * 3.4));
      }
    } else {
      // Paul Kellet pink-noise approximation (warm & organic for Rain & Wind)
      let b0 = 0;
      let b1 = 0;
      let b2 = 0;
      let b3 = 0;
      let b4 = 0;
      let b5 = 0;
      let b6 = 0;
      for (let i = 0; i < length; i++) {
        const white = Math.random() * 2 - 1;
        b0 = 0.99886 * b0 + white * 0.0555179;
        b1 = 0.99332 * b1 + white * 0.0750759;
        b2 = 0.969 * b2 + white * 0.153852;
        b3 = 0.8665 * b3 + white * 0.3104856;
        b4 = 0.55 * b4 + white * 0.5329522;
        b5 = -0.7616 * b5 - white * 0.016898;
        const pink = b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362;
        b6 = white * 0.115926;
        const mixed = preset === 'rain' ? pink * 0.095 + white * 0.12 : pink * 0.14;
        data[i] = Math.max(-1, Math.min(1, mixed));
      }
    }

    // Equal-power crossfade tail into head for clickless looping
    for (let i = 0; i < fadeSamples; i++) {
      const t = i / fadeSamples;
      const tailIdx = length - fadeSamples + i;
      data[i] = data[i] * t + data[tailIdx] * (1 - t);
    }
  }

  return buffer;
}

class AmbientSoundscapeEngine {
  private state: AmbientSoundscapeState;
  private listeners = new Set<() => void>();
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private activeNodes: AudioNode[] = [];
  private activeSources: Array<AudioScheduledSourceNode> = [];
  private stopTimer: number | null = null;

  constructor() {
    const saved = loadSavedState();
    this.state = {
      preset: saved.preset,
      isPlaying: false,
      volume: saved.volume,
      autoSyncPomodoro: saved.autoSyncPomodoro,
    };
  }

  getState(): AmbientSoundscapeState {
    return this.state;
  }

  subscribe(listener: () => void): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  private notify() {
    for (const cb of this.listeners) cb();
  }

  private clearStopTimer() {
    if (this.stopTimer !== null) {
      window.clearTimeout(this.stopTimer);
      this.stopTimer = null;
    }
  }

  private teardownAudioGraph() {
    this.clearStopTimer();
    for (const src of this.activeSources) {
      try {
        src.stop();
      } catch {
        // Ignore already stopped source
      }
      try {
        src.disconnect();
      } catch {
        // Ignore disconnect error
      }
    }
    this.activeSources = [];

    for (const node of this.activeNodes) {
      try {
        node.disconnect();
      } catch {
        // Ignore disconnect error
      }
    }
    this.activeNodes = [];
    this.masterGain = null;

    if (this.ctx) {
      const toClose = this.ctx;
      this.ctx = null;
      try {
        void toClose.close();
      } catch {
        // Ignore AudioContext close error
      }
    }
  }

  private scaledVolume(vol: number, preset: AmbientSoundPresetId): number {
    const base = Math.max(0.02, Math.min(1, vol));
    // Calibrate subjective loudness across presets
    const gainScale =
      preset === 'brown' ? 0.36 : preset === 'wind' ? 0.42 : 0.3;
    return base * gainScale;
  }

  start(presetOverride?: AmbientSoundPresetId): void {
    const preset = presetOverride ?? this.state.preset;
    this.clearStopTimer();

    if (this.state.isPlaying && this.ctx && this.state.preset === preset) {
      if (this.ctx.state === 'suspended') {
        void this.ctx.resume();
      }
      if (this.masterGain) {
        const now = this.ctx.currentTime;
        this.masterGain.gain.cancelScheduledValues(now);
        this.masterGain.gain.setValueAtTime(this.masterGain.gain.value, now);
        this.masterGain.gain.linearRampToValueAtTime(
          this.scaledVolume(this.state.volume, preset),
          now + 0.35
        );
      }
      return;
    }

    this.teardownAudioGraph();

    try {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext })
          .webkitAudioContext;
      if (!AudioCtx) return;

      const ctx = new AudioCtx();
      this.ctx = ctx;

      const buffer = createSeamlessNoiseBuffer(ctx, preset);
      const source = ctx.createBufferSource();
      source.buffer = buffer;
      source.loop = true;

      const masterGain = ctx.createGain();
      const now = ctx.currentTime;
      masterGain.gain.setValueAtTime(0.0001, now);
      masterGain.gain.linearRampToValueAtTime(
        this.scaledVolume(this.state.volume, preset),
        now + 0.45
      );
      masterGain.connect(ctx.destination);
      this.masterGain = masterGain;

      if (preset === 'rain') {
        const bp = ctx.createBiquadFilter();
        bp.type = 'bandpass';
        bp.frequency.value = 1150;
        bp.Q.value = 0.42;

        const lp = ctx.createBiquadFilter();
        lp.type = 'lowpass';
        lp.frequency.value = 3400;

        // Subtle rainfall swell modulation
        const rainGain = ctx.createGain();
        rainGain.gain.value = 0.88;
        const lfo = ctx.createOscillator();
        const lfoDepth = ctx.createGain();
        lfo.type = 'sine';
        lfo.frequency.value = 0.16;
        lfoDepth.gain.value = 0.12;
        lfo.connect(lfoDepth);
        lfoDepth.connect(rainGain.gain);
        lfo.start();

        source.connect(bp);
        bp.connect(lp);
        lp.connect(rainGain);
        rainGain.connect(masterGain);

        this.activeNodes.push(bp, lp, rainGain, lfoDepth, masterGain);
        this.activeSources.push(source, lfo);
      } else if (preset === 'brown') {
        const lp = ctx.createBiquadFilter();
        lp.type = 'lowpass';
        lp.frequency.value = 320;
        lp.Q.value = 0.65;

        const hp = ctx.createBiquadFilter();
        hp.type = 'highpass';
        hp.frequency.value = 42;

        source.connect(hp);
        hp.connect(lp);
        lp.connect(masterGain);

        this.activeNodes.push(hp, lp, masterGain);
        this.activeSources.push(source);
      } else {
        // Night Wind: sweeping resonant bandpass + gentle breathing volume swell
        const bp = ctx.createBiquadFilter();
        bp.type = 'bandpass';
        bp.frequency.value = 420;
        bp.Q.value = 2.3;

        const lp = ctx.createBiquadFilter();
        lp.type = 'lowpass';
        lp.frequency.value = 1100;

        const sweepLfo = ctx.createOscillator();
        const sweepDepth = ctx.createGain();
        sweepLfo.type = 'sine';
        sweepLfo.frequency.value = 0.085;
        sweepDepth.gain.value = 220;
        sweepLfo.connect(sweepDepth);
        sweepDepth.connect(bp.frequency);
        sweepLfo.start();

        const breathGain = ctx.createGain();
        breathGain.gain.value = 0.78;
        const breathLfo = ctx.createOscillator();
        const breathDepth = ctx.createGain();
        breathLfo.type = 'sine';
        breathLfo.frequency.value = 0.12;
        breathDepth.gain.value = 0.22;
        breathLfo.connect(breathDepth);
        breathDepth.connect(breathGain.gain);
        breathLfo.start();

        source.connect(bp);
        bp.connect(lp);
        lp.connect(breathGain);
        breathGain.connect(masterGain);

        this.activeNodes.push(
          bp,
          lp,
          sweepDepth,
          breathGain,
          breathDepth,
          masterGain
        );
        this.activeSources.push(source, sweepLfo, breathLfo);
      }

      source.start();

      this.state = {
        ...this.state,
        preset,
        isPlaying: true,
      };
      saveState(this.state);
      this.notify();
    } catch {
      this.teardownAudioGraph();
      this.state = { ...this.state, isPlaying: false };
      this.notify();
    }
  }

  fadeOutAndStop(durationMs = 750): void {
    this.clearStopTimer();
    if (!this.state.isPlaying && !this.ctx) return;

    this.state = { ...this.state, isPlaying: false };
    this.notify();

    if (this.ctx && this.masterGain) {
      try {
        const now = this.ctx.currentTime;
        this.masterGain.gain.cancelScheduledValues(now);
        this.masterGain.gain.setValueAtTime(this.masterGain.gain.value, now);
        this.masterGain.gain.linearRampToValueAtTime(
          0.0001,
          now + durationMs / 1000
        );
      } catch {
        // Fallback to immediate teardown
      }
      this.stopTimer = window.setTimeout(() => {
        this.teardownAudioGraph();
      }, durationMs + 50);
    } else {
      this.teardownAudioGraph();
    }
  }

  stopImmediate(): void {
    this.teardownAudioGraph();
    if (this.state.isPlaying) {
      this.state = { ...this.state, isPlaying: false };
      this.notify();
    }
  }

  toggle(): void {
    if (this.state.isPlaying) {
      this.fadeOutAndStop(450);
    } else {
      this.start();
    }
  }

  setPreset(preset: AmbientSoundPresetId): void {
    if (preset === this.state.preset) return;
    const wasPlaying = this.state.isPlaying;
    this.state = { ...this.state, preset };
    saveState(this.state);
    if (wasPlaying) {
      this.start(preset);
    } else {
      this.notify();
    }
  }

  setVolume(volume: number): void {
    const clamped = Math.round(Math.max(0.05, Math.min(1, volume)) * 100) / 100;
    this.state = { ...this.state, volume: clamped };
    saveState(this.state);
    if (this.ctx && this.masterGain && this.state.isPlaying) {
      const now = this.ctx.currentTime;
      this.masterGain.gain.cancelScheduledValues(now);
      this.masterGain.gain.setTargetAtTime(
        this.scaledVolume(clamped, this.state.preset),
        now,
        0.04
      );
    }
    this.notify();
  }

  setAutoSyncPomodoro(enabled: boolean): void {
    this.state = { ...this.state, autoSyncPomodoro: Boolean(enabled) };
    saveState(this.state);
    this.notify();
  }
}

export const ambientSoundscape = new AmbientSoundscapeEngine();
