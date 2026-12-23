import { Bar, BarLogo } from '@/ui/bar'
import type { AppWindow } from './app-window'
import { ExitWord } from './exit-word'

/**
 * Two words with the logo between them. It only switches windows, and in fullscreen or the clean
 * view it also holds the way out. On the Scoreboard it leaves; on the Table it stays.
 */
export function Navbar({
  inView,
  onChoose,
  exit,
}: {
  inView: AppWindow
  onChoose: (next: AppWindow) => void
  /** Absent where the screen is not full. */
  exit?: { onExit: () => void; takeFocus: boolean }
}) {
  const word = (value: AppWindow, name: string) => (
    <button
      type="button"
      className="bar-word"
      aria-current={inView === value ? 'true' : undefined}
      onClick={() => onChoose(value)}
    >
      {name}
    </button>
  )
  return (
    <Bar leaves={inView === 'scoreboard'}>
      <nav aria-label="Windows" className="bar-windows" data-window={inView}>
        <span aria-hidden className="bar-mark" />
        {word('scoreboard', 'Scoreboard')}
        <BarLogo />
        {word('table', 'Table')}
      </nav>
      {exit && <ExitWord {...exit} />}
    </Bar>
  )
}
