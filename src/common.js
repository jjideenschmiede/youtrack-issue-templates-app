const entities = require('@jetbrains/youtrack-scripting-api/entities');
const search = require('@jetbrains/youtrack-scripting-api/search');
const dateTime = require('@jetbrains/youtrack-scripting-api/date-time');
const schedule = require('./schedule');
const i18n = require('./i18n');

const MAX_TEMPLATES = 200;
const MAX_FIELDS = 50;
const MAX_TAGS = 20;
const LIMITS = {name: 120, summary: 255, description: 60000, value: 1000, tag: 100};
const DEFAULT_TIME_ZONE = 'Europe/Berlin';
const MAX_REVISIONS = 10;
const MAX_HISTORY_LENGTH = 1500000;

function parseJson(value, fallback) {
  if (!value) {
    return fallback;
  }
  try {
    return JSON.parse(value);
  } catch {
    return fallback;
  }
}

function respond(ctx, produce) {
  const lang = i18n.language(ctx);
  try {
    ctx.response.json(produce(lang));
  } catch (e) {
    const message = i18n.errorMessage(lang, e);
    if (!(e instanceof i18n.AppError)) {
      console.error('issue-templates: ' + message + (e && e.stack ? '\n' + e.stack : ''));
    }
    ctx.response.json({error: message});
  }
}

function requestBody(ctx) {
  try {
    return ctx.request.json() || {};
  } catch {
    return i18n.fail('invalidBody');
  }
}

function isGuest(user) {
  return !user || user.login === 'guest';
}

function canUse(user, project) {
  return !isGuest(user) && user.hasPermission('CREATE_ISSUE', project);
}

function canManage(user, project) {
  return !isGuest(user) && user.hasPermission('UPDATE_PROJECT', project);
}

function requireUse(user, project) {
  if (!canUse(user, project)) {
    i18n.fail('permissionDenied');
  }
}

function requireManage(user, project) {
  if (!canManage(user, project)) {
    i18n.fail('manageDenied');
  }
}

function clock(timeZone) {
  return {
    localDate: (timestamp) => dateTime.format(timestamp, 'yyyy-MM-dd', timeZone),
    toTimestamp: (date, time) => dateTime.parse(date + ' ' + time, 'yyyy-MM-dd HH:mm', timeZone)
  };
}

function validTimeZone(timeZone) {
  if (typeof timeZone !== 'string' || !/^[A-Za-z0-9_+\-/]{1,64}$/.test(timeZone)) {
    return false;
  }
  try {
    return !!schedule.parseDate(clock(timeZone).localDate(Date.now()));
  } catch {
    return false;
  }
}

function resolveTimeZone(requested, user) {
  const candidates = [requested, user && user.timeZoneId, DEFAULT_TIME_ZONE];
  return candidates.find((candidate) => validTimeZone(candidate)) || DEFAULT_TIME_ZONE;
}

function localToday(timeZone) {
  return clock(timeZone).localDate(Date.now());
}

function readTemplates(project) {
  const stored = parseJson(project.extensionProperties.issueTemplates, []);
  return Array.isArray(stored) ? stored : [];
}

function isActive(template) {
  return !!(template.schedule && template.schedule.enabled && template.schedule.nextRun);
}

function findAnchor(project, user) {
  const current = project.extensionProperties.issueTemplatesAnchor;
  if (current && current.project && current.project.key === project.key) {
    return current;
  }
  try {
    const query = 'sort by: created asc';
    const found = user ? search.search(project, query, user) : search.search(project, query);
    return found && found.isNotEmpty() ? found.first() : null;
  } catch (e) {
    console.warn('issue-templates: cannot find an anchor issue in ' + project.key + ': ' + e.message);
    return null;
  }
}

function writeTemplates(project, templates, user) {
  project.extensionProperties.issueTemplates = JSON.stringify(templates);
  const scheduled = templates.some(isActive);
  if (!!project.extensionProperties.issueTemplatesScheduled !== scheduled) {
    project.extensionProperties.issueTemplatesScheduled = scheduled;
  }
  if (scheduled) {
    const anchor = findAnchor(project, user);
    const current = project.extensionProperties.issueTemplatesAnchor;
    if (anchor && (!current || current.id !== anchor.id)) {
      project.extensionProperties.issueTemplatesAnchor = anchor;
    }
  }
}

