// The screens. Everything lies on the desk of an old barber shop: price board, appointment book, tickets, stamps, enamel signs.
// makeUI({ on }) -> { show(name, data), screen, hud, event, toast, word, voice, list }. What a press sends: see "MAIN and UI" in docs/CONTRACTS.md.
import { MONSTERS, KINDS, LOOKS, LEVELS, NIGHTS, UPGRADES, styleOf } from './data.js'
import { save, RANGE } from './save.js'
import { makeHud, esc, clamp, clockText, nightOf, face, unknown, stylist, lookOf, icon, key, stars, gradeWord } from './hud.js'

const DAYS = [...NIGHTS.map((_, i) => i), 'overtime'], isPic = u => typeof u === 'string' && /^(data:image\/|blob:)/.test(u)
// push-in letters never sit quite straight
const letters = s => `<span class="ltr" aria-hidden="true">${String(s).split(' ').map(w => `<span>${[...w].map((ch, i) => `<i style="--j:${((ch.charCodeAt(0) * 7 + i * 13) % 9 - 4) / 4}">${esc(ch)}</i>`).join('')}</span>`).join(' ')}</span><span class="sr">${esc(s)}</span>`
const btn = (act, label, { v, kind = '', first, off, more = '' } = {}) => `<button type="button" class="btn ${kind}" data-do="${act}"${v !== undefined ? ` data-v="${esc(v)}"` : ''}${first ? ' data-first' : ''}${off ? ' aria-disabled="true"' : ''} ${more}>${label[0] === '<' ? label : `<span>${label}</span>`}</button>`
const back = (label = 'Back', act = 'back') => btn(act, `${icon('arrow', 'flip')}<span>${label}</span>`, { kind: 'quiet' })
const cut = (s, n) => { s = String(s ?? ''); return s.length > n ? s.slice(0, n - 1) + '…' : s }
const names = l => l.length < 2 ? l[0] || '' : l.slice(0, -1).join(', ') + ' and ' + l.at(-1)
const pct = v => Math.round(Math.abs(v - 1) * 100) + ' %'
// what a level changes, worked out from the table so it never lies
const LEVEL_TEXT = l => [l.patience === 1 ? 'Customers wait normally' : `Customers wait ${pct(l.patience)} ${l.patience > 1 ? 'longer' : 'less'}`, l.react === 1 ? 'Normal time to react' : `${pct(l.react)} ${l.react > 1 ? 'more' : 'less'} time to react`, `${l.strikes} strikes end the night`, l.tip === 1 ? 'Full tips' : `${pct(l.tip)} ${l.tip > 1 ? 'more' : 'less'} tips`]
const QUOTES = {
  frank: ['It is alive! My hair, I mean.', 'My neck feels nothing. My head feels fine.', 'I was sewn together better than this.'], medusa: ['Now my snakes are jealous.', 'I turned people to stone for less. Not today.', 'Look at me. No, look at me.'],
  count: ['I do not see it, but people scream less.', 'So nobody tells me how I look. Now I know why.', 'For the first time I am glad about mirrors.'], wolf: ['I will howl about this all month.', 'My tail liked it.', 'My vet does this better.'],
  nana: ['So pretty, I could die again.', 'Very nice, dear. Nobody will see it anyway.', 'In my days we had scissors.'], doll: ['Now I blink on purpose.', 'I will watch you only a little.', 'I will visit you. At night.'],
  bog: ['Dry for the first time since 1802.', 'It drips less. Thank you.', 'The swamp was quieter and cheaper.'], banshee: ['I slept like a stone. Nice hair, too.', 'Zzz. Fine. Zzz.', 'I had a bad dream and it is on my head.'], death: ['Two hairs. Neat. See you much later.', 'Two hairs. It will do.', 'We should talk about your future.'] }

