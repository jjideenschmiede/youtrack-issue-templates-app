import React, {forwardRef} from 'react';

export const ThemeWrapper = forwardRef<HTMLElement, React.HTMLAttributes<HTMLElement>>(function ThemeWrapper(props, ref) {
  return <div {...props} ref={ref as React.Ref<HTMLDivElement>} className={['theme-root', props.className].filter(Boolean).join(' ')}/>;
});
