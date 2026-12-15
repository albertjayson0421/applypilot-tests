// Settings > "Fill sensitive questions too": off keeps sensitive cards manual; on lets them be approved in bulk and filled (v0.4.56).
const { JSDOM } = require('jsdom'); const fs = require('fs'); const path = require('path');
const dir = require('./ext'); const { page } = require('./lib/page');
let bad = 0; const ok = (c, n) => { console.log(c ? 'PASS' : 'FAIL', n); if (!c) bad++; };
const html = fs.readFileSync(path.join(dir, 'panel.html'), 'utf8').replace(/<script[^>]*><\/script>/g, '');
const wait = ms => new Promise(r => setTimeout(r, ms));
async function panel(fillSensitive, lost) {
  const w = new JSDOM(html, { url: 'chrome-extension://x/panel.html', runScripts: 'dangerously', pretendToBeVisual: true }).window;
  const store = { settings: { endpoint: 'https://openrouter.ai/api/v1/chat/completions', model: 'paid/model', key: 'k', consent: true, sensitiveFill: fillSensitive }, profile: { info: '', resume: '' }, memory: { facts: {}, knowledge: [] } };
  const site = page(`<form><label for="fn">Full name</label><input id="fn">
<label for="g">Gender</label><select id="g"><option value="">Select…</option><option>Male</option><option>Female</option><option>Decline</option></select>
<label for="n">Nationality</label><input id="n">
<label for="cv">Portfolio file</label><input id="cv" type="file"></form>`, 'https://jobs.example.com/apply/42');
  const tabObj = { id: 1, url: 'https://jobs.example.com/apply/42' };
  w.fetch = async () => { throw Error('no network in test'); };
  w.chrome = { storage: { local: { get: async k => { const r = {}; for (const x of [].concat(k || Object.keys(store))) if (x in store) r[x] = store[x]; return r; }, set: async o => Object.assign(store, o), remove: async () => {}, setAccessLevel: () => {} }, onChanged: { addListener: () => {} } },
    permissions: { contains: async () => true, request: async () => true }, tabs: { query: async () => [tabObj], create: async () => {} },
    scripting: { executeScript: async ({ func, args = [] }) => lost && func.name === 'pageAgent' && args[0] === 'fill' ? [{ frameId: 0, result: null }] : [{ frameId: 0, result: await site.eval('(' + func.toString() + ')')(...args) }] }, runtime: { getManifest: () => ({ version: '9.9.9' }) } };
  for (const f of ['memory.js', 'joblinks.js', 'search.js', 'panel.js']) { const s = w.document.createElement('script'); s.textContent = fs.readFileSync(path.join(dir, f), 'utf8'); w.document.body.append(s); }
  await wait(300); w.document.getElementById('scan').click(); await wait(400);
  const idx = q => w.eval('fields').findIndex(f => f.question.startsWith(q)); const $ = id => w.document.getElementById(id);
  const set = (q, v) => { const e = $('answer' + idx(q)); e.value = v; e.dispatchEvent(new w.Event('input', { bubbles: true })); e.dispatchEvent(new w.Event('change', { bubbles: true })); };
  return { w, site, idx, $, set };
}
(async () => {
  let p = await panel(false);
  ok(p.w.eval('fields').filter(f => f.manual).length === 3, 'Gender, Nationality and the upload are sensitive/manual cards');
  ok(!p.$('approve' + p.idx('Nationality')).disabled && !p.$('answer' + p.idx('Nationality')).readOnly, 'off: a sensitive text card can be typed in and individually approved (v0.4.57)');
  ok(p.$('approve' + p.idx('Portfolio')).disabled && p.$('answer' + p.idx('Portfolio')).readOnly, 'off: uploads stay locked');
  p.set('Full name', 'Jane Doe'); p.set('Gender', 'Male'); p.set('Nationality', 'Filipino'); p.$('approveall').click(); await wait(100);
  ok(p.$('approve' + p.idx('Full name')).checked && !p.$('approve' + p.idx('Gender')).checked && !p.$('approve' + p.idx('Nationality')).checked, 'off: Approve all skips Gender and Nationality');
  p.$('fill').click(); await wait(1500);
  ok(p.site.document.getElementById('fn').value === 'Jane Doe' && p.site.document.getElementById('g').value === '' && p.site.document.getElementById('n').value === '', 'off: only the ordinary field is filled');
  p.$('approve' + p.idx('Nationality')).click(); await wait(50); p.$('fill').click(); await wait(1500);
  ok(p.site.document.getElementById('n').value === 'Filipino' && p.site.document.getElementById('g').value === '', 'off: the typed sensitive answer fills once it is individually approved');
  const b = p.$('approvesensitive'); ok(!b.hidden && b.textContent === 'Approve 1 sensitive answer too', 'off: a button offers to approve the remaining sensitive answer (' + b.textContent + ')');
  b.click(); await wait(50); ok(p.$('approve' + p.idx('Gender')).checked && b.hidden, 'off: the button approves it and then hides');
  p.$('fill').click(); await wait(1500); ok(p.site.document.getElementById('g').value === 'Male', 'off: the sensitive dropdown fills after the one-click approval');

  p = await panel(true);
  ok(p.$('fillSensitive').checked, 'setting is shown as on');
  ok(!p.$('approve' + p.idx('Nationality')).disabled && !p.$('answer' + p.idx('Nationality')).readOnly, 'on: Nationality card can be edited and approved');
  ok(p.$('approve' + p.idx('Portfolio')).disabled, 'on: uploads stay manual');
  p.set('Full name', 'Jane Doe'); p.set('Gender', 'Male'); p.set('Nationality', 'Filipino'); p.$('approveall').click(); await wait(100);
  ok(p.$('approve' + p.idx('Gender')).checked && p.$('approve' + p.idx('Nationality')).checked, 'on: Approve all includes sensitive cards that have an answer');
  p.$('fill').click(); await wait(1500);
  const d = p.site.document; console.log('status:', p.$('status').textContent.replace(/\n/g, ' | '));
  ok(d.getElementById('fn').value === 'Jane Doe' && d.getElementById('g').value === 'Male' && d.getElementById('n').value === 'Filipino', 'on: sensitive answers are filled after approval');
  p = await panel(false, true); p.set('Full name', 'Jane Doe'); p.$('approveall').click(); await wait(100); p.$('fill').click(); await wait(800);
  const st = p.$('status').textContent; console.log('status:', st);
  ok(/reloaded or navigated/i.test(st) && !/Cannot read properties/.test(st), 'a fill result lost to a page reload gives a clear message, not a crash (v0.4.57)');
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error('ERR', e); process.exit(2); });
