export type Frequency = 'daily' | 'weekly' | 'monthly' | 'yearly';
export type RunResult = 'created' | 'reopened' | 'skipped' | 'failed';
export type FieldKind = 'bundle' | 'user' | 'period' | 'date' | 'integer' | 'float' | 'text';

export interface Schedule {
  enabled: boolean;
  frequency: Frequency;
  interval: number;
  weekdays: number[];
  monthDay: number | null;
  month: number | null;
  time: string;
  startDate: string;
  endDate: string | null;
  skipIfOpen: boolean;
  reuseIssue: boolean;
  timeZone?: string;
  reporter?: string;
  nextRun?: number | null;
  nextDate?: string | null;
  lastRun?: number | null;
  lastIssue?: string | null;
  lastResult?: RunResult | null;
  lastMessage?: string | null;
  lastOpened?: number | null;
  lastOpenedResult?: 'created' | 'reopened' | null;
}

export type ScheduleRhythm = Pick<Schedule, 'frequency' | 'interval' | 'weekdays' | 'monthDay' | 'month' | 'time' | 'timeZone'>;

export interface TemplateField {
  name: string;
  values: string[];
}

export interface Template {
  id: string | null;
  name: string;
  summary: string;
  description: string;
  fields: TemplateField[];
  tags: string[];
  schedule: Schedule | null;
  createdBy?: string;
  createdByName?: string | null;
  created?: number;
  updatedBy?: string;
  updatedByName?: string | null;
  updated?: number;
  createdAssisted?: boolean;
  updatedAssisted?: boolean;
}

export interface Revision {
  at: number;
  by?: string;
  byName?: string | null;
  assisted?: boolean;
  summary: string;
  description: string;
}

export interface ProjectRef {
  key: string;
  name: string;
}

export interface TemplateList {
  canManage: boolean;
  project: ProjectRef;
  timeZone: string;
  anchorMissing: boolean;
  templates: Template[];
}

export interface FieldOption {
  id: string;
  label: string;
  color?: number;
  avatar?: string;
}

export interface FieldSchema {
  name: string;
  label: string;
  kind: FieldKind;
  multi: boolean;
  values: FieldOption[];
  required?: boolean;
}

export interface CreatedIssue {
  issue: {id: string | null; summary: string | null};
  warnings: string[];
}

export interface CreatedDraft {
  draftId: string | null;
  summary?: string | null;
  warnings: string[];
}

export interface Occurrence {
  timestamp: number;
  date: string;
}

export interface Preview {
  timeZone: string;
  occurrences: Occurrence[];
}

export interface IssueOrigin {
  project: ProjectRef;
  canUse: boolean;
  fromTemplate: boolean;
  assisted?: boolean;
  template: {id: string; name: string} | null;
  recurring: {
    schedule: ScheduleRhythm;
    active: boolean;
    nextRun: number | null;
    opened: number | null;
    openedResult: 'created' | 'reopened' | null;
    lastRun: number | null;
    lastResult: 'skipped' | 'failed' | null;
  } | null;
}

export interface IssueSnapshot {
  canManage: boolean;
  project: ProjectRef;
  snapshot: Omit<Template, 'id' | 'schedule'> | null;
}
