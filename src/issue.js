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

exports.httpHandler = {
  endpoints: [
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
