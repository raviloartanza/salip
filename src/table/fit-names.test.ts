// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { fitNames } from './fit-names'

/**
 * Fields 160 px wide, whose letters take 20 px each at width 100 and follow the width set. A space
 * takes what is added to it too, in ems of 40 px.
 */
function board(...names: string[]) {
  const table = document.createElement('table')
  table.innerHTML = names.map(() => '<tr><th><input data-name></th></tr>').join('')
  const fields = [...table.querySelectorAll('input')]
  fields.forEach((field, i) => {
    field.value = names[i]
    Object.defineProperties(field, {
      clientWidth: { get: () => 160, configurable: true },
      scrollWidth: {
        configurable: true,
        get: () => {
          const stretch = parseFloat(field.style.fontStretch || '100')
          const spaces = field.value.split(' ').length - 1
          const added = spaces * 40 * parseFloat(field.style.wordSpacing || '0')
          return Math.max(160, Math.round((field.value.length * 20 * stretch) / 100 + added))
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
    const { table, fields } = board('Raka', 'Aguslimins')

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

  // At width 62 a space is nearly gone, and two words read as one.
  it('widen the space between their words as they narrow, and count it in the fit', () => {
    const { table, fields } = board('Raka', 'Agus Salim', 'Christopher Alexander')

    fitNames(table)

    const [whole, narrowed, narrowest] = fields.map((field) => field.style.wordSpacing)
    expect(whole).toBe('')
    expect(parseFloat(narrowest)).toBeGreaterThanOrEqual(0.1)
    expect(parseFloat(narrowed)).toBeGreaterThan(0)
    expect(parseFloat(narrowed)).toBeLessThan(parseFloat(narrowest))
    expect(fields[1].scrollWidth).toBe(fields[1].clientWidth)
  })

  // A browser gives both widths in whole pixels, and cuts a name for a part of one.
  it('are narrowed where the letters are over their field by less than a pixel', () => {
    const { table, fields } = board('Raka')
    const [field] = fields
    const room = () => 160 - (parseFloat(field.style.borderInlineEndWidth) || 0)
    const letters = () => (160.3 * parseFloat(field.style.fontStretch || '100')) / 100
    Object.defineProperties(field, {
      clientWidth: { get: room, configurable: true },
      scrollWidth: { get: () => Math.max(room(), Math.round(letters())), configurable: true },
    })

    fitNames(table)

    expect(letters()).toBeLessThanOrEqual(160)
    // What the measure was taken with is gone.
    expect(field.style.borderInlineEndWidth).toBe('')
  })

  it('take their width back when they get shorter', () => {
    const { table, fields } = board('Christopher Alexander')
    fitNames(table)

    fields[0].value = 'Raka'
    fitNames(table)

    expect(stretches(fields)).toEqual([''])
  })
})

/** A row's name as the board draws it, in a field 160 px wide that a button can take 44 px of. */
function rows(size: number, ...names: string[]) {
  document.body.innerHTML = `<style>input { font-size: ${size}px }</style><table>${names
    .map(
      () =>
        '<tr><th><div class="name"><input data-name><button class="remove"></button></div></th></tr>',
    )
    .join('')}</table>`
  const table = document.querySelector('table')!
  const fields = [...table.querySelectorAll('input')]
  fields.forEach((field, i) => {
    field.value = names[i]
    const width = () => (field.style.width ? 116 : 160)
    // At 40 px and width 100 a letter takes 20 px.
    const taken = () =>
      (field.value.length * 20 * parseFloat(field.style.fontStretch || '100') *
        parseFloat(field.style.fontSize || String(size))) /
      4000
    Object.defineProperties(field, {
      clientWidth: { get: width },
      scrollWidth: { get: () => Math.max(width(), Math.round(taken())) },
    })
  })
  return { table, fields, whole: () => fields.map((field) => field.scrollWidth <= field.clientWidth) }
}

const sizes = (fields: HTMLInputElement[]) => fields.map((field) => field.style.fontSize)

describe('a name in a row grown large', () => {
  const screen = ({ hovers = false, phone = false } = {}) =>
    vi.stubGlobal('matchMedia', (query: string) => ({
      matches: (hovers && query.includes('hover')) || (phone && query.includes('width')),
    }))
  beforeEach(() => screen())
  afterEach(() => {
    vi.unstubAllGlobals()
    document.body.innerHTML = ''
  })

  it('keeps the size of its row where the narrowest letters have room for it', () => {
    const { table, fields, whole } = rows(56, 'Raka', 'Maharani')

    fitNames(table)

    expect(sizes(fields)).toEqual(['', ''])
    expect(whole()).toEqual([true, true])
  })

  // The names of a board have one size, as those of the Scoreboard do.
  it('is set smaller where they have not, before it is cut, and the others with it', () => {
    const { table, fields, whole } = rows(56, 'Raka', 'Christopher')

    fitNames(table)

    const [short, long] = sizes(fields)
    expect(short).toBe(long)
    expect(parseFloat(long)).toBeLessThan(56)
    expect(parseFloat(long)).toBeGreaterThan(40)
    expect(stretches(fields)[0]).toBe('')
    expect(whole()).toEqual([true, true])
  })

  it('is set no smaller than 28 px, and is cut from there on', () => {
    const { table, fields } = rows(56, 'Christopher Alexander the Great')

    fitNames(table)

    expect(sizes(fields)).toEqual(['28px'])
    expect(stretches(fields)).toEqual(['62%'])
  })

  // 40 px would cut it, and a phone's or a tablet's column has no room for more.
  it('goes under 40 px before it is cut', () => {
    const { table, fields, whole } = rows(56, 'Christopher Alex')

    fitNames(table)

    expect(parseFloat(sizes(fields)[0])).toBeLessThan(40)
    expect(whole()).toEqual([true])
  })

  it('is set no smaller than 20 px on a phone', () => {
    screen({ phone: true })
    const { table, fields } = rows(32, 'Christopher Alexander the Great of Macedon')

    fitNames(table)

    expect(sizes(fields)).toEqual(['20px'])
  })

  it('takes no size under the one its row gives it, where that is under 28 px', () => {
    const { table, fields } = rows(24, 'Christopher Alexander the Great')

    fitNames(table)

    expect(parseFloat(sizes(fields)[0] || '24')).toBe(24)
  })

  // A rank on a phone is no larger than the names (DESIGN.md, Typography).
  it('says the size the names have come to, which a rank on a phone keeps to', () => {
    screen({ phone: true })
    const { table, fields } = rows(32, 'Raka', 'Christopher Alexander')

    fitNames(table)

    expect(table.style.getPropertyValue('--names')).toBe(sizes(fields)[0])

    fields[1].value = 'Dina'
    fitNames(table)

    expect(table.style.getPropertyValue('--names')).toBe('')
  })

  it('leaves room for the button that a hovering pointer brings to its row', () => {
    screen({ hovers: true })
    const { table, fields } = rows(56, 'Maharani')

    fitNames(table)

    // With the button shown the field is 116 px wide.
    fields[0].style.width = '116px'
    fields[0].style.fontStretch = '62%'
    expect(fields[0].scrollWidth).toBeLessThanOrEqual(fields[0].clientWidth)
    expect(parseFloat(sizes(fields)[0])).toBeGreaterThanOrEqual(40)
  })

  it('takes the size of its row back when it gets shorter', () => {
    const { table, fields } = rows(56, 'Christopher Alexander')
    fitNames(table)

    fields[0].value = 'Raka'
    fitNames(table)

    expect(sizes(fields)).toEqual([''])
  })
})
