// The small clay things that fly, fall and pile up: coins, notes, dust puffs, sparks, stone shards, the broken comb. All of them come from props.glb.
// Only a picture: nothing in here changes the rules. The way is made in the 12 steps per second of the puppets, show(k) draws every picture in between.
import * as THREE from 'three'
import { PUPPET_FPS as FPS, SEAT_HEAD, SLOTS } from './data.js'
import { rnd } from './hair.js'
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), MOST = 48
// how a thing lies on the floor: turned around x, and half its thickness
const LIE = { coin: [0, .007], note: [0, .007], comb: [-Math.PI / 2, .012], shard: [-Math.PI / 2, .022] }, lie = n => LIE[n.split('_')[0]] || [0, 0]
// tonight's tips on the front desk, beside the bell: [prop, x, z, turn, from this many coins on]. The desk is 1.038 m high
const TILL = [['coin_stack', 2.62, 2.60, .4, 1], ['note', 2.86, 2.56, .5, 60], ['coin_stack', 2.72, 2.71, 2.2, 130], ['note_stack', 2.88, 2.67, -.3, 220], ['coin_stack', 2.53, 2.70, 4.1, 330], ['note_stack', 3.07, 2.60, .25, 450], ['coin_stack', 2.99, 2.54, 5, 600]], DESK = 1.038

