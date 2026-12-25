// v0.4.122: Greenhouse (report 2026-12-18). A question with tick boxes where some are ticked: the unticked boxes were counted as
// "fields empty or invalid" and blocked Submit. After Submit anyway, those same boxes cut the wait short, so the site's
// "Thank you for applying" page (shown a few seconds later) was missed and "Submission not confirmed" was reported.
const { JSDOM } = require('jsdom'); const fs = require('fs'); const path = require('path');
const dir = require('./ext'); const { page } = require('./lib/page');
const together = require('./lib/cases');
const html = fs.readFileSync(path.join(dir, 'panel.html'), 'utf8').replace(/<script[^>]*><\/script>/g, '');
const wait = ms => new Promise(r => setTimeout(r, ms));
const box = (n, on) => `<div class="checkbox__wrapper"><input type="checkbox" id="q_${n}" name="q_${n}" aria-invalid="${on ? 'false' : 'true'}"${on ? ' checked' : ''}><label for="q_${n}">${n}</label></div>`;
const FORM = (ticked, extra = '') => `<main><form><label for="a">First name</label><input id="a" required value="Jane">
<fieldset class="checkbox"><legend>Which kinds of projects are you most excited about working on?*</legend>${['Server', 'Desktop', 'Cloud', 'Embedded', 'Identity'].map(n => box(n, ticked.includes(n))).join('')}</fieldset>${extra}
<button type="submit">Submit application</button></form></main>`;
async function panel({ form, delay = 300 }) {
  const w = new JSDOM(html, { url: 'chrome-extension://x/panel.html', runScripts: 'dangerously', pretendToBeVisual: true }).window;
  w.Element.prototype.scrollIntoView = () => {}; w.confirm = () => true;
  const store = { jd: 'Engineer at Acme\nhttps://jobs.example.com/jobs/42\n' + 'x'.repeat(300), settings: { endpoint: 'https://openrouter.ai/api/v1/chat/completions', model: 'paid/model', key: 'k', consent: true }, profile: { info: 'First name: Jane', resume: '' }, memory: { facts: {}, knowledge: [] } };
  const site = page(form, 'https://jobs.example.com/apply/42'); const tabObj = { id: 1, url: 'https://jobs.example.com/apply/42', title: 'Apply - Acme' };
  const seen = { clicks: 0 };
  site.document.addEventListener('click', e => { if (e.target.closest('button[type=submit]')) { e.preventDefault(); seen.clicks++; if (delay) setTimeout(() => { site.document.body.innerHTML = '<main><h1>Thank you for applying.</h1><p>The Team</p></main>'; }, delay); } });
  site.document.addEventListener('submit', e => e.preventDefault());
  w.fetch = async () => ({ ok: true, status: 200, json: async () => ({ choices: [{ finish_reason: 'stop', message: { content: '[]' } }] }) });
  w.chrome = { storage: { local: { get: async k => { const r = {}; for (const x of [].concat(k || Object.keys(store))) if (x in store) r[x] = store[x]; return r; }, set: async o => Object.assign(store, JSON.parse(JSON.stringify(o))), remove: async k => { for (const x of [].concat(k)) delete store[x]; }, setAccessLevel: () => {} }, onChanged: { addListener: () => {} } },
    permissions: { contains: async () => true, request: async () => true }, tabs: { query: async () => [{ ...tabObj }], create: async () => {} },
    scripting: { executeScript: async ({ func, args = [] }) => [{ frameId: 0, result: await site.eval('(' + func.toString() + ')')(...args) }] }, runtime: { getManifest: () => ({ version: '9.9.9' }) } };
  w.addEventListener('error', e => console.log('script error:', e.message));
  for (const f of ['memory.js', 'joblinks.js', 'search.js', 'tailor.js', 'panel.js']) { const s = w.document.createElement('script'); s.textContent = fs.readFileSync(path.join(dir, f), 'utf8'); w.document.body.append(s); }
  const $ = id => w.document.getElementById(id); const idle = async () => { await wait(80); for (let i = 0; i < 1200 && !$('spinner').hidden; i++) await wait(50); };
  await wait(300); $('scan').click(); await idle();
  return { $, idle, seen, store, st: () => $('status').textContent };
}
(async () => {
  // 1. Some boxes ticked: the question is answered, Submit is not blocked
  const bad = await together([
    async (ok, log) => {
      let p = await panel({ form: FORM(['Server', 'Cloud']) });
      p.$('submitapp').click(); await p.idle();
      log('1:', p.st().split('\n')[0]);
      ok(p.seen.clicks === 1 && /^Submitted successfully/.test(p.st()), 'a tick-box question with some boxes ticked does not block Submit');
    },
    // 2. No box ticked: still reported
    async (ok, log) => {
      let p = await panel({ form: FORM([]) });
      p.$('submitapp').click(); await p.idle();
      ok(p.seen.clicks === 0 && /Submit blocked/.test(p.st()) && /5 fields on the website empty or invalid: Server; Desktop/.test(p.st()), 'a tick-box question with no box ticked still blocks: ' + p.st().split('\n')[1]);
    },
    // 3. A single required consent box is not part of an answered group
    async (ok, log) => {
      let p = await panel({ form: FORM(['Server'], '<div><input type="checkbox" id="c" aria-invalid="true"><label for="c">I agree to the privacy policy</label></div>') });
      p.$('submitapp').click(); await p.idle();
      ok(p.seen.clicks === 0 && /1 field on the website empty or invalid: I agree to the privacy policy/.test(p.st()), 'a lone unticked consent box still blocks: ' + p.st().split('\n')[1]);
    },
    // 4. Submit anyway with a field the site still marks, and the site needs 7 seconds to show its confirmation page
    async (ok, log) => {
      let p = await panel({ form: FORM(['Server'], '<div><input type="checkbox" id="c" aria-invalid="true"><label for="c">Send me job alerts</label></div>'), delay: 7000 });
      p.$('submitapp').click(); await p.idle(); p.$('submitanyway').click(); await p.idle();
      log('4:', p.st().split('\n')[0]);
      ok(p.seen.clicks === 1 && /^Submitted successfully: the website shows "Thank you for applying/.test(p.st()) && p.store.submitted?.length === 1, 'the confirmation page that comes 7 seconds after the click is found and the application is recorded');
    },
    // 5. The site never confirms and keeps the form: reported after the full wait, with the count read at the end
    async (ok, log) => {
      let p = await panel({ form: FORM(['Server'], '<div><input type="checkbox" id="c" aria-invalid="true"><label for="c">Send me job alerts</label></div>'), delay: 0 });
      p.$('submitapp').click(); await p.idle(); const t = Date.now(); p.$('submitanyway').click(); await p.idle();
      ok(/still shows the form with 1 field\(s\) to fix\. Submission not confirmed/.test(p.st()) && Date.now() - t > 12000 && !(p.store.submitted || []).some(x => !x.unconfirmed) && (p.store.submitted || []).filter(x => x.unconfirmed).length === 1, 'no confirmation: not claimed as submitted, kept as not confirmed (v0.5.12), reported after the full wait (' + ((Date.now() - t) / 1000).toFixed(0) + 's)');
    },
  ]);
  console.log(bad ? bad + ' failed' : 'all passed'); process.exit(bad ? 1 : 0);
})().catch(e => { console.error('ERR', e); process.exit(2); });
