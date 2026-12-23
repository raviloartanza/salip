// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import { Button, IconButton, MainButton } from './button'

afterEach(cleanup)

describe('a button in a card', () => {
  // Room is kept for its wider letters, which nobody is to hear or find twice.
  it('has its words once, with or without an icon, and says which of two is the lesser', () => {
    render(
      <>
        <Button>Same players</Button>
        <Button lesser icon={<svg />}>
          Import CSV
        </Button>
      </>,
    )

    for (const name of ['Same players', 'Import CSV']) {
      expect(screen.getByRole('button', { name }).textContent).toBe(name)
    }
    expect(screen.getByRole('button', { name: 'Same players' }).dataset.lesser).toBeUndefined()
    expect(screen.getByRole('button', { name: 'Import CSV' }).dataset.lesser).toBeDefined()
  })
})

describe('the main button', () => {
  it('lets its old word leave as the new one comes, and is named by the new one alone', () => {
    const view = render(<MainButton>End match</MainButton>)
    expect(view.container.querySelector('.main-leaving')).toBeNull()

    view.rerender(<MainButton>Play again</MainButton>)

    expect(screen.getByRole('button', { name: 'Play again' }).textContent).toBe('Play again')
    const leaving = view.container.querySelector('.main-leaving')!
    expect(leaving.getAttribute('data-ch')).toBe('End match')
    // The name jsdom gives the event.
    fireEvent(leaving, new Event('webkitAnimationEnd', { bubbles: true }))
    expect(view.container.querySelector('.main-leaving')).toBeNull()
  })
})

describe('an icon button', () => {
  it('says which way its icon moves', () => {
    render(<IconButton label="Fewer rounds" nudge="down" />)

    expect(screen.getByRole('button', { name: 'Fewer rounds' }).dataset.nudge).toBe('down')
  })
})
