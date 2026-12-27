import Dexie, { type Table } from 'dexie';
import { z } from 'zod';
import {
  BilingualTextSchema,
  LocationSchema,
  TimeSlotSchema,
} from '../narrative/schema';
import type { SaveSlotId, SimulationState } from '../sim/types';

// D-16 Pre-Release Save Policy: bump schema version cleanly on base-system refactors.
export const SAVE_SCHEMA_VERSION = 6;
export const MANUAL_SAVE_SLOT_IDS: readonly SaveSlotId[] = [1, 2, 3] as const;

export const FurnitureItemSchema = z.object({
  id: z.string().min(1),
  x: z.number().finite(),
  z: z.number().finite(),
});

export const WorldEventSchema = z.object({
  id: z.string().min(1),
  type: z.string().min(1),
  day: z.number().int().positive(),
  timeSlot: TimeSlotSchema,
  location: LocationSchema,
  actors: z.array(z.string()),
  witnesses: z.array(z.string()),
  tags: z.array(z.string()),
});

export const CharacterBeliefSchema = z.object({
  observerId: z.string().min(1),
  proposition: z.string().min(1),
  value: z.union([z.string(), z.boolean(), z.number()]),
  source: z.enum(['witnessed', 'told', 'newspaper', 'rumor']),
  confidence: z.number().min(0).max(1),
  observedDay: z.number().int().positive(),
});

export const RelationshipRecordSchema = z.object({
  fromId: z.string().min(1),
  toId: z.string().min(1),
  familiarity: z.number().min(0).max(100),
  affection: z.number().min(-100).max(100),
  trust: z.number().min(-100).max(100),
  respect: z.number().min(-100).max(100),
  tags: z.array(z.string()),
});

export const SubletTenantRecordSchema = z.object({
  tenantName: BilingualTextSchema,
  weeklyRentInPiasters: z.number().int().positive(),
  startedDay: z.number().int().positive(),
});

export const CommercialOpsStateSchema = z.object({
  stockUnits: z.number().int().nonnegative(),
  reputation: z.number().min(0).max(100),
  lastOperatedDay: z.number().int().nonnegative(),
});

export const PropertyHoldingSchema = z.object({
  propertyId: z.string().min(1),
  tenure: z.enum(['leased', 'owned']),
  acquiredDay: z.number().int().positive(),
  weeklyRentOutPiasters: z.number().int().nonnegative(),
  subletTenant: SubletTenantRecordSchema.nullable(),
  commercialOps: CommercialOpsStateSchema.nullable(),
});

export const PropertyPortfolioStateSchema = z.object({
  primaryResidenceId: z.string().min(1).nullable(),
  holdings: z.array(PropertyHoldingSchema),
  lastWeeklySettlementDay: z.number().int().positive(),
});

export const KnowledgeEntrySchema = z.object({
  knowerId: z.string().min(1),
  subjectId: z.string().min(1),
  factKind: z.enum(['name', 'occupation', 'residence', 'rumor', 'place']),
  value: z.string().min(1),
  source: z.enum([
    'introduced',
    'witnessed',
    'told_by_npc',
    'newspaper',
    'overheard',
    'visited',
  ]),
  learnedDay: z.number().int().positive(),
});

export const NpcMemoryEventSchema = z.object({
  kind: z.enum([
    'first_meeting',
    'exchanged_names',
    'player_shared_job',
    'player_shared_residence',
    'asked_directions',
    'used_service',
    'shared_rumor',
    'booked_pension',
    'leased_property',
    'invited_to_home',
    'resolved_followup',
  ]),
  day: z.number().int().positive(),
  location: LocationSchema,
  detail: z.string().optional(),
});

export const NpcFollowUpHookSchema = z.object({
  id: z.string().min(1),
  kind: z.enum([
    'directions_followup',
    'milestone_congrats',
    'lodging_checkin',
    'service_followup',
  ]),
  tag: z.string().min(1),
  subjectId: z.string().min(1),
  subjectLabel: BilingualTextSchema,
  createdDay: z.number().int().positive(),
  status: z.enum(['pending', 'resolved', 'expired']),
  minTierForDeepAsk: z
    .enum([
      'stranger',
      'recognized',
      'acquaintance',
      'neighbor_or_colleague',
      'confidant',
    ])
    .optional(),
});

