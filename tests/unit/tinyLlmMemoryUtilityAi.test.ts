import { describe, expect, it } from 'vitest';
import {
  composeMemoryFollowUpUtterance,
  composeNpcUtterance,
  deriveDayPhase,
  deriveLocationCategory,
  expandGrammarText,
} from '../../src/narrative/dialogueComposer';
import { buildByokPrompt, DEFAULT_BYOK_SETTINGS } from '../../src/narrative/byokRealizer';
import { getDialogueComposerCatalog } from '../../src/sim/contentRegistry';
import {
  computeNavPath2D,
  getSceneNavigationProfile,
  hasClearLineOfSight2D,
  isPointInsideObstacle,
  stepAlongNavPath,
} from '../../src/sim/navigation2d';
import { evaluateAllNpcLiveStates } from '../../src/sim/npcLifeEngine';
import {
  addNpcFollowUpHook,
  appendNpcRecentClauses,
  getNpcRecentClauseIds,
  getPendingFollowUpHook,
  propagateMilestoneHookToKnownNpcs,
  resolveNpcFollowUpHook,
  type NpcMemoryRecord,
} from '../../src/sim/npcMemory';
import {
  applyUtilityAiAndSocializing,
  canNpcPerceiveTarget,
  deriveNpcMood,
  evaluateNpcUtilityBehavior,
} from '../../src/sim/npcUtilityAi';
import { evaluateProactiveInitiation } from '../../src/sim/proactiveInitiation';
import type { NpcLiveRuntimeState, RelationshipRecord } from '../../src/sim/types';
import { useGameStore } from '../../src/store/gameStore';

