// v0.4.70: (1) a site that only rewrites its URL (Workable adds ?autofill after a resume import) no longer blocks Fill with "Rescan current page";
// (2) after a submit that the website itself confirms, the job data in the panel is cleared automatically.
const { JSDOM } = require('jsdom'); const fs = require('fs'); const path = require('path');
const dir = require('./ext'); const { page } = require('./lib/page');
const together = require('./lib/cases');
const html = fs.readFileSync(path.join(dir, 'panel.html'), 'utf8').replace(/<script[^>]*><\/script>/g, '');
const wait = ms => new Promise(r => setTimeout(r, ms));
const FORM = extra => `<main>${extra || ''}<form><label for="a">City</label><input id="a" required>
<fieldset><legend>Have you managed AWS infrastructure?</legend><label><input type="radio" name="q" value="1">YES</label><label><input type="radio" name="q" value="0">NO</label></fieldset>
<button type="submit">Submit application</button></form></main>`;
async function panel(FORMHTML, onSubmit) {
  const w = new JSDOM(html, { url: 'chrome-extension://x/panel.html', runScripts: 'dangerously', pretendToBeVisual: true }).window;
  w.Element.prototype.scrollIntoView = () => {}; w.confirm = () => true;
  const store = { jd: 'Some JD', settings: { endpoint: 'https://openrouter.ai/api/v1/chat/completions', model: 'paid/model', key: 'k', consent: true }, profile: { info: 'City: Porac', resume: '' }, memory: { facts: {}, knowledge: [] } };
  const site = page(FORMHTML, 'https://jobs.example.com/apply/42'); const tabObj = { id: 1, url: 'https://jobs.example.com/apply/42' };
  let clicks = 0; site.document.addEventListener('click', e => { if (e.target.closest('button[type=submit]')) { clicks++; e.preventDefault(); onSubmit && onSubmit(site); } });
  site.document.addEventListener('submit', e => e.preventDefault());
  w.fetch = async (url, opt) => { const fs2 = JSON.parse(JSON.parse(opt.body).messages[1].content).fields; return { ok: true, status: 200, json: async () => ({ choices: [{ finish_reason: 'stop', message: { content: JSON.stringify(fs2.map(f => ({ id: f.id, value: f.options?.length ? 'YES' : 'x' }))) } }] }) }; };
  w.chrome = { storage: { local: { get: async k => { const r = {}; for (const x of [].concat(k || Object.keys(store))) if (x in store) r[x] = store[x]; return r; }, set: async o => Object.assign(store, o), remove: async k => { for (const x of [].concat(k)) delete store[x]; }, setAccessLevel: () => {} }, onChanged: { addListener: () => {} } },
    permissions: { contains: async () => true, request: async () => true }, tabs: { query: async () => [{ ...tabObj }], create: async () => {} },
    scripting: { executeScript: async ({ func, args = [] }) => [{ frameId: 0, result: await site.eval('(' + func.toString() + ')')(...args) }] }, runtime: { getManifest: () => ({ version: '9.9.9' }) } };
  w.addEventListener('error', e => console.log('script error:', e.message));
  for (const f of ['memory.js', 'joblinks.js', 'search.js', 'panel.js']) { const s = w.document.createElement('script'); s.textContent = fs.readFileSync(path.join(dir, f), 'utf8'); w.document.body.append(s); }
  const $ = id => w.document.getElementById(id); const idle = async () => { await wait(80); for (let i = 0; i < 600 && !$('spinner').hidden; i++) await wait(50); };
  await wait(300);
  const move = u => { site.history.pushState({}, '', u); tabObj.url = site.location.href; };
  return { w, site, d: site.document, $, idle, move, store, clicks: () => clicks, st: () => $('status').textContent };
}
(async () => {
  const bad = await together([
    async (ok, log) => {
      let p = await panel(FORM());
      p.$('jd').value = 'Some JD'; p.$('scan').click(); await p.idle(); p.$('generate').click(); await p.idle();
      const ci = [...p.$('fields').children].findIndex(c => c.querySelector('strong').textContent.startsWith('City'));
      p.$('approve' + ci).click(); p.$('fill').click(); await p.idle();
      ok(p.d.getElementById('a').value === 'Porac' && !p.d.querySelector('input[name=q]:checked'), 'first fill: one field filled, radio still blank');
      p.move('/apply/42?autofill'); // the site rewrites its URL after the first fill, as Workable does after a resume import
      p.$('approveall').click(); await p.idle(); p.$('fill').click(); await p.idle();
      log('status:', p.st().replace(/\n/g, ' | '));
      ok(!/Rescan current page/.test(p.st()), 'URL rewritten by the site (?autofill): Fill is not blocked');
      ok(p.d.getElementById('a').value === 'Porac' && p.d.querySelector('input[name=q][value="1"]').checked, 'blank text field and blank radio group are filled after the URL change');
      p.move('/apply/42?autofill#x'); p.$('scan').click(); await p.idle();
      ok(/2 fields detected/.test(p.st()) && [...p.$('fields').querySelectorAll('.field')].length === 2, 'rescan after a URL rewrite still works');
    },
    async (ok, log) => {
      let p = await panel(FORM()); p.$('scan').click(); await p.idle(); p.$('generate').click(); await p.idle(); p.$('approveall').click(); await p.idle();
      p.d.body.innerHTML = '<main><form><label for="z">Other job</label><input id="z"></form></main>'; p.move('/apply/99');
      p.$('fill').click(); await p.idle();
      ok(/Rescan current page/.test(p.st()) && !p.d.getElementById('z').value, 'a really different page still asks for a rescan and fills nothing');
    },
    async (ok, log) => {
      let p = await panel(FORM(), site => setTimeout(() => { site.document.body.innerHTML = '<main><h1>Thank you for applying!</h1><p>We have received your application.</p></main>'; }, 300));
      p.$('jd').value = 'Some JD'; p.$('scan').click(); await p.idle(); p.$('generatefill').click(); await p.idle();
      p.$('submitapp').click(); await p.idle();
      log('status:', p.st().replace(/\n/g, ' | '));
      ok(p.clicks() === 1 && /^Submitted successfully/.test(p.st()) && /Thank you for applying/.test(p.st()), 'confirmed submit is reported with the website message');
      ok(!p.$('fields').children.length && p.$('jd').value === '' && !('jd' in p.store) && p.$('detected').textContent === '0', 'after a confirmed submit the JD, cards and answers are cleared');
      ok(p.store.profile.info === 'City: Porac' && p.store.settings.key === 'k', 'profile and settings are kept');
    },
    async (ok, log) => {
      let p = await panel(FORM(), site => setTimeout(() => { site.document.querySelector('form').insertAdjacentHTML('afterbegin', '<div role="alert">Please complete the captcha</div>'); }, 300));
      p.$('jd').value = 'Some JD'; p.$('scan').click(); await p.idle(); p.$('generatefill').click(); await p.idle(); p.$('submitapp').click(); await p.idle();
      ok(p.clicks() === 1 && !/Submitted successfully/.test(p.st()) && p.$('fields').children.length === 2 && p.$('jd').value === 'Some JD', 'site error after the click: nothing is cleared (' + p.st().slice(0, 90) + ')');
    },
    async (ok, log) => {
      let p = await panel(FORM('<p>Thank you for applying to Acme. Fill in the form below.</p>'), site => setTimeout(() => { site.document.querySelector('form').remove(); }, 300));
      p.$('jd').value = 'Some JD'; p.$('scan').click(); await p.idle(); p.$('generatefill').click(); await p.idle(); p.$('submitapp').click(); await p.idle();
      ok(p.clicks() === 1 && !/Submitted successfully/.test(p.st()) && p.$('fields').children.length === 2, 'confirmation wording that was already on the page before the click does not count: nothing is cleared');
    },
    // v0.4.73 (Workable): an old notice is on the page before the click and the confirmation arrives several seconds later.
    async (ok, log) => {
      let p = await panel(FORM('<section role="alert">Autofill completed! Please review the information we have filled in below.</section>'), site => setTimeout(() => { site.document.body.innerHTML = '<main><h3>Thank you!</h3><div role="status"><h3>Your application has been submitted successfully.</h3></div></main>'; }, 6000));
      p.$('jd').value = 'Some JD'; p.$('scan').click(); await p.idle(); p.$('generatefill').click(); await p.idle(); p.$('submitapp').click(); await p.idle();
      log('status:', p.st().replace(/\n/g, ' | '));
      ok(/^Submitted successfully/.test(p.st()) && !/Autofill completed/.test(p.st()) && !p.$('fields').children.length, 'slow confirmation with an old notice on the page: success is detected and data cleared');
    },
    // v0.4.112 (Workable, Hunt St): the form itself says "Thank you for your interest in applying"; the real confirmation uses other words.
    async (ok, log) => {
      let p = await panel(FORM('<p>Thank you for your interest in applying. Fill in the form below.</p>'), site => setTimeout(() => { site.document.body.innerHTML = '<main><h3>Thank you!</h3><div role="status"><h3>Your application has been submitted successfully.</h3></div></main>'; }, 1500));
      p.$('jd').value = 'Some JD'; p.$('scan').click(); await p.idle(); p.$('generatefill').click(); await p.idle(); p.$('submitapp').click(); await p.idle();
      log('status:', p.st().replace(/\n/g, ' | '));
      ok(/^Submitted successfully: the website shows "Your application has been submitted successfully/.test(p.st()) && !p.$('fields').children.length && (p.store.submitted || []).length === 1, 'thank-you wording on the form itself does not hide the real confirmation; the application is recorded');
    },
  ]);
  console.log(bad ? bad + ' failed' : 'all passed'); process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
