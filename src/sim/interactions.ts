import type { ActorEntity } from './cast';
import {
  getActiveContentRegistry,
  getLocationDef,
  resolveLocationSpawnPosition,
} from './contentRegistry';
import {
  hasAccessToInteriorLocation,
  type PropertyPortfolioState,
  type PropertyUnit,
} from './propertyMarket';
import { getNpcPresenceAtTime, getNpcsInLocation } from './schedules';
import type {
  ActiveDialogue,
  BilingualText,
  FurnitureItem,
  InteractableDefinition,
  InteractableId,
  InteractableModalTarget,
  InteractionChannel,
  Language,
  LocationId,
  NpcId,
  Point2D,
  TimeSlot,
} from './types';

export const PROACTIVE_WALKUP_APPROACH_SPEED = 2.15;
export const PROACTIVE_ARRIVAL_STOP_FACTOR = 0.72;
export const DIALOGUE_EXIT_HYSTERESIS_FACTOR = 1.15;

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
  transitMapOpen?: boolean;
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
      state.creationStudioOpen ||
      state.transitMapOpen
  );
}

/**
 * Single canonical truth for whether the living Cairo simulation (real-time clock,
 * non-conversing NPCs, passersby, and ambient street motion) should pause.
 * Full-screen modals pause the world; in-world conversations keep Cairo alive
 * and pause ONLY the specific NPC you are speaking with.
 */
export function isWorldSimulationPaused(state: WorldLockInput): boolean {
  return Boolean(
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
      state.creationStudioOpen ||
      state.transitMapOpen
  );
}

export function distance2D(a: Point2D, b: Point2D): number {
  return Math.hypot(a.x - b.x, a.z - b.z);
}

export type VenueResolutionOutcome =
  | { kind: 'enter_interior'; targetLocation: LocationId }
  | { kind: 'fallback_modal'; modal: InteractableModalTarget; venueId?: LocationId }
  | { kind: 'denied_property_access'; notice: BilingualText };

/**
 * Interior-First + Ownership-Guarded + Automatic UI Fallback Resolver:
 * 1. If the target requires property ownership/lease, strictly verify portfolio access.
 * 2. If a real 3D interior location exists in ContentRegistry, ALWAYS enter the interior first.
 * 3. If NO interior exists (e.g. sidewalk kiosk/newsstand), dynamically default automatically
 *    to opening the configured UI modal.
 */
export function resolveVenueInteraction(params: {
  interiorLocation?: LocationId;
  fallbackModal?: InteractableModalTarget;
  venueId?: LocationId;
  requiresPropertyAccess?: LocationId;
  requiresPensionStay?: boolean;
  requiresNpcHomeInvite?: LocationId;
  lockedNotice?: BilingualText;
  portfolio: PropertyPortfolioState;
  propertyCatalog: readonly PropertyUnit[];
  day?: number;
  pensionPaidUntilDay?: number;
  invitedNpcHomeIds?: readonly LocationId[];
}): VenueResolutionOutcome {
  if (
    params.requiresPropertyAccess &&
    !hasAccessToInteriorLocation(
      params.portfolio,
      params.propertyCatalog,
      params.requiresPropertyAccess
    )
  ) {
    const targetDef = getLocationDef(params.requiresPropertyAccess);
    return {
      kind: 'denied_property_access',
      notice: params.lockedNotice ?? targetDef?.lockedNotice ?? {
        ar: 'هذا المسكن خاص ولا تملكه أو تستأجره حالياً.',
        en: 'This residence is private — you do not currently lease or own it.',
      },
    };
  }

  if (
    params.requiresPensionStay &&
    (params.pensionPaidUntilDay ?? 0) < (params.day ?? 1)
  ) {
    const targetDef = params.interiorLocation
      ? getLocationDef(params.interiorLocation)
      : undefined;
    return {
      kind: 'denied_property_access',
      notice: params.lockedNotice ?? targetDef?.lockedNotice ?? {
        ar: 'غرفة النزلاء مغلقة — تحدث مع صاحب البنسيون في صالة الاستقبال لحجز مبيت الليلة أولاً.',
        en: 'The guest room is locked — speak with the pension proprietor at reception to book a night first.',
      },
    };
  }

  if (
    params.requiresNpcHomeInvite &&
    !(params.invitedNpcHomeIds ?? []).includes(params.requiresNpcHomeInvite)
  ) {
    const targetDef = getLocationDef(params.requiresNpcHomeInvite);
    return {
      kind: 'denied_property_access',
      notice: params.lockedNotice ?? targetDef?.lockedNotice ?? {
        ar: 'هذا بيت خاص — لا يصح الدخول إلا بدعوة من صاحبه.',
        en: 'This is a private home — you may only enter upon invitation.',
      },
    };
  }

  if (params.interiorLocation && getLocationDef(params.interiorLocation)) {
    return {
      kind: 'enter_interior',
      targetLocation: params.interiorLocation,
    };
  }

  if (params.fallbackModal) {
    return {
      kind: 'fallback_modal',
      modal: params.fallbackModal,
      venueId: params.venueId,
    };
  }

  return {
    kind: 'denied_property_access',
    notice: {
      ar: 'هذا المكان غير مفتوح للدخول حالياً.',
      en: 'This venue is not currently accessible.',
    },
  };
}

