// Glue: screens, rooms, the frame loop, and what a click means. The host's machine runs the rules (session.js), everybody draws for himself (view.js).
import { VERSION, NIGHTS, COLORS, MONSTERS } from './data.js'
import { makeView } from './view.js'
import { makeSession } from './session.js'
import { makeUI } from './ui.js'
import { dev } from './hud.js'
import { makeAudio } from './audio.js'
import { makeInput } from './input.js'
import { save } from './save.js'
import { canInstall, onInstalled, ask, how } from './install.js'
import { T, setLang } from './lang.js'
const $ = s => document.querySelector(s), Q = new URLSearchParams(location.search), canvas = $('#view'), set = save.settings; setLang(set.lang)
const G = { mode: 'load', solo: false, photos: {}, seen: new Set(save.get('seen', [])), hold: null, back: null, match: null, micAsked: false, pending: null }
let view, s, ui, audio, input, last = performance.now(), poseT = 0
const cleanName = n => String(n || '').replace(/[^\p{L}\p{N} _.-]/gu, '').trim().slice(0, 14)
const me = () => ({ name: cleanName(save.get('name', '')) || 'Stylist', look: save.get('look', 0) })
const progress = () => ({ tips: save.get('tips', 0), upgrades: save.get('upgrades', []), open: save.get('open', 0), stars: save.get('stars', {}) })
const link = code => (/^https?:$/.test(location.protocol) && !/^(localhost|127\.)/.test(location.hostname) ? location.origin + location.pathname : 'code ') + (/^https?:$/.test(location.protocol) && !/^(localhost|127\.)/.test(location.hostname) ? '#' + code : code)

// ---------- screens ----------
function mode(m) { G.mode = m; document.body.dataset.mode = m; if (m !== 'play') { input?.clear(); input?.unlock(); stopHold() } }
// the link to the legal notice names Khaled, so it stands only on the page he runs (and on the own computer, for the tests)
const LEGAL = /(^|\.)koproductions\.de$|^127\.0\.0\.1$/.test(location.hostname)
function title() { s.leave(); G.solo = false; G.match = null; G.pending = null; mode('title'); view.stop(); view.title(0); ui.show('title', { ...me(), desktop: !!window.deadends?.quit, legal: LEGAL, install: canInstall(), version: VERSION }); audio.scene?.('title') }
onInstalled(() => { if (G.mode === 'title' && /^(title|install)$/.test(ui.screen)) { title(); ui.toast('Installed. Look for Frank among your apps.') } })
function room() { mode('room'); view.stop(); view.title(0); drawRoom(); audio.scene?.('title') }
function drawRoom() { const l = s.lobby; if (l) ui.show('room', { ...l, me: s.id, isHost: s.isHost, solo: G.solo, link: l.code ? link(l.code) : '', ...(s.isHost ? progress() : {}) }) }
function play() { mode('play'); s.pause?.(false); ui.show('play', {}); input.lock(); if (dev.touch) navigator.wakeLock?.request('screen').catch(() => { }) }     // who reads the card touches nothing for a while, the screen stays on
function pause() { if (G.mode !== 'play') return; mode('pause'); s.pause?.(true); ui.show('pause', { solo: G.solo, isHost: s.isHost, code: s.lobby?.code }) }
function over(won) {
  const st = s.state; if (!st) return; const r = st.results || {}, night = st.night; mode('over')
  if (s.isHost && (won || night === 'overtime')) { const p = progress(); save.set('tips', p.tips + (st.tips | 0)); { if (night !== 'overtime') save.set('open', Math.max(p.open, Math.min(NIGHTS.length, night + 1))); save.set('stars', { ...p.stars, [night]: Math.max(p.stars[night] || 0, r.stars || 0) }) } s.setSave(progress()) }
  ui.show(won ? 'results' : 'lost', { results: r, night, level: st.level, tips: st.tips, photos: G.photos, isHost: s.isHost, solo: G.solo, why: st.why, next: won && night !== 'overtime' ? (night + 1 < NIGHTS.length ? night + 1 : 'overtime') : null })
}
const fail = (e, to = title) => { console.warn(e); G.after = to; mode('error'); ui.show('error', { text: e?.message || String(e) }) }
// the name comes first, the microphone question second, then the thing the player wanted
function gate(then) {
  if (!cleanName(save.get('name', ''))) { G.pending = then; mode('menu'); return ui.show('name', { ...me(), name: '', then: true }) }
  if (!G.micAsked && set.voiceMode !== 'off' && then !== solo) { G.pending = then; mode('menu'); return ui.show('mic', {}) }
  then()
}
async function host() { try { G.solo = false; mode('wait'); ui.show('wait', { text: 'Opening your salon.' }); s.setMe(me()); s.setSave(progress()); await s.host(); if (G.mode === 'wait') room() } catch (e) { fail(e) } }
async function join(code) { try { G.solo = false; mode('wait'); ui.show('wait', { text: 'Looking for the salon ' + code + '.' }); s.setMe(me()); await s.join(code, t => G.mode === 'wait' && ui.show('wait', { text: t })); if (G.mode === 'wait') s.state && s.state.phase === 'open' ? play() : room() } catch (e) {
  // the host has another version: when his is the newer one, this game gets it and comes back by itself
  if (G.mode === 'wait' && e?.code === 'version' && window.__update) { ui.show('wait', { text: 'Looking for a new version.' }); if (await window.__update.fresh(code).catch(() => false)) return }
  if (G.mode === 'wait' && e?.code !== 'stopped') fail(e) } }
