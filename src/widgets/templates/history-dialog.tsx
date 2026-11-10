import React, {useEffect, useLayoutEffect, useRef, useState} from 'react';
import Button from '@jetbrains/ring-ui-built/components/button/button';
import Icon from '@jetbrains/ring-ui-built/components/icon/icon';
import LoaderInline from '@jetbrains/ring-ui-built/components/loader-inline/loader-inline';
import Tag from '@jetbrains/ring-ui-built/components/tag/tag';
import Toggle from '@jetbrains/ring-ui-built/components/toggle/toggle';
import closeIcon from '@jetbrains/icons/close';
import type {Api} from '../common/api';
import {ApiError} from '../common/api';
import {t} from '../common/i18n';
import {formatDateTime} from '../common/format';
import {diffItems, diffText} from '../common/diff';
import type {DiffPart} from '../common/diff';
import type {Revision, TemplateField} from '../common/types';
import {MarkdownView} from './markdown-view';

interface Props {
  api: Api;
  templateId: string;
  onRestore: (revision: Revision) => void;
  onClose: () => void;
}

interface Placement {
  left: number;
  top: number;
  width: number;
  height: number;
}

const PANEL_WIDTH = 904;
const PANEL_MAX_HEIGHT = 1200;
const PANEL_MIN_HEIGHT = 480;
const MARGIN = 32;
const RESIZE_DELAY = 200;
const HOST_NAVIGATION_WIDTH = 442;
const HOST_CHROME_HEIGHT = 200;

function hostOffset(): number {
  return Math.max(0, Math.min(HOST_NAVIGATION_WIDTH, window.outerWidth - window.innerWidth));
}

function desiredPlacement(): Placement {
  const width = Math.min(PANEL_WIDTH, window.innerWidth - 2 * MARGIN);
  const offset = hostOffset();
  const centered = (offset + window.innerWidth) / 2 - offset - width / 2;
  const left = Math.min(Math.max(centered, MARGIN / 2), window.innerWidth - width - MARGIN);
  const height = Math.max(PANEL_MIN_HEIGHT, Math.min(PANEL_MAX_HEIGHT, window.outerHeight - HOST_CHROME_HEIGHT));
  return {left, top: MARGIN / 2, width, height};
}

function fieldTexts(fields: TemplateField[]): string[] {
  return fields.map(field => `${field.name}: ${field.values.join(', ')}`);
}

const DiffText: React.FC<{parts: DiffPart[]; className: string}> = ({parts, className}) => (
  <div className={`history-diff ${className}`}>
    {parts.map(part => <span key={part.id} className={`history-diff-${part.kind}`}>{part.text}</span>)}
  </div>
);

const RevisionDiff: React.FC<{revision: Revision; previous: Revision}> = ({revision, previous}) => (
  <>
    <DiffText className="history-summary" parts={diffText(previous.summary, revision.summary)}/>
    {(revision.tags.length > 0 || previous.tags.length > 0) && (
      <DiffText className="history-diff-items" parts={diffItems(previous.tags, revision.tags)}/>
    )}
    <DiffText className="history-diff-text" parts={diffText(previous.description, revision.description)}/>
    {(revision.fields.length > 0 || previous.fields.length > 0) && (
      <DiffText className="history-fields history-diff-items" parts={diffItems(fieldTexts(previous.fields), fieldTexts(revision.fields))}/>
    )}
  </>
);

function usePlacement(): Placement | null {
  const [placement, setPlacement] = useState<Placement | null>(null);

  useLayoutEffect(() => {
    const desired = desiredPlacement();
    const previous = document.body.style.minHeight;
    document.body.style.minHeight = `${desired.top + desired.height + MARGIN / 2}px`;
    const timer = window.setTimeout(() => {
      const available = window.innerHeight - desired.top - MARGIN / 2;
      setPlacement({...desired, height: Math.min(desired.height, Math.max(available, 240))});
    }, RESIZE_DELAY);
    return () => {
      window.clearTimeout(timer);
      document.body.style.minHeight = previous;
    };
  }, []);

  return placement;
}

export const HistoryDialog: React.FC<Props> = ({api, templateId, onRestore, onClose}) => {
  const [revisions, setRevisions] = useState<Revision[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [selected, setSelected] = useState(0);
  const [showDiff, setShowDiff] = useState(false);
  const placement = usePlacement();
  const panel = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    let cancelled = false;
    api.history(templateId)
      .then(result => {
        if (!cancelled) {
          const ordered = result.revisions.slice().reverse();
          setRevisions(ordered);
          setSelected(ordered.length - 1);
        }
      })
      .catch(e => !cancelled && setError(e instanceof ApiError && e.message ? e.message : t('loadFailed')));
    return () => {
      cancelled = true;
    };
  }, [api, templateId]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => event.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  useEffect(() => {
    if (placement) {
      panel.current?.focus();
    }
  }, [placement]);

  const revision = revisions?.[selected] ?? null;
  const current = !!revisions && selected === revisions.length - 1;
  const previous = selected > 0 ? revisions?.[selected - 1] ?? null : null;

  return (
    <div className="history-overlay" role="presentation" onMouseDown={event => event.target === event.currentTarget && onClose()}>
      {placement && (
        <div
          ref={panel}
          className="history-dialog"
          role="dialog"
          aria-modal="true"
          aria-label={t('versionHistory')}
          tabIndex={-1}
          style={placement}
        >
          <button type="button" className="history-close" aria-label={t('close')} onClick={onClose}>
            <Icon glyph={closeIcon}/>
          </button>
          <div className="history-list">
            {revisions?.map((entry, index) => (
              <button
                key={entry.at}
                type="button"
                className={`history-entry${index === selected ? ' history-entry-selected' : ''}`}
                onClick={() => setSelected(index)}
              >
                <span className="history-entry-date">{formatDateTime(entry.at)}</span>
                <span className="history-entry-author">{entry.byName ?? entry.by}</span>
              </button>
            ))}
          </div>
          <div className="history-content">
            {error && <span className="it-error">{error}</span>}
            {!error && !revisions && <LoaderInline/>}
            {revision && (
              <>
                <div className="history-toolbar">
                  <Toggle checked={showDiff && !!previous} disabled={!previous} onChange={event => setShowDiff(event.target.checked)}>
                    {t('highlightDiff')}
                  </Toggle>
                  {current
                    ? <span className="it-muted history-toolbar-end">{t('currentVersion')}</span>
                    : <Button className="history-toolbar-end" onClick={() => onRestore(revision)}>{t('restoreVersion')}</Button>}
                </div>
                {showDiff && previous
                  ? <RevisionDiff revision={revision} previous={previous}/>
                  : (
                    <>
                      <div className="history-summary">{revision.summary}</div>
                      {revision.tags.length > 0 && (
                        <div className="editor-tags">
                          {revision.tags.map(tag => <Tag key={tag} readOnly>{tag}</Tag>)}
                        </div>
                      )}
                      {revision.description.trim() && <MarkdownView text={revision.description}/>}
                      {revision.fields.length > 0 && (
                        <dl className="history-fields">
                          {revision.fields.map(field => (
                            <div key={field.name} className="history-field">
                              <dt>{field.name}</dt>
                              <dd>{field.values.join(', ')}</dd>
                            </div>
                          ))}
                        </dl>
                      )}
                    </>
                  )}
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
