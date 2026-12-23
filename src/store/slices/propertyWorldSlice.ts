import strings from '../../../content/i18n/strings.json';
import { cairoSoundscape } from '../../audio/soundscape';
import { advanceTimeSlot, formatPiasters, toArabicDigits } from '../../sim/clock';
import { RENT_CYCLE_DAYS } from '../../sim/economy';
import {
  evaluateInteractionGate,
  isWorldInputLocked,
  RETURN_TO_HARA_FROM_ROOM_POSITION,
  RETURN_TO_STAIRCASE_FROM_APT_POSITION,
  RETURN_TO_STREET_POSITION,
  SPAWN_POSITIONS,
} from '../../sim/interactions';
import { advancePlaceStage } from '../../sim/knowledge';
import { recordWorldEvent } from '../../sim/ledgers';
import { simulateOffscreenWorldTick } from '../../sim/lifeMatrix';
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
import type { StatusNotice } from '../../sim/types';
import {
  dialogueRuntime,
  starterJobsCatalog,
  deriveNetWeeklyRentDue,
  LOCKED_INTERIOR_NOTICES,
  propertyCatalog,
  storeSeq,
  type GameStoreState,
  type StoreGet,
  type StoreSet,
} from '../storeShared';

export function createPropertyWorldActions(
  set: StoreSet,
  get: StoreGet
): Pick<
  GameStoreState,
  | 'toggleLanguage'
  | 'toggleVisualMode'
  | 'toggleSoundMuted'
  | 'setNearbyInteractable'
  | 'setNearbyPasserby'
  | 'interactWith'
  | 'setLocation'
  | 'leaseProperty'
  | 'buyProperty'
  | 'setPrimaryHome'
  | 'terminateLease'
  | 'rentOutProperty'
  | 'vacatePropertyTenant'
  | 'buyCommercialUnitStock'
  | 'operateCommercialProperty'
  | 'advanceTime'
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
        if (state.nearbyInteractableId === id) return state;
        return {
          nearbyInteractableId: id,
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
      const gate = evaluateInteractionGate({
        interactableId: id,
        playerLocation: state.location,
        playerPosition: position,
        timeSlot: state.timeSlot,
        channel,
        locked,
        furniture: state.furniture,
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
      const t = strings[state.language];

      switch (id) {
        case 'hara_room_door':
          if (
            !hasAccessToInteriorLocation(
              state.propertyPortfolio,
              propertyCatalog,
              'hara_room'
            )
          ) {
            set({
              statusNotice: {
                id: storeSeq.notice++,
                text: LOCKED_INTERIOR_NOTICES.hara_room![state.language],
                tone: 'warning',
              },
            });
            return false;
          }
          get().setLocation('hara_room');
          return true;

        case 'hara_exit_door':
          get().setLocation('hara_alley');
          return true;

        case 'hara_tram_gate':
          get().setLocation('street');
          return true;

        case 'street_to_hara_gate':
          get().setLocation('hara_alley');
          return true;

        case 'building_door':
          get().setLocation('staircase');
          return true;

        case 'staircase_street_door':
          get().setLocation('street');
          return true;

        case 'staircase_apt_door':
          if (
            !hasAccessToInteriorLocation(
              state.propertyPortfolio,
              propertyCatalog,
              'apartment'
            )
          ) {
            set({
              statusNotice: {
                id: storeSeq.notice++,
                text: LOCKED_INTERIOR_NOTICES.apartment![state.language],
                tone: 'warning',
              },
            });
            return false;
          }
          get().setLocation('apartment');
          return true;

        case 'apt_exit_door':
          get().setLocation('staircase');
          return true;

        case 'villa_street_gate':
          get().setLocation('street');
          return true;

        case 'villa_salon_door':
          if (
            !hasAccessToInteriorLocation(
              state.propertyPortfolio,
              propertyCatalog,
              'villa_salon'
            )
          ) {
            set({
              statusNotice: {
                id: storeSeq.notice++,
                text: LOCKED_INTERIOR_NOTICES.villa_salon![state.language],
                tone: 'warning',
              },
            });
            return false;
          }
          get().setLocation('villa_salon');
          return true;

        case 'villa_exit_door':
          get().setLocation('villa_garden');
          return true;

        case 'moallem_abdo':
        case 'umm_ibrahim':
        case 'amm_hassan':
        case 'madame_amina':
        case 'nadia':
          get().talkToNpc(id);
          return true;

        case 'hara_news_board':
        case 'hara_newspaper_crate':
        case 'newspaper_stand':
        case 'apt_newspaper_table':
        case 'villa_newspaper_desk':
          get().openNewspaper();
          return true;

        case 'zamalek_shop':
          get().openShop();
          return true;

        case 'neighborhood_shopfront':
          get().openShopfront();
          return true;

        case 'tram_stop':
          if (!state.activeJobId) {
            set({
              statusNotice: {
                id: storeSeq.notice++,
                text: t.notices.tramNeedJob,
                tone: 'warning',
              },
            });
            return false;
          }
          if (state.timeSlot === 'night') {
            set({
              statusNotice: {
                id: storeSeq.notice++,
                text: t.notices.tramClosedNight,
                tone: 'info',
              },
            });
            return false;
          }
          if (state.workedDay === state.day) {
            set({
              statusNotice: {
                id: storeSeq.notice++,
                text: t.notices.alreadyWorked,
                tone: 'info',
              },
            });
            return false;
          }
          get().openOffice();
          return true;

        case 'hara_bed':
        case 'apt_bed':
        case 'villa_bed':
          get().advanceTime();
          return true;

        default:
          return false;
      }
    },

    setLocation: (loc) => {
      dialogueRuntime.activeInkRunner = null;
      dialogueRuntime.activeStorylet = null;
      cairoSoundscape.playDoorLatch();
      set((state) => {
        const nextFlags =
          loc === 'apartment' && !state.flags.includes('visited_apartment')
            ? [...state.flags, 'visited_apartment']
            : state.flags;

        let nextPos = { ...SPAWN_POSITIONS[loc] };
        if (loc === 'street' && state.location !== 'street') {
          nextPos = { ...RETURN_TO_STREET_POSITION };
        } else if (loc === 'staircase' && state.location === 'apartment') {
          nextPos = { ...RETURN_TO_STAIRCASE_FROM_APT_POSITION };
        } else if (loc === 'hara_alley' && state.location === 'hara_room') {
          nextPos = { ...RETURN_TO_HARA_FROM_ROOM_POSITION };
        }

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
          flags: nextFlags,
          knowledgeLedger: nextKnowledge,
          activeDialogue: null,
          furnishMode: false,
          selectedFurnitureId: null,
        };
      });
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
      if (setAsPrimary && unit.residential) {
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

      cairoSoundscape.playStampThud();

      set({
        piasters: state.piasters - res.costPiasters,
        propertyPortfolio: res.portfolio,
        rentAmountPiasters: deriveNetWeeklyRentDue(res.portfolio),
        flags: nextFlags,
        events: nextEvents,
        statusNotice: {
          id: storeSeq.notice++,
          text: `${t.notices.propertyLeasedPrefix} ${unit.name[state.language]}`,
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

      cairoSoundscape.playStampThud();

      set({
        piasters: state.piasters - res.costPiasters,
        propertyPortfolio: res.portfolio,
        rentAmountPiasters: deriveNetWeeklyRentDue(res.portfolio),
        flags: nextFlags,
        events: nextEvents,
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
        activeDialogue: null,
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

      dialogueRuntime.activeInkRunner = null;
      dialogueRuntime.activeStorylet = null;

      set({
        day: result.day,
        timeSlot: result.timeSlot,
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
        activeDialogue: null,
        statusNotice: notice,
      });
    },

  };
}
