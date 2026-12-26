// Loads every model file of the game. A file that is missing or broken gives null, the view then builds a stand-in, so the game always runs.
import * as THREE from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { KINDS, SLOTS, SEAT_HEAD, MONSTERS, LOOKS, COLORS } from './data.js'

export const ASSETS = new URL('../assets/', import.meta.url).href, FONTS = new URL('../fonts/', import.meta.url).href
const FILES = { salon: 5, tools: 1, props: 1, ...Object.fromEntries(KINDS.map(k => ['m_' + k, 2])), stylist_0: 1, stylist_1: 1, stylist_2: 1, stylist_3: 1 }
let once, fonts
export const loadFonts = () => fonts ??= Promise.all([['Erica One', 'EricaOne-Regular'], ['Big Shoulders', 'BigShoulders-Bold'], ['Work Sans', 'WorkSans-Regular'], ['Work Sans', 'WorkSans-Bold', '700']].map(([n, f, weight = '400']) => new FontFace(n, `url(${FONTS}${f}.ttf)`, { weight }).load().then(x => document.fonts.add(x)).catch(() => { })))

// ---------- textures ----------
// Every model brings three pictures of 2048 x 2048. All of them unpacked need 1.2 GB on the graphics chip and nearly as much again in the memory.
// So a picture sleeps as its small packed file, with a 32 pixel version in its place. wake() unpacks the ones of a model before it is needed, and the unpacked copy goes as soon as the chip has it.
const naps = new Map(), AS_IT_IS = { premultiplyAlpha: 'none', colorSpaceConversion: 'none' }, KIND = { map: 0, emissiveMap: 0, normalMap: 1, roughnessMap: 2, metalnessMap: 2, aoMap: 2 }
const LIMIT = { low: [1024, 1024, 512], mid: [2048, 1024, 512], high: [2048, 2048, 1024] }; let limit = LIMIT.mid
const napper = { load(url, done, _, fail) { (async () => { const blob = await (await fetch(url)).blob(), tiny = await createImageBitmap(blob, { ...AS_IT_IS, resizeWidth: 32, resizeHeight: 32 }), t = new THREE.Texture(tiny); t.needsUpdate = true; naps.set(t, { blob, tiny, kind: 0, size: 0, job: null }); done(t) })().catch(fail) } }
function put(t, img, close) { t.dispose(); t.source = new THREE.TextureSource(img); t.needsUpdate = true; t.onUpdate = close ? () => { t.onUpdate = null; img.close() } : null }
function open(t) { const n = naps.get(t); if (!n) return; const size = Math.min(limit[n.kind], n.max || 4096); if (n.size === size) return n.job; n.size = size
  return n.job = (async () => { let b = await createImageBitmap(n.blob, AS_IT_IS); if (b.width > size) { const c = await createImageBitmap(b, { ...AS_IT_IS, resizeWidth: size, resizeHeight: Math.round(b.height * size / b.width), resizeQuality: 'high' }); b.close(); b = c } n.size === size ? put(t, b, true) : b.close() })().catch(e => { n.size = 0; console.warn('texture ' + t.name, e?.message || e) }) }
const texturesOf = scene => { const l = new Set(); scene?.traverse(o => { if (o.isMesh) for (const m of [].concat(o.material)) for (const k in KIND) if (m[k]) l.add(m[k]) }); return [...l] }
// gives the textures back when they are ready. Models that are awake cost nothing
const wake = async (...scenes) => { const l = scenes.flatMap(texturesOf); await Promise.all(l.map(open)); return l }
// models nobody will see tonight give their place on the chip back
const sleep = (...scenes) => { for (const t of scenes.flatMap(texturesOf)) { const n = naps.get(t); if (n?.size) { n.size = 0; n.job = null; put(t, n.tiny) } } }
const awake = () => [...naps].filter(([, n]) => n.size)
const detail = q => { const was = limit; limit = LIMIT[q] || ((navigator.deviceMemory || 8) > 8 ? LIMIT.high : LIMIT.mid); return was === limit ? null : Promise.all(awake().map(([t]) => open(t))) }
// a graphics chip that was reset has lost all pictures
const lost = () => { for (const [t, n] of awake()) { n.back = true; n.size = 0; put(t, n.tiny) } }, back = () => Promise.all([...naps].filter(([, n]) => n.back).map(([t, n]) => { n.back = false; return open(t) }))
const megabytes = () => Math.round(awake().reduce((s, [t, n]) => s + n.size ** 2 * 4 * 1.333, 0) / 1e6)
const settled = () => Promise.all([...naps.values()].map(n => n.job))

