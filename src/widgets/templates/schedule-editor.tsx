import React, {useEffect, useMemo, useState} from 'react';
import Button from '@jetbrains/ring-ui-built/components/button/button';
import ButtonGroup from '@jetbrains/ring-ui-built/components/button-group/button-group';
import Input, {Size as InputSize} from '@jetbrains/ring-ui-built/components/input/input';
import Select from '@jetbrains/ring-ui-built/components/select/select';
import Checkbox from '@jetbrains/ring-ui-built/components/checkbox/checkbox';
import DatePicker from '@jetbrains/ring-ui-built/components/date-picker/date-picker';
import LoaderInline from '@jetbrains/ring-ui-built/components/loader-inline/loader-inline';
import type {Api} from '../common/api';
import {ApiError} from '../common/api';
import {dateFnsLocale, t} from '../common/i18n';
import type {MessageKey} from '../common/i18n';
import {MONTHS, WEEKDAYS, formatTimestamp, fromDateKey, monthName, toDateKey, weekdayName} from '../common/format';
import type {Frequency, Preview, Schedule} from '../common/types';

interface Item<T> {
  key: string;
  label: string;
  value: T;
}

interface Props {
  api: Api;
  schedule: Schedule;
  onChange: (schedule: Schedule) => void;
  onNextDate?: (date: string | null) => void;
}

const PREVIEW_DELAY = 400;
const HOURS = Array.from({length: 24}, (_, hour) => `${String(hour).padStart(2, '0')}:00`);
const DAYS = Array.from({length: 31}, (_, index) => index + 1);
const FREQUENCIES: {value: Frequency; label: MessageKey; unit: MessageKey}[] = [
  {value: 'daily', label: 'daily', unit: 'unitDays'},
  {value: 'weekly', label: 'weekly', unit: 'unitWeeks'},
  {value: 'monthly', label: 'monthly', unit: 'unitMonths'},
  {value: 'yearly', label: 'yearly', unit: 'unitYears'}
];

function item<T>(value: T, label: string): Item<T> {
  return {key: String(value), label, value};
}

function dayItem(day: number): Item<number> {
  return item(day, day === -1 ? t('lastDay') : t('dayOrdinal', {day}));
}

const Row: React.FC<{label: string; children: React.ReactNode}> = ({label, children}) => (
  <div className="schedule-row">
    <span className="schedule-label">{label}</span>
    <div className="schedule-controls">{children}</div>
  </div>
);

function usePreview(api: Api, schedule: Schedule) {
  const [preview, setPreview] = useState<Preview | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const key = JSON.stringify(schedule);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    const timer = window.setTimeout(async () => {
      try {
        const result = await api.preview(schedule);
        if (!cancelled) {
          setPreview(result);
          setError(null);
        }
      } catch (e) {
        if (!cancelled) {
          setError(e instanceof ApiError ? e.message : t('requestFailed'));
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    }, PREVIEW_DELAY);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- the serialized schedule is the dependency
  }, [api, key]);

  return {preview, error, loading};
}

const PreviewLine: React.FC<{api: Api; schedule: Schedule; onNextDate?: (date: string | null) => void}> = ({api, schedule, onNextDate}) => {
  const {preview, error, loading} = usePreview(api, schedule);
  const nextDate = preview?.occurrences[0]?.date ?? null;
  useEffect(() => {
    onNextDate?.(nextDate);
  }, [nextDate, onNextDate]);
  let content: React.ReactNode = null;
  if (error) {
    content = <span className="it-error">{error}</span>;
  } else if (preview && preview.occurrences.length === 0) {
    content = <span className="it-muted">{t('noNextDates')}</span>;
  } else if (preview) {
    content = (
      <>
        <span>{preview.occurrences.map(occurrence => formatTimestamp(occurrence.timestamp, preview.timeZone)).join(' · ')}</span>
        <span className="it-muted">{t('timeZone', {zone: preview.timeZone})}</span>
      </>
    );
  }
  return (
    <div className={`schedule-preview ${loading && preview ? 'schedule-preview-stale' : ''}`}>
      {content}
      {loading && !preview && !error && <LoaderInline/>}
    </div>
  );
};

