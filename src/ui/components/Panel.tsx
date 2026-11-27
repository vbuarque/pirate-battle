import type { ReactNode } from 'react';

interface PanelProps {
  title?: string;
  /** Use "wide" for tables (Captain's Log). */
  size?: 'normal' | 'wide';
  titleId?: string;
  children: ReactNode;
}

/** Wooden panel from the UI pack (panel_menu.png drawn as a 9-slice border image). */
export function Panel({ title, size = 'normal', titleId, children }: PanelProps) {
  return (
    <section className={`panel panel--${size}`} aria-labelledby={title ? titleId : undefined}>
      {title && (
        <h1 className="panel__title" id={titleId}>
          {title}
        </h1>
      )}
      {children}
    </section>
  );
}