export function loadAssets(onProgress = () => { }) {
  return once ??= (async () => {
    const loader = new GLTFLoader().register(parser => { parser.textureLoader = napper; return { name: 'sleeping_textures' } }), all = Object.values(FILES).reduce((a, b) => a + b, 0); let sum = 0
    const one = async name => {
      let scene = null
      try {
        const r = await fetch(ASSETS + name + '.glb'); if (r.ok) scene = (await loader.parseAsync(await r.arrayBuffer(), ASSETS)).scene
      } catch (e) { console.warn('model ' + name + ' is broken, a stand-in takes its place', e?.message || e) }
      scene?.traverse(o => { if (o.isMesh) for (const m of [].concat(o.material)) for (const k in KIND) if (m[k]) { m[k].anisotropy = 4; const n = naps.get(m[k]); if (n) { n.kind = KIND[k]; if (name === 'props') n.max = 1024 } } })
      sum += FILES[name]; onProgress(sum / all); return scene
    }
    const names = Object.keys(FILES), got = {}, todo = [...names]
    // four at a time: parsing many big textures at once needs too much memory on small machines
    await Promise.all([1, 2, 3, 4].map(async () => { while (todo.length) { const n = todo.shift(); got[n] = await one(n) } }))
    detail('auto'); await Promise.all([wake(got.salon, got.tools, got.props), loadFonts()])
    return { wake, sleep, detail, lost, back, settled, megabytes, salon: got.salon, tools: got.tools, props: got.props, m: Object.fromEntries(KINDS.map(k => [k, got['m_' + k]])), stylist: LOOKS.map(l => got['stylist_' + l.id] || null) }
  })()
}

