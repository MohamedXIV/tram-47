import {
  getActiveContentRegistry,
  getNpcScheduleEntry,
} from './contentRegistry';
import type { LocationId, NpcId, Point2D, TimeSlot } from './types';

export interface NpcPlacement {
  npcId: NpcId;
  location: LocationId;
  position: Point2D;
  interactionRadius: number;
  activity: string;
}

/**
 * Pure data-driven schedule engine reading daily placements from ContentRegistry
 * (`content/npcs/cairo_cast.json` + active mod patches).
 */
export function getAllScheduledNpcIds(): readonly NpcId[] {
  return getActiveContentRegistry().scheduledNpcIds;
}

/**
 * Backwards-compatible snapshot getter for scheduled NPC IDs.
 */
export const ALL_NPC_IDS: readonly NpcId[] = getActiveContentRegistry().scheduledNpcIds;

export function getNpcPresenceAtTime(
  npcId: NpcId,
  timeSlot: TimeSlot
): NpcPlacement | null {
  const slotEntry = getNpcScheduleEntry(npcId, timeSlot);
  if (!slotEntry) return null;
  return {
    npcId,
    location: slotEntry.location,
    position: { ...slotEntry.position },
    interactionRadius: slotEntry.interactionRadius,
    activity: slotEntry.activity,
  };
}

export function getNpcsInLocation(
  location: LocationId,
  timeSlot: TimeSlot
): NpcPlacement[] {
  const result: NpcPlacement[] = [];
  for (const npcId of getAllScheduledNpcIds()) {
    const placement = getNpcPresenceAtTime(npcId, timeSlot);
    if (placement && placement.location === location) {
      result.push(placement);
    }
  }
  return result;
}
