// Hair of every head: 18 tufts as instances, one draw call per tuft shape. Moves in PUPPET_FPS steps, show(k) draws the way from the last step to the new one.
import * as THREE from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { SLOTS, COLORS, MONSTERS, PUPPET_FPS } from './data.js'

export const HEAD_R = .18                 // head size of the stand-ins
const STEP = 1 / PUPPET_FPS, MAX = 60     // so many cut pieces stay on the floor
export const rnd = n => { const x = Math.sin(n * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x) }     // same number in, same number out
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), UP = V(0, 1, 0)

// ---------- shapes ----------
// a chunky clay lock, combed over like the locks of the model files: it leaves the skull along +y and falls towards +z
const ramp = (t, a, b) => { t = Math.max(0, Math.min(1, (t - a) / (b - a))); return t * t * (3 - 2 * t) }
export function tuft(L, r, bend = 58, curl = 75, sides = 10) {
  const n = 16, pos = [], idx = []; let y = -.014, z = 0
  for (let i = 0; i <= n; i++) {
    const t = i / n, th = (-10 + (bend + 10) * t ** 1.25 + curl * ramp(t, .62, 1)) * Math.PI / 180, w = r * (t < .22 ? 1 + t * .5 : t < .6 ? 1.11 - (t - .22) * .35 : (.977 * (1 - ((t - .6) / .4) ** 1.8))) + (i === n ? 0 : .003)
    for (let j = 0; j < sides; j++) { const a = j / sides * Math.PI * 2, k = 1 + .09 * Math.cos(a * 3 + t * 2.2), c = Math.sin(a) * w * .74 * k; pos.push(Math.cos(a) * w * 1.08 * k, y - Math.sin(th) * c, z + Math.cos(th) * c) }
    y += Math.cos(th) * L / n; z += Math.sin(th) * L / n
  }
  for (let i = 0; i < n; i++) for (let j = 0; j < sides; j++) { const a = i * sides + j, b = i * sides + (j + 1) % sides, c = a + sides, d = b + sides; idx.push(a, c, b, b, c, d) }
  const mid = pos.push(0, -.014, 0) / 3 - 1; for (let j = 0; j < sides; j++) idx.push(mid, j, (j + 1) % sides)
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals(); return g
}
// where each tuft is combed to and how far its root leans that way. The same table as COMB in blender/kit.py, so cards, stand-ins and models agree
const COMB = [[.95, -.3, .25, .46], [.1, .5, -1, .3], [-.95, -.3, .25, .46], [1, -.5, -.22, .4], [.3, 0, -1, .42], [-1, -.5, -.22, .4], [-.02, -1, -.9, .38], [.02, -1, -.9, .38], [.12, -.75, -.6, .36], [.1, -.95, -.4, .36], [.1, -1, -.75, .36], [-.12, -.75, -.6, .36], [-.1, -.95, -.4, .36], [-.1, -1, -.75, .36], [-.05, -1, -.2, .36], [.05, -1, -.2, .36], [.05, -1, -.1, .34], [-.05, -1, -.1, .34]]
// long hair on both sides of the top stands up like ears and flames instead of falling to the side. The styles are told apart by it
// mid = length of the tuft between them. Only a bald middle lets them stand up, or every full head has ears
export const upright = (i, len, puff, mid) => len === 3 && !puff && !mid && (i === 3 || i === 5)
const FLIP = new THREE.Quaternion(0, 1, 0, 0)
export function upTurn(q) { const d = V(0, 1, 0).applyQuaternion(q), u = d.clone(); u.y += 1.25; return new THREE.Quaternion().setFromUnitVectors(d, u.normalize()).multiply(q).multiply(FLIP) }
// the same lock with only a part of its curl: finds the middle line, lays it out straighter and carries the surface along
function uncurl(src, keep = .26) {
  const g = src.clone(), p = g.attributes.position, nr = g.attributes.normal, K = 14, v = V(), mid = Array.from({ length: K + 1 }, () => V()), cnt = Array(K + 1).fill(0); let far = 0; for (let i = 0; i < p.count; i++) far = Math.max(far, v.fromBufferAttribute(p, i).length())
  for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i); if (v.y < 0) continue; const k = Math.round(v.length() / far * K); mid[k].add(v); cnt[k]++ } mid[0].set(0, 0, 0); cnt[0] = 1; for (let k = 1; k <= K; k++) cnt[k] ? mid[k].divideScalar(cnt[k]) : mid[k].copy(mid[k - 1])
  const line = mid.map((m, k) => k && k < K ? m.clone().multiplyScalar(2).add(mid[k - 1]).add(mid[k + 1]).divideScalar(4) : m), th = line.map((m, k) => { const a = line[Math.max(0, k - 1)], b = line[Math.min(K, k + 1)]; return Math.atan2(b.z - a.z, b.y - a.y) }), to = [V()]
  for (let k = 1; k <= K; k++) { const a = (th[k] + th[k - 1]) / 2 * keep, d = Math.hypot(line[k].y - line[k - 1].y, line[k].z - line[k - 1].z); to.push(V(line[k].x, to[k - 1].y + Math.cos(a) * d, to[k - 1].z + Math.sin(a) * d)) }
  const a = V(), b = V(), X = V(1, 0, 0), P = new Float32Array(p.count * 3), N = new Float32Array(p.count * 3)
  for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i); const f = v.y < 0 ? 0 : v.length() / far * K, k = Math.min(K - 1, Math.floor(f)), t = f - k, r = (th[k] + (th[k + 1] - th[k]) * t) * (keep - 1); a.lerpVectors(line[k], line[k + 1], t); b.lerpVectors(to[k], to[k + 1], t); v.sub(a).applyAxisAngle(X, r).add(b).toArray(P, i * 3); if (nr) a.fromBufferAttribute(nr, i).applyAxisAngle(X, r).toArray(N, i * 3) }
  g.setAttribute('position', new THREE.BufferAttribute(P, 3)); if (nr) g.setAttribute('normal', new THREE.BufferAttribute(N, 3)); g.boundingBox = g.boundingSphere = null; return g
}
export function combed(i) { const n = V(...SLOTS[i].dir).normalize(), [x, y, z, lean] = COMB[i], c = V(x, y, z).normalize(); c.addScaledVector(n, -c.dot(n)).normalize(); const up = n.clone().multiplyScalar(1 - lean).addScaledVector(c, lean).normalize(), f = c.addScaledVector(up, -c.dot(up)).normalize(); return new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(up.clone().cross(f), up, f)) }
// a puffed lock: a pile of round clay balls
export function puffball(r) {
  const balls = [[0, .95, 0, .78], [.62, .8, .1, .5], [-.55, .85, .3, .5], [.05, .75, -.62, .52], [.1, .8, .62, .5], [-.4, .7, -.45, .48], [.25, 1.5, .1, .5], [-.3, 1.4, -.1, .48]]
  return mergeGeometries(balls.map(([x, y, z, s]) => { const g = new THREE.IcosahedronGeometry(s * r, 2); g.translate(x * r, y * r, z * r); g.deleteAttribute('uv'); return g }))
}
let stand; const standIn = () => stand ??= { geo: [null, tuft(.088, .05, 40, 60), tuft(.165, .054), tuft(.265, .056)], thin: [null, tuft(.09, .008, 30, 30, 6), tuft(.18, .008, 40, 40, 6), tuft(.30, .008, 50, 50, 6)], puff: puffball(.072), mat: new THREE.MeshStandardMaterial({ name: 'hair', roughness: .8 }) }

