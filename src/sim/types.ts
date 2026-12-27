import type { ActorEntity } from './cast';
import type { KnowledgeEntry } from './knowledge';
import type { NpcAvailability } from './lifeMatrix';
import type { NpcMemoryRecord } from './npcMemory';
import type { PortraitMotionDirective } from './portraitMotion';
import type { PropertyPortfolioState } from './propertyMarket';
import type { RumorRecord } from './rumors';
import type { CrushStage, DailySocialGainEntry, SocialTier } from './social';
import type { ActorRuleProfile } from './rules/types';

export type Language = 'ar' | 'en';
export type VisualMode = 'monochrome' | 'color';

/**
 * Open, registry-backed identifiers (CK3-style data-driven IDs).
 * Concrete entries are defined in content JSON packs and validated at runtime
 * by ContentRegistry (supporting base packs + mod overlays without TS edits).
 */
export type LocationId = string;
export type NpcId = string;
export type InteractableId = string;
export type FurnitureId = string;
export type TransitStopId = string;
export type TransitLineId = string;

export type TimeSlot = 'morning' | 'commute' | 'work' | 'evening' | 'night';
export type TimeScale = 0 | 1 | 2 | 3;
export type WeekdayId = 'sun' | 'mon' | 'tue' | 'wed' | 'thu' | 'fri' | 'sat';
export type SaveSlotId = 1 | 2 | 3;

export const TIME_SLOTS: readonly TimeSlot[] = [
  'morning',
  'commute',
  'work',
  'evening',
  'night',
] as const;

export const WEEKDAY_IDS: readonly WeekdayId[] = [
  'sun',
  'mon',
  'tue',
  'wed',
  'thu',
  'fri',
  'sat',
] as const;

export type ExpressionId = 'smile_warm' | 'curious' | 'knowing' | 'encouraging';

export type InteractionChannel = 'in_person' | 'phone';

export type InteractableKind =
  | 'door'
  | 'npc'
  | 'transit'
  | 'shop'
  | 'object'
  | 'bed';

export type InteractableModalTarget =
  | 'newspaper'
  | 'shop'
  | 'shopfront'
  | 'barber_salon'
  | 'transit_map'
  | 'office';

export type NpcServiceKind =
  | 'barber'
  | 'tailor'
  | 'furnishings'
  | 'shopfront'
  | 'office_shift'
  | 'newspaper'
  | 'pension_lodging'
  | 'landlord_lease';

export interface NpcServiceOffering {
  kind: NpcServiceKind;
  venueLocationId: LocationId;
  modalTarget?: InteractableModalTarget;
  jobId?: string;
  propertyId?: string;
  pricePiasters?: number;
  label: BilingualText;
  openMinute: number;
  closeMinute: number;
  closedOnFriday?: boolean;
}

export interface DialogueServiceAction {
  id: string;
  kind: NpcServiceKind;
  modalTarget?: InteractableModalTarget;
  venueLocationId: LocationId;
  jobId?: string;
  propertyId?: string;
  pricePiasters?: number;
  label: BilingualText;
  available: boolean;
  unavailableReason?: BilingualText;
}

export type InteractableAction =
  | {
      type: 'portal';
      targetLocation: LocationId;
      requiresPropertyAccess?: LocationId;
      requiresPensionStay?: boolean;
      requiresNpcHomeInvite?: LocationId;
      lockedNotice?: BilingualText;
    }
  | {
      type: 'venue_access';
      interiorLocation?: LocationId;
      fallbackModal?: InteractableModalTarget;
      venueId?: LocationId;
      requiresPropertyAccess?: LocationId;
      requiresPensionStay?: boolean;
      requiresNpcHomeInvite?: LocationId;
      lockedNotice?: BilingualText;
    }
  | {
      type: 'talk_npc';
      npcId: NpcId;
    }
  | {
      type: 'open_modal';
      modal: InteractableModalTarget;
      venueId?: LocationId;
    }
  | {
      type: 'open_transit_map';
      stopId: TransitStopId;
    }
  | {
      type: 'transit_work';
    }
  | {
      type: 'sleep_rest';
    };

export interface Point2D {
  x: number;
  z: number;
}

export type SceneArchetype =
  | 'exterior_hara'
  | 'exterior_street'
  | 'exterior_villa'
  | 'exterior_downtown'
  | 'staircase_sectional'
  | 'residence_hara'
  | 'residence_apartment'
  | 'residence_villa'
  | 'venue_interior';

export type VenueInteriorKind =
  | 'barber'
  | 'tailor'
  | 'furnishings'
  | 'shopfront'
  | 'ahwa'
  | 'office_archives'
  | 'office_accounts'
  | 'office_press'
  | 'pension_lobby'
  | 'pension_room'
  | 'npc_home';

