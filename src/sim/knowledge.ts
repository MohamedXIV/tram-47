import type { DistrictId } from './propertyMarket';
import type { BilingualText, Language, LocationId, NpcId } from './types';

/**
 * D-13: Symmetric Knowledge Fog-of-War & Diegetic Wayfinding
 *
 * Player and NPCs share the exact same KnowledgeEntry ledger:
 * - Neither side magically knows names, jobs, residences, or places until
 *   learned via introduction, observation, newspaper, or asking someone.
 * - Locations progress epistemically:
 *   unknown -> heard_clue -> knows_transit -> knows_local_direction -> visited
 */

export type KnowledgeFactKind =
  | 'name'
  | 'occupation'
  | 'residence'
  | 'rumor'
  | 'place';

export type PlaceEpistemicStage =
  | 'unknown'
  | 'heard_clue'
  | 'knows_transit'
  | 'knows_local_direction'
  | 'visited';

export type KnowledgeSource =
  | 'introduced'
  | 'witnessed'
  | 'told_by_npc'
  | 'newspaper'
  | 'overheard'
  | 'visited';

export interface KnowledgeEntry {
  knowerId: string;
  subjectId: string;
  factKind: KnowledgeFactKind;
  value: string;
  source: KnowledgeSource;
  learnedDay: number;
}

export type WayfindingPlaceId =
  | 'hara_alley'
  | 'hara_room'
  | 'street'
  | 'staircase'
  | 'apartment'
  | 'villa_garden'
  | 'villa_salon'
  | 'office_archives'
  | 'office_accounts'
  | 'office_press'
  | 'zamalek_furnishings';

export interface WayfindingPlaceDefinition {
  id: WayfindingPlaceId;
  districtId: DistrictId;
  name: BilingualText;
  streetClue: BilingualText;
  transitDirections: BilingualText;
  localDirections: BilingualText;
}

export interface ObservableIdentityDescriptor {
  id: NpcId;
  observableDescriptor: BilingualText;
  interactPromptUnknown: BilingualText;
  knownFullLabel: BilingualText;
  interactPromptKnown: BilingualText;
  familiarDistricts: readonly DistrictId[];
  knownTransitPlaces: readonly WayfindingPlaceId[];
  knownLocalPlaces: readonly WayfindingPlaceId[];
}

const PLACE_STAGE_ORDER: Record<PlaceEpistemicStage, number> = {
  unknown: 0,
  heard_clue: 1,
  knows_transit: 2,
  knows_local_direction: 3,
  visited: 4,
};

export function comparePlaceStage(
  a: PlaceEpistemicStage,
  b: PlaceEpistemicStage
): number {
  return PLACE_STAGE_ORDER[a] - PLACE_STAGE_ORDER[b];
}

export function isPlaceStageAtLeast(
  current: PlaceEpistemicStage,
  minimum: PlaceEpistemicStage
): boolean {
  return PLACE_STAGE_ORDER[current] >= PLACE_STAGE_ORDER[minimum];
}

export const WAYFINDING_PLACES: Record<
  WayfindingPlaceId,
  WayfindingPlaceDefinition
