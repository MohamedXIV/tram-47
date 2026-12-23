import type {
  ActorRuleProfile,
  AppearanceSlot,
  AppearanceUnlockDefinition,
} from './types';

export type PlayerBodyStyle =
  | 'baladi_galabeya'
  | 'effendi_suit'
  | 'soliman_tailored';

export type PlayerHeadStyle = 'classic' | 'film_star';

export type PlayerHatStyle =
  | 'taqiya_baladi'
  | 'tarboosh_classic'
  | 'tarboosh_velvet';

export interface ResolvedPlayerVisuals {
  equippedBySlot: Partial<Record<AppearanceSlot, string>>;
  bodyStyle: PlayerBodyStyle;
  headStyle: PlayerHeadStyle;
  hatStyle: PlayerHatStyle;
  hasSilverCane: boolean;
  hasMonocle: boolean;
  visualKey: string;
}

const ALL_SLOTS: readonly AppearanceSlot[] = [
  'body',
  'head',
  'hat',
  'accessory',
];

/**
 * Pure derivation from canonical ActorRuleProfile + unlocked RulePack appearances
 * into concrete 2D portrait & 3D world visual descriptors.
 *
 * - If the player explicitly equipped an unlocked item in a slot, that item wins.
 * - If a slot is explicitly set to 'none', it stays unequipped (useful for accessories).
 * - Otherwise, the highest-tier (last-listed) unlocked item for that slot is auto-selected.
 */
export function resolvePlayerVisuals(
  profile: ActorRuleProfile,
  unlockedAppearances: readonly AppearanceUnlockDefinition[],
  effectiveTitleId?: string,
): ResolvedPlayerVisuals {
  const unlockedBySlot = new Map<AppearanceSlot, AppearanceUnlockDefinition[]>();
  const unlockedIdSet = new Set<string>();

  for (const item of unlockedAppearances) {
    unlockedIdSet.add(item.id);
    const list = unlockedBySlot.get(item.slot) ?? [];
    list.push(item);
    unlockedBySlot.set(item.slot, list);
  }

  const equippedBySlot: Partial<Record<AppearanceSlot, string>> = {};
  for (const slot of ALL_SLOTS) {
    const requested = profile.equippedAppearances?.[slot];
    if (requested === 'none') {
      continue;
    }
    if (requested && unlockedIdSet.has(requested)) {
      equippedBySlot[slot] = requested;
      continue;
    }
    const candidates = unlockedBySlot.get(slot);
    if (candidates && candidates.length > 0) {
      equippedBySlot[slot] = candidates[candidates.length - 1].id;
    }
  }

  const bodyId = (equippedBySlot.body ?? '').toLowerCase();
  let bodyStyle: PlayerBodyStyle = 'effendi_suit';
  if (bodyId.includes('soliman') || bodyId.includes('tailored') || bodyId.includes('pasha')) {
    bodyStyle = 'soliman_tailored';
  } else if (bodyId.includes('baladi') || bodyId.includes('galabeya')) {
    bodyStyle = 'baladi_galabeya';
  } else if (bodyId.includes('effendi') || bodyId.includes('suit')) {
    bodyStyle = 'effendi_suit';
  }

  const headId = (equippedBySlot.head ?? '').toLowerCase();
  const headStyle: PlayerHeadStyle =
    headId.includes('film') || headId.includes('star') || headId.includes('groomed')
      ? 'film_star'
      : 'classic';

  const accId = (equippedBySlot.accessory ?? '').toLowerCase();
  const hatId = (equippedBySlot.hat ?? '').toLowerCase();

  const hasSilverCane = accId.includes('cane');
  const hasMonocle = accId.includes('monocle') || accId.includes('glasses');

  let hatStyle: PlayerHatStyle = 'tarboosh_classic';
  if (
    hatId.includes('velvet') ||
    accId.includes('cane') ||
    effectiveTitleId === 'bey_2nd' ||
    effectiveTitleId === 'bey_1st' ||
    effectiveTitleId === 'pasha'
  ) {
    hatStyle = 'tarboosh_velvet';
  } else if (bodyStyle === 'baladi_galabeya' && !hatId.includes('tarboosh')) {
    hatStyle = 'taqiya_baladi';
  }

  const visualKey = [
    bodyStyle,
    headStyle,
    hatStyle,
    hasSilverCane ? 'cane' : '',
    hasMonocle ? 'monocle' : '',
  ]
    .filter(Boolean)
    .join('|');

  return {
    equippedBySlot,
    bodyStyle,
    headStyle,
    hatStyle,
    hasSilverCane,
    hasMonocle,
    visualKey,
  };
}
