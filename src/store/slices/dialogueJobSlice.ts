import {
  getActiveContentRegistry,
  getDialogueComposerCatalog,
  getLocationDef,
  getNpcDialogueVoice,
  getNpcFormalName,
  getNpcIntroSelfFlags,
  getNpcScheduleEntry,
  getRumorCatalog,
  isNpcRomanceEligible,
} from '../../sim/contentRegistry';
import strings from '../../../content/i18n/strings.json';
import { realizeDialogueWithByok } from '../../narrative/byokRealizer';
import {
  composeNpcUtterance,
  getProactiveTemplate,
  interpolateComposerTokens,
  type ComposeContext,
} from '../../narrative/dialogueComposer';
import { resolveConversationLayer } from '../../narrative/storyDirector';
import { generateBackgroundNpcsForLocation } from '../../sim/cast';
import { applyJobFlags, RENT_CYCLE_DAYS } from '../../sim/economy';
import { isWorldInputLocked } from '../../sim/interactions';
import {
  askActorAboutPlace,
  askNpcAboutPlace,
  advancePlaceStage,
  getJobOfficePlaceId,
  recordKnowledge,
  resolveSpeakerDisplayName,
} from '../../sim/knowledge';
import {
  applyNarrativeEffects,
  getRelationship,
  recordWorldEvent,
} from '../../sim/ledgers';
import { buildNpcDailyPlan } from '../../sim/lifeMatrix';
import {
  buildNpcProactiveCooldownKey,
  buildSlotProactiveCooldownKey,
  evaluateProactiveInitiation,
} from '../../sim/proactiveInitiation';
import {
  hasAccessToInteriorLocation,
  settleWeeklyPropertyLedger,
  summarizeWeeklyPropertyCashflow,
} from '../../sim/propertyMarket';
import {
  buildPlayerRuleContext,
  deriveEffectiveSocialTitle,
  derivePropertyStewardshipAdjustment,
  deriveSocialInteractionBonus,
} from '../../sim/rules';
import {
  getUnsharedRumorForNpc,
  markRumorSharedWithPlayer,
  seedRumorFromEvent,
  type RumorRecord,
} from '../../sim/rumors';
import {
  applySlowBurnInteraction,
  deriveCrushStage,
  deriveSocialTier,
} from '../../sim/social';
import type { BilingualText, ExpressionId, NpcId } from '../../sim/types';
import {
  deriveNetWeeklyRentDue,
  dialogueRuntime,
  propertyCatalog,
  getCurrentDialogueAddress,
  interpolateDialogueAddress,
  neighborhoodStorylets,
  npcDialoguePools,
  starterJobsCatalog,
  storeSeq,
  wardrobeAndBarbersCatalog,
  type GameStoreState,
  type StoreGet,
  type StoreSet,
} from '../storeShared';

function appendRecentClauses(
  existing: readonly string[],
  added: readonly string[]
): string[] {
  const merged = [...existing, ...added];
  return merged.length > 14 ? merged.slice(merged.length - 14) : merged;
}

function buildComposeContextForNpc(
  state: GameStoreState,
  speakerId: NpcId,
  preferredTopic?: string,
  explicitRumor?: RumorRecord | null
): ComposeContext {
  const rel = getRelationship(state.relationships, speakerId, 'player');
  const socialTier = deriveSocialTier(rel);
  const crushStage = deriveCrushStage(rel, isNpcRomanceEligible(speakerId));
  const planSlot = buildNpcDailyPlan(speakerId, state.day).slots[state.timeSlot];
  const locDef = getLocationDef(state.location);
  const locationName: BilingualText = locDef?.name ?? {
    ar: state.location,
    en: state.location,
  };
  const speakerName: BilingualText = {
    ar: resolveSpeakerDisplayName(speakerId, 'ar', state.knowledgeLedger),
    en: resolveSpeakerDisplayName(speakerId, 'en', state.knowledgeLedger),
  };
  const activeJob = state.activeJobId
    ? starterJobsCatalog.find((j) => j.id === state.activeJobId)
    : undefined;
  const activeRumor =
    explicitRumor !== undefined
      ? explicitRumor
      : getUnsharedRumorForNpc(state.rumors, speakerId);

  let barberName: BilingualText | undefined;
  if (state.currentBarberId) {
    barberName = wardrobeAndBarbersCatalog.barbers.find(
      (b) => b.id === state.currentBarberId
    )?.name;
  } else if (activeRumor?.unlocksBarberId) {
    barberName = wardrobeAndBarbersCatalog.barbers.find(
      (b) => b.id === activeRumor.unlocksBarberId
    )?.name;
  }

  return {
    speakerId,
    speakerName,
    voice: getNpcDialogueVoice(speakerId),
    address: getCurrentDialogueAddress(state, speakerId),
    locationName,
    timeSlot: state.timeSlot,
    day: state.day,
    socialTier,
    crushStage,
    npcActivity: planSlot.activity,
    playerJobTitle: activeJob?.title,
    barberName,
    activeRumor,
    preferredTopic,
    recentClauseIds: state.recentClauseIds,
    seed: state.dialogueSeed,
  };
}

