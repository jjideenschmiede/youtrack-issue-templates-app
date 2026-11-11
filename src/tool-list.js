const assistant = require('./assistant');
const common = require('./common');

exports.aiTool = {
  name: 'list',
  description: 'Lists the issue templates of a YouTrack project that are managed with the Issue Templates app, ' +
    'with their name, summary, tags and recurring schedule. Use it to find the template for issue_templates_create_issue.',
  inputSchema: {
    type: 'object',
    properties: {
      project: {type: 'string', description: 'The short name (key) or the name of the project, e.g. DEMO.'}
    },
    required: ['project']
  },
  annotations: {
    title: 'List issue templates',
    readOnlyHint: true,
    destructiveHint: false,
    idempotentHint: true,
    openWorldHint: false
  },
  execute: (ctx) => assistant.run(ctx, () => {
    const args = ctx.arguments || {};
    const project = assistant.requireProject(ctx, args.project);
    return {
      project: {key: project.key, name: project.name},
      templates: common.readTemplates(project)
        .map(assistant.describeTemplate)
        .sort((a, b) => a.name.localeCompare(b.name))
    };
  })
};