> = {
  hara_alley: {
    id: 'hara_alley',
    districtId: 'sayeda_zeinab',
    name: { ar: 'الحارة الشعبية — السيدة زينب', en: "Hara Sha'biya — Sayeda Zeinab" },
    streetClue: { ar: 'حارة متفرعة قرب السيدة زينب', en: 'A side alley near Sayeda Zeinab' },
    transitDirections: {
      ar: 'على رجلك من آخر شارع ترام ٤٧، خمس دقايق وتدخل الحارة.',
      en: 'Five minutes on foot from the far end of Tram 47 Avenue.',
    },
    localDirections: {
      ar: 'ادخل من جنب القهوة البلدي، الباب الخشب على شمالك.',
      en: 'Turn past the local ahwa; the wooden doorway is on your left.',
    },
  },
  hara_room: {
    id: 'hara_room',
    districtId: 'sayeda_zeinab',
    name: { ar: 'أوضة السطح', en: 'Rooftop Room' },
    streetClue: { ar: 'فوق سطح بيت قديم بالحارة', en: 'Atop an old house in the alley' },
    transitDirections: {
      ar: 'جوه حارة السيدة زينب مباشرة.',
      en: 'Right inside Sayeda Zeinab alley.',
    },
    localDirections: {
      ar: 'اطلع السلم الخشب اللي جنب باب الحارة لحد آخر دور.',
      en: 'Take the wooden stairs beside the alley doorway to the top floor.',
    },
  },
  street: {
    id: 'street',
    districtId: 'effendiya_tram47',
    name: { ar: 'شارع حي الأفندية (خط ترام ٤٧)', en: 'Effendiya Avenue (Tram 47)' },
    streetClue: { ar: 'الشارع العمومي اللي بيمشي فيه ترام ٤٧', en: 'The main avenue where Tram 47 runs' },
    transitDirections: {
      ar: 'امشي طوالي لآخر الحارة وهتلاقي قضبان ترام ٤٧ قدامك على طول.',
      en: 'Walk straight to the end of the alley and you will hit the Tram 47 tracks.',
    },
    localDirections: {
      ar: 'المحطة على الشمال، وعمارة البواب والكشك على اليمين.',
      en: 'The tram stop is on the left; the apartment building and newsstand are to the right.',
    },
  },
  staircase: {
    id: 'staircase',
    districtId: 'effendiya_tram47',
    name: { ar: 'سلم عمارة حي الأفندية', en: 'Effendiya Building Staircase' },
    streetClue: { ar: 'مدخل العمارة ذات الباب النحاسي', en: 'The building with the brass door' },
    transitDirections: {
      ar: 'على شارع ترام ٤٧ نفسه، خطوتين من المحطة.',
      en: 'Right on Tram 47 Avenue, a few steps from the stop.',
    },
    localDirections: {
      ar: 'الباب النحاسي اللي قاعد قدامه البواب في نص الشارع.',
      en: 'The brass doorway where the doorman sits mid-block.',
    },
  },
  apartment: {
    id: 'apartment',
    districtId: 'effendiya_tram47',
    name: { ar: 'شقة الدور التاني — حي الأفندية', en: 'Second-Floor Flat — Effendiya' },
    streetClue: { ar: 'شقة بالدور التاني بعمارة شارع الترام', en: 'A second-floor flat on Tram Avenue' },
    transitDirections: {
      ar: 'اركب أو امشي لشارع ترام ٤٧، العمارة في وش المحطة.',
      en: 'Head to Tram 47 Avenue; the building faces the stop.',
    },
    localDirections: {
      ar: 'ادخل من باب العمارة واطلع السلم للدور التاني على اليمين.',
      en: 'Enter the building doorway and climb to the second floor on the right.',
    },
  },
  villa_garden: {
    id: 'villa_garden',
    districtId: 'garden_city_zamalek',
    name: { ar: 'جاردن سيتي / الزمالك', en: 'Garden City / Zamalek Villas' },
    streetClue: { ar: 'حي الفيلات الهادئ قرب النيل', en: 'The quiet villa quarter near the Nile' },
    transitDirections: {
      ar: 'خد ترام ٤٧ لحد ميدان الإسماعيلية، ومن هناك بدل لترام الزمالك.',
      en: 'Take Tram 47 to Ismailia Square, then transfer to the Zamalek line.',
    },
    localDirections: {
      ar: 'بعد كوبري قصر النيل، تاني شارع شجر على إيدك الشمال عند سور الياسمين.',
      en: 'Past Qasr El Nil Bridge, second tree-lined street on the left by the jasmine wall.',
    },
  },
  villa_salon: {
    id: 'villa_salon',
    districtId: 'garden_city_zamalek',
    name: { ar: 'صالون فيلا الزمالك', en: 'Zamalek Villa Salon' },
    streetClue: { ar: 'داخل فيلا الياسمين بالزمالك', en: 'Inside the Jasmine Villa in Zamalek' },
    transitDirections: {
      ar: 'اركب ترام الزمالك وانزل عند شارع الشجر.',
      en: 'Take the Zamalek tram and get off at the tree-lined avenue.',
    },
    localDirections: {
      ar: 'ادخل من بوابة الحديقة واطلع السلم الرخام للصالون.',
      en: 'Pass through the garden gate and up the marble steps to the salon.',
    },
  },
  office_archives: {
    id: 'office_archives',
    districtId: 'abdeen_downtown',
    name: { ar: 'قلم المحفوظات — عابدين', en: 'Ministry Archives Desk — Abdeen' },
    streetClue: { ar: 'مبنى الديوان بشارع عابدين', en: 'The ministry wing off Abdeen Street' },
    transitDirections: {
      ar: 'اركب ترام ٤٧ من المحطة العمومية وانزل في محطة ميدان عابدين.',
      en: 'Board Tram 47 from the avenue stop and alight at Abdeen Square.',
    },
    localDirections: {
      ar: 'أول ما تنزل عابدين، اسأل عن مبنى السجلات ورا البوستة؛ الدور الأرضي شباك ٣.',
      en: 'From Abdeen Square, walk behind the Post Office to the Records Hall, ground floor window 3.',
    },
  },
  office_accounts: {
    id: 'office_accounts',
    districtId: 'abdeen_downtown',
    name: { ar: 'مكتب حسابات شارع فؤاد', en: 'Fouad Street Accounting House' },
    streetClue: { ar: 'مكتب تجاري بشارع فؤاد الأول', en: 'A commercial office on Fouad I Street' },
    transitDirections: {
      ar: 'اركب ترام ٤٧ لحد العتبة ومن هناك امشي دقيقتين لشارع فؤاد.',
      en: 'Ride Tram 47 to Ataba, then walk two minutes toward Fouad Street.',
    },
    localDirections: {
      ar: 'عمارة الرخام اللي فوق محل الساعات، الدور التالت عند شوقي بك.',
      en: 'The marble building above the watchmaker, third floor—ask for Shawky Bey.',
    },
  },
  office_press: {
    id: 'office_press',
    districtId: 'abdeen_downtown',
    name: { ar: 'مطبعة وصحيفة وسط البلد', en: 'Downtown Press & Copy Desk' },
    streetClue: { ar: 'دار صحافة قرب شارع سليمان باشا', en: 'A press house near Soliman Pasha Street' },
    transitDirections: {
      ar: 'اركب ترام ٤٧ وانزل محطة سليمان باشا في وسط البلد.',
      en: 'Take Tram 47 and step off at Soliman Pasha stop downtown.',
    },
    localDirections: {
      ar: 'صوت المطبعة هيوصلك؛ تاني ناصية بعد سينما مترو.',
      en: 'Follow the hum of the presses—second corner past Cinema Metro.',
    },
  },
  zamalek_furnishings: {
    id: 'zamalek_furnishings',
    districtId: 'effendiya_tram47',
    name: { ar: 'معرض الزمالك للمفروشات', en: 'Zamalek Furnishings Showroom' },
    streetClue: { ar: 'معرض أثاث له فرع على شارع الترام', en: 'A furnishings showroom with a branch on Tram Avenue' },
    transitDirections: {
      ar: 'مش محتاج ترام تاني — ليه فرع على آخر شارع ترام ٤٧ يمين.',
      en: 'No transfer needed—their branch sits down the right end of Tram 47 Avenue.',
    },
    localDirections: {
      ar: 'بعد كشك الجرايد ببابين، الفاترينة اللي فيها جرامافون وأباجورة نحاس.',
      en: 'Two doors past the newsstand—look for the brass lamp and gramophone in the window.',
    },
  },
};

