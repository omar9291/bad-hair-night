// Voice chat: every pair of players has its own direct audio line. The handshake travels through the room's normal messages.
// A friend is heard from the place where he stands: clear up to 3 m, faint at 9 m, dull through the wall of the back room.
// The microphone is opened only by ask(), after the player said yes. Its loudness (0 to 1) also goes to the sim, Sleeping Sheila hears it.
import { ICE, newId } from './net.js'
import { SOLID, ROOMS } from './data.js'
const NOBODY = 'Use the quick words, keys 1 to 8.', FLOOR = -75

// ---------- pure parts, tested in Node ----------
const wallX = (ROOMS.salon[2] + ROOMS.back[0]) / 2, wall = SOLID.filter(b => b[0] < wallX && b[2] > wallX && b[2] - b[0] < .5), gap = [Math.min(...wall.map(b => b[3])), Math.max(...wall.map(b => b[1]))]
// how a at { x, z, yaw } hears somebody at b: loudness, the highest tone that gets through, direction seen from the head (x right, z behind)
export function hear(a, b) {
  const dx = b.x - a.x, dz = b.z - a.z, d = Math.hypot(dx, dz), c = Math.cos(a.yaw || 0), s = Math.sin(a.yaw || 0)
  let gain = d <= 3 ? 1 : d < 9 ? .12 + .88 * ((9 - d) / 6) ** 1.5 : Math.max(.04, .12 - (d - 9) * .02), cut = 16000
  if (a.x < wallX !== b.x < wallX) { const z = a.z + dz * (wallX - a.x) / dx, door = z > gap[0] && z < gap[1]; cut = door ? 2600 : 750; gain *= door ? .85 : .55 }
  return { gain, cut, x: dx * c - dz * s, z: dx * s + dz * c, d }
}
// Loudness in dB becomes 0..1. It learns the noise of the room (the quiet quarter of the last ten seconds) and how loud this player talks,
// so a fan, a street or a sensitive microphone does not keep Sheila awake. A whisper gives about .3, talking .7, shouting 1.
export function makeLevel() {
  const last = []; let floor = -58, loud = -24, talk = -32, out = 0, n = 0
  return {
    push(db, dt = .05) {
      db = Math.max(-100, Math.min(0, Number.isFinite(db) ? db : -100)); last.push(db); if (last.length > 200) last.shift()
      if (n++ % 10 === 0 && last.length > 9) { const q = [...last].sort((a, b) => a - b)[last.length >> 2]; floor = Math.max(FLOOR, Math.min(last.length < 80 ? -42 : -14, q)) }
      if (db > floor + 14) talk += (db - talk) * .01; if (db > floor + 14) loud += (db - loud) * (db > loud ? .12 : .0012); loud = Math.max(floor + 24, Math.min(floor + 46, loud))
      const a = floor + 9, v = Math.max(0, Math.min(1, (db - a) / Math.max(8, loud + 3 - a))); out = v > out ? v : Math.max(v, out - dt * 3.5); return out
    }, get floor() { return floor }, get loud() { return loud }, get talk() { return talk }, reset() { last.length = 0; out = 0; n = 0 }
  }
}
const buf = new Float32Array(2048)
const dbOf = an => { an.getFloatTimeDomainData(buf); let s = 0; for (const v of buf) s += v * v; return 10 * Math.log10(s / buf.length + 1e-10) }

