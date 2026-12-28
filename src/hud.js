// Everything on the screen while the night runs, plus the small drawings (faces, icons) the menus share.
// hud(state, myId, aim, { hold 0..1, pad, free }) comes every frame, so the page is only touched when a value changes.
import { MONSTERS, KINDS, LOOKS, COLORS, CHAIRS, TOOLS, WORDS, NIGHTS, OVERTIME, SOLO, REVIVE, EYE, SLOTS, SEAT_HEAD, wishOf } from './data.js'
import { T, tr, has, onLang, finger } from './lang.js'
import { LEARN, VERDICT, line, place, partOf, paintFor, rightParts, inBack } from './guide.js'

// ---------- small helpers ----------
export const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c])
export const big = s => s[0].toUpperCase() + s.slice(1)
export const clamp = (v, a = 0, b = 1) => v > a ? v < b ? v : b : a          // NaN gives the lower end
export const nightOf = n => n === 'overtime' ? OVERTIME : NIGHTS[n] || NIGHTS[0]
export const clockText = k => { const m = Math.floor(clamp(k) * 480) + 1320; return String(Math.floor(m / 60) % 24).padStart(2, '0') + ':' + String(m % 60).padStart(2, '0') }
// Is the player using fingers? coarse = the main pointer of this device is a finger (iPhone, iPad). touch.js switches it when a mouse or keys show up. ?touch in the address forces it for tests
export const dev = (() => { const g = globalThis, coarse = !!g.navigator?.maxTouchPoints && !!g.matchMedia?.('(pointer: coarse)').matches || /[?&]touch\b/.test(g.location?.search || ''); g.document?.documentElement.classList.toggle('touch', coarse); return { coarse, touch: coarse } })()
// a text for this player: translated, and on a touch screen without the names of keys
export const say = s => dev.touch ? finger(tr(s)) : tr(s)
const keyName = (n, pad) => dev.touch && !pad ? tr('the hand') : KEYS[n][pad ? 1 : 0]
// keyboard and gamepad names, same as input.js
export const KEYS = { fire: ['', 'RT'], use: ['E', 'A'], other: ['Q', 'B'], color: ['R', 'Y'], run: ['Shift', 'LT'], ping: ['T', 'R3'], talk: ['V', 'LB'], mute: ['M', ''], sound: ['N', 'Y'], list: ['Tab', 'View'], pause: ['Esc', 'Menu'], read: ['Space', 'B'] }

