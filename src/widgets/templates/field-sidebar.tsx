import React, {useMemo} from 'react';
import Input, {Size as InputSize} from '@jetbrains/ring-ui-built/components/input/input';
import Select from '@jetbrains/ring-ui-built/components/select/select';
import LoaderInline from '@jetbrains/ring-ui-built/components/loader-inline/loader-inline';
import {t} from '../common/i18n';
import type {FieldSchema, TemplateField} from '../common/types';

interface Item {
  key: string;
  label: string;
  avatar?: string;
}

interface Props {
  name: string;
  nameError: string | null;
  onNameChange: (name: string) => void;
  schema: FieldSchema[] | null;
  fields: TemplateField[];
  onFieldsChange: (fields: TemplateField[]) => void;
}

const DATE_OFFSETS = [0, 1, 2, 3, 5, 7, 14, 30];

function offsetLabel(offset: number): string {
  if (offset === 0) {
    return t('onCreationDay');
  }
  return offset === 1 ? t('dayAfterCreation') : t('daysAfterCreation', {days: offset});
}

function toItem(value: string, field: FieldSchema): Item {
  const option = field.values.find(candidate => candidate.id === value);
  return {key: value, label: option ? option.label : value};
}

const FieldIndicator: React.FC<{field: FieldSchema; values: string[]}> = ({field, values}) => {
  const option = values.length === 1 ? field.values.find(candidate => candidate.id === values[0]) : undefined;
  if (option?.avatar) {
    return <img className="sidebar-avatar" src={option.avatar} alt=""/>;
  }
  if (option?.color) {
    return (
      <span className={`sidebar-color field-color-${option.color}`} aria-hidden>
        {option.label.charAt(0).toUpperCase()}
      </span>
    );
  }
  return null;
};

const FieldValue: React.FC<{field: FieldSchema; values: string[]; onChange: (values: string[]) => void}> = ({field, values, onChange}) => {
  const items = useMemo(() => field.values.map(option => ({key: option.id, label: option.label, avatar: option.avatar})), [field]);
  const emptyLabel = field.required ? t('requiredNoValue') : t('projectDefault');
  const emptyClass = field.required ? 'field-value-required' : 'field-value-empty';

  if (field.kind === 'date') {
    const current = values[0] !== undefined ? Number(values[0]) : null;
    const offsets = current !== null && !DATE_OFFSETS.includes(current) ? [...DATE_OFFSETS, current].sort((a, b) => a - b) : DATE_OFFSETS;
    const dateItems = offsets.map(offset => ({key: String(offset), label: offsetLabel(offset)}));
    const fallback = field.required ? t('onCreationDay') : t('projectDefault');
    return (
      <Select<Item>
        type={Select.Type.INLINE}
        clear={!field.required}
        data={dateItems}
        selected={current !== null ? {key: String(current), label: offsetLabel(current)} : null}
        label={fallback}
        className={values.length === 0 ? 'field-value-empty' : undefined}
        onSelect={item => onChange(item ? [item.key] : [])}
      />
    );
  }

  if (field.kind === 'bundle' || field.kind === 'user') {
    if (field.multi) {
      return (
        <Select<Item>
          type={Select.Type.INLINE}
          multiple
          filter
          data={items}
          selected={values.map(value => toItem(value, field))}
          label={emptyLabel}
          className={values.length === 0 ? emptyClass : undefined}
          onChange={selected => onChange(selected.map(item => item.key))}
        />
      );
    }
    return (
      <Select<Item>
        type={Select.Type.INLINE}
        filter
        clear
        data={items}
        selected={values[0] ? toItem(values[0], field) : null}
        label={emptyLabel}
        className={values.length === 0 ? emptyClass : undefined}
        onSelect={item => onChange(item ? [item.key] : [])}
      />
    );
  }

  const placeholders: Partial<Record<FieldSchema['kind'], string>> = {period: t('periodPlaceholder')};
  const placeholder = placeholders[field.kind] ?? emptyLabel;
  return (
    <Input
      borderless
      type={field.kind === 'integer' ? 'number' : 'text'}
      value={values[0] ?? ''}
      placeholder={placeholder}
      onChange={event => onChange(event.target.value ? [event.target.value] : [])}
      size={InputSize.FULL}
    />
  );
};

export const FieldSidebar: React.FC<Props> = ({
  name, nameError, onNameChange, schema, fields, onFieldsChange
}) => {
  const unknown = schema ? fields.filter(entry => !schema.some(field => field.name === entry.name)) : [];

  const setValues = (fieldName: string, values: string[]) => {
    const others = fields.filter(entry => entry.name !== fieldName);
    onFieldsChange(values.length > 0 ? [...others, {name: fieldName, values}] : others);
  };

  return (
    <aside className="sidebar">
      <div className="sidebar-name">
        <Input
          label={t('name')}
          help={t('nameHint')}
          value={name}
          error={nameError}
          onChange={event => onNameChange(event.target.value)}
          size={InputSize.FULL}
        />
      </div>

      <div className="sidebar-block">
        {schema === null && <div className="sidebar-loading"><LoaderInline/></div>}
        {schema?.map(field => (
          <div key={field.name} className="sidebar-row sidebar-field">
            <div className="sidebar-field-main">
              <span className="sidebar-label it-ellipsis" title={field.label}>{field.label}</span>
              <div className="sidebar-value">
                <FieldValue
                  field={field}
                  values={fields.find(entry => entry.name === field.name)?.values ?? []}
                  onChange={values => setValues(field.name, values)}
                />
              </div>
            </div>
            <FieldIndicator field={field} values={fields.find(entry => entry.name === field.name)?.values ?? []}/>
          </div>
        ))}
        {unknown.map(entry => (
          <div key={entry.name} className="sidebar-row">
            <span className="sidebar-label it-ellipsis">{entry.name}</span>
            <span className="it-error it-small">{t('fieldMissing')}</span>
          </div>
        ))}
        <p className="it-muted it-small sidebar-hint">{t('fieldsHint')}</p>
      </div>
    </aside>
  );
};
