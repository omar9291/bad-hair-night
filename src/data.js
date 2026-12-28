// BAD HAIR NIGHT: every shared number and table. Pure data, no imports, runs in Node and in the browser.
// Units: metres, seconds, radians. y is up. The street door is at +z, the mirror side at -z, the back room at +x.

export const VERSION = '0.1.13'
export const TICK = 1 / 20            // the host simulates 20 steps a second
export const PUPPET_FPS = 12          // poses per second. Every picture in between is drawn (ctx.k)

// ---------- hair ----------
// Head space: +z = where the face looks, +y = up, +x = the monster's own left side.
export const COLORS = [
  { id: 0, name: 'natural', hex: null }, { id: 1, name: 'pink', hex: '#e8587e' }, { id: 2, name: 'green', hex: '#58a65c' },
  { id: 3, name: 'blue', hex: '#3f78c9' }, { id: 4, name: 'orange', hex: '#e88a2e' }]
export const SLOTS = [
  ['fringe left', .38, .6, .7], ['fringe middle', 0, .66, .75], ['fringe right', -.38, .6, .7],
  ['top left', .38, .92, .08], ['top middle', 0, 1, .08], ['top right', -.38, .92, .08],
  ['crown left', .28, .8, -.53], ['crown right', -.28, .8, -.53],
  ['left front', .86, .42, .28], ['left middle', .97, .22, -.06], ['left back', .84, .36, -.4],
  ['right front', -.86, .42, .28], ['right middle', -.97, .22, -.06], ['right back', -.84, .36, -.4],
  ['back upper left', .36, .3, -.88], ['back upper right', -.36, .3, -.88], ['back lower left', .3, -.12, -.95], ['back lower right', -.3, -.12, -.95]
].map(([name, x, y, z], id) => ({ id, name, dir: [x, y, z] }))
export const GROUPS = { fringe: [0, 1, 2], top: [3, 4, 5], crown: [6, 7], left: [8, 9, 10], right: [11, 12, 13], back: [14, 15, 16, 17] }
export const MAXLEN = 3

