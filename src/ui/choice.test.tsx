// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { Choice } from './choice'

afterEach(cleanup)

const OPTIONS: ['dark' | 'light', string][] = [
  ['dark', 'Dark'],
  ['light', 'Light'],
]

const radio = (name: string) => screen.getByRole<HTMLInputElement>('radio', { name })

describe('a choice', () => {
  it('is a named group of which one is chosen', () => {
    render(<Choice legend="Theme" options={OPTIONS} value="light" onChoose={() => {}} />)

    expect(screen.getByRole('group', { name: 'Theme' })).toBeTruthy()
    expect(radio('Light').checked).toBe(true)
    expect(radio('Dark').checked).toBe(false)
    expect(radio('Light').name).toBe(radio('Dark').name)
  })

  it('tells what was chosen', () => {
    const choose = vi.fn()
    render(<Choice legend="Theme" options={OPTIONS} value="light" onChoose={choose} />)

    fireEvent.click(radio('Dark'))

    expect(choose).toHaveBeenCalledExactlyOnceWith('dark')
  })

  it('says where the accent stands, for the block that slides there', () => {
    render(<Choice legend="Theme" options={OPTIONS} value="light" onChoose={() => {}} />)

    const group = screen.getByRole('group').querySelector<HTMLElement>('.slider')!

    expect(group.style.getPropertyValue('--n')).toBe('2')
    expect(group.style.getPropertyValue('--i')).toBe('1')
  })

  it('takes nothing when it is disabled', () => {
    render(<Choice legend="Theme" options={OPTIONS} value="light" onChoose={() => {}} disabled />)

    expect(radio('Dark').matches(':disabled')).toBe(true)
  })
})