export const NpcMemoryRecordSchema = z.object({
  npcId: z.string().min(1),
  interactionCount: z.number().int().nonnegative(),
  firstMetDay: z.number().int().positive(),
  firstMetLocation: LocationSchema,
  lastSpokenDay: z.number().int().positive(),
  lastSpokenMinute: z.number().min(0).max(1439.999),
  lastLocation: LocationSchema,
  lastTopic: z.string().optional(),
  events: z.array(NpcMemoryEventSchema),
  followUpHooks: z.array(NpcFollowUpHookSchema).optional(),
  recentClauseIds: z.array(z.string()).optional(),
});

export const DailySocialGainEntrySchema = z.object({
  day: z.number().int().positive(),
  npcId: z.string().min(1),
  familiarityGained: z.number().nonnegative(),
  affectionGained: z.number().nonnegative(),
  trustGained: z.number().nonnegative(),
  respectGained: z.number().nonnegative(),
  interactionsCount: z.number().int().nonnegative(),
});

export const RumorRecordSchema = z.object({
  id: z.string().min(1),
  topic: z.string().min(1),
  subjectId: z.string().min(1),
  text: BilingualTextSchema,
  knownByNpcIds: z.array(z.string().min(1)),
  sharedWithPlayer: z.boolean(),
  unlocksBarberId: z.string().min(1).optional(),
  heat: z.number().min(0).max(100),
  createdDay: z.number().int().positive(),
  tags: z.array(z.string()),
});

export const ActiveModifierSchema = z.object({
  stat: z.string().min(1),
  op: z.enum(['add', 'mul']),
  value: z.number(),
  sourceId: z.string().min(1),
  sourceLabel: BilingualTextSchema.optional(),
});

export const ActorRuleProfileSchema = z.object({
  baseAttributes: z.record(z.string(), z.number()),
  credentialId: z.string().min(1),
  capitalTierId: z.string().min(1).optional(),
  traits: z.array(z.string()),
  civilGradeId: z.string().min(1),
  grantedRoyalTitleId: z.string().min(1).optional(),
  annualSalary: z.number().nonnegative(),
  philanthropyTotal: z.number().nonnegative(),
  extraTags: z.array(z.string()).optional(),
  temporaryModifiers: z.array(ActiveModifierSchema).optional(),
  equippedAppearances: z
    .object({
      head: z.string().min(1).optional(),
      body: z.string().min(1).optional(),
      hat: z.string().min(1).optional(),
      accessory: z.string().min(1).optional(),
    })
    .optional(),
});

