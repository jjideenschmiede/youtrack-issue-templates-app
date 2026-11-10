const entities = require('@jetbrains/youtrack-scripting-api/entities');
const search = require('@jetbrains/youtrack-scripting-api/search');
const common = require('./common');
const creator = require('./creator');
const schedule = require('./schedule');
const i18n = require('./i18n');

const NO_ISSUES = 'created: 1970-01-01';
const MAX_MESSAGE = 2000;

function isDue(template, now) {
  return common.isActive(template) && template.schedule.nextRun <= now;
}

function dueQuery() {
  const now = Date.now();
  const ids = [];
  entities.Project.findByExtensionProperties({issueTemplatesScheduled: true}).forEach((project) => {
    const anchor = project.extensionProperties.issueTemplatesAnchor;
    if (anchor && ids.indexOf(anchor.id) === -1 && common.readTemplates(project).some((template) => isDue(template, now))) {
      ids.push(anchor.id);
    }
  });
  return ids.length > 0 ? 'issue id: ' + ids.join(', ') : NO_ISSUES;
}

function hasOpenIssue(project, template) {
  const found = search.search(project, {query: '#Unresolved', extensionPropertiesQuery: {issueTemplateId: template.id}});
  return !!found && found.isNotEmpty();
}

function reporterFor(template, project) {
  const user = template.schedule.reporter ? entities.User.findByLogin(template.schedule.reporter) : null;
  return user && !user.isBanned ? user : project.leader;
}

function createOccurrence(project, template) {
  const current = template.schedule;
  const reporter = reporterFor(template, project);
  const lang = i18n.normalizeLanguage(reporter && reporter.language);
  const date = current.nextDate || common.clock(current.timeZone).localDate(current.nextRun);
  const result = creator.createIssue(project, template, reporter, {date: date, lang: lang});
  current.lastResult = 'created';
  current.lastIssue = creator.describeIssue(result.issue).id;
  current.lastMessage = result.warnings.length > 0 ? result.warnings.join('\n').slice(0, MAX_MESSAGE) : null;
}

function run(project, template, now) {
  const current = template.schedule;
  current.lastRun = now;
  try {
    if (current.skipIfOpen && hasOpenIssue(project, template)) {
      current.lastResult = 'skipped';
      current.lastMessage = null;
    } else {
      createOccurrence(project, template);
    }
  } catch (e) {
    current.lastResult = 'failed';
    current.lastMessage = String(e && e.message ? e.message : e).slice(0, MAX_MESSAGE);
    console.error('issue-templates: recurring template "' + template.name + '" in ' + project.key + ' failed: ' + current.lastMessage);
  }
  const next = schedule.nextOccurrence(current, now, common.clock(current.timeZone));
  current.nextRun = next ? next.timestamp : null;
  current.nextDate = next ? next.date : null;
}

exports.rule = entities.Issue.onSchedule({
  title: 'Create recurring issues from templates',
  cron: '0 0 * * * ?',
  search: dueQuery,
  muteUpdateNotifications: true,
  modifyUpdatedProperties: false,
  action: (ctx) => {
    const project = ctx.issue.project;
    const now = Date.now();
    const templates = common.readTemplates(project);
    let changed = false;
    templates.forEach((template) => {
      if (isDue(template, now)) {
        run(project, template, now);
        changed = true;
      }
    });
    if (changed) {
      common.writeTemplates(project, templates, null);
    }
  },
  requirements: {}
});
