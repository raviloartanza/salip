'use client'

import { type RefObject, useRef } from 'react'
import { gsap, motionTokens, useGSAP } from './setup'
import { FADE, SHUTTER_STEP } from './timing'
import { onPhone, reducedMotion } from './tokens'

/** All that is left of a cut slab whose front foot stands at `foot`. */
const cutAt = (foot: number, height: number) =>
  `polygon(0 0, ${foot - height}px 0, ${foot}px 100%, 0 100%)`

/**
 * Cut slabs cross the panel from left to right: orange, petrol, and then the panel that comes in.
 * The phone has no petrol one.
 */
export function Shutter({
  incoming,
  onDone,
}: {
  incoming: RefObject<HTMLElement | null>
  onDone: () => void
}) {
  const orange = useRef<HTMLDivElement>(null)
  const petrol = useRef<HTMLDivElement>(null)

  useGSAP(() => {
    const panel = incoming.current!
    if (reducedMotion()) {
      gsap.fromTo(
        panel,
        { opacity: 0 },
        { opacity: 1, duration: FADE, clearProps: 'opacity', onComplete: onDone },
      )
      return
    }
    const { cut } = motionTokens()
    const width = panel.offsetWidth
    const height = panel.offsetHeight
    const slabs = [orange.current!, ...(onPhone() ? [] : [petrol.current!]), panel]
    const timeline = gsap.timeline({
      onComplete: () => {
        panel.style.clipPath = ''
        onDone()
      },
    })
    slabs.forEach((slab, index) => {
      const at = { foot: 0 }
      const draw = () => (slab.style.clipPath = cutAt(at.foot, height))
      draw()
      timeline.to(
        at,
        { foot: width + height, duration: cut, ease: 'salip-cut', onUpdate: draw },
        index * SHUTTER_STEP,
      )
    })
    return () => (panel.style.clipPath = '')
  })

  return (
    <>
      <div ref={orange} aria-hidden data-slab className="slab z-10 bg-action" />
      <div ref={petrol} aria-hidden data-slab className="slab z-20 bg-lane max-md:hidden" />
    </>
  )
}
