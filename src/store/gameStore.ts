import { create } from 'zustand';
import ammHassanRaw from '../../content/dialogue/pools/amm_hassan.json';
import { DialoguePoolSchema } from '../narrative/schema';
import { selectDialogueLine } from '../narrative/utilityPool';
import type {
  ActiveDialogue,
  FurnitureItem,
  Language,
  LocationId,
  TimeSlot,
  VisualMode,
} from '../sim/types';

const ammHassanPool = DialoguePoolSchema.parse(ammHassanRaw);

interface GameStoreState {
  language: Language;
  visualMode: VisualMode;
  location: LocationId;
  timeSlot: TimeSlot;
  flags: string[];
  seenLineIds: string[];
  dialogueSeed: number;
  activeDialogue: ActiveDialogue | null;
  furnishMode: boolean;
  selectedFurnitureId: FurnitureItem['id'] | null;
  furniture: FurnitureItem[];

  toggleLanguage: () => void;
  toggleVisualMode: () => void;
  setLocation: (loc: LocationId) => void;
  talkToAmmHassan: () => void;
  closeDialogue: () => void;
  toggleFurnishMode: () => void;
  selectFurniture: (id: FurnitureItem['id'] | null) => void;
  moveFurniture: (id: FurnitureItem['id'], x: number, z: number) => void;
}

export const useGameStore = create<GameStoreState>((set, get) => ({
  language: 'ar',
  visualMode: 'monochrome',
  location: 'street',
  timeSlot: 'morning',
  flags: ['unemployed'],
  seenLineIds: [],
  dialogueSeed: 47,
  activeDialogue: null,
  furnishMode: false,
  selectedFurnitureId: null,
  furniture: [
    { id: 'radio_table', x: -2.2, z: 1.6 },
    { id: 'armchair', x: 1.8, z: 1.1 },
    { id: 'rug', x: 0.0, z: 0.2 },
  ],

  toggleLanguage: () =>
    set((state) => ({ language: state.language === 'ar' ? 'en' : 'ar' })),

  toggleVisualMode: () =>
    set((state) => ({
      visualMode: state.visualMode === 'monochrome' ? 'color' : 'monochrome',
    })),

  setLocation: (loc) =>
    set((state) => {
      const nextFlags =
        loc === 'apartment' && !state.flags.includes('visited_apartment')
          ? [...state.flags, 'visited_apartment']
          : state.flags;
      return {
        location: loc,
        flags: nextFlags,
        activeDialogue: null,
        furnishMode: false,
        selectedFurnitureId: null,
      };
    }),

  talkToAmmHassan: () => {
    const state = get();
    const picked = selectDialogueLine(ammHassanPool, {
      location: 'street',
      timeSlot: state.timeSlot,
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
      },
    });
  },

  closeDialogue: () => set({ activeDialogue: null }),

  toggleFurnishMode: () =>
    set((state) => ({
      furnishMode: !state.furnishMode,
      selectedFurnitureId: !state.furnishMode ? 'armchair' : null,
    })),

  selectFurniture: (id) => set({ selectedFurnitureId: id }),

  moveFurniture: (id, x, z) =>
    set((state) => ({
      furniture: state.furniture.map((item) =>
        item.id === id ? { ...item, x, z } : item
      ),
    })),
}));
