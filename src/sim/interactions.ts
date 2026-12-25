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
  const dist = distance2D(params.playerPosition, npcPosition);
  const effectiveRadius =
    placement.interactionRadius * (params.radiusMultiplier ?? 1);
  return {
    inRange: dist <= effectiveRadius,
    distance: dist,
    interactionRadius: placement.interactionRadius,
    npcLocation: placement.location,
    npcPosition,
  };
}

/**
 * Computes the target world point where an approaching NPC stops right in front
 * of the player (within `interactionRadius * PROACTIVE_ARRIVAL_STOP_FACTOR`).
 */
export function computeProactiveApproachStopPoint(
  npcStart: Point2D,
  playerPos: Point2D,
  interactionRadius: number
): Point2D {
  const dx = npcStart.x - playerPos.x;
  const dz = npcStart.z - playerPos.z;
  const dist = Math.hypot(dx, dz);
  const desiredGap = Math.max(
    0.75,
    interactionRadius * PROACTIVE_ARRIVAL_STOP_FACTOR
  );
  if (dist <= desiredGap || dist < 0.001) {
    return { ...npcStart };
  }
  const ux = dx / dist;
  const uz = dz / dist;
  return {
    x: playerPos.x + ux * desiredGap,
    z: playerPos.z + uz * desiredGap,
  };
}

/**
 * Advances a 2D point toward a target point at `speed` units/sec for `dt` seconds.
 */
export function stepPointToward(
  current: Point2D,
  target: Point2D,
  speed: number,
  dt: number
): { position: Point2D; arrived: boolean } {
  const dx = target.x - current.x;
  const dz = target.z - current.z;
  const dist = Math.hypot(dx, dz);
  const maxStep = Math.max(0, speed * dt);
  if (dist <= maxStep || dist <= 0.04) {
    return { position: { ...target }, arrived: true };
  }
  const ratio = maxStep / dist;
  return {
    position: {
      x: current.x + dx * ratio,
      z: current.z + dz * ratio,
    },
    arrived: false,
  };
}

export function getInteractablesForLocation(
  location: LocationId,
  furniture?: readonly FurnitureItem[],
  timeSlot: TimeSlot = 'morning'
): InteractableDefinition[] {
  const registry = getActiveContentRegistry();
  const base = registry.staticInteractables
    .filter((item) => item.location === location)
    .map((item) => {
      if (item.dynamicPositionFurnitureId && furniture) {
        const furn = furniture.find(
          (f) => f.id === item.dynamicPositionFurnitureId
        );
        if (furn) {
          return {
            ...item,
            position: { x: furn.x, z: furn.z },
          };
        }
      }
      return item;
    });

  // Dynamic NPC presence from data-driven schedules (content/npcs/cairo_cast.json + mods)
  const npcsHere = getNpcsInLocation(location, timeSlot).map((presence) => ({
    id: `npc_${presence.npcId}`,
    location: presence.location,
    kind: 'npc' as const,
    position: presence.position,
    interactionRadius: presence.interactionRadius,
    supportedChannels: ['in_person'] as InteractionChannel[],
    action: { type: 'talk_npc' as const, npcId: presence.npcId },
    iconKey: 'message',
  }));

  return [...base, ...npcsHere];
}

export function getInteractableById(
  id: InteractableId,
  furniture?: readonly FurnitureItem[],
  timeSlot: TimeSlot = 'morning'
): InteractableDefinition | undefined {
  const registry = getActiveContentRegistry();
  const foundStatic = registry.staticInteractablesById[id];
  if (foundStatic) {
    if (foundStatic.dynamicPositionFurnitureId && furniture) {
      const furn = furniture.find(
        (f) => f.id === foundStatic.dynamicPositionFurnitureId
      );
      if (furn) {
        return {
          ...foundStatic,
          position: { x: furn.x, z: furn.z },
        };
      }
    }
    return foundStatic;
  }

  // Dynamic NPC interactable lookup (`npc_<npcId>`)
  if (id.startsWith('npc_')) {
    const npcId = id.slice(4);
    const presence = getNpcPresenceAtTime(npcId, timeSlot);
    if (presence) {
      return {
        id,
        location: presence.location,
        kind: 'npc',
        position: presence.position,
        interactionRadius: presence.interactionRadius,
        supportedChannels: ['in_person'],
        action: { type: 'talk_npc', npcId },
        iconKey: 'message',
      };
    }
  }

  return undefined;
}

export function findNearestInteractable(
  location: LocationId,
  playerPos: Point2D,
  furniture?: readonly FurnitureItem[],
  timeSlot: TimeSlot = 'morning'
): InteractableDefinition | null {
  const candidates = getInteractablesForLocation(location, furniture, timeSlot);
  let best: InteractableDefinition | null = null;
  let bestDist = Number.POSITIVE_INFINITY;

  for (const item of candidates) {
    const d = distance2D(playerPos, item.position);
    if (d <= item.interactionRadius && d < bestDist) {
      best = item;
      bestDist = d;
    }
  }

  return best;
}

export interface InteractionValidationResult {
  allowed: boolean;
  reason?:
    | 'not_found'
    | 'wrong_location'
    | 'channel_unsupported'
    | 'out_of_range';
  distance?: number;
  interactable?: InteractableDefinition;
}

export function validateInteraction(params: {
  interactableId: InteractableId;
  playerLocation: LocationId;
  playerPosition: Point2D;
  channel: InteractionChannel;
  furniture?: readonly FurnitureItem[];
  timeSlot?: TimeSlot;
}): InteractionValidationResult {
  const def = getInteractableById(
    params.interactableId,
    params.furniture,
    params.timeSlot ?? 'morning'
  );
  if (!def) {
    return { allowed: false, reason: 'not_found' };
  }

  if (!def.supportedChannels.includes(params.channel)) {
    return {
      allowed: false,
      reason: 'channel_unsupported',
      interactable: def,
    };
  }

  if (params.channel === 'in_person') {
    if (def.location !== params.playerLocation) {
      return {
        allowed: false,
        reason: 'wrong_location',
        interactable: def,
      };
    }

    const dist = distance2D(params.playerPosition, def.position);
    if (dist > def.interactionRadius) {
      return {
        allowed: false,
        reason: 'out_of_range',
        distance: dist,
        interactable: def,
      };
    }

    return { allowed: true, distance: dist, interactable: def };
  }

  return { allowed: true, interactable: def };
}
