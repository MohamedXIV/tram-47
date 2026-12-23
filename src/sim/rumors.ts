import { z } from 'zod';
import { BilingualTextSchema } from '../narrative/schema';
import type { BilingualText, NpcId, TimeSlot } from './types';

/**
 * T-31: Living Rumor & Gossip Propagation Engine
 *
 * 100% data-driven via content/sim/rumors.json + ContentModPatch.
 * - Ambient rumors seed neighborhood talk (including organic discovery of famous barbers).
 * - Player milestones (hired, famous barber visit, property lease/buy) seed fresh rumors.
 * - NPCs sharing a location during a time slot organically propagate warm rumors to each other.
 */

export const AmbientRumorDefSchema = z.object({
  id: z.string().min(1),
  topic: z.string().min(1),
  subjectId: z.string().min(1),
  initialHolders: z.array(z.string().min(1)),
  unlocksBarberId: z.string().min(1).optional(),
  heat: z.number().min(0).max(100),
  tags: z.array(z.string().min(1)).default([]),
  text: BilingualTextSchema,
});

export const EventRumorTemplateSchema = z.object({
  topic: z.string().min(1),
  heat: z.number().min(0).max(100),
  tags: z.array(z.string().min(1)).default([]),
  text: BilingualTextSchema,
});

export const RumorCatalogSchema = z.object({
  schemaVersion: z.string().min(1),
  ambientRumors: z.array(AmbientRumorDefSchema),
  eventTemplates: z.record(z.string(), EventRumorTemplateSchema),
});

export type AmbientRumorDef = z.infer<typeof AmbientRumorDefSchema>;
export type EventRumorTemplate = z.infer<typeof EventRumorTemplateSchema>;
export type RumorCatalog = z.infer<typeof RumorCatalogSchema>;

export interface RumorRecord {
  id: string;
  topic: string;
  subjectId: string;
  text: BilingualText;
  knownByNpcIds: NpcId[];
  sharedWithPlayer: boolean;
  unlocksBarberId?: string;
  heat: number;
  createdDay: number;
  tags: string[];
}

export function createInitialRumors(
  catalog: RumorCatalog,
  day = 1
): RumorRecord[] {
  return catalog.ambientRumors.map((def) => ({
    id: def.id,
    topic: def.topic,
    subjectId: def.subjectId,
    text: { ...def.text },
    knownByNpcIds: [...def.initialHolders],
    sharedWithPlayer: false,
    unlocksBarberId: def.unlocksBarberId,
    heat: def.heat,
    createdDay: day,
    tags: [...def.tags],
  }));
}

export interface SeedEventRumorParams {
  templateKey: string;
  subjectId: string;
  detail: BilingualText;
  day: number;
  initialHolders: readonly NpcId[];
  unlocksBarberId?: string;
}

export function seedRumorFromEvent(
  rumors: readonly RumorRecord[],
  catalog: RumorCatalog,
  params: SeedEventRumorParams
): RumorRecord[] {
  const template = catalog.eventTemplates[params.templateKey];
  if (!template) return [...rumors];

  const id = `rumor_evt_${params.templateKey}_${params.subjectId}_d${params.day}`;
  if (rumors.some((r) => r.id === id)) {
    return [...rumors];
  }

  const text: BilingualText = {
    ar: template.text.ar.replace(/\{\{detail\}\}/g, params.detail.ar),
    en: template.text.en.replace(/\{\{detail\}\}/g, params.detail.en),
  };

  const uniqueHolders = Array.from(new Set(params.initialHolders));
  const record: RumorRecord = {
    id,
    topic: template.topic,
    subjectId: params.subjectId,
    text,
    knownByNpcIds: uniqueHolders,
    sharedWithPlayer: false,
    unlocksBarberId: params.unlocksBarberId,
    heat: template.heat,
    createdDay: params.day,
    tags: [...template.tags],
  };

  // Cap stored rumors to 30 most recent/relevant to keep saves compact.
  const combined = [...rumors, record];
  return combined.length > 30 ? combined.slice(combined.length - 30) : combined;
}

export interface PropagateRumorsParams {
  rumors: readonly RumorRecord[];
  timeSlot: TimeSlot;
  npcLocations: ReadonlyArray<{ npcId: NpcId; location: string }>;
}

/**
 * Propagates warm rumors (heat >= 25) between NPCs who share the same location
 * during the current time slot, and gently decays heat over time.
 */
export function propagateRumorsBetweenNpcs(
  params: PropagateRumorsParams
): { rumors: RumorRecord[]; newlySpreadCount: number } {
  const byLocation = new Map<string, NpcId[]>();
  for (const entry of params.npcLocations) {
    const list = byLocation.get(entry.location) ?? [];
    list.push(entry.npcId);
    byLocation.set(entry.location, list);
  }

  let newlySpreadCount = 0;

  const nextRumors = params.rumors.map((rumor) => {
    const holders = new Set(rumor.knownByNpcIds);
    let spreadThisTick = false;

    if (rumor.heat >= 25) {
      for (const group of byLocation.values()) {
        if (group.length < 2) continue;
        const hasHolder = group.some((id) => holders.has(id));
        if (!hasHolder) continue;
        for (const npcId of group) {
          if (!holders.has(npcId)) {
            holders.add(npcId);
            newlySpreadCount += 1;
            spreadThisTick = true;
          }
        }
      }
    }

    const decay = spreadThisTick ? 1 : 2;
    const nextHeat = Math.max(15, rumor.heat - decay);

    return {
      ...rumor,
      knownByNpcIds: Array.from(holders),
      heat: nextHeat,
    };
  });

  return { rumors: nextRumors, newlySpreadCount };
}

/**
 * Finds the hottest rumor known by `npcId` that has not yet been shared with the player.
 */
export function getUnsharedRumorForNpc(
  rumors: readonly RumorRecord[],
  npcId: NpcId
): RumorRecord | null {
  const candidates = rumors.filter(
    (r) => !r.sharedWithPlayer && r.knownByNpcIds.includes(npcId)
  );
  if (candidates.length === 0) return null;
  candidates.sort((a, b) => {
    if (b.heat !== a.heat) return b.heat - a.heat;
    return b.createdDay - a.createdDay;
  });
  return candidates[0];
}

export function markRumorSharedWithPlayer(
  rumors: readonly RumorRecord[],
  rumorId: string
): RumorRecord[] {
  return rumors.map((r) =>
    r.id === rumorId ? { ...r, sharedWithPlayer: true } : r
  );
}
