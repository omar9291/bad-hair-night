// One session = one salon with 1 to 4 people: room, night, results, back to the room. The host runs the sim, guests send wishes and poses and get snapshots and events.
// Alone nothing here touches the network. Every packet of a night carries its match number, the state travels nested, never spread into the message.
import { VERSION, TICK, NIGHTS, LEVELS, UPGRADES, LOOKS } from './data.js'
import { makeSim } from './sim.js'
import { makeNet, makeClock, cleanCode, newCode, newId, copy, diff, patch } from './net.js'
import { makeVoice } from './voice.js'
const MAX = 4, SNAP = 1000 / 15, BEHIND = 120, FRIEND = 100, FULL = 2000, SILENCE = 9000, GRACE = 7000, HOME = 'deadends.back', PID = 'deadends.pid'
const clamp = (v, a, b) => Math.max(a, Math.min(b, v)), num = v => typeof v === 'number' && Number.isFinite(v), mix = (a, b, k) => a + (b - a) * k, turn = (a, b, k) => a + (((b - a + Math.PI) % (2 * Math.PI) + 2 * Math.PI) % (2 * Math.PI) - Math.PI) * k
const clock = () => performance.now(), no = why => ({ ok: false, why }), stopped = () => Object.assign(new Error('Stopped.'), { code: 'stopped' })
// names come from strangers: no control or invisible characters, nothing that opens a tag, at most 14 characters
export const cleanName = s => [...String(s ?? '').normalize('NFC').replace(/<[^<>]*>/g, '').replace(/[\p{C}\p{Zl}\p{Zp}<>&"`]/gu, '').replace(/\s+/g, ' ').trim()].slice(0, 14).join('').trim()
const lookOf = v => Number.isInteger(v) && v >= 0 && v < LOOKS.length ? v : 0, levelOk = l => typeof l === 'string' && Object.hasOwn(LEVELS, l), nightOf = n => n === 'overtime' ? n : clamp(n | 0, 0, NIGHTS.length - 1)
function cleanAct(a) {     // the sim decides what is allowed, here only the shape is checked
  if (!a || typeof a !== 'object' || typeof a.a !== 'string' || a.a.length > 12) return null; const o = { a: a.a }
  for (const k of ['g', 's', 'p', 'dye', 'dir', 'w', 'x', 'y', 'z']) if (num(a[k]) || typeof a[k] === 'string' && a[k].length < 24) o[k] = a[k]
  for (const k of ['tool', 'via']) if (typeof a[k] === 'string' && a[k].length < 16) o[k] = a[k]; if (typeof a.on === 'boolean') o.on = a.on; return o
}
const poseIn = p => Array.isArray(p) && p.length > 5 && p.every(num) ? { x: clamp(p[0], -30, 30), z: clamp(p[1], -30, 30), yaw: p[2], pitch: clamp(p[3], -2, 2), run: !!p[4], mic: clamp(p[5], 0, 1) } : null
const poseOut = (o, mic) => [o.x, o.z, o.yaw, o.pitch, o.run ? 1 : 0, mic].map(v => Math.round(v * 1000) / 1000)

// ---------- smooth pictures between two moments ----------
const moving = s => { const p = {}, g = {}; for (const i in s.players) { const q = s.players[i]; p[i] = [q.x, q.z, q.yaw, q.pitch] } for (const q of s.guests || []) g[q.id] = [q.x, q.z, q.yaw, q.head || 0]; return { p, g, t: s.t, clock: s.clock, blinds: s.blinds, mirror: s.mirror && { ...s.mirror } } }
function between(q, a, b, k, name4) {
  if (!a || !b) return { ...q }; const far = Math.abs(a[0] - b[0]) + Math.abs(a[1] - b[1]) > 2.5, j = far ? 1 : k      // a jump that far is no walk
  return { ...q, x: mix(a[0], b[0], j), z: mix(a[1], b[1], j), yaw: turn(a[2], b[2], j), [name4]: name4 === 'head' ? turn(a[3], b[3], j) : mix(a[3], b[3], j) }
}
// everything that moves comes from the two moments, everything else (hair, tools, lights, mood) is the newest known
function blend(s, A, B, k) {
  const o = { ...s, players: {}, guests: (s.guests || []).map(g => between(g, A.g[g.id], B.g[g.id], k, 'head')) }; for (const i in s.players) o.players[i] = between(s.players[i], A.p[i], B.p[i], k, 'pitch')
  if (num(A.t) && num(B.t)) o.t = mix(A.t, B.t, k); if (num(A.clock) && num(B.clock)) o.clock = mix(A.clock, B.clock, k); if (num(A.blinds) && num(B.blinds)) o.blinds = mix(A.blinds, B.blinds, k)
  if (s.mirror && A.mirror && B.mirror) o.mirror = A.mirror.at === B.mirror.at && A.mirror.from === B.mirror.from ? { ...B.mirror, k: mix(A.mirror.k, B.mirror.k, k) } : { ...B.mirror }; return o
}

// h: onState(state), onEvent(event, state), onLobby(lobby), onError(Error with .code) = the session is over, onVoice({ id: 0..1 }) = who talks, onNote(text) = one sentence that ends nothing
export function makeSession(h = {}) {
  let role = null, era = 0, net = null, id = '', phase = 'room', sim = null, state = null, match = 0, last = 0, acc = 0, paused = false, worker = null, ticker = 0
  let info = { code: '', night: 0, level: 'normal', upgrades: [], tips: 0, open: 0, stars: {} }, mine = { name: '', look: 0, ready: false }, seats = [], own = null, ownRef = null, trail = [], fixT = 0, offT = 0
  const call = (f, ...a) => { try { return h[f]?.(...a) } catch (e) { console.error(f, e) } }, note = t => call('onNote', t), voice = makeVoice({ send: (to, d) => role === 'host' ? toPerson(to, { k: 'v', from: id, d }) : net?.send(up, { k: 'v', to, d }), onLevels: v => call('onVoice', v), onNote: note, onMic: () => tellMe() })
  const store = (k, v) => { try { if (v === undefined) return sessionStorage.getItem(k); if (v === null) sessionStorage.removeItem(k); else sessionStorage.setItem(k, v) } catch { } return null }
  const tell = why => { note(why); return no(why) }      // a button that does nothing without a word looks broken
  const inNight = () => phase !== 'room' && !!state

  // ---------- the room as everybody sees it ----------
  const card = s => ({ id: s.id, name: s.name, look: s.look, ready: s.ready, mic: s.mic, ping: s.ping || 0, away: !!s.away, cn: s.cn, relay: !!s.relay })
  function lobby() {
    if (!role) return null; const players = seats.map(s => ({ ...card(s), talk: voice.levelOf(s.id) > .1 })); return { ...info, upgrades: [...info.upgrades], stars: { ...info.stars }, host: 'p1', me: id, players, phase, match }
  }
  function changed() {     // host: tell everybody. All roles: tell the screens and the voice lines
    if (role === 'host' && net) { const m = JSON.stringify({ k: 'lb', lb: { ...info, phase, match, players: seats.map(card) } }); for (const s of seats) if (s.line) net.send(s.line, m) }
    const far = !!seat(id)?.relay; voice.sync(id, seats.filter(s => s.id !== id && !s.away).map(s => ({ ...card(s), relay: far || !!s.relay }))); call('onLobby', lobby())
  }
  const seat = i => seats.find(s => s.id === i), byLine = l => seats.find(s => s.line === l), toPerson = (i, m, fast) => { const s = seat(i); if (s?.line) net?.send(s.line, m, fast) }
  const freeName = (n, i) => { n = cleanName(n) || LOOKS[seat(i)?.look || 0].name; const taken = q => seats.some(s => s.id !== i && s.name.toLowerCase() === q.toLowerCase()); if (!taken(n)) return n; for (let k = 2; ; k++) { const q = [...n].slice(0, 12).join('').trim() + ' ' + k; if (!taken(q)) return q } }
  const freeLook = (l, i, old) => { l = lookOf(l); const taken = q => seats.some(s => s.id !== i && s.look === q); if (!taken(l)) return l; if (old !== undefined && !taken(old)) return old; for (let q = 0; q < LOOKS.length; q++) if (!taken(q)) return q; return l }
  function dress(s, m) { s.look = freeLook(m.look, s.id, s.look); s.name = freeName(m.name, s.id); s.mic = !!m.mic; if (typeof m.ready === 'boolean') s.ready = m.ready }
  function setMe(o = {}) { if ('name' in o) mine.name = cleanName(o.name); if ('look' in o) mine.look = lookOf(o.look); if ('ready' in o) mine.ready = !!o.ready; tellMe() }
  function tellMe() { const m = { ...mine, mic: voice.on }; if (role === 'host' || role === 'solo') { dress(seat(id), m); changed() } else if (role === 'guest' && up) net?.send(up, { k: 'me', ...m }) }
  const boss = what => role === 'host' || role === 'solo' ? null : tell(role ? `Only the host can ${what}.` : 'No room is open.')
  function setNight(n) { const b = boss('pick the night'); if (b) return b; info.night = nightOf(n); changed(); return { ok: true } }
  function setLevel(l) { if (!levelOk(l)) return no('Unknown difficulty.'); if (role === 'guest') { net?.send(up, { k: 'lv', l }); return { ok: true } } if (!role) return no('No room is open.'); info.level = l; changed(); return { ok: true } }
  function setSave(o = {}) {     // the progress of the host. It is his salon, guests see it and do not change it
    if (num(o.tips)) info.tips = Math.max(0, Math.round(o.tips)); if (Array.isArray(o.upgrades)) info.upgrades = UPGRADES.map(u => u.id).filter(u => o.upgrades.includes(u)); if (num(o.open)) { info.open = o.open; if ((info.night === 'overtime' ? NIGHTS.length : info.night) > o.open) info.night = nightOf(o.open) } if (o.stars && typeof o.stars === 'object') info.stars = { ...o.stars }; if (role === 'host' || role === 'solo') changed()
  }
  function buy(i) { const b = boss('buy things for the salon'); if (b) return b; const u = UPGRADES.find(u => u.id === i); if (!u) return tell('That is not for sale.'); if (info.upgrades.includes(i)) return tell('You have that already.'); if (info.tips < u.cost) return tell(`That costs ${u.cost}. You have ${info.tips}.`); info.tips -= u.cost; info.upgrades = [...info.upgrades, i]; changed(); return { ok: true } }

  // ---------- open, join, leave ----------
  function clean() { sim = null; state = null; own = ownRef = null; trail = []; A = B = null; hist.clear(); snaps = []; waiting = []; full = null; people.clear(); banned.clear(); kept.clear(); seats = []; phase = 'room'; up = ''; wanted = ''; paused = false; acc = 0; nextSnap = 0; mine.ready = false; info.code = '' }
  function shut(bye) {     // ends whatever runs, quietly
    era++; trying = false; quit?.(stopped()); quit = null; answered?.nope(stopped()); answered = null; const n = net; net = null; if (n) { if (bye) { if (role === 'host') for (const s of seats) s.line && n.send(s.line, { k: 'by', r: bye }); else if (up) n.send(up, { k: 'by', r: bye }); setTimeout(() => n.close(), 250) } else n.close() }     // a line that closes at once swallows its last message
    voice.hangup(true); role = null; id = ''; clean(); clearInterval(ticker); ticker = 0; worker?.terminate(); worker = null; removeEventListener('pagehide', gone)
  }
  const gone = () => { net?.bye() }
  // A tab in the background gets no frames any more. The timer in a worker goes on, so friends do not freeze when the host looks at something else.
  function beat() {
    last = clock(); addEventListener('pagehide', gone); const go = () => { if (clock() - last > 90) pump() }
    try { const u = URL.createObjectURL(new Blob(['setInterval(()=>postMessage(0),50)'], { type: 'text/javascript' })); worker = new Worker(u); worker.onmessage = go; worker.onerror = () => { worker = null; ticker ||= setInterval(go, 50) }; URL.revokeObjectURL(u) } catch { ticker = setInterval(go, 50) }
  }
  function sit() { id = 'p1'; seats = [{ id, name: '', look: 0, ready: false, mic: false, cn: 1, line: '' }]; dress(seats[0], { ...mine, mic: voice.on }) }
  function solo() { shut('closed'); store(HOME, null); role = 'solo'; sit(); last = clock(); changed(); voice.wake() }
  async function host(code) {
    const m = mine.ready; shut('closed'); mine.ready = m; store(HOME, null); role = 'host'; sit(); matchFrom(); voice.wake(); code = cleanCode(code); const n = net = makeNet({ onMsg: (l, m) => { if (net === n) try { hear(l, m) } catch (e) { console.error('packet', e) } }, onLeave: l => { if (net === n) lostLine(l) }, onNote: note })
    try { info.code = await orQuit(n.host(code.length === 5 ? code : newCode())) } catch (e) { if (net === n) shut(); throw e } beat(); changed(); return info.code
  }
  const matchFrom = () => { match = 1 + Math.floor(Math.random() * 9e5) }     // a new room never continues the numbers of an old one
  let up = '', wanted = '', answered = null, trying = false, quit = null
  const orQuit = p => Promise.race([p, new Promise((_, nope) => { quit = nope })])      // the cancel button does not wait for a slow network
  async function join(code, say) {
    code = cleanCode(code); if (code.length !== 5) throw Object.assign(new Error('A room code has 5 letters.'), { code: 'code' }); const m = mine.ready; shut('leave'); mine.ready = m; role = 'guest'; wanted = code; last = clock(); voice.wake(); const my = era
    try { await enter(code, say, 55000) } catch (e) { if (my === era) { store(HOME, null); shut() } throw e } store(HOME, JSON.stringify([code, Date.now()])); return lobby()
  }
  async function enter(code, say, max) {
    let pid = store(PID); if (!/^[A-Z0-9]{20}$/.test(pid || '')) store(PID, pid = newId())       // the same tab is the same person, also after a reload
    const n = net = makeNet({ onMsg: (l, m) => { if (net === n) try { fromHost(m) } catch (e) { console.error('packet', e) } }, onLeave: () => { if (net === n) lostHost() } }), stop = () => net !== n
    let l; try { l = await orQuit(n.join(code, say, stop, max)) } catch (e) { if (stop()) throw stopped(); net = null; throw e } if (stop()) { n.close(); throw stopped() }
    if (!worker && !ticker) beat(); heard = clock(); up = l; let t = 0, end = 0, w = null
    try { await new Promise((ok, nope) => { answered = w = { ok, nope }; const hello = () => n.send(l, { k: 'hi', v: VERSION, pid, ...mine, mic: voice.on }); hello(); t = setInterval(hello, 900); end = setTimeout(() => nope(new Error('The host does not answer. Try again.')), 10000) }) } catch (e) { if (net === n) { net = null; up = '' } n.close(); throw e } finally { clearInterval(t); clearTimeout(end); if (answered === w) answered = null }      // a newer try owns these by now, when this one was given up
  }
  // the title screen calls leave() at the start of the game, too. Without a role the room from before a reload stays known
  function leave() { if (role) store(HOME, null); voice.rest(); shut(role === 'host' ? 'closed' : 'leave') }
  function over(text, code) { store(HOME, null); voice.rest(); shut(); call('onError', Object.assign(new Error(text), { code })) }

  // ---------- host: people come and go ----------
  const people = new Map(), banned = new Set(), kept = new Map()      // kept: what somebody held when his place was given up
  function hear(line, m) {
    const s = byLine(line); if (!s) { if (m.k === 'hi') hello(line, m); return } s.heard = clock()
    if (m.k === 'p') return pose(s, m); if (m.k === 'a') return wish(s, m); if (m.k === 'pi') { s.ping = num(m.r) ? clamp(Math.round(m.r), 0, 9999) : 0; net.send(line, { k: 'po', t: m.t }, true) }
    else if (m.k === 'hi') { if (clock() - s.greeted > 700) greet(s) } else if (m.k === 'me') { dress(s, m); changed() } else if (m.k === 'lv') { if (levelOk(m.l) && phase !== 'night') { info.level = m.l; changed() } }
    else if (m.k === 'f') { if (m.m === match) s.ack = 0 } else if (m.k === 'v') { if (m.to === id) voice.signal(s.id, m.d); else if (seat(m.to) && JSON.stringify(m.d || 0).length < 20000) toPerson(m.to, { k: 'v', from: s.id, d: m.d }) } else if (m.k === 'by') goodbye(s, m.r === 'leave')
  }
  const refuse = (line, why, code) => { net.send(line, { k: 'no', why, code }); const n = net; setTimeout(() => n.kick(line), 400) }
  function hello(line, m) {
    const pid = typeof m.pid === 'string' ? m.pid.slice(0, 24) : ''; if (m.v !== VERSION) return refuse(line, `Your game has version ${String(m.v).slice(0, 12)}, the host has ${VERSION}. Both need the same one. Reload the page or update the game.`, 'version')
    if (!/^[A-Z0-9]{20}$/.test(pid)) return refuse(line, 'The room did not understand this game.', 'version'); if (banned.has(pid)) return refuse(line, 'The host does not let you in again.', 'kicked')
    let s = seats.find(q => q.pid === pid); if (!s && seats.length >= MAX) return refuse(line, 'This salon is full. Four people work here at most.', 'full')
    if (s?.line) { const old = s.line, n = net; n.send(old, { k: 'by', r: 'twin' }); s.line = ''; setTimeout(() => n.kick(old), 400) }
    if (!s) { const was = people.get(pid), free = ['p2', 'p3', 'p4', 'p5', 'p6', 'p7', 'p8', 'p9'], inUse = new Set([...people.values()]); let i = was && !seat(was) ? was : free.find(q => !seat(q) && !inUse.has(q)) || free.find(q => !seat(q)); for (const [k, v] of people) if (v === i) people.delete(k); people.set(pid, i); s = { id: i, pid, cn: 0, look: undefined, name: '', ready: false }; seats.push(s) }
    s.line = line; s.away = 0; s.cn++; s.heard = clock(); s.relay = net.isRelay(line); s.ack = 0; s.fullAt = 0; s.snapAt = 0; s.track = null; s.greeted = 0; s.calm = 0; dress(s, m); if (phase === 'night') { s.ready = true; if (!sim.state.players[s.id]) { sim.join({ id: s.id, name: s.name, look: s.look }); const k = kept.get(pid), p = sim.state.players[s.id]; if (p && k?.match === match) { p.tool = k.tool; p.dye = k.dye } } } greet(s); changed(); if (phase === 'night') flush()
  }
  function greet(s) { s.greeted = clock(); net.send(s.line, { k: 'in', id: s.id, lb: { ...info, phase, match, players: seats.map(card) } }); if (phase !== 'room' && sim?.state.players[s.id]) sendNight(s); else s.watch = false }
  function sendNight(s) { const n = shot(); s.ack = n; s.watch = true; s.fullAt = clock(); net.send(s.line, { k: 'go', m: match, n, at: stepAt, s: hist.get(n) }) }
  function lostLine(line) { const s = byLine(line); if (!s) return; s.line = ''; if (phase === 'night') { s.away = clock(); hush(s); changed() } else away(s) }      // a reload or a short break: the place stays free for a moment
  const hush = s => sim?.pose(s.id, { mic: 0 })      // his last shout would sound in Sheila's ears until his place is free
  function goodbye(s, forGood) { const l = s.line, n = net; if (forGood || phase !== 'night') { s.line = ''; away(s) } else lostLine(l); setTimeout(() => n?.kick(l), 100) }
  function away(s) { seats = seats.filter(q => q !== s); const p = sim?.state.players[s.id]; if (p) { if (s.pid) kept.set(s.pid, { match, tool: p.tool, dye: p.dye }); sim.leave(s.id); flush() } changed() }
  function kick(i) { const b = boss('send people home'); if (b) return b; const s = seat(i); if (!s || i === id) return no('Nobody there.'); if (s.pid) banned.add(s.pid); const l = s.line, n = net; if (l) { n.send(l, { k: 'by', r: 'kick' }); setTimeout(() => n.kick(l), 400) } s.line = ''; away(s); return { ok: true } }

  // ---------- host: the night ----------
  let hist = new Map(), snapN = 0, nextSnap = 0, stepAt = 0, force = false, A = null, B = null
  function start(anyway) {
    const b = boss('start the night'); if (b) return b; if (phase === 'night' && !anyway) return no('The night runs already.'); const late = seats.find(s => s.id !== id && !s.ready && !s.away); if (late && !anyway && phase === 'room') return tell(`Waiting for ${late.name}.`)
    seats = seats.filter(s => s.id === id || s.line); match++; sim = makeSim({ night: info.night, level: info.level, seed: 1 + Math.floor(Math.random() * 2 ** 31), players: seats.map(s => ({ id: s.id, name: s.name, look: s.look })), upgrades: [...info.upgrades], match })
    phase = 'night'; acc = 0; hist.clear(); own = ownRef = null; trail = []; stepAt = last = clock(); paused = false; for (const s of seats) s.track = null; A = B = moving(sim.state); state = blend(sim.state, A, B, 1); for (const s of seats) if (s.line) sendNight(s); mine.ready = false; changed(); call('onState', state); return { ok: true }
  }
  function toLobby() { const b = boss('take everybody back'); if (b) return b; sim = null; state = null; own = ownRef = null; phase = 'room'; for (const s of seats) s.ready = false; mine.ready = false; for (const s of seats.filter(s => s.away)) seats.splice(seats.indexOf(s), 1); changed(); return { ok: true } }
  const shot = () => { hist.set(++snapN, copy(sim.state)); hist.delete(snapN - 40); return snapN }
  function flush() {     // events leave in the tick they happen, and the state that shows them right after
    const l = sim.drain(); if (!l.length) return; const m = JSON.stringify({ k: 'e', m: match, n: snapN + 1, l: copy(l) }); for (const s of seats) if (s.line && s.watch) net?.send(s.line, m); force = true; const x = match; for (const e of l) { if (match !== x || !sim) return; call('onEvent', e, sim.state) }
  }
  function pose(s, m) {
    if (m.m !== match) return; if (num(m.a) && m.a > s.ack && hist.has(m.a)) s.ack = m.a; const p = poseIn(m.p); if (!p || !num(m.t)) return; const t = s.track ||= { clock: makeClock(FRIEND), l: [] }; if (t.l.length && m.t <= t.l.at(-1).t) return; t.clock.see(m.t, clock()); t.l.push({ t: m.t, ...p }); if (t.l.length > 8) t.l.shift()
  }
  // poses arrive in uneven steps. A short delay makes the friend walk evenly, for the sim and for everybody who watches
  function smooth(s, now) { const t = s.track; if (!t?.l.length) return null; const at = t.clock.at(now), i = t.l.findLastIndex(q => q.t <= at); if (i < 0) return t.l[0]; const a = t.l[i], b = t.l[i + 1]; if (!b) return a; const k = (at - a.t) / (b.t - a.t || 1); return { ...a, x: mix(a.x, b.x, k), z: mix(a.z, b.z, k), yaw: turn(a.yaw, b.yaw, k), pitch: mix(a.pitch, b.pitch, k) } }
  function wish(s, m) {
    if (m.m !== match || !sim?.state.players[s.id]) return; const now = clock(); s.calm = Math.max(0, (s.calm || 0) - (now - (s.wishAt || 0)) / 50) + 1; s.wishAt = now; if (s.calm > 30) return       // more than 20 wishes a second is no player
    const a = cleanAct(m.a), p = poseIn(m.p); if (!a) return; if (p) sim.pose(s.id, p)      // judged from where he stood on his own screen
    let r; try { r = sim.act(s.id, a) } catch (e) { console.error('act', e); r = no('') } const q = smooth(s, stepAt); if (p && q) sim.pose(s.id, q); if (r && r.ok === false && r.why) net.send(s.line, { k: 'r', m: match, why: String(r.why).slice(0, 120), a: a.a }); flush()
  }
  function hostTick(now, dt) {
    for (const s of [...seats]) { if (s.line && now - s.heard > SILENCE) { const l = s.line, n = net; lostLine(l); n.kick(l) } if (s.away && now - s.away > GRACE) away(s) }
    if (!sim || paused) return; acc = Math.min(.3, acc + dt); while (acc >= TICK && sim) {
      acc -= TICK; stepAt = now - acc * 1000; placeMe(); for (const s of seats) if (s.line && sim.state.players[s.id]) { const p = smooth(s, stepAt); if (p) sim.pose(s.id, p); if (now - s.heard > 700) hush(s) } sim.step(TICK); A = B; B = moving(sim.state); flush()
      if (sim && phase === 'night' && sim.state.phase !== 'open') { phase = 'over'; for (const s of seats) s.ready = false; changed() }
    }
    if (!sim || !net || !seats.some(s => s.watch && s.line)) return; if (!force && now < nextSnap) return; const due = now >= nextSnap; if (due) nextSnap = now - nextSnap > SNAP ? now + SNAP : nextSnap + SNAP
    const n = shot(), cur = hist.get(n), made = new Map(); for (const s of seats) {
      if (!s.line || !s.watch || s.relay && !force && now - s.snapAt < 95) continue; s.snapAt = now; const base = now - s.fullAt < FULL && s.ack && hist.has(s.ack) ? s.ack : 0; if (!base) s.fullAt = now
      if (!made.has(base)) made.set(base, JSON.stringify({ k: 's', m: match, n, at: Math.round(stepAt * 10) / 10, b: base, s: base ? diff(hist.get(base), cur) || {} : cur })); net.send(s.line, made.get(base), true)
    } force = false
  }

  // ---------- guest ----------
  let snaps = [], waiting = [], full = null, openIn = 0, endAt = 0, ended = 0, heard = 0, pingT = 0, poseT = 0, rtt = 0, shown = 0, askT = 0; const time = { c: makeClock(BEHIND) }
  function fromHost(m) {
    heard = clock()
    if (m.k === 'in' && typeof m.id === 'string') { id = m.id; adopt(m.lb); answered?.ok() } else if (m.k === 'lb') adopt(m.lb)
    else if (m.k === 'no') { const e = Object.assign(new Error(String(m.why).slice(0, 200)), { code: m.code }); if (answered) answered.nope(e); else over(e.message, m.code) }
    else if (m.k === 'go') begin(m); else if (m.k === 's') snapshot(m); else if (m.k === 'e') { if (m.m === match && Array.isArray(m.l)) for (const e of m.l) if (typeof e?.e === 'string') waiting.push({ n: m.n, e, t: heard }) } else if (m.k === 'r') { if (m.m === match) note(String(m.why)) }
    else if (m.k === 'po') { const r = heard - m.t; if (r >= 0) rtt = rtt ? mix(rtt, r, .2) : r } else if (m.k === 'v') voice.signal(m.from, m.d)
    else if (m.k === 'by') { const t = { kick: ['The host sent you home.', 'kicked'], twin: ['You opened the game a second time. This window is out.', 'twin'] }[m.r] || ['The host closed the salon. The night is over for everybody.', 'closed']; if (answered) answered.nope(Object.assign(new Error(t[0]), { code: t[1] })); else over(...t) }
  }
  function adopt(l) {
    if (!l || !Array.isArray(l.players)) return; const was = phase; info = { code: wanted, night: nightOf(l.night), level: levelOk(l.level) ? l.level : 'normal', upgrades: UPGRADES.map(u => u.id).filter(u => Array.isArray(l.upgrades) && l.upgrades.includes(u)), tips: l.tips | 0, open: l.open | 0, stars: Object.fromEntries(Object.entries(l.stars || {}).filter(([, v]) => num(v))) }
    seats = l.players.filter(p => p && typeof p === 'object').slice(0, MAX).map(p => ({ id: String(p.id).slice(0, 4), name: cleanName(p.name), look: lookOf(p.look), ready: !!p.ready, mic: !!p.mic, ping: p.ping | 0, away: !!p.away, cn: p.cn | 0, relay: !!p.relay })); phase = ['room', 'night', 'over'].includes(l.phase) ? l.phase : 'room'; const self = seat(id); if (self) mine.ready = self.ready
    if (phase === 'room' && was !== 'room') { state = null; full = null; snaps = []; waiting = []; own = ownRef = null } changed()
  }
  function begin(m) { if (!m.s?.players) return; match = m.m; time.c = makeClock(BEHIND); snaps = []; waiting = []; own = ownRef = null; trail = []; shown = 0; if (phase === 'room') phase = 'night'; hist.clear(); take(m, m.s); state = blend(full, B, B, 1); call('onState', state) }
  function snapshot(m) {
    if (m.m !== match || !full || !num(m.n) || !num(m.at)) return; let s; if (!m.b) s = m.s; else { const b = hist.get(m.b); try { s = b && patch(b, m.s) } catch { s = null } if (!s) { if (clock() - askT > 250) { askT = clock(); net.send(up, { k: 'f', m: match }) } return } } if (s?.players) take(m, s)
  }
  function take(m, s) {
    hist.set(m.n, s); if (hist.size > 60) hist.delete(hist.keys().next().value); time.c.see(m.at, clock()); if (snaps.length && m.n <= snaps.at(-1).n) return; snaps.push({ n: m.n, at: m.at, v: moving(s) }); if (snaps.length > 12) snaps.shift(); full = s; B = snaps.at(-1).v
  }
  function guestTick(now) {
    if (!net || !up) return; if (now - heard > SILENCE) { const n = net; net = null; n.close(); return lostHost() }
    if (now - pingT > 1000) { pingT = now; net.send(up, { k: 'pi', t: now, r: rtt }, true) }
    if (full && phase !== 'room' && now - poseT >= SNAP - 6) { poseT = now; net.send(up, { k: 'p', m: match, t: Math.round(own?.t ?? now), a: snaps.at(-1)?.n || 0, ...(own ? { p: poseOut(own, voice.level) } : {}) }, true) }
    if (!full || phase === 'room') return; const soon = time.c.at(now), at = shown = shown - soon > 500 ? soon : Math.max(shown, soon); let i = snaps.findLastIndex(s => s.at <= at); const a = snaps[Math.max(0, i)], b = snaps[Math.max(0, i) + 1] || a; state = blend(full, a.v, b.v, b === a ? 1 : clamp((at - a.at) / (b.at - a.at || 1), 0, 1))
    // an event waits for the state that contains it, so nobody hears about a customer who is not there yet
    const n = snaps.at(-1).n; while (waiting.length && (waiting[0].n <= n || now - waiting[0].t > 400)) { const e = waiting.shift().e, x = match; if (e.e === 'won' || e.e === 'lost') { if (ended === match) continue; ended = match } mark(state, now, false); call('onEvent', e, state); if (match !== x || !state) return }
    // the night ended while his line was broken: nobody told him, but his screens wait for that event
    if (full.phase === 'open') { openIn = match; endAt = 0 } else if (openIn === match && ended !== match) { endAt ||= now; if (now - endAt > 1200) { ended = match; call('onEvent', full.phase === 'won' ? { e: 'won', stars: full.results?.stars | 0 } : { e: 'lost', why: full.why }, state) } }
  }
  async function lostHost() {
    if (role !== 'guest') return; if (answered) return answered.nope(new Error('The line to the host broke. Try again.')); if (trying) return; trying = true; up = ''; net = null; const code = wanted, my = era; voice.hangup(); note('The line broke. Trying to come back.')
    const until = clock() + 20000; try { for (;;) { try { await enter(code, null, Math.max(3000, until - clock())); note('You are back.'); return } catch (e) { if (my !== era || e.code === 'stopped') return; if (e.code || clock() > until) return over(e.code ? e.message : 'The host does not answer any more. The night is over.', e.code || 'lost'); await new Promise(r => setTimeout(r, 1200)); if (my !== era) return } } } finally { if (my === era) trying = false }
  }

  // ---------- all roles: my own person, actions, time ----------
  function whereAt(t) { const i = trail.findLastIndex(q => q[0] <= t), a = trail[i], b = trail[i + 1]; if (!a || !b) return null; const k = (t - a[0]) / (b[0] - a[0] || 1); return { x: mix(a[1], b[1], k), z: mix(a[2], b[2], k) } }
  const placeMe = () => { if (own) sim.pose(id, { ...own, ...whereAt(stepAt), mic: voice.level }) }      // where I was at the moment of the tick, so a snapshot fits its time stamp
  function act(a) {
    if (!inNight()) return no('No night is running.'); a = cleanAct(a); if (!a) return no('')
    if (sim) { look(clock()); if (own) sim.pose(id, { ...own, mic: voice.level }); const r = sim.act(id, a) || { ok: true }; placeMe(); flush(); return r }
    if (!net || !up) return no('No line to the host right now.'); look(clock()); net.send(up, { k: 'a', m: match, a, ...(own ? { p: poseOut(own, voice.level) } : {}) }); return { ok: true }
  }
  function poseMine(me) { if (!inNight() || !me || !num(me.x) || !num(me.z)) return; ownRef = me; look(clock()) }
  // The view moves this object in every frame. Reading it every frame gives each position its true time, and only then a friend sees an even walk.
  function look(now) {
    const m = ownRef; if (!m || !num(m.x) || !num(m.z)) return; const o = { t: now, x: m.x, z: m.z, yaw: num(m.yaw) ? m.yaw : 0, pitch: num(m.pitch) ? m.pitch : 0, run: !!m.run }, same = own && own.x === o.x && own.z === o.z
    own = o; if (!same) { trail.push([now, o.x, o.z]); while (trail.length > 2 && now - trail[0][0] > 1200 + rtt) trail.shift() }
  }
  // My own person walks at once on my screen. Only when the host sees me far away from everywhere I was in the last second, I am put where he says.
  function mark(st, now, judge = true) {
    const p = st?.players?.[id]; if (!p || !own) return; const t = (sim ? sim.state : full).players[id]; if (!t) return; let near = Math.hypot(t.x - own.x, t.z - own.z) < 1; if (!near) near = trail.some(q => Math.hypot(t.x - q[1], t.z - q[2]) < 1)
    if (near) offT = 0; else if (judge) offT ||= now; if (offT && now - offT > 300 && now - fixT > 600 + rtt) { fixT = now; offT = 0; own.x = t.x; own.z = t.z; trail = [[now, t.x, t.z]]; if (ownRef) try { ownRef.x = t.x; ownRef.z = t.z } catch { } } p.x = own.x; p.z = own.z; p.yaw = own.yaw; p.pitch = own.pitch
  }
  function pump() {
    const now = clock(), dt = Math.max(0, (now - last) / 1000); last = now; if (!role) return; if (inNight()) look(now); if (dt > 3) { heard = now; for (const s of seats) s.heard = now }      // the computer slept, nobody was silent
    if (role === 'guest') guestTick(now); else hostTick(now, dt); if (sim && state) state = blend(sim.state, A, B, clamp(acc / TICK, 0, 1)); if (state) mark(state, now); voice.frame(now, phase === 'room' ? null : state)
  }
  function frame() { pump(); if (state && phase !== 'room') call('onState', state) }
  return {
    host, join, solo, leave, setMe, setNight, setLevel, setSave, buy, kick, start, again: () => start(true), toLobby, act, pose: poseMine, frame, voice,
    // alone the game stops while the menu is open. With friends the night goes on
    pause(on) { paused = role === 'solo' && !!on; return paused },
    get lobby() { return lobby() }, get state() { return state }, get id() { return id }, get isHost() { return role === 'host' || role === 'solo' }, get role() { return role }, get sim() { return sim },
    get stats() { return { rtt: Math.round(rtt), lag: Math.round(time.c.lag), relay: !!net?.relay, rx: net?.bytes.rx || 0, tx: net?.bytes.tx || 0 } },
    // the room this tab was in before a reload, '' when there is none
    get last() { try { const [c, t] = JSON.parse(store(HOME)); return Date.now() - t < 6e5 ? cleanCode(c) : '' } catch { return '' } }
  }
}
