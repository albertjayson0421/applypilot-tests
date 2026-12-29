// v0.5.53 (report 2026-12-29, Greenhouse): a dropdown that shows its first 100 options and searches its server for what is typed. The panel took
// the 100 for the whole list: the school of the profile was refused, and nothing else could be typed. The real panel beside such a page.
const { start, wait } = require('./lib/chrome-panel'), together = require('./lib/cases');
// `per`: rows of a page; `late`: how long the server takes. The rows of before stay until it has replied, or "Loading..." stands there.
const PAGE = `<!doctype html><html lang="en"><meta charset="utf-8"><title>Apply - Acme</title><style>.list{height:200px;overflow:auto;border:1px solid}.list div{height:24px}</style><main><h1>AI Engineer</h1><form>
<p><label for="n">Full name</label><br><input id="n"></p><div id="all"></div><p><label for="w">Where are you currently located? (ex. Philippines)</label><br><input id="w"></p><button>Submit application</button></form></main><script>
window.clicks = 0; window.terms = []; addEventListener('submit', (e) => { e.preventDefault(); window.clicks++; });
const SCHOOLS = [...Array(230)].map((x, i) => 'Aa College ' + String(i).padStart(3, '0')).concat(['National University of Singapore (NUS)', 'National University of Ireland', 'Angeles University Foundation']);
const combo = (id, label, all, { per = 0, late = 0, keep = false, slow = late } = {}) => {
  const d = document.createElement('div'); d.className = 'field'; d.innerHTML = '<label id="' + id + 'l" for="' + id + '">' + label + '</label><div class="select__control"><div class="select__single-value"></div><input id="' + id + '" role="combobox" aria-autocomplete="list" aria-expanded="false" aria-haspopup="true" aria-labelledby="' + id + 'l"></div>'; document.querySelector('#all').append(d);
  const e = d.querySelector('input'), val = d.querySelector('.select__single-value'); let list = null, shown = [], page = 1, turn = 0;
  const draw = (rows, more) => { if (!list) return; list.replaceChildren(...rows.map((r) => { const o = document.createElement('div'); o.setAttribute('role', 'option'); o.textContent = r; o.onclick = () => { val.textContent = r; e.value = ''; close(); }; return o; })); if (!rows.length) list.textContent = more || 'No options'; };
  const load = async () => { const my = ++turn, q = e.value.toLowerCase(), rows = all.filter((x) => x.toLowerCase().includes(q)); if (q) window.terms.push(id + ':' + e.value); if (late) { if (!keep && page === 1) draw([], 'Loading...'); await new Promise((r) => setTimeout(r, /angeles/.test(q) ? slow : late)); } if (my !== turn) return; shown = per ? rows.slice(0, per * page) : rows; draw(shown); };
  const close = () => { list?.remove(); list = null; e.setAttribute('aria-expanded', 'false'); e.removeAttribute('aria-controls'); };
  const open = () => { if (list) return; list = document.createElement('div'); list.className = 'list'; list.id = id + 'b'; list.setAttribute('role', 'listbox'); d.append(list); e.setAttribute('aria-expanded', 'true'); e.setAttribute('aria-controls', id + 'b'); page = 1; list.onscroll = () => { if (per && list.scrollTop + list.clientHeight >= list.scrollHeight - 5 && shown.length === per * page) { page++; load(); } }; load(); };
  e.addEventListener('keydown', (k) => { if (k.key === 'ArrowDown') open(); if (k.key === 'Escape') { e.value = ''; close(); } }); e.addEventListener('mousedown', open); e.addEventListener('input', () => { open(); page = 1; load(); }); e.addEventListener('blur', () => { e.value = ''; close(); });
};
combo('school', 'School *', SCHOOLS, { per: 100, late: 250, slow: 6500 }); combo('uni', 'University', SCHOOLS, { per: 25, late: 150, keep: true });
combo('degree', 'Degree', ["Associate's", "Bachelor's", "Master's", 'Doctor', 'Other', 'A', 'B', 'C', 'D', 'E']); combo('team', 'Team', [...Array(35)].map((x, i) => 'Team ' + i));
</script></html>`;
(async () => {
  const c = await start({ '/apply': PAGE }), t0 = Date.now();
  const at = (name, reply, info, test) => async (ok) => {
    const got = []; const p = await c.open({ url: '/apply', info: 'First name: Jane\nEmail: jane.doe@example.com' + info, reply: (f) => { got.push(f); return reply(f); } }); p.got = got;
    p.site_ = () => p.site.evaluate(() => ({ school: document.querySelector('#school').previousSibling.textContent, uni: document.querySelector('#uni').previousSibling.textContent, open: document.querySelectorAll('[role=listbox]').length, typed: document.querySelector('#school').value, clicks: window.clicks, terms: window.terms, w: document.querySelector('#w').value }));
    p.card = (q) => p.panel.evaluate((q) => { const i = fields.findIndex((f) => f.question.startsWith(q)), e = document.getElementById('answer' + i), card = e.closest('.field'); return { i, tag: e.tagName, value: e.value, more: !!fields[i].more, n: fields[i].options.length, note: card.querySelector('.note')?.textContent, say: card.querySelector('.suggestions small')?.textContent, list: [...card.querySelectorAll('.suggestions button')].map((b) => b.textContent) }; }, q);
    p.type = (q, v) => p.panel.evaluate((q, v) => { const e = document.getElementById('answer' + fields.findIndex((f) => f.question.startsWith(q))); e.value = v; e.dispatchEvent(new Event('input', { bubbles: true })); }, q, v);
    p.found = async (q) => { for (let i = 0; i < 160; i++) { const x = await p.card(q); if (/^(?:Found|The website finds|The website could|The website shows|From the)/.test(x.say || '')) return x; await wait(100); } return p.card(q); };
    await p.press('scan'); await test(p, (good, text) => ok(good, name + ': ' + text));
    ok(!p.errors.length, name + ': no script error ' + p.errors.join(' | ')); await p.close();
  };
  const plain = (f) => (/School|University/.test(f.question) ? 'National University of Singapore' : f.options?.length ? f.options[1].value : 'Test');
  let bad = 0;
  try {
    bad = await together([
      at('the answer of the AI', plain, '\nLocation: Manila, Philippines', async (p, check) => {
        const [s, u, d, t] = [await p.card('School'), await p.card('University'), await p.card('Degree'), await p.card('Team')];
        check(s.more && u.more && s.tag === 'TEXTAREA' && u.tag === 'TEXTAREA', 'both lists that go on are known: ' + JSON.stringify([s.n, u.n]));
        check(!d.more && !t.more && d.tag === 'SELECT' && t.tag === 'SELECT' && d.n === 10 && t.n === 35, 'complete lists stay lists: ' + JSON.stringify([d.n, t.n]));
        await p.press('generate'); const x = await p.card('School'), f = p.got.find((y) => /School/.test(y.question));
        check(/only the first/.test(f.moreOptions || '') && f.options.length === 10, 'the AI is told that there are more');
        check(x.value === 'National University of Singapore' && /searched there when you fill/.test(x.note), 'its school is kept: ' + x.value + ' · ' + x.note);
        await p.press('approveall'); await p.press('fill'); const site = await p.site_();
        check(site.school === 'National University of Singapore (NUS)' && site.uni === site.school && !site.open, 'found on the website and chosen: ' + JSON.stringify([site.school, site.uni, site.open]) + ' ' + (await p.st()).slice(0, 200));
        check(site.w === 'Manila, Philippines' && !p.got.some((y) => /located/.test(y.question)), 'where the user is located comes from the profile: ' + site.w);
      }),
      at('typing in the card', () => '', '', async (p, check) => {
        await p.type('School', 'national univ'); let x = await p.found('School'), s = await p.site_();
        check(String(x.list) === 'National University of Singapore (NUS),National University of Ireland', 'shows what the website finds: ' + JSON.stringify(x.list) + ' ' + x.say);
        check(!s.school && !s.open && !s.typed && !s.clicks, 'nothing is chosen, and the list is closed: ' + JSON.stringify([s.school, s.open, s.typed]));
        await p.panel.evaluate(() => document.querySelector('.suggestions button').click()); x = await p.card('School'); check(x.value === 'National University of Singapore (NUS)', 'a click takes it: ' + x.value);
        await p.panel.evaluate((i) => document.getElementById('approve' + i).click(), x.i); await p.press('fill'); s = await p.site_(); check(s.school === 'National University of Singapore (NUS)', 'filled: ' + s.school);
        await p.type('University', 'zzqq'); x = await p.found('University'); check(/finds nothing/.test(x.say) && !x.list.length, 'nothing found: ' + x.say);
        await p.type('School', 'angeles univ'); x = await p.found('School'); check(String(x.list) === 'Angeles University Foundation', 'a server that takes 6.5 s is waited for: ' + x.say + ' ' + x.list);
      }),
      at('a slow server when filling', (f) => (/School/.test(f.question) ? 'Angeles University Foundation' : ''), '', async (p, check) => {
        await p.press('generate'); await p.press('approveall'); await p.press('fill'); const s = await p.site_(); check(s.school === 'Angeles University Foundation' && !s.open, 'the school is found: ' + s.school + ' ' + (await p.st()).slice(0, 200));
      }),
      at('Fill right after typing', () => '', '', async (p, check) => {
        await p.type('School', 'Angeles University Foundation (AUF)'); await wait(650); const i = (await p.card('School')).i;
        await p.panel.evaluate((i) => document.getElementById('approve' + i).click(), i); await p.press('fill'); const s = await p.site_();
        check(s.school === 'Angeles University Foundation', 'waits for the search, and finds the name without its short form: ' + s.school + ' ' + (await p.st()).slice(0, 200));
      }),
    ]);
  } finally { await c.close(); }
  console.log(`  ${((Date.now() - t0) / 1000).toFixed(1)} s`); process.exit(bad ? 1 : 0);
})().catch((e) => { console.error('ERR', e); process.exit(2); });
