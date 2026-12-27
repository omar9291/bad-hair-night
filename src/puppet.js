// Every character. The poses are made in PUPPET_FPS steps, every picture in between is drawn: ctx.k (0..1) says how far the way from the last pose to the new one is. Without ctx.k the new pose shows at once.
import * as THREE from 'three'
import { MONSTERS, PUPPET_FPS, SEAT_HEAD, LOOKS, SLOTS, styleOf, GRADES } from './data.js'
import { makeHair, combed, rayRod, stepFloor, showFloor, rnd, HEAD_R } from './hair.js'
import { toolModel } from './hands.js'

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), PI = Math.PI, clamp = (v, a, b) => Math.max(a, Math.min(b, v)), wrap = a => Math.atan2(Math.sin(a), Math.cos(a))
const wave = (n, every, amp = 1) => Math.sin(n / every * PI * 2) * amp

// ---------- grey stand-ins, same names and sizes as the model files. Only for tests, until a file is there ----------
const clay = (c, o = {}) => new THREE.MeshStandardMaterial({ color: c, roughness: .82, ...o })
const part = (name, geo, mat, x = 0, y = 0, z = 0) => { const m = new THREE.Mesh(geo, mat); m.name = name; m.position.set(x, y, z); m.castShadow = m.receiveShadow = true; return m }
const ball = (r, sx = 1, sy = 1, sz = 1) => new THREE.SphereGeometry(r, 22, 16).scale(sx, sy, sz)
const lathe = l => new THREE.LatheGeometry(l.map(([x, y]) => new THREE.Vector2(x, y)), 26)
export function standin(kind) {
  const m = MONSTERS[kind] || { hair: '#4b3d38', skin: '#a9a7a2' }, skin = clay(m.skin), dark = clay('#2d2a30'), cape = clay('#7f3a3f'), cloth = clay(new THREE.Color(m.skin).multiplyScalar(.45)), white = clay('#f3eee2', { roughness: .35 }), R = HEAD_R, root = new THREE.Group(); root.name = 'root'
  const wide = { frank: [1, 1.05, .96], bog: [1.12, .95, 1], wolf: [1, .98, 1], banshee: [.92, 1.12, .95], death: [.95, 1.02, .98], doll: [1.05, 1, 1] }[kind] || [1, 1.04, .98]
  root.add(part('stand', lathe([[0, 0], [.2, 0], [.19, .35], [.17, .7], [.24, 1.1], [.22, 1.32], [.07, 1.42], [.06, 1.5], [0, 1.5]]), cloth), part('sit', lathe([[0, .3], [.4, .3], [.37, .62], [.3, .95], [.23, 1.14], [.08, 1.24], [.07, 1.3], [0, 1.3]]), cape))
  const head = part('head', ball(R, ...wide), skin, 0, SEAT_HEAD, 0); root.add(head)
  const jaw = part('jaw', ball(R * .62, 1, .42, .8), skin, 0, -R * .42, R * .2); jaw.geometry.translate(0, -R * .16, R * .22); head.add(jaw, part('mouth', ball(R * .5, 1, .18, .3), dark, 0, -R * .42, R * .78))
  for (const [s, n] of [[1, 'L'], [-1, 'R']]) { const big = kind === 'doll' ? 1.35 : 1, eye = part('eye_' + n, ball(.034 * big), white, s * .068, .012, R * .84), lid = part('lid_' + n, new THREE.SphereGeometry(.0375 * big, 16, 8, 0, PI * 2, 0, PI / 2), skin, s * .068, .012, R * .84); eye.add(part('pupil', ball(.0145 * big, 1, 1, .5), dark, 0, 0, .0275 * big)); lid.rotation.x = -.82; lid.userData.close = 1.45; head.add(eye, lid)
    const arm = part('arm_' + n, new THREE.CapsuleGeometry(.05, .42, 4, 10).translate(0, -.24, 0), cloth, s * .24, 1.08, 0); arm.add(part('hand', ball(.058), skin, 0, -.5, 0)); root.add(arm)
    if (kind === 'frank') head.add(part('bolt_' + n, new THREE.CylinderGeometry(.022, .022, .09, 8).rotateZ(PI / 2), clay('#9aa0a8', { metalness: .6, roughness: .4 }), s * R * 1.02, -R * .5, 0))
    if (kind === 'wolf') head.add(part('ear_' + n, new THREE.ConeGeometry(.045, .12, 6).translate(0, .05, 0), skin, s * R * .78, R * .72, .02))
    if (kind === 'count') { const c = part('cape_' + n, new THREE.PlaneGeometry(.42, .8, 4, 4).translate(s * .2, -.32, -.06), clay('#3a1f2c', { side: THREE.DoubleSide }), s * .06, 1.2, -.12); root.add(c) } }
  if (kind === 'wolf') head.add(part('snout', ball(.075, 1, .8, 1.5), skin, 0, -.05, R * .95), part('nose', ball(.026), dark, 0, -.02, R * 1.5))
  else head.add(part('nose', ball(.027, .9, 1.1, 1), skin, 0, -.035, R * .97))
  if (kind === 'death') { const h = part('hourglass', lathe([[.05, 0], [.05, .02], [.045, .03], [.008, .09], [.045, .15], [.05, .16], [.05, .18]]), clay('#cfae6a', { transparent: true, opacity: .5 }), -.34, .95, .22), s = clay('#d8b45c'); h.add(part('sand_top', new THREE.ConeGeometry(.036, .05, 10).rotateX(PI).translate(0, .025, 0), s, 0, .092, 0), part('sand_bottom', new THREE.ConeGeometry(.036, .05, 10).translate(0, .025, 0), s, 0, .025, 0)); root.add(h) }
  SLOTS.forEach((s, i) => { const o = new THREE.Object3D(), d = V(...s.dir).normalize(); o.name = 'slot_' + String(i).padStart(2, '0'); o.position.copy(d).multiplyScalar(R * .985).multiply(V(...wide)); o.quaternion.copy(combed(i)); head.add(o) })
  return root
}
const stands = {}; function standStylist(look) {
  const L = LOOKS[look] || LOOKS[0], skin = clay('#d9b49a'), shirt = clay('#e9e2d2'), apron = clay(L.apron, { name: 'apron' }), dark = clay('#3a3440'), root = new THREE.Group(); root.name = 'root'
  root.add(part('body', lathe([[0, .62], [.17, .62], [.2, .8], [.21, 1.05], [.17, 1.24], [.06, 1.32], [.055, 1.38], [0, 1.38]]), shirt)); root.children[0].add(part('front', new THREE.BoxGeometry(.3, .62, .1), apron, 0, .9, .14))
  const head = part('head', ball(.15, 1, 1.08, 1), skin, 0, 1.52, 0); root.add(head); head.add(part('hair', ball(.158, 1, .8, 1), clay(['#7b3b2a', '#2f2a26', '#c9954a', '#5b5470'][look] || '#444'), 0, .05, -.02))
  for (const [s, n] of [[1, 'L'], [-1, 'R']]) { head.add(part('eye_' + n, ball(.022), dark, s * .055, .01, .138)); const a = part('arm_' + n, new THREE.CapsuleGeometry(.045, .4, 4, 10).translate(0, -.23, 0), shirt, s * .22, 1.18, 0); a.add(part('hand', ball(.055), skin, 0, -.48, 0)); root.add(a, part('leg_' + n, new THREE.CapsuleGeometry(.065, .46, 4, 10).translate(0, -.31, 0), dark, s * .095, .67, 0)) }
  return root
}

// ---------- small helpers ----------
let dot; const glowTex = () => { if (dot) return dot; const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d'), g = x.createRadialGradient(32, 32, 0, 32, 32, 32); g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(.25, 'rgba(255,255,255,.55)'); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.fillRect(0, 0, 64, 64); return dot = new THREE.CanvasTexture(c) }
const glow = (c, size) => { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex(), color: c, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, toneMapped: false })); s.scale.setScalar(size); s.visible = false; return s }
// a value that snaps to its target in two or three steps and shoots a little over it
class Ch { constructor(x = 0, k = .62, d = .34) { this.x = this.was = this.to = this.rest = x; this.v = this.v0 = 0; this.k = k; this.d = d } see(k) { const a = k * k, b = a * k; return this.was + (this.x - this.was) * (3 * a - 2 * b) + this.v0 * (b - 2 * a + k) + this.v * (b - a) } step() { this.was = this.x; this.v0 = this.v; this.v = this.v * this.d + (this.to - this.x) * this.k; this.x += this.v } snap(x = this.to) { this.x = this.was = this.to = x; this.v = this.v0 = 0 } }
const top = o => { const b = new THREE.Box3().setFromObject(o); return b.isEmpty() ? 0 : b.max.y }
const tilt = new THREE.Quaternion(), eul = new THREE.Euler(0, 0, 0, 'YXZ')
// moves a named part against the pose it has in the file
function joint(o) { if (!o) return () => {}; const p = o.position.clone(), q = o.quaternion.clone(), s = o.scale.clone(); return (rx = 0, ry = 0, rz = 0, x = 0, y = 0, z = 0, k = 1) => { o.position.set(p.x + x, p.y + y, p.z + z); o.quaternion.copy(q).multiply(tilt.setFromEuler(eul.set(rx, ry, rz, 'YXZ'))); o.scale.copy(s).multiplyScalar(k) } }

