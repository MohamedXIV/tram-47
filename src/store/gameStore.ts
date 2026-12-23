import {
  generateBackgroundNpcsForLocation,
  type ActorEntity,
} from '../sim/cast';
import { buildNpcDailyPlan, simulateOffscreenWorldTick } from '../sim/lifeMatrix';
import {
  applySlowBurnInteraction,
  deriveSocialTier,
  type DailySocialGainEntry,
} from '../sim/social';
import {
  advancePlaceStage,
  askActorAboutPlace,
  askNpcAboutPlace,
  createInitialKnowledgeLedger,
  getJobOfficePlaceId,
  getPlaceStage,
  isPlaceStageAtLeast,
  knowsFact,
  recordKnowledge,
  type DirectionInquiryResult,
  type KnowledgeEntry,
  type WayfindingPlaceId,
} from '../sim/knowledge';
import {
  DEFAULT_CAIRO_1947_RULE_PACK,
  SAMPLE_ALEXANDRIA_1947_MOD_PATCH,
  buildActiveRulePack,
  buildInitialPlayerProfile,
  buildPlayerRuleContext,
  createDefaultCharacterDraft,
  deriveEffectiveSocialTitle,
  deriveOfficeShiftBonus,
  derivePropertyStewardshipAdjustment,
  deriveSocialInteractionBonus,
  evaluateAppearanceUnlocks,
  listEligiblePromotions,
  listEligibleRoyalTitles,
  loadStoredModPatches,
  parseRulePackModJson,
  resolveAllAttributes,
  resolvePlayerVisuals,
  saveStoredModPatches,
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
import { create } from 'zustand';
import ammHassanRaw from '../../content/dialogue/pools/amm_hassan.json';
import madameAminaRaw from '../../content/dialogue/pools/madame_amina.json';
import moallemAbdoRaw from '../../content/dialogue/pools/moallem_abdo.json';
import nadiaRaw from '../../content/dialogue/pools/nadia.json';
import ummIbrahimRaw from '../../content/dialogue/pools/umm_ibrahim.json';
import storyletsRaw from '../../content/dialogue/storylets/neighborhood_storylets.json';
import strings from '../../content/i18n/strings.json';
import furnitureShopRaw from '../../content/items/furniture_shop.json';
import officeContentRaw from '../../content/jobs/office_dossiers.json';
import starterJobsRaw from '../../content/jobs/starter_jobs.json';
import newspaperRaw from '../../content/newspaper/editions.json';
import cairoPropertiesRaw from '../../content/properties/cairo_properties.json';
import { cairoSoundscape } from '../audio/soundscape';
import {
  type ByokSettings,
  loadByokSettings,
  realizeDialogueWithByok,
  saveByokSettings,
} from '../narrative/byokRealizer';
import type { InkSceneRunner } from '../narrative/inkRunner';
import {
  type DialoguePool,
  DialoguePoolSchema,
  FurnitureShopCatalogSchema,
  JobCatalogSchema,
  NewspaperContentSchema,
  OfficeContentSchema,
  PropertyCatalogSchema,
  type Storylet,
  StoryletCatalogSchema,
} from '../narrative/schema';
import { resolveConversationLayer } from '../narrative/storyDirector';
import { selectDialogueLine } from '../narrative/utilityPool';
import { advanceTimeSlot, formatPiasters, toArabicDigits } from '../sim/clock';
import {
  applyJobFlags,
  RENT_CYCLE_DAYS,
  STARTING_PIASTERS,
} from '../sim/economy';
import {
  evaluateInteractionGate,
  isWorldInputLocked,
  RETURN_TO_HARA_FROM_ROOM_POSITION,
  RETURN_TO_STAIRCASE_FROM_APT_POSITION,
  RETURN_TO_STREET_POSITION,
  SPAWN_POSITIONS,
} from '../sim/interactions';
import { applyNarrativeEffects, recordWorldEvent , getRelationship } from '../sim/ledgers';
import {
  buyCommercialStock,
  buyPropertyUnit,
  createInitialPropertyPortfolio,
  DEFAULT_STARTING_PROPERTY_ID,
  deriveDistrictFlagsForProperty,
  hasAccessToInteriorLocation,
  getPropertyById,
  leasePropertyUnit,
  operateCommercialUnit,
  type PropertyPortfolioState,
  type PropertyUnit,
  rentOutPropertyToNpc,
  setPrimaryResidence,
  settleWeeklyPropertyLedger,
  summarizeWeeklyPropertyCashflow,
  terminatePropertyLease,
  vacateSubletTenant,
} from '../sim/propertyMarket';
import type {
  ActiveDialogue,
  CharacterBelief,
  ExpressionId,
  FurnitureId,
  FurnitureItem,
  FurnitureShopItem,
  InteractableId,
  InteractionChannel,
  JobDefinition,
  Language,
  LocationId,
  NpcId,
  OfficeShiftSummary,
  Point2D,
  RelationshipRecord,
  SimulationState,
  StatusNotice,
  TimeSlot,
  VisualMode,
  WorldEvent,
} from '../sim/types';

export const moallemAbdoPool = DialoguePoolSchema.parse(moallemAbdoRaw);
export const ummIbrahimPool = DialoguePoolSchema.parse(ummIbrahimRaw);
export const ammHassanPool = DialoguePoolSchema.parse(ammHassanRaw);
export const madameAminaPool = DialoguePoolSchema.parse(madameAminaRaw);
export const nadiaPool = DialoguePoolSchema.parse(nadiaRaw);

export const npcDialoguePools: Record<NpcId, DialoguePool> = {
  moallem_abdo: moallemAbdoPool,
  umm_ibrahim: ummIbrahimPool,
  amm_hassan: ammHassanPool,
  madame_amina: madameAminaPool,
  nadia: nadiaPool,
};

export const neighborhoodStorylets = StoryletCatalogSchema.parse(storyletsRaw);
export const starterJobsCatalog: JobDefinition[] =
  JobCatalogSchema.parse(starterJobsRaw).jobs;
export const newspaperContent = NewspaperContentSchema.parse(newspaperRaw);
export const officeContent = OfficeContentSchema.parse(officeContentRaw);
export const furnitureShopCatalog: FurnitureShopItem[] =
  FurnitureShopCatalogSchema.parse(furnitureShopRaw).items;
export const propertyCatalog: PropertyUnit[] =
  PropertyCatalogSchema.parse(cairoPropertiesRaw).properties;

let noticeSeq = 1;
let eventSeq = 1;

// Active ephemeral runtime handles (never serialized into Dexie saves)
const NPC_INTRO_SELF_FLAGS: Partial<Record<NpcId, readonly string[]>> = {
  moallem_abdo: ['met_moallem_abdo'],
  amm_hassan: ['met_amm_hassan_intro'],
  nadia: ['met_nadia'],
  madame_amina: ['met_madame_amina'],
};

const NPC_FORMAL_NAMES: Record<NpcId, { ar: string; en: string }> = {
  moallem_abdo: { ar: 'المعلم عبده', en: 'Moallem Abdo' },
  umm_ibrahim: { ar: 'أم إبراهيم', en: 'Umm Ibrahim' },
  amm_hassan: { ar: 'عم حسن', en: 'Amm Hassan' },
  madame_amina: { ar: 'الست أمينة', en: 'Madame Amina' },
  nadia: { ar: 'نادية', en: 'Nadia' },
};

const LOCKED_INTERIOR_NOTICES: Partial<
  Record<LocationId, { ar: string; en: string }>
> = {
  hara_room: {
    ar: 'باب الغرفة مغلق — لا تملك أو تستأجر غرفة في حارة السيدة زينب حالياً.',
    en: 'The room door is locked — you do not currently lease or own a room in El-Sayeda Zeinab.',
  },
  apartment: {
    ar: 'باب الشقة مغلق — لم تستأجر أو تشتري شقة في حي الأفندية بعد. تصفّح إعلانات العقارات في الجورنال.',
    en: 'The flat door is locked — you have not leased or bought an Effendiya apartment yet. Check the Newspaper property listings.',
  },
  villa_salon: {
    ar: 'باب صالون الفيلا مغلق — لم تستأجر أو تشتري فيلا في الزمالك بعد.',
    en: 'The villa salon doors are locked — you have not leased or bought a Zamalek villa yet.',
  },
};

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

function interpolateDialogueAddress(
  text: { ar: string; en: string },
  address: { ar: string; en: string }
): { ar: string; en: string } {
  return {
    ar: text.ar.replace(/\{address\}|<<address>>/g, address.ar),
    en: text.en.replace(/\{address\}|<<address>>/g, address.en),
  };
}

function getCurrentDialogueAddress(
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

let activeInkRunner: { sceneId: string; runner: InkSceneRunner } | null = null;
let activeStorylet: Storylet | null = null;

function deriveNetWeeklyRentDue(portfolio: PropertyPortfolioState): number {
  const cashflow = summarizeWeeklyPropertyCashflow(portfolio, propertyCatalog);
  return Math.max(0, -cashflow.netWeeklyDelta);
}

function clonePortfolio(portfolio: PropertyPortfolioState): PropertyPortfolioState {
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


function cloneRuleProfile(profile: ActorRuleProfile): ActorRuleProfile {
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

const DEFAULT_INITIAL_RULE_PROFILE: ActorRuleProfile =
  buildInitialPlayerProfile(createDefaultCharacterDraft()).profile;

export function extractSimulationState(state: GameStoreState): SimulationState {
  return {
    day: state.day,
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
    playerName: state.playerName,
    playerRuleProfile: cloneRuleProfile(state.playerRuleProfile),
    hasCompletedOnboarding: state.hasCompletedOnboarding,
  };
}

interface GameStoreState {
  language: Language;
  visualMode: VisualMode;
  soundMuted: boolean;
  propertyPortfolio: PropertyPortfolioState;
  location: LocationId;
  playerPosition: Point2D;
  nearbyInteractableId: InteractableId | null;
  nearbyPasserby: ActorEntity | null;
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
  events: WorldEvent[];
  beliefs: CharacterBelief[];
  relationships: RelationshipRecord[];
  completedInkScenes: string[];
  completedStoryletIds: string[];
  knowledgeLedger: KnowledgeEntry[];
  dailySocialGains: DailySocialGainEntry[];
  playerName: string;
  playerRuleProfile: ActorRuleProfile;
  activeRulePack: RulePack;
  activeModPatches: RulePackPatch[];
  hasCompletedOnboarding: boolean;
  activeDialogue: ActiveDialogue | null;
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

  advanceTime: () => void;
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
  updateByokSettings: (next: ByokSettings) => void;
  applyForJob: (jobId: string) => void;
  payRent: () => boolean;
  talkToNpc: (speakerId: NpcId) => void;
  talkToAmmHassan: () => void;
  askCurrentNpcAboutPlace: (placeId: WayfindingPlaceId) => DirectionInquiryResult | null;
  introduceSelfToCurrentNpc: () => boolean;
  getBackgroundPassersby: () => ActorEntity[];
  talkToBackgroundPasserby: (actorId: string) => void;
  askBackgroundPasserbyAboutPlace: (
    actorId: string,
    placeId: WayfindingPlaceId
  ) => DirectionInquiryResult | null;
  recordKnownFact: (entry: KnowledgeEntry) => void;
  selectDialogueChoice: (choiceIndex: number) => void;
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

const INITIAL_PORTFOLIO = createInitialPropertyPortfolio(
  propertyCatalog,
  DEFAULT_STARTING_PROPERTY_ID
);
const STARTING_PROPERTY =
  getPropertyById(propertyCatalog, INITIAL_PORTFOLIO.primaryResidenceId) ??
  propertyCatalog[0];

export const useGameStore = create<GameStoreState>((set, get) => {
  const maybeEnhanceWithByok = (
    lineId: string,
    speakerId: string,
    baseLine: string,
    baseExpression: ExpressionId
  ) => {
    const s = get();
    if (!s.byokSettings.enabled || !s.byokSettings.apiKey.trim()) return;
    const lang = s.language;
    void realizeDialogueWithByok({
      settings: s.byokSettings,
      speakerId,
      language: lang,
      location: s.location,
      timeSlot: s.timeSlot,
      day: s.day,
      baseLine,
      baseExpression,
      beliefs: s.beliefs,
    }).then((result) => {
      if (!result.ok) return;
      const current = get().activeDialogue;
      if (!current || current.lineId !== lineId) return;
      set({
        activeDialogue: {
          ...current,
          expression: result.expression,
          text: {
            ...current.text,
            [lang]: result.text,
          },
          realizedByByok: true,
        },
      });
    });
  };

  return {
    language: 'ar',
    visualMode: 'monochrome',
    soundMuted: cairoSoundscape.isMuted(),
    propertyPortfolio: clonePortfolio(INITIAL_PORTFOLIO),
    location: STARTING_PROPERTY.sceneBinding.exteriorLocation,
    playerPosition: {
      ...SPAWN_POSITIONS[STARTING_PROPERTY.sceneBinding.exteriorLocation],
    },
    nearbyInteractableId: null,
    nearbyPasserby: null,
    day: 1,
    timeSlot: 'morning',
    energy: 100,
    piasters: STARTING_PIASTERS,
    rentAmountPiasters: deriveNetWeeklyRentDue(INITIAL_PORTFOLIO),
    nextRentDay: RENT_CYCLE_DAYS,
    rentOverdue: false,
    activeJobId: null,
    jobHiredDay: null,
    workedDay: 0,
    shiftsCompleted: 0,
    flags: [
      'unemployed',
      'countryside_newcomer',
      `resides_${STARTING_PROPERTY.districtId}`,
    ],
    seenLineIds: [],
    dialogueSeed: 47,
    lastReadPaperDay: 0,
    events: [],
    beliefs: [],
    relationships: [],
    completedInkScenes: [],
    completedStoryletIds: [],
    dailySocialGains: [],
    playerName: '',
    playerRuleProfile: cloneRuleProfile(DEFAULT_INITIAL_RULE_PROFILE),
    activeModPatches: loadStoredModPatches(),
    activeRulePack: buildActiveRulePack(loadStoredModPatches()),
    hasCompletedOnboarding: false,
    knowledgeLedger: createInitialKnowledgeLedger(
      STARTING_PROPERTY.sceneBinding.exteriorLocation,
      STARTING_PROPERTY.sceneBinding.interiorLocation
    ),
    activeDialogue: null,
    newspaperOpen: false,
    officeOpen: false,
    shopOpen: false,
    shopfrontOpen: false,
    savesOpen: false,
    settingsOpen: false,
    characterCreationOpen: false,
    rankSheetOpen: false,
    byokSettings: loadByokSettings(),
    furnishMode: false,
    selectedFurnitureId: null,
    furniture: [
      { id: 'radio_table', x: -2.2, z: 1.6 },
      { id: 'armchair', x: 1.8, z: 1.1 },
      { id: 'rug', x: 0.0, z: 0.2 },
    ],
    statusNotice: null,

    toggleLanguage: () =>
      set((state) => ({ language: state.language === 'ar' ? 'en' : 'ar' })),

    toggleVisualMode: () =>
      set((state) => ({
        visualMode: state.visualMode === 'monochrome' ? 'color' : 'monochrome',
      })),

    toggleSoundMuted: () => {
      const state = get();
      const nextMuted = !state.soundMuted;
      cairoSoundscape.setMuted(nextMuted);
      if (!nextMuted) {
        cairoSoundscape.updateAmbience(state.location, state.timeSlot);
      }
      set({ soundMuted: nextMuted });
    },

    setNearbyInteractable: (id, position) =>
      set((state) => {
        if (state.nearbyInteractableId === id) return state;
        return {
          nearbyInteractableId: id,
          playerPosition: { ...position },
        };
      }),

    setNearbyPasserby: (actor, position) =>
      set((state) => {
        if (state.nearbyPasserby?.id === actor?.id) return state;
        return {
          nearbyPasserby: actor,
          playerPosition: { ...position },
        };
      }),

    interactWith: (id, position, channel = 'in_person') => {
      const state = get();
      const locked = isWorldInputLocked(state);
      const gate = evaluateInteractionGate({
        interactableId: id,
        playerLocation: state.location,
        playerPosition: position,
        timeSlot: state.timeSlot,
        channel,
        locked,
        furniture: state.furniture,
      });

      if (!gate.allowed) {
        if (
          gate.reason === 'out_of_range' ||
          gate.reason === 'wrong_location'
        ) {
          const t = strings[state.language];
          set({
            statusNotice: {
              id: noticeSeq++,
              text: t.notices.outOfRange,
              tone: 'info',
            },
          });
        }
        return false;
      }

      set({ playerPosition: { ...position } });
      const t = strings[state.language];

      switch (id) {
        case 'hara_room_door':
          if (
            !hasAccessToInteriorLocation(
              state.propertyPortfolio,
              propertyCatalog,
              'hara_room'
            )
          ) {
            set({
              statusNotice: {
                id: noticeSeq++,
                text: LOCKED_INTERIOR_NOTICES.hara_room![state.language],
                tone: 'warning',
              },
            });
            return false;
          }
          get().setLocation('hara_room');
          return true;

        case 'hara_exit_door':
          get().setLocation('hara_alley');
          return true;

        case 'hara_tram_gate':
          get().setLocation('street');
          return true;

        case 'street_to_hara_gate':
          get().setLocation('hara_alley');
          return true;

        case 'building_door':
          get().setLocation('staircase');
          return true;

        case 'staircase_street_door':
          get().setLocation('street');
          return true;

        case 'staircase_apt_door':
          if (
            !hasAccessToInteriorLocation(
              state.propertyPortfolio,
              propertyCatalog,
              'apartment'
            )
          ) {
            set({
              statusNotice: {
                id: noticeSeq++,
                text: LOCKED_INTERIOR_NOTICES.apartment![state.language],
                tone: 'warning',
              },
            });
            return false;
          }
          get().setLocation('apartment');
          return true;

        case 'apt_exit_door':
          get().setLocation('staircase');
          return true;

        case 'villa_street_gate':
          get().setLocation('street');
          return true;

        case 'villa_salon_door':
          if (
            !hasAccessToInteriorLocation(
              state.propertyPortfolio,
              propertyCatalog,
              'villa_salon'
            )
          ) {
            set({
              statusNotice: {
                id: noticeSeq++,
                text: LOCKED_INTERIOR_NOTICES.villa_salon![state.language],
                tone: 'warning',
              },
            });
            return false;
          }
          get().setLocation('villa_salon');
          return true;

        case 'villa_exit_door':
          get().setLocation('villa_garden');
          return true;

        case 'moallem_abdo':
        case 'umm_ibrahim':
        case 'amm_hassan':
        case 'madame_amina':
        case 'nadia':
          get().talkToNpc(id);
          return true;

        case 'hara_news_board':
        case 'hara_newspaper_crate':
        case 'newspaper_stand':
        case 'apt_newspaper_table':
        case 'villa_newspaper_desk':
          get().openNewspaper();
          return true;

        case 'zamalek_shop':
          get().openShop();
          return true;

        case 'neighborhood_shopfront':
          get().openShopfront();
          return true;

        case 'tram_stop':
          if (!state.activeJobId) {
            set({
              statusNotice: {
                id: noticeSeq++,
                text: t.notices.tramNeedJob,
                tone: 'warning',
              },
            });
            return false;
          }
          if (state.timeSlot === 'night') {
            set({
              statusNotice: {
                id: noticeSeq++,
                text: t.notices.tramClosedNight,
                tone: 'info',
              },
            });
            return false;
          }
          if (state.workedDay === state.day) {
            set({
              statusNotice: {
                id: noticeSeq++,
                text: t.notices.alreadyWorked,
                tone: 'info',
              },
            });
            return false;
          }
          get().openOffice();
          return true;

        case 'hara_bed':
        case 'apt_bed':
        case 'villa_bed':
          get().advanceTime();
          return true;

        default:
          return false;
      }
    },

    setLocation: (loc) => {
      activeInkRunner = null;
      activeStorylet = null;
      cairoSoundscape.playDoorLatch();
      set((state) => {
        const nextFlags =
          loc === 'apartment' && !state.flags.includes('visited_apartment')
            ? [...state.flags, 'visited_apartment']
            : state.flags;

        let nextPos = { ...SPAWN_POSITIONS[loc] };
        if (loc === 'street' && state.location !== 'street') {
          nextPos = { ...RETURN_TO_STREET_POSITION };
        } else if (loc === 'staircase' && state.location === 'apartment') {
          nextPos = { ...RETURN_TO_STAIRCASE_FROM_APT_POSITION };
        } else if (loc === 'hara_alley' && state.location === 'hara_room') {
          nextPos = { ...RETURN_TO_HARA_FROM_ROOM_POSITION };
        }

        const nextKnowledge = advancePlaceStage(
          state.knowledgeLedger,
          'player',
          loc,
          'visited',
          'visited',
          state.day
        );
        return {
          location: loc,
          playerPosition: nextPos,
          nearbyInteractableId: null,
          flags: nextFlags,
          knowledgeLedger: nextKnowledge,
          activeDialogue: null,
          furnishMode: false,
          selectedFurnitureId: null,
        };
      });
    },

    leaseProperty: (propertyId, setAsPrimary = false) => {
      const state = get();
      const t = strings[state.language];
      const res = leasePropertyUnit({
        portfolio: state.propertyPortfolio,
        catalog: propertyCatalog,
        propertyId,
        piasters: state.piasters,
        day: state.day,
        setAsPrimary,
      });

      if (!res.allowed || !res.unit) {
        if (res.reason === 'insufficient_funds') {
          set({
            statusNotice: {
              id: noticeSeq++,
              text: t.notices.insufficientFunds,
              tone: 'warning',
            },
          });
        }
        return false;
      }

      const unit = res.unit;
      let nextFlags = [...state.flags];
      if (setAsPrimary && unit.residential) {
        nextFlags = deriveDistrictFlagsForProperty(nextFlags, unit);
      }
      if (unit.commercial && !nextFlags.includes('owns_neighborhood_shop')) {
        nextFlags.push('owns_neighborhood_shop');
      }

      const nextEvents = recordWorldEvent(state.events, {
        id: `evt_prop_lease_${unit.id}_${eventSeq++}`,
        type: 'property_leased',
        day: state.day,
        timeSlot: state.timeSlot,
        location: state.location,
        actors: ['player'],
        witnesses: ['player'],
        tags: ['property', 'lease', unit.districtId, unit.id],
      });

      cairoSoundscape.playStampThud();

      set({
        piasters: state.piasters - res.costPiasters,
        propertyPortfolio: res.portfolio,
        rentAmountPiasters: deriveNetWeeklyRentDue(res.portfolio),
        flags: nextFlags,
        events: nextEvents,
        statusNotice: {
          id: noticeSeq++,
          text: `${t.notices.propertyLeasedPrefix} ${unit.name[state.language]}`,
          tone: 'success',
        },
      });
      return true;
    },

    buyProperty: (propertyId, setAsPrimary = false) => {
      const state = get();
      const t = strings[state.language];
      const res = buyPropertyUnit({
        portfolio: state.propertyPortfolio,
        catalog: propertyCatalog,
        propertyId,
        piasters: state.piasters,
        day: state.day,
        setAsPrimary,
      });

      if (!res.allowed || !res.unit) {
        if (res.reason === 'insufficient_funds') {
          set({
            statusNotice: {
              id: noticeSeq++,
              text: t.notices.insufficientFunds,
              tone: 'warning',
            },
          });
        }
        return false;
      }

      const unit = res.unit;
      let nextFlags = [...state.flags];
      if (setAsPrimary && unit.residential) {
        nextFlags = deriveDistrictFlagsForProperty(nextFlags, unit);
      }
      if (unit.commercial && !nextFlags.includes('owns_neighborhood_shop')) {
        nextFlags.push('owns_neighborhood_shop');
      }

      const nextEvents = recordWorldEvent(state.events, {
        id: `evt_prop_buy_${unit.id}_${eventSeq++}`,
        type: 'property_purchased',
        day: state.day,
        timeSlot: state.timeSlot,
        location: state.location,
        actors: ['player'],
        witnesses: ['player'],
        tags: ['property', 'purchase', unit.districtId, unit.id],
      });

      cairoSoundscape.playStampThud();

      set({
        piasters: state.piasters - res.costPiasters,
        propertyPortfolio: res.portfolio,
        rentAmountPiasters: deriveNetWeeklyRentDue(res.portfolio),
        flags: nextFlags,
        events: nextEvents,
        statusNotice: {
          id: noticeSeq++,
          text: `${t.notices.propertyBoughtPrefix} ${unit.name[state.language]}`,
          tone: 'success',
        },
      });
      return true;
    },

    setPrimaryHome: (propertyId) => {
      const state = get();
      const t = strings[state.language];
      const res = setPrimaryResidence({
        portfolio: state.propertyPortfolio,
        catalog: propertyCatalog,
        propertyId,
      });
      if (!res.allowed || !res.unit) return false;

      const unit = res.unit;
      const nextFlags = deriveDistrictFlagsForProperty(state.flags, unit);
      const nextEvents = recordWorldEvent(state.events, {
        id: `evt_home_change_${unit.id}_${eventSeq++}`,
        type: 'primary_residence_changed',
        day: state.day,
        timeSlot: state.timeSlot,
        location: unit.sceneBinding.exteriorLocation,
        actors: ['player'],
        witnesses: ['player'],
        tags: ['residence', unit.districtId, unit.id],
      });

      activeInkRunner = null;
      activeStorylet = null;
      cairoSoundscape.playDoorLatch();

      set({
        propertyPortfolio: res.portfolio,
        rentAmountPiasters: deriveNetWeeklyRentDue(res.portfolio),
        location: unit.sceneBinding.exteriorLocation,
        playerPosition: {
          ...SPAWN_POSITIONS[unit.sceneBinding.exteriorLocation],
        },
        nearbyInteractableId: null,
        flags: nextFlags,
        events: nextEvents,
        newspaperOpen: false,
        shopfrontOpen: false,
        activeDialogue: null,
        statusNotice: {
          id: noticeSeq++,
          text: `${t.notices.movedResidencePrefix} ${unit.name[state.language]}`,
          tone: 'success',
        },
      });
      return true;
    },

    terminateLease: (propertyId) => {
      const state = get();
      const res = terminatePropertyLease({
        portfolio: state.propertyPortfolio,
        catalog: propertyCatalog,
        propertyId,
      });
      if (!res.allowed) return false;

      set({
        propertyPortfolio: res.portfolio,
        rentAmountPiasters: deriveNetWeeklyRentDue(res.portfolio),
      });
      return true;
    },

    rentOutProperty: (propertyId) => {
      const state = get();
      const t = strings[state.language];
      const res = rentOutPropertyToNpc({
        portfolio: state.propertyPortfolio,
        catalog: propertyCatalog,
        propertyId,
        day: state.day,
      });
      if (!res.allowed || !res.unit) return false;

      const holding = res.portfolio.holdings.find(
        (h) => h.propertyId === propertyId
      );
      const rentText = holding?.subletTenant
        ? formatPiasters(holding.subletTenant.weeklyRentInPiasters, state.language)
        : '';

      const nextEvents = recordWorldEvent(state.events, {
        id: `evt_sublet_${propertyId}_${eventSeq++}`,
        type: 'property_sublet_started',
        day: state.day,
        timeSlot: state.timeSlot,
        location: state.location,
        actors: ['player'],
        witnesses: ['player'],
        tags: ['property', 'sublet', propertyId],
      });

      cairoSoundscape.playStampThud();

      set({
        propertyPortfolio: res.portfolio,
        rentAmountPiasters: deriveNetWeeklyRentDue(res.portfolio),
        events: nextEvents,
        statusNotice: {
          id: noticeSeq++,
          text: `${t.notices.propertyRentedOutPrefix} ${res.unit.name[state.language]} (+${rentText})`,
          tone: 'success',
        },
      });
      return true;
    },

    vacatePropertyTenant: (propertyId) => {
      const state = get();
      const res = vacateSubletTenant({
        portfolio: state.propertyPortfolio,
        propertyId,
      });
      if (!res.allowed) return false;

      set({
        propertyPortfolio: res.portfolio,
        rentAmountPiasters: deriveNetWeeklyRentDue(res.portfolio),
      });
      return true;
    },

    buyCommercialUnitStock: (propertyId, units) => {
      const state = get();
      const t = strings[state.language];
      const res = buyCommercialStock({
        portfolio: state.propertyPortfolio,
        catalog: propertyCatalog,
        propertyId,
        units,
        piasters: state.piasters,
      });
      if (!res.allowed) {
        if (res.reason === 'insufficient_funds') {
          set({
            statusNotice: {
              id: noticeSeq++,
              text: t.notices.insufficientFunds,
              tone: 'warning',
            },
          });
        }
        return false;
      }

      set({
        piasters: state.piasters - res.costPiasters,
        propertyPortfolio: res.portfolio,
        statusNotice: {
          id: noticeSeq++,
          text: t.notices.shopRestocked,
          tone: 'success',
        },
      });
      return true;
    },

    operateCommercialProperty: (propertyId) => {
      const state = get();
      const t = strings[state.language];
      const res = operateCommercialUnit({
        portfolio: state.propertyPortfolio,
        catalog: propertyCatalog,
        propertyId,
        day: state.day,
      });
      if (!res.allowed) return false;

      const earnedText = formatPiasters(res.revenuePiasters, state.language);
      const nextEvents = recordWorldEvent(state.events, {
        id: `evt_trade_${propertyId}_${state.day}_${eventSeq++}`,
        type: 'commercial_trade_day',
        day: state.day,
        timeSlot: state.timeSlot,
        location: state.location,
        actors: ['player'],
        witnesses: ['player'],
        tags: ['business', propertyId],
      });

      cairoSoundscape.playStampThud();

      set({
        piasters: state.piasters + res.revenuePiasters,
        energy: Math.max(10, state.energy - res.energyCost),
        propertyPortfolio: res.portfolio,
        events: nextEvents,
        statusNotice: {
          id: noticeSeq++,
          text: `${t.notices.shopTradePrefix} +${earnedText}`,
          tone: 'success',
        },
      });
      return true;
    },

    advanceTime: () => {
      const state = get();
      const alreadyWorked = state.workedDay === state.day;
      const activeJob =
        !alreadyWorked && state.activeJobId
          ? starterJobsCatalog.find((j) => j.id === state.activeJobId)
          : undefined;

      const result = advanceTimeSlot({
        day: state.day,
        timeSlot: state.timeSlot,
        energy: state.energy,
        nextRentDay: state.nextRentDay,
        rentOverdue: state.rentOverdue,
        activeJobId: alreadyWorked ? null : state.activeJobId,
        flags: state.flags,
        piasters: state.piasters,
        jobDailyWagePiasters: activeJob?.dailyWagePiasters,
        jobEnergyCost: activeJob?.energyCost,
      });

      const t = strings[state.language];
      let notice: StatusNotice | null = state.statusNotice;
      let nextPiasters = result.piasters;
      let nextPortfolio = state.propertyPortfolio;
      let nextRentDay = state.nextRentDay;
      let nextRentOverdue = result.rentOverdue;
      let nextFlags = result.flags;

      // Auto-settle weekly passive rental income when net cashflow is positive/break-even on rent day.
      if (result.advancedDay && result.day >= state.nextRentDay) {
        const cashflow = summarizeWeeklyPropertyCashflow(
          state.propertyPortfolio,
          propertyCatalog
        );
        if (cashflow.netWeeklyDelta >= 0) {
          const settlement = settleWeeklyPropertyLedger({
            portfolio: state.propertyPortfolio,
            catalog: propertyCatalog,
            piasters: nextPiasters,
            day: result.day,
          });
          const ruleCtxForRent = buildPlayerRuleContext({
            profile: state.playerRuleProfile,
            piasters: state.piasters,
            propertyPortfolio: state.propertyPortfolio,
            knowledgeLedger: state.knowledgeLedger,
          });
          const effTitleForRent = deriveEffectiveSocialTitle(
            ruleCtxForRent,
            state.activeRulePack
          );
          const stewardshipAdj = derivePropertyStewardshipAdjustment(
            cashflow.netWeeklyDelta,
            state.playerRuleProfile,
            state.activeRulePack,
            effTitleForRent.id
          );
          nextPiasters = Math.max(
            0,
            settlement.nextPiasters + stewardshipAdj.stewardshipDeltaPiasters
          );
          nextPortfolio = settlement.portfolio;
          nextRentDay = state.nextRentDay + RENT_CYCLE_DAYS;
          nextRentOverdue = false;
          nextFlags = nextFlags.filter((f) => f !== 'rent_due');
          if (cashflow.netWeeklyDelta > 0) {
            notice = {
              id: noticeSeq++,
              text: `${t.notices.passiveRentCollectedPrefix} +${formatPiasters(cashflow.netWeeklyDelta, state.language)}`,
              tone: 'success',
            };
          }
        } else if (result.triggeredRentDue) {
          notice = {
            id: noticeSeq++,
            text: t.notices.rentOverdue,
            tone: 'warning',
          };
        }
      } else if (result.advancedDay) {
        const dayText =
          state.language === 'ar'
            ? toArabicDigits(result.day)
            : String(result.day);
        notice = {
          id: noticeSeq++,
          text: `${t.notices.newDayPrefix} ${dayText}`,
          tone: 'info',
        };
      } else if (result.completedWorkPreview) {
        notice = {
          id: noticeSeq++,
          text: t.notices.workPreview,
          tone: 'success',
        };
      }

      const offscreenTick = simulateOffscreenWorldTick({
        day: result.day,
        timeSlot: result.timeSlot,
        playerLocation: state.location,
        events: state.events,
        beliefs: state.beliefs,
        relationships: state.relationships,
      });

      activeInkRunner = null;
      activeStorylet = null;

      set({
        day: result.day,
        timeSlot: result.timeSlot,
        energy: result.energy,
        piasters: nextPiasters,
        propertyPortfolio: nextPortfolio,
        rentAmountPiasters: deriveNetWeeklyRentDue(nextPortfolio),
        nextRentDay,
        rentOverdue: nextRentOverdue,
        flags: nextFlags,
        events: offscreenTick.events,
        beliefs: offscreenTick.beliefs,
        relationships: offscreenTick.relationships,
        activeDialogue: null,
        statusNotice: notice,
      });
    },

    openNewspaper: () => {
      cairoSoundscape.playPaperRustle();
      set((state) => ({
        newspaperOpen: true,
        officeOpen: false,
        shopOpen: false,
        shopfrontOpen: false,
        savesOpen: false,
        settingsOpen: false,
        characterCreationOpen: false,
        rankSheetOpen: false,
        activeDialogue: null,
        furnishMode: false,
        lastReadPaperDay: Math.max(state.lastReadPaperDay, state.day),
      }));
    },

    closeNewspaper: () => set({ newspaperOpen: false }),

    openOffice: () => {
      const state = get();
      const t = strings[state.language];
      if (!state.activeJobId) {
        set({
          statusNotice: {
            id: noticeSeq++,
            text: t.notices.tramNeedJob,
            tone: 'warning',
          },
        });
        return;
      }
      if (state.workedDay === state.day) {
        set({
          statusNotice: {
            id: noticeSeq++,
            text: t.notices.alreadyWorked,
            tone: 'info',
          },
        });
        return;
      }
      const officePlaceId = getJobOfficePlaceId(state.activeJobId);
      if (
        officePlaceId &&
        !isPlaceStageAtLeast(
          getPlaceStage(state.knowledgeLedger, 'player', officePlaceId),
          'knows_transit'
        )
      ) {
        const t = strings[state.language];
        set({
          statusNotice: {
            id: noticeSeq++,
            text: t.notices.needTransitDirections,
            tone: 'warning',
          },
        });
        return;
      }

      cairoSoundscape.playTramBell();
      set({
        officeOpen: true,
        newspaperOpen: false,
        shopOpen: false,
        shopfrontOpen: false,
        savesOpen: false,
        settingsOpen: false,
        characterCreationOpen: false,
        rankSheetOpen: false,
        activeDialogue: null,
      });
    },

    closeOffice: () => set({ officeOpen: false }),

    completeOfficeShift: (summary) => {
      const state = get();
      const t = strings[state.language];
      const nextFlags = state.flags.includes('completed_first_shift')
        ? state.flags
        : [...state.flags, 'completed_first_shift'];
      const shiftRuleCtx = buildPlayerRuleContext({
        profile: state.playerRuleProfile,
        piasters: state.piasters,
        propertyPortfolio: state.propertyPortfolio,
        knowledgeLedger: state.knowledgeLedger,
      });
      const shiftEffTitle = deriveEffectiveSocialTitle(
        shiftRuleCtx,
        state.activeRulePack
      );
      const shiftBonus = deriveOfficeShiftBonus(
        summary,
        state.playerRuleProfile,
        state.activeRulePack,
        shiftEffTitle.id
      );
      const effectiveEarnedPiasters = shiftBonus.effectiveTotalPiasters;
      const earnedText = formatPiasters(
        effectiveEarnedPiasters,
        state.language
      );

      const nextEvents = recordWorldEvent(state.events, {
        id: `evt_shift_${state.day}_${eventSeq++}`,
        type: 'office_shift_completed',
        day: state.day,
        timeSlot: 'work',
        location: 'street',
        actors: ['player'],
        witnesses: ['player'],
        tags: ['work', summary.jobId],
      });

      cairoSoundscape.playStampThud();

      set({
        piasters: state.piasters + effectiveEarnedPiasters,
        energy: Math.max(10, Math.min(100, state.energy + summary.energyDelta)),
        workedDay: state.day,
        shiftsCompleted: state.shiftsCompleted + 1,
        timeSlot: 'evening',
        flags: nextFlags,
        events: nextEvents,
        knowledgeLedger: (() => {
          const officePlaceId = getJobOfficePlaceId(summary.jobId);
          return officePlaceId
            ? advancePlaceStage(
                state.knowledgeLedger,
                'player',
                officePlaceId,
                'visited',
                'visited',
                state.day
              )
            : state.knowledgeLedger;
        })(),
        officeOpen: false,
        statusNotice: {
          id: noticeSeq++,
          text: `${t.notices.shiftPaidPrefix} +${earnedText}`,
          tone: 'success',
        },
      });
    },

    openShop: () =>
      set({
        shopOpen: true,
        shopfrontOpen: false,
        newspaperOpen: false,
        officeOpen: false,
        savesOpen: false,
        settingsOpen: false,
        characterCreationOpen: false,
        rankSheetOpen: false,
        activeDialogue: null,
      }),

    closeShop: () => set({ shopOpen: false }),

    buyFurniture: (itemId) => {
      const state = get();
      if (!state.shopOpen || state.location !== 'street') return false;

      const item = furnitureShopCatalog.find((f) => f.id === itemId);
      const t = strings[state.language];
      if (!item) return false;
      if (state.furniture.some((f) => f.id === itemId)) return false;

      if (state.piasters < item.pricePiasters) {
        set({
          statusNotice: {
            id: noticeSeq++,
            text: t.notices.insufficientFunds,
            tone: 'warning',
          },
        });
        return false;
      }

      const nextFlags = state.flags.includes(`owns_${itemId}`)
        ? state.flags
        : [...state.flags, `owns_${itemId}`];

      const nextEvents = recordWorldEvent(state.events, {
        id: `evt_buy_${itemId}_${eventSeq++}`,
        type: 'furniture_purchased',
        day: state.day,
        timeSlot: state.timeSlot,
        location: 'street',
        actors: ['player'],
        witnesses: ['player', 'amm_hassan'],
        tags: ['shopping', itemId],
      });

      set({
        piasters: state.piasters - item.pricePiasters,
        furniture: [
          ...state.furniture,
          { id: item.id, x: item.defaultX, z: item.defaultZ },
        ],
        selectedFurnitureId: item.id,
        flags: nextFlags,
        events: nextEvents,
        statusNotice: {
          id: noticeSeq++,
          text: `${t.notices.boughtFurniturePrefix} ${item.name[state.language]}`,
          tone: 'success',
        },
      });
      return true;
    },

    openShopfront: () =>
      set({
        shopfrontOpen: true,
        shopOpen: false,
        newspaperOpen: false,
        officeOpen: false,
        savesOpen: false,
        settingsOpen: false,
        characterCreationOpen: false,
        rankSheetOpen: false,
        activeDialogue: null,
      }),

    closeShopfront: () => set({ shopfrontOpen: false }),

    openSaves: () =>
      set({
        savesOpen: true,
        newspaperOpen: false,
        officeOpen: false,
        shopOpen: false,
        shopfrontOpen: false,
        settingsOpen: false,
        activeDialogue: null,
        furnishMode: false,
      }),

    closeSaves: () => set({ savesOpen: false }),

    openSettings: () =>
      set({
        settingsOpen: true,
        savesOpen: false,
        newspaperOpen: false,
        officeOpen: false,
        shopOpen: false,
        shopfrontOpen: false,
        activeDialogue: null,
        furnishMode: false,
      }),

    closeSettings: () => set({ settingsOpen: false }),

    openCharacterCreation: () =>
      set({
        characterCreationOpen: true,
        rankSheetOpen: false,
        settingsOpen: false,
        savesOpen: false,
        newspaperOpen: false,
        officeOpen: false,
        shopOpen: false,
        shopfrontOpen: false,
        activeDialogue: null,
        furnishMode: false,
      }),

    closeCharacterCreation: () => set({ characterCreationOpen: false }),

    openRankSheet: () =>
      set({
        rankSheetOpen: true,
        characterCreationOpen: false,
        settingsOpen: false,
        savesOpen: false,
        newspaperOpen: false,
        officeOpen: false,
        shopOpen: false,
        shopfrontOpen: false,
        activeDialogue: null,
        furnishMode: false,
      }),

    closeRankSheet: () => set({ rankSheetOpen: false }),

    updateByokSettings: (next) => {
      saveByokSettings(next);
      set({ byokSettings: next });
    },

    applyForJob: (jobId) => {
      const state = get();
      const job = starterJobsCatalog.find((j) => j.id === jobId);
      if (!job || state.activeJobId === job.id) return;

      const nextFlags = applyJobFlags(state.flags, starterJobsCatalog, job);
      const t = strings[state.language];

      const nextEvents = recordWorldEvent(state.events, {
        id: `evt_job_${job.id}_${eventSeq++}`,
        type: 'job_hired',
        day: state.day,
        timeSlot: state.timeSlot,
        location: state.location,
        actors: ['player'],
        witnesses: ['player'],
        tags: ['career', job.id],
      });

      const officePlaceId = getJobOfficePlaceId(job.id);
      const nextKnowledge = officePlaceId
        ? advancePlaceStage(
            state.knowledgeLedger,
            'player',
            officePlaceId,
            'heard_clue',
            'newspaper',
            state.day
          )
        : state.knowledgeLedger;

      set({
        activeJobId: job.id,
        jobHiredDay: state.day,
        flags: nextFlags,
        events: nextEvents,
        knowledgeLedger: nextKnowledge,
        statusNotice: {
          id: noticeSeq++,
          text: `${t.notices.hiredPrefix} ${job.title[state.language]}`,
          tone: 'success',
        },
      });
    },

    payRent: () => {
      const state = get();
      const t = strings[state.language];
      const cashflow = summarizeWeeklyPropertyCashflow(
        state.propertyPortfolio,
        propertyCatalog
      );
      const rentRuleCtx = buildPlayerRuleContext({
        profile: state.playerRuleProfile,
        piasters: state.piasters,
        propertyPortfolio: state.propertyPortfolio,
        knowledgeLedger: state.knowledgeLedger,
      });
      const rentEffTitle = deriveEffectiveSocialTitle(
        rentRuleCtx,
        state.activeRulePack
      );
      const stewardshipAdj = derivePropertyStewardshipAdjustment(
        cashflow.netWeeklyDelta,
        state.playerRuleProfile,
        state.activeRulePack,
        rentEffTitle.id
      );
      const effectiveStartPiasters =
        state.piasters + stewardshipAdj.stewardshipDeltaPiasters;
      const settlement =
        effectiveStartPiasters < 0
          ? { settled: false, nextPiasters: state.piasters, portfolio: state.propertyPortfolio }
          : settleWeeklyPropertyLedger({
              portfolio: state.propertyPortfolio,
              catalog: propertyCatalog,
              piasters: effectiveStartPiasters,
              day: state.day,
            });

      if (!settlement.settled) {
        set({
          statusNotice: {
            id: noticeSeq++,
            text: t.newspaper.rentInsufficient,
            tone: 'warning',
          },
        });
        return false;
      }

      const paidWeek = Math.max(1, Math.floor(state.nextRentDay / RENT_CYCLE_DAYS));
      const nextFlags = state.flags.filter((f) => f !== 'rent_due');
      const paidFlag = `rent_paid_week_${paidWeek}`;
      if (!nextFlags.includes(paidFlag)) {
        nextFlags.push(paidFlag);
      }

      set({
        piasters: settlement.nextPiasters,
        propertyPortfolio: settlement.portfolio,
        rentAmountPiasters: deriveNetWeeklyRentDue(settlement.portfolio),
        nextRentDay: state.nextRentDay + RENT_CYCLE_DAYS,
        rentOverdue: false,
        flags: nextFlags,
        statusNotice: {
          id: noticeSeq++,
          text: t.notices.rentPaid,
          tone: 'success',
        },
      });
      return true;
    },

    talkToAmmHassan: () => {
      get().talkToNpc('amm_hassan');
    },

    recordKnownFact: (entry) =>
      set((state) => ({
        knowledgeLedger: recordKnowledge(state.knowledgeLedger, entry),
      })),

    askCurrentNpcAboutPlace: (placeId) => {
      const state = get();
      if (!state.activeDialogue) return null;

      // Support Tier-3 Generated Background Passersby directly inside DialogueOverlay
      if (state.activeDialogue.speakerActor) {
        const actor = state.activeDialogue.speakerActor;
        const result = askActorAboutPlace({
          ledger: state.knowledgeLedger,
          profile: actor.knowledgeProfile,
          placeId,
          day: state.day,
        });
        set({
          knowledgeLedger: result.nextLedger,
          dialogueSeed: state.dialogueSeed + 1,
          activeDialogue: {
            ...state.activeDialogue,
            lineId: `wayfinding_${actor.id}_${placeId}_${state.dialogueSeed}`,
            expression: result.outcome === 'does_not_know' ? 'curious' : 'knowing',
            text: result.reply,
          },
        });
        return result;
      }

      const speakerId = state.activeDialogue.speakerId as NpcId;
      if (!npcDialoguePools[speakerId]) return null;

      const result = askNpcAboutPlace({
        ledger: state.knowledgeLedger,
        npcId: speakerId,
        placeId,
        day: state.day,
      });

      const rel = getRelationship(state.relationships, 'player', speakerId);
      const planSlot = buildNpcDailyPlan(speakerId, state.day).slots[state.timeSlot];

      set({
        knowledgeLedger: result.nextLedger,
        dialogueSeed: state.dialogueSeed + 1,
        activeDialogue: {
          lineId: `wayfinding_${speakerId}_${placeId}_${state.dialogueSeed}`,
          speakerId,
          expression: result.outcome === 'does_not_know' ? 'curious' : 'knowing',
          text: result.reply,
          layer: 'pool',
          realizedByByok: false,
          socialTier: deriveSocialTier(rel),
          npcAvailability: planSlot.availability,
          npcActivity: planSlot.activity,
        },
      });
      return result;
    },

    getBackgroundPassersby: () => {
      const state = get();
      return generateBackgroundNpcsForLocation(
        state.day,
        state.timeSlot,
        state.location
      );
    },

    talkToBackgroundPasserby: (actorId) => {
      const state = get();
      const passersby = generateBackgroundNpcsForLocation(
        state.day,
        state.timeSlot,
        state.location
      );
      const actor = passersby.find((a) => a.id === actorId);
      if (!actor) return;

      activeInkRunner = null;
      activeStorylet = null;

      set({
        newspaperOpen: false,
        officeOpen: false,
        shopOpen: false,
        shopfrontOpen: false,
        savesOpen: false,
        settingsOpen: false,
        characterCreationOpen: false,
        rankSheetOpen: false,
        activeDialogue: {
          lineId: `passerby_greet_${actor.id}_${state.day}_${state.timeSlot}`,
          speakerId: actor.id,
          speakerActor: actor,
          expression: 'curious',
          text: {
            ar: 'أفندم يا بيه؟ أنا في سكتي، لو بتسأل على عنوان قول لي وأشوف أعرفه ولا لأ.',
            en: 'Yes, effendi? I am on my way—if you need directions to a place, ask and I will tell you if I know it.',
          },
          layer: 'pool',
          realizedByByok: false,
        },
      });
    },

    askBackgroundPasserbyAboutPlace: (actorId, placeId) => {
      const state = get();
      const passersby = generateBackgroundNpcsForLocation(
        state.day,
        state.timeSlot,
        state.location
      );
      const actor = passersby.find((a) => a.id === actorId);
      if (!actor) return null;

      const result = askActorAboutPlace({
        ledger: state.knowledgeLedger,
        profile: actor.knowledgeProfile,
        placeId,
        day: state.day,
      });

      set({
        knowledgeLedger: result.nextLedger,
        statusNotice: {
          id: noticeSeq++,
          text: result.reply[state.language],
          tone: result.outcome === 'does_not_know' ? 'info' : 'success',
        },
      });
      return result;
    },

    talkToNpc: (speakerId) => {
      const state = get();
      const pool = npcDialoguePools[speakerId];
      if (!pool) return;

      activeInkRunner = null;
      activeStorylet = null;

      const rel = getRelationship(state.relationships, 'player', speakerId);
      const derivedSocialTier = deriveSocialTier(rel);
      const planSlot = buildNpcDailyPlan(speakerId, state.day).slots[state.timeSlot];
      const liveNpcMeta = {
        socialTier: derivedSocialTier,
        npcAvailability: planSlot.availability,
        npcActivity: planSlot.activity,
      };

      const resolution = resolveConversationLayer({
        speakerId,
        language: state.language,
        location: state.location,
        timeSlot: state.timeSlot,
        day: state.day,
        mood: 'warm',
        flags: state.flags,
        beliefs: state.beliefs,
        seenLineIds: state.seenLineIds,
        completedInkScenes: state.completedInkScenes,
        completedStoryletIds: state.completedStoryletIds,
        seed: state.dialogueSeed,
        storyletCatalog: neighborhoodStorylets,
        pool,
      });

      if (!resolution) return;

      if (resolution.layer === 'ink') {
        const step = resolution.runner.step();
        activeInkRunner = step.done
          ? null
          : { sceneId: resolution.sceneId, runner: resolution.runner };

        const mutated = applyNarrativeEffects(
          {
            day: state.day,
            energy: state.energy,
            piasters: state.piasters,
            flags: state.flags,
            beliefs: state.beliefs,
            relationships: state.relationships,
          },
          step.effects
        );

        const nextCompletedInk =
          step.done && !state.completedInkScenes.includes(resolution.sceneId)
            ? [...state.completedInkScenes, resolution.sceneId]
            : state.completedInkScenes;

        set({
          ...mutated,
          completedInkScenes: nextCompletedInk,
          newspaperOpen: false,
          officeOpen: false,
          shopOpen: false,
          shopfrontOpen: false,
          savesOpen: false,
          settingsOpen: false,
          activeDialogue: {
            lineId: `${resolution.sceneId}_0`,
            speakerId: step.speakerId,
            expression: step.expression,
            text: interpolateDialogueAddress({ ar: step.text, en: step.text }, getCurrentDialogueAddress(state, step.speakerId)),
            layer: 'ink',
            sceneId: resolution.sceneId,
            choices: step.choices.map((c) => ({
              id: `ink_choice_${c.index}`,
              index: c.index,
              label: { ar: c.text, en: c.text },
            })),
            canContinue: step.canContinue,
            ...liveNpcMeta,
          },
        });
        return;
      }

      if (resolution.layer === 'storylet') {
        const st = resolution.storylet;
        activeStorylet = st;
        set({
          newspaperOpen: false,
          officeOpen: false,
          shopOpen: false,
          shopfrontOpen: false,
          savesOpen: false,
          settingsOpen: false,
          activeDialogue: {
            lineId: st.id,
            speakerId: st.speaker,
            expression: st.expression,
            text: interpolateDialogueAddress(st.opening, getCurrentDialogueAddress(state, st.speaker)),
            layer: 'storylet',
            sceneId: st.id,
            choices: st.choices.map((c, idx) => ({
              id: c.id,
              index: idx,
              label: c.label,
            })),
            canContinue: false,
            ...liveNpcMeta,
          },
        });
        return;
      }

      const picked = resolution.entry;
      const updatedSeen = state.seenLineIds.includes(picked.id)
        ? [picked.id]
        : [...state.seenLineIds, picked.id];

      set({
        dialogueSeed: state.dialogueSeed + 1,
        seenLineIds: updatedSeen,
        newspaperOpen: false,
        officeOpen: false,
        shopOpen: false,
        shopfrontOpen: false,
        savesOpen: false,
        settingsOpen: false,
        characterCreationOpen: false,
        rankSheetOpen: false,
        activeDialogue: {
          lineId: picked.id,
          speakerId: picked.speaker,
          expression: picked.expression,
          text: interpolateDialogueAddress(picked.text, getCurrentDialogueAddress(state, picked.speaker)),
          layer: 'pool',
          realizedByByok: false,
          ...liveNpcMeta,
        },
      });

      maybeEnhanceWithByok(
        picked.id,
        picked.speaker,
        picked.text[state.language],
        picked.expression
      );
    },

    introduceSelfToCurrentNpc: () => {
      const state = get();
      if (!state.activeDialogue) return false;
      const speakerId = state.activeDialogue.speakerId as NpcId;
      if (!npcDialoguePools[speakerId]) return false;

      let nextKnowledge = recordKnowledge(state.knowledgeLedger, {
        knowerId: 'player',
        subjectId: speakerId,
        factKind: 'name',
        value: speakerId,
        source: 'introduced',
        learnedDay: state.day,
      });
      nextKnowledge = recordKnowledge(nextKnowledge, {
        knowerId: speakerId,
        subjectId: 'player',
        factKind: 'name',
        value: state.playerName.trim() || 'player',
        source: 'introduced',
        learnedDay: state.day,
      });

      const nextAddress = getCurrentDialogueAddress(
        {
          ...state,
          knowledgeLedger: nextKnowledge,
        },
        speakerId
      );
      const npcFormal = NPC_FORMAL_NAMES[speakerId];
      const slowBurn = applySlowBurnInteraction(
        state.relationships,
        state.dailySocialGains,
        {
          day: state.day,
          npcId: speakerId,
          requestedFamiliarity: 4,
          requestedAffection: 2,
          requestedTrust: 3,
          requestedRespect: 2,
        }
      );

      set({
        knowledgeLedger: nextKnowledge,
        relationships: slowBurn.relationships,
        dailySocialGains: slowBurn.dailySocialGains,
        activeDialogue: {
          ...state.activeDialogue,
          lineId: `${speakerId}_mutual_intro_${state.day}`,
          expression: 'smile_warm',
          text: {
            ar: `تشرّفنا يا سيدي! أهلاً وسهلاً ${nextAddress.ar} — وأنا ${npcFormal.ar}، سعيد جداً بمعرفتك.`,
            en: `Pleased to meet you, ${nextAddress.en}! I am ${npcFormal.en}—a genuine pleasure making your acquaintance.`,
          },
          choices: [],
          canContinue: false,
          realizedByByok: false,
        },
      });
      return true;
    },

    selectDialogueChoice: (choiceIndex) => {
      const state = get();
      if (!state.activeDialogue) return;

      if (state.activeDialogue.layer === 'ink' && activeInkRunner) {
        const { sceneId, runner } = activeInkRunner;
        const step = runner.choose(choiceIndex);
        const mutated = applyNarrativeEffects(
          {
            day: state.day,
            energy: state.energy,
            piasters: state.piasters,
            flags: state.flags,
            beliefs: state.beliefs,
            relationships: state.relationships,
          },
          step.effects
        );

        if (step.done) {
          activeInkRunner = null;
        }

        const nextCompletedInk =
          step.done && !state.completedInkScenes.includes(sceneId)
            ? [...state.completedInkScenes, sceneId]
            : state.completedInkScenes;

        set({
          ...mutated,
          completedInkScenes: nextCompletedInk,
          activeDialogue: {
            lineId: `${sceneId}_choice_${choiceIndex}`,
            speakerId: step.speakerId,
            expression: step.expression,
            text: interpolateDialogueAddress({ ar: step.text, en: step.text }, getCurrentDialogueAddress(state, step.speakerId)),
            layer: 'ink',
            sceneId,
            choices: step.choices.map((c) => ({
              id: `ink_choice_${c.index}`,
              index: c.index,
              label: { ar: c.text, en: c.text },
            })),
            canContinue: step.canContinue,
          },
        });
        return;
      }

      if (state.activeDialogue.layer === 'storylet' && activeStorylet) {
        const st = activeStorylet;
        const choice = st.choices[choiceIndex];
        if (!choice) return;
        activeStorylet = null;

        const mutated = applyNarrativeEffects(
          {
            day: state.day,
            energy: state.energy,
            piasters: state.piasters,
            flags: state.flags,
            beliefs: state.beliefs,
            relationships: state.relationships,
          },
          choice.effects
        );

        const nextCompletedStorylets = state.completedStoryletIds.includes(
          st.id
        )
          ? state.completedStoryletIds
          : [...state.completedStoryletIds, st.id];

        set({
          ...mutated,
          completedStoryletIds: nextCompletedStorylets,
          activeDialogue: {
            lineId: `${st.id}_${choice.id}`,
            speakerId: st.speaker,
            expression: choice.replyExpression,
            text: interpolateDialogueAddress(choice.reply, getCurrentDialogueAddress(state, st.speaker)),
            layer: 'storylet',
            sceneId: st.id,
            choices: [],
            canContinue: false,
          },
        });
      }
    },

    continueDialogue: () => {
      const state = get();
      if (!state.activeDialogue) return;

      if (
        state.activeDialogue.layer === 'ink' &&
        activeInkRunner &&
        state.activeDialogue.canContinue
      ) {
        const { sceneId, runner } = activeInkRunner;
        const step = runner.step();
        const mutated = applyNarrativeEffects(
          {
            day: state.day,
            energy: state.energy,
            piasters: state.piasters,
            flags: state.flags,
            beliefs: state.beliefs,
            relationships: state.relationships,
          },
          step.effects
        );

        if (step.done) {
          activeInkRunner = null;
        }

        const nextCompletedInk =
          step.done && !state.completedInkScenes.includes(sceneId)
            ? [...state.completedInkScenes, sceneId]
            : state.completedInkScenes;

        set({
          ...mutated,
          completedInkScenes: nextCompletedInk,
          activeDialogue: {
            lineId: `${sceneId}_cont_${state.dialogueSeed}`,
            speakerId: step.speakerId,
            expression: step.expression,
            text: interpolateDialogueAddress({ ar: step.text, en: step.text }, getCurrentDialogueAddress(state, step.speakerId)),
            layer: 'ink',
            sceneId,
            choices: step.choices.map((c) => ({
              id: `ink_choice_${c.index}`,
              index: c.index,
              label: { ar: c.text, en: c.text },
            })),
            canContinue: step.canContinue,
          },
        });
        return;
      }

      const speaker = state.activeDialogue.speakerId as NpcId;
      const pool = npcDialoguePools[speaker];
      if (!pool) return;

      const picked = selectDialogueLine(pool, {
        location: state.location,
        timeSlot: state.timeSlot,
        day: state.day,
        mood: 'warm',
        flags: state.flags,
        seenLineIds: state.seenLineIds,
        seed: state.dialogueSeed,
      });
      if (!picked) return;

      const updatedSeen = state.seenLineIds.includes(picked.id)
        ? [picked.id]
        : [...state.seenLineIds, picked.id];

      set({
        dialogueSeed: state.dialogueSeed + 1,
        seenLineIds: updatedSeen,
        activeDialogue: {
          lineId: picked.id,
          speakerId: picked.speaker,
          expression: picked.expression,
          text: interpolateDialogueAddress(picked.text, getCurrentDialogueAddress(state, picked.speaker)),
          layer: 'pool',
          realizedByByok: false,
          socialTier: state.activeDialogue.socialTier,
          npcAvailability: state.activeDialogue.npcAvailability,
          npcActivity: state.activeDialogue.npcActivity,
        },
      });

      maybeEnhanceWithByok(
        picked.id,
        picked.speaker,
        picked.text[state.language],
        picked.expression
      );
    },

    closeDialogue: () => {
      const state = get();
      let nextKnowledge = state.knowledgeLedger;
      if (state.activeDialogue) {
        const npcId = state.activeDialogue.speakerId as NpcId;
        if (npcDialoguePools[npcId]) {
          const introFlags = NPC_INTRO_SELF_FLAGS[npcId] ?? [];
          const npcIntroducedSelf = introFlags.some((flag) =>
            state.flags.includes(flag)
          );
          if (npcIntroducedSelf) {
            nextKnowledge = recordKnowledge(nextKnowledge, {
              knowerId: 'player',
              subjectId: npcId,
              factKind: 'name',
              value: npcId,
              source: 'introduced',
              learnedDay: state.day,
            });
          }
        }
      }
      let nextRelationships = state.relationships;
      let nextDailySocialGains = state.dailySocialGains;
      if (state.activeDialogue) {
        const spokenNpcId = state.activeDialogue.speakerId as NpcId;
        if (npcDialoguePools[spokenNpcId]) {
          const socialRuleCtx = buildPlayerRuleContext({
            profile: state.playerRuleProfile,
            piasters: state.piasters,
            propertyPortfolio: state.propertyPortfolio,
            knowledgeLedger: state.knowledgeLedger,
          });
          const socialEffTitle = deriveEffectiveSocialTitle(
            socialRuleCtx,
            state.activeRulePack
          );
          const socialBonus = deriveSocialInteractionBonus(
            state.playerRuleProfile,
            state.activeRulePack,
            socialEffTitle.id
          );
          const slowBurn = applySlowBurnInteraction(
            nextRelationships,
            nextDailySocialGains,
            {
              day: state.day,
              npcId: spokenNpcId,
              requestedFamiliarity: Math.max(1, 4 + socialBonus.familiarityDeltaBonus),
              requestedAffection: 2,
              requestedTrust: 2,
              requestedRespect: Math.max(1, 1 + socialBonus.respectDeltaBonus),
            }
          );
          nextRelationships = slowBurn.relationships;
          nextDailySocialGains = slowBurn.dailySocialGains;
        }
      }
      activeInkRunner = null;
      activeStorylet = null;
      set({
        activeDialogue: null,
        knowledgeLedger: nextKnowledge,
        relationships: nextRelationships,
        dailySocialGains: nextDailySocialGains,
      });
    },

    toggleFurnishMode: () =>
      set((state) => {
        if (
          state.location !== 'apartment' ||
          isWorldInputLocked(state) ||
          !hasAccessToInteriorLocation(
            state.propertyPortfolio,
            propertyCatalog,
            'apartment'
          )
        ) {
          return state;
        }
        return {
          furnishMode: !state.furnishMode,
          selectedFurnitureId: !state.furnishMode ? 'armchair' : null,
        };
      }),

    selectFurniture: (id) => set({ selectedFurnitureId: id }),

    moveFurniture: (id, x, z) =>
      set((state) => ({
        furniture: state.furniture.map((item) =>
          item.id === id ? { ...item, x, z } : item
        ),
      })),

    pushNotice: (text, tone = 'info') =>
      set({ statusNotice: { id: noticeSeq++, text, tone } }),

    clearNotice: () => set({ statusNotice: null }),

    getSimulationSnapshot: () => extractSimulationState(get()),

    applyCharacterCreation: (draft) => {
      try {
        const state = get();
        const bootstrap = buildInitialPlayerProfile(
          draft,
          state.activeRulePack
        );
        const isStrangerToCairo = bootstrap.profile.traits.includes(
          'stranger_to_cairo'
        );
        const nextKnowledge = isStrangerToCairo
          ? []
          : createInitialKnowledgeLedger(
              STARTING_PROPERTY.sceneBinding.exteriorLocation,
              STARTING_PROPERTY.sceneBinding.interiorLocation
            );
        const nextEvents = recordWorldEvent(state.events, {
          id: `evt_char_create_${eventSeq++}`,
          type: 'character_created',
          day: state.day,
          timeSlot: state.timeSlot,
          location: state.location,
          actors: ['player'],
          witnesses: ['player'],
          tags: [
            'character_creation',
            bootstrap.profile.credentialId,
            bootstrap.profile.civilGradeId,
          ],
        });
        set({
          playerName: bootstrap.name,
          playerRuleProfile: cloneRuleProfile(bootstrap.profile),
          piasters: Math.round(bootstrap.startingMoney * 100),
          knowledgeLedger: nextKnowledge,
          events: nextEvents,
          hasCompletedOnboarding: true,
          characterCreationOpen: false,
          statusNotice: {
            id: noticeSeq++,
            text:
              state.language === 'ar'
                ? `بدأت رحلتك في القاهرة ١٩٤٧ (${bootstrap.effectiveSocialTitle.label.ar})`
                : `Your 1947 Cairo journey begins (${bootstrap.effectiveSocialTitle.label.en})`,
            tone: 'success',
          },
        });
        return true;
      } catch {
        return false;
      }
    },

    requestCivilPromotion: (targetGradeId) => {
      const state = get();
      const ctx = buildPlayerRuleContext({
        profile: state.playerRuleProfile,
        piasters: state.piasters,
        propertyPortfolio: state.propertyPortfolio,
        knowledgeLedger: state.knowledgeLedger,
      });
      const eligible = listEligiblePromotions(ctx, state.activeRulePack);
      if (eligible.length === 0) return false;
      const chosen = targetGradeId
        ? eligible.find((g) => g.id === targetGradeId)
        : eligible[0];
      if (!chosen) return false;

      const nextProfile: ActorRuleProfile = {
        ...cloneRuleProfile(state.playerRuleProfile),
        civilGradeId: chosen.id,
        annualSalary: Math.max(
          state.playerRuleProfile.annualSalary,
          chosen.minAnnualSalary
        ),
      };
      const nextEvents = recordWorldEvent(state.events, {
        id: `evt_promo_${chosen.id}_${eventSeq++}`,
        type: 'civil_promotion',
        day: state.day,
        timeSlot: state.timeSlot,
        location: state.location,
        actors: ['player'],
        witnesses: ['player'],
        tags: ['career', 'promotion', chosen.id],
      });
      set({
        playerRuleProfile: nextProfile,
        events: nextEvents,
        statusNotice: {
          id: noticeSeq++,
          text:
            state.language === 'ar'
              ? `مبروك الترقية إلى ${chosen.label.ar}`
              : `Promoted to ${chosen.label.en}`,
          tone: 'success',
        },
      });
      return true;
    },

    donateToPhilanthropy: (piastersAmount) => {
      const state = get();
      if (piastersAmount <= 0 || state.piasters < piastersAmount) {
        return false;
      }
      const egpAdded = Math.round((piastersAmount / 100) * 100) / 100;
      const nextProfile: ActorRuleProfile = {
        ...cloneRuleProfile(state.playerRuleProfile),
        philanthropyTotal:
          Math.round((state.playerRuleProfile.philanthropyTotal + egpAdded) * 100) /
          100,
      };
      const nextEvents = recordWorldEvent(state.events, {
        id: `evt_philanthropy_${eventSeq++}`,
        type: 'philanthropy_donation',
        day: state.day,
        timeSlot: state.timeSlot,
        location: state.location,
        actors: ['player'],
        witnesses: ['player'],
        tags: ['philanthropy', 'notable_path'],
      });
      set({
        piasters: state.piasters - piastersAmount,
        playerRuleProfile: nextProfile,
        events: nextEvents,
        statusNotice: {
          id: noticeSeq++,
          text:
            state.language === 'ar'
              ? `تبرعت بمبلغ ${formatPiasters(piastersAmount, 'ar')} لأعمال الخير بالقاهرة`
              : `Donated ${formatPiasters(piastersAmount, 'en')} to Cairo philanthropy`,
          tone: 'success',
        },
      });
      return true;
    },

    petitionRoyalTitle: (targetTitleId) => {
      const state = get();
      const ctx = buildPlayerRuleContext({
        profile: state.playerRuleProfile,
        piasters: state.piasters,
        propertyPortfolio: state.propertyPortfolio,
        knowledgeLedger: state.knowledgeLedger,
      });
      const eligible = listEligibleRoyalTitles(ctx, state.activeRulePack);
      if (eligible.length === 0) return false;
      const chosen = targetTitleId
        ? eligible.find((t) => t.id === targetTitleId)
        : eligible[0];
      if (!chosen) return false;

      const nextProfile: ActorRuleProfile = {
        ...cloneRuleProfile(state.playerRuleProfile),
        grantedRoyalTitleId: chosen.id,
      };
      const nextEvents = recordWorldEvent(state.events, {
        id: `evt_title_${chosen.id}_${eventSeq++}`,
        type: 'royal_title_granted',
        day: state.day,
        timeSlot: state.timeSlot,
        location: state.location,
        actors: ['player'],
        witnesses: ['player'],
        tags: ['royal_decree', 'title', chosen.id],
      });
      set({
        playerRuleProfile: nextProfile,
        events: nextEvents,
        statusNotice: {
          id: noticeSeq++,
          text:
            state.language === 'ar'
              ? `صدر الإنعام الملكي برتبة ${chosen.label.ar} (${chosen.honorific.ar})`
              : `Royal decree conferred: ${chosen.label.en} (${chosen.honorific.en})`,
          tone: 'success',
        },
      });
      return true;
    },

    equipAppearance: (slot, unlockId) => {
      const state = get();
      const snapshot = state.getPlayerRuleSnapshot();
      const unlockedIds = new Set(snapshot.unlockedAppearances.map((a) => a.id));
      if (unlockId !== null && !unlockedIds.has(unlockId)) {
        return false;
      }
      const nextEquipped = {
        ...(state.playerRuleProfile.equippedAppearances ?? {}),
        [slot]: unlockId === null ? 'none' : unlockId,
      };
      const nextProfile: ActorRuleProfile = {
        ...cloneRuleProfile(state.playerRuleProfile),
        equippedAppearances: nextEquipped,
      };
      set({ playerRuleProfile: nextProfile });
      return true;
    },

    importRulePackMod: (rawJson) => {
      const state = get();
      const parsed = parseRulePackModJson(rawJson);
      if (!parsed.ok) {
        return { ok: false, error: parsed.error };
      }
      const filtered = state.activeModPatches.filter(
        (m) => m.packId !== parsed.patch.packId
      );
      const nextPatches = [...filtered, parsed.patch];
      try {
        const nextPack = buildActiveRulePack(nextPatches);
        saveStoredModPatches(nextPatches);
        set({
          activeModPatches: nextPatches,
          activeRulePack: nextPack,
          statusNotice: {
            id: noticeSeq++,
            text:
              state.language === 'ar'
                ? `تم تفعيل حزمة المود (${parsed.patch.packId}) بنجاح`
                : `Activated mod RulePack (${parsed.patch.packId})`,
            tone: 'success',
          },
        });
        return { ok: true, packId: parsed.patch.packId };
      } catch (err) {
        return {
          ok: false,
          error: err instanceof Error ? err.message : 'RulePack merge failed',
        };
      }
    },

    loadSampleRulePackMod: () => {
      const res = get().importRulePackMod(
        JSON.stringify(SAMPLE_ALEXANDRIA_1947_MOD_PATCH)
      );
      return res.ok;
    },

    removeRulePackMod: (packId) => {
      const state = get();
      const nextPatches = state.activeModPatches.filter(
        (m) => m.packId !== packId
      );
      const nextPack = buildActiveRulePack(nextPatches);
      saveStoredModPatches(nextPatches);
      set({
        activeModPatches: nextPatches,
        activeRulePack: nextPack,
        statusNotice: {
          id: noticeSeq++,
          text:
            state.language === 'ar'
              ? `تمت إزالة حزمة المود (${packId})`
              : `Removed mod RulePack (${packId})`,
          tone: 'info',
        },
      });
    },

    resetRulePackMods: () => {
      const state = get();
      saveStoredModPatches([]);
      set({
        activeModPatches: [],
        activeRulePack: DEFAULT_CAIRO_1947_RULE_PACK,
        statusNotice: {
          id: noticeSeq++,
          text:
            state.language === 'ar'
              ? 'تمت استعادة حزمة قواعد القاهرة ١٩٤٧ الأصلية'
              : 'Restored default 1947 Cairo RulePack',
          tone: 'info',
        },
      });
    },

    markOnboardingCompleted: () => set({ hasCompletedOnboarding: true }),

    startNewGame: (openCreator = true) => {
      const state = get();
      activeInkRunner = null;
      activeStorylet = null;
      const freshPortfolio = createInitialPropertyPortfolio(
        propertyCatalog,
        DEFAULT_STARTING_PROPERTY_ID
      );
      const freshProfile = buildInitialPlayerProfile(
        createDefaultCharacterDraft(state.activeRulePack),
        state.activeRulePack
      ).profile;
      set({
        propertyPortfolio: freshPortfolio,
        location: STARTING_PROPERTY.sceneBinding.exteriorLocation,
        playerPosition: {
          ...SPAWN_POSITIONS[STARTING_PROPERTY.sceneBinding.exteriorLocation],
        },
        nearbyInteractableId: null,
        nearbyPasserby: null,
        day: 1,
        timeSlot: 'morning',
        energy: 100,
        piasters: 1400,
        rentAmountPiasters: deriveNetWeeklyRentDue(freshPortfolio),
        nextRentDay: 7,
        rentOverdue: false,
        activeJobId: null,
        jobHiredDay: null,
        workedDay: 0,
        shiftsCompleted: 0,
        flags: [
          'unemployed',
          'countryside_newcomer',
          `resides_${STARTING_PROPERTY.districtId}`,
        ],
        seenLineIds: [],
        dialogueSeed: 47,
        lastReadPaperDay: 0,
        events: [],
        beliefs: [],
        relationships: [],
        completedInkScenes: [],
        completedStoryletIds: [],
        dailySocialGains: [],
        playerName: '',
        playerRuleProfile: cloneRuleProfile(freshProfile),
        hasCompletedOnboarding: !openCreator,
        knowledgeLedger: createInitialKnowledgeLedger(
          STARTING_PROPERTY.sceneBinding.exteriorLocation,
          STARTING_PROPERTY.sceneBinding.interiorLocation
        ),
        activeDialogue: null,
        newspaperOpen: false,
        officeOpen: false,
        shopOpen: false,
        shopfrontOpen: false,
        savesOpen: false,
        settingsOpen: false,
        characterCreationOpen: openCreator,
        rankSheetOpen: false,
        furnishMode: false,
        selectedFurnitureId: null,
        furniture: [
          { id: 'radio_table', x: -2.2, z: 1.6 },
          { id: 'armchair', x: 1.8, z: 1.1 },
          { id: 'rug', x: 0.0, z: 0.2 },
        ],
        statusNotice: {
          id: noticeSeq++,
          text:
            state.language === 'ar'
              ? 'بدأت رحلة جديدة في القاهرة ١٩٤٧'
              : 'Started a fresh 1947 Cairo journey',
          tone: 'info',
        },
      });
    },

    getPlayerRuleSnapshot: () => {
      const state = get();
      const ctx = buildPlayerRuleContext({
        profile: state.playerRuleProfile,
        piasters: state.piasters,
        propertyPortfolio: state.propertyPortfolio,
        knowledgeLedger: state.knowledgeLedger,
      });
      const effectiveTitle = deriveEffectiveSocialTitle(
        ctx,
        state.activeRulePack
      );
      const unlockedAppearances = evaluateAppearanceUnlocks(
        ctx,
        state.activeRulePack
      );
      return {
        effectiveTitle,
        resolvedAttributes: resolveAllAttributes(
          state.playerRuleProfile,
          state.activeRulePack,
          effectiveTitle.id
        ),
        eligiblePromotions: listEligiblePromotions(
          ctx,
          state.activeRulePack
        ),
        eligibleRoyalTitles: listEligibleRoyalTitles(
          ctx,
          state.activeRulePack
        ),
        unlockedAppearances,
        resolvedVisuals: resolvePlayerVisuals(
          state.playerRuleProfile,
          unlockedAppearances,
          effectiveTitle.id
        ),
      };
    },

    restoreSimulationState: (snapshot) => {
      activeInkRunner = null;
      activeStorylet = null;
      set({
        language: snapshot.language,
        visualMode: snapshot.visualMode,
        propertyPortfolio: clonePortfolio(snapshot.propertyPortfolio),
        location: snapshot.location,
        playerPosition: { ...SPAWN_POSITIONS[snapshot.location] },
        nearbyInteractableId: null,
        day: snapshot.day,
        timeSlot: snapshot.timeSlot,
        energy: snapshot.energy,
        piasters: snapshot.piasters,
        rentAmountPiasters: deriveNetWeeklyRentDue(snapshot.propertyPortfolio),
        nextRentDay: snapshot.nextRentDay,
        rentOverdue: snapshot.rentOverdue,
        activeJobId: snapshot.activeJobId,
        jobHiredDay: snapshot.jobHiredDay,
        workedDay: snapshot.workedDay ?? 0,
        shiftsCompleted: snapshot.shiftsCompleted ?? 0,
        flags: [...snapshot.flags],
        seenLineIds: [...snapshot.seenLineIds],
        dialogueSeed: snapshot.dialogueSeed,
        lastReadPaperDay: snapshot.lastReadPaperDay,
        furniture: snapshot.furniture.map((item) => ({ ...item })),
        events: (snapshot.events ?? []).map((e) => ({
          ...e,
          actors: [...e.actors],
          witnesses: [...e.witnesses],
          tags: [...e.tags],
        })),
        beliefs: (snapshot.beliefs ?? []).map((b) => ({ ...b })),
        relationships: (snapshot.relationships ?? []).map((r) => ({
          ...r,
          tags: [...r.tags],
        })),
        completedInkScenes: [...(snapshot.completedInkScenes ?? [])],
        completedStoryletIds: [...(snapshot.completedStoryletIds ?? [])],
        knowledgeLedger: (snapshot.knowledgeLedger ?? []).map((k) => ({ ...k })),
        dailySocialGains: (snapshot.dailySocialGains ?? []).map((g) => ({ ...g })),
        playerName: snapshot.playerName ?? '',
        hasCompletedOnboarding: snapshot.hasCompletedOnboarding ?? true,
        playerRuleProfile: snapshot.playerRuleProfile
          ? cloneRuleProfile(snapshot.playerRuleProfile)
          : cloneRuleProfile(DEFAULT_INITIAL_RULE_PROFILE),
        activeDialogue: null,
        newspaperOpen: false,
        officeOpen: false,
        shopOpen: false,
        shopfrontOpen: false,
        savesOpen: false,
        settingsOpen: false,
        characterCreationOpen: false,
        rankSheetOpen: false,
        furnishMode: false,
        selectedFurnitureId: null,
      });
    },
  };
});
