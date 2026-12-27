// Fingers on an iPhone, an iPad or any other touch screen: a stick under the left thumb, the right one looks around, buttons for what the keys do.
// input.js mixes it with keys and gamepad, so main.js sees no difference. `dev.touch` (hud.js) says if the last player input was a finger, the texts and the layout follow it.
import { WORDS, COLORS } from './data.js'
import { tr, onLang } from './lang.js'
import { dev, icon } from './hud.js'
const now = () => performance.now(), clamp = (v, a, b) => v < a ? a : v > b ? b : v
const DEAD = .14, RUN_ON = 1.5, RUN_OFF = 1.22        // running is loud, so the thumb has to leave the ring for it
const TAP_MS = 240, TAP_PX = 11, TURN = .0048        // radians for one pixel at normal speed. Slow fingers turn finer, fast ones further

// h = { down(b), up(b), playing(), word(i), dye(i), tap(x, y), changed() }
export function makeTouch(h) {
  const el = document.getElementById('touch') || document.body.insertBefore(Object.assign(document.createElement('div'), { id: 'touch' }), document.getElementById('hud')); el.hidden = true
  const b = (name, ic, cls = '') => `<button type="button" tabindex="-1" class="tb ${cls}" data-b="${name}">${icon(ic)}</button>`
  el.innerHTML = `<div class="ts" data-t="stick"><i></i></div><div class="t-main">${b('other', 'arrow', 'flip')}${b('use', 'hand')}${b('fire', 'scissors', 'big')}</div>
    <div class="t-dyes" data-t="dyes" hidden>${COLORS.slice(1).map(c => `<button type="button" tabindex="-1" class="tb dye dye-${c.id}" data-dye="${c.id}"><i></i></button>`).join('')}</div>
    <div class="t-top">${b('list', 'book')}${b('pause', 'pause')}</div><div class="t-team" data-t="team" hidden>${b('mic', 'mic')}${b('words', 'say')}${b('ping', 'pin')}</div>
    <div class="t-words" data-t="words" hidden>${WORDS.map((_, i) => `<button type="button" tabindex="-1" data-w="${i}"></button>`).join('')}</div>`
  const turn = document.body.appendChild(Object.assign(document.createElement('div'), { id: 'turn' })), $ = s => el.querySelector(s), B = Object.fromEntries([...el.querySelectorAll('[data-b]')].map(e => [e.dataset.b, e])), stickEl = $('.ts'), knob = stickEl.firstChild, dyes = $('.t-dyes'), team = $('.t-team'), words = $('.t-words'), NAMES = { use: 'Use', other: 'Mirror to the left', fire: 'Use the tool', list: 'Rules', pause: 'Pause', mic: 'Microphone', words: 'Quick words', ping: 'Point at something' }
  const names = () => { for (const k in B) B[k].setAttribute('aria-label', tr(NAMES[k])); [...words.children].forEach((e, i) => { e.textContent = tr(WORDS[i]) }); [...dyes.children].forEach((e, i) => e.setAttribute('aria-label', tr(COLORS[i + 1].name))); turn.innerHTML = `<i>${icon('phone')}</i><b>${tr('Turn your device sideways')}</b><p>${tr('If nothing turns, switch off the rotation lock in the Control Center.')}</p>` }; names(); onLang(names)
  // one entry per finger: what it does, where it began and where it was last
  const fingers = new Map(), move = [0, 0]; let lx = 0, ly = 0, run = false, listOn = false, R = 56, push = false
  const size = () => { R = clamp(Math.min(innerWidth, innerHeight) * .145, 46, 74); stickEl.style.setProperty('--r', R + 'px') }; size(); addEventListener('resize', size)
  const role = r => [...fingers.values()].find(f => f.role === r)

  function stick(f) {
    let dx = f.x - f.bx, dy = f.y - f.by, d = Math.hypot(dx, dy); const far = R * 1.9; if (d > far) { f.bx += dx * (1 - far / d); f.by += dy * (1 - far / d); dx = f.x - f.bx; dy = f.y - f.by; d = far }     // the ring comes along when the thumb wanders off
    const m = clamp((d / R - DEAD) / (.9 - DEAD), 0, 1); run = m > 0 && d > R * (run ? RUN_OFF : RUN_ON); move[0] = d ? dx / d * m : 0; move[1] = d ? -dy / d * m : 0
    const k = Math.min(d, R) / (d || 1); stickEl.style.left = f.bx + 'px'; stickEl.style.top = f.by + 'px'; knob.style.transform = `translate(${(dx * k).toFixed(1)}px,${(dy * k).toFixed(1)}px)`; stickEl.classList.add('on'); stickEl.classList.toggle('run', run) }
  function rest() { move[0] = move[1] = 0; run = false; stickEl.classList.remove('on', 'run'); stickEl.style.left = stickEl.style.top = knob.style.transform = '' }
  const say = on => { words.hidden = !on; B.words.classList.toggle('open', on) }
  function list(on) { if (listOn === on) return; listOn = on; B.list.classList.toggle('open', on); h[on ? 'down' : 'up']('list') }

  function start(e) {
    if (e.pointerType === 'mouse' && e.button) return; e.preventDefault(); if (!h.playing()) return
    const t = e.target.closest?.('button'), f = { x: e.clientX, y: e.clientY, x0: e.clientX, y0: e.clientY, t: now(), at: now(), role: '', el: t, far: 0 }; fingers.set(e.pointerId, f); try { el.setPointerCapture(e.pointerId) } catch { }
    if (t) {
      const d = t.dataset; f.role = 'button'; t.classList.add('press')
      if (d.w) { h.word(+d.w); say(false) } else if (d.dye) h.dye(+d.dye); else if (d.b === 'words') say(words.hidden); else if (d.b === 'list') list(!listOn); else if (d.b === 'mic') { f.b = push ? 'talk' : 'mute'; h.down(f.b) } else { f.b = d.b; f.look = d.b === 'fire'; h.down(d.b) }
      return }
    if (listOn) { list(false); f.role = 'none'; return } if (!words.hidden) say(false)
    if (e.clientX < innerWidth * .42 && !role('stick')) { f.role = 'stick'; f.bx = f.x; f.by = f.y; stick(f) } else f.role = 'look' }
  function moved(e) {
    const f = fingers.get(e.pointerId); if (!f) return; const x = e.clientX, y = e.clientY, dx = x - f.x, dy = y - f.y, t = now(), ms = Math.max(4, t - f.at); f.x = x; f.y = y; f.at = t; f.far = Math.max(f.far, Math.hypot(x - f.x0, y - f.y0))
    if (f.role === 'stick') return stick(f)
    // the finger on the big button may look around too, but a thumb that only rolls a little keeps the aim still
    if (f.role === 'look' || f.look && f.far > TAP_PX) { const k = TURN * clamp(.62 + Math.hypot(dx, dy) / ms * .75, .62, 1.7); lx += dx * k; ly += dy * k * .85 } }
  function end(e) {
    const f = fingers.get(e.pointerId); if (!f) return; fingers.delete(e.pointerId); f.el?.classList.remove('press'); if (f.b) h.up(f.b); if (f.role === 'stick') rest()
    if (e.type === 'pointerup' && (f.role === 'look' || f.role === 'stick') && now() - f.t < TAP_MS && f.far < TAP_PX && h.playing()) h.tap(f.x0, f.y0) }
  el.addEventListener('pointerdown', start); el.addEventListener('pointermove', moved); el.addEventListener('pointerup', end); el.addEventListener('pointercancel', end); el.addEventListener('contextmenu', e => e.preventDefault())
  // Safari: no magnifier, no zoom by double tap, no swipe back from the edge of the screen
  el.addEventListener('touchstart', e => e.preventDefault(), { passive: false }); for (const n of ['gesturestart', 'gesturechange']) document.addEventListener(n, e => e.preventDefault(), { passive: false }); document.addEventListener('touchstart', () => { }, { passive: true })     // the last one wakes up :active
  function clear() { for (const [id, f] of fingers) { f.el?.classList.remove('press'); if (f.b) h.up(f.b); fingers.delete(id) } rest(); lx = ly = 0; list(false); say(false) }

  // ---------- finger or mouse ----------
  function set(on) { if (dev.touch === on) return; dev.touch = on; document.documentElement.classList.toggle('touch', on); clear(); h.changed?.() }
  addEventListener('pointerdown', e => { if (e.pointerType === 'touch') set(true) }, true)
  // A mouse or keys on a laptop with a touch screen. An iPad cannot catch the pointer, there a trackpad works like a finger
  if (!dev.coarse) { addEventListener('pointermove', e => { if (e.pointerType === 'mouse' && (e.movementX || e.movementY)) set(false) }, true); addEventListener('keydown', () => set(false), true) }
  const flat = matchMedia('(orientation: portrait)'); flat.addEventListener?.('change', e => { if (dev.touch && e.matches && h.playing()) h.down('pause') })

  // ---------- every frame: which button does something now ----------
  const cls = (e, k, on) => { const c = e.$k ||= {}; on = !!on; if (c[k] !== on) { c[k] = on; e.classList.toggle(k, on) } }, pic = (e, n) => { if (e.$i !== n) { e.$i = n; e.innerHTML = icon(n) } }, hide = (e, on) => { if (e.hidden !== on) e.hidden = on }
  function frame({ on, aim, me, many, voice, muted, hold }) {
    on = !!on && dev.touch; if (el.hidden === on) { el.hidden = !on; if (!on) clear() } if (!on) return
    const a = me?.down ? '' : aim?.type || '', mirror = a === 'mirror', tool = me?.tool || 'scissors', use = !!a && !/^(none|card|puddle)$/.test(a) && !/^You hold/.test(aim.text)
    pic(B.fire, tool); cls(B.fire, 'can', a === 'hair' || a === 'puddle'); pic(B.use, mirror ? 'arrow' : 'hand'); cls(B.use, 'can', mirror ? aim.right !== false : use); cls(B.use, 'hold', hold > 0); B.use.style.setProperty('--h', Math.round((hold || 0) * 100)); cls(B.other, 'can', mirror && aim.left !== false); cls(B.other, 'show', mirror)
    hide(dyes, tool !== 'dye' || !!me?.down || mirror); if (tool === 'dye') [...dyes.children].forEach((e, i) => cls(e, 'on', i + 1 === me.dye))
    hide(team, !many); if (many) { push = voice === 'push'; hide(B.mic, voice === 'off'); pic(B.mic, muted && !push ? 'micoff' : 'mic') } }
  return { move, frame, clear, get run() { return run }, look() { const r = [lx, ly]; lx = ly = 0; return r }, get on() { return dev.touch }, get busy() { return fingers.size > 0 } }
}