describe('Tiny LLM-Like Procedural Discourse & Lexical Grammar Engine', () => {
  it('expands #slot# lexicon tokens and [a|b|c] inline variations deterministically in AR and EN', () => {
    const catalog = getDialogueComposerCatalog();
    const raw = {
      ar: '#morning_salute# يا أستاذ، [أول مرة أشوفك|نورت الحي]!',
      en: '#morning_salute#, my friend—[first time seeing you|welcome to the lane]!',
    };
    const expandedA = expandGrammarText(raw, catalog.lexicon, 101, 'test');
    const expandedB = expandGrammarText(raw, catalog.lexicon, 209, 'test');

    expect(expandedA.ar).not.toContain('#');
    expect(expandedA.ar).not.toContain('[');
    expect(expandedA.ar).not.toContain('|');
    expect(expandedA.en).not.toContain('#');
    expect(expandedA.en).not.toContain('[');
    expect(expandedA.en).not.toContain('|');
    expect(expandedA.ar !== expandedB.ar || expandedA.en !== expandedB.en).toBe(true);
  });

  it('produces zero back-to-back identical utterances for the same NPC across 8 consecutive talks', () => {
    const catalog = getDialogueComposerCatalog();
    let memories: NpcMemoryRecord[] = [];
    const globalRecent: string[] = [];
    const seenAr = new Set<string>();
    let prevAr = '';

    for (let i = 0; i < 8; i += 1) {
      const utterance = composeNpcUtterance(catalog, {
        speakerId: 'amm_hassan',
        speakerName: { ar: 'عم حسن', en: 'Amm Hassan' },
        voice: 'ahwa_sage',
        address: { ar: 'يا أفندي', en: 'Effendi' },
        locationName: { ar: 'حارة السيدة زينب', en: 'Sayeda Zeinab Alley' },
        locationId: 'alley',
        locationCategory: deriveLocationCategory('alley'),
        timeSlot: i % 2 === 0 ? 'morning' : 'evening',
        minuteOfDay: i % 2 === 0 ? 500 + i * 15 : 1140 + i * 10,
        dayPhase: deriveDayPhase(i % 2 === 0 ? 500 : 1140),
        isFriday: i === 4,
        npcMood: i === 2 ? 'tired' : i === 5 ? 'busy_focused' : 'content',
        day: 2 + Math.floor(i / 2),
        socialTier: 'acquaintance',
        crushStage: 'none',
        hasMetBefore: true,
        knowsPlayerName: true,
        npcActivity: { ar: 'تجهيز الشاي', en: 'brewing mint tea' },
        recentClauseIds: globalRecent,
        npcRecentClauseIds: getNpcRecentClauseIds(memories, 'amm_hassan'),
        seed: 50 + i * 13,
      });

      expect(utterance.text.ar).not.toBe(prevAr);
      expect(utterance.text.ar).not.toContain('#');
      expect(utterance.text.en).not.toContain('#');
      prevAr = utterance.text.ar;
      seenAr.add(utterance.text.ar);

      globalRecent.push(...utterance.clauseIds);
      memories = appendNpcRecentClauses(memories, 'amm_hassan', utterance.clauseIds);
    }

    // At least 7 unique phrasings out of 8 consecutive talks!
    expect(seenAr.size).toBeGreaterThanOrEqual(7);
  });

  it('adapts greetings and closings to Friday holiday, time of day, and tired mood', () => {
    const catalog = getDialogueComposerCatalog();
    const fridayLine = composeNpcUtterance(catalog, {
      speakerId: 'amm_hassan',
      speakerName: { ar: 'عم حسن', en: 'Amm Hassan' },
      voice: 'ahwa_sage',
      address: { ar: 'يا أفندي', en: 'Effendi' },
      locationName: { ar: 'حارة السيدة زينب', en: 'Sayeda Zeinab Alley' },
      locationId: 'alley',
      timeSlot: 'morning',
      minuteOfDay: 540,
      isFriday: true,
      npcMood: 'relaxed_friday',
      day: 3,
      socialTier: 'recognized',
      crushStage: 'none',
      hasMetBefore: true,
      recentClauseIds: [],
      npcRecentClauseIds: [],
      seed: 77,
    });

    expect(fridayLine.text.ar).toMatch(/جمعة|الجمعة|إجازة/);
    expect(fridayLine.text.en.toLowerCase()).toMatch(/friday|holiday/);
  });

  it('includes mood, socialTier, and episodic memory note in BYOK prompt while keeping 1947 era lock', () => {
    const prompt = buildByokPrompt({
      settings: { ...DEFAULT_BYOK_SETTINGS, enabled: true, apiKey: 'test' },
      speakerId: 'amm_hassan',
      language: 'ar',
      location: 'alley',
      timeSlot: 'evening',
      day: 3,
      baseLine: 'مساء الخير يا أفندي.',
      baseExpression: 'smile_warm',
      beliefs: [],
      mood: 'tired',
      socialTier: 'acquaintance',
      activeMemoryNote: 'directions_followup:El-Wadi Pension',
    });

    expect(prompt.user).toContain('Current mood: tired');
    expect(prompt.user).toContain('Social distance to player: acquaintance');
    expect(prompt.user).toContain('directions_followup:El-Wadi Pension');
    expect(prompt.system).toContain('1947');
  });
});

