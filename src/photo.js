// The polaroid of a finished customer and the wish card. Both are drawn once by the game's own renderer and finished on a 2D canvas.
import * as THREE from 'three'
import { SLOTS, STYLES, COLORS, MONSTERS, GRADES, styleOf } from './data.js'
import { scoreHair } from './sim.js'
import { T, tr, onLang } from './lang.js'
import { makeGuest } from './puppet.js'
import { tuft, puffball, combed, upright, upTurn, rnd } from './hair.js'

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), PI = Math.PI, INK = '#2a2230', PAPER = '#f5edd9', FONT = '"Erica One", Impact, sans-serif'
const canvas = (w, h) => Object.assign(document.createElement('canvas'), { width: w, height: h })
let font; const fontReady = () => font ??= document.fonts.check('20px "Erica One"') && [...document.fonts].some(f => /Erica One/.test(f.family)) ? Promise.resolve() : new FontFace('Erica One', `url(${new URL('../fonts/EricaOne-Regular.ttf', import.meta.url).href})`).load().then(f => document.fonts.add(f)).catch(() => { })
// renders without leaving a trace in the renderer of the game, gives the raw pixels
function snap(R, scene, cam, w, h, type) {
  const rt = new THREE.WebGLRenderTarget(w, h, { type, samples: 4, colorSpace: THREE.NoColorSpace }), was = { rt: R.getRenderTarget(), au: R.autoClear, a: R.getClearAlpha(), c: R.getClearColor(new THREE.Color()), sh: R.shadowMap.enabled, st: R.shadowMap.type, up: R.shadowMap.autoUpdate, need: R.shadowMap.needsUpdate, xr: R.xr.enabled }
  R.autoClear = true; R.xr.enabled = false; R.shadowMap.enabled = true; R.shadowMap.autoUpdate = true; R.setClearColor(0x000000, 0); R.setRenderTarget(rt); R.clear()
  const buf = type === THREE.HalfFloatType ? new Uint16Array(w * h * 4) : new Uint8Array(w * h * 4)
  try { R.render(scene, cam); R.readRenderTargetPixels(rt, 0, 0, w, h, buf) } finally { R.setRenderTarget(was.rt); R.autoClear = was.au; R.setClearColor(was.c, was.a); R.shadowMap.enabled = was.sh; R.shadowMap.autoUpdate = was.up; R.shadowMap.needsUpdate = was.need; R.xr.enabled = was.xr; rt.dispose() }
  return buf
}
// linear light to print: a film curve per channel, as a table over all half floats
let film; const FILM = () => { if (film) return film; film = new Uint8ClampedArray(65536); for (let i = 0; i < 65536; i++) { const v = i & 0x8000 ? 0 : THREE.DataUtils.fromHalfFloat(i), x = Number.isFinite(v) ? v * 1.32 : 9, y = Math.pow(Math.max(0, (x * (1.12 * x + .16)) / (x * (1.02 * x + .78) + .14)), 1 / 2.2); film[i] = y * 255 } return film }

// ---------- hand-made lettering: each letter stands a little crooked, ink is not even ----------
function letters(x, text, cx, cy, size, color, max, seed = 1) {
  x.font = `${size}px ${FONT}`; let gap = size * .012, w = [...text].reduce((s, c) => s + x.measureText(c).width + gap, 0); if (w > max) { size *= max / w; x.font = `${size}px ${FONT}`; gap = size * .012; w = [...text].reduce((s, c) => s + x.measureText(c).width + gap, 0) }
  let at = cx - w / 2; x.textAlign = 'center'; x.textBaseline = 'alphabetic'; x.fillStyle = color
  ;[...text].forEach((c, i) => { const k = x.measureText(c).width, r = rnd(i * 3.1 + seed * 7), q = rnd(i * 5.7 + seed * 3); x.save(); x.translate(at + k / 2, cy + (q - .5) * size * .09); x.rotate((r - .5) * .11); x.globalAlpha = .86 + q * .14; x.fillText(c, 0, 0); x.restore(); at += k + gap }); return size
}
const SAYS = { adores: ['adores', '!', '#2f7d5b'], fine: ['is fine with', '.', '#b9791c'], hates: ['hates', '.', '#c4483a'], strike: ['will sue over', '!', '#8d1f33'] }
const scoreOf = (hair, st) => scoreHair(hair, st.id)

