import { adjustRelationship, recordBelief, recordWorldEvent } from './ledgers';
import type {
  BilingualText,
  CharacterBelief,
  LocationId,
  NpcId,
  RelationshipRecord,
  TimeSlot,
  WorldEvent,
} from './types';

/**
 * D-16: Non-Player-Centric Living World (LifeMatrix)
 *
 * The player is not the center of the universe:
 * - Core & Secondary NPCs have independent daily goals, obligations, and moods
 *   driven by the Cairo calendar rather than waiting for player triggers.
 * - NPCs can be off-screen running their own errands or busy with obligations.
 * - On every time-slot transition, off-screen NPC-to-NPC interactions run
 *   autonomously, updating NPC-to-NPC relationships, beliefs, and WorldEvents
 *   without requiring player presence.
 */

export type NpcAvailability = 'available' | 'busy_brief' | 'offscreen';

export interface NpcDailyPlanSlot {
  timeSlot: TimeSlot;
  location: LocationId | 'offscreen_cairo';
  activity: BilingualText;
  availability: NpcAvailability;
}

export interface NpcDailyPlan {
  npcId: NpcId;
  day: number;
  mood: 'focused' | 'warm' | 'preoccupied' | 'tired';
  personalGoal: BilingualText;
  slots: Record<TimeSlot, NpcDailyPlanSlot>;
}

export interface OffscreenWorldBeat {
  id: string;
  day: number;
  timeSlot: TimeSlot;
  location: LocationId;
  actors: [NpcId, NpcId];
  summary: BilingualText;
  proposition: string;
  propositionValue: string;
  relationshipDelta: {
    familiarity?: number;
    affection?: number;
    trust?: number;
    respect?: number;
  };
}

interface GoalTemplate {
  mood: NpcDailyPlan['mood'];
  goal: BilingualText;
  busySlot: TimeSlot;
  busyActivity: BilingualText;
}

const NPC_GOAL_ROTATION: Record<NpcId, readonly GoalTemplate[]> = {
  nadia: [
    {
      mood: 'focused',
      goal: {
        ar: 'فهرسة مجلدات قديمة في مكتبة الديوان قبل الظهر.',
        en: 'Cataloguing rare volumes at the ministry library before noon.',
      },
      busySlot: 'commute',
      busyActivity: {
        ar: 'تراجع ملاحظات الفهرسة قبل وصول الترام.',
        en: 'Reviewing catalogue notes before the tram arrives.',
      },
    },
    {
      mood: 'preoccupied',
      goal: {
        ar: 'زيارة خالتها المريضة في الزمالك بعد الشغل.',
        en: 'Visiting her unwell aunt in Zamalek after work.',
      },
      busySlot: 'evening',
      busyActivity: {
        ar: 'تستعد للخروج بسرعة لحق الترام.',
        en: 'Hurrying to catch the evening tram.',
      },
    },
    {
      mood: 'warm',
      goal: {
        ar: 'شراء رواية جديدة من مكتبة وسط البلد.',
        en: 'Picking up a new novel from a downtown bookshop.',
      },
      busySlot: 'morning',
      busyActivity: {
        ar: 'تقرأ مقالاً نقدياً بهدوء عند المحطة.',
        en: 'Quietly reading a literary review at the stop.',
      },
    },
  ],
  madame_amina: [
    {
      mood: 'preoccupied',
      goal: {
        ar: 'متابعة إصلاح مصباح السلم مع المالك.',
        en: 'Following up with the landlord on the staircase lamp repair.',
      },
      busySlot: 'morning',
      busyActivity: {
        ar: 'تكتب مذكرة قصيرة لصاحب العمارة.',
        en: 'Writing a brisk note to the building owner.',
      },
    },
    {
      mood: 'warm',
      goal: {
        ar: 'تحضير شاي النعناع لاستقبال قريبتها في العصر.',
        en: 'Preparing mint tea for an afternoon family visit.',
      },
      busySlot: 'evening',
      busyActivity: {
        ar: 'ترتب صينية الشاي على البسطة.',
        en: 'Arranging the tea tray on the landing.',
      },
    },
  ],
  amm_hassan: [
    {
      mood: 'focused',
      goal: {
        ar: 'تلميع نحاس باب العمارة وفرز جوابات البريد.',
        en: 'Polishing the brass door fittings and sorting the morning mail.',
      },
      busySlot: 'morning',
      busyActivity: {
        ar: 'يفرز مظاريف السكان بتركيز.',
        en: 'Sorting tenant envelopes with focus.',
      },
    },
    {
      mood: 'tired',
      goal: {
        ar: 'تحصيل إيصالات المياه والكهرباء من الأدوار العليا.',
        en: 'Collecting utility receipts from the upper floors.',
      },
      busySlot: 'work',
      busyActivity: {
        ar: 'يراجع دفتر الإيصالات على كرسيه.',
        en: 'Checking the receipt ledger on his stool.',
      },
    },
  ],
  moallem_abdo: [
    {
      mood: 'focused',
      goal: {
        ar: 'الاتفاق مع مورد البن على تسعيرة الأسبوع.',
        en: 'Negotiating this week’s coffee bean price with the supplier.',
      },
      busySlot: 'morning',
      busyActivity: {
        ar: 'يفحص شوال البن الجديد أمام القهوة.',
        en: 'Inspecting a fresh sack of coffee beans outside the ahwa.',
      },
    },
    {
      mood: 'warm',
      goal: {
        ar: 'تجهيز راديو القهوة لسهرة أم كلثوم.',
        en: 'Tuning the ahwa radio for the evening broadcast.',
      },
      busySlot: 'evening',
      busyActivity: {
        ar: 'يضبط إبرة الراديو ويصب الشاي للزبائن.',
        en: 'Tuning the radio dial and pouring tea for regulars.',
      },
    },
  ],
  umm_ibrahim: [
    {
      mood: 'focused',
      goal: {
        ar: 'شراء مستلزمات البيت من سوق السيدة زينب بدري.',
        en: 'Buying household groceries early at Sayeda Zeinab market.',
      },
      busySlot: 'morning',
      busyActivity: {
        ar: 'تتفقد قفة السوق قبل المشي.',
        en: 'Checking her market basket before heading out.',
      },
    },
    {
      mood: 'preoccupied',
      goal: {
        ar: 'متابعة أخبار ابنها في طنطا من مكتب البريد.',
        en: 'Checking the post office for news from her son in Tanta.',
      },
      busySlot: 'evening',
      busyActivity: {
        ar: 'تنتظر خطاباً عند عتبة البيت.',
        en: 'Waiting for a letter by the doorstep.',
      },
    },
  ],
};

