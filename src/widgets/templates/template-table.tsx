import React from 'react';
import Button from '@jetbrains/ring-ui-built/components/button/button';
import Link from '@jetbrains/ring-ui-built/components/link/link';
import Tag from '@jetbrains/ring-ui-built/components/tag/tag';
import Tooltip from '@jetbrains/ring-ui-built/components/tooltip/tooltip';
import updateIcon from '@jetbrains/icons/update';
import pencilIcon from '@jetbrains/icons/pencil';
import trashIcon from '@jetbrains/icons/trash';
import copyIcon from '@jetbrains/icons/copy';
import pauseIcon from '@jetbrains/icons/pause';
import playIcon from '@jetbrains/icons/play';
import {t} from '../common/i18n';
import {AiBadge} from '../common/ai-badge';
import {describeSchedule, formatTimestamp} from '../common/format';
import type {Schedule, Template} from '../common/types';

export type RowAction = 'create' | 'draft' | 'edit' | 'toggle' | 'duplicate' | 'delete';

interface Props {
  templates: Template[];
  canManage: boolean;
  busy: {id: string; action: RowAction} | null;
  baseUrl: string;
  createdIssues: Record<string, string>;
  onAction: (template: Template, action: RowAction) => void;
}

const IssueLink: React.FC<{id: string; baseUrl: string}> = ({id, baseUrl}) => (
  baseUrl ? <Link href={`${baseUrl}/issue/${id}`} target="_blank" rel="noopener noreferrer">{id}</Link> : <span>{id}</span>
);

const LastRun: React.FC<{schedule: Schedule | null; created: string | undefined; baseUrl: string}> = ({schedule, created, baseUrl}) => {
  if (created) {
    return <IssueLink id={created} baseUrl={baseUrl}/>;
  }
  if (!schedule || !schedule.lastRun || !schedule.lastResult) {
    return <span className="it-muted">–</span>;
  }
  const date = formatTimestamp(schedule.lastRun, schedule.timeZone);
  if (schedule.lastResult === 'failed') {
    return <Tooltip title={schedule.lastMessage ?? ''}><span className="it-error">{t('lastFailedShort', {date})}</span></Tooltip>;
  }
  if (schedule.lastResult === 'skipped') {
    return <Tooltip title={t('lastSkipped', {date})}><span className="it-muted">{t('skippedShort')}</span></Tooltip>;
  }
  return schedule.lastIssue ? <IssueLink id={schedule.lastIssue} baseUrl={baseUrl}/> : <span>{date}</span>;
};

export const TemplateTable: React.FC<Props> = ({templates, canManage, busy, baseUrl, createdIssues, onAction}) => (
  <div className="table-scroll">
    <table className="table">
      <thead>
        <tr>
          <th>{t('name')}</th>
          <th className="col-summary">{t('summary')}</th>
          <th className="col-schedule">{t('scheduleColumn')}</th>
          <th className="col-next">{t('nextColumn')}</th>
          <th className="col-last">{t('lastColumn')}</th>
          <th aria-label={t('actions')}/>
        </tr>
      </thead>
      <tbody>
        {templates.map(template => {
        const id = template.id as string;
        const schedule = template.schedule;
        const rowBusy = busy?.id === id ? busy.action : null;
        const disabled = busy !== null;
        return (
          <tr key={id} onDoubleClick={() => canManage && onAction(template, 'edit')}>
            <td className="table-name">
              <span className="table-name-inner">
                <span className="it-ellipsis">{template.name}</span>
                {schedule && (
                  <Tag readOnly rgTagIcon={updateIcon}>{schedule.enabled ? t('recurringLabel') : t('paused')}</Tag>
                )}
                {(template.createdAssisted || template.updatedAssisted) && <AiBadge/>}
              </span>
            </td>
            <td className="table-summary col-summary it-muted"><span className="it-ellipsis">{template.summary}</span></td>
            <td className="col-schedule">{schedule ? describeSchedule(schedule) : <span className="it-muted">–</span>}</td>
            <td className="col-next">
              {schedule && schedule.enabled && schedule.nextRun
                ? formatTimestamp(schedule.nextRun, schedule.timeZone)
                : <span className="it-muted">–</span>}
            </td>
            <td className="col-last"><LastRun schedule={schedule} created={createdIssues[id]} baseUrl={baseUrl}/></td>
            <td className="table-actions">
              <span className="table-actions-inner">
                <Button inline className="action-create" disabled={disabled} loader={rowBusy === 'create'} onClick={() => onAction(template, 'create')}>{t('createIssue')}</Button>
                <Button inline className="action-draft" disabled={disabled} loader={rowBusy === 'draft'} onClick={() => onAction(template, 'draft')}>{t('openInForm')}</Button>
                {canManage && (
                  <span className="table-icons">
                    <Button inline icon={pencilIcon} title={t('edit')} aria-label={t('edit')} disabled={disabled} onClick={() => onAction(template, 'edit')}/>
                    {schedule ? (
                      <Button
                        inline
                        icon={schedule.enabled ? pauseIcon : playIcon}
                        title={schedule.enabled ? t('pauseSchedule') : t('resumeSchedule')}
                        aria-label={schedule.enabled ? t('pauseSchedule') : t('resumeSchedule')}
                        disabled={disabled}
                        loader={rowBusy === 'toggle'}
                        onClick={() => onAction(template, 'toggle')}
                      />
                    ) : (
                      <span className="table-icon-placeholder" aria-hidden="true">
                        <Button inline icon={playIcon} disabled tabIndex={-1}/>
                      </span>
                    )}
                    <Button inline icon={copyIcon} title={t('duplicate')} aria-label={t('duplicate')} disabled={disabled} onClick={() => onAction(template, 'duplicate')}/>
                    <Button inline icon={trashIcon} title={t('delete')} aria-label={t('delete')} disabled={disabled} loader={rowBusy === 'delete'} onClick={() => onAction(template, 'delete')}/>
                  </span>
                )}
              </span>
            </td>
          </tr>
        );
      })}
      </tbody>
    </table>
  </div>
);
