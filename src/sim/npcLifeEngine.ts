import {
  deriveTimeSlotFromMinute,
  getWeekdayIdForDay,
  isFridayHoliday,
  MINUTES_PER_DAY,
  normalizeMinuteOfDay,
} from './clock';
import { getAllNamedActors, type ActorEntity } from './cast';
import { getLocationDef } from './contentRegistry';
import type { NpcAvailability } from './lifeMatrix';
import {
  applyUtilityAiAndSocializing,
  deriveNpcMood,
} from './npcUtilityAi';
import type {
  BilingualText,
  DialogueServiceAction,
  LocationId,
  NpcId,
  NpcIntentPhase,
  NpcLiveRuntimeState,
  NpcNeedsState,
  Point2D,
  TimeSlot,
  WeekdayId,
} from './types';

/**
 * Autonomous Goal-Driven Living NPC Simulation Engine
 *
 * Every named NPC (core & secondary, including barbers, tailors, shopkeepers,
 * and office colleagues/supervisors) operates on a real Purpose + Destination model:
 * - A real home residence (`homeLocationId`) and optional workplace (`workplaceLocationId`)
 * - Weekly & minute-based schedules (differentiating workdays vs. Friday holiday)
 * - Dynamic needs (`energy`, `sustenance`, `duty`, `social`, `leisure`)
 * - Concrete Activity Stations & Departure Destinations (ZERO aimless back-and-forth pacing!):
 *   1. `arriving`: walks in from the doorway/tram edge to their activity station
 *   2. `performing_activity`: stays calmly focused at their real station (counter, desk, chair, stop)
 *   3. `tending_station`: rare, purposeful brief step to a secondary work spot (once every ~36 min), then returns calmly
 *   4. `departing_to_exit`: in the final minutes before their next schedule block in another location,
 *      physically walks to the scene's exit door/edge heading toward their next destination!
 */

export interface WeeklyScheduleBlock {
  startMinute: number;
  endMinute: number;
  days: readonly ('all' | 'workday' | 'friday' | WeekdayId)[];
  location: LocationId;
  position: Point2D;
  patrolMinX?: number;
  patrolMaxX?: number;
  interactionRadius: number;
  activity: string;
  goalLabel: BilingualText;
  isOnDuty?: boolean;
  availability?: NpcAvailability;
}

export interface ResolvedScheduleBlock {
  startMinute: number;
  endMinute: number;
  location: LocationId;
  position: Point2D;
  patrolMinX?: number;
  patrolMaxX?: number;
  interactionRadius: number;
  activity: string;
  goalLabel: BilingualText;
  isOnDuty: boolean;
  availability: NpcAvailability;
}

function matchesDayFilter(
  days: WeeklyScheduleBlock['days'],
  weekday: WeekdayId
): boolean {
  if (days.includes('all')) return true;
  if (days.includes(weekday)) return true;
  if (weekday === 'fri' && days.includes('friday')) return true;
  if (weekday !== 'fri' && days.includes('workday')) return true;
  return false;
}

function isMinuteInRange(
  minute: number,
  startMinute: number,
  endMinute: number
): boolean {
  const m = normalizeMinuteOfDay(minute);
  if (startMinute <= endMinute) {
    return m >= startMinute && m < endMinute;
  }
  // Overnight wrap (e.g. 22:00 -> 06:00)
  return m >= startMinute || m < endMinute;
}

function minutesElapsedInRange(
  minute: number,
  startMinute: number
): number {
  const m = normalizeMinuteOfDay(minute);
  if (m >= startMinute) return m - startMinute;
  return MINUTES_PER_DAY - startMinute + m;
}

function minutesRemainingInRange(
  minute: number,
  endMinute: number
): number {
  const m = normalizeMinuteOfDay(minute);
  if (endMinute >= m) return endMinute - m;
  return MINUTES_PER_DAY - m + endMinute;
}

