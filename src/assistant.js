const entities = require('@jetbrains/youtrack-scripting-api/entities');
const common = require('./common');
const i18n = require('./i18n');

function language(ctx) {
  return i18n.normalizeLanguage(ctx.currentUser && ctx.currentUser.language);
}

function run(ctx, action) {
  const lang = language(ctx);
  try {
    return action(lang);
  } catch (e) {
    throw new Error(i18n.errorMessage(lang, e));
  }
}

function findProject(value) {
  const text = String(value || '').trim();
  if (!text) {
    return null;
  }
  try {
    return entities.Project.findByKey(text) || entities.Project.findByKey(text.toUpperCase()) || entities.Project.findByName(text);
  } catch {
    return null;
  }
}

function requireProject(ctx, value) {
  const project = findProject(value);
  if (!project) {
    i18n.fail('projectNotFound', {project: String(value || '')});
  }
  try {
    common.requireUse(ctx.currentUser, project);
  } catch {
    i18n.fail('projectNotFound', {project: String(value || '')});
  }
  return project;
}

function requireManageProject(ctx, value) {
  const project = requireProject(ctx, value);
  common.requireManage(ctx.currentUser, project);
  return project;
}

function requireTemplate(project, value) {
  const text = String(value || '').trim();
  const templates = common.readTemplates(project);
  const wanted = text.toLowerCase();
  const template = templates.find((entry) => entry.id === text) ||
    templates.find((entry) => entry.name.toLowerCase() === wanted);
  if (!template) {
    i18n.fail('templateNameNotFound', {template: text, project: project.key});
  }
  return template;
}

function describeSchedule(template) {
  const current = template.schedule;
  if (!current || !current.enabled) {
    return null;
  }
  return {
    frequency: current.frequency,
    interval: current.interval,
    time: current.time,
    timeZone: current.timeZone || null,
    nextIssue: current.nextDate || null
  };
}

function describeTemplate(template) {
  return {
    id: template.id,
    name: template.name,
    summary: template.summary,
    tags: template.tags || [],
    aiAssisted: template.updatedAssisted === true,
    recurring: describeSchedule(template)
  };
}

module.exports = {
  describeTemplate: describeTemplate,
  language: language,
  requireManageProject: requireManageProject,
  requireProject: requireProject,
  requireTemplate: requireTemplate,
  run: run
};