/**
 * Generates an autonomous daily plan for a given NPC and Cairo day.
 * Deterministic so simulation and UI always agree without storing bloated plans.
 */
export function buildNpcDailyPlan(npcId: NpcId, day: number): NpcDailyPlan {
  const templates = NPC_GOAL_ROTATION[npcId];
  const tpl = templates[(Math.max(1, day) - 1) % templates.length];

  const baseLocations: Record<NpcId, Record<TimeSlot, LocationId | 'offscreen_cairo'>> = {
    nadia: {
      morning: 'street',
      commute: 'street',
      work: 'offscreen_cairo',
      evening: 'staircase',
      night: 'offscreen_cairo',
    },
    madame_amina: {
      morning: 'staircase',
      commute: 'street',
      work: 'street',
      evening: 'staircase',
      night: 'offscreen_cairo',
    },
    amm_hassan: {
      morning: 'street',
      commute: 'street',
      work: 'street',
      evening: 'street',
      night: 'street',
    },
    moallem_abdo: {
      morning: 'hara_alley',
      commute: 'hara_alley',
      work: 'hara_alley',
      evening: 'hara_alley',
      night: 'hara_alley',
    },
    umm_ibrahim: {
      morning: 'hara_alley',
      commute: 'offscreen_cairo',
      work: 'offscreen_cairo',
      evening: 'hara_alley',
      night: 'offscreen_cairo',
    },
  };

  const slots = {} as Record<TimeSlot, NpcDailyPlanSlot>;
  const timeSlots: readonly TimeSlot[] = [
    'morning',
    'commute',
    'work',
    'evening',
    'night',
  ];

  for (const slot of timeSlots) {
    const loc = baseLocations[npcId][slot];
    if (loc === 'offscreen_cairo') {
      slots[slot] = {
        timeSlot: slot,
        location: 'offscreen_cairo',
        activity: tpl.goal,
        availability: 'offscreen',
      };
    } else if (slot === tpl.busySlot) {
      slots[slot] = {
        timeSlot: slot,
        location: loc,
        activity: tpl.busyActivity,
        availability: 'busy_brief',
      };
    } else {
      slots[slot] = {
        timeSlot: slot,
        location: loc,
        activity: tpl.goal,
        availability: 'available',
      };
    }
  }

  return {
    npcId,
    day,
    mood: tpl.mood,
    personalGoal: tpl.goal,
    slots,
  };
}

export interface OffscreenTickInput {
  day: number;
  timeSlot: TimeSlot;
  playerLocation: LocationId;
  events: readonly WorldEvent[];
  beliefs: readonly CharacterBelief[];
  relationships: readonly RelationshipRecord[];
}

export interface OffscreenTickResult {
  events: WorldEvent[];
  beliefs: CharacterBelief[];
  relationships: RelationshipRecord[];
  generatedBeat: OffscreenWorldBeat | null;
}