// A wish: per group one number or a list. len = length 0..3, col = colour id, puff = 0 or 1.
const spread = o => { const a = Array(18).fill(0); for (const g in GROUPS) GROUPS[g].forEach((s, i) => { const v = o?.[g] ?? 0; a[s] = Array.isArray(v) ? v[i] : v }); return a }
const S = (id, name, like, hard, len, col, puff) => ({ id, name, like, hard, len: spread(len), col: spread(col), puff: spread(puff) })
export const STYLES = [
  S('egg', 'The Egg', 'an egg', 1, {}, {}, {}),
  S('mohawk', 'The Fin', 'a shark fin', 1, { fringe: [0, 3, 0], top: [0, 3, 0], crown: 2 }, {}, {}),
  S('pineapple', 'The Pineapple', 'a pineapple', 1, { fringe: 1, top: 3, crown: 3 }, { top: 2, crown: 2 }, {}),
  S('monk', 'The Monk', 'a monk', 1, { fringe: 1, left: 1, right: 1, back: 1 }, {}, {}),
  S('mullet', 'The Mullet', 'business in front, party behind', 1, { fringe: 1, top: 1, crown: 2, left: [0, 0, 1], right: [0, 0, 1], back: 3 }, {}, {}),
  S('cone', 'The Ice Cream', 'an ice cream that fell on a head', 2, { fringe: 1, top: [2, 3, 2], crown: 2, left: 1, right: 1, back: 1 }, { top: 1, crown: 1 }, { top: 1, crown: 1 }),
  S('ears', 'The Bunny', 'two bunny ears', 2, { fringe: 1, top: [3, 0, 3], crown: 1, left: 1, right: 1, back: 1 }, { top: [1, 0, 1] }, {}),
  S('half', 'The Divorce', 'half of a head', 2, { fringe: [3, 1, 0], top: [3, 1, 0], crown: [3, 0], left: 3, right: 0, back: [3, 0, 3, 0] }, {}, {}),
  S('campfire', 'The Campfire', 'a campfire', 2, { fringe: [2, 3, 2], top: 3, crown: 2, left: 0, right: 0, back: 1 }, { fringe: 4, top: 4 }, {}),
  S('poodle', 'The Poodle', 'a poodle at a wedding', 2, { fringe: 1, top: 2, crown: 0, left: [0, 2, 0], right: [0, 2, 0], back: [0, 0, 2, 2] }, {}, { top: 1, left: [0, 1, 0], right: [0, 1, 0], back: [0, 0, 1, 1] }),
  S('toilet', 'The Brush', 'a toilet brush', 2, { fringe: 2, top: 2, crown: 2, left: 2, right: 2, back: 2 }, { fringe: 3, top: 3 }, {}),
  S('curtain', 'The Curtains', 'curtains with an open window', 2, { fringe: [3, 0, 3], top: [2, 1, 2], crown: 1, left: [3, 1, 1], right: [3, 1, 1], back: 1 }, { fringe: [3, 0, 3] }, {}),
  S('parrot', 'The Parrot', 'an angry parrot', 3, { fringe: [1, 3, 1], top: [1, 3, 1], crown: 3, left: 1, right: 1, back: [2, 2, 1, 1] }, { fringe: [2, 4, 2], top: [2, 4, 2], crown: 1, left: 2, right: 2, back: 3 }, {}),
  S('cactus', 'The Cactus', 'a cactus with one flower', 3, { fringe: 1, top: [1, 3, 1], crown: 1, left: [1, 3, 1], right: [3, 1, 1], back: 1 }, { fringe: 2, top: [2, 1, 2], crown: 2, left: 2, right: 2, back: 2 }, { top: [0, 1, 0] }),
  S('cloud', 'The Storm', 'a storm cloud', 3, { fringe: 2, top: 3, crown: 3, left: [2, 3, 2], right: [2, 3, 2], back: 1 }, { fringe: 3, left: 3, right: 3 }, { top: 1, crown: 1, left: 1, right: 1 }),
  S('clown', 'The Clown', 'a clown on a Monday', 3, { fringe: 0, top: 0, crown: 0, left: 3, right: 3, back: [1, 1, 0, 0] }, { left: 1, right: 2 }, { left: 1, right: 1 }),
  S('peacock', 'The Peacock', 'a peacock from behind', 3, { fringe: 1, top: 1, crown: [3, 3], left: [0, 1, 3], right: [0, 1, 3], back: [3, 3, 0, 0] }, { crown: 3, left: [0, 0, 2], right: [0, 0, 2], back: [3, 3, 0, 0] }, {})]
export const styleOf = id => STYLES.find(s => s.id === id)

// ---------- tools ----------
export const TOOLS = {
  scissors: { name: 'Scissors', key: 'len', cool: .32, reach: 1.7, noise: .05, verb: 'cut' },
  tonic: { name: 'Hair tonic', key: 'len', cool: 1.1, reach: 1.7, noise: .05, verb: 'grow' },
  dye: { name: 'Dye gun', key: 'col', cool: .55, reach: 1.9, noise: .12, verb: 'colour' },
  dryer: { name: 'Dryer', key: 'puff', cool: .7, reach: 1.9, noise: .75, verb: 'puff' } }

// ---------- the salon ----------
export const EYE = 1.62, WALK = 2.7, RUN = 4.3, RADIUS = .28
export const CHAIRS = { A: { x: -2.7, z: -1.3 }, B: { x: 0, z: -1.3 }, C: { x: 2.7, z: -1.3 } }     // a customer on a chair looks to -z
export const SEAT_HEAD = 1.42                                                                    // height of the head centre of a seated customer
export const MIRROR = { z: -2.75, w: 1.5, h: 1.7, y: 1.35, spots: { A: -2.7, B: 0, C: 2.7, P: 4.2 }, order: ['A', 'B', 'C', 'P'], time: 1.1 }   // the one mirror looks to +z. P = parked, in front of nobody
export const PLACES = {
  door: { x: -3.2, z: 4 }, bell: { x: 2.4, z: 2.75 }, rack: { x: 0, z: 1.55 }, blinds: { x: -4.95, z: -.6 }, lights: { x: 4.95, z: -.1 },
  card: { x: 8.75, z: -2.2 }, poster: { x: 4.2, z: 3.95 }, spawn: { x: 0, z: 2.6 } }
