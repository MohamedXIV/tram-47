import { create } from 'zustand';
import ammHassanRaw from '../../content/dialogue/pools/amm_hassan.json';
import madameAminaRaw from '../../content/dialogue/pools/madame_amina.json';
import moallemAbdoRaw from '../../content/dialogue/pools/moallem_abdo.json';
import nadiaRaw from '../../content/dialogue/pools/nadia.json';
import ummIbrahimRaw from '../../content/dialogue/pools/umm_ibrahim.json';
import storyletsRaw from '../../content/dialogue/storylets/neighborhood_storylets.json';
import strings from '../../content/i18n/strings.json';
import furnitureShopRaw from '../../content/items/furniture_shop.json';
import officeContentRaw from '../../content/jobs/office_dossiers.json';
import starterJobsRaw from '../../content/jobs/starter_jobs.json';
import newspaperRaw from '../../content/newspaper/editions.json';
import { cairoSoundscape } from '../audio/soundscape';
import {
  type ByokSettings,
  loadByokSettings,
  realizeDialogueWithByok,
  saveByokSettings,
} from '../narrative/byokRealizer';
import type { InkSceneRunner } from '../narrative/inkRunner';
import {
  type DialoguePool,
  DialoguePoolSchema,
  FurnitureShopCatalogSchema,
  JobCatalogSchema,
  NewspaperContentSchema,
  OfficeContentSchema,
  type Storylet,
  StoryletCatalogSchema,
} from '../narrative/schema';
import { resolveConversationLayer } from '../narrative/storyDirector';
import { selectDialogueLine } from '../narrative/utilityPool';
import { advanceTimeSlot, formatPiasters, toArabicDigits } from '../sim/clock';
import {
  applyJobFlags,
  payWeeklyRent,
  RENT_CYCLE_DAYS,
  STARTING_PIASTERS,
} from '../sim/economy';
import {
  evaluateInteractionGate,
  isWorldInputLocked,
  RETURN_TO_HARA_FROM_ROOM_POSITION,
  RETURN_TO_STAIRCASE_FROM_APT_POSITION,
  RETURN_TO_STREET_POSITION,
  SPAWN_POSITIONS,
} from '../sim/interactions';
import { applyNarrativeEffects, recordWorldEvent } from '../sim/ledgers';
import {
  applyResidenceFlags,
  DEFAULT_STARTING_RESIDENCE_ID,
  evaluateResidenceMove,
  getResidenceById,
} from '../sim/residences';
import {
  DEFAULT_SHOPFRONT_STATE,
  evaluateShopLease,
  evaluateShopStockPurchase,
  runShopfrontTradeDay,
  SHOPFRONT_ENERGY_COST,
  type ShopfrontState,
} from '../sim/shopfront';
import type {
  ActiveDialogue,
  CharacterBelief,
  ExpressionId,
  FurnitureId,
  FurnitureItem,
  FurnitureShopItem,
  InteractableId,
  InteractionChannel,
  JobDefinition,
  Language,
  LocationId,
  NpcId,
  OfficeShiftSummary,
  Point2D,
  RelationshipRecord,
  ResidenceTierId,
  SimulationState,
  StatusNotice,
  TimeSlot,
  VisualMode,
  WorldEvent,
} from '../sim/types';

export const moallemAbdoPool = DialoguePoolSchema.parse(moallemAbdoRaw);
export const ummIbrahimPool = DialoguePoolSchema.parse(ummIbrahimRaw);
export const ammHassanPool = DialoguePoolSchema.parse(ammHassanRaw);
export const madameAminaPool = DialoguePoolSchema.parse(madameAminaRaw);
export const nadiaPool = DialoguePoolSchema.parse(nadiaRaw);

export const npcDialoguePools: Record<NpcId, DialoguePool> = {
  moallem_abdo: moallemAbdoPool,
  umm_ibrahim: ummIbrahimPool,
  amm_hassan: ammHassanPool,
  madame_amina: madameAminaPool,
  nadia: nadiaPool,
};

