import {
  getActiveContentRegistry,
  getLocationDef,
  getNpcScheduleEntry,
} from './contentRegistry';
import {
  getProactiveTemplate,
  interpolateComposerTokens,
  type ComposerCatalog,
} from '../narrative/dialogueComposer';
import {
  distance2D,
  PROACTIVE_ARRIVAL_STOP_FACTOR,
  PROACTIVE_WALKUP_APPROACH_SPEED,
} from './interactions';
import { resolveSpeakerDisplayName, type KnowledgeEntry } from './knowledge';
import { getRelationship } from './ledgers';
import { computeNavPath2D, getSceneNavigationProfile } from './navigation2d';
import { getNpcPresenceAtTime } from './schedules';
import {
  getPendingFollowUpHook,
  hasNpcMetPlayer,
  type NpcMemoryRecord,
} from './npcMemory';
import { canNpcPerceiveTarget } from './npcUtilityAi';
import { getUnsharedRumorForNpc, type RumorRecord } from './rumors';
import {
  deriveCrushStage,
  deriveSocialTier,
  isSocialTierAtLeast,
  type CrushStage,
} from './social';
import type {
  BilingualText,
  LocationId,
  NpcId,
  NpcLiveRuntimeState,
  Point2D,
  RelationshipRecord,
  TimeSlot,
} from './types';

/**
 * Perception-Driven Proactive NPC Initiation & A* Walk-Up Engine
 *
 * Allows NPCs present in the player's current location (resolved from live
 * `npcRuntimeStates` & `minuteOfDay`, never stale legacy slots) to genuinely
 * spot the player via visual/social perception (`canNpcPerceiveTarget`) and
 * navigate along obstacle-free A* waypoints to initiate conversation:
 * 1. `milestone_congrats` — Known NPC congratulates player on a new job, promotion, or lease
 * 2. `memory_followup` — NPC follows up on an earlier favor/question (directions, lodging, service)
 * 3. `crush` — Slow-burn mutual warmth (`romanceEligible` & `crushStage !== 'none'`)
 * 4. `shop_welcome` — On-duty shopkeeper/pension/office host politely welcomes a visitor indoors
 * 5. `rumor` — `recognized+` acquaintance shares a fresh hot rumor (`heat >= 55`)
 * 6. `checkin` — `acquaintance+` friend stops to ask how your day is going
 *
 * Complete strangers on the open street NEVER walk up out of nowhere to gossip or act like neighbors.
 */

export type ProactiveReason =
  | 'shop_welcome'
  | 'memory_followup'
  | 'milestone_congrats'
  | 'rumor'
  | 'crush'
  | 'checkin';

export type ProactiveApproachState = 'approaching' | 'arrived';

export interface ProactivePrompt {
  id: string;
  npcId: NpcId;
  reason: ProactiveReason;
  callout: BilingualText;
  rumorId?: string;
  followUpHookId?: string;
  crushStage: CrushStage;
  day: number;
  timeSlot: TimeSlot;
  location: LocationId;
  npcPosition: Point2D;
  pathWaypoints?: Point2D[];
  interactionRadius: number;
  approachState: ProactiveApproachState;
}

export interface EvaluateProactiveParams {
  day: number;
  timeSlot: TimeSlot;
  minuteOfDay?: number;
  location: LocationId;
  playerPosition?: Point2D;
  npcRuntimeStates?: Record<NpcId, NpcLiveRuntimeState>;
  visitedPlaceIds?: readonly string[];
  relationships: readonly RelationshipRecord[];
  knowledgeLedger: readonly KnowledgeEntry[];
  npcMemories?: readonly NpcMemoryRecord[];
  rumors: readonly RumorRecord[];
  proactiveInitiatedKeys: readonly string[];
  composerCatalog: ComposerCatalog;
}

export function buildNpcProactiveCooldownKey(day: number, npcId: NpcId): string {
  return `npc:${day}:${npcId}`;
}

export function buildSlotProactiveCooldownKey(
  day: number,
  timeSlot: TimeSlot,
  location: LocationId
): string {
  return `slot:${day}:${timeSlot}:${location}`;
}

export function buildVenueWelcomeCooldownKey(
  day: number,
  npcId: NpcId,
  location: LocationId
): string {
  return `welcome:${day}:${npcId}:${location}`;
}

export interface StepNpcApproachParams {
  currentPosition: Point2D;
  targetPosition: Point2D;
  interactionRadius: number;
  dt: number;
  speed?: number;
}

export interface StepNpcApproachResult {
  nextPosition: Point2D;
  arrived: boolean;
  moved: boolean;
  facingX: number;
}

/**
 * Deterministic 2D approach step for a proactive NPC walking into proximity
 * of the player before initiating dialogue.
 */
