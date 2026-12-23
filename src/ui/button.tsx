import { ArrowRight } from 'lucide-react'
import type { ComponentProps } from 'react'

type Props = ComponentProps<'button'>

const join = (...classes: (string | undefined)[]) => classes.filter(Boolean).join(' ')

/** Square, with an outline. */
export function Button({ className, ...props }: Props) {
  return <button type="button" {...props} className={join('plain-button', className)} />
}

/** The accent block, an arrow at its right end. One per panel. */
export function MainButton({ className, children, ...props }: Props) {
  return (
    <button type="button" {...props} className={join('main-button', className)}>
      <span>{children}</span>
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
