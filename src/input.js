// Keyboard, mouse, gamepad and fingers (touch.js) become one simple thing: a move vector, a look vector and named buttons.
import { makeTouch } from './touch.js'
const KEY = { KeyW: 'up', ArrowUp: 'up', KeyS: 'down', ArrowDown: 'down', KeyA: 'left', ArrowLeft: 'left', KeyD: 'right', ArrowRight: 'right', ShiftLeft: 'run', ShiftRight: 'run', KeyE: 'use', KeyF: 'use', KeyQ: 'other', KeyR: 'color', KeyT: 'ping', KeyV: 'talk', KeyM: 'mute', KeyN: 'sound', Tab: 'list', Escape: 'pause', KeyP: 'pause' }
const PAD = [[0, 'use'], [2, 'use'], [1, 'other'], [3, 'color'], [7, 'fire'], [5, 'fire'], [6, 'run'], [10, 'run'], [4, 'talk'], [11, 'ping'], [8, 'list'], [9, 'pause']]
const dead = v => Math.abs(v) < .16 ? 0 : (v - Math.sign(v) * .16) / .84
export function makeInput(canvas, h) {
  const held = new Set(), pad = new Set(); let dx = 0, dy = 0, locked = false, lastPad = false, lockT = 0, was = false
  const typing = e => /^(INPUT|TEXTAREA|SELECT)$/.test(e.target?.tagName) && e.target.type !== 'range'
  const down = b => { if (!held.has(b)) { held.add(b); h.down(b) } }, up = b => { if (held.delete(b)) h.up(b) }
  // `pad` keeps the buttons a finger still rests on. Otherwise Start would open the pause and close it one picture later
  const clear = () => { touch.clear(); for (const b of [...held]) up(b) }
  const touch = makeTouch({ ...h, down: b => { lastPad = false; down(b) }, up })
  addEventListener('keydown', e => {
    if (typing(e)) return; const b = KEY[e.code]; lastPad = false
    if (/^Digit[1-8]$/.test(e.code) && !e.repeat && h.playing()) { h.word(+e.code[5] - 1); return }
    if (!b || e.metaKey || e.ctrlKey || e.altKey) return; if (h.playing() && e.code !== 'Escape') e.preventDefault(); if (!e.repeat) down(b) })
  addEventListener('keyup', e => { const b = KEY[e.code]; if (b && !Object.keys(KEY).some(k => KEY[k] === b && k !== e.code && codes.has(k))) up(b) })
  const codes = new Set(); addEventListener('keydown', e => codes.add(e.code), true); addEventListener('keyup', e => codes.delete(e.code), true)
  canvas.addEventListener('mousedown', e => { lastPad = false; if (!h.playing()) return; if (!locked) { lock(); return } e.preventDefault(); down(['fire', 'ping', 'other'][e.button] || 'fire') })
  addEventListener('mouseup', e => up(['fire', 'ping', 'other'][e.button] || 'fire')); addEventListener('contextmenu', e => { if (h.playing()) e.preventDefault() })
  // some browsers report one huge jump right after the pointer is caught
  addEventListener('mousemove', e => { if (locked && Math.abs(e.movementX) < 500 && Math.abs(e.movementY) < 500) { dx += e.movementX; dy += e.movementY } })
  addEventListener('blur', () => { codes.clear(); clear() }); document.addEventListener('visibilitychange', () => { codes.clear(); clear() })
  document.addEventListener('pointerlockchange', () => { const was = locked; locked = document.pointerLockElement === canvas; if (was && !locked) { lockT = performance.now(); clear(); h.unlocked() } })
  // Chrome refuses a new lock for about a second after Escape, so it asks again
  function lock() { if (touch.on || locked || document.pointerLockElement === canvas) return; const go = () => { try { const p = canvas.requestPointerLock({ unadjustedMovement: true }); p?.catch?.(() => { try { canvas.requestPointerLock()?.catch?.(() => { }) } catch { } }) } catch { } }; const w = 1300 - (performance.now() - lockT); if (lockT && w > 0) setTimeout(() => h.playing() && go(), w); go() }
  const unlock = () => { if (document.pointerLockElement) document.exitPointerLock() }
  const out = { move: [0, 0], look: [0, 0], run: false, pad: false, touch: false }
  function read(dt) {
    let x = held.has('right') - held.has('left'), y = held.has('up') - held.has('down'), lx = dx * .0022, ly = dy * .0022, run = held.has('run'); dx = dy = 0
    const p = [...(navigator.getGamepads?.() || [])].find(p => p?.connected && p.axes.length >= 4)
    const back = h.playing() && !was; was = h.playing()     // the press that closed a menu does nothing in the salon
    if (p) {
      const a = dead(p.axes[0]), b = dead(p.axes[1]), c = dead(p.axes[2]), d = dead(p.axes[3]); if (a || b || c || d) lastPad = true
      x += a; y -= b; lx += c * Math.abs(c) * 3.4 * dt; ly += d * Math.abs(d) * 2.4 * dt
      for (const [i, n] of PAD) { const on = p.buttons[i]?.pressed || p.buttons[i]?.value > .45, k = i + n; if (on && !pad.has(k)) { pad.add(k); lastPad = true; if (back ? n === 'run' : h.playing() || n === 'pause') down(n) } else if (!on && pad.delete(k)) up(n) }
      for (const [i, w] of [[14, 0], [15, 1], [12, 2], [13, 3]]) { const on = p.buttons[i]?.pressed, k = 'w' + i; if (on && !pad.has(k)) { pad.add(k); if (h.playing() && !back) h.word(w) } else if (!on) pad.delete(k) }
    }
    const f = touch.look(); x += touch.move[0]; y += touch.move[1]; lx += f[0]; ly += f[1]; run ||= touch.run; if (touch.busy) lastPad = false
    const l = Math.hypot(x, y); if (l > 1) { x /= l; y /= l } out.move[0] = x; out.move[1] = y; out.look[0] = lx; out.look[1] = ly; out.run = run; out.pad = lastPad; out.touch = touch.on && !lastPad; return out
  }
  return { read, lock, unlock, clear, buttons: touch.frame, get touch() { return touch.on && !lastPad }, has: b => held.has(b), get locked() { return locked }, get pad() { return lastPad }, buzz(ms = 90, k = .5) { if (lastPad) for (const p of navigator.getGamepads?.() || []) p?.vibrationActuator?.playEffect?.('dual-rumble', { duration: ms, strongMagnitude: k, weakMagnitude: k * .7 }).catch(() => { }) } }
}