export function stepNpcApproachPosition(
  params: StepNpcApproachParams
): StepNpcApproachResult {
  const stopDistance = Math.max(
    0.5,
    params.interactionRadius * PROACTIVE_ARRIVAL_STOP_FACTOR
  );
  const dx = params.targetPosition.x - params.currentPosition.x;
  const dz = params.targetPosition.z - params.currentPosition.z;
  const dist = Math.hypot(dx, dz);
  const facingX = Math.abs(dx) > 0.04 ? (dx < 0 ? -1 : 1) : 1;

  if (dist <= stopDistance) {
    return {
      nextPosition: { ...params.currentPosition },
      arrived: true,
      moved: false,
      facingX,
    };
  }

  const speed = params.speed ?? PROACTIVE_WALKUP_APPROACH_SPEED;
  const maxStep = Math.max(0, speed * params.dt);
  const remainingToStop = dist - stopDistance;
  const step = Math.min(remainingToStop, maxStep);
  const ratio = dist > 0 ? step / dist : 0;

  const nextPosition: Point2D = {
    x: params.currentPosition.x + dx * ratio,
    z: params.currentPosition.z + dz * ratio,
  };
  const nextDist = distance2D(nextPosition, params.targetPosition);

  return {
    nextPosition,
    arrived: nextDist <= params.interactionRadius,
    moved: step > 0.001,
    facingX,
  };
}

interface PresentNpcDescriptor {
  npcId: NpcId;
  position: Point2D;
  facingX?: 1 | -1;
  isOnDuty: boolean;
  interactionRadius: number;
  isDeparting: boolean;
}

function collectPresentNpcs(
  params: EvaluateProactiveParams
): PresentNpcDescriptor[] {
  const registry = getActiveContentRegistry();
  const list: PresentNpcDescriptor[] = [];

  if (params.npcRuntimeStates && Object.keys(params.npcRuntimeStates).length > 0) {
    for (const st of Object.values(params.npcRuntimeStates)) {
      if (st.location !== params.location) continue;
      const legacy = getNpcScheduleEntry(st.npcId, params.timeSlot);
      list.push({
        npcId: st.npcId,
        position: { ...st.position },
        facingX: st.facingX,
        isOnDuty: st.isOnDuty,
        interactionRadius: legacy?.interactionRadius ?? 2.1,
        isDeparting: st.intentPhase === 'departing_to_exit',
      });
    }
    return list;
  }

  // Fallback for callers/tests that don't supply live runtime states
  const candidateIds = new Set<NpcId>([
    ...registry.scheduledNpcIds,
    ...Object.keys(registry.namedActorsById),
  ]);
  for (const npcId of candidateIds) {
    const live = getNpcPresenceAtTime(
      npcId,
      params.timeSlot,
      params.day,
      params.minuteOfDay
    );
    if (live && live.location === params.location) {
      list.push({
        npcId,
        position: { ...live.position },
        isOnDuty: Boolean(live.isOnDuty),
        interactionRadius: live.interactionRadius,
        isDeparting: false,
      });
    }
  }
  return list;
}

