// v0.4.113: a resume upload that already holds a file from the site (the job board's own saved resume) is still offered for
// tailoring. Only a file the user confirmed for this job replaces it; the saved profile file never does, and without
// confirmation the file on the site is kept. The site's autofill import is not run again.
const { JSDOM } = require('jsdom'); const fs = require('fs'); const path = require('path');
const dir = require('./ext'); const { page } = require('./lib/page');
let bad = 0; const ok = (c, n) => { console.log(c ? 'PASS' : 'FAIL', n); if (!c) bad++; };
const html = fs.readFileSync(path.join(dir, 'panel.html'), 'utf8').replace(/<script[^>]*><\/script>/g, '');
const wait = ms => new Promise(r => setTimeout(r, ms));
const FORM = `<form><label for="a">First name</label><input id="a" required value="Jane">
<div class="autofill"><button type="button" aria-haspopup="true" aria-expanded="false" id="imp"><span>Import resume from</span></button></div>
<div class="f"><span id="r_label">Resume</span><div data-role="dropzone">
  <section><div data-id="filename"><span class="shown">Site Resume.pdf</span></div><div role="menu"><button type="button" class="del" aria-label="delete Site Resume.pdf"></button></div></section>
  <div><label tabindex="0" role="button" for="rf" id="rd">Replace file</label> <span>or drag and drop here</span></div>
  <input type="file" id="rf" aria-labelledby="r_label rd" accept=".pdf,.doc"></div></div>
<label for="w">Why do you want this job?</label><textarea id="w"></textarea></form>`;
const PROFILE = { info: 'Full name: Jane Doe\nFirst name: Jane\nEmail: jane@example.com',
  resume: 'Senior Engineer | Acme Corp | Jan 2020 – Aug 2024\nBuilt React and Node.js services with PostgreSQL for 18,000 daily users.\nBSc IT | State University | 2011 – 2015' };
const JD = 'Senior Full Stack Engineer at Hooli. ' + 'We need React, Node.js, Kubernetes and an AWS certification. '.repeat(6);
const ANSWER = JSON.stringify({ title: 'Senior Full Stack Engineer', summary: 'With React and Node.js experience at Acme Corp.',
  skills: [{ category: 'Frontend', items: ['React'] }],
  experience: [{ title: 'Senior Engineer', company: 'Acme Corp', dates: 'Jan 2020 – Aug 2024', location: '', overview: '', bullets: ['Built React and Node.js services.'] }],
  education: [{ degree: 'BSc IT', school: 'State University', dates: '2011 – 2015', location: '' }], certifications: [], languages: [],
  coverLetter: 'Dear Hiring Team,\n\nAt Acme Corp I built React services.\n\nSincerely,\nJane Doe', company: 'Hooli', gaps: [] });
