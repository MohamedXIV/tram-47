import { getNamedActor } from './cast';
import { knowsFact, type KnowledgeEntry } from './knowledge';
import {
  getPropertyById,
  type PropertyPortfolioState,
  type PropertyUnit,
} from './propertyMarket';
import { deriveSocialTier, isSocialTierAtLeast, type SocialTier } from './social';
import type {
  BilingualText,
  LocationId,
  NpcId,
  RelationshipRecord,
} from './types';

/**
 * Pure TypeScript NPC Episodic Memory, Stateful Follow-Up Hooks & Epistemic Truth System
 *
 * Tracks what each NPC genuinely remembers about the player:
 * - Whether they have EVER met before (`interactionCount > 0`)
 * - Where & when they first met (`firstMetDay`, `firstMetLocation`)
 * - Last spoken time/location/topic
 * - Concrete episodic events (`exchanged_names`, `player_shared_job`,
 *   `player_shared_residence`, `used_service`, `asked_directions`, `shared_rumor`)
 * - Stateful Follow-Up Hooks (`directions_followup`, `milestone_congrats`,
 *   `lodging_checkin`, `service_followup`) with lifecycle (`pending` -> `resolved`/`expired`)
 * - Per-NPC anti-repetition clause history (`recentClauseIds`)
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
  | 'invited_to_home'
  | 'resolved_followup';

export interface NpcMemoryEvent {
  kind: NpcMemoryEventKind;
  day: number;
  location: LocationId;
  detail?: string;
}

export type NpcFollowUpHookKind =
  | 'directions_followup'
  | 'milestone_congrats'
  | 'lodging_checkin'
  | 'service_followup';

export type NpcFollowUpHookStatus = 'pending' | 'resolved' | 'expired';

export interface NpcFollowUpHook {
  id: string;
  kind: NpcFollowUpHookKind;
  tag: string;
  subjectId: string;
  subjectLabel: BilingualText;
  createdDay: number;
  status: NpcFollowUpHookStatus;
  minTierForDeepAsk?: SocialTier;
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
  followUpHooks?: NpcFollowUpHook[];
  recentClauseIds?: string[];
}

const MAX_EVENTS_PER_NPC = 16;
const MAX_HOOKS_PER_NPC = 12;
const MAX_RECENT_CLAUSES_PER_NPC = 24;
const HOOK_EXPIRY_DAYS = 7;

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
    followUpHooks: m.followUpHooks
      ? m.followUpHooks.map((h) => ({
          ...h,
          subjectLabel: { ...h.subjectLabel },
        }))
      : [],
    recentClauseIds: m.recentClauseIds ? [...m.recentClauseIds] : [],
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
      ...cloneNpcMemories(memories),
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
        followUpHooks: [],
        recentClauseIds: [],
      },
    ];
  }

  const next = cloneNpcMemories(memories);
  const existing = next[idx];
  let events = existing.events;
  if (params.eventKind) {
    events = appendUniqueRecentEvent(events, {
      kind: params.eventKind,
      day: params.day,
      location: params.location,
      detail: params.eventDetail,
    });
  }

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

  const next = cloneNpcMemories(memories);
  const existing = next[idx];
  const events = appendUniqueRecentEvent(existing.events, {
    kind: params.eventKind,
    day: params.day,
    location: params.location,
    detail: params.eventDetail,
  });

  next[idx] = {
    ...existing,
    lastSpokenDay: params.day,
    lastSpokenMinute: minute,
    lastLocation: params.location,
    events,
  };
  return next;
}

/**
 * Adds a stateful episodic follow-up hook to an NPC's memory (deduplicated by kind+subjectId while pending).
 */
