// The mumble language of the customers: a small throat in code. A buzzing or whispering source, a mouth of four moving resonances, hissing consonants.
// A line is written like speech. a e i o u x (= uh) y are vowels, the rest are consonants, S = sh, c = ch.
// CAPITAL vowel = stressed, ~ = longer, , and . = pauses, ? = goes up, ! = loud
import { dice, clamp, Svf, room, edges, filt } from './music.js'

const VOW = { a: [760, 1180, 2500], e: [520, 1850, 2500], i: [290, 2250, 2950], o: [500, 880, 2450], u: [320, 760, 2250], x: [540, 1400, 2400], y: [300, 1700, 2200] }
// kind, seconds, voice, noise, noise band, its width, where the mouth points
const CON = {
  p: ['stop', .075, 0, .55, 900, .8, [350, 750, 2200]], b: ['stop', .06, .35, .25, 700, .8, [300, 750, 2200]], t: ['stop', .07, 0, .6, 3800, .9, [350, 1750, 2700]], d: ['stop', .055, .35, .3, 3000, .9, [300, 1700, 2600]], k: ['stop', .08, 0, .6, 1900, 1.4, [350, 2000, 2500]], g: ['stop', .06, .35, .3, 1600, 1.4, [300, 1900, 2400]],
  m: ['hum', .085, .55, 0, 0, 1, [240, 950, 2200]], n: ['hum', .07, .55, 0, 0, 1, [240, 1500, 2500]], l: ['glide', .07, .7, 0, 0, 1, [340, 1150, 2700]], w: ['glide', .07, .6, 0, 0, 1, [300, 650, 2200]], j: ['glide', .06, .65, 0, 0, 1, [270, 2200, 2950]], r: ['roll', .10, .7, .04, 1500, 1, [430, 1250, 1750]],
  s: ['hiss', .11, 0, .55, 5900, 1.1, [320, 1700, 2600]], z: ['hiss', .08, .4, .35, 5400, 1.1, [300, 1700, 2600]], S: ['hiss', .12, 0, .6, 2900, 1.2, [320, 1800, 2500]], c: ['hiss', .09, 0, .6, 3300, 1.2, [320, 1900, 2600]], f: ['hiss', .09, 0, .28, 4200, .5, [330, 900, 2300]], v: ['hiss', .06, .5, .14, 3500, .5, [300, 900, 2300]], h: ['hiss', .07, 0, .3, 1500, .5, null] }