export const NPC_IDENTITY_DESCRIPTORS: Record<NpcId, ObservableIdentityDescriptor> = {
  moallem_abdo: {
    id: 'moallem_abdo',
    observableDescriptor: { ar: 'صاحب القهوة البلدي', en: 'The Ahwa Proprietor' },
    interactPromptUnknown: { ar: 'كلم صاحب القهوة', en: 'Talk to the Ahwa Proprietor' },
    knownFullLabel: {
      ar: 'المعلم عبده — صاحب القهوة البلدي',
      en: 'Moallem Abdo — Ahwa Proprietor',
    },
    interactPromptKnown: { ar: 'كلم المعلم عبده', en: 'Talk to Moallem Abdo' },
    familiarDistricts: ['sayeda_zeinab', 'effendiya_tram47'],
    knownTransitPlaces: ['street', 'office_archives', 'office_accounts', 'zamalek_furnishings'],
    knownLocalPlaces: ['hara_alley', 'hara_room', 'street'],
  },
  umm_ibrahim: {
    id: 'umm_ibrahim',
    observableDescriptor: { ar: 'سيدة من الحارة', en: 'Alley Neighbor' },
    interactPromptUnknown: { ar: 'كلم جارة الحارة', en: 'Talk to the Alley Neighbor' },
    knownFullLabel: {
      ar: 'أم إبراهيم — جارة الحارة',
      en: 'Umm Ibrahim — Hara Neighbor',
    },
    interactPromptKnown: { ar: 'كلم أم إبراهيم', en: 'Talk to Umm Ibrahim' },
    familiarDistricts: ['sayeda_zeinab'],
    knownTransitPlaces: ['street'],
    knownLocalPlaces: ['hara_alley', 'hara_room'],
  },
  amm_hassan: {
    id: 'amm_hassan',
    observableDescriptor: { ar: 'البواب', en: 'The Doorman' },
    interactPromptUnknown: { ar: 'كلم البواب', en: 'Talk to the Doorman' },
    knownFullLabel: { ar: 'عم حسن — البواب', en: 'Amm Hassan — Doorman' },
    interactPromptKnown: { ar: 'كلم عم حسن', en: 'Talk to Amm Hassan' },
    familiarDistricts: ['effendiya_tram47', 'sayeda_zeinab', 'abdeen_downtown'],
    knownTransitPlaces: [
      'street',
      'office_archives',
      'office_accounts',
      'office_press',
      'zamalek_furnishings',
      'villa_garden',
    ],
    knownLocalPlaces: ['street', 'staircase', 'apartment', 'zamalek_furnishings'],
  },
  madame_amina: {
    id: 'madame_amina',
    observableDescriptor: { ar: 'جارة الدور الأول', en: 'First-Floor Neighbor' },
    interactPromptUnknown: { ar: 'كلم جارة الدور الأول', en: 'Talk to the 1st-Floor Neighbor' },
    knownFullLabel: {
      ar: 'الست أمينة — جارة الدور الأول',
      en: 'Madame Amina — 1st Floor Neighbor',
    },
    interactPromptKnown: { ar: 'كلم الست أمينة', en: 'Talk to Madame Amina' },
    familiarDistricts: ['effendiya_tram47', 'garden_city_zamalek'],
    knownTransitPlaces: ['villa_garden', 'villa_salon', 'zamalek_furnishings', 'office_press'],
    knownLocalPlaces: ['staircase', 'apartment', 'villa_garden', 'villa_salon', 'zamalek_furnishings'],
  },
  nadia: {
    id: 'nadia',
    observableDescriptor: { ar: 'آنسة بشنطة جلد', en: 'Young Woman with Leather Satchel' },
    interactPromptUnknown: { ar: 'كلم الآنسة عند المحطة', en: 'Talk to the Woman at the Stop' },
    knownFullLabel: {
      ar: 'الآنسة نادية — رفيقة ترام ٤٧',
      en: 'Miss Nadia — Tram 47 Commuter',
    },
    interactPromptKnown: { ar: 'كلم الآنسة نادية', en: 'Talk to Miss Nadia' },
    familiarDistricts: ['effendiya_tram47', 'abdeen_downtown', 'garden_city_zamalek'],
    knownTransitPlaces: [
      'office_archives',
      'office_accounts',
      'office_press',
      'villa_garden',
      'zamalek_furnishings',
    ],
    knownLocalPlaces: [
      'street',
      'staircase',
      'office_archives',
      'office_accounts',
      'office_press',
    ],
  },
};

