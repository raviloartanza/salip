import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { Application } from './application'

describe('the page before any JavaScript has run', () => {
  const html = renderToStaticMarkup(<Application />)

  // Its largest text is the next step: it must not wait for the application to load.
  it('already shows a first visit', () => {
    expect(html).toContain('Name the match and players, then enter round 1.')
    expect(html).toContain('placeholder="Untitled match"')
    expect(html).toContain('placeholder="Player 1"')
    expect(html).toContain('placeholder="Player 2"')
  })

  it('takes no input, so that nothing typed is lost', () => {
    expect(html.match(/<[^>]+data-preview[^>]*>/g)).toEqual([
      expect.stringContaining('inert'),
      expect.stringContaining('inert'),
    ])
  })
})
