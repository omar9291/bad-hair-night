// BAD HAIR NIGHT: every rule of a night. Pure and deterministic: no DOM, no clock, no Math.random.
// yaw 0 looks to -z, positive yaw turns left, positive pitch looks up. Guests use the same yaw, so a seated guest has yaw 0.
import { TICK, SLOTS, MAXLEN, STYLES, styleOf, COLORS, TOOLS, EYE, CHAIRS, SEAT_HEAD, MIRROR, PLACES, USE, SOLID, MONSTERS, KINDS, NIGHTS, OVERTIME,
  LEVELS, SOLO, REVIVE, GRADES, WEIGHT, WORDS } from './data.js'

// ---------- small helpers ----------
export const hash = v => { let h = 2166136261; for (const c of String(v)) h = Math.imul(h ^ c.charCodeAt(0), 16777619); return h >>> 0 }
export const makeRng = seed => { let a = hash(seed); return () => { a = a + 0x6d2b79f5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296 } }
export const clamp = (v, a, b) => v < a ? a : v > b ? b : v
export const wrap = a => { a = (a + Math.PI) % (Math.PI * 2); return (a < 0 ? a + Math.PI * 2 : a) - Math.PI }
export const dist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z)
export const yawTo = (a, b) => Math.atan2(a.x - b.x, a.z - b.z)
export const viewDir = p => { const c = Math.cos(p.pitch); return [-Math.sin(p.yaw) * c, Math.sin(p.pitch), -Math.cos(p.yaw) * c] }
const own = (o, k) => typeof k === 'string' && Object.hasOwn(o, k)
const num = v => typeof v === 'number' && Number.isFinite(v)

// ---------- walls and lines of sight ----------
// The first seven boxes in SOLID reach the ceiling. The rest is furniture, people look over it.
const WALLS = SOLID.slice(0, 7)
const crosses = (ax, az, bx, bz, [x0, z0, x1, z1]) => {
  let lo = 0, hi = 1
  for (const [s, d, a, b] of [[ax, bx - ax, x0, x1], [az, bz - az, z0, z1]]) {
    if (Math.abs(d) < 1e-9) { if (s < a || s > b) return false; continue }
    const p = (a - s) / d, q = (b - s) / d; lo = Math.max(lo, Math.min(p, q)); hi = Math.min(hi, Math.max(p, q)); if (lo > hi) return false }
  return true
}
export const mirrorX = m => MIRROR.spots[m.from] + (MIRROR.spots[m.at] - MIRROR.spots[m.from]) * m.k
// True when nothing stands between two points. The mirror frame is as high as a head, so it hides people too.
export function sight(ax, az, bx, bz, mirror) {
  for (const w of WALLS) if (crosses(ax, az, bx, bz, w)) return false
  if (mirror && (az - MIRROR.z) * (bz - MIRROR.z) < 0) { const x = ax + (bx - ax) * (MIRROR.z - az) / (bz - az); if (Math.abs(x - mirrorX(mirror)) < MIRROR.w / 2) return false }
  return true
}
const inSalon = p => p.x < 5.1
// The wall to the back room swallows three metres of a scream.
export const screamFar = (p, g) => dist(p, g) + (inSalon(p) ? 0 : 3)

// ---------- walking around furniture: one grid per mirror spot, distance fields kept per goal ----------
const CELL = .2, X0 = -5.2, Z0 = -4, NX = 72, NZ = 40, N = NX * NZ, BODY = .3
const cellOf = (x, z) => clamp(Math.floor((x - X0) / CELL), 0, NX - 1) + NX * clamp(Math.floor((z - Z0) / CELL), 0, NZ - 1)
const midX = c => X0 + (c % NX + .5) * CELL, midZ = c => Z0 + ((c / NX | 0) + .5) * CELL
const STEPS = [[1, 0, 10], [-1, 0, 10], [0, 1, 10], [0, -1, 10], [1, 1, 14], [1, -1, 14], [-1, 1, 14], [-1, -1, 14]]
const grids = {}, fields = new Map()
const neighbour = (wall, c, dx, dz) => {
  const i = c % NX + dx, j = (c / NX | 0) + dz; if (i < 0 || j < 0 || i >= NX || j >= NZ) return -1
  const n = i + j * NX; return wall[n] || (dx && dz && (wall[c + dx] || wall[c + dz * NX])) ? -1 : n
}
function grid(spot) {
  if (grids[spot]) return grids[spot]
  const mx = MIRROR.spots[spot], boxes = [...SOLID, [mx - MIRROR.w / 2, MIRROR.z - .15, mx + MIRROR.w / 2, MIRROR.z + .15]]
  const wall = new Uint8Array(N), near = new Int16Array(N).fill(-1)
  for (let c = 0; c < N; c++) { const x = midX(c), z = midZ(c); wall[c] = boxes.some(b => x > b[0] - BODY && x < b[2] + BODY && z > b[1] - BODY && z < b[3] + BODY) ? 1 : 0 }
  // A pocket nobody reaches counts as wall, so no goal ever lies in it.
  const seen = new Uint8Array(N), q = [cellOf(PLACES.spawn.x, PLACES.spawn.z)]; seen[q[0]] = 1
  for (const c of q) for (const [dx, dz] of STEPS) { const n = neighbour(wall, c, dx, dz); if (n >= 0 && !seen[n]) { seen[n] = 1; q.push(n) } }
  for (let c = 0; c < N; c++) if (!seen[c]) wall[c] = 1
  const w = []; for (let c = 0; c < N; c++) if (!wall[c]) { near[c] = c; w.push(c) }
  for (const c of w) for (const [dx, dz] of STEPS) { const i = c % NX + dx, j = (c / NX | 0) + dz, n = i + j * NX; if (i >= 0 && j >= 0 && i < NX && j < NZ && near[n] < 0) { near[n] = near[c]; w.push(n) } }
  return grids[spot] = { wall, near }
}
function field(spot, to) {
  const key = spot + to; let f = fields.get(key); if (f) return f
  if (fields.size > 1500) fields.clear()
  const { wall } = grid(spot); f = new Uint16Array(N).fill(65535); f[to] = 0
  const ring = Array.from({ length: 15 }, () => []); ring[0].push(to)
  for (let d = 0, empty = 0; empty < 15; d++) {
    const b = ring[d % 15]; if (!b.length) { empty++; continue } empty = 0; ring[d % 15] = []
    for (const c of b) if (f[c] === d) for (const [dx, dz, w] of STEPS) { const n = neighbour(wall, c, dx, dz); if (n >= 0 && d + w < f[n]) { f[n] = d + w; ring[(d + w) % 15].push(n) } } }
  fields.set(key, f); return f
}
export const isFree = (x, z, spot = 'P') => !grid(spot).wall[cellOf(x, z)]
// The next point to walk to. Goals inside furniture move to the nearest free spot.
export function route(x, z, tx, tz, spot = 'P') {
  const { wall, near } = grid(spot), here = cellOf(x, z), goal = cellOf(tx, tz), from = near[here], to = near[goal]
  const end = wall[goal] ? [midX(to), midZ(to)] : [tx, tz]
  if (wall[here]) return [midX(from), midZ(from)]
  if (from === to) return end
  const f = field(spot, to); let c = from, out = -1
  for (let i = 0; i < 9 && c !== to; i++) {
    let best = -1; for (const [dx, dz] of STEPS) { const n = neighbour(wall, c, dx, dz); if (n >= 0 && f[n] < f[c] && (best < 0 || f[n] < f[best])) best = n }
    if (best < 0) break; c = best
    const cx = midX(c), cz = midZ(c), k = Math.ceil(Math.hypot(cx - x, cz - z) / .08); let ok = true
    for (let s = 1; s < k && ok; s++) ok = !wall[cellOf(x + (cx - x) * s / k, z + (cz - z) * s / k)]
    if (!ok && out >= 0) break; out = c }
  return out < 0 || out === to ? end : [midX(out), midZ(out)]
}
// Moves o along the route. Returns true on arrival.
export function walk(o, tx, tz, speed, dt, spot, turn = 7) {
  const [wx, wz] = route(o.x, o.z, tx, tz, spot), dx = wx - o.x, dz = wz - o.z, d = Math.hypot(dx, dz), s = speed * dt
  if (d > .02 && turn) o.yaw = wrap(o.yaw + clamp(wrap(Math.atan2(-dx, -dz) - o.yaw), -turn * dt, turn * dt))
  if (d <= s) { o.x = wx; o.z = wz } else { o.x += dx / d * s; o.z += dz / d * s }
  const g = grid(spot), t = cellOf(tx, tz), ex = g.wall[t] ? midX(g.near[t]) : tx, ez = g.wall[t] ? midZ(g.near[t]) : tz
  return Math.hypot(ex - o.x, ez - o.z) < .03
}

