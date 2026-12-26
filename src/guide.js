// What to do next, for one player: the sentence, the place to walk to, and what is still wrong with one part of the hair.
// Pure rules without a screen, so they run in the tests. The sim says what the team needs (goal, step, who, need, at, hot), this file says what it means for me.
import { MONSTERS, PLACES, CHAIRS, TOOLS, COLORS, MIRROR, SEAT_HEAD, styleOf } from './data.js'
export const LEARN = 12                   // after so many good haircuts a player knows the job, and the full help ends. 3 was too early: many players had never held the dye gun by then
export const nameOf = g => MONSTERS[g?.kind]?.name || 'the customer'
export const inBack = p => p.x > 5.1
const alone = S => S.solo || Object.keys(S.players || {}).length < 2
export const guestOf = S => S.guests?.find(g => g.id === S.who) || null

// ---------- one part of the hair against the card ----------
// tool = what the hand holds. The text says what is wrong and, with the wrong tool in the hand, which one it needs.
// dye = the paint that is loaded in the dye gun of this player.
export function partOf(hair, style, s, tool = 'scissors', dye = 0) {
  const w = styleOf(style), h = hair?.[s]; if (!w || !h) return null
  const with_ = (t, text, verb) => ({ ok: false, need: t, text: tool === t ? text : `${text}. Take the ${TOOLS[t].name.toLowerCase()}`, verb })
  if (h[3] && h[0] > 0) return with_('dryer', 'Wet')
  if (h[0] > w.len[s]) return with_('scissors', w.len[s] ? 'Too long' : 'All of this has to go')
  if (h[0] && h[1] && !w.col[s]) return { ok: false, need: 'scissors', text: tool === 'scissors' ? 'No paint here. Cut it off and let it grow again' : 'No paint here. Cut it off with the scissors' }      // paint does not wash out
  if (h[0] < w.len[s]) return with_('tonic', 'Too short')
  if (!h[0]) return { ok: true, text: 'Right. It has to be bald here' }
  if (h[1] !== w.col[s]) { const c = COLORS[w.col[s]].name; return with_('dye', tool !== 'dye' || !dye ? `Has to be ${c}` : dye === w.col[s] ? `Click to paint it ${c}` : `Press R until the paint is ${c}`) }
  if (h[2] !== w.puff[s]) return with_('dryer', w.puff[s] ? 'Has to be puffed up' : 'Has to be flat')
  return { ok: true, text: 'Right. Leave it like this' }
}
// the paint to load now: the one in the gun if some hair still needs it, else the first one that is missing. 0 = nothing to paint
export function paintFor(hair, style, dye = 0) {
  const w = styleOf(style), l = w && hair ? w.col.filter((c, s) => c && hair[s][0] && hair[s][0] === w.len[s] && hair[s][1] !== c) : []; return l.includes(dye) ? dye : l[0] || 0 }
export const rightParts = (hair, style) => hair?.length ? hair.filter((_, s) => partOf(hair, style, s)?.ok).length : 0

// ---------- the sentence ----------
export function line(S, my) {
  const me = S.players?.[my], g = guestOf(S), n = nameOf(g); if (!me || S.phase !== 'open') return S.goal
  if (me.down && !alone(S) && S.goal.startsWith(me.name + ' is down')) return 'You are down. Shout for help.'
  if (S.hot || !g || g.kind === 'death') return S.goal
  if (alone(S)) {
    if (S.step === 1 && inBack(me)) return `This is what ${n} wants. Remember it.`
    if (S.step === 2 && inBack(me) && g.st === 'sit' && S.at === 'g' + g.id) return `Go back and give ${n} this haircut.`
    const paint = S.step === 2 && S.need === 'dye' ? paintFor(g.hair, g.style, me.dye) : 0
    if (paint) { const c = COLORS[paint].name; return me.tool !== 'dye' ? `Now paint the hair ${c}. Take the dye gun from the rack.` : me.dye !== paint ? `Press R until the paint is ${c}.` : /in the mirror/.test(S.goal) ? `Paint her front ${c}, in the mirror.` : /from behind/.test(S.goal) ? `Paint the back ${c}: aim at the hair and click.` : `Paint it ${c}: aim at the hair and click.` }
    return S.goal }
  if (S.step === 1 && inBack(me)) return 'Tell the others what you see. They cannot see the card.'
  if (S.step === 2 && inBack(me)) return `Stay at the card and say what ${n} still needs.`
  return S.goal
}

