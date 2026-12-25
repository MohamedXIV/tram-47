import { z } from 'zod';
import { OpeningClauseSchema } from '../narrative/dialogueComposer';
import {
  applyContentModPatches,
  InteractableDefinitionSchema,
  LocationDefinitionSchema,
  NamedActorRecordSchema,
  resetContentRegistry,
  type ContentModPatch,
  type ContentRegistry,
  type NamedActorRecord,
} from './contentRegistry';
import { AmbientRumorDefSchema } from './rumors';
import type { InteractableDefinition, LocationDefinition } from './types';

export const CREATION_STUDIO_STORAGE_KEY = 'tram47_creation_studio_pack_v1';

export const CreationStudioPackSchema = z.object({
  schemaVersion: z.literal('1.0').default('1.0'),
  modId: z.string().min(1).default('creation_studio_pack'),
  title: z.string().min(1).default('1947 Cairo Studio Pack'),
  updatedAt: z.string().optional(),
  namedActors: z.array(NamedActorRecordSchema).default([]),
  locations: z.array(LocationDefinitionSchema).default([]),
  interactables: z.array(InteractableDefinitionSchema).default([]),
  openings: z.array(OpeningClauseSchema).default([]),
  ambientRumors: z.array(AmbientRumorDefSchema).default([]),
});

export type CreationStudioPack = z.infer<typeof CreationStudioPackSchema>;
export type StudioOpeningClause = z.infer<typeof OpeningClauseSchema>;
export type StudioAmbientRumor = z.infer<typeof AmbientRumorDefSchema>;

export function createEmptyStudioPack(): CreationStudioPack {
  return {
    schemaVersion: '1.0',
    modId: 'creation_studio_pack',
    title: '1947 Cairo Studio Pack',
    namedActors: [],
    locations: [],
    interactables: [],
    openings: [],
    ambientRumors: [],
  };
}

export function isStudioPackEmpty(pack: CreationStudioPack): boolean {
  return (
    pack.namedActors.length === 0 &&
    pack.locations.length === 0 &&
    pack.interactables.length === 0 &&
    pack.openings.length === 0 &&
    pack.ambientRumors.length === 0
  );
}

function upsertById<T extends { id: string }>(list: readonly T[], item: T): T[] {
  const idx = list.findIndex((entry) => entry.id === item.id);
  if (idx === -1) return [...list, item];
  const next = [...list];
  next[idx] = item;
  return next;
}

export function upsertStudioActor(
  pack: CreationStudioPack,
  actor: NamedActorRecord
): CreationStudioPack {
  const parsed = NamedActorRecordSchema.parse(actor);
  return {
    ...pack,
    updatedAt: new Date().toISOString(),
    namedActors: upsertById(pack.namedActors, parsed),
  };
}

export function removeStudioActor(
  pack: CreationStudioPack,
  actorId: string
): CreationStudioPack {
  return {
    ...pack,
    updatedAt: new Date().toISOString(),
    namedActors: pack.namedActors.filter((a) => a.id !== actorId),
  };
}

export function upsertStudioLocation(
  pack: CreationStudioPack,
  location: LocationDefinition
): CreationStudioPack {
  const parsed = LocationDefinitionSchema.parse(location);
  return {
    ...pack,
    updatedAt: new Date().toISOString(),
    locations: upsertById(pack.locations, parsed),
  };
}

export function removeStudioLocation(
  pack: CreationStudioPack,
  locationId: string
): CreationStudioPack {
  return {
    ...pack,
    updatedAt: new Date().toISOString(),
    locations: pack.locations.filter((l) => l.id !== locationId),
  };
}

export function upsertStudioInteractable(
  pack: CreationStudioPack,
  interactable: InteractableDefinition
): CreationStudioPack {
  const parsed = InteractableDefinitionSchema.parse(interactable);
  return {
    ...pack,
    updatedAt: new Date().toISOString(),
    interactables: upsertById(pack.interactables, parsed),
  };
}

export function removeStudioInteractable(
  pack: CreationStudioPack,
  interactableId: string
): CreationStudioPack {
  return {
    ...pack,
    updatedAt: new Date().toISOString(),
    interactables: pack.interactables.filter((i) => i.id !== interactableId),
  };
}

export function upsertStudioOpeningClause(
  pack: CreationStudioPack,
  clause: StudioOpeningClause
): CreationStudioPack {
  const parsed = OpeningClauseSchema.parse(clause);
  return {
    ...pack,
    updatedAt: new Date().toISOString(),
    openings: upsertById(pack.openings, parsed),
  };
}

export function removeStudioOpeningClause(
  pack: CreationStudioPack,
  clauseId: string
): CreationStudioPack {
  return {
    ...pack,
    updatedAt: new Date().toISOString(),
    openings: pack.openings.filter((c) => c.id !== clauseId),
  };
}