export const neighborhoodStorylets = StoryletCatalogSchema.parse(storyletsRaw);
export const starterJobsCatalog: JobDefinition[] =
  JobCatalogSchema.parse(starterJobsRaw).jobs;
export const newspaperContent = NewspaperContentSchema.parse(newspaperRaw);
export const officeContent = OfficeContentSchema.parse(officeContentRaw);
export const furnitureShopCatalog: FurnitureShopItem[] =
  FurnitureShopCatalogSchema.parse(furnitureShopRaw).items;

let noticeSeq = 1;
let eventSeq = 1;

// Active ephemeral runtime handles (never serialized into Dexie saves)
let activeInkRunner: { sceneId: string; runner: InkSceneRunner } | null = null;
let activeStorylet: Storylet | null = null;

function extractSimulationState(state: GameStoreState): SimulationState {
  return {
    day: state.day,
    timeSlot: state.timeSlot,
    energy: state.energy,
    piasters: state.piasters,
    rentAmountPiasters: state.rentAmountPiasters,
    nextRentDay: state.nextRentDay,
    rentOverdue: state.rentOverdue,
    activeJobId: state.activeJobId,
    jobHiredDay: state.jobHiredDay,
    workedDay: state.workedDay,
    shiftsCompleted: state.shiftsCompleted,
    flags: [...state.flags],
    seenLineIds: [...state.seenLineIds],
    dialogueSeed: state.dialogueSeed,
    lastReadPaperDay: state.lastReadPaperDay,
    currentResidenceId: state.currentResidenceId,
    location: state.location,
    furniture: state.furniture.map((item) => ({ ...item })),
    language: state.language,
    visualMode: state.visualMode,
    events: state.events.map((e) => ({
      ...e,
      actors: [...e.actors],
      witnesses: [...e.witnesses],
      tags: [...e.tags],
    })),
    beliefs: state.beliefs.map((b) => ({ ...b })),
    relationships: state.relationships.map((r) => ({
      ...r,
      tags: [...r.tags],
    })),
    completedInkScenes: [...state.completedInkScenes],
    completedStoryletIds: [...state.completedStoryletIds],
    shopfront: { ...state.shopfront },
  };
}

interface GameStoreState {
  language: Language;
  visualMode: VisualMode;
  soundMuted: boolean;
  currentResidenceId: ResidenceTierId;
  location: LocationId;
  playerPosition: Point2D;
  nearbyInteractableId: InteractableId | null;
  day: number;
  timeSlot: TimeSlot;
  energy: number;
  piasters: number;
  rentAmountPiasters: number;
  nextRentDay: number;
  rentOverdue: boolean;
  activeJobId: string | null;
  jobHiredDay: number | null;
  workedDay: number;
  shiftsCompleted: number;
  flags: string[];
  seenLineIds: string[];
  dialogueSeed: number;
  lastReadPaperDay: number;
  events: WorldEvent[];
  beliefs: CharacterBelief[];
  relationships: RelationshipRecord[];
  completedInkScenes: string[];
  completedStoryletIds: string[];
  shopfront: ShopfrontState;
  activeDialogue: ActiveDialogue | null;
  newspaperOpen: boolean;
  officeOpen: boolean;
  shopOpen: boolean;
  shopfrontOpen: boolean;
  savesOpen: boolean;
  settingsOpen: boolean;
  byokSettings: ByokSettings;
  furnishMode: boolean;
  selectedFurnitureId: FurnitureId | null;
  furniture: FurnitureItem[];
  statusNotice: StatusNotice | null;

