import type {HostAPI} from '../../../@types/globals';
import {lang, t} from './i18n';
import type {CreatedDraft, CreatedIssue, FieldSchema, IssueOrigin, IssueSnapshot, Preview, Revision, Schedule, Template, TemplateField, TemplateList} from './types';

type Result<T> = T & {error?: string};
type Params = {method?: string; body?: unknown; scope?: boolean};

export class ApiError extends Error {}

export const browserTimeZone = (() => {
  try {
    return new Intl.DateTimeFormat().resolvedOptions().timeZone || '';
  } catch {
    return '';
  }
})();

function describeFailure(error: unknown): string {
  const failure = error as {message?: string; status?: number; data?: {error?: string; error_description?: string; error_developer_message?: string}};
  const detail = failure?.data?.error_description || failure?.data?.error_developer_message || failure?.data?.error || failure?.message;
  const status = failure?.status ? ` (HTTP ${failure.status})` : '';
  return detail ? `${t('requestFailed')} ${detail}${status}` : `${t('requestFailed')}${status}`;
}

async function request<T>(host: HostAPI, path: string, params: Params = {}): Promise<T> {
  let response: Result<T>;
  try {
    response = await host.fetchApp<Result<T>>(path, {scope: true, ...params, query: {lang}});
  } catch (e) {
    throw new ApiError(describeFailure(e));
  }
  if (response && response.error) {
    throw new ApiError(response.error);
  }
  return response;
}

function referrerOrigin(): string {
  const ancestors = window.location.ancestorOrigins;
  if (ancestors && ancestors.length > 0) {
    return ancestors[ancestors.length - 1];
  }
  try {
    return document.referrer ? new URL(document.referrer).origin : '';
  } catch {
    return '';
  }
}

export async function loadBaseUrl(host: HostAPI): Promise<string> {
  try {
    const settings = await host.fetchYouTrack<{baseUrl?: string}>('admin/globalSettings/systemSettings', {query: {fields: 'baseUrl'}});
    return settings.baseUrl ? settings.baseUrl.replace(/\/+$/, '') : referrerOrigin();
  } catch {
    return referrerOrigin();
  }
}

export async function loadTags(host: HostAPI): Promise<string[]> {
  try {
    const tags = await host.fetchYouTrack<{name?: string}[]>('tags', {query: {fields: 'id,name', $top: 500}});
    return Array.from(new Set(tags.map(tag => tag.name ?? '').filter(Boolean))).sort((a, b) => a.localeCompare(b));
  } catch {
    return [];
  }
}

interface ProjectFieldSettings {
  canBeEmpty?: boolean;
  field?: {name?: string; localizedName?: string | null; fieldType?: {id?: string} | null};
  defaultValues?: unknown[];
}

export interface RequiredField {
  name: string;
  label: string;
  date?: boolean;
}

export async function loadRequiredFields(host: HostAPI, projectId: string | undefined): Promise<RequiredField[]> {
  if (!projectId) {
    return [];
  }
  try {
    const fields = await host.fetchYouTrack<ProjectFieldSettings[]>(`admin/projects/${projectId}/customFields`, {
      query: {fields: 'canBeEmpty,field(name,localizedName,fieldType(id)),defaultValues(id)', $top: 200}
    });
    return fields
      .filter(entry => entry.canBeEmpty === false && !(entry.defaultValues && entry.defaultValues.length > 0) && entry.field?.name)
      .map(entry => ({
        name: entry.field?.name as string,
        label: entry.field?.localizedName || (entry.field?.name as string),
        date: /^date/.test(entry.field?.fieldType?.id ?? '')
      }));
  } catch {
    return [];
  }
}

export function missingRequired(fields: {name: string; values: string[]}[], required: RequiredField[]): RequiredField[] {
  return required.filter(field => !fields.some(entry => entry.name === field.name && entry.values.length > 0));
}

interface DraftRef {
  id?: string;
  summary?: string | null;
  created?: number | null;
  project?: {shortName?: string} | null;
}

const DRAFT_LOOKUP_DELAYS = [0, 400, 1000];

