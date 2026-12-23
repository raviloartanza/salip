import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { Application } from './application'

describe('the page before any JavaScript has run', () => {
  const html = renderToStaticMarkup(<Application />)

  // Its largest text is the two names: it must not wait for the application to load.
  it('already shows a first visit, on the Scoreboard', () => {
    expect(html).toContain('aria-label="Scoreboard"')
    expect(html).toContain('>Player 1<')
    expect(html).toContain('>Player 2<')
    expect(html).toContain('Scoreboard')
    expect(html).not.toContain('Enter scores')
  })

  it('takes no input, so that nothing typed is lost', () => {
    expect(html.match(/<[^>]+data-preview[^>]*>/g)).toEqual([expect.stringContaining('inert')])
  })
})