export interface VenueInteriorProfile {
  kind: VenueInteriorKind;
  /** Optional legacy/fallback display metadata; real staff come from cairo_cast.json */
  hostName?: BilingualText;
  hostVariant?: 'bawab' | 'abdo' | 'player' | 'amina' | 'nadia' | 'umm_ibrahim';
  /** Data-driven NPC IDs who staff this interior when on shift */
  staffNpcIds?: NpcId[];
  /** Optional office job ID bound to this interior */
  jobId?: string;
  wallTone?: string;
  accentTone?: string;
}

export interface LocationDefinition {
  id: LocationId;
  name: BilingualText;
  /** Neutral architectural name shown when player does NOT own/lease this residence */
  unownedName?: BilingualText;
  /** Warm personal name shown ONLY when player owns/leases this residence */
  ownedName?: BilingualText;
  districtId?: string;
  sceneArchetype?: SceneArchetype;
  isExterior: boolean;
  canFurnish?: boolean;
  /** Optional interior location ID for exterior venues/doors */
  interiorLocationId?: LocationId;
  /** Default exterior exit location for interiors */
  exitLocationId?: LocationId;
  onVisitFlag?: string;
  spawnPosition: Point2D;
  returnPositions?: Record<string, Point2D>;
  lockedNotice?: BilingualText;
  venueProfile?: VenueInteriorProfile;
}

export interface InteractableDefinition {
  id: InteractableId;
  location: LocationId;
  kind: InteractableKind;
  position: Point2D;
  interactionRadius: number;
  supportedChannels: readonly InteractionChannel[];
  action?: InteractableAction;
  iconKey?: string;
  label?: BilingualText;
  /** Shown ONLY if the player owns/leases the referenced property */
  ownedLabel?: BilingualText;
  /** Shown when the player does NOT own/lease the referenced property */
  unownedLabel?: BilingualText;
  dynamicPositionFurnitureId?: FurnitureId;
}

export interface NpcNeedsState {
  energy: number;
  sustenance: number;
  duty: number;
  social: number;
  leisure: number;
}

export type NpcMood =
  | 'energetic'
  | 'content'
  | 'busy_focused'
  | 'tired'
  | 'sociable'
  | 'relaxed_friday';

export type NpcUtilityBehavior =
  | 'schedule_station'
  | 'tend_need'
  | 'approach_player'
  | 'socialize_npc'
  | 'depart_portal';

export type NpcIntentPhase =
  | 'arriving'
  | 'performing_activity'
  | 'tending_station'
  | 'socializing'
  | 'departing_to_exit';

export interface NpcLiveRuntimeState {
  npcId: NpcId;
  location: LocationId;
  position: Point2D;
  targetPosition: Point2D;
  needs: NpcNeedsState;
  mood?: NpcMood;
  activeBehavior?: NpcUtilityBehavior;
  facingX?: 1 | -1;
  pathWaypoints?: Point2D[];
  socialPartnerId?: NpcId | null;
  socialChatRemainingMinutes?: number;
  activeGoalId: string;
  activeGoalLabel: BilingualText;
  intentPhase: NpcIntentPhase;
  nextLocationId: LocationId | null;
  nextDestinationLabel: BilingualText | null;
  availability: NpcAvailability;
  isOnDuty: boolean;
  lastUpdatedMinute: number;
}

export type DossierDecision = 'approve' | 'reject';

export interface BilingualText {
  ar: string;
  en: string;
}

export interface FurnitureItem {
  id: FurnitureId;
  x: number;
  z: number;
}

export interface FurnitureShopItem {
  id: FurnitureId;
  pricePiasters: number;
  defaultX: number;
  defaultZ: number;
  name: BilingualText;
  description: BilingualText;
}

export type BeliefSource = 'witnessed' | 'told' | 'newspaper' | 'rumor';

export interface WorldEvent {
  id: string;
  type: string;
  day: number;
  timeSlot: TimeSlot;
  location: LocationId;
  actors: string[];
  witnesses: string[];
  tags: string[];
}

export interface CharacterBelief {
  observerId: string;
  proposition: string;
  value: string | boolean | number;
  source: BeliefSource;
  confidence: number;
  observedDay: number;
}

export interface RelationshipRecord {
  fromId: string;
  toId: string;
  familiarity: number;
  affection: number;
  trust: number;
  respect: number;
  tags: string[];
}

export type NarrativeEffect =
  | { type: 'add_flag'; flag: string }
  | {
      type: 'record_belief';
      observerId: string;
      proposition: string;
      value: string | boolean | number;
      source: BeliefSource;
      confidence?: number;
    }
  | {
      type: 'adjust_relationship';
      fromId: string;
      toId: string;
      familiarityDelta?: number;
      affectionDelta?: number;
      trustDelta?: number;
      respectDelta?: number;
      addTag?: string;
    }
  | { type: 'adjust_energy'; delta: number }
  | { type: 'adjust_piasters'; delta: number };

export type NarrativeLayer = 'ink' | 'storylet' | 'pool' | 'composed';