// ---------- the place ----------
// The way through the gap in the wall ends behind it, so the arrow never points at the feet of who stands in the doorway.
const THROUGH = { in: { x: 5.7, y: 1.5, z: -2.1 }, out: { x: 4.45, y: 1.5, z: -1.8 } }, rackX = t => -.45 + Object.keys(TOOLS).indexOf(t) * .3
// Behind her chair and close enough for every tool. Here the player has arrived, else the arrow at the floor would cover the words at the crosshair
export const behindHer = (me, c) => me.z - c.z > .3 && Math.hypot(me.x - c.x, me.z - c.z) <= 1.9
// Where the arrow points (not while the player still studies the card, that is the caller's part), or null when there is nothing to walk to. full = also for the normal work, else only for warnings.
export function place(S, my, full = true) {
  const me = S.players?.[my]; if (!me || me.down || S.phase !== 'open' || !S.at || !full && !S.hot) return null
  let at = S.at, to = null, label = '', key = at, near = 2.1; const g = guestOf(S)
  if (!S.hot && alone(S) && S.step === 2 && S.need && me.tool !== S.need && at[0] === 'g') { at = 'rack'; key = 'rack' + S.need }
  if (!S.hot && !alone(S) && inBack(me)) return null                          // who stands at the card stays there
  if (at === 'card') { if (me.x > 5.5) { const i = Math.max(0, 'ABC'.indexOf(g?.chair)); to = { x: 8.85, y: 1.6, z: PLACES.card.z + (i - 1) * 1.05 } } else to = S.upgrades?.includes('bulb') ? { x: 4.95, y: 1.6, z: -.93 } : { ...THROUGH.in }; label = 'Wish card' }
  else if (at === 'rack') { to = { x: rackX(S.need), y: 1.08, z: PLACES.rack.z }; label = 'Take the ' + TOOLS[S.need].name.toLowerCase() }
  else if (at === 'mirror') { const m = S.mirror, x = MIRROR.spots[m.from] + (MIRROR.spots[m.at] - MIRROR.spots[m.from]) * m.k; to = { x, y: 1.5, z: MIRROR.z }; label = 'Mirror' }
  else if (at === 'blinds') { to = { x: PLACES.blinds.x, y: 1.7, z: PLACES.blinds.z }; label = 'Blinds' }
  else if (at === 'lights') { to = me.x > 4 && me.z < -1.2 ? { x: 4.4, y: 1.3, z: -.9 } : { x: PLACES.lights.x, y: 1.3, z: PLACES.lights.z }; label = 'Light switch' }      // first around the corner of the wall, else the arrow jumps back and forth in the doorway
  else if (at[0] === 'g') { const q = S.guests.find(q => 'g' + q.id === at); if (!q) return null; const c = q.st === 'loose' ? q : CHAIRS[q.chair] || q; to = { x: c.x, y: SEAT_HEAD + .5, z: c.z }; label = nameOf(q)
    if (q.kind === 'medusa' && q.st === 'sit') { to = { x: c.x, y: .9, z: c.z + 1.15 }; label = 'Behind ' + label; near = behindHer(me, c) ? Infinity : 1.1 } }      // an arrow over her head would lead the eyes to her face
  else if (at[0] === 'p') { const q = S.players[at.slice(1)]; if (!q || at.slice(1) === String(my)) return null; to = { x: q.x, y: .8, z: q.z }; label = q.name }
  if (!to) return null
  const d = Math.hypot(to.x - me.x, to.z - me.z), wall = to.x > 5.15 ? me.x < 5.5 && at !== 'card' : me.x > 4.85
  return { ...(wall ? to.x > 5.15 ? THROUGH.in : THROUGH.out : to), label, d, near, key, kind: at === 'card' ? 'card' : at === 'rack' ? 'tool' : at[0] === 'g' ? 'guest' : at[0] === 'p' ? 'friend' : at, need: at === 'rack' ? S.need : '', wall }
}

// ---------- the verdict on the ticket ----------
export const VERDICT = { strike: ['Not ready yet', 0], hates: ['Nearly okay', 0], fine: ['Good enough', 1], adores: ['Ready, finish now', 2] }
