// v0.5.14 (UKG report, 2026-12-20): the resume went into the site's resume reader, the site rebuilt the form and the upload box was gone,
// so the fill said "Resume attachment no longer visible" and the Submitted row said "Resume: none attached by ApplyPilot".
// The resume name is now kept in that case; a file the site never showed is "(not confirmed)"; a file already on the site is named.
// Also: contact boxes the site filled are checked against the Profile, and a too-long draft for a short box is asked for once more.
const { JSDOM } = require('jsdom'); const fs = require('fs'); const path = require('path');
const dir = require('./ext'); const { page, fn } = require('./lib/page');
const together = require('./lib/cases');
const html = fs.readFileSync(path.join(dir, 'panel.html'), 'utf8').replace(/<script[^>]*><\/script>/g, '');
const wait = ms => new Promise(r => setTimeout(r, ms));
const JD = 'Senior RPA Developer at Acme\nhttps://jobs.example.com/jobs/7\nWe automate things. ' + 'x'.repeat(300);
const UPLOAD = `<div id="up"><label for="rf">Resume</label><input type="file" id="rf" accept=".pdf"><span class="shown"></span></div>`;
// site: 'reader' shows the file, then rebuilds the form without the upload box; 'silent' drops the box at once; 'existing' already has a file.
async function panel({ site: mode, form, answer, profileInfo = 'First name: Jane' }) {
  const FORM = form || `<main><form><label for="a">First name</label><input id="a" required value="Jane">
${mode === 'existing' ? '<div><label for="rf">Resume</label><input type="file" id="rf" accept=".pdf"><span>Old CV.pdf</span><button type="button" aria-label="Remove file">x</button></div>' : UPLOAD}
<button type="submit">Submit application</button></form></main>`;
  const w = new JSDOM(html, { url: 'chrome-extension://x/panel.html', runScripts: 'dangerously', pretendToBeVisual: true }).window;
  w.Element.prototype.scrollIntoView = () => {}; w.confirm = () => true;
  const store = { jd: JD, settings: { endpoint: 'https://openrouter.ai/api/v1/chat/completions', model: 'paid/model', key: 'k', consent: true }, profile: { info: profileInfo, resume: '' }, memory: { facts: {}, knowledge: [] }, resumeAttachment: { name: 'Jane CV.pdf', size: 4, type: 'application/pdf', base64: 'JVBERg==' } };
  const site = page(FORM, 'https://jobs.example.com/apply/7'); const tabObj = { id: 1, url: 'https://jobs.example.com/apply/7', title: 'Apply - Acme' };
  site.DataTransfer = class { constructor() { const list = []; this.files = list; this.items = { add: f => list.push(f) }; } };
  Object.defineProperty(site.HTMLInputElement.prototype, 'files', { get() { return this._files || []; }, set(v) { this._files = v; }, configurable: true });
  site.document.addEventListener('change', e => {
    if (e.target.type !== 'file') return;
    const up = site.document.getElementById('up');
    if (mode === 'reader') { e.target.nextElementSibling.textContent = e.target.files[0]?.name || ''; setTimeout(() => up.replaceWith(Object.assign(site.document.createElement('p'), { textContent: 'Thanks, we read your resume.' })), 600); }
    if (mode === 'silent') setTimeout(() => up.remove(), 0);
  });
  site.document.addEventListener('click', e => { if (e.target.closest('button[type=submit]')) { e.preventDefault(); setTimeout(() => { site.document.body.innerHTML = '<main><h1>Thank you for applying!</h1><p>We have received your application.</p></main>'; }, 300); } });
  site.document.addEventListener('submit', e => e.preventDefault());
  const sent = [];
  w.fetch = async (url, opt = {}) => { const fs2 = JSON.parse(JSON.parse(opt.body).messages[1].content).fields; sent.push(...fs2); return { ok: true, status: 200, json: async () => ({ choices: [{ finish_reason: 'stop', message: { content: JSON.stringify(fs2.map(f => ({ id: f.id, value: answer ? answer(f) : 'x' }))) } }] }) }; };
  w.chrome = { storage: { local: { get: async k => { const r = {}; for (const x of [].concat(k || Object.keys(store))) if (x in store) r[x] = store[x]; return r; }, set: async o => Object.assign(store, JSON.parse(JSON.stringify(o))), remove: async k => { for (const x of [].concat(k)) delete store[x]; }, setAccessLevel: () => {} }, onChanged: { addListener: () => {} } },
    permissions: { contains: async () => true, request: async () => true }, tabs: { query: async () => [{ ...tabObj }], create: async () => {} },
    scripting: { executeScript: async ({ func, args = [] }) => [{ frameId: 0, result: await site.eval('(' + func.toString() + ')')(...args) }] }, runtime: { getManifest: () => ({ version: '9.9.9' }) } };
  w.addEventListener('error', e => console.log('script error:', e.message));
  for (const f of ['memory.js', 'joblinks.js', 'search.js', 'tailor.js', 'panel.js']) { const s = w.document.createElement('script'); s.textContent = fs.readFileSync(path.join(dir, f), 'utf8'); w.document.body.append(s); }
  const $ = id => w.document.getElementById(id); const idle = async () => { await wait(80); for (let i = 0; i < 900 && !$('spinner').hidden; i++) await wait(50); };
  await wait(300);
  const card = re => [...$('fields').children].findIndex(c => re.test(c.querySelector('strong')?.textContent || ''));
  const apply = async (attach = true) => { $('scan').click(); await idle(); if (attach) { const i = card(/^Resume/); if (!$('approve' + i).checked) $('approve' + i).click(); $('fill').click(); await idle(); } $('submitapp').click(); await idle(); if (!$('submitanyway').hidden) { $('submitanyway').click(); await idle(); } };
  const row = () => [...($('submittedList').children[0]?.children || [])].map(c => c.textContent);
  return { w, $, idle, apply, row, card, sent, st: () => $('status').textContent };
}
(async () => {
  const bad = await together([
    async (ok, log) => {
      let p = await panel({ site: 'reader' });
      await p.apply();
      ok(p.row()[2] === 'Resume: Jane CV.pdf', 'the site took the file and then removed the upload box: the resume is recorded: ' + p.row()[2]);
    },
    async (ok, log) => {
      let p = await panel({ site: 'silent' });
      await p.apply();
      ok(p.row()[2] === 'Resume: Jane CV.pdf (not confirmed)', 'the site never showed the file: recorded as not confirmed, not as none: ' + p.row()[2]);
    },
    async (ok, log) => {
      let p = await panel({ site: 'existing' });
      await p.apply(false);
      ok(p.row()[2] === 'Resume: Old CV.pdf (already on the site)', 'a resume already on the site is named: ' + p.row()[2]);
    },
    // Short box: the model is told the limit; a draft still too long is asked for once more.
    async (ok, log) => {
      const SHORT = `<main><form><label for="d">Description</label><input id="d" maxlength="20"><button type="submit">Submit application</button></form></main>`;
      let p = await panel({ form: SHORT, answer: f => (/previous answer was too long/.test(f.lengthLimit || '') ? 'My resume' : 'A resume that is far longer than twenty characters') });
      p.$('scan').click(); await p.idle(); p.$('generate').click(); await p.idle();
      let i = p.card(/^Description/);
      ok(p.sent.some(f => /at most 20 characters/.test(f.lengthLimit || '')), 'the field sent to the model carries the 20-character limit');
      ok(p.$('answer' + i).value === 'My resume', 'the too-long draft was asked for again and the short one is kept: ' + JSON.stringify(p.$('answer' + i).value));
      p = await panel({ form: SHORT, answer: () => 'A resume that is far longer than twenty characters' });
      p.$('scan').click(); await p.idle(); p.$('generate').click(); await p.idle();
      i = p.card(/^Description/);
      const note = p.$('answer' + i).parentElement.querySelector('.note').textContent;
      ok(!p.$('answer' + i).value && /also when asked again/.test(note) && p.sent.filter(f => f.question === 'Description').length === 2, 'still too long after one retry: empty, said so, no third call: ' + note);

      // Contact boxes the site filled, checked against the Profile.
      const w = page('<p></p>');
      w.eval(['const screenKey = (x) => String(x || "").toLowerCase().replace(/\\s+/g, " ").replace(/[\\s?*:.]+$/, "").trim();', fn('profileLines'), fn('contactMismatch'), 'globalThis.cm = contactMismatch;'].join('\n'));
      const f = (question, existingValue, type = 'text') => ({ question, existingValue, type, existing: true, options: [] });
      const withAddr = 'Name: Jane\nAddress: 12 Rizal St, Makati, 1200, Philippines\nPhone: +63 917 555 0101\nEmail: jane@example.com';
      ok(/does not look like an apartment/.test(w.cm(f('Address 2', 'Senior Full-Stack AI Engineer'), 'Name: Jane')?.note || ''), 'Address 2 holding a job title is flagged, also without an address in the Profile');
      ok(/not in your Profile/.test(w.cm(f('Address Line 2', 'Senior Full-Stack AI Engineer'), withAddr)?.note || ''), 'Address 2 not in the Profile address is flagged');
      ok(w.cm(f('Address 2', 'Unit 4B'), 'Name: Jane') === null, 'an Address 2 with a unit number is left alone');
      ok(w.cm(f('City *', 'Makati'), withAddr) === null && w.cm(f('Zip/Postal Code', '1200'), withAddr) === null, 'city and postal code found in the Profile address are left alone');
      ok(w.cm(f('Phone', '0917 555 0101', 'tel'), withAddr) === null, 'the same phone number written another way is left alone');
      const em = w.cm(f('Email', 'old@example.com', 'email'), withAddr);
      ok(em?.value === 'jane@example.com' && /your Profile says "jane@example.com"/.test(em.note), 'a different email offers the Profile email: ' + JSON.stringify(em));
      ok(w.cm(f('Why us?', 'Because'), withAddr) === null && w.cm({ ...f('City', 'Makati'), existing: false }, withAddr) === null, 'other questions and empty boxes are not checked');
    },
  ]);
  console.log(bad ? bad + ' failed' : 'all passed'); process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
