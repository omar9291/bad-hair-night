// The own player: walks on the own machine, so there is no lag. Pure numbers, no three.js, so the walk test runs in Node too.
import { SOLID, MIRROR, CHAIRS, EYE, WALK, RUN, RADIUS } from './data.js'
const clamp = (v, a, b) => v < a ? a : v > b ? b : v, ease = k => k * k * (3 - 2 * k), LOOK = 1.45
export const mirrorX = m => { const s = MIRROR.spots, a = s[m?.from] ?? s.P, b = s[m?.at] ?? s.P; return a + (b - a) * ease(clamp(m?.k ?? 1, 0, 1)) }
export const mirrorBox = x => [x - MIRROR.w / 2 - .08, MIRROR.z - .22, x + MIRROR.w / 2 + .08, MIRROR.z + .13]
// a seated customer: a bit wider than the chair, the knees stick out to the mirror
const seatBox = c => [c.x - .38, c.z - .5, c.x + .38, c.z + .38]
export function moving(state) { const l = state?.mirror ? [mirrorBox(mirrorX(state.mirror))] : []; for (const g of state?.guests || []) if (g.st === 'sit' && CHAIRS[g.chair]) l.push(seatBox(CHAIRS[g.chair])); return l }

// pushes a circle out of a box. Corners push away at an angle, that is what lets the player slide around them
function out(p, b, r) {
  const cx = clamp(p.x, b[0], b[2]), cz = clamp(p.z, b[1], b[3]), dx = p.x - cx, dz = p.z - cz, d2 = dx * dx + dz * dz; if (d2 >= r * r) return false
  if (d2 > 1e-10) { const d = Math.sqrt(d2), k = (r - d) / d; p.x += dx * k; p.z += dz * k; return true }
  const l = p.x - b[0], w = b[2] - p.x, n = p.z - b[1], s = b[3] - p.z, m = Math.min(l, w, n, s); if (m === l) p.x = b[0] - r; else if (m === w) p.x = b[2] + r; else if (m === n) p.z = b[1] - r; else p.z = b[3] + r; return true
}
const E = 1e-4
export const free = (x, z, list, r = RADIUS) => { for (const b of list) { const dx = x - clamp(x, b[0], b[2]), dz = z - clamp(z, b[1], b[3]); if (dx * dx + dz * dz < (r - E) * (r - E)) return false } return x > -5 && x < 9 && z > -4 && z < 4 }
const side = (x, z) => x > 5.1 ? 1 : 0
// the nearest spot where a player fits, on the same side of the wall
export function rescue(x, z, list) {
  for (let r = .04; r < 3.5; r += .06) for (let i = 0, n = 10 + Math.ceil(r * 14); i < n; i++) { const a = i / n * 6.2832, X = x + Math.cos(a) * r, Z = z + Math.sin(a) * r; if (side(X, Z) === side(x, z) && free(X, Z, list)) return [X, Z] }
  return [0, 2.6]
}
// one step with sliding. p = { x, z } is changed. Never ends inside something
export function walk(p, dx, dz, list) {
  const n = Math.max(1, Math.ceil(Math.hypot(dx, dz) / .07)), q = { x: p.x, z: p.z }
  for (let i = 0; i < n; i++) {
    q.x += dx / n; q.z += dz / n; for (let k = 0; k < 6; k++) { let hit = false; for (const b of list) hit = out(q, b, RADIUS) || hit; if (!hit) break }
    if (!free(q.x, q.z, list)) { if (free(p.x, p.z, list)) { q.x = p.x; q.z = p.z; break } const f = rescue(p.x, p.z, list); q.x = f[0]; q.z = f[1] }   // squeezed in, or the mirror rolled over the spot
    p.x = q.x; p.z = q.z
  }
}

