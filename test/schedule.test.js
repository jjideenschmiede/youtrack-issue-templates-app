const test = require('node:test');
const assert = require('node:assert/strict');
const schedule = require('../src/schedule');
const placeholders = require('../src/placeholders');

const utc = {
  localDate: (timestamp) => new Date(timestamp).toISOString().slice(0, 10),
  toTimestamp: (date, time) => Date.parse(date + 'T' + time + ':00Z')
};

function berlinOffsetMinutes(timestamp) {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: 'Europe/Berlin', hourCycle: 'h23',
    year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit'
  }).formatToParts(new Date(timestamp));
  const get = (type) => Number(parts.find((part) => part.type === type).value);
  return (Date.UTC(get('year'), get('month') - 1, get('day'), get('hour'), get('minute')) - timestamp) / 60000;
}

const berlin = {
  localDate: (timestamp) => new Date(timestamp + berlinOffsetMinutes(timestamp) * 60000).toISOString().slice(0, 10),
  toTimestamp: (date, time) => {
    const naive = Date.parse(date + 'T' + time + ':00Z');
    return naive - berlinOffsetMinutes(naive - 2 * 3600 * 1000) * 60000;
  }
};

function at(iso) {
  return Date.parse(iso);
}

function dates(input, from, count, clock) {
  return schedule.upcoming(schedule.normalize(input), at(from), clock || utc, count).map((entry) => entry.date);
}

test('monthly on the first day of the month', () => {
  const input = {frequency: 'monthly', monthDay: 1, time: '08:00', startDate: '2026-01-01'};
  assert.deepEqual(dates(input, '2026-11-10T12:00:00Z', 3), ['2026-12-01', '2027-01-01', '2027-02-01']);
});

test('occurrence later on the same day is still due', () => {
  const input = {frequency: 'monthly', monthDay: 1, time: '08:00', startDate: '2026-01-01'};
  assert.deepEqual(dates(input, '2026-12-01T07:00:00Z', 1), ['2026-12-01']);
  assert.deepEqual(dates(input, '2026-12-01T08:00:00Z', 1), ['2027-01-01']);
});

test('day 31 falls back to the last day of shorter months', () => {
  const input = {frequency: 'monthly', monthDay: 31, time: '09:00', startDate: '2027-01-01'};
  assert.deepEqual(dates(input, '2027-01-01T00:00:00Z', 4), ['2027-01-31', '2027-02-28', '2027-03-31', '2027-04-30']);
});

test('last day of the month', () => {
  const input = {frequency: 'monthly', monthDay: -1, time: '09:00', startDate: '2028-01-01'};
  assert.deepEqual(dates(input, '2028-01-01T00:00:00Z', 3), ['2028-01-31', '2028-02-29', '2028-03-31']);
});

test('every second month counts from the start month', () => {
  const input = {frequency: 'monthly', interval: 2, monthDay: 15, time: '09:00', startDate: '2026-11-01'};
  assert.deepEqual(dates(input, '2026-11-01T00:00:00Z', 3), ['2026-11-15', '2027-01-15', '2027-03-15']);
});

test('weekly on several weekdays', () => {
  const input = {frequency: 'weekly', weekdays: [1, 5], time: '07:00', startDate: '2026-11-09'};
  assert.deepEqual(dates(input, '2026-11-09T00:00:00Z', 4), ['2026-11-09', '2026-11-13', '2026-11-16', '2026-11-20']);
});

test('every second week', () => {
  const input = {frequency: 'weekly', interval: 2, weekdays: [3], time: '07:00', startDate: '2026-11-10'};
  assert.deepEqual(dates(input, '2026-11-10T00:00:00Z', 3), ['2026-11-11', '2026-11-25', '2026-12-09']);
});

test('daily with interval', () => {
  const input = {frequency: 'daily', interval: 3, time: '06:00', startDate: '2026-11-10'};
  assert.deepEqual(dates(input, '2026-11-10T07:00:00Z', 3), ['2026-11-13', '2026-11-16', '2026-11-19']);
});