// ---------- poses of Dolly. She takes a new one each time nobody looked ----------
// [head turn, nod, tilt, lean, body tilt, left arm forward, left arm out, right arm forward, right arm out, mouth]   'me' = her face finds the nearest player
const DOLL = [['me', 0, .3, 0, 0, 0, 0, 0, 0, 0], ['me', .12, -.42, .06, .04, 0, 0, -.5, .1, .15], ['me', -.1, 0, .14, 0, -.7, .1, -.7, .1, 0], [.5, .3, .2, -.06, .08, 0, .5, 0, 0, 0], ['me', .2, .5, .18, -.06, -1.3, 0, 0, 0, .5], ['me', -.18, -.2, 0, 0, 0, .3, 0, .3, 1]]
const DOLL_LOOSE = [['me', .1, .45, .12, 0, -1.5, .05, -1.5, .05, .4], ['me', -.1, -.6, .05, .1, -2.7, .25, 0, .1, .8], ['me', .3, 0, .3, 0, -.4, .7, -.4, .7, 1], ['me', 0, .8, 0, -.12, -1.5, 0, 0, .2, 0], ['me', .25, -.3, .22, .1, 0, 1.2, -1.6, 0, .6], ['me', -.2, .15, -.08, 0, -2.9, .4, -2.9, .4, 1]]

// ---------- what each kind does with its body. r = the rig, t = the targets of this step ----------
const ACT = {
  frank(r, t, m) {
    const n = r.n; t.hr = (Math.floor(n / 26) % 2 ? .07 : -.06); t.bp += .02; t.lid = .22; if (n % 34 < 3) t.br = .04
    if (r.act === 'cue') { const k = .4 + .6 * m; t.hr = (n % 2 ? .1 : -.1) * k; t.bs = 1.03; t.hup = .015; t.lid = -.3; t.eyx = n % 2 ? .3 : -.3; t.arx = t.alx = -.15; t.jaw = n % 2 ? .12 : 0; r.spark = n % 3 ? .55 + .45 * m : .15; r.stir = .35 }
    else if (r.act === 'live') { t.hr = (rnd(n) - .5) * .34; t.hp = -.12 + (rnd(n + 7) - .5) * .16; t.bs = n % 2 ? 1.07 : .99; t.hup = .03; t.lid = -.35; t.jaw = n % 2 ? .75 : .45; t.arx = t.alx = -1.45 + (rnd(n + 3) - .5) * .3; t.eyx = 0; r.spark = 1.4 + rnd(n) * .8; r.arc = 1; r.stir = 1 }
  },
  medusa(r, t, m) {
    const n = r.n; t.br = wave(n, 40, .03); t.hr = wave(n + 9, 40, -.05); t.hup = wave(n, 20, .004); t.lid = .28 - .6 * m; t.jaw = m > .35 ? .1 + m * .35 : 0; t.eyx = 0; t.hp = -.03 + m * .08
    t.hf = m * .035; r.eyes = m > .02 ? .5 + m * 3.2 : .12; r.stir = m * .8; if (m > .6) t.hr += n % 2 ? .02 : -.02
  },
  count(r, t, m) {
    const n = r.n, look = n % 90; t.hp = -.09; t.lid = .34; t.bp -= .03; if (look > 60 && look < 80) { t.hy += .22; t.hp = -.13 }
    if (r.act === 'rage' || m > .08) { const k = clamp(.35 + m, 0, 1), sh = n % 2 ? 1 : -1; t.bp = .1 + .3 * k; t.hf = .03 + .05 * k; t.hp = -.16 - .1 * k; t.hr = sh * .05 * k; t.jaw = .35 + .55 * k + (n % 2 ? .12 : 0); t.lid = -.28; t.alx = t.arx = -.55 - .55 * k; t.alz = .55 + .75 * k + sh * .06; t.arz = -t.alz; t.cape = k + sh * .06; t.bs = 1 + .07 * k; r.eyes = .6 + 2.6 * k; r.stir = .3 * k } else r.eyes = .1
  },
  wolf(r, t, m) {
    const n = r.n, s = n % 58; t.ear = Math.floor(n / 11) % 3 === 0 ? .25 : 0; if (n % 23 === 0) t.ear = -.5; t.bp += .05
    if (s > 30 && s < 44) { t.hp = -.26; t.hy += (Math.floor(s / 5) % 2 ? .24 : -.2); t.nose = s % 2 ? 1 : 0; t.lid = .55 }                                  // sniffs the air
    if (r.act === 'cue') { t.hp = -.3; t.hy += .3; t.ear = n % 2 ? -.6 : -.3; t.nose = n % 2; t.lid = -.3; t.hup = .02; r.eyes = .4 }                                        // the wind comes, he feels the moon
    else if (r.act === 'grow' || m > .05) { const k = clamp(m * 1.1, 0, 1); t.hp = -.34 + .3 * k; t.jaw = .3 + (n % 2 ? .35 : .05); t.lid = -.2; t.ear = -.7; t.bs = 1 + .08 * k + (n % 2 ? .015 : 0); t.hr = (n % 2 ? 1 : -1) * .05 * k; t.bp = .04 + .16 * k; r.eyes = .3 + 2.4 * k; r.stir = .25 + .5 * k
      if (k > .72) { const c = n % 9; t.hf = c < 3 ? .11 : 0; t.jaw = c < 2 ? 1.1 : c < 4 ? 0 : .6; t.alx = t.arx = c < 4 ? -1.2 : -.7; t.bp += c < 3 ? .18 : 0 } } else r.eyes = 0      // snaps
  },
  nana(r, t, m) {
    const n = r.n; t.bu = .06 + wave(n, 34, .018); t.br = wave(n + 5, 52, .035); t.hr = wave(n, 52, .06); t.lid = .1; t.alx = t.arx = -.18
    if (r.act === 'offended' || m > .5) { const k = r.act === 'offended' ? 1 : (m - .5) * 2, sh = n % 2 ? 1 : -1; t.bu = .06 + .13 * k; t.jaw = .3 + .7 * k; t.lid = -.3; t.alx = -1.2 * k + sh * .1; t.arx = -1.2 * k - sh * .1; t.alz = .9 * k; t.arz = -.9 * k; t.hp = .12 * k; t.hr = sh * .06 * k; r.eyes = 1 + 2 * k; r.stir = .4 * k } else r.eyes = .5
  },
  bog(r, t, m) {
    const n = Math.floor(r.n / 2); t.bs = 1 + wave(n, 22, .022); t.br = wave(n, 60, .05); t.hr = wave(n + 6, 48, .1); t.hp = .1; t.lid = .3; t.jaw = n % 40 > 33 ? .35 : .06; t.hf = .01; if (m > .3) { t.jaw = .2 + m * .4; t.lid = -.1 }
  },
  banshee(r, t, m) {
    const n = r.n, breath = m > .5 ? 16 : 30, b = (n % breath) / breath, inn = b < .45; r.breath = inn ? b / .45 : 1 - (b - .45) / .55
    t.hy = .16; t.hr = .3; t.hp = .26; t.lid = 1; t.bs = 1 + r.breath * .035; t.jaw = inn ? .08 : .3 + (n % 2 ? .1 : 0); t.br = .05; r.bubble = m < .45 ? r.breath : 0
    if (m > .3) { const k = (m - .3) / .7; t.hr = .3 - .34 * k + (n % 7 < 2 ? .08 : 0); t.hp = .26 - .28 * k; t.lid = m > .55 ? (n % 9 < 3 ? .45 : .8) : 1; t.hy = n % 22 < 6 ? -.12 : .16; t.jaw = .1 }
    if (m > .85) { t.lid = n % 4 < 2 ? .1 : .5; t.br = n % 2 ? .03 : -.03 }
    // awake: the eyes snap open, a long breath in. Then the scream
    if (r.act === 'cue') { Object.assign(t, { hy: 0, hr: n % 2 ? .03 : -.03, hp: -.12, lid: -.35, jaw: .12, bs: 1.1, hup: .03, br: 0 }); r.eyes = 1.4; r.bubble = 0; r.stir = .4 }
    if (r.act === 'live' || r.scream > 0) { const sh = n % 2 ? 1 : -1; Object.assign(t, { hy: 0, hr: sh * .07, hp: -.24, jaw: 1.35, lid: -.35, bs: 1.13 + sh * .02, bp: .08, br: 0, hup: .05, alx: -2.45, arx: -2.45, alz: .2, arz: -.2 }); r.eyes = 2.6; r.bubble = 0; r.stir = 1 } else if (r.act !== 'cue') r.eyes = 0
  },
  death(r, t, m, g) {
    const n = r.n, c = n % 36; t.hp = .03; t.lid = .15; t.bs = 1; t.arx = -.92 + (c < 12 && c % 4 < 2 ? .13 : 0); t.arz = -.12; t.tap = c < 12 && c % 4 < 2 ? 1 : 0
    if (c > 20 && c < 31) { t.hy -= .42; t.hp = .16 }                  // looks at the hourglass
    if (m > .6) { t.arx = -.92 + (n % 2 ? .13 : 0); t.tap = n % 2; t.hf = .03 } r.eyes = .25 + m * 1.6
  },
  doll() {}
}
// The walk is not made in steps. It comes from the way a figure really went, new in every picture, so the feet stay with the floor.
// hip = height where the legs begin, a = swing of the leg, mid = how softly left and right are joined (a skirt is one piece), knee = bend, arm = swing of the arms, roll = lean to the side
const WALK = { frank: { hip: .74, a: .42, mid: .035, knee: .75, arm: .1, roll: .01 }, medusa: { hip: .78, a: .2, mid: .3, knee: .1, arm: .22, roll: .012 }, count: { hip: .84, a: .38, mid: .03, knee: .7, arm: .2, roll: .006 }, wolf: { hip: .66, a: .43, mid: .04, knee: .7, arm: .42, roll: .01 }, nana: null, doll: { hip: .72, a: .42, knee: 0, arm: .3, roll: .01 }, bog: { hip: .46, a: .45, mid: .05, knee: .5, arm: .28, roll: .012 }, banshee: { hip: .7, a: .3, mid: .16, knee: .35, arm: .06, roll: .012 }, death: { hip: .84, a: .4, mid: .03, knee: .65, arm: .1, roll: .006 } }
// x, z = where the figure is now. Gives s (-1..1, left foot in front), amp (0 stands .. 1 walks), lift of each leg, and how far the body sinks
export function makeStride(hip, swing, full, fast = 0) {
  let x0 = null, z0 = 0; const G = { ph: 0, amp: 0, v: 0, s: 0, a: 0, up: [0, 0], leg: [0, 0], dip: 0,
    move(x, z, dt) { const d = x0 == null ? 0 : Math.hypot(x - x0, z - z0); x0 = x; z0 = z; if (!(dt > 0) || d > .6) return G
      const e = 1 - Math.exp(-dt * 10); G.v += (d / dt - G.v) * e; const want = clamp(G.v / full, 0, 1); G.amp += ((want < .06 ? 0 : want) - G.amp) * e; if (G.amp < .001) { G.amp = 0; G.ph = 0 }
      const A = swing * (.45 + .55 * G.amp) + fast * clamp((G.v - full * 1.1) / (full * .5), 0, 1); G.ph = (G.ph + d / (hip * A * .85)) % (PI * 2); G.s = Math.sin(G.ph) * G.amp; G.a = A
      const c = Math.cos(G.ph), l = Math.max(0, c), q = Math.max(0, -c); G.up[0] = l * l * G.amp; G.up[1] = q * q * G.amp; G.leg[0] = -A * G.s; G.leg[1] = A * G.s; G.dip = hip * (1 - Math.cos(A * G.s)) * .9; return G } }
  return G
}
// Standing bodies are one piece, so their legs bend on the graphics chip: hip, knee, and a foot that stays flat
const BEND = `uniform vec4 uLeg; uniform vec4 uHip;
  vec3 legs(vec3 p, out float turn){ float d=max(0.,uHip.x-p.y), w=smoothstep(-uHip.y,uHip.y,p.x)*smoothstep(0.,.16,d), o=(1.-smoothstep(-uHip.y,uHip.y,p.x))*smoothstep(0.,.16,d), keep=smoothstep(uHip.w-.08,uHip.w,p.z);
    float a=(w*uLeg.x+o*uLeg.y)*keep, k=(w*uLeg.z+o*uLeg.w)*keep, K=uHip.x*.5; a-=k*.45; float b=a+k*smoothstep(K-.09,K+.09,d), f=mix(b,b*.25,smoothstep(uHip.x-.17,uHip.x-.07,d)), u=min(d,K), l=max(d-K,0.); turn=f;
    return d>0.?vec3(p.x,uHip.x-u*cos(a)-l*cos(b)-p.z*sin(f),-u*sin(a)-l*sin(b)+p.z*cos(f)):p; }`
