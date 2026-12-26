import {
  getActiveContentRegistry,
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
import { getUnsharedRumorForNpc, type RumorRecord } from './rumors';
import {
  deriveCrushStage,
  deriveSocialTier,
  isSocialTierAtLeast,
  type CrushStage,
} from './social';
import { hasNpcMetPlayer, type NpcMemoryRecord } from './npcMemory';
import type {
  BilingualText,
  LocationId,
  NpcId,
  Point2D,
  RelationshipRecord,
  TimeSlot,
} from './types';

/**
 * T-31 & T-34: Proactive NPC Initiation & Physical Walk-Up Engine
 *
 * Allows NPCs present in the player's current location to proactively approach
 * and initiate a conversation ONLY once they genuinely know the player:
 * 1. Slow-burn crush moments (`crush`, when `romanceEligible` & `crushStage !== 'none'`)
 * 2. Hot unshared neighborhood rumors (`rumor`, when holding an unshared rumor with heat >= 55 AND SocialTier >= 'recognized')
 * 3. Friendly check-ins (`checkin`, when SocialTier >= 'acquaintance')
 *
 * Complete strangers NEVER walk up out of nowhere to gossip or act like neighbors.
 */

export type ProactiveReason = 'rumor' | 'crush' | 'checkin';
export type ProactiveApproachState = 'approaching' | 'arrived';

export interface ProactivePrompt {
  id: string;
  npcId: NpcId;
  reason: ProactiveReason;
  callout: BilingualText;
  rumorId?: string;
  crushStage: CrushStage;
  day: number;
  timeSlot: TimeSlot;
  location: LocationId;
  npcPosition: Point2D;
  interactionRadius: number;
  approachState: ProactiveApproachState;
}

export interface EvaluateProactiveParams {
  day: number;
  timeSlot: TimeSlot;
  location: LocationId;
  playerPosition?: Point2D;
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
  const presentNpcs = registry.scheduledNpcIds.filter((npcId) => {
    const entry = getNpcScheduleEntry(npcId, params.timeSlot);
    return entry?.location === params.location;
  });

  if (presentNpcs.length === 0) return null;

  interface Candidate {
    npcId: NpcId;
    reason: ProactiveReason;
    priority: number;
    rumorId?: string;
    crushStage: CrushStage;
  }

  const candidates: Candidate[] = [];

  for (const npcId of presentNpcs) {
    const npcKey = buildNpcProactiveCooldownKey(params.day, npcId);
    if (params.proactiveInitiatedKeys.includes(npcKey)) continue;

    const actor = registry.namedActorsById[npcId];
    const rel = getRelationship(params.relationships, npcId, 'player');
    const tier = deriveSocialTier(rel);
    const hasMet = params.npcMemories
      ? hasNpcMetPlayer(params.npcMemories, npcId) ||
        isSocialTierAtLeast(tier, 'recognized')
      : isSocialTierAtLeast(tier, 'recognized');

    // Complete strangers NEVER proactively walk up to chat or gossip
    if (!hasMet) continue;

    const crushStage = deriveCrushStage(rel, Boolean(actor?.romanceEligible));
    const hotRumor = getUnsharedRumorForNpc(params.rumors, npcId);

    if (crushStage !== 'none') {
      candidates.push({
        npcId,
        reason: 'crush',
        priority: 100 + rel.affection,
        crushStage,
      });
    } else if (
      hotRumor &&
      hotRumor.heat >= 55 &&
      isSocialTierAtLeast(tier, 'recognized')
    ) {
      candidates.push({
        npcId,
        reason: 'rumor',
        priority: 70 + hotRumor.heat,
        rumorId: hotRumor.id,
        crushStage,
      });
    } else if (isSocialTierAtLeast(tier, 'acquaintance')) {
      candidates.push({
        npcId,
        reason: 'checkin',
        priority: 40 + rel.familiarity,
        crushStage,
      });
    }
  }

  if (candidates.length === 0) return null;

  candidates.sort((a, b) => b.priority - a.priority);
  const chosen = candidates[0];
  const scheduleEntry = getNpcScheduleEntry(chosen.npcId, params.timeSlot);
  const npcPosition: Point2D = scheduleEntry
    ? { ...scheduleEntry.position }
    : { x: 0, z: 0.4 };
  const interactionRadius = scheduleEntry?.interactionRadius ?? 2.0;

  const alreadyInRange = params.playerPosition
    ? distance2D(params.playerPosition, npcPosition) <= interactionRadius
    : false;

  const speakerName: BilingualText = {
    ar: resolveSpeakerDisplayName(chosen.npcId, 'ar', params.knowledgeLedger),
    en: resolveSpeakerDisplayName(chosen.npcId, 'en', params.knowledgeLedger),
  };

  const template = getProactiveTemplate(params.composerCatalog, chosen.reason);
  const callout = template
    ? interpolateComposerTokens(template.callout, { speaker: speakerName })
    : {
        ar: `${speakerName.ar} يشير لك للحديث`,
        en: `${speakerName.en} waves you over to chat`,
      };

  return {
    id: `proactive_${chosen.npcId}_${chosen.reason}_d${params.day}_${params.timeSlot}`,
    npcId: chosen.npcId,
    reason: chosen.reason,
    callout,
    rumorId: chosen.rumorId,
    crushStage: chosen.crushStage,
    day: params.day,
    timeSlot: params.timeSlot,
    location: params.location,
    npcPosition,
    interactionRadius,
    approachState: alreadyInRange ? 'arrived' : 'approaching',
  };
}
