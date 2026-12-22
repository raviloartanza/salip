export const THEME_STORAGE_KEY = 'salip.theme'

/** `background` of each theme mode, for the places that take no CSS token. */
export const BACKGROUND = { light: '#ebe7df', dark: '#120e0c' } as const

/**
 * Runs in the head, before the first paint, so a stored theme mode never flashes the other one.
 * With nothing stored the CSS follows the system. The meta tag it adds comes before the two that
 * follow the system, so the browser's bars take the stored mode.
 */
export const themeScript = `(()=>{try{var t=localStorage.getItem('${THEME_STORAGE_KEY}');if(t!=='dark'&&t!=='light')return;document.documentElement.dataset.theme=t;var m=document.createElement('meta');m.name='theme-color';m.content=t==='dark'?'${BACKGROUND.dark}':'${BACKGROUND.light}';document.head.prepend(m)}catch{}})()`
