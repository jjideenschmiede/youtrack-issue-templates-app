import React, {memo, useCallback, useEffect, useMemo, useState} from 'react';
import Button from '@jetbrains/ring-ui-built/components/button/button';
import Banner from '@jetbrains/ring-ui-built/components/banner/banner';
import LoaderInline from '@jetbrains/ring-ui-built/components/loader-inline/loader-inline';
import confirm from '@jetbrains/ring-ui-built/components/confirm-service/confirm-service';
import type {HostAPI} from '../../../@types/globals';
import {ApiError, createApi, draftUrl, findDraft, loadBaseUrl, loadRequiredFields, loadTags, missingRequired, openUrl, takeRememberedTemplate} from '../common/api';
import type {RequiredField} from '../common/api';
import {enterModal, exitModal} from '../common/modal';
import {t} from '../common/i18n';
import type {MessageKey} from '../common/i18n';
import type {FieldSchema, Template, TemplateList} from '../common/types';
import {TemplateTable} from './template-table';
import type {RowAction} from './template-table';
import {TemplateEditor} from './template-editor';

interface Props {
  host: HostAPI;
}

type View = {mode: 'list'} | {mode: 'edit'; template: Template};

const EMPTY_TEMPLATE: Template = {id: null, name: '', summary: '', description: '', fields: [], tags: [], schedule: null};
const EMPTY_REQUIRED: RequiredField[] = [];
const projectId = YTApp.entity?.id;

function dateDefaults(template: Template, required: RequiredField[]) {
  return missingRequired(template.fields, required)
    .filter(field => field.date)
    .map(field => ({name: field.name, values: ['0']}));
}

function message(error: unknown, fallback: MessageKey): string {
  return error instanceof ApiError && error.message ? error.message : t(fallback);
}

async function confirmInModal(host: HostAPI, text: string, description: string, confirmLabel: string): Promise<boolean> {
  await enterModal(host);
  try {
    await confirm({text, description, confirmLabel, rejectLabel: t('cancel')});
    return true;
  } catch {
    return false;
  } finally {
    await exitModal(host);
  }
}