export function upsertStudioRumor(
  pack: CreationStudioPack,
  rumor: StudioAmbientRumor
): CreationStudioPack {
  const parsed = AmbientRumorDefSchema.parse(rumor);
  return {
    ...pack,
    updatedAt: new Date().toISOString(),
    ambientRumors: upsertById(pack.ambientRumors, parsed),
  };
}

export function removeStudioRumor(
  pack: CreationStudioPack,
  rumorId: string
): CreationStudioPack {
  return {
    ...pack,
    updatedAt: new Date().toISOString(),
    ambientRumors: pack.ambientRumors.filter((r) => r.id !== rumorId),
  };
}

export function studioPackToContentModPatch(
  pack: CreationStudioPack
): ContentModPatch {
  return {
    modId: pack.modId,
    namedActors: pack.namedActors,
    locations: pack.locations,
    interactables: pack.interactables,
    composerPatch:
      pack.openings.length > 0 ? { openings: pack.openings } : undefined,
    rumorPatch:
      pack.ambientRumors.length > 0
        ? { ambientRumors: pack.ambientRumors }
        : undefined,
  };
}

export function applyStudioPackToRegistry(
  pack: CreationStudioPack
): ContentRegistry {
  if (isStudioPackEmpty(pack)) {
    return resetContentRegistry();
  }
  return applyContentModPatches([studioPackToContentModPatch(pack)]);
}

export function serializeStudioPackJson(pack: CreationStudioPack): string {
  return JSON.stringify(pack, null, 2);
}

export function parseStudioPackJson(
  rawJson: string
): { ok: true; pack: CreationStudioPack } | { ok: false; error: string } {
  try {
    const parsedJson: unknown = JSON.parse(rawJson);
    const result = CreationStudioPackSchema.safeParse(parsedJson);
    if (!result.success) {
      const issue = result.error.issues[0];
      const path = issue?.path?.join('.') || 'pack';
      return {
        ok: false,
        error: `${path}: ${issue?.message ?? 'Invalid Creation Studio pack format'}`,
      };
    }
    return { ok: true, pack: result.data };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Invalid JSON syntax',
    };
  }
}

export function loadStoredStudioPack(): CreationStudioPack {
  if (typeof globalThis.localStorage === 'undefined') {
    return createEmptyStudioPack();
  }
  try {
    const raw = globalThis.localStorage.getItem(CREATION_STUDIO_STORAGE_KEY);
    if (!raw) return createEmptyStudioPack();
    const parsed = parseStudioPackJson(raw);
    return parsed.ok ? parsed.pack : createEmptyStudioPack();
  } catch {
    return createEmptyStudioPack();
  }
}

export function saveStoredStudioPack(pack: CreationStudioPack): void {
  if (typeof globalThis.localStorage === 'undefined') return;
  try {
    if (isStudioPackEmpty(pack)) {
      globalThis.localStorage.removeItem(CREATION_STUDIO_STORAGE_KEY);
    } else {
      globalThis.localStorage.setItem(
        CREATION_STUDIO_STORAGE_KEY,
        serializeStudioPackJson(pack)
      );
    }
  } catch {
    // Ignore storage quota / privacy mode errors
  }
}

export function clearStoredStudioPack(): void {
  if (typeof globalThis.localStorage === 'undefined') return;
  try {
    globalThis.localStorage.removeItem(CREATION_STUDIO_STORAGE_KEY);
  } catch {
    // Ignore storage errors
  }
}

/**
 * Built-in ready-to-load 1947 Cairo expansion pack demonstrating live
 * Bethesda-style Creation Studio extensibility (Character + Walkable Venue +
 * Street Portal + Dialogue Clause + Ambient Rumor).
 */