export const USE = 1.9                // how far a hand reaches for doors, switches, friends
// Walls and furniture as boxes [x0, z0, x1, z1]. The rolling mirror and the seated customers are added by the game.
export const SOLID = [
  [-5.3, -4.3, 9.3, -4], [-5.3, 4, 5.3, 4.3], [-5.3, -4, -5, 4], [5, -4, 5.2, -2.95], [5, -1.45, 5.2, 4],   // the gap at x 5, z -2.95 to -1.45 leads to the back room
  [9, -4, 9.3, .3], [5.2, 0, 9, .3], [-4.95, -3.95, 4.95, -3.35],                                           // back room walls, long shelf behind the mirror
  [-3.05, -1.65, -2.35, -.95], [-.35, -1.65, .35, -.95], [2.35, -1.65, 3.05, -.95],                         // chairs
  [-.65, 1.3, .65, 1.8], [1.5, 2.45, 3.3, 3.05], [-4.95, 1.4, -4.35, 3.1], [5.3, -3.95, 6.6, -3.4]]          // tool rack, front desk, bench, back room shelf
export const ROOMS = { salon: [-5, -4, 5, 4], back: [5.2, -4, 9, 0] }

// ---------- monsters ----------
export const MONSTERS = {
  frank: { name: 'Frank', hair: '#2b2a33', skin: '#8fa86a', patience: 88, tip: 40, rule: 'Do not cut while his bolts spark.', long: 'Blue sparks mean power. Wait until they stop, then cut.' , cue: 1.2, live: 2.5, every: [7, 12] },
  medusa: { name: 'Madame M.', hair: '#5d8f4e', skin: '#9fb98a', patience: 98, tip: 60, rule: 'Never look at her face. Use the mirror.', long: 'Look at her face and you turn to stone. Her reflection is safe. Cut the front through the mirror.', stone: 1.4, cone: .62, turn: .9 },
  count: { name: 'The Count', hair: '#1d1720', skin: '#c9c3cf', patience: 100, tip: 60, rule: 'Keep the mirror away from him.', long: 'He has no reflection and hates to be reminded. Push the mirror to another chair.', rage: 3 },
  wolf: { name: 'Wolfgang', hair: '#7a5a3c', skin: '#8d6a49', patience: 105, tip: 65, rule: 'No moonlight. Close the blinds.', long: 'The wind opens the blinds. In moonlight his hair grows back and he starts to bite.', grow: 1.6, bite: 9, wind: [14, 24] },
  nana: { name: 'Nana Boo', hair: '#dfe7ef', skin: '#c4d4e4', patience: 105, tip: 70, rule: 'You see her only with the lights off.', long: 'Switch the lights off to see her hair. Too much light offends her.', offend: 14 },
  doll: { name: 'Dolly', hair: '#c9803a', skin: '#ecd9c6', patience: 105, tip: 75, rule: 'Somebody has to look at her. Always.', long: 'She moves when nobody looks. If she left her chair, look at her and press E to send her back.', free: 3, speed: 1.7, grab: .85 },
  bog: { name: 'Bog', hair: '#3f5a37', skin: '#5b6f49', patience: 130, tip: 70, rule: 'Dry his hair first, then cut.', long: 'Wet hair slips out of the scissors. Dry each part first. Do not run through his puddles.', drip: [7, 11], slip: 1.5 },
  banshee: { name: 'Sleeping Sheila', hair: '#8c86a8', skin: '#b9b4c9', patience: 120, tip: 85, rule: 'Quiet. Do not wake her.', long: 'She hears your real microphone, running steps and the dryer. Whisper.', wake: 3.2, calm: .55, radius: 6 },
  death: { name: 'Mister D.', hair: '#efe9dc', skin: '#e9e2d0', patience: 100, tip: 300, rule: 'Three hairs. Cut exactly the one on his card.', long: 'Nobody gets up again while he sits here. Do not cut the wrong one.', slots: [3, 4, 5] } }
