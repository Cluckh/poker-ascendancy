/* Звук і тактильний відгук. Звуки синтезуються на місці, файлів немає. */
const Feel = (() => {
  let ctx = null, noise = null;
  const opt = { sound: true, haptic: true };
  const ios = /iP(hone|ad|od)/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  try { if (navigator.audioSession) navigator.audioSession.type = 'ambient'; } catch {}   // не глушити музику
  function wake() {                                      // браузер дозволяє звук лише після дотику
    const A = self.AudioContext || self.webkitAudioContext; if (!A) return;
    if (!ctx) { ctx = new A(); noise = ctx.createBuffer(1, ctx.sampleRate / 4, ctx.sampleRate); const d = noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; }
    if (ctx.state !== 'running') ctx.resume().catch(() => {});
  }
  for (const e of ['pointerup', 'keydown']) addEventListener(e, wake, { capture: true });
  const env = (t, v, len) => { const g = ctx.createGain(); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v, t + .004); g.gain.exponentialRampToValueAtTime(.0001, t + len); g.connect(ctx.destination); return g; };
  const hiss = (at, f, q, v, len) => { const t = ctx.currentTime + at, s = ctx.createBufferSource(), b = ctx.createBiquadFilter(); s.buffer = noise; b.type = 'bandpass'; b.frequency.setValueAtTime(f, t); b.frequency.exponentialRampToValueAtTime(f * .45, t + len); b.Q.value = q; s.connect(b).connect(env(t, v, len)); s.start(t, Math.random() * .1, len + .02); };
  const tone = (at, f, v, len, type = 'sine') => { const t = ctx.currentTime + at, o = ctx.createOscillator(); o.type = type; o.frequency.value = f; o.connect(env(t, v, len)); o.start(t); o.stop(t + len + .02); };
  const S = {
    card: at => hiss(at, 3200, .8, .22, .09),
    chip: at => { for (const [d, f] of [[0, 3900], [.045, 4700], [.1, 4200]]) { tone(at + d, f, .035, .05, 'triangle'); hiss(at + d, f, 5, .09, .03); } },
    tap: at => tone(at, 520, .04, .05),
    good: at => { tone(at, 587, .07, .28); tone(at + .09, 880, .07, .42); },
    fine: at => tone(at, 587, .07, .3),
    bad: at => { tone(at, 220, .1, .22); tone(at + .1, 174, .1, .34); },
  };
  const play = (n, at = 0) => { if (opt.sound && ctx?.state === 'running') try { S[n](at); } catch {} };
  const buzz = p => { if (opt.haptic && !ios) try { navigator.vibrate?.(p); } catch {} };
  /* Айфон не має navigator.vibrate. Відгук дає лише справжній дотик до системного перемикача,
     тому на кнопку кладемо прозорий перемикач: дотик клацає ним, а натискання йде далі до кнопки. */
  function wire(root) {
    if (!ios) return;
    root.querySelectorAll('.opt,.go,.pill,.tab,.t,.ghost,.set').forEach(b => {
      const old = b.querySelector(':scope>.hp');
      if (!opt.haptic || b.disabled) return old?.remove();
      if (old) return;
      const i = document.createElement('input');
      i.type = 'checkbox'; i.setAttribute('switch', ''); i.className = 'hp'; i.tabIndex = -1; i.setAttribute('aria-hidden', 'true');
      if (b.form && b.type === 'submit') i.onclick = () => b.form.requestSubmit();   // дотик дістався перемикачу, форму надсилаємо самі
      b.append(i);
    });
  }
  return { opt, ios, play, buzz, wire };
})();
