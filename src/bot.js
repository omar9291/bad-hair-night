// BAD HAIR NIGHT: stand-in players for the balance table and for filling a team. A bot walks, looks, reacts late, mishears and forgets.
// It knows a wish only after somebody stood at the card and the time to describe it has passed.
// mate: true = it plays beside a real person (tools/friend.mjs): it leaves him his customer, stays at the card for him and does not mishear. mate: 'quiet' = the same without talking, so he does not wait at the card.
import { WALK, RUN, EYE, SEAT_HEAD, MIRROR, PLACES, TOOLS, GROUPS, SLOTS, MONSTERS, GRADES, styleOf, USE } from './data.js'
import { makeRng, clamp, wrap, dist, yawTo, walk, isFree, slotDir, mirrorX, readsCard, looksAtFace, seesGuest, sight, freshHair, scoreHair, screamFar, LEAST } from './sim.js'

const GROUP = Object.keys(GROUPS), LEFTRIGHT = { left: 'right', right: 'left' }
const FLEE = [{ x: 6.4, z: -1.8 }, { x: 8, z: -1.2 }, { x: -4.2, z: 3.4 }, { x: 4.4, z: 3.4 }, { x: 0, z: 3.4 }]
const GAPS = [{ x: -1.35, z: -1.32 }, { x: 1.35, z: -1.32 }, { x: 3.85, z: -1.32 }, { x: -4, z: -1.32 }]      // beside the chairs, never in front of a face

