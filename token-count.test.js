// v0.5.2: the AI use of one application (answered requests, tokens the provider reported) is counted and put in the problem report,
// and starts again at zero for the next job. Since v0.5.8 it is not shown to the user any more.
const { JSDOM } = require('jsdom'); const fs = require('fs'); const path = require('path');
const dir = require('./ext'); const { page } = require('./lib/page');
let bad = 0; const ok = (c, n) => { console.log(c ? 'PASS' : 'FAIL', n); if (!c) bad++; };
const html = fs.readFileSync(path.join(dir, 'panel.html'), 'utf8').replace(/<script[^>]*><\/script>/g, '');
const wait = ms => new Promise(r => setTimeout(r, ms));
const box = (n, on) => `<div class="checkbox__wrapper"><input type="checkbox" id="q_${n}" name="q_${n}" aria-invalid="${on ? 'false' : 'true'}"${on ? ' checked' : ''}><label for="q_${n}">${n}</label></div>`;
const FORM = (ticked, extra = '') => `<main><form><label for="a">First name</label><input id="a" required value="Jane">
<fieldset class="checkbox"><legend>Which kinds of projects are you most excited about working on?*</legend>${['Server', 'Desktop', 'Cloud', 'Embedded', 'Identity'].map(n => box(n, ticked.includes(n))).join('')}</fieldset>${extra}
<button type="submit">Submit application</button></form></main>`;
async function panel({ form, delay = 300, usage = { prompt_tokens: 5200, completion_tokens: 310 } }) {
  const w = new JSDOM(html, { url: 'chrome-extension://x/panel.html', runScripts: 'dangerously', pretendToBeVisual: true }).window;
  w.Element.prototype.scrollIntoView = () => {}; w.confirm = () => true;
  const store = { jd: 'Engineer at Acme\nhttps://jobs.example.com/jobs/42\n' + 'x'.repeat(300), settings: { endpoint: 'https://openrouter.ai/api/v1/chat/completions', model: 'paid/model', key: 'k', consent: true }, profile: { info: 'First name: Jane', resume: '' }, memory: { facts: {}, knowledge: [] } };
  const site = page(form, 'https://jobs.example.com/apply/42'); const tabObj = { id: 1, url: 'https://jobs.example.com/apply/42', title: 'Apply - Acme' };
  const seen = { clicks: 0, requests: 0 };
  site.document.addEventListener('click', e => { if (e.target.closest('button[type=submit]')) { e.preventDefault(); seen.clicks++; if (delay) setTimeout(() => { site.document.body.innerHTML = '<main><h1>Thank you for applying.</h1><p>The Team</p></main>'; }, delay); } });
  site.document.addEventListener('submit', e => e.preventDefault());
  w.fetch = async () => { seen.requests++; return { ok: true, status: 200, json: async () => ({ choices: [{ finish_reason: 'stop', message: { content: '[]' } }], ...(usage ? { usage } : {}) }) }; };
  w.chrome = { storage: { local: { get: async k => { const r = {}; for (const x of [].concat(k || Object.keys(store))) if (x in store) r[x] = store[x]; return r; }, set: async o => Object.assign(store, JSON.parse(JSON.stringify(o))), remove: async k => { for (const x of [].concat(k)) delete store[x]; }, setAccessLevel: () => {} }, onChanged: { addListener: () => {} } },
    permissions: { contains: async () => true, request: async () => true }, tabs: { query: async () => [{ ...tabObj }], create: async () => {} },
    scripting: { executeScript: async ({ func, args = [] }) => [{ frameId: 0, result: await site.eval('(' + func.toString() + ')')(...args) }] }, runtime: { getManifest: () => ({ version: '9.9.9' }) } };
  w.addEventListener('error', e => console.log('script error:', e.message));
  for (const f of ['memory.js', 'joblinks.js', 'search.js', 'tailor.js', 'panel.js']) { const s = w.document.createElement('script'); s.textContent = fs.readFileSync(path.join(dir, f), 'utf8'); w.document.body.append(s); }
  const $ = id => w.document.getElementById(id); const idle = async () => { await wait(80); for (let i = 0; i < 1200 && !$('spinner').hidden; i++) await wait(50); };
  await wait(300); $('scan').click(); await idle();
  return { $, idle, seen, store, w, site, st: () => $('status').textContent };
}
const Q = '<label for="w">Why do you want to work at Acme?</label><textarea id="w" required></textarea>';
(async () => {
  // v0.5.8: the AI use is no longer shown to the user (panel line, submit message, submitted list); it is still counted for the problem report.
  let p = await panel({ form: FORM(['Server'], Q) });
  ok(!p.$('tokenUse'), 'the panel has no AI-use line');
  p.$('generate').click(); await p.idle();
  const n = p.seen.requests;
  { const t = [...p.w.document.querySelectorAll('header,section')].map(x => x.textContent).join(' '), m = t.match(/.{0,80}(AI use|tokens in).{0,80}/); ok(n >= 1 && !m, 'nothing about AI use is shown after ' + n + ' request(s)' + (m ? ': ' + m[0] : '')); }
  ok(p.store.appTokens?.requests === n && p.store.appTokens.in === 5200 * n && p.store.appTokens.out === 310 * n, 'the count is still kept for the problem report');
  ok(/aiUse: \{ \.\.\.appTokens \}/.test(fs.readFileSync(path.join(dir, 'panel.js'), 'utf8')), 'the problem report still carries it');
  p.site.document.getElementById('w').value = 'Because.';
  p.$('submitapp').click(); await p.idle(); if (!p.$('submitanyway').hidden) { p.$('submitanyway').click(); await p.idle(); }
  console.log(p.st().split('\n').slice(-1)[0]);
  ok(/^Submitted successfully/.test(p.st()) && !/AI use/.test(p.st()), 'the submit message has no AI-use line');
  ok(p.store.submitted?.length === 1 && !('tokens' in p.store.submitted[0]) && !/AI use/.test(p.$('submittedList').textContent), 'the submitted application and its list have none either');
  ok(!p.store.appTokens, 'the count starts again for the next job');
  // provider that reports no tokens
  p = await panel({ form: FORM(['Server'], Q), usage: null });
  p.$('generate').click(); await p.idle();
  ok(p.store.appTokens?.unknown >= 1 && p.store.appTokens.in === 0, 'no token count from the provider is recorded as unknown, not guessed');
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error('ERR', e); process.exit(2); });