  toggleLanguage: () => void;
  toggleVisualMode: () => void;
  toggleSoundMuted: () => void;
  setNearbyInteractable: (
    id: InteractableId | null,
    position: Point2D
  ) => void;
  interactWith: (
    id: InteractableId,
    position: Point2D,
    channel?: InteractionChannel
  ) => boolean;
  setLocation: (loc: LocationId) => void;
  moveToResidence: (targetId: ResidenceTierId) => boolean;
  advanceTime: () => void;
  openNewspaper: () => void;
  closeNewspaper: () => void;
  openOffice: () => void;
  closeOffice: () => void;
  completeOfficeShift: (summary: OfficeShiftSummary) => void;
  openShop: () => void;
  closeShop: () => void;
  buyFurniture: (itemId: FurnitureShopItem['id']) => boolean;
  openShopfront: () => void;
  closeShopfront: () => void;
  leaseNeighborhoodShop: () => boolean;
  buyShopStock: (units: number) => boolean;
  operateNeighborhoodShop: () => boolean;
  openSaves: () => void;
  closeSaves: () => void;
  openSettings: () => void;
  closeSettings: () => void;
  updateByokSettings: (next: ByokSettings) => void;
  applyForJob: (jobId: string) => void;
  payRent: () => boolean;
  talkToNpc: (speakerId: NpcId) => void;
  talkToAmmHassan: () => void;
  selectDialogueChoice: (choiceIndex: number) => void;
  continueDialogue: () => void;
  closeDialogue: () => void;
  toggleFurnishMode: () => void;
  selectFurniture: (id: FurnitureId | null) => void;
  moveFurniture: (id: FurnitureId, x: number, z: number) => void;
  pushNotice: (text: string, tone?: StatusNotice['tone']) => void;
  clearNotice: () => void;
  getSimulationSnapshot: () => SimulationState;
  restoreSimulationState: (snapshot: SimulationState) => void;
}

const STARTING_RESIDENCE = getResidenceById(DEFAULT_STARTING_RESIDENCE_ID);

