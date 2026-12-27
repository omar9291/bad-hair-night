// Everything the player sees. world.js is the room, puppet.js the figures, player.js the own legs, mirror.js the one mirror, post.js the film look.
import * as THREE from 'three'
import { CHAIRS, MIRROR, PLACES, SOLID, TOOLS, SLOTS, COLORS, MAXLEN, MONSTERS, LOOKS, USE, EYE, SEAT_HEAD, PUPPET_FPS, NIGHTS, STYLES, KINDS } from './data.js'
import { loadAssets, loadParts } from './assets.js'
import { makeWorld, room } from './world.js'
import { makePlayer, mirrorX } from './player.js'
import { makeMirror, GLASS_Z } from './mirror.js'
import { makePost } from './post.js'
import { makeAuto, STEPS } from './autoq.js'
import { makeBits } from './bits.js'
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), clamp = (v, a, b) => v < a ? a : v > b ? b : v, UP = V(0, 1, 0), NONE = { type: 'none', id: null, slot: null, via: 'eye', text: '', point: null, dist: 0 }
const VERB = { scissors: 'Cut', tonic: 'Grow', dye: 'Colour', dryer: 'Puff up' }, FIXED = { low: [1, .65, 0], mid: [1, 1, 1], high: [2, 1, 2] }, H = 3
// heights of the furniture in SOLID from the shelf on, for what the crosshair can reach
const LOW = SOLID.map((b, i) => [b, i < 7 ? H : i === 7 ? .9 : i < 11 ? .5 : i === 11 ? .84 : i === 12 ? 1.02 : i === 13 ? .5 : 1.9])

