// GSAP with its plugins, and the curves of DESIGN.md under names it knows.
import { useGSAP } from '@gsap/react'
import gsap from 'gsap'
import { CustomEase } from 'gsap/CustomEase'
import { Flip } from 'gsap/Flip'
import { bezierOf } from './timing'
import { tokens } from './tokens'

gsap.registerPlugin(useGSAP, CustomEase, Flip)

/** The tokens, with their curves ready for GSAP. */
export function motionTokens() {
  const found = tokens()
  for (const [name, curve] of Object.entries(found.curves)) {
    if (!CustomEase.get(`salip-${name}`)) {
      CustomEase.create(`salip-${name}`, bezierOf(curve).join(','))
    }
  }
  return found
}

export { Flip, gsap, useGSAP }
