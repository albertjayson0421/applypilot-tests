// "Generate & Fill all answers": one click generates, approves and fills everything, sensitive questions included (v0.4.63).
const { JSDOM } = require('jsdom'); const fs = require('fs'); const path = require('path');
const dir = require('./ext'); const { page } = require('./lib/page');
let bad = 0; const ok = (c, n) => { console.log(c ? 'PASS' : 'FAIL', n); if (!c) bad++; };
const html = fs.readFileSync(path.join(dir, 'panel.html'), 'utf8').replace(/<script[^>]*><\/script>/g, '');
const wait = ms => new Promise(r => setTimeout(r, ms));
const FORM = `<form><label for="a">First name</label><input id="a" required>
<label for="b">Describe your Linux experience</label><textarea id="b" required></textarea>
<label for="g">Gender</label><select id="g"><option value="">Select…</option><option>Male</option><option>Female</option></select>
<label for="n">Nationality</label><input id="n">
<label for="cv">Portfolio file</label><input id="cv" type="file"></form>`;
async function panel(extra) {
  const w = new JSDOM(html, { url: 'chrome-extension://x/panel.html', runScripts: 'dangerously', pretendToBeVisual: true }).window;
  w.Element.prototype.scrollIntoView = () => {};
  const store = { settings: { endpoint: 'https://openrouter.ai/api/v1/chat/completions', model: 'paid/model', key: 'k', consent: true, ...extra }, profile: { info: 'First name: Jane', resume: '' }, memory: { facts: {}, knowledge: [] } };
  const site = page(FORM, 'https://jobs.example.com/apply/42'); const tabObj = { id: 1, url: 'https://jobs.example.com/apply/42' };
  w.fetch = async (url, opt) => { const fs2 = JSON.parse(JSON.parse(opt.body).messages[1].content).fields; return { ok: true, status: 200, json: async () => ({ choices: [{ finish_reason: 'stop', message: { content: JSON.stringify(fs2.map(f => ({ id: f.id, value: /gender/i.test(f.question) ? 'Male' : /nationality/i.test(f.question) ? 'Filipino' : 'AI draft about Linux' }))) } }] }) }; };
  w.chrome = { storage: { local: { get: async k => { const r = {}; for (const x of [].concat(k || Object.keys(store))) if (x in store) r[x] = store[x]; return r; }, set: async o => Object.assign(store, o), remove: async () => {}, setAccessLevel: () => {} }, onChanged: { addListener: () => {} } },
    permissions: { contains: async () => true, request: async () => true }, tabs: { query: async () => [tabObj], create: async () => {} },
    scripting: { executeScript: async ({ func, args = [] }) => [{ frameId: 0, result: await site.eval('(' + func.toString() + ')')(...args) }] }, runtime: { getManifest: () => ({ version: '9.9.9' }) } };
  w.addEventListener('error', e => console.log('script error:', e.message));
  for (const f of ['memory.js', 'joblinks.js', 'search.js', 'panel.js']) { const s = w.document.createElement('script'); s.textContent = fs.readFileSync(path.join(dir, f), 'utf8'); w.document.body.append(s); }
  const $ = id => w.document.getElementById(id); const idle = async () => { await wait(80); for (let i = 0; i < 600 && !$('spinner').hidden; i++) await wait(50); };
  await wait(300); $('scan').click(); await idle();
  return { w, d: site.document, $, idle };
}
const vals = d => ['a', 'b', 'g', 'n'].map(id => d.getElementById(id).value);
(async () => {
  let p = await panel({});
  ok(p.$('generatefill').textContent === 'Generate & Fill all answers' && p.$('fillAllAuto').checked, 'default: the button fills all answers');
  p.$('generatefill').click(); await p.idle();
  console.log('status:', p.$('status').textContent.replace(/\n/g, ' | '), vals(p.d));
  ok(JSON.stringify(vals(p.d)) === JSON.stringify(['Jane', 'AI draft about Linux', 'Male', 'Filipino']), 'default: profile match, AI draft and sensitive answers are all filled in one click');
  ok(!p.d.getElementById('cv').files.length, 'uploads are untouched');

  p = await panel({ sensitiveFill: false });
  p.$('generatefill').click(); await p.idle();
  ok(JSON.stringify(vals(p.d)) === JSON.stringify(['Jane', 'AI draft about Linux', '', '']), 'sensitive setting off: everything except sensitive questions is filled');

  p = await panel({ fillAllAuto: false });
  ok(p.$('generatefill').textContent === 'Generate & Fill verified fields', 'setting off: old label');
  p.$('generatefill').click(); await p.idle();
  ok(JSON.stringify(vals(p.d)) === JSON.stringify(['Jane', '', '', '']), 'setting off: only the exact profile match is filled');
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error('ERR', e); process.exit(2); });
