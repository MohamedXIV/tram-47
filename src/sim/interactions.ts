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
      state.barberSalonOpen
  );
}

export function distance2D(a: Point2D, b: Point2D): number {
  return Math.hypot(a.x - b.x, a.z - b.z);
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
