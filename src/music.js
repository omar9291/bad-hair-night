// The sound workshop (noise, filters, struck bodies, measuring) and the salon radio.
// Everything here is plain arithmetic on Float32Array, no AudioContext. So the same sound comes out in the game, in a worker and in the test.

// ---------- workshop ----------
export const clamp = (v, a, b) => v < a ? a : v > b ? b : v
export const dB = v => 10 ** (v / 20)
export const hz = midi => 440 * 2 ** ((midi - 69) / 12)
// a seeded dice, so variant 3 of a sound is always the same variant 3
export function dice(seed) {
  let a = Math.imul(seed + 1, 2654435761) >>> 0
  const r = () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296 }
  for (let i = 0; i < 4; i++) r()
  r.r = (lo, hi) => lo + (hi - lo) * r(); r.n = () => r() * 2 - 1; r.of = l => l[r() * l.length | 0]; r.gap = mean => -Math.log(1 - r()) * mean; return r
}
// State variable filter. Its frequency may move at any time without a click, a biquad that is swapped would click.
export class Svf {
  constructor(sr, f, q = .7) { this.sr = sr; this.a = this.b = 0; this.lp = this.bp = this.hp = 0; this.set(f, q) }
  set(f, q = this.q) { this.q = q; this.g = Math.tan(Math.PI * clamp(f, 10, this.sr * .45) / this.sr); this.k = 1 / q; this.h = 1 / (1 + this.g * (this.g + this.k)) }
  run(x) { const hp = (x - (this.g + this.k) * this.a - this.b) * this.h, v = this.g * hp, b = v + this.a; this.a = v + b; const w = this.g * b, l = w + this.b; this.b = w + l; this.hp = hp; this.bp = b * this.k; this.lp = l; return l }
}
export const filt = (x, sr, type, f, q) => { const s = new Svf(sr, f, q); for (let i = 0; i < x.length; i++) { s.run(x[i]); x[i] = s[type] } return x }
export const put = (out, x, at, g = 1) => { at |= 0; for (let i = Math.max(0, -at); i < x.length && at + i < out.length; i++) out[at + i] += x[i] * g; return out }
// short fades at both ends, so nothing clicks at start and stop
export function edges(x, sr, a = .0008, b = .012) { const n = Math.max(2, a * sr | 0), m = Math.max(2, b * sr | 0), L = x.length; for (let i = 0; i < n && i < L; i++) x[i] *= i / n; for (let i = 0; i < m && i < L; i++) x[L - 1 - i] *= i / m; return x }
// the tail is laid over the head, so the end runs into the start
export function loop(x, sr, s) { const n = s * sr | 0, L = x.length - n, o = x.slice(0, L); for (let i = 0; i < n; i++) { const k = i / n; o[i] = x[i] * Math.sin(k * Math.PI / 2) + x[L + i] * Math.cos(k * Math.PI / 2) } return o }
// loudest tenth of a second as an ear would weigh it, in dB
export function loud(x, sr, win = .1) { const h = new Svf(sr, 70), s = new Svf(sr, 1700), n = Math.min(x.length, win * sr | 0), e = new Float32Array(x.length); let sum = 0, best = 0; for (let i = 0; i < x.length; i++) { h.run(x[i]); s.run(h.hp); const v = h.hp + .58 * s.hp; e[i] = v * v; sum += e[i]; if (i >= n) sum -= e[i - n]; if (sum > best) best = sum } return 10 * Math.log10(best / (win * sr) + 1e-12) }
export const peak = x => { let p = 0; for (let i = 0; i < x.length; i++) { const v = Math.abs(x[i]); if (v > p) p = v } return p }
// a small room: six delay lines that feed each other
export function room(x, sr, t60 = .7, damp = .45, spread = 1) {
  const len = [.0297, .0371, .0411, .0437, .0533, .0617].map((s, i) => Math.round(s * sr * (1 + (spread - 1) * .11 * (i % 3)))), line = len.map(n => new Float32Array(n)), g = len.map(n => 10 ** (-3 * n / sr / t60)), lp = [0, 0, 0, 0, 0, 0], p = [0, 0, 0, 0, 0, 0], v = [0, 0, 0, 0, 0, 0], o = new Float32Array(x.length)
  for (let i = 0; i < x.length; i++) { let s = 0; for (let k = 0; k < 6; k++) { lp[k] += (line[k][p[k]] - lp[k]) * (1 - damp); v[k] = lp[k] * g[k]; s += v[k] } const m = s / 3; let y = 0; for (let k = 0; k < 6; k++) { line[k][p[k]] = x[i] + v[k] - m; if (++p[k] === len[k]) p[k] = 0; y += k & 1 ? -v[k] : v[k] } o[i] = y * .5 }
  return o
}

