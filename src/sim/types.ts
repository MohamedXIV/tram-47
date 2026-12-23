import type { ActorEntity } from './cast';
import type { KnowledgeEntry } from './knowledge';
import type { NpcAvailability } from './lifeMatrix';
import type { PropertyPortfolioState } from './propertyMarket';
import type { DailySocialGainEntry, SocialTier } from './social';
import type { ActorRuleProfile } from './rules/types';

export type Language = 'ar' | 'en';
export type VisualMode = 'monochrome' | 'color';
export type LocationId =
  | 'hara_alley'
  | 'hara_room'
  | 'street'
  | 'staircase'
  | 'apartment'
  | 'villa_garden'
  | 'villa_salon';
export type TimeSlot = 'morning' | 'commute' | 'work' | 'evening' | 'night';
export type SaveSlotId = 1 | 2 | 3;

export const TIME_SLOTS: readonly TimeSlot[] = [
  'morning',
  'commute',
  'work',
  'evening',
  'night',
] as const;

export type NpcId =
  | 'moallem_abdo'
  | 'umm_ibrahim'
  | 'amm_hassan'
  | 'madame_amina'
  | 'nadia';
export type ExpressionId = 'smile_warm' | 'curious' | 'knowing' | 'encouraging';

export type InteractionChannel = 'in_person' | 'phone';

export type InteractableId =
  | 'hara_room_door'
  | 'hara_tram_gate'
  | 'hara_news_board'
  | 'moallem_abdo'
  | 'umm_ibrahim'
  | 'hara_exit_door'
  | 'hara_bed'
  | 'hara_newspaper_crate'
  | 'tram_stop'
  | 'building_door'
  | 'street_to_hara_gate'
  | 'amm_hassan'
  | 'madame_amina'
  | 'nadia'
  | 'newspaper_stand'
  | 'zamalek_shop'
  | 'neighborhood_shopfront'
  | 'staircase_street_door'
  | 'staircase_apt_door'
  | 'apt_exit_door'
  | 'apt_bed'
  | 'apt_newspaper_table'
  | 'villa_salon_door'
  | 'villa_street_gate'
  | 'villa_exit_door'
  | 'villa_bed'
  | 'villa_newspaper_desk';

export type InteractableKind =
  | 'door'
  | 'npc'
  | 'transit'
  | 'shop'
  | 'object'
  | 'bed';

export interface Point2D {
  x: number;
  z: number;
}

export interface InteractableDefinition {
  id: InteractableId;
  location: LocationId;
  kind: InteractableKind;
  position: Point2D;
  interactionRadius: number;
  supportedChannels: readonly InteractionChannel[];
}

export type FurnitureId =
  | 'radio_table'
  | 'armchair'
  | 'rug'
  | 'brass_lamp'
  | 'bookshelf'
  | 'gramophone';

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
  id: Exclude<FurnitureId, 'radio_table' | 'armchair' | 'rug'>;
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

export type NarrativeLayer = 'ink' | 'storylet' | 'pool';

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
  layer?: NarrativeLayer;
  sceneId?: string;
  choices?: DialogueChoiceView[];
  canContinue?: boolean;
  realizedByByok?: boolean;
  speakerActor?: ActorEntity;
  socialTier?: SocialTier;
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
  playerName?: string;
  playerRuleProfile?: ActorRuleProfile;
  hasCompletedOnboarding?: boolean;
  ownedWardrobeIds?: string[];
  discoveredBarberIds?: string[];
  currentBarberId?: string | null;
}