export function resolveScheduleBlockForActor(
  actor: ActorEntity,
  day: number,
  minuteOfDay: number
): ResolvedScheduleBlock | null {
  const weekday = getWeekdayIdForDay(day);
  const minute = normalizeMinuteOfDay(minuteOfDay);

  if (actor.weeklySchedule && actor.weeklySchedule.length > 0) {
    // Prefer specific weekday/friday rules over generic 'all' rules
    const matching = actor.weeklySchedule.filter(
      (b) =>
        matchesDayFilter(b.days, weekday) &&
        isMinuteInRange(minute, b.startMinute, b.endMinute)
    );
    const preferred =
      matching.find((b) => !b.days.includes('all')) ?? matching[0];
    if (preferred) {
      return {
        startMinute: preferred.startMinute,
        endMinute: preferred.endMinute,
        location: preferred.location,
        position: { ...preferred.position },
        patrolMinX: preferred.patrolMinX,
        patrolMaxX: preferred.patrolMaxX,
        interactionRadius: preferred.interactionRadius,
        activity: preferred.activity,
        goalLabel: preferred.goalLabel,
        isOnDuty: Boolean(preferred.isOnDuty),
        availability: preferred.availability ?? 'available',
      };
    }
  }

  // Fallback to legacy 5-slot schedule so custom Creation Studio NPCs always work seamlessly
  const slot: TimeSlot = deriveTimeSlotFromMinute(minute);
  const slotEntry = actor.schedule?.[slot];
  if (slotEntry) {
    const slotBounds: Record<TimeSlot, [number, number]> = {
      morning: [360, 510],
      commute: [510, 600],
      work: [600, 990],
      evening: [990, 1260],
      night: [1260, 360],
    };
    const [startMinute, endMinute] = slotBounds[slot];
    return {
      startMinute,
      endMinute,
      location: slotEntry.location,
      position: { ...slotEntry.position },
      interactionRadius: slotEntry.interactionRadius,
      activity: slotEntry.activity,
      goalLabel: {
        ar: actor.homeLocationId
          ? 'في مشوار يومي بالحي'
          : 'يقضي شؤونه اليومية',
        en: 'Going about daily errands',
      },
      isOnDuty:
        Boolean(actor.workplaceLocationId) &&
        slotEntry.location === actor.workplaceLocationId,
      availability: slot === 'work' ? 'busy_brief' : 'available',
    };
  }

  // Off-hours / asleep at home residence
  if (actor.homeLocationId) {
    return {
      startMinute: 1260,
      endMinute: 360,
      location: actor.homeLocationId,
      position: { x: 0, z: 0.6 },
      interactionRadius: 2.0,
      activity: 'resting_at_home',
      goalLabel: {
        ar: 'يرتاح في مسكنه',
        en: 'Resting at home',
      },
      isOnDuty: false,
      availability: 'offscreen',
    };
  }

  return null;
}

/**
 * Looks ahead to the NPC's next scheduled block so they know their next destination
 * and physically walk to the scene's exit when it is time to leave.
 */
export function resolveNextScheduleBlock(
  actor: ActorEntity,
  day: number,
  currentBlock: ResolvedScheduleBlock
): ResolvedScheduleBlock | null {
  const probeMinute = normalizeMinuteOfDay(currentBlock.endMinute + 1);
  const wrapsNextDay = currentBlock.endMinute < currentBlock.startMinute || probeMinute < currentBlock.startMinute;
  const probeDay = wrapsNextDay ? day + 1 : day;
  return resolveScheduleBlockForActor(actor, probeDay, probeMinute);
}

/**
 * Resolves the real door or street-edge portal for an NPC entering or leaving a scene.
 */
export function resolveScenePortalPosition(
  location: LocationId,
  anchor: Point2D,
  peerLocationId?: LocationId | null
): Point2D {
  const def = getLocationDef(location);
  if (!def) {
    return { x: anchor.x >= 0 ? 5.6 : -5.6, z: anchor.z };
  }
  if (peerLocationId && def.returnPositions && def.returnPositions[peerLocationId]) {
    const doorPos = def.returnPositions[peerLocationId];
    return { x: doorPos.x, z: Math.max(0.55, anchor.z) };
  }
  if (!def.isExterior) {
    // Interiors and staircases enter/exit through their real door at spawnPosition
    return { x: def.spawnPosition.x, z: def.spawnPosition.z };
  }
  // Exteriors enter/exit via the nearest avenue edge or tram/gate side
  const exitX = anchor.x <= 0 ? -6.2 : 6.2;
  return { x: exitX, z: Math.max(0.55, anchor.z) };
}