// ---------- hair ----------
export const headOf = g => ({ x: g.x, y: g.st === 'sit' ? SEAT_HEAD : 1.55, z: g.z })
// World direction of a slot, for a head that is turned by yaw. Head space +z is the face, +x the own left side.
export const slotDir = (yaw, s) => { const [x, y, z] = SLOTS[s].dir, sn = Math.sin(yaw), cs = Math.cos(yaw); return [-cs * x - sn * z, y, sn * x - cs * z] }
export const freshHair = kind => SLOTS.map((_, s) => kind === 'death' ? [MONSTERS.death.slots.includes(s) ? MAXLEN : 0, 0, 0, 0] : [MAXLEN, 0, 0, kind === 'bog' ? 1 : 0])
// WEIGHT.free (optional, 1 when missing) = how much of the colour and puff points a slot gets although its length is wrong.
// With 1 a stylist who never reads a card gets "fine" on every second head, with 0 on none.
export function scoreHair(hair, style) {
  const w = styleOf(style); if (!w) return 0; let sum = 0; const free = WEIGHT.free ?? 1
  hair.forEach(([len, col, puff], s) => { const d = Math.abs(len - w.len[s]), fit = d === 0 ? 1 : d === 1 ? WEIGHT.near : 0
    sum += WEIGHT.len * fit + ((col === w.col[s] ? WEIGHT.col : 0) + (puff === w.puff[s] ? WEIGHT.puff : 0)) * (free + (1 - free) * fit) })
  return sum / hair.length
}
// A quarter of the way from the untouched hair to the wish is the least that counts as work. Without this rule nobody would need scissors.
export const LEAST = .25
export const gradeOf = (score, base = 0) => score < base + (1 - base) * LEAST ? 'strike' : GRADES.find(g => score >= g[0] - 1e-9)[1]

// ---------- who looks at what ----------
export const DOLL_VIEW = Math.cos(46 * Math.PI / 180), FACE_SIDE = Math.cos(75 * Math.PI / 180), HEAD_TURN = 70 * Math.PI / 180, IN_FRONT = 80 * Math.PI / 180
export const facesMirror = (p, m) => {
  const d = viewDir(p); if (Math.abs(d[2]) < 1e-6) return false
  const k = (MIRROR.z - p.z) / d[2]; return k > 0 && p.z > MIRROR.z && Math.abs(p.x + d[0] * k - mirrorX(m)) < MIRROR.w / 2 && Math.abs(EYE + d[1] * k - MIRROR.y) < MIRROR.h / 2
}
export function looksAtFace(p, g, mirror) {
  const yaw = g.yaw + g.head, fx = -Math.sin(yaw), fz = -Math.cos(yaw), x = g.x + fx * .2 - p.x, y = SEAT_HEAD - EYE, z = g.z + fz * .2 - p.z, flat = Math.hypot(x, z), d = Math.hypot(flat, y)
  if (flat < 1e-6 || -(fx * x + fz * z) / flat < FACE_SIDE) return false            // beside or behind her there is no face
  const v = viewDir(p); if ((v[0] * x + v[1] * y + v[2] * z) / d < Math.cos(MONSTERS.medusa.cone)) return false
  return !facesMirror(p, mirror) && sight(p.x, p.z, p.x + x, p.z + z, mirror)
}
export function seesGuest(p, g, mirror) {
  const h = headOf(g), x = h.x - p.x, y = h.y - EYE, z = h.z - p.z, d = Math.hypot(x, y, z), v = viewDir(p)
  return d < .3 || (v[0] * x + v[1] * y + v[2] * z) / d > DOLL_VIEW && sight(p.x, p.z, h.x, h.z, mirror)
}
// The wish cards hang in the light box, and with the upgrade also beside the back room door.
export const CARD2 = { x: 4.9, z: -.95 }
// far = as far as the crosshair of view.js names the card, a player can read it from there. The bots walk closer.
export const readsCard = (p, extra = false, far = false) => [PLACES.card, ...(extra ? [CARD2] : [])].some(c => {
  const d = dist(p, c); return d < (far ? 4.4 : 2.6) && Math.abs(wrap(yawTo(p, c) - p.yaw)) < (far && d < 1.5 ? 1.1 : .8) && sight(p.x, p.z, c.x - .1, c.z) })

// ---------- the night ----------
const DOOR = { x: PLACES.door.x, z: 3.55 }, GAP = 6, WALK_IN = 1.5, SIDE = .8, SAFE = 3, IDLE = 9
// Bigger teams get more customers and shorter gaps, a player alone gets fewer. many = length of the list against the list in data.js.
// Two numbers mean Monday and Sunday, the nights between lie between them.
export const CROWD = {
  1: { gap: [1, .75], many: [.6, .8], patience: [1, .62], chairs: 2 },          // times the numbers in SOLO
  2: { gap: [1.12, 1.04], many: [1, 1], patience: [1.08, 1.03], chairs: 3 },
  3: { gap: [.95, .9], many: [1, 1.2], patience: [.96, 1], chairs: 3 },
  4: { gap: [.93, .76], many: [1.12, 1.35], patience: [1.02, 1], chairs: 3 } }
export function crowdOf(n, night) {
  const c = CROWD[clamp(n, 1, 4)], k = night === 'overtime' ? 1 : night / 6, mix = ([a, b]) => a + (b - a) * k
  return { chairs: c.chairs, many: mix(c.many), gap: mix(c.gap) * (n < 2 ? SOLO.gap : 1), patience: mix(c.patience) * (n < 2 ? SOLO.patience : 1) }
}
const GAIN = { gloves: .6, shades: 1.5, latch: 1.7, mags: 1.3, sharp: 2 / 3 }

