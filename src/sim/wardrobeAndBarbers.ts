import { z } from 'zod';
import { BilingualTextSchema } from '../narrative/schema';
import type {
  ActiveModifier,
  AppearanceSlot,
  AppearanceUnlockDefinition,
} from './rules/types';

export const ClothingBonusSchema = z.object({
  stat: z.string().min(1),
  op: z.enum(['add', 'mul']),
  value: z.number(),
});

export const ClothingItemSchema = z.object({
  id: z.string().min(1),
  slot: z.enum(['head', 'body', 'hat', 'accessory']),
  pricePiasters: z.number().int().nonnegative(),
  starterDefault: z.boolean().default(false),
  venueIds: z.array(z.string().min(1)).default([]),
  tailorDistrict: BilingualTextSchema,
  label: BilingualTextSchema,
  description: BilingualTextSchema,
  bonuses: z.array(ClothingBonusSchema).default([]),
});

export const BarberModifierSchema = z.object({
  stat: z.string().min(1),
  op: z.enum(['add', 'mul']),
  value: z.number(),
  sourceId: z.string().min(1),
  sourceLabel: BilingualTextSchema.optional(),
});

export const HaircutOptionSchema = z.object({
  id: z.string().min(1),
  label: BilingualTextSchema,
  description: BilingualTextSchema,
  pricePiasters: z.number().int().nonnegative(),
  appearanceId: z.string().min(1).nullable(),
  energyGain: z.number().int().nonnegative().default(5),
  modifiers: z.array(BarberModifierSchema).default([]),
});

export const BarberNewspaperAdSchema = z.object({
  kicker: BilingualTextSchema,
  headline: BilingualTextSchema,
  body: BilingualTextSchema,
});

export const BarberDefinitionSchema = z.object({
  id: z.string().min(1),
  tier: z.union([z.literal(1), z.literal(2), z.literal(3)]),
  famous: z.boolean(),
  discoveredByDefault: z.boolean(),
  venueIds: z.array(z.string().min(1)).default([]),
  name: BilingualTextSchema,
  salonName: BilingualTextSchema,
  district: BilingualTextSchema,
  bio: BilingualTextSchema,
  newspaperAd: BarberNewspaperAdSchema.optional(),
  haircuts: z.array(HaircutOptionSchema).min(1),
});

export const WardrobeAndBarbersCatalogSchema = z.object({
  clothingCatalog: z.array(ClothingItemSchema),
  barbers: z.array(BarberDefinitionSchema),
});

export type ClothingItemDefinition = z.infer<typeof ClothingItemSchema>;
export type HaircutOption = z.infer<typeof HaircutOptionSchema>;
export type BarberDefinition = z.infer<typeof BarberDefinitionSchema>;
export type WardrobeAndBarbersCatalog = z.infer<
  typeof WardrobeAndBarbersCatalogSchema
>;

/**
 * Phase 8 (T-33): Venue-exclusive catalog guards.
 * Items and barbers can only be accessed when physically inside a matching venue.
 */
export function isClothingSoldAtVenue(
  item: ClothingItemDefinition,
  venueId: string
): boolean {
  if (!venueId) return false;
  return item.venueIds.includes(venueId);
}

export function isBarberAtVenue(
  barber: BarberDefinition,
  venueId: string
): boolean {
  if (!venueId) return false;
  return barber.venueIds.includes(venueId);
}

export function getClothingForVenue(
  catalog: WardrobeAndBarbersCatalog,
  venueId: string
): ClothingItemDefinition[] {
  return catalog.clothingCatalog.filter((item) =>
    isClothingSoldAtVenue(item, venueId)
  );
}

export function getBarbersForVenue(
  catalog: WardrobeAndBarbersCatalog,
  venueId: string,
  discoveredBarberIds?: readonly string[]
): BarberDefinition[] {
  return catalog.barbers.filter(
    (b) =>
      isBarberAtVenue(b, venueId) &&
      (!discoveredBarberIds || discoveredBarberIds.includes(b.id))
  );
}

