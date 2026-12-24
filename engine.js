/* Покерний рушій: карти, ранжі, еквіті. Працює і в браузері, і в node. */
(function (root) {
  const R = '23456789TJQKA', S = 'cdhs';
  const id = c => R.indexOf(c[0]) * 4 + S.indexOf(c[1]);          // 'As' -> 0..51
  const name = i => R[i >> 2] + S[i & 3];
  const cards = s => (s || '').match(/[2-9TJQKA][cdhs]/g)?.map(id) || [];

  // Оцінка 5-7 карт: більше число = сильніша рука
  const cnt = new Uint8Array(13), suit = new Uint8Array(4), mask = new Uint16Array(4);
  const top = (m, n) => { let v = 0; for (let r = 12; r >= 0 && n; r--) if (m >> r & 1) { v = v * 13 + r; n--; } while (n-- > 0) v *= 13; return v; };
  const straight = m => { for (let r = 12; r >= 4; r--) if ((m >> (r - 4) & 31) === 31) return r; return (m & 0x100f) === 0x100f ? 3 : -1; };
  const B = 371293; // 13^5
  function score(h) {
    cnt.fill(0); suit.fill(0); mask.fill(0);
    let all = 0;
    for (const c of h) { const r = c >> 2, s = c & 3; cnt[r]++; suit[s]++; mask[s] |= 1 << r; all |= 1 << r; }
    let fl = -1;
    for (let s = 0; s < 4; s++) if (suit[s] >= 5) fl = s;
    if (fl >= 0) { const q = straight(mask[fl]); if (q >= 0) return 8 * B + q; }
    let four = -1, t1 = -1, t2 = -1, p1 = -1, p2 = -1;
    for (let r = 12; r >= 0; r--) {
      if (cnt[r] === 4) four = r;
      else if (cnt[r] === 3) { if (t1 < 0) t1 = r; else if (t2 < 0) t2 = r; }
      else if (cnt[r] === 2) { if (p1 < 0) p1 = r; else if (p2 < 0) p2 = r; }
    }
    if (four >= 0) return 7 * B + four * 13 + top(all & ~(1 << four), 1);
    if (t1 >= 0 && (t2 >= 0 || p1 >= 0)) return 6 * B + t1 * 13 + Math.max(t2, p1);
    if (fl >= 0) return 5 * B + top(mask[fl], 5);
    const q = straight(all);
    if (q >= 0) return 4 * B + q;
    if (t1 >= 0) return 3 * B + t1 * 169 + top(all & ~(1 << t1), 2);
    if (p2 >= 0) return 2 * B + (p1 * 13 + p2) * 13 + top(all & ~(1 << p1) & ~(1 << p2), 1);
    if (p1 >= 0) return B + p1 * 2197 + top(all & ~(1 << p1), 3);
    return top(all, 5);
  }

  // Клас руки ('AKs') -> комбінації [[a,b],...]
  function combos(k) {
    const a = R.indexOf(k[0]), b = R.indexOf(k[1]), out = [];
    for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) {
      if (a === b ? i > j : k[2] === 's' ? i === j : i !== j) out.push([a * 4 + i, b * 4 + j]);
    }
    return out;
  }
  const classOf = ([x, y]) => { if (x < y) [x, y] = [y, x]; const a = x >> 2, b = y >> 2; return R[a] + R[b] + (a === b ? '' : (x & 3) === (y & 3) ? 's' : 'o'); };
  const key = ([x, y]) => x > y ? x * 52 + y : y * 52 + x;

  // 'JJ+, A5s-A2s, KQo, AhKh' -> список класів або окремих комбінацій; кидає помилку на незрозуміле
  function classes(str) {
    const out = [];
    for (const t of str.split(/[,\s]+/).filter(Boolean)) {
      let m;
      if (/^([2-9TJQKA][cdhs]){2}$/.test(t)) { out.push(t); continue; }
      if (m = t.match(/^([2-9TJQKA])\1(\+)?$/)) { const r = R.indexOf(m[1]); for (let i = r; i <= (m[2] ? 12 : r); i++) out.push(R[i] + R[i]); continue; }
      if (m = t.match(/^([2-9TJQKA])\1-([2-9TJQKA])\2$/)) { const [a, b] = [R.indexOf(m[1]), R.indexOf(m[2])].sort((x, y) => x - y); for (let i = a; i <= b; i++) out.push(R[i] + R[i]); continue; }
      if (m = t.match(/^([2-9TJQKA])([2-9TJQKA])([so])?(\+)?$/)) {
        let a = R.indexOf(m[1]), b = R.indexOf(m[2]); if (a < b) [a, b] = [b, a];
        for (let i = b; i <= (m[4] ? a - 1 : b); i++) for (const s of m[3] || 'so') out.push(R[a] + R[i] + s);
        continue;
      }
      if (m = t.match(/^([2-9TJQKA])([2-9TJQKA])([so])-\1([2-9TJQKA])\3$/)) { const [a, b] = [R.indexOf(m[2]), R.indexOf(m[4])].sort((x, y) => x - y); for (let i = a; i <= b; i++) out.push(m[1] + R[i] + m[3]); continue; }
      throw new Error('Не розумію ранж: ' + t);
    }
    return out;
  }
  function range(str) {
    const m = new Map();
    for (const c of classes(str)) for (const x of c.length === 4 ? [cards(c)] : combos(c)) m.set(key(x), x);
    return [...m.values()];
  }

  // Еквіті руки проти ранжу. Тьорн і рівер рахуються точно, решта вибіркою.
  function equity(hero, board, vs, n = 24000) {
    const h = cards(hero), b = cards(board), dead = new Set([...h, ...b]);
    const v = (typeof vs === 'string' ? range(vs) : vs).filter(([x, y]) => !dead.has(x) && !dead.has(y));
    if (h.length !== 2 || !v.length) return null;
    const need = 5 - b.length, deck = [];
    for (let i = 0; i < 52; i++) if (!dead.has(i)) deck.push(i);
    let win = 0, tot = 0;
    const duel = (o, rest) => { const bb = [...b, ...rest], x = score([...h, ...bb]), y = score([...o, ...bb]); win += x > y ? 1 : x === y ? .5 : 0; tot++; };
    if (need === 0) v.forEach(o => duel(o, []));
    else if (need === 1) v.forEach(o => deck.forEach(c => { if (c !== o[0] && c !== o[1]) duel(o, [c]); }));
    else {
      let s = 12345; const rnd = k => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return Math.floor(s / 4294967296 * k); };
      for (let i = 0; i < n; i++) {
        const o = v[i % v.length], rest = [];
        while (rest.length < need) { const c = deck[rnd(deck.length)]; if (c !== o[0] && c !== o[1] && !rest.includes(c)) rest.push(c); }
        duel(o, rest);
      }
    }
    return { eq: win / tot, combos: v.length };
  }
  // Банк, доплата і потрібна еквіті для кроку роздачі
  const POS = ['UTG', 'HJ', 'CO', 'BTN', 'SB', 'BB'];
  function math(spot, st) {
    const bets = { ...(st.b ? {} : { SB: .5, BB: 1 }), ...(st.bets || {}) };
    const mine = bets[spot.hero] || 0, max = Math.max(0, ...Object.values(bets));
    const r = x => Math.round(x * 10) / 10;
    const pot = r((st.base || 0) + Object.values(bets).reduce((a, b) => a + b, 0));
    const call = r(Math.min(max - mine, st.st - mine));
    return { bets, mine, max, pot, call, left: r(st.st - mine), need: call > 0 ? call / (pot + call) : 0 };
  }
  // Перевірка роздачі: карти без повторів, банк і стеки сходяться між вулицями. Повертає список помилок.
  function validate(sp) {
    const e = [];
    if (sp.nocards) return e;
    if (!POS.includes(sp.hero) || !POS.includes(sp.vill) || sp.hero === sp.vill) e.push('позиції');
    const h = cards(sp.cards); if (h.length !== 2) e.push('карти героя');
    if (!Array.isArray(sp.steps) || !sp.steps.length) return [...e, 'немає кроків'];
    sp.steps.forEach((s, i) => {
      const at = 'крок ' + (i + 1) + ': ', b = cards(s.b), p = sp.steps[i - 1];
      if (![0, 3, 4, 5].includes(b.length)) e.push(at + 'борд');
      if (new Set([...h, ...b]).size !== h.length + b.length) e.push(at + 'карта повторюється');
      if (p && !(s.b || '').startsWith(p.b || '')) e.push(at + 'борд не продовжує попередній');
      if (!Array.isArray(s.o) || s.o.length < 2 || !s.o.some(o => o.g === 2)) return e.push(at + 'варіанти');
      if (s.o.some(o => ![0, 1, 2].includes(o.g) || !o.t || !o.c)) e.push(at + 'оцінки варіантів');
      if (!(s.st > 0)) return e.push(at + 'стек');
      for (const [, r] of s.vs || []) try { if (!equity(sp.cards, s.b, r, 10)) e.push(at + 'порожній ранж'); } catch (x) { e.push(at + x.message); }
      const m = math(sp, s);
      if (m.call < 0 || m.left < 0) e.push(at + 'ставки більші за стек');
      if (!sp.real && p && (p.b || '') !== (s.b || '')) {   // real: справжня роздача йде так, як зіграли, а не найкращою дією
        const q = math(sp, p), v = q.bets[sp.vill] || 0, a = p.o.filter(o => o.g === 2).map(o => o.a ?? 0);
        const ok = a.some(a => { const c = Math.max(a, v); return Math.abs(q.pot - q.mine - v + 2 * c - (s.base || 0)) < .15 && Math.abs(p.st - c - s.st) < .15; });
        if (!ok) e.push(at + 'банк або стек не сходиться з попереднім кроком');
      }
    });
    return e;
  }
  const api = { POS, math, validate, R, S, id, name, cards, score, combos, classOf, key, classes, range, equity };
  if (typeof module !== 'undefined') module.exports = api; else root.Poker = api;
})(this);