// ---------- screens: data in, HTML out ----------
const S = {
  load: d => `<div class="ld"><div class="ld-pole"><i></i></div><p>${esc(d.text || 'Sharpening scissors')}</p><i class="h-bar"><i style="width:${Math.round(clamp(d.k || 0) * 100)}%"></i></i></div>`,

  title: (d, u) => {
    const row = (act, label, price, first) => `<button type="button" class="tt-row" data-do="${act}"${first ? ' data-first' : ''}>${letters(label)}<i class="tt-dots"></i><span class="tt-price">${price}</span></button>`
    return `<div class="tt"><div class="tt-wall"></div><div class="tt-window" aria-hidden="true"><span class="tt-glass">Haircuts for anybody.<br>No questions.</span><span class="tt-open">Open<small>22:00 to 06:00</small></span></div>
    <div class="tt-left"><h1 class="neon"><span class="sr">BAD HAIR NIGHT</span>${['BAD HAIR', 'NIGHT'].map((w, j) => `<span aria-hidden="true" class="neon-w">${[...w].map((ch, i) => ch === ' ' ? '<b></b>' : `<i class="n${j}${i}" data-c="${ch}">${ch}</i>`).join('')}</span>`).join('')}</h1>
    <nav class="tt-board" aria-label="Main menu">${row('host', 'PLAY WITH FRIENDS', '2 to 4', true)}${row('solo', 'PLAY ALONE', 'no witnesses')}
      <form class="tt-row tt-join" data-form="join">${letters('JOIN')}<input data-in="code" name="code" maxlength="5" autocomplete="off" autocapitalize="characters" spellcheck="false" placeholder="CODE" aria-label="Room code, five letters" value="${esc(u.code)}"><button type="submit" class="tt-go" data-do="joincode">GO</button></form>
      ${row('settings', 'SETTINGS', '')}${row('help', 'HELP', `${save.get('seen', []).length} of ${KINDS.length} rules`)}${d.desktop ? row('quit', 'QUIT', '') : ''}</nav></div>
    <button type="button" class="tt-tag" data-do="rename">${stylist(d.look)}<span><small>Tonight on duty</small><b>${esc(d.name && save.get('name', '') ? d.name : 'Write your name')}</b></span></button><p class="tt-hint">${u.pad ? `${key('fire', 1).replace('RT', 'A')} choose` : 'Arrow keys and Enter, or the mouse'}<span>${esc(d.version || '')}</span></p></div>` },

  name: (d, u) => `<div class="desk nm"><section class="paper nm-lic"><header><span>Night work permit</span><b>No. ${String(1300 + u.look * 7)}</b></header><div class="nm-pic">${stylist(u.look)}</div><form data-form="me"><label for="nm-in">Name of the stylist</label><input id="nm-in" data-in="name" data-first maxlength="14" autocomplete="off" spellcheck="false" value="${esc(u.name)}" placeholder="${esc(lookOf(u.look).name)}"><p>May cut, dye and dry the hair of anybody who walks in. Works at own risk.</p><span class="stamp nm-stamp">Approved</span></form></section>
    <section class="nm-pick"><h2 class="sign">Who are you tonight?</h2><div class="nm-row" role="radiogroup" aria-label="Stylist">${LOOKS.map(l => `<button type="button" class="nm-card" role="radio" aria-checked="${l.id === u.look}" data-do="look" data-v="${l.id}" style="--ap:${l.apron}">${stylist(l.id)}<b>${esc(l.name)}</b></button>`).join('')}</div>
    <div class="acts">${btn('me', 'Sign it', { kind: 'main' })}${back('Back', 'namecancel')}</div></section></div>`,

  mic: () => `<div class="desk mc"><section class="paper mc-p"><span class="mc-i">${icon('mic')}</span><h2>Do you want to talk?</h2><p>Your friends hear you through the microphone. The closer you stand, the louder you are.</p><p>One customer sleeps, and your real voice wakes her up. Nothing is recorded.</p><div class="acts">${btn('micyes', 'Use my microphone', { kind: 'main', first: true })}${btn('micno', 'No microphone', { kind: 'plain' })}</div><p class="mc-no">Without it you play just as well: quick words on the keys 1 to 8, and you point at things. You change this later in the settings.</p></section></div>`,

  wait: d => `<div class="desk wt"><section class="paper wt-p"><span class="wt-n">${String(41)}</span><h2>Please take a number</h2><p role="status">${esc(d.text || 'One moment.')}</p>${btn('leave', 'Cancel', { kind: 'plain', first: true })}</section></div>`,

  room: (d, u) => {
    const host = d.isHost || d.solo, pl = (d.players || []).slice(0, 4), mine = pl.find(q => q.id === d.me), late = pl.filter(q => q.id !== hostId(d) && !q.ready), night = d.night ?? 0, n = nightOf(night), open = d.open ?? (night === 'overtime' ? 7 : night), isOpen = k => k === 'overtime' ? open >= NIGHTS.length : k <= open, best = d.stars || {}, L = LEVELS[d.level] ? d.level : 'normal', tips = d.tips | 0, have = d.upgrades || []
    const code = String(d.code || ''), webLink = /^https?:/.test(d.link || '')
    const seat = i => { const q = pl[i]; if (!q) return `<li class="rm-seat empty"><span class="rm-chair">${i + 1}</span><p>Empty chair</p></li>`; const H = q.id === hostId(d); return `<li class="rm-seat" data-k="${esc(q.id)}">${stylist(q.look)}<p><b>${esc(q.name)}</b>${q.id === d.me ? '<small>That is you</small>' : H ? '<small>Runs the salon</small>' : ''}</p><i class="talk" data-talk="${esc(q.id)}" style="--v:${clamp((u.talk[q.id] ?? q.talk ?? 0) * 2.4).toFixed(1)}" title="${q.mic ? 'Microphone on' : 'No microphone'}">${icon(q.mic ? 'mic' : 'micoff')}</i>${H ? '<span class="stamp key">Boss</span>' : `<span class="stamp ${q.ready && !q.away ? 'yes' : 'no'}">${q.away ? 'Away' : q.ready ? 'Ready' : 'Not yet'}</span>`}${d.isHost && !H ? `<button type="button" class="rm-kick" data-do="kick" data-v="${esc(q.id)}" aria-label="Send ${esc(q.name)} away" title="Send ${esc(q.name)} away">${icon('cross')}</button>` : ''}</li>` }
    const kinds = night === 'overtime' ? KINDS.slice(0, 8) : [...new Set([...n.list.map(q => q[1]), ...(n.last ? [n.last] : [])])], count = night === 'overtime' ? 0 : n.list.length + (n.last ? 1 : 0), seen = save.get('seen', [])
    const book = `<div class="bk"><div class="bk-l" role="radiogroup" aria-label="Night">${DAYS.map(k => { const o = isOpen(k), on = String(k) === String(night); return `<button type="button" class="bk-row${on ? ' on' : ''}" role="radio" aria-checked="${on}" data-do="night" data-v="${k}"${o && host ? '' : ' aria-disabled="true"'}><b>${esc(nightOf(k).name)}</b>${o ? k === 'overtime' ? '<span class="bk-lock">no end</span>' : stars(best[k] || 0) : `<span class="bk-lock">${icon('lock')}Finish ${esc(nightOf(k === 'overtime' ? NIGHTS.length - 1 : k - 1).name)}</span>`}</button>` }).join('')}</div>
      <div class="bk-r"><h2>${esc(n.name)}</h2><p class="bk-say">${esc(n.say)}</p><div class="bk-h"><h3>${count ? `Booked: ${count} customers` : 'Booked: everybody, for ever'}</h3>${host && n.list && best[night] ? `<p class="bk-best">Your best ${stars(best[night])}</p>` : ''}</div><ul class="bk-who${kinds.length > 6 ? ' many' : ''}">${kinds.map(k => seen.includes(k) ? `<li>${face(k)}<span>${esc(MONSTERS[k].name)}</span></li>` : `<li>${unknown()}<span>New</span></li>`).join('')}</ul>${host ? '' : `<p class="bk-note">${esc(pl.find(q => q.id === hostId(d))?.name || 'The host')} picks the night.</p>`}</div></div>`
    const shop = `<div class="sh"><div class="sh-head">${letters('BETTER TOOLS')}<span class="sh-jar">Tip jar <b>${tips}</b></span></div><div class="sh-list">${UPGRADES.map(q => { const got = have.includes(q.id), can = tips >= q.cost; return `<button type="button" class="sh-row${got ? ' got' : can ? '' : ' poor'}" data-do="buy" data-v="${q.id}"${got || !can || !host ? ' aria-disabled="true"' : ''}><b>${esc(q.name)}</b><span>${esc(q.text)}</span>${got ? '<em class="stamp yes">Paid</em>' : `<em>${q.cost}${can ? '' : `<small>${q.cost - tips} missing</small>`}</em>`}</button>` }).join('')}</div>${host ? '' : '<p class="sh-note">The tips belong to the one who runs the salon.</p>'}</div>`
    const why = host ? late.length ? `Waiting for ${esc(names(late.map(q => q.name)))}.` : d.solo ? 'Alone you get up by yourself, three times a night.' : pl.length < 2 ? 'Nobody else is here yet. You start alone or send the code first.' : 'Everybody is ready.' : late.some(q => q.id === d.me) ? 'Press it when you are ready.' : late.length ? `Waiting for ${esc(names(late.map(q => q.name)))}.` : `${esc(pl.find(q => q.id === hostId(d))?.name || 'The host')} opens the door now.`
    return `<div class="desk rm"><aside class="rm-side">${d.solo ? `<section class="rm-code paper solo"><h2>Alone tonight</h2><p>Read the card in the back room, run back, cut from memory.</p></section>` : `<section class="rm-code paper"><span>Code for your friends</span><b class="rm-big" aria-label="Room code ${esc([...code].join(' '))}">${esc(code)}</b>${btn('copy', u.copied ? `${icon('check')}<span>Copied</span>` : `<span>${webLink ? 'Copy the link' : 'Copy the code'}</span>`, { kind: 'plain' })}</section>`}
      <ul class="rm-seats">${(d.solo ? [0] : [0, 1, 2, 3]).map(seat).join('')}</ul><div class="acts">${back('Leave', 'leave')}${btn('settings', 'Settings', { kind: 'quiet' })}${btn('help', 'Help', { kind: 'quiet' })}</div></aside>
    <div class="rm-main"><div class="rm-tabs" role="tablist"><button type="button" role="tab" aria-selected="${u.tab === 'book'}" data-do="tab" data-v="book">Appointments</button><button type="button" role="tab" aria-selected="${u.tab === 'shop'}" data-do="tab" data-v="shop">Better tools <b>${tips} tips</b></button></div><div class="rm-page">${u.tab === 'shop' ? shop : book}</div>
      <div class="lv" role="radiogroup" aria-label="Difficulty">${Object.entries(LEVELS).map(([k, l]) => `<button type="button" class="lv-card" role="radio" aria-checked="${k === L}" data-do="level" data-v="${k}"><b>${esc(l.name)}</b><ul>${LEVEL_TEXT(l).map(t => `<li>${t}</li>`).join('')}</ul></button>`).join('')}</div>
      <footer class="rm-go"><p role="status">${why}</p>${host ? btn('start', 'Open the salon', { kind: 'main big', first: true, off: late.length > 0 }) : btn('ready', mine?.ready ? 'Wait, not yet' : 'I am ready', { v: mine?.ready ? 0 : 1, kind: 'big ' + (mine?.ready ? 'plain' : 'main'), first: true })}</footer></div></div>` },

  pause: (d, u) => {
    const others = Object.entries(u.players).filter(([id]) => id !== u.me)
    return `<div class="scrim ps"><section class="paper ps-sign"><i class="ps-string"></i><p>Back in</p><b>5</b><p>minutes</p></section><nav class="ps-list" aria-label="Pause"><h2 class="sign">${d.solo ? 'Short break' : 'The night goes on'}</h2>${btn('resume', 'Back to work', { kind: 'main', first: true })}${btn('settings', 'Settings', { kind: 'plain' })}${btn('help', 'Help and rules', { kind: 'plain' })}${u.sure ? btn('leave', d.isHost && !d.solo ? 'Yes, close it for everybody' : 'Yes, go home', { kind: 'danger' }) : btn('sure', 'Leave the salon', { kind: 'plain' })}${d.code && !d.solo ? `<p class="ps-code">Code for friends <b>${esc(d.code)}</b></p>` : ''}</nav>
    ${others.length ? `<section class="ps-voice paper"><h3>Voices</h3>${others.map(([id, q]) => `<div class="ps-v">${stylist(q.look)}<label for="v-${esc(id)}">${esc(q.name)}</label><input id="v-${esc(id)}" type="range" min="0" max="2" step="0.1" value="${u.vol[id] ?? 1}" data-vol="${esc(id)}" aria-label="Volume of ${esc(q.name)}"><button type="button" class="ps-mute" data-do="mutef" data-v="${esc(id)}" aria-pressed="${!!u.muted[id]}">${icon(u.muted[id] ? 'micoff' : 'mic')}<span>${u.muted[id] ? 'Muted' : 'Mute'}</span></button></div>`).join('')}</section>` : ''}</div>` },

  settings: d => {
    const range = (k, label, show) => { const [a, b] = RANGE[k], v = d[k]; return `<div class="st-line"><label for="s-${k}">${label}</label><input type="range" id="s-${k}" data-set="${k}" min="${a}" max="${b}" step="${k === 'fov' ? 1 : .05}" value="${v}" style="--k:${((v - a) / (b - a) * 100).toFixed(1)}%"><output>${show(v)}</output></div>` }, P = v => Math.round(v * 100) + ' %'
    const pick = (k, label, opts, hint = '') => `<div class="st-line${hint ? ' two' : ''}"><span id="l-${k}">${label}${hint ? `<small>${hint}</small>` : ''}</span><div class="seg" role="radiogroup" aria-labelledby="l-${k}">${opts.map(([v, t]) => `<button type="button" role="radio" aria-checked="${String(d[k]) === String(v)}" data-do="pick" data-k="${k}" data-v="${v}">${t}</button>`).join('')}</div></div>`, onoff = [['true', 'On'], ['false', 'Off']]
    return `<div class="desk st"><section class="paper st-p"><header><h2>Settings</h2>${back('Done')}</header><div class="st-cols"><div><h3>Sound</h3>${range('master', 'Everything', P)}${range('music', 'Music', P)}${range('voice', 'Voices of friends', P)}${pick('voiceMode', 'Microphone', [['open', 'Always on'], ['push', 'Hold V'], ['off', 'Off']], 'Sheila hears it, too')}<h3>Mouse</h3>${range('sens', 'Mouse speed', v => v.toFixed(2))}<h3>Help</h3>${pick('guide', 'Show me what to do', [['first', 'At first'], ['always', 'Always'], ['off', 'Off']], 'At first: until 12 good haircuts and once for each new monster. Alone, the picture of the wish always stays, only Off hides it.')}</div>
      <div><h3>Picture</h3>${pick('quality', 'Quality', [['auto', 'Auto'], ['low', 'Low'], ['mid', 'Medium'], ['high', 'High']])}${range('fov', 'Field of view', v => Math.round(v) + '°')}${pick('bob', 'Head moves when you walk', onoff, 'Off helps against feeling sick')}${pick('flash', 'Photo flash and shaking', onoff, 'Off is easier on the eyes')}<h3>Easier to read</h3>${pick('bigText', 'Bigger text', onoff)}${pick('colorHelp', 'Patterns on the dye colours', onoff, 'Dots, stripes, lines and squares')}<div class="st-dyes${d.colorHelp ? ' chelp' : ''}">${['pink', 'green', 'blue', 'orange'].map((n, i) => `<span class="dye dye-${i + 1}"><i></i>${n}</span>`).join('')}</div></div></div></section></div>` },

  help: (d, u) => {
    const seen = new Set([...(d.seen || []), ...save.get('seen', [])]), pg = u.page, m = MONSTERS[pg], photos = save.album, mine = photos.filter(q => q.kind === pg).slice(-3)
    const tab = (id, label, off) => `<button type="button" role="tab" class="hp-tab${off ? ' off' : ''}" aria-selected="${pg === id}" data-do="page" data-v="${id}"${pg === id ? ' data-first' : ''}>${label}</button>`, K = (a, t) => `<li><span>${a}</span>${t}</li>`, pic = q => `<button type="button" class="pola" data-do="savepic" data-v="${q.id}" aria-label="Save this photo of ${esc(MONSTERS[q.kind].name)}"><img src="${esc(q.url)}" alt=""></button>`
    const page = pg === 'job' ? `<h2>The job</h2><ol class="hp-steps"><li><b>Look at the card.</b> It hangs in the back room, through the gap on the right.</li><li><b>Say what you see.</b> The one with the scissors does not see the card. Shout left, right, shorter, pink. Alone, the picture stays on your screen.</li><li><b>Cut until it matches.</b> Scissors make hair shorter, tonic longer, the dryer puffs it up.</li><li><b>Paint it.</b> Take the dye gun, press ${key('color', u.pad)} until the colour is right, aim at the hair and press ${key('fire', u.pad)}.</li><li><b>Finish.</b> When the ticket says ready, hold ${key('use', u.pad)} at the customer.</li></ol><p class="hp-foot">A bad haircut or a customer who waited too long is a strike. Too many strikes or everybody down ends the night. Hold ${key('use', u.pad)} next to a friend who is down.</p>`
      : pg === 'keys' ? `<h2>Keys</h2><ul class="hp-keys">${u.pad ? K('<kbd class="kc">Left stick</kbd>', 'walk') + K('<kbd class="kc">Right stick</kbd>', 'look') : K('<kbd class="kc">W</kbd><kbd class="kc">A</kbd><kbd class="kc">S</kbd><kbd class="kc">D</kbd>', 'walk') + K('<kbd class="kc">Mouse</kbd>', 'look')}${K(key('fire', u.pad), 'cut, grow, colour or dry')}${K(key('use', u.pad), 'use things, hold to finish or help')}${K(key('other', u.pad) + key('use', u.pad), 'push the mirror left or right')}${K(key('color', u.pad), 'change the paint in the dye gun')}${K(key('run', u.pad), 'run, and that is loud')}${K(key('ping', u.pad), 'point at something')}${K(u.pad ? '<kbd class="kc">D-pad</kbd>' : '<kbd class="kc">1</kbd> to <kbd class="kc">8</kbd>', 'quick words')}${K(key('talk', u.pad), 'talk, when it is set to hold')}${u.pad ? '' : K(key('mute'), 'microphone on or off')}${K(key('list', u.pad), 'all rules of the customers here')}${K(key('pause', u.pad), 'break')}</ul>`
        : pg === 'wall' ? `<h2>Photo wall</h2>${photos.length ? `<p class="hp-foot">Press a photo to save it as a picture.</p><div class="hp-wall">${photos.slice().reverse().map(pic).join('')}</div>` : '<p class="hp-none">No photos yet. Every finished haircut hangs here.</p>'}`
          : seen.has(pg) ? `<div class="hp-face">${face(pg)}</div><h2>${esc(m.name)}</h2><p class="hp-rule">${esc(m.rule)}</p><p class="hp-long">${esc(m.long)}</p><dl class="hp-dl"><div><dt>Waits</dt><dd>${m.patience} s</dd></div><div><dt>Tips</dt><dd>${m.tip}</dd></div></dl><h3 class="hp-h">Your photos of ${esc(m.name)}</h3><div class="hp-mine">${[0, 1, 2].map(i => mine[i] ? pic(mine[i]) : '<span class="hp-gap"></span>').join('')}</div>` : `<div class="hp-face">${unknown()}</div><h2>Not met yet</h2><p class="hp-long">This page fills itself when the customer sits down for the first time.</p>`
    return `<div class="desk hp"><div class="hp-tabs" role="tablist" aria-label="Pages">${back('Close')}${tab('job', 'The job')}${tab('keys', 'Keys')}${KINDS.map(k => tab(k, seen.has(k) ? esc(MONSTERS[k].name) : '???', !seen.has(k))).join('')}${tab('wall', `Photo wall <b>${photos.length}</b>`)}</div><section class="paper hp-page ${seen.has(pg) ? 'who' : ''}" role="tabpanel">${page}</section></div>` },

  results: d => {
    const r = d.results || {}, all = r.cuts || [], cuts = all.slice(-10), P = d.photos || {}, n = cuts.length, cols = n <= 3 ? n || 1 : n <= 4 ? 2 : n <= 6 ? 3 : n <= 8 ? 4 : 5, best = all.reduce((a, q) => !a || q.score > a.score ? q : a, null), qk = best && (d.quote || QUOTES[best.kind]?.[best.grade === 'adores' ? 0 : best.grade === 'fine' ? 1 : 2]), t0 = n * .45
    return `<div class="desk rs"><div class="rs-side"><h2 class="sign">${esc(nightOf(d.night).name)} is ${d.why ? 'over' : 'done'}</h2>${d.why ? `<p class="rs-why">${esc(d.why)}</p>` : ''}<div class="rs-stars" style="--t:${t0}s" role="img" aria-label="${r.stars | 0} of 3 stars">${[0, 1, 2].map(i => icon('star', i < r.stars ? 'on' : 'off')).join('')}</div><p class="rs-tips"><span>Tips tonight</span><b>${(r.tips ?? d.tips) | 0}</b></p>${all.length > n ? `<p>${all.length} haircuts. All of them hang on the photo wall.</p>` : ''}${qk ? `<blockquote><p>“${esc(qk)}”</p><cite>${esc(MONSTERS[best.kind]?.name || d.quoteBy || '')}, ${esc(LEVELS[d.level]?.name || 'Normal').toLowerCase()} night</cite></blockquote>` : ''}
      <div class="rs-acts">${d.next != null && d.isHost ? btn('next', `Open on ${esc(nightOf(d.next).name)}`.replace('on Overtime', 'for Overtime'), { v: d.next, kind: 'main', first: true }) : ''}${n ? btn('savepics', 'Save picture', { kind: 'plain' }) : ''}${d.isHost ? btn('again', 'Same night again', { kind: 'plain' }) + btn('toroom', 'Back to the room', { kind: 'quiet', first: d.next == null }) : `<p class="rs-wait">The one who runs the salon picks the next night.</p>${btn('title', 'Go home', { kind: 'quiet', first: true })}`}</div></div>
    <div class="rs-board" style="--cols:${cols};--rows:${Math.max(1, Math.ceil(n / cols))}">${cuts.map((q, i) => { const pic = isPic(P[q.guest]), whole = pic && n <= 3; return `<figure class="pola${whole ? ' whole' : ''}" data-k="${esc(q.guest)}" style="--i:${i};--r:${[-3, 2, -1.5, 3, -2, 1][i % 6]}deg">${pic ? `<img src="${esc(P[q.guest])}" alt="Photo of ${esc(MONSTERS[q.kind]?.name)}">` : `<span class="pola-x">${face(q.kind)}</span>`}${whole ? '' : `<figcaption>${esc(styleOf(q.style)?.name || '')}</figcaption>`}<b class="stamp ${/adores|fine/.test(q.grade) ? 'yes' : 'no'}">${esc(gradeWord(q.grade))}</b></figure>` }).join('')}${n ? '' : '<p class="rs-none">No photos tonight.</p>'}</div></div>` },

  lost: (d, u) => {
    const r = d.results || {}, at = u.clock !== undefined ? clockText(u.clock) : ''; if (d.night === 'overtime') return S.results({ ...d, next: null })
    const got = (r.cuts || []).filter(c => c.by).length     // a customer who walked out has nobody who finished him
    return `<div class="desk ls"><section class="ls-sign"><i class="ls-chain"></i><h2>Closed</h2><p>${esc(nightOf(d.night).name)}${at ? ', ' + at : ''}</p></section><section class="paper ls-p"><h3>What happened</h3><p class="ls-why">${esc(d.why || 'The night ended too early.')}</p><p class="ls-got">${got || 'No'} ${got === 1 ? 'haircut' : 'haircuts'} finished, ${((r.tips ?? d.tips) | 0) || 'no'} tips lost.</p><div class="acts">${d.isHost ? btn('again', 'Try again', { kind: 'main', first: true }) + btn('toroom', 'Back to the room', { kind: 'plain' }) : `<p class="rs-wait">The one who runs the salon opens again in a moment.</p>${btn('title', 'Go home', { kind: 'plain', first: true })}`}${btn('help', 'Read the rules', { kind: 'quiet' })}</div></section></div>` },

  error: d => `<div class="desk er"><section class="er-sign"><i></i><i></i><i></i><i></i><h2>Out of order</h2><p>${esc(d.text || 'Something broke.')}</p>${btn('back', 'All right', { kind: 'main', first: true })}</section></div>`,
  play: () => ''
}
const hostId = d => typeof d.host === 'string' ? d.host : d.isHost || d.solo ? d.me : d.players?.[0]?.id

