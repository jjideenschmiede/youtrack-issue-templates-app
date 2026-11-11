const assistant = require('./assistant');

exports.aiTool = {
  name: 'get',
  description: 'Returns one issue template of a YouTrack project with its description, field values, tags and recurring schedule. ' +
    'The summary and the description can contain placeholders such as {monthName} or {year} that are replaced with the date of the issue. ' +
    'Date fields contain the number of days after the creation day.',
  inputSchema: {
    type: 'object',
    properties: {
      project: {type: 'string', description: 'The short name (key) or the name of the project, e.g. DEMO.'},
      template: {type: 'string', description: 'The name or the ID of the template, as returned by issue_templates_list.'}
    },
    required: ['project', 'template']
  },
  annotations: {
    title: 'Get issue template',
    readOnlyHint: true,
    destructiveHint: false,
    idempotentHint: true,
    openWorldHint: false
  },
  execute: (ctx) => assistant.run(ctx, () => {
    const args = ctx.arguments || {};
    const project = assistant.requireProject(ctx, args.project);
    const template = assistant.requireTemplate(project, args.template);
    return Object.assign(assistant.describeTemplate(template), {
      project: {key: project.key, name: project.name},
      description: template.description || '',
      fields: template.fields || []
    });
  })
};
