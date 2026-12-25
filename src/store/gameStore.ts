import { create } from 'zustand';
import { cairoSoundscape } from '../audio/soundscape';
import { loadByokSettings } from '../narrative/byokRealizer';
import { getRumorCatalog } from '../sim/contentRegistry';
import {
  applyStudioPackToRegistry,
  loadStoredStudioPack,
} from '../sim/creationStudio';
import { RENT_CYCLE_DAYS, STARTING_PIASTERS } from '../sim/economy';
import { SPAWN_POSITIONS } from '../sim/interactions';
import { createInitialKnowledgeLedger } from '../sim/knowledge';
import { buildActiveRulePack, loadStoredModPatches } from '../sim/rules';
import { createInitialRumors } from '../sim/rumors';
import {
  getInitialDiscoveredBarberIds,
  getInitialOwnedWardrobeIds,
} from '../sim/wardrobeAndBarbers';
import { createDialogueJobActions } from './slices/dialogueJobSlice';
import { createModalSalonActions } from './slices/modalSalonSlice';
import { createPropertyWorldActions } from './slices/propertyWorldSlice';
import { createRulesLifecycleActions } from './slices/rulesLifecycleSlice';
import {
  clonePortfolio,
  cloneRuleProfile,
  DEFAULT_INITIAL_RULE_PROFILE,
  deriveNetWeeklyRentDue,
  INITIAL_PORTFOLIO,
  STARTING_PROPERTY,
  wardrobeAndBarbersCatalog,
  type GameStoreState,
} from './storeShared';

export {
  extractSimulationState,
  furnitureShopCatalog,
  neighborhoodStorylets,
  newspaperContent,
  npcDialoguePools,
  officeContent,
  propertyCatalog,
  resolveVocativeAddressForNpc,
  starterJobsCatalog,
  wardrobeAndBarbersCatalog,
  type GameStoreState,
} from './storeShared';

const initialStudioPack = loadStoredStudioPack();
applyStudioPackToRegistry(initialStudioPack);

export const useGameStore = create<GameStoreState>((set, get) => ({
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
  rumors: createInitialRumors(getRumorCatalog(), 1),
  proactiveInitiatedKeys: [],
  pendingProactivePrompt: null,
  recentClauseIds: [],
  playerName: '',
  playerRuleProfile: cloneRuleProfile(DEFAULT_INITIAL_RULE_PROFILE),
  activeModPatches: loadStoredModPatches(),
  activeRulePack: buildActiveRulePack(loadStoredModPatches()),
  hasCompletedOnboarding: false,
  ownedWardrobeIds: getInitialOwnedWardrobeIds(wardrobeAndBarbersCatalog),
  discoveredBarberIds: getInitialDiscoveredBarberIds(wardrobeAndBarbersCatalog),
  currentBarberId: null,
  knowledgeLedger: createInitialKnowledgeLedger(
    STARTING_PROPERTY.sceneBinding.exteriorLocation,
    STARTING_PROPERTY.sceneBinding.interiorLocation
  ),
  activeDialogue: null,
  mainMenuOpen: false,
  creationStudioOpen: false,
  creationStudioPack: initialStudioPack,
  barberSalonOpen: false,
  activeSalonVenueId: null,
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

  ...createPropertyWorldActions(set, get),
  ...createModalSalonActions(set, get),
  ...createDialogueJobActions(set, get),
  ...createRulesLifecycleActions(set, get),
}));
