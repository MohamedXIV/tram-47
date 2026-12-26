import { getActiveContentRegistry, type NamedActorRecord } from './contentRegistry';
import type { NpcImpressionWeights } from './impressions';
import type { WayfindingPlaceId } from './knowledge';
import type { WeeklyScheduleBlock } from './npcLifeEngine';
import type { DistrictId } from './propertyMarket';
import type { ActorRuleProfile } from './rules/types';
import type {
  BilingualText,
  LocationId,
  NpcId,
  NpcServiceOffering,
  Point2D,
  TimeSlot,
} from './types';

/**
 * D-14: 3-Tier Composed Cast (Composition over Inheritance)
 *
 * Pure data-driven actor engine reading named actors and background templates
 * from ContentRegistry (`content/npcs/cairo_cast.json` + active mod patches).
 */

export type ActorTier = 'core' | 'secondary' | 'background';

export type DistrictAnchorRole =
  | 'bawwab'
  | 'ahwagy'
  | 'conductor'
  | 'broker'
  | 'neighbor_elder'
  | 'merchant'
  | 'barber'
  | 'tailor'
  | 'clerk'
  | 'pension_keeper'
  | 'landlord';

export interface ModularAppearanceComponent {
  archetype: 'effendi' | 'baladi' | 'lady_modern' | 'lady_traditional' | 'worker';
  headVariant: string;
  bodyVariant: string;
  hatVariant: 'tarboush' | 'galabeya_cap' | 'headscarf' | 'none';
  paletteHint: string;
}

export interface ActorIdentityComponent {
  observableDescriptor: BilingualText;
  knownFullLabel: BilingualText;
  roleLabel: BilingualText;
}

export interface ActorKnowledgeProfile {
  homeDistrict: DistrictId;
  workDistrict: DistrictId;
  familiarDistricts: readonly DistrictId[];
  knownTransitPlaces: readonly WayfindingPlaceId[];
  knownLocalPlaces: readonly WayfindingPlaceId[];
}

export interface DistrictAnchorComponent {
  location: LocationId;
  role: DistrictAnchorRole;
}

export interface RecyclablePasserbyComponent {
  seed: number;
  spawnedDay: number;
  spawnedSlot: TimeSlot;
  location: LocationId;
}

export interface ActorComponents {
  lifeMatrix?: {
    enabled: boolean;
    autonomyWeight: number;
  };
  districtAnchor?: DistrictAnchorComponent;
  recyclable?: RecyclablePasserbyComponent;
  ruleProfile?: ActorRuleProfile;
}

export interface ActorLegacyScheduleSlot {
  location: LocationId;
  position: Point2D;
  interactionRadius: number;
  activity: string;
}

export interface ActorEntity {
  id: string;
  tier: ActorTier;
  appearance: ModularAppearanceComponent;
  identity: ActorIdentityComponent;
  knowledgeProfile: ActorKnowledgeProfile;
  components: ActorComponents;
  homeLocationId?: LocationId;
  workplaceLocationId?: LocationId;
  romanceEligible?: boolean;
  portraitRigId?: string;
  impressionWeights?: NpcImpressionWeights;
  serviceOfferings?: readonly NpcServiceOffering[];
  weeklySchedule?: readonly WeeklyScheduleBlock[];
  schedule?: Partial<Record<TimeSlot, ActorLegacyScheduleSlot>>;
}

export type SecondaryAnchorId = string;
export type NamedActorId = NpcId | SecondaryAnchorId;

function toActorEntity(record: NamedActorRecord): ActorEntity {
  return {
    id: record.id,
    tier: record.tier,
    appearance: { ...record.appearance },
    identity: {
      observableDescriptor: { ...record.identity.observableDescriptor },
      knownFullLabel: { ...record.identity.knownFullLabel },
      roleLabel: { ...record.identity.roleLabel },
    },
    knowledgeProfile: {
      homeDistrict: record.knowledgeProfile.homeDistrict as DistrictId,
      workDistrict: record.knowledgeProfile.workDistrict as DistrictId,
      familiarDistricts: [...record.knowledgeProfile.familiarDistricts] as DistrictId[],
      knownTransitPlaces: [
        ...record.knowledgeProfile.knownTransitPlaces,
      ] as WayfindingPlaceId[],
      knownLocalPlaces: [
        ...record.knowledgeProfile.knownLocalPlaces,
      ] as WayfindingPlaceId[],
    },
    components: {
      ...(record.components.lifeMatrix
        ? { lifeMatrix: { ...record.components.lifeMatrix } }
        : {}),
      ...(record.components.districtAnchor
        ? { districtAnchor: { ...record.components.districtAnchor } }
        : {}),
    },
    homeLocationId: record.homeLocationId,
    workplaceLocationId: record.workplaceLocationId,
    romanceEligible: record.romanceEligible,
    portraitRigId: record.portraitRigId,
    impressionWeights: record.impressionWeights
      ? { ...record.impressionWeights }
      : undefined,
    serviceOfferings: record.serviceOfferings
      ? record.serviceOfferings.map((s) => ({
          ...s,
          label: { ...s.label },
        }))
      : undefined,
    weeklySchedule: record.weeklySchedule
      ? record.weeklySchedule.map((b) => ({
          ...b,
          days: [...b.days],
          position: { ...b.position },
          goalLabel: { ...b.goalLabel },
          availability:
            b.availability === 'busy'
              ? ('busy_brief' as const)
              : b.availability === 'unavailable'
                ? ('offscreen' as const)
                : ('available' as const),
        }))
      : undefined,
    schedule: record.schedule
      ? Object.fromEntries(
          Object.entries(record.schedule)
            .filter(([, v]) => Boolean(v))
            .map(([k, v]) => [k, { ...v!, position: { ...v!.position } }])
        )
      : undefined,
  };
}

