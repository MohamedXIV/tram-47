import type { DistrictId } from './propertyMarket';
import type { WayfindingPlaceId } from './knowledge';
import type { BilingualText, LocationId, NpcId, TimeSlot } from './types';
import type { ActorRuleProfile } from './rules/types';

/**
 * D-14: 3-Tier Composed Cast (Composition over Inheritance)
 *
 * Every character in 1947 Cairo is a composed ActorEntity rather than a rigid
 * class hierarchy:
 *  - Core NPCs: full LifeMatrix + deep memory + authored Ink/Storylet scenes.
 *  - Secondary NPCs: district anchors (bawwab, ahwagy, tram conductor, broker)
 *    with broad transit/local knowledge.
 *  - Generated Background NPCs: deterministic modular paper-doll passersby
 *    seeded by (day, timeSlot, location) with realistic home/work district
 *    familiarity. They stay lightweight & recyclable, and can be promoted
 *    to Secondary or Core purely by attaching components.
 */

export type ActorTier = 'core' | 'secondary' | 'background';

export type DistrictAnchorRole =
  | 'bawwab'
  | 'ahwagy'
  | 'conductor'
  | 'broker'
  | 'neighbor_elder';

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

export interface ActorEntity {
  id: string;
  tier: ActorTier;
  appearance: ModularAppearanceComponent;
  identity: ActorIdentityComponent;
  knowledgeProfile: ActorKnowledgeProfile;
  components: ActorComponents;
}

export type SecondaryAnchorId = 'usta_mahmoud' | 'sayed_effendi';
export type NamedActorId = NpcId | SecondaryAnchorId;