// f0 pitch, span how far the melody of speech goes, rate syllables, size of the head (small = high mouth), breath, rough = broken voice, vib = [Hz, depth], roll = speed of the r
export const VOICE = {
  frank: { f0: 82, span: 3, rate: .72, size: .82, breath: .10, rough: .25, vib: [0, 0], roll: 18, buzz: .35, lines: { wish: ['hUr~g. bOndo kOp. gru~mbo sO~!', 'm~m. hUrx nOk bO~nk. bOnk bOnk!'], arrive: ['m~. gUx. hE~x bondo.', 'hUr~. hArx. mO~.'], happy: ['O~! gUd. gUd hAr!', 'hEh. hEh. bondO~!'], unhappy: ['nO~. nOx gUd.', 'Ur~g. mE~x hAr.'], wait: ['hm~. hUrx?', 'bO~n. do. bon. do?'] } },
  medusa: { f0: 196, span: 7, rate: .95, size: 1.04, breath: .20, rough: .05, vib: [5.2, .012], roll: 24, snakes: 1, lines: { wish: ['dArlis, su~blimIsa! tsA tsA, flerisA~s?', 'sO~. sE snE~ks, belIsa, alO~!'], arrive: ['dArlis, sU~s flErisA~s.', 'sO~. sE salOn, sisI~s?'], happy: ['A~s! sUblimIsa! jes!', 'O~ dArlis. sensasjonA~l!'], unhappy: ['tss. kE desAstra, dArlis.', 'nO~. nO nO nO. sisE~s.'], wait: ['dArlis? sE takes sO~ lon.', 'pss. pss. alO~?'] } },
  count: { f0: 112, span: 9, rate: .85, size: .93, breath: .12, rough: .10, vib: [4.4, .010], roll: 26, lines: { wish: ['vOrotarU~! frisU~ra mAgnifikU~, blE!', 'tsImba, tsImba. vlAd kapilA~ru!'], arrive: ['gUt~ Ivnin. vOrotarU~!', 'A~. vE~rx vlAdarast!'], happy: ['AhAhA! mAgnifikU~!', 'brA~vO! brA~vorU!'], unhappy: ['blEx. vErra vErra bAd.', 'nO~! drAkuravOx nO!'], wait: ['vEl? tsImba, tsImba?', 'aj vAnt. tU vEt. nO mO~r.'] } },
  wolf: { f0: 98, span: 6, rate: 1.35, size: .88, breath: .14, rough: .55, vib: [0, 0], roll: 34, lines: { wish: ['Arf! hAro hAro, wUf rUf! jAp!', 'rU~f? fElox Ab, hEj hEj, awU~!'], arrive: ['hArf! hAro. hAro. rUf!', 'rUfxrUf, hEj hEj, wUf.'], happy: ['jAp jAp! wUhU~!', 'rArarA! gUt bOj!'], unhappy: ['gr~. rArx nO.', 'aw~. aw~ nO~.'], wait: ['rUf? hE? rUf?', 'hm~m~. aw~?'] } },
  nana: { f0: 238, span: 8, rate: .8, size: 1.02, breath: .42, rough: .12, vib: [6.4, .038], roll: 22, far: .55, lines: { wish: ['ju~hU~, dIrixs. lAvli lOkixs, jA jA~?', 'O~ mAj. sO~ dArk, nAna frIsi!'], arrive: ['ju~hU~. dIrixs. nAna hI~r.', 'O~ mAj. sO dArk. nA~jz.'], happy: ['O~ hu hU~! lAvli, dIri!', 'swI~t. swI~t bOjx.'], unhappy: ['tut tUt tUt. rU~d!', 'O~ nO~. wen aj wOz ju~n.'], wait: ['ju~hU~?', 'dIri? nAna wE~ts.'] } },
  doll: { f0: 335, span: 4, rate: 1.15, size: 1.28, breath: .08, rough: 0, vib: [0, 0], roll: 24, clip: 1, lines: { wish: ['ma. ma. plI. dO li. SIk. SAk.', 'hE lO. kOp. Ab. nE. hA~r. Ab.'], arrive: ['ma. ma. plE. wif. mI.', 'he lO. aj. em. dO li.'], happy: ['prI ti. prI ti. dO li!', 'ma mA! tE hE hE.'], unhappy: ['dO li. nOt. prI ti.', 'bAd. bAd. bA~d.'], wait: ['plE? plE? plE?', 'aj. sI. jU.'] } },
  bog: { f0: 72, span: 4, rate: .78, size: .76, breath: .16, rough: .35, vib: [0, 0], roll: 16, wet: 1, lines: { wish: ['blU~b. glOrp SlIk, blOblO~b!', 'glUb glUb. Algox vE~g, blO~p.'], arrive: ['blO~p. bO~g. blUb wEt.', 'glUb. glO~r. hAlx.'], happy: ['blU~bblUb! glA~d!', 'O~w. blO~bli!'], unhappy: ['blEx. glUm. glU~m.', 'nO~b. blUrx.'], wait: ['blUb? blUb?', 'glO~rp. hm~.'] } },
  banshee: { f0: 172, span: 4, rate: .62, size: .98, breath: .5, rough: .15, vib: [3.1, .012], roll: 18, lines: { wish: ['hA~h. z~. lOki. pUdin. mjA~m.', 'm~. nIx vE~k. frI~s. z~.'], arrive: ['hA~~h. sO~ tAjrd.', 'm~. nx nAj~t.'], happy: ['m~m~. sOf~. zz.', 'O~h. naj~s. z~.'], unhappy: ['nx~. nOxmjo. m~.', 'U~h. bE~d hE~r.'], wait: ['z~. mxm. pUdin. z~.', 'fAjv mO minit~s.'] } },
  death: { f0: 64, span: 2, rate: .58, size: .84, breath: .55, rough: .30, vib: [0, 0], roll: 14, deep: 1, far: .35, lines: { wish: ['tIk. tOk. nUl. hA~r.', 'bAl~d. tA~jm. SnI~p.'], arrive: ['gUd. I~vnin.', 'jOr. tE~n. o klOk.'], happy: ['hm~. nAj~s.', 'tIl. nEkst. tA~jm.'], unhappy: ['tss. tss. tss.', 'pI ti.'], wait: ['tIk. tOk.', 'aj. hAv. tA~jm.'] } },
  // the man on the radio talks between two songs, half asleep
  radio: { f0: 104, span: 5, rate: .92, size: .95, breath: .3, rough: .15, vib: [0, 0], roll: 20, lines: { talk: ['dEt wOz, m~, dE slIpi sIstxrs, wIf, bAld nO mO~r.', 'its lE~t, fOks. its rE~li lE~t. brUS jOr hE~r.', 'jO lIsnin tu, dEd E~nds rE~djo. dOnt mU~v.', 'dE wEdxr. rE~n. tumOro. m~. rE~n.'] } },
  // the four stylists shout the quick words
  s0: { f0: 214, span: 7, rate: 1.25, size: 1.08, breath: .12, rough: .05, vib: [0, 0], roll: 24 }, s1: { f0: 112, span: 6, rate: 1.1, size: .9, breath: .1, rough: .15, vib: [0, 0], roll: 24 }, s2: { f0: 186, span: 8, rate: 1.3, size: 1.02, breath: .16, rough: .05, vib: [0, 0], roll: 26 }, s3: { f0: 148, span: 6, rate: 1.2, size: .97, breath: .14, rough: .1, vib: [0, 0], roll: 24 } }
