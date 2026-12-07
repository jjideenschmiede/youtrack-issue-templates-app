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

function eligibleReporter(user, project) {
  return user && !user.isBanned && user.hasPermission('CREATE_ISSUE', project) ? user : null;
}

function reporterFor(template, project, settings) {
  const saved = template.schedule.reporter ? entities.User.findByLogin(template.schedule.reporter) : null;
  return eligibleReporter(settings && settings.recurringReporter, project) || eligibleReporter(saved, project) || project.leader;
}

function escapeHtml(text) {
  return String(text).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

function failureRecipient(template, project) {
  const logins = [template.createdBy, template.schedule.reporter, template.updatedBy];
  const users = logins.map((login) => (login ? entities.User.findByLogin(login) : null)).concat([project.leader]);
  return users.find((user) => user && !user.isBanned && user.email) || null;
}

function notifyFailure(project, template, reason) {
  try {
    const recipient = failureRecipient(template, project);
    if (!recipient) {
      return;
    }
    const lang = i18n.normalizeLanguage(recipient.language);
    const params = {template: template.name, project: project.name, reason: reason};
    const lines = ['failureMailIntro', 'failureMailReason', 'failureMailNext']
      .map((key) => '<p>' + escapeHtml(i18n.translate(lang, key, params)) + '</p>');
    recipient.notify(
      i18n.translate(lang, 'failureMailSubject', params),
      '<div style="font-family: sans-serif; font-size: 14px">' + lines.join('') + '</div>',
      true,
      project
    );
  } catch (e) {
    console.warn('issue-templates: cannot send the failure notification: ' + (e && e.message ? e.message : e));
  }
}

function reusableIssue(project, template) {
  const id = template.schedule.lastIssue;
  const issue = id ? entities.Issue.findById(id) : null;
  const usable = issue && issue.project && issue.project.key === project.key
    && issue.extensionProperties.issueTemplateId === template.id;
  return usable ? issue : null;
}

function createOccurrence(project, template, reused, now, settings) {
  const current = template.schedule;
  const reporter = reporterFor(template, project, settings);
  const lang = i18n.normalizeLanguage(reporter && reporter.language);
  const date = current.nextDate || common.clock(current.timeZone).localDate(current.nextRun);
  const context = {date: date, lang: lang};
  const result = reused
    ? creator.reopenIssue(reused, project, template, context)
    : creator.createIssue(project, template, reporter, context);
  current.lastResult = reused ? 'reopened' : 'created';
  current.lastOpened = now;
  current.lastOpenedResult = current.lastResult;
  current.lastIssue = creator.describeIssue(result.issue).id;
  current.lastMessage = result.warnings.length > 0 ? result.warnings.join('\n').slice(0, MAX_MESSAGE) : null;
}

function run(project, template, now, settings) {
  const current = template.schedule;
  current.lastRun = now;
  try {
    const reused = current.reuseIssue ? reusableIssue(project, template) : null;
    const open = reused ? !reused.isResolved : current.skipIfOpen && hasOpenIssue(project, template);
    if (open) {
      current.lastResult = 'skipped';
      current.lastMessage = null;
    } else {
      createOccurrence(project, template, reused, now, settings);
    }
  } catch (e) {
    current.lastResult = 'failed';
    current.lastMessage = String(e && e.message ? e.message : e).slice(0, MAX_MESSAGE);
    console.error('issue-templates: recurring template "' + template.name + '" in ' + project.key + ' failed: ' + current.lastMessage);
    notifyFailure(project, template, current.lastMessage);
  }
  const next = schedule.nextOccurrence(current, now, common.clock(current.timeZone));
  current.nextRun = next ? next.timestamp : null;
  current.nextDate = next ? next.date : null;
}

exports.rule = entities.Issue.onSchedule({
  title: 'Create or reopen recurring issues from templates',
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
        run(project, template, now, ctx.settings);
        changed = true;
      }
    });
    if (changed) {
      common.writeTemplates(project, templates, null);
    }
  },
  requirements: {}
});
