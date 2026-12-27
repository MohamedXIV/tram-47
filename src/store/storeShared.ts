import { getActiveContentRegistry } from '../sim/contentRegistry';
import type { CreationStudioPack } from '../sim/creationStudio';
import storyletsRaw from '../../content/dialogue/storylets/neighborhood_storylets.json';
import furnitureShopRaw from '../../content/items/furniture_shop.json';
import officeContentRaw from '../../content/jobs/office_dossiers.json';
import starterJobsRaw from '../../content/jobs/starter_jobs.json';
import newspaperRaw from '../../content/newspaper/editions.json';
import cairoPropertiesRaw from '../../content/properties/cairo_properties.json';
import wardrobeAndBarbersRaw from '../../content/shops/wardrobe_and_barbers.json';
import type { ByokSettings } from '../narrative/byokRealizer';
import type { ProactiveChoiceDef } from '../narrative/dialogueComposer';
import type { InkSceneRunner } from '../narrative/inkRunner';
import {
  type DialoguePool,
  FurnitureShopCatalogSchema,
  JobCatalogSchema,
  NewspaperContentSchema,
  OfficeContentSchema,
  PropertyCatalogSchema,
  type Storylet,
  StoryletCatalogSchema,
} from '../narrative/schema';
import type { ActorEntity } from '../sim/cast';
import type { NearbyInteractionTarget } from '../sim/interactions';
import {
  knowsFact,
  type DirectionInquiryResult,
  type KnowledgeEntry,
  type WayfindingPlaceId,
} from '../sim/knowledge';
import {
  cloneNpcMemories,
  type NpcMemoryRecord,
} from '../sim/npcMemory';
import type { ProactivePrompt } from '../sim/proactiveInitiation';
import {
  createEmptyPropertyPortfolio,
  DEFAULT_STARTING_PROPERTY_ID,
  getPropertyById,
  type PropertyPortfolioState,
  type PropertyUnit,
  summarizeWeeklyPropertyCashflow,
} from '../sim/propertyMarket';
import {
  buildInitialPlayerProfile,
  buildPlayerRuleContext,
  createDefaultCharacterDraft,
  deriveEffectiveSocialTitle,
  type ActorRuleProfile,
  type AppearanceSlot,
  type AppearanceUnlockDefinition,
  type CharacterCreationDraft,
  type CivilGradeDefinition,
  type ResolvedPlayerVisuals,
  type RulePack,
  type RulePackPatch,
  type SocialTitleDefinition,
  type StatBreakdown,
} from '../sim/rules';
import type { RumorRecord } from '../sim/rumors';
import type { DailySocialGainEntry } from '../sim/social';
import type {
  ActiveDialogue,
  CharacterBelief,
  DialogueServiceAction,
  FurnitureId,
  FurnitureItem,
  FurnitureShopItem,
  InteractableId,
  InteractionChannel,
  JobDefinition,
  Language,
  LocationId,
  NpcId,
  NpcLiveRuntimeState,
  OfficeShiftSummary,
  Point2D,
  RelationshipRecord,
  SimulationState,
  StatusNotice,
  TimeScale,
  TimeSlot,
  TransitStopId,
  VisualMode,
  WorldEvent,
} from '../sim/types';
import {
  WardrobeAndBarbersCatalogSchema,
  type WardrobeAndBarbersCatalog,
} from '../sim/wardrobeAndBarbers';

export type StoreSet = (
  partial:
    | GameStoreState
    | Partial<GameStoreState>
    | ((state: GameStoreState) => GameStoreState | Partial<GameStoreState>)
) => void;
export type StoreGet = () => GameStoreState;

/**
 * Live proxy over ContentRegistry dialogue pools (auto-discovered from
 * content/dialogue/pools/*.json + active mod patches).
 */
export const npcDialoguePools: Record<NpcId, DialoguePool> = new Proxy(
  {} as Record<NpcId, DialoguePool>,
  {
    get(_target, prop: string | symbol) {
      if (typeof prop !== 'string') return undefined;
      return getActiveContentRegistry().dialoguePoolsByNpcId[prop];
    },
    ownKeys() {
      return Object.keys(getActiveContentRegistry().dialoguePoolsByNpcId);
    },
    getOwnPropertyDescriptor(_target, prop: string | symbol) {
      if (typeof prop !== 'string') return undefined;
      const val = getActiveContentRegistry().dialoguePoolsByNpcId[prop];
      if (!val) return undefined;
      return { configurable: true, enumerable: true, value: val };
    },
  }
);

