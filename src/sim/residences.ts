import type { BilingualText, LocationId, ResidenceTierId } from './types';

export interface ResidenceDefinition {
  id: ResidenceTierId;
  tier: number;
  weeklyRentPiasters: number;
  moveInDepositPiasters: number;
  exteriorLocation: LocationId;
  hubLocation?: LocationId;
  interiorLocation: LocationId;
  districtFlag: string;
  name: BilingualText;
  district: BilingualText;
  description: BilingualText;
}

/**
 * Single canonical data-driven registry for 1947 Cairo residential tiers.
 * Supports 3+ expandable social mobility tiers (Hara Sha'biya -> Middle-Class Effendiya -> Garden City/Zamalek Villa).
 */
export const RESIDENCE_REGISTRY: readonly ResidenceDefinition[] = [
  {
    id: 'hara_room',
    tier: 1,
    weeklyRentPiasters: 30,
    moveInDepositPiasters: 0,
    exteriorLocation: 'hara_alley',
    interiorLocation: 'hara_room',
    districtFlag: 'resides_hara_room',
    name: {
      ar: 'أوضة سطح في حارة شعبية',
      en: "Rooftop Room in Hara Sha'biya",
    },
    district: {
      ar: 'الحارة الشعبية — القاهرة القديمة',
      en: "Hara Sha'biya — Old Cairo",
    },
    description: {
      ar: 'أوضة بسيطة دافئة فوق بيت عتيق بجوار قهوة المعلم عبده، بداية كل وافد جديد من الأرياف.',
      en: "A humble, warm rooftop room beside Moallem Abdo's ahwa—the starting point for a newcomer from the countryside.",
    },
  },
  {
    id: 'effendiya_apt',
    tier: 2,
    weeklyRentPiasters: 85,
    moveInDepositPiasters: 160,
    exteriorLocation: 'street',
    hubLocation: 'staircase',
    interiorLocation: 'apartment',
    districtFlag: 'resides_effendiya_apt',
    name: {
      ar: 'شقة في عمارة الأفندية',
      en: 'Middle-Class Effendiya Flat',
    },
    district: {
      ar: 'حي الطبقة المتوسطة — شارع ترام ٤٧',
      en: 'Middle-Class District — Tram 47 Ave',
    },
    description: {
      ar: 'شقة أنيقة بالدور الثاني بسلم رخام وجيران لطفاء (عم حسن، الست أمينة، ونادية) وقريبة من معرض الزمالك.',
      en: 'An airy second-floor flat with a marble staircase, friendly neighbors (Amm Hassan, Madame Amina, Nadia), and Zamalek Furnishings nearby.',
    },
  },
  {
    id: 'zamalek_villa',
    tier: 3,
    weeklyRentPiasters: 220,
    moveInDepositPiasters: 480,
    exteriorLocation: 'villa_garden',
    interiorLocation: 'villa_salon',
    districtFlag: 'resides_zamalek_villa',
    name: {
      ar: 'فيلا كلاسيكية بحديقة',
      en: 'Classic Garden Villa',
    },
    district: {
      ar: 'جاردن سيتي / الزمالك — القاهرة الملكية',
      en: 'Garden City / Zamalek — Royal Cairo',
    },
    description: {
      ar: 'فيلا هادئة بحديقة ياسمين وصالون واسع مطل على نسيم النيل، قمة الصعود الاجتماعي في قاهرة ١٩٤٧.',
      en: 'A serene villa with a jasmine garden and spacious salon by the Nile breeze—the pinnacle of 1947 Cairo social ascent.',
    },
  },
] as const;

export const DEFAULT_STARTING_RESIDENCE_ID: ResidenceTierId = 'hara_room';

export function getResidenceById(id: ResidenceTierId): ResidenceDefinition {
  const found = RESIDENCE_REGISTRY.find((r) => r.id === id);
  return found ?? RESIDENCE_REGISTRY[0];
}

export function getNextResidenceTier(
  currentId: ResidenceTierId
): ResidenceDefinition | null {
  const current = getResidenceById(currentId);
  return RESIDENCE_REGISTRY.find((r) => r.tier === current.tier + 1) ?? null;
}

export type MoveResidenceResult =
  | { allowed: true; residence: ResidenceDefinition; deposit: number }
  | {
      allowed: false;
      reason: 'already_here' | 'insufficient_funds' | 'not_found';
    };

export function evaluateResidenceMove(params: {
  currentResidenceId: ResidenceTierId;
  targetResidenceId: ResidenceTierId;
  piasters: number;
}): MoveResidenceResult {
  const target = RESIDENCE_REGISTRY.find(
    (r) => r.id === params.targetResidenceId
  );
  if (!target) {
    return { allowed: false, reason: 'not_found' };
  }
  if (params.currentResidenceId === target.id) {
    return { allowed: false, reason: 'already_here' };
  }
  if (params.piasters < target.moveInDepositPiasters) {
    return { allowed: false, reason: 'insufficient_funds' };
  }
  return {
    allowed: true,
    residence: target,
    deposit: target.moveInDepositPiasters,
  };
}

export function applyResidenceFlags(
  flags: readonly string[],
  targetResidenceId: ResidenceTierId
): string[] {
  const allDistrictFlags = new Set(
    RESIDENCE_REGISTRY.map((r) => r.districtFlag)
  );
  const cleaned = flags.filter((f) => !allDistrictFlags.has(f));
  const target = getResidenceById(targetResidenceId);
  cleaned.push(target.districtFlag);
  if (target.tier >= 2 && !cleaned.includes('moved_to_effendiya')) {
    cleaned.push('moved_to_effendiya');
  }
  if (target.tier >= 3 && !cleaned.includes('moved_to_villa')) {
    cleaned.push('moved_to_villa');
  }
  return cleaned;
}