// ---------- the studio for the photo: tiled wall, neon, one hard flash ----------
let wall; const wallTex = () => { if (wall) return wall; const c = canvas(512, 512), x = c.getContext('2d'); x.fillStyle = '#b9b29c'; x.fillRect(0, 0, 512, 512)
  for (let j = 0; j < 8; j++) for (let i = 0; i < 8; i++) { const r = rnd(i * 7 + j * 13); x.fillStyle = `hsl(${40 + r * 6} ${44 + r * 12}% ${83 + r * 6}%)`; const X = i * 64 + 2; x.beginPath(); x.roundRect(X, j * 64 + 2, 60, 60, 6); x.fill(); x.fillStyle = 'rgba(255,255,255,.4)'; x.fillRect(X + 5, j * 64 + 6, 46, 3); x.fillStyle = 'rgba(90,70,50,.10)'; x.fillRect(X + 5, j * 64 + 55, 50, 4) }
  wall = new THREE.CanvasTexture(c); wall.wrapS = wall.wrapT = THREE.RepeatWrapping; wall.colorSpace = THREE.SRGBColorSpace; return wall }

export function makePhoto(renderer, A) {
  const cards = new Map(), again = new Map(), off = onLang(() => again.forEach(f => f()))       // the wish cards on the wall write themselves again in the other language

  async function photo(kind, hair, style, grade) {
    await fontReady(); const st = styleOf(style?.id ?? style); grade ||= st ? GRADES.find(g => scoreOf(hair, st) >= g[0])[1] : 'adores'
    const scene = new THREE.Scene(), g = makeGuest(kind, A), W = 424, H = 412, S = 2; scene.add(g.group)
    const guest = { id: kind.length * 3 + 2, kind, chair: 'B', st: 'sit', x: 0, z: 0, yaw: PI, hair, style, mood: 0, act: 'calm', head: 0, seen: true, left: 60, patience: 100, show: true }
    g.update(guest, { t: 0, frame: 1, state: { players: {}, lights: true }, me: { x: 9, z: 9 } }, 0); g.still(grade)
    const back = new THREE.Mesh(new THREE.PlaneGeometry(6, 4), new THREE.MeshStandardMaterial({ map: wallTex().clone(), roughness: .55 })); back.material.map.repeat.set(5, 3.333); back.material.map.needsUpdate = true; back.position.set(.04, 1.65, -.95); back.receiveShadow = true
    // mint tiles below, a dark green row between, as on the walls of the salon
    const band = (y, h, c, z) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(6, h), new THREE.MeshStandardMaterial({ map: back.material.map, color: c, roughness: .5 })), u = m.geometry.attributes.uv; for (let i = 0; i < 4; i++) u.setY(i, (y + (i < 2 ? h / 2 : -h / 2) - 1.65 + 2) / 4); m.position.set(.04, y, z); m.receiveShadow = true; scene.add(m); return m }, bands = [band(.52, 1.04, '#6fc9ae', -.945), band(1.1, .12, '#1f6b57', -.943)]
    const flash = new THREE.SpotLight('#fff6ea', 46, 0, .66, .6, 2); flash.position.set(.2, 1.92, 2.5); flash.target.position.set(0, 1.4, -.2); flash.castShadow = true; flash.shadow.mapSize.set(1024, 1024); flash.shadow.radius = 2.2; flash.shadow.bias = -.0006; flash.shadow.normalBias = .012; flash.shadow.camera.near = .5; flash.shadow.camera.far = 6
    const neon = new THREE.PointLight('#ff4a5a', 2.2, 0, 2); neon.position.set(-1.25, 2.1, -.45); const cool = new THREE.PointLight('#4fb5a5', 1.5, 0, 2); cool.position.set(1.4, 1.2, -.45)
    scene.add(back, flash, flash.target, neon, cool, new THREE.HemisphereLight('#ffeeda', '#6a5a68', .95))
    // the frame fits the haircut: tall hair moves the camera back
    const reach = Math.max(...g.hair.slots.map(s => s.len ? s.p.y + s.dir.y * .1 * s.len + .04 : 0)), topY = 1.42 + Math.max(.3, reach), low = 1.42 - .46, mid = (topY + low) / 2, tall = (topY - low) * 1.08, cam = new THREE.PerspectiveCamera(24, W / H, .1, 20)
    cam.position.set(.1, mid + .06, tall / 2 / Math.tan(12 * PI / 180) + .1); cam.up.set(.032, 1, 0); cam.lookAt(.0, mid, 0); cam.updateMatrixWorld()
    const px = snap(renderer, scene, cam, W * S, H * S, THREE.HalfFloatType); g.dispose(); back.geometry.dispose(); back.material.map.dispose(); back.material.dispose(); for (const b of bands) { b.geometry.dispose(); b.material.dispose() } flash.shadow.map?.dispose(); flash.dispose()
    // develop: curve, faded blacks, warm lights, grain
    const film = FILM(), im = new ImageData(W * S, H * S), d = im.data, w = W * S, h = H * S
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const i = ((h - 1 - y) * w + x) * 4, o = (y * w + x) * 4, n = (rnd(x * 1.31 + y * 77.7) - .5) * 8, vx = x / w - .5, vy = y / h - .48, v = 1 - Math.max(0, (vx * vx + vy * vy) * 1.5 - .2) * .7; let a = film[px[i]], b = film[px[i + 1]], e = film[px[i + 2]]; const l = a * .3 + b * .59 + e * .11; a = l + (a - l) * 1.22; b = l + (b - l) * 1.22; e = l + (e - l) * 1.22; d[o] = (a * .97 + 9) * v + n; d[o + 1] = (b * .955 + 6) * v + n; d[o + 2] = (e * .9 + 13) * v + n; d[o + 3] = 255 }
    const pic = canvas(w, h); pic.getContext('2d').putImageData(im, 0, 0)
    const c = canvas(480, 560), x = c.getContext('2d'); x.imageSmoothingQuality = 'high'
    x.fillStyle = PAPER; x.fillRect(0, 0, 480, 560); const pg = x.createLinearGradient(0, 0, 480, 560); pg.addColorStop(0, 'rgba(255,255,255,.45)'); pg.addColorStop(.6, 'rgba(255,255,255,0)'); pg.addColorStop(1, 'rgba(120,84,40,.17)'); x.fillStyle = pg; x.fillRect(0, 0, 480, 560)
    for (let i = 0; i < 900; i++) { x.fillStyle = `rgba(${rnd(i) > .5 ? '255,255,255' : '110,80,50'},${.03 + rnd(i * 3) * .05})`; x.fillRect(rnd(i * 1.7) * 480, rnd(i * 2.3) * 560, 1 + rnd(i * 5) * 2, 1) }
    x.strokeStyle = 'rgba(120,90,55,.28)'; x.lineWidth = 2; x.strokeRect(1, 1, 478, 558)
    // the picture sits slightly crooked in its frame
    const tilt = (rnd(kind.length + hair.reduce((s, q, i) => s + q[0] * (i + 1), 0)) > .5 ? 1 : -1) * .0085
    x.save(); x.translate(240, 28 + H / 2); x.rotate(tilt); x.beginPath(); x.roundRect(-W / 2, -H / 2, W, H, 4); x.save(); x.shadowColor = 'rgba(70,45,20,.55)'; x.shadowBlur = 5; x.shadowOffsetY = 1; x.fillStyle = '#15101a'; x.fill(); x.restore(); x.clip(); x.drawImage(pic, -W / 2, -H / 2, W, H)
    const leak = x.createLinearGradient(-W / 2, 0, -W / 2 + 120, 30); leak.addColorStop(0, 'rgba(255,112,70,.22)'); leak.addColorStop(1, 'rgba(255,112,70,0)'); x.globalCompositeOperation = 'screen'; x.fillStyle = leak; x.fillRect(-W / 2, -H / 2, W, H); x.globalCompositeOperation = 'source-over'; x.strokeStyle = 'rgba(20,10,20,.5)'; x.lineWidth = 3; x.stroke(); x.restore()
    // name and verdict read as one sentence: "Frank adores The Fin!"
    const M = MONSTERS[kind], say = SAYS[grade] || SAYS.fine, line = st ? T(`${say[0]} {y}${say[1]}`, { y: st.name }) : tr('lost one hair. Exactly one.')
    x.save(); x.translate(240, 0); x.rotate(-.012); letters(x, tr(M.name), 0, 491, 48, INK, 420, kind.length); letters(x, line, 0, 531, 29, say[2], 420, 5)
    x.strokeStyle = say[2]; x.globalAlpha = .75; x.lineWidth = 3; x.lineCap = 'round'; x.beginPath(); x.moveTo(-86, 543); x.bezierCurveTo(-40, 537, 30, 547, 92, 540); x.stroke(); x.restore()
    return c.toDataURL('image/jpeg', .92)
  }

  // ---------- the wish card ----------
  const toon = (o = {}) => new THREE.ShaderMaterial({ uniforms: { uC: { value: new THREE.Color(1, 1, 1) }, uLine: { value: o.line || 0 } }, side: o.line ? THREE.BackSide : THREE.FrontSide,
    vertexShader: 'uniform float uLine; varying vec3 vN; varying vec3 vC; void main(){ vec4 p=vec4(position,1.); vec3 n=normal; vC=vec3(1.);\n#ifdef USE_INSTANCING\n p=instanceMatrix*p; n=mat3(instanceMatrix)*n;\n#endif\n#ifdef USE_INSTANCING_COLOR\n vC=instanceColor.rgb;\n#endif\n n=normalize(normalMatrix*n); vN=n; vec4 q=modelViewMatrix*p; q.xyz+=n*uLine; gl_Position=projectionMatrix*q; }',
    // the wide middle tone is the exact colour of the dye, one darker step below, one small light on top
    fragmentShader: 'uniform vec3 uC; uniform float uLine; varying vec3 vN; varying vec3 vC; void main(){ vec3 n=normalize(vN); float l=dot(n,normalize(vec3(-.45,.75,.62))); vec3 c=uC*vC; c=l<-.02?c*.74:l>.93?mix(c,vec3(1.),.28):c; gl_FragColor=vec4(uLine>0.?uC:c,1.); }' })
  const raw = hex => { const n = parseInt(hex.slice(1), 16); return new THREE.Color().setRGB((n >> 16) / 255, (n >> 8 & 255) / 255, (n & 255) / 255, THREE.ColorManagement.workingColorSpace) }
  const NATURAL = '#5a4238', SKIN = '#d3cfc6', L = [0, .078, .16, .27], RAD = [0, .048, .052, .055], PUFFS = [0, .78, 1, 1.24], R = .172
  let kit
  function dummy() {
    if (kit) return kit; const g = new THREE.Scene(), skin = toon(), ink = toon({ line: .0052 }), dark = toon(), thin = toon({ line: .0034 }); skin.uniforms.uC.value = raw(SKIN); dark.uniforms.uC.value = raw('#3a3138'); ink.uniforms.uC.value = thin.uniforms.uC.value = raw(INK)
    const put = (geo, m, x = 0, y = 0, z = 0, line = ink) => { const a = new THREE.Mesh(geo, m), b = new THREE.Mesh(geo, line); a.position.set(x, y, z); b.position.copy(a.position); g.add(a, b) }
    put(new THREE.SphereGeometry(R, 40, 28).scale(.96, 1.06, 1), skin); put(new THREE.LatheGeometry([[0, -.272], [.145, -.272], [.14, -.246], [.07, -.226], [.062, -.12], [0, -.12]].map(p => new THREE.Vector2(...p)), 32), skin)
    for (const s of [1, -1]) { put(new THREE.SphereGeometry(.036, 16, 12).scale(.5, 1.1, .8), skin, s * R * .97, -.025, .005); put(new THREE.SphereGeometry(.0165, 16, 12).scale(1, 1.25, .5), dark, s * .058, -.002, R * .945, thin) }
    put(new THREE.SphereGeometry(.024, 16, 12).scale(.85, 1.1, 1.1), skin, 0, -.045, R * .985); put(new THREE.TorusGeometry(.035, .0055, 8, 16, PI * .8).rotateZ(PI * 1.1), dark, 0, -.068, R * .905, thin)
    const geo = [1, 2, 3].map(i => tuft(L[i], RAD[i], i > 1 ? 58 : 40, i > 1 ? 75 : 60, 14)), pf = puffball(.066), sets = [...geo, pf, tuft(.285, .055, 14, 14, 14)].map(q => { const m = toon(), a = new THREE.InstancedMesh(q, m, 18), b = new THREE.InstancedMesh(q, ink, 18); b.instanceMatrix = a.instanceMatrix; a.setColorAt(0, new THREE.Color()); a.frustumCulled = b.frustumCulled = false; g.add(a, b); return { a, b } })
    return kit = { scene: g, sets }
  }
  function heads(st) {
    const { scene, sets } = dummy(), M = new THREE.Matrix4(), n = [0, 0, 0, 0, 0]
    SLOTS.forEach((s, i) => { const len = st.len[i]; if (!len) return; const p = st.puff[i], up = upright(i, len, p, st.len[4]), k = p ? 3 : up ? 4 : len - 1, d = V(...s.dir).normalize(), z = p ? PUFFS[len] : 1; M.compose(d.clone().multiplyScalar(R * .97), up ? upTurn(combed(i)) : combed(i), V(z, z, z)); sets[k].a.setMatrixAt(n[k], M); sets[k].a.setColorAt(n[k]++, raw(st.col[i] ? COLORS[st.col[i]].hex : NATURAL)) })
    sets.forEach(({ a, b }, i) => { a.count = b.count = n[i]; a.visible = b.visible = n[i] > 0; a.instanceMatrix.needsUpdate = a.instanceColor.needsUpdate = true })
    const W = 1000, H = 1120, out = []; for (const back of [0, 1]) { const w = .356, h = w * H / W, cam = new THREE.OrthographicCamera(-w, w, h, -h, .1, 5); cam.position.set(0, .567, back ? -2 : 2); cam.lookAt(0, .087, 0); cam.updateMatrixWorld(); const px = snap(renderer, scene, cam, W, H, THREE.UnsignedByteType), c = canvas(W, H), im = new ImageData(W, H); for (let y = 0; y < H; y++) im.data.set(px.subarray((H - 1 - y) * W * 4, (H - y) * W * 4), y * W * 4); c.getContext('2d').putImageData(im, 0, 0); out.push(c) } return out
  }
  function card(style, { slot = null } = {}) {
    const st = typeof style === 'object' && style ? style : styleOf(style), one = !st && slot != null, key = st ? st.id : 'one' + slot; if (cards.has(key)) return cards.get(key)
    const c = canvas(1024, 640), x = c.getContext('2d'), tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 8; tex.generateMipmaps = true; cards.set(key, tex)
    const paint = () => { x.fillStyle = '#f7efdc'; x.fillRect(0, 0, 1024, 640); x.fillStyle = '#ecdfc2'; x.fillRect(512, 0, 512, 640); x.strokeStyle = '#8d2f36'; x.lineWidth = 10; x.strokeRect(13, 13, 998, 614); x.lineWidth = 4; x.setLineDash([14, 12]); x.beginPath(); x.moveTo(512, 34); x.lineTo(512, 606); x.stroke(); x.setLineDash([])
      if (one) oneHair(x, slot); else { const [f, b] = heads(st || STYLES[0]); x.imageSmoothingQuality = 'high'; for (const [i, p] of [f, b].entries()) { x.save(); x.beginPath(); x.rect(i * 512 + (i ? 6 : 22), 22, 484, 596); x.clip(); x.drawImage(p, 10 + i * 506, 10, 498, 558); x.restore() } }
      letters(x, tr('FRONT'), 262, 608, 38, INK, 300, 2); letters(x, tr(one ? 'ONE HAIR' : 'BACK'), 762, 608, 38, INK, 300, 4)
      // his own left and right, as the crosshair names them
      if (!one) { x.font = `30px ${FONT}`; x.textAlign = 'center'; for (const [t, X] of [['R', 62], ['L', 462], ['L', 562], ['R', 962]]) { x.fillStyle = '#8d2f36'; x.beginPath(); x.arc(X, 590, 23, 0, 7); x.fill(); x.fillStyle = PAPER; x.fillText(t, X, 601) } } tex.needsUpdate = true }
    again.set(key, paint); paint(); fontReady().then(paint); return tex
  }
  // Mister D.: three hairs, one of them between the blades
  function oneHair(x, slot) {
    for (const [ox, k] of [[262, 1], [762, 2.1]]) { x.save(); x.translate(ox, k > 2 ? 610 : 400); x.scale(k, k); x.beginPath(); x.rect(-244 / k, -588 / k, 484 / k, 596 / k); if (k > 2) x.clip(); x.lineWidth = 7 / Math.sqrt(k); x.strokeStyle = INK; x.fillStyle = '#efe6d0'; x.beginPath(); x.ellipse(0, 0, 118, 122, 0, 0, 7); x.fill(); x.stroke(); if (k < 2) { x.fillStyle = INK; for (const s of [-1, 1]) { x.beginPath(); x.ellipse(s * 44, 14, 27, 31, 0, 0, 7); x.fill() } x.beginPath(); x.moveTo(0, 48); x.lineTo(-11, 72); x.lineTo(11, 72); x.fill(); x.beginPath(); x.moveTo(-40, 96); x.lineTo(40, 96); x.stroke() }
      // front view: his own left (slot 3) is on the right side
      for (const [s, X] of [[3, 62], [4, 0], [5, -62]]) { const hot = s === slot; x.strokeStyle = hot ? '#c8372f' : INK; x.lineWidth = (hot ? 15 : 8) / Math.sqrt(k); x.lineCap = 'round'; x.beginPath(); x.moveTo(X, X ? -102 : -121); x.bezierCurveTo(X * 1.2, -150, X * 1.25 + 14, -180, X * 1.4 - 6, -218); x.stroke(); if (hot) { x.lineWidth = 7 / Math.sqrt(k); x.strokeStyle = '#c8372f'; const y = -160, cx = X * 1.22 + 6; x.save(); x.translate(cx, y); for (const m of [-1, 1]) { x.beginPath(); x.moveTo(-22, m * 9); x.lineTo(26, -m * 12); x.stroke(); x.beginPath(); x.arc(-31, m * 13, 9, 0, 7); x.stroke() } x.restore() } } x.restore() }
  }
  return { photo, card, dispose() { off(); for (const t of cards.values()) t.dispose(); cards.clear(); again.clear(); if (kit) { kit.scene.traverse(o => { o.geometry?.dispose(); o.material?.dispose() }); kit = null } } }
}