export const neighborhoodStorylets = StoryletCatalogSchema.parse(storyletsRaw);
export const starterJobsCatalog: JobDefinition[] =
  JobCatalogSchema.parse(starterJobsRaw).jobs;
export const newspaperContent = NewspaperContentSchema.parse(newspaperRaw);
export const officeContent = OfficeContentSchema.parse(officeContentRaw);
export const furnitureShopCatalog: FurnitureShopItem[] =
  FurnitureShopCatalogSchema.parse(furnitureShopRaw).items;
export const propertyCatalog: PropertyUnit[] =
  PropertyCatalogSchema.parse(cairoPropertiesRaw).properties;
export const wardrobeAndBarbersCatalog: WardrobeAndBarbersCatalog =
  WardrobeAndBarbersCatalogSchema.parse(wardrobeAndBarbersRaw);

export const storeSeq = { notice: 1, event: 1 };

export function resolveVocativeAddressForNpc(params: {
  socialTitle: SocialTitleDefinition;
  playerName: string;
  npcKnowsPlayerName: boolean;
}): { ar: string; en: string } {
  const cleanName = params.npcKnowsPlayerName ? params.playerName.trim() : '';
  const id = params.socialTitle.id;
  if (id === 'pasha') {
    return cleanName
      ? { ar: `يا ${cleanName} باشا`, en: `${cleanName} Pasha` }
      : { ar: 'يا باشا', en: 'Pasha' };
  }
  if (id === 'bey_1st' || id === 'bey_2nd') {
    return cleanName
      ? { ar: `يا ${cleanName} بيه`, en: `${cleanName} Bey` }
      : { ar: 'يا بيه', en: 'Bey' };
  }
  if (id === 'effendi') {
    return cleanName
      ? { ar: `يا ${cleanName} أفندي`, en: `${cleanName} Effendi` }
      : { ar: 'يا أفندي', en: 'Effendi' };
  }
  if (id === 'none') {
    return cleanName
      ? { ar: `يا أستاذ ${cleanName}`, en: cleanName }
      : { ar: 'يا أستاذ', en: 'my friend' };
  }
  return cleanName
    ? {
        ar: `${params.socialTitle.honorific.ar} ${cleanName}`,
        en: `${params.socialTitle.honorific.en} ${cleanName}`,
      }
    : {
        ar: params.socialTitle.honorific.ar,
        en: params.socialTitle.honorific.en,
      };
}

export function interpolateDialogueAddress(
  text: { ar: string; en: string },
  address: { ar: string; en: string }
): { ar: string; en: string } {
  return {
    ar: text.ar.replace(/\{address\}|<<address>>/g, address.ar),
    en: text.en.replace(/\{address\}|<<address>>/g, address.en),
  };
}

export function getCurrentDialogueAddress(
  state: Pick<
    GameStoreState,
    | 'playerRuleProfile'
    | 'piasters'
    | 'propertyPortfolio'
    | 'knowledgeLedger'
    | 'activeRulePack'
    | 'playerName'
  >,
  speakerId: string
): { ar: string; en: string } {
  const ctx = buildPlayerRuleContext({
    profile: state.playerRuleProfile,
    piasters: state.piasters,
    propertyPortfolio: state.propertyPortfolio,
    knowledgeLedger: state.knowledgeLedger,
  });
  const effectiveTitle = deriveEffectiveSocialTitle(ctx, state.activeRulePack);
  const npcKnowsPlayerName = knowsFact(
    state.knowledgeLedger,
    speakerId,
    'player',
    'name'
  );
  return resolveVocativeAddressForNpc({
    socialTitle: effectiveTitle,
    playerName: state.playerName,
    npcKnowsPlayerName,
  });
}

export const dialogueRuntime: {
  activeInkRunner: { sceneId: string; runner: InkSceneRunner } | null;
  activeStorylet: Storylet | null;
  activeProactiveChoices: ProactiveChoiceDef[] | null;
  activeFollowUpHookId: string | null;
} = {
  activeInkRunner: null,
  activeStorylet: null,
  activeProactiveChoices: null,
  activeFollowUpHookId: null,
};