export function getJobOfficePlaceId(jobId: string | null): WayfindingPlaceId | null {
  switch (jobId) {
    case 'archives_clerk':
      return 'office_archives';
    case 'junior_accountant':
      return 'office_accounts';
    case 'copy_editor':
      return 'office_press';
    default:
      return null;
  }
}

export function createInitialKnowledgeLedger(
  startingExterior: LocationId = 'hara_alley',
  startingInterior: LocationId = 'hara_room'
): KnowledgeEntry[] {
  return [
    {
      knowerId: 'player',
      subjectId: startingExterior,
      factKind: 'place',
      value: 'visited',
      source: 'visited',
      learnedDay: 1,
    },
    {
      knowerId: 'player',
      subjectId: startingInterior,
      factKind: 'place',
      value: 'visited',
      source: 'visited',
      learnedDay: 1,
    },
    {
      knowerId: 'player',
      subjectId: 'street',
      factKind: 'place',
      value: 'heard_clue',
      source: 'overheard',
      learnedDay: 1,
    },
  ];
}

export function recordKnowledge(
  ledger: readonly KnowledgeEntry[],
  entry: KnowledgeEntry
): KnowledgeEntry[] {
  const idx = ledger.findIndex(
    (k) =>
      k.knowerId === entry.knowerId &&
      k.subjectId === entry.subjectId &&
      k.factKind === entry.factKind
  );

  if (idx === -1) {
    return [...ledger, entry];
  }

  const existing = ledger[idx];
  if (entry.factKind === 'place') {
    const prevStage = existing.value as PlaceEpistemicStage;
    const nextStage = entry.value as PlaceEpistemicStage;
    if (comparePlaceStage(nextStage, prevStage) <= 0) {
      return [...ledger];
    }
  }

  const next = [...ledger];
  next[idx] = entry;
  return next;
}

