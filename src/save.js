// What stays on this computer: localStorage deadends.*, one key per thing, JSON.
// Every value is checked on the way in. Broken, missing or foreign data gives the default. A full or blocked storage never stops the game.
import { NIGHTS, UPGRADES, KINDS, LOOKS, STYLES } from './data.js'
const P = 'deadends.', MAX_PHOTOS = 40
export const SETTINGS = { muted: false, master: .8, music: .6, voice: 1, sens: 1, fov: 78, bob: true, flash: true, quality: 'auto', voiceMode: 'open', colorHelp: false, bigText: false, guide: 'first', lang: 'en' }
export const RANGE = { master: [0, 1], music: [0, 1], voice: [0, 1], sens: [.2, 3], fov: [60, 100] }
export const CHOICE = { quality: ['auto', 'low', 'mid', 'high'], voiceMode: ['open', 'push', 'off'], guide: ['first', 'always', 'off'], lang: ['en', 'de'] }
const isObj = v => !!v && typeof v === 'object' && !Array.isArray(v), int = (v, a, b) => Number.isFinite(v) ? Math.max(a, Math.min(b, Math.round(v))) : undefined
const some = (v, all) => Array.isArray(v) ? [...new Set(v.filter(x => all.includes(x)))] : undefined
const isPic = u => typeof u === 'string' && /^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/.test(u)
const text = (v, n) => typeof v === 'string' ? v.slice(0, n) : ''
function settings(v) {
  const o = { ...SETTINGS }; if (isObj(v)) for (const k in SETTINGS) {
    if (RANGE[k]) { if (Number.isFinite(v[k])) o[k] = Math.max(RANGE[k][0], Math.min(RANGE[k][1], v[k])) } else if (CHOICE[k]) { if (CHOICE[k].includes(v[k])) o[k] = v[k] } else if (typeof v[k] === 'boolean') o[k] = v[k] }
  return o
}
const meta = p => isObj(p) && Number.isInteger(p.id) && KINDS.includes(p.kind) ? { id: p.id, kind: p.kind, style: STYLES.some(s => s.id === p.style) ? p.style : '', grade: text(p.grade, 12), night: p.night === 'overtime' ? 'overtime' : int(p.night, 0, NIGHTS.length - 1) ?? 0, date: text(p.date, 10), ...(p.small ? { small: 1 } : {}) } : null
// key -> cleaned value, or undefined when nothing in it is usable
const CHECK = {
  name: v => typeof v === 'string' ? v.replace(/[\u0000-\u001f\u007f<>]/g, '').trim().slice(0, 14) : undefined, look: v => int(v, 0, LOOKS.length - 1), settings,
  tips: v => int(v, 0, 999999), open: v => int(v, 0, NIGHTS.length), upgrades: v => some(v, UPGRADES.map(u => u.id)), seen: v => some(v, KINDS), told: v => some(v, KINDS), done: v => some(v, KINDS), learned: v => int(v, 0, 99),
  stars: v => { if (!isObj(v)) return; const o = {}; for (const k in v) if (k === 'overtime' || NIGHTS[k]) { const n = int(v[k], 0, 3); if (n) o[k] = n } return o },
  album: v => Array.isArray(v) ? v.map(meta).filter(Boolean).slice(-MAX_PHOTOS) : undefined }

export function makeSave(store) {
  const mem = new Map()                       // what did not fit on the disk lives until the page closes
  const read = k => { if (mem.has(k)) return mem.get(k); try { return store?.getItem(P + k) ?? null } catch { return null } }
  const drop = k => { mem.delete(k); try { store?.removeItem(P + k) } catch { } }
  const put = (k, s) => { try { store.setItem(P + k, s); mem.delete(k); return true } catch { return false } }
  const parse = k => { try { const s = read(k); return s === null ? undefined : JSON.parse(s) } catch { return undefined } }
  function get(k, fallback) { let v = parse(k); if (v !== undefined && CHECK[k]) v = CHECK[k](v); return v === undefined || v === null ? fallback : v }
  function set(k, v) {
    if (CHECK[k]) v = CHECK[k](v); if (v === undefined) return false
    if (k === 'settings') Object.assign(live, v)
    const s = JSON.stringify(v); if (put(k, s)) return true
    // progress is worth more than old photos: throw photos out until the new value fits
    while (k !== 'album' && list.length) { drop('photo.' + list.shift().id); put('album', JSON.stringify(list)); if (put(k, s)) return true }
    mem.set(k, s); return false
  }
  const live = settings(parse('settings')), list = (CHECK.album(parse('album')) || []).filter(p => { if (isPic(parse('photo.' + p.id))) return true; drop('photo.' + p.id); return false })
  // photos nobody lists any more (a page closed in the middle of saving) would eat the space forever
  try { const ok = new Set(list.map(p => P + 'photo.' + p.id)); for (const k of Object.keys(store || {})) if (k.startsWith(P + 'photo.') && !ok.has(k)) store.removeItem(k) } catch { }
  let line = Promise.resolve()
  const keep = p => put('photo.' + p.id, JSON.stringify(p.url0))
  async function add({ url, kind, style, grade, night, date }) {
    if (!isPic(url) || !KINDS.includes(kind)) return false
    const p = meta({ id: (list.at(-1)?.id || 0) + 1, kind, style, grade, night, date }); p.url0 = await shrink(url, 480, .84)
    while (list.length >= MAX_PHOTOS) drop('photo.' + list.shift().id)
    let ok = keep(p); if (!ok) { p.url0 = await shrink(p.url0, 240, .74); p.small = 1; ok = keep(p) }
    // still no room: make the older ones small first, then let the oldest go
    for (const o of list.filter(o => !o.small)) { if (ok) break; const u = parse('photo.' + o.id); if (isPic(u)) { const s = await shrink(u, 240, .74); drop('photo.' + o.id); put('photo.' + o.id, JSON.stringify(s)); o.small = 1 } ok = keep(p) }
    while (!ok && list.length) { drop('photo.' + list.shift().id); ok = keep(p) }
    if (!ok) mem.set('photo.' + p.id, JSON.stringify(p.url0)); delete p.url0; list.push(p); set('album', list); return ok
  }
  return {
    get, set, settings: live, addPhoto: p => line = line.then(() => add(p)).catch(e => { console.warn('photo not saved', e); return false }),
    get album() { return list.map(p => ({ ...p, url: parse('photo.' + p.id) })).filter(p => isPic(p.url)) } }
}
// smaller picture as jpeg. Outside the browser, or when the picture is broken, it stays as it is
async function shrink(url, w, q) {
  if (typeof document === 'undefined') return url
  try {
    const i = new Image(); i.src = url; await i.decode(); const k = Math.min(1, w / i.naturalWidth), c = document.createElement('canvas'); c.width = Math.round(i.naturalWidth * k); c.height = Math.round(i.naturalHeight * k)
    const g = c.getContext('2d'); g.fillStyle = '#f4ead3'; g.fillRect(0, 0, c.width, c.height); g.drawImage(i, 0, 0, c.width, c.height); const out = c.toDataURL('image/jpeg', q); return out.length < url.length ? out : url
  } catch { return url }
}
const disk = () => { try { const s = globalThis.localStorage; s.getItem(P); return s } catch { return undefined } }
export const save = makeSave(disk())
