// My own two hands with the tool in view. The actions are poses in PUPPET_FPS steps, every picture in between is drawn.
import * as THREE from 'three'
import { COLORS, PUPPET_FPS } from './data.js'
import { solid, rnd } from './hair.js'

const PI = Math.PI, V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z)
const mat = (c, o = {}) => new THREE.MeshStandardMaterial({ color: c, roughness: .7, ...o }), mesh = (g, m, x = 0, y = 0, z = 0) => { const o = new THREE.Mesh(g, m); o.position.set(x, y, z); return o }
const box = (x, y, z) => new THREE.BoxGeometry(x, y, z), rod = (r, l, r2 = r) => new THREE.CylinderGeometry(r, r2, l, 12)

// ---------- grey stand-ins. A tool points to -z, its top is +y, the grip is at the origin ----------
const stands = {}; function standTool(t) {
  const g = new THREE.Group(), steel = mat('#b9c0c6', { metalness: .7, roughness: .3 }), red = mat('#a8433c'), cream = mat('#e8dfc8')
  if (t === 'scissors') for (const [n, s] of [['scissors_a', 1], ['scissors_b', -1]]) { const b = new THREE.Group(); b.name = n; b.add(mesh(new THREE.ConeGeometry(.019, .19, 4).rotateX(-PI / 2).scale(1, .3, 1), steel, s * .008, s * .003, -.088), mesh(box(.011, .008, .07), steel, -s * .012, s * .003, .03), mesh(new THREE.TorusGeometry(.024, .0065, 6, 16).rotateX(PI / 2), red, -s * .028, 0, .085)); g.add(b) }
  if (t === 'tonic') g.add(mesh(rod(.032, .11), mat('#3f7f77', { roughness: .25 }), 0, .02, 0), mesh(rod(.012, .035, .02), cream, 0, .09, 0))
  if (t === 'dye') { const tank = mesh(rod(.026, .06), mat('#ffffff', { name: 'tint' }), 0, .085, 0); tank.name = 'dye_tank'; g.add(mesh(box(.026, .1, .034), cream, 0, -.02, .02), mesh(rod(.02, .15).rotateX(PI / 2), cream, 0, .035, -.02), mesh(rod(.01, .03).rotateX(PI / 2), steel, 0, .035, -.11), tank) }
  if (t === 'dryer') g.add(mesh(box(.03, .11, .036), red, 0, -.02, .02), mesh(rod(.04, .13).rotateX(PI / 2), red, 0, .055, -.02), mesh(rod(.026, .05, .036).rotateX(PI / 2), mat('#2d2a30'), 0, .055, -.11))
  return g
}
// where the nodes of tools.glb sit in the hand: turn, size and shift into the frame of the stand-ins
const FIT = { scissors: [0, 0, 0], tonic: [0, 0, 0], dye: [0, 0, 0], dryer: [0, 0, 0] }
export const NODES = { scissors: ['scissors_a', 'scissors_b'], tonic: ['tonic'], dye: ['dye', 'dye_tank'], dryer: ['dryer'] }
export function toolModel(t, A) {
  if (!NODES[t]) return null; const src = A?.tools, list = NODES[t].map(n => src?.getObjectByName(n)); if (!list[0]) return (stands[t] ??= standTool(t)).clone(true)
  const g = new THREE.Group(), base = list[0], at = V().setFromMatrixPosition((base.updateWorldMatrix(true, true), base.matrixWorld))
  list.forEach(o => { if (!o || (o !== base && inside(o, base))) return; const c = o.clone(true); o.updateWorldMatrix(true, false); c.position.setFromMatrixPosition(o.matrixWorld).sub(at); if (t === 'scissors') c.position.set(0, 0, 0); g.add(c) })
  g.rotation.set(...FIT[t]); const w = new THREE.Group(); w.add(g); w.traverse(o => { if (o.isMesh) o.castShadow = true }); return w
}
const inside = (o, p) => { while (o) { if (o === p) return true; o = o.parent } return false }