export async function makeView(canvas, { onProgress = () => { } } = {}) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance', stencil: false }); renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap; renderer.toneMapping = THREE.NoToneMapping; renderer.info.autoReset = false
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(60, 16 / 9, .03, 45); scene.background = new THREE.Color('#05070c'); camera.rotation.order = 'YXZ'; scene.add(camera)
  const [A, parts] = await Promise.all([loadAssets(k => onProgress(k * .8)), loadParts()]); await A.wake?.(A.m.frank, A.m.medusa, A.m.nana); const world = await makeWorld(renderer, scene, A); onProgress(.9)
  canvas.addEventListener('webglcontextlost', () => A.lost?.()); canvas.addEventListener('webglcontextrestored', () => A.back?.())
  const mirror = makeMirror(renderer), post = makePost(renderer), P = makePlayer(), hands = parts.makeHands(camera, A), photo = parts.makePhoto(renderer, A), auto = makeAuto(devicePixelRatio > 1 ? 2 : 0); scene.add(mirror.glass); if (!hands.group.parent) camera.add(hands.group); world.setCard((style, g) => photo.card(style, { slot: g?.kind === 'death' ? g.slot : null }))
  // all wish cards get painted while loading, one of them costs 40 ms and would be a stutter in the middle of a night
  try { const list = [...STYLES.map(s => [s.id]), ...(MONSTERS.death.slots || []).map(slot => [null, { slot }])]; for (const [i, a] of list.entries()) { const x = photo.card(...a); if (i % 4 === 0) { onProgress(.9 + .08 * i / list.length); await new Promise(r => setTimeout(r)) } else await 0; if (x?.isTexture) renderer.initTexture(x) } } catch (e) { console.warn('cards', e) }
  const bits = makeBits(scene, A)
  const view = { me: P.me, aim: NONE, scene, camera, renderer, world, mirror, post, stats: { ms: 0, step: 0, scale: 1 }, A }
  let dazzle = true, mode = 'title', S = null, my = null, t = 0, frameNo = -1, inp = { move: [0, 0], look: [0, 0], run: false }, fov = 78, quality = 'auto', step = STEPS[0], last = 0, exp = 1, usedAt = -9, shake = 0, grey = 0, lid = 0, warp = 0, flash = 0, titleAt = 0, ownLook = -1, own = null
  const guests = new Map(), friends = new Map(), cut = new Set(), pings = [], ctx = { t: 0, state: null, me: P.me, camera, frame: 0 }

  // ---------- tools on the rack ----------
  const { toolModel } = await import('./hands.js').catch(() => ({})), rack = Object.keys(TOOLS).map((id, i) => { const g = new THREE.Group(), x = -.45 + i * .3; let m = null; try { m = toolModel?.(id, A) } catch (e) { console.warn('tool ' + id, e) } if (!m) { m = new THREE.Mesh(new THREE.BoxGeometry(.06, .06, .16), new THREE.MeshStandardMaterial({ color: '#888' })) } g.add(m); const b = new THREE.Box3().setFromObject(m), s = b.getSize(V()), c = b.getCenter(V()); m.position.sub(c); g.rotation.set(id === 'scissors' ? 0 : -.25, .5 + i * .22, 0); g.position.set(x, .87 + s.y / 2, 1.55); g.userData = { id, y: .87 + s.y / 2 }; g.traverse(o => { if (o.isMesh) o.castShadow = o.receiveShadow = true }); scene.add(g); return g })

  // ---------- friends: name over the head, marks in the room ----------
  const sprite = (w, h, draw, size) => { const c = Object.assign(document.createElement('canvas'), { width: w, height: h }); draw(c.getContext('2d'), w, h); const x = new THREE.CanvasTexture(c); x.colorSpace = THREE.SRGBColorSpace; const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: x, transparent: true, depthWrite: false, toneMapped: false })); s.scale.set(size * w / h, size, 1); return s }
  const tag = (name, look) => sprite(512, 96, (x, w, h) => { x.font = '700 62px "Work Sans"'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.lineJoin = 'round'; x.lineWidth = 12; x.strokeStyle = 'rgba(20,14,16,.85)'; x.strokeText(name, w / 2, h / 2 + 4, w - 30); x.fillStyle = LOOKS[look]?.apron ? '#f3e8d2' : '#fff'; x.fillText(name, w / 2, h / 2 + 4, w - 30) }, .1)
  const kill = o => { o.traverse(q => { q.material?.map?.dispose(); q.material?.dispose?.() }); o.removeFromParent() }
  const pingMark = look => sprite(128, 128, x => { x.strokeStyle = '#f3e8d2'; x.lineWidth = 18; x.beginPath(); x.arc(64, 64, 44, 0, 7); x.stroke(); x.strokeStyle = LOOKS[look]?.apron || '#ff5f42'; x.lineWidth = 9; x.stroke(); x.fillStyle = LOOKS[look]?.apron || '#ff5f42'; x.beginPath(); x.arc(64, 64, 13, 0, 7); x.fill() }, .22)

  // ---------- state in, figures up to date ----------
  const drop = (map, k, end) => { const o = map.get(k); map.delete(k); try { end(o) } catch (e) { console.warn(e) } }
  // one broken figure must not stop the whole picture
  const told = new Set(), safe = (what, f) => { try { f() } catch (e) { if (!told.has(what)) { told.add(what); console.warn(what, e) } } }
  function people(state, dt) {
    for (const g of state.guests || []) { let o = guests.get(g.id); if (!o || o.kind !== g.kind) { if (o) drop(guests, g.id, q => q.p.dispose()); A.wake?.(A.m[g.kind]); o = { kind: g.kind, p: parts.makeGuest(g.kind, A), marked: -1 }; scene.add(o.p.group); guests.set(g.id, o) } o.g = g; o.seen = true; o.p.group.userData.dark = !state.lights; safe(g.kind, () => o.p.update(g, ctx, dt)) }
    for (const [k, o] of guests) { if (!o.seen) drop(guests, k, q => q.p.dispose()); else o.seen = false }
    for (const id in state.players) { const p = state.players[id]; if (id === my) continue; let o = friends.get(id); if (!o || o.look !== p.look || o.name !== p.name) { if (o) drop(friends, id, q => { q.s.dispose(); kill(q.tag) }); A.wake?.(A.stylist[p.look]); o = { look: p.look, name: p.name, s: parts.makeStylist(p.look, A), tag: tag(p.name || 'Stylist', p.look) }; scene.add(o.s.group, o.tag); friends.set(id, o) } o.p = p; o.seen = true; safe('friend', () => o.s.update(p, ctx, dt)); const far = clamp(Math.hypot(p.x - camera.position.x, p.z - camera.position.z) / 2.2, 1, 3.2); o.tag.scale.set(.5333 * far, .1 * far, 1); o.tag.position.set(p.x, (p.down ? .75 : 1.9) + .05 * far, p.z) }     // names stay readable across the room
    for (const [k, o] of friends) { if (!o.seen) drop(friends, k, q => { q.s.dispose(); kill(q.tag) }); else o.seen = false }
    const mine = state.players?.[my]; if (mine) { if (ownLook !== mine.look) { own?.dispose(); A.wake?.(A.stylist[mine.look]); own = parts.makeStylist(mine.look, A); own.group.visible = false; scene.add(own.group); ownLook = mine.look } own.update({ ...mine, x: P.me.x, z: P.me.z, yaw: P.me.yaw, pitch: P.me.pitch }, ctx, dt); own.group.visible = false }
  }
  const clear = () => { for (const k of [...guests.keys()]) drop(guests, k, q => q.p.dispose()); for (const k of [...friends.keys()]) drop(friends, k, q => { q.s.dispose(); kill(q.tag) }); for (const p of pings.splice(0)) kill(p.s); bits.clear(); own?.dispose(); own = null; ownLook = -1 }
  // shaders and pictures of tonight's customers are ready before the first one walks in, so nothing stutters at the door
  let warmed = null
  function warm(kinds) {
    // The stand-ins leave the room at once but stay alive until the next warm-up: with them go their shaders, and a shader thrown away before the chip has finished it helps nobody and fills the log with errors
    const hold = [], old = warmed; let ready = null; try { for (const k of new Set(kinds)) { const p = parts.makeGuest(k, A); p.group.position.set(0, 0, 0); p.group.visible = true; scene.add(p.group); hold.push(p) }
      // your own figure shows only in the mirror, its shader is built here too and not at the first look
      const me = parts.makeStylist(0, A); me.group.visible = true; scene.add(me.group); hold.push(me); renderer.setRenderTarget(post.target); ready = renderer.compileAsync(scene, camera) } catch (e) { console.warn('warm up', e) } renderer.setRenderTarget(null); for (const p of hold) p.group.removeFromParent()
    warmed = { hold, ready }; if (old) Promise.all([old.ready, ready]).catch(() => { }).then(() => { for (const p of old.hold) p.dispose() })
    // the pictures go to the graphics chip one after the other, each in a frame of its own
    return (async () => { for (const m of [...new Set(kinds)].map(k => A.m[k]).concat(Object.values(S?.players || {}).map(p => A.stylist[p.look]))) for (const x of await A.wake?.(m) || []) { renderer.initTexture(x); await new Promise(r => setTimeout(r, 12)) } })().catch(e => console.warn('warm up', e)) }

  view.start = (state, id) => { clear(); S = state; my = String(id); mode = 'play'; const p = state.players?.[my]; P.place(p?.x ?? PLACES.spawn.x, p?.z ?? PLACES.spawn.z, p?.yaw || 0); hands.group.visible = true; grey = lid = warp = flash = shake = 0; exp = 1
    const tonight = typeof state.night === 'number' ? [...NIGHTS[state.night].list.map(q => q[1]), NIGHTS[state.night].last].filter(Boolean) : KINDS, stay = new Set([...tonight, ...(state.guests || []).map(g => g.kind), 'frank', 'medusa', 'nana']); A.sleep?.(...KINDS.filter(k => !stay.has(k)).map(k => A.m[k])); warm(tonight) }
  view.stop = () => { if (mode === 'play') { clear(); S = null; my = null } mode = 'title'; view.aim = NONE; hands.group.visible = false }
  view.title = at => { if (mode === 'play') view.stop(); mode = 'title'; if (at || !demo) titleAt = t - (+at || 0);     // from the title to the room screen the camera goes on without a jump
    S = null; hands.group.visible = false; view.aim = NONE }
  view.sync = (state, id) => { if (!state || mode !== 'play') return; S = state; my = String(id) }
  view.input = i => { inp.move[0] = i?.move?.[0] || 0; inp.move[1] = i?.move?.[1] || 0; inp.look[0] += i?.look?.[0] || 0; inp.look[1] += i?.look?.[1] || 0; inp.run = !!i?.run; inp.pad = !!i?.pad; inp.touch = !!i?.touch }     // move: right and forward, look: right and down in radians
  view.used = ok => { usedAt = t; hands.use(undefined, ok !== false) }
  view.event = (e, state) => {
    world.event(e); try { bits.event(e, state, my) } catch (x) { console.warn('bits', x) } for (const o of guests.values()) try { o.p.burst(e) } catch (x) { console.warn(x) }
    const mine = e.by === my || e.p === my, near = q => q ? Math.hypot(q.x - P.me.x, q.z - P.me.z) : 9
    if (['cut', 'color', 'puff', 'grow'].includes(e.e) && e.by === my && t - usedAt > .5) hands.use(e.tool, true); else if (e.e === 'down') { shake = Math.max(shake, mine ? 1 : clamp(1 - near(state?.players?.[e.p]) / 6, 0, .5)); if (mine) lid = 1.05 } else if (e.e === 'slip' && mine) shake = .7
    else if (e.e === 'scream') { warp = Math.max(warp, clamp(1.35 - near(state?.guests?.find(g => g.id === e.g)) / 7, .25, 1)); shake = Math.max(shake, .8) } else if (e.e === 'finish') flash = Math.max(flash, dazzle ? .55 : .08); else if (e.e === 'mirror') shake = Math.max(shake, .12); else if (e.e === 'loose' || e.e === 'strike') shake = Math.max(shake, .3)
    else if (e.e === 'ping') { const s = pingMark(state?.players?.[e.p]?.look); s.position.set(e.x, e.y, e.z); s.material.depthTest = false; s.renderOrder = 9; scene.add(s); pings.push({ s, t: 0 }); if (pings.length > 6) kill(pings.shift().s) } }

  // ---------- what the crosshair points at ----------
  const ray = new THREE.Raycaster(), O = V(), D = V(), RX = V(), RY = V(), Q = V(), hit = { t: 0 }
  function box(o, d, x0, y0, z0, x1, y1, z1) { let a = 0, b = 1e9; for (const [p, v, l, h] of [[o.x, d.x, x0, x1], [o.y, d.y, y0, y1], [o.z, d.z, z0, z1]]) { if (Math.abs(v) < 1e-9) { if (p < l || p > h) return Infinity; continue } const m = (l - p) / v, n = (h - p) / v; a = Math.max(a, Math.min(m, n)); b = Math.min(b, Math.max(m, n)) } return a <= b ? a : Infinity }
  // how far the look goes before floor, ceiling, wall or furniture stops it
  function reach(o, d, skipSeats) { let b = Infinity; if (d.y < 0) b = -o.y / d.y; else if (d.y > 0) b = (H - o.y) / d.y; LOW.forEach(([s, h], i) => { if (skipSeats && i > 7 && i < 11) return; const k = box(o, d, s[0], 0, s[1], s[2], h, s[3]); if (k > 1e-4 && k < b) b = k }); return b }
  const flat = p => Math.hypot(p.x - P.me.x, p.z - P.me.z)
  function hairAt(o, d, max, via) { let best = null; ray.ray.origin.copy(o); ray.ray.direction.copy(d); ray.far = max; for (const [id, q] of guests) { if (via === 'mirror' && (q.kind === 'count' || q.kind === 'nana')) continue; if (q.g.st === 'out' || (q.kind === 'nana' && S.lights)) continue; const h = q.p.hit(ray); if (h && h.dist < max && (!best || h.dist < best.dist)) best = { ...h, id, q } } return best }
  const name = g => MONSTERS[g.kind]?.name || 'the customer', order = MIRROR.order
  // work that would do nothing gets named before the click, in the words of the rules in sim.js
  const spent = (tool, c, dye) => !c ? '' : tool === 'tonic' ? c[0] >= MAXLEN ? 'Full length' : '' : !c[0] ? 'No hair left' : tool === 'scissors' && c[3] ? 'Wet, dry it first' : tool === 'dye' && c[1] === dye ? `Already ${COLORS[dye]?.name}` : ''
  // one look along a ray. Returns the thing it means, or the bare point where it ends
  function look(o, d) {
    const max = reach(o, d, true), tool = S.players[my]?.tool || 'scissors'; let best = { ...NONE, dist: max }; const put = (dist, a) => { if (dist < best.dist && dist < max + .12) best = { ...NONE, ...a, dist } }
    const h = hairAt(o, d, max, 'eye'); if (h) best = { ...NONE, dist: h.dist, h }
    // the mirror: hair in the glass counts as hair, everything else on it is the mirror itself
    if (d.z < -1e-4) { const k = (GLASS_Z - o.z) / d.z; if (k > 0 && k < best.dist) { const x = o.x + d.x * k - world.mirrorX, y = o.y + d.y * k; if (Math.abs(x) < MIRROR.w / 2 + .12 && y > .05 && y < MIRROR.y + MIRROR.h / 2 + .13) { best = { ...NONE, type: 'mirror', dist: k, side: x < 0 ? -1 : 1 }; if (Math.abs(x) < MIRROR.w / 2 && Math.abs(y - MIRROR.y) < MIRROR.h / 2) { Q.copy(o).addScaledVector(d, k); const e = V(d.x, d.y, -d.z), g = hairAt(Q, e, reach(Q, e, true), 'mirror'); if (g) best = { ...best, h: g, via: 'mirror', glass: true, dist: k + g.dist } } } } }
    if (best.h) { const { h: q, via } = best, g = q.q.g, far = flat(g), hold = tool in TOOLS ? TOOLS[tool].reach : USE; best = { ...best, h: null, near: q }
      if (g.st === 'loose') Object.assign(best, far <= USE && via === 'eye' ? { type: 'guest', id: g.id, text: `Send ${name(g)} back to her chair` } : {})
      else if (g.st === 'sit' && q.slot >= 0 && far <= hold) { const c = g.hair?.[q.slot], s = SLOTS[q.slot].name, dye = S.players[my].dye, act = (g.kind !== 'death' && spent(tool, c, dye)) || (tool === 'dye' ? 'Paint ' + (COLORS[dye]?.name || '') : tool === 'dryer' ? (c?.[3] ? 'Dry' : c?.[2] ? 'Flatten' : 'Puff up') : VERB[tool] || 'Cut'); Object.assign(best, { type: 'hair', id: g.id, slot: q.slot, text: act + (via === 'mirror' ? ' in the mirror: ' : ': ') + s }) }
      else if (g.st === 'sit' && far <= USE) Object.assign(best, via === 'mirror' ? { type: 'mirror', via: 'eye' } : { type: 'guest', id: g.id, text: g.kind === 'death' && !(g.score >= 1) ? 'Mister D. waits for one cut' : 'Hold: finish ' + name(g) }); else if (via === 'mirror') Object.assign(best, { type: 'mirror', via: 'eye' }) }
    if (best.type === 'mirror') { const dx = Math.max(0, Math.abs(P.me.x - world.mirrorX) - MIRROR.w / 2), i = order.indexOf(S.mirror.at); if (Math.hypot(dx, P.me.z - MIRROR.z) > USE) best = { ...NONE, dist: best.dist, near: best.near, glass: best.glass }; else { best.left = i > 0; best.right = i < order.length - 1; best.text = S.mirror.k < 1 ? 'The mirror is rolling' : best.left && best.right ? 'Push the mirror left or right' : best.right ? 'Push the mirror right' : 'Push the mirror left' } }
    const at = (p, y, r, a, lim = USE) => { if (flat(p) <= lim) { const k = box(o, d, p.x - r[0], y - r[1], p.z - r[2], p.x + r[0], y + r[1], p.z + r[2]); if (k < Infinity) put(k, a()) } }
    for (const q of rack) at({ x: q.position.x, z: 1.55 }, .97, [.14, .15, .17], () => ({ type: 'tool', id: q.userData.id, text: (tool === q.userData.id ? 'You hold: ' : 'Take: ') + TOOLS[q.userData.id].name }), USE + .2)
    const w = world.window; at({ x: -4.95, z: PLACES.blinds.z }, (w.y0 + w.y1) / 2, [.16, (w.y1 - w.y0) / 2 + .1, (w.z1 - w.z0) / 2 + .1], () => ({ type: 'blinds', text: S.blinds > .5 ? 'Close the blinds' : 'Open the blinds' })); at(PLACES.lights, 1.25, [.12, .2, .18], () => ({ type: 'lights', text: S.lights ? 'Lights off' : 'Lights on' })); at(PLACES.bell, 1.12, [.14, .12, .14], () => ({ type: 'bell', text: 'Ring the bell' })); at(PLACES.poster, 1.55, [.4, .55, .12], () => ({ type: 'poster', text: 'Read the house rules' }), 2.6)
    for (const c of [...world.cards, ...world.cards2]) if (c.visible) at(c.position, c.position.y, [.12, c.userData.card.geometry.parameters.height / 2 + .1, c.userData.card.geometry.parameters.width / 2], () => { const g = S.guests.find(g => g.chair === c.userData.chair && g.st !== 'out'); return { type: 'card', id: g?.id ?? null, text: `Wish of ${g ? name(g) : ''}, chair ${c.userData.chair}` } }, 4.2)
    for (const [id, f] of friends) if (f.p.down) at(f.p, .28, [.55, .32, .55], () => ({ type: 'friend', id, text: `Hold: help ${f.name} up` }), USE)
    if (d.y < 0) { const k = -o.y / d.y; for (const p of S.puddles || []) if (Math.hypot(o.x + d.x * k - p.x, o.z + d.z * k - p.z) < (p.r || .4) && flat(p) <= TOOLS.dryer.reach) put(k - .01, { type: 'puddle', id: p.id, text: tool === 'dryer' ? 'Dry the puddle' : 'Wet floor. The dryer helps' }) }
    return best
  }
  // at = [x, y] of a finger on the picture, -1 to 1. Without it the middle, that is the crosshair
  function aim(at) {
    if (!S || S.players[my]?.down || S.players[my]?.slip > 0) return NONE
    camera.getWorldPosition(O); if (at) D.set(at[0], at[1], .5).unproject(camera).sub(O).normalize(); else camera.getWorldDirection(D); let a = look(O, D); const point = O.clone().addScaledVector(D, Math.min(a.dist, 12)); if (a.glass && point.z < GLASS_Z) point.z = 2 * GLASS_Z - point.z     // seen in the glass: a shout marks the head itself, not a spot behind the wall
    // a small cone helps thumbs and shaky hands: two rings of rays, only for hair and only near somebody
    if (a.type !== 'hair' && (a.type === 'none' || a.type === 'guest' || a.type === 'mirror') && [...guests.values()].some(q => flat(q.g) < 2.2)) { RX.set(1, 0, 0).applyQuaternion(camera.quaternion); RY.set(0, 1, 0).applyQuaternion(camera.quaternion); out: for (const r of [.017, .035]) for (let i = 0; i < 6; i++) { const w = i / 6 * 6.283 + r * 30, b = look(O, V().copy(D).addScaledVector(RX, Math.cos(w) * r).addScaledVector(RY, Math.sin(w) * r).normalize()); if (b.type === 'hair') { a = b; break out } } }
    a.point = { x: point.x, y: point.y, z: point.z }; delete a.near; delete a.h; delete a.glass; return a
  }
  view.point = () => view.aim?.point || null
  view.at = (x, y) => { const r = canvas.getBoundingClientRect(); return aim([(x - r.left) / r.width * 2 - 1, 1 - (y - r.top) / r.height * 2]) }

  // ---------- title: a slow camera through the salon at night, with three guests ----------
  let demo = null; const wish = (id, k = 0) => { const s = STYLES.find(q => q.id === id); return SLOTS.map((_, i) => [s.len[i], s.col[i], s.puff[i], k]) }
  function titleState(dt) {
    demo ??= { night: 0, phase: 'open', clock: .32, lights: true, blinds: 0, mirror: { at: 'B', from: 'B', k: 1 }, noise: 0, puddles: [], players: {}, guests: [['frank', 'A', 'mohawk', 0], ['medusa', 'B', 'pineapple', .35], ['nana', 'C', 'cloud', 0]].map(([kind, chair, style, mood], id) => ({ id: 900 + id, kind, chair, st: 'sit', ...CHAIRS[chair], yaw: 0, t: 0, patience: 100, left: 90, hair: wish(style), style, mood, act: 'calm', head: 0, seen: true, score: 1 })) }
    const c = (t - titleAt) % 34; demo.lights = !(c > 21 && c < 29); demo.clock = (.32 + (t - titleAt) / 3000) % 1; demo.guests[1].head = Math.sin(t * .23) * .22; demo.guests[0].act = c > 13 && c < 14.2 ? 'cue' : c > 14.2 && c < 16 ? 'live' : 'calm'; demo.blinds = clamp(demo.blinds + (c > 23 && c < 28.5 ? dt * 3 : -dt * 3), 0, 1); return demo }

  // ---------- picture size ----------
  let W = 0, HH = 0; function size() { const w = Math.max(2, canvas.clientWidth || innerWidth), h = Math.max(2, canvas.clientHeight || innerHeight), s = quality === 'auto' ? STEPS[auto.i] : FIXED[quality] || FIXED.mid, pr = Math.min(devicePixelRatio || 1, s[0]) * s[1]; step = s; if (w === W && h === HH && pr === renderer.getPixelRatio() && post.target) return; W = w; HH = h; renderer.setPixelRatio(pr); renderer.setSize(w, h, false); post.resize(s[2] && pr < 1.2 ? 4 : 2); mirror.setQuality(s[2], pr); world.setQuality(s[2]); world.dust.material.uniforms.uPx.value = h * pr / 700; lens(); view.stats.step = quality === 'auto' ? auto.i : -1; view.stats.scale = pr }
  // the number of the settings means the width of a 4:3 picture, wider screens show more at the sides
  function lens() { camera.aspect = W / HH; const f = mode === 'title' ? 52 : fov; camera.fov = 2 * Math.atan(Math.tan(f * Math.PI / 360) * .75) * 180 / Math.PI; camera.updateProjectionMatrix() }
  // every change in the settings comes through here, so the same quality again must not cost anything
  view.resize = () => size(); view.setQuality = q => { q = typeof q === 'number' ? ['low', 'mid', 'high'][q] || 'auto' : q in FIXED ? q : 'auto'; if (q === quality) return; quality = q; A.detail?.(q); auto.reset(auto.i); W = 0; size() }; view.setSigns = on => { world.showSigns = on !== false }; view.setFlash = on => { dazzle = on !== false }; view.setSens = v => { P.sens = clamp(+v || 1, .05, 10) }; view.setFov = v => { fov = clamp(+v || 78, 50, 110); if (W) lens() }; view.setBob = v => { P.bob = v ? 1 : 0 }
  addEventListener('resize', size)

  // ---------- one picture ----------
  view.frame = dt => {
    const now = performance.now(), real = last ? (now - last) / 1000 : 0; last = now; dt = clamp(dt || 0, 0, .1); t += dt; const n = Math.floor(t * PUPPET_FPS), beat = n !== frameNo; frameNo = n; if (quality === 'auto' && auto.frame(real)) size(); if (!post.target) size()
    const play = mode === 'play' && S, st = play ? S : titleState(dt), mine = play ? S.players?.[my] : null; ctx.t = t; ctx.state = st; ctx.frame = n; ctx.k = t * PUPPET_FPS - n; ctx.me = P.me
    if (play) { P.drag = view.aim.type !== 'hair' ? 1 : inp.pad ? .55 : inp.touch ? .7 : 1; P.step(dt, inp, S, mine); hands.set(mine?.tool, mine?.dye); hands.frame(dt, { lamp: world.lamp, moving: P.speed > .5, running: P.me.run, down: !!mine?.down || mine?.slip > 0, read: view.aim.type === 'card' || view.aim.type === 'poster' }) } inp.look[0] = inp.look[1] = 0
    people(st, dt); if (beat) bits.step(play ? S.tips : 0); bits.show(ctx.k)
    // soft dark spots under everybody
    const blobs = []; for (const o of guests.values()) if (blobs.length < 5 && o.p.group.visible) blobs.push([o.g.x, o.g.st === 'sit' ? .5 : .35, o.g.z, .4]); for (const f of friends.values()) if (blobs.length < 9) blobs.push([f.p.x, .3, f.p.z, .32]); if (play) blobs.push([P.me.x, .25, P.me.z, .26]); blobs.push([world.mirrorX ?? MIRROR.spots.P, .22, MIRROR.z, .34], [0, .3, 1.55, .5]); world.update(dt, st, blobs, beat); mirror.glass.position.x = world.mirrorX; mirror.U.uShake.value = world.rolling ? .5 + .25 * Math.sin(t * 5) : 0; mirror.U.uLamp.value = world.lamp
    for (const q of rack) { const on = play && view.aim.type === 'tool' && view.aim.id === q.userData.id; q.visible = !play || mine?.tool !== q.userData.id; if (beat) q.position.y += ((on ? .035 : 0) + q.userData.y - q.position.y) * .6 } for (let i = pings.length; i--;) { const p = pings[i]; p.t += dt; const b = Math.floor(p.t * 12) / 12; p.s.scale.setScalar((.2 + .06 * Math.sin(b * 9)) * clamp(p.s.position.distanceTo(camera.position) / 3, .8, 2.4)); p.s.material.opacity = clamp((3 - p.t) * 2, 0, 1); if (p.t > 3) { kill(p.s); pings.splice(i, 1) } }
    // the eye
    if (play) { const m = P.me, c = Math.cos(m.yaw), s = Math.sin(m.yaw), sh = P.bob && dazzle ? shake * shake : 0, r = k => (Math.sin(t * 61 + k * 9) + Math.sin(t * 43 + k * 5)) * .5 * sh; camera.position.set(m.x + P.dx + c * P.sway, P.eye + r(1) * .03, m.z + P.dz - s * P.sway); camera.rotation.set(m.pitch * clamp(1 - P.tilt, 0, 1) + P.tilt + r(2) * .03, m.yaw + P.peek + r(3) * .02, P.roll + r(4) * .03) }
    else { const c = (t - titleAt), a = Math.sin(c * .055 - .4), b = Math.sin(c * .037); camera.position.set(1.55 + a * .75, 1.62 + b * .12, 1.55 - .35 * Math.cos(c * .05)); Q.set(-.55 + a * .15, 1.33, -2.75); camera.lookAt(Q) }
    camera.updateMatrixWorld(); if (Math.abs(camera.fov - view._fov) > .01 || view._mode !== mode) { view._mode = mode; lens(); view._fov = camera.fov }
    if (play) { view.aim = aim(); for (const [id, o] of guests) { const s = view.aim.type === 'hair' && view.aim.id === id ? view.aim.slot : -1; if (s !== o.marked) { o.marked = s; o.p.mark(s) } } }
    // the light the eye is used to: it opens slowly in the dark
    const U = post.U, dark = 1 - world.lamp, want = 1 + dark * (1.1 - .45 * world.open), stone = mine?.down?.cause === 'stone' ? 1 : clamp(mine?.stone || 0, 0, 1); exp += (want - exp) * (1 - Math.exp(-dt * (want > exp ? 1.5 : 7))); shake = Math.max(0, shake - dt * 1.9); warp = Math.max(0, warp - dt * .55); flash = Math.max(0, flash - dt * 2.6); lid = Math.max(mine?.down ? .10 : 0, lid - dt * 1.7); grey += ((mine?.down?.cause === 'stone' ? 1 : 0) - grey) * (1 - Math.exp(-dt * 7))
    U.uTime.value = t % 100; U.uStep.value = n % 997; U.uExp.value = exp; U.uNight.value += (dark * (1 - world.live) - U.uNight.value) * (1 - Math.exp(-dt * 5)); U.uStone.value = stone < 1 ? Math.floor(stone * 16) / 16 : 1; U.uGrey.value = grey; U.uWarp.value = warp; U.uLid.value = lid; U.uFlash.value = flash * flash * .8; U.uAb.value = P.bob ? clamp(shake + warp + world.live * .5, 0, 1.2) : 0
    renderer.info.reset(); room[0] = 1
    const hide = [hands.group, ...pings.map(p => p.s)]; for (const o of guests.values()) if (o.kind === 'count' || o.kind === 'nana') hide.push(o.p.group); for (const f of friends.values()) hide.push(f.tag)
    try { mirror.render(scene, camera, hide, play && own ? [own.group] : []); post.render(scene, camera) } finally { room[0] = 0 }
    const ms = performance.now() - now; view.stats.ms += (ms - view.stats.ms) * .05; view.stats.fps = real > 0 ? 1 / real : 0; view.stats.calls = renderer.info.render.calls; view.stats.tris = renderer.info.render.triangles }

  view.photo = async (kind, hair, style, grade) => { await A.wake?.(A.m[kind]); return photo.photo(kind, hair, style, grade) }; view.card = (style, o) => photo.card(style, o); view.hang = url => world.hang(url); view.own = () => own; view.guests = guests; view.player = P; view.auto = auto
  size(); hands.group.visible = false; warm(['frank', 'medusa', 'nana']); view.frame(0); onProgress(1); return view
}
