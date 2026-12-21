import type { LocationId, NpcId, Point2D, TimeSlot } from './types';

export interface NpcPlacement {
  npcId: NpcId;
  location: LocationId;
  position: Point2D;
  interactionRadius: number;
  activity: string;
}

type ScheduleMap = Record<NpcId, Partial<Record<TimeSlot, Omit<NpcPlacement, 'npcId'>>>>;

/**
 * Single canonical daily schedule for Cairo 1947 neighborhood cast across districts.
 * Separates WHERE each NPC is from presentation so both simulation guards
 * and Babylon.js scenes derive live presence from one truth.
 */
const NPC_SCHEDULES: ScheduleMap = {
  moallem_abdo: {
    morning: {
      location: 'hara_alley',
      position: { x: 0.6, z: 0.85 },
      interactionRadius: 2.0,
      activity: 'brewing_morning_tea',
    },
    commute: {
      location: 'hara_alley',
      position: { x: 0.6, z: 0.85 },
      interactionRadius: 2.0,
      activity: 'serving_ahwa',
    },
    work: {
      location: 'hara_alley',
      position: { x: 0.6, z: 0.85 },
      interactionRadius: 2.0,
      activity: 'backgammon_shade',
    },
    evening: {
      location: 'hara_alley',
      position: { x: 0.6, z: 0.85 },
      interactionRadius: 2.0,
      activity: 'evening_radio_ahwa',
    },
    night: {
      location: 'hara_alley',
      position: { x: 0.6, z: 0.85 },
      interactionRadius: 2.0,
      activity: 'closing_lanterns',
    },
  },
  umm_ibrahim: {
    morning: {
      location: 'hara_alley',
      position: { x: -3.2, z: 0.85 },
      interactionRadius: 1.95,
      activity: 'morning_market_basket',
    },
    evening: {
      location: 'hara_alley',
      position: { x: -3.2, z: 0.85 },
      interactionRadius: 1.95,
      activity: 'doorstep_chat',
    },
  },
  amm_hassan: {
    morning: {
      location: 'street',
      position: { x: 0.4, z: 0.9 },
      interactionRadius: 2.0,
      activity: 'morning_watch',
    },
    commute: {
      location: 'street',
      position: { x: 0.4, z: 0.9 },
      interactionRadius: 2.0,
      activity: 'greeting_commuters',
    },
    work: {
      location: 'street',
      position: { x: 0.4, z: 0.9 },
      interactionRadius: 2.0,
      activity: 'midday_tea',
    },
    evening: {
      location: 'street',
      position: { x: 0.4, z: 0.9 },
      interactionRadius: 2.0,
      activity: 'evening_breeze',
    },
    night: {
      location: 'street',
      position: { x: 0.4, z: 0.9 },
      interactionRadius: 2.0,
      activity: 'lantern_watch',
    },
  },
  madame_amina: {
    morning: {
      location: 'staircase',
      position: { x: -0.9, z: 0.6 },
      interactionRadius: 1.9,
      activity: 'watering_landing_plants',
    },
    commute: {
      location: 'street',
      position: { x: 4.9, z: 0.85 },
      interactionRadius: 2.0,
      activity: 'morning_errands',
    },
    work: {
      location: 'street',
      position: { x: 4.9, z: 0.85 },
      interactionRadius: 2.0,
      activity: 'chatting_by_shop',
    },
    evening: {
      location: 'staircase',
      position: { x: -0.9, z: 0.6 },
      interactionRadius: 1.9,
      activity: 'evening_mint_tea',
    },
  },
  nadia: {
    morning: {
      location: 'street',
      position: { x: -4.8, z: 0.85 },
      interactionRadius: 2.0,
      activity: 'waiting_for_tram_47',
    },
    commute: {
      location: 'street',
      position: { x: -4.8, z: 0.85 },
      interactionRadius: 2.0,
      activity: 'reading_at_tram_stop',
    },
    evening: {
      location: 'staircase',
      position: { x: 1.35, z: 0.6 },
      interactionRadius: 1.9,
      activity: 'returning_from_work',
    },
  },
};

export const ALL_NPC_IDS: readonly NpcId[] = [
  'moallem_abdo',
  'umm_ibrahim',
  'amm_hassan',
  'madame_amina',
  'nadia',
] as const;

export function getNpcPresenceAtTime(
  npcId: NpcId,
  timeSlot: TimeSlot
): NpcPlacement | null {
  const slotEntry = NPC_SCHEDULES[npcId][timeSlot];
  if (!slotEntry) return null;
  return {
    npcId,
    ...slotEntry,
  };
}

export function getNpcsInLocation(
  location: LocationId,
  timeSlot: TimeSlot
): NpcPlacement[] {
  const result: NpcPlacement[] = [];
  for (const npcId of ALL_NPC_IDS) {
    const placement = getNpcPresenceAtTime(npcId, timeSlot);
    if (placement && placement.location === location) {
      result.push(placement);
    }
  }
  return result;
}