export const NAMED_CAST_ACTORS: Record<NamedActorId, ActorEntity> = {
  nadia: {
    id: 'nadia',
    tier: 'core',
    appearance: {
      archetype: 'lady_modern',
      headVariant: 'head_nadia_01',
      bodyVariant: 'coat_1947_tailored',
      hatVariant: 'none',
      paletteHint: 'warm_cream_navy',
    },
    identity: {
      observableDescriptor: {
        ar: 'شابة تقرأ كتاباً عند المحطة',
        en: 'Young Woman Reading at the Stop',
      },
      knownFullLabel: { ar: 'نادية', en: 'Nadia' },
      roleLabel: { ar: 'أمينة مكتبة وجارة', en: 'Librarian & Commuter' },
    },
    knowledgeProfile: {
      homeDistrict: 'effendiya_tram47',
      workDistrict: 'abdeen_downtown',
      familiarDistricts: ['effendiya_tram47', 'abdeen_downtown', 'garden_city_zamalek'],
      knownTransitPlaces: [
        'street',
        'office_archives',
        'office_accounts',
        'office_press',
        'villa_garden',
      ],
      knownLocalPlaces: ['street', 'staircase', 'office_press', 'office_archives'],
    },
    components: {
      lifeMatrix: { enabled: true, autonomyWeight: 1.0 },
    },
  },
  madame_amina: {
    id: 'madame_amina',
    tier: 'core',
    appearance: {
      archetype: 'lady_modern',
      headVariant: 'head_amina_01',
      bodyVariant: 'dress_1947_bourgeois',
      hatVariant: 'none',
      paletteHint: 'burgundy_pearl',
    },
    identity: {
      observableDescriptor: {
        ar: 'سيدة أنيقة على السلم',
        en: 'Well-Dressed Lady on the Landing',
      },
      knownFullLabel: { ar: 'مدام أمينة', en: 'Madame Amina' },
      roleLabel: { ar: 'جارة الدور الثاني', en: 'Second-Floor Neighbor' },
    },
    knowledgeProfile: {
      homeDistrict: 'effendiya_tram47',
      workDistrict: 'garden_city_zamalek',
      familiarDistricts: ['effendiya_tram47', 'garden_city_zamalek', 'abdeen_downtown'],
      knownTransitPlaces: [
        'street',
        'villa_garden',
        'zamalek_furnishings',
        'office_accounts',
      ],
      knownLocalPlaces: [
        'staircase',
        'apartment',
        'zamalek_furnishings',
        'villa_garden',
        'villa_salon',
      ],
    },
    components: {
      lifeMatrix: { enabled: true, autonomyWeight: 0.95 },
    },
  },
  amm_hassan: {
    id: 'amm_hassan',
    tier: 'core',
    appearance: {
      archetype: 'baladi',
      headVariant: 'head_hassan_01',
      bodyVariant: 'galabeya_coat_bawwab',
      hatVariant: 'galabeya_cap',
      paletteHint: 'slate_indigo_ochre',
    },
    identity: {
      observableDescriptor: {
        ar: 'البواب عند مدخل العمارة',
        en: 'The Building Doorman',
      },
      knownFullLabel: { ar: 'عم حسن (البواب)', en: 'Amm Hassan (Doorman)' },
      roleLabel: { ar: 'بواب عمارة الأفندية', en: 'Effendiya Building Bawwab' },
    },
    knowledgeProfile: {
      homeDistrict: 'effendiya_tram47',
      workDistrict: 'effendiya_tram47',
      familiarDistricts: ['effendiya_tram47', 'abdeen_downtown', 'sayeda_zeinab'],
      knownTransitPlaces: [
        'street',
        'hara_alley',
        'office_archives',
        'office_accounts',
        'office_press',
        'zamalek_furnishings',
        'villa_garden',
      ],
      knownLocalPlaces: [
        'street',
        'staircase',
        'apartment',
        'office_archives',
        'office_accounts',
        'zamalek_furnishings',
      ],
    },
    components: {
      lifeMatrix: { enabled: true, autonomyWeight: 0.9 },
      districtAnchor: { location: 'street', role: 'bawwab' },
    },
  },
  moallem_abdo: {
    id: 'moallem_abdo',
    tier: 'secondary',
    appearance: {
      archetype: 'baladi',
      headVariant: 'head_abdo_01',
      bodyVariant: 'galabeya_vest_ahwagy',
      hatVariant: 'galabeya_cap',
      paletteHint: 'brass_umber',
    },
    identity: {
      observableDescriptor: {
        ar: 'صاحب القهوة البلدي',
        en: 'The Local Ahwa Proprietor',
      },
      knownFullLabel: { ar: 'المعلم عبده', en: 'Moallem Abdo' },
      roleLabel: { ar: 'صاحب قهوة الحارة', en: 'Hara Ahwa Proprietor' },
    },
    knowledgeProfile: {
      homeDistrict: 'sayeda_zeinab',
      workDistrict: 'sayeda_zeinab',
      familiarDistricts: ['sayeda_zeinab', 'effendiya_tram47', 'abdeen_downtown'],
      knownTransitPlaces: [
        'hara_alley',
        'street',
        'office_archives',
        'office_accounts',
        'office_press',
        'zamalek_furnishings',
      ],
      knownLocalPlaces: ['hara_alley', 'hara_room', 'street'],
    },
    components: {
      lifeMatrix: { enabled: true, autonomyWeight: 0.7 },
      districtAnchor: { location: 'hara_alley', role: 'ahwagy' },
    },
  },
  umm_ibrahim: {
    id: 'umm_ibrahim',
    tier: 'secondary',
    appearance: {
      archetype: 'lady_traditional',
      headVariant: 'head_umm_ibrahim_01',
      bodyVariant: 'melaya_traditional_1947',
      hatVariant: 'headscarf',
      paletteHint: 'charcoal_rose',
    },
    identity: {
      observableDescriptor: {
        ar: 'سيدة من أهل الحارة',
        en: 'A Woman from the Alley',
      },
      knownFullLabel: { ar: 'أم إبراهيم', en: 'Umm Ibrahim' },
      roleLabel: { ar: 'جارة الحارة', en: 'Alley Neighbor' },
    },
    knowledgeProfile: {
      homeDistrict: 'sayeda_zeinab',
      workDistrict: 'sayeda_zeinab',
      familiarDistricts: ['sayeda_zeinab'],
      knownTransitPlaces: ['hara_alley', 'street'],
      knownLocalPlaces: ['hara_alley', 'hara_room'],
    },
    components: {
      lifeMatrix: { enabled: true, autonomyWeight: 0.65 },
      districtAnchor: { location: 'hara_alley', role: 'neighbor_elder' },
    },
  },
  usta_mahmoud: {
    id: 'usta_mahmoud',
    tier: 'secondary',
    appearance: {
      archetype: 'worker',
      headVariant: 'head_conductor_01',
      bodyVariant: 'tram_uniform_1947',
      hatVariant: 'tarboush',
      paletteHint: 'navy_brass',
    },
    identity: {
      observableDescriptor: {
        ar: 'كمساري ترام ٤٧',
        en: 'Tram 47 Conductor',
      },
      knownFullLabel: { ar: 'الأسطى محمود (الكمساري)', en: 'Usta Mahmoud (Conductor)' },
      roleLabel: { ar: 'كمساري خط ترام ٤٧', en: 'Tram 47 Line Conductor' },
    },
    knowledgeProfile: {
      homeDistrict: 'bulaq',
      workDistrict: 'effendiya_tram47',
      familiarDistricts: [
        'effendiya_tram47',
        'abdeen_downtown',
        'sayeda_zeinab',
        'garden_city_zamalek',
        'bulaq',
      ],
      knownTransitPlaces: [
        'hara_alley',
        'street',
        'office_archives',
        'office_accounts',
        'office_press',
        'zamalek_furnishings',
        'villa_garden',
      ],
      knownLocalPlaces: ['street', 'office_archives', 'office_press'],
    },
    components: {
      lifeMatrix: { enabled: true, autonomyWeight: 0.75 },
      districtAnchor: { location: 'street', role: 'conductor' },
    },
  },
  sayed_effendi: {
    id: 'sayed_effendi',
    tier: 'secondary',
    appearance: {
      archetype: 'effendi',
      headVariant: 'head_broker_01',
      bodyVariant: 'suit_linen_1947',
      hatVariant: 'tarboush',
      paletteHint: 'sand_espresso',
    },
    identity: {
      observableDescriptor: {
        ar: 'أفندي يحمل ملفات عقارية',
        en: 'Effendi Carrying Property Dossiers',
      },
      knownFullLabel: { ar: 'سيد أفندي (السمسار)', en: 'Sayed Effendi (Broker)' },
      roleLabel: { ar: 'سمسار عقارات القاهرة', en: 'Cairo Real-Estate Broker' },
    },
    knowledgeProfile: {
      homeDistrict: 'abdeen_downtown',
      workDistrict: 'garden_city_zamalek',
      familiarDistricts: [
        'abdeen_downtown',
        'effendiya_tram47',
        'garden_city_zamalek',
        'abbasiya',
      ],
      knownTransitPlaces: [
        'street',
        'apartment',
        'villa_garden',
        'villa_salon',
        'zamalek_furnishings',
        'office_accounts',
      ],
      knownLocalPlaces: [
        'apartment',
        'villa_garden',
        'villa_salon',
        'zamalek_furnishings',
        'office_accounts',
      ],
    },
    components: {
      lifeMatrix: { enabled: true, autonomyWeight: 0.7 },
      districtAnchor: { location: 'villa_garden', role: 'broker' },
    },
  },
};

