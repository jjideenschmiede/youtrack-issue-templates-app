import {locale, t} from './i18n';
import type {ScheduleRhythm} from './types';

export const WEEKDAYS = [1, 2, 3, 4, 5, 6, 7];
export const MONTHS = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12];

export function weekdayName(day: number, style: 'short' | 'long' = 'short'): string {
  return new Date(Date.UTC(2024, 0, day)).toLocaleDateString(locale, {weekday: style, timeZone: 'UTC'});
}

export function monthName(month: number): string {
  return new Date(Date.UTC(2024, month - 1, 1)).toLocaleDateString(locale, {month: 'long', timeZone: 'UTC'});
}

export function toDateKey(date: Date): string {
  const pad = (value: number) => String(value).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

export function fromDateKey(value: string | null | undefined): Date | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value ?? '');
  return match ? new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3])) : null;
}

export function formatDateKey(value: string): string {
  const date = fromDateKey(value);
  return date ? date.toLocaleDateString(locale, {weekday: 'short', day: 'numeric', month: 'long', year: 'numeric'}) : value;
}

export function formatDateTime(timestamp: number): string {
  const date = new Date(timestamp);
  const day = date.toLocaleDateString(locale, {day: 'numeric', month: 'short', year: 'numeric'});
  return `${day} ${date.toLocaleTimeString(locale, {hour: '2-digit', minute: '2-digit'})}`;
}

export function formatTimestamp(timestamp: number, timeZone?: string): string {
  const options: Intl.DateTimeFormatOptions = {weekday: 'short', day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit'};
  try {
    return new Date(timestamp).toLocaleString(locale, timeZone ? {...options, timeZone} : options);
  } catch {
    return new Date(timestamp).toLocaleString(locale, options);
  }
}

function dayLabel(monthDay: number | null): string {
  return monthDay === -1 || monthDay === null ? t('scheduleLastDay') : t('dayOrdinal', {day: monthDay});
}

function baseDescription(schedule: ScheduleRhythm): string {
  const n = schedule.interval;
  const single = n === 1;
  if (schedule.frequency === 'daily') {
    return single ? t('scheduleDaily') : t('scheduleEveryDays', {n});
  }
  if (schedule.frequency === 'weekly') {
    const days = schedule.weekdays.map(day => weekdayName(day)).join(', ');
    return single ? t('scheduleWeekly', {days}) : t('scheduleEveryWeeks', {n, days});
  }
  if (schedule.frequency === 'monthly') {
    const day = dayLabel(schedule.monthDay);
    return single ? t('scheduleMonthly', {day}) : t('scheduleEveryMonths', {n, day});
  }
  const day = dayLabel(schedule.monthDay);
  const month = schedule.month ? monthName(schedule.month) : '';
  return single ? t('scheduleYearly', {day, month}) : t('scheduleEveryYears', {n, day, month});
}

export function describeSchedule(schedule: ScheduleRhythm): string {
  return t('scheduleAt', {schedule: baseDescription(schedule), time: schedule.time});
}
