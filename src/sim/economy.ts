import type { JobDefinition } from './types';

export const STARTING_PIASTERS = 250; // 2.50 EGP
export const WEEKLY_RENT_PIASTERS = 120; // 1.20 EGP
export const RENT_CYCLE_DAYS = 7;

export function applyJobFlags(
  flags: string[],
  allJobs: readonly JobDefinition[],
  selectedJob: JobDefinition
): string[] {
  const jobFlags = new Set(allJobs.map((j) => j.flag));
  const filtered = flags.filter((f) => f !== 'unemployed' && !jobFlags.has(f));
  if (!filtered.includes('employed')) {
    filtered.push('employed');
  }
  if (!filtered.includes(selectedJob.flag)) {
    filtered.push(selectedJob.flag);
  }
  return filtered;
}

export interface PayRentInput {
  piasters: number;
  rentAmountPiasters: number;
  nextRentDay: number;
  flags: string[];
}

export interface PayRentResult {
  paid: boolean;
  piasters: number;
  nextRentDay: number;
  rentOverdue: boolean;
  flags: string[];
}

export function payWeeklyRent(input: PayRentInput): PayRentResult {
  if (input.piasters < input.rentAmountPiasters) {
    return {
      paid: false,
      piasters: input.piasters,
      nextRentDay: input.nextRentDay,
      rentOverdue: true,
      flags: input.flags,
    };
  }

  const paidWeek = Math.max(1, Math.floor(input.nextRentDay / RENT_CYCLE_DAYS));
  const nextFlags = input.flags.filter((f) => f !== 'rent_due');
  const paidFlag = `rent_paid_week_${paidWeek}`;
  if (!nextFlags.includes(paidFlag)) {
    nextFlags.push(paidFlag);
  }

  return {
    paid: true,
    piasters: input.piasters - input.rentAmountPiasters,
    nextRentDay: input.nextRentDay + RENT_CYCLE_DAYS,
    rentOverdue: false,
    flags: nextFlags,
  };
}
