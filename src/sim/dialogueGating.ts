import { isSocialTierAtLeast, type SocialTier } from './social';
import type { LocationId } from './types';

export interface DialogueGatingInput {
  socialTier: SocialTier;
  isPasserby: boolean;
  knowsPlayerName: boolean;
  knowsPlayerJob: boolean;
  knowsPlayerResidence: boolean;
  hasActiveJob: boolean;
  hasPrimaryResidence: boolean;
  inquirablePlacesCount: number;
  hasAvailableServices: boolean;
  npcHomeLocationId?: LocationId;
  alreadyInvitedToHome?: boolean;
}

export interface DialogueActionPermissions {
  canIntroduceSelf: boolean;
  canAskDirections: boolean;
  canUseServices: boolean;
  canChatMore: boolean;
  canAskRumor: boolean;
  canShareJob: boolean;
  canShareResidence: boolean;
  canAskSchedule: boolean;
  canRequestHomeInvite: boolean;
}

/**
 * Pure simulation owner for relationship-tier dialogue & action unlocking (1947 Cairo etiquette).
 *
 * - Stranger (first meeting): formal greeting, introduce self, ask directions, or on-duty service ONLY.
 *   Never allows prying into personal schedules, rumors, residence, or home visits with strangers.
 * - Recognized (familiarity >= 15): unlocks casual follow-up chat, neighborhood rumors, and sharing your job.
 * - Acquaintance (familiarity >= 35, trust >= 10): unlocks asking about daily schedule & sharing where you live.
 * - Neighbor / Colleague (familiarity >= 60, trust >= 25): unlocks requesting a private home visit invitation.
 */
export function evaluateDialogueActionPermissions(
  input: DialogueGatingInput
): DialogueActionPermissions {
  if (input.isPasserby) {
    return {
      canIntroduceSelf: false,
      canAskDirections: input.inquirablePlacesCount > 0,
      canUseServices: false,
      canChatMore: false,
      canAskRumor: false,
      canShareJob: false,
      canShareResidence: false,
      canAskSchedule: false,
      canRequestHomeInvite: false,
    };
  }

  const recognized = isSocialTierAtLeast(input.socialTier, 'recognized');
  const acquaintance = isSocialTierAtLeast(input.socialTier, 'acquaintance');
  const closeTier = isSocialTierAtLeast(
    input.socialTier,
    'neighbor_or_colleague'
  );

  return {
    canIntroduceSelf: !input.knowsPlayerName,
    canAskDirections: input.inquirablePlacesCount > 0,
    canUseServices: input.hasAvailableServices,
    canChatMore: recognized,
    canAskRumor: recognized,
    canShareJob: recognized && input.hasActiveJob && !input.knowsPlayerJob,
    canShareResidence:
      acquaintance &&
      input.hasPrimaryResidence &&
      !input.knowsPlayerResidence,
    canAskSchedule: acquaintance,
    canRequestHomeInvite:
      closeTier &&
      Boolean(input.npcHomeLocationId) &&
      !input.alreadyInvitedToHome,
  };
}