// ---------- drawings: cut paper, ink outline ----------
const INK = '#231a17', svg = (body, cls, box = '0 0 100 100') => `<svg class="${cls}" viewBox="${box}" aria-hidden="true" focusable="false">${body}</svg>`
const p = (d, f = 'none', x = '') => `<path d="${d}" fill="${f}" ${x}/>`, c = (x, y, r, f, e = '') => `<circle cx="${x}" cy="${y}" r="${r}" fill="${f}" ${e}/>`, NO = 'stroke="none"'
const eye = (x, y, r = 6, dx = 0, dy = 0, f = '#fbf4e2') => c(x, y, r, f) + c(x + dx, y + dy, r * .36, INK, NO)
const brows = (y, a, b = 100 - a, w = 7) => p(`M${a - w} ${y - 5}L${a + w} ${y + 1}M${b + w} ${y - 5}L${b - w} ${y + 1}`, 'none', 'stroke-width="5"')
// hair as fat as fingers, each tuft with its own outline
const fat = (d, f, w = 9) => p(d, 'none', `stroke-width="${w + 5.5}"`) + p(d, 'none', `stroke="${f}" stroke-width="${w}"`), tufts = (l, f, w) => l.map(d => fat(d, f, w)).join('')
const snake = (d, x, y, f) => fat(d, f, 7) + c(x, y, 6.5, f) + c(x - 2.4, y - 1.2, 1.8, '#f4e8cf', NO) + c(x + 2.6, y - 1.2, 1.8, '#f4e8cf', NO) + c(x - 2.2, y - .8, .9, INK, NO) + c(x + 2.8, y - .8, .9, INK, NO)
const block = (d, f, g) => p(d, f) + p(g, 'none', 'stroke="#514c5e" stroke-width="2"'), curl = (x, y, n, r, f, dx = 0) => Array.from({ length: n }, (_, i) => c(x + dx * i, y + i * r * 1.15, r, f)).join('')
// a tired eye: the lid covers the upper half
const sleepy = (x, y, r, lid, f) => eye(x, y, r, 0, r * .3, f) + p(`M${x - r} ${y}a${r} ${r} 0 0 1 ${2 * r} 0z`, lid)
const sad = (y, a, b = 100 - a, w = 6) => p(`M${a - w} ${y + 3}Q${a} ${y - 3} ${a + w} ${y - 3}M${b + w} ${y + 3}Q${b} ${y - 3} ${b - w} ${y - 3}`, 'none', 'stroke-width="4.5"')
const DRAW = {
  frank: (h, s, a) => block('M31 25L9 37l7 17 15-7z', h, 'M26 34l-10 6M27 40l-8 5') + block('M69 25l22 12-7 17-15-7z', h, 'M74 34l10 6M73 40l8 5') + p('M12 60h14v9H12zM74 60h14v9H74z', '#c9973a') + p('M10 57h6v15h-6zM84 57h6v15h-6z', '#c9973a') + p('M28 30h44l4 32q2 25-26 25T24 62z', s) + block('M28 33L20 9l15-4 4 28z', h, 'M27 12l4 17') + block('M72 33l8-24-15-4-4 28z', h, 'M73 12l-4 17') + block('M37 33L34 4l16-2v31z', h, 'M41 8l1 21') + block('M50 33V2l16 2-3 29z', h, 'M59 8l-1 21') + p('M29 38q21 5 42 0M35 35v7M44 36.5v7M53 36.500v7M62 35.500v7', 'none', 'stroke="#c9b26a" stroke-width="2.6"') + eye(38, 54, 8.5, 1, 1) + eye(62, 54, 6.4, -1, 1) + (a ? brows(44, 38, 62) + p('M35 74l5-4 5 4 5-4 5 4 5-4 5 4', 'none') + p('M8 49l-4-7 7 1-3-8M92 49l4-7-7 1 3-8', 'none', 'stroke="#58b7e0" stroke-width="3"') : p('M30 44q7-6 15-1M57 47q5-3 10 1', 'none', 'stroke-width="4.5"') + p('M34 71q16 9 32-1', 'none')),
  medusa: (h, s, a) => snake('M30 40Q10 40 9 54', 9, 55, h) + snake('M70 40Q90 40 91 54', 91, 55, h) + snake('M28 52Q16 62 18 76', 18, 77, h) + snake('M72 52Q84 62 82 76', 82, 77, h) + snake('M34 30Q14 30 14 18', 14, 18, h) + snake('M66 30Q86 30 86 18', 86, 18, h) + p('M43 78h14v20H43z', s) + p('M50 24q23 0 23 26-2 26-23 36-21-10-23-36 0-26 23-26z', s) + snake('M44 28Q32 22 36 10', 36, 10, h) + snake('M56 28Q68 22 62 9', 62, 9, h) + p('M28 38Q36 22 50 22t22 16Q62 30 50 31T28 38z', h) + p('M24 45h52v13H24z', INK) + (a ? p('M32 51.500h9M59 51.500h9', 'none', 'stroke="#ffd37a" stroke-width="4.500"') : '') + p('M41 72q4-4 9-1 5-3 9 1-9 9-18 0z', '#6e3150') + [38, 46, 54, 62].map(x => c(x, 93 + (x > 40 && x < 60 ? 2 : 0), 4, '#f4e8cf', 'stroke-width="2.4"')).join(''),
  count: (h, s, a) => p('M50 98L6 52Q16 60 30 56l4 42zM50 98l44-46q-10 8-24 4l-4 42z', '#2a262e') + p('M36 98l14-12 14 12z', '#5f3558') + p('M33 44L20 32l7 22zM67 44l13-12-7 22z', s) + p('M50 24q19 0 18 26-1 22-9 40-9 6-18 0-8-18-9-40-1-26 18-26z', s) + p('M36 20l-6-12 11 5 3-9 7 7 7-8 3 9 10-5-5 13z', h) + p('M31 47q-6-32 19-34 25 2 19 34-2-12-9-17l-10 9-10-9q-7 5-9 17z', h) + p('M41 20q-5 4-6 10M50 18v13M59 20q5 4 6 10', 'none', 'stroke="#5d5670" stroke-width="2.2"') + (a ? eye(41, 50, 6.4, 0, 0, '#ffe9a8') + eye(59, 50, 6.4, 0, 0, '#ffe9a8') + brows(42, 41, 59, 6) : sleepy(41, 50, 6.2, '#a394b3') + sleepy(59, 50, 6.2, '#a394b3') + sad(40, 41, 59, 5)) + p('M49 54q-6 14 3 15', 'none', 'stroke-width="2.6"') + p('M41 77q9 4 18 0', 'none') + p('M51 78l3 12 3.500-12z', '#fbf4e2', 'stroke-width="2.200"') + (a ? p('M44 78l1.500 5 2-5z', '#fbf4e2', 'stroke-width="2"') : ''),
  wolf: (h, s, a) => p('M20 98q2-14 30-14t30 14z', '#5d6f92') + p('M24 42L16 8l26 16zM76 42L84 8 58 24z', s) + p('M27 32l-5-16 13 8zM73 32l5-16-13 8z', '#c9837c', 'stroke-width="2.200"') + p('M50 18l8 4 10-1 5 9 9 5-1 10 6 8-6 8-1 10-9 4-6 8-9-1-6 5-6-5-9 1-6-8-9-4-1-10-6-8 6-8-1-10 9-5 5-9 10 1z', s) + tufts(['M50 24Q44 14 36 18', 'M52 24Q56 12 64 18', 'M48 26Q50 16 50 14'], h, 7) + eye(37, 46, 8, 1, 1) + eye(63, 46, 8, -1, 1) + (a ? brows(36, 37) : sad(34, 37)) + p('M42 57q8-6 16 0-1 8-8 9-7-1-8-9z', INK) + (a ? p('M31 70q19-7 38 0-4 16-19 16T31 70z', '#4a2230') + p('M36 69l3 7 4-8zM64 69l-3 7-4-8z', '#fbf4e2', 'stroke-width="2.200"') : p('M31 69q19 12 38 0-5 11-19 11T31 69z', '#4a2230', 'stroke-width="2.600"') + p('M38 73v5h5v-4M46 75v5h7v-5M57 75v4h5v-5', '#fbf4e2', 'stroke-width="1.800"')),
  nana: (h, s, a) => p('M8 98Q12 74 50 74t42 24z', '#8a6ba0') + p('M18 90l5 8M34 82l6 10M50 80v12M66 82l-6 10M82 90l-5 8', 'none', 'stroke="#6b4f82" stroke-width="3"') + c(50, 13, 11, h) + p('M20 50Q10 44 18 34 18 20 34 22q16-10 32 0 16-2 16 12 8 10-2 16 6 12-6 14H26q-12-2-6-14z', h) + p('M50 30q26 1 26 26-2 24-26 24T24 56q0-25 26-26z', s) + p('M27 44q8-14 23-14t23 14Q62 38 50 38t-23 6z', h) + c(38, 54, 10.500, '#eef4f8') + c(62, 54, 10.500, '#eef4f8') + p('M48.500 53q1.500-1.500 3 0', 'none') + c(39, 55, 4.600, '#2f5866', 'stroke-width="2"') + c(61, 55, 4.600, '#2f5866', 'stroke-width="2"') + c(37.500, 53.500, 1.300, '#fff', NO) + c(59.500, 53.500, 1.300, '#fff', NO) + (a ? brows(40, 38) + p('M41 74q9-6 18 0', 'none') : p('M40 70q10 7 20 0', 'none')) + c(28, 68, 4, '#e2a9a4', NO) + c(72, 68, 4, '#e2a9a4', NO),
  doll: (h, s, a) => p('M22 98q2-14 28-14t28 14z', '#7d9cc4') + p('M34 90q16 10 32 0l-4-7H38z', '#f4e8cf') + [30, 40, 50, 60, 70].map((x, i) => c(x, [19, 12, 10, 12, 19][i], 9, h)).join('') + curl(20, 28, 6, 8.5, h, -.6) + curl(80, 28, 6, 8.5, h, .6) + curl(28, 40, 5, 7.5, h) + curl(72, 40, 5, 7.5, h) + p('M50 20q25 1 25 30-2 28-25 35-23-7-25-35 0-29 25-30z', s) + [[30, 34, 7], [70, 34, 7], [37, 27, 7.5], [63, 27, 7.5], [45.5, 24, 7.5], [54.5, 24, 7.5]].map(([x, y, r]) => c(x, y, r, h)).join('') + [39, 61].map(x => c(x, 53, 8.500, '#f7f2e6') + c(x, 53, 5.400, '#3f7d86', 'stroke-width="2"') + c(x, 53, 2.200, INK, NO)).join('') + p('M64 66l8-3-1 9-7 4-5-4z', '#5a3320', 'stroke-width="2.200"') + p('M64 66l-7-4M59 72l-6 1M70 63l1-6', 'none', 'stroke-width="1.800"') + (a ? brows(42, 39) + p('M42 76q7-5 13 0', 'none') : p('M44 75h10', 'none')),
  bog: (h, s, a) => p('M27 24V6M25 6h4v11h-4z', '#7a4c2c', 'stroke-width="3.200"') + p('M68 22L78 4l2 5-6 16z', '#6f9a4c') + p('M10 98Q8 40 50 24q42 16 40 74z', s) + tufts(['M40 24Q18 34 14 72', 'M60 24Q82 34 86 72', 'M46 22Q28 28 24 52', 'M54 22Q72 28 76 52', 'M48 21Q42 26 40 34', 'M52 21Q58 26 60 34'], h) + eye(36, 47, 8, 1, 0, '#f0dc7a') + eye(64, 47, 8, -1, 0, '#f0dc7a') + (a ? brows(36, 36) : '') + p('M20 72q6-15 30-14 24-1 30 14-4 18-30 18T20 72z', '#9a6a4c') + p('M27 73q7-8 23-7 16-1 23 7-5 10-23 10t-23-10z', '#3b1d1c') + p('M36 68l2 6 5-1v-6zM58 67l1 6 5 1 1-6zM44 83v-5h5v5z', '#f4e8cf', 'stroke-width="2"') + p('M31 90q-3 5 0 8M69 90q3 5 0 8', 'none', 'stroke="#b6c455" stroke-width="5"'),
  banshee: (h, s, a) => tufts(['M34 26Q12 34 13 64', 'M66 26Q88 34 87 64', 'M34 22Q18 22 10 38', 'M66 22Q82 22 90 38', 'M40 18Q28 6 17 17', 'M60 18Q72 6 83 17', 'M47 18Q42 7 33 9.5', 'M53 18Q58 7 67 9.5'], h) + p('M50 14q23 2 25 34v24H25V48q2-32 25-34z', s) + tufts(['M50 14Q38 12 32 22', 'M50 14Q62 12 68 22'], h) + p('M20 30l8-5M80 30l-8-5', 'none', 'stroke-width="6"') + p('M26 25Q50 11 74 25q5 16-9 17-9 0-15-6-6 6-15 6-14-1-9-17z', '#a6dcc2') + p('M33 28q5 5 11 0M56 28q5 5 11 0M35 32l-1 3M38.500 33v3M42 32l1 3M58 32l-1 3M61.500 33v3M65 32l1 3', 'none', 'stroke-width="2.200"') + (a ? eye(39, 52, 7, 0, 0) + eye(61, 52, 7, 0, 0) + p('M22 74q0-10 28-10t28 10q0 23-28 23T22 74z', s) + p('M29 76q3-6 21-6t21 6q-3 15-21 15T29 76z', '#4a2230') : p('M32 50q7 6 14 0M54 50q7 6 14 0', 'none', 'stroke-width="3.600"') + p('M18 70q12-7 32-5t34-2q4 34-34 34T18 70z', s) + p('M24 71q28 3 54-5', 'none')) + p('M30 71l1-9 7 1 1 9zM64 69l0-9 7-1 2 8z', '#f4e8cf', 'stroke-width="2.200"'),
  death: (h, s, a) => p('M20 98q4-16 30-16t30 16z', '#35415a') + p('M42 84l8 14 8-14z', '#f4e8cf', 'stroke-width="2.400"') + p('M50 14q32 6 32 42 0 20-14 32H32Q18 76 18 56q0-36 32-42z', '#35415a') + p('M50 22q24 2 24 34 0 16-10 26H36Q26 72 26 56q0-32 24-34z', '#20202b') + p('M41 24Q34 14 32 4M50 22V2M59 24Q66 14 68 4', 'none', 'stroke-width="6"') + p('M41 24Q34 14 32 4M50 22V2M59 24Q66 14 68 4', 'none', `stroke="${h}" stroke-width="2.400"`) + p('M50 24q22 1 22 25 0 12-8 16v14H36V65q-8-4-8-16 0-24 22-25z', s) + c(40, 49, 8, INK) + c(60, 49, 8, INK) + c(38, 46.500, 2.200, a ? '#ff8a5c' : '#fff', NO) + c(58, 46.500, 2.200, a ? '#ff8a5c' : '#fff', NO) + (a ? brows(38, 40, 60, 6) : '') + p('M50 58l-4 7h8z', INK, NO) + p('M37 71h26M43.500 68v10M50 68v10M56.500 68v10', 'none', 'stroke-width="2.200"') }
