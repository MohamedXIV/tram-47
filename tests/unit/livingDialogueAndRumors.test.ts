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
import { getNpcPresenceAtTime } from '../../src/sim/schedules';
import {
  applySlowBurnInteraction,
  deriveCrushStage,
} from '../../src/sim/social';
import { useGameStore } from '../../src/store/gameStore';

describe('T-31 & T-32: Living Composable Dialogue, Rumors, Slow-Burn Crush & Proactive Initiation', () => {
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
      speakerId: 'farid_shawky',
      speakerName: { ar: 'أفندي وسيم يحمل لفافة رسوم معمارية', en: 'Well-Tailored Effendi' },
      voice: 'effendi_neighbor',
      address: { ar: 'يا أفندي', en: 'Effendi' },
      locationName: { ar: 'شارع حي الأفندية', en: 'Effendiya Street' },
      timeSlot: 'morning',
      day: 1,
      socialTier: 'stranger',
      crushStage: 'none',
      npcActivity: { ar: 'مراجعة رسومات الواجهة', en: 'Reviewing facade blueprints' },
      recentClauseIds: [],
      seed: 101,
    });

    expect(u1.text.ar).toContain('يا أفندي');
    expect(u1.text.en).toContain('Effendi');
    expect(u1.text.ar).not.toContain('{{');
    expect(u1.text.en).not.toContain('{{');
    expect(u1.clauseIds).toHaveLength(3);

    const u2 = composeNpcUtterance(catalog, {
      speakerId: 'farid_shawky',
      speakerName: { ar: 'فريد شوقي أفندي', en: 'Farid Shawky Effendi' },
      voice: 'effendi_neighbor',
      address: { ar: 'يا أحمد أفندي', en: 'Ahmed Effendi' },
      locationName: { ar: 'شارع حي الأفندية', en: 'Effendiya Street' },
      timeSlot: 'evening',
      day: 1,
      socialTier: 'stranger',
      crushStage: 'none',
      npcActivity: { ar: 'مراجعة رسومات الواجهة', en: 'Reviewing facade blueprints' },
      recentClauseIds: u1.clauseIds,
      seed: 102,
    });

    expect(u2.text.ar).toContain('يا أحمد أفندي');
    expect(u2.lineId).not.toBe(u1.lineId);
  });

  it('propagates warm rumors between co-located NPCs and decays heat', () => {
    const initial = createInitialRumors(getRumorCatalog(), 1);
    const fouadBefore = initial.find((r) => r.id === 'rumor_khawaga_constantin');
    expect(fouadBefore?.knownByNpcIds).toEqual(['layla_mansour']);

    const spread = propagateRumorsBetweenNpcs({
      rumors: initial,
      timeSlot: 'morning',
      npcLocations: [
        { npcId: 'layla_mansour', location: 'street' },
        { npcId: 'farid_shawky', location: 'street' },
        { npcId: 'ostaz_kamal', location: 'hara_alley' },
      ],
    });

    expect(spread.newlySpreadCount).toBeGreaterThan(0);
    const fouadAfter = spread.rumors.find((r) => r.id === 'rumor_khawaga_constantin');
    expect(fouadAfter?.knownByNpcIds).toContain('farid_shawky');
    expect(fouadAfter?.knownByNpcIds).not.toContain('ostaz_kamal');
    expect(fouadAfter!.heat).toBeLessThan(fouadBefore!.heat);
  });

  it('discovers a famous barber organically through NPC rumor inquiry without reading the newspaper', () => {
    const store = useGameStore.getState();
    expect(store.discoveredBarberIds).not.toContain('barber_monsieur_antoine');

    // Raise familiarity to 'recognized' so Farid shares neighborhood rumors
    useGameStore.setState({
      relationships: [
        ...store.relationships,
        {
          fromId: 'farid_shawky',
          toId: 'player',
          familiarity: 18,
          affection: 6,
          trust: 8,
          respect: 8,
          tags: [],
        },
      ],
    });

    useGameStore.getState().setLocation('street');
    const faridPos = getNpcPresenceAtTime('farid_shawky', 'morning')!.position;
    useGameStore.getState().syncPlayerPosition(faridPos);
    useGameStore.getState().talkToNpc('farid_shawky');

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
    expect(isNpcRomanceEligible('layla_mansour')).toBe(true);
    expect(isNpcRomanceEligible('farid_shawky')).toBe(true);
    expect(isNpcRomanceEligible('hanem_safiya')).toBe(false);

    let rels: ReturnType<typeof useGameStore.getState>['relationships'] = [];
    let gains: ReturnType<typeof useGameStore.getState>['dailySocialGains'] = [];
    for (let i = 0; i < 5; i += 1) {
      const res = applySlowBurnInteraction(rels, gains, {
        day: 1,
        npcId: 'layla_mansour',
        requestedFamiliarity: 8,
        requestedAffection: 6,
        requestedTrust: 6,
      });
      rels = res.relationships;
      gains = res.dailySocialGains;
    }
    const day1Rel = rels.find(
      (r) => r.fromId === 'layla_mansour' && r.toId === 'player'
    )!;
    expect(deriveCrushStage(day1Rel, true)).toBe('none');

    expect(
      deriveCrushStage(
        {
          fromId: 'hanem_safiya',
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

    expect(
      deriveCrushStage(
        {
          fromId: 'layla_mansour',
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
          fromId: 'layla_mansour',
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
    // NPCs only initiate proactive rumors once they have genuinely met and recognize the player
    useGameStore.setState({
      relationships: [
        {
          fromId: 'layla_mansour',
          toId: 'player',
          familiarity: 20,
          affection: 5,
          trust: 10,
          respect: 8,
          tags: [],
        },
      ],
      npcMemories: [
        {
          npcId: 'layla_mansour',
          interactionCount: 2,
          firstMetDay: 1,
          firstMetLocation: 'street',
          lastSpokenDay: 1,
          lastSpokenMinute: 430,
          lastLocation: 'street',
          events: [{ kind: 'first_meeting', day: 1, location: 'street' }],
        },
      ],
    });
    useGameStore.getState().setLocation('street');
    const prompt = useGameStore.getState().pendingProactivePrompt;
    expect(prompt).not.toBeNull();
    expect(prompt?.reason).toBe('rumor');

    if (prompt && prompt.approachState === 'approaching') {
      useGameStore
        .getState()
        .completeProactiveApproach(
          prompt.npcId,
          useGameStore.getState().playerPosition
        );
    }

    const answered = useGameStore.getState().respondToProactivePrompt();
    expect(answered).toBe(true);

    const dlg = useGameStore.getState().activeDialogue;
    expect(dlg?.layer).toBe('composed');
    expect(dlg?.choices && dlg.choices.length).toBeGreaterThan(0);

    useGameStore.getState().selectDialogueChoice(0);
    const afterChoice = useGameStore.getState();
    expect(afterChoice.activeDialogue?.choices).toEqual([]);
    expect(afterChoice.relationships.length).toBeGreaterThan(0);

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

    applyContentModPatches([
      {
        modId: 'mod_alexandria_gossip',
        rumorPatch: {
          ambientRumors: [
            {
              id: 'rumor_mod_corniche',
              topic: 'mod_news',
              subjectId: 'alexandria_corniche',
              initialHolders: ['ostaz_kamal'],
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
    const kamalRumor = getUnsharedRumorForNpc(modRumors, 'ostaz_kamal');
    expect(kamalRumor?.id).toBe('rumor_mod_corniche');

    const seeded = seedRumorFromEvent(modRumors, getRumorCatalog(), {
      templateKey: 'job_hired',
      subjectId: 'test_job',
      detail: { ar: 'كاتب', en: 'Clerk' },
      day: 2,
      initialHolders: ['ostaz_kamal'],
    });
    expect(seeded.some((r) => r.subjectId === 'test_job')).toBe(true);
  });
});