export function makeBits(scene, A) {
  const kit = A?.props, free = {}, live = [], why = new Map(), hit = V(); let k = 0, last = null, shown = -1
  const R = (a = 0, b = 1) => a + (b - a) * rnd(++k % 9973 * .731)
  function take(name) {
    const o = free[name]?.pop(); if (o) return o; const src = kit?.getObjectByName(name); if (!src?.isMesh) return null
    const m = src.clone(); m.name = 'bit_' + name; m.castShadow = false; m.receiveShadow = true; if (/^cloud/.test(name)) m.material = m.material.clone(); scene.add(m); return m }
  // one of each stands ready out of sight, so its shader is built while the night loads
  for (const n of kit ? ['coin_1', 'coin_2', 'coin_3', 'note', 'cloud_1', 'cloud_2', 'cloud_3', 'spark_1', 'spark_2', 'comb_l', 'comb_r', 'shard_0'] : []) { const o = take(n); if (o) { o.visible = false; (free[n] ??= []).push(o) } }
  const rest = b => { b.o.visible = false; (free[b.name] ??= []).push(b.o) }
  // p: place, v: metres per second, spin: turn per step, life: steps, wait: steps before it shows
  function add(name, p, v, { spin = [0, 0, 0], life = 20, wait = 0, g = 9, floor = true, size = 1, grow = 1, tint } = {}) {
    if (live.length >= MOST) return; const o = take(name); if (!o) return
    o.position.copy(p); o.rotation.set(R(0, 6), R(0, 6), R(0, 6)); o.scale.setScalar(.001); o.visible = false; if (tint && o.material.color) o.material.color.set(tint); live.push({ name, o, v: v.clone(), spin: [...spin], life, wait, g: floor ? g : g || 0, floor, size, grow, f: 0 }) }
  function move(b) {
    const { o, v, spin } = b; b.from = null; if (b.wait-- > 0) return true; if (++b.f > b.life) { rest(b); return false }
    if (o.visible) b.from = { p: b.p, r: b.r, s: b.s }; if (b.p) { o.position.copy(b.p); o.rotation.copy(b.r) } o.visible = true; v.y -= b.g / FPS; o.position.addScaledVector(v, 1 / FPS); o.rotation.x += spin[0]; o.rotation.y += spin[1]; o.rotation.z += spin[2]
    if (b.floor) { const [turn, h] = lie(b.name); if (o.position.y < h * b.size) { o.position.y = h * b.size
      if (v.y < -1.1) { v.set(v.x * .55, -v.y * .34, v.z * .55); for (let i = 0; i < 3; i++) spin[i] *= .6 } else { v.set(0, 0, 0); b.g = 0; spin.fill(0); const y = o.rotation.y; turn ? o.rotation.set(turn, 0, y) : o.rotation.set(0, y, 0) } } }
    const left = b.life - b.f, pop = b.f === 1 ? .6 : b.f === 2 ? 1.18 : left === 1 ? .7 : left === 0 ? .35 : 1; b.s = b.size * pop * b.grow ** b.f; o.scale.setScalar(b.s); b.p = o.position.clone(); b.r = o.rotation.clone(); return true }
  function show(k) { for (const b of live) { const a = b.from; if (!a) continue; b.o.position.lerpVectors(a.p, b.p, k); if (b.g || !b.floor) b.o.rotation.set(a.r.x + (b.r.x - a.r.x) * k, a.r.y + (b.r.y - a.r.y) * k, a.r.z + (b.r.z - a.r.z) * k); b.o.scale.setScalar(a.s + (b.s - a.s) * k) } }

  // ---- what flies when ----
  const S3 = s => [R(-s, s), R(-s, s), R(-s, s)]
  const puff = (p, n, r, up = .25, tint = '#f1ead9', size = 1) => { for (let i = 0; i < n; i++) { const a = R(0, 6.28); add('cloud_' + (1 + (i + k) % 3), V(p.x + Math.cos(a) * r * .5, p.y + R(0, .05), p.z + Math.sin(a) * r * .5), V(Math.cos(a) * r * 2.4, up * R(.6, 1.4), Math.sin(a) * r * 2.4), { life: 6 + i % 3, g: 0, floor: false, size: size * R(.7, 1.1), grow: 1.07, spin: S3(.2), tint }) } }
  const sparks = (p, n, r, over = 1) => { for (let i = 0; i < n; i++) { const a = R(0, 6.28), e = R(-.4, 1); add('spark_' + (1 + i % 2), V(p.x + Math.cos(a) * r * .6, p.y + e * r * .5, p.z + Math.sin(a) * r * .6), V(Math.cos(a) * r * 3, e * r * 3, Math.sin(a) * r * 3), { life: 3 + i % 2, wait: Math.floor(i / n * over), g: 0, floor: false, size: R(.6, 1.1), spin: [0, 0, R(-.5, .5)] }) } }
  // the customer looks to -z, the hairdressers stand behind the chair: money jumps to them
  function pay(g, tip, grade) { const n = Math.min(11, 2 + Math.round(tip / 9)); for (let i = 0; i < n; i++) add('coin_' + (1 + i % 3), V(g.x + R(-.12, .12), 1.02, g.z + .2), V(R(-1, 1), R(2, 3.3), R(.35, 1.35)), { life: 30 + i, wait: i % 4, spin: S3(1.1), size: 1.25 })
    if (grade === 'adores') for (let i = 0; i < 2; i++) add('note', V(g.x + R(-.2, .2), 1.1, g.z + .15), V(R(-.5, .5), 1.7, R(.4, .9)), { life: 40, wait: 2 + i * 2, g: 2.6, spin: [.25, .3, .2] }) }
  function event(e, state, my) {
    const g = state?.guests?.find(q => q.id === e.g), p = state?.players?.[e.p]
    if (e.e === 'finish' && g) { last = { x: g.x, z: g.z }; if (e.tip > 0) pay(g, e.tip, e.grade) }
    else if (e.e === 'strike' && last) { for (const s of [-1, 1]) add(s < 0 ? 'comb_r' : 'comb_l', V(last.x + s * .05, 1.25, last.z + .3), V(s * R(.5, .9), 2.1, .7), { life: 44, spin: [.5, s * .3, s * .7], size: 1.3 }) }
    else if (e.e === 'puff' && g && e.s != null) { const d = SLOTS[e.s].dir, a = (g.yaw || 0) + Math.PI, c = Math.cos(a), s = Math.sin(a); hit.set(g.x + (d[0] * c + d[2] * s) * .27, SEAT_HEAD + d[1] * .27, g.z + (d[2] * c - d[0] * s) * .27); puff(hit, 2, .1, .3, e.wet === 0 && !e.puff ? '#dfeaf0' : '#f1ead9', .55) }
    else if (e.e === 'live' && g) sparks(V(g.x, SEAT_HEAD - .12, g.z), 9, .24, 26)
    else if (e.e === 'slip' && p) puff(V(p.x, .08, p.z), 4, .28, .3)
    else if (e.e === 'down' && p) { why.set(e.p, e.cause); if (e.p !== my) { if (e.cause === 'shock') sparks(V(p.x, 1.1, p.z), 12, .4, 8); puff(V(p.x, .1, p.z), 5, .34, .4) } }
    else if (e.e === 'up' && p) { if (why.get(e.p) === 'stone' && e.p !== my) for (let i = 0; i < 7; i++) { const a = i * .9; add('shard_' + i, V(p.x + Math.cos(a) * .16, .5 + i % 3 * .25, p.z + Math.sin(a) * .16), V(Math.cos(a) * R(.7, 1.5), R(1, 2.2), Math.sin(a) * R(.7, 1.5)), { life: 26 + i, spin: S3(.8), size: .7 }) } if (e.p !== my) puff(V(p.x, .15, p.z), 4, .3, .4); why.delete(e.p) }
  }

  // ---- the till ----
  const till = kit ? TILL.map(([name, x, z, turn, from]) => { const src = kit.getObjectByName(name); if (!src?.isMesh) return null; const m = src.clone(); m.name = 'till_' + name; m.position.set(x, DESK, z); m.rotation.set(0, turn, 0); m.castShadow = false; m.receiveShadow = true; m.visible = false; scene.add(m); return { m, from, f: 9 } }).filter(Boolean) : []
  const POP = [.5, 1.2, .92, 1.04, 1]
  function step(tips = 0) {
    for (let i = live.length; i--;) if (!move(live[i])) live.splice(i, 1)
    if (tips !== shown) { for (const t of till) { const on = tips >= t.from; if (on && !t.m.visible) t.f = shown < 0 ? 9 : 0; t.m.visible = on } shown = tips }
    for (const t of till) if (t.m.visible && t.f < 9) t.m.scale.setScalar(POP[Math.min(t.f++, 4)]) }
  return { event, step, show, live, clear() { for (const b of live.splice(0)) rest(b); why.clear(); last = null; shown = -1; for (const t of till) { t.m.visible = false; t.m.scale.setScalar(1); t.f = 9 } } }
}
