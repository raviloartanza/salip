// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { Button } from './button'
import { ConfirmDialog } from './confirm-dialog'

/** jsdom has the dialog element, but cannot open it as a modal one. */
HTMLDialogElement.prototype.showModal ??= function (this: HTMLDialogElement) {
  this.open = true
}
HTMLDialogElement.prototype.close ??= function (this: HTMLDialogElement) {
  this.open = false
}

afterEach(cleanup)

const buttons = () => screen.getAllByRole('button').map((button) => button.textContent)

describe('a question', () => {
  it('starts on the safe button, which is named as the question says', () => {
    const act = vi.fn()
    const onClose = vi.fn()
    render(
      <ConfirmDialog
        question={{ sentence: 'End?', keep: 'Keep playing', action: 'End match', act }}
        onClose={onClose}
      />,
    )

    expect(buttons()).toEqual(['Keep playing', 'End match'])
    expect(document.activeElement?.textContent).toBe('Keep playing')
    fireEvent.click(screen.getByRole('button', { name: 'Keep playing' }))
    expect(onClose).toHaveBeenCalled()
    expect(act).not.toHaveBeenCalled()
  })

  it('can offer a second way to do it, and takes something to do first', () => {
    const other = vi.fn()
    const act = vi.fn()
    const onClose = vi.fn()
    render(
      <ConfirmDialog
        question={{
          sentence: 'Start a new match?',
          action: 'Same players',
          act,
          other: { action: 'Empty match', act: other },
        }}
        onClose={onClose}
      >
        <Button>Export first</Button>
      </ConfirmDialog>,
    )

    expect(buttons()).toEqual(['Export first', 'Keep', 'Empty match', 'Same players'])
    // What is done first leaves the question standing.
    fireEvent.click(screen.getByRole('button', { name: 'Export first' }))
    expect(onClose).not.toHaveBeenCalled()
    fireEvent.click(screen.getByRole('button', { name: 'Empty match' }))
    expect(onClose).toHaveBeenCalled()
    expect(other).toHaveBeenCalled()
    expect(act).not.toHaveBeenCalled()
  })
})
