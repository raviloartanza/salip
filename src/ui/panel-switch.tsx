import type { Panel } from '@/app/panel'

const PANELS: [Panel, string][] = [
  ['table', 'Table'],
  ['scoreboard', 'Scoreboard'],
]

/** Two halves, and the chosen one is filled. */
export function PanelSwitch({
  panel,
  onChoose,
  className = '',
}: {
  panel: Panel
  onChoose: (panel: Panel) => void
  className?: string
}) {
  return (
    <div role="group" aria-label="Panel" className={`panel-switch ${className}`}>
      {PANELS.map(([value, name]) => (
        <button
          key={value}
          type="button"
          aria-pressed={panel === value}
          onClick={() => onChoose(value)}
          className={`caps ${panel === value ? '' : 'lifts'}`}
        >
          {name}
        </button>
      ))}
    </div>
  )
}
