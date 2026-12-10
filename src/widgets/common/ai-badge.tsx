import React from 'react';
import {t} from './i18n';

export const AiBadge: React.FC = () => (
  <span className="it-ai-badge" title={t('aiAssistedHint')}>{t('aiAssisted')}</span>
);