// one geometry out of a node of a model file: turn and size of the node baked in, its place left out
export function solid(node) {
  node.updateWorldMatrix(true, true); const base = new THREE.Matrix4(); if (node.parent) base.copy(node.parent.matrixWorld).invert(); base.premultiply(new THREE.Matrix4().makeTranslation(-node.position.x, -node.position.y, -node.position.z))
  const list = []; let mat; node.traverse(o => { if (!o.isMesh) return; mat ??= Array.isArray(o.material) ? o.material[0] : o.material; const g = o.geometry.clone(); for (const k in g.attributes) if (!['position', 'normal', 'uv', 'color'].includes(k)) g.deleteAttribute(k); g.applyMatrix4(base.clone().multiply(o.matrixWorld)); list.push(g) })
  if (!list.length) return null
  if (list.length > 1 && !list.every(g => g.attributes.color)) list.forEach(g => g.deleteAttribute('color'))
  const geo = list.length > 1 ? mergeGeometries(list.map(g => g.index ? g : g.toNonIndexed())) || list[0] : list[0]; return { geo, mat }
}
// the middle and the tip of a lock, however it is curled. Aiming and cutting work with this line
function spine(g) { const p = g.attributes.position, at = [V(), V()], n = [0, 0], v = V(); let far = 0; for (let i = 0; i < p.count; i++) far = Math.max(far, v.fromBufferAttribute(p, i).length()); for (let i = 0; i < p.count; i++) { const d = v.fromBufferAttribute(p, i).length() / far; if (v.y < .004) continue; const k = d > .84 ? 1 : d > .4 && d < .66 ? 0 : -1; if (k >= 0) { at[k].add(v); n[k]++ } } return at.map((a, k) => n[k] ? a.divideScalar(n[k]) : a.set(0, far * (k ? .9 : .5), 0)) }
// how much of the wet bend a lock still takes. Ribbons and ringlets already lie on the head, bent once more they would sink into it
const limp = l => 1 - Math.min(.92, Math.max(0, (Math.atan2(l[1].z, l[1].y) - .8) / .45))
const height = g => { g.boundingBox || g.computeBoundingBox(); return Math.max(.02, g.boundingBox.max.y) }
const cache = new WeakMap()
export function pieces(kind, A) {
  const scene = A?.m?.[kind]; if (scene && cache.has(scene)) return cache.get(scene)
  const s = standIn(), get = n => { const o = scene?.getObjectByName(n); return o && solid(o) }, a = [1, 2, 3].map(i => get('hair_' + i)), p = get('hair_puff'), mat = (a.find(Boolean) || p)?.mat || s.mat
  const geo = [null, ...a.map((x, i) => (x || a[2] || {}).geo || (kind === 'death' ? s.thin : s.geo)[i + 1])], out = { geo, puff: p?.geo || (kind === 'death' ? geo[3] : s.puff), mat, real: !!a[0] }
  out.len = [0, height(geo[1]), height(geo[2]), height(geo[3])]; out.puffLen = height(out.puff); out.line = [null, ...geo.slice(1).map(spine)]; out.limp = out.line.map(l => l ? limp(l) : 1); out.up = kind === 'death' ? geo[3] : uncurl(geo[3]); out.upLen = height(out.up); out.upLine = spine(out.up); if (scene) cache.set(scene, out); return out
}