function clampNeed(v: number): number {
  return Math.max(0, Math.min(100, Math.round(v)));
}

export function evolveNpcNeeds(
  prev: NpcNeedsState | undefined,
  minuteOfDay: number,
  deltaMinutes: number,
  isAtHome: boolean,
  isOnDuty: boolean,
  isFriday: boolean
): NpcNeedsState {
  const m = normalizeMinuteOfDay(minuteOfDay);
  const hours = Math.max(0, deltaMinutes) / 60;

  const base: NpcNeedsState = prev ?? {
    energy: m >= 360 && m < 720 ? 88 : m >= 720 && m < 1140 ? 64 : 38,
    sustenance: m >= 420 && m < 540 ? 78 : m >= 780 && m < 900 ? 55 : 70,
    duty: isFriday ? 85 : isOnDuty ? 60 : 75,
    social: m >= 1020 ? 52 : 70,
    leisure: isFriday ? 65 : 58,
  };

  if (hours <= 0) return { ...base };

  return {
    energy: clampNeed(base.energy + (isAtHome ? hours * 14 : -hours * 4.5)),
    sustenance: clampNeed(base.sustenance + (isAtHome ? hours * 10 : -hours * 5)),
    duty: clampNeed(base.duty + (isOnDuty ? hours * 12 : -hours * 2)),
    social: clampNeed(base.social + (!isOnDuty && !isAtHome ? hours * 8 : -hours * 3)),
    leisure: clampNeed(base.leisure + (isFriday || !isOnDuty ? hours * 7 : -hours * 4)),
  };
}

function actorHash(actorId: string): number {
  let hash = 0;
  for (let i = 0; i < actorId.length; i += 1) {
    hash = (hash * 31 + actorId.charCodeAt(i)) | 0;
  }
  return Math.abs(hash);
}

/**
 * Goal-Driven Station & Secondary-Task Positioning (ZERO aimless ping-pong pacing).
 *
 * - Default (~88% of block): stays calmly grounded at their primary activity station (`anchor`).
 * - Brief purposeful errand (once every 36 in-game minutes, lasting 4 in-game minutes):
 *   if the station has a real workspace span (`patrolMinX..patrolMaxX`), steps once to
 *   a deterministic secondary task spot (e.g. shelf/counter/window), pauses there calmly,
 *   then returns to `anchor`.
 */
export function computeAutonomousTargetPosition(
  actor: ActorEntity,
  anchor: Point2D,
  patrolMinX: number | undefined,
  patrolMaxX: number | undefined,
  minuteOfDay: number
): Point2D {
  if (
    patrolMinX === undefined ||
    patrolMaxX === undefined ||
    Math.abs(patrolMaxX - patrolMinX) < 0.45
  ) {
    return { ...anchor };
  }

  const hash = actorHash(actor.id);
  const cycleMinutes = 36;
  const phaseInCycle = (Math.floor(normalizeMinuteOfDay(minuteOfDay)) + (hash % cycleMinutes)) % cycleMinutes;

  // Stay settled at primary activity station for 32 out of every 36 in-game minutes
  if (phaseInCycle < 32) {
    return { ...anchor };
  }

  // Brief 4-minute purposeful step to secondary side of workstation (deterministic per hour)
  const hourBucket = Math.floor(normalizeMinuteOfDay(minuteOfDay) / cycleMinutes);
  const useFarEdge = (hourBucket + hash) % 2 === 0;
  const secondaryX = useFarEdge
    ? Math.max(patrolMinX, anchor.x - (anchor.x - patrolMinX) * 0.7)
    : Math.min(patrolMaxX, anchor.x + (patrolMaxX - anchor.x) * 0.7);

  return {
    x: Number(secondaryX.toFixed(2)),
    z: anchor.z,
  };
}

