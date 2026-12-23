'use client'

import { ArrowRight } from 'lucide-react'
import { type ComponentProps, type ReactNode, useState } from 'react'

type Props = ComponentProps<'button'>

const join = (...classes: (string | undefined)[]) => classes.filter(Boolean).join(' ')

/**
 * A button in a card: an ink block, or beside it the lesser one, which has no block and a rule under
 * its word.
 */
export function Button({
  icon,
  children,
  lesser = false,
  className,
  ...props
}: Omit<Props, 'children'> & { icon?: ReactNode; lesser?: boolean; children: string }) {
  return (
    <button
      type="button"
      {...props}
      data-lesser={lesser || undefined}
      className={join('card-button', className)}
    >
      {icon}
      {/* Room is kept for the letters at the width they take under the pointer. */}
      <span className="wide-label" data-wide-as={children}>
        <span>{children}</span>
      </span>
    </button>
  )
}

/** When the word changes, the old one leaves upwards and the new one comes from below. */
function MainLabel({ children }: { children: string }) {
  const [said, setSaid] = useState({ text: children, before: null as string | null })
  if (said.text !== children) setSaid({ text: children, before: said.text })

  return (
    <span className="wide-label main-label" data-wide-as={children}>
      <span key={children} className={said.before === null ? undefined : 'main-arriving'}>
        {children}
      </span>
      {said.before !== null && (
        <span
          aria-hidden
          className="main-leaving"
          data-ch={said.before}
          onAnimationEnd={() => setSaid({ text: children, before: null })}
        />
      )}
    </span>
  )
}

/** The accent block, an arrow at its right end: the one main action. */
export function MainButton({
  className,
  children,
  lesser = false,
  ...props
}: Omit<Props, 'children'> & { children: string; lesser?: boolean }) {
  return (
    <button
      type="button"
      {...props}
      data-lesser={lesser || undefined}
      className={join('main-button', className)}
    >
      <MainLabel>{children}</MainLabel>
      <ArrowRight aria-hidden size={20} className="shrink-0" />
    </button>
  )
}

/** Which way the icon of a button moves: the way of what the button does. */
type Nudge = 'up' | 'down' | 'left' | 'back'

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