export function getNamedActor(id: string): ActorEntity | undefined {
  return (NAMED_CAST_ACTORS as Record<string, ActorEntity | undefined>)[id];
}

export function getActorsByTier(tier: ActorTier): ActorEntity[] {
  return Object.values(NAMED_CAST_ACTORS).filter((actor) => actor.tier === tier);
}

interface BackgroundTemplate {
  key: string;
  appearance: ModularAppearanceComponent;
  observableDescriptor: BilingualText;
  knownFullLabel: BilingualText;
  roleLabel: BilingualText;
  homeDistrict: DistrictId;
  workDistrict: DistrictId;
  knownTransitPlaces: readonly WayfindingPlaceId[];
  knownLocalPlaces: readonly WayfindingPlaceId[];
}

const BACKGROUND_TEMPLATES: readonly BackgroundTemplate[] = [
  {
    key: 'ministry_clerk',
    appearance: {
      archetype: 'effendi',
      headVariant: 'bg_head_clerk',
      bodyVariant: 'suit_wool_1947',
      hatVariant: 'tarboush',
      paletteHint: 'charcoal_ivory',
    },
    observableDescriptor: {
      ar: 'موظف بالطربوش يسرع الخطى',
      en: 'Tarboush-Wearing Clerk Hurrying By',
    },
    knownFullLabel: { ar: 'أحمد أفندي (موظف ديوان)', en: 'Ahmed Effendi (Ministry Clerk)' },
    roleLabel: { ar: 'موظف حكومي', en: 'Government Clerk' },
    homeDistrict: 'bulaq',
    workDistrict: 'abdeen_downtown',
    knownTransitPlaces: ['street', 'office_archives', 'office_accounts'],
    knownLocalPlaces: ['office_archives'],
  },
  {
    key: 'market_vendor',
    appearance: {
      archetype: 'baladi',
      headVariant: 'bg_head_vendor',
      bodyVariant: 'galabeya_everyday',
      hatVariant: 'galabeya_cap',
      paletteHint: 'ochre_linen',
    },
    observableDescriptor: {
      ar: 'بائع خضار يجر عربته',
      en: 'Produce Vendor Pushing a Cart',
    },
    knownFullLabel: { ar: 'العم سلامة (بائع السوق)', en: 'Amm Salama (Market Vendor)' },
    roleLabel: { ar: 'بائع بالسوق', en: 'Market Vendor' },
    homeDistrict: 'sayeda_zeinab',
    workDistrict: 'sayeda_zeinab',
    knownTransitPlaces: ['hara_alley', 'street'],
    knownLocalPlaces: ['hara_alley', 'hara_room'],
  },
  {
    key: 'university_student',
    appearance: {
      archetype: 'effendi',
      headVariant: 'bg_head_student',
      bodyVariant: 'jacket_student_1947',
      hatVariant: 'tarboush',
      paletteHint: 'navy_cream',
    },
    observableDescriptor: {
      ar: 'طالب جامعي يحمل كتباً تحت إبطه',
      en: 'University Student Carrying Books',
    },
    knownFullLabel: { ar: 'طارق (طالب بجامعة فؤاد)', en: 'Tarek (Fouad I Univ. Student)' },
    roleLabel: { ar: 'طالب جامعي', en: 'University Student' },
    homeDistrict: 'effendiya_tram47',
    workDistrict: 'abdeen_downtown',
    knownTransitPlaces: ['street', 'office_press', 'villa_garden'],
    knownLocalPlaces: ['street', 'office_press'],
  },
  {
    key: 'zamalek_shopper',
    appearance: {
      archetype: 'lady_modern',
      headVariant: 'bg_head_lady',
      bodyVariant: 'coat_afternoon_1947',
      hatVariant: 'none',
      paletteHint: 'sage_pearl',
    },
    observableDescriptor: {
      ar: 'سيدة تحمل حقيبة تسوق أنيقة',
      en: 'Lady Carrying a Neat Shopping Bag',
    },
    knownFullLabel: { ar: 'مدام سعاد', en: 'Madame Souad' },
    roleLabel: { ar: 'ساكنة بالزمالك', en: 'Zamalek Resident' },
    homeDistrict: 'garden_city_zamalek',
    workDistrict: 'garden_city_zamalek',
    knownTransitPlaces: ['villa_garden', 'zamalek_furnishings', 'street'],
    knownLocalPlaces: ['villa_garden', 'zamalek_furnishings'],
  },
  {
    key: 'courier_boy',
    appearance: {
      archetype: 'worker',
      headVariant: 'bg_head_courier',
      bodyVariant: 'shirt_vest_courier',
      hatVariant: 'none',
      paletteHint: 'khaki_brown',
    },
    observableDescriptor: {
      ar: 'ساعي بريد يمشي بسرعة',
      en: 'Postman Walking Briskly',
    },
    knownFullLabel: { ar: 'فوزي (ساعي البريد)', en: 'Fawzy (Mail Courier)' },
    roleLabel: { ar: 'ساعي بريد', en: 'Mail Courier' },
    homeDistrict: 'sayeda_zeinab',
    workDistrict: 'abdeen_downtown',
    knownTransitPlaces: ['hara_alley', 'street', 'office_archives', 'office_accounts', 'office_press'],
    knownLocalPlaces: ['street', 'office_archives', 'office_accounts'],
  },
  {
    key: 'heliopolis_visitor',
    appearance: {
      archetype: 'effendi',
      headVariant: 'bg_head_visitor',
      bodyVariant: 'suit_summer_1947',
      hatVariant: 'tarboush',
      paletteHint: 'ivory_slate',
    },
    observableDescriptor: {
      ar: 'عابر سبيل يبدو غريباً عن الحي',
      en: 'Passerby Who Looks Unfamiliar with the Street',
    },
    knownFullLabel: { ar: 'زائر من العباسية', en: 'Visitor from Abbasiya' },
    roleLabel: { ar: 'زائر عابر', en: 'Passing Visitor' },
    homeDistrict: 'abbasiya',
    workDistrict: 'abbasiya',
    knownTransitPlaces: [],
    knownLocalPlaces: [],
  },
];