const SAVED = { name: 'saved-resume.pdf', size: 4, type: 'application/pdf', lastModified: 1, base64: 'JVBERg==' };
const PROMPT = { name: 'prompt.txt', text: 'Summary starts with "With".' };
async function panel({ tailor, tailorNow = true }) {
  const w = new JSDOM(html, { url: 'chrome-extension://x/panel.html', runScripts: 'dangerously', pretendToBeVisual: true }).window;
  w.Element.prototype.scrollIntoView = () => {}; w.URL.createObjectURL = () => 'blob:test';
  const store = { settings: { endpoint: 'https://openrouter.ai/api/v1/chat/completions', model: 'paid/model', key: 'k', consent: true }, profile: PROFILE, memory: { facts: {}, knowledge: [] }, jd: JD, resumeAttachment: SAVED, ...(tailor ? { tailor } : {}) };
  const site = page(FORM, 'https://jobs.example.com/view/42'); const tabObj = { id: 1, url: 'https://jobs.example.com/view/42' };
  site.DataTransfer = class { constructor() { const list = []; this.files = list; this.items = { add: f => list.push(f) }; } };
  Object.defineProperty(site.HTMLInputElement.prototype, 'files', { get() { return this._files || []; }, set(v) { this._files = v; }, configurable: true });
  // The site shows the new file's name after an upload, like the real drop zone.
  site.document.addEventListener('change', e => { if (e.target.type !== 'file') return; const n = e.target.files[0]?.name || ''; site.document.querySelector('.shown').textContent = n; site.document.querySelector('.del').setAttribute('aria-label', 'delete ' + n); e.target._files = []; });
  const seen = { refCalls: 0, items: [], asked: 0, imports: 0 };
  site.document.getElementById('imp').addEventListener('click', () => seen.imports++);
  w.fetch = async (url, opt) => { const m = JSON.parse(opt.body).messages; let content;
    if (/^You write a REFERENCE EXAMPLE/.test(m[0].content)) { seen.refCalls++; content = ANSWER; }
    else { const g = JSON.parse(m[1].content); content = JSON.stringify(g.fields.map(f => ({ id: f.id, value: 'x' }))); }
    return { ok: true, status: 200, json: async () => ({ choices: [{ finish_reason: 'stop', message: { content } }] }) }; };
  w.chrome = { storage: { local: { get: async k => { const r = {}; for (const x of [].concat(k || Object.keys(store))) if (x in store) r[x] = store[x]; return r; }, set: async o => Object.assign(store, o), remove: async k => { for (const x of [].concat(k)) delete store[x]; }, setAccessLevel: () => {} }, onChanged: { addListener: () => {} } },
    permissions: { contains: async () => true, request: async () => true }, tabs: { query: async () => [tabObj], create: async () => {} }, downloads: { download: async () => {} },
    scripting: { executeScript: async ({ func, args = [] }) => { for (const a of args.flat(2)) if (a && typeof a === 'object' && a.attachment) seen.items.push(a); return [{ frameId: 0, result: await site.eval('(' + func.toString() + ')')(...args) }]; } }, runtime: { getManifest: () => ({ version: '9.9.9' }) } };
  w.addEventListener('error', e => console.log('script error:', e.message));
  for (const f of ['memory.js', 'joblinks.js', 'search.js', 'tailor.js', 'panel.js']) { const s = w.document.createElement('script'); s.textContent = fs.readFileSync(path.join(dir, f), 'utf8'); w.document.body.append(s); }
  const $ = id => w.document.getElementById(id); const idle = async () => { await wait(80); for (let i = 0; i < 600 && !$('spinner').hidden; i++) await wait(50); };
  w.confirm = (m) => { if (!/Tailor your resume and cover letter for this job\?/.test(m)) return true; seen.asked++; seen.question = m; return tailorNow; };
  await wait(300); $('scan').click(); await idle();
  const cards = () => [...w.document.querySelectorAll('#fields > *')];
  const idx = (re) => cards().findIndex(c => re.test(c.querySelector('strong').textContent));
  return { w, $, idle, seen, store, site, idx, cards };
}
(async () => {
  const step = (p) => p.$('tailorStep'); const stepBtn = (p, re) => [...step(p).querySelectorAll('button')].find(x => re.test(x.textContent));
  let p = await panel({ tailor: { on: true, prompt: PROMPT } });
  const r = p.idx(/^Resume \(file\)/), im = p.idx(/^Resume import/);
  ok(p.seen.asked === 1 && /keep the file that is already on the site/.test(p.seen.question) && p.seen.refCalls === 1 && !step(p).hidden, 'a resume upload that already holds a site file still gets the tailoring question and the resume step');
  ok(p.$('answer' + r).value === 'Site Resume.pdf' && p.$('approve' + r).disabled && /Until then the file already on the site is kept/.test(p.cards()[r].textContent), 'before confirmation the card shows the site file and cannot be approved: ' + p.cards()[r].textContent.slice(0, 160));
  p.$('generatefill').click(); await p.idle();
  ok(!p.seen.items.length && p.site.document.querySelector('.shown').textContent === 'Site Resume.pdf', 'one-click fill leaves the site file alone while the written files wait');
  step(p).querySelector('.tailor-all input').checked = true; stepBtn(p, /^Use these files/).click(); await p.idle();
  ok(p.$('answer' + r).value === 'Jane_Doe_Resume.pdf' && !p.$('approve' + r).disabled && !p.$('approve' + r).checked, 'after confirmation the tailored resume is on the card, ready to approve');
  ok(im < 0 || p.$('approve' + im).disabled, 'the autofill import that already ran stays untouched');
  p.$('approve' + r).click(); await wait(30); p.$('fill').click(); await p.idle();
  const it = p.seen.items.find(a => a.attachment?.name === 'Jane_Doe_Resume.pdf');
  ok(!!it && it.replace === true && p.site.document.querySelector('.shown').textContent === 'Jane_Doe_Resume.pdf' && p.seen.imports === 0, 'Fill replaces the site file with the confirmed resume and does not run the import: ' + p.$('status').textContent.slice(0, 120));
  p.seen.items.length = 0; p.$('scan').click(); await p.idle(); p.$('generatefill').click(); await p.idle();
  ok(p.seen.asked === 1 && !p.seen.items.some(a => a.replace), 'after a rescan the tailored file is on the site and is not attached again');

  // Cancel, or tailoring off: nothing replaces the site file, and the saved profile file is never used for it
  p = await panel({ tailor: { on: true, prompt: PROMPT }, tailorNow: false });
  ok(p.seen.asked === 1 && p.seen.refCalls === 0 && /file already on the site is kept/.test(p.$('status').textContent), 'Cancel keeps the site file: ' + p.$('status').textContent);
  p.$('generatefill').click(); await p.idle();
  ok(!p.seen.items.length && p.site.document.querySelector('.shown').textContent === 'Site Resume.pdf', 'the saved profile resume does not replace the site file');
  p = await panel({});
  ok(p.seen.asked === 0 && step(p).hidden && p.$('approve' + p.idx(/^Resume \(file\)/)).disabled, 'tailoring off: no question, card stays locked');
  process.exit(bad ? 1 : 0);
})();
