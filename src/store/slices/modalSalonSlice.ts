import strings from '../../../content/i18n/strings.json';
import { cairoSoundscape } from '../../audio/soundscape';
import { saveByokSettings } from '../../narrative/byokRealizer';
import { formatPiasters, getDefaultMinuteForTimeSlot } from '../../sim/clock';
import {
  getActiveContentRegistry,
  getNpcScheduleEntry,
  getRumorCatalog,
} from '../../sim/contentRegistry';
import { evaluateAllNpcLiveStates } from '../../sim/npcLifeEngine';
import {
  applyStudioPackToRegistry,
  clearStoredStudioPack,
  createEmptyStudioPack,
  parseStudioPackJson,
  SAMPLE_STUDIO_EXPANSION_PACK,
  saveStoredStudioPack,
  type CreationStudioPack,
} from '../../sim/creationStudio';
import {
  advancePlaceStage,
  getJobOfficePlaceId,
  getPlaceStage,
  isPlaceStageAtLeast,
} from '../../sim/knowledge';
import { recordWorldEvent } from '../../sim/ledgers';
import {
  buildPlayerRuleContext,
  deriveEffectiveSocialTitle,
  deriveOfficeShiftBonus,
  type ActorRuleProfile,
} from '../../sim/rules';
import { createInitialRumors, seedRumorFromEvent } from '../../sim/rumors';
import {
  discoverFamousBarbersFromNewspaper,
  isBarberAtVenue,
  isClothingSoldAtVenue,
  isSalonOrTailorVenue,
  replaceGroomingModifiers,
} from '../../sim/wardrobeAndBarbers';
import {
  cloneRuleProfile,
  furnitureShopCatalog,
  storeSeq,
  wardrobeAndBarbersCatalog,
  type GameStoreState,
  type StoreGet,
  type StoreSet,
} from '../storeShared';

function mergeCatalogRumorsIntoState(
  existing: GameStoreState['rumors'],
  day: number
): GameStoreState['rumors'] {
  const catalogRumors = createInitialRumors(getRumorCatalog(), day);
  const existingIds = new Set(existing.map((r) => r.id));
  const additions = catalogRumors.filter((r) => !existingIds.has(r.id));
  return additions.length > 0 ? [...existing, ...additions] : existing;
}

export function createModalSalonActions(
  set: StoreSet,
  get: StoreGet
): Pick<
  GameStoreState,
  | 'openNewspaper'
  | 'closeNewspaper'
  | 'openOffice'
  | 'closeOffice'
  | 'completeOfficeShift'
  | 'openShop'
  | 'closeShop'
  | 'buyFurniture'
  | 'openShopfront'
  | 'closeShopfront'
  | 'openSaves'
  | 'closeSaves'
  | 'openSettings'
  | 'closeSettings'
  | 'openCharacterCreation'
  | 'closeCharacterCreation'
  | 'openRankSheet'
  | 'closeRankSheet'
  | 'openMainMenu'
  | 'closeMainMenu'
  | 'openCreationStudio'
  | 'closeCreationStudio'
  | 'saveCreationStudioPack'
  | 'importCreationStudioJson'
  | 'loadSampleCreationStudioPack'
  | 'resetCreationStudioPack'
  | 'openBarberSalon'
  | 'closeBarberSalon'
  | 'buyClothing'
  | 'getBarberHaircut'
  | 'discoverBarber'
  | 'updateByokSettings'