// ---------- the clay hair material: bend, wave, dye that runs from the tip to the root, wet shine, highlight ----------
const VERT = `attribute vec3 aOld; attribute vec3 aNew; attribute vec4 aFx; attribute vec4 aBend; uniform float uBeat;
varying vec3 vOld; varying vec3 vNew; varying vec4 vFx; varying vec2 vRun;
void hairBend(inout vec3 p, inout vec3 n){ float L=1./aBend.z, h=clamp(p.y*aBend.z,0.,1.2), B=length(aBend.xy);
 if(aBend.w!=0.){ float w=aBend.w*L*h; p.x+=w*sin(h*5.5+uBeat+aFx.w*9.); p.z+=w*.7*cos(h*4.5+uBeat*.8+aFx.w*7.); }
 if(B>.004){ vec2 d=aBend.xy/B; float a=B*h, r=L/B, c=cos(a), s=sin(a), off=dot(p.xz,d); vec2 side=p.xz-d*off; float R=r-off; float under=min(p.y,0.); p.xz=side+d*(r-R*c); p.y=under+R*s;
  float nd=dot(n.xz,d); vec2 ns=n.xz-d*nd; float ny=n.y; n.xz=ns+d*(nd*c+ny*s); n.y=ny*c-nd*s; } }`
const FRAG = `varying vec3 vOld; varying vec3 vNew; varying vec4 vFx; varying vec2 vRun; float hairFront;`
export function hairMaterial(src, beat) {
  const m = src.clone(); m.name = 'hair'; m.color.set(0xffffff); m.vertexColors = src.vertexColors
  m.onBeforeCompile = s => { s.uniforms.uBeat = beat
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\n' + VERT)
      .replace('#include <beginnormal_vertex>', '#include <beginnormal_vertex>\nvec3 hairP=position; vRun=vec2(clamp(position.y*aBend.z,0.,1.),atan(position.z,position.x)); vOld=aOld; vNew=aNew; vFx=aFx; hairBend(hairP,objectNormal);')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\ntransformed=hairP;')
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\n' + FRAG)
      .replace('#include <color_fragment>', `#include <color_fragment>
 hairFront=vFx.x*1.55-.22-(1.-vRun.x+.1*sin(vRun.y*3.+vFx.w*17.)+.05*sin(vRun.y*7.+vFx.w*31.));
 diffuseColor.rgb*=mix(vOld,vNew,step(0.,hairFront))*mix(1.,.62,vFx.y);`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor=mix(roughnessFactor,.16,max(vFx.y,vFx.x<1.?step(0.,hairFront)*.8:0.));')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n{ float rim=1.-clamp(abs(dot(normal,normalize(vViewPosition))),0.,1.); totalEmissiveRadiance+=vFx.z*vec3(1.,.86,.55)*(.10+.75*rim*rim); }') }
  m.customProgramCacheKey = () => 'clayhair'; return m
}
const color = (kind, col) => new THREE.Color(col ? COLORS[col].hex : MONSTERS[kind]?.hair || '#4b3d38')
// the instances of one shape with everything the shader wants to know
function batch(geo, mat, n) {
  const g = geo.clone(), m = new THREE.InstancedMesh(g, mat, n), at = (k, s) => { const a = new THREE.InstancedBufferAttribute(new Float32Array(n * s), s); a.setUsage(THREE.DynamicDrawUsage); g.setAttribute(k, a); return a }
  Object.assign(m, { old: at('aOld', 3), neu: at('aNew', 3), fx: at('aFx', 4), bend: at('aBend', 4), count: 0, frustumCulled: false, castShadow: true, receiveShadow: true }); m.instanceMatrix.setUsage(THREE.DynamicDrawUsage)
  m.push = (mtx, a, b, fx, bx, bz, inv, wave) => { if (m.count >= n) return; const i = m.count++; m.setMatrixAt(i, mtx); m.old.setXYZ(i, a.r, a.g, a.b); m.neu.setXYZ(i, b.r, b.g, b.b); m.fx.setXYZW(i, ...fx); m.bend.setXYZW(i, bx, bz, inv, wave) }
  m.done = () => { for (const a of [m.instanceMatrix, m.old, m.neu, m.fx, m.bend]) a.needsUpdate = true; m.visible = m.count > 0 }
  return m
}

