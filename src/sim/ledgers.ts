import type {
  CharacterBelief,
  NarrativeEffect,
  RelationshipRecord,
  WorldEvent,
} from './types';

const MAX_WORLD_EVENTS = 100;

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

export function recordWorldEvent(
  events: readonly WorldEvent[],
  event: WorldEvent
): WorldEvent[] {
  const next = [...events, event];
  if (next.length > MAX_WORLD_EVENTS) {
    return next.slice(next.length - MAX_WORLD_EVENTS);
  }
  return next;
}

export function recordBelief(
  beliefs: readonly CharacterBelief[],
  belief: CharacterBelief
): CharacterBelief[] {
  const idx = beliefs.findIndex(
    (b) =>
      b.observerId === belief.observerId && b.proposition === belief.proposition
  );
  if (idx === -1) {
    return [...beliefs, belief];
  }
  const next = [...beliefs];
  next[idx] = belief;
  return next;
}

export function hasBelief(
  beliefs: readonly CharacterBelief[],
  observerId: string,
  proposition: string,
  expectedValue?: string | boolean | number
): boolean {
  const found = beliefs.find(
    (b) => b.observerId === observerId && b.proposition === proposition
  );
  if (!found) return false;
  if (expectedValue === undefined) return true;
  return found.value === expectedValue;
}

export function getBeliefsForObserver(
  beliefs: readonly CharacterBelief[],
  observerId: string
): CharacterBelief[] {
  return beliefs.filter((b) => b.observerId === observerId);
}

export function getRelationship(
  relationships: readonly RelationshipRecord[],
  fromId: string,
  toId: string
): RelationshipRecord {
  const found = relationships.find(
    (r) => r.fromId === fromId && r.toId === toId
  );
  if (found) return found;
  return {
    fromId,
    toId,
    familiarity: 0,
    affection: 0,
    trust: 0,
    respect: 0,
    tags: [],
  };
}

export interface AdjustRelationshipInput {
  fromId: string;
  toId: string;
  familiarityDelta?: number;
  affectionDelta?: number;
  trustDelta?: number;
  respectDelta?: number;
  addTag?: string;
}

export function adjustRelationship(
  relationships: readonly RelationshipRecord[],
  input: AdjustRelationshipInput
): RelationshipRecord[] {
  const existing = getRelationship(relationships, input.fromId, input.toId);
  const nextTags =
    input.addTag && !existing.tags.includes(input.addTag)
      ? [...existing.tags, input.addTag]
      : existing.tags;

  const updated: RelationshipRecord = {
    fromId: input.fromId,
    toId: input.toId,
    familiarity: clamp(
      existing.familiarity + (input.familiarityDelta ?? 0),
      0,
      100
    ),
    affection: clamp(existing.affection + (input.affectionDelta ?? 0), -100, 100),
    trust: clamp(existing.trust + (input.trustDelta ?? 0), -100, 100),
    respect: clamp(existing.respect + (input.respectDelta ?? 0), -100, 100),
    tags: nextTags,
  };

  const idx = relationships.findIndex(
    (r) => r.fromId === input.fromId && r.toId === input.toId
  );
  if (idx === -1) {
    return [...relationships, updated];
  }
  const next = [...relationships];
  next[idx] = updated;
  return next;
}

export interface LedgerMutationSlice {
  day: number;
  energy: number;
  piasters: number;
  flags: string[];
  beliefs: CharacterBelief[];
  relationships: RelationshipRecord[];
}

/**
 * Single canonical applier for narrative effects emitted by Layer A (Ink)
 * or Layer B (Storylets). Narrative scripts never mutate simulation state directly.
 */
export function applyNarrativeEffects(
  slice: LedgerMutationSlice,
  effects: readonly NarrativeEffect[]
): LedgerMutationSlice {
  let energy = slice.energy;
  let piasters = slice.piasters;
  let flags = [...slice.flags];
  let beliefs = [...slice.beliefs];
  let relationships = [...slice.relationships];

  for (const effect of effects) {
    switch (effect.type) {
      case 'add_flag':
        if (!flags.includes(effect.flag)) {
          flags = [...flags, effect.flag];
        }
        break;
      case 'record_belief':
        beliefs = recordBelief(beliefs, {
          observerId: effect.observerId,
          proposition: effect.proposition,
          value: effect.value,
          source: effect.source,
          confidence: clamp(effect.confidence ?? 0.95, 0, 1),
          observedDay: slice.day,
        });
        break;
      case 'adjust_relationship':
        relationships = adjustRelationship(relationships, {
          fromId: effect.fromId,
          toId: effect.toId,
          familiarityDelta: effect.familiarityDelta,
          affectionDelta: effect.affectionDelta,
          trustDelta: effect.trustDelta,
          respectDelta: effect.respectDelta,
          addTag: effect.addTag,
        });
        break;
      case 'adjust_energy':
        energy = clamp(energy + effect.delta, 10, 100);
        break;
      case 'adjust_piasters':
        piasters = Math.max(0, piasters + effect.delta);
        break;
    }
  }

  return {
    day: slice.day,
    energy,
    piasters,
    flags,
    beliefs,
    relationships,
  };
}
