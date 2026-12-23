import {
  getNpcGoalRotation,
  getNpcScheduleEntry,
  getOffscreenBeats,
} from './contentRegistry';
import { adjustRelationship, recordBelief, recordWorldEvent } from './ledgers';
import type {
  BilingualText,
  CharacterBelief,
  LocationId,
  NpcId,
  RelationshipRecord,
  TimeSlot,
  WorldEvent,
} from './types';

/**
 * D-16: Non-Player-Centric Living World (LifeMatrix)
 *
 * T-29.6: All NPC daily goal rotations, schedule locations, and autonomous
 * offscreen beats are loaded dynamically from ContentRegistry JSON catalogs
 * (content/sim/life_matrix.json & content/npcs/cairo_cast.json).
 */

export type NpcAvailability = 'available' | 'busy_brief' | 'offscreen';

export interface NpcDailyPlanSlot {
  timeSlot: TimeSlot;
  location: LocationId | 'offscreen_cairo';
  activity: BilingualText;
  availability: NpcAvailability;
}

export interface NpcDailyPlan {
  npcId: NpcId;
  day: number;
  mood: 'focused' | 'warm' | 'preoccupied' | 'tired';
  personalGoal: BilingualText;
  slots: Record<TimeSlot, NpcDailyPlanSlot>;
}

export interface OffscreenWorldBeat {
  id: string;
  day: number;
  timeSlot: TimeSlot;
  location: LocationId;
  actors: [NpcId, NpcId];
  summary: BilingualText;
  proposition: string;
  propositionValue: string;
  relationshipDelta: {
    familiarity?: number;
    affection?: number;
    trust?: number;
    respect?: number;
  };
}

/**
 * Generates an autonomous daily plan for a given NPC and Cairo day.
 * Deterministic so simulation and UI always agree without storing bloated plans.
 */
export function buildNpcDailyPlan(npcId: NpcId, day: number): NpcDailyPlan {
  const templates = getNpcGoalRotation(npcId);
  const tpl = templates[(Math.max(1, day) - 1) % templates.length];

  const slots = {} as Record<TimeSlot, NpcDailyPlanSlot>;
  const timeSlots: readonly TimeSlot[] = [
    'morning',
    'commute',
    'work',
    'evening',
    'night',
  ];

  for (const slot of timeSlots) {
    const scheduleEntry = getNpcScheduleEntry(npcId, slot);
    const loc = scheduleEntry?.location ?? 'offscreen_cairo';
    if (loc === 'offscreen_cairo') {
      slots[slot] = {
        timeSlot: slot,
        location: 'offscreen_cairo',
        activity: tpl.goal,
        availability: 'offscreen',
      };
    } else if (slot === tpl.busySlot) {
      slots[slot] = {
        timeSlot: slot,
        location: loc,
        activity: tpl.busyActivity,
        availability: 'busy_brief',
      };
    } else {
      slots[slot] = {
        timeSlot: slot,
        location: loc,
        activity: tpl.goal,
        availability: 'available',
      };
    }
  }

  return {
    npcId,
    day,
    mood: tpl.mood,
    personalGoal: tpl.goal,
    slots,
  };
}

export interface OffscreenTickInput {
  day: number;
  timeSlot: TimeSlot;
  playerLocation: LocationId;
  events: readonly WorldEvent[];
  beliefs: readonly CharacterBelief[];
  relationships: readonly RelationshipRecord[];
}

export interface OffscreenTickResult {
  events: WorldEvent[];
  beliefs: CharacterBelief[];
  relationships: RelationshipRecord[];
  generatedBeat: OffscreenWorldBeat | null;
}

/**
 * Advances the living world independently of the player.
 * Even if the player never speaks to anyone, NPCs live their day, exchange
 * beliefs, and evolve NPC-to-NPC relationships.
 */
export function simulateOffscreenWorldTick(
  input: OffscreenTickInput
): OffscreenTickResult {
  const candidate = getOffscreenBeats().find(
    (entry) => entry.slot === input.timeSlot
  );

  if (!candidate) {
    return {
      events: [...input.events],
      beliefs: [...input.beliefs],
      relationships: [...input.relationships],
      generatedBeat: null,
    };
  }

  const eventId = `offscreen_d${input.day}_${input.timeSlot}_${candidate.actors[0]}_${candidate.actors[1]}`;
  if (input.events.some((e) => e.id === eventId)) {
    return {
      events: [...input.events],
      beliefs: [...input.beliefs],
      relationships: [...input.relationships],
      generatedBeat: null,
    };
  }

  const [actorA, actorB] = candidate.actors;
  const witnesses: string[] = [actorA, actorB];
  if (input.playerLocation === candidate.location) {
    witnesses.push('player');
  }

  const nextEvents = recordWorldEvent(input.events, {
    id: eventId,
    type: 'npc_autonomous_interaction',
    day: input.day,
    timeSlot: input.timeSlot,
    location: candidate.location,
    actors: [actorA, actorB],
    witnesses,
    tags: ['life_matrix', 'offscreen_world', candidate.proposition],
  });

  let nextBeliefs = recordBelief(input.beliefs, {
    observerId: actorA,
    proposition: candidate.proposition,
    value: candidate.propositionValue,
    source: 'witnessed',
    confidence: 0.95,
    observedDay: input.day,
  });
  nextBeliefs = recordBelief(nextBeliefs, {
    observerId: actorB,
    proposition: candidate.proposition,
    value: candidate.propositionValue,
    source: 'witnessed',
    confidence: 0.95,
    observedDay: input.day,
  });

  // Update symmetric NPC-to-NPC relationships (independent of player).
  let nextRelationships = adjustRelationship(input.relationships, {
    fromId: actorA,
    toId: actorB,
    familiarityDelta: candidate.relationshipDelta.familiarity,
    affectionDelta: candidate.relationshipDelta.affection,
    trustDelta: candidate.relationshipDelta.trust,
    respectDelta: candidate.relationshipDelta.respect,
  });
  nextRelationships = adjustRelationship(nextRelationships, {
    fromId: actorB,
    toId: actorA,
    familiarityDelta: candidate.relationshipDelta.familiarity,
    affectionDelta: candidate.relationshipDelta.affection,
    trustDelta: candidate.relationshipDelta.trust,
    respectDelta: candidate.relationshipDelta.respect,
  });

  const beat: OffscreenWorldBeat = {
    id: eventId,
    day: input.day,
    timeSlot: input.timeSlot,
    location: candidate.location,
    actors: candidate.actors,
    summary: candidate.summary,
    proposition: candidate.proposition,
    propositionValue: candidate.propositionValue,
    relationshipDelta: candidate.relationshipDelta,
  };

  return {
    events: nextEvents,
    beliefs: nextBeliefs,
    relationships: nextRelationships,
    generatedBeat: beat,
  };
}