export function getKnownFact(
  ledger: readonly KnowledgeEntry[],
  knowerId: string,
  subjectId: string,
  factKind: KnowledgeFactKind
): KnowledgeEntry | undefined {
  return ledger.find(
    (k) =>
      k.knowerId === knowerId &&
      k.subjectId === subjectId &&
      k.factKind === factKind
  );
}

export function knowsFact(
  ledger: readonly KnowledgeEntry[],
  knowerId: string,
  subjectId: string,
  factKind: KnowledgeFactKind,
  expectedValue?: string
): boolean {
  const found = getKnownFact(ledger, knowerId, subjectId, factKind);
  if (!found) return false;
  if (expectedValue === undefined) return true;
  return found.value === expectedValue;
}

export function getPlaceStage(
  ledger: readonly KnowledgeEntry[],
  knowerId: string,
  placeId: string
): PlaceEpistemicStage {
  const found = getKnownFact(ledger, knowerId, placeId, 'place');
  if (!found) return 'unknown';
  return found.value as PlaceEpistemicStage;
}

export function advancePlaceStage(
  ledger: readonly KnowledgeEntry[],
  knowerId: string,
  placeId: string,
  stage: PlaceEpistemicStage,
  source: KnowledgeSource,
  day: number
): KnowledgeEntry[] {
  return recordKnowledge(ledger, {
    knowerId,
    subjectId: placeId,
    factKind: 'place',
    value: stage,
    source,
    learnedDay: day,
  });
}

