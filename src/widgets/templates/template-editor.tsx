import React, {useMemo, useRef, useState} from 'react';
import Button from '@jetbrains/ring-ui-built/components/button/button';
import Banner from '@jetbrains/ring-ui-built/components/banner/banner';
import Input, {Size as InputSize} from '@jetbrains/ring-ui-built/components/input/input';
import Select from '@jetbrains/ring-ui-built/components/select/select';
import Tag from '@jetbrains/ring-ui-built/components/tag/tag';
import Toggle from '@jetbrains/ring-ui-built/components/toggle/toggle';
import Tooltip from '@jetbrains/ring-ui-built/components/tooltip/tooltip';
import DropdownMenu from '@jetbrains/ring-ui-built/components/dropdown-menu/dropdown-menu';
import bracesIcon from '@jetbrains/icons/curly-brackets-20px';
import Icon from '@jetbrains/ring-ui-built/components/icon/icon';
import Link from '@jetbrains/ring-ui-built/components/link/link';
import tagIcon from '@jetbrains/icons/tag-20px';
import historyIcon from '@jetbrains/icons/time-20px';
import chevronDownIcon from '@jetbrains/icons/chevron-12px-down';
import chevronRightIcon from '@jetbrains/icons/chevron-12px-right';
import type {HostAPI} from '../../../@types/globals';
import type {Api} from '../common/api';
import {ApiError, browserTimeZone, missingRequired} from '../common/api';
import {t} from '../common/i18n';
import {formatDateKey, formatDateTime, toDateKey} from '../common/format';
import {renderPlaceholders} from '../common/placeholders';
import type {MessageKey} from '../common/i18n';
import type {FieldSchema, Revision, Schedule, Template} from '../common/types';
import {FieldSidebar} from './field-sidebar';
import {ScheduleEditor} from './schedule-editor';
import {HistoryDialog} from './history-dialog';
import {AiBadge} from '../common/ai-badge';
import {MarkdownView} from './markdown-view';

interface Props {
  api: Api;
  host: HostAPI;
  baseUrl: string;
  template: Template;
  schema: FieldSchema[] | null;
  tags: string[];
  defaultTimeZone: string;
  onSave: (template: Template) => Promise<void>;
  onCancel: () => void;
}

interface TagItem {
  key: string;
  label: string;
}

const PLACEHOLDERS: {value: string; label: MessageKey}[] = [
  {value: '{date}', label: 'phDate'},
  {value: '{day}', label: 'phDay'},
  {value: '{month}', label: 'phMonth'},
  {value: '{monthName}', label: 'phMonthName'},
  {value: '{year}', label: 'phYear'},
  {value: '{week}', label: 'phWeek'},
  {value: '{prevMonth}', label: 'phPrevMonth'},
  {value: '{prevMonthName}', label: 'phPrevMonthName'},
  {value: '{prevMonthYear}', label: 'phPrevMonthYear'}
];

type TextTarget = 'summary' | 'description';

function defaultSchedule(timeZone: string): Schedule {
  const today = new Date();
  return {
    enabled: true,
    frequency: 'monthly',
    interval: 1,
    weekdays: [1],
    monthDay: 1,
    month: today.getMonth() + 1,
    time: '08:00',
    startDate: toDateKey(today),
    endDate: null,
    skipIfOpen: false,
    reuseIssue: false,
    timeZone
  };
}

const Section: React.FC<{title: string; hint?: string; defaultOpen?: boolean; keepMounted?: boolean; children: React.ReactNode}> = ({
  title, hint, defaultOpen = true, keepMounted = false, children
}) => {
  const [open, setOpen] = useState(defaultOpen);
  return (
    <section className="editor-section">
      <button type="button" className="editor-section-header" aria-expanded={open} onClick={() => setOpen(!open)}>
        <Icon glyph={open ? chevronDownIcon : chevronRightIcon} className="editor-section-chevron"/>
        <span>{title}</span>
      </button>
      {hint && <p className="editor-section-hint it-muted">{hint}</p>}
      {(open || keepMounted) && <div className="editor-section-body" hidden={!open}>{children}</div>}
    </section>
  );
};