describe('Stateful Tag-Based Episodic Memory & Interactive Follow-Up Hooks', () => {
  it('scales directions follow-up depth by SocialTier and resolves hook permanently after reply', () => {
    const catalog = getDialogueComposerCatalog();
    let memories: NpcMemoryRecord[] = [];
    memories = addNpcFollowUpHook(memories, {
      npcId: 'amm_hassan',
      kind: 'directions_followup',
      tag: 'directions',
      subjectId: 'pension_elwadi',
      subjectLabel: { ar: 'بنسيون الوادي', en: 'El-Wadi Pension' },
      day: 1,
      location: 'alley',
      minTierForDeepAsk: 'acquaintance',
    });

    // Ready on day 2 (or same day if player visited the place)
    const hookSameDayUnvisited = getPendingFollowUpHook(memories, 'amm_hassan', 1, []);
    expect(hookSameDayUnvisited).toBeNull();

    const hookSameDayVisited = getPendingFollowUpHook(memories, 'amm_hassan', 1, [
      'pension_elwadi',
    ]);
    expect(hookSameDayVisited).not.toBeNull();

    const polite = composeMemoryFollowUpUtterance(catalog, hookSameDayVisited!, {
      speakerId: 'amm_hassan',
      speakerName: { ar: 'عم حسن', en: 'Amm Hassan' },
      address: { ar: 'يا أستاذ', en: 'my friend' },
      locationName: { ar: 'الحارة', en: 'The Alley' },
      socialTier: 'stranger',
      seed: 10,
    });
    const deep = composeMemoryFollowUpUtterance(catalog, hookSameDayVisited!, {
      speakerId: 'amm_hassan',
      speakerName: { ar: 'عم حسن', en: 'Amm Hassan' },
      address: { ar: 'يا أفندي', en: 'Effendi' },
      locationName: { ar: 'الحارة', en: 'The Alley' },
      socialTier: 'acquaintance',
      seed: 10,
    });

    expect(polite?.isDeepVariant).toBe(false);
    expect(deep?.isDeepVariant).toBe(true);
    expect(deep?.text.ar).toContain('إيه اللي حصل معاك');
    expect(deep?.text.ar).toContain('بنسيون الوادي');
    expect(deep?.choices.length).toBeGreaterThanOrEqual(2);

    // Resolving the hook closes it permanently
    memories = resolveNpcFollowUpHook(memories, 'amm_hassan', hookSameDayVisited!.id);
    expect(getPendingFollowUpHook(memories, 'amm_hassan', 2, ['pension_elwadi'])).toBeNull();
  });

  it('propagates milestone_congrats ONLY to known/recognized NPCs, never to strangers', () => {
    const relationships: RelationshipRecord[] = [
      {
        fromId: 'amm_hassan',
        toId: 'player',
        familiarity: 25,
        affection: 10,
        trust: 10,
        respect: 10,
        tags: [],
      },
      {
        fromId: 'layla_mansour',
        toId: 'player',
        familiarity: 2,
        affection: 0,
        trust: 0,
        respect: 0,
        tags: [],
      },
    ];

    const memories = propagateMilestoneHookToKnownNpcs([], [], relationships, {
      tag: 'job_hired',
      subjectId: 'archives_clerk',
      subjectLabel: { ar: 'كاتب محفوظات', en: 'Archives Clerk' },
      day: 2,
      minuteOfDay: 540,
      location: 'street',
      minTier: 'recognized',
    });

    const hassanHook = getPendingFollowUpHook(memories, 'amm_hassan', 2);
    const laylaHook = getPendingFollowUpHook(memories, 'layla_mansour', 2);
    expect(hassanHook?.kind).toBe('milestone_congrats');
    expect(laylaHook).toBeNull();
  });

  it('triggers interactive follow-up in GameStore on next meeting and resolves it on choice selection', () => {
    const store = useGameStore.getState();
    store.startNewGame(false);

    const liveStates = evaluateAllNpcLiveStates(2, 520);
    const mahmoudLive = liveStates.usta_mahmoud;
    expect(mahmoudLive).toBeDefined();

    // Inject a pending directions follow-up hook for Usta Mahmoud and advance to Day 2 at his real location
    const seededMemories = addNpcFollowUpHook(
      useGameStore.getState().npcMemories,
      {
        npcId: 'usta_mahmoud',
        kind: 'directions_followup',
        tag: 'directions',
        subjectId: 'venue_hara_pension_lobby',
        subjectLabel: { ar: 'بنسيون الوادي', en: 'El-Wadi Pension' },
        day: 1,
        location: mahmoudLive.location,
      }
    );
    useGameStore.setState({
      location: mahmoudLive.location,
      day: 2,
      minuteOfDay: 520,
      timeSlot: 'morning',
      playerPosition: { ...mahmoudLive.position },
      npcRuntimeStates: liveStates,
      npcMemories: seededMemories,
    });

    const opened = useGameStore.getState().talkToNpc('usta_mahmoud', {
      npcPositionOverride: { ...mahmoudLive.position },
    });
    expect(opened).toBe(true);
    const dlg = useGameStore.getState().activeDialogue;
    expect(dlg?.activeFollowUpHookId).toBeDefined();
    expect(dlg?.choices?.length).toBeGreaterThanOrEqual(2);

    // Selecting choice 0 resolves the hook permanently and clears choices
    useGameStore.getState().selectDialogueChoice(0);
    const afterChoice = useGameStore.getState();
    expect(afterChoice.activeDialogue?.choices?.length).toBe(0);
    expect(
      getPendingFollowUpHook(afterChoice.npcMemories, 'usta_mahmoud', 2)
    ).toBeNull();
  });
});