const OFFSCREEN_BEAT_CATALOG: readonly {
  slot: TimeSlot;
  location: LocationId;
  actors: [NpcId, NpcId];
  summary: BilingualText;
  proposition: string;
  propositionValue: string;
  relationshipDelta: OffscreenWorldBeat['relationshipDelta'];
}[] = [
  {
    slot: 'morning',
    location: 'hara_alley',
    actors: ['moallem_abdo', 'umm_ibrahim'],
    summary: {
      ar: 'المعلم عبده وأم إبراهيم تناقشا في أسعار السكر والبن في سوق السيدة زينب.',
      en: 'Moallem Abdo and Umm Ibrahim compared sugar and coffee prices in Sayeda Zeinab.',
    },
    proposition: 'hara_market_prices_discussed',
    propositionValue: 'sugar_prices_high',
    relationshipDelta: { familiarity: 2, trust: 1 },
  },
  {
    slot: 'commute',
    location: 'street',
    actors: ['amm_hassan', 'nadia'],
    summary: {
      ar: 'عم حسن سلّم نادية جواباً وصل لها قبل ما تركب ترام ٤٧.',
      en: 'Amm Hassan handed Nadia an envelope before she boarded Tram 47.',
    },
    proposition: 'nadia_received_morning_mail',
    propositionValue: 'delivered_by_amm_hassan',
    relationshipDelta: { familiarity: 2, respect: 2 },
  },
  {
    slot: 'work',
    location: 'street',
    actors: ['amm_hassan', 'madame_amina'],
    summary: {
      ar: 'مدام أمينة وعم حسن اتفقا على موعد إصلاح لمبة السلم النحاسية.',
      en: 'Madame Amina and Amm Hassan agreed on when to fix the brass staircase lamp.',
    },
    proposition: 'staircase_lamp_repair_scheduled',
    propositionValue: 'agreed_by_neighbors',
    relationshipDelta: { familiarity: 2, trust: 2 },
  },
  {
    slot: 'evening',
    location: 'staircase',
    actors: ['madame_amina', 'nadia'],
    summary: {
      ar: 'مدام أمينة ونادية تبادلتا أخبار الكتب وجيران العمارة على البسطة.',
      en: 'Madame Amina and Nadia exchanged book notes and building news on the landing.',
    },
    proposition: 'staircase_evening_chat',
    propositionValue: 'shared_book_recommendation',
    relationshipDelta: { familiarity: 3, affection: 2 },
  },
];

/**
 * Advances the living world independently of the player.
 * Even if the player never speaks to anyone, NPCs live their day, exchange
 * beliefs, and evolve NPC-to-NPC relationships.
 */
export function simulateOffscreenWorldTick(
  input: OffscreenTickInput
): OffscreenTickResult {
  const candidate = OFFSCREEN_BEAT_CATALOG.find(
    (entry) => entry.slot === input.timeSlot
  );

  if (!candidate) {
    return {
      events: [...input.events],
      beliefs: [...input.beliefs],
      relationships: [...input.relationships],
      generatedBeat: null,
    };
  }

  const eventId = `offscreen_d${input.day}_${input.timeSlot}_${candidate.actors[0]}_${candidate.actors[1]}`;
  if (input.events.some((e) => e.id === eventId)) {
    return {
      events: [...input.events],
      beliefs: [...input.beliefs],
      relationships: [...input.relationships],
      generatedBeat: null,
    };
  }

  const [actorA, actorB] = candidate.actors;
  const witnesses: string[] = [actorA, actorB];
  if (input.playerLocation === candidate.location) {
    witnesses.push('player');
  }

  const nextEvents = recordWorldEvent(input.events, {
    id: eventId,
    type: 'npc_autonomous_interaction',
    day: input.day,
    timeSlot: input.timeSlot,
    location: candidate.location,
    actors: [actorA, actorB],
    witnesses,
    tags: ['life_matrix', 'offscreen_world', candidate.proposition],
  });

  let nextBeliefs = recordBelief(input.beliefs, {
    observerId: actorA,
    proposition: candidate.proposition,
    value: candidate.propositionValue,
    source: 'witnessed',
    confidence: 0.95,
    observedDay: input.day,
  });
  nextBeliefs = recordBelief(nextBeliefs, {
    observerId: actorB,
    proposition: candidate.proposition,
    value: candidate.propositionValue,
    source: 'witnessed',
    confidence: 0.95,
    observedDay: input.day,
  });

  // Update symmetric NPC-to-NPC relationships (independent of player).
  let nextRelationships = adjustRelationship(input.relationships, {
    fromId: actorA,
    toId: actorB,
    familiarityDelta: candidate.relationshipDelta.familiarity,
    affectionDelta: candidate.relationshipDelta.affection,
    trustDelta: candidate.relationshipDelta.trust,
    respectDelta: candidate.relationshipDelta.respect,
  });
  nextRelationships = adjustRelationship(nextRelationships, {
    fromId: actorB,
    toId: actorA,
    familiarityDelta: candidate.relationshipDelta.familiarity,
    affectionDelta: candidate.relationshipDelta.affection,
    trustDelta: candidate.relationshipDelta.trust,
    respectDelta: candidate.relationshipDelta.respect,
  });

  const beat: OffscreenWorldBeat = {
    id: eventId,
    day: input.day,
    timeSlot: input.timeSlot,
    location: candidate.location,
    actors: candidate.actors,
    summary: candidate.summary,
    proposition: candidate.proposition,
    propositionValue: candidate.propositionValue,
    relationshipDelta: candidate.relationshipDelta,
  };

  return {
    events: nextEvents,
    beliefs: nextBeliefs,
    relationships: nextRelationships,
    generatedBeat: beat,
  };
}
