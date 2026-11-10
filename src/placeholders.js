const schedule = require('./schedule');

const MONTH_NAMES = {
  de: ['Januar', 'Februar', 'März', 'April', 'Mai', 'Juni', 'Juli', 'August', 'September', 'Oktober', 'November', 'Dezember'],
  en: ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December']
};

function pad(value) {
  return value < 10 ? '0' + value : String(value);
}

function isoWeek(date) {
  const weekday = schedule.isoWeekday(date);
  const thursday = new Date(Date.UTC(date.y, date.m - 1, date.d + 4 - weekday));
  const yearStart = new Date(Date.UTC(thursday.getUTCFullYear(), 0, 1));
  return Math.ceil(((thursday.getTime() - yearStart.getTime()) / 86400000 + 1) / 7);
}

function values(dateString, lang) {
  const date = schedule.parseDate(dateString);
  if (!date) {
    return {};
  }
  const names = MONTH_NAMES[lang] || MONTH_NAMES.en;
  const previous = date.m === 1 ? {y: date.y - 1, m: 12} : {y: date.y, m: date.m - 1};
  return {
    date: dateString,
    day: pad(date.d),
    month: pad(date.m),
    monthName: names[date.m - 1],
    year: String(date.y),
    week: pad(isoWeek(date)),
    prevMonth: pad(previous.m),
    prevMonthName: names[previous.m - 1],
    prevMonthYear: String(previous.y)
  };
}

function render(text, dateString, lang) {
  if (!text) {
    return text;
  }
  const map = values(dateString, lang);
  return String(text).replace(/\{(\w+)\}/g, (match, name) => (Object.prototype.hasOwnProperty.call(map, name) ? map[name] : match));
}

module.exports = {
  render: render,
  values: values
};