export function addNpcFollowUpHook(
  memories: readonly NpcMemoryRecord[],
  params: {
    npcId: NpcId;
    kind: NpcFollowUpHookKind;
    tag: string;
    subjectId: string;
    subjectLabel: BilingualText;
    day: number;
    minuteOfDay?: number;
    location?: LocationId;
    minTierForDeepAsk?: SocialTier;
  }
): NpcMemoryRecord[] {
  const next = cloneNpcMemories(memories);
  let idx = next.findIndex((m) => m.npcId === params.npcId);

  if (idx === -1) {
    next.push({
      npcId: params.npcId,
      interactionCount: 1,
      firstMetDay: params.day,
      firstMetLocation: params.location ?? 'alley',
      lastSpokenDay: params.day,
      lastSpokenMinute: Math.floor(params.minuteOfDay ?? 480),
      lastLocation: params.location ?? 'alley',
      events: [],
      followUpHooks: [],
      recentClauseIds: [],
    });
    idx = next.length - 1;
  }

  const rec = next[idx];
  const hooks = rec.followUpHooks ? [...rec.followUpHooks] : [];
  const alreadyPending = hooks.some(
    (h) =>
      h.status === 'pending' &&
      h.kind === params.kind &&
      h.subjectId === params.subjectId
  );
  if (alreadyPending) {
    return next;
  }

  const newHook: NpcFollowUpHook = {
    id: `hook_${params.npcId}_${params.kind}_${params.subjectId}_d${params.day}`,
    kind: params.kind,
    tag: params.tag,
    subjectId: params.subjectId,
    subjectLabel: { ...params.subjectLabel },
    createdDay: params.day,
    status: 'pending',
    minTierForDeepAsk: params.minTierForDeepAsk ?? 'acquaintance',
  };

  hooks.push(newHook);
  rec.followUpHooks =
    hooks.length > MAX_HOOKS_PER_NPC
      ? hooks.slice(hooks.length - MAX_HOOKS_PER_NPC)
      : hooks;

  return next;
}

/**
 * Marks an NPC's follow-up hook as `resolved` (permanently closing it so they never nag again).
 */
export function resolveNpcFollowUpHook(
  memories: readonly NpcMemoryRecord[],
  npcId: NpcId,
  hookId: string
): NpcMemoryRecord[] {
  const next = cloneNpcMemories(memories);
  const rec = next.find((m) => m.npcId === npcId);
  if (!rec || !rec.followUpHooks) return next;

  rec.followUpHooks = rec.followUpHooks.map((h) =>
    h.id === hookId ? { ...h, status: 'resolved' } : h
  );
  return next;
}

/**
 * Returns the highest-priority pending follow-up hook ready to trigger on a conversation with this NPC:
 * - `milestone_congrats`: eligible immediately (same day or later, up to HOOK_EXPIRY_DAYS)
 * - `directions_followup`: eligible immediately if the player already visited `subjectId`, OR on a later day (`currentDay > createdDay`)
 * - `lodging_checkin` / `service_followup`: eligible starting on the next day (`currentDay > createdDay`)
 */
export function getPendingFollowUpHook(
  memories: readonly NpcMemoryRecord[],
  npcId: NpcId,
  currentDay: number,
  visitedPlaceIds?: readonly string[]
): NpcFollowUpHook | null {
  const rec = getNpcMemory(memories, npcId);
  if (!rec?.followUpHooks || rec.followUpHooks.length === 0) return null;

  const visitedSet = new Set(visitedPlaceIds ?? []);
  const eligible = rec.followUpHooks.filter((h) => {
    if (h.status !== 'pending') return false;
    if (currentDay - h.createdDay > HOOK_EXPIRY_DAYS) return false;

    if (h.kind === 'milestone_congrats') {
      return currentDay >= h.createdDay;
    }
    if (h.kind === 'directions_followup') {
      return currentDay > h.createdDay || visitedSet.has(h.subjectId);
    }
    // lodging_checkin / service_followup trigger on subsequent days
    return currentDay > h.createdDay;
  });

  if (eligible.length === 0) return null;

  const priorityOrder: Record<NpcFollowUpHookKind, number> = {
    milestone_congrats: 4,
    directions_followup: 3,
    lodging_checkin: 2,
    service_followup: 1,
  };
  eligible.sort((a, b) => {
    const diff = priorityOrder[b.kind] - priorityOrder[a.kind];
    if (diff !== 0) return diff;
    return b.createdDay - a.createdDay;
  });
  return eligible[0];
}