export const SimulationSnapshotSchema = z.object({
  schemaVersion: z.literal(SAVE_SCHEMA_VERSION),
  savedAt: z.string().min(1),
  state: z.object({
    day: z.number().int().positive(),
    minuteOfDay: z.number().min(0).max(1439.999).optional(),
    timeScale: z.union([z.literal(0), z.literal(1), z.literal(2), z.literal(3)]).optional(),
    timeSlot: TimeSlotSchema,
    energy: z.number().min(0).max(100),
    piasters: z.number().int().nonnegative(),
    rentAmountPiasters: z.number().int().nonnegative(),
    nextRentDay: z.number().int().positive(),
    rentOverdue: z.boolean(),
    activeJobId: z.string().nullable(),
    jobHiredDay: z.number().int().positive().nullable(),
    workedDay: z.number().int().nonnegative().default(0),
    shiftsCompleted: z.number().int().nonnegative().default(0),
    flags: z.array(z.string()),
    seenLineIds: z.array(z.string()),
    dialogueSeed: z.number().int(),
    lastReadPaperDay: z.number().int().nonnegative(),
    propertyPortfolio: PropertyPortfolioStateSchema,
    location: LocationSchema,
    furniture: z.array(FurnitureItemSchema).min(1),
    language: z.enum(['ar', 'en']),
    visualMode: z.enum(['monochrome', 'color']),
    events: z.array(WorldEventSchema).default([]),
    beliefs: z.array(CharacterBeliefSchema).default([]),
    relationships: z.array(RelationshipRecordSchema).default([]),
    completedInkScenes: z.array(z.string()).default([]),
    completedStoryletIds: z.array(z.string()).default([]),
    knowledgeLedger: z.array(KnowledgeEntrySchema).default([]),
    dailySocialGains: z.array(DailySocialGainEntrySchema).default([]),
    rumors: z.array(RumorRecordSchema).optional(),
    proactiveInitiatedKeys: z.array(z.string()).optional(),
    recentClauseIds: z.array(z.string()).optional(),
    playerName: z.string().optional(),
    playerRuleProfile: ActorRuleProfileSchema.optional(),
    hasCompletedOnboarding: z.boolean().optional(),
    ownedWardrobeIds: z.array(z.string()).optional(),
    discoveredBarberIds: z.array(z.string()).optional(),
    currentBarberId: z.string().nullable().optional(),
    npcMemories: z.array(NpcMemoryRecordSchema).optional(),
    pensionPaidUntilDay: z.number().int().nonnegative().optional(),
    invitedNpcHomeIds: z.array(LocationSchema).optional(),
  }),
});

export type SaveSnapshot = z.infer<typeof SimulationSnapshotSchema>;

export interface SaveSlotRecord {
  slotId: SaveSlotId;
  payload: unknown;
}

export interface SaveSlotSummary {
  slotId: SaveSlotId;
  status: 'empty' | 'valid' | 'corrupt';
  savedAt?: string;
  state?: SimulationState;
}

class Tram47SaveDB extends Dexie {
  saveSlots!: Table<SaveSlotRecord, SaveSlotId>;

  constructor() {
    super('tram47_saves_v6');
    this.version(1).stores({
      saveSlots: 'slotId',
    });
  }
}

let dbInstance: Tram47SaveDB | null = null;

function getDb(): Tram47SaveDB {
  if (!dbInstance) {
    dbInstance = new Tram47SaveDB();
  }
  return dbInstance;
}

