import type { ActorEntity } from './cast';
import type { KnowledgeEntry } from './knowledge';
import type { NpcAvailability } from './lifeMatrix';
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

export type TimeSlot = 'morning' | 'commute' | 'work' | 'evening' | 'night';
export type SaveSlotId = 1 | 2 | 3;

export const TIME_SLOTS: readonly TimeSlot[] = [
  'morning',
  'commute',
  'work',
  'evening',
  'night',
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
  | 'barber_salon';

export type InteractableAction =
  | {
      type: 'portal';
      targetLocation: LocationId;
      requiresPropertyAccess?: LocationId;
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
      type: 'transit_work';
    }
  | {
      type: 'sleep_rest';
    };

export interface Point2D {
  x: number;
  z: number;
}

export interface VenueInteriorProfile {
  kind: 'barber' | 'tailor';
  hostName: BilingualText;
  hostVariant: 'bawab' | 'abdo' | 'player' | 'amina' | 'nadia' | 'umm_ibrahim';
  wallTone?: string;
  accentTone?: string;
}

export interface LocationDefinition {
  id: LocationId;
  name: BilingualText;
  isExterior: boolean;
  canFurnish?: boolean;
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
  dynamicPositionFurnitureId?: FurnitureId;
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
  crushStage?: CrushStage;
  rumorId?: string;
  proactiveReason?: 'rumor' | 'crush' | 'checkin';
  npcAvailability?: NpcAvailability;
  npcActivity?: BilingualText;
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
  timeSlot: TimeSlot;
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
}
