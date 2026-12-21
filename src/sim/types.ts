export type Language = 'ar' | 'en';
export type VisualMode = 'monochrome' | 'color';
export type LocationId = 'street' | 'apartment';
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

export type InteractableId =
  | 'tram_stop'
  | 'building_door'
  | 'amm_hassan'
  | 'newspaper_stand'
  | 'zamalek_shop'
  | 'apt_exit_door'
  | 'apt_bed'
  | 'apt_newspaper_table';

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

export interface ActiveDialogue {
  lineId: string;
  speakerId: string;
  expression: ExpressionId;
  text: BilingualText;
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
  location: LocationId;
  furniture: FurnitureItem[];
  language: Language;
  visualMode: VisualMode;
}