export const ScheduleEditor: React.FC<Props> = ({api, schedule, onChange, onNextDate}) => {
  const update = (patch: Partial<Schedule>) => onChange({...schedule, ...patch});
  const frequency = FREQUENCIES.find(entry => entry.value === schedule.frequency) ?? FREQUENCIES[2];
  const frequencyItems = useMemo(() => FREQUENCIES.map(entry => item(entry.value, t(entry.label))), []);
  const dayItems = useMemo(() => [...DAYS.map(dayItem), dayItem(-1)], []);
  const monthItems = useMemo(() => MONTHS.map(month => item(month, monthName(month))), []);
  const hourItems = useMemo(() => HOURS.map(hour => item(hour, hour)), []);

  const toggleWeekday = (day: number) => {
    const active = schedule.weekdays.includes(day);
    if (active && schedule.weekdays.length === 1) {
      return;
    }
    const next = active ? schedule.weekdays.filter(entry => entry !== day) : [...schedule.weekdays, day];
    update({weekdays: next.sort((a, b) => a - b)});
  };

  return (
    <div className="schedule">
      <Row label={t('scheduleStatus')}>
        <ButtonGroup>
          <Button active={schedule.enabled} onClick={() => update({enabled: true})}>{t('scheduleActive')}</Button>
          <Button active={!schedule.enabled} onClick={() => update({enabled: false})}>{t('paused')}</Button>
        </ButtonGroup>
      </Row>

      <Row label={t('repeat')}>
        <Select<Item<Frequency>>
          data={frequencyItems}
          selected={item(frequency.value, t(frequency.label))}
          onSelect={selected => selected && update({frequency: selected.value})}
          size={Select.Size.S}
        />
        <span className="it-muted">{t('every')}</span>
        <Input
          type="number"
          min={1}
          className="schedule-interval"
          value={String(schedule.interval)}
          onChange={event => update({interval: Math.max(1, parseInt(event.target.value, 10) || 1)})}
          size={InputSize.AUTO}
        />
        <span className="it-muted">{t(frequency.unit)}</span>
      </Row>

      {schedule.frequency === 'weekly' && (
        <Row label={t('onWeekdays')}>
          <ButtonGroup>
            {WEEKDAYS.map(day => (
              <Button key={day} active={schedule.weekdays.includes(day)} onClick={() => toggleWeekday(day)} title={weekdayName(day, 'long')}>
                {weekdayName(day)}
              </Button>
            ))}
          </ButtonGroup>
        </Row>
      )}

      {(schedule.frequency === 'monthly' || schedule.frequency === 'yearly') && (
        <Row label={t('onDay')}>
          <Select<Item<number>>
            data={dayItems}
            selected={dayItem(schedule.monthDay ?? 1)}
            onSelect={selected => selected && update({monthDay: selected.value})}
            size={Select.Size.S}
          />
          {schedule.frequency === 'yearly' && (
            <>
              <span className="it-muted">{t('inMonth')}</span>
              <Select<Item<number>>
                data={monthItems}
                selected={item(schedule.month ?? 1, monthName(schedule.month ?? 1))}
                onSelect={selected => selected && update({month: selected.value})}
                size={Select.Size.S}
              />
            </>
          )}
        </Row>
      )}

      <Row label={t('time')}>
        <Select<Item<string>>
          data={hourItems}
          selected={item(schedule.time, schedule.time)}
          onSelect={selected => selected && update({time: selected.value})}
          size={Select.Size.S}
        />
      </Row>

      <Row label={t('period')}>
        <DatePicker
          locale={dateFnsLocale}
          date={fromDateKey(schedule.startDate)}
          onChange={(value: Date | null | undefined) => value && update({startDate: toDateKey(value)})}
        />
        <span className="it-muted">–</span>
        <DatePicker
          locale={dateFnsLocale}
          clear
          datePlaceholder={t('noEnd')}
          date={fromDateKey(schedule.endDate)}
          minDate={schedule.startDate}
          onChange={(value: Date | null | undefined) => update({endDate: value ? toDateKey(value) : null})}
        />
      </Row>

      <Row label={t('whenDue')}>
        <ButtonGroup>
          <Button active={!schedule.reuseIssue} onClick={() => update({reuseIssue: false})}>{t('dueCreate')}</Button>
          <Button active={schedule.reuseIssue} onClick={() => update({reuseIssue: true, skipIfOpen: false})}>{t('dueReuse')}</Button>
        </ButtonGroup>
      </Row>

      <Row label="">
        {schedule.reuseIssue
          ? <span className="it-muted">{t('reuseHint')}</span>
          : (
            <Checkbox
              label={t('skipIfOpen')}
              help={t('skipIfOpenHint')}
              checked={schedule.skipIfOpen}
              onChange={event => update({skipIfOpen: event.target.checked})}
            />
          )}
      </Row>

      <Row label={t('nextDates')}>
        {schedule.enabled
          ? <PreviewLine api={api} schedule={schedule} onNextDate={onNextDate}/>
          : <span className="it-muted">{t('pausedHint')}</span>}
      </Row>
    </div>
  );
};
