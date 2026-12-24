// Статистика → «Стала». Відповіді з журналу (localStorage 'poker-trainer' → events) їдуть у базу «Сталої».
// Код підключення Андрій бере в «Сталій» (Журнал → Покерний тренажер) і вставляє тут раз. Код уміє лише додавати відповіді.
// Ключ нижче публічний, той самий, що й у коді «Сталої»: без коду підключення він нічого не дає.
(() => {
  if (self.claude?.use) return;                          // сторінка в Claude не має доступу до бази
  const API = 'https://auqvqwgmywrlnrqjgpht.supabase.co/rest/v1/rpc/trainer_push', PUB = 'sb_publishable_KQnzz5cbLPRjNGg3lmkntA_e-MGXtzL';
  const read = k => { try { return JSON.parse(localStorage.getItem(k) || '{}') || {}; } catch { return {}; } };
  const write = s => { try { localStorage.setItem('poker-trainer-sync', JSON.stringify(s)); } catch {} };
  const queue = s => { const ev = read('poker-trainer').events || []; return ev.slice(ev.findIndex(e => e.id === s.last) + 1); };   // last: id останньої надісланої; зникла з журналу — шлемо все, база повтори відкидає
  const call = async (key, events) => {
    const r = await fetch(API, { method: 'POST', keepalive: true, headers: { 'content-type': 'application/json', apikey: PUB }, body: JSON.stringify({ p_key: key, p_events: events }) });
    return r.ok ? r.json() : null;
  };
  let busy = false, state = '';

  async function send() {
    const s = read('poker-trainer-sync'); if (!s.key || busy || !navigator.onLine) return;
    busy = true;
    try {
      for (let q; (q = queue(s)).length;) {
        const part = q.slice(0, 100), v = await call(s.key, part);      // по 100: keepalive не пропускає понад 64 КБ
        if (!v?.ok) { if (v?.err === 'key') { write({}); state = 'Код більше не діє. Створи новий у «Сталій».'; } else state = 'База не прийняла дані, спробую пізніше.'; break; }
        s.last = part[part.length - 1].id; write(s); state = '';
      }
    } catch { state = 'Немає зв\'язку, надішлю пізніше.'; }
    busy = false; draw();
  }
  async function pair(key) {
    if (!/^tr_[0-9a-f]{32}$/.test(key)) { state = 'Це не схоже на код зі «Сталої». Він починається з tr_.'; return draw(); }
    state = 'Перевіряю код…'; draw();
    try {
      const v = await call(key, []);
      state = v?.ok ? '' : v ? 'База не знає цього коду. Створи новий у «Сталій».' : 'База не відповіла. Спробуй ще раз.';
      if (v?.ok) { write({ key }); draw(); return send(); }
    } catch { state = 'Немає зв\'язку. Спробуй ще раз.'; }
    draw();
  }

  const box = document.createElement('div'); box.id = 'stala';
  document.getElementById('topics').after(box);
  function draw() {
    const s = read('poker-trainer-sync'), was = box.querySelector('input')?.value || '';
    box.innerHTML = s.key ? '<p class="note"></p>' : '<form><label for="skey">Статистика у «Сталій»</label><div class="row"><input id="skey" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="Код із Журналу"><button class="ghost">Підключити</button></div><p class="note"></p></form>';
    const left = s.key ? queue(s).length : 0;
    box.querySelector('.note').textContent = state || (s.key ? left ? `Чекають на відправку у «Сталу»: ${left}.` : 'Статистика йде у «Сталу».' : 'Код бери у «Сталій»: Журнал, Покерний тренажер.');
    if (!s.key) { box.querySelector('input').value = was; box.querySelector('form').onsubmit = e => { e.preventDefault(); pair(box.querySelector('input').value.trim()); }; }
  }
  draw(); send();
  document.getElementById('open').addEventListener('click', draw);
  setInterval(() => { const s = read('poker-trainer-sync'); if (!document.hidden && s.key && queue(s).length) send(); }, 15000);
  document.addEventListener('visibilitychange', send); addEventListener('online', send);
})();