export function deriveNetWeeklyRentDue(portfolio: PropertyPortfolioState): number {
  const cashflow = summarizeWeeklyPropertyCashflow(portfolio, propertyCatalog);
  return Math.max(0, -cashflow.netWeeklyDelta);
}

export function clonePortfolio(portfolio: PropertyPortfolioState): PropertyPortfolioState {
  return {
    primaryResidenceId: portfolio.primaryResidenceId,
    lastWeeklySettlementDay: portfolio.lastWeeklySettlementDay,
    holdings: portfolio.holdings.map((h) => ({
      ...h,
      subletTenant: h.subletTenant
        ? {
            ...h.subletTenant,
            tenantName: { ...h.subletTenant.tenantName },
          }
        : null,
      commercialOps: h.commercialOps ? { ...h.commercialOps } : null,
    })),
  };
}

export function cloneRuleProfile(profile: ActorRuleProfile): ActorRuleProfile {
  return {
    ...profile,
    baseAttributes: { ...profile.baseAttributes },
    traits: [...profile.traits],
    extraTags: profile.extraTags ? [...profile.extraTags] : undefined,
    temporaryModifiers: profile.temporaryModifiers
      ? profile.temporaryModifiers.map((m) => ({
          ...m,
          sourceLabel: m.sourceLabel ? { ...m.sourceLabel } : undefined,
        }))
      : undefined,
    equippedAppearances: profile.equippedAppearances
      ? { ...profile.equippedAppearances }
      : undefined,
  };
}

export const DEFAULT_INITIAL_RULE_PROFILE: ActorRuleProfile =
  buildInitialPlayerProfile(createDefaultCharacterDraft()).profile;

export function extractSimulationState(state: GameStoreState): SimulationState {
  return {
    day: state.day,
    minuteOfDay: state.minuteOfDay,
    timeScale: state.timeScale,
    timeSlot: state.timeSlot,
    energy: state.energy,
    piasters: state.piasters,
    rentAmountPiasters: state.rentAmountPiasters,
    nextRentDay: state.nextRentDay,
    rentOverdue: state.rentOverdue,
    activeJobId: state.activeJobId,
    jobHiredDay: state.jobHiredDay,
    workedDay: state.workedDay,
    shiftsCompleted: state.shiftsCompleted,
    flags: [...state.flags],
    seenLineIds: [...state.seenLineIds],
    dialogueSeed: state.dialogueSeed,
    lastReadPaperDay: state.lastReadPaperDay,
    propertyPortfolio: clonePortfolio(state.propertyPortfolio),
    location: state.location,
    furniture: state.furniture.map((item) => ({ ...item })),
    language: state.language,
    visualMode: state.visualMode,
    events: state.events.map((e) => ({
      ...e,
      actors: [...e.actors],
      witnesses: [...e.witnesses],
      tags: [...e.tags],
    })),
    beliefs: state.beliefs.map((b) => ({ ...b })),
    relationships: state.relationships.map((r) => ({
      ...r,
      tags: [...r.tags],
    })),
    completedInkScenes: [...state.completedInkScenes],
    completedStoryletIds: [...state.completedStoryletIds],
    knowledgeLedger: state.knowledgeLedger.map((k) => ({ ...k })),
    dailySocialGains: state.dailySocialGains.map((g) => ({ ...g })),
    rumors: state.rumors.map((r) => ({
      ...r,
      text: { ...r.text },
      knownByNpcIds: [...r.knownByNpcIds],
      tags: [...r.tags],
    })),
    proactiveInitiatedKeys: [...state.proactiveInitiatedKeys],
    recentClauseIds: [...state.recentClauseIds],
    playerName: state.playerName,
    playerRuleProfile: cloneRuleProfile(state.playerRuleProfile),
    hasCompletedOnboarding: state.hasCompletedOnboarding,
    ownedWardrobeIds: [...state.ownedWardrobeIds],
    discoveredBarberIds: [...state.discoveredBarberIds],
    currentBarberId: state.currentBarberId,
    npcMemories: cloneNpcMemories(state.npcMemories),
    pensionPaidUntilDay: state.pensionPaidUntilDay,
    invitedNpcHomeIds: [...state.invitedNpcHomeIds],
  };
}

