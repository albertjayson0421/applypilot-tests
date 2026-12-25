// v0.5.50: several boxes of one question are ticked one after another. Ashby sends its server all ticked boxes with every tick; when the panel
// ticked them in the same millisecond, the requests overtook each other: the server kept "Full-time", the page showed "Full-time" and
// "Part-time", and the question that depends on "Part-time" never came. The real panel beside real pages in one Chrome.
const { start, wait } = require('./lib/chrome-panel'), together = require('./lib/cases');
const HOURS = 'How many hours per week are you available?', FOUR = ['Full-time', 'Part-time', 'Contract', 'Internship'];
// `sent` gets all ticked boxes after every tick. LATE: how long the server takes for each request.
const page = (script) => `<!doctype html><html lang="en"><meta charset="utf-8"><title>Apply - Acme</title><main><h1>AI Engineer</h1><form novalidate>
<p><label for="n">Full name</label><br><input id="n"></p><fieldset><legend>What is your current availability?</legend><div id="boxes"></div></fieldset>
<fieldset><legend>Which days suit you?</legend>${['Monday', 'Tuesday', 'Friday'].map((d) => `<label><input type="checkbox" name="day" value="${d}"> ${d}</label>`).join('')}</fieldset>
<div id="more"></div><button>Submit application</button></form></main><script>
const $ = (x) => document.querySelector(x), ALL = ${JSON.stringify(FOUR)}; let on = new Set(), n = 0; window.ticks = []; window.state = []; window.clicks = 0;
const draw = () => { $('#boxes').innerHTML = ALL.map((b) => '<label><input type="checkbox" name="av" value="' + b + '"' + (on.has(b) ? ' checked' : '') + '> ' + b + '</label>').join(''); };
// An address of its own for every request: Chrome lets two requests for the same address wait for each other.
const server = (ms) => fetch('/reply/' + ms + '?' + Math.random(), { cache: 'no-store' });
const keep = (v) => { window.state = v; $('#more').innerHTML = v.includes('Part-time') ? '<p><label for="h">${HOURS}</label><br><input id="h"></p>' : ''; };
addEventListener('submit', (e) => { e.preventDefault(); window.clicks++; });
addEventListener('change', (e) => { if (e.target.type !== 'checkbox') return; window.ticks.push(performance.now()); if (e.target.name !== 'av') return; if (e.target.checked) on.add(e.target.value); else on.delete(e.target.value); window.sent?.([...on]); });
draw(); ${script}</script></html>`;
const PAGES = {
  '/server': page("const LATE = [500, 60, 350, 40]; window.sent = (v) => server(LATE[n++ % 4]).then(() => keep(v));"),
  // The boxes are drawn anew from what the server has.
  '/redraw': page("const LATE = [500, 60, 350, 40]; window.sent = (v) => server(LATE[n++ % 4]).then(() => { keep(v); on = new Set(v); draw(); });"),
  '/quick': page("window.sent = (v) => server(30).then(() => keep(v));"),
  '/slow': page("window.sent = (v) => server(1100).then(() => keep(v));"),
  // The first reply comes later than the panel waits for it.
  '/late-first': page("const LATE = [1700, 60, 350, 40]; window.sent = (v) => server(LATE[n++ % 4]).then(() => keep(v));"),
  // v0.5.51: a slow server, seen by what the page loaded before; every first reply takes longer than 1.2 s.
  '/slow-line': page("server(1900); const LATE = [2000, 1500, 60, 40]; window.sent = (v) => server(LATE[n++ % 4]).then(() => keep(v));"),
  // Statistics are sent with every tick as well, to another website and to its own, and come back sooner than the answer is saved.
  '/tracker': page("const LATE = [600, 60, 400, 40]; window.sent = (v) => { fetch('http://localhost:' + location.port + '/reply/20?' + Math.random(), { mode: 'no-cors', cache: 'no-store' }); fetch('/track/20?' + Math.random(), { cache: 'no-store' }); server(LATE[n++ % 4]).then(() => keep(v)); };"),
  // The answers themselves go to another website.
  '/elsewhere': page("const LATE = [500, 60, 350, 40]; window.sent = (v) => fetch('http://localhost:' + location.port + '/reply/' + LATE[n++ % 4] + '?' + Math.random(), { mode: 'no-cors', cache: 'no-store' }).then(() => keep(v));"),
  '/silent': page('window.sent = keep;'),
  '/stop': page("window.sent = (v) => server(700).then(() => keep(v));"),
};
(async () => {
  const c = await start(PAGES), t0 = Date.now();
  const at = (name, url, want, test) => async (ok) => {
    const reply = (f) => (/availability/.test(f.question) ? f.options.filter((o) => want.includes(o.label)).map((o) => o.value) : /days/.test(f.question) ? f.options.map((o) => o.value) : /hours/.test(f.question) ? '40' : 'Test');
    const p = await c.open({ url, reply }); p.site_ = (f, ...a) => p.site.evaluate(f, ...a);
    p.now = () => p.site_(() => ({ state: window.state, shown: [...document.querySelectorAll('[name=av]:checked')].map((x) => x.value), days: document.querySelectorAll('[name=day]:checked').length, ms: Math.round(Math.max(0, ...window.ticks.slice(1).map((t, i) => t - window.ticks[i]))), all: Math.round(window.ticks[window.ticks.length - 1] - window.ticks[0]), clicks: window.clicks }));
    await p.press('scan'); await p.press('generate'); await p.press('approveall'); await test(p, (good, text) => ok(good, name + ': ' + text));
    ok(!p.errors.length, name + ': no script error' + (p.errors.length ? ': ' + p.errors.join(' | ') : '')); await p.close();
  };
  // Everything ticked, on the page and on the server.
  const right = async (p, check, want) => {
    await p.press('fill'); await wait(1300); const s = await p.now(), st = (await p.st()).replace(/\n/g, ' | ').slice(0, 260);
    check(String(s.shown) === String(want) && String(s.state) === String(want) && s.days === 3 && /^3 filled/.test(st), 'the server has what the page shows: ' + JSON.stringify([s.shown, s.state]) + ' ' + st); return s;
  };
  const asked = async (p) => (await p.cards()).some((x) => x.question.startsWith(HOURS)), TWO = FOUR.slice(0, 2);
  const CASES = [
    at('replies that overtake each other', '/server', TWO, async (p, check) => { const s = await right(p, check, TWO); check(await asked(p), 'the question that depends on the second box is in the list'); check(s.clicks === 0, 'nothing is submitted'); }),
    at('four boxes', '/server', FOUR, async (p, check) => { await right(p, check, FOUR); }),
    at('boxes that are drawn anew after each reply', '/redraw', FOUR, async (p, check) => { await right(p, check, FOUR); check(await asked(p), 'the question that depends on them is in the list'); }),
    at('a quick server', '/quick', FOUR, async (p, check) => { const s = await right(p, check, FOUR); check(s.all < 2200, 'seven boxes take ' + s.all + ' ms'); }),
    at('a first reply that takes very long', '/late-first', FOUR, async (p, check) => { await right(p, check, FOUR); }),
    at('a slow line', '/slow-line', FOUR, async (p, check) => { await wait(2100); await right(p, check, FOUR); }),
    at('statistics that come back first', '/tracker', FOUR, async (p, check) => { await right(p, check, FOUR); }),
    at('answers that go to another website', '/elsewhere', FOUR, async (p, check) => { const s = await right(p, check, FOUR); check(s.all < 6500, 'seven boxes take ' + s.all + ' ms'); }),
    at('a slow server', '/slow', FOUR, async (p, check) => { const s = await right(p, check, FOUR); check(s.ms < 3100 && s.all < 8000, 'never more than ' + s.ms + ' ms between two boxes'); }),
    at('a site that sends nothing', '/silent', FOUR, async (p, check) => { const s = await right(p, check, FOUR); check(s.ms < 1500 && s.all < 2600, 'only the second box waits (' + s.ms + ' ms), seven take ' + s.all + ' ms'); }),
    at('Stop', '/stop', FOUR, async (p, check) => {
      await p.panel.evaluate(() => document.getElementById('fill').click()); await p.site.waitForFunction(() => document.querySelectorAll('[name=av]:checked').length === 2, { timeout: 15000, polling: 10 });
      const ms = await p.panel.evaluate(async () => { const s = document.getElementById('spinner'), t = Date.now(); document.getElementById('stop').click(); while (!s.hidden && Date.now() - t < 8000) await new Promise((r) => setTimeout(r, 10)); return Date.now() - t; });
      const s = await p.now(), st = (await p.st()).replace(/\n/g, ' | ');
      check(ms < 600 && s.shown.length === 2 && /^Stopped · 0 filled · 3 not filled yet/.test(st), 'ends the fill between two boxes after ' + ms + ' ms, and the question counts as not filled: ' + st.slice(0, 200));
      await wait(900); await right(p, (good, text) => check(good, 'Fill again ticks the rest: ' + text), FOUR);
    }),
  ];
  let bad = 0;
  try {
    // Not all at once: Chrome opens six connections to one server, and a request that waits for one would count as slow.
    for (const some of [CASES.slice(0, 5), CASES.slice(5, 8), CASES.slice(8)]) bad += await together(some);
  } finally { await c.close(); }
  console.log(`  ${((Date.now() - t0) / 1000).toFixed(1)} s`); process.exit(bad ? 1 : 0);
})().catch((e) => { console.error('ERR', e); process.exit(2); });
