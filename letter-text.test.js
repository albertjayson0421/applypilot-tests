// v0.4.119: a form with a text box for the cover letter (careers-page.com / Manatal: "Cover Letter:" textarea, no file upload for it).
// The cover letter that was written and confirmed for this application is put there as text, without another AI request.
const { JSDOM } = require('jsdom'); const fs = require('fs'); const path = require('path');
const dir = require('./ext'); const { page } = require('./lib/page');
let bad = 0; const ok = (c, n) => { console.log(c ? 'PASS' : 'FAIL', n); if (!c) bad++; };
const html = fs.readFileSync(path.join(dir, 'panel.html'), 'utf8').replace(/<script[^>]*><\/script>/g, '');
const wait = ms => new Promise(r => setTimeout(r, ms));
const FORM = (max = '') => `<form><div class="form-group"><label for="">First name: <span>*</span></label><div><input type="text" placeholder="First name" name="1" id="a"></div></div>
<div class="form-group"><label for="">Cover Letter: </label><div><textarea placeholder="Cover Letter" name="2" id="cl"${max}></textarea></div></div>
<div class="form-group"><label for="">Resume: <span>*</span></label><div><input type="file" name="3" id="cv"></div></div>
<div class="form-group"><label for="">Instead of a cover letter, tell us why you want this job:</label><div><textarea name="4" id="w"></textarea></div></div></form>`;
const PROFILE = { info: 'Full name: Jane Doe\nFirst name: Jane\nEmail: jane@example.com', resume: 'Senior Engineer | Acme Corp | Jan 2020 – Aug 2024\nBuilt React and Node.js services with PostgreSQL.\nBSc IT | State University | 2011 – 2015' };
const JD = 'Senior Full Stack Engineer at Hooli. ' + 'We need React, Node.js and PostgreSQL. '.repeat(8);
const LETTER = 'Dear Hiring Team,\n\nAt Acme Corp I built **React** services.\nThey are still in use.\n\nSincerely,\nJane Doe';
const PLAIN = 'Dear Hiring Team,\n\nAt Acme Corp I built React services.\nThey are still in use.\n\nSincerely,\nJane Doe';
const ANSWER = JSON.stringify({ title: 'Senior Full Stack Engineer', summary: 'With React and Node.js experience at Acme Corp.', skills: [{ category: 'Frontend', items: ['React'] }],
  experience: [{ title: 'Senior Engineer', company: 'Acme Corp', dates: 'Jan 2020 – Aug 2024', location: '', overview: '', bullets: ['Built React and Node.js services.'] }],
  education: [{ degree: 'BSc IT', school: 'State University', dates: '2011 – 2015', location: '' }], certifications: [], languages: [], coverLetter: LETTER, company: 'Hooli', gaps: [] });