export interface GameStoreState {
  language: Language;
  visualMode: VisualMode;
  soundMuted: boolean;
  propertyPortfolio: PropertyPortfolioState;
  location: LocationId;
  playerPosition: Point2D;
  nearbyInteractableId: InteractableId | null;
  nearbyPasserby: ActorEntity | null;
  nearbyTargets: NearbyInteractionTarget[];
  day: number;
  minuteOfDay: number;
  timeScale: TimeScale;
  timeSlot: TimeSlot;
  npcRuntimeStates: Record<NpcId, NpcLiveRuntimeState>;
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
  events: WorldEvent[];
  beliefs: CharacterBelief[];
  relationships: RelationshipRecord[];
  completedInkScenes: string[];
  completedStoryletIds: string[];
  knowledgeLedger: KnowledgeEntry[];
  npcMemories: NpcMemoryRecord[];
  pensionPaidUntilDay: number;
  invitedNpcHomeIds: LocationId[];
  dailySocialGains: DailySocialGainEntry[];
  rumors: RumorRecord[];
  proactiveInitiatedKeys: string[];
  pendingProactivePrompt: ProactivePrompt | null;
  recentClauseIds: string[];
  playerName: string;
  playerRuleProfile: ActorRuleProfile;
  activeRulePack: RulePack;
  activeModPatches: RulePackPatch[];
  hasCompletedOnboarding: boolean;
  ownedWardrobeIds: string[];
  discoveredBarberIds: string[];
  currentBarberId: string | null;
  activeDialogue: ActiveDialogue | null;
  mainMenuOpen: boolean;
  creationStudioOpen: boolean;
  creationStudioPack: CreationStudioPack;
  barberSalonOpen: boolean;
  activeSalonVenueId: LocationId | null;
  transitMapOpen: boolean;
  activeTransitStopId: TransitStopId | null;
  newspaperOpen: boolean;
  officeOpen: boolean;
  shopOpen: boolean;
  shopfrontOpen: boolean;
  savesOpen: boolean;
  settingsOpen: boolean;
  characterCreationOpen: boolean;
  rankSheetOpen: boolean;
  byokSettings: ByokSettings;
  furnishMode: boolean;
  selectedFurnitureId: FurnitureId | null;
  furniture: FurnitureItem[];
  statusNotice: StatusNotice | null;

  toggleLanguage: () => void;
  toggleVisualMode: () => void;
  toggleSoundMuted: () => void;
  setNearbyInteractable: (
    id: InteractableId | null,
    position: Point2D
  ) => void;
  setNearbyTargets: (
    targets: NearbyInteractionTarget[],
    position: Point2D
  ) => void;
  syncPlayerPosition: (position: Point2D, npcPositionOverride?: Point2D) => void;
  setNearbyPasserby: (actor: ActorEntity | null, position: Point2D) => void;
  interactWith: (
    id: InteractableId,
    position: Point2D,
    channel?: InteractionChannel
  ) => boolean;
  setLocation: (loc: LocationId) => void;

  // Unified Composed Property & Tenancy Actions (D-12)
  leaseProperty: (propertyId: string, setAsPrimary?: boolean) => boolean;
  buyProperty: (propertyId: string, setAsPrimary?: boolean) => boolean;
  setPrimaryHome: (propertyId: string) => boolean;
  terminateLease: (propertyId: string) => boolean;
  rentOutProperty: (propertyId: string) => boolean;
  vacatePropertyTenant: (propertyId: string) => boolean;
  buyCommercialUnitStock: (propertyId: string, units: number) => boolean;
  operateCommercialProperty: (propertyId: string) => boolean;
  bookPensionNight: (costPiasters?: number) => boolean;

