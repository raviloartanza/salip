'use client'

import { type RefObject, useLayoutEffect, useState } from 'react'

/**
 * Keeps what has gone on the screen while the stylesheet plays it out: `shown` is `value`, or the
 * last one there was, until the animations and transitions of `element` have ended.
 */
export function useLeaving<T>(value: T | null, element: RefObject<Element | null>) {
  const [kept, setKept] = useState(value)
  if (value !== null && value !== kept) setKept(value)
  const leaving = value === null && kept !== null

  useLayoutEffect(() => {
    if (!leaving) return
    let live = true
    const running = element.current?.getAnimations?.({ subtree: true }) ?? []
    // One that was cancelled, with what it was on, is over too.
    Promise.allSettled(running.map((animation) => animation.finished)).then(
      () => live && setKept(null),
    )
    return () => {
      live = false
    }
  }, [leaving, element])

  return { shown: value ?? kept, leaving }
}
