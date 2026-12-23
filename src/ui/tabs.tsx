'use client'

import { type CSSProperties, type KeyboardEvent, useId, useRef } from 'react'
import { useFadeOnChange } from '@/motion/fade'

export type Tab = {
  /** The tab is `tab-<name>`, and opens `panel-<name>`. */
  name: string
  label: string
  /** What the tab has to tell beside its name, drawn as a small mark and read out after it. */
  note?: string
  /** The mark is drawn open: what it tells of is not as it should be. */
  hollow?: boolean
}

const noteOf = (tab: Tab) => (tab.note ? (tab.hollow ? 'hollow' : 'filled') : undefined)

/** Tabs along the top, the selected one on the accent, which slides to it. */
export function Tabs<Name extends string>({
  label,
  tabs,
  selected,
  onSelect,
}: {
  label: string
  tabs: (Tab & { name: Name })[]
  selected: Name
  onSelect: (name: Name) => void
}) {
  const id = useId()
  const list = useRef<HTMLDivElement>(null)
  const mark = useRef<HTMLSpanElement>(null)
  useFadeOnChange(mark, selected)
  const at = tabs.findIndex((tab) => tab.name === selected)

  const move = (event: KeyboardEvent) => {
    const to = { ArrowRight: at + 1, ArrowLeft: at - 1, Home: 0, End: tabs.length - 1 }[event.key]
    if (to === undefined) return
    event.preventDefault()
    const next = (to + tabs.length) % tabs.length
    onSelect(tabs[next].name)
    list.current!.querySelectorAll<HTMLElement>('[role="tab"]')[next].focus()
  }

  return (
    <div
      ref={list}
      role="tablist"
      aria-label={label}
      className="slider tabs on-ink"
      style={{ '--n': tabs.length, '--i': at } as CSSProperties}
      onKeyDown={move}
    >
      <span aria-hidden ref={mark} className="slider-mark">
        <span className="slider-knockout">
          {tabs.map((tab) => (
            <span
              key={tab.name}
              className="slider-word"
              data-ch={tab.label}
              data-current={tab.name === selected || undefined}
              data-note={noteOf(tab)}
            />
          ))}
        </span>
      </span>
      {tabs.map((tab) => (
        <button
          key={tab.name}
          type="button"
          role="tab"
          id={`tab-${tab.name}`}
          aria-controls={`panel-${tab.name}`}
          aria-selected={tab.name === selected}
          aria-describedby={tab.note ? `${id}-${tab.name}` : undefined}
          tabIndex={tab.name === selected ? 0 : -1}
          className="slider-word"
          data-current={tab.name === selected || undefined}
          data-note={noteOf(tab)}
          onClick={() => onSelect(tab.name)}
        >
          {tab.label}
        </button>
      ))}
      {tabs.map(
        (tab) =>
          tab.note && (
            <span key={tab.name} id={`${id}-${tab.name}`} className="hidden">
              {tab.note}
            </span>
          ),
      )}
    </div>
  )
}