function applyRumorDiscoverySideEffects(
  state: GameStoreState,
  rumor: RumorRecord | null
): {
  rumors: RumorRecord[];
  discoveredBarberIds: string[];
  statusNotice: GameStoreState['statusNotice'];
} {
  if (!rumor) {
    return {
      rumors: state.rumors,
      discoveredBarberIds: state.discoveredBarberIds,
      statusNotice: state.statusNotice,
    };
  }
  const nextRumors = markRumorSharedWithPlayer(state.rumors, rumor.id);
  let nextBarbers = state.discoveredBarberIds;
  let nextNotice = state.statusNotice;

  if (
    rumor.unlocksBarberId &&
    !state.discoveredBarberIds.includes(rumor.unlocksBarberId)
  ) {
    const barber = wardrobeAndBarbersCatalog.barbers.find(
      (b) => b.id === rumor.unlocksBarberId
    );
    if (barber) {
      nextBarbers = [...state.discoveredBarberIds, barber.id];
      nextNotice = {
        id: storeSeq.notice++,
        text:
          state.language === 'ar'
            ? `سمعت عن صالون شهير في الحديث: ${barber.name.ar}`
            : `Learned about a famous salon through word of mouth: ${barber.name.en}`,
        tone: 'success',
      };
    }
  }

  return {
    rumors: nextRumors,
    discoveredBarberIds: nextBarbers,
    statusNotice: nextNotice,
  };
}

export function createDialogueJobActions(
  set: StoreSet,
  get: StoreGet
): Pick<
  GameStoreState,
  | 'applyForJob'
  | 'payRent'
  | 'talkToAmmHassan'
  | 'recordKnownFact'
  | 'askCurrentNpcAboutPlace'
  | 'askCurrentNpcForRumor'
  | 'checkProactiveInitiation'
  | 'respondToProactivePrompt'
  | 'dismissProactivePrompt'
  | 'getBackgroundPassersby'
  | 'talkToBackgroundPasserby'
  | 'askBackgroundPasserbyAboutPlace'
  | 'talkToNpc'
  | 'introduceSelfToCurrentNpc'
  | 'selectDialogueChoice'
  | 'continueDialogue'
  | 'closeDialogue'
  | 'toggleFurnishMode'
  | 'selectFurniture'
  | 'moveFurniture'
  | 'pushNotice'
  | 'clearNotice'
