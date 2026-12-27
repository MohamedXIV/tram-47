import { isFridayHoliday, normalizeMinuteOfDay } from './clock';
import { getLocationDef } from './contentRegistry';
import {
  computeNavPath2D,
  getSceneNavigationProfile,
  hasClearLineOfSight2D,
} from './navigation2d';
import type {
  LocationId,
  NpcId,
  NpcLiveRuntimeState,
  NpcMood,
  NpcNeedsState,
  NpcUtilityBehavior,
  Point2D,
} from './types';

/**
 * Behavioral Utility AI, Visual/Social Perception & Autonomous NPC-to-NPC Socializing
 *
 * Replaces rigid static NPC behavior with real decision scoring:
 * - Derives deterministic `NpcMood` from live physiological/social needs + day phase
 * - Evaluates visual/social perception (`canNpcPerceiveTarget`) using real distance,
 *   facing direction, and obstacle line-of-sight (zero omniscient wallhack awareness)
 * - Scores competing utility behaviors (`schedule_station`, `tend_need`, `socialize_npc`,
 *   `approach_player`, `depart_portal`)
 * - Autonomously pairs off-duty/free NPCs in the same scene for brief 1947 street/alley
 *   conversations, navigating both along A* paths to a clear meeting spot and emitting
 *   social exchange events for rumor propagation!
 */

export function deriveNpcMood(params: {
  needs: NpcNeedsState;
  isOnDuty: boolean;
  isFriday: boolean;
  minuteOfDay: number;
}): NpcMood {
  const m = normalizeMinuteOfDay(params.minuteOfDay);
  if (params.needs.energy <= 34 || m >= 1320) {
    return 'tired';
  }
  if (params.isFriday && !params.isOnDuty) {
    return 'relaxed_friday';
  }
  if (params.isOnDuty && params.needs.duty <= 72) {
    return 'busy_focused';
  }
  if (params.needs.social <= 58 && !params.isOnDuty) {
    return 'sociable';
  }
  if (params.needs.energy >= 74 && params.needs.sustenance >= 60) {
    return 'energetic';
  }
  return 'content';
}

export interface PerceptionCheckParams {
  npcLocation: LocationId;
  npcPosition: Point2D;
  npcFacingX?: 1 | -1;
  targetLocation: LocationId;
  targetPosition: Point2D;
  maxRange?: number;
}

/**
 * Realistic spatial perception check:
 * - Must be in the exact same location
 * - Within perception radius (default 5.8m outdoors, 4.8m indoors)
 * - Inside personal awareness bubble (<= 2.6m in any direction) OR within facing hemisphere
 * - Clear 2D line-of-sight (not blocked by large counters/furniture)
 */
export function canNpcPerceiveTarget(params: PerceptionCheckParams): boolean {
  if (params.npcLocation !== params.targetLocation) return false;

  const locDef = getLocationDef(params.npcLocation);
  const isExterior = locDef?.isExterior ?? true;
  const maxRange = params.maxRange ?? (isExterior ? 5.8 : 4.8);
  const dx = params.targetPosition.x - params.npcPosition.x;
  const dz = params.targetPosition.z - params.npcPosition.z;
  const dist = Math.hypot(dx, dz);
  if (dist > maxRange) return false;

  // Close awareness bubble (footsteps / door opening / peripheral vision)
  const closeAwarenessRadius = isExterior ? 2.8 : 3.4;
  if (dist > closeAwarenessRadius && params.npcFacingX) {
    const inFront = dx * params.npcFacingX >= -0.45;
    if (!inFront) return false;
  }

  const profile = getSceneNavigationProfile(params.npcLocation);
  return hasClearLineOfSight2D(
    params.npcPosition,
    params.targetPosition,
    profile.obstacles,
    0.05
  );
}

export interface UtilityScoreBreakdown {
  chosen: NpcUtilityBehavior;
  scores: Record<NpcUtilityBehavior, number>;
}

/**
 * Pure Utility AI behavior scorer for a single NPC.
 */
