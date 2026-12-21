import { TIME_SLOTS, type Language, type TimeSlot } from './types';

// Day 1 begins on Sunday, October 19, 1947 in Royal-era Cairo.
const START_YEAR = 1947;
const START_MONTH_INDEX = 9; // October (0-indexed)
const START_DAY_OF_MONTH = 19;

const AR_WEEKDAYS = [
  'الأحد',
  'الاثنين',
  'الثلاثاء',
  'الأربعاء',
  'الخميس',
  'الجمعة',
  'السبت',
];

const EN_WEEKDAYS = [
  'Sunday',
  'Monday',
  'Tuesday',
  'Wednesday',
  'Thursday',
  'Friday',
  'Saturday',
];

const AR_MONTHS = [
  'يناير',
  'فبراير',
  'مارس',
  'أبريل',
  'مايو',
  'يونيو',
  'يوليو',
  'أغسطس',
  'سبتمبر',
  'أكتوبر',
  'نوفمبر',
  'ديسمبر',
];

const EN_MONTHS = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];

const AR_DIGITS = ['٠', '١', '٢', '٣', '٤', '٥', '٦', '٧', '٨', '٩'];

export function toArabicDigits(value: string | number): string {
  return String(value).replace(/\d/g, (d) => AR_DIGITS[Number(d)] ?? d);
}

export function getCairoDateForDay(day: number): Date {
  const safeDay = Math.max(1, Math.floor(day));
  const date = new Date(Date.UTC(START_YEAR, START_MONTH_INDEX, START_DAY_OF_MONTH));
  date.setUTCDate(date.getUTCDate() + (safeDay - 1));
  return date;
}

export function formatCairoDate(day: number, language: Language): string {
  const date = getCairoDateForDay(day);
  const weekday = date.getUTCDay();
  const dayOfMonth = date.getUTCDate();
  const month = date.getUTCMonth();
  const year = date.getUTCFullYear();

  if (language === 'ar') {
    return `${AR_WEEKDAYS[weekday]} ${toArabicDigits(dayOfMonth)} ${AR_MONTHS[month]} ${toArabicDigits(year)}`;
  }
  return `${EN_WEEKDAYS[weekday]}, ${EN_MONTHS[month]} ${dayOfMonth}, ${year}`;
}

export function formatShortDate(day: number, language: Language): string {
  const date = getCairoDateForDay(day);
  const dayOfMonth = date.getUTCDate();
  const month = date.getUTCMonth();

  if (language === 'ar') {
    return `${toArabicDigits(dayOfMonth)} ${AR_MONTHS[month]}`;
  }
  return `${EN_MONTHS[month].slice(0, 3)} ${dayOfMonth}`;
}

export function formatPiasters(piasters: number, language: Language): string {
  const safe = Math.max(0, Math.round(piasters));
  const egp = (safe / 100).toFixed(2);
  if (language === 'ar') {
    return `${toArabicDigits(egp.replace('.', '٫'))} ج.م`;
  }
  return `${egp} EGP`;
}

export function formatIssueNumber(day: number, language: Language): string {
  const baseIssue = 4120 + Math.max(1, Math.floor(day));
  return language === 'ar' ? toArabicDigits(baseIssue) : String(baseIssue);
}

export interface AdvanceTimeInput {
  day: number;
  timeSlot: TimeSlot;
  energy: number;
  nextRentDay: number;
  rentOverdue: boolean;
  activeJobId: string | null;
  flags: string[];
  piasters: number;
  jobDailyWagePiasters?: number;
  jobEnergyCost?: number;
}

export interface AdvanceTimeResult {
  day: number;
  timeSlot: TimeSlot;
  energy: number;
  piasters: number;
  rentOverdue: boolean;
  flags: string[];
  advancedDay: boolean;
  completedWorkPreview: boolean;
  triggeredRentDue: boolean;
}

export const SLOT_ENERGY_DELTA: Record<TimeSlot, number> = {
  morning: -6,
  commute: -10,
  work: -12,
  evening: -6,
  night: 0,
};

export function advanceTimeSlot(input: AdvanceTimeInput): AdvanceTimeResult {
  const currentIndex = TIME_SLOTS.indexOf(input.timeSlot);
  const nextIndex = (currentIndex + 1) % TIME_SLOTS.length;
  const nextSlot = TIME_SLOTS[nextIndex];
  const advancedDay = nextIndex === 0;

  let nextDay = input.day;
  let nextEnergy = input.energy;
  let nextPiasters = input.piasters;
  let nextFlags = [...input.flags];
  let rentOverdue = input.rentOverdue;
  let completedWorkPreview = false;
  let triggeredRentDue = false;

  if (advancedDay) {
    nextDay = input.day + 1;
    nextEnergy = 100;
    if (nextDay >= input.nextRentDay && !rentOverdue) {
      rentOverdue = true;
      triggeredRentDue = true;
      if (!nextFlags.includes('rent_due')) {
        nextFlags.push('rent_due');
      }
    }
  } else {
    // Moving past the Work slot while employed logs a gentle shift preview and pays daily wage.
    if (input.timeSlot === 'work' && input.activeJobId) {
      completedWorkPreview = true;
      const wage = input.jobDailyWagePiasters ?? 0;
      const workCost = input.jobEnergyCost ?? 18;
      nextPiasters += wage;
      nextEnergy = Math.max(10, nextEnergy - workCost);
    } else {
      const delta = SLOT_ENERGY_DELTA[nextSlot];
      nextEnergy = Math.max(10, Math.min(100, nextEnergy + delta));
    }
  }

  return {
    day: nextDay,
    timeSlot: nextSlot,
    energy: nextEnergy,
    piasters: nextPiasters,
    rentOverdue,
    flags: nextFlags,
    advancedDay,
    completedWorkPreview,
    triggeredRentDue,
  };
}