function bend(m, U) {
  const was = m.onBeforeCompile, key = m.customProgramCacheKey === THREE.Material.prototype.customProgramCacheKey ? String(was) : m.customProgramCacheKey()
  m.onBeforeCompile = (s, r) => { was.call(m, s, r); Object.assign(s.uniforms, U); s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\n' + BEND)
    .replace('#include <beginnormal_vertex>', '#include <beginnormal_vertex>\n{ float q; legs(position,q); objectNormal=vec3(objectNormal.x,objectNormal.y*cos(q)-objectNormal.z*sin(q),objectNormal.y*sin(q)+objectNormal.z*cos(q)); }')
    .replace('#include <begin_vertex>', '#include <begin_vertex>\n{ float q; transformed=legs(transformed,q); }') }
  m.customProgramCacheKey = () => 'legs|' + key; m.needsUpdate = true; return m
}

// a thin cold edge of night around everybody, so a figure stands out against the brown wall
function rimLight(m) {
  if (!m || m.userData.rim || /^glass/i.test(m.name)) return; m.userData.rim = true
  const was = m.onBeforeCompile, inner = m.customProgramCacheKey === THREE.Material.prototype.customProgramCacheKey ? String(was) : m.customProgramCacheKey()
  m.onBeforeCompile = (s, r) => { was.call(m, s, r); s.fragmentShader = s.fragmentShader.replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
 { float edge = 1. - clamp(dot(normalize(normal), normalize(vViewPosition)), 0., 1.); totalEmissiveRadiance += (diffuseColor.rgb*.55+.02) * vec3(.40,.62,1.) * edge*edge*edge * .85; }`) }
  m.customProgramCacheKey = () => 'rim|' + inner; m.needsUpdate = true
}

// ---------- a customer ----------
export function makeGuest(kind, A) {
  const src = A?.m?.[kind], root = src ? src.clone(true) : (stands[kind] ??= standin(kind)).clone(true), group = new THREE.Group(), lean = new THREE.Group(), own = []; group.name = 'guest_' + kind
  const N = n => root.getObjectByName(n), all = re => { const l = []; root.traverse(o => re.test(o.name) && l.push(o)); return l }
  // meshes with several materials come as groups with numbered children, so parts are always searched by their exact name first
  const stand = N('stand'), sit = N('sit'), head = N('head') || root, arms = [N('arm_L'), N('arm_R')], box = N('root') || root
  for (const n of ['hair_1', 'hair_2', 'hair_3', 'hair_puff']) { const o = N(n); if (o) o.visible = false }
  root.traverse(o => { if (o.isMesh) { o.receiveShadow = true; o.castShadow = !/^glass/i.test([].concat(o.material)[0]?.name || '') } })
  root.position.set(0, 0, 0); group.add(root); root.updateWorldMatrix(true, true); const mark = [N('stand_head'), N('sit_head')], rise = mark[0] && mark[1] ? mark[0].position.y - mark[1].position.y : stand && sit ? top(stand) - top(sit) : .2, opens = N('jaw')?.userData.open ?? .5, shuts = ['L', 'R'].map(s => N('lid_' + s)?.userData.close ?? 1.15), sleeves = (N('root') || root).userData.arms_when_seated ?? src?.userData.arms_when_seated ?? 0
  while (box.children.length) lean.add(box.children[0]); box.add(lean)
  // eyes get their own material, so they glow alone
  const eyeMats = []; for (const e of [N('eye_L'), N('eye_R')]) e?.traverse(o => { if (!o.isMesh || o.name === 'pupil') return; o.material = o.material.clone(); own.push(o.material); eyeMats.push(o.material); o.material.emissiveMap = o.material.map; o.material.emissive.set({ medusa: '#b6ff5e', count: '#ff8a4a', wolf: '#ffc94a', nana: '#bfe0ff', banshee: '#d8c8ff', death: '#8fe3ff' }[kind] || '#ffffff'); o.material.emissiveIntensity = 0 })
  const hair = makeHair(kind, A, head, { ghost: kind === 'nana' })
  const gait = WALK[kind], G = gait && makeStride(gait.hip, gait.a, 1.4), legU = { uLeg: { value: new THREE.Vector4() }, uHip: { value: new THREE.Vector4(gait?.hip, gait?.mid, 0, kind === 'wolf' ? -.2 : -9) } }, bends = []
  if (gait?.mid && stand) stand.traverse(o => { if (!o.isMesh || Array.isArray(o.material) || /puddle/i.test(o.name)) return; const m = o.material, c = m.clone(); c.onBeforeCompile = m.onBeforeCompile; c.customProgramCacheKey = m.customProgramCacheKey; if (m.userData.rim) c.userData.rim = true; o.material = c; own.push(c); bends.push(c); o.customDepthMaterial = bend(new THREE.MeshDepthMaterial(), legU); own.push(o.customDepthMaterial) })
  root.traverse(o => { if (o.isMesh && !o.isInstancedMesh) [].concat(o.material).forEach(m => { if (!eyeMats.includes(m)) rimLight(m) }) }); rimLight(hair.mat); for (const m of bends) bend(m, legU)
  // Nana: see-through, and nothing of her inside shows
  const ghostMats = []; if (kind === 'nana') { const seen = new Map(), veil = new THREE.MeshBasicMaterial({ colorWrite: false }), list = []; own.push(veil); root.traverse(o => o.isMesh && !o.isInstancedMesh && !o.name.startsWith('hair_') && list.push(o))
    for (const o of list) { let m = seen.get(o.material); if (!m) { m = o.material.clone(); m.transparent = true; m.opacity = .58; if (m.emissive && !eyeMats.includes(o.material)) { m.emissive.set('#7fa8e0'); m.emissiveIntensity = .2 } if (eyeMats.includes(o.material)) eyeMats[eyeMats.indexOf(o.material)] = m; seen.set(o.material, m); own.push(m); ghostMats.push(m) } o.material = m; o.renderOrder = 2; o.castShadow = false; const d = new THREE.Mesh(o.geometry, veil); d.renderOrder = 1; o.add(d) } ghostMats.push(hair.mat)
    // thin in the middle, thick and bright at the rim, so her shape can be read in the dark
    for (const m of ghostMats) { if (eyeMats.includes(m)) continue; const was = m.onBeforeCompile, key = m.customProgramCacheKey; m.onBeforeCompile = (s, q) => { was.call(m, s, q); s.fragmentShader = s.fragmentShader.replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
      { float rim = 1. - abs(dot(normalize(normal), normalize(vViewPosition))), clay = dot(diffuseColor.rgb, vec3(.3, .6, .1)); totalEmissiveRadiance *= (.3 + 2.6 * rim * rim) * (.2 + clay); diffuseColor.a *= mix(.8, 1.55, rim); }`) }; m.customProgramCacheKey = () => 'ghost' + key.call(m) } }
  const wetFloor = N('puddle'), wetY = wetFloor?.position.y; const J = { head: joint(head), jaw: joint(N('jaw')), eL: joint(N('eye_L')), eR: joint(N('eye_R')), lL: joint(N('lid_L')), lR: joint(N('lid_R')), aL: joint(arms[0]), aR: joint(arms[1]), ears: all(/^ear/i).filter(o => /[LR]$/.test(o.name)).map(o => [joint(o), /L$/.test(o.name) ? 1 : -1]), cape: all(/^cape_?[LR]$/i).map(o => [joint(o), /L$/i.test(o.name) ? 1 : -1]), nose: joint(N('nose')), finger: joint(all(/finger/i)[0]), top: N('sand_top'), low: N('sand_bottom') }
  const glass = all(/^(hourglass|sand_top|sand_bottom)$/)      // stands on his knee, so only while he sits
  const loose = lean.children.filter(o => o !== head && !arms.includes(o) && !/^cape_?[LR]$/i.test(o.name)); for (const o of lean.children) o.userData.ly = o.position.y
  const ch = {}; for (const [k, x] of Object.entries({ hy: 0, hp: 0, hr: 0, hup: 0, hf: 0, bp: 0, br: 0, by: 0, bs: 1, bu: 0, jaw: 0, lid: 0, eyx: 0, eyy: 0, alx: 0, alz: 0, arx: 0, arz: 0, ear: 0, cape: 0, nose: 0, tap: 0 })) ch[k] = new Ch(x)
  ch.lid.d = ch.jaw.d = .15; ch.lid.k = .85; ch.eyx.k = ch.eyy.k = .9; ch.eyx.d = ch.eyy.d = 0; if (kind === 'medusa') { ch.hy.k = .75; ch.hy.d = .22 } if (kind === 'bog') for (const k of ['hy', 'hp', 'hr', 'br', 'bp']) ch[k].k = .3
  const r = { kind, id: null, n: 0, act: 'calm', mood: 0, stir: 0, spark: 0, arc: 0, eyes: 0, bubble: 0, breath: 0, scream: 0, re: null, st: null, was: null, since: 0, dist: 0, seat: false, pose: 0, look: null }
  const m4 = new THREE.Matrix4(), pos = V(), old = V(), stood = V(), headWas = V(), tmp = V(), tmp2 = V(); let last = -1, first = true, yaw = 0, yawWas = 0, seed = 0, shown = 1, flick = 0, now = 0, leave = 'fine', gaze = { y: 0, p: 0, until: 0 }
  // ---- effects that belong to a kind ----
  const fx = {}, bolts = all(/^bolt/i).slice(0, 2)
  if (kind === 'frank') { fx.arc = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshBasicMaterial({ color: new THREE.Color(1.1, 2.1, 5), side: THREE.DoubleSide, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, toneMapped: false })); fx.arc.frustumCulled = false; fx.arc.visible = false; head.add(fx.arc)
    fx.gl = [1, -1].map((s, i) => { const g = glow(new THREE.Color(.16, .42, 1.5), .3); head.add(g); const b = bolts[i]; if (b) { new THREE.Box3().setFromObject(b).getCenter(g.position); head.updateWorldMatrix(true, false); head.worldToLocal(g.position) } else g.position.set(s * hair.size * 1.05, -hair.size * .5, 0); return g }); own.push(fx.arc.material, ...fx.gl.map(g => g.material))
    fx.boltMat = []; for (const b of bolts) b.traverse(o => { if (o.isMesh) { o.material = o.material.clone(); o.material.emissive?.set('#4f9dff'); o.material.emissiveIntensity = 0; own.push(o.material); fx.boltMat.push(o.material) } }) }
  if (kind === 'bog') { fx.drops = Array.from({ length: 8 }, () => ({ p: V(0, -9, 0), v: 0, wait: 0 })); fx.water = new THREE.InstancedMesh(new THREE.SphereGeometry(.013, 8, 6).scale(1, 1.6, 1), new THREE.MeshStandardMaterial({ color: '#7f9a78', roughness: .1, metalness: .1 }), 8); fx.water.frustumCulled = false; group.add(fx.water); own.push(fx.water.material) }
  if (kind === 'banshee') { fx.bubble = new THREE.Mesh(new THREE.SphereGeometry(.055, 18, 12).translate(0, 0, .05), new THREE.MeshStandardMaterial({ color: '#cfd8ff', roughness: .06, transparent: true, opacity: .45, emissive: '#8f98d8', emissiveIntensity: .15 })); fx.bubble.position.set(.018, -.05, hair.size * 1.08); fx.bubble.visible = false; head.add(fx.bubble); own.push(fx.bubble.material)
    fx.rings = [0, 1, 2].map(() => { const m = new THREE.Mesh(new THREE.TorusGeometry(1, .035, 6, 30), new THREE.MeshBasicMaterial({ color: new THREE.Color(1.3, 1.15, 2), transparent: true, opacity: 0, depthWrite: false, toneMapped: false })); m.visible = false; group.add(m); own.push(m.material); return m }) }
  // sparks jump from each bolt to the tips of the hair, and from bolt to bolt under the chin
  const arcGeo = (n, strong) => { const v = [], up = hair.size, tips = hair.slots.filter(s => s.len), line = (a, b, k, bow) => { const p = []; for (let i = 0; i <= 8; i++) { const t = i / 8, w = Math.sin(t * PI), j = i && i < 8 ? .3 * up : 0; p.push(V(a.x + (b.x - a.x) * t + bow.x * w + (rnd(n + i * 3 + k * 40) - .5) * j, a.y + (b.y - a.y) * t + bow.y * w + (rnd(n * 2 + i + k * 50) - .5) * j, a.z + (b.z - a.z) * t + bow.z * w + (rnd(n * 5 + i + k * 60) - .5) * j)) }
      for (let i = 0; i < 8; i++) { const q = p[i], s = p[i + 1], w = (strong ? .0045 : .003) * (1.2 - i / 9) + .002 * rnd(i + n); for (const [x, y, z] of [[0, w, 0], [w * .7, 0, w * .7]]) v.push(q.x - x, q.y - y, q.z - z, s.x - x, s.y - y, s.z - z, s.x + x, s.y + y, s.z + z, q.x - x, q.y - y, q.z - z, s.x + x, s.y + y, s.z + z, q.x + x, q.y + y, q.z + z) } }
    fx.gl.forEach((g, i) => { const own = tips.filter(s => s.p.x * g.position.x > 0); for (let k = 0; k < (strong ? 3 : 1) && own.length; k++) { const s = own[Math.floor(rnd(n * 7 + k * 3 + i) * own.length)], b = s.p.clone().addScaledVector(s.dir, hair.pieces.len[s.len] * .95); line(g.position, b, k + i * 5, V(Math.sign(g.position.x) * up * .5, 0, up * .45)) } }); if (strong) for (let k = 0; k < 2; k++) line(fx.gl[0].position, fx.gl[1].position, 20 + k, V(0, up * (k ? -.35 : .1), up * 1.75))
    fx.arc.geometry.dispose(); fx.arc.geometry = new THREE.BufferGeometry(); fx.arc.geometry.setAttribute('position', new THREE.Float32BufferAttribute(v, 3)) }

  // turn towards a point in the room, against the body
  const toward = p => { const a = Math.atan2(p.x - pos.x, p.z - pos.z); return { y: wrap(a - group.rotation.y), p: clamp(Math.atan2((r.seat ? SEAT_HEAD : SEAT_HEAD + rise) - (p.y ?? 1.55), Math.hypot(p.x - pos.x, p.z - pos.z)), -.5, .5) } }
  function nearest(ctx) { let best = null, d = 5.5; for (const p of Object.values(ctx.state?.players || {})) { if (p.down) continue; const k = Math.hypot(p.x - pos.x, p.z - pos.z); if (k < d) { d = k; best = p } } return best || (ctx.me && Math.hypot(ctx.me.x - pos.x, ctx.me.z - pos.z) < 5.5 ? ctx.me : null) }

  const walks = g => g.st === 'in' || g.st === 'out'
  function place(g, dt = 0) { if (g.x != null) pos.set(g.x, 0, g.z); yaw = dt && walks(g) && Math.abs(wrap((g.yaw || 0) - yaw)) < 2.6 ? yaw + wrap((g.yaw || 0) - yaw) * (1 - Math.exp(-dt * 9)) : g.yaw || 0; group.position.x = pos.x; group.position.z = pos.z; group.rotation.y = yaw + PI }
  function seatNow(on) { r.seat = on; if (stand) stand.visible = !on; if (sit) sit.visible = on; for (const o of glass) o.visible = on; lean.position.y = on ? .6 : 0 }

  function dolly(g, ctx) {
    // she holds one pose as long as somebody looks. All changes happen in the dark
    const frozen = g.seen !== false && (g.st === 'sit' || g.st === 'loose'), far = Math.hypot((g.x ?? pos.x) - pos.x, (g.z ?? pos.z) - pos.z), jump = !walks(g) && !frozen && r.n % 5 === 0
    r.wait = frozen || walks(g) ? 0 : (r.wait || 0) + 1; const fresh = r.wait === 2
    if (!(first || jump || fresh || (r.st !== r.was && r.since === 0) || far > 1.2)) return
    place(g); r.pose++; const list = g.st === 'loose' ? DOLL_LOOSE : DOLL, i = first || walks(g) ? 0 : 1 + Math.floor(rnd(seed + r.pose * 1.7) * (list.length - 1)), p = list[i], near = nearest(ctx), k = g.st === 'sit' ? .55 + .45 * r.mood : 1
    let y = p[0] === 'me' ? (near ? toward(near).y : 0) : p[0]; if (g.st === 'sit') y = clamp(y, -.5 - r.mood * 1.6, .5 + r.mood * 1.6); if (g.st === 'in' || g.st === 'out') y *= .3
    const set = { hy: y, hp: (near && p[0] === 'me' ? toward(near).p * .7 : 0) + p[1] * k, hr: p[2] * k, bp: p[3] * k, br: p[4] * k, alx: p[5], alz: p[6], arx: p[7], arz: -p[8], jaw: p[9] * (g.st === 'loose' ? 1 : r.mood), lid: -.12 }; for (const c in ch) ch[c].snap(set[c] ?? ch[c].rest)
    const q = (s, w) => (rnd(seed + r.pose * 2.3 + s) - .5) * 2 * w * k, crooked = Math.floor(rnd(r.pose * 3.1 + seed) * 2); r.limb = i ? [[q(1, .7), q(2, 1.3), q(3, .5)], [q(4, .7), q(5, 1.3), q(6, .5)], ...[0, 1].map(s => r.seat || s !== crooked ? [0, 0, 0] : [q(7, .3), q(8, .9), q(9, .16)])] : limbs.map(() => [0, 0, 0])
  }

  function pose(g, ctx) {
    const t = {}; for (const c in ch) t[c] = ch[c].rest; const m = r.mood, n = r.n; r.stir = 0; r.spark = 0; r.arc = 0; r.eyes = 0; r.bubble = 0
    const walk = !r.seat, busy = hair.marked >= 0
    // where the eyes go: who talks, else who is near, sometimes somewhere else
    if (n >= gaze.until) { const p = nearest(ctx), a = p && rnd(n + seed) < .72 ? toward(p) : { y: (rnd(n * 1.3 + seed) - .5) * 1.1, p: (rnd(n * 2.1 + seed) - .5) * .3 }; gaze = { ...a, until: n + 14 + Math.floor(rnd(n + seed * 2) * 26) } }
    if (r.talk && n < r.talk.until) { const p = ctx.state?.players?.[r.talk.id]; if (p) Object.assign(gaze, toward(p)) }
    t.eyx = clamp(gaze.y, -.5, .5); t.eyy = clamp(gaze.p, -.3, .3)
    t.hy = g.head || 0; if (!g.head && !busy && kind !== 'medusa' && kind !== 'banshee') { t.hy = clamp(gaze.y * .45, -.36, .36); t.hp = clamp(gaze.p * .5, -.15, .15) }
    // blink, one step half, one step shut. Never Medusa when she stares
    ACT[kind]?.(r, t, m, g); const b = (n + Math.floor(seed * 40)) % (34 + Math.floor(seed * 20)); if (kind !== 'banshee' && m < .5 && r.act === 'calm') { if (b < 3) t.lid = [.6, 1, .45][b]; }
    if (r.re) { const f = r.re.f, k = r.re.k; if (r.re.what === 'good') { t.lid = f < 7 ? .72 : t.lid; t.hp += [.02, .1, -.04, .07, 0, 0, 0, 0][f] || 0; t.jaw = Math.max(t.jaw, f < 6 ? .22 : 0); t.hr += .05 * r.re.side } else if (r.re.what === 'bad') { t.lid = -.35; t.jaw = Math.max(t.jaw, f < 5 ? .8 : .3); t.hup -= f < 3 ? .03 : .01; t.hr += .2 * r.re.side * (f < 4 ? 1 : .5); t.eyx = f % 4 < 2 ? .45 : -.45; t.eyy = -.3; t.bs *= f < 2 ? .94 : 1.02 } else if (r.re.what === 'tickle') { t.hr += (f % 2 ? .07 : -.07) * k; t.lid = Math.max(t.lid, .5) } if (++r.re.f >= r.re.n) r.re = null }
    // sitting down and getting up: down, swap, bounce
    const s = r.since, happy = leave === 'happy', angry = leave === 'angry'
    if (g.st === 'sit' && r.was === 'in' && s < 6) { t.bs = [.82, .74, 1.12, .9, 1.04, 1][s]; t.bu += [0, 0, .05, 0, 0, 0][s]; t.jaw = s < 4 ? .3 : 0 }
    if (r.say && g.st === 'sit' && n < r.say) { const f = n - r.say + 60; if (f > 7 && m < .35) { t.jaw = Math.max(t.jaw, [.1, .5, .22, .68, .06, .42, .3][f % 7] * (kind === 'banshee' ? .35 : 1)); if (kind !== 'medusa' && kind !== 'banshee') t.hp += f % 4 < 2 ? -.05 : .03 } }
    if (g.st === 'out') { if (happy) { t.lid = .5; t.hp -= .1; t.jaw = .35; if (s > 3 && s < 16) { const h = (s - 4) % 6; t.bu += [0, .07, .12, .06, 0, 0][h]; t.bs = [.86, 1.1, 1.05, 1, .84, .95][h]; t.alx = t.arx = h < 4 ? -2.6 : -1; t.alz = .35; t.arz = -.35 } } if (angry) { t.lid = -.25; t.hp += .16; t.bp += .14; t.jaw = n % 8 < 4 ? .7 : .3; if (s > 3 && s < 14) { t.alx = n % 6 < 3 ? -2.5 : -1.9; t.arx = n % 6 < 3 ? -1.9 : -2.5 } } if (s < 4) t.bs = [.84, .78, 1.12, .96][s] }
    // walking: only how the body is held. Legs, arms and height come from stride() in every picture
    if (kind === 'death' && walk) { t.alx = Math.max(t.alx, -.22); t.alz = clamp(t.alz, -.1, .1) }
    if (walk) { t.br = t.by = 0; t.hr *= .3; if (!happy) t.bu = 0; t.bp += .03; if (kind === 'frank' || kind === 'banshee') t.alx = t.arx = -1.35; else if (t.alx > -.5) t.alx = t.arx = 0 }
    // a slow breath, nothing else moves by itself
    if (kind !== 'banshee' && kind !== 'bog' && kind !== 'death') t.bs *= 1 + .004 * Math.sin((n + seed * 9) / 30 * PI * 2)
    if (busy) { t.hy = kind === 'medusa' ? t.hy : t.hy * .4 }
    for (const c in ch) { ch[c].to = t[c]; first ? ch[c].snap() : ch[c].step() }
  }

  const limbs = kind === 'doll' ? ['hand_L', 'hand_R', 'leg_L', 'leg_R'].map(q => joint(N(q))) : []; r.limb = limbs.map(() => [0, 0, 0])
  function write(g, k = 1) {
    const on = !r.seat && G && (kind !== 'doll' || walks(g)) ? G.amp : 0, S = on ? G.s : 0, roll = S * (gait?.roll || 0), arm = S * (gait?.arm || 0), dip = on ? G.dip : 0; if (on) legU.uLeg.value.set(G.leg[0], G.leg[1], G.up[0] * gait.knee, G.up[1] * gait.knee); else legU.uLeg.value.set(0, 0, 0, 0)
    limbs.forEach((j, i) => i > 1 && on ? j(G.leg[i - 2], 0, 0, 0, G.up[i - 2] * .05, 0) : j(...r.limb[i]))
    const x = c => ch[c].see(k), sq = 1 / Math.sqrt(clamp(x('bs'), .5, 1.6)), py = r.seat ? .6 : 0
    lean.rotation.set(x('bp'), x('by') - S * .03, x('br') + roll, 'YXZ'); lean.scale.set(sq, x('bs'), sq); lean.position.y = py + x('bu') - dip; if (wetFloor) wetFloor.position.y = wetY + (on ? dip + .008 : 0); const dy = -py + (r.seat ? 0 : rise)
    for (const o of loose) o.position.y = o.userData.ly + (o === stand || o === sit ? -py : dy)
    J.head(x('hp'), x('hy') + S * .03, x('hr') - roll, 0, x('hup') + dy, x('hf')); J.jaw(clamp(x('jaw'), 0, 1.4) * opens, 0, 0, 0, -clamp(x('jaw'), 0, 1.4) * .01, 0)
    const lid = clamp(x('lid'), -.35, 1), ex = clamp(x('eyx'), -.55, .55), ey = clamp(x('eyy'), -.35, .35), wink = kind === 'bog' && r.n % 47 < 5 ? 1 : lid; J.lL(lid * shuts[0], 0, 0); J.lR(wink * shuts[1], 0, 0); J.eL(ey, ex, 0); J.eR(ey, ex, 0)
    J.aL(x('alx') + arm, 0, x('alz'), 0, dy, 0); J.aR(x('arx') - (kind === 'death' ? 0 : arm), 0, x('arz'), 0, dy, 0); for (const a of arms) if (a) a.visible = !r.seat || !!sleeves || Math.abs(a === arms[0] ? x('alx') + x('alz') * .5 : x('arx') - x('arz') * .5) > .3
    for (const [j, s] of J.ears) j(x('ear') * .5, 0, -s * x('ear') * .5); for (const [j, s] of J.cape) j(-x('cape') * .35, s * (.35 - x('cape') * .5), s * x('cape') * 1.15, 0, dy, 0); J.nose(0, 0, 0, 0, x('nose') * .004, 0, 1 + x('nose') * .16); J.finger(-x('tap') * .5, 0, 0)
    for (const m of eyeMats) m.emissiveIntensity = r.eyes * (kind === 'nana' ? 1.2 : 1)
    if (kind === 'death' && J.top && J.low) { const left = clamp((g.left ?? 100) / (g.patience || 100), 0, 1); J.top.scale.setScalar(Math.max(.05, Math.cbrt(left))); J.low.scale.setScalar(Math.max(.05, Math.cbrt(1 - left))) }
  }

  function effects(g) {
    const n = r.n
    if (kind === 'frank') { fx.gl.forEach((s, i) => { s.visible = r.spark > .1; s.material.opacity = clamp(r.spark * (.7 + .3 * rnd(n + i)), 0, 1); s.scale.setScalar((.15 + .13 * r.spark) * (.85 + .3 * rnd(n * 2 + i))) }); for (const m of fx.boltMat) m.emissiveIntensity = r.spark * 4; fx.arc.visible = !!r.arc || (r.act === 'cue' && n % 4 < 2); if (fx.arc.visible) arcGeo(n, !!r.arc) }
    if (kind === 'bog') { const wet = hair.slots.filter(s => s.wet && s.len); fx.drops.forEach((d, i) => { d.fell = 0; if (d.p.y > .01) { d.v += 9 / PUPPET_FPS; d.fell = d.v / PUPPET_FPS; d.p.y -= d.v / PUPPET_FPS } else if (--d.wait <= 0) { d.wait = 5 + Math.floor(rnd(n + i) * 26); d.v = 0; const s = wet[Math.floor(rnd(n * 3 + i) * wet.length)]; if (s && g.st !== 'out') { tmp.copy(s.p).multiplyScalar(1.25).setY(s.p.y - .06); head.updateWorldMatrix(true, false); head.localToWorld(tmp); group.worldToLocal(tmp); d.p.copy(tmp) } else d.p.y = -9 } else d.p.y = -9 }) }
    if (kind === 'banshee') { r.loud = r.act === 'live' || r.scream > 0; if (r.scream > 0) r.scream-- }
    if (kind === 'nana') { const want = shown; flick += Math.sign(want - flick) * .25; r.ghost0 = r.ghost ?? flick; r.ghost = flick * (flick < 1 && n % 2 ? .35 : 1); if (first) r.ghost0 = r.ghost }
  }
  // the part of the effects which flows from step to step
  function flow(k) {
    if (kind === 'bog') { fx.drops.forEach((d, i) => fx.water.setMatrixAt(i, m4.makeTranslation(d.p.x, d.p.y + (d.fell || 0) * (1 - k), d.p.z))); fx.water.instanceMatrix.needsUpdate = true }
    if (kind === 'banshee') { const b = r.bubble0 + (r.bubble - r.bubble0) * k; fx.bubble.visible = b > .12; fx.bubble.scale.setScalar(.25 + b * .95); fx.rings.forEach((m, i) => { const q = ((r.n - 1 + k + i * 4) % 12) / 12; m.visible = r.loud; m.position.set(0, SEAT_HEAD - .05, .3 + q * 1.6); m.scale.setScalar(.12 + q * 1.5); m.material.opacity = (1 - q) * .5 }) }
    if (kind === 'nana') { const o = r.ghost0 + (r.ghost - r.ghost0) * k; group.visible = o > .02; for (const m of ghostMats) m.opacity = .76 * o }
  }
  // Dolly in the chair or loose never moves in front of your eyes. On the way in and out she walks like everybody
  function show(g, k) { if (kind === 'doll' && !walks(g)) return hair.show(k); if (k < 1 || kind === 'doll') place(g, now); write(g, k); flow(k); hair.show(k) }

  const api = { kind, group, head, hair, rig: r, layers: { mirror: kind !== 'count' && kind !== 'nana' },
    // called every frame: a new pose when a new step begins, and the way there in every picture
    update(g, ctx, dt) {
      api.style = g.style; if (g.hair) hair.set(g.hair, first); now = dt || 0; if (g.x != null) G?.move(g.x, g.z, now); const frame = ctx.frame ?? Math.floor(ctx.t * PUPPET_FPS), k = clamp(ctx.k ?? 1, 0, 1); if (frame === last) { if (ctx.k != null) { show(g, k); showFloor(group, k) } return } last = frame; r.bubble0 = r.bubble || 0; if (first) { r.id = g.id; seed = rnd((+g.id || String(g.id).split('').reduce((a, c) => a + c.charCodeAt(0), 3)) * 1.37) }
      r.n++; r.act = g.act || 'calm'; r.mood = clamp(g.mood || 0, 0, 1); if (g.st !== r.st) { r.was = r.st; r.st = g.st; r.since = 0; if (g.st === 'out') leave = r.grade ? (r.grade === 'adores' ? 'happy' : r.grade === 'fine' ? 'fine' : 'angry') : g.score >= .6 ? 'happy' : 'angry' } else r.since++
      // the body changes in the third step of sitting down or getting up, hidden by the squash
      const seat = g.st === 'sit' ? !(r.was === 'in' && r.since < 2) : g.st === 'out' ? r.since < 2 : false; if (first || seat !== r.seat) seatNow(seat); if (kind === 'nana') shown = ctx.state?.lights === false || g.show ? 1 : 0; if (first) flick = shown
      old.copy(stood); if (kind === 'doll') dolly(g, ctx); else place(g, first || ctx.k == null ? 0 : 1e-9); stood.copy(pos); r.speed = first ? 0 : Math.hypot(pos.x - old.x, pos.z - old.z) * PUPPET_FPS; if (r.speed < 12) r.dist += r.speed / PUPPET_FPS
      if (kind !== 'doll') pose(g, ctx); write(g); effects(g)
      // the hair feels how the head moved
      group.updateWorldMatrix(true, true); tmp.setFromMatrixPosition(head.matrixWorld); const mv = tmp2.copy(tmp).sub(headWas); headWas.copy(tmp); const ty = ch.hy.x + group.rotation.y, turn = wrap(ty - yawWas); yawWas = ty; if (first || kind === 'doll' || mv.length() > .6) mv.set(0, 0, 0); mv.applyQuaternion(head.getWorldQuaternion(tilt).invert())
      hair.step(frame, mv, first || kind === 'doll' ? 0 : turn, r.stir); stepFloor(group, frame); first = false; show(g, k); showFloor(group, k) },
    // one held pose for the photo, by what the customer thinks of the haircut
    still(grade) { const p = { adores: { lid: -.08, jaw: .62, hp: -.08, hr: .13, hy: .1, bs: 1.03 }, fine: { lid: .3, jaw: .08, hp: 0, hr: -.06, hy: -.12, eyx: .2 }, hates: { lid: .42, jaw: .1, hp: .1, hr: -.1, hy: .14, bs: .97, eyx: -.35 }, strike: { lid: -.35, jaw: 1.2, hp: -.08, hr: .08, hy: 0, bs: 1.05 } }[grade] || {}; for (const c in ch) ch[c].snap(p[c] ?? ch[c].rest); r.eyes = 0; r.n = 20; r.act = 'calm'; if (kind === 'doll') { ch.lid.snap(-.1); ch.hr.snap(.24) } if (kind === 'banshee' && grade !== 'strike') ch.lid.snap(1); if (kind === 'nana') for (const m of ghostMats) m.opacity = .72; write({ left: 60, patience: 100 }); if (kind === 'medusa') hair.step(-2, null, 0, 0); group.updateWorldMatrix(true, true) },
    // the nearest thing the ray meets: a tuft, or the face and the body
    hit(ray) { if (!group.visible) return null; const h = hair.hit(ray), y0 = group.position.y, a = r.seat ? .5 : .15, b = (r.seat ? SEAT_HEAD : SEAT_HEAD + rise) - .2; if (h && h.slot >= 0) return h; if (h) return { face: true, dist: h.dist }
      const d = rayRod(ray.ray.origin, ray.ray.direction, tmp.set(pos.x, y0 + a, pos.z), tmp2.set(pos.x, y0 + b, pos.z), .27); return d < Infinity ? { face: true, body: true, dist: d } : null },
    mark(s) { hair.mark(s ?? -1) },
    // one-time events of the game
    burst(ev) { if (ev.g != null && r.id != null && ev.g !== r.id) return; const re = (what, n, k = 1) => r.re = { what, n, f: 0, k, side: ev.s != null && SLOTS[ev.s]?.dir[0] > .1 ? 1 : ev.s != null && SLOTS[ev.s]?.dir[0] < -.1 ? -1 : rnd(r.n) > .5 ? 1 : -1 }
      if (ev.e === 'cut') { const st = styleOf(api.style), len = ev.len ?? 0; if (kind === 'death') { if (ev.slot != null && ev.s !== ev.slot) re('bad', 14) } else if (kind !== 'banshee' && kind !== 'doll') st && len < st.len[ev.s] ? re('bad', 11) : st && len === st.len[ev.s] ? re('good', 9) : re('tickle', 3, .6) }
      else if (ev.e === 'puff' || ev.e === 'color' || ev.e === 'grow') { if (kind !== 'doll') re('tickle', 4) } else if (ev.e === 'slipoff') re('tickle', 4, 1.4)
      else if (ev.e === 'finish') r.grade = ev.grade || GRADES.find(q => (ev.score ?? 0) >= q[0])[1]
      else if (ev.e === 'scream') r.scream = 22; else if (ev.e === 'say') r.talk = { id: ev.p, until: r.n + 18 }; else if (ev.e === 'sit' && ev.first !== false) r.say = r.n + 60 },
    style: null,
    dispose() { hair.dispose(); for (const m of own) m.dispose(); fx.arc?.geometry.dispose(); fx.water?.geometry.dispose(); fx.water?.dispose?.(); fx.bubble?.geometry.dispose(); fx.rings?.forEach(m => m.geometry.dispose()); group.removeFromParent() } }
  seatNow(true); return api
}

