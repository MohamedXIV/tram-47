import { describe, expect, it } from 'vitest';
import ammHassanRaw from '../../content/dialogue/pools/amm_hassan.json';
import starterJobsRaw from '../../content/jobs/starter_jobs.json';
import newspaperRaw from '../../content/newspaper/editions.json';
import {
  DialoguePoolSchema,
  JobCatalogSchema,
  NewspaperContentSchema,
} from '../../src/narrative/schema';
import { selectDialogueLine } from '../../src/narrative/utilityPool';
import {
  advanceTimeSlot,
  formatCairoDate,
  formatPiasters,
} from '../../src/sim/clock';
import {
  applyJobFlags,
  payWeeklyRent,
  RENT_CYCLE_DAYS,
  STARTING_PIASTERS,
  WEEKLY_RENT_PIASTERS,
} from '../../src/sim/economy';
import { buildSaveSnapshot, parseSaveSnapshot } from '../../src/store/saveDb';

describe('Tram 47 Core Loop Simulation & Content Invariants', () => {
  const jobs = JobCatalogSchema.parse(starterJobsRaw).jobs;
  const newspaper = NewspaperContentSchema.parse(newspaperRaw);
  const ammHassanPool = DialoguePoolSchema.parse(ammHassanRaw);

  it('validates starter jobs and newspaper bilingual content schemas', () => {
    expect(jobs.length).toBe(3);
    for (const job of jobs) {
      expect(job.title.ar.length).toBeGreaterThan(0);
      expect(job.title.en.length).toBeGreaterThan(0);
      expect(job.dailyWagePiasters).toBeGreaterThan(0);
    }
    expect(newspaper.leadStories.length).toBeGreaterThanOrEqual(4);
  });

  it('advances through all 5 daily time slots, restores energy on sleep, and triggers Day 7 rent', () => {
    let day = 6;
    let timeSlot: 'morning' | 'commute' | 'work' | 'evening' | 'night' = 'morning';
    let energy = 100;
    let piasters = STARTING_PIASTERS;
    let rentOverdue = false;
    let flags = ['employed', 'job_archives_clerk'];

    const seq: string[] = [];
    let paidWorkPreview = false;

    for (let i = 0; i < 5; i++) {
      const next = advanceTimeSlot({
        day,
        timeSlot,
        energy,
        nextRentDay: RENT_CYCLE_DAYS,
        rentOverdue,
        activeJobId: 'archives_clerk',
        flags,
        piasters,
        jobDailyWagePiasters: 45,
        jobEnergyCost: 28,
      });
      day = next.day;
      timeSlot = next.timeSlot;
      energy = next.energy;
      piasters = next.piasters;
      rentOverdue = next.rentOverdue;
      flags = next.flags;
      seq.push(timeSlot);
      if (next.completedWorkPreview) paidWorkPreview = true;
    }

    expect(seq).toEqual(['commute', 'work', 'evening', 'night', 'morning']);
    expect(paidWorkPreview).toBe(true);
    expect(piasters).toBe(STARTING_PIASTERS + 45);
    expect(day).toBe(7);
    expect(energy).toBe(100);
    expect(rentOverdue).toBe(true);
    expect(flags).toContain('rent_due');
  });

  it('formats 1947 Cairo dates and piasters cleanly in Arabic and English', () => {
    expect(formatCairoDate(1, 'en')).toBe('Sunday, October 19, 1947');
    expect(formatCairoDate(1, 'ar')).toContain('١٩٤٧');
    expect(formatPiasters(250, 'en')).toBe('2.50 EGP');
    expect(formatPiasters(250, 'ar')).toBe('٢٫٥٠ ج.م');
  });

  it('applies job selection flags cleanly and settles weekly rent', () => {
    const firstFlags = applyJobFlags(['unemployed', 'visited_apartment'], jobs, jobs[0]);
    expect(firstFlags).toContain('employed');
    expect(firstFlags).toContain('job_archives_clerk');
    expect(firstFlags).not.toContain('unemployed');

    const switchedFlags = applyJobFlags(firstFlags, jobs, jobs[2]);
    expect(switchedFlags).toContain('job_copy_editor');
    expect(switchedFlags).not.toContain('job_archives_clerk');

    const paid = payWeeklyRent({
      piasters: STARTING_PIASTERS,
      rentAmountPiasters: WEEKLY_RENT_PIASTERS,
      nextRentDay: 7,
      flags: ['employed', 'rent_due'],
    });
    expect(paid.paid).toBe(true);
    expect(paid.piasters).toBe(STARTING_PIASTERS - WEEKLY_RENT_PIASTERS);
    expect(paid.nextRentDay).toBe(14);
    expect(paid.rentOverdue).toBe(false);
    expect(paid.flags).not.toContain('rent_due');
    expect(paid.flags).toContain('rent_paid_week_1');
  });

  it('reacts to job, time slot, and rent-due status in Amm Hassan dialogue pool', () => {
    const rentLine = selectDialogueLine(ammHassanPool, {
      location: 'street',
      timeSlot: 'morning',
      day: 7,
      mood: 'warm',
      flags: ['employed', 'job_archives_clerk', 'rent_due', 'resides_effendiya_tram47'],
      seenLineIds: [],
      seed: 12,
    });
    expect(rentLine?.id).toBe('bawab_rent_due_13');

    const nightLine = selectDialogueLine(ammHassanPool, {
      location: 'street',
      timeSlot: 'night',
      day: 2,
      mood: 'warm',
      flags: ['unemployed', 'resides_effendiya_tram47'],
      seenLineIds: [],
      seed: 12,
    });
    expect(nightLine?.id).toBe('bawab_night_lantern_12');
  });

  it('validates save snapshot schema round-trip and rejects corrupted payloads', () => {
    const snapshot = buildSaveSnapshot({
      day: 3,
      timeSlot: 'evening',
      energy: 68,
      piasters: 340,
      rentAmountPiasters: WEEKLY_RENT_PIASTERS,
      nextRentDay: 7,
      rentOverdue: false,
      activeJobId: 'copy_editor',
      jobHiredDay: 1,
      workedDay: 0,
      shiftsCompleted: 0,
      flags: ['employed', 'job_copy_editor'],
      seenLineIds: ['bawab_job_editor_09'],
      dialogueSeed: 52,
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
      lastReadPaperDay: 3,
      location: 'apartment',
      furniture: [{ id: 'armchair', x: 0.4, z: 0.8 }],
      language: 'ar',
      visualMode: 'monochrome',
    });

    const parsed = parseSaveSnapshot(snapshot);
    expect(parsed).not.toBeNull();
    expect(parsed?.state.activeJobId).toBe('copy_editor');
    expect(parseSaveSnapshot({ schemaVersion: 999, bad: true })).toBeNull();
  });
});
