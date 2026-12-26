import { getNamedActor } from './cast';
import { knowsFact, type KnowledgeEntry } from './knowledge';
import {
  getPropertyById,
  type PropertyPortfolioState,
  type PropertyUnit,
} from './propertyMarket';
import type { LocationId, NpcId } from './types';

/**
 * Pure TypeScript NPC Episodic Memory & Epistemic Truth System
 *
 * Tracks what each NPC genuinely remembers about the player:
 * - Whether they have EVER met before (`interactionCount > 0`)
 * - Where & when they first met (`firstMetDay`, `firstMetLocation`)
 * - Last spoken time/location/topic
 * - Concrete episodic events (`exchanged_names`, `player_shared_job`,
 *   `player_shared_residence`, `used_service`, `asked_directions`, `shared_rumor`)
 *
 * Enforces strict epistemic honesty:
 * - No NPC may claim the player is their neighbor unless:
 *   (1) the NPC actually learned where the player lives, AND
 *   (2) the player's actual primary residence shares their building or district.
 * - No NPC may reference the player's job unless that NPC actually learned it.
 */

export type NpcMemoryEventKind =
  | 'first_meeting'
  | 'exchanged_names'
  | 'player_shared_job'
  | 'player_shared_residence'
  | 'asked_directions'
  | 'used_service'
  | 'shared_rumor'
  | 'booked_pension'
  | 'leased_property'
  | 'invited_to_home';

export interface NpcMemoryEvent {
  kind: NpcMemoryEventKind;
  day: number;
  location: LocationId;
  detail?: string;
}

export interface NpcMemoryRecord {
  npcId: NpcId;
  interactionCount: number;
  firstMetDay: number;
  firstMetLocation: LocationId;
  lastSpokenDay: number;
  lastSpokenMinute: number;
  lastLocation: LocationId;
  lastTopic?: string;
  events: NpcMemoryEvent[];
}

const MAX_EVENTS_PER_NPC = 16;

export function getNpcMemory(
  memories: readonly NpcMemoryRecord[],
  npcId: NpcId
): NpcMemoryRecord | undefined {
  return memories.find((m) => m.npcId === npcId);
}

export function hasNpcMetPlayer(
  memories: readonly NpcMemoryRecord[],
  npcId: NpcId
): boolean {
  const rec = getNpcMemory(memories, npcId);
  return Boolean(rec && rec.interactionCount > 0);
}

export function hasNpcMemoryEvent(
  memories: readonly NpcMemoryRecord[],
  npcId: NpcId,
  kind: NpcMemoryEventKind
): boolean {
  const rec = getNpcMemory(memories, npcId);
  return Boolean(rec && rec.events.some((e) => e.kind === kind));
}

export function cloneNpcMemories(
  memories: readonly NpcMemoryRecord[] | undefined
): NpcMemoryRecord[] {
  if (!memories) return [];
  return memories.map((m) => ({
    ...m,
    events: m.events.map((e) => ({ ...e })),
  }));
}

function appendUniqueRecentEvent(
  events: readonly NpcMemoryEvent[],
  nextEvent: NpcMemoryEvent
): NpcMemoryEvent[] {
  const duplicate = events.some(
    (e) =>
      e.kind === nextEvent.kind &&
      e.day === nextEvent.day &&
      e.location === nextEvent.location &&
      e.detail === nextEvent.detail
  );
  if (duplicate) return [...events];
  const merged = [...events, nextEvent];
  return merged.length > MAX_EVENTS_PER_NPC
    ? merged.slice(merged.length - MAX_EVENTS_PER_NPC)
    : merged;
}

export function recordNpcInteraction(
  memories: readonly NpcMemoryRecord[],
  params: {
    npcId: NpcId;
    day: number;
    minuteOfDay: number;
    location: LocationId;
    topic?: string;
    eventKind?: NpcMemoryEventKind;
    eventDetail?: string;
  }
): NpcMemoryRecord[] {
  const idx = memories.findIndex((m) => m.npcId === params.npcId);
  const minute = Math.floor(params.minuteOfDay);

  if (idx === -1) {
    let events: NpcMemoryEvent[] = [
      {
        kind: 'first_meeting',
        day: params.day,
        location: params.location,
      },
    ];
    if (params.eventKind && params.eventKind !== 'first_meeting') {
      events = appendUniqueRecentEvent(events, {
        kind: params.eventKind,
        day: params.day,
        location: params.location,
        detail: params.eventDetail,
      });
    }
    return [
      ...memories,
      {
        npcId: params.npcId,
        interactionCount: 1,
        firstMetDay: params.day,
        firstMetLocation: params.location,
        lastSpokenDay: params.day,
        lastSpokenMinute: minute,
        lastLocation: params.location,
        lastTopic: params.topic,
        events,
      },
    ];
  }

  const existing = memories[idx];
  let events = existing.events.map((e) => ({ ...e }));
  if (params.eventKind) {
    events = appendUniqueRecentEvent(events, {
      kind: params.eventKind,
      day: params.day,
      location: params.location,
      detail: params.eventDetail,
    });
  }

  const next = memories.map((m) => ({
    ...m,
    events: m.events.map((e) => ({ ...e })),
  }));
  next[idx] = {
    ...existing,
    interactionCount: existing.interactionCount + 1,
    lastSpokenDay: params.day,
    lastSpokenMinute: minute,
    lastLocation: params.location,
    lastTopic: params.topic ?? existing.lastTopic,
    events,
  };
  return next;
}

