import type { LocationId, TimeSlot } from '../sim/types';

export interface AmbienceProfile {
  label: string;
  baseFreqHz: number;
  gainLevel: number;
  hasFanHum: boolean;
  hasRadioCrackle: boolean;
  hasTramBell: boolean;
}

export const SOUND_STORAGE_KEY = 'tram47_sound_muted_v1';

/**
 * Pure deterministic acoustic profile for 1947 Cairo locations and time slots.
 */
export function getAmbienceProfile(
  location: LocationId,
  timeSlot: TimeSlot
): AmbienceProfile {
  const isNight = timeSlot === 'night';
  const nightScale = isNight ? 0.55 : 1.0;

  switch (location) {
    case 'street':
      return {
        label: 'cairo_avenue',
        baseFreqHz: isNight ? 88 : 112,
        gainLevel: 0.035 * nightScale,
        hasFanHum: false,
        hasRadioCrackle: false,
        hasTramBell: !isNight,
      };
    case 'hara_alley':
      return {
        label: 'hara_ahwa',
        baseFreqHz: isNight ? 105 : 138,
        gainLevel: 0.032 * nightScale,
        hasFanHum: false,
        hasRadioCrackle: true,
        hasTramBell: false,
      };
    case 'staircase':
      return {
        label: 'marble_stairwell',
        baseFreqHz: 90,
        gainLevel: 0.02 * nightScale,
        hasFanHum: false,
        hasRadioCrackle: false,
        hasTramBell: false,
      };
    case 'villa_garden':
      return {
        label: 'nile_breeze',
        baseFreqHz: 156,
        gainLevel: 0.024 * nightScale,
        hasFanHum: false,
        hasRadioCrackle: false,
        hasTramBell: false,
      };
    case 'hara_room':
    case 'apartment':
    case 'villa_salon':
    default:
      return {
        label: 'interior_fan_radio',
        baseFreqHz: 64,
        gainLevel: 0.028 * nightScale,
        hasFanHum: true,
        hasRadioCrackle: !isNight,
        hasTramBell: false,
      };
  }
}

export function loadSoundMuted(): boolean {
  if (typeof window === 'undefined' || !window.localStorage) return false;
  try {
    return window.localStorage.getItem(SOUND_STORAGE_KEY) === '1';
  } catch {
    return false;
  }
}

export function saveSoundMuted(muted: boolean): void {
  if (typeof window === 'undefined' || !window.localStorage) return;
  try {
    window.localStorage.setItem(SOUND_STORAGE_KEY, muted ? '1' : '0');
  } catch {
    // Ignore storage quota errors
  }
}

/**
 * Zero-dependency Web Audio API procedural 1947 Cairo soundscape.
 * Safely no-ops in headless/test environments without AudioContext.
 */
export class CairoSoundscape {
  private ctx: AudioContext | null = null;
  private droneOsc: OscillatorNode | null = null;
  private droneGain: GainNode | null = null;
  private muted: boolean = loadSoundMuted();
  private currentProfile: AmbienceProfile = getAmbienceProfile(
    'hara_alley',
    'morning'
  );

  private ensureContext(): AudioContext | null {
    if (this.muted || typeof window === 'undefined') return null;
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext })
        .webkitAudioContext;
    if (!AudioCtx) return null;
    if (!this.ctx) {
      try {
        this.ctx = new AudioCtx();
      } catch {
        return null;
      }
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  public isMuted(): boolean {
    return this.muted;
  }

  public setMuted(muted: boolean): void {
    this.muted = muted;
    saveSoundMuted(muted);
    if (this.droneGain && this.ctx) {
      this.droneGain.gain.setTargetAtTime(
        muted ? 0 : this.currentProfile.gainLevel,
        this.ctx.currentTime,
        0.15
      );
    }
  }

  public updateAmbience(location: LocationId, timeSlot: TimeSlot): AmbienceProfile {
    this.currentProfile = getAmbienceProfile(location, timeSlot);
    const ctx = this.ensureContext();
    if (!ctx) return this.currentProfile;

    if (!this.droneOsc || !this.droneGain) {
      this.droneOsc = ctx.createOscillator();
      this.droneOsc.type = 'sine';
      this.droneGain = ctx.createGain();
      this.droneGain.gain.value = 0;
      this.droneOsc.connect(this.droneGain);
      this.droneGain.connect(ctx.destination);
      this.droneOsc.start();
    }

    this.droneOsc.frequency.setTargetAtTime(
      this.currentProfile.baseFreqHz,
      ctx.currentTime,
      0.3
    );
    this.droneGain.gain.setTargetAtTime(
      this.muted ? 0 : this.currentProfile.gainLevel,
      ctx.currentTime,
      0.3
    );
    return this.currentProfile;
  }

  public playTramBell(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    [880, 1320].forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, now + idx * 0.08);
      gain.gain.setValueAtTime(0.08, now + idx * 0.08);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.55 + idx * 0.08);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + idx * 0.08);
      osc.stop(now + 0.6 + idx * 0.08);
    });
  }

  public playPaperRustle(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const bufferSize = Math.floor(ctx.sampleRate * 0.14);
    const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      data[i] = (Math.random() * 2 - 1) * (1 - i / bufferSize);
    }
    const noise = ctx.createBufferSource();
    noise.buffer = buffer;
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 1800;
    const gain = ctx.createGain();
    gain.gain.value = 0.06;
    noise.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    noise.start(now);
  }

  public playDoorLatch(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(190, now);
    osc.frequency.exponentialRampToValueAtTime(85, now + 0.09);
    gain.gain.setValueAtTime(0.08, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.1);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.12);
  }

  public playStampThud(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'square';
    osc.frequency.setValueAtTime(125, now);
    osc.frequency.exponentialRampToValueAtTime(48, now + 0.08);
    gain.gain.setValueAtTime(0.09, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.09);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.1);
  }
}

export const cairoSoundscape = new CairoSoundscape();
