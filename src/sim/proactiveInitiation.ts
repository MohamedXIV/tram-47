import {
  getActiveContentRegistry,
  getNpcScheduleEntry,
} from './contentRegistry';
import {
  getProactiveTemplate,
  interpolateComposerTokens,
  type ComposerCatalog,
} from '../narrative/dialogueComposer';
import { resolveSpeakerDisplayName, type KnowledgeEntry } from './knowledge';
import { getRelationship } from './ledgers';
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
  RelationshipRecord,
  TimeSlot,
} from './types';

/**
 * T-31: Proactive NPC Initiation Engine
 *
 * Allows NPCs present in the player's current location to proactively wave or
 * call out to the player for:
 * 1. Slow-burn crush moments (`crush`, when `romanceEligible` & `crushStage !== 'none'`)
 * 2. Hot unshared neighborhood rumors (`rumor`, when holding an unshared rumor with heat >= 55)
 * 3. Friendly neighborhood check-ins (`checkin`, when SocialTier >= 'acquaintance')
 *
 * Enforces per-NPC-per-day and per-slot-location cooldowns so the world feels
 * alive without ever feeling spammy.
 */

export type ProactiveReason = 'rumor' | 'crush' | 'checkin';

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
}

export interface EvaluateProactiveParams {
  day: number;
  timeSlot: TimeSlot;
  location: LocationId;
  relationships: readonly RelationshipRecord[];
  knowledgeLedger: readonly KnowledgeEntry[];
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
    const crushStage = deriveCrushStage(rel, Boolean(actor?.romanceEligible));
    const hotRumor = getUnsharedRumorForNpc(params.rumors, npcId);

    if (crushStage !== 'none') {
      candidates.push({
        npcId,
        reason: 'crush',
        priority: 100 + rel.affection,
        crushStage,
      });
    } else if (hotRumor && hotRumor.heat >= 55) {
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
  };
}