export function isSalonOrTailorVenue(
  catalog: WardrobeAndBarbersCatalog,
  locationId: string
): boolean {
  if (!locationId) return false;
  const hasBarber = catalog.barbers.some((b) => isBarberAtVenue(b, locationId));
  if (hasBarber) return true;
  return catalog.clothingCatalog.some((c) => isClothingSoldAtVenue(c, locationId));
}

export function getInitialOwnedWardrobeIds(
  catalog: WardrobeAndBarbersCatalog,
  unlockedStarterAppearanceIds: readonly string[] = []
): string[] {
  const owned = new Set<string>();
  for (const item of catalog.clothingCatalog) {
    if (item.starterDefault) {
      owned.add(item.id);
    }
  }
  for (const id of unlockedStarterAppearanceIds) {
    if (id && id !== 'none') {
      owned.add(id);
    }
  }
  return Array.from(owned);
}

export function getInitialDiscoveredBarberIds(
  catalog: WardrobeAndBarbersCatalog
): string[] {
  return catalog.barbers
    .filter((b) => b.discoveredByDefault)
    .map((b) => b.id);
}

export function getFamousBarbersWithAds(
  catalog: WardrobeAndBarbersCatalog
): BarberDefinition[] {
  return catalog.barbers.filter((b) => b.famous && Boolean(b.newspaperAd));
}

export function discoverFamousBarbersFromNewspaper(
  catalog: WardrobeAndBarbersCatalog,
  currentDiscoveredIds: readonly string[]
): { nextDiscoveredIds: string[]; newlyDiscovered: BarberDefinition[] } {
  const set = new Set(currentDiscoveredIds);
  const newlyDiscovered: BarberDefinition[] = [];
  for (const barber of getFamousBarbersWithAds(catalog)) {
    if (!set.has(barber.id)) {
      set.add(barber.id);
      newlyDiscovered.push(barber);
    }
  }
  return {
    nextDiscoveredIds: Array.from(set),
    newlyDiscovered,
  };
}

export function mergeOwnedAppearances(
  ruleUnlocked: readonly AppearanceUnlockDefinition[],
  ownedWardrobeIds: readonly string[],
  catalog: WardrobeAndBarbersCatalog
): AppearanceUnlockDefinition[] {
  const ownedSet = new Set(ownedWardrobeIds);
  const byId = new Map<string, AppearanceUnlockDefinition>();

  // RulePack appearances are equippable if owned OR if they are not in the paid Tailor catalog
  const paidTailorIds = new Set(
    catalog.clothingCatalog
      .filter((c) => !c.starterDefault)
      .map((c) => c.id)
  );

  for (const item of ruleUnlocked) {
    if (!paidTailorIds.has(item.id) || ownedSet.has(item.id)) {
      byId.set(item.id, item);
    }
  }

  // Any owned clothing item from the Tailor catalog is always equippable
  for (const cloth of catalog.clothingCatalog) {
    if (ownedSet.has(cloth.id) && !byId.has(cloth.id)) {
      byId.set(cloth.id, {
        id: cloth.id,
        slot: cloth.slot as AppearanceSlot,
        label: cloth.label,
        unlockTrigger: { all: [] },
      });
    }
  }

  // Any owned haircut appearance unlocked via a famous barber
  for (const barber of catalog.barbers) {
    for (const cut of barber.haircuts) {
      if (cut.appearanceId && ownedSet.has(cut.appearanceId) && !byId.has(cut.appearanceId)) {
        byId.set(cut.appearanceId, {
          id: cut.appearanceId,
          slot: 'head',
          label: cut.label,
          unlockTrigger: { all: [] },
        });
      }
    }
  }

  return Array.from(byId.values());
}

export function isGroomingModifier(mod: ActiveModifier): boolean {
  return mod.sourceId.startsWith('grooming_');
}

export function replaceGroomingModifiers(
  existing: readonly ActiveModifier[] | undefined,
  nextGrooming: readonly ActiveModifier[]
): ActiveModifier[] {
  const nonGrooming = (existing ?? []).filter((m) => !isGroomingModifier(m));
  return [
    ...nonGrooming,
    ...nextGrooming.map((m) => ({
      ...m,
      sourceLabel: m.sourceLabel ? { ...m.sourceLabel } : undefined,
    })),
  ];
}
