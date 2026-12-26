import {
  getActiveContentRegistry,
  getAllWayfindingPlaces,
  getJobOfficePlace,
  getLocationDef,
  getWayfindingPlace,
  getWayfindingReplies,
} from './contentRegistry';
import type { DistrictId } from './propertyMarket';
import type { BilingualText, Language, LocationId, NpcId } from './types';

/**
 * D-13: Symmetric Knowledge Fog-of-War & Context-Inferred Wayfinding
 *
 * Player and NPCs share the exact same KnowledgeEntry ledger:
 * - Neither side magically knows names, jobs, residences, or places until
 *   learned via introduction, observation, newspaper, or asking someone.
 * - Locations progress epistemically:
 *   unknown -> heard_clue -> knows_transit -> knows_local_direction -> visited
 * - Zero hardcoded Day-1 street clues and NEVER asks directions to the
 *   player's current location!
 */

export type KnowledgeFactKind =
  | 'name'
  | 'occupation'
  | 'residence'
  | 'rumor'
  | 'place';

export type PlaceEpistemicStage =
  | 'unknown'
  | 'heard_clue'
  | 'knows_transit'
  | 'knows_local_direction'
  | 'visited';

export type KnowledgeSource =
  | 'introduced'
  | 'witnessed'
  | 'told_by_npc'
  | 'newspaper'
  | 'overheard'
  | 'visited';

export interface KnowledgeEntry {
  knowerId: string;
  subjectId: string;
  factKind: KnowledgeFactKind;
  value: string;
  source: KnowledgeSource;
  learnedDay: number;
}

/** Open registry-backed wayfinding place ID (validated via ContentRegistry). */
export type WayfindingPlaceId = string;

export interface WayfindingPlaceDefinition {
  id: WayfindingPlaceId;
  districtId: DistrictId | string;
  name: BilingualText;
  streetClue: BilingualText;
  transitDirections: BilingualText;
  localDirections: BilingualText;
}

const PLACE_STAGE_ORDER: Record<PlaceEpistemicStage, number> = {
  unknown: 0,
  heard_clue: 1,
  knows_transit: 2,
  knows_local_direction: 3,
  visited: 4,
};

export function comparePlaceStage(
  a: PlaceEpistemicStage,
  b: PlaceEpistemicStage
): number {
  return PLACE_STAGE_ORDER[a] - PLACE_STAGE_ORDER[b];
}

export function isPlaceStageAtLeast(
  current: PlaceEpistemicStage,
  minimum: PlaceEpistemicStage
): boolean {
  return PLACE_STAGE_ORDER[current] >= PLACE_STAGE_ORDER[minimum];
}

export function getJobOfficePlaceId(
  jobId: string | null
): WayfindingPlaceId | null {
  return getJobOfficePlace(jobId);
}

/**
 * Clean, zero-hardcoding initial knowledge ledger:
 * Player ONLY knows their actual starting residence exterior and interior as visited.
 * Other districts, offices, and famous venues are discovered organically through
 * the newspaper, job appointments, rumors, or asking Cairo locals.
 */
export function createInitialKnowledgeLedger(
  startingExterior: LocationId = 'hara_alley',
  startingInterior: LocationId = 'hara_room'
): KnowledgeEntry[] {
  const entries: KnowledgeEntry[] = [
    {
      knowerId: 'player',
      subjectId: startingExterior,
      factKind: 'place',
      value: 'visited',
      source: 'visited',
      learnedDay: 1,
    },
  ];
  if (startingInterior && startingInterior !== startingExterior) {
    entries.push({
      knowerId: 'player',
      subjectId: startingInterior,
      factKind: 'place',
      value: 'visited',
      source: 'visited',
      learnedDay: 1,
    });
  }
  return entries;
}