export const SAMPLE_STUDIO_EXPANSION_PACK: CreationStudioPack =
  CreationStudioPackSchema.parse({
    schemaVersion: '1.0',
    modId: 'groppi_soliman_pasha_1947',
    title: 'توسعة سليمان باشا وجروبي ١٩٤٧ · Soliman Pasha & Groppi 1947',
    namedActors: [
      {
        id: 'studio_npc_nadia_groppi',
        tier: 'secondary',
        formalName: { ar: 'نادية هانم فؤاد', en: 'Nadia Hanem Fouad' },
        dialogueVoice: 'literary_salon',
        romanceEligible: true,
        introSelfFlags: ['met_nadia_groppi'],
        appearance: {
          archetype: 'lady_modern',
          headVariant: 'bob_wavy_1947',
          bodyVariant: 'silk_dress_emerald',
          hatVariant: 'none',
          paletteHint: 'emerald_pearl',
        },
        identity: {
          observableDescriptor: {
            ar: 'سيدة أنيقة بفستان زمردي',
            en: 'An elegant lady in an emerald dress',
          },
          knownFullLabel: {
            ar: 'نادية هانم فؤاد — صالون سليمان باشا',
            en: 'Nadia Hanem Fouad — Soliman Pasha Salon',
          },
          roleLabel: {
            ar: 'ناقدة موسيقية وراعية صالون',
            en: 'Music Critic & Salon Patron',
          },
        },
        knowledgeProfile: {
          homeDistrict: 'zamalek',
          workDistrict: 'downtown',
          familiarDistricts: ['downtown', 'zamalek', 'garden_city'],
          knownTransitPlaces: ['soliman_pasha', 'opera_square'],
          knownLocalPlaces: ['groppi_terrace', 'soliman_atelier'],
        },
        schedule: {
          morning: {
            location: 'street',
            position: { x: 3.4, z: -0.7 },
            interactionRadius: 2.1,
            activity: 'strolling_downtown',
          },
          commute: {
            location: 'street',
            position: { x: 3.4, z: -0.7 },
            interactionRadius: 2.1,
            activity: 'waiting_for_tram',
          },
          work: {
            location: 'street',
            position: { x: 3.4, z: -0.7 },
            interactionRadius: 2.1,
            activity: 'visiting_atelier',
          },
          evening: {
            location: 'street',
            position: { x: 3.4, z: -0.7 },
            interactionRadius: 2.1,
            activity: 'evening_promenade',
          },
          night: {
            location: 'street',
            position: { x: 3.4, z: -0.7 },
            interactionRadius: 2.1,
            activity: 'leaving_opera',
          },
        },
      },
    ],
    locations: [
      {
        id: 'venue_soliman_atelier',
        name: {
          ar: 'أتيليه سليمان باشا للأناقة',
          en: 'Soliman Pasha Atelier',
        },
        isExterior: false,
        canFurnish: false,
        spawnPosition: { x: 0, z: -2.0 },
        returnPositions: {
          '*': { x: 0, z: -2.0 },
        },
        venueProfile: {
          kind: 'tailor',
          hostName: { ar: 'مسيو أندريه', en: 'Monsieur André' },
          hostVariant: 'abdo',
          wallTone: '#e8dcc8',
          accentTone: '#7e3038',
        },
      },
    ],
    interactables: [
      {
        id: 'door_to_soliman_atelier',
        location: 'street',
        kind: 'door',
        position: { x: 7.4, z: -2.6 },
        interactionRadius: 1.9,
        supportedChannels: ['in_person'],
        action: {
          type: 'portal',
          targetLocation: 'venue_soliman_atelier',
        },
        iconKey: 'store',
        label: {
          ar: 'ادخل أتيليه سليمان باشا',
          en: 'Enter Soliman Pasha Atelier',
        },
      },
      {
        id: 'door_soliman_atelier_exit',
        location: 'venue_soliman_atelier',
        kind: 'door',
        position: { x: 0, z: -2.6 },
        interactionRadius: 1.8,
        supportedChannels: ['in_person'],
        action: {
          type: 'portal',
          targetLocation: 'street',
        },
        iconKey: 'footprints',
        label: {
          ar: 'اخرج إلى الشارع',
          en: 'Step out to the street',
        },
      },
      {
        id: 'counter_soliman_atelier',
        location: 'venue_soliman_atelier',
        kind: 'shop',
        position: { x: 0, z: 1.3 },
        interactionRadius: 2.2,
        supportedChannels: ['in_person'],
        action: {
          type: 'open_modal',
          modal: 'barber_salon',
          venueId: 'venue_soliman_atelier',
        },
        iconKey: 'shopping_bag',
        label: {
          ar: 'استعرض تشكيلة الأتيليه',
          en: 'Browse Atelier Collection',
        },
      },
    ],
    openings: [
      {
        id: 'studio_open_groppi_matinee',
        voices: ['literary_salon', 'any'],
        weight: 4.5,
        expression: 'smile_warm',
        text: {
          ar: 'أهلاً {{address}}، نسيم شارع سليمان باشا اليوم يليق بفنجان شاي في جروبي.',
          en: 'Good day {{address}}, the Soliman Pasha breeze today calls for afternoon tea at Groppi.',
        },
      },
    ],
    ambientRumors: [
      {
        id: 'studio_rumor_groppi_gala',
        topic: 'salon_gala',
        subjectId: 'studio_npc_nadia_groppi',
        initialHolders: ['studio_npc_nadia_groppi', 'layla_mansour'],
        heat: 82,
        tags: ['salon', 'soliman_pasha', 'groppi'],
        text: {
          ar: 'سمعت إن نادية هانم بتنظم أمسية موسيقية خاصة بعد حفلة الأوبرا في تراس جروبي الأسبوع الجاي.',
          en: 'Word is Nadia Hanem is hosting a private musical soirée on the Groppi terrace after next week’s opera.',
        },
      },
    ],
  });
