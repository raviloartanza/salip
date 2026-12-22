import { MATCH_KEY } from '@/store/store'

/**
 * Runs in the head, before the first paint. The page is prerendered as a first visit; a browser that
 * holds a match marks itself, so that the first visit does not flash before the match (globals.css).
 */
export const storedScript = `try{if(localStorage.getItem('${MATCH_KEY}')!==null)document.documentElement.dataset.stored=''}catch{}`
