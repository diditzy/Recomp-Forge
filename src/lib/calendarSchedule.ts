import { DEFAULT_WEEKLY_SCHEDULE } from '../data/seedTemplates';
import type {
  IsoWeekday,
  SessionPhoto,
  UserProfile,
  WeeklyScheduleMap,
  WorkoutSession,
  WorkoutTemplate,
} from '../types/domain';
import { getLocalDateOffset, getLocalDateString } from './date';
import { resolveNextRollingTemplate } from './rollingSchedule';

export interface WeekdayMeta {
  iso: IsoWeekday;
  short: string;
  full: string;
}

export const WEEKDAY_META: WeekdayMeta[] = [
  { iso: 1, short: 'Sen', full: 'Senin' },
  { iso: 2, short: 'Sel', full: 'Selasa' },
  { iso: 3, short: 'Rab', full: 'Rabu' },
  { iso: 4, short: 'Kam', full: 'Kamis' },
  { iso: 5, short: 'Jum', full: 'Jumat' },
  { iso: 6, short: 'Sab', full: 'Sabtu' },
  { iso: 7, short: 'Min', full: 'Minggu' },
];

const ID_MONTHS = [
  'Januari',
  'Februari',
  'Maret',
  'April',
  'Mei',
  'Juni',
  'Juli',
  'Agustus',
  'September',
  'Oktober',
  'November',
  'Desember',
];

export type CalendarDayStatus =
  | 'active'
  | 'completed'
  | 'today_workout'
  | 'today_rest'
  | 'planned'
  | 'rest'
  | 'missed';

export interface CalendarDayInfo {
  dateStr: string;
  dayNumber: number;
  isoWeekday: IsoWeekday;
  weekdayShort: string;
  weekdayFull: string;
  isToday: boolean;
  isPast: boolean;
  plannedTemplate: WorkoutTemplate | null;
  isRestDay: boolean;
  isOverridden: boolean;
  activeSession: WorkoutSession | null;
  completedSessions: WorkoutSession[];
  photos: SessionPhoto[];
  status: CalendarDayStatus;
}

export interface MonthGridCell {
  dateStr: string;
  inCurrentMonth: boolean;
  day: CalendarDayInfo;
}

/** Parse YYYY-MM-DD strictly in local time to prevent UTC day shift */
export function parseLocalYmd(dateStr: string): Date {
  const parts = dateStr.split('-').map(Number);
  if (parts.length !== 3 || parts.some((n) => !Number.isFinite(n))) {
    return new Date();
  }
  return new Date(parts[0], parts[1] - 1, parts[2]);
}

export function getIsoWeekday(date: Date): IsoWeekday {
  const jsDay = date.getDay(); // 0=Sun .. 6=Sat
  return (jsDay === 0 ? 7 : jsDay) as IsoWeekday;
}

export function formatIndonesianDate(dateStr: string): string {
  const d = parseLocalYmd(dateStr);
  const meta = WEEKDAY_META[getIsoWeekday(d) - 1];
  return `${meta.full}, ${d.getDate()} ${ID_MONTHS[d.getMonth()]} ${d.getFullYear()}`;
}

export function formatIndonesianMonthYear(year: number, monthIndex: number): string {
  const safeMonth = ((monthIndex % 12) + 12) % 12;
  return `${ID_MONTHS[safeMonth]} ${year}`;
}

export function getEffectiveWeeklySchedule(
  profile: UserProfile,
  templates: WorkoutTemplate[],
): WeeklyScheduleMap {
  const validTplIds = new Set(templates.filter((t) => t.deletedAt === null).map((t) => t.id));
  const raw = profile.weeklySchedule ?? DEFAULT_WEEKLY_SCHEDULE;
  const out: WeeklyScheduleMap = {};
  for (const meta of WEEKDAY_META) {
    const key = String(meta.iso);
    const val = Object.prototype.hasOwnProperty.call(raw, key) ? raw[key] : DEFAULT_WEEKLY_SCHEDULE[key];
    out[key] = typeof val === 'string' && validTplIds.has(val) ? val : null;
  }
  return out;
}