export function makeSim({ night = 0, level = 'normal', seed = 1, players, upgrades, match = 1 } = {}) {
  players ??= []; upgrades ??= []
  const over = night === 'overtime', plan0 = over ? null : NIGHTS[night] ?? NIGHTS[0]
  if (!over && !NIGHTS[night]) night = 0
  if (!own(LEVELS, level)) level = 'normal'
  const L = LEVELS[level], up = new Set(upgrades), rng = makeRng(`${seed}/${night}/${level}`)
  const rnd = (a, b) => a + (b - a) * rng(), pick = a => a[Math.floor(rng() * a.length)]
  const P = new Map(), G = new Map()                     // private memory of players and guests, never sent
  let events = [], ids = 0, last = -99, due = 0, dueAt = 0, gapWas = 0, gate = 0, hitGate = 0, open = false, over2 = 0, served = 0, best = 0, goalIn = 0, used = [], lastKind = '', warned = '', warnedAt = -9

  const S = { match, night, level, t: 0, clock: 0, phase: 'open', why: '', tips: 0, strikes: 0, maxStrikes: L.strikes, solo: true, goal: '', step: 0, who: 0, need: '', at: '', hot: false, door: null, upgrades: [...up],
    mirror: { at: 'P', from: 'P', k: 1 }, blinds: 0, lights: true, noise: 0, players: {}, guests: [], puddles: [], results: null }
  // step, who, need, at, hot belong to the goal line: 1 see the card, 2 cut, 3 finish, for which customer, with which tool, where to go, and if it is a warning
  // door = kind of the customer who waits outside for a free chair, upgrades = what the salon owns tonight (the view shows the second light box)
  const cuts = []
  const ev = (e, o) => events.push({ e, ...o })
  const list = () => Object.entries(S.players)
  const pace = () => over ? Math.max(.7, 1 - served * .015) : plan0.pace ?? 1                 // later nights leave less time
  const react = () => L.react * (S.solo ? SOLO.react : 1) * pace()
  const warn = s => Math.max(1 + TICK, s * react())             // from a cue to its consequence never under a second
  const name = g => MONSTERS[g.kind].name
  const reaper = () => S.guests.some(g => g.kind === 'death' && g.st === 'sit')
  const present = g => g.st !== 'out'

  // ---------- plan ----------
  const plan = over ? [] : plan0.list.map(([at, kind, hard]) => ({ at, kind, hard }))
  const more = plan.length > 3 ? Math.max(4, Math.round(plan.length * crowdOf(players.length, night).many)) - plan.length : 0
  if (more < 0) plan.splice(more)
  for (let i = 0; i < more; i++) { const a = plan0.list[i % plan0.list.length], z = plan.at(-1); plan.push({ at: z.at + z.at / (plan.length - 1) * .9, kind: a[1], hard: Math.max(a[2], z.hard) }) }
  if (plan0?.last) plan.push({ at: plan.at(-1).at + 25, kind: plan0.last, hard: 0, last: true })
  const total = plan.length
  let gapNow = OVERTIME.gap[0], next = 0
  const nextOne = () => {
    if (over && next >= plan.length) {
      const i = plan.length, kinds = KINDS.filter(k => k !== 'death' && k !== lastKind && !S.guests.some(g => g.kind === k))
      lastKind = pick(kinds); plan.push({ at: i ? plan[i - 1].at + gapNow : OVERTIME.first, kind: lastKind, hard: i < 3 ? 1 : i < 8 ? 2 : 3 })
      if (i) gapNow = Math.max(OVERTIME.gap[1], gapNow * OVERTIME.shrink) }
    return plan[next]
  }
  const styleFor = hard => {
    const want = rng() < .7 ? hard : Math.max(1, hard - 1)
    let pool = STYLES.filter(s => s.hard === want && !used.includes(s.id)); if (!pool.length) { used = []; pool = STYLES.filter(s => s.hard === want) }
    const s = pick(pool).id; used.push(s); return s
  }
  // Alone nobody holds Dolly and a second customer, so for one player she comes alone.
  function schedule(dt) {
    const n = nextOne(); S.door = null; if (!n) return
    const here = S.guests.filter(present), crowd = crowdOf(P.size, night)
    // due = when the last one was due. A friend who comes or goes stretches only the time from now on, so nobody meets a crowd at the door.
    if (gapWas && gapWas !== crowd.gap) due = S.t - (S.t - due) * crowd.gap / gapWas
    gapWas = crowd.gap; const at = due + (n.at - dueAt) * crowd.gap
    // An empty salon calls the next customer in, nobody likes to wait for work.
    if (!here.length && at - S.t > IDLE) { due -= at - S.t - IDLE; return }
    if (S.t < at || S.t < last + GAP) return
    const free = Object.keys(CHAIRS).filter(c => !S.guests.some(g => g.chair === c && (present(g) || dist(g, CHAIRS[c]) < 1)))
    const downs = list().some(([, p]) => p.down)
    if (!free.length || here.length >= crowd.chairs || S.solo && here.length && (n.kind === 'doll' || here.some(g => g.kind === 'doll')) || (n.last && (here.length > (S.solo ? 0 : 1) || downs))) { S.door = n.kind; due += dt; return }
    // The Count takes a chair without the mirror if there is one.
    const calm = n.kind === 'count' ? free.filter(c => c !== S.mirror.at) : free
    next++; last = S.t; due = at; dueAt = n.at; enter(n, pick(calm.length ? calm : free))
  }
  // The door of Overtime reaches its shortest gap soon, so every customer is also 2 percent less patient than the one before. Else a good team plays all night.
  function enter({ kind, hard }, chair) {
    const M = MONSTERS[kind], patience = M.patience * L.patience * (kind === 'death' ? S.solo ? SOLO.patience : 1 : (over ? Math.max(.25, .98 ** ids) : plan0.wait ?? 1) * crowdOf(P.size, night).patience * (up.has('mags') ? GAIN.mags : 1)), hair = freshHair(kind)
    const g = { id: ++ids, kind, chair, st: 'in', x: DOOR.x, z: DOOR.z, yaw: 0, t: 0, patience, left: patience, hair, style: kind === 'death' ? null : styleFor(hard), slot: kind === 'death' ? pick(M.slots) : null,
      mood: 0, act: kind === 'banshee' ? 'asleep' : 'calm', head: 0, seen: true, score: 0, known: false, now: kind === 'death' ? '' : 'strike' }     // known = somebody saw the card, now = the verdict if the cape came off right now
    g.score = g.style ? scoreHair(hair, g.style) : 0
    G.set(g.id, { n: 0, next: 0, until: 0, mode: 'calm', cued: false, grace: 0, sat: false, met: false, rest: 0, slide: 0, base: g.score, read: 0, grow: 0 })
    S.guests.push(g); ev('arrive', { g: g.id, kind })
  }

  // ---------- players ----------
  const addPlayer = who => {
    let { id, name, look } = who ?? {}
    if ((typeof id !== 'string' && typeof id !== 'number') || id in {} || Object.keys(S.players).length >= 4 && !own(S.players, String(id))) return false
    id = String(id); if (own(S.players, id)) return true
    const n = Object.keys(S.players).length
    S.players[id] = { name: String(name ?? 'Stylist').slice(0, 16), look: num(look) ? look : n, x: PLACES.spawn.x + (n - 1.5) * .7, z: PLACES.spawn.z, yaw: 0, pitch: 0, run: false, mic: 0, tool: 'scissors', dye: 1, stone: 0, down: null, slip: 0, lives: SOLO.lives }
    P.set(id, { ready: 0, touch: 0, talk: 0, help: null, safe: 0, x: S.players[id].x, z: S.players[id].z, moving: false, loud: 0, loudTill: 0, dry: 0 })
    S.solo = Object.keys(S.players).length < 2; return true
  }
  const noisy = (id, v, s = .5) => { const m = P.get(id); if (S.t > m.loudTill || v >= m.loud) { m.loud = v; m.loudTill = S.t + s } }
  function knock(id, cause, g) {
    const p = S.players[id]; if (!p || p.down || S.phase !== 'open') return
    p.down = { cause, t: 0, k: 0 }; p.stone = 0; p.slip = 0; p.run = false; P.get(id).help = null; noisy(id, 1)
    ev('down', { p: id, cause, g: g?.id ?? null })
    checkDown(true)
  }
  function checkDown(fresh) {
    const a = list(); if (!a.length || S.phase !== 'open' || a.some(([, p]) => !p.down)) return
    if (!S.solo) return lose('Everybody is down.')
    const p = a[0][1]; if (reaper()) return lose('Nobody gets up while Mister D. sits here.')
    if (fresh && p.lives <= 0) lose('You do not get up any more.')
  }
  // One monster hits at a time. A second one waits until the first shock is over.
  const targets = () => list().filter(([id, p]) => !p.down && inSalon(p) && S.t >= P.get(id).safe)
  const nearest = (g, a) => a.reduce((b, c) => !b || dist(c[1], g) < dist(b[1], g) ? c : b, null)
  const hit = (g, cause, who) => { if (S.t < hitGate || !who) return false; hitGate = S.t + Math.max(3, 3 * react()); knock(who[0], cause, g); return true }

  function stepPlayers(dt) {
    const med = S.guests.filter(g => g.kind === 'medusa' && g.st === 'sit' && S.t >= G.get(g.id).grace), full = warn(MONSTERS.medusa.stone * (up.has('shades') ? GAIN.shades : 1))
    for (const [id, p] of list()) {
      const m = P.get(id), v = Math.hypot(p.x - m.x, p.z - m.z) / dt; m.x = p.x; m.z = p.z
      m.speed = (m.speed ?? 0) * .8 + v * .2; m.moving = m.speed > .8                     // poses come 15 times a second, ticks 20 times
      if (p.slip > 0) p.slip = Math.max(0, p.slip - dt)
      if (p.down) {
        p.down.t += dt * (S.solo && up.has('coffee') ? 2 : 1)
        const by = list().find(([hid, h]) => hid !== id && P.get(hid).help === id && !h.down && !h.slip && dist(h, p) <= USE + .15)
        p.down.k = by && !reaper() ? p.down.k + dt / REVIVE * (up.has('coffee') ? 2 : 1) : Math.max(0, p.down.k - dt / REVIVE)
        if (p.down.k >= 1 || S.solo && !reaper() && p.down.t >= SOLO.getup) { p.down = null; m.safe = S.t + SAFE; if (!by) p.lives = Math.max(0, p.lives - 1); for (const h of P.values()) if (h.help === id) h.help = null; ev('up', { p: id, by: by?.[0] ?? null }) }
        continue }
      const g = S.t >= m.safe && med.find(g => looksAtFace(p, g, S.mirror))
      if (g) { if (!p.stone) ev('cue', { g: g.id, kind: 'medusa', p: id }); p.stone = Math.min(1, p.stone + dt / full); if (p.stone >= 1) { knock(id, 'stone', g); continue } }
      else p.stone = Math.max(0, p.stone - dt / 1.6)
      if (p.run && m.moving && !p.slip && S.t > m.dry) for (const w of S.puddles) if (S.t - w.born >= 1 && dist(w, p) < w.r + .1) {
        p.slip = MONSTERS.bog.slip; m.dry = S.t + p.slip + 1.2; p.run = false; m.help = null; noisy(id, 1); ev('slip', { p: id }); break }
      if (readsCard(p, up.has('bulb'), true)) for (const g of S.guests) if (present(g) && !g.known && (G.get(g.id).read += dt) >= .4) g.known = true
    }
  }

  // ---------- customers ----------
  const spot = () => S.mirror.at
  const cue = (g, act = 'cue') => { g.act = act; ev('cue', { g: g.id, kind: g.kind }) }
  const calm = (g, act = 'calm') => { g.act = act; ev('calm', { g: g.id, kind: g.kind }) }
  const loudAt = g => { let sum = 0
    for (const [id, p] of list()) { const m = P.get(id), d = dist(p, g) / 5, w = (inSalon(p) ? 1 : .4) / (1 + d * d)
      sum += w * ((p.down ? 0 : p.mic) + (p.run && m.moving ? .5 : 0) + (S.t < m.loudTill ? m.loud : 0)) }
    return Math.min(1.5, sum) }

  const RULES = {
    frank(g, m) {
      const M = MONSTERS.frank
      if (m.mode === 'calm') { g.mood = 0; if (S.t >= m.next && S.t >= gate) { m.mode = 'cue'; m.from = S.t; m.until = S.t + warn(M.cue); gate = m.until + 1; cue(g) } }
      else if (m.mode === 'cue') { g.mood = clamp((S.t - m.from) / (m.until - m.from), 0, 1); if (S.t >= m.until) { m.mode = g.act = 'live'; m.until = S.t + M.live * (up.has('gloves') ? GAIN.gloves : 1); ev('live', { g: g.id }) } }
      else { g.mood = 1; if (S.t >= m.until) { m.mode = 'calm'; m.next = S.t + rnd(...M.every); calm(g) } }
    },
    medusa(g, m, dt) {
      let to = null
      for (const [, p] of list()) { const a = wrap(yawTo(g, p) - g.yaw); if (!p.down && Math.abs(a) < IN_FRONT && inSalon(p) && (!to || dist(p, g) < to.d)) to = { a, d: dist(p, g) } }
      const want = to ? clamp(to.a, -HEAD_TURN, HEAD_TURN) : 0, v = MONSTERS.medusa.turn / react() * dt
      g.head += clamp(want - g.head, -v, v)
      g.mood = Math.max(0, ...list().map(([, p]) => p.stone)); g.act = g.mood > 0 ? 'cue' : 'calm'
    },
    count(g, m, dt) {
      const full = warn(MONSTERS.count.rage) * (m.met ? 1 : 1.4), on = S.mirror.at === g.chair && S.mirror.k >= 1 && S.t >= m.next
      if (on) {
        if (g.act !== 'rage') cue(g, 'rage')
        const a = targets(); m.n = Math.min(m.n + dt, a.length ? full : Math.max(0, full - 1))
        if (m.n >= full && hit(g, 'bite', nearest(g, a))) { m.n = 0; m.met = true; m.next = S.t + 8 * react(); calm(g) } }          // fed for a while
      else { if (g.act === 'rage') { m.met = true; calm(g) } m.n = Math.max(0, m.n - dt * 2) }
      g.mood = Math.min(1, m.n / full)               // full gets shorter when a friend joins
    },
    wolf(g, m, dt) {
      const M = MONSTERS.wolf, full = warn(M.bite), wind = () => S.t + rnd(...M.wind) * (up.has('latch') ? GAIN.latch : 1)
      if (S.blinds > .5) {
        if (g.act !== 'grow') { g.act = 'grow'; m.grow = 0 }
        const a = targets(); m.n = Math.min(m.n + dt, a.length ? full : full - 1); m.grow += dt; m.next = 0
        if (m.grow >= M.grow * react()) { m.grow = 0; const s = SLOTS.map(x => x.id).filter(s => g.hair[s][0] < MAXLEN); if (s.length) { const i = pick(s); g.hair[i][0]++; g.score = scoreHair(g.hair, g.style); ev('grow', { g: g.id, s: i, len: g.hair[i][0] }) } }
        if (m.n >= full && hit(g, 'bite', nearest(g, a))) m.n = 0
      } else {
        if (g.act === 'grow') calm(g)
        m.n = Math.max(0, m.n - dt * 2); if (!m.next) m.next = wind()
        if (g.act === 'calm' && !open && S.t >= m.next && S.t >= gate) { cue(g); m.until = S.t + warn(1.2); gate = m.until + 1 }
        else if (g.act === 'cue' && S.t >= m.until) { g.act = 'calm'; m.next = wind(); if (!open) { open = true; ev('blinds', { open, by: null }) } } }
      g.mood = Math.max(Math.min(1, m.n / full), g.act === 'cue' ? .15 : 0)
    },
    nana(g, m, dt) {
      const full = warn(MONSTERS.nana.offend), a = targets()
      m.n = S.lights ? Math.min(m.n + dt, a.length ? full : full - 1) : Math.max(0, m.n - dt * 2); g.mood = Math.min(1, m.n / full)
      if (g.act === 'calm' ? g.mood >= .5 : g.mood < .4) g.act === 'calm' ? cue(g, 'offended') : calm(g)
      if (m.n >= full && a.length && hit(g, 'throw', pick(a))) m.n = full * .4
    },
    doll(g, m, dt) {
      const M = MONSTERS.doll, full = warn(M.free) * (m.met ? 1 : 1.4)
      g.seen = list().some(([, p]) => !p.down && seesGuest(p, g, S.mirror))
      if (g.st === 'sit') {
        m.n = g.seen ? clamp(m.n - dt * 3, 0, full - 1 - TICK) : m.n + dt; if (!list().some(([id, p]) => !p.down && S.t >= P.get(id).safe)) m.n = Math.min(m.n, full * .25)      // nobody to hunt
        if (S.t < m.rest) m.n = 0
        g.mood = clamp(m.n / full, 0, 1)
        if (g.act === 'calm' && !g.seen && m.n > full * .3) cue(g); else if (g.act !== 'calm' && g.seen) calm(g)
        if (m.n >= full) { g.st = 'loose'; g.t = 0; m.n = 0; m.met = true; g.act = 'live'; ev('loose', { g: g.id }) }
        return }
      g.mood = 1; if (g.seen) { m.n = 0; g.act = 'cue'; return }
      if (!m.n && g.act !== 'live') { cue(g); g.act = 'live' }
      m.n += dt
      const who = nearest(g, list().filter(([id, p]) => !p.down && S.t >= P.get(id).safe)); if (!who) return
      const near = dist(who[1], g) < M.grab && sight(g.x, g.z, who[1].x, who[1].z)
      if (!near) walk(g, who[1].x, who[1].z, M.speed, dt, spot())
      else if (m.n >= warn(2) && hit(g, 'grab', who)) goHome(g, 9)                      // she got what she wanted and sits still for a while
    },
    bog(g, m) {
      const M = MONSTERS.bog; if (S.t < m.next) return
      m.next = S.t + rnd(...M.drip); if (S.puddles.length >= 5) return
      for (let i = 0; i < 12; i++) { const a = rnd(0, Math.PI * 2), d = rnd(.9, 1.7), x = g.x + Math.cos(a) * d, z = g.z + Math.sin(a) * d
        if (!isFree(x, z, spot()) || S.puddles.some(w => Math.hypot(w.x - x, w.z - z) < .6)) continue
        const w = { id: ++ids, x, z, r: rnd(.34, .46), born: S.t }; S.puddles.push(w); ev('puddle', { id: w.id, x, z, r: w.r }); break }
    },
    banshee(g, m, dt) {
      const M = MONSTERS.banshee
      if (m.mode === 'wake') { g.mood = 1; if (S.t >= m.until) { m.mode = 'scream'; m.until = S.t + 1; g.act = 'live'; ev('scream', { g: g.id })
        for (const [id, p] of list()) if (!p.down && S.t >= P.get(id).safe && screamFar(p, g) <= M.radius) knock(id, 'scream', g) } return }
      if (m.mode === 'scream') { if (S.t >= m.until) { m.mode = 'calm'; m.n = 0; calm(g, 'asleep') } return }
      const l = loudAt(g); m.n = clamp(m.n + (l > .1 ? l / react() : -M.calm) * dt / M.wake, 0, 1); g.mood = m.n
      if (m.n >= 1 && S.t >= hitGate) { m.mode = 'wake'; m.until = S.t + warn(2.2); hitGate = m.until + 2; g.act = 'cue'; ev('wake', { g: g.id }); ev('cue', { g: g.id, kind: g.kind }) }
    },
    death(g, m) { g.mood = clamp(1 - g.left / 25, 0, 1); if (g.act === 'calm' && g.left < 25) cue(g) }
  }
  // Dolly walks back to her chair by herself, watched or not.
  const goHome = (g, rest = 3) => { const m = G.get(g.id); m.rest = S.t + 2 + rest * react(); g.st = 'in'; g.t = 0; g.act = 'calm'; g.mood = 0; m.n = 0; m.slide = 0; ev('back', { g: g.id }) }
  function goOut(g, dt) {
    if (g.t < .5) g.x = CHAIRS[g.chair].x + SIDE * g.t * 2
    else if (walk(g, DOOR.x, DOOR.z, WALK_IN, dt, spot())) { S.guests.splice(S.guests.indexOf(g), 1); G.delete(g.id) }
  }
  function stepGuests(dt) {
    for (const g of [...S.guests]) {
      if (S.phase !== 'open') return
      const m = G.get(g.id), c = CHAIRS[g.chair]; g.t += dt
      if (g.st === 'in') {
        if (!m.slide && walk(g, c.x + SIDE, c.z, m.sat ? 2.4 : WALK_IN, dt, spot())) m.slide = S.t
        if (m.slide) { const k = clamp((S.t - m.slide) / .5, 0, 1); g.x = c.x + SIDE * (1 - k); g.z = c.z; g.yaw = wrap(g.yaw * (1 - k)); if (k >= 1) sit(g, m) } }
      else if (g.st === 'out') goOut(g, dt)
      else {
        if (S.t >= m.grace) { g.left = Math.max(0, g.left - dt); RULES[g.kind](g, m, dt) }
        if (g.left <= 0 && S.phase === 'open' && present(g)) {
          if (g.kind === 'death') lose('The hourglass of Mister D. ran out.')
          else { miss(g); strike(`${name(g)} lost patience and walked out.`) } } }
    }
    if (!S.guests.some(g => g.kind === 'bog' && present(g))) for (const w of S.puddles) w.r -= dt * .015
    S.puddles = S.puddles.filter(w => w.r > .15)
    S.noise = Math.max(0, ...S.guests.filter(g => g.kind === 'banshee' && g.st === 'sit').map(g => g.mood))
  }
  function sit(g, m) {
    g.st = 'sit'; g.t = 0; g.yaw = 0; m.slide = 0; ev('sit', { g: g.id, kind: g.kind, first: !m.sat })
    if (m.sat) return
    // Time to read the rule before the monster starts.
    m.sat = true; m.grace = S.t + (g.kind === 'death' ? 0 : 2.5 * react())
    m.next = m.grace + ({ frank: rnd(...MONSTERS.frank.every) * .6, bog: 3, wolf: rnd(...MONSTERS.wolf.wind) * .6 }[g.kind] ?? 0)
  }
  const send = g => { g.t = g.st === 'loose' ? .5 : 0; g.st = 'out'; g.mood = 0; g.head = 0; g.act = g.kind === 'banshee' ? 'asleep' : 'calm'; served++; for (const [, p] of list()) if (g.kind === 'medusa') p.stone = 0 }
  const book = (g, grade, by) => { best += MONSTERS[g.kind].tip * GRADES[0][2] * L.tip; cuts.push({ guest: g.id, kind: g.kind, style: g.style, hair: g.hair.map(h => [...h]), score: g.score, grade, by, name: S.players[by]?.name ?? null }) }
  const miss = g => { book(g, 'strike', null); send(g) }
  function finish(g, id) {
    const m = G.get(g.id), grade = g.kind === 'death' ? 'adores' : gradeOf(g.score, m.base), tip = Math.round(MONSTERS[g.kind].tip * L.tip * GRADES.find(x => x[1] === grade)[2])
    S.tips += tip; book(g, grade, id); send(g)
    ev('finish', { g: g.id, kind: g.kind, score: g.score, grade, tip, by: id, hair: g.hair.map(h => [...h]), style: g.style })
    if (grade === 'strike') strike(g.score < GRADES[2][0] ? `${name(g)} looks nothing like the card.` : `${name(g)} looks the same as before.`)
  }
  function strike(why) { S.strikes++; ev('strike', { why }); if (S.strikes >= S.maxStrikes) lose(`${['No', 'One', 'Two', 'Three', 'Four', 'Five'][S.maxStrikes]} customers went home angry.`) }

  // ---------- the end ----------
  function results(won) {
    const r = best ? S.tips / best : 0
    const stars = over ? served >= 20 ? 3 : served >= 12 ? 2 : served >= 6 ? 1 : 0 : !won ? 0 : r >= .72 && !S.strikes ? 3 : r >= .5 && S.strikes < 2 ? 2 : 1
    S.results = { stars, tips: S.tips, cuts }
  }
  function lose(why) { if (S.phase !== 'open') return; S.phase = 'lost'; S.why = why; S.goal = why; results(false); ev('lost', { why }) }
  function win() { S.phase = 'won'; S.clock = 1; S.goal = 'The sun comes up. You made it.'; results(true); ev('won', { stars: S.results.stars }) }

  // ---------- one plain sentence for the whole team ----------
  // Every sentence comes with its place, so the screen can point there: card, rack, mirror, blinds, lights, g + customer, p + player.
  // A warning stays for a moment after it is over, so the line does not flicker.
  function goal() {
    for (const g of S.guests) if (g.st === 'sit' && g.kind !== 'death') g.now = gradeOf(g.score, G.get(g.id).base)
    const [text, step = 0, g = null, at = '', need = ''] = work(), w = danger(); S.step = step; S.who = g?.id ?? 0; S.need = need
    if (w) { warned = w[0]; warnedAt = S.t; S.hot = true; S.at = w[1] || '' } else if (S.t - warnedAt < .6 && S.goal === warned) return warned; else { S.hot = false; S.at = at }
    return w ? w[0] : text
  }
  function danger() {
    const a = S.guests, find = (k, f = () => true) => a.find(g => g.kind === k && g.st === 'sit' && f(g))
    const down = list().find(([, p]) => p.down), d = find('death'), loose = a.find(g => g.st === 'loose'), moon = find('wolf'), s = find('banshee'), doll = find('doll', g => g.act === 'cue')
    if (s?.act === 'cue') return ['Sheila wakes up! Get far away from her.']
    if (loose) return [loose.seen ? 'Keep looking at Dolly, press E on her to send her back.' : 'Dolly left her chair. Look at her.', 'g' + loose.id]
    if (find('count', g => g.act === 'rage')) return ['The Count sees the mirror. Push it away from him.', 'mirror']
    if (moon && S.blinds > .5) return ['Moonlight makes Wolfgang grow. Close the blinds.', 'blinds']
    if (find('medusa', g => g.mood > .15)) return ['Do not look at Madame M. Look away now.']
    if (down && S.solo) return ['You are down. Hold on, you get up in a moment.']
    if (down && !d) return [`${down[1].name} is down. Hold E next to the lump of clay.`, 'p' + down[0]]
    if (doll) return ['Nobody looks at Dolly. Look at her.', 'g' + doll.id]
    if (find('nana', g => g.act === 'offended')) return ['Nana Boo hates the light. Switch the lights off.', 'lights']
    if (s?.mood > .5) return ['Too loud! Be quiet or Sheila wakes up.']
    if (!d && find('frank', g => g.act !== 'calm')) return ['Frank sparks. Do not cut him until it stops.']
    if (!d && find('wolf', g => g.act === 'cue')) return ['The wind shakes the blinds. Stay close to them.', 'blinds']
    return null
  }
  function work() {
    const a = S.guests, sat = a.filter(g => g.st === 'sit'), d = sat.find(g => g.kind === 'death'), at = g => 'g' + g.id
    if (d) return d.score >= 1 ? ['The right hair is gone. Hold E to let Mister D. go.', 3, d, at(d)] : !d.known ? ['Look at the card of Mister D. One hair has to go.', 1, d, 'card'] : ['Cut the one hair Mister D. has on the card, no other.', 2, d, at(d), 'scissors']
    const low = sat.find(g => g.left < 20); if (low) return /strike|hates/.test(low.now) ? [`${name(low)} is about to leave. Cut faster.`, 2, low, at(low)] : [`${name(low)} is about to leave. Hold E to finish now.`, 3, low, at(low)]
    const right = sat.find(g => g.now === 'adores'); if (right) return [`${name(right)} loves it already. Hold E to finish.`, 3, right, at(right)]
    // Alone one customer after the other, the one who has less time first. A team reads the next card while somebody cuts.
    const soon = sat.sort((x, y) => x.left - y.left), g = S.solo ? soon[0] : soon.find(g => !g.known) || soon[0], come = a.find(g => g.st === 'in')
    if (g && !g.known) return S.solo ? [`Look at the wish card of ${name(g)} in the back room.`, 1, g, 'card'] : ['Read the card in the back room and tell the others.', 1, g, 'card']
    // the card is known and the customer still walks: time to get the room ready
    if (!g && come?.known && come.kind === 'nana' && S.lights) return ['Nana Boo is coming. Switch the lights off for her.', 2, come, 'lights']
    if (!g && come?.known && come.kind === 'medusa' && S.mirror.at !== come.chair) return [`Push the mirror to chair ${come.chair}, Madame M. is coming.`, 2, come, 'mirror']
    if (!g) return come ? come.known ? [`You know the card. Wait until ${name(come)} sits.`, 2, come, at(come)] : [`${name(come)} comes in. The wish card hangs in the back room.`, 1, come, 'card'] : [over || next < total ? 'Get ready. The next customer is on the way.' : 'That was the last customer.']
    if (g.kind === 'nana' && S.lights) return ['Switch the lights off to see Nana Boo.', 2, g, 'lights']
    if (!S.lights && !a.some(g => g.kind === 'nana' && present(g))) return ['Nobody needs the dark any more. Switch the lights on.', 2, g, 'lights']
    if (g.kind === 'medusa' && S.mirror.at !== g.chair) return ['Push the mirror in front of Madame M.', 2, g, 'mirror']
    if (g.kind === 'bog' && g.hair.filter(h => h[3]).length > 6) return ['Dry the wet hair of Bog, then cut it.', 2, g, at(g), 'dryer']
    // first the length, then what is too short, then colour, then puff. With Madame M. the front is left for the mirror
    const w = styleOf(g.style), snakes = g.kind === 'medusa', front = i => SLOTS[i].dir[2] > .2, good = (h, i) => h[0] === w.len[i] && (!h[0] || h[1] === w.col[i] && h[2] === w.puff[i])
    const back = snakes && g.hair.some((h, i) => !front(i) && !good(h, i)), any = f => g.hair.some((h, i) => !(back && front(i)) && f(h, i))      // back: only the parts that are safe without the mirror count
    if (snakes && !back) return ['Now the front of Madame M. Aim at her hair in the mirror.', 2, g, at(g), any((h, i) => h[0] > w.len[i] || h[0] && h[1] && !w.col[i]) ? 'scissors' : any((h, i) => h[0] < w.len[i]) ? 'tonic' : any((h, i) => h[0] && h[1] !== w.col[i]) ? 'dye' : 'dryer']
    if (any((h, i) => h[0] > w.len[i])) return [back ? 'Cut Madame M. from behind, like on the card.' : `Cut the hair of ${name(g)} like on the card.`, 2, g, at(g), 'scissors']
    if (any((h, i) => h[0] && h[1] && !w.col[i])) return ['Some hair has paint by mistake. Cut it off and let it grow again.', 2, g, at(g), 'scissors']      // before the length, else tonic makes the painted hair longer for ever
    if (any((h, i) => h[0] < w.len[i])) return ['Some hair is too short now. Hair tonic makes it longer.', 2, g, at(g), 'tonic']
    if (any((h, i) => h[0] && h[1] !== w.col[i])) return [back ? 'Now the colour from behind, with the dye gun.' : 'The length is right. Now the colour, with the dye gun.', 2, g, at(g), 'dye']
    return [back ? 'Now puff up the back with the dryer.' : 'Length and colour are right. Now puff it up with the dryer.', 2, g, at(g), 'dryer']
  }
  function clock(dt) {
    let done = served; for (const g of S.guests) if (present(g)) done += g.st === 'in' && !G.get(g.id).sat ? .1 : .15 + .6 * (1 - g.left / g.patience)
    const want = over ? 1 - Math.exp(-done / 9) : Math.min(.985, done / total)
    S.clock = Math.max(S.clock, S.clock + clamp(want - S.clock, 0, .012 * dt + (want - S.clock) * .25 * dt))
  }

  function tick(dt) {
    S.t += dt; if (S.phase !== 'open') { for (const g of [...S.guests]) if (g.st === 'out') { g.t += dt; goOut(g, dt) } return }      // nobody freezes in the middle of a step
    if (S.mirror.k < 1) { S.mirror.k = Math.min(1, S.mirror.k + dt / MIRROR.time * (up.has('wheels') ? 2 : 1)); if (S.mirror.k >= 1) S.mirror.from = S.mirror.at }
    S.blinds = clamp(S.blinds + (open ? dt : -dt) * 2, 0, 1)
    stepPlayers(dt); if (S.phase !== 'open') return
    schedule(dt); stepGuests(dt); if (S.phase !== 'open') return
    clock(dt)
    if (!over && next >= total && !S.guests.some(present)) { over2 += dt; if (over2 > 2.5) return win() } else over2 = 0      // time for the flash and the tip
    goalIn -= dt; if (goalIn <= 0) { goalIn = .2; S.goal = goal() }
  }

  // ---------- actions ----------
  const no = why => ({ ok: false, why }), YES = { ok: true }
  const ACTS = {
    take(p, m, a) { if (!own(TOOLS, a.tool)) return no('There is no such tool.'); if (Math.hypot(Math.max(0, Math.abs(p.x - PLACES.rack.x) - .65), Math.max(0, Math.abs(p.z - PLACES.rack.z) - .25)) > USE) return no('The tools hang on the rack.'); p.tool = a.tool; return YES },
    color(p, m, a) { if (!COLORS.some(c => c.id === a.dye)) return no('There is no such colour.'); p.dye = a.dye; return YES },
    hair(p, m, a, id) {
      const g = S.guests.find(g => g.id === a.g), T = TOOLS[p.tool]
      if (!g) return no('Nobody sits there.')
      if (!Number.isInteger(a.s) || !SLOTS[a.s]) return no('Aim at the hair.')
      if (g.st === 'loose') return no('Send Dolly back to her chair first.')
      if (g.st !== 'sit') return no('Wait until the customer sits.')
      if (dist(p, g) > T.reach) return no('Too far away.')
      if (a.via === 'mirror' && S.mirror.k < 1) return no('The mirror is still rolling.')
      if (a.via === 'mirror' && Math.abs(MIRROR.spots[S.mirror.at] - g.x) > 2.8) return no('The mirror is not here.')
      if (S.t < m.ready - .06) return no(m.ready - S.t > .35 ? 'Not so fast.' : '')       // a little slack for the network. Fast clicks with the scissors get no lecture
      if (g.kind === 'nana' && S.lights) return no('You cannot see her hair. Switch the lights off.')
      const h = g.hair[a.s], ready = () => { m.ready = Math.max(S.t, m.ready) + T.cool * (p.tool === 'scissors' && up.has('sharp') ? GAIN.sharp : 1); noisy(id, T.noise, Math.min(.5, T.cool)) }
      if (g.kind === 'death') return death(p, g, a.s, id, ready)
      if (p.tool === 'scissors') {
        if (g.kind === 'frank' && g.act === 'live') { ready(); knock(id, 'shock', g); return no('Zap! His bolts were live.') }
        if (!h[0]) return no('Nothing left to cut here.')
        ready(); if (h[3]) { ev('slipoff', { g: g.id, s: a.s, by: id }); return no('Wet hair slips. Dry it first.') }
        if (!--h[0]) h[1] = h[2] = 0                                                       // a bald spot has no colour
        ev('cut', { g: g.id, s: a.s, by: id, tool: p.tool, len: h[0] }) }
      else if (p.tool === 'tonic') { if (h[0] >= MAXLEN) return no('It does not grow any longer.'); ready(); h[0]++; ev('cut', { g: g.id, s: a.s, by: id, tool: p.tool, len: h[0] }) }
      else if (!h[0]) return no('There is no hair here.')
      else if (p.tool === 'dye') { if (h[1] === p.dye) return no(`This is ${COLORS[p.dye].name} already.`); ready(); h[1] = p.dye; ev('color', { g: g.id, s: a.s, by: id, col: h[1] }) }
      else { ready(); if (h[3]) h[3] = 0; else h[2] ^= 1; ev('puff', { g: g.id, s: a.s, by: id, puff: h[2], wet: h[3] }) }
      g.score = scoreHair(g.hair, g.style); g.now = gradeOf(g.score, G.get(g.id).base); return YES
    },
    done(p, m, a, id) {
      const g = S.guests.find(g => g.id === a.g); if (!g) return no('Nobody sits there.')
      if (g.st === 'loose') return no('Send Dolly back to her chair first.')
      if (g.st !== 'sit') return no('Wait until the customer sits.')
      if (dist(p, g) > USE) return no('Too far away.')
      if (g.kind === 'nana' && S.lights) return no('You cannot see her. Switch the lights off.')
      if (g.kind === 'death' && g.score < 1) return no('One hair has to go first.')
      finish(g, id); return YES
    },
    mirror(p, m, a) {
      if (a.dir !== 1 && a.dir !== -1) return no('Push it left or right.')
      const x = mirrorX(S.mirror), dx = Math.max(0, Math.abs(p.x - x) - MIRROR.w / 2)
      if (Math.hypot(dx, p.z - MIRROR.z) > USE) return no('The mirror is too far away.')
      if (S.mirror.k < 1) return no('The mirror is still rolling.')
      const to = MIRROR.order[MIRROR.order.indexOf(S.mirror.at) + a.dir]; if (!to) return no('The rail ends here.')
      S.mirror = { from: S.mirror.at, at: to, k: 0 }; ev('mirror', { at: to }); return YES
    },
    blinds(p, m) {
      if (dist(p, PLACES.blinds) > USE) return no('The blinds are too far away.')
      if (S.t < m.touch) return no('Not so fast.'); m.touch = S.t + .4; open = !open; ev('blinds', { open }); return YES
    },
    lights(p, m) {
      if (dist(p, PLACES.lights) > USE || !inSalon(p)) return no('The light switch is too far away.')
      if (S.t < m.touch) return no('Not so fast.'); m.touch = S.t + .4; S.lights = !S.lights; ev('lights', { on: S.lights }); return YES
    },
    dry(p, m, a, id) {
      const w = S.puddles.find(w => w.id === a.p); if (!w) return no('There is no puddle.')
      if (p.tool !== 'dryer') return no('Take the dryer for that.')
      if (dist(p, w) > TOOLS.dryer.reach) return no('Too far away.')
      if (S.t < m.ready - .06) return no('Not so fast.')
      m.ready = Math.max(S.t, m.ready) + TOOLS.dryer.cool; noisy(id, TOOLS.dryer.noise); w.r -= .17; if (w.r <= .15) S.puddles.splice(S.puddles.indexOf(w), 1); return YES
    },
    back(p, m, a) {
      const g = S.guests.find(g => g.id === a.g); if (g?.st !== 'loose') return no('She sits already.')
      if (dist(p, g) > USE) return no('Too far away.'); goHome(g); return YES
    },
    revive(p, m, a, id) {
      if (!a.on) { m.help = null; return YES }
      const f = own(S.players, String(a.p)) && String(a.p) !== id ? S.players[a.p] : null; if (!f?.down) return no('Nobody needs help here.')
      if (reaper()) return no('Nobody gets up while Mister D. sits here.')
      if (dist(p, f) > USE) return no('Too far away.'); m.help = String(a.p); return YES
    }
  }
  function death(p, g, s, id, ready) {
    if (p.tool !== 'scissors') return no('He wants one cut. Take the scissors.')
    if (!g.hair[s][0]) return no('Nothing to cut here.')
    ready(); const second = g.score >= 1; g.hair[s] = [0, 0, 0, 0]; ev('cut', { g: g.id, s, by: id, tool: p.tool, len: 0 })
    if (second) lose('That was one hair too many for Mister D.')
    else if (s !== g.slot) lose('That was the wrong hair of Mister D.')
    else g.score = 1
    return YES
  }

  const api = {
    state: S,
    step(dt) { if (!num(dt) || dt <= 0 || !P.size) return; for (let left = Math.min(dt, 1); left > 1e-6; left -= TICK) tick(Math.min(left, TICK)) },
    pose(id, q) {
      if (!own(S.players, String(id)) || !q || typeof q !== 'object') return
      const p = S.players[id]
      if (num(q.yaw)) p.yaw = wrap(q.yaw); if (num(q.pitch)) p.pitch = clamp(q.pitch, -1.55, 1.55); if (num(q.mic)) p.mic = clamp(q.mic, 0, 1)
      if (p.down || p.slip > 0) { p.run = false; return }                                  // who lies on the floor stays there
      if (num(q.x) && num(q.z)) { p.x = clamp(q.x, -4.95, 8.95); p.z = clamp(q.z, -3.95, 3.95) } p.run = !!q.run
    },
    act(id, a) {
      id = String(id); if (!own(S.players, id)) return no('You are not in this salon.')
      if (!a || typeof a !== 'object' || typeof a.a !== 'string') return no('That does not work.')
      const p = S.players[id], m = P.get(id)
      if (a.a === 'say') { if (!Number.isInteger(a.w) || !WORDS[a.w]) return no('There is no such word.'); if (S.t < m.talk) return no('Not so fast.'); m.talk = S.t + .35; ev('say', { p: id, w: a.w }); return YES }
      if (a.a === 'ping') { if (!num(a.x) || !num(a.y) || !num(a.z)) return no('That does not work.'); if (S.t < m.talk) return no('Not so fast.'); m.talk = S.t + .35; ev('ping', { p: id, x: clamp(a.x, -6, 10), y: clamp(a.y, -1, 4), z: clamp(a.z, -5, 5) }); return YES }
      if (!own(ACTS, a.a)) return no('That does not work.')
      if (S.phase !== 'open') return no('The night is over.')
      if (p.down) return no('You are down.'); if (p.slip > 0) return no('Get up first.')
      return ACTS[a.a](p, m, a, id)
    },
    join(player) { return addPlayer(player) },
    leave(id) {
      id = String(id); if (!own(S.players, id)) return
      delete S.players[id]; P.delete(id); for (const m of P.values()) if (m.help === id) m.help = null
      const a = list(); S.solo = a.length < 2; if (a.length === 1) a[0][1].lives = Math.max(a[0][1].lives, 1)
      checkDown(false)
    },
    drain() { const e = events; events = []; return e }
  }
  for (const p of players) addPlayer(p)
  S.goal = goal(); return api
}
