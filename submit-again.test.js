// v0.5.12: Teamtailor (report 2026-12-20). Submit pressed again while the form is gone and the site has not confirmed yet
// ended the watch with "Scan form first", so the confirmation that came afterwards was not recorded.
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
  // 5. v0.5.12 Teamtailor (report 2026-12-20): the form is gone, the site is still checking the browser, Submit is pressed again
  const bad = await together([
    async (ok, log) => {
      let p = await panel({ form: FORM(['Server']), delay: 0 });
      p.$('submitapp').click(); await p.idle();
      p.site.document.body.innerHTML = '<main><p>Checking your browser</p></main>';
      p.$('submitapp').click(); await p.idle();
      log('5:', p.st().split('\n')[0]);
      ok(/^The form is no longer on the page and the website has not shown a confirmation yet\. Nothing was clicked again\.\nThis tab is still watched for \d more minute/.test(p.st()) && p.seen.clicks === 1, 'Submit again while the site is still working: watch goes on, nothing clicked twice');
      p.site.document.body.innerHTML = '<main><h1>Thanks for applying</h1><p>We have received your application and we will be reviewing it shortly.</p></main>';
      await wait(5000);
      ok(/^Submitted successfully: the website shows "Thanks for applying/.test(p.st()) && sure(p).length === 1 && !unsure(p).length, 'the Teamtailor confirmation that comes afterwards is recorded');
    },
    // 4. The form stays and nothing confirms: never claimed
    async (ok, log) => {
      let p = await panel({ form: FORM(['Server']), delay: 0 });
      p.$('submitapp').click(); await p.idle(); await wait(5000);
      ok(!sure(p).length && unsure(p).length === 1 && /Check the website/.test(p.st()), 'no confirmation: nothing is claimed, one unconfirmed row');
    },
    // The form stays and nothing confirms, twice: one unconfirmed row, not two
    async (ok, log) => {
      let p = await panel({ form: FORM(['Server']), delay: 0 });
      p.$('submitapp').click(); await p.idle();
      p.$('submitapp').click(); await p.idle(); await wait(300);
      ok(unsure(p).length === 1 && !sure(p).length && p.seen.clicks === 2, 'submitting the same form again keeps one unconfirmed row');
    },
  ]);
  console.log(bad ? bad + ' failed' : 'all passed'); process.exit(bad ? 1 : 0);
})().catch(e => { console.error('ERR', e); process.exit(2); });
