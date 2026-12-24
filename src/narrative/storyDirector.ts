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

/**
 * Phase 8 (T-32): All legacy hardcoded Ink scenes have been purged.
 * Live NPC dialogue is powered exclusively by the offline Composable Dialogue Engine.
 */
export const AUTHORED_INK_SCENES: readonly InkSceneDescriptor[] = [] as const;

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
 * Legacy fallback director kept only for compatibility tests; runtime NPC
 * conversations now run directly through the Composable Dialogue Engine.
 */
export function resolveConversationLayer(
  ctx: DirectorContext
): DirectorResolution {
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
