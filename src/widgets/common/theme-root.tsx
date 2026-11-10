import React from 'react';
import ReactDOM from 'react-dom/client';
import {ControlsHeight, ControlsHeightContext} from '@jetbrains/ring-ui-built/components/global/controls-height';
import Theme, {ThemeProvider} from '@jetbrains/ring-ui-built/components/global/theme';
import '@jetbrains/ring-ui-built/components/style.css';
import {ThemeWrapper} from './theme-wrapper';

export function mount(element: React.ReactElement) {
  ReactDOM.createRoot(document.getElementById('root') as HTMLElement).render(
    <React.StrictMode>
      <ThemeProvider theme={Theme.AUTO} passToPopups target={document.body} WrapperComponent={ThemeWrapper}>
        <ControlsHeightContext.Provider value={ControlsHeight.S}>
          {element}
        </ControlsHeightContext.Provider>
      </ThemeProvider>
    </React.StrictMode>
  );
}
