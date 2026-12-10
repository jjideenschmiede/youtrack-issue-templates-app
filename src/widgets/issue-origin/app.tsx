import React, {memo, useCallback, useEffect, useMemo, useRef, useState} from 'react';
import Link from '@jetbrains/ring-ui-built/components/link/link';
import LoaderInline from '@jetbrains/ring-ui-built/components/loader-inline/loader-inline';
import type {HostAPI} from '../../../@types/globals';
import {createApi, loadBaseUrl, openUrl, rememberTemplate, templatesUrl} from '../common/api';
import {t} from '../common/i18n';
import {AiBadge} from '../common/ai-badge';
import type {MessageKey} from '../common/i18n';
import {describeSchedule, formatTimestamp} from '../common/format';
import type {IssueOrigin} from '../common/types';

interface Props {
  host: HostAPI;
  updates: EventTarget;
}

const REFRESH_DELAY = 800;

const Empty: React.FC<{message: MessageKey}> = ({message}) => (
  <div className="empty">
    <span className="empty-face" aria-hidden="true">{'(・_・)'}</span>
    <span>{t(message)}</span>
  </div>
);

const AppComponent: React.FC<Props> = ({host, updates}) => {
  const api = useMemo(() => createApi(host), [host]);
  const [origin, setOrigin] = useState<IssueOrigin | null>(null);
  const [baseUrl, setBaseUrl] = useState('');
  const [failed, setFailed] = useState(false);
  const loading = useRef(false);

  const load = useCallback(async () => {
    if (loading.current) {
      return;
    }
    loading.current = true;
    try {
      setOrigin(await api.origin());
      setFailed(false);
    } catch {
      setFailed(true);
    } finally {
      loading.current = false;
    }
  }, [api]);

  useEffect(() => {
    load();
  }, [load]);

  useEffect(() => {
    let timer: number | undefined;
    const refresh = () => {
      window.clearTimeout(timer);
      timer = window.setTimeout(load, REFRESH_DELAY);
    };
    updates.addEventListener('update', refresh);
    return () => {
      window.clearTimeout(timer);
      updates.removeEventListener('update', refresh);
    };
  }, [load, updates]);

  const linkable = !!origin?.template && origin.canUse;
  useEffect(() => {
    if (linkable && !baseUrl) {
      loadBaseUrl(host).then(setBaseUrl);
    }
  }, [host, linkable, baseUrl]);

  if (!origin) {
    return failed
      ? <div className="origin it-muted">{t('originLoadFailed')}</div>
      : <div className="origin"><LoaderInline/></div>;
  }
  if (!origin.fromTemplate) {
    return <Empty message="originNone"/>;
  }
  const template = origin.template;
  if (!template) {
    return <Empty message="originMissing"/>;
  }

  const url = templatesUrl(baseUrl, origin.project.key);
  const openTemplate = async (event: React.MouseEvent) => {
    event.preventDefault();
    await rememberTemplate(host, origin.project.key, template.id);
    openUrl(url);
  };

  const recurring = origin.recurring;
  const timeZone = recurring?.schedule.timeZone;
  const name = linkable && baseUrl
    ? <Link href={url} onClick={openTemplate}>{template.name}</Link>
    : <strong>{template.name}</strong>;

  return (
    <div className="origin">
      <div className="origin-line">
        <span>{t(recurring ? 'originRecurring' : 'originCreated')} {name}</span>
        {origin.assisted && <AiBadge/>}
        {recurring && <span className="it-muted">{describeSchedule(recurring.schedule)}</span>}
      </div>
      {recurring && (
        <div className="origin-line it-muted">
          {recurring.opened && (
            <span>
              {t(recurring.openedResult === 'created' ? 'originCreatedOn' : 'originReopened', {date: formatTimestamp(recurring.opened, timeZone)})}
            </span>
          )}
          {recurring.lastRun && recurring.lastResult && (
            <span className={recurring.lastResult === 'failed' ? 'it-error' : undefined}>
              {t(recurring.lastResult === 'failed' ? 'originFailed' : 'originSkipped', {date: formatTimestamp(recurring.lastRun, timeZone)})}
            </span>
          )}
          <span>
            {recurring.active && recurring.nextRun
              ? t('originNext', {date: formatTimestamp(recurring.nextRun, timeZone)})
              : t('originPaused')}
          </span>
        </div>
      )}
    </div>
  );
};

export const App = memo(AppComponent);