// ---------- the other half of the view (puppets, hands, photos). When a module is missing, grey figures stand in ----------
const grey = (c = '#8a8a8a', r = .8) => new THREE.MeshStandardMaterial({ color: c, roughness: r })
const ball = (r, m, x = 0, y = 0, z = 0) => { const b = new THREE.Mesh(new THREE.SphereGeometry(r, 20, 14), m); b.position.set(x, y, z); b.castShadow = b.receiveShadow = true; return b }
const pill = (r, h, m, y) => { const b = new THREE.Mesh(new THREE.CapsuleGeometry(r, h, 6, 16), m); b.position.y = y; b.castShadow = b.receiveShadow = true; return b }
function greyGuest(kind) {
  const group = new THREE.Group(), head = new THREE.Group(), M = MONSTERS[kind], skin = grey(M.skin), body = pill(.24, .5, grey('#6e6a72'), .85); group.add(body, head); head.position.y = SEAT_HEAD
  head.add(ball(.18, skin), ball(.03, grey('#f4efe2', .3), .07, .03, .165), ball(.03, grey('#f4efe2', .3), -.07, .03, .165), ball(.035, skin, 0, -.03, .19))
  const tufts = SLOTS.map(s => { const d = new THREE.Vector3(...s.dir).normalize(), t = new THREE.Mesh(new THREE.ConeGeometry(.055, 1, 8), grey(M.hair)); t.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d); t.userData.d = d; t.castShadow = true; head.add(t); return t })
  const c = new THREE.Vector3(), q = new THREE.Vector3()
  return { group, head, layers: 0, burst() { }, dispose() { group.removeFromParent() },
    mark(s) { tufts.forEach((t, i) => t.material.emissive.set(i === s ? '#5a4a20' : '#000')) },
    update(g) {
      group.position.set(g.x, 0, g.z); group.rotation.y = g.yaw + Math.PI; head.rotation.y = g.head || 0; head.position.y = g.st === 'sit' ? SEAT_HEAD : 1.62; body.position.y = head.position.y - .6; group.visible = kind !== 'nana' || group.userData.dark
      tufts.forEach((t, i) => { const h = g.hair[i], l = .03 + h[0] * .075; t.scale.set(h[2] ? 1.7 : 1, l, h[2] ? 1.7 : 1); t.position.copy(t.userData.d).multiplyScalar(.17 + l / 2); t.material.color.set(h[1] ? COLORS[h[1]].hex : M.hair) })
    },
    hit(ray) {
      head.getWorldPosition(c); let best = null; const hr = ray.ray.distanceSqToPoint(c) < .19 * .19 ? c.distanceTo(ray.ray.origin) - .17 : 1e9
      SLOTS.forEach((s, i) => { q.copy(tufts[i].userData.d).multiplyScalar(.2); head.localToWorld(q); const d = q.distanceTo(ray.ray.origin); if (ray.ray.distanceSqToPoint(q) < .075 * .075 && d < hr + .1 && (!best || d < best.dist)) best = { slot: i, dist: d } })
      return best || (hr < 1e9 ? { face: true, dist: hr } : null)
    } }
}
function greyStylist(look) {
  const group = new THREE.Group(), inner = new THREE.Group(), head = new THREE.Group(), m = grey(LOOKS[look]?.apron), skin = grey('#d8b090'); group.add(inner); inner.add(pill(.2, .75, m, .75), head); head.position.y = 1.55; head.add(ball(.16, skin), ball(.17, grey('#3a2a22'), 0, .05, .05))
  return { group, head, update(p) { group.position.set(p.x, 0, p.z); group.rotation.y = p.yaw; inner.rotation.x = p.down ? 1.5 : 0; inner.position.y = p.down ? .2 : 0; head.rotation.x = p.pitch * .6 }, hit: () => null, dispose() { group.removeFromParent() } }
}
function greyHands() { const group = new THREE.Group(), h = pill(.03, .16, grey('#c9a184'), 0); h.position.set(.24, -.22, -.45); h.rotation.x = 1.1; group.add(h); return { group, set() { }, use() { }, frame() { } } }
function greyPhoto() {
  const draw = (w, h, t) => { const c = Object.assign(document.createElement('canvas'), { width: w, height: h }), x = c.getContext('2d'); x.fillStyle = '#efe6d2'; x.fillRect(0, 0, w, h); x.fillStyle = '#4a4038'; x.font = '40px sans-serif'; x.textAlign = 'center'; x.fillText(t, w / 2, h / 2); return c }
  return { photo: async (kind, hair, style) => draw(480, 560, style).toDataURL('image/jpeg'), card: style => { const t = new THREE.CanvasTexture(draw(1024, 640, String(style?.id ?? style))); t.colorSpace = THREE.SRGBColorSpace; return t } }
}
// a module that does not exist yet is fine, one that is broken gets named in the console
const part = async (file, name, back) => { try { const m = await import(file); if (typeof m[name] === 'function') return m[name]; throw Error(file + ' has no ' + name) } catch (e) { console.warn('stand-in for ' + name + ': ' + (e?.message || e)); return back } }
export async function loadParts() {
  const [makeGuest, makeStylist, makeHands, makePhoto] = await Promise.all([part('./puppet.js', 'makeGuest', greyGuest), part('./puppet.js', 'makeStylist', greyStylist), part('./hands.js', 'makeHands', greyHands), part('./photo.js', 'makePhoto', greyPhoto)])
  // a broken model must not stop the night either
  const safe = (make, back, what) => (...a) => { try { return make(...a) } catch (e) { console.warn('stand-in for ' + what, e); return back(...a) } }
  return { makeGuest: safe(makeGuest, greyGuest, 'a guest'), makeStylist: safe(makeStylist, greyStylist, 'a stylist'), makeHands: safe(makeHands, greyHands, 'the hands'), makePhoto: safe(makePhoto, greyPhoto, 'the photos') }
}