async function listDrafts(host: HostAPI, projectKey: string): Promise<DraftRef[]> {
  const drafts = await host.fetchYouTrack<DraftRef[]>('users/me/drafts', {
    query: {fields: 'id,summary,created,project(shortName)', $top: -1}
  });
  return drafts
    .filter(draft => draft.id && (!draft.project?.shortName || draft.project.shortName === projectKey))
    .sort((a, b) => (b.created ?? 0) - (a.created ?? 0));
}

export async function findDraft(
  host: HostAPI, projectKey: string, summary: string | null | undefined, since: number
): Promise<{id: string | null; error: string | null}> {
  let error: string | null = null;
  for (const delay of DRAFT_LOOKUP_DELAYS) {
    if (delay > 0) {
      await new Promise(resolve => window.setTimeout(resolve, delay));
    }
    try {
      const drafts = await listDrafts(host, projectKey);
      const match = drafts.find(draft => summary && draft.summary === summary)
        ?? drafts.find(draft => (draft.created ?? 0) >= since);
      if (match?.id) {
        return {id: match.id, error: null};
      }
      error = `${drafts.length} drafts in ${projectKey}, none matches`;
    } catch (e) {
      error = describeFailure(e);
    }
  }
  return {id: null, error};
}

const PENDING_TEMPLATE_KEY = 'openTemplate';
const PENDING_TEMPLATE_TTL = 120000;

export async function rememberTemplate(host: HostAPI, projectKey: string, id: string): Promise<void> {
  try {
    await host.storage.setItem(PENDING_TEMPLATE_KEY, JSON.stringify({project: projectKey, id, at: Date.now()}));
  } catch {
    return;
  }
}

export async function takeRememberedTemplate(host: HostAPI, projectKey: string): Promise<string | null> {
  try {
    const stored = await host.storage.getItem(PENDING_TEMPLATE_KEY);
    if (!stored) {
      return null;
    }
    const pending = JSON.parse(stored) as {project?: string; id?: string; at?: number};
    if (pending.project !== projectKey) {
      return null;
    }
    await host.storage.removeItem(PENDING_TEMPLATE_KEY);
    return pending.id && Date.now() - (pending.at ?? 0) < PENDING_TEMPLATE_TTL ? pending.id : null;
  } catch {
    return null;
  }
}

export function templatesUrl(baseUrl: string, projectKey: string): string {
  return `${baseUrl}/projects/${encodeURIComponent(projectKey)}?widget=issue-templates:Templates`;
}

export function draftUrl(baseUrl: string, projectKey: string, draftId: string): string {
  return `${baseUrl}/newIssue?project=${encodeURIComponent(projectKey)}&draftId=${encodeURIComponent(draftId)}`;
}

export function openUrl(url: string): boolean {
  const opened = window.open(url, '_blank');
  if (opened) {
    opened.opener = null;
    return true;
  }
  try {
    (window.top ?? window).location.href = url;
    return true;
  } catch {
    return false;
  }
}

export function createApi(host: HostAPI) {
  const post = <T>(path: string, body: unknown) => request<T>(host, path, {method: 'POST', body});
  return {
    list: () => request<TemplateList>(host, 'templates/list'),
    fields: () => request<{fields: FieldSchema[]}>(host, 'templates/fields'),
    save: (template: Template) => post<TemplateList>('templates/save', {template}),
    remove: (id: string) => post<TemplateList>('templates/delete', {id}),
    history: (id: string) => post<{revisions: Revision[]}>('templates/history', {id}),
    preview: (schedule: Schedule) => post<Preview>('templates/preview', {schedule}),
    createIssue: (id: string, defaults: TemplateField[] = []) =>
      post<CreatedIssue>('templates/create', {id, defaults, timeZone: browserTimeZone}),
    createDraft: (id: string, defaults: TemplateField[] = []) =>
      post<CreatedDraft>('templates/draft', {id, defaults, timeZone: browserTimeZone}),
    snapshot: () => request<IssueSnapshot>(host, 'issue/snapshot'),
    origin: () => request<IssueOrigin>(host, 'issue/origin'),
    saveFromIssue: (template: Omit<Template, 'id' | 'schedule'>) =>
      post<{template: {id: string; name: string}}>('issue/save', {template})
  };
}

export type Api = ReturnType<typeof createApi>;
