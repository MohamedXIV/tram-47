import { create } from 'zustand';
import ammHassanRaw from '../../content/dialogue/pools/amm_hassan.json';
import strings from '../../content/i18n/strings.json';
import furnitureShopRaw from '../../content/items/furniture_shop.json';
import officeContentRaw from '../../content/jobs/office_dossiers.json';
import starterJobsRaw from '../../content/jobs/starter_jobs.json';
import newspaperRaw from '../../content/newspaper/editions.json';
import {
  DialoguePoolSchema,
  FurnitureShopCatalogSchema,
  JobCatalogSchema,
  NewspaperContentSchema,
  OfficeContentSchema,
} from '../narrative/schema';
import { selectDialogueLine } from '../narrative/utilityPool';
import { advanceTimeSlot, formatPiasters, toArabicDigits } from '../sim/clock';
import {
  applyJobFlags,
  payWeeklyRent,
  RENT_CYCLE_DAYS,
  STARTING_PIASTERS,
  WEEKLY_RENT_PIASTERS,
} from '../sim/economy';
import {
  evaluateInteractionGate,
  isWorldInputLocked,
  RETURN_TO_STREET_POSITION,
  SPAWN_POSITIONS,
} from '../sim/interactions';
import type {
  ActiveDialogue,
  FurnitureId,
  FurnitureItem,
  FurnitureShopItem,
  InteractableId,
  InteractionChannel,
  JobDefinition,
  Language,
  LocationId,
  OfficeShiftSummary,
  Point2D,
  SimulationState,
  StatusNotice,
  TimeSlot,
  VisualMode,
} from '../sim/types';

export const ammHassanPool = DialoguePoolSchema.parse(ammHassanRaw);
export const starterJobsCatalog: JobDefinition[] =
  JobCatalogSchema.parse(starterJobsRaw).jobs;
export const newspaperContent = NewspaperContentSchema.parse(newspaperRaw);
export const officeContent = OfficeContentSchema.parse(officeContentRaw);
export const furnitureShopCatalog: FurnitureShopItem[] =
  FurnitureShopCatalogSchema.parse(furnitureShopRaw).items;

let noticeSeq = 1;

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
    location: state.location,
    furniture: state.furniture.map((item) => ({ ...item })),
    language: state.language,
    visualMode: state.visualMode,
  };
}

interface GameStoreState {
  language: Language;
  visualMode: VisualMode;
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
  activeDialogue: ActiveDialogue | null;
  newspaperOpen: boolean;
  officeOpen: boolean;
  shopOpen: boolean;
  savesOpen: boolean;
  furnishMode: boolean;
  selectedFurnitureId: FurnitureId | null;
  furniture: FurnitureItem[];
  statusNotice: StatusNotice | null;

  toggleLanguage: () => void;
  toggleVisualMode: () => void;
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
  advanceTime: () => void;
  openNewspaper: () => void;
  closeNewspaper: () => void;
  openOffice: () => void;
  closeOffice: () => void;
  completeOfficeShift: (summary: OfficeShiftSummary) => void;
  openShop: () => void;
  closeShop: () => void;
  buyFurniture: (itemId: FurnitureShopItem['id']) => boolean;
  openSaves: () => void;
  closeSaves: () => void;
  applyForJob: (jobId: string) => void;
  payRent: () => boolean;
  talkToAmmHassan: () => void;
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

export const useGameStore = create<GameStoreState>((set, get) => ({
  language: 'ar',
  visualMode: 'monochrome',
  location: 'street',
  playerPosition: { ...SPAWN_POSITIONS.street },
  nearbyInteractableId: null,
  day: 1,
  timeSlot: 'morning',
  energy: 100,
  piasters: STARTING_PIASTERS,
  rentAmountPiasters: WEEKLY_RENT_PIASTERS,
  nextRentDay: RENT_CYCLE_DAYS,
  rentOverdue: false,
  activeJobId: null,
  jobHiredDay: null,
  workedDay: 0,
  shiftsCompleted: 0,
  flags: ['unemployed'],
  seenLineIds: [],
  dialogueSeed: 47,
  lastReadPaperDay: 0,
  activeDialogue: null,
  newspaperOpen: false,
  officeOpen: false,
  shopOpen: false,
  savesOpen: false,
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
      channel,
      locked,
      furniture: state.furniture,
    });

    if (!gate.allowed) {
      if (gate.reason === 'out_of_range' || gate.reason === 'wrong_location') {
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
      case 'building_door':
        get().setLocation('apartment');
        return true;

      case 'apt_exit_door':
        get().setLocation('street');
        return true;

      case 'amm_hassan':
        get().talkToAmmHassan();
        return true;

      case 'newspaper_stand':
      case 'apt_newspaper_table':
        get().openNewspaper();
        return true;

      case 'zamalek_shop':
        get().openShop();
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

      case 'apt_bed':
        get().advanceTime();
        return true;

      default:
        return false;
    }
  },

  setLocation: (loc) =>
    set((state) => {
      const nextFlags =
        loc === 'apartment' && !state.flags.includes('visited_apartment')
          ? [...state.flags, 'visited_apartment']
          : state.flags;
      const nextPos =
        loc === 'street' && state.location === 'apartment'
          ? { ...RETURN_TO_STREET_POSITION }
          : { ...SPAWN_POSITIONS[loc] };
      return {
        location: loc,
        playerPosition: nextPos,
        nearbyInteractableId: null,
        flags: nextFlags,
        activeDialogue: null,
        furnishMode: false,
        selectedFurnitureId: null,
      };
    }),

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
      notice = { id: noticeSeq++, text: t.notices.rentOverdue, tone: 'warning' };
    } else if (result.advancedDay) {
      const dayText =
        state.language === 'ar' ? toArabicDigits(result.day) : String(result.day);
      notice = {
        id: noticeSeq++,
        text: `${t.notices.newDayPrefix} ${dayText}`,
        tone: 'info',
      };
    } else if (result.completedWorkPreview) {
      notice = { id: noticeSeq++, text: t.notices.workPreview, tone: 'success' };
    }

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

