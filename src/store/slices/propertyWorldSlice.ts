import strings from '../../../content/i18n/strings.json';
import { cairoSoundscape } from '../../audio/soundscape';
import {
  advanceTimeSlot,
  formatPiasters,
  getDefaultMinuteForTimeSlot,
  toArabicDigits,
} from '../../sim/clock';
import { RENT_CYCLE_DAYS } from '../../sim/economy';
import {
  getActiveContentRegistry,
  getLocationDef,
  getNpcScheduleEntry,
  getRumorCatalog,
  resolveLocationSpawnPosition,
} from '../../sim/contentRegistry';
import {
  evaluateInteractionGate,
  isWorldInputLocked,
  isWorldSimulationPaused,
  resolveVenueInteraction,
  shouldAutoCloseActiveDialogue,
  SPAWN_POSITIONS,
} from '../../sim/interactions';
import {
  advancePlaceStage,
  resolveSpeakerDisplayName,
} from '../../sim/knowledge';
import { recordWorldEvent } from '../../sim/ledgers';
import { simulateOffscreenWorldTick } from '../../sim/lifeMatrix';
import { evaluateAllNpcLiveStates } from '../../sim/npcLifeEngine';
import { propagateMilestoneHookToKnownNpcs } from '../../sim/npcMemory';
import {
  buyCommercialStock,
  buyPropertyUnit,
  deriveDistrictFlagsForProperty,
  hasAccessToInteriorLocation,
  leasePropertyUnit,
  operateCommercialUnit,
  rentOutPropertyToNpc,
  setPrimaryResidence,
  settleWeeklyPropertyLedger,
  summarizeWeeklyPropertyCashflow,
  terminatePropertyLease,
  vacateSubletTenant,
} from '../../sim/propertyMarket';
import {
  buildPlayerRuleContext,
  deriveEffectiveSocialTitle,
  derivePropertyStewardshipAdjustment,
} from '../../sim/rules';
import {
  propagateRumorsBetweenNpcs,
  seedRumorFromEvent,
} from '../../sim/rumors';
import { getActiveSimEnginePort } from '../../sim/simEnginePort';
import {
  computeTransitRoute,
  DEFAULT_TRANSIT_NETWORK,
  getTransitStopById,
  getTransitStopForLocation,
  isTransitStopRevealed,
} from '../../sim/transitNetwork';
import type { NpcId, StatusNotice } from '../../sim/types';
import {
  dialogueRuntime,
  starterJobsCatalog,
  deriveNetWeeklyRentDue,
  propertyCatalog,
  storeSeq,
  type GameStoreState,
  type StoreGet,
  type StoreSet,
} from '../storeShared';

function getLocalNpcHolders(location: string, timeSlot: GameStoreState['timeSlot']): string[] {
  const registry = getActiveContentRegistry();
  const present = registry.scheduledNpcIds.filter(
    (id) => getNpcScheduleEntry(id, timeSlot)?.location === location
  );
  return present.length > 0 ? present : registry.scheduledNpcIds.slice(0, 2);
}

export function createPropertyWorldActions(
  set: StoreSet,
  get: StoreGet
): Pick<
  GameStoreState,
  | 'toggleLanguage'
  | 'toggleVisualMode'
  | 'toggleSoundMuted'
  | 'setNearbyInteractable'
  | 'setNearbyTargets'
  | 'syncPlayerPosition'
  | 'setNearbyPasserby'
  | 'interactWith'
  | 'setLocation'
  | 'leaseProperty'
  | 'bookPensionNight'
  | 'buyProperty'
  | 'setPrimaryHome'
  | 'terminateLease'
  | 'rentOutProperty'
  | 'vacatePropertyTenant'
  | 'buyCommercialUnitStock'
  | 'operateCommercialProperty'
  | 'advanceTime'
  | 'setTimeScale'
  | 'tickRealTimeClock'
  | 'openTransitMap'
  | 'closeTransitMap'
  | 'boardTransitToStop'
