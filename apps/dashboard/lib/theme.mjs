// One light and one dark theme. The choice stays in the browser under the key of the old dashboard, so it
// survives the move: midnight is dark, and white, sage and sand are light. With no choice, the system decides.
export const THEME_KEY = 'lm-app-theme';

/** @returns {'light' | 'dark' | null} */
export const savedTheme = (value) => (value === 'midnight' ? 'dark' : value ? 'light' : null);

export const storedValue = (theme) => (theme === 'dark' ? 'midnight' : 'white');

/** Runs in the page head before the first paint, so a saved dark theme never flashes white. */
export const THEME_BOOT = `try{var t=localStorage.getItem('${THEME_KEY}');if(t)document.documentElement.dataset.theme=t==='midnight'?'dark':'light'}catch(e){}`;