/**
 * Propagates a positive player life milestone (new job, promotion, royal title, new lease/property)
 * as a `milestone_congrats` hook ONLY to NPCs who genuinely know or have met the player
 * (maintaining strict epistemic fog-of-war — complete strangers never magically congratulate you!).
 */
export function propagateMilestoneHookToKnownNpcs(
  memories: readonly NpcMemoryRecord[],
  ledger: readonly KnowledgeEntry[],
  relationships: readonly RelationshipRecord[],
  params: {
    tag: string;
    subjectId: string;
    subjectLabel: BilingualText;
    day: number;
    minuteOfDay: number;
    location: LocationId;
    excludeNpcId?: NpcId;
    minTier?: SocialTier;
  }
): NpcMemoryRecord[] {
  let next = cloneNpcMemories(memories);
  const minTier = params.minTier ?? 'recognized';
  const relByNpc = new Map<NpcId, RelationshipRecord>();
  for (const rel of relationships) {
    if (rel.toId === 'player') {
      relByNpc.set(rel.fromId, rel);
    }
  }

  const candidateNpcIds = new Set<NpcId>();
  for (const m of next) {
    if (m.interactionCount > 0) candidateNpcIds.add(m.npcId);
  }
  for (const npcId of relByNpc.keys()) {
    candidateNpcIds.add(npcId);
  }

  for (const npcId of candidateNpcIds) {
    if (npcId === params.excludeNpcId) continue;
    const rel = relByNpc.get(npcId);
    const tier: SocialTier = rel ? deriveSocialTier(rel) : 'stranger';
    const knowsName = doesNpcKnowPlayerName(ledger, next, npcId);
    if (!isSocialTierAtLeast(tier, minTier) && !knowsName) continue;

    next = addNpcFollowUpHook(next, {
      npcId,
      kind: 'milestone_congrats',
      tag: params.tag,
      subjectId: params.subjectId,
      subjectLabel: params.subjectLabel,
      day: params.day,
      minuteOfDay: params.minuteOfDay,
      location: params.location,
      minTierForDeepAsk: 'acquaintance',
    });
  }

  return next;
}

/**
 * Appends recently spoken clause IDs to a specific NPC's anti-repetition ring buffer
 * so the same NPC never repeats phrases back-to-back across conversations.
 */
export function appendNpcRecentClauses(
  memories: readonly NpcMemoryRecord[],
  npcId: NpcId,
  clauseIds: readonly string[],
  context?: { day: number; minuteOfDay: number; location: LocationId }
): NpcMemoryRecord[] {
  if (clauseIds.length === 0) return cloneNpcMemories(memories);
  const next = cloneNpcMemories(memories);
  let idx = next.findIndex((m) => m.npcId === npcId);

  if (idx === -1) {
    next.push({
      npcId,
      interactionCount: 0,
      firstMetDay: context?.day ?? 1,
      firstMetLocation: context?.location ?? 'alley',
      lastSpokenDay: context?.day ?? 1,
      lastSpokenMinute: Math.floor(context?.minuteOfDay ?? 480),
      lastLocation: context?.location ?? 'alley',
      events: [],
      followUpHooks: [],
      recentClauseIds: [],
    });
    idx = next.length - 1;
  }

  const prev = next[idx].recentClauseIds ?? [];
  const merged = [...prev, ...clauseIds];
  next[idx].recentClauseIds =
    merged.length > MAX_RECENT_CLAUSES_PER_NPC
      ? merged.slice(merged.length - MAX_RECENT_CLAUSES_PER_NPC)
      : merged;
  return next;
}

export function getNpcRecentClauseIds(
  memories: readonly NpcMemoryRecord[],
  npcId: NpcId
): string[] {
  return [...(getNpcMemory(memories, npcId)?.recentClauseIds ?? [])];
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
