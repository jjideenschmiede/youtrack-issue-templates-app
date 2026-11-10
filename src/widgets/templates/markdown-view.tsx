import React from 'react';
import Markdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import remarkBreaks from 'remark-breaks';

const PLUGINS = [remarkGfm, remarkBreaks];
const COMPONENTS = {
  a: ({href, children}: {href?: string; children?: React.ReactNode}) => <a href={href} target="_blank" rel="noopener noreferrer">{children}</a>,
  input: ({type, checked}: {type?: string; checked?: boolean}) => (
    type === 'checkbox'
      ? <input type="checkbox" className="task-checkbox" checked={!!checked} readOnly tabIndex={-1} aria-hidden/>
      : null
  )
};

export const MarkdownView: React.FC<{text: string}> = ({text}) => (
  <div className="markdown-view">
    <Markdown remarkPlugins={PLUGINS} components={COMPONENTS}>{text}</Markdown>
  </div>
);