// ---------- cut pieces: they fly, bounce once and stay on the floor ----------
const floors = new WeakMap()
const rootOf = o => { while (o.parent) o = o.parent; return o }
export function floorOf(root) {
  let f = floors.get(root); if (f) return f
  const list = [], sets = new Map(), beat = { value: 0 }, M = new THREE.Matrix4(), Q = new THREE.Quaternion(), S = V(); let last = -1, count = 0
  const P3 = V(), Q3 = new THREE.Quaternion(); let seen = 1, moving = false
  const draw = (t = 1) => { seen = t; for (const s of sets.values()) s.count = 0
    for (const c of list) { const s = sets.get(c.kind), k = c.gone ? .5 : 1; s.push(M.compose(c.p0 ? P3.lerpVectors(c.p0, c.p, t) : c.p, c.q0 ? Q3.slerpQuaternions(c.q0, c.q, t) : c.q, S.set(c.r * k, c.h * k * (c.flat ?? 1), c.r * k)), c.a, c.b, [1, c.wet, 0, c.seed], c.bx || 0, 0, 1 / c.len, c.wave || 0) }
    for (const s of sets.values()) s.done() }
  f = { list, get size() { return list.filter(c => !c.crumb && !c.gone).length },
    add(kind, A, o) { if (!sets.has(kind)) { const p = pieces(kind, A), m = batch(p.geo[1], hairMaterial(p.mat, beat), MAX + 60); m.name = 'clippings'; root.add(m); sets.set(kind, m) }
      const seed = rnd(++count * 3.7); list.push({ kind, seed, age: 0, wave: 0, spin: V(rnd(count) - .5, rnd(count + 9) - .5, rnd(count + 5) - .5).normalize(), turn: 1.1 + seed * .9, ...o })
      const whole = list.filter(c => !c.crumb && !c.gone); for (let i = 0; i < whole.length - MAX; i++) whole[i].gone = 1; draw(seen) },
    step(frame) { if (frame === last) return; last = frame; for (const c of list) c.p0 = c.q0 = null; moving = list.some(c => !c.still || c.gone); if (!moving) { if (seen < 1) draw(); return } beat.value += 1.1
      for (let i = list.length; i--;) { const c = list[i]; c.age++; c.p0 = c.p.clone(); c.q0 = c.q.clone()
        if (c.gone && c.gone++ > 2) { list.splice(i, 1); continue }
        if (c.still || c.age < 2) continue                       // held for one step: the gap of the cut is seen
        if (c.lies) { c.flat = 1; if (c.kind === 'medusa' && c.lies < 11) { c.wave = c.lies % 2 ? .34 : -.3; c.bx = c.lies % 4 < 2 ? .7 : -.7; c.q.premultiply(Q.setFromAxisAngle(UP, c.lies % 2 ? .35 : -.22)); c.lies++ } else { c.wave = 0; c.bx = .35; c.still = true; if (c.crumb) c.gone = 1 } continue }
        c.v.y -= 10.5 * STEP; c.p.addScaledVector(c.v, STEP); c.q.premultiply(Q.setFromAxisAngle(c.spin, c.turn))
        if (c.p.y < .03) { c.p.y = .028 + c.seed * .012; if (c.v.y < -1.6 && !c.hop) { c.hop = 1; c.v.set(c.v.x * .45, -c.v.y * .3, c.v.z * .45); c.turn *= .6; c.flat = .7 } else { c.lies = 1; c.flat = .8; c.q.setFromEuler(new THREE.Euler(Math.PI / 2 - .06, 0, c.seed * 6.28)); c.q.premultiply(Q.setFromAxisAngle(UP, c.seed * 40)) } } }
      draw() },
    show(k) { if (moving && k !== seen) draw(k) },
    sweep() { list.length = 0; draw() },
    dispose() { for (const s of sets.values()) { s.removeFromParent(); s.geometry.dispose(); s.material.dispose() } floors.delete(root) } }
  floors.set(root, f); return f
}
export const stepFloor = (o, frame) => floors.get(rootOf(o))?.step(frame)
export const showFloor = (o, k) => floors.get(rootOf(o))?.show(k)
export const sweep = scene => floors.get(scene)?.sweep()         // clean floor for a new night

