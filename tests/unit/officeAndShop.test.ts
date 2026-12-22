import { describe, expect, it } from 'vitest';
import furnitureShopRaw from '../../content/items/furniture_shop.json';
import officeContentRaw from '../../content/jobs/office_dossiers.json';
import starterJobsRaw from '../../content/jobs/starter_jobs.json';
import {
  FurnitureShopCatalogSchema,
  JobCatalogSchema,
  OfficeContentSchema,
} from '../../src/narrative/schema';
import {
  BONUS_PER_CORRECT_PIASTERS,
  computeShiftSummary,
  evaluateDossierDecision,
  selectShiftDossiers,
  selectShiftInterruption,
} from '../../src/sim/office';
import { SAVE_SCHEMA_VERSION, buildSaveSnapshot, parseSaveSnapshot } from '../../src/store/saveDb';

describe('Tram 47 Office Desk Shift (T-10) & Furnishings Shop (T-11)', () => {
  const jobs = JobCatalogSchema.parse(starterJobsRaw).jobs;
  const office = OfficeContentSchema.parse(officeContentRaw);
  const shop = FurnitureShopCatalogSchema.parse(furnitureShopRaw).items;

  it('validates 4 bilingual dossiers for every starter job and 2 banter interruptions', () => {
    for (const job of jobs) {
      const list = selectShiftDossiers(office.dossiers, job.id, 1);
      expect(list.length).toBe(4);
      for (const d of list) {
        expect(d.title.ar.length).toBeGreaterThan(0);
        expect(d.title.en.length).toBeGreaterThan(0);
        expect(d.body.ar.length).toBeGreaterThan(0);
        expect(d.body.en.length).toBeGreaterThan(0);
      }
    }
    expect(office.interruptions.length).toBeGreaterThanOrEqual(2);
  });

  it('rotates dossiers deterministically by day and selects comedy interruption', () => {
    const day1 = selectShiftDossiers(office.dossiers, 'archives_clerk', 1);
    const day2 = selectShiftDossiers(office.dossiers, 'archives_clerk', 2);
    expect(day1[0].id).not.toBe(day2[0].id);

    const b1 = selectShiftInterruption(office.interruptions, 1);
    const b2 = selectShiftInterruption(office.interruptions, 2);
    expect(b1?.id).not.toBe(b2?.id);
  });

  it('grades dossier decisions and computes accurate wage + bonus pay sheet', () => {
    const list = selectShiftDossiers(office.dossiers, 'junior_accountant', 1);
    const approveDoc = list.find((d) => d.correctAction === 'approve')!;
    const rejectDoc = list.find((d) => d.correctAction === 'reject')!;

    expect(evaluateDossierDecision(approveDoc, 'approve')).toBe(true);
    expect(evaluateDossierDecision(approveDoc, 'reject')).toBe(false);
    expect(evaluateDossierDecision(rejectDoc, 'reject')).toBe(true);

    const job = jobs.find((j) => j.id === 'junior_accountant')!;
    const banterChoice = office.interruptions[0].choices[0];
    const summary = computeShiftSummary({
      job,
      correctCount: 3,
      totalDossiers: 4,
      banterChoice,
    });

    expect(summary.accuracyBonusPiasters).toBe(3 * BONUS_PER_CORRECT_PIASTERS);
    expect(summary.totalEarnedPiasters).toBe(
      job.dailyWagePiasters +
        3 * BONUS_PER_CORRECT_PIASTERS +
        banterChoice.bonusPiasters
    );
  });

  it('validates furniture shop catalog and keeps save snapshots backward compatible', () => {
    expect(shop.length).toBe(3);

    // v2 snapshot missing optional workedDay / shiftsCompleted defaults cleanly
    const legacyRaw = {
      schemaVersion: SAVE_SCHEMA_VERSION,
      savedAt: '2026-12-22T00:00:00.000Z',
      state: {
        day: 2,
        timeSlot: 'morning',
        energy: 94,
        piasters: 250,
        rentAmountPiasters: 30,
        nextRentDay: 7,
        rentOverdue: false,
        activeJobId: 'archives_clerk',
        jobHiredDay: 1,
        flags: ['employed', 'job_archives_clerk'],
        seenLineIds: [],
        dialogueSeed: 47,
        lastReadPaperDay: 1,
        propertyPortfolio: {
          primaryResidenceId: 'hara_rooftop_room',
          holdings: [
            {
              propertyId: 'hara_rooftop_room',
              tenure: 'leased',
              acquiredDay: 1,
              weeklyRentOutPiasters: 30,
              subletTenant: null,
              commercialOps: null,
            },
          ],
          lastWeeklySettlementDay: 1,
        },
        location: 'street',
        furniture: [{ id: 'radio_table', x: -2.2, z: 1.6 }],
        language: 'ar',
        visualMode: 'monochrome',
      },
    };
    const legacyParsed = parseSaveSnapshot(legacyRaw);
    expect(legacyParsed).not.toBeNull();
    expect(legacyParsed?.state.workedDay).toBe(0);
    expect(legacyParsed?.state.shiftsCompleted).toBe(0);

    // New snapshot including purchasable gramophone round-trips cleanly
    const modern = buildSaveSnapshot({
      ...legacyParsed!.state,
      workedDay: 2,
      shiftsCompleted: 1,
      furniture: [
        { id: 'radio_table', x: -2.2, z: 1.6 },
        { id: 'gramophone', x: -2.4, z: -0.4 },
      ],
    });
    const parsedModern = parseSaveSnapshot(modern);
    expect(parsedModern?.state.furniture.some((f) => f.id === 'gramophone')).toBe(true);
    expect(parsedModern?.state.shiftsCompleted).toBe(1);
  });
});