export function resolveDaySchedule(
  dateStr: string,
  profile: UserProfile,
  templates: WorkoutTemplate[],
  sessions: WorkoutSession[],
  photos: SessionPhoto[] = [],
  todayStr = getLocalDateString(),
): CalendarDayInfo {
  const d = parseLocalYmd(dateStr);
  const isoWeekday = getIsoWeekday(d);
  const meta = WEEKDAY_META[isoWeekday - 1];
  const activeTemplates = templates.filter((t) => t.deletedAt === null);
  const tplMap = new Map(activeTemplates.map((t) => [t.id, t]));
  const weekly = getEffectiveWeeklySchedule(profile, activeTemplates);

  const validSessions = sessions.filter((s) => s.deletedAt === null);
  const daySessions = validSessions.filter((s) => {
    const targetIso = s.completedAt ?? s.startedAt;
    return getLocalDateString(new Date(targetIso)) === dateStr;
  });

  const activeSession = daySessions.find((s) => s.status === 'in_progress') ?? null;
  const completedSessions = daySessions
    .filter((s) => s.status === 'completed')
    .sort((a, b) => (b.completedAt ?? b.startedAt).localeCompare(a.completedAt ?? a.startedAt));

  const dayPhotos = photos
    .filter((p) => p.deletedAt === null && p.recordedDate === dateStr)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));

  const overrides = profile.dateOverrides ?? {};
  const isOverridden = Object.prototype.hasOwnProperty.call(overrides, dateStr);
  const mode = profile.scheduleMode ?? 'calendar';

  let plannedTemplate: WorkoutTemplate | null = null;
  if (isOverridden) {
    const overrideTplId = overrides[dateStr];
    plannedTemplate = overrideTplId ? tplMap.get(overrideTplId) ?? null : null;
  } else if (mode === 'calendar') {
    const weeklyTplId = weekly[String(isoWeekday)];
    plannedTemplate = weeklyTplId ? tplMap.get(weeklyTplId) ?? null : null;
  } else if (dateStr === todayStr) {
    plannedTemplate = resolveNextRollingTemplate(activeTemplates, validSessions).nextTemplate;
  }

  const isRestDay = plannedTemplate === null;
  const isToday = dateStr === todayStr;
  const isPast = dateStr < todayStr;

  let status: CalendarDayStatus;
  if (activeSession) {
    status = 'active';
  } else if (completedSessions.length > 0) {
    status = 'completed';
  } else if (isToday) {
    status = isRestDay ? 'today_rest' : 'today_workout';
  } else if (isPast) {
    status = isRestDay ? 'rest' : 'missed';
  } else {
    status = isRestDay ? 'rest' : 'planned';
  }

  return {
    dateStr,
    dayNumber: d.getDate(),
    isoWeekday,
    weekdayShort: meta.short,
    weekdayFull: meta.full,
    isToday,
    isPast,
    plannedTemplate,
    isRestDay,
    isOverridden,
    activeSession,
    completedSessions,
    photos: dayPhotos,
    status,
  };
}

export function buildWeekStrip(
  referenceDateStr: string,
  profile: UserProfile,
  templates: WorkoutTemplate[],
  sessions: WorkoutSession[],
  photos: SessionPhoto[] = [],
  todayStr = getLocalDateString(),
): CalendarDayInfo[] {
  const refDate = parseLocalYmd(referenceDateStr);
  const iso = getIsoWeekday(refDate);
  const mondayOffset = -(iso - 1);
  const days: CalendarDayInfo[] = [];
  for (let i = 0; i < 7; i++) {
    const dateStr = getLocalDateOffset(mondayOffset + i, refDate);
    days.push(resolveDaySchedule(dateStr, profile, templates, sessions, photos, todayStr));
  }
  return days;
}

export function buildMonthGrid(
  year: number,
  monthIndex: number,
  profile: UserProfile,
  templates: WorkoutTemplate[],
  sessions: WorkoutSession[],
  photos: SessionPhoto[] = [],
  todayStr = getLocalDateString(),
): MonthGridCell[] {
  const firstDay = new Date(year, monthIndex, 1);
  const lastDay = new Date(year, monthIndex + 1, 0);
  const leading = getIsoWeekday(firstDay) - 1;
  const totalDays = lastDay.getDate();
  const cellCount = leading + totalDays <= 35 ? 35 : 42;

  const cells: MonthGridCell[] = [];
  for (let i = 0; i < cellCount; i++) {
    const cellDate = new Date(year, monthIndex, 1 - leading + i);
    const dateStr = getLocalDateString(cellDate);
    cells.push({
      dateStr,
      inCurrentMonth: cellDate.getMonth() === ((monthIndex % 12) + 12) % 12,
      day: resolveDaySchedule(dateStr, profile, templates, sessions, photos, todayStr),
    });
  }
  return cells;
}
