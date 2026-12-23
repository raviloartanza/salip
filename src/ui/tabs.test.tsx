// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { useState } from 'react'
import { afterEach, describe, expect, it } from 'vitest'
import { Tabs } from './tabs'

afterEach(cleanup)

const TABS = [
  { name: 'table', label: 'Table' },
  { name: 'match', label: 'Match' },
  { name: 'display', label: 'Display' },
]

function Open({ note }: { note?: string }) {
  const [selected, select] = useState('table')
  const tabs = TABS.map((tab) => (tab.name === 'display' && note ? { ...tab, note } : tab))
  return <Tabs label="Panels" tabs={tabs} selected={selected} onSelect={select} />
}

const tab = (name: string) => screen.getByRole('tab', { name })
const selected = () =>
  screen
    .getAllByRole('tab')
    .filter((found) => found.getAttribute('aria-selected') === 'true')
    .map((found) => found.textContent)

describe('tabs', () => {
  it('are a list of which one is selected, each with its panel', () => {
    render(<Open />)

    expect(screen.getByRole('tablist', { name: 'Panels' })).toBeTruthy()
    expect(selected()).toEqual(['Table'])
    expect(tab('Match').getAttribute('aria-controls')).toBe('panel-match')
    expect(tab('Match').id).toBe('tab-match')
  })

  it('select the one that is pressed', () => {
    render(<Open />)

    fireEvent.click(tab('Display'))

    expect(selected()).toEqual(['Display'])
  })

  it('are one stop of Tab, and the arrows, Home, and End move between them', () => {
    render(<Open />)
    const stops = () =>
      screen.getAllByRole('tab').filter((found) => found.tabIndex === 0).map((f) => f.textContent)
    expect(stops()).toEqual(['Table'])
    tab('Table').focus()

    for (const [key, name] of [
      ['ArrowRight', 'Match'],
      ['ArrowRight', 'Display'],
      ['ArrowRight', 'Table'],
      ['ArrowLeft', 'Display'],
      ['Home', 'Table'],
      ['End', 'Display'],
    ]) {
      fireEvent.keyDown(document.activeElement!, { key })
      expect(selected(), key).toEqual([name])
      expect(document.activeElement, key).toBe(tab(name))
      expect(stops(), key).toEqual([name])
    }
  })

  it('say what a tab has to tell beside its name, without changing the name', () => {
    render(<Open note="Sharing is live." />)

    const described = tab('Display').getAttribute('aria-describedby')!

    expect(document.getElementById(described)!.textContent).toBe('Sharing is live.')
    expect(tab('Table').getAttribute('aria-describedby')).toBeNull()
  })
})
