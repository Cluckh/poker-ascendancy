{
const $ = id => document.getElementById(id), P = Poker;
const esc = s => nb(s).replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';');
const nb = s => String(s ?? '').replace(/(\d)-(?=[бb])/gi, '$1\u2011');          // «3-бет» не розривається між рядками
const num = x => String(Math.round(x * 10) / 10).replace('.', ',');
const pct = x => Math.round(x * 100) + '%';
const calm = matchMedia('(prefers-reduced-motion:reduce)').matches;
const GLYPH = { s: '♠', h: '♥', d: '♦', c: '♣' };
const TRUST = { theory: 'Міцна теорія, у ній я впевнений.', pool: 'Рішення тримається на припущенні про пул, не на виміряній статистиці.', est: 'Близький спот, це моя оцінка.' };
const cardHtml = c => `<div class="card ${c[1]}">${c[0] === 'T' ? '10' : c[0]}<i>${GLYPH[c[1]]}</i></div>`;
const split = s => P.cards(s).map(P.name);   // лише справжні карти, нічого іншого в розмітку

/* ---------- Збережене ---------- */
let S = { log: {}, pre: {}, custom: [], events: [], set: {} };
try { S = { ...S, ...JSON.parse(localStorage.getItem('poker-trainer') || '{}') }; } catch {}
Object.assign(Feel.opt, S.set);
let cloud = null, dirty = 0;           // cloud: колекція db, коли сторінка відкрита в Claude
function save() {
  try { localStorage.setItem('poker-trainer', JSON.stringify(S)); } catch {}
  if (cloud) { clearTimeout(dirty); dirty = setTimeout(() => cloud.doc('progress').set({ log: S.log, pre: S.pre }).catch(() => {}), 800); }
}
// Журнал відповідей: один запис на рішення, готовий до вивантаження у зовнішню статистику
const event = e => { S.events.push({ id: crypto.randomUUID?.() || Date.now().toString(36) + Math.random().toString(36).slice(2), at: new Date().toISOString(), ...e }); if (S.events.length > 5000) S.events.shift(); };
const all = () => [...SPOTS, ...S.custom];
const count = n => n + ' ' + (n % 10 === 1 && n % 100 !== 11 ? 'рішення' : n % 10 > 1 && n % 10 < 5 && (n % 100 < 10 || n % 100 > 20) ? 'рішення' : 'рішень');
const stepsOf = t => all().filter(s => !t || s.theme === t).flatMap(s => s.steps.map((_, i) => s.id + ':' + i));

/* ---------- Стан гри ---------- */
let picks = [];                       // вибір на кожній вулиці поточної роздачі
let mode = 'home', theme = '', spot, step = 0, picked = -1, drill = null, vsIdx = 0, combos = null, sample = null;

let stale = false;                    // вийшла нова версія, перезавантажимось між роздачами
const fresh = go => { try { sessionStorage.setItem('go', go); } catch {} location.reload(); };
const weak = s => s.steps.some((_, i) => S.log[s.id + ':' + i]?.g < 2);
const pool = () => all().filter(s => !theme || (theme === '!' ? weak(s) : s.theme === theme));
function nextSpot() {
  if (stale) return fresh('t' + theme);
  let list = pool();
  if (!list.length) return menu();                      // помилок більше немає
  if (list.length > 1) list = list.filter(s => s !== spot);
  const rank = s => {                                   // спершу нові, далі помилки, далі давні; рівні навмання
    const l = s.steps.map((_, i) => S.log[s.id + ':' + i]);
    if (l.some(x => !x)) return Math.random();
    const g = Math.min(...l.map(x => x.g)), age = (Date.now() - Math.min(...l.map(x => x.t))) / 864e5;
    return 10 + g * 10 - Math.min(age, 9) + Math.random();
  };
  play(list.map(s => [rank(s), s]).sort((a, b) => a[0] - b[0])[0][1]);
}
function play(s, i = 0, was = []) { view('spot'); spot = s; step = i; picked = -1; picks = [...was]; drift(); draw(true); }

