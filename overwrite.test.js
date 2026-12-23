// v0.4.69: an answer the user types in the panel replaces the value already on the site; untouched existing values are never overwritten.
const { JSDOM } = require('jsdom'); const fs = require('fs'); const path = require('path');
const dir = require('./ext'); const { page } = require('./lib/page');
let bad = 0; const ok = (c, n) => { console.log(c ? 'PASS' : 'FAIL', n); if (!c) bad++; };
const html = fs.readFileSync(path.join(dir, 'panel.html'), 'utf8').replace(/<script[^>]*><\/script>/g, '');
const wait = ms => new Promise(r => setTimeout(r, ms));
const FORM = `<form><label for="t">Email</label><input id="t" type="email">
<label for="a">First name</label><input id="a" value="Albert jayson">
<label for="b">Last name</label><input id="b" value="Arguelles">
<label for="c">City</label><input id="c">
<label for="s">Seniority</label><select id="s"><option value="">Select…</option><option selected>Junior</option><option>Senior</option></select>
<label for="r">Agree to terms</label><input id="r" type="checkbox" checked></form>`;
async function panel() {
  const w = new JSDOM(html, { url: 'chrome-extension://x/panel.html', runScripts: 'dangerously', pretendToBeVisual: true }).window;
  w.Element.prototype.scrollIntoView = () => {};
  const store = { settings: { endpoint: 'https://openrouter.ai/api/v1/chat/completions', model: 'paid/model', key: 'k', consent: true }, profile: { info: 'Email: jane@example.com\nCity: Porac', resume: '' }, memory: { facts: {}, knowledge: [] } };
  const site = page(FORM, 'https://jobs.example.com/apply/42'); const tabObj = { id: 1, url: 'https://jobs.example.com/apply/42' };
  // The site's own autofill: when Email is filled it writes a City, like a resume import does.
  site.document.getElementById('t').addEventListener('input', () => { site.document.getElementById('c').value = 'manila'; });
  w.fetch = async (url, opt) => { const fs2 = JSON.parse(JSON.parse(opt.body).messages[1].content).fields; return { ok: true, status: 200, json: async () => ({ choices: [{ finish_reason: 'stop', message: { content: JSON.stringify(fs2.map(f => ({ id: f.id, value: 'x' }))) } }] }) }; };
  w.chrome = { storage: { local: { get: async k => { const r = {}; for (const x of [].concat(k || Object.keys(store))) if (x in store) r[x] = store[x]; return r; }, set: async o => Object.assign(store, o), remove: async () => {}, setAccessLevel: () => {} }, onChanged: { addListener: () => {} } },
    permissions: { contains: async () => true, request: async () => true }, tabs: { query: async () => [tabObj], create: async () => {} },
    scripting: { executeScript: async ({ func, args = [] }) => [{ frameId: 0, result: await site.eval('(' + func.toString() + ')')(...args) }] }, runtime: { getManifest: () => ({ version: '9.9.9' }) } };
  w.addEventListener('error', e => console.log('script error:', e.message));
  for (const f of ['memory.js', 'joblinks.js', 'search.js', 'panel.js']) { const s = w.document.createElement('script'); s.textContent = fs.readFileSync(path.join(dir, f), 'utf8'); w.document.body.append(s); }
  const $ = id => w.document.getElementById(id); const idle = async () => { await wait(80); for (let i = 0; i < 600 && !$('spinner').hidden; i++) await wait(50); };
  await wait(300); $('scan').click(); await idle();
  const card = q => [...$('fields').children].findIndex(c => c.querySelector('strong').textContent.startsWith(q));
  const type = (i, v) => { const el = $('answer' + i); el.value = v; el.dispatchEvent(new w.Event('input', { bubbles: true })); };
  return { w, d: site.document, $, idle, card, type, st: () => $('status').textContent };
}
(async () => {
  const p = await panel(); const v = id => p.d.getElementById(id).value;
  const fi = p.card('First name'), li = p.card('Last name'), si = p.card('Seniority'), ri = p.card('Agree');
  ok(!p.$('answer' + fi).disabled && p.$('answer' + fi).value === 'Albert jayson', 'existing text card shows the site value and can be edited');
  // v0.5.40: every card can be changed after generating or filling, the existing tick box included.
  ok(p.$('answer' + ri) && !p.$('answer' + ri).disabled, 'existing checkbox card can be edited (' + p.$('answer' + ri).tagName + ' ' + [...(p.$('answer' + ri).options || [])].map(o => o.value).join('/') + ' = ' + p.$('answer' + ri).value + ')');
  p.$('generatefill').click(); await p.idle();
  console.log('status:', p.st().replace(/\n/g, ' | '));
  ok(v('a') === 'Albert jayson' && v('b') === 'Arguelles' && v('s') === 'Junior', 'Generate & Fill does not overwrite untouched existing values');
  ok(v('t') === 'jane@example.com' && v('c') === 'Porac', 'a field the site autofilled during the fill gets the approved answer (' + v('c') + ')');
  p.$('approve' + li).click();
  ok(!p.$('approve' + li).checked, 'an unedited existing card cannot be approved');
  p.type(fi, 'Albert Jayson'); p.type(si, 'Senior');
  ok(/Will replace the site value "Albert jayson"/.test(p.$('answer' + fi).closest('.field').querySelector('.note').textContent), 'card says which site value will be replaced');
  ok(!p.$('approve' + fi).checked, 'editing does not approve by itself');
  p.$('approve' + fi).click(); p.$('approve' + si).click(); p.$('fill').click(); await p.idle();
  console.log('status:', p.st().replace(/\n/g, ' | '));
  ok(v('a') === 'Albert Jayson', 'typed and approved answer replaces the site text value');
  ok(v('s') === 'Senior', 'typed and approved answer replaces the site dropdown value');
  ok(v('b') === 'Arguelles', 'other existing values are untouched');
  ok(!p.$('answer' + fi).disabled && !p.$('approve' + fi).checked, 'card stays editable after the replace, approval is cleared');
  p.type(ri, 'false'); p.$('approve' + ri).click(); p.$('fill').click(); await p.idle();
  ok(p.d.getElementById('r').checked === false, 'an edited and approved tick box answer unticks the site box');
  ok(!p.$('answer' + ri).disabled, 'the tick box card stays editable after the fill');
  // v0.4.72: the site value appeared after the scan. A hand-ticked approval overwrites it; Approve all does not.
  let q = await panel(); let ci = q.card('City'); const qv = id => q.d.getElementById(id).value;
  q.d.getElementById('c').value = '102,015.18';
  q.type(ci, 'Porac'); q.$('approve' + ci).click(); q.$('fill').click(); await q.idle();
  ok(qv('c') === 'Porac' && !/Skipped existing value/.test(q.st()), 'hand-ticked Approve overwrites a value the site got after the scan (' + qv('c') + ')');
  q = await panel(); ci = q.card('City'); q.d.getElementById('c').value = '102,015.18';
  q.type(ci, 'Porac'); q.$('approveall').click(); await q.idle(); q.$('fill').click(); await q.idle();
  const note = () => q.$('answer' + ci).closest('.field').querySelector('.note').textContent;
  ok(qv('c') === '102,015.18' && /site already has "102,015.18"/.test(note()) && !q.$('approve' + ci).checked, 'Approve all does not overwrite it; the card shows the site value');
  q.$('approve' + ci).click(); q.$('fill').click(); await q.idle();
  ok(qv('c') === 'Porac', 'ticking the card and filling again replaces it (' + qv('c') + ')');
  console.log(bad ? bad + ' failed' : 'all passed'); process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