const bust = (s, ap, shirt) => p('M42 66h16v14H42z', s) + p('M8 100q2-23 28-26l14 8 14-8q26 3 28 26z', shirt) + p('M32 100V80l6-7 5 8h14l5-8 6 7v20z', ap)
const STYLIST = [
  ap => c(50, 12, 13, '#4a2a20') + p('M22 46Q18 18 50 17t28 29l-4 22H26z', '#4a2a20') + bust('#d9a27c', ap, '#efe2c6') + p('M50 24q24 0 23 24-2 24-23 26-21-2-23-26 0-24 23-24z', '#d9a27c') + p('M25 42q1-22 25-22t25 22q-9-11-25-11t-25 11z', '#f0dcae') + p('M34 27l3 6M46 23v6M58 23l-1 6M68 28l-4 6', 'none', `stroke="${ap}" stroke-width="4"`) + eye(40, 47, 5, 1, 0) + eye(60, 47, 5, -1, 0) + p('M41 60q9 9 18 0z', '#8c2b33') + c(27, 58, 3.6, '#e0a52e') + c(73, 58, 3.6, '#e0a52e'),
  ap => bust('#a8714d', ap, '#d8cdb4') + p('M26 48h-6q-2 9 6 11zM74 48h6q2 9-6 11z', '#a8714d') + p('M50 12q26 1 26 34-1 27-26 30-25-3-26-30 0-33 26-34z', '#a8714d') + p('M33 24q8-7 16-6', 'none', 'stroke="#d6a47f" stroke-width="4"') + eye(40, 44, 5, 1, 0) + eye(60, 44, 5, -1, 0) + p('M32 35h14M54 35h14', 'none', 'stroke-width="5.5"') + p('M50 56q-6-5-13 0-7 6-15 3 5 11 17 9 7-1 11-6 4 5 11 6 12 2 17-9-8 3-15-3-7-5-13 0z', '#2c1d18'),
  ap => p('M18 66Q12 12 50 11t32 55l-10 5H28z', '#1f1b22') + bust('#efc6a4', ap, '#c9d6c8') + p('M50 22q22 0 22 25-1 25-22 28-21-3-22-28 0-25 22-25z', '#efc6a4') + p('M26 45V24q24-15 48 0v21q-6-8-7-12H33q-1 4-7 12z', '#1f1b22') + c(39, 49, 9, '#f7efdc') + c(61, 49, 9, '#f7efdc') + c(40, 49, 2.6, INK, NO) + c(60, 49, 2.6, INK, NO) + p('M48 48h4', 'none') + p('M43 65q7 4 14-1', 'none'),
  ap => bust('#e4b08e', ap, '#34313a') + p('M50 24q23 0 23 25-1 25-23 27-22-2-23-27 0-25 23-25z', '#e4b08e') + p('M26 44Q20 34 26 30 18 18 32 20 32 6 46 14 54 2 62 14 76 8 73 22q12 2 4 11 3 6-3 11-4-9-10-11-14 4-28-1-7 4-10 12z', '#c4622d') + eye(40, 49, 5, 0, 0) + eye(60, 49, 5, 0, 0) + p('M42 62q9 7 17-2', 'none') + c(33, 58, 1.4, '#a35c3a', NO) + c(37, 60, 1.4, '#a35c3a', NO) + c(63, 60, 1.4, '#a35c3a', NO) + c(67, 58, 1.4, '#a35c3a', NO) + c(73, 55, 3, '#b9b7a8')]
const G = `<g stroke="${INK}" stroke-width="3.2" stroke-linejoin="round" stroke-linecap="round">`
export const face = (kind, angry = false, cls = '') => MONSTERS[kind] ? svg(G + DRAW[kind](MONSTERS[kind].hair, MONSTERS[kind].skin, angry) + '</g>', 'face ' + cls) : unknown(cls)
export const unknown = (cls = '') => svg(G + p('M50 12q30 1 30 38 0 24 12 48H8q12-24 12-48 0-37 30-38z', '#5a463b') + p('M38 42q1-13 13-13t12 11q0 8-8 11-5 3-5 9', 'none', 'stroke="#f4e8cf" stroke-width="7"') + c(50, 74, 4.6, '#f4e8cf', NO) + '</g>', 'face ' + cls)
export const lookOf = v => LOOKS[v | 0] || LOOKS[0]
export const stylist = (look, cls = '') => svg(G + STYLIST[lookOf(look).id](lookOf(look).apron) + '</g>', 'face ' + cls)
const ICON = {
  scissors: 'M6.2 14.2a3.6 3.6 0 1 0 3.3 5l2.5-4 2.5 4a3.6 3.6 0 1 0 3.3-5 3.500 3.500 0 0 0-1.700.200L13.500 12 18.500 2.500 16.500 2 12 9.600 7.500 2l-2 .500L10.500 12l-2.600 2.400a3.500 3.500 0 0 0-1.700-.200zM6.200 16.300a1.500 1.500 0 1 1 0 3 1.500 1.500 0 0 1 0-3zm11.600 0a1.500 1.500 0 1 1 0 3 1.500 1.500 0 0 1 0-3z',
  tonic: 'M9.500 1.500h5V6l3 3.500V21a1.500 1.500 0 0 1-1.500 1.500H8A1.500 1.500 0 0 1 6.500 21V9.500l3-3.500zM8.700 12v6h6.600v-6z', dye: 'M2 5h14l3 1.500H22v3h-3L16 11h-3l1.500 3H12l-1 .500L13 22H7.500L5 11H2zM6 12.500zM15.500 12.500h4.500V21h-4.500z',
  dryer: 'M9 3a6 6 0 0 1 4.700 2.200L22 4v10l-8.300-1.200A6 6 0 0 1 12 14.300L13.500 22H8l-1.500-7.500A6 6 0 0 1 9 3zm0 3.500a2.500 2.500 0 1 0 0 5 2.500 2.500 0 0 0 0-5z',
  mic: 'M12 1.500a3.700 3.700 0 0 1 3.700 3.700v6a3.700 3.700 0 0 1-7.400 0v-6A3.700 3.700 0 0 1 12 1.500zM5 10.500h2.200a4.800 4.800 0 0 0 9.600 0H19a7 7 0 0 1-5.900 6.900v2.900H17v2.200H7v-2.200h3.900v-2.900A7 7 0 0 1 5 10.500z',
  micoff: 'M12 1.500a3.700 3.700 0 0 1 3.700 3.700v5L9 3.200a3.700 3.700 0 0 1 3-1.700zM8.300 8.500l6 6a3.700 3.700 0 0 1-6-3.300zM5 10.500h2.200a4.800 4.800 0 0 0 7.500 4l1.600 1.600a7 7 0 0 1-3.200 1.300v2.900H17v2.200H7v-2.200h3.900v-2.900A7 7 0 0 1 5 10.500zM3.600 2L22 20.400 20.400 22 2 3.600z',
  sound: 'M2 8.500h4.500L13 3v18l-6.500-5.500H2zM15.300 8.600a4.700 4.700 0 0 1 0 6.800l1.500 1.700a7 7 0 0 0 0-10.200zM18.300 5.300a9.300 9.300 0 0 1 0 13.400l1.500 1.700a11.600 11.600 0 0 0 0-16.800z', soundoff: 'M2 8.500h4.500L13 3v18l-6.500-5.500H2zM16.300 7.800l2.500 2.500 2.500-2.500 1.700 1.700-2.500 2.500 2.500 2.500-1.700 1.700-2.500-2.500-2.500 2.500-1.700-1.700 2.500-2.500-2.500-2.500z',
  star: 'M12 1.500l3.100 7 7.400.700-5.600 5 1.700 7.300L12 17.600l-6.600 3.900 1.700-7.300-5.600-5 7.400-.700z', lock: 'M7 10V7a5 5 0 0 1 10 0v3h2v12H5V10zm2.500 0h5V7a2.500 2.500 0 0 0-5 0zM12 13.500a1.800 1.800 0 0 0-1 3.300V19h2v-2.200a1.800 1.800 0 0 0-1-3.300z',
  hand: 'M10 11V3.200a1.700 1.700 0 0 1 3.400 0V9.500l5.600 1.400a2 2 0 0 1 1.500 2.200L19.600 19a4 4 0 0 1-4 3.500h-3.200a4 4 0 0 1-3-1.300L3.700 15a1.600 1.600 0 0 1 2.200-2.300L10 16z', check: 'M3 12.500l3-3 4 4L18.500 4l3 2.800L10.200 19.500z', cross: 'M5 2.500l7 7 7-7L21.500 5l-7 7 7 7-2.500 2.500-7-7-7 7L2.500 19l7-7-7-7z',
  eye: 'M12 4.500c5 0 9 3.500 11 7.500-2 4-6 7.500-11 7.500S3 16 1 12c2-4 6-7.500 11-7.500zm0 2.800a4.700 4.700 0 1 0 0 9.400 4.700 4.700 0 0 0 0-9.400zm0 2.400a2.300 2.300 0 1 1 0 4.600 2.300 2.300 0 0 1 0-4.600z',
  install: 'M10 2h4v8h4.500L12 16.500 5.500 10H10zM3 15h2.500v4.500h13V15H21v7H3z', phone: 'M3 6h18a1.500 1.500 0 0 1 1.500 1.500v9A1.500 1.500 0 0 1 21 18H3a1.500 1.500 0 0 1-1.500-1.500v-9A1.500 1.500 0 0 1 3 6zM5 8.200v7.600h13V8.200zm15 2.600v2.400h1v-2.400z', book: 'M3 3h7a2 2 0 0 1 2 2 2 2 0 0 1 2-2h7v16h-7a2 2 0 0 0-2 2 2 2 0 0 0-2-2H3zM5.500 6v2H10V6zm0 4v2H10v-2zM14 6v2h4.500V6zm0 4v2h4.500v-2z', pause: 'M5 3h5v18H5zM14 3h5v18h-5z', say: 'M2 3h20v14h-9l-6 5v-5H2zM6 7v2.200h12V7zm0 4v2.200h8V11z', pin: 'M12 1.500a7.500 7.500 0 0 1 7.500 7.500c0 5-4.500 9-7.500 13.500C9 18 4.500 14 4.500 9A7.500 7.500 0 0 1 12 1.500zm0 4.500a3 3 0 1 0 0 6 3 3 0 0 0 0-6z',
  key: 'M8 6a6 6 0 0 1 5.700 4.200H23v3.600h-2.500V17H17v-3.200h-3.300A6 6 0 1 1 8 6zm0 3.700a2.300 2.300 0 1 0 0 4.600 2.300 2.300 0 0 0 0-4.600z', arrow: 'M13 3l9 9-9 9v-5.500H2v-7h11z', mouse: 'M12 1.500c4 0 6.500 2.800 6.500 6.500v8c0 3.700-2.500 6.500-6.500 6.500S5.500 19.700 5.500 16V8c0-3.700 2.500-6.500 6.500-6.500zM7.500 11v5c0 2.700 1.800 4.500 4.500 4.500s4.500-1.800 4.500-4.500v-5zM13 3.600V9h3.500V8c0-2.400-1.300-4-3.500-4.400z' }
