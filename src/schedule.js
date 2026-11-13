const DAY = 24 * 3600 * 1000;
const HORIZON_DAYS = 6 * 366;
const FREQUENCIES = ['daily', 'weekly', 'monthly', 'yearly'];
const MAX_INTERVAL = {daily: 365, weekly: 52, monthly: 24, yearly: 5};
const DATE_PATTERN = /^(\d{4})-(\d{2})-(\d{2})$/;
const TIME_PATTERN = /^([01]\d|2[0-3]):([0-5]\d)$/;

class ScheduleError extends Error {
  constructor(code) {
    super(code);
    this.code = code;
  }
}

function pad(value) {
  return value < 10 ? '0' + value : String(value);
}

function parseDate(value) {
  const match = DATE_PATTERN.exec(value || '');
  if (!match) {
    return null;
  }
  const date = {y: Number(match[1]), m: Number(match[2]), d: Number(match[3])};
  const check = new Date(Date.UTC(date.y, date.m - 1, date.d));
  if (check.getUTCFullYear() !== date.y || check.getUTCMonth() !== date.m - 1 || check.getUTCDate() !== date.d) {
    return null;
  }
  return date;
}

function formatDate(date) {
  return date.y + '-' + pad(date.m) + '-' + pad(date.d);
}

function dayNumber(date) {
  return Math.floor(Date.UTC(date.y, date.m - 1, date.d) / DAY);
}

function fromDayNumber(number) {
  const value = new Date(number * DAY);
  return {y: value.getUTCFullYear(), m: value.getUTCMonth() + 1, d: value.getUTCDate()};
}

function isoWeekday(date) {
  const weekday = new Date(Date.UTC(date.y, date.m - 1, date.d)).getUTCDay();
  return weekday === 0 ? 7 : weekday;
}

function daysInMonth(year, month) {
  return new Date(Date.UTC(year, month, 0)).getUTCDate();
}

function addDays(value, days) {
  const date = parseDate(value);
  return date ? formatDate(fromDayNumber(dayNumber(date) + days)) : null;
}

function dayMatches(monthDay, date) {
  const last = daysInMonth(date.y, date.m);
  return monthDay === -1 ? date.d === last : date.d === Math.min(monthDay, last);
}

function weekStart(date) {
  return dayNumber(date) - isoWeekday(date) + 1;
}

function matches(schedule, date, start) {
  if (dayNumber(date) < dayNumber(start)) {
    return false;
  }
  const interval = schedule.interval;
  if (schedule.frequency === 'daily') {
    return (dayNumber(date) - dayNumber(start)) % interval === 0;
  }
  if (schedule.frequency === 'weekly') {
    const weeks = (weekStart(date) - weekStart(start)) / 7;
    return schedule.weekdays.indexOf(isoWeekday(date)) !== -1 && weeks % interval === 0;
  }
  if (schedule.frequency === 'monthly') {
    const months = (date.y * 12 + date.m) - (start.y * 12 + start.m);
    return dayMatches(schedule.monthDay, date) && months % interval === 0;
  }
  return date.m === schedule.month && dayMatches(schedule.monthDay, date) && (date.y - start.y) % interval === 0;
}

function readInteger(value, min, max, code) {
  const number = Number(value);
  if (!Number.isInteger(number) || number < min || number > max) {
    throw new ScheduleError(code);
  }
  return number;
}

function normalize(input) {
  const source = input || {};
  const frequency = FREQUENCIES.indexOf(source.frequency) !== -1 ? source.frequency : null;
  if (!frequency) {
    throw new ScheduleError('scheduleFrequencyInvalid');
  }
  if (!parseDate(source.startDate)) {
    throw new ScheduleError('scheduleStartInvalid');
  }
  if (source.endDate && (!parseDate(source.endDate) || source.endDate < source.startDate)) {
    throw new ScheduleError('scheduleEndInvalid');
  }
  if (!TIME_PATTERN.test(source.time || '')) {
    throw new ScheduleError('scheduleTimeInvalid');
  }
  const schedule = {
    enabled: source.enabled !== false,
    frequency: frequency,
    interval: readInteger(source.interval === undefined ? 1 : source.interval, 1, MAX_INTERVAL[frequency], 'scheduleIntervalInvalid'),
    weekdays: [],
    monthDay: null,
    month: null,
    time: source.time,
    startDate: source.startDate,
    endDate: source.endDate || null,
    skipIfOpen: source.skipIfOpen === true && source.reuseIssue !== true,
    reuseIssue: source.reuseIssue === true
  };
  if (frequency === 'weekly') {
    const weekdays = Array.isArray(source.weekdays) ? source.weekdays : [];
    schedule.weekdays = weekdays
      .map((day) => readInteger(day, 1, 7, 'scheduleWeekdaysInvalid'))
      .filter((day, index, all) => all.indexOf(day) === index)
      .sort((a, b) => a - b);
    if (schedule.weekdays.length === 0) {
      throw new ScheduleError('scheduleWeekdaysInvalid');
    }
  }
  if (frequency === 'monthly' || frequency === 'yearly') {
    const monthDay = Number(source.monthDay);
    if (monthDay !== -1) {
      readInteger(monthDay, 1, 31, 'scheduleMonthDayInvalid');
    }
    schedule.monthDay = monthDay;
  }
  if (frequency === 'yearly') {
    schedule.month = readInteger(source.month, 1, 12, 'scheduleMonthInvalid');
  }
  return schedule;
}

function nextOccurrence(schedule, after, clock) {
  const start = parseDate(schedule.startDate);
  const end = schedule.endDate ? parseDate(schedule.endDate) : null;
  const today = parseDate(clock.localDate(after));
  if (!start || !today) {
    return null;
  }
  const first = Math.max(dayNumber(today), dayNumber(start));
  const last = end ? Math.min(dayNumber(end), first + HORIZON_DAYS) : first + HORIZON_DAYS;
  for (let number = first; number <= last; number++) {
    const date = fromDayNumber(number);
    if (!matches(schedule, date, start)) {
      continue;
    }
    const timestamp = clock.toTimestamp(formatDate(date), schedule.time);
    if (timestamp > after) {
      return {timestamp: timestamp, date: formatDate(date)};
    }
  }
  return null;
}

function upcoming(schedule, after, clock, count) {
  const result = [];
  let cursor = after;
  while (result.length < count) {
    const next = nextOccurrence(schedule, cursor, clock);
    if (!next) {
      break;
    }
    result.push(next);
    cursor = next.timestamp;
  }
  return result;
}

module.exports = {
  addDays: addDays,
  isoWeekday: isoWeekday,
  nextOccurrence: nextOccurrence,
  normalize: normalize,
  parseDate: parseDate,
  upcoming: upcoming
};