// Writes new HTML into a living page and keeps focus, typed text and running animations.
const tpl = document.createElement('template')
function morph(a, b) {
  if (a.nodeType !== 1) { if (a.data !== b.data) a.data = b.data; return }
  for (const { name } of [...a.attributes]) if (!b.hasAttribute(name)) a.removeAttribute(name)
  for (const { name, value } of b.attributes) if (a.getAttribute(name) !== value) a.setAttribute(name, value)
  if (a.tagName === 'INPUT' && document.activeElement !== a && a.value !== b.value) a.value = b.value
  const A = [...a.childNodes], B = [...b.childNodes]
  B.forEach((n, i) => { const o = A[i]; if (!o) a.append(n); else if (o.nodeName !== n.nodeName || o.getAttribute?.('data-k') !== n.getAttribute?.('data-k')) o.replaceWith(n); else morph(o, n) }); for (let i = B.length; i < A.length; i++) A[i].remove()
}

// ---------- the parts together ----------
export function makeUI({ on = () => { } } = {}) {
  const el = id => document.getElementById(id) || document.body.appendChild(Object.assign(document.createElement('div'), { id })), hudRoot = el('hud'), root = el('ui'), tell = (w, v) => { try { on(w, v) } catch (e) { console.error(e) } }, sound = n => tell('sound', n)
  const hud = makeHud(hudRoot, { save, sound }); let cur = 'load', data = {}, under = null, leaving = false, lastSaid = 0, timers = []
  // what the player does on a screen and nobody else needs to know
  const u = { code: '', name: '', look: 0, tab: 'book', page: 'job', copied: false, sure: false, talk: {}, vol: {}, muted: {}, pad: false, get players() { return hud.players }, get me() { return hud.me }, get clock() { return hud.clock } }
  const look = () => { document.documentElement.classList.toggle('bigtext', !!save.settings.bigText); hudRoot.classList.toggle('chelp', !!save.settings.colorHelp) }
  const focusables = () => [...root.querySelectorAll('button,input')].filter(e => !e.disabled && e.offsetParent !== null)
  function draw(fresh) {
    const h = S[cur] ? S[cur](data, u) : ''; if (fresh) root.innerHTML = h; else { tpl.innerHTML = `<div>${h}</div>`; const b = tpl.content.firstChild; b.id = 'ui'; b.className = root.className; for (const { name, value } of root.attributes) b.setAttribute(name, value); morph(root, b) }
    if (fresh || !root.contains(document.activeElement)) (root.querySelector('[data-first]') || focusables()[0])?.focus({ preventScroll: true })
  }
  function show(name, d = {}) {
    if (!S[name]) { console.warn('no screen', name); return }
    // the room gets news all the time, also while its owner reads the settings. Then the news waits below
    if (name === 'room' && /^(settings|help|name)$/.test(cur) && under?.name === 'room' && !leaving) { under.data = d; return }
    if (name === 'title') { u.muted = {}; u.vol = {} }   // the next room has other friends
    const fresh = name !== cur; if (fresh) { timers.forEach(clearTimeout); timers = []; under = /^(settings|help|name)$/.test(name) ? { name: cur, data } : null; u.sure = false; u.copied = false }
    leaving = false; cur = name; data = d; if (fresh) { if (name === 'name') { u.name = d.then ? '' : String(d.name || ''); u.look = d.look | 0 } if (name === 'room' && !/room/.test(root.dataset.was || '')) u.tab = 'book'; if (name === 'help') u.page = lastKind() || 'job' }
    root.dataset.was = name; root.className = 's-' + name + (d.still ? ' still' : '') + (document.documentElement.classList.contains('keys') ? ' keys' : ''); root.hidden = name === 'play'; hudRoot.hidden = name !== 'play'; look(); draw(fresh); if (name === 'play') document.activeElement?.blur?.(); if (fresh && !d.still && (name === 'results' || name === 'lost' && d.night === 'overtime')) drops(); if (fresh && !d.still && name === 'lost') sound('lost')
  }
  const lastKind = () => { const k = hud.card; return k && MONSTERS[k] ? k : null }
  function drops() { const n = Math.min(10, data.results?.cuts?.length || 0), at = (f, s) => timers.push(setTimeout(f, s * 1000)); for (let i = 0; i < n; i++) at(() => sound('photo'), .25 + i * .45); for (let i = 0; i < (data.results?.stars | 0); i++) at(() => sound('star'), n * .45 + .5 + i * .35) }

  // ---------- presses ----------
  const code = s => String(s || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 5)
  async function copy() { const t = /^https?:/.test(data.link || '') ? data.link : data.code || ''; let ok = false; try { await navigator.clipboard.writeText(t); ok = true } catch { const a = document.createElement('textarea'); a.value = t; a.className = 'sr'; document.body.append(a); a.select(); try { ok = document.execCommand('copy') } catch { } a.remove() } if (cur !== 'room') return; u.copied = ok; draw(); root.querySelector('[data-do=copy]')?.focus(); timers.push(setTimeout(() => { u.copied = false; if (cur === 'room') draw() }, 2200)) }
  function setOne(k, v) { data = { ...data, [k]: v }; tell('set', { [k]: v }); if (save.settings[k] !== v) save.set('settings', { ...save.settings, [k]: v }); look() }
  const DO = {
    joincode: () => { const c = code(u.code); if (c.length < 5) { root.querySelector('[data-in=code]')?.focus(); shake('.tt-join'); return } tell('join', c) },
    rename: () => show('name', { ...data, then: false }), look: v => { u.look = +v; draw() }, me: () => tell('me', { name: u.name.trim() || lookOf(u.look).name, look: u.look }), namecancel: () => leave(),
    micyes: () => tell('mic', true), micno: () => { setOne('voiceMode', 'off'); tell('mic', false) }, copy, tab: v => { u.tab = v; draw() }, night: v => tell('night', v === 'overtime' ? v : +v), next: v => tell('next', v === 'overtime' ? v : +v), ready: v => tell('ready', v === '1'),
    sure: () => { u.sure = true; draw(); root.querySelector('[data-do=leave]')?.focus() }, page: v => { u.page = v; draw(); root.querySelector('.hp-page')?.scrollTo(0, 0) }, pick: (v, e) => { setOne(e.dataset.k, v === 'true' ? true : v === 'false' ? false : v); draw() }, back: () => leave(),
    mutef: id => { u.muted[id] = !u.muted[id]; tell('mute', { id, on: u.muted[id] }); draw() }, savepics: () => savePicture(data), savepic: id => { const q = save.album.find(q => String(q.id) === id); if (q) download(q.url, `dead-ends-${q.kind}-${q.id}.${/png/.test(q.url.slice(0, 20)) ? 'png' : 'jpg'}`) } }
  // the end of a night is not a place MAIN knows how to come back to, so the rules return to it from here
  function leave() { if (cur === 'help' && /^(results|lost)$/.test(under?.name)) return show(under.name, { ...under.data, still: true }); leaving = true; tell('back'); if (leaving) leaving = false }
  function shake(q) { const e = root.querySelector(q); if (!e) return; e.classList.remove('shake'); void e.offsetWidth; e.classList.add('shake'); sound('no') }
  function press(e) { const w = e.dataset.do, v = e.dataset.v; if (e.getAttribute('aria-disabled') === 'true') { e.classList.remove('shake'); void e.offsetWidth; e.classList.add('shake'); return sound('no') } sound(/^(back|leave|namecancel|title)$/.test(w) ? 'back' : /^(me|buy|start|ready)$/.test(w) ? 'stamp' : 'press'); DO[w] ? DO[w](v, e) : tell(w, v) }
  root.addEventListener('click', e => { const b = e.target.closest('[data-do]'); if (b && b.type !== 'submit') press(b) })
  root.addEventListener('submit', e => { e.preventDefault(); const f = e.target.dataset.form; sound('press'); if (f === 'join') DO.joincode(); else if (f === 'me') DO.me() })
  root.addEventListener('input', e => { const t = e.target, d = t.dataset; if (d.in === 'code') { u.code = t.value = code(t.value) } else if (d.in === 'name') u.name = t.value; else if (d.set) { const v = +t.value, [a, b] = RANGE[d.set]; t.style.setProperty('--k', ((v - a) / (b - a) * 100).toFixed(1) + '%'); setOne(d.set, v); draw() } else if (d.vol) { u.vol[d.vol] = +t.value; tell('volume', { id: d.vol, v: +t.value }) } })

  // ---------- keyboard and gamepad: one way to walk through every screen ----------
  function step(dx, dy) {
    const all = focusables(), a = document.activeElement; if (!all.length) return; if (!root.contains(a)) return all[0].focus()
    if (dx && a.type === 'range') { const s = +a.step || 1; a.value = +a.value + dx * s * (a.dataset.set === 'fov' ? 5 : 1); a.dispatchEvent(new Event('input', { bubbles: true })); return }
    const r = a.getBoundingClientRect(), gap = (p0, p1, q0, q1) => Math.max(0, q0 - p1, p0 - q1); let best = null, bd = 1e9
    for (const e of all) { if (e === a) continue; const q = e.getBoundingClientRect(), f = dx ? (dx > 0 ? q.left - r.right : r.left - q.right) : (dy > 0 ? q.top - r.bottom : r.top - q.bottom); if (f < -4) continue; const s = dx ? gap(r.top, r.bottom, q.top, q.bottom) : gap(r.left, r.right, q.left, q.right), c = dx ? Math.abs(q.top + q.bottom - r.top - r.bottom) / 2 : Math.abs(q.left + q.right - r.left - r.right) / 2, d = Math.max(0, f) + s * 2.5 + c * .15; if (d < bd) { bd = d; best = e } }
    if (best) { best.focus(); best.scrollIntoView({ block: 'nearest' }); if (performance.now() - lastSaid > 60) { lastSaid = performance.now(); sound('move') } }
  }
  const mode = k => { root.classList.toggle('keys', k); document.documentElement.classList.toggle('keys', k) }
  function escape() { if (/^(settings|help|name|error)$/.test(cur)) { sound('back'); leave() } else if (cur === 'pause') tell('resume'); else if (cur === 'mic') DO.micno(); else if (cur === 'wait') tell('leave') }
  // runs before the game's own key handler, so a key never does two things
  addEventListener('keydown', e => {
    if (cur === 'play' || root.hidden) return; const D = { ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0] }[e.code], a = document.activeElement, field = a?.tagName === 'INPUT' && a.type !== 'range'; if (/^(Tab|Arrow|Enter|Space)/.test(e.code)) setPad(false), mode(true)
    if (e.code === 'Escape' || e.code === 'KeyP' && cur === 'pause') { e.preventDefault(); e.stopImmediatePropagation(); if (!e.repeat) escape() }     // P opens the pause, so P closes it, too
    // Tab goes round in a circle, otherwise it falls out of the page after the last button
    else if (e.code === 'Tab') { const all = focusables(), i = all.indexOf(a); e.preventDefault(); e.stopImmediatePropagation(); const n = all[(i + (e.shiftKey ? (i < 0 ? 0 : -1) : 1) + all.length) % all.length]; n?.focus(); n?.scrollIntoView({ block: 'nearest' }) }
    else if (D && !(field && D[0] && a.selectionStart !== (D[0] > 0 ? a.value.length : 0))) { e.preventDefault(); e.stopImmediatePropagation(); step(...D) }
    else if (!field) e.stopImmediatePropagation() }, true)
  addEventListener('mousemove', e => { if (e.movementX || e.movementY) { mode(false); setPad(false) } }, true)
  root.addEventListener('mouseover', e => { const b = e.target.closest('button'); if (b && !root.classList.contains('keys') && b !== root.$over) { root.$over = b; sound('move') } })
  function setPad(v) { if (u.pad === v) return; u.pad = v; if (cur === 'title' || cur === 'help') draw() }
  // the pad walks the menus here. In the salon input.js reads it
  let held = {}, wait = 0
  function pad(t) {
    requestAnimationFrame(pad); const p = [...(navigator.getGamepads?.() || [])].find(q => q?.connected && q.buttons.length > 9); if (!p) return
    const b = i => !!p.buttons[i]?.pressed, x = (b(15) || p.axes[0] > .55) - (b(14) || p.axes[0] < -.55), y = (b(13) || p.axes[1] > .55) - (b(12) || p.axes[1] < -.55), now = { a: b(0), b: b(1), l: b(4), r: b(5) }, was = held; held = now; if (cur === 'play' || root.hidden) return
    if (x || y) { if (t > wait) { wait = t + (wait < 0 ? 380 : 140); setPad(true); mode(true); step(y ? 0 : x, y) } } else wait = -1
    if (now.a && !was.a) { setPad(true); mode(true); const e = document.activeElement; if (!root.contains(e)) focusables()[0]?.focus(); else if (e.type === 'range') return; else if (e.dataset.in === 'code') DO.joincode(); else if (e.dataset.in === 'name') { sound('press'); DO.me() } else if (e.type === 'submit') DO.joincode(); else press(e) }
    if (now.b && !was.b) { setPad(true); mode(true); escape() }
    if ((now.l && !was.l || now.r && !was.r) && cur === 'room') DO.tab(u.tab === 'book' ? 'shop' : 'book') }
  requestAnimationFrame(pad)

  look(); hudRoot.hidden = true; root.className = 's-load'; draw(true); document.getElementById('boot')?.remove()
  return {
    show, hud: hud.frame, event: hud.event, word: hud.word, list: hud.list, get learning() { return hud.learning }, get screen() { return cur },
    toast(text) { if (cur === 'play') return hud.toast(text); const t = el('ui-toast'); t.textContent = text; t.setAttribute('role', 'status'); t.classList.remove('pop'); void t.offsetWidth; t.classList.add('pop') },
    voice(l) { u.talk = l && typeof l === 'object' ? l : {}; hud.voice(u.talk); if (cur === 'room') for (const e of root.querySelectorAll('[data-talk]')) e.style.setProperty('--v', clamp((u.talk[e.dataset.talk] || 0) * 2.4).toFixed(1)) } }
}

