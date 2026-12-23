/** Said by the column response and heard by the cursor, whose level arm grows with the column. */
export const WIDEN = 'salip:widen'

export const widened = (px: number) => window.dispatchEvent(new CustomEvent(WIDEN, { detail: px }))