// h.send(id, data) passes a handshake message to a player, h.onLevels({ id: 0..1 }) says who talks, h.onNote(text) one sentence for the player, h.onMic() = the microphone came or went
export function makeVoice(h) {
  let ctx = null, out = null, stream = null, mic = null, state = 'off', mode = 'open', first = true, muted = false, held = false, level = 0, sampled = 0, told = 0, asking = null, me = '', wave = 1, noted = false, resting = false
  const friends = new Map(), vol = new Map(), silent = new Set(), meter = makeLevel(), good = v => Math.max(0, Math.min(2, Number.isFinite(+v) ? +v : 1))
  const sending = () => !!mic && !muted && mode !== 'off' && (mode !== 'push' || held)
  const ease = (p, v, t = .03) => p.setTargetAtTime(v, ctx.currentTime, t)

  function audio() {
    if (ctx) return ctx; const C = globalThis.AudioContext || globalThis.webkitAudioContext; if (!C) return null
    ctx = new C({ latencyHint: 'interactive' }); out = ctx.createGain(); out.gain.value = wave; const lim = ctx.createDynamicsCompressor(); lim.threshold.value = -8; lim.ratio.value = 12; lim.attack.value = .003; lim.release.value = .15; out.connect(lim).connect(ctx.destination)
    // a page may only make sound after a click or key
    const wake = () => { if (ctx.state === 'running') { removeEventListener('pointerdown', wake, true); removeEventListener('keydown', wake, true) } else ctx.resume().catch(() => { }) }; addEventListener('pointerdown', wake, true); addEventListener('keydown', wake, true); addEventListener('touchend', wake, true); wake(); return ctx
  }

  // ---------- my microphone ----------
  // Rejects with a clear sentence when there is no microphone or the answer is no. The game goes on either way.
  function ask() { return asking ||= open().finally(() => asking = null) }
  async function open() {
    if (stream) return true; if (mode === 'off') mode = 'open'
    const no = (s, t) => { state = s; h.onMic?.(); throw Object.assign(new Error(t), { code: s }) }
    if (!navigator.mediaDevices?.getUserMedia) no('none', 'This page has no way to a microphone. ' + NOBODY)
    let got; try { got = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: false }, video: false }) } catch (e) {     // no automatic gain: it would turn a whisper into a shout
      if (e.name === 'NotAllowedError' || e.name === 'SecurityError') no('denied', 'The microphone is not allowed. ' + NOBODY); no('none', (e.name === 'NotFoundError' ? 'No microphone found. ' : 'The microphone did not start. ') + NOBODY)
    }
    if (!audio()) { got.getTracks().forEach(t => t.stop()); no('none', 'No sound on this page. ' + NOBODY) }
    stream = got; state = 'on'; meter.reset(); const src = ctx.createMediaStreamSource(got), an = ctx.createAnalyser(), hp = ctx.createBiquadFilter(), pre = ctx.createGain(), comp = ctx.createDynamicsCompressor(), gate = ctx.createGain(), dest = ctx.createMediaStreamDestination()
    an.fftSize = 2048; hp.type = 'highpass'; hp.frequency.value = 90; comp.threshold.value = -12; comp.ratio.value = 4; gate.gain.value = 0; dest.channelCount = 1; src.connect(an); src.connect(hp).connect(pre).connect(comp).connect(gate).connect(dest)
    mic = { src, an, pre, gate, track: dest.stream.getAudioTracks()[0] }; got.getAudioTracks()[0].addEventListener('ended', () => { if (stream === got) { off(); state = 'none'; h.onNote?.('The microphone is gone. ' + NOBODY); h.onMic?.() } })
    for (const f of friends.values()) attach(f); regate(); h.onMic?.(); return true
  }
  function off() { if (!stream) return; for (const t of stream.getTracks()) t.stop(); try { mic.src.disconnect() } catch { } stream = null; mic = null; state = 'off'; level = 0; for (const f of friends.values()) attach(f); h.onMic?.() }
  function regate() { if (mic) ease(mic.gate.gain, sending() ? 1 : 0, .015); if (!sending()) level = 0 }

  // ---------- lines to friends ----------
  const attach = f => { if (f.tx) f.tx.sender.replaceTrack(mic?.track || null).catch(() => { }) }
  const wants = f => !!me && !f.gone && (state === 'on' || f.mic)          // two people without a microphone need no line
  function hang(f) { clearTimeout(f.timer); const pc = f.pc; f.pc = null; f.tx = null; f.key = ''; f.ice = []; f.level = 0; for (const n of f.nodes || []) try { n.disconnect() } catch { } f.nodes = f.an = f.gain = null; if (f.el) { f.el.srcObject = null; f.el = null } if (pc) { pc.onconnectionstatechange = pc.onicecandidate = pc.ontrack = null; try { pc.close() } catch { } } }
  function line(f, key) {
    hang(f); f.key = key; f.state = 'wait'; const pc = f.pc = new RTCPeerConnection({ iceServers: ICE })
    pc.onicecandidate = e => { if (e.candidate && f.pc === pc) h.send(f.id, { key, ice: e.candidate.toJSON() }) }
    pc.onconnectionstatechange = () => { if (f.pc !== pc) return; const s = pc.connectionState; if (s === 'connected') { clearTimeout(f.timer); f.state = 'direct'; f.tries = 0 } else if (s === 'failed') broke(f); else if (s === 'disconnected') setTimeout(() => { if (f.pc === pc && pc.connectionState === 'disconnected') broke(f) }, 5000) }
    pc.ontrack = e => listen(f, e.track); f.timer = setTimeout(() => { if (f.pc === pc && f.state !== 'direct') broke(f) }, 11000); return pc
  }
  const caller = f => me < f.id          // the same rule on both sides, so only one of the two calls
  async function call(f) {
    if (!wants(f)) return; const pc = line(f, newId()), key = f.key; f.tx = pc.addTransceiver('audio', { direction: 'sendrecv' }); attach(f)
    try { await pc.setLocalDescription(await pc.createOffer()); if (f.pc === pc) h.send(f.id, { key, sdp: pc.localDescription.sdp, type: 'offer' }) } catch { if (f.pc === pc) broke(f) }
  }
  function broke(f) {
    hang(f); f.tries++; f.state = 'wait'; const last = f.relay ? 1 : 2      // the game itself found no direct line to him, so a second try for the voice is a waste
    if (f.tries >= last) { f.state = 'none'; if (!noted && wants(f)) { noted = true; h.onNote?.(`No voice line to ${f.name || 'your friend'}. ${NOBODY}`) } }
    if (caller(f)) f.timer = setTimeout(() => { if (!f.gone && !f.pc) call(f) }, f.tries < last ? 1200 : 45000); else if (f.state === 'wait') f.timer = setTimeout(() => { if (!f.gone && !f.pc) broke(f) }, 14000)
  }
  // The microphone track is changed later without a new handshake: the line is made for both directions from the start
  async function signal(id, d) {
    const f = friends.get(id); if (!f || !d || typeof d.key !== 'string') return
    try {
      if (d.type === 'offer' && typeof d.sdp === 'string') {
        if (caller(f)) return; const early = f.wait?.key === d.key ? f.wait.list : []; f.wait = null; const pc = line(f, d.key); f.ice = early; await pc.setRemoteDescription({ type: 'offer', sdp: d.sdp }); if (f.pc !== pc) return
        f.tx = pc.getTransceivers()[0]; if (f.tx) f.tx.direction = 'sendrecv'; attach(f); await pc.setLocalDescription(await pc.createAnswer()); if (f.pc !== pc) return; h.send(id, { key: d.key, sdp: pc.localDescription.sdp, type: 'answer' }); flush(f)
      } else if (d.type === 'answer' && typeof d.sdp === 'string' && f.pc && f.key === d.key) { await f.pc.setRemoteDescription({ type: 'answer', sdp: d.sdp }); flush(f) }
      else if (d.ice) { if (f.pc && f.key === d.key) { if (f.pc.remoteDescription) f.pc.addIceCandidate(d.ice).catch(() => { }); else f.ice.push(d.ice) } else { if (f.wait?.key !== d.key) f.wait = { key: d.key, list: [] }; if (f.wait.list.length < 40) f.wait.list.push(d.ice) } }
    } catch { if (f.key === d.key) broke(f) }
  }
  const flush = f => { for (const c of f.ice) f.pc?.addIceCandidate(c).catch(() => { }); f.ice = [] }
  function listen(f, track) {
    if (!audio()) return; const s = new MediaStream([track]); f.el = new Audio(); f.el.muted = true; f.el.srcObject = s; f.el.play().catch(() => { })      // Chrome feeds a remote voice into WebAudio only while an audio element plays it too
    const src = ctx.createMediaStreamSource(s), an = ctx.createAnalyser(), gain = ctx.createGain(), low = ctx.createBiquadFilter(), pan = ctx.createPanner(); an.fftSize = 2048; low.type = 'lowpass'; low.frequency.value = 16000; low.Q.value = .4; pan.panningModel = 'HRTF'; pan.distanceModel = 'linear'; pan.rolloffFactor = 0; pan.positionZ.value = -1; gain.gain.value = 0
    src.connect(an); src.connect(low).connect(gain).connect(pan).connect(out); Object.assign(f, { an, gain, low, pan, nodes: [src, an, gain, low, pan], raw: makeTalk() })
  }
  // His side brings normal talking to the same loudness for everybody (about -27 dB) and leaves a shout louder. So a shout is known here, and it carries further.
  const makeTalk = () => { let v = 0, up = 0; return db => { const x = Math.max(0, Math.min(1, (db + 48) / 30)), y = Math.max(0, Math.min(1, (db + 21) / 8)); v = x > v ? x : Math.max(x, v - .18); up = y > up ? y : Math.max(y, up - .1); return [v, up] } }

  // ---------- called by the session ----------
  // list: the other players { id, name, mic, cn, relay }. cn changes when somebody came back with a new page
  function sync(my, list) {
    if (me !== my) { for (const f of friends.values()) { f.gone = true; hang(f) } friends.clear(); me = my; noted = false }
    const now = new Set(list.map(p => p.id)); for (const [id, f] of friends) if (!now.has(id)) { f.gone = true; hang(f); friends.delete(id) }
    for (const p of list) {
      let f = friends.get(p.id); if (!f) friends.set(p.id, f = { id: p.id, tries: 0, state: 'off', level: 0, ice: [], cn: p.cn }); f.name = p.name; f.mic = !!p.mic; f.relay = !!p.relay
      if (f.cn !== p.cn) { f.cn = p.cn; f.tries = 0; hang(f); f.state = 'off' }
      if (!wants(f)) { if (f.state !== 'off') { hang(f); f.state = 'off' } } else if (f.state === 'off') { f.state = 'wait'; f.tries = 0; if (caller(f)) call(f); else f.timer = setTimeout(() => { if (!f.gone && !f.pc && f.state === 'wait') broke(f) }, 16000) }
    }
  }
  // state: the night, or null in the lobby, where everybody is heard at full volume
  function frame(now, state) {
    if (!ctx || now - sampled < 48) return; const dt = Math.min(.5, (now - sampled) / 1000); sampled = now
    if (mic) { const v = meter.push(dbOf(mic.an), dt); level = sending() ? v : 0; ease(mic.pre.gain, Math.max(.5, Math.min(8, 10 ** ((-27 - meter.talk) / 20))), .6) }
    const a = state?.players?.[me], say = {}; let sum = level > .12 ? Math.round(level * 10) : 0; if (level > .12) say[me] = level
    for (const f of friends.values()) if (f.an) {
      const b = state?.players?.[f.id], e = a && b ? hear(a, b) : { gain: 1, cut: 16000, x: 0, z: -1, d: 1 }, l = Math.hypot(e.x, e.z) || 1, v = vol.get(f.id) ?? 1; const [lv, shout] = f.raw(dbOf(f.an)); f.level = lv; f.shout = shout; f.heard = e.gain ** (1 - .45 * shout) * (silent.has(f.id) ? 0 : v)
      ease(f.gain.gain, f.heard); ease(f.low.frequency, e.cut); ease(f.pan.positionX, e.x / l); ease(f.pan.positionZ, l < .3 ? -1 : e.z / l); if (f.level > .1 && !silent.has(f.id)) { say[f.id] = f.level; sum = sum * 31 + Math.round(f.level * 10) }
    }
    if (sum !== told) { told = sum; h.onLevels?.(say) }
  }
  function hangup(all) { if (all) { vol.clear(); silent.clear() } for (const f of friends.values()) { f.gone = true; hang(f) } friends.clear(); me = ''; noted = false; if (told) { told = 0; h.onLevels?.({}) } }
  return {
    ask, off, sync, signal, frame, hangup,
    // nobody listens on the title screen, so the microphone is let go there. The next room opens it again without a question
    rest() { if (stream) { off(); resting = true } }, wake() { if (resting && mode !== 'off') ask().catch(e => h.onNote?.(e.message)); resting = false },
    // 'open' = always on, 'push' = only while talk(true), 'off' = microphone released. Friends are still heard.
    mode(m) { if (m === undefined || m === mode && !first) return mode; const was = mode, start = first; first = false; mode = ['open', 'push', 'off'].includes(m) ? m : 'open'; if (mode === 'off') off(); else if (was === 'off' && !start) ask().catch(e => h.onNote?.(e.message)); regate(); return mode },
    talk(on) { held = !!on; regate() }, mute(on) { muted = on === undefined ? !muted : !!on; regate(); h.onMic?.(); return muted },
    volume(id, v) { if (v !== undefined) vol.set(id, good(v)); return vol.get(id) ?? 1 }, muteFriend(id, on) { if (on === undefined ? !silent.has(id) : on) silent.add(id); else silent.delete(id); return silent.has(id) }, master(v) { wave = good(v); if (ctx) ease(out.gain, wave) },
    get level() { return level }, get state() { return state }, get muted() { return muted }, get on() { return state === 'on' }, get floor() { return meter.floor },
    levelOf: id => id === me ? level : friends.get(id)?.level || 0, lineTo: id => friends.get(id)?.state || 'off', get friends() { return friends }
  }
}