export const KINDS = Object.keys(MONSTERS)

// What a customer says when he sits down, in his own language (it stands in the speech bubble, nobody translates it there), and what it means (only on the note under the light box in the back room). {h} = "like" of the haircut.
// The same number in the list is the same line in VOICE.wish of babble.js, that is how it sounds.
export const WISHES = {
  frank: [['Hurrg. Bondo kopp. Grumbo soo!', 'Frank want look like {h}. Frank brings head.'], ['Mmm. Hurra nok bonk. Bonk bonk!', 'Last hairdresser was lightning. Now like {h}, please.']],
  medusa: [['Darliss, sublimissa! Tsa tsa, flerissas?', 'Darling, make me look like {h}. And do not stare.'], ['Sso. Sse sneeks, bellissa, alooo!', 'My snakes have voted. We want to look like {h}.']],
  count: [['Vorotaru! Frisuura magnifiku, blä!', 'Four hundred years the same hair. Now like {h}!'], ['Tsimba, tsimba. Vlad kapilaaru!', 'I want to look like {h}. No mirror, I trust you.']],
  wolf: [['Arf! Haro haro, wuff ruff! Jap!', 'Me! Me! Make me look like {h}! Then a treat!'], ['Ruuf? Fellox ab, hej hej, awuuu!', 'Like {h}, please. And no word to my vet.']],
  nana: [['Juhuu, dirix. Lavli lokkix, ja jaa?', 'Make me look like {h}, dearie, as in 1874.'], ['Oooh maj. Soo dark, nana frisi!', 'I want to look like {h}, as at my funeral. Everybody cried.']],
  doll: [['Ma. Ma. Pli. Dol. Li. Schik. Schak.', 'I want to look like {h}. Then we play. For ever.'], ['He. Lo. Kopp. Ab. Ne. Haar. Ab.', 'Like {h}, please. Do not blink.']],
  bog: [['Bluub. Glorp schlick, bloblob!', 'Like {h}, but dry. I have never been dry.'], ['Glub glub. Algox wegg, bloop.', 'Take the frogs out and make me look like {h}.']],
  banshee: [['Haaah. Zzz. Loki. Pudin. Mjaam.', 'Zzz. Like {h}. Zzz. With pudding.'], ['Mmm. Nix weck. Friis. Zzz.', 'Zzz. Make me look like {h}. Do not wake me.']],
  death: [['Tik. Tok. Nul. Haar.', 'One hair. The red one. I am counting.'], ['Bald. Tajm. Schnipp.', 'One hair, the red one. Then we can all go.']] }
// which of his lines this customer says. It hangs on his number, so everybody in the room hears, sees and reads the same one
export const wishNo = g => (g.id | 0) % (WISHES[g.kind]?.length || 1), wishOf = g => WISHES[g.kind]?.[wishNo(g)] || null

