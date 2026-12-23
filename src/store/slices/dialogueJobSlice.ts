import { getNpcFormalName, getNpcIntroSelfFlags } from '../../sim/contentRegistry';
import strings from '../../../content/i18n/strings.json';
import { realizeDialogueWithByok } from '../../narrative/byokRealizer';
import { resolveConversationLayer } from '../../narrative/storyDirector';
import { selectDialogueLine } from '../../narrative/utilityPool';
import { generateBackgroundNpcsForLocation } from '../../sim/cast';
import { applyJobFlags, RENT_CYCLE_DAYS } from '../../sim/economy';
import { isWorldInputLocked } from '../../sim/interactions';
import {
  askActorAboutPlace,
  askNpcAboutPlace,
  advancePlaceStage,
  getJobOfficePlaceId,
  recordKnowledge,
} from '../../sim/knowledge';
import {
  applyNarrativeEffects,
  getRelationship,
  recordWorldEvent,
} from '../../sim/ledgers';
import { buildNpcDailyPlan } from '../../sim/lifeMatrix';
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
import { applySlowBurnInteraction, deriveSocialTier } from '../../sim/social';
import type { ExpressionId, NpcId } from '../../sim/types';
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
  type GameStoreState,
  type StoreGet,
  type StoreSet,
} from '../storeShared';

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

      set({
        activeJobId: job.id,
        jobHiredDay: state.day,
        flags: nextFlags,
        events: nextEvents,
        knowledgeLedger: nextKnowledge,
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

      const rel = getRelationship(state.relationships, 'player', speakerId);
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
          npcAvailability: planSlot.availability,
          npcActivity: planSlot.activity,
        },
      });
      return result;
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

      const rel = getRelationship(state.relationships, 'player', speakerId);
      const derivedSocialTier = deriveSocialTier(rel);
      const planSlot = buildNpcDailyPlan(speakerId, state.day).slots[state.timeSlot];
      const liveNpcMeta = {
        socialTier: derivedSocialTier,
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
      const pool = npcDialoguePools[speaker];
      if (!pool) return;

      const picked = selectDialogueLine(pool, {
        location: state.location,
        timeSlot: state.timeSlot,
        day: state.day,
        mood: 'warm',
        flags: state.flags,
        seenLineIds: state.seenLineIds,
        seed: state.dialogueSeed,
      });
      if (!picked) return;

      const updatedSeen = state.seenLineIds.includes(picked.id)
        ? [picked.id]
        : [...state.seenLineIds, picked.id];

      set({
        dialogueSeed: state.dialogueSeed + 1,
        seenLineIds: updatedSeen,
        activeDialogue: {
          lineId: picked.id,
          speakerId: picked.speaker,
          expression: picked.expression,
          text: interpolateDialogueAddress(picked.text, getCurrentDialogueAddress(state, picked.speaker)),
          layer: 'pool',
          realizedByByok: false,
          socialTier: state.activeDialogue.socialTier,
          npcAvailability: state.activeDialogue.npcAvailability,
          npcActivity: state.activeDialogue.npcActivity,
        },
      });

      maybeEnhanceWithByok(
        picked.id,
        picked.speaker,
        picked.text[state.language],
        picked.expression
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