function solo() { G.solo = true; s.setMe({ ...me(), ready: true }); s.setSave(progress()); s.solo(); room() }
const ON = {
  solo: () => gate(solo), host: () => gate(host), join: c => gate(() => join(c)), leave: title, title, quit: () => window.deadends?.quit?.(),
  me: v => { save.set('name', cleanName(v.name)); save.set('look', v.look | 0); s.setMe(me()); if (G.pending) { const t = G.pending; G.pending = null; gate(t) } else if (G.mode === 'room') drawRoom(); else title() },
  mic: async on => { G.micAsked = true; if (on) await s.voice?.ask?.().catch(() => ui.toast('No microphone. You can use the quick words on the keys 1 to 8.')); const t = G.pending; G.pending = null; t ? t() : drawRoom() },
  ready: v => s.setMe({ ready: v }), night: n => s.setNight(n), level: l => s.setLevel(l), kick: id => s.kick(id),
  buy: id => { s.buy(id); const l = s.lobby; if (s.isHost && l) { save.set('tips', l.tips); save.set('upgrades', l.upgrades) } drawRoom() },
  start: () => s.start(), again: () => s.isHost ? s.again() : 0, next: n => { if (!s.isHost) return; s.setNight(n); s.start() }, toroom: () => { if (s.isHost) s.toLobby(); room() },
  resume: () => play(), help: () => { G.back = [G.mode, ui.screen]; mode(G.mode === 'play' ? 'pause' : G.mode); ui.show('help', { seen: [...G.seen] }) }, settings: () => { G.back = [G.mode, ui.screen]; ui.show('settings', { ...set }) },
  install: async () => { if (!await ask()) ui.show('install', { how: how() }) },
  back: () => { if (G.mode === 'error') return (G.after || title)(); const b = G.back; G.back = null; if (b?.[0] === 'pause' || b?.[0] === 'play') { mode('play'); pause() } else if (b?.[0] === 'room') room(); else title() },
  set: o => { const was = set.voiceMode; Object.assign(set, o); save.set('settings', { ...set }); apply(); if (was === 'off' && set.voiceMode !== 'off' && s.lobby && !G.solo) ON.mic(true) }, sound: n => audio.ui(n), mute: v => s.voice?.muteFriend?.(v.id, v.on), volume: v => s.voice?.volume?.(v.id, v.v) }
// muted silences only the game. The friends keep their own volume, so everybody can still talk
function apply() { audio.volume({ master: set.muted ? 0 : set.master, music: set.music, voice: set.voice }); view.setSens(set.sens); view.setFov(set.fov); view.setQuality(set.quality); view.setBob?.(set.bob); view.setFlash?.(set.flash); view.setSigns?.(set.guide !== 'off'); s.voice?.mode?.(set.voiceMode); s.voice?.master?.(set.voice * set.master) }