export function getInquirablePlacesForPlayer(
  ledger: readonly KnowledgeEntry[]
): WayfindingPlaceDefinition[] {
  const results: WayfindingPlaceDefinition[] = [];
  for (const place of Object.values(WAYFINDING_PLACES)) {
    const stage = getPlaceStage(ledger, 'player', place.id);
    if (stage === 'heard_clue' || stage === 'knows_transit') {
      results.push(place);
    }
  }
  return results;
}

export function resolveSpeakerDisplayName(
  speakerId: string,
  language: Language,
  ledger: readonly KnowledgeEntry[]
): string {
  const desc = NPC_IDENTITY_DESCRIPTORS[speakerId as NpcId];
  if (!desc) return speakerId;
  const knowsName = knowsFact(ledger, 'player', speakerId, 'name');
  return knowsName
    ? desc.knownFullLabel[language]
    : desc.observableDescriptor[language];
}

export function resolveNpcInteractLabel(
  npcId: NpcId,
  language: Language,
  ledger: readonly KnowledgeEntry[]
): string {
  const desc = NPC_IDENTITY_DESCRIPTORS[npcId];
  const knowsName = knowsFact(ledger, 'player', npcId, 'name');
  return knowsName
    ? desc.interactPromptKnown[language]
    : desc.interactPromptUnknown[language];
}

export type DirectionInquiryOutcome =
  | 'learned_transit'
  | 'learned_local_direction'
  | 'already_visited'
  | 'does_not_know';

export interface DirectionInquiryResult {
  outcome: DirectionInquiryOutcome;
  newStage: PlaceEpistemicStage;
  reply: BilingualText;
  nextLedger: KnowledgeEntry[];
}

export function askNpcAboutPlace(params: {
  ledger: readonly KnowledgeEntry[];
  npcId: NpcId;
  placeId: WayfindingPlaceId;
  day: number;
}): DirectionInquiryResult {
  const { ledger, npcId, placeId, day } = params;
  const npc = NPC_IDENTITY_DESCRIPTORS[npcId];
  const place = WAYFINDING_PLACES[placeId];
  const currentStage = getPlaceStage(ledger, 'player', placeId);

  if (currentStage === 'visited') {
    return {
      outcome: 'already_visited',
      newStage: 'visited',
      reply: {
        ar: `إنت روحت ${place.name.ar} قبل كده بنفسك يا أفندي، خلاص بقيت عارف السكة.`,
        en: `You have already been to ${place.name.en} yourself—you know the way now.`,
      },
      nextLedger: [...ledger],
    };
  }

  const npcKnowsLocal = npc.knownLocalPlaces.includes(placeId);
  const npcKnowsTransit =
    npc.knownTransitPlaces.includes(placeId) || npcKnowsLocal;

  // Stage 1 -> 2: Needs transit route
  if (currentStage === 'unknown' || currentStage === 'heard_clue') {
    if (npcKnowsTransit) {
      const nextLedger = advancePlaceStage(
        ledger,
        'player',
        placeId,
        'knows_transit',
        'told_by_npc',
        day
      );
      return {
        outcome: 'learned_transit',
        newStage: 'knows_transit',
        reply: place.transitDirections,
        nextLedger,
      };
    }

    return {
      outcome: 'does_not_know',
      newStage: currentStage,
      reply: {
        ar: 'والله يا أفندي معرفش السكة لهناك بالظبط، اسأل حد بيركب الترام أو قريب من الحي ده.',
        en: "Honestly, I don't know the exact way there—better ask someone who rides the tram or lives near that quarter.",
      },
      nextLedger: [...ledger],
    };
  }

  // Stage 2 -> 3: Already knows transit, asking for local street directions
  if (currentStage === 'knows_transit') {
    if (npcKnowsLocal) {
      const nextLedger = advancePlaceStage(
        ledger,
        'player',
        placeId,
        'knows_local_direction',
        'told_by_npc',
        day
      );
      return {
        outcome: 'learned_local_direction',
        newStage: 'knows_local_direction',
        reply: place.localDirections,
        nextLedger,
      };
    }

    return {
      outcome: 'does_not_know',
      newStage: currentStage,
      reply: {
        ar: 'أعرف بس الترام اللي يوصلك للناحية دي، إنما العنوان جوه الشوارع لأ والله—اسأل حد هناك لما تنزل.',
        en: 'I only know which tram takes you that way, not the exact side street—ask someone once you step off.',
      },
      nextLedger: [...ledger],
    };
  }

  // Already knows_local_direction
  return {
    outcome: 'learned_local_direction',
    newStage: 'knows_local_direction',
    reply: place.localDirections,
    nextLedger: [...ledger],
  };
}