export function recordNpcMemoryEvent(
  memories: readonly NpcMemoryRecord[],
  params: {
    npcId: NpcId;
    day: number;
    minuteOfDay: number;
    location: LocationId;
    eventKind: NpcMemoryEventKind;
    eventDetail?: string;
  }
): NpcMemoryRecord[] {
  const idx = memories.findIndex((m) => m.npcId === params.npcId);
  const minute = Math.floor(params.minuteOfDay);

  if (idx === -1) {
    return recordNpcInteraction(memories, {
      npcId: params.npcId,
      day: params.day,
      minuteOfDay: minute,
      location: params.location,
      eventKind: params.eventKind,
      eventDetail: params.eventDetail,
    });
  }

  const existing = memories[idx];
  const events = appendUniqueRecentEvent(existing.events, {
    kind: params.eventKind,
    day: params.day,
    location: params.location,
    detail: params.eventDetail,
  });

  const next = memories.map((m) => ({
    ...m,
    events: m.events.map((e) => ({ ...e })),
  }));
  next[idx] = {
    ...existing,
    lastSpokenDay: params.day,
    lastSpokenMinute: minute,
    lastLocation: params.location,
    events,
  };
  return next;
}

export function doesNpcKnowPlayerName(
  ledger: readonly KnowledgeEntry[],
  memories: readonly NpcMemoryRecord[],
  npcId: NpcId
): boolean {
  return (
    knowsFact(ledger, npcId, 'player', 'name') ||
    hasNpcMemoryEvent(memories, npcId, 'exchanged_names')
  );
}

export function doesNpcKnowPlayerJob(
  ledger: readonly KnowledgeEntry[],
  memories: readonly NpcMemoryRecord[],
  npcId: NpcId
): boolean {
  return (
    knowsFact(ledger, npcId, 'player', 'occupation') ||
    hasNpcMemoryEvent(memories, npcId, 'player_shared_job')
  );
}

export function doesNpcKnowPlayerResidence(
  ledger: readonly KnowledgeEntry[],
  memories: readonly NpcMemoryRecord[],
  npcId: NpcId
): boolean {
  return (
    knowsFact(ledger, npcId, 'player', 'residence') ||
    hasNpcMemoryEvent(memories, npcId, 'player_shared_residence')
  );
}

/**
 * Checks whether the player ACTUALLY resides in the same building or district
 * as the given NPC (pure world truth, independent of whether the NPC knows yet).
 */
export function isPlayerActuallyInNpcNeighborhood(params: {
  npcId: NpcId;
  portfolio: PropertyPortfolioState;
  propertyCatalog: readonly PropertyUnit[];
}): boolean {
  const actor = getNamedActor(params.npcId);
  if (!actor) return false;
  const primaryHome = getPropertyById(
    params.propertyCatalog,
    params.portfolio.primaryResidenceId
  );
  if (!primaryHome) return false;

  if (actor.knowledgeProfile.homeDistrict === primaryHome.districtId) {
    return true;
  }
  if (
    actor.homeLocationId &&
    (actor.homeLocationId === primaryHome.sceneBinding.interiorLocation ||
      actor.homeLocationId === primaryHome.sceneBinding.exteriorLocation ||
      (actor.homeLocationId === 'staircase' &&
        primaryHome.sceneBinding.interiorLocation === 'apartment'))
  ) {
    return true;
  }
  return false;
}

/**
 * Strict epistemic gate: an NPC may ONLY treat or address the player as a neighbor
 * if BOTH:
 * 1. The NPC actually knows where the player lives (via KnowledgeLedger or memory), AND
 * 2. The player genuinely resides in the NPC's building or district.
 */
export function doesNpcKnowPlayerIsNeighbor(params: {
  npcId: NpcId;
  ledger: readonly KnowledgeEntry[];
  memories: readonly NpcMemoryRecord[];
  portfolio: PropertyPortfolioState;
  propertyCatalog: readonly PropertyUnit[];
}): boolean {
  if (!doesNpcKnowPlayerResidence(params.ledger, params.memories, params.npcId)) {
    return false;
  }
  return isPlayerActuallyInNpcNeighborhood({
    npcId: params.npcId,
    portfolio: params.portfolio,
    propertyCatalog: params.propertyCatalog,
  });
}
