const entities = require('@jetbrains/youtrack-scripting-api/entities');
const fields = require('./fields');
const placeholders = require('./placeholders');
const i18n = require('./i18n');

const ISSUE_ID_PATTERN = /^[A-Za-z][A-Za-z0-9_]*-\d+$/;

function applyTags(issue, tags, warn) {
  (tags || []).forEach((name) => {
    const tag = entities.Tag.findTagByName(name);
    if (tag) {
      issue.tag(tag);
    } else {
      warn('tagUnknown', {tag: name});
    }
  });
}

function fill(issue, project, template, context) {
  issue.description = placeholders.render(template.description || '', context.date, context.lang);
  const warnings = fields.apply(issue, project, template.fields, context);
  applyTags(issue, template.tags, (key, params) => warnings.push(i18n.translate(context.lang, key, params)));
  try {
    issue.setDefaultFieldValues();
  } catch (e) {
    console.warn('issue-templates: cannot set default field values: ' + e.message);
  }
  issue.extensionProperties.issueTemplateId = template.id;
  return warnings;
}

function summaryFor(template, context) {
  return placeholders.render(template.summary, context.date, context.lang);
}

function createIssue(project, template, reporter, context) {
  const issue = new entities.Issue(reporter, project, summaryFor(template, context));
  return {issue: issue, warnings: fill(issue, project, template, context)};
}

function reopenIssue(issue, project, template, author, context) {
  issue.summary = summaryFor(template, context);
  const warnings = fields.apply(issue, project, template.fields, context);
  if (!fields.reopen(issue, project)) {
    throw new Error(i18n.translate(context.lang, 'reopenUnavailable'));
  }
  issue.addComment(i18n.translate(context.lang, 'reopenComment', placeholders.values(context.date, context.lang)), author);
  return {issue: issue, warnings: warnings};
}

function createDraft(project, template, reporter, context) {
  const draft = entities.Issue.createDraft(project, reporter);
  if (!draft) {
    i18n.fail('draftUnavailable');
  }
  draft.summary = summaryFor(template, context);
  return {draft: draft, warnings: fill(draft, project, template, context)};
}

function describeIssue(issue) {
  const id = issue && ISSUE_ID_PATTERN.test(issue.id || '') ? issue.id : null;
  return {id: id, summary: issue ? issue.summary : null};
}

module.exports = {
  createDraft: createDraft,
  createIssue: createIssue,
  describeIssue: describeIssue,
  reopenIssue: reopenIssue
};
