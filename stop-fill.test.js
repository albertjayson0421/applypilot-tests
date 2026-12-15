// Stop button during filling: stops after the current field, keeps the rest approved, never crashes (v0.4.58).
const { JSDOM } = require('jsdom'); const fs = require('fs'); const path = require('path');
const dir = require('./ext'); const { page } = require('./lib/page');
let bad = 0; const ok = (c, n) => { console.log(c ? 'PASS' : 'FAIL', n); if (!c) bad++; };
const html = fs.readFileSync(path.join(dir, 'panel.html'), 'utf8').replace(/<script[^>]*><\/script>/g, '');
const wait = ms => new Promise(r => setTimeout(r, ms));
const N = 12;
async function panel() {
  const w = new JSDOM(html, { url: 'chrome-extension://x/panel.html', runScripts: 'dangerously', pretendToBeVisual: true }).window;
  const store = { settings: { endpoint: 'https://openrouter.ai/api/v1/chat/completions', model: 'paid/model', key: 'k', consent: true }, profile: { info: '', resume: '' }, memory: { facts: {}, knowledge: [] } };
  const site = page('<form>' + Array.from({ length: N }, (_, i) => `<label for="q${i}">Question number ${i} about your work</label><input id="q${i}">`).join('') + '</form>', 'https://jobs.example.com/apply/42');
  const tabObj = { id: 1, url: 'https://jobs.example.com/apply/42' };
  w.fetch = async () => { throw Error('no network in test'); };
  w.chrome = { storage: { local: { get: async k => { const r = {}; for (const x of [].concat(k || Object.keys(store))) if (x in store) r[x] = store[x]; return r; }, set: async o => Object.assign(store, o), remove: async () => {}, setAccessLevel: () => {} }, onChanged: { addListener: () => {} } },
    permissions: { contains: async () => true, request: async () => true }, tabs: { query: async () => [tabObj], create: async () => {} },
    scripting: { executeScript: async ({ func, args = [] }) => [{ frameId: 0, result: await site.eval('(' + func.toString() + ')')(...args) }] }, runtime: { getManifest: () => ({ version: '9.9.9' }) } };
  for (const f of ['memory.js', 'joblinks.js', 'search.js', 'panel.js']) { const s = w.document.createElement('script'); s.textContent = fs.readFileSync(path.join(dir, f), 'utf8'); w.document.body.append(s); }
  await wait(300); w.document.getElementById('scan').click(); await wait(400);
  const $ = id => w.document.getElementById(id);
  for (let i = 0; i < N; i++) { const e = $('answer' + i); e.value = 'Answer ' + i; e.dispatchEvent(new w.Event('input', { bubbles: true })); e.dispatchEvent(new w.Event('change', { bubbles: true })); }
  $('approveall').click(); await wait(100);
  return { w, site, $ };
}
const filled = p => Array.from({ length: N }, (_, i) => p.site.document.getElementById('q' + i).value).filter(Boolean).length;
const idle = async p => { for (let i = 0; i < 400 && !p.$('spinner').hidden; i++) await wait(50); };
(async () => {
  let p = await panel();
  ok(p.$('stop').hidden, 'Stop is hidden while idle');
  p.$('fill').click();
  for (let i = 0; i < 2000 && !filled(p); i++) await wait(5);
  ok(!p.$('stop').hidden && !p.$('stop').disabled, 'Stop is shown and enabled while filling');
  p.$('stop').click(); await idle(p);
  const n = filled(p), st = p.$('status').textContent; console.log('filled', n, 'of', N, '| status:', st.replace(/\n/g, ' | '));
  ok(n >= 1 && n < N, 'filling stopped part-way');
  ok(/^Stopped · /.test(st) && st.includes((N - n) + ' not filled yet'), 'status says it stopped and how many are left');
  ok(p.$('stop').hidden, 'Stop is hidden again');
  const left = Array.from({ length: N }, (_, i) => i).filter(i => !p.site.document.getElementById('q' + i).value);
  ok(left.every(i => p.$('approve' + i).checked && !p.$('approve' + i).disabled), 'unfilled answers stay approved');
  p.$('fill').click(); await wait(50); await idle(p);
  ok(filled(p) === N, 'pressing Fill again finishes the rest');
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error('ERR', e); process.exit(2); });
