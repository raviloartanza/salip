export const THEME_STORAGE_KEY = 'salip.theme'

/** `background` of each theme mode, for the places that take no CSS token. */
export const BACKGROUND = { light: '#ebe7df', dark: '#120e0c' } as const

/**
 * Runs in the head, before the first paint, so a stored dark mode never flashes the light one. The
 * page is drawn light whatever the device prefers, so anything else that is stored needs nothing.
 * The meta tag it adds comes before the page's own, so the browser's bars take the dark mode.
 */
export const themeScript = `(()=>{try{if(localStorage.getItem('${THEME_STORAGE_KEY}')!=='dark')return;document.documentElement.dataset.theme='dark';var m=document.createElement('meta');m.name='theme-color';m.content='${BACKGROUND.dark}';m.dataset.mode='';document.head.prepend(m)}catch{}})()`
