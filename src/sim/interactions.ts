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
  hara_alley: { x: -1.4, z: 0.4 },
  hara_room: { x: -1.2, z: -0.4 },
  street: { x: -4.2, z: 0.4 },
  staircase: { x: -2.4, z: 0.35 },
  apartment: { x: -1.4, z: -0.6 },
  villa_garden: { x: -3.2, z: 0.4 },
  villa_salon: { x: -1.4, z: -0.5 },
};

export const RETURN_TO_STREET_POSITION: Point2D = { x: -1.5, z: 0.4 };
export const RETURN_TO_STAIRCASE_FROM_APT_POSITION: Point2D = { x: 2.3, z: 0.35 };
export const RETURN_TO_HARA_FROM_ROOM_POSITION: Point2D = { x: -1.8, z: 0.4 };

const STATIC_INTERACTABLES: readonly InteractableDefinition[] = [
  // Tier 1: Hara Sha'biya — 1947 Old Cairo Alley Landmarks
  {
    id: 'hara_room_door',
    location: 'hara_alley',
    kind: 'door',
    position: { x: -1.8, z: 0.4 },
    interactionRadius: 1.8,
    supportedChannels: ['in_person'],
  },
  {
    id: 'hara_news_board',
    location: 'hara_alley',
    kind: 'object',
    position: { x: 2.6, z: 0.85 },
    interactionRadius: 1.9,
    supportedChannels: ['in_person'],
  },
  {
    id: 'hara_tram_gate',
    location: 'hara_alley',
    kind: 'transit',
    position: { x: 5.8, z: 0.4 },
    interactionRadius: 2.0,
    supportedChannels: ['in_person'],
  },
  // Tier 1: Hara Rooftop Room Landmarks
  {
    id: 'hara_exit_door',
    location: 'hara_room',
    kind: 'door',
    position: { x: -2.6, z: -0.6 },
    interactionRadius: 1.65,
    supportedChannels: ['in_person'],
  },
  {
    id: 'hara_bed',
    location: 'hara_room',
    kind: 'bed',
    position: { x: 1.6, z: 1.0 },
    interactionRadius: 1.75,
    supportedChannels: ['in_person'],
  },
  {
    id: 'hara_newspaper_crate',
    location: 'hara_room',
    kind: 'object',
    position: { x: -1.6, z: 1.4 },
    interactionRadius: 1.75,
    supportedChannels: ['in_person'],
  },
  // Tier 2: Effendiya Street — 1947 Cairo Sidewalk Landmarks
  {
    id: 'street_to_hara_gate',
    location: 'street',
    kind: 'transit',
    position: { x: -8.2, z: 0.4 },
    interactionRadius: 2.0,
    supportedChannels: ['in_person'],
  },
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
    interactionRadius: 2.1,
    supportedChannels: ['in_person'],
  },
  {
    id: 'neighborhood_shopfront',
    location: 'street',
    kind: 'shop',
    position: { x: 9.4, z: 0.9 },
    interactionRadius: 2.2,
    supportedChannels: ['in_person'],
  },
  // Tier 2: Staircase — 1947 Building Landing Hub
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
  // Tier 2: Apartment — Second-Floor Flat Landmarks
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
  // Tier 3: Garden City / Zamalek Villa Landmarks
  {
    id: 'villa_street_gate',
    location: 'villa_garden',
    kind: 'transit',
    position: { x: -5.4, z: 0.4 },
    interactionRadius: 2.0,
    supportedChannels: ['in_person'],
  },
  {
    id: 'villa_salon_door',
    location: 'villa_garden',
    kind: 'door',
    position: { x: 2.2, z: 0.4 },
    interactionRadius: 1.9,
    supportedChannels: ['in_person'],
  },
  {
    id: 'villa_exit_door',
    location: 'villa_salon',
    kind: 'door',
    position: { x: -2.9, z: -0.8 },
    interactionRadius: 1.7,
    supportedChannels: ['in_person'],
  },
  {
    id: 'villa_bed',
    location: 'villa_salon',
    kind: 'bed',
    position: { x: 2.0, z: 1.2 },
    interactionRadius: 1.8,
    supportedChannels: ['in_person'],
  },
  {
    id: 'villa_newspaper_desk',
    location: 'villa_salon',
    kind: 'object',
    position: { x: -1.8, z: 1.5 },
    interactionRadius: 1.8,
    supportedChannels: ['in_person'],
  },
] as const;

const NPC_INTERACTABLE_IDS = new Set<string>([
  'moallem_abdo',
  'umm_ibrahim',
  'amm_hassan',
  'madame_amina',
  'nadia',
]);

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
