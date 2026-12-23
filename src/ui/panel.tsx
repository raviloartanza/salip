import type { ReactNode } from 'react'

export type PanelName = 'table' | 'match' | 'display'

/**
 * One of the three parts of the Table window. On a laptop all are in view; below it the stylesheet
 * keeps out of view those that are not `shown`, and they are what the tabs open.
 */
export function Panel({
  name,
  title,
  shown,
  tabbed,
  className = '',
  children,
}: {
  name: PanelName
  title: string
  shown: boolean
  /** The layout has tabs, so this is the panel of one. */
  tabbed: boolean
  className?: string
  children: ReactNode
}) {
  return (
    <section
      id={`panel-${name}`}
      data-panel
      data-selected={shown || undefined}
      role={tabbed ? 'tabpanel' : undefined}
      aria-labelledby={tabbed ? `tab-${name}` : `title-${name}`}
      className={`panel ${className}`}
    >
      <h2 id={`title-${name}`} className="title panel-title edge">
        {title}
      </h2>
      {children}
    </section>
  )
}
