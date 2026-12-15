// Answer memory: answers the user fills are saved locally and reused for the same question on another form, with no AI call (v0.4.59).
const { JSDOM } = require('jsdom'); const fs = require('fs'); const path = require('path');
const dir = require('./ext'); const { page } = require('./lib/page');
let bad = 0; const ok = (c, n) => { console.log(c ? 'PASS' : 'FAIL', n); if (!c) bad++; };
const html = fs.readFileSync(path.join(dir, 'panel.html'), 'utf8').replace(/<script[^>]*><\/script>/g, '');
const wait = ms => new Promise(r => setTimeout(r, ms));
const store = { settings: { endpoint: 'https://openrouter.ai/api/v1/chat/completions', model: 'paid/model', key: 'k', consent: true }, profile: { info: '', resume: '' } };
let aiCalls = 0;
async function panel(form, url) {
  const w = new JSDOM(html, { url: 'chrome-extension://x/panel.html', runScripts: 'dangerously', pretendToBeVisual: true }).window;
  const site = page(form, url); const tabObj = { id: 1, url };
  w.fetch = async () => { aiCalls++; throw Error('no network in test'); };
  w.chrome = { storage: { local: { get: async k => { const r = {}; for (const x of [].concat(k || Object.keys(store))) if (x in store) r[x] = JSON.parse(JSON.stringify(store[x])); return r; }, set: async o => Object.assign(store, JSON.parse(JSON.stringify(o))), remove: async () => {}, setAccessLevel: () => {} }, onChanged: { addListener: () => {} } },
    permissions: { contains: async () => true, request: async () => true }, tabs: { query: async () => [tabObj], create: async () => {} },
    scripting: { executeScript: async ({ func, args = [] }) => [{ frameId: 0, result: await site.eval('(' + func.toString() + ')')(...args) }] }, runtime: { getManifest: () => ({ version: '9.9.9' }) } };
  for (const f of ['memory.js', 'joblinks.js', 'search.js', 'panel.js']) { const s = w.document.createElement('script'); s.textContent = fs.readFileSync(path.join(dir, f), 'utf8'); w.document.body.append(s); }
  await wait(300); w.document.getElementById('scan').click(); await wait(400);
  const idx = q => w.eval('fields').findIndex(f => f.question.startsWith(q)); const $ = id => w.document.getElementById(id);
  const set = (q, v) => { const e = $('answer' + idx(q)); e.value = v; e.dispatchEvent(new w.Event('input', { bubbles: true })); e.dispatchEvent(new w.Event('change', { bubbles: true })); };
  const idle = async () => { await wait(50); for (let i = 0; i < 400 && !$('spinner').hidden; i++) await wait(50); };
  return { w, site, idx, $, set, idle };
}
const A = `<form>
<label for="a">Please indicate your computer specifications and internet speed test results.</label><input id="a">
<label for="b">How many years of commercial experience do you have with PHP?</label><textarea id="b"></textarea>
<label for="c">Why do you want to work at Acme?</label><textarea id="c"></textarea>
<label for="d">Notice period</label><select id="d"><option value="">Select…</option><option value="n1">Immediately</option><option value="n2">2 weeks</option><option value="n3">1 month</option></select>
<fieldset><legend>Are you a Filipino citizen currently residing in the Philippines?</legend><label><input type="radio" name="r" value="y">Yes</label><label><input type="radio" name="r" value="n">No</label></fieldset>
</form>`;
const B = `<form>
<fieldset><legend>Are you a Filipino citizen currently residing in the Philippines? *</legend><label><input type="radio" name="zz" value="0">No</label><label><input type="radio" name="zz" value="1">Yes</label></fieldset>
<label for="d2">Notice period:</label><select id="d2"><option value="">Choose</option><option value="x9">1 month</option><option value="x8">2 weeks</option></select>
<label for="a2">* Please indicate your computer specifications and internet speed test results</label><input id="a2">
<label for="b2">How many years of commercial experience do you have with PHP?</label><textarea id="b2"></textarea>
<label for="c2">Why do you want to work at Acme?</label><textarea id="c2"></textarea>
<label for="e2">Preferred shift</label><select id="e2"><option value="">Choose</option><option>Day</option><option>Night</option></select>
</form>`;
(async () => {
  let p = await panel(A, 'https://jobs.example.com/apply/1');
  p.set('Please indicate', 'Ryzen 5 / 100MBPS'); p.set('How many years', '8 years, Laravel and WordPress'); p.set('Why do you want', 'I admire Acme.'); p.set('Notice period', 'n2');
  const r = p.idx('Are you a Filipino'); p.set('Are you a Filipino', p.w.eval('fields')[r].options.find(o => o.label === 'Yes').value);
  p.$('approveall').click(); await wait(100); p.$('fill').click(); await p.idle();
  console.log('status:', p.$('status').textContent.replace(/\n/g, ' | '));
  const saved = Object.values(store.memory?.answers || {});
  ok(saved.length === 4, 'four filled answers are saved (' + saved.length + ')');
  ok(!saved.some(x => /Acme/.test(x.q)), 'the job-specific "Why do you want to work at…" answer is not saved');
  ok(saved.find(x => /Notice/.test(x.q))?.v === '2 weeks' && saved.find(x => /Filipino/.test(x.q))?.v === 'Yes', 'choices are saved by label, not by site value');
  p.w.document.querySelector('[data-tab=memory],#tabmemory')?.click();
  ok(p.$('answerlist').querySelectorAll('.memory-record').length === 4, 'Knowledge tab lists the saved answers');

  const row = [...p.$('answerlist').querySelectorAll('.memory-record')].find(r => /computer specifications/.test(r.textContent));
  [...row.querySelectorAll('button')].find(b => b.textContent === 'Edit').click(); await wait(30);
  const ta = row.querySelector('textarea'); ok(!!ta && ta.value === 'Ryzen 5 / 100MBPS', 'Edit opens the saved answer in a text box');
  ta.value = 'Ryzen 7 / 300MBPS'; [...row.querySelectorAll('button')].find(b => b.textContent === 'Save').click(); await p.idle();
  ok(Object.values(store.memory.answers).find(x => /computer/.test(x.q)).v === 'Ryzen 7 / 300MBPS' && /Saved answer updated/.test(p.$('status').textContent), 'Save stores the edited answer');
  const row2 = [...p.$('answerlist').querySelectorAll('.memory-record')].find(r => /Notice period/.test(r.textContent));
  [...row2.querySelectorAll('button')].find(b => b.textContent === 'Edit').click(); await wait(30); row2.querySelector('textarea').value = '1 month'; [...row2.querySelectorAll('button')].find(b => b.textContent === 'Save').click(); await p.idle();

  aiCalls = 0; p = await panel(B, 'https://careers.other.com/job/77/apply');
  p.$('generate').click(); await p.idle();
  const v = q => p.$('answer' + p.idx(q)).value, f = p.w.eval('fields');
  ok(v('Please indicate') === 'Ryzen 7 / 300MBPS' && v('How many years') === '8 years, Laravel and WordPress', 'text answers are reused on another site (leading * and missing full stop ignored)');
  ok(f[p.idx('Notice period')].options.find(o => o.value === v('Notice period'))?.label === '1 month', 'dropdown reuses the edited choice although values and order differ');
  ok(f[p.idx('Are you a Filipino')].options.find(o => o.value === v('Are you a Filipino'))?.label === 'Yes', 'radio reuses "Yes" although the order is reversed');
  ok(!v('Why do you want') && !v('Preferred shift'), 'job-specific and unseen questions are not answered from memory');
  ok(/Reused your saved answer/.test(p.$('answer' + p.idx('Please indicate')).parentElement.querySelector('.note').textContent), 'card says the answer was reused');
  p.$('approveall').click(); await wait(100); p.$('fill').click(); await p.idle();
  const d = p.site.document;
  ok(d.getElementById('a2').value === 'Ryzen 7 / 300MBPS' && d.getElementById('d2').value === 'x9' && d.querySelector('input[name=zz][value="1"]').checked, 'reused answers fill the second form correctly');

  store.settings.smartLearning = false; delete store.memory; p = await panel(A, 'https://jobs.example.com/apply/1');
  p.set('Please indicate', 'Ryzen 5'); p.$('approveall').click(); await wait(100); p.$('fill').click(); await p.idle();
  ok(!Object.keys(store.memory?.answers || {}).length, 'nothing is saved when the setting is off');
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error('ERR', e); process.exit(2); });
