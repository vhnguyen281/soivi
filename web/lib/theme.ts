export type Theme = "light" | "dark";
export const THEME_KEY = "soivi-theme";

/**
 * Runs in <head> before first paint: the stored choice, else the device setting. Follows the device while the
 * visitor has made no choice. Kept tiny and dependency-free because it is inlined into every page.
 */
export const THEME_SCRIPT = `(function(){try{var k="${THEME_KEY}",d=document.documentElement,m=matchMedia("(prefers-color-scheme: light)");function a(){var s=null;try{s=localStorage.getItem(k)}catch(e){}d.dataset.theme=s==="light"||s==="dark"?s:m.matches?"light":"dark"}a();m.addEventListener("change",function(){var s=null;try{s=localStorage.getItem(k)}catch(e){}if(!s)a()})}catch(e){}})();`;