export interface DialogueChoiceView {
  id: string;
  index: number;
  label: BilingualText;
}

export interface ActiveDialogue {
  lineId: string;
  speakerId: string;
  expression: ExpressionId;
  text: BilingualText;
  channel?: InteractionChannel;
  npcPositionOverride?: Point2D;
  layer?: NarrativeLayer;
  sceneId?: string;
  choices?: DialogueChoiceView[];
  canContinue?: boolean;
  realizedByByok?: boolean;
  speakerActor?: ActorEntity;
  socialTier?: SocialTier;
  /** Internal only — NEVER displayed as a badge or label in the UI! */
  crushStage?: CrushStage;
  /** Drives the Portrait & Motion Framework API (blush, gaze, posture, subtle body language) */
  motionDirective?: PortraitMotionDirective;
  /** Context-gated merchant / barber / tailor / office-shift services offered by this live NPC */
  availableServices?: DialogueServiceAction[];
  rumorId?: string;
  proactiveReason?:
    | 'shop_welcome'
    | 'memory_followup'
    | 'milestone_congrats'
    | 'rumor'
    | 'crush'
    | 'checkin';
  activeFollowUpHookId?: string;
  npcMood?: NpcMood;
  npcAvailability?: NpcAvailability;
  npcActivity?: BilingualText;
  /** Real private home interior location ID of this NPC (when applicable) */
  npcHomeLocationId?: LocationId;
  /** True when the player already has an invitation to visit this NPC's home */
  alreadyInvitedToHome?: boolean;
}

export interface StatusNotice {
  id: number;
  text: string;
  tone: 'info' | 'warning' | 'success';
}

export interface JobDefinition {
  id: string;
  flag: string;
  dailyWagePiasters: number;
  energyCost: number;
  commuteMinutes: number;
  officeDistrict: BilingualText;
  /** Enterable 3D office interior location ID */
  officeLocationId?: LocationId;
  /** Nearest transit stop ID to reach this office */
  officeTransitStopId?: TransitStopId;
  /** Living supervisor/colleague NPC who receives dossiers inside the office */
  supervisorNpcId?: NpcId;
  title: BilingualText;
  employer: BilingualText;
  summary: BilingualText;
  requirements: BilingualText;
}

export interface OfficeDossier {
  id: string;
  jobId: string;
  refCode: string;
  title: BilingualText;
  sender: BilingualText;
  body: BilingualText;
  stampLabel: BilingualText;
  correctAction: DossierDecision;
  reason: BilingualText;
}

export interface OfficeBanterChoice {
  id: string;
  label: BilingualText;
  reply: BilingualText;
  bonusPiasters: number;
  energyDelta: number;
}

export interface OfficeInterruption {
  id: string;
  speakerId: string;
  expression: ExpressionId;
  line: BilingualText;
  choices: OfficeBanterChoice[];
}

export interface OfficeShiftSummary {
  jobId: string;
  totalDossiers: number;
  correctCount: number;
  baseWagePiasters: number;
  accuracyBonusPiasters: number;
  banterBonusPiasters: number;
  totalEarnedPiasters: number;
  energyDelta: number;
}

export interface SimulationState {
  day: number;
  minuteOfDay?: number;
  timeSlot: TimeSlot;
  timeScale?: TimeScale;
  energy: number;
  piasters: number;
  rentAmountPiasters: number;
  nextRentDay: number;
  rentOverdue: boolean;
  activeJobId: string | null;
  jobHiredDay: number | null;
  workedDay: number;
  shiftsCompleted: number;
  flags: string[];
  seenLineIds: string[];
  dialogueSeed: number;
  lastReadPaperDay: number;
  propertyPortfolio: PropertyPortfolioState;
  location: LocationId;
  furniture: FurnitureItem[];
  language: Language;
  visualMode: VisualMode;
  events?: WorldEvent[];
  beliefs?: CharacterBelief[];
  relationships?: RelationshipRecord[];
  completedInkScenes?: string[];
  completedStoryletIds?: string[];
  knowledgeLedger?: KnowledgeEntry[];
  dailySocialGains?: DailySocialGainEntry[];
  rumors?: RumorRecord[];
  proactiveInitiatedKeys?: string[];
  recentClauseIds?: string[];
  playerName?: string;
  playerRuleProfile?: ActorRuleProfile;
  hasCompletedOnboarding?: boolean;
  ownedWardrobeIds?: string[];
  discoveredBarberIds?: string[];
  currentBarberId?: string | null;
  npcRuntimeStates?: Record<NpcId, NpcLiveRuntimeState>;
  npcMemories?: NpcMemoryRecord[];
  /** Day number through which the player has paid for a nightly stay at the Cairo pension */
  pensionPaidUntilDay?: number;
  /** Real NPC home interior location IDs to which the player has earned a visit invitation */
  invitedNpcHomeIds?: LocationId[];
}