function readHistory(project) {
  const stored = parseJson(project.extensionProperties.issueTemplatesHistory, {});
  return stored && typeof stored === 'object' && !Array.isArray(stored) ? stored : {};
}

function writeHistory(project, history) {
  let text = JSON.stringify(history);
  while (text.length > MAX_HISTORY_LENGTH) {
    const oldest = Object.keys(history)
      .filter((id) => history[id].length > 1)
      .sort((a, b) => history[a][history[a].length - 1].at - history[b][history[b].length - 1].at)[0];
    if (!oldest) {
      break;
    }
    history[oldest].pop();
    text = JSON.stringify(history);
  }
  project.extensionProperties.issueTemplatesHistory = text;
}

function revisionOf(template) {
  return Object.assign({
    at: template.updated,
    by: template.updatedBy,
    summary: template.summary,
    description: template.description
  }, template.updatedAssisted ? {assisted: true} : {});
}

function sameContent(a, b) {
  return a.summary === b.summary && a.description === b.description;
}

function recordRevision(project, template, previous) {
  const history = readHistory(project);
  const revisions = history[template.id] || [];
  const seeded = !!previous && revisions.length === 0;
  if (seeded) {
    revisions.push(revisionOf(previous));
  }
  const changed = revisions.length === 0 || !sameContent(revisions[0], template);
  if (changed) {
    revisions.unshift(revisionOf(template));
  }
  if (seeded || changed) {
    history[template.id] = revisions.slice(0, MAX_REVISIONS);
    writeHistory(project, history);
  }
}

function dropHistory(project, id) {
  const history = readHistory(project);
  if (history[id]) {
    delete history[id];
    writeHistory(project, history);
  }
}

function userName(login, cache) {
  if (!login) {
    return null;
  }
  if (cache[login] === undefined) {
    const user = entities.User.findByLogin(login);
    cache[login] = user ? user.visibleName || user.fullName || login : login;
  }
  return cache[login];
}

function historyResponse(project, id) {
  const template = findTemplate(readTemplates(project), id);
  const stored = readHistory(project)[id] || [];
  const names = {};
  return {
    revisions: (stored.length > 0 ? stored : [revisionOf(template)]).map((revision) => ({
      at: revision.at,
      by: revision.by,
      byName: userName(revision.by, names),
      assisted: revision.assisted === true,
      summary: revision.summary,
      description: revision.description
    }))
  };
}

function findTemplate(templates, id) {
  const template = templates.find((entry) => entry.id === id);
  if (!template) {
    i18n.fail('templateNotFound');
  }
  return template;
}

function cleanText(value, field, max, required) {
  const text = typeof value === 'string' ? value.trim() : '';
  if (required && !text) {
    i18n.fail(required);
  }
  if (text.length > max) {
    i18n.fail('textTooLong', {field: field, max: max});
  }
  return text;
}

function cleanFields(input) {
  const seen = {};
  return (Array.isArray(input) ? input : [])
    .filter((entry) => entry && typeof entry.name === 'string' && entry.name.trim())
    .slice(0, MAX_FIELDS)
    .map((entry) => ({
      name: entry.name.trim(),
      values: (Array.isArray(entry.values) ? entry.values : [])
        .filter((value) => typeof value === 'string' && value.trim())
        .map((value) => cleanText(value, entry.name, LIMITS.value, null))
    }))
    .filter((entry) => {
      if (entry.values.length === 0 || seen[entry.name]) {
        return false;
      }
      seen[entry.name] = true;
      return true;
    });
}

function cleanTags(input) {
  return (Array.isArray(input) ? input : [])
    .filter((tag) => typeof tag === 'string' && tag.trim())
    .map((tag) => cleanText(tag, 'Tag', LIMITS.tag, null))
    .filter((tag, index, all) => all.indexOf(tag) === index)
    .slice(0, MAX_TAGS);
}