export interface ActorWayfindingProfile {
  knownTransitPlaces: readonly WayfindingPlaceId[];
  knownLocalPlaces: readonly WayfindingPlaceId[];
}

/**
 * D-13 + D-14 unified wayfinding inquiry that works for any composed ActorEntity
 * (Core, Secondary district anchor, or Generated Background passerby).
 */
export function askActorAboutPlace(params: {
  ledger: readonly KnowledgeEntry[];
  profile: ActorWayfindingProfile;
  placeId: WayfindingPlaceId;
  day: number;
}): DirectionInquiryResult {
  const { ledger, profile, placeId, day } = params;
  const place = WAYFINDING_PLACES[placeId];
  const currentStage = getPlaceStage(ledger, 'player', placeId);

  if (currentStage === 'visited') {
    return {
      outcome: 'already_visited',
      newStage: 'visited',
      reply: {
        ar: `إنت روحت ${place.name.ar} قبل كده بنفسك يا أفندي، خلاص بقيت عارف السكة.`,
        en: `You have already been to ${place.name.en} yourself—you know the way now.`,
      },
      nextLedger: [...ledger],
    };
  }

  const actorKnowsLocal = profile.knownLocalPlaces.includes(placeId);
  const actorKnowsTransit =
    profile.knownTransitPlaces.includes(placeId) || actorKnowsLocal;

  if (currentStage === 'unknown' || currentStage === 'heard_clue') {
    if (actorKnowsTransit) {
      return {
        outcome: 'learned_transit',
        newStage: 'knows_transit',
        reply: place.transitDirections,
        nextLedger: advancePlaceStage(
          ledger,
          'player',
          placeId,
          'knows_transit',
          'told_by_npc',
          day
        ),
      };
    }
    return {
      outcome: 'does_not_know',
      newStage: currentStage,
      reply: {
        ar: 'والله يا أفندي معرفش السكة لهناك، أنا مش من الناحية دي.',
        en: "Honestly, I don't know the way there—I'm not familiar with that quarter.",
      },
      nextLedger: [...ledger],
    };
  }

  if (currentStage === 'knows_transit') {
    if (actorKnowsLocal) {
      return {
        outcome: 'learned_local_direction',
        newStage: 'knows_local_direction',
        reply: place.localDirections,
        nextLedger: advancePlaceStage(
          ledger,
          'player',
          placeId,
          'knows_local_direction',
          'told_by_npc',
          day
        ),
      };
    }
    return {
      outcome: 'does_not_know',
      newStage: currentStage,
      reply: {
        ar: 'أعرف بس الترام اللي يروح الناحية دي، إنما الشارع من جوه معرفوش والله.',
        en: 'I only know which tram goes that way, not the exact side street.',
      },
      nextLedger: [...ledger],
    };
  }

  return {
    outcome: 'learned_local_direction',
    newStage: 'knows_local_direction',
    reply: place.localDirections,
    nextLedger: [...ledger],
  };
}
