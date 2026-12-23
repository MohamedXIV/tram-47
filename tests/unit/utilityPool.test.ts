import { describe, expect, it } from 'vitest';
import ammHassanRaw from '../../content/dialogue/pools/amm_hassan.json';
import { DialoguePoolSchema } from '../../src/narrative/schema';
import { selectDialogueLine } from '../../src/narrative/utilityPool';

describe('Tram 47 Utility Dialogue Pool (Layer C)', () => {
  const pool = DialoguePoolSchema.parse(ammHassanRaw);

  it('validates bilingual EN/AR parity for every entry', () => {
    expect(pool.entries.length).toBeGreaterThanOrEqual(4);
    for (const entry of pool.entries) {
      expect(entry.text.ar.trim().length).toBeGreaterThan(0);
      expect(entry.text.en.trim().length).toBeGreaterThan(0);
    }
  });

  it('respects flag prerequisites (visited_apartment unlocked)', () => {
    const line = selectDialogueLine(pool, {
      location: 'street',
      timeSlot: 'evening',
      mood: 'warm',
      flags: ['unemployed', 'visited_apartment', 'resides_effendiya_tram47'],
      seenLineIds: [],
      seed: 47,
    });
    expect(line).not.toBeNull();
    expect(line?.id).toBe('bawab_apartment_welcome_03');
  });

  it('avoids repeating already seen lines when unseen options exist', () => {
    const first = selectDialogueLine(pool, {
      location: 'street',
      timeSlot: 'morning',
      mood: 'warm',
      flags: ['unemployed'],
      seenLineIds: [],
      seed: 10,
    });
    expect(first).not.toBeNull();

    const second = selectDialogueLine(pool, {
      location: 'street',
      timeSlot: 'morning',
      mood: 'warm',
      flags: ['unemployed'],
      seenLineIds: [first!.id],
      seed: 10,
    });
    expect(second).not.toBeNull();
    expect(second!.id).not.toBe(first!.id);
  });
});
