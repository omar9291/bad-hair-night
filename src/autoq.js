// Automatic picture size. Steps down when the machine misses 60 pictures a second for a while, steps up again when it has air, ignores single stutters.
// When even the smallest picture does not help, the limit is somewhere else (battery saver, 50 Hz screen): back to where it started and leave it.
// a step = [highest pixel density, share of the picture size, quality of mirror and shadows 2..0]
export const STEPS = [[2, 1, 2], [1.5, 1, 2], [1.25, 1, 2], [1, 1, 2], [1, .85, 1], [1, .7, 1], [1, .6, 0]]
// density() = pixels per point of this screen. Steps that give the same picture on this screen are skipped
export function makeAuto(start = 0, steps = STEPS, density = () => globalThis.devicePixelRatio || 1) {
  const a = { i: start, best: 0, off: false, up: false }; let slow = 0, fast = 0, wait = 3, since = 99, sum = 0, n = 0, base = 0
  const kind = i => Math.min(density(), steps[i][0]) * steps[i][1] + steps[i][2] * 10, next = d => { let i = a.i; while (steps[i + d] && kind(i) === kind(a.i)) i += d; return kind(i) === kind(a.i) ? -1 : i }
  const set = i => { a.i = i; slow = fast = since = sum = n = 0; wait = 1; return true }
  a.reset = i => { set(i); base = 0; a.best = 0; a.up = a.off = false }
  // dt = real time of one frame in seconds. Returns true when the step changed
  a.frame = dt => {
    if (a.off || dt > .25) return false
    since += dt; if (wait > 0) { wait -= dt; return false }
    sum += dt; n++; if (dt > 1 / 54) { slow += dt; fast = Math.max(0, fast - dt * 8) } else { slow = Math.max(0, slow - dt * .35); fast += dt }
    if (slow > (a.up && since < 14 ? .6 : 1.8)) {      // a bigger size on trial has to prove itself at once
      const avg = sum / n, i = next(1); if (a.up && since < 14) a.best = i < 0 ? a.i : i; a.up = false; if (!base) base = avg      // the bigger size was too much: never try it again
      if (i < 0) { if (avg > base * .92) { a.off = true; return set(start) } slow = sum = n = 0; return false }
      return set(i) }
    if (fast > 12) { const i = next(-1); if (i >= a.best) { set(i); base = 0; return a.up = true } fast = 0 }
    if (sum > 20) sum = n = 0; return false }
  return a
}
