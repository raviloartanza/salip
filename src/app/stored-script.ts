import { MATCH_KEY } from '@/store/store'
import { SCOREBOARD_HASH } from './panel'

/**
 * Runs in the head, before the first paint. The page is prerendered as a first visit on the Table. An
 * address that asks for the Scoreboard marks itself, and so does a browser that holds a match, so
 * that nothing flashes before what belongs there (globals.css).
 */
export const storedScript = `try{var d=document.documentElement.dataset;if(location.hash==='${SCOREBOARD_HASH}')d.scoreboard='';if(localStorage.getItem('${MATCH_KEY}')!==null)d.stored=''}catch{}`
