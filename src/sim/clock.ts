import {
  TIME_SLOTS,
  WEEKDAY_IDS,
  type Language,
  type TimeScale,
  type TimeSlot,
  type WeekdayId,
} from './types';

// Day 1 begins on Sunday, October 19, 1947 in Royal-era Cairo.
const START_YEAR = 1947;
const START_MONTH_INDEX = 9; // October (0-indexed)
const START_DAY_OF_MONTH = 19;

export const MINUTES_PER_DAY = 1440;
/** Default Day-1 start time: 07:30 AM (450 minutes from midnight) */
export const DEFAULT_START_MINUTE = 450;
/** Base real-time scale: 1 real second = 1 in-game minute at 1x */
export const BASE_MINUTES_PER_REAL_SECOND = 1;

export const TIME_SCALE_OPTIONS: readonly TimeScale[] = [0, 1, 2, 3] as const;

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

export function getWeekdayIdForDay(day: number): WeekdayId {
  const date = getCairoDateForDay(day);
  return WEEKDAY_IDS[date.getUTCDay()] ?? 'sun';
}

export function isFridayHoliday(day: number): boolean {
  return getWeekdayIdForDay(day) === 'fri';
}

export function formatWeekday(day: number, language: Language): string {
  const idx = getCairoDateForDay(day).getUTCDay();
  return language === 'ar' ? AR_WEEKDAYS[idx] : EN_WEEKDAYS[idx];
}

export function normalizeMinuteOfDay(minuteOfDay: number): number {
  const mod = minuteOfDay % MINUTES_PER_DAY;
  return mod < 0 ? mod + MINUTES_PER_DAY : mod;
}

/**
 * Deterministic derivation of cinematic lighting / narrative phase from real clock minutes:
 * - 05:00–07:59 (300..479): morning
 * - 08:00–09:59 (480..599): commute
 * - 10:00–16:59 (600..1019): work
 * - 17:00–20:59 (1020..1259): evening
 * - 21:00–04:59 (1260..1439, 0..299): night
 */
export function deriveTimeSlotFromMinute(minuteOfDay: number): TimeSlot {
  const m = Math.floor(normalizeMinuteOfDay(minuteOfDay));
  if (m >= 300 && m < 480) return 'morning';
  if (m >= 480 && m < 600) return 'commute';
  if (m >= 600 && m < 1020) return 'work';
  if (m >= 1020 && m < 1260) return 'evening';
  return 'night';
}

export function getDefaultMinuteForTimeSlot(slot: TimeSlot): number {
  switch (slot) {
    case 'morning':
      return 450; // 07:30
    case 'commute':
      return 510; // 08:30
    case 'work':
      return 660; // 11:00
    case 'evening':
      return 1080; // 18:00
    case 'night':
      return 1320; // 22:00
  }
}

export function formatClockTime(minuteOfDay: number, language: Language): string {
  const totalMinutes = Math.floor(normalizeMinuteOfDay(minuteOfDay));
  const hours24 = Math.floor(totalMinutes / 60);
  const mins = totalMinutes % 60;
  const isPm = hours24 >= 12;
  const hours12 = hours24 % 12 === 0 ? 12 : hours24 % 12;
  const hh = String(hours12).padStart(2, '0');
  const mm = String(mins).padStart(2, '0');

  if (language === 'ar') {
    const period = isPm ? 'م' : 'ص';
    return `${toArabicDigits(`${hh}:${mm}`)} ${period}`;
  }
  const period = isPm ? 'PM' : 'AM';
  return `${hh}:${mm} ${period}`;
}

export function formatDurationMinutes(minutes: number, language: Language): string {
  const safe = Math.max(1, Math.round(minutes));
  if (language === 'ar') {
    return `${toArabicDigits(safe)} د`;
  }
  return `${safe} min`;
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

/**
 * Decoupled real-time clock math:
 * renderDtSeconds drives Babylon.js movement & portrait animation at a constant 1x pace,
 * while simMinutesDelta = renderDtSeconds * timeScale drives ONLY the in-game clock & NPC life.
 */
export function computeSimMinutesDelta(
  renderDtSeconds: number,
  timeScale: TimeScale
): number {
  if (timeScale <= 0 || renderDtSeconds <= 0) return 0;
  return renderDtSeconds * BASE_MINUTES_PER_REAL_SECOND * timeScale;
}

export interface StepClockMinutesInput {
  day: number;
  minuteOfDay: number;
  deltaMinutes: number;
  energy: number;
  nextRentDay: number;
  rentOverdue: boolean;
  flags: string[];
  passiveEnergyDrain?: boolean;
}

export interface StepClockMinutesResult {
  day: number;
  minuteOfDay: number;
  timeSlot: TimeSlot;
  weekday: WeekdayId;
  energy: number;
  rentOverdue: boolean;
  flags: string[];
  advancedDay: boolean;
  crossedTimeSlot: boolean;
  triggeredRentDue: boolean;
}

export function stepClockMinutes(
  input: StepClockMinutesInput
): StepClockMinutesResult {
  const prevSlot = deriveTimeSlotFromMinute(input.minuteOfDay);
  const rawMinutes = input.minuteOfDay + Math.max(0, input.deltaMinutes);
  const daysAdded = Math.floor(rawMinutes / MINUTES_PER_DAY);
  const nextMinute = normalizeMinuteOfDay(rawMinutes);
  const nextDay = input.day + daysAdded;
  const nextSlot = deriveTimeSlotFromMinute(nextMinute);
  const advancedDay = daysAdded > 0;
  const crossedTimeSlot = nextSlot !== prevSlot || advancedDay;

  let rentOverdue = input.rentOverdue;
  let triggeredRentDue = false;
  const nextFlags = [...input.flags];
  let nextEnergy = input.energy;

  if (input.passiveEnergyDrain && input.deltaMinutes > 0) {
    // Gentle fatigue: ~1.5 energy per simulated hour (~24 energy across a 16-hour day)
    nextEnergy = Math.max(10, nextEnergy - (input.deltaMinutes / 60) * 1.5);
  }

  if (advancedDay && nextDay >= input.nextRentDay && !rentOverdue) {
    rentOverdue = true;
    triggeredRentDue = true;
    if (!nextFlags.includes('rent_due')) {
      nextFlags.push('rent_due');
    }
  }

  return {
    day: nextDay,
    minuteOfDay: nextMinute,
    timeSlot: nextSlot,
    weekday: getWeekdayIdForDay(nextDay),
    energy: nextEnergy,
    rentOverdue,
    flags: nextFlags,
    advancedDay,
    crossedTimeSlot,
    triggeredRentDue,
  };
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
  minuteOfDay: number;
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
  const nextFlags = [...input.flags];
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
    minuteOfDay: getDefaultMinuteForTimeSlot(nextSlot),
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
