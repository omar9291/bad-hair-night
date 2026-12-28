// The game as an app on the phone or computer. Loaded before main.js, because the browser offers it only once, sometimes before the game is ready.
// Chrome, Edge and Android open their own window. Safari and Firefox have no such window, there the screen `install` (ui.js) shows where to press.
const nav = globalThis.navigator, ua = nav?.userAgent || ''
let offer = null, done = false, tellDone = null
const app = () => !!window.deadends || nav.standalone === true || matchMedia('(display-mode: standalone), (display-mode: fullscreen)').matches && !document.fullscreenElement
globalThis.window?.addEventListener('beforeinstallprompt', e => { e.preventDefault(); offer = e; done = false })
globalThis.window?.addEventListener('appinstalled', () => { offer = null; done = true; tellDone?.() })
export const onInstalled = f => { tellDone = f }
// false inside the app and right after installing
export const canInstall = () => !done && !app()
export const how = () => /iP(hone|ad|od)/.test(ua) || nav.platform === 'MacIntel' && nav.maxTouchPoints > 1 ? 'ios' : /Android/.test(ua) ? 'android' : /Firefox\//.test(ua) ? 'firefox' : /Macintosh/.test(ua) && /Safari\//.test(ua) && !/Chrom|Edg/.test(ua) ? 'mac' : 'chrome'
// true = the browser has asked the player, false = it has no window of its own (or a gamepad pressed, which browsers do not accept)
export async function ask() { if (!offer) return false; const e = offer; try { await e.prompt(); offer = null; return true } catch { return false } }