function cleanSchedule(input, previous, user) {
  if (!input) {
    return null;
  }
  const normalized = schedule.normalize(input);
  if (input.timeZone && !validTimeZone(input.timeZone)) {
    i18n.fail('timeZoneInvalid', {zone: input.timeZone});
  }
  const timeZone = resolveTimeZone(input.timeZone, user);
  const next = normalized.enabled ? schedule.nextOccurrence(normalized, Date.now(), clock(timeZone)) : null;
  if (normalized.enabled && !next) {
    i18n.fail('scheduleNoOccurrence');
  }
  return Object.assign(normalized, {
    timeZone: timeZone,
    reporter: user.login,
    nextRun: next ? next.timestamp : null,
    nextDate: next ? next.date : null,
    lastRun: previous ? previous.lastRun || null : null,
    lastIssue: previous ? previous.lastIssue || null : null,
    lastResult: previous ? previous.lastResult || null : null,
    lastMessage: previous ? previous.lastMessage || null : null,
    lastOpened: previous ? previous.lastOpened || null : null,
    lastOpenedResult: previous ? previous.lastOpenedResult || null : null
  });
}

function newId() {
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
}

function buildTemplate(input, previous, user, keepSchedule, assisted) {
  const template = {
    id: previous ? previous.id : newId(),
    name: cleanText(input.name, 'Name', LIMITS.name, 'nameRequired'),
    summary: cleanText(input.summary, 'Summary', LIMITS.summary, 'summaryRequired'),
    description: cleanText(input.description, 'Description', LIMITS.description, null),
    fields: cleanFields(input.fields),
    tags: cleanTags(input.tags),
    schedule: keepSchedule
      ? (previous && previous.schedule) || null
      : cleanSchedule(input.schedule, previous ? previous.schedule : null, user),
    createdBy: previous ? previous.createdBy : user.login,
    created: previous ? previous.created : Date.now(),
    updatedBy: user.login,
    updated: Date.now()
  };
  if (previous ? previous.createdAssisted : assisted) {
    template.createdAssisted = true;
  }
  if (assisted) {
    template.updatedAssisted = true;
  }
  return template;
}

function saveTemplate(project, user, input, keepSchedule, assisted) {
  const templates = readTemplates(project);
  const previous = input && input.id ? findTemplate(templates, input.id) : null;
  if (!previous && templates.length >= MAX_TEMPLATES) {
    i18n.fail('tooManyTemplates', {max: MAX_TEMPLATES});
  }
  const template = buildTemplate(input || {}, previous, user, !!keepSchedule, !!assisted);
  const taken = templates.some((entry) => entry.id !== template.id && entry.name.toLowerCase() === template.name.toLowerCase());
  if (taken) {
    i18n.fail('nameTaken', {name: template.name});
  }
  const next = previous
    ? templates.map((entry) => (entry.id === template.id ? template : entry))
    : templates.concat([template]);
  writeTemplates(project, next, user);
  recordRevision(project, template, previous);
  return template;
}

function deleteTemplate(project, user, id) {
  const templates = readTemplates(project);
  findTemplate(templates, id);
  writeTemplates(project, templates.filter((entry) => entry.id !== id), user);
  dropHistory(project, id);
}

function listResponse(project, user) {
  const templates = readTemplates(project);
  const manage = canManage(user, project);
  const scheduled = templates.some(isActive);
  const names = {};
  return {
    canManage: manage,
    project: {key: project.key, name: project.name},
    timeZone: resolveTimeZone(null, user),
    anchorMissing: scheduled && !findAnchor(project, user),
    templates: templates
      .map((template) => Object.assign({}, template, {
        createdByName: userName(template.createdBy, names),
        updatedByName: userName(template.updatedBy, names)
      }))
      .sort((a, b) => a.name.localeCompare(b.name))
  };
}

module.exports = {
  cleanFields: cleanFields,
  canManage: canManage,
  canUse: canUse,
  clock: clock,
  deleteTemplate: deleteTemplate,
  findTemplate: findTemplate,
  historyResponse: historyResponse,
  isActive: isActive,
  listResponse: listResponse,
  localToday: localToday,
  readTemplates: readTemplates,
  requestBody: requestBody,
  requireManage: requireManage,
  requireUse: requireUse,
  resolveTimeZone: resolveTimeZone,
  respond: respond,
  saveTemplate: saveTemplate,
  writeTemplates: writeTemplates
};