// ---------- nights: [seconds after opening, kind, hardest style] ----------
// pace: smaller = monsters act up faster. wait: patience factor of the night. Tuned as one set with tools/balance.mjs, change them together
export const NIGHTS = [
  { name: 'Monday', say: 'First night. How hard is hair.', pace: 1, wait: 1.2, list: [[6, 'frank', 1], [54, 'medusa', 1], [102, 'frank', 1], [148, 'medusa', 1], [192, 'frank', 1]] },
  { name: 'Tuesday', say: 'One mirror. Two opinions about mirrors.', pace: .97, wait: 1.25, list: [[5, 'count', 1], [48, 'medusa', 1], [90, 'frank', 1], [130, 'count', 1], [168, 'medusa', 2], [206, 'frank', 2]] },
  { name: 'Wednesday', say: 'Full moon. Mind the blinds.', pace: .95, wait: 1.15, list: [[5, 'wolf', 1], [46, 'count', 1], [84, 'medusa', 2], [120, 'wolf', 2], [156, 'frank', 2], [190, 'count', 2]] },
  { name: 'Thursday', say: 'She is here. Lights off.', pace: .92, wait: 1.15, list: [[5, 'nana', 1], [42, 'wolf', 2], [76, 'frank', 2], [110, 'nana', 2], [142, 'count', 2], [174, 'medusa', 2], [204, 'wolf', 2]] },
  { name: 'Friday', say: 'Do not blink. Take turns.', pace: .9, wait: 1.15, list: [[5, 'doll', 1], [42, 'medusa', 2], [76, 'count', 2], [110, 'frank', 2], [142, 'doll', 2], [174, 'wolf', 2], [206, 'medusa', 2]] },
  { name: 'Saturday', say: 'Wet floor. No running.', pace: .87, wait: 1.05, list: [[5, 'bog', 2], [46, 'wolf', 2], [86, 'nana', 2], [126, 'frank', 2], [164, 'doll', 2], [206, 'bog', 2], [244, 'count', 3]] },
  { name: 'Sunday', say: 'Shhh. The last customer has time.', pace: .8, wait: 1.17, list: [[5, 'banshee', 2], [38, 'count', 2], [68, 'bog', 2], [96, 'medusa', 3], [124, 'doll', 2], [152, 'frank', 2], [178, 'wolf', 3], [206, 'banshee', 3]], last: 'death' }]
export const OVERTIME = { name: 'Overtime', say: 'The door does not close any more.', first: 5, gap: [46, 22], shrink: .94 }   // endless: gap from the first to the shortest value

// ---------- difficulty, money, upgrades ----------
export const LEVELS = {
  relaxed: { name: 'Relaxed', patience: 1.5, react: 1.5, strikes: 5, tip: .8 },
  normal: { name: 'Normal', patience: 1, react: 1, strikes: 3, tip: 1 },
  brutal: { name: 'Brutal', patience: .75, react: .8, strikes: 2, tip: 1.5 } }
export const SOLO = { patience: 1.2, react: 1.25, getup: 5, lives: 3, gap: 1.5 }
export const REVIVE = 3
export const GRADES = [[.85, 'adores', 1.5], [.6, 'fine', 1], [.5, 'hates', .35], [0, 'strike', 0]]
export const WEIGHT = { len: .6, near: .4, col: .25, puff: .15, free: 0 }   // free: how much colour and puff count where the length is wrong. 0 = cutting blind never pays
export const UPGRADES = [
  { id: 'sharp', name: 'Sharper scissors', text: 'Cut a third faster.', cost: 90 },
  { id: 'gloves', name: 'Rubber gloves', text: 'Frank stays live for a shorter time.', cost: 80 },
  { id: 'shades', name: 'Sunglasses', text: 'Stone takes longer to reach you.', cost: 140 },
  { id: 'latch', name: 'Blind latch', text: 'The wind opens the blinds less often.', cost: 110 },
  { id: 'coffee', name: 'Strong coffee', text: 'Everybody gets up twice as fast.', cost: 130 },
  { id: 'wheels', name: 'Oiled wheels', text: 'The mirror rolls twice as fast.', cost: 70 },
  { id: 'mags', name: 'Old magazines', text: 'Customers wait longer.', cost: 120 },
  { id: 'bulb', name: 'Second light box', text: 'The cards also hang next to the back room door.', cost: 260 }]
export const WORDS = ['Left!', 'Right!', 'Top!', 'Back!', 'Shorter!', 'Longer!', 'STOP!', 'Perfect!']   // quick words on keys 1 to 8. Left and right mean the customer's own side
export const LOOKS = [
  { id: 0, name: 'Rosa', apron: '#c8493f' }, { id: 1, name: 'Bruno', apron: '#3f7f77' }, { id: 2, name: 'Ines', apron: '#d49a2a' }, { id: 3, name: 'Kit', apron: '#5a5fa8' }]
