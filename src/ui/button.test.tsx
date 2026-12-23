// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import { Button, IconButton } from './button'

afterEach(cleanup)

describe('a plain button', () => {
  // The fill that travels over it draws its words again, which nobody is to hear or find twice.
  it('has its words once, with or without an icon', () => {
    render(
      <>
        <Button>New match</Button>
        <Button icon={<svg />}>Export CSV</Button>
      </>,
    )

    for (const name of ['New match', 'Export CSV']) {
      const button = screen.getByRole('button', { name })
      expect(button.textContent).toBe(name)
      expect(button.querySelector('.plain-fill')!.getAttribute('aria-hidden')).toBe('true')
    }
  })
})

describe('an icon button', () => {
  it('says which way its icon shifts', () => {
    render(<IconButton label="Fewer rounds" nudge="down" />)

    expect(screen.getByRole('button', { name: 'Fewer rounds' }).dataset.nudge).toBe('down')
  })
})
