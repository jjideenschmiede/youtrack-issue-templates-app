import React, {memo, useEffect, useMemo, useState} from 'react';
import Button from '@jetbrains/ring-ui-built/components/button/button';
import Banner from '@jetbrains/ring-ui-built/components/banner/banner';
import Checkbox from '@jetbrains/ring-ui-built/components/checkbox/checkbox';
import Input, {Size as InputSize} from '@jetbrains/ring-ui-built/components/input/input';
import LoaderInline from '@jetbrains/ring-ui-built/components/loader-inline/loader-inline';
import type {HostAPI} from '../../../@types/globals';
import {ApiError, createApi} from '../common/api';
import {t} from '../common/i18n';
import type {MessageKey} from '../common/i18n';
import type {IssueSnapshot} from '../common/types';

interface Props {
  host: HostAPI;
}

function message(error: unknown, fallback: MessageKey): string {
  return error instanceof ApiError && error.message ? error.message : t(fallback);
}

const AppComponent: React.FC<Props> = ({host}) => {
  const api = useMemo(() => createApi(host), [host]);
  const [data, setData] = useState<IssueSnapshot | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [name, setName] = useState('');
  const [includeDescription, setIncludeDescription] = useState(true);
  const [includeFields, setIncludeFields] = useState(true);
  const [includeTags, setIncludeTags] = useState(true);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    api.snapshot()
      .then(result => {
        setData(result);
        setName(result.snapshot?.name ?? '');
      })
      .catch(e => setError(message(e, 'loadFailed')));
  }, [api]);

  const close = () => host.closeWidget();

  const save = async () => {
    const snapshot = data?.snapshot;
    if (!snapshot || !name.trim()) {
      return;
    }
    setSaving(true);
    setError(null);
    try {
      const result = await api.saveFromIssue({
        name: name.trim(),
        summary: snapshot.summary,
        description: includeDescription ? snapshot.description : '',
        fields: includeFields ? snapshot.fields : [],
        tags: includeTags ? snapshot.tags : []
      });
      host.alert(t('templateSaved', {name: result.template.name}));
      host.closeWidget();
    } catch (e) {
      setError(message(e, 'saveFailed'));
      setSaving(false);
    }
  };

  if (!data && !error) {
    return <div className="it-centered"><LoaderInline>{t('loading')}</LoaderInline></div>;
  }

  const snapshot = data?.snapshot ?? null;

  return (
    <div className="dialog">
      <div className="dialog-content it-form">
        {error && <Banner mode="error" withIcon inline>{error}</Banner>}
        {data && !data.canManage && <Banner mode="warning" withIcon inline>{t('noManagePermission')}</Banner>}
        {snapshot && data && (
          <>
            <p className="it-muted">{t('saveAsTemplateIntro', {project: data.project.name})}</p>
            <Input
              label={t('name')}
              help={t('nameHint')}
              value={name}
              error={!name.trim() ? t('required', {field: t('name')}) : null}
              onChange={event => setName(event.target.value)}
              size={InputSize.FULL}
            />
            <div className="it-field">
              <span className="it-label">{t('include')}</span>
              <div className="includes">
                <Checkbox label={t('includeDescription')} checked={includeDescription} disabled={!snapshot.description} onChange={event => setIncludeDescription(event.target.checked)}/>
                <Checkbox label={t('includeFields', {count: snapshot.fields.length})} checked={includeFields} disabled={snapshot.fields.length === 0} onChange={event => setIncludeFields(event.target.checked)}/>
                <Checkbox label={t('includeTags', {count: snapshot.tags.length})} checked={includeTags} disabled={snapshot.tags.length === 0} onChange={event => setIncludeTags(event.target.checked)}/>
              </div>
            </div>
          </>
        )}
      </div>
      <div className="dialog-footer it-actions">
        {snapshot && <Button primary onClick={save} loader={saving} disabled={saving || !name.trim()}>{t('save')}</Button>}
        <Button onClick={close} disabled={saving}>{t('cancel')}</Button>
      </div>
    </div>
  );
};

export const App = memo(AppComponent);
