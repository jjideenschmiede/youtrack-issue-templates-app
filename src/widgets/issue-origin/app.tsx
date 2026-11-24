import React, {memo, useEffect, useMemo, useState} from 'react';
import Link from '@jetbrains/ring-ui-built/components/link/link';
import LoaderInline from '@jetbrains/ring-ui-built/components/loader-inline/loader-inline';
import type {HostAPI} from '../../../@types/globals';
import {createApi, loadBaseUrl} from '../common/api';
import {t} from '../common/i18n';
import type {MessageKey} from '../common/i18n';
import {describeSchedule, formatTimestamp} from '../common/format';
import type {IssueOrigin, RunResult} from '../common/types';

interface Props {
  host: HostAPI;
}

const LAST_RUN: Record<RunResult, MessageKey> = {
  created: 'originCreatedOn',
  reopened: 'originReopened',
  skipped: 'originSkipped',
  failed: 'originFailed'
};

function templatesUrl(baseUrl: string, projectKey: string): string {
  return `${baseUrl}/projects/${encodeURIComponent(projectKey)}?widget=issue-templates:Templates`;
}

const Empty: React.FC<{message: MessageKey}> = ({message}) => (
  <div className="empty">
    <span className="empty-face" aria-hidden="true">{'(・_・)'}</span>
    <span>{t(message)}</span>
  </div>
);

const AppComponent: React.FC<Props> = ({host}) => {
  const api = useMemo(() => createApi(host), [host]);
  const [origin, setOrigin] = useState<IssueOrigin | null>(null);
  const [baseUrl, setBaseUrl] = useState('');
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    api.origin().then(setOrigin).catch(() => setFailed(true));
    loadBaseUrl(host).then(setBaseUrl);
  }, [api, host]);

  if (failed) {
    return <div className="origin it-muted">{t('originLoadFailed')}</div>;
  }
  if (!origin) {
    return <div className="origin"><LoaderInline/></div>;
  }
  if (!origin.fromTemplate) {
    return <Empty message="originNone"/>;
  }
  if (!origin.template) {
    return <Empty message="originMissing"/>;
  }

  const recurring = origin.recurring;
  const timeZone = recurring?.schedule.timeZone;
  const name = origin.canUse && baseUrl
    ? <Link href={templatesUrl(baseUrl, origin.project.key)} target="_blank" rel="noopener noreferrer">{origin.template.name}</Link>
    : <strong>{origin.template.name}</strong>;

  return (
    <div className="origin">
      <div className="origin-line">
        <span>{t(recurring ? 'originRecurring' : 'originCreated')} {name}</span>
        {recurring && <span className="it-muted">{describeSchedule(recurring.schedule)}</span>}
      </div>
      {recurring && (
        <div className="origin-line it-muted">
          {recurring.lastRun && recurring.lastResult && (
            <span className={recurring.lastResult === 'failed' ? 'it-error' : undefined}>
              {t(LAST_RUN[recurring.lastResult], {date: formatTimestamp(recurring.lastRun, timeZone)})}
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