> {
  const maybeEnhanceWithByok = (
    lineId: string,
    speakerId: string,
    baseLine: string,
    baseExpression: ExpressionId
  ) => {
    const s = get();
    if (!s.byokSettings.enabled || !s.byokSettings.apiKey.trim()) return;
    const lang = s.language;
    void realizeDialogueWithByok({
      settings: s.byokSettings,
      speakerId,
      language: lang,
      location: s.location,
      timeSlot: s.timeSlot,
      day: s.day,
      baseLine,
      baseExpression,
      beliefs: s.beliefs,
    }).then((result) => {
      if (!result.ok) return;
      const current = get().activeDialogue;
      if (!current || current.lineId !== lineId) return;
      set({
        activeDialogue: {
          ...current,
          expression: result.expression,
          text: {
            ...current.text,
            [lang]: result.text,
          },
          realizedByByok: true,
        },
      });
    });
  };

  return {
    applyForJob: (jobId) => {
      const state = get();
      const job = starterJobsCatalog.find((j) => j.id === jobId);
      if (!job || state.activeJobId === job.id) return;

      const nextFlags = applyJobFlags(state.flags, starterJobsCatalog, job);
      const t = strings[state.language];

      const nextEvents = recordWorldEvent(state.events, {
        id: `evt_job_${job.id}_${storeSeq.event++}`,
        type: 'job_hired',
        day: state.day,
        timeSlot: state.timeSlot,
        location: state.location,
        actors: ['player'],
        witnesses: ['player'],
        tags: ['career', job.id],
      });

      const officePlaceId = getJobOfficePlaceId(job.id);
      const nextKnowledge = officePlaceId
        ? advancePlaceStage(
            state.knowledgeLedger,
            'player',
            officePlaceId,
            'heard_clue',
            'newspaper',
            state.day
          )
        : state.knowledgeLedger;

      const registry = getActiveContentRegistry();
      const localNpcs = registry.scheduledNpcIds.filter(
        (id) => getNpcScheduleEntry(id, state.timeSlot)?.location === state.location
      );
      const holders =
        localNpcs.length > 0
          ? localNpcs
          : registry.scheduledNpcIds.slice(0, 2);
      const nextRumors = seedRumorFromEvent(state.rumors, getRumorCatalog(), {
        templateKey: 'job_hired',
        subjectId: job.id,
        detail: job.title,
        day: state.day,
        initialHolders: holders,
      });

      set({
        activeJobId: job.id,
        jobHiredDay: state.day,
        flags: nextFlags,
        events: nextEvents,
        knowledgeLedger: nextKnowledge,
        rumors: nextRumors,
        statusNotice: {
          id: storeSeq.notice++,
          text: `${t.notices.hiredPrefix} ${job.title[state.language]}`,
          tone: 'success',
        },
      });
    },

    payRent: () => {
      const state = get();
      const t = strings[state.language];
      const cashflow = summarizeWeeklyPropertyCashflow(
        state.propertyPortfolio,
        propertyCatalog
      );
      const rentRuleCtx = buildPlayerRuleContext({
        profile: state.playerRuleProfile,
        piasters: state.piasters,
        propertyPortfolio: state.propertyPortfolio,
        knowledgeLedger: state.knowledgeLedger,
      });
      const rentEffTitle = deriveEffectiveSocialTitle(
        rentRuleCtx,
        state.activeRulePack
      );
      const stewardshipAdj = derivePropertyStewardshipAdjustment(
        cashflow.netWeeklyDelta,
        state.playerRuleProfile,
        state.activeRulePack,
        rentEffTitle.id
      );
      const effectiveStartPiasters =
        state.piasters + stewardshipAdj.stewardshipDeltaPiasters;
      const settlement =
        effectiveStartPiasters < 0
          ? { settled: false, nextPiasters: state.piasters, portfolio: state.propertyPortfolio }
          : settleWeeklyPropertyLedger({
              portfolio: state.propertyPortfolio,
              catalog: propertyCatalog,
              piasters: effectiveStartPiasters,
              day: state.day,
            });

      if (!settlement.settled) {
        set({
          statusNotice: {
            id: storeSeq.notice++,
            text: t.newspaper.rentInsufficient,
            tone: 'warning',
          },
        });
        return false;
      }

      const paidWeek = Math.max(1, Math.floor(state.nextRentDay / RENT_CYCLE_DAYS));
      const nextFlags = state.flags.filter((f) => f !== 'rent_due');
      const paidFlag = `rent_paid_week_${paidWeek}`;
      if (!nextFlags.includes(paidFlag)) {
        nextFlags.push(paidFlag);
      }

      set({
        piasters: settlement.nextPiasters,
        propertyPortfolio: settlement.portfolio,
        rentAmountPiasters: deriveNetWeeklyRentDue(settlement.portfolio),
        nextRentDay: state.nextRentDay + RENT_CYCLE_DAYS,
        rentOverdue: false,
        flags: nextFlags,
        statusNotice: {
          id: storeSeq.notice++,
          text: t.notices.rentPaid,
          tone: 'success',
        },
      });
      return true;
    },

    talkToAmmHassan: () => {
      get().talkToNpc('amm_hassan');
    },

    recordKnownFact: (entry) =>
      set((state) => ({
        knowledgeLedger: recordKnowledge(state.knowledgeLedger, entry),
      })),

    askCurrentNpcAboutPlace: (placeId) => {
      const state = get();
      if (!state.activeDialogue) return null;

      // Support Tier-3 Generated Background Passersby directly inside DialogueOverlay
      if (state.activeDialogue.speakerActor) {
        const actor = state.activeDialogue.speakerActor;
        const result = askActorAboutPlace({
          ledger: state.knowledgeLedger,
          profile: actor.knowledgeProfile,
          placeId,
          day: state.day,
        });
        set({
          knowledgeLedger: result.nextLedger,
          dialogueSeed: state.dialogueSeed + 1,
          activeDialogue: {
            ...state.activeDialogue,
            lineId: `wayfinding_${actor.id}_${placeId}_${state.dialogueSeed}`,
            expression: result.outcome === 'does_not_know' ? 'curious' : 'knowing',
            text: result.reply,
          },
        });
        return result;
      }

      const speakerId = state.activeDialogue.speakerId as NpcId;
      if (!npcDialoguePools[speakerId]) return null;

      const result = askNpcAboutPlace({
        ledger: state.knowledgeLedger,
        npcId: speakerId,
        placeId,
        day: state.day,
      });

      const rel = getRelationship(state.relationships, speakerId, 'player');
      const planSlot = buildNpcDailyPlan(speakerId, state.day).slots[state.timeSlot];

      set({
        knowledgeLedger: result.nextLedger,
        dialogueSeed: state.dialogueSeed + 1,
        activeDialogue: {
          lineId: `wayfinding_${speakerId}_${placeId}_${state.dialogueSeed}`,
          speakerId,
          expression: result.outcome === 'does_not_know' ? 'curious' : 'knowing',
          text: result.reply,
          layer: 'pool',
          realizedByByok: false,
          socialTier: deriveSocialTier(rel),
          crushStage: deriveCrushStage(rel, isNpcRomanceEligible(speakerId)),
          npcAvailability: planSlot.availability,
          npcActivity: planSlot.activity,
        },
      });
      return result;
    },

    askCurrentNpcForRumor: () => {
      const state = get();
      if (!state.activeDialogue || state.activeDialogue.speakerActor) {
        return false;
      }
      const speakerId = state.activeDialogue.speakerId as NpcId;
      if (!npcDialoguePools[speakerId]) return false;

      const rumor = getUnsharedRumorForNpc(state.rumors, speakerId);
      const ctx = buildComposeContextForNpc(
        state,
        speakerId,
        rumor ? 'rumor' : undefined,
        rumor
      );

      if (!rumor) {
        const addr = ctx.address;
        set({
          dialogueSeed: state.dialogueSeed + 1,
          activeDialogue: {
            ...state.activeDialogue,
            lineId: `no_rumor_${speakerId}_${state.dialogueSeed}`,
            expression: 'curious',
            text: {
              ar: `ما سمعتش خبر جديد لسه ${addr.ar}، بس لو دار كلام في الحي هقولك على طول.`,
              en: `Nothing fresh has reached my ears yet, ${addr.en}—but the moment word goes around, I will let you know.`,
            },
            layer: 'composed',
            choices: [],
            canContinue: false,
          },
        });
        return false;
      }

      const composed = composeNpcUtterance(getDialogueComposerCatalog(), ctx);
      const sideEffects = applyRumorDiscoverySideEffects(state, rumor);

      set({
        dialogueSeed: state.dialogueSeed + 1,
        recentClauseIds: appendRecentClauses(
          state.recentClauseIds,
          composed.clauseIds
        ),
        rumors: sideEffects.rumors,
        discoveredBarberIds: sideEffects.discoveredBarberIds,
        statusNotice: sideEffects.statusNotice,
        activeDialogue: {
          ...state.activeDialogue,
          lineId: composed.lineId,
          expression: composed.expression,
          text: composed.text,
          layer: 'composed',
          rumorId: rumor.id,
          choices: [],
          canContinue: false,
          realizedByByok: false,
        },
      });
      return true;
    },

    checkProactiveInitiation: () => {
      const state = get();
      if (isWorldInputLocked(state)) return null;
      const prompt = evaluateProactiveInitiation({
        day: state.day,
        timeSlot: state.timeSlot,
        location: state.location,
        relationships: state.relationships,
        knowledgeLedger: state.knowledgeLedger,
        rumors: state.rumors,
        proactiveInitiatedKeys: state.proactiveInitiatedKeys,
        composerCatalog: getDialogueComposerCatalog(),
      });
      if (prompt) {
        set({ pendingProactivePrompt: prompt });
      }
      return prompt;
    },

    respondToProactivePrompt: () => {
      const state = get();
      const prompt = state.pendingProactivePrompt;
      if (!prompt) return false;

      dialogueRuntime.activeInkRunner = null;
      dialogueRuntime.activeStorylet = null;

      const npcKey = buildNpcProactiveCooldownKey(prompt.day, prompt.npcId);
      const slotKey = buildSlotProactiveCooldownKey(
        prompt.day,
        prompt.timeSlot,
        prompt.location
      );
      const nextKeys = [...state.proactiveInitiatedKeys, npcKey, slotKey].slice(-40);

      const explicitRumor = prompt.rumorId
        ? state.rumors.find((r) => r.id === prompt.rumorId) ?? null
        : undefined;
      const preferredTopic =
        prompt.reason === 'rumor'
          ? 'rumor'
          : prompt.reason === 'crush'
            ? 'crush_hint'
            : undefined;

      const ctx = buildComposeContextForNpc(
        state,
        prompt.npcId,
        preferredTopic,
        explicitRumor
      );
      const catalog = getDialogueComposerCatalog();
      const composed = composeNpcUtterance(catalog, ctx);
      const template = getProactiveTemplate(catalog, prompt.reason);

      const choices = template?.choices ?? [];
      dialogueRuntime.activeProactiveChoices =
        choices.length > 0 ? choices : null;

      const sideEffects = applyRumorDiscoverySideEffects(
        state,
        composed.rumorUsed ?? (explicitRumor ?? null)
      );

      const planSlot = buildNpcDailyPlan(prompt.npcId, state.day).slots[
        state.timeSlot
      ];

      set({
        dialogueSeed: state.dialogueSeed + 1,
        recentClauseIds: appendRecentClauses(
          state.recentClauseIds,
          composed.clauseIds
        ),
        proactiveInitiatedKeys: nextKeys,
        pendingProactivePrompt: null,
        rumors: sideEffects.rumors,
        discoveredBarberIds: sideEffects.discoveredBarberIds,
        statusNotice: sideEffects.statusNotice,
        newspaperOpen: false,
        officeOpen: false,
        shopOpen: false,
        shopfrontOpen: false,
        savesOpen: false,
        settingsOpen: false,
        characterCreationOpen: false,
        rankSheetOpen: false,
        barberSalonOpen: false,
        activeDialogue: {
          lineId: composed.lineId,
          speakerId: prompt.npcId,
          expression: composed.expression,
          text: composed.text,
          layer: 'composed',
          rumorId: composed.rumorUsed?.id ?? prompt.rumorId,
          proactiveReason: prompt.reason,
          choices: choices.map((c, idx) => ({
            id: c.id,
            index: idx,
            label: c.label,
          })),
          canContinue: false,
          realizedByByok: false,
          socialTier: ctx.socialTier,
          crushStage: ctx.crushStage,
          npcAvailability: planSlot.availability,
          npcActivity: planSlot.activity,
        },
      });
      return true;
    },

    dismissProactivePrompt: () => {
      const state = get();
      const prompt = state.pendingProactivePrompt;
      if (!prompt) return;
      const npcKey = buildNpcProactiveCooldownKey(prompt.day, prompt.npcId);
      const slotKey = buildSlotProactiveCooldownKey(
        prompt.day,
        prompt.timeSlot,
        prompt.location
      );
      set({
        proactiveInitiatedKeys: [
          ...state.proactiveInitiatedKeys,
          npcKey,
          slotKey,
        ].slice(-40),
        pendingProactivePrompt: null,
      });
    },

    getBackgroundPassersby: () => {
      const state = get();
      return generateBackgroundNpcsForLocation(
        state.day,
        state.timeSlot,
        state.location
      );
    },

    talkToBackgroundPasserby: (actorId) => {
      const state = get();
      const passersby = generateBackgroundNpcsForLocation(
        state.day,
        state.timeSlot,
        state.location
      );
      const actor = passersby.find((a) => a.id === actorId);
      if (!actor) return;

      dialogueRuntime.activeInkRunner = null;
      dialogueRuntime.activeStorylet = null;
      dialogueRuntime.activeProactiveChoices = null;

      set({
        newspaperOpen: false,
        officeOpen: false,
        shopOpen: false,
        shopfrontOpen: false,
        savesOpen: false,
        settingsOpen: false,
        characterCreationOpen: false,
        rankSheetOpen: false,
        activeDialogue: {
          lineId: `passerby_greet_${actor.id}_${state.day}_${state.timeSlot}`,
          speakerId: actor.id,
          speakerActor: actor,
          expression: 'curious',
          text: {
            ar: 'أفندم يا بيه؟ أنا في سكتي، لو بتسأل على عنوان قول لي وأشوف أعرفه ولا لأ.',
            en: 'Yes, effendi? I am on my way—if you need directions to a place, ask and I will tell you if I know it.',
          },
          layer: 'pool',
          realizedByByok: false,
        },
      });
    },

    askBackgroundPasserbyAboutPlace: (actorId, placeId) => {
      const state = get();
      const passersby = generateBackgroundNpcsForLocation(
        state.day,
        state.timeSlot,
        state.location
      );
      const actor = passersby.find((a) => a.id === actorId);
      if (!actor) return null;

      const result = askActorAboutPlace({
        ledger: state.knowledgeLedger,
        profile: actor.knowledgeProfile,
        placeId,
        day: state.day,
      });

      set({
        knowledgeLedger: result.nextLedger,
        statusNotice: {
          id: storeSeq.notice++,
          text: result.reply[state.language],
          tone: result.outcome === 'does_not_know' ? 'info' : 'success',
        },
      });
      return result;
    },

    talkToNpc: (speakerId) => {
      const state = get();
      const pool = npcDialoguePools[speakerId];
      if (!pool) return;

      dialogueRuntime.activeInkRunner = null;
      dialogueRuntime.activeStorylet = null;
      dialogueRuntime.activeProactiveChoices = null;

      const rel = getRelationship(state.relationships, speakerId, 'player');
      const derivedSocialTier = deriveSocialTier(rel);
      const derivedCrushStage = deriveCrushStage(
        rel,
        isNpcRomanceEligible(speakerId)
      );
      const planSlot = buildNpcDailyPlan(speakerId, state.day).slots[state.timeSlot];
      const liveNpcMeta = {
        socialTier: derivedSocialTier,
        crushStage: derivedCrushStage,
        npcAvailability: planSlot.availability,
        npcActivity: planSlot.activity,
      };

      const resolution = resolveConversationLayer({
        speakerId,
        language: state.language,
        location: state.location,
        timeSlot: state.timeSlot,
        day: state.day,
        mood: 'warm',
        flags: state.flags,
        beliefs: state.beliefs,
        seenLineIds: state.seenLineIds,
        completedInkScenes: state.completedInkScenes,
        completedStoryletIds: state.completedStoryletIds,
        seed: state.dialogueSeed,
        storyletCatalog: neighborhoodStorylets,
        pool,
      });

      if (!resolution) return;

      if (resolution.layer === 'ink') {
        const step = resolution.runner.step();
        dialogueRuntime.activeInkRunner = step.done
          ? null
          : { sceneId: resolution.sceneId, runner: resolution.runner };

        const mutated = applyNarrativeEffects(
          {
            day: state.day,
            energy: state.energy,
            piasters: state.piasters,
            flags: state.flags,
            beliefs: state.beliefs,
            relationships: state.relationships,
          },
          step.effects
        );

        const nextCompletedInk =
          step.done && !state.completedInkScenes.includes(resolution.sceneId)
            ? [...state.completedInkScenes, resolution.sceneId]
            : state.completedInkScenes;

        set({
          ...mutated,
          completedInkScenes: nextCompletedInk,
          newspaperOpen: false,
          officeOpen: false,
          shopOpen: false,
          shopfrontOpen: false,
          savesOpen: false,
          settingsOpen: false,
          activeDialogue: {
            lineId: `${resolution.sceneId}_0`,
            speakerId: step.speakerId,
            expression: step.expression,
            text: interpolateDialogueAddress({ ar: step.text, en: step.text }, getCurrentDialogueAddress(state, step.speakerId)),
            layer: 'ink',
            sceneId: resolution.sceneId,
            choices: step.choices.map((c) => ({
              id: `ink_choice_${c.index}`,
              index: c.index,
              label: { ar: c.text, en: c.text },
            })),
            canContinue: step.canContinue,
            ...liveNpcMeta,
          },
        });
        return;
      }

      if (resolution.layer === 'storylet') {
        const st = resolution.storylet;
        dialogueRuntime.activeStorylet = st;
        set({
          newspaperOpen: false,
          officeOpen: false,
          shopOpen: false,
          shopfrontOpen: false,
          savesOpen: false,
          settingsOpen: false,
          activeDialogue: {
            lineId: st.id,
            speakerId: st.speaker,
            expression: st.expression,
            text: interpolateDialogueAddress(st.opening, getCurrentDialogueAddress(state, st.speaker)),
            layer: 'storylet',
            sceneId: st.id,
            choices: st.choices.map((c, idx) => ({
              id: c.id,
              index: idx,
              label: c.label,
            })),
            canContinue: false,
            ...liveNpcMeta,
          },
        });
        return;
      }

      // Blend curated pool lines with the offline composable dialogue engine:
      // Prefer composed synthesis when NPC has a hot unshared rumor, active crush,
      // or on alternating turns so dialogue stays fresh and context-reactive.
      const shouldCompose =
        derivedCrushStage !== 'none' ||
        state.seenLineIds.includes(resolution.entry.id);

      if (shouldCompose) {
        const ctx = buildComposeContextForNpc(state, speakerId);
        const composed = composeNpcUtterance(getDialogueComposerCatalog(), ctx);
        const sideEffects = applyRumorDiscoverySideEffects(
          state,
          composed.rumorUsed
        );

        set({
          dialogueSeed: state.dialogueSeed + 1,
          recentClauseIds: appendRecentClauses(
            state.recentClauseIds,
            composed.clauseIds
          ),
          rumors: sideEffects.rumors,
          discoveredBarberIds: sideEffects.discoveredBarberIds,
          statusNotice: sideEffects.statusNotice,
          newspaperOpen: false,
          officeOpen: false,
          shopOpen: false,
          shopfrontOpen: false,
          savesOpen: false,
          settingsOpen: false,
          characterCreationOpen: false,
          rankSheetOpen: false,
          activeDialogue: {
            lineId: composed.lineId,
            speakerId,
            expression: composed.expression,
            text: composed.text,
            layer: 'composed',
            rumorId: composed.rumorUsed?.id,
            realizedByByok: false,
            ...liveNpcMeta,
          },
        });

        maybeEnhanceWithByok(
          composed.lineId,
          speakerId,
          composed.text[state.language],
          composed.expression
        );
        return;
      }

      const picked = resolution.entry;
      const updatedSeen = state.seenLineIds.includes(picked.id)
        ? [picked.id]
        : [...state.seenLineIds, picked.id];

      set({
        dialogueSeed: state.dialogueSeed + 1,
        seenLineIds: updatedSeen,
        newspaperOpen: false,
        officeOpen: false,
        shopOpen: false,
        shopfrontOpen: false,
        savesOpen: false,
        settingsOpen: false,
        characterCreationOpen: false,
        rankSheetOpen: false,
        activeDialogue: {
          lineId: picked.id,
          speakerId: picked.speaker,
          expression: picked.expression,
          text: interpolateDialogueAddress(picked.text, getCurrentDialogueAddress(state, picked.speaker)),
          layer: 'pool',
          realizedByByok: false,
          ...liveNpcMeta,
        },
      });

      maybeEnhanceWithByok(
        picked.id,
        picked.speaker,
        picked.text[state.language],
        picked.expression
      );
    },

    introduceSelfToCurrentNpc: () => {
      const state = get();
      if (!state.activeDialogue) return false;
      const speakerId = state.activeDialogue.speakerId as NpcId;
      if (!npcDialoguePools[speakerId]) return false;

      let nextKnowledge = recordKnowledge(state.knowledgeLedger, {
        knowerId: 'player',
        subjectId: speakerId,
        factKind: 'name',
        value: speakerId,
        source: 'introduced',
        learnedDay: state.day,
      });
      nextKnowledge = recordKnowledge(nextKnowledge, {
        knowerId: speakerId,
        subjectId: 'player',
        factKind: 'name',
        value: state.playerName.trim() || 'player',
        source: 'introduced',
        learnedDay: state.day,
      });

      const nextAddress = getCurrentDialogueAddress(
        {
          ...state,
          knowledgeLedger: nextKnowledge,
        },
        speakerId
      );
      const npcFormal = getNpcFormalName(speakerId);
      const slowBurn = applySlowBurnInteraction(
        state.relationships,
        state.dailySocialGains,
        {
          day: state.day,
          npcId: speakerId,
          requestedFamiliarity: 4,
          requestedAffection: 2,
          requestedTrust: 3,
          requestedRespect: 2,
        }
      );

      const updatedRel = getRelationship(
        slowBurn.relationships,
        speakerId,
        'player'
      );

      set({
        knowledgeLedger: nextKnowledge,
        relationships: slowBurn.relationships,
        dailySocialGains: slowBurn.dailySocialGains,
        activeDialogue: {
          ...state.activeDialogue,
          lineId: `${speakerId}_mutual_intro_${state.day}`,
          expression: 'smile_warm',
          text: {
            ar: `تشرّفنا يا سيدي! أهلاً وسهلاً ${nextAddress.ar} — وأنا ${npcFormal.ar}، سعيد جداً بمعرفتك.`,
            en: `Pleased to meet you, ${nextAddress.en}! I am ${npcFormal.en}—a genuine pleasure making your acquaintance.`,
          },
          socialTier: deriveSocialTier(updatedRel),
          crushStage: deriveCrushStage(
            updatedRel,
            isNpcRomanceEligible(speakerId)
          ),
          choices: [],
          canContinue: false,
          realizedByByok: false,
        },
      });
      return true;
    },

    selectDialogueChoice: (choiceIndex) => {
      const state = get();
      if (!state.activeDialogue) return;

      if (
        state.activeDialogue.layer === 'composed' &&
        dialogueRuntime.activeProactiveChoices
      ) {
        const choice = dialogueRuntime.activeProactiveChoices[choiceIndex];
        if (!choice) return;
        dialogueRuntime.activeProactiveChoices = null;

        const speakerId = state.activeDialogue.speakerId as NpcId;
        const slowBurn = applySlowBurnInteraction(
          state.relationships,
          state.dailySocialGains,
          {
            day: state.day,
            npcId: speakerId,
            requestedFamiliarity: choice.familiarityDelta,
            requestedAffection: choice.affectionDelta,
            requestedTrust: choice.trustDelta,
            requestedRespect: choice.respectDelta,
            addTag: choice.addTag,
          }
        );

        const updatedRel = getRelationship(
          slowBurn.relationships,
          speakerId,
          'player'
        );
        const replyText = interpolateComposerTokens(choice.reply, {
          address: getCurrentDialogueAddress(state, speakerId),
        });

        set({
          relationships: slowBurn.relationships,
          dailySocialGains: slowBurn.dailySocialGains,
          activeDialogue: {
            ...state.activeDialogue,
            lineId: `proactive_reply_${speakerId}_${choice.id}`,
            expression: choice.expression,
            text: replyText,
            socialTier: deriveSocialTier(updatedRel),
            crushStage: deriveCrushStage(
              updatedRel,
              isNpcRomanceEligible(speakerId)
            ),
            choices: [],
            canContinue: false,
          },
        });
        return;
      }

      if (state.activeDialogue.layer === 'ink' && dialogueRuntime.activeInkRunner) {
        const { sceneId, runner } = dialogueRuntime.activeInkRunner;
        const step = runner.choose(choiceIndex);
        const mutated = applyNarrativeEffects(
          {
            day: state.day,
            energy: state.energy,
            piasters: state.piasters,
            flags: state.flags,
            beliefs: state.beliefs,
            relationships: state.relationships,
          },
          step.effects
        );

        if (step.done) {
          dialogueRuntime.activeInkRunner = null;
        }

        const nextCompletedInk =
          step.done && !state.completedInkScenes.includes(sceneId)
            ? [...state.completedInkScenes, sceneId]
            : state.completedInkScenes;

        set({
          ...mutated,
          completedInkScenes: nextCompletedInk,
          activeDialogue: {
            lineId: `${sceneId}_choice_${choiceIndex}`,
            speakerId: step.speakerId,
            expression: step.expression,
            text: interpolateDialogueAddress({ ar: step.text, en: step.text }, getCurrentDialogueAddress(state, step.speakerId)),
            layer: 'ink',
            sceneId,
            choices: step.choices.map((c) => ({
              id: `ink_choice_${c.index}`,
              index: c.index,
              label: { ar: c.text, en: c.text },
            })),
            canContinue: step.canContinue,
          },
        });
        return;
      }

      if (state.activeDialogue.layer === 'storylet' && dialogueRuntime.activeStorylet) {
        const st = dialogueRuntime.activeStorylet;
        const choice = st.choices[choiceIndex];
        if (!choice) return;
        dialogueRuntime.activeStorylet = null;

        const mutated = applyNarrativeEffects(
          {
            day: state.day,
            energy: state.energy,
            piasters: state.piasters,
            flags: state.flags,
            beliefs: state.beliefs,
            relationships: state.relationships,
          },
          choice.effects
        );

        const nextCompletedStorylets = state.completedStoryletIds.includes(
          st.id
        )
          ? state.completedStoryletIds
          : [...state.completedStoryletIds, st.id];

        set({
          ...mutated,
          completedStoryletIds: nextCompletedStorylets,
          activeDialogue: {
            lineId: `${st.id}_${choice.id}`,
            speakerId: st.speaker,
            expression: choice.replyExpression,
            text: interpolateDialogueAddress(choice.reply, getCurrentDialogueAddress(state, st.speaker)),
            layer: 'storylet',
            sceneId: st.id,
            choices: [],
            canContinue: false,
          },
        });
      }
    },

    continueDialogue: () => {
      const state = get();
      if (!state.activeDialogue) return;

      if (
        state.activeDialogue.layer === 'ink' &&
        dialogueRuntime.activeInkRunner &&
        state.activeDialogue.canContinue
      ) {
        const { sceneId, runner } = dialogueRuntime.activeInkRunner;
        const step = runner.step();
        const mutated = applyNarrativeEffects(
          {
            day: state.day,
            energy: state.energy,
            piasters: state.piasters,
            flags: state.flags,
            beliefs: state.beliefs,
            relationships: state.relationships,
          },
          step.effects
        );

        if (step.done) {
          dialogueRuntime.activeInkRunner = null;
        }

        const nextCompletedInk =
          step.done && !state.completedInkScenes.includes(sceneId)
            ? [...state.completedInkScenes, sceneId]
            : state.completedInkScenes;

        set({
          ...mutated,
          completedInkScenes: nextCompletedInk,
          activeDialogue: {
            lineId: `${sceneId}_cont_${state.dialogueSeed}`,
            speakerId: step.speakerId,
            expression: step.expression,
            text: interpolateDialogueAddress({ ar: step.text, en: step.text }, getCurrentDialogueAddress(state, step.speakerId)),
            layer: 'ink',
            sceneId,
            choices: step.choices.map((c) => ({
              id: `ink_choice_${c.index}`,
              index: c.index,
              label: { ar: c.text, en: c.text },
            })),
            canContinue: step.canContinue,
          },
        });
        return;
      }

      const speaker = state.activeDialogue.speakerId as NpcId;
      if (!npcDialoguePools[speaker]) return;

      const ctx = buildComposeContextForNpc(state, speaker);
      const composed = composeNpcUtterance(getDialogueComposerCatalog(), ctx);
      const sideEffects = applyRumorDiscoverySideEffects(
        state,
        composed.rumorUsed
      );

      set({
        dialogueSeed: state.dialogueSeed + 1,
        recentClauseIds: appendRecentClauses(
          state.recentClauseIds,
          composed.clauseIds
        ),
        rumors: sideEffects.rumors,
        discoveredBarberIds: sideEffects.discoveredBarberIds,
        statusNotice: sideEffects.statusNotice,
        activeDialogue: {
          lineId: composed.lineId,
          speakerId: speaker,
          expression: composed.expression,
          text: composed.text,
          layer: 'composed',
          rumorId: composed.rumorUsed?.id,
          realizedByByok: false,
          socialTier: ctx.socialTier,
          crushStage: ctx.crushStage,
          npcAvailability: state.activeDialogue.npcAvailability,
          npcActivity: state.activeDialogue.npcActivity,
        },
      });

      maybeEnhanceWithByok(
        composed.lineId,
        speaker,
        composed.text[state.language],
        composed.expression
      );
    },

    closeDialogue: () => {
      const state = get();
      let nextKnowledge = state.knowledgeLedger;
      if (state.activeDialogue) {
        const npcId = state.activeDialogue.speakerId as NpcId;
        if (npcDialoguePools[npcId]) {
          const introFlags = getNpcIntroSelfFlags(npcId);
          const npcIntroducedSelf = introFlags.some((flag) =>
            state.flags.includes(flag)
          );
          if (npcIntroducedSelf) {
            nextKnowledge = recordKnowledge(nextKnowledge, {
              knowerId: 'player',
              subjectId: npcId,
              factKind: 'name',
              value: npcId,
              source: 'introduced',
              learnedDay: state.day,
            });
          }
        }
      }
      let nextRelationships = state.relationships;
      let nextDailySocialGains = state.dailySocialGains;
      if (state.activeDialogue) {
        const spokenNpcId = state.activeDialogue.speakerId as NpcId;
        if (npcDialoguePools[spokenNpcId]) {
          const socialRuleCtx = buildPlayerRuleContext({
            profile: state.playerRuleProfile,
            piasters: state.piasters,
            propertyPortfolio: state.propertyPortfolio,
            knowledgeLedger: state.knowledgeLedger,
          });
          const socialEffTitle = deriveEffectiveSocialTitle(
            socialRuleCtx,
            state.activeRulePack
          );
          const socialBonus = deriveSocialInteractionBonus(
            state.playerRuleProfile,
            state.activeRulePack,
            socialEffTitle.id
          );
          const slowBurn = applySlowBurnInteraction(
            nextRelationships,
            nextDailySocialGains,
            {
              day: state.day,
              npcId: spokenNpcId,
              requestedFamiliarity: Math.max(1, 4 + socialBonus.familiarityDeltaBonus),
              requestedAffection: 2,
              requestedTrust: 2,
              requestedRespect: Math.max(1, 1 + socialBonus.respectDeltaBonus),
            }
          );
          nextRelationships = slowBurn.relationships;
          nextDailySocialGains = slowBurn.dailySocialGains;
        }
      }
      dialogueRuntime.activeInkRunner = null;
      dialogueRuntime.activeStorylet = null;
      dialogueRuntime.activeProactiveChoices = null;
      set({
        activeDialogue: null,
        knowledgeLedger: nextKnowledge,
        relationships: nextRelationships,
        dailySocialGains: nextDailySocialGains,
      });
    },

    toggleFurnishMode: () =>
      set((state) => {
        if (
          state.location !== 'apartment' ||
          isWorldInputLocked(state) ||
          !hasAccessToInteriorLocation(
            state.propertyPortfolio,
            propertyCatalog,
            'apartment'
          )
        ) {
          return state;
        }
        return {
          furnishMode: !state.furnishMode,
          selectedFurnitureId: !state.furnishMode ? 'armchair' : null,
        };
      }),

    selectFurniture: (id) => set({ selectedFurnitureId: id }),

    moveFurniture: (id, x, z) =>
      set((state) => ({
        furniture: state.furniture.map((item) =>
          item.id === id ? { ...item, x, z } : item
        ),
      })),

    pushNotice: (text, tone = 'info') =>
      set({ statusNotice: { id: storeSeq.notice++, text, tone } }),

    clearNotice: () => set({ statusNotice: null }),

  };
}