export function evaluateProactiveInitiation(
  params: EvaluateProactiveParams
): ProactivePrompt | null {
  const slotKey = buildSlotProactiveCooldownKey(
    params.day,
    params.timeSlot,
    params.location
  );
  if (params.proactiveInitiatedKeys.includes(slotKey)) {
    return null;
  }

  const registry = getActiveContentRegistry();
  const locDef = getLocationDef(params.location);
  const isExterior = locDef?.isExterior ?? true;
  const presentNpcs = collectPresentNpcs(params);

  if (presentNpcs.length === 0) return null;

  interface Candidate {
    npc: PresentNpcDescriptor;
    reason: ProactiveReason;
    priority: number;
    rumorId?: string;
    followUpHookId?: string;
    followUpSubjectLabel?: BilingualText;
    crushStage: CrushStage;
  }

  const candidates: Candidate[] = [];

  for (const present of presentNpcs) {
    const npcId = present.npcId;
    if (present.isDeparting) continue;

    const npcKey = buildNpcProactiveCooldownKey(params.day, npcId);
    const welcomeKey = buildVenueWelcomeCooldownKey(
      params.day,
      npcId,
      params.location
    );
    const npcOnGeneralCooldown = params.proactiveInitiatedKeys.includes(npcKey);

    const actor = registry.namedActorsById[npcId];
    const rel = getRelationship(params.relationships, npcId, 'player');
    const tier = deriveSocialTier(rel);
    const hasMet = params.npcMemories
      ? hasNpcMetPlayer(params.npcMemories, npcId) ||
        isSocialTierAtLeast(tier, 'recognized')
      : isSocialTierAtLeast(tier, 'recognized');

    // Check spatial perception if playerPosition is known
    if (params.playerPosition) {
      const isWideBoulevard =
        isExterior && params.location !== 'alley' && params.location !== 'staircase';
      const perceptionRange = !isExterior
        ? 6.8
        : isWideBoulevard
          ? 16.5
          : 7.2;
      const canSee = canNpcPerceiveTarget({
        npcLocation: params.location,
        npcPosition: present.position,
        // On-duty indoor shopkeepers/receptionists hear the door open from any facing
        npcFacingX: !isExterior && present.isOnDuty ? undefined : present.facingX,
        targetLocation: params.location,
        targetPosition: params.playerPosition,
        maxRange: perceptionRange,
      });
      if (!canSee) continue;
    }

    const crushStage = deriveCrushStage(rel, Boolean(actor?.romanceEligible));
    const pendingHook = params.npcMemories
      ? getPendingFollowUpHook(
          params.npcMemories,
          npcId,
          params.day,
          params.visitedPlaceIds
        )
      : null;

    // 1. Milestone congratulations (known NPC heard about your new job, promotion, or lease)
    if (
      !npcOnGeneralCooldown &&
      hasMet &&
      pendingHook &&
      pendingHook.kind === 'milestone_congrats'
    ) {
      candidates.push({
        npc: present,
        reason: 'milestone_congrats',
        priority: 112 + rel.affection * 0.2,
        followUpHookId: pendingHook.id,
        followUpSubjectLabel: pendingHook.subjectLabel,
        crushStage,
      });
      continue;
    }

    // 2. Episodic memory follow-up (directions asked earlier, lodging check-in, past service)
    if (!npcOnGeneralCooldown && hasMet && pendingHook) {
      candidates.push({
        npc: present,
        reason: 'memory_followup',
        priority: 104 + rel.familiarity * 0.2,
        followUpHookId: pendingHook.id,
        followUpSubjectLabel: pendingHook.subjectLabel,
        crushStage,
      });
      continue;
    }

    // 3. Slow-burn crush moments
    if (!npcOnGeneralCooldown && hasMet && crushStage !== 'none') {
      candidates.push({
        npc: present,
        reason: 'crush',
        priority: 96 + rel.affection,
        crushStage,
      });
      continue;
    }

    // 4. Indoor venue hospitality welcome (pension lobby, barber, tailor, shop, office)
    // Legitimate on Day 1 even before meeting — a Cairo shopkeeper/receptionist greets entering guests!
    const isPrivateResidence =
      locDef?.venueProfile?.kind === 'npc_home' ||
      locDef?.venueProfile?.kind === 'pension_room' ||
      locDef?.sceneArchetype === 'residence_hara' ||
      locDef?.sceneArchetype === 'residence_apartment' ||
      locDef?.sceneArchetype === 'residence_villa';
    const isHospitalityVenue =
      !isExterior && !isPrivateResidence && present.isOnDuty;
    if (
      isHospitalityVenue &&
      !params.proactiveInitiatedKeys.includes(welcomeKey) &&
      !npcOnGeneralCooldown
    ) {
      candidates.push({
        npc: present,
        reason: 'shop_welcome',
        priority: 88,
        crushStage,
      });
      continue;
    }

    // Complete strangers NEVER proactively walk up on the street to gossip or check in
    if (!hasMet || npcOnGeneralCooldown) continue;

    // 5. Hot unshared neighborhood rumor
    const hotRumor = getUnsharedRumorForNpc(params.rumors, npcId);
    if (
      hotRumor &&
      hotRumor.heat >= 55 &&
      isSocialTierAtLeast(tier, 'recognized')
    ) {
      candidates.push({
        npc: present,
        reason: 'rumor',
        priority: 70 + hotRumor.heat,
        rumorId: hotRumor.id,
        crushStage,
      });
      continue;
    }

    // 6. Friendly check-in for acquaintances and closer friends
    if (isSocialTierAtLeast(tier, 'acquaintance')) {
      candidates.push({
        npc: present,
        reason: 'checkin',
        priority: 40 + rel.familiarity,
        crushStage,
      });
    }
  }

  if (candidates.length === 0) return null;

  candidates.sort((a, b) => b.priority - a.priority);
  const chosen = candidates[0];
  const npcPosition: Point2D = { ...chosen.npc.position };
  const interactionRadius = chosen.npc.interactionRadius;

  const alreadyInRange = params.playerPosition
    ? distance2D(params.playerPosition, npcPosition) <= interactionRadius
    : false;

  const pathWaypoints =
    params.playerPosition && !alreadyInRange
      ? computeNavPath2D(
          getSceneNavigationProfile(params.location),
          npcPosition,
          params.playerPosition
        )
      : undefined;

  const speakerName: BilingualText = {
    ar: resolveSpeakerDisplayName(chosen.npc.npcId, 'ar', params.knowledgeLedger),
    en: resolveSpeakerDisplayName(chosen.npc.npcId, 'en', params.knowledgeLedger),
  };

  const template = getProactiveTemplate(params.composerCatalog, chosen.reason);
  const callout = template
    ? interpolateComposerTokens(template.callout, {
        speaker: speakerName,
        subject: chosen.followUpSubjectLabel,
        location: locDef?.name,
      })
    : {
        ar: `${speakerName.ar} يشير لك للحديث`,
        en: `${speakerName.en} waves you over to chat`,
      };

  return {
    id: `proactive_${chosen.npc.npcId}_${chosen.reason}_d${params.day}_${params.timeSlot}`,
    npcId: chosen.npc.npcId,
    reason: chosen.reason,
    callout,
    rumorId: chosen.rumorId,
    followUpHookId: chosen.followUpHookId,
    crushStage: chosen.crushStage,
    day: params.day,
    timeSlot: params.timeSlot,
    location: params.location,
    npcPosition,
    pathWaypoints,
    interactionRadius,
    approachState: alreadyInRange ? 'arrived' : 'approaching',
  };
}
