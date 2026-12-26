import { getNamedActor } from './cast';
import { getDefaultMinuteForTimeSlot } from './clock';
import { getActiveContentRegistry } from './contentRegistry';
import { resolveScheduleBlockForActor } from './npcLifeEngine';
import type { LocationId, NpcId, Point2D, TimeSlot } from './types';

export interface NpcPlacement {
  npcId: NpcId;
  location: LocationId;
  position: Point2D;
  patrolMinX?: number;
  patrolMaxX?: number;
  interactionRadius: number;
  activity: string;
  isOnDuty?: boolean;
}

/**
 * Pure data-driven schedule engine reading 7-day minute-based weekly schedules
 * (with seamless fallback to legacy 5-slot schedules for custom Creation Studio NPCs).
 */
export function getAllScheduledNpcIds(): readonly NpcId[] {
  return getActiveContentRegistry().scheduledNpcIds;
}

export const ALL_NPC_IDS: readonly NpcId[] = getActiveContentRegistry().scheduledNpcIds;

export function getNpcPresenceAtTime(
  npcId: NpcId,
  timeSlot: TimeSlot,
  day = 1,
  minuteOfDay?: number
): NpcPlacement | null {
  const actor = getNamedActor(npcId);
  if (!actor) return null;
  const effectiveMinute =
    minuteOfDay !== undefined ? minuteOfDay : getDefaultMinuteForTimeSlot(timeSlot);
  const resolved = resolveScheduleBlockForActor(actor, day, effectiveMinute);
  if (!resolved) return null;
  return {
    npcId,
    location: resolved.location,
    position: { ...resolved.position },
    patrolMinX: resolved.patrolMinX,
    patrolMaxX: resolved.patrolMaxX,
    interactionRadius: resolved.interactionRadius,
    activity: resolved.activity,
    isOnDuty: resolved.isOnDuty,
  };
}

export function getNpcsInLocation(
  location: LocationId,
  timeSlot: TimeSlot,
  day = 1,
  minuteOfDay?: number
): NpcPlacement[] {
  const result: NpcPlacement[] = [];
  for (const npcId of getAllScheduledNpcIds()) {
    const placement = getNpcPresenceAtTime(npcId, timeSlot, day, minuteOfDay);
    if (placement && placement.location === location) {
      result.push(placement);
    }
  }
  return result;
}