// ---------- what a button means in the salon ----------
const say = r => { if (r && r.ok === false && r.why) ui.toast(r.why) }
const aimed = () => G.tap || view.aim          // a finger on the thing itself counts instead of the crosshair
function fire() {
  const a = aimed(); if (!a) return
  if (a.type === 'hair') { const r = s.act({ a: 'hair', g: a.id, s: a.slot, via: a.via || 'eye' }); say(r); view.used?.(r?.ok !== false) } else if (a.type === 'puddle') say(s.act({ a: 'dry', p: a.id })); else if (a.type === 'guest' || a.type === 'friend') view.used?.(false); else use()
}
function use() {
  const a = aimed(), st = s.state; if (!a || !st) return; const g = st.guests.find(g => g.id === a.id)
  if (a.type === 'tool') say(s.act({ a: 'take', tool: a.id })); else if (a.type === 'mirror') say(s.act({ a: 'mirror', dir: 1 })); else if (a.type === 'blinds') say(s.act({ a: 'blinds' })); else if (a.type === 'lights') say(s.act({ a: 'lights' }))
  else if (a.type === 'poster') { mode('pause'); ON.help() } else if (a.type === 'bell') s.act({ a: 'ping', ...(a.point || { x: 2.4, y: 1.1, z: 2.75 }) }); else if (a.type === 'puddle') say(s.act({ a: 'dry', p: a.id }))
  else if (g?.st === 'loose') say(s.act({ a: 'back', g: g.id })); else if ((a.type === 'guest' || a.type === 'hair') && g?.st === 'sit' && g.now === 'strike' && ui.learning) ui.toast(g.known ? `Not ready yet. ${MONSTERS[g.kind].name} would walk out angry.` : 'Look at the card in the back room first.')
  else if ((a.type === 'guest' || a.type === 'hair') && g?.st === 'sit') G.hold = { what: 'done', id: g.id, t: 0, need: 1 }; else if (a.type === 'friend') { G.hold = { what: 'revive', id: a.id, t: 0, need: 3 }; say(s.act({ a: 'revive', p: a.id, on: true })) }
}
// A short tap on a thing of the room does what the button would do. Customers and friends need the hand held down, so they are not in here
function tap(x, y) {
  const a = view.at(x, y); if (a.type === 'mirror') return say(s.act({ a: 'mirror', dir: a.side || 1 })); const loose = a.type === 'guest' && s.state?.guests.find(g => g.id === a.id)?.st === 'loose'
  if (loose || /^(hair|puddle|tool|blinds|lights|bell|poster)$/.test(a.type)) { G.tap = a; try { fire() } finally { G.tap = null } if (loose) use() } }
function stopHold() { const h = G.hold; G.hold = null; if (h?.what === 'revive') s?.act({ a: 'revive', p: h.id, on: false }) }
function holding(dt) {
  const h = G.hold, a = view.aim; if (!h) return; if (!a || a.id !== h.id) return stopHold(); h.t += dt
  if (h.what === 'done' && h.t >= h.need) { G.hold = null; say(s.act({ a: 'done', g: h.id })) } else if (h.what === 'revive' && !s.state.players[h.id]?.down) G.hold = null
}
function color() { const p = s.state?.players[s.id]; if (!p) return; if (p.tool !== 'dye') return ui.toast('Take the dye gun first.'); s.act({ a: 'color', dye: p.dye % (COLORS.length - 1) + 1 }) }
const BTN = { fire, use, color, other: () => { if (view.aim?.type === 'mirror') say(s.act({ a: 'mirror', dir: -1 })) }, ping: () => { const p = view.aim?.point || view.point?.(); if (p) s.act({ a: 'ping', x: p.x, y: p.y, z: p.z }) }, talk: () => s.voice?.talk?.(true), mute: () => { const m = s.voice?.mute?.(); G.micOff = !!m; if (m !== undefined) ui.toast(m ? 'Your microphone is off.' : 'Your microphone is on.') }, sound: () => ui.sound(), list: () => ui.list?.(true), pause }

// ---------- events ----------
async function onEvent(e, st) {
  view.event(e, st); audio.event(e, st, view.me); ui.event(e, st)
  if (e.e === 'arrive' && !G.seen.has(e.kind)) { G.seen.add(e.kind); save.set('seen', [...G.seen]) }
  if (e.e === 'say') ui.word?.(e.p, e.w); if (e.e === 'down' && e.p === s.id) input.buzz(400, 1); if (e.e === 'cut' && e.by === s.id) input.buzz(40, .35)
  if (e.e === 'finish' && e.grade !== 'strike' || e.e === 'finish' && e.hair) { const m = G.match; try { const url = await view.photo(e.kind, e.hair, e.style, e.grade); if (m === G.match) G.photos[e.g] = url; view.hang?.(url); save.addPhoto?.({ url, kind: e.kind, style: e.style, grade: e.grade, night: st.night, date: new Date().toISOString().slice(0, 10) }) } catch (x) { console.warn('photo', x) } }
  if (e.e === 'won' || e.e === 'lost') { const m = G.match; setTimeout(() => { if (G.match === m && (G.mode === 'play' || G.mode === 'pause')) over(e.e === 'won') }, e.e === 'won' ? 2600 : 2000) }
}
function onState(st) { if (!st || st.phase !== 'open' || G.match === st.match) return; if (G.mode === 'title' || G.mode === 'load') return; G.match = st.match; G.photos = {}; view.start(st, s.id); audio.scene?.('salon', st.night); play() }

