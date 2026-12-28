// Online rooms without a server of our own: the public PeerJS broker passes the WebRTC handshake, then the browsers talk directly.
// The host runs the night. Each guest holds two data channels to the host: 'r' reliable (lobby, actions, events) and 'u' fast, lossy (poses, snapshots).
// When two devices find no direct line, the same messages go through relay.js.
// The broker only relays messages in the exact PeerJS shapes, so the handshake uses them.
import { makeLine, canRelay } from './relay.js'
const BROKER = 'wss://0.peerjs.com/peerjs?key=peerjs&version=1.5.4', PREFIX = 'deadends1-', ABC = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'
export const ICE = [{ urls: 'stun:stun.cloudflare.com:3478' }]   // one is enough, every further one also learns the IP address of each player. No free relay for direct lines exists any more, relay.js steps in instead
const rnd = n => { const a = crypto.getRandomValues(new Uint8Array(n)); let s = ''; for (const v of a) s += ABC[v % 32]; return s }
export const cleanCode = s => [...String(s || '').toUpperCase()].filter(c => ABC.includes(c)).join('').slice(0, 5)
export const newCode = () => rnd(5), newId = () => rnd(20)

// The broker never sees the room code, only this scrambled form of it. It works on every page, also without crypto.subtle.
export function roomId(code) {
  let a = 0x9e3779b9, b = 0x243f6a88, c = 0xb7e15162, d = 0xdeadbeef; const s = 'dead ends ' + cleanCode(code)
  for (let r = 0; r < 4000; r++) for (let i = 0; i < s.length; i++) { const k = s.charCodeAt(i) + r; a = Math.imul(a ^ k, 0x85ebca6b) ^ (d >>> 13); b = Math.imul(b ^ a, 0xc2b2ae35) ^ (a >>> 16); c = Math.imul(c ^ b, 0x27d4eb2f) ^ (b >>> 15); d = Math.imul(d ^ c, 0x165667b1) ^ (c >>> 14) }
  return PREFIX + [a, b, c, d].map(v => (v >>> 0).toString(36).padStart(7, '0')).join('')
}

// ---------- compact states ----------
// A snapshot is the difference to the last one the guest has confirmed, so a lost packet costs nothing.
// Patch: { key: new value, '~key': patch inside, '-': [removed keys] }. Lists of the same length are patched by index, others are sent whole.
const short = v => Number.isFinite(v) ? Number.isInteger(v) ? v : Math.round(v * 1000) / 1000 : 0
export function copy(v) {     // rounded deep copy, also drops what JSON would drop
  if (typeof v === 'number') return short(v); if (v === null || typeof v !== 'object') return typeof v === 'function' ? undefined : v
  if (Array.isArray(v)) return v.map(x => copy(x) ?? null); const o = {}; for (const k in v) { const x = copy(v[k]); if (x !== undefined) o[k] = x } return o
}
const isObj = v => v !== null && typeof v === 'object'
export function diff(a, b) {     // undefined = the same
  let p; for (const k in b) {
    const x = a[k], y = b[k]; if (x === y) continue
    if (isObj(x) && isObj(y) && Array.isArray(x) === Array.isArray(y) && (!Array.isArray(y) || x.length === y.length)) { const q = diff(x, y); if (q) (p ||= {})['~' + k] = q } else (p ||= {})[k] = y
  }
  if (!Array.isArray(b)) for (const k in a) if (!(k in b)) ((p ||= {})['-'] ||= []).push(k); return p
}
export function patch(a, p) {     // gives a new state, the old one stays as it is
  if (!p) return a; const o = Array.isArray(a) ? a.slice() : { ...a }
  for (const k in p) if (k === '-') for (const d of p[k]) delete o[d]; else if (k[0] === '~') { const n = k.slice(1); if (!isObj(o[n])) throw Error('patch does not fit'); o[n] = patch(o[n], p[k]) } else if (k !== '__proto__') o[k] = p[k]
  return o
}
// The other side has its own clock. The quickest packets show the true offset, a slow drift follows later changes.
// at(now) is the moment of the other side that is shown now: base ms behind, on a bad line as much more (up to 400) as the gaps between packets need.
export function makeClock(base = 0) {
  let off = null, prev = null, need = 0, lag = base, t = 0, late = 0
  return {
    see(sent, now) { const d = now - sent; late = off !== null && d - off > 600 ? late + 1 : 0; if (late > 8) { off = prev = null; need = late = 0 } off = off === null || d < off ? d : off + Math.min(2, (d - off) * .02); if (prev !== null && sent > prev) { const q = now - off - prev; need += (q - need) * (q > need ? .35 : .02) } if (prev === null || sent > prev) prev = sent },
    at(now) { const dt = Math.max(0, Math.min(100, now - t)); t = now; lag += Math.max(-.04 * dt, Math.min(.1 * dt, Math.max(base, Math.min(400, need + 8)) - lag)); return now - off - lag }, get lag() { return lag }
  }
}

