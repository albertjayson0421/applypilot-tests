// v0.4.124: Lever (report 2026-12-18). The site showed "Application submitted!" later than ApplyPilot's wait after the click
// (a captcha or a slow server), so the application was not recorded and pressing Submit again said "Scan form first".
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
  return { $, idle, seen, store, site, st: () => $('status').textContent };
}
const sure = p => (p.store.submitted || []).filter(x => !x.unconfirmed), unsure = p => (p.store.submitted || []).filter(x => x.unconfirmed);
const THANKS = '<main><h3>Application submitted!</h3><a href="/">Return to the main page</a></main>';
(async () => {
  // 1. The confirmation comes 22 seconds after the click: the watch finds it and records the application
  const bad = await together([
    async (ok, log) => {
      let p = await panel({ form: FORM(['Server']), delay: 0 });
      setTimeout(() => (p.site.document.body.innerHTML = THANKS), 22000 + 400);
      p.$('submitapp').click(); await p.idle();
      ok(/Check the website for the confirmation message\.\nThis tab is watched for 3 more minutes/.test(p.st()) && !sure(p).length, 'not confirmed in time: said so, and that the tab is watched');
      ok(unsure(p).length === 1 && unsure(p)[0].url === 'https://jobs.example.com/jobs/42' && unsure(p)[0].title === 'Engineer at Acme', 'v0.5.12: the unconfirmed click is kept with its job URL and title');
      ok(/\nJob title: Engineer at Acme\nJob description URL: https:\/\/jobs\.example\.com\/jobs\/42\nResume: .+\nKept under Submitted applications as not confirmed\.$/.test(p.st()), 'v0.5.12: the status names job title, job description URL and resume');
      ok(/Not confirmed by the website \(Submit clicked /.test(p.$('submittedList').textContent) && !p.$('submittedPanel').hidden, 'v0.5.12: the list row says it is not confirmed');
      await wait(9000);
      log('1:', p.st().split('\n')[0]);
      ok(/^Submitted successfully: the website shows "Application submitted!/.test(p.st()) && p.store.submitted?.length === 1 && sure(p).length === 1 && !p.store.jd, 'late confirmation is found: recorded and cleared, the unconfirmed row is replaced');
      await wait(4500);
      ok(p.store.submitted.length === 1, 'recorded once');
    },
    // 2. Submit pressed again after the site confirmed: recorded at once, not "Scan form first"
    async (ok, log) => {
      let p = await panel({ form: FORM(['Server']), delay: 0 });
      p.$('submitapp').click(); await p.idle();
      p.site.document.body.innerHTML = THANKS;
      p.$('submitapp').click(); await p.idle();
      ok(/^Submitted successfully/.test(p.st()) && p.store.submitted?.length === 1 && p.seen.clicks === 1, 'Submit again on the confirmation page records the application, nothing is clicked twice');
    },
    // 3. Another action ends the watch: a later confirmation wording is not taken for this application
    async (ok, log) => {
      let p = await panel({ form: FORM(['Server']), delay: 0 });
      p.$('submitapp').click(); await p.idle();
      p.$('scan').click(); await p.idle();
      p.site.document.body.innerHTML = THANKS;
      await wait(5000);
      ok(!sure(p).length && !/^Submitted successfully/.test(p.st()), 'after a new scan the watch has ended');
    },
  ]);
  console.log(bad ? bad + ' failed' : 'all passed'); process.exit(bad ? 1 : 0);
})().catch(e => { console.error('ERR', e); process.exit(2); });