  advanceTime: () => void;
  setTimeScale: (scale: TimeScale) => void;
  tickRealTimeClock: (renderDtSeconds: number) => void;
  openTransitMap: (stopId?: TransitStopId) => void;
  closeTransitMap: () => void;
  boardTransitToStop: (targetStopId: TransitStopId) => boolean;
  openNewspaper: () => void;
  closeNewspaper: () => void;
  openOffice: () => void;
  closeOffice: () => void;
  completeOfficeShift: (summary: OfficeShiftSummary) => void;
  openShop: () => void;
  closeShop: () => void;
  buyFurniture: (itemId: FurnitureShopItem['id']) => boolean;
  openShopfront: () => void;
  closeShopfront: () => void;
  openSaves: () => void;
  closeSaves: () => void;
  openSettings: () => void;
  closeSettings: () => void;
  openCharacterCreation: () => void;
  closeCharacterCreation: () => void;
  openRankSheet: () => void;
  closeRankSheet: () => void;
  openMainMenu: () => void;
  closeMainMenu: () => void;
  openCreationStudio: () => void;
  closeCreationStudio: () => void;
  saveCreationStudioPack: (pack: CreationStudioPack) => void;
  importCreationStudioJson: (rawJson: string) => {
    ok: boolean;
    error?: string;
  };
  loadSampleCreationStudioPack: () => void;
  resetCreationStudioPack: () => void;
  openBarberSalon: (venueId?: LocationId) => boolean;
  closeBarberSalon: () => void;
  buyClothing: (itemId: string) => boolean;
  getBarberHaircut: (barberId: string, haircutId: string) => boolean;
  discoverBarber: (barberId: string) => void;
  updateByokSettings: (next: ByokSettings) => void;
  applyForJob: (jobId: string) => void;
  payRent: () => boolean;
  talkToNpc: (
    speakerId: NpcId,
    options?: { channel?: InteractionChannel; npcPositionOverride?: Point2D }
  ) => boolean;
  talkToAmmHassan: () => void;
  askCurrentNpcAboutPlace: (placeId: WayfindingPlaceId) => DirectionInquiryResult | null;
  askCurrentNpcForRumor: () => boolean;
  checkProactiveInitiation: () => ProactivePrompt | null;
  completeProactiveApproach: (npcId: NpcId, arrivedPosition: Point2D) => boolean;
  respondToProactivePrompt: () => boolean;
  dismissProactivePrompt: () => void;
  introduceSelfToCurrentNpc: () => boolean;
  shareJobWithCurrentNpc: () => boolean;
  shareResidenceWithCurrentNpc: () => boolean;
  askCurrentNpcAboutSchedule: () => boolean;
  requestCurrentNpcHomeInvite: () => boolean;
  getBackgroundPassersby: () => ActorEntity[];
  talkToBackgroundPasserby: (actorId: string) => void;
  askBackgroundPasserbyAboutPlace: (
    actorId: string,
    placeId: WayfindingPlaceId
  ) => DirectionInquiryResult | null;
  recordKnownFact: (entry: KnowledgeEntry) => void;
  selectDialogueChoice: (choiceIndex: number) => void;
  invokeDialogueService: (service: DialogueServiceAction) => boolean;
  continueDialogue: () => void;
  closeDialogue: () => void;
  toggleFurnishMode: () => void;
  selectFurniture: (id: FurnitureId | null) => void;
  moveFurniture: (id: FurnitureId, x: number, z: number) => void;
  pushNotice: (text: string, tone?: StatusNotice['tone']) => void;
  clearNotice: () => void;
  getSimulationSnapshot: () => SimulationState;
  applyCharacterCreation: (draft: CharacterCreationDraft) => boolean;
  requestCivilPromotion: (targetGradeId?: string) => boolean;
  donateToPhilanthropy: (piastersAmount: number) => boolean;
  petitionRoyalTitle: (targetTitleId?: string) => boolean;
  equipAppearance: (slot: AppearanceSlot, unlockId: string | null) => boolean;
  importRulePackMod: (rawJson: string) => {
    ok: boolean;
    error?: string;
    packId?: string;
  };
  loadSampleRulePackMod: () => boolean;
  removeRulePackMod: (packId: string) => void;
  resetRulePackMods: () => void;
  startNewGame: (openCreator?: boolean) => void;
  markOnboardingCompleted: () => void;
  getPlayerRuleSnapshot: () => {
    effectiveTitle: SocialTitleDefinition;
    resolvedAttributes: Record<string, StatBreakdown>;
    eligiblePromotions: CivilGradeDefinition[];
    eligibleRoyalTitles: SocialTitleDefinition[];
    unlockedAppearances: AppearanceUnlockDefinition[];
    resolvedVisuals: ResolvedPlayerVisuals;
  };
  restoreSimulationState: (snapshot: SimulationState) => void;
}

export const INITIAL_PORTFOLIO = createEmptyPropertyPortfolio();
export const STARTING_PROPERTY =
  getPropertyById(propertyCatalog, DEFAULT_STARTING_PROPERTY_ID) ??
  propertyCatalog[0];
export const DEFAULT_ARRIVAL_LOCATION: LocationId =
  STARTING_PROPERTY.sceneBinding.exteriorLocation;