export function evaluateNpcUtilityBehavior(params: {
  state: NpcLiveRuntimeState;
  hasPlayerReasonScore?: number;
  hasNearbySocialPartner?: boolean;
}): UtilityScoreBreakdown {
  const { state } = params;
  const scores: Record<NpcUtilityBehavior, number> = {
    schedule_station: state.isOnDuty ? 68 : 44,
    tend_need: 0,
    approach_player: params.hasPlayerReasonScore ?? 0,
    socialize_npc: 0,
    depart_portal: state.intentPhase === 'departing_to_exit' ? 96 : 0,
  };

  // Need-driven urgency (tired or hungry gently raises need utility when off-duty)
  const fatigueUrgency = Math.max(0, 48 - state.needs.energy) * 1.1;
  const hungerUrgency = Math.max(0, 45 - state.needs.sustenance) * 0.9;
  scores.tend_need = state.isOnDuty
    ? Math.max(fatigueUrgency, hungerUrgency) * 0.45
    : Math.max(fatigueUrgency, hungerUrgency);

  // Socializing utility when another free NPC is in the same location
  if (
    params.hasNearbySocialPartner &&
    !state.isOnDuty &&
    state.availability !== 'busy_brief' &&
    state.intentPhase !== 'departing_to_exit'
  ) {
    const socialDrive = Math.max(18, 86 - state.needs.social);
    scores.socialize_npc = Math.min(78, socialDrive + 14);
  }

  let chosen: NpcUtilityBehavior = 'schedule_station';
  let best = -1;
  (Object.keys(scores) as NpcUtilityBehavior[]).forEach((behavior) => {
    if (scores[behavior] > best) {
      best = scores[behavior];
      chosen = behavior;
    }
  });

  return { chosen, scores };
}

export interface NpcSocialExchangeEvent {
  npcA: NpcId;
  npcB: NpcId;
  location: LocationId;
  day: number;
  minuteOfDay: number;
}

/**
 * Enhances all live NPC states with:
 * 1. Deterministic `mood` derived from needs & time
 * 2. Autonomous NPC-to-NPC socializing pairs inside shared scenes (with clean meeting points)
 * 3. Precomputed obstacle-free A* `pathWaypoints` for smooth navigation
 */