// ---------- frame loop ----------
const wishCard = g => (g.kind === 'death' ? view.card(null, { slot: g.slot }) : view.card(g.style))?.image      // the same picture as on the wall

function frame(t) {
  requestAnimationFrame(frame); const dt = Math.min(.1, (t - last) / 1000); last = t
  try {
    s.frame(t); const st = s.state, on = G.mode === 'play', i = input.read(dt), live = st && G.match === st.match && G.mode !== 'title' && G.mode !== 'room'
    view.input(on ? i : { move: [0, 0], look: [0, 0], run: false }); if (live) { view.sync(st, s.id, dt); holding(dt); poseT += dt; if (poseT > 1 / 15) { poseT = 0; s.pose(view.me) } ui.hud(st, s.id, view.aim, { hold: G.hold ? Math.min(1, G.hold.t / G.hold.need) : 0, pad: input.pad, free: on && !input.locked && !input.pad && !input.touch, card: wishCard }) }
    input.buttons({ on: on && live && input.touch, aim: view.aim, me: st?.players[s.id], many: st && Object.keys(st.players).length > 1, voice: set.voiceMode, muted: G.micOff, hold: G.hold ? Math.min(1, G.hold.t / G.hold.need) : 0 })
    view.frame(dt); audio.frame(live ? st : null, { ...view.me, id: s.id }, dt); G.err = 0
  } catch (e) { if (!G.err || t - G.err > 3000) console.error(e); G.err ||= t }
}

// ---------- start ----------
async function boot() {
  ui = makeUI({ on: (w, v) => { audio?.unlock(); (ON[w] || (() => console.warn('no handler', w)))(v) } }); ui.show('load', { k: 0, text: 'Sharpening scissors' })
  audio = makeAudio(); view = await makeView(canvas, { onProgress: k => ui.show('load', { k, text: 'Sharpening scissors' }) })
  s = makeSession({ onState, onEvent, onNote: t => ui.toast(t),
    onLobby: () => { if (G.mode === 'room') drawRoom(); else if (['over', 'play', 'pause'].includes(G.mode) && s.lobby?.phase === 'room' && !s.isHost) { G.match = null; room() } }, onError: e => fail(e), onVoice: v => { ui.voice?.(v); audio.talk?.(v) } })
  input = makeInput(canvas, { playing: () => G.mode === 'play', down: b => { audio.unlock(); if (G.mode === 'play') BTN[b]?.(); else if (b === 'pause' && G.mode === 'pause') play() }, up: b => { if (b === 'use') stopHold(); else if (b === 'talk') s.voice?.talk?.(false); else if (b === 'list') ui.list?.(false) }, word: w => s.act({ a: 'say', w }), dye: n => s.act({ a: 'color', dye: n }), tap, changed: () => ui.touch(), unlocked: () => { if (G.mode === 'play' && !Q.has('test')) pause() } })
  addEventListener('resize', () => view.resize?.()); for (const e of ['pointerdown', 'touchend']) addEventListener(e, () => audio.unlock(), { capture: true, passive: true }); apply()     // Safari allows sound only when the finger goes up, and takes it away again after a phone call
  // without a caught mouse nothing else notices that the player went to another app
  document.addEventListener('visibilitychange', () => { if (document.hidden && dev.touch && !Q.has('test')) pause() })
  const code = (location.hash.slice(1) || Q.get('room') || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 5); requestAnimationFrame(frame); title(); if (code.length === 5) { history.replaceState(null, '', location.pathname + location.search); ON.join(code) } else if (s.last) ON.join(s.last)
  window.__game = { G, s, view, ui, audio, ON, BTN }; window.__ready = true
}
boot().catch(e => { console.error(e); const p = $('#boot-error') || document.body.appendChild(Object.assign(document.createElement('p'), { id: 'boot-error' })); p.textContent = T('The game did not start: {err}. Reload the page. If it stays like this, use a current Chrome or Edge.', { err: e?.message || e }) })