export function makeBot({ skill = .5, role = 'solo', seed = 0, mate = false } = {}) {
  skill = .02 + .75 * clamp(skill, 0, 1)                                       // nobody is perfect: 1 is a team that plays every evening
  const dull = 1 - skill, know = new Map(), alarms = new Map(), lessons = {}
  let rng, S, id, me, pos, task = null, think = 0, ready = 0, aim = null, hold = 0, pause = 0, talk = 0, mic = 0, out, avert = 1, lastStone = 0, reviving = null, walkEye = false, sore = 0, mindful = true, shout = 0, fallen = 0
  const rnd = (a, b) => a + (b - a) * rng(), chance = p => rng() < p
  const sitting = () => S.guests.filter(g => g.st === 'sit'), others = () => Object.entries(S.players).filter(([i, p]) => i !== id && !p.down).map(([, p]) => p)
  const green = () => 1 + dull * .2 * Math.max(0, 3 - (S.night === 'overtime' ? 3 : S.night))        // in the first nights nobody knows the tools and the words yet
  const solo = () => S.solo, quiet = () => S.guests.some(g => g.kind === 'banshee' && g.st === 'sit')
  const far = (p, to) => dist(p, to) + (p.x > 5.1 !== to.x > 5.1 ? 3 : 0)

  // ---------- what the bot knows ----------
  const wish = g => { let k = know.get(g.id); if (!k) know.set(g.id, k = { info: 0, plan: Array(18).fill(null), seen: 0, checked: false, scares: 0, risk: chance(dull * .45), careful: true, base: g.style ? scoreHair(freshHair(g.kind), g.style) : 0 }); return k }
  function learn(g, k, i) {
    if (g.kind === 'death') { k.plan = SLOTS.map((_, s) => ({ len: s === g.slot ? 0 : 3, col: 0, puff: 0 })); if (!mate && chance(.1 + dull * .12)) { const s = MONSTERS.death.slots.find(s => s !== g.slot); k.plan[g.slot].len = 3; k.plan[s].len = 0 } return }
    const w = styleOf(g.style), name = GROUP[i], swap = !mate && !k.checked && LEFTRIGHT[name] && chance(dull * .06), from = swap ? GROUPS[LEFTRIGHT[name]] : GROUPS[name]
    GROUPS[name].forEach((s, n) => { k.plan[s] = { len: w.len[from[n]], col: w.col[from[n]], puff: w.puff[from[n]] } })
    if (!mate && !k.checked && chance(dull * .16 * w.hard)) { const p = k.plan[GROUPS[name][Math.floor(rng() * from.length)]]; p.len = clamp(p.len + (chance(.5) ? 1 : -1), 0, 3) }
  }
  const todo = (g, k) => {
    const a = []; if (g.kind === 'death') { if (g.hair.filter(h => h[0]).length === 3) SLOTS.forEach((_, s) => { if (k.plan[s] && !k.plan[s].len && g.hair[s][0]) a.push({ s, tool: 'scissors' }) }); return a }
    g.hair.forEach(([len, col, puff, wet], s) => { const w = k.plan[s]
      if (wet) return a.push({ s, tool: 'dryer' }); if (!w) return
      if (len > w.len) a.push({ s, tool: 'scissors' }); else if (len < w.len) a.push({ s, tool: 'tonic' })
      if (w.len && len) { if (col !== w.col) a.push({ s, tool: 'dye', dye: w.col }); if (puff !== w.puff) a.push({ s, tool: 'dryer' }) } })
    // Nobody walks to the rack for one hair that is a little too short.
    const t = a.filter(j => j.tool === 'tonic'); return t.length && t.length <= 1 + dull * 3 && me.tool !== 'tonic' ? a.filter(j => j.tool !== 'tonic') : a
  }
  const open = (g, k) => GROUP.filter(n => GROUPS[n].some(s => k.plan[s] && todoSlot(g, k, s))).length
  const todoSlot = (g, k, s) => { const [len, col, puff] = g.hair[s], w = k.plan[s]; return len > w.len || w.len && len && (col !== w.col || puff !== w.puff) }
  const memory = 2 + Math.round(4 * skill)                                    // so many parts of a head fit into one mind
  const nextWish = () => sitting().find(g => { const k = wish(g); return k.info < 1 && (!solo() || g.kind === 'death' || open(g, k) < memory) })
  function listen(dt) {
    for (const i of know.keys()) if (!S.guests.some(g => g.id === i)) know.delete(i)
    const reader = Object.entries(S.players).find(([, p]) => !p.down && readsCard(p, S.upgrades?.includes('bulb'))); if (!reader) return
    const g = sitting().find(g => wish(g).info < 1); if (!g) return
    const k = wish(g), hard = g.style ? styleOf(g.style).hard : 1, alone = solo() && reader[0] === id
    const each = (alone || mate ? 2.6 - 1.7 * skill : 9 - 7.6 * skill) * green() * (.8 + .2 * hard) * (quiet() && !alone ? 1.25 : 1), was = Math.floor(k.info * 6)
    k.info = Math.min(1, k.info + dt / (g.kind === 'death' ? 1 + each : each * 6)); const now = Math.floor(k.info * 6 + 1e-9)
    if (g.kind === 'death') { if (k.info >= 1) learn(g, k) } else for (let i = was; i < now; i++) learn(g, k, i)
    if (reader[0] === id && !alone) talk = .3
  }

  // ---------- body ----------
  const turnTo = (point, dt, rate = 4 + 5 * skill) => {
    const yaw = yawTo(pos, point), pitch = Math.atan2(point.y - EYE, Math.max(.15, dist(pos, point))), dy = wrap(yaw - pos.yaw), dp = pitch - pos.pitch
    pos.yaw = wrap(pos.yaw + clamp(dy, -rate * dt, rate * dt)); pos.pitch += clamp(dp, -rate * dt, rate * dt); return Math.abs(dy) < .1 && Math.abs(dp) < .1
  }
  const eyes = g => ({ x: g.x, y: g.st === 'sit' ? SEAT_HEAD : 1.5, z: g.z })
  // Walks until the bot is close enough. With a point to watch it walks sideways or backwards like a person does.
  function go(to, close, dt, watch) {
    const d = dist(pos, to); if (d <= close && (close > .1 || d < .05)) { pos.run = false; if (watch) turnTo(watch, dt); return true }
    const doll = S.guests.find(g => g.kind === 'doll' && (g.st === 'sit' || g.st === 'loose') && !others().some(p => seesGuest(p, g, S.mirror)))
    if (!watch && doll && walkEye && sight(pos.x, pos.z, doll.x, doll.z)) watch = eyes(doll)
    const wet = S.puddles.some(w => dist(w, pos) < 2.2), run = S.t > sore && !watch && !quiet() && d > 2.5 && !(wet && mindful); pos.run = run
    const before = pos.yaw, x = pos.x, z = pos.z, done = walk(pos, to.x, to.z, watch ? WALK * .8 : run ? RUN : WALK, dt, S.mirror.at)
    if (watch) { pos.yaw = before; turnTo(watch, dt) } else pos.pitch *= .8
    return done || Math.hypot(pos.x - x, pos.z - z) < 1e-4 && dist(pos, to) < close + .6
  }
  const act = a => out.push(a)

  // ---------- which problem is mine ----------
  function mine(key, at, wait = 4) {
    // Even good players overhear an alarm in the middle of a joke. The first time a rule bites people stare at it, later they know what to do.
    let a = alarms.get(key); if (!a) { const n = lessons[key] = (lessons[key] ?? 0) + 1; alarms.set(key, a = { from: S.t, react: .7 + dull * (n > 2 ? 1.4 : n > 1 ? 2 : 3) * green() * rnd(.3, 1.6) + (chance(.2 + dull * .12) ? rnd(2, 6) : 0), last: 0, taken: false }); const w = alarms.get('watch'); if (key === 'loose' && w && S.t - w.from > w.react) a.react = .5 } a.last = S.t
    const age = S.t - a.from; if (age < a.react) return false; if (a.taken) return true
    const bonus = role === 'helper' ? 3 : role === 'reader' && readsCard(pos) ? -2 : 0, mineFar = far(pos, at) - bonus
    return a.taken = age > a.react + wait - 2 * skill || others().every(p => far(p, at) >= mineFar - .3)
  }
  const chairFor = () => { const m = sitting().find(g => g.kind === 'medusa'); return m && todo(m, wish(m)).some(j => j.s < 3 || !wish(m).plan[0]) ? m.chair : null }
  function pushDir() {
    const o = MIRROR.order, i = o.indexOf(S.mirror.at), want = chairFor(), count = sitting().filter(g => g.kind === 'count').map(g => g.chair)
    if (want && want !== S.mirror.at) return Math.sign(o.indexOf(want) - i)
    if (want || !count.includes(S.mirror.at)) return 0
    return o[i - 1] && !count.includes(o[i - 1]) && (!o[i + 1] || count.includes(o[i + 1])) ? -1 : 1
  }

  function decide() {
    for (const [k, a] of alarms) if (S.t - a.last > 1) alarms.delete(k)
    const g = S.guests, sat = sitting(), P = others()
    if (me.stone > avert) return { do: 'avert' }
    const sheila = g.find(x => x.kind === 'banshee' && x.st === 'sit' && x.act === 'cue'); if (sheila && screamFar(pos, sheila) < 6.4) { mine('wake', pos, 0); if (S.t - alarms.get('wake').from > alarms.get('wake').react * .6) return { do: 'flee', g: sheila } }
    const doll = g.find(x => x.st === 'loose'); if (doll && (mine('loose', doll, 2.5) || alarms.get('loose') && S.t - alarms.get('loose').from > alarms.get('loose').react && dist(pos, doll) < 3)) return { do: 'doll', g: doll }
    const rage = g.find(x => x.act === 'rage' || x.kind === 'count' && x.st !== 'out' && x.chair === S.mirror.at); if (rage && S.mirror.k >= 1 && mine('rage', rage, 2)) return { do: 'push', dir: pushDir() || 1 }
    const reaper = sat.some(x => x.kind === 'death'), down = !reaper && Object.entries(S.players).find(([i, p]) => i !== id && p.down); if (down && mine('down' + down[0], down[1], 3)) return { do: 'revive', p: down[0] }
    if (S.blinds > .3 && sat.some(x => x.kind === 'wolf') && mine('moon', PLACES.blinds)) return { do: 'blinds' }
    const nana = sat.some(x => x.kind === 'nana'); if (S.lights && nana && mine('light', PLACES.lights)) return { do: 'lights' }
    const watch = sat.find(x => x.kind === 'doll' && x.act === 'cue'); if (watch && mine('watch', watch, 2.5)) return { do: 'watch', g: watch, till: S.t + 3 }
    const late = sat.find(x => x.left < 11 + 4 * skill && x.kind !== 'death' && x.score >= wish(x).base + (1 - wish(x).base) * LEAST && x.score >= GRADES[2][0]); if (late && mine('late' + late.id, late, 2)) return { do: 'cape', g: late }
    const read = nextWish(), someoneReads = P.some(p => p.x > 5.3), work = best()
    if (read && role === 'reader' && !(someoneReads && !readsCard(pos))) return { do: 'read' }
    if (work) {
      const [w, jobs] = work
      if (w.kind === 'medusa' && jobs.every(j => j.s < 3) && !wish(w).risk && S.mirror.at !== w.chair && S.mirror.k >= 1 && pushDir()) return { do: 'push', dir: pushDir() }
      return jobs.length ? { do: 'cut', g: w } : { do: 'cape', g: w } }
    if (read && (solo() || !someoneReads && mine('read', PLACES.card, role === 'cutter' ? 6 : 3))) return { do: 'read' }
    if (!S.lights && !g.some(x => x.kind === 'nana' && x.st !== 'out') && mine('dark', PLACES.lights, 5)) return { do: 'lights' }
    if (P.length && chairFor() && S.mirror.k >= 1 && pushDir() && mine('mirror', { x: mirrorX(S.mirror), z: -1.3 }, 6)) return { do: 'push', dir: pushDir() }
    const w = S.puddles.find(w => me.tool === 'dryer' && !quiet() && dist(w, pos) < 3); if (w && role === 'helper') return { do: 'mop', w }
    const d = sat.find(x => x.kind === 'doll'); if (d) return { do: 'watch', g: d, till: S.t + 1 }
    return { do: mate === true && sat.length ? 'read' : 'idle' }
  }
  // Beside a real person: the customer he stands at is his, and a single customer waits for him a moment. When the time runs out everybody helps.
  const claims = new Map()
  function his(g) {
    if (!mate || g.left < 18) return false; const P = others(); if (!P.length) return false
    if (P.some(p => dist(p, g) < 2.2)) claims.set(g.id, S.t); const k = wish(g); k.since ??= S.t
    const q = mate === 'quiet'      // he tells nobody the card, so the person has to walk there and back without losing the customer
    return S.t - (claims.get(g.id) ?? -99) < (q ? 22 : 8) || sitting().length < 2 && S.t - k.since < (q ? 26 : 14)
  }
  // The best customer to work on: known jobs, little time, close, nobody else there already.
  function best() {
    let top = null, cost = 1e9
    for (const g of sitting()) {
      if (his(g)) continue; const k = wish(g), jobs = todo(g, k); if (!jobs.length && k.info < 1 || g.kind === 'nana' && S.lights) continue
      if (g.kind === 'death' && !jobs.length && g.score < 1) continue
      const crowd = others().filter(p => dist(p, g) < 1.8).length
      const c = g.left / g.patience * 22 + far(pos, g) + crowd * 9 - (task?.g?.id === g.id ? 9 : 0) - (g.kind === 'doll' ? 5 : 0) - (g.kind === 'death' ? 30 : 0) - (jobs.length ? 0 : 12)
      if (c < cost) { cost = c; top = [g, jobs] } }
    return top
  }

  // ---------- doing it ----------
  const near = (g, s) => { const [x, , z] = slotDir(g.yaw + g.head, s), a = pos.x - g.x, b = pos.z - g.z; return SLOTS[s].dir[1] > .75 || (x * a + z * b) / (Math.hypot(x, z) * Math.hypot(a, b) || 1) > .12 }
  const mirrored = (g, s) => s < 3 && S.mirror.at === g.chair && S.mirror.k >= 1 && g.kind !== 'count' && pos.z > g.z + .3
  // From here the eyes go past this customer into the face of Madame M. in the next chair.
  const stares = (p, g) => S.guests.some(m => m.kind === 'medusa' && m.st === 'sit' && m.id !== g.id && looksAtFace({ x: p.x, z: p.z, yaw: yawTo(p, g) + clamp(wrap(yawTo(p, m) - yawTo(p, g)), -.3, .3), pitch: 0 }, { ...m, head: clamp(wrap(yawTo(m, p) - m.yaw), -1.2, 1.2) }, S.mirror))
  function standFor(g, s) {
    const [x, , z] = slotDir(0, s), glass = s < 3 && S.mirror.at === g.chair, spots = []
    for (let i = 0; i < 12; i++) { const a = i * Math.PI / 6, dx = Math.sin(a), dz = Math.cos(a), p = { x: g.x + dx * 1.05, z: g.z + dz * 1.05 }
      if (!isFree(p.x, p.z, S.mirror.at)) continue
      const sees = SLOTS[s].dir[1] > .75 || (x * dx + z * dz) / (Math.hypot(x, z) || 1) > .2, front = dz < -.05
      if (g.kind === 'medusa' && front && !(s < 3 && !glass)) continue
      if (glass ? dz > .5 : sees) spots.push(p) }
    const calm = spots.filter(p => !stares(p, g)); return (calm.length ? calm : spots).sort((a, b) => dist(a, pos) - dist(b, pos))[0] ?? { x: g.x, z: g.z + 1.05 }
  }
  function cut(g, dt) {
    const k = wish(g), jobs = todo(g, k); if (!jobs.length) { think = 0; return }
    const dark = !S.lights && g.kind !== 'nana' ? 1.45 : 1, has = t => jobs.some(j => j.tool === t)
    const tool = has(me.tool) ? me.tool : g.hair.some(h => h[3]) ? 'dryer' : ['scissors', 'dye', 'dryer', 'tonic'].find(has)
    if (tool !== me.tool) { aim = null; if (go(PLACES.rack, 1.7, dt)) { if ((hold += dt) > .35 + dull * .5) { act({ a: 'take', tool }); hold = 0 } } return }
    let list = jobs.filter(j => j.tool === tool); const same = list.filter(j => j.dye === me.dye); if (tool === 'dye' && same.length) list = same
    if (g.kind === 'medusa' && !k.risk && S.mirror.at !== g.chair) { const side = list.filter(j => j.s > 2); if (side.length) list = side }      // her front waits for the mirror
    // Stay with one slot until it is right, then take what is in view, then walk around the chair.
    const j = list.find(j => j.s === aim?.s) ?? list.find(j => near(g, j.s) && !(g.kind === 'medusa' && j.s < 3) || mirrored(g, j.s)) ?? list[0], glass = mirrored(g, j.s)
    if (g.kind === 'medusa' && j.s < 3 && !glass && !k.risk) { if (S.mirror.at !== g.chair) { think = 0; if (list.every(j => j.s < 3)) return push(pushDir(), dt) } }
    // Whoever has started to aim stays there, else two turns fight each other and the scissors never close.
    const faced = g.kind === 'medusa' ? pos.z < g.z - .05 && !(j.s < 3 && !glass) : me.stone > 0 && stares(pos, g) && !stares(standFor(g, j.s), g)      // nobody works where she looks at him
    if (dist(pos, g) > 1.45 || faced || !near(g, j.s) && !glass && (aim?.s !== j.s || aim.g !== g.id)) { const to = standFor(g, j.s); if (!go(to, .12, dt, dist(pos, g) < 2 && g.kind !== 'medusa' ? eyes(g) : null)) { aim = null; return } }
    if (aim?.s !== j.s || aim.g !== g.id) aim = { g: g.id, s: j.s, t: rnd(.7, 1.3) * (1.9 - 1.7 * skill) * dark * green() }
    const [x, y, z] = slotDir(g.yaw + g.head, j.s), at = { x: g.x + x * .2, y: SEAT_HEAD + y * .2, z: g.z + z * .2 }; if (glass) at.z = 2 * MIRROR.z - at.z
    if (!turnTo(at, dt)) return
    aim.t -= dt; if (aim.t > 0 || S.t < ready || pause > 0) return
    if (tool === 'dye' && me.dye !== j.dye) { act({ a: 'color', dye: j.dye }); ready = S.t + .3; return }
    if (g.kind === 'frank' && tool === 'scissors') { if (g.act === 'calm') k.careful = chance(Math.min(.96, .6 + .3 * skill + .07 * (lessons.live ?? 0))); else if (k.careful) return; else if (g.act === 'live') lessons.live = (lessons.live ?? 0) + 2 }
    if (tool === 'dryer' && quiet() && S.noise > .3 + dull * .4) return                 // let Sheila sink back into her dream
    ready = S.t + TOOLS[tool].cool * (tool === 'scissors' && S.upgrades?.includes('sharp') ? 2 / 3 : 1) + .02 + dull * .22
    let s = j.s; if (g.kind !== 'death' && chance(dull * .05 * dark)) { const a = Object.values(GROUPS).find(a => a.includes(s)); s = a[Math.floor(rng() * a.length)] }
    act({ a: 'hair', g: g.id, s, via: glass ? 'mirror' : 'eye' })
  }
  function push(dir, dt) {
    if (!dir) return; const x = mirrorX(S.mirror), to = GAPS.filter(p => Math.max(0, Math.abs(p.x - x) - MIRROR.w / 2) < 1).sort((a, b) => dist(a, pos) - dist(b, pos))[0]
    if (go(to, .15, dt) && turnTo({ x, y: MIRROR.y, z: MIRROR.z }, dt) && S.mirror.k >= 1 && S.t >= ready) { act({ a: 'mirror', dir }); ready = S.t + .3; think = 0 }
  }
  const DO = {
    cut: (T, dt) => cut(T.g, dt),
    cape(T, dt) {
      const g = T.g, k = wish(g), stand = g.kind === 'medusa' ? { x: g.x, z: g.z + 1.05 } : g
      if (!go(stand, g.kind === 'medusa' ? .2 : 1.5, dt)) { hold = 0; return }
      turnTo(eyes(g), dt)
      // A good stylist compares once more before the cape comes off.
      if (g.kind !== 'death' && g.score < GRADES[0][0] && !k.checked && g.left > 40 && chance(skill)) { k.checked = true; k.info = .34; hold = 0; think = 0; return }
      k.checked = true; if ((hold += dt) >= 1.05) { hold = 0; act({ a: 'done', g: g.id }); think = 0 }
    },
    read(T, dt) { if (go({ x: 6.9, z: -2.1 }, .15, dt)) turnTo({ ...PLACES.card, y: 1.5 }, dt) },
    push: (T, dt) => push(T.dir, dt),
    blinds(T, dt) { if (S.blinds > .3 && go({ x: -4.3, z: -.6 }, 1, dt) && turnTo({ ...PLACES.blinds, y: 1.5 }, dt) && S.t >= ready) { act({ a: 'blinds' }); ready = S.t + 1; think = 0 } },
    lights(T, dt) { if (go({ x: 4.4, z: -.1 }, 1, dt) && turnTo({ ...PLACES.lights, y: 1.3 }, dt) && S.t >= ready) { act({ a: 'lights' }); ready = S.t + 1; think = 0 } },
    doll(T, dt) { const g = T.g; if (g.st !== 'loose') { think = 0; return } const see = sight(pos.x, pos.z, g.x, g.z)
      if (dist(pos, g) > USE - .3) go(g, USE - .3, dt, see ? eyes(g) : null); else if (turnTo(eyes(g), dt, 8) && S.t >= ready) { act({ a: 'back', g: g.id }); ready = S.t + .5 } },
    watch(T, dt) { const g = T.g; if (g.st !== 'sit' || S.t > T.till) { think = 0; return } if (sight(pos.x, pos.z, g.x, g.z) && dist(pos, g) < 5) { pos.run = false; turnTo(eyes(g), dt) } else go(g, 2.5, dt) },
    revive(T, dt) { const f = S.players[T.p]; if (!f?.down) { think = 0; return } if (go(f, USE - .4, dt)) { turnTo({ ...f, y: .3 }, dt); if (reviving !== T.p) { act({ a: 'revive', p: T.p, on: true }); reviving = T.p } } },
    flee(T, dt) { const g = T.g, to = FLEE.filter(p => screamFar(p, g) > 6.2).sort((a, b) => far(pos, a) - far(pos, b))[0]; if (to) { walk(pos, to.x, to.z, RUN, dt, S.mirror.at); pos.run = true } },
    avert(T, dt) { const m = S.guests.find(g => g.kind === 'medusa'); if (!m || me.stone < .05) { think = 0; return } turnTo({ x: 2 * pos.x - m.x, y: EYE, z: 2 * pos.z - m.z }, dt, 8); pos.run = false },
    mop(T, dt) { if (go(T.w, 1.5, dt) && turnTo({ ...T.w, y: 0 }, dt) && S.t >= ready) { act({ a: 'dry', p: T.w.id }); ready = S.t + .75; think = 0 } },
    idle(T, dt) { go({ x: role === 'reader' ? 3.6 : .6, z: .4 }, .4, dt, { x: 0, y: 1.4, z: -1.3 }) }
  }

  return {
    think(state, me_id, dt) {
      S = state; id = me_id; me = S.players[id]; out = []; if (!me) return { pose: null, actions: out }
      if (!rng) { rng = makeRng(`${id}/${role}/${seed}/${S.match}`); avert = .3 + dull * rnd(0, .9); walkEye = chance(.3 + .7 * skill) }
      if (!pos || dist(pos, me) > .6) pos = { x: me.x, z: me.z, yaw: me.yaw, pitch: me.pitch, run: false }
      listen(dt)
      if (me.slip > 0) sore = S.t + 5
      if (me.down || me.slip > 0 || S.phase !== 'open') { pos = { ...pos, x: me.x, z: me.z, run: false }; task = null; aim = null; hold = 0; think = 0; reviving = null; return { pose: { ...pos, mic: 0 }, actions: out } }
      if (me.stone > .05 && !lastStone) avert = .25 + dull * rnd(0, 1.05); lastStone = me.stone > .05
      pause = Math.max(0, pause - dt); if (!pause && chance(dt / 14)) pause = rnd(.5, 3) * dull    // people laugh, chat and look around
      think -= dt; if (think <= 0) { const was = task?.do, g = task?.g?.id; task = decide(); think = rnd(.15, .3); if (task.do === 'avert' && was !== 'avert') for (const m of sitting()) if (m.kind === 'medusa' && ++wish(m).scares > 1) wish(m).risk = false      // after two scares everybody goes for the mirror
        if (task.do !== was || task.g?.id !== g) { hold = 0; aim = null; walkEye = chance(.3 + .7 * skill); mindful = chance(.45 + .5 * skill) } }
      if (reviving && task.do !== 'revive') { act({ a: 'revive', p: reviving, on: false }); reviving = null }
      DO[task.do](task, dt)
      // Good players turn away before they walk through the view of Madame M.
      if (task.do !== 'cut' && skill > .5) { const m = S.guests.find(g => g.kind === 'medusa' && g.st === 'sit'); if (m && looksAtFace({ ...pos }, m, S.mirror)) pos.pitch = -1.2 }
      // People whisper around Sheila, but nobody stays quiet when a friend falls over.
      const now = Object.values(S.players).filter(p => p.down || p.slip > 0).length; if (now > fallen && chance(.45 + dull * .4)) shout = rnd(.6, 1.8); fallen = now
      talk = Math.max(0, talk - dt); shout = Math.max(0, shout - dt); mic = talk ? .4 : pause ? .3 : 0; if (quiet()) mic *= .35 + dull * .5; if (shout) mic = .8
      return { pose: { x: pos.x, z: pos.z, yaw: pos.yaw, pitch: pos.pitch, run: pos.run, mic }, actions: out }
    },
    get task() { return task }, know
  }
}
