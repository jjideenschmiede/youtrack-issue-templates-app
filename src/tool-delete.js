const assistant = require('./assistant');
const common = require('./common');

exports.aiTool = {
  name: 'delete',
  description: 'Deletes an issue template of a YouTrack project in the Issue Templates app, including its recurring schedule ' +
    'and its version history. Issues that were created from the template are kept. Requires the permission to update the project. ' +
    'This cannot be undone: only delete a template the user explicitly asked to delete.',
  inputSchema: {
    type: 'object',
    properties: {
      project: {type: 'string', description: 'The short name (key) or the name of the project, e.g. DEMO.'},
      template: {type: 'string', description: 'The name or the ID of the template, as returned by issue_templates_list.'}
    },
    required: ['project', 'template']
  },
  annotations: {
    title: 'Delete issue template',
    readOnlyHint: false,
    destructiveHint: true,
    idempotentHint: false,
    openWorldHint: false
  },
  execute: (ctx) => assistant.run(ctx, () => {
    const args = ctx.arguments || {};
    const project = assistant.requireManageProject(ctx, args.project);
    const template = assistant.requireTemplate(project, args.template);
    common.deleteTemplate(project, ctx.currentUser, template.id);
    return {deleted: true, project: project.key, template: template.name};
  })
};