function hashString(input: string): number {
  let hash = 2166136261;
  for (let i = 0; i < input.length; i += 1) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

const EXTERIOR_LOCATIONS = new Set<LocationId>([
  'hara_alley',
  'street',
  'villa_garden',
]);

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
  if (!EXTERIOR_LOCATIONS.has(location) || timeSlot === 'night') {
    return [];
  }

  const clampedCount = Math.max(1, Math.min(count, 3));
  const seed = hashString(`${day}:${timeSlot}:${location}`);
  const picked: ActorEntity[] = [];
  const usedIndices = new Set<number>();

  for (let i = 0; i < clampedCount; i += 1) {
    let idx = (seed + i * 7) % BACKGROUND_TEMPLATES.length;
    while (usedIndices.has(idx)) {
      idx = (idx + 1) % BACKGROUND_TEMPLATES.length;
    }
    usedIndices.add(idx);
    const tpl = BACKGROUND_TEMPLATES[idx];
    const familiarDistricts = Array.from(
      new Set<DistrictId>([tpl.homeDistrict, tpl.workDistrict])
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
        homeDistrict: tpl.homeDistrict,
        workDistrict: tpl.workDistrict,
        familiarDistricts,
        knownTransitPlaces: [...tpl.knownTransitPlaces],
        knownLocalPlaces: [...tpl.knownLocalPlaces],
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