> {
  return {
    toggleLanguage: () =>
      set((state) => ({ language: state.language === 'ar' ? 'en' : 'ar' })),

    toggleVisualMode: () =>
      set((state) => ({
        visualMode: state.visualMode === 'monochrome' ? 'color' : 'monochrome',
      })),

    toggleSoundMuted: () => {
      const state = get();
      const nextMuted = !state.soundMuted;
      cairoSoundscape.setMuted(nextMuted);
      if (!nextMuted) {
        cairoSoundscape.updateAmbience(state.location, state.timeSlot);
      }
      set({ soundMuted: nextMuted });
    },

    setNearbyInteractable: (id, position) =>
      set((state) => {
        const shouldClose = shouldAutoCloseActiveDialogue({
          activeDialogue: state.activeDialogue,
          playerLocation: state.location,
          playerPosition: position,
          timeSlot: state.timeSlot,
          day: state.day,
          minuteOfDay: state.minuteOfDay,
        });
        if (shouldClose) {
          dialogueRuntime.activeInkRunner = null;
          dialogueRuntime.activeStorylet = null;
          dialogueRuntime.activeProactiveChoices = null;
          dialogueRuntime.activeFollowUpHookId = null;
        }
        if (state.nearbyInteractableId === id && !shouldClose) {
          return {
            playerPosition: { ...position },
          };
        }
        return {
          nearbyInteractableId: id,
          nearbyTargets: id
            ? [
                {
                  kind: 'interactable',
                  id,
                  distance: 0,
                  isNpc: false,
                },
              ]
            : [],
          playerPosition: { ...position },
          ...(shouldClose
            ? {
                activeDialogue: null,
                statusNotice: {
                  id: storeSeq.notice++,
                  text:
                    state.language === 'ar'
                      ? 'انتهى الحديث بابتعادك عن المتحدث.'
                      : 'The conversation ended as you stepped away.',
                  tone: 'info' as const,
                },
              }
            : {}),
        };
      }),

    setNearbyTargets: (targets, position) =>
      set((state) => {
        const primaryInteractable =
          targets.find((t) => t.kind === 'interactable')?.id ?? null;
        const primaryPasserby =
          targets.find((t) => t.kind === 'passerby')?.actor ?? null;

        const shouldClose = shouldAutoCloseActiveDialogue({
          activeDialogue: state.activeDialogue,
          playerLocation: state.location,
          playerPosition: position,
          timeSlot: state.timeSlot,
          day: state.day,
          minuteOfDay: state.minuteOfDay,
        });
        if (shouldClose) {
          dialogueRuntime.activeInkRunner = null;
          dialogueRuntime.activeStorylet = null;
          dialogueRuntime.activeProactiveChoices = null;
          dialogueRuntime.activeFollowUpHookId = null;
        }

        return {
          nearbyTargets: targets.slice(0, 2),
          nearbyInteractableId: primaryInteractable,
          nearbyPasserby: primaryPasserby,
          playerPosition: { ...position },
          ...(shouldClose
            ? {
                activeDialogue: null,
                statusNotice: {
                  id: storeSeq.notice++,
                  text:
                    state.language === 'ar'
                      ? 'انتهى الحديث بابتعادك عن المتحدث.'
                      : 'The conversation ended as you stepped away.',
                  tone: 'info' as const,
                },
              }
            : {}),
        };
      }),

    /**
     * Phase 8 (T-34): Syncs live player position and auto-closes any active
     * in-person dialogue if the player steps outside the speaker's proximity radius.
     */
    syncPlayerPosition: (position, npcPositionOverride) =>
      set((state) => {
        const shouldClose = shouldAutoCloseActiveDialogue({
          activeDialogue: state.activeDialogue,
          playerLocation: state.location,
          playerPosition: position,
          timeSlot: state.timeSlot,
          day: state.day,
          minuteOfDay: state.minuteOfDay,
          npcPositionOverride,
        });
        if (shouldClose) {
          dialogueRuntime.activeInkRunner = null;
          dialogueRuntime.activeStorylet = null;
          dialogueRuntime.activeProactiveChoices = null;
          dialogueRuntime.activeFollowUpHookId = null;
          return {
            playerPosition: { ...position },
            activeDialogue: null,
            statusNotice: {
              id: storeSeq.notice++,
              text:
                state.language === 'ar'
                  ? 'انتهى الحديث بابتعادك عن المتحدث.'
                  : 'The conversation ended as you stepped away.',
              tone: 'info' as const,
            },
          };
        }
        return {
          playerPosition: { ...position },
        };
      }),

    setNearbyPasserby: (actor, position) =>
      set((state) => {
        if (state.nearbyPasserby?.id === actor?.id) return state;
        return {
          nearbyPasserby: actor,
          playerPosition: { ...position },
        };
      }),

    interactWith: (id, position, channel = 'in_person') => {
      const state = get();
      const locked = isWorldInputLocked(state);
      const liveNpcState = state.npcRuntimeStates[id as NpcId];
      const liveNpcPos =
        liveNpcState && liveNpcState.location === state.location
          ? liveNpcState.position
          : undefined;
      const gate = evaluateInteractionGate({
        interactableId: id,
        playerLocation: state.location,
        playerPosition: position,
        timeSlot: state.timeSlot,
        day: state.day,
        minuteOfDay: state.minuteOfDay,
        channel,
        locked,
        furniture: state.furniture,
        targetPositionOverride: liveNpcPos,
      });

      if (!gate.allowed) {
        if (
          gate.reason === 'out_of_range' ||
          gate.reason === 'wrong_location'
        ) {
          const t = strings[state.language];
          set({
            statusNotice: {
              id: storeSeq.notice++,
              text: t.notices.outOfRange,
              tone: 'info',
            },
          });
        }
        return false;
      }

      set({ playerPosition: { ...position } });

      const action = gate.interactable.action;
      if (!action) return false;

      switch (action.type) {
        case 'portal': {
          if (
            action.requiresPropertyAccess &&
            !hasAccessToInteriorLocation(
              state.propertyPortfolio,
              propertyCatalog,
              action.requiresPropertyAccess
            )
          ) {
            const targetDef = getLocationDef(action.requiresPropertyAccess);
            const notice =
              action.lockedNotice?.[state.language] ??
              targetDef?.lockedNotice?.[state.language] ??
              (state.language === 'ar'
                ? 'هذا الباب مغلق حالياً.'
                : 'This door is currently locked.');
            set({
              statusNotice: {
                id: storeSeq.notice++,
                text: notice,
                tone: 'warning',
              },
            });
            return false;
          }
          if (
            action.requiresPensionStay &&
            state.pensionPaidUntilDay < state.day
          ) {
            const targetDef = getLocationDef(action.targetLocation);
            const notice =
              action.lockedNotice?.[state.language] ??
              targetDef?.lockedNotice?.[state.language] ??
              (state.language === 'ar'
                ? 'غرفة النزلاء مغلقة — احجز مبيت الليلة من صاحب البنسيون أولاً.'
                : 'The guest room is locked — book a night with the pension keeper first.');
            set({
              statusNotice: {
                id: storeSeq.notice++,
                text: notice,
                tone: 'warning',
              },
            });
            return false;
          }
          if (
            action.requiresNpcHomeInvite &&
            !state.invitedNpcHomeIds.includes(action.requiresNpcHomeInvite)
          ) {
            const targetDef = getLocationDef(action.requiresNpcHomeInvite);
            const notice =
              action.lockedNotice?.[state.language] ??
              targetDef?.lockedNotice?.[state.language] ??
              (state.language === 'ar'
                ? 'هذا بيت خاص — لا يصح الدخول إلا بدعوة من صاحبه.'
                : 'This is a private home — entry requires an invitation.');
            set({
              statusNotice: {
                id: storeSeq.notice++,
                text: notice,
                tone: 'warning',
              },
            });
            return false;
          }
          get().setLocation(action.targetLocation);
          return true;
        }

        case 'venue_access': {
          const outcome = resolveVenueInteraction({
            interiorLocation: action.interiorLocation,
            fallbackModal: action.fallbackModal,
            venueId: action.venueId,
            requiresPropertyAccess: action.requiresPropertyAccess,
            requiresPensionStay: action.requiresPensionStay,
            requiresNpcHomeInvite: action.requiresNpcHomeInvite,
            lockedNotice: action.lockedNotice,
            portfolio: state.propertyPortfolio,
            propertyCatalog,
            day: state.day,
            pensionPaidUntilDay: state.pensionPaidUntilDay,
            invitedNpcHomeIds: state.invitedNpcHomeIds,
          });
          if (outcome.kind === 'denied_property_access') {
            const targetDef = action.requiresPropertyAccess
              ? getLocationDef(action.requiresPropertyAccess)
              : action.requiresNpcHomeInvite
                ? getLocationDef(action.requiresNpcHomeInvite)
                : action.interiorLocation
                  ? getLocationDef(action.interiorLocation)
                  : undefined;
            const notice =
              outcome.notice[state.language] ??
              targetDef?.lockedNotice?.[state.language] ??
              (state.language === 'ar'
                ? 'هذا المكان مغلق حالياً.'
                : 'This place is currently locked.');
            set({
              statusNotice: {
                id: storeSeq.notice++,
                text: notice,
                tone: 'warning',
              },
            });
            return false;
          }
          if (outcome.kind === 'enter_interior') {
            get().setLocation(outcome.targetLocation);
            return true;
          }
          if (outcome.kind === 'fallback_modal') {
            if (outcome.modal === 'newspaper') {
              get().openNewspaper();
              return true;
            }
            if (outcome.modal === 'shop') {
              get().openShop();
              return true;
            }
            if (outcome.modal === 'shopfront') {
              get().openShopfront();
              return true;
            }
            if (outcome.modal === 'barber_salon') {
              return get().openBarberSalon(outcome.venueId ?? state.location);
            }
            if (outcome.modal === 'transit_map') {
              get().openTransitMap();
              return true;
            }
            if (outcome.modal === 'office') {
              get().openOffice();
              return true;
            }
          }
          return false;
        }

        case 'open_transit_map':
          get().openTransitMap(action.stopId);
          return true;

        case 'talk_npc':
          return get().talkToNpc(action.npcId, { channel });

        case 'open_modal':
          if (action.modal === 'newspaper') {
            get().openNewspaper();
            return true;
          }
          if (action.modal === 'shop') {
            get().openShop();
            return true;
          }
          if (action.modal === 'shopfront') {
            get().openShopfront();
            return true;
          }
          if (action.modal === 'barber_salon') {
            return get().openBarberSalon(action.venueId ?? state.location);
          }
          if (action.modal === 'transit_map') {
            get().openTransitMap();
            return true;
          }
          return false;

        case 'transit_work':
          get().openTransitMap();
          return true;

        case 'sleep_rest':
          get().advanceTime();
          return true;

        default:
          return false;
      }
    },

    setLocation: (loc) => {
      dialogueRuntime.activeInkRunner = null;
      dialogueRuntime.activeStorylet = null;
      dialogueRuntime.activeProactiveChoices = null;
      dialogueRuntime.activeFollowUpHookId = null;
      cairoSoundscape.playDoorLatch();
      set((state) => {
        const locDef = getLocationDef(loc);
        const visitFlag = locDef?.onVisitFlag;
        const nextFlags =
          visitFlag && !state.flags.includes(visitFlag)
            ? [...state.flags, visitFlag]
            : state.flags;

        const nextPos = resolveLocationSpawnPosition(loc, state.location);

        const nextKnowledge = advancePlaceStage(
          state.knowledgeLedger,
          'player',
          loc,
          'visited',
          'visited',
          state.day
        );
        return {
          location: loc,
          playerPosition: nextPos,
          nearbyInteractableId: null,
          nearbyPasserby: null,
          nearbyTargets: [],
          flags: nextFlags,
          knowledgeLedger: nextKnowledge,
          activeDialogue: null,
          barberSalonOpen: false,
          activeSalonVenueId: null,
          transitMapOpen: false,
          activeTransitStopId: null,
          pendingProactivePrompt: null,
          furnishMode: false,
          selectedFurnitureId: null,
        };
      });
      get().checkProactiveInitiation();
    },

    leaseProperty: (propertyId, setAsPrimary = false) => {
      const state = get();
      const t = strings[state.language];
      const res = leasePropertyUnit({
        portfolio: state.propertyPortfolio,
        catalog: propertyCatalog,
        propertyId,
        piasters: state.piasters,
        day: state.day,
        setAsPrimary,
      });

      if (!res.allowed || !res.unit) {
        if (res.reason === 'insufficient_funds') {
          set({
            statusNotice: {
              id: storeSeq.notice++,
              text: t.notices.insufficientFunds,
              tone: 'warning',
            },
          });
        }
        return false;
      }

      const unit = res.unit;
      let nextFlags = [...state.flags];
      if (
        unit.residential &&
        (setAsPrimary || res.portfolio.primaryResidenceId === unit.id)
      ) {
        nextFlags = deriveDistrictFlagsForProperty(nextFlags, unit);
      }
      if (unit.commercial && !nextFlags.includes('owns_neighborhood_shop')) {
        nextFlags.push('owns_neighborhood_shop');
      }

      const nextEvents = recordWorldEvent(state.events, {
        id: `evt_prop_lease_${unit.id}_${storeSeq.event++}`,
        type: 'property_leased',
        day: state.day,
        timeSlot: state.timeSlot,
        location: state.location,
        actors: ['player'],
        witnesses: ['player'],
        tags: ['property', 'lease', unit.districtId, unit.id],
      });

      const nextRumors = seedRumorFromEvent(state.rumors, getRumorCatalog(), {
        templateKey: 'property_acquired',
        subjectId: unit.id,
        detail: unit.name,
        day: state.day,
        initialHolders: getLocalNpcHolders(state.location, state.timeSlot),
      });

      const nextMemories = propagateMilestoneHookToKnownNpcs(
        state.npcMemories,
        state.knowledgeLedger,
        state.relationships,
        {
          tag: 'property_leased',
          subjectId: unit.id,
          subjectLabel: unit.name,
          day: state.day,
          minuteOfDay: state.minuteOfDay,
          location: state.location,
          minTier: 'recognized',
        }
      );

      cairoSoundscape.playStampThud();

      set({
        piasters: state.piasters - res.costPiasters,
        propertyPortfolio: res.portfolio,
        rentAmountPiasters: deriveNetWeeklyRentDue(res.portfolio),
        flags: nextFlags,
        events: nextEvents,
        rumors: nextRumors,
        npcMemories: nextMemories,
        statusNotice: {
          id: storeSeq.notice++,
          text: `${t.notices.propertyLeasedPrefix} ${unit.name[state.language]}`,
          tone: 'success',
        },
      });
      return true;
    },

    bookPensionNight: (costPiasters = 15) => {
      const state = get();
      const t = strings[state.language];
      if (state.pensionPaidUntilDay >= state.day) {
        set({
          statusNotice: {
            id: storeSeq.notice++,
            text: t.notices.pensionAlreadyBooked,
            tone: 'info',
          },
        });
        return false;
      }
      if (state.piasters < costPiasters) {
        set({
          statusNotice: {
            id: storeSeq.notice++,
            text: t.notices.insufficientFunds,
            tone: 'warning',
          },
        });
        return false;
      }

      const nextEvents = recordWorldEvent(state.events, {
        id: `evt_pension_stay_${storeSeq.event++}`,
        type: 'pension_booked',
        day: state.day,
        timeSlot: state.timeSlot,
        location: state.location,
        actors: ['player', 'hajj_ibrahim_pension'],
        witnesses: ['player', 'hajj_ibrahim_pension'],
        tags: ['lodging', 'pension', 'sayeda_zeinab'],
      });

      cairoSoundscape.playStampThud();

      set({
        piasters: state.piasters - costPiasters,
        pensionPaidUntilDay: state.day,
        events: nextEvents,
        statusNotice: {
          id: storeSeq.notice++,
          text: t.notices.pensionBooked,
          tone: 'success',
        },
      });
      return true;
    },

    buyProperty: (propertyId, setAsPrimary = false) => {
      const state = get();
      const t = strings[state.language];
      const res = buyPropertyUnit({
        portfolio: state.propertyPortfolio,
        catalog: propertyCatalog,
        propertyId,
        piasters: state.piasters,
        day: state.day,
        setAsPrimary,
      });

      if (!res.allowed || !res.unit) {
        if (res.reason === 'insufficient_funds') {
          set({
            statusNotice: {
              id: storeSeq.notice++,
              text: t.notices.insufficientFunds,
              tone: 'warning',
            },
          });
        }
        return false;
      }

      const unit = res.unit;
      let nextFlags = [...state.flags];
      if (setAsPrimary && unit.residential) {
        nextFlags = deriveDistrictFlagsForProperty(nextFlags, unit);
      }
      if (unit.commercial && !nextFlags.includes('owns_neighborhood_shop')) {
        nextFlags.push('owns_neighborhood_shop');
      }

      const nextEvents = recordWorldEvent(state.events, {
        id: `evt_prop_buy_${unit.id}_${storeSeq.event++}`,
        type: 'property_purchased',
        day: state.day,
        timeSlot: state.timeSlot,
        location: state.location,
        actors: ['player'],
        witnesses: ['player'],
        tags: ['property', 'purchase', unit.districtId, unit.id],
      });

      const nextRumors = seedRumorFromEvent(state.rumors, getRumorCatalog(), {
        templateKey: 'property_acquired',
        subjectId: unit.id,
        detail: unit.name,
        day: state.day,
        initialHolders: getLocalNpcHolders(state.location, state.timeSlot),
      });

      const nextMemories = propagateMilestoneHookToKnownNpcs(
        state.npcMemories,
        state.knowledgeLedger,
        state.relationships,
        {
          tag: 'property_purchased',
          subjectId: unit.id,
          subjectLabel: unit.name,
          day: state.day,
          minuteOfDay: state.minuteOfDay,
          location: state.location,
          minTier: 'recognized',
        }
      );

      cairoSoundscape.playStampThud();

      set({
        piasters: state.piasters - res.costPiasters,
        propertyPortfolio: res.portfolio,
        rentAmountPiasters: deriveNetWeeklyRentDue(res.portfolio),
        flags: nextFlags,
        events: nextEvents,
        rumors: nextRumors,
        npcMemories: nextMemories,
        statusNotice: {
          id: storeSeq.notice++,
          text: `${t.notices.propertyBoughtPrefix} ${unit.name[state.language]}`,
          tone: 'success',
        },
      });
      return true;
    },

    setPrimaryHome: (propertyId) => {
      const state = get();
      const t = strings[state.language];
      const res = setPrimaryResidence({
        portfolio: state.propertyPortfolio,
        catalog: propertyCatalog,
        propertyId,
      });
      if (!res.allowed || !res.unit) return false;

      const unit = res.unit;
      const nextFlags = deriveDistrictFlagsForProperty(state.flags, unit);
      const nextEvents = recordWorldEvent(state.events, {
        id: `evt_home_change_${unit.id}_${storeSeq.event++}`,
        type: 'primary_residence_changed',
        day: state.day,
        timeSlot: state.timeSlot,
        location: unit.sceneBinding.exteriorLocation,
        actors: ['player'],
        witnesses: ['player'],
        tags: ['residence', unit.districtId, unit.id],
      });

      dialogueRuntime.activeInkRunner = null;
      dialogueRuntime.activeStorylet = null;
      dialogueRuntime.activeProactiveChoices = null;
      dialogueRuntime.activeFollowUpHookId = null;
      cairoSoundscape.playDoorLatch();

      set({
        propertyPortfolio: res.portfolio,
        rentAmountPiasters: deriveNetWeeklyRentDue(res.portfolio),
        location: unit.sceneBinding.exteriorLocation,
        playerPosition: {
          ...SPAWN_POSITIONS[unit.sceneBinding.exteriorLocation],
        },
        nearbyInteractableId: null,
        flags: nextFlags,
        events: nextEvents,
        newspaperOpen: false,
        shopfrontOpen: false,
        barberSalonOpen: false,
        activeSalonVenueId: null,
        activeDialogue: null,
        pendingProactivePrompt: null,
        statusNotice: {
          id: storeSeq.notice++,
          text: `${t.notices.movedResidencePrefix} ${unit.name[state.language]}`,
          tone: 'success',
        },
      });
      return true;
    },

    terminateLease: (propertyId) => {
      const state = get();
      const res = terminatePropertyLease({
        portfolio: state.propertyPortfolio,
        catalog: propertyCatalog,
        propertyId,
      });
      if (!res.allowed) return false;

      set({
        propertyPortfolio: res.portfolio,
        rentAmountPiasters: deriveNetWeeklyRentDue(res.portfolio),
      });
      return true;
    },

    rentOutProperty: (propertyId) => {
      const state = get();
      const t = strings[state.language];
      const res = rentOutPropertyToNpc({
        portfolio: state.propertyPortfolio,
        catalog: propertyCatalog,
        propertyId,
        day: state.day,
      });
      if (!res.allowed || !res.unit) return false;

      const holding = res.portfolio.holdings.find(
        (h) => h.propertyId === propertyId
      );
      const rentText = holding?.subletTenant
        ? formatPiasters(holding.subletTenant.weeklyRentInPiasters, state.language)
        : '';

      const nextEvents = recordWorldEvent(state.events, {
        id: `evt_sublet_${propertyId}_${storeSeq.event++}`,
        type: 'property_sublet_started',
        day: state.day,
        timeSlot: state.timeSlot,
        location: state.location,
        actors: ['player'],
        witnesses: ['player'],
        tags: ['property', 'sublet', propertyId],
      });

      cairoSoundscape.playStampThud();

      set({
        propertyPortfolio: res.portfolio,
        rentAmountPiasters: deriveNetWeeklyRentDue(res.portfolio),
        events: nextEvents,
        statusNotice: {
          id: storeSeq.notice++,
          text: `${t.notices.propertyRentedOutPrefix} ${res.unit.name[state.language]} (+${rentText})`,
          tone: 'success',
        },
      });
      return true;
    },

    vacatePropertyTenant: (propertyId) => {
      const state = get();
      const res = vacateSubletTenant({
        portfolio: state.propertyPortfolio,
        propertyId,
      });
      if (!res.allowed) return false;

      set({
        propertyPortfolio: res.portfolio,
        rentAmountPiasters: deriveNetWeeklyRentDue(res.portfolio),
      });
      return true;
    },

    buyCommercialUnitStock: (propertyId, units) => {
      const state = get();
      const t = strings[state.language];
      const res = buyCommercialStock({
        portfolio: state.propertyPortfolio,
        catalog: propertyCatalog,
        propertyId,
        units,
        piasters: state.piasters,
      });
      if (!res.allowed) {
        if (res.reason === 'insufficient_funds') {
          set({
            statusNotice: {
              id: storeSeq.notice++,
              text: t.notices.insufficientFunds,
              tone: 'warning',
            },
          });
        }
        return false;
      }

      set({
        piasters: state.piasters - res.costPiasters,
        propertyPortfolio: res.portfolio,
        statusNotice: {
          id: storeSeq.notice++,
          text: t.notices.shopRestocked,
          tone: 'success',
        },
      });
      return true;
    },

    operateCommercialProperty: (propertyId) => {
      const state = get();
      const t = strings[state.language];
      const res = operateCommercialUnit({
        portfolio: state.propertyPortfolio,
        catalog: propertyCatalog,
        propertyId,
        day: state.day,
      });
      if (!res.allowed) return false;

      const earnedText = formatPiasters(res.revenuePiasters, state.language);
      const nextEvents = recordWorldEvent(state.events, {
        id: `evt_trade_${propertyId}_${state.day}_${storeSeq.event++}`,
        type: 'commercial_trade_day',
        day: state.day,
        timeSlot: state.timeSlot,
        location: state.location,
        actors: ['player'],
        witnesses: ['player'],
        tags: ['business', propertyId],
      });

      cairoSoundscape.playStampThud();

      set({
        piasters: state.piasters + res.revenuePiasters,
        energy: Math.max(10, state.energy - res.energyCost),
        propertyPortfolio: res.portfolio,
        events: nextEvents,
        statusNotice: {
          id: storeSeq.notice++,
          text: `${t.notices.shopTradePrefix} +${earnedText}`,
          tone: 'success',
        },
      });
      return true;
    },

    advanceTime: () => {
      const state = get();
      const alreadyWorked = state.workedDay === state.day;
      const activeJob =
        !alreadyWorked && state.activeJobId
          ? starterJobsCatalog.find((j) => j.id === state.activeJobId)
          : undefined;

      const result = advanceTimeSlot({
        day: state.day,
        timeSlot: state.timeSlot,
        energy: state.energy,
        nextRentDay: state.nextRentDay,
        rentOverdue: state.rentOverdue,
        activeJobId: alreadyWorked ? null : state.activeJobId,
        flags: state.flags,
        piasters: state.piasters,
        jobDailyWagePiasters: activeJob?.dailyWagePiasters,
        jobEnergyCost: activeJob?.energyCost,
      });

      const t = strings[state.language];
      let notice: StatusNotice | null = state.statusNotice;
      let nextPiasters = result.piasters;
      let nextPortfolio = state.propertyPortfolio;
      let nextRentDay = state.nextRentDay;
      let nextRentOverdue = result.rentOverdue;
      let nextFlags = result.flags;

      // Auto-settle weekly passive rental income when net cashflow is positive/break-even on rent day.
      if (result.advancedDay && result.day >= state.nextRentDay) {
        const cashflow = summarizeWeeklyPropertyCashflow(
          state.propertyPortfolio,
          propertyCatalog
        );
        if (cashflow.netWeeklyDelta >= 0) {
          const settlement = settleWeeklyPropertyLedger({
            portfolio: state.propertyPortfolio,
            catalog: propertyCatalog,
            piasters: nextPiasters,
            day: result.day,
          });
          const ruleCtxForRent = buildPlayerRuleContext({
            profile: state.playerRuleProfile,
            piasters: state.piasters,
            propertyPortfolio: state.propertyPortfolio,
            knowledgeLedger: state.knowledgeLedger,
          });
          const effTitleForRent = deriveEffectiveSocialTitle(
            ruleCtxForRent,
            state.activeRulePack
          );
          const stewardshipAdj = derivePropertyStewardshipAdjustment(
            cashflow.netWeeklyDelta,
            state.playerRuleProfile,
            state.activeRulePack,
            effTitleForRent.id
          );
          nextPiasters = Math.max(
            0,
            settlement.nextPiasters + stewardshipAdj.stewardshipDeltaPiasters
          );
          nextPortfolio = settlement.portfolio;
          nextRentDay = state.nextRentDay + RENT_CYCLE_DAYS;
          nextRentOverdue = false;
          nextFlags = nextFlags.filter((f) => f !== 'rent_due');
          if (cashflow.netWeeklyDelta > 0) {
            notice = {
              id: storeSeq.notice++,
              text: `${t.notices.passiveRentCollectedPrefix} +${formatPiasters(cashflow.netWeeklyDelta, state.language)}`,
              tone: 'success',
            };
          }
        } else if (result.triggeredRentDue) {
          notice = {
            id: storeSeq.notice++,
            text: t.notices.rentOverdue,
            tone: 'warning',
          };
        }
      } else if (result.advancedDay) {
        const dayText =
          state.language === 'ar'
            ? toArabicDigits(result.day)
            : String(result.day);
        notice = {
          id: storeSeq.notice++,
          text: `${t.notices.newDayPrefix} ${dayText}`,
          tone: 'info',
        };
      } else if (result.completedWorkPreview) {
        notice = {
          id: storeSeq.notice++,
          text: t.notices.workPreview,
          tone: 'success',
        };
      }

      const offscreenTick = simulateOffscreenWorldTick({
        day: result.day,
        timeSlot: result.timeSlot,
        playerLocation: state.location,
        events: state.events,
        beliefs: state.beliefs,
        relationships: state.relationships,
      });

      const registry = getActiveContentRegistry();
      const npcLocations = registry.scheduledNpcIds
        .map((npcId) => {
          const entry = getNpcScheduleEntry(npcId, result.timeSlot);
          return entry ? { npcId, location: entry.location } : null;
        })
        .filter((e): e is { npcId: string; location: string } => e !== null);

      const propagated = propagateRumorsBetweenNpcs({
        rumors: state.rumors,
        timeSlot: result.timeSlot,
        npcLocations,
      });

      dialogueRuntime.activeInkRunner = null;
      dialogueRuntime.activeStorylet = null;
      dialogueRuntime.activeProactiveChoices = null;
      dialogueRuntime.activeFollowUpHookId = null;

      const nextMinute = getDefaultMinuteForTimeSlot(result.timeSlot);
      const nextNpcStates = evaluateAllNpcLiveStates(
        result.day,
        nextMinute,
        state.npcRuntimeStates,
        120
      );

      set({
        day: result.day,
        minuteOfDay: nextMinute,
        timeSlot: result.timeSlot,
        npcRuntimeStates: nextNpcStates,
        energy: result.energy,
        piasters: nextPiasters,
        propertyPortfolio: nextPortfolio,
        rentAmountPiasters: deriveNetWeeklyRentDue(nextPortfolio),
        nextRentDay,
        rentOverdue: nextRentOverdue,
        flags: nextFlags,
        events: offscreenTick.events,
        beliefs: offscreenTick.beliefs,
        relationships: offscreenTick.relationships,
        rumors: propagated.rumors,
        activeDialogue: null,
        pendingProactivePrompt: null,
        statusNotice: notice,
      });

      get().checkProactiveInitiation();
    },

    setTimeScale: (scale) => set({ timeScale: scale }),

    tickRealTimeClock: (renderDtSeconds) => {
      const state = get();
      // Full-screen modals pause the world; in-world conversations keep the clock
      // and every other Cairo resident alive and moving!
      if (state.timeScale === 0 || isWorldSimulationPaused(state)) {
        return;
      }
      if (!Number.isFinite(renderDtSeconds) || renderDtSeconds <= 0) {
        return;
      }

      const prevMinuteInt = Math.floor(state.minuteOfDay);
      const port = getActiveSimEnginePort();
      const tick = port.executeClockTick({
        type: 'tick_clock',
        renderDtSeconds,
        timeScale: state.timeScale,
        day: state.day,
        minuteOfDay: state.minuteOfDay,
        energy: state.energy,
        nextRentDay: state.nextRentDay,
        rentOverdue: state.rentOverdue,
        flags: state.flags,
        passiveEnergyDrain: true,
      });

      const nextMinuteInt = Math.floor(tick.clock.minuteOfDay);
      const crossedMinute =
        nextMinuteInt !== prevMinuteInt || tick.clock.advancedDay;

      if (!crossedMinute && tick.clock.timeSlot === state.timeSlot) {
        set({
          minuteOfDay: tick.clock.minuteOfDay,
          energy: tick.clock.energy,
        });
        return;
      }

      const nextNpcStates = evaluateAllNpcLiveStates(
        tick.clock.day,
        tick.clock.minuteOfDay,
        state.npcRuntimeStates,
        tick.deltaMinutesApplied
      );

      // Selective speaker freeze + polite schedule-end auto-excuse:
      // Only the NPC currently speaking with the player holds position; if their
      // scheduled block ends and moves them to another location, they politely
      // excuse themselves and end the dialogue automatically.
      let nextActiveDialogue = state.activeDialogue;
      let nextStatusNotice = state.statusNotice;
      if (state.activeDialogue && !state.activeDialogue.speakerActor) {
        const speakerId = state.activeDialogue.speakerId;
        const updatedSpeaker = nextNpcStates[speakerId];
        const prevSpeaker = state.npcRuntimeStates[speakerId];
        const speakerMustDepart =
          !updatedSpeaker || updatedSpeaker.location !== state.location;

        if (speakerMustDepart) {
          dialogueRuntime.activeInkRunner = null;
          dialogueRuntime.activeStorylet = null;
          dialogueRuntime.activeProactiveChoices = null;
          dialogueRuntime.activeFollowUpHookId = null;
          nextActiveDialogue = null;

          const speakerLabel = resolveSpeakerDisplayName(
            speakerId,
            state.language,
            state.knowledgeLedger
          );
          const nextDest = updatedSpeaker
            ? getLocationDef(updatedSpeaker.location)?.name[state.language]
            : undefined;
          nextStatusNotice = {
            id: storeSeq.notice++,
            text:
              state.language === 'ar'
                ? nextDest
                  ? `${speakerLabel}: «أستأذنك يا أفندي، حان موعدي ولازم أتحرك إلى ${nextDest} — نكمل كلامنا مرة تانية.»`
                  : `${speakerLabel}: «أستأذنك يا أفندي، حان موعدي ولازم أتحرك دلوقتي — نكمل كلامنا مرة تانية.»`
                : nextDest
                  ? `${speakerLabel}: “Excuse me—I must be on my way to ${nextDest} now. Let us continue another time.”`
                  : `${speakerLabel}: “Excuse me—I must be on my way now. Let us continue another time.”`,
            tone: 'info',
          };
        } else if (prevSpeaker) {
          // Hold ONLY the conversing speaker calmly in place facing the player
          const facingPlayer: 1 | -1 =
            state.playerPosition.x < prevSpeaker.position.x ? -1 : 1;
          nextNpcStates[speakerId] = {
            ...updatedSpeaker,
            position: { ...prevSpeaker.position },
            targetPosition: { ...prevSpeaker.position },
            intentPhase: 'performing_activity',
            facingX: facingPlayer,
            socialPartnerId: null,
          };
        }
      }

      let nextEvents = state.events;
      let nextBeliefs = state.beliefs;
      let nextRelationships = state.relationships;
      let nextRumors = state.rumors;

      if (tick.clock.timeSlot !== state.timeSlot) {
        const offscreenTick = simulateOffscreenWorldTick({
          day: tick.clock.day,
          timeSlot: tick.clock.timeSlot,
          playerLocation: state.location,
          events: state.events,
          beliefs: state.beliefs,
          relationships: state.relationships,
        });
        nextEvents = offscreenTick.events;
        nextBeliefs = offscreenTick.beliefs;
        nextRelationships = offscreenTick.relationships;

        const registry = getActiveContentRegistry();
        const npcLocations = Object.values(nextNpcStates).map((n) => ({
          npcId: n.npcId,
          location: n.location,
        }));
        nextRumors = propagateRumorsBetweenNpcs({
          rumors: state.rumors,
          timeSlot: tick.clock.timeSlot,
          npcLocations:
            npcLocations.length > 0
              ? npcLocations
              : registry.scheduledNpcIds.map((npcId) => ({
                  npcId,
                  location:
                    getNpcScheduleEntry(npcId, tick.clock.timeSlot)?.location ??
                    'street',
                })),
        }).rumors;
      }

      set({
        day: tick.clock.day,
        minuteOfDay: tick.clock.minuteOfDay,
        timeSlot: tick.clock.timeSlot,
        energy: tick.clock.energy,
        rentOverdue: tick.clock.rentOverdue,
        flags: tick.clock.flags,
        npcRuntimeStates: nextNpcStates,
        activeDialogue: nextActiveDialogue,
        statusNotice: nextStatusNotice,
        events: nextEvents,
        beliefs: nextBeliefs,
        relationships: nextRelationships,
        rumors: nextRumors,
      });

      // Periodically evaluate perception-driven proactive initiation during live exploration
      if (
        nextMinuteInt % 2 === 0 &&
        !get().pendingProactivePrompt &&
        !isWorldInputLocked(get())
      ) {
        get().checkProactiveInitiation();
      }
    },

    openTransitMap: (stopId) => {
      const state = get();
      const catalog = DEFAULT_TRANSIT_NETWORK;
      const resolvedStop =
        (stopId ? getTransitStopById(stopId, catalog) : undefined) ??
        getTransitStopForLocation(state.location, catalog) ??
        catalog.stops[0];

      cairoSoundscape.playTramBell();
      set({
        transitMapOpen: true,
        activeTransitStopId: resolvedStop?.id ?? null,
        mainMenuOpen: false,
        creationStudioOpen: false,
        barberSalonOpen: false,
        activeSalonVenueId: null,
        newspaperOpen: false,
        officeOpen: false,
        shopOpen: false,
        shopfrontOpen: false,
        savesOpen: false,
        settingsOpen: false,
        characterCreationOpen: false,
        rankSheetOpen: false,
        activeDialogue: null,
        furnishMode: false,
      });
    },

    closeTransitMap: () =>
      set({
        transitMapOpen: false,
        activeTransitStopId: null,
      }),

    boardTransitToStop: (targetStopId) => {
      const state = get();
      const t = strings[state.language];
      const catalog = DEFAULT_TRANSIT_NETWORK;
      const originStopId =
        state.activeTransitStopId ??
        getTransitStopForLocation(state.location, catalog)?.id ??
        catalog.stops[0]?.id;
      const targetStop = getTransitStopById(targetStopId, catalog);
      if (!originStopId || !targetStop) return false;

      if (originStopId === targetStopId) {
        set({
          statusNotice: {
            id: storeSeq.notice++,
            text: t.transit.alreadyHere,
            tone: 'info',
          },
        });
        return false;
      }

      const revealed = isTransitStopRevealed({
        stop: targetStop,
        playerLocation: state.location,
        knowledgeLedger: state.knowledgeLedger,
        propertyPortfolio: state.propertyPortfolio,
        propertyCatalog,
      });
      if (!revealed) {
        set({
          statusNotice: {
            id: storeSeq.notice++,
            text: t.transit.stopUnrevealed,
            tone: 'warning',
          },
        });
        return false;
      }

      const route = computeTransitRoute(originStopId, targetStopId, catalog);
      if (!route) return false;

      if (state.piasters < route.totalFarePiasters) {
        set({
          statusNotice: {
            id: storeSeq.notice++,
            text: t.transit.insufficientFare,
            tone: 'warning',
          },
        });
        return false;
      }

      // Advance real in-game travel minutes through SimEnginePort so NPCs also move during the ride
      const port = getActiveSimEnginePort();
      const tick = port.executeClockTick(
        {
          type: 'advance_minutes',
          deltaMinutes: route.totalMinutes,
          day: state.day,
          minuteOfDay: state.minuteOfDay,
          energy: state.energy,
          nextRentDay: state.nextRentDay,
          rentOverdue: state.rentOverdue,
          flags: state.flags,
          passiveEnergyDrain: true,
        },
        (nextDay, nextMinute, deltaMin) =>
          evaluateAllNpcLiveStates(
            nextDay,
            nextMinute,
            state.npcRuntimeStates,
            deltaMin
          )
      );

      let nextKnowledge = advancePlaceStage(
        state.knowledgeLedger,
        'player',
        targetStop.wayfindingPlaceId,
        'visited',
        'visited',
        tick.clock.day
      );
      nextKnowledge = advancePlaceStage(
        nextKnowledge,
        'player',
        route.targetLocationId,
        'visited',
        'visited',
        tick.clock.day
      );

      const locDef = getLocationDef(route.targetLocationId);
      const visitFlag = locDef?.onVisitFlag;
      const nextFlags =
        visitFlag && !tick.clock.flags.includes(visitFlag)
          ? [...tick.clock.flags, visitFlag]
          : tick.clock.flags;

      dialogueRuntime.activeInkRunner = null;
      dialogueRuntime.activeStorylet = null;
      dialogueRuntime.activeProactiveChoices = null;
      dialogueRuntime.activeFollowUpHookId = null;
      cairoSoundscape.playTramBell();

      set({
        piasters: state.piasters - route.totalFarePiasters,
        day: tick.clock.day,
        minuteOfDay: tick.clock.minuteOfDay,
        timeSlot: tick.clock.timeSlot,
        energy: tick.clock.energy,
        rentOverdue: tick.clock.rentOverdue,
        flags: nextFlags,
        npcRuntimeStates:
          tick.npcStates ??
          evaluateAllNpcLiveStates(
            tick.clock.day,
            tick.clock.minuteOfDay,
            state.npcRuntimeStates,
            route.totalMinutes
          ),
        location: route.targetLocationId,
        playerPosition: { ...route.arrivalPosition },
        nearbyInteractableId: null,
        knowledgeLedger: nextKnowledge,
        transitMapOpen: false,
        activeTransitStopId: null,
        activeDialogue: null,
        pendingProactivePrompt: null,
        furnishMode: false,
        selectedFurnitureId: null,
        statusNotice: {
          id: storeSeq.notice++,
          text: `${t.transit.arrivedPrefix} ${targetStop.name[state.language]}`,
          tone: 'success',
        },
      });

      get().checkProactiveInitiation();
      return true;
    },
  };
}
