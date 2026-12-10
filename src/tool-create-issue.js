const assistant = require('./assistant');
const common = require('./common');
const creator = require('./creator');

function overrides(template, args) {
  const extra = common.cleanFields(args.fields);
  const kept = template.fields.filter((field) => !extra.some((entry) => entry.name === field.name));
  const result = Object.assign({}, template, {fields: kept.concat(extra)});
  if (typeof args.summary === 'string' && args.summary.trim()) {
    result.summary = args.summary.trim();
  }
  if (typeof args.description === 'string') {
    result.description = args.description;
  }
  return result;
}

exports.aiTool = {
  name: 'create_issue',
  description: 'Creates a YouTrack issue from an issue template of the Issue Templates app. The issue gets the summary, description, ' +
    'field values and tags of the template; placeholders such as {monthName} are replaced with today\'s date. ' +
    'Pass summary, description or fields only to change them for this issue. If the project has required fields without a value ' +
    'in the template, pass them in fields, otherwise YouTrack rejects the issue. Only create issues the user explicitly asked for.',
  inputSchema: {
    type: 'object',
    properties: {
      project: {type: 'string', description: 'The short name (key) or the name of the project, e.g. DEMO.'},
      template: {type: 'string', description: 'The name or the ID of the template, as returned by issue_templates_list.'},
      summary: {type: 'string', description: 'Optional summary that replaces the summary of the template.'},
      description: {type: 'string', description: 'Optional Markdown description that replaces the description of the template.'},
      fields: {
        type: 'array',
        description: 'Optional field values that replace or add to the values of the template.',
        items: {
          type: 'object',
          properties: {
            name: {type: 'string', description: 'The name of the custom field, e.g. Assignee or Priority.'},
            values: {
              type: 'array',
              description: 'The values: names of field values, logins of users, periods such as 2h 30m, ' +
                'and for date fields a date as YYYY-MM-DD or the number of days after today.',
              items: {type: 'string'}
            }
          },
          required: ['name', 'values']
        }
      }
    },
    required: ['project', 'template']
  },
  annotations: {
    title: 'Create issue from template',
    readOnlyHint: false,
    destructiveHint: false,
    idempotentHint: false,
    openWorldHint: false
  },
  execute: (ctx) => assistant.run(ctx, (lang) => {
    const args = ctx.arguments || {};
    const project = assistant.requireProject(ctx, args.project);
    const template = overrides(assistant.requireTemplate(project, args.template), args);
    const date = common.localToday(common.resolveTimeZone(null, ctx.currentUser));
    const result = creator.createIssue(project, template, ctx.currentUser, {date: date, lang: lang, assisted: true});
    const issue = creator.describeIssue(result.issue);
    return {
      issue: issue.id,
      summary: issue.summary,
      project: project.key,
      template: template.name,
      warnings: result.warnings
    };
  })
};