/**
 * Truthful Ownership-Aware Location Name:
 * NEVER displays "Your Apartment / شقتك" unless the player truly owns or leases it!
 */
export function resolveTruthfulLocationName(params: {
  locationId: LocationId;
  language: Language;
  portfolio: PropertyPortfolioState;
  propertyCatalog: readonly PropertyUnit[];
}): string {
  const def = getLocationDef(params.locationId);
  if (!def) return params.locationId;

  const hasAccess = hasAccessToInteriorLocation(
    params.portfolio,
    params.propertyCatalog,
    params.locationId
  );

  if (hasAccess && def.ownedName) {
    return def.ownedName[params.language];
  }
  if (!hasAccess && def.unownedName) {
    return def.unownedName[params.language];
  }
  return def.name[params.language];
}

/**
 * Truthful Ownership-Aware Interactable Prompt Label:
 * Inspects live property tenancy, pension booking, and NPC home invitations before naming any door.
 */
export function resolveTruthfulInteractableLabel(params: {
  interactable: InteractableDefinition;
  language: Language;
  portfolio: PropertyPortfolioState;
  propertyCatalog: readonly PropertyUnit[];
  day?: number;
  pensionPaidUntilDay?: number;
  invitedNpcHomeIds?: readonly LocationId[];
}): string | undefined {
  const { interactable, language, portfolio, propertyCatalog } = params;
  const action = interactable.action;

  if (action && (action.type === 'portal' || action.type === 'venue_access')) {
    if (action.requiresPropertyAccess) {
      const hasAccess = hasAccessToInteriorLocation(
        portfolio,
        propertyCatalog,
        action.requiresPropertyAccess
      );
      if (hasAccess && interactable.ownedLabel) {
        return interactable.ownedLabel[language];
      }
      if (!hasAccess && interactable.unownedLabel) {
        return interactable.unownedLabel[language];
      }
    }

    if (action.requiresPensionStay) {
      const hasStay = (params.pensionPaidUntilDay ?? 0) >= (params.day ?? 1);
      if (hasStay && interactable.ownedLabel) {
        return interactable.ownedLabel[language];
      }
      if (!hasStay && interactable.unownedLabel) {
        return interactable.unownedLabel[language];
      }
    }

    if (action.requiresNpcHomeInvite) {
      const isInvited = (params.invitedNpcHomeIds ?? []).includes(
        action.requiresNpcHomeInvite
      );
      if (isInvited && interactable.ownedLabel) {
        return interactable.ownedLabel[language];
      }
      if (!isInvited && interactable.unownedLabel) {
        return interactable.unownedLabel[language];
      }
    }
  }

  return interactable.label?.[language];
}

