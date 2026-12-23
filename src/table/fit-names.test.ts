// @vitest-environment jsdom
import { describe, expect, it } from 'vitest'
import { fitNames } from './fit-names'

/** Fields 160 px wide, whose letters take 20 px each at width 100 and follow the width set. */
function board(...names: string[]) {
  const table = document.createElement('table')
  table.innerHTML = names.map(() => '<tr><th><input data-name></th></tr>').join('')
  const fields = [...table.querySelectorAll('input')]
  fields.forEach((field, i) => {
    field.value = names[i]
    Object.defineProperties(field, {
      clientWidth: { get: () => 160 },
      scrollWidth: {
        get: () => {
          const stretch = parseFloat(field.style.fontStretch || '100')
          return Math.max(160, Math.round((field.value.length * 20 * stretch) / 100))
        },
      },
    })
  })
  return { table, fields }
}

const stretches = (fields: HTMLInputElement[]) => fields.map((field) => field.style.fontStretch)

describe('the names on the board', () => {
  it('keep the width of their typeface where they fit', () => {
    const { table, fields } = board('Raka', 'Dina')

    fitNames(table)

    expect(stretches(fields)).toEqual(['', ''])
  })

  it('are set each as much narrower as its column asks', () => {
    // Ten letters take 200 px at 100, so 160 px asks for 80 or a step under it.
    const { table, fields } = board('Raka', 'Agus Salim')

    fitNames(table)

    expect(fields[0].style.fontStretch).toBe('')
    expect(parseFloat(fields[1].style.fontStretch)).toBeLessThanOrEqual(80)
    expect(parseFloat(fields[1].style.fontStretch)).toBeGreaterThan(76)
  })

  it('are set no narrower than 62, and are cut from there on', () => {
    const { table, fields } = board('Christopher Alexander')

    fitNames(table)

    expect(stretches(fields)).toEqual(['62%'])
  })

  it('take their width back when they get shorter', () => {
    const { table, fields } = board('Christopher Alexander')
    fitNames(table)

    fields[0].value = 'Raka'
    fitNames(table)

    expect(stretches(fields)).toEqual([''])
  })
})
