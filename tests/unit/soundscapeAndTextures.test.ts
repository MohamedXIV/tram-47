import { describe, expect, it } from 'vitest';
import {
  CairoSoundscape,
  getAmbienceProfile,
} from '../../src/audio/soundscape';
import type { LocationId } from '../../src/sim/types';

describe('T-15: 1947 Cairo Soundscape & Ambience Profiles', () => {
  it('provides distinct acoustic profiles for every 1947 Cairo location', () => {
    const locations: LocationId[] = [
      'hara_alley',
      'hara_room',
      'street',
      'staircase',
      'apartment',
      'villa_garden',
      'villa_salon',
    ];
    const labels = new Set(
      locations.map((loc) => getAmbienceProfile(loc, 'morning').label)
    );
    expect(labels.size).toBeGreaterThanOrEqual(4);
    expect(getAmbienceProfile('street', 'morning').hasTramBell).toBe(true);
    expect(getAmbienceProfile('street', 'night').hasTramBell).toBe(false);
    expect(getAmbienceProfile('apartment', 'evening').hasFanHum).toBe(true);
    expect(getAmbienceProfile('hara_alley', 'evening').hasRadioCrackle).toBe(
      true
    );
  });

  it('safely handles mute toggles and SFX in headless environments', () => {
    const engine = new CairoSoundscape();
    engine.setMuted(true);
    expect(engine.isMuted()).toBe(true);
    expect(() => engine.playTramBell()).not.toThrow();
    expect(() => engine.playPaperRustle()).not.toThrow();
    expect(() => engine.playDoorLatch()).not.toThrow();
    expect(() => engine.playStampThud()).not.toThrow();
    const prof = engine.updateAmbience('hara_alley', 'evening');
    expect(prof.label).toBe('hara_ahwa');
  });
});