export const icon = (n, cls = '') => svg(`<path fill="currentColor" fill-rule="evenodd" d="${ICON[n] || ''}"/>`, 'icon ' + cls, '0 0 24 24')
// a strike is a broken comb
export const comb = broken => svg(broken ? '<g fill="currentColor"><path transform="rotate(-9 12 12)" d="M1 5h20l-3 6 2 3-2 1H16v8h-2.500v-8h-2v8H9v-8H7v8H4.500v-8H2.500v8H1z"/><path transform="rotate(12 34 12) translate(1 2)" d="M25 5h21v18h-1.800v-8h-2v8h-2.500v-8h-2v8h-2.500v-8h-2v8h-2.500v-8h-2v8h-2.700l1-8-2-3z"/></g>' : '<path fill="currentColor" d="M1 5h46v18h-1.800v-8h-2v8h-2.500v-8h-2v8h-2.500v-8h-2v8h-2.500v-8h-2v8h-2.500v-8h-2v8h-2.500v-8h-2v8h-2.500v-8h-2v8H16v-8h-2v8h-2.500v-8h-2v8H7v-8H5v8H1z"/>', 'comb' + (broken ? ' broken' : ''), '0 0 48 28')
const FINGER = { fire: 'scissors', use: 'hand', other: 'arrow', color: 'dye', ping: 'pin', talk: 'mic', mute: 'mic', sound: 'sound', list: 'book', pause: 'pause', read: 'check' }
export const key = (n, pad) => { if (dev.touch && !pad) return FINGER[n] ? `<kbd class="kc">${icon(n === 'fire' ? dev.tool || 'scissors' : FINGER[n], n === 'other' ? 'flip' : '')}</kbd>` : ''; const k = (KEYS[n] || [n, n])[pad ? 1 : 0] || (KEYS[n] || [n])[0]; return `<kbd class="kc">${n === 'fire' && !pad ? icon('mouse') : esc(has(k) ? tr(k) : k)}</kbd>` }
export const stars = (n, of = 3) => `<span class="stars" role="img" aria-label="${T('{a} of {b} stars', { a: n | 0, b: of })}">${Array.from({ length: of }, (_, i) => icon('star', i < n ? 'on' : 'off')).join('')}</span>`

// ---------- words ----------
const ACT = { frank: { cue: 'Sparks', live: 'Do not cut' }, medusa: { cue: 'Look away' }, count: { rage: 'Mirror away' }, wolf: { cue: 'Wind', grow: 'Close blinds' }, nana: { offended: 'Lights off' }, doll: { cue: 'Look at her', live: 'Look at her' }, banshee: { cue: 'Run away', live: 'Run away' }, death: { cue: 'Hurry' } }
export const stampOf = g => g.st === 'sit' && ACT[g.kind]?.[g.act] || ''
const CAUSE = { stone: 'You looked at her face. Now you are stone.', shock: 'You cut while the bolts were live.', bite: 'Somebody took a bite of you.', throw: 'Nana Boo hit you with a flower pot.', grab: 'Nobody looked at Dolly, so she got you.', scream: 'Sheila woke up and screamed.' }
const GRADE = { adores: ['Adored', 'adores it'], fine: ['Fine', 'says it is fine'], hates: ['Hated', 'hates it'], strike: ['Strike', 'walks out'] }
export const gradeWord = g => tr((GRADE[g] || GRADE.fine)[0])

// ---------- the screen ----------
// Stone: per side three slabs with a broken edge. The level (--s1 to --s3) pushes them in, nothing gets repainted.
let seed = 7; const rnd = () => (seed = seed * 16807 % 2147483647) / 2147483647
const slab = (side, layer) => {
  const pts = [], n = side === 't' || side === 'b' ? 11 : 7; for (let i = 0; i <= n; i++) pts.push([i / n * 100, 62 + rnd() * 24 + (i % 2) * 14 - layer * 3]); pts[0][1] = pts[n][1] = 100
  const at = { t: (a, d) => [a, d], b: (a, d) => [a, 100 - d], l: (a, d) => [d, a], r: (a, d) => [100 - d, a] }[side], v = `var(--s${layer + 1})`, k = [0, 12, 24][layer], move = { t: `0,calc((${v} - 1) * 100% - ${k}%)`, b: `0,calc((1 - ${v}) * 100% + ${k}%)`, l: `calc((${v} - 1) * 100% - ${k}%),0`, r: `calc((1 - ${v}) * 100% + ${k}%),0` }[side]
  return `<i style="clip-path:polygon(${[at(0, 0), ...pts.map(([a, d]) => at(a, d)), at(100, 0)].map(q => q.map(x => x.toFixed(1) + '%').join(' ')).join(',')});transform:translate(${move})"></i>` }
const HTML = `
<div class="hs" aria-hidden="true">${['l', 'r', 't', 'b'].map(s => `<div class="hs-${s}">${[0, 1, 2].map(l => slab(s, l)).join('')}</div>`).join('')}</div>
<div class="h-frame">
  <div class="h-top"><div class="h-now"><ol class="h-steps" data-r="steps" hidden></ol><p class="h-goal" data-r="goal" role="status"></p></div><div class="h-noise" data-r="noise" hidden><span data-r="noiseT"></span><i class="h-teeth"><i data-r="noiseB"></i></i></div><div class="h-notes" data-r="notes" aria-live="polite"></div><div class="h-toast" data-r="toast" role="status"></div></div>
  <div class="h-money"><p class="h-clock"><b data-r="time"></b></p><p class="h-tips"><span data-r="tipsT"></span><b data-r="tips"></b></p><div class="h-combs" data-r="combs"></div><p class="h-snd" data-r="snd" hidden></p></div>
  <div class="h-tickets" data-r="tickets"></div>
  <div class="h-aim" data-r="aim"><svg class="h-ring" viewBox="0 0 64 64" aria-hidden="true"><circle cx="32" cy="32" r="26"/><circle data-r="ring" cx="32" cy="32" r="26" pathLength="100" stroke-dasharray="0 100"/></svg><i class="h-dot"></i><p data-r="aimT"></p><p class="h-aim2" data-r="aim2"></p><p class="h-aim3" data-r="aim3"></p></div>
  <div class="h-bubs" data-r="bubs"></div>
  <div class="h-wish" data-r="wish" hidden><h3 data-r="wishT"></h3><canvas data-r="wishC" width="640" height="400"></canvas><p data-r="wishN"></p><i class="h-parts"><i data-r="wishB"></i></i></div>
  <div class="h-friends" data-r="friends"></div>
  <div class="h-words" data-r="words" hidden>${WORDS.map((_, i) => `<span><b>${i + 1}</b><i></i></span>`).join('')}</div>
  <div class="h-tool"><div class="h-dyes" data-r="dyes" hidden>${COLORS.slice(1).map(k => `<span class="dye dye-${k.id}"><i></i><b></b></span>`).join('')}</div><div class="h-hold" data-r="holdT"><span class="h-toolI" data-r="toolI"></span><b data-r="toolN"></b></div><div class="h-keys" data-r="keys"></div></div>
  <div class="h-down" data-r="down" hidden><h2 data-r="downH"></h2><p data-r="downC"></p><p class="h-help" data-r="downW"></p><i class="h-bar"><i data-r="downB"></i></i></div>
  <div class="h-card" data-r="card" hidden role="status"></div>
  <div class="h-pings" data-r="pings" aria-hidden="true"><div class="h-go" data-r="go" hidden><b data-r="goT"></b>${icon('arrow')}</div></div>
  <div class="h-list" data-r="list" hidden></div>
</div>`