// ---------- the moves, one pose per step: [right, up, forward, nod, turn, roll] against the rest pose, then the blades or the squeeze, then the twist of the forearm ----------
const OPEN = .66, MOVES = {
  scissors: [[-.026, .030, .060, -.10, 0, .05, 0], [-.028, .026, .068, -.04, 0, .02, 0], [-.006, .004, -.008, .05, 0, -.03, .92], [0, 0, 0, 0, 0, 0, OPEN]],
  jam: [[.004, .006, .045, -.05, 0, .12, .3], [-.006, .004, .040, -.05, 0, -.12, .4], [.005, 0, .03, 0, 0, .08, .3], [0, 0, 0, 0, 0, 0, OPEN]],
  tonic: [[.02, .05, .02, 0, -.10, 0, .1, .6], [.05, .10, .05, 0, -.45, .1, .6, 1.75], [.05, .085, .05, 0, -.52, .2, 1, 2.0], [.05, .10, .05, 0, -.48, .1, .5, 1.85], [.05, .085, .05, 0, -.52, .2, 1, 2.0], [.02, .04, .02, 0, -.12, 0, .2, .7], [0, -.01, -.01, 0, 0, 0, 0, -.12], [0, 0, 0, 0, 0, 0, 0, 0]],
  dye: [[0, .012, -.045, -.20, 0, .02, 1], [0, .006, -.028, -.10, 0, -.02, 1], [0, .010, -.036, -.14, 0, .02, 1], [0, 0, .006, .04, 0, 0, .3], [0, 0, 0, 0, 0, 0, 0]],
  dryer: [[.003, .010, -.030, -.09, 0, .05, 1], [-.003, .013, -.024, -.05, .02, -.04, 1], [.003, .008, -.030, -.09, -.02, .05, 1], [-.003, .013, -.024, -.05, .02, -.04, 1], [.003, .008, -.028, -.08, -.02, .04, 1], [-.002, .004, -.01, .03, 0, -.02, .4], [0, 0, 0, 0, 0, 0, 0]],
  empty: [[-.03, .05, .10, -.25, .1, 0, 0], [-.03, .05, .13, -.3, .1, 0, 0], [-.02, .03, .05, -.1, 0, 0, 0], [0, 0, 0, 0, 0, 0, 0]],
  no: [[.012, 0, 0, 0, .06, 0, 0], [-.012, 0, 0, 0, -.06, 0, 0], [.006, 0, 0, 0, .03, 0, 0], [0, 0, 0, 0, 0, 0, 0]] }
// The free hand stays out of the picture. It comes up when it has something to do and leaves again a second later
const LEFT = { scissors: [[0, 0, .01], [.005, .005, .01], [-.015, -.012, -.01], [-.010, -.008, 0]], jam: [[0, 0, 0], [.004, .003, 0], [0, 0, 0], [-.01, -.01, 0]], tonic: [[-.01, -.01, 0], [0, .010, .01], [0, .003, .01], [0, .010, .01], [0, .003, .01], [-.01, -.01, 0], [-.01, -.01, 0], [-.01, -.01, 0]], empty: [[0, 0, .05], [0, 0, .08], [-.01, -.01, .02], [-.01, -.01, 0]] }
const SIZE = .82, HELP = [-.158, -.178, -.40], AWAY = [-.19, -.355, -.36], STAY = 11, RISE = [0, .62, 1.05, 1]
// where the hand rests and how the tool points in it. The arm comes from below, so the sleeve leaves the picture soon. Scissors show their open blades
const ARM = { R: [.50, .50, 0], L: [.50, -.60, 0] }
const REST = { scissors: [.172, -.176, -.36, .66, .44, -.06], tonic: [.176, -.158, -.36, .05, .12, -.12], dye: [.166, -.153, -.35, .05, .17, -.04], dryer: [.170, -.158, -.35, .05, .19, -.05], empty: [.2, -.22, -.36, .1, .1, 0] }