export function recordKnowledge(
  ledger: readonly KnowledgeEntry[],
  entry: KnowledgeEntry
): KnowledgeEntry[] {
  const idx = ledger.findIndex(
    (k) =>
      k.knowerId === entry.knowerId &&
      k.subjectId === entry.subjectId &&
      k.factKind === entry.factKind
  );

  if (idx === -1) {
    return [...ledger, entry];
  }

  const existing = ledger[idx];
  if (entry.factKind === 'place') {
    const prevStage = existing.value as PlaceEpistemicStage;
    const nextStage = entry.value as PlaceEpistemicStage;
    if (comparePlaceStage(nextStage, prevStage) <= 0) {
      return [...ledger];
    }
  }

  const next = [...ledger];
  next[idx] = entry;
  return next;
}

export function getKnownFact(
  ledger: readonly KnowledgeEntry[],
  knowerId: string,
  subjectId: string,
  factKind: KnowledgeFactKind
): KnowledgeEntry | undefined {
  return ledger.find(
    (k) =>
      k.knowerId === knowerId &&
      k.subjectId === subjectId &&
      k.factKind === factKind
  );
}

export function knowsFact(
  ledger: readonly KnowledgeEntry[],
  knowerId: string,
  subjectId: string,
  factKind: KnowledgeFactKind,
  expectedValue?: string
): boolean {
  const found = getKnownFact(ledger, knowerId, subjectId, factKind);
  if (!found) return false;
  if (expectedValue === undefined) return true;
  return found.value === expectedValue;
}

export function getPlaceStage(
  ledger: readonly KnowledgeEntry[],
  knowerId: string,
  placeId: string
): PlaceEpistemicStage {
  const found = getKnownFact(ledger, knowerId, placeId, 'place');
  if (!found) return 'unknown';
  return found.value as PlaceEpistemicStage;
}

export function advancePlaceStage(
  ledger: readonly KnowledgeEntry[],
  knowerId: string,
  placeId: string,
  stage: PlaceEpistemicStage,
  source: KnowledgeSource,
  day: number
): KnowledgeEntry[] {
  return recordKnowledge(ledger, {
    knowerId,
    subjectId: placeId,
    factKind: 'place',
    value: stage,
    source,
    learnedDay: day,
  });
}

export interface WayfindingInquiryContext {
  currentLocation?: LocationId;
  activeJobId?: string | null;
  extraIntentPlaceIds?: readonly WayfindingPlaceId[];
}

function isPlaceMatchingCurrentLocation(
  place: WayfindingPlaceDefinition,
  currentLocation?: LocationId
): boolean {
  if (!currentLocation) return false;
  if (place.id === currentLocation) return true;
  const locDef = getLocationDef(currentLocation);
  if (locDef?.exitLocationId && place.id === locDef.exitLocationId) return true;
  // Match office interiors (e.g. venue_office_archives <-> office_archives)
  if (currentLocation === `venue_${place.id}`) return true;
  return false;
}

/**
 * Context-Inferred Wayfinding:
 * Derives genuine places the player needs directions to based on active context
 * (newly appointed job office, newspaper clues, discovered-but-unvisited venues,
 * or unfamiliar district leads) while STRICTLY excluding the location the player
 * is currently standing in and any place already visited.
 */
