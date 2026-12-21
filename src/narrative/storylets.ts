import { hasBelief } from '../sim/ledgers';
import type { CharacterBelief, LocationId, TimeSlot } from '../sim/types';
import type { Storylet, StoryletCatalog } from './schema';

export interface StoryletSelectionContext {
  speakerId: string;
  location: LocationId;
  timeSlot: TimeSlot;
  day: number;
  flags: readonly string[];
  beliefs: readonly CharacterBelief[];
  completedStoryletIds: readonly string[];
}

/**
 * Layer B — Conditional Storylet Selector.
 * Strictly enforces location, time slot, flag, belief-ledger, and one-shot rules,
 * then returns the highest-priority eligible storylet.
 */
export function selectStorylet(
  catalog: StoryletCatalog,
  ctx: StoryletSelectionContext
): Storylet | null {
  const eligible = catalog.storylets.filter((storylet) => {
    if (storylet.speaker !== ctx.speakerId) return false;
    if (storylet.once && ctx.completedStoryletIds.includes(storylet.id)) {
      return false;
    }

    const cond = storylet.conditions;
    if (!cond.locations.includes(ctx.location)) return false;
    if (!cond.timeSlots.includes(ctx.timeSlot)) return false;
    if (cond.minDay !== undefined && ctx.day < cond.minDay) return false;

    if (cond.requiresFlags) {
      for (const flag of cond.requiresFlags) {
        if (!ctx.flags.includes(flag)) return false;
      }
    }

    if (cond.requiresAnyFlags && cond.requiresAnyFlags.length > 0) {
      const hasAny = cond.requiresAnyFlags.some((flag) =>
        ctx.flags.includes(flag)
      );
      if (!hasAny) return false;
    }

    if (cond.excludesFlags) {
      for (const flag of cond.excludesFlags) {
        if (ctx.flags.includes(flag)) return false;
      }
    }

    if (cond.requiresBeliefs) {
      for (const req of cond.requiresBeliefs) {
        if (!hasBelief(ctx.beliefs, req.observerId, req.proposition, req.value)) {
          return false;
        }
      }
    }

    if (cond.excludesBeliefs) {
      for (const excl of cond.excludesBeliefs) {
        if (hasBelief(ctx.beliefs, excl.observerId, excl.proposition, excl.value)) {
          return false;
        }
      }
    }

    return true;
  });

  if (eligible.length === 0) return null;

  eligible.sort((a, b) => b.priority - a.priority);
  return eligible[0];
}