// ---------- instruments: each writes one note ----------
const sines = (n, sr, f, parts, drift = 0) => { // [ratio, amplitude, seconds until 60 dB down]
  const o = new Float32Array(n); for (const [q, a, t] of parts) { const w = 2 * Math.PI * f * q / sr; if (w > 2.6) continue; const c = 2 * Math.cos(w), d = 10 ** (-3 / (t * sr)); let y1 = 0, y2 = -Math.sin(w), e = a; for (let i = 0; i < n; i++) { const y = c * y1 - y2; y2 = y1; y1 = y; o[i] += y * e; e *= d } } return o }
const hush = (o, sr, from, t) => { const s = from * sr | 0, k = Math.exp(-1 / (t * sr)); let g = 1; for (let i = s; i < o.length; i++) { o[i] *= g; g *= k } return o }
const BAR = {
  vibe: (sr, f, d, v, r, t0, trem) => { const T = 3.4 * (440 / f) ** .45, o = sines((d + .7) * sr | 0, sr, f, [[1, 1, T], [3.98, .20 * v, .55], [9.7, .10 * v * v, .12]]), w = 2 * Math.PI * trem / sr, p = t0 * sr; for (let i = 0; i < o.length; i++) o[i] *= .74 + .26 * Math.sin(w * (i + p)); const s = new Svf(sr, 1900, 1); for (let i = 0; i < .012 * sr; i++) { s.run(r.n()); o[i] += s.bp * .35 * v * (1 - i / (.012 * sr)) } return hush(o, sr, d, .13) },
  // a tine that rings next to its bar, the pickup bends the wave when it is hit harder
  ep: (sr, f, d, v, r) => { const n = (d + .35) * sr | 0, T = 2.6 * (300 / f) ** .35, o = sines(n, sr, f, [[1, 1, T], [2.003, .06, T * .6]]), t = sines(n, sr, f, [[7.1, .16 * v, .35], [13.3, .05 * v * v, .12]]), a = .35 + 1.5 * v; for (let i = 0; i < n; i++) { const x = o[i]; o[i] = (Math.tanh(a * (x + .32)) - Math.tanh(a * .32)) / a * 1.25 + t[i] } return hush(o, sr, d, .07) },
  box: (sr, f, d, v, r) => { const o = sines((d + 1.1) * sr | 0, sr, f, [[1, 1, 1.9], [2.01, .22, 1.1], [5.42, .16 * v, .35], [8.9, .08 * v, .1]]), s = new Svf(sr, 5200, 1.5); for (let i = 0; i < .006 * sr; i++) { s.run(r.n()); o[i] += s.bp * .5 * v * (1 - i / (.006 * sr)) } return hush(o, sr, d + .4, .3) },
  // plucked string: a delay line with a soft finger, then the wooden body
  bass: (sr, f, d, v, r) => {
    const n = (d + .16) * sr | 0, o = new Float32Array(n), P = sr / f - .5, L = P | 0, c = P - L, al = (1 - c) / (1 + c), z = new Float32Array(L), ex = new Svf(sr, 700 + 1500 * v, .6), ph = L * .21 | 0
    for (let i = 0; i < L; i++) { ex.run(r.n()); z[i] = ex.lp } const cp = z.slice(); for (let i = 0; i < L; i++) z[i] -= cp[(i + L - ph) % L] * .8
    const g = 10 ** (-3 / (f * 2.1)); let p = 0, l = 0, x1 = 0, y1 = 0; const b1 = new Svf(sr, 104, 2.2), b2 = new Svf(sr, 212, 3), nz = new Svf(sr, 950, .9)
    for (let i = 0; i < n; i++) { const x = z[p]; l += (x - l) * .62; const ap = al * l + x1 - al * y1; x1 = l; y1 = ap; z[p] = ap * g; if (++p === L) p = 0; b1.run(x); b2.run(x); let y = x + b1.bp * .7 + b2.bp * .6; if (i < .03 * sr) { nz.run(r.n()); y += nz.bp * .3 * v * (1 - i / (.03 * sr)) } o[i] = Math.tanh(y * 1.1) }
    const a = .004 * sr; for (let i = 0; i < a; i++) o[i] *= i / a; return hush(o, sr, d, .035) },
  // a carpenter's saw with a bow: slides into the note, then trembles
  saw: (sr, f, d, v, r, t0, trem, from) => { const n = (d + .3) * sr | 0, o = new Float32Array(n), s = new Svf(sr, f * 1.02, 9); let ph = 0; const f0 = from || f * .94; for (let i = 0; i < n; i++) { const t = i / sr, k = 1 - Math.exp(-t / .055), vb = Math.min(1, Math.max(0, t - .16) / .35), ff = (f0 * (f / f0) ** k) * (1 + .013 * vb * Math.sin(2 * Math.PI * 5.4 * (t0 + t))); ph += 2 * Math.PI * ff / sr; if (!(i & 31)) s.set(ff * 1.01, 9); s.run(r.n()); o[i] = (Math.sin(ph) + .10 * Math.sin(2 * ph) + .035 * Math.sin(3 * ph) + s.bp * .16) * Math.min(1, t / .07) * (.86 + .14 * Math.sin(2 * Math.PI * 5.4 * (t0 + t) + 1)) } return hush(o, sr, d, .07) } }