export function getInquirablePlacesForPlayer(
  ledger: readonly KnowledgeEntry[],
  context?: WayfindingInquiryContext
): WayfindingPlaceDefinition[] {
  const candidateIds = new Set<string>();

  // 1. Active hired job office not yet visited
  if (context?.activeJobId) {
    const officePlaceId = getJobOfficePlaceId(context.activeJobId);
    if (officePlaceId) {
      const stage = getPlaceStage(ledger, 'player', officePlaceId);
      if (stage !== 'visited' && stage !== 'knows_local_direction') {
        candidateIds.add(officePlaceId);
      }
    }
  }

  // 2. Places explicitly heard about or knowing transit (newspaper, rumors, tips)
  for (const place of getAllWayfindingPlaces()) {
    const stage = getPlaceStage(ledger, 'player', place.id);
    if (stage === 'heard_clue' || stage === 'knows_transit') {
      candidateIds.add(place.id);
    }
  }

  // 3. Any explicit context intents (e.g. tracked property or discovered salon)
  if (context?.extraIntentPlaceIds) {
    for (const id of context.extraIntentPlaceIds) {
      const stage = getPlaceStage(ledger, 'player', id);
      if (stage !== 'visited' && stage !== 'knows_local_direction') {
        candidateIds.add(id);
      }
    }
  }

  const results: WayfindingPlaceDefinition[] = [];
  for (const placeId of candidateIds) {
    const place = getWayfindingPlace(placeId);
    if (!place) continue;
    if (isPlaceMatchingCurrentLocation(place, context?.currentLocation)) {
      continue;
    }
    const stage = getPlaceStage(ledger, 'player', place.id);
    if (stage === 'visited') continue;
    results.push(place);
  }
  return results;
}

export function resolveSpeakerDisplayName(
  speakerId: string,
  language: Language,
  ledger: readonly KnowledgeEntry[]
): string {
  const actor = getActiveContentRegistry().namedActorsById[speakerId];
  if (!actor) return speakerId;
  const knowsName = knowsFact(ledger, 'player', speakerId, 'name');
  return knowsName
    ? actor.identity.knownFullLabel[language]
    : actor.identity.observableDescriptor[language];
}

export function resolveNpcInteractLabel(
  npcId: NpcId,
  language: Language,
  ledger: readonly KnowledgeEntry[]
): string {
  const actor = getActiveContentRegistry().namedActorsById[npcId];
  if (!actor) return npcId;
  const knowsName = knowsFact(ledger, 'player', npcId, 'name');
  if (knowsName) {
    if (actor.identity.interactPromptKnown) {
      return actor.identity.interactPromptKnown[language];
    }
    const label = actor.formalName?.[language] ?? actor.identity.knownFullLabel[language];
    return language === 'ar' ? `كلم ${label}` : `Talk to ${label}`;
  }
  if (actor.identity.interactPromptUnknown) {
    return actor.identity.interactPromptUnknown[language];
  }
  const desc = actor.identity.observableDescriptor[language];
  return language === 'ar' ? `كلم ${desc}` : `Talk to ${desc}`;
}

export type DirectionInquiryOutcome =
  | 'learned_transit'
  | 'learned_local_direction'
  | 'already_visited'
  | 'does_not_know';

export interface DirectionInquiryResult {
  outcome: DirectionInquiryOutcome;
  newStage: PlaceEpistemicStage;
  reply: BilingualText;
  nextLedger: KnowledgeEntry[];
}

function formatVisitedReply(placeName: BilingualText): BilingualText {
  const tpl = getWayfindingReplies().alreadyVisited;
  return {
    ar: tpl.ar.replace('{{place}}', placeName.ar),
    en: tpl.en.replace('{{place}}', placeName.en),
  };
}