export function applyUtilityAiAndSocializing(params: {
  states: Record<NpcId, NpcLiveRuntimeState>;
  prevStates?: Record<NpcId, NpcLiveRuntimeState>;
  day: number;
  minuteOfDay: number;
  deltaMinutes: number;
}): {
  nextStates: Record<NpcId, NpcLiveRuntimeState>;
  socialExchanges: NpcSocialExchangeEvent[];
} {
  const friday = isFridayHoliday(params.day);
  const nextStates: Record<NpcId, NpcLiveRuntimeState> = {};
  const socialExchanges: NpcSocialExchangeEvent[] = [];

  // 1. Copy & derive live mood + preserve active social chat countdowns
  for (const [npcId, raw] of Object.entries(params.states)) {
    const prev = params.prevStates?.[npcId];
    const mood = deriveNpcMood({
      needs: raw.needs,
      isOnDuty: raw.isOnDuty,
      isFriday: friday,
      minuteOfDay: params.minuteOfDay,
    });

    const stillSameLocation = Boolean(prev && prev.location === raw.location);
    const prevPartner = stillSameLocation ? (prev?.socialPartnerId ?? null) : null;
    const prevRemaining = stillSameLocation
      ? Math.max(0, (prev?.socialChatRemainingMinutes ?? 0) - params.deltaMinutes)
      : 0;

    nextStates[npcId] = {
      ...raw,
      mood,
      facingX: prev?.facingX ?? (raw.targetPosition.x < raw.position.x ? -1 : 1),
      activeBehavior:
        raw.intentPhase === 'departing_to_exit'
          ? 'depart_portal'
          : 'schedule_station',
      socialPartnerId: prevRemaining > 0 ? prevPartner : null,
      socialChatRemainingMinutes: prevRemaining > 0 ? prevRemaining : 0,
    };
  }

  // 2. Group NPCs by location and run Utility AI NPC-to-NPC socializing pairing
  const byLocation = new Map<LocationId, NpcLiveRuntimeState[]>();
  for (const st of Object.values(nextStates)) {
    const list = byLocation.get(st.location) ?? [];
    list.push(st);
    byLocation.set(st.location, list);
  }

  const timeBucket = Math.floor(normalizeMinuteOfDay(params.minuteOfDay) / 25);

  for (const [location, npcs] of byLocation.entries()) {
    if (npcs.length < 2) continue;

    // Validate existing pairs (both must still be in location and not departing/busy)
    const pairedIds = new Set<NpcId>();
    for (const npc of npcs) {
      if (!npc.socialPartnerId) continue;
      const partner = nextStates[npc.socialPartnerId];
      if (
        !partner ||
        partner.location !== location ||
        partner.socialPartnerId !== npc.npcId ||
        npc.intentPhase === 'departing_to_exit' ||
        partner.intentPhase === 'departing_to_exit'
      ) {
        npc.socialPartnerId = null;
        npc.socialChatRemainingMinutes = 0;
        continue;
      }
      pairedIds.add(npc.npcId);
      pairedIds.add(partner.npcId);
    }

    // Attempt to start a new organic street/alley chat between two eligible free NPCs
    const eligible = npcs.filter(
      (n) =>
        !pairedIds.has(n.npcId) &&
        !n.isOnDuty &&
        n.availability !== 'busy_brief' &&
        n.intentPhase !== 'departing_to_exit'
    );

    if (eligible.length >= 2 && (timeBucket + params.day) % 2 === 0) {
      for (let i = 0; i < eligible.length - 1; i += 1) {
        const a = eligible[i];
        const b = eligible[i + 1];
        if (pairedIds.has(a.npcId) || pairedIds.has(b.npcId)) continue;

        const dist = Math.hypot(
          a.position.x - b.position.x,
          a.position.z - b.position.z
        );
        if (dist > 6.5) continue;

        const utilA = evaluateNpcUtilityBehavior({
          state: a,
          hasNearbySocialPartner: true,
        });
        const utilB = evaluateNpcUtilityBehavior({
          state: b,
          hasNearbySocialPartner: true,
        });

        if (
          utilA.chosen === 'socialize_npc' &&
          utilB.chosen === 'socialize_npc'
        ) {
          const duration = 14;
          a.socialPartnerId = b.npcId;
          b.socialPartnerId = a.npcId;
          a.socialChatRemainingMinutes = duration;
          b.socialChatRemainingMinutes = duration;
          pairedIds.add(a.npcId);
          pairedIds.add(b.npcId);

          socialExchanges.push({
            npcA: a.npcId,
            npcB: b.npcId,
            location,
            day: params.day,
            minuteOfDay: params.minuteOfDay,
          });
        }
      }
    }

    // Position all actively socializing pairs face-to-face at a clean midpoint
    const handledPairs = new Set<string>();
    for (const a of npcs) {
      if (!a.socialPartnerId) continue;
      const b = nextStates[a.socialPartnerId];
      if (!b) continue;
      const pairKey = [a.npcId, b.npcId].sort().join('::');
      if (handledPairs.has(pairKey)) continue;
      handledPairs.add(pairKey);

      const midX = (a.position.x + b.position.x) / 2;
      const midZ = Math.min(0.95, Math.max(0.45, (a.position.z + b.position.z) / 2));
      const aOnLeft = a.position.x <= b.position.x;

      a.targetPosition = {
        x: Number((midX + (aOnLeft ? -0.58 : 0.58)).toFixed(2)),
        z: Number(midZ.toFixed(2)),
      };
      b.targetPosition = {
        x: Number((midX + (aOnLeft ? 0.58 : -0.58)).toFixed(2)),
        z: Number(midZ.toFixed(2)),
      };
      a.facingX = aOnLeft ? 1 : -1;
      b.facingX = aOnLeft ? -1 : 1;
      a.intentPhase = 'socializing';
      b.intentPhase = 'socializing';
      a.activeBehavior = 'socialize_npc';
      b.activeBehavior = 'socialize_npc';
      a.activeGoalLabel = {
        ar: 'يتبادل حديثاً ودياً في الحي',
        en: 'Exchanging a friendly chat in the quarter',
      };
      b.activeGoalLabel = {
        ar: 'يتبادل حديثاً ودياً في الحي',
        en: 'Exchanging a friendly chat in the quarter',
      };
      // Socializing replenishes social need organically
      a.needs = {
        ...a.needs,
        social: Math.min(100, Math.round(a.needs.social + params.deltaMinutes * 1.4)),
      };
      b.needs = {
        ...b.needs,
        social: Math.min(100, Math.round(b.needs.social + params.deltaMinutes * 1.4)),
      };
    }
  }

  // 3. Compute obstacle-free A* navigation waypoints for every NPC with a displacement
  for (const st of Object.values(nextStates)) {
    const profile = getSceneNavigationProfile(st.location);
    const dist = Math.hypot(
      st.targetPosition.x - st.position.x,
      st.targetPosition.z - st.position.z
    );
    if (dist > 0.14) {
      st.pathWaypoints = computeNavPath2D(profile, st.position, st.targetPosition);
    } else {
      st.pathWaypoints = [{ ...st.targetPosition }];
    }
  }

  return { nextStates, socialExchanges };
}