/* ---------- Стіл ---------- */
const SEAT = [[50, 95], [10, 69], [10, 28], [50, 5], [90, 28], [90, 69]], BET = [[73, 74], [26, 58], [29, 20], [50, 18], [71, 20], [74, 58]];
let shownBoard = '', shownPot = 0;
function table(o) {                                     // {hero, vill, live, cards, board, bets, pot, left, fresh}
  const at = p => (P.POS.indexOf(p) - P.POS.indexOf(o.hero) + 6) % 6, box = $('table');
  const seats = P.POS.map(p => {
    const [x, y] = SEAT[at(p)], me = p === o.hero, on = me || p === o.vill || o.live?.includes(p);
    return `<div class="seat ${me ? 'me' : ''} ${p === o.vill ? 'vill' : ''} ${on ? '' : 'out'} ${p === 'BTN' ? 'dealer' : ''}" style="left:${x}%;top:${y}%"><b>${p}</b><span>${me ? num(o.left) + ' bb' : on ? (p === o.vill ? 'суперник' : 'у грі') : 'фолд'}</span></div>`;
  }).join('');
  const bets = Object.entries(o.bets).filter(([, v]) => v > 0).map(([p, v]) => `<div class="bet" data-s="${at(p)}" style="left:${BET[at(p)][0]}%;top:${BET[at(p)][1]}%">${num(v)}</div>`).join('');
  box.innerHTML = `<div class="felt"></div>${seats}${bets}<div class="board" style="left:50%;top:42%">${split(o.board).map(cardHtml).join('')}</div>` +
    (o.pot ? `<div class="pot" style="left:50%;top:${o.board ? 59 : 42}%">Банк <b>${num(o.pot)}</b>${o.call ? `<span> · до колу ${num(o.call)}</span>` : ''}</div>` : '') +
    `<div class="hand" style="left:50%;top:78%">${split(o.cards).map(cardHtml).join('')}</div>`;
  const oldB = !o.fresh && (o.board || '').startsWith(shownBoard) ? shownBoard.length / 2 : 0;
  if (o.fresh) split(o.cards).forEach((_, i) => Feel.play('card', i * .11));
  split(o.board).slice(oldB).forEach((_, i) => Feel.play('card', (o.fresh ? .26 : .06) + i * .11));
  if (bets) Feel.play('chip', o.fresh ? .5 : .4);
  if (calm) { shownBoard = o.board || ''; return; }
  const ease = 'cubic-bezier(.2,.8,.2,1)', w = box.clientWidth, h = box.clientHeight;
  if (o.fresh) box.querySelectorAll('.hand .card').forEach((c, i) => c.animate([{ transform: `translateY(${-h * .4}px) rotate(-25deg) scale(.6)`, opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 620, delay: i * 110, easing: ease, fill: 'backwards' }));
  const old = oldB;
  box.querySelectorAll('.board .card').forEach((c, i) => { if (i >= old) c.animate([{ transform: 'rotateY(-95deg) translateY(-14px)', opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 560, delay: (o.fresh ? 260 : 60) + (i - old) * 110, easing: ease, fill: 'backwards' }); });
  box.querySelectorAll('.bet').forEach(b => { const s = +b.dataset.s, dx = (SEAT[s][0] - BET[s][0]) * w / 100, dy = (SEAT[s][1] - BET[s][1]) * h / 100; b.animate([{ transform: `translate(calc(-50% + ${dx}px),calc(-50% + ${dy}px)) scale(.5)`, opacity: 0 }, { transform: 'translate(-50%,-50%)', opacity: 1 }], { duration: 520, delay: o.fresh ? 320 : 220, easing: ease, fill: 'backwards' }); });
  const pot = box.querySelector('.pot b');
  if (pot) { const from = o.fresh ? 0 : shownPot, t0 = performance.now(); const tick = t => { const k = Math.min(1, Math.max(0, (t - t0) / 700)), e = 1 - (1 - k) ** 3; pot.textContent = num(from + (o.pot - from) * e); if (k < 1 && pot.isConnected) requestAnimationFrame(tick); }; requestAnimationFrame(tick); }
  shownBoard = o.board || ''; shownPot = o.pot || 0;
}

/* ---------- Сітка ранжу ---------- */
const classAt = (r, c) => { const a = 12 - r, b = 12 - c; return r === c ? P.R[a] + P.R[a] : r < c ? P.R[a] + P.R[b] + 's' : P.R[b] + P.R[a] + 'o'; };
const heroClass = cards => { const c = P.cards(cards); return P.classOf(c); };
function gridHtml(level, you, tap) {
  let h = '';
  for (let r = 0; r < 13; r++) for (let c = 0; c < 13; c++) { const k = classAt(r, c), v = level(k); h += `<${tap ? 'button' : 'div'} class="cell ${v === 1 ? 'on' : v > 0 ? 'part' : ''} ${k === you ? 'you' : ''}" data-k="${k}">${k}</${tap ? 'button' : 'div'}>`; }
  return `<div class="grid">${h}</div>`;
}
const share = k => { const a = P.combos(k); return a.filter(c => combos.has(P.key(c))).length / a.length; };
function calc(st, m) {
  if (!$('eqv')) return;                                // уже перейшли далі
  const r = P.equity(spot.cards, st.b, [...combos.values()], 12000), eq = r ? r.eq : null;
  $('eqv').textContent = eq === null ? '—' : pct(eq); $('eqn').textContent = r ? r.combos : 0;
  $('eqbar').style.width = (eq || 0) * 100 + '%';
}
function loadRange(st) { combos = new Map(P.range(st.vs[vsIdx][1]).map(c => [P.key(c), c])); }

/* ---------- Панель рішень ---------- */
function draw(fresh) {
  document.body.classList.remove('ans');
  if (mode === 'pre') return drawPre(fresh);
  const st = spot.steps[step], m = spot.nocards ? null : P.math(spot, st);
  $('title').textContent = nb(spot.title);
  if (m) table({ ...spot, board: st.b, bets: st.bets || (st.b ? {} : m.bets), ...(st.b ? {} : { bets: m.bets }), pot: m.pot, call: m.call, left: m.left, fresh });
  else table({ hero: spot.hero, vill: '', cards: '', board: '', bets: {}, pot: 0, left: 100, fresh });
  const n = spot.steps.length;
  $('panel').innerHTML = `<div class="ask"><p class="who">${esc(spot.who)}${n > 1 ? ` · рішення\u00a0${step + 1}\u00a0з\u00a0${n}` : ''}</p><p class="line">${esc(st.line)}</p><p class="q">${esc(st.q)}</p></div>
    <div class="opts">${st.o.map((o, i) => `<button class="opt ${o.t.length > 18 ? 'long' : ''}" data-i="${i}">${esc(o.t)}<small>${Sizing.label(spot, st, o)}</small></button>`).join('')}</div>${m ? '<button class="link" id="hintb" aria-expanded="false">Підказка по сайзингу</button><div id="tip" hidden></div>' : ''}<div id="after"></div>`;
  if (m) $('hintb').onclick = () => { const t = $('tip'); t.hidden = !t.hidden; $('hintb').setAttribute('aria-expanded', !t.hidden); t.innerHTML = Sizing.tip(spot, st).map(x => `<p>${esc(x)}</p>`).join(''); Feel.play('tap'); };
  Feel.wire($('panel'));
  $('panel').querySelectorAll('.opt').forEach(b => b.onclick = () => pick(+b.dataset.i));
  if (!calm && !fresh) $('panel').animate([{ opacity: 0, transform: 'translateY(10px)' }, { opacity: 1, transform: 'none' }], { duration: 400, easing: 'ease-out' });
  if (picked >= 0) reveal();
}
function pick(i) {
  if (picked >= 0) return;
  picked = i; picks[step] = i;
  const k = spot.id + ':' + step, g = spot.steps[step].o[i].g, l = S.log[k];
  S.log[k] = { g, t: Date.now(), n: (l?.n || 0) + 1 };
  S.resume = step < spot.steps.length - 1 ? { id: spot.id, step: step + 1, picks: [...picks] } : null;
  event({ kind: 'spot', spot: spot.id, step, theme: spot.theme, theme_name: THEMES[spot.theme], spot_name: spot.title, pos: spot.hero, choice: spot.steps[step].o[i].t, grade: g });
  Feel.play(['bad', 'fine', 'good'][g], .05); Feel.buzz([[30, 60, 30], 18, 10][g]);
  save(); reveal();
}
let tab = 'why';
function reveal() {
  const st = spot.steps[step], box = $('panel').querySelector('.opts'), last = step === spot.steps.length - 1;
  document.body.classList.add('ans');
  box.classList.add('done');
  box.querySelectorAll('.opt').forEach((b, i) => { b.classList.add('g' + st.o[i].g); b.classList.toggle('me', i === picked); b.onclick = () => { view = i; tab = 'why'; Feel.play('tap'); show(); }; });
  const tabs = [['why', 'Розбір'], ...(st.vs?.length ? [['range', 'Ранж']] : []), ...(step ? [['line', 'Вулиці']] : []), ['ask', 'Питання']];
  $('after').className = 'after';
  $('after').innerHTML = `<p class="verdict"></p><div class="seg" role="tablist">${tabs.map(([k, n]) => `<button class="tab" role="tab" data-k="${k}">${n}</button>`).join('')}</div>
    <div id="body" role="tabpanel"></div><div class="next"><button class="go" id="next">${last ? 'Наступна роздача' : 'Грати далі'}</button></div>`;
  let view = picked;
  const best = st.o.filter(x => x.g === 2).map(x => x.t).join(' або ').toLowerCase(), g = st.o[picked].g;
  const show = () => {
    const v = st.o[view], h = $('after').querySelector('.verdict'), body = $('body');
    h.className = 'verdict g' + v.g;
    h.textContent = nb(view === picked ? ['Помилка. Краще ' + best, 'Можна, але краще ' + best, 'Сильне рішення'][g] : v.t + ': ' + ['помилка', 'прийнятно', 'сильне рішення'][v.g]);
    box.querySelectorAll('.opt').forEach((b, i) => b.setAttribute('aria-pressed', i === view));
    $('after').querySelectorAll('.tab').forEach(b => b.setAttribute('aria-selected', b.dataset.k === tab));
    body.className = 'at-' + tab; body.scrollTop = 0;
    if (tab === 'range') { vsIdx = 0; loadRange(st); body.innerHTML = '<div class="eq" id="eq"></div>'; equityBox(st); }
    else if (tab === 'line') { body.innerHTML = review(last); if ($('whole')) $('whole').onclick = wholeHand; }
    else if (tab === 'ask') {
      body.innerHTML = sample ? `<form id="chat"><label for="ques">Запитай про цю роздачу</label><div class="row"><input id="ques" autocomplete="off" placeholder="А якби він був фішем?"><button class="ghost">Запитати</button></div></form><p class="reply" id="reply" hidden></p>` : `<p class="say">Тут питання можна поставити в чаті проєкту: скопіюй роздачу й встав її туди.</p><button class="ghost" id="copy">Скопіювати роздачу для Claude</button>`;
      if (sample) { $('chat').onsubmit = askAbout; const old = talk.k === spot.id + step && talk[talk.length - 1]; if (old?.role === 'assistant') { $('reply').hidden = false; $('reply').textContent = old.content; } } else $('copy').onclick = e => copy(describe() + '\nМоє питання: ', e.currentTarget);
    } else body.innerHTML = `<p class="say">${esc(v.c)}</p>${st.vs?.length ? `<p class="sum" id="sum"></p>` : ''}${st.o[st.played] ? `<p class="trust">За столом ти обрав: ${esc(st.o[st.played].t)}.</p>` : ''}
      <dl><div><dt>Теорія</dt><dd>${esc(st.th)}</dd></div><div><dt>${spot.nocards ? 'На практиці' : 'Поправка на пул'}</dt><dd>${esc(st.pool)}</dd></div></dl>
      <p class="trust">${spot.nocards ? '' : TRUST[st.trust] || TRUST.est}${spot.ai ? ' Роздачу щойно склав Claude, поради ніхто не вичитував.' : ''}</p>`;
    if ($('sum')) requestAnimationFrame(() => setTimeout(() => {
      const e = $('sum'), m = P.math(spot, st), q = e && P.equity(spot.cards, st.b, st.vs[0][1], 8000);
      if (q) e.innerHTML = `<b>${pct(q.eq)}</b> еквіті проти ранжу «${esc(st.vs[0][0])}»${m.call ? `, для колу треба <b>${pct(m.need)}</b>` : ''}`;
    }));
    if (!calm) body.animate([{ opacity: 0, transform: 'translateY(8px)' }, { opacity: 1, transform: 'none' }], { duration: 280, easing: 'ease-out' });
    Feel.wire($('panel'));
  };
  if (!tabs.some(t => t[0] === tab)) tab = 'why';
  $('after').querySelectorAll('.tab').forEach(b => b.onclick = () => { tab = b.dataset.k; Feel.play('tap'); show(); });
  $('next').onclick = () => { tab = 'why'; if (last) nextSpot(); else { step++; picked = -1; draw(false); } Feel.buzz(8); };
  show();
}
/* ---------- Твоя гра по всіх вулицях ---------- */
const street = st => ({ 0: 'Префлоп', 6: 'Флоп', 8: 'Тьорн', 10: 'Рівер' })[(st.b || '').length];
function review(last) {
  const seen = spot.steps.map((st, i) => [st, st.o[picks[i]]]).filter(x => x[1]), bad = seen.filter(x => x[1].g < 2).sort((a, b) => a[1].g - b[1].g), clean = seen.length - bad.length;
  return `<section class="hand-review"><ol>${seen.map(([st, o]) => `<li class="g${o.g}"><b>${street(st)}: ${esc(o.t.toLowerCase())}</b><span>${o.g === 2 ? 'сильно' : 'краще ' + esc(st.o.find(x => x.g === 2).t.toLowerCase())}</span><p>${esc(o.c)}</p></li>`).join('')}</ol>
    <p class="total">${bad.length ? `Сильних рішень: ${clean} з ${seen.length}.` : 'Усі вулиці зіграно сильно.'}${spot.real ? ' Роздача йшла так, як ти зіграв за столом.' : ''}</p>
    ${sample && last ? '<button class="ghost" id="whole">Детальний розбір від Claude</button><p class="reply" id="wholeText" aria-live="polite" hidden></p>' : ''}</section>`;
}
async function wholeHand() {
  const out = $('wholeText'), b = $('whole'); b.hidden = true; out.hidden = false; out.textContent = 'Дивлюсь усю роздачу…';
  const hist = spot.steps.map((st, i) => { const m = P.math(spot, st); return `${street(st)} ${st.b || ''}: ${st.line} Банк ${m.pot}, до колу ${m.call}. Учень: ${st.o[picks[i]]?.t || 'пропустив'}.${st.o[st.played] ? ` За столом зіграв: ${st.o[st.played].t}.` : ''} За тренажером найкраще: ${st.o.filter(o => o.g === 2).map(o => o.t).join(' або ')}. Ранжі: ${JSON.stringify(st.vs || [])}`; }).join('\n');
  try { out.textContent = (await sample(`${COACH}\nРозбери гру учня по кожній вулиці цієї роздачі: що добре, що ні, який сайз кращий і чому, що планувати наперед. До 200 слів, звичайним текстом без розмітки, кожна вулиця з нового рядка. ${spot.real ? 'Це справжня роздача учня: вона йшла так, як він зіграв за столом, а не найкращою дією. Його відповіді в тренажері можуть відрізнятися від гри за столом.' : 'Роздача на кожній вулиці йшла найкращою дією, навіть якщо учень вибрав інше.'} Закінчи одним правилом, яке варто запам'ятати.\n\n${spot.title}. Учень ${spot.hero} з ${spot.cards}, суперник ${spot.vill}: ${spot.who}.\n${hist}`, { tools: TOOLS, modelTier: 'complex', onText: ({ text }) => { out.textContent = text; } })).text; }
  catch (e) { out.textContent = e?.code === 'rate_limited' ? 'Ліміт запитів вичерпано, спробуй пізніше.' : 'Не вдалося отримати розбір. Спробуй ще раз.'; b.hidden = false; }
}
function equityBox(st) {
  const m = P.math(spot, st);
  $('eq').innerHTML = `${st.vs.length > 1 ? `<div class="tabs">${st.vs.map((v, i) => `<button class="tab" aria-pressed="${i === vsIdx}" data-i="${i}">${esc(v[0])}</button>`).join('')}</div>` : ''}
    <div class="nums"><div><b id="eqv"></b>твоя еквіті</div>${m.call ? `<div><b>${pct(m.need)}</b>потрібно для колу</div>` : ''}<div><b id="eqn"></b>комбінацій</div></div>
    <div class="bar"><i id="eqbar" style="width:0"></i>${m.call ? `<u style="left:${m.need * 100}%"></u>` : ''}</div>
    ${gridHtml(share, '', true)}<p class="note">Ранж це моє припущення. Натискай клітинки, щоб змінити його.</p>`;
  $('eq').querySelectorAll('.tab').forEach(b => b.onclick = () => { vsIdx = +b.dataset.i; loadRange(st); $('eq').querySelectorAll('.tab').forEach((x, i) => x.setAttribute('aria-pressed', i === vsIdx)); paint(); calc(st, m); });
  const paint = () => $('eq').querySelectorAll('.cell').forEach(c => { const v = share(c.dataset.k); c.classList.toggle('on', v === 1); c.classList.toggle('part', v > 0 && v < 1); });
  $('eq').querySelector('.grid').onclick = e => {
    const k = e.target.dataset.k; if (!k) return;
    const on = share(k) > 0;
    for (const c of P.combos(k)) on ? combos.delete(P.key(c)) : combos.set(P.key(c), c);
    paint(); calc(st, m);
  };
  requestAnimationFrame(() => requestAnimationFrame(() => calc(st, m)));
}

/* ---------- Префлоп ---------- */
const sets = {};
for (const p in RFI) sets[p] = { core: new Set(P.classes(RFI[p].core)), mix: new Set(P.classes(RFI[p].mix)) };
const level = (p, k) => sets[p].core.has(k) ? 1 : sets[p].mix.has(k) ? .5 : 0;
function startPre() { view('pre'); drill = null; drift(); dealPre(); }
function dealPre() {
  if (stale) return fresh('pre');
  const pos = Object.keys(RFI)[Math.random() * 5 | 0], near = [];
  for (let r = 0; r < 13; r++) for (let c = 0; c < 13; c++) { const v = level(pos, classAt(r, c)); if ([[0, 1], [1, 0], [0, -1], [-1, 0]].some(([a, b]) => r + a >= 0 && r + a < 13 && c + b >= 0 && c + b < 13 && level(pos, classAt(r + a, c + b)) !== v)) near.push(classAt(r, c)); }
  const k = Math.random() < .7 ? near[Math.random() * near.length | 0] : classAt(Math.random() * 13 | 0, Math.random() * 13 | 0);
  const cs = P.combos(k), c = cs[Math.random() * cs.length | 0];
  drill = { pos, k, cards: c.map(P.name).join(''), did: null }; draw(true);
}
function drawPre(fresh) {
  const d = drill, size = RFI[d.pos].size, i = P.POS.indexOf(d.pos);
  $('title').textContent = 'Відкриття префлоп';
  table({ hero: d.pos, vill: '', live: P.POS.slice(i + 1), cards: d.cards, board: '', bets: { SB: .5, BB: 1 }, pot: 1.5, left: 100 - (d.pos === 'SB' ? .5 : 0), fresh });
  const r = S.pre[d.pos] || { ok: 0, n: 0 };
  $('panel').innerHTML = `<div class="ask"><p class="who">${d.pos}${r.n ? ` · правильно ${r.ok} з ${r.n}` : ''}</p><p class="line">Усі скинули до тебе.</p><p class="q">Відкриваєш ${d.k}?</p></div><div class="opts"><button class="opt">Фолд</button><button class="opt">Рейз ${num(size)}</button></div><div id="after"></div>`;
  $('panel').querySelectorAll('.opt').forEach((b, i) => b.onclick = () => { if (d.did === null) { d.did = i; const v = level(d.pos, d.k), ok = v === .5 || v === i; S.pre[d.pos] = { ok: r.ok + ok, n: r.n + 1 }; event({ kind: 'preflop', pos: d.pos, hand: d.k, choice: i ? 'raise' : 'fold', grade: ok ? 2 : 0 }); Feel.play(ok ? 'good' : 'bad', .05); Feel.buzz(ok ? 10 : [30, 60, 30]); save(); revealPre(); } });
  Feel.wire($('panel'));
  if (d.did !== null) revealPre();
}
function revealPre() {
  const d = drill, v = level(d.pos, d.k), ok = v === .5 || v === d.did, tot = P.range(RFI[d.pos].core).length / 13.26, mix = P.range(RFI[d.pos].mix).length / 13.26;
  document.body.classList.add('ans');
  $('panel').querySelector('.opts').classList.add('done');
  $('panel').querySelectorAll('.opt').forEach((b, i) => { b.disabled = true; if (v === .5 || v === i) b.classList.add('g2'); if (i === d.did) b.classList.add('me', ok ? 'g2' : 'g0'); });
  $('after').className = 'after';
  $('after').innerHTML = `<p class="verdict g${ok ? 2 : 0}">${v === .5 ? 'На межі: правильні обидва' : ok ? 'Так' : v ? 'Це рейз' : 'Це фолд'}</p>
    <div id="body" class="at-range"><div class="eq"><p class="say">З ${d.pos} відкриваємо приблизно ${Math.round(tot)}% рук і ще близько ${Math.round(mix)}% на межі.</p>${gridHtml(k => level(d.pos, k), d.k)}<p class="note">Яскраві відкриваємо, темніші на межі. Чарт орієнтовний, не вивід солвера.</p></div></div>
    <div class="next"><button class="go" id="next">Ще рука</button></div>`;
  Feel.wire($('panel'));
  $('next').onclick = () => { dealPre(); };
}

/* ---------- Головне меню ---------- */
function view(m) { mode = m; document.body.classList.toggle('home', m === 'home'); }
function menu() {
  view('home'); document.body.classList.remove('ans'); drift();
  const log = stepsOf('').map(k => S.log[k]).filter(Boolean), good = log.filter(x => x.g === 2).length, day = new Date().toDateString();
  const today = S.events.filter(e => new Date(e.at).toDateString() === day).length, bad = all().filter(weak).length, mine = all().filter(s => s.theme === 'mine').length;
  const rs = S.resume && all().find(x => x.id === S.resume.id && x.steps[S.resume.step]);
  const row = (k, n, d) => `<button class="t" data-go="${k}"><b>${n}</b><span>${d}</span></button>`;
  $('menu').innerHTML = `<div class="hero"><div class="felt"></div><div class="hand">${cardHtml('As')}${cardHtml('Kh')}</div></div>
    <h1>Покерний тренажер</h1><p class="who">${log.length ? `Сильних рішень ${good} з ${log.length}${today ? `, сьогодні зіграно ${today}` : ''}` : 'Zoom 6-max, 100 bb'}</p>
    <button class="go" data-go="t">Почати тренування</button>
    <nav>${rs ? row('resume', 'Продовжити', esc(rs.title)) : ''}${mine ? row('tmine', 'Мої роздачі', mine) : ''}${bad ? row('t!', 'Робота над помилками', bad) : ''}
    ${row('topics', 'Теми', Object.keys(THEMES).filter(t => stepsOf(t).length).length)}${row('pre', 'Відкриття префлоп', 'без кінця')}${row('ask', 'Замовити роздачу', 'текстом або голосом')}</nav>`;
  $('menu').querySelectorAll('[data-go]').forEach(b => b.onclick = () => go(b.dataset.go));
  if (!calm) $('menu').querySelectorAll('.hand .card').forEach((c, i) => c.animate([{ transform: 'translateY(60px) rotate(-20deg)', opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 700, delay: i * 120, easing: 'cubic-bezier(.2,.8,.2,1)', fill: 'backwards' }));
  Feel.wire($('menu')); Feel.wire($('foot'));
}
function go(k) {
  Feel.play('tap');
  if (k === 'pre') return startPre();
  if (k === 'topics' || k === 'ask') return sheet(true, k);
  if (k === 'resume') { theme = ''; return play(all().find(x => x.id === S.resume.id), S.resume.step, S.resume.picks); }
  theme = k.slice(1); nextSpot();
}

/* ---------- Шторка: теми, запит, налаштування ---------- */
let opener = null;
function sheet(up, m) {
  if (up) { opener = document.activeElement; $('sheet').dataset.m = m; $('sheet').scrollTop = 0; topics(); if (m === 'ask') setTimeout(() => $('want').focus(), 350); }
  $('sheet').classList.toggle('up', up); $('sheet').inert = !up; $('veil').hidden = !up;
  if (!up && opener?.isConnected) opener.focus({ preventScroll: true });
}
$('cheat').innerHTML = Sizing.SHEET.map(([a, b]) => `<div><dt>${nb(a)}</dt><dd>${nb(b)}</dd></div>`).join('');
for (const b of document.querySelectorAll('.set')) {
  const k = b.dataset.k, show = () => b.setAttribute('aria-checked', Feel.opt[k]);
  show();
  b.onclick = () => { S.set[k] = Feel.opt[k] = !Feel.opt[k]; show(); save(); Feel.wire(document); if (Feel.opt[k]) k === 'sound' ? setTimeout(() => Feel.play('chip'), 60) : Feel.buzz(15); };
}
function topics() {
  const row = (id, name, done, total, right) => `<button class="t" data-t="${id}"><b>${name}</b><span>${right}</span><span class="bar"><i style="width:${total ? done / total * 100 : 0}%"></i></span></button>`;
  const stat = t => { const k = stepsOf(t), l = k.map(x => S.log[x]).filter(Boolean); return [l.length, k.length, l.filter(x => x.g === 2).length]; };
  const a = stat(''), pr = Object.values(S.pre).reduce((s, x) => [s[0] + x.ok, s[1] + x.n], [0, 0]);
  $('topics').innerHTML = row('', 'Усе підряд', a[2], a[1], a[0] ? `сильних ${a[2]} з ${a[0]}` : count(a[1])) +
    Object.entries(THEMES).filter(([id]) => stepsOf(id).length).map(([id, n]) => { const s = stat(id); return row(id, n, s[2], s[1], s[0] ? `сильних ${s[2]} з ${s[0]}` : count(s[1])); }).join('') +
    row('pre', 'Відкриття префлоп', pr[0], pr[1], pr[1] ? `правильно ${pr[0]} з ${pr[1]}` : 'без кінця') +
    (S.custom.some(s => !s.real) ? `<p class="note">Роздачі на твоє замовлення: ${S.custom.filter(s => !s.real).length}. Вони вже в темах.</p>` : '');
  Feel.wire($('sheet')); 
  $('topics').querySelectorAll('.t').forEach(b => b.onclick = () => { sheet(false); if (b.dataset.t === 'pre') startPre(); else { theme = b.dataset.t; nextSpot(); } });
}
// Розпізнати позиції й тему у вільному тексті, зокрема після голосового вводу
function understand(q) {
  const s = ' ' + q.toLowerCase().replace(/ё/g, 'е') + ' ', pos = [];
  const words = { CO: /кат+[оa]ф|кат+офф|cut ?off|[^a-z]co[^a-z]/, BTN: /бат+[оa]н|кнопц|кнопк|button|btn|дилер/, SB: /мал\S* блайнд|смол|small blind|[^a-zа-я](sb|сб)[^a-zа-я]/, BB: /(біг|велик\S*|биг|big) ?(блайнд|blind)|[^a-zа-я](bb|бб)[^a-zа-я]/, UTG: /utg|утг|перш\S* позиці/, HJ: /hj|хайджек|hijack/ };
  for (const p in words) { const m = s.search(words[p]); if (m >= 0) pos.push([m, p]); }
  pos.sort((a, b) => a[0] - b[0]);
  const them = /(3|три|тре|three)[- ]?[бb][еe][тt]\S*/.test(s), mine = /я (його )?(3|три|тре)[- ]?бет|мій (3|три)|наш (3|три)|сайз (3|три)/.test(s);
  const th = /префлоп|відкрит|чарт/.test(s) && !them ? 'pre' : /фіш|лімп|фиш/.test(s) ? 'fish' : /тільт|відіграт|програ/.test(s) ? 'head' : them ? (mine ? 'my3' : 'vs3') : /с[іи]-?бет|c-?bet|контбет/.test(s) ? 'cbet' : /тьорн|терн|рівер|ривер/.test(s) ? 'late' : /блайнд/.test(s) ? 'blinds' : '';
  return { hero: pos[0]?.[1], vill: pos[1]?.[1], th };
}
function match(q) {
  const u = understand(q), max = (u.hero ? 3 : 0) + (u.vill ? 2 : 0) + (u.th ? 3 : 0);
  if (!max) return [];
  return all().map(s => [(u.hero && s.hero === u.hero ? 3 : 0) + (u.vill && s.vill === u.vill ? 2 : 0) + (u.th && (s.theme === u.th || (u.th === 'vs3' && s.theme === 'utg3')) ? 3 : 0), s]).filter(x => x[0] >= max * .7).sort((a, b) => b[0] - a[0]).slice(0, 5).map(x => x[1]);
}
let ctl = null;
async function want(e) {
  e.preventDefault();
  const q = $('want').value.trim(); if (!q) return $('want').focus();
  $('want').blur();
  if (understand(q).th === 'pre') { sheet(false); return startPre(); }
  const m = match(q), f = $('found');
  f.innerHTML = (m.length ? `<p>Уже є в бібліотеці:</p>` + m.map((s, i) => `<button class="t" data-i="${i}"><b>${esc(s.title)}</b><span>${count(s.steps.length)}</span></button>`).join('') : '<p>Точно такого в бібліотеці ще немає.</p>') +
    (sample ? '<p class="wait" id="wait">Claude складає нову роздачу. Це може тривати хвилину-дві.</p>' : '<button class="ghost" id="copyq">Скопіювати запит для Claude</button><p class="note">Встав його в чат проєкту: Claude додасть роздачу в бібліотеку.</p>');
  f.querySelectorAll('.t').forEach(b => b.onclick = () => { ctl?.abort(); sheet(false); play(m[+b.dataset.i]); });
  if (!sample) { $('copyq').onclick = e => copy('Додай у покерний тренажер роздачу: ' + q, e.target); return; }
  ctl?.abort(); const my = ctl = new AbortController();
  try {
    const s = await create(q, my.signal);
    if (my.signal.aborted) return;
    S.custom.push(s); save(); cloud?.doc('spot-' + s.id).set({ json: JSON.stringify(s) }).catch(() => {});
    f.innerHTML = ''; $('want').value = ''; theme = ''; sheet(false); play(s);
  } catch (err) {
    if (my.signal.aborted) return;
    const w = $('wait'); if (w) { w.className = ''; w.textContent = err?.code === 'rate_limited' ? 'Ліміт запитів вичерпано. Спробуй трохи пізніше.' : err?.code === 'not_granted' ? 'Без дозволу на запити до Claude доступна лише бібліотека.' : 'Роздача не склалася: ' + (err?.message || 'невідома помилка') + '. Натисни «Роздай» ще раз.'; }
  }
}
$('ask').onsubmit = want;

/* ---------- Claude ---------- */
const TOOLS = [{ name: 'equity', description: 'Точна еквіті руки героя проти ранжу. hero "KdQd", board "Qs8h3c" або "", range "JJ+,AQs+,A5s-A4s,AhKh".', inputSchema: { type: 'object', properties: { hero: { type: 'string' }, board: { type: 'string' }, range: { type: 'string' } }, required: ['hero', 'range'] }, execute: ({ hero, board, range }) => { const r = P.equity(hero, board || '', range, 12000); if (!r) throw new Error('порожній ранж або невірні карти'); return { equity: Math.round(r.eq * 1000) / 10, combos: r.combos }; } }];
const COACH = 'Ти покерний тренер. Учень грає PokerStars Zoom 6-max, NL5, 100 bb, мета дійти до NL25. Пиши українською, просто й коротко, без тире й англіцизмів, коли є звичне слово. Чесно відділяй теорію від припущень про пул: статистики пулу в тебе немає. Не вигадуй частот солвера. Еквіті не вгадуй, а рахуй інструментом equity.';
async function create(q, signal) {
  const ex = JSON.stringify(SPOTS[1]);
  const base = `${COACH}\n\nСклади ОДНУ навчальну роздачу на запит учня: "${q}".\nФормат: лише JSON, точно як у прикладі: ${ex}\nПравила: theme одне з ${Object.keys(THEMES).filter(t => t !== 'mine').join(', ')}. Позиції UTG, HJ, CO, BTN, SB, BB. Суми в bb, стек 100. st стек героя на початку вулиці, base банк до ставок цієї вулиці, bets усі ставки вулиці включно з героєм; на префлопі блайнди SB 0.5 і BB 1 додаються самі. o: 2-4 варіанти, g 2 найкраще, 1 прийнятно, 0 помилка, a скільки героя у вулиці після дії (для фолду немає, для чеку теж). Далі роздача йде найкращою дією: наступний base це весь банк після неї, st зменшується на вкладене. 1-4 кроки, карти не повторюються, борд продовжується. vs 1-2 ранжі суперника, реалістичні для його дій до цього моменту. trust: theory, pool або est. Обери іншу руку, ніж у прикладі, і спот, де справді є над чим думати. Перед відповіддю порахуй еквіті для кожного кроку і переконайся, що оцінки їй не суперечать.`;
  let ask = base;
  for (let i = 0; i < 2; i++) {
    const { text } = await sample(ask, { tools: TOOLS, modelTier: 'complex', signal });
    let s, bad;
    try { s = JSON.parse(text.slice(text.indexOf('{'), text.lastIndexOf('}') + 1)); bad = P.validate(s); if (!s.title || !THEMES[s.theme]) bad.push('title або theme'); } catch (e) { bad = ['це не JSON']; }
    if (!bad.length) return { ...s, id: 'c' + Date.now().toString(36), ai: 1 };
    ask = `${base}\n\nПопередня спроба мала помилки: ${bad.join('; ')}. Виправ і поверни весь JSON.\n${text}`;
  }
  throw new Error('карти або банк двічі не зійшлися');
}
function describe() {
  const st = spot.steps[step];
  return `Роздача: ${spot.title}. ${spot.nocards ? '' : `Я ${spot.hero} з ${spot.cards}, суперник ${spot.vill}. `}${spot.who}.\n${spot.steps.slice(0, step + 1).map(x => (x.b ? '[' + x.b + '] ' : '') + x.line).join('\n')}\nПитання: ${st.q} Я обрав: ${st.o[picked]?.t}. Найкраще за тренажером: ${st.o.filter(o => o.g === 2).map(o => o.t).join(' або ')}.`;
}
let talk = [];
async function askAbout(e) {
  e.preventDefault();
  const q = $('ques').value.trim(), out = $('reply'); if (!q) return;
  const k = spot.id + step; if (talk.k !== k) { talk = []; talk.k = k; }
  talk.push({ role: 'user', content: talk.length ? q : `${COACH}\nВідповідай до 90 слів, без розмітки.\n\n${describe()}\nРанжі: ${JSON.stringify(spot.steps[step].vs || [])}\n\nПитання учня: ${q}` });
  $('ques').value = ''; out.hidden = false; out.textContent = 'Думаю…';
  try { const r = await sample(talk.slice(), { tools: TOOLS, onText: ({ text }) => { out.textContent = text; } }); out.textContent = r.text; talk.push({ role: 'assistant', content: r.text }); }
  catch (err) { talk.pop(); $('ques').value = q; out.textContent = err?.code === 'rate_limited' ? 'Ліміт запитів вичерпано, спробуй пізніше.' : 'Не вдалося отримати відповідь. Спробуй ще раз.'; }
}
async function copy(t, b) { try { await navigator.clipboard.writeText(t); b.textContent = 'Скопійовано'; } catch { b.textContent = 'Не вдалося скопіювати'; } }

/* ---------- Голос ---------- */
function micSpeech() {                                  // звичайний браузер, зокрема Safari
  const SR = self.SpeechRecognition || self.webkitSpeechRecognition; if (!SR) return;
  let r = null; $('mic').hidden = false;
  const off = () => { r = null; $('mic').classList.remove('live'); };
  $('mic').onclick = () => {
    if (r) return r.stop();
    r = new SR(); r.lang = 'uk-UA'; r.interimResults = true;
    r.onresult = e => { $('want').value = [...e.results].map(x => x[0].transcript).join(''); if (e.results[e.results.length - 1].isFinal) $('ask').requestSubmit(); };
    r.onerror = e => { if (/not-allowed|service|audio/.test(e.error)) { $('mic').hidden = true; $('hint').textContent = 'Голос тут недоступний. Скористайся мікрофоном на клавіатурі.'; } };
    r.onend = off;
    try { r.start(); $('mic').classList.add('live'); } catch { off(); }
  };
}
function micClaude(d) {
  let on = false, text = ''; $('mic').hidden = false;
  d.onPartial(({ text: t }) => { $('want').value = (text + ' ' + t).trim(); });
  d.onFinal(({ text: t }) => { text = (text + ' ' + t).trim(); $('want').value = text; });
  d.onState(({ state }) => { on = state === 'listening'; $('mic').classList.toggle('live', on); });
  $('mic').onclick = () => { if (on) return d.stop().then(() => { if ($('want').value.trim()) $('ask').requestSubmit(); }); text = ''; d.start().catch(e => { if (e?.code === 'not_granted') $('mic').hidden = true; }); };
}

/* ---------- Небо ---------- */
let shift = 0;
function sky() {
  const c = $('sky'), d = Math.min(2, devicePixelRatio || 1), w = c.width = c.clientWidth * d, h = c.height = c.clientHeight * d, x = c.getContext('2d');
  let s = 7; const rnd = () => (s = s * 16807 % 2147483647) / 2147483647;
  for (let i = 0; i < 110; i++) { x.globalAlpha = .15 + rnd() * .5; x.fillStyle = rnd() < .3 ? '#8db4ff' : '#fff'; x.beginPath(); x.arc(rnd() * w, rnd() * h, (.35 + rnd() * .75) * d, 0, 7); x.fill(); }
}
function drift() { shift = (shift + 1) % 5; $('sky').style.transform = `translateX(${-shift * 1.6}%)`; }

/* ---------- Старт ---------- */
$('open').onclick = () => sheet(true, 'more'); $('back').onclick = menu; $('veil').onclick = () => sheet(false);
addEventListener('keydown', e => {
  if (e.key === 'Escape') return sheet(false);
  if (mode === 'home' || /INPUT/.test(e.target.tagName) || $('sheet').classList.contains('up')) return;
  const b = $('panel').querySelectorAll('.opt')[e.key - 1]; if (b && !b.disabled) b.click(); else if (e.key === 'ArrowRight') $('next')?.click();
});
Feel.wire(document); sky(); let rs; addEventListener('resize', () => { clearTimeout(rs); rs = setTimeout(sky, 200); });
{ let y0 = null; const sh = $('sheet'); sh.addEventListener('touchstart', e => { y0 = sh.scrollTop <= 0 ? e.touches[0].clientY : null; }, { passive: true }); sh.addEventListener('touchend', e => { if (y0 !== null && e.changedTouches[0].clientY - y0 > 90) sheet(false); }); }
const boot = d => {
  const s = d.spot && all().find(x => x.id === d.spot);
  if (d.want) $('want').value = d.want;
  let k = null; try { k = sessionStorage.getItem('go'); sessionStorage.removeItem('go'); } catch {}
  if (d.mode === 'pre' && d.drill) { view('pre'); drill = d.drill; draw(true); }
  else if (d.mode === 'spot' && s && s.steps[d.step]) { view('spot'); theme = d.theme || ''; spot = s; step = d.step; picked = d.picked ?? -1; picks = d.picks || []; draw(true); }
  else if (k) go(k);
  else menu();
};
const hot = self.claude?.hot;
hot?.snapshot?.(() => ({ mode, theme, spot: spot?.id, step, picked, picks, drill, want: $('want').value }));
if (hot?.ready) hot.ready(boot); else boot(hot?.data ?? {});

// «Мої роздачі» з бази «Сталої» (sync.js): список замінює попередній, роздача на столі лишається як була
self.Trainer = { hands(list) {
  const ok = list.filter(s => { try { return s.real && !P.validate(s).length; } catch { return false; } }).map(s => s.id === spot?.id ? spot : s);
  S.custom = [...S.custom.filter(s => !s.real), ...ok]; save();
  if (mode === 'home') menu();
  if ($('sheet').classList.contains('up')) topics();
} };

if (self.claude?.use) {
  claude.use('sample').then(s => { sample = s; if (s && picked >= 0 && mode === 'spot') draw(false); });
  claude.use('dictation').then(d => { if (d) micClaude(d); });
  Promise.all([claude.use('db'), claude.use('user')]).then(async ([db, user]) => {
    const id = db && user && await user.id(); if (!id) return;
    const col = db.collection('data/users/' + id), snap = await col.get();
    if (snap.metadata?.fromCache) return;
    for (const d of snap.docs) {
      const v = d.data();
      if (d.id === 'progress') { for (const k in v.log || {}) if (!S.log[k] || S.log[k].t < v.log[k].t) S.log[k] = v.log[k]; for (const k in v.pre || {}) if (!S.pre[k] || S.pre[k].n < v.pre[k].n) S.pre[k] = v.pre[k]; }
      else if (v.json) try { const s = JSON.parse(v.json); if (P.validate(s).length) continue; const at = S.custom.findIndex(x => x.id === s.id); if (at < 0) S.custom.push(s); else if (S.custom[at] !== spot) S.custom[at] = s; } catch {}
    }
    cloud = col; save(); if (mode === 'home') menu(); if ($('sheet').classList.contains('up')) topics();
  }).catch(() => {});
} else {
  micSpeech();
  if ('serviceWorker' in navigator && isSecureContext) {
    const sw = navigator.serviceWorker, had = !!sw.controller;
    sw.register('sw.js').then(r => document.addEventListener('visibilitychange', () => { if (!document.hidden) r.update().catch(() => {}); })).catch(() => {});
    // вийшла нова версія: оновитись одразу або після поточної роздачі
    sw.addEventListener('controllerchange', () => { if (!had) return; stale = true; if (mode === 'home' && !$('sheet').classList.contains('up')) location.reload(); });
  }
}
}