const DRUM = {
  tap: (sr, v, r) => { const n = .16 * sr | 0, o = new Float32Array(n), a = new Svf(sr, 2300, .7), b = new Svf(sr, 210, 2.5); for (let i = 0; i < n; i++) { const t = i / sr, x = r.n(); a.run(x * (Math.exp(-t / .028) * Math.min(1, t / .003))); b.run(x * Math.exp(-t / .01)); o[i] = a.bp * v + b.bp * v * .5 } return o },
  chick: (sr, v, r) => { const n = .07 * sr | 0, o = new Float32Array(n), a = new Svf(sr, 6200, .8); for (let i = 0; i < n; i++) { const t = i / sr; a.run(r.n()); o[i] = a.hp * v * Math.exp(-t / .012) * Math.min(1, t / .001) } return o },
  // the one special player of the band: the scissors
  snip: (sr, v, r) => { const n = .17 * sr | 0, o = new Float32Array(n), a = new Svf(sr, 4200, 1.6); for (const [at, g] of [[0, .45], [.055, 1]]) { const s = at * sr | 0, m = sines(n - s, sr, 2150 * r.r(.97, 1.03), [[1, .3, .09], [1.63, .26, .07], [2.4, .2, .05], [3.4, .14, .04]]); for (let i = s; i < n; i++) { const t = (i - s) / sr; a.run(r.n()); o[i] += (m[i - s] * .7 * Math.min(1, t / .0006) + a.bp * Math.exp(-t / .012)) * v * g } } return o } }

