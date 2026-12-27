import {
  DEFAULT_START_MINUTE,
  formatPiasters,
  getDefaultMinuteForTimeSlot,
} from '../../sim/clock';
import { getRumorCatalog } from '../../sim/contentRegistry';
import { SPAWN_POSITIONS } from '../../sim/interactions';
import { createInitialKnowledgeLedger } from '../../sim/knowledge';
import { recordWorldEvent } from '../../sim/ledgers';
import { evaluateAllNpcLiveStates } from '../../sim/npcLifeEngine';
import {
  cloneNpcMemories,
  propagateMilestoneHookToKnownNpcs,
} from '../../sim/npcMemory';
import { createEmptyPropertyPortfolio } from '../../sim/propertyMarket';
import {
  buildActiveRulePack,
  buildInitialPlayerProfile,
  buildPlayerRuleContext,
  createDefaultCharacterDraft,
  DEFAULT_CAIRO_1947_RULE_PACK,
  deriveEffectiveSocialTitle,
  evaluateAppearanceUnlocks,
  listEligiblePromotions,
  listEligibleRoyalTitles,
  parseRulePackModJson,
  resolveAllAttributes,
  resolvePlayerVisuals,
  SAMPLE_ALEXANDRIA_1947_MOD_PATCH,
  saveStoredModPatches,
  type ActorRuleProfile,
} from '../../sim/rules';
import { createInitialRumors } from '../../sim/rumors';
import {
  getInitialDiscoveredBarberIds,
  getInitialOwnedWardrobeIds,
  mergeOwnedAppearances,
} from '../../sim/wardrobeAndBarbers';
import {
  clonePortfolio,
  cloneRuleProfile,
  DEFAULT_ARRIVAL_LOCATION,
  DEFAULT_INITIAL_RULE_PROFILE,
  deriveNetWeeklyRentDue,
  dialogueRuntime,
  extractSimulationState,
  STARTING_PROPERTY,
  storeSeq,
  wardrobeAndBarbersCatalog,
  type GameStoreState,
  type StoreGet,
  type StoreSet,
} from '../storeShared';

export function createRulesLifecycleActions(
  set: StoreSet,
  get: StoreGet
): Pick<
  GameStoreState,
  | 'getSimulationSnapshot'
  | 'applyCharacterCreation'
  | 'requestCivilPromotion'
  | 'donateToPhilanthropy'
  | 'petitionRoyalTitle'
  | 'equipAppearance'
  | 'importRulePackMod'
  | 'loadSampleRulePackMod'
  | 'removeRulePackMod'
  | 'resetRulePackMods'
  | 'markOnboardingCompleted'
  | 'startNewGame'
  | 'getPlayerRuleSnapshot'
  | 'restoreSimulationState'
