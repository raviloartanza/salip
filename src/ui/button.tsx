import type { ComponentProps } from 'react'

type Props = ComponentProps<'button'>

const join = (...classes: (string | undefined)[]) => classes.filter(Boolean).join(' ')

/** Square and bordered. */
export function Button({ className, ...props }: Props) {
  return <button type="button" {...props} className={join('plain-button lifts caps', className)} />
}

/** The orange one, its right end cut like a lane. One per view. */
export function MainButton({ className, ...props }: Props) {
  return <button type="button" {...props} className={join('main-button caps', className)} />
}

/** An icon alone: the name is for those who cannot see it, and for the tooltip. */
export function IconButton({ label, className, ...props }: Props & { label: string }) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      {...props}
      className={join('icon-button lifts', className)}
    />
  )
}