> {
  const applyAndCommitStudioPack = (
    nextPack: CreationStudioPack,
    noticeText: { ar: string; en: string }
  ) => {
    saveStoredStudioPack(nextPack);
    applyStudioPackToRegistry(nextPack);
    set((state) => ({
      creationStudioPack: nextPack,
      rumors: mergeCatalogRumorsIntoState(state.rumors, state.day),
      statusNotice: {
        id: storeSeq.notice++,
        text: noticeText[state.language],
        tone: 'success',
      },
    }));
  };

  return {
    openNewspaper: () => {
      cairoSoundscape.playPaperRustle();
      set((state) => {
        const discovery = discoverFamousBarbersFromNewspaper(
          wardrobeAndBarbersCatalog,
          state.discoveredBarberIds
        );
        const nextNotice =
          discovery.newlyDiscovered.length > 0
            ? {
                id: storeSeq.notice++,
                text:
                  state.language === 'ar'
                    ? `اكتشفت في إعلانات الجورنال صالونات شهيرة: ${discovery.newlyDiscovered.map((b) => b.name.ar).join(' و')}`
                    : `Discovered famous salons in the newspaper: ${discovery.newlyDiscovered.map((b) => b.name.en).join(' & ')}`,
                tone: 'info' as const,
              }
            : state.statusNotice;
        return {
          newspaperOpen: true,
          mainMenuOpen: false,
          creationStudioOpen: false,
          barberSalonOpen: false,
          activeSalonVenueId: null,
          transitMapOpen: false,
          activeTransitStopId: null,
          officeOpen: false,
          shopOpen: false,
          shopfrontOpen: false,
          savesOpen: false,
          settingsOpen: false,
          characterCreationOpen: false,
          rankSheetOpen: false,
          activeDialogue: null,
          furnishMode: false,
          lastReadPaperDay: Math.max(state.lastReadPaperDay, state.day),
          discoveredBarberIds: discovery.nextDiscoveredIds,
          statusNotice: nextNotice,
        };
      });
    },

    closeNewspaper: () => set({ newspaperOpen: false }),

    openOffice: () => {
      const state = get();
      const t = strings[state.language];
      if (!state.activeJobId) {
        set({
          statusNotice: {
            id: storeSeq.notice++,
            text: t.notices.tramNeedJob,
            tone: 'warning',
          },
        });
        return;
      }
      if (state.workedDay === state.day) {
        set({
          statusNotice: {
            id: storeSeq.notice++,
            text: t.notices.alreadyWorked,
            tone: 'info',
          },
        });
        return;
      }
      const officePlaceId = getJobOfficePlaceId(state.activeJobId);
      const isInsideOfficeVenue = state.location.startsWith('venue_office_');
      if (
        !isInsideOfficeVenue &&
        officePlaceId &&
        !isPlaceStageAtLeast(
          getPlaceStage(state.knowledgeLedger, 'player', officePlaceId),
          'knows_transit'
        )
      ) {
        const t = strings[state.language];
        set({
          statusNotice: {
            id: storeSeq.notice++,
            text: t.notices.needTransitDirections,
            tone: 'warning',
          },
        });
        return;
      }

      cairoSoundscape.playTramBell();
      set({
        officeOpen: true,
        creationStudioOpen: false,
        newspaperOpen: false,
        shopOpen: false,
        shopfrontOpen: false,
        savesOpen: false,
        settingsOpen: false,
        characterCreationOpen: false,
        rankSheetOpen: false,
        transitMapOpen: false,
        activeTransitStopId: null,
        activeDialogue: null,
      });
    },

    closeOffice: () => set({ officeOpen: false }),

    completeOfficeShift: (summary) => {
      const state = get();
      const t = strings[state.language];
      const nextFlags = state.flags.includes('completed_first_shift')
        ? state.flags
        : [...state.flags, 'completed_first_shift'];
      const shiftRuleCtx = buildPlayerRuleContext({
        profile: state.playerRuleProfile,
        piasters: state.piasters,
        propertyPortfolio: state.propertyPortfolio,
        knowledgeLedger: state.knowledgeLedger,
      });
      const shiftEffTitle = deriveEffectiveSocialTitle(
        shiftRuleCtx,
        state.activeRulePack
      );
      const shiftBonus = deriveOfficeShiftBonus(
        summary,
        state.playerRuleProfile,
        state.activeRulePack,
        shiftEffTitle.id
      );
      const effectiveEarnedPiasters = shiftBonus.effectiveTotalPiasters;
      const earnedText = formatPiasters(
        effectiveEarnedPiasters,
        state.language
      );

      const nextEvents = recordWorldEvent(state.events, {
        id: `evt_shift_${state.day}_${storeSeq.event++}`,
        type: 'office_shift_completed',
        day: state.day,
        timeSlot: 'work',
        location: 'street',
        actors: ['player'],
        witnesses: ['player'],
        tags: ['work', summary.jobId],
      });

      cairoSoundscape.playStampThud();

      const nextMinute = Math.max(
        state.minuteOfDay,
        getDefaultMinuteForTimeSlot('evening')
      );
      const nextNpcStates = evaluateAllNpcLiveStates(
        state.day,
        nextMinute,
        state.npcRuntimeStates,
        240
      );

      set({
        piasters: state.piasters + effectiveEarnedPiasters,
        energy: Math.max(10, Math.min(100, state.energy + summary.energyDelta)),
        workedDay: state.day,
        shiftsCompleted: state.shiftsCompleted + 1,
        minuteOfDay: nextMinute,
        timeSlot: 'evening',
        npcRuntimeStates: nextNpcStates,
        flags: nextFlags,
        events: nextEvents,
        knowledgeLedger: (() => {
          const officePlaceId = getJobOfficePlaceId(summary.jobId);
          return officePlaceId
            ? advancePlaceStage(
                state.knowledgeLedger,
                'player',
                officePlaceId,
                'visited',
                'visited',
                state.day
              )
            : state.knowledgeLedger;
        })(),
        officeOpen: false,
        statusNotice: {
          id: storeSeq.notice++,
          text: `${t.notices.shiftPaidPrefix} +${earnedText}`,
          tone: 'success',
        },
      });
    },

    openShop: () =>
      set({
        shopOpen: true,
        creationStudioOpen: false,
        shopfrontOpen: false,
        newspaperOpen: false,
        officeOpen: false,
        savesOpen: false,
        settingsOpen: false,
        characterCreationOpen: false,
        rankSheetOpen: false,
        activeDialogue: null,
      }),

    closeShop: () => set({ shopOpen: false }),

    buyFurniture: (itemId) => {
      const state = get();
      if (
        !state.shopOpen ||
        (state.location !== 'venue_zamalek_furnishings' &&
          state.location !== 'street')
      ) {
        return false;
      }

      const item = furnitureShopCatalog.find((f) => f.id === itemId);
      const t = strings[state.language];
      if (!item) return false;
      if (state.furniture.some((f) => f.id === itemId)) return false;

      if (state.piasters < item.pricePiasters) {
        set({
          statusNotice: {
            id: storeSeq.notice++,
            text: t.notices.insufficientFunds,
            tone: 'warning',
          },
        });
        return false;
      }

      const nextFlags = state.flags.includes(`owns_${itemId}`)
        ? state.flags
        : [...state.flags, `owns_${itemId}`];

      const nextEvents = recordWorldEvent(state.events, {
        id: `evt_buy_${itemId}_${storeSeq.event++}`,
        type: 'furniture_purchased',
        day: state.day,
        timeSlot: state.timeSlot,
        location: state.location,
        actors: ['player'],
        witnesses: ['player'],
        tags: ['shopping', itemId],
      });

      set({
        piasters: state.piasters - item.pricePiasters,
        furniture: [
          ...state.furniture,
          { id: item.id, x: item.defaultX, z: item.defaultZ },
        ],
        selectedFurnitureId: item.id,
        flags: nextFlags,
        events: nextEvents,
        statusNotice: {
          id: storeSeq.notice++,
          text: `${t.notices.boughtFurniturePrefix} ${item.name[state.language]}`,
          tone: 'success',
        },
      });
      return true;
    },

    openShopfront: () =>
      set({
        shopfrontOpen: true,
        creationStudioOpen: false,
        shopOpen: false,
        newspaperOpen: false,
        officeOpen: false,
        savesOpen: false,
        settingsOpen: false,
        characterCreationOpen: false,
        rankSheetOpen: false,
        activeDialogue: null,
      }),

    closeShopfront: () => set({ shopfrontOpen: false }),

    openSaves: () =>
      set({
        savesOpen: true,
        creationStudioOpen: false,
        newspaperOpen: false,
        officeOpen: false,
        shopOpen: false,
        shopfrontOpen: false,
        settingsOpen: false,
        activeDialogue: null,
        furnishMode: false,
      }),

    closeSaves: () => set({ savesOpen: false }),

    openSettings: () =>
      set({
        settingsOpen: true,
        creationStudioOpen: false,
        savesOpen: false,
        newspaperOpen: false,
        officeOpen: false,
        shopOpen: false,
        shopfrontOpen: false,
        activeDialogue: null,
        furnishMode: false,
      }),

    closeSettings: () => set({ settingsOpen: false }),

    openCharacterCreation: () => {
      const state = get();
      if (state.hasCompletedOnboarding) {
        set({
          statusNotice: {
            id: storeSeq.notice++,
            text:
              state.language === 'ar'
                ? 'تأسيس الشخصية متاح عند بدء لعبة جديدة فقط — لتغيير الملابس أو قصة الشعر، ادخل دكان الحلاق أو الترزي في الشارع.'
                : 'Character creation is only available on a New Game — walk into a neighborhood barbershop or tailor shop to change attire or hairstyles.',
            tone: 'info',
          },
        });
        return;
      }
      set({
        characterCreationOpen: true,
        mainMenuOpen: false,
        creationStudioOpen: false,
        barberSalonOpen: false,
        activeSalonVenueId: null,
        rankSheetOpen: false,
        settingsOpen: false,
        savesOpen: false,
        newspaperOpen: false,
        officeOpen: false,
        shopOpen: false,
        shopfrontOpen: false,
        activeDialogue: null,
        furnishMode: false,
      });
    },

    closeCharacterCreation: () => set({ characterCreationOpen: false }),

    openRankSheet: () =>
      set({
        rankSheetOpen: true,
        mainMenuOpen: false,
        creationStudioOpen: false,
        barberSalonOpen: false,
        activeSalonVenueId: null,
        characterCreationOpen: false,
        settingsOpen: false,
        savesOpen: false,
        newspaperOpen: false,
        officeOpen: false,
        shopOpen: false,
        shopfrontOpen: false,
        activeDialogue: null,
        furnishMode: false,
      }),

    closeRankSheet: () => set({ rankSheetOpen: false }),

    openMainMenu: () =>
      set({
        mainMenuOpen: true,
        creationStudioOpen: false,
        barberSalonOpen: false,
        activeSalonVenueId: null,
        transitMapOpen: false,
        activeTransitStopId: null,
        rankSheetOpen: false,
        characterCreationOpen: false,
        settingsOpen: false,
        savesOpen: false,
        newspaperOpen: false,
        officeOpen: false,
        shopOpen: false,
        shopfrontOpen: false,
        activeDialogue: null,
        furnishMode: false,
      }),

    closeMainMenu: () => set({ mainMenuOpen: false }),

    openCreationStudio: () =>
      set({
        creationStudioOpen: true,
        mainMenuOpen: false,
        barberSalonOpen: false,
        activeSalonVenueId: null,
        rankSheetOpen: false,
        characterCreationOpen: false,
        settingsOpen: false,
        savesOpen: false,
        newspaperOpen: false,
        officeOpen: false,
        shopOpen: false,
        shopfrontOpen: false,
        activeDialogue: null,
        furnishMode: false,
      }),

    closeCreationStudio: () =>
      set((state) => ({
        creationStudioOpen: false,
        mainMenuOpen: !state.hasCompletedOnboarding,
      })),

    saveCreationStudioPack: (pack) => {
      applyAndCommitStudioPack(pack, {
        ar: 'تم تطبيق تعديلات استوديو البناء فوراً على عالم القاهرة ١٩٤٧.',
        en: 'Creation Studio changes applied live to 1947 Cairo.',
      });
    },

    importCreationStudioJson: (rawJson) => {
      const parsed = parseStudioPackJson(rawJson);
      if (!parsed.ok) {
        return { ok: false, error: parsed.error };
      }
      applyAndCommitStudioPack(parsed.pack, {
        ar: `تم استيراد حزمة استوديو البناء بنجاح (${parsed.pack.title}).`,
        en: `Imported Creation Studio pack (${parsed.pack.title}).`,
      });
      return { ok: true };
    },

    loadSampleCreationStudioPack: () => {
      applyAndCommitStudioPack(SAMPLE_STUDIO_EXPANSION_PACK, {
        ar: 'تم تحميل توسعة سليمان باشا وجروبي ١٩٤٧ وتفعيلها فوراً.',
        en: 'Loaded & activated the Soliman Pasha & Groppi 1947 expansion.',
      });
    },

    resetCreationStudioPack: () => {
      clearStoredStudioPack();
      const empty = createEmptyStudioPack();
      applyStudioPackToRegistry(empty);
      set((state) => ({
        creationStudioPack: empty,
        rumors: createInitialRumors(getRumorCatalog(), state.day),
        statusNotice: {
          id: storeSeq.notice++,
          text:
            state.language === 'ar'
              ? 'تمت إعادة ضبط استوديو البناء إلى المحتوى الأصلي للعبة.'
              : 'Creation Studio reset to the base 1947 Cairo world.',
          tone: 'info',
        },
      }));
    },

    /**
     * Phase 8 (T-33 — Zero Magic Buttons):
     * Salon & Tailor menus only open when the player is physically inside a matching venue.
     */
    openBarberSalon: (venueId) => {
      const state = get();
      const targetVenueId = venueId ?? state.location;
      if (
        targetVenueId !== state.location ||
        !isSalonOrTailorVenue(wardrobeAndBarbersCatalog, targetVenueId)
      ) {
        set({
          statusNotice: {
            id: storeSeq.notice++,
            text:
              state.language === 'ar'
                ? 'توجّه إلى دكان الحلاق أو الترزي وادخل المحل أولاً.'
                : 'Walk into a neighborhood barbershop or tailor shop first.',
            tone: 'warning',
          },
        });
        return false;
      }

      set({
        barberSalonOpen: true,
        activeSalonVenueId: targetVenueId,
        mainMenuOpen: false,
        creationStudioOpen: false,
        rankSheetOpen: false,
        characterCreationOpen: false,
        settingsOpen: false,
        savesOpen: false,
        newspaperOpen: false,
        officeOpen: false,
        shopOpen: false,
        shopfrontOpen: false,
        activeDialogue: null,
        furnishMode: false,
      });
      return true;
    },

    closeBarberSalon: () =>
      set({ barberSalonOpen: false, activeSalonVenueId: null }),

    buyClothing: (itemId) => {
      const state = get();
      const item = wardrobeAndBarbersCatalog.clothingCatalog.find(
        (c) => c.id === itemId
      );
      if (!item) return false;
      if (!isClothingSoldAtVenue(item, state.location)) {
        set({
          statusNotice: {
            id: storeSeq.notice++,
            text:
              state.language === 'ar'
                ? 'هذه القطعة غير متوفرة هنا — توجّه إلى محل الترزي المختص أولاً.'
                : 'This garment is not sold here — walk into the tailor shop first.',
            tone: 'warning',
          },
        });
        return false;
      }
      if (state.ownedWardrobeIds.includes(item.id)) return false;
      if (state.piasters < item.pricePiasters) {
        set({
          statusNotice: {
            id: storeSeq.notice++,
            text:
              state.language === 'ar'
                ? 'رصيدك لا يكفي لشراء هذه القطعة حالياً.'
                : 'Insufficient piasters to purchase this garment.',
            tone: 'warning',
          },
        });
        return false;
      }
      const nextOwned = [...state.ownedWardrobeIds, item.id];
      const nextProfile: ActorRuleProfile = {
        ...cloneRuleProfile(state.playerRuleProfile),
        equippedAppearances: {
          ...(state.playerRuleProfile.equippedAppearances ?? {}),
          [item.slot]: item.id,
        },
      };
      const nextEvents = recordWorldEvent(state.events, {
        id: `evt_clothing_${item.id}_${storeSeq.event++}`,
        type: 'clothing_purchased',
        day: state.day,
        timeSlot: state.timeSlot,
        location: state.location,
        actors: ['player'],
        witnesses: ['player'],
        tags: ['wardrobe', 'tailor', item.id],
      });
      set({
        piasters: state.piasters - item.pricePiasters,
        ownedWardrobeIds: nextOwned,
        playerRuleProfile: nextProfile,
        events: nextEvents,
        statusNotice: {
          id: storeSeq.notice++,
          text:
            state.language === 'ar'
              ? `اشتريت وارتديت: ${item.label.ar}`
              : `Purchased & equipped: ${item.label.en}`,
          tone: 'success',
        },
      });
      return true;
    },

    getBarberHaircut: (barberId, haircutId) => {
      const state = get();
      if (!state.discoveredBarberIds.includes(barberId)) return false;
      const barber = wardrobeAndBarbersCatalog.barbers.find(
        (b) => b.id === barberId
      );
      if (!barber) return false;
      if (!isBarberAtVenue(barber, state.location)) {
        set({
          statusNotice: {
            id: storeSeq.notice++,
            text:
              state.language === 'ar'
                ? `هذا الحلاق غير موجود هنا — توجّه إلى ${barber.salonName.ar} أولاً.`
                : `This barber is not here — walk into ${barber.salonName.en} first.`,
            tone: 'warning',
          },
        });
        return false;
      }
      const cut = barber.haircuts.find((h) => h.id === haircutId);
      if (!cut) return false;
      if (state.piasters < cut.pricePiasters) {
        set({
          statusNotice: {
            id: storeSeq.notice++,
            text:
              state.language === 'ar'
                ? 'رصيدك لا يكفي لأجر هذه الحلاقة.'
                : 'Insufficient piasters for this haircut.',
            tone: 'warning',
          },
        });
        return false;
      }

      const nextOwned =
        cut.appearanceId && !state.ownedWardrobeIds.includes(cut.appearanceId)
          ? [...state.ownedWardrobeIds, cut.appearanceId]
          : state.ownedWardrobeIds;

      const nextEquipped = {
        ...(state.playerRuleProfile.equippedAppearances ?? {}),
      };
      if (cut.appearanceId) {
        nextEquipped.head = cut.appearanceId;
      }

      const nextProfile: ActorRuleProfile = {
        ...cloneRuleProfile(state.playerRuleProfile),
        equippedAppearances: nextEquipped,
        temporaryModifiers: replaceGroomingModifiers(
          state.playerRuleProfile.temporaryModifiers,
          cut.modifiers
        ),
      };

      const nextEvents = recordWorldEvent(state.events, {
        id: `evt_barber_${barber.id}_${storeSeq.event++}`,
        type: 'barber_haircut',
        day: state.day,
        timeSlot: state.timeSlot,
        location: state.location,
        actors: ['player'],
        witnesses: ['player'],
        tags: ['barber', barber.id, cut.id, ...(barber.famous ? ['famous_barber'] : [])],
      });

      let nextRumors = state.rumors;
      if (barber.famous) {
        const registry = getActiveContentRegistry();
        const localNpcs = registry.scheduledNpcIds.filter(
          (id) => getNpcScheduleEntry(id, state.timeSlot)?.location === state.location
        );
        const holders =
          localNpcs.length > 0
            ? localNpcs
            : registry.scheduledNpcIds.slice(0, 2);
        nextRumors = seedRumorFromEvent(state.rumors, getRumorCatalog(), {
          templateKey: 'famous_barber_visit',
          subjectId: barber.id,
          detail: barber.name,
          day: state.day,
          initialHolders: holders,
        });
      }

      set({
        piasters: state.piasters - cut.pricePiasters,
        energy: Math.min(100, state.energy + cut.energyGain),
        ownedWardrobeIds: nextOwned,
        currentBarberId: barber.id,
        playerRuleProfile: nextProfile,
        events: nextEvents,
        rumors: nextRumors,
        statusNotice: {
          id: storeSeq.notice++,
          text:
            state.language === 'ar'
              ? `نعيماً! حصلت على "${cut.label.ar}" عند ${barber.name.ar}.`
              : `Looking sharp! Received "${cut.label.en}" from ${barber.name.en}.`,
          tone: 'success',
        },
      });
      return true;
    },

    discoverBarber: (barberId) =>
      set((state) => {
        if (state.discoveredBarberIds.includes(barberId)) return state;
        const exists = wardrobeAndBarbersCatalog.barbers.some(
          (b) => b.id === barberId
        );
        if (!exists) return state;
        return {
          discoveredBarberIds: [...state.discoveredBarberIds, barberId],
        };
      }),

    updateByokSettings: (next) => {
      saveByokSettings(next);
      set({ byokSettings: next });
    },
  };
}