export function makeHud(root, { save, sound = () => { } }) {
  root.innerHTML = HTML; const R = {}; for (const e of root.querySelectorAll('[data-r]')) R[e.dataset.r] = e
  let st = null, me = null, my = '', pad = false, told = new Set(save.get('told', [])), queue = [], card = null, notes = [], pings = [], talk = {}, says = {}, bubs = [], bubT = 0, tickets = new Map(), numbers = new Map(), match = null, toastT = 0, listOn = false, dists = {}, lastStrikes = 0, padWas = false, learned = save.get('learned', 0), happy = new Set(save.get('done', [])), jobTold = false, wishKey = '', focus = null, toolWas = '', toolT = 0
  const now = () => performance.now() / 1000
  const txt = (e, v) => { if (e.$t !== v) { e.$t = v; e.textContent = v } }, html = (e, v) => { if (e.$h !== v) { e.$h = v; e.innerHTML = v } }, css = (e, k, v) => { const c = e.$c ||= {}; if (c[k] !== v) { c[k] = v; e.style.setProperty(k, v) } }
  const cls = (e, k, on) => { const c = e.$k ||= {}; on = !!on; if (c[k] !== on) { c[k] = on; e.classList.toggle(k, on) } }, hide = (e, on) => { on = !!on; if (e.$d !== on) { e.$d = on; e.hidden = on } }
  const again = (e, k) => { e.classList.remove(k); void e.offsetWidth; e.classList.add(k) }       // restarts a css animation
  // the full help: steps, arrow to the next place, what is wrong with each part. It ends after a few good haircuts, or never, or it is off
  // At first = the first good haircuts, and every kind of monster until it left happy once
  const learning = () => { const m = save.settings.guide, g = st?.guests?.find(g => g.id === st.who); return m === 'always' || m !== 'off' && (learned < LEARN || !!g && !happy.has(g.kind)) }
  const nameOf = id => st?.players?.[id]?.name || tr('A friend')

  function reset() { edges(); queue = []; card = null; hide(R.card, true); notes.forEach(n => n.el.remove()); notes = []; pings.forEach(n => n.el.remove()); pings = []; bubs.forEach(n => n.el.remove()); bubs = []; tickets.forEach(t => t.el.remove()); tickets.clear(); numbers.clear(); says = {}; dists = {}; lastStrikes = 0; hide(R.toast, true) }
  // the words that are written once and not every frame. Tickets come back by themselves in the next frame
  function fixed() { txt(R.tipsT, tr('Tips')); [...R.words.children].forEach((e, i) => { e.lastChild.textContent = tr(WORDS[i]) }); [...R.dyes.children].forEach((e, i) => { e.lastChild.textContent = tr(COLORS[i + 1].name) }); tickets.forEach(t => t.el.remove()); tickets.clear(); wishKey = ''; if (card) R.card.innerHTML = cardHtml(card.k) }
  fixed(); onLang(fixed)
  // the picture of the wish hangs right under the tickets, so everything about the customers is one column
  new ResizeObserver(() => css(R.wish, '--below', R.tickets.offsetTop + R.tickets.offsetHeight + 'px')).observe(R.tickets)
  // with fingers the wish picture hangs under time, tips and strikes, and on a phone the rule card hangs under the goal line. Both grow with their texts
  { const money = root.querySelector('.h-money'), now = root.querySelector('.h-now'), low = (e, name, to) => new ResizeObserver(() => { const b = e.getBoundingClientRect(); if (b.height) css(to, name, Math.ceil(b.bottom - root.getBoundingClientRect().top) + 'px') }).observe(e); low(money, '--money', R.wish); low(now, '--goal', R.card) }
  function note(h, kind = '', secs = 2.6) {
    const el = document.createElement('p'); el.className = 'h-note ' + kind; el.innerHTML = h; R.notes.append(el); notes.push({ el, t: now() + secs }); if (notes.length > 2) notes.shift().el.remove() }
  function toast(text, secs = 2.2) { txt(R.toast, say(String(text))); hide(R.toast, false); again(R.toast, 'pop'); toastT = now() + secs }
  function word(id, w) { if (!WORDS[w]) return; const l = st?.players?.[id]?.look; note(`<span style="--ap:${lookOf(l).apron}">${esc(id === my ? tr('You') : nameOf(id))}</span><b>${esc(tr(WORDS[w]))}</b>`, 'say'); says[id] = { w: WORDS[w], t: now() + 2.6 } }

  // ---------- rule card: once per kind, 6 seconds or a key ----------
  function askCard(kind) { if (!MONSTERS[kind] || told.has(kind)) return; told.add(kind); save.set('told', [...told]); queue.push(kind) }
  function cards(t) {
    if (!card && queue.length && queue[0] === 'job') { queue.shift(); card = { k: 'job', end: t + 20 }; cls(R.card, 'job', true); R.card.innerHTML = cardHtml('job'); hide(R.card, false); again(R.card, 'slide'); sound('paper') }
    if (!card && queue.length) { const k = queue.shift(); card = { k, end: t + 6 }; cls(R.card, 'job', false); R.card.innerHTML = cardHtml(k); hide(R.card, false); again(R.card, 'slide'); sound('paper') }
    if (card && t > card.end) closeCard()
  }
  const cardHtml = k => { if (k === 'job') return jobCard(Object.keys(st.players).length > 1); const m = MONSTERS[k]; return `<div class="h-cardF">${face(k)}</div><span class="h-cardN">${tr('New customer')}</span><h2>${esc(tr(m.name))}</h2><p class="h-cardR">${esc(tr(m.rule))}</p><p>${esc(say(m.long))}</p><footer>${key('read', pad)}<span>${tr('Got it')}</span><span class="h-again">${key('list', pad)} ${tr('rules')}</span><i class="h-bar"><i></i></i></footer>` }
  const jobCard = team => `<h2>${tr('Your job tonight')}</h2><ol><li>${icon('eye')}<b>${tr('See the card')}</b><span>${tr(team ? 'One of you reads it in the back room.' : 'It hangs in the back room.')}</span></li><li>${icon('scissors')}<b>${tr('Cut the same')}</b><span>${tr(team ? 'The other one cuts. Shout what you see.' : 'Cut until the hair looks like the card.')}</span></li><li>${key('use', pad)}<b>${tr('Finish')}</b><span>${T('Hold {key} at the customer.', { key: keyName('use', pad) })}</span></li></ol><footer>${key('read', pad)}<span>${tr('Got it')}</span><i class="h-bar"><i></i></i></footer>`
  R.card.addEventListener('pointerdown', e => { if (e.target.closest('footer')) { e.preventDefault(); closeCard() } })      // only a finger gets here, for the mouse the HUD is glass
  function closeCard() { if (!card) return false; card = null; hide(R.card, true); return true }

  // ---------- one ticket per customer ----------
  function ticket(g, t) {
    let k = tickets.get(g.id); if (!k) {
      const el = document.createElement('article'), m = MONSTERS[g.kind]; if (!m) return; numbers.has(g.id) || numbers.set(g.id, numbers.size + 1); el.className = 'h-tk'
      el.innerHTML = `<span class="h-tkF"></span><h3>${esc(tr(m.name))}</h3><p></p><b class="h-tkC">${esc(g.chair)}</b><em class="h-tkV"></em><i class="h-pat"><i></i></i><span class="h-tkS stamp" hidden></span>`; R.tickets.append(el)
      const q = s => el.querySelector(s); tickets.set(g.id, k = { el, face: q('.h-tkF'), rule: q('p'), verdict: q('.h-tkV'), chair: q('.h-tkC'), pat: q('.h-pat i'), stamp: q('.h-tkS'), end: 0 }) }
    k.seen = t; if (k.end) return; if (g.st === 'out') return stampTicket(g.id, tr('Strike'), false); const m = MONSTERS[g.kind], left = g.left / (g.patience || 1), hot = g.mood > .55 || /^(live|rage|grow|offended)$/.test(g.act) || g.st === 'loose', s = tr(stampOf(g))
    html(k.face, face(g.kind, hot)); txt(k.chair, g.st === 'loose' ? '!' : g.chair || ''); txt(k.rule, g.st === 'in' ? T('Walks to chair {k}.', { k: g.chair }) : g.st === 'loose' && g.kind === 'doll' ? T('Look at her and press {key}.', { key: keyName('use', pad) }) : g.kind === 'death' ? T('{n} seconds. One hair.', { n: Math.max(0, Math.ceil(g.left)) }) : tr(m.rule))
    const v = g.kind === 'death' || g.known === undefined ? null : g.known ? VERDICT[g.now] || VERDICT.strike : ['Card not seen yet', 0]; const mine = focus?.id === g.id, pic = st.solo && save.settings.guide !== 'off'; hide(k.rule, !(mine || g.st === 'loose' || g.kind === 'death')); txt(k.verdict, v ? tr(v[0]) : ''); hide(k.verdict, !v || v[1] < 1 && (pic || !mine) || v[1] > 1 && mine && !R.wish.hidden);      // "not ready" is no news alone, the picture under the ticket counts the right parts
    cls(k.verdict, 'mid', v?.[1] === 1); cls(k.verdict, 'top', v?.[1] === 2)
    css(k.pat, 'width', Math.ceil(clamp(left) * 10) * 10 + '%'); cls(k.el, 'low', left < .3); cls(k.el, 'hot', hot); cls(k.el, 'warm', !hot && g.mood > .25); txt(k.stamp, s); hide(k.stamp, !s); cls(k.el, 'act', s) }
  function stampTicket(id, word, good) { const k = tickets.get(id); if (!k) return; k.end = now() + 2.4; txt(k.stamp, word); hide(k.stamp, false); cls(k.el, 'act', false); k.el.classList.add('done', good ? 'good' : 'bad'); again(k.stamp, 'hit') }

  // ---------- pings: a hand where the friend points, on the edge when it is outside the picture ----------
  function ping(e) { const el = document.createElement('div'); el.className = 'h-ping'; el.style.setProperty('--ap', lookOf(st?.players?.[e.p]?.look).apron); el.innerHTML = `${icon('hand')}<span>${esc(e.p === my ? tr('You') : nameOf(e.p))}</span>`; R.pings.append(el); pings.push({ el, p: e, t: now() + 4 }); if (pings.length > 4) pings.shift().el.remove() }
  // the camera of an iPhone eats a strip at the left or right side, an arrow may not hide under it
  const safe = [0, 0], edges = () => { const c = getComputedStyle(R.pings); safe[0] = parseFloat(c.paddingLeft) || 0; safe[1] = parseFloat(c.paddingRight) || 0 }; addEventListener('resize', edges)
  // where a point of the room is on the screen. The number of the settings is the width of a 4:3 picture, as in lens() of view.js
  function spot(p, free = null, right = null) {       // free, right = the height at the left and at the right edge where nothing else is
    const w = root.clientWidth, h = root.clientHeight, f = Math.tan((save.settings.fov || 78) * Math.PI / 360) * .75, sy = Math.sin(me.yaw), cy = Math.cos(me.yaw), sp = Math.sin(me.pitch || 0), cp = Math.cos(me.pitch || 0)
    const dx = p.x - me.x, dy = (p.y ?? 1) - EYE, dz = p.z - me.z, r = dx * cy - dz * sy, fw = -dx * sy - dz * cy, u = dy * cp - fw * sp, d = fw * cp + dy * sp
    let x = d > .05 ? r / d / f * h / w : Math.sign(r || 1) * 9, y = d > .05 ? u / d / f : 0; const side = Math.abs(x) > .9, out = side || Math.abs(y) > .84; if (out) { x = clamp(x, -Math.min(.9, 1 - 2 * (safe[0] + 14) / w), Math.min(.9, 1 - 2 * (safe[1] + 14) / w)); y = clamp(y, -.6, .6); if (side && free !== null && x < 0) y = free; if (side && right !== null && x >= 0) y = right }
    const px = (x + 1) / 2 * w, py = (1 - y) / 2 * h; return { x, out, side, px, py, at: `translate(${px.toFixed(1)}px,${py.toFixed(1)}px)` } }
  function movePings(t) {
    pings = pings.filter(g => { if (t > g.t) g.el.remove(); return t <= g.t }); if (!me) return
    for (const g of pings) { const q = spot(g.p); cls(g.el, 'out', q.out); cls(g.el, 'left', q.x < 0); g.el.style.transform = q.at } }
  // the arrow to the next place. It goes away as soon as the player is there. Beside an open card it moves down, so it covers no picture
  function arrow(aim, full) {
    const g = save.settings.guide === 'off' ? null : place(st, my, full), reads = aim?.type === 'card' && !st.hot, there = g && (g.kind === 'guest' ? g.d < g.near : g.kind === 'friend' ? g.d < 1.9 : aim?.type === g.kind && (g.kind !== 'tool' || aim.id === g.need)); const no = !g || there || listOn || card?.k === 'job'; hide(R.go, no); if (no) return
    const q = spot(g, st.solo ? -.13 : -.4, card && innerHeight > 520 ? -.35 : dev.touch && R.wish.offsetHeight ? 1 - 2 * Math.min(.62, (R.wish.offsetTop + R.wish.offsetHeight + 14) / root.clientHeight) : dev.touch ? -.1 : reads ? -.35 : null);      // with fingers the wish picture hangs at the top right, the arrow goes under it and stays above the buttons
    // on the left it stands under the column, never on it. With fingers the stick is down there
    if (!dev.touch && q.side && q.x < 0) { const o = root.getBoundingClientRect(), rem = parseFloat(getComputedStyle(document.documentElement).fontSize), low = Math.max(0, ...[R.tickets, R.wish, R.card].filter(e => !e.hidden).map(e => e.getBoundingClientRect()).filter(b => b.height).map(b => b.bottom - o.top)); q.at = `translate(${q.px.toFixed(1)}px,${Math.max(q.py, low + 2.2 * rem).toFixed(1)}px)` }
    // on its way to somebody else the label can land on the words at the crosshair (they end 8.4rem below the middle). Then it goes under them
    if (!q.side && aim?.text && !reads) { const rem = parseFloat(getComputedStyle(document.documentElement).fontSize), w = root.clientWidth, mid = root.clientHeight / 2, m = /,([-\d.]+)px/.exec(q.at), y = +m[1]; if (Math.abs(q.x) * w / 2 < 20 * rem && y > mid + 1.6 * rem && y < mid + 12.8 * rem) q.at = q.at.replace(m[0], `,${(mid + 12.8 * rem).toFixed(1)}px`) } txt(R.goT, g.kind === 'friend' ? g.label : tr(g.label))
    // with fingers the customer can sit behind the wish picture. Then the label stands beside the picture, not on it. Behind the rule card it waits until the card is gone
    // At the edge of the screen it stands under the picture, or left of it when the big button leaves no room
    if (dev.touch) { const rem = parseFloat(getComputedStyle(document.documentElement).fontSize), wide = R.goT.offsetWidth, half = wide / 2 + 10, o = root.getBoundingClientRect(), m = /\(([-\d.]+)px,([-\d.]+)px/.exec(q.at), x = +m[1], y = +m[2], [l, r, up, low] = !q.side ? [x - half, x + half, y - 6 * rem, y + 4] : q.x < 0 ? [x, x + wide + 2 * rem, y - 1.2 * rem, y + 1.2 * rem] : [x - wide - 2 * rem, x, y - 1.2 * rem, y + 1.2 * rem]
      const on = e => { const b = e.getBoundingClientRect(); return b.height && r > b.left - o.left && l < b.right - o.left && low > b.top - o.top && up < b.bottom - o.top ? b : null }, b = !card && on(R.wish)      // an open card hides the picture
      if (card && on(R.card)) { hide(R.go, true); return } if (b) q.at = `translate(${(b.left - o.left - (q.side ? .5 * rem : half)).toFixed(1)}px,${m[2]}px)` }
    cls(R.go, 'out', q.side); cls(R.go, 'left', q.side && q.x < 0); cls(R.go, 'hot', st.hot); if (R.go.$at !== q.at) R.go.style.transform = R.go.$at = q.at }
  // alone: what the player saw on the card stays on the screen, with a count of what is right. It belongs to the customer the player looks at or stands beside, else to the next one
  function pick(aim) {
    const l = me && !me.down ? st.guests.filter(g => g.st !== 'out') : [], far = g => Math.hypot(CHAIRS[g.chair].x - me.x, CHAIRS[g.chair].z - me.z), beside = l.filter(g => g.st === 'sit' && far(g) < 2.2).sort((a, b) => far(a) - far(b))[0]
    return l.find(g => (aim?.type === 'hair' || aim?.type === 'guest') && g.id === aim.id) || beside || l.find(g => g.id === st.who && g.known) || l.find(g => g.known) || null }
  function wish(x) {
    const on = save.settings.guide !== 'off' && st.solo && me && !me.down && !inBack(me), g = on ? focus : null, pic = g?.known && x.card?.(g)
    hide(R.wish, !g); if (!g) return; cls(R.wish, 'none', !g.known); hide(R.wishB.parentNode, !g.known || g.kind === 'death')
    if (!g.known) { txt(R.wishT, T('What does {g} want?', { g: MONSTERS[g.kind].name })); txt(R.wishN, tr('You have not seen this card yet. It hangs in the back room.')); return }
    const k = g.id + '|' + g.style + '|' + g.slot; if (k !== wishKey && pic) { wishKey = k; const c = R.wishC.getContext('2d'); c.imageSmoothingQuality = 'high'; c.drawImage(pic, 0, 0, 640, 400) }
    const all = SLOTS.length, ready = g.kind !== 'death' && g.now === 'adores', n = g.kind === 'death' ? 0 : ready ? all : rightParts(g.hair, g.style);      // ready before every part is right: then the count must not say the opposite
    txt(R.wishT, T('{g} wants this', { g: MONSTERS[g.kind].name })); txt(R.wishN, g.kind === 'death' ? g.score >= 1 ? tr('Done. Leave the other two alone') : T('Cut only the red hair: {s}', { s: SLOTS[g.slot]?.name }) :      // the picture shows his face, the player stands behind him
      ready ? tr(VERDICT.adores[0]) : T('{n} of {m} parts are right', { n, m: all })); css(R.wishB, 'width', (n / all * 100).toFixed(1) + '%') }

  // ---------- what a customer says when he sits down, in his own language. The words mean something only on the note in the back room ----------
  function bubble(e) { const w = wishOf({ id: e.g, kind: e.kind }); if (!w || bubs.some(b => b.g === e.g)) return; const el = document.createElement('p'); el.className = 'h-bub'; el.textContent = w[0]; el.hidden = true; R.bubs.append(el); bubs.push({ el, g: e.g, left: 5.5, end: now() + 14 }) }
  // it waits a moment for a player who looks somewhere else, but not for ever. Once the card was read it is gone, so it never covers the hair while you cut
  function moveBubs(t) { const dt = Math.min(.2, t - (bubT || t)); bubT = t; bubs = bubs.filter(b => { const g = st.guests.find(g => g.id === b.g && g.st === 'sit'); if (!g || g.known || t > b.end || b.left <= 0) { b.el.remove(); return false }
    const q = me && spot({ x: g.x, y: SEAT_HEAD + .42, z: g.z }), off = !q || !(root.clientWidth > 0) || q.side || me.down || inBack(me) || card?.k === 'job' || listOn; hide(b.el, off); if (off) return true; b.left -= dt
    const rem = parseFloat(getComputedStyle(document.documentElement).fontSize), half = b.el.offsetWidth / 2, w = root.clientWidth, by = Math.max(q.py, 9 * rem + b.el.offsetHeight), tk = (R.wish.hidden ? R.tickets : R.wish).getBoundingClientRect(), o = root.getBoundingClientRect(), free = tk.width && by - b.el.offsetHeight < tk.bottom - o.top + rem ? tk.right - o.left : 0; b.el.style.transform = `translate(${clamp(q.px, free + half + rem, w - half - rem).toFixed(1)}px,${by.toFixed(1)}px) translate(-50%,-100%)`; return true }) }

  // ---------- friends: who talks, who is down ----------
  function friends(t) {
    const ids = Object.keys(st.players); hide(R.friends, ids.length < 2)
    if (ids.length > 1) html(R.friends, ids.map(id => { const q = st.players[id]; return `<p data-id="${esc(id)}" style="--ap:${lookOf(q.look).apron}" class="${q.down ? 'isdown' : ''}"><i class="talk"></i><span>${id === my ? tr('You') : esc(q.name)}</span>${q.down ? `<b class="stamp">${tr('Down')}</b>` : ''}</p>` }).join(''))
    for (const e of R.friends.children) css(e, '--v', clamp((talk[e.dataset.id] || 0) * 2.4).toFixed(1))
    if (listOn) html(R.list, `<div><h2>${tr('Customers')}</h2>${st.guests.filter(g => g.st !== 'out' && MONSTERS[g.kind]).map(g => `<article>${face(g.kind)}<h3>${tr(MONSTERS[g.kind].name)}<small>${esc(T('Chair {k}', { k: g.chair }))}</small></h3><p>${tr(MONSTERS[g.kind].rule)} ${say(MONSTERS[g.kind].long)}</p></article>`).join('') || `<p>${tr('Nobody sits here right now.')}</p>`}</div><div><h2>${tr('Friends')}</h2>${ids.map(id => { const q = st.players[id]; return `<article>${stylist(q.look)}<h3>${esc(q.name)}<small>${tr(id === my ? 'You' : q.down ? 'Down' : 'On their feet')}</small></h3><p>${T('Holds: {tool}', { tool: tr(TOOLS[q.tool]?.name || 'nothing') })}</p></article>` }).join('')}</div>`) }

  // ---------- down ----------
  function down() {
    const d = me?.down; hide(R.down, !d); cls(root, 'isdown', d); if (!d) { dists = {}; return }
    const up = Object.entries(st.players).filter(([id, q]) => id !== my && !q.down).map(([id, q]) => ({ id, q, d: Math.hypot(q.x - me.x, q.z - me.z) })).sort((a, b) => a.d - b.d), f = up[0], death = st.guests.some(g => g.kind === 'death' && g.st === 'sit'); let w, k = d.k || 0
    if (death) w = tr('Nobody gets up while Mister D. sits here.')
    else if (st.solo) { const s = Math.max(0, Math.ceil(SOLO.getup - (d.t || 0))); k = (d.t || 0) / SOLO.getup; w = me.lives > 0 || me.lives === undefined ? T('You get up by yourself in {n} s.', { n: s }) : tr('No strength left tonight.') }
    else if (!f) w = tr('Nobody is left standing.')
    else if (d.k > 0) w = T('{name} pulls you up.', { name: f.q.name })
    else { const o = dists[f.id]; if (!o || now() - o.t > .6) dists[f.id] = { t: now(), d: f.d, near: o ? o.d - f.d > .25 : false }; w = dists[f.id].near || f.d < 1.9 ? T('{name} comes to help.', { name: f.q.name }) : T('{name} is {n} steps away. Call for help.', { name: f.q.name, n: Math.max(1, Math.round(f.d)) }) }
    txt(R.downH, tr('You are a lump')); txt(R.downC, tr(CAUSE[d.cause] || 'Something got you.')); txt(R.downW, w); css(R.downB, 'width', Math.round(clamp(k) * 100) + '%') }

  // ---------- the whole thing, every frame ----------
  function frame(state, id, aim, x = {}) {
    if (!state) return; const t = now(); st = state; my = id; me = state.players?.[id]; pad = !!x.pad; dev.tool = me?.tool; if (match !== st.match) { match = st.match; reset(); told = new Set(save.get('told', [])); learned = save.get('learned', 0); happy = new Set(save.get('done', [])); wishKey = ''; if (save.settings.guide !== 'off' && (!learned || learned < 3 && !jobTold)) { jobTold = true; queue.unshift('job') } }
    const full = learning()
    txt(R.time, clockText(st.clock)); focus = pick(aim) || st.guests.find(g => g.id === st.who && g.st !== 'out') || null
    const goal = esc(say(line(st, id))).replace(/\b(press|hold|drück|halte) E\b/i, (_, w) => w + ' ' + key('use', pad)).replace(/\b(press|drück) R\b/i, (_, w) => w + ' ' + key('color', pad)); if (R.goal.$h !== goal && st.goal) { html(R.goal, goal); again(R.goal, 'flip') } hide(R.goal, !st.goal); cls(R.goal, 'hot', st.hot)
    const step = full && !me?.down ? st.step | 0 : 0; hide(R.steps, !step); if (step) html(R.steps, ['See the card', 'Cut the same', 'Finish'].map((w, i) => `<li class="${i + 1 < step ? 'done' : i + 1 === step ? 'now' : ''}">${i + 1 < step ? icon('check') : `<b>${i + 1}</b>`}<span>${tr(w)}</span></li>`).join(''))
    txt(R.tips, String(st.tips | 0)); html(R.combs, Array.from({ length: clamp(st.maxStrikes | 0, 0, 9) }, (_, i) => comb(i < st.strikes)).join('')); if (st.strikes > lastStrikes) again(R.combs, 'shake'); lastStrikes = st.strikes
    for (const g of st.guests) { if (g.st === 'sit') askCard(g.kind); if (g.st !== 'out' || tickets.has(g.id)) ticket(g, t) }
    for (const [gid, k] of tickets) if (k.end ? t > k.end : k.seen !== t) { k.el.remove(); tickets.delete(gid) }
    cards(t); cls(root, 'brief', card?.k === 'job'); cls(root, 'carded', card && card.k !== 'job')       // the job card stands alone, a rule card takes the place of the column
    // the noise meter belongs to Sheila
    const sh = st.guests.find(g => g.kind === 'banshee' && g.st === 'sit'), n = clamp(Math.max(sh?.mood || 0, sh?.act === 'cue' || sh?.act === 'live' ? 1 : 0)); hide(R.noise, !sh); if (sh) { txt(R.noiseT, tr(n > .7 ? 'Quiet!' : n > .35 ? 'Sheila hears something' : 'Sheila sleeps')); css(R.noiseB, 'width', Math.round(n * 20) * 5 + '%'); cls(R.noise, 'mid', n > .35 && n <= .7); cls(R.noise, 'high', n > .7) }
    // stone creeps in from the edges
    const s = me?.down?.cause === 'stone' ? 1 : clamp(me?.stone || 0); css(root, '--s1', s.toFixed(2)); css(root, '--s2', clamp(s * 1.1 - .15).toFixed(2)); css(root, '--s3', clamp(s * 1.2 - .35).toFixed(2))
    // crosshair and what a press does
    const type = aim?.type && aim.type !== 'none' ? aim.type : '', a = me?.down ? '' : type, g = a && st.guests.find(g => g.id === aim.id), sit = g?.st === 'sit', hold = x.hold || (a === 'friend' ? st.players[aim.id]?.down?.k : 0) || 0
    cls(R.aim, 'on', a); cls(R.aim, 'low', a === 'card' || a === 'poster'); cls(R.aim, 'hair', a === 'hair'); cls(R.aim, 'gone', me?.down); css(R.ring, 'stroke-dasharray', Math.round(hold * 100) + ' 100'); cls(R.aim, 'holding', hold > 0)
    const free = x.free && !me?.down, k = a === 'hair' ? /^(No hair left|Full length|Already|Wet)/.test(aim.text) ? '' : key('fire', pad) : a === 'mirror' ? (aim.left === false ? '' : key('other', pad)) + (aim.right === false ? '' : dev.touch && !pad ? `<kbd class="kc">${icon('arrow')}</kbd>` : key('use', pad)) : a && a !== 'card' && !/^You hold/.test(aim.text) ? key('use', pad) : ''
    // new and alone, and the card was seen: the crosshair says if this part is right
    const ready = full && a === 'hair' && sit && g.now === 'adores', part = !ready && full && st.solo && a === 'hair' && sit && g.known && g.kind !== 'death' ? partOf(g.hair, g.style, aim.slot, me.tool, me.dye) : null, early = sit && g.now === 'strike', wait = full && early
    html(R.aimT, free ? `${key('fire', pad)}<span>${tr('Click to look around')}</span>` : a === 'guest' && wait ? `<span>${esc(T('{g} is not ready yet', { g: MONSTERS[g.kind].name }))}</span>` : part || ready ? '' : a && aim.text ? k + `<span>${esc(tr(aim.text))}</span>` : '')
    html(R.aim2, free || !part ? '' : `<em class="${part.ok ? 'ok' : 'no'}">${part.ok ? icon('check') : part.need !== me.tool || /^Press/.test(part.text) ? icon('cross') : key('fire', pad)}<span>${esc(say(part.text)).replace(/^(Press|Drück) R\b/, (_, w) => w + ' ' + key('color', pad))}</span></em>`)
    html(R.aim3, free || a !== 'hair' || !sit || wait || !(hold > 0) && part && g.id === st.who && /\bhold E\b/i.test(line(st, id)) ? '' : `${key('use', pad)}<span>${tr(hold > 0 ? 'Keep holding' : early ? 'Hold: finish, but it is not ready yet' : 'Hold: finish the haircut')}</span>`); cls(R.aim, 'two', part); cls(R.aim, 'ready', ready)
    if (toastT && t > toastT) { toastT = 0; hide(R.toast, true) }
    // tool in the hand, colours only with the dye gun
    const tool = TOOLS[me?.tool] ? me.tool : 'scissors'; html(R.toolI, icon(tool)); txt(R.toolN, tr(TOOLS[tool].name)); if (tool !== toolWas) { toolWas = tool; toolT = t + 3 } hide(R.holdT, t > toolT); hide(R.keys, tool !== 'dye');      // the hand shows the tool, the name only comes up after a change
    hide(R.dyes, tool !== 'dye'); if (tool === 'dye') { const w = st.guests.find(g => g.id === st.who && g.known), want = st.solo && save.settings.guide !== 'off' && w ? paintFor(w.hair, w.style, me.dye) : 0; [...R.dyes.children].forEach((e, i) => { cls(e, 'on', i + 1 === me.dye); cls(e, 'want', i + 1 === want && want !== me.dye) }) }
    hide(R.snd, !save.settings.muted); if (save.settings.muted) html(R.snd, `${icon('soundoff')}<span>${tr('Sound off')}</span>${pad || dev.touch ? '' : key('sound')}`)      // on the pad every button has a job in the salon, there the break has the switch
    if (tool === 'dye') html(R.keys, `${key('color', pad)}<span>${tr('next colour')}</span>`)
    const many = Object.keys(st.players).length > 1; hide(R.words, !many || save.settings.voiceMode === 'open' && !pad || me?.down); friends(t); down(); movePings(t); moveBubs(t); wish(x); arrow(aim, full)
    notes = notes.filter(q => { if (t > q.t) q.el.remove(); return t <= q.t })
    if (pad && card) { const b = [...(navigator.getGamepads?.() || [])].some(q => q?.buttons?.[1]?.pressed); if (b && !padWas) closeCard(); padWas = b }
  }
  function event(e, state) {
    st = state || st; if (!st) return
    if (e.e === 'finish') { const [w, v] = GRADE[e.grade] || GRADE.fine; stampTicket(e.g, tr(w), e.grade === 'adores' || e.grade === 'fine'); if (e.grade !== 'strike') note(`<b>${esc(T('{g} ' + v, { g: MONSTERS[e.kind]?.name }))}.</b>${e.tip ? `<em>+${e.tip | 0}</em>` : ''}`, e.grade === 'hates' ? '' : 'paid', 3); sound('stamp')
      if (/adores|fine/.test(e.grade) && e.kind && !happy.has(e.kind)) { happy.add(e.kind); save.set('done', [...happy]) }
      if (/adores|fine/.test(e.grade) && learned < LEARN) { save.set('learned', ++learned); if (learned === LEARN && save.settings.guide === 'first') note(st.solo ? `<b>${tr('You know the job now.')}</b> ${tr('The arrow stops now, the picture stays.')}` : `<b>${tr('You know the job now.')}</b>`, 'paid', 6) } }
    else if (e.e === 'strike') note(`<b>${tr('Strike.')}</b> ${esc(tr(e.why))}`, 'bad', 3.6)
    else if (e.e === 'down' && e.p !== my) note(`<b>${esc(T('{name} is down.', { name: nameOf(e.p) }))}</b> ${T('Hold {key} next to them for {n} s.', { key: keyName('use', pad), n: REVIVE })}`, 'bad', 3.6)
    else if (e.e === 'up' && e.p !== my) note(`<b>${esc(T('{name} is back.', { name: nameOf(e.p) }))}</b>`, 'paid')
    else if (e.e === 'loose') note(`<b>${esc(T('{g} left the chair.', { g: MONSTERS[e.kind || st.guests.find(g => g.id === e.g)?.kind]?.name || 'Somebody' }))}</b>`, 'bad')
    else if (e.e === 'ping') ping(e); else if (e.e === 'sit' && e.first !== false) bubble(e) }
  addEventListener('keydown', e => { if (card && e.code === 'Space' && !root.hidden && !/^(INPUT|TEXTAREA)$/.test(e.target?.tagName)) { e.preventDefault(); closeCard() } })
  return { frame, event, toast, word, reset, voice: l => { talk = l && typeof l === 'object' ? l : {} }, list(on) { listOn = !!on; hide(R.list, !on); cls(root, 'listing', on) }, get players() { return st?.players || {} }, get me() { return my }, get clock() { return st?.clock }, get card() { return card?.k || null }, get learning() { return learning() } }
}
export { KINDS }
