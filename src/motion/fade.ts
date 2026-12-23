'use client'

import { type RefObject, useLayoutEffect, useRef } from 'react'
import { FADE } from './timing'
import { reducedMotion } from './tokens'

/**
 * Under the reduced-motion preference a block that would slide is at its new place at once, with a
 * short fade (DESIGN.md, Motion). Otherwise the stylesheet slides it, and nothing is done here.
 */
export function useFadeOnChange(element: RefObject<Element | null>, value: unknown) {
  const before = useRef(value)
  useLayoutEffect(() => {
    if (before.current === value) return
    before.current = value
    if (typeof window.matchMedia === 'function' && reducedMotion()) {
      element.current?.animate?.({ opacity: [0, 1] }, FADE * 1000)
    }
  }, [element, value])
}