const SAY = ['lEft!', 'rAjt!', 'tOp!', 'bEk!', 'SO~tx!', 'lO~ngx!', 'stOp!!', 'pOfekt!']
for (const k of ['s0', 's1', 's2', 's3']) VOICE[k].lines = { say: SAY }
export const count = (who, mood) => VOICE[who]?.lines[mood]?.length || 0

// letters -> a list of moments: length, voice, noise, mouth, pitch
function plan(text, V, r) {
  const out = [], vow = 'aeiouxy', phr = text.split(/(?<=[.,?!]+)\s*/).filter(Boolean); let last = [500, 1400, 2400]
  phr.forEach((p, pi) => {
    const up = /\?/.test(p), loudly = (p.match(/!/g) || []).length, syl = Math.max(1, (p.match(/[aeiouxyAEIOUXY]/g) || []).length); let k = 0
    for (let i = 0; i < p.length; i++) {
      const c = p[i], low = c.toLowerCase(); let long = 1; while (p[i + 1] === '~') { long += .95; i++ }
      const q = syl > 1 ? k / (syl - 1) : .5, tone = (up ? -.25 + 1.1 * q * q : .55 - 1.05 * q) + (loudly ? .35 * Math.sin(Math.PI * Math.min(1, q + .25)) + .25 * loudly : 0), amp = (1 - .25 * q * !up) * (1 + .28 * loudly)
      if (vow.includes(low) && c !== 'S') { const st = c !== low, F = VOW[low], d = (st ? .15 : .085) * long / V.rate * r.r(.9, 1.12); out.push({ d, v: (st ? 1 : .68) * amp, n: 0, F, p: tone + (st ? .32 : 0) + r.r(-.12, .12), vow: 1, st }); last = F; k++ }
      else if (CON[c] || CON[low]) { const [kind, d0, v, n, nf, nq, F] = CON[c] || CON[low], d = d0 * long / V.rate ** .7 * r.r(.9, 1.1); if (kind === 'stop') { out.push({ d: d * .62, v: v * .4, n: 0, F, p: tone, shut: 1 }); out.push({ d: d * .38, v: v * .8, n: n * amp, nf, nq, F, p: tone }) } else out.push({ d, v: v * amp, n: n * amp, nf, nq, F: F || last, p: tone, roll: kind === 'roll', hum: kind === 'hum' }) }
      else if (c === ' ') out.push({ d: .018 / V.rate, v: .25, n: 0, F: last, p: tone, shut: V.clip }) }
    const stop = p.trim().slice(-1); if (pi < phr.length - 1) out.push({ d: (stop === ',' ? .10 : stop === '.' ? .19 : .24) / V.rate ** .5 * r.r(.85, 1.2), v: 0, n: 0, F: last, p: 0, shut: 1 }) })
  return out
}
// one spoken line. who = kind of customer or s0 to s3, mood = wish, arrive, happy, unhappy, wait, say, talk
export function speak(who, mood, n, sr) {
  const V = VOICE[who], list = V.lines[mood], text = list[n % list.length], r = dice(who.length * 131 + who.charCodeAt(0) * 7 + mood.length * 17 + n * 3), seg = plan(text, V, r), total = seg.reduce((a, s) => a + s.d, 0), tail = .12 + (V.far ? .7 : 0), N = (total + tail) * sr | 0, o = new Float32Array(N)
  const F = [new Svf(sr, 500, 6), new Svf(sr, 1400, 9), new Svf(sr, 2400, 11), new Svf(sr, 3500 * V.size, 9)], f = [500, 1400, 2400], air = new Svf(sr, 3000, 1), soft = new Svf(sr, 3200 * V.size, .6), nose = new Svf(sr, 900, .7), gurg = new Svf(sr, 9, .6), sn = V.snakes && new Svf(sr, 6200, 1.4)
  let i = 0, ph = 0, a = 0, h = 0, pit = 0, jit = 0, sub = 1, was = 0, roll = 0, hum = 0, bubT = 0, bubP = 0, bubF = 300
  const k1 = 1 - Math.exp(-1 / (.011 * sr)), k2 = 1 - Math.exp(-1 / (.0035 * sr)), kF = 1 - Math.exp(-16 / (.020 * sr)), kP = 1 - Math.exp(-1 / (.045 * sr))
  for (let s = 0; s <= seg.length; s++) {
    const S = seg[s] || { d: tail, v: 0, n: 0, F: f, p: -.3 }, end = s < seg.length ? Math.min(N, i + S.d * sr | 0) : N; if (S.nf) air.set(S.nf * V.size ** .6, S.nq); const t0 = i
    for (; i < end; i++) {
      const t = i / sr, gate = V.clip && S.vow && i - t0 > S.d * sr * .72 ? 0 : 1
      a += (S.v * gate - a) * k1; h += (S.n - h) * k2; pit += (S.p - pit) * kP; hum += ((S.hum ? 1 : 0) - hum) * k1
      if (!(i & 15)) { for (let j = 0; j < 3; j++) f[j] += (S.F[j] - f[j]) * kF; F[0].set(f[0] * V.size, clamp(f[0] / 85, 3, 9)); F[1].set(f[1] * V.size, clamp(f[1] / 115, 5, 14)); F[2].set(f[2] * V.size, 13); jit += (r.n() * .5 - jit) * .12 }
      const hz = V.f0 * 2 ** (pit * V.span * 1.5 / 12) * (1 + jit * (.012 + .06 * V.rough)) * (1 + V.vib[1] * Math.sin(2 * Math.PI * V.vib[0] * t))
      ph += hz / sr; if (ph >= 1) { ph -= 1; sub = r() < V.rough * .8 ? r.r(.35, .8) : 1 }
      // the vocal folds: open, fall shut, stay shut. The ear hears how fast the air changes
      const g = ph < .42 ? .5 - .5 * Math.cos(Math.PI * ph / .42) : ph < .60 ? Math.cos((ph - .42) / .18 * Math.PI / 2) : 0, src = (g - was) * sr / hz * .055 * sub; was = g
      roll += 1; const flap = S.roll ? .45 + .55 * Math.abs(Math.sin(Math.PI * V.roll * t)) : 1, w = r.n(); let x = src * a * flap * (1 - V.breath * .55) + w * a * V.breath * (.25 + .75 * g) * .55
      if (V.buzz) x *= 1 - V.buzz * (.5 + .5 * Math.sin(2 * Math.PI * 50 * t)); if (V.wet) { gurg.run(r.n() * 9); x *= clamp(.75 + gurg.lp * 2.4, .12, 1.25) }
      F[0].run(x); F[1].run(x); F[2].run(x); F[3].run(x); let y = F[0].bp * 1.1 - F[1].bp * .72 * (1 - hum * .75) + F[2].bp * .42 * (1 - hum * .8) - F[3].bp * .2 * (1 - hum); soft.run(y); y = y * .55 + soft.lp * .45; if (hum > .01) { nose.run(y); y += (nose.lp - y) * hum * .5 }
      air.run(w); y += air.bp * h * .17; if (sn) { sn.run(w); y += sn.bp * a * .035 * (.6 + .4 * Math.sin(2 * Math.PI * 21 * t)) }
      if (V.wet) { if (bubT-- <= 0) { bubT = r.gap(.085) * sr; bubP = 0; bubF = r.r(170, 430) } const e = Math.exp(-bubP / (.013 * sr)); y += Math.sin(2 * Math.PI * bubF * (1 + .25 * Math.min(1, bubP / (.05 * sr))) * bubP / sr) * e * .13 * Math.min(1, a * 1.5) * Math.min(1, bubP / 60); bubP++ }
      o[i] = y } }
  if (V.deep) { const d = o.slice(), lp = new Svf(sr, 700, .7); for (let j = 0; j < N; j++) { const m = o[j >> 1]; lp.run(m); d[j] += lp.lp * .5 } o.set(d) }
  if (V.far) { const w = room(o, sr, .9, .35); for (let j = 0; j < N; j++) o[j] += w[j] * V.far } filt(o, sr, 'hp', 70, .7); return edges(o, sr, .002, .03)
}
