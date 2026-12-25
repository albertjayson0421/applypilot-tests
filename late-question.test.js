// v0.5.50: a question that a site shows only after another answer, and not at once. Ashby (report 2026-12-25): "How many hours per week are you
// available?" comes 0.6 s after "Part-time" was ticked, when its server has replied; the panel had looked once, right after the fill, and the
// question was never in the list. The real panel beside real pages in one Chrome; the pages stand on this computer.
const { start, wait } = require('./lib/chrome-panel');
const HOURS = 'How many hours per week are you available? *';
const page = (script, extra = '') => `<!doctype html><html lang="en"><meta charset="utf-8"><title>Apply - Acme</title><main><h1>AI Engineer</h1><form novalidate>
<p><label for="n">Full name *</label><br><input id="n" required></p><p><label for="w">Why Acme?</label><br><input id="w"></p>${extra}
<div id="more"></div><button>Submit application</button></form></main><script>
window.clicks = 0; window.last = 0; const $ = (x) => document.querySelector(x);
addEventListener('submit', (e) => { e.preventDefault(); window.clicks++; window.sent = $('#h')?.value; if (window.sent) document.body.innerHTML = '<main><h1>Thank you for applying!</h1><p>We have received your application.</p></main>'; });
for (const ty of ['input', 'change', 'click']) addEventListener(ty, () => { window.last = Date.now(); }, true);
const ask = () => { if (!$('#h')) $('#more').innerHTML = '<p><label for="h">${HOURS}</label><br><input id="h" required></p>'; };
const part = (go) => $('[value=p]')?.addEventListener('change', (e) => { if (e.target.checked) go(); else $('#more').innerHTML = ''; });
${script}</script></html>`;
const TIMES = '<fieldset><legend>What is your current availability?</legend><label><input type="checkbox" name="av" value="f"> Full-time</label><label><input type="checkbox" name="av" value="p"> Part-time</label></fieldset>';
const PAGES = {
  '/server': page("part(() => fetch('/reply/600').then(ask))", TIMES),
  '/timer': page('part(() => setTimeout(ask, 900))', TIMES),
  // Every answer goes to a slow server, and the question is drawn a moment after the reply.
  '/slow': page("addEventListener('change', (e) => fetch('/reply/1200').then(() => { if (e.target.value === 'p' && e.target.checked) setTimeout(ask, 500); }))", TIMES),
  '/nothing': page('', TIMES),
  // v0.5.51: a box that is switched off meanwhile gets a second run at once, and that run makes no choice.
  '/second-run': page("$('#n').addEventListener('input', () => { $('#w').disabled = true; }); addEventListener('change', (e) => { if (e.target.type === 'checkbox') fetch('/reply/1500?' + Math.random()).then(() => { if (e.target.value === 'p' && e.target.checked) setTimeout(ask, 300); }); })", TIMES),
  // The rows are links to "#", and the site does not stop them from changing the address.
  '/hash': page("$('#w').addEventListener('input', (e) => { e.target.value = ''; }); const m = $('#m'), b = $('#b'); b.onclick = (e) => { e.preventDefault(); m.hidden = !m.hidden; b.setAttribute('aria-expanded', String(!m.hidden)); }; m.onclick = (e) => { b.textContent = e.target.textContent; m.hidden = true; b.setAttribute('aria-expanded', 'false'); };", '<div><label>Can you relocate?</label><div class="dropdown"><a href="#" id="b" aria-haspopup="true" aria-expanded="false">Choose</a><ul id="m" class="dropdown-menu" hidden><li><a href="#">Yes</a></li><li><a href="#">No</a></li></ul></div></div>'),
  '/text': page(''),
  // The resume goes to the server at once, and the choices take longer than that.
  '/upload': page("$('#cv').addEventListener('change', () => { window.up = 1; fetch('/reply/2600').then(() => { window.up = 2; }); }); addEventListener('change', (e) => { if (e.target.type === 'checkbox') fetch('/reply/250?' + Math.random()); });", TIMES + ['Languages', 'Tools', 'Teams'].map((q) => '<fieldset><legend>' + q + '</legend>' + ['One', 'Two', 'Three', 'Four'].map((x) => '<label><input type="checkbox" name="' + q + '" value="' + x + '"> ' + x + '</label>').join('') + '</fieldset>').join('') + '<p><label for="cv">Resume *</label><br><input type="file" id="cv"></p>'),
  '/at-once': page('part(ask)', TIMES + '<p><label for="c">Country</label><br><select id="c"><option value="">Select…</option><option>Peru</option><option>Poland</option></select></p>'),
};
const reply = (f) => (/availability/.test(f.question) ? [f.options.find((o) => /Part/.test(o.label)).value] : /hours per week/.test(f.question) ? '40' : /Country/.test(f.question) ? 'Philippines' : 'Test');
(async () => {
  const c = await start(PAGES), t0 = Date.now(), lines = []; let bad = 0;
  const at = async (name, url, test, more = {}) => {
    const mine = [], check = (ok, text) => mine.push([ok, name + ': ' + text]); lines.push(mine);
    try {
      const p = await c.open({ url, reply, ...more }); p.flat = async () => (await p.st()).replace(/\n/g, ' | ').slice(0, 480);
      p.names = async () => (await p.cards()).map((x) => x.question.replace(/ \((?:text|checkbox-group|select-one)\)$/, '')); p.site_ = (f, ...a) => p.site.evaluate(f, ...a);
      p.ready = async () => Date.now() - (await p.site_(() => window.last)); // since the last thing that happened on the page
      await p.press('scan'); await test(p, check);
      check(!p.errors.length, 'no script error' + (p.errors.length ? ': ' + p.errors.join(' | ') : '')); await p.close();
    } catch (e) { check(false, 'ERR ' + e.message.split('\n')[0]); }
  };
  const fill = async (p) => { await p.press('generate'); await p.press('approveall'); await p.press('fill'); };
  try {
    await Promise.all([
      ...[['server replies after 0.6 s', '/server'], ['shown 0.9 s later', '/timer'], ['slow server', '/slow']].map(([name, url]) => at(name, url, async (p, check) => {
        await fill(p); const names = await p.names(), st = await p.flat(), i = names.indexOf(HOURS);
        check(i >= 0 && names.length === 4 && /3 filled/.test(st) && /1 new question appeared.*How many hours per week/.test(st), 'the question is in the list after the fill: ' + st);
        const at = await p.panel.evaluate((i) => [document.getElementById('answer' + i)?.value, document.getElementById('approve' + i)?.checked], i), h = await p.site_(() => document.getElementById('h')?.value);
        check(at[0] === '40' && at[1] === false && h === '', 'it has a draft, but is not approved or filled: ' + JSON.stringify([at, h]));
        await p.press('approveall'); await p.press('fill');
        check((await p.site_(() => document.getElementById('h').value)) === '40' && (await p.site_(() => window.clicks)) === 0, 'approved and filled like any other');
      })),
      at('a second run', '/second-run', async (p, check) => {
        await fill(p); const names = await p.names(); check(names.includes(HOURS), 'does not end the wait for the question early: ' + (await p.flat()));
      }, { reply: (f) => (/availability/.test(f.question) ? f.options.map((o) => o.value) : reply(f)) }),
      at('links to "#"', '/hash', async (p, check) => {
        await fill(p); const st = await p.flat(), h = await p.site_(() => [location.hash || location.href.slice(-1), document.getElementById('b').textContent]);
        check(h[0] === '#' && h[1] === 'Yes' && /^2 filled/.test(st) && !/Page changed/.test(st), 'the address changes and the result of the fill stays: ' + JSON.stringify(h) + ' ' + st);
      }, { reply: (f) => (/relocate/.test(f.question) ? 'Yes' : reply(f)) }),
      at('Generate & Fill', '/server', async (p, check) => {
        await p.press('generatefill'); const h = await p.site_(() => [document.getElementById('h')?.value, window.clicks]);
        check(h[0] === '40' && h[1] === 0, 'the question that came late is filled, too, and nothing is submitted: ' + JSON.stringify(h) + ' ' + (await p.flat()));
      }),
      at('nothing comes', '/nothing', async (p, check) => {
        await fill(p); const ms = await p.ready();
        check((await p.names()).length === 3 && ms < 3200 && !/appeared/.test(await p.flat()), 'after a choice the panel is ready ' + (ms / 1000).toFixed(1) + ' s after the last answer');
      }),
      at('a resume that takes long to upload', '/upload', async (p, check) => {
        await fill(p); const ms = await p.ready(), up = await p.site_(() => [window.up, document.querySelectorAll(':checked').length]);
        check(up[0] === 2 && up[1] === 13 && ms < 3200, 'does not make the panel wait longer: ready ' + (ms / 1000).toFixed(1) + ' s after the last answer ' + JSON.stringify(up));
      }, { reply: (f) => (/Languages|Tools|Teams/.test(f.question) ? f.options.map((o) => o.value) : reply(f)), store: { resumeAttachment: { name: 'Jane_Doe.pdf', type: 'application/pdf', size: 9, base64: Buffer.from('%PDF-1.4\n').toString('base64') } } }),
      at('only texts', '/text', async (p, check) => {
        await fill(p); const ms = await p.ready();
        check((await p.names()).length === 2 && ms < 1500, 'without a choice or a request the panel is ready after ' + (ms / 1000).toFixed(1) + ' s');
      }),
      at('Stop', '/nothing', async (p, check) => {
        await p.press('generate'); await p.press('approveall'); await p.panel.evaluate(() => document.getElementById('fill').click());
        // All answers are on the page: what runs now is the wait for more questions.
        await p.site.waitForFunction(() => document.querySelector('[value=p]').checked, { timeout: 15000, polling: 20 }); await wait(500);
        const [busy, ms] = await p.panel.evaluate(async () => { const s = document.getElementById('spinner'), was = !s.hidden, t = Date.now(); document.getElementById('stop').click(); while (!s.hidden && Date.now() - t < 8000) await new Promise((r) => setTimeout(r, 20)); return [was, Date.now() - t]; });
        const st = await p.flat(); check(busy && ms < 700 && /3 filled/.test(st), 'ends the wait at once and the result of the fill stays: ' + ms + ' ms, ' + st);
      }),
      at('chosen on the website by hand', '/server', async (p, check) => {
        await p.press('generate'); await p.panel.evaluate(() => { const i = [...document.getElementById('fields').children].findIndex((x) => /Full name/.test(x.textContent)); document.getElementById('approve' + i).click(); }); await p.press('fill');
        await p.site.click('[value=p]'); await p.site.waitForSelector('#h'); await wait(200); const before = await p.names(), calls = p.calls;
        await p.press('submitapp'); let st = await p.flat(); const names = await p.names();
        check(!before.includes(HOURS) && names.includes(HOURS) && /^Submit blocked.*Nothing was clicked\..*The website added a question after the last scan\. It is in the list now; answer there or click Generate answers, then approve and fill: How many hours per week are you available\?(?!\.)/.test(st) && !/still needs attention/.test(st), 'Submit finds the question first: ' + st);
        check((await p.site_(() => window.clicks)) === 0 && !p.asked.length && p.calls === calls, 'nothing is clicked, and no AI is asked');
        await p.press('submitapp'); st = await p.flat(); check(/^Submit blocked/.test(st) && !/The website added/.test(st) && (await p.names()).filter((q) => q === HOURS).length === 1, 'the next Submit says it is not answered yet, and the question is listed once: ' + st);
        await fill(p); await p.press('submitapp'); const end = await p.site_(() => [window.sent, window.clicks]);
        check(end[0] === '40' && end[1] === 1 && p.asked.length === 1 && /^Submitted successfully/.test(await p.st()), 'answered: Submit asks as always and clicks once: ' + JSON.stringify(end));
      }),
      at('a card that could not be filled', '/at-once', async (p, check) => {
        await p.press('generate');
        // The site has other countries than the one the user wants.
        const cards = () => p.panel.evaluate(() => [...document.getElementById('fields').children].map((x) => [x.querySelector('strong').textContent.replace(/ \([a-z-]+\)$/, ''), x.dataset.problem || '', x.querySelector('.note').textContent]));
        await p.site_(() => document.querySelectorAll('#c option').forEach((o, i) => { if (i) o.remove(); })); await p.press('approveall');
        await p.panel.evaluate(() => { const i = [...document.getElementById('fields').children].findIndex((x) => /Country/.test(x.textContent)), s = document.getElementById('answer' + i), a = document.getElementById('approve' + i); s.value = 'Poland'; s.dispatchEvent(new Event('input', { bubbles: true })); if (!a.checked) a.click(); });
        await p.press('fill'); const all = await cards(), country = all.find((x) => x[0] === 'Country');
        check(all.some((x) => x[0] === HOURS) && country?.[1] === '1' && !!country[2] && !/^Filled/.test(country[2]), 'keeps its mark and reason when the new question is added: ' + JSON.stringify(country));
      }),
    ]);
  } finally { await c.close(); }
  for (const [ok, text] of lines.flat()) { console.log(ok ? 'PASS' : 'FAIL', text); if (!ok) bad++; }
  console.log(`  ${((Date.now() - t0) / 1000).toFixed(1)} s`); process.exit(bad ? 1 : 0);
})().catch((e) => { console.error('ERR', e); process.exit(2); });