// ---------- one head ----------
// key poses [height, width], one per step. The last one stays
const CUT = [[.5, 1.4], [1.3, .84], [.92, 1.06], [1, 1]], GROW = [[.45, 1.3], [1.36, .78], [.9, 1.08], [1, 1]], PUFF = [[.55, .6], [1.3, 1.32], [.9, .94], [1, 1]], SAG = [[1.2, .8], [.86, 1.1], [1, 1]], WOB = [[.92, 1.08], [1.06, .96], [.97, 1.03], [1, 1]]
const PL = [0, .78, 1, 1.24]                                      // size of a puff by its length
export function makeHair(kind, A, head, { ghost = false } = {}) {
  const P = pieces(kind, A), beat = { value: 0 }, mat = hairMaterial(P.mat, beat), snakes = kind === 'medusa', M = new THREE.Matrix4(), Q = new THREE.Quaternion(), S = V(), T = V(), W = V()
  if (ghost) { mat.transparent = true; mat.opacity = .62; mat.emissive = new THREE.Color('#9fc4ff'); mat.emissiveIntensity = .22 }
  const sets = [null, batch(P.geo[1], mat, 18), batch(P.geo[2], mat, 18), batch(P.geo[3], mat, 18), batch(P.puff, mat, 18), batch(P.up, mat, 18)], all = sets.slice(1), veil = []
  all.forEach((m, i) => { m.name = 'hair_set_' + (i + 1); head.add(m) })
  // see-through things write their depth first, so the inside never shows
  if (ghost) { const dm = hairMaterial(P.mat, beat); dm.colorWrite = false; for (const m of all) { const d = new THREE.InstancedMesh(m.geometry, dm, 18); d.instanceMatrix = m.instanceMatrix; d.frustumCulled = false; d.renderOrder = 1; m.renderOrder = 2; m.castShadow = false; veil.push([d, m]); head.add(d) } }
  // roots of the tufts in head space
  head.updateWorldMatrix(true, true); const inv = head.matrixWorld.clone().invert()
  const slots = SLOTS.map((s, i) => { const o = head.getObjectByName('slot_' + String(i).padStart(2, '0')), p = V(), q = new THREE.Quaternion()
    if (o) { M.multiplyMatrices(inv, o.matrixWorld); M.decompose(p, q, S) } else { p.set(...s.dir).normalize().multiplyScalar(HEAD_R); q.copy(combed(i)) }
    const dir = UP.clone().applyQuaternion(q), back = q.clone().invert(), out = V(p.x, 0, p.z); if (out.length() < .05) out.set(0, 0, -.6); else out.normalize()
    // where wet hair hangs to: down, and away from the middle of the head
    const hang = V(0, -1, 0).addScaledVector(out, .55 * Math.abs(dir.y) + .1).applyQuaternion(back); hang.y = 0; const steep = Math.min(1.5, Math.acos(Math.max(-1, Math.min(1, -dir.y * .96))) * .62); hang.normalize()
    return { p, q, q3: i === 3 || i === 5 ? upTurn(q) : q, back, dir, hang, steep, len: 0, col: 0, puff: 0, wet: 0, wetK: 0, i, a: color(kind, 0), b: color(kind, 0), dye: 1, key: null, f: 0, seed: rnd(i + 3.3), cut: 0 } })
  const size = slots.reduce((s, o) => s + o.p.length(), 0) / 18, scale = size / HEAD_R
  // a ring on the skin marks a bald spot. Only shown while the crosshair is on it, so nothing can be in front
  const ring = new THREE.Mesh(new THREE.TorusGeometry(.034 * scale, .0055 * scale, 6, 18).rotateX(Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#ffd98a', transparent: true, opacity: .95, depthTest: false })); ring.visible = false; ring.renderOrder = 4; ring.castShadow = false; head.add(ring)
  let marked = -1, last = -1, sway = V(), spin = 0, wild = 0, dirty = true, seen = 1, flows = false, spin0 = 0, wild0 = 0, beat0 = 0, beat1 = 0; const sway0 = V(), swing = V()

  const show = o => o.puff && o.len ? 4 : up(o) ? 5 : o.len, up = o => kind !== 'death' && upright(o.i, o.len, o.puff, slots[4].len), turn = o => up(o) ? o.q3 : o.q, tall = o => !o.len ? 0 : o.puff ? P.puffLen * PL[o.len] : up(o) ? P.upLen : P.len[o.len]
  const play = (o, key) => { o.key = key; o.f = 0; dirty = true }
  const mid = (a, b, t) => a + (b - a) * t
  function draw(t = 1) {
    dirty = false; seen = t; for (const m of all) m.count = 0; const spinK = mid(spin0, spin, t), wildK = mid(wild0, wild, t); swing.lerpVectors(sway0, sway, t); beat.value = mid(beat0, beat1, t)
    slots.forEach((o, i) => { const n = show(o); if (!n) return; const m = sets[n], kb = o.key ? o.key[Math.min(o.f, o.key.length - 1)] : [1, 1], ka = o.key && o.f ? o.key[Math.min(o.f, o.key.length) - 1] : kb, k = [mid(ka[0], kb[0], t), mid(ka[1], kb[1], t)], wet = mid(o.wet0 ?? o.wetK, o.wetK, t), big = n === 4 ? PL[o.len] : 1, L = n === 4 ? P.puffLen : n === 5 ? P.upLen : P.len[o.len]
      // hair stays behind when the head turns, and hangs when it is wet
      W.set(swing.x + spinK * o.p.z / size, swing.y, swing.z - spinK * o.p.x / size).applyQuaternion(o.back); const w = wet * (n === 4 ? .35 : 1), loose = (.5 + .5 * o.len / 3) * (n === 4 ? .4 : 1), jit = wildK ? mid(rnd(i * 7 + last * 3 - 3) - .5, rnd(i * 7 + last * 3) - .5, t) * wildK : 0
      const f = up(o) ? -1 : 1, droop = o.steep * w * (n < 4 ? P.limp[n] : 1), bx = (o.hang.x * droop + W.x * loose) * f + jit, bz = (o.hang.z * droop + W.z * loose) * f - jit
      M.compose(o.p, turn(o), S.set(k[1] * big * (1 - .22 * w), k[0] * big * (1 + .12 * w), k[1] * big * (1 - .22 * w)))
      m.push(M, o.a, o.b, [mid(o.dye0 ?? o.dye, o.dye, t), wet, marked === i ? (last % 6 < 3 ? 1 : .7) : 0, o.seed], bx, bz, 1 / L, snakes && n !== 4 ? (.1 + wildK * .16) * (1 - .6 * w) : 0) })
    for (const m of all) m.done(); for (const [d, m] of veil) { d.count = m.count; d.visible = m.visible }
    const o = slots[marked]; ring.visible = !!o && !o.len; if (ring.visible) { ring.position.copy(o.p).addScaledVector(o.dir, .006); ring.quaternion.copy(o.q); ring.scale.setScalar(last % 6 < 3 ? 1.08 : .94) }
  }
  const api = { slots, size, scale, pieces: P, mat,
    set(hair, instant) { if (!hair) return
      hair.forEach((h, i) => { const o = slots[i], [len, col, puff, wet] = h; if (!o) return
        if (instant) { Object.assign(o, { len, col, puff, wet, wetK: wet ? 1 : 0, wet0: wet ? 1 : 0, dye: 1, dye0: 1, key: null }); o.b.copy(color(kind, col)); o.a.copy(o.b); dirty = true; return }
        if (i === 4 && !len !== !o.len) for (const e of [slots[3], slots[5]]) if (e.len === 3 && !e.puff) play(e, WOB)
        if (len < o.len) { api.drop(i, o.len, len); o.len = len; o.puff = puff; play(o, CUT) } else if (len > o.len) { o.len = len; o.puff = puff; play(o, GROW) }
        if (!!puff !== !!o.puff) { o.puff = puff; if (o.len) play(o, puff ? PUFF : SAG) }
        if (col !== o.col) { o.col = col; o.a.copy(o.b); o.b.copy(color(kind, col)); o.dye = o.dye0 = o.len ? 0 : 1; if (o.len && !o.key) play(o, WOB) }
        if (wet !== o.wet) { o.wet = wet; dirty = true } }); if (dirty) draw(seen) },
    // one stop-motion step. motion = how far the head moved in this step (head space), turn = how far it turned to its left, stir = extra shaking 0..1
    step(frame, motion, turn = 0, stir = 0) { if (frame === last) return; last = frame; beat0 = beat1; beat1 += snakes ? .55 + stir * .7 : .4; wild0 = wild; wild = stir; sway0.copy(sway); spin0 = spin; for (const o of slots) { o.dye0 = o.dye; o.wet0 = o.wetK }
      if (motion) sway.lerp(T.copy(motion).multiplyScalar(-9).clampLength(0, .75), .8); spin += (Math.max(-.8, Math.min(.8, -1.5 * turn)) - spin) * .8; let busy = snakes || stir || wild0 || sway.lengthSq() > 1e-5 || Math.abs(spin) > .004 || marked >= 0
      for (const o of slots) { if (o.key && ++o.f >= o.key.length) o.key = null; if (o.dye < 1) o.dye = Math.min(1, o.dye + .25); const w = o.wet ? 1 : 0; if (o.wetK !== w) o.wetK += Math.sign(w - o.wetK) * .5; if (o.key || o.dye0 < 1 || o.wet0 !== w) busy = true; else if (o.busy) dirty = true; o.busy = !!(o.key || o.dye < 1 || o.wetK !== w) }
      const settle = flows && !busy; flows = busy; if (busy || dirty || settle) draw() },
    // every picture between two steps
    show(k) { if (flows && k !== seen) draw(k) },
    mark(s) { if (s === marked) return; marked = s ?? -1; draw(seen) }, get marked() { return marked },
    // the cut piece: gets the cut off length, starts where the blades closed
    drop(i, from, to) { const o = slots[i], root = rootOf(head), f = floorOf(root), n = Math.max(1, from - to); head.updateWorldMatrix(true, false)
      const at = (o.puff || !to ? V(0, tall({ len: to, puff: 1 }) + .02 * scale, 0) : P.line[to][1].clone()).applyQuaternion(o.q).add(o.p).applyMatrix4(head.matrixWorld), q = new THREE.Quaternion().setFromRotationMatrix(head.matrixWorld).multiply(o.q), d = o.dir.clone().transformDirection(head.matrixWorld)
      const r = rnd(++o.cut * 5.1 + i), side = V(d.x + (r - .5) * .9, 0, d.z + (rnd(r * 99) - .5) * .9); if (side.length() < .3) side.set(Math.sin(r * 6.3), 0, Math.cos(r * 6.3)); side.normalize()
      const base = { a: o.b.clone(), b: o.b.clone(), wet: o.wet ? 1 : 0, len: P.len[1] }, fat = o.puff ? 1.5 : 1.05
      f.add(kind, A, { ...base, p: at.clone(), q, v: side.clone().multiplyScalar(.95 + r * .5).setY(1.5 + r * .7), r: fat, h: Math.min(3.2, Math.max(1, (P.len[from] - P.len[to]) / P.len[1])) * (n > 1 ? .9 : 1) })
      if (!snakes) for (let k = 0; k < 3; k++) { const a = r * 9 + k * 2.1; f.add(kind, A, { ...base, crumb: true, p: at.clone(), q: q.clone(), v: V(Math.sin(a) * .8 + side.x * .5, 1.2 + rnd(a) * 1.1, Math.cos(a) * .8 + side.z * .5), r: .34, h: .38 }) } },
    // which tuft does the ray meet. The skull hides what is behind it, bald spots count too
    hit(ray) { head.updateWorldMatrix(true, false); const m = M.copy(head.matrixWorld).invert(), o = ray.ray.origin.clone().applyMatrix4(m), d = ray.ray.direction.clone().transformDirection(m); let best = Infinity, slot = -1
      slots.forEach((s, i) => { const L = tall(s), r = (s.puff && s.len ? .068 * PL[s.len] : .046) * scale, e = T.copy(s.p).addScaledVector(s.dir, Math.max(.012, L - r * .5)); let t
        if (s.len && !s.puff) { const [a, b] = up(s) ? P.upLine : P.line[s.len], q = turn(s); T.copy(a).applyQuaternion(q).add(s.p); W.copy(b).applyQuaternion(q).add(s.p); t = Math.min(rayRod(o, d, s.p, T, r), rayRod(o, d, T, W, r)) } else t = rayRod(o, d, s.p, e, r)
        if (t < best) { best = t; slot = i } })
      const b = o.dot(d), c = o.lengthSq() - (size * .97) ** 2, q = b * b - c, sk = q > 0 ? -b - Math.sqrt(q) : Infinity
      if (sk > 0 && sk < best) { const p = o.clone().addScaledVector(d, sk).normalize(); let a = .87; slot = -1; slots.forEach((s, i) => { const k = p.dot(W.copy(s.p).normalize()); if (k > a) { a = k; slot = i } }); best = sk; if (slot < 0) return { slot: -1, skull: true, dist: far(o, d, best) } }
      return slot < 0 || best === Infinity ? null : { slot, dist: far(o, d, best) } },
    dispose() { for (const m of all) { m.removeFromParent(); m.geometry.dispose(); m.dispose() } for (const [d] of veil) { d.removeFromParent(); d.material.dispose() } ring.removeFromParent(); ring.geometry.dispose(); ring.material.dispose(); mat.dispose() } }
  const far = (o, d, t) => T.copy(o).addScaledVector(d, t).applyMatrix4(head.matrixWorld).distanceTo(W.copy(o).applyMatrix4(head.matrixWorld))
  return api
}
// first contact of a ray with a round rod from a to b, Infinity = no contact
const AB = V(), AO = V()
export function rayRod(o, d, a, b, r) {
  AB.subVectors(b, a); AO.subVectors(o, a); const l2 = AB.lengthSq() || 1e-9, k = d.dot(AB), e = AO.dot(d), f = AO.dot(AB), n = l2 - k * k; let s = n > 1e-9 ? (f - e * k) / n : 0; s = Math.max(0, Math.min(1, s)); let t = s * k - e; if (t < 0) return Infinity
  const x = AO.x + d.x * t - AB.x * s, y = AO.y + d.y * t - AB.y * s, z = AO.z + d.z * t - AB.z * s, q = r * r - (x * x + y * y + z * z); return q < 0 ? Infinity : Math.max(0, t - Math.sqrt(q))
}