const AppComponent: React.FC<Props> = ({host}) => {
  const api = useMemo(() => createApi(host), [host]);
  const [data, setData] = useState<TemplateList | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [view, setView] = useState<View>({mode: 'list'});
  const [busy, setBusy] = useState<{id: string; action: RowAction} | null>(null);
  const [schema, setSchema] = useState<FieldSchema[] | null>(null);
  const [required, setRequired] = useState<RequiredField[] | null>(null);
  const [tags, setTags] = useState<string[]>([]);
  const [baseUrl, setBaseUrl] = useState('');
  const [created, setCreated] = useState<Record<string, string>>({});

  const load = useCallback(async () => {
    setLoadError(null);
    try {
      setData(await api.list());
    } catch (e) {
      setLoadError(message(e, 'loadFailed'));
    }
  }, [api]);

  const loadSchema = useCallback(async (requiredFields: RequiredField[]) => {
    try {
      const [fields, available] = await Promise.all([api.fields(), loadTags(host)]);
      setSchema(fields.fields.map(field => ({...field, required: requiredFields.some(entry => entry.name === field.name)})));
      setTags(available);
    } catch (e) {
      host.alert(message(e, 'loadFailed'));
      setSchema([]);
    }
  }, [api, host]);

  useEffect(() => {
    load();
    loadBaseUrl(host).then(setBaseUrl);
    loadRequiredFields(host, projectId).then(setRequired);
  }, [host, load]);

  const requiredFields = required ?? EMPTY_REQUIRED;
  const canManage = data?.canManage ?? false;
  useEffect(() => {
    if (canManage && required) {
      loadSchema(required);
    }
  }, [canManage, loadSchema, required]);

  const openEditor = useCallback((template: Template) => {
    setView({mode: 'edit', template});
  }, []);

  const projectKey = data?.project.key;
  useEffect(() => {
    if (!projectKey || !canManage) {
      return;
    }
    takeRememberedTemplate(host, projectKey).then(id => {
      const template = id ? data?.templates.find(entry => entry.id === id) : null;
      if (template) {
        openEditor(template);
      }
    });
  }, [host, projectKey, canManage, data, openEditor]);

  const save = useCallback(async (template: Template) => {
    const result = await api.save(template);
    setData(result);
    setView({mode: 'list'});
    host.alert(t('saved', {name: template.name}));
  }, [api, host]);

  const toggleSchedule = useCallback(async (template: Template) => {
    if (!template.schedule) {
      return;
    }
    const enabled = !template.schedule.enabled;
    setBusy({id: template.id as string, action: 'toggle'});
    try {
      setData(await api.save({...template, schedule: {...template.schedule, enabled}}));
      host.alert(t(enabled ? 'scheduleResumed' : 'schedulePaused', {name: template.name}));
    } catch (e) {
      host.alert(message(e, 'saveFailed'));
    } finally {
      setBusy(null);
    }
  }, [api, host]);

  const remove = useCallback(async (template: Template) => {
    if (!await confirmInModal(host, t('deleteTitle', {name: template.name}), t('deleteDescription'), t('delete'))) {
      return;
    }
    setBusy({id: template.id as string, action: 'delete'});
    try {
      setData(await api.remove(template.id as string));
      host.alert(t('deleted'));
    } catch (e) {
      host.alert(message(e, 'deleteFailed'));
    } finally {
      setBusy(null);
    }
  }, [api, host]);

  const openDraft = useCallback(async (template: Template, notice?: string) => {
    setBusy({id: template.id as string, action: 'draft'});
    try {
      const started = Date.now() - 60000;
      const result = await api.createDraft(template.id as string, dateDefaults(template, requiredFields));
      const warnings = result.warnings.length > 0 ? t('createdWithWarnings', {warnings: result.warnings.join(' ')}) : '';
      if (notice || warnings) {
        host.alert([notice, warnings].filter(Boolean).join(' '));
      }
      const lookup = result.draftId || !data
        ? {id: result.draftId, error: null}
        : await findDraft(host, data.project.key, result.summary, started);
      if (lookup.id && baseUrl && data) {
        openUrl(draftUrl(baseUrl, data.project.key, lookup.id));
      } else {
        host.alert(lookup.error ? `${t('draftNoId')} (${lookup.error})` : t('draftNoId'));
      }
    } catch (e) {
      host.alert(message(e, 'draftFailed'));
    } finally {
      setBusy(null);
    }
  }, [api, baseUrl, data, host, requiredFields]);

  const createIssue = useCallback(async (template: Template) => {
    const missing = missingRequired(template.fields, requiredFields).filter(field => !field.date);
    if (missing.length > 0) {
      await openDraft(template, t('requiredMissingDraft', {fields: missing.map(field => field.label).join(', ')}));
      return;
    }
    setBusy({id: template.id as string, action: 'create'});
    try {
      const result = await api.createIssue(template.id as string, dateDefaults(template, requiredFields));
      const text = result.issue.id
        ? t('issueCreated', {id: result.issue.id})
        : t('issueCreatedNoId', {summary: result.issue.summary ?? template.summary});
      host.alert(result.warnings.length > 0 ? `${text} ${t('createdWithWarnings', {warnings: result.warnings.join(' ')})}` : text);
      const issueId = result.issue.id;
      if (issueId) {
        setCreated(previous => ({...previous, [template.id as string]: issueId}));
      }
    } catch (e) {
      host.alert(message(e, 'createFailed'));
    } finally {
      setBusy(null);
    }
  }, [api, host, openDraft, requiredFields]);

  if (loadError) {
    return (
      <div className="page">
        <Banner mode="error" withIcon inline>{loadError}</Banner>
        <div className="it-actions">
          <Button onClick={load}>{t('retry')}</Button>
        </div>
      </div>
    );
  }

  if (!data) {
    return <div className="it-centered"><LoaderInline>{t('loading')}</LoaderInline></div>;
  }

  if (view.mode === 'edit') {
    return (
      <div className="page">
        <TemplateEditor
          api={api}
          host={host}
          baseUrl={baseUrl}
          template={view.template}
          schema={schema}
          tags={tags}
          defaultTimeZone={data.timeZone}
          onSave={save}
          onCancel={() => setView({mode: 'list'})}
        />
      </div>
    );
  }

  const handleAction = (template: Template, action: RowAction) => {
    if (action === 'create') {
      createIssue(template);
    } else if (action === 'draft') {
      openDraft(template);
    } else if (action === 'edit') {
      openEditor(template);
    } else if (action === 'toggle') {
      toggleSchedule(template);
    } else if (action === 'duplicate') {
      openEditor({...template, id: null, name: t('copyName', {name: template.name}), schedule: null});
    } else {
      remove(template);
    }
  };

  return (
    <div className="page">
      <div className="toolbar">
        <p className="it-muted intro">{t('intro')}</p>
        {data.canManage && <Button primary onClick={() => openEditor(EMPTY_TEMPLATE)}>{t('newTemplate')}</Button>}
      </div>

      {data.anchorMissing && <Banner mode="warning" withIcon inline>{t('anchorMissing')}</Banner>}

      {data.templates.length === 0
        ? (
          <div className="empty">
            <h3>{t('emptyTitle')}</h3>
            <p className="it-muted">{data.canManage ? t('emptyManage') : t('emptyUse')}</p>
          </div>
        )
        : (
          <TemplateTable
            templates={data.templates}
            canManage={data.canManage}
            busy={busy}
            baseUrl={baseUrl}
            createdIssues={created}
            onAction={handleAction}
          />
        )}
    </div>
  );
};

export const App = memo(AppComponent);
