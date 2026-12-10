const entities = require('@jetbrains/youtrack-scripting-api/entities');
const assistant = require('./assistant');
const common = require('./common');
const fields = require('./fields');
const i18n = require('./i18n');

function pick(value, fallback) {
  return value === undefined || value === null ? fallback : value;
}

function tagWarnings(tags, lang) {
  return tags
    .filter((name) => typeof name === 'string' && name.trim() && !entities.Tag.findTagByName(name.trim()))
    .map((name) => i18n.translate(lang, 'tagUnknown', {tag: name}));
}

exports.aiTool = {
  name: 'save',
  description: 'Creates an issue template in a YouTrack project or changes an existing one in the Issue Templates app. ' +
    'Pass template to change an existing template; values you leave out stay as they are. Without template, a new one is created ' +
    'and name and summary are required. The summary and the description can contain the placeholders {date}, {day}, {month}, ' +
    '{monthName}, {year}, {week}, {prevMonth}, {prevMonthName} and {prevMonthYear}. Recurring schedules cannot be set with this tool, ' +
    'an existing schedule is kept. Unknown fields, field values or tags are rejected. Requires the permission to update the project. Only save templates the user explicitly asked for.',
  inputSchema: {
    type: 'object',
    properties: {
      project: {type: 'string', description: 'The short name (key) or the name of the project, e.g. DEMO.'},
      template: {type: 'string', description: 'The name or the ID of an existing template to change. Leave out to create a new template.'},
      name: {type: 'string', description: 'The name of the template in the list of templates. Must be unique in the project.'},
      summary: {type: 'string', description: 'The summary of the issues that are created from the template.'},
      description: {type: 'string', description: 'The Markdown description of the issues.'},
      tags: {type: 'array', description: 'The names of the tags of the issues. Replaces all tags of the template.', items: {type: 'string'}},
      fields: {
        type: 'array',
        description: 'The field values of the issues. Replaces all field values of the template.',
        items: {
          type: 'object',
          properties: {
            name: {type: 'string', description: 'The name of the custom field, e.g. Assignee or Priority.'},
            values: {
              type: 'array',
              description: 'The values: names of field values, logins of users, periods such as 2h 30m, ' +
                'and for date fields the number of days after the creation day, e.g. 0 for the creation day.',
              items: {type: 'string'}
            }
          },
          required: ['name', 'values']
        }
      }
    },
    required: ['project']
  },
  annotations: {
    title: 'Save issue template',
    readOnlyHint: false,
    destructiveHint: false,
    idempotentHint: false,
    openWorldHint: false
  },
  execute: (ctx) => assistant.run(ctx, (lang) => {
    const args = ctx.arguments || {};
    const project = assistant.requireManageProject(ctx, args.project);
    const previous = args.template ? assistant.requireTemplate(project, args.template) : null;
    const current = previous || {};
    const input = {
      id: previous ? previous.id : null,
      name: pick(args.name, current.name),
      summary: pick(args.summary, current.summary),
      description: pick(args.description, current.description),
      fields: pick(args.fields, current.fields),
      tags: pick(args.tags, current.tags)
    };
    const problems = (args.fields ? fields.validate(project, common.cleanFields(args.fields), lang) : [])
      .concat(Array.isArray(args.tags) ? tagWarnings(args.tags, lang) : []);
    if (problems.length > 0) {
      throw new Error(problems.join(' '));
    }
    const saved = common.saveTemplate(project, ctx.currentUser, input, true, true);
    return Object.assign(assistant.describeTemplate(saved), {
      project: project.key,
      created: !previous,
      fields: saved.fields
    });
  })
};