// ---------- pictures to take home ----------
function download(url, name) { const a = document.createElement('a'); a.href = url; a.download = name; document.body.append(a); a.click(); a.remove() }
export async function picture(d) {
  const cuts = (d.results?.cuts || []).slice(-8), n = cuts.length, cols = n <= 3 ? n : n <= 4 ? 2 : n <= 6 ? 3 : 4, rows = Math.ceil(n / cols), c = document.createElement('canvas'), g = c.getContext('2d'), W = 1600, H = 1000, ink = '#231a17'; c.width = W; c.height = H; await document.fonts.ready
  g.fillStyle = '#a8d2c0'; g.fillRect(0, 0, W, H); g.strokeStyle = '#7a2329'; g.lineWidth = 24; g.strokeRect(12, 12, W - 24, H - 24); g.fillStyle = '#7a2329'; g.font = '104px "Erica One"'; g.textBaseline = 'alphabetic'; g.fillText('BAD HAIR NIGHT', 64, 138); g.fillStyle = ink; g.font = '44px "Big Shoulders"'; g.textAlign = 'right'; g.fillText(`${nightOf(d.night).name}. ${(d.results.tips ?? d.tips) | 0} tips, ${d.results.stars | 0} of 3 stars`, W - 64, 130); g.textAlign = 'left'
  const top = 176, h = (H - top - 48) / rows, w = (W - 96) / cols, s = Math.min(h / 600, w / 520)
  await Promise.all(cuts.map(async (q, i) => { const src = d.photos?.[q.guest], im = new Image(); im.src = isPic(src) ? src : 'data:image/svg+xml,' + encodeURIComponent(face(q.kind).replace('<svg ', '<svg xmlns="http://www.w3.org/2000/svg" width="400" height="400" ')); try { await im.decode() } catch { return }
    const x = 48 + w * (i % cols + .5), y = top + h * (Math.floor(i / cols) + .5); g.save(); g.translate(x, y); g.rotate([-3, 2, -1.5, 3, -2, 1][i % 6] * Math.PI / 180); g.scale(s, s); g.fillStyle = '#0005'; g.fillRect(-232, -270, 480, 560); if (isPic(src)) g.drawImage(im, -240, -280, 480, 560); else { g.fillStyle = '#f8f0dc'; g.fillRect(-240, -280, 480, 560); g.fillStyle = '#33454a'; g.fillRect(-210, -250, 420, 420); g.drawImage(im, -180, -220, 360, 360); g.fillStyle = ink; g.font = '44px "Big Shoulders"'; g.textAlign = 'center'; g.fillText(styleOf(q.style)?.name || '', 0, 236) } g.restore() }))
  return c.toDataURL('image/jpeg', .9)
}
async function savePicture(d) { download(await picture(d), `bad-hair-night-${nightOf(d.night).name.toLowerCase()}.jpg`) }