/**
 * Dynamic view of all named actors in the active ContentRegistry.
 */
export function getAllNamedActors(): Record<string, ActorEntity> {
  const registry = getActiveContentRegistry();
  const out: Record<string, ActorEntity> = {};
  for (const [id, rec] of Object.entries(registry.namedActorsById)) {
    out[id] = toActorEntity(rec);
  }
  return out;
}

/**
 * Backwards-compatible proxy exposing NAMED_CAST_ACTORS backed live by ContentRegistry.
 */
export const NAMED_CAST_ACTORS: Record<string, ActorEntity> = new Proxy(
  {} as Record<string, ActorEntity>,
  {
    get(_target, prop: string | symbol) {
      if (typeof prop !== 'string') return undefined;
      return getNamedActor(prop);
    },
    ownKeys() {
      return Object.keys(getActiveContentRegistry().namedActorsById);
    },
    getOwnPropertyDescriptor(_target, prop: string | symbol) {
      if (typeof prop !== 'string') return undefined;
      const actor = getNamedActor(prop);
      if (!actor) return undefined;
      return { configurable: true, enumerable: true, value: actor };
    },
  }
);

export function getNamedActor(id: string): ActorEntity | undefined {
  const rec = getActiveContentRegistry().namedActorsById[id];
  return rec ? toActorEntity(rec) : undefined;
}

export function getActorsByTier(tier: ActorTier): ActorEntity[] {
  return Object.values(getActiveContentRegistry().namedActorsById)
    .filter((actor) => actor.tier === tier)
    .map(toActorEntity);
}

function hashString(input: string): number {
  let hash = 2166136261;
  for (let i = 0; i < input.length; i += 1) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

/**
 * Generates deterministic, lightweight, recyclable Background NPCs for exterior
 * locations based on (day, timeSlot, location). Interior rooms return [].
 */
export function generateBackgroundNpcsForLocation(
  day: number,
  timeSlot: TimeSlot,
  location: LocationId,
  count = 2
): ActorEntity[] {
  const registry = getActiveContentRegistry();
  if (
    !registry.exteriorLocationIds.has(location) ||
    timeSlot === 'night' ||
    registry.backgroundTemplates.length === 0
  ) {
    return [];
  }

  const templates = registry.backgroundTemplates;
  const clampedCount = Math.max(1, Math.min(count, Math.min(3, templates.length)));
  const seed = hashString(`${day}:${timeSlot}:${location}`);
  const picked: ActorEntity[] = [];
  const usedIndices = new Set<number>();

  for (let i = 0; i < clampedCount; i += 1) {
    let idx = (seed + i * 7) % templates.length;
    while (usedIndices.has(idx)) {
      idx = (idx + 1) % templates.length;
    }
    usedIndices.add(idx);
    const tpl = templates[idx];
    const familiarDistricts = Array.from(
      new Set<DistrictId>([
        tpl.homeDistrict as DistrictId,
        tpl.workDistrict as DistrictId,
      ])
    );

    picked.push({
      id: `bg_${location}_${day}_${timeSlot}_${tpl.key}`,
      tier: 'background',
      appearance: { ...tpl.appearance },
      identity: {
        observableDescriptor: { ...tpl.observableDescriptor },
        knownFullLabel: { ...tpl.knownFullLabel },
        roleLabel: { ...tpl.roleLabel },
      },
      knowledgeProfile: {
        homeDistrict: tpl.homeDistrict as DistrictId,
        workDistrict: tpl.workDistrict as DistrictId,
        familiarDistricts,
        knownTransitPlaces: [...tpl.knownTransitPlaces] as WayfindingPlaceId[],
        knownLocalPlaces: [...tpl.knownLocalPlaces] as WayfindingPlaceId[],
      },
      components: {
        recyclable: {
          seed: seed + i,
          spawnedDay: day,
          spawnedSlot: timeSlot,
          location,
        },
      },
    });
  }

  return picked;
}

/**
 * Composition over Inheritance: promotes a generated Background NPC to a
 * persistent Secondary or Core actor purely by attaching components and
 * stripping the recyclable flag—no class conversion required.
 */
export function promoteBackgroundActor(
  actor: ActorEntity,
  targetTier: 'secondary' | 'core',
  options?: {
    districtAnchor?: DistrictAnchorComponent;
    customKnownLabel?: BilingualText;
  }
): ActorEntity {
  const nextComponents: ActorComponents = { ...actor.components };
  delete nextComponents.recyclable;

  if (options?.districtAnchor) {
    nextComponents.districtAnchor = { ...options.districtAnchor };
  }
  if (targetTier === 'core') {
    nextComponents.lifeMatrix = { enabled: true, autonomyWeight: 0.85 };
  }

  return {
    ...actor,
    tier: targetTier,
    identity: {
      ...actor.identity,
      knownFullLabel: options?.customKnownLabel ?? actor.identity.knownFullLabel,
    },
    components: nextComponents,
  };
}
