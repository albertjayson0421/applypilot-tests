// v0.4.110: after a confirmed submission the panel shows and keeps the job description URL, resume name and job title.
const { JSDOM } = require('jsdom'); const fs = require('fs'); const path = require('path');
const dir = require('./ext'); const { page } = require('./lib/page');
const together = require('./lib/cases');
const html = fs.readFileSync(path.join(dir, 'panel.html'), 'utf8').replace(/<script[^>]*><\/script>/g, '');
const wait = ms => new Promise(r => setTimeout(r, ms));
const JD = 'Senior Software Engineer at Acme\nhttps://jobs.example.com/jobs/42\nWe build things. ' + 'x'.repeat(300);
const FORM = `<main><form><label for="a">First name</label><input id="a" required value="Jane">
<div><label for="rf">Resume</label><input type="file" id="rf" accept=".pdf"><span class="shown"></span></div>
<button type="submit">Submit application</button></form></main>`;
async function panel({ jd = JD, extra = {}, confirmed = true } = {}) {
  const w = new JSDOM(html, { url: 'chrome-extension://x/panel.html', runScripts: 'dangerously', pretendToBeVisual: true }).window;
  w.Element.prototype.scrollIntoView = () => {}; w.confirm = () => true;
  const store = { jd, settings: { endpoint: 'https://openrouter.ai/api/v1/chat/completions', model: 'paid/model', key: 'k', consent: true }, profile: { info: 'First name: Jane', resume: '' }, memory: { facts: {}, knowledge: [] }, resumeAttachment: { name: 'Jane CV.pdf', size: 4, type: 'application/pdf', base64: 'JVBERg==' }, ...extra };
  const site = page(FORM, 'https://jobs.example.com/apply/42'); const tabObj = { id: 1, url: 'https://jobs.example.com/apply/42', title: 'Apply - Acme' };
  site.DataTransfer = class { constructor() { const list = []; this.files = list; this.items = { add: f => list.push(f) }; } };
  Object.defineProperty(site.HTMLInputElement.prototype, 'files', { get() { return this._files || []; }, set(v) { this._files = v; }, configurable: true });
  site.document.addEventListener('change', e => { if (e.target.type === 'file') e.target.nextElementSibling.textContent = e.target.files[0]?.name || ''; });
  site.document.addEventListener('click', e => { if (e.target.closest('button[type=submit]')) { e.preventDefault(); if (confirmed) setTimeout(() => { site.document.body.innerHTML = '<main><h1>Thank you for applying!</h1><p>We have received your application.</p></main>'; }, 300); } });
  site.document.addEventListener('submit', e => e.preventDefault());
  w.fetch = async (url, opt = {}) => { const fs2 = JSON.parse(JSON.parse(opt.body).messages[1].content).fields; return { ok: true, status: 200, json: async () => ({ choices: [{ finish_reason: 'stop', message: { content: JSON.stringify(fs2.map(f => ({ id: f.id, value: 'x' }))) } }] }) }; };
  w.chrome = { storage: { local: { get: async k => { const r = {}; for (const x of [].concat(k || Object.keys(store))) if (x in store) r[x] = store[x]; return r; }, set: async o => Object.assign(store, JSON.parse(JSON.stringify(o))), remove: async k => { for (const x of [].concat(k)) delete store[x]; }, setAccessLevel: () => {} }, onChanged: { addListener: () => {} } },
    permissions: { contains: async () => true, request: async () => true }, tabs: { query: async () => [{ ...tabObj }], create: async () => {} },
    scripting: { executeScript: async ({ func, args = [] }) => [{ frameId: 0, result: await site.eval('(' + func.toString() + ')')(...args) }] }, runtime: { getManifest: () => ({ version: '9.9.9' }) } };
  w.addEventListener('error', e => console.log('script error:', e.message));
  for (const f of ['memory.js', 'joblinks.js', 'search.js', 'tailor.js', 'panel.js']) { const s = w.document.createElement('script'); s.textContent = fs.readFileSync(path.join(dir, f), 'utf8'); w.document.body.append(s); }
  const $ = id => w.document.getElementById(id); const idle = async () => { await wait(80); for (let i = 0; i < 600 && !$('spinner').hidden; i++) await wait(50); };
  await wait(300);
  const apply = async (attach = true) => { $('scan').click(); await idle(); if (attach) { const i = [...$('fields').children].findIndex(c => /^Resume/.test(c.querySelector('strong').textContent)); if (!$('approve' + i).checked) $('approve' + i).click(); $('fill').click(); await idle(); } $('submitapp').click(); await idle(); };
  const items = () => [...$('submittedList').children].map(d => [...d.children].map(c => c.textContent));
  return { w, $, idle, apply, items, store, st: () => $('status').textContent };
}
(async () => {
  const bad = await together([
    async (ok, log) => {
      let p = await panel();
      ok(p.$('submittedPanel').hidden, 'no list before the first submission');
      await p.apply();
      log('status:', p.st().replace(/\n/g, ' | '));
      ok(/^Submitted successfully/.test(p.st()) && /\nJob title: Senior Software Engineer at Acme\nJob description URL: https:\/\/jobs\.example\.com\/jobs\/42\nResume: Jane CV\.pdf$/.test(p.st()), 'status shows job title, job description URL and resume name');
      const it = p.items();
      ok(!p.$('submittedPanel').hidden && it.length === 1 && it[0][0] === 'Senior Software Engineer at Acme' && it[0][1] === 'https://jobs.example.com/jobs/42' && it[0][2] === 'Resume: Jane CV.pdf' && /^Submitted: /.test(it[0][3]), 'the list shows the application: ' + JSON.stringify(it));
      // v0.4.111: Copy puts the three values on the clipboard, tab-separated.
      const copied = []; Object.defineProperty(p.w.navigator, 'clipboard', { value: { writeText: async t => { copied.push(t); } }, configurable: true });
      p.$('submittedList').querySelector('button').click(); await wait(50);
      ok(copied[0] === 'https://jobs.example.com/jobs/42\tJane CV.pdf\tSenior Software Engineer at Acme' && /^Copied: job URL/.test(p.st()), 'Copy gives job URL, resume name, job title: ' + JSON.stringify(copied[0]));
      const link = p.$('submittedList').querySelector('a');
      ok(link && link.href === 'https://jobs.example.com/jobs/42' && link.target === '_blank', 'the URL is a link that opens in a new tab');
      ok(p.store.submitted.length === 1 && p.store.submitted[0].resume === 'Jane CV.pdf' && !p.store.jd, 'the record is stored; the job description is cleared as before');

      // Kept after the panel is reopened; a new one goes on top. Pasted job description: form address and page title.
      p = await panel({ jd: 'Pasted job text without an address. ' + 'y'.repeat(250), extra: { submitted: p.store.submitted } });
      ok(p.items().length === 1 && !p.$('submittedPanel').hidden, 'the list is still there after reopening the panel');
      await p.apply(false);
      const two = p.items();
      ok(two.length === 2 && two[0][0] === 'Apply - Acme' && two[0][1] === 'https://jobs.example.com/apply/42' && two[1][0] === 'Senior Software Engineer at Acme', 'newest first; pasted job description uses the form address and page title: ' + JSON.stringify(two[0]));
      ok(two[0][2] === 'Resume: none attached by ApplyPilot', 'a resume the panel did not attach is not claimed: ' + two[0][2]);
      const all = []; Object.defineProperty(p.w.navigator, 'clipboard', { value: { writeText: async t => { all.push(t); } }, configurable: true });
      p.$('submittedCopyAll').click(); await wait(50);
      ok(all[0] && all[0].split('\n').length === 2 && all[0].split('\n')[0] === 'https://jobs.example.com/apply/42\t\tApply - Acme' && /^Copied 2 rows/.test(p.st()), 'Copy all rows gives one line per application: ' + JSON.stringify(all[0]));
      p.$('submittedClear').click(); await p.idle();
      ok(!p.items().length && p.$('submittedPanel').hidden && !p.store.submitted.length, 'Clear this list empties it');
    },
    // A click that the website does not confirm adds nothing.
    async (ok, log) => {
      let p = await panel({ confirmed: false });
      await p.apply();
      ok(!/^Submitted successfully/.test(p.st()) && p.items().length === 1 && /Not confirmed by the website/.test(p.items()[0].textContent ?? String(p.items()[0])) && (p.store.submitted || []).length === 1 && p.store.submitted[0].unconfirmed === true, 'unconfirmed submit: kept as not confirmed, never as submitted (v0.5.12): ' + p.st().slice(0, 80));
    },
  ]);
  console.log(bad ? bad + ' failed' : 'all passed'); process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
