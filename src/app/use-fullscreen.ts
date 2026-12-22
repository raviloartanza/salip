'use client'

// Fullscreen, and the clean view where the browser has none for a page (PRD, FR-23). It is this
// device's alone: nothing of it goes into the match or to a viewer.
import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react'

/** Safari on an iPad before 16.4 knows the API by these names only. */
type Prefixed = {
  webkitFullscreenEnabled?: boolean
  webkitFullscreenElement?: Element | null
  webkitExitFullscreen?: () => void
  webkitRequestFullscreen?: () => void
}

const page = () => document as Document & Prefixed

const native = () => !!(page().fullscreenElement ?? page().webkitFullscreenElement)

const CHANGES = ['fullscreenchange', 'webkitfullscreenchange']

function subscribe(listener: () => void) {
  CHANGES.forEach((change) => document.addEventListener(change, listener))
  return () => CHANGES.forEach((change) => document.removeEventListener(change, listener))
}

export function useFullscreen() {
  const real = useSyncExternalStore(subscribe, native, () => false)
  const [clean, setClean] = useState(false)
  const on = real || clean
  // The Shutter plays once, when the panel fills the screen.
  const [shown, setShown] = useState({ on, entering: false })
  if (shown.on !== on) setShown({ on, entering: on })

  /** The control that asked for it, and whether a key pressed it. */
  const opener = useRef<HTMLElement | null>(null)
  const [byKeyboard, setByKeyboard] = useState(false)

  const enter = useCallback((byKeyboard = false) => {
    opener.current = document.activeElement as HTMLElement | null
    setByKeyboard(byKeyboard)
    const root = document.documentElement as HTMLElement & Prefixed
    const offered = page().fullscreenEnabled ?? page().webkitFullscreenEnabled
    const request = root.requestFullscreen ?? root.webkitRequestFullscreen
    if (!offered || !request) return setClean(true)
    // The prefixed one returns nothing.
    Promise.resolve(request.call(root)).catch(() => setClean(true))
  }, [])

  const exit = useCallback(() => {
    setClean(false)
    if (!native()) return
    const leave = page().exitFullscreen ?? page().webkitExitFullscreen
    void leave?.call(document)
  }, [])

  const entered = useCallback(() => setShown((now) => ({ ...now, entering: false })), [])

  // Exit has gone, and the focus with it: back to where it was asked for.
  useEffect(() => {
    if (on) return
    if (document.activeElement === document.body) opener.current?.focus()
    opener.current = null
  }, [on])

  // The browser leaves its own fullscreen on Escape; the clean view does the same.
  useEffect(() => {
    if (!clean) return
    const onKey = (event: KeyboardEvent) => {
      // A field takes its edit back with it, and a dialog or a popover closes.
      const taken = (event.target as Element).closest?.('input, dialog, [popover]')
      if (event.key === 'Escape' && !taken) setClean(false)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [clean])

  return { on, entering: on && shown.entering, byKeyboard, enter, exit, entered }
}