export function resolveNpcLiveState(
  actor: ActorEntity,
  day: number,
  minuteOfDay: number,
  prevState?: NpcLiveRuntimeState,
  deltaMinutes = 0
): NpcLiveRuntimeState | null {
  const block = resolveScheduleBlockForActor(actor, day, minuteOfDay);
  if (!block) return null;

  const nextBlock = resolveNextScheduleBlock(actor, day, block);
  const nextLocDef = nextBlock ? getLocationDef(nextBlock.location) : undefined;
  const nextDestinationLabel: BilingualText | null =
    nextBlock && nextBlock.location !== block.location
      ? nextLocDef?.name ?? {
          ar: nextBlock.goalLabel.ar,
          en: nextBlock.goalLabel.en,
        }
      : null;

  const isAtHome = Boolean(
    actor.homeLocationId && block.location === actor.homeLocationId
  );
  const needs = evolveNpcNeeds(
    prevState?.needs,
    minuteOfDay,
    deltaMinutes,
    isAtHome,
    block.isOnDuty,
    isFridayHoliday(day)
  );

  const minutesSinceStart = minutesElapsedInRange(minuteOfDay, block.startMinute);
  const minutesUntilEnd = minutesRemainingInRange(minuteOfDay, block.endMinute);
  const sameLocation = Boolean(prevState && prevState.location === block.location);

  let intentPhase: NpcIntentPhase = 'performing_activity';
  let targetPosition: Point2D = { ...block.position };
  let activeGoalLabel: BilingualText = block.goalLabel;
  let position: Point2D = sameLocation && prevState
    ? { ...prevState.position }
    : { ...block.position };

  // 1. Departing to scene exit or real home/venue door when next scheduled destination is elsewhere
  if (
    nextBlock &&
    nextBlock.location !== block.location &&
    minutesUntilEnd <= 3
  ) {
    intentPhase = 'departing_to_exit';
    targetPosition = resolveScenePortalPosition(
      block.location,
      block.position,
      nextBlock.location
    );
    if (nextDestinationLabel) {
      activeGoalLabel = {
        ar: `في طريقه إلى ${nextDestinationLabel.ar}`,
        en: `Heading out toward ${nextDestinationLabel.en}`,
      };
    }
  } else if (!sameLocation && prevState && minutesSinceStart <= 2) {
    // 2. Arriving fresh from another location: enter from real doorway/edge and walk to station
    intentPhase = 'arriving';
    position = resolveScenePortalPosition(
      block.location,
      block.position,
      prevState.location
    );
    targetPosition = { ...block.position };
  } else {
    // 3. Calmly settled at primary station, with rare purposeful workstation tending
    targetPosition = computeAutonomousTargetPosition(
      actor,
      block.position,
      block.patrolMinX,
      block.patrolMaxX,
      minuteOfDay
    );
    const isAtPrimary =
      Math.hypot(
        targetPosition.x - block.position.x,
        targetPosition.z - block.position.z
      ) < 0.08;
    intentPhase = isAtPrimary ? 'performing_activity' : 'tending_station';
  }

  const mood = deriveNpcMood({
    needs,
    isOnDuty: block.isOnDuty,
    isFriday: isFridayHoliday(day),
    minuteOfDay,
  });

  const facingX: 1 | -1 =
    Math.abs(targetPosition.x - position.x) > 0.05
      ? targetPosition.x < position.x
        ? -1
        : 1
      : (prevState?.facingX ?? 1);

  return {
    npcId: actor.id,
    location: block.location,
    position,
    targetPosition,
    needs,
    mood,
    activeGoalId: block.activity,
    activeGoalLabel,
    activeBehavior:
      intentPhase === 'departing_to_exit' ? 'depart_portal' : 'schedule_station',
    intentPhase,
    facingX,
    nextLocationId:
      nextBlock && nextBlock.location !== block.location
        ? nextBlock.location
        : null,
    nextDestinationLabel,
    availability: block.availability,
    isOnDuty: block.isOnDuty,
    lastUpdatedMinute: Math.floor(normalizeMinuteOfDay(minuteOfDay)),
  };
}

