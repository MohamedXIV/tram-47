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

export const SPAWN_POSITIONS: Record<LocationId, Point2D> = {
  street: { x: -4.2, z: 0.4 },
  staircase: { x: -2.4, z: 0.35 },
  apartment: { x: -1.4, z: -0.6 },
};

export const RETURN_TO_STREET_POSITION: Point2D = { x: -1.5, z: 0.4 };
export const RETURN_TO_STAIRCASE_FROM_APT_POSITION: Point2D = { x: 2.3, z: 0.35 };

const STATIC_INTERACTABLES: readonly InteractableDefinition[] = [
  // Street — 1947 Cairo Sidewalk Landmarks
  {
    id: 'tram_stop',
    location: 'street',
    kind: 'transit',
    position: { x: -6.2, z: 0.4 },
    interactionRadius: 2.1,
    supportedChannels: ['in_person'],
  },
  {
    id: 'building_door',
    location: 'street',
    kind: 'door',
    position: { x: -1.5, z: 0.4 },
    interactionRadius: 1.8,
    supportedChannels: ['in_person'],
  },
  {
    id: 'newspaper_stand',
    location: 'street',
    kind: 'object',
    position: { x: 3.4, z: 0.9 },
    interactionRadius: 2.0,
    supportedChannels: ['in_person'],
  },
  {
    id: 'zamalek_shop',
    location: 'street',
    kind: 'shop',
    position: { x: 7.2, z: 0.9 },
    interactionRadius: 2.3,
    supportedChannels: ['in_person'],
  },
  // Staircase — 1947 Building Landing Hub
  {
    id: 'staircase_street_door',
    location: 'staircase',
    kind: 'door',
    position: { x: -3.2, z: 0.35 },
    interactionRadius: 1.75,
    supportedChannels: ['in_person'],
  },
  {
    id: 'staircase_apt_door',
    location: 'staircase',
    kind: 'door',
    position: { x: 3.1, z: 0.35 },
    interactionRadius: 1.85,
    supportedChannels: ['in_person'],
  },
  // Apartment — Second-Floor Flat Landmarks
  {
    id: 'apt_exit_door',
    location: 'apartment',
    kind: 'door',
    position: { x: -2.9, z: -0.8 },
    interactionRadius: 1.65,
    supportedChannels: ['in_person'],
  },
  {
    id: 'apt_bed',
    location: 'apartment',
    kind: 'bed',
    position: { x: 1.6, z: 1.2 },
    interactionRadius: 1.75,
    supportedChannels: ['in_person'],
  },
  {
    id: 'apt_newspaper_table',
    location: 'apartment',
    kind: 'object',
    position: { x: -2.2, z: 1.6 },
    interactionRadius: 1.75,
    supportedChannels: ['in_person'],
  },
] as const;

const NPC_INTERACTABLE_IDS = new Set<string>([
  'amm_hassan',
  'madame_amina',
  'nadia',
]);

export interface WorldLockInput {
  activeDialogue: ActiveDialogue | null;
  newspaperOpen: boolean;
  officeOpen: boolean;
  shopOpen: boolean;
  savesOpen: boolean;
  settingsOpen?: boolean;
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
      state.savesOpen ||
      state.settingsOpen
  );
}

export function distance2D(a: Point2D, b: Point2D): number {
  return Math.hypot(a.x - b.x, a.z - b.z);
}

/**
 * Store Truth; Derive Semantics:
 * Resolves live interactables for a location, deriving NPC presence from daily
 * schedules and the apartment newspaper position from radio_table coordinates.
 */
export function getInteractablesForLocation(
  location: LocationId,
  furniture?: readonly FurnitureItem[],
  timeSlot: TimeSlot = 'morning'
): InteractableDefinition[] {
  const statics = STATIC_INTERACTABLES.filter(
    (item) => item.location === location
  ).map((item) => {
    if (item.id === 'apt_newspaper_table' && furniture) {
      const radioTable = furniture.find((f) => f.id === 'radio_table');
      if (radioTable) {
        return {
          ...item,
          position: { x: radioTable.x, z: radioTable.z },
        };
      }
    }
    return item;
  });

  const npcs: InteractableDefinition[] = getNpcsInLocation(
    location,
    timeSlot
  ).map((placement) => ({
    id: placement.npcId,
    location: placement.location,
    kind: 'npc',
    position: placement.position,
    interactionRadius: placement.interactionRadius,
    supportedChannels: ['in_person'],
  }));

  return [...statics, ...npcs];
}

export function getInteractableById(
  id: InteractableId,
  furniture?: readonly FurnitureItem[],
  timeSlot: TimeSlot = 'morning'
): InteractableDefinition | undefined {
  if (NPC_INTERACTABLE_IDS.has(id)) {
    const placement = getNpcPresenceAtTime(id as NpcId, timeSlot);
    if (!placement) return undefined;
    return {
      id,
      location: placement.location,
      kind: 'npc',
      position: placement.position,
      interactionRadius: placement.interactionRadius,
      supportedChannels: ['in_person'],
    };
  }

  const base = STATIC_INTERACTABLES.find((item) => item.id === id);
  if (!base) return undefined;
  if (base.id === 'apt_newspaper_table' && furniture) {
    const radioTable = furniture.find((f) => f.id === 'radio_table');
    if (radioTable) {
      return {
        ...base,
        position: { x: radioTable.x, z: radioTable.z },
      };
    }
  }
  return base;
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
    if (NPC_INTERACTABLE_IDS.has(params.interactableId)) {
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
