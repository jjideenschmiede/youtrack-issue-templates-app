const entities = require('@jetbrains/youtrack-scripting-api/entities');
const dateTime = require('@jetbrains/youtrack-scripting-api/date-time');
const schedule = require('./schedule');
const placeholders = require('./placeholders');
const i18n = require('./i18n');

const BUNDLE_KINDS = ['enum', 'state', 'ownedfield', 'version', 'build', 'group'];
const MAX_VALUES = 500;
const DATE_OFFSET_PATTERN = /^[+-]?\d{1,4}$/;
const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;
const PERIOD_PATTERN = /^(\d+w)?(\d+d)?(\d+h)?(\d+m)?$/;

function baseType(field) {
  return String(field.typeName || '').replace(/\[.*$/, '').trim().toLowerCase();
}

const SCALAR_KINDS = {
  period: ['period', 'periodType'],
  date: ['date', 'date and time', 'datetime', 'dateType', 'dateTimeType'],
  integer: ['integer', 'int', 'integerType'],
  float: ['float', 'floatType'],
  text: ['string', 'text', 'stringType', 'textType']
};

function typeNames(kind) {
  return SCALAR_KINDS[kind].map((name) => {
    const constant = /Type$/.test(name) ? entities.Field && entities.Field[name] : name;
    return String(constant || '').toLowerCase();
  }).filter(Boolean);
}

function kindOf(field) {
  const base = baseType(field);
  if (BUNDLE_KINDS.indexOf(base) !== -1) {
    return 'bundle';
  }
  if (base === 'user') {
    return 'user';
  }
  return Object.keys(SCALAR_KINDS).find((kind) => typeNames(kind).indexOf(base) !== -1) || null;
}

function isMulti(field) {
  return /\[\*\]/.test(String(field.typeName || ''));
}

function valueColor(value) {
  const index = Number(value.colorIndex);
  return index > 0 ? index : null;
}

function bundleValues(field) {
  const values = [];
  if (!field.values) {
    return values;
  }
  field.values.forEach((value) => {
    if (values.length < MAX_VALUES && value && value.name && !value.isArchived) {
      const entry = {id: value.name, label: value.name};
      const color = valueColor(value);
      if (color) {
        entry.color = color;
      }
      values.push(entry);
    }
  });
  return values;
}

function userValues(field) {
  const values = [];
  if (!field.values) {
    return values;
  }
  field.values.forEach((user) => {
    if (values.length < MAX_VALUES && user && user.login && !user.isBanned) {
      const entry = {id: user.login, label: user.visibleName || user.fullName || user.login};
      if (user.avatarUrl) {
        entry.avatar = String(user.avatarUrl);
      }
      values.push(entry);
    }
  });
  return values;
}

function describe(project) {
  const result = [];
  project.fields.forEach((field) => {
    const kind = kindOf(field);
    if (!kind) {
      return;
    }
    const entry = {name: field.name, label: field.localizedName || field.name, kind: kind, multi: isMulti(field), values: []};
    try {
      if (kind === 'bundle') {
        entry.values = bundleValues(field);
      } else if (kind === 'user') {
        entry.values = userValues(field);
      }
    } catch (e) {
      console.warn('issue-templates: cannot read values of field "' + field.name + '": ' + e.message);
    }
    result.push(entry);
  });
  return result;
}

function valueToText(value) {
  if (value === null || value === undefined) {
    return null;
  }
  if (typeof value === 'string' || typeof value === 'number') {
    return String(value);
  }
  if (value.login) {
    return value.login;
  }
  if (value.name) {
    return value.name;
  }
  return null;
}

function readPeriod(value) {
  const parts = [['getWeeks', 'w'], ['getDays', 'd'], ['getHours', 'h'], ['getMinutes', 'm']];
  const text = parts
    .map((part) => {
      const amount = typeof value[part[0]] === 'function' ? Number(value[part[0]]()) || 0 : 0;
      return amount > 0 ? amount + part[1] : '';
    })
    .join('');
  return text || null;
}

function snapshot(issue) {
  const result = [];
  issue.project.fields.forEach((field) => {
    const kind = kindOf(field);
    if (!kind || kind === 'date') {
      return;
    }
    let value;
    try {
      value = issue.fields[field.name];
    } catch {
      return;
    }
    if (value === null || value === undefined) {
      return;
    }
    let values = [];
    if (kind === 'period') {
      values = [readPeriod(value)];
    } else if (typeof value.forEach === 'function' && typeof value.add === 'function') {
      value.forEach((item) => values.push(valueToText(item)));
    } else {
      values = [valueToText(value)];
    }
    values = values.filter((item) => item !== null && item !== '');
    if (values.length > 0) {
      result.push({name: field.name, values: values});
    }
  });
  return result;
}

function resolveValues(field, kind, values, warn) {
  const resolved = [];
  values.forEach((raw) => {
    const value = kind === 'user' ? entities.User.findByLogin(raw) : field.findValueByName(raw);
    if (value) {
      resolved.push(value);
    } else {
      warn('fieldValueUnknown', {field: field.name, value: raw});
    }
  });
  return resolved;
}

function assignResolved(issue, field, resolved) {
  if (resolved.length === 0) {
    return;
  }
  const current = issue.fields[field.name];
  if (current && typeof current.add === 'function') {
    resolved.forEach((value) => current.add(value));
  } else {
    issue.fields[field.name] = resolved[0];
  }
}

function scalarValue(kind, raw, context) {
  if (kind === 'period') {
    const compact = raw.replace(/\s+/g, '').toLowerCase();
    return compact && PERIOD_PATTERN.test(compact) ? dateTime.toPeriod(compact) : undefined;
  }
  if (kind === 'date') {
    if (DATE_PATTERN.test(raw.trim()) && schedule.parseDate(raw.trim())) {
      return Date.parse(raw.trim() + 'T12:00:00Z');
    }
    if (!DATE_OFFSET_PATTERN.test(raw.trim())) {
      return undefined;
    }
    const day = schedule.addDays(context.date, parseInt(raw, 10));
    return day ? Date.parse(day + 'T12:00:00Z') : undefined;
  }
  if (kind === 'integer') {
    const number = Number(raw);
    return Number.isInteger(number) ? number : undefined;
  }
  if (kind === 'float') {
    const number = Number(raw.replace(',', '.'));
    return isFinite(number) && raw.trim() !== '' ? number : undefined;
  }
  return placeholders.render(raw, context.date, context.lang);
}

function apply(issue, project, entries, context) {
  const warnings = [];
  const warn = (key, params) => warnings.push(i18n.translate(context.lang, key, params));
  (entries || []).forEach((entry) => {
    const field = project.findFieldByName(entry.name);
    const kind = field ? kindOf(field) : null;
    if (!field || !kind) {
      warn('fieldUnknown', {field: entry.name});
      return;
    }
    const values = (entry.values || []).filter((value) => typeof value === 'string' && value.trim() !== '');
    if (values.length === 0) {
      return;
    }
    try {
      if (kind === 'bundle' || kind === 'user') {
        assignResolved(issue, field, resolveValues(field, kind, isMulti(field) ? values : values.slice(0, 1), warn));
        return;
      }
      const value = scalarValue(kind, values[0], context);
      if (value === undefined) {
        warn('fieldValueUnknown', {field: field.name, value: values[0]});
        return;
      }
      issue.fields[field.name] = value;
    } catch (e) {
      warn('fieldNotSet', {field: field.name, reason: e && e.message ? e.message : String(e)});
    }
  });
  return warnings;
}

function openValue(field) {
  let found = null;
  const consider = (value) => {
    if (!found && value && !value.isResolved && !value.isArchived) {
      found = value;
    }
  };
  [field.defaultValues, field.values].forEach((values) => {
    if (values && typeof values.forEach === 'function') {
      values.forEach(consider);
    }
  });
  return found;
}

function reopen(issue, project) {
  let open = true;
  project.fields.forEach((field) => {
    if (baseType(field) !== 'state') {
      return;
    }
    const current = issue.fields[field.name];
    if (!current || !current.isResolved) {
      return;
    }
    const value = openValue(field);
    if (value) {
      issue.fields[field.name] = value;
    } else {
      open = false;
    }
  });
  return open;
}

function validate(project, entries, lang) {
  const warnings = [];
  const warn = (key, params) => warnings.push(i18n.translate(lang, key, params));
  (entries || []).forEach((entry) => {
    const field = project.findFieldByName(entry.name);
    const kind = field ? kindOf(field) : null;
    if (!field || !kind) {
      warn('fieldUnknown', {field: entry.name});
      return;
    }
    entry.values.forEach((raw) => {
      let valid = true;
      if (kind === 'user') {
        valid = !!entities.User.findByLogin(raw);
      } else if (kind === 'bundle') {
        valid = !!field.findValueByName(raw);
      } else if (kind === 'date') {
        valid = DATE_OFFSET_PATTERN.test(raw.trim());
      }
      if (!valid) {
        warn('fieldValueUnknown', {field: field.name, value: raw});
      }
    });
  });
  return warnings;
}

function dateDefaults(project, entries) {
  return (entries || []).filter((entry) => {
    const field = project.findFieldByName(entry.name);
    return !!field && kindOf(field) === 'date' && entry.values.every((value) => DATE_OFFSET_PATTERN.test(value.trim()));
  });
}

module.exports = {
  apply: apply,
  dateDefaults: dateDefaults,
  describe: describe,
  reopen: reopen,
  snapshot: snapshot,
  validate: validate
};