export const useGameStore = create<GameStoreState>((set, get) => {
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
    language: 'ar',
    visualMode: 'monochrome',
    soundMuted: cairoSoundscape.isMuted(),
    currentResidenceId: STARTING_RESIDENCE.id,
    location: STARTING_RESIDENCE.exteriorLocation,
    playerPosition: { ...SPAWN_POSITIONS[STARTING_RESIDENCE.exteriorLocation] },
    nearbyInteractableId: null,
    day: 1,
    timeSlot: 'morning',
    energy: 100,
    piasters: STARTING_PIASTERS,
    rentAmountPiasters: STARTING_RESIDENCE.weeklyRentPiasters,
    nextRentDay: RENT_CYCLE_DAYS,
    rentOverdue: false,
    activeJobId: null,
    jobHiredDay: null,
    workedDay: 0,
    shiftsCompleted: 0,
    flags: ['unemployed', 'countryside_newcomer', STARTING_RESIDENCE.districtFlag],
    seenLineIds: [],
    dialogueSeed: 47,
    lastReadPaperDay: 0,
    events: [],
    beliefs: [],
    relationships: [],
    completedInkScenes: [],
    completedStoryletIds: [],
    shopfront: { ...DEFAULT_SHOPFRONT_STATE },
    activeDialogue: null,
    newspaperOpen: false,
    officeOpen: false,
    shopOpen: false,
    shopfrontOpen: false,
    savesOpen: false,
    settingsOpen: false,
    byokSettings: loadByokSettings(),
    furnishMode: false,
    selectedFurnitureId: null,
    furniture: [
      { id: 'radio_table', x: -2.2, z: 1.6 },
      { id: 'armchair', x: 1.8, z: 1.1 },
      { id: 'rug', x: 0.0, z: 0.2 },
    ],
    statusNotice: null,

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
              id: noticeSeq++,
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
          get().setLocation('apartment');
          return true;

        case 'apt_exit_door':
          get().setLocation('staircase');
          return true;

        case 'villa_street_gate':
          get().setLocation('street');
          return true;

        case 'villa_salon_door':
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
                id: noticeSeq++,
                text: t.notices.tramNeedJob,
                tone: 'warning',
              },
            });
            return false;
          }
          if (state.timeSlot === 'night') {
            set({
              statusNotice: {
                id: noticeSeq++,
                text: t.notices.tramClosedNight,
                tone: 'info',
              },
            });
            return false;
          }
          if (state.workedDay === state.day) {
            set({
              statusNotice: {
                id: noticeSeq++,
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
      activeInkRunner = null;
      activeStorylet = null;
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

        return {
          location: loc,
          playerPosition: nextPos,
          nearbyInteractableId: null,
          flags: nextFlags,
          activeDialogue: null,
          furnishMode: false,
          selectedFurnitureId: null,
        };
      });
    },

    moveToResidence: (targetId) => {
      const state = get();
      const t = strings[state.language];
      const check = evaluateResidenceMove({
        currentResidenceId: state.currentResidenceId,
        targetResidenceId: targetId,
        piasters: state.piasters,
      });
      if (!check.allowed) {
        if (check.reason === 'insufficient_funds') {
          set({
            statusNotice: {
              id: noticeSeq++,
              text: t.notices.insufficientFunds,
              tone: 'warning',
            },
          });
        }
        return false;
      }

      const nextFlags = applyResidenceFlags(state.flags, check.residence.id);
      const nextEvents = recordWorldEvent(state.events, {
        id: `evt_move_${check.residence.id}_${eventSeq++}`,
        type: 'residence_moved',
        day: state.day,
        timeSlot: state.timeSlot,
        location: check.residence.exteriorLocation,
        actors: ['player'],
        witnesses: ['player'],
        tags: ['residence', check.residence.id],
      });

      activeInkRunner = null;
      activeStorylet = null;
      cairoSoundscape.playDoorLatch();

      set({
        currentResidenceId: check.residence.id,
        location: check.residence.exteriorLocation,
        playerPosition: {
          ...SPAWN_POSITIONS[check.residence.exteriorLocation],
        },
        nearbyInteractableId: null,
        piasters: state.piasters - check.deposit,
        rentAmountPiasters: check.residence.weeklyRentPiasters,
        rentOverdue: false,
        flags: nextFlags,
        events: nextEvents,
        newspaperOpen: false,
        shopfrontOpen: false,
        activeDialogue: null,
        statusNotice: {
          id: noticeSeq++,
          text: `${t.notices.movedResidencePrefix} ${check.residence.name[state.language]}`,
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

      if (result.triggeredRentDue) {
        notice = {
          id: noticeSeq++,
          text: t.notices.rentOverdue,
          tone: 'warning',
        };
      } else if (result.advancedDay) {
        const dayText =
          state.language === 'ar'
            ? toArabicDigits(result.day)
            : String(result.day);
        notice = {
          id: noticeSeq++,
          text: `${t.notices.newDayPrefix} ${dayText}`,
          tone: 'info',
        };
      } else if (result.completedWorkPreview) {
        notice = {
          id: noticeSeq++,
          text: t.notices.workPreview,
          tone: 'success',
        };
      }

      activeInkRunner = null;
      activeStorylet = null;

      set({
        day: result.day,
        timeSlot: result.timeSlot,
        energy: result.energy,
        piasters: result.piasters,
        rentOverdue: result.rentOverdue,
        flags: result.flags,
        activeDialogue: null,
        statusNotice: notice,
      });
    },

    openNewspaper: () => {
      cairoSoundscape.playPaperRustle();
      set((state) => ({
        newspaperOpen: true,
        officeOpen: false,
        shopOpen: false,
        shopfrontOpen: false,
        savesOpen: false,
        settingsOpen: false,
        activeDialogue: null,
        furnishMode: false,
        lastReadPaperDay: Math.max(state.lastReadPaperDay, state.day),
      }));
    },

    closeNewspaper: () => set({ newspaperOpen: false }),

    openOffice: () => {
      const state = get();
      const t = strings[state.language];
      if (!state.activeJobId) {
        set({
          statusNotice: {
            id: noticeSeq++,
            text: t.notices.tramNeedJob,
            tone: 'warning',
          },
        });
        return;
      }
      if (state.workedDay === state.day) {
        set({
          statusNotice: {
            id: noticeSeq++,
            text: t.notices.alreadyWorked,
            tone: 'info',
          },
        });
        return;
      }
      cairoSoundscape.playTramBell();
      set({
        officeOpen: true,
        newspaperOpen: false,
        shopOpen: false,
        shopfrontOpen: false,
        savesOpen: false,
        settingsOpen: false,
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
      const earnedText = formatPiasters(
        summary.totalEarnedPiasters,
        state.language
      );

      const nextEvents = recordWorldEvent(state.events, {
        id: `evt_shift_${state.day}_${eventSeq++}`,
        type: 'office_shift_completed',
        day: state.day,
        timeSlot: 'work',
        location: 'street',
        actors: ['player'],
        witnesses: ['player'],
        tags: ['work', summary.jobId],
      });

      cairoSoundscape.playStampThud();

      set({
        piasters: state.piasters + summary.totalEarnedPiasters,
        energy: Math.max(10, Math.min(100, state.energy + summary.energyDelta)),
        workedDay: state.day,
        shiftsCompleted: state.shiftsCompleted + 1,
        timeSlot: 'evening',
        flags: nextFlags,
        events: nextEvents,
        officeOpen: false,
        statusNotice: {
          id: noticeSeq++,
          text: `${t.notices.shiftPaidPrefix} +${earnedText}`,
          tone: 'success',
        },
      });
    },

    openShop: () =>
      set({
        shopOpen: true,
        shopfrontOpen: false,
        newspaperOpen: false,
        officeOpen: false,
        savesOpen: false,
        settingsOpen: false,
        activeDialogue: null,
      }),

    closeShop: () => set({ shopOpen: false }),

    buyFurniture: (itemId) => {
      const state = get();
      if (!state.shopOpen || state.location !== 'street') return false;

      const item = furnitureShopCatalog.find((f) => f.id === itemId);
      const t = strings[state.language];
      if (!item) return false;
      if (state.furniture.some((f) => f.id === itemId)) return false;

      if (state.piasters < item.pricePiasters) {
        set({
          statusNotice: {
            id: noticeSeq++,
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
        id: `evt_buy_${itemId}_${eventSeq++}`,
        type: 'furniture_purchased',
        day: state.day,
        timeSlot: state.timeSlot,
        location: 'street',
        actors: ['player'],
        witnesses: ['player', 'amm_hassan'],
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
          id: noticeSeq++,
          text: `${t.notices.boughtFurniturePrefix} ${item.name[state.language]}`,
          tone: 'success',
        },
      });
      return true;
    },

    openShopfront: () =>
      set({
        shopfrontOpen: true,
        shopOpen: false,
        newspaperOpen: false,
        officeOpen: false,
        savesOpen: false,
        settingsOpen: false,
        activeDialogue: null,
      }),

    closeShopfront: () => set({ shopfrontOpen: false }),

    leaseNeighborhoodShop: () => {
      const state = get();
      if (!state.shopfrontOpen || state.location !== 'street') return false;
      const t = strings[state.language];
      const check = evaluateShopLease({
        owned: state.shopfront.owned,
        piasters: state.piasters,
      });
      if (!check.allowed) {
        if (check.reason === 'insufficient_funds') {
          set({
            statusNotice: {
              id: noticeSeq++,
              text: t.notices.insufficientFunds,
              tone: 'warning',
            },
          });
        }
        return false;
      }

      const nextFlags = state.flags.includes('owns_neighborhood_shop')
        ? state.flags
        : [...state.flags, 'owns_neighborhood_shop'];

      const nextEvents = recordWorldEvent(state.events, {
        id: `evt_shop_lease_${eventSeq++}`,
        type: 'shopfront_leased',
        day: state.day,
        timeSlot: state.timeSlot,
        location: 'street',
        actors: ['player'],
        witnesses: ['player', 'amm_hassan'],
        tags: ['business', 'shopfront'],
      });

      cairoSoundscape.playStampThud();

      set({
        piasters: state.piasters - check.cost,
        shopfront: {
          ...state.shopfront,
          owned: true,
          stockUnits: 5,
        },
        flags: nextFlags,
        events: nextEvents,
        statusNotice: {
          id: noticeSeq++,
          text: t.notices.shopLeased,
          tone: 'success',
        },
      });
      return true;
    },

    buyShopStock: (units) => {
      const state = get();
      if (!state.shopfrontOpen || state.location !== 'street') return false;
      const t = strings[state.language];
      const check = evaluateShopStockPurchase({
        owned: state.shopfront.owned,
        piasters: state.piasters,
        units,
      });
      if (!check.allowed) {
        if (check.reason === 'insufficient_funds') {
          set({
            statusNotice: {
              id: noticeSeq++,
              text: t.notices.insufficientFunds,
              tone: 'warning',
            },
          });
        }
        return false;
      }

      set({
        piasters: state.piasters - check.cost,
        shopfront: {
          ...state.shopfront,
          stockUnits: state.shopfront.stockUnits + check.units,
        },
        statusNotice: {
          id: noticeSeq++,
          text: t.notices.shopRestocked,
          tone: 'success',
        },
      });
      return true;
    },

    operateNeighborhoodShop: () => {
      const state = get();
      if (!state.shopfrontOpen || state.location !== 'street') return false;
      const t = strings[state.language];
      const res = runShopfrontTradeDay({
        shop: state.shopfront,
        day: state.day,
      });
      if (!res.allowed) return false;

      const earnedText = formatPiasters(res.revenuePiasters, state.language);
      const nextEvents = recordWorldEvent(state.events, {
        id: `evt_shop_trade_${state.day}_${eventSeq++}`,
        type: 'shopfront_trade_day',
        day: state.day,
        timeSlot: state.timeSlot,
        location: 'street',
        actors: ['player'],
        witnesses: ['player'],
        tags: ['business', 'shopfront'],
      });

      cairoSoundscape.playStampThud();

      set({
        piasters: state.piasters + res.revenuePiasters,
        energy: Math.max(10, state.energy - SHOPFRONT_ENERGY_COST),
        shopfront: res.nextState,
        events: nextEvents,
        statusNotice: {
          id: noticeSeq++,
          text: `${t.notices.shopTradePrefix} +${earnedText}`,
          tone: 'success',
        },
      });
      return true;
    },

    openSaves: () =>
      set({
        savesOpen: true,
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
        savesOpen: false,
        newspaperOpen: false,
        officeOpen: false,
        shopOpen: false,
        shopfrontOpen: false,
        activeDialogue: null,
        furnishMode: false,
      }),

    closeSettings: () => set({ settingsOpen: false }),

    updateByokSettings: (next) => {
      saveByokSettings(next);
      set({ byokSettings: next });
    },

    applyForJob: (jobId) => {
      const state = get();
      const job = starterJobsCatalog.find((j) => j.id === jobId);
      if (!job || state.activeJobId === job.id) return;

      const nextFlags = applyJobFlags(state.flags, starterJobsCatalog, job);
      const t = strings[state.language];

      const nextEvents = recordWorldEvent(state.events, {
        id: `evt_job_${job.id}_${eventSeq++}`,
        type: 'job_hired',
        day: state.day,
        timeSlot: state.timeSlot,
        location: state.location,
        actors: ['player'],
        witnesses: ['player'],
        tags: ['career', job.id],
      });

      set({
        activeJobId: job.id,
        jobHiredDay: state.day,
        flags: nextFlags,
        events: nextEvents,
        statusNotice: {
          id: noticeSeq++,
          text: `${t.notices.hiredPrefix} ${job.title[state.language]}`,
          tone: 'success',
        },
      });
    },

    payRent: () => {
      const state = get();
      const res = payWeeklyRent({
        piasters: state.piasters,
        rentAmountPiasters: state.rentAmountPiasters,
        nextRentDay: state.nextRentDay,
        flags: state.flags,
      });
      const t = strings[state.language];
      if (!res.paid) {
        set({
          statusNotice: {
            id: noticeSeq++,
            text: t.newspaper.rentInsufficient,
            tone: 'warning',
          },
        });
        return false;
      }

      set({
        piasters: res.piasters,
        nextRentDay: res.nextRentDay,
        rentOverdue: res.rentOverdue,
        flags: res.flags,
        statusNotice: {
          id: noticeSeq++,
          text: t.notices.rentPaid,
          tone: 'success',
        },
      });
      return true;
    },

    talkToAmmHassan: () => {
      get().talkToNpc('amm_hassan');
    },

    talkToNpc: (speakerId) => {
      const state = get();
      const pool = npcDialoguePools[speakerId];
      if (!pool) return;

      activeInkRunner = null;
      activeStorylet = null;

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
        activeInkRunner = step.done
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
            text: { ar: step.text, en: step.text },
            layer: 'ink',
            sceneId: resolution.sceneId,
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

      if (resolution.layer === 'storylet') {
        const st = resolution.storylet;
        activeStorylet = st;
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
            text: st.opening,
            layer: 'storylet',
            sceneId: st.id,
            choices: st.choices.map((c, idx) => ({
              id: c.id,
              index: idx,
              label: c.label,
            })),
            canContinue: false,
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
        activeDialogue: {
          lineId: picked.id,
          speakerId: picked.speaker,
          expression: picked.expression,
          text: picked.text,
          layer: 'pool',
          realizedByByok: false,
        },
      });

      maybeEnhanceWithByok(
        picked.id,
        picked.speaker,
        picked.text[state.language],
        picked.expression
      );
    },

    selectDialogueChoice: (choiceIndex) => {
      const state = get();
      if (!state.activeDialogue) return;

      if (state.activeDialogue.layer === 'ink' && activeInkRunner) {
        const { sceneId, runner } = activeInkRunner;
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
          activeInkRunner = null;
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
            text: { ar: step.text, en: step.text },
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

      if (state.activeDialogue.layer === 'storylet' && activeStorylet) {
        const st = activeStorylet;
        const choice = st.choices[choiceIndex];
        if (!choice) return;
        activeStorylet = null;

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
            text: choice.reply,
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
        activeInkRunner &&
        state.activeDialogue.canContinue
      ) {
        const { sceneId, runner } = activeInkRunner;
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
          activeInkRunner = null;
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
            text: { ar: step.text, en: step.text },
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
          text: picked.text,
          layer: 'pool',
          realizedByByok: false,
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
      activeInkRunner = null;
      activeStorylet = null;
      set({ activeDialogue: null });
    },

    toggleFurnishMode: () =>
      set((state) => {
        if (state.location !== 'apartment' || isWorldInputLocked(state)) {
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
      set({ statusNotice: { id: noticeSeq++, text, tone } }),

    clearNotice: () => set({ statusNotice: null }),

    getSimulationSnapshot: () => extractSimulationState(get()),

    restoreSimulationState: (snapshot) => {
      activeInkRunner = null;
      activeStorylet = null;
      set({
        language: snapshot.language,
        visualMode: snapshot.visualMode,
        currentResidenceId: snapshot.currentResidenceId ?? 'effendiya_apt',
        location: snapshot.location,
        playerPosition: { ...SPAWN_POSITIONS[snapshot.location] },
        nearbyInteractableId: null,
        day: snapshot.day,
        timeSlot: snapshot.timeSlot,
        energy: snapshot.energy,
        piasters: snapshot.piasters,
        rentAmountPiasters: snapshot.rentAmountPiasters,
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
        shopfront: snapshot.shopfront
          ? { ...snapshot.shopfront }
          : { ...DEFAULT_SHOPFRONT_STATE },
        activeDialogue: null,
        newspaperOpen: false,
        officeOpen: false,
        shopOpen: false,
        shopfrontOpen: false,
        savesOpen: false,
        settingsOpen: false,
        furnishMode: false,
        selectedFurnitureId: null,
      });
    },
  };
});