// ---------- the book: all tunes are written in C and moved to their key ----------
const Q = { maj7: [4, 7, 11, 14], 6: [4, 7, 9, 14], m7: [3, 7, 10, 14], m6: [3, 7, 9, 14], 7: [4, 9, 10, 14], '7b9': [4, 7, 10, 13], '7#5': [4, 8, 10, 14], m7b5: [3, 6, 10, 12], dim: [3, 6, 9, 12], sus: [5, 9, 10, 14] }
const PC = { c: 0, 'c#': 1, db: 1, d: 2, 'd#': 3, eb: 3, e: 4, f: 5, 'f#': 6, gb: 6, g: 7, 'g#': 8, ab: 8, a: 9, 'a#': 10, bb: 10, b: 11 }
const chord = s => { const m = /^([A-G][b#]?)(.*)$/.exec(s), root = PC[m[1].toLowerCase()], q = m[2] || '6'; if (!Q[q]) throw Error('chord ' + s); return { root, q, tones: [0, ...Q[q]].map(i => (root + i) % 12) } }
const bars = s => s.split('|').map(b => b.trim().split(/\s+/).map(chord))
// "eb5.3" = E flat, three eighths long, "-" = rest
const line = s => s.split('|').map(b => { let t = 0; const l = []; for (const w of b.trim().split(/\s+/)) { const m = /^([a-g][b#]?|-)(\d?)\.(\d)$/.exec(w); if (!m) throw Error('note ' + w); if (m[1] !== '-') l.push([t, +m[3], 12 * (+m[2] + 1) + PC[m[1]]]); t += +m[3] } l.len = t; return l })
const tune = (a, am, b, bm, form) => ({ a: bars(a), am: line(am), b: bars(b), bm: line(bm), form })
export const BOOK = {
  dream: tune('Cmaj7|Ebdim|Dm7|G7|Cmaj7|A7b9|Dm7 G7|C6', '-.2 e5.1 g5.3 e5.2|c5.1 eb5.1 gb5.3 eb5.3|-.2 f5.1 a5.3 f5.2|b4.1 d5.1 f5.2 e5.4|-.2 g5.1 b5.3 g5.2|bb5.1 a5.1 g5.2 e5.1 c#5.3|d5.3 a5.1 g5.2 f5.1 d5.1|c5.5 -.3',
    'Fmaj7|Fm6|Em7|A7|Dm7|D7|Gsus|G7', 'a5.3 g5.1 e5.4|ab5.3 g5.1 d5.4|g5.3 e5.1 b4.4|-.1 c#5.1 e5.1 g5.1 b5.4|a5.3 f5.1 d5.4|f#5.3 a5.1 c6.4|-.2 a5.2 g5.2 d5.2|f5.3 e5.1 d5.2 b4.2', 'aaba'),
  rain: tune('Cm6|Ab7|Dm7b5|G7b9|Cm6|Fm7 Bb7|Ebmaj7|Dm7b5 G7', 'g4.1 c5.1 eb5.2 d5.1 c5.3|-.1 c5.1 eb5.1 gb5.3 eb5.2|f5.3 eb5.1 d5.2 ab4.2|-.2 b4.1 d5.1 ab5.2 g5.2|eb5.3 d5.1 c5.2 g4.2|ab4.1 c5.1 eb5.2 f5.1 d5.3|-.1 bb4.1 d5.1 f5.1 g5.4|f5.2 d5.2 b4.2 -.2',
    'Fm7|Bb7|Ebmaj7|Abmaj7|Dm7b5|G7b9|Cm7 F7|G7', 'c6.3 ab5.1 g5.2 f5.2|-.1 d5.1 f5.1 ab5.1 g5.4|bb5.3 g5.1 f5.2 d5.2|-.1 c5.1 eb5.1 g5.5|ab5.3 f5.1 eb5.1 d5.3|-.2 g5.1 f5.1 d5.2 b4.2|c5.2 eb5.2 a5.3 g5.1|f5.2 d5.2 b4.4', 'aaba'),
  moon: tune('Cm6|Fm7|Cm6|C7b9|Fm7|Fm7|Cm6|Cm6|Ab7|G7#5|Cm6|G7', '-.1 g4.1 c5.1 eb5.1 f5.1 eb5.1 c5.2|-.2 ab4.1 c5.1 eb5.4|-.1 g4.1 c5.1 eb5.1 g5.1 eb5.1 c5.2|-.2 bb4.1 db5.1 e5.4|-.1 c5.1 f5.1 ab5.1 bb5.1 ab5.1 f5.2|eb5.3 c5.1 ab4.4|-.1 g4.1 c5.1 eb5.1 f5.1 eb5.1 c5.2|a4.6 -.2|-.2 eb5.1 gb5.3 eb5.2|f5.3 eb5.1 b4.4|c5.5 -.3|-.4 d5.1 f5.1 b4.2', 'C6', '-.8', 'aa'),
  ghost: tune('Cmaj7|B7|Bbmaj7|A7|Dm7|Db7|Cmaj7|G7', 'e5.5 g5.1 b5.2|a5.5 f#5.1 d#5.2|d5.5 f5.1 a5.2|g5.5 e5.1 c#5.2|c5.3 d5.1 f5.4|-.1 f5.1 ab5.1 b5.3 ab5.2|g5.5 e5.1 b4.2|d5.4 -.4',
    'Fm7|Bb7|Em7|A7|Dm7|G7|Cmaj7|Gsus', 'ab5.3 g5.1 f5.1 eb5.3|d5.3 f5.1 ab5.4|g5.3 f#5.1 e5.1 d5.3|c#5.3 e5.1 g5.4|f5.3 a5.1 c6.2 a5.2|b5.3 a5.1 f5.4|e5.6 -.2|-.2 d5.2 c5.2 d5.2', 'aaba'),
  doll: tune('Cm6|Fm6|Cm6|G7|Cm6|Abmaj7|Dm7b5|G7', 'g5.2 eb5.1 d5.1 c5.2|ab5.3 f5.1 d5.2|g5.2 eb5.1 d5.1 c5.2|b4.4 -.2|c5.1 d5.1 eb5.2 g5.2|c6.3 bb5.1 g5.2|ab5.2 f5.2 d5.2|g5.4 -.2',
    'Ebmaj7|Bb7|Ebmaj7|C7|Fm6|Cm6|D7|G7', 'bb5.3 g5.1 eb5.2|ab5.3 f5.1 d5.2|g5.1 f5.1 eb5.2 bb4.2|e5.3 g5.1 bb5.2|ab5.2 g5.1 f5.1 d5.2|eb5.3 d5.1 c5.2|c5.2 a5.2 f#5.2|g5.3 f5.1 d5.2', 'aabaaaba'),
  title: tune('Cm6|Cm6|Ab7|G7|Cm6|Fm6|Dm7b5|G7', 'g4.1 -.1 c5.1 -.1 eb5.1 -.1 a5.2|g5.1 f#5.1 g5.1 -.1 eb5.4|c5.1 -.1 eb5.1 -.1 gb5.1 -.1 c6.2|b5.1 bb5.1 b5.1 -.1 g5.4|g4.1 -.1 c5.1 -.1 eb5.1 -.1 a5.2|ab5.1 g5.1 ab5.1 -.1 d5.4|f5.1 -.1 eb5.1 -.1 d5.1 -.1 ab4.2|b4.3 -.1 g4.2 -.2',
    'Fm7|Bb7|Ebmaj7|Abmaj7|Dm7b5|G7b9|Cm6|G7', 'c6.3 ab5.1 f5.4|-.1 d5.1 f5.1 ab5.1 c6.2 bb5.2|bb5.3 g5.1 d5.4|-.1 eb5.1 g5.1 c6.1 bb5.2 g5.2|ab5.3 f5.1 d5.4|-.1 b4.1 d5.1 f5.1 ab5.4|g5.2 eb5.2 c5.2 a4.2|g4.2 b4.2 d5.2 -.2', 'aaba') }
// one song a night, 7 is Overtime, 'title' is the theme of the game. key = half steps from C
export const SONGS = [
  { name: 'Monday', tune: 'dream', key: 5, bpm: 72, lead: 'vibe', comp: 'ep', trem: 4.6 },
  { name: 'Tuesday', tune: 'rain', key: -5, bpm: 66, lead: 'ep', comp: 'vibe', trem: 3.8 },
  { name: 'Wednesday', tune: 'moon', key: 2, bpm: 60, lead: 'vibe', comp: 'ep', trem: 3.1 },
  { name: 'Thursday', tune: 'ghost', key: 3, bpm: 56, lead: 'saw', comp: 'vibe', trem: 2.6 },
  { name: 'Friday', tune: 'doll', key: -3, bpm: 92, three: true, lead: 'box', comp: 'ep', trem: 4 },
  { name: 'Saturday', tune: 'dream', key: -2, bpm: 84, walk: true, lead: 'ep', comp: 'vibe', trem: 5.2 },
  { name: 'Sunday', tune: 'ghost', key: 0, bpm: 48, sparse: true, lead: 'vibe', comp: 'ep', trem: 2.2 },
  { name: 'Overtime', tune: 'moon', key: 4, bpm: 96, walk: true, lead: 'ep', comp: 'vibe', trem: 5.6 }]
SONGS.title = { name: 'Title', tune: 'title', key: 2, bpm: 104, lead: 'vibe', comp: 'ep', trem: 5, title: true }

// Writes the notes of a song: [beat, beats long, midi, player, strength]. No sound yet, so the test can read the harmony.
export function score(n) {
  const S = SONGS[n], T = BOOK[S.tune], r = dice(77 + (n === 'title' ? 50 : +n) * 13), E = S.three ? 6 : 8, B = E / 2, N = [], chords = [], sw = S.bpm > 90 ? .62 : .66
  const pos = e => (e >> 1) + (e & 1 ? sw : 0), lay = S.title ? .01 : .035
  const form = [...T.form, ...(S.title ? '' : S.three ? 'xyax' : S.tune === 'moon' ? 'xx' : 'xya')], bar = []; for (const c of form) { const k = 'by'.includes(c) ? 'b' : 'a'; T[k].forEach((ch, i) => bar.push({ ch, mel: T[k + 'm'][i], solo: 'xy'.includes(c), part: k, i, len: T[k].length })) }
  let voi = null, walk = 36, sol = 72
  bar.forEach((b, bi) => {
    const at = bi * B, next = bar[(bi + 1) % bar.length].ch[0], near = (pc, to, lo, hi) => { let m = null; for (let x = lo; x <= hi; x++) if (x % 12 === (pc + 120) % 12 && (m === null || Math.abs(x - to) < Math.abs(m - to))) m = x; return m }
    b.ch.forEach((c, k) => chords.push({ at: at + k * B / b.ch.length, d: B / b.ch.length, ...c }))
    const chAt = e => b.ch[Math.min(b.ch.length - 1, e * b.ch.length / E | 0)]
    // lead: the tune, later a solo that walks from chord note to chord note
    const lead = S.title && b.part === 'b' ? 'saw' : S.lead
    if (!b.solo) for (const [e, d, m] of b.mel) N.push([at + pos(e) + lay * r.r(.3, 1.4), pos(e + d) - pos(e) - (d > 1 ? .08 : S.title ? .22 : .04), m, lead, (e % 2 ? .55 : .72) + .12 * (d > 2) + r.r(-.05, .05)])
    else { let e = r.of([0, 1, 1, 2]); const cells = S.sparse || S.bpm < 60 ? [2, 3, 4] : [1, 1, 2, 2, 3]; while (e < E - (b.i % 2 ? 2 : 0)) { const d = Math.min(r.of(cells), E - e), c = chAt(e), strong = e % 4 === 0 || d > 1, up = sol > 79 ? -1 : sol < 67 ? 1 : r() < .5 ? 1 : -1, to = sol + up * r.r(1, 5); let best = null; const pcs = strong ? c.tones : [...c.tones, (c.root + 2) % 12, (c.root + 9) % 12]; for (const p of pcs) { const m = near(p, to, 64, 84); if (m !== sol && (best === null || Math.abs(m - to) < Math.abs(best - to))) best = m } sol = best ?? sol; N.push([at + pos(e) + lay * r.r(.4, 1.6), pos(e + d) - pos(e) - .05, sol, lead, strong ? .66 : .48]); e += d + (r() < .22 ? 1 : 0) } }
    // comping: the four upper notes of the chord, moved as little as possible from the last grip
    const hits = S.title ? r.of([[[2, 1], [6, 1]], [[2, 1], [5, 1]]]) : S.three ? r.of([[[2, 1], [4, 1]], [[1, 2], [4, 1]], [[2, 3]]]) : S.sparse ? r.of([[[0, 7]], [[2, 5]]]) : r.of([[[0, 3], [3, 4]], [[2, 2], [5, 3]], [[3, 5]], [[0, 7]], [[1, 2], [4, 1]]])
    for (const [e, d] of hits) { const c = chAt(e), pcs = Q[c.q].map(i => (c.root + i) % 12), g = []; let c0 = voi ? voi.reduce((a, b) => a + b) / 4 : 59; for (const p of pcs) g.push(near(p, c0 + (g.length - 1.5) * 3, 50, 69)); voi = g.sort((a, b) => a - b); voi.forEach((m, i) => { if (i && m === voi[i - 1]) return; N.push([at + pos(e) + i * .008 + r.r(0, .012), pos(e + d) - pos(e) - .06, m, S.comp, .30 + r.r(-.05, .06), 1]) }) }
    // bass: two notes a bar, or it walks
    const c = b.ch[0], c2 = b.ch[1], root = near(c.root, walk, 28, 43), fifth = near(c.root + (c.q === 'm7b5' || c.q === 'dim' ? 6 : c.q === '7#5' ? 8 : 7), root + 3, 28, 46), nr = near(next.root, root, 28, 43), app = nr + (r() < .5 ? 1 : -1)
    const say = (t, d, m, v) => N.push([at + t + r.r(-.008, .012), d, m, 'bass', v + r.r(-.05, .05)])
    if (S.three) { say(0, 1.7, root, .8); if (r() < .6) say(2, .8, r() < .5 ? app : fifth, .55) } else if (S.walk || b.part === 'b' && !S.sparse && !S.title && S.bpm > 58) { const mid = c2 ? near(c2.root, root, 28, 43) : near(r.of(c.tones.slice(1, 3)), root + 4, 28, 46); say(0, .92, root, .82); say(1, .9, c2 ? near(c.tones[1], root + 3, 28, 46) : near(c.tones[1], root + 3, 28, 46), .66); say(2, .92, mid, .76); say(3, .88, app, .64) } else if (S.title) { say(0, .5, root, .9); say(1 + sw, .3, fifth, .5); say(2, .5, c2 ? near(c2.root, root, 28, 43) : fifth, .8); if (b.i % 2) say(3 + sw, .3, app, .5) } else { say(0, S.sparse ? 3.2 : 1.8, root, .8); if (!S.sparse || c2 || r() < .4) say(2, 1.5, c2 ? near(c2.root, root, 28, 43) : fifth, .68); if (r() < .3 && !S.sparse) say(3 + sw, .3, app, .5) } walk = root
    // brushes: soft taps, the foot closes the hat on two and four, in the theme the scissors do that
    for (let q = 0; q < B; q++) { const back = S.three ? q > 0 : q % 2 === 1; if (back) N.push([at + q, 0, 0, S.title ? 'snip' : 'chick', S.title ? .5 : .22]); if (!S.sparse || q === 1) N.push([at + q + r.r(-.004, .01), 0, 0, 'tap', back ? .34 : .15]); if (!S.sparse && q % 2 && r() < .75) N.push([at + q + sw, 0, 0, 'tap', .12]) } })
  return { notes: N.sort((a, b) => a[0] - b[0]), chords, beats: bar.length * B, bpm: S.bpm, three: !!S.three, key: S.key }
}

// Renders a song. The radio is one narrow speaker, the title theme is a stereo room. talk = lines for the sleepy man between two songs (babble.js)
export function song(n, sr, talk = null, seconds = Infinity) {
  const S = SONGS[n], P = score(n), r = dice(900 + (n === 'title' ? 50 : +n)), q = 60 / S.bpm, wide = !!S.title, body = P.beats * q, dj = !wide && talk ? 7.5 : 0, L = Math.min(seconds, body + dj) * sr | 0, cut = L < (body + dj) * sr - 1
  const out = wide ? [new Float32Array(L), new Float32Array(L)] : [new Float32Array(L)], wet = new Float32Array(L), mix = { vibe: .30, ep: .30, box: .26, saw: .15, bass: .55, tap: .42, chick: .5, snip: .30 }, side = { bass: 0, tap: .22, chick: .35, snip: -.45, vibe: -.12, saw: .15, ep: .3, box: -.1 }, damp = { vibe: .35, ep: .16, box: .4, saw: .5, bass: .03, tap: .12, chick: .1, snip: .3 }
  // notes that ring over the end of the song go on at its start, so the loop has no seam
  const add = (x, t, g, who) => { const s = Math.round(t * sr), pn = side[who] || 0, l = wide ? Math.cos((pn + 1) * Math.PI / 4) * 1.3 : 1, rr = wide ? Math.sin((pn + 1) * Math.PI / 4) * 1.3 : 0, w = damp[who]; for (let i = 0; i < x.length; i++) { let k = s + i; if (k >= L) { if (cut || dj) break; k -= L } if (k < 0) k += L; const v = x[i] * g; out[0][k] += v * l; if (wide) out[1][k] += v * rr; wet[k] += v * w } }
  const last = {}
  for (const [b, d, m, who, v, soft] of P.notes) { const t = b * q; if (t > L / sr) break; const g = mix[who]; if (DRUM[who]) { add(DRUM[who](sr, v, r), t, g, who); continue } const f = hz(m + S.key), prev = last[who]; last[who] = f; add(BAR[who](sr, f, Math.max(.08, d * q), v, r, t, S.trem, prev), t, g * (.35 + .75 * v) * (soft ? .62 : 1), who) }
  // the brush goes round on the drum, one circle for two beats
  { const a = new Svf(sr, 3100, .6), h = new Svf(sr, 1300, .7), w = Math.PI / q, end = Math.min(L, body * sr); for (let i = 0; i < end; i++) { const t = i / sr, c = .5 - .5 * Math.cos(w * t + .9), s = .5 + .5 * Math.sin(w * 2 * t); a.run(r.n()); h.run(a.bp); const v = h.hp * (.012 + .030 * c * c + .012 * s) * Math.min(1, (end - i) / sr, dj ? t * 2 : 1); out[0][i] += v; if (wide) out[1][i] += v * .8 } }
  const rv = [room(wet, sr, wide ? 1.3 : .8, .4), wide ? room(wet, sr, 1.3, .4, 1.35) : null]; out.forEach((o, k) => { for (let i = 0; i < L; i++) o[i] += rv[k][i] * .5 })
  if (wide) { for (const o of out) { filt(o, sr, 'hp', 45); for (let i = 0; i < L; i++) o[i] = Math.tanh(o[i] * 1.15) * .8 } return { ch: out, sr } }
  if (dj && !cut) { let t = body + .9; for (const x of talk) { add(x, t, .5, 'vibe'); t += x.length / sr + .45 } }
  // small speaker: no lows, no highs, a honk in the middle, a little too much drive, hum and dust
  const o = out[0], h1 = new Svf(sr, 230, .8), h2 = new Svf(sr, 190, .6), p1 = new Svf(sr, 1050, 1.1), p2 = new Svf(sr, 2500, 1.6), l1 = new Svf(sr, 4300, .8), l2 = new Svf(sr, 5000, .6), hs = new Svf(sr, 2400, .5); let pop = 0
  for (let i = 0; i < L; i++) { h1.run(o[i]); h2.run(h1.hp); p1.run(h2.hp); p2.run(h2.hp); let y = Math.tanh((h2.hp + p1.bp * .7 + p2.bp * .35) * 1.9) * .6; hs.run(r.n()); if (r() < 5 / sr) pop = r.r(-.05, .05); y += hs.bp * .006 + pop; pop *= .6; l1.run(y); l2.run(l1.lp); o[i] = l2.lp }
  return { ch: out, sr }
}
// a short word from the band: the night is done, or it is lost
export function sting(name, sr) {
  const r = dice(name === 'won' ? 5 : 6), o = new Float32Array(sr * (name === 'won' ? 3.4 : 3.2) | 0), N = name === 'won' ? [[0, .5, 62, 'bass', .9], [0, .3, 69, 'vibe', .6], [.17, .3, 74, 'vibe', .6], [.34, .3, 78, 'vibe', .7], [.51, .3, 81, 'vibe', .7], [.74, 2.2, 86, 'vibe', .9], [.74, 2.0, 71, 'ep', .5], [.74, 2.0, 66, 'ep', .5], [.74, 2.0, 76, 'ep', .45], [.74, 1.6, 38, 'bass', .9]] : [[0, .5, 74, 'vibe', .7], [.42, .5, 73, 'vibe', .65], [.84, .5, 72, 'vibe', .6], [1.26, 1.7, 68, 'saw', .7], [1.26, 1.7, 59, 'ep', .5], [1.26, 1.7, 62, 'ep', .5], [1.26, 1.7, 65, 'ep', .45], [1.26, 1.5, 32, 'bass', .95]]
  for (const [t, d, m, who, v] of N) put(o, BAR[who](sr, hz(m), d, v, r, t, 5, who === 'saw' ? hz(72) : 0), t * sr, { vibe: .3, ep: .22, bass: .55, saw: .16 }[who]); if (name === 'won') for (const t of [1.02, 1.3]) put(o, DRUM.snip(sr, .5, r), t * sr, .5)
  const w = room(o, sr, .9, .4); for (let i = 0; i < o.length; i++) o[i] += w[i] * .28; return edges(o, sr, .0008, .5)
}
