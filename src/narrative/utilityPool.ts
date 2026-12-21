import type { LocationId, TimeSlot } from '../sim/types';
import type { DialoguePool, DialoguePoolEntry } from './schema';

export interface SelectionContext {
  location: LocationId;
  timeSlot: TimeSlot;
  day?: number;
  mood: string;
  flags: string[];
  seenLineIds: string[];
  seed: number;
}

function seededRandom(seed: number): number {
  const x = Math.sin(seed * 9301 + 49297) * 233280;
  return x - Math.floor(x);
}

/**
 * Deterministic utility-scored offline dialogue selector (Layer C).
 * Filters hard constraints (location, time slot, day range, flags) first,
 * penalizes recently seen lines, and picks among top candidates.
 */
export function selectDialogueLine(
  pool: DialoguePool,
  ctx: SelectionContext
): DialoguePoolEntry | null {
  const currentDay = ctx.day ?? 1;

  const eligible = pool.entries.filter((entry) => {
    const cond = entry.conditions;
    if (!cond.locations.includes(ctx.location)) return false;
    if (!cond.timeSlots.includes(ctx.timeSlot)) return false;
    if (cond.minDay !== undefined && currentDay < cond.minDay) return false;
    if (cond.maxDay !== undefined && currentDay > cond.maxDay) return false;
    if (cond.requiresFlags) {
      for (const flag of cond.requiresFlags) {
        if (!ctx.flags.includes(flag)) return false;
      }
    }
    if (cond.excludesFlags) {
      for (const flag of cond.excludesFlags) {
        if (ctx.flags.includes(flag)) return false;
      }
    }
    return true;
  });

  if (eligible.length === 0) return null;

  const unseen = eligible.filter((entry) => !ctx.seenLineIds.includes(entry.id));
  const candidates = unseen.length > 0 ? unseen : eligible;

  const scored = candidates
    .map((entry) => {
      const moodBonus = entry.weights.moodBonus?.[ctx.mood] ?? 0;
      const noveltyBonus = ctx.seenLineIds.includes(entry.id) ? 0 : 6;
      return {
        entry,
        score: entry.weights.base + moodBonus + noveltyBonus,
      };
    })
    .sort((a, b) => b.score - a.score);

  const topScore = scored[0].score;
  const nearTop = scored.filter((item) => item.score >= topScore - 3);
  const totalWeight = nearTop.reduce((sum, item) => sum + item.score, 0);
  let roll = seededRandom(ctx.seed) * totalWeight;

  for (const item of nearTop) {
    roll -= item.score;
    if (roll <= 0) return item.entry;
  }

  return nearTop[0].entry;
}