  openNewspaper: () =>
    set((state) => ({
      newspaperOpen: true,
      officeOpen: false,
      shopOpen: false,
      savesOpen: false,
      activeDialogue: null,
      furnishMode: false,
      lastReadPaperDay: Math.max(state.lastReadPaperDay, state.day),
    })),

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
    set({
      officeOpen: true,
      newspaperOpen: false,
      shopOpen: false,
      savesOpen: false,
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
    const earnedText = formatPiasters(summary.totalEarnedPiasters, state.language);

    set({
      piasters: state.piasters + summary.totalEarnedPiasters,
      energy: Math.max(10, Math.min(100, state.energy + summary.energyDelta)),
      workedDay: state.day,
      shiftsCompleted: state.shiftsCompleted + 1,
      timeSlot: 'evening',
      flags: nextFlags,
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
      newspaperOpen: false,
      officeOpen: false,
      savesOpen: false,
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

    set({
      piasters: state.piasters - item.pricePiasters,
      furniture: [
        ...state.furniture,
        { id: item.id, x: item.defaultX, z: item.defaultZ },
      ],
      selectedFurnitureId: item.id,
      flags: nextFlags,
      statusNotice: {
        id: noticeSeq++,
        text: `${t.notices.boughtFurniturePrefix} ${item.name[state.language]}`,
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
      activeDialogue: null,
      furnishMode: false,
    }),

  closeSaves: () => set({ savesOpen: false }),

  applyForJob: (jobId) => {
    const state = get();
    const job = starterJobsCatalog.find((j) => j.id === jobId);
    if (!job || state.activeJobId === job.id) return;

    const nextFlags = applyJobFlags(state.flags, starterJobsCatalog, job);
    const t = strings[state.language];

    set({
      activeJobId: job.id,
      jobHiredDay: state.day,
      flags: nextFlags,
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
    const state = get();
    const picked = selectDialogueLine(ammHassanPool, {
      location: 'street',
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
      newspaperOpen: false,
      officeOpen: false,
      shopOpen: false,
      savesOpen: false,
      activeDialogue: {
        lineId: picked.id,
        speakerId: picked.speaker,
        expression: picked.expression,
        text: picked.text,
      },
    });
  },

  continueDialogue: () => {
    const state = get();
    if (!state.activeDialogue) return;
    if (state.activeDialogue.speakerId === 'amm_hassan') {
      get().talkToAmmHassan();
    }
  },

  closeDialogue: () => set({ activeDialogue: null }),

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

  restoreSimulationState: (snapshot) =>
    set({
      language: snapshot.language,
      visualMode: snapshot.visualMode,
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
      activeDialogue: null,
      newspaperOpen: false,
      officeOpen: false,
      shopOpen: false,
      savesOpen: false,
      furnishMode: false,
      selectedFurnitureId: null,
    }),
}));