export function askNpcAboutPlace(params: {
  ledger: readonly KnowledgeEntry[];
  npcId: NpcId;
  placeId: WayfindingPlaceId;
  day: number;
}): DirectionInquiryResult {
  const { ledger, npcId, placeId, day } = params;
  const actor = getActiveContentRegistry().namedActorsById[npcId];
  const place = getWayfindingPlace(placeId);
  const replies = getWayfindingReplies();
  const currentStage = getPlaceStage(ledger, 'player', placeId);

  if (!actor || !place) {
    return {
      outcome: 'does_not_know',
      newStage: currentStage,
      reply: replies.npcDoesNotKnowTransit,
      nextLedger: [...ledger],
    };
  }

  if (currentStage === 'visited') {
    return {
      outcome: 'already_visited',
      newStage: 'visited',
      reply: formatVisitedReply(place.name),
      nextLedger: [...ledger],
    };
  }

  const npcKnowsLocal = actor.knowledgeProfile.knownLocalPlaces.includes(placeId);
  const npcKnowsTransit =
    actor.knowledgeProfile.knownTransitPlaces.includes(placeId) || npcKnowsLocal;

  if (currentStage === 'unknown' || currentStage === 'heard_clue') {
    if (npcKnowsTransit) {
      const nextLedger = advancePlaceStage(
        ledger,
        'player',
        placeId,
        'knows_transit',
        'told_by_npc',
        day
      );
      return {
        outcome: 'learned_transit',
        newStage: 'knows_transit',
        reply: place.transitDirections,
        nextLedger,
      };
    }

    return {
      outcome: 'does_not_know',
      newStage: currentStage,
      reply: replies.npcDoesNotKnowTransit,
      nextLedger: [...ledger],
    };
  }

  if (currentStage === 'knows_transit') {
    if (npcKnowsLocal) {
      const nextLedger = advancePlaceStage(
        ledger,
        'player',
        placeId,
        'knows_local_direction',
        'told_by_npc',
        day
      );
      return {
        outcome: 'learned_local_direction',
        newStage: 'knows_local_direction',
        reply: place.localDirections,
        nextLedger,
      };
    }

    return {
      outcome: 'does_not_know',
      newStage: currentStage,
      reply: replies.npcKnowsTransitOnly,
      nextLedger: [...ledger],
    };
  }

  return {
    outcome: 'learned_local_direction',
    newStage: 'knows_local_direction',
    reply: place.localDirections,
    nextLedger: [...ledger],
  };
}

export interface ActorWayfindingProfile {
  knownTransitPlaces: readonly WayfindingPlaceId[];
  knownLocalPlaces: readonly WayfindingPlaceId[];
}

export function askActorAboutPlace(params: {
  ledger: readonly KnowledgeEntry[];
  profile: ActorWayfindingProfile;
  placeId: WayfindingPlaceId;
  day: number;
}): DirectionInquiryResult {
  const { ledger, profile, placeId, day } = params;
  const place = getWayfindingPlace(placeId);
  const replies = getWayfindingReplies();
  const currentStage = getPlaceStage(ledger, 'player', placeId);

  if (!place) {
    return {
      outcome: 'does_not_know',
      newStage: currentStage,
      reply: replies.actorDoesNotKnowTransit,
      nextLedger: [...ledger],
    };
  }

  if (currentStage === 'visited') {
    return {
      outcome: 'already_visited',
      newStage: 'visited',
      reply: formatVisitedReply(place.name),
      nextLedger: [...ledger],
    };
  }

  const actorKnowsLocal = profile.knownLocalPlaces.includes(placeId);
  const actorKnowsTransit =
    profile.knownTransitPlaces.includes(placeId) || actorKnowsLocal;

  if (currentStage === 'unknown' || currentStage === 'heard_clue') {
    if (actorKnowsTransit) {
      return {
        outcome: 'learned_transit',
        newStage: 'knows_transit',
        reply: place.transitDirections,
        nextLedger: advancePlaceStage(
          ledger,
          'player',
          placeId,
          'knows_transit',
          'told_by_npc',
          day
        ),
      };
    }
    return {
      outcome: 'does_not_know',
      newStage: currentStage,
      reply: replies.actorDoesNotKnowTransit,
      nextLedger: [...ledger],
    };
  }

  if (currentStage === 'knows_transit') {
    if (actorKnowsLocal) {
      return {
        outcome: 'learned_local_direction',
        newStage: 'knows_local_direction',
        reply: place.localDirections,
        nextLedger: advancePlaceStage(
          ledger,
          'player',
          placeId,
          'knows_local_direction',
          'told_by_npc',
          day
        ),
      };
    }
    return {
      outcome: 'does_not_know',
      newStage: currentStage,
      reply: replies.actorKnowsTransitOnly,
      nextLedger: [...ledger],
    };
  }

  return {
    outcome: 'learned_local_direction',
    newStage: 'knows_local_direction',
    reply: place.localDirections,
    nextLedger: [...ledger],
  };
}
