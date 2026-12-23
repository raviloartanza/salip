import { MATCH_KEY } from '@/store/store'
import { WINDOW_KEY } from './app-window'

/**
 * Runs in the head, before the first paint. The page is prerendered as a first visit on the
 * Scoreboard. A browser that holds a match marks itself, and so does one that was on the Table, so
 * that nothing flashes before what belongs there (globals.css).
 */
export const storedScript = `(()=>{var d=document.documentElement.dataset;try{if(sessionStorage.getItem('${WINDOW_KEY}')==='table')d.table=''}catch{}try{if(localStorage.getItem('${MATCH_KEY}')!==null)d.stored=''}catch{}})()`
