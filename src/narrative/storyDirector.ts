import arrivalArInk from '../../story/ar/arrival_amm_hassan.ink?raw';
import arrivalHaraArInk from '../../story/ar/arrival_hara_abdo.ink?raw';
import meetNadiaArInk from '../../story/ar/meet_nadia_tram.ink?raw';
import arrivalEnInk from '../../story/en/arrival_amm_hassan.ink?raw';
import arrivalHaraEnInk from '../../story/en/arrival_hara_abdo.ink?raw';
import meetNadiaEnInk from '../../story/en/meet_nadia_tram.ink?raw';
import type {
  CharacterBelief,
  Language,
  LocationId,
  TimeSlot,
} from '../sim/types';
import { InkSceneRunner } from './inkRunner';
import type {
  DialoguePool,
  DialoguePoolEntry,
  Storylet,
  StoryletCatalog,
} from './schema';
import { selectStorylet } from './storylets';
import { selectDialogueLine } from './utilityPool';

export interface InkSceneDescriptor {
  id: string;
  speakerId: string;
  locations: readonly LocationId[];
  excludesFlags: readonly string[];
  sources: Record<Language, string>;
}

export const AUTHORED_INK_SCENES: readonly InkSceneDescriptor[] = [
  {
    id: 'arrival_hara_abdo',
    speakerId: 'moallem_abdo',
    locations: ['hara_alley'],
    excludesFlags: ['met_moallem_abdo'],
    sources: {
      ar: arrivalHaraArInk,
      en: arrivalHaraEnInk,
    },
  },
  {
    id: 'arrival_amm_hassan',
    speakerId: 'amm_hassan',
    locations: ['street'],
    excludesFlags: ['met_amm_hassan_intro'],
    sources: {
      ar: arrivalArInk,
      en: arrivalEnInk,
    },
  },
  {
    id: 'meet_nadia_tram',
    speakerId: 'nadia',
    locations: ['street', 'staircase'],
    excludesFlags: ['met_nadia'],
    sources: {
      ar: meetNadiaArInk,
      en: meetNadiaEnInk,
    },
  },
] as const;

export interface DirectorContext {
  speakerId: string;
  language: Language;
  location: LocationId;
  timeSlot: TimeSlot;
  day: number;
  mood: string;
  flags: string[];
  beliefs: CharacterBelief[];
  seenLineIds: string[];
  completedInkScenes: string[];
  completedStoryletIds: string[];
  seed: number;
  storyletCatalog: StoryletCatalog;
  pool: DialoguePool;
}

export type DirectorResolution =
  | {
      layer: 'ink';
      sceneId: string;
      runner: InkSceneRunner;
    }
  | {
      layer: 'storylet';
      storylet: Storylet;
    }
  | {
      layer: 'pool';
      entry: DialoguePoolEntry;
    }
  | null;

/**
 * Three-Layer Hybrid Story Director:
 *   Layer A — Authored Ink scenes (highest priority)
 *   Layer B — Conditional JSON Storylets (belief/flag-driven)
 *   Layer C — Utility-Scored Local Pool (infinite offline banter fallback)
 */
export function resolveConversationLayer(
  ctx: DirectorContext
): DirectorResolution {
  // Layer A: Authored Ink scene
  const eligibleInk = AUTHORED_INK_SCENES.find((scene) => {
    if (scene.speakerId !== ctx.speakerId) return false;
    if (!scene.locations.includes(ctx.location)) return false;
    if (ctx.completedInkScenes.includes(scene.id)) return false;
    for (const flag of scene.excludesFlags) {
      if (ctx.flags.includes(flag)) return false;
    }
    return true;
  });

  if (eligibleInk) {
    return {
      layer: 'ink',
      sceneId: eligibleInk.id,
      runner: new InkSceneRunner(
        eligibleInk.sources[ctx.language],
        eligibleInk.speakerId
      ),
    };
  }

  // Layer B: Conditional Storylet
  const storylet = selectStorylet(ctx.storyletCatalog, {
    speakerId: ctx.speakerId,
    location: ctx.location,
    timeSlot: ctx.timeSlot,
    day: ctx.day,
    flags: ctx.flags,
    beliefs: ctx.beliefs,
    completedStoryletIds: ctx.completedStoryletIds,
  });

  if (storylet) {
    return {
      layer: 'storylet',
      storylet,
    };
  }

  // Layer C: Utility-Scored Local Pool
  const entry = selectDialogueLine(ctx.pool, {
    location: ctx.location,
    timeSlot: ctx.timeSlot,
    day: ctx.day,
    mood: ctx.mood,
    flags: ctx.flags,
    seenLineIds: ctx.seenLineIds,
    seed: ctx.seed,
  });

  if (entry) {
    return {
      layer: 'pool',
      entry,
    };
  }

  return null;
}