const Author: React.FC<{label: string; login?: string; name?: string | null; at?: number; assisted?: boolean; baseUrl: string}> = ({label, login, name, at, assisted, baseUrl}) => {
  if (!login || !at) {
    return null;
  }
  return (
    <span>
      {label}{' '}
      {baseUrl
        ? <Link href={`${baseUrl}/users/${encodeURIComponent(login)}`} target="_blank" rel="noopener noreferrer">{name ?? login}</Link>
        : name ?? login}
      {' '}{formatDateTime(at)}
      {assisted && <>{' '}<AiBadge/></>}
    </span>
  );
};

export const TemplateEditor: React.FC<Props> = ({api, host, baseUrl, template, schema, tags, defaultTimeZone, onSave, onCancel}) => {
  const [draft, setDraft] = useState<Template>(template);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [showErrors, setShowErrors] = useState(false);
  const [nextDate, setNextDate] = useState<string | null>(null);
  const [showHistory, setShowHistory] = useState(false);
  const summaryRef = useRef<HTMLInputElement | null>(null);
  const descriptionRef = useRef<HTMLTextAreaElement | null>(null);
  const lastTarget = useRef<TextTarget>('summary');
  const removedSchedule = useRef<Schedule | null>(null);
  const timeZone = browserTimeZone || defaultTimeZone;

  const update = (patch: Partial<Template>) => setDraft(previous => ({...previous, ...patch}));
  const tagItems = useMemo(
    () => Array.from(new Set([...tags, ...draft.tags])).map(tag => ({key: tag, label: tag})),
    [tags, draft.tags]
  );
  const previewDate = draft.schedule?.enabled && nextDate ? nextDate : toDateKey(new Date());

  const toggleSchedule = (scheduled: boolean) => {
    if (scheduled) {
      update({schedule: removedSchedule.current ?? defaultSchedule(timeZone)});
    } else {
      removedSchedule.current = draft.schedule;
      update({schedule: null});
    }
  };

  const restore = (revision: Revision) => {
    update({summary: revision.summary, description: revision.description});
    setShowHistory(false);
    host.alert(t('versionRestored'));
  };

  const insertPlaceholder = (placeholder: string) => {
    const target = lastTarget.current;
    const element = target === 'summary' ? summaryRef.current : descriptionRef.current;
    const text = draft[target];
    const start = element?.selectionStart ?? text.length;
    const end = element?.selectionEnd ?? text.length;
    update({[target]: text.slice(0, start) + placeholder + text.slice(end)});
    window.requestAnimationFrame(() => {
      element?.focus();
      element?.setSelectionRange(start + placeholder.length, start + placeholder.length);
    });
  };

  const placeholderItems = PLACEHOLDERS.map(entry => ({
      key: entry.value,
      label: t(entry.label),
      description: `${entry.value} · ${renderPlaceholders(entry.value, previewDate)}`
  }));

  const submit = async () => {
    setShowErrors(true);
    if (!draft.name.trim() || !draft.summary.trim()) {
      return;
    }
    const fields = [...draft.fields];
    (schema ?? [])
      .filter(field => field.required && field.kind === 'date' && !fields.some(entry => entry.name === field.name && entry.values.length > 0))
      .forEach(field => fields.push({name: field.name, values: ['0']}));
    const required = (schema ?? []).filter(field => field.required).map(field => ({name: field.name, label: field.label}));
    const missing = missingRequired(fields, required);
    if (draft.schedule?.enabled && missing.length > 0) {
      setError(t('requiredMissingSchedule', {fields: missing.map(field => field.label).join(', ')}));
      return;
    }
    setSaving(true);
    setError(null);
    try {
      const schedule = draft.schedule ? {...draft.schedule, timeZone: draft.schedule.timeZone || timeZone} : null;
      await onSave({...draft, fields, schedule});
    } catch (e) {
      setError(e instanceof ApiError && e.message ? e.message : t('saveFailed'));
      setSaving(false);
    }
  };

  return (
    <div className="editor">
      <div className="editor-main">
        {error && <Banner mode="error" withIcon inline>{error}</Banner>}

        {template.id && (
          <div className="editor-meta">
            <Author label={t('createdBy')} login={template.createdBy} name={template.createdByName} at={template.created} assisted={template.createdAssisted} baseUrl={baseUrl}/>
            <Author label={t('updatedBy')} login={template.updatedBy} name={template.updatedByName} at={template.updated} assisted={template.updatedAssisted} baseUrl={baseUrl}/>
          </div>
        )}

        <div className="editor-summary-row">
          <Input
            borderless
            className="editor-summary"
            inputRef={summaryRef}
            onFocus={() => {
              lastTarget.current = 'summary';
            }}
            placeholder={t('summaryPlaceholder')}
            aria-label={t('summary')}
            value={draft.summary}
            error={showErrors && !draft.summary.trim() ? t('required', {field: t('summary')}) : null}
            onChange={event => update({summary: event.target.value})}
            size={InputSize.FULL}
          />
          <DropdownMenu
            data={placeholderItems}
            onSelect={item => typeof item.key === 'string' && item.key.startsWith('{') && insertPlaceholder(item.key)}
            menuProps={{className: 'placeholder-menu'}}
            anchor={({active}) => (
              <Tooltip title={t('placeholdersTitle')}>
                <button type="button" className={`editor-icon-button${active ? ' editor-icon-button-active' : ''}`} aria-label={t('placeholdersTitle')}>
                  <Icon glyph={bracesIcon}/>
                </button>
              </Tooltip>
            )}
          />
          <Select<TagItem>
            type={Select.Type.CUSTOM}
            multiple
            filter
            data={tagItems}
            selected={draft.tags.map(tag => ({key: tag, label: tag}))}
            onChange={selected => update({tags: selected.map(item => item.key)})}
            customAnchor={({wrapperProps, buttonProps, popup}) => (
              <span {...wrapperProps}>
                <Tooltip title={t('addTag')}>
                  <button {...buttonProps} type="button" className="editor-icon-button" aria-label={t('addTag')}>
                    <Icon glyph={tagIcon}/>
                  </button>
                </Tooltip>
                {popup}
              </span>
            )}
          />
          {template.id && (
            <Tooltip title={t('versionHistory')}>
              <button type="button" className="editor-icon-button" aria-label={t('versionHistory')} onClick={() => setShowHistory(true)}>
                <Icon glyph={historyIcon}/>
              </button>
            </Tooltip>
          )}
        </div>

        {draft.tags.length > 0 && (
          <div className="editor-tags">
            {draft.tags.map(tag => (
              <Tag key={tag} onRemove={() => update({tags: draft.tags.filter(entry => entry !== tag)})}>{tag}</Tag>
            ))}
          </div>
        )}

        <Input
          multiline
          placeholder={t('descriptionPlaceholder')}
          aria-label={t('description')}
          inputClassName="editor-description"
          inputRef={descriptionRef}
          onFocus={() => {
            lastTarget.current = 'description';
          }}
          value={draft.description}
          onChange={event => update({description: event.target.value})}
          size={InputSize.FULL}
        />

        <Section title={t('scheduleSection')} hint={t('recurringHint')} defaultOpen={!!template.schedule} keepMounted>
          <Toggle checked={!!draft.schedule} onChange={event => toggleSchedule(event.target.checked)}>
            {t('recurring')}
          </Toggle>
          {draft.schedule && (
            <ScheduleEditor api={api} schedule={draft.schedule} onChange={schedule => update({schedule})} onNextDate={setNextDate}/>
          )}
        </Section>

        <Section title={t('previewSection')} hint={t('previewHint')} defaultOpen={false}>
          <div className="editor-preview">
            <div className="editor-preview-summary">{renderPlaceholders(draft.summary, previewDate) || t('summaryPlaceholder')}</div>
            {draft.tags.length > 0 && (
              <div className="editor-tags">
                {draft.tags.map(tag => <Tag key={tag} readOnly>{tag}</Tag>)}
              </div>
            )}
            {draft.description.trim() && (
              <MarkdownView text={renderPlaceholders(draft.description, previewDate)}/>
            )}
            <div className="it-muted it-small editor-preview-meta">
              {t('previewDate', {date: formatDateKey(previewDate)})}
            </div>
          </div>
        </Section>

        <div className="it-actions editor-actions">
          <Button primary onClick={submit} loader={saving} disabled={saving}>{template.id ? t('save') : t('createTemplate')}</Button>
          <Button onClick={onCancel} disabled={saving}>{t('cancel')}</Button>
        </div>
      </div>

      <FieldSidebar
        name={draft.name}
        nameError={showErrors && !draft.name.trim() ? t('required', {field: t('name')}) : null}
        onNameChange={name => update({name})}
        schema={schema}
        fields={draft.fields}
        onFieldsChange={fields => update({fields})}
      />

      {showHistory && template.id && (
        <HistoryDialog api={api} templateId={template.id} onRestore={restore} onClose={() => setShowHistory(false)}/>
      )}
    </div>
  );
};
