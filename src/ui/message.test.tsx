// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { Message } from './message'

beforeEach(() => vi.useFakeTimers())
afterEach(() => {
  cleanup()
  vi.useRealTimers()
})

const wait = (ms: number) => act(() => vi.advanceTimersByTimeAsync(ms))

// jsdom hides what has `popover` and cannot show it, so a button in it is asked for as hidden.
const dismissButton = () => screen.queryByRole('button', { name: 'Dismiss', hidden: true })

describe('a message', () => {
  it('is announced, and leaves after 5 seconds when something succeeded', async () => {
    const dismiss = vi.fn()

    render(<Message message={{ text: 'Link copied.' }} onDismiss={dismiss} />)

    expect(screen.getByRole('status').textContent).toBe('Link copied.')
    expect(dismissButton()).toBeNull()
    await wait(4999)
    expect(dismiss).not.toHaveBeenCalled()
    await wait(1)
    expect(dismiss).toHaveBeenCalledOnce()
  })

  it('stays until it is dismissed when something failed', async () => {
    const dismiss = vi.fn()

    render(<Message message={{ text: 'That failed.', failed: true }} onDismiss={dismiss} />)
    await wait(60_000)
    expect(dismiss).not.toHaveBeenCalled()
    fireEvent.click(dismissButton()!)

    expect(dismiss).toHaveBeenCalledOnce()
  })

  it('has its live region there before there is anything to say', () => {
    render(<Message message={null} onDismiss={() => {}} />)

    expect(screen.getByRole('status').textContent).toBe('')
  })
})