export function buildSaveSnapshot(state: SimulationState): SaveSnapshot {
  return {
    schemaVersion: SAVE_SCHEMA_VERSION,
    savedAt: new Date().toISOString(),
    state: {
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
      propertyPortfolio: {
        primaryResidenceId: state.propertyPortfolio.primaryResidenceId,
        lastWeeklySettlementDay: state.propertyPortfolio.lastWeeklySettlementDay,
        holdings: state.propertyPortfolio.holdings.map((h) => ({
          ...h,
          subletTenant: h.subletTenant
            ? {
                ...h.subletTenant,
                tenantName: { ...h.subletTenant.tenantName },
              }
            : null,
          commercialOps: h.commercialOps ? { ...h.commercialOps } : null,
        })),
      },
      location: state.location,
      furniture: state.furniture.map((f) => ({ ...f })),
      language: state.language,
      visualMode: state.visualMode,
      events: (state.events ?? []).map((e) => ({
        ...e,
        actors: [...e.actors],
        witnesses: [...e.witnesses],
        tags: [...e.tags],
      })),
      beliefs: (state.beliefs ?? []).map((b) => ({ ...b })),
      relationships: (state.relationships ?? []).map((r) => ({
        ...r,
        tags: [...r.tags],
      })),
      completedInkScenes: [...(state.completedInkScenes ?? [])],
      completedStoryletIds: [...(state.completedStoryletIds ?? [])],
      knowledgeLedger: (state.knowledgeLedger ?? []).map((k) => ({ ...k })),
      dailySocialGains: (state.dailySocialGains ?? []).map((g) => ({ ...g })),
      rumors: state.rumors
        ? state.rumors.map((r) => ({
            ...r,
            text: { ...r.text },
            knownByNpcIds: [...r.knownByNpcIds],
            tags: [...r.tags],
          }))
        : undefined,
      proactiveInitiatedKeys: state.proactiveInitiatedKeys
        ? [...state.proactiveInitiatedKeys]
        : undefined,
      recentClauseIds: state.recentClauseIds
        ? [...state.recentClauseIds]
        : undefined,
      playerName: state.playerName,
      hasCompletedOnboarding: state.hasCompletedOnboarding,
      ownedWardrobeIds: state.ownedWardrobeIds ? [...state.ownedWardrobeIds] : undefined,
      discoveredBarberIds: state.discoveredBarberIds ? [...state.discoveredBarberIds] : undefined,
      currentBarberId: state.currentBarberId ?? null,
      npcMemories: state.npcMemories
        ? state.npcMemories.map((m) => ({
            ...m,
            events: m.events.map((e) => ({ ...e })),
            followUpHooks: m.followUpHooks
              ? m.followUpHooks.map((h) => ({
                  ...h,
                  subjectLabel: { ...h.subjectLabel },
                }))
              : undefined,
            recentClauseIds: m.recentClauseIds ? [...m.recentClauseIds] : undefined,
          }))
        : undefined,
      pensionPaidUntilDay: state.pensionPaidUntilDay ?? 0,
      invitedNpcHomeIds: state.invitedNpcHomeIds
        ? [...state.invitedNpcHomeIds]
        : [],
      playerRuleProfile: state.playerRuleProfile
        ? {
            ...state.playerRuleProfile,
            baseAttributes: { ...state.playerRuleProfile.baseAttributes },
            traits: [...state.playerRuleProfile.traits],
            extraTags: state.playerRuleProfile.extraTags
              ? [...state.playerRuleProfile.extraTags]
              : undefined,
            temporaryModifiers: state.playerRuleProfile.temporaryModifiers
              ? state.playerRuleProfile.temporaryModifiers.map((m) => ({
                  ...m,
                  sourceLabel: m.sourceLabel ? { ...m.sourceLabel } : undefined,
                }))
              : undefined,
            equippedAppearances: state.playerRuleProfile.equippedAppearances
              ? { ...state.playerRuleProfile.equippedAppearances }
              : undefined,
          }
        : undefined,
    },
  };
}

export function parseSaveSnapshot(raw: unknown): SaveSnapshot | null {
  const result = SimulationSnapshotSchema.safeParse(raw);
  return result.success ? result.data : null;
}

export async function listSaveSlots(): Promise<SaveSlotSummary[]> {
  const db = getDb();
  const rows = await db.saveSlots.toArray();
  const byId = new Map<SaveSlotId, SaveSlotRecord>();
  for (const row of rows) {
    byId.set(row.slotId, row);
  }

  return MANUAL_SAVE_SLOT_IDS.map((slotId) => {
    const row = byId.get(slotId);
    if (!row) {
      return { slotId, status: 'empty' as const };
    }
    const parsed = parseSaveSnapshot(row.payload);
    if (!parsed) {
      return { slotId, status: 'corrupt' as const };
    }
    return {
      slotId,
      status: 'valid' as const,
      savedAt: parsed.savedAt,
      state: parsed.state,
    };
  });
}

export async function writeSaveSlot(
  slotId: SaveSlotId,
  state: SimulationState
): Promise<SaveSlotSummary> {
  const snapshot = buildSaveSnapshot(state);
  const db = getDb();
  await db.saveSlots.put({ slotId, payload: snapshot });
  return {
    slotId,
    status: 'valid',
    savedAt: snapshot.savedAt,
    state: snapshot.state,
  };
}

export async function readSaveSlot(slotId: SaveSlotId): Promise<SaveSnapshot | null> {
  const db = getDb();
  const row = await db.saveSlots.get(slotId);
  if (!row) return null;
  return parseSaveSnapshot(row.payload);
}

export async function deleteSaveSlot(slotId: SaveSlotId): Promise<void> {
  const db = getDb();
  await db.saveSlots.delete(slotId);
}