export function makeHands(camera, A) {
  // everything is half as big and half as far away: looks the same and never pokes through a wall
  const K = .5, group = new THREE.Group(), right = new THREE.Group(), left = new THREE.Group(), grip = new THREE.Group(); group.name = 'hands'; group.scale.setScalar(K); group.add(right, left); camera.add(group)
  // smaller than life and low in the corner: the hands must not stand between the eyes and the mirror
  right.scale.setScalar(SIZE); left.scale.setScalar(SIZE)
  // a little lamp light of their own: the player starts beside the neon sign, where no lamp reaches, and red hands look like blood
  const lit = new Map(), FILL = .2, fill = o => o.traverse(q => { const m = q.material; if (!q.isMesh || !m.map || /tint|glass/i.test(m.name) || m.emissiveMap || m.emissive.getHex()) return; if (!lit.has(m)) { const c = m.clone(); c.emissive.set('#ece6ee'); c.emissiveMap = m.map; c.emissiveIntensity = FILL; lit.set(m, c) } q.material = lit.get(m) })
  const own = [], skin = mat('#d9b49a'), cloth = mat('#7f8f9c')
  const hand = side => { const g = new THREE.Group(), src = A?.tools?.getObjectByName('hand_' + side), sl = A?.tools?.getObjectByName('sleeve')
    const put = o => { const s = solid(o), m = new THREE.Mesh(s.geo, s.mat); own.push(s.geo); g.add(m); return m }; if (src) { g.userData.fist = put(src); const q = side === 'R' && A.tools.getObjectByName('hand_R_scissors'); if (q) { g.userData.cut = put(q); g.userData.cut.visible = false } } else { const k = side === 'R' ? 1 : -1; g.add(mesh(new THREE.SphereGeometry(.034, 16, 12).scale(.9, .8, 1.15), skin)); for (let i = 0; i < 3; i++) g.add(mesh(new THREE.CapsuleGeometry(.0115, .03, 4, 8).rotateZ(PI / 2 * k).rotateY(.2), skin, -k * .018, .018 - i * .02, -.022)); g.add(mesh(new THREE.CapsuleGeometry(.012, .03, 4, 8).rotateX(-1), skin, k * .012, .03, -.018)) }
    if (sl) put(sl); else g.add(mesh(rod(.036, .24, .05).rotateX(-PI / 2 + .0), cloth, 0, -.012, .15)); return g }
  const hr = hand('R'), hl = hand('L'); fill(hr); fill(hl); right.add(hr, grip); left.add(hl); left.rotation.set(...ARM.L)
  let tool = null, dye = 1, model = null, tint = [], a = null, b = null, swap = -1, next = null, move = null, f = 0, time = 0, acc = 0, n = 0, ph = 0, amp = 0, sink = 1, blade = OPEN, first = true, qa, qb, squeeze = null, help = 0, idle = 99
  const col = () => new THREE.Color(COLORS[dye]?.hex || '#efe4cb')
  function wear(t) { model?.removeFromParent(); for (const m of tint) m.dispose(); tint = []; tool = t; model = toolModel(t, A); a = b = null; const { fist, cut } = hr.userData; if (cut) { cut.visible = t === 'scissors'; fist.visible = !cut.visible } if (!model) return; fill(model); a = model.getObjectByName('scissors_a'); b = model.getObjectByName('scissors_b')
    // measured before the tool hangs in the hand, so the look of the player does not change it: the fingers sit 80 % of the way from the screw to the end of the rings
    if (a) { qa = a.quaternion.clone(); qb = b?.quaternion.clone(); model.updateMatrixWorld(true); const w = new THREE.Box3().setFromObject(a).union(new THREE.Box3().setFromObject(b || a)); model.position.set(0, 0, -w.max.z * .8) } grip.add(model)
    const tank = model.getObjectByName('dye_tank'); if (t === 'dye') (tank || model).traverse(o => { if (!o.isMesh || !(tank || /tint/i.test(o.material.name))) return; if (tank && !/tint/i.test(o.material.name) && o !== tank) return; o.material = o.material.clone(); o.material.color.copy(col()); o.material.emissive.copy(col()); tint.push(o.material) }) }
  // ---- drops, spray and warm air: one set of small balls ----
  const N = 60, bits = Array.from({ length: N }, () => ({ life: 0 })), spray = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 1), new THREE.MeshStandardMaterial({ roughness: .35, transparent: true, opacity: .9 }), N), M = new THREE.Matrix4(), Q = new THREE.Quaternion(), S = V(), S2 = V(), C = new THREE.Color(); spray.frustumCulled = false; group.add(spray); own.push(spray.geometry, spray.material); for (let i = 0; i < N; i++) spray.setColorAt(i, C.set('#fff'))
  const shoot = (count, o) => { for (const p of bits) { if (count <= 0) return; if (p.life > 0) continue; p.long = 0; p.moved = false; Object.assign(p, o(count--)) } }
  const MUZZLE = { tonic: [0, .115, 0], dye: [0, .035, -.13], dryer: [0, .055, -.13] }, muzzle = t => { const o = A?.tools?.getObjectByName('muzzle_' + t); return (o ? o.position.clone() : V(...MUZZLE[t])).applyQuaternion(grip.quaternion).multiplyScalar(SIZE).add(right.position) }
  function puffs() {
    const k = move && MOVES[move][f]; if (!k) return; const aim = V(0, .0, -1.15)
    if (move === 'dye' && k[6] === 1) { const m = muzzle('dye'); shoot(14, i => { const r = rnd(n * 9 + i), q = rnd(n * 5 + i * 3); return { p: m.clone(), v: aim.clone().add(V((r - .5) * .36, (q - .5) * .36, 0)).sub(m).multiplyScalar(2.2 + r * 1.4), life: 4, max: 4, r: .0032 + q * q * .0058, g: 0, c: col().clone(), grow: 1.22 } }) }
    if (move === 'dryer' && k[6] === 1) { const m = muzzle('dryer'); shoot(5, i => { const r = rnd(n * 9 + i), q = rnd(n * 5 + i * 3); return { p: m.clone().add(V((r - .5) * .05, (q - .5) * .05, 0)), v: aim.clone().add(V((r - .5) * .42, (q - .5) * .42, 0)).sub(m).multiplyScalar(2.6), life: 4, max: 4, r: .0026, g: 0, c: C.set('#fff3da').clone(), long: 20, grow: 1.08 } }) }
    if (move === 'tonic' && k[6] === 1) { const m = muzzle('tonic'), T = .42; shoot(4, i => { const e = V((rnd(n + i * 3) - .5) * .16, -.02 - rnd(n * 2 + i) * .1, -1.1 + i * .06); return { p: m.clone(), v: e.sub(m).divideScalar(T).add(V(0, 2.4 * T / 2, 0)), life: 5, max: 5, r: .0065 + rnd(i + n) * .006, g: 2.4, c: C.set('#8ff0d8').clone(), grow: 1.06 } }) }
  }
  function step() {
    was = pose(); n++; if (swap >= 0) { swap++; if (swap === 3) { wear(next); move = null } if (swap > 5) swap = -1 }
    if (move && ++f >= MOVES[move].length) move = null; puffs()
    idle = move && LEFT[move] ? 0 : idle + 1; help = idle <= STAY ? Math.min(help + 1, 3) : Math.max(help - 1, 0)
    bits.forEach((p, i) => { if (p.life > 0) { p.v.y -= (p.g || 0) / PUPPET_FPS; p.p.addScaledVector(p.v, 1 / PUPPET_FPS); p.life--; p.r *= p.grow || 1; p.moved = true } }) }
  // k: how far between the last step and this one
  function drops(k) {
    bits.forEach((p, i) => { const on = p.life > 0; Q.identity(); if (on && p.long) Q.setFromUnitVectors(S.set(0, 0, 1), p.v.clone().normalize()); M.compose(on ? S2.copy(p.p).addScaledVector(p.v, p.moved ? (k - 1) / PUPPET_FPS : 0) : S.set(0, 0, 9), Q, on ? V(p.r, p.r, p.r * (p.long || 1)) : S.set(.0001, .0001, .0001)); spray.setMatrixAt(i, M); if (on) spray.setColorAt(i, p.c) }); spray.instanceMatrix.needsUpdate = spray.instanceColor.needsUpdate = true; spray.visible = bits.some(p => p.life > 0)
  }
  // hands dive out of the picture, come back with the new tool and shoot a little over
  const DIP = [0, -.14, -.24, -.06, .016, 0]
  // hand, sleeve and tool turn as one piece. A pour twists the forearm around itself, so the bottle tips to the left
  const qm = new THREE.Quaternion(), E = new THREE.Euler(), armR = new THREE.Quaternion().setFromEuler(new THREE.Euler(...ARM.R)), along = V(0, 0, 1).applyQuaternion(armR)
  const pose = () => ({ k: move ? MOVES[move][Math.min(f, MOVES[move].length - 1)] : [0, 0, 0, 0, 0, 0, tool === 'scissors' ? OPEN : 0], l: move && LEFT[move]?.[Math.min(f, LEFT[move].length - 1)] || [-.01, -.008, 0], up: RISE[help], d: swap >= 0 ? DIP[Math.min(swap, 5)] : 0 })
  let was = null
  function lay(o, t = 1) {
    const R = REST[tool] || REST.empty, to = pose(), from = was || to, mid = (a = 0, b = 0) => a + (b - a) * t, k = Array.from({ length: 8 }, (_, i) => mid(from.k[i], to.k[i])), l = to.l.map((v, i) => mid(from.l[i], v)), up = mid(from.up, to.up), d = mid(from.d, to.d)
    const s = Math.sin(ph), c = Math.abs(Math.cos(ph)), br = Math.sin(time * 1.7) * .0025, run = o?.running ? 1.7 : 1, low = -sink * .34
    right.position.set(R[0] + k[0] + s * .011 * amp * run, R[1] + k[1] + d + low + br - c * .013 * amp * run, R[2] - k[2]); qm.setFromEuler(E.set(-k[3] + d * 1.4, k[4] + s * .02 * amp, k[5] - s * .035 * amp * run)); if (k[7]) qm.multiply(Q.setFromAxisAngle(along, k[7])); grip.quaternion.setFromEuler(E.set(R[3], R[4], R[5])).premultiply(qm); hr.quaternion.copy(qm).multiply(armR)
    left.visible = up > 0; left.position.set(AWAY[0] + (HELP[0] - AWAY[0]) * up + l[0] + s * .012 * amp * run, AWAY[1] + (HELP[1] - AWAY[1]) * up + l[1] + low * .9 + br * .8 - (1 - c) * .013 * amp * run, AWAY[2] + (HELP[2] - AWAY[2]) * up - l[2])
    if (tool === 'scissors') blade = k[6]; if (a) { a.quaternion.copy(qa).premultiply(Q.setFromAxisAngle(axis, blade * .5)); b?.quaternion.copy(qb).premultiply(Q.setFromAxisAngle(axis, -blade * .5)) }
    if (model && tool === 'tonic') { const q = 1 - .16 * k[6]; model.scale.set(q, 1 + .1 * k[6], q) }
  }
  const axis = V(0, 1, 0)
  const api = { group, right, left,
    set(t, d) { if (d != null && d !== dye) { dye = d; for (const m of tint) { m.color.copy(col()); m.emissive.copy(col()) } if (tool === 'dye' && t === 'dye') { move = 'no'; f = 0 } } t = t || null; const now = swap >= 0 && swap < 3 ? next : tool; if (first) { first = false; wear(t); return } if (t !== now) { next = t; swap = 0 } },
    use(t, ok = true) { if (swap >= 0 && swap < 3) { wear(next); swap = -1 } t = t === undefined ? tool : t; move = ok === false ? (t === 'scissors' ? 'jam' : 'no') : MOVES[t] ? t : 'empty'; f = 0; was = null; lay(); right.updateMatrix(); puffs() },
    frame(dt, o = {}) { dt = Math.min(dt, .1); for (const m of [...lit.values(), ...tint]) m.emissiveIntensity = FILL * (o.lamp ?? 1); time += dt; acc += dt; while (acc >= 1 / PUPPET_FPS) { acc -= 1 / PUPPET_FPS; step() }
      amp += ((o.moving ? 1 : 0) - amp) * Math.min(1, dt * 9); ph += dt * (o.running ? 11.5 : 8) * (o.moving ? 1 : 0); sink += ((o.down ? 1 : o.read ? .6 : 0) - sink) * Math.min(1, dt * (o.down ? 9 : 5)); group.visible = sink < .97; const k = Math.min(1, acc * PUPPET_FPS); lay(o, k); drops(k) },
    dispose() { for (const x of [...own, ...tint, ...lit.values()]) x.dispose(); group.removeFromParent() } }
  group.traverse(o => { if (o.isMesh) { o.castShadow = false; o.receiveShadow = false } }); return api
}