test('yearly on a fixed date', () => {
  const input = {frequency: 'yearly', month: 2, monthDay: 29, time: '10:00', startDate: '2026-01-01'};
  assert.deepEqual(dates(input, '2026-01-01T00:00:00Z', 3), ['2026-02-28', '2027-02-28', '2028-02-29']);
});

test('end date stops the series', () => {
  const input = {frequency: 'monthly', monthDay: 1, time: '08:00', startDate: '2026-11-01', endDate: '2027-01-15'};
  assert.deepEqual(dates(input, '2026-11-10T00:00:00Z', 5), ['2026-12-01', '2027-01-01']);
});

test('start date in the future is respected', () => {
  const input = {frequency: 'daily', time: '08:00', startDate: '2027-03-01'};
  assert.deepEqual(dates(input, '2026-11-10T00:00:00Z', 1), ['2027-03-01']);
});

test('local time is kept across daylight saving time changes', () => {
  const input = {frequency: 'daily', time: '08:00', startDate: '2027-03-27'};
  const result = schedule.upcoming(schedule.normalize(input), at('2027-03-27T00:00:00Z'), berlin, 3);
  assert.deepEqual(result.map((entry) => new Date(entry.timestamp).toISOString()), [
    '2027-03-27T07:00:00.000Z',
    '2027-03-28T06:00:00.000Z',
    '2027-03-29T06:00:00.000Z'
  ]);
});

test('invalid schedules are rejected', () => {
  const base = {frequency: 'monthly', monthDay: 1, time: '08:00', startDate: '2026-11-01'};
  const code = (input) => {
    try {
      schedule.normalize(input);
      return null;
    } catch (e) {
      return e.code;
    }
  };
  assert.equal(code(Object.assign({}, base, {frequency: 'hourly'})), 'scheduleFrequencyInvalid');
  assert.equal(code(Object.assign({}, base, {startDate: '2026-02-30'})), 'scheduleStartInvalid');
  assert.equal(code(Object.assign({}, base, {endDate: '2026-10-01'})), 'scheduleEndInvalid');
  assert.equal(code(Object.assign({}, base, {time: '24:00'})), 'scheduleTimeInvalid');
  assert.equal(code(Object.assign({}, base, {monthDay: 0})), 'scheduleMonthDayInvalid');
  assert.equal(code(Object.assign({}, base, {interval: 0})), 'scheduleIntervalInvalid');
  assert.equal(code({frequency: 'weekly', weekdays: [], time: '08:00', startDate: '2026-11-01'}), 'scheduleWeekdaysInvalid');
  assert.equal(code(base), null);
});

test('reusing the issue replaces skipping', () => {
  const base = {frequency: 'monthly', monthDay: 1, time: '08:00', startDate: '2026-11-01'};
  assert.equal(schedule.normalize(base).reuseIssue, false);
  assert.equal(schedule.normalize(Object.assign({}, base, {skipIfOpen: true})).skipIfOpen, true);
  const reused = schedule.normalize(Object.assign({}, base, {skipIfOpen: true, reuseIssue: true}));
  assert.equal(reused.reuseIssue, true);
  assert.equal(reused.skipIfOpen, false);
});

test('placeholders are replaced with the occurrence date', () => {
  const text = 'Rechnungslauf {prevMonthName} {prevMonthYear} ({date}, KW {week}) {unknown}';
  assert.equal(placeholders.render(text, '2027-01-01', 'de'), 'Rechnungslauf Dezember 2026 (2027-01-01, KW 53) {unknown}');
  assert.equal(placeholders.render('{monthName} {year}', '2026-12-01', 'en'), 'December 2026');
});

test('languages from requests and user profiles are recognized', () => {
  const i18n = require('../src/i18n');
  ['de', 'DE', 'de_DE', 'de-AT', 'German', 'Deutsch'].forEach((value) => assert.equal(i18n.normalizeLanguage(value), 'de', value));
  ['en', 'en_US', 'English', '', null, 'denmark'].forEach((value) => assert.equal(i18n.normalizeLanguage(value), 'en', String(value)));
});
