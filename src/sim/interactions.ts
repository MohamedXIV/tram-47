import {
  getActiveContentRegistry,
  resolveLocationSpawnPosition,
} from './contentRegistry';
import { getNpcPresenceAtTime, getNpcsInLocation } from './schedules';
import type {
  ActiveDialogue,
  FurnitureItem,
  InteractableDefinition,
  InteractableId,
  InteractionChannel,
  LocationId,
  NpcId,
  Point2D,
  TimeSlot,
} from './types';

export const PROACTIVE_WALKUP_APPROACH_SPEED = 2.15;
export const PROACTIVE_ARRIVAL_STOP_FACTOR = 0.72;
export const DIALOGUE_EXIT_HYSTERESIS_FACTOR = 1.15;

/**
 * Dynamic proxy over ContentRegistry location spawn positions for backwards compatibility.
 */
export const SPAWN_POSITIONS: Record<LocationId, Point2D> = new Proxy(
  {} as Record<LocationId, Point2D>,
  {
    get(_target, prop: string | symbol) {
      if (typeof prop !== 'string') return undefined;
      return resolveLocationSpawnPosition(prop);
    },
    ownKeys() {
      return Object.keys(getActiveContentRegistry().locationsById);
    },
    getOwnPropertyDescriptor(_target, prop: string | symbol) {
      if (typeof prop !== 'string') return undefined;
      const loc = getActiveContentRegistry().locationsById[prop];
      if (!loc) return undefined;
      return { configurable: true, enumerable: true, value: { ...loc.spawnPosition } };
    },
  }
);

export interface WorldLockInput {
  activeDialogue: ActiveDialogue | null;
  newspaperOpen: boolean;
  officeOpen: boolean;
  shopOpen: boolean;
  shopfrontOpen?: boolean;
  savesOpen: boolean;
  settingsOpen?: boolean;
  characterCreationOpen?: boolean;
  rankSheetOpen?: boolean;
  mainMenuOpen?: boolean;
  barberSalonOpen?: boolean;
  creationStudioOpen?: boolean;
}

/**
 * Single canonical truth for whether world movement and new spatial interactions
 * are locked by an active conversation or modal session.
 */
export function isWorldInputLocked(state: WorldLockInput): boolean {
  return Boolean(
    state.activeDialogue ||
      state.newspaperOpen ||
      state.officeOpen ||
      state.shopOpen ||
      state.shopfrontOpen ||
      state.savesOpen ||
      state.settingsOpen ||
      state.characterCreationOpen ||
      state.rankSheetOpen ||
      state.mainMenuOpen ||
      state.barberSalonOpen ||
      state.creationStudioOpen
  );
}

export function distance2D(a: Point2D, b: Point2D): number {
  return Math.hypot(a.x - b.x, a.z - b.z);
}

export interface NpcProximityResult {
  inRange: boolean;
  distance: number;
  interactionRadius: number;
  npcLocation: LocationId | null;
  npcPosition: Point2D | null;
}

/**
 * Phase 8 (T-34 — Strict Spatial Proximity):
 * Canonical check for whether the player is physically within an NPC's
 * in-person interaction radius in the same scene (respecting live approaching positions).
 */
export function isNpcWithinProximity(params: {
  npcId: NpcId;
  playerLocation: LocationId;
  playerPosition: Point2D;
  timeSlot: TimeSlot;
  npcPositionOverride?: Point2D;
  radiusMultiplier?: number;
}): NpcProximityResult {
  const placement = getNpcPresenceAtTime(params.npcId, params.timeSlot);
  if (!placement) {
    return {
      inRange: false,
      distance: Number.POSITIVE_INFINITY,
      interactionRadius: 0,
      npcLocation: null,
      npcPosition: null,
    };
  }
  const npcPosition = params.npcPositionOverride ?? placement.position;
  if (placement.location !== params.playerLocation) {
    return {
      inRange: false,
      distance: Number.POSITIVE_INFINITY,
      interactionRadius: placement.interactionRadius,
      npcLocation: placement.location,
      npcPosition,
    };
  }
  const distance = distance2D(params.playerPosition, npcPosition);
  const effectiveRadius =
    placement.interactionRadius * (params.radiusMultiplier ?? 1);
  return {
    inRange: distance <= effectiveRadius,
    distance,
    interactionRadius: placement.interactionRadius,
    npcLocation: placement.location,
    npcPosition,
  };
}

/**
 * Phase 8 (T-34): Auto-closes an active in-person dialogue if the player
 * leaves the speaker's proximity radius (phone calls bypass spatial distance).
 */
export function shouldAutoCloseActiveDialogue(params: {
  activeDialogue: ActiveDialogue | null;
  playerLocation: LocationId;
  playerPosition: Point2D;
  timeSlot: TimeSlot;
  npcPositionOverride?: Point2D;
  graceMultiplier?: number;
}): boolean {
  const dlg = params.activeDialogue;
  if (!dlg) return false;
  if (dlg.channel === 'phone') return false;
  if (dlg.speakerActor) {
    if (!params.npcPositionOverride) return false;
    return (
      distance2D(params.playerPosition, params.npcPositionOverride) >
      2.4 * (params.graceMultiplier ?? DIALOGUE_EXIT_HYSTERESIS_FACTOR)
    );
  }
  const check = isNpcWithinProximity({
    npcId: dlg.speakerId as NpcId,
    playerLocation: params.playerLocation,
    playerPosition: params.playerPosition,
    timeSlot: params.timeSlot,
    npcPositionOverride: params.npcPositionOverride ?? dlg.npcPositionOverride,
    radiusMultiplier: params.graceMultiplier ?? DIALOGUE_EXIT_HYSTERESIS_FACTOR,
  });
  return !check.inRange;
}

