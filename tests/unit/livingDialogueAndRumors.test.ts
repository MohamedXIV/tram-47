import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { composeNpcUtterance } from '../../src/narrative/dialogueComposer';
import {
  applyContentModPatches,
  getDialogueComposerCatalog,
  getRumorCatalog,
  isNpcRomanceEligible,
  resetContentRegistry,
} from '../../src/sim/contentRegistry';
import {
  createInitialRumors,
  getUnsharedRumorForNpc,
  propagateRumorsBetweenNpcs,
  seedRumorFromEvent,
} from '../../src/sim/rumors';
import {
  applySlowBurnInteraction,
  deriveCrushStage,
} from '../../src/sim/social';
import { useGameStore } from '../../src/store/gameStore';

describe('T-31: Living Composable Dialogue, Rumors, Slow-Burn Crush & Proactive Initiation', () => {
  beforeEach(() => {
    resetContentRegistry();
    useGameStore.getState().startNewGame(false);
  });

  afterEach(() => {
    resetContentRegistry();
  });

  it('composes bilingual context-aware utterances respecting knowledge fog and anti-repetition', () => {
    const catalog = getDialogueComposerCatalog();
    const u1 = composeNpcUtterance(catalog, {
      speakerId: 'amm_hassan',
      speakerName: { ar: 'بواب العمارة', en: 'The Doorman' },
      voice: 'doorman_watchful',
      address: { ar: 'يا أفندي', en: 'Effendi' },
      locationName: { ar: 'شارع حي الأفندية', en: 'Effendiya Street' },
      timeSlot: 'morning',
      day: 1,
      socialTier: 'stranger',
      crushStage: 'none',
      npcActivity: { ar: 'مراقبة مدخل العمارة', en: 'Watching the entrance' },
      recentClauseIds: [],
      seed: 101,
    });

    expect(u1.text.ar).toContain('يا أفندي');
    expect(u1.text.en).toContain('Effendi');
    expect(u1.text.ar).not.toContain('{{');
    expect(u1.text.en).not.toContain('{{');
    expect(u1.clauseIds).toHaveLength(3);

    const u2 = composeNpcUtterance(catalog, {
      speakerId: 'amm_hassan',
      speakerName: { ar: 'بواب العمارة', en: 'The Doorman' },
      voice: 'doorman_watchful',
      address: { ar: 'يا أحمد أفندي', en: 'Ahmed Effendi' },
      locationName: { ar: 'شارع حي الأفندية', en: 'Effendiya Street' },
      timeSlot: 'evening',
      day: 1,
      socialTier: 'stranger',
      crushStage: 'none',
      npcActivity: { ar: 'مراقبة مدخل العمارة', en: 'Watching the entrance' },
      recentClauseIds: u1.clauseIds,
      seed: 102,
    });

    expect(u2.text.ar).toContain('يا أحمد أفندي');
    expect(u2.lineId).not.toBe(u1.lineId);
  });

  it('propagates warm rumors between co-located NPCs and decays heat', () => {
    const initial = createInitialRumors(getRumorCatalog(), 1);
    const fouadBefore = initial.find((r) => r.id === 'rumor_khawaga_constantin');
    expect(fouadBefore?.knownByNpcIds).toEqual(['nadia']);

    const spread = propagateRumorsBetweenNpcs({
      rumors: initial,
      timeSlot: 'morning',
      npcLocations: [
        { npcId: 'nadia', location: 'street' },
        { npcId: 'amm_hassan', location: 'street' },
        { npcId: 'moallem_abdo', location: 'hara_alley' },
      ],
    });

    expect(spread.newlySpreadCount).toBeGreaterThan(0);
    const fouadAfter = spread.rumors.find((r) => r.id === 'rumor_khawaga_constantin');
    expect(fouadAfter?.knownByNpcIds).toContain('amm_hassan');
    expect(fouadAfter?.knownByNpcIds).not.toContain('moallem_abdo');
    expect(fouadAfter!.heat).toBeLessThan(fouadBefore!.heat);
  });

  it('discovers a famous barber organically through NPC rumor inquiry without reading the newspaper', () => {
    const store = useGameStore.getState();
    expect(store.discoveredBarberIds).not.toContain('barber_monsieur_antoine');

    useGameStore.getState().setLocation('street');
    useGameStore.getState().talkToNpc('amm_hassan');

    // Amm Hassan holds rumor_salon_antoine initially.
    // Either talkToNpc already shared it (if composed) or askCurrentNpcForRumor shares it.
    if (
      !useGameStore
        .getState()
        .discoveredBarberIds.includes('barber_monsieur_antoine')
    ) {
      const heard = useGameStore.getState().askCurrentNpcForRumor();
      expect(heard).toBe(true);
    }

    const after = useGameStore.getState();
    expect(after.discoveredBarberIds).toContain('barber_monsieur_antoine');
    const shared = after.rumors.find((r) => r.id === 'rumor_salon_antoine');
    expect(shared?.sharedWithPlayer).toBe(true);
  });

  it('enforces slow-burn CrushStage gated by romanceEligible and multi-day progression', () => {
    expect(isNpcRomanceEligible('nadia')).toBe(true);
    expect(isNpcRomanceEligible('amm_hassan')).toBe(false);

    // Day 1 spamming cannot trigger crush due to DAILY_SOCIAL_CAPS
    let rels: ReturnType<typeof useGameStore.getState>['relationships'] = [];
    let gains: ReturnType<typeof useGameStore.getState>['dailySocialGains'] = [];
    for (let i = 0; i < 5; i += 1) {
      const res = applySlowBurnInteraction(rels, gains, {
        day: 1,
        npcId: 'nadia',
        requestedFamiliarity: 8,
        requestedAffection: 6,
        requestedTrust: 6,
      });
      rels = res.relationships;
      gains = res.dailySocialGains;
    }
    const day1Rel = rels.find((r) => r.fromId === 'nadia' && r.toId === 'player')!;
    expect(deriveCrushStage(day1Rel, true)).toBe('none');

    // Non-eligible NPC never develops crush even at maxed stats
    expect(
      deriveCrushStage(
        {
          fromId: 'amm_hassan',
          toId: 'player',
          familiarity: 95,
          affection: 80,
          trust: 75,
          respect: 70,
          tags: ['warm_spark'],
        },
        false
      )
    ).toBe('none');

    // Multi-day progression reaches noticed -> fond -> smitten -> mutual_spark
    expect(
      deriveCrushStage(
        {
          fromId: 'nadia',
          toId: 'player',
          familiarity: 30,
          affection: 15,
          trust: 10,
          respect: 5,
          tags: [],
        },
        true
      )
    ).toBe('noticed');

    expect(
      deriveCrushStage(
        {
          fromId: 'nadia',
          toId: 'player',
          familiarity: 85,
          affection: 60,
          trust: 45,
          respect: 30,
          tags: ['warm_spark'],
        },
        true
      )
    ).toBe('mutual_spark');
  });

  it('triggers proactive NPC initiation, opens interactive choices, and enforces cooldowns', () => {
    // Move to street where Amm Hassan & Nadia are present with hot unshared rumors
    useGameStore.getState().setLocation('street');
    const prompt = useGameStore.getState().pendingProactivePrompt;
    expect(prompt).not.toBeNull();
    expect(prompt?.reason).toBe('rumor');

    const answered = useGameStore.getState().respondToProactivePrompt();
    expect(answered).toBe(true);

    const dlg = useGameStore.getState().activeDialogue;
    expect(dlg?.layer).toBe('composed');
    expect(dlg?.choices && dlg.choices.length).toBeGreaterThan(0);

    // Choose option 0 -> applies slow-burn social deltas & clears choices
    useGameStore.getState().selectDialogueChoice(0);
    const afterChoice = useGameStore.getState();
    expect(afterChoice.activeDialogue?.choices).toEqual([]);
    expect(afterChoice.relationships.length).toBeGreaterThan(0);

    // Cooldown prevents re-triggering in the same slot/location
    useGameStore.getState().closeDialogue();
    const recheck = useGameStore.getState().checkProactiveInitiation();
    expect(recheck).toBeNull();
  });

  it('seeds player-event rumors on hiring and supports Mod JSON composer/rumor patches', () => {
    useGameStore.getState().applyForJob('archives_clerk');
    const jobRumor = useGameStore
      .getState()
      .rumors.find((r) => r.topic === 'player_career');
    expect(jobRumor).toBeDefined();

    // Test Mod JSON patch injection for both composer clauses and ambient rumors
    applyContentModPatches([
      {
        modId: 'mod_alexandria_gossip',
        rumorPatch: {
          ambientRumors: [
            {
              id: 'rumor_mod_corniche',
              topic: 'mod_news',
              subjectId: 'alexandria_corniche',
              initialHolders: ['moallem_abdo'],
              heat: 95,
              tags: ['mod', 'alexandria'],
              text: {
                ar: 'بيقولوا قطر إسكندرية الجديد بيوصل في تلات ساعات بس!',
                en: 'They say the new Alexandria express makes the run in just three hours!',
              },
            },
          ],
        },
        composerPatch: {
          openings: [
            {
              id: 'open_mod_alex',
              voices: ['ahwa_sage'],
              weight: 500,
              expression: 'knowing',
              text: {
                ar: 'يا سلام يا {{address}}!',
                en: 'Splendid day, {{address}}!',
              },
            },
          ],
        },
      },
    ]);

    const modRumors = createInitialRumors(getRumorCatalog(), 1);
    const abdoRumor = getUnsharedRumorForNpc(modRumors, 'moallem_abdo');
    expect(abdoRumor?.id).toBe('rumor_mod_corniche');

    const seeded = seedRumorFromEvent(modRumors, getRumorCatalog(), {
      templateKey: 'job_hired',
      subjectId: 'test_job',
      detail: { ar: 'كاتب', en: 'Clerk' },
      day: 2,
      initialHolders: ['moallem_abdo'],
    });
    expect(seeded.some((r) => r.subjectId === 'test_job')).toBe(true);
  });
});
