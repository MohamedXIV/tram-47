import {
  getActiveContentRegistry,
  getDialogueComposerCatalog,
  getLocationDef,
  getNpcDialogueVoice,
  getNpcFormalName,
  getNpcIntroSelfFlags,
  getNpcScheduleEntry,
  getRumorCatalog,
  getWayfindingPlace,
  isNpcRomanceEligible,
} from '../../sim/contentRegistry';
import strings from '../../../content/i18n/strings.json';
import { realizeDialogueWithByok } from '../../narrative/byokRealizer';
import {
  composeMemoryFollowUpUtterance,
  composeNpcUtterance,
  deriveDayPhase,
  deriveLocationCategory,
  getProactiveTemplate,
  interpolateComposerTokens,
  type ComposeContext,
} from '../../narrative/dialogueComposer';
import {
  generateBackgroundNpcsForLocation,
  getNamedActor,
} from '../../sim/cast';
import { isFridayHoliday } from '../../sim/clock';
import { applyJobFlags, RENT_CYCLE_DAYS } from '../../sim/economy';
import { evaluateNpcImpression } from '../../sim/impressions';
import {
  distance2D,
  isNpcWithinProximity,
  isWorldInputLocked,
  shouldAutoCloseActiveDialogue,
} from '../../sim/interactions';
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
import { buildNpcDailyPlan, type NpcAvailability } from '../../sim/lifeMatrix';
import {
  getNpcAvailableServices,
  resolveScheduleBlockForActor,
} from '../../sim/npcLifeEngine';
import { evaluateDialogueActionPermissions } from '../../sim/dialogueGating';
import {
  addNpcFollowUpHook,
  appendNpcRecentClauses,
  doesNpcKnowPlayerIsNeighbor,
  doesNpcKnowPlayerJob,
  doesNpcKnowPlayerName,
  doesNpcKnowPlayerResidence,
  getNpcMemory,
  getNpcRecentClauseIds,
  getPendingFollowUpHook,
  hasNpcMetPlayer,
  isPlayerActuallyInNpcNeighborhood,
  propagateMilestoneHookToKnownNpcs,
  recordNpcInteraction,
  recordNpcMemoryEvent,
  resolveNpcFollowUpHook,
} from '../../sim/npcMemory';
import { derivePortraitMotionDirective } from '../../sim/portraitMotion';
import {
  buildNpcProactiveCooldownKey,
  buildSlotProactiveCooldownKey,
  buildVenueWelcomeCooldownKey,
  evaluateProactiveInitiation,
} from '../../sim/proactiveInitiation';
import {
  getPropertyById,
  hasAccessToInteriorLocation,
  settleWeeklyPropertyLedger,
  summarizeWeeklyPropertyCashflow,
} from '../../sim/propertyMarket';
import {
  buildPlayerRuleContext,
  deriveEffectiveSocialTitle,
  derivePropertyStewardshipAdjustment,
  deriveSocialInteractionBonus,
  resolveAllAttributes,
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
import type {
  BilingualText,
  DialogueServiceAction,
  ExpressionId,
  LocationId,
  NpcId,
} from '../../sim/types';
import {
  deriveNetWeeklyRentDue,
  dialogueRuntime,
  propertyCatalog,
  getCurrentDialogueAddress,
  interpolateDialogueAddress,
  starterJobsCatalog,
  storeSeq,
  wardrobeAndBarbersCatalog,
  type GameStoreState,
  type StoreGet,
  type StoreSet,
} from '../storeShared';

function isRegisteredNamedActor(speakerId: string): boolean {
  return Boolean(getActiveContentRegistry().namedActorsById[speakerId]);
}

function appendRecentClauses(
  existing: readonly string[],
  added: readonly string[]
): string[] {
  const merged = [...existing, ...added];
  return merged.length > 18 ? merged.slice(merged.length - 18) : merged;
}

function extractVisitedPlaceIds(
  ledger: GameStoreState['knowledgeLedger']
): string[] {
  return ledger
    .filter(
      (k) =>
        k.knowerId === 'player' &&
        k.factKind === 'place' &&
        k.value === 'visited'
    )
    .map((k) => k.subjectId);
}

function buildLiveNpcDialogueContext(
  state: GameStoreState,
  speakerId: NpcId,
  expression: ExpressionId,
  seedOffset = 0
): {
  socialTier: ReturnType<typeof deriveSocialTier>;
  crushStage: ReturnType<typeof deriveCrushStage>;
  npcAvailability: NpcAvailability;
  npcActivity: BilingualText;
  motionDirective: ReturnType<typeof derivePortraitMotionDirective>;
  availableServices: DialogueServiceAction[];
  npcHomeLocationId?: LocationId;
  alreadyInvitedToHome: boolean;
} {
  const actor = getNamedActor(speakerId);
  const rel = getRelationship(state.relationships, speakerId, 'player');
  const ruleCtx = buildPlayerRuleContext({
    profile: state.playerRuleProfile,
    piasters: state.piasters,
    propertyPortfolio: state.propertyPortfolio,
    knowledgeLedger: state.knowledgeLedger,
  });
  const effectiveTitle = deriveEffectiveSocialTitle(ruleCtx, state.activeRulePack);
  const resolvedAttrs = resolveAllAttributes(
    state.playerRuleProfile,
    state.activeRulePack,
    effectiveTitle.id
  );

  const impression = actor
    ? evaluateNpcImpression({
        actor,
        relationship: rel,
        playerProfile: state.playerRuleProfile,
        resolvedAttributes: resolvedAttrs,
        effectiveTitleId: effectiveTitle.id,
        piasters: state.piasters,
        propertyPortfolio: state.propertyPortfolio,
        currentBarberId: state.currentBarberId,
        ownedWardrobeCount: state.ownedWardrobeIds.length,
        romanceEligible: isNpcRomanceEligible(speakerId),
      })
    : null;

  const schedBlock = actor
    ? resolveScheduleBlockForActor(actor, state.day, state.minuteOfDay)
    : null;
  const planSlot = buildNpcDailyPlan(speakerId, state.day).slots[state.timeSlot];
  const availability: NpcAvailability =
    schedBlock?.availability ?? planSlot.availability;
  const activity: BilingualText = schedBlock?.goalLabel ?? planSlot.activity;

  const socialTier = impression?.socialTier ?? deriveSocialTier(rel);
  const crushStage =
    impression?.hiddenCrushStage ??
    deriveCrushStage(rel, isNpcRomanceEligible(speakerId));

  const motionDirective = derivePortraitMotionDirective({
    expression,
    socialTier,
    hiddenCrushStage: crushStage,
    impressionScore: impression ? impression.totalScore - 28 : 0,
    isBusy: availability === 'busy_brief',
    seed: state.dialogueSeed + seedOffset,
  });

  const heldPropertyIds = state.propertyPortfolio.holdings.map(
    (h) => h.propertyId
  );
  const availableServices = actor
    ? getNpcAvailableServices({
        actor,
        playerLocation: state.location,
        day: state.day,
        minuteOfDay: state.minuteOfDay,
        activeJobId: state.activeJobId,
        workedDay: state.workedDay,
        pensionPaidUntilDay: state.pensionPaidUntilDay,
        heldPropertyIds,
      })
    : [];

  const candidateHomeId = actor?.homeLocationId;
  const homeDef = candidateHomeId ? getLocationDef(candidateHomeId) : undefined;
  const npcHomeLocationId =
    homeDef?.venueProfile?.kind === 'npc_home' ? candidateHomeId : undefined;
  const alreadyInvitedToHome = Boolean(
    npcHomeLocationId && state.invitedNpcHomeIds.includes(npcHomeLocationId)
  );

  return {
    socialTier,
    crushStage,
    npcAvailability: availability,
    npcActivity: activity,
    motionDirective,
    availableServices,
    npcHomeLocationId,
    alreadyInvitedToHome,
  };
}

function resolveDialoguePermissionsForState(
  state: GameStoreState,
  speakerId: NpcId
) {
  const rel = getRelationship(state.relationships, speakerId, 'player');
  const socialTier = state.activeDialogue?.socialTier ?? deriveSocialTier(rel);
  const actor = getNamedActor(speakerId);
  const candidateHomeId = actor?.homeLocationId;
  const homeDef = candidateHomeId ? getLocationDef(candidateHomeId) : undefined;
  const npcHomeLocationId =
    homeDef?.venueProfile?.kind === 'npc_home' ? candidateHomeId : undefined;

  return evaluateDialogueActionPermissions({
    socialTier,
    isPasserby: Boolean(state.activeDialogue?.speakerActor),
    knowsPlayerName: doesNpcKnowPlayerName(
      state.knowledgeLedger,
      state.npcMemories,
      speakerId
    ),
    knowsPlayerJob: doesNpcKnowPlayerJob(
      state.knowledgeLedger,
      state.npcMemories,
      speakerId
    ),
    knowsPlayerResidence: doesNpcKnowPlayerResidence(
      state.knowledgeLedger,
      state.npcMemories,
      speakerId
    ),
    hasActiveJob: Boolean(state.activeJobId),
    hasPrimaryResidence: Boolean(state.propertyPortfolio.primaryResidenceId),
    inquirablePlacesCount: 0,
    hasAvailableServices: (state.activeDialogue?.availableServices?.length ?? 0) > 0,
    npcHomeLocationId,
    alreadyInvitedToHome: Boolean(
      npcHomeLocationId && state.invitedNpcHomeIds.includes(npcHomeLocationId)
    ),
  });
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
  const actor = getNamedActor(speakerId);
  const schedBlock = actor
    ? resolveScheduleBlockForActor(actor, state.day, state.minuteOfDay)
    : null;
  const liveRuntime = state.npcRuntimeStates[speakerId];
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

  // Strict epistemic & episodic memory projection for THIS specific NPC
  const memory = getNpcMemory(state.npcMemories, speakerId);
  const hasMetBefore = hasNpcMetPlayer(state.npcMemories, speakerId);
  const knowsPlayerName = doesNpcKnowPlayerName(
    state.knowledgeLedger,
    state.npcMemories,
    speakerId
  );
  const knowsPlayerJob = doesNpcKnowPlayerJob(
    state.knowledgeLedger,
    state.npcMemories,
    speakerId
  );
  const knowsPlayerIsNeighbor = doesNpcKnowPlayerIsNeighbor({
    npcId: speakerId,
    ledger: state.knowledgeLedger,
    memories: state.npcMemories,
    portfolio: state.propertyPortfolio,
    propertyCatalog,
  });
  const firstMetLocDef = memory
    ? getLocationDef(memory.firstMetLocation)
    : undefined;
  const firstMetLocationName: BilingualText | undefined = firstMetLocDef?.name;
  const nextDestinationName: BilingualText | undefined =
    liveRuntime?.nextDestinationLabel ?? undefined;

  const activeJob =
    knowsPlayerJob && state.activeJobId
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
    locationId: state.location,
    locationCategory: deriveLocationCategory(state.location, {
      isExterior: locDef?.isExterior,
      venueKind: locDef?.venueProfile?.kind,
      sceneArchetype: locDef?.sceneArchetype,
    }),
    timeSlot: state.timeSlot,
    minuteOfDay: state.minuteOfDay,
    dayPhase: deriveDayPhase(state.minuteOfDay, state.timeSlot),
    isFriday: isFridayHoliday(state.day),
    npcMood: liveRuntime?.mood,
    day: state.day,
    socialTier,
    crushStage,
    hasMetBefore,
    knowsPlayerName,
    knowsPlayerJob,
    knowsPlayerIsNeighbor,
    memoryEvents: memory ? memory.events.map((e) => e.kind) : [],
    firstMetLocationName,
    nextDestinationName,
    npcActivity: liveRuntime?.activeGoalLabel ?? schedBlock?.goalLabel ?? planSlot.activity,
    playerJobTitle: activeJob?.title,
    barberName,
    activeRumor,
    preferredTopic,
    recentClauseIds: state.recentClauseIds,
    npcRecentClauseIds: getNpcRecentClauseIds(state.npcMemories, speakerId),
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
  | 'completeProactiveApproach'
  | 'respondToProactivePrompt'
  | 'dismissProactivePrompt'
  | 'getBackgroundPassersby'
  | 'talkToBackgroundPasserby'
  | 'askBackgroundPasserbyAboutPlace'
  | 'talkToNpc'
  | 'introduceSelfToCurrentNpc'
  | 'shareJobWithCurrentNpc'
  | 'shareResidenceWithCurrentNpc'
  | 'askCurrentNpcAboutSchedule'
  | 'requestCurrentNpcHomeInvite'
  | 'selectDialogueChoice'
  | 'invokeDialogueService'
  | 'continueDialogue'
  | 'closeDialogue'
  | 'toggleFurnishMode'
  | 'selectFurniture'
  | 'moveFurniture'
  | 'pushNotice'
  | 'clearNotice'
> {
  const autoCloseIfOutOfProximity = (state: GameStoreState): boolean => {
    if (
      !shouldAutoCloseActiveDialogue({
        activeDialogue: state.activeDialogue,
        playerLocation: state.location,
        playerPosition: state.playerPosition,
        timeSlot: state.timeSlot,
        day: state.day,
        minuteOfDay: state.minuteOfDay,
      })
    ) {
      return false;
    }
    dialogueRuntime.activeInkRunner = null;
    dialogueRuntime.activeStorylet = null;
    dialogueRuntime.activeProactiveChoices = null;
    dialogueRuntime.activeFollowUpHookId = null;
    set({
      activeDialogue: null,
      statusNotice: {
        id: storeSeq.notice++,
        text:
          state.language === 'ar'
            ? 'انتهى الحديث بابتعادك عن المتحدث.'
            : 'The conversation ended as you stepped away.',
        tone: 'info',
      },
    });
    return true;
  };

  const maybeEnhanceWithByok = (
    lineId: string,
    speakerId: string,
    baseLine: string,
    baseExpression: ExpressionId,
    activeMemoryNote?: string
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
      mood: s.npcRuntimeStates[speakerId]?.mood,
      socialTier: s.activeDialogue?.socialTier,
      activeMemoryNote,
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

      const nextMemories = propagateMilestoneHookToKnownNpcs(
        state.npcMemories,
        nextKnowledge,
        state.relationships,
        {
          tag: 'job_hired',
          subjectId: job.id,
          subjectLabel: job.title,
          day: state.day,
          minuteOfDay: state.minuteOfDay,
          location: state.location,
          minTier: 'recognized',
        }
      );

      set({
        activeJobId: job.id,
        jobHiredDay: state.day,
        flags: nextFlags,
        events: nextEvents,
        knowledgeLedger: nextKnowledge,
        npcMemories: nextMemories,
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
      const firstNpcId = getActiveContentRegistry().scheduledNpcIds[0];
      if (firstNpcId) {
        get().talkToNpc(firstNpcId);
      }
    },

    recordKnownFact: (entry) =>
      set((state) => ({
        knowledgeLedger: recordKnowledge(state.knowledgeLedger, entry),
      })),

    askCurrentNpcAboutPlace: (placeId) => {
      const state = get();
      if (!state.activeDialogue) return null;
      if (autoCloseIfOutOfProximity(state)) return null;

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
      if (!isRegisteredNamedActor(speakerId)) return null;

      const result = askNpcAboutPlace({
        ledger: state.knowledgeLedger,
        npcId: speakerId,
        placeId,
        day: state.day,
      });

      const rel = getRelationship(state.relationships, speakerId, 'player');
      const planSlot = buildNpcDailyPlan(speakerId, state.day).slots[state.timeSlot];
      let nextMemories = recordNpcMemoryEvent(state.npcMemories, {
        npcId: speakerId,
        day: state.day,
        minuteOfDay: state.minuteOfDay,
        location: state.location,
        eventKind: 'asked_directions',
        eventDetail: placeId,
      });

      if (result.outcome !== 'does_not_know') {
        const placeLabel: BilingualText = getWayfindingPlace(placeId)?.name ??
          getLocationDef(placeId as LocationId)?.name ?? {
            ar: placeId,
            en: placeId,
          };
        nextMemories = addNpcFollowUpHook(nextMemories, {
          npcId: speakerId,
          kind: 'directions_followup',
          tag: 'directions',
          subjectId: placeId,
          subjectLabel: placeLabel,
          day: state.day,
          minuteOfDay: state.minuteOfDay,
          location: state.location,
          minTierForDeepAsk: 'acquaintance',
        });
      }

      set({
        knowledgeLedger: result.nextLedger,
        npcMemories: nextMemories,
        dialogueSeed: state.dialogueSeed + 1,
        activeDialogue: {
          ...state.activeDialogue,
          lineId: `wayfinding_${speakerId}_${placeId}_${state.dialogueSeed}`,
          speakerId,
          expression: result.outcome === 'does_not_know' ? 'curious' : 'knowing',
          text: result.reply,
          layer: 'composed',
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
      if (autoCloseIfOutOfProximity(state)) return false;

      const speakerId = state.activeDialogue.speakerId as NpcId;
      if (!isRegisteredNamedActor(speakerId)) return false;
      if (!resolveDialoguePermissionsForState(state, speakerId).canAskRumor) {
        return false;
      }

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
      let nextMemories = recordNpcMemoryEvent(state.npcMemories, {
        npcId: speakerId,
        day: state.day,
        minuteOfDay: state.minuteOfDay,
        location: state.location,
        eventKind: 'shared_rumor',
        eventDetail: rumor.id,
      });
      nextMemories = appendNpcRecentClauses(
        nextMemories,
        speakerId,
        composed.clauseIds,
        {
          day: state.day,
          minuteOfDay: state.minuteOfDay,
          location: state.location,
        }
      );

      set({
        dialogueSeed: state.dialogueSeed + 1,
        npcMemories: nextMemories,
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
        minuteOfDay: state.minuteOfDay,
        location: state.location,
        playerPosition: state.playerPosition,
        npcRuntimeStates: state.npcRuntimeStates,
        visitedPlaceIds: extractVisitedPlaceIds(state.knowledgeLedger),
        relationships: state.relationships,
        knowledgeLedger: state.knowledgeLedger,
        npcMemories: state.npcMemories,
        rumors: state.rumors,
        proactiveInitiatedKeys: state.proactiveInitiatedKeys,
        composerCatalog: getDialogueComposerCatalog(),
      });
      if (prompt) {
        set({ pendingProactivePrompt: prompt });
      }
      return prompt;
    },

    /**
     * Phase 8 (T-34 — Walk-Up Initiation):
     * Marks a proactive NPC as having physically walked into proximity of the player.
     */
    completeProactiveApproach: (npcId, arrivedPosition) => {
      const state = get();
      const prompt = state.pendingProactivePrompt;
      if (!prompt || prompt.npcId !== npcId) return false;

      const dist = distance2D(state.playerPosition, arrivedPosition);
      const arrived = dist <= prompt.interactionRadius;
      set({
        pendingProactivePrompt: {
          ...prompt,
          npcPosition: { ...arrivedPosition },
          approachState: arrived ? 'arrived' : 'approaching',
        },
      });
      return arrived;
    },

    respondToProactivePrompt: () => {
      const state = get();
      const prompt = state.pendingProactivePrompt;
      if (!prompt) return false;

      // Phase 8 (T-34): Proactive NPC must physically reach proximity before dialogue opens
      const proximity = isNpcWithinProximity({
        npcId: prompt.npcId,
        playerLocation: state.location,
        playerPosition: state.playerPosition,
        timeSlot: state.timeSlot,
        day: state.day,
        minuteOfDay: state.minuteOfDay,
        npcPositionOverride: prompt.npcPosition,
      });
      if (prompt.approachState !== 'arrived' && !proximity.inRange) {
        set({
          statusNotice: {
            id: storeSeq.notice++,
            text:
              state.language === 'ar'
                ? 'الشخصية تقترب منك الآن — انتظر لحظة حتى تصل للحديث.'
                : 'They are walking over to you — wait a moment until they reach you.',
            tone: 'info',
          },
        });
        return false;
      }

      dialogueRuntime.activeInkRunner = null;
      dialogueRuntime.activeStorylet = null;
      dialogueRuntime.activeProactiveChoices = null;
      dialogueRuntime.activeFollowUpHookId = null;

      const npcKey = buildNpcProactiveCooldownKey(prompt.day, prompt.npcId);
      const slotKey = buildSlotProactiveCooldownKey(
        prompt.day,
        prompt.timeSlot,
        prompt.location
      );
      const welcomeKey =
        prompt.reason === 'shop_welcome'
          ? buildVenueWelcomeCooldownKey(prompt.day, prompt.npcId, prompt.location)
          : null;
      const nextKeys = [
        ...state.proactiveInitiatedKeys,
        npcKey,
        slotKey,
        ...(welcomeKey ? [welcomeKey] : []),
      ].slice(-48);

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

      // If this proactive approach is driven by an unresolved memory hook or milestone, serve interactive follow-up!
      const visitedPlaces = extractVisitedPlaceIds(state.knowledgeLedger);
      const pendingHook =
        prompt.reason === 'memory_followup' ||
        prompt.reason === 'milestone_congrats' ||
        prompt.followUpHookId
          ? getPendingFollowUpHook(
              state.npcMemories,
              prompt.npcId,
              state.day,
              visitedPlaces
            )
          : null;
      const followUp = pendingHook
        ? composeMemoryFollowUpUtterance(catalog, pendingHook, ctx)
        : null;

      if (followUp && pendingHook) {
        dialogueRuntime.activeProactiveChoices = followUp.choices;
        dialogueRuntime.activeFollowUpHookId = followUp.hookId;

        const liveMeta = buildLiveNpcDialogueContext(
          state,
          prompt.npcId,
          followUp.expression,
          1
        );
        const nextMemories = recordNpcInteraction(state.npcMemories, {
          npcId: prompt.npcId,
          day: state.day,
          minuteOfDay: state.minuteOfDay,
          location: state.location,
          topic: pendingHook.kind,
        });

        set({
          dialogueSeed: state.dialogueSeed + 1,
          npcMemories: nextMemories,
          proactiveInitiatedKeys: nextKeys,
          pendingProactivePrompt: null,
          newspaperOpen: false,
          officeOpen: false,
          shopOpen: false,
          shopfrontOpen: false,
          savesOpen: false,
          settingsOpen: false,
          characterCreationOpen: false,
          rankSheetOpen: false,
          barberSalonOpen: false,
          transitMapOpen: false,
          activeTransitStopId: null,
          activeDialogue: {
            lineId: followUp.lineId,
            speakerId: prompt.npcId,
            expression: followUp.expression,
            text: followUp.text,
            channel: 'in_person',
            npcPositionOverride: { ...prompt.npcPosition },
            layer: 'composed',
            proactiveReason: prompt.reason,
            activeFollowUpHookId: followUp.hookId,
            npcMood: state.npcRuntimeStates[prompt.npcId]?.mood,
            choices: followUp.choices.map((c, idx) => ({
              id: c.id,
              index: idx,
              label: c.label,
            })),
            canContinue: false,
            realizedByByok: false,
            ...liveMeta,
          },
        });
        return true;
      }

      const composed = composeNpcUtterance(catalog, ctx);
      const template = getProactiveTemplate(catalog, prompt.reason);

      const choices = template?.choices ?? [];
      dialogueRuntime.activeProactiveChoices =
        choices.length > 0 ? choices : null;

      const sideEffects = applyRumorDiscoverySideEffects(
        state,
        composed.rumorUsed ?? (explicitRumor ?? null)
      );

      const liveProactiveMeta = buildLiveNpcDialogueContext(
        state,
        prompt.npcId,
        composed.expression,
        1
      );
      let nextMemories = recordNpcInteraction(state.npcMemories, {
        npcId: prompt.npcId,
        day: state.day,
        minuteOfDay: state.minuteOfDay,
        location: state.location,
        topic: composed.topic,
        eventKind: composed.rumorUsed ? 'shared_rumor' : undefined,
        eventDetail: composed.rumorUsed?.id,
      });
      nextMemories = appendNpcRecentClauses(
        nextMemories,
        prompt.npcId,
        composed.clauseIds,
        {
          day: state.day,
          minuteOfDay: state.minuteOfDay,
          location: state.location,
        }
      );

      set({
        dialogueSeed: state.dialogueSeed + 1,
        npcMemories: nextMemories,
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
        transitMapOpen: false,
        activeTransitStopId: null,
        activeDialogue: {
          lineId: composed.lineId,
          speakerId: prompt.npcId,
          expression: composed.expression,
          text: composed.text,
          channel: 'in_person',
          npcPositionOverride: { ...prompt.npcPosition },
          layer: 'composed',
          rumorId: composed.rumorUsed?.id ?? prompt.rumorId,
          proactiveReason: prompt.reason,
          npcMood: state.npcRuntimeStates[prompt.npcId]?.mood,
          choices: choices.map((c, idx) => ({
            id: c.id,
            index: idx,
            label: c.label,
          })),
          canContinue: false,
          realizedByByok: false,
          ...liveProactiveMeta,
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
      const welcomeKey =
        prompt.reason === 'shop_welcome'
          ? buildVenueWelcomeCooldownKey(prompt.day, prompt.npcId, prompt.location)
          : null;
      set({
        proactiveInitiatedKeys: [
          ...state.proactiveInitiatedKeys,
          npcKey,
          slotKey,
          ...(welcomeKey ? [welcomeKey] : []),
        ].slice(-48),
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
      dialogueRuntime.activeFollowUpHookId = null;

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
          channel: 'in_person',
          layer: 'composed',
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

    talkToNpc: (speakerId, options) => {
      const state = get();
      if (!isRegisteredNamedActor(speakerId)) return false;

      const channel = options?.channel ?? 'in_person';
      if (channel === 'in_person') {
        const proximity = isNpcWithinProximity({
          npcId: speakerId,
          playerLocation: state.location,
          playerPosition: state.playerPosition,
          timeSlot: state.timeSlot,
          day: state.day,
          minuteOfDay: state.minuteOfDay,
          npcPositionOverride: options?.npcPositionOverride,
        });
        if (!proximity.inRange) {
          set({
            statusNotice: {
              id: storeSeq.notice++,
              text:
                state.language === 'ar'
                  ? 'اقترب من الشخصية أولاً لتتحدث معها وجهاً لوجه.'
                  : 'Walk closer to speak with them in person.',
              tone: 'warning',
            },
          });
          return false;
        }
      }

      dialogueRuntime.activeInkRunner = null;
      dialogueRuntime.activeStorylet = null;
      dialogueRuntime.activeProactiveChoices = null;
      dialogueRuntime.activeFollowUpHookId = null;

      const catalog = getDialogueComposerCatalog();
      const ctx = buildComposeContextForNpc(state, speakerId);
      const visitedPlaces = extractVisitedPlaceIds(state.knowledgeLedger);
      const pendingHook = getPendingFollowUpHook(
        state.npcMemories,
        speakerId,
        state.day,
        visitedPlaces
      );
      const followUp = pendingHook
        ? composeMemoryFollowUpUtterance(catalog, pendingHook, ctx)
        : null;

      if (followUp && pendingHook) {
        dialogueRuntime.activeProactiveChoices = followUp.choices;
        dialogueRuntime.activeFollowUpHookId = followUp.hookId;

        const liveNpcMeta = buildLiveNpcDialogueContext(
          state,
          speakerId,
          followUp.expression
        );
        const nextMemories = recordNpcInteraction(state.npcMemories, {
          npcId: speakerId,
          day: state.day,
          minuteOfDay: state.minuteOfDay,
          location: state.location,
          topic: pendingHook.kind,
        });

        set({
          dialogueSeed: state.dialogueSeed + 1,
          npcMemories: nextMemories,
          newspaperOpen: false,
          officeOpen: false,
          shopOpen: false,
          shopfrontOpen: false,
          savesOpen: false,
          settingsOpen: false,
          characterCreationOpen: false,
          rankSheetOpen: false,
          transitMapOpen: false,
          activeTransitStopId: null,
          activeDialogue: {
            lineId: followUp.lineId,
            speakerId,
            expression: followUp.expression,
            text: followUp.text,
            channel,
            npcPositionOverride: options?.npcPositionOverride
              ? { ...options.npcPositionOverride }
              : undefined,
            layer: 'composed',
            activeFollowUpHookId: followUp.hookId,
            npcMood: state.npcRuntimeStates[speakerId]?.mood,
            choices: followUp.choices.map((c, idx) => ({
              id: c.id,
              index: idx,
              label: c.label,
            })),
            canContinue: false,
            realizedByByok: false,
            ...liveNpcMeta,
          },
        });

        maybeEnhanceWithByok(
          followUp.lineId,
          speakerId,
          followUp.text[state.language],
          followUp.expression,
          `${pendingHook.kind}:${pendingHook.subjectLabel.en}`
        );
        return true;
      }

      const composed = composeNpcUtterance(catalog, ctx);
      const sideEffects = applyRumorDiscoverySideEffects(
        state,
        composed.rumorUsed
      );
      const liveNpcMeta = buildLiveNpcDialogueContext(
        state,
        speakerId,
        composed.expression
      );
      let nextMemories = recordNpcInteraction(state.npcMemories, {
        npcId: speakerId,
        day: state.day,
        minuteOfDay: state.minuteOfDay,
        location: state.location,
        topic: composed.topic,
        eventKind: composed.rumorUsed ? 'shared_rumor' : undefined,
        eventDetail: composed.rumorUsed?.id,
      });
      nextMemories = appendNpcRecentClauses(
        nextMemories,
        speakerId,
        composed.clauseIds,
        {
          day: state.day,
          minuteOfDay: state.minuteOfDay,
          location: state.location,
        }
      );

      set({
        dialogueSeed: state.dialogueSeed + 1,
        npcMemories: nextMemories,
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
        transitMapOpen: false,
        activeTransitStopId: null,
        activeDialogue: {
          lineId: composed.lineId,
          speakerId,
          expression: composed.expression,
          text: composed.text,
          channel,
          npcPositionOverride: options?.npcPositionOverride
            ? { ...options.npcPositionOverride }
            : undefined,
          layer: 'composed',
          rumorId: composed.rumorUsed?.id,
          npcMood: state.npcRuntimeStates[speakerId]?.mood,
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
      return true;
    },

    introduceSelfToCurrentNpc: () => {
      const state = get();
      if (!state.activeDialogue) return false;
      if (autoCloseIfOutOfProximity(state)) return false;

      const speakerId = state.activeDialogue.speakerId as NpcId;
      if (!isRegisteredNamedActor(speakerId)) return false;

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
      const nextMemories = recordNpcMemoryEvent(state.npcMemories, {
        npcId: speakerId,
        day: state.day,
        minuteOfDay: state.minuteOfDay,
        location: state.location,
        eventKind: 'exchanged_names',
        eventDetail: state.playerName.trim() || 'player',
      });

      set({
        knowledgeLedger: nextKnowledge,
        npcMemories: nextMemories,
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

    shareJobWithCurrentNpc: () => {
      const state = get();
      if (!state.activeDialogue || !state.activeJobId) return false;
      if (autoCloseIfOutOfProximity(state)) return false;

      const speakerId = state.activeDialogue.speakerId as NpcId;
      if (!isRegisteredNamedActor(speakerId)) return false;
      if (!resolveDialoguePermissionsForState(state, speakerId).canShareJob) {
        return false;
      }

      const job = starterJobsCatalog.find((j) => j.id === state.activeJobId);
      if (!job) return false;

      const nextKnowledge = recordKnowledge(state.knowledgeLedger, {
        knowerId: speakerId,
        subjectId: 'player',
        factKind: 'occupation',
        value: job.id,
        source: 'introduced',
        learnedDay: state.day,
      });
      const nextMemories = recordNpcMemoryEvent(state.npcMemories, {
        npcId: speakerId,
        day: state.day,
        minuteOfDay: state.minuteOfDay,
        location: state.location,
        eventKind: 'player_shared_job',
        eventDetail: job.id,
      });
      const addr = getCurrentDialogueAddress(
        { ...state, knowledgeLedger: nextKnowledge },
        speakerId
      );
      const slowBurn = applySlowBurnInteraction(
        state.relationships,
        state.dailySocialGains,
        {
          day: state.day,
          npcId: speakerId,
          requestedFamiliarity: 3,
          requestedAffection: 1,
          requestedTrust: 2,
          requestedRespect: 2,
        }
      );
      const updatedRel = getRelationship(slowBurn.relationships, speakerId, 'player');

      set({
        knowledgeLedger: nextKnowledge,
        npcMemories: nextMemories,
        relationships: slowBurn.relationships,
        dailySocialGains: slowBurn.dailySocialGains,
        activeDialogue: {
          ...state.activeDialogue,
          lineId: `${speakerId}_shared_job_${job.id}_${state.day}`,
          expression: 'encouraging',
          text: {
            ar: `ما شاء الله ${addr.ar}، ${job.title.ar} في ${job.employer.ar}! شغل محترم وربنا يفتح عليك في دواوين القاهرة.`,
            en: `Well done, ${addr.en}—${job.title.en} at ${job.employer.en}! Honest, respectable work in Cairo.`,
          },
          socialTier: deriveSocialTier(updatedRel),
          crushStage: deriveCrushStage(updatedRel, isNpcRomanceEligible(speakerId)),
          choices: [],
          canContinue: false,
          realizedByByok: false,
        },
      });
      return true;
    },

    shareResidenceWithCurrentNpc: () => {
      const state = get();
      if (!state.activeDialogue) return false;
      if (autoCloseIfOutOfProximity(state)) return false;

      const speakerId = state.activeDialogue.speakerId as NpcId;
      if (!isRegisteredNamedActor(speakerId)) return false;
      if (!resolveDialoguePermissionsForState(state, speakerId).canShareResidence) {
        return false;
      }

      const primaryHome = getPropertyById(
        propertyCatalog,
        state.propertyPortfolio.primaryResidenceId
      );
      if (!primaryHome) return false;

      const nextKnowledge = recordKnowledge(state.knowledgeLedger, {
        knowerId: speakerId,
        subjectId: 'player',
        factKind: 'residence',
        value: primaryHome.id,
        source: 'introduced',
        learnedDay: state.day,
      });
      const nextMemories = recordNpcMemoryEvent(state.npcMemories, {
        npcId: speakerId,
        day: state.day,
        minuteOfDay: state.minuteOfDay,
        location: state.location,
        eventKind: 'player_shared_residence',
        eventDetail: primaryHome.id,
      });

      const isActualNeighbor = isPlayerActuallyInNpcNeighborhood({
        npcId: speakerId,
        portfolio: state.propertyPortfolio,
        propertyCatalog,
      });
      const addr = getCurrentDialogueAddress(
        { ...state, knowledgeLedger: nextKnowledge },
        speakerId
      );
      const slowBurn = applySlowBurnInteraction(
        state.relationships,
        state.dailySocialGains,
        {
          day: state.day,
          npcId: speakerId,
          requestedFamiliarity: isActualNeighbor ? 4 : 2,
          requestedAffection: isActualNeighbor ? 2 : 1,
          requestedTrust: 3,
          requestedRespect: 1,
        }
      );
      const updatedRel = getRelationship(slowBurn.relationships, speakerId, 'player');

      const reply: BilingualText = isActualNeighbor
        ? {
            ar: `آه! طلعت ساكن هنا في نفس المنطقة — ${primaryHome.name.ar}! أهلاً بيك يا ${addr.ar}، ما كنتش أعرف قبل دلوقتي.`,
            en: `Oh! So you live right here in our quarter—${primaryHome.name.en}! I had no idea until you told me, ${addr.en}.`,
          }
        : {
            ar: `${primaryHome.name.ar} مكان هادي ومعروف ${addr.ar}—ربنا يبارك لك في مسكنك.`,
            en: `${primaryHome.name.en} is a fine place, ${addr.en}—wishing you comfort there.`,
          };

      set({
        knowledgeLedger: nextKnowledge,
        npcMemories: nextMemories,
        relationships: slowBurn.relationships,
        dailySocialGains: slowBurn.dailySocialGains,
        activeDialogue: {
          ...state.activeDialogue,
          lineId: `${speakerId}_shared_home_${primaryHome.id}_${state.day}`,
          expression: isActualNeighbor ? 'smile_warm' : 'knowing',
          text: reply,
          socialTier: deriveSocialTier(updatedRel),
          crushStage: deriveCrushStage(updatedRel, isNpcRomanceEligible(speakerId)),
          choices: [],
          canContinue: false,
          realizedByByok: false,
        },
      });
      return true;
    },

    askCurrentNpcAboutSchedule: () => {
      const state = get();
      if (!state.activeDialogue) return false;
      if (autoCloseIfOutOfProximity(state)) return false;

      const speakerId = state.activeDialogue.speakerId as NpcId;
      if (!isRegisteredNamedActor(speakerId)) return false;
      if (!resolveDialoguePermissionsForState(state, speakerId).canAskSchedule) {
        return false;
      }

      const runtime = state.npcRuntimeStates[speakerId];
      const actor = getNamedActor(speakerId);
      const addr = getCurrentDialogueAddress(state, speakerId);
      const currentGoal = runtime?.activeGoalLabel ?? {
        ar: 'أقضي بعض الشؤون هنا',
        en: 'tending to a few errands here',
      };
      const nextDest = runtime?.nextDestinationLabel;
      const workLoc = actor?.workplaceLocationId
        ? getLocationDef(actor.workplaceLocationId)?.name
        : undefined;

      let reply: BilingualText;
      if (nextDest) {
        reply = {
          ar: `دلوقتي أنا في «${currentGoal.ar}»، وبعد ما أخلص هتوجه على ${nextDest.ar} ${addr.ar}.`,
          en: `Right now I am focused on "${currentGoal.en}", and once I finish I am heading over to ${nextDest.en}, ${addr.en}.`,
        };
      } else if (workLoc) {
        reply = {
          ar: `شغلي اليومي في ${workLoc.ar}، ودلوقتي ${currentGoal.ar} ${addr.ar}.`,
          en: `My daily work is at ${workLoc.en}, and right now I am ${currentGoal.en}, ${addr.en}.`,
        };
      } else {
        reply = {
          ar: `في اللحظة دي ${currentGoal.ar} ${addr.ar}، ولكل وقت في اليوم مشواره.`,
          en: `At the moment I am ${currentGoal.en}, ${addr.en}—each hour of the day has its own errand.`,
        };
      }

      set({
        dialogueSeed: state.dialogueSeed + 1,
        activeDialogue: {
          ...state.activeDialogue,
          lineId: `${speakerId}_schedule_${state.dialogueSeed}`,
          expression: 'knowing',
          text: reply,
          choices: [],
          canContinue: false,
          realizedByByok: false,
        },
      });
      return true;
    },

    requestCurrentNpcHomeInvite: () => {
      const state = get();
      if (!state.activeDialogue) return false;
      if (autoCloseIfOutOfProximity(state)) return false;

      const speakerId = state.activeDialogue.speakerId as NpcId;
      if (!isRegisteredNamedActor(speakerId)) return false;

      const perms = resolveDialoguePermissionsForState(state, speakerId);
      if (!perms.canRequestHomeInvite) return false;

      const actor = getNamedActor(speakerId);
      const homeId = actor?.homeLocationId;
      const homeDef = homeId ? getLocationDef(homeId) : undefined;
      if (!homeId || homeDef?.venueProfile?.kind !== 'npc_home') return false;

      const nextInvited = state.invitedNpcHomeIds.includes(homeId)
        ? state.invitedNpcHomeIds
        : [...state.invitedNpcHomeIds, homeId];
      const nextMemories = recordNpcMemoryEvent(state.npcMemories, {
        npcId: speakerId,
        day: state.day,
        minuteOfDay: state.minuteOfDay,
        location: state.location,
        eventKind: 'invited_to_home',
        eventDetail: homeId,
      });
      const addr = getCurrentDialogueAddress(state, speakerId);
      const t = strings[state.language];

      set({
        invitedNpcHomeIds: nextInvited,
        npcMemories: nextMemories,
        dialogueSeed: state.dialogueSeed + 1,
        statusNotice: {
          id: storeSeq.notice++,
          text: `${t.notices.homeInviteGrantedPrefix} ${homeDef.name[state.language]}`,
          tone: 'success',
        },
        activeDialogue: {
          ...state.activeDialogue,
          lineId: `${speakerId}_home_invite_${homeId}_${state.day}`,
          expression: 'smile_warm',
          text: {
            ar: `البيت بيتك ${addr.ar}! ده إحنا بقينا عشرة — تشرفني في ${homeDef.name.ar} في أي وقت أكون موجود فيه ونشرب فنجان قهوة سوا.`,
            en: `You are most welcome, ${addr.en}! By now we are true neighbors—drop by ${homeDef.name.en} whenever I am home and we will share coffee.`,
          },
          npcHomeLocationId: homeId,
          alreadyInvitedToHome: true,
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
      if (autoCloseIfOutOfProximity(state)) return;

      if (
        state.activeDialogue.layer === 'composed' &&
        dialogueRuntime.activeProactiveChoices
      ) {
        const choice = dialogueRuntime.activeProactiveChoices[choiceIndex];
        if (!choice) return;
        const resolvedHookId =
          dialogueRuntime.activeFollowUpHookId ??
          state.activeDialogue.activeFollowUpHookId ??
          null;
        dialogueRuntime.activeProactiveChoices = null;
        dialogueRuntime.activeFollowUpHookId = null;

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

        let nextMemories = state.npcMemories;
        if (resolvedHookId) {
          nextMemories = resolveNpcFollowUpHook(
            nextMemories,
            speakerId,
            resolvedHookId
          );
          nextMemories = recordNpcMemoryEvent(nextMemories, {
            npcId: speakerId,
            day: state.day,
            minuteOfDay: state.minuteOfDay,
            location: state.location,
            eventKind: 'resolved_followup',
            eventDetail: resolvedHookId,
          });
        }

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
          npcMemories: nextMemories,
          activeDialogue: {
            ...state.activeDialogue,
            lineId: `proactive_reply_${speakerId}_${choice.id}`,
            expression: choice.expression,
            text: replyText,
            activeFollowUpHookId: undefined,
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

    invokeDialogueService: (service) => {
      const state = get();
      if (!service.available) {
        if (service.unavailableReason) {
          set({
            statusNotice: {
              id: storeSeq.notice++,
              text: service.unavailableReason[state.language],
              tone: 'info',
            },
          });
        }
        return false;
      }

      if (service.venueLocationId !== state.location) {
        set({
          statusNotice: {
            id: storeSeq.notice++,
            text:
              state.language === 'ar'
                ? 'توجّه إلى داخل المكان أولاً لإتمام هذه المعاملة.'
                : 'Step inside the venue first to handle this service.',
            tone: 'warning',
          },
        });
        return false;
      }

      // Direct lodging booking with a 1947 Cairo pension keeper (stays in dialogue for warm hospitality)
      if (service.kind === 'pension_lodging') {
        const booked = get().bookPensionNight(service.pricePiasters ?? 15);
        if (!booked) return false;

        const latest = get();
        const speakerId = latest.activeDialogue?.speakerId as NpcId | undefined;
        if (speakerId && isRegisteredNamedActor(speakerId)) {
          let nextMemories = recordNpcMemoryEvent(latest.npcMemories, {
            npcId: speakerId,
            day: latest.day,
            minuteOfDay: latest.minuteOfDay,
            location: latest.location,
            eventKind: 'booked_pension',
            eventDetail: `day_${latest.day}`,
          });
          nextMemories = addNpcFollowUpHook(nextMemories, {
            npcId: speakerId,
            kind: 'lodging_checkin',
            tag: 'pension_stay',
            subjectId: 'venue_hara_pension_lobby',
            subjectLabel: {
              ar: 'بنسيون الوادي',
              en: 'El-Wadi Pension',
            },
            day: latest.day,
            minuteOfDay: latest.minuteOfDay,
            location: latest.location,
            minTierForDeepAsk: 'acquaintance',
          });
          const addr = getCurrentDialogueAddress(latest, speakerId);
          const refreshedMeta = buildLiveNpcDialogueContext(
            { ...latest, npcMemories: nextMemories },
            speakerId,
            'smile_warm',
            4
          );
          set({
            npcMemories: nextMemories,
            dialogueSeed: latest.dialogueSeed + 1,
            activeDialogue: {
              ...latest.activeDialogue!,
              lineId: `${speakerId}_pension_booked_${latest.day}_${latest.dialogueSeed}`,
              expression: 'smile_warm',
              text: {
                ar: `نورت بنسيون الوادي ${addr.ar}! استلم مفتاح غرفة النزلاء على يمينك، وتبات الليلة في راحة وأمان.`,
                en: `Welcome to El-Wadi Pension, ${addr.en}! Here is the key to the guest room on your right—rest comfortably tonight.`,
              },
              ...refreshedMeta,
              choices: [],
              canContinue: false,
              realizedByByok: false,
            },
          });
        }
        return true;
      }

      // Direct residential lease negotiation with a real Cairo landlord
      if (service.kind === 'landlord_lease' && service.propertyId) {
        const leased = get().leaseProperty(service.propertyId, true);
        if (!leased) return false;

        const latest = get();
        const speakerId = latest.activeDialogue?.speakerId as NpcId | undefined;
        const prop = getPropertyById(propertyCatalog, service.propertyId);
        if (speakerId && isRegisteredNamedActor(speakerId)) {
          const nextMemories = recordNpcMemoryEvent(latest.npcMemories, {
            npcId: speakerId,
            day: latest.day,
            minuteOfDay: latest.minuteOfDay,
            location: latest.location,
            eventKind: 'leased_property',
            eventDetail: service.propertyId,
          });
          const nextKnowledge = recordKnowledge(latest.knowledgeLedger, {
            knowerId: speakerId,
            subjectId: 'player',
            factKind: 'residence',
            value: service.propertyId,
            source: 'introduced',
            learnedDay: latest.day,
          });
          const addr = getCurrentDialogueAddress(
            { ...latest, knowledgeLedger: nextKnowledge },
            speakerId
          );
          const refreshedMeta = buildLiveNpcDialogueContext(
            {
              ...latest,
              npcMemories: nextMemories,
              knowledgeLedger: nextKnowledge,
            },
            speakerId,
            'smile_warm',
            5
          );
          const propNameAr = prop?.name.ar ?? 'السكن الجديد';
          const propNameEn = prop?.name.en ?? 'your new quarters';
          set({
            npcMemories: nextMemories,
            knowledgeLedger: nextKnowledge,
            dialogueSeed: latest.dialogueSeed + 1,
            activeDialogue: {
              ...latest.activeDialogue!,
              lineId: `${speakerId}_leased_${service.propertyId}_${latest.day}`,
              expression: 'smile_warm',
              text: {
                ar: `مبروك يا سيدي ${addr.ar}! اتفضل مفتاح ${propNameAr} — الإيجار يمشي من النهارده، وربنا يجعلها عتبة خير عليك.`,
                en: `Congratulations, ${addr.en}! Here is the key to ${propNameEn}—your lease starts today, may it bring you good fortune.`,
              },
              ...refreshedMeta,
              choices: [],
              canContinue: false,
              realizedByByok: false,
            },
          });
        }
        return true;
      }

      // Record genuine episodic memory + follow-up hook that this NPC served / did business with the player
      if (state.activeDialogue && isRegisteredNamedActor(state.activeDialogue.speakerId)) {
        let nextMemories = recordNpcMemoryEvent(state.npcMemories, {
          npcId: state.activeDialogue.speakerId,
          day: state.day,
          minuteOfDay: state.minuteOfDay,
          location: state.location,
          eventKind: 'used_service',
          eventDetail: service.kind,
        });
        nextMemories = addNpcFollowUpHook(nextMemories, {
          npcId: state.activeDialogue.speakerId,
          kind: 'service_followup',
          tag: service.kind,
          subjectId: `${service.kind}_${service.venueLocationId}`,
          subjectLabel: service.label,
          day: state.day,
          minuteOfDay: state.minuteOfDay,
          location: state.location,
          minTierForDeepAsk: 'acquaintance',
        });
        set({ npcMemories: nextMemories });
      }

      get().closeDialogue();

      switch (service.modalTarget) {
        case 'barber_salon':
          return get().openBarberSalon(service.venueLocationId);
        case 'shop':
          get().openShop();
          return true;
        case 'shopfront':
          get().openShopfront();
          return true;
        case 'office':
          get().openOffice();
          return true;
        case 'newspaper':
          get().openNewspaper();
          return true;
        case 'transit_map':
          get().openTransitMap();
          return true;
        default:
          return false;
      }
    },

    continueDialogue: () => {
      const state = get();
      if (!state.activeDialogue) return;
      if (autoCloseIfOutOfProximity(state)) return;

      const speaker = state.activeDialogue.speakerId as NpcId;
      if (!isRegisteredNamedActor(speaker)) return;
      if (
        state.activeDialogue.layer !== 'ink' &&
        !resolveDialoguePermissionsForState(state, speaker).canChatMore
      ) {
        return;
      }

      const ctx = buildComposeContextForNpc(state, speaker);
      const composed = composeNpcUtterance(getDialogueComposerCatalog(), ctx);
      const sideEffects = applyRumorDiscoverySideEffects(
        state,
        composed.rumorUsed
      );
      const liveMeta = buildLiveNpcDialogueContext(
        state,
        speaker,
        composed.expression,
        2
      );
      const nextMemories = appendNpcRecentClauses(
        state.npcMemories,
        speaker,
        composed.clauseIds,
        {
          day: state.day,
          minuteOfDay: state.minuteOfDay,
          location: state.location,
        }
      );

      set({
        dialogueSeed: state.dialogueSeed + 1,
        npcMemories: nextMemories,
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
          speakerId: speaker,
          expression: composed.expression,
          text: composed.text,
          layer: 'composed',
          rumorId: composed.rumorUsed?.id,
          npcMood: state.npcRuntimeStates[speaker]?.mood,
          realizedByByok: false,
          ...liveMeta,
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
        if (isRegisteredNamedActor(npcId)) {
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
        if (isRegisteredNamedActor(spokenNpcId)) {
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
      dialogueRuntime.activeFollowUpHookId = null;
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