function resolveDynamicPosition(
  item: InteractableDefinition,
  furniture?: readonly FurnitureItem[]
): InteractableDefinition {
  if (item.dynamicPositionFurnitureId && furniture) {
    const piece = furniture.find(
      (f) => f.id === item.dynamicPositionFurnitureId
    );
    if (piece) {
      return {
        ...item,
        position: { x: piece.x, z: piece.z },
      };
    }
  }
  return item;
}

function isKnownNpcId(id: string): boolean {
  const registry = getActiveContentRegistry();
  return Boolean(registry.namedActorsById[id]?.schedule);
}

/**
 * Store Truth; Derive Semantics:
 * Resolves live interactables for a location purely from ContentRegistry
 * (static interactables + scheduled NPCs + furniture-linked positions).
 */
export function getInteractablesForLocation(
  location: LocationId,
  furniture?: readonly FurnitureItem[],
  timeSlot: TimeSlot = 'morning'
): InteractableDefinition[] {
  const registry = getActiveContentRegistry();
  const statics = registry.staticInteractables
    .filter((item) => item.location === location)
    .map((item) => resolveDynamicPosition(item, furniture));

  const npcs: InteractableDefinition[] = getNpcsInLocation(
    location,
    timeSlot
  ).map((placement) => ({
    id: placement.npcId,
    location: placement.location,
    kind: 'npc',
    iconKey: 'message',
    position: placement.position,
    interactionRadius: placement.interactionRadius,
    supportedChannels: ['in_person'],
    action: { type: 'talk_npc', npcId: placement.npcId },
  }));

  return [...statics, ...npcs];
}

export function getInteractableById(
  id: InteractableId,
  furniture?: readonly FurnitureItem[],
  timeSlot: TimeSlot = 'morning'
): InteractableDefinition | undefined {
  if (isKnownNpcId(id)) {
    const placement = getNpcPresenceAtTime(id as NpcId, timeSlot);
    if (!placement) return undefined;
    return {
      id,
      location: placement.location,
      kind: 'npc',
      iconKey: 'message',
      position: placement.position,
      interactionRadius: placement.interactionRadius,
      supportedChannels: ['in_person'],
      action: { type: 'talk_npc', npcId: id },
    };
  }

  const base = getActiveContentRegistry().staticInteractablesById[id];
  if (!base) return undefined;
  return resolveDynamicPosition(base, furniture);
}

export function isWithinInteractionRange(
  playerPosition: Point2D,
  target: InteractableDefinition
): boolean {
  return distance2D(playerPosition, target.position) <= target.interactionRadius;
}

export function findNearestInteractable(
  location: LocationId,
  playerPosition: Point2D,
  furniture?: readonly FurnitureItem[],
  timeSlot: TimeSlot = 'morning'
): InteractableDefinition | null {
  const candidates = getInteractablesForLocation(location, furniture, timeSlot);
  let nearest: InteractableDefinition | null = null;
  let nearestDist = Number.POSITIVE_INFINITY;

  for (const item of candidates) {
    const dist = distance2D(playerPosition, item.position);
    if (dist <= item.interactionRadius && dist < nearestDist) {
      nearest = item;
      nearestDist = dist;
    }
  }

  return nearest;
}

export type InteractionDenialReason =
  | 'unknown_interactable'
  | 'not_present'
  | 'session_locked'
  | 'wrong_location'
  | 'out_of_range'
  | 'channel_unsupported';

export type InteractionGateResult =
  | { allowed: true; interactable: InteractableDefinition }
  | { allowed: false; reason: InteractionDenialReason };

export interface EvaluateInteractionGateParams {
  interactableId: InteractableId;
  playerLocation: LocationId;
  playerPosition: Point2D;
  timeSlot?: TimeSlot;
  channel?: InteractionChannel;
  locked: boolean;
  allowActiveDialogueContinuation?: boolean;
  activeDialogueSpeakerId?: string | null;
  furniture?: readonly FurnitureItem[];
}

export function evaluateInteractionGate(
  params: EvaluateInteractionGateParams
): InteractionGateResult {
  const slot: TimeSlot = params.timeSlot ?? 'morning';
  const interactable = getInteractableById(
    params.interactableId,
    params.furniture,
    slot
  );

  if (!interactable) {
    if (isKnownNpcId(params.interactableId)) {
      return { allowed: false, reason: 'not_present' };
    }
    return { allowed: false, reason: 'unknown_interactable' };
  }

  const continuingSameSpeaker =
    Boolean(params.allowActiveDialogueContinuation) &&
    params.activeDialogueSpeakerId === params.interactableId;

  if (params.locked && !continuingSameSpeaker) {
    return { allowed: false, reason: 'session_locked' };
  }

  const channel: InteractionChannel = params.channel ?? 'in_person';
  if (!interactable.supportedChannels.includes(channel)) {
    return { allowed: false, reason: 'channel_unsupported' };
  }

  if (channel === 'in_person') {
    if (interactable.location !== params.playerLocation) {
      return { allowed: false, reason: 'wrong_location' };
    }
    if (!isWithinInteractionRange(params.playerPosition, interactable)) {
      return { allowed: false, reason: 'out_of_range' };
    }
  }

  return { allowed: true, interactable };
}