export function makeNet(h) {
  let ws = null, beat = 0, myId = '', role = null, closed = false, tries = 0, timer = 0, hid = 0, line = null; const peers = new Map(), pass = rnd(12), bytes = { rx: 0, tx: 0 }
  const sig = m => { if (ws && ws.readyState === 1) ws.send(JSON.stringify(m)) }
  function broker(id) {
    return new Promise((res, rej) => {
      myId = id; const w = ws = new WebSocket(`${BROKER}&id=${id}&token=${pass}`), to = setTimeout(() => { rej(new Error('The room service did not answer.')); if (ws === w) try { w.close() } catch { } }, 9000)
      ws.onmessage = e => { let m; try { m = JSON.parse(e.data) } catch { return } if (m.type === 'OPEN') { clearTimeout(to); clearInterval(beat); beat = setInterval(() => sig({ type: 'HEARTBEAT' }), 5000); res() } else if (m.type === 'ID-TAKEN') { clearTimeout(to); rej(new Error('taken')) } else if (m.type === 'ERROR') { clearTimeout(to); rej(new Error('The room service refused the connection.')) } else onSignal(m).catch(() => { }) }
      ws.onerror = () => { clearTimeout(to); rej(new Error('No connection to the room service. Check the internet connection.')) }
      ws.onclose = () => { clearTimeout(to); if (ws !== w) return; clearInterval(beat); rej(new Error('The room service closed the connection.')); if (!closed && role === 'host' && tries >= 0) again() }
    })
  }
  // a computer that slept loses the room service. The host comes back under the same code, at once when the page is visible again
  function again(now = false) { clearTimeout(timer); timer = setTimeout(async () => { if (closed || role !== 'host') return; const k = tries; tries = -1; try { await broker(myId); tries = 0; if (k > 3) h.onNote?.('The room is open for new friends again.') } catch { tries = k + 1; if (tries === 4 && !line?.up) h.onNote?.('The room service is not reachable. Friends who are already here stay.'); again() } }, now ? 0 : Math.min(6000, 400 * 2 ** Math.max(0, tries))) }
  const seen = () => { if (document.hidden) { hid = Date.now(); return } if (role === 'host' && !closed && tries >= 0 && myId && (ws?.readyState !== 1 || Date.now() - hid > 4000)) { const o = ws; ws = null; clearInterval(beat); try { o?.close() } catch { } again(true) } if (role === 'host' && Date.now() - hid > 4000) line?.wake() }
  document.addEventListener('visibilitychange', seen); addEventListener('online', seen)
  function peer(id, cid) {
    const pc = new RTCPeerConnection({ iceServers: ICE }), p = { id, cid, pc, r: null, u: null, open: false, pend: [], gone: false }; peers.set(id, p)
    pc.onicecandidate = e => { if (e.candidate) sig({ type: 'CANDIDATE', payload: { candidate: { candidate: e.candidate.candidate, sdpMLineIndex: e.candidate.sdpMLineIndex, sdpMid: e.candidate.sdpMid }, type: 'data', connectionId: cid }, dst: id }) }
    pc.onconnectionstatechange = () => { const st = pc.connectionState; if (st === 'failed' || st === 'closed') drop(p); else if (st === 'disconnected') setTimeout(() => { if (pc.connectionState === 'disconnected') drop(p) }, 4000) }   // short radio gaps heal on their own
    return p
  }
  function drop(p) { if (p.gone) return; p.gone = true; clearInterval(p.tick); if (peers.get(p.id) === p) peers.delete(p.id); try { p.pc.close() } catch { } if (p.open) h.onLeave?.(p.id); p.fail?.(new Error('The two computers found no way to each other. Try another network, for example the hotspot of a phone.')) }
  const data = (p, d) => { bytes.rx += d.length; let m; try { m = JSON.parse(d) } catch { return } if (isObj(m)) h.onMsg?.(p.id, m) }

  // A player at the other end of the backup way looks to the game like any other.
  // The message servers lose a packet now and then, so 'r' is numbered, confirmed ('k') and sent again until it arrived, in order and once.
  function spare(id, i, to) {
    const EXTRA = 70, out = [], early = new Map(); let n = 0, got = 0; const push = (k, d) => { bytes.tx += d.length + EXTRA; line?.send(i, to, k, d) }, busy = () => line ? line.busy(i) * 4 : 0
    const p = {
      id, i, to, relay: true, open: true, gone: false, pc: { close: () => line?.send(i, to, 'x') }, u: { readyState: 'open', get bufferedAmount() { return busy() }, send: s => push('d', s) },
      r: { readyState: 'open', get bufferedAmount() { return busy() }, send(s) { const m = [++n, s, Date.now()]; out.push(m); push('r', m[0] + ' ' + s) } },
      take(k, d) {
        bytes.rx += EXTRA; if (k === 'd') return data(p, d); if (k === 'k') { while (out.length && out[0][0] <= +d) out.shift(); return } if (k !== 'r') return
        const q = d.indexOf(' '), nr = +d.slice(0, q); if (nr > got && nr < got + 400) early.set(nr, d.slice(q + 1)); const fresh = []; while (early.has(got + 1)) { fresh.push(early.get(++got)); early.delete(got) } push('k', String(got)); for (const m of fresh) data(p, m)
      }
    }
    p.tick = setInterval(() => { const t = Date.now(); if (out.length > 800) return drop(p); for (const m of out.slice(0, 12)) if (t - m[2] > 700) { m[2] = t; push('r', m[0] + ' ' + m[1]) } }, 250); peers.set(id, p); return p
  }
  function hostLine(code) {
    if (!canRelay()) return; line?.stop()
    line = makeLine(code, 'h', { msg: (f, k, d, i) => {
      const id = 'q-' + f; let p = peers.get(id); if (k === 'hello') { line.send(i, f, 'welcome'); return } if (k === 'x') { if (p) { if (d === 'bye') h.onMsg?.(id, { k: 'by', r: 'page' }); drop(p) } return }
      if (!p) { if (k !== 'r' || parseInt(d) > 8 || peers.size > 7) { if (k === 'r') line.send(i, f, 'x'); return } p = spare(id, i, f); h.onPeer?.(id) } p.take(k, d) } }, true)      // a high number comes from a line that was given up here, it has to start again
  }
  // the first channel is often open a moment before the second. What arrives in between waits, otherwise the answer to it is lost
  function wire(p, ch) {
    if (ch.label !== 'r' && ch.label !== 'u') return; p[ch.label] = ch; ch.onmessage = e => { if (typeof e.data !== 'string') return; if (p.open || p.gone) data(p, e.data); else if ((p.early ||= []).length < 20) p.early.push(e.data) }
    ch.onopen = () => { if (p.r?.readyState === 'open' && p.u?.readyState === 'open' && !p.open && !p.gone) { p.open = true; p.ok?.(); h.onPeer?.(p.id); const q = p.early || []; p.early = null; for (const m of q) data(p, m) } }
    ch.onclose = () => drop(p)
  }
  async function onSignal(m) {
    const pl = m.payload || {}
    if (m.type === 'OFFER' && role === 'host') { if (peers.size > 7) return; const p = peer(m.src, pl.connectionId); p.pc.ondatachannel = e => wire(p, e.channel); await p.pc.setRemoteDescription(pl.sdp); for (const c of p.pend) p.pc.addIceCandidate(c).catch(() => { }); p.pend = null; const a = await p.pc.createAnswer(); await p.pc.setLocalDescription(a); sig({ type: 'ANSWER', payload: { sdp: { type: a.type, sdp: a.sdp }, type: 'data', connectionId: pl.connectionId, browser: 'chrome' }, dst: m.src }) }
    else if (m.type === 'ANSWER') { const p = peers.get(m.src); if (p) { await p.pc.setRemoteDescription(pl.sdp); for (const c of p.pend) p.pc.addIceCandidate(c).catch(() => { }); p.pend = null } }
    else if (m.type === 'CANDIDATE') { const p = peers.get(m.src); if (p && pl.candidate) { if (p.pend) p.pend.push(pl.candidate); else p.pc.addIceCandidate(pl.candidate).catch(() => { }) } }
    else if (m.type === 'EXPIRE') { const p = peers.get(m.src); if (p && !p.open) { p.fail?.(Object.assign(new Error('Room not found. Check the code.'), { away: true })); drop(p) } }
  }
  // host: opens a room, tries again with a new code when one is taken
  async function host(code) {
    role = 'host'; closed = false; tries = -1
    for (let k = 0; k < 4 && !closed; k++) {
      try { await broker(roomId(code)); if (closed) break; tries = 0; hostLine(code); return code } catch (e) {
        try { ws.close() } catch { } if (closed) break
        if (e.message !== 'taken') { hostLine(code); for (let q = 0; q < 50 && line && !line.up; q++) await new Promise(r => setTimeout(r, 100)); if (line?.up) { tries = 1; again(); return code } throw e }
      } code = newCode()
    } throw new Error('Could not open a room. Try again.')
  }
  // guest: connects to the host of a room. A host who sends the code is often away for a moment, so it asks again for up to a minute
  const AWAY = 'The host is not there yet. Still trying.', away = t => Object.assign(new Error(t), { away: true })
  async function join(code, say, stop, max = 55000) { const t = Date.now(); for (;;) { try { return await once(code, say, Math.min(14000, max)) } catch (e) { if (!e.away || stop?.() || Date.now() - t > max) throw e; say?.(AWAY); await new Promise(r => setTimeout(r, 1200)); if (stop?.()) throw e } } }
  // the direct line and the backup way are tried side by side. The direct one is faster, so it gets a head start of four seconds
  async function once(code, say, lim) {
    role = 'guest'; closed = false; const room = roomId(code), t0 = Date.now(), me = rnd(12).toLowerCase(); let direct = true, back = canRelay(), last = null, won = false, ok, no, first = null, ring = 0; const done = new Promise((a, b) => { ok = a; no = b })
    const lost = (d, e) => { if (won) return; if (!last || e.away) last = e; if (d) direct = false; else back = false; if (!direct && !back) no(last) }, end = setTimeout(() => no(last || away('No answer from the room. Check the code, or ask the host to open it again.')), lim)
    const straight = async () => {
      await broker('deguest-' + rnd(10).toLowerCase()); const cid = 'dc_' + rnd(10).toLowerCase(), p = first = peer(room, cid); p.ok = () => { won = true; ok() }; p.fail = e => { if (e.away) say?.(AWAY); lost(true, e) }
      wire(p, p.pc.createDataChannel('r')); wire(p, p.pc.createDataChannel('u', { ordered: false, maxRetransmits: 0 })); const o = await p.pc.createOffer(); await p.pc.setLocalDescription(o)
      sig({ type: 'OFFER', payload: { sdp: { type: o.type, sdp: o.sdp }, type: 'data', connectionId: cid, metadata: null, label: cid, reliable: true, serialization: 'json', browser: 'chrome' }, dst: room })
    }
    if (back) {
      let seen = false, sp = null; const mine = line = makeLine(code, me, {
        up: i => mine.send(i, 'h', 'hello'), down: i => { if (sp?.i === i) drop(sp) }, msg: (f, k, d, i) => {
          if (f !== 'h') return
          if (k === 'welcome' && !seen) { seen = true; const take = () => { if (won || closed) return; if (direct && Date.now() - t0 < 4000) return setTimeout(take, 100); won = true; if (first) { first.fail = null; first.gone = true; peers.delete(room); try { first.pc.close() } catch { } } sp = spare(room, i, 'h'); ok() }; take() } else if (sp && k === 'x') { if (d === 'bye') h.onMsg?.(room, { k: 'by', r: 'page' }); drop(sp) } else if (sp) sp.take(k, d)
        }
      }, false); ring = setInterval(() => { if (!won && !seen) { mine.send(0, 'h', 'hello'); mine.send(1, 'h', 'hello') } }, 1500)
    }
    straight().catch(e => lost(true, e)); try { await done; if (![...peers.values()].some(p => p.relay)) { line?.stop(); line = null } } catch (e) { close(); throw e } finally { clearTimeout(end); clearInterval(ring) } return room
  }
  // to: one line, or null for all. A slow line skips fast packets instead of collecting them
  function send(to, m, fast = false) { const s = typeof m === 'string' ? m : JSON.stringify(m); for (const p of peers.values()) { if (to && p.id !== to) continue; const ch = fast ? p.u : p.r; if (p.open && ch?.readyState === 'open' && (!fast || ch.bufferedAmount < 60000)) try { ch.send(s); if (!p.relay) bytes.tx += s.length } catch { } } }
  function bye() { for (const p of peers.values()) if (p.relay) line?.bye(p.i, p.to); else if (p.open) try { p.r.send('{"k":"by","r":"page"}') } catch { } }
  function close() { closed = true; role = null; clearInterval(beat); clearTimeout(timer); document.removeEventListener('visibilitychange', seen); removeEventListener('online', seen); for (const p of [...peers.values()]) { p.open = false; drop(p) } peers.clear(); line?.stop(); line = null; try { ws?.close() } catch { } ws = null }
  const kick = id => { const p = peers.get(id); if (p) drop(p) }
  return { kick, host, join, send, close, bye, bytes, isRelay: id => !!peers.get(id)?.relay, get role() { return role }, get relay() { return [...peers.values()].some(p => p.relay) }, get count() { return [...peers.values()].filter(p => p.open).length }, peers }
}
