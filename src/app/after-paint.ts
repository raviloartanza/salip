/**
 * Runs `work` once the answer to a press is on the screen: the question gone, the button let go.
 * Ending, reopening, and replacing a match redraw a whole board, which on a phone takes longer than
 * a press may go unanswered.
 */
export const afterPaint = (work: () => void) => void requestAnimationFrame(() => setTimeout(work))
