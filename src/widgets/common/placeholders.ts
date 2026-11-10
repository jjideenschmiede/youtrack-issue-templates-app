import {lang} from './i18n';

const MONTH_NAMES = {
  de: ['Januar', 'Februar', 'März', 'April', 'Mai', 'Juni', 'Juli', 'August', 'September', 'Oktober', 'November', 'Dezember'],
  en: ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December']
};

function pad(value: number): string {
  return String(value).padStart(2, '0');
}

function isoWeek(year: number, month: number, day: number): number {
  const date = new Date(Date.UTC(year, month - 1, day));
  const weekday = date.getUTCDay() || 7;
  date.setUTCDate(date.getUTCDate() + 4 - weekday);
  const yearStart = Date.UTC(date.getUTCFullYear(), 0, 1);
  return Math.ceil(((date.getTime() - yearStart) / 86400000 + 1) / 7);
}

export function renderPlaceholders(text: string, dateKey: string): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateKey);
  if (!match) {
    return text;
  }
  const [year, month, day] = [Number(match[1]), Number(match[2]), Number(match[3])];
  const names = MONTH_NAMES[lang];
  const previous = month === 1 ? {y: year - 1, m: 12} : {y: year, m: month - 1};
  const values: Record<string, string> = {
    date: dateKey,
    day: pad(day),
    month: pad(month),
    monthName: names[month - 1],
    year: String(year),
    week: pad(isoWeek(year, month, day)),
    prevMonth: pad(previous.m),
    prevMonthName: names[previous.m - 1],
    prevMonthYear: String(previous.y)
  };
  return text.replace(/\{(\w+)\}/g, (placeholder, name: string) => values[name] ?? placeholder);
}