export function evaluateAllNpcLiveStates(
  day: number,
  minuteOfDay: number,
  prevStates?: Record<NpcId, NpcLiveRuntimeState>,
  deltaMinutes = 0
): Record<NpcId, NpcLiveRuntimeState> {
  const actors = Object.values(getAllNamedActors());
  const rawStates: Record<NpcId, NpcLiveRuntimeState> = {};

  for (const actor of actors) {
    const resolved = resolveNpcLiveState(
      actor,
      day,
      minuteOfDay,
      prevStates?.[actor.id],
      deltaMinutes
    );
    if (resolved) {
      rawStates[actor.id] = resolved;
    }
  }

  const { nextStates } = applyUtilityAiAndSocializing({
    states: rawStates,
    prevStates,
    day,
    minuteOfDay,
    deltaMinutes,
  });
  return nextStates;
}

/**
 * Returns live, context-gated commercial/professional services an NPC can perform
 * RIGHT NOW inside their workplace (barber, tailor, furniture merchant, shopfront clerk,
 * or office supervisor starting today's dossier shift).
 */
export function getNpcAvailableServices(params: {
  actor: ActorEntity;
  playerLocation: LocationId;
  day: number;
  minuteOfDay: number;
  activeJobId: string | null;
  workedDay: number;
  pensionPaidUntilDay?: number;
  heldPropertyIds?: readonly string[];
}): DialogueServiceAction[] {
  const offerings = params.actor.serviceOfferings;
  if (!offerings || offerings.length === 0) return [];

  const m = normalizeMinuteOfDay(params.minuteOfDay);
  const friday = isFridayHoliday(params.day);
  const actions: DialogueServiceAction[] = [];

  for (const offering of offerings) {
    if (offering.venueLocationId !== params.playerLocation) {
      continue;
    }

    let available = true;
    let unavailableReason: BilingualText | undefined;

    if (offering.closedOnFriday && friday) {
      available = false;
      unavailableReason = {
        ar: 'اليوم الجمعة — إجازة رسمية، نتسامر فقط ونعمل صباح السبت.',
        en: 'It is Friday — closed for the weekly holiday; happy to chat, business resumes tomorrow.',
      };
    } else if (m < offering.openMinute || m >= offering.closeMinute) {
      available = false;
      unavailableReason = {
        ar: 'خارج ساعات العمل حالياً — تعال خلال مواعيد الدوام.',
        en: 'Outside working hours right now — come back during open hours.',
      };
    } else if (offering.kind === 'office_shift') {
      if (offering.jobId && params.activeJobId !== offering.jobId) {
        available = false;
        unavailableReason = {
          ar: 'هذا المكتب مخصص للمعيّنين على هذه الوظيفة في الجورنال.',
          en: 'Only appointed staff for this post may sign in for dossiers here.',
        };
      } else if (params.workedDay === params.day) {
        available = false;
        unavailableReason = {
          ar: 'أنهيت دوسيهات اليوم بالفعل — نراك صباح الغد.',
          en: 'You already completed today’s shift — see you tomorrow morning.',
        };
      }
    } else if (offering.kind === 'pension_lodging') {
      if ((params.pensionPaidUntilDay ?? 0) >= params.day) {
        available = false;
        unavailableReason = {
          ar: 'مبيتك محجوز ومدفوع لهذا اليوم — تفضل لغرفة النزلاء.',
          en: 'Your stay is already booked for today — head right into the guest room.',
        };
      }
    } else if (offering.kind === 'landlord_lease' && offering.propertyId) {
      if ((params.heldPropertyIds ?? []).includes(offering.propertyId)) {
        available = false;
        unavailableReason = {
          ar: 'تستأجر أو تملك هذه الوحدة بالفعل.',
          en: 'You already lease or own this unit.',
        };
      }
    }

    const suffix = offering.propertyId
      ? `_${offering.propertyId}`
      : offering.jobId
        ? `_${offering.jobId}`
        : '';

    actions.push({
      id: `${params.actor.id}_${offering.kind}${suffix}`,
      kind: offering.kind,
      modalTarget: offering.modalTarget,
      venueLocationId: offering.venueLocationId,
      jobId: offering.jobId,
      propertyId: offering.propertyId,
      pricePiasters: offering.pricePiasters,
      label: offering.label,
      available,
      unavailableReason,
    });
  }

  return actions;
}