export interface NpcProximityResult {
  inRange: boolean;
  distance: number;
  interactionRadius: number;
  npcLocation: LocationId | null;
  npcPosition: Point2D | null;
}

export function isNpcWithinProximity(params: {
  npcId: NpcId;
  playerLocation: LocationId;
  playerPosition: Point2D;
  timeSlot: TimeSlot;
  day?: number;
  minuteOfDay?: number;
  npcPositionOverride?: Point2D;
  radiusMultiplier?: number;
}): NpcProximityResult {
  const placement = getNpcPresenceAtTime(
    params.npcId,
    params.timeSlot,
    params.day ?? 1,
    params.minuteOfDay
  );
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

export function shouldAutoCloseActiveDialogue(params: {
  activeDialogue: ActiveDialogue | null;
  playerLocation: LocationId;
  playerPosition: Point2D;
  timeSlot: TimeSlot;
  day?: number;
  minuteOfDay?: number;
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
    day: params.day,
    minuteOfDay: params.minuteOfDay,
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
  const actor = registry.namedActorsById[id];
  return Boolean(
    actor &&
      ((actor.weeklySchedule && actor.weeklySchedule.length > 0) ||
        actor.schedule)
  );
}

export function getInteractablesForLocation(
  location: LocationId,
  furniture?: readonly FurnitureItem[],
  timeSlot: TimeSlot = 'morning',
  day = 1,
  minuteOfDay?: number
): InteractableDefinition[] {
  const registry = getActiveContentRegistry();
  const statics = registry.staticInteractables
    .filter((item) => item.location === location)
    .map((item) => resolveDynamicPosition(item, furniture));

  const npcs: InteractableDefinition[] = getNpcsInLocation(
    location,
    timeSlot,
    day,
    minuteOfDay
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
  timeSlot: TimeSlot = 'morning',
  day = 1,
  minuteOfDay?: number
): InteractableDefinition | undefined {
  if (isKnownNpcId(id)) {
    const placement = getNpcPresenceAtTime(id as NpcId, timeSlot, day, minuteOfDay);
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

export type NearbyInteractionTarget =
  | {
      kind: 'interactable';
      id: InteractableId;
      distance: number;
      isNpc: boolean;
    }
  | {
      kind: 'passerby';
      actor: ActorEntity;
      distance: number;
      isNpc: true;
    };

export interface RankedInteractableMatch {
  interactable: InteractableDefinition;
  distance: number;
  score: number;
}

const NPC_FOREGROUND_TIE_BIAS = 0.35;

/**
 * Finds all in-range interactables (static landmarks + named NPCs using live 3D
 * coordinates when available), ranked cleanly so an NPC standing right in front
 * of a doorway takes Slot 0 (E) while the doorway behind them stays reachable on Slot 1 (F).
 */
export function findNearbyInteractables(
  location: LocationId,
  playerPosition: Point2D,
  furniture?: readonly FurnitureItem[],
  timeSlot: TimeSlot = 'morning',
  day = 1,
  minuteOfDay?: number,
  liveNpcPositions?: Record<string, Point2D>,
  maxCount = 2
): RankedInteractableMatch[] {
  const candidates = getInteractablesForLocation(
    location,
    furniture,
    timeSlot,
    day,
    minuteOfDay
  );
  const inRange: RankedInteractableMatch[] = [];

  for (const item of candidates) {
    const resolvedPos =
      item.kind === 'npc' && liveNpcPositions?.[item.id]
        ? liveNpcPositions[item.id]
        : item.position;
    const dist = distance2D(playerPosition, resolvedPos);
    if (dist <= item.interactionRadius) {
      const score = item.kind === 'npc' ? dist - NPC_FOREGROUND_TIE_BIAS : dist;
      inRange.push({
        interactable:
          resolvedPos === item.position
            ? item
            : { ...item, position: resolvedPos },
        distance: dist,
        score,
      });
    }
  }

  inRange.sort((a, b) => a.score - b.score || a.distance - b.distance);
  return inRange.slice(0, Math.max(1, maxCount));
}

/**
 * Combines in-range interactables (doors, landmarks, named NPCs) and an optional
 * in-range passerby into up to `maxCount` simultaneous interaction slots (E and F).
 */
export function rankNearbyInteractionTargets(params: {
  location: LocationId;
  playerPosition: Point2D;
  furniture?: readonly FurnitureItem[];
  timeSlot?: TimeSlot;
  day?: number;
  minuteOfDay?: number;
  liveNpcPositions?: Record<string, Point2D>;
  nearbyPasserby?: { actor: ActorEntity; distance: number } | null;
  maxCount?: number;
}): NearbyInteractionTarget[] {
  const maxCount = Math.max(1, params.maxCount ?? 2);
  const matches = findNearbyInteractables(
    params.location,
    params.playerPosition,
    params.furniture,
    params.timeSlot ?? 'morning',
    params.day ?? 1,
    params.minuteOfDay,
    params.liveNpcPositions,
    maxCount + 1
  );

  const scored: Array<{ target: NearbyInteractionTarget; score: number }> =
    matches.map((m) => ({
      target: {
        kind: 'interactable',
        id: m.interactable.id,
        distance: m.distance,
        isNpc: m.interactable.kind === 'npc',
      },
      score: m.score,
    }));

  if (params.nearbyPasserby) {
    scored.push({
      target: {
        kind: 'passerby',
        actor: params.nearbyPasserby.actor,
        distance: params.nearbyPasserby.distance,
        isNpc: true,
      },
      score: params.nearbyPasserby.distance - NPC_FOREGROUND_TIE_BIAS * 0.5,
    });
  }

  scored.sort(
    (a, b) => a.score - b.score || a.target.distance - b.target.distance
  );
  return scored.slice(0, maxCount).map((entry) => entry.target);
}

export function getNearbyTargetsSignature(
  targets: readonly NearbyInteractionTarget[]
): string {
  if (targets.length === 0) return '';
  return targets
    .map((t) => (t.kind === 'interactable' ? `i:${t.id}` : `p:${t.actor.id}`))
    .join('|');
}

export function findNearestInteractable(
  location: LocationId,
  playerPosition: Point2D,
  furniture?: readonly FurnitureItem[],
  timeSlot: TimeSlot = 'morning',
  day = 1,
  minuteOfDay?: number,
  liveNpcPositions?: Record<string, Point2D>
): InteractableDefinition | null {
  const matches = findNearbyInteractables(
    location,
    playerPosition,
    furniture,
    timeSlot,
    day,
    minuteOfDay,
    liveNpcPositions,
    1
  );
  return matches[0]?.interactable ?? null;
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
  day?: number;
  minuteOfDay?: number;
  channel?: InteractionChannel;
  locked: boolean;
  allowActiveDialogueContinuation?: boolean;
  activeDialogueSpeakerId?: string | null;
  furniture?: readonly FurnitureItem[];
  /** Live autonomous NPC position (when an NPC has walked from their schedule anchor). */
  targetPositionOverride?: Point2D;
}

export function evaluateInteractionGate(
  params: EvaluateInteractionGateParams
): InteractionGateResult {
  const slot: TimeSlot = params.timeSlot ?? 'morning';
  const interactable = getInteractableById(
    params.interactableId,
    params.furniture,
    slot,
    params.day ?? 1,
    params.minuteOfDay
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
    const inStaticRange = isWithinInteractionRange(
      params.playerPosition,
      interactable
    );
    const inLiveRange =
      params.targetPositionOverride !== undefined &&
      distance2D(params.playerPosition, params.targetPositionOverride) <=
        interactable.interactionRadius + 0.35;
    if (!inStaticRange && !inLiveRange) {
      return { allowed: false, reason: 'out_of_range' };
    }
  }

  return { allowed: true, interactable };
}
