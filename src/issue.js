const common = require('./common');
const fields = require('./fields');

function tagNames(issue) {
  const names = [];
  issue.tags.forEach((tag) => {
    if (tag && tag.name && names.indexOf(tag.name) === -1) {
      names.push(tag.name);
    }
  });
  return names;
}

function recurringOf(template, issue) {
  const current = template.schedule;
  if (!current || !current.reuseIssue || current.lastIssue !== issue.id) {
    return null;
  }
  const succeeded = current.lastResult === 'created' || current.lastResult === 'reopened';
  const opened = current.lastOpened || (succeeded ? current.lastRun : null) || null;
  return {
    opened: opened,
    openedResult: opened ? current.lastOpenedResult || current.lastResult : null,
    schedule: {
      frequency: current.frequency,
      interval: current.interval,
      weekdays: current.weekdays,
      monthDay: current.monthDay,
      month: current.month,
      time: current.time,
      timeZone: current.timeZone
    },
    active: common.isActive(template),
    nextRun: current.nextRun || null,
    lastRun: succeeded ? null : current.lastRun || null,
    lastResult: succeeded ? null : current.lastResult || null
  };
}

function originOf(issue, user) {
  const project = issue.project;
  const id = issue.extensionProperties.issueTemplateId;
  const template = id ? common.readTemplates(project).find((entry) => entry.id === id) : null;
  return {
    project: {key: project.key, name: project.name},
    canUse: common.canUse(user, project),
    fromTemplate: !!id,
    assisted: issue.extensionProperties.issueTemplateAssisted === true,
    template: template ? {id: template.id, name: template.name} : null,
    recurring: template ? recurringOf(template, issue) : null
  };
}

exports.httpHandler = {
  endpoints: [
    {
      scope: 'issue',
      method: 'GET',
      path: 'origin',
      permissions: ['READ_ISSUE'],
      handle: (ctx) => {
        common.respond(ctx, () => originOf(ctx.issue, ctx.currentUser));
      }
    },
    {
      scope: 'issue',
      method: 'GET',
      path: 'snapshot',
      permissions: ['CREATE_ISSUE'],
      handle: (ctx) => {
        common.respond(ctx, () => {
          const issue = ctx.issue;
          const canManage = common.canManage(ctx.currentUser, issue.project);
          return {
            canManage: canManage,
            project: {key: issue.project.key, name: issue.project.name},
            snapshot: canManage
              ? {
                name: issue.summary,
                summary: issue.summary,
                description: issue.description || '',
                fields: fields.snapshot(issue),
                tags: tagNames(issue)
              }
              : null
          };
        });
      }
    },
    {
      scope: 'issue',
      method: 'POST',
      path: 'save',
      permissions: ['CREATE_ISSUE'],
      handle: (ctx) => {
        common.respond(ctx, () => {
          const project = ctx.issue.project;
          common.requireManage(ctx.currentUser, project);
          const input = Object.assign({}, common.requestBody(ctx).template, {id: null, schedule: null});
          const template = common.saveTemplate(project, ctx.currentUser, input);
          return {template: {id: template.id, name: template.name}};
        });
      }
    }
  ]
};
