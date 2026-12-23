// What a key of the score pad does to the score being written. A score just reached is replaced
// by the next digit, as a selected field would be; "±" keeps it that way, so that "±7" over 10
// writes -7.
export type PadKey = '0' | '1' | '2' | '3' | '4' | '5' | '6' | '7' | '8' | '9' | 'sign' | 'delete'

export type Entry = {
  text: string
  /** Nothing has been written since the cursor arrived. */
  fresh: boolean
  /** "±" was pressed since then, so the sign stays when a digit replaces the score. */
  signed: boolean
}

export function press({ text, fresh, signed }: Entry, key: PadKey): Entry {
  // A score at rest is shown with the minus sign, what is typed has a hyphen.
  const negative = /^[-−]/.test(text)
  if (key === 'sign') {
    return { text: negative ? text.slice(1) : `-${text}`, fresh, signed: fresh }
  }
  if (key === 'delete') {
    return { text: fresh ? '' : text.slice(0, -1), fresh: false, signed: false }
  }
  let base = fresh ? (signed && negative ? '-' : '') : text
  if (base === '0' || base === '-0') base = base.slice(0, -1)
  return { text: base + key, fresh: false, signed: false }
}
