// The game keeps itself up to date. The page: a helper (sw.js, made by tools/publish.sh) fetches a new version in the background. The Mac app: desktop/update.cjs does the same.
// Both switch only on the title screen, never in a room or a night. Stands alone on purpose: when a broken version does not start, this part still brings the next one.
const nav = navigator, sw = nav.serviceWorker, app = window.deadends, wait = ms => new Promise(r => setTimeout(r, ms))
const idle = () => !window.__ready ? performance.now() > 90000 : __game.G.mode === 'title' && __game.ui.screen === 'title' && !document.querySelector('[data-in=code]')?.value
let reg = null, due = false, asked = false, had = !!sw?.controller
// Khaled's page moves to an address of its own. Its helper keeps the old page alive for everyone who played there, and a browser refuses a helper that is redirected, so the page itself has to go over. It asks first: until the new address answers, nothing happens. ?sw=ADDRESS is for the test, on the own computer only
const home = location.hostname === 'khaledhaltam.github.io' ? 'https://play.koproductions.de/bad-hair-night/' : location.hostname === '127.0.0.1' ? new URLSearchParams(location.search).get('sw') : null; let moved = false
const look = async () => { if (home) moved = await fetch(home + 'version.json', { cache: 'no-store' }).then(r => r.json()).then(m => !!m.files, () => false) }
const go = () => { asked = true; reg?.waiting?.postMessage('go') }, check = () => { look(); return reg?.update().catch(() => { }) }
// A friend has a newer version: get it now and come back into the room with the code. true = the page loads again in a moment, false = there is nothing newer
async function fresh(code) {
  if (app) return !!await app.update?.(code); await look(); if (moved) { location.replace(home + '#' + code); return true } if (!reg) return false; await check()
  for (let i = 0; i < 240 && reg.installing; i++) await wait(250); if (!reg.waiting && !due) return false
  history.replaceState(null, '', location.pathname + location.search + '#' + code); if (due) location.reload(); else { go(); for (let i = 0; i < 40 && !due; i++) await wait(100); location.reload() } return true }
window.__update = { idle, check, fresh }
if (!app && sw && (location.protocol === 'https:' || new URLSearchParams(location.search).has('sw')) && !nav.connection?.saveData) {
  sw.addEventListener('controllerchange', () => { if (had || asked) due = true; had = true })
  setInterval(() => { if (!idle()) return; if (moved) { moved = false; location.replace(home + location.hash) } else if (due) { due = false; location.reload() } else if (reg?.waiting) go() }, 1500)
  // the first copy comes after the game has loaded, so it does not slow down the first start
  const start = async () => { for (let i = 0; i < 120 && !window.__ready && !had; i++) await wait(500); reg = await sw.register('./sw.js', { updateViaCache: 'none' }).catch(() => null); check() }
  start(); setInterval(check, 5 * 60e3); document.addEventListener('visibilitychange', () => { if (!document.hidden) check() })
}