export function makePlayer() {
  const P = { me: { x: 0, z: 2.6, yaw: 0, pitch: 0, run: false }, vx: 0, vz: 0, sens: 1, bob: 1, eye: EYE, roll: 0, tilt: 0, sway: 0, peek: 0, speed: 0, how: 'up', drag: 1, dx: 0, dz: 0, phase: 0, cause: null }
  let t = 0, slip = 0, k = 0
  P.place = (x, z, yaw = 0) => { const m = P.me; m.x = x; m.z = z; m.yaw = yaw; m.pitch = 0; m.run = false; P.vx = P.vz = P.dx = P.dz = P.peek = P.speed = P.roll = P.tilt = P.sway = t = slip = k = 0; P.how = 'up'; P.eye = EYE }
  // inp = { move: [right, forward], look: [right, down] in radians, run }, mine = the own entry in state.players
  P.step = (dt, inp, state, mine) => {
    const m = P.me, list = [...SOLID, ...moving(state)], down = !!mine?.down, s = +mine?.slip || 0; t += dt
    if (down && P.how !== 'down') { P.how = 'down'; P.cause = mine.down.cause; t = 0; P.peek = 0 } else if (!down && P.how === 'down') { P.how = 'up'; t = 0 } if (s > 0 && slip <= 0) P.fall = 0; slip = s
    const on = !down && s <= 0, lx = inp.look[0] * P.sens * P.drag, ly = inp.look[1] * P.sens * P.drag
    if (on) { m.yaw -= lx; m.pitch = clamp(m.pitch - ly, -LOOK, LOOK); m.yaw -= 2 * Math.PI * Math.round(m.yaw / (2 * Math.PI)) } else P.peek = clamp(P.peek - lx, -.8, .8)
    let x = on ? inp.move[0] : 0, z = on ? inp.move[1] : 0; const l = Math.hypot(x, z); if (l > 1) { x /= l; z /= l }
    m.run = on && !!inp.run && l > .1; const v = m.run ? RUN : WALK, sn = Math.sin(m.yaw), cs = Math.cos(m.yaw), a = 1 - Math.exp(-dt * (s > 0 ? 6.5 : 13))     // the rules keep a fallen player where he fell, so he slides less than a metre
    P.vx += ((x * cs - z * sn) * v - P.vx) * a; P.vz += ((-x * sn - z * cs) * v - P.vz) * a; if (down) P.vx = P.vz = 0
    const ox = m.x, oz = m.z; walk(m, P.vx * dt, P.vz * dt, list); const gx = m.x - ox, gz = m.z - oz, far = Math.hypot(gx, gz); P.speed += ((dt > 0 ? Math.min(far / dt, RUN) : 0) - P.speed) * (1 - Math.exp(-dt * 10))
    // pushed far in one frame (the mirror rolled in): the eye follows softly
    if (far > .25) { P.dx -= gx; P.dz -= gz } const e = Math.exp(-dt * 9); P.dx *= e; P.dz *= e
    // the eye: a small walk bob, the fall, getting up
    P.phase += P.speed * dt * (m.run ? 2.15 : 2.5); const amp = P.bob * Math.min(1, P.speed / WALK) * (m.run ? 1.5 : 1); k += ((down || s > 0 ? 1 : 0) - k) * (1 - Math.exp(-dt * (down || s > 0 ? 40 : 6)))
    if (down || s > 0) {   // fall for 0.45 s, a small bounce, then lie and look up at the lamps
      P.fall = down ? t : (P.fall || 0) + dt; const f = clamp(P.fall / .45, 0, 1), low = s > 0 && !down ? .42 : .24, q = f * f, bounce = f >= 1 ? Math.max(0, Math.sin((P.fall - .45) * 13)) * .05 * Math.exp(-(P.fall - .45) * 7) : 0, stone = P.cause === 'stone' && down
      P.eye = EYE + (low - EYE) * q + bounce; P.roll = (stone ? .5 : .85) * q * (P.fall < .45 ? 1 : 1 - .35 * ease(clamp((P.fall - .45) / .8, 0, 1))); P.tilt = (s > 0 && !down ? .75 : 1.05) * q; P.sway = 0
    } else { P.eye = EYE - k * (EYE - .3) + Math.sin(P.phase * 2) * .013 * amp; P.roll = k * .55 + Math.sin(P.phase) * .0022 * amp; P.tilt = k * .7; P.sway = Math.sin(P.phase) * .011 * amp; P.peek *= Math.exp(-dt * 8) }
    return m
  }
  return P
}
