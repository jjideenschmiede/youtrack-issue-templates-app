const common = require('./common');
const creator = require('./creator');
const fields = require('./fields');
const schedule = require('./schedule');

const PREVIEW_COUNT = 3;

function creationContext(ctx, lang, body) {
  const timeZone = common.resolveTimeZone(body.timeZone, ctx.currentUser);
  return {date: common.localToday(timeZone), lang: lang};
}

function loadTemplate(ctx, body) {
  common.requireUse(ctx.currentUser, ctx.project);
  const template = common.findTemplate(common.readTemplates(ctx.project), body.id);
  const defaults = fields.dateDefaults(ctx.project, common.cleanFields(body.defaults))
    .filter((entry) => !template.fields.some((field) => field.name === entry.name && field.values.length > 0));
  return Object.assign({}, template, {fields: template.fields.concat(defaults)});
}

exports.httpHandler = {
  endpoints: [
    {
      scope: 'project',
      method: 'GET',
      path: 'list',
      permissions: ['CREATE_ISSUE'],
      handle: (ctx) => {
        common.respond(ctx, () => common.listResponse(ctx.project, ctx.currentUser));
      }
    },
    {
      scope: 'project',
      method: 'GET',
      path: 'fields',
      permissions: ['CREATE_ISSUE'],
      handle: (ctx) => {
        common.respond(ctx, () => {
          common.requireManage(ctx.currentUser, ctx.project);
          return {fields: fields.describe(ctx.project)};
        });
      }
    },
    {
      scope: 'project',
      method: 'POST',
      path: 'save',
      permissions: ['CREATE_ISSUE'],
      handle: (ctx) => {
        common.respond(ctx, () => {
          common.requireManage(ctx.currentUser, ctx.project);
          common.saveTemplate(ctx.project, ctx.currentUser, common.requestBody(ctx).template);
          return common.listResponse(ctx.project, ctx.currentUser);
        });
      }
    },
    {
      scope: 'project',
      method: 'POST',
      path: 'delete',
      permissions: ['CREATE_ISSUE'],
      handle: (ctx) => {
        common.respond(ctx, () => {
          common.requireManage(ctx.currentUser, ctx.project);
          common.deleteTemplate(ctx.project, ctx.currentUser, common.requestBody(ctx).id);
          return common.listResponse(ctx.project, ctx.currentUser);
        });
      }
    },
    {
      scope: 'project',
      method: 'POST',
      path: 'history',
      permissions: ['CREATE_ISSUE'],
      handle: (ctx) => {
        common.respond(ctx, () => {
          common.requireManage(ctx.currentUser, ctx.project);
          return common.historyResponse(ctx.project, common.requestBody(ctx).id);
        });
      }
    },
    {
      scope: 'project',
      method: 'POST',
      path: 'preview',
      permissions: ['CREATE_ISSUE'],
      handle: (ctx) => {
        common.respond(ctx, () => {
          common.requireManage(ctx.currentUser, ctx.project);
          const body = common.requestBody(ctx);
          const normalized = schedule.normalize(body.schedule);
          const timeZone = common.resolveTimeZone(body.schedule && body.schedule.timeZone, ctx.currentUser);
          return {
            timeZone: timeZone,
            occurrences: schedule.upcoming(normalized, Date.now(), common.clock(timeZone), PREVIEW_COUNT)
          };
        });
      }
    },
    {
      scope: 'project',
      method: 'POST',
      path: 'create',
      permissions: ['CREATE_ISSUE'],
      handle: (ctx) => {
        common.respond(ctx, (lang) => {
          const body = common.requestBody(ctx);
          const template = loadTemplate(ctx, body);
          const result = creator.createIssue(ctx.project, template, ctx.currentUser, creationContext(ctx, lang, body));
          return {issue: creator.describeIssue(result.issue), warnings: result.warnings};
        });
      }
    },
    {
      scope: 'project',
      method: 'POST',
      path: 'draft',
      permissions: ['CREATE_ISSUE'],
      handle: (ctx) => {
        common.respond(ctx, (lang) => {
          const body = common.requestBody(ctx);
          const template = loadTemplate(ctx, body);
          const result = creator.createDraft(ctx.project, template, ctx.currentUser, creationContext(ctx, lang, body));
          const draft = result.draft;
          const rawId = draft.draftId || (/^\d+-\d+$/.test(String(draft.id || '')) ? draft.id : null);
          return {draftId: rawId || null, summary: draft.summary, warnings: result.warnings};
        });
      }
    }
  ]
};
