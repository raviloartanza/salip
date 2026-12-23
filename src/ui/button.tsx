import { ArrowRight } from 'lucide-react'
import type { ComponentProps, ReactNode } from 'react'

type Props = ComponentProps<'button'>

const join = (...classes: (string | undefined)[]) => classes.filter(Boolean).join(' ')

/**
 * What a plain button says, and its fill: the same again on a block of the text's colour, which
 * travels over it from the left, so that the type changes exactly where the block is. The words are
 * on the page once: the fill draws them from an attribute.
 */
export function PlainLabel({ icon, children }: { icon?: ReactNode; children: string }) {
  return (
    <>
      <span className="plain-label">
        {icon}
        {children}
      </span>
      <span aria-hidden className="plain-fill">
        {icon}
        <span data-ch={children} />
      </span>
    </>
  )
}

/** Square, with an outline. */
export function Button({
  icon,
  children,
  className,
  ...props
}: Omit<Props, 'children'> & { icon?: ReactNode; children: string }) {
  return (
    <button type="button" {...props} className={join('plain-button', className)}>
      <PlainLabel icon={icon}>{children}</PlainLabel>
    </button>
  )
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

/** Which way the icon of a button shifts: the way of what the button does. */
export type Nudge = 'up' | 'down' | 'left' | 'right'

/** An icon alone: the name is for those who cannot see it, and for the tooltip. */
export function IconButton({
  label,
  nudge,
  className,
  ...props
}: Props & { label: string; nudge?: Nudge }) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      data-nudge={nudge}
      {...props}
      className={join('icon-button', className)}
    />
  )
}

/**
 * One button that is the main one of its panel at some times and a plain one at others: it stays the
 * same button, so that the focus stays on it.
 */
export function TurnButton({
  main,
  children,
  className,
  ...props
}: Omit<Props, 'children'> & { main: boolean; children: string }) {
  return (
    <button type="button" {...props} className={join(main ? 'main-button' : 'plain-button', className)}>
      {main ? (
        <>
          <MainLabel>{children}</MainLabel>
          <ArrowRight aria-hidden size={20} className="shrink-0" />
        </>
      ) : (
        <PlainLabel>{children}</PlainLabel>
      )}
    </button>
  )
}