> {
  return {
    getSimulationSnapshot: () => extractSimulationState(get()),

    applyCharacterCreation: (draft) => {
      try {
        const state = get();
        const bootstrap = buildInitialPlayerProfile(
          draft,
          state.activeRulePack
        );
        const isStrangerToCairo = bootstrap.profile.traits.includes(
          'stranger_to_cairo'
        );
        const nextKnowledge = isStrangerToCairo
          ? []
          : createInitialKnowledgeLedger(
              STARTING_PROPERTY.sceneBinding.exteriorLocation,
              STARTING_PROPERTY.sceneBinding.interiorLocation
            );
        const nextEvents = recordWorldEvent(state.events, {
          id: `evt_char_create_${storeSeq.event++}`,
          type: 'character_created',
          day: state.day,
          timeSlot: state.timeSlot,
          location: state.location,
          actors: ['player'],
          witnesses: ['player'],
          tags: [
            'character_creation',
            bootstrap.profile.credentialId,
            bootstrap.profile.civilGradeId,
          ],
        });
        const starterRuleCtx = buildPlayerRuleContext({
          profile: bootstrap.profile,
          piasters: Math.round(bootstrap.startingMoney * 100),
          propertyPortfolio: state.propertyPortfolio,
          knowledgeLedger: nextKnowledge,
        });
        const starterUnlocks = evaluateAppearanceUnlocks(
          starterRuleCtx,
          state.activeRulePack
        );
        set({
          playerName: bootstrap.name,
          playerRuleProfile: cloneRuleProfile(bootstrap.profile),
          piasters: Math.round(bootstrap.startingMoney * 100),
          knowledgeLedger: nextKnowledge,
          events: nextEvents,
          ownedWardrobeIds: getInitialOwnedWardrobeIds(
            wardrobeAndBarbersCatalog,
            starterUnlocks.map((u) => u.id)
          ),
          discoveredBarberIds: getInitialDiscoveredBarberIds(
            wardrobeAndBarbersCatalog
          ),
          currentBarberId: null,
          hasCompletedOnboarding: true,
          mainMenuOpen: false,
          characterCreationOpen: false,
          statusNotice: {
            id: storeSeq.notice++,
            text:
              state.language === 'ar'
                ? `بدأت رحلتك في القاهرة ١٩٤٧ (${bootstrap.effectiveSocialTitle.label.ar})`
                : `Your 1947 Cairo journey begins (${bootstrap.effectiveSocialTitle.label.en})`,
            tone: 'success',
          },
        });
        return true;
      } catch {
        return false;
      }
    },

    requestCivilPromotion: (targetGradeId) => {
      const state = get();
      const ctx = buildPlayerRuleContext({
        profile: state.playerRuleProfile,
        piasters: state.piasters,
        propertyPortfolio: state.propertyPortfolio,
        knowledgeLedger: state.knowledgeLedger,
      });
      const eligible = listEligiblePromotions(ctx, state.activeRulePack);
      if (eligible.length === 0) return false;
      const chosen = targetGradeId
        ? eligible.find((g) => g.id === targetGradeId)
        : eligible[0];
      if (!chosen) return false;

      const nextProfile: ActorRuleProfile = {
        ...cloneRuleProfile(state.playerRuleProfile),
        civilGradeId: chosen.id,
        annualSalary: Math.max(
          state.playerRuleProfile.annualSalary,
          chosen.minAnnualSalary
        ),
      };
      const nextEvents = recordWorldEvent(state.events, {
        id: `evt_promo_${chosen.id}_${storeSeq.event++}`,
        type: 'civil_promotion',
        day: state.day,
        timeSlot: state.timeSlot,
        location: state.location,
        actors: ['player'],
        witnesses: ['player'],
        tags: ['career', 'promotion', chosen.id],
      });
      const nextMemories = propagateMilestoneHookToKnownNpcs(
        state.npcMemories,
        state.knowledgeLedger,
        state.relationships,
        {
          tag: 'civil_promotion',
          subjectId: chosen.id,
          subjectLabel: chosen.label,
          day: state.day,
          minuteOfDay: state.minuteOfDay,
          location: state.location,
          minTier: 'recognized',
        }
      );
      set({
        playerRuleProfile: nextProfile,
        events: nextEvents,
        npcMemories: nextMemories,
        statusNotice: {
          id: storeSeq.notice++,
          text:
            state.language === 'ar'
              ? `مبروك الترقية إلى ${chosen.label.ar}`
              : `Promoted to ${chosen.label.en}`,
          tone: 'success',
        },
      });
      return true;
    },

    donateToPhilanthropy: (piastersAmount) => {
      const state = get();
      if (piastersAmount <= 0 || state.piasters < piastersAmount) {
        return false;
      }
      const egpAdded = Math.round((piastersAmount / 100) * 100) / 100;
      const nextProfile: ActorRuleProfile = {
        ...cloneRuleProfile(state.playerRuleProfile),
        philanthropyTotal:
          Math.round((state.playerRuleProfile.philanthropyTotal + egpAdded) * 100) /
          100,
      };
      const nextEvents = recordWorldEvent(state.events, {
        id: `evt_philanthropy_${storeSeq.event++}`,
        type: 'philanthropy_donation',
        day: state.day,
        timeSlot: state.timeSlot,
        location: state.location,
        actors: ['player'],
        witnesses: ['player'],
        tags: ['philanthropy', 'notable_path'],
      });
      set({
        piasters: state.piasters - piastersAmount,
        playerRuleProfile: nextProfile,
        events: nextEvents,
        statusNotice: {
          id: storeSeq.notice++,
          text:
            state.language === 'ar'
              ? `تبرعت بمبلغ ${formatPiasters(piastersAmount, 'ar')} لأعمال الخير بالقاهرة`
              : `Donated ${formatPiasters(piastersAmount, 'en')} to Cairo philanthropy`,
          tone: 'success',
        },
      });
      return true;
    },

    petitionRoyalTitle: (targetTitleId) => {
      const state = get();
      const ctx = buildPlayerRuleContext({
        profile: state.playerRuleProfile,
        piasters: state.piasters,
        propertyPortfolio: state.propertyPortfolio,
        knowledgeLedger: state.knowledgeLedger,
      });
      const eligible = listEligibleRoyalTitles(ctx, state.activeRulePack);
      if (eligible.length === 0) return false;
      const chosen = targetTitleId
        ? eligible.find((t) => t.id === targetTitleId)
        : eligible[0];
      if (!chosen) return false;

      const nextProfile: ActorRuleProfile = {
        ...cloneRuleProfile(state.playerRuleProfile),
        grantedRoyalTitleId: chosen.id,
      };
      const nextEvents = recordWorldEvent(state.events, {
        id: `evt_title_${chosen.id}_${storeSeq.event++}`,
        type: 'royal_title_granted',
        day: state.day,
        timeSlot: state.timeSlot,
        location: state.location,
        actors: ['player'],
        witnesses: ['player'],
        tags: ['royal_decree', 'title', chosen.id],
      });
      const nextMemories = propagateMilestoneHookToKnownNpcs(
        state.npcMemories,
        state.knowledgeLedger,
        state.relationships,
        {
          tag: 'royal_title_granted',
          subjectId: chosen.id,
          subjectLabel: chosen.label,
          day: state.day,
          minuteOfDay: state.minuteOfDay,
          location: state.location,
          minTier: 'recognized',
        }
      );
      set({
        playerRuleProfile: nextProfile,
        events: nextEvents,
        npcMemories: nextMemories,
        statusNotice: {
          id: storeSeq.notice++,
          text:
            state.language === 'ar'
              ? `صدر الإنعام الملكي برتبة ${chosen.label.ar} (${chosen.honorific.ar})`
              : `Royal decree conferred: ${chosen.label.en} (${chosen.honorific.en})`,
          tone: 'success',
        },
      });
      return true;
    },

    equipAppearance: (slot, unlockId) => {
      const state = get();
      const snapshot = state.getPlayerRuleSnapshot();
      const unlockedIds = new Set(snapshot.unlockedAppearances.map((a) => a.id));
      if (unlockId !== null && !unlockedIds.has(unlockId)) {
        return false;
      }
      const nextEquipped = {
        ...(state.playerRuleProfile.equippedAppearances ?? {}),
        [slot]: unlockId === null ? 'none' : unlockId,
      };
      const nextProfile: ActorRuleProfile = {
        ...cloneRuleProfile(state.playerRuleProfile),
        equippedAppearances: nextEquipped,
      };
      set({ playerRuleProfile: nextProfile });
      return true;
    },

    importRulePackMod: (rawJson) => {
      const state = get();
      const parsed = parseRulePackModJson(rawJson);
      if (!parsed.ok) {
        return { ok: false, error: parsed.error };
      }
      const filtered = state.activeModPatches.filter(
        (m) => m.packId !== parsed.patch.packId
      );
      const nextPatches = [...filtered, parsed.patch];
      try {
        const nextPack = buildActiveRulePack(nextPatches);
        saveStoredModPatches(nextPatches);
        set({
          activeModPatches: nextPatches,
          activeRulePack: nextPack,
          statusNotice: {
            id: storeSeq.notice++,
            text:
              state.language === 'ar'
                ? `تم تفعيل حزمة المود (${parsed.patch.packId}) بنجاح`
                : `Activated mod RulePack (${parsed.patch.packId})`,
            tone: 'success',
          },
        });
        return { ok: true, packId: parsed.patch.packId };
      } catch (err) {
        return {
          ok: false,
          error: err instanceof Error ? err.message : 'RulePack merge failed',
        };
      }
    },

    loadSampleRulePackMod: () => {
      const res = get().importRulePackMod(
        JSON.stringify(SAMPLE_ALEXANDRIA_1947_MOD_PATCH)
      );
      return res.ok;
    },

    removeRulePackMod: (packId) => {
      const state = get();
      const nextPatches = state.activeModPatches.filter(
        (m) => m.packId !== packId
      );
      const nextPack = buildActiveRulePack(nextPatches);
      saveStoredModPatches(nextPatches);
      set({
        activeModPatches: nextPatches,
        activeRulePack: nextPack,
        statusNotice: {
          id: storeSeq.notice++,
          text:
            state.language === 'ar'
              ? `تمت إزالة حزمة المود (${packId})`
              : `Removed mod RulePack (${packId})`,
          tone: 'info',
        },
      });
    },

    resetRulePackMods: () => {
      const state = get();
      saveStoredModPatches([]);
      set({
        activeModPatches: [],
        activeRulePack: DEFAULT_CAIRO_1947_RULE_PACK,
        statusNotice: {
          id: storeSeq.notice++,
          text:
            state.language === 'ar'
              ? 'تمت استعادة حزمة قواعد القاهرة ١٩٤٧ الأصلية'
              : 'Restored default 1947 Cairo RulePack',
          tone: 'info',
        },
      });
    },

    markOnboardingCompleted: () => set({ hasCompletedOnboarding: true }),

    startNewGame: (openCreator = true) => {
      const state = get();
      dialogueRuntime.activeInkRunner = null;
      dialogueRuntime.activeStorylet = null;
      dialogueRuntime.activeProactiveChoices = null;
      dialogueRuntime.activeFollowUpHookId = null;
      const freshPortfolio = createEmptyPropertyPortfolio();
      const freshProfile = buildInitialPlayerProfile(
        createDefaultCharacterDraft(state.activeRulePack),
        state.activeRulePack
      ).profile;
      set({
        propertyPortfolio: freshPortfolio,
        location: DEFAULT_ARRIVAL_LOCATION,
        playerPosition: {
          ...SPAWN_POSITIONS[DEFAULT_ARRIVAL_LOCATION],
        },
        nearbyInteractableId: null,
        nearbyPasserby: null,
        nearbyTargets: [],
        day: 1,
        minuteOfDay: DEFAULT_START_MINUTE,
        timeScale: 1,
        timeSlot: 'morning',
        npcRuntimeStates: evaluateAllNpcLiveStates(1, DEFAULT_START_MINUTE),
        energy: 100,
        piasters: 1400,
        rentAmountPiasters: deriveNetWeeklyRentDue(freshPortfolio),
        nextRentDay: 7,
        rentOverdue: false,
        activeJobId: null,
        jobHiredDay: null,
        workedDay: 0,
        shiftsCompleted: 0,
        flags: ['unemployed', 'countryside_newcomer'],
        seenLineIds: [],
        dialogueSeed: 47,
        lastReadPaperDay: 0,
        events: [],
        beliefs: [],
        relationships: [],
        completedInkScenes: [],
        completedStoryletIds: [],
        dailySocialGains: [],
        rumors: createInitialRumors(getRumorCatalog(), 1),
        proactiveInitiatedKeys: [],
        pendingProactivePrompt: null,
        recentClauseIds: [],
        playerName: '',
        playerRuleProfile: cloneRuleProfile(freshProfile),
        hasCompletedOnboarding: !openCreator,
        ownedWardrobeIds: getInitialOwnedWardrobeIds(wardrobeAndBarbersCatalog),
        discoveredBarberIds: getInitialDiscoveredBarberIds(
          wardrobeAndBarbersCatalog
        ),
        currentBarberId: null,
        knowledgeLedger: createInitialKnowledgeLedger(DEFAULT_ARRIVAL_LOCATION),
        npcMemories: [],
        pensionPaidUntilDay: 0,
        invitedNpcHomeIds: [],
        activeDialogue: null,
        mainMenuOpen: false,
        barberSalonOpen: false,
        activeSalonVenueId: null,
        transitMapOpen: false,
        activeTransitStopId: null,
        newspaperOpen: false,
        officeOpen: false,
        shopOpen: false,
        shopfrontOpen: false,
        savesOpen: false,
        settingsOpen: false,
        characterCreationOpen: openCreator,
        rankSheetOpen: false,
        furnishMode: false,
        selectedFurnitureId: null,
        furniture: [
          { id: 'radio_table', x: -2.2, z: 1.6 },
          { id: 'armchair', x: 1.8, z: 1.1 },
          { id: 'rug', x: 0.0, z: 0.2 },
        ],
        statusNotice: {
          id: storeSeq.notice++,
          text:
            state.language === 'ar'
              ? 'بدأت رحلة جديدة في القاهرة ١٩٤٧'
              : 'Started a fresh 1947 Cairo journey',
          tone: 'info',
        },
      });
    },

    getPlayerRuleSnapshot: () => {
      const state = get();
      const ctx = buildPlayerRuleContext({
        profile: state.playerRuleProfile,
        piasters: state.piasters,
        propertyPortfolio: state.propertyPortfolio,
        knowledgeLedger: state.knowledgeLedger,
      });
      const effectiveTitle = deriveEffectiveSocialTitle(
        ctx,
        state.activeRulePack
      );
      const ruleUnlockedAppearances = evaluateAppearanceUnlocks(
        ctx,
        state.activeRulePack
      );
      const unlockedAppearances = mergeOwnedAppearances(
        ruleUnlockedAppearances,
        state.ownedWardrobeIds,
        wardrobeAndBarbersCatalog
      );
      return {
        effectiveTitle,
        resolvedAttributes: resolveAllAttributes(
          state.playerRuleProfile,
          state.activeRulePack,
          effectiveTitle.id
        ),
        eligiblePromotions: listEligiblePromotions(
          ctx,
          state.activeRulePack
        ),
        eligibleRoyalTitles: listEligibleRoyalTitles(
          ctx,
          state.activeRulePack
        ),
        unlockedAppearances,
        resolvedVisuals: resolvePlayerVisuals(
          state.playerRuleProfile,
          unlockedAppearances,
          effectiveTitle.id
        ),
      };
    },

    restoreSimulationState: (snapshot) => {
      dialogueRuntime.activeInkRunner = null;
      dialogueRuntime.activeStorylet = null;
      dialogueRuntime.activeProactiveChoices = null;
      dialogueRuntime.activeFollowUpHookId = null;
      const restoredMinute =
        typeof snapshot.minuteOfDay === 'number'
          ? snapshot.minuteOfDay
          : getDefaultMinuteForTimeSlot(snapshot.timeSlot);
      set({
        language: snapshot.language,
        visualMode: snapshot.visualMode,
        propertyPortfolio: clonePortfolio(snapshot.propertyPortfolio),
        location: snapshot.location,
        playerPosition: { ...SPAWN_POSITIONS[snapshot.location] },
        nearbyInteractableId: null,
        nearbyPasserby: null,
        nearbyTargets: [],
        day: snapshot.day,
        minuteOfDay: restoredMinute,
        timeScale: snapshot.timeScale ?? 1,
        timeSlot: snapshot.timeSlot,
        npcRuntimeStates: evaluateAllNpcLiveStates(snapshot.day, restoredMinute),
        energy: snapshot.energy,
        piasters: snapshot.piasters,
        rentAmountPiasters: deriveNetWeeklyRentDue(snapshot.propertyPortfolio),
        nextRentDay: snapshot.nextRentDay,
        rentOverdue: snapshot.rentOverdue,
        activeJobId: snapshot.activeJobId,
        jobHiredDay: snapshot.jobHiredDay,
        workedDay: snapshot.workedDay ?? 0,
        shiftsCompleted: snapshot.shiftsCompleted ?? 0,
        flags: [...snapshot.flags],
        seenLineIds: [...snapshot.seenLineIds],
        dialogueSeed: snapshot.dialogueSeed,
        lastReadPaperDay: snapshot.lastReadPaperDay,
        furniture: snapshot.furniture.map((item) => ({ ...item })),
        events: (snapshot.events ?? []).map((e) => ({
          ...e,
          actors: [...e.actors],
          witnesses: [...e.witnesses],
          tags: [...e.tags],
        })),
        beliefs: (snapshot.beliefs ?? []).map((b) => ({ ...b })),
        relationships: (snapshot.relationships ?? []).map((r) => ({
          ...r,
          tags: [...r.tags],
        })),
        completedInkScenes: [...(snapshot.completedInkScenes ?? [])],
        completedStoryletIds: [...(snapshot.completedStoryletIds ?? [])],
        knowledgeLedger: (snapshot.knowledgeLedger ?? []).map((k) => ({ ...k })),
        npcMemories: cloneNpcMemories(snapshot.npcMemories),
        pensionPaidUntilDay: snapshot.pensionPaidUntilDay ?? 0,
        invitedNpcHomeIds: [...(snapshot.invitedNpcHomeIds ?? [])],
        dailySocialGains: (snapshot.dailySocialGains ?? []).map((g) => ({ ...g })),
        rumors: snapshot.rumors
          ? snapshot.rumors.map((r) => ({
              ...r,
              text: { ...r.text },
              knownByNpcIds: [...r.knownByNpcIds],
              tags: [...r.tags],
            }))
          : createInitialRumors(getRumorCatalog(), snapshot.day),
        proactiveInitiatedKeys: [...(snapshot.proactiveInitiatedKeys ?? [])],
        pendingProactivePrompt: null,
        recentClauseIds: [...(snapshot.recentClauseIds ?? [])],
        playerName: snapshot.playerName ?? '',
        hasCompletedOnboarding: snapshot.hasCompletedOnboarding ?? true,
        ownedWardrobeIds: snapshot.ownedWardrobeIds
          ? [...snapshot.ownedWardrobeIds]
          : getInitialOwnedWardrobeIds(wardrobeAndBarbersCatalog),
        discoveredBarberIds: snapshot.discoveredBarberIds
          ? [...snapshot.discoveredBarberIds]
          : getInitialDiscoveredBarberIds(wardrobeAndBarbersCatalog),
        currentBarberId: snapshot.currentBarberId ?? null,
        playerRuleProfile: snapshot.playerRuleProfile
          ? cloneRuleProfile(snapshot.playerRuleProfile)
          : cloneRuleProfile(DEFAULT_INITIAL_RULE_PROFILE),
        activeDialogue: null,
        mainMenuOpen: false,
        barberSalonOpen: false,
        activeSalonVenueId: null,
        transitMapOpen: false,
        activeTransitStopId: null,
        newspaperOpen: false,
        officeOpen: false,
        shopOpen: false,
        shopfrontOpen: false,
        savesOpen: false,
        settingsOpen: false,
        characterCreationOpen: false,
        rankSheetOpen: false,
        furnishMode: false,
        selectedFurnitureId: null,
      });
    },
  };
}