describe('Perception-Driven Proactive Initiation', () => {
  it('welcomes newcomers inside El-Wadi Pension on Day 1 while respecting spatial perception outdoors', () => {
    const catalog = getDialogueComposerCatalog();
    const liveStates = evaluateAllNpcLiveStates(1, 510);

    // 1. Inside El-Wadi Pension lobby on Day 1: Hajj Ibrahim is on duty and welcomes the player!
    const pensionPrompt = evaluateProactiveInitiation({
      day: 1,
      timeSlot: 'morning',
      minuteOfDay: 510,
      location: 'venue_hara_pension_lobby',
      playerPosition: { x: 0.0, z: 0.6 },
      npcRuntimeStates: liveStates,
      relationships: [],
      knowledgeLedger: [],
      npcMemories: [],
      rumors: [],
      proactiveInitiatedKeys: [],
      composerCatalog: catalog,
    });
    expect(pensionPrompt).not.toBeNull();
    expect(pensionPrompt?.reason).toBe('shop_welcome');
    expect(pensionPrompt?.npcId).toBe('hajj_ibrahim_pension');

    // 2. Outdoors when an NPC has a pending follow-up hook, they ONLY initiate if within perception range
    const mahmoudLive = liveStates.usta_mahmoud;
    expect(mahmoudLive).toBeDefined();
    const memories = addNpcFollowUpHook([], {
      npcId: 'usta_mahmoud',
      kind: 'directions_followup',
      tag: 'directions',
      subjectId: 'venue_hara_pension_lobby',
      subjectLabel: { ar: 'بنسيون الوادي', en: 'El-Wadi Pension' },
      day: 1,
      location: mahmoudLive.location,
    });

    const mahmoudPos = mahmoudLive.position;
    const farPrompt = evaluateProactiveInitiation({
      day: 2,
      timeSlot: 'morning',
      minuteOfDay: 510,
      location: mahmoudLive.location,
      playerPosition: { x: mahmoudPos.x - 10, z: 0.85 },
      npcRuntimeStates: liveStates,
      relationships: [],
      knowledgeLedger: [],
      npcMemories: memories,
      rumors: [],
      proactiveInitiatedKeys: [],
      composerCatalog: catalog,
    });
    expect(farPrompt).toBeNull();

    const nearPrompt = evaluateProactiveInitiation({
      day: 2,
      timeSlot: 'morning',
      minuteOfDay: 510,
      location: mahmoudLive.location,
      playerPosition: {
        x: mahmoudPos.x + (mahmoudLive.facingX ?? 1) * 1.8,
        z: mahmoudPos.z,
      },
      npcRuntimeStates: liveStates,
      relationships: [],
      knowledgeLedger: [],
      npcMemories: memories,
      rumors: [],
      proactiveInitiatedKeys: [],
      composerCatalog: catalog,
    });
    expect(nearPrompt).not.toBeNull();
    expect(nearPrompt?.reason).toBe('memory_followup');
    expect(nearPrompt?.npcId).toBe('usta_mahmoud');
  });
});