// ---------- a hairdresser: the friends as the others see them ----------
export function makeStylist(look, A) {
  const src = A?.stylist?.[look], root = src ? src.clone(true) : (stands[look] ??= standStylist(look)).clone(true), group = new THREE.Group(), lean = new THREE.Group(), own = [], N = n => root.getObjectByName(n); group.name = 'stylist_' + look
  const box = N('root') || root, head = N('head') || root, body = N('body'), arms = [N('arm_L'), N('arm_R')]; root.position.set(0, 0, 0); group.add(root); root.updateWorldMatrix(true, true)
  // stone, soot and ghostly fear change the clay of the whole puppet, so every material is its own
  const mats = new Map(), gonek = { value: 0 }, gonec = { value: new THREE.Color() }; root.traverse(o => { if (!o.isMesh) return; o.castShadow = o.receiveShadow = true; let m = mats.get(o.material); if (!m) { m = o.material.clone(); if (/apron/i.test(m.name)) m.color.set((LOOKS[look] || LOOKS[0]).apron); m.userData.c = m.color.clone(); if (m.map) { m.onBeforeCompile = h => { h.uniforms.uGone = gonek; h.uniforms.uGoneC = gonec; h.fragmentShader = h.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uGone; uniform vec3 uGoneC;').replace('#include <map_fragment>', `#include <map_fragment>\n{ float gl = pow(max(dot(diffuseColor.rgb, vec3(.3, .55, .15)), 1e-4), .45); diffuseColor.rgb = mix(diffuseColor.rgb, uGoneC * (.35 + .95 * gl), uGone); }`) }; m.customProgramCacheKey = () => 'claygone' } mats.set(o.material, m); own.push(m) } o.material = m })
  for (const m of mats.values()) rimLight(m)
  while (box.children.length) lean.add(box.children[0]); box.add(lean)
  const J = { head: joint(head), body: joint(body), aL: joint(arms[0]), aR: joint(arms[1]), lL: joint(N('leg_L')), lR: joint(N('leg_R')) }, ch = {}; for (const [k, x] of Object.entries({ hy: 0, hp: 0, hr: 0, bp: 0, br: 0, by: 0, bs: 1, bu: 0, alx: 0, alz: .06, arx: 0, arz: -.06, ll: 0, lr: 0, lay: 0, fold: 0 })) ch[k] = new Ch(x)
  // the tool sits in the right hand
  let grip = arms[1]?.getObjectByName('hold'), tool = null, hold = null; const made = !!grip; if (!grip) { grip = new THREE.Group(); if (arms[1]) { const b = new THREE.Box3().setFromObject(arms[1]), p = V((b.min.x + b.max.x) / 2, b.min.y + .05, (b.min.z + b.max.z) / 2); arms[1].worldToLocal(p); grip.position.copy(p); arms[1].add(grip) } }
  // knocked out he is a heap of clay: two steps of squash, then the heap pops up
  const heap = N('lump'), POP = [[1.12, .8], [.95, 1.12], [1.02, .97], [1, 1]]; let gone = 0; if (heap) { heap.visible = false; heap.scale.setScalar(1) }
  const pos = V(), old = V(), stood = V(), a = V(), b = V(); let last = -1, first = true, lump = null, lump0 = null, n = 0, work = 0, wave = 0, talk = 0, was = null, seed = rnd(look * 7.7 + 1)
  const dress = t => { tool = t; hold?.removeFromParent(); hold = toolModel(t, A); if (hold) { if (!made) hold.rotation.set(PI / 2, 0, 0); grip.add(hold) } }
  const hipAt = N('leg_L')?.getWorldPosition(V()).y || .5, G = makeStride(hipAt, .52, 2.5, .22)
  const skirt = look === 0;     // legs which kick up would come out through Rosa's dress
  const TINT = { stone: '#8d918e', shock: '#2e2b30', grab: '#d9d2e6', scream: '#c9d3e2' }
  // every picture: where he stands right now, and the pose on its way from step to step
  function show(p, k) {
      if (lump) { const [w, h, ry, rz] = lump.map((v, i) => lump0 ? lump0[i] + (v - lump0[i]) * k : v); heap.scale.set(w, h, w); heap.rotation.set(0, ry, rz) }
      pos.set(p.x, 0, p.z); group.position.copy(pos); group.rotation.y = (p.yaw || 0) + PI
      const x = c => ch[c].see(k), sq = 1 / Math.sqrt(clamp(x('bs'), .5, 1.6)), lay = x('lay'), up = clamp(1 - Math.abs(lay) * 3, 0, 1) * (p.down ? 0 : 1), S = G.s * up; lean.rotation.set(lay * 1.45 + x('bp'), x('by') - S * .05, x('br') + S * .012, 'YXZ'); lean.position.set(0, x('bu') + Math.abs(lay) * .16 - G.dip * up, -lay * .7); lean.scale.set(sq, x('bs'), sq)
      J.head(x('hp'), x('hy') + S * .05, x('hr') - S * .012); J.body(); J.aL(x('alx') + (ch.alx.x > -.8 ? S * .5 : 0), 0, x('alz')); J.aR(x('arx') - S * .12, 0, x('arz')); J.lL(x('ll') + G.leg[0] * up, 0, 0, 0, G.up[0] * up * .055, 0); J.lR(x('lr') + G.leg[1] * up, 0, 0, 0, G.up[1] * up * .055, 0); }
  return { group, head, look,
    update(p, ctx, dt) {
      G.move(p.x, p.z, dt || 0)
      const frame = ctx.frame ?? Math.floor(ctx.t * PUPPET_FPS), see = clamp(ctx.k ?? 1, 0, 1); if (frame === last) { if (ctx.k != null) show(p, see); return } last = frame; n++; if (p.tool !== tool) dress(p.tool)
      old.copy(stood); pos.set(p.x, 0, p.z); stood.copy(pos); const v = first ? 0 : Math.hypot(pos.x - old.x, pos.z - old.z) * PUPPET_FPS, run = v > 3.3; group.position.copy(pos); group.rotation.y = (p.yaw || 0) + PI
      const t = {}; for (const c in ch) t[c] = ch[c].rest; const down = p.down, k = down ? clamp(down.k || 0, 0, 1) : 0
      if (!!down !== !!was) { gonek.value = down && TINT[down.cause] ? { stone: 1, shock: .82, grab: .5, scream: .5 }[down.cause] : 0; gonec.value.set(TINT[down?.cause] || '#fff'); for (const m of mats.values()) if (!m.map) { m.color.copy(m.userData.c); if (down && TINT[down.cause]) m.color.lerp(new THREE.Color(TINT[down.cause]), down.cause === 'stone' ? .92 : .6) } was = down }
      if (heap) { gone = down ? first ? 9 : gone + 1 : 0; const on = gone > 2; if (heap.visible && !on) { ch.bs.snap(.55); ch.by.snap(.25) } heap.visible = on; lean.visible = !on; if (on) { const [w, h] = POP[Math.min(gone - 3, 3)], s = n % 2 ? 1 : -1, zap = down.cause === 'shock' && (down.t ?? 9) > 0 && n % 6 < 2 && !k; lump0 = lump; lump = [w * (1 - k * .12), h * (1 + k * .4 + (k > 0 ? s * .04 : 0) + (zap ? .1 : 0)), zap ? s * .06 : 0, k > 0 ? s * (.03 + k * .05) : 0] } else lump = null }
      if (down && heap) { t.bs = .45; t.hp = .5; t.ll = -.2; t.lr = .2 }
      else if (down) { // a clay lump on the floor. It wobbles up while a friend helps
        const s = n % 2 ? 1 : -1; t.lay = 1 - k * .45; t.bs = .8 + k * .15; t.alx = -2.7; t.arx = -2.2; t.alz = .7; t.arz = -.8; t.ll = -.25; t.lr = .3; t.hr = .35; t.hy = .5; if (k > 0) { t.br = s * .06; t.hr = s * .15 } if (down.cause === 'shock' && (down.t ?? 9) > 0 && n % 6 < 2 && !k) { t.ll = -.6; t.alx = -2.2 }
        if (down.cause === 'stone') { t.lay = .55 + .45 * (1 - k); t.alx = -1.5; t.arx = -1.9; t.ll = 0; t.lr = 0 }
      } else if (p.slip > 0) { const s = n % 2 ? 1 : -1; t.lay = -.85; const q = skirt ? .22 : 1; t.ll = (-1.5 + s * .3) * q; t.lr = (-1.2 - s * .3) * q; t.alx = -2.3; t.arx = -2.4; t.alz = .9; t.arz = -.9 }
      else {
        t.hp = clamp(-(p.pitch || 0), -.7, .7) * .85; t.arx = -.62; if (p.tool === 'dryer') t.arx = -.8
        if (v > .2) { t.bp = run ? .16 : .04; t.hp -= run ? .12 : .02 } else t.bs = 1 + .004 * Math.sin((n + seed * 9) / 30 * PI * 2)
        if (work > 0) { t.arx = work % 2 ? -1.62 : -1.4; t.arz = .16; t.alx = -1.1; t.alz = -.12; t.bp += .05; work-- } if (wave > 0) { t.alx = -2.85; t.alz = wave % 2 ? .55 : .2; wave-- }
        if (talk > 0 || p.talk) { t.hp += Math.sin(n / 7 * PI * 2) * .04; t.hr = Math.sin(n / 13 * PI * 2) * .03; talk = Math.max(0, talk - 1) }
      }
      for (const c in ch) { ch[c].to = t[c]; first ? ch[c].snap() : ch[c].step() }
      first = false; show(p, see) },
    // the others see him work, point and shout
    burst(ev) { if (['cut', 'color', 'puff', 'grow', 'slipoff'].includes(ev.e)) work = 5; else if (ev.e === 'ping') wave = 9; else if (ev.e === 'say') { talk = 14; wave = 6 } },
    hit(ray) { if (!group.visible) return null; const lies = Math.abs(ch.lay.x) > .5; if (heap?.visible) { const y = group.rotation.y; a.set(pos.x - Math.cos(y) * .25, .25, pos.z + Math.sin(y) * .25); b.set(pos.x + Math.cos(y) * .25, .25, pos.z - Math.sin(y) * .25); const d = rayRod(ray.ray.origin, ray.ray.direction, a, b, .36); return d < Infinity ? { friend: true, dist: d } : null } if (lies) { const y = group.rotation.y; a.set(pos.x - Math.sin(y) * .7, .2, pos.z - Math.cos(y) * .7); b.set(pos.x + Math.sin(y) * .8, .2, pos.z + Math.cos(y) * .8) } else { a.set(pos.x, .25, pos.z); b.set(pos.x, 1.5, pos.z) } const d = rayRod(ray.ray.origin, ray.ray.direction, a, b, lies ? .34 : .27); return d < Infinity ? { friend: true, dist: d } : null },
    dispose() { for (const m of own) m.dispose(); group.removeFromParent() } }
}