const SAVED = { name: 'saved-resume.pdf', size: 4, type: 'application/pdf', lastModified: 1, base64: 'JVBERg==' };
async function panel({ extra = {}, max = '' } = {}) {
  const w = new JSDOM(html, { url: 'chrome-extension://x/panel.html', runScripts: 'dangerously', pretendToBeVisual: true }).window;
  w.Element.prototype.scrollIntoView = () => {}; w.URL.createObjectURL = () => 'blob:test';
  const store = { settings: { endpoint: 'https://openrouter.ai/api/v1/chat/completions', model: 'paid/model', key: 'k', consent: true }, profile: PROFILE, memory: { facts: {}, knowledge: [] }, jd: JD, resumeAttachment: SAVED, tailor: { on: true, prompt: { name: 'p.txt', text: 'Keep it short.' } }, ...extra };
  const site = page(FORM(max), 'https://jobs.example.com/apply/42'); const tabObj = { id: 1, url: 'https://jobs.example.com/apply/42' };
  const seen = { refCalls: 0, gens: [] };
  w.fetch = async (url, opt) => { const m = JSON.parse(opt.body).messages; let content;
    if (/^You write a REFERENCE EXAMPLE/.test(m[0].content)) { seen.refCalls++; content = ANSWER; }
    else { const g = JSON.parse(m[1].content); seen.gens.push(g); content = JSON.stringify(g.fields.map(f => ({ id: f.id, value: 'AI text' }))); }
    return { ok: true, status: 200, json: async () => ({ choices: [{ finish_reason: 'stop', message: { content } }] }) }; };
  w.chrome = { storage: { local: { get: async k => { const r = {}; for (const x of [].concat(k || Object.keys(store))) if (x in store) r[x] = store[x]; return r; }, set: async o => Object.assign(store, o), remove: async k => { for (const x of [].concat(k)) delete store[x]; }, setAccessLevel: () => {} }, onChanged: { addListener: () => {} } },
    permissions: { contains: async () => true, request: async () => true }, tabs: { query: async () => [tabObj], create: async () => {} }, downloads: { download: async () => {} },
    scripting: { executeScript: async ({ func, args = [] }) => { let result = await site.eval('(' + func.toString() + ')')(...args); if (Array.isArray(result) && Array.isArray(args[1])) result = result.map((r, k) => (args[1][k]?.attachment ? 'Filled' : r)); return [{ frameId: 0, result }]; } }, runtime: { getManifest: () => ({ version: '9.9.9' }) } };
  w.addEventListener('error', e => console.log('script error:', e.message));
  for (const f of ['memory.js', 'joblinks.js', 'search.js', 'tailor.js', 'panel.js']) { const s = w.document.createElement('script'); s.textContent = fs.readFileSync(path.join(dir, f), 'utf8'); w.document.body.append(s); }
  const $ = id => w.document.getElementById(id); const idle = async () => { await wait(80); for (let i = 0; i < 600 && !$('spinner').hidden; i++) await wait(50); };
  w.confirm = () => true;
  await wait(300); $('scan').click(); await idle();
  const stepBtn = (re) => [...$('tailorStep').querySelectorAll('button')].find(x => re.test(x.textContent));
  const confirmFiles = async () => { $('tailorStep').querySelector('.tailor-all input').checked = true; stepBtn(/^Use these files/).click(); await idle(); };
  const asked = () => seen.gens.flatMap(g => g.fields.map(f => f.question));
  return { w, $, idle, seen, store, site, confirmFiles, asked };
}
(async () => {
  // A. Confirm first, then generate and fill
  let p = await panel();
  ok(p.seen.refCalls === 1 && p.$('answer1').value === '', 'before confirmation the cover letter box has no answer');
  await p.confirmFiles();
  ok(p.store.tailorSession?.letter === PLAIN, 'the confirmed letter is kept as plain text (no ** marks) for this application');
  ok(p.$('answer1').value === PLAIN && !p.$('approve1').checked && /cover letter you confirmed/.test(p.w.document.body.textContent), 'after confirmation the "Cover Letter:" card holds the letter text, not yet approved');
  p.$('generatefill').click(); await p.idle();
  ok(!p.asked().some(q => /^Cover Letter/.test(q)), 'the AI is not asked for the cover letter: ' + JSON.stringify(p.asked()));
  ok(p.asked().some(q => /^Instead of a cover letter/.test(q)) && p.$('answer3').value === 'AI text', 'a question that only mentions a cover letter is still drafted by the AI');
  ok(p.site.document.getElementById('cl').value === PLAIN, 'the letter text is filled into the text box on the site');
  // B. Generate first (AI draft), confirm afterwards
  p = await panel(); p.$('generate').click(); await p.idle();
  ok(p.$('answer1').value === 'AI text', 'without confirmed files the AI drafts the cover letter as before');
  await p.confirmFiles();
  ok(p.$('answer1').value === PLAIN, 'confirming afterwards replaces the AI draft with the confirmed letter');
  // C. The user's own text is kept
  p = await panel(); p.$('answer1').value = 'My own letter.'; p.$('answer1').oninput(); await p.confirmFiles();
  ok(p.$('answer1').value === 'My own letter.', 'a letter the user typed is not replaced');
  // D. Reopened panel with a confirmed application: Generate answers fills the letter in
  const kept = JSON.parse(JSON.stringify(p.store.tailorSession));
  p = await panel({ extra: { tailorSession: kept } }); p.$('generate').click(); await p.idle();
  ok(p.seen.refCalls === 0 && p.$('answer1').value === PLAIN && !p.asked().some(q => /^Cover Letter/.test(q)), 'after reopening, Generate answers uses the confirmed letter with no AI request for it');
  // E. A session saved by an older version has no letter text: the AI drafts it
  const old = JSON.parse(JSON.stringify(kept)); delete old.letter;
  p = await panel({ extra: { tailorSession: old } }); p.$('generate').click(); await p.idle();
  ok(p.$('answer1').value === 'AI text', 'a session without the letter text falls back to the AI draft');
  // F. A box that is too small for the letter
  p = await panel({ extra: { tailorSession: kept }, max: ' maxlength="50"' }); p.$('generate').click(); await p.idle();
  ok(p.$('answer1').value === 'AI text', 'a letter longer than the box allows is not used; the AI drafts within the limit');
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error('ERR', e); process.exit(2); });
