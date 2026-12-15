// v0.4.77: a question the site adds while the form is being filled (follow-up after choosing "No") is picked up without a manual rescan.
const { JSDOM } = require('jsdom'); const fs = require('fs'); const path = require('path');
const dir = require('./ext'); const { page } = require('./lib/page');
let bad = 0; const ok = (c, n) => { console.log(c ? 'PASS' : 'FAIL', n); if (!c) bad++; };
const html = fs.readFileSync(path.join(dir, 'panel.html'), 'utf8').replace(/<script[^>]*><\/script>/g, '');
const wait = ms => new Promise(r => setTimeout(r, ms));
const FORM = `<main><form><label for="a">City</label><input id="a" required>
<label for="h">Do you have a portfolio?</label><select id="h"><option value="">Select…</option><option>YES</option><option>NO</option></select>
<div id="more"></div><button type="submit">Submit application</button></form></main>`;
// The site adds a follow-up question once the dropdown has a value.
const reveal = site => site.document.getElementById('h').addEventListener('change', () => { const m = site.document.getElementById('more'); if (!m.firstChild) m.innerHTML = '<label for="r">Please describe your main project</label><input id="r">'; });
async function panel(FORMHTML, onSubmit) {
  const w = new JSDOM(html, { url: 'chrome-extension://x/panel.html', runScripts: 'dangerously', pretendToBeVisual: true }).window;
  w.Element.prototype.scrollIntoView = () => {}; w.confirm = () => true;
  const store = { jd: 'Some JD', settings: { endpoint: 'https://openrouter.ai/api/v1/chat/completions', model: 'paid/model', key: 'k', consent: true }, profile: { info: 'City: Porac', resume: '' }, memory: { facts: {}, knowledge: [] } };
  const site = page(FORMHTML, 'https://jobs.example.com/apply/42'); const tabObj = { id: 1, url: 'https://jobs.example.com/apply/42' };
  let clicks = 0; site.document.addEventListener('click', e => { if (e.target.closest('button[type=submit]')) { clicks++; e.preventDefault(); onSubmit && onSubmit(site); } });
  site.document.addEventListener('submit', e => e.preventDefault());
  w.fetch = async (url, opt) => { const fs2 = JSON.parse(JSON.parse(opt.body).messages[1].content).fields; return { ok: true, status: 200, json: async () => ({ choices: [{ finish_reason: 'stop', message: { content: JSON.stringify(fs2.map(f => ({ id: f.id, value: f.options?.length ? 'YES' : 'x' }))) } }] }) }; };
  w.chrome = { storage: { local: { get: async k => { const r = {}; for (const x of [].concat(k || Object.keys(store))) if (x in store) r[x] = store[x]; return r; }, set: async o => Object.assign(store, o), remove: async k => { for (const x of [].concat(k)) delete store[x]; }, setAccessLevel: () => {} }, onChanged: { addListener: () => {} } },
    permissions: { contains: async () => true, request: async () => true }, tabs: { query: async () => [{ ...tabObj }], create: async () => {} },
    scripting: { executeScript: async ({ func, args = [] }) => [{ frameId: 0, result: await site.eval('(' + func.toString() + ')')(...args) }] }, runtime: { getManifest: () => ({ version: '9.9.9' }) } };
  w.addEventListener('error', e => console.log('script error:', e.message));
  for (const f of ['memory.js', 'joblinks.js', 'search.js', 'panel.js']) { const s = w.document.createElement('script'); s.textContent = fs.readFileSync(path.join(dir, f), 'utf8'); w.document.body.append(s); }
  const $ = id => w.document.getElementById(id); const idle = async () => { await wait(80); for (let i = 0; i < 600 && !$('spinner').hidden; i++) await wait(50); };
  await wait(300);
  const move = u => { site.history.pushState({}, '', u); tabObj.url = site.location.href; };
  return { w, site, d: site.document, $, idle, move, store, clicks: () => clicks, st: () => $('status').textContent };
}
(async () => {
  // Manual flow: Generate, Approve all, Fill.
  let p = await panel(FORM); reveal(p.site);
  p.$('jd').value = 'Some JD'; p.$('scan').click(); await p.idle(); p.$('generate').click(); await p.idle();
  ok(p.$('fields').children.length === 2, 'two questions at first');
  p.$('approveall').click(); await p.idle(); p.$('fill').click(); await p.idle();
  console.log('status:', p.st().replace(/\n/g, ' | '));
  const idx = re => [...p.$('fields').children].findIndex(c => re.test(c.querySelector('strong').textContent));
  let ri = idx(/main project/);
  ok(p.$('fields').children.length === 3 && ri >= 0, 'the follow-up question got its own card without a rescan');
  ok(/2 filled/.test(p.st()) && /1 new question appeared/.test(p.st()) && /main project/.test(p.st()), 'status keeps the fill result and names the new question');
  ok(p.$('answer' + ri).value === 'x' && !p.$('approve' + ri).checked && !p.d.getElementById('r').value, 'manual flow: it is drafted but not approved or filled');
  ok(p.d.getElementById('a').value === 'Porac' && p.d.getElementById('h').value === 'YES', 'already filled values are untouched');
  p.$('approve' + ri).click(); p.$('fill').click(); await p.idle();
  ok(p.d.getElementById('r').value === 'x', 'approving and filling the new card works');

  // One-click flow: Generate & Fill fills the follow-up too.
  p = await panel(FORM); reveal(p.site);
  p.$('jd').value = 'Some JD'; p.$('scan').click(); await p.idle(); p.$('generatefill').click(); await p.idle();
  console.log('status:', p.st().replace(/\n/g, ' | '));
  ok(p.d.getElementById('r') && p.d.getElementById('r').value === 'x', 'Generate & Fill also fills the question that appeared during filling');
  ok(/appeared on the site during filling/.test(p.st()) && p.clicks() === 0, 'status says so, and nothing was submitted');

  // Nothing new: no extra cards, status unchanged.
  p = await panel(FORM);
  p.$('jd').value = 'Some JD'; p.$('scan').click(); await p.idle(); p.$('generatefill').click(); await p.idle();
  ok(p.$('fields').children.length === 2 && !/appeared/.test(p.st()) && /2 filled/.test(p.st()), 'no follow-up question: nothing changes (' + p.st().split('\n')[0] + ')');
  console.log(bad ? bad + ' failed' : 'all passed'); process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