describe('2D A* Waypoint Navigation & Behavioral Utility AI', () => {
  it('computes obstacle-free A* path around the central pension reception desk with zero clipping', () => {
    const profile = getSceneNavigationProfile('venue_hara_pension_lobby');
    expect(profile.obstacles.length).toBeGreaterThan(0);

    // Straight line through the central reception desk obstacle (minX:-0.7..1.6, minZ:1.05..1.85)
    const start = { x: -1.0, z: 1.15 };
    const goal = { x: 2.1, z: 1.15 };
    expect(hasClearLineOfSight2D(start, goal, profile.obstacles)).toBe(false);

    const path = computeNavPath2D(profile, start, goal);
    expect(path.length).toBeGreaterThanOrEqual(2);

    // Every computed waypoint must be outside obstacles
    for (const pt of path) {
      expect(isPointInsideObstacle(pt, profile.obstacles, 0.05)).toBe(false);
    }

    // Stepping along the path smoothly reaches the goal while avoiding obstacles
    let cur = { ...start };
    let remaining = [...path];
    for (let i = 0; i < 80; i += 1) {
      const stepped = stepAlongNavPath({
        profile,
        current: cur,
        waypoints: remaining,
        speed: 1.4,
        dt: 0.1,
      });
      cur = stepped.nextPosition;
      remaining = stepped.remainingWaypoints;
      expect(isPointInsideObstacle(cur, profile.obstacles, 0.02)).toBe(false);
      if (stepped.arrived) break;
    }
    expect(Math.hypot(cur.x - goal.x, cur.z - goal.z)).toBeLessThan(0.35);
  });

  it('derives realistic moods, checks visual perception cones, and autonomously pairs free NPCs to socialize', () => {
    expect(
      deriveNpcMood({
        needs: { energy: 25, sustenance: 60, duty: 80, social: 60, leisure: 50 },
        isOnDuty: false,
        isFriday: false,
        minuteOfDay: 1100,
      })
    ).toBe('tired');

    expect(
      deriveNpcMood({
        needs: { energy: 80, sustenance: 80, duty: 90, social: 70, leisure: 80 },
        isOnDuty: false,
        isFriday: true,
        minuteOfDay: 600,
      })
    ).toBe('relaxed_friday');

    // Perception blocks targets far behind facing direction on exterior streets
    expect(
      canNpcPerceiveTarget({
        npcLocation: 'street',
        npcPosition: { x: 0, z: 0.8 },
        npcFacingX: 1,
        targetLocation: 'street',
        targetPosition: { x: -4.5, z: 0.8 },
      })
    ).toBe(false);
    expect(
      canNpcPerceiveTarget({
        npcLocation: 'street',
        npcPosition: { x: 0, z: 0.8 },
        npcFacingX: 1,
        targetLocation: 'street',
        targetPosition: { x: 3.5, z: 0.8 },
      })
    ).toBe(true);

    // Two free off-duty NPCs with low social need in the same alley autonomously pair up to chat!
    const mkFreeNpc = (id: string, x: number): NpcLiveRuntimeState => ({
      npcId: id,
      location: 'alley',
      position: { x, z: 0.7 },
      targetPosition: { x, z: 0.7 },
      needs: { energy: 75, sustenance: 75, duty: 90, social: 35, leisure: 60 },
      activeGoalId: 'alley_stroll',
      activeGoalLabel: { ar: 'يتمشى في الحارة', en: 'Strolling in the alley' },
      intentPhase: 'performing_activity',
      nextLocationId: null,
      nextDestinationLabel: null,
      availability: 'available',
      isOnDuty: false,
      lastUpdatedMinute: 1000,
    });

    const a = mkFreeNpc('npc_a', -1.2);
    const b = mkFreeNpc('npc_b', 1.4);
    expect(
      evaluateNpcUtilityBehavior({ state: a, hasNearbySocialPartner: true }).chosen
    ).toBe('socialize_npc');

    // Use a day+timeBucket where (timeBucket + day) % 2 === 0 (day 2, minute 1000 => bucket 40, 42 % 2 === 0)
    const { nextStates, socialExchanges } = applyUtilityAiAndSocializing({
      states: { npc_a: a, npc_b: b },
      day: 2,
      minuteOfDay: 1000,
      deltaMinutes: 1,
    });

    expect(socialExchanges.length).toBe(1);
    expect(nextStates.npc_a.intentPhase).toBe('socializing');
    expect(nextStates.npc_b.intentPhase).toBe('socializing');
    expect(nextStates.npc_a.socialPartnerId).toBe('npc_b');
    expect(nextStates.npc_b.socialPartnerId).toBe('npc_a');
    // They face each other
    expect(nextStates.npc_a.facingX).toBe(1);
    expect(nextStates.npc_b.facingX).toBe(-1);
  });
});
