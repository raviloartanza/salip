import { ArrowRight } from 'lucide-react'
import type { ComponentProps, ReactNode } from 'react'

type Props = ComponentProps<'button'>

const join = (...classes: (string | undefined)[]) => classes.filter(Boolean).join(' ')

/** Square, with an outline. */
export function Button({ className, ...props }: Props) {
  return <button type="button" {...props} className={join('plain-button', className)} />
}

/**
 * What a main button says. Where it is text, room is kept for its letters at the width they take
 * under the pointer, so that nothing beside it moves.
 */
export function MainLabel({ children }: { children: ReactNode }) {
  return (
    <span className="main-label" data-wide-as={typeof children === 'string' ? children : undefined}>
      <span>{children}</span>
    </span>
  )
}

/** The accent block, an arrow at its right end. One per panel. */
export function MainButton({ className, children, ...props }: Props) {
  return (
    <button type="button" {...props} className={join('main-button', className)}>
      <MainLabel>{children}</MainLabel>
      <ArrowRight aria-hidden size={20} className="shrink-0" />
    </button>
  )
}

/** An icon alone: the name is for those who cannot see it, and for the tooltip. */
export function IconButton({ label, className, ...props }: Props & { label: string }) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      {...props}
      className={join('icon-button', className)}
    />
  )
}
